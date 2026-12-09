(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  function bootstrap() {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas || !BM.GameEngine) return;

    const engine = new BM.GameEngine(canvas);
    BM.engine = engine;

    if (BM.UIManager) {
      const ui = new BM.UIManager(engine);
      engine.attachUI(ui);
    }

    engine.init();
  }

  window.addEventListener("DOMContentLoaded", bootstrap);
})();
