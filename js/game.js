(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  const GAME_STATES = {
    MAIN_MENU: "MAIN_MENU",
    LEVEL_SELECT: "LEVEL_SELECT",
    CHARACTER_GALLERY: "CHARACTER_GALLERY",
    LEVEL_INTRO: "LEVEL_INTRO",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETED: "LEVEL_COMPLETED",
    GAME_OVER: "GAME_OVER",
    VICTORY: "VICTORY"
  };

  class GameEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.logicalWidth = 1280;
      this.logicalHeight = 720;
      this.state = GAME_STATES.MAIN_MENU;
      this.lastTimestamp = 0;
      this.rafId = null;
      this.elapsedTime = 0;
      this.stageEl = document.getElementById("canvas-stage");

      this.resizeCanvas = this.resizeCanvas.bind(this);
      this.loop = this.loop.bind(this);
    }

    init() {
      this.resizeCanvas();
      window.addEventListener("resize", this.resizeCanvas);
      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    resizeCanvas() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const targetRatio = this.logicalWidth / this.logicalHeight;
      const padding = 16;
      const availW = Math.max(320, vw - padding * 2);
      const availH = Math.max(240, vh - padding * 2);

      let displayW = availW;
      let displayH = displayW / targetRatio;
      if (displayH > availH) {
        displayH = availH;
        displayW = displayH * targetRatio;
      }

      displayW = Math.floor(displayW);
      displayH = Math.floor(displayH);

      if (this.stageEl) {
        this.stageEl.style.width = displayW + "px";
        this.stageEl.style.height = displayH + "px";
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.logicalWidth * dpr);
      this.canvas.height = Math.round(this.logicalHeight * dpr);
      this.canvas.style.width = displayW + "px";
      this.canvas.style.height = displayH + "px";
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    setState(newState) {
      this.state = newState;
    }

    loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(this.loop);
    }

    update(dt) {
      this.elapsedTime += dt;
    }

    render() {
      const ctx = this.ctx;
      const w = this.logicalWidth;
      const h = this.logicalHeight;

      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#0f172a");
      grad.addColorStop(1, "#1e293b");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle animated road grid backdrop
      ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
      ctx.lineWidth = 1;
      const offset = (this.elapsedTime * 32) % 64;
      for (let x = -64 + offset; x < w + 64; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }
  }

  BM.GAME_STATES = GAME_STATES;
  BM.GameEngine = GameEngine;
})();
