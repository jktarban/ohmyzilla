"use strict";

// Only exercise the map queries. All interactive tests run in Game Viewer.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const source = fs.readFileSync(require.resolve("../world.js"), "utf8");
const building = (x, z, height = 2, theme = "house") =>
  ({ x, z, layers: Array(height), theme, flattened: false });

for (const mobile of [true, false]) {
  const window = { VoxelToon: { IS_MOBILE: mobile } };
  vm.runInNewContext(source, { window, VoxelToon: window.VoxelToon });
  const world = Object.create(window.CityWorld.prototype);
  const out = { range: 55 };
  const rubble = building(12, 12);
  rubble.flattened = true;
  const near = building(84, 12);
  const far = building(108, 12);
  const chunk = { biome: "city", group: { visible: false }, wx: 96, wz: 0, buildings: [near, far] };
  world.chunks = new Map([
    ["0,0", { biome: "city", wx: 0, wz: 0, buildings: [rubble, building(5, 5, 0)] }],
    ["2,0", chunk],
  ]);
  assert.equal(world.cityDestination(0, 0, "buildings", out), near);
  assert.equal(out.x, 96);
  Object.assign(near,{w:8,d:8});
  Object.assign(far,{w:8,d:8});
  const landing = {};
  assert.ok(world.wallApproach(near,landing));
  assert.ok(Math.abs(landing.x-near.x-6.6)<.001);
  const block = {...building(landing.x,landing.z),w:2,d:2};
  chunk.buildings.push(block);
  assert.ok(world.wallApproach(near,landing));
  assert.notEqual(landing.z,block.z);
  chunk.buildings.pop();
  assert.equal(chunk.group.visible, false);
  assert.equal(world.cityDestination(0, 0, "roll", out), near);
  assert.equal(world.planRoll(chunk.buildings, 96, 0, out), near);
  assert.equal(out.second, far);
  assert.equal(world.planRoll(chunk.buildings, 0, 0, out), null);
  assert.equal(out.second, null);
  near.flattened = true;
  assert.equal(world.cityDestination(0, 0, "buildings", out), far);
  assert.equal(world.cityDestination(0, 0, "roll", out), null);
  assert.ok(world.routeChunk);
  const pending = world.routeChunk;
  world.cityDestination(0, 0, "roll", out);
  assert.equal(world.routeChunk, pending);
  far.theme = "tower";
  assert.equal(world.cityDestination(0, 0, "landmarks", out), null);
  assert.equal(world.isCity(-96, 0), false);
  assert.equal(world.isCity(0, 0), true);
}
console.log("Hidden and cleared districts, landmarks, roll pairs and fallback requests verified.");

// Stub rendering only. Exercise actual chunk generation and persisted layer IDs.
class Node {
  position = {set(){}};
  rotation = {};
  scale = {setScalar(){},set(){}};
  add(){}
  remove(){}
}
for (const mobile of [false,true]) {
  const THREE = {Group:Node,Mesh:Node,MeshToonMaterial:Node,BoxGeometry:Node};
  const VoxelToon = new Proxy({IS_MOBILE:mobile}, {
    get: (obj,key) => obj[key] ?? (()=>new Node())
  });
  const window = {VoxelToon};
  vm.runInNewContext(source,{window,THREE,VoxelToon});
  const world = Object.assign(Object.create(window.CityWorld.prototype),{
    chunks:new Map(),buildingRecords:new Map(),destroyedTrees:new Set(),destroyedProps:new Set(),
    stats:{layersDestroyed:0,buildingsDestroyed:0},worldGroup:new Node()
  });
  const types = new Set();
  for (let x=-12;x<=12;x++) for (let z=-12;z<=12;z++) {
    const key = world.chunkKey(x,z);
    const reload = () => {
      world.chunks.delete(key);
      world.loadChunk(x,z,true);
      return world.chunks.get(key);
    };
    const chunk = reload();
    types.add(chunk.biome);
    const tower = chunk.buildings.find(b=>b.theme==="control-tower" || b.key.endsWith(":skyline"));
    assert.ok(tower,key);
    const height = tower.layers.length;
    assert.ok(mobile ? height===8 : height>=14 && height<=18);
    if (x===2 && (z===0 || z===-1)) assert.equal(chunk.biome,"city");
    if (x===0 && z===0) {
      world.destroyBuildingLayer(tower,height-1);
      const restored = reload().buildings.find(b=>b.key===tower.key);
      assert.equal(restored.layers.length,height-1);
      while(restored.layers.length) world.destroyBuildingLayer(restored,0);
      assert.ok(reload().buildings.find(b=>b.key===tower.key).flattened);
    }
    world.chunks.delete(key);
  }
  assert.deepEqual([...types].sort(),["airport","city","lake","nature"]);
}
console.log("Skyline coverage verified across 625 chunks per device profile and persisted destruction.");
