"use strict";
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const THREE=require("../three.min.js");
for (const userAgent of ["Android","Desktop"]) {
  const window={};
  const context={THREE,window,navigator:{userAgent},performance};
  const load=name=>vm.runInNewContext(fs.readFileSync(require.resolve("../"+name),"utf8"),context);
  load("voxel-toon.js");
  context.VoxelToon=window.VoxelToon;
  load("world.js");
  const world=new window.CityWorld(new THREE.Scene());
  function ship(){
    const key=world.chunkKey(-2,0);
    const old=world.chunks.get(key);
    if(old) world.worldGroup.remove(old.group);
    world.chunks.delete(key);
    world.loadChunk(-2,0,true);
    world.rebuildActiveLists();
    return world.chunks.get(key).buildings.find(b=>b.theme==="liner");
  }
  let b=ship();
  assert.equal(b.layers.length,6);
  assert.equal(world.destroyBuildingLayer(b,2).droppedCount,3);
  for(let frame=0;frame<90;frame++)world.updateBuildings(1/60);
  assert.equal(world.getBuildingTopY(b),15.2);
  b=ship();
  assert.deepEqual(Array.from(b.layers,l=>l.origIndex),[0,1,3,4,5]);
  while(b.layers.length)world.destroyBuildingLayer(b,b.layers.length-1);
  b=ship();
  assert.ok(b.flattened && !b.layers.length && !b.rubbleMesh);
  for (const kind of ["bowled","fuel"]) {
    const prop=world.supplyMissionProp(kind,0,0);
    assert.ok(prop);
    prop.x=30;prop.z=0;
    assert.equal(world.supplyMissionProp(kind,0,0),prop);
    assert.ok(Math.hypot(prop.x,prop.z)<=26);
    assert.ok(world.destroyProp(prop));
    assert.equal(world.supplyMissionProp(kind,0,0),prop);
    assert.ok(!prop.destroyed && prop.mesh.visible);
    world.clearMissionProps();
  }
  const truck=world.sendTraffic("fuel",0,0,0);
  assert.equal(truck.kind,"fuel");
  const range=Math.hypot(truck.x,truck.z);
  world.updateCars(.25,0,0);
  assert.ok(Math.hypot(truck.x,truck.z)<range);
  assert.equal(world.sendTraffic("fuel",0,0,0),truck);
  assert.ok(world.destroyProp(truck));
  assert.ok(!world.destroyProp(truck));
  for(const c of world.cars)c.alive=false;
  assert.ok(world.sendTraffic("cars",0,0,0));
  assert.equal(world.cars.filter(c=>c.alive).length,3);
  assert.ok(world.supplyBowling(0,0));
  assert.equal(world.supplies.filter(p=>p.toy&&!p.destroyed).length,3);
  world.clearMissionProps();
  assert.ok(world.supplies.every(p=>p.destroyed&&!p.mesh.visible));
}
console.log("Cruise deck collapse, streaming, sinking and pooled mission assists passed.");
