(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  function bootstrap() {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas || !BM.GameEngine) return;

    const engine = new BM.GameEngine(canvas);
    BM.engine = engine;
    engine.init();
  }

  window.addEventListener("DOMContentLoaded", bootstrap);
})();
