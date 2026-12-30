"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const game = fs.readFileSync(require.resolve("../game.js"),"utf8");
const source = game.slice(game.indexOf("  const knockoutDuration"),game.indexOf("  // Reuse the already localized"));
for (const fps of [20,30,60,120]) for (const reduced of [true,false]) {
  function set(...values) {
    assert.ok(values.slice(0,3).every(Number.isFinite));
    [this.x,this.y,this.z] = values;
  }
  const zilla = {};
  for (const name of ["root","bodyPivot","torsoGroup","headPivot","jawPivot","leftArm","rightArm","leftLeg","rightLeg","tail1","tail2","tail3"]) {
    zilla[name] = {rotation:{set},position:{set},scale:{set}};
  }
  const player = {x:0,y:9,z:0,facing:.74};
  let impacts=0, cards=0, waves=0;
  const ctx = {player,zilla,matchMedia:()=>({matches:reduced}),IS_MOBILE:false,camShake:0,
    spawnShockwave(){ waves++; },spawnDustPuffs(){},spawnStarburst(){},audio:{playStackLand(){ impacts++; }},
    spawnComicPopup(){},T:s=>s,showGameOverScreen(){ cards++; }};
  vm.runInNewContext(source+'\nplayer.koTimer=knockoutDuration;koStartY=9;koFloor=.2;',ctx);
  let ticks=0;
  while (player.koTimer>0 && ticks<fps*2) {
    ctx.updateKnockout(1/fps);
    ticks++;
    assert.ok(zilla.root.position.y >= .19);
    if (ticks/fps<1.14) assert.equal(cards,0);
  }
  assert.equal(impacts,1);
  assert.equal(cards,1);
  assert.equal(waves,reduced ? 0 : 1);
  assert.ok(Math.abs(player.y-.2)<.001);
}
console.log("Knockout landing, reduced motion and one results card verified at 20–120 simulated FPS.");
