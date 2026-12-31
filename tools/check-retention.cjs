"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../game.js"), "utf8");
function section(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a+1);
  assert.ok(a>=0 && b>a);
  return source.slice(a,b);
}
const player = { x:0, y:0, z:0, facing:0, grounded:true };
const world = { activeBuildings:[], clearMissionProps(){} };
const wall = z => ({x:0,z,w:6,d:6,layers:[{}]});
const aim = {window:{},world,player,enemies:{pool:[]},currentMission:{type:"buildings"},missedJab:false,runHit:false};
vm.runInNewContext(section("function assistPunch()", "function triggerPunch()"),aim);
world.activeBuildings=[wall(-6)];
aim.assistPunch();
assert.equal(player.facing,0);
aim.missedJab=true;
aim.assistPunch();
assert.ok(Math.cos(player.facing)<-.99);
assert.ok(aim.currentMission.corrected);
player.facing=0;
aim.assistPunch();
assert.equal(player.facing,0);
aim.currentMission.corrected=false;
world.activeBuildings=[wall(-9)];
aim.assistPunch();
assert.equal(player.facing,0);
world.activeBuildings=[wall(-5),wall(7)];
aim.assistPunch();
assert.equal(player.facing,0);
const rewards = [];
const sim = {
  openGoals:false,
  window:{}, player, world, route:{}, nextScan:0, guideTarget:null,
  missionPill:{style:{}},missionIconEl:{},missionTextEl:{},missionProgEl:{},
  stageEvent(){},respond(){},hideCityButton(){},pulsePill(){},updateMissionHUD(){},
  audio:{playMissionClear(){}},addScore(){},addSuperCharge(){},T:x=>x,
  earnPower(){rewards.push("power");},healPlayer(n){rewards.push(n);}
};
vm.runInNewContext(section("const opening =", "const evolution =")+
  section("const MISSION_POOL =", "  function updateMissionHUD()")+
  section("function progressMission(", "// --- Explosive Fuel")+
  `this.inspect = () => [missionIdx, currentMission.count, missionTransitioning];
   this.next = () => { startNextMission(); return currentMission; };
   this.reset = () => { missionIdx = 0; };`, sim);
sim.next();
sim.progressMission("buildings");
sim.progressMission("cars");
assert.deepEqual([...sim.inspect()], [1,1,true]);
sim.progressMission("buildings");
assert.deepEqual([...sim.inspect()], [2,1,false], "rapid second flatten must earn mission credit");
sim.progressMission("buildings");
sim.progressMission("buildings");
assert.deepEqual([...sim.inspect()], [2,2,true]);
sim.reset();
for(const quota of [1,2,2,3,3,6,4,2,2,3,7,4]){
  const mission=sim.next();
  assert.equal(mission.target,quota);
  sim.progressMission(mission.type,quota);
  if (sim.inspect()[0] !== 1) sim.progressMission(mission.type,quota);
}
assert.deepEqual(rewards,["power","power","power","power",20,"power"]);
console.log("Jab recovery, mission quotas and one-time clear rewards verified.");

rewards.length = 0;
sim.openGoals = true;
sim.reset();
sim.next();
sim.progressMission("buildings");
sim.progressMission("buildings");
sim.progressMission("smash",5);
assert.deepEqual([...sim.inspect()],[2,1,false]);
sim.progressMission("buildings");
sim.progressMission("smash",5);
sim.progressMission("landmarks");
assert.deepEqual([...sim.inspect()],[3,5,false]);
sim.progressMission("smash",15);
sim.progressMission("smash",3);
assert.deepEqual([...sim.inspect()],[4,3,false]);
assert.deepEqual(rewards,["power"]);
console.log("Open goals preserve opening quotas and rapid destruction credit.");
