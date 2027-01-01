"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const THREE = require("../three.min.js");
const window = { TitanFight:class { reset(){ this.active=null; } } };
const ctx = {window,THREE,navigator:{userAgent:"Android"}};
const load = file => vm.runInNewContext(fs.readFileSync(require.resolve("../"+file),"utf8"),ctx);
load("voxel-toon.js");
ctx.VoxelToon=window.VoxelToon;
load("enemies.js");
const zilla = ctx.VoxelToon.createGodzillaRig();
const colors = part => Array.from(part.children[0].children[0].geometry.attributes.color.array);
const parts = [zilla.leftArm,zilla.rightArm,zilla.tail3,zilla.torsoGroup,zilla.headPivot];
const base = parts.map(colors);
let length = 1;
for(let i=1;i<=5;i++){
  const newLength = zilla.updateAppearance([i,i,i],.25);
  assert.ok(newLength>length);
  length=newLength;
  assert.deepEqual(colors(zilla.headPivot).slice(0,10*72),base[4].slice(0,10*72),"preserve face and eyes");
  parts.forEach((p,k)=>assert.notDeepEqual(colors(p),base[k]));
}
assert.equal(zilla.updateAppearance([0,0,0],.01),1);
assert.deepEqual(parts.map(colors),base);

for(let tier=1;tier<=4;tier++){
  zilla.updateAppearance([0,0,0],.25,tier);
  assert.notDeepEqual(colors(zilla.tail3),base[2]);
  if(tier>=2) assert.notDeepEqual(colors(zilla.leftArm),base[0]);
  if(tier>=3) assert.notDeepEqual(colors(zilla.torsoGroup),base[3]);
}
assert.equal(zilla.updateAppearance([0,0,0],.25,0),1);
assert.deepEqual(parts.map(colors),base);
const events=[];
const manager = new window.EnemyManager(new THREE.Scene(),{
  onDozer:action=>events.push(action),
  onLaunchedBuilding:()=>events.push("building"),
  onLaunchedObject:p=>events.push(p.tag),
  onThrow:()=>events.push("throw")
});
const player={x:0,y:.2,z:0,facing:0};
const world={activeBuildings:[],activeTrees:[],activeProps:[],cars:[],isCity:()=>true,
  isInWater:()=>false,crossesSoccerGoal:()=>false,getBuildingTopY:()=>30,
  destroyBuildingLayer(b,floor){assert.ok(floor>=0 && floor<10);return {};}};
const tank=manager.pool.find(e=>e.spec.id==="tank");
function reset(){
  manager.resetAll();
  events.length=0;
  world.activeBuildings.length=world.activeTrees.length=world.activeProps.length=world.cars.length=0;
  Object.assign(tank,{active:true,isBoss:false,y:.2,x:0,z:2,hp:2,launchTime:0});
}
reset();
tank.isBoss=true;
assert.equal(manager.grabNearby(player,world),false);
tank.isBoss=false;
manager.titans.active=tank;
assert.equal(manager.grabNearby(player,world),false);
for(const fps of [20,60,120]) for(const tag of ["car","tree","prop","building"]){
  reset();
  assert.ok(manager.grabNearby(player,world));
  assert.equal(manager.damageEnemy(tank,99),null);
  assert.equal(manager.grabNearby(player,world),false);
  manager.throwQueued=true;
  for(let i=0;i<fps && manager.carried;i++) manager.updateCarry(1/fps,player,0);
  assert.equal(manager.carried,null);
  const p={x:0,z:21,y:1,radius:1.5,tag};
  if(tag==="tree") world.activeTrees.push(p);
  if(tag==="prop") world.activeProps.push(p);
  if(tag==="car") world.cars.push({...p,alive:true,mesh:{position:{y:.2}}});
  world.activeBuildings.push({...p,z:tag==="building"?12:29,w:4,d:4,layers:Array(10),layerHeight:3});
  for(let i=0;i<fps && tank.active;i++) manager.updateLaunchedEnemy(tank,1/fps,world);
  assert.deepEqual(events,["throw",tag]);
  assert.equal(tank.active,false);
}
for(const list of ["activeProps","activeTrees","cars"]){
  reset();
  const target={tag:list,x:0,y:1,z:6,radius:1,alive:true,mesh:{position:{y:.2}}};
  world[list].push(target);
  manager.launchEnemy(tank,0,1,2);
  for(let i=0;i<50 && tank.active;i++) manager.updateLaunchedEnemy(tank,1/60,world);
  assert.deepEqual(events,[list]);
}
reset();
assert.ok(manager.requestDozer(player,world));
assert.equal(manager.requestDozer(player,world),false);
const d=manager.dozer;
assert.equal(Math.hypot(d.x,d.z),80);
for(let i=0;i<360&&d.active;i++) manager.updateDozer(d,1/60,i/60,player,world);
assert.deepEqual(events,["approach","warning","ram","crash"]);
assert.ok(manager.requestDozer(player,world));
assert.equal(manager.damageEnemy(d,1).dozer,true);
console.log("Appearance reset, boss exclusion, carry, swept throws at 20/60/120 FPS and single dozer charge passed.");
