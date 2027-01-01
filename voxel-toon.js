"use strict";

(function () {
  const VoxelToon = {};
  const IS_MOBILE =
    typeof window !== "undefined" &&
    ((window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ""));
  VoxelToon.IS_MOBILE = IS_MOBILE;

  function createToonGradientTexture() {
    // 4 rich cartoon cel-shading steps (deep shadow band, no whiteout blowout)
    const data = new Uint8Array([
      76, 76, 76, 255,
      132, 132, 132, 255,
      192, 192, 192, 255,
      238, 238, 238, 255,
    ]);
    const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  const shared = {
    gradientMap: null,
    toonVertexMat: null,
    toonOccludedMat: null,
    outlineMat: null,
    enemyOutlineMat: null,
    edgeLineMat: null,
    edgeOccludedMat: null,
    colorMats: new Map(),
    unitBox: null,
  };

  VoxelToon.init = function () {
    if (shared.gradientMap) return;
    shared.gradientMap = createToonGradientTexture();
    shared.toonVertexMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: shared.gradientMap,
    });
    shared.toonOccludedMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: shared.gradientMap,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    shared.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x111827,
      side: THREE.BackSide,
    });
    shared.enemyOutlineMat = new THREE.MeshBasicMaterial({
      color: 0x22182d,
      side: THREE.BackSide,
    });
    shared.edgeLineMat = new THREE.LineBasicMaterial({
      color: 0x111827,
      transparent: true,
      opacity: 0.72,
    });
    shared.edgeOccludedMat = new THREE.LineBasicMaterial({
      color: 0x111827,
      transparent: true,
      opacity: 0.12,
    });
    shared.unitBox = new THREE.BoxGeometry(1, 1, 1);
  };

  VoxelToon.getToonVertexMaterial = function () {
    VoxelToon.init();
    return shared.toonVertexMat;
  };

  VoxelToon.getOccludedToonMaterial = function () {
    VoxelToon.init();
    return shared.toonOccludedMat;
  };

  VoxelToon.getOccludedEdgeMaterial = function () {
    VoxelToon.init();
    return shared.edgeOccludedMat;
  };

  VoxelToon.getColorMaterial = function (hex) {
    VoxelToon.init();
    if (!shared.colorMats.has(hex)) {
      shared.colorMats.set(
        hex,
        new THREE.MeshToonMaterial({
          color: hex,
          gradientMap: shared.gradientMap,
        })
      );
    }
    return shared.colorMats.get(hex);
  };

  VoxelToon.getOutlineMaterial = function () {
    VoxelToon.init();
    return shared.outlineMat;
  };

  VoxelToon.getEnemyOutlineMaterial = function () {
    VoxelToon.init();
    return shared.enemyOutlineMat;
  };

  VoxelToon.getEdgeLineMaterial = function () {
    VoxelToon.init();
    return shared.edgeLineMat;
  };

  VoxelToon.getUnitBox = function () {
    VoxelToon.init();
    return shared.unitBox;
  };

  /**
   * Merge an array of voxel boxes: [{ x, y, z, w, h, d, color }]
   * into a single indexed BufferGeometry with vertex colors.
   */
  VoxelToon.buildVoxelGeometry = function (boxes) {
    const count = boxes.length;
    const positions = new Float32Array(count * 24 * 3);
    const normals = new Float32Array(count * 24 * 3);
    const colors = new Float32Array(count * 24 * 3);
    const indices = new Uint32Array(count * 36);

    const tmpColor = new THREE.Color();
    // 6 faces * 4 vertices each
    const faceNormals = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    const faceVerts = [
      // +X
      [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]],
      // -X
      [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]],
      // +Y
      [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]],
      // -Y
      [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]],
      // +Z
      [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]],
      // -Z
      [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]],
    ];

    let vOffset = 0;
    let iOffset = 0;

    for (let b = 0; b < count; b++) {
      const box = boxes[b];
      tmpColor.setHex(box.color);
      const r = tmpColor.r;
      const g = tmpColor.g;
      const bl = tmpColor.b;

      for (let f = 0; f < 6; f++) {
        const n = faceNormals[f];
        const verts = faceVerts[f];
        // Subtle directional face tint so voxel edges read crisply in toon shading
        const shade = f === 2 ? 1.04 : f === 3 ? 0.78 : f < 2 ? 0.94 : 0.98;
        const baseVertex = vOffset;

        for (let k = 0; k < 4; k++) {
          const p = verts[k];
          const pIdx = vOffset * 3;
          positions[pIdx] = box.x + p[0] * box.w;
          positions[pIdx + 1] = box.y + p[1] * box.h;
          positions[pIdx + 2] = box.z + p[2] * box.d;

          normals[pIdx] = n[0];
          normals[pIdx + 1] = n[1];
          normals[pIdx + 2] = n[2];

          colors[pIdx] = Math.min(1, r * shade);
          colors[pIdx + 1] = Math.min(1, g * shade);
          colors[pIdx + 2] = Math.min(1, bl * shade);
          vOffset++;
        }

        indices[iOffset++] = baseVertex;
        indices[iOffset++] = baseVertex + 1;
        indices[iOffset++] = baseVertex + 2;
        indices[iOffset++] = baseVertex;
        indices[iOffset++] = baseVertex + 2;
        indices[iOffset++] = baseVertex + 3;
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geom.setIndex(new THREE.BufferAttribute(indices, 1));
    geom.computeBoundingSphere();
    return geom;
  };

  /**
   * Create a toon voxel mesh with an inverted-hull cartoon ink outline.
   */
  VoxelToon.createOutlinedVoxelPart = function (boxes, outlineThickness = 0.08, castShadow = true) {
    const group = new THREE.Group();
    const geom = VoxelToon.buildVoxelGeometry(boxes);
    const mesh = new THREE.Mesh(geom, VoxelToon.getToonVertexMaterial());
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);

    if (outlineThickness > 0) {
      const outlineBoxes = boxes.map((b) => ({
        x: b.x,
        y: b.y,
        z: b.z,
        w: b.w + outlineThickness * 2,
        h: b.h + outlineThickness * 2,
        d: b.d + outlineThickness * 2,
        color: 0x111827,
      }));
      const outGeom = VoxelToon.buildVoxelGeometry(outlineBoxes);
      const outMesh = new THREE.Mesh(outGeom, VoxelToon.getOutlineMaterial());
      group.add(outMesh);
    }
    return group;
  };

  /**
   * Create the articulated cartoon Voxel Godzilla rig!
   * Forward faces +Z so rotation.y matches Math.atan2(dx, dz).
   */
  VoxelToon.createGodzillaRig = function () {
    VoxelToon.init();
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const GREEN = 0x22c55e;
    const DARK_GREEN = 0x15803d;
    const BELLY = 0xbef264;
    const SPIKE = 0x38bdf8;
    const SPIKE_GLOW = 0x7dd3fc;
    const CLAW = 0xfef9c3;
    const EYE_WHITE = 0xffffff;
    const EYE_PUPIL = 0x111827;
    const MOUTH = 0xef4444;

    // Torso (centered around y = 2.65)
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 2.55, 0);
    torsoGroup.add(
      VoxelToon.createOutlinedVoxelPart([
        // Main chonky body
        { x: 0, y: 0, z: 0, w: 2.3, h: 2.5, d: 2.0, color: GREEN },
        // Upper chest taper
        { x: 0, y: 1.35, z: 0.1, w: 1.9, h: 0.75, d: 1.7, color: GREEN },
        // Belly scales
        { x: 0, y: -0.25, z: 0.85, w: 1.5, h: 1.9, d: 0.45, color: BELLY },
        { x: 0, y: -0.75, z: 0.92, w: 1.35, h: 0.2, d: 0.35, color: DARK_GREEN },
        { x: 0, y: -0.2, z: 0.92, w: 1.35, h: 0.2, d: 0.35, color: DARK_GREEN },
        { x: 0, y: 0.35, z: 0.92, w: 1.35, h: 0.2, d: 0.35, color: DARK_GREEN },
        // Dorsal spikes (iconic chunky voxel fins)
        { x: 0, y: 1.4, z: -0.95, w: 0.42, h: 0.65, d: 0.65, color: SPIKE },
        { x: 0, y: 0.65, z: -1.18, w: 0.54, h: 0.95, d: 0.95, color: SPIKE_GLOW },
        { x: 0, y: -0.25, z: -1.25, w: 0.56, h: 1.05, d: 1.05, color: SPIKE },
        { x: 0, y: -1.05, z: -1.12, w: 0.44, h: 0.75, d: 0.75, color: SPIKE_GLOW },
        // Side mini spikes
        { x: -0.58, y: 0.3, z: -1.02, w: 0.26, h: 0.55, d: 0.52, color: DARK_GREEN },
        { x: 0.58, y: 0.3, z: -1.02, w: 0.26, h: 0.55, d: 0.52, color: DARK_GREEN },
      ], 0.09)
    );
    bodyPivot.add(torsoGroup);

    // Head + Jaw (child of torso)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.85, 0.25);
    headPivot.add(
      VoxelToon.createOutlinedVoxelPart([
        // Skull
        { x: 0, y: 0.65, z: 0.1, w: 1.75, h: 1.25, d: 1.65, color: GREEN },
        // Chunky snout
        { x: 0, y: 0.5, z: 1.15, w: 1.35, h: 0.78, d: 1.05, color: GREEN },
        // Nostrils
        { x: -0.32, y: 0.72, z: 1.65, w: 0.18, h: 0.18, d: 0.15, color: DARK_GREEN },
        { x: 0.32, y: 0.72, z: 1.65, w: 0.18, h: 0.18, d: 0.15, color: DARK_GREEN },
        // Expressive angry-cute cartoon brows
        { x: -0.62, y: 1.15, z: 0.72, w: 0.55, h: 0.24, d: 0.5, color: DARK_GREEN },
        { x: 0.62, y: 1.15, z: 0.72, w: 0.55, h: 0.24, d: 0.5, color: DARK_GREEN },
        // Cartoon eyes
        { x: -0.78, y: 0.85, z: 0.75, w: 0.28, h: 0.42, d: 0.42, color: EYE_WHITE },
        { x: 0.78, y: 0.85, z: 0.75, w: 0.28, h: 0.42, d: 0.42, color: EYE_WHITE },
        { x: -0.84, y: 0.82, z: 0.88, w: 0.2, h: 0.24, d: 0.22, color: EYE_PUPIL },
        { x: 0.84, y: 0.82, z: 0.88, w: 0.2, h: 0.24, d: 0.22, color: EYE_PUPIL },
        // Top crest spike
        { x: 0, y: 1.35, z: -0.35, w: 0.36, h: 0.48, d: 0.58, color: SPIKE },
        // Upper teeth
        { x: -0.45, y: 0.08, z: 1.48, w: 0.2, h: 0.2, d: 0.18, color: CLAW },
        { x: 0.45, y: 0.08, z: 1.48, w: 0.2, h: 0.2, d: 0.18, color: CLAW },
      ], 0.08)
    );
    torsoGroup.add(headPivot);

    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.12, 0.45);
    jawPivot.add(
      VoxelToon.createOutlinedVoxelPart([
        { x: 0, y: -0.18, z: 0.55, w: 1.25, h: 0.38, d: 1.15, color: GREEN },
        { x: 0, y: -0.02, z: 0.55, w: 0.95, h: 0.14, d: 0.9, color: MOUTH },
        { x: -0.42, y: 0.04, z: 0.96, w: 0.18, h: 0.18, d: 0.16, color: CLAW },
        { x: 0.42, y: 0.04, z: 0.96, w: 0.18, h: 0.18, d: 0.16, color: CLAW },
      ], 0.06)
    );
    headPivot.add(jawPivot);

    // Left & Right Arms (beefy enough for big cartoon punches!)
    function makeArm(side) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.35, 0.72, 0.35);
      pivot.add(
        VoxelToon.createOutlinedVoxelPart([
          // Upper arm
          { x: side * 0.15, y: -0.35, z: 0.25, w: 0.72, h: 0.95, d: 0.75, color: GREEN },
          // Big fist/forearm
          { x: side * 0.2, y: -0.68, z: 0.95, w: 0.88, h: 0.82, d: 0.95, color: DARK_GREEN },
          // Claws
          { x: side * 0.02, y: -0.78, z: 1.5, w: 0.22, h: 0.26, d: 0.32, color: CLAW },
          { x: side * 0.36, y: -0.78, z: 1.5, w: 0.22, h: 0.26, d: 0.32, color: CLAW },
        ], 0.07)
      );
      return pivot;
    }

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    torsoGroup.add(leftArm, rightArm);

    // Left & Right Legs (chunky stompers)
    function makeLeg(side) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.82, 1.45, 0);
      pivot.add(
        VoxelToon.createOutlinedVoxelPart([
          // Thigh
          { x: 0, y: -0.35, z: 0, w: 0.95, h: 1.15, d: 1.15, color: GREEN },
          // Foot
          { x: 0, y: -1.15, z: 0.25, w: 1.05, h: 0.62, d: 1.5, color: DARK_GREEN },
          // Toes / claws
          { x: -0.3, y: -1.3, z: 1.08, w: 0.24, h: 0.28, d: 0.35, color: CLAW },
          { x: 0, y: -1.3, z: 1.12, w: 0.24, h: 0.28, d: 0.38, color: CLAW },
          { x: 0.3, y: -1.3, z: 1.08, w: 0.24, h: 0.28, d: 0.35, color: CLAW },
        ], 0.08)
      );
      return pivot;
    }

    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    bodyPivot.add(leftLeg, rightLeg);

    // 3-segment wagging voxel tail
    const tail1 = new THREE.Group();
    tail1.position.set(0, -0.85, -0.95);
    tail1.add(
      VoxelToon.createOutlinedVoxelPart([
        { x: 0, y: 0, z: -0.7, w: 1.35, h: 1.15, d: 1.45, color: GREEN },
        { x: 0, y: 0.72, z: -0.7, w: 0.34, h: 0.5, d: 0.55, color: SPIKE },
      ], 0.07)
    );
    torsoGroup.add(tail1);

    const tail2 = new THREE.Group();
    tail2.position.set(0, -0.1, -1.35);
    tail2.add(
      VoxelToon.createOutlinedVoxelPart([
        { x: 0, y: 0, z: -0.65, w: 0.95, h: 0.85, d: 1.3, color: GREEN },
        { x: 0, y: 0.55, z: -0.65, w: 0.26, h: 0.4, d: 0.45, color: SPIKE_GLOW },
      ], 0.06)
    );
    tail1.add(tail2);

    const tail3 = new THREE.Group();
    tail3.position.set(0, -0.05, -1.2);
    tail3.add(
      VoxelToon.createOutlinedVoxelPart([
        { x: 0, y: 0, z: -0.55, w: 0.58, h: 0.55, d: 1.1, color: DARK_GREEN },
      ], 0.05)
    );
    tail2.add(tail3);

    // One reusable tapered crescent follows the tail tip in both attacks.
    const arcGeo = new THREE.RingGeometry(3.3, 5.5, 30, 1, -Math.PI * 0.025, Math.PI * 1.05);
    const positions = arcGeo.attributes.position;
    for (let i = 0; i <= 30; i++) {
      const outer = i + 31;
      const radius = (3.3 + 2.2 * Math.sin(i / 30 * Math.PI * 0.72)) / 5.5;
      positions.setXY(outer, positions.getX(outer) * radius, positions.getY(outer) * radius);
    }
    const tailArc = new THREE.Mesh(arcGeo, new THREE.MeshBasicMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
    }));
    tailArc.rotation.set(-Math.PI / 2, 0, 0, "YXZ");
    tailArc.position.y = 1.55;
    tailArc.visible = false;
    bodyPivot.add(tailArc);

    // Comic punch slash arc mesh (hidden until punch)
    const slashGeom = new THREE.RingGeometry(1.5, 3.1, 14, 1, -Math.PI * 0.45, Math.PI * 0.9);
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const slashMesh = new THREE.Mesh(slashGeom, slashMat);
    slashMesh.rotation.x = Math.PI / 2;
    slashMesh.position.set(0, 2.7, 1.9);
    slashMesh.visible = false;
    bodyPivot.add(slashMesh);

    // Atomic Breath voxel energy beam (attached to headPivot, points +Z from mouth!)
    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, 0.28, 1.85);
    const beamOuter = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 1.65, 28),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.58, depthWrite: false })
    );
    beamOuter.position.z = 14;
    const beamCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.85, 28),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.9, depthWrite: false })
    );
    beamCore.position.z = 14;
    beamGroup.add(beamOuter, beamCore);
    beamGroup.visible = false;
    headPivot.add(beamGroup);

    // Attachable Ride Meshes (toggled cleanly when Zilla hops on a ride!)
    const rideMounts = {
      skateboard: VoxelToon.createRideMesh("skateboard", false),
      jetpack: VoxelToon.createRideMesh("jetpack", false),
      pogo: VoxelToon.createRideMesh("pogo", false),
      bulldozer: VoxelToon.createRideMesh("bulldozer", false),
    };
    rideMounts.skateboard.position.set(0, 0.25, 0.1);
    rideMounts.jetpack.position.set(0, 0.35, -1.25);
    rideMounts.pogo.position.set(0, -1.25, 1.1);
    rideMounts.bulldozer.position.set(0, 0.2, 0.35);

    bodyPivot.add(rideMounts.skateboard);
    torsoGroup.add(rideMounts.jetpack);
    bodyPivot.add(rideMounts.pogo);
    bodyPivot.add(rideMounts.bulldozer);
    for (const key in rideMounts) rideMounts[key].visible = false;

    // Store original vertex data once. Body and ink expand around the same
    // local anchors, with no extra meshes, material changes or render passes.
    const palettes = [
      [0xffba27,0xff702b,0xff384d,0xfa46af,0xaa57ff,0x498bff,0x00dfeb],
      [0x42df8a,0x00becb,0x477aff,0xb85eff,0xff508d,0xff982e,0xffdf42],
      [0x22deff,0x3888ff,0x9458ff,0xff52cd,0xffde3b]
    ];
    const grade = new THREE.Color();
    function region(pivot, start, count, cx, cy, cz) {
      const meshes = pivot.children[0].children;
      const color = meshes[0].geometry.attributes.color;
      const first = start*24, end = first + count*24;
      const original = color.array.slice(first*3,end*3);
      const positions = meshes.map(m=>m.geometry.attributes.position);
      const bases = positions.map(a=>a.array.slice(first*3,end*3));
      for (const mesh of meshes) mesh.geometry.boundingSphere.radius *= 1.6;
      return function apply(hex, scale) {
        if (hex) grade.setHex(hex);
        for (let i=first; i<end; i++) {
          const j = (i-first)*3;
          const face = Math.floor(i/4)%6;
          const light = face===2 ? 1.18 : face===3 ? .62 : face<2 ? .87 : 1;
          if (hex) color.setXYZ(i,grade.r*light,grade.g*light,grade.b*light);
          else color.setXYZ(i,original[j],original[j+1],original[j+2]);
          for (let k=0;k<positions.length;k++) {
            const b = bases[k];
            positions[k].setXYZ(i,cx+(b[j]-cx)*scale,cy+(b[j+1]-cy)*scale,cz+(b[j+2]-cz)*scale);
          }
        }
        color.needsUpdate = true;
        for (const pos of positions) pos.needsUpdate = true;
      };
    }
    // Indices follow the box order in makeArm, tail3, torso and head above.
    const knucklesL = region(leftArm,1,3,-.2,-.68,.95);
    const knucklesR = region(rightArm,1,3,.2,-.68,.95);
    const tip = region(tail3,0,1,0,0,-.35);
    const ridge = region(torsoGroup,6,4,0,0,-.45);
    const crown = region(headPivot,10,1,0,1.15,-.35);
    const last = [0,0,0];
    let targetLength = 1, length = 1;
    let previousTier=0;
    function updateAppearance(levels,dt,tier=0) {
      for (let i=0;i<3;i++) {
        const level=levels[i];
        if (level===last[i] && tier===previousTier) continue;
        last[i]=level;
        const palette=palettes[i];
        const evolved = tier>=4 || (i===0 && tier>=2) || (i===1 && tier>=1) || (i===2 && tier>=3);
        const hex=evolved ? (tier>=4 ? 0xff5522 : i===2 ? 0x24faff : i===1 ? 0xffaa22 : 0xffdc62) : level ? palette[(level-1)%palette.length] : 0;
        const strength=level/(level+3)+(evolved ? .32 : 0);
        if (i===0) {
          knucklesL(hex,1+.68*strength);
          knucklesR(hex,1+.68*strength);
        } else if (i===1) {
          targetLength=1+.85*strength;
          if (!level) length=1;
          tip(hex,1+.45*strength);
        } else {
          ridge(hex,1+.32*strength);
          crown(hex,1+.8*strength);
        }
      }
      previousTier=tier;
      length += (targetLength-length)*Math.min(1,dt*8);
      return length;
    }

    return {
      updateAppearance,
      root,
      bodyPivot,
      torsoGroup,
      headPivot,
      jawPivot,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      tail1,
      tail2,
      tail3,
      slashMesh,
      tailArc,
      beamGroup,
      rideMounts,
    };
  };

  /**
   * Cached building layer mesh factory!
   * Supports themed city structures: tower, restaurant, gym, donut, hospital, mall, civic!
   */
  const buildingLayerGeoCache = new Map();

  VoxelToon.createBuildingLayerMesh = function (w, h, d, palette, isGround, isRoof, styleSeed, theme = "tower") {
    VoxelToon.init();
    const key = `${theme}_${w.toFixed(1)}_${h.toFixed(1)}_${d.toFixed(1)}_${palette.wall}_${palette.trim}_${palette.win}_${isGround ? 1 : 0}_${isRoof ? 1 : 0}_${styleSeed}`;

    let cached = buildingLayerGeoCache.get(key);
    if (!cached) {
      const boxes = [];
      if (theme === "liner") {
        // One merged mesh per deck. The prow faces +Z.
        const add = (x,y,z,w,h,d,color)=>boxes.push({x,y,z,w,h,d,color});
        const navy=0x12335c, glass=0x1689ba, white=0xfff7e4, red=0xed4147;
        const hull = isGround || styleSeed===1;
        const beam = hull ? w : isRoof ? w-2 : w-1;
        const depth = hull ? d : isRoof ? d-9 : styleSeed===2 ? d-3 : d-6;
        const nose = depth/2;
        add(0,0,-1.5,beam,h-.05,depth-3,hull?navy:white);
        for(let i=0;i<3;i++) add(0,0,nose-2.5+i,beam-2-i*3,h-.05,1,hull?navy:white);
        add(0,1.38,-1.5,beam+.25,.24,depth-2.8,hull?red:navy);
        if(isGround) add(0,-1.3,-1.5,w+.14,1,depth-3,red);
        for(const side of [-1,1]){
          const x=side*beam/2;
          if(!hull) add(x,.34,-1.5,.16,1.14,depth-4,navy);
          for(let i=2-nose;i<=nose-4;i+=2){
            add(x,.34,i,.22,hull ? .58 : .84,hull ? .65 : 1.55,hull?0xffdd73:glass);
          }
          if(styleSeed===2) for(let z=-10;z<=8;z+=6){
            add(x,-.25,z,1.75,1.15,4,0xff7614);
            add(x,.48,z,1.52,.34,3.25,white);
          }
          if(!hull) add(side*1.8,.35,nose,2.6,.8,.12,glass);
          if(styleSeed===1){
            add(side*3.6,1.55,12,1,.18,4,white);
            add(side*2.6,1.55,14,1,.18,1,white);
          }
          add(side*3,.32,-nose,4.7,.96,.12,glass);
        }
        if(isRoof){
          add(0,1.56,-7,7,.14,5,0x27d6ea);
          for(const side of [-1,1]) {
            add(side*4.85,2.18,-1,.14,.15,18,white);
            for(let z=-10;z<=8;z+=3) add(side*4.85,1.81,z,.15,.74,.14,white);
          }
          for(const z of [-1,4]){
            add(0,3.35,z,3.6,3.7,3.6,red);
            add(0,3.65,z,3.68,.72,3.68,white);
            add(0,5.36,z,3.9,.75,3.9,navy);
          }
          add(0,2.18,9,10,1.48,3,navy);
          add(0,2.5,9,10.2,.66,3.15,glass);
          add(0,3,9,10.6,.35,3.5,white);
          add(0,4.5,9,.28,3,.28,navy);
          add(1,5.6,9,2,1,.18,red);
        }
      } else if (theme === "house") {
        boxes.push(
          { x: 0, y: -0.49, z: 0, w, h: 2, d, color: palette.wall },
          { x: 0, y: 0.63, z: 0, w: w + 0.4, h: 0.33, d: d + 0.5, color: palette.accent },
          { x: 0, y: 0.94, z: 0, w: w * 0.72, h: 0.34, d: d + 0.22, color: palette.accent },
          { x: 0, y: 1.23, z: 0, w: w * 0.38, h: 0.3, d: d + 0.08, color: palette.accent },
          { x: 0, y: -0.84, z: d / 2, w: 0.86, h: 1.3, d: 0.15, color: palette.door },
          { x: -1.7, y: -0.4, z: d / 2, w: 1.05, h: 0.7, d: 0.16, color: palette.win },
          { x: 1.7, y: -0.4, z: d / 2, w: 1.05, h: 0.7, d: 0.16, color: palette.win }
        );
      } else {
      // Main floor block
      boxes.push({ x: 0, y: 0, z: 0, w, h: h - 0.18, d, color: palette.wall });
      // Crisp horizontal floor band / ledge
      boxes.push({ x: 0, y: -h * 0.5 + 0.16, z: 0, w: w + 0.24, h: 0.32, d: d + 0.24, color: palette.trim });
      if (isRoof) {
        boxes.push({ x: 0, y: h * 0.5 - 0.14, z: 0, w: w + 0.34, h: 0.34, d: d + 0.34, color: palette.trim });
      }

      // Theme-specific architectural details!
      if (theme === "civic" && isGround) {
        // Classical stone columns across front & back
        const cols = 4;
        for (let i = 0; i < cols; i++) {
          const cx = -w * 0.38 + (i / (cols - 1)) * (w * 0.76);
          boxes.push({ x: cx, y: 0, z: d * 0.5 + 0.22, w: 0.65, h: h - 0.2, d: 0.65, color: 0xf1f5f9 });
          boxes.push({ x: cx, y: 0, z: -d * 0.5 - 0.22, w: 0.65, h: h - 0.2, d: 0.65, color: 0xf1f5f9 });
        }
      } else {
        // Voxel windows around all 4 sides (extra wide glass for gym, mall & skyscrapers!)
        const wideGlass = theme === "gym" || theme === "mall" || theme === "terminal" || theme === "skyscraper";
        const winH = isGround ? h * 0.56 : theme === "skyscraper" ? h * 0.62 : wideGlass ? h * 0.56 : h * 0.44;
        const winY = isGround ? -h * 0.06 : 0.06;
        const winW = theme === "skyscraper" ? 1.65 : wideGlass ? 1.55 : 1.05;
        const winDepth = 0.2;

        const colsX = Math.max(2, Math.floor((w - 1.0) / (wideGlass ? 2.2 : 1.9)));
        const spanX = w - 1.5;
        for (let i = 0; i < colsX; i++) {
          const wx = colsX === 1 ? 0 : -spanX * 0.5 + (i / (colsX - 1)) * spanX;
          const winColor = isGround && i === Math.floor(colsX / 2) ? palette.door : palette.win;
          boxes.push({ x: wx, y: winY, z: d * 0.5 + 0.04, w: winW, h: winH, d: winDepth, color: winColor });
          boxes.push({ x: wx, y: winY, z: -d * 0.5 - 0.04, w: winW, h: winH, d: winDepth, color: palette.win });
        }

        const colsZ = Math.max(2, Math.floor((d - 1.0) / (wideGlass ? 2.2 : 1.9)));
        const spanZ = d - 1.5;
        for (let i = 0; i < colsZ; i++) {
          const wz = colsZ === 1 ? 0 : -spanZ * 0.5 + (i / (colsZ - 1)) * spanZ;
          boxes.push({ x: w * 0.5 + 0.04, y: winY, z: wz, w: winDepth, h: winH, d: winW, color: palette.win });
          boxes.push({ x: -w * 0.5 - 0.04, y: winY, z: wz, w: winDepth, h: winH, d: winW, color: palette.win });
        }
      }

      // Ground floor storefront awnings & signs
      const isFactory = theme.startsWith("factory-");
      if (isGround) {
        if (isFactory) {
          // Wide steel cargo loading bay doors + yellow/black hazard bumper stripes on front & back!
          const bayW = Math.min(w * 0.42, 4.4);
          boxes.push({ x: -w * 0.22, y: -h * 0.08, z: d * 0.5 + 0.14, w: bayW, h: h * 0.7, d: 0.28, color: 0x1e293b });
          boxes.push({ x: w * 0.22, y: -h * 0.08, z: d * 0.5 + 0.14, w: bayW, h: h * 0.7, d: 0.28, color: 0x334155 });
          // Roll-up shutter ribs
          for (let r = -1; r <= 1; r++) {
            boxes.push({ x: -w * 0.22, y: -h * 0.08 + r * 0.52, z: d * 0.5 + 0.24, w: bayW - 0.3, h: 0.16, d: 0.16, color: 0x64748b });
            boxes.push({ x: w * 0.22, y: -h * 0.08 + r * 0.52, z: d * 0.5 + 0.24, w: bayW - 0.3, h: 0.16, d: 0.16, color: 0x64748b });
          }
          // Bold hazard caution stripe bar above loading bays
          const stripes = 6;
          const sw = (w * 0.86) / stripes;
          for (let s = 0; s < stripes; s++) {
            boxes.push({
              x: -w * 0.43 + sw * (s + 0.5),
              y: h * 0.34,
              z: d * 0.5 + 0.3,
              w: sw,
              h: 0.36,
              d: 0.52,
              color: s % 2 === 0 ? 0xfacc15 : 0x1e293b,
            });
          }
          // Heavy exterior vertical steel pipes on sides
          boxes.push({ x: w * 0.5 + 0.26, y: 0, z: -d * 0.22, w: 0.45, h: h - 0.1, d: 0.45, color: palette.accent });
          boxes.push({ x: -w * 0.5 - 0.26, y: 0, z: d * 0.22, w: 0.45, h: h - 0.1, d: 0.45, color: palette.accent });
        } else if (theme === "restaurant" || theme === "donut") {
          // Striped awning!
          const stripes = 5;
          const sw = (w * 0.8) / stripes;
          for (let s = 0; s < stripes; s++) {
            const sx = -w * 0.4 + sw * (s + 0.5);
            boxes.push({
              x: sx,
              y: h * 0.3,
              z: d * 0.5 + 0.55,
              w: sw,
              h: 0.42,
              d: 1.05,
              color: s % 2 === 0 ? palette.accent : 0xffffff,
            });
          }
        } else if (theme === "hospital") {
          // Bold red medical cross above entrance
          boxes.push({ x: 0, y: h * 0.22, z: d * 0.5 + 0.25, w: 1.5, h: 0.48, d: 0.3, color: 0xef4444 });
          boxes.push({ x: 0, y: h * 0.22, z: d * 0.5 + 0.25, w: 0.48, h: 1.5, d: 0.3, color: 0xef4444 });
        } else {
          boxes.push({ x: 0, y: h * 0.3, z: d * 0.5 + 0.35, w: Math.min(w * 0.68, 4.8), h: 0.42, d: 0.72, color: palette.accent });
        }
      }

      // Theme-specific rooftop landmarks!!
      if (isRoof) {
        if (theme === "control-tower") {
          boxes.push({ x: 0, y: h * 0.5 + 0.72, z: 0, w: w + 2, h: 1.4, d: d + 1.4, color: 0x38bdf8 });
          boxes.push({ x: 0, y: h * 0.5 + 1.5, z: 0, w: w + 2.4, h: 0.35, d: d + 1.8, color: 0x334155 });
          boxes.push({ x: 0, y: h * 0.5 + 2.2, z: 0, w: 0.3, h: 1.2, d: 0.3, color: 0xef4444 });
        } else if (theme === "police") {
          boxes.push({ x: 0, y: h * 0.5 + 0.54, z: 0, w: 4.2, h: 0.64, d: 1.5, color: 0x1e3a8a });
          boxes.push({ x: -1.07, y: h * 0.5 + 0.95, z: 0, w: 1.8, h: 0.52, d: 1.35, color: 0xef4444 });
          boxes.push({ x: 1.07, y: h * 0.5 + 0.95, z: 0, w: 1.8, h: 0.52, d: 1.35, color: 0x38bdf8 });
        } else if (theme === "restaurant") {
          // GIANT Voxel Burger on the roof!
          boxes.push({ x: 0, y: h * 0.5 + 0.45, z: 0, w: 3.4, h: 0.55, d: 3.4, color: 0xd97706 }); // bottom bun
          boxes.push({ x: 0, y: h * 0.5 + 0.92, z: 0, w: 3.6, h: 0.42, d: 3.6, color: 0x78350f }); // patty
          boxes.push({ x: 0, y: h * 0.5 + 1.22, z: 0, w: 3.7, h: 0.24, d: 3.7, color: 0x22c55e }); // lettuce
          boxes.push({ x: 0, y: h * 0.5 + 1.44, z: 0, w: 3.5, h: 0.22, d: 3.5, color: 0xfacc15 }); // cheese
          boxes.push({ x: 0, y: h * 0.5 + 1.92, z: 0, w: 3.3, h: 0.78, d: 3.3, color: 0xf59e0b }); // top bun
        } else if (theme === "donut") {
          // GIANT Pink-Frosted Voxel Donut on the roof!
          boxes.push({ x: 0, y: h * 0.5 + 0.45, z: 0, w: 3.4, h: 0.7, d: 1.0, color: 0xd97706 });
          boxes.push({ x: 0, y: h * 0.5 + 2.85, z: 0, w: 3.4, h: 0.7, d: 1.0, color: 0xec4899 });
          boxes.push({ x: -1.35, y: h * 0.5 + 1.65, z: 0, w: 0.95, h: 2.0, d: 1.0, color: 0xf472b6 });
          boxes.push({ x: 1.35, y: h * 0.5 + 1.65, z: 0, w: 0.95, h: 2.0, d: 1.0, color: 0xf472b6 });
          // Sprinkles!
          boxes.push({ x: -0.6, y: h * 0.5 + 2.9, z: 0.55, w: 0.35, h: 0.22, d: 0.16, color: 0xfef08a });
          boxes.push({ x: 0.7, y: h * 0.5 + 2.8, z: 0.55, w: 0.35, h: 0.22, d: 0.16, color: 0x38bdf8 });
        } else if (theme === "gym") {
          // GIANT Voxel Dumbbell on the roof!
          boxes.push({ x: 0, y: h * 0.5 + 1.25, z: 0, w: 4.8, h: 0.45, d: 0.45, color: 0x94a3b8 }); // bar
          boxes.push({ x: -2.1, y: h * 0.5 + 1.25, z: 0, w: 0.85, h: 2.1, d: 2.1, color: 0x1e293b }); // weight L
          boxes.push({ x: 2.1, y: h * 0.5 + 1.25, z: 0, w: 0.85, h: 2.1, d: 2.1, color: 0x1e293b }); // weight R
          boxes.push({ x: -1.45, y: h * 0.5 + 1.25, z: 0, w: 0.45, h: 1.5, d: 1.5, color: 0xf97316 });
          boxes.push({ x: 1.45, y: h * 0.5 + 1.25, z: 0, w: 0.45, h: 1.5, d: 1.5, color: 0xf97316 });
        } else if (theme === "hospital") {
          // Rooftop Helipad with bold "H"!
          boxes.push({ x: 0, y: h * 0.5 + 0.18, z: 0, w: Math.min(w - 1.2, 6.0), h: 0.22, d: Math.min(d - 1.2, 6.0), color: 0x334155 });
          boxes.push({ x: -1.1, y: h * 0.5 + 0.32, z: 0, w: 0.55, h: 0.1, d: 3.0, color: 0xfacc15 });
          boxes.push({ x: 1.1, y: h * 0.5 + 0.32, z: 0, w: 0.55, h: 0.1, d: 3.0, color: 0xfacc15 });
          boxes.push({ x: 0, y: h * 0.5 + 0.32, z: 0, w: 2.2, h: 0.1, d: 0.55, color: 0xfacc15 });
        } else if (theme === "mall") {
          // Cyan glass skylight dome + colorful billboard
          boxes.push({ x: 0, y: h * 0.5 + 0.6, z: 0, w: w * 0.55, h: 1.0, d: d * 0.55, color: 0x38bdf8 });
          boxes.push({ x: 0, y: h * 0.5 + 1.35, z: 0, w: w * 0.35, h: 0.65, d: d * 0.35, color: 0x7dd3fc });
        } else if (theme === "civic") {
          // Stepped golden city-hall cupola dome
          boxes.push({ x: 0, y: h * 0.5 + 0.75, z: 0, w: w * 0.5, h: 1.2, d: d * 0.5, color: 0xe2e8f0 });
          boxes.push({ x: 0, y: h * 0.5 + 1.85, z: 0, w: w * 0.34, h: 1.1, d: d * 0.34, color: 0xeab308 });
          boxes.push({ x: 0, y: h * 0.5 + 2.85, z: 0, w: 0.35, h: 1.1, d: 0.35, color: 0xfef08a });
        } else if (theme === "skyscraper") {
          // Iconic stepped skyscraper crown + towering spire + red beacon!
          boxes.push({ x: 0, y: h * 0.5 + 0.8, z: 0, w: w * 0.72, h: 1.4, d: d * 0.72, color: palette.trim });
          boxes.push({ x: 0, y: h * 0.5 + 2.1, z: 0, w: w * 0.44, h: 1.3, d: d * 0.44, color: palette.wall });
          boxes.push({ x: 0, y: h * 0.5 + 4.4, z: 0, w: 0.48, h: 3.6, d: 0.48, color: 0xe2e8f0 });
          boxes.push({ x: 0, y: h * 0.5 + 6.4, z: 0, w: 0.75, h: 0.75, d: 0.75, color: 0xef4444 }); // blinking-style red beacon
        } else if (theme === "factory-smelter") {
          // STEEL MILL / SMOKESTACK FACTORY: 3 towering striped chimneys + glowing furnace vent + rising voxel smoke!
          boxes.push({ x: -w * 0.22, y: h * 0.5 + 0.75, z: 0.4, w: w * 0.48, h: 1.4, d: d * 0.65, color: 0x334155 });
          boxes.push({ x: -w * 0.22, y: h * 0.5 + 1.52, z: 0.4, w: w * 0.34, h: 0.32, d: d * 0.45, color: 0xf97316 }); // furnace glow
          for (let s = 0; s < 3; s++) {
            const sx = w * 0.22;
            const sz = -d * 0.28 + s * (d * 0.28);
            const sh = 4.6 + (s === 1 ? 1.4 : 0);
            boxes.push({ x: sx, y: h * 0.5 + sh * 0.5, z: sz, w: 1.55, h: sh, d: 1.55, color: 0x475569 });
            boxes.push({ x: sx, y: h * 0.5 + sh - 0.9, z: sz, w: 1.68, h: 0.55, d: 1.68, color: 0xef4444 }); // warning band
            boxes.push({ x: sx, y: h * 0.5 + sh - 1.55, z: sz, w: 1.68, h: 0.45, d: 1.68, color: 0xf8fafc });
            boxes.push({ x: sx, y: h * 0.5 + sh + 0.2, z: sz, w: 1.8, h: 0.35, d: 1.8, color: 0x1e293b }); // rim
          }
        } else if (theme === "factory-chem") {
          // CHEMICAL REFINERY PLANT: Twin giant pressurized silos, yellow pipe bridge & glowing neon vat!
          for (const side of [-1, 1]) {
            const sx = side * (w * 0.25);
            boxes.push({ x: sx, y: h * 0.5 + 1.85, z: -d * 0.14, w: 3.4, h: 3.6, d: 3.4, color: 0xe2e8f0 });
            boxes.push({ x: sx, y: h * 0.5 + 2.35, z: -d * 0.14, w: 3.6, h: 0.55, d: 3.6, color: 0x84cc16 }); // toxic stripe
            boxes.push({ x: sx, y: h * 0.5 + 3.85, z: -d * 0.14, w: 2.5, h: 0.65, d: 2.5, color: 0x94a3b8 }); // dome cap
          }
          // Overhead yellow connecting pipes
          boxes.push({ x: 0, y: h * 0.5 + 2.8, z: -d * 0.14, w: w * 0.55, h: 0.55, d: 0.55, color: 0xfacc15 });
          boxes.push({ x: 0, y: h * 0.5 + 1.9, z: -d * 0.14, w: w * 0.55, h: 0.45, d: 0.45, color: 0xf97316 });
          // Glowing bubbling neon-green chemical vat in front!
          boxes.push({ x: 0, y: h * 0.5 + 0.75, z: d * 0.25, w: 4.4, h: 1.35, d: 2.6, color: 0x334155 });
          boxes.push({ x: 0, y: h * 0.5 + 1.42, z: d * 0.25, w: 3.8, h: 0.35, d: 2.0, color: 0x4ade80 });
          boxes.push({ x: -0.9, y: h * 0.5 + 1.8, z: d * 0.25, w: 0.75, h: 0.65, d: 0.75, color: 0x86efac });
          boxes.push({ x: 0.85, y: h * 0.5 + 1.95, z: d * 0.2, w: 0.6, h: 0.75, d: 0.6, color: 0x86efac });
        } else if (theme === "factory-power") {
          // POWER PLANT / COOLING TOWER STATION: Giant stepped cooling tower + twin glowing cyan Tesla coils!
          boxes.push({ x: -w * 0.16, y: h * 0.5 + 1.1, z: -0.3, w: 5.4, h: 2.1, d: 5.4, color: 0x94a3b8 });
          boxes.push({ x: -w * 0.16, y: h * 0.5 + 2.9, z: -0.3, w: 4.3, h: 1.8, d: 4.3, color: 0xcbd5e1 });
          boxes.push({ x: -w * 0.16, y: h * 0.5 + 4.4, z: -0.3, w: 4.8, h: 1.4, d: 4.8, color: 0x94a3b8 }); // flared top
          boxes.push({ x: -w * 0.16, y: h * 0.5 + 4.8, z: -0.3, w: 4.95, h: 0.42, d: 4.95, color: 0xfacc15 }); // hazard rim
          // Twin high-voltage cyan Tesla coils!
          for (const sz of [-d * 0.22, d * 0.22]) {
            const tx = w * 0.28;
            boxes.push({ x: tx, y: h * 0.5 + 1.5, z: sz, w: 1.15, h: 2.9, d: 1.15, color: 0x334155 });
            boxes.push({ x: tx, y: h * 0.5 + 1.2, z: sz, w: 1.85, h: 0.35, d: 1.85, color: 0x38bdf8 });
            boxes.push({ x: tx, y: h * 0.5 + 2.0, z: sz, w: 1.65, h: 0.35, d: 1.65, color: 0x38bdf8 });
            boxes.push({ x: tx, y: h * 0.5 + 3.25, z: sz, w: 1.45, h: 1.15, d: 1.45, color: 0x7dd3fc }); // glowing orb
          }
        } else if (theme === "factory-robo") {
          // MEGA ASSEMBLY / SAWTOOTH FOUNDRY: Iconic sawtooth skylight bays + overhead yellow gantry crane!
          for (let bay = -1; bay <= 1; bay++) {
            const bz = bay * (d * 0.28);
            boxes.push({ x: 0, y: h * 0.5 + 0.75, z: bz, w: w * 0.86, h: 1.35, d: d * 0.22, color: 0x475569 });
            boxes.push({ x: 0, y: h * 0.5 + 1.5, z: bz - 0.35, w: w * 0.82, h: 0.65, d: d * 0.14, color: 0x38bdf8 }); // skylight
          }
          // Overhead yellow gantry crane spanning the roof!
          boxes.push({ x: -w * 0.36, y: h * 0.5 + 2.2, z: 0, w: 0.75, h: 4.2, d: 0.75, color: 0xfacc15 });
          boxes.push({ x: w * 0.36, y: h * 0.5 + 2.2, z: 0, w: 0.75, h: 4.2, d: 0.75, color: 0xfacc15 });
          boxes.push({ x: 0, y: h * 0.5 + 4.15, z: 0, w: w * 0.84, h: 0.75, d: 0.95, color: 0xf97316 }); // crane beam
          boxes.push({ x: 1.1, y: h * 0.5 + 3.45, z: 0, w: 1.3, h: 0.95, d: 1.2, color: 0x1e293b }); // trolley hoist
        } else if (theme === "cabin") {
          // Stepped pitched wooden cabin / barn roof!
          boxes.push({ x: 0, y: h * 0.5 + 0.48, z: 0, w: w + 0.5, h: 0.8, d: d + 0.5, color: 0x991b1b });
          boxes.push({ x: 0, y: h * 0.5 + 1.25, z: 0, w: w * 0.72, h: 0.78, d: d * 0.72, color: 0xb91c1c });
          boxes.push({ x: 0, y: h * 0.5 + 1.95, z: 0, w: w * 0.42, h: 0.65, d: d * 0.42, color: 0x7f1d1d });
        } else if (styleSeed % 3 === 0) {
          // Classic voxel water tower
          boxes.push({ x: -w * 0.22, y: h * 0.5 + 0.55, z: -d * 0.2, w: 0.3, h: 1.0, d: 0.3, color: 0x475569 });
          boxes.push({ x: -w * 0.22 + 0.9, y: h * 0.5 + 0.55, z: -d * 0.2, w: 0.3, h: 1.0, d: 0.3, color: 0x475569 });
          boxes.push({ x: -w * 0.22 + 0.45, y: h * 0.5 + 1.45, z: -d * 0.2, w: 1.55, h: 1.35, d: 1.55, color: 0xb45309 });
          boxes.push({ x: -w * 0.22 + 0.45, y: h * 0.5 + 2.3, z: -d * 0.2, w: 1.75, h: 0.4, d: 1.75, color: 0x78350f });
        } else if (styleSeed % 3 === 1) {
          // HVAC + red antenna
          boxes.push({ x: w * 0.18, y: h * 0.5 + 0.55, z: 0, w: 1.8, h: 0.95, d: 1.5, color: 0x94a3b8 });
          boxes.push({ x: -w * 0.2, y: h * 0.5 + 1.4, z: -d * 0.15, w: 0.24, h: 2.6, d: 0.24, color: 0x334155 });
          boxes.push({ x: -w * 0.2, y: h * 0.5 + 2.75, z: -d * 0.15, w: 0.45, h: 0.45, d: 0.45, color: 0xef4444 });
        } else {
          boxes.push({ x: 0, y: h * 0.5 + 0.65, z: 0, w: w * 0.45, h: 1.15, d: d * 0.45, color: palette.trim });
        }
      }

      }
      const geom = VoxelToon.buildVoxelGeometry(boxes);
      const outlineGeom = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.28, h, d + 0.28));
      cached = { geom, outlineGeom };
      buildingLayerGeoCache.set(key, cached);
    }

    const group = new THREE.Group();
    const mesh = new THREE.Mesh(cached.geom, VoxelToon.getToonVertexMaterial());
    mesh.castShadow = !IS_MOBILE;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Skip extra LineSegments draw call on mobile GPUs (cuts building draw calls in HALF for 60fps!)
    if (!IS_MOBILE && theme !== "liner") {
      const edges = new THREE.LineSegments(cached.outlineGeom, VoxelToon.getEdgeLineMaterial());
      group.add(edges);
    }

    return group;
  };

  /**
   * Voxel Road Bridge with smooth Inclined & Declined Ramps connecting directly to city streets!
   * Aligned along local Z (width = 9.4 matching road, length = 22: ramps [-11..-5] & [5..11], deck [-5..5] at y=3.2).
   */
  let bridgeGeoCache = null;

  VoxelToon.createBridgeMesh = function () {
    VoxelToon.init();
    if (!bridgeGeoCache) {
      const boxes = [];
      const STEEL = 0xdc2626; // Iconic red steel bridge trusses
      const DECK = 0x334155;  // Asphalt bridge deck matching streets
      const PILLAR = 0x64748b;
      const DASH = 0xfacc15;
      const W = 9.4;

      // Stepped voxel Incline Ramp (z: -11 -> -5) and Decline Ramp (z: +5 -> +11)
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const frac = (i + 0.5) / steps;
        const h = 3.2 * frac;
        const zIn = -11 + i + 0.5;
        const zOut = 11 - i - 0.5;
        // Solid concrete/asphalt ramp steps (exact d: 1.0 so adjacent steps never overlap & Z-fight)
        boxes.push({ x: 0, y: h * 0.5, z: zIn, w: W, h, d: 1.0, color: DECK });
        boxes.push({ x: 0, y: h * 0.5, z: zOut, w: W, h, d: 1.0, color: DECK });
        // Side curbs / low guardrails along ramps
        boxes.push({ x: -W * 0.5 + 0.25, y: h + 0.3, z: zIn, w: 0.45, h: 0.6, d: 1.0, color: STEEL });
        boxes.push({ x: W * 0.5 - 0.25, y: h + 0.3, z: zIn, w: 0.45, h: 0.6, d: 1.0, color: STEEL });
        boxes.push({ x: -W * 0.5 + 0.25, y: h + 0.3, z: zOut, w: 0.45, h: 0.6, d: 1.0, color: STEEL });
        boxes.push({ x: W * 0.5 - 0.25, y: h + 0.3, z: zOut, w: 0.45, h: 0.6, d: 1.0, color: STEEL });
        // Yellow road dashes on alternate steps
        if (i % 2 === 1) {
          boxes.push({ x: 0, y: h + 0.04, z: zIn, w: 0.32, h: 0.06, d: 0.9, color: DASH });
          boxes.push({ x: 0, y: h + 0.04, z: zOut, w: 0.32, h: 0.06, d: 0.9, color: DASH });
        }
      }

      // Elevated center span deck (z: -5 -> +5 at y = 3.2)
      boxes.push({ x: 0, y: 2.8, z: 0, w: W, h: 0.8, d: 10.2, color: DECK });
      boxes.push({ x: 0, y: 3.24, z: -2.2, w: 0.32, h: 0.06, d: 2.2, color: DASH });
      boxes.push({ x: 0, y: 3.24, z: 2.2, w: 0.32, h: 0.06, d: 2.2, color: DASH });

      // Concrete support piers under elevated deck
      for (const sx of [-W * 0.42, W * 0.42]) {
        for (const sz of [-4.4, 4.4]) {
          boxes.push({ x: sx, y: 1.25, z: sz, w: 1.1, h: 2.5, d: 1.1, color: PILLAR });
        }
      }

      // Iconic Red Steel Truss Guardrails & Overhead Arch Frame!
      boxes.push({ x: -W * 0.5 + 0.25, y: 3.65, z: 0, w: 0.45, h: 0.9, d: 10.2, color: STEEL });
      boxes.push({ x: W * 0.5 - 0.25, y: 3.65, z: 0, w: 0.45, h: 0.9, d: 10.2, color: STEEL });
      for (const sz of [-4.2, 4.2]) {
        boxes.push({ x: -W * 0.5 + 0.28, y: 5.5, z: sz, w: 0.55, h: 3.6, d: 0.55, color: STEEL });
        boxes.push({ x: W * 0.5 - 0.28, y: 5.5, z: sz, w: 0.55, h: 3.6, d: 0.55, color: STEEL });
        boxes.push({ x: 0, y: 7.2, z: sz, w: W, h: 0.55, d: 0.55, color: STEEL });
      }
      boxes.push({ x: -W * 0.5 + 0.28, y: 7.2, z: 0, w: 0.55, h: 0.55, d: 8.8, color: STEEL });
      boxes.push({ x: W * 0.5 - 0.28, y: 7.2, z: 0, w: 0.55, h: 0.55, d: 8.8, color: STEEL });

      bridgeGeoCache = VoxelToon.buildVoxelGeometry(boxes);
    }
    const mesh = new THREE.Mesh(bridgeGeoCache, VoxelToon.getToonVertexMaterial());
    mesh.castShadow = !IS_MOBILE;
    mesh.receiveShadow = !IS_MOBILE;
    return mesh;
  };

  /**
   * Voxel Park Fountain, Bench, Streetlamp, and Fire Hydrant props!
   */
  const propGeoCache = new Map();

  function sitePropBoxes(kind) {
    const boxes = [];
    const box = (x, y, z, w, h, d, color) => boxes.push({ x, y, z, w, h, d, color });
    const dark = 0x253248;
    const white = 0xf8fafc;
    const blue = 0x0ea5e9;
    const yellow = 0xfbbf24;
    if (kind === "airliner") {
      box(0, 1.5, 0, 2.6, 2.25, 10.6, white);
      box(0, 1.5, 5.55, 1.8, 1.6, 1.3, white);
      box(0, 1.85, 4.65, 2.75, 0.6, 0.75, dark);
      box(0, 1.15, 0, 11.8, 0.4, 2.1, white);
      box(0, 1.15, -1.35, 9, 0.4, 1.1, 0xcbd5e1);
      box(0, 2.8, -4.35, 0.44, 2.8, 1.55, blue);
      box(0, 2.25, -4.65, 5.5, 0.25, 1.35, white);
      for (const side of [-1, 1]) {
        box(side * 3.45, 0.89, 0.62, 1.05, 1.1, 2.15, blue);
        box(side * 3.45, 0.89, 1.74, 0.76, 0.76, 0.2, dark);
        box(side * 0.82, 0.36, 0.15, 0.44, 0.72, 0.55, dark);
        for (let z = -3; z < 3.8; z += 1.05) box(side * 1.32, 1.86, z, 0.12, 0.36, 0.56, blue);
      }
    } else if (kind === "crane") {
      box(0, 0.3, 0, 3.6, 0.6, 3.6, dark);
      for (const x of [-0.66, 0.66]) {
        for (const z of [-0.66, 0.66]) box(x, 4.9, z, 0.24, 9, 0.24, yellow);
      }
      for (let y = 1; y < 9.3; y += 1.2) box(0, y, 0, 1.55, 0.16, 1.55, 0xf59e0b);
      box(1.5, 9.5, 0, 9.2, 0.65, 0.65, yellow);
      box(-2.8, 9, 0, 1.65, 1.1, 1.35, dark);
      box(4.7, 7.35, 0, 0.1, 4.1, 0.1, dark);
      box(4.7, 5.18, 0, 0.62, 0.48, 0.5, dark);
    } else if (kind === "excavator") {
      box(0, 0.92, 0, 2.5, 1.1, 2.9, yellow);
      box(-0.42, 1.94, -0.45, 1.45, 1.2, 1.2, dark);
      box(-0.42, 2.55, -0.45, 1.55, 0.2, 1.35, yellow);
      for (const side of [-1, 1]) box(side * 1.03, 0.4, 0, 0.65, 0.8, 3.5, dark);
      box(0.57, 2.8, 1.35, 0.55, 2.3, 0.66, yellow);
      box(0.57, 3.72, 2.45, 0.55, 0.55, 2.6, yellow);
      box(0.57, 2.46, 3.55, 0.5, 2.25, 0.45, yellow);
      box(0.57, 1.25, 3.58, 1.2, 0.6, 0.95, dark);
    } else if (kind === "camp-tent") {
      box(0, 0.56, 0, 4.7, 1.12, 4.7, 0x899653);
      box(0, 1.4, 0, 3.7, 0.8, 4.7, 0xa4ac69);
      box(0, 2.08, 0, 2.4, 0.66, 4.7, 0xb5bb78);
      box(0, 2.56, 0, 1.18, 0.42, 4.7, 0xc3c786);
      box(0, 0.86, 2.36, 1.35, 1.7, 0.18, 0x394429);
    } else {
      const police = kind === "police-car";
      const body = police ? 0x1e3a8a : 0x596848;
      box(0, 0.68, 0, 2.4, 0.92, 3.85, body);
      box(0, 1.41, police ? 0.1 : 0.95, 2.05, 0.8, 1.65, 0x34455a);
      box(0, 1.85, police ? 0.1 : 0.95, 2.12, 0.2, 1.7, police ? white : body);
      if (police) {
        box(-0.55, 2.08, 0.1, 0.95, 0.28, 0.5, 0xef4444);
        box(0.55, 2.08, 0.1, 0.95, 0.28, 0.5, blue);
        for (const side of [-1, 1]) box(side * 1.21, 0.79, 0, 0.12, 0.44, 1.55, white);
      } else box(0, 1.42, -1.02, 2.2, 1.25, 1.7, 0x899653);
      for (const side of [-1, 1]) {
        for (const z of [-1.23, 1.23]) box(side * 1.17, 0.38, z, 0.45, 0.76, 0.78, dark);
        box(side * 0.79, 0.73, 1.96, 0.43, 0.25, 0.14, 0xffefb5);
      }
    }
    return boxes;
  }

  const sitePropKinds = new Set(["airliner", "crane", "excavator", "camp-tent", "camp-truck", "police-car"]);

  VoxelToon.createPropMesh = function (kind) {
    VoxelToon.init();
    if (!propGeoCache.has(kind)) {
      let boxes = [];
      if (sitePropKinds.has(kind)) {
        boxes = sitePropBoxes(kind);
      } else if (kind === "fountain") {
        boxes = [
          { x: 0, y: 0.45, z: 0, w: 4.8, h: 0.9, d: 4.8, color: 0xcbd5e1 },
          { x: 0, y: 0.72, z: 0, w: 4.0, h: 0.5, d: 4.0, color: 0x38bdf8 },
          { x: 0, y: 1.55, z: 0, w: 1.3, h: 1.8, d: 1.3, color: 0x94a3b8 },
          { x: 0, y: 2.65, z: 0, w: 2.2, h: 0.45, d: 2.2, color: 0xcbd5e1 },
          { x: 0, y: 3.15, z: 0, w: 0.65, h: 1.1, d: 0.65, color: 0x7dd3fc }, // water jet
        ];
      } else if (kind === "bench") {
        boxes = [
          { x: 0, y: 0.55, z: 0, w: 2.2, h: 0.25, d: 0.9, color: 0xb45309 },
          { x: 0, y: 1.0, z: -0.35, w: 2.2, h: 0.7, d: 0.2, color: 0x92400e },
          { x: -0.85, y: 0.28, z: 0, w: 0.22, h: 0.55, d: 0.85, color: 0x1e293b },
          { x: 0.85, y: 0.28, z: 0, w: 0.22, h: 0.55, d: 0.85, color: 0x1e293b },
        ];
      } else if (kind === "lamp") {
        boxes = [
          { x: 0, y: 1.8, z: 0, w: 0.28, h: 3.6, d: 0.28, color: 0x334155 },
          { x: 0.45, y: 3.55, z: 0, w: 1.1, h: 0.24, d: 0.24, color: 0x334155 },
          { x: 0.85, y: 3.35, z: 0, w: 0.55, h: 0.35, d: 0.55, color: 0xfef08a },
        ];
      } else if (kind === "bus-stop") {
        boxes = [
          { x: 0, y: 2.35, z: 0, w: 3.4, h: 0.25, d: 1.6, color: 0x0284c7 },
          { x: -1.45, y: 1.15, z: -0.55, w: 0.22, h: 2.3, d: 0.22, color: 0x334155 },
          { x: 1.45, y: 1.15, z: -0.55, w: 0.22, h: 2.3, d: 0.22, color: 0x334155 },
          { x: 0, y: 1.25, z: -0.6, w: 2.8, h: 1.8, d: 0.14, color: 0xbae6fd },
          { x: 0, y: 0.52, z: -0.2, w: 2.1, h: 0.22, d: 0.65, color: 0xfacc15 },
        ];
      } else if (kind === "boat") {
        // Chunky cartoon voxel sailboat floating on the lake!
        boxes = [
          { x: 0, y: 0.45, z: 0, w: 1.9, h: 0.72, d: 3.6, color: 0xb45309 }, // wooden hull
          { x: 0, y: 0.85, z: 0, w: 1.98, h: 0.22, d: 3.7, color: 0xfef2f2 }, // trim
          { x: 0, y: 2.3, z: 0.15, w: 0.22, h: 2.8, d: 0.22, color: 0x78350f }, // mast
          { x: 0, y: 2.35, z: -0.45, w: 0.14, h: 2.0, d: 1.5, color: 0xffffff }, // white sail
          { x: 0, y: 3.6, z: 0.15, w: 0.16, h: 0.35, d: 0.75, color: 0xef4444 }, // red flag
        ];
      } else if (kind === "lilypad") {
        // Giant chunky voxel lilypad + pink lotus flower!
        boxes = [
          { x: 0, y: 0.12, z: 0, w: 2.4, h: 0.16, d: 2.4, color: 0x16a34a },
          { x: 0.2, y: 0.32, z: 0.1, w: 0.7, h: 0.35, d: 0.7, color: 0xf472b6 },
          { x: 0.2, y: 0.52, z: 0.1, w: 0.35, h: 0.22, d: 0.35, color: 0xfef08a },
        ];
      } else if (kind === "boulder") {
        // Chunky cartoon voxel boulder cluster
        boxes = [
          { x: 0, y: 0.75, z: 0, w: 2.6, h: 1.5, d: 2.3, color: 0x64748b },
          { x: 0.35, y: 1.55, z: -0.2, w: 1.65, h: 0.9, d: 1.5, color: 0x94a3b8 },
          { x: -0.95, y: 0.48, z: 0.75, w: 1.15, h: 0.95, d: 1.1, color: 0x475569 },
        ];
      } else if (kind === "log") {
        // Fallen mossy wooden log
        boxes = [
          { x: 0, y: 0.48, z: 0, w: 3.4, h: 0.9, d: 0.95, color: 0x78350f },
          { x: -1.72, y: 0.48, z: 0, w: 0.14, h: 0.78, d: 0.82, color: 0xd97706 },
          { x: 1.72, y: 0.48, z: 0, w: 0.14, h: 0.78, d: 0.82, color: 0xd97706 },
          { x: 0.4, y: 0.95, z: 0.1, w: 1.1, h: 0.22, d: 0.65, color: 0x22c55e }, // moss patch
        ];
      } else if (kind === "tanker") {
        boxes = [];
        const add=(x,y,z,w,h,d,color)=>boxes.push({x,y,z,w,h,d,color});
        add(0,.52,0,2.2,.48,5.6,0x243452);
        add(0,1.26,2,2.3,1.8,1.6,0xf43b25);
        add(0,1.65,2,2.36,.64,1.68,0x10456a);
        add(0,1.6,-.84,2.24,1.5,3.8,0xed3530);
        add(0,2.4,-.84,1.56,.38,3.75,0xf34b33);
        add(0,1.59,-.84,2.3,.42,3.84,0xffdb29);
        for(const side of [-1,1]){
          add(.8*side,.9,2.82,.45,.25,.15,0xfff5ba);
          for(const z of [-2,-.86,1.9]) add(1.06*side,.38,z,.48,.85,.88,0x142035);
        }
      } else if (kind === "fuel") {
        // Explosive Red & Yellow Gas Station / Fuel Tank Cluster!
        boxes = [
          { x: 0, y: 0.18, z: 0, w: 3.4, h: 0.36, d: 3.4, color: 0x334155 },
          { x: -0.75, y: 1.25, z: -0.5, w: 1.15, h: 1.9, d: 1.15, color: 0xef4444 },
          { x: -0.75, y: 1.25, z: -0.5, w: 1.22, h: 0.38, d: 1.22, color: 0xfacc15 },
          { x: 0.75, y: 1.25, z: -0.5, w: 1.15, h: 1.9, d: 1.15, color: 0xef4444 },
          { x: 0.75, y: 1.25, z: -0.5, w: 1.22, h: 0.38, d: 1.22, color: 0xfacc15 },
          { x: 0, y: 1.05, z: 0.75, w: 1.2, h: 1.5, d: 1.2, color: 0xdc2626 },
          { x: 0, y: 1.05, z: 0.75, w: 1.26, h: 0.34, d: 1.26, color: 0xfef08a },
        ];
      } else {
        // Red fire hydrant!
        boxes = [
          { x: 0, y: 0.55, z: 0, w: 0.6, h: 1.1, d: 0.6, color: 0xef4444 },
          { x: 0, y: 0.72, z: 0, w: 0.9, h: 0.28, d: 0.28, color: 0xdc2626 },
          { x: 0, y: 1.15, z: 0, w: 0.42, h: 0.25, d: 0.42, color: 0xfef08a },
        ];
      }
      propGeoCache.set(kind, VoxelToon.buildVoxelGeometry(boxes));
    }
    const mesh = new THREE.Mesh(propGeoCache.get(kind), VoxelToon.getToonVertexMaterial());
    mesh.castShadow = !IS_MOBILE;
    mesh.receiveShadow = true;
    return mesh;
  };

  /**
   * Voxel rubble pile shown when a building is completely destroyed (and persisted!).
   */
  const rubbleGeoCache = new Map();

  VoxelToon.createRubblePileMesh = function (w, d, wallColor) {
    VoxelToon.init();
    const key = `${w.toFixed(1)}_${d.toFixed(1)}_${wallColor}`;
    let geom = rubbleGeoCache.get(key);
    if (!geom) {
      const boxes = [
        // Scorched concrete foundation slab
        { x: 0, y: 0.18, z: 0, w: w + 0.4, h: 0.36, d: d + 0.4, color: 0x475569 },
        { x: -w * 0.22, y: 0.65, z: -d * 0.18, w: w * 0.38, h: 0.72, d: d * 0.35, color: wallColor },
        { x: w * 0.2, y: 0.55, z: d * 0.16, w: w * 0.32, h: 0.56, d: d * 0.36, color: 0x64748b },
        { x: 0.15, y: 0.92, z: -0.1, w: w * 0.25, h: 0.65, d: d * 0.24, color: wallColor },
        { x: -w * 0.28, y: 0.45, z: d * 0.24, w: 1.2, h: 0.48, d: 1.1, color: 0x334155 },
        { x: w * 0.26, y: 0.42, z: -d * 0.22, w: 1.1, h: 0.44, d: 1.2, color: 0x94a3b8 },
      ];
      geom = VoxelToon.buildVoxelGeometry(boxes);
      rubbleGeoCache.set(key, geom);
    }
    const mesh = new THREE.Mesh(geom, VoxelToon.getToonVertexMaterial());
    mesh.receiveShadow = !IS_MOBILE;
    mesh.castShadow = !IS_MOBILE;
    return mesh;
  };

  /**
   * Cached Voxel Tree factory (oak or pine).
   */
  const treeGeoCache = new Map();

  VoxelToon.createTreeMesh = function (variant = 0) {
    VoxelToon.init();
    if (!treeGeoCache.has(variant)) {
      const boxes = [];
      if (variant % 2 === 0) {
        // Chunky cartoon voxel oak
        boxes.push({ x: 0, y: 1.0, z: 0, w: 0.65, h: 2.0, d: 0.65, color: 0x92400e });
        boxes.push({ x: 0, y: 2.55, z: 0, w: 2.3, h: 1.45, d: 2.3, color: 0x22c55e });
        boxes.push({ x: 0, y: 3.55, z: 0, w: 1.55, h: 0.9, d: 1.55, color: 0x4ade80 });
      } else {
        // Stepped voxel pine
        boxes.push({ x: 0, y: 0.85, z: 0, w: 0.6, h: 1.7, d: 0.6, color: 0x78350f });
        boxes.push({ x: 0, y: 2.0, z: 0, w: 2.2, h: 0.95, d: 2.2, color: 0x15803d });
        boxes.push({ x: 0, y: 2.9, z: 0, w: 1.6, h: 0.9, d: 1.6, color: 0x16a34a });
        boxes.push({ x: 0, y: 3.7, z: 0, w: 0.95, h: 0.8, d: 0.95, color: 0x22c55e });
      }
      treeGeoCache.set(variant, VoxelToon.buildVoxelGeometry(boxes));
    }
    const mesh = new THREE.Mesh(treeGeoCache.get(variant), VoxelToon.getToonVertexMaterial());
    mesh.castShadow = !IS_MOBILE;
    mesh.receiveShadow = true;
    return mesh;
  };

  /**
   * Cached Voxel Car factory (sedan, taxi, truck, van).
   */
  const carGeoCache = new Map();

  VoxelToon.createCarMesh = function (colorHex, isTruck = false) {
    VoxelToon.init();
    const key = `${colorHex}_${isTruck ? 1 : 0}`;
    if (!carGeoCache.has(key)) {
      const boxes = [];
      const WHEEL = 0x1f2937;
      const GLASS = 0xbae6fd;
      const LIGHT = 0xfef08a;
      const TAIL = 0xef4444;

      if (isTruck) {
        // Voxel box truck
        boxes.push({ x: 0, y: 0.72, z: 0.95, w: 1.65, h: 1.0, d: 1.25, color: colorHex });
        boxes.push({ x: 0, y: 1.28, z: 0.82, w: 1.48, h: 0.68, d: 0.98, color: GLASS });
        boxes.push({ x: 0, y: 1.22, z: -0.65, w: 1.75, h: 1.65, d: 2.2, color: 0xf8fafc });
        boxes.push({ x: 0, y: 1.22, z: -0.65, w: 1.82, h: 0.35, d: 2.0, color: colorHex });
      } else {
        // Chunky cartoon voxel car
        boxes.push({ x: 0, y: 0.62, z: 0, w: 1.55, h: 0.68, d: 2.85, color: colorHex });
        boxes.push({ x: 0, y: 1.15, z: -0.1, w: 1.32, h: 0.58, d: 1.45, color: GLASS });
        boxes.push({ x: 0, y: 1.46, z: -0.1, w: 1.36, h: 0.14, d: 1.48, color: colorHex });
      }
      // Headlights & taillights (+Z is forward)
      boxes.push({ x: -0.5, y: 0.66, z: isTruck ? 1.58 : 1.45, w: 0.28, h: 0.22, d: 0.1, color: LIGHT });
      boxes.push({ x: 0.5, y: 0.66, z: isTruck ? 1.58 : 1.45, w: 0.28, h: 0.22, d: 0.1, color: LIGHT });
      boxes.push({ x: -0.5, y: 0.66, z: isTruck ? -1.76 : -1.45, w: 0.28, h: 0.22, d: 0.1, color: TAIL });
      boxes.push({ x: 0.5, y: 0.66, z: isTruck ? -1.76 : -1.45, w: 0.28, h: 0.22, d: 0.1, color: TAIL });

      // 4 chunky wheels
      const wz = isTruck ? 1.05 : 0.85;
      const bz = isTruck ? -1.15 : -0.85;
      boxes.push({ x: -0.8, y: 0.32, z: wz, w: 0.28, h: 0.58, d: 0.58, color: WHEEL });
      boxes.push({ x: 0.8, y: 0.32, z: wz, w: 0.28, h: 0.58, d: 0.58, color: WHEEL });
      boxes.push({ x: -0.8, y: 0.32, z: bz, w: 0.28, h: 0.58, d: 0.58, color: WHEEL });
      boxes.push({ x: 0.8, y: 0.32, z: bz, w: 0.28, h: 0.58, d: 0.58, color: WHEEL });

      carGeoCache.set(key, VoxelToon.buildVoxelGeometry(boxes));
    }
    const mesh = new THREE.Mesh(carGeoCache.get(key), VoxelToon.getToonVertexMaterial());
    mesh.castShadow = !IS_MOBILE;
    mesh.receiveShadow = true;
    return mesh;
  };

  /**
   * Cartoon gradient Sky Dome + fluffy drifting Voxel Clouds.
   */
  VoxelToon.createSkyAndClouds = function () {
    const group = new THREE.Group();

    const skyGeo = new THREE.SphereGeometry(260, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x0369a1) },
        midColor: { value: new THREE.Color(0x0ea5e9) },
        bottomColor: { value: new THREE.Color(0x93c5fd) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.28, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    group.add(skyDome);

    // Big bright cartoon sun disc
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const sunMesh = new THREE.Mesh(new THREE.BoxGeometry(18, 18, 4), sunMat);
    sunMesh.position.set(110, 130, -140);
    sunMesh.lookAt(0, 0, 0);
    group.add(sunMesh);

    // Chunky glowing voxel Moon (opposite the sun for Night & Midnight!)
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const moonMesh = new THREE.Mesh(new THREE.BoxGeometry(15, 15, 4), moonMat);
    moonMesh.position.set(-110, -130, 140);
    moonMesh.lookAt(0, 0, 0);
    group.add(moonMesh);

    // Twinkling voxel starfield (fades in smoothly during Night & Midnight!)
    const starPositions = [];
    for (let i = 0; i < 90; i++) {
      const theta = (i * 2.39996) % (Math.PI * 2);
      const y = 0.18 + ((i * 37) % 100) / 125;
      const r = Math.sqrt(Math.max(0.05, 1 - y * y));
      starPositions.push(Math.cos(theta) * r * 225, y * 225, Math.sin(theta) * r * 225);
    }
    const starsGeom = new THREE.BufferGeometry();
    starsGeom.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
    const starsMat = new THREE.PointsMaterial({
      color: 0xfef9c3,
      size: 3.4,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const stars = new THREE.Points(starsGeom, starsMat);
    group.add(stars);

    // Fluffy voxel clouds that follow around the player
    const cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const cloudGeom = VoxelToon.buildVoxelGeometry([
      { x: 0, y: 0, z: 0, w: 9, h: 2.6, d: 5, color: 0xffffff },
      { x: -3.5, y: 1.2, z: 0.4, w: 4.5, h: 2.2, d: 3.8, color: 0xffffff },
      { x: 2.6, y: 1.5, z: -0.3, w: 5.2, h: 2.5, d: 4.2, color: 0xf8fafc },
    ]);

    const clouds = [];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(cloudGeom, cloudMat);
      const angle = (i / 18) * Math.PI * 2;
      const dist = 55 + (i % 4) * 32;
      m.position.set(
        Math.cos(angle) * dist,
        46 + (i % 3) * 11,
        Math.sin(angle) * dist
      );
      const s = 0.85 + (i % 4) * 0.35;
      m.scale.set(s, s, s);
      cloudGroup.add(m);
      clouds.push({ mesh: m, speed: 1.2 + (i % 5) * 0.45 });
    }
    group.add(cloudGroup);

    return { group, skyDome, skyMat, sunMesh, moonMesh, starsMat, cloudMat, cloudGroup, clouds };
  };

  /**
   * 10 Distinct Tintable Voxel Enemy Archetypes (cached geometry, recycled via tint!)
   * Main body voxels use 0xffffff so setting material.color tints them cleanly.
   */
  const ENEMY_SPECS = [
    {
      id: "chopper",
      name: "CHOPPER",
      fly: true,
      flyHeight: 4.0,
      speed: 11.0,
      range: 10,
      radius: 1.6,
      hp: 1,
      fireRate: 2.1,
      damage: 8,
      hasRotor: true,
      boxes: [],
    },
    {
      id: "drone",
      name: "SCOUT DRONE",
      fly: true,
      flyHeight: 3.4,
      speed: 13.0,
      range: 8.5,
      radius: 1.35,
      hp: 1,
      fireRate: 1.75,
      damage: 6,
      hasRotor: true,
      boxes: [],
    },
    {
      id: "tank",
      name: "MINI TANK",
      fly: false,
      flyHeight: 0,
      speed: 7.5,
      range: 20,
      radius: 1.75,
      hp: 2,
      fireRate: 2.3,
      damage: 10,
      boxes: [],
    },
    {
      id: "crab",
      name: "MEGA CRAB",
      fly: false,
      isCreature: true,
      flyHeight: 0,
      speed: 9.2,
      range: 12,
      radius: 2.1,
      hp: 3,
      fireRate: 2.2,
      damage: 10,
      boxes: [],
    },
    {
      id: "dino",
      name: "RIVAL KAIJU",
      fly: false,
      isCreature: true,
      flyHeight: 0,
      speed: 11.0,
      range: 5.5,
      radius: 1.9,
      hp: 3,
      fireRate: 1.4,
      damage: 12,
      melee: true,
      boxes: [],
    },
    {
      id: "jet",
      name: "STRIKE JET",
      fly: true,
      flyHeight: 5.2,
      speed: 14.0,
      range: 11.5,
      radius: 1.7,
      hp: 1,
      fireRate: 1.9,
      damage: 9,
      boxes: [],
    },
    {
      id: "laser-truck",
      name: "LASER VAN",
      fly: false,
      flyHeight: 0,
      speed: 8.8,
      range: 22,
      radius: 1.75,
      hp: 2,
      fireRate: 2.2,
      damage: 11,
      boxes: [],
    },
    {
      id: "spider",
      name: "MEGA SPIDER",
      fly: false,
      isCreature: true,
      flyHeight: 0,
      speed: 10.2,
      range: 6.0,
      radius: 2.1,
      hp: 3,
      fireRate: 1.4,
      damage: 10,
      melee: true,
      boxes: [],
    },
    {
      id: "ufo",
      name: "ALIEN UFO",
      fly: true,
      flyHeight: 4.6,
      speed: 11.5,
      range: 10.5,
      radius: 1.8,
      hp: 2,
      fireRate: 1.85,
      damage: 10,
      boxes: [],
    },
    {
      id: "mecha",
      name: "MECHA ZILLA",
      fly: false,
      isCreature: true,
      flyHeight: 0,
      speed: 9.8,
      range: 16,
      radius: 1.95,
      hp: 4,
      fireRate: 2.0,
      damage: 13,
      boxes: [],
    },
  ];

  const enemyPartGeoCache = new Map();
  let sharedRotorGeom = null;
  let sharedMiniRotorGeom = null;
  let sharedTailRotorGeom = null;
  let sharedFlameGeom = null;
  let sharedGlowMatCyan = null;
  let sharedGlowMatFlame = null;

  VoxelToon.ENEMY_SPECS = ENEMY_SPECS;

  function createEnemyPart(boxes, bodyMat, includeOutline = true) {
    const g = new THREE.Group();
    const key = boxes
      .map((b) => `${b.x},${b.y},${b.z},${b.w},${b.h},${b.d},${b.color}`)
      .join("|");
    let cached = enemyPartGeoCache.get(key);
    if (!cached) {
      const geom = VoxelToon.buildVoxelGeometry(boxes);
      const outBoxes = boxes.map((b) => ({
        x: b.x,
        y: b.y,
        z: b.z,
        w: b.w + 0.13,
        h: b.h + 0.13,
        d: b.d + 0.13,
        color: 0x22182d,
      }));
      const outGeom = VoxelToon.buildVoxelGeometry(outBoxes);
      cached = { geom, outGeom };
      enemyPartGeoCache.set(key, cached);
    }
    const mesh = new THREE.Mesh(cached.geom, bodyMat);
    mesh.castShadow = !IS_MOBILE;
    mesh.receiveShadow = !IS_MOBILE;
    g.add(mesh);

    // On mobile, only big readable parts (torso/head/claws) get an ink outline; tiny limbs skip it to save draw calls & overdraw
    let outlineThis = includeOutline;
    if (outlineThis && IS_MOBILE) {
      let vol = 0;
      for (const b of boxes) vol += b.w * b.h * b.d;
      outlineThis = vol > 2.6;
    }
    if (outlineThis) {
      g.add(new THREE.Mesh(cached.outGeom, shared.enemyOutlineMat));
    }
    return g;
  }

  /**
   * Build a FULL GODZILLA-SIZED articulated enemy creature rig (same height/presence as Zilla!)
   * with animated legs, arms/claws, torso, jaw, and 2-segment tail!
   */
  function createArticulatedEnemyCreature(spec, tintHex) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshToonMaterial({
      color: tintHex,
      vertexColors: true,
      gradientMap: shared.gradientMap,
    });

    const torso = new THREE.Group();
    let head = null;
    let jaw = null;
    let leftArm = null;
    let rightArm = null;
    let leftLeg = null;
    let rightLeg = null;
    let tail = null;
    let tail2 = null;
    const extraLegs = [];

    if (spec.id === "dino" || spec.id === "mecha") {
      const isMecha = spec.id === "mecha";
      // Full Zilla-scale torso (y = 2.65!)
      torso.position.set(0, 2.65, 0);
      const torsoBoxes = [
        { x: 0, y: 0, z: 0, w: 2.38, h: 2.58, d: 2.08, color: 0xffffff },
        { x: 0, y: 1.38, z: 0.1, w: 2.0, h: 0.82, d: 1.8, color: 0xffffff },
        { x: 0, y: -0.2, z: 0.9, w: 1.54, h: 1.92, d: 0.44, color: isMecha ? 0xcbd5e1 : 0xfef08a },
        // Iconic dorsal spikes / energy fins
        { x: 0, y: 1.38, z: -1.04, w: 0.44, h: 0.78, d: 0.74, color: isMecha ? 0x38bdf8 : 0xfef08a },
        { x: 0, y: 0.48, z: -1.28, w: 0.58, h: 1.12, d: 1.08, color: isMecha ? 0xef4444 : 0xf97316 },
        { x: 0, y: -0.5, z: -1.25, w: 0.54, h: 0.98, d: 0.98, color: isMecha ? 0x38bdf8 : 0xfef08a },
        // Side back spikes
        { x: -0.62, y: 0.45, z: -1.08, w: 0.28, h: 0.62, d: 0.55, color: isMecha ? 0x94a3b8 : 0xfb923c },
        { x: 0.62, y: 0.45, z: -1.08, w: 0.28, h: 0.62, d: 0.55, color: isMecha ? 0x94a3b8 : 0xfb923c },
      ];
      if (isMecha) {
        // Glowing chest reactor + shoulder missile pods + back thrusters
        torsoBoxes.push(
          { x: 0, y: 0.45, z: 1.16, w: 0.92, h: 0.76, d: 0.28, color: 0x1e293b },
          { x: 0, y: 0.45, z: 1.24, w: 0.58, h: 0.46, d: 0.22, color: 0x38bdf8 },
          { x: -1.32, y: 1.35, z: -0.05, w: 0.72, h: 0.78, d: 1.05, color: 0x475569 },
          { x: 1.32, y: 1.35, z: -0.05, w: 0.72, h: 0.78, d: 1.05, color: 0x475569 },
          { x: -1.32, y: 1.35, z: 0.5, w: 0.46, h: 0.46, d: 0.16, color: 0xef4444 },
          { x: 1.32, y: 1.35, z: 0.5, w: 0.46, h: 0.46, d: 0.16, color: 0xef4444 },
          { x: -0.7, y: 0.85, z: -1.18, w: 0.52, h: 0.86, d: 0.52, color: 0x334155 },
          { x: 0.7, y: 0.85, z: -1.18, w: 0.52, h: 0.86, d: 0.52, color: 0x334155 }
        );
      } else {
        // Belly scale stripes + shoulder armor spikes
        torsoBoxes.push(
          { x: 0, y: -0.72, z: 1.02, w: 1.32, h: 0.18, d: 0.28, color: 0xd97706 },
          { x: 0, y: -0.18, z: 1.02, w: 1.32, h: 0.18, d: 0.28, color: 0xd97706 },
          { x: 0, y: 0.36, z: 1.02, w: 1.32, h: 0.18, d: 0.28, color: 0xd97706 },
          { x: -1.18, y: 1.35, z: 0.1, w: 0.45, h: 0.55, d: 0.45, color: 0xfef08a },
          { x: 1.18, y: 1.35, z: 0.1, w: 0.45, h: 0.55, d: 0.45, color: 0xfef08a }
        );
      }
      torso.add(createEnemyPart(torsoBoxes, bodyMat));
      group.add(torso);

      // Head + Snapping Jaw (matches Zilla's ~4.8 height!)
      head = new THREE.Group();
      head.position.set(0, 1.88, 0.25);
      const headBoxes = [
        { x: 0, y: 0.65, z: 0.1, w: 1.82, h: 1.3, d: 1.7, color: 0xffffff },
        { x: 0, y: 0.5, z: 1.18, w: 1.42, h: 0.82, d: 1.12, color: 0xffffff },
      ];
      if (isMecha) {
        headBoxes.push(
          { x: 0, y: 0.88, z: 1.02, w: 1.62, h: 0.4, d: 0.28, color: 0xef4444 }, // glowing cyber visor
          { x: 0, y: 1.48, z: -0.08, w: 0.34, h: 0.82, d: 0.34, color: 0xfef08a }, // crest fin
          { x: -0.96, y: 0.95, z: 0.1, w: 0.22, h: 0.65, d: 0.26, color: 0x38bdf8 }, // ear fin L
          { x: 0.96, y: 0.95, z: 0.1, w: 0.22, h: 0.65, d: 0.26, color: 0x38bdf8 }, // ear fin R
          { x: 0, y: 0.55, z: 1.76, w: 0.88, h: 0.24, d: 0.16, color: 0x334155 } // snout grill
        );
      } else {
        headBoxes.push(
          { x: -0.58, y: 1.52, z: 0.22, w: 0.36, h: 0.95, d: 0.36, color: 0xfef08a }, // big horn L
          { x: 0.58, y: 1.52, z: 0.22, w: 0.36, h: 0.95, d: 0.36, color: 0xfef08a }, // big horn R
          { x: 0, y: 1.36, z: -0.32, w: 0.34, h: 0.56, d: 0.52, color: 0xf97316 }, // head crest
          { x: -0.78, y: 0.86, z: 0.8, w: 0.3, h: 0.44, d: 0.44, color: 0xfef08a }, // fierce eye L
          { x: 0.78, y: 0.86, z: 0.8, w: 0.3, h: 0.44, d: 0.44, color: 0xfef08a }, // fierce eye R
          { x: -0.34, y: 0.74, z: 1.7, w: 0.18, h: 0.18, d: 0.16, color: 0x1e293b }, // nostril L
          { x: 0.34, y: 0.74, z: 1.7, w: 0.18, h: 0.18, d: 0.16, color: 0x1e293b } // nostril R
        );
      }
      for (const side of [-1, 1]) {
        headBoxes.push({ x: side * 0.5, y: 0.02, z: 1.62, w: 0.22, h: 0.34, d: 0.22, color: 0xfff4ce });
        headBoxes.push({ x: side * 0.22, y: 0.05, z: 1.66, w: 0.16, h: 0.24, d: 0.18, color: 0xfff4ce });
        if (!isMecha) {
          headBoxes.push(
            { x: side * 0.9, y: 1.02, z: 0.82, w: 0.22, h: 0.18, d: 0.58, color: 0x243047 },
            { x: side * 0.94, y: 0.84, z: 0.9, w: 0.12, h: 0.25, d: 0.15, color: 0x111827 }
          );
        }
      }
      head.add(createEnemyPart(headBoxes, bodyMat));
      torso.add(head);

      jaw = new THREE.Group();
      jaw.position.set(0, 0.12, 0.45);
      jaw.add(
        createEnemyPart([
          { x: 0, y: -0.18, z: 0.58, w: 1.32, h: 0.4, d: 1.22, color: 0xffffff },
          { x: 0, y: -0.02, z: 0.58, w: 0.98, h: 0.16, d: 0.92, color: 0xef4444 },
          { x: -0.44, y: 0.06, z: 1.02, w: 0.18, h: 0.22, d: 0.18, color: 0xfff4ce },
          { x: 0.44, y: 0.06, z: 1.02, w: 0.18, h: 0.22, d: 0.18, color: 0xfff4ce },
        ], bodyMat)
      );
      head.add(jaw);

      // Articulated Arms with Claws
      const makeArm = (side) => {
        const p = new THREE.Group();
        p.position.set(side * 1.42, 0.72, 0.35);
        p.add(
          createEnemyPart([
            { x: side * 0.15, y: -0.35, z: 0.25, w: 0.78, h: 1.04, d: 0.8, color: 0xffffff },
            { x: side * 0.2, y: -0.68, z: 1.0, w: 0.94, h: 0.88, d: 1.04, color: isMecha ? 0x64748b : 0xd1d5db },
            { x: side * 0.02, y: -0.78, z: 1.62, w: 0.24, h: 0.28, d: 0.38, color: isMecha ? 0x38bdf8 : 0xfef9c3 },
            { x: side * 0.38, y: -0.78, z: 1.62, w: 0.24, h: 0.28, d: 0.38, color: isMecha ? 0x38bdf8 : 0xfef9c3 },
          ], bodyMat)
        );
        return p;
      };
      leftArm = makeArm(-1);
      rightArm = makeArm(1);
      torso.add(leftArm, rightArm);

      // Articulated Stompy Legs with Toe Claws
      const makeLeg = (side) => {
        const p = new THREE.Group();
        p.position.set(side * 0.85, 1.5, 0);
        p.add(
          createEnemyPart([
            { x: 0, y: -0.35, z: 0, w: 1.0, h: 1.24, d: 1.2, color: 0xffffff },
            { x: 0, y: -1.18, z: 0.25, w: 1.1, h: 0.64, d: 1.58, color: 0x334155 },
            { x: -0.32, y: -1.32, z: 1.12, w: 0.24, h: 0.28, d: 0.36, color: 0xfef9c3 },
            { x: 0, y: -1.32, z: 1.16, w: 0.24, h: 0.28, d: 0.38, color: 0xfef9c3 },
            { x: 0.32, y: -1.32, z: 1.12, w: 0.24, h: 0.28, d: 0.36, color: 0xfef9c3 },
          ], bodyMat)
        );
        return p;
      };
      leftLeg = makeLeg(-1);
      rightLeg = makeLeg(1);
      group.add(leftLeg, rightLeg);

      // 2-Segment Whippy Tail
      tail = new THREE.Group();
      tail.position.set(0, -0.85, -1.0);
      tail.add(
        createEnemyPart([
          { x: 0, y: 0, z: -0.82, w: 1.38, h: 1.18, d: 1.65, color: 0xffffff },
          { x: 0, y: 0.72, z: -0.82, w: 0.36, h: 0.56, d: 0.56, color: isMecha ? 0x38bdf8 : 0xf97316 },
        ], bodyMat)
      );
      torso.add(tail);

      tail2 = new THREE.Group();
      tail2.position.set(0, -0.08, -1.55);
      tail2.add(
        createEnemyPart([
          { x: 0, y: 0, z: -0.78, w: 0.88, h: 0.78, d: 1.58, color: isMecha ? 0x94a3b8 : 0xd1d5db },
          { x: 0, y: 0.5, z: -0.88, w: 0.28, h: 0.48, d: 0.48, color: isMecha ? 0xef4444 : 0xfef08a },
        ], bodyMat)
      );
      tail.add(tail2);
    } else if (spec.id === "crab") {
      // GIANT Zilla-sized Mega-Crab with armored ridged shell, wobbling eyestalks & snapping pincers!
      torso.position.set(0, 2.35, 0);
      torso.add(
        createEnemyPart([
          { x: 0, y: 0.22, z: 0, w: 3.75, h: 1.95, d: 2.85, color: 0xffffff },
          { x: 0, y: 1.18, z: -0.15, w: 3.05, h: 0.62, d: 2.25, color: 0xffffff }, // shell dome
          { x: -1.1, y: 1.56, z: -0.3, w: 0.42, h: 0.48, d: 0.42, color: 0xfed7aa }, // shell spike L
          { x: 0, y: 1.64, z: -0.4, w: 0.48, h: 0.56, d: 0.48, color: 0xfed7aa }, // shell spike C
          { x: 1.1, y: 1.56, z: -0.3, w: 0.42, h: 0.48, d: 0.42, color: 0xfed7aa }, // shell spike R
          { x: 0, y: 0.05, z: 1.48, w: 1.65, h: 0.68, d: 0.36, color: 0x1e293b }, // mouth grille
          { x: -0.45, y: 0.05, z: 1.68, w: 0.24, h: 0.34, d: 0.16, color: 0xfef08a }, // mandible tooth L
          { x: 0.45, y: 0.05, z: 1.68, w: 0.24, h: 0.34, d: 0.16, color: 0xfef08a }, // mandible tooth R
        ], bodyMat)
      );
      group.add(torso);

      // Expressive bobbing eyestalks (rig.head)
      head = new THREE.Group();
      head.position.set(0, 1.15, 0.95);
      head.add(
        createEnemyPart([
          { x: -0.95, y: 0.45, z: 0, w: 0.45, h: 0.82, d: 0.45, color: 0xffffff },
          { x: 0.95, y: 0.45, z: 0, w: 0.45, h: 0.82, d: 0.45, color: 0xffffff },
          { x: -0.95, y: 0.72, z: 0.24, w: 0.54, h: 0.54, d: 0.32, color: 0xfef08a },
          { x: 0.95, y: 0.72, z: 0.24, w: 0.54, h: 0.54, d: 0.32, color: 0xfef08a },
          { x: -0.95, y: 0.72, z: 0.42, w: 0.24, h: 0.28, d: 0.12, color: 0x111827 },
          { x: 0.95, y: 0.72, z: 0.42, w: 0.24, h: 0.28, d: 0.12, color: 0x111827 },
        ], bodyMat)
      );
      torso.add(head);

      const makeClaw = (side) => {
        const p = new THREE.Group();
        p.position.set(side * 2.15, 0.1, 0.85);
        p.add(
          createEnemyPart([
            { x: side * 0.2, y: 0, z: 0.65, w: 0.88, h: 0.88, d: 1.25, color: 0xd1d5db },
            { x: side * 0.28, y: 0.22, z: 1.7, w: 1.52, h: 1.32, d: 1.28, color: 0xffffff },
            { x: side * 0.72, y: 0.28, z: 2.65, w: 0.54, h: 0.8, d: 1.15, color: 0xfed7aa },
            { x: side * -0.15, y: 0.1, z: 2.5, w: 0.52, h: 0.62, d: 0.95, color: 0xfed7aa },
          ], bodyMat)
        );
        return p;
      };
      leftArm = makeClaw(-1);
      rightArm = makeClaw(1);
      torso.add(leftArm, rightArm);

      addCreatureLegs(3, 1.52, 1.64, extraLegs, group, bodyMat);
    } else {
      // GIANT Zilla-sized Mega-Spider with venomous glowing abdomen, 8 eyes & snapping fangs!
      torso.position.set(0, 2.35, 0);
      torso.add(
        createEnemyPart([
          { x: 0, y: 0.45, z: -0.95, w: 2.95, h: 2.25, d: 3.1, color: 0xffffff }, // giant abdomen
          { x: 0, y: 1.48, z: -0.95, w: 1.75, h: 0.45, d: 2.1, color: 0x4ade80 }, // venomous stripe
          { x: 0, y: 0.45, z: -2.55, w: 1.15, h: 0.85, d: 0.45, color: 0x1e293b }, // spinneret
          { x: 0, y: 0.12, z: 1.25, w: 2.1, h: 1.5, d: 1.7, color: 0xd1d5db }, // cephalothorax
        ], bodyMat)
      );
      group.add(torso);

      // Menacing 8-eyed spider face (rig.head)
      head = new THREE.Group();
      head.position.set(0, 0.25, 2.05);
      head.add(
        createEnemyPart([
          { x: -0.58, y: 0.28, z: 0.12, w: 0.44, h: 0.44, d: 0.24, color: 0xef4444 },
          { x: 0.58, y: 0.28, z: 0.12, w: 0.44, h: 0.44, d: 0.24, color: 0xef4444 },
          { x: -0.18, y: 0.42, z: 0.14, w: 0.34, h: 0.34, d: 0.22, color: 0xfef08a },
          { x: 0.18, y: 0.42, z: 0.14, w: 0.34, h: 0.34, d: 0.22, color: 0xfef08a },
          { x: -0.92, y: 0.08, z: 0.02, w: 0.28, h: 0.28, d: 0.22, color: 0xef4444 },
          { x: 0.92, y: 0.08, z: 0.02, w: 0.28, h: 0.28, d: 0.22, color: 0xef4444 },
        ], bodyMat)
      );
      torso.add(head);

      const makeFang = (side) => {
        const p = new THREE.Group();
        p.position.set(side * 0.85, -0.32, 1.9);
        p.add(
          createEnemyPart([
            { x: 0, y: -0.25, z: 0.55, w: 0.64, h: 0.85, d: 0.88, color: 0x1e293b },
            { x: -side * 0.12, y: -0.78, z: 0.82, w: 0.32, h: 0.55, d: 0.38, color: 0x4ade80 }, // venom tip
          ], bodyMat)
        );
        return p;
      };
      leftArm = makeFang(-1);
      rightArm = makeFang(1);
      torso.add(leftArm, rightArm);

      addCreatureLegs(4, 1.28, 1.88, extraLegs, group, bodyMat);
    }

    return {
      group,
      bodyMat,
      bodyMesh: torso,
      rotor: null,
      spec,
      rig: { torso, head, jaw, leftArm, rightArm, leftLeg, rightLeg, tail, tail2, extraLegs },
    };
  }

  function addCreatureLegs(count, rootX, rootY, legs, group, bodyMat) {
    for (let row = 0; row < count; row++) {
      for (const side of [-1, 1]) {
        const limb = new THREE.Group();
        limb.position.set(side * rootX, rootY, (row - (count - 1) / 2) * 0.92);
        limb.userData.side = side;
        limb.add(createEnemyPart([
          { x: side * 0.48, y: 0.1, z: 0, w: 1.14, h: 0.48, d: 0.5, color: 0xcbd5e1 },
          { x: side * 0.96, y: -0.38, z: 0, w: 0.54, h: 1.28, d: 0.48, color: 0x64748b },
          { x: side * 1.12, y: -1.13, z: 0.08, w: 0.48, h: 0.57, d: 0.58, color: 0x334155 },
          { x: side * 1.19, y: -1.4, z: 0.25, w: 0.38, h: 0.25, d: 0.72, color: 0xfef3c7 },
        ], bodyMat, !IS_MOBILE));
        legs.push(limb);
        group.add(limb);
      }
    }
  }

  function createArticulatedEnemyVehicle(spec, tintHex) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshToonMaterial({
      color: tintHex,
      vertexColors: true,
      gradientMap: shared.gradientMap,
    });

    if (!sharedRotorGeom) {
      sharedRotorGeom = VoxelToon.buildVoxelGeometry([
        { x: 0, y: 0, z: 0, w: 3.9, h: 0.12, d: 0.34, color: 0x1f2937 },
        { x: 0, y: 0, z: 0, w: 0.34, h: 0.12, d: 3.9, color: 0x1f2937 },
        { x: 0, y: 0.08, z: 0, w: 0.52, h: 0.24, d: 0.52, color: 0xfef08a },
      ]);
      sharedMiniRotorGeom = VoxelToon.buildVoxelGeometry([
        { x: 0, y: 0, z: 0, w: 1.25, h: 0.08, d: 0.18, color: 0x1f2937 },
        { x: 0, y: 0, z: 0, w: 0.18, h: 0.08, d: 1.25, color: 0x1f2937 },
      ]);
      sharedTailRotorGeom = VoxelToon.buildVoxelGeometry([
        { x: 0, y: 0, z: 0, w: 0.12, h: 1.15, d: 0.22, color: 0x1f2937 },
        { x: 0, y: 0, z: 0, w: 0.12, h: 0.22, d: 1.15, color: 0x1f2937 },
      ]);
      sharedFlameGeom = new THREE.BoxGeometry(0.46, 0.46, 0.95);
      sharedGlowMatFlame = new THREE.MeshBasicMaterial({ color: 0xf97316, toneMapped: false });
      sharedGlowMatCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
    }

    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);
    let rotor = null;
    let tailRotor = null;
    let turret = null;
    let barrel = null;
    let spinRing = null;
    let coreGlow = null;
    const subRotors = [];
    const flames = [];

    if (spec.id === "chopper") {
      // Armored Gunship Chopper with stub wings, twin rocket pods, chin gun, tail rotor & main rotor!
      bodyPivot.add(createEnemyPart([
        { x: 0, y: 0.05, z: 0.25, w: 1.9, h: 1.38, d: 2.75, color: 0xffffff },
        { x: 0, y: 0.28, z: 1.38, w: 1.52, h: 0.88, d: 0.96, color: 0x38bdf8 }, // cockpit glass
        { x: -0.45, y: 0.5, z: 1.82, w: 0.32, h: 0.26, d: 0.12, color: 0xe0f2fe }, // canopy shine
        { x: 0, y: -0.42, z: 1.68, w: 0.36, h: 0.32, d: 0.85, color: 0x334155 }, // chin cannon
        { x: 0, y: 0.15, z: -2.0, w: 0.56, h: 0.58, d: 2.35, color: 0xd1d5db }, // tail boom
        { x: 0, y: 0.65, z: -3.05, w: 0.28, h: 1.18, d: 0.62, color: 0xffffff }, // tail fin
        // Side stub wings + rocket pods
        { x: -1.38, y: -0.08, z: 0.18, w: 1.05, h: 0.26, d: 0.92, color: 0x475569 },
        { x: 1.38, y: -0.08, z: 0.18, w: 1.05, h: 0.26, d: 0.92, color: 0x475569 },
        { x: -1.55, y: -0.35, z: 0.35, w: 0.56, h: 0.56, d: 1.15, color: 0x334155 },
        { x: 1.55, y: -0.35, z: 0.35, w: 0.56, h: 0.56, d: 1.15, color: 0x334155 },
        { x: -1.55, y: -0.35, z: 0.96, w: 0.38, h: 0.38, d: 0.22, color: 0xef4444 },
        { x: 1.55, y: -0.35, z: 0.96, w: 0.38, h: 0.38, d: 0.22, color: 0xef4444 },
        // Skids + struts
        { x: -0.82, y: -0.88, z: 0.2, w: 0.24, h: 0.24, d: 2.55, color: 0x334155 },
        { x: 0.82, y: -0.88, z: 0.2, w: 0.24, h: 0.24, d: 2.55, color: 0x334155 },
        { x: 0, y: 0.86, z: 0.15, w: 0.65, h: 0.36, d: 0.65, color: 0x334155 }, // rotor mast
      ], bodyMat));
      rotor = new THREE.Mesh(sharedRotorGeom, shared.toonVertexMat);
      rotor.position.set(0, 1.12, 0.15);
      bodyPivot.add(rotor);

      tailRotor = new THREE.Mesh(sharedTailRotorGeom, shared.toonVertexMat);
      tailRotor.position.set(0.24, 0.72, -3.05);
      bodyPivot.add(tailRotor);
    } else if (spec.id === "drone") {
      // Sleek Quad-Rotor Tactical Drone with cyclops optic, twin blasters & 4 spinning rotors!
      bodyPivot.add(createEnemyPart([
        { x: 0, y: 0, z: 0, w: 1.65, h: 0.82, d: 1.65, color: 0xffffff },
        { x: 0, y: 0.48, z: -0.1, w: 1.05, h: 0.32, d: 1.05, color: 0x334155 }, // top dome
        { x: 0, y: 0.88, z: -0.35, w: 0.14, h: 0.62, d: 0.14, color: 0x94a3b8 }, // antenna
        { x: 0, y: 1.22, z: -0.35, w: 0.24, h: 0.24, d: 0.24, color: 0xef4444 }, // beacon
        { x: 0, y: 0.02, z: 0.88, w: 0.92, h: 0.56, d: 0.26, color: 0x1e293b }, // visor frame
        { x: 0, y: 0.02, z: 0.98, w: 0.58, h: 0.36, d: 0.18, color: 0xef4444 }, // glowing optic
        // 4 diagonal arms
        { x: -1.05, y: 0.12, z: 1.05, w: 0.78, h: 0.26, d: 0.78, color: 0x334155 },
        { x: 1.05, y: 0.12, z: 1.05, w: 0.78, h: 0.26, d: 0.78, color: 0x334155 },
        { x: -1.05, y: 0.12, z: -1.05, w: 0.78, h: 0.26, d: 0.78, color: 0x334155 },
        { x: 1.05, y: 0.12, z: -1.05, w: 0.78, h: 0.26, d: 0.78, color: 0x334155 },
        // Under-slung twin blasters
        { x: -0.58, y: -0.52, z: 0.42, w: 0.28, h: 0.28, d: 0.95, color: 0x475569 },
        { x: 0.58, y: -0.52, z: 0.42, w: 0.28, h: 0.28, d: 0.95, color: 0x475569 },
      ], bodyMat));
      for (const [rx, rz] of [[-1.05, 1.05], [1.05, 1.05], [-1.05, -1.05], [1.05, -1.05]]) {
        const sr = new THREE.Mesh(sharedMiniRotorGeom, shared.toonVertexMat);
        sr.position.set(rx, 0.32, rz);
        bodyPivot.add(sr);
        subRotors.push(sr);
      }
    } else if (spec.id === "tank") {
      // Chunky Battle Tank with detailed treads, headlights, independently rotating TURRET & recoiling BARREL!
      bodyPivot.add(createEnemyPart([
        { x: 0, y: 0.68, z: 0, w: 2.48, h: 0.88, d: 3.15, color: 0xffffff }, // main hull
        { x: 0, y: 0.75, z: 1.52, w: 2.1, h: 0.56, d: 0.45, color: 0xd1d5db }, // front armor
        { x: -0.78, y: 0.98, z: 1.62, w: 0.34, h: 0.24, d: 0.2, color: 0xfef08a }, // headlight L
        { x: 0.78, y: 0.98, z: 1.62, w: 0.34, h: 0.24, d: 0.2, color: 0xfef08a }, // headlight R
        { x: -0.65, y: 0.95, z: -1.55, w: 0.42, h: 0.42, d: 0.45, color: 0x334155 }, // exhaust L
        { x: 0.65, y: 0.95, z: -1.55, w: 0.42, h: 0.42, d: 0.45, color: 0x334155 }, // exhaust R
        // Heavy treads + wheel hubs
        { x: -1.32, y: 0.44, z: 0, w: 0.52, h: 0.86, d: 3.25, color: 0x1f2937 },
        { x: 1.32, y: 0.44, z: 0, w: 0.52, h: 0.86, d: 3.25, color: 0x1f2937 },
        { x: -1.58, y: 0.38, z: 0.95, w: 0.14, h: 0.42, d: 0.42, color: 0x64748b },
        { x: -1.58, y: 0.38, z: 0, w: 0.14, h: 0.42, d: 0.42, color: 0x64748b },
        { x: -1.58, y: 0.38, z: -0.95, w: 0.14, h: 0.42, d: 0.42, color: 0x64748b },
        { x: 1.58, y: 0.38, z: 0.95, w: 0.14, h: 0.42, d: 0.42, color: 0x64748b },
        { x: 1.58, y: 0.38, z: 0, w: 0.14, h: 0.42, d: 0.42, color: 0x64748b },
        { x: 1.58, y: 0.38, z: -0.95, w: 0.14, h: 0.42, d: 0.42, color: 0x64748b },
      ], bodyMat));

      turret = new THREE.Group();
      turret.position.set(0, 1.38, -0.05);
      turret.add(createEnemyPart([
        { x: 0, y: 0.08, z: 0, w: 1.72, h: 0.82, d: 1.85, color: 0xe5e7eb },
        { x: 0.38, y: 0.56, z: -0.22, w: 0.68, h: 0.24, d: 0.68, color: 0x475569 }, // hatch
        { x: -0.62, y: 0.78, z: -0.65, w: 0.12, h: 0.95, d: 0.12, color: 0x334155 }, // whip antenna
        { x: 0, y: 0.12, z: 0.98, w: 0.85, h: 0.56, d: 0.38, color: 0x64748b }, // mantlet
      ], bodyMat));
      bodyPivot.add(turret);

      barrel = new THREE.Group();
      barrel.position.set(0, 0.14, 1.08);
      barrel.add(createEnemyPart([
        { x: 0, y: 0, z: 0.85, w: 0.38, h: 0.38, d: 1.75, color: 0x334155 },
        { x: 0, y: 0, z: 1.78, w: 0.54, h: 0.54, d: 0.34, color: 0xef4444 }, // muzzle tip
      ], bodyMat, !IS_MOBILE));
      turret.add(barrel);
    } else if (spec.id === "jet") {
      // Swept-Wing Strike Jet with twin tail fins, wing missiles & flickering twin afterburners!
      bodyPivot.add(createEnemyPart([
        { x: 0, y: 0, z: 0.2, w: 1.08, h: 0.82, d: 3.65, color: 0xffffff }, // fuselage
        { x: 0, y: -0.04, z: 2.35, w: 0.62, h: 0.52, d: 0.85, color: 0xef4444 }, // nose cone
        { x: 0, y: 0.48, z: 0.85, w: 0.74, h: 0.5, d: 1.25, color: 0x38bdf8 }, // cockpit
        { x: 0, y: -0.06, z: -0.25, w: 4.15, h: 0.24, d: 1.48, color: 0xffffff }, // swept delta wings
        { x: 0, y: -0.06, z: -0.78, w: 2.85, h: 0.22, d: 0.95, color: 0xd1d5db }, // trailing wing
        // Twin angled tail fins
        { x: -0.62, y: 0.58, z: -1.35, w: 0.24, h: 1.05, d: 0.88, color: 0xd1d5db },
        { x: 0.62, y: 0.58, z: -1.35, w: 0.24, h: 1.05, d: 0.88, color: 0xd1d5db },
        // Wingtip missiles
        { x: -2.02, y: -0.22, z: -0.1, w: 0.26, h: 0.26, d: 1.25, color: 0xef4444 },
        { x: 2.02, y: -0.22, z: -0.1, w: 0.26, h: 0.26, d: 1.25, color: 0xef4444 },
        // Twin engine nozzles
        { x: -0.36, y: -0.02, z: -1.78, w: 0.44, h: 0.44, d: 0.42, color: 0x334155 },
        { x: 0.36, y: -0.02, z: -1.78, w: 0.44, h: 0.44, d: 0.42, color: 0x334155 },
      ], bodyMat));
      for (const fx of [-0.36, 0.36]) {
        const fl = new THREE.Mesh(sharedFlameGeom, sharedGlowMatFlame);
        fl.position.set(fx, -0.02, -2.35);
        bodyPivot.add(fl);
        flames.push(fl);
      }
    } else if (spec.id === "laser-truck") {
      // Tactical Laser Van with lightbar, heavy wheels & rotating/aiming rooftop LASER DISH!
      bodyPivot.add(createEnemyPart([
        { x: 0, y: 0.88, z: 0, w: 2.12, h: 1.22, d: 3.45, color: 0xffffff }, // van body
        { x: 0, y: 1.28, z: 1.18, w: 1.82, h: 0.68, d: 0.94, color: 0x38bdf8 }, // windshield
        { x: 0, y: 0.48, z: 1.78, w: 2.18, h: 0.38, d: 0.28, color: 0x334155 }, // armored bumper
        { x: -0.68, y: 0.82, z: 1.76, w: 0.34, h: 0.24, d: 0.14, color: 0xfef08a }, // headlights
        { x: 0.68, y: 0.82, z: 1.76, w: 0.34, h: 0.24, d: 0.14, color: 0xfef08a },
        // Siren lightbar
        { x: -0.42, y: 1.64, z: 1.05, w: 0.65, h: 0.26, d: 0.34, color: 0xef4444 },
        { x: 0.42, y: 1.64, z: 1.05, w: 0.65, h: 0.26, d: 0.34, color: 0x38bdf8 },
        // 4 chunky wheels
        { x: -1.12, y: 0.38, z: 1.08, w: 0.38, h: 0.74, d: 0.74, color: 0x1f2937 },
        { x: 1.12, y: 0.38, z: 1.08, w: 0.38, h: 0.74, d: 0.74, color: 0x1f2937 },
        { x: -1.12, y: 0.38, z: -1.08, w: 0.38, h: 0.74, d: 0.74, color: 0x1f2937 },
        { x: 1.12, y: 0.38, z: -1.08, w: 0.38, h: 0.74, d: 0.74, color: 0x1f2937 },
      ], bodyMat));

      turret = new THREE.Group();
      turret.position.set(0, 1.56, -0.58);
      turret.add(createEnemyPart([
        { x: 0, y: 0.16, z: 0, w: 0.88, h: 0.42, d: 0.88, color: 0x334155 }, // pedestal
      ], bodyMat, !IS_MOBILE));
      bodyPivot.add(turret);

      barrel = new THREE.Group();
      barrel.position.set(0, 0.58, 0);
      barrel.add(createEnemyPart([
        { x: 0, y: 0, z: -0.1, w: 1.52, h: 1.18, d: 0.38, color: 0xfef08a }, // giant laser dish
        { x: 0, y: 0, z: 0.35, w: 0.42, h: 0.42, d: 0.85, color: 0xef4444 }, // glowing emitter
      ], bodyMat));
      turret.add(barrel);
    } else {
      // ALIEN UFO with glass dome, little alien pilot inside, spinning rim lights & pulsing beam core!
      bodyPivot.add(createEnemyPart([
        { x: 0, y: 0, z: 0, w: 3.35, h: 0.62, d: 3.35, color: 0xffffff }, // main saucer
        { x: 0, y: 0.36, z: 0, w: 2.45, h: 0.35, d: 2.45, color: 0xd1d5db }, // upper deck
        { x: 0, y: 0.85, z: 0, w: 1.65, h: 0.92, d: 1.65, color: 0x7dd3fc }, // glass dome
        { x: 0, y: 0.82, z: 0.1, w: 0.72, h: 0.68, d: 0.72, color: 0x4ade80 }, // alien pilot!
        { x: 0, y: -0.38, z: 0, w: 1.85, h: 0.32, d: 1.85, color: 0x334155 }, // underside ring
      ], bodyMat));

      spinRing = new THREE.Group();
      const orbBoxes = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        orbBoxes.push({
          x: Math.cos(a) * 1.65,
          y: 0.05,
          z: Math.sin(a) * 1.65,
          w: 0.36,
          h: 0.36,
          d: 0.36,
          color: k % 2 === 0 ? 0xfef08a : 0x38bdf8,
        });
      }
      spinRing.add(createEnemyPart(orbBoxes, shared.toonVertexMat, false));
      bodyPivot.add(spinRing);

      coreGlow = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 1.15), sharedGlowMatCyan);
      coreGlow.position.set(0, -0.56, 0);
      bodyPivot.add(coreGlow);
    }

    return {
      group,
      bodyMat,
      bodyMesh: bodyPivot,
      rotor,
      spec,
      rig: {
        isVehicle: true,
        bodyPivot,
        rotor,
        tailRotor,
        subRotors,
        turret,
        barrel,
        flames,
        spinRing,
        coreGlow,
      },
    };
  }

  VoxelToon.createEnemyMesh = function (typeIdx, tintHex) {
    VoxelToon.init();
    const spec = ENEMY_SPECS[typeIdx % ENEMY_SPECS.length];
    if (spec.isCreature) {
      return createArticulatedEnemyCreature(spec, tintHex);
    }
    return createArticulatedEnemyVehicle(spec, tintHex);
  };

  /**
   * Juicy 3D Voxel Heart pickup (red or golden) with black ink outline + glow ring!
   */
  let heartGeoCache = null;

  VoxelToon.createHeartPickupMesh = function (golden = false) {
    VoxelToon.init();
    if (!heartGeoCache) {
      const s = 0.42;
      // Classic chunky 3D voxel heart silhouette
      const boxes = [
        { x: 0, y: -1.2 * s, z: 0, w: s, h: s, d: 1.4 * s, color: 0xffffff },
        { x: 0, y: -0.2 * s, z: 0, w: 3 * s, h: s, d: 1.5 * s, color: 0xffffff },
        { x: 0, y: 0.8 * s, z: 0, w: 5 * s, h: 1.2 * s, d: 1.6 * s, color: 0xffffff },
        { x: -1.3 * s, y: 1.9 * s, z: 0, w: 2.2 * s, h: 1.1 * s, d: 1.5 * s, color: 0xffffff },
        { x: 1.3 * s, y: 1.9 * s, z: 0, w: 2.2 * s, h: 1.1 * s, d: 1.5 * s, color: 0xffffff },
        // Cute glossy white shine voxel on top-left lobe
        { x: -1.6 * s, y: 2.0 * s, z: 0.72 * s, w: 0.65 * s, h: 0.65 * s, d: 0.28 * s, color: 0xffffff },
      ];
      const geom = VoxelToon.buildVoxelGeometry(boxes);
      const outBoxes = boxes.slice(0, 5).map((b) => ({
        x: b.x,
        y: b.y,
        z: b.z,
        w: b.w + 0.16,
        h: b.h + 0.16,
        d: b.d + 0.16,
        color: 0x111827,
      }));
      const outGeom = VoxelToon.buildVoxelGeometry(outBoxes);
      const haloGeom = new THREE.RingGeometry(0.9, 1.45, 18);
      heartGeoCache = { geom, outGeom, haloGeom };
    }

    const group = new THREE.Group();
    const spinGroup = new THREE.Group();
    group.add(spinGroup);

    const mat = new THREE.MeshToonMaterial({
      color: golden ? 0xfacc15 : 0xff2e63,
      gradientMap: shared.gradientMap,
    });
    const mesh = new THREE.Mesh(heartGeoCache.geom, mat);
    mesh.castShadow = !IS_MOBILE;
    spinGroup.add(mesh);

    const outMesh = new THREE.Mesh(heartGeoCache.outGeom, shared.outlineMat);
    spinGroup.add(outMesh);

    const haloMat = new THREE.MeshBasicMaterial({
      color: golden ? 0xfef08a : 0xff6b9d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(heartGeoCache.haloGeom, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.85;
    group.add(halo);

    return { group, spinGroup, mat, halo, haloMat };
  };

  /**
   * 4 Zilla Rides (attached to Zilla OR glowing rotating street pickups!)
   * kind: "skateboard" | "jetpack" | "pogo" | "bulldozer"
   */
  const rideBoxes = {
    skateboard: [
      { x: 0, y: 0.42, z: 0, w: 2.3, h: 0.28, d: 5.2, color: 0x1e293b }, // grip deck
      { x: 0, y: 0.36, z: 0, w: 2.38, h: 0.16, d: 4.8, color: 0xfacc15 }, // bright stripe
      { x: 0, y: 0.52, z: 2.45, w: 2.1, h: 0.28, d: 0.65, color: 0xf97316 }, // kicktail front
      { x: 0, y: 0.52, z: -2.45, w: 2.1, h: 0.28, d: 0.65, color: 0xf97316 }, // kicktail back
      { x: -1.15, y: 0.18, z: 1.65, w: 0.42, h: 0.55, d: 0.55, color: 0xef4444 }, // wheel FL
      { x: 1.15, y: 0.18, z: 1.65, w: 0.42, h: 0.55, d: 0.55, color: 0xef4444 }, // wheel FR
      { x: -1.15, y: 0.18, z: -1.65, w: 0.42, h: 0.55, d: 0.55, color: 0xef4444 }, // wheel BL
      { x: 1.15, y: 0.18, z: -1.65, w: 0.42, h: 0.55, d: 0.55, color: 0xef4444 }, // wheel BR
    ],
    jetpack: [
      { x: -0.68, y: 0.2, z: 0, w: 0.85, h: 2.0, d: 0.85, color: 0xe2e8f0 }, // tank L
      { x: 0.68, y: 0.2, z: 0, w: 0.85, h: 2.0, d: 0.85, color: 0xe2e8f0 }, // tank R
      { x: -0.68, y: 0.4, z: 0, w: 0.92, h: 0.35, d: 0.92, color: 0xef4444 }, // red band L
      { x: 0.68, y: 0.4, z: 0, w: 0.92, h: 0.35, d: 0.92, color: 0xef4444 }, // red band R
      { x: 0, y: 0.3, z: 0.25, w: 1.6, h: 0.6, d: 0.5, color: 0x334155 }, // harness
      { x: -0.68, y: -0.95, z: 0, w: 0.65, h: 0.45, d: 0.65, color: 0xf97316 }, // nozzle L
      { x: 0.68, y: -0.95, z: 0, w: 0.65, h: 0.45, d: 0.65, color: 0xf97316 }, // nozzle R
    ],
    pogo: [
      // Giant chunky bright-yellow & orange pogo shaft standing clearly IN FRONT & BELOW Zilla!
      { x: 0, y: 2.35, z: 0, w: 0.65, h: 3.4, d: 0.65, color: 0xfacc15 }, // bright yellow main pole
      { x: 0, y: 4.1, z: 0, w: 3.2, h: 0.48, d: 0.55, color: 0xef4444 }, // wide red handlebar
      { x: -1.65, y: 4.1, z: 0, w: 0.55, h: 0.58, d: 0.62, color: 0x1e293b }, // grip L
      { x: 1.65, y: 4.1, z: 0, w: 0.55, h: 0.58, d: 0.62, color: 0x1e293b }, // grip R
      { x: 0, y: 1.45, z: 0, w: 2.8, h: 0.42, d: 0.72, color: 0x1e293b }, // chunky foot pegs
      // Giant bouncy cyan & orange spring coil clearly visible below Zilla's feet!
      { x: 0, y: 0.85, z: 0, w: 1.15, h: 0.32, d: 1.15, color: 0x38bdf8 },
      { x: 0, y: 0.45, z: 0, w: 1.15, h: 0.32, d: 1.15, color: 0xf97316 },
      { x: 0, y: 0.05, z: 0, w: 0.95, h: 0.45, d: 0.95, color: 0x1e293b }, // rubber bounce tip
    ],
    bulldozer: buildDozer(false),
    dozerMounted: buildDozer(true),
  };

  function buildDozer(mounted) {
    const parts = [];
    const box = (x,y,z,w,h,d,color) => parts.push({x,y,z,w,h,d,color});
    const gold = 0xffbe08, amber = 0xe57905, tire = 0x182034, steel = 0x65758a;
    // Low engine deck, glass cab, overhanging canopy and exhaust.
    box(0,.72,-.2,3.65,1.05,4.5,amber);
    box(0,1.36,.95,2.95,.74,1.95,gold);
    box(0,1.42,1.94,1.8,.65,.14,tire);
    // Leave a central channel for the rider and tail on the equipped version.
    if (mounted) {
      for (const side of [-1,1]) {
        box(side*1.29,2.04,-1.12,.15,1.04,1.98,0x32bfe5);
        box(side*1.29,2.78,-1.12,.43,.25,2.32,gold);
        box(side*1.29,3,-1.83,.32,.22,.39,0xff531b);
      }
    } else {
      box(0,1.95,-1.12,2.55,1.52,1.9,tire);
      box(0,2.04,-1.12,2.63,1.04,1.98,0x32bfe5);
      box(0,2.78,-1.12,3.02,.25,2.32,gold);
      box(0,2.98,-1.83,.54,.25,.5,0xff531b);
    }
    box(1.23,2.15,.78,.26,1.38,.26,tire);
    box(1.23,2.86,.83,.38,.18,.42,steel);
    for (const side of [-1,1]) {
      for (const z of [-2.06,-.18]) box(side*1.27,2,z,.21,1.28,.23,gold);
      box(side*1.21,1.54,1.97,.41,.32,.15,0xffffcf);
      box(side*1.3,.89,-2.49,.51,.26,.17,0xff351b);
      // Caterpillar belts with individual shoes, rollers and hydraulic push arms.
      box(side*1.92,.64,-.26,1.01,1.24,4.42,tire);
      box(side*1.92,1.39,-.24,1.12,.19,4.55,gold);
      for(let i=0;i<5;i++) {
        const z = -1.99+i*.86;
        box(side*2.44,.64,z,.16,.68,.67,steel);
        box(side*2.54,.64,z,.1,.36,.35,gold);
      }
      for(let i=0;i<10;i++) box(side*1.92,.64,-2.4+i*.48,1.07,1.34,.22,0x354154);
      box(side*1.47,.69,1.97,.37,.39,2.19,steel);
      box(side*1.47,1.1,2.29,.28,.24,1.06,0xe0edf4);
      box(side*2.77,1,2.99,.29,1.86,.91,amber);
    }
    // Scooped blade, reinforced lip, high contrast stripes and digging teeth.
    box(0,.97,2.69,5.48,1.76,.46,gold);
    box(0,1.88,2.76,5.78,.23,.63,amber);
    box(0,.21,3.08,5.88,.32,.86,steel);
    for(let i=-3;i<=3;i++) {
      box(i*.79,.06,3.55,.42,.22,.53,0xdde6ec);
      box(i*.79,1.61,2.95,.38,.34,.09,tire);
    }
    return parts;
  }

  let sharedRideHaloGeom = null;
  const sharedRideHaloMats = new Map();
  const ridePartCache = new Map();

  VoxelToon.createRideMesh = function (kind, withHalo = true) {
    VoxelToon.init();
    const key = kind === "bulldozer" && !withHalo ? "dozerMounted" : kind;
    const boxes = rideBoxes[key] || rideBoxes.skateboard;
    const group = new THREE.Group();
    let cached = ridePartCache.get(key);
    if (!cached) {
      const geom = VoxelToon.buildVoxelGeometry(boxes);
      const outBoxes = boxes.map((b) => ({
        x: b.x, y: b.y, z: b.z,
        w: b.w + 0.16, h: b.h + 0.16, d: b.d + 0.16,
        color: 0x111827,
      }));
      const outGeom = VoxelToon.buildVoxelGeometry(outBoxes);
      cached = { geom, outGeom };
      ridePartCache.set(key, cached);
    }
    const part = new THREE.Group();
    const body = new THREE.Mesh(cached.geom, VoxelToon.getToonVertexMaterial());
    body.castShadow = !IS_MOBILE;
    body.receiveShadow = !IS_MOBILE;
    part.add(body);
    part.add(new THREE.Mesh(cached.outGeom, VoxelToon.getOutlineMaterial()));
    group.add(part);

    if (withHalo) {
      if (!sharedRideHaloGeom) sharedRideHaloGeom = new THREE.RingGeometry(1.4, 2.2, 20);
      if (!sharedRideHaloMats.has(kind)) {
        const haloColors = { skateboard: 0xf97316, jetpack: 0x38bdf8, pogo: 0x4ade80, bulldozer: 0xfacc15 };
        sharedRideHaloMats.set(
          kind,
          new THREE.MeshBasicMaterial({
            color: haloColors[kind] || 0xfef08a,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.78,
            depthWrite: false,
          })
        );
      }
      const halo = new THREE.Mesh(sharedRideHaloGeom, sharedRideHaloMats.get(kind));
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.08;
      group.add(halo);
      group.userData.halo = halo;
      group.userData.part = part;
    }
    return group;
  };

  window.VoxelToon = VoxelToon;
})();
