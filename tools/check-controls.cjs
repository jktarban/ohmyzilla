"use strict";

// Exercise event delivery with a deterministic clock and no network calls.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../poki-platform.js"), "utf8");

async function check(device, attack) {
  let now = 0;
  let timer;
  const events = [];
  const listeners = {};
  const host = {
    addEventListener(name, fn) { listeners[name] = fn; },
    PokiSDK: {
      init() {},
      measure(...args) { events.push(args.join("/")); },
    },
  };
  vm.runInNewContext(source, {
    window: host, document: host,
    performance: { now: () => now },
    setTimeout(fn) { timer = fn; },
    clearTimeout() { timer = undefined; },
  });
  const api = host.poki;
  api.loaded({});
  api.firstInput();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(api.ready);
  assert.ok(events.includes("entry/canvas/ready"));
  assert.ok(events.includes("entry/canvas/focused"));
  api.firstOffer();
  api.firstOffer();
  now = 5000;
  if (attack === "mouse") api.selectedPower();
  timer();
  assert.ok(events.includes("onboarding/5-seconds/neither"));
  api.movePressed(device);
  api.attackPressed(attack);
  api.attackPressed(attack);
  now = 6500;
  listeners.blur();
  assert.ok(events.includes("movement/first-stop/input-only"));
  assert.ok(events.includes("attack/first-stop/pressed-without-hit"));
  assert.equal(timer, undefined);
  now += 60000;
  listeners.focus();
  assert.equal(api.activeMs(), 6500);
  api.checkFollowup();
  assert.ok(!events.includes("power/first-offer/open-10s"));
  if (attack !== "mouse") assert.ok(events.includes("power/first-offer/background"));
  api.moved();
  api.attackHit("building");
  api.attackHit("enemy");
  now += 8500;
  timer();
  assert.ok(events.includes("onboarding/15-seconds/both"));
  api.checkFollowup();
  if (attack !== "mouse") {
    assert.ok(events.includes("power/first-offer/open-10s"));
    api.selectedPower();
    assert.ok(!events.includes("power/first-choice/next-hit"));
    api.attackHit("car");
  }
  assert.ok(events.includes("power/first-offer/" + (attack === "mouse" ? "selected-by-5s" : "selected-later")));
  assert.ok(events.includes("power/first-choice/next-hit"));
  api.titanTime("encounter");
  api.runEnded();
  api.setPaused(true);
  now += 40000;
  api.retry(attack === "mouse" ? 10 : 11);
  api.setPaused(false);
  assert.ok(events.includes("survival/first-retry/" + (attack === "mouse" ? "within-10s" : "later")));
  assert.equal(events.some(event => event.includes("30-seconds")), false);
  now += 29999;
  api.checkFollowup();
  assert.ok(!events.includes("survival/first-retry/played-30s"));
  now++;
  if (attack === "touch") api.runEnded();
  api.checkFollowup();
  assert.ok(events.includes("survival/first-retry/played-30s"));
  now += 315000;
  api.titanTime("encounter");
  api.titanTime("victory");
  api.titanTime("next-wave");
  assert.equal(events.filter(e => e.startsWith("titan-time/encounter/")).length, 1);
  assert.ok(events.includes("titan-time/victory/6m-plus"));
  assert.ok(events.includes("titan-time/next-wave/6m-plus"));
  timer();
  assert.ok(events.includes("playtime/6-minutes/reached"));
  assert.ok(events.includes("attack/30-seconds/hit"));
  assert.ok(events.includes("movement/30-seconds/moved"));
  assert.equal(events.filter(e => e.startsWith("controls/first-attack/")).length, 1);
  assert.ok(events.includes("controls/first-attack/" + attack));
  assert.ok(events.includes("controls/first-move/" + device));
  assert.equal(events.filter(e => e.startsWith("combat/first-hit/")).length, 1);
  assert.equal(new Set(events).size, events.length);
}

Promise.all([check("wasd", "mouse"), check("arrows", "keyboard"), check("joystick", "touch")])
  .then(() => console.log("Control reports, interruptions, deduplication and active time verified."))
  .catch(error => { console.error(error); process.exitCode = 1; });
