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
        deliveryTime: 0,
        startDistance: 0,
        legDistance: 0
      }));
      this.activeIndex = 0;
      this.pickupRadius = 52;
      this.dropoffRadius = 56;
      this.switchRadius = 54;
      this.wrongAttemptsTotal = 0;
      this.lastFeedback = null;
      this.feedbackTimer = 0;
      this.confirmBursts = [];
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

    getAccuracyPercent() {
      const done = this.getCompletedCount();
      const totalAttempts = done + this.wrongAttemptsTotal;
      if (totalAttempts === 0) return 100;
      return Math.round((done / totalAttempts) * 100);
    }

    getRouteEfficiencyPercent() {
      const completed = this.tasks.filter((t) => t.delivered && t.optimalDistance > 0);
      if (completed.length === 0) return 100;
      let sumRatio = 0;
      for (const t of completed) {
        const ratio = Math.min(1.0, t.optimalDistance / Math.max(1, t.legDistance));
        sumRatio += ratio;
      }
      return Math.round((sumRatio / completed.length) * 100);
    }

    computeScoreSummary({
      timeRemaining,
      collisionsCount,
      damageTaken,
      switchesActivated,
      boostWastedCount,
      nearMissCount,
      maxStreak
    }) {
      const completed = this.getCompletedCount();
      const baseScore = completed * 500;
      const timeBonus = Math.round(timeRemaining * 18);
      const accuracyPct = this.getAccuracyPercent();
      const accuracyBonus = Math.max(0, Math.round((accuracyPct / 100) * 400) - this.wrongAttemptsTotal * 100);
      const efficiencyPct = this.getRouteEfficiencyPercent();
      const routeEfficiencyBonus = Math.round((efficiencyPct / 100) * 450);
      const cleanRideBonus = collisionsCount === 0 ? 300 : Math.max(0, 150 - collisionsCount * 40);
      const optionalSwitchBonus = (switchesActivated || 0) * 150;
      const skillBonus = (nearMissCount || 0) * 60 + Math.max(0, (maxStreak || 0) - 1) * 100;
      const collisionPenalties = collisionsCount * 75 + Math.round(damageTaken * 2);
      const wrongDeliveryPenalties = this.wrongAttemptsTotal * 150;
      const wastePenalty = (boostWastedCount || 0) * 40;

      const rawTotal =
        baseScore +
        timeBonus +
        accuracyBonus +
        routeEfficiencyBonus +
        cleanRideBonus +
        optionalSwitchBonus +
        skillBonus -
        collisionPenalties -
        wrongDeliveryPenalties -
        wastePenalty;

      const finalScore = Math.max(100, Math.round(rawTotal));
      let rating = "C";
      if (accuracyPct === 100 && collisionsCount <= 1 && timeRemaining >= 18) rating = "S";
      else if (accuracyPct >= 85 && collisionsCount <= 3) rating = "A";
      else if (accuracyPct >= 70) rating = "B";

      return {
        baseScore,
        timeBonus,
        accuracyPct,
        accuracyBonus,
        efficiencyPct,
        routeEfficiencyBonus,
        cleanRideBonus,
        optionalSwitchBonus,
        skillBonus,
        collisionPenalties,
        wrongDeliveryPenalties,
        wastePenalty,
        finalScore,
        rating
      };
    }

    isAllComplete() {
      return this.tasks.length > 0 && this.tasks.every((t) => t.delivered);
    }

    getActiveTarget() {
      const task = this.getCurrentTask();
      if (!task) return null;
      if (!task.pickedUp) {
        return { kind: "pickup", x: task.pickup.x, y: task.pickup.y, label: task.pickup.label };
      }
      return { kind: "dropoff", x: task.dropoff.x, y: task.dropoff.y, label: task.dropoff.label };
    }

    getDestinationStatusText() {
      const task = this.getCurrentTask();
      if (!task) return "All Deliveries Complete";
      if (!task.pickedUp) {
        return `Pickup: ${task.pickup.label} (${task.packageName})`;
      }
      return `Deliver to: ${task.dropoff.label}`;
    }

    setFeedback(text, kind = "info") {
      this.lastFeedback = { text, kind };
      this.feedbackTimer = 2.4;
    }

    update(dt, player, world) {
      const collectedPickups = [];
      if (this.feedbackTimer > 0) {
        this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
        if (this.feedbackTimer === 0) this.lastFeedback = null;
      }

      for (const b of this.confirmBursts) {
        b.life -= dt;
      }
      this.confirmBursts = this.confirmBursts.filter((b) => b.life > 0);

      // Collect boost pickups automatically on ride-over
      if (world && world.boostPickups) {
        for (const bp of world.boostPickups) {
          if (bp.collected) continue;
          const dist = Math.hypot(player.x - bp.x, player.y - bp.y);
          if (dist <= player.radius + 18) {
            bp.collected = true;
            if (bp.respawnTime) bp.respawnTimer = bp.respawnTime;
            const amount = bp.amount || 35;
            player.boostEnergy = Math.min(player.maxBoostEnergy, player.boostEnergy + amount);
            this.setFeedback(`Boost Energy +${amount}!`, "boost");
            if (BM.audio && BM.audio.playBoostPickup) BM.audio.playBoostPickup();
            collectedPickups.push({ x: bp.x, y: bp.y, amount });
          }
        }
      }
      return collectedPickups;
    }

    getWrongZonesForTask(task) {
      const zones = [];
      if (task && task.wrongDropoffs) {
        for (const w of task.wrongDropoffs) zones.push(w);
      }
      for (const other of this.tasks) {
        if (other !== task && !other.delivered) {
          zones.push(other.dropoff);
        }
      }
      return zones;
    }

    getNearbyPrompt(player, world) {
      const task = this.getCurrentTask();
      if (task) {
        if (!task.pickedUp) {
          const d = Math.hypot(player.x - task.pickup.x, player.y - task.pickup.y);
          if (d <= this.pickupRadius) {
            return { type: "pickup", label: `[E] Collect ${task.packageName}` };
          }
        } else {
          const d = Math.hypot(player.x - task.dropoff.x, player.y - task.dropoff.y);
          if (d <= this.dropoffRadius) {
            return { type: "dropoff", label: `[E] Deliver to ${task.dropoff.label}` };
          }
          for (const wz of this.getWrongZonesForTask(task)) {
            const wd = Math.hypot(player.x - wz.x, player.y - wz.y);
            if (wd <= this.dropoffRadius) {
              return { type: "wrong-dropoff", label: `[E] Drop-off: ${wz.label}` };
            }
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
      if (task) {
        if (!task.pickedUp) {
          const d = Math.hypot(player.x - task.pickup.x, player.y - task.pickup.y);
          if (d <= this.pickupRadius) {
            task.pickedUp = true;
            task.pickupTime = elapsedLevelTime;
            task.startDistance = player.distanceTraveled;
            player.carryingPackage = task.packageName;
            this.setFeedback(`Collected ${task.packageName}! Head to ${task.dropoff.label}.`, "success");
            if (BM.audio && BM.audio.playPickup) BM.audio.playPickup();
            return { action: "pickup", task };
          }
        } else {
          const d = Math.hypot(player.x - task.dropoff.x, player.y - task.dropoff.y);
          if (d <= this.dropoffRadius) {
            task.delivered = true;
            task.deliveryTime = elapsedLevelTime;
            task.legDistance = Math.max(1, player.distanceTraveled - task.startDistance);
            player.carryingPackage = null;
            player.triggerCelebrate();
            this.confirmBursts.push({
              x: task.dropoff.x,
              y: task.dropoff.y,
              life: 1.1,
              maxLife: 1.1,
              label: "DELIVERED!"
            });
            this.activeIndex += 1;
            this.setFeedback(`Delivered to ${task.dropoff.label}!`, "success");
            if (BM.audio && BM.audio.playDelivery) BM.audio.playDelivery();
            return { action: "delivery", task };
          }

          // Reject incorrect dropoff attempts with a clear penalty
          for (const wz of this.getWrongZonesForTask(task)) {
            const wd = Math.hypot(player.x - wz.x, player.y - wz.y);
            if (wd <= this.dropoffRadius) {
              task.wrongAttempts += 1;
              this.wrongAttemptsTotal += 1;
              this.setFeedback(
                `Wrong Drop-off (${wz.label})! Deliver to ${task.dropoff.label}! (-150 pts)`,
                "error"
              );
              if (BM.audio && BM.audio.playError) BM.audio.playError();
              return { action: "wrong_delivery", location: wz.label, penalty: 150 };
            }
          }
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

    render(ctx, time, player) {
      const task = this.getCurrentTask();

      // Render decoy / other dropoff markers subtly so player must read & verify destination
      if (task && task.pickedUp) {
        for (const wz of this.getWrongZonesForTask(task)) {
          this.drawSecondaryDropoff(ctx, wz.x, wz.y, wz.label);
        }
      }

      if (task) {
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
        } else {
          this.drawZoneMarker(
            ctx,
            task.dropoff.x,
            task.dropoff.y,
            this.dropoffRadius,
            "#22c55e",
            `DROP-OFF: ${task.dropoff.label}`,
            time,
            "dropoff"
          );
        }
      }

      // Confirmation burst rings
      for (const b of this.confirmBursts) {
        const t = 1 - b.life / b.maxLife;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.strokeStyle = `rgba(34, 197, 94, ${b.life / b.maxLife})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 28 + t * 48, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(134, 239, 172, ${b.life / b.maxLife})`;
        ctx.font = "bold 16px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.label, 0, -24 - t * 28);
        ctx.restore();
      }

      if (player) {
        this.renderDirectionArrow(ctx, player);
      }
    }

    drawSecondaryDropoff(ctx, x, y, label) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
      ctx.beginPath();
      ctx.arc(0, 0, this.dropoffRadius - 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.beginPath();
      ctx.roundRect(-62, -this.dropoffRadius - 18, 124, 18, 5);
      ctx.fill();
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, 0, -this.dropoffRadius - 5);
      ctx.restore();
    }

    renderDirectionArrow(ctx, player) {
      const target = this.getActiveTarget();
      if (!target) return;
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 75) return;

      const angle = Math.atan2(dy, dx);
      const orbit = 38;
      const ax = player.x + Math.cos(angle) * orbit;
      const ay = player.y + Math.sin(angle) * orbit;

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(angle);
      ctx.fillStyle = target.kind === "pickup" ? "#fbbf24" : "#4ade80";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-5, -6);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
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
      ctx.roundRect(-90, -radius - 26, 180, 20, 6);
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
