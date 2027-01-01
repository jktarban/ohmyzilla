"use strict";

(function () {
  const IS_MOBILE = Boolean(window.VoxelToon && window.VoxelToon.IS_MOBILE);

  // Each silhouette keeps its own palette. Warm accents distinguish enemies from Zilla.
  const ENEMY_TINTS = {
    chopper: 0xd78a52, drone: 0xad88d7, tank: 0xc2a377, crab: 0xe17c6a,
    dino: 0xb682ad, jet: 0xc18b8d, "laser-truck": 0xd7a96d, spider: 0x9578bf,
    ufo: 0xaaa3d1, mecha: 0xb1b3cc,
  };
  const markerTransform = new THREE.Object3D();
  const markerColor = new THREE.Color();
  const variantTint = new THREE.Color();
  const highlightTint = new THREE.Color(0xffebd6);

  function makeThreatMarkers(capacity) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([
      -0.46, 0.27, 0, 0, -0.31, 0, 0.46, 0.27, 0,
      -0.29, 0.17, 0.002, 0, -0.19, 0.002, 0.29, 0.17, 0.002,
    ], 3));
    const colors = [];
    for (const color of [0x24192e, 0xffcc52]) {
      markerColor.setHex(color);
      for (let vertex = 0; vertex < 3; vertex++) colors.push(markerColor.r, markerColor.g, markerColor.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const markers = new THREE.InstancedMesh(geometry, material, capacity);
    markers.frustumCulled = false;
    markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    markers.count = 0;
    return markers;
  }

  const LAUNCH_DURATION = 0.78;
  const launchBounds = new THREE.Box3();
  const CREATURE_ATTACK_TIME = 0.54;
  const CREATURE_IMPACT_TIME = 0.26;

  class EnemyManager {
    constructor(scene, callbacks = {}) {
      this.scene = scene;
      this.callbacks = callbacks;

      this.group = new THREE.Group();
      this.scene.add(this.group);

      // Destruction threshold & wave state
      this.wave = 0;
      this.threat = 0;
      this.threshold = 100;

      // Recycled pool: 2 instances of each of the 10 archetypes = 20 reusable enemy slots!
      this.pool = [];
      for (let t = 0; t < VoxelToon.ENEMY_SPECS.length; t++) {
        for (let copy = 0; copy < 2; copy++) {
          const spec = VoxelToon.ENEMY_SPECS[t];
          const baseTint = ENEMY_TINTS[spec.id] ?? 0xc1a0bc;
          const built = VoxelToon.createEnemyMesh(t, baseTint);
          launchBounds.setFromObject(built.group);
          built.group.visible = false;
          this.group.add(built.group);
          this.pool.push({
            typeIdx: t,
            spec: built.spec,
            group: built.group,
            bodyMat: built.bodyMat,
            rotor: built.rotor,
            rig: built.rig || null,
            tint: baseTint,
            baseTint,
            markerHeight: launchBounds.max.y + 0.55,
            launchTop: 0,
            active: false,
            hp: 1,
            maxHp: 1,
            x: 0,
            y: 0,
            z: 0,
            vx: 0,
            vz: 0,
            orbitAngle: 0,
            orbitDir: 1,
            fireTimer: 1.5,
            launchTime: 0,
            launchCenterY: 0,
            launchCenterZ: 0,
            launchHalfY: 0,
            launchHalfZ: 0,
            launchDamage: 0,
            launchVy: 0,
            chargeWindup: 0,
            chargeTime: 0,
            chargeCooldown: 0,
            recovery: 0,
            hopPhase: 0,
            walkPhase: 0,
            attackTimer: 0,
            playerStrike: false,
            smashCooldown: 0,
            meleeCooldown: 0,
            hurtFlash: 0,
            squash: 0,
            recoil: 0,
            bankAngle: 0,
            pitchAngle: 0,
            turretYaw: 0,
            stepDustTimer: 0,
          });
        }
      }

      const rig = VoxelToon.createRideMesh("bulldozer", true);
      rig.userData.halo.visible = false;
      rig.userData.part.children[1].material = VoxelToon.getEnemyOutlineMaterial();
      const lights = new THREE.Mesh(VoxelToon.buildVoxelGeometry([-1,1].map(side => ({
        x:1.2*side,y:1.65,z:2.08,w:.55,h:.46,d:.25,color:0xfff8ad
      }))),new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
      rig.add(lights);
      rig.visible = false;
      this.group.add(rig);
      this.dozer = { group:rig, lights, typeIdx:-1, active:false, markerHeight:3.8,
        spec:{id:"ram-dozer",name:"BULLDOZER",radius:2.3,fly:false}, tint:0xffbe08, recovery:0 };
      this.pool.push(this.dozer);
      this.carried = null;
      this.grabDelay = 0;
      this.titans = new window.TitanFight(scene, this);
      this.markers = makeThreatMarkers(this.pool.length);
      this.scene.add(this.markers);

      // Pooled 3D Voxel Rockets / Missiles with bold red danger outline + glowing thruster!
      this.projectiles = [];
      const rocketGeom = VoxelToon.buildVoxelGeometry([
        // Bright red warhead tip (+Z is forward)
        { x: 0, y: 0, z: 0.85, w: 0.48, h: 0.48, d: 0.55, color: 0xff1e1e },
        // Sleek white-yellow missile fuselage
        { x: 0, y: 0, z: 0.05, w: 0.62, h: 0.62, d: 1.15, color: 0xfef9c3 },
        // Red danger stripe & tail fins
        { x: 0, y: 0, z: -0.45, w: 1.15, h: 0.22, d: 0.45, color: 0xff1e1e },
        { x: 0, y: 0, z: -0.45, w: 0.22, h: 1.15, d: 0.45, color: 0xff1e1e },
      ]);
      const rocketOutGeom = VoxelToon.buildVoxelGeometry([
        { x: 0, y: 0, z: 0.85, w: 0.72, h: 0.72, d: 0.78, color: 0xff1e1e },
        { x: 0, y: 0, z: 0.05, w: 0.86, h: 0.86, d: 1.38, color: 0xff1e1e },
      ]);
      const flameGeom = new THREE.BoxGeometry(0.55, 0.55, 0.85);
      // Shared materials across ALL pooled rockets (zero per-rocket material allocations)
      const redDangerOutlineMat = new THREE.MeshBasicMaterial({ color: 0xff1e1e, side: THREE.BackSide });
      const sharedFlameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

      const maxProj = IS_MOBILE ? 20 : 32;
      for (let i = 0; i < maxProj; i++) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(rocketGeom, VoxelToon.getToonVertexMaterial());
        const out = new THREE.Mesh(rocketOutGeom, redDangerOutlineMat);
        const flameMat = sharedFlameMat;
        const flame = new THREE.Mesh(flameGeom, flameMat);
        flame.position.set(0, 0, -0.95);
        g.add(body, out, flame);
        g.visible = false;
        this.group.add(g);
        this.projectiles.push({
          group: g,
          flame,
          flameMat,
          active: false,
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          damage: 8,
          life: 0,
          trailTimer: 0,
          trailColor: 0xf97316,
        });
      }
      this.projCursor = 0;

      // Pooled Fiery Smoke Trail Puffs behind every flying projectile (single InstancedMesh = 1 draw call!)
      this.trails = [];
      this._trailDummy = new THREE.Object3D();
      this._trailColor = new THREE.Color();
      this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
      const trailGeom = new THREE.BoxGeometry(1, 1, 1);
      const maxTrails = IS_MOBILE ? 44 : 140;
      const trailInstMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      this.trailInstMesh = new THREE.InstancedMesh(trailGeom, trailInstMat, maxTrails);
      this.trailInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.trailInstMesh.frustumCulled = false;
      this.group.add(this.trailInstMesh);
      for (let i = 0; i < maxTrails; i++) {
        this.trailInstMesh.setMatrixAt(i, this._zeroMat);
        this.trailInstMesh.setColorAt(i, this._trailColor.setHex(0xf97316));
        this.trails.push({
          active: false,
          x: 0,
          y: 0,
          z: 0,
          rx: 0,
          ry: 0,
          life: 0,
          maxLife: 0.34,
          startSize: 0.58,
          endSize: 0.12,
        });
      }
      this.trailInstMesh.instanceMatrix.needsUpdate = true;
      if (this.trailInstMesh.instanceColor) this.trailInstMesh.instanceColor.needsUpdate = true;
      this.trailCursor = 0;
    }

    spawnTrailPuff(x, y, z, colorHex) {
      const idx = this.trailCursor;
      const tr = this.trails[idx];
      this.trailCursor = (this.trailCursor + 1) % this.trails.length;
      tr.active = true;
      tr.maxLife = 0.34;
      tr.life = tr.maxLife;
      tr.startSize = 0.62;
      tr.endSize = 0.08;
      tr.x = x + (Math.random() - 0.5) * 0.2;
      tr.y = y + (Math.random() - 0.5) * 0.2;
      tr.z = z + (Math.random() - 0.5) * 0.2;
      tr.rx = Math.random() * 3;
      tr.ry = Math.random() * 3;
      this.trailInstMesh.setColorAt(idx, this._trailColor.setHex(colorHex));
      this._trailDummy.position.set(tr.x, tr.y, tr.z);
      this._trailDummy.rotation.set(tr.rx, tr.ry, 0);
      this._trailDummy.scale.setScalar(tr.startSize);
      this._trailDummy.updateMatrix();
      this.trailInstMesh.setMatrixAt(idx, this._trailDummy.matrix);
      this.trailInstMesh.instanceMatrix.needsUpdate = true;
      if (this.trailInstMesh.instanceColor) this.trailInstMesh.instanceColor.needsUpdate = true;
    }

    addThreat(amount, playerX, playerZ) {
      this.threat += amount;
      let spawnedWave = null;
      if (this.threat >= this.threshold) {
        this.threat = 0;
        this.wave++;
        this.threshold = 100 + Math.min(this.wave, 10) * 35;
        spawnedWave = this.spawnWave(this.wave, playerX, playerZ);
      }
      return {
        threat: this.threat,
        threshold: this.threshold,
        wave: this.wave,
        spawnedWave,
      };
    }

    spawnWave(waveNum, px, pz) {
      const count = Math.min(6, 2 + Math.floor((waveNum + 1) / 2));
      if (waveNum % 10 === 0 && !this.titans.active) {
        const titan = this.titans.spawn(null, px, pz);
        return { wave: waveNum, headline: titan.name, count: 1, isBossWave: true, isTitan: true };
      }
      const isBossWave = waveNum % 5 === 0 && !this.titans.active;
      const bossId = waveNum % 20 === 15 ? "dino" : "mecha";
      const primaryType = isBossWave
        ? VoxelToon.ENEMY_SPECS.findIndex(spec => spec.id === bossId)
        : (waveNum - 1) % VoxelToon.ENEMY_SPECS.length;
      const spawnedNames = [];
      // Mobile: cap simultaneous on-screen enemies so crowded fights stay locked at 60 FPS
      const MAX_ACTIVE = (IS_MOBILE ? 8 : 20) - (this.titans.active ? 1 : 0);
      let activeNow = 0;
      for (let k = 0; k < this.pool.length; k++) if (this.pool[k].active) activeNow++;

      for (let i = 0; i < count; i++) {
        if (activeNow >= MAX_ACTIVE && isBossWave && i === 0 && this.dozer.active && !this.dozer.held && !this.dozer.launchTime) {
          this.dozer.active = this.dozer.group.visible = false;
          activeNow--;
        }
        if (activeNow >= MAX_ACTIVE && !(isBossWave && i === 0)) break;
        // Primary wave archetype + recycled mix of other archetypes on higher waves
        const desiredType =
          i === 0 ? primaryType : (primaryType + i * 3 + waveNum) % VoxelToon.ENEMY_SPECS.length;
        const slot = this.acquireSlot(desiredType);
        if (!slot) continue;

        const isBoss = isBossWave && i === 0;
        const tint = variantTint.setHex(slot.baseTint).lerp(highlightTint, Math.random() * 0.18).getHex();
        slot.tint = tint;
        slot.isBoss = isBoss;
        slot.bodyMat.color.setHex(tint);
        slot.thrown = slot.held = false;
        slot.lureTime = 0;
        slot.active = true;
        activeNow++;
        slot.maxHp = isBoss ? 12 + waveNum : slot.spec.hp + (waveNum >= 5 ? 1 : 0);
        slot.hp = slot.maxHp;
        slot.hurtFlash = 0;

        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const spawnDist = 76 + Math.random() * 16; // Arrive from far down the street / skyline!
        if (slot.spec.fly) {
          slot.x = px + Math.cos(angle) * spawnDist;
          slot.z = pz + Math.sin(angle) * spawnDist;
          slot.y = slot.spec.flyHeight + 22 + Math.random() * 8; // Swoop in from high sky
        } else {
          // Spawn far down an open city avenue so ground units NEVER spawn inside buildings!
          const chunkSize = window.OHMYZILLA_CONST ? window.OHMYZILLA_CONST.CHUNK_SIZE : 48;
          const onXRoad = i % 2 === 0;
          const dir = Math.random() < 0.5 ? 1 : -1;
          if (onXRoad) {
            slot.x = px + dir * spawnDist;
            slot.z = Math.round(pz / chunkSize) * chunkSize + (dir > 0 ? 2.4 : -2.4);
          } else {
            slot.x = Math.round(px / chunkSize) * chunkSize + (dir > 0 ? -2.4 : 2.4);
            slot.z = pz + dir * spawnDist;
          }
          slot.y = 0.2;
        }
        slot.orbitAngle = angle;
        slot.orbitDir = i % 2 === 0 ? 1 : -1;
        slot.launchTime = slot.chargeWindup = slot.chargeTime = slot.recovery = 0;
        slot.chargeCooldown = 2.5;
        slot.fireTimer = 1.6 + Math.random() * 1.2;
        slot.hopPhase = Math.random() * Math.PI * 2;
        slot.walkPhase = Math.random() * Math.PI * 2;
        slot.attackTimer = 0;
        slot.playerStrike = false;
        slot.smashCooldown = 0;
        slot.meleeCooldown = 0;
        slot.squash = 0;
        slot.recoil = 0;
        slot.bankAngle = 0;
        slot.pitchAngle = 0;
        slot.turretYaw = 0;
        slot.stepDustTimer = 0;
        slot.arrived = false;

        slot.group.position.set(slot.x, slot.y, slot.z);
        const sc = isBoss ? 1.85 : 1.0;
        slot.group.scale.set(sc, sc, sc);
        slot.group.visible = true;
        spawnedNames.push(isBoss ? "MINIBOSS" : slot.spec.name);
      }

      const headline = isBossWave ? "MINIBOSS" : VoxelToon.ENEMY_SPECS[primaryType].name;
      return { wave: waveNum, headline, count: spawnedNames.length, isBossWave };
    }

    acquireSlot(preferredType) {
      // First look for an inactive slot of the preferred archetype
      for (let i = 0; i < this.pool.length; i++) {
        if (!this.pool[i].active && this.pool[i].typeIdx === preferredType) return this.pool[i];
      }
      // Fallback: recycle any inactive archetype slot
      for (let i = 0; i < this.pool.length; i++) {
        if (!this.pool[i].active && this.pool[i] !== this.dozer) return this.pool[i];
      }
      return null;
    }

    fireProjectile(x, y, z, tx, ty, tz, speed, damage, colorHex) {
      const p = this.projectiles[this.projCursor];
      this.projCursor = (this.projCursor + 1) % this.projectiles.length;
      const dx = tx - x;
      const dy = ty - y;
      const dz = tz - z;
      const len = Math.max(0.01, Math.hypot(dx, dy, dz));
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = (dx / len) * speed;
      p.vy = (dy / len) * speed;
      p.vz = (dz / len) * speed;
      p.damage = damage;
      p.life = 3.2;
      p.trailTimer = 0;
      p.trailColor = colorHex;
      p.group.position.set(x, y, z);
      p.group.lookAt(tx, ty, tz);
      p.group.visible = true;
      if (this.callbacks.onEnemyShoot) this.callbacks.onEnemyShoot();
    }

    // Reserve the slot while held. It cannot fire, absorb area hits or be recycled.
    grabNearby(player, world) {
      if (this.carried || this.grabDelay > 0) return false;
      let best = null, nearest = Infinity;
      for (const e of this.pool) {
        if (!e.active || e.isBoss || e.isTitan || e.launchTime > 0 || e === this.titans.active) continue;
        const dx = e.x-player.x, dz = e.z-player.z;
        const d = Math.hypot(dx,dz);
        const height = e.y + (e.spec.fly ? 0 : 1.5) - player.y;
        if (height < -.35 || height > 5.3 || d > 2.15 + Math.min(2,e.spec.radius) || d >= nearest) continue;
        let blocked = false;
        for (const b of world.activeBuildings) {
          if (b.flattened || !b.layers.length || world.getBuildingTopY(b) < player.y+1) continue;
          if (Math.abs(player.x+dx*.5-b.x) < b.w*.5 && Math.abs(player.z+dz*.5-b.z) < b.d*.5) {
            blocked = true;
            break;
          }
        }
        if (!blocked) { best = e; nearest = d; }
      }
      if (!best) return false;
      this.carried = best;
      best.held = true;
      best.attackTimer = best.recovery = best.hurtFlash = 0;
      best.playerStrike = false;
      if (best.bodyMat) best.bodyMat.color.setHex(best.tint);
      this.lift = 0;
      this.throwQueued = false;
      this.callbacks.onGrab?.(best);
      return true;
    }

    updateCarry(dt, player, time) {
      const e = this.carried;
      if (!e) return;
      this.lift = Math.min(1, this.lift + dt*4.5);
      const t = this.lift, ease = t*(2-t);
      const f = player.facing, reach = .96 + .12*Math.sin(time*5);
      const bob = .08*Math.sin(time*8);
      e.x += (player.x + Math.sin(f)*reach - e.x)*ease;
      e.z += (player.z + Math.cos(f)*reach - e.z)*ease;
      e.y += (player.y + 5.76 + bob + .38*Math.sin(t*Math.PI) - e.y)*ease;
      e.group.position.set(e.x,e.y,e.z);
      e.group.scale.setScalar(1 - ease*.26);
      e.group.rotation.set(.08*Math.sin(time*9),f + ease*Math.PI/2,.07*Math.sin(time*12),"YXZ");
      if (t < 1 || !this.throwQueued) return;
      this.carried = null;
      e.held = false;
      e.group.scale.setScalar(1);
      this.grabDelay = .65;
      e.thrown = true;
      // Pitch down so the tumbling body reaches street traffic within the arc.
      this.launchEnemy(e, Math.sin(f), Math.cos(f), 99, -5.5);
      e.vx *= 1.45;
      e.vz *= 1.45;
      this.callbacks.onThrow?.(e);
    }

    requestDozer(player, world) {
      const e = this.dozer;
      if (e.active || this.carried || this.getActiveBoss() || player.y > 2 || !world.isCity(player.x,player.z)) return false;
      let count = 0;
      for (const other of this.pool) if (other.active) count++;
      if (count >= (IS_MOBILE ? 8 : 20)) return false;
      const x = Math.round(player.x/48)*48, z = Math.round(player.z/48)*48;
      e.alongX = Math.abs(player.z-z) < Math.abs(player.x-x);
      const dir = (e.alongX ? Math.sin(player.facing) : Math.cos(player.facing)) >= 0 ? 1 : -1;
      for (let i=0; i<2; i++) {
        const side = i ? -dir : dir;
        e.x = e.alongX ? player.x+side*80 : x;
        e.z = e.alongX ? z : player.z+side*80;
        if (world.isCity(e.x,e.z) && world.isCity((e.x+player.x)/2,(e.z+player.z)/2)) break;
        if (i) return false;
      }
      e.active = e.group.visible = true;
      e.hp = 1;
      e.y = .2;
      e.launchTime = e.chargeTime = e.chargeWindup = e.age = e.smoke = 0;
      e.rammed = e.held = e.thrown = false;
      e.group.position.set(e.x,e.y,e.z);
      e.group.scale.setScalar(1);
      this.callbacks.onDozer?.("approach",e);
      return true;
    }

    updateDozer(e, dt, time, player, world) {
      e.age += dt;
      const dx = player.x-e.x, dz = player.z-e.z, distance = Math.hypot(dx,dz);
      if (e.age > 10 || distance > 110 || world.isInWater(e.x,e.z)) {
        e.active = e.group.visible = false;
        return;
      }
      if (!e.chargeTime && !e.chargeWindup && distance < 18) {
        e.chargeWindup = 1.15;
        this.callbacks.onDozer?.("warning",e);
      }
      let speed = 0;
      const charging = e.chargeTime > 0;
      if (charging) {
        e.chargeTime = Math.max(0, e.chargeTime - dt);
        speed = 23;
      } else {
        const approach = distance > 30;
        const ax = approach && !e.alongX ? 0 : dx;
        const az = approach && e.alongX ? 0 : dz;
        const norm = Math.max(.001, Math.hypot(ax,az));
        e.vx = ax/norm;
        e.vz = az/norm;
        if (e.chargeWindup > 0) {
          e.chargeWindup = Math.max(0,e.chargeWindup-dt);
          if (!e.chargeWindup) e.chargeTime = 1.55;
        } else speed = 27;
      }
      e.x += e.vx*speed*dt;
      e.z += e.vz*speed*dt;
      const rev = e.chargeWindup > 0;
      e.group.position.set(e.x,.2 + .045*Math.sin(time*34),e.z);
      e.group.rotation.set(rev ? .055*Math.sin(time*42) : 0,Math.atan2(e.vx,e.vz),.018*Math.sin(time*21));
      e.lights.visible = rev ? Math.sin(time*19)>0 : e.chargeTime>0;
      e.smoke -= dt;
      if (e.smoke <= 0 && distance < 45) {
        e.smoke = rev ? .055 : .12;
        this.spawnTrailPuff(e.x + e.vz*1.2,3.3,e.z - e.vx*1.2,rev ? 0x374151 : 0x94a3b8);
      }
      const x = e.x+e.vx*2.8, z = e.z+e.vz*2.8;
      if (speed > 0) {
        for (const p of world.activeProps) {
          if (!p.destroyed && p.kind !== "bridge" && Math.hypot(p.x-x,p.z-z)<p.radius+1.8 && world.destroyProp(p))
            this.callbacks.onEnemySmashProp?.(p);
        }
        for (const b of world.activeBuildings) {
          if (b.flattened || !b.layers.length || Math.abs(b.x-x)>b.w*.5+1 || Math.abs(b.z-z)>b.d*.5+1) continue;
          const hit = world.destroyBuildingLayer(b,0);
          if (hit) this.callbacks.onEnemyDestroyLayer?.(hit);
          e.active = e.group.visible = false;
          this.callbacks.onDozer?.("crash",e);
          return;
        }
      }
      if (e.chargeTime > 0 && !e.rammed && player.y < 3 && Math.hypot(player.x-x,player.z-z)<3) {
        e.rammed = true;
        this.callbacks.onDozer?.("ram",e);
      }
      if (charging && e.chargeTime <= 0) {
        e.active = e.group.visible = false;
        this.callbacks.onDozer?.("crash",e);
      }
    }

    damageEnemy(enemy, dmg = 1) {
      if (!enemy || !enemy.active || enemy.held) return null;
      enemy.hp -= enemy.recovery > 0 ? dmg * 2 : dmg;
      enemy.hurtFlash = 0.16;
      enemy.squash = 1.0;
      if (enemy.hp <= 0) {
        enemy.active = false;
        enemy.group.visible = false;
        const wasBoss = Boolean(enemy.isBoss);
        enemy.isBoss = false;
        enemy.group.scale.set(1, 1, 1);
        return {
          killed: true,
          dozer: enemy === this.dozer,
          isBoss: wasBoss,
          x: enemy.x,
          y: enemy.y + 1.2,
          z: enemy.z,
          tint: enemy.tint,
          name: wasBoss ? "MINIBOSS" : enemy.spec.name,
        };
      }
      return {
        killed: false,
        isBoss: Boolean(enemy.isBoss),
        x: enemy.x,
        y: enemy.y + 1.2,
        z: enemy.z,
        tint: enemy.tint,
        name: enemy.isBoss ? "MINIBOSS" : enemy.spec.name,
      };
    }

    getActiveBoss() {
      if (this.titans.active) return this.titans.active;
      for (let i = 0; i < this.pool.length; i++) {
        if (this.pool[i].active && this.pool[i].isBoss) return this.pool[i];
      }
      return null;
    }

    forEachBeamHit(ox, oz, dirX, dirZ, length, width, dmg, onHit) {
      this.titans.beamHit(ox, oz, dirX, dirZ, length, width, dmg, onHit);
      for (let i = 0; i < this.pool.length; i++) {
        const e = this.pool[i];
        if (!e.active || e.held) continue;
        const rx = e.x - ox;
        const rz = e.z - oz;
        const along = rx * dirX + rz * dirZ;
        if (along < -1 || along > length) continue;
        const perp = Math.abs(rx * -dirZ + rz * dirX);
        if (perp <= width + e.spec.radius * (e.isBoss ? 1.8 : 1.0)) {
          const r = this.damageEnemy(e, dmg);
          if (r) onHit(r);
        }
      }
    }

    /**
     * Check punch hit against all active enemies (generous 3D reach so swatting flyers feels great!)
     */
    hitEnemiesInSphere(cx, cy, cz, radius, dmg = 2) {
      const results = [];
      this.forEachSphereHit(cx, cy, cz, radius, dmg, result => results.push(result));
      return results;
    }

    launchEnemy(enemy, dirX, dirZ, damage, lift = 2) {
      if (enemy.isBoss || enemy.held || (enemy === this.dozer && !enemy.thrown) || enemy.launchTime > 0) return false;
      const length = Math.hypot(dirX, dirZ);
      if (length < 0.001) return false;
      enemy.vx = dirX / length * 27;
      enemy.vz = dirZ / length * 27;
      enemy.launchVy = lift;
      enemy.launchDamage = damage;
      enemy.launchTime = LAUNCH_DURATION;
      this.callbacks.onLaunchStart?.(enemy);
      enemy.launchTop = enemy.y + enemy.markerHeight - 0.55;
      // Capture the posed rig once so the tumble clears the ground at every angle.
      const group = enemy.group;
      group.position.set(0, 0, 0);
      group.rotation.set(0, 0, 0, "YXZ");
      launchBounds.setFromObject(group);
      enemy.launchCenterY = (launchBounds.max.y + launchBounds.min.y) * 0.5;
      enemy.launchCenterZ = (launchBounds.max.z + launchBounds.min.z) * 0.5;
      enemy.launchHalfY = (launchBounds.max.y - launchBounds.min.y) * 0.5;
      enemy.launchHalfZ = (launchBounds.max.z - launchBounds.min.z) * 0.5;
      group.position.set(enemy.x, enemy.y, enemy.z);
      group.rotation.y = Math.atan2(dirX, dirZ);
      enemy.playerStrike = false;
      enemy.attackTimer = 0;
      return true;
    }

    launchEnemiesInSphere(x, y, z, radius, damage, dirX, dirZ, onHit, flyersOnly = false) {
      let connected = false;
      if (!flyersOnly || this.titans.active?.spec.altitude) connected = this.titans.sphereHit(x, y, z, radius, damage, onHit);
      for (const enemy of this.pool) {
        if (!enemy.active || enemy.held || enemy.launchTime > 0 || (flyersOnly && !enemy.spec.fly)) continue;
        const ey = enemy.spec.fly ? enemy.y : enemy.y + 1.4;
        if (Math.hypot(enemy.x - x, (ey - y) * 0.72, enemy.z - z) > enemy.spec.radius + radius) continue;
        connected = true;
        const radial = dirX === 0 && dirZ === 0;
        const pushX = radial ? enemy.x - x : dirX;
        const pushZ = radial ? enemy.z - z : dirZ;
        if (this.launchEnemy(enemy, pushX, pushZ, damage, flyersOnly ? -2 : 2)) continue;
        const result = this.damageEnemy(enemy, damage);
        if (result) onHit(result);
      }
      return connected;
    }

    updateLaunchedEnemy(enemy, dt, world) {
      const fromX = enemy.x;
      const fromZ = enemy.z;
      enemy.launchTime -= dt;
      enemy.x += enemy.vx * dt;
      enemy.z += enemy.vz * dt;
      enemy.launchVy -= 22 * dt;
      enemy.y = Math.max(0.2, enemy.y + enemy.launchVy * dt);
      const angle = (1 - Math.max(0, enemy.launchTime) / LAUNCH_DURATION) * Math.PI * 2;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const centerOffsetY = enemy.launchCenterY * cos - enemy.launchCenterZ * sin;
      const centerOffsetZ = enemy.launchCenterY * sin + enemy.launchCenterZ * cos;
      const halfHeight = Math.abs(cos) * enemy.launchHalfY + Math.abs(sin) * enemy.launchHalfZ;
      const centerY = Math.max(enemy.y + enemy.launchCenterY, enemy.y + halfHeight + 0.04);
      const centerShift = enemy.launchCenterZ - centerOffsetZ;
      const yaw = enemy.group.rotation.y;
      enemy.group.position.set(enemy.x + Math.sin(yaw) * centerShift, centerY - centerOffsetY, enemy.z + Math.cos(yaw) * centerShift);
      enemy.launchTop = centerY + halfHeight;
      enemy.group.rotation.x = angle;
      enemy.group.rotation.z = 0;
      if (enemy.spec.id === "tank" && world.crossesSoccerGoal(fromX, fromZ, enemy.x, enemy.y, enemy.z)) {
        this.callbacks.onStunt?.("goals", enemy.x, enemy.y, enemy.z);
        enemy.launchDamage = 99;
        enemy.launchTime = 0;
      }
      let hitBuilding = null;
      let firstHit = Infinity;
      const radius = Math.min(enemy.spec.radius, 2);
      const stepX = enemy.x - fromX;
      const stepZ = enemy.z - fromZ;
      for (const building of world.activeBuildings) {
        if (enemy.launchTime <= 0) break;
        if (building.flattened || !building.layers.length || centerY - halfHeight > world.getBuildingTopY(building)) continue;
        const halfW = building.w / 2 + radius;
        const halfD = building.d / 2 + radius;
        const x = fromX - building.x;
        const z = fromZ - building.z;
        if ((!stepX && Math.abs(x) > halfW) || (!stepZ && Math.abs(z) > halfD)) continue;
        const nearX = stepX ? (-Math.sign(stepX) * halfW - x) / stepX : -Infinity;
        const farX = stepX ? (Math.sign(stepX) * halfW - x) / stepX : Infinity;
        const nearZ = stepZ ? (-Math.sign(stepZ) * halfD - z) / stepZ : -Infinity;
        const farZ = stepZ ? (Math.sign(stepZ) * halfD - z) / stepZ : Infinity;
        const entry = Math.max(0, nearX, nearZ);
        if (entry > Math.min(1, farX, farZ) || entry >= firstHit) continue;
        hitBuilding = building;
        firstHit = entry;
      }
      // Sweep the same segment against smaller street targets. Resolve only
      // the first contact, even when the last frame crosses a thin target.
      let object = null;
      const length2 = stepX*stepX + stepZ*stepZ;
      for (let set=0; set<3 && enemy.launchTime>0; set++) {
        const list = set===0 ? world.cars : set===1 ? world.activeTrees : world.activeProps;
        for (let j=0;j<list.length;j++) {
          const p = list[j];
          if (set===0 ? !p.alive : p.destroyed) continue;
          const dx = p.x-fromX, dz = p.z-fromZ, reach = radius+p.radius;
          if (Math.abs(dx)>reach+Math.abs(stepX) || Math.abs(dz)>reach+Math.abs(stepZ)) continue;
          const h = set===0 ? p.mesh.position.y+1 : set===1 ? 2 : p.kind==="bridge" ? 5 : p.y;
          if (Math.abs(centerY-h)>halfHeight+(set===0 ? 1.2 : 2)) continue;
          const dot = dx*stepX+dz*stepZ, c = dx*dx+dz*dz-reach*reach;
          const disc = dot*dot-length2*c;
          if (c>0 && (dot<=0 || disc<0)) continue;
          const entry = c<=0 ? 0 : (dot-Math.sqrt(disc))/length2;
          if (entry>1 || entry>=firstHit) continue;
          object = p;
          firstHit = entry;
          hitBuilding = null;
        }
      }
      if (object) {
        enemy.x = fromX + stepX*firstHit;
        enemy.z = fromZ + stepZ*firstHit;
        enemy.launchTime = 0;
        this.callbacks.onLaunchedObject?.(object,enemy.thrown);
        if (!enemy.active) return;
        this.callbacks.onStunt?.("bowled",enemy.x,enemy.y,enemy.z);
      }
      if (hitBuilding) {
        enemy.x = fromX + stepX * firstHit;
        enemy.z = fromZ + stepZ * firstHit;
        const floor = Math.max(0, Math.min(hitBuilding.layers.length - 1, Math.floor(centerY / hitBuilding.layerHeight)));
        const result = world.destroyBuildingLayer(hitBuilding, floor);
        if (result) {
          this.callbacks.onLaunchedBuilding?.(result,enemy.thrown);
          this.callbacks.onStunt?.("bowled", enemy.x, enemy.y, enemy.z);
        }
        enemy.launchDamage++;
        enemy.launchTime = 0;
      }
      if (enemy.thrown && enemy.launchTime > 0 && this.titans.active &&
          this.titans.sphereHit(enemy.x,centerY,enemy.z,radius,5,this.callbacks.onLaunchHit)) {
        enemy.launchTime = 0;
        this.callbacks.onStunt?.("bowled",enemy.x,enemy.y,enemy.z);
      }
      for (const other of this.pool) {
        if (enemy.launchTime <= 0) break;
        if (other === enemy || !other.active || other.held || other.launchTime > 0) continue;
        if (Math.hypot(enemy.x - other.x, enemy.y - other.y, enemy.z - other.z) > enemy.spec.radius + other.spec.radius) continue;
        if (enemy.thrown || !this.launchEnemy(other, enemy.vx, enemy.vz, 2)) {
          const result = this.damageEnemy(other, enemy.thrown ? 5 : 2);
          if (result) this.callbacks.onLaunchHit?.(result);
        }
        this.callbacks.onStunt?.("bowled", enemy.x, enemy.y, enemy.z);
        enemy.launchTime = 0;
      }
      if (enemy.launchTime <= 0) {
        enemy.group.rotation.x = 0;
        enemy.group.rotation.z = 0;
        enemy.group.position.set(enemy.x, enemy.y, enemy.z);
        const result = this.damageEnemy(enemy, enemy.launchDamage);
        if (result) this.callbacks.onLaunchHit?.(result);
      }
    }

    animateCreatureRig(e, dt, time, i, isMoving, state = "normal") {
      const rig = e.rig;
      if (!rig || rig.isVehicle) return;
      const spec = e.spec;
      const wideStance = spec.id === "crab" || spec.id === "spider";

      if (state === "windup") {
        // Dramatic boss roar / pawing anticipation before charging!
        e.walkPhase += dt * 16;
        const shake = Math.sin(time * 32 + i);
        rig.torso.rotation.x = -0.34 + shake * 0.04;
        rig.torso.rotation.z = shake * 0.09;
        rig.torso.rotation.y = Math.sin(time * 12 + i) * 0.14;
        if (rig.head) rig.head.rotation.x = -0.32 + shake * 0.06;
        if (rig.jaw) rig.jaw.rotation.x = 0.72 + Math.sin(time * 24) * 0.12;
        if (rig.leftArm) rig.leftArm.rotation.x = -1.35 + Math.sin(e.walkPhase) * 0.25;
        if (rig.rightArm) rig.rightArm.rotation.x = -1.35 - Math.sin(e.walkPhase) * 0.25;
        if (rig.leftLeg) rig.leftLeg.rotation.x = Math.sin(e.walkPhase) * 0.45;
        if (rig.rightLeg) rig.rightLeg.rotation.x = -Math.sin(e.walkPhase) * 0.45;
        if (rig.tail) rig.tail.rotation.y = Math.sin(time * 18 + i) * 0.55;
        if (rig.tail2) rig.tail2.rotation.y = Math.sin(time * 18 + i - 0.8) * 0.7;
        return;
      }

      if (state === "charge") {
        // Furious bull-rush sprint!
        e.walkPhase += dt * 19;
        const s = Math.sin(e.walkPhase);
        rig.torso.rotation.x = 0.34;
        rig.torso.rotation.z = s * 0.16;
        rig.torso.rotation.y = s * 0.12;
        if (rig.head) rig.head.rotation.x = -0.18;
        if (rig.jaw) rig.jaw.rotation.x = 0.58 + Math.abs(s) * 0.22;
        if (rig.leftArm) rig.leftArm.rotation.x = -0.95 - s * 0.65;
        if (rig.rightArm) rig.rightArm.rotation.x = -0.95 + s * 0.65;
        if (rig.leftLeg) rig.leftLeg.rotation.x = s * 0.95;
        if (rig.rightLeg) rig.rightLeg.rotation.x = -s * 0.95;
        if (rig.tail) rig.tail.rotation.y = Math.sin(time * 16 + i) * 0.48;
        if (rig.tail2) rig.tail2.rotation.y = Math.sin(time * 16 + i - 0.7) * 0.65;
        return;
      }

      if (state === "recover") {
        // Dizzy, panting vulnerable stagger!
        const dizzy = Math.sin(time * 5.2 + i);
        const pant = Math.sin(time * 8.5 + i);
        rig.torso.rotation.x = 0.42 + pant * 0.06;
        rig.torso.rotation.z = dizzy * 0.18;
        rig.torso.rotation.y = dizzy * 0.14;
        if (rig.head) {
          rig.head.rotation.x = 0.28 + pant * 0.08;
          rig.head.rotation.z = dizzy * 0.26;
        }
        if (rig.jaw) rig.jaw.rotation.x = 0.32 + pant * 0.18;
        if (rig.leftArm) rig.leftArm.rotation.x = 0.35 + dizzy * 0.2;
        if (rig.rightArm) rig.rightArm.rotation.x = 0.35 - dizzy * 0.2;
        if (rig.leftLeg) rig.leftLeg.rotation.x *= 0.85;
        if (rig.rightLeg) rig.rightLeg.rotation.x *= 0.85;
        for (let leg = 0; leg < rig.extraLegs.length; leg++) {
          rig.extraLegs[leg].rotation.x *= 0.88;
          rig.extraLegs[leg].rotation.z = dizzy * 0.1;
        }
        if (rig.tail) rig.tail.rotation.y = dizzy * 0.22;
        if (rig.tail2) rig.tail2.rotation.y = dizzy * 0.28;
        return;
      }

      if (rig.head) {
        rig.head.rotation.x = Math.sin(time * 4 + i) * 0.08;
        rig.head.rotation.z = spec.id === "crab" ? Math.sin(time * 6.5 + i) * 0.12 : 0;
      }
      for (let leg = 0; leg < rig.extraLegs.length; leg++) {
        const limb = rig.extraLegs[leg];
        const phase = e.walkPhase + leg * Math.PI * 0.85;
        limb.rotation.x += ((isMoving ? Math.sin(phase) * 0.44 : Math.sin(time * 2.5 + leg) * 0.05) - limb.rotation.x) * Math.min(1, 14 * dt);
        limb.rotation.z = isMoving ? Math.max(0, Math.cos(phase)) * limb.userData.side * 0.26 : 0;
      }
      if (isMoving) {
        e.walkPhase += dt * (spec.id === "spider" ? 12.5 : 8.8);
        const s = Math.sin(e.walkPhase);
        if (rig.leftLeg) rig.leftLeg.rotation.x = s * (wideStance ? 0.3 : 0.74);
        if (rig.rightLeg) rig.rightLeg.rotation.x = -s * (wideStance ? 0.3 : 0.74);
        if (rig.leftArm) {
          rig.leftArm.rotation.x = -s * 0.48 - 0.18;
          rig.leftArm.rotation.y = spec.id === "crab" ? Math.sin(time * 7 + i) * 0.18 : 0;
        }
        if (rig.rightArm) {
          rig.rightArm.rotation.x = s * 0.48 - 0.18;
          rig.rightArm.rotation.y = spec.id === "crab" ? -Math.sin(time * 7 + i) * 0.18 : 0;
        }
        rig.torso.rotation.z = s * 0.12;
        rig.torso.rotation.x = 0.1;
      } else {
        const breath = Math.sin(time * 4.0 + i);
        if (rig.leftLeg) rig.leftLeg.rotation.x *= 0.85;
        if (rig.rightLeg) rig.rightLeg.rotation.x *= 0.85;
        if (rig.leftArm) {
          rig.leftArm.rotation.x = -0.18 + breath * 0.12;
          rig.leftArm.rotation.y = spec.id === "crab" ? Math.sin(time * 5 + i) * 0.22 : 0;
        }
        if (rig.rightArm) {
          rig.rightArm.rotation.x = -0.18 - breath * 0.12;
          rig.rightArm.rotation.y = spec.id === "crab" ? -Math.sin(time * 5 + i) * 0.22 : 0;
        }
        rig.torso.rotation.z *= 0.85;
        rig.torso.rotation.x = breath * 0.04;
      }

      // Big arm punch/claw swipe when smashing a building or attacking Zilla!
      if (e.attackTimer > 0) {
        const phase = 1 - e.attackTimer / CREATURE_ATTACK_TIME;
        const strike = phase < 0.34 ? -Math.sin((phase / 0.34) * Math.PI) * 0.55
          : Math.sin(((phase - 0.34) / 0.66) * Math.PI) * 1.55;
        rig.torso.rotation.y = (wideStance ? 0.26 : 0.65) * strike;
        rig.torso.rotation.x = (wideStance ? 0.3 : 0.18) * strike;
        if (rig.rightArm) rig.rightArm.rotation.x = -1.42 * strike;
        if (rig.leftArm) rig.leftArm.rotation.x = (spec.id === "crab" ? -1.25 : -0.72) * strike;
        if (rig.head) rig.head.rotation.x = 0.32 * strike;
        if (rig.jaw) rig.jaw.rotation.x = Math.max(0.08, 0.72 * Math.sin(phase * Math.PI));
      } else {
        rig.torso.rotation.y *= 0.8;
        if (rig.jaw) rig.jaw.rotation.x = 0.08 + Math.sin(time * 4.8 + i) * 0.07;
      }
      if (rig.tail) {
        rig.tail.rotation.y = Math.sin(time * (isMoving ? 9.0 : 3.8) + i) * 0.38;
      }
      if (rig.tail2) {
        rig.tail2.rotation.y = Math.sin(time * (isMoving ? 9.0 : 3.8) + i - 0.85) * 0.52;
      }
    }

    applyEnemyJuicyScale(e, dt, time, i, telegraphPct = 0) {
      e.squash = Math.max(0, e.squash - dt * 5.2);
      e.recoil = Math.max(0, e.recoil - dt * 6.5);
      const base = e.isBoss ? 1.85 : 1.0;
      const sq = Math.sin(e.squash * Math.PI) * 0.22;
      const tele = telegraphPct > 0 ? Math.sin(time * 36 + i) * 0.06 * telegraphPct + 0.08 * telegraphPct : 0;
      const breath = e.spec.isCreature ? Math.sin(time * 3.8 + i) * 0.025 : 0;
      const sx = base * (1 + sq + tele - breath * 0.5);
      const sy = base * (1 - sq * 0.85 + tele + breath);
      const sz = base * (1 + sq + tele - e.recoil * 0.14);
      e.group.scale.set(sx, sy, sz);
    }

    updateBossCharge(enemy, dt, time, i, player, world, dx, dz, distance) {
      enemy.chargeCooldown -= dt;
      if (enemy.recovery > 0) {
        enemy.recovery -= dt;
        enemy.group.rotation.x = 0;
        this.animateCreatureRig(enemy, dt, time, i, false, "recover");
        this.applyEnemyJuicyScale(enemy, dt, time, i, 0);
        if (enemy.hurtFlash > 0) {
          enemy.hurtFlash -= dt;
          enemy.bodyMat.color.setHex(enemy.hurtFlash > 0 ? 0xffffff : enemy.tint);
        }
        return true;
      }
      if (enemy.chargeWindup > 0) {
        enemy.chargeWindup -= dt;
        enemy.group.rotation.x = 0;
        enemy.group.rotation.y = Math.atan2(enemy.vx, enemy.vz);
        this.animateCreatureRig(enemy, dt, time, i, false, "windup");
        const wPct = 1 - Math.max(0, enemy.chargeWindup) / 0.7;
        this.applyEnemyJuicyScale(enemy, dt, time, i, wPct);
        enemy.stepDustTimer -= dt;
        if (enemy.stepDustTimer <= 0) {
          enemy.stepDustTimer = 0.2;
          this.callbacks.onEnemyStepDust?.(enemy.x, enemy.y + 0.2, enemy.z, 1.4);
        }
        if (enemy.hurtFlash > 0) {
          enemy.hurtFlash -= dt;
          enemy.bodyMat.color.setHex(enemy.hurtFlash > 0 ? 0xffffff : enemy.tint);
        } else {
          enemy.bodyMat.color.setHex(Math.sin(time * 34) > 0 ? 0xffedd5 : enemy.tint);
        }
        if (enemy.chargeWindup <= 0) {
          enemy.chargeTime = 0.75;
          enemy.squash = 0.85;
          enemy.bodyMat.color.setHex(enemy.tint);
        }
        return true;
      }
      if (enemy.chargeTime > 0) {
        enemy.chargeTime -= dt;
        enemy.x += enemy.vx * dt;
        enemy.z += enemy.vz * dt;
        enemy.y = 0.2;
        enemy.group.position.set(enemy.x, enemy.y + Math.abs(Math.sin(enemy.walkPhase)) * 0.45, enemy.z);
        enemy.group.rotation.x = 0;
        this.animateCreatureRig(enemy, dt, time, i, true, "charge");
        this.applyEnemyJuicyScale(enemy, dt, time, i, 0);
        enemy.stepDustTimer -= dt;
        if (enemy.stepDustTimer <= 0) {
          enemy.stepDustTimer = 0.11;
          this.callbacks.onEnemyStepDust?.(enemy.x, enemy.y + 0.25, enemy.z, 1.75);
        }
        if (enemy.hurtFlash > 0) {
          enemy.hurtFlash -= dt;
          enemy.bodyMat.color.setHex(enemy.hurtFlash > 0 ? 0xffffff : enemy.tint);
        }
        for (const building of world.activeBuildings) {
          if (building.flattened || !building.layers.length) continue;
          if (Math.abs(enemy.x - building.x) >= building.w / 2 + 1.2 || Math.abs(enemy.z - building.z) >= building.d / 2 + 1.2) continue;
          const result = world.destroyBuildingLayer(building, 0);
          if (result) this.callbacks.onEnemyDestroyLayer?.(result);
          enemy.chargeTime = 0;
          enemy.recovery = 1.8;
          enemy.squash = 1.0;
          this.callbacks.onStunt?.("bait", enemy.x, enemy.y, enemy.z);
          return true;
        }
        if (Math.hypot(player.x - enemy.x, player.y - enemy.y, player.z - enemy.z) < 4) {
          this.callbacks.onPlayerHit?.(enemy.spec.damage + 4, enemy.x, enemy.y + 1, enemy.z);
          enemy.chargeTime = 0;
          enemy.squash = 0.9;
        }
        if (enemy.chargeTime <= 0) enemy.recovery = 0.65;
        return true;
      }
      enemy.group.rotation.x = 0;
      if (enemy.chargeCooldown <= 0 && distance > 7 && distance < 19 && Math.abs(player.y - enemy.y) < 3) {
        enemy.vx = dx / distance * 29;
        enemy.vz = dz / distance * 29;
        enemy.chargeWindup = 0.7;
        enemy.chargeCooldown = 5;
        enemy.stepDustTimer = 0;
        return true;
      }
      return false;
    }

    forEachSphereHit(cx, cy, cz, radius, damage, onHit) {
      this.titans.sphereHit(cx, cy, cz, radius, damage, onHit);
      for (const enemy of this.pool) {
        if (!enemy.active || enemy.held) continue;
        const y = enemy.spec.fly ? enemy.y : enemy.y + 1.4;
        if (Math.hypot(enemy.x - cx, (y - cy) * 0.72, enemy.z - cz) <= enemy.spec.radius + radius) {
          const result = this.damageEnemy(enemy, damage);
          if (result) onHit(result);
        }
      }
    }

    updateMarkers(camera, player) {
      let count = 0;
      for (const enemy of this.pool) {
        if (!enemy.active || enemy.held) continue;
        const dx = enemy.x - player.x;
        const dz = enemy.z - player.z;
        if (dx * dx + dz * dz > 60 * 60) continue;
        const height = enemy.launchTime > 0 ? enemy.launchTop + 0.55
          : enemy.y + enemy.markerHeight * (enemy.isBoss ? 1.85 : 1);
        markerTransform.position.set(enemy.x, height, enemy.z);
        markerTransform.quaternion.copy(camera.quaternion);
        markerTransform.scale.setScalar(enemy.isBoss ? 1.65 : 1);
        markerTransform.updateMatrix();
        this.markers.setMatrixAt(count++, markerTransform.matrix);
      }
      this.markers.count = count;
      if (count > 0) this.markers.instanceMatrix.needsUpdate = true;
    }

    resetAll() {
      this.carried = null;
      this.grabDelay = 0;
      this.titans.reset();
      this.markers.count = 0;
      this.wave = 0;
      this.threat = 0;
      this.threshold = 100;
      for (let i = 0; i < this.pool.length; i++) {
        this.pool[i].held = this.pool[i].thrown = false;
        this.pool[i].active = false;
        this.pool[i].group.visible = false;
      }
      for (let i = 0; i < this.projectiles.length; i++) {
        this.projectiles[i].active = false;
        this.projectiles[i].group.visible = false;
      }
      for (let i = 0; i < this.trails.length; i++) {
        this.trails[i].active = false;
        this.trailInstMesh.setMatrixAt(i, this._zeroMat);
      }
      this.trailInstMesh.instanceMatrix.needsUpdate = true;
    }

    update(dt, time, player, world) {
      this.grabDelay = Math.max(0,this.grabDelay-dt);
      this.titans.update(dt, time, player, world);
      const px = player.x;
      const py = player.y + 2.4;
      const pz = player.z;
      const buildings = world ? world.activeBuildings : [];

      for (let i = 0; i < this.pool.length; i++) {
        const e = this.pool[i];
        if (!e.active || e.held) continue;

        if (e.launchTime > 0) {
          this.updateLaunchedEnemy(e, dt, world);
          continue;
        }
        if (e === this.dozer) { this.updateDozer(e,dt,time,player,world); continue; }
        const spec = e.spec;
        const dx = px - e.x;
        const dz = pz - e.z;
        const distXZ = Math.max(0.01, Math.hypot(dx, dz));

        if (e.isBoss && this.updateBossCharge(e, dt, time, i, player, world, dx, dz, distXZ)) {
          if (e.recovery > 0 && !player.dead && player.vy < -2 &&
            player.y > e.y + 1.4 && player.y < e.y + 4.8 && distXZ < e.spec.radius + 2) {
            const result = this.damageEnemy(e, 3);
            if (result) this.callbacks.onEnemyStomped?.(result);
          }
          continue;
        }
        if (!e.isBoss && e.recovery > 0) {
          e.recovery -= dt;
          e.group.rotation.x = 0;
          this.animateCreatureRig(e, dt, time, i, false, "recover");
          this.applyEnemyJuicyScale(e, dt, time, i, 0);
          if (e.hurtFlash > 0) {
            e.hurtFlash -= dt;
            e.bodyMat.color.setHex(e.hurtFlash > 0 ? 0xffffff : e.tint);
          }
          continue;
        }
        e.group.rotation.x = 0;

        // If player ran super far away, smoothly re-approach from far horizon (never pop in close!)
        if (distXZ > 135) {
          const ang = Math.random() * Math.PI * 2;
          if (spec.fly) {
            e.x = px + Math.cos(ang) * 84;
            e.z = pz + Math.sin(ang) * 84;
            e.y = spec.flyHeight + 20;
          } else {
            const chunkSize = window.OHMYZILLA_CONST ? window.OHMYZILLA_CONST.CHUNK_SIZE : 48;
            e.x = Math.round(px / chunkSize) * chunkSize + 2.4;
            e.z = pz + (Math.random() < 0.5 ? 1 : -1) * 82;
          }
        }

        const lure=e.lureTime>0 && !e.isBoss && !e.isTitan;
        if (lure) {
          e.lureTime-=dt;
          e.fireTimer=Math.max(e.fireTimer,.65);
          e.meleeCooldown=Math.max(e.meleeCooldown,.65);
        }
        e.meleeCooldown = Math.max(0, e.meleeCooldown - dt);
        if (spec.fly) {
          // Approach swiftly from far skyline, then orbit CLOSE & swoop within Zilla's jump-punch reach!
          const approachSpeed = distXZ > spec.range + 6 ? spec.speed * 1.55 : spec.speed;
          if (distXZ > spec.range + 4) {
            e.x += (dx / distXZ) * approachSpeed * dt;
            e.z += (dz / distXZ) * approachSpeed * dt;
            e.orbitAngle = Math.atan2(e.z - pz, e.x - px);
          } else {
            e.orbitAngle += e.orbitDir * (spec.speed / Math.max(8, spec.range)) * dt;
            // Periodic swoop-in so flyers dip right into punch/jump range!
            const swoop = Math.sin(time * 1.7 + i * 1.3);
            const desiredDist = lure ? 2.8 : spec.range * (swoop > 0.2 ? 0.55 : 0.85);
            const targetX = px + Math.cos(e.orbitAngle) * desiredDist;
            const targetZ = pz + Math.sin(e.orbitAngle) * desiredDist;
            e.x += (targetX - e.x) * Math.min(1, 2.6 * dt);
            e.z += (targetZ - e.z) * Math.min(1, 2.6 * dt);
          }

          // Stay at reachable height above Zilla, lifting only when directly over a taller building
          let minClearY = Math.max(3.2, player.y + spec.flyHeight + Math.sin(time * 2.8 + i) * 0.78);
          for (let bIdx = 0; bIdx < buildings.length; bIdx++) {
            const b = buildings[bIdx];
            if (b.flattened || b.layers.length === 0) continue;
            if (
              Math.abs(e.x - b.x) < b.w * 0.5 + spec.radius + 0.5 &&
              Math.abs(e.z - b.z) < b.d * 0.5 + spec.radius + 0.5
            ) {
              const roofY = world.getBuildingTopY(b) + 2.2;
              if (roofY > minClearY) minClearY = roofY;
            }
          }
          const prevY = e.y;
          e.y += (minClearY - e.y) * Math.min(1, 4.5 * dt);
          const climbRate = (e.y - prevY) / Math.max(0.008, dt);

          const rig = e.rig;
          const targetBank = distXZ <= spec.range + 4
            ? -e.orbitDir * (spec.id === "jet" ? 0.58 : spec.id === "chopper" ? 0.32 : 0.24)
            : Math.sin(time * 3.2 + i) * 0.14;
          const targetPitch = (spec.id === "chopper" ? 0.24 : spec.id === "drone" ? 0.22 : 0.12)
            - Math.max(-0.32, Math.min(0.32, climbRate * 0.05))
            - e.recoil * 0.38;
          e.bankAngle += (targetBank - e.bankAngle) * Math.min(1, 7 * dt);
          e.pitchAngle += (targetPitch - e.pitchAngle) * Math.min(1, 8 * dt);

          if (e.rotor) e.rotor.rotation.y += 28 * dt;
          if (rig) {
            if (rig.tailRotor) rig.tailRotor.rotation.x += 34 * dt;
            if (rig.subRotors && rig.subRotors.length) {
              for (let rIdx = 0; rIdx < rig.subRotors.length; rIdx++) {
                rig.subRotors[rIdx].rotation.y += (rIdx % 2 === 0 ? 34 : -34) * dt;
              }
            }
            if (rig.flames && rig.flames.length) {
              const boost = 0.85 + Math.sin(time * 52 + i) * 0.38 + (distXZ > spec.range + 4 ? 0.55 : 0) + e.recoil * 0.6;
              for (let fIdx = 0; fIdx < rig.flames.length; fIdx++) {
                rig.flames[fIdx].scale.set(1, 1, boost);
              }
            }
            if (rig.spinRing) {
              const teleBoost = e.fireTimer < 0.45 ? 2.6 : 1.0;
              rig.spinRing.rotation.y += 7.5 * teleBoost * dt;
            }
            if (rig.coreGlow) {
              const pulse = 0.85 + Math.sin(time * 16 + i) * 0.25 + (e.fireTimer < 0.45 ? 0.45 : 0);
              rig.coreGlow.scale.set(pulse, 1, pulse);
            }
            if (rig.bodyPivot) {
              rig.bodyPivot.rotation.x = e.pitchAngle;
              rig.bodyPivot.rotation.z = e.bankAngle;
            }
          }

          if (spec.id === "ufo") {
            e.group.rotation.y += 1.6 * dt;
            e.group.rotation.z = Math.sin(time * 3.8 + i) * 0.16;
          } else {
            e.group.rotation.y = Math.atan2(px - e.x, pz - e.z);
            e.group.rotation.z = Math.sin(time * 3.5 + i) * 0.06;
          }
        } else {
          // Ground enemies approach swiftly from down the street!
          const moveSpd = distXZ > 36 ? spec.speed * 1.45 : spec.speed;
          const stopDist = lure && !spec.isCreature ? 2.8 : spec.isCreature ? spec.radius + player.radius + 0.45 : spec.melee ? 2.6 : spec.range * 0.72;
          let isMoving = false;
          if (distXZ > stopDist && !e.playerStrike) {
            e.x += (dx / distXZ) * moveSpd * dt;
            e.z += (dz / distXZ) * moveSpd * dt;
            isMoving = true;
          }

          if (e.smashCooldown > 0) e.smashCooldown -= dt;
          if (e.attackTimer > 0) e.attackTimer = Math.max(0, e.attackTimer - dt);
          if (e.playerStrike && e.attackTimer <= CREATURE_IMPACT_TIME) {
            e.playerStrike = false;
            const reach = stopDist + 1.0;
            if (!player.dead && distXZ < reach && Math.abs(e.y - player.y) < 3.2 && this.callbacks.onPlayerHit) {
              this.callbacks.onPlayerHit(spec.damage, e.x, e.y + 1.6, e.z);
            } else if (spec.id === "crab") {
              e.recovery = 1.15;
            }
          }

          // Building interaction: Giant Creatures SMASH through buildings! Vehicles steer around them!
          for (let bIdx = 0; bIdx < buildings.length; bIdx++) {
            const b = buildings[bIdx];
            if (b.flattened || b.layers.length === 0) continue;
            const halfW = b.w * 0.5 + spec.radius + 0.35;
            const halfD = b.d * 0.5 + spec.radius + 0.35;
            const bdx = e.x - b.x;
            const bdz = e.z - b.z;
            const ovX = halfW - Math.abs(bdx);
            const ovZ = halfD - Math.abs(bdz);
            if (ovX > 0 && ovZ > 0) {
              if (spec.isCreature && !e.playerStrike && e.smashCooldown <= 0) {
                // Giant Kaiju enemy punches/smashes the building's bottom layer!
                e.smashCooldown = 0.78;
                e.attackTimer = CREATURE_ATTACK_TIME;
                const res = world.destroyBuildingLayer(b, 0);
                if (res && this.callbacks.onEnemyDestroyLayer) {
                  this.callbacks.onEnemyDestroyLayer(res);
                }
              }
              if (!b.flattened) {
                if (ovX < ovZ) {
                  e.x = b.x + (bdx >= 0 ? halfW : -halfW);
                  if (!spec.isCreature) e.z += Math.sign(pz - e.z || 1) * moveSpd * 0.65 * dt;
                } else {
                  e.z = b.z + (bdz >= 0 ? halfD : -halfD);
                  if (!spec.isCreature) e.x += Math.sign(px - e.x || 1) * moveSpd * 0.65 * dt;
                }
              }
            }
          }

          // Giant Creatures also crush cars, trees, and city props in their path!
          if (spec.isCreature && world) {
            for (let cIdx = 0; cIdx < world.cars.length; cIdx++) {
              const car = world.cars[cIdx];
              if (!car.alive) continue;
              if (Math.hypot(car.x - e.x, car.z - e.z) < car.radius + spec.radius) {
                if (world.smashCar(car) && this.callbacks.onEnemySmashCar) {
                  this.callbacks.onEnemySmashCar(car);
                }
              }
            }
            for (let tIdx = 0; tIdx < world.activeTrees.length; tIdx++) {
              const tree = world.activeTrees[tIdx];
              if (tree.destroyed) continue;
              if (Math.hypot(tree.x - e.x, tree.z - e.z) < tree.radius + spec.radius) {
                if (world.destroyTree(tree) && this.callbacks.onEnemySmashTree) {
                  this.callbacks.onEnemySmashTree(tree);
                }
              }
            }
            for (let pIdx = 0; pIdx < world.activeProps.length; pIdx++) {
              const prop = world.activeProps[pIdx];
              if (prop.destroyed || prop.kind === "bridge") continue;
              if (Math.hypot(prop.x - e.x, prop.z - e.z) < prop.radius + spec.radius) {
                if (world.destroyProp(prop) && this.callbacks.onEnemySmashProp) {
                  this.callbacks.onEnemySmashProp(prop);
                }
              }
            }
          }

          const groundBaseY = world && world.isInWater(e.x, e.z) ? -0.85 : 0.2;
          e.y = groundBaseY;
          const faceYaw = Math.atan2(dx, dz);
          e.group.rotation.y = faceYaw;

          // Full articulated animation for Giant Creatures AND Ground Vehicles!
          if (e.rig && !e.rig.isVehicle) {
            this.animateCreatureRig(e, dt, time, i, isMoving, "normal");
            if (isMoving) {
              e.y = groundBaseY + Math.abs(Math.cos(e.walkPhase)) * 0.3;
              e.stepDustTimer -= dt;
              if (e.stepDustTimer <= 0) {
                e.stepDustTimer = e.isBoss ? 0.24 : 0.42;
                this.callbacks.onEnemyStepDust?.(e.x, groundBaseY + 0.15, e.z, e.isBoss ? 1.5 : 0.85);
              }
            }
          } else {
            e.hopPhase += dt * (isMoving ? 14 : 6);
            e.y = groundBaseY + (isMoving ? Math.abs(Math.sin(e.hopPhase)) * 0.11 : Math.sin(e.hopPhase) * 0.025);
            e.group.rotation.z = isMoving ? Math.sin(e.hopPhase) * 0.045 : 0;
            if (e.rig && e.rig.isVehicle) {
              const rig = e.rig;
              if (rig.bodyPivot) {
                // Rock backward on cannon/laser recoil + lean slightly on acceleration
                rig.bodyPivot.rotation.x = -e.recoil * 0.26 + (isMoving ? 0.05 : 0);
              }
              if (rig.turret) {
                // Smoothly track Zilla with subtle hunting sway
                const sway = Math.sin(time * 2.4 + i) * 0.06;
                rig.turret.rotation.y += (sway - rig.turret.rotation.y) * Math.min(1, 8 * dt);
              }
              if (rig.barrel) {
                // Crisp cannon/dish kickback + vertical aim pitch toward Zilla
                const aimPitch = Math.max(-0.45, Math.min(0.2, -Math.atan2(py - (e.y + 1.6), Math.max(4, distXZ))));
                rig.barrel.rotation.x = aimPitch - e.recoil * 0.18;
                rig.barrel.position.z = (spec.id === "tank" ? 1.08 : 0) - e.recoil * 0.55;
              }
            }
          }
        }

        // Enemy-to-enemy separation so enemies NEVER overlap each other!
        for (let j = i + 1; j < this.pool.length; j++) {
          const other = this.pool[j];
          if (!other.active || other.held || other === this.dozer) continue;
          if (other.spec.fly !== spec.fly) continue;
          const sdx = e.x - other.x;
          const sdz = e.z - other.z;
          const sDist = Math.hypot(sdx, sdz);
          const minSep = spec.radius + other.spec.radius + 1.4;
          if (sDist > 0.001 && sDist < minSep) {
            const push = (minSep - sDist) * 0.5;
            const nx = sdx / sDist;
            const nz = sdz / sDist;
            e.x += nx * push;
            e.z += nz * push;
            other.x -= nx * push;
            other.z -= nz * push;
          }
        }

        // Hurt flash + pre-fire telegraph pulse + squash-and-stretch!
        const telegraphPct = (!spec.melee && !spec.isCreature && distXZ < spec.range + 8 && e.fireTimer < 0.38 && e.fireTimer > 0)
          ? (0.38 - e.fireTimer) / 0.38 : 0;
        if (e.hurtFlash > 0) {
          e.hurtFlash -= dt;
          e.bodyMat.color.setHex(e.hurtFlash > 0 ? 0xffffff : e.tint);
        } else if (telegraphPct > 0) {
          e.bodyMat.color.setHex(Math.sin(time * 40 + i) > 0 ? 0xfef08a : e.tint);
        } else {
          e.bodyMat.color.setHex(e.tint);
        }
        this.applyEnemyJuicyScale(e, dt, time, i, telegraphPct);

        e.group.position.set(e.x, e.y, e.z);

        // Player stomp / mid-air jump-smash collision with enemy!
        const ey = spec.fly ? e.y : e.y + 1.2;
        const eRad = e.spec.radius * (e.isBoss ? 1.55 : 1.0);
        const minTouchDist = eRad + player.radius + 0.5;
        const playerDist = Math.hypot(e.x - px, (ey - (player.y + 2.0)) * 0.72, e.z - pz);
        if (spec.isCreature && playerDist < minTouchDist + 0.75 && e.meleeCooldown <= 0 && !player.dead) {
          e.playerStrike = true;
          e.attackTimer = CREATURE_ATTACK_TIME;
          e.meleeCooldown = 1.2;
        }
        if (playerDist < minTouchDist) {
          // Jumping into a flyer OR stomping down on any enemy crushes it!
          if (!player.grounded && (spec.fly || (player.vy < -2 && player.y > ey - 1.2))) {
            if (spec.fly && this.launchEnemy(e, e.x - px, e.z - pz, 99, -2)) {
              player.vy = 13.5;
              continue;
            }
            const r = this.damageEnemy(e, e.isBoss ? 2 : 99);
            if (r && this.callbacks.onEnemyStomped) this.callbacks.onEnemyStomped(r);
            continue;
          }
          // Smoothly separate overlap only (NEVER teleport backward 4.5 units!)
          const sep = Math.max(0, minTouchDist - distXZ);
          if (sep > 0 && distXZ > 0.01) {
            e.x -= (dx / distXZ) * sep;
            e.z -= (dz / distXZ) * sep;
          }
          // Melee attack on a clean cooldown (creature visibly swipes claws/fists!)
          if (!spec.isCreature && e.meleeCooldown <= 0) {
            e.meleeCooldown = 1.05;
            if (this.callbacks.onPlayerHit) {
              this.callbacks.onPlayerHit(spec.damage, e.x, ey, e.z);
            }
          }
        }

        // Ranged attacks (only fire once they have arrived within combat range!)
        if (!spec.melee && !spec.isCreature) {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && distXZ < spec.range + 8) {
            e.fireTimer = spec.fireRate * (0.85 + Math.random() * 0.35);
            e.recoil = 1.0;
            e.squash = 0.65;
            this.fireProjectile(
              e.x,
              ey + 0.3,
              e.z,
              px,
              py,
              pz,
              spec.fly ? 24 : 21,
              spec.damage,
              spec.id === "ufo" ? 0x38bdf8 : 0xfef08a
            );
          }
        }
      }

      // Update pooled rockets + fiery trails!
      for (let i = 0; i < this.projectiles.length; i++) {
        const p = this.projectiles[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0 || p.y < 0.1) {
          p.active = false;
          p.group.visible = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.group.position.set(p.x, p.y, p.z);
        p.group.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);

        // Pulsing thruster flame + bright fiery trail puffs!
        const flicker = 0.85 + Math.sin(time * 48 + i) * 0.35;
        p.flame.scale.set(1, 1, flicker);

        p.trailTimer -= dt;
        if (p.trailTimer <= 0) {
          p.trailTimer = 0.026;
          const speedLen = Math.max(0.01, Math.hypot(p.vx, p.vy, p.vz));
          const tailX = p.x - (p.vx / speedLen) * 1.05;
          const tailY = p.y - (p.vy / speedLen) * 1.05;
          const tailZ = p.z - (p.vz / speedLen) * 1.05;
          const puffColor = Math.random() < 0.45 ? 0xfef08a : p.trailColor;
          this.spawnTrailPuff(tailX, tailY, tailZ, puffColor);
        }

        // Hit Zilla?
        const hitDist = Math.hypot(p.x - px, (p.y - py) * 0.7, p.z - pz);
        if (hitDist < player.radius + 0.95) {
          p.active = false;
          p.group.visible = false;
          if (this.callbacks.onPlayerHit) {
            this.callbacks.onPlayerHit(p.damage, p.x, p.y, p.z);
          }
        }
      }

      // Fade & shrink projectile trail puffs (InstancedMesh)
      let trailDirty = false;
      for (let i = 0; i < this.trails.length; i++) {
        const tr = this.trails[i];
        if (!tr.active) continue;
        trailDirty = true;
        tr.life -= dt;
        if (tr.life <= 0) {
          tr.active = false;
          this.trailInstMesh.setMatrixAt(i, this._zeroMat);
          continue;
        }
        const t = 1 - tr.life / tr.maxLife;
        const s = Math.max(0.01, tr.startSize + (tr.endSize - tr.startSize) * t);
        this._trailDummy.position.set(tr.x, tr.y, tr.z);
        this._trailDummy.rotation.set(tr.rx, tr.ry, 0);
        this._trailDummy.scale.setScalar(s);
        this._trailDummy.updateMatrix();
        this.trailInstMesh.setMatrixAt(i, this._trailDummy.matrix);
      }
      if (trailDirty) this.trailInstMesh.instanceMatrix.needsUpdate = true;
    }
  }

  window.EnemyManager = EnemyManager;
})();
