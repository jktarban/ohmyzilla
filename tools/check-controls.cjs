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
  api.observe(21, "cars", true);
  api.firstMiss("wall-behind");
  api.firstMiss("no-wall");
  api.skill("climb", false);
  api.cleared("cars");
  api.routeGap("cars");
  api.firstOffer();
  api.firstOffer();
  api.offerAction("visible");
  api.offerAction("pressed");
  api.offerAction("pressed");
  assert.equal(events.filter(e => e === "power/first-offer/pressed").length, 1);
  api.steered("roll");
  api.steered("roll");
  assert.equal(events.filter(e => e === "super/roll/steered").length, 1);
  now = 5000;
  if (attack === "mouse") api.selectedPower();
  timer();
  assert.ok(events.includes("onboarding/5-seconds/neither"));
  assert.ok(events.includes("skill-jump/5-seconds/unseen"));
  assert.ok(events.includes("skill-climb/5-seconds/started"));
  api.skill("climb", true);
  api.skill("climb", false);
  api.skill("climb", true);
  api.movePressed(device);
  api.attackPressed(attack);
  api.attackPressed(attack);
  now = 6500;
  listeners.blur();
  assert.ok(events.includes("movement/first-stop/input-only"));
  assert.ok(events.includes("attack/first-stop/pressed-without-hit"));
  assert.ok(events.includes("skill-climb/first-stop/success"));
  assert.equal(timer, undefined);
  now += 60000;
  listeners.focus();
  assert.equal(api.activeMs(), 6500);
  api.checkFollowup();
  assert.ok(!events.includes("after-clear/cars/played-30s"));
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
    api.selectedPower("tail");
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
  assert.ok(events.includes("after-clear/cars/played-30s"));
  assert.ok(events.includes("navigation/cars/before-2m"));
  assert.ok(events.includes("navigation/cars/2-minutes"));
  assert.ok(events.includes("navigation/cars/6-minutes"));
  for (const m of [3,4,5,6]) {
    assert.ok(events.includes("midgame-goal/" + m + "-minutes/cars"));
    assert.ok(events.includes("midgame-hp/" + m + "-minutes/critical"));
  }
  assert.ok(events.includes("attack/30-seconds/hit"));
  assert.ok(events.includes("movement/30-seconds/moved"));
  assert.ok(events.includes("skill-climb/1-minute/success"));
  assert.ok(events.includes("skill-climb/2-minutes/success"));
  assert.ok(events.includes("attack/2-minutes/hit"));
  assert.equal(events.filter(e => e === "mechanic/climb/success").length, 1);
  if (attack !== "mouse") assert.ok(events.includes("power/first-choice/tail"));
  assert.equal(events.filter(e => e.startsWith("controls/first-attack/")).length, 1);
  assert.ok(events.includes("controls/first-attack/" + attack));
  assert.ok(events.includes("controls/first-move/" + device));
  assert.equal(events.filter(e => e.startsWith("combat/first-hit/")).length, 1);
  api.offerAction("cancelled");
  assert.ok(!events.includes("power/first-offer/cancelled"));
  assert.ok(events.includes("early-power/30-seconds-to-6-minutes/chosen"));
  assert.ok(events.includes("early-hp/30-seconds-to-6-minutes/critical"));
  assert.ok(events.includes("early-goal/1-minute-to-2-minutes/cars"));
  assert.equal(events.filter(e => e.startsWith("attack/first-miss/")).length, 1);
  api.observe(60, "fuel", false);
  api.observe(60, "fuel", true);
  assert.ok(events.includes("activity/idle-15s/returned"));
  now += 1800000;
  timer();
  for (const m of [15, 20, 30]) assert.ok(events.includes("activity/" + m + "-minutes/idle"));
  assert.equal(new Set(events).size, events.length);

  // A new gameplay must separate K.O. from voluntary pause and page hiding.
  const stop = attack === "mouse" ? "death" : attack === "touch" ? "hidden" : "paused";
  events.length = 0;
  vm.runInNewContext(source, {
    window: host, document: host, performance: { now: () => now },
    setTimeout(fn) { timer = fn; }, clearTimeout() { timer = undefined; },
  });
  host.poki.loaded({});
  await new Promise(resolve => setImmediate(resolve));
  host.poki.firstInput();
  if (stop === "hidden") {
    host.hidden = true;
    listeners.visibilitychange();
  } else host.poki.setPaused(true, stop);
  assert.ok(events.includes("interruption/first-stop/" + stop));
  assert.equal(timer, undefined);
  assert.equal(events.filter(e => e.startsWith("interruption/first-stop/")).length, 1);
}

Promise.all([check("wasd", "mouse"), check("arrows", "keyboard"), check("joystick", "touch")])
  .then(() => console.log("Control reports, interruptions, deduplication and active time verified."))
  .catch(error => { console.error(error); process.exitCode = 1; });
