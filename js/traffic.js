(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  class TrafficVehicle {
    constructor(cfg) {
      this.path = cfg.path || [{ x: 100, y: 100 }, { x: 400, y: 100 }];
      this.loop = cfg.loop !== false;
      this.targetIdx = 1 % this.path.length;
      this.direction = 1;
      this.x = this.path[0].x;
      this.y = this.path[0].y;
      this.speed = cfg.speed || 130;
      this.currentSpeed = this.speed;
      this.width = cfg.width || 46;
      this.height = cfg.height || 24;
      this.color = cfg.color || "#3b82f6";
      this.type = cfg.type || "sedan";
      this.angle = 0;
      this.stoppedAtLight = false;
      this.trafficLightId = cfg.trafficLightId || null;

      if (this.path.length > 1) {
        this.angle = Math.atan2(this.path[1].y - this.path[0].y, this.path[1].x - this.path[0].x);
      }
    }

    getBoundingRect() {
      const horiz = Math.abs(Math.cos(this.angle)) >= Math.abs(Math.sin(this.angle));
      const w = horiz ? this.width : this.height;
      const h = horiz ? this.height : this.width;
      return {
        x: this.x - w / 2,
        y: this.y - h / 2,
        w,
        h
      };
    }

    update(dt, trafficLights) {
      if (this.path.length < 2) return;

      let shouldStop = false;
      if (this.trafficLightId && trafficLights) {
        const tl = trafficLights.find((l) => l.id === this.trafficLightId);
        if (tl && tl.state === "red") {
          const distToLight = Math.hypot(tl.x - this.x, tl.y - this.y);
          if (distToLight < 110 && distToLight > 28) {
            shouldStop = true;
          }
        }
      }

      this.stoppedAtLight = shouldStop;
      const targetSpd = shouldStop ? 0 : this.speed;
      this.currentSpeed += (targetSpd - this.currentSpeed) * Math.min(1, dt * 6);

      if (this.currentSpeed < 2) return;

      const target = this.path[this.targetIdx];
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= this.currentSpeed * dt + 2) {
        this.x = target.x;
        this.y = target.y;
        if (this.loop) {
          this.targetIdx = (this.targetIdx + 1) % this.path.length;
        } else {
          if (this.targetIdx === this.path.length - 1) this.direction = -1;
          else if (this.targetIdx === 0) this.direction = 1;
          this.targetIdx += this.direction;
        }
      } else {
        this.angle = Math.atan2(dy, dx);
        this.x += (dx / dist) * this.currentSpeed * dt;
        this.y += (dy / dist) * this.currentSpeed * dt;
      }
    }

    render(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);

      // Shadow
      ctx.fillStyle = "rgba(2, 6, 23, 0.4)";
      ctx.beginPath();
      ctx.roundRect(-this.width / 2 + 3, -this.height / 2 + 3, this.width, this.height, 6);
      ctx.fill();

      // Car body
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.roundRect(-this.width / 2, -this.height / 2, this.width, this.height, 6);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Roof & windshield
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(-this.width * 0.12, -this.height * 0.36, this.width * 0.42, this.height * 0.72, 3);
      ctx.fill();

      ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
      ctx.beginPath();
      ctx.roundRect(-this.width * 0.24, -this.height * 0.34, this.width * 0.34, this.height * 0.68, 3);
      ctx.fill();

      // Headlights
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(this.width / 2 - 3, -this.height * 0.36, 3, 4);
      ctx.fillRect(this.width / 2 - 3, this.height * 0.36 - 4, 3, 4);

      // Brake lights when stopped
      if (this.stoppedAtLight) {
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(-this.width / 2, -this.height * 0.36, 3, 5);
        ctx.fillRect(-this.width / 2, this.height * 0.36 - 5, 3, 5);
      }

      ctx.restore();
    }
  }

  class Pedestrian {
    constructor(cfg) {
      this.path = cfg.path || [{ x: 100, y: 100 }, { x: 200, y: 100 }];
      this.targetIdx = 1 % this.path.length;
      this.direction = 1;
      this.x = this.path[0].x;
      this.y = this.path[0].y;
      this.speed = cfg.speed || 46;
      this.radius = 9;
      this.shirtColor = cfg.color || "#ec4899";
      this.angle = 0;
      this.walkPhase = Math.random() * Math.PI * 2;
    }

    update(dt) {
      if (this.path.length < 2) return;
      this.walkPhase += dt * 9;

      const target = this.path[this.targetIdx];
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= this.speed * dt + 1.5) {
        this.x = target.x;
        this.y = target.y;
        if (this.targetIdx === this.path.length - 1) this.direction = -1;
        else if (this.targetIdx === 0) this.direction = 1;
        this.targetIdx += this.direction;
      } else {
        this.angle = Math.atan2(dy, dx);
        this.x += (dx / dist) * this.speed * dt;
        this.y += (dy / dist) * this.speed * dt;
      }
    }

    render(ctx) {
      const swing = Math.sin(this.walkPhase) * 3.2;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);

      // Shadow
      ctx.fillStyle = "rgba(2, 6, 23, 0.35)";
      ctx.beginPath();
      ctx.arc(1, 2, 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Swinging hands
      ctx.fillStyle = "#fcd3a8";
      ctx.beginPath();
      ctx.arc(swing, -7, 2.6, 0, Math.PI * 2);
      ctx.arc(-swing, 7, 2.6, 0, Math.PI * 2);
      ctx.fill();

      // Shoulders
      ctx.fillStyle = this.shirtColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.fillStyle = "#fcd3a8";
      ctx.beginPath();
      ctx.arc(1, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(0, 0, 4.8, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();

      ctx.restore();
    }
  }

  class TrafficManager {
    constructor(trafficConfig = {}) {
      this.vehicles = (trafficConfig.vehicles || []).map((v) => new TrafficVehicle(v));
      this.pedestrians = (trafficConfig.pedestrians || []).map((p) => new Pedestrian(p));
    }

    update(dt, world) {
      // Update traffic light cycles unless locked by an active switch
      if (world && world.trafficLights) {
        for (const tl of world.trafficLights) {
          if (tl.lockedBySwitch) continue;
          tl.timer += dt;
          const period = tl.period || 4.5;
          if (tl.timer >= period) {
            tl.timer = 0;
            tl.state = tl.state === "green" ? "red" : "green";
          }
        }
      }

      // Update moving barriers
      if (world && world.movingBarriers) {
        for (const mb of world.movingBarriers) {
          mb.phase += dt * (mb.speed || 1.6);
          const offset = Math.sin(mb.phase) * (mb.range || 70);
          if (mb.axis === "y") {
            mb.y = mb.baseY + offset;
          } else {
            mb.x = mb.baseX + offset;
          }
        }
      }

      // Update boost pickup respawns
      if (world && world.boostPickups) {
        for (const bp of world.boostPickups) {
          if (bp.collected && bp.respawnTime) {
            bp.respawnTimer -= dt;
            if (bp.respawnTimer <= 0) {
              bp.collected = false;
            }
          }
        }
      }

      const lights = world ? world.trafficLights : null;
      for (const v of this.vehicles) {
        v.update(dt, lights);
      }
      for (const p of this.pedestrians) {
        p.update(dt);
      }
    }

    render(ctx) {
      for (const p of this.pedestrians) {
        p.render(ctx);
      }
      for (const v of this.vehicles) {
        v.render(ctx);
      }
    }
  }

  BM.TrafficVehicle = TrafficVehicle;
  BM.Pedestrian = Pedestrian;
  BM.TrafficManager = TrafficManager;
})();
