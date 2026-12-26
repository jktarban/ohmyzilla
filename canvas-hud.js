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

  function guide(angle, caption, traffic) {
    if (caption !== lastCue) {
      lastCue = caption;
      cueWidth = traffic ? 36 : 126;
      const ctx = begin(cue, cueWidth, 29);
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(0, 0, cueWidth, 29, 11);
      else ctx.rect(0, 0, cueWidth, 29);
      ctx.fill();
      ctx.fillStyle = "#fff8cd";
      ctx.font = traffic ? "18px sans-serif" : '700 14px Fredoka, sans-serif';
      ctx.fillText(caption, cueWidth / 2, 15, cueWidth - 12);
    }
    const dx = Math.sin(angle), dy = -Math.cos(angle);
    const radius = Math.min(125, innerWidth * 0.2, innerHeight * 0.17);
    // Put longer instructions above the avatar, even on a narrow phone.
    const x = innerWidth / 2 + (traffic ? radius : Math.min(radius, innerWidth * 0.12)) * dx;
    const y = traffic ? Math.max(106, Math.min(innerHeight - 102, innerHeight * 0.49 + radius * dy))
      : Math.max(123, innerHeight * 0.28);
    cue.visible = pointer.visible = true;
    cue.position.set(x, -y, -1);
    const reach = 1 / Math.max(Math.abs(dx) / (cueWidth / 2 + 14), Math.abs(dy) / 28);
    pointer.position.set(x + reach * dx, -y - reach * dy, -1);
    pointer.rotation.z = -angle;
    const scale = 24 + Math.sin(performance.now() * 0.007) * 2;
    pointer.scale.set(scale, scale, 1);
  }

  function refresh() {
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
    animateEffects(now);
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

  return { render, guide, hideGuide, moveStick, resetStick, setMeter, popup, flash };
};
