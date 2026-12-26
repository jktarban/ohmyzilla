#!/usr/bin/env python3
"""Zero-dependency Python 3 fallback for tools/build-poki.cjs on macOS without Node.js."""

import http.server
import json
import os
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "builds"
HOST = "127.0.0.1"
NORMAL = "--normal" in sys.argv
TARGET = "Normal" if NORMAL else "Poki"
SDK = "https://game-cdn.poki.com/scripts/v2/poki-sdk.js"
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"

SCRIPTS = [
    "localization.js",
    "audio.js",
    "voxel-toon.js",
    "world.js",
    "titans.js",
    "enemies.js",
    "run-card.js",
    "canvas-hud.js",
    "game.js",
]
if not NORMAL:
    SCRIPTS.insert(0, "poki-platform.js")

FILES = ["assets", "PHASER-LICENSE.md", "phaser.min.js", "three.min.js", "style.css", *SCRIPTS]


def open_builder(url: str) -> None:
    chrome_rel = Path("Google Chrome.app/Contents/MacOS/Google Chrome")
    candidates = [Path("/Applications") / chrome_rel, Path.home() / "Applications" / chrome_rel]
    chrome = next((p for p in candidates if p.exists()), None)
    try:
        if chrome:
            subprocess.Popen(
                [str(chrome), "--new-window", url],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
            )
        else:
            subprocess.Popen(["/usr/bin/open", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError as err:
        print(f"Could not launch browser: {err}", file=sys.stderr)


def release_page() -> str:
    html = (ROOT / "index.html").read_text("utf-8")
    html = re.sub(
        r"^[ \t]*<!-- local-debug-start -->[\s\S]*?<!-- local-debug-end -->[ \t]*\r?\n?",
        "",
        html,
        count=1,
        flags=re.MULTILINE,
    )
    if "<!-- poki-sdk-slot -->" not in html or '<html lang="en">' not in html:
        raise RuntimeError("Cannot identify the Poki SDK slot or release marker in index.html")
    if 'id="debug-menu"' in html:
        raise RuntimeError("Release page must not include local debug menu")
    for rel in FILES:
        if not (ROOT / rel).exists():
            raise RuntimeError(f"Missing required file: {rel}")
    if NORMAL:
        html = re.sub(r"^[ \t]*<!-- poki-sdk-slot -->[ \t]*\r?$", "", html, count=1, flags=re.MULTILINE)
        html = re.sub(
            r'^[ \t]*<script defer src="poki-platform\.js"></script>[ \t]*\r?$',
            "",
            html,
            count=1,
            flags=re.MULTILINE,
        )
        return html
    return html.replace('<html lang="en">', '<html lang="en" data-build="poki">', 1).replace(
        "<!-- poki-sdk-slot -->", f'<script defer src="{SDK}"></script>', 1
    )


def standalone_game() -> str:
    src = (ROOT / "game.js").read_text("utf-8")
    src = re.sub(r"^ +if \(window\.poki\) \{[\s\S]*?^ +\}\r?\n", "", src, flags=re.MULTILINE)
    src = re.sub(r"^ +if \(window\.poki\) window\.poki\.[^\n]*\r?\n", "", src, flags=re.MULTILINE)
    return src


def standalone_localization() -> str:
    src = (ROOT / "localization.js").read_text("utf-8")
    src = re.sub(
        r"^  let platformLanguage;\r?\n^  try \{ platformLanguage = window\.PokiSDK[^\n]*\r?\n",
        "",
        src,
        count=1,
        flags=re.MULTILINE,
    )
    return src.replace("override || platformLanguage || navigator.language", "override || navigator.language", 1)


def check_js_syntax(name: str, source: str) -> None:
    if not Path(JSC).exists():
        return
    with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as tf:
        tf.write(source)
        tmp_path = tf.name
    try:
        res = subprocess.run(
            [JSC, "-e", f"new Function(readFile({json.dumps(tmp_path)}));"],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            raise RuntimeError(res.stderr.strip() or res.stdout.strip() or f"Syntax error in {name}")
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass


def check_project():
    html = release_page()
    standalone_scripts = {}
    if NORMAL:
        standalone_scripts["game.js"] = standalone_game()
        standalone_scripts["localization.js"] = standalone_localization()

    code = [html]
    for name in SCRIPTS:
        source = standalone_scripts[name] if name in standalone_scripts else (ROOT / name).read_text("utf-8")
        check_js_syntax(name, source)
        if NORMAL:
            code.append(source)

    if NORMAL and re.search(r"\bpoki\b|PokiSDK", "\n".join(code), flags=re.IGNORECASE):
        raise RuntimeError("Standalone game files contain Poki platform integration")
    if not NORMAL and SDK not in html:
        raise RuntimeError(f"Invalid {TARGET} release page")
    return html, standalone_scripts


state = {"phase": "Ready", "running": False, "filename": None, "bytes": 0, "log": ""}
state_lock = threading.Lock()


def set_state(**updates):
    with state_lock:
        state.update(updates)


def build_worker():
    set_state(phase="Checking game files", running=True, filename=None, bytes=0, log="")
    temp_dir = None
    try:
        html, standalone_scripts = check_project()
        OUTPUT.mkdir(parents=True, exist_ok=True)
        temp_dir = Path(tempfile.mkdtemp(prefix=f".{TARGET.lower()}-", dir=str(OUTPUT)))
        game_dir = temp_dir / "game"
        game_dir.mkdir()
        for rel in FILES:
            dest = game_dir / rel
            if rel in standalone_scripts:
                dest.write_text(standalone_scripts[rel], encoding="utf-8")
                continue
            src = ROOT / rel
            if src.is_dir():
                shutil.copytree(src, dest, ignore=lambda _d, names: [n for n in names if n.startswith(".")])
            else:
                shutil.copy2(src, dest)
        (game_dir / "index.html").write_text(html, encoding="utf-8")

        set_state(phase=f"Creating {TARGET} ZIP")
        stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H-%M-%S-%f")[:-3] + "Z"
        filename = f"OhMyZilla-{TARGET}-{stamp}.zip"
        temp_zip = temp_dir / filename
        subprocess.run(["/usr/bin/zip", "-q", "-r", str(temp_zip), "."], cwd=str(game_dir), check=True)
        set_state(phase="Verifying ZIP")
        subprocess.run(["/usr/bin/unzip", "-tq", str(temp_zip)], check=True, stdout=subprocess.DEVNULL)
        destination = OUTPUT / filename
        os.replace(temp_zip, destination)
        set_state(
            phase="Build complete",
            filename=filename,
            bytes=destination.stat().st_size,
            log=f"Verified archive ready in builds/{filename}",
        )
    except Exception as err:
        set_state(phase="Build failed", log=str(err))
    finally:
        if temp_dir and temp_dir.exists():
            shutil.rmtree(temp_dir, ignore_errors=True)
        set_state(running=False)


def serve():
    template = (Path(__file__).resolve().parent / "build-poki.html").read_text("utf-8")
    page = (
        template.replace("Build OhMyZilla for Poki", "Build OhMyZilla", 1)
        .replace("Build for Poki.command", "Build for Normal.command", 1)
        .replace("Build for Poki", "Build Normal")
        .replace(
            "Create a local upload ZIP with Poki gameplay events.",
            "Create a standalone web ZIP. Extract it and serve it with a web server.",
            1,
        )
        .replace("Building Poki ZIP", "Building standalone ZIP", 1)
        if NORMAL
        else template
    )
    page_bytes = page.encode("utf-8")

    preferred_port = int(os.environ.get("OHMYZILLA_BUILD_PORT", 5186 if NORMAL else 5185))
    authority_holder = {"authority": "", "origin": ""}

    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

        def send_common(self, code, content_type=None, extra_headers=None):
            self.send_response(code)
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            if content_type:
                self.send_header("Content-Type", content_type)
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.end_headers()

        def do_GET(self):
            if self.headers.get("Host") != authority_holder["authority"]:
                self.send_common(403)
                return
            if self.path == "/":
                self.send_common(200, "text/html; charset=utf-8")
                self.wfile.write(page_bytes)
                return
            if self.path == "/status":
                with state_lock:
                    payload = json.dumps(state).encode("utf-8")
                self.send_common(200, "application/json")
                self.wfile.write(payload)
                return
            if self.path == "/download":
                with state_lock:
                    fname = state["filename"]
                if fname:
                    fpath = OUTPUT / fname
                    if not fpath.exists():
                        self.send_common(404)
                        self.wfile.write(b"Build file no longer exists")
                        return
                    self.send_common(
                        200,
                        "application/zip",
                        {"Content-Disposition": f'attachment; filename="{fname}"'},
                    )
                    with fpath.open("rb") as fh:
                        shutil.copyfileobj(fh, self.wfile)
                    return
            self.send_common(404)

        def do_POST(self):
            if (
                self.headers.get("Host") != authority_holder["authority"]
                or self.headers.get("Origin") != authority_holder["origin"]
                or self.headers.get("X-OhMyZilla-Builder") != "1"
            ):
                self.send_common(403)
                return
            if self.path == "/build":
                with state_lock:
                    if state["running"]:
                        self.send_common(409)
                        self.wfile.write(b"A build is already running")
                        return
                threading.Thread(target=build_worker, daemon=True).start()
                self.send_common(202)
                return
            if self.path == "/folder":
                try:
                    OUTPUT.mkdir(parents=True, exist_ok=True)
                    subprocess.run(["/usr/bin/open", str(OUTPUT)], check=True)
                    self.send_common(200)
                except Exception as err:
                    self.send_common(500)
                    self.wfile.write(str(err).encode("utf-8"))
                return
            self.send_common(404)

    class ReusableTCPServer(socketserver.ThreadingTCPServer):
        allow_reuse_address = True

    try:
        httpd = ReusableTCPServer((HOST, preferred_port), Handler)
    except OSError:
        print(f"Port {preferred_port} is in use. Starting the builder on a free local port.")
        httpd = ReusableTCPServer((HOST, 0), Handler)

    port = httpd.server_address[1]
    authority_holder["authority"] = f"{HOST}:{port}"
    authority_holder["origin"] = f"http://{HOST}:{port}"
    print(f"OhMyZilla {TARGET} builder: {authority_holder['origin']}", flush=True)
    if "--open" in sys.argv:
        open_builder(authority_holder["origin"])
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    if "--check" in sys.argv:
        try:
            check_project()
            print(f"{TARGET} release page and scripts verified.")
        except Exception as exc:
            print(exc, file=sys.stderr)
            sys.exit(1)
    else:
        serve()
