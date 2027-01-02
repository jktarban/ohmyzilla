"use strict";

const PLAY_SECONDS = [5, 15, 30, 60, 120, 180, 240, 300, 360, 420, 600, 900, 1200, 1800];

class PokiPlatform {
  constructor(sdk, page = document, host = window) {
    this.sdk = sdk;
    this.page = page;
    this.pendingEvents = [];
    this.milestones = new Set();
    this.focused = page.hasFocus?.() ?? true;
    this.activePlayMs = 0;
    this.nextCheckpoint = 0;
    this.attackState = "no-press";
    this.moveState = "no-input";
    this.firstStop = true;
    this.sceneHistory = [];
    this.lastIntent = 0;
    this.earlyStates = [];
    this.afterClear = new Map();
    this.routeHistory = new Set();
    this.skills = Object.create(null);
    this.pauseReason = "paused";
    this.interacted = false;
    this.paused = false;
    this.ready = false;
    this.active = false;
    if (!sdk) return;
    this.milestone("entry","initial-focus",this.focused && !page.hidden ? "visible" : "background");

    host.addEventListener("focus", () => {
      this.focused = true;
      this.reportGameplay();
    });
    host.addEventListener("blur", () => {
      this.focused = false;
      this.reportGameplay();
    });
    page.addEventListener("visibilitychange", () => this.reportGameplay());
    host.addEventListener("pagehide", () => {
      this.focused = false;
      this.reportGameplay();
    });
    host.addEventListener("pageshow", () => {
      this.focused = page.hasFocus?.() ?? true;
      this.reportGameplay();
    });

    // The deferred adapter can register the capture surface before game setup.
    this.canvas = page.getElementById?.("scene-canvas");
    Promise.resolve()
      .then(() => sdk.init())
      .then(() => {
        this.initialized = true;
        this.reportLoading();
      })
      .catch(() => {
        this.sdk = null;
        this.pendingEvents.length = 0;
      });
  }

  timing(name) {
    if (!this.sdk) return;
    const ms=performance.now();
    this.milestone("startup",name,ms<500?"under-500ms":ms<1500?"500-1500ms":ms<3000?"1500-3000ms":"over-3s");
  }

  loaded(canvas) {
    if (!this.gameReady) this.timing("ready");
    this.gameReady = true;
    this.canvas = canvas;
    this.reportLoading();
  }

  reportLoading() {
    if (!this.initialized || !this.canvas || this.ready) return;
    if (!this.registered) {
      this.registered = true;
      this.timing("registration");
      this.send("playtestSetCanvas", this.canvas);
      this.milestone("entry", "registration", this.interacted ? "after-input" : "before-input");
    }
    if (!this.gameReady) return;
    this.ready = true;
    this.send("gameLoadingFinished");
    this.milestone("entry", "canvas", "ready");
    for (const event of this.pendingEvents) this.send("measure", ...event);
    this.pendingEvents.length = 0;
    this.reportGameplay();
  }

  firstInput() {
    if (!this.sdk || this.interacted) return;
    this.interacted = true;
    this.timing("input");
    this.focused = this.page.hasFocus?.() ?? this.focused;
    this.milestone("controls", "first-input", "received");
    this.reportGameplay();
  }

  setPaused(paused, reason = "paused") {
    this.pauseReason = reason;
    this.paused = paused;
    this.reportGameplay();
  }

  reportGameplay() {
    if (!this.sdk) return;
    if (this.ready && this.focused && !this.page.hidden) this.milestone("entry", "canvas", "focused");
    const active = Boolean(this.interacted && this.focused && !this.paused && !this.page.hidden);
    if (!this.ready || active === Boolean(this.active)) return;
    this.active = active;
    this.trackActivePlaytime(active);
    if (!active && this.firstStop) {
      this.firstStop = false;
      this.controlSnapshot("first-stop");
      const gap=this.activePlayMs-(this.lastSmash || 0);
      this.milestone("interruption","smash-gap",this.lastSmash===undefined?"none":gap<5000?"recent":gap<10000?"5-10s":"10s-plus");
      this.sceneSnapshot("first-stop");
      this.milestone("interruption", "first-stop", this.paused ? this.pauseReason : this.page.hidden ? "hidden" : "blur");
    }
    this.send(active ? "gameplayStart" : "gameplayStop");
  }

