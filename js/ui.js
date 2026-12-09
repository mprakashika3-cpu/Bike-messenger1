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
    }
  }

  BM.UIManager = UIManager;
})();
