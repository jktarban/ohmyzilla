"use strict";

// The platform records the WebGL drawing buffer. Keep HTML for responsive
// layout, localization, accessibility and pointer input, but paint the panels
// into that buffer. Only changed panels upload pixels, never a full-screen bitmap.
window.createCanvasHUD = function (renderer, mobile) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, innerWidth, 0, -innerHeight, 0, 2);
  const quad = new THREE.PlaneGeometry(1, 1);
  const density = Math.min(devicePixelRatio || 1, mobile ? 1 : 1.5);

  function plane(order, color = 0xffffff) {
    const material = new THREE.MeshBasicMaterial({
      color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const mesh = new THREE.Mesh(quad, material);
    mesh.position.z = -1;
    mesh.renderOrder = order;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  }

  function sprite(order) {
    const mesh = plane(order);
    const surface = document.createElement("canvas");
    const texture = new THREE.CanvasTexture(surface);
    texture.encoding = THREE.sRGBEncoding;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    mesh.material.map = texture;
    return mesh;
  }

  function begin(mesh, width, height) {
    const surface = mesh.material.map.image;
    const w = Math.max(1, Math.ceil(width * density));
    const h = Math.max(1, Math.ceil(height * density));
    // WebGL2 allocates immutable storage for a texture. A longer score or
    // translation can resize the panel, so release its previous allocation.
    if (surface.width !== w || surface.height !== h) {
      mesh.material.map.dispose();
      surface.width = w;
      surface.height = h;
    }
    const ctx = surface.getContext("2d");
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    mesh.material.map.needsUpdate = true;
    mesh.scale.set(width, height, 1);
    mesh.visible = true;
    return ctx;
  }

  function label(ctx, text, style, x, y, width) {
    ctx.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    ctx.fillStyle = style.color;
    ctx.lineWidth = parseFloat(style.webkitTextStrokeWidth) || 0.01;
    if (ctx.lineWidth > 0.01) {
      ctx.strokeStyle = style.webkitTextStrokeColor;
      ctx.strokeText(text, x, y + 2, width);
      ctx.strokeText(text, x, y, width);
    }
    ctx.fillText(text, x, y, width);
  }

  // These panels only use solid fills, rounded borders and hard drop shadows.
  function box(ctx, rect, style) {
    const { x, y, width, height } = rect;
    const border = parseFloat(style.borderTopWidth);
    const radius = Math.min(parseFloat(style.borderTopLeftRadius), width / 2, height / 2);
    const shadow = style.boxShadow.match(/ ([\d.]+)px ([\d.]+)px/);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, width, height, radius);
    else ctx.rect(x, y, width, height);
    ctx.shadowColor = style.borderTopColor;
    ctx.shadowOffsetY = shadow ? Number(shadow[2]) * density : 0;
    ctx.fillStyle = style.backgroundColor;
    ctx.fill();
    ctx.shadowColor = "transparent";
    if (border) {
      ctx.beginPath();
      const innerX = x + border / 2;
      const innerY = y + border / 2;
      if (ctx.roundRect) ctx.roundRect(innerX, innerY, width - border, height - border, Math.max(0, radius - border / 2));
      else ctx.rect(innerX, innerY, width - border, height - border);
      ctx.lineWidth = border;
      ctx.strokeStyle = style.borderTopColor;
      ctx.stroke();
    } else if (parseFloat(style.borderLeftWidth)) {
      ctx.fillStyle = style.borderLeftColor;
      ctx.fillRect(x, y, parseFloat(style.borderLeftWidth), height);
    }
  }

  const popupStyles = new Map();
  const icons = new Map();
  const meters = new Map();
  const panels = [];
  // Cache one small city frame behind each dialog so its idle loop can
  // animate without redrawing the world or advancing gameplay.
  const city = sprite(0);
  const shade = plane(30, 0x081339);
  shade.material.opacity = 0.84;
  const card = window.createRunCard(sprite, begin, density);
  const pad = 12;

  function paintNode(ctx, node) {
    const rect = node.getBoundingClientRect();
    if (node.id === "btn-jump" || node.id === "btn-punch") anchors[node.id] = rect;
    if ((!rect.width || !rect.height) && !meters.has(node)) return;
    const style = getComputedStyle(node);
    if (meters.has(node)) {
      // Animated bars are simple quads. Their shrinking timers never repaint text.
      const bar = meters.get(node);
      const track = node.parentElement.getBoundingClientRect();
      const inset = parseFloat(getComputedStyle(node.parentElement).borderTopWidth);
      bar.x = track.left + inset;
      bar.y = -track.top - track.height / 2;
      bar.width = track.width - inset * 2;
      bar.height = track.height - inset * 2;
      bar.mesh.material.color.setStyle(style.backgroundColor);
      return;
    }
    if (node instanceof SVGElement) {
      const icon = icons.get(node);
      if (icon?.naturalWidth) ctx.drawImage(icon, rect.x, rect.y, rect.width, rect.height);
      return;
    }
    box(ctx, rect, style);
    if (node.id === "joystick-ring") return;
    for (const child of node.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        paintNode(ctx, child);
      } else if (child.nodeType === Node.TEXT_NODE && child.data.trim()) {
        const range = document.createRange();
        range.selectNodeContents(child);
        const bounds = range.getBoundingClientRect();
        const width = Math.min(bounds.width, rect.width);
        label(ctx, child.data.trim(), style, bounds.x + width / 2, bounds.y + bounds.height / 2, width);
      }
    }
  }

  // Snapshot after the browser's layout pass. No synchronous layout reads in
  // the game loop, even when the score changes on every punch.
  const layout = new ResizeObserver(() => {
    for (const style of popupStyles.values()) {
      const css = getComputedStyle(style.sample);
      style.fontFamily = css.fontFamily;
      style.fontWeight = css.fontWeight;
      style.fontSize = css.fontSize;
      style.color = css.color;
      style.webkitTextStrokeWidth = css.webkitTextStrokeWidth;
      style.webkitTextStrokeColor = css.webkitTextStrokeColor;
    }
    // A frame can run between a resize event and this layout callback.
    // Invalidate the cached frame together with the viewport it belongs to.
    if (camera.right !== innerWidth || camera.bottom !== -innerHeight) city.visible = false;
    camera.right = innerWidth;
    camera.bottom = -innerHeight;
    camera.updateProjectionMatrix();
    shade.position.set(innerWidth / 2, -innerHeight / 2, -1);
    shade.scale.set(innerWidth, innerHeight, 1);
    shade.visible = false;
    for (const edge of edges) {
      edge.position.copy(shade.position);
      edge.scale.copy(shade.scale);
    }
    for (const panel of panels) {
      const { root, mesh, bars } = panel;
      const rect = root.getBoundingClientRect();
      mesh.visible = rect.width > 0 && rect.height > 0;
      for (const bar of bars) bar.mesh.visible = mesh.visible;
      if (!mesh.visible) {
        if (root.id === "evolution") card.hidePowers();
        panel.repaint = true;
        continue;
      }
      if (root.id === "evolution") {
        mesh.visible = false;
        anchors.power = rect;
        if (panel.repaint) card.showPowers(root, rect);
        panel.repaint = false;
        continue;
      }
      if (panel.dialog) {
        shade.visible = true;
        mesh.visible = false;
        if (panel.repaint) card.show(root, rect);
        panel.repaint = false;
        continue;
      }
      if (panel.width !== rect.width + pad * 2 || panel.height !== rect.height + pad * 2) panel.repaint = true;
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      if (mesh.position.x !== x || mesh.position.y !== -y) panel.repaint = true;
      mesh.position.set(x, -y, -1);
      if (!panel.repaint) continue;
      panel.repaint = false;
      panel.width = rect.width + pad * 2;
      panel.height = rect.height + pad * 2;
      const ctx = begin(mesh, panel.width, panel.height);
      ctx.save();
      ctx.translate(pad - rect.x, pad - rect.y);
      paintNode(ctx, root);
      ctx.restore();
    }
    if (!shade.visible) {
      city.visible = false;
      card.hide();
    }
  });

  function invalidate(panel) {
    panel.repaint = true;
    // Request a post-layout callback even for equal-width counter changes.
    layout.unobserve(panel.root);
    layout.observe(panel.root);
  }

  function addPanel(root, order) {
    const panel = {
      root, mesh: sprite(order), bars: [], repaint: true, popUntil: 0,
      dialog: root.matches(".gameover-card"),
    };
    panels.push(panel);
    if (panel.dialog || root.id === "joystick-ring" || root.id === "joystick-knob") {
      layout.observe(root);
      return panel;
    }
    for (const fill of root.querySelectorAll('[id$="-fill"]')) {
      const bar = { mesh: plane(order + 1), fraction: fill.id === "hp-fill" ? 1 : 0 };
      panel.bars.push(bar);
      meters.set(fill, bar);
    }
    for (const svg of root.querySelectorAll("svg")) {
      const icon = new Image();
      icons.set(svg, icon);
      const copy = svg.cloneNode(true);
      copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      copy.setAttribute("width", "128");
      copy.setAttribute("height", "128");
      icon.onload = () => invalidate(panel);
      icon.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(copy.outerHTML);
    }
    const changes = new MutationObserver(records => {
      if (records.some(change => change.attributeName === "class" && change.target.classList.contains("pop"))) {
        panel.popUntil = performance.now() + 160;
      }
      invalidate(panel);
    });
    changes.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    for (const button of root.querySelectorAll("button")) {
      button.addEventListener("pointerenter", () => invalidate(panel));
      button.addEventListener("pointerleave", () => invalidate(panel));
    }
    layout.observe(root);
  }

  const panelSelector = [
    ".stat-group", ".combo-pill", ".ride-pill", ".mission-pill", ".vitals-card",
    "#evolution", ".boss-bar", ".controls-hint", ".action-pad", ".gameover-card",
  ].join(", ");
  document.querySelectorAll(panelSelector).forEach(root => {
    addPanel(root, 20);
  });
  const ring = addPanel(document.getElementById("joystick-ring"), 22);
  const knob = addPanel(document.getElementById("joystick-knob"), 23);
  ring.mesh.material.opacity = 0.78;
  function moveStick(x, y, dx, dy) {
    ring.mesh.material.opacity = 1;
    ring.mesh.position.set(x, -y, -1);
    knob.mesh.position.set(x + dx, -y - dy, -1);
  }
  function resetStick() {
    ring.mesh.material.opacity = 0.78;
    invalidate(ring);
    invalidate(knob);
  }

  function setMeter(fill, value) {
    meters.get(fill).fraction = Math.max(0, Math.min(1, value));
  }

  // Cache the responsive styles once per viewport, then reuse the same pool
  // of text textures for the whole fight.
  for (const kind of ["", "big", "car", "tree", "hurt", "heal"]) {
    const sample = document.createElement("div");
    sample.className = "comic-pop " + kind;
    document.getElementById("fx-layer").appendChild(sample);
    popupStyles.set(kind, { sample });
  }
  const popups = Array.from({ length: mobile ? 6 : 12 }, () => sprite(10));
  let cursor = 0;
  function popup(x, y, text, kind, start) {
    const mesh = popups[cursor];
    cursor = (cursor + 1) % popups.length;
    const style = popupStyles.get(kind) || popupStyles.get("");
    if (!style.fontSize) return;
    const width = mobile ? 248 : 384;
    const ctx = begin(mesh, width, 56);
    label(ctx, text, style, width / 2, 28, width - 12);
    mesh.rotation.z = (Math.random() - 0.5) * Math.PI / 10;
    mesh.userData.x = x;
    mesh.userData.y = y;
    mesh.userData.start = start;
    mesh.userData.width = width;
    mesh.userData.height = parseFloat(style.fontSize);
  }

  // One atlas and one instanced draw. Animate the ink, fill, lettering and
  // flying pieces separately, even while the world is frozen on contact.
  const sheet = document.createElement("canvas");
  const cell = 256;
  sheet.width = sheet.height = cell * 4;
  const ink = sheet.getContext("2d");
  const black = "#171226";
  function tile(id) {
    ink.setTransform(1, 0, 0, 1, (id % 4) * cell + 128, Math.floor(id / 4) * cell + 128);
    ink.lineJoin = "round";
    ink.strokeStyle = black;
    ink.lineWidth = 6;
    ink.beginPath();
  }
  function paint(color) {
    ink.fillStyle = color;
    ink.fill();
    ink.stroke();
  }
  function dots(radius, color) {
    ink.save();
    ink.clip();
    ink.fillStyle = color;
    for (let x = -110; x <= 110; x += 9) {
      for (let y = -110; y <= 110; y += 9) {
        const r = Math.min(4, (Math.hypot(x,y) - radius) * .11);
        if (r <= 0) continue;
        ink.beginPath();
        ink.arc(x,y,r,0,Math.PI*2);
        ink.fill();
      }
    }
    ink.restore();
  }
  function jagged(id, count, fill, shade) {
    tile(id);
    for (let j = 0; j < count * 2; j++) {
      const a = Math.PI * j / count;
      const r = j % 2 ? 57 + 6*Math.sin(j*7) : 103 + 16*Math.cos(j*5);
      ink.lineTo(r*Math.cos(a), r*Math.sin(a));
    }
    ink.closePath();
    paint(fill);
    dots(40, shade);
  }
  function drawImpactArt() {
    ink.resetTransform();
    ink.clearRect(0,0,sheet.width,sheet.height);
    jagged(0, 13, "#ff2822", "#90101a");
    jagged(1, 10, "#ffdf18", "#ff8604");
    jagged(2, 12, "#fffef0", "#efaa42");
    tile(3);
    for (let i = 0; i < 8; i++) {
      const a = i*Math.PI/4;
      const r = i%2 ? 34 : 110;
      ink.lineTo(r*Math.cos(a), r*Math.sin(a));
    }
    ink.closePath();
    paint("#fffdee");
    tile(4);
    for (let j = 0; j < 10; j++) {
      const a = Math.PI*j/5;
      const r = j%2 ? 46 : 107;
      ink.lineTo(r*Math.cos(a),r*Math.sin(a));
    }
    ink.closePath();
    ink.lineWidth = 13;
    paint("#ffdf17");
    tile(5);
    ink.moveTo(-114,0);
    ink.lineTo(105,-31);
    ink.lineTo(84,23);
    ink.closePath();
    ink.lineWidth = 11;
    paint("#ffda14");
    tile(6);
    ink.arc(0,0,87,0,Math.PI*2);
    ink.lineWidth = 15;
    paint("#ff3028");
    dots(12, "#991228");
    tile(7);
    ink.arc(0,0,100,0,Math.PI*2);
    ink.lineWidth = 9;
    paint("#fff4d6");
    const words = ["POW!", "BAM!", "WHAM!", "BOOM!"];
    for (let i = 0; i < words.length; i++) {
      tile(8+i);
      const word = window.tr ? window.tr(words[i]) : words[i];
      ink.font = '400 102px "Lilita One", Fredoka, sans-serif';
      ink.textAlign = "center";
      ink.textBaseline = "middle";
      ink.transform(1,0,-.2,1,0,0);
      ink.lineWidth = 19;
      ink.strokeText(word,0,12,214);
      ink.lineWidth = 14;
      ink.strokeText(word,0,2,214);
      ink.fillStyle = i%2 ? "#ff3325" : "#ffdc12";
      ink.fillText(word,0,2,214);
    }
  }
  const atlas = new THREE.CanvasTexture(sheet);
  atlas.encoding = THREE.sRGBEncoding;
  drawImpactArt();
  document.fonts.ready.then(() => {
    drawImpactArt();
    atlas.needsUpdate = true;
  });
  const hits = Array.from({ length: mobile ? 2 : 3 }, () => ({ start: -Infinity, x: 0, y: 0, size: 0, angle: 0, word: 0 }));
  const pieces = new THREE.PlaneGeometry(1,1);
  const tiles = new THREE.InstancedBufferAttribute(new Float32Array(hits.length * 20), 1);
  tiles.setUsage(THREE.DynamicDrawUsage);
  pieces.setAttribute("tileId", tiles);
  const print = new THREE.MeshBasicMaterial({
    map: atlas, transparent: true, toneMapped: false, depthTest: false, depthWrite: false
  });
  print.onBeforeCompile = shader => {
    shader.vertexShader = "attribute float tileId;\n" + shader.vertexShader.replace("#include <uv_vertex>",
      "vUv = (uv + vec2(mod(tileId, 4.0), 3.0 - floor(tileId / 4.0))) * 0.25;");
  };
  const batch = new THREE.InstancedMesh(pieces, print, tiles.count);
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  batch.frustumCulled = false;
  batch.renderOrder = 8;
  batch.visible = false;
  scene.add(batch);
  const part = new THREE.Object3D();
  let serial = 0;
  function impact(x, y, scale, now) {
    const prev = hits[(serial + hits.length - 1) % hits.length];
    // Let a finishing blow replace a small hit during a chain reaction.
    if (now - prev.start < 105 && scale <= prev.size) return;
    const hit = now - prev.start < 105 ? prev : hits[serial++ % hits.length];
    hit.start = now;
    hit.x = x;
    hit.y = y;
    hit.size = scale;
    hit.angle = -.21 + Math.random() * .27;
    hit.word = scale >= 6 ? 11 : 8 + serial % 3;
    batch.visible = true;
  }
  function clearImpacts() {
    for (const hit of hits) hit.start = -Infinity;
    batch.visible = false;
  }
  let written = 0;
  function stamp(id, x, y, w, h, angle) {
    if (w <= .5 || h <= .5) return;
    part.position.set(x,-y,-1);
    part.rotation.z = angle;
    part.scale.set(w,h,1);
    part.updateMatrix();
    tiles.setX(written,id);
    batch.setMatrixAt(written++,part.matrix);
  }
  function animateImpacts(now) {
    if (!batch.visible) return;
    written = 0;
    for (const hit of hits) {
      const t = Math.max(0, (now - hit.start) / 520);
      if (t >= 1) continue;
      const size = Math.min(innerWidth * .56, innerHeight * .36, 330) * Math.min(1.16, hit.size / 5.5);
      const x = hit.x;
      const y = hit.y - size * (.08 + t*t*.23);
      const tilt = hit.angle;
      const travel = 1 - (1-t)**3;
      // Wedges shoot out first. Stars and ink drops follow on separate arcs.
      for (let j = 0; j < 12; j++) {
        const a = j*Math.PI/6 + tilt*3;
        const speed = j%3 === 0;
        const u = speed ? Math.min(1,t*2.4) : t;
        const d = size * (.15 + (.49 + .11*Math.sin(j*3.7)) * (speed ? u : travel));
        const w = size * (speed ? .31 : j%2 ? .16 : .095) * (1-u*u);
        stamp(speed ? 5 : j%2 ? 4 : 6, x+Math.cos(a)*d, y+Math.sin(a)*d*.78 + size*u*u*.21,
          w, speed ? w*.45 : w, speed ? -a : tilt + t*(j%2 ? 5 : -6));
      }
      const open = Math.min(1,t*8);
      const snap = .3 + .7*(1-(1-open)**3) + .2*Math.sin(open*Math.PI);
      const close = Math.max(0,(t-.52)/.31);
      const w = size * snap * (1-close*close);
      const h = w * (.55 + .24*open);
      stamp(0,x,y,w,h,tilt+t*.25);
      stamp(1,x,y,w*.86,h*.85,tilt+.27-t*.48);
      stamp(2,x,y,w*.69,h*.7,tilt-.23+t*.37);
      const flash = size * Math.max(0,1-t*5);
      stamp(3,x,y,flash*1.28,flash,-tilt);
      const punch = Math.min(1,Math.max(0,(t-.055)*6));
      const bounce = punch + Math.sin(punch*Math.PI)*.38;
      const letters = size * .53 * bounce * (1-Math.max(0,(t-.61)/.27)**2);
      stamp(hit.word,x,y,letters,letters*(1.04-.36*Math.sin(punch*Math.PI)),tilt+.37*(1-punch));
    }
    batch.count = written;
    batch.visible = written > 0;
    tiles.needsUpdate = true;
    batch.instanceMatrix.needsUpdate = true;
  }

  // Stretch a small radial mask to the viewport for hurt/heal feedback.
  function vignette(color, opacity) {
    const mesh = sprite(11);
    const ctx = begin(mesh, 64, 64);
    const gradient = ctx.createRadialGradient(32, 32, 25, 32, 32, 46);
    gradient.addColorStop(0, "transparent");
    gradient.addColorStop(1, "white");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    mesh.material.color.setHex(color);
    mesh.material.opacity = opacity;
    mesh.visible = false;
    return mesh;
  }
  const edges = [vignette(0xef4444, 0.42), vignette(0x4ade80, 0.32)];
  let flashEnd = 0;
  function flash(kind, duration) {
    edges[0].visible = kind === "hit-hurt";
    edges[1].visible = kind === "hit-heal";
    flashEnd = performance.now() + duration;
  }

  function animateEffects(now) {
    if (now >= flashEnd) {
      edges[0].visible = edges[1].visible = false;
    }
    for (const mesh of popups) {
      if (!mesh.visible) continue;
      const { start, x, y, width, height } = mesh.userData;
      const t = Math.max(0, (now - start) / 720);
      if (t >= 1) {
        mesh.visible = false;
        continue;
      }
      const scale = t < 0.2 ? 0.35 + 4.35 * t : 1.22 - (t - 0.2) * 0.46;
      mesh.material.opacity = Math.min(1, t * 6, (1 - t) / 0.3);
      mesh.position.set(x, -y + t * height * 1.6, -1);
      mesh.scale.set(width * scale, 56 * scale, 1);
    }
  }

  // One reusable direction marker. Artwork only changes when the cue changes.
  const pointer = sprite(17);
  const cue = sprite(16);
  let lastCue = "", cueWidth = 0;
  const arrow = begin(pointer, 26, 26);
  arrow.lineWidth = 3;
  arrow.strokeStyle = "#111827";
  arrow.fillStyle = "#ffdf39";
  arrow.beginPath();
  arrow.moveTo(13, 2);
  arrow.lineTo(24, 23);
  arrow.lineTo(13, 19);
  arrow.lineTo(2, 23);
  arrow.closePath();
  arrow.fill();
  arrow.stroke();
  function hideGuide() {
    pointer.visible = cue.visible = false;
  }
  hideGuide();

  function guide(angle, caption, choosing, point) {
    if (caption !== lastCue) {
      lastCue = caption;
      cueWidth = caption.startsWith("🏢") ? 56 : 36;
      const ctx = begin(cue, cueWidth, 29);
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(0, 0, cueWidth, 29, 11);
      else ctx.rect(0, 0, cueWidth, 29);
      ctx.fill();
      ctx.fillStyle = "#fff8cd";
      ctx.font = "18px sans-serif";
      ctx.fillText(caption, cueWidth / 2, 15, cueWidth - 12);
    }
    const dx = Math.sin(angle), dy = -Math.cos(angle);
    const radius = Math.min(125, innerWidth * 0.2, innerHeight * 0.17);
    const limit = innerHeight * (choosing ? .47 : .68);
    const pinned = point && point.z >= -1 && point.z <= 1 && Math.abs(point.x) < .86 &&
      (1-point.y)*innerHeight/2 > innerHeight*.42 + 46 && (1-point.y)*innerHeight/2 < limit+42;
    const x = pinned ? (1+point.x)*innerWidth/2 : innerWidth/2 + radius*dx;
    const y = pinned ? (1-point.y)*innerHeight/2-43 :
      Math.min(limit, Math.max(innerHeight*.42, innerHeight*.5 + radius*dy));
    cue.visible = pointer.visible = true;
    cue.position.set(x, -y, -1);
    const reach = 1 / Math.max(Math.abs(dx) / (cueWidth / 2 + 14), Math.abs(dy) / 28);
    pointer.position.set(pinned ? x : x + reach * dx, -y - (pinned ? 28 : reach * dy), -1);
    pointer.rotation.z = pinned ? Math.PI : -angle;
    const scale = 24 + Math.sin(performance.now() * 0.007) * 2;
    pointer.scale.set(scale, scale, 1);
  }

  // Draw the instruction into the recording buffer, never over a hit target.
  const lessonText = sprite(25), keyArt = sprite(26), glove = sprite(28), ripple = sprite(27);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const anchors = { "btn-punch": null, "btn-jump": null };
  const palm = begin(glove, 64, 72);
  palm.lineJoin = palm.lineCap = "round";
  function shape(d, fill, width = 3.6) {
    const path = new Path2D(d);
    palm.lineWidth = width;
    palm.strokeStyle = "#101932";
    palm.fillStyle = fill;
    palm.fill(path);
    palm.stroke(path);
  }
  shape("M20 59 L5 40 Q1 32 9 31 Q13 30 20 37 L13 13 C11 4 22 2 25 10 L30 24 Q35 19 41 24 Q46 21 51 27 Q60 25 60 35 L58 49 L52 59Z", "#fffefa");
  shape("M21 57 L51 52 Q56 52 56 56 L57 62 Q57 66 52 66 L26 70 Q21 70 20 65Z", "#45d6ff");
  shape("M30 24 L32 32 M41 24 L42 31 M51 27 L51 33", "#ffffff", 3);
  const pulse = begin(ripple, 100, 100);
  pulse.beginPath();
  pulse.arc(50, 50, 43, 0, Math.PI*2);
  pulse.lineWidth = 10;
  pulse.strokeStyle = "#11213d";
  pulse.stroke();
  pulse.lineWidth = 5;
  pulse.strokeStyle = "#ffeb55";
  pulse.stroke();
  glove.visible = ripple.visible = false;
  let lessonName = "", lessonStart = 0, targetId = "", lessonY = 0, unit = 1;
  let lastKeys = "", lastLabel = "", isTouch = false;
  // Each cap has a raised rim and its own travel. Direction clusters mirror
  // the physical keyboard, including the gap above A and D.
  const keyRest = sprite(26), holdFill = plane(27,0x6bf795);
  let cluster = false;
  function drawKeys(mesh, name, keys, down) {
    const ctx = begin(mesh, 422, 128);
    const ink = "#101b32";
    function box(x,y,w,h,r,fill,stroke=0) {
      ctx.beginPath();
      ctx.roundRect(x,y,w,h,r);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) { ctx.strokeStyle = ink; ctx.lineWidth = stroke; ctx.stroke(); }
    }
    function cap(x,y,legend,width=52,active=true) {
      const pressed = down && active;
      const top = y + (pressed ? 6 : 0);
      const left = x-width/2;
      box(left,y+6,width,48,9,ink,4);
      box(left,y+4,width,47,9,pressed ? "#cf7620" : "#94acca",4);
      box(left,top,width,44,9,pressed ? "#ffcc35" : "#f5faff",4);
      box(left+5,top+4,width-10,4,2,pressed ? "#fff497" : "#fff");
      ctx.fillStyle = ink;
      ctx.font = '700 29px Fredoka, sans-serif';
      if ("←↑↓→".includes(legend)) {
        ctx.save();
        ctx.translate(x,top+22);
        ctx.rotate("↑→↓←".indexOf(legend)*Math.PI/2);
        ctx.fill(new Path2D("M0 -14 L14 0 H5 V13 H-5 V0 H-14 Z"));
        ctx.restore();
      } else ctx.fillText(legend,x,top+23,width-12);
    }
    function symbol(s) {
      ctx.font = "bold 31px sans-serif";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.strokeText(s,211,72);
      ctx.fillStyle = "white";
      ctx.fillText(s,211,72);
    }
    if (cluster) {
      for (const x of [102,320]) {
        const labels = x === 102 ? "WASD" : "↑←↓→";
        cap(x,5,labels[0]);
        for (let j=0;j<3;j++) cap(x+58*(j-1),65,labels[j+1],52,false);
      }
      symbol("/");
    } else if (name === "camera" || name === "power") {
      if (name === "power") {
        for (let i=0;i<3;i++) cap(153+i*58,39,String(i+1));
      } else { cap(182,39,"Q"); cap(240,39,"E"); }
    } else if (name === "jump" || name === "roof" || name === "dive" || name === "air") {
      const pair = name === "air";
      cap(pair ? 111 : 211,39,pair ? jumpKeyLabel : keys,174);
      if (pair) {
        ctx.save(); ctx.translate(16,-8); symbol("+"); ctx.restore();
        cap(283,39,"J");
      }
    } else {
      box(119,16,65,99,29,ink,4);
      box(119,12,65,96,29,"#e9f2ff",4);
      box(123,16,27,41,[25,0,0,0],down ? "#ff8b36" : "#ffe458");
      box(149,13,4,45,2,ink);
      box(120,55,63,4,2,ink);
      box(146,28,11,21,5,"#7a91ae",3);
      symbol("/");
      cap(267,39,"J");
    }
  }
  const jumpKeyLabel = window.tr("SPACE");
  function coach(name, keys, label, touch) {
    lessonName = name;
    lessonStart = performance.now();
    holdFill.visible = false;
    lessonText.visible = keyRest.visible = keyArt.visible = glove.visible = ripple.visible = false;
    if (!name) return;
    lastKeys = keys;
    lastLabel = label;
    isTouch = touch;
    targetId = "";
    if (touch) {
      if (name === "jump" || name === "roof" || name === "dive") targetId = "btn-jump";
      else if (name === "attack" || name === "retryAttack" || name === "toss" || name === "hold" || name === "fuel" || name === "cars" || name === "bowled" || name === "air") targetId = "btn-punch";
      else if (name === "power") targetId = "power";
      else if (name !== "spin") targetId = "stick";
    }
    const ctx = begin(lessonText, 600, 68);
    ctx.font = '400 44px "Lilita One", Fredoka, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#111b32";
    ctx.strokeText(label, 300, 38, 568);
    ctx.strokeText(label, 300, 33, 568);
    ctx.fillStyle = "#fffbea";
    ctx.fillText(label, 300, 33, 568);
    if (!touch && name !== "spin") {
      cluster = name === "move" || name === "climb" || name === "beam" || name === "approach" || name === "roll";
      drawKeys(keyRest, name, keys, false);
      drawKeys(keyArt, name, keys, true);
    }
    unit = Math.min(1.12, innerWidth / 620, innerHeight / (touch ? 550 : 710));
    if (touch) unit = Math.min(1, innerWidth / 610, Math.max(.45, innerHeight/680));
    lessonY = innerWidth < innerHeight ? Math.max(146, innerHeight * .235) :
      Math.max(76, innerHeight * (touch ? .28 : .235));
  }
  function animateCoach(now) {
    if (!lessonName || shade.visible) return;
    const age = Math.max(0, now-lessonStart);
    const phase = reduced.matches ? .28 : (age % 1440) / 1440;
    const intro = reduced.matches ? 1 : Math.min(1, age / 190);
    const scale = unit * (1 - .18 * (1-intro) + .09 * Math.sin(intro*Math.PI));
    const press = Math.min(1, phase*6, (1-phase)*5);
    const x = innerWidth / 2;
    const desktop = !isTouch && lessonName !== "spin";
    const keyScale = Math.min(scale, innerHeight / 790);
    const y = desktop ? Math.max(74,innerHeight*.19) : lessonY;
    lessonText.position.set(x, -y - (desktop ? (cluster ? 84 : 66) : 0)*keyScale, -1);
    lessonText.scale.set(600*scale, 68*scale, 1);
    if (desktop) {
      const holdHint=lessonName==="hold" || lessonName==="attack" || lessonName==="retryAttack";
      keyArt.visible = phase < (holdHint ? .79 : .56);
      if (holdHint && keyArt.visible) {
        const h=33*Math.min(1,phase/.45);
        holdFill.position.set(x-76*keyScale,-y+(19+h/2)*keyScale,-1);
        holdFill.scale.set(17*keyScale,h*keyScale,1);
        holdFill.visible=true;
      } else holdFill.visible=false;
      keyRest.visible = !keyArt.visible;
      const mesh = keyArt.visible ? keyArt : keyRest;
      mesh.position.set(x, -y + 8*keyScale, -1);
      mesh.scale.set(422*keyScale, 128*keyScale, 1);
    }
    if (!targetId) return;
    const drag = targetId === "stick";
    const anchor = anchors[targetId];
    if (!ring.mesh.visible || (!drag && !anchor)) { glove.visible = ripple.visible = false; return; }
    // Give each real card an equal turn. Never point at the heading.
    const card = targetId === "power" ? Math.min(2, Math.floor(age / 1050)) : 1;
    const px = drag ? ring.mesh.position.x : anchor.x + anchor.width * (card + .5) / 3;
    const py = drag ? -ring.mesh.position.y : anchor.y + anchor.height * (targetId === "power" && anchor.height > anchor.width*.2 ? .7 : .5);
    const slide = drag ? 1 - Math.cos(phase * Math.PI*2) : 0;
    const size = Math.min(1, innerWidth / 390, innerHeight / 380);
    const tap = drag ? 1 : press;
    glove.visible = ripple.visible = true;
    const handSize = size * (1.1 - tap * .2);
    glove.scale.set(64*handSize, 72*handSize, 1);
    glove.position.set(px+12*handSize + slide*11, -py-22*handSize + slide*15 + (1-tap)*18, -1);
    const radius = (drag ? 104 : 82) * size * (1 + phase*.28);
    ripple.scale.set(radius,radius,1);
    ripple.position.set(px,-py,-1);
    ripple.material.opacity = reduced.matches ? .88 : 1 - phase*.82;
  }

  function refresh() {
    if (lessonName) coach(lessonName, lastKeys, lastLabel, isTouch);
    for (const panel of panels) invalidate(panel);
  }
  window.addEventListener("resize", refresh);
  document.fonts.ready.then(refresh);

  // Keep the existing HTML hit targets and accessible labels.
  document.getElementById("game").classList.add("canvas-ui");
  renderer.info.autoReset = false;
  function render(world, view, now) {
    renderer.info.reset();
    if (!shade.visible || !city.visible) {
      renderer.render(world, view);
      if (shade.visible) {
        const w = Math.max(1, Math.ceil(innerWidth / 3));
        const h = Math.max(1, Math.ceil(innerHeight / 3));
        const ctx = begin(city, w, h);
        ctx.drawImage(renderer.domElement, 0, 0, w, h);
        city.position.copy(shade.position);
        city.scale.copy(shade.scale);
      }
    }
    animateImpacts(now);
    animateEffects(now);
    animateCoach(now);
    card.animate(now);
    card.animatePowers(now);
    for (const panel of panels) {
      const { mesh } = panel;
      if (!mesh.visible) continue;
      // Keep meter geometry aligned with its panel during the hit pulse.
      let scale = 1;
      if (panel.popUntil) {
        scale = 1 + Math.max(0, panel.popUntil - now) / 1600;
        mesh.scale.x = panel.width * scale;
        mesh.scale.y = panel.height * scale;
        if (now >= panel.popUntil) panel.popUntil = 0;
      }
      for (const bar of panel.bars) {
        bar.mesh.scale.set(bar.width * bar.fraction * scale, bar.height * scale, 1);
        bar.mesh.position.set(
          mesh.position.x + (bar.x - mesh.position.x) * scale + bar.mesh.scale.x / 2,
          mesh.position.y + (bar.y - mesh.position.y) * scale,
          -1
        );
      }
    }
    // Both passes target the same canvas, including hitstop and paused frames.
    renderer.autoClear = city.visible;
    renderer.render(scene, camera);
    renderer.autoClear = true;
  }

  return { render, impact, clearImpacts, coach, guide, hideGuide, moveStick, resetStick, setMeter, popup, flash };
};
