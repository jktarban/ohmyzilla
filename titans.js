"use strict";

(function () {
  const IS_MOBILE = Boolean(window.VoxelToon && window.VoxelToon.IS_MOBILE);

  // Dimensions are in world units. Zilla stands about five units tall.
  // Original copyright-safe Titan roster with distinct silhouettes & attack patterns.
  const specs = [
    { id: "storm_hydra", name: "STORM HYDRA", hp: 120, color: 0xeeb84a, dark: 0x98521e, radius: 6.2, speed: 8.2, reach: 23, altitude: 0, windup: 1.25, rest: 2.3 },
    { id: "magma_wyvern", name: "MAGMA WYVERN", hp: 82, color: 0xd04b27, dark: 0x61283a, radius: 5, speed: 13.5, reach: 25, altitude: 12, windup: 0.95, rest: 2.8 },
    { id: "tusk_colossus", name: "TUSK COLOSSUS", hp: 104, color: 0x9f6946, dark: 0x57382d, radius: 6, speed: 8.2, reach: 13, altitude: 0, windup: 0.9, rest: 1.7 },
    { id: "abyss_stalker", name: "ABYSS STALKER", hp: 88, color: 0x9f9476, dark: 0x51455a, radius: 6.8, speed: 10.5, reach: 20, altitude: 0, windup: 0.8, rest: 1.25 },
    { id: "crag_titan", name: "CRAG TITAN", hp: 135, color: 0x737a6b, dark: 0x424954, radius: 8, speed: 6.2, reach: 17, altitude: 0, windup: 1.45, rest: 2.4 },
    { id: "solar_moth", name: "SOLAR MOTH", hp: 86, color: 0xf49a40, dark: 0x232035, radius: 5.6, speed: 10.5, reach: 22, altitude: 9, windup: 1.1, rest: 2.6 },
  ];

  const ivory = 0xffedbd;
  const hot = 0xff7131;
  const eye = 0xfe6653;
  const glowCyan = 0x70ddff;
  const block = (x, y, z, w, h, d, color) => ({ x, y, z, w, h, d, color });

  function addOutlinedPart(parent, boxes, bodyMat, outlineMat, outlinePad = 0.24) {
    const geom = VoxelToon.buildVoxelGeometry(boxes);
    const mesh = new THREE.Mesh(geom, bodyMat);
    mesh.castShadow = !IS_MOBILE;
    mesh.receiveShadow = !IS_MOBILE;
    parent.add(mesh);

    if (outlinePad > 0 && outlineMat) {
      const outBoxes = boxes.map((b) => ({
        x: b.x,
        y: b.y,
        z: b.z,
        w: b.w + outlinePad * 2,
        h: b.h + outlinePad * 2,
        d: b.d + outlinePad * 2,
        color: 0x22182d,
      }));
      parent.add(new THREE.Mesh(VoxelToon.buildVoxelGeometry(outBoxes), outlineMat));
    }
  }

  function buildTitan(spec, outlineMat) {
    const group = new THREE.Group();
    const bodyMat = VoxelToon.getToonVertexMaterial().clone();
    const size = spec.id === "tusk_colossus" ? 1.28 : spec.id === "crag_titan" ? 1.12 : 1;

    // Dedicated bodyPivot lets us animate breathing, rearing, diving & squash-stretch cleanly
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const wings = [];
    const hindWings = [];
    const limbs = [];
    const heads = [];
    const jaws = [];
    const tails = [];
    const extras = []; // trunk, tentacles, antennae
    const body = [];
    const { id, color, dark } = spec;

    const pivot = (parent, list, x, y, z, boxes, pad = 0.22) => {
      const part = new THREE.Group();
      part.position.set(x, y, z);
      addOutlinedPart(part, boxes, bodyMat, outlineMat, pad);
      parent.add(part);
      if (list) list.push(part);
      return part;
    };

    if (id === "storm_hydra") {
      // STORM HYDRA: 3-headed golden lightning dragon with giant wings, snapping jaws & twin whipping tails!
      const torsoY = 7.0;
      body.push(
        block(0, torsoY, 0, 6.2, 8.2, 7.8, color),
        block(0, torsoY - 0.6, 3.6, 4.4, 5.8, 1.4, ivory), // armored chest plates
        block(0, torsoY + 1.2, 4.2, 2.2, 1.8, 0.5, glowCyan), // storm core
        block(0, torsoY - 1.5, -3.6, 3.6, 2.8, 4.8, dark),
        block(0, torsoY + 2.2, -3.4, 1.4, 2.2, 2.2, ivory) // back ridge
      );
      for (const side of [-1, 1]) {
        // Giant dragon wings
        const feathers = [];
        for (let step = 0; step < 6; step++) {
          const x = side * (1.6 + step * 2.15);
          const depth = 9.8 - step * 1.28;
          const z = -0.6 - step * 0.72;
          feathers.push(block(x, 0, z, 2.3, 0.82, depth, dark));
          feathers.push(block(x, 0.45, z + 0.55, 2.0, 0.28, depth * 0.8, color));
          feathers.push(block(x, 0.45, z - depth * 0.3, 2.0, 0.28, depth * 0.2, 0xfef08a));
        }
        const wing = pivot(bodyPivot, wings, side * 2.5, torsoY + 1.4, -0.3, feathers, IS_MOBILE ? 0 : 0.2);
        wing.userData.side = side;

        // Articulated stompy clawed legs
        const leg = pivot(bodyPivot, limbs, side * 2.2, 5.1, 0.6, [
          block(0, -2.4, 0, 2.35, 5.0, 2.7, dark),
          block(0, -4.65, 1.1, 2.65, 0.95, 3.3, color),
          block(-0.7, -4.75, 2.8, 0.55, 0.65, 0.9, ivory),
          block(0.7, -4.75, 2.8, 0.55, 0.65, 0.9, ivory),
        ], 0.22);
        leg.userData.side = side;

        // Articulated twin spiked tails!
        const tail = pivot(bodyPivot, tails, side * 1.5, 4.1, -4.8, [
          block(0, -0.3, -2.8, 1.45, 1.35, 5.8, color),
          block(0, -0.5, -6.8, 1.1, 1.05, 4.4, dark),
          block(0, -0.2, -9.2, 2.2, 1.85, 2.1, ivory), // spiked mace tip
        ], IS_MOBILE ? 0 : 0.18);
        tail.userData.side = side;
      }

      // 3 independently animated necks + horned heads + snapping jaws!
      for (const side of [-1, 0, 1]) {
        const rise = side === 0 ? 2.1 : 0;
        const neck = pivot(bodyPivot, heads, side * 2.5, 8.6, 1.2, [
          block(side * 0.52, 2.2, 0.18, 1.78, 4.9, 1.95, color),
          block(side * 0.92, 4.6 + rise * 0.5, 1.0, 1.65, 3.2 + rise, 1.75, color),
          block(side * 0.92, 6.05 + rise, 2.65, 2.35, 1.85, 3.25, color),
          block(side * 0.92, 6.3 + rise, 4.25, 1.45, 0.45, 0.3, eye), // fierce eyes
          block(side * 0.92 - 0.82, 7.2 + rise, 1.85, 0.38, 1.85, 0.48, ivory), // horn L
          block(side * 0.92 + 0.82, 7.2 + rise, 1.85, 0.38, 1.85, 0.48, ivory), // horn R
          block(side * 0.92, 7.35 + rise, 1.15, 0.45, 1.45, 0.85, glowCyan), // crown crest
        ], 0.2);
        neck.userData.side = side;
        neck.rotation.z = -side * 0.2;

        // Articulated snapping jaw attached to each head!
        const jaw = pivot(neck, jaws, side * 0.92, 5.25 + rise, 2.55, [
          block(0, -0.25, 1.4, 1.85, 0.62, 2.25, dark),
          block(0, -0.02, 1.5, 1.35, 0.24, 1.6, hot),
        ], 0);
        jaw.userData.side = side;
      }
    } else if (id === "magma_wyvern") {
      // MAGMA WYVERN: Fiery volcanic pterosaur with articulated head/beak, giant wings, talons & lava tail!
      body.push(
        block(0, 0, 0, 5.8, 3.8, 7.8, color),
        block(0, -0.9, 0.8, 4.4, 1.6, 5.6, hot), // glowing magma chest
        block(0, 1.8, -0.8, 1.4, 1.3, 4.8, dark) // back spine
      );
      for (const side of [-1, 1]) {
        const feathers = [];
        for (let step = 0; step < 6; step++) {
          const x = side * (1.7 + step * 2.25);
          const depth = 9.8 - step * 1.3;
          const z = -0.5 - step * 0.72;
          feathers.push(block(x, 0, z, 2.35, 0.78, depth, dark));
          feathers.push(block(x, 0.44, z + 0.55, 2.0, 0.26, depth * 0.78, color));
          feathers.push(block(x, 0.46, z - depth * 0.32, 2.05, 0.28, depth * 0.22, hot)); // molten edge
        }
        const wing = pivot(bodyPivot, wings, side * 2.4, 1.1, 0, feathers, IS_MOBILE ? 0 : 0.2);
        wing.userData.side = side;

        // Articulated hooked talons!
        const talon = pivot(bodyPivot, limbs, side * 1.9, -1.6, -0.8, [
          block(0, -1.5, 0, 1.35, 3.0, 1.45, dark),
          block(0, -3.1, 0.8, 1.65, 0.75, 2.1, hot),
        ], IS_MOBILE ? 0 : 0.16);
        talon.userData.side = side;
      }

      // Articulated crested wyvern head + snapping beak!
      const head = pivot(bodyPivot, heads, 0, 0.5, 3.6, [
        block(0, 0.3, 1.2, 3.4, 3.2, 3.2, dark),
        block(0, 0.15, 3.4, 1.8, 1.25, 3.1, hot), // upper volcanic beak
        block(-1.15, 2.25, 0.1, 0.65, 2.9, 1.7, dark), // crest horn L
        block(1.15, 2.25, 0.1, 0.65, 2.9, 1.7, dark), // crest horn R
        block(-1.72, 0.75, 2.1, 0.38, 0.55, 0.85, eye),
        block(1.72, 0.75, 2.1, 0.38, 0.55, 0.85, eye),
      ], 0.2);

      pivot(head, jaws, 0, -0.55, 2.3, [
        block(0, -0.25, 1.35, 1.55, 0.58, 2.65, dark),
        block(0, 0.02, 1.25, 1.1, 0.22, 1.8, 0xfef08a),
      ], 0);

      // Articulated spiked volcanic tail!
      pivot(bodyPivot, tails, 0, -0.5, -3.8, [
        block(0, 0, -2.5, 2.4, 1.9, 5.2, dark),
        block(0, 0.2, -6.2, 1.4, 1.2, 3.6, color),
        block(0, 0.4, -8.5, 2.6, 0.75, 2.2, hot), // flame spade tip
      ], IS_MOBILE ? 0 : 0.18);
    } else if (id === "solar_moth") {
      // SOLAR MOTH: Radiant celestial moth with 4 articulated wings, fluttering antennae & glowing tail!
      body.push(
        block(0, 0.2, 0.4, 4.2, 3.8, 6.2, color),
        block(0, 0.3, 1.4, 4.35, 3.9, 0.7, ivory),
        block(0, 0.3, -0.5, 4.35, 3.9, 0.7, ivory),
        block(0, 0.3, -2.2, 4.35, 3.9, 0.7, ivory)
      );
      for (const side of [-1, 1]) {
        // Upper forewings (big, vibrant with cyan eyespots)
        const foreBoxes = [];
        for (let step = 0; step < 6; step++) {
          const x = side * (1.5 + step * 2.15);
          const depth = 8.4 - step * 0.55;
          const z = 1.6 - step * 0.25;
          foreBoxes.push(block(x, 0, z, 2.3, 0.62, depth, dark));
          foreBoxes.push(block(x, 0.38, z + 0.4, 2.0, 0.24, depth * 0.78, color));
          foreBoxes.push(block(x, 0.4, z - depth * 0.3, 2.0, 0.24, depth * 0.2, ivory));
          if (step >= 2 && step <= 4) {
            foreBoxes.push(block(x, 0.56, z + 1.2, 1.95, 0.18, 2.35, 0x30203c));
            foreBoxes.push(block(x, 0.68, z + 1.2, 1.1, 0.16, 1.15, glowCyan));
          }
        }
        const foreWing = pivot(bodyPivot, wings, side * 2.0, 1.1, 0.8, foreBoxes, IS_MOBILE ? 0 : 0.18);
        foreWing.userData.side = side;

        // Lower hindwings (beat with graceful phase lag!)
        const hindBoxes = [];
        for (let step = 0; step < 4; step++) {
          const x = side * (1.2 + step * 1.85);
          const depth = 6.8 - step * 0.85;
          const z = -1.6 - step * 0.45;
          hindBoxes.push(block(x, 0, z, 2.0, 0.55, depth, dark));
          hindBoxes.push(block(x, 0.34, z, 1.7, 0.22, depth * 0.75, 0xfef08a));
        }
        const hindWing = pivot(bodyPivot, hindWings, side * 1.8, 0.7, -2.0, hindBoxes, 0);
        hindWing.userData.side = side;
      }

      // Articulated head with glowing cyan compound eyes + fluttering antennae!
      const head = pivot(bodyPivot, heads, 0, 0.35, 3.6, [
        block(0, 0, 0.8, 3.4, 3.0, 2.6, dark),
        block(-1.55, 0.35, 1.65, 1.2, 1.45, 0.8, glowCyan),
        block(1.55, 0.35, 1.65, 1.2, 1.45, 0.8, glowCyan),
      ], 0.18);

      for (const side of [-1, 1]) {
        const ant = pivot(head, extras, side * 1.15, 1.45, 1.1, [
          block(side * 0.2, 1.1, 0.1, 0.38, 2.4, 0.52, ivory),
          block(side * 0.85, 2.2, 0.1, 1.4, 0.45, 0.48, glowCyan),
        ], 0);
        ant.userData.side = side;
      }

      // Articulated glowing abdomen/tail!
      pivot(bodyPivot, tails, 0, 0.1, -2.8, [
        block(0, -0.2, -2.2, 3.4, 3.0, 4.6, color),
        block(0, -0.2, -2.0, 3.55, 3.1, 0.65, ivory),
        block(0, -0.2, -3.6, 2.4, 2.2, 1.4, glowCyan),
      ], IS_MOBILE ? 0 : 0.18);
    } else if (id === "tusk_colossus") {
      // TUSK COLOSSUS: Mammoth-gorilla earth titan with swinging trunk, tusks & giant knuckle-slam arms!
      const y = 6.4;
      body.push(
        block(0, y, 0, 8.2, 7.6, 9.4, color),
        block(0, y + 3.8, -0.8, 7.4, 1.8, 7.6, dark), // shaggy shoulder ridge
        block(-2.8, y + 2.2, 3.4, 3.1, 3.8, 4.2, color), // shoulder hump L
        block(2.8, y + 2.2, 3.4, 3.1, 3.8, 4.2, color) // shoulder hump R
      );

      // Articulated massive head + huge curved ivory tusks!
      const head = pivot(bodyPivot, heads, 0, y - 0.6, 4.4, [
        block(0, 0, 1.2, 5.1, 4.5, 4.6, dark),
        block(-1.4, 0.6, 3.55, 0.88, 0.55, 0.35, eye),
        block(1.4, 0.6, 3.55, 0.88, 0.55, 0.35, eye),
        // Giant sweeping ivory tusks!
        block(-2.45, 1.8, 2.6, 1.2, 5.5, 1.25, ivory),
        block(-2.2, 4.7, 3.15, 0.78, 1.7, 0.95, ivory),
        block(2.45, 1.8, 2.6, 1.2, 5.5, 1.25, ivory),
        block(2.2, 4.7, 3.15, 0.78, 1.7, 0.95, ivory),
      ], 0.22);

      // Articulated swinging mammoth trunk!
      pivot(head, extras, 0, -1.2, 3.3, [
        block(0, -1.4, 0.4, 1.55, 3.4, 1.65, color),
        block(0, -3.2, 1.0, 1.4, 1.4, 2.2, color),
      ], 0.16);

      // 4 massive articulated gorilla-mammoth limbs (front arms are HUGE knuckle-slammers!)
      for (const side of [-1, 1]) {
        for (let leg = 0; leg < 2; leg++) {
          const front = leg === 1;
          const limb = pivot(bodyPivot, limbs, side * 3.35, y - 0.6, front ? 3.1 : -3.2, [
            block(0, -1.1, 0, front ? 3.5 : 2.9, front ? 3.6 : 2.2, 2.8, color),
            block(0, -3.4, 0.2, front ? 3.1 : 2.6, 4.1, 2.9, dark),
            block(0, -y + 1.15, 0.75, front ? 3.4 : 2.95, 1.1, 3.5, dark),
          ], 0.22);
          limb.userData.side = side;
          limb.userData.front = front;
        }
      }

      // Articulated stubby mammoth tail
      pivot(bodyPivot, tails, 0, y - 1.2, -4.6, [
        block(0, -0.8, -1.2, 1.6, 1.6, 2.8, dark),
        block(0, -1.6, -2.5, 1.9, 1.2, 1.6, ivory),
      ], 0);
    } else if (id === "abyss_stalker") {
      // ABYSS STALKER: Towering armored kraken-spider with spiral shell, 4 writhing tentacles & 6 scuttling legs!
      const y = 7.2;
      body.push(
        block(0, y, 0, 8.0, 5.8, 9.2, color),
        block(0, y + 3.6, -1.3, 7.4, 2.4, 7.0, 0xbdab84), // spiral shell base
        block(0, y + 5.1, -1.4, 4.9, 1.6, 4.6, 0xd1bf97), // shell peak
        block(0, y + 6.2, -1.5, 2.6, 1.1, 2.6, ivory) // shell crest
      );

      // Articulated cephalopod head + glowing eyes
      const head = pivot(bodyPivot, heads, 0, y - 0.8, 4.4, [
        block(0, 0, 1.1, 5.0, 4.2, 4.6, dark),
        block(-1.45, 0.55, 3.45, 0.9, 0.55, 0.35, eye),
        block(1.45, 0.55, 3.45, 0.9, 0.55, 0.35, eye),
      ], 0.2);

      // 4 independently writhing kraken face tentacles!
      for (const side of [-1, 1]) {
        for (let t = 0; t < 2; t++) {
          const tent = pivot(head, extras, side * (1.25 + t * 0.95), -1.1, 3.2, [
            block(0, -1.6, 0.3, 0.72, 3.6, 0.82, t === 0 ? 0xaa6171 : 0x734556),
            block(side * 0.25, -3.5, 0.7, 0.55, 1.6, 0.68, 0xef9a9a),
          ], 0);
          tent.userData.side = side;
          tent.userData.idx = t;
        }
      }

      // 6 long articulated armored spider-legs!
      for (const side of [-1, 1]) {
        for (let leg = 0; leg < 3; leg++) {
          const z = -4.0 + leg * 4.0;
          const limb = pivot(bodyPivot, limbs, side * 3.2, y - 0.6, z, [
            block(side * 2.45, -0.7, 0, 5.6, 1.75, 2.2, color),
            block(side * 4.8, -2.9, 0.2, 1.25, 4.4, 1.45, dark),
            block(side * 5.0, -y + 1.1, 0.65, 1.35, 1.15, 1.9, ivory),
          ], IS_MOBILE ? 0 : 0.18);
          limb.userData.side = side;
          limb.userData.row = leg;
        }
      }
    } else {
      // CRAG TITAN: Walking snow-capped mountain colossus with roaring horned head, pillar legs & boulder tail!
      const y = 5.9;
      body.push(
        block(0, y, 0, 12.8, 7.4, 14.0, color),
        block(0, 10.4, -0.8, 13.0, 3.2, 12.0, 0x698054), // mossy plateau
        block(-1.8, 13.2, -1.6, 9.6, 3.1, 9.2, color), // cliff ridge
        block(-2.45, 15.4, -2.1, 5.3, 2.6, 5.8, dark), // mountain summit
        block(-2.55, 17.0, -2.2, 3.5, 1.3, 4.2, 0xd3e1d1), // snow cap
        block(3.8, 12.5, 1.8, 3.2, 1.8, 3.8, 0x698c53) // pine terrace
      );

      // Articulated horned bull-dragon head + snapping jaw!
      const head = pivot(bodyPivot, heads, 0, y - 0.9, 6.2, [
        block(0, 0.3, 1.4, 6.4, 4.2, 4.6, dark),
        block(-1.55, 0.8, 3.75, 0.9, 0.55, 0.35, eye),
        block(1.55, 0.8, 3.75, 0.9, 0.55, 0.35, eye),
        block(-2.5, 1.5, 2.2, 1.1, 3.1, 1.4, ivory), // giant horn L
        block(2.5, 1.5, 2.2, 1.1, 3.1, 1.4, ivory), // giant horn R
      ], 0.22);

      pivot(head, jaws, 0, -1.35, 1.9, [
        block(0, -0.35, 1.25, 4.6, 1.0, 3.2, color),
        block(0, 0.1, 1.35, 3.4, 0.3, 2.2, hot),
      ], 0);

      // 4 massive stone-pillar legs
      for (const side of [-1, 1]) {
        for (let leg = 0; leg < 2; leg++) {
          const front = leg === 1;
          const limb = pivot(bodyPivot, limbs, side * 4.5, y - 0.65, front ? 3.2 : -3.4, [
            block(0, -1.0, 0, 3.1, 2.3, 2.8, color),
            block(0, -3.1, 0.2, 2.8, 4.0, 3.0, dark),
            block(0, -y + 1.1, 0.65, 3.3, 1.05, 3.6, dark),
          ], 0.22);
          limb.userData.side = side;
          limb.userData.front = front;
        }
      }

      // Articulated boulder-club tail!
      pivot(bodyPivot, tails, 0, y - 1.2, -6.8, [
        block(0, -0.3, -2.2, 3.0, 2.6, 4.8, dark),
        block(0, -0.4, -5.2, 3.6, 3.0, 3.2, color),
      ], IS_MOBILE ? 0 : 0.2);
    }

    addOutlinedPart(bodyPivot, body, bodyMat, outlineMat, 0.26);
    group.visible = false;
    return { group, bodyPivot, bodyMat, wings, hindWings, limbs, heads, jaws, tails, extras, size };
  }

  class TitanFight {
    constructor(scene, enemyManager) {
      this.enemies = enemyManager;
      this.callbacks = enemyManager.callbacks;
      this.active = null;
      const outlineMat = VoxelToon.getEnemyOutlineMaterial ? VoxelToon.getEnemyOutlineMaterial() : VoxelToon.getOutlineMaterial();
      this.rigs = specs.map((spec) => {
        const model = buildTitan(spec, outlineMat);
        scene.add(model.group);
        return model;
      });
      this.marker = new THREE.Mesh(
        new THREE.RingGeometry(0.88, 1, 40),
        new THREE.MeshBasicMaterial({
          color: 0xff7353,
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        })
      );
      this.marker.rotation.x = -Math.PI / 2;
      this.marker.visible = false;
      scene.add(this.marker);
      this.result = { isBoss: true, isTitan: true };
      this.slot = {};
      this.bag = [];
      this.lastIndex = -1;
    }

    nextRandomIndex() {
      if (!this.bag.length) {
        for (let k = 0; k < specs.length; k++) this.bag.push(k);
        for (let k = this.bag.length - 1; k > 0; k--) {
          const j = Math.floor(Math.random() * (k + 1));
          const tmp = this.bag[k];
          this.bag[k] = this.bag[j];
          this.bag[j] = tmp;
        }
        // Avoid spawning the exact same Titan twice in a row across bag refills.
        if (this.bag.length > 1 && this.bag[this.bag.length - 1] === this.lastIndex) {
          const tmp = this.bag[0];
          this.bag[0] = this.bag[this.bag.length - 1];
          this.bag[this.bag.length - 1] = tmp;
        }
      }
      const next = this.bag.pop();
      this.lastIndex = next;
      return next;
    }

    spawn(index, x, z, distance = 84) {
      if (this.active) return this.active;
      const i = typeof index === "number" && index >= 0 ? index % specs.length : this.nextRandomIndex();
      const spec = specs[i];
      const model = this.rigs[i];
      const angle = Math.random() * Math.PI * 2;
      const boss = this.slot;
      boss.spec = spec;
      boss.model = model;
      boss.name = spec.name;
      boss.isTitan = true;
      boss.hp = boss.maxHp = spec.hp;
      boss.x = x + Math.sin(angle) * distance;
      boss.z = z + Math.cos(angle) * distance;
      boss.y = spec.altitude ? spec.altitude + 6 : 0.2;
      boss.phase = "approach";
      boss.timer = 0;
      boss.hits = 0;
      boss.smashTimer = 0;
      boss.stepDustTimer = 0;
      boss.flash = 0;
      boss.hurtJiggle = 0;
      boss.slamSquash = 0;
      boss.attackPose = 0;
      boss.walkPhase = 0;
      boss.aimX = x;
      boss.aimZ = z;
      boss.yaw = angle + Math.PI;
      model.bodyMat.color.setHex(0xffffff);
      model.group.position.set(boss.x, boss.y, boss.z);
      model.group.scale.setScalar(model.size);
      model.group.visible = true;
      this.active = boss;
      return boss;
    }

    reset() {
      if (this.active) {
        this.active.model.bodyMat.color.setHex(0xffffff);
        this.active.model.group.visible = false;
      }
      this.active = null;
      this.marker.visible = false;
    }

    damage(damage, onHit) {
      const boss = this.active;
      if (!boss) return;
      const hit = this.result;
      boss.hp -= damage * (boss.phase === "recover" ? 1.5 : 1);
      boss.flash = 0.14;
      boss.hurtJiggle = 1.0;
      hit.killed = boss.hp <= 0;
      hit.x = boss.x;
      hit.y = boss.y + 3.5;
      hit.z = boss.z;
      hit.name = boss.name;
      hit.tint = boss.spec.color;
      if (hit.killed) this.reset();
      onHit(hit);
    }

    sphereHit(x, y, z, radius, damage, onHit) {
      const boss = this.active;
      if (!boss) return false;
      const dy = Math.max(0, boss.y - 1.6 - y, y - (boss.y + 12));
      if (Math.hypot(x - boss.x, dy, z - boss.z) <= boss.spec.radius + radius) {
        this.damage(damage, onHit);
        return true;
      }
      return false;
    }

    beamHit(x, z, fx, fz, length, width, damage, onHit) {
      const boss = this.active;
      if (!boss) return;
      const dx = boss.x - x;
      const dz = boss.z - z;
      const projection = Math.max(0, Math.min(length, dx * fx + dz * fz));
      if (Math.hypot(dx - fx * projection, dz - fz * projection) <= boss.spec.radius + width) {
        this.damage(damage, onHit);
      }
    }

    target(boss, x, z) {
      boss.aimX = x;
      boss.aimZ = z;
      boss.yaw = Math.atan2(x - boss.x, z - boss.z);
    }

    impact(boss, x, z, radius, damage, player, world) {
      const y = world.mountainFloorAt(x, z);
      boss.slamSquash = 1.0;
      this.callbacks.onTitanImpact?.(x, y, z, radius, boss.spec.color);
      if (Math.hypot(player.x - x, player.z - z) < radius && player.y < y + 3.2) {
        this.callbacks.onPlayerHit?.(damage, x, y + 1, z);
      }
      this.smash(boss, world, x, z, radius * 0.7);
    }

    smash(boss, world, x, z, radius) {
      for (const b of world.activeBuildings) {
        if (b.flattened || Math.abs(b.x - x) > b.w / 2 + radius || Math.abs(b.z - z) > b.d / 2 + radius) continue;
        const result = world.destroyBuildingLayer(b, 0);
        if (result) this.callbacks.onEnemyDestroyLayer?.(result);
        break;
      }
      for (const car of world.cars) {
        if (car.alive && Math.hypot(car.x - x, car.z - z) < radius && world.smashCar(car)) this.callbacks.onEnemySmashCar?.(car);
      }
      for (const prop of world.activeProps) {
        if (!prop.destroyed && Math.hypot(prop.x - x, prop.z - z) < radius && world.destroyProp(prop)) this.callbacks.onEnemySmashProp?.(prop);
      }
    }

    volley(boss, player, fan) {
      const fX = Math.sin(boss.yaw);
      const fZ = Math.cos(boss.yaw);
      const ry = boss.y + (fan ? 2 : 12);
      for (let lane = fan ? -2 : -1; lane <= (fan ? 2 : 1); lane++) {
        const offset = lane * (fan ? 4 : 3);
        this.enemies.fireProjectile(
          boss.x + fZ * lane * 2.7 + fX * 2,
          ry,
          boss.z - fX * lane * 2.7 + fZ * 2,
          boss.aimX + fZ * offset,
          player.y + 1.5,
          boss.aimZ - fX * offset,
          fan ? 20 : 29,
          fan ? 10 : 16,
          fan ? 0x73edff : 0xfacc15
        );
      }
    }

    strike(boss, player, world) {
      const id = boss.spec.id;
      const fx = Math.sin(boss.yaw);
      const fz = Math.cos(boss.yaw);
      boss.hits++;
      boss.attackPose = 0.34;
      switch (id) {
        case "storm_hydra":
          this.volley(boss, player, false);
          boss.slamSquash = 0.7;
          break;
        case "solar_moth":
          this.volley(boss, player, true);
          this.impact(boss, boss.x, boss.z, 10, 11, player, world);
          break;
        case "tusk_colossus": {
          const side = boss.hits === 1 ? -1 : 1;
          this.impact(boss, boss.x + fx * 7 + fz * side * 4, boss.z + fz * 7 - fx * side * 4, 7, 19, player, world);
          if (boss.hits === 1) { boss.timer = 0.38; return; }
          break;
        }
        case "abyss_stalker":
          this.impact(boss, boss.aimX, boss.aimZ, 3.7, 13, player, world);
          if (boss.hits < 3) { this.target(boss, player.x, player.z); boss.timer = 0.44; return; }
          break;
        case "crag_titan":
          this.impact(boss, boss.x, boss.z, 8 + boss.hits * 4.5, 24, player, world);
          if (boss.hits < 3) { boss.timer = 0.44; return; }
          break;
        case "magma_wyvern":
          this.impact(boss, boss.x, boss.z, 11, 22, player, world);
          break;
      }
      boss.phase = "recover";
      boss.timer = boss.spec.rest;
      this.marker.visible = false;
    }

    telegraph(boss, world, time) {
      let x = boss.aimX;
      let z = boss.aimZ;
      let radius = 5;
      const { id } = boss.spec;
      if (id === "crag_titan") {
        x = boss.x;
        z = boss.z;
        radius = 8 + (boss.hits + 1) * 4.5;
      } else if (id === "tusk_colossus") {
        const side = boss.hits === 0 ? -1 : 1;
        x = boss.x + Math.sin(boss.yaw) * 7 + Math.cos(boss.yaw) * side * 4;
        z = boss.z + Math.cos(boss.yaw) * 7 - Math.sin(boss.yaw) * side * 4;
        radius = 7;
      } else if (id === "magma_wyvern") radius = 11;
      else if (id === "abyss_stalker") radius = 3.7;
      const progress = 1 - Math.min(1, Math.max(0, boss.timer) / boss.spec.windup);
      const pulse = 1 + Math.sin(time * 24) * 0.05 * progress;
      this.marker.position.set(x, world.mountainFloorAt(x, z) + 0.1, z);
      this.marker.scale.setScalar(radius * pulse);
      this.marker.material.opacity = 0.45 + 0.48 * progress;
      this.marker.visible = true;
    }

    update(dt, time, player, world) {
      const boss = this.active;
      if (!boss) return;
      const { spec, model } = boss;
      const id = spec.id;
      const dx = player.x - boss.x;
      const dz = player.z - boss.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      boss.timer -= dt;
      let altitude = spec.altitude;
      let walking = false;

      if (boss.phase === "approach") {
        this.target(boss, player.x, player.z);
        const stop = id === "abyss_stalker" ? 11 : spec.reach * 0.7;
        if (dist > stop) {
          const step = Math.min(dist - stop, spec.speed * dt);
          boss.x += (dx / dist) * step;
          boss.z += (dz / dist) * step;
          walking = true;
        } else {
          boss.phase = "windup";
          boss.timer = spec.windup;
          boss.hits = 0;
        }
      } else if (boss.phase === "windup") {
        this.telegraph(boss, world, time);
        if (boss.timer <= 0) {
          if (id === "magma_wyvern") {
            boss.phase = "dive";
            boss.timer = 0.7;
          } else this.strike(boss, player, world);
        }
      } else if (boss.phase === "dive") {
        const move = Math.min(1, dt / Math.max(dt, boss.timer + dt));
        boss.x += (boss.aimX - boss.x) * move;
        boss.z += (boss.aimZ - boss.z) * move;
        altitude = Math.max(0.6, (spec.altitude * boss.timer) / 0.7);
        if (boss.timer <= 0) this.strike(boss, player, world);
      } else {
        // All Titan weak points stay low and reachable during recovery.
        altitude = spec.altitude ? 1.2 : 0;
        if (dist > spec.radius + 3.5) {
          const step = Math.min(dist - spec.radius - 3.5, spec.speed * 0.45 * dt);
          boss.x += (dx / dist) * step;
          boss.z += (dz / dist) * step;
        }
        if (boss.timer <= 0) boss.phase = "approach";
      }

      if (walking && !spec.altitude) {
        boss.smashTimer -= dt;
        if (boss.smashTimer <= 0) {
          boss.smashTimer = 0.38;
          this.smash(boss, world, boss.x, boss.z, spec.radius * 0.8);
        }
        boss.stepDustTimer -= dt;
        if (boss.stepDustTimer <= 0) {
          boss.stepDustTimer = id === "crag_titan" ? 0.48 : 0.34;
          this.callbacks.onTitanStep?.(boss.x, world.mountainFloorAt(boss.x, boss.z) + 0.2, boss.z, spec.radius * 0.45);
        }
      }

      const floor = world.mountainFloorAt(boss.x, boss.z);
      const hoverBob = spec.altitude
        ? Math.sin(time * (id === "solar_moth" ? 5.5 : 3.6)) * (boss.phase === "recover" ? 0.45 : 1.15)
        : 0;
      const walkBob = walking && !spec.altitude ? Math.abs(Math.sin(boss.walkPhase)) * 0.52 : 0;
      boss.y += (floor + altitude + hoverBob - boss.y) * Math.min(1, dt * (boss.phase === "dive" ? 12 : 6));

      boss.flash = Math.max(0, boss.flash - dt);
      boss.hurtJiggle = Math.max(0, boss.hurtJiggle - dt * 5.2);
      boss.slamSquash = Math.max(0, boss.slamSquash - dt * 3.8);
      boss.attackPose = Math.max(0, boss.attackPose - dt);

      const follow = boss.attackPose / 0.34;
      const wind = boss.phase === "windup" ? 1 - Math.min(1, Math.max(0, boss.timer) / spec.windup) : 0;
      const diving = boss.phase === "dive";
      const recovering = boss.phase === "recover";

      // Advance walk cycle
      if (walking) {
        boss.walkPhase += dt * (id === "abyss_stalker" ? 9.5 : id === "crag_titan" ? 4.8 : 6.4);
      }

      // Crisp white hurt flash + warm windup charge pulse!
      if (boss.flash > 0) {
        model.bodyMat.color.setHex(0xffffff);
        model.bodyMat.emissive?.setHex(0x888888);
      } else if (wind > 0.15) {
        const pulse = Math.sin(time * 28) > 0;
        model.bodyMat.color.setHex(pulse ? 0xfff3c4 : 0xffffff);
        model.bodyMat.emissive?.setHex(pulse ? 0x442200 : 0x000000);
      } else {
        model.bodyMat.color.setHex(0xffffff);
        model.bodyMat.emissive?.setHex(0x000000);
      }

      // Position & overall juicy squash-and-stretch
      model.group.position.set(boss.x, boss.y + walkBob, boss.z);
      model.group.rotation.set(0, boss.yaw, 0, "YXZ");

      const breath = Math.sin(time * (recovering ? 6.5 : 3.0)) * (recovering ? 0.045 : 0.025);
      const jiggle = Math.sin(boss.hurtJiggle * Math.PI * 2) * 0.11 * boss.hurtJiggle;
      const slam = Math.sin(boss.slamSquash * Math.PI) * 0.22;
      const windSwell = wind * 0.08 + Math.sin(time * 32) * 0.025 * wind;
      const sx = model.size * (1 + slam + jiggle + windSwell - breath * 0.5);
      const sy = model.size * (1 - slam * 0.85 - jiggle * 0.8 + windSwell + breath);
      const sz = model.size * (1 + slam + jiggle + windSwell - breath * 0.5);
      model.group.scale.set(sx, sy, sz);

      // Torso / bodyPivot expressive pitch & roll (rearing on windup, slamming on strike, dizzy sway on recover!)
      const dizzySway = recovering ? Math.sin(time * 4.4) * 0.14 : 0;
      let bodyPitch = 0;
      let bodyRoll = walking && !spec.altitude ? Math.sin(boss.walkPhase) * 0.09 : Math.sin(time * 2.2) * 0.04;
      if (diving) {
        bodyPitch = 0.62;
      } else if (recovering) {
        bodyPitch = 0.24 + Math.sin(time * 6.5) * 0.06;
        bodyRoll = dizzySway;
      } else if (wind > 0) {
        bodyPitch = -(id === "crag_titan" || id === "tusk_colossus" ? 0.36 : 0.22) * wind;
        bodyRoll = Math.sin(time * 26) * 0.045 * wind;
      } else if (follow > 0) {
        bodyPitch = 0.32 * follow;
        if (id === "tusk_colossus") bodyRoll = (boss.hits === 1 ? -1 : 1) * 0.26 * follow;
      }
      model.bodyPivot.rotation.set(bodyPitch, recovering ? dizzySway * 0.6 : 0, bodyRoll);

      // Wings (Storm Hydra, Magma Wyvern, Solar Moth)
      const wingFreq = id === "solar_moth" ? 10.5 : id === "magma_wyvern" ? 6.2 : 4.8;
      for (let i = 0; i < model.wings.length; i++) {
        const w = model.wings[i];
        const side = w.userData.side || (i ? 1 : -1);
        if (diving) {
          w.rotation.z = side * 0.72;
          w.rotation.y = -side * 0.55;
        } else if (recovering) {
          w.rotation.z = side * (-0.38 + Math.sin(time * 3.5 + i) * 0.12);
          w.rotation.y = 0;
        } else {
          const flap = Math.sin(time * wingFreq) * (id === "solar_moth" ? 0.56 : 0.44);
          w.rotation.z = side * (flap + wind * 0.52 - follow * 0.72);
          w.rotation.y = side * (Math.cos(time * wingFreq) * 0.16 - wind * 0.24 + follow * 0.35);
        }
      }
      // Hindwings (Solar Moth figure-8 lag!)
      for (let i = 0; i < model.hindWings.length; i++) {
        const hw = model.hindWings[i];
        const side = hw.userData.side || (i ? 1 : -1);
        const flap = Math.sin(time * wingFreq - 0.85) * (recovering ? 0.12 : 0.48);
        hw.rotation.z = side * (recovering ? -0.3 + flap : flap + wind * 0.35 - follow * 0.5);
      }

      // Limbs (Legs / Gorilla Slam Arms / Scuttling Spider Legs / Talons)
      for (let i = 0; i < model.limbs.length; i++) {
        const limb = model.limbs[i];
        const side = limb.userData.side || (i % 2 === 0 ? -1 : 1);
        if (id === "abyss_stalker") {
          const phase = boss.walkPhase + (limb.userData.row || 0) * 2.1 + (side > 0 ? Math.PI : 0);
          const isFront = limb.userData.row === 2;
          if (wind > 0 && isFront) {
            limb.rotation.x = -0.85 * wind;
            limb.rotation.z = side * 0.45 * wind;
          } else if (follow > 0 && isFront) {
            limb.rotation.x = 0.78 * follow;
            limb.rotation.z = -side * 0.18 * follow;
          } else if (recovering) {
            limb.rotation.x = Math.sin(time * 2.4 + i) * 0.08;
            limb.rotation.z = side * 0.22;
          } else {
            limb.rotation.x = walking ? Math.sin(phase) * 0.46 : Math.sin(time * 2.6 + i) * 0.07;
            limb.rotation.z = walking ? Math.max(0, Math.cos(phase)) * side * 0.32 : 0;
          }
        } else if (id === "tusk_colossus" && limb.userData.front) {
          const swing = walking ? Math.sin(boss.walkPhase + (side > 0 ? Math.PI : 0)) * 0.42 : 0;
          const activeSide = (boss.hits === 0 ? -1 : 1) === side;
          const slamArm = (wind > 0 && activeSide) ? -1.25 * wind : (follow > 0 && activeSide) ? 0.92 * follow : 0;
          limb.rotation.x = recovering ? 0.25 + Math.sin(time * 4 + i) * 0.1 : swing + slamArm;
        } else if (id === "magma_wyvern") {
          limb.rotation.x = diving ? -0.75 : recovering ? 0.35 : 0.42 + Math.sin(time * 5 + i) * 0.18;
        } else {
          const phase = boss.walkPhase + i * Math.PI * 0.85;
          const stride = walking ? Math.sin(phase) * 0.44 : 0;
          const rearLift = (wind > 0 && limb.userData.front) ? -0.68 * wind : (follow > 0 && limb.userData.front) ? 0.55 * follow : 0;
          limb.rotation.x = recovering ? 0.15 : stride + rearLift;
        }
      }

      // Heads & Necks (independent snaking, roaring, dizzy droop!)
      for (let i = 0; i < model.heads.length; i++) {
        const h = model.heads[i];
        const side = h.userData.side || 0;
        if (recovering) {
          h.rotation.x = 0.38 + Math.sin(time * 5.5 + i) * 0.1;
          h.rotation.y = Math.sin(time * 3.2 + i * 1.7) * 0.28;
          h.rotation.z = -side * 0.2 + Math.sin(time * 4.4 + i) * 0.22;
        } else {
          h.rotation.x = Math.sin(time * 2.8 + i * 1.4) * 0.15 - wind * 0.42 + follow * 0.48;
          h.rotation.y = Math.sin(time * 2.3 + i * 2.1) * (id === "storm_hydra" ? 0.32 : 0.14);
          h.rotation.z = -side * (0.2 + wind * 0.16) + Math.sin(time * 3.1 + i) * 0.1;
        }
      }

      // Snapping Jaws!
      for (let i = 0; i < model.jaws.length; i++) {
        const j = model.jaws[i];
        if (recovering) {
          j.rotation.x = 0.32 + Math.sin(time * 7.5 + i) * 0.18;
        } else {
          j.rotation.x = 0.08 + Math.sin(time * 4.2 + i) * 0.08 + wind * 0.62 + follow * 0.42;
        }
      }

      // Whipping Tails!
      for (let i = 0; i < model.tails.length; i++) {
        const t = model.tails[i];
        const freq = wind > 0 ? 11.5 : walking ? 6.5 : 3.4;
        const amp = recovering ? 0.14 : wind > 0 ? 0.46 : 0.34;
        t.rotation.y = Math.sin(time * freq + i * 1.6) * amp;
        t.rotation.x = Math.cos(time * freq * 0.7 + i) * 0.16 + (id === "solar_moth" ? wind * 0.45 : 0);
      }

      // Extras: Mammoth Trunk, Kraken Tentacles, Moth Antennae!
      for (let i = 0; i < model.extras.length; i++) {
        const ex = model.extras[i];
        if (id === "tusk_colossus") {
          // Trumpeting trunk lifts high on windup, slams down on strike, droops on recover!
          ex.rotation.x = recovering
            ? 0.35 + Math.sin(time * 4) * 0.12
            : Math.sin(time * 3.2) * 0.22 - wind * 1.15 + follow * 0.85;
          ex.rotation.z = Math.sin(time * 2.5) * 0.18;
        } else if (id === "abyss_stalker") {
          // 4 writhing kraken face tentacles!
          const side = ex.userData.side || 1;
          ex.rotation.x = Math.sin(time * (wind > 0 ? 14 : 6.2) + i * 1.5) * 0.36 - wind * 0.45 + follow * 0.55;
          ex.rotation.z = side * (0.18 + wind * 0.42) + Math.cos(time * 5.2 + i) * 0.22;
        } else if (id === "solar_moth") {
          // Fluttering antennae!
          ex.rotation.x = Math.sin(time * 12 + i * 1.4) * 0.25 + (recovering ? 0.4 : 0);
        }
      }
    }
  }

  window.TitanFight = TitanFight;
})();
