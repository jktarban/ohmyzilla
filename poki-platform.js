"use strict";

const SEVEN_MINUTES_MS = 7 * 60 * 1000;

class PokiPlatform {
  constructor(sdk, page = document, host = window) {
    this.sdk = sdk;
    this.page = page;
    this.pendingEvents = [];
    this.milestones = new Set();
    this.focused = true;
    this.activePlayMs = 0;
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
    this.send(active ? "gameplayStart" : "gameplayStop");
    this.trackActivePlaytime(active);
  }

  trackActivePlaytime(active) {
    const now = performance.now();
    if (this.activeSince !== undefined) this.activePlayMs += now - this.activeSince;
    this.activeSince = active ? now : undefined;
    clearTimeout(this.playtimeTimer);
    if (this.activePlayMs >= SEVEN_MINUTES_MS) {
      this.milestone("playtime", "7-minutes", "reached");
    } else if (active) {
      this.playtimeTimer = setTimeout(
        () => this.trackActivePlaytime(this.active),
        SEVEN_MINUTES_MS - this.activePlayMs
      );
    }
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
