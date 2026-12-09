(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  class DeliveryManager {
    constructor(deliveriesConfig = []) {
      this.tasks = deliveriesConfig.map((d, idx) => ({
        ...d,
        index: idx,
        pickedUp: false,
        delivered: false,
        wrongAttempts: 0,
        pickupTime: 0,
        startDistance: 0
      }));
      this.activeIndex = 0;
      this.pickupRadius = 52;
      this.dropoffRadius = 54;
      this.switchRadius = 54;
      this.lastFeedback = null;
      this.feedbackTimer = 0;
    }

    getCurrentTask() {
      return this.tasks[this.activeIndex] || null;
    }

    getCompletedCount() {
      return this.tasks.filter((t) => t.delivered).length;
    }

    getTotalCount() {
      return this.tasks.length;
    }

    isAllComplete() {
      return this.tasks.length > 0 && this.tasks.every((t) => t.delivered);
    }

    setFeedback(text, kind = "info") {
      this.lastFeedback = { text, kind };
      this.feedbackTimer = 2.2;
    }

    update(dt, player, world) {
      if (this.feedbackTimer > 0) {
        this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
        if (this.feedbackTimer === 0) this.lastFeedback = null;
      }

      // Collect boost pickups automatically on ride-over
      if (world && world.boostPickups) {
        for (const bp of world.boostPickups) {
          if (bp.collected) continue;
          const dist = Math.hypot(player.x - bp.x, player.y - bp.y);
          if (dist <= player.radius + 18) {
            bp.collected = true;
            if (bp.respawnTime) bp.respawnTimer = bp.respawnTime;
            player.boostEnergy = Math.min(
              player.maxBoostEnergy,
              player.boostEnergy + (bp.amount || 35)
            );
            this.setFeedback("Boost Energy +35!", "boost");
            if (BM.audio && BM.audio.playBoostPickup) BM.audio.playBoostPickup();
          }
        }
      }
    }

    getNearbyPrompt(player, world) {
      const task = this.getCurrentTask();
      if (task) {
        if (!task.pickedUp) {
          const d = Math.hypot(player.x - task.pickup.x, player.y - task.pickup.y);
          if (d <= this.pickupRadius) {
            return { type: "pickup", label: `[E] Collect ${task.packageName}` };
          }
        }
      }

      if (world && world.switches) {
        for (const sw of world.switches) {
          const d = Math.hypot(player.x - sw.x, player.y - sw.y);
          if (d <= this.switchRadius) {
            return {
              type: "switch",
              target: sw,
              label: `[E] ${sw.active ? "Reset" : "Activate"} ${sw.label || "Switch"}`
            };
          }
        }
      }

      return null;
    }

    tryInteract(player, world, elapsedLevelTime) {
      const task = this.getCurrentTask();
      if (task && !task.pickedUp) {
        const d = Math.hypot(player.x - task.pickup.x, player.y - task.pickup.y);
        if (d <= this.pickupRadius) {
          task.pickedUp = true;
          task.pickupTime = elapsedLevelTime;
          task.startDistance = player.distanceTraveled;
          player.carryingPackage = task.packageName;
          this.setFeedback(`Picked up: ${task.packageName}!`, "success");
          if (BM.audio && BM.audio.playPickup) BM.audio.playPickup();
          return { action: "pickup", task };
        }
      }

      if (world && world.switches) {
        for (const sw of world.switches) {
          const d = Math.hypot(player.x - sw.x, player.y - sw.y);
          if (d <= this.switchRadius) {
            this.activateSwitch(sw, world);
            return { action: "switch", switchObj: sw };
          }
        }
      }

      return null;
    }

    activateSwitch(sw, world) {
      sw.active = !sw.active;
      if (sw.targetRoadblockId && world.roadblocks) {
        for (const rb of world.roadblocks) {
          if (rb.id === sw.targetRoadblockId) {
            rb.opened = sw.active;
          }
        }
      }
      if (sw.targetTrafficLightId && world.trafficLights) {
        for (const tl of world.trafficLights) {
          if (tl.id === sw.targetTrafficLightId) {
            tl.lockedBySwitch = sw.active;
            tl.state = sw.active ? sw.forcedState || "red" : "green";
          }
        }
      }
      this.setFeedback(
        sw.active ? `${sw.label || "Switch"} Activated!` : `${sw.label || "Switch"} Reset`,
        "info"
      );
      if (BM.audio && BM.audio.playSwitch) BM.audio.playSwitch();
    }

    render(ctx, time) {
      const task = this.getCurrentTask();
      if (!task) return;

      if (!task.pickedUp) {
        this.drawZoneMarker(
          ctx,
          task.pickup.x,
          task.pickup.y,
          this.pickupRadius,
          "#f59e0b",
          `PICKUP: ${task.pickup.label}`,
          time,
          "package"
        );
      }
    }

    drawZoneMarker(ctx, x, y, radius, color, label, time, iconType) {
      const pulse = 1 + Math.sin(time * 5) * 0.08;
      ctx.save();
      ctx.translate(x, y);

      ctx.fillStyle = color === "#f59e0b" ? "rgba(245, 158, 11, 0.16)" : "rgba(34, 197, 94, 0.16)";
      ctx.beginPath();
      ctx.arc(0, 0, radius * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = -time * 28;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (iconType === "package") {
        // Parcel crate icon
        ctx.fillStyle = "#f59e0b";
        ctx.strokeStyle = "#fef3c7";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-12, -12, 24, 24, 4);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(12, 0);
        ctx.moveTo(0, -12);
        ctx.lineTo(0, 12);
        ctx.stroke();
      } else if (iconType === "dropoff") {
        // Target flag/check ring
        ctx.fillStyle = "#22c55e";
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#052e16";
        ctx.font = "bold 14px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("✓", 0, 5);
      }

      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(-78, -radius - 26, 156, 20, 6);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, 0, -radius - 12);

      ctx.restore();
    }
  }

  BM.DeliveryManager = DeliveryManager;
})();
