"use strict";

// Shared end-of-run and pause artwork. Each piece is a cached texture in the
// recording pass. Idle motion only changes transforms and visibility.
window.createRunCard = function (sprite, begin, density) {
  const ink = "#10192d";
  const cream = "#fff9e5";

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const rays = sprite(31);
  const board = sprite(32);
  const zilla = sprite(33);
  const blink = sprite(33);
  const heading = sprite(34);
  const stats = Array.from({ length: 4 }, () => sprite(35));
  const actions = [sprite(36), sprite(36)];
  const stars = Array.from({ length: 3 }, () => sprite(37));
  const glints = Array.from({ length: 8 }, () => sprite(38));
  const layers = [rays, board, zilla, blink, heading, ...stats, ...actions, ...stars, ...glints];
  let root, start, paused, unit, centerX, top, pressed, hovered;

  function path(ctx, d, color, stroke = 0) {
    const p = new Path2D(d);
    if (stroke) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = stroke;
      ctx.stroke(p);
    }
    ctx.fillStyle = color;
    ctx.fill(p);
  }

  function rect(ctx, x, y, w, h, r, color, border = 0) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = border;
      ctx.stroke();
    }
  }

  function gradient(ctx, y, h, light, dark) {
    const fill = ctx.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, light);
    fill.addColorStop(1, dark);
    return fill;
  }

  function text(ctx, value, x, y, size, width, color, stroke = 0) {
    ctx.font = size + 'px "Lilita One", "Fredoka", sans-serif';
    if (stroke) {
      ctx.lineWidth = stroke;
      ctx.strokeStyle = ink;
      ctx.strokeText(value, x, y + 2, width);
      ctx.strokeText(value, x, y, width);
    }
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, width);
  }

  function drawBoard() {
    const ctx = begin(board, 440, 324);
    rect(ctx, 6, 15, 428, 304, 32, ink);
    rect(ctx, 6, 6, 428, 306, 32, "#ffc45e", 7);
    rect(ctx, 10, 9, 420, 294, 27, cream);
    // Printed halftone along the edges of the plaque.
    ctx.fillStyle = "#ffe6ac";
    for (let y = 30; y < 286; y += 8) {
      for (let x = 20; x <= 420; x += 8) {
        if (y > 47 && x > 32 && x < 405) continue;
        ctx.beginPath();
        ctx.arc(x + (y % 16 ? 2 : 0), y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const burst = begin(rays, 400, 400);
    const fade = burst.createRadialGradient(200, 200, 70, 200, 200, 198);
    fade.addColorStop(0, "#9fefff");
    fade.addColorStop(1, "rgba(159,239,255,0)");
    burst.translate(200, 200);
    burst.fillStyle = fade;
    for (let i = 0; i < 24; i++) {
      burst.rotate(Math.PI / 12);
      burst.beginPath();
      burst.moveTo(0, 0);
      burst.lineTo(-10, -200);
      burst.lineTo(i % 2 ? 18 : 8, -200);
      burst.fill();
    }
  }

  // A small, blocky Zilla peeking over the lettering. The KO pose has a
  // dangling tongue, while the paused pose blinks and watches the player.
  function drawZilla(mesh, eyesClosed) {
    const ctx = begin(mesh, 206, 150);
    ctx.save();
    ctx.translate(103, 5);
    path(ctx, "M-64 57 L-78 19 L-34 33 L-16 1 L8 1 L24 32 L67 15 L60 59Z", "#38bdf8", 9);
    path(ctx, "M-67 27 L-51 35 L-61 43Z M-12 19 L-6 6 L4 6 L9 19Z M33 35 L58 24 L52 38Z", "#a5f3fc");
    rect(ctx, -75, 26, 150, 106, 26, "#12804c", 6);
    rect(ctx, -72, 28, 144, 85, 23, "#36d873");
    rect(ctx, -60, 30, 114, 8, 4, "#86ef86");
    rect(ctx, -64, 40, 9, 7, 3, "#bbf7a4");
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.scale(sign, 1);
      rect(ctx, 31, 46, 33, 35, 12, "white", 4);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (!paused) {
        ctx.moveTo(40, 55); ctx.lineTo(55, 70);
        ctx.moveTo(55, 55); ctx.lineTo(40, 70);
      } else if (eyesClosed) {
        ctx.moveTo(40, 65); ctx.lineTo(55, 65);
      } else {
        rect(ctx, 37, 54, 15, 21, 7, ink);
        rect(ctx, 39, 56, 6, 6, 3, "white");
      }
      ctx.stroke();
      ctx.rotate(paused ? -0.23 : 0.22);
      rect(ctx, 26 + (paused ? -16 : 10), paused ? 51 : 25, 36, 9, 4, "#15803d", 3);
      ctx.restore();
    }
    rect(ctx, -60, 77, 120, 51, 18, "#173040", 5);
    rect(ctx, -50, 96, 100, 31, 13, "#ff6b74");
    if (!paused) {
      rect(ctx, 8, 95, 29, 35, 13, "#ff778a", 4);
      rect(ctx, 22, 98, 3, 12, 1, "#c43760");
    }
    path(ctx, "M-46 82 L-32 82 L-40 98Z M46 82 L32 82 L40 98Z", "#fff9d3", 4);
    rect(ctx, -47, 65, 94, 24, 10, "#34d675", 4);
    rect(ctx, -37, 68, 72, 4, 2, "#9cf690");
    for (const x of [-22, 13]) rect(ctx, x, 74, 10, 7, 3, "#0a5a43");
    ctx.restore();
  }

  function drawTitle(title) {
    const ctx = begin(heading, 460, 112);
    ctx.save();
    ctx.translate(230, 55);
    ctx.transform(1, -0.035, -0.06, 1, 0, 0);
    const fill = gradient(ctx, -25, 52, paused ? "#fff998" : "#ff9650", paused ? "#ffb400" : "#ff304d");
    ctx.font = '76px "Lilita One", "Fredoka", sans-serif';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 21;
    ctx.strokeText(title, 0, 6, 404);
    ctx.strokeText(title, 0, 0, 404);
    ctx.strokeStyle = "#fffbea";
    ctx.lineWidth = 12;
    ctx.strokeText(title, 0, 0, 404);
    text(ctx, title, 0, 0, 76, 404, fill, 6);
    ctx.restore();
  }

  const tiles = [
    ["#ffe980", "#ffc332", "M0 -20 L6 -7 L21 -5 L10 5 L13 20 L0 13 L-13 20 L-10 5 L-21 -5 L-6 -7Z", "#ffb000"],
    ["#ffcca1", "#ff935b", "M-18 10 L-22 -13 L-10 -4 L0 -18 L10 -4 L22 -13 L18 10Z M-17 12 H17 V17 H-17Z", "#ffde32"],
    ["#adfacb", "#56dcaa", "M-19 18 V-7 H-6 V-19 H11 V0 H19 V18Z", "#55bdff"],
    ["#e3ceff", "#bc94fe", "M-4 -19 H17 L5 -3 H16 L-10 21 L-4 4 H-17Z", "#fff064"],
  ];

  function drawStat(mesh, field, i) {
    const ctx = begin(mesh, 200, 84);
    const [light, dark, icon, color] = tiles[i];
    rect(ctx, 5, 8, 190, 72, 15, ink);
    rect(ctx, 5, 4, 190, 71, 15, gradient(ctx, 4, 70, light, dark), 4);
    rect(ctx, 14, 8, 169, 4, 2, "#ffffff85");
    ctx.save();
    ctx.translate(39, 39);
    ctx.rotate(-0.12);
    path(ctx, icon, color, 4);
    if (i === 0) {
      path(ctx, "M0 -16 L2 -5 L-13 -4 L-5 -7Z", "#fff49a");
    } else if (i === 1) {
      rect(ctx, -4, -3, 8, 9, 3, "#ff5c64", 2);
    } else if (i === 2) {
      for (let y = -13; y <= 9; y += 9) {
        for (let x = -13; x <= 3; x += 8) {
          if (x > -10 || y > -6) rect(ctx, x, y, 5, 6, 1, "#e0faff");
        }
      }
    }
    ctx.restore();
    text(ctx, field.querySelector(".go-label").textContent, 124, 24, 15, 118, ink);
    text(ctx, field.querySelector("strong").textContent, 124, 51, 34, 116, ink);
  }

  function drawAction(mesh, button, count, index) {
    const width = count === 1 ? 402 : 201;
    const ctx = begin(mesh, width, 86);
    const orange = index === 1;
    rect(ctx, 6, 10, width - 12, 72, 19, ink);
    rect(ctx, 6, 4, width - 12, 70, 19, orange ? "#c2410c" : "#04854c", 5);
    rect(ctx, 9, 7, width - 18, 57, 15, gradient(ctx, 7, 57, orange ? "#ffcb63" : "#70fa91", orange ? "#ff852b" : "#22d879"));
    rect(ctx, 19, 10, width - 40, 5, 3, "#ffffff94");
    const caption = button.textContent.trim();
    if (!paused) {
      const enabled = button.getAttribute("aria-pressed") === "true";
      mesh.userData.caption = caption;
      mesh.userData.button = button;
      text(ctx, caption, width/2, 28, 24, width-35, "white", 4);
      if (index === 0) text(ctx, button.dataset.tip, width/2, 52, 16, width-31, ink);
      else {
        rect(ctx, 72, 43, 57, 18, 9, enabled ? "#00885c" : "#48536b", 3);
        rect(ctx, enabled ? 112 : 75, 45, 14, 14, 7, cream);
      }
      return;
    }
    const size = 25;
    ctx.font = size + 'px "Lilita One", "Fredoka", sans-serif';
    const limit = width - 66;
    const origin = (width - Math.min(limit, ctx.measureText(caption).width) - 36) / 2;
    ctx.save();
    ctx.translate(origin + 13, 38);
    if (paused && !orange) {
      path(ctx, "M-9 -13 L13 0 L-9 13Z", "white", 5);
    } else {
      ctx.strokeStyle = ink;
      ctx.lineCap = "round";
      for (const weight of [10, 5]) {
        ctx.strokeStyle = weight === 10 ? ink : "white";
        ctx.lineWidth = weight;
        ctx.beginPath();
        ctx.arc(0, 0, 11, -0.38, 4.48);
        ctx.stroke();
      }
      path(ctx, "M-16 -10 L-1 -16 L-2 -2Z", "white", 3);
    }
    ctx.restore();
    text(ctx, caption, width / 2 + 18, 38, size, limit, "white", 5);
    mesh.userData.button = button;
  }

  function drawAccents() {
    for (const star of stars) {
      const ctx = begin(star, 48, 48);
      ctx.translate(24, 24);
      path(ctx, tiles[0][2], "#ffcc23", 4);
      path(ctx, "M0 -16 L2 -5 L-13 -4 L-5 -7Z", "#fff8aa");
    }
    for (const glint of glints) {
      const ctx = begin(glint, 36, 44);
      path(ctx, "M18 3 Q20 20 33 22 Q20 24 18 41 Q16 24 3 22 Q16 20 18 3", "#fff788", 4);
      path(ctx, "M18 12 L21 22 L18 32 L15 22Z", "white");
    }
  }

  function show(card, rect) {
    if (root !== card) {
      root = card;
      start = performance.now();
      paused = root.classList.contains("pause-card");
    }
    unit = rect.width / 460;
    centerX = rect.x + rect.width / 2;
    top = rect.y;
    drawBoard();
    drawZilla(zilla, false);
    if (paused) drawZilla(blink, true);
    drawTitle(root.querySelector("h2").textContent);
    root.querySelectorAll(".go-stat").forEach((field, i) => drawStat(stats[i], field, i));
    const buttons = root.querySelectorAll("button");
    buttons.forEach((button, i) => drawAction(actions[i], button, buttons.length, i));
    drawAccents();
  }

  function hide() {
    if (!root) return;
    root = pressed = hovered = null;
    for (const mesh of layers) mesh.visible = false;
  }

  function place(mesh, x, y, scale = 1, rotation = 0) {
    mesh.visible = scale > 0;
    mesh.position.set(centerX + x * unit, -top - y * unit, -1);
    mesh.rotation.z = rotation;
    const image = mesh.material.map.image;
    const size = scale * unit / density;
    mesh.scale.set(image.width * size, image.height * size, 1);
  }

  function pop(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return 1 + (t - 1) ** 2 * (2.65 * t - 1);
  }

  const sparklePoints = [
    [-167, 79], [169, 66], [209, 194], [-212, 334],
    [-188, 374], [187, 419], [-108, 45], [114, 22],
  ];

  function animate(now) {
    if (!root) return;
    const t = motion.matches ? 2 : Math.max(0, (now - start) / 1000);
    const breath = Math.sin(t * 3.1);
    const entrance = pop(t / 0.32);
    const wobble = Math.sin(t * 2.5);
    place(rays, 0, 222, 2.5, t * 0.065);
    rays.material.opacity = 0.44 * Math.min(1, t * 4);
    place(board, 0, 300 + (1 - entrance) * 65, 0.8 + entrance * 0.2);
    const closed = paused && t % 3.3 > 3.14;
    zilla.visible = blink.visible = false;
    place(closed ? blink : zilla, 0, 89 + breath * 4, pop(t / 0.38), 0.065 * wobble);
    place(heading, 0, 146 + 2 * wobble, pop((t - 0.09) / 0.29), 0.015 * breath);
    for (let i = 0; i < stats.length; i++) {
      const bounce = pop((t - 0.18 - i * 0.07) / 0.26);
      place(stats[i], i % 2 ? 102 : -102, i < 2 ? 234 : 316, bounce);
    }

    for (let i = 0; i < 2; i++) {
      const mesh = actions[i];
      const button = mesh.userData.button;
      if (!paused && mesh.userData.caption !== button.textContent.trim()) {
        drawAction(actions[0], actions[0].userData.button, 2, 0);
        drawAction(actions[1], actions[1].userData.button, 2, 1);
      }
      const active = pressed === button;
      const focus = hovered === button || document.activeElement === button;
      const pulse = i === 0 ? 0.018 * Math.sin(t * 3.6) : 0;
      const scale = active ? 0.95 : focus ? 1.035 : 1 + pulse;
      place(mesh, i ? 102 : -102, active ? 405 : 401, scale * pop((t - 0.3) / 0.3));
    }
    for (let i = 0; i < stars.length; i++) {
      const phase = i * Math.PI * 2 / 3 + t * 1.65;
      const x = Math.sin(phase) * 108;
      const y = 28 + Math.cos(phase) * 13;
      place(stars[i], x, y, (0.65 + Math.cos(phase) * 0.16) * entrance, t * 1.9 + i);
    }
    for (let i = 0; i < glints.length; i++) {
      const [x, y] = sparklePoints[i];
      const wave = Math.sin(t * 3.7 + i * 2.3);
      place(glints[i], x, y + wave * 4, (0.54 + wave * 0.31) * entrance, wave * 0.22);
    }
  }

  for (const button of document.querySelectorAll(".gameover-card button")) {
    button.addEventListener("pointerenter", () => { hovered = button; });
    button.addEventListener("pointerleave", () => { hovered = null; });
    button.addEventListener("pointerdown", () => { pressed = button; });
    button.addEventListener("pointercancel", () => { pressed = null; });
  }
  window.addEventListener("pointerup", () => { pressed = null; });
  // Three vertical strips scroll via texture coordinates. The fourth cell
  // duplicates the first so the strip can wrap without sampling a seam.
  const burst = sprite(23);
  const glimmer = sprite(26);
  const cabinet = sprite(24);
  const strips = [sprite(25), sprite(25), sprite(25)];
  const banner = sprite(28);
  const sparkles = Array.from({length: 8}, () => sprite(27));
  const powerColors = [
    ["#fff89d", "#ffb724", "#e86d18"],
    ["#b5ff79", "#41dc78", "#119866"],
    ["#a5fcff", "#43d8ff", "#2681ec"],
  ];
  const emblems = [
    "M-19 4 L-22 -7 L-14 -14 L-5 -13 L0 -17 L10 -15 L18 -7 L18 6 L11 12 L10 18 L-10 18 L-11 10Z",
    "M-26 10 Q-2 16 17 -16 L19 -4 L28 -6 L21 4 L24 10 L14 10 Q0 26 -26 10Z",
    "M2 -22 L-17 3 L-4 3 L-9 22 L18 -6 L5 -6 L12 -22Z",
  ];
  let powerRoot, px, py, scale, painted = -1;

  function showPowers(element, bounds) {
    powerRoot = element;
    px = bounds.x + bounds.width / 2;
    py = bounds.y + bounds.height / 2;
    scale = bounds.width / 300;
    painted = -1;
    const gold = begin(burst, 440, 180);
    gold.translate(220,90);
    for (let i=0; i<24; i++) {
      const angle = i*Math.PI/12;
      const radius = i%2 ? .85 : 1;
      gold.beginPath();
      gold.moveTo(0,0);
      gold.lineTo(210*radius*Math.cos(angle),87*radius*Math.sin(angle));
      gold.lineTo(169*Math.cos(angle+.16),69*Math.sin(angle+.16));
      gold.fillStyle = i%2 ? "#fffaa3" : "#ffb31d";
      gold.fill();
    }
    const shine = begin(glimmer,48,54);
    path(shine,"M0 54 L21 0 H36 L15 54Z M19 54 L40 0 H47 L26 54Z","#fffde7");
    const frame = begin(cabinet, 300, 92);
    rect(frame, 5, 7, 290, 80, 20, "#9b3867", 6);
    rect(frame, 6, 4, 288, 76, 19, gradient(frame, 4, 76, "#fff69a", "#ff8c19"), 5);
    rect(frame, 22, 10, 256, 64, 12, ink);
    for (let j=0; j<4; j++) for (const x of [14,286]) {
      rect(frame,x-4,15+j*15,8,8,4,cream);
    }
    for (const mesh of strips) {
      const ctx = begin(mesh, 80, 224);
      for (let j=0; j<4; j++) {
        const i = j%3;
        const colors = powerColors[i];
        ctx.save();
        ctx.translate(40, j*56+28);
        rect(ctx,-40,-28,80,56,6,gradient(ctx,-28,56,colors[0],colors[1]));
        path(ctx,"M-37 2 L-20 -5 L-27 -21 L-3 -13 L17 -24 L16 -11 L36 -9 L27 3 L36 17 L14 13 L0 25 L-8 12 L-32 20 L-22 6Z",cream);
        path(ctx,emblems[i],["#ff5647","#159d5c","#ffb900"][i],5);
        if (!i) path(ctx,"M-13 -12 L-11 -3 M-4 -13 L-2 -4 M5 -12 L7 -4 M-11 10 L11 10",ink,2.5);
        if (i===1) path(ctx,"M-11 8 L-8 0 L-3 6 L2 -6 L7 1 L12 -13 L15 -6","#40e7ff",3);
        ctx.restore();
      }
      mesh.material.map.repeat.y = .25;
    }
    for (const mesh of sparkles) {
      const ctx = begin(mesh,36,36);
      path(ctx,"M18 2 L22 14 L34 18 L22 22 L18 34 L14 22 L2 18 L14 14Z","#fff483",3);
    }
  }

  function hidePowers() {
    powerRoot = null;
    glimmer.visible = burst.visible = cabinet.visible = banner.visible = false;
    for (const mesh of strips) mesh.visible = false;
    for (const mesh of sparkles) mesh.visible = false;
  }

  function animatePowers() {
    if (!powerRoot) return;
    const {time, winner, stops, level} = powerRoot.reel;
    const win = time - stops[2];
    const reduce = motion.matches;
    const exit = reduce ? 1 : Math.min(1, Math.max(0,(2.95-time)/.17));
    const zoom = scale * exit * (reduce ? 1 : pop(time/.19) * (win<0 ? 1 : 1+.32*Math.exp(-7*win)*Math.sin(21*win)));
    const y = py + 15*scale;
    burst.visible = win >= 0 && win < .72 && !reduce;
    if (burst.visible) {
      const flare = scale * (.68+.49*pop(win/.17));
      burst.scale.set(440*flare,180*flare,1);
      burst.material.opacity = 1-win/.72;
      burst.position.set(px,-y,-1);
    }
    // Sweep a highlight across the winning line after the impact.
    glimmer.visible = !reduce && win>.15 && win<.57;
    if (glimmer.visible) {
      const t = (win-.15)/.42;
      glimmer.position.set(px+(t-.5)*211*zoom,-y+4*zoom,-1);
      glimmer.scale.set(48*zoom,54*zoom,1);
      glimmer.material.opacity = .77*Math.sin(Math.PI*t);
    }
    cabinet.position.set(px,-y,-1);
    cabinet.scale.set(300*zoom,92*zoom,1);
    for (let i=0; i<3; i++) {
      const mesh = strips[i];
      const t = Math.min(1,time/stops[i]);
      const cell = reduce ? (t<1 ? i : winner) : winner+(6+3*i)*(1-t)**1.6;
      mesh.material.map.offset.y = (3-cell%3)/4;
      const bounce = reduce || t<1 ? 0 : Math.sin(32*(time-stops[i]))*Math.exp(-13*(time-stops[i]));
      mesh.position.set(px+(i-1)*84*zoom,-y+(4-4*bounce)*zoom,-1);
      mesh.scale.set((80+9*bounce)*zoom,(56-14*bounce)*zoom,1);
      mesh.material.opacity = t<1 && !reduce ? .83 : 1;
    }
    const state = win<0 ? -1 : winner;
    if (painted !== state || !banner.visible) {
      painted = state;
      const ctx = begin(banner,360,76);
      const label = powerRoot.children[winner+1];
      if (win<0) text(ctx,powerRoot.firstElementChild.textContent,180,53,34,306,cream,7);
      else {
        text(ctx,label.textContent+" ×"+level,180,22,37,340,"#ffe44d",8);
        rect(ctx,56,42,248,32,15,ink);
        text(ctx,label.dataset.effect,180,58,25,232,cream);
      }
    }
    banner.position.set(px,-y+83*zoom,-1);
    banner.scale.set(360*zoom,76*zoom,1);
    for (let i=0; i<sparkles.length; i++) {
      const mesh = sparkles[i];
      // Chase the rim during the spin, then scatter the lights outwards.
      if (win<0 && !reduce) {
        const side = i<4 ? -1 : 1;
        const row = i<4 ? i : 7-i;
        const glint = Math.max(0,Math.cos(time*15-i*Math.PI/4));
        mesh.visible = glint>.1;
        mesh.position.set(px+side*136*zoom,-y+(27-row*15)*zoom,-1);
        mesh.scale.set(22*glint*zoom,22*glint*zoom,1);
        mesh.rotation.z = time*4;
        continue;
      }
      mesh.visible = !reduce && win>=0 && win<.83;
      if (!mesh.visible) continue;
      const angle = i*Math.PI/4+.26;
      const size = 46*scale*(1-win/.83);
      mesh.position.set(px+Math.cos(angle)*(148+83*win)*scale,-y+Math.sin(angle)*(48+77*win)*scale,-1);
      mesh.scale.set(size,size,1);
      mesh.rotation.z = angle+win*4;
    }
  }

  return { show, animate, hide, showPowers, hidePowers, animatePowers };
};
