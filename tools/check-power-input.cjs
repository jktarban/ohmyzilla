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
  audio:{playReelRoll(){}, playReelWin(){wins++;}, playReelLock(){}}, wavePreview(){}, updatePowerLabels(){}
};
vm.runInNewContext(game.slice(game.indexOf("  const reel ="),game.indexOf("  const MISSION_POOL")),ctx);
ctx.earnPower();
ctx.earnPower();
ctx.updateReel(1);
assert.equal(wins,0);
ctx.updateReel(.33);
assert.deepEqual(powers,[0,1,5]);
ctx.updateReel(1.7);
assert.equal(wins,1);
ctx.updateReel(3);
assert.deepEqual(powers,[0,2,5]);
assert.equal(wins,2);
assert.equal(evolution.hidden,true);
console.log("Automatic awards, queue, cap and non-interactive markup verified.");

const listeners = {};
const count = {};
const auto = { addEventListener(k,fn){ listeners[k] = fn; },setAttribute(){} };
let attempts = 0;
const retry = {
  trial:"steering",
  window:{}, document:{ getElementById(id){ return id==="auto-retry" ? auto : count; }},
  retrySeconds:0, gameoverOverlay:{ hidden:false },
  retryGame(force,automatic){ assert.ok(!force && automatic); attempts++; }
};
vm.runInNewContext(game.slice(game.indexOf("  const autoRetry ="),game.indexOf("  function showGameOverScreen()")),retry);
retry.updateCountdown(0);
assert.equal(count.textContent,"(3)");
retry.updateCountdown(1.25);
assert.equal(count.textContent,"(2)");
listeners.click();
retry.updateCountdown(100);
assert.equal(attempts,0);
assert.equal(count.textContent,"");
listeners.click();
retry.updateCountdown(2.99);
assert.equal(count.textContent,"(1)");
assert.equal(attempts,0);
retry.updateCountdown(.011);
assert.equal(attempts,1);
console.log("Three-second countdown, opt-out and re-enable verified.");

const manual = {...retry,trial:"manual",retrySeconds:0};
vm.runInNewContext(game.slice(game.indexOf("  const autoRetry ="),game.indexOf("  function showGameOverScreen()")),manual);
manual.updateCountdown(10);
assert.equal(attempts,1);
assert.equal(count.textContent,"");
