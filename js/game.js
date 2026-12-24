(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});
  const PROGRESS_STORAGE_KEY = "bm_city_rush_progress_v1";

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

      this.currentLevelIndex = 0;
      this.world = null;
      this.player = null;
      this.traffic = null;
      this.deliveries = null;

      this.timeRemaining = 90;
      this.levelElapsed = 0;
      this.currentScore = 0;
      this.progress = this.loadProgress();
      this.cumulativeScore = this.computeCumulativeScore();
      this.collisionsCount = 0;
      this.damageTaken = 0;
      this.switchesActivatedCount = 0;
      this.nearMissCount = 0;
      this.deliveryStreak = 0;
      this.maxDeliveryStreak = 0;
      this.sparks = [];
      this.floatingTexts = [];
      this.shakeTime = 0;
      this.shakeDuration = 0;
      this.shakeIntensity = 0;
      this.damageFlashAlpha = 0;
      this.camera = { x: 0, y: 0, width: 1280, height: 720 };

      this.resizeCanvas = this.resizeCanvas.bind(this);
      this.loop = this.loop.bind(this);
    }

    loadProgress() {
      const defaults = { unlockedLevel: 1, completedLevels: {} };
      try {
        const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        return {
          unlockedLevel: Math.max(1, Math.min(6, Number(parsed.unlockedLevel) || 1)),
          completedLevels:
            parsed.completedLevels && typeof parsed.completedLevels === "object"
              ? parsed.completedLevels
              : {}
        };
      } catch (_) {
        return defaults;
      }
    }

    persistProgress() {
      try {
        localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(this.progress));
      } catch (_) {
        // Ignore storage errors in restricted environments
      }
    }

    computeCumulativeScore() {
      return Object.values(this.progress.completedLevels || {}).reduce(
        (sum, entry) => sum + (Number(entry.score) || 0),
        0
      );
    }

    isLevelUnlocked(levelId) {
      return levelId <= (this.progress.unlockedLevel || 1);
    }

    isLevelCompleted(levelId) {
      return Boolean(this.progress.completedLevels && this.progress.completedLevels[levelId]);
    }

    getLevelStats(levelId) {
      return (this.progress.completedLevels && this.progress.completedLevels[levelId]) || null;
    }

    saveLevelProgress(levelId, summary, elapsedSeconds) {
      const prev = this.getLevelStats(levelId);
      const rankOrder = { S: 4, A: 3, B: 2, C: 1 };
      const bestRating =
        prev && (rankOrder[prev.rating] || 0) > (rankOrder[summary.rating] || 0)
          ? prev.rating
          : summary.rating;

      this.progress.completedLevels[levelId] = {
        score: prev ? Math.max(prev.score, summary.finalScore) : summary.finalScore,
        rating: bestRating,
        accuracyPct: prev ? Math.max(prev.accuracyPct, summary.accuracyPct) : summary.accuracyPct,
        bestTime: prev ? Math.min(prev.bestTime, elapsedSeconds) : elapsedSeconds
      };

      const totalLevels = BM.LEVELS ? BM.LEVELS.length : 6;
      if (levelId >= this.progress.unlockedLevel && levelId < totalLevels) {
        this.progress.unlockedLevel = levelId + 1;
      }
      this.cumulativeScore = this.computeCumulativeScore();
      this.persistProgress();
    }

    getCampaignSummary() {
      const completed = Object.values(this.progress.completedLevels || {});
      const count = completed.length;
      const totalScore = this.computeCumulativeScore();
      const avgAccuracy =
        count > 0
          ? Math.round(completed.reduce((s, e) => s + (Number(e.accuracyPct) || 0), 0) / count)
          : 100;
      const totalTime = completed.reduce((s, e) => s + (Number(e.bestTime) || 0), 0);

      let finalRating = "B — Skilled Courier";
      if (avgAccuracy >= 95 && totalScore >= 8500) finalRating = "S — Legendary City Ace";
      else if (avgAccuracy >= 85 && totalScore >= 6500) finalRating = "A — Master Messenger";
      else if (avgAccuracy < 70) finalRating = "C — Street Rookie";

      return {
        completedCount: count,
        totalLevels: BM.LEVELS ? BM.LEVELS.length : 6,
        totalScore,
        avgAccuracy,
        totalTime,
        finalRating
      };
    }

    resetProgress() {
      this.progress = { unlockedLevel: 1, completedLevels: {} };
      this.cumulativeScore = 0;
      this.currentLevelIndex = 0;
      this.persistProgress();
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

    attachUI(ui) {
      this.ui = ui;
      this.ui.init();
    }

    setState(newState) {
      this.state = newState;
      if (this.ui) {
        this.ui.syncScreen(newState);
      }
    }

    startNextUnlockedLevel() {
      const targetId = Math.max(1, Math.min(BM.LEVELS.length, this.progress.unlockedLevel || 1));
      this.startLevel(targetId - 1, true);
    }

    startLevel(levelIndex, showIntro = true) {
      const cfg = BM.LEVELS[levelIndex];
      if (!cfg) return false;
      if (!this.isLevelUnlocked(cfg.id)) {
        return false;
      }
      return this.loadLevel(levelIndex, showIntro);
    }

    startNextLevel() {
      const nextIdx = this.currentLevelIndex + 1;
      if (nextIdx < BM.LEVELS.length) {
        this.startLevel(nextIdx, true);
      } else {
        this.setState(GAME_STATES.VICTORY);
      }
    }

    restartCurrentLevel() {
      this.loadLevel(this.currentLevelIndex, false);
    }

    loadLevel(levelIndex, showIntro = true) {
      const cfg = BM.LEVELS[levelIndex];
      if (!cfg) return false;
      this.currentLevelIndex = levelIndex;

      this.world = new BM.CityWorld(cfg);
      this.player = new BM.PlayerBike({
        x: cfg.spawn.x,
        y: cfg.spawn.y,
        angle: cfg.spawn.angle,
        health: cfg.maxHealth,
        boostEnergy: cfg.maxBoost,
        maxBoostEnergy: cfg.maxBoost,
        boostRegenRate: cfg.boostRegenRate,
        characterId: cfg.characterId
      });
      this.traffic = new BM.TrafficManager(cfg.trafficConfig);
      this.deliveries = new BM.DeliveryManager(cfg.deliveries);

      this.timeRemaining = cfg.timeLimit;
      this.levelElapsed = 0;
      this.currentScore = 0;
      this.collisionsCount = 0;
      this.damageTaken = 0;
      this.switchesActivatedCount = 0;
      this.nearMissCount = 0;
      this.deliveryStreak = 0;
      this.maxDeliveryStreak = 0;
      this.sparks = [];
      this.floatingTexts = [];
      this.shakeTime = 0;
      this.shakeDuration = 0;
      this.shakeIntensity = 0;
      this.damageFlashAlpha = 0;
      this.updateCamera(1);

      if (showIntro && this.ui) {
        this.populateLevelIntro(cfg);
        this.setState(GAME_STATES.LEVEL_INTRO);
      } else {
        this.setState(GAME_STATES.PLAYING);
      }
    }

    beginPlayAfterIntro() {
      this.setState(GAME_STATES.PLAYING);
    }

    populateLevelIntro(cfg) {
      const ch = BM.characters ? BM.characters.getCharacter(cfg.characterId) : null;
      const tagEl = document.getElementById("intro-level-tag");
      const titleEl = document.getElementById("intro-level-title");
      const charEl = document.getElementById("intro-character-name");
      const persEl = document.getElementById("intro-character-personality");
      const briefEl = document.getElementById("intro-brief");
      const bikeEl = document.getElementById("intro-bike-badge");
      const objEl = document.getElementById("intro-objectives");

      if (tagEl) tagEl.textContent = `LEVEL ${cfg.id} • ${cfg.difficulty.toUpperCase()}`;
      if (titleEl) titleEl.textContent = cfg.title;
      if (charEl && ch) charEl.textContent = `Courier: ${ch.name} — ${ch.archetype}`;
      if (persEl && ch) persEl.textContent = `"${ch.tagline}" • ${ch.personality}`;
      if (briefEl) briefEl.textContent = cfg.brief;
      if (bikeEl && ch) {
        bikeEl.innerHTML = `<span class="bike-swatch" style="background:${ch.bikeColor}; border-color:${ch.bikeAccent};"></span><span>Signature Ride: <strong>${ch.bikeName}</strong></span>`;
      }
      if (objEl) {
        objEl.innerHTML =
          `<strong>Deliveries:</strong> ${cfg.deliveries.length} &bull; ` +
          `<strong>Time Limit:</strong> ${cfg.timeLimit}s &bull; ` +
          `<strong>Boost Cap:</strong> ${cfg.maxBoost}% &bull; ` +
          `<strong>Bike HP:</strong> ${cfg.maxHealth}`;
      }
    }

    getTutorialTip() {
      if (!this.world || this.world.config.id !== 1 || !this.deliveries || !this.player) return null;
      const task = this.deliveries.getCurrentTask();
      if (!task) return null;
      if (this.player.distanceTraveled < 45) {
        return "Step 1/4: Hold W or Up Arrow to pedal forward! Steer with A / D or Left / Right Arrows.";
      }
      if (!task.pickedUp) {
        if (this.player.boostUsedTotal < 1) {
          return "Step 2/4: Try SPACE for a speed boost, then ride to the yellow PICKUP zone and press E!";
        }
        return "Step 2/4: Stop inside the yellow PICKUP circle at Parcel Hub and press E to grab the parcel!";
      }
      const distToDrop = Math.hypot(this.player.x - task.dropoff.x, this.player.y - task.dropoff.y);
      if (distToDrop < 110) {
        return "Step 4/4: You arrived at Maple Cafe! Press E inside the green DROP-OFF ring to deliver!";
      }
      return "Step 3/4: Follow the green GPS arrow to Maple Cafe (avoid Book Nook decoy & traffic)!";
    }

    updateCamera(lerpFactor = 0.14) {
      if (!this.player || !this.world) return;
      const targetX = Math.max(
        0,
        Math.min(this.world.width - this.logicalWidth, this.player.x - this.logicalWidth / 2)
      );
      const targetY = Math.max(
        0,
        Math.min(this.world.height - this.logicalHeight, this.player.y - this.logicalHeight / 2)
      );
      this.camera.x += (targetX - this.camera.x) * lerpFactor;
      this.camera.y += (targetY - this.camera.y) * lerpFactor;
    }

    triggerCameraShake(intensity = 8, duration = 0.25) {
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeDuration = duration;
      this.shakeTime = duration;
    }

    spawnFloatingText(x, y, text, color = "#fbbf24") {
      this.floatingTexts.push({
        x,
        y,
        vy: -42,
        text,
        color,
        life: 1.05,
        maxLife: 1.05
      });
    }

    spawnCollisionSparks(x, y, color = "#fbbf24") {
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 140;
        this.sparks.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.38,
          maxLife: 0.38,
          color
        });
      }
    }

    triggerGameOver(reason) {
      const reasonEl = document.getElementById("gameover-reason");
      if (reasonEl) reasonEl.textContent = reason;
      if (BM.audio && BM.audio.playGameOver) BM.audio.playGameOver();
      this.setState(GAME_STATES.GAME_OVER);
    }

    completeLevel() {
      if (BM.audio && BM.audio.playLevelComplete) BM.audio.playLevelComplete();
      const summary = this.deliveries.computeScoreSummary({
        timeRemaining: this.timeRemaining,
        collisionsCount: this.collisionsCount,
        damageTaken: this.damageTaken,
        switchesActivated: this.switchesActivatedCount,
        boostWastedCount: this.player.boostWastedCount,
        nearMissCount: this.nearMissCount,
        maxStreak: this.maxDeliveryStreak
      });
      this.currentScore = summary.finalScore;
      this.lastSummary = summary;

      if (this.saveLevelProgress) {
        this.saveLevelProgress(this.world.config.id, summary, this.levelElapsed);
      }

      const breakdownEl = document.getElementById("complete-breakdown");
      if (breakdownEl) {
        breakdownEl.innerHTML = `
          <div class="score-row"><span>Base Delivery Score</span><strong>+${summary.baseScore}</strong></div>
          <div class="score-row"><span>Time Bonus (${Math.ceil(this.timeRemaining)}s left)</span><strong>+${summary.timeBonus}</strong></div>
          <div class="score-row"><span>Accuracy Bonus (${summary.accuracyPct}%)</span><strong>+${summary.accuracyBonus}</strong></div>
          <div class="score-row"><span>Route Efficiency (${summary.efficiencyPct}%)</span><strong>+${summary.routeEfficiencyBonus}</strong></div>
          <div class="score-row"><span>Clean Ride, Streak &amp; Near-Miss Bonus</span><strong>+${summary.cleanRideBonus + summary.optionalSwitchBonus + summary.skillBonus}</strong></div>
          <div class="score-row penalty"><span>Collision &amp; Mistake Penalties</span><strong>-${summary.collisionPenalties + summary.wrongDeliveryPenalties + summary.wastePenalty}</strong></div>
          <hr class="score-divider" />
          <div class="score-row total"><span>Final Level Score (Rank ${summary.rating})</span><strong>${summary.finalScore}</strong></div>
          <div class="score-row"><span>Cumulative Campaign Score</span><strong>${this.cumulativeScore}</strong></div>
        `;
      }

      const nextBtn = document.getElementById("btn-next-level");
      if (nextBtn) {
        nextBtn.textContent =
          this.currentLevelIndex >= BM.LEVELS.length - 1 ? "View Final Victory" : "Next Level";
      }
      this.setState(GAME_STATES.LEVEL_COMPLETED);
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
          this.restartCurrentLevel();
        }
      }

      if (this.state === GAME_STATES.LEVEL_INTRO) {
        const introCanvas = document.getElementById("introCharacterCanvas");
        if (introCanvas && BM.characters && this.world) {
          const iCtx = introCanvas.getContext("2d");
          BM.characters.renderPortrait(
            iCtx,
            this.world.config.characterId,
            introCanvas.width,
            introCanvas.height,
            "deliver",
            this.elapsedTime
          );
          // Animated mini courier ride strip along bottom of intro portrait
          const stripY = introCanvas.height - 26;
          iCtx.fillStyle = "rgba(15, 23, 42, 0.78)";
          iCtx.fillRect(0, stripY - 12, introCanvas.width, 38);
          if (this.player) {
            const previewBike = Object.create(this.player);
            previewBike.x = ((this.elapsedTime * 90) % (introCanvas.width + 60)) - 30;
            previewBike.y = stripY + 4;
            previewBike.angle = 0;
            previewBike.steerInput = 0;
            previewBike.speed = 180;
            previewBike.wheelPhase = this.elapsedTime * 8;
            previewBike.pedalPhase = this.elapsedTime * 10;
            previewBike.trail = [];
            previewBike.skidMarks = [];
            BM.characters.renderPlayerOnBike(iCtx, previewBike);
          }
        }
      }

      if (this.state !== GAME_STATES.PLAYING) {
        if (BM.audio && BM.audio.updateBikeSound) {
          BM.audio.updateBikeSound(dt, this.player, false);
        }
        this.input.clearJustPressed();
        return;
      }

      this.levelElapsed += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);

      if (this.timeRemaining <= 0 && !this.deliveries.isAllComplete()) {
        this.triggerGameOver("Time expired before all packages were delivered!");
        return;
      }

      // Surface physics
      const surf = this.world.getSurfaceAt(this.player.x, this.player.y, this.player.angle);
      this.player.surfaceMultiplier = surf.multiplier;
      this.player.surfaceLabel = surf.label;
      if (surf.oneWayPenalty && Math.abs(this.player.speed) > 70) {
        this.deliveries.setFeedback("One-Way Street! Turn around for full speed!", "error");
      }

      const axes = this.input.getMovementAxes();
      this.player.update(dt, axes, this.world);
      if (BM.audio && BM.audio.updateBikeSound) {
        BM.audio.updateBikeSound(dt, this.player, true);
      }
      this.traffic.update(dt, this.world);
      const boostEvents = this.deliveries.update(dt, this.player, this.world) || [];
      for (const be of boostEvents) {
        this.spawnFloatingText(be.x, be.y - 16, `+${be.amount} BOOST`, "#38bdf8");
      }

      // Collisions
      const worldHits = BM.collisions.resolveWorldCollisions(this.player, this.world);
      const trafficHits = BM.collisions.resolveTrafficCollisions(this.player, this.traffic);
      const hadCollision = worldHits.length > 0 || trafficHits.length > 0;
      for (const hit of [...worldHits, ...trafficHits]) {
        if (this.player.applyDamage(hit.damage, hit.nx * 8, hit.ny * 8)) {
          this.collisionsCount += 1;
          this.deliveryStreak = 0;
          this.damageTaken += hit.damage;
          this.currentScore = Math.max(0, this.currentScore - 75);
          this.spawnCollisionSparks(this.player.x, this.player.y, "#ef4444");
          this.spawnFloatingText(this.player.x, this.player.y - 22, `-75 (${hit.damage} HP)`, "#f87171");
          this.triggerCameraShake(Math.min(14, 5 + hit.damage * 0.35), 0.28);
          this.damageFlashAlpha = 0.42;
          this.deliveries.setFeedback(`Collision (${hit.type})! -${hit.damage} HP`, "error");
          if (BM.audio && BM.audio.playCollision) BM.audio.playCollision();
        }
      }

      // Near-miss skill bonus when weaving closely past moving vehicles at speed
      if (!hadCollision && this.player.invulnTimer <= 0 && Math.abs(this.player.speed) >= 155) {
        for (const v of this.traffic.vehicles) {
          if (v.nearMissCooldown > 0) {
            v.nearMissCooldown = Math.max(0, v.nearMissCooldown - dt);
            continue;
          }
          if (v.currentSpeed < 30) continue;
          const dist = Math.hypot(this.player.x - v.x, this.player.y - v.y);
          if (dist < 46) {
            v.nearMissCooldown = 2.6;
            this.nearMissCount += 1;
            this.currentScore += 60;
            this.spawnFloatingText(this.player.x, this.player.y - 30, "+60 NEAR MISS!", "#38bdf8");
          }
        }
      }

      if (this.player.health <= 0) {
        this.triggerGameOver("Bicycle wrecked! Too many collisions.");
        return;
      }

      // Interaction [E]
      if (this.input.consumePress("KeyE")) {
        const res = this.deliveries.tryInteract(this.player, this.world, this.levelElapsed);
        if (res && res.action === "pickup") {
          this.spawnFloatingText(this.player.x, this.player.y - 26, "PARCEL COLLECTED!", "#fbbf24");
        } else if (res && res.action === "delivery") {
          this.deliveryStreak += 1;
          this.maxDeliveryStreak = Math.max(this.maxDeliveryStreak, this.deliveryStreak);
          const streakExtra = (this.deliveryStreak - 1) * 100;
          this.currentScore += 500 + streakExtra;
          const popMsg =
            streakExtra > 0 ? `+${500 + streakExtra} (${this.deliveryStreak}x STREAK!)` : "+500 DELIVERED!";
          this.spawnFloatingText(this.player.x, this.player.y - 28, popMsg, "#4ade80");
          if (this.deliveries.isAllComplete()) {
            this.completeLevel();
            return;
          }
        } else if (res && res.action === "wrong_delivery") {
          this.deliveryStreak = 0;
          this.currentScore = Math.max(0, this.currentScore - res.penalty);
          this.spawnFloatingText(this.player.x, this.player.y - 26, `-${res.penalty} WRONG DROP`, "#ef4444");
        } else if (res && res.action === "switch") {
          this.switchesActivatedCount += 1;
          this.currentScore += 150;
          this.spawnFloatingText(this.player.x, this.player.y - 26, "+150 SWITCH!", "#38bdf8");
        }
      }

      // Sparks, floating popups & impact shake update
      for (const sp of this.sparks) {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt;
      }
      this.sparks = this.sparks.filter((s) => s.life > 0);
      for (const ft of this.floatingTexts) {
        ft.y += ft.vy * dt;
        ft.life -= dt;
      }
      this.floatingTexts = this.floatingTexts.filter((f) => f.life > 0);
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.damageFlashAlpha > 0) this.damageFlashAlpha = Math.max(0, this.damageFlashAlpha - dt * 1.4);

      this.updateCamera(0.16);
      if (this.ui) this.ui.updateHUD(this);
      this.input.clearJustPressed();
    }

    render() {
      const ctx = this.ctx;
      const w = this.logicalWidth;
      const h = this.logicalHeight;

      ctx.clearRect(0, 0, w, h);

      if (this.state === GAME_STATES.PLAYING || this.state === GAME_STATES.PAUSED) {
        if (this.world && this.player) {
          let shakeX = 0;
          let shakeY = 0;
          if (this.state === GAME_STATES.PLAYING && this.shakeTime > 0 && this.shakeDuration > 0) {
            const mag = this.shakeIntensity * (this.shakeTime / this.shakeDuration);
            shakeX = (Math.random() * 2 - 1) * mag;
            shakeY = (Math.random() * 2 - 1) * mag;
          }

          ctx.save();
          ctx.translate(-this.camera.x + shakeX, -this.camera.y + shakeY);
          this.world.render(ctx, this.camera, this.elapsedTime);
          this.deliveries.render(ctx, this.elapsedTime, this.player);
          this.traffic.render(ctx);
          this.player.render(ctx);

          // Sparks
          for (const sp of this.sparks) {
            ctx.fillStyle = sp.color;
            ctx.globalAlpha = sp.life / sp.maxLife;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          // Floating score/penalty popups
          for (const ft of this.floatingTexts) {
            ctx.save();
            ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
            ctx.font = "900 14px Segoe UI, sans-serif";
            ctx.textAlign = "center";
            ctx.strokeStyle = "#020617";
            ctx.lineWidth = 3.5;
            ctx.strokeText(ft.text, ft.x, ft.y);
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, ft.x, ft.y);
            ctx.restore();
          }

          // Nearby interaction prompt bubble above bike
          const prompt = this.deliveries.getNearbyPrompt(this.player, this.world);
          if (prompt) {
            this.renderPromptBubble(ctx, this.player.x, this.player.y - 34, prompt.label, prompt.type);
          }
          ctx.restore();

          if (this.damageFlashAlpha > 0) {
            const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.65);
            vig.addColorStop(0, "rgba(239, 68, 68, 0)");
            vig.addColorStop(1, `rgba(239, 68, 68, ${this.damageFlashAlpha})`);
            ctx.fillStyle = vig;
            ctx.fillRect(0, 0, w, h);
          }

          this.renderMinimap(ctx);
          return;
        }
      }

      // Menu / non-gameplay animated background
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#0f172a");
      grad.addColorStop(1, "#1e293b");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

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

    renderPromptBubble(ctx, x, y, text, type) {
      ctx.save();
      ctx.font = "bold 12px Segoe UI, sans-serif";
      const tw = ctx.measureText(text).width;
      const bw = tw + 20;
      ctx.fillStyle = type === "wrong-dropoff" ? "rgba(185, 28, 28, 0.94)" : "rgba(15, 23, 42, 0.94)";
      ctx.strokeStyle = type === "dropoff" ? "#4ade80" : "#fbbf24";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - bw / 2, y - 14, bw, 24, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "center";
      ctx.fillText(text, x, y + 2);
      ctx.restore();
    }

    renderMinimap(ctx) {
      if (!this.world || !this.player || !this.deliveries) return;
      const mw = 200;
      const mh = Math.round((this.world.height / this.world.width) * mw);
      const mx = this.logicalWidth - mw - 18;
      const my = this.logicalHeight - mh - 24;
      const sx = mw / this.world.width;
      const sy = mh / this.world.height;

      ctx.save();
      ctx.fillStyle = "rgba(8, 13, 24, 0.88)";
      ctx.strokeStyle = "rgba(148, 163, 184, 0.38)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(mx - 6, my - 18, mw + 12, mh + 34, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 9px Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("CITY RADAR", mx, my - 6);

      ctx.fillStyle = "#1e293b";
      for (const r of this.world.roads) {
        ctx.fillRect(mx + r.x * sx, my + r.y * sy, r.w * sx, r.h * sy);
      }
      ctx.fillStyle = "rgba(56, 189, 248, 0.65)";
      for (const a of this.world.alleys) {
        ctx.fillRect(mx + a.x * sx, my + a.y * sy, Math.max(2, a.w * sx), Math.max(2, a.h * sy));
      }
      ctx.fillStyle = "#ef4444";
      for (const rb of this.world.roadblocks) {
        if (!rb.opened) {
          ctx.fillRect(mx + rb.x * sx, my + rb.y * sy, Math.max(3, rb.w * sx), Math.max(3, rb.h * sy));
        }
      }

      // Boost pickups
      for (const bp of this.world.boostPickups) {
        if (bp.collected) continue;
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.arc(mx + bp.x * sx, my + bp.y * sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Environmental switches
      for (const sw of this.world.switches) {
        ctx.fillStyle = sw.active ? "#4ade80" : "#fb923c";
        ctx.save();
        ctx.translate(mx + sw.x * sx, my + sw.y * sy);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-2.5, -2.5, 5, 5);
        ctx.restore();
      }

      // Moving traffic dots
      if (this.traffic && this.traffic.vehicles) {
        ctx.fillStyle = "rgba(248, 113, 113, 0.9)";
        for (const v of this.traffic.vehicles) {
          ctx.fillRect(mx + v.x * sx - 1.5, my + v.y * sy - 1.5, 3, 3);
        }
      }

      // Active target pulsing beacon
      const target = this.deliveries.getActiveTarget();
      if (target) {
        const tx = mx + target.x * sx;
        const ty = my + target.y * sy;
        const tColor = target.kind === "pickup" ? "#fbbf24" : "#22c55e";
        const pulseR = 6 + ((this.elapsedTime * 10) % 7);
        ctx.strokeStyle = tColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tx, ty, pulseR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = tColor;
        ctx.beginPath();
        ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Player dot
      ctx.fillStyle = "#f8fafc";
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx + this.player.x * sx, my + this.player.y * sy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Compact legend
      ctx.font = "bold 9px Segoe UI, sans-serif";
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText("● You  ● Target  ◆ Switch  ■ Traffic", mx, my + mh + 11);
      ctx.restore();
    }

    renderMenuBackdrop(ctx, w, h) {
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

      const bikeX = ((this.elapsedTime * 210) % (w + 180)) - 90;
      const bikeY = roadY + 22;
      ctx.save();
      ctx.translate(bikeX, bikeY);

      const trailGrad = ctx.createLinearGradient(-110, 0, 0, 0);
      trailGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
      trailGrad.addColorStop(1, "rgba(56, 189, 248, 0.45)");
      ctx.fillStyle = trailGrad;
      ctx.fillRect(-110, -8, 110, 16);

      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 3;
      [-22, 22].forEach((wx) => {
        ctx.beginPath();
        ctx.arc(wx, 0, 12, 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(0, -14);
      ctx.lineTo(22, 0);
      ctx.moveTo(-4, -14);
      ctx.lineTo(4, 0);
      ctx.stroke();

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
