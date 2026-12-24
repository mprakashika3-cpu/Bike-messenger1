(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  class UIManager {
    constructor(engine) {
      this.engine = engine;
      this.root = document.getElementById("ui-layer");
      this.screens = {};
      this.modals = {};
      this.hudEl = null;
      this.bound = false;
    }

    init() {
      if (!this.root || this.bound) return;
      this.bound = true;

      this.screens = {
        MAIN_MENU: document.getElementById("screen-main-menu"),
        LEVEL_SELECT: document.getElementById("screen-level-select"),
        CHARACTER_GALLERY: document.getElementById("screen-character-gallery"),
        LEVEL_INTRO: document.getElementById("screen-level-intro"),
        PAUSED: document.getElementById("screen-paused"),
        LEVEL_COMPLETED: document.getElementById("screen-level-completed"),
        GAME_OVER: document.getElementById("screen-game-over"),
        VICTORY: document.getElementById("screen-victory")
      };

      this.modals = {
        HOW_TO_PLAY: document.getElementById("modal-how-to-play"),
        SETTINGS: document.getElementById("modal-settings")
      };

      this.hudEl = document.getElementById("hud-overlay");
      this.bindEvents();
      if (BM.audio && BM.audio.isMuted) {
        this.updateSoundLabels(BM.audio.isMuted());
      }
      this.syncScreen(this.engine.state);
    }

    bindEvents() {
      const onClick = (id, handler) => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener("click", (e) => {
            e.preventDefault();
            if (BM.audio && BM.audio.playButton) BM.audio.playButton();
            handler();
          });
        }
      };

      onClick("btn-play", () => {
        if (this.engine.startNextUnlockedLevel) {
          this.engine.startNextUnlockedLevel();
        }
      });

      onClick("btn-level-select", () => {
        this.engine.setState(BM.GAME_STATES.LEVEL_SELECT);
      });

      onClick("btn-character-gallery", () => {
        this.engine.setState(BM.GAME_STATES.CHARACTER_GALLERY);
      });

      onClick("btn-how-to-play", () => this.openModal("HOW_TO_PLAY"));
      onClick("btn-settings", () => this.openModal("SETTINGS"));

      document.querySelectorAll("[data-close-modal]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (BM.audio && BM.audio.playButton) BM.audio.playButton();
          this.closeAllModals();
        });
      });

      document.querySelectorAll("[data-nav-home]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (BM.audio && BM.audio.playButton) BM.audio.playButton();
          this.closeAllModals();
          this.engine.setState(BM.GAME_STATES.MAIN_MENU);
        });
      });

      const soundToggleBtn = document.getElementById("btn-toggle-sound");
      if (soundToggleBtn) {
        soundToggleBtn.addEventListener("click", () => {
          if (BM.audio && BM.audio.toggleMute) {
            const muted = BM.audio.toggleMute();
            this.updateSoundLabels(muted);
          }
        });
      }

      onClick("hud-pause-btn", () => {
        if (this.engine.state === BM.GAME_STATES.PLAYING) {
          this.engine.setState(BM.GAME_STATES.PAUSED);
        } else if (this.engine.state === BM.GAME_STATES.PAUSED) {
          this.engine.setState(BM.GAME_STATES.PLAYING);
        }
      });

      onClick("hud-sound-btn", () => {
        if (BM.audio && BM.audio.toggleMute) {
          const muted = BM.audio.toggleMute();
          this.updateSoundLabels(muted);
        }
      });

      onClick("btn-start-level", () => {
        if (this.engine.beginPlayAfterIntro) {
          this.engine.beginPlayAfterIntro();
        }
      });

      onClick("btn-resume", () => {
        this.engine.setState(BM.GAME_STATES.PLAYING);
      });

      onClick("btn-pause-restart", () => {
        this.engine.restartCurrentLevel();
      });

      onClick("btn-retry-level", () => {
        this.engine.restartCurrentLevel();
      });

      onClick("btn-gameover-levels", () => {
        this.engine.setState(BM.GAME_STATES.LEVEL_SELECT);
      });

      onClick("btn-replay-level", () => {
        this.engine.restartCurrentLevel();
      });

      onClick("btn-next-level", () => {
        if (this.engine.startNextLevel) {
          this.engine.startNextLevel();
        }
      });

      onClick("btn-victory-gallery", () => {
        this.engine.setState(BM.GAME_STATES.CHARACTER_GALLERY);
      });
    }

    formatTime(seconds) {
      const s = Math.max(0, Math.ceil(seconds));
      const mins = Math.floor(s / 60);
      const rem = s % 60;
      return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
    }

    updateHUD(engine) {
      if (!engine.world || !engine.player || !engine.deliveries) return;
      const cfg = engine.world.config;
      const ch = BM.characters ? BM.characters.getCharacter(cfg.characterId) : null;

      const lvlEl = document.getElementById("hud-level");
      if (lvlEl) lvlEl.textContent = `LEVEL ${cfg.id} / ${BM.LEVELS.length}`;

      const nameEl = document.getElementById("hud-character-name");
      if (nameEl && ch) nameEl.textContent = ch.name;

      const destEl = document.getElementById("hud-destination");
      if (destEl) destEl.textContent = engine.deliveries.getDestinationStatusText();

      const progEl = document.getElementById("hud-progress");
      if (progEl) {
        const done = engine.deliveries.getCompletedCount();
        const total = engine.deliveries.getTotalCount();
        const rem = total - done;
        progEl.textContent = `Deliveries: ${done} / ${total} • Packages Left: ${rem}`;
      }

      const timerEl = document.getElementById("hud-timer");
      if (timerEl) {
        timerEl.textContent = this.formatTime(engine.timeRemaining);
        timerEl.classList.toggle("is-warning", engine.timeRemaining <= 25 && engine.timeRemaining > 12);
        timerEl.classList.toggle("is-critical", engine.timeRemaining <= 12);
      }

      const scoreEl = document.getElementById("hud-score");
      if (scoreEl) scoreEl.textContent = String(Math.max(0, Math.round(engine.currentScore)));

      const hpPct = Math.max(0, Math.round((engine.player.health / engine.player.maxHealth) * 100));
      const hpBar = document.getElementById("hud-health-bar");
      const hpVal = document.getElementById("hud-health-val");
      if (hpBar) hpBar.style.width = `${hpPct}%`;
      if (hpVal) hpVal.textContent = `${hpPct}%`;

      const boostPct =
        engine.player.maxBoostEnergy > 0
          ? Math.max(0, Math.round((engine.player.boostEnergy / engine.player.maxBoostEnergy) * 100))
          : 0;
      const boostBar = document.getElementById("hud-boost-bar");
      const boostVal = document.getElementById("hud-boost-val");
      if (boostBar) boostBar.style.width = `${boostPct}%`;
      if (boostVal) boostVal.textContent = `${boostPct}%`;

      const speedEl = document.getElementById("hud-speed");
      if (speedEl) speedEl.innerHTML = `${engine.player.getSpeedKmh()} <span>km/h</span>`;

      const toastEl = document.getElementById("hud-feedback-toast");
      if (toastEl) {
        const fb = engine.deliveries.lastFeedback;
        if (fb) {
          toastEl.textContent = fb.text;
          toastEl.className = `hud-feedback-toast is-visible kind-${fb.kind}`;
        } else {
          toastEl.className = "hud-feedback-toast";
        }
      }

      const tutEl = document.getElementById("hud-tutorial-banner");
      if (tutEl) {
        const tutText = engine.getTutorialTip ? engine.getTutorialTip() : null;
        if (tutText) {
          tutEl.textContent = tutText;
          tutEl.classList.add("is-visible");
        } else {
          tutEl.classList.remove("is-visible");
        }
      }

      // Live character portrait mood in HUD
      const pCanvas = document.getElementById("hud-portrait");
      if (pCanvas && BM.characters && ch) {
        const pCtx = pCanvas.getContext("2d");
        let mood = "idle";
        if (engine.player.flashTimer > 0) mood = "hurt";
        else if (engine.player.celebrateTimer > 0) mood = "deliver";
        else if (engine.player.isBoosting) mood = "boost";
        BM.characters.renderPortrait(pCtx, ch.id, pCanvas.width, pCanvas.height, mood, engine.elapsedTime);
      }
    }

    updateSoundLabels(muted) {
      const label = muted ? "Sound: OFF" : "Sound: ON";
      const btn = document.getElementById("btn-toggle-sound");
      if (btn) btn.textContent = label;
      const hudSound = document.getElementById("hud-sound-btn");
      if (hudSound) hudSound.textContent = muted ? "🔇" : "🔊";
    }

    openModal(key) {
      this.closeAllModals();
      const modal = this.modals[key];
      if (modal) modal.classList.add("is-active");
    }

    closeAllModals() {
      Object.values(this.modals).forEach((m) => {
        if (m) m.classList.remove("is-active");
      });
    }

    syncScreen(state) {
      this.closeAllModals();
      Object.entries(this.screens).forEach(([key, el]) => {
        if (!el) return;
        el.classList.toggle("is-active", key === state);
      });

      if (this.hudEl) {
        const showHud =
          state === BM.GAME_STATES.PLAYING || state === BM.GAME_STATES.PAUSED;
        this.hudEl.classList.toggle("is-active", showHud);
      }

      if (state === BM.GAME_STATES.LEVEL_SELECT) {
        this.renderLevelSelect();
      } else if (state === BM.GAME_STATES.CHARACTER_GALLERY) {
        this.renderCharacterGallery();
      } else if (state === BM.GAME_STATES.VICTORY) {
        this.renderVictoryScreen();
      }
    }

    renderVictoryScreen() {
      const el = document.getElementById("victory-stats");
      if (!el || !this.engine.getCampaignSummary) return;
      const s = this.engine.getCampaignSummary();
      el.innerHTML = `
        <div class="score-row"><span>Districts Conquered</span><strong>${s.completedCount} / ${s.totalLevels}</strong></div>
        <div class="score-row"><span>Courier Heroes Unlocked</span><strong>${s.completedCount} / ${s.totalLevels}</strong></div>
        <div class="score-row"><span>Average Delivery Accuracy</span><strong>${s.avgAccuracy}%</strong></div>
        <div class="score-row"><span>Total Best Completion Time</span><strong>${this.formatTime(s.totalTime)}</strong></div>
        <hr class="score-divider" />
        <div class="score-row total"><span>Total Campaign Score</span><strong>${s.totalScore}</strong></div>
        <div class="score-row total"><span>Final Rating</span><strong>${s.finalRating}</strong></div>
      `;
    }

    renderLevelSelect() {
      const grid = document.getElementById("level-grid");
      if (!grid || !BM.LEVELS) return;
      grid.innerHTML = "";

      BM.LEVELS.forEach((lvl, idx) => {
        const unlocked = this.engine.isLevelUnlocked(lvl.id);
        const completed = this.engine.isLevelCompleted(lvl.id);
        const stats = this.engine.getLevelStats(lvl.id);
        const ch = BM.characters ? BM.characters.getCharacter(lvl.characterId) : null;

        const card = document.createElement("button");
        card.type = "button";
        card.className = `level-card${unlocked ? "" : " is-locked"}${completed ? " is-completed" : ""}`;
        card.disabled = !unlocked;

        const statusBadge = completed
          ? `<span class="card-status status-done">✓ Rank ${stats.rating}</span>`
          : unlocked
          ? `<span class="card-status status-open">UNLOCKED</span>`
          : `<span class="card-status status-locked">🔒 LOCKED</span>`;

        const statsLine = stats
          ? `Best: ${stats.score} pts • ${Math.round(stats.bestTime)}s`
          : `${lvl.deliveries.length} ${lvl.deliveries.length === 1 ? "Delivery" : "Deliveries"} • ${lvl.timeLimit}s limit`;

        card.innerHTML = `
          <div class="level-card-top">
            <span class="level-num">LEVEL ${lvl.id} &bull; ${lvl.difficulty}</span>
            ${statusBadge}
          </div>
          <div class="level-card-body">
            <canvas class="level-mini-portrait" width="54" height="54"></canvas>
            <div class="level-card-info">
              <h3>${lvl.title}</h3>
              <p class="level-courier">Courier: ${ch ? ch.name : lvl.characterId}</p>
              <p class="level-meta">${statsLine}</p>
            </div>
          </div>
        `;

        const miniCanvas = card.querySelector(".level-mini-portrait");
        if (miniCanvas && BM.characters && ch) {
          const mCtx = miniCanvas.getContext("2d");
          BM.characters.renderPortrait(mCtx, ch.id, 54, 54, unlocked ? "idle" : "hurt", 0);
          if (!unlocked) {
            mCtx.fillStyle = "rgba(8, 13, 24, 0.65)";
            mCtx.fillRect(0, 0, 54, 54);
          }
        }

        card.addEventListener("click", () => {
          if (!this.engine.isLevelUnlocked(lvl.id)) return;
          if (BM.audio && BM.audio.playButton) BM.audio.playButton();
          this.engine.startLevel(idx, true);
        });

        grid.appendChild(card);
      });
    }

    renderCharacterGallery() {
      const grid = document.getElementById("character-grid");
      if (!grid || !BM.characters) return;
      grid.innerHTML = "";

      const chars = BM.characters.getAllCharacters();
      chars.forEach((ch) => {
        const unlocked = this.engine.isLevelUnlocked(ch.levelNumber);
        const completed = this.engine.isLevelCompleted(ch.levelNumber);

        const card = document.createElement("article");
        card.className = `character-card${unlocked ? "" : " is-locked"}`;

        const badge = completed
          ? `<span class="card-status status-done">✓ MASTERED</span>`
          : unlocked
          ? `<span class="card-status status-open">LEVEL ${ch.levelNumber} ACTIVE</span>`
          : `<span class="card-status status-locked">🔒 UNLOCKS AT LV ${ch.levelNumber}</span>`;

        card.innerHTML = `
          <div class="character-card-top">
            <canvas class="gallery-portrait" width="76" height="76"></canvas>
            <div class="character-title-box">
              ${badge}
              <h3>${ch.name}</h3>
              <p class="character-archetype">${ch.archetype}</p>
            </div>
          </div>
          <p class="character-tagline">${unlocked ? ch.tagline : "Complete previous districts to unlock this courier's story."}</p>
          <div class="character-bike-tag">
            <span class="bike-swatch" style="background:${ch.bikeColor}; border-color:${ch.bikeAccent};"></span>
            <span>${unlocked ? ch.bikeName : "Classified Ride"}</span>
          </div>
        `;

        const canvas = card.querySelector(".gallery-portrait");
        if (canvas) {
          const ctx = canvas.getContext("2d");
          BM.characters.renderPortrait(ctx, ch.id, 76, 76, unlocked ? "deliver" : "idle", 0);
          if (!unlocked) {
            ctx.fillStyle = "rgba(8, 13, 24, 0.72)";
            ctx.fillRect(0, 0, 76, 76);
          }
        }

        grid.appendChild(card);
      });
    }
  }

  BM.UIManager = UIManager;
})();
