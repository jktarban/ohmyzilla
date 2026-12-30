"use strict";

(function () {
  const IS_MOBILE = Boolean(window.VoxelToon && window.VoxelToon.IS_MOBILE);
  const CHUNK_SIZE = 48;
  const ROAD_WIDTH = 10;
  const LAYER_HEIGHT = 3.0;
  const PRELOAD_RADIUS = IS_MOBILE ? 2 : 3;
  const SHOW_DISTANCE = IS_MOBILE ? 52 : 102;
  const UNLOAD_RADIUS = IS_MOBILE ? 3 : 4;

  // Rich, saturated cartoon city palettes (no washed-out pastels)
  const PALETTES = [
    { wall: 0xdc4c4c, trim: 0xf1d4d4, win: 0x38bdf8, door: 0x0f172a, accent: 0xeab308 }, // Brick Coral
    { wall: 0x3b82f6, trim: 0xcbd5e1, win: 0xfde68a, door: 0x0f172a, accent: 0xf43f5e }, // Cobalt Blue
    { wall: 0xd9941e, trim: 0xfde68a, win: 0x38bdf8, door: 0x0f172a, accent: 0x10b981 }, // Warm Ochre
    { wall: 0x7c5cd6, trim: 0xddd6fe, win: 0xfcd34d, door: 0x0f172a, accent: 0x06b6d4 }, // Deep Violet
    { wall: 0x1e9e75, trim: 0xcffafe, win: 0xbae6fd, door: 0x0f172a, accent: 0xf97316 }, // Emerald Teal
    { wall: 0xd96b27, trim: 0xfed7aa, win: 0x7dd3fc, door: 0x0f172a, accent: 0xfacc15 }, // Burnt Orange
    { wall: 0xc94f8a, trim: 0xfbcfe8, win: 0x93c5fd, door: 0x0f172a, accent: 0x22c55e }, // Magenta
    { wall: 0x64748b, trim: 0xcbd5e1, win: 0x38bdf8, door: 0x0f172a, accent: 0xeab308 }, // Steel Tower
  ];

  const THEME_PALETTES = {
    terminal: { wall: 0xb9e4f4, trim: 0x334155, win: 0x38bdf8, door: 0x1e293b, accent: 0xfacc15 },
    "control-tower": { wall: 0xcbd5e1, trim: 0x94a3b8, win: 0x0284c7, door: 0x334155, accent: 0xef4444 },
    police: { wall: 0x93c5fd, trim: 0x1e3a8a, win: 0xbfdbfe, door: 0x1e293b, accent: 0xfacc15 },
    barracks: { wall: 0xa6a776, trim: 0x535b3d, win: 0x748666, door: 0x293325, accent: 0xd6cb93 },
    restaurant: { wall: 0xe54848, trim: 0xfef2f2, win: 0xfde68a, door: 0x0f172a, accent: 0xdc2626 },
    donut: { wall: 0xe879a9, trim: 0xfff1f2, win: 0xfef9c3, door: 0x0f172a, accent: 0xec4899 },
    gym: { wall: 0x334155, trim: 0xf97316, win: 0x38bdf8, door: 0x0f172a, accent: 0xf97316 },
    hospital: { wall: 0xdbeafe, trim: 0x0ea5e9, win: 0x38bdf8, door: 0x0f172a, accent: 0xef4444 },
    mall: { wall: 0x6366f1, trim: 0xfef08a, win: 0x7dd3fc, door: 0x0f172a, accent: 0xf43f5e },
    civic: { wall: 0xcbd5e1, trim: 0xeab308, win: 0x64748b, door: 0x0f172a, accent: 0xeab308 },
    cabin: { wall: 0x92400e, trim: 0x78350f, win: 0xfef08a, door: 0x451a03, accent: 0xdc2626 },
    skyscraper: { wall: 0x334155, trim: 0x94a3b8, win: 0x38bdf8, door: 0x0f172a, accent: 0x0ea5e9 },
    "factory-smelter": { wall: 0x9a3412, trim: 0x334155, win: 0xf97316, door: 0x1e293b, accent: 0xfacc15 },
    "factory-chem": { wall: 0x475569, trim: 0x84cc16, win: 0x22d3ee, door: 0x1e293b, accent: 0xfacc15 },
    "factory-power": { wall: 0x64748b, trim: 0x1e293b, win: 0x38bdf8, door: 0x0f172a, accent: 0xfacc15 },
    "factory-robo": { wall: 0x1d4ed8, trim: 0xcbd5e1, win: 0xfef08a, door: 0x0f172a, accent: 0xf97316 },
  };
  const FACTORY_THEMES = ["factory-smelter", "factory-chem", "factory-power", "factory-robo"];

  const PROP_META = {
    airliner: { radius: 5.8, yOffset: 2.1, points: 275, threat: 24, colors: [0xf8fafc, 0x0ea5e9, 0x64748b], word: "CRASH!" },
    crane: { radius: 2.8, yOffset: 2.1, points: 180, threat: 17, colors: [0xfacc15, 0xf97316, 0x334155], word: "CRASH!" },
    excavator: { radius: 2.1, yOffset: 1.4, points: 95, threat: 9, colors: [0xf59e0b, 0x1e293b], word: "CRUNCH!" },
    "camp-tent": { radius: 2.4, yOffset: 1.4, points: 75, threat: 8, colors: [0x899653, 0xbcaa76], word: "SMASH!" },
    "camp-truck": { radius: 2.3, yOffset: 1.2, points: 100, threat: 10, colors: [0x596848, 0x334155], word: "CRUNCH!" },
    "police-car": { radius: 2.1, yOffset: 1.1, points: 85, threat: 9, colors: [0x1e3a8a, 0xf8fafc, 0x38bdf8], word: "CRASH!" },
    stunt: { radius: 1.15, yOffset: 1.2, points: 25, threat: 4, colors: [0xfef3c7, 0x64748b], word: "SMASH!" },
    bridge: { radius: 4.2, yOffset: 3.5, points: 200, threat: 25, colors: [0xdc2626, 0x475569, 0x64748b, 0xfef08a], word: "BRIDGE DOWN!" },
    fountain: { radius: 2.6, yOffset: 1.4, points: 100, threat: 12, colors: [0x38bdf8, 0x7dd3fc, 0xcbd5e1, 0x94a3b8], word: "SPLASH!" },
    fuel: { radius: 2.1, yOffset: 1.2, points: 120, threat: 18, colors: [0xef4444, 0xf97316, 0xfacc15, 0x1e293b], word: "MEGA BOOM!" },
    boulder: { radius: 1.8, yOffset: 0.9, points: 40, threat: 5, colors: [0x64748b, 0x94a3b8, 0x475569], word: "CRUNCH!" },
    log: { radius: 1.5, yOffset: 0.6, points: 30, threat: 4, colors: [0x78350f, 0xd97706, 0x22c55e], word: "SNAP!" },
    boat: { radius: 2.1, yOffset: 1.0, points: 90, threat: 12, colors: [0xb45309, 0xffffff, 0xef4444, 0x38bdf8], word: "SPLASH!" },
    lilypad: { radius: 1.3, yOffset: 0.3, points: 15, threat: 2, colors: [0x16a34a, 0xf472b6, 0x38bdf8], word: "SPLASH!" },
    "bus-stop": { radius: 1.7, yOffset: 1.2, points: 45, threat: 7, colors: [0x0284c7, 0xbae6fd, 0xfacc15, 0x334155], word: "CRASH!" },
    bench: { radius: 1.2, yOffset: 0.6, points: 25, threat: 4, colors: [0xb45309, 0x92400e, 0x1e293b], word: "SMASH!" },
    lamp: { radius: 0.9, yOffset: 1.6, points: 20, threat: 3, colors: [0x334155, 0xfef08a], word: "ZAP!" },
    hydrant: { radius: 0.8, yOffset: 0.7, points: 25, threat: 4, colors: [0xef4444, 0x38bdf8, 0x7dd3fc], word: "SPLASH!" },
  };

  const RIDE_TYPES = ["skateboard", "jetpack", "pogo", "bulldozer"];

  const CAR_COLORS = [0xef4444, 0xfacc15, 0x3b82f6, 0xec4899, 0xf97316, 0x14b8a6, 0xa855f7, 0xffffff];

  function hash2D(x, z, seed = 1337) {
    let h = (x * 374761393 + z * 668265263 + seed * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let sharedChunkGroundGeom = null;
  let sharedNatureGroundGeom = null;
  let sharedLakeGroundGeom = null;

  function getChunkBiome(cx, cz) {
    // Keep immediate starting city center as city; form organic Lake and Forest/Soil biomes beyond!
    if (cx === -1 && (cz === -1 || cz === -2)) return "airport";
    if ((cx === 2 && cz === 0) || (cx === 2 && cz === -1)) return "mountain";
    if (Math.abs(cx) <= 1 && Math.abs(cz) <= 1) return "city";
    // Guarantee an accessible scenic Lake just west of downtown!
    if ((cx === -2 && cz === 0) || (cx === -2 && cz === 1)) return "lake";
    const wave = Math.sin(cx * 0.45 + cz * 0.2) + Math.cos(cz * 0.42 - cx * 0.25);
    if (wave < -0.58) return "lake";
    if (wave > 1.45 && (cx !== 2 || cz !== 2)) return "mountain";
    if (wave > 0.45) return "nature";
    return "city";
  }

  const runwayGeometries = new Map();
  function airportGround(north) {
    if (!runwayGeometries.has(north)) {
      const boxes = [
        { x: 0, y: -0.24, z: 0, w: 48, h: 0.48, d: 48, color: 0x65964c },
        { x: -11, y: 0.08, z: 0, w: 17, h: 0.16, d: 48, color: 0x303b50 },
        { x: 11.5, y: 0.08, z: 0, w: 25, h: 0.16, d: 48, color: 0x78879b },
        { x: -1, y: 0.09, z: north ? -12 : 12, w: 9, h: 0.18, d: 8, color: 0x78879b },
      ];
      for (const x of [-18.9, -3.1]) {
        boxes.push({ x, y: 0.18, z: 0, w: 0.26, h: 0.04, d: 48, color: 0xf8fafc });
      }
      for (let z = -19; z <= 19; z += 7.6) {
        boxes.push({ x: -11, y: 0.18, z, w: 0.65, h: 0.04, d: 3.6, color: 0xf8fafc });
      }
      for (let i = 0; i < 8; i++) {
        boxes.push({ x: -17 + i * 1.72, y: 0.18, z: north ? -21 : 21, w: 0.8, h: 0.04, d: 3.6, color: 0xf8fafc });
      }
      boxes.push({ x: 10, y: 0.18, z: 0, w: 0.35, h: 0.04, d: 48, color: 0xfacc15 });
      runwayGeometries.set(north, VoxelToon.buildVoxelGeometry(boxes));
    }
    return runwayGeometries.get(north);
  }

  const SITE_PROPS = {
    construction: [["crane", 4, -4], ["excavator", -4, 2], ["fuel", 4, 4]],
    military: [["camp-tent", -4.5, -4], ["camp-tent", 4, -4], ["camp-truck", 4, 4]],
    police: [["police-car", -4, 6], ["police-car", 4, 6]],
    factory: [["fuel", -6.4, 6.2], ["fuel", 6.4, 6.2]],
  };
  const sitePads = new Map();
  function getSitePad(kind) {
    if (!sitePads.has(kind)) {
      const construction = kind === "construction";
      const factory = kind === "factory";
      const boxes = [{ x: 0, y: 0.24, z: 0, w: 17, h: 0.12, d: 17,
        color: construction ? 0xb6804d : factory ? 0x475569 : kind === "military" ? 0x788952 : 0x566982 }];
      for (let i = -6; i <= 6; i += 3) {
        boxes.push({ x: i, y: 0.32, z: 8, w: 1.5, h: 0.08, d: 0.55,
          color: (construction || factory) ? 0xfacc15 : 0xe2e8f0 });
      }
      sitePads.set(kind, VoxelToon.buildVoxelGeometry(boxes));
    }
    return sitePads.get(kind);
  }

  // Nine persistent damage bits, with two contour steps per breakable band.
  // Each column reaches the ground, so removing a band cannot leave floating rock.
  const mountainTerraces = Array.from({length: 9}, () => ({ boxes: [] }));
  const mountainHeights = new Uint8Array(24 * 24);
  const alpine = [0x538644, 0x70a450, 0x687e70, 0x59677a, 0x728196,
    0x8898ad, 0x9aacbe, 0xc6ddeb, 0xe1f5ff, 0xfffaff];
  for (let row = 0; row < 24; row++) {
    const z = 2*row - 23;
    for (let col = 0; col < 24; col++) {
      const x = 2*col - 23;
      // A sharp summit, a broken western spur and a lower eastern shoulder.
      const u = x+7, v = z+7;
      const ridge = Math.max(
        10.7 - Math.hypot(u+.33*v, v*.9)*.59,
        7.3 - Math.hypot((x+15)*1.35, z-1)*.61,
        5.6 - Math.hypot((x-2)*.8, z+12)*.57);
      const spur = Math.max(8.25 - Math.hypot(x-13, z-11+.36*(x-13))*.61,
        5.6 - Math.hypot(x-5, (z-14)*1.2)*.58);
      const east = spur > ridge;
      const noise = Math.sin(2.3*x+z)*.55 + Math.cos(x-.63*z)*.43;
      const level = Math.min(east ? 8 : 10, Math.floor(Math.max(spur,ridge)+noise),
        2*Math.min(col,row,23-col,23-row));
      if (level <= 0) continue;
      mountainHeights[row*24+col] = level | (east ? 16 : 0);
      for (let i = 0; i*2 < level; i++) {
        const terrace = mountainTerraces[(east ? 5 : 0)+i];
        const step = Math.min(level, 2*i+2);
        const top = step * 2;
        // Streaks of snow reach into shaded gullies.
        const color = alpine[step >= 6 && noise < -.3 ? Math.min(9,step+1) : step-1];
        const boxes = terrace.boxes;
        const last = boxes[boxes.length-1];
        if (last && last.z === z && last.h === top && last.color === color && last.x+last.w/2 === x-1) {
          last.x++;
          last.w += 2;
        } else {
          boxes.push({x, z, y: top/2, w: 2, d: 2, h: top, color});
        }
      }
    }
  }
  let mountainGeometries;
  function getMountainGeometries() {
    if (!mountainGeometries) {
      mountainGeometries = mountainTerraces.map(t => VoxelToon.buildVoxelGeometry(
        // Inset higher layers by millimetres to avoid coplanar cliff faces.
        t.boxes.map(b => ({...b, w:b.w-b.h*.001, d:b.d-b.h*.001}))
      ));
    }
    return mountainGeometries;
  }

  const sportTypes = ["baseball", "soccer", "football", "tennis", "basketball", "track"];
  const sportGeometries = new Map();
  const districtToyColors = {
    baseball: 0xfff4da, soccer: 0xffffff, football: 0x9a4f2b,
    tennis: 0xdaf64c, basketball: 0xff831e, track: 0xf54d51, rock: 0x8592a1,
  };
  const districtToyGeometries = new Map();
  function createDistrictToy(kind) {
    let geometry = districtToyGeometries.get(kind);
    if (!geometry) {
      const color = districtToyColors[kind];
      const stripe = kind === "baseball" ? 0xef4444 : kind === "tennis" ? 0xf8fafc : 0x243047;
      const wide = kind === "football" ? 1.35 : 1;
      geometry = VoxelToon.buildVoxelGeometry([
        { x: 0, y: 0, z: 0, w: 1.9 * wide, h: 1.28, d: 1.28, color },
        { x: 0, y: 0, z: 0, w: 1.3 * wide, h: 1.9, d: 1.25, color },
        { x: 0, y: 0, z: 0, w: 1.3 * wide, h: 1.25, d: 1.9, color },
        { x: 0, y: 0.96, z: 0, w: 1.32 * wide, h: 0.07, d: 0.22, color: kind === "rock" ? 0xa8b1be : stripe },
        { x: 0, y: 0, z: 0.96, w: 0.28, h: 1.24, d: 0.07, color: kind === "rock" ? 0x64748b : stripe },
      ]);
      districtToyGeometries.set(kind, geometry);
    }
    return new THREE.Mesh(geometry, VoxelToon.getToonVertexMaterial());
  }

  VoxelToon.createDistrictToy = createDistrictToy;
  VoxelToon.districtToyKinds = Object.keys(districtToyColors);
  function getSportGeometry(type) {
    if (sportGeometries.has(type)) return sportGeometries.get(type);
    const boxes = [];
    const white = 0xf8fafc;
    const box = (x, y, z, w, h, d, color = white) => boxes.push({ x, y, z, w, h, d, color });
    const stripe = (x, z, w, d) => box(x, 0.33, z, w, 0.025, d);
    const rectangle = (x, z, w, d) => {
      stripe(x, z - d / 2, w, 0.14);
      stripe(x, z + d / 2, w, 0.14);
      stripe(x - w / 2, z, 0.14, d);
      stripe(x + w / 2, z, 0.14, d);
    };
    const court = type === "tennis" || type === "basketball";
    const surface = type === "tennis" ? 0x2563a8 : type === "basketball" ? 0xd98744 : 0x269552;
    box(0, 0.24, 0, 17, 0.14, 17, type === "track" ? 0xb75238 : surface);
    if (type === "baseball") {
      for (let i = -5; i <= 5; i++) box(i, 0.319, 1.7, 1, 0.025, 11 - Math.abs(i) * 1.45, 0xc78c55);
      for (const [x, z] of [[0, 6], [4, 2], [0, -2], [-4, 2]]) stripe(x, z, 0.55, 0.55);
      box(0, 0.344, 2, 1.1, 0.035, 0.8, 0xa45f3b);
    } else if (type === "track") {
      box(0, 0.317, 0, 11, 0.022, 10, surface);
      for (let i = 0; i < 3; i++) rectangle(0, 0, 12 + i * 1.6, 11 + i * 1.6);
      stripe(5.8, 1, 2.1, 0.24);
    } else {
      rectangle(0, 0, court ? 9 : 12, 14);
      stripe(0, 0, court ? 9 : 12, 0.15);
      if (type === "football") {
        for (let z = -6; z <= 6; z += 2) stripe(0, z, 12, 0.16);
      }
      for (const end of [-1, 1]) {
        if (type === "soccer") {
          rectangle(0, end * 5.25, 6, 3.5);
          for (const x of [-2, 2]) box(x, 0.95, end * 7.2, 0.16, 1.35, 0.16);
          box(0, 1.63, end * 7.2, 4.15, 0.15, 0.16);
        } else if (type === "football") {
          box(0, 1.2, end * 7.45, 0.18, 1.8, 0.18, 0xffcf4f);
          box(0, 2.1, end * 7.45, 3.2, 0.17, 0.17, 0xffcf4f);
          for (const x of [-1.5, 1.5]) box(x, 2.85, end * 7.45, 0.17, 1.6, 0.17, 0xffcf4f);
        } else if (type === "basketball") {
          rectangle(0, end * 5.55, 3.6, 2.9);
          box(0, 1.5, end * 7.4, 0.18, 2.5, 0.18, 0x334155);
          box(0, 2.58, end * 7, 1.75, 0.95, 0.15);
          box(0, 2.26, end * 6.55, 0.8, 0.13, 0.65, 0xf97316);
        } else {
          stripe(0, end * 3.7, 9, 0.14);
          stripe(0, end * 1.85, 0.14, 3.7);
        }
      }
      if (type === "tennis") {
        box(0, 0.67, 0, 9.6, 0.67, 0.085, 0x24364e);
        box(0, 1.02, 0, 9.6, 0.075, 0.12);
      }
    }
    const geometry = VoxelToon.buildVoxelGeometry(boxes);
    sportGeometries.set(type, geometry);
    return geometry;
  }

  let sharedLakeWaterMat = null;
  let sharedLakeWaterGeom = null;

  function getSharedLakeGroundGeometry() {
    if (sharedLakeGroundGeom) return sharedLakeGroundGeom;
    const boxes = [];
    // Deep sunken dark lakebed (-1.15) so characters physically submerge beneath the water surface!
    boxes.push({ x: 0, y: -1.35, z: 0, w: CHUNK_SIZE, h: 0.4, d: CHUNK_SIZE, color: 0x0c4a6e });
    // Organic irregular lush green grassy & muddy banks (NOT a rectangular swimming pool!)
    const banks = [
      // Outer grassy corners & curved peninsulas (clamped strictly inside [-24, 24] so adjacent chunks never overlap!)
      { x: -18, y: -0.45, z: -18, w: 12, h: 1.35, d: 12, color: 0x16a34a },
      { x: 18, y: -0.45, z: -18, w: 12, h: 1.35, d: 12, color: 0x22c55e },
      { x: -18, y: -0.45, z: 18, w: 12, h: 1.35, d: 12, color: 0x22c55e },
      { x: 18, y: -0.45, z: 18, w: 12, h: 1.35, d: 12, color: 0x15803d },
      // Irregular muddy/grassy shoreline lobes jutting organically into the lake (distinct top heights to prevent Z-fighting)
      { x: -20.5, y: -0.52, z: 0, w: 7, h: 1.24, d: 24, color: 0x16a34a },
      { x: 20.5, y: -0.52, z: 0, w: 7, h: 1.24, d: 24, color: 0x15803d },
      { x: 0, y: -0.54, z: -20.5, w: 24, h: 1.22, d: 7, color: 0x22c55e },
      { x: 0, y: -0.54, z: 20.5, w: 24, h: 1.22, d: 7, color: 0x16a34a },
      // Earthy muddy shore shelves stepping down into the water
      { x: -16, y: -0.78, z: -14, w: 7, h: 0.72, d: 7, color: 0x78350f },
      { x: 15, y: -0.78, z: 14, w: 7, h: 0.72, d: 7, color: 0x92400e },
      { x: -16, y: -0.78, z: 13, w: 6, h: 0.72, d: 7, color: 0x78350f },
      { x: 15, y: -0.78, z: -14, w: 6, h: 0.72, d: 6, color: 0x92400e },
      // Little grassy island rock mound off-center
      { x: -7, y: -0.68, z: 6, w: 5.2, h: 0.9, d: 4.5, color: 0x16a34a },
      { x: -7, y: -0.22, z: 6, w: 2.2, h: 0.55, d: 1.8, color: 0x64748b },
      // Natural wooden fishing pier jutting from east grassy bank
      { x: 15.5, y: 0.3, z: -1, w: 9.0, h: 0.24, d: 3.4, color: 0x78350f },
    ];
    for (const b of banks) boxes.push(b);
    sharedLakeGroundGeom = VoxelToon.buildVoxelGeometry(boxes);
    return sharedLakeGroundGeom;
  }

  function createLakeWaterSurfaceMesh() {
    if (!sharedLakeWaterMat) {
      sharedLakeWaterMat = new THREE.MeshToonMaterial({
        color: 0x0ea5e9,
        gradientMap: VoxelToon.getToonVertexMaterial().gradientMap,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
    }
    if (!sharedLakeWaterGeom) {
      sharedLakeWaterGeom = new THREE.BoxGeometry(CHUNK_SIZE - 8, 0.14, CHUNK_SIZE - 8);
    }
    const mesh = new THREE.Mesh(sharedLakeWaterGeom, sharedLakeWaterMat);
    mesh.position.set(0, 0.02, 0);
    mesh.renderOrder = 2;
    return mesh;
  }

  function getSharedNatureGroundGeometry() {
    if (sharedNatureGroundGeom) return sharedNatureGroundGeom;
    const boxes = [];
    // Rich dark soil base + vibrant layered voxel grass + organic soil clearings!
    boxes.push({ x: 0, y: -0.25, z: 0, w: CHUNK_SIZE, h: 0.5, d: CHUNK_SIZE, color: 0x78350f });
    boxes.push({ x: 0, y: 0.06, z: 0, w: CHUNK_SIZE, h: 0.16, d: CHUNK_SIZE, color: 0x22c55e });
    // Organic soil patches & dirt trails across the meadow
    boxes.push({ x: -10, y: 0.15, z: -8, w: 13, h: 0.08, d: 11, color: 0x92400e });
    boxes.push({ x: 11, y: 0.15, z: 9, w: 14, h: 0.08, d: 12, color: 0x854d0e });
    boxes.push({ x: 0, y: 0.148, z: 0, w: CHUNK_SIZE, h: 0.06, d: 5.5, color: 0xa16207 }); // dirt trail X
    boxes.push({ x: 0, y: 0.136, z: 0, w: 5.5, h: 0.06, d: CHUNK_SIZE, color: 0xa16207 }); // dirt trail Z (offset to avoid Z-fight)
    // Lush darker grass mounds
    boxes.push({ x: 12, y: 0.17, z: -13, w: 12, h: 0.1, d: 10, color: 0x16a34a });
    boxes.push({ x: -13, y: 0.17, z: 12, w: 11, h: 0.1, d: 11, color: 0x15803d });
    sharedNatureGroundGeom = VoxelToon.buildVoxelGeometry(boxes);
    return sharedNatureGroundGeom;
  }

  function getSharedChunkGroundGeometry() {
    if (sharedChunkGroundGeom) return sharedChunkGroundGeom;
    const boxes = [];
    const half = CHUNK_SIZE * 0.5;
    const roadHalf = ROAD_WIDTH * 0.5;
    const quadSize = half - roadHalf; // 19
    const quadCenter = roadHalf + quadSize * 0.5; // 14.5

    // Asphalt road base covering full chunk
    boxes.push({ x: 0, y: -0.25, z: 0, w: CHUNK_SIZE, h: 0.5, d: CHUNK_SIZE, color: 0x1e293b });

    // 4 raised concrete sidewalks / city block pads
    const quads = [
      [-quadCenter, -quadCenter],
      [quadCenter, -quadCenter],
      [-quadCenter, quadCenter],
      [quadCenter, quadCenter],
    ];
    for (const [qx, qz] of quads) {
      boxes.push({ x: qx, y: 0.09, z: qz, w: quadSize, h: 0.18, d: quadSize, color: 0x8b99ab });
      boxes.push({ x: qx, y: 0.19, z: qz, w: quadSize - 2.2, h: 0.04, d: quadSize - 2.2, color: 0x64748b });
    }

    // Yellow center road dashes along X and Z (clean vertical offset above asphalt to prevent Z-fighting)
    for (let d = -half + 3; d <= half - 3; d += 5) {
      if (Math.abs(d) < roadHalf + 1.2) continue;
      boxes.push({ x: d, y: 0.04, z: 0, w: 2.2, h: 0.05, d: 0.32, color: 0xfacc15 });
      boxes.push({ x: 0, y: 0.04, z: d, w: 0.32, h: 0.05, d: 2.2, color: 0xfacc15 });
    }

    // White crosswalk stripes around the central intersection
    for (let s = -3.2; s <= 3.2; s += 1.6) {
      boxes.push({ x: s, y: 0.045, z: roadHalf + 0.4, w: 0.75, h: 0.05, d: 1.5, color: 0xf8fafc });
      boxes.push({ x: s, y: 0.045, z: -roadHalf - 0.4, w: 0.75, h: 0.05, d: 1.5, color: 0xf8fafc });
      boxes.push({ x: roadHalf + 0.4, y: 0.045, z: s, w: 1.5, h: 0.05, d: 0.75, color: 0xf8fafc });
      boxes.push({ x: -roadHalf - 0.4, y: 0.045, z: s, w: 1.5, h: 0.05, d: 0.75, color: 0xf8fafc });
    }

    sharedChunkGroundGeom = VoxelToon.buildVoxelGeometry(boxes);
    return sharedChunkGroundGeom;
  }

  class CityWorld {
    constructor(scene, callbacks = {}) {
      this.scene = scene;
      this.callbacks = callbacks;

      this.worldGroup = new THREE.Group();
      this.scene.add(this.worldGroup);

      this.chunks = new Map(); // "cx,cz" -> chunk object
      this.buildingRecords = new Map(); // buildingKey -> { destroyedLayers: Set<number>, flattened: bool }
      this.mountainDamage = new Map(); // chunk key -> bit mask of removed terraces
      this.destroyedTrees = new Set(); // treeKey
      this.destroyedProps = new Set(); // propKey (bridges, fountains, fuel, benches, lamps, hydrants, bus-stops)
      this.collectedRides = new Set(); // rideKey

      this.activeBuildings = []; // flat list of buildings in visible/nearby chunks for fast collision
      this.activeTrees = [];
      this.activeProps = [];
      // Two reusable objective props live outside persistent chunk records.
      this.supplies = ["fuel", "stunt"].map(kind => {
        const toy = kind === "stunt" ? "baseball" : null;
        const mesh = toy ? createDistrictToy(toy) : VoxelToon.createPropMesh(kind);
        const prop = { ...PROP_META[kind], kind, toy, mesh, destroyed: true,
          temporary: true, x: 0, z: 0, y: PROP_META[kind].yOffset };
        mesh.visible = false;
        this.worldGroup.add(mesh);
        this.activeProps.push(prop);
        return prop;
      });
      this.activeRides = [];
      this.cars = [];
      this.carGroup = new THREE.Group();
      this.scene.add(this.carGroup);

      // Pooled animated voxel smoke / steam / vapor for all factories (1 InstancedMesh = 1 draw call!)
      this.initFactorySmoke(IS_MOBILE ? 36 : 84);

      this.stats = {
        loadedChunks: 0,
        visibleChunks: 0,
        buildingsDestroyed: 0,
        layersDestroyed: 0,
      };

      this.initCars(IS_MOBILE ? 14 : 26);
      // Synchronously generate the immediate starting neighborhood so frame 1 is rich and instant!
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          this.loadChunk(dx, dz, true);
        }
      }
      this.rebuildActiveLists();
    }

    chunkKey(cx, cz) {
      return `${cx},${cz}`;
    }

    // Reserve distance for turning and for breaking tall stacks over several frames.
    planRoll(buildings, x, z, out) {
      out.first = out.second = null;
      let best = out.range - 4;
      for (const a of buildings) {
        if (a.flattened || !a.layers.length) continue;
        const d = Math.hypot(a.x-x, a.z-z);
        if (d > 26 || d >= best) continue;
        for (const b of buildings) {
          if (a === b || b.flattened || !b.layers.length) continue;
          const cost = d + Math.hypot(a.x-b.x, a.z-b.z) + .55*(a.layers.length+b.layers.length);
          if (cost >= best) continue;
          best = cost;
          out.first = a;
          out.second = b;
        }
      }
      return out.first;
    }

    isCity(x, z) {
      return getChunkBiome(Math.round(x/CHUNK_SIZE), Math.round(z/CHUNK_SIZE)) === "city";
    }

    // Hidden preloaded chunks already reflect the persistent destruction records.
    // A city intersection is safe to land on. Only offer one with a real target.
    // Try each wall face, starting on the street side. Retain the district
    // center if the footprint is obstructed on all four sides.
    wallApproach(wall, out) {
      const cx = Math.round(wall.x/CHUNK_SIZE), cz = Math.round(wall.z/CHUNK_SIZE);
      const chunk = this.chunks.get(this.chunkKey(cx,cz));
      if (!chunk || wall.flattened || !wall.layers.length) return false;
      for (let i=0; i<4; i++) {
        const side = i < 2 ? 1 : -1;
        const x = wall.x + (i%2 ? 0 : side*(wall.x < chunk.wx ? 1 : -1)*(wall.w/2+2.6));
        const z = wall.z + (i%2 ? side*(wall.z < chunk.wz ? 1 : -1)*(wall.d/2+2.6) : 0);
        if (Math.abs(x-chunk.wx)>22 || Math.abs(z-chunk.wz)>22) continue;
        let blocked = false;
        for (const other of chunk.buildings) {
          if (other.flattened || !other.layers.length) continue;
          if (Math.abs(x-other.x)<other.w/2+1.8 && Math.abs(z-other.z)<other.d/2+1.8) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        out.x = x;
        out.z = z;
        return true;
      }
      return false;
    }

    cityDestination(x, z, kind, out) {
      let best = Infinity, destination = null;
      for (const chunk of this.chunks.values()) {
        if (chunk.biome !== "city") continue;
        let count = 0, nearest = null, cost = Infinity;
        for (const b of chunk.buildings) {
          if (b.flattened || !b.layers.length || (kind === "landmarks" && (!b.theme || b.theme === "tower"))) continue;
          count++;
          const rank = Math.hypot(b.x-x, b.z-z) + Math.min(14, 2*b.layers.length);
          if (rank < cost) { cost = rank; nearest = b; }
        }
        if (!nearest) continue;
        if (kind === "roll") {
          nearest = this.planRoll(chunk.buildings, chunk.wx, chunk.wz, out);
          if (!nearest) continue;
        }
        // Prefer a district with enough remaining buildings for the next chain.
        cost -= Math.min(4, count - 1) * 5;
        if (cost >= best) continue;
        best = cost;
        destination = nearest;
        out.x = chunk.wx;
        out.z = chunk.wz;
      }
      if (!destination) this.requestCity(x, z, kind);
      return destination;
    }

    // In large wilderness areas request one additional hidden city at a time.
    // Generation still runs through the normal one-chunk streaming budget.
    requestCity(x, z, kind) {
      const cx = Math.round(x/CHUNK_SIZE), cz = Math.round(z/CHUNK_SIZE);
      if (this.searchX !== cx || this.searchZ !== cz || this.searchKind !== kind) {
        this.searchX = cx;
        this.searchZ = cz;
        this.searchKind = kind;
        this.cityCursor = 0;
        this.searchRadius = 1;
        this.routeChunk = null;
      }
      if (this.routeChunk && !this.chunks.has(this.routeChunk)) return;
      for (let i = 0; i < 128; i++) {
        const radius = this.searchRadius;
        const n = this.cityCursor++, side = Math.floor(n / (radius * 2));
        const offset = n % (radius * 2) - radius;
        const tx = cx + (side === 0 ? offset : side === 1 ? radius : side === 2 ? -offset : -radius);
        const tz = cz + (side === 0 ? -radius : side === 1 ? offset : side === 2 ? radius : -offset);
        if (this.cityCursor >= radius * 8) { this.cityCursor = 0; this.searchRadius++; }
        if (getChunkBiome(tx, tz) !== "city") continue;
        const key = this.chunkKey(tx, tz);
        if (this.chunks.has(key)) continue;
        this.routeChunk = key;
        this.routeX = tx;
        this.routeZ = tz;
        return;
      }
    }

    // Intersections at the centers of city chunks are also traffic spawn lanes.
    nearestCityRoad(x, z, out) {
      const cx = Math.round(x / CHUNK_SIZE), cz = Math.round(z / CHUNK_SIZE);
      let best = Infinity;
      for (let i = cx - 4; i <= cx + 4; i++) {
        for (let j = cz - 4; j <= cz + 4; j++) {
          const d = (i * CHUNK_SIZE - x) ** 2 + (j * CHUNK_SIZE - z) ** 2;
          if (d < 36 || d >= best || getChunkBiome(i, j) !== "city") continue;
          best = d;
          out.x = i * CHUNK_SIZE;
          out.z = j * CHUNK_SIZE;
        }
      }
      return best < Infinity;
    }

    getChunkCoords(x, z) {
      return {
        cx: Math.round(x / CHUNK_SIZE),
        cz: Math.round(z / CHUNK_SIZE),
      };
    }

    /**
     * Directional streaming:
     * - Preloads 1 chunk per frame ahead of movement direction (zero stutter!)
     * - Shows chunks only when within SHOW_DISTANCE
     * - Unloads chunks beyond UNLOAD_RADIUS
     */
    updateStreaming(playerX, playerZ, dirX, dirZ, deferDistantChunks = false) {
      const { cx: pcx, cz: pcz } = this.getChunkCoords(playerX, playerZ);
      const leadX = Math.abs(dirX) > 0.15 ? Math.sign(dirX) : 0;
      const leadZ = Math.abs(dirZ) > 0.15 ? Math.sign(dirZ) : 0;

      // Choose one chunk without sorting or allocating a list every frame.
      let nextX = pcx;
      let nextZ = pcz;
      let bestScore = Infinity;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = pcx + dx;
          const cz = pcz + dz;
          const score = dx * dx + dz * dz;
          if (score < bestScore && !this.chunks.has(this.chunkKey(cx, cz))) {
            bestScore = score;
            nextX = cx;
            nextZ = cz;
          }
        }
      }
      if (bestScore === Infinity && this.routeChunk && !this.chunks.has(this.routeChunk)) {
        nextX = this.routeX;
        nextZ = this.routeZ;
        bestScore = 0;
      }
      if (bestScore === Infinity) {
        for (let dz = -PRELOAD_RADIUS; dz <= PRELOAD_RADIUS; dz++) {
          for (let dx = -PRELOAD_RADIUS; dx <= PRELOAD_RADIUS; dx++) {
            const cx = pcx + dx + leadX;
            const cz = pcz + dz + leadZ;
            const ddx = cx * CHUNK_SIZE - playerX;
            const ddz = cz * CHUNK_SIZE - playerZ;
            const score = ddx * ddx + ddz * ddz - (ddx * dirX + ddz * dirZ) * 28;
            if (score < bestScore && !this.chunks.has(this.chunkKey(cx, cz))) {
              bestScore = score;
              nextX = cx;
              nextZ = cz;
            }
          }
        }
      }

      let changed = false;
      if (bestScore < Infinity) {
        const nearNow = Math.hypot(nextX * CHUNK_SIZE - playerX, nextZ * CHUNK_SIZE - playerZ) <= SHOW_DISTANCE;
        if (nearNow || !deferDistantChunks) {
          this.loadChunk(nextX, nextZ, nearNow);
          changed = nearNow;
        }
      }

      // 2. Toggle visibility (only show when near) and unload far chunks
      let visibleCount = 0;
      for (const [key, chunk] of this.chunks.entries()) {
        const dcx = Math.abs(chunk.cx - pcx);
        const dcz = Math.abs(chunk.cz - pcz);
        if (key !== this.routeChunk && (dcx > UNLOAD_RADIUS || dcz > UNLOAD_RADIUS)) {
          this.worldGroup.remove(chunk.group);
          this.chunks.delete(key);
          changed ||= chunk.group.visible;
          continue;
        }
        const dist = Math.hypot(chunk.wx - playerX, chunk.wz - playerZ);
        const shouldShow = dist <= SHOW_DISTANCE;
        if (chunk.group.visible !== shouldShow) {
          chunk.group.visible = shouldShow;
          changed = true;
        }
        if (shouldShow) visibleCount++;
      }

      this.stats.loadedChunks = this.chunks.size;
      this.stats.visibleChunks = visibleCount;

      if (changed) {
        this.rebuildActiveLists();
      }
    }

    rebuildActiveLists() {
      this.activeBuildings.length = 0;
      this.activeTrees.length = 0;
      this.activeProps.length = 0;
      this.activeProps.push(...this.supplies);
      this.activeRides.length = 0;
      for (const chunk of this.chunks.values()) {
        if (!chunk.group.visible) continue;
        for (let i = 0; i < chunk.buildings.length; i++) {
          this.activeBuildings.push(chunk.buildings[i]);
        }
        for (let i = 0; i < chunk.trees.length; i++) {
          if (!chunk.trees[i].destroyed) {
            this.activeTrees.push(chunk.trees[i]);
          }
        }
        for (let i = 0; i < chunk.props.length; i++) {
          if (!chunk.props[i].destroyed) {
            this.activeProps.push(chunk.props[i]);
          }
        }
        for (let i = 0; i < chunk.rides.length; i++) {
          if (!chunk.rides[i].collected) {
            this.activeRides.push(chunk.rides[i]);
          }
        }
      }
    }

    loadChunk(cx, cz, initiallyVisible) {
      const key = this.chunkKey(cx, cz);
      if (this.chunks.has(key)) return;

      const wx = cx * CHUNK_SIZE;
      const wz = cz * CHUNK_SIZE;
      const rand = mulberry32(hash2D(cx, cz, 2026));

      const group = new THREE.Group();
      group.position.set(wx, 0, wz);
      group.visible = initiallyVisible;

      const biome = getChunkBiome(cx, cz);

      // Ground tile (shared geometry = super fast!)
      const groundMesh = new THREE.Mesh(
        biome === "airport" ? airportGround(cz === -2)
          : biome === "lake"
          ? getSharedLakeGroundGeometry()
          : biome === "nature" || biome === "mountain"
          ? getSharedNatureGroundGeometry()
          : getSharedChunkGroundGeometry(),
        VoxelToon.getToonVertexMaterial()
      );
      groundMesh.receiveShadow = true;
      group.add(groundMesh);

      const buildings = [];
      const trees = [];
      const props = [];
      const rides = [];

      const goals = [];
      const addProp = (propKey, kind, lx, lz, rotY = 0, toy = null) => {
        if (this.destroyedProps.has(propKey)) return;
        const meta = PROP_META[kind];
        const mesh = toy ? createDistrictToy(toy) : kind === "bridge" ? VoxelToon.createBridgeMesh() : VoxelToon.createPropMesh(kind);
        mesh.position.set(lx, toy ? 1.1 + (toy === "rock" ? 5 : 0) : kind === "bridge" ? 0.0 : 0.2, lz);
        mesh.rotation.y = rotY;
        group.add(mesh);
        props.push({
          key: propKey,
          kind,
          toy,
          x: wx + lx,
          y: toy ? mesh.position.y : meta.yOffset,
          z: wz + lz,
          axis: kind === "bridge" ? (Math.abs(rotY) > 0.5 ? "x" : "z") : null,
          radius: meta.radius,
          points: meta.points,
          threat: meta.threat,
          colors: meta.colors,
          word: meta.word,
          mesh,
          chunkGroup: group,
          destroyed: false,
        });
      };

      const addBuilding = (bKey, spec, totalLayers, palette, styleSeed) => {
        const record = this.buildingRecords.get(bKey);
        const destroyedSet = record ? record.destroyedLayers : new Set();

        const bGroup = new THREE.Group();
        bGroup.position.set(spec.lx, 0.2, spec.lz);
        group.add(bGroup);

        const building = {
          key: bKey,
          theme: spec.theme,
          x: wx + spec.lx,
          z: wz + spec.lz,
          w: spec.w,
          d: spec.d,
          layerHeight: LAYER_HEIGHT,
          totalLayers,
          palette,
          group: bGroup,
          layers: [],
          rubbleMesh: null,
          flattened: Boolean(record && record.flattened),
        };

        if (building.flattened) {
          const rubble = VoxelToon.createRubblePileMesh(spec.w, spec.d, palette.wall);
          bGroup.add(rubble);
          building.rubbleMesh = rubble;
        } else {
          // Reconstruct only surviving layers, already settled from ground up!
          let stackIdx = 0;
          for (let orig = 0; orig < totalLayers; orig++) {
            if (destroyedSet.has(orig)) continue;
            const isGround = orig === 0;
            const isRoof = orig === totalLayers - 1;
            const layerMesh = VoxelToon.createBuildingLayerMesh(
              spec.w,
              LAYER_HEIGHT,
              spec.d,
              palette,
              isGround,
              isRoof,
              styleSeed,
              spec.theme
            );
            const y = stackIdx * LAYER_HEIGHT + LAYER_HEIGHT * 0.5;
            layerMesh.position.y = y;
            bGroup.add(layerMesh);
            building.layers.push({
              origIndex: orig,
              mesh: layerMesh,
              y,
              targetY: y,
              vy: 0,
              squash: 0,
              isRoof,
              isGround,
            });
            stackIdx++;
          }
        }

        buildings.push(building);
      };

      if (biome === "airport") {
        const north = cz === -2;
        addProp(`p:${cx}:${cz}:airliner:0`, "airliner", 8, -9, Math.PI / 2);
        addProp(`p:${cx}:${cz}:airliner:1`, "airliner", 8, 10, -Math.PI / 2);
        const theme = north ? "control-tower" : "terminal";
        const spec = north ? { theme, lx: 19, lz: -16, w: 5, d: 6 }
          : { theme, lx: 18, lz: 0, w: 8, d: 18 };
        addBuilding(`b:${cx}:${cz}:${theme}`, spec, north ? 4 : 2, THEME_PALETTES[theme], 0);
        this.worldGroup.add(group);
        this.chunks.set(key, { cx, cz, wx, wz, group, buildings, trees, props, rides, biome });
        return;
      }

      // --- LAKE / WATERFRONT BIOME (Organic lake with translucent water surface so Zilla submerges!) ---
      if (biome === "lake") {
        // Translucent shimmering water surface at y = 0.02 so Zilla & enemies visibly wade/submerge inside!
        group.add(createLakeWaterSurfaceMesh());

        // Floating smashable voxel sailboats!
        for (let b = 0; b < 3; b++) {
          const bx = (rand() * 2 - 1) * 12;
          const bz = (rand() * 2 - 1) * 12;
          addProp(`p:${cx}:${cz}:boat${b}`, "boat", bx, bz, rand() * Math.PI * 2);
        }
        // Giant voxel lilypads with pink lotus flowers!
        for (let l = 0; l < 6; l++) {
          const lx = (rand() * 2 - 1) * 14;
          const lz = (rand() * 2 - 1) * 14;
          addProp(`p:${cx}:${cz}:lily${l}`, "lilypad", lx, lz, rand() * Math.PI * 2);
        }
        // Shore boulders & lush trees around the organic grassy banks!
        addProp(`p:${cx}:${cz}:rock0`, "boulder", -18, -14, 0.4);
        addProp(`p:${cx}:${cz}:rock1`, "boulder", 17, 15, 1.2);
        const shoreCorners = [
          [-20, -19],
          [19, -19],
          [-19, 19],
          [20, 19],
          [-20, -5],
          [-20, 6],
          [20, -9],
          [20, 9],
          [-5, -20],
          [6, 20],
        ];
        shoreCorners.forEach(([tx, tz], tIdx) => {
          const treeKey = `t:${cx}:${cz}:lake${tIdx}`;
          if (this.destroyedTrees.has(treeKey)) return;
          const mesh = VoxelToon.createTreeMesh(tIdx % 2);
          mesh.position.set(tx, 0.22, tz);
          group.add(mesh);
          trees.push({
            key: treeKey,
            x: wx + tx,
            z: wz + tz,
            radius: 1.25,
            mesh,
            chunkGroup: group,
            destroyed: false,
          });
        });

        this.worldGroup.add(group);
        this.chunks.set(key, { cx, cz, wx, wz, group, buildings, trees, props, rides, biome: "lake" });
        return;
      }

      if (biome === "mountain") {
        const damage = this.mountainDamage.get(key) || 0;
        const terraces = getMountainGeometries().map((geometry, i) => {
          if (damage & (1 << i)) return null;
          const mesh = new THREE.Mesh(geometry, VoxelToon.getToonVertexMaterial());
          mesh.receiveShadow = true;
          group.add(mesh);
          return mesh;
        });
        addProp(`p:${cx}:${cz}:trailrock`, "stunt", 0, 0, 0, "rock");
        addProp(`p:${cx}:${cz}:trailbench`, "bench", 10, -10);
        this.worldGroup.add(group);
        this.chunks.set(key, { cx, cz, wx, wz, group, buildings, trees, props, rides, biome, terraces });
        return;
      }

      // --- NATURE / FOREST / SOIL BIOME (Pure soil, grass, dense trees, boulders, logs, optional cabin!) ---
      if (biome === "nature") {
        // Optional rustic 2-layer wooden cabin / barn in ~30% of forest chunks
        if (rand() < 0.3) {
          const lx = (rand() < 0.5 ? -1 : 1) * 13;
          const lz = (rand() < 0.5 ? -1 : 1) * 13;
          const bKey = `b:${cx}:${cz}:cabin`;
          const totalLayers = 2;
          const palette = THEME_PALETTES.cabin;
          const record = this.buildingRecords.get(bKey);
          const destroyedSet = record ? record.destroyedLayers : new Set();
          const bGroup = new THREE.Group();
          bGroup.position.set(lx, 0.2, lz);
          group.add(bGroup);
          const building = {
            key: bKey,
            theme: "cabin",
            x: wx + lx,
            z: wz + lz,
            w: 7.4,
            d: 7.4,
            layerHeight: LAYER_HEIGHT,
            totalLayers,
            palette,
            group: bGroup,
            layers: [],
            rubbleMesh: null,
            flattened: Boolean(record && record.flattened),
          };
          if (building.flattened) {
            const rubble = VoxelToon.createRubblePileMesh(7.4, 7.4, palette.wall);
            bGroup.add(rubble);
            building.rubbleMesh = rubble;
          } else {
            let stackIdx = 0;
            for (let orig = 0; orig < totalLayers; orig++) {
              if (destroyedSet.has(orig)) continue;
              const layerMesh = VoxelToon.createBuildingLayerMesh(
                7.4, LAYER_HEIGHT, 7.4, palette, orig === 0, orig === totalLayers - 1, 0, "cabin"
              );
              const y = stackIdx * LAYER_HEIGHT + LAYER_HEIGHT * 0.5;
              layerMesh.position.y = y;
              bGroup.add(layerMesh);
              building.layers.push({ origIndex: orig, mesh: layerMesh, y, targetY: y, vy: 0, squash: 0, isRoof: orig === totalLayers - 1, isGround: orig === 0 });
              stackIdx++;
            }
          }
          buildings.push(building);
        }

        // Dense groves of oak & pine voxel trees!
        const treeCount = 16 + Math.floor(rand() * 8);
        for (let t = 0; t < treeCount; t++) {
          const tx = (rand() * 2 - 1) * (CHUNK_SIZE * 0.44);
          const tz = (rand() * 2 - 1) * (CHUNK_SIZE * 0.44);
          // Keep dirt trails & cabin footprint clear
          if (Math.abs(tx) < 3.6 || Math.abs(tz) < 3.6) continue;
          if (buildings.length > 0 && Math.hypot(wx + tx - buildings[0].x, wz + tz - buildings[0].z) < 6.5) continue;
          const treeKey = `t:${cx}:${cz}:nat${t}`;
          if (this.destroyedTrees.has(treeKey)) continue;
          const variant = Math.floor(rand() * 2);
          const mesh = VoxelToon.createTreeMesh(variant);
          mesh.position.set(tx, 0.16, tz);
          const s = 0.85 + rand() * 0.55;
          mesh.scale.set(s, s, s);
          group.add(mesh);
          trees.push({
            key: treeKey,
            x: wx + tx,
            z: wz + tz,
            radius: 1.25 * s,
            mesh,
            chunkGroup: group,
            destroyed: false,
          });
        }

        // Chunky voxel boulders & fallen mossy logs scattered across the soil & grass!
        for (let p = 0; p < 6; p++) {
          const px = (rand() * 2 - 1) * (CHUNK_SIZE * 0.42);
          const pz = (rand() * 2 - 1) * (CHUNK_SIZE * 0.42);
          if (Math.abs(px) < 3.6 || Math.abs(pz) < 3.6) continue;
          if (buildings.length > 0 && Math.hypot(wx + px - buildings[0].x, wz + pz - buildings[0].z) < 6.5) continue;
          const kind = p % 2 === 0 ? "boulder" : "log";
          addProp(`p:${cx}:${cz}:nat${p}`, kind, px, pz, rand() * Math.PI);
        }

        this.worldGroup.add(group);
        this.chunks.set(key, { cx, cz, wx, wz, group, buildings, trees, props, rides, biome: "nature", natureBiome: true });
        return;
      }

      // Inclined/Declined Road Bridge aligned right along a city avenue so cars & Zilla drive over it!
      if ((cx === 0 && cz === 0) || rand() < 0.35) {
        const alongZ = (cx === 0 && cz === 0) ? true : rand() < 0.5;
        const offset = (cx === 0 && cz === 0) ? 14 : rand() < 0.5 ? 14 : -14;
        if (alongZ) {
          addProp(`p:${cx}:${cz}:bridge`, "bridge", 0, offset, 0);
        } else {
          addProp(`p:${cx}:${cz}:bridge`, "bridge", offset, 0, Math.PI * 0.5);
        }
      }

      // 4 city block quadrants inside this chunk
      const quadOffsets = [
        [-14.5, -14.5],
        [14.5, -14.5],
        [-14.5, 14.5],
        [14.5, 14.5],
      ];

      quadOffsets.forEach(([qx, qz], qIdx) => {
        const siteSeed = hash2D(cx, cz, qIdx + 703);
        let site;
        if (cx === 0 && cz === 1 && qIdx < 2) site = qIdx === 0 ? "construction" : "police";
        else if (cx === 0 && cz === 1 && qIdx === 2) site = "factory";
        else if (cx === 1 && cz === 1 && qIdx === 0) site = "military";
        else if (cx === 1 && cz === 1 && qIdx >= 1) site = "factory";
        else if ((Math.abs(cx) > 1 || Math.abs(cz) > 1) && siteSeed % 11 === 0) {
          site = ["construction", "military", "police", "factory", "factory"][(siteSeed >>> 8) % 5];
        }
        if (site) {
          const pad = new THREE.Mesh(getSitePad(site), VoxelToon.getToonVertexMaterial());
          pad.position.set(qx, 0, qz);
          pad.receiveShadow = true;
          group.add(pad);
          for (const [i, [kind, dx, dz]] of SITE_PROPS[site].entries()) {
            addProp(`p:${cx}:${cz}:${qIdx}:${site}:${i}`, kind, qx + dx, qz + dz);
          }
          if (site === "factory") {
            // Showcase all 4 distinct large factory variations across industrial yards!
            const fIdx = (cx === 0 && cz === 1) ? 0
              : (cx === 1 && cz === 1) ? (qIdx % FACTORY_THEMES.length)
              : (siteSeed >>> 12) % FACTORY_THEMES.length;
            const theme = FACTORY_THEMES[fIdx];
            const layers = theme === "factory-power" || theme === "factory-smelter" ? 3 : 2 + ((siteSeed >>> 16) % 2);
            const spec = { theme, lx: qx, lz: qz - 1.2, w: 13.4, d: 11.4 };
            addBuilding(`b:${cx}:${cz}:${qIdx}:${site}`, spec, layers, THEME_PALETTES[theme], fIdx);
          } else if (site !== "construction") {
            const theme = site === "military" ? "barracks" : "police";
            const spec = { theme, lx: qx, lz: qz + (site === "military" ? 3 : -2), w: site === "military" ? 5.5 : 12, d: 7 };
            if (site === "military") spec.lx -= 4;
            addBuilding(`b:${cx}:${cz}:${qIdx}:${site}`, spec, site === "military" ? 1 : 2, THEME_PALETTES[theme], 0);
          }
          return;
        }
        const sportSeed = hash2D(cx, cz, qIdx + 400);
        const sport = cx === 0 && cz === -1 ? sportTypes[qIdx]
          : cx === 1 && cz === -1 && qIdx < 2 ? sportTypes[qIdx + 4]
          : (cx !== 0 || cz !== 0) && sportSeed % 9 === 0 ? sportTypes[(sportSeed >>> 8) % sportTypes.length] : null;
        if (sport) {
          const field = new THREE.Mesh(getSportGeometry(sport), VoxelToon.getToonVertexMaterial());
          field.position.set(qx, 0, qz);
          group.add(field);
          addProp(`p:${cx}:${cz}:${qIdx}:toy`, "stunt", qx + 3, qz, 0, sport);
          if (sport === "soccer") {
            goals.push({ x: wx + qx, z: wz + qz - 7.2 }, { x: wx + qx, z: wz + qz + 7.2 });
          }
          addProp(`p:${cx}:${cz}:${qIdx}:spectatorbench`, "bench", qx - 8.7, qz, Math.PI / 2);
          return;
        }
        const residential = (cx === 1 && cz === 0) || ((cx !== 0 || cz !== 0) && hash2D(cx, cz, 401) % 6 === 0);
        const isPark = (cx === 0 && cz === 0 && qIdx === 3) || (!(cx === 0 && cz === 0) && rand() < 0.18);
        if (isPark) {
          // Lush green voxel park plaza with central Fountain, Benches, and Trees!
          const grassGeom = VoxelToon.buildVoxelGeometry([
            { x: qx, y: 0.24, z: qz, w: 15.8, h: 0.14, d: 15.8, color: 0x22c55e },
            { x: qx, y: 0.27, z: qz, w: 15.8, h: 0.12, d: 2.6, color: 0x94a3b8 }, // cross path X
            { x: qx, y: 0.27, z: qz, w: 2.6, h: 0.12, d: 15.8, color: 0x94a3b8 }, // cross path Z
          ]);
          const grassMesh = new THREE.Mesh(grassGeom, VoxelToon.getToonVertexMaterial());
          grassMesh.receiveShadow = true;
          group.add(grassMesh);

          // Central park fountain!
          addProp(`p:${cx}:${cz}:${qIdx}:fountain`, "fountain", qx, qz, 0);
          // Park benches facing fountain
          addProp(`p:${cx}:${cz}:${qIdx}:b0`, "bench", qx - 4.2, qz, Math.PI * 0.5);
          addProp(`p:${cx}:${cz}:${qIdx}:b1`, "bench", qx + 4.2, qz, -Math.PI * 0.5);

          const parkTreeSpots = [
            [-5.2, -5.2],
            [5.2, -5.2],
            [-5.2, 5.2],
            [5.2, 5.2],
          ];
          parkTreeSpots.forEach(([tx, tz], tIdx) => {
            const treeKey = `t:${cx}:${cz}:${qIdx}:${tIdx}`;
            if (this.destroyedTrees.has(treeKey)) return;
            const variant = Math.floor(rand() * 2);
            const mesh = VoxelToon.createTreeMesh(variant);
            mesh.position.set(qx + tx, 0.22, qz + tz);
            group.add(mesh);
            trees.push({
              key: treeKey,
              x: wx + qx + tx,
              z: wz + qz + tz,
              radius: 1.25,
              mesh,
              chunkGroup: group,
              destroyed: false,
            });
          });
          return;
        }

        // Choose a themed landmark, towering skyscraper, or classic city tower!
        const startThemes = ["restaurant", "gym", "donut", "skyscraper"];
        let chosenTheme;
        if (cx === 0 && cz === 0) {
          chosenTheme = startThemes[qIdx % startThemes.length];
        } else {
          const roll = rand();
          if (roll < 0.11) chosenTheme = "restaurant";
          else if (roll < 0.2) chosenTheme = "gym";
          else if (roll < 0.28) chosenTheme = "donut";
          else if (roll < 0.35) chosenTheme = "hospital";
          else if (roll < 0.42) chosenTheme = "mall";
          else if (roll < 0.48) chosenTheme = "civic";
          else if (roll < 0.62) chosenTheme = FACTORY_THEMES[Math.floor(rand() * FACTORY_THEMES.length)];
          else if (roll < 0.78) chosenTheme = "skyscraper";
          else chosenTheme = "tower";
        }

        // Building lot! Landmarks and large factories get a full wide lot; towers sometimes split into 2
        const isLargeFactory = chosenTheme.startsWith("factory-");
        const doubleLot = chosenTheme === "tower" && rand() < 0.38;
        const specs = residential
          ? [-1, 1].map((side, i) => ({
              lx: qx + side * 4, lz: qz, w: 5.8, d: 7, slot: qIdx * 2 + i, theme: "house",
            }))
          : doubleLot
          ? [
              { lx: qx - 3.9, lz: qz, w: 6.4, d: 11.2, slot: qIdx * 2, theme: "tower" },
              { lx: qx + 3.9, lz: qz, w: 6.4, d: 11.2, slot: qIdx * 2 + 1, theme: "tower" },
            ]
          : [
              {
                lx: qx,
                lz: qz,
                w: isLargeFactory ? 13.4 : chosenTheme === "mall" ? 12.0 : 8.8 + Math.floor(rand() * 3) * 1.4,
                d: isLargeFactory ? 11.8 : chosenTheme === "mall" ? 12.0 : 8.8 + Math.floor(rand() * 3) * 1.4,
                slot: qIdx * 2,
                theme: chosenTheme,
              },
            ];

        for (const spec of specs) {
          const bKey = `b:${cx}:${cz}:${spec.slot}`;
          let totalLayers;
          if (spec.theme === "house") totalLayers = 1;
          else if (spec.theme === "restaurant" || spec.theme === "donut") totalLayers = 2 + Math.floor(rand() * 2);
          else if (spec.theme.startsWith("factory-")) totalLayers = 2 + Math.floor(rand() * 2);
          else if (spec.theme === "gym" || spec.theme === "mall") totalLayers = 3 + Math.floor(rand() * 2);
          else if (spec.theme === "hospital" || spec.theme === "civic") totalLayers = 4 + Math.floor(rand() * 2);
          else if (spec.theme === "skyscraper") totalLayers = IS_MOBILE ? 6 + Math.floor(rand() * 3) : 10 + Math.floor(rand() * 6); // Towering skyscrapers (lean on mobile!)
          else totalLayers = 4 + Math.floor(rand() * 5);

          const palette = THEME_PALETTES[spec.theme] || PALETTES[Math.floor(rand() * PALETTES.length)];
          const styleSeed = Math.floor(rand() * 100);

          addBuilding(bKey, spec, totalLayers, palette, styleSeed);
        }

        // Sidewalk street props: trees, streetlamps, fire hydrants, and bus stops!
        const cornerSignX = qx < 0 ? 1 : -1;
        const cornerSignZ = qz < 0 ? 1 : -1;
        const sidewalkSpots = [
          [qx + cornerSignX * 8.2, qz + cornerSignZ * 8.2],
          [qx + cornerSignX * 8.2, qz - cornerSignZ * 5.0],
        ];
        sidewalkSpots.forEach(([tx, tz], tIdx) => {
          const r = rand();
          if (cx === 0 && cz === 0 && qIdx === 0 && tIdx === 0) {
            // Guaranteed explosive fuel cluster right near start!
            addProp(`p:0:0:0:fuel0`, "fuel", tx, tz, 0);
          } else if (r < 0.36) {
            const treeKey = `t:${cx}:${cz}:${qIdx}:sw${tIdx}`;
            if (this.destroyedTrees.has(treeKey)) return;
            const variant = Math.floor(rand() * 2);
            const mesh = VoxelToon.createTreeMesh(variant);
            mesh.position.set(tx, 0.18, tz);
            group.add(mesh);
            trees.push({
              key: treeKey,
              x: wx + tx,
              z: wz + tz,
              radius: 1.2,
              mesh,
              chunkGroup: group,
              destroyed: false,
            });
          } else if (r < 0.54) {
            addProp(`p:${cx}:${cz}:${qIdx}:fuel${tIdx}`, "fuel", tx, tz, 0);
          } else if (r < 0.72) {
            addProp(`p:${cx}:${cz}:${qIdx}:lamp${tIdx}`, "lamp", tx, tz, cornerSignX > 0 ? 0 : Math.PI);
          } else if (r < 0.87) {
            addProp(`p:${cx}:${cz}:${qIdx}:hyd${tIdx}`, "hydrant", tx, tz, 0);
          } else {
            addProp(`p:${cx}:${cz}:${qIdx}:bus${tIdx}`, "bus-stop", tx, tz, cornerSignZ > 0 ? 0 : Math.PI);
          }
        });
      });

      this.worldGroup.add(group);
      this.chunks.set(key, { cx, cz, wx, wz, group, buildings, trees, props, rides, goals, biome });
    }

    /**
     * Destroy a specific horizontal layer of a building!
     * All layers above it immediately fall down with gravity and squash on landing!
     */
    destroyBuildingLayer(building, stackIdx) {
      if (!building || building.flattened || stackIdx < 0 || stackIdx >= building.layers.length) {
        return null;
      }

      const layer = building.layers[stackIdx];
      const worldY = 0.2 + layer.y;

      // Persist destruction state so returning later remembers this exact damage
      let record = this.buildingRecords.get(building.key);
      if (!record) {
        record = { destroyedLayers: new Set(), flattened: false };
        this.buildingRecords.set(building.key, record);
      }
      record.destroyedLayers.add(layer.origIndex);

      // Remove destroyed layer mesh
      building.group.remove(layer.mesh);
      building.layers.splice(stackIdx, 1);
      this.stats.layersDestroyed++;

      // Every layer ABOVE now drops down to its new targetY, and all remaining layers wobble!
      let droppedCount = 0;
      for (let i = 0; i < building.layers.length; i++) {
        const l = building.layers[i];
        l.wobble = 1.0;
        l.wobbleDir = (i % 2 === 0 ? 1 : -1) * (0.8 + Math.random() * 0.4);
        const newTargetY = i * building.layerHeight + building.layerHeight * 0.5;
        if (l.y > newTargetY + 0.01) {
          l.targetY = newTargetY;
          l.vy = Math.min(l.vy, -3.5); // crisp initial drop kick
          droppedCount++;
        } else {
          l.targetY = newTargetY;
        }
      }

      let flattenedNow = false;
      if (building.layers.length === 0) {
        building.flattened = true;
        record.flattened = true;
        flattenedNow = true;
        this.stats.buildingsDestroyed++;
        const rubble = VoxelToon.createRubblePileMesh(building.w, building.d, building.palette.wall);
        building.group.add(rubble);
        building.rubbleMesh = rubble;
      }

      return {
        x: building.x,
        y: worldY,
        z: building.z,
        w: building.w,
        d: building.d,
        theme: building.theme,
        color: building.palette.wall,
        trimColor: building.palette.trim,
        accentColor: building.palette.accent,
        droppedCount,
        flattenedNow,
        remainingLayers: building.layers.length,
      };
    }

    destroyTree(tree) {
      if (!tree || tree.destroyed) return false;
      tree.destroyed = true;
      this.destroyedTrees.add(tree.key);
      tree.chunkGroup.remove(tree.mesh);
      return true;
    }

    clearMissionProps() {
      for (const prop of this.supplies) {
        prop.destroyed = true;
        prop.mesh.visible = false;
      }
    }

    supplyMissionProp(kind, x, z) {
      const prop = this.supplies[kind === "fuel" ? 0 : 1];
      if (!prop.destroyed && Math.hypot(prop.x-x, prop.z-z) < 36) return prop;
      // Use a clear street in a loaded city. Keep destructible scenery intact.
      let best = Infinity, px = 0, pz = 0;
      for (const chunk of this.chunks.values()) {
        if (!chunk.group.visible || chunk.biome !== "city") continue;
        for (let i = 0; i < 8; i++) {
          const dx = (i & 1 ? -1 : 1) * (i & 4 ? 16 : 8);
          const tx = chunk.wx + (i & 2 ? dx : 0);
          const tz = chunk.wz + (i & 2 ? 0 : dx);
          const distance = Math.hypot(tx-x, tz-z);
          if (distance < 6 || distance >= best || distance > 35) continue;
          let clear = true;
          for (const other of this.activeProps) {
            if (other !== prop && !other.destroyed && Math.hypot(tx-other.x,tz-other.z) < prop.radius+other.radius) {
              clear = false;
              break;
            }
          }
          if (clear) { best = distance; px = tx; pz = tz; }
        }
      }
      if (!Number.isFinite(best)) return null;
      prop.destroyed = false;
      prop.x = px;
      prop.z = pz;
      prop.mesh.position.set(px, prop.toy ? prop.y : .2, pz);
      prop.mesh.visible = true;
      return prop;
    }

    destroyProp(prop) {
      if (!prop || prop.destroyed) return false;
      prop.destroyed = true;
      if (prop.temporary) {
        prop.mesh.visible = false;
        return true;
      }
      this.destroyedProps.add(prop.key);
      prop.chunkGroup.remove(prop.mesh);
      return true;
    }

    collectRide(ride) {
      if (!ride || ride.collected) return false;
      ride.collected = true;
      this.collectedRides.add(ride.key);
      ride.chunkGroup.remove(ride.mesh);
      return true;
    }

    /**
     * Sample elevation & slope pitch of any intact inclined/declined road bridge at (x, z).
     * Returns { y, slope, axis, prop } or null if not on a bridge.
     */
    getBridgeSample(x, z) {
      for (let i = 0; i < this.activeProps.length; i++) {
        const p = this.activeProps[i];
        if (p.destroyed || p.kind !== "bridge") continue;
        const along = p.axis === "x" ? x - p.x : z - p.z;
        const across = p.axis === "x" ? z - p.z : x - p.x;
        if (Math.abs(across) > 4.7 || Math.abs(along) > 11.0) continue;
        const absA = Math.abs(along);
        if (absA <= 5.0) {
          return { y: 3.22, slope: 0, axis: p.axis, prop: p };
        }
        const t = 1 - (absA - 5.0) / 6.0;
        const y = Math.max(0.05, 3.22 * t);
        // Positive slope when climbing along +axis, negative when descending along +axis
        const slope = along < 0 ? 0.48 : -0.48;
        return { y, slope, axis: p.axis, prop: p };
      }
      return null;
    }

    crossesSoccerGoal(fromX, fromZ, x, y, z) {
      if (y > 2.5 || z === fromZ) return false;
      for (const chunk of this.chunks.values()) {
        if (!chunk.group.visible || !chunk.goals) continue;
        for (const goal of chunk.goals) {
          const cross = (goal.z - fromZ) / (z - fromZ);
          if (cross > 0 && cross <= 1 && Math.abs(fromX + (x - fromX) * cross - goal.x) < 2) return true;
        }
      }
      return false;
    }

    // Remove the nearest exposed terrace in reach. Each terrace reaches
    // the ground, so removing an outer tier leaves a solid, narrower peak.
    breakMountainAt(x, y, z, radius, verticalReach) {
      let closest = Infinity;
      let hitChunk, hitKey, hitIndex, hitX, hitY, hitZ, hitColor;
      for (const [key, chunk] of this.chunks) {
        if (!chunk.terraces || !chunk.group.visible) continue;
        if (Math.abs(x - chunk.wx) > CHUNK_SIZE / 2 + radius ||
            Math.abs(z - chunk.wz) > CHUNK_SIZE / 2 + radius) continue;
        for (let i = chunk.terraces.length - 1; i >= 0; i--) {
          if (!chunk.terraces[i]) continue;
          for (const box of mountainTerraces[i].boxes) {
            const tx = chunk.wx + box.x, tz = chunk.wz + box.z;
            const px = Math.max(tx - box.w/2, Math.min(tx + box.w/2, x));
            const pz = Math.max(tz - 1, Math.min(tz + 1, z));
            const dy = Math.max(0, y - box.h, -y);
            const distance = (x - px) ** 2 + (z - pz) ** 2;
            if (dy > verticalReach || distance > radius*radius || distance >= closest) continue;
            closest = distance;
            hitKey = key;
            hitChunk = chunk;
            hitIndex = i;
            hitX = px;
            hitY = Math.min(box.h, Math.max(.2, y));
            hitZ = pz;
            hitColor = box.color;
          }
        }
      }
      if (!hitChunk) return null;
      hitChunk.group.remove(hitChunk.terraces[hitIndex]);
      hitChunk.terraces[hitIndex] = null;
      this.mountainDamage.set(hitKey, (this.mountainDamage.get(hitKey) || 0) | (1 << hitIndex));
      return { x: hitX, y: hitY, z: hitZ, color: hitColor };
    }

    mountainFloorAt(x, z) {
      const cx = Math.floor((x + CHUNK_SIZE / 2) / CHUNK_SIZE);
      const cz = Math.floor((z + CHUNK_SIZE / 2) / CHUNK_SIZE);
      if (getChunkBiome(cx, cz) !== "mountain") return 0.2;
      const lx = x - cx * CHUNK_SIZE;
      const lz = z - cz * CHUNK_SIZE;
      const cell = mountainHeights[Math.floor((lz+24)/2)*24 + Math.floor((lx+24)/2)];
      if (!cell) return .2;
      const damage = this.mountainDamage.get(this.chunkKey(cx, cz)) || 0;
      const start = cell & 16 ? 5 : 0;
      const level = cell & 15;
      for (let i = (level-1) >> 1; i >= 0; i--) {
        if (!(damage & (1 << (start+i)))) return 2 * Math.min(level, 2*i+2);
      }
      return .2;
    }

    isInWater(x, z) {
      const { cx, cz } = this.getChunkCoords(x, z);
      const chunk = this.chunks.get(this.chunkKey(cx, cz));
      if (!chunk || chunk.biome !== "lake") return false;
      const lx = x - chunk.wx;
      const lz = z - chunk.wz;
      // Keep outer grassy banks dry, interior lake basin wet!
      if (Math.abs(lx) > 16.5 || Math.abs(lz) > 16.5) return false;
      // Keep little grassy island & east wooden pier dry
      if (Math.abs(lx + 7) < 2.6 && Math.abs(lz - 6) < 2.3) return false;
      if (lx > 10.5 && Math.abs(lz + 1) < 1.9) return false;
      return true;
    }

    updateRides(dt, time) {
      for (let i = 0; i < this.activeRides.length; i++) {
        const r = this.activeRides[i];
        if (r.collected) continue;
        const part = r.mesh.userData.part;
        const halo = r.mesh.userData.halo;
        if (part) {
          part.rotation.y += 2.2 * dt;
          part.position.y = 0.55 + Math.sin(time * 3.8 + r.phase) * 0.28;
        }
        if (halo) {
          halo.scale.setScalar(0.92 + Math.sin(time * 5 + r.phase) * 0.14);
        }
      }
    }

    getBuildingTopY(building) {
      if (!building || building.flattened || building.layers.length === 0) return 0.2;
      const topLayer = building.layers[building.layers.length - 1];
      return 0.2 + topLayer.y + building.layerHeight * 0.5;
    }

    initFactorySmoke(capacity) {
      this._smokeDummy = new THREE.Object3D();
      this._smokeColor = new THREE.Color();
      this._smokeZeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
      const smokeMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      this.factorySmokeMesh = new THREE.InstancedMesh(VoxelToon.getUnitBox(), smokeMat, capacity);
      this.factorySmokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.factorySmokeMesh.frustumCulled = false;
      this.scene.add(this.factorySmokeMesh);
      this.factorySmokePuffs = [];
      for (let i = 0; i < capacity; i++) {
        this.factorySmokeMesh.setMatrixAt(i, this._smokeZeroMat);
        this.factorySmokeMesh.setColorAt(i, this._smokeColor.setHex(0xe2e8f0));
        this.factorySmokePuffs.push({
          active: false,
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: 0,
          ry: 0,
          spin: 0,
          life: 0,
          maxLife: 2.2,
          baseSize: 1.2,
          peakSize: 2.6,
        });
      }
      this.factorySmokeMesh.instanceMatrix.needsUpdate = true;
      if (this.factorySmokeMesh.instanceColor) this.factorySmokeMesh.instanceColor.needsUpdate = true;
      this.smokeCursor = 0;
    }

    spawnFactorySmokePuff(x, y, z, baseSize, peakSize, riseSpeed, maxLife, colorHex) {
      const idx = this.smokeCursor;
      this.smokeCursor = (this.smokeCursor + 1) % this.factorySmokePuffs.length;
      const p = this.factorySmokePuffs[idx];
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.45;
      p.y = y;
      p.z = z + (Math.random() - 0.5) * 0.45;
      p.vx = 1.15 + Math.random() * 0.85; // gentle city breeze drift
      p.vy = riseSpeed * (0.85 + Math.random() * 0.3);
      p.vz = -0.35 + (Math.random() - 0.5) * 0.7;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.spin = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.9);
      p.maxLife = maxLife * (0.85 + Math.random() * 0.3);
      p.life = p.maxLife;
      p.baseSize = baseSize;
      p.peakSize = peakSize;
      this.factorySmokeMesh.setColorAt(idx, this._smokeColor.setHex(colorHex));
      if (this.factorySmokeMesh.instanceColor) this.factorySmokeMesh.instanceColor.needsUpdate = true;
    }

    updateFactorySmoke(dt) {
      // Emit rising smoke, steam, and chemical vapor from intact factory roofs!
      for (let i = 0; i < this.activeBuildings.length; i++) {
        const b = this.activeBuildings[i];
        if (b.flattened || !b.layers.length) continue;
        const theme = b.theme;
        if (theme !== "factory-smelter" && theme !== "factory-power" && theme !== "factory-chem") continue;
        const top = b.layers[b.layers.length - 1];
        if (!top.isRoof) continue;

        b.smokeTimer = (b.smokeTimer ?? Math.random() * 0.4) - dt;
        if (b.smokeTimer > 0) continue;

        const roofY = 0.2 + top.y + b.layerHeight * 0.5;
        if (theme === "factory-smelter") {
          b.smokeTimer = IS_MOBILE ? 0.38 : 0.24;
          b.smokeStackIdx = ((b.smokeStackIdx ?? 0) + 1) % 3;
          const s = b.smokeStackIdx;
          const sx = b.x + b.w * 0.22;
          const sz = b.z - b.d * 0.28 + s * (b.d * 0.28);
          const sh = 4.6 + (s === 1 ? 1.4 : 0);
          const col = Math.random() < 0.5 ? 0xe2e8f0 : 0x94a3b8;
          this.spawnFactorySmokePuff(sx, roofY + sh + 0.55, sz, 1.05, 2.65, 3.2, 2.4, col);
        } else if (theme === "factory-power") {
          b.smokeTimer = IS_MOBILE ? 0.42 : 0.26;
          const col = Math.random() < 0.55 ? 0xf8fafc : 0xe0f2fe;
          this.spawnFactorySmokePuff(b.x - b.w * 0.16, roofY + 5.1, b.z - 0.3, 1.85, 4.1, 3.6, 2.7, col);
        } else if (theme === "factory-chem") {
          b.smokeTimer = IS_MOBILE ? 0.55 : 0.34;
          const col = Math.random() < 0.5 ? 0x4ade80 : 0x86efac;
          this.spawnFactorySmokePuff(b.x + (Math.random() - 0.5) * 2.4, roofY + 1.75, b.z + b.d * 0.25, 0.72, 1.75, 2.2, 1.8, col);
        }
      }

      let dirty = false;
      for (let i = 0; i < this.factorySmokePuffs.length; i++) {
        const p = this.factorySmokePuffs[i];
        if (!p.active) continue;
        dirty = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          this.factorySmokeMesh.setMatrixAt(i, this._smokeZeroMat);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.spin * dt;
        p.ry += p.spin * 0.7 * dt;
        const t = 1 - p.life / p.maxLife;
        // Swell smoothly into a big cartoon cloud, then shrink away cleanly at the top!
        const size = t < 0.65
          ? p.baseSize + (p.peakSize - p.baseSize) * (t / 0.65)
          : p.peakSize * Math.max(0.01, (1 - t) / 0.35);
        this._smokeDummy.position.set(p.x, p.y, p.z);
        this._smokeDummy.rotation.set(p.rx, p.ry, 0);
        this._smokeDummy.scale.setScalar(size);
        this._smokeDummy.updateMatrix();
        this.factorySmokeMesh.setMatrixAt(i, this._smokeDummy.matrix);
      }
      if (dirty) this.factorySmokeMesh.instanceMatrix.needsUpdate = true;
    }

    /**
     * Animate falling building layers and squash-and-stretch bounces!
     */
    updateBuildings(dt) {
      this.updateFactorySmoke(dt);
      let landedAny = false;
      for (let i = 0; i < this.activeBuildings.length; i++) {
        const b = this.activeBuildings[i];
        if (b.flattened) continue;
        for (let j = 0; j < b.layers.length; j++) {
          const l = b.layers[j];
          if (l.y > l.targetY) {
            l.vy -= 56 * dt;
            l.y += l.vy * dt;
            if (l.y <= l.targetY) {
              l.y = l.targetY;
              l.vy = 0;
              l.squash = 1.0;
              landedAny = true;
              if (this.callbacks.onLayerLand) {
                this.callbacks.onLayerLand(b.x, 0.2 + l.y - b.layerHeight * 0.5, b.z, b.w, b.d);
              }
            }
            l.mesh.position.y = l.y;
          }
          if (l.squash > 0) {
            l.squash = Math.max(0, l.squash - dt * 5.2);
            const s = Math.sin(l.squash * Math.PI);
            l.mesh.scale.set(1 + s * 0.18, 1 - s * 0.26, 1 + s * 0.18);
          } else if (l.mesh.scale.y !== 1) {
            l.mesh.scale.set(1, 1, 1);
          }
          if (l.wobble > 0) {
            l.wobble = Math.max(0, l.wobble - dt * 3.8);
            const w = Math.sin(l.wobble * Math.PI * 3.5) * l.wobble * 0.09 * (l.wobbleDir || 1);
            l.mesh.rotation.z = w;
            l.mesh.rotation.x = w * 0.6;
          } else if (l.mesh.rotation.z !== 0) {
            l.mesh.rotation.z = 0;
            l.mesh.rotation.x = 0;
          }
        }
      }
      return landedAny;
    }

    // --- Living City Traffic (Voxel Cars) ---

    initCars(count) {
      for (let i = 0; i < count; i++) {
        const color = CAR_COLORS[i % CAR_COLORS.length];
        const isTruck = i % 4 === 0;
        const mesh = VoxelToon.createCarMesh(color, isTruck);
        this.carGroup.add(mesh);
        const car = {
          mesh,
          color,
          isTruck,
          axis: i % 2 === 0 ? "x" : "z",
          dir: i % 4 < 2 ? 1 : -1,
          speed: (isTruck ? 8.5 : 12 + (i % 5) * 1.8),
          x: 0,
          z: 0,
          radius: isTruck ? 1.7 : 1.35,
          respawnTimer: 0,
          alive: true,
        };
        this.placeCarNear(car, 0, 0, true);
        this.cars.push(car);
      }
    }

    placeCarNear(car, px, pz, initial = false) {
      const { cx, cz } = this.getChunkCoords(px, pz);
      // Try up to 8 times to place the car strictly on a CITY road (NEVER in a lake or forest!)
      for (let attempt = 0; attempt < 8; attempt++) {
        const offsetChunk = Math.floor(Math.random() * 3) - 1;
        car.axis = Math.random() < 0.5 ? "x" : "z";
        car.dir = Math.random() < 0.5 ? 1 : -1;

        let nx = 0;
        let nz = 0;
        if (car.axis === "x") {
          const roadZ = (cz + offsetChunk) * CHUNK_SIZE + (car.dir > 0 ? 2.4 : -2.4);
          const span = initial ? (Math.random() * 2 - 1) * 60 : -car.dir * (45 + Math.random() * 25);
          nx = px + span;
          nz = roadZ;
        } else {
          const roadX = (cx + offsetChunk) * CHUNK_SIZE + (car.dir > 0 ? -2.4 : 2.4);
          const span = initial ? (Math.random() * 2 - 1) * 60 : -car.dir * (45 + Math.random() * 25);
          nx = roadX;
          nz = pz + span;
        }

        const cCoord = this.getChunkCoords(nx, nz);
        if (getChunkBiome(cCoord.cx, cCoord.cz) !== "city") continue;
        if (Math.hypot(nx - px, nz - pz) < 18) continue;

        car.x = nx;
        car.z = nz;
        car.mesh.rotation.y =
          car.axis === "x" ? (car.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : car.dir > 0 ? 0 : Math.PI;
        car.alive = true;
        car.respawnTimer = 0;
        car.mesh.visible = true;
        car.mesh.position.set(car.x, 0.04, car.z);
        return;
      }
      // If player is deep in a lake/forest with no city roads nearby, hide car until back near city
      car.alive = false;
      car.mesh.visible = false;
      car.respawnTimer = 1.5;
    }

    smashCar(car) {
      if (!car || !car.alive) return false;
      car.alive = false;
      car.mesh.visible = false;
      car.respawnTimer = 2.0 + Math.random() * 2.0;
      return true;
    }

    updateCars(dt, px, pz) {
      const maxRange = 98;
      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        if (!car.alive) {
          car.respawnTimer -= dt;
          if (car.respawnTimer <= 0) {
            this.placeCarNear(car, px, pz, false);
          }
          continue;
        }
        // If car is mid U-turn, animate a smooth 180-degree cartoon arc into the opposite lane!
        if (car.uturnTimer > 0) {
          car.uturnTimer -= dt;
          const t = Math.min(1, 1 - car.uturnTimer / 0.65);
          const ease = t * t * (3 - 2 * t);
          const arcOut = Math.sin(t * Math.PI) * 2.6;
          if (car.axis === "x") {
            car.x = car.uturnStartX + car.uturnOldDir * arcOut;
            car.z = car.uturnStartZ + (car.uturnEndLane - car.uturnStartZ) * ease;
          } else {
            car.z = car.uturnStartZ + car.uturnOldDir * arcOut;
            car.x = car.uturnStartX + (car.uturnEndLane - car.uturnStartX) * ease;
          }
          car.mesh.rotation.y = car.uturnStartYaw + Math.PI * ease;
          car.mesh.position.set(car.x, 0.04, car.z);
          if (car.uturnTimer <= 0) {
            car.uturnTimer = 0;
            car.mesh.rotation.y =
              car.axis === "x" ? (car.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : car.dir > 0 ? 0 : Math.PI;
          }
          continue;
        }

        // Look ahead slightly so cars initiate a smooth U-turn BEFORE hitting a lake/forest dead-end!
        const lookDist = 3.2;
        const aheadX = car.axis === "x" ? car.x + car.dir * (car.speed * dt + lookDist) : car.x;
        const aheadZ = car.axis === "z" ? car.z + car.dir * (car.speed * dt + lookDist) : car.z;
        const aheadChunk = this.getChunkCoords(aheadX, aheadZ);
        if (getChunkBiome(aheadChunk.cx, aheadChunk.cz) !== "city" || this.isInWater(aheadX, aheadZ)) {
          car.uturnTimer = 0.65;
          car.uturnOldDir = car.dir;
          car.dir *= -1;
          car.uturnStartX = car.x;
          car.uturnStartZ = car.z;
          car.uturnStartYaw = car.mesh.rotation.y;
          const curChunk = this.getChunkCoords(car.x, car.z);
          car.uturnEndLane =
            car.axis === "x"
              ? curChunk.cz * CHUNK_SIZE + (car.dir > 0 ? 2.4 : -2.4)
              : curChunk.cx * CHUNK_SIZE + (car.dir > 0 ? -2.4 : 2.4);
          continue;
        }

        const nextX = car.axis === "x" ? car.x + car.dir * car.speed * dt : car.x;
        const nextZ = car.axis === "z" ? car.z + car.dir * car.speed * dt : car.z;

        car.x = nextX;
        car.z = nextZ;
        const bSample = this.getBridgeSample(car.x, car.z);
        if (bSample && bSample.axis === car.axis) {
          // Drive smoothly UP the incline ramp, across the deck, and DOWN the decline ramp!
          car.mesh.position.set(car.x, bSample.y + 0.04, car.z);
          car.mesh.rotation.x = -bSample.slope * car.dir;
        } else {
          car.mesh.position.set(car.x, 0.04 + Math.sin(performance.now() * 0.02 + i) * 0.03, car.z);
          car.mesh.rotation.x = 0;
        }

        if (Math.hypot(car.x - px, car.z - pz) > maxRange) {
          this.placeCarNear(car, px, pz, false);
        }
      }
    }
  }

  window.CityWorld = CityWorld;
  window.OHMYZILLA_CONST = { CHUNK_SIZE, ROAD_WIDTH, LAYER_HEIGHT };
})();