  trackActivePlaytime(active) {
    const now = performance.now();
    if (this.activeSince !== undefined) this.activePlayMs += now - this.activeSince;
    this.activeSince = active ? now : undefined;
    clearTimeout(this.playtimeTimer);
    while (this.activePlayMs >= PLAY_SECONDS[this.nextCheckpoint] * 1000) {
      const seconds = PLAY_SECONDS[this.nextCheckpoint++];
      const label = seconds < 60 ? seconds + "-seconds" : seconds === 60 ? "1-minute" : seconds / 60 + "-minutes";
      this.milestone("playtime", label, "reached");
      if (seconds===30) this.openingStyle=this.skills.hold==="success"?"held":this.attackState==="hit"?"tap-hit":this.attackState;
      if (seconds===30 || seconds===60 || seconds===120 || seconds===360)
        this.milestone("opening-style",label,this.openingStyle);
      if (seconds<=60) this.milestone("opening-building",label,this.flattened?"flattened":"standing");
      if (seconds === 30 || seconds === 60) {
        const health = this.hp <= 25 ? "critical" : this.hp <= 60 ? "hurt" : "healthy";
        this.earlyStates.push([label, health, this.goal || "unknown", this.attackState,
          this.reelPower ? "awarded" : "none"]);
      }
      if (seconds === 30 || seconds === 60 || seconds === 120 || seconds === 360) {
        for (const [at, health, goal, attack, power] of this.earlyStates) {
          if (seconds < 120 && at !== label) continue;
          const group = at + "-to-" + label;
          this.milestone("early-hp", group, health);
          this.milestone("early-goal", group, goal);
          this.milestone("early-contact", group, attack);
          this.milestone("early-power", group, power);
        }
      }
      if (seconds === 120 || seconds === 360) {
        for (const stage of this.routeHistory) this.milestone("navigation", stage, label);
      }
      if (seconds >= 180 && seconds <= 360) {
        this.milestone("midgame-hp", label, this.hp <= 25 ? "critical" : this.hp <= 60 ? "hurt" : "healthy");
        this.milestone("midgame-goal", label, this.goal || "unknown");
      }
      if (seconds >= 360) this.milestone("activity", label, this.activePlayMs - this.lastIntent < 15000 ? "recent" : "idle");
      if (seconds <= 120) this.controlSnapshot(label);
      if (seconds <= 120 || seconds === 360) this.sceneSnapshot(label);
      if (seconds === 120 || seconds === 360) {
        for (const [at, scene] of this.sceneHistory) {
          if (at !== label) this.reportScene(at + "-to-" + label, scene);
        }
      }
    }
    if (active && this.nextCheckpoint < PLAY_SECONDS.length) {
      this.playtimeTimer = setTimeout(
        () => this.trackActivePlaytime(this.active),
        PLAY_SECONDS[this.nextCheckpoint] * 1000 - this.activePlayMs
      );
    }
  }

  activeMs() {
    return this.activePlayMs + (this.active ? performance.now() - this.activeSince : 0);
  }

  reportScene(label, scene) {
    for (const key in scene) this.milestone("scene-" + key, label, scene[key]);
  }

  sceneSnapshot(label) {
    if (!this.readScene) return;
    const scene = this.readScene();
    const now = this.activeMs();
    scene.input = now - this.lastIntent < 3000 ? "recent" : "quiet";
    scene.smash = this.lastSmash === undefined ? "none" : now - this.lastSmash < 5000 ? "recent" : "gap";
    this.reportScene(label, scene);
    if (label === "30-seconds" || label === "1-minute") this.sceneHistory.push([label, scene]);
    // Preserve the objective and stall state before the 3–5 minute drop.
    if (label === "2-minutes") {
      const {area, goal, progress, smash} = scene;
      this.sceneHistory.push([label, {area, goal:goal || "unknown", progress:progress || "unknown", smash}]);
    }
  }

  observe(hp, goal, intent) {
    this.hp = hp;
    this.goal = goal;
    if (!this.active) return;
    const now = this.activeMs();
    if (intent) {
      if (this.idle) this.milestone("activity", "idle-15s", "returned");
      this.lastIntent = now;
      this.idle = false;
    } else if (!this.idle && now - this.lastIntent >= 15000) {
      this.idle = true;
      this.milestone("activity", "idle-15s", "entered");
    }
  }

  firstMiss(reason) {
    if (this.missed) return;
    this.missed = true;
    this.milestone("attack", "first-miss", reason);
  }

  reelAward(power) {
    this.milestone("reel", power, "awarded");
    if (this.reelPower) return;
    this.reelHitPending = true;
    this.reelPower = power;
    this.milestone("reel", "first-award", power);
  }

  routeGap(stage) {
    if (!this.active || this.routeHistory.has(stage)) return;
    this.routeHistory.add(stage);
    const ms = this.activeMs();
    this.milestone("navigation", stage, ms < 120000 ? "before-2m" : ms < 360000 ? "2-6m" : "after-6m");
  }

