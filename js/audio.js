(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});
  const MUTE_STORAGE_KEY = "bm_city_rush_muted";

  class SoundManager {
    constructor() {
      this.ctx = null;
      this.muted = this.loadMuteState();
      this.pedalTimer = 0;
      this.brakeCooldown = 0;
      this.wasBoosting = false;
      this.boostHumCooldown = 0;
    }

    loadMuteState() {
      try {
        return localStorage.getItem(MUTE_STORAGE_KEY) === "1";
      } catch (_) {
        return false;
      }
    }

    saveMuteState() {
      try {
        localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? "1" : "0");
      } catch (_) {
        // Ignore storage errors in restricted contexts
      }
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    isMuted() {
      return this.muted;
    }

    toggleMute() {
      this.muted = !this.muted;
      this.saveMuteState();
      if (!this.muted) {
        this.playButton();
      }
      return this.muted;
    }

    playTone(freq, duration, type = "sine", volume = 0.14, endFreq = null, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
      }

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }

    playNoise(duration, volume = 0.12) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 600;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    }

    playButton() {
      this.playTone(540, 0.06, "triangle", 0.09, 680);
    }

    playPickup() {
      this.playTone(520, 0.09, "triangle", 0.13, 660, 0);
      this.playTone(760, 0.12, "triangle", 0.13, 920, 0.07);
    }

    playDelivery() {
      this.playTone(523.25, 0.1, "triangle", 0.15, null, 0);
      this.playTone(659.25, 0.1, "triangle", 0.15, null, 0.09);
      this.playTone(783.99, 0.12, "triangle", 0.16, null, 0.18);
      this.playTone(1046.5, 0.2, "sine", 0.16, null, 0.27);
    }

    playSwitch() {
      this.playTone(330, 0.08, "square", 0.08, 495, 0);
      this.playTone(660, 0.1, "triangle", 0.1, null, 0.06);
    }

    playBoostPickup() {
      this.playTone(440, 0.14, "sawtooth", 0.09, 880, 0);
    }

    playError() {
      this.playTone(230, 0.14, "sawtooth", 0.13, 150, 0);
      this.playTone(170, 0.18, "sawtooth", 0.13, 120, 0.12);
    }

    playCollision() {
      this.playNoise(0.18, 0.2);
      this.playTone(150, 0.16, "sawtooth", 0.14, 55, 0);
    }

    playLevelComplete() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.18, "triangle", 0.14, null, idx * 0.09);
      });
    }

    playGameOver() {
      const notes = [392.0, 349.23, 311.13, 261.63];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.22, "sawtooth", 0.11, n * 0.92, idx * 0.14);
      });
    }

    playBoostStart() {
      this.playTone(260, 0.18, "sawtooth", 0.1, 620, 0);
    }

    playBrakeScreech() {
      this.playNoise(0.09, 0.06);
      this.playTone(620, 0.08, "triangle", 0.035, 360, 0);
    }

    updateBikeSound(dt, player, isActivePlay) {
      if (!isActivePlay || !player || this.muted) {
        this.wasBoosting = false;
        return;
      }

      if (this.brakeCooldown > 0) this.brakeCooldown = Math.max(0, this.brakeCooldown - dt);
      if (this.boostHumCooldown > 0) this.boostHumCooldown = Math.max(0, this.boostHumCooldown - dt);

      const speedAbs = Math.abs(player.speed);

      if (player.isBoosting && !this.wasBoosting) {
        this.playBoostStart();
      }
      this.wasBoosting = Boolean(player.isBoosting);

      if (player.isBoosting && this.boostHumCooldown <= 0) {
        this.playTone(190 + speedAbs * 0.35, 0.07, "sawtooth", 0.032, 240 + speedAbs * 0.4, 0);
        this.boostHumCooldown = 0.08;
      }

      if (player.isBraking && speedAbs > 65 && this.brakeCooldown <= 0) {
        this.playBrakeScreech();
        this.brakeCooldown = 0.16;
      }

      // Soft bicycle chain/freewheel tick proportional to wheel speed
      if (speedAbs > 24) {
        const interval = Math.max(0.075, 0.28 - (speedAbs / 450) * 0.2);
        this.pedalTimer += dt;
        if (this.pedalTimer >= interval) {
          this.pedalTimer = 0;
          const freq = player.throttleInput > 0 ? 155 + speedAbs * 0.25 : 220;
          this.playTone(freq, 0.03, "triangle", 0.025, freq * 0.85, 0);
        }
      } else {
        this.pedalTimer = 0;
      }
    }
  }

  BM.audio = new SoundManager();
})();
