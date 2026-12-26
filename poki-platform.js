"use strict";

const PLAY_SECONDS = [5, 15, 30, 60, 120, 180, 300, 360, 420, 600];

class PokiPlatform {
  constructor(sdk, page = document, host = window) {
    this.sdk = sdk;
    this.page = page;
    this.pendingEvents = [];
    this.milestones = new Set();
    this.focused = true;
    this.activePlayMs = 0;
    this.nextCheckpoint = 0;
    this.attackState = "no-press";
    this.moveState = "no-input";
    this.firstStop = true;
    this.interacted = false;
    this.paused = false;
    this.ready = false;
    this.active = false;
    if (!sdk) return;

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
      this.focused = true;
      this.reportGameplay();
    });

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

  loaded(canvas) {
    this.canvas = canvas;
    this.reportLoading();
  }

  reportLoading() {
    if (!this.initialized || !this.canvas || this.ready) return;
    this.ready = true;
    this.send("playtestSetCanvas", this.canvas);
    this.send("gameLoadingFinished");
    for (const event of this.pendingEvents) this.send("measure", ...event);
    this.pendingEvents.length = 0;
    this.reportGameplay();
  }

  firstInput() {
    if (!this.sdk || this.interacted) return;
    this.interacted = true;
    this.milestone("controls", "first-input", "received");
    this.reportGameplay();
  }

  setPaused(paused) {
    this.paused = paused;
    this.reportGameplay();
  }

  reportGameplay() {
    if (!this.sdk) return;
    const active = Boolean(this.interacted && this.focused && !this.paused && !this.page.hidden);
    if (!this.ready || active === Boolean(this.active)) return;
    this.active = active;
    this.trackActivePlaytime(active);
    if (!active && this.firstStop) {
      this.firstStop = false;
      this.controlSnapshot("first-stop");
      this.milestone("interruption", "first-stop", this.paused ? "paused" : this.page.hidden ? "hidden" : "blur");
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
      if (seconds <= 30) this.controlSnapshot(label);
    }
    if (active && this.nextCheckpoint < PLAY_SECONDS.length) {
      this.playtimeTimer = setTimeout(
        () => this.trackActivePlaytime(this.active),
        PLAY_SECONDS[this.nextCheckpoint] * 1000 - this.activePlayMs
      );
    }
  }

  controlSnapshot(label) {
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
