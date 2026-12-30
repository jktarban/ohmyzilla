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
