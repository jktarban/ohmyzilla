"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const game = fs.readFileSync(require.resolve("../game.js"), "utf8");
const html = fs.readFileSync(require.resolve("../index.html"), "utf8");
assert.doesNotMatch(html.split('id="evolution"')[1].split("</div>")[0], /button/);
assert.doesNotMatch(game, /choosePower|bindPowerChoices/);
const powers = [0,0,5];
const evolution = { setAttribute() {} };
let wins = 0;
const ctx = {
  powers, evolution, Math: { floor: Math.floor, random: () => .999 },
  player: {dead:false}, window: {}, isPaused:false, pendingPowers:0,
  powerLabels:[{}, {dataset:{effect:"reach"}}], powerEcho:-1,
  audio:{playReelWin(){wins++;}, playReelTick(){}}, wavePreview(){}, updatePowerLabels(){}
};
vm.runInNewContext(game.slice(game.indexOf("  const reel ="),game.indexOf("  const MISSION_POOL")),ctx);
ctx.earnPower();
ctx.earnPower();
ctx.updateReel(1);
assert.equal(wins,0);
ctx.updateReel(.33);
assert.deepEqual(powers,[0,1,5]);
ctx.updateReel(1.4);
assert.equal(wins,1);
ctx.updateReel(3);
assert.deepEqual(powers,[0,2,5]);
assert.equal(wins,2);
assert.equal(evolution.hidden,true);
console.log("Automatic awards, queue, cap and non-interactive markup verified.");
