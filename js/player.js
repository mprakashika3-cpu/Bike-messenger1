(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  class PlayerBike {
    constructor(opts = {}) {
      this.x = opts.x || 200;
      this.y = opts.y || 200;
      this.angle = opts.angle || 0;
      this.radius = 15;

      this.speed = 0;
      this.vx = 0;
      this.vy = 0;

      this.accelRate = 430;
      this.boostAccelRate = 700;
      this.brakeDecel = 640;
      this.reverseAccel = 210;
      this.rollingFriction = 200;
      this.maxSpeed = 295;
      this.boostMultiplier = 1.48;
      this.reverseMaxSpeed = 95;
      this.baseTurnRate = 3.25;

      this.health = opts.health || 100;
      this.maxHealth = opts.health || 100;
      this.boostEnergy = opts.boostEnergy !== undefined ? opts.boostEnergy : 100;
      this.maxBoostEnergy = opts.maxBoostEnergy !== undefined ? opts.maxBoostEnergy : 100;
      this.boostRegenRate = opts.boostRegenRate !== undefined ? opts.boostRegenRate : 0;
      this.boostDrainRate = 28;
      this.boostUsedTotal = 0;
      this.boostWastedCount = 0;

      this.isBoosting = false;
      this.isBraking = false;
      this.steerInput = 0;
      this.throttleInput = 0;
      this.invulnTimer = 0;
      this.flashTimer = 0;
      this.celebrateTimer = 0;
      this.crashSquash = 0;
      this.distanceTraveled = 0;
      this.wheelPhase = 0;
      this.pedalPhase = 0;
      this.surfaceMultiplier = 1.0;
      this.surfaceLabel = "road";
      this.characterId = opts.characterId || "chintu";

      this.trail = [];
      this.skidMarks = [];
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
      this.boostUsedTotal = 0;
      this.boostWastedCount = 0;
      this.isBoosting = false;
      this.isBraking = false;
      this.invulnTimer = 0;
      this.flashTimer = 0;
      this.celebrateTimer = 0;
      this.crashSquash = 0;
      this.distanceTraveled = 0;
      this.wheelPhase = 0;
      this.pedalPhase = 0;
      this.surfaceMultiplier = 1.0;
      this.surfaceLabel = "road";
      this.trail = [];
      this.skidMarks = [];
    }

    applyDamage(amount, knockX = 0, knockY = 0) {
      if (this.invulnTimer > 0) return false;
      this.health = Math.max(0, this.health - amount);
      this.invulnTimer = 1.05;
      this.flashTimer = 0.45;
      this.crashSquash = 1.0;
      this.speed *= -0.25;
      this.x += knockX;
      this.y += knockY;
      return true;
    }

    triggerCelebrate() {
      this.celebrateTimer = 1.3;
    }

    update(dt, axes, worldBounds) {
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - dt);
      if (this.celebrateTimer > 0) this.celebrateTimer = Math.max(0, this.celebrateTimer - dt);
      if (this.crashSquash > 0) this.crashSquash = Math.max(0, this.crashSquash - dt * 3.5);

      this.throttleInput = axes.throttle;
      this.steerInput = axes.steer;

      const wantsBoost = axes.boost && this.boostEnergy > 0.5;
      const wasBoosting = this.isBoosting;
      this.isBoosting = wantsBoost && (axes.throttle >= 0 || this.speed > 20);

      if (this.isBoosting) {
        const drain = this.boostDrainRate * dt;
        this.boostEnergy = Math.max(0, this.boostEnergy - drain);
        this.boostUsedTotal += drain;
        if (!wasBoosting && Math.abs(this.speed) < 35 && axes.throttle <= 0) {
          this.boostWastedCount += 1;
        }
      } else if (this.boostRegenRate > 0) {
        this.boostEnergy = Math.min(this.maxBoostEnergy, this.boostEnergy + this.boostRegenRate * dt);
      }

      const effectiveMax =
        this.maxSpeed * this.surfaceMultiplier * (this.isBoosting ? this.boostMultiplier : 1);

      this.isBraking = false;

      if (axes.throttle > 0 || this.isBoosting) {
        const accel = this.isBoosting ? this.boostAccelRate : this.accelRate;
        this.speed += accel * this.surfaceMultiplier * dt;
        if (this.speed > effectiveMax) {
          this.speed = Math.max(effectiveMax, this.speed - 360 * dt);
        }
      } else if (axes.throttle < 0) {
        if (this.speed > 12) {
          this.isBraking = true;
          this.speed = Math.max(0, this.speed - this.brakeDecel * dt);
        } else {
          this.speed -= this.reverseAccel * dt;
          if (this.speed < -this.reverseMaxSpeed) {
            this.speed = -this.reverseMaxSpeed;
          }
        }
      } else {
        // Natural rolling friction + surface drag
        const drag = this.rollingFriction * (2 - this.surfaceMultiplier * 0.85) * dt;
        if (Math.abs(this.speed) <= drag) {
          this.speed = 0;
        } else {
          this.speed -= Math.sign(this.speed) * drag;
        }
      }

      // Speed-dependent steering: snappy around mid-speed, stable at boost speed
      const speedAbs = Math.abs(this.speed);
      const speedFactor =
        speedAbs < 15 ? 0.35 : Math.min(1.05, 0.45 + (speedAbs / this.maxSpeed) * 0.65);
      const reverseDir = this.speed < -5 ? -1 : 1;
      const highSpeedDamp = speedAbs > this.maxSpeed ? 0.85 : 1.0;

      this.angle += axes.steer * this.baseTurnRate * speedFactor * highSpeedDamp * reverseDir * dt;

      // Momentum blending so turns carve smoothly rather than snapping sideways
      const targetVx = Math.cos(this.angle) * this.speed;
      const targetVy = Math.sin(this.angle) * this.speed;
      const grip = Math.min(1, dt * (this.isBraking ? 9 : 13));
      this.vx += (targetVx - this.vx) * grip;
      this.vy += (targetVy - this.vy) * grip;

      const prevX = this.x;
      const prevY = this.y;
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (worldBounds) {
        if (this.x < this.radius) {
          this.x = this.radius;
          this.speed *= 0.4;
        } else if (this.x > worldBounds.width - this.radius) {
          this.x = worldBounds.width - this.radius;
          this.speed *= 0.4;
        }
        if (this.y < this.radius) {
          this.y = this.radius;
          this.speed *= 0.4;
        } else if (this.y > worldBounds.height - this.radius) {
          this.y = worldBounds.height - this.radius;
          this.speed *= 0.4;
        }
      }

      const stepDist = Math.hypot(this.x - prevX, this.y - prevY);
      this.distanceTraveled += stepDist;
      this.wheelPhase += stepDist * 0.16;
      if (axes.throttle > 0 || this.isBoosting) {
        this.pedalPhase += dt * (this.isBoosting ? 18 : 11);
      }

      // Update boost trail & braking skid marks
      if (this.isBoosting && stepDist > 0.5) {
        this.trail.push({ x: this.x, y: this.y, life: 0.35, maxLife: 0.35 });
      }
      if (this.isBraking && speedAbs > 65) {
        this.skidMarks.push({
          x: this.x - Math.cos(this.angle) * 10,
          y: this.y - Math.sin(this.angle) * 10,
          angle: this.angle,
          life: 1.4
        });
      }

      this.trail.forEach((p) => (p.life -= dt));
      this.trail = this.trail.filter((p) => p.life > 0);
      this.skidMarks.forEach((s) => (s.life -= dt));
      this.skidMarks = this.skidMarks.filter((s) => s.life > 0);
    }

    getSpeedKmh() {
      return Math.round(Math.abs(this.speed) * 0.16);
    }

    render(ctx) {
      // Skid marks underneath
      for (const s of this.skidMarks) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.fillStyle = `rgba(15, 23, 42, ${Math.min(0.45, s.life * 0.35)})`;
        ctx.fillRect(-5, -2.5, 10, 5);
        ctx.restore();
      }

      // Boost trail
      for (const t of this.trail) {
        const alpha = (t.life / t.maxLife) * 0.55;
        ctx.fillStyle = `rgba(56, 189, 248, ${alpha})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 7 * (t.life / t.maxLife) + 2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (BM.characters && BM.characters.renderPlayerOnBike) {
        BM.characters.renderPlayerOnBike(ctx, this);
        return;
      }

      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  BM.PlayerBike = PlayerBike;
})();
