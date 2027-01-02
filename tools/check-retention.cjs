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

const cues = [], events = [];
const flow = {
  trial:"flow", rampage:false, player, world, enemies:{pool:[]}, activeSuper:null,
  missionTransitioning:false, currentMission:{type:"enemies",idle:6},
  cityButton:{hidden:true}, camYaw:0, camera:{}, projVec:{set(){return this},project(){}},
  hud:{guide(a,caption){cues.push(caption)},hideGuide(){cues.push("off")}},
  window:{poki:{milestone(...args){events.push(args.join("/"))},activeMs(){return 6000}}},
  nearestWall:()=>wall(8), openGoals:false
};
world.isCity=()=>true;
vm.runInNewContext(section("let firstCueTracked =", "let intentGrace")+
  section("function creditSmash(", "function reportDestructionThreat("),flow);
assert.equal(flow.offerFlowTarget(4.99,true),false);
assert.equal(flow.offerFlowTarget(.1,false),false);
const enemy={active:true,x:1,y:2,z:5};
flow.enemies.pool.push(enemy);
assert.ok(flow.offerFlowTarget(.1,true));
enemy.active=false;
assert.ok(flow.offerFlowTarget(.1,true));
flow.creditSmash(3);
assert.equal(flow.offerFlowTarget(.1,true),false);
assert.deepEqual(cues,["👾","🏢","off"]);
assert.deepEqual(events,["flow/cue/enemy","flow/next-smash/within-5s"]);
flow.currentMission.type="cars";
assert.equal(flow.offerFlowTarget(6,true),false);
console.log("Idle suppression, live enemy, wall fallback and cue removal verified.");

// An assisted ball can be launched without hitting anything. Replacement
// must not wait for the nine-second assist cooldown to expire.
for (const kind of ["bowled", "fuel"]) {
  const calls=[], supplied={x:9,z:0};
  const sim={player:{x:0,z:0}, currentMission:{assisted:true,helpTime:5,idle:5.1},
    stageEvent(label){calls.push(label)},world:{supplyMissionProp(k){
      assert.equal(k,kind);
      return supplied;
    }}};
  vm.runInNewContext(section("function restoreMissionTarget(", "function nearestObjective("),sim);
  const near={x:10,z:0};
  assert.equal(sim.restoreMissionTarget(kind,near),near);
  assert.equal(calls.length,0);
  assert.equal(sim.restoreMissionTarget(kind,null),supplied);
  assert.deepEqual(calls,["supplied","restored-during-help"]);
  assert.equal(sim.restoreMissionTarget(kind,{x:29,z:0}),supplied);
  assert.ok(sim.currentMission.assisted);
  sim.world.supplyMissionProp=()=>null;
  assert.equal(sim.restoreMissionTarget(kind,{...near,destroyed:true}),null);
}
console.log("Mission recovery during assist cooldown verified.");

// A real input dismisses the retry hint exactly once. Pausing does not.
const resumed=[];
const retryFlow={waitingForControl:true,player:{dead:false},isPaused:true,
  respond(name){resumed.push(name)},
  window:{poki:{setPaused(value){resumed.push(value)},autoResumed(){resumed.push("input")}}}};
vm.runInNewContext(section("function resumeAutomaticRun()", "retryBtn.addEventListener"),retryFlow);
retryFlow.resumeAutomaticRun();
assert.deepEqual(resumed,[]);
retryFlow.isPaused=false;
retryFlow.resumeAutomaticRun();
retryFlow.resumeAutomaticRun();
assert.deepEqual(resumed,["retryAttack",false,"input"]);

const reminder={runTime:1,enemies:{},touchLayout:{matches:false},runHit:false,activeSuper:null,
  missionTransitioning:false,currentMission:{},openingMisses:2,player:{x:0,z:0},window:{},
  nearestWall(){return wall(thisDistance)},showLesson(name){cues.push(name)}};
let thisDistance=10;
vm.runInNewContext(section("function teach(dt)", "breakTime -= dt;")+"}",reminder);
reminder.teach(.1);
assert.equal(cues.at(-1),"approach");
thisDistance=5;
reminder.currentMission={};
reminder.teach(.1);
assert.equal(cues.at(-1),"attack");
console.log("Retry hint dismissal and near/far miss guidance passed.");