  cleared(stage) {
    if (!this.active || this.afterClear.has(stage)) return;
    const deadline = this.activeMs() + 30000;
    this.afterClear.set(stage, deadline);
    this.nextClearCheck = Math.min(this.nextClearCheck ?? Infinity, deadline);
    this.milestone("after-clear", stage, "started");
  }

  checkFollowup() {
    if (!this.active) return;
    if (this.afterClear.size && this.activeMs() >= this.nextClearCheck) {
      const now = this.activeMs();
      this.nextClearCheck = Infinity;
      for (const [stage, deadline] of this.afterClear) {
        if (deadline <= now) {
          this.milestone("after-clear", stage, "played-30s");
          this.afterClear.set(stage, Infinity);
        } else this.nextClearCheck = Math.min(this.nextClearCheck, deadline);
      }
    }
    if (this.autoAt !== undefined && this.activeMs() - this.autoAt >= 30000) {
      this.autoAt = undefined;
      this.milestone("survival", "auto-retry", "played-30s");
    }
    if (this.retryAt !== undefined && this.activeMs() - this.retryAt >= 30000) {
      this.retryAt = undefined;
      this.milestone("survival", "first-retry", "played-30s");
    }
  }

  runEnded() {
    this.checkFollowup();
    this.retryAt = this.autoAt = undefined;
    this.reelHitPending = false;
  }

  autoResumed() {
    this.milestone("survival", "auto-retry", "input");
    this.autoAt = this.activeMs();
  }

  retry(elapsed) {
    if (this.retried) return;
    this.retried = true;
    this.retryAt = this.activeMs();
    this.milestone("survival", "first-retry", elapsed <= 10 ? "within-10s" : "later");
  }

  titanTime(step) {
    const key = "titan-" + step;
    if (this[key]) return;
    this[key] = true;
    const seconds = this.activeMs() / 1000;
    this.milestone("titan-time", step, seconds < 60 ? "under-1m" : seconds < 120 ? "1-2m" :
      seconds < 180 ? "2-3m" : seconds < 360 ? "3-6m" : "6m-plus");
  }

  steered(move) {
    if (!this.sdk || this.steering?.[move]) return;
    this.steering ??= Object.create(null);
    this.steering[move] = true;
    this.milestone("super", move, "steered");
  }

  skill(name, success) {
    if (!this.sdk || this.skills[name] === "success") return;
    const state = success ? "success" : "started";
    if (this.skills[name] === state) return;
    this.skills[name] = state;
    this.milestone("mechanic", name, state);
  }

  controlSnapshot(label) {
    // Report the basic skills even when never used. Context-dependent skills
    // enter the snapshot only once the player has had an opportunity.
    for (const name of ["jump", "climb", "hold", "camera", "dive", "air", "roof", "wall-hit",
      "combo", "roll", "beam", "spin", "heart", "ride", "fuel", "bowled"]) {
      const state = this.skills[name];
      if (state || name === "jump" || name === "climb" || name === "hold" || name === "camera") {
        this.milestone("skill-" + name, label, state || "unseen");
      }
    }
    this.milestone("attack", label, this.attackState);
    this.milestone("movement", label, this.moveState);
    const walked = this.moveState === "moved";
    const hit = this.attackState === "hit";
    this.milestone("onboarding", label, walked ? (hit ? "both" : "move-only") : (hit ? "hit-only" : "neither"));
  }

  movePressed(source) {
    if (this.moveState !== "no-input") return;
    this.moveState = "input-only";
    this.milestone("controls", "first-move", source);
  }

  moved() {
    if (this.moveState !== "input-only") return;
    this.moveState = "moved";
    this.milestone("controls", "one-unit", "moved");
  }

  attackPressed(source) {
    if (this.attackState === "no-press") {
      this.attackState = "pressed-without-hit";
      this.milestone("controls", "first-attack", source);
    }
  }

  attackHit(target) {
    if (this.reelHitPending) {
      this.reelHitPending = false;
      this.milestone("reel", this.reelPower, "next-hit");
    }
    if (this.attackState !== "pressed-without-hit") return;
    this.attackState = "hit";
    this.milestone("combat", "first-hit", target);
  }

  measure(category, value, action) {
    if (!this.sdk) return;
    if (this.ready) this.send("measure", category, value, action);
    else if (this.pendingEvents.length < 64) this.pendingEvents.push([category, value, action]);
  }

  milestone(category, value, action) {
    if (!this.sdk) return;
    const event = [category, value, action].join("/");
    if (this.milestones.has(event)) return;
    this.milestones.add(event);
    this.measure(category, value, action);
  }

  send(method, ...args) {
    try {
      const result = this.sdk?.[method]?.(...args);
      result?.catch?.(() => {});
    } catch {
      // Never interrupt local gameplay on platform errors.
    }
  }
}

window.poki = new PokiPlatform(window.PokiSDK);
