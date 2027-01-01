"use strict";

const MUSIC_LEVEL = 0.11;
const DUCKED_MUSIC_LEVEL = 0.04;

const AUDIO_FILES = {
  dozer: "assets/audio/dozer.wav",
  "reel-roll": "assets/audio/reel-roll.wav",
  "reel-lock": "assets/audio/reel-lock.wav",
  "reel-win": "assets/audio/reel-win.wav",
  bgm: "assets/audio/bgm.mp3",
  footstep: "assets/audio/footstep.wav",
  climb: "assets/audio/climb.wav",
  jump: "assets/audio/jump.wav",
  punch: "assets/audio/punch.wav",
  impact: "assets/audio/impact.wav",
  "layer-smash": "assets/audio/layer-smash.wav",
  "roof-stomp": "assets/audio/roof-stomp.wav",
  "stack-land": "assets/audio/stack-land.wav",
  "car-smash": "assets/audio/car-smash.wav",
  "tree-snap": "assets/audio/tree-snap.wav",
  "enemy-alert": "assets/audio/enemy-alert.wav",
  "enemy-shot": "assets/audio/enemy-shot.wav",
  "zilla-hurt": "assets/audio/zilla-hurt.wav",
  "heart-pickup": "assets/audio/heart-pickup.wav",
  "ride-pickup": "assets/audio/ride-pickup.wav",
  "atomic-breath": "assets/audio/atomic-breath.wav",
  "fuel-boom": "assets/audio/fuel-boom.wav",
  "mission-clear": "assets/audio/mission-clear.wav",
  "water-splash": "assets/audio/water-splash.wav",
};

const SFX_LEVELS = {
  dozer: .34,
  "reel-roll": .31,
  "reel-lock": .35,
  "reel-win": .51,
  footstep: 0.16,
  climb: 0.14,
  jump: 0.24,
  punch: .23,
  impact: .57,
  "layer-smash": 0.24,
  "roof-stomp": 0.28,
  "stack-land": 0.16,
  "car-smash": 0.32,
  "tree-snap": 0.24,
  "enemy-alert": 0.24,
  "enemy-shot": 0.14,
  "zilla-hurt": .78,
  "heart-pickup": 0.36,
  "ride-pickup": 0.34,
  "atomic-breath": 0.32,
  "fuel-boom": 0.26,
  "mission-clear": 0.34,
  "water-splash": 0.3,
};

class KaijuAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.musicSource = null;
    this.muted = false;
    this.paused = false;
    this.buffers = new Map();
    this.activeVoices = new Map();
    this.duckTimer = null;
    this.musicDuckUntil = 0;

    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {});
      else if (!this.muted && !this.paused) this.ctx.resume().catch(() => {});
    });
  }

  unlock() {
    if (document.hidden) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.68;

      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.ratio.value = 5;

      // Subtle warm lowpass so BGM sits smoothly underneath punchy SFX
      const bgmTone = this.ctx.createBiquadFilter();
      bgmTone.type = "lowpass";
      bgmTone.frequency.value = 5200;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = MUSIC_LEVEL;
      this.musicGain.connect(bgmTone).connect(this.master);
      this.master.connect(limiter).connect(this.ctx.destination);

      this.preloadAll();
    }
    if (this.ctx.state === "suspended" && !this.muted && !this.paused) {
      this.ctx.resume().catch(() => {});
    }
  }

  preloadAll() {
    for (const [name, url] of Object.entries(AUDIO_FILES)) {
      fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then((data) => this.ctx.decodeAudioData(data))
        .then((buffer) => {
          this.buffers.set(name, buffer);
          if (name === "bgm") this.startMusic();
        })
        .catch((err) => {
          console.warn(`Could not load OhMyZilla audio "${name}":`, err);
        });
    }
  }

  startMusic() {
    if (!this.ctx || this.musicSource || !this.buffers.has("bgm")) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get("bgm");
    src.loop = true;
    src.connect(this.musicGain);
    src.start();
    this.musicSource = src;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.68, this.ctx.currentTime, 0.02);
    }
    if (!this.muted && !this.paused && this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (!this.ctx) return;
    if (this.paused) {
      this.ctx.suspend().catch(() => {});
    } else if (!this.muted && !document.hidden && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  duckMusic(durationSec) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.musicDuckUntil = Math.max(this.musicDuckUntil, now + durationSec);
    this.musicGain.gain.setTargetAtTime(DUCKED_MUSIC_LEVEL, now, 0.025);
    clearTimeout(this.duckTimer);
    this.duckTimer = setTimeout(() => {
      if (!this.ctx || !this.musicGain) return;
      this.musicDuckUntil = 0;
      this.musicGain.gain.setTargetAtTime(MUSIC_LEVEL, this.ctx.currentTime, 0.32);
    }, Math.max(50, (this.musicDuckUntil - now) * 1000));
  }

  playBuffer(name, { pitch = 1, gainScale = 1, maxVoices = 3, duckSec = 0 } = {}) {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return;
    const buffer = this.buffers.get(name);
    if (!buffer) return;

    let voices = this.activeVoices.get(name);
    if (!voices) {
      voices = new Set();
      this.activeVoices.set(name, voices);
    }
    if (voices.size >= maxVoices) {
      const oldest = voices.values().next().value;
      voices.delete(oldest);
      try {
        oldest.stop();
      } catch {
        // Ignore already-stopped source
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = pitch;

    const gain = this.ctx.createGain();
    gain.gain.value = (SFX_LEVELS[name] ?? 0.6) * gainScale;

    src.connect(gain).connect(this.master);
    voices.add(src);
    src.onended = () => {
      voices.delete(src);
      src.disconnect();
      gain.disconnect();
    };
    src.start();

    if (duckSec > 0) this.duckMusic(duckSec);
  }

  playStep(heavy = false) {
    const jitter = 0.92 + Math.random() * 0.16;
    this.playBuffer("footstep", {
      pitch: heavy ? 0.78 * jitter : jitter,
      gainScale: heavy ? 1.45 : 0.75,
      maxVoices: 2,
    });
  }

  playClimbTap() {
    this.playBuffer("climb", {
      pitch: 0.92 + Math.random() * 0.22,
      gainScale: 0.9,
      maxVoices: 2,
    });
  }

  playJump() {
    this.playBuffer("jump", {
      pitch: 0.95 + Math.random() * 0.12,
      gainScale: 1.0,
      maxVoices: 2,
    });
  }

  playHit() {
    const now = performance.now();
    if (now - (this.lastContact ?? -Infinity) < 125) return;
    this.lastContact = now;
    this.playBuffer("impact", { pitch: .91 + Math.random()*.12, maxVoices: 2, duckSec: .15 });
  }

  playPunchSwing() {
    this.playBuffer("punch", {
      pitch: 0.94 + Math.random() * 0.14,
      gainScale: 1.0,
      maxVoices: 3,
    });
  }

  playRoofStomp() {
    // A jab or chain reaction just before touchdown must not swallow the impact.
    const now = performance.now();
    if (now - this._lastRoofAt < 90) return;
    this._lastRoofAt = now;
    this.playBuffer("roof-stomp", {
      pitch: .94 + Math.random() * .04, gainScale: 1.8, maxVoices: 2, duckSec: .5,
    });
  }

  playLayerSmash(combo = 1, isStomp = false) {
    const now = performance.now();
    if (this._lastSmashAt && now - this._lastSmashAt < 110) return;
    this._lastSmashAt = now;
    const comboBoost = 1 + Math.min(combo - 1, 8) * 0.025;
    const jitter = 0.96 + Math.random() * 0.08;
    this.playBuffer(isStomp ? "roof-stomp" : "layer-smash", {
      pitch: comboBoost * jitter,
      gainScale: isStomp ? 1.0 : 0.92,
      maxVoices: 2,
      duckSec: isStomp ? 0.4 : 0.25,
    });
  }

  playStackLand() {
    const now = performance.now();
    if (this._lastStackLandAt && now - this._lastStackLandAt < 220) return;
    this._lastStackLandAt = now;
    this.playBuffer("stack-land", {
      pitch: 0.92 + Math.random() * 0.14,
      gainScale: 0.85,
      maxVoices: 1,
      duckSec: 0.12,
    });
  }

  playBuildingFlatten() {
    this.playBuffer("building-flatten", {
      pitch: 0.96 + Math.random() * 0.08,
      gainScale: 1.05,
      maxVoices: 2,
      duckSec: 1.0,
    });
  }

  playCarSmash() {
    this.playBuffer("car-smash", {
      pitch: 0.92 + Math.random() * 0.16,
      gainScale: 1.0,
      maxVoices: 3,
      duckSec: 0.35,
    });
  }

  playTreeSnap() {
    this.playBuffer("tree-snap", {
      pitch: 0.9 + Math.random() * 0.22,
      gainScale: 0.95,
      maxVoices: 3,
    });
  }

  playEnemyAlert() {
    this.playBuffer("enemy-alert", { pitch: 1.0, gainScale: 1.0, maxVoices: 1, duckSec: 0.4 });
  }

  playEnemyShot() {
    const now = performance.now();
    if (this._lastShotAt && now - this._lastShotAt < 180) return;
    this._lastShotAt = now;
    this.playBuffer("enemy-shot", {
      pitch: 0.9 + Math.random() * 0.18,
      gainScale: 0.85,
      maxVoices: 2,
    });
  }

  playZillaHurt() {
    this.playBuffer("zilla-hurt", {
      pitch: 0.92 + Math.random() * 0.14,
      gainScale: 1.0,
      maxVoices: 2,
      duckSec: 0.25,
    });
  }

  playReelRoll() {
    this.playBuffer("reel-roll", { maxVoices: 1, duckSec: 1.32 });
  }

  playReelLock(second) {
    this.playBuffer("reel-lock", { pitch: second ? 1.26 : 1, maxVoices: 2 });
  }

  stopReel() {
    for (const name of ["reel-roll", "reel-lock"]) {
      const voices = this.activeVoices.get(name);
      if (voices) for (const voice of voices) voice.stop();
    }
  }

  playReelWin() {
    this.stopReel();
    this.playBuffer("reel-win", { maxVoices: 1, duckSec: .85 });
  }

  playHeartPickup(golden = false) {
    this.playBuffer("heart-pickup", {
      pitch: golden ? 1.18 : 1.0,
      gainScale: 1.0,
      maxVoices: 3,
    });
  }

  playRidePickup() {
    this.playBuffer("ride-pickup", { pitch: 1.0, gainScale: 1.0, maxVoices: 2, duckSec: 0.3 });
  }

  playAtomicBreath() {
    this.playBuffer("atomic-breath", { pitch: 1.0, gainScale: 1.0, maxVoices: 1, duckSec: 1.2 });
  }

  playFuelBoom() {
    const now = performance.now();
    if (this._lastFuelAt && now - this._lastFuelAt < 140) return;
    this._lastFuelAt = now;
    this.playBuffer("fuel-boom", {
      pitch: 0.92 + Math.random() * 0.16,
      gainScale: 1.0,
      maxVoices: 2,
      duckSec: 0.4,
    });
  }

  playMissionClear() {
    this.playBuffer("mission-clear", { pitch: 1.0, gainScale: 1.0, maxVoices: 1, duckSec: 0.5 });
  }

  playWaterSplash(big = false) {
    const now = performance.now();
    const cd = big ? 120 : 220;
    if (this._lastSplashAt && now - this._lastSplashAt < cd) return;
    this._lastSplashAt = now;
    this.playBuffer("water-splash", {
      pitch: (big ? 0.82 : 1.08) + Math.random() * 0.18,
      gainScale: big ? 1.1 : 0.65,
      maxVoices: 2,
    });
  }
}

window.KaijuAudio = KaijuAudio;
