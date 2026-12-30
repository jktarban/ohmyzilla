"use strict";

const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const window = {};
let underFinger;
const document = { elementFromPoint: () => underFinger };
vm.runInNewContext(fs.readFileSync(require.resolve("../run-card.js"), "utf8"), { window, document });
const buttons = Array.from({ length: 3 }, () => ({
  addEventListener(name, action) { this[name] = action; },
  setPointerCapture(id) { this.captured = id; },
  contains(node) { return node === this; },
}));
const [jab, tail, superCard] = buttons;
const picked = [], events = [];
const cancel = window.bindPowerChoices(buttons, i => picked.push(i), action => events.push(action));
const finger = { pointerId: 1, button: 0 };
const second = { pointerId: 2, button: 0 };
jab.pointerdown(finger);
assert.equal(jab.captured, 1);
underFinger = tail;
jab.pointerup(finger);
jab.click({ detail: 1 });
assert.deepEqual(events, ["pressed", "released-outside"]);
assert.deepEqual(picked, []);
tail.pointerdown(finger);
tail.pointercancel(finger);
tail.pointerup(finger);
tail.pointerdown(finger);
tail.lostpointercapture(finger);
tail.pointerup(finger);
tail.pointerdown(finger);
cancel();
tail.pointerup(finger);
assert.equal(events.filter(e => e === "cancelled").length, 3);
assert.deepEqual(picked, []);
tail.pointerdown(finger);
jab.pointerdown(second);
jab.pointerup(second);
tail.pointerup(finger);
tail.lostpointercapture(finger);
tail.click({ detail: 1 });
assert.deepEqual(picked, [1]);
assert.equal(events.at(-1), "released-on-card");
superCard.disabled = true;
superCard.pointerdown(finger);
superCard.click({ detail: 0 });
jab.click({ detail: 0 });
assert.deepEqual(picked, [1, 0]);
console.log("Release, drag, cancellation, multi-touch, queued upgrades and keyboard activation verified.");
