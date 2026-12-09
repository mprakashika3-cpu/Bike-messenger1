(function () {
  "use strict";

  window.BikeMessenger = window.BikeMessenger || {};

  function bootstrap() {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#141b2d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 36px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Bike Messenger: City Rush", canvas.width / 2, canvas.height / 2);
  }

  window.addEventListener("DOMContentLoaded", bootstrap);
})();
