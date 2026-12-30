"use strict";

// Shared end-of-run and pause artwork. Each piece is a cached texture in the
// recording pass. Idle motion only changes transforms and visibility.
window.createRunCard = function (sprite, begin, density) {
  const ink = "#10192d";
  const cream = "#fff9e5";
  const touch = matchMedia("(hover: none) and (pointer: coarse), (max-width: 720px), (orientation: portrait)");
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
  // The power picker uses the same ink, font, and spring as the run card.
  // Its three independent sprites share their positions with live HTML buttons.
  const powerTitle = sprite(24);
  const choices = [sprite(25), sprite(25), sprite(25)];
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
  let powerStart = 0, powerX, powerY, powerUnit, powerRoot, compact;
  const powerButtons = document.querySelectorAll("#evolution button");
  const offsets = [0, 0, 0];
  let hot = null, down = null;
  for (const button of powerButtons) {
    button.addEventListener("pointerenter", () => { hot = button; });
    button.addEventListener("pointerleave", () => { hot = null; });
    button.addEventListener("pointerdown", () => { down = button; });
    button.addEventListener("lostpointercapture", () => { down = null; });
    button.addEventListener("pointerup", () => { down = null; });
  }

  function drawPowerChoice(mesh, button, i) {
    const ctx = begin(mesh, 158, compact ? 65 : 110);
    const [light, main, dark] = powerColors[i];
    const effect = button.dataset.effect;
    const name = (touch.matches ? "" : (i + 1) + "  ") + button.textContent;
    if (compact) {
      rect(ctx, 5, 8, 148, 54, 12, ink, 4);
      rect(ctx, 5, 4, 148, 54, 12, gradient(ctx, 4, 54, light, main), 4);
      text(ctx, name, 79, 19, 21, 134, ink);
      rect(ctx, 19, 32, 120, 21, 9, ink);
      text(ctx, effect, 79, 42, 17, 108, cream);
      return;
    }
    rect(ctx, 5, 15, 148, 91, 18, ink, 5);
    rect(ctx, 5, 9, 148, 91, 18, dark, 5);
    rect(ctx, 8, 10, 142, 82, 14, gradient(ctx, 10, 76, light, main));
    rect(ctx, 14, 13, 130, 6, 3, "#ffffffa8");
    ctx.save();
    ctx.translate(79, 33);
    ctx.scale(0.75, 0.67);
    ctx.rotate(-0.11);
    path(ctx, "M-48 5 L-28 -2 L-39 -17 L-14 -10 L-3 -28 L9 -11 L39 -20 L29 -3 L49 5 L22 10 L25 21 L-14 18 L-42 22 L-27 9Z", "#fffbd9", 4);
    path(ctx, emblems[i], ["#ff5845", "#159d5c", "#ffde25"][i], 5);
    if (i === 0) {
      path(ctx, "M-13 -12 L-11 -3 M-4 -13 L-2 -4 M5 -12 L7 -4 M-11 10 L11 10", ink, 2.5);
      rect(ctx, -7, 12, 14, 4, 1, "#fffbd9");
    }
    if (i === 1) path(ctx, "M-11 8 L-8 0 L-3 6 L2 -6 L7 1 L12 -13 L15 -6", "#40e7ff", 3);
    ctx.restore();
    text(ctx, name, 79, 65, 20, 134, ink);
    rect(ctx, 25, 77, 108, 20, 9, ink);
    text(ctx, effect, 79, 87, 15, 96, cream);
  }

  function showPowers(element, bounds) {
    if (powerRoot !== element) powerStart = performance.now();
    powerRoot = element;
    compact = bounds.height < bounds.width * 0.2;
    powerUnit = bounds.width / 480;
    powerX = bounds.x + bounds.width / 2;
    powerY = bounds.y;
    const ctx = begin(powerTitle, 490, 78);
    powerTitle.visible = !compact;

    ctx.translate(245, 31);
    ctx.rotate(-0.017);
    const title = element.querySelector("strong").textContent;
    text(ctx, title, 0, 3, 36, 348, cream, 13);
    text(ctx, title, 0, 0, 36, 348, gradient(ctx, -16, 34, "#fffba4", "#ffaf00"), 7);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 207, 4);
      ctx.rotate(side * 0.26);
      path(ctx, "M0 -22 L5 -6 L20 0 L5 5 L0 22 L-5 5 L-20 0 L-5 -6Z", "#fff06b", 6);
      ctx.restore();
    }
    powerButtons.forEach((button, i) => drawPowerChoice(choices[i], button, i));
  }

  function hidePowers() {
    if (!powerRoot) return;
    powerRoot = hot = down = null;
    powerTitle.visible = false;
    for (const choice of choices) choice.visible = false;
    offsets.fill(0);
  }

  function animatePowers(now) {
    if (!powerRoot) return;
    const t = motion.matches ? 2 : Math.max(0, (now - powerStart) / 1000);
    const intro = Math.min(1.02, pop(t / 0.26));
    powerTitle.position.set(powerX, -powerY - (35 - 4 * (1 - intro) + Math.sin(t * 3) * 1.0) * powerUnit, -1);
    powerTitle.scale.set(490 * powerUnit * intro, 78 * powerUnit * intro, 1);
    // A short ripple across the real choices, preserving their hit boxes.
    const interval = powerRoot.classList.contains("reminder") ? 1.7 : 3.8;
    const reminder = !motion.matches && hot === null && !down && t > 1.5;
    for (let i = 0; i < 3; i++) {
      const button = powerButtons[i];
      const goal = button.disabled ? 0 : down === button ? -3 : hot === button || document.activeElement === button ? 4 : 0;
      offsets[i] += (goal - offsets[i]) * (motion.matches ? 1 : 0.33);
      const bounce = Math.min(1.02, pop((t - i * 0.055) / 0.28));
      const mesh = choices[i];
      const beat = reminder && !button.disabled ? Math.max(0, Math.sin(Math.min(Math.PI, (t % interval - .16*i)*6))) : 0;
      const scale = powerUnit * bounce * (1 + offsets[i] * 0.002 + beat*.035);
      mesh.position.set(powerX + (i - 1) * 158 * powerUnit, -powerY - ((compact ? 33 : 118) + (1 - bounce) * 15 - offsets[i] - beat*6) * powerUnit, -1);
      mesh.scale.set(158 * scale, (compact ? 65 : 110) * scale, 1);
      mesh.rotation.z = (1 - i) * 0.045 * (1 - bounce);
    }
  }
  return { show, animate, hide, showPowers, hidePowers, animatePowers };
};

// Capture the finger that began on a card. A drag must not buy its neighbour,
// and a synthesized click must not spend a second queued upgrade.
window.bindPowerChoices = function (buttons, choose, report) {
  let pointer = null, origin = null;
  function cancel() {
    if (pointer === null) return;
    pointer = origin = null;
    report("cancelled");
  }
  function interrupted(event) {
    if (event.pointerId === pointer) cancel();
  }
  buttons.forEach((button, index) => {
    button.addEventListener("pointerdown", event => {
      if (event.button !== 0 || pointer !== null || button.disabled) return;
      button.setPointerCapture(event.pointerId);
      pointer = event.pointerId;
      origin = button;
      report("pressed");
    });
    button.addEventListener("pointerup", event => {
      if (event.pointerId !== pointer) return;
      const inside = button === origin && button.contains(document.elementFromPoint(event.clientX, event.clientY));
      pointer = origin = null;
      report(inside ? "released-on-card" : "released-outside");
      if (inside) choose(index);
    });
    button.addEventListener("lostpointercapture", interrupted);
    button.addEventListener("pointercancel", interrupted);
    button.addEventListener("click", event => {
      if (event.detail === 0 && !button.disabled) choose(index);
    });
  });
  return cancel;
};
