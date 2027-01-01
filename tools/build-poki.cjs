"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { execFile, spawn, spawnSync } = require("node:child_process");
const { homedir } = require("node:os");
const { promisify } = require("node:util");

const run = promisify(execFile);
const root = path.resolve(__dirname, "..");
const output = path.join(root, "builds");
const host = "127.0.0.1";
const normal = process.argv.includes("--normal");
const target = normal ? "Normal" : "Poki";
const trial = process.argv.find(arg => arg.startsWith("--trial="))?.slice(8);
if (trial !== undefined && !["control","steering","flow","rampage","cruise","smash","targets","growth","manual","pressure","combined"].includes(trial)) {
  throw new Error("Unknown recovery trial");
}
const sdk = "https://game-cdn.poki.com/scripts/v2/poki-sdk.js";
const scripts = ["localization.js", "audio.js", "voxel-toon.js", "world.js", "titans.js", "enemies.js", "run-card.js", "canvas-hud.js", "game.js"];
if (!normal) scripts.unshift("poki-platform.js");
const files = ["assets", "PHASER-LICENSE.md", "phaser.min.js", "three.min.js", "style.css", ...scripts];

function openBuilder(url) {
  const chromeExecutable = "Google Chrome.app/Contents/MacOS/Google Chrome";
  const chrome = ["/Applications", path.join(homedir(), "Applications")]
    .map((directory) => path.join(directory, chromeExecutable))
    .find((executable) => fs.existsSync(executable));
  if (!chrome) {
    run("/usr/bin/open", [url]).catch(console.error);
    return;
  }
  const browser = spawn(chrome, ["--new-window", url], { detached: true, stdio: "ignore" });
  browser.on("error", (error) => console.error(`Could not launch Chrome: ${error.message}`));
  browser.unref();
}

function releasePage() {
  let html = fs
    .readFileSync(path.join(root, "index.html"), "utf8")
    .replace(/^\s*<!-- local-debug-start -->[\s\S]*?<!-- local-debug-end -->[ \t]*\r?\n?/m, "");
  if (!html.includes("<!-- poki-sdk-slot -->") || !html.includes('<html lang="en">')) {
    throw new Error("Cannot identify the Poki SDK slot or release marker in index.html");
  }
  if (html.includes('id="debug-menu"')) {
    throw new Error("Release page must not include local debug menu");
  }
  for (const file of files) fs.accessSync(path.join(root, file), fs.constants.R_OK);
  if (normal) {
    return html
      .replace(/^\s*<!-- poki-sdk-slot -->[ \t]*\r?$/m, "")
      .replace(/^\s*<script defer src="poki-platform\.js"><\/script>[ \t]*\r?$/m, "");
  }
  return html
    .replace('<html lang="en">', '<html lang="en" data-build="poki">')
    .replace("<!-- poki-sdk-slot -->", `<script defer src="${sdk}"></script>`);
}

function standaloneGame() {
  return fs
    .readFileSync(path.join(root, "game.js"), "utf8")
    .replace(/^ +if \(window\.poki\) \{[\s\S]*?^ +\}\r?\n/gm, "")
    .replace(/^ +if \(window\.poki\) window\.poki\.[^\n]*\r?\n/gm, "");
}

