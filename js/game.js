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

  class InputManager {
    constructor() {
      this.keys = new Set();
      this.justPressed = new Set();
      this._boundDown = this.onKeyDown.bind(this);
      this._boundUp = this.onKeyUp.bind(this);
      this._boundBlur = this.onBlur.bind(this);
    }

    attach() {
      window.addEventListener("keydown", this._boundDown);
      window.addEventListener("keyup", this._boundUp);
      window.addEventListener("blur", this._boundBlur);
    }

    onKeyDown(e) {
      const code = e.code;
      const gameKeys = [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Space",
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
        "KeyE",
        "KeyP",
        "KeyR",
        "Escape"
      ];
      if (gameKeys.includes(code)) {
        // Prevent space/arrows from scrolling or activating focused UI buttons mid-ride
        if (code === "Space" || code.startsWith("Arrow")) {
          e.preventDefault();
        }
      }
      if (!this.keys.has(code)) {
        this.justPressed.add(code);
      }
      this.keys.add(code);
    }

    onKeyUp(e) {
      this.keys.delete(e.code);
    }

    onBlur() {
      this.keys.clear();
      this.justPressed.clear();
    }

    isDown(code) {
      return this.keys.has(code);
    }

    consumePress(code) {
      if (this.justPressed.has(code)) {
        this.justPressed.delete(code);
        return true;
      }
      return false;
    }

    clearJustPressed() {
      this.justPressed.clear();
    }

    getMovementAxes() {
      const accelerate = this.isDown("KeyW") || this.isDown("ArrowUp");
      const brake = this.isDown("KeyS") || this.isDown("ArrowDown");
      const left = this.isDown("KeyA") || this.isDown("ArrowLeft");
      const right = this.isDown("KeyD") || this.isDown("ArrowRight");
      const boost = this.isDown("Space");

      return {
        throttle: (accelerate ? 1 : 0) - (brake ? 1 : 0),
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        boost
      };
    }
  }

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
      this.input = new InputManager();

      this.resizeCanvas = this.resizeCanvas.bind(this);
      this.loop = this.loop.bind(this);
    }

    init() {
      this.input.attach();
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
      if (this.ui) {
        this.ui.syncScreen(newState);
      }
    }

    attachUI(ui) {
      this.ui = ui;
      this.ui.init();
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

      if (this.input.consumePress("KeyP") || this.input.consumePress("Escape")) {
        if (this.state === GAME_STATES.PLAYING) {
          this.setState(GAME_STATES.PAUSED);
        } else if (this.state === GAME_STATES.PAUSED) {
          this.setState(GAME_STATES.PLAYING);
        }
      }

      if (this.input.consumePress("KeyR")) {
        if (
          this.state === GAME_STATES.PLAYING ||
          this.state === GAME_STATES.PAUSED ||
          this.state === GAME_STATES.GAME_OVER
        ) {
          if (this.restartCurrentLevel) {
            this.restartCurrentLevel();
          }
        }
      }

      if (this.state !== GAME_STATES.PLAYING) {
        this.input.clearJustPressed();
      }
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

      if (this.state === GAME_STATES.MAIN_MENU) {
        this.renderMenuBackdrop(ctx, w, h);
      }
    }

    renderMenuBackdrop(ctx, w, h) {
      // Animated city road lanes and cycling silhouettes for main menu backdrop
      const roadY = h * 0.74;
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, roadY - 70, w, 140);

      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 4;
      ctx.setLineDash([34, 24]);
      ctx.lineDashOffset = -(this.elapsedTime * 160) % 58;
      ctx.beginPath();
      ctx.moveTo(0, roadY);
      ctx.lineTo(w, roadY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving stylized courier bicycle silhouette
      const bikeX = ((this.elapsedTime * 210) % (w + 180)) - 90;
      const bikeY = roadY + 22;
      ctx.save();
      ctx.translate(bikeX, bikeY);

      // Speed trail
      const trailGrad = ctx.createLinearGradient(-110, 0, 0, 0);
      trailGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
      trailGrad.addColorStop(1, "rgba(56, 189, 248, 0.45)");
      ctx.fillStyle = trailGrad;
      ctx.fillRect(-110, -8, 110, 16);

      // Wheels
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 3;
      [-22, 22].forEach((wx) => {
        ctx.beginPath();
        ctx.arc(wx, 0, 12, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Frame & courier silhouette
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(0, -14);
      ctx.lineTo(22, 0);
      ctx.moveTo(-4, -14);
      ctx.lineTo(4, 0);
      ctx.stroke();

      // Rider torso & helmet
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(-2, -26, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(-1, -34, 7, Math.PI, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  BM.GAME_STATES = GAME_STATES;
  BM.InputManager = InputManager;
  BM.GameEngine = GameEngine;
})();
