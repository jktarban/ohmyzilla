"use strict";

(function () {
  // Dimensions are in world units. Zilla stands about five units tall.
  const specs = [
    { id: "ghidorah", name: "KING GHIDORAH", hp: 120, color: 0xeeb84a, dark: 0x98521e, radius: 6.2, speed: 8, reach: 23, altitude: 0, windup: 1.25, rest: 2.3 },
    { id: "rodan", name: "RODAN", hp: 82, color: 0xd04b27, dark: 0x61283a, radius: 5, speed: 13, reach: 25, altitude: 12, windup: 0.95, rest: 2.8 },
    { id: "behemoth", name: "BEHEMOTH", hp: 104, color: 0x9f6946, dark: 0x57382d, radius: 6, speed: 8, reach: 13, altitude: 0, windup: 0.9, rest: 1.7 },
    { id: "scylla", name: "SCYLLA", hp: 88, color: 0x9f9476, dark: 0x51455a, radius: 6.8, speed: 10, reach: 20, altitude: 0, windup: 0.8, rest: 1.25 },
    { id: "methuselah", name: "METHUSELAH", hp: 135, color: 0x737a6b, dark: 0x424954, radius: 8, speed: 6, reach: 17, altitude: 0, windup: 1.5, rest: 2.4 },
    { id: "mothra", name: "MOTHRA", hp: 86, color: 0xf49a40, dark: 0x232035, radius: 5.6, speed: 10, reach: 22, altitude: 9, windup: 1.1, rest: 2.6 },
  ];
  const ivory = 0xffedbd;
  const hot = 0xff7131;
  const eye = 0xfe6653;
  const block = (x, y, z, w, h, d, color) => ({ x, y, z, w, h, d, color });

  function buildTitan(spec, material) {
    const group = new THREE.Group();
    const size = spec.id === "behemoth" ? 1.28 : spec.id === "methuselah" ? 1.12 : 1;
    const wings = [];
    const limbs = [];
    const heads = [];
    const body = [];
    const { id, color, dark } = spec;
    const addPart = (parent, boxes) => {
      parent.add(new THREE.Mesh(VoxelToon.buildVoxelGeometry(boxes), material));
    };
    const pivot = (list, x, y, z, boxes) => {
      const part = new THREE.Group();
      part.position.set(x, y, z);
      addPart(part, boxes);
      group.add(part);
      list.push(part);
      return part;
    };

    if (id === "ghidorah" || id === "rodan" || id === "mothra") {
      const dragon = id === "ghidorah";
      const moth = id === "mothra";
      const torsoY = dragon ? 7 : 0;
      body.push(block(0, torsoY, 0, moth ? 4 : 6, dragon ? 8 : 3.6, moth ? 9 : 8, color));
      body.push(block(0, torsoY - 1.2, -3.8, 3.2, 2.4, 7, dark));
      body.push(block(0, torsoY + 0.3, 3.7, 3.4, 3.5, 3.1, dragon ? color : dark));
      for (const side of [-1, 1]) {
        const feathers = [];
        for (let step = 0; step < 6; step++) {
          const x = side * (1.6 + step * 2.1);
          const depth = moth ? 11.5 - step * 0.9 : 9.6 - step * 1.32;
          const z = moth ? 0.4 - step * 0.28 : -0.6 - step * 0.72;
          feathers.push(block(x, 0, z, 2.25, 0.78, depth, dark));
          feathers.push(block(x, 0.43, z + 0.55, 1.95, 0.25, depth * 0.8, color));
          feathers.push(block(x, 0.43, z - depth * 0.3, 1.95, 0.25, depth * 0.19, moth ? ivory : hot));
          if (moth && step >= 2 && step <= 4) {
            feathers.push(block(x, 0.61, z + 1.6, 1.9, 0.18, 2.35, 0x30203c));
            feathers.push(block(x, 0.71, z + 1.6, 1.04, 0.15, 1.1, 0x70ddff));
          }
        }
        pivot(wings, side * 2.4, torsoY + 1.2, 0, feathers);
        if (dragon) {
          pivot(limbs, side * 2.15, 5.1, 0.7, [
            block(0, -2.5, 0, 2.25, 5, 2.6, dark),
            block(0, -4.65, 1.1, 2.5, 0.9, 3.2, color),
          ]);
          body.push(block(side * 1.45, 3.4, -7.8, 1.3, 1.2, 9.7, color));
          body.push(block(side * 1.55, 3.7, -12.1, 1.8, 1.6, 1.5, dark));
        }
      }
      if (dragon) {
        for (const side of [-1, 0, 1]) {
          const rise = side === 0 ? 2 : 0;
          const neck = pivot(heads, side * 2.55, 8.5, 1.1, [
            block(side * 0.54, 2.25, 0.16, 1.72, 4.9, 1.9, color),
            block(side * 0.94, 4.6 + rise / 2, 1, 1.6, 3.1 + rise, 1.7, color),
            block(side * 0.94, 6 + rise, 2.65, 2.25, 1.9, 3.2, color),
            block(side * 0.94, 5.48 + rise, 4.05, 1.8, 0.55, 1.75, dark),
            block(side * 0.94, 6.2 + rise, 4.26, 1.3, 0.37, 0.25, eye),
            block(side * 0.94 - 0.75, 7.12 + rise, 1.85, 0.35, 1.6, 0.45, ivory),
            block(side * 0.94 + 0.75, 7.12 + rise, 1.85, 0.35, 1.6, 0.45, ivory),
          ]);
          neck.rotation.z = -side * 0.2;
        }
      } else if (moth) {
        for (const side of [-1, 1]) {
          body.push(block(side * 1.5, 0.5, 5, 1.15, 1.4, 0.75, 0x73edff));
          body.push(block(side * 1.27, 2, 4.0, 0.32, 2.5, 0.55, ivory));
          body.push(block(side * 2, 3.2, 3.85, 1.35, 0.4, 0.45, ivory));
        }
        for (let z = -4; z < 1; z += 1.8) body.push(block(0, 0.1, z, 4.15, 3.75, 0.55, ivory));
      } else {
        body.push(block(0, -0.2, 6.35, 1.7, 1.18, 3.1, hot));
        for (const side of [-1, 1]) {
          body.push(block(side * 1.13, 2.1, 2.4, 0.65, 2.8, 1.6, dark));
          body.push(block(side * 1.68, 0.73, 4.75, 0.35, 0.48, 0.78, eye));
        }
      }
    } else {
      const scylla = id === "scylla";
      const mountain = id === "methuselah";
      const y = scylla ? 7.2 : mountain ? 5.9 : 6.3;
      body.push(block(0, y, 0, mountain ? 12.8 : 8, scylla ? 5.8 : 7.4, mountain ? 14 : 9.2, color));
      body.push(block(0, y - 1, 4.45, mountain ? 6.4 : 4.9, 4.3, 4.75, dark));
      for (const side of [-1, 1]) {
        body.push(block(side * 1.3, y - 0.25, 6.9, 0.8, 0.47, 0.3, eye));
        for (let leg = 0; leg < (scylla ? 3 : 2); leg++) {
          const x = side * (mountain ? 4.4 : 3.15);
          const z = scylla ? -4 + leg * 4 : -3.1 + leg * 6.1;
          const front = !mountain && !scylla && leg === 1;
          const span = scylla ? 4.7 : 0.25;
          pivot(limbs, x, y - 0.65, z, [
            block(side * span * 0.5, -0.9, 0, scylla ? 5.5 : front ? 3.2 : 2.8, front ? 3.3 : 1.8, 2.5, color),
            block(side * span, -2.8, 0.2, scylla ? 1.1 : 2.5, 4.0, scylla ? 1.3 : 2.75, dark),
            block(side * span, -y + 1.1, 0.65, scylla ? 1.2 : 2.9, 0.95, scylla ? 1.7 : 3.3, dark),
          ]);
        }
        if (scylla) {
          body.push(block(side * 1.55, y - 2.6, 7.1, 0.68, 4.1, 0.78, 0xaa6171));
          body.push(block(side * 2.3, y - 1.8, 7.2, 0.6, 2.75, 1.05, 0x734556));
        } else if (!mountain) {
          body.push(block(side * 2.42, y + 1.45, 6.35, 1.18, 5.4, 1.25, ivory));
          body.push(block(side * 2.18, y + 4.35, 6.9, 0.72, 1.6, 0.9, ivory));
          body.push(block(side * 2.7, y + 2.15, 3.6, 3.0, 3.7, 4.3, color));
        } else body.push(block(side * 2.2, y + 0.3, 6.3, 1, 2.8, 1.4, ivory));
      }
      if (mountain) {
        body.push(block(0, 10.4, -0.8, 13, 3.2, 12, 0x698054),
          block(-1.8, 13.2, -1.6, 9.6, 3.1, 9.2, color),
          block(-2.45, 15.4, -2.1, 5.3, 2.6, 5.8, dark),
          block(-2.55, 17, -2.2, 3.4, 1.2, 4.1, 0xd3e1d1),
          block(3.8, 12.5, 1.8, 3.0, 1.7, 3.6, 0x698c53));
      } else if (scylla) {
        body.push(block(0, y + 3.6, -1.3, 7.2, 2.3, 6.8, 0xbdab84),
          block(0, y + 5, -1.4, 4.7, 1.4, 4.4, 0xd1bf97));
      } else {
        body.push(block(0, y - 1.9, 7.1, 1.5, 3.7, 1.65, color),
          block(0, y - 3.5, 7.62, 1.45, 1.25, 2.15, color));
        for (let x = -3.2; x <= 3.2; x += 1.6) body.push(block(x, y + 3.7, -0.95, 1.55, 1.65, 7.1, dark));
      }
    }
    addPart(group, body);
    group.visible = false;
    return { group, wings, limbs, heads, size };
  }

  class TitanFight {
    constructor(scene, enemyManager) {
      this.enemies = enemyManager;
      this.callbacks = enemyManager.callbacks;
      this.active = null;
      const body = VoxelToon.getToonVertexMaterial().clone();
      this.rigs = specs.map(spec => {
        const model = buildTitan(spec, body);
        scene.add(model.group);
        return model;
      });
      this.marker = new THREE.Mesh(new THREE.RingGeometry(0.91, 1, 40),
        new THREE.MeshBasicMaterial({
          color: 0xff7353, side: THREE.DoubleSide, transparent: true,
          depthWrite: false, toneMapped: false,
        }));
      this.marker.rotation.x = -Math.PI / 2;
      this.marker.visible = false;
      scene.add(this.marker);
      this.result = { isBoss: true };
      this.slot = {};
    }

    spawn(index, x, z, distance = 84) {
      if (this.active) return this.active;
      const i = index % specs.length;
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
      boss.flash = 0;
      boss.attackPose = 0;
      boss.aimX = x;
      boss.aimZ = z;
      boss.yaw = angle + Math.PI;
      model.group.position.set(boss.x, boss.y, boss.z);
      model.group.scale.setScalar(model.size);
      model.group.visible = true;
      this.active = boss;
      return boss;
    }

    reset() {
      if (this.active) this.active.model.group.visible = false;
      this.active = null;
      this.marker.visible = false;
    }

    damage(damage, onHit) {
      const boss = this.active;
      if (!boss) return;
      const hit = this.result;
      boss.hp -= damage * (boss.phase === "recover" ? 1.5 : 1);
      boss.flash = 0.12;
      hit.killed = boss.hp <= 0;
      hit.x = boss.x;
      hit.y = boss.y + 3;
      hit.z = boss.z;
      hit.name = boss.name;
      hit.tint = boss.spec.color;
      if (hit.killed) this.reset();
      onHit(hit);
    }

    sphereHit(x, y, z, radius, damage, onHit) {
      const boss = this.active;
      if (!boss) return;
      const dy = Math.max(0, boss.y - 1.6 - y, y - (boss.y + 12));
      if (Math.hypot(x - boss.x, dy, z - boss.z) <= boss.spec.radius + radius) {
        this.damage(damage, onHit);
      }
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
          ry, boss.z - fX * lane * 2.7 + fZ * 2,
          boss.aimX + fZ * offset, player.y + 1.5, boss.aimZ - fX * offset,
          fan ? 20 : 29, fan ? 10 : 16, fan ? 0x73edff : 0xfacc15
        );
      }
    }

    strike(boss, player, world) {
      const id = boss.spec.id;
      const fx = Math.sin(boss.yaw);
      const fz = Math.cos(boss.yaw);
      boss.hits++;
      boss.attackPose = 0.24;
      switch (id) {
        case "ghidorah":
          this.volley(boss, player, false);
          break;
        case "mothra":
          this.volley(boss, player, true);
          this.impact(boss, boss.x, boss.z, 10, 11, player, world);
          break;
        case "behemoth": {
          const side = boss.hits === 1 ? -1 : 1;
          this.impact(boss, boss.x + fx * 7 + fz * side * 4, boss.z + fz * 7 - fx * side * 4, 7, 19, player, world);
          if (boss.hits === 1) { boss.timer = 0.35; return; }
          break;
        }
        case "scylla":
          this.impact(boss, boss.aimX, boss.aimZ, 3.7, 13, player, world);
          if (boss.hits < 3) { this.target(boss, player.x, player.z); boss.timer = 0.43; return; }
          break;
        case "methuselah":
          this.impact(boss, boss.x, boss.z, 8 + boss.hits * 4.5, 24, player, world);
          if (boss.hits < 3) { boss.timer = 0.42; return; }
          break;
        case "rodan":
          this.impact(boss, boss.x, boss.z, 11, 22, player, world);
          break;
      }
      boss.phase = "recover";
      boss.timer = boss.spec.rest;
      this.marker.visible = false;
    }

    telegraph(boss, world) {
      let x = boss.aimX;
      let z = boss.aimZ;
      let radius = 5;
      const { id } = boss.spec;
      if (id === "methuselah") {
        x = boss.x;
        z = boss.z;
        radius = 8 + (boss.hits + 1) * 4.5;
      } else if (id === "behemoth") {
        const side = boss.hits === 0 ? -1 : 1;
        x = boss.x + Math.sin(boss.yaw) * 7 + Math.cos(boss.yaw) * side * 4;
        z = boss.z + Math.cos(boss.yaw) * 7 - Math.sin(boss.yaw) * side * 4;
        radius = 7;
      } else if (id === "rodan") radius = 11;
      else if (id === "scylla") radius = 3.7;
      this.marker.position.set(x, world.mountainFloorAt(x, z) + 0.08, z);
      this.marker.scale.setScalar(radius);
      this.marker.material.opacity = 0.5 + 0.4 * (1 - Math.min(1, boss.timer / boss.spec.windup));
      this.marker.visible = true;
    }

    update(dt, time, player, world) {
      const boss = this.active;
      if (!boss) return;
      const { spec, model } = boss;
      const dx = player.x - boss.x;
      const dz = player.z - boss.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      boss.timer -= dt;
      let altitude = spec.altitude;
      let walking = false;

      if (boss.phase === "approach") {
        this.target(boss, player.x, player.z);
        const stop = spec.id === "scylla" ? 11 : spec.reach * 0.7;
        if (dist > stop) {
          const step = Math.min(dist - stop, spec.speed * dt);
          boss.x += dx / dist * step;
          boss.z += dz / dist * step;
          walking = true;
        } else {
          boss.phase = "windup";
          boss.timer = spec.windup;
          boss.hits = 0;
        }
      } else if (boss.phase === "windup") {
        this.telegraph(boss, world);
        if (boss.timer <= 0) {
          if (spec.id === "rodan") {
            boss.phase = "dive";
            boss.timer = 0.7;
          } else this.strike(boss, player, world);
        }
      } else if (boss.phase === "dive") {
        const move = Math.min(1, dt / Math.max(dt, boss.timer + dt));
        boss.x += (boss.aimX - boss.x) * move;
        boss.z += (boss.aimZ - boss.z) * move;
        altitude = Math.max(0.6, spec.altitude * boss.timer / 0.7);
        if (boss.timer <= 0) this.strike(boss, player, world);
      } else {
        // All Titan weak points stay low and reachable during recovery.
        altitude = spec.altitude ? 1 : 0;
        if (dist > spec.radius + 3.5) {
          const step = Math.min(dist - spec.radius - 3.5, spec.speed * dt);
          boss.x += dx / dist * step;
          boss.z += dz / dist * step;
        }
        if (boss.timer <= 0) boss.phase = "approach";
      }

      if (walking && !spec.altitude) {
        boss.smashTimer -= dt;
        if (boss.smashTimer <= 0) {
          boss.smashTimer = 0.38;
          this.smash(boss, world, boss.x, boss.z, spec.radius * 0.8);
        }
      }
      const floor = world.mountainFloorAt(boss.x, boss.z);
      boss.y += (floor + altitude - boss.y) * Math.min(1, dt * (boss.phase === "dive" ? 12 : 6));
      boss.flash = Math.max(0, boss.flash - dt);
      boss.attackPose = Math.max(0, boss.attackPose - dt);
      const followThrough = boss.attackPose / 0.24;
      const wind = boss.phase === "windup" ? 1 - Math.min(1, Math.max(0, boss.timer) / spec.windup) : 0;
      model.group.position.set(boss.x, boss.y, boss.z);
      model.group.rotation.set(boss.phase === "dive" ? 0.42 : followThrough * 0.25 - wind * 0.15, boss.yaw, 0, "YXZ");
      model.group.scale.setScalar(model.size * (boss.flash > 0 ? 1.025 : 1));
      for (let i = 0; i < model.wings.length; i++) {
        model.wings[i].rotation.z = (i ? 1 : -1) * (Math.sin(time * (spec.id === "mothra" ? 9 : 5)) * 0.34 + wind * 0.36 - followThrough * 0.55);
      }
      for (let i = 0; i < model.limbs.length; i++) {
        model.limbs[i].rotation.x = (walking ? Math.sin(time * 6 + i * 2.4) * 0.29 : 0) - wind * (i % 2 ? 0.24 : 0.1) + followThrough * (i % 2 ? 0.65 : 0.26);
      }
      for (let i = 0; i < model.heads.length; i++) {
        model.heads[i].rotation.x = Math.sin(time * 2 + i) * 0.11 - wind * 0.33;
      }
    }
  }

  window.TitanFight = TitanFight;
})();