async function checkProject() {
  const html = releasePage();
  const standaloneScripts = normal
    ? new Map([
        ["game.js", standaloneGame()],
        [
          "localization.js",
          fs
            .readFileSync(path.join(root, "localization.js"), "utf8")
            .replace(/^  let platformLanguage;\r?\n^  try \{ platformLanguage = window\.PokiSDK[^\n]*\r?\n/m, "")
            .replace("override || platformLanguage || navigator.language", "override || navigator.language"),
        ],
      ])
    : new Map();
  if (trial) {
    const source = standaloneScripts.get("game.js") || fs.readFileSync(path.join(root, "game.js"), "utf8");
    const assignment = /^  const trial = "[a-z]+";$/m;
    if (!assignment.test(source)) throw new Error("Missing trial selector");
    standaloneScripts.set("game.js", source.replace(assignment, `  const trial = "${trial}";`));
  }
  const code = [html];
  for (const name of scripts) {
    if (standaloneScripts.has(name)) {
      const source = standaloneScripts.get(name);
      const check = spawnSync(process.execPath, ["--check"], { input: source, encoding: "utf8" });
      if (check.error) throw check.error;
      if (check.status !== 0) throw new Error(check.stderr || `Could not check standalone ${name}`);
      code.push(source);
    } else {
      await run(process.execPath, ["--check", path.join(root, name)]);
      if (normal) code.push(fs.readFileSync(path.join(root, name), "utf8"));
    }
  }
  if (normal && /\bpoki\b|PokiSDK/i.test(code.join("\n"))) {
    throw new Error("Standalone game files contain Poki platform integration");
  }
  if (!normal && !html.includes(sdk)) {
    throw new Error(`Invalid ${target} release page`);
  }
  return { html, standaloneScripts };
}

const state = { phase: "Ready", running: false, filename: null, bytes: 0, log: "" };

async function build() {
  Object.assign(state, { phase: "Checking game files", running: true, filename: null, bytes: 0, log: "" });
  let temp;
  try {
    const { html, standaloneScripts } = await checkProject();
    fs.mkdirSync(output, { recursive: true });
    temp = fs.mkdtempSync(path.join(output, `.${target.toLowerCase()}-`));
    const game = path.join(temp, "game");
    fs.mkdirSync(game);
    for (const file of files) {
      if (standaloneScripts.has(file)) {
        fs.writeFileSync(path.join(game, file), standaloneScripts.get(file));
        continue;
      }
      fs.cpSync(path.join(root, file), path.join(game, file), {
        recursive: true,
        filter: (source) => !path.basename(source).startsWith("."),
      });
    }
    fs.writeFileSync(path.join(game, "index.html"), html);
    state.phase = `Creating ${target} ZIP`;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `OhMyZilla-${target}-${trial ? trial + "-" : ""}${stamp}.zip`;
    const tempZip = path.join(temp, filename);
    await run("/usr/bin/zip", ["-q", "-r", tempZip, "."], { cwd: game });
    state.phase = "Verifying ZIP";
    await run("/usr/bin/unzip", ["-tq", tempZip]);
    const destination = path.join(output, filename);
    fs.renameSync(tempZip, destination);
    Object.assign(state, {
      phase: "Build complete",
      filename,
      bytes: fs.statSync(destination).size,
      log: `Verified archive ready in builds/${filename}`,
    });
  } catch (error) {
    Object.assign(state, { phase: "Build failed", log: error.stderr || error.message });
  } finally {
    if (temp) fs.rmSync(temp, { recursive: true, force: true });
    state.running = false;
  }
}

function serve() {
  const template = fs.readFileSync(path.join(__dirname, "build-poki.html"), "utf8");
  const page = normal
    ? template
        .replace("Build OhMyZilla for Poki", "Build OhMyZilla")
        .replace("Build for Poki.command", "Build for Normal.command")
        .replaceAll("Build for Poki", "Build Normal")
        .replace(
          "Create a local upload ZIP with Poki gameplay events.",
          "Create a standalone web ZIP. Extract it and serve it with a web server."
        )
        .replace("Building Poki ZIP", "Building standalone ZIP")
    : template;
  let authority;
  let origin;
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.headers.host !== authority) {
      res.writeHead(403);
      return res.end();
    }
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(page);
    }
    if (req.method === "GET" && req.url === "/status") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(state));
    }
    if (req.method === "GET" && req.url === "/download" && state.filename) {
      const file = path.join(output, state.filename);
      if (!fs.existsSync(file)) {
        res.writeHead(404);
        return res.end("Build file no longer exists");
      }
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${state.filename}"`,
      });
      fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
      return;
    }
    if (req.method === "POST") {
      if (req.headers.origin !== origin || req.headers["x-ohmyzilla-builder"] !== "1") {
        res.writeHead(403);
        return res.end();
      }
      if (req.url === "/build") {
        if (state.running) {
          res.writeHead(409);
          return res.end("A build is already running");
        }
        void build();
        res.writeHead(202);
        return res.end();
      }
      if (req.url === "/folder") {
        try {
          fs.mkdirSync(output, { recursive: true });
          await run("/usr/bin/open", [output]);
          return res.end();
        } catch (error) {
          res.writeHead(500);
          return res.end(error.message);
        }
      }
    }
    res.writeHead(404);
    res.end();
  });
  const preferredPort = Number(process.env.OHMYZILLA_BUILD_PORT ?? (normal ? 5186 : 5185));
  if (!Number.isInteger(preferredPort) || preferredPort < 0 || preferredPort > 65535) {
    console.error("OHMYZILLA_BUILD_PORT must be a whole number from 0 to 65535.");
    process.exitCode = 1;
    return;
  }

  let triedFallback = false;
  server.on("error", (error) => {
    if (error.code === "EADDRINUSE" && preferredPort !== 0 && !triedFallback) {
      triedFallback = true;
      console.log(`Port ${preferredPort} is in use. Starting the builder on a free local port.`);
      server.listen(0, host);
      return;
    }
    console.error(`Could not start the OhMyZilla ${target} builder: ${error.message}`);
    process.exitCode = 1;
  });

  server.once("listening", () => {
    authority = `${host}:${server.address().port}`;
    origin = `http://${authority}`;
    console.log(`OhMyZilla ${target} builder: ${origin}`);
    if (process.argv.includes("--open")) openBuilder(origin);
  });
  server.listen(preferredPort, host);
}

if (process.argv.includes("--check")) {
  checkProject()
    .then(() => console.log(`${target} release page and scripts verified.`))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
} else if (process.argv.includes("--build")) {
  build().then(() => {
    console.log(state.log);
    if (!state.filename) process.exitCode = 1;
  });
} else {
  serve();
}
