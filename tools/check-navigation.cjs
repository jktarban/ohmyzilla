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

// Compare the generated contours and floor before and after removing each band.
{
  const window = {};
  vm.runInNewContext(source.replace("  window.CityWorld =", "  window.bands = mountainTerraces; window.CityWorld ="), {window, VoxelToon:{}});
  const world = Object.create(window.CityWorld.prototype);
  world.mountainDamage = new Map();
  const chunk = {wx:96,wz:0,group:{visible:true,remove(){}},terraces:window.bands.slice()};
  world.chunks = new Map([["2,0",chunk]]);
  for (let n=0; n<=9; n++) {
    let peak = 0, px, pz;
    for (let x=-23;x<24;x+=2) for (let z=-23;z<24;z+=2) {
      let top = .2;
      for (const band of chunk.terraces) if (band) for (const box of band.boxes) {
        if (box.z===z && Math.abs(x-box.x)<box.w/2) top = Math.max(top,box.h);
      }
      assert.equal(world.mountainFloorAt(x+96,z),top);
      if (top>peak) { peak=top; px=x+96; pz=z; }
    }
    if (!n) assert.equal(peak,20);
    if (n<9) assert.ok(world.breakMountainAt(px,peak,pz,.5,1));
    else assert.equal(peak,.2);
  }
  world.chunks.clear();
  assert.equal(world.mountainFloorAt(89,-7),.2);
  console.log("Mountain contours, all nine damage bits and unloaded floor verified.");
}
