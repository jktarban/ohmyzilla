"use strict";

(function () {
  const { LAYER_HEIGHT } = window.OHMYZILLA_CONST;
  const T = typeof window.tr === "function" ? window.tr : (k, ...v) => k.replace(/\{(\d+)\}/g, (_, i) => v[i] ?? "");

  const canvas = document.getElementById("scene-canvas");
  // Choose one treatment per playtest. "combined" is for integration checks.
  const trial = "cruise";
  const rampage = trial === "rampage" || trial === "cruise";
  let dozerDelay = 0, throwPose = 0;
  const enabled = name => trial === name || trial === "combined";
  const freeSteering = enabled("steering") || trial === "flow" || rampage;
  const openGoals = enabled("smash");
  const skyline = enabled("targets");
  const growth = enabled("growth");
  let growthTier = 0, growthTime = 0, measuredFPS = 0, cameraTight = false;
  const scoreEl = document.getElementById("score-value");
  const buildingsEl = document.getElementById("buildings-value");
  const comboPill = document.getElementById("combo-pill");
  const comboEl = document.getElementById("combo-value");
  const comboFill = document.getElementById("combo-fill");
  const ridePill = document.getElementById("ride-pill");
  const rideIconEl = document.getElementById("ride-icon");
  const rideLabelEl = document.getElementById("ride-label");
  const rideFillEl = document.getElementById("ride-fill");
  const superPill = document.getElementById("super-pill");
  const superLabelEl = document.getElementById("super-label");
  const superFillEl = document.getElementById("super-fill");
  const missionPill = document.getElementById("mission-pill");
  const missionIconEl = document.getElementById("mission-icon");
  const missionTextEl = document.getElementById("mission-text");
  const missionProgEl = document.getElementById("mission-prog");
  const bossBarEl = document.getElementById("boss-bar");
  const bossNameEl = document.getElementById("boss-name");
  const bossFillEl = document.getElementById("boss-fill");
  const hpPill = document.getElementById("hp-pill");
  const hpValueEl = document.getElementById("hp-value");
  const hpFillEl = document.getElementById("hp-fill");
  const threatPill = document.getElementById("threat-pill");
  const waveLabelEl = document.getElementById("wave-label");
  const threatFillEl = document.getElementById("threat-fill");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const retryBtn = document.getElementById("retry-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const pauseOverlay = document.getElementById("pause-overlay");
  const resumeBtn = document.getElementById("resume-btn");
  const restartBtn = document.getElementById("restart-btn");
  const scorePill = scoreEl.closest(".stat-group");
  const buildingsPill = buildingsEl.closest(".stat-group");

  // Boot lightweight Phaser instance for Phaser Launcher runtime compatibility
  if (window.Phaser) {
    try {
      new Phaser.Game({
        type: Phaser.HEADLESS,
        parent: "phaser-host",
        width: 1,
        height: 1,
        audio: { noAudio: true },
        banner: false,
        scene: { create() {} },
      });
    } catch {
      // Headless boot is optional; Three.js drives the primary WebGL canvas.
    }
  }

  const audio = new window.KaijuAudio();

  const IS_MOBILE = Boolean(window.VoxelToon && window.VoxelToon.IS_MOBILE);

  // --- Three.js Renderer, Scene, Lighting, Sky ---
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !IS_MOBILE,
    powerPreference: "high-performance",
  });
  let currentDpr = Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 0.9 : 1.5);
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  // Desktop gets crisp soft shadows; mobile skips the expensive 2nd shadow-map render pass for locked 60 FPS!
  renderer.shadowMap.enabled = !IS_MOBILE;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;

  const hud = window.createCanvasHUD(renderer, IS_MOBILE);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0ea5e9);
  scene.fog = new THREE.Fog(0x7cb9e8, IS_MOBILE ? 38 : 82, IS_MOBILE ? 84 : 175);

  // Responsive base FOV (widens smoothly in portrait so horizontal view stays roomy!)
  function getBaseFov() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    return aspect < 1 ? Math.min(72, 54 + (1 - aspect) * 32) : 54;
  }

  function getPortraitDistBoost() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    return aspect < 1 ? (1 - aspect) * 7.5 : 0;
  }

  const camera = new THREE.PerspectiveCamera(
    getBaseFov(),
    window.innerWidth / Math.max(1, window.innerHeight),
    1.2,
    300
  );

  // Rich, balanced cartoon lighting: golden afternoon sun + cool slate shadow fill
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.45);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 0.82);
  sunLight.castShadow = !IS_MOBILE;
  sunLight.shadow.mapSize.width = IS_MOBILE ? 512 : 1024;
  sunLight.shadow.mapSize.height = IS_MOBILE ? 512 : 1024;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 160;
  const shadowSpan = IS_MOBILE ? 34 : 48;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.0022;
  sunLight.shadow.normalBias = 0.14;
  scene.add(sunLight);
  scene.add(sunLight.target);

  VoxelToon.init();
  const sky = VoxelToon.createSkyAndClouds();
  scene.add(sky.group);

  // --- Juicy VFX Pools (Debris voxels + Shockwaves) ---
  const fxGroup = new THREE.Group();
  scene.add(fxGroup);

  const _instDummy = new THREE.Object3D();
  const _instColor = new THREE.Color();
  const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  const debrisPool = [];
  const DEBRIS_MAX = IS_MOBILE ? 72 : 160;
  const unitBox = VoxelToon.getUnitBox();
  const debrisInstMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: VoxelToon.getToonVertexMaterial().gradientMap,
  });
  const debrisInstMesh = new THREE.InstancedMesh(unitBox, debrisInstMat, DEBRIS_MAX);
  debrisInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debrisInstMesh.frustumCulled = false;
  fxGroup.add(debrisInstMesh);
  for (let i = 0; i < DEBRIS_MAX; i++) {
    debrisInstMesh.setMatrixAt(i, _zeroMatrix);
    debrisInstMesh.setColorAt(i, _instColor.setHex(0xffffff));
    debrisPool.push({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      ax: 0,
      ay: 0,
      az: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      size: 0.7,
      life: 0,
      maxLife: 1,
    });
  }
  debrisInstMesh.instanceMatrix.needsUpdate = true;
  if (debrisInstMesh.instanceColor) debrisInstMesh.instanceColor.needsUpdate = true;
  let debrisCursor = 0;

  function spawnDebrisBurst(x, y, z, count, colors, spreadXZ = 2.5, speed = 15, sizeRange = [0.45, 1.15]) {
    const n = IS_MOBILE ? Math.max(3, Math.round(count * 0.7)) : count;
    for (let i = 0; i < n; i++) {
      const idx = debrisCursor;
      const p = debrisPool[idx];
      debrisCursor = (debrisCursor + 1) % DEBRIS_MAX;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * spreadXZ * 2;
      p.y = y + (Math.random() - 0.5) * 1.4;
      p.z = z + (Math.random() - 0.5) * spreadXZ * 2;
      p.vx = Math.cos(angle) * spd;
      p.vy = 6 + Math.random() * (speed * 0.9);
      p.vz = Math.sin(angle) * spd;
      p.ax = Math.random() * 6;
      p.ay = Math.random() * 6;
      p.az = Math.random() * 6;
      p.rx = (Math.random() - 0.5) * 14;
      p.ry = (Math.random() - 0.5) * 14;
      p.rz = (Math.random() - 0.5) * 14;
      p.size = sizeRange[0] + Math.random() * (sizeRange[1] - sizeRange[0]);
      p.maxLife = 0.65 + Math.random() * 0.65;
      p.life = p.maxLife;
      const col = colors[i % colors.length];
      debrisInstMesh.setColorAt(idx, _instColor.setHex(col));
      _instDummy.position.set(p.x, p.y, p.z);
      _instDummy.rotation.set(p.ax, p.ay, p.az);
      _instDummy.scale.setScalar(p.size);
      _instDummy.updateMatrix();
      debrisInstMesh.setMatrixAt(idx, _instDummy.matrix);
    }
    debrisInstMesh.instanceMatrix.needsUpdate = true;
    if (debrisInstMesh.instanceColor) debrisInstMesh.instanceColor.needsUpdate = true;
  }

  // Pooled Ground Shockwave Rings (single InstancedMesh = 1 draw call!)
  const shockwaves = [];
  const RING_MAX = IS_MOBILE ? 12 : 16;
  const ringGeom = new THREE.RingGeometry(0.6, 1.0, 18);
  ringGeom.rotateX(-Math.PI / 2);
  const ringInstMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const ringInstMesh = new THREE.InstancedMesh(ringGeom, ringInstMat, RING_MAX);
  ringInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ringInstMesh.frustumCulled = false;
  fxGroup.add(ringInstMesh);
  for (let i = 0; i < RING_MAX; i++) {
    ringInstMesh.setMatrixAt(i, _zeroMatrix);
    ringInstMesh.setColorAt(i, _instColor.setHex(0xfef08a));
    shockwaves.push({ active: false, x: 0, y: 0, z: 0, life: 0, maxLife: 0.35, maxRadius: 8 });
  }
  ringInstMesh.instanceMatrix.needsUpdate = true;
  if (ringInstMesh.instanceColor) ringInstMesh.instanceColor.needsUpdate = true;
  let ringCursor = 0;

  function spawnShockwave(x, y, z, maxRadius = 8, color = 0xfef08a) {
    const idx = ringCursor;
    const sw = shockwaves[idx];
    ringCursor = (ringCursor + 1) % RING_MAX;
    sw.active = true;
    sw.maxLife = 0.34;
    sw.life = sw.maxLife;
    sw.maxRadius = maxRadius;
    sw.x = x;
    sw.y = y + 0.14;
    sw.z = z;
    ringInstMesh.setColorAt(idx, _instColor.setHex(color));
    _instDummy.position.set(sw.x, sw.y, sw.z);
    _instDummy.rotation.set(0, 0, 0);
    _instDummy.scale.setScalar(0.5);
    _instDummy.updateMatrix();
    ringInstMesh.setMatrixAt(idx, _instDummy.matrix);
    ringInstMesh.instanceMatrix.needsUpdate = true;
    if (ringInstMesh.instanceColor) ringInstMesh.instanceColor.needsUpdate = true;
  }

  function spawnImpact(x, y, z, scale = 4.2) {
    if (promoRecording) return;
    projVec.set(x,y,z).project(camera);
    if (projVec.z > 1 || projVec.z < -1 || Math.abs(projVec.x) > 1 || Math.abs(projVec.y) > 1) return;
    hud.impact((1 + projVec.x) * innerWidth / 2, (1 - projVec.y) * innerHeight / 2, scale, performance.now());
  }

  // Pooled Chunky Cartoon Voxel Dust Puffs (single InstancedMesh = 1 draw call!)
  const dustPool = [];
  const DUST_MAX = IS_MOBILE ? 36 : 72;
  const dustInstMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const dustInstMesh = new THREE.InstancedMesh(unitBox, dustInstMat, DUST_MAX);
  dustInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dustInstMesh.frustumCulled = false;
  fxGroup.add(dustInstMesh);
  for (let i = 0; i < DUST_MAX; i++) {
    dustInstMesh.setMatrixAt(i, _zeroMatrix);
    dustInstMesh.setColorAt(i, _instColor.setHex(0xf8fafc));
    dustPool.push({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      life: 0,
      maxLife: 0.5,
      startSize: 0.6,
      endSize: 2.0,
    });
  }
  dustInstMesh.instanceMatrix.needsUpdate = true;
  if (dustInstMesh.instanceColor) dustInstMesh.instanceColor.needsUpdate = true;
  let dustCursor = 0;

  function spawnDustPuffs(x, y, z, count = 6, radius = 1.4, size = 1.4, color = 0xf8fafc) {
    const n = IS_MOBILE ? Math.max(2, Math.round(count * 0.7)) : count;
    for (let i = 0; i < n; i++) {
      const idx = dustCursor;
      const d = dustPool[idx];
      dustCursor = (dustCursor + 1) % DUST_MAX;
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 3.5 + Math.random() * 5.0;
      d.active = true;
      d.x = x + Math.cos(ang) * radius * (0.4 + Math.random() * 0.6);
      d.y = y + Math.random() * 0.6;
      d.z = z + Math.sin(ang) * radius * (0.4 + Math.random() * 0.6);
      d.vx = Math.cos(ang) * spd;
      d.vy = 2.2 + Math.random() * 3.0;
      d.vz = Math.sin(ang) * spd;
      d.rx = Math.random() * 4;
      d.ry = Math.random() * 4;
      d.maxLife = 0.36 + Math.random() * 0.25;
      d.life = d.maxLife;
      d.startSize = size * 0.45;
      d.endSize = size * (1.1 + Math.random() * 0.5);
      dustInstMesh.setColorAt(idx, _instColor.setHex(color));
      _instDummy.position.set(d.x, d.y, d.z);
      _instDummy.rotation.set(d.rx, d.ry, 0);
      _instDummy.scale.setScalar(d.startSize);
      _instDummy.updateMatrix();
      dustInstMesh.setMatrixAt(idx, _instDummy.matrix);
    }
    dustInstMesh.instanceMatrix.needsUpdate = true;
    if (dustInstMesh.instanceColor) dustInstMesh.instanceColor.needsUpdate = true;
  }

  // --- Pooled Juicy Rotating 3D Voxel Heart Pickups ---
  const heartPool = [];
  for (let i = 0; i < 12; i++) {
    const h = VoxelToon.createHeartPickupMesh(false);
    h.group.visible = false;
    fxGroup.add(h.group);
    heartPool.push({
      group: h.group,
      spinGroup: h.spinGroup,
      mat: h.mat,
      halo: h.halo,
      haloMat: h.haloMat,
      active: false,
      golden: false,
      heal: 20,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      bobPhase: 0,
    });
  }
  let heartCursor = 0;

  function spawnHeartPickup(x, y, z, forceGolden = false) {
    const p = heartPool[heartCursor];
    heartCursor = (heartCursor + 1) % heartPool.length;
    const golden = forceGolden || Math.random() < 0.05;
    const ang = Math.random() * Math.PI * 2;
    p.active = true;
    p.golden = golden;
    p.rescue = false;
    p.heal = golden ? 40 : 20;
    p.mat.color.setHex(golden ? 0xfacc15 : 0xff2e63);
    p.haloMat.color.setHex(golden ? 0xfef08a : 0xff6b9d);
    p.x = x;
    p.y = Math.max(1.5, y);
    p.z = z;
    p.vx = Math.cos(ang) * (4 + Math.random() * 3.5);
    p.vy = 11 + Math.random() * 4;
    p.vz = Math.sin(ang) * (4 + Math.random() * 3.5);
    p.life = 22;
    p.bobPhase = Math.random() * Math.PI * 2;
    p.group.position.set(p.x, p.y, p.z);
    p.spinGroup.scale.setScalar(golden ? 1.2 : 1.0);
    p.group.visible = true;
    return p;
  }

  function updateHeartPickups(dt, time) {
    for (let i = 0; i < heartPool.length; i++) {
      const p = heartPool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.group.visible = false;
        continue;
      }

      // Bouncy physics until settled on street
      if (p.y > 1.35 || p.vy > 0) {
        p.vy -= 30 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y <= 1.35) {
          p.y = 1.35;
          p.vy = Math.abs(p.vy) > 3.5 ? -p.vy * 0.45 : 0;
          p.vx *= 0.45;
          p.vz *= 0.45;
        }
      }

      // Gentle magnet pull when Zilla gets close
      const dx = player.x - p.x;
      const dy = player.y + 2.2 - p.y;
      const dz = player.z - p.z;
      const dist = Math.hypot(dx, dy * 0.7, dz);
      if (dist < 12) skill("heart");
      if (dist < 6.5 && dist > 0.01) {
        const pull = Math.min(1, (6.5 - dist) / 4.5) * 16 * dt;
        p.x += (dx / dist) * pull;
        p.y += (dy / dist) * pull;
        p.z += (dz / dist) * pull;
      }

      // Juicy spin, bob, and pulsing glow halo!
      const bob = Math.sin(time * 4.8 + p.bobPhase) * 0.38;
      const pulse = 1 + Math.sin(time * 7 + p.bobPhase) * 0.09;
      p.group.position.set(p.x, p.y + bob, p.z);
      p.spinGroup.rotation.y += (p.golden ? 4.2 : 3.0) * dt;
      p.spinGroup.scale.setScalar((p.golden ? 1.2 : 1.0) * pulse);
      p.halo.scale.setScalar(0.9 + Math.sin(time * 6 + p.bobPhase) * 0.18);
      p.halo.position.y = -(p.y + bob) + 0.32;

      // Blink slightly in last 3 seconds before despawn
      p.group.visible = p.life > 3 || Math.floor(time * 12) % 2 === 0;

      // Collect!
      if (dist < 3.0 && !player.dead) {
        p.active = false;
        p.group.visible = false;
        skill("heart", true);
        audio.playHeartPickup(p.golden);
        hud.flash("hit-heal", 160);
        spawnImpact(p.x, p.y + 0.6, p.z, p.golden ? 5.2 : 3.8);
        if (p.rescue) {
          if (window.poki) window.poki.milestone("recovery", "heart", "collected");
        }
        player.hp = Math.min(player.maxHp, player.hp + p.heal);
        updateHpHUD();
        addScore(p.golden ? 200 : 75, false);
        spawnShockwave(p.x, player.y + 0.4, p.z, p.golden ? 6.5 : 4.8, p.golden ? 0xfef08a : 0xff6b9d);
        spawnDebrisBurst(
          p.x,
          p.y + 0.5,
          p.z,
          14,
          p.golden ? [0xfacc15, 0xfef08a, 0xffffff] : [0xff2e63, 0xff6b9d, 0x4ade80, 0xffffff],
          1.0,
          12,
          [0.28, 0.6]
        );
        spawnComicPopup(
          player.x,
          player.y + 5.2,
          player.z,
          p.golden ? T("+{0} MEGA HP!", p.heal) : T("+{0} HP ❤️", p.heal),
          "heal"
        );
      }
    }
  }

  // --- Pooled Bouncy Rotating 3D Ride Drops (dropped randomly from destroyed buildings!) ---
  const RIDE_KINDS = ["skateboard", "jetpack", "pogo", "bulldozer"];
  const rideDropPool = [];
  for (let i = 0; i < 6; i++) {
    const meshes = {};
    const group = new THREE.Group();
    for (const k of RIDE_KINDS) {
      const m = VoxelToon.createRideMesh(k, true);
      m.visible = false;
      group.add(m);
      meshes[k] = m;
    }
    group.visible = false;
    fxGroup.add(group);
    rideDropPool.push({
      group,
      meshes,
      kind: "skateboard",
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      bobPhase: 0,
    });
  }
  let rideDropCursor = 0;

  function spawnRideDrop(x, y, z) {
    const p = rideDropPool[rideDropCursor];
    rideDropCursor = (rideDropCursor + 1) % rideDropPool.length;
    const kind = RIDE_KINDS[Math.floor(Math.random() * RIDE_KINDS.length)];
    const ang = Math.random() * Math.PI * 2;
    p.active = true;
    p.kind = kind;
    for (const k of RIDE_KINDS) p.meshes[k].visible = k === kind;
    p.x = x;
    p.y = Math.max(1.2, y);
    p.z = z;
    p.vx = Math.cos(ang) * (4.5 + Math.random() * 3.5);
    p.vy = 12 + Math.random() * 4;
    p.vz = Math.sin(ang) * (4.5 + Math.random() * 3.5);
    p.life = 24;
    p.bobPhase = Math.random() * Math.PI * 2;
    p.group.position.set(p.x, p.y, p.z);
    p.group.visible = true;
  }

  function updateRideDrops(dt, time) {
    for (let i = 0; i < rideDropPool.length; i++) {
      const p = rideDropPool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.group.visible = false;
        continue;
      }
      // Bouncy drop physics
      if (p.y > 0.35 || p.vy > 0) {
        p.vy -= 30 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y <= 0.35) {
          p.y = 0.35;
          p.vy = Math.abs(p.vy) > 3.5 ? -p.vy * 0.42 : 0;
          p.vx *= 0.45;
          p.vz *= 0.45;
        }
      }
      // Spin & bob smoothly
      const activeMesh = p.meshes[p.kind];
      const part = activeMesh.userData.part;
      const halo = activeMesh.userData.halo;
      if (part) {
        part.rotation.y += 2.6 * dt;
        part.position.y = 0.65 + Math.sin(time * 4.2 + p.bobPhase) * 0.28;
      }
      if (halo) {
        halo.scale.setScalar(0.92 + Math.sin(time * 5.5 + p.bobPhase) * 0.16);
      }
      p.group.position.set(p.x, p.y, p.z);
      p.group.visible = p.life > 3 || Math.floor(time * 12) % 2 === 0;

      // Collect!
      const dist = Math.hypot(player.x - p.x, (player.y + 1.5 - p.y) * 0.6, player.z - p.z);
      if (dist < 12) skill("ride");
      if (dist < 3.4 && !player.dead) {
        p.active = false;
        p.group.visible = false;
        skill("ride", true);
        equipRide(p.kind);
      }
    }
  }

  // Zero-reflow HUD pill pulse helper (NEVER reads offsetWidth — zero synchronous layout stalls!)
  const pillTimers = new WeakMap();
  function pulsePill(el, ms = 130) {
    if (!el || el.classList.contains("pop")) return;
    el.classList.add("pop");
    clearTimeout(pillTimers.get(el));
    pillTimers.set(el, setTimeout(() => el.classList.remove("pop"), ms));
  }

  // 3D-projected Comic Text Popup (pre-allocated pool — ZERO DOM createElement/remove during combat!)
  const projVec = new THREE.Vector3();
  let lastPopupTime = 0;

  function spawnComicPopup(worldX, worldY, worldZ, text, styleClass = "") {
    const now = performance.now();
    // Throttle rapid-fire popups on mobile so crowded explosions stay locked at 60 FPS!
    if (IS_MOBILE && styleClass !== "big" && now - lastPopupTime < 90) return;
    lastPopupTime = now;
    projVec.set(worldX, worldY, worldZ).project(camera);
    if (projVec.z > 1) return;
    const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
    hud.popup(sx, sy, text, styleClass, now);
  }

  // --- Game Juice / Score State ---
  let score = 0;
  let bestScore = 0;
  try {
    bestScore = Number(localStorage.getItem("ohmyzilla_best") || 0) || 0;
  } catch {
    bestScore = 0;
  }
  let combo = 0;
  let comboTimer = 0;
  let hitstopTimer = 0;
  let camShake = 0;
  let fovKick = 0;
  let hintFaded = false;

  const COMBO_DURATION = 2.6;

  function formatCompactScore(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M`;
    if (n >= 100000) return `${(n / 1000).toFixed(1)}K`;
    return n.toLocaleString();
  }

  function addScore(points, bumpCombo = true) {
    if (bumpCombo) {
      combo++;
      comboTimer = COMBO_DURATION;
    }
    const mult = Math.max(1, combo);
    score += points * mult;
    scoreEl.textContent = formatCompactScore(score);
    pulsePill(scorePill, 120);

    if (combo >= 2) {
      comboPill.hidden = false;
      const isFever = combo >= 10;
      comboPill.classList.toggle("fever", isFever);
      comboEl.textContent = isFever ? T("FEVER x{0}", combo) : T("COMBO x{0}", combo);
      hud.setMeter(comboFill, 1);
      pulsePill(comboPill, 140);
    }
  }

  // --- Shared super meter. Only a full charge can launch the aerial spin. ---
  const SUPER_LABELS = { beam: "ATOMIC BLAST!", roll: "ZILLA ROLL!", spin: "TAIL SLAM!" };
  const SUPER_DURATION = 2.2;
  const ROLL_SPEED = 25;
  const WHIP_DURATION = 0.25;
  const SPIN_LAUNCH_SPEED = 28;
  const SPIN_AIR_TIME = 2 * SPIN_LAUNCH_SPEED / 54;
  const SLAM_RECOVERY = 0.42;
  const SPIN_TURNS = 4;
  const SLAM_COLORS = [0x22d3ee, 0xe0f2fe, 0x64748b];
  let superCharge = 0;
  let superTimer = 0;
  let activeSuper = null;
  let atomicTickTimer = 0;
  let rollFlattened = 0;
  let spinElapsed = 0;
  let spinTrailTimer = 0;
  let spinLandingYaw = 0;
  let superHudMove = null;

  function addSuperCharge(amount) {
    if (superTimer > 0 || player.dead || superCharge >= 100) return;
    superCharge = Math.min(100, superCharge + amount * (1 + (titanTier>=3 ? .25 : 0) + 0.15 * Math.min(5, powers[2])));
    // A full meter starts the move on the next simulation tick.
    updateSuperHUD();
  }

  function updateSuperHUD() {
    const duration = activeSuper === "spin" ? SPIN_AIR_TIME + SLAM_RECOVERY : SUPER_DURATION;
    hud.setMeter(superFillEl, activeSuper ? superTimer / duration : superCharge / 100);
    if (superHudMove !== activeSuper) {
      superHudMove = activeSuper;
      superPill.classList.toggle("ready", !!activeSuper);
      superLabelEl.textContent = T(SUPER_LABELS[activeSuper] || "SUPER");
    }
  }

  function triggerSuper(move) {
    if (enemies.carried || throwPose > 0) return;
    if (player.recoil > 0) return;
    if (player.dead || isPaused || superCharge < 100 || activeSuper || player.whipTimer > 0) return;
    const choice = Math.random();
    if (currentMission?.type === "roll" && !missionTransitioning) {
      if (currentMission.chargeDelay > 0 || player.y > 2.5 || !route.first || !route.second ||
          !world.planRoll(world.activeBuildings, player.x, player.z, route)) return;
      player.facing = Math.atan2(route.first.x-player.x, route.first.z-player.z);
      move = "roll";
      stageEvent("roll-ready");
      currentMission.rollAttempts = (currentMission.rollAttempts || 0) + 1;
      stageEvent(currentMission.rollAttempts === 1 ? "roll-first" : "roll-again");
    }
    if (window.poki) window.poki.milestone("combat", "super", "activated");
    activeSuper = move ?? (choice < 1 / 3 ? "beam" : choice < 2 / 3 ? "roll" : "spin");
    skill(activeSuper);
    if (window.poki) {
      window.poki.milestone("super", "meter", "filled");
      window.poki.milestone("super", activeSuper, "assigned");
    }
    superCharge = 0;
    superTimer = SUPER_DURATION;
    atomicTickTimer = 0;
    if (activeSuper !== "beam") {
      player.climbing = false;
      player.climbBuilding = null;
      player.punchTimer = 0;
      player.stompQueued = false;
      player.vy = 0;
    }
    if (activeSuper === "roll") {
      rollFlattened = 0;
      if (currentMission?.type === "roll" && !missionTransitioning) {
        currentMission.count = 0;
        updateMissionHUD();
      }
      audio.playStackLand();
    } else if (activeSuper === "spin") {
      superTimer = SPIN_AIR_TIME + SLAM_RECOVERY;
      spinElapsed = 0;
      spinTrailTimer = 0;
      player.grounded = false;
      player.standingBuilding = null;
      player.airbornePeakY = player.y;
      player.vy = SPIN_LAUNCH_SPEED;
      player.squashY = 1.25;
      player.squashXZ = 0.8;
      audio.playJump();
      spawnDustPuffs(player.x, player.y, player.z, 6, 2.2, 2, 0x99f6e4);
      spawnShockwave(player.x, player.y + 0.15, player.z, 6, 0x22d3ee);
    } else {
      audio.playAtomicBreath();
    }
    player.roarTimer = superTimer;
    updateSuperHUD();
    camShake = Math.max(camShake, 0.7);
    fovKick = Math.max(fovKick, 5);
  }

  // --- Zilla Rides (Skateboard, Jetpack, Mega Pogo, Bulldozer) ---
  const RIDE_INFO = {
    skateboard: { icon: "🛹", name: "SKATEBOARD", duration: 18 },
    jetpack: { icon: "🚀", name: "JETPACK", duration: 18 },
    pogo: { icon: "🦘", name: "MEGA POGO", duration: 18 },
    bulldozer: { icon: "🚜", name: "BULLDOZER", duration: 18 },
  };
  let activeRide = null;
  let rideTimer = 0;
  let rideMaxDuration = 18;
  let rideRamCooldown = 0;

  function equipRide(kind) {
    const info = RIDE_INFO[kind];
    if (!info) return;
    activeRide = kind;
    rideMaxDuration = info.duration;
    rideTimer = info.duration;
    player.climbing = false;
    player.climbBuilding = null;
    for (const k in zilla.rideMounts) {
      zilla.rideMounts[k].visible = k === kind;
    }
    rideIconEl.textContent = info.icon;
    rideLabelEl.textContent = T(info.name);
    hud.setMeter(rideFillEl, 1);
    ridePill.hidden = false;
    audio.playRidePickup();
    spawnShockwave(player.x, player.y + 0.3, player.z, 6.5, 0xf97316);
    spawnImpact(player.x, player.y + 2.2, player.z, 4.6);
    spawnComicPopup(player.x, player.y + 5.4, player.z, `${info.icon} ${T(info.name)}!`, "big");
  }

  function clearRide() {
    activeRide = null;
    rideTimer = 0;
    ridePill.hidden = true;
    for (const k in zilla.rideMounts) {
      zilla.rideMounts[k].visible = false;
    }
  }

  // --- Arcade Mini-Missions ---
  const opening = [
    { type: "buildings", icon: "🏢", key: "Smash a building", baseTarget: 1 },
    { type: "buildings", icon: "🏙️", key: "Flatten {0} Buildings", baseTarget: 2 },
    { type: "enemies", icon: "👾", key: "K.O. {0} Enemies", baseTarget: 2 },
  ];
  const evolution = document.getElementById("evolution");
  const powers = [0, 0, 0];
  const powerNames = ["jab", "tail", "super"];
  const powerLabels = evolution.querySelectorAll("span");
  let pendingPowers = 0;
  let rescueUsed = false, powerEcho = -1, jabContact = false, recentInput = false;
  const noteIntent = () => { recentInput = true; };
  window.addEventListener("keydown", noteIntent);
  window.addEventListener("pointerdown", noteIntent);
  let playerBuildings = 0, titanTail = false, titanTier = 0;
  let freshThrow = false, deliberateThrows = 0, openingMisses = 0;
  const titanLabels = ["tail","armor","spines","smash"];
  const titanRewards = ["Titan Tail", "Armored fists", "Radiant spines", "Mega smash"];
  function previewTitan(wave) {
    const prize = titanTier < 4 ? T(titanRewards[titanTier]) : "👑 +5000";
    spawnComicPopup(player.x, player.y+5, player.z, "👹 "+T("WAVE {0}",wave)+" → "+prize, "big");
  }
  const cityButton = document.getElementById("return-city");
  const route = { first: null, second: null, range: ROLL_SPEED * SUPER_DURATION };
  const destination = { x: 0, z: 0, range: route.range };

  function hideCityButton() {
    if (!cityButton.hidden) cityButton.hidden = true;
  }

  cityButton.addEventListener("click", () => {
    if (cityButton.hidden || player.dead || isPaused || activeSuper || missionTransitioning) return;
    const wall = world.cityDestination(player.x, player.z, currentMission.type, destination);
    if (!wall) { hideCityButton(); return; }
    clearActiveInputs();
    clearRide();
    player.climbing = player.stompQueued = false;
    player.climbBuilding = player.standingBuilding = null;
    player.whipTimer = player.punchTimer = 0;
    zilla.tailArc.visible = false;
    if (currentMission.type === "buildings" || currentMission.type === "smash" || currentMission.type === "landmarks") {
      world.wallApproach(wall, destination);
    }
    player.x = destination.x;
    player.z = destination.z;
    player.y = .2;
    player.grounded = true;
    player.vx = player.vy = player.vz = 0;
    player.facing = Math.atan2(wall.x-player.x, wall.z-player.z);
    camYaw = player.facing + Math.PI;
    world.updateStreaming(player.x, player.z, 0, 0);
    currentMission.travel = 0;
    currentMission.lastX = player.x;
    currentMission.lastZ = player.z;
    currentMission.returned = true;
    currentMission.idle = 0;
    currentMission.away = 0;
    if (!runMoved && moveStarted) {
      moveOriginX = player.x;
      moveOriginZ = player.z;
    }
    hideCityButton();
    nextScan = 0;
    stageEvent("return-used");
    spawnShockwave(player.x, .35, player.z, 7, 0x22d3ee);
    canvas.focus({preventScroll:true});
  });

  const touchLayout = matchMedia("(hover: none) and (pointer: coarse), (max-width: 720px), (orientation: portrait)");
  let retrySeconds = 0;
  let diveHints = 0, cameraHints = 0, cameraDelay = 0, missedJab = false;
  let runMoved = false, runPressed = false, runHit = false;
  let nextScan = 0, guideTarget = null, titanWon = false;
  const road = { x: 0, z: 0 };
  const stageNames = ["first-building", "two-buildings", "two-enemies", "cars", "three-buildings-mid",
    "six-enemies", "fuel", "bowled", "roll", "landmarks"];

  function stageName() {
    if (currentMission?.type === "smash") return missionIdx > 10 ? "smash-repeat" : "smash-" + missionIdx;
    return stageNames[missionIdx - 1] || "repeat";
  }

  function stageEvent(action) {
    if (!missionIdx) return;
    if (missionIdx > stageNames.length) {
      if (window.poki) window.poki.milestone("repeat-stage", currentMission.type, action);
      return;
    }
    if (window.poki) window.poki.milestone("stage", stageName(), action);
  }

  function wavePreview() {
    const wave = Math.max(1, enemies.wave);
    const left = 10 - wave % 10;
    waveLabelEl.textContent = powers[0] + powers[1] + powers[2] > 0
      ? wave + " 👹 " + (enemies.titans.active ? "!" : "−" + left)
      : T("WAVE {0}", wave) + " / " + (wave + left);
  }

  function trafficTarget() {
    let target = null, best = Infinity;
    for (const car of world.cars) {
      if (!car.alive) continue;
      const distance = Math.hypot(car.x - player.x, car.z - player.z);
      if (distance > best + 10) continue;
      let clustered = false;
      for (const other of world.cars) {
        if (other !== car && other.alive && Math.abs(other.x - car.x) < 10 && Math.abs(other.z - car.z) < 10) {
          clustered = true;
          break;
        }
      }
      const cost = distance - (clustered ? 10 : 0);
      if (cost < best) { best = cost; target = car; }
    }
    if (target) return target;
    return world.nearestCityRoad(player.x, player.z, road) ? road : null;
  }

  function nearestWall(finish = false, landmark = false) {
    let best = Infinity, target = null;
    for (const b of world.activeBuildings) {
      if (b.flattened || !b.layers.length || (landmark && (!b.theme || b.theme === "tower"))) continue;
      const distance = Math.hypot(Math.max(0, Math.abs(b.x - player.x) - b.w / 2),
        Math.max(0, Math.abs(b.z - player.z) - b.d / 2));
      const preferTower = (skyline || (rampage && currentMission.idle>=5)) && runHit && finish && !landmark;
      if (b.theme==="liner" && distance<15 && finish) return b;
      const cost = preferTower ? distance - (b.layers.length >= 6 && distance <= 24 ? 9 : 0)
        : distance + (finish ? Math.min(14, b.layers.length * 2) : 0);
      if (cost < best) { best = cost; target = b; }
    }
    return target;
  }

  // One non-interactive instruction. Skills persist across retries.
  const coach = document.getElementById("coach");
  const moveKey = "WASD / ←↑↓→", jumpKey = T("SPACE"), punchKey = T("CLICK") + " / J";
  const lessons = {
    move: [moveKey, "Move", "Drag to move"],
    toss: [punchKey, "Throw enemy"],
    attack: [punchKey, "Hold to smash"],
    retryAttack: [punchKey, "Hold to smash"],
    approach: [moveKey, "Get closer"],
    climb: [moveKey, "Push into a wall"],
    jump: [jumpKey, "Jump"],
    roof: [jumpKey, "Jump / Roof Stomp"],
    dive: [jumpKey, "Jump again to slam"],
    air: [jumpKey + " + J", "Jump and punch"],
    hold: [punchKey, "Hold for a tail whip"],
    camera: ["Q / E", "Rotate Cam"],
    cars: [punchKey, "Hit cars"],
    fuel: [punchKey, "Smash the tank"],
    bowled: [punchKey, "Hit the object into a car"],
    roll: [moveKey, "Steer into buildings"],
    beam: [moveKey, "Aim the beam"],
    spin: ["💥", "TAIL SLAM!"],
  };
  const learned = Object.create(null), attempted = Object.create(null), shown = Object.create(null);
  const answered = Object.create(null);
  let lesson = "", lessonAge = 0, breakTime = 0, runTime = 0, heldTime = 0, orbit = 0;
  let scanTime = 0, nearWall = false, nearFlyer = false, guideKind = "";
  function hideLesson(delay = 0) {
    if (!lesson) return;
    coach.hidden = true;
    hud.coach("");
    lesson = "";
    breakTime = delay;
  }
  function skill(name, success = false) {
    const flags = success ? learned : attempted;
    if (flags[name] || promoRecording) return;
    flags[name] = true;
    if (window.poki) window.poki.skill(name, success);
  }
  function respond(name) {
    if (lesson === name) hideLesson(.75);
    if (shown[name] && !answered[name]) {
      answered[name] = true;
      if (window.poki) window.poki.milestone("tutorial", name, "responded");
    }
  }
  function showLesson(name) {
    if (lesson === name) return;
    const entry = lessons[name];
    if (name === "attack") {
      if (window.poki) window.poki.milestone("entry", "attack-hint", touchLayout.matches ? "touch" : "desktop");
    }
    lesson = name;
    lessonAge = 0;
    const touch = touchLayout.matches;
    const caption = T((touch && entry[2]) || entry[1]);
    const keys = touch ? "" : entry[0];
    hud.coach(name, keys, caption, touch);
    coach.textContent = keys + " " + caption;
    coach.hidden = false;
    if (!shown[name]) {
      shown[name] = true;
      if (window.poki) window.poki.milestone("tutorial", name, "shown");
    }
  }
  touchLayout.addEventListener("change", () => {
    const previous = lesson;
    hideLesson();
    if (previous && (previous !== "camera" || !touchLayout.matches)) showLesson(previous);
  });

  function teach(dt) {
    runTime += dt;
    if (enemies.carried) {
      if (enemies.lift === 1 && !enemies.throwQueued && !answered.toss) showLesson("toss");
      return;
    }
    if (!touchLayout.matches && !runHit && !activeSuper && !missionTransitioning) {
      if (openingMisses >= 2 && !currentMission.missReminder) {
        currentMission.missReminder = true;
        currentMission.attackReminder = true;
        const wall = nearestWall();
        const outOfReach = wall && Math.hypot(
          Math.max(0,Math.abs(wall.x-player.x)-wall.w/2),
          Math.max(0,Math.abs(wall.z-player.z)-wall.d/2)) > 4.5;
        showLesson(outOfReach ? "approach" : "attack");
        if (window.poki) window.poki.milestone("opening", "miss-cue", outOfReach ? "approach" : "attack");
      } else if (!currentMission.attackReminder && runTime >= 3 && !runPressed) {
        currentMission.attackReminder = true;
        showLesson("attack");
      }
    }
    breakTime -= dt;
    lessonAge += dt;
    scanTime -= dt;
    cameraDelay -= dt;
    if (scanTime <= 0 && ((!attempted.climb && !shown.climb) || (!learned.air && !shown.air))) {
      scanTime = .4;
      const wall = nearestWall();
      nearWall = !!wall && Math.abs(wall.x-player.x) < wall.w/2+5 && Math.abs(wall.z-player.z) < wall.d/2+5;
      nearFlyer = false;
      for (const e of enemies.pool) {
        if (e.active && e.spec.fly && e.y < 7 && Math.hypot(e.x-player.x, e.z-player.z) < 9) {
          nearFlyer = true;
          break;
        }
      }
    }
    // Switch an unanswered movement prompt to attack so idle players see both.
    if (lesson) {
      if (lesson === "move" && !runPressed && lessonAge > 2) {
        hideLesson();
        showLesson("attack");
        return;
      }
      if (lesson === "attack" && !runPressed && !moveStarted && lessonAge > 3) {
        hideLesson();
        showLesson("move");
        return;
      }
      if (lesson === "attack" && runPressed && lessonAge>1.5) { hideLesson(.25); return; }
      else if (lesson === "move" || lesson === "attack") return;
      if (lessonAge > (lesson === "jump" ? 5 : 3.2) || (lesson === "dive" && (player.grounded || player.stompQueued)) ||
          ((lesson === "roll" || lesson === "spin" || lesson === "beam") && activeSuper !== lesson) ||
          (lesson === "approach" && runHit)) hideLesson(1.5);
      else if (!activeSuper || lesson === activeSuper) return;
    }
    if (activeSuper) {
      if (lesson && lesson !== activeSuper) hideLesson();
      if (!shown[activeSuper]) showLesson(activeSuper);
      return;
    }
    if (breakTime > 0) return;
    if (!runPressed && runTime > .7 && (!attempted.attack || (moveStarted && !shown.attack))) showLesson("attack");
    else if (runPressed && !runHit && !shown.approach) showLesson("approach");
    else if (!moveStarted && !attempted.move) showLesson("move");
    else if (runTime > 3 && !learned.hold && !shown.hold && runHit && (touchLayout.matches || (currentMission.idle>=3 && smashGap>=2))) showLesson("hold");
    else if (!missionTransitioning && currentMission.idle > 2 && guideTarget && guideKind &&
             (guideKind === "cars" || guideKind === "fuel" || guideKind === "bowled") && guideTarget !== road && !shown[guideKind]) showLesson(guideKind);

    else if (nearFlyer && !learned.air && !shown.air && player.grounded) showLesson("air");
    else if (player.standingBuilding && player.grounded && !learned.roof && !shown.roof) showLesson("roof");
    else if (nearWall && !attempted.climb && !shown.climb && player.grounded) showLesson("climb");
    else if (runTime > 5 && !attempted.jump && !shown.jump && player.grounded) showLesson("jump");
    else if (runTime > 6 && !touchLayout.matches && !learned.camera && cameraHints < 2 &&
             cameraDelay <= 0 && guideTarget && currentMission.idle > 4 &&
             (guideTarget.x-player.x)*Math.sin(camYaw)+(guideTarget.z-player.z)*Math.cos(camYaw) > 3) {
      cameraHints++;
      cameraDelay = 15;
      showLesson("camera");
    }
  }

  // The convoy/cluster cooldown must never suppress a missing objective.
  // Use the existing pooled fallback even while credit for help is pending.
  function restoreMissionTarget(kind, target) {
    if (target && !target.destroyed && Math.hypot(target.x-player.x,target.z-player.z) <= 26) return target;
    const supply = world.supplyMissionProp(kind, player.x, player.z);
    if (!supply) return target && !target.destroyed ? target : null;
    if (!currentMission.supplied) {
      currentMission.supplied = true;
      stageEvent("supplied");
    }
    if (currentMission.assisted && supply !== target) stageEvent("restored-during-help");
    return supply;
  }

  function nearestObjective(kind) {
    let target = null, best = Infinity;
    for (const prop of world.activeProps) {
      if (prop.destroyed || !(kind === "fuel" ? prop.kind === "fuel" : prop.toy)) continue;
      const distance = Math.hypot(prop.x-player.x, prop.z-player.z);
      if (distance < best) { best = distance; target = prop; }
    }
    return target;
  }

  // During enemy objectives the usual guide has no target. Give active
  // players one nearby option without changing their heading or attacks.
  let firstCueTracked = false, cueTime = 0, smashGap = 0, flowScan = 0, flowTarget = null, flowShown = false;
  function flowChoice() {
    let best = null, range = 24;
    for (const e of enemies.pool) {
      if (!e.active || e.held || e.launchTime > 0 || Math.abs(e.y-player.y) > 7) continue;
      const distance = Math.hypot(e.x-player.x,e.z-player.z);
      if (distance < range) { range = distance; best = e; }
    }
    if (best) return best;
    const wall = nearestWall();
    if (!wall || wall === player.standingBuilding) return null;
    const dx = Math.max(0, Math.abs(wall.x-player.x)-wall.w/2);
    const dz = Math.max(0, Math.abs(wall.z-player.z)-wall.d/2);
    return Math.hypot(dx,dz) <= 24 ? wall : null;
  }

  function offerFlowTarget(dt, activeIntent) {
    smashGap += dt;
    if (rampage) {
      dozerDelay -= dt;
      if (enemies.carried) { hideCityButton(); hud.hideGuide(); return true; }
      if (dozerDelay <= 0 && smashGap >= 5 && firstInteracted && intentGrace > 2.5 && !activeSuper &&
          player.grounded && !player.climbing && !missionTransitioning && runTime >= 5) {
        dozerDelay = enemies.requestDozer(player, world) ? 25 : 1;
      }
    }
    if (!activeIntent || smashGap < 5 || currentMission.idle < 5 || activeSuper ||
        missionTransitioning || currentMission.type !== "enemies" || player.climbing ||
        !cityButton.hidden || !world.isCity(player.x,player.z)) {
      flowScan = 0;
      return false;
    }
    flowScan -= dt;
    if (flowScan <= 0 || flowTarget?.flattened || flowTarget?.active === false) {
      flowScan = .4;
      flowTarget = flowChoice();
      if (rampage && flowTarget && !flowTarget.layers && !flowTarget.isBoss && !flowTarget.isTitan && !currentMission.lured) {
        flowTarget.lureTime=3;
        currentMission.lured=true;
        stageEvent("enemy-approaching");
      }
    }
    if (!flowTarget) return false;
    const t = flowTarget;
    if (!flowShown) {
      flowShown = true;
      if (!firstCueTracked) {
        cueTime = smashGap;
        if (window.poki) window.poki.milestone("flow", "cue", t.layers ? "building" : "enemy");
      }
    }
    projVec.set(t.x, (t.y || 0) + 2, t.z).project(camera);
    hud.guide(Math.atan2(t.x-player.x, player.z-t.z) + camYaw, t.layers ? "🏢" : "👾", false, projVec);
    return true;
  }

  let intentGrace = 0;
  const growthTimes = [30, 60, 120, 180, 300];
  function evolve() {
    growthTier++;
    powers[growthTier % 2]++;
    updatePowerLabels();
    wavePreview();
    spawnShockwave(player.x, player.y + .25, player.z, 7, 0xfef08a);
    spawnComicPopup(player.x, player.y + 6, player.z, "★ " + growthTier + " ↑", "big");
    audio.playMissionClear();
    if (window.poki) window.poki.milestone("growth", "tier", String(growthTier));
  }

  function updateGuidance(dt) {
    if (document.hidden || (!document.hasFocus() && firstInteracted) || promoRecording) {
      hideCityButton();
      hideLesson();
      hud.hideGuide();
      return;
    }
    if (window.poki) {
      window.poki.observe(player.hp, stageName(), recentInput || heldTime > 0);
      window.poki.checkFollowup();
    }
    if (recentInput || heldTime > 0) intentGrace = 3;
    else intentGrace = Math.max(0, intentGrace - dt);
    const activeIntent = intentGrace > 0;
    recentInput = false;
    updateReel(dt);
    teach(dt);
    if (growth && firstInteracted && activeIntent && growthTier < growthTimes.length) {
      const remaining = growthTimes[growthTier] - growthTime;
      growthTime += Math.min(dt, .25);
      if (remaining > 5 && growthTimes[growthTier] - growthTime <= 5) {
        spawnComicPopup(player.x, player.y + 6, player.z, "→ ★ " + (growthTier + 1), "big");
      }
      if (growthTime >= growthTimes[growthTier]) evolve();
    }
    if (firstInteracted && !missionTransitioning) {
      currentMission.travel += Math.hypot(player.x-currentMission.lastX, player.z-currentMission.lastZ);
      currentMission.lastX = player.x;
      currentMission.lastZ = player.z;
    }
    if (missionTransitioning) {
      transitionSeconds -= dt;
      if (transitionSeconds <= 0) startNextMission();
    } else if (firstInteracted) {
      currentMission.idle += dt;
      if (!currentMission.stalled && currentMission.idle >= 10) {
        currentMission.stalled = true;
        stageEvent("stalled-10s");
      }
    }
    if (firstInteracted && !missionTransitioning) {
      if (!world.isCity(player.x, player.z)) {
        currentMission.away += dt;
        if (currentMission.away >= 10 && !currentMission.awayReported) {
          currentMission.awayReported = true;
          stageEvent("away-10s");
        }
      } else currentMission.away = 0;
    }
    const type = currentMission.type;
    if ((trial === "flow" || rampage) && offerFlowTarget(dt, activeIntent)) return;
    const preparingRoll = type === "roll" && !missionTransitioning && !activeSuper;
    if (preparingRoll) {
      if (nextScan <= dt || route.first?.flattened || route.second?.flattened) {
        world.planRoll(world.activeBuildings, player.x, player.z, route);
      }
      if (route.first && route.second) {
        currentMission.chargeDelay -= dt;
        if (currentMission.chargeDelay <= 0) addSuperCharge(100);
      } else currentMission.chargeDelay = 1;
    }
    const kind = missionTransitioning ? "" : type === "roll" ? "roll" : runPressed && !runHit ? "approach" :
      (type === "buildings" || type === "smash") && currentMission.idle >= (missionIdx === 1 ? 1 : .25) ? "buildings" :
      type === "cars" || type === "fuel" || type === "bowled" ? type :
      type === "landmarks" || currentMission.idle >= 10 ? type : "";
    if (kind !== guideKind) {
      currentMission.missingSeconds = 0;
      currentMission.missing = false;
      guideKind = kind;
      guideTarget = null;
      nextScan = 0;
    }
    if (!kind) { hideCityButton(); hud.hideGuide(); return; }
    if (activeSuper) hideCityButton();
    nextScan -= dt;
    if (nextScan <= 0 || guideTarget?.flattened || guideTarget?.destroyed || guideTarget?.alive === false) {
      nextScan = .4;
      guideTarget = kind === "cars" ? trafficTarget() : kind === "approach" ? nearestWall() :
        kind === "roll" ? (route.first && !route.first.flattened ? route.first :
          route.second && !route.second.flattened ? route.second : null) :
        kind === "buildings" ? nearestWall(true) : kind === "landmarks" ? nearestWall(true, true) :
        kind === "enemies" ? null : nearestObjective(kind);
      const stalled = rampage && activeIntent && currentMission.idle>=5 && !activeSuper && !missionTransitioning;
      if (currentMission.assisted && currentMission.idle-currentMission.helpTime>9) currentMission.assisted=false;
      // Keep a convoy on cooldown while it approaches. Replace a departed
      // convoy only after its travel window, using distant pooled cars.
      const replaceTraffic = kind === "cars" && currentMission.assisted &&
        currentMission.idle-currentMission.helpTime >= 4 &&
        (!guideTarget || guideTarget === road || Math.hypot(guideTarget.x-player.x,guideTarget.z-player.z) > 38);
      if (stalled && (!currentMission.assisted || replaceTraffic) && (kind==="fuel" || kind==="cars" || kind==="bowled")) {
        const target = guideTarget && guideTarget!==road ? guideTarget : null;
        const dx=target ? target.x-player.x : 0, dz=target ? target.z-player.z : 0;
        if (kind==="bowled" || !target || Math.hypot(dx,dz)>14 || dx*Math.sin(camYaw)+dz*Math.cos(camYaw)>3) {
          const help=kind==="bowled" ? world.supplyBowling(player.x,player.z) :
            world.sendTraffic(kind,player.x,player.z,camYaw);
          if(help){
            guideTarget=help;
            currentMission.assisted=true;
            currentMission.helpTime=currentMission.idle;
            if (replaceTraffic) stageEvent("convoy-replaced");
            stageEvent("help-arrived");
          }
        }
      }
      if (kind === "fuel" || kind === "bowled") {
        guideTarget = restoreMissionTarget(kind, guideTarget);
      }
      const buildingGoal = kind === "buildings" || kind === "approach" || kind === "roll" || kind === "landmarks";
      const localShip = guideTarget?.theme==="liner" &&
        Math.hypot(guideTarget.x-player.x,guideTarget.z-player.z)<32;
      // A usable objective at the waterfront takes priority over the city shortcut.
      const nearbyObjective = guideTarget && guideTarget !== road &&
        (kind === "fuel" || kind === "bowled" || kind === "cars") &&
        Math.hypot(guideTarget.x-player.x,guideTarget.z-player.z) <= 26;
      const outside = !localShip && !nearbyObjective && (currentMission.away > 0 || !nearestWall());
      const distant = guideTarget && guideTarget !== road &&
        Math.hypot(guideTarget.x-player.x,guideTarget.z-player.z) > 32;
      const unavailable = !guideTarget || guideTarget === road;
      if (kind === "enemies" && !outside) { hideCityButton(); hud.hideGuide(); return; }
      currentMission.missing = unavailable && kind !== "enemies";
      if (currentMission.missing && !currentMission.noTarget && kind !== "approach") {
        currentMission.noTarget = true;
        stageEvent("no-nearby-target");
      }
      let districtWall = null;
      if (unavailable || outside || distant || currentMission.idle >= 8) {
        districtWall = world.cityDestination(player.x, player.z, type, destination);
        if (districtWall && (unavailable || (outside && currentMission.idle >= 8))) {
          guideTarget = buildingGoal && kind !== "roll" ? districtWall : destination;
        }
      }
      const stranded = unavailable || outside || distant;
      const offerReturn = !localShip && !nearbyObjective && districtWall && currentMission.idle >= (stranded ? 3 : 8) &&
        (stranded || currentMission.travel >= 35) &&
        Math.hypot(player.x-destination.x, player.z-destination.z) > 10 &&
        !activeSuper;
      if (offerReturn && cityButton.hidden) {
        if (stranded) stageEvent("early-return-shown");
        cityButton.hidden = false;
        stageEvent("return-shown");
      } else if (!offerReturn) hideCityButton();
      if (kind === "cars" && !currentMission.guided) {
        currentMission.guided = true;
        stageEvent(guideTarget && guideTarget !== road && Math.hypot(guideTarget.x-player.x,guideTarget.z-player.z)<32
          ? "traffic-near" : "traffic-far");
      }
    }
    if (firstInteracted) {
      if (currentMission.missing) {
        currentMission.missingSeconds += dt;
        if (currentMission.missingSeconds >= 3 && !currentMission.waited) {
          currentMission.waited = true;
          stageEvent("missing-3s");
          if (window.poki) window.poki.routeGap(stageName());
        }
        if (currentMission.missingSeconds >= 10 && !currentMission.longWait) {
          currentMission.longWait = true;
          stageEvent("missing-10s");
        }
      } else {
        if (currentMission.missingSeconds >= 3) stageEvent("target-restored");
        currentMission.missingSeconds = 0;
      }
    }
    if (!guideTarget) {
      hud.hideGuide();
      return;
    }
    if (kind !== "approach" && !currentMission.markerShown) {
      currentMission.markerShown = true;
      stageEvent("marker-shown");
    }
    if (reel.active && kind !== "approach" && !currentMission.withPower) {
      currentMission.withPower = true;
      stageEvent("marker-with-reel");
    }
    // Pin the cue to the actual goal when the camera can see it.
    const pin = guideTarget !== road && guideTarget !== destination && (!guideTarget.layers || guideTarget.group.parent?.visible);
    if (pin) {
      const height = (skyline || guideTarget.theme==="liner") && guideTarget.layers ? Math.min(8, world.getBuildingTopY(guideTarget)) : (guideTarget.y || 0) + 2;
      projVec.set(guideTarget.x, height, guideTarget.z).project(camera);
    }
    const angle = Math.atan2(guideTarget.x - player.x, player.z - guideTarget.z) + camYaw;
    hud.guide(angle, guideTarget === road || guideTarget === destination ? "🏙️" : guideTarget.layers ? (guideTarget.theme==="liner" ? "🚢" : "🏢") + guideTarget.layers.length : kind === "cars" ? "🚗" : kind === "fuel" ? "⛽" : kind === "bowled" ? "🎳" : "👊", false, pin ? projVec : null);
  }

  let moveStarted = false;
  let moveOriginX = 0;
  let moveOriginZ = 0;

  function recordMove(source) {
    if (isPaused || player.dead) return;
    resumeAutomaticRun();
    if (lesson === "approach" || lesson === "beam" || lesson === "roll") respond(lesson);
    if (moveStarted) return;
    moveStarted = true;
    respond("move");
    skill("move");
    moveOriginX = player.x;
    moveOriginZ = player.z;
    if (window.poki) window.poki.movePressed(source);
  }

  const BASE_WHIP_RADIUS = 5.6;
  function whipRadius(level) {
    return BASE_WHIP_RADIUS + level * 0.8 + (titanTier>=4 ? 4 : titanTail ? 2 : 0);
  }

  function updatePowerLabels() {
    const tail = powers[1];
    const charge = powers[2];
    const effects = [
      T("+{0} damage", 1),
      T("+{0}% reach", Math.round(80 / whipRadius(tail))),
      T("+{0}% charge", Math.round(15 / (1 + 0.15 * charge))),
    ];
    for (let i = 0; i < 3; i++) powerLabels[i].dataset.effect = effects[i];
  }

  // One roll per reward. Rendering only reads this state, even after resize or pause.
  const reel = evolution.reel = { active: false, time: 0, winner: 0, stops: [.58, .92, 1.32] };
  function startReel() {
    pendingPowers--;
    reel.active = true;
    reel.time = 0;
    audio.playReelRoll();
    reel.level = 0;
    reel.winner = Math.floor(Math.random() * (powers[2] >= 5 ? 2 : 3));
    updatePowerLabels();
    evolution.hidden = isPaused || player.dead;
    if (window.poki) window.poki.milestone("reel", "spin", "started");
  }

  function earnPower() {
    if (player.dead) return;
    pendingPowers++;
    if (!reel.active) startReel();
  }

  function updateReel(dt) {
    if (!reel.active) return;
    const previous = reel.time;
    reel.time += dt;
    if (reel.time < reel.stops[2]) {
      if (previous < reel.stops[1] && reel.time >= reel.stops[1]) audio.playReelLock(true);
      else if (previous < reel.stops[0] && reel.time >= reel.stops[0]) audio.playReelLock(false);
    }
    if (previous < reel.stops[2] && reel.time >= reel.stops[2]) {
      const index = reel.winner;
      reel.level = ++powers[index];
      powerEcho = index;
      wavePreview();
      audio.playReelWin();
      const label = powerLabels[index].textContent + " ×" + powers[index];
      evolution.setAttribute("aria-label", label + " " + powerLabels[index].dataset.effect);
      if (window.poki) window.poki.reelAward(powerNames[index]);
    }
    if (reel.time >= 2.95) {
      if (pendingPowers) startReel();
      else {
        reel.active = false;
        evolution.hidden = true;
      }
    }
  }

  const MISSION_POOL = [
    { type: "cars", icon: "🚗", key: "Explode {0} Cars", baseTarget: 10, step: 4 },
    { type: "buildings", icon: "🏢", key: "Flatten {0} Buildings", baseTarget: 3, step: 1 },
    { type: "enemies", icon: "👾", key: "K.O. {0} Enemies", baseTarget: 6, step: 2 },
    { type: "fuel", icon: "⛽", key: "Detonate {0} Fuel Tanks", baseTarget: 4, step: 2 },
    { type: "bowled", icon: "💥", key: "Bowl Over {0} Targets", baseTarget: 2, step: 1 },
    { type: "roll", icon: "🌀", key: "Flatten {0} in One Roll", baseTarget: 2, step: 0 },
    { type: "landmarks", icon: "🍔", key: "Smash {0} Landmarks", baseTarget: 3, step: 1 },
  ];
  let missionIdx = 0;
  let currentMission = null;
  let missionTransitioning = false;
  let transitionSeconds = 0;

  function startNextMission() {
    world.clearMissionProps();
    hideCityButton();
    route.first = route.second = null;
    world.routeChunk = null;
    missionTransitioning = false;
    const index = Math.max(0, missionIdx - opening.length);
    const round = Math.floor(index / MISSION_POOL.length);
    const template = openGoals && missionIdx >= 2
      ? {type:"smash", icon:"💥", key:"Smash anything", baseTarget:Math.min(60, 20 + (missionIdx-2)*5)}
      : opening[missionIdx] || MISSION_POOL[index % MISSION_POOL.length];
    missionIdx++;
    currentMission = {
      idle: 0, chargeDelay: 1.5, travel: 0, away: 0, missingSeconds: 0,
      lastX: player.x, lastZ: player.z,
      type: template.type,
      icon: template.icon,
      key: template.key,
      target: template.type === "cars" ? round === 0 ? 3 : Math.min(10, 5 + 2 * round) :
        template.baseTarget + Math.min(2, round) * (template.step || 0),
      count: 0,
    };
    stageEvent("started");
    if (missionIdx === 2) stageEvent("goal-two");
    if (!openGoals && (missionIdx === 4 || missionIdx === 5 || missionIdx === 10)) stageEvent("goal-three");
    if (template.type === "roll") stageEvent("goal-two");
    nextScan = 0;
    guideTarget = null;
    missionPill.style.background = "";
    updateMissionHUD();
  }

  function updateMissionHUD() {
    if (!currentMission) return;
    missionIconEl.textContent = currentMission.icon;
    missionTextEl.textContent = !runHit && missionIdx === 1
      ? T("Hold to smash") + (touchLayout.matches ? " 👊" : " · " + T("CLICK") + " / J")
      : T(currentMission.key, currentMission.target);
    const bonus = currentMission.type === "landmarks" ? " ★♥" :
      missionIdx % 3 === 0 ? " ★" : missionIdx === 2 ? " ⚡" :
      currentMission.count + 1 === currentMission.target && missionIdx > 1 ? " +1500" : "";
    const reward = !bonus && missionIdx > 2 && missionIdx % 3 === 2 ? " →★" : bonus;
    missionProgEl.textContent = `${currentMission.count}/${currentMission.target}${reward}`;
  }

  function progressMission(type, amount = 1) {
    if (openGoals && missionTransitioning && missionIdx >= 2 && type === "smash") startNextMission();
    // A separate flatten during the first clear banner belongs to the next building goal.
    if (missionTransitioning && missionIdx === 1 && type === "buildings" && amount > 0) {
      startNextMission();
    }
    if (!currentMission || missionTransitioning || currentMission.type !== type) return;
    if (!currentMission.count) stageEvent("first-progress");
    if (currentMission.assisted) {
      stageEvent("progress-after-help");
      currentMission.assisted=false;
    }
    if (currentMission.idle >= 10) {
      stageEvent("resumed");
      nextScan = 0;
    }
    respond(type);
    if (currentMission.returned) {
      stageEvent("progress-after-return");
      currentMission.returned = false;
    }
    if (currentMission.waited && !currentMission.gapProgress) {
      stageEvent("progress-after-gap");
      currentMission.gapProgress = true;
    }
    if (currentMission.markerShown && !currentMission.guideProgress) {
      stageEvent("progress-after-guide");
      currentMission.guideProgress = true;
    }
    if (currentMission.missingSeconds >= 3) stageEvent("target-restored");
    currentMission.travel = 0;
    currentMission.missingSeconds = 0;
    currentMission.idle = 0;
    hideCityButton();
    nextScan = 0;
    currentMission.count = Math.min(currentMission.target, currentMission.count + amount);
    updateMissionHUD();
    pulsePill(missionPill, 150);

    if (currentMission.count >= currentMission.target) {
      missionTransitioning = true;
      stageEvent("completed");
      if (type === "roll") stageEvent(currentMission.rollAttempts === 1 ? "roll-first-clear" : "roll-later-clear");
      if (window.poki) window.poki.cleared(stageName());
      audio.playMissionClear();
      addScore(1500, false);
      if (window.poki) window.poki.milestone("progress", "mission", "cleared");
      if (window.poki) window.poki.milestone("mission", type, "cleared");
      addSuperCharge(missionIdx === 2 ? 100 : 35);
      if (missionIdx % 3 === 0) earnPower();
      // A district ends with landmarks. Reward survival even between reel milestones.
      if (type === "landmarks" || (type === "smash" && missionIdx >= 10 && (missionIdx-10)%7 === 0)) {
        if (missionIdx % 3 !== 0) earnPower();
        healPlayer(20);
        if (window.poki) window.poki.milestone("district", missionIdx === 10 ? "first" : "repeat", "cleared");
      }
      missionIconEl.textContent = "✅";
      const next = opening[missionIdx] || MISSION_POOL[(missionIdx-opening.length)%MISSION_POOL.length];
      missionTextEl.textContent = T("MISSION CLEAR!");
      missionProgEl.textContent = "→ " + (openGoals && missionIdx >= 2 ? "💥" : next.icon);
      missionPill.style.background = "#bbf7d0";
      transitionSeconds = missionIdx < opening.length ? .6 : .95;
    }
  }

  // --- Explosive Fuel Chain Reaction ---
  function detonateFuelChain(fx, fy, fz, depth = 0) {
    if (depth > 3) return;
    skill("fuel", depth > 0);
    audio.playFuelBoom();
    camShake = Math.max(camShake, 1.05);
    spawnShockwave(fx, 0.35, fz, 12.5, 0xf97316);
    spawnImpact(fx, fy + 1.0, fz, 6.5);
    spawnDustPuffs(fx, fy + 0.5, fz, 10, 2.5, 2.6, 0xfed7aa);
    spawnDebrisBurst(fx, fy + 0.6, fz, 24, [0xef4444, 0xf97316, 0xfacc15, 0x1e293b], 2.4, 18, [0.45, 1.1]);

    // Blast nearby building ground layers!
    for (let i = 0; i < world.activeBuildings.length; i++) {
      const b = world.activeBuildings[i];
      if (b.flattened || b.layers.length === 0) continue;
      if (Math.hypot(b.x - fx, b.z - fz) < Math.max(b.w, b.d) * 0.5 + 8.5) {
        const res = world.destroyBuildingLayer(b, 0);
        if (res) onLayerDestroyed(res, false);
      }
    }
    // Blast nearby cars!
    for (let i = 0; i < world.cars.length; i++) {
      const car = world.cars[i];
      if (!car.alive) continue;
      if (Math.hypot(car.x - fx, car.z - fz) < 12.5) smashCarWithJuice(car);
    }
    // Blast nearby enemies!
    const hits = enemies.hitEnemiesInSphere(fx, fy + 1.5, fz, 12.0, 4);
    for (let i = 0; i < hits.length; i++) handleEnemyHitResult(hits[i], false);
    // Chain-detonate nearby fuel tanks!
    for (let i = 0; i < world.activeProps.length; i++) {
      const prop = world.activeProps[i];
      if (prop.destroyed || prop.kind !== "fuel") continue;
      if (Math.hypot(prop.x - fx, prop.z - fz) < 12.0) {
        world.destroyProp(prop);
        creditSmash(2);
        progressMission("fuel", 1);
        detonateFuelChain(prop.x, prop.y, prop.z, depth + 1);
      }
    }
  }

  function updateBuildingsHUD(count) {
    buildingsEl.textContent = String(count);
    pulsePill(buildingsPill, 150);
  }

  function recordPlayerBuilding() {
    const count = ++playerBuildings;
    updateBuildingsHUD(count);
    if (window.poki) {
      if (count === 1) window.poki.flattened = true;
      if (count === 1) window.poki.milestone("player", "first-building", "flattened");
      if (count === 1) window.poki.milestone("destruction", "first-building", "flattened");
      if (count === 5) window.poki.milestone("destruction", "5-buildings", "flattened");
      if (count === 20) window.poki.milestone("destruction", "20-buildings", "flattened");
    }
  }

  // --- City World & Enemy Waves ---
  const world = new window.CityWorld(scene, {
    onLayerLand(bx, by, bz, bw, bd) {
      audio.playStackLand();
      spawnShockwave(bx, by, bz, Math.max(bw, bd) * 0.72, 0xffffff);
      spawnDebrisBurst(bx, by + 0.3, bz, 8, [0xcbd5e1, 0x94a3b8, 0xf8fafc], bw * 0.45, 8, [0.35, 0.7]);
      camShake = Math.max(camShake, 0.45);
    },
  });

  function updateHpHUD() {
    const pct = Math.max(0, player.hp / player.maxHp);
    hpValueEl.textContent = String(Math.max(0, Math.ceil(player.hp)));
    hud.setMeter(hpFillEl, pct);
    hpFillEl.style.backgroundColor = pct > 0.5 ? "#22c55e" : pct > 0.25 ? "#facc15" : "#ef4444";
    pulsePill(hpPill, 140);
  }

  function healPlayer(amount) {
    if (player.dead || player.hp >= player.maxHp) return;
    player.hp = Math.min(player.maxHp, player.hp + amount);
    updateHpHUD();
    spawnComicPopup(player.x, player.y + 5.2, player.z, T("+{0} HP ❤️", amount), "heal");
  }

  const recoilDuration = .36;
  function beginRecoil(hx, hz) {
    const dx = player.x - hx, dz = player.z - hz;
    const dist = Math.hypot(dx,dz);
    player.recoilX = dist > .05 ? dx/dist : -Math.sin(player.facing);
    player.recoilZ = dist > .05 ? dz/dist : -Math.cos(player.facing);
    if (freeSteering) {
      player.flinch = recoilDuration;
      return;
    }
    player.recoil = recoilDuration;
    player.climbing = player.grounded = player.stompQueued = false;
    player.standingBuilding = player.climbBuilding = null;
    player.punchTimer = player.whipTimer = 0;
    player.vy = 8;
    player.airbornePeakY = player.y;
  }

  function advanceRecoil(dt) {
    const before = player.recoil / recoilDuration;
    player.recoil = Math.max(0, player.recoil - dt);
    const after = player.recoil / recoilDuration;
    // Integrate the deceleration exactly and sample the path even on slow frames.
    const distance = 7 * (before*before - after*after);
    const steps = Math.max(1,Math.ceil(distance/.7));
    player.vx = player.vz = 0;
    for (let n=0;n<steps;n++) {
      player.x += player.recoilX * distance/steps;
      player.z += player.recoilZ * distance/steps;
      for (let i=0;i<world.activeBuildings.length;i++) {
        const b = world.activeBuildings[i];
        if (b.flattened || !b.layers.length || Math.abs(player.x-b.x) >= b.w/2+player.radius ||
            Math.abs(player.z-b.z) >= b.d/2+player.radius || player.y >= world.getBuildingTopY(b)-.5) continue;
        // Persist every floor but emit one crash. Passive damage earns no attack credit.
        let result;
        for (let j=b.layers.length-1;j>=0;j--) result = world.destroyBuildingLayer(b,j);
        if (result) {
          enemies.callbacks.onEnemyDestroyLayer(result);
          audio.playHit();
          spawnImpact(player.x,player.y+2,player.z,4.2);
        }
      }
      for (let i=0;i<world.activeProps.length;i++) {
        const prop = world.activeProps[i];
        if (prop.destroyed || player.y > (prop.kind === "bridge" ? 9 : 2.2) ||
            Math.hypot(prop.x-player.x,prop.z-player.z) >= prop.radius+player.radius) continue;
        if (world.destroyProp(prop)) {
          enemies.callbacks.onEnemySmashProp(prop);
          audio.playHit();
          spawnImpact(prop.x,player.y+1,prop.z,3);
        }
      }
    }
  }

  function hurtPlayer(damage, hx, hy, hz) {
    if (player.invulnTimer > 0 || player.dead || activeSuper === "spin" || promoRecording) return;
    if (window.poki) window.poki.milestone("combat", "damage", "received");
    const pressure = enemies.wave >= 10 ? 1.2 : enemies.wave >= 5 ? 1.1 : 1;
    player.hp = Math.max(0, player.hp - Math.round(damage * pressure));
    if (!rescueUsed && enemies.wave < 10 && player.hp > 0 && player.hp <= 30) {
      rescueUsed = true;
      const heart = spawnHeartPickup(player.x, player.y + 5.8, player.z);
      heart.vx = heart.vz = 0;
      heart.vy = 1;
      heart.rescue = true;
      if (window.poki) window.poki.milestone("recovery", "heart", "offered");
    }
    player.invulnTimer = 1.55;
    if (player.hp > 0) {
      beginRecoil(hx, hz);
      if (window.poki) window.poki.milestone("combat", "reaction", freeSteering ? "flinch" : "knockback");
    }
    player.squashY = 0.75;
    player.squashXZ = 1.25;
    camShake = Math.max(camShake, 0.9);
    audio.playZillaHurt();
    hud.flash("hit-hurt", 180);
    spawnImpact(player.x, player.y + 2.3, player.z, 5.2);
    updateHpHUD();
    spawnDebrisBurst(hx, hy, hz, 10, [0xef4444, 0xfef08a, 0x22c55e], 0.9, 10, [0.3, 0.65]);

    if (player.hp <= 0) {
      superTimer = 0;
      activeSuper = null;
      superCharge = 0;
      updateSuperHUD();
      player.whipTimer = 0;
      zilla.tailArc.visible = false;
      zilla.root.rotation.x = 0;
      zilla.beamGroup.visible = false;
      player.dead = true;
      if (enemies.carried) {
        enemies.carried.active = enemies.carried.group.visible = false;
        enemies.carried.held = false;
        enemies.carried = null;
      }
      hideCityButton();
      hideLesson();
      hud.hideGuide();
      if (window.poki) window.poki.runEnded();
      evolution.hidden = true;
      if (window.poki) window.poki.milestone("survival", "first-death", "reached");
      audio.stopReel();
      clearRide();
      clearActiveInputs();
      zilla.slashMesh.visible = false;
      zilla.root.visible = true;
      zilla.tail1.scale.z = zilla.updateAppearance(powers,0,titanTier);
      player.koTimer = knockoutDuration;
      koSide = Math.sin(player.facing)* (hz-player.z) - Math.cos(player.facing)*(hx-player.x) > 0 ? -1 : 1;
      koStartY = player.y;
      const bridge = world.getBridgeSample(player.x, player.z);
      koFloor = player.grounded ? player.y : bridge ? bridge.y :
        world.isInWater(player.x, player.z) ? -.85 : 0.2;
      if (!player.grounded) {
        for (const b of world.activeBuildings) {
          if (b.flattened || Math.abs(player.x-b.x)>b.w/2 || Math.abs(player.z-b.z)>b.d/2) continue;
          const top = world.getBuildingTopY(b);
          if (top <= player.y) koFloor = Math.max(koFloor,top);
        }
      }
      player.climbing = false;
      player.climbBuilding = null;
      combo = 0;
      comboPill.hidden = true;
      if (window.poki) window.poki.setPaused(true, "death");
    }
  }

  const knockoutDuration = 1.14;
  const gentleKO = matchMedia("(prefers-reduced-motion: reduce)");
  let koSide = 1, koStartY = 0, koFloor = 0;

  function updateKnockout(dt) {
    const before = knockoutDuration - player.koTimer;
    player.koTimer = Math.max(0, player.koTimer-dt);
    const t = knockoutDuration-player.koTimer;
    const landing = .62;
    const flight = Math.min(1,t/landing);
    const after = Math.max(0,t-landing);
    const gentle = gentleKO.matches;
    const arc = gentle ? 0 : 4*flight*(1-flight);
    const bounce = gentle ? 0 : Math.abs(Math.sin(after*15))*Math.exp(-8*after);
    const roll = flight*flight*(3-2*flight);
    const turn = koSide*(1.49*roll-.26*bounce);
    const lean = Math.sin(turn);
    const dx = Math.cos(player.facing), dz = -Math.sin(player.facing);
    // Offset the feet around the center of mass, keeping the shoulder above ground.
    player.y = koStartY+(koFloor-koStartY)*flight*flight;
    zilla.root.position.set(player.x+dx*lean*1.35,player.y+1.34*Math.abs(lean)+arc*1.85+bounce,player.z+dz*lean*1.35);
    zilla.root.rotation.set(-.27*arc,player.facing+koSide*.34*arc,turn,"YXZ");
    const squash = gentle ? 0 : after>0 ? .25*Math.exp(-after*16) : .2*Math.max(0,1-t*11);
    zilla.bodyPivot.scale.set(1-squash,1+squash,1+squash*.4);
    zilla.bodyPivot.position.y = 0;
    zilla.torsoGroup.position.y = 2.55;
    zilla.torsoGroup.rotation.set(-.24*arc,0,0);
    zilla.headPivot.rotation.set(-.35*arc+.2*roll,koSide*.3*roll,0);
    zilla.jawPivot.rotation.x = .14+.57*arc+.22*bounce;
    zilla.leftArm.rotation.set(-.44-1.7*arc,0,-.7*arc);
    zilla.rightArm.rotation.set(-.33-1.25*arc,0,.86*arc);
    zilla.leftLeg.rotation.x = .97*arc+.35*roll;
    zilla.rightLeg.rotation.x = -.82*arc-.14*roll;
    zilla.tail1.rotation.y = koSide*(.5*arc-.13*roll);
    zilla.tail2.rotation.y = koSide*(.4*arc+.3*bounce);
    zilla.tail3.rotation.y = koSide*(.35*arc+.55*bounce);
    if (before < landing && t >= landing) {
      const x = player.x-dx*koSide, z = player.z-dz*koSide;
      if (!gentle) {
        spawnShockwave(x,koFloor+.18,z,7,0xffde77);
        spawnDustPuffs(x,koFloor+.38,z,IS_MOBILE ? 6 : 10,2.6,2.1);
        spawnImpact(x,koFloor+1.65,z,5.1);
        camShake = Math.max(camShake,.84);
      }
      audio.playStackLand();
      spawnComicPopup(x,koFloor+4,z,T("K.O.!"),"big");
    }
    if (!player.koTimer) showGameOverScreen();
  }

  // Reuse the already localized grid. Pausing never saves a high score.
  const statsGrid = gameoverOverlay.querySelector(".gameover-stats");
  pauseOverlay.querySelector(".pause-actions").before(statsGrid.cloneNode(true));
  function showRunCard(overlay) {
    const values = {
      score: score.toLocaleString(),
      best: bestScore.toLocaleString(),
      buildings: playerBuildings,
      wave: Math.max(1, enemies.wave),
    };
    for (const field of overlay.querySelectorAll("[data-stat]")) {
      field.textContent = values[field.dataset.stat];
    }
    overlay.hidden = false;
  }

  const autoRetry = document.getElementById("auto-retry");
  const retryCount = document.getElementById("retry-count");
  const retryDelay = 3;
  let autoEnabled = trial !== "manual", waitingForControl = false;
  autoRetry.setAttribute("aria-pressed", String(autoEnabled));

  function updateCountdown(dt) {
    retrySeconds += dt;
    if (autoEnabled && retrySeconds >= retryDelay) {
      retryGame(false, true);
      return;
    }
    const label = autoEnabled ? "(" + Math.ceil(retryDelay - retrySeconds) + ")" : "";
    if (retryCount.textContent !== label) retryCount.textContent = label;
  }

  autoRetry.addEventListener("click", () => {
    if (gameoverOverlay.hidden) return;
    autoEnabled = !autoEnabled;
    autoRetry.setAttribute("aria-pressed", String(autoEnabled));
    retrySeconds = 0;
    updateCountdown(0);
    if (window.poki) window.poki.milestone("survival", "auto-retry", autoEnabled ? "enabled" : "disabled");
  });

  function showGameOverScreen() {
    if (score > bestScore) {
      bestScore = score;
      try {
        localStorage.setItem("ohmyzilla_best", String(bestScore));
      } catch {
        // Ignore storage errors in restricted environments
      }
    }
    retrySeconds = 0;
    autoRetry.textContent = T("Auto retry");
    updateCountdown(0);
    retryBtn.dataset.tip = T(!runPressed ? "Hold to smash" : !runHit ? "Get closer" : !runMoved ? "Move & Climb" : "Dodge rockets");
    if (runHit && runMoved) retryBtn.dataset.tip = "🎯 " + T("WAVE {0}", Math.max(2, enemies.wave + 1));
    showRunCard(gameoverOverlay);
    retryBtn.focus({ preventScroll: true });
  }

  let isPaused = false;

  function pauseGame() {
    if (isPaused || player.dead) return;
    isPaused = true;
    hideCityButton();
    hideLesson();
    hud.hideGuide();
    evolution.hidden = true;
    showRunCard(pauseOverlay);
    clearActiveInputs();
    audio.setPaused(true);
    if (window.poki) window.poki.setPaused(true);
  }

  function resumeGame() {
    if (!isPaused) return;
    isPaused = false;
    pauseOverlay.hidden = true;
    evolution.hidden = !reel.active;
    lastTime = performance.now();
    audio.setPaused(false);
    if (window.poki) window.poki.setPaused(waitingForControl);
  }

  function retryGame(force = false, automatic = false) {
    if (!force && (!player.dead || gameoverOverlay.hidden)) return;
    waitingForControl = automatic;
    if (window.poki) window.poki.milestone("survival", force ? "restart" : automatic ? "auto-retry" : "retry", "used");
    if (window.poki) {
      if (force) window.poki.runEnded();
      else if (!automatic) window.poki.retry(retrySeconds);
    }
    titanTail = false;
    titanTier = openingMisses = 0;
    freshThrow = false;
    rescueUsed = false;
    powerEcho = -1;
    world.clearMissionProps();
    runPressed = runHit = runMoved = titanWon = false;
    missedJab = false;
    cameraDelay = 0;
    runTime = heldTime = breakTime = nextScan = 0;
    hideLesson();
    guideTarget = null;
    hud.hideGuide();
    moveStarted = false;
    transitionSeconds = 0;
    missionIdx = 0;
    playerBuildings = 0;
    pendingPowers = 0;
    reel.active = false;
    audio.stopReel();
    powers.fill(0);
    zilla.updateAppearance(powers,0,titanTier);
    evolution.hidden = true;
    startNextMission();
    gameoverOverlay.hidden = true;
    canvas.focus({ preventScroll: true });
    pauseOverlay.hidden = true;
    isPaused = false;
    clearActiveInputs();
    player.dead = false;
    player.koTimer = 0;
    player.squashY = player.squashXZ = 1;
    zilla.leftLeg.rotation.x = zilla.rightLeg.rotation.x = 0;
    player.hp = player.maxHp;
    player.recoil = player.flinch = 0;
    growthTier = growthTime = intentGrace = 0;
    if (flowShown) firstCueTracked = true;
    smashGap = flowScan = 0;
    flowTarget = null;
    flowShown = false;
    zilla.root.scale.setScalar(1);
    player.invulnTimer = 1.4;
    player.punchTimer = 0;
    player.punchCooldown = 0;
    player.punchSide = 1;
    player.jabs = 0;
    player.whipTimer = 0;
    zilla.tailArc.visible = false;
    player.stompQueued = false;
    player.climbing = false;
    player.climbBuilding = null;
    player.grounded = true;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    hitstopTimer = 0;
    hud.clearImpacts();
    camShake = 0;
    // Preserve destruction, but give the next run a reachable first objective.
    const wall = nearestWall() || world.cityDestination(player.x,player.z,"buildings",destination);
    const cs = window.OHMYZILLA_CONST.CHUNK_SIZE;
    player.x = Math.round(player.x / cs) * cs;
    player.z = Math.round(player.z / cs) * cs;
    if (wall && world.wallApproach(wall, destination)) {
      player.x = destination.x;
      player.z = destination.z;
      player.facing = Math.atan2(wall.x-player.x,wall.z-player.z);
      camYaw = player.facing + Math.PI - .65;
      world.updateStreaming(player.x, player.z, 0, 0);
    } else if (world.nearestCityRoad(player.x, player.z, road)) {
      player.x = road.x;
      player.z = road.z;
    }
    player.standingBuilding = null;
    player.y = 0.2;
    zilla.root.rotation.z = 0;
    zilla.root.rotation.x = 0;
    zilla.root.visible = true;

    score = 0;
    combo = 0;
    comboTimer = 0;
    scoreEl.textContent = "0";
    buildingsEl.textContent = "0";
    comboPill.hidden = true;
    comboPill.classList.remove("fever");

    dozerDelay = throwPose = 0;
    enemies.resetAll();
    for (const toy of districtToyPool) {
      toy.life = 0;
      if (toy.mesh) toy.mesh.visible = false;
    }
    clearRide();
    superCharge = 0;
    superTimer = 0;
    activeSuper = null;
    zilla.beamGroup.visible = false;
    updateSuperHUD();
    bossBarEl.hidden = true;
    lastBossPct = -1;
    waveLabelEl.textContent = T("WAVE {0}", 1) + " / 10";
    hud.setMeter(threatFillEl, 0);
    for (let i = 0; i < heartPool.length; i++) {
      heartPool[i].active = false;
      heartPool[i].group.visible = false;
    }
    for (let i = 0; i < rideDropPool.length; i++) {
      rideDropPool[i].active = false;
      rideDropPool[i].group.visible = false;
    }
    updateHpHUD();
    lastTime = performance.now();
    spawnShockwave(player.x, player.y, player.z, 8, 0x4ade80);
    audio.setPaused(false);
    if (window.poki) window.poki.setPaused(waitingForControl);
  }

  function resumeAutomaticRun() {
    if (!waitingForControl || player.dead || isPaused) return;
    waitingForControl = false;
    respond("retryAttack");
    if (window.poki) {
      window.poki.setPaused(false);
      window.poki.autoResumed();
    }
  }

  retryBtn.addEventListener("click", () => {
    registerFirstInput();
    retryGame();
  });

  if (pauseBtn) {
    pauseBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
    pauseBtn.addEventListener("click", () => {
      registerFirstInput();
      if (isPaused) resumeGame();
      else pauseGame();
    });
  }

  if (resumeBtn) {
    resumeBtn.addEventListener("click", () => {
      registerFirstInput();
      resumeGame();
    });
  }

  if (restartBtn) {
    restartBtn.addEventListener("click", () => {
      registerFirstInput();
      retryGame(true);
    });
  }

  function handleEnemyHitResult(r, isStomp = false) {
    audio.playHit();
    if (r.killed) {
      if (window.poki) window.poki.milestone("combat", r.isTitan ? "titan" : r.isBoss ? "miniboss" : "enemy", "defeated");
      if (r.isTitan) {
        titanWon = true;
        if (!player.dead) {
          if (titanTier < 4) {
            titanTier++;
            titanTail = true;
            spawnComicPopup(player.x, player.y + 8, player.z, T(titanRewards[titanTier-1]), "big");
            if (window.poki) {
              window.poki.milestone("titan",titanLabels[titanTier-1],"unlocked");
              window.poki.cleared("titan-"+titanLabels[titanTier-1]);
            }
          }
          healPlayer(40);
          addScore(5000, false);
          spawnComicPopup(player.x, player.y + 5, player.z, "👑 +5000", "big");
        }
        if (window.poki) window.poki.titanTime("victory");
        wavePreview();
      }
      if (r.dozer && !player.dead) {
        if (window.poki) window.poki.milestone("dozer", "outcome", "destroyed");
        spawnHeartPickup(r.x, r.y+1, r.z, true);
        addScore(1000,false);
        detonateFuelChain(r.x,r.y,r.z);
      }
      if (r.isBoss && !player.dead) earnPower();
      audio.playCarSmash();
      hitstopTimer = r.isBoss ? 0.08 : 0.04;
      camShake = Math.max(camShake, r.isBoss ? 1.4 : 0.75);
      addScore(r.isBoss ? 2500 : 250, true);
      addSuperCharge(r.isBoss ? 50 : 15);
      creditSmash(r.isBoss ? 8 : 3);
      progressMission("enemies", 1);
      healPlayer(enemies.wave >= 5 ? (enabled("pressure") ? 2 : 4) : 8);
      spawnDebrisBurst(r.x, r.y, r.z, r.isBoss ? 36 : 20, [r.tint, 0xf97316, 0xfef08a, 0x1f2937], r.isBoss ? 2.8 : 1.4, 18, [0.45, 1.1]);
      spawnShockwave(r.x, r.y, r.z, r.isBoss ? 12 : 5.5, 0xfb923c);
      spawnImpact(r.x, r.y + 0.5, r.z, r.isBoss ? 8.0 : 5.2);
      spawnDustPuffs(r.x, r.y, r.z, r.isBoss ? 12 : 7, 1.4, 1.8, 0xfef3c7);
      if (r.isBoss) spawnComicPopup(r.x, r.y + 5, r.z, T("BOSS K.O.!"), "big");
      if (r.isBoss) {
        spawnHeartPickup(r.x, r.y + 1.5, r.z, true);
      }
    } else {
      spawnImpact(r.x,r.y+1,r.z,3.5);
      camShake = Math.max(camShake, 0.35);
      spawnDebrisBurst(r.x, r.y, r.z, 8, [r.tint, 0xfef08a], 0.8, 10, [0.3, 0.6]);

    }
  }

  const enemies = new window.EnemyManager(scene, {
    onTitanImpact(x, y, z, radius, color) {
      audio.playStackLand();
      spawnShockwave(x, y + 0.15, z, radius, color);
      spawnImpact(x, y + 0.9, z, Math.min(8.5, radius * 0.65));
      spawnDustPuffs(x, y + 0.3, z, IS_MOBILE ? 7 : 12, radius * 0.35, 2.8, 0xd6d3d1);
      spawnDebrisBurst(x, y + 0.4, z, IS_MOBILE ? 10 : 18, [color, 0xfef08a, 0x64748b], radius * 0.28, 15, [0.4, 0.95]);
      if (Math.hypot(player.x - x, player.z - z) < radius + 12) camShake = Math.max(camShake, 1.35);
    },
    onTitanStep(x, y, z, radius) {
      spawnDustPuffs(x, y, z, IS_MOBILE ? 3 : 5, radius, 1.65, 0xd6d3d1);
      if (Math.hypot(player.x - x, player.z - z) < 34) camShake = Math.max(camShake, 0.24);
    },
    onEnemyStepDust(x, y, z, scale) {
      spawnDustPuffs(x, y, z, IS_MOBILE ? 2 : 4, scale, 1.15 * scale, 0xe2e8f0);
    },
    onLaunchHit(result) {
      handleEnemyHitResult(result, false);
    },
    onDozer(action,e) {
      if (window.poki) window.poki.milestone("dozer", "phase", action);
      if (action === "warning") {
        audio.playBuffer("dozer", {maxVoices:1, duckSec:.65});
        spawnComicPopup(e.x,4,e.z,"⚠ "+T("BULLDOZER"),"big");
        spawnShockwave(e.x,.3,e.z,4,0xff422b);
      } else if (action === "ram" && intentGrace > 2.5 && document.hasFocus() && !document.hidden) {
        hurtPlayer(8,e.x,1,e.z);
      } else if (action === "crash") {
        audio.playCarSmash();
        spawnImpact(e.x,1.3,e.z,5);
        spawnDustPuffs(e.x,1,e.z,8,2,2,0xfed7aa);
      }
    },
    onGrab(enemy) {
      hideLesson();
      freshThrow=false;
      audio.playRidePickup();
      player.squashY = .84;
      player.squashXZ = 1.13;
      spawnDustPuffs(enemy.x,enemy.y,enemy.z,5,1.4,1.3,0xffedd5);
      if (window.poki) window.poki.milestone("carry", "pickup", enemy === enemies.dozer ? "dozer" : enemy.spec.fly ? "flyer" : "ground");
    },
    onThrow() {
      if (freshThrow) deliberateThrows++;
      if (window.poki) {
        window.poki.milestone("throw", "input", freshThrow ? "fresh" : "held");
        if (freshThrow && deliberateThrows===2) window.poki.milestone("throw","fresh","second");
      }
      freshThrow=false;
      throwPose = .32;
      player.punchCooldown = .32;
      respond("toss");
      audio.playPunchSwing();
      player.squashY = 1.13;
      player.squashXZ = .91;
      if (window.poki) window.poki.milestone("carry", "throw", "released");
    },
    onLaunchedObject(object,thrown) {
      const kind = object.kind ? "prop" : "alive" in object ? "car" : "tree";
      if (kind === "prop") smashPropWithJuice(object);
      else if (kind === "car") smashCarWithJuice(object);
      else smashTreeWithJuice(object);
      if (window.poki) window.poki.milestone(thrown ? "throw" : "knockback","impact",kind);
    },
    onLaunchedBuilding(result,thrown) {
      if (window.poki) window.poki.milestone(thrown ? "throw" : "knockback","impact","building");
      onLayerDestroyed(result, false, true);
    },
    onLaunchStart(enemy) {
      if (enemy.thrown) return;
      audio.playHit();
      spawnImpact(enemy.x,enemy.y+1,enemy.z,3.8);
      skill("bowled");
      skill("enemy-launch");
    },
    onStunt(kind, x, y, z) {
      if (kind === "bowled") skill("enemy-launch", true);
      rewardStunt(kind, x, y, z);
    },
    onEnemyShoot() {
      audio.playEnemyShot();
    },
    onPlayerHit(damage, hx, hy, hz) {
      hurtPlayer(damage, hx, hy, hz);
    },
    onEnemyStomped(r) {
      handleEnemyHitResult(r, true);
      player.vy = 13.5;
      player.grounded = false;
    },
    onEnemyDestroyLayer(res) {
      audio.playLayerSmash(1, false);
      camShake = Math.max(camShake, 0.55);
      const cols = [res.color, res.trimColor, res.accentColor, 0xfef08a, 0x475569];
      spawnDebrisBurst(res.x, res.y, res.z, 18, cols, Math.max(res.w, res.d) * 0.45, 14, [0.45, 1.15]);
      spawnShockwave(res.x, res.y, res.z, Math.max(res.w, res.d) * 0.85, 0xef4444);
      spawnImpact(res.x, res.y + 0.6, res.z, 4.5);
      spawnDustPuffs(res.x, res.y, res.z, 6, Math.max(res.w, res.d) * 0.35, 1.9, 0xf8fafc);
      // Enemy damage changes the city, never the player's building total.
    },
    onEnemySmashCar(car) {
      audio.playCarSmash();
      spawnDebrisBurst(car.x, 1.0, car.z, 14, [car.color, 0xf97316, 0xfef08a, 0x1f2937], 1.1, 13, [0.35, 0.75]);
      spawnShockwave(car.x, 0.25, car.z, 4.5, 0xfb923c);
      spawnImpact(car.x, 1.3, car.z, 3.6);
    },
    onEnemySmashTree(tree) {
      audio.playTreeSnap();
      spawnDebrisBurst(tree.x, 2.0, tree.z, 10, [0x22c55e, 0x4ade80, 0x92400e], 1.0, 10, [0.3, 0.7]);
    },
    onEnemySmashProp(prop) {
      audio.playTreeSnap();
      spawnDebrisBurst(prop.x, prop.y, prop.z, 10, prop.colors, 1.0, 11, [0.3, 0.7]);
    },
  });

  waveLabelEl.textContent = T("WAVE {0}", 1) + " / 10";

  function creditSmash(points) {
    if (player.dead) return;
    if (trial === "flow" || rampage) {
      if (flowShown) {
        hud.hideGuide();
        if (!firstCueTracked) {
          firstCueTracked = true;
          if (window.poki) window.poki.milestone("flow", "next-smash", smashGap - cueTime <= 5 ? "within-5s" : "later");
        }
      }
      flowShown = false;
      smashGap = flowScan = 0;
    }
    // If play has already picked up, cancel an unseen approach.
    const dozer = enemies.dozer;
    if (dozer?.active && !dozer.held && !dozer.launchTime &&
        Math.hypot(dozer.x-player.x,dozer.z-player.z)>60) {
      dozer.active = dozer.group.visible = false;
    }
    if (window.poki) window.poki.lastSmash = window.poki.activeMs();
    if (openGoals && missionIdx >= 2) progressMission("smash", points);
  }

  function reportDestructionThreat(amount) {
    creditSmash(amount >= 50 ? 5 : amount >= 15 ? 3 : amount >= 10 ? 2 : 1);
    const info = enemies.addThreat(amount, player.x, player.z);
    const pct = Math.min(1, info.threat / Math.max(1, info.threshold));
    hud.setMeter(threatFillEl, pct);
    if (info.spawnedWave) {
      const wave = info.wave;
      wavePreview();
      if (titanWon) {
        titanWon = false;
        if (titanTier && titanTier<4) previewTitan(wave+10-wave%10);
        if (window.poki) window.poki.titanTime("next-wave");
      }
      if (window.poki) {
        if ([1, 3, 5, 10, 20].includes(wave)) window.poki.milestone("wave", String(wave), "started");
        if (info.spawnedWave.isTitan) window.poki.titanTime("encounter");
        if (info.spawnedWave.isTitan) window.poki.milestone("combat", "titan", "encountered");
      }
      if (wave % 10 === 7) previewTitan(wave+3);
      audio.playEnemyAlert();
      pulsePill(threatPill, 180);
      if (info.spawnedWave.isTitan) spawnComicPopup(player.x, player.y + 5, player.z, T(info.spawnedWave.headline), "big");
    }
  }

  // --- Godzilla Player State ---
  const zilla = VoxelToon.createGodzillaRig();
  scene.add(zilla.root);

  const player = {
    x: 0,
    y: 0.2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: 0, // radians, 0 = +Z
    radius: 1.45,
    height: 4.5,
    grounded: true,
    groundY: 0.2,
    standingBuilding: null,

    // Climbing state
    climbing: false,
    climbBuilding: null,
    climbNormalX: 0,
    climbNormalZ: 0,
    climbStepTimer: 0,
    climbMoving: false,
    climbPhase: 0,

    // Animation & Juice state
    walkPhase: 0,
    stepSign: 1,
    squashY: 1,
    squashXZ: 1,
    punchTimer: 0,
    punchCooldown: 0,
    punchSide: 1,
    jabs: 0,
    whipTimer: 0,
    roarTimer: 0,
    airbornePeakY: 0,
    stompQueued: false,
    hp: 100,
    maxHp: 100,
    flinch: 0, recoil: 0, recoilX: 0, recoilZ: 0,
    invulnTimer: 0,
    koTimer: 0,
    dead: false,
  };

  // Camera state
  let camYaw = Math.PI; // looking from +Z toward -Z initially so player sees city ahead
  let camPitch = 0.42;
  const camPos = new THREE.Vector3(0, 14, 22);
  const camLook = new THREE.Vector3(0, 3, 0);

  // --- Input Handling (Keyboard + Mouse + Touch) ---
  const keys = Object.create(null);
  const touchMove = { x: 0, y: 0 };
  let firstInteracted = false;

  function registerFirstInput() {
    if (!firstInteracted) {
      firstInteracted = true;
      audio.unlock();
      if (window.poki) window.poki.firstInput();
    } else {
      audio.unlock();
    }
  }

  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (player.dead && e.target === autoRetry && (code === "Space" || code === "Enter")) return;
    if ((code === "Space" || code === "Enter") &&
        e.target === cityButton) return;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) {
      e.preventDefault();
    }
    registerFirstInput();
    const wasDown = keys[code];
    if (e.repeat) return;
    keys[code] = true;
    if (!wasDown) {
      if (player.dead || isPaused) keys[code] = false;
      if (player.dead && !gameoverOverlay.hidden) {
        if (code === "Enter") e.preventDefault();
        if (code === "Space" || code === "Enter") retryGame();
        return;
      }
      if (code === "Escape" || code === "KeyP") {
        if (isPaused) resumeGame();
        else pauseGame();
        return;
      }
      if (isPaused || player.dead) return;
      if (["KeyW", "KeyA", "KeyS", "KeyD"].includes(code)) recordMove("wasd");
      if (code.startsWith("Arrow")) recordMove("arrows");
      if (code === "Space") triggerJump();
      if (code === "KeyJ" || code === "KeyF" || code === "Enter") pressAttack("keyboard");
      if (code === "ShiftLeft" || code === "ShiftRight" || code === "KeyK") triggerSuper();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  window.addEventListener("blur", () => {
    clearActiveInputs();
  });

  // Mouse: left click = Punch, right-drag = orbit camera
  let draggingCam = false;
  let lastMouseX = 0;

  canvas.addEventListener("pointerdown", (e) => {
    if (isPaused || player.dead) return;
    canvas.focus({ preventScroll: true });
    registerFirstInput();
    if (e.button === 2) {
      draggingCam = true;
      recordOrbit(0);
      lastMouseX = e.clientX;
    } else if (e.button === 0 && e.pointerType === "mouse") {
      canvas.setPointerCapture(e.pointerId);
      mouseAttack = e.pointerId;
      pressAttack("mouse");
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (!draggingCam) return;
    const dx = e.clientX - lastMouseX;
    lastMouseX = e.clientX;
    recordOrbit(dx * .007);
    camYaw -= dx * 0.007;
  });

  let mouseAttack = null;
  let touchAttack = null;
  function releaseAttack(e) {
    if (mouseAttack === e.pointerId) mouseAttack = null;
    if (touchAttack === e.pointerId) {
      touchAttack = null;
      btnPunch.classList.remove("pressed");
    }
    if (e.pointerType === "mouse") draggingCam = false;
  }
  window.addEventListener("pointerup", releaseAttack);
  window.addEventListener("pointercancel", releaseAttack);
  canvas.addEventListener("lostpointercapture", releaseAttack);

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // Floating drag-anywhere touch joystick & buttons
  const movePad = document.getElementById("move-pad");
  const joystickRing = document.getElementById("joystick-ring");
  const btnJump = document.getElementById("btn-jump");
  const btnPunch = document.getElementById("btn-punch");
  let jumpBtnHeld = false;
  let joyPointerId = null;
  let joyOriginX = 0;
  let joyOriginY = 0;

  if (movePad && joystickRing) {
    movePad.addEventListener("pointerdown", (e) => {
      if (isPaused) return;
      registerFirstInput();
      joyPointerId = e.pointerId;
      if (window.poki) window.poki.milestone("controls", "joystick", "touched");
      movePad.setPointerCapture(e.pointerId);
      // Anchor floating joystick directly wherever the thumb touches!
      joyOriginX = e.clientX;
      joyOriginY = e.clientY;
      joystickRing.style.left = `${joyOriginX - 56}px`;
      joystickRing.style.top = `${joyOriginY - 56}px`;
      joystickRing.style.bottom = "auto";
      joystickRing.classList.add("active");
      updateJoystick(e.clientX, e.clientY);
    });
    movePad.addEventListener("pointermove", (e) => {
      if (e.pointerId !== joyPointerId) return;
      updateJoystick(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId !== joyPointerId) return;
      joyPointerId = null;
      touchMove.x = 0;
      touchMove.y = 0;
      joystickRing.classList.remove("active");
      hud.resetStick();
      joystickRing.style.left = "";
      joystickRing.style.top = "";
      joystickRing.style.bottom = "";
    };
    movePad.addEventListener("pointerup", endJoy);
    movePad.addEventListener("pointercancel", endJoy);
  }

  function updateJoystick(cx, cy) {
    const maxR = 40;
    let dx = cx - joyOriginX;
    let dy = cy - joyOriginY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    if (dist > maxR * 0.12) recordMove("joystick");
    touchMove.x = dx / maxR;
    touchMove.y = dy / maxR;
    hud.moveStick(joyOriginX, joyOriginY, dx, dy);
  }

  if (btnJump) {
    btnJump.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (isPaused) return;
      registerFirstInput();
      jumpBtnHeld = true;
      btnJump.classList.add("pressed");
      triggerJump();
    });
    btnJump.addEventListener("pointerup", () => {
      jumpBtnHeld = false;
      btnJump.classList.remove("pressed");
    });
    btnJump.addEventListener("pointercancel", () => {
      jumpBtnHeld = false;
      btnJump.classList.remove("pressed");
    });
  }

  if (btnPunch) {
    btnPunch.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (isPaused || player.dead) return;
      registerFirstInput();
      touchAttack = e.pointerId;
      btnPunch.setPointerCapture(e.pointerId);
      btnPunch.classList.add("pressed");
      pressAttack("touch");
    });
    btnPunch.addEventListener("lostpointercapture", releaseAttack);
  }

  function clearActiveInputs() {
    mouseAttack = touchAttack = null;
    for (const k in keys) keys[k] = false;
    draggingCam = false;
    jumpBtnHeld = false;
    joyPointerId = null;
    touchMove.x = 0;
    touchMove.y = 0;
    if (joystickRing) {
      joystickRing.classList.remove("active");
      hud.resetStick();
      joystickRing.style.left = "";
      joystickRing.style.top = "";
      joystickRing.style.bottom = "";
    }
    if (btnJump) btnJump.classList.remove("pressed");
    if (btnPunch) btnPunch.classList.remove("pressed");
  }

  // --- Actions: Jump, Stomp, Punch ---

  function spawnWaterSplash(x, y, z, big = false) {
    audio.playWaterSplash(big);
    const waterColors = [0x38bdf8, 0x7dd3fc, 0x0ea5e9, 0xe0f2fe, 0xffffff];
    spawnDebrisBurst(x, y + 0.35, z, big ? 26 : 8, waterColors, big ? 2.2 : 1.0, big ? 17 : 8.5, big ? [0.35, 0.85] : [0.22, 0.45]);
    spawnShockwave(x, 0.16, z, big ? 10.5 : 4.2, 0xe0f2fe);
    if (big) {
      spawnShockwave(x, 0.18, z, 6.8, 0x38bdf8);
      spawnDustPuffs(x, 0.35, z, 9, 1.8, 2.0, 0xe0f2fe);
      camShake = Math.max(camShake, 0.55);
    }
  }

  function triggerJump() {
    if (player.recoil > 0) return;
    if (isPaused || player.dead || activeSuper === "roll" || activeSuper === "spin") return;
    resumeAutomaticRun();
    respond("jump");
    skill("jump");
    if (player.standingBuilding && player.grounded) { respond("roof"); skill("roof-jump"); }
    if (window.poki) window.poki.milestone("controls", "jump", "pressed");
    if (player.climbing) {
      skill("jump", true);
      // Kick off the wall upward (or vault onto the roof if near the top!)
      const b = player.climbBuilding;
      const topY = b ? world.getBuildingTopY(b) : player.y;
      if (b && player.y >= topY - 3.6) {
        vaultOntoRoof(b);
      } else {
        player.climbing = false;
        player.climbBuilding = null;
        player.vy = 20.5;
        player.vx = player.climbNormalX * 10;
        player.vz = player.climbNormalZ * 10;
        player.grounded = false;
        player.squashY = 1.38;
        player.squashXZ = 0.76;
        audio.playJump();
      }
      return;
    }

    if (player.grounded) {
      player.grounded = false;
      skill("jump", true);
      if (!learned.dive && diveHints < 3 && activeRide !== "jetpack" && !lesson && !activeSuper && !promoRecording) {
        diveHints++;
        showLesson("dive");
      }
      const jumpMult = activeRide === "skateboard" ? 1.32 : activeRide === "pogo" ? 1.45 : 1.0;
      player.vy = 22.5 * jumpMult;
      player.airbornePeakY = player.y;
      player.squashY = 1.42;
      player.squashXZ = 0.74;
      player.roarTimer = 0.25;
      audio.playJump();
      if (world.isInWater(player.x, player.z)) {
        spawnWaterSplash(player.x, player.y, player.z, false);
      } else {
        spawnShockwave(player.x, player.y, player.z, activeRide === "pogo" ? 6.0 : 4.2, 0xffffff);
        spawnDebrisBurst(player.x, player.y + 0.3, player.z, 7, [0xe2e8f0, 0xfef08a], 1.2, 7, [0.3, 0.55]);
      }
    } else if (activeRide !== "jetpack" && !player.stompQueued) {
      // Mid-air stomp dive! Press Jump again in mid-air to SLAM straight down!
      player.vy = -34;
      respond("dive");
      skill("dive");
      player.stompQueued = true;
      player.squashY = 1.35;
      player.squashXZ = 0.75;
    }
  }

  function vaultOntoRoof(b) {
    const topY = world.getBuildingTopY(b);
    player.climbing = false;
    player.climbBuilding = null;
    player.y = topY + 0.3;
    skill("climb", true);
    // Nudge inward onto the roof so Godzilla lands squarely on top!
    player.x -= player.climbNormalX * 2.4;
    player.z -= player.climbNormalZ * 2.4;
    player.vy = 11.5;
    player.grounded = false;
    player.squashY = 1.32;
    player.squashXZ = 0.8;
    audio.playJump();
  }

  function pressAttack(source) {
    if (player.dead || isPaused) return;
    resumeAutomaticRun();
    runPressed = true;
    if (lesson === "move" && !runHit) hideLesson();
    if (touchLayout.matches) respond("attack");
    if (enemies.carried && !enemies.throwQueued) freshThrow=true;
    if (guideKind === "cars" || guideKind === "fuel" || guideKind === "bowled") respond(guideKind);
    if (player.punchCooldown > 0 || player.whipTimer > 0) {
      if (window.poki) window.poki.milestone("attack", "blocked", "cooldown");
    }

    skill("attack");
    skill("hold");
    if (window.poki) window.poki.attackPressed(source);
    triggerPunch();
  }

  function attackHit(target) {
    if (promoRecording || !runPressed || player.dead) return;
    jabContact = true;
    if (powerEcho >= 0) {
      spawnComicPopup(player.x, player.y + 4, player.z, powerLabels[powerEcho].dataset.effect, "big");
      powerEcho = -1;
    }
    skill("attack", true);
    respond("approach");
    if (player.whipTimer > 0) skill("combo", true);
    else if (player.climbing) skill("wall-hit", true);
    else if (!player.grounded) skill("air", true);
    if (window.poki) window.poki.attackHit(target);
    if (runHit) return;
    if (missedJab) {
      if (window.poki) window.poki.milestone("attack", "after-miss", "hit");
    }
    respond("attack");
    if (window.poki) {
      if (currentMission.missReminder) window.poki.milestone("opening","miss-cue","hit");
    }
    runHit = true;
    if (!missionTransitioning) updateMissionHUD();
  }

  let jabRecorded = false;
  function recordJab() {
    jabRecorded = true;
    if (window.poki) window.poki.milestone("combat", "jab", "started");
  }

  function assistPunch() {
    if (player.climbing || !player.grounded) return;
    let nearest = 4.5;
    const fx = Math.sin(player.facing);
    const fz = Math.cos(player.facing);
    for (const enemy of enemies.pool) {
      if (!enemy.active || enemy.launchTime > 0 || enemy.y > player.y + 8) continue;
      const dx = enemy.x - player.x;
      const dz = enemy.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance < nearest && dx * fx + dz * fz > 0) {
        nearest = distance;
        player.facing = Math.atan2(dx, dz);
      }
    }
    if (nearest < 4.5) return;
    let bestRank = Infinity;
    let behind = false;
    // A first miss permits one close corrective turn. Prefer targets ahead.
    const recover = missedJab && !runHit && !currentMission.corrected && currentMission.type === "buildings";
    for (const b of world.activeBuildings) {
      if (b.flattened || !b.layers.length) continue;
      const dx = b.x - player.x;
      const dz = b.z - player.z;
      const x = Math.sign(dx) * Math.max(0, Math.abs(dx) - b.w / 2);
      const z = Math.sign(dz) * Math.max(0, Math.abs(dz) - b.d / 2);
      const distance = Math.hypot(x, z);
      if (!distance || distance > 4.5) continue;
      const forward = x*fx + z*fz > distance * (runHit ? .45 : .05);
      if (!forward && !recover) continue;
      const rank = distance + (forward ? 0 : 5);
      if (rank >= bestRank) continue;
      bestRank = rank;
      behind = !forward;
      player.facing = Math.atan2(x,z);
    }
    if (behind && !currentMission.corrected) {
      currentMission.corrected = true;
      if (window.poki) window.poki.milestone("attack", "corrective-turn", "used");
    }
  }

  function triggerPunch() {
    if (enemies.carried && !isPaused && !player.dead) {
      enemies.throwQueued = true;
      return;
    }
    if (player.recoil > 0) return;
    if (activeSuper === "roll" || activeSuper === "spin") return;
    if (isPaused || player.dead || player.punchCooldown > 0 || player.whipTimer > 0) return;
    // The normal finisher stays on the ground. Keep wall and air punches
    // available, saving a primed whip for the next grounded attack.
    if (player.jabs === 2 && player.grounded && !player.climbing && !activeSuper) {
      skill("combo");
      if (window.poki) window.poki.milestone("input", "combo", heldTime>=.35 ? "held" : "tapped");
      if (lesson==="hold") hideLesson(.65);
      player.jabs = 0;
      player.punchSide = 1;
      player.punchTimer = 0;
      player.whipTimer = WHIP_DURATION;
      player.punchCooldown = WHIP_DURATION;
      player.roarTimer = WHIP_DURATION;
      player.squashY = 0.82;
      player.squashXZ = 1.16;
      audio.playPunchSwing();
      return;
    }
    if (runPressed && !promoRecording && !jabRecorded) recordJab();
    if (player.climbing) skill("wall-hit");
    else if (!player.grounded) { skill("air"); respond("air"); }
    jabContact = false;
    assistPunch();
    player.jabs = Math.min(2, player.jabs + 1);
    player.punchCooldown = combo >= 10 ? 0.17 : 0.24;
    player.punchTimer = 0.22;
    player.punchSide *= -1;
    player.roarTimer = 0.22;
    player.squashY = 0.88;
    player.squashXZ = 1.18;
    audio.playPunchSwing();

    // Determine punch target point in front of Godzilla (or the wall he's climbing!)
    let fx = Math.sin(player.facing);
    let fz = Math.cos(player.facing);
    if (player.climbing && player.climbBuilding) {
      fx = -player.climbNormalX;
      fz = -player.climbNormalZ;
    }
    const fistX = player.x + fx * 2.6;
    const fistY = player.y + 2.3;
    const fistZ = player.z + fz * 2.6;

    // 1. Check building layer punch!
    let targetBuilding = player.climbing ? player.climbBuilding : null;
    if (!targetBuilding) {
      let bestDist = Infinity;
      for (let i = 0; i < world.activeBuildings.length; i++) {
        const b = world.activeBuildings[i];
        if (b.flattened || b.layers.length === 0) continue;
        const halfW = b.w * 0.5 + 1.9;
        const halfD = b.d * 0.5 + 1.9;
        if (Math.abs(fistX - b.x) <= halfW && Math.abs(fistZ - b.z) <= halfD) {
          const d = Math.hypot(fistX - b.x, fistZ - b.z);
          if (d < bestDist) {
            bestDist = d;
            targetBuilding = b;
          }
        }
      }
    }

    if (targetBuilding && !targetBuilding.flattened && targetBuilding.layers.length > 0) {
      // Find the horizontal layer closest to Godzilla's fist height!
      let bestIdx = -1;
      let bestDy = Infinity;
      for (let j = 0; j < targetBuilding.layers.length; j++) {
        const layerWorldY = 0.2 + targetBuilding.layers[j].y;
        const dy = Math.abs(layerWorldY - fistY);
        if (dy < bestDy) {
          bestDy = dy;
          bestIdx = j;
        }
      }

      if (bestIdx >= 0 && bestDy <= LAYER_HEIGHT * 1.15) {
        const res = world.destroyBuildingLayer(targetBuilding, bestIdx);
        if (res) {
          attackHit("building");
          onLayerDestroyed(res, false, false, fistX, fistY, fistZ);
          // If Godzilla was climbing and the building was flattened or he lost wall support
          if (player.climbing && targetBuilding.flattened) {
            player.climbing = false;
            player.climbBuilding = null;
            player.grounded = false;
          }
        }
      }
    }


    // 2. Also smash any cars or trees in the punch arc!
    for (let i = 0; i < world.cars.length; i++) {
      const car = world.cars[i];
      if (!car.alive) continue;
      if (Math.hypot(car.x - fistX, car.z - fistZ) < car.radius + 2.4 && player.y < 3.5) {
        smashCarWithJuice(car, true);
      }
    }
    for (let i = 0; i < world.activeTrees.length; i++) {
      const tree = world.activeTrees[i];
      if (tree.destroyed) continue;
      if (Math.hypot(tree.x - fistX, tree.z - fistZ) < tree.radius + 2.4 && player.y < 4.5) {
        smashTreeWithJuice(tree, true);
      }
    }
    for (let i = 0; i < world.activeProps.length; i++) {
      const prop = world.activeProps[i];
      if (prop.destroyed) continue;
      if (prop.toy) {
        if (Math.hypot(prop.x - fistX, prop.y - fistY, prop.z - fistZ) < 3.9) {
          launchDistrictToy(prop, Math.sin(player.facing), Math.cos(player.facing));
        }
        continue;
      }
      const reachY = prop.kind === "bridge" ? 9.5 : 4.5;
      if (Math.hypot(prop.x - fistX, prop.z - fistZ) < prop.radius + 2.6 && player.y < reachY) {
        smashPropWithJuice(prop, true);
      }
    }

    if (enemies.launchEnemiesInSphere(
      fistX, fistY + 0.8, fistZ, 5, 2 + powers[0] + (titanTier>=2 ? 1 : 0), Math.sin(player.facing), Math.cos(player.facing), onSuperEnemyHit
    )) attackHit("enemy");
    if (!jabContact && !promoRecording && !runHit) {
      const wall = nearestWall();
      const dx = wall ? wall.x - player.x : 0, dz = wall ? wall.z - player.z : 0;
      const reason = !wall ? "no-wall" : dx * fx + dz * fz < 0 ? "wall-behind" :
        Math.hypot(Math.max(0, Math.abs(dx)-wall.w/2), Math.max(0, Math.abs(dz)-wall.d/2)) > 4.5 ?
          "wall-far" : "near-wall";
      openingMisses++;
      missedJab = true;
      if (window.poki) window.poki.firstMiss(reason);
      nextScan = 0;
    }
  }

  function onLayerDestroyed(res, isStomp, fromSuper = false, hitX = player.x, hitY = res.y + .6, hitZ = player.z) {
    if (res.theme==="liner") {
      spawnShockwave(res.x,.28,res.z, res.flattenedNow ? 23 : 10,0x71efff);
      if (res.flattenedNow) spawnWaterSplash(res.x,0,res.z,true);
      if (window.poki) window.poki.milestone("cruise","deck",res.flattenedNow?"sunk":isStomp?"stomp":"broken");
    }
    audio.playHit();
    if (!fromSuper) hitstopTimer = isStomp ? 0.055 : 0.04;
    const lightBurst = IS_MOBILE && fromSuper;
    camShake = Math.max(camShake, isStomp ? 1.55 : 0.95);
    fovKick = Math.max(fovKick, isStomp ? 7.5 : 4.5);
    const impactX = Math.max(res.x-res.w/2, Math.min(res.x+res.w/2,hitX));
    const impactZ = Math.max(res.z-res.d/2, Math.min(res.z+res.d/2,hitZ));
    spawnImpact(impactX, hitY, impactZ, isStomp || res.flattenedNow ? 6.8 : 4.8);
    spawnDustPuffs(res.x, res.y, res.z, lightBurst ? 3 : isStomp ? 10 : 7, Math.max(res.w, res.d) * 0.4, 2.2, 0xf8fafc);
    if (isStomp) {
      spawnShockwave(res.x, res.y + 0.2, res.z, Math.max(res.w, res.d) * 0.72, 0xffffff);
    }

    if (isStomp && !fromSuper) audio.playRoofStomp();
    else audio.playLayerSmash(combo + 1, isStomp);
    addScore(isStomp ? 150 : 100, true);
    addSuperCharge(isStomp ? 10 : 8);

    const burstColors = [res.color, res.trimColor, res.accentColor, 0xfef08a, 0x475569];
    spawnDebrisBurst(
      res.x,
      res.y,
      res.z,
      lightBurst ? 8 : isStomp ? 30 : 22,
      burstColors,
      Math.max(res.w, res.d) * 0.45,
      isStomp ? 19 : 16,
      [0.5, 1.3]
    );
    if (!lightBurst || res.flattenedNow) {
      spawnShockwave(res.x, res.y, res.z, Math.max(res.w, res.d) * (isStomp ? 1.15 : 0.9), isStomp ? 0xfb923c : 0xfef08a);
    }

    if (res.flattenedNow) {
      addScore(500, false);
      addSuperCharge(16);
      reportDestructionThreat(50);
      recordPlayerBuilding();
      progressMission("buildings", 1);
      if (res.theme && res.theme !== "tower") progressMission("landmarks", 1);
      // Random juicy rotating heart drop (higher chance when Zilla needs HP!)
      const dropChance = player.hp < 35 ? 0.25 : 0.15;
      if (Math.random() < dropChance) {
        spawnHeartPickup(res.x, 1.8, res.z);
      }
      // Random bouncy rotating Ride drop from destroyed buildings!
      if (Math.random() < 0.42) {
        spawnRideDrop(res.x, 2.0, res.z);
      }
      spawnShockwave(res.x, 0.4, res.z, Math.max(res.w, res.d) * 1.45, 0xfef08a);
      spawnDebrisBurst(res.x, 1.5, res.z, 26, burstColors, res.w * 0.5, 22, [0.55, 1.4]);
    } else {
      reportDestructionThreat(15);
      if (Math.random() < 0.07) {
        spawnRideDrop(res.x, res.y, res.z);
      }
    }
  }

  function smashCarWithJuice(car, melee = false, source = "") {
    if (!world.smashCar(car)) return;
    audio.playHit();
    if (melee) attackHit("car");
    else if (source) skill(source, true);
    audio.playCarSmash();
    addScore(50, true);
    addSuperCharge(6);
    reportDestructionThreat(10);
    progressMission("cars", 1);
    camShake = Math.max(camShake, 0.58);
    spawnDebrisBurst(car.x, 1.0, car.z, 18, [car.color, 0xf97316, 0xfef08a, 0x1f2937, 0xef4444], 1.3, 15, [0.4, 0.85]);
    spawnShockwave(car.x, 0.25, car.z, 5.4, 0xfb923c);
    spawnImpact(car.x, 1.4, car.z, 4.4);
    spawnDustPuffs(car.x, 0.8, car.z, 6, 1.0, 1.6, 0xfed7aa);
  }

  function smashTreeWithJuice(tree, melee = false, source = "") {
    if (!world.destroyTree(tree)) return;
    audio.playHit();
    spawnImpact(tree.x, 2, tree.z, 3.1);
    if (melee) attackHit("tree");
    else if (source) skill(source, true);
    audio.playTreeSnap();
    addScore(25, true);
    reportDestructionThreat(5);
    camShake = Math.max(camShake, 0.22);
    spawnDebrisBurst(tree.x, 2.2, tree.z, 12, [0x22c55e, 0x4ade80, 0x15803d, 0x92400e], 1.1, 11, [0.35, 0.75]);
  }

  function smashPropWithJuice(prop, melee = false, source = "") {
    if (!world.destroyProp(prop)) return;
    audio.playHit();
    spawnImpact(prop.x, (prop.y || 0)+1, prop.z, 3.1);
    if (melee) attackHit("prop");
    else if (source) skill(source, true);
    if (prop.kind === "fuel") {
      addScore(prop.points, true);
      addSuperCharge(12);
      reportDestructionThreat(prop.threat);
      progressMission("fuel", 1);
      detonateFuelChain(prop.x, prop.y, prop.z, 0);
      return;
    }
    const isBig = prop.kind === "bridge" || prop.kind === "fountain";
    if (isBig) {
      audio.playLayerSmash(combo + 1, prop.kind === "bridge");
      hitstopTimer = prop.kind === "bridge" ? 0.045 : 0.025;
      camShake = Math.max(camShake, prop.kind === "bridge" ? 1.1 : 0.55);
      spawnShockwave(prop.x, prop.kind === "bridge" ? 4.5 : 0.4, prop.z, prop.kind === "bridge" ? 11 : 6, 0xfef08a);
    } else {
      audio.playTreeSnap();
      camShake = Math.max(camShake, 0.2);
    }
    addScore(prop.points, true);
    addSuperCharge(isBig ? 10 : 4);
    reportDestructionThreat(prop.threat);
    spawnDebrisBurst(
      prop.x,
      prop.y,
      prop.z,
      prop.kind === "bridge" ? 28 : isBig ? 18 : 9,
      prop.colors,
      prop.kind === "bridge" ? 4.5 : 1.1,
      isBig ? 16 : 11,
      isBig ? [0.45, 1.1] : [0.28, 0.65]
    );
  }

  // --- Physics & Collision Helpers ---

  function getMoveInput() {
    let ix = touchMove.x;
    let iz = touchMove.y;
    if (keys.KeyW || keys.ArrowUp) iz -= 1;
    if (keys.KeyS || keys.ArrowDown) iz += 1;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }
    return { ix, iz, mag: Math.min(1, len) };
  }

  const districtToyPool = Array.from({ length: 4 }, () => {
    const meshes = {};
    for (const kind of VoxelToon.districtToyKinds) {
      const mesh = VoxelToon.createDistrictToy(kind);
      mesh.visible = false;
      scene.add(mesh);
      meshes[kind] = mesh;
    }
    return { meshes, mesh: null, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, kind: null, lastBuilding: null };
  });
  let toyCursor = 0;

  function launchDistrictToy(prop, dirX, dirZ, melee = true) {
    if (!world.destroyProp(prop)) return;
    audio.playHit();
    spawnImpact(prop.x, (prop.y || 0)+1, prop.z, 3.1);
    if (melee) attackHit("prop");
    skill("bowled");
    skill("toy-launch");
    const toy = districtToyPool[toyCursor];
    toyCursor = (toyCursor + 1) % districtToyPool.length;
    if (toy.mesh) toy.mesh.visible = false;
    toy.kind = prop.toy;
    toy.lastBuilding = null;
    toy.mesh = toy.meshes[toy.kind];
    toy.x = prop.x;
    toy.y = prop.y;
    toy.z = prop.z;
    toy.vx = dirX * 24;
    toy.vz = dirZ * 24;
    toy.vy = toy.kind === "baseball" ? 6 : 0;
    toy.life = toy.kind === "rock" || toy.kind === "baseball" ? 2 : 1.3;
    toy.mesh.rotation.set(0, Math.atan2(dirX, dirZ), 0);
    toy.mesh.position.set(toy.x, toy.y, toy.z);
    toy.mesh.visible = true;
    audio.playLayerSmash(1, false);
  }

  function rewardStunt(kind, x, y, z) {
    addScore(kind === "goals" ? 750 : 300, true);
    addSuperCharge(kind === "goals" ? 20 : 10);
    if (kind === "bowled") skill("bowled", true);
    progressMission(kind);
    spawnShockwave(x, y, z, 4, 0xfef08a);
    audio.playStep(true);
  }

  function updateDistrictToys(dt) {
    for (const toy of districtToyPool) {
      if (toy.life <= 0) continue;
      const fromX = toy.x;
      const fromZ = toy.z;
      toy.life -= dt;
      toy.x += toy.vx * dt;
      toy.z += toy.vz * dt;
      toy.vy -= 28 * dt;
      const floor = 0.2 + 1;
      toy.y = Math.max(floor, toy.y + toy.vy * dt);
      if (toy.y === floor) toy.vy = 0;
      toy.mesh.rotation.x += dt * 14;
      toy.mesh.position.set(toy.x, toy.y, toy.z);
      if (toy.kind === "soccer" && world.crossesSoccerGoal(fromX, fromZ, toy.x, toy.y, toy.z)) {
        rewardStunt("goals", toy.x, toy.y, toy.z);
        toy.life = 0;
      }
      for (const building of world.activeBuildings) {
        if (toy.life <= 0) break;
        if (building === toy.lastBuilding || building.flattened || !building.layers.length || toy.y > world.getBuildingTopY(building) + 1) continue;
        if (Math.abs(building.x - toy.x) > building.w / 2 + 1 || Math.abs(building.z - toy.z) > building.d / 2 + 1) continue;
        const layer = Math.min(building.layers.length - 1, Math.floor(toy.y / building.layerHeight));
        const result = world.destroyBuildingLayer(building, layer);
        if (result) onLayerDestroyed(result, false, true);
        skill("toy-launch", true);
        rewardStunt("bowled", toy.x, toy.y, toy.z);
        toy.lastBuilding = building;
        if (toy.kind !== "baseball") toy.life = 0;
        break;
      }
      for (const car of world.cars) {
        if (toy.life <= 0) break;
        if (!car.alive || Math.hypot(car.x - toy.x, car.mesh.position.y - toy.y, car.z - toy.z) > car.radius + 1) continue;
        smashCarWithJuice(car);
        skill("toy-launch", true);
        rewardStunt("bowled", toy.x, toy.y, toy.z);
        if (toy.kind !== "rock") toy.life = 0;
      }
      if (toy.life <= 0) toy.mesh.visible = false;
    }
  }

  function updateRollingSuper(dt) {
    player.climbing = false;
    player.climbBuilding = null;
    player.standingBuilding = null;
    player.stompQueued = false;
    player.vx = Math.sin(player.facing) * ROLL_SPEED;
    player.vz = Math.cos(player.facing) * ROLL_SPEED;
    player.x += player.vx * dt;
    player.z += player.vz * dt;
    const ground = world.isInWater(player.x, player.z) ? -0.85 : 0.2;
    player.vy = Math.min(0, player.vy) - 32 * dt;
    player.y = Math.max(ground, player.y + player.vy * dt);
    player.grounded = player.y === ground;
    if (player.grounded) player.vy = 0;

    for (const building of world.activeBuildings) {
      if (building.flattened || !building.layers.length) continue;
      const dx = Math.max(0, Math.abs(building.x - player.x) - building.w / 2);
      const dz = Math.max(0, Math.abs(building.z - player.z) - building.d / 2);
      if (dx * dx + dz * dz > 9 || player.y > building.layers.length * building.layerHeight + 1) continue;
      // Collapse the stack through the usual destruction path, spreading the work over frames.
      const result = world.destroyBuildingLayer(building, 0);
      if (result) {
        skill("roll", true);
        onLayerDestroyed(result, false, true);
        if (result.flattenedNow) {
          rollFlattened++;
          if (window.poki) window.poki.milestone("roll", "flattened", rollFlattened === 1 ? "one" : "multiple");
          if (currentMission?.type === "roll" && !missionTransitioning) {
            if (rollFlattened >= currentMission.target) progressMission("roll", 1);
            else {
              if (!currentMission.count) stageEvent("first-progress");
              currentMission.idle = 0;
              currentMission.count = rollFlattened;
              updateMissionHUD();
            }
          }
          if (rollFlattened === 3) rewardStunt("roll", result.x, result.y, result.z);
        }
      }
    }

    atomicTickTimer -= dt;
    if (atomicTickTimer > 0) return;
    atomicTickTimer = 0.07;
    for (const car of world.cars) {
      if (car.alive && Math.hypot(car.x - player.x, car.z - player.z, car.mesh.position.y - player.y) < 4) smashCarWithJuice(car, false, "roll");
    }
    for (const tree of world.activeTrees) {
      if (!tree.destroyed && player.y < 5 && Math.hypot(tree.x - player.x, tree.z - player.z) < 3 + tree.radius) smashTreeWithJuice(tree, false, "roll");
    }
    for (const prop of world.activeProps) {
      if (!prop.destroyed && Math.abs(prop.y - player.y) < 4 && Math.hypot(prop.x - player.x, prop.z - player.z) < 3 + prop.radius) smashPropWithJuice(prop, false, "roll");
    }
    enemies.forEachSphereHit(player.x, player.y + 2, player.z, 3.4, 4, superContact);
    spawnDustPuffs(player.x, player.y + 0.25, player.z, 4, 2, 3, 0xcbd5e1);
  }

  // One circular contact per move. Use the distance to each wall, not the
  // building center, so the tail can clip a corner of a wide tower.
  function tailImpact(slam) {
    const previousHitstop = hitstopTimer;
    const { x, y, z } = player;
    const reach = slam ? 13 : whipRadius(powers[1]);
    const height = y + (slam ? 0.5 : 1.5);
    const color = slam ? 0x22d3ee : titanTail ? 0xffaa22 : 0xa3e635;
    if (titanTail && !slam) {
      spawnShockwave(x, y + .45, z, reach * .78, 0xffdd55);
      if (window.poki) window.poki.milestone("titan", "tail", "used");
    }
    if (slam) {
      enemies.forEachSphereHit(x, height, z, reach, 9, superContact);
    } else {
      // A zero aim vector requests an outward launch from the hit center.
      if (enemies.launchEnemiesInSphere(x, height, z, reach, 3, 0, 0, onSuperEnemyHit)) attackHit("enemy");
    }
    for (const b of world.activeBuildings) {
      if (b.flattened || !b.layers.length) continue;
      const dx = Math.max(0, Math.abs(b.x - x) - b.w * 0.5);
      const dz = Math.max(0, Math.abs(b.z - z) - b.d * 0.5);
      if (dx * dx + dz * dz > reach * reach) continue;
      let nearest = -1;
      let gap = b.layerHeight * (slam ? 1.2 : 0.95);
      for (let i = 0; i < b.layers.length; i++) {
        const distance = Math.abs(b.layers[i].y + 0.2 - height);
        if (distance < gap) {
          nearest = i;
          gap = distance;
        }
      }
      if (nearest < 0) continue;
      const result = world.destroyBuildingLayer(b, nearest);
      if (result && slam) skill("spin", true);
      if (result && !slam) attackHit("building");
      if (result) onLayerDestroyed(result, slam, true);
    }
    for (const car of world.cars) {
      if (car.alive && Math.abs(car.mesh.position.y - height) < 3.5 &&
          Math.hypot(car.x - x, car.z - z) <= reach + car.radius) smashCarWithJuice(car, !slam, slam ? "spin" : "");
    }
    if (y < 4.5) {
      for (const tree of world.activeTrees) {
        if (!tree.destroyed && Math.hypot(tree.x - x, tree.z - z) <= reach + tree.radius) smashTreeWithJuice(tree, !slam, slam ? "spin" : "");
      }
    }
    for (const prop of world.activeProps) {
      if (prop.destroyed || Math.abs(prop.y - height) > 4) continue;
      const dx = prop.x - x;
      const dz = prop.z - z;
      const distance = Math.hypot(dx, dz);
      if (distance > reach + prop.radius) continue;
      if (prop.toy) {
        launchDistrictToy(prop, dx / (distance || 1), dz / (distance || 1), !slam);
      } else if (slam || prop.kind !== "bridge") {
        smashPropWithJuice(prop, !slam, slam ? "spin" : "");
      }
    }

    spawnShockwave(x, y + 0.15, z, reach, color);
    if (!slam) {
      hitstopTimer = previousHitstop;
      spawnComicPopup(x, y + 4.6, z, T("WHIP!"), "tree");
      camShake = Math.max(camShake, 0.4);
      return;
    }
    // Both rings and the damage use the resolved landing point, including roofs.
    if (world.isInWater(x, z)) spawnWaterSplash(x, y, z, true);
    spawnShockwave(x, y + 0.32, z, reach * 0.72, 0xffffff);
    spawnDebrisBurst(x, y + 0.4, z, IS_MOBILE ? 12 : 26, SLAM_COLORS, 4.5, 20);
    spawnImpact(x, y + 1.2, z, 8);
    spawnDustPuffs(x, y + 0.2, z, IS_MOBILE ? 8 : 14, 4.5, 3, 0xe0f2fe);
    spawnComicPopup(x, y + 6, z, T("TAIL SLAM!"), "big");
    audio.playStackLand();
    audio.playLayerSmash(combo + 1, true);
    player.squashY = 0.53;
    player.squashXZ = 1.48;
    hitstopTimer = Math.max(hitstopTimer, 0.085);
    camShake = Math.max(camShake, 2.15);
    fovKick = Math.max(fovKick, 10);
  }

  function superContact(result) {
    if (activeSuper) skill(activeSuper, true);
    onSuperEnemyHit(result);
  }

  function onSuperEnemyHit(result) {
    handleEnemyHitResult(result, false);
  }

  function recordOrbit(amount) {
    if (!amount || isPaused || player.dead) return;
    resumeAutomaticRun();
    if (learned.camera) return;
    skill("camera");
    respond("camera");
    orbit += Math.abs(amount);
    if (orbit >= .12) skill("camera", true);
  }

  function updatePlayer(dt) {
    if (player.punchCooldown > 0) player.punchCooldown -= dt;
    if (player.punchTimer > 0) player.punchTimer -= dt;
    if (player.whipTimer > 0 && (!player.grounded || player.climbing)) player.whipTimer = 0;
    if (player.whipTimer > 0) {
      const contact = WHIP_DURATION * 0.62;
      const before = player.whipTimer;
      player.whipTimer = Math.max(0, before - dt);
      if (before > contact && player.whipTimer <= contact && player.grounded) tailImpact(false);
    }
    if (player.roarTimer > 0) player.roarTimer -= dt;

    // Camera yaw controls (Q / E)
    if (keys.KeyQ || keys.KeyE) recordOrbit(keys.KeyQ && keys.KeyE ? 0 : 2.2 * dt);
    if (keys.KeyQ) camYaw += 2.2 * dt;
    if (keys.KeyE) camYaw -= 2.2 * dt;

    const { ix, iz, mag } = getMoveInput();
    throwPose = Math.max(0,throwPose-dt);
    if (rampage && mag > .12 && player.grounded && !player.climbing && !activeSuper && !promoRecording &&
        player.punchTimer <= 0 && player.whipTimer <= 0 && player.punchCooldown <= 0) {
      enemies.grabNearby(player,world);
    }
    if (mag > .12 || keys.KeyQ || keys.KeyE) recentInput = true;
    if (moveStarted && !runMoved && mag > 0.12 && Math.hypot(player.x - moveOriginX, player.z - moveOriginZ) >= 1) {
      runMoved = true;
      skill("move", true);
      if (window.poki) window.poki.moved();
    }
    if (mouseAttack !== null || touchAttack !== null || keys.KeyJ || keys.KeyF || keys.Enter) {
      heldTime += dt;
      if (heldTime >= .35) { skill("hold", true); respond("hold"); }
      triggerPunch();
    } else heldTime = 0;
    if (mag > .12 && (activeSuper === "roll" || activeSuper === "beam")) {
      // A direction held before activation is not a response to the steering cue.
      if (lesson === activeSuper && lessonAge > .75) hideLesson(.5);
      if (window.poki) window.poki.steered(activeSuper);
    }
    // Camera-relative world movement direction
    // Camera looks toward (-sin(camYaw), -cos(camYaw))
    const forwardX = -Math.sin(camYaw);
    const forwardZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);

    const wishX = rightX * ix - forwardX * iz;
    const wishZ = rightZ * ix - forwardZ * iz;

    player.flinch = Math.max(0, player.flinch - dt);
    if (growth) zilla.root.scale.setScalar(THREE.MathUtils.lerp(zilla.root.scale.x, 1 + growthTier * .024, Math.min(1,dt*5)));
    const recoiling = player.recoil > 0;
    if (!recoiling && activeSuper === "roll") {
      const aim = route.first && !route.first.flattened ? route.first : route.second;
      if (mag <= .12 && currentMission.type === "roll" && !missionTransitioning && aim && !aim.flattened) {
        player.facing = Math.atan2(aim.x-player.x, aim.z-player.z);
      }
      if (mag > 0.12) {
        const angle = Math.atan2(wishX, wishZ) - player.facing;
        const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
        const turnLimit = 5.5 * dt;
        player.facing += Math.max(-turnLimit, Math.min(turnLimit, turn));
      }
      updateRollingSuper(dt);
      return;
    }

    if (activeSuper === "spin") {
      if (player.grounded) return;
      const before = spinElapsed;
      spinElapsed += dt;
      spinTrailTimer -= dt;
      if (spinTrailTimer <= 0) {
        spinTrailTimer = IS_MOBILE ? 0.09 : 0.055;
        const trailAngle = player.facing + spinYaw(spinElapsed) + Math.PI;
        const x = player.x + Math.sin(trailAngle) * 4.7;
        const z = player.z + Math.cos(trailAngle) * 4.7;
        spawnDebrisBurst(x, player.y + 1.4, z, IS_MOBILE ? 2 : 3, SLAM_COLORS, 0.5, 4);
      }
      if (before < SPIN_AIR_TIME / 2 && spinElapsed >= SPIN_AIR_TIME / 2) {
        audio.playPunchSwing();
        enemies.forEachSphereHit(player.x, player.y + 1.6, player.z, 5.8, 4, superContact);
      }
    }

    // --- CLIMBING MODE (100% Camera-Relative!) ---
    if (player.climbing) {
      const b = player.climbBuilding;
      if (!b || b.flattened || b.layers.length === 0) {
        player.climbing = false;
        player.climbBuilding = null;
        player.grounded = false;
      } else {
        const topY = world.getBuildingTopY(b);
        const nx = player.climbNormalX;
        const nz = player.climbNormalZ;

        // Project camera-relative wish vector onto the wall:
        // Pushing INTO the building climbs UP; pushing AWAY climbs DOWN.
        const intoWall = wishX * (-nx) + wishZ * (-nz);
        // Parallel component moves Godzilla along the wall in the exact camera-relative direction!
        const alongX = wishX + nx * intoWall;
        const alongZ = wishZ + nz * intoWall;

        const climbSpeed = 13.0;
        const sidestepSpeed = 9.0;
        player.y += intoWall * climbSpeed * dt;
        player.x += alongX * sidestepSpeed * dt;
        player.z += alongZ * sidestepSpeed * dt;

        // Clamp along building face with clean standoff so Zilla's body/snout never clips the wall
        const halfW = b.w * 0.5;
        const halfD = b.d * 0.5;
        const wallStandOff = 1.78;
        const cornerMargin = 0.6;
        if (Math.abs(nx) > 0.5) {
          player.x = b.x + nx * (halfW + wallStandOff);
          if (Math.abs(player.z - b.z) > halfD + cornerMargin) {
            player.climbing = false;
            player.climbBuilding = null;
            player.climbMoving = false;
            player.grounded = false;
            return;
          }
        } else {
          player.z = b.z + nz * (halfD + wallStandOff);
          if (Math.abs(player.x - b.x) > halfW + cornerMargin) {
            player.climbing = false;
            player.climbBuilding = null;
            player.climbMoving = false;
            player.grounded = false;
            return;
          }
        }

        // Face the wall while climbing
        player.facing = Math.atan2(-nx, -nz);

        // Track whether Zilla is actively climbing or paused on the wall
        const alongMag = Math.hypot(alongX, alongZ);
        player.climbMoving = Math.abs(intoWall) > 0.12 || alongMag > 0.12;
        if (player.climbMoving) {
          player.climbStepTimer -= dt;
          if (player.climbStepTimer <= 0) {
            player.climbStepTimer = 0.16;
            audio.playClimbTap();
            spawnDebrisBurst(
              player.x - nx * 1.35,
              player.y + 1.5,
              player.z - nz * 1.35,
              3,
              [0xfef9c3, 0xcbd5e1],
              0.4,
              4,
              [0.2, 0.35]
            );
          }
        }

        // Reached the roof? Automatically vault on top!
        if (player.y >= topY - 1.3 && intoWall > 0.1) {
          vaultOntoRoof(b);
          return;
        }
        // Climbed down to ground? Detach cleanly!
        if (player.y <= 0.25 && intoWall < -0.1) {
          player.y = 0.2;
          player.climbing = false;
          player.climbBuilding = null;
          player.grounded = true;
          return;
        }
        return;
      }
    }

    // --- NORMAL WALK / RIDE / JUMP / ROOFTOP MODE ---
    if (rideRamCooldown > 0) rideRamCooldown -= dt;
    const feverMult = combo >= 10 ? 1.25 : 1.0;
    const rideSpeedMult =
      activeRide === "skateboard" ? 1.65 : activeRide === "bulldozer" ? 1.32 : activeRide === "jetpack" ? 1.28 : 1.0;
    const moveSpeed = (player.grounded ? 16.5 : 13.5) * feverMult * rideSpeedMult;
    const accel = player.grounded ? 14 : 6.5;
    player.vx += (wishX * moveSpeed - player.vx) * Math.min(1, accel * dt);
    player.vz += (wishZ * moveSpeed - player.vz) * Math.min(1, accel * dt);

    // Jetpack vertical thrust while holding Space or Jump button!
    if (!recoiling && activeSuper !== "spin" && activeRide === "jetpack" && (keys.Space || jumpBtnHeld)) {
      player.grounded = false;
      player.vy = Math.min(20, player.vy + 78 * dt);
      if (player.y > 28) player.vy = Math.min(player.vy, 0);
      if (Math.random() < 0.75) {
        spawnDustPuffs(player.x, player.y + 0.8, player.z, 2, 0.5, 1.0, Math.random() < 0.5 ? 0xf97316 : 0x38bdf8);
      }
    }

    // Skateboard sparks trail when cruising fast!
    if (activeRide === "skateboard" && player.grounded && Math.hypot(player.vx, player.vz) > 12 && Math.random() < 0.4) {
      spawnDebrisBurst(player.x, player.y + 0.2, player.z, 2, [0xfacc15, 0xf97316], 0.5, 5, [0.18, 0.3]);
    }

    if (!recoiling && mag > 0.12 && player.punchTimer <= 0.14) {
      const targetFacing = Math.atan2(wishX, wishZ);
      let diff = targetFacing - player.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.facing += diff * Math.min(1, 13 * dt);
    }

    if (recoiling) advanceRecoil(dt);
    // Apply horizontal movement
    player.x += player.vx * dt;
    player.z += player.vz * dt;

    // Gravity
    const prevY = player.y;
    if (!player.grounded) {
      player.vy -= 54 * dt;
      player.y += player.vy * dt;
      if (player.y > player.airbornePeakY) player.airbornePeakY = player.y;
    }

    // Check building collisions (roof landing, wall climbing, horizontal push-out)
    // Submerge Zilla's legs smoothly below the translucent water surface when wading in a lake,
    // or elevate smoothly along inclined/declined road bridge ramps!
    const bridgeSample = world.getBridgeSample(player.x, player.z);
    let supportY = bridgeSample ? bridgeSample.y : world.isInWater(player.x, player.z) ? -0.9 : 0.2;
    let supportBuilding = null;

    for (let i = 0; i < world.activeBuildings.length; i++) {
      const b = world.activeBuildings[i];
      if (b.flattened || b.layers.length === 0) continue;

      const topY = world.getBuildingTopY(b);
      const halfW = b.w * 0.5;
      const halfD = b.d * 0.5;
      const dx = player.x - b.x;
      const dz = player.z - b.z;
      const overlapX = halfW + player.radius - Math.abs(dx);
      const overlapZ = halfD + player.radius - Math.abs(dz);

      if (overlapX > 0 && overlapZ > 0) {
        // Is Godzilla above the roof (standing or landing on top)?
        if (prevY >= topY - 1.25 && player.y <= topY + 0.4 && player.vy <= 0) {
          if (topY > supportY) {
            supportY = topY;
            supportBuilding = b;
          }
          continue;
        }

        // Already standing cleanly on top of this building
        if (player.y >= topY - 0.5) {
          if (topY > supportY) {
            supportY = topY;
            supportBuilding = b;
          }
          continue;
        }

        // Side wall contact!
        let nx = 0;
        let nz = 0;
        if (overlapX < overlapZ) {
          nx = dx >= 0 ? 1 : -1;
          player.x = b.x + nx * (halfW + player.radius);
        } else {
          nz = dz >= 0 ? 1 : -1;
          player.z = b.z + nz * (halfD + player.radius);
        }

        // Attach to climb on ANY ride (wall-riding a skyscraper on a skateboard/bulldozer/pogo is ridiculous fun!)
        const pushingIntoWall = wishX * (-nx) + wishZ * (-nz) > 0.35;
        if (!recoiling && activeSuper !== "spin" && pushingIntoWall && topY > 2.5) {
          respond("climb");
          skill("climb");
          if (window.poki) window.poki.milestone("controls", "wall", "climbed");
          player.climbing = true;
          player.climbBuilding = b;
          player.climbNormalX = nx;
          player.climbNormalZ = nz;
          player.vx = 0;
          player.vz = 0;
          player.vy = 0;
          player.grounded = false;
          player.y = Math.max(0.4, Math.min(player.y, topY - 1.5));
          audio.playClimbTap();
          return;
        }
      }
    }

    // Ground / Roof landing resolution
    if (player.y <= supportY + 0.05) {
      const impactVy = player.vy;
      const wasAirborne = !player.grounded;
      player.y = supportY;
      player.vy = 0;
      player.grounded = true;
      player.standingBuilding = supportBuilding;

      if (wasAirborne && activeSuper === "spin") {
        player.vx = player.vz = 0;
        const yaw = spinYaw(spinElapsed);
        spinLandingYaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        superTimer = SLAM_RECOVERY;
        tailImpact(true);
        return;
      }
      if (wasAirborne && supportBuilding) skill("roof");
      if (wasAirborne && impactVy < -6) {
        player.squashY = 0.62;
        player.squashXZ = 1.36;
        const fallHeight = player.airbornePeakY - player.y;
        // ROOFTOP STOMP!! Destroy top layer of the building we landed on!
        if (supportBuilding && !supportBuilding.flattened && (fallHeight > 1.2 || player.stompQueued || impactVy < -10)) {
          const topIdx = supportBuilding.layers.length - 1;
          const res = world.destroyBuildingLayer(supportBuilding, topIdx);
          if (res) {
            skill("roof", true);
            if (player.stompQueued) skill("dive", true);
            onLayerDestroyed(res, true);
            enemies.launchEnemiesInSphere(
              player.x, player.y + 0.5, player.z, 6, 4,
              Math.sin(player.facing), Math.cos(player.facing), onSuperEnemyHit, true
            );
            // Juicy stomp bounce!
            if (!res.flattenedNow) {
              player.grounded = false;
              player.vy = keys.Space ? 17.5 : 8.5;
              player.airbornePeakY = player.y;
            }
          }
        } else {
          // Street, Bridge, or Lake landing!
          const inLake = world.isInWater(player.x, player.z);
          const pogoLand = activeRide === "pogo";
          if (player.stompQueued && !bridgeSample && !inLake) {
            // Actual ground contact is separate from a damaging dive or direct jab.
            if (window.poki) window.poki.milestone("dive", "ground", "landed");
            let struck = enemies.launchEnemiesInSphere(player.x, player.y+1, player.z, 5, 2,
              0, 0, onSuperEnemyHit);
            if (supportY < 2) for (const car of world.cars) {
              if (!car.alive || Math.hypot(car.x-player.x, car.z-player.z) > 5) continue;
              smashCarWithJuice(car, false, "dive");
              struck = true;
            }
            if (struck) skill("dive", true);
            spawnDustPuffs(player.x, player.y+.3, player.z, 5, 2, 1.5);
          }
          if (bridgeSample && (player.stompQueued || fallHeight > 3.5 || pogoLand)) {
            smashPropWithJuice(bridgeSample.prop);
            if (player.stompQueued && bridgeSample.prop.destroyed) skill("dive", true);
          } else if (inLake) {
            spawnWaterSplash(player.x, player.y, player.z, true);
          } else {
            audio.playStep(true);
            camShake = Math.max(camShake, player.stompQueued || pogoLand ? 0.95 : 0.45);
            spawnShockwave(player.x, player.y, player.z, player.stompQueued || pogoLand ? 9.0 : 5.0, pogoLand ? 0x4ade80 : 0xfef08a);
            spawnDebrisBurst(player.x, player.y + 0.3, player.z, 10, [0xcbd5e1, 0xfef08a], 1.6, 10, [0.3, 0.65]);
          }
          if (pogoLand) {
            // Mega Pogo auto-bounces super high & crushes nearby cars!
            for (let cIdx = 0; cIdx < world.cars.length; cIdx++) {
              const car = world.cars[cIdx];
              if (car.alive && Math.hypot(car.x - player.x, car.z - player.z) < 8.5) smashCarWithJuice(car);
            }
            player.grounded = false;
            player.vy = 29;
            player.airbornePeakY = player.y;
            audio.playJump();
          }
        }
        player.stompQueued = false;
      } else if (activeSuper !== "spin" && activeRide === "pogo") {
        // Keep pogo hopping continuously on ground!
        player.grounded = false;
        player.vy = 26;
        player.airbornePeakY = player.y;
        audio.playJump();
      }
    } else {
      // Walked off a roof edge -> start falling!
      if (player.grounded && player.y > supportY + 0.12) {
        player.grounded = false;
        player.standingBuilding = null;
        player.airbornePeakY = player.y;
      }
    }

    // Stomp / crush cars (on streets OR up on bridges!), trees, and city props!
    if (player.y < 5.0) {
      for (let i = 0; i < world.cars.length; i++) {
        const car = world.cars[i];
        if (!car.alive) continue;
        if (Math.hypot(car.x - player.x, car.z - player.z) < car.radius + player.radius + 0.35 && Math.abs(player.y - car.mesh.position.y) < 2.4) {
          smashCarWithJuice(car);
        }
      }
    }
    if (player.y < 2.2) {
      for (let i = 0; i < world.activeTrees.length; i++) {
        const tree = world.activeTrees[i];
        if (tree.destroyed) continue;
        if (Math.hypot(tree.x - player.x, tree.z - player.z) < tree.radius + player.radius + 0.2) {
          smashTreeWithJuice(tree);
        }
      }
      for (let i = 0; i < world.activeProps.length; i++) {
        const prop = world.activeProps[i];
        if (prop.destroyed || (prop.kind === "bridge" && activeRide !== "bulldozer")) continue;
        if (Math.hypot(prop.x - player.x, prop.z - player.z) < prop.radius + player.radius + 0.25) {
          smashPropWithJuice(prop);
        }
      }
      // Pick up rotating street Rides!
      for (let i = 0; i < world.activeRides.length; i++) {
        const ride = world.activeRides[i];
        if (ride.collected) continue;
        if (Math.hypot(ride.x - player.x, ride.z - player.z) < 3.0) {
          if (world.collectRide(ride)) equipRide(ride.kind);
        }
      }
    } else if (activeSuper !== "spin" && player.y >= 2.2 && player.y < 9.5) {
      // Jumping into or stomping a street overpass bridge smashes it!
      for (let i = 0; i < world.activeProps.length; i++) {
        const prop = world.activeProps[i];
        if (prop.destroyed || prop.kind !== "bridge") continue;
        if (Math.hypot(prop.x - player.x, prop.z - player.z) < prop.radius + player.radius) {
          smashPropWithJuice(prop);
        }
      }
    }
  }

  // --- Godzilla Juicy Procedural Animation (Unique Pose for Every Ride & Action!) ---

  function animateGodzilla(dt, time) {
    // Spring squash & stretch back toward (1, 1)
    player.squashY += (1 - player.squashY) * Math.min(1, 14 * dt);
    player.squashXZ += (1 - player.squashXZ) * Math.min(1, 14 * dt);

    zilla.root.position.set(player.x, player.y, player.z);
    zilla.root.rotation.y = player.facing;
    zilla.root.rotation.order = "YXZ";
    zilla.root.rotation.x = 0;
    zilla.bodyPivot.scale.set(player.squashXZ, player.squashY, player.squashXZ);

    // Reset ride-specific offsets cleanly before applying active pose
    zilla.bodyPivot.position.y = 0;
    zilla.headPivot.rotation.x = 0;
    zilla.headPivot.rotation.y = 0;
    zilla.leftArm.position.y = zilla.rightArm.position.y = .72;
    zilla.leftArm.rotation.z = 0;
    zilla.rightArm.rotation.z = 0;
    zilla.rideMounts.skateboard.rotation.set(0, 0, 0);
    zilla.rideMounts.skateboard.position.set(0, 0.25, 0.1);
    zilla.rideMounts.pogo.rotation.set(0, 0, 0);
    zilla.rideMounts.pogo.scale.set(1, 1, 1);
    zilla.rideMounts.bulldozer.rotation.set(0, 0, 0);
    zilla.rideMounts.bulldozer.position.set(0, 0.2, 0.35);

    const horizSpeed = Math.hypot(player.vx, player.vz);
    const moving = horizSpeed > 1.0;

    if (player.climbing) {
      // Hilarious vertical wall-riding poses when climbing on a Ride!
      if (activeRide === "skateboard") {
        zilla.rideMounts.skateboard.rotation.x = -Math.PI * 0.48;
        zilla.rideMounts.skateboard.position.set(0, 1.8, 0.95);
        if (player.climbMoving && Math.random() < 0.45) {
          spawnDebrisBurst(player.x, player.y + 1.4, player.z, 2, [0xfacc15, 0xf97316], 0.4, 5, [0.16, 0.28]);
        }
      } else if (activeRide === "bulldozer") {
        zilla.rideMounts.bulldozer.rotation.x = -Math.PI * 0.42;
        zilla.rideMounts.bulldozer.position.set(0, 1.4, 0.9);
      } else if (activeRide === "pogo") {
        zilla.rideMounts.pogo.rotation.x = -0.35;
      }

      if (player.climbMoving) {
        player.climbPhase += dt * (activeRide ? 16.5 : 13.5);
        const w = Math.sin(player.climbPhase);
        zilla.torsoGroup.position.y = 2.55 + Math.abs(Math.cos(player.climbPhase)) * 0.14;
        zilla.torsoGroup.rotation.x = 0.04;
        zilla.torsoGroup.rotation.y *= 0.8;
        zilla.torsoGroup.rotation.z = w * 0.09;
        zilla.leftArm.rotation.x = -1.45 + w * 0.45;
        zilla.rightArm.rotation.x = -1.45 - w * 0.45;
        zilla.leftLeg.rotation.x = -0.35 - w * 0.42;
        zilla.rightLeg.rotation.x = -0.35 + w * 0.42;
      } else {
        // Steady wall-cling idle pose
        const breath = Math.sin(time * 3.5);
        zilla.torsoGroup.position.y = 2.55 + breath * 0.06;
        zilla.torsoGroup.rotation.x = 0.04;
        zilla.torsoGroup.rotation.y *= 0.8;
        zilla.torsoGroup.rotation.z *= 0.82;
        zilla.leftArm.rotation.x += (-1.35 - zilla.leftArm.rotation.x) * Math.min(1, 14 * dt);
        zilla.rightArm.rotation.x += (-1.35 - zilla.rightArm.rotation.x) * Math.min(1, 14 * dt);
        zilla.leftLeg.rotation.x += (-0.28 - zilla.leftLeg.rotation.x) * Math.min(1, 14 * dt);
        zilla.rightLeg.rotation.x += (-0.28 - zilla.rightLeg.rotation.x) * Math.min(1, 14 * dt);
      }
    } else if (activeRide === "skateboard") {
      // 🛹 SKATEBOARD ANIMATION: Sideways surfer/skater crouch, balance arms, kick-push & mid-air Ollie flip!
      zilla.bodyPivot.position.y = 0.42;
      const carve = Math.sin(time * 5.2) * (moving ? 0.14 : 0.04);
      zilla.torsoGroup.position.y = 2.42 + Math.sin(time * 8) * 0.06;
      zilla.torsoGroup.rotation.y = 0.62; // sideways board stance
      zilla.torsoGroup.rotation.x = moving ? 0.18 : 0.08;
      zilla.torsoGroup.rotation.z = carve;
      zilla.headPivot.rotation.y = -0.52; // look forward down the street!

      // Outstretched surfer balance arms
      zilla.leftArm.rotation.x = -0.35 + carve;
      zilla.leftArm.rotation.z = -0.85;
      zilla.rightArm.rotation.x = -0.65 - carve;
      zilla.rightArm.rotation.z = 0.85;

      if (!player.grounded) {
        // Sick mid-air Ollie nose-up + kickflip spin!
        const flip = Math.max(0, player.vy * 0.03);
        zilla.rideMounts.skateboard.rotation.x = -0.38 - flip;
        zilla.rideMounts.skateboard.rotation.z = Math.sin(time * 18) * 0.45;
        zilla.leftLeg.rotation.x = -0.55;
        zilla.rightLeg.rotation.x = -0.35;
      } else if (moving) {
        // Periodic skater kick-push with back leg!
        const pushCycle = Math.sin(time * 6.5);
        zilla.leftLeg.rotation.x = pushCycle > 0.35 ? (pushCycle - 0.35) * 1.15 : -0.15;
        zilla.rightLeg.rotation.x = -0.18;
        zilla.rideMounts.skateboard.rotation.z = carve * 0.7;
      } else {
        zilla.leftLeg.rotation.x = -0.15;
        zilla.rightLeg.rotation.x = -0.15;
      }
    } else if (activeRide === "jetpack") {
      // 🚀 JETPACK ANIMATION: Heroic rocket-flight lean, arms swept back, kicking feet in the air!
      const thrusting = keys.Space || jumpBtnHeld;
      if (!player.grounded || thrusting) {
        const hover = Math.sin(time * 12) * 0.12;
        zilla.torsoGroup.position.y = 2.6 + hover;
        zilla.torsoGroup.rotation.y *= 0.8;
        zilla.torsoGroup.rotation.x = thrusting ? 0.42 : 0.22;
        zilla.torsoGroup.rotation.z = Math.sin(time * 7) * 0.08;
        zilla.headPivot.rotation.x = -0.25;
        // Arms swept back like a flying rocket superhero!
        zilla.leftArm.rotation.x = 0.75 + Math.sin(time * 14) * 0.12;
        zilla.leftArm.rotation.z = -0.45;
        zilla.rightArm.rotation.x = 0.75 - Math.sin(time * 14) * 0.12;
        zilla.rightArm.rotation.z = 0.45;
        // Excited dangling/fluttering legs
        zilla.leftLeg.rotation.x = 0.52 + Math.sin(time * 16) * 0.22;
        zilla.rightLeg.rotation.x = 0.52 - Math.sin(time * 16) * 0.22;
      } else {
        // Walking with jetpack strapped on
        player.walkPhase += dt * (moving ? 9.5 : 0);
        const s = moving ? Math.sin(player.walkPhase) : 0;
        zilla.torsoGroup.position.y = 2.55 + Math.abs(s) * 0.16;
        zilla.torsoGroup.rotation.x = moving ? 0.16 : 0.06;
        zilla.torsoGroup.rotation.z = s * 0.08;
        zilla.leftLeg.rotation.x = s * 0.65;
        zilla.rightLeg.rotation.x = -s * 0.65;
        zilla.leftArm.rotation.x = -s * 0.4 - 0.15;
        zilla.rightArm.rotation.x = s * 0.4 - 0.15;
      }
    } else if (activeRide === "pogo") {
      // 🦘 MEGA POGO ANIMATION: Perched high ON TOP of the giant pogo stick, gripping red handlebar!
      zilla.bodyPivot.position.y = 1.45;
      const springStretch = Math.max(0.72, Math.min(1.25, 1 + player.vy * 0.012));
      zilla.rideMounts.pogo.scale.set(1 / Math.sqrt(springStretch), springStretch, 1 / Math.sqrt(springStretch));
      zilla.torsoGroup.position.y = 2.65;
      zilla.torsoGroup.rotation.y *= 0.8;
      zilla.torsoGroup.rotation.x = Math.max(-0.22, Math.min(0.28, -player.vy * 0.01));
      zilla.torsoGroup.rotation.z = Math.sin(time * 9) * 0.07;
      // Both hands gripping the wide red pogo handlebar clearly in front!
      zilla.leftArm.rotation.x = -1.32;
      zilla.leftArm.rotation.z = 0.12;
      zilla.rightArm.rotation.x = -1.32;
      zilla.rightArm.rotation.z = -0.12;
      // Both legs perched cleanly on the foot pegs!
      const tuck = player.vy > 0 ? -0.45 : -0.18;
      zilla.leftLeg.rotation.x = tuck;
      zilla.rightLeg.rotation.x = tuck;
    } else if (activeRide === "bulldozer") {
      // 🚜 BULLDOZER ANIMATION: Heavy vibrating engine rumble, leaning forward, pumping fists!
      const rumble = Math.sin(time * 38) * 0.04;
      zilla.bodyPivot.position.y = 0.48 + rumble;
      zilla.rideMounts.bulldozer.position.y = -.43 - rumble;
      zilla.torsoGroup.position.y = 2.55 + Math.abs(rumble) * 1.5;
      zilla.torsoGroup.rotation.y *= 0.8;
      zilla.torsoGroup.rotation.x = moving ? 0.24 : 0.12;
      zilla.torsoGroup.rotation.z = Math.sin(time * 12) * (moving ? 0.09 : 0.02);
      // Driving / hyping fists pumping!
      const pump = moving ? Math.sin(time * 13) * 0.45 : Math.sin(time * 4) * 0.12;
      zilla.leftArm.rotation.x = -1.15 + pump;
      zilla.rightArm.rotation.x = -1.15 - pump;
      zilla.leftLeg.rotation.x = -0.2;
      zilla.rightLeg.rotation.x = -0.2;
    } else if (!player.grounded) {
      if (player.stompQueued) {
        // 💥 DIVE-STOMP METEOR POSE: Both fists raised overhead, knees tucked for slam!
        zilla.torsoGroup.rotation.x = 0.35;
        zilla.torsoGroup.rotation.y *= 0.8;
        zilla.torsoGroup.rotation.z = 0;
        zilla.leftArm.rotation.x = -2.55;
        zilla.rightArm.rotation.x = -2.55;
        zilla.leftArm.rotation.z = -0.25;
        zilla.rightArm.rotation.z = 0.25;
        zilla.leftLeg.rotation.x = -0.75;
        zilla.rightLeg.rotation.x = -0.75;
      } else {
        // Dynamic airborne jump pose
        const jumpTilt = Math.max(-0.35, Math.min(0.45, -player.vy * 0.015));
        zilla.torsoGroup.rotation.x = jumpTilt;
        zilla.torsoGroup.rotation.y *= 0.8;
        zilla.torsoGroup.rotation.z = 0;
        zilla.leftLeg.rotation.x = 0.45;
        zilla.rightLeg.rotation.x = -0.35;
        zilla.leftArm.rotation.x = -1.1;
        zilla.rightArm.rotation.x = -1.1;
      }
    } else if (moving) {
      // Heavy cartoon kaiju stomp-walk!
      player.walkPhase += dt * (7.5 + horizSpeed * 0.25);
      const s = Math.sin(player.walkPhase);
      const c = Math.cos(player.walkPhase);

      if (Math.sign(s) !== player.stepSign && Math.abs(s) > 0.25) {
        player.stepSign = Math.sign(s);
        if (world.isInWater(player.x, player.z)) {
          spawnWaterSplash(player.x, player.y, player.z, false);
        } else {
          audio.playStep(false);
          spawnDustPuffs(player.x, player.y + 0.2, player.z, 3, 0.7, 0.9, 0xe2e8f0);
          spawnDebrisBurst(player.x, player.y + 0.15, player.z, 3, [0xe2e8f0, 0xcbd5e1], 0.9, 4.5, [0.22, 0.4]);
        }
      }

      zilla.leftLeg.rotation.x = s * 0.72;
      zilla.rightLeg.rotation.x = -s * 0.72;
      zilla.leftArm.rotation.x = -s * 0.42 - 0.15;
      zilla.rightArm.rotation.x = s * 0.42 - 0.15;
      zilla.torsoGroup.position.y = 2.55 + Math.abs(c) * 0.26;
      zilla.torsoGroup.rotation.y *= 0.8;
      zilla.torsoGroup.rotation.z = s * 0.1;
      zilla.torsoGroup.rotation.x = 0.08;
    } else {
      // Expressive idle breathing + curious head look-around
      const breath = Math.sin(time * 3.5);
      zilla.torsoGroup.position.y = 2.55 + breath * 0.08;
      zilla.torsoGroup.rotation.x = 0;
      zilla.torsoGroup.rotation.y *= 0.8;
      zilla.torsoGroup.rotation.z = 0;
      zilla.headPivot.rotation.y = Math.sin(time * 1.4) * 0.22;
      zilla.leftLeg.rotation.x *= 0.85;
      zilla.rightLeg.rotation.x *= 0.85;
      zilla.leftArm.rotation.x = -0.15 + breath * 0.06;
      zilla.rightArm.rotation.x = -0.15 - breath * 0.06;
    }

    // ☢️ ATOMIC BREATH POWER STANCE OVERRIDE!
    if (activeSuper === "beam") {
      const vibrate = Math.sin(time * 48) * 0.05;
      zilla.torsoGroup.rotation.x = -0.18 + vibrate;
      zilla.torsoGroup.rotation.y = 0;
      zilla.headPivot.rotation.x = 0.16;
      zilla.headPivot.rotation.y = 0;
      zilla.leftArm.rotation.x = 0.65;
      zilla.leftArm.rotation.z = -0.55;
      zilla.rightArm.rotation.x = 0.65;
      zilla.rightArm.rotation.z = 0.55;
    }

    // Punch haymaker animation override!
    if (player.punchTimer > 0) {
      const p = 1 - player.punchTimer / 0.22;
      const swing = Math.sin(p * Math.PI);
      zilla.torsoGroup.rotation.y = player.punchSide * swing * 0.75;
      if (player.punchSide > 0) {
        zilla.rightArm.rotation.x = -1.65 * swing;
        zilla.rightArm.rotation.z = 0;
        zilla.rightArm.position.z = 0.35 + swing * 0.95;
        zilla.leftArm.position.z = 0.35;
      } else {
        zilla.leftArm.rotation.x = -1.65 * swing;
        zilla.leftArm.rotation.z = 0;
        zilla.leftArm.position.z = 0.35 + swing * 0.95;
        zilla.rightArm.position.z = 0.35;
      }
      zilla.slashMesh.visible = p > 0.15 && p < 0.85;
      zilla.slashMesh.scale.setScalar(0.85 + p * 0.55);
      zilla.slashMesh.rotation.z = player.punchSide * (p * 1.4 - 0.6);
      zilla.slashMesh.material.opacity = (1 - p) * 0.95;
    } else {
      zilla.leftArm.position.z = 0.35;
      zilla.rightArm.position.z = 0.35;
      zilla.slashMesh.visible = false;
    }

    // Expressive jaw snap & tail wag!
    const roaring = player.roarTimer > 0 || superTimer > 0 || (activeRide === "bulldozer" && moving);
    zilla.jawPivot.rotation.x = superTimer > 0 ? 0.82 : roaring ? 0.58 : 0.06 + Math.sin(time * 4) * 0.04;
    const tailWave = time * (activeRide === "skateboard" ? 12 : moving ? 9 : 3.5);
    zilla.tail1.rotation.y = Math.sin(tailWave) * 0.26;
    zilla.tail2.rotation.y = Math.sin(tailWave - 0.9) * 0.34;
    zilla.tail3.rotation.y = Math.sin(tailWave - 1.8) * 0.42;

    zilla.tailArc.visible = false;
    zilla.tail1.scale.z = zilla.updateAppearance(powers,dt,titanTier);
    if (player.recoil > 0 || (player.flinch > 0 && !activeSuper && player.punchTimer <= 0 && player.whipTimer <= 0)) {
      const t = 1 - (player.recoil || player.flinch)/recoilDuration;
      const bend = Math.sin(Math.PI*Math.sqrt(t)) * (gentleKO.matches ? .45 : 1);
      const back = -player.recoilX*Math.sin(player.facing) - player.recoilZ*Math.cos(player.facing);
      const side = player.recoilX*Math.cos(player.facing) - player.recoilZ*Math.sin(player.facing);
      zilla.torsoGroup.rotation.set(-.68*back*bend, .25*side*bend, -.65*side*bend);
      zilla.headPivot.rotation.x = -.32*bend;
      zilla.jawPivot.rotation.x = .72*bend;
      zilla.leftArm.rotation.set(-1.15*bend,0,-.95*bend);
      zilla.rightArm.rotation.set(-1.15*bend,0,.95*bend);
      zilla.leftLeg.rotation.x = -.91*bend;
      zilla.rightLeg.rotation.x = .58*bend;
      zilla.tail1.rotation.x = .51*bend;
      zilla.tail2.rotation.x = zilla.tail3.rotation.x = .24*bend;
    } else if (activeSuper === "roll") {
      const spin = (SUPER_DURATION - superTimer) * ROLL_SPEED / 2;
      zilla.root.rotation.x = spin;
      zilla.root.position.y += 2.05 * (1 - Math.cos(spin));
      zilla.bodyPivot.position.y = 0;
      zilla.torsoGroup.rotation.set(0.48, 0, 0);
      zilla.headPivot.rotation.set(0.63, 0, 0);
      zilla.jawPivot.rotation.x = 0.05;
      zilla.leftArm.rotation.x = zilla.rightArm.rotation.x = -1;
      zilla.leftLeg.rotation.x = zilla.rightLeg.rotation.x = 0.95;
      zilla.tail1.rotation.set(-0.65, 0, 0);
      zilla.tail2.rotation.set(-0.95, 0, 0);
      zilla.tail3.rotation.set(-0.7, 0, 0);
    } else {
      zilla.tail1.rotation.x = zilla.tail2.rotation.x = zilla.tail3.rotation.x = 0;
      if (activeSuper === "spin" || player.whipTimer > 0) animateTailAttack();
    }
  }

  function spinYaw(elapsed) {
    const t = elapsed / SPIN_AIR_TIME;
    // Build speed on the ascent, then hold top speed through the descent.
    const rotations = t < 0.6 ? t * (0.8 + 4 * t) : 1.92 + (t - 0.6) * 5.2;
    return rotations * (SPIN_TURNS / 4) * Math.PI * 2;
  }

  function animateTailAttack() {
    const aerial = activeSuper === "spin";
    const landed = aerial && player.grounded;
    const progress = aerial ? Math.min(1, spinElapsed / SPIN_AIR_TIME) : 1 - player.whipTimer / WHIP_DURATION;
    // Wind up, whip the tip through the front at mid-swing, then face back
    // down the street. Only the visual rig turns, never the input or camera.
    const turn = progress * progress * (3 - 2 * progress);
    const wind = Math.sin(progress * Math.PI * 2);
    const extend = landed ? 0 : aerial ? Math.min(1, progress * 6) : Math.sin(progress * Math.PI);
    const yaw = aerial ? spinYaw(spinElapsed) : Math.PI * 2 * (turn - wind * 0.055);
    const recoil = landed ? superTimer / SLAM_RECOVERY : 0;
    zilla.root.rotation.y += landed ? spinLandingYaw * recoil * recoil : yaw;
    zilla.bodyPivot.position.y = 0;
    zilla.torsoGroup.rotation.set(landed ? 0.35 * recoil : 0.12 * extend, 0, -0.18 * extend);
    zilla.headPivot.rotation.set(-0.1 * extend, -wind * 0.45, 0);
    zilla.leftArm.rotation.set(-0.6 - extend, 0, -extend * 0.8);
    zilla.rightArm.rotation.set(-0.6 - extend, 0, extend * 0.8);
    zilla.leftLeg.rotation.x = aerial ? -0.95 * extend : -0.2 * extend;
    zilla.rightLeg.rotation.x = aerial ? 0.72 * extend : 0.2 * extend;
    const rangeScale = aerial ? 1 : whipRadius(powers[1]) / BASE_WHIP_RADIUS;
    const restLength = zilla.tail1.scale.z;
    zilla.tail1.scale.z += extend * ((aerial ? Math.max(restLength,1.54) : 1.22*rangeScale) - restLength);
    zilla.tail1.rotation.set(-0.12 * extend, -wind * 0.35, 0);
    zilla.tail2.rotation.set(0.16 * extend, -wind * 0.24, 0);
    zilla.tail3.rotation.set(0.14 * extend, -wind * 0.2, 0);
    const arc = zilla.tailArc;
    arc.visible = !landed && (aerial || extend > 0.24);
    arc.scale.setScalar(aerial ? 1.32 : rangeScale);
    arc.material.color.setHex(aerial ? 0x38e8ff : 0xc1ff5a);
    arc.material.opacity = aerial ? 0.8 : extend * 0.9;
    arc.rotation.y = -wind * 0.5;
  }

  function updateFX(dt) {
    let debrisDirty = false;
    for (let i = 0; i < DEBRIS_MAX; i++) {
      const p = debrisPool[i];
      if (!p.active) continue;
      debrisDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        debrisInstMesh.setMatrixAt(i, _zeroMatrix);
        continue;
      }
      p.vy -= 38 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < p.size * 0.5 + 0.2) {
        p.y = p.size * 0.5 + 0.2;
        p.vy = -p.vy * 0.42;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
      p.ax += p.rx * dt;
      p.ay += p.ry * dt;
      p.az += p.rz * dt;
      const fade = Math.min(1, (p.life / p.maxLife) * 2.2);
      _instDummy.position.set(p.x, p.y, p.z);
      _instDummy.rotation.set(p.ax, p.ay, p.az);
      _instDummy.scale.setScalar(p.size * fade);
      _instDummy.updateMatrix();
      debrisInstMesh.setMatrixAt(i, _instDummy.matrix);
    }
    if (debrisDirty) debrisInstMesh.instanceMatrix.needsUpdate = true;

    let ringDirty = false;
    for (let i = 0; i < RING_MAX; i++) {
      const sw = shockwaves[i];
      if (!sw.active) continue;
      ringDirty = true;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        ringInstMesh.setMatrixAt(i, _zeroMatrix);
        continue;
      }
      const t = 1 - sw.life / sw.maxLife;
      const radius = 0.6 + t * sw.maxRadius;
      _instDummy.position.set(sw.x, sw.y, sw.z);
      _instDummy.rotation.set(0, 0, 0);
      _instDummy.scale.set(radius, 1, radius);
      _instDummy.updateMatrix();
      ringInstMesh.setMatrixAt(i, _instDummy.matrix);
    }
    if (ringDirty) ringInstMesh.instanceMatrix.needsUpdate = true;

    let dustDirty = false;
    for (let i = 0; i < DUST_MAX; i++) {
      const d = dustPool[i];
      if (!d.active) continue;
      dustDirty = true;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        dustInstMesh.setMatrixAt(i, _zeroMatrix);
        continue;
      }
      const t = 1 - d.life / d.maxLife;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.vx *= 0.92;
      d.vz *= 0.92;
      d.rx += 2.5 * dt;
      d.ry += 3.0 * dt;
      // Billow up then shrink cleanly away at end of life
      const s = (d.startSize + (d.endSize - d.startSize) * t) * Math.min(1, (1 - t) * 2.2);
      _instDummy.position.set(d.x, d.y, d.z);
      _instDummy.rotation.set(d.rx, d.ry, 0);
      _instDummy.scale.setScalar(Math.max(0.01, s));
      _instDummy.updateMatrix();
      dustInstMesh.setMatrixAt(i, _instDummy.matrix);
    }
    if (dustDirty) dustInstMesh.instanceMatrix.needsUpdate = true;

    // Dive-stomp speed puff trail!
    if (player.stompQueued && !player.grounded && Math.random() < 0.65) {
      spawnDustPuffs(player.x, player.y + 1.0, player.z, 2, 0.8, 1.1, 0xfef08a);
    }
  }

  // Ray-segment (t in [0, 1]) vs AABB slab intersection. Returns entry t or null.
  function segmentIntersectsAABB(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ) {
    let tmin = 0;
    let tmax = 1;

    if (Math.abs(dx) < 1e-6) {
      if (ox < minX || ox > maxX) return null;
    } else {
      let t1 = (minX - ox) / dx;
      let t2 = (maxX - ox) / dx;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }

    if (Math.abs(dy) < 1e-6) {
      if (oy < minY || oy > maxY) return null;
    } else {
      let t1 = (minY - oy) / dy;
      let t2 = (maxY - oy) / dy;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }

    if (Math.abs(dz) < 1e-6) {
      if (oz < minZ || oz > maxZ) return null;
    } else {
      let t1 = (minZ - oz) / dz;
      let t2 = (maxZ - oz) / dz;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }

    return tmin;
  }

  function setBuildingOccluded(building, occluded) {
    if (Boolean(building._occluded) === occluded) return;
    building._occluded = occluded;
    const meshMat = occluded ? VoxelToon.getOccludedToonMaterial() : VoxelToon.getToonVertexMaterial();
    const edgeMat = occluded ? VoxelToon.getOccludedEdgeMaterial() : VoxelToon.getEdgeLineMaterial();
    for (let i = 0; i < building.layers.length; i++) {
      const grp = building.layers[i].mesh;
      for (let c = 0; c < grp.children.length; c++) {
        const child = grp.children[c];
        if (child.isLineSegments) child.material = edgeMat;
        else if (child.isMesh) child.material = meshMat;
      }
    }
  }

  let currentCamDist = 20.5;

  // --- Smooth 24-Hour Day & Night Cycle (Morning -> Noon -> Afternoon -> Sunset -> Night -> Midnight -> Dawn) ---
  const DAY_CYCLE_SECONDS = 150; // 2.5 minutes per full 24h cycle
  let dayPhase = 0.25; // Starts at bright Noon-ish morning!
  const DAY_KEYFRAMES = [
    // t, top, mid, bot, fog, sunCol, sunInt, hemiSky, hemiInt, cloudCol, stars
    { t: 0.0,  top: 0x090d24, mid: 0x1e1b4b, bot: 0x312e81, fog: 0x1e1b4b, sunCol: 0x93c5fd, sunInt: 0.42, hemiSky: 0x6366f1, hemiInt: 0.38, cloud: 0x475569, stars: 0.95 }, // Midnight
    { t: 0.14, top: 0x1e3a8a, mid: 0xec4899, bot: 0xfed7aa, fog: 0xf9a8d4, sunCol: 0xfdba74, sunInt: 0.68, hemiSky: 0xfbcfe8, hemiInt: 0.44, cloud: 0xfde68a, stars: 0.15 }, // Dawn
    { t: 0.24, top: 0x0369a1, mid: 0x0ea5e9, bot: 0x93c5fd, fog: 0x7cb9e8, sunCol: 0xfff1d6, sunInt: 0.82, hemiSky: 0x93c5fd, hemiInt: 0.45, cloud: 0xffffff, stars: 0.0  }, // Morning / Noon
    { t: 0.45, top: 0x0284c7, mid: 0x38bdf8, bot: 0xbae6fd, fog: 0x7cb9e8, sunCol: 0xfffbeb, sunInt: 0.85, hemiSky: 0x93c5fd, hemiInt: 0.46, cloud: 0xffffff, stars: 0.0  }, // High Noon
    { t: 0.60, top: 0x1d4ed8, mid: 0xf97316, bot: 0xfde68a, fog: 0xfdba74, sunCol: 0xfb923c, sunInt: 0.78, hemiSky: 0xfed7aa, hemiInt: 0.44, cloud: 0xffedd5, stars: 0.05 }, // Golden Afternoon / Sunset
    { t: 0.74, top: 0x0f172a, mid: 0x312e81, bot: 0x4c1d95, fog: 0x2e1065, sunCol: 0xa5b4fc, sunInt: 0.48, hemiSky: 0x818cf8, hemiInt: 0.40, cloud: 0x64748b, stars: 0.75 }, // Nightfall
    { t: 1.0,  top: 0x090d24, mid: 0x1e1b4b, bot: 0x312e81, fog: 0x1e1b4b, sunCol: 0x93c5fd, sunInt: 0.42, hemiSky: 0x6366f1, hemiInt: 0.38, cloud: 0x475569, stars: 0.95 }, // Midnight wrap
  ];
  const _cA = new THREE.Color();
  const _cB = new THREE.Color();

  function lerpHexColor(targetColor, hexA, hexB, alpha) {
    _cA.setHex(hexA);
    _cB.setHex(hexB);
    targetColor.copy(_cA).lerp(_cB, alpha);
  }

  function updateDayNightCycle(dt) {
    dayPhase = (dayPhase + dt / DAY_CYCLE_SECONDS) % 1.0;

    // Find surrounding keyframes
    let a = DAY_KEYFRAMES[0];
    let b = DAY_KEYFRAMES[DAY_KEYFRAMES.length - 1];
    for (let i = 0; i < DAY_KEYFRAMES.length - 1; i++) {
      if (dayPhase >= DAY_KEYFRAMES[i].t && dayPhase <= DAY_KEYFRAMES[i + 1].t) {
        a = DAY_KEYFRAMES[i];
        b = DAY_KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, b.t - a.t);
    const k = (dayPhase - a.t) / span;

    lerpHexColor(sky.skyMat.uniforms.topColor.value, a.top, b.top, k);
    lerpHexColor(sky.skyMat.uniforms.midColor.value, a.mid, b.mid, k);
    lerpHexColor(sky.skyMat.uniforms.bottomColor.value, a.bot, b.bot, k);
    lerpHexColor(scene.fog.color, a.fog, b.fog, k);
    scene.background.copy(scene.fog.color);
    lerpHexColor(sunLight.color, a.sunCol, b.sunCol, k);
    sunLight.intensity = a.sunInt + (b.sunInt - a.sunInt) * k;
    lerpHexColor(hemiLight.color, a.hemiSky, b.hemiSky, k);
    hemiLight.intensity = a.hemiInt + (b.hemiInt - a.hemiInt) * k;
    lerpHexColor(sky.cloudMat.color, a.cloud, b.cloud, k);
    sky.starsMat.opacity = a.stars + (b.stars - a.stars) * k;

    // Arc Sun & Moon cleanly across the sky dome! (dayPhase 0.35 = Sun high overhead, 0.85 = Moon high)
    const sunAngle = (dayPhase - 0.12) * Math.PI * 2;
    const sunX = Math.cos(sunAngle) * 165;
    const sunY = Math.sin(sunAngle) * 155;
    sky.sunMesh.position.set(sunX, sunY, -110);
    sky.sunMesh.lookAt(0, 0, 0);
    sky.sunMesh.visible = sunY > -20;

    sky.moonMesh.position.set(-sunX, -sunY, -110);
    sky.moonMesh.lookAt(0, 0, 0);
    sky.moonMesh.visible = -sunY > -20;

    // Keep directional shadow light snapped to 2-unit grid increments so shadow texels NEVER shimmer or flicker!
    const snapX = Math.round(player.x * 0.5) * 2;
    const snapY = Math.round(player.y * 0.5) * 2;
    const snapZ = Math.round(player.z * 0.5) * 2;
    const lightX = Math.round((sunY >= 0 ? sunX * 0.24 : -sunX * 0.24) * 2) * 0.5;
    const lightY = Math.round(Math.max(24, Math.abs(sunY) * 0.38) * 2) * 0.5;
    sunLight.position.set(snapX + lightX, snapY + lightY, snapZ - 22);
    sunLight.target.position.set(snapX, snapY, snapZ);
    sunLight.target.updateMatrixWorld();
  }

  let shipFraming=0;
  function updateCameraAndSky(dt) {
    // Dynamic third-person follow camera with building collision pull-in + cutaway!
    const pBoost = getPortraitDistBoost();
    const titan = enemies.titans.active;
    const titanDistance = titan ? Math.hypot(titan.x - player.x, titan.z - player.z) : Infinity;
    const bossFraming = promoRecording ? 0 : Math.max(0, Math.min(10, (47 - titanDistance) * 0.4));
    let shipView=0;
    if (!promoRecording && !titan && !player.climbing && !player.standingBuilding) {
      for (const b of world.activeBuildings) {
        if (b.theme!=="liner" || b.flattened) continue;
        const dx=player.x-b.x, dz=player.z-b.z;
        const facing=dx*Math.sin(camYaw)+dz*Math.cos(camYaw);
        if (facing<=0) continue;
        const distance=Math.hypot(dx,dz);
        const weight=Math.min(1, (35-distance)/10, facing/6, b.layers.length/5);
        shipView=Math.max(shipView, weight);
      }
    }
    shipFraming+=(shipView-shipFraming)*Math.min(1,dt*4);
    const desiredDist = promoRecording ? 15.5 : (player.climbing ? 22 : 20.5) + pBoost + bossFraming + shipFraming*6;
    const desiredHeight = promoRecording ? 8.8 : (player.climbing ? 11.5 : 12.5) + pBoost * 0.45 + shipFraming*6;

    const pivotX = player.x;
    const pivotY = player.y + 3.2;
    const pivotZ = player.z;

    const fullOffX = Math.sin(camYaw) * desiredDist;
    const fullOffY = desiredHeight - 3.2;
    const fullOffZ = Math.cos(camYaw) * desiredDist;

    // 1. Raycast from Godzilla to desired camera position against all active buildings
    let minHitT = 1.0;
    const camPadXZ = 1.25;
    const camPadY = 0.8;
    for (let i = 0; i < world.activeBuildings.length; i++) {
      const b = world.activeBuildings[i];
      if (b.flattened || b.layers.length === 0) continue;
      const topY = world.getBuildingTopY(b);
      const halfW = b.w * 0.5 + camPadXZ;
      const halfD = b.d * 0.5 + camPadXZ;
      const hitT = segmentIntersectsAABB(
        pivotX, pivotY, pivotZ,
        fullOffX, fullOffY, fullOffZ,
        b.x - halfW, 0, b.z - halfD,
        b.x + halfW, topY + camPadY, b.z + halfD
      );
      if (hitT !== null && hitT > 0.02 && hitT < minHitT) {
        minHitT = hitT;
      }
    }

    // Pull camera smoothly in front of any blocking building (snappy pull-in, gentle ease-out)
    const safeFraction = minHitT < 1.0 ? Math.max(0.32, minHitT - 0.08) : 1.0;
    const targetDist = desiredDist * safeFraction;
    cameraTight = minHitT < .7;
    const pullRate = targetDist < currentCamDist ? 18.0 : 5.5;
    currentCamDist += (targetDist - currentCamDist) * Math.min(1, pullRate * dt);

    const frac = currentCamDist / desiredDist;
    // Slight vertical lift when pulled close so Godzilla + roof stay clearly framed
    const liftBoost = (1 - frac) * (skyline ? 6 : 3.5);
    const targetX = pivotX + fullOffX * frac;
    const targetY = Math.max(player.y + 3.5, pivotY + fullOffY * frac + liftBoost);
    const targetZ = pivotZ + fullOffZ * frac;

    const posRate = minHitT < 1.0 ? 22.0 : 8.5;
    camPos.x += (targetX - camPos.x) * Math.min(1, posRate * dt);
    camPos.y += (targetY - camPos.y) * Math.min(1, posRate * dt);
    camPos.z += (targetZ - camPos.z) * Math.min(1, posRate * dt);

    // Hard guarantee: if camPos is still inside any building AABB, snap to safe pulled-in target
    for (let i = 0; i < world.activeBuildings.length; i++) {
      const b = world.activeBuildings[i];
      if (b.flattened || b.layers.length === 0) continue;
      const topY = world.getBuildingTopY(b);
      const halfW = b.w * 0.5 + 0.8;
      const halfD = b.d * 0.5 + 0.8;
      if (
        camPos.x > b.x - halfW && camPos.x < b.x + halfW &&
        camPos.z > b.z - halfD && camPos.z < b.z + halfD &&
        camPos.y < topY + 0.6
      ) {
        camPos.set(targetX, targetY, targetZ);
        break;
      }
    }

    // 2. Cutaway safety net: make any building STILL between final camera and Godzilla see-through!
    const segDX = camPos.x - pivotX;
    const segDY = camPos.y - pivotY;
    const segDZ = camPos.z - pivotZ;
    for (let i = 0; i < world.activeBuildings.length; i++) {
      const b = world.activeBuildings[i];
      if (b.flattened || b.layers.length === 0) {
        if (b._occluded) setBuildingOccluded(b, false);
        continue;
      }
      // Don't fade the building Godzilla is currently standing on top of
      const isPlayerOnRoof = player.standingBuilding === b && player.y >= world.getBuildingTopY(b) - 0.8;
      if (isPlayerOnRoof) {
        setBuildingOccluded(b, false);
        continue;
      }
      // If climbing this building and camera is on the same side as Godzilla, keep it solid
      if (player.climbing && player.climbBuilding === b) {
        const camOnSameSide = segDX * player.climbNormalX + segDZ * player.climbNormalZ > 0.5;
        if (camOnSameSide) {
          setBuildingOccluded(b, false);
          continue;
        }
      }
      const topY = world.getBuildingTopY(b);
      const halfW = b.w * 0.5 + 0.35;
      const halfD = b.d * 0.5 + 0.35;
      const hit = segmentIntersectsAABB(
        pivotX, pivotY, pivotZ,
        segDX, segDY, segDZ,
        b.x - halfW, 0, b.z - halfD,
        b.x + halfW, topY + 0.35, b.z + halfD
      );
      const blocking = hit !== null && hit < 0.99;
      if (blocking) cameraTight = true;
      setBuildingOccluded(b, blocking);
    }

    // Camera shake
    let sx = 0;
    let sy = 0;
    if (camShake > 0.01) {
      sx = (Math.random() - 0.5) * camShake * 1.4;
      sy = (Math.random() - 0.5) * camShake * 1.4;
      camShake = Math.max(0, camShake - dt * 4.5);
    }

    // FOV punch on big hits (relative to responsive base FOV)
    const baseFov = Math.min(72,getBaseFov()+shipFraming*8);
    if (fovKick > 0.05) {
      fovKick = Math.max(0, fovKick - dt * 24);
      camera.fov = baseFov + fovKick;
      camera.updateProjectionMatrix();
    } else if (Math.abs(camera.fov - baseFov) > 0.05) {
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    }

    camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
    _camTargetVec.set(player.x, player.y + 3.0 + shipFraming*4*frac, player.z);
    camLook.lerp(_camTargetVec, Math.min(1, 11 * dt));
    camera.lookAt(camLook);

    // Keep sky dome & clouds centered around player + advance smooth 24h Day/Night cycle
    updateDayNightCycle(dt);
    sky.group.position.set(player.x, 0, player.z);
    for (let i = 0; i < sky.clouds.length; i++) {
      const c = sky.clouds[i];
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 160) c.mesh.position.x = -160;
    }
  }

  // Resize handling (updates aspect + responsive portrait/landscape FOV)
  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.fov = getBaseFov() + fovKick;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });

  // Collect only coarse buckets on checkpoints and the first interruption.
  function readScene() {
    let nearby = 0, tall = Infinity;
    for (const b of world.activeBuildings) {
      if (b.flattened || !b.layers.length) continue;
      const d = Math.hypot(Math.max(0, Math.abs(b.x-player.x)-b.w/2), Math.max(0, Math.abs(b.z-player.z)-b.d/2));
      if (d <= 20) nearby++;
      if (b.layers.length >= 6 && d < tall) tall = d;
    }
    return {
      area: world.areaAt(player.x, player.z),
      targets: nearby === 0 ? "empty" : nearby < 3 ? "few" : "many",
      tower: tall <= 12 ? "close" : tall <= 32 ? "near" : "far",
      camera: cameraTight ? "compressed-or-cutaway" : "clear",
      fps: !measuredFPS ? "unknown" : measuredFPS < 30 ? "low" : measuredFPS < 55 ? "mid" : "high",
      goal: stageName(),
      progress: missionTransitioning ? "clear" : currentMission.idle >= 10 ? "stalled" : "moving",
      position: player.dead ? "ko" : waitingForControl ? "waiting" : player.climbing ? "wall" : player.standingBuilding ? "roof" : "street"
    };
  }
  if (window.poki) {
    window.poki.readScene = readScene;
    window.poki.milestone("experiment", "trial", trial);
    window.poki.loaded(canvas);
  }

  const _camTargetVec = new THREE.Vector3();

  // Optional live FPS counter (?fps=1) and Local-Only Debug Tools (stripped from release builds!)
  const urlParams = new URLSearchParams(location.search);
  let fpsEl = null;
  let fpsFrames = 0;
  let fpsLastCheck = performance.now();
  let lowFpsStreak = 0;
  let stressSustain = false;
  let highFpsStreak = 0;
  const maxDpr = currentDpr;
  let perfUpdMs = 0;
  let perfRenMs = 0;
  let lastBossPct = -1;

  function setFpsOverlayVisible(visible) {
    if (visible && !fpsEl) {
      fpsEl = document.createElement("div");
      fpsEl.style.cssText =
        "position:fixed;bottom:8px;right:8px;z-index:99;padding:3px 8px;background:rgba(15,23,42,0.86);color:#4ade80;border:2px solid #111827;border-radius:8px;font:700 12px monospace;pointer-events:none;";
      fpsEl.textContent = "-- FPS";
      document.body.appendChild(fpsEl);
    } else if (!visible && fpsEl) {
      fpsEl.remove();
      fpsEl = null;
    }
  }

  function spawnCrowdedEnemies() {
    enemies.spawnWave(1, player.x, player.z);
    enemies.spawnWave(3, player.x, player.z);
    enemies.spawnWave(5, player.x, player.z);
    let idx = 0;
    for (const e of enemies.pool) {
      if (!e.active) continue;
      const ang = (idx / 12) * Math.PI * 2;
      const dist = e.spec.fly ? 12 + (idx % 3) * 3 : 16 + (idx % 3) * 5;
      e.x = player.x + Math.cos(ang) * dist;
      e.z = player.z + Math.sin(ang) * dist;
      e.y = e.spec.fly ? e.spec.flyHeight : 0.2;
      idx++;
    }
  }

  const debugMenuEl = document.getElementById("debug-menu");
  if (debugMenuEl) {
    const host = location.hostname || "";
    const isLocalHost =
      location.protocol === "file:" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("192.168.") ||
      host.startsWith("10.");
    if (isLocalHost) {
      debugMenuEl.hidden = false;
      const dbgToggle = document.getElementById("debug-toggle");
      const dbgPanel = document.getElementById("debug-panel");
      const rideOrder = ["skateboard", "jetpack", "pogo", "bulldozer"];
      let rideCycleIdx = 0;
      let debugDistrictIndex = 0;

      if (dbgToggle && dbgPanel) {
        dbgToggle.addEventListener("click", (e) => {
          e.stopPropagation();
          dbgPanel.hidden = !dbgPanel.hidden;
        });
      }
      const wireDbg = (id, fn) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          fn();
        });
      };
      wireDbg("dbg-traffic", () => {
        if (player.dead || isPaused) return;
        registerFirstInput();
        missionIdx = opening.length;
        startNextMission();
        dbgPanel.hidden = true;
      });
      let lessonStage = 6;
      wireDbg("dbg-lesson", () => {
        if (player.dead || isPaused) return;
        registerFirstInput();
        missionIdx = lessonStage;
        lessonStage = lessonStage === 8 ? 6 : lessonStage + 1;
        startNextMission();
        dbgPanel.hidden = true;
      });
      wireDbg("dbg-carry", () => {
        if (player.dead || isPaused) return;
        registerFirstInput();
        clearRide();
        enemies.resetAll();
        const tank = enemies.pool.find(e=>e.spec.id==="tank");
        tank.active = tank.group.visible = true;
        tank.hp = tank.maxHp = 3;
        tank.held = tank.thrown = tank.isBoss = false;
        tank.x = player.x;
        tank.y = player.y;
        tank.z = player.z+2;
        tank.launchTime = 0;
        tank.recovery = 12;
        tank.group.position.set(tank.x,tank.y,tank.z);
        dbgPanel.hidden = true;
      });
      wireDbg("dbg-evolve", () => {
        powers[0]++;
        powers[1]++;
        powers[2] = Math.min(5,powers[2]+1);
        updatePowerLabels();
        dbgPanel.hidden = true;
      });
      wireDbg("dbg-dozer", () => {
        if (player.dead || isPaused) return;
        registerFirstInput();
        enemies.requestDozer(player,world);
        dbgPanel.hidden = true;
      });
      wireDbg("dbg-crowded", () => {
        spawnCrowdedEnemies();
        setFpsOverlayVisible(true);
      });
      let debugTitan = 0;
      wireDbg("dbg-titan", () => {
        if (player.dead || isPaused) return;
        enemies.titans.reset();
        enemies.titans.spawn(debugTitan++, player.x, player.z, 28);
      });
      wireDbg("dbg-airport", () => {
        player.x = -51;
        player.z = -38;
        player.y = 0.2;
        player.vx = player.vy = player.vz = 0;
        player.facing = Math.PI;
        player.climbing = false;
        player.climbBuilding = null;
        player.standingBuilding = null;
        player.grounded = true;
        world.updateStreaming(player.x, player.z, 0, 0);
      });
      wireDbg("dbg-boss", () => {
        enemies.spawnWave(5, player.x, player.z);
        for (const e of enemies.pool) {
          if (e.active && e.isBoss) {
            e.x = player.x + 18;
            e.z = player.z - 14;
            e.y = 0.2;
          }
        }
      });
      wireDbg("dbg-recoil", () => {
        if (isPaused || player.dead || activeSuper || player.hp <= 15) return;
        const b = nearestWall();
        if (!b || b.flattened) return;
        registerFirstInput();
        dbgPanel.hidden = true;
        player.x = b.x;
        player.z = b.z + b.d/2 + 3;
        player.y = .2;
        player.facing = 0;
        player.invulnTimer = 0;
        hurtPlayer(10,player.x,2,player.z+2);
      });
      wireDbg("dbg-bait", () => {
        const building = world.activeBuildings.find(candidate => !candidate.flattened && candidate.layers.length > 2);
        if (!building) return;
        enemies.resetAll();
        clearRide();
        player.x = building.x;
        player.z = building.z + building.d / 2 + 2.5;
        player.y = 0.2;
        player.vx = player.vy = player.vz = 0;
        player.climbing = false;
        enemies.spawnWave(10, player.x, player.z);
        for (const enemy of enemies.pool) {
          if (!enemy.active) continue;
          if (!enemy.isBoss) {
            enemy.active = false;
            enemy.group.visible = false;
            continue;
          }
          enemy.x = player.x;
          enemy.z = player.z + 11;
          enemy.y = 0.2;
          enemy.chargeCooldown = 0;
        }
      });
      wireDbg("dbg-goal", () => {
        enemies.resetAll();
        clearRide();
        player.x = 14.5;
        player.z = -63;
        player.y = 0.2;
        player.facing = 0;
        player.vx = player.vy = player.vz = 0;
        player.climbing = false;
        world.updateStreaming(player.x, player.z, 0, 0);
        enemies.spawnWave(3, player.x, player.z);
        const tank = enemies.pool.find(enemy => enemy.active && enemy.spec.id === "tank");
        if (tank) {
          tank.x = player.x;
          tank.z = player.z + 4;
          tank.y = 0.2;
        }
      });
      wireDbg("dbg-wall-hit", () => {
        const building = world.activeBuildings.find(candidate => !candidate.flattened && candidate.layers.length > 1);
        if (!building) return;
        enemies.resetAll();
        clearRide();
        player.x = building.x;
        player.z = building.z + building.d / 2 + 12;
        player.y = 0.2;
        player.facing = Math.PI;
        player.vx = player.vy = player.vz = 0;
        player.climbing = false;
        enemies.spawnWave(3, player.x, player.z);
        const tank = enemies.pool.find(enemy => enemy.active && enemy.spec.id === "tank");
        if (tank) {
          tank.x = player.x;
          tank.z = player.z - 5;
          tank.y = 0.2;
        }
      });
      wireDbg("dbg-ride", () => {
        const kind = rideOrder[rideCycleIdx % rideOrder.length];
        rideCycleIdx++;
        equipRide(kind);
      });
      wireDbg("dbg-ko", () => {
        dbgPanel.hidden = true;
        player.invulnTimer = 0;
        hurtPlayer(player.maxHp, player.x, player.y, player.z);
      });
      wireDbg("dbg-power", () => {
        dbgPanel.hidden = true;
        earnPower();
      });
      wireDbg("dbg-super", () => {
        addSuperCharge(100);
      });
      wireDbg("dbg-skyline", () => {
        dbgPanel.hidden = true;
        const lot = world.skylineLot(2, 0);
        player.x = 96 + (lot & 1 ? 14.5 : -14.5);
        player.z = lot & 2 ? 6 : -6;
        camYaw = lot & 2 ? Math.PI : 0;
        player.y = 0.2;
        player.vx = player.vy = player.vz = 0;
        player.climbing = false;
        player.climbBuilding = null;
        player.standingBuilding = null;
        player.grounded = true;
        player.facing = camYaw + Math.PI;
        world.updateStreaming(player.x, player.z, 0, 0);
      });
      wireDbg("dbg-spin", () => {
        if (player.dead || activeSuper || isPaused || player.whipTimer > 0) return;
        superCharge = 100;
        triggerSuper("spin");
      });
      wireDbg("dbg-roll", () => {
        if (player.dead || activeSuper || isPaused || player.whipTimer > 0) return;
        superCharge = 100;
        triggerSuper("roll");
      });
      wireDbg("dbg-district", () => {
        const districts = [[0, -48], [48, -48], [48, 0], [96, 0]];
        const [x, z] = districts[debugDistrictIndex++ % districts.length];
        player.x = x;
        player.z = z;
        player.y = 0.2;
        player.vx = player.vy = player.vz = 0;
        player.climbing = false;
        player.climbBuilding = null;
        world.updateStreaming(x, z, 0, 0);
      });
      wireDbg("dbg-heal", () => {
        player.hp = player.maxHp;
        updateHpHUD();
      });
      wireDbg("dbg-lake", () => {
        // Chunk (-2, 0) is guaranteed Lake biome!
        player.x = -81;
        player.z = 0;
        camYaw = Math.PI/2;
        player.facing = -1.57;
        player.y = 1.0;
        player.vy = 0;
        world.updateStreaming(player.x, player.z, 0, 0);
      });
      wireDbg("dbg-forest", () => {
        // Chunk (2, 2) is Forest/Nature biome!
        player.x = 96;
        player.z = 96;
        player.y = 1.0;
        player.vy = 0;
        world.updateStreaming(player.x, player.z, 0, 0);
      });
      wireDbg("dbg-fps", () => {
        setFpsOverlayVisible(!fpsEl);
      });
      wireDbg("dbg-promo", () => {
        startPromoClipRecording();
      });
      wireDbg("dbg-clear", () => {
        enemies.resetAll();
        bossBarEl.hidden = true;
      });

      if (urlParams.get("fps") === "1") setFpsOverlayVisible(true);
      if (urlParams.get("stress") === "1") {
        spawnCrowdedEnemies();
        stressSustain = true;
      }
    }
  }

  // --- Local Promo Clip Recorder (6s HUD-free fighting & destruction loop for Animated Thumbnail) ---
  let promoRecording = false;
  let promoElapsed = 0;
  let promoPunchCooldown = 0;
  let promoJumpStep = 0;
  let promoRecorder = null;
  let promoChunks = [];

  function startPromoClipRecording() {
    if (promoRecording || typeof MediaRecorder === "undefined" || !renderer.domElement.captureStream) return;
    if (isPaused) resumeGame();
    if (player.dead) restartRun();

    // Lock crisp 1280x720 16:9 HD landscape for Animated Thumbnail!
    renderer.setPixelRatio(1);
    renderer.setSize(1280, 720, false);
    camera.aspect = 1280 / 720;
    camera.fov = 54;
    camera.updateProjectionMatrix();

    // Stage Zilla in open downtown avenue facing -Z (north) with camera behind him at +Z!
    // Nothing ever spawns behind Zilla so Zilla stays HUGE, centered, and 100% unobstructed!
    player.hp = player.maxHp;
    updateHpHUD();
    player.x = -2;
    player.z = 8;
    player.y = 0.2;
    player.vx = player.vy = player.vz = 0;
    player.climbing = false;
    player.climbBuilding = null;
    player.standingBuilding = null;
    player.grounded = true;
    player.facing = Math.PI; // Facing -Z (away from camera toward the battle!)
    camYaw = -0.28; // Slight dramatic 3/4 angle showing Zilla's side/back + full front battle!
    currentCamDist = 15.5;
    world.updateStreaming(player.x, player.z, 0, -1);

    enemies.resetAll();
    spawnCrowdedEnemies();
    // Arrange enemies in a semicircle IN FRONT of Zilla (-Z) so Zilla is never blocked!
    let idx = 0;
    for (const e of enemies.pool) {
      if (!e.active) continue;
      const spread = ((idx % 7) - 3) * 0.36;
      const dist = e.spec.fly ? 11 + (idx % 3) * 3 : 9 + (idx % 3) * 3.5;
      e.x = player.x + Math.sin(spread) * dist;
      e.z = player.z - Math.cos(spread) * dist;
      e.y = e.spec.fly ? e.spec.flyHeight + 0.8 : 0.2;
      e.group.position.set(e.x, e.y, e.z);
      idx++;
    }
    // Spawn Storm Hydra (3-headed golden dragon) right in front of Zilla across the avenue!
    const titan = enemies.titans.spawn(0, player.x + 6, player.z - 22, 1);
    if (titan) {
      titan.x = player.x + 7;
      titan.z = player.z - 22;
      titan.yaw = Math.atan2(player.x - titan.x, player.z - titan.z);
      titan.model.group.position.set(titan.x, titan.y, titan.z);
    }

    const dbgPanel = document.getElementById("debug-panel");
    if (dbgPanel) dbgPanel.hidden = true;
    if (debugMenuEl) debugMenuEl.hidden = true;

    const stream = renderer.domElement.captureStream(30);
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
      ? "video/webm;codecs=vp8"
      : "video/webm";
    promoChunks = [];
    promoRecorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
    promoRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) promoChunks.push(ev.data);
    };
    promoRecorder.onstop = () => {
      promoRecording = false;
      window.dispatchEvent(new Event("resize"));
      const blob = new Blob(promoChunks, { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ohmyzilla-animated-thumbnail.webm";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (debugMenuEl) debugMenuEl.hidden = false;
    };
    promoRecording = true;
    promoElapsed = 0;
    promoPunchCooldown = 0.05;
    promoJumpStep = 0;
    promoRecorder.start(200);
  }

  function updatePromoChoreography(dt) {
    if (!promoRecording) return;
    promoElapsed += dt;
    player.hp = player.maxHp;

    // Gentle 3/4 hero pan (-0.28 -> +0.34) keeping camera ALWAYS on Zilla's clear side!
    camYaw = -0.28 + Math.sin(promoElapsed * 0.55) * 0.52;

    // Steer toward the enemies/buildings in front of Zilla (-Z) so Zilla is ALWAYS front-and-center brawling!
    let tx = player.x + 2;
    let tz = player.z - 12;
    const boss = enemies.getActiveBoss();
    if (boss && promoElapsed > 2.0) {
      tx = boss.x;
      tz = boss.z;
    } else {
      let bestDist = Infinity;
      for (const b of world.activeBuildings) {
        if (b.flattened || !b.layers.length || b.z > player.z + 2) continue;
        const d = Math.hypot(b.x - player.x, b.z - player.z);
        if (d < bestDist) { bestDist = d; tx = b.x; tz = b.z; }
      }
    }
    const dx = tx - player.x;
    const dz = tz - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 3.2 && !activeSuper) {
      player.facing = Math.atan2(dx, dz);
      player.vx = (dx / dist) * 12.5;
      player.vz = (dz / dist) * 12.5;
    }

    // Non-stop punch/tail-whip combos!
    promoPunchCooldown -= dt;
    if (promoPunchCooldown <= 0 && !activeSuper) {
      promoPunchCooldown = 0.26;
      triggerPunch();
    }

    // 1.15s: Jump + Dive Stomp!
    if (promoJumpStep === 0 && promoElapsed >= 1.15) {
      promoJumpStep = 1;
      triggerJump();
    } else if (promoJumpStep === 1 && promoElapsed >= 1.52) {
      promoJumpStep = 2;
      triggerJump();
    } else if (promoJumpStep === 2 && promoElapsed >= 2.2) {
      // 2.2s: Sweeping Atomic Breath straight into Storm Hydra & buildings!
      promoJumpStep = 3;
      superCharge = 100;
      triggerSuper("beam");
    } else if (promoJumpStep === 3 && promoElapsed >= 4.4) {
      // 4.4s: Tail Slam Super jump-smash into the crowd!
      promoJumpStep = 4;
      activeSuper = null;
      superTimer = 0;
      superCharge = 100;
      triggerSuper("spin");
    }

    if (promoElapsed >= 6.2 && promoRecorder && promoRecorder.state !== "inactive") {
      player.vx = 0;
      player.vz = 0;
      promoRecorder.stop();
    }
  }

  // --- Main Loop ---
  let lastTime = performance.now();
  let frameCount = 0;

  let guidanceTime = performance.now();
  function resetGuidanceClock() { guidanceTime = performance.now(); }
  window.addEventListener("focus", resetGuidanceClock);
  document.addEventListener("visibilitychange", resetGuidanceClock);

  function tick(now) {
    requestAnimationFrame(tick);
    const elapsed = Math.max(0, (now - guidanceTime) / 1000);
    guidanceTime = now;
    if (!gameoverOverlay.hidden && document.hasFocus() && !document.hidden) updateCountdown(elapsed);
    if (!isPaused && !player.dead) {
      if (!waitingForControl) updateGuidance(elapsed);
      else if (!document.hidden && document.hasFocus() && !lesson) showLesson("retryAttack");
    }
    if (isPaused) {
      hud.render(scene, camera, now);
      lastTime = now;
      fpsLastCheck = now;
      fpsFrames = 0;
      return;
    }
    fpsFrames++;
    if (now - fpsLastCheck >= 500) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsLastCheck));
      // Keep the GPU inside the frame budget during sustained drops.
      const minDpr = Math.min(maxDpr, IS_MOBILE ? 0.8 : 0.75);
      measuredFPS = fps;
      if (fps < 56) {
        lowFpsStreak++;
        highFpsStreak = 0;
        if (lowFpsStreak >= 2) {
          if (!IS_MOBILE && renderer.shadowMap.enabled) {
            renderer.shadowMap.enabled = false;
          } else if (currentDpr > minDpr) {
            currentDpr = Math.max(minDpr, +(currentDpr - (IS_MOBILE ? 0.1 : 0.25)).toFixed(2));
            renderer.setPixelRatio(currentDpr);
          }
          lowFpsStreak = 0;
        }
      } else if (fps >= 59 && currentDpr < maxDpr) {
        highFpsStreak++;
        lowFpsStreak = 0;
        if (highFpsStreak >= 12) {
          currentDpr = Math.min(maxDpr, +(currentDpr + 0.1).toFixed(2));
          renderer.setPixelRatio(currentDpr);
          highFpsStreak = 0;
        }
      } else {
        lowFpsStreak = 0;
        highFpsStreak = 0;
      }
      if (stressSustain) {
        let liveE = 0;
        for (let i = 0; i < enemies.pool.length; i++) if (enemies.pool[i].active) liveE++;
        if (liveE < 6) spawnCrowdedEnemies();
      }
      if (fpsEl) {
        let activeE = 0;
        for (let i = 0; i < enemies.pool.length; i++) if (enemies.pool[i].active) activeE++;
        const calls = renderer.info && renderer.info.render ? renderer.info.render.calls : 0;
        fpsEl.textContent = `${fps} FPS · ${activeE}E · ${calls}DC · U${perfUpdMs.toFixed(1)} R${perfRenMs.toFixed(1)} · ${currentDpr}x`;
        fpsEl.style.color = fps >= 55 ? "#4ade80" : fps >= 40 ? "#facc15" : "#ef4444";
      }
      fpsFrames = 0;
      fpsLastCheck = now;
    }
    const rawDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (activeSuper === "roll" || activeSuper === "beam" || (activeSuper === "spin" && !player.grounded)) hitstopTimer = 0;
    if (hitstopTimer > 0) {
      hitstopTimer -= rawDt;
      // Keep camera shake alive during hitstop for extra punch!
      updateCameraAndSky(rawDt * 0.35);
      hud.render(scene, camera, now);
      return;
    }

    const dt = rawDt;
    const time = now * 0.001;

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 0;
        comboPill.hidden = true;
        comboPill.classList.remove("fever");
      } else if (!comboPill.hidden) {
        hud.setMeter(comboFill, Math.max(0, comboTimer / COMBO_DURATION));
      }
    }

    // Active Ride timer
    if (activeRide) {
      rideTimer -= dt;
      if (rideTimer <= 0) {
        clearRide();
      } else {
        hud.setMeter(rideFillEl, Math.max(0, rideTimer / rideMaxDuration));
      }
    }

    // Rampage Fever (COMBO x10+) electric blue dorsal sparks (eye-friendly!)
    if (combo >= 10 && Math.random() < 0.35) {
      spawnDebrisBurst(player.x, player.y + 3.2, player.z, 1, [0x38bdf8, 0x7dd3fc], 1.2, 6, [0.22, 0.38]);
    }

    if (superCharge >= 100) triggerSuper();
    if (superTimer > 0) {
      // Tall roofs and cliffs can extend the flight. Reserve the end of the
      // meter for recovery, and let collision resolution fire the slam once.
      const inFlight = activeSuper === "spin" && !player.grounded;
      superTimer = Math.max(inFlight ? SLAM_RECOVERY : 0, superTimer - dt);
      if (!superTimer) {
        if (activeSuper === "roll" && currentMission.type === "roll" && !missionTransitioning) {
          currentMission.chargeDelay = 2.5;
          currentMission.count = 0;
          updateMissionHUD();
          stageEvent("roll-retry");
          nextScan = 0;
        }
        activeSuper = null;
      }
      updateSuperHUD();
      zilla.beamGroup.visible = activeSuper === "beam";
      const pulse = 0.85 + Math.sin(time * 42) * 0.2;
      zilla.beamGroup.scale.set(pulse, pulse, 1);
      if (activeSuper === "beam") atomicTickTimer -= dt;
      if (activeSuper === "beam" && atomicTickTimer <= 0) {
        atomicTickTimer = 0.12;
        const bx = Math.sin(player.facing);
        const bz = Math.cos(player.facing);
        const beamLen = 28;
        // Slice buildings in beam path
        for (let i = 0; i < world.activeBuildings.length; i++) {
          const b = world.activeBuildings[i];
          if (b.flattened || b.layers.length === 0) continue;
          const rx = b.x - player.x;
          const rz = b.z - player.z;
          const along = rx * bx + rz * bz;
          if (along > 0 && along < beamLen) {
            const perp = Math.abs(rx * -bz + rz * bx);
            if (perp < Math.max(b.w, b.d) * 0.5 + 2.2) {
              const res = world.destroyBuildingLayer(b, 0);
              if (res) { skill("beam", true); onLayerDestroyed(res, false, true); }
            }
          }
        }
        // Slice cars, props & fuel tanks in beam path
        for (let i = 0; i < world.cars.length; i++) {
          const c = world.cars[i];
          if (!c.alive) continue;
          const rx = c.x - player.x;
          const rz = c.z - player.z;
          const along = rx * bx + rz * bz;
          if (along > 0 && along < beamLen && Math.abs(rx * -bz + rz * bx) < 3.2) smashCarWithJuice(c, false, "beam");
        }
        for (let i = 0; i < world.activeProps.length; i++) {
          const pr = world.activeProps[i];
          if (pr.destroyed) continue;
          const rx = pr.x - player.x;
          const rz = pr.z - player.z;
          const along = rx * bx + rz * bz;
          if (along > 0 && along < beamLen && Math.abs(rx * -bz + rz * bx) < pr.radius + 2.4) smashPropWithJuice(pr, false, "beam");
        }
        // Roast enemies in beam path!
        enemies.forEachBeamHit(player.x, player.z, bx, bz, beamLen, 3, 3, superContact);
      }
    } else if (zilla.beamGroup.visible) {
      zilla.beamGroup.visible = false;
    }

    if (player.invulnTimer > 0) player.invulnTimer -= dt;
    if (player.dead) {
      if (player.koTimer > 0) updateKnockout(dt);
      updateFX(dt);
      updateCameraAndSky(dt);
      hud.render(scene, camera, now);
      return;
    }

    updatePlayer(dt);
    const _tUpd0 = performance.now();
    animateGodzilla(dt, time);
    if (enemies.carried || throwPose > 0) {
      enemies.updateCarry(dt,player,time);
      const held = enemies.carried;
      const release = 1-throwPose/.32;
      const raise = held ? enemies.lift : Math.max(0,1-release*3);
      const pitch = -2.32*raise - (held ? .35*(1-raise) : .88*(1-raise)*(1-release));
      const tilt = held ? -.13*raise : .32*Math.sin(Math.PI*release);
      zilla.torsoGroup.rotation.set(tilt,0,0);
      zilla.leftArm.position.y = zilla.rightArm.position.y = .72 + .57*raise;
      zilla.leftArm.rotation.set(pitch,0,-.14);
      zilla.rightArm.rotation.set(pitch,0,.14);
    }
    // Blink briefly during post-hit i-frames
    zilla.root.visible = player.hp === player.maxHp || player.invulnTimer > .5 || gentleKO.matches || player.invulnTimer <= 0 || Math.floor(time * 22) % 2 === 0;
    world.updateBuildings(dt);
    world.updateCars(dt, player.x, player.z);
    world.updateRides(dt, time);
    enemies.update(dt, time, player, world);

    // Update Boss HP bar if a Mega Boss is active
    const boss = enemies.getActiveBoss();
    if (boss) {
      if (bossBarEl.hidden) bossBarEl.hidden = false;
      const name = T(boss.name || "MINIBOSS");
      if (bossNameEl.textContent !== name) bossNameEl.textContent = name;
      const bossPct = Math.round(Math.max(0, boss.hp / boss.maxHp) * 100);
      if (bossPct !== lastBossPct) {
        lastBossPct = bossPct;
        hud.setMeter(bossFillEl, bossPct / 100);
      }
    } else if (!bossBarEl.hidden) {
      bossBarEl.hidden = true;
      lastBossPct = -1;
    }

    // Directional chunk streaming (preload ahead, show near, unload far)
    const speed = Math.hypot(player.vx, player.vz);
    const dirX = speed > 0.5 ? player.vx / speed : Math.sin(player.facing);
    const dirZ = speed > 0.5 ? player.vz / speed : Math.cos(player.facing);
    world.updateStreaming(player.x, player.z, dirX, dirZ, superTimer > 0);

    updatePromoChoreography(dt);
    updateDistrictToys(dt);
    updateFX(dt);
    updateHeartPickups(dt, time);
    updateRideDrops(dt, time);
    updateCameraAndSky(dt);

    enemies.updateMarkers(camera, player);
    const _tRen0 = performance.now();
    if (promoRecording) renderer.render(scene, camera);
    else hud.render(scene, camera, now);
    if (window.poki) {
      if (!frameCount) window.poki.timing("frame");
      if (!frameCount) window.poki.milestone("entry", "first-frame", window.poki.registered ? "registered" : "before-registration");
    }
    const _tRen1 = performance.now();
    perfUpdMs = perfUpdMs * 0.9 + (_tRen0 - _tUpd0) * 0.1;
    perfRenMs = perfRenMs * 0.9 + (_tRen1 - _tRen0) * 0.1;
    frameCount++;
  }

  // Expose lightweight runtime inspection hook for automated verification
  window.__OHMYZILLA__ = {
    player,
    world,
    getScore: () => score,
    getFrames: () => frameCount,
    triggerPunch,
    triggerJump,
    pauseGame,
    resumeGame,
    isPaused: () => isPaused,
  };

  canvas.tabIndex = -1;
  if (document.hasFocus() && document.activeElement === document.body) canvas.focus({ preventScroll: true });
  touchLayout.addEventListener("change", () => {
    if (!missionTransitioning) updateMissionHUD();
  });
  startNextMission();
  // Compile pooled enemy, beam and pickup materials before the first fight can use them.
  world.updateStreaming(player.x, player.z, 0, 0);
  // Start on the street beside a low building, facing its nearest wall.
  let bestOpening = Infinity;
  for (const b of world.activeBuildings) {
    if (b.flattened || b.z > 0 || b.z < -22 || Math.abs(b.x) > 22) continue;
    const edge = Math.abs(b.x) - b.w / 2;
    const rank = b.layers.length * 10 + edge;
    if (edge < 2 || rank >= bestOpening) continue;
    bestOpening = rank;
    player.x = Math.sign(b.x) * (edge - 2);
    player.z = b.z;
    player.facing = Math.sign(b.x) * Math.PI / 2;
    camYaw = player.facing + Math.PI - Math.sign(b.x) * .85;
  }
  renderer.compile(scene, camera);
  lastTime = fpsLastCheck = performance.now();
  requestAnimationFrame(tick);
})();
