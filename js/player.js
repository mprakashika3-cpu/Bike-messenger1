(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  class PlayerBike {
    constructor(opts = {}) {
      this.x = opts.x || 200;
      this.y = opts.y || 200;
      this.angle = opts.angle || 0;
      this.radius = 16;

      this.speed = 0;
      this.vx = 0;
      this.vy = 0;

      this.maxSpeed = 290;
      this.boostMultiplier = 1.48;
      this.reverseMaxSpeed = 95;

      this.health = opts.health || 100;
      this.maxHealth = opts.health || 100;
      this.boostEnergy = opts.boostEnergy !== undefined ? opts.boostEnergy : 100;
      this.maxBoostEnergy = opts.maxBoostEnergy !== undefined ? opts.maxBoostEnergy : 100;
      this.boostRegenRate = opts.boostRegenRate !== undefined ? opts.boostRegenRate : 0;

      this.isBoosting = false;
      this.isBraking = false;
      this.steerInput = 0;
      this.throttleInput = 0;
      this.invulnTimer = 0;
      this.flashTimer = 0;
      this.distanceTraveled = 0;
      this.wheelPhase = 0;
      this.pedalPhase = 0;
      this.surfaceMultiplier = 1.0;
      this.characterId = opts.characterId || "chintu";

      this.trail = [];
    }

    reset(spawn = {}) {
      this.x = spawn.x || 200;
      this.y = spawn.y || 200;
      this.angle = spawn.angle || 0;
      this.speed = 0;
      this.vx = 0;
      this.vy = 0;
      this.health = this.maxHealth;
      this.boostEnergy = this.maxBoostEnergy;
      this.isBoosting = false;
      this.isBraking = false;
      this.invulnTimer = 0;
      this.flashTimer = 0;
      this.distanceTraveled = 0;
      this.trail = [];
    }

    update(dt, axes, worldBounds) {
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - dt);

      this.throttleInput = axes.throttle;
      this.steerInput = axes.steer;

      const baseSpeed = 220;
      this.speed = axes.throttle * baseSpeed;
      this.angle += axes.steer * 2.8 * dt;

      this.vx = Math.cos(this.angle) * this.speed;
      this.vy = Math.sin(this.angle) * this.speed;

      const prevX = this.x;
      const prevY = this.y;
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (worldBounds) {
        this.x = Math.max(this.radius, Math.min(worldBounds.width - this.radius, this.x));
        this.y = Math.max(this.radius, Math.min(worldBounds.height - this.radius, this.y));
      }

      const stepDist = Math.hypot(this.x - prevX, this.y - prevY);
      this.distanceTraveled += stepDist;
      this.wheelPhase += stepDist * 0.12;
    }

    getSpeedKmh() {
      return Math.round(Math.abs(this.speed) * 0.14);
    }

    render(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);

      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(8, 0, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  BM.PlayerBike = PlayerBike;
})();
