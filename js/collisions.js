(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function circleVsRect(cx, cy, r, rect) {
    const closestX = clamp(cx, rect.x, rect.x + rect.w);
    const closestY = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - closestX;
    const dy = cy - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq >= r * r) return null;

    const dist = Math.sqrt(distSq);
    if (dist > 0.0001) {
      return {
        nx: dx / dist,
        ny: dy / dist,
        overlap: r - dist
      };
    }

    // Center inside rectangle: push out along nearest edge
    const leftPen = cx - rect.x;
    const rightPen = rect.x + rect.w - cx;
    const topPen = cy - rect.y;
    const bottomPen = rect.y + rect.h - cy;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

    if (minPen === leftPen) return { nx: -1, ny: 0, overlap: r + leftPen };
    if (minPen === rightPen) return { nx: 1, ny: 0, overlap: r + rightPen };
    if (minPen === topPen) return { nx: 0, ny: -1, overlap: r + topPen };
    return { nx: 0, ny: 1, overlap: r + bottomPen };
  }

  function circleVsCircle(ax, ay, ar, bx, by, br) {
    const dx = ax - bx;
    const dy = ay - by;
    const minDist = ar + br;
    const distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist) return null;
    const dist = Math.sqrt(distSq) || 0.001;
    return {
      nx: dx / dist,
      ny: dy / dist,
      overlap: minDist - dist
    };
  }

  function resolveWorldCollisions(player, world) {
    const events = [];
    const impactSpeed = Math.abs(player.speed);

    // Buildings
    for (const b of world.buildings) {
      const hit = circleVsRect(player.x, player.y, player.radius, b);
      if (hit) {
        player.x += hit.nx * hit.overlap;
        player.y += hit.ny * hit.overlap;
        const speedDot = player.vx * hit.nx + player.vy * hit.ny;
        if (speedDot < 0) {
          player.vx -= hit.nx * speedDot * 1.1;
          player.vy -= hit.ny * speedDot * 1.1;
          player.speed *= 0.48;
        }
        if (impactSpeed > 155) {
          events.push({ type: "building", damage: 8, nx: hit.nx, ny: hit.ny });
        }
      }
    }

    // Closed roadblocks
    for (const rb of world.roadblocks) {
      if (rb.opened) continue;
      const hit = circleVsRect(player.x, player.y, player.radius, rb);
      if (hit) {
        player.x += hit.nx * hit.overlap;
        player.y += hit.ny * hit.overlap;
        player.speed *= -0.25;
        if (impactSpeed > 50) {
          events.push({ type: "roadblock", damage: 14, nx: hit.nx, ny: hit.ny });
        }
      }
    }

    // Moving barriers
    for (const mb of world.movingBarriers) {
      const hit = circleVsRect(player.x, player.y, player.radius, mb);
      if (hit) {
        player.x += hit.nx * (hit.overlap + 4);
        player.y += hit.ny * (hit.overlap + 4);
        events.push({ type: "barrier", damage: 18, nx: hit.nx, ny: hit.ny });
      }
    }

    // Trees
    for (const t of world.trees) {
      const trunkRadius = (t.r || 16) * 0.52;
      const hit = circleVsCircle(player.x, player.y, player.radius, t.x, t.y, trunkRadius);
      if (hit) {
        player.x += hit.nx * hit.overlap;
        player.y += hit.ny * hit.overlap;
        player.speed *= 0.55;
        if (impactSpeed > 130) {
          events.push({ type: "tree", damage: 7, nx: hit.nx, ny: hit.ny });
        }
      }
    }

    return events;
  }

  function resolveTrafficCollisions(player, trafficManager) {
    if (!trafficManager) return [];
    const events = [];

    for (const v of trafficManager.vehicles) {
      const vRect = v.getBoundingRect();
      const hit = circleVsRect(player.x, player.y, player.radius, vRect);
      if (hit) {
        player.x += hit.nx * (hit.overlap + 6);
        player.y += hit.ny * (hit.overlap + 6);
        events.push({ type: "vehicle", damage: 22, nx: hit.nx, ny: hit.ny });
      }
    }

    for (const p of trafficManager.pedestrians) {
      const hit = circleVsCircle(player.x, player.y, player.radius, p.x, p.y, p.radius);
      if (hit) {
        player.x += hit.nx * (hit.overlap + 4);
        player.y += hit.ny * (hit.overlap + 4);
        events.push({ type: "pedestrian", damage: 14, nx: hit.nx, ny: hit.ny });
      }
    }

    return events;
  }

  BM.collisions = {
    circleVsRect,
    circleVsCircle,
    resolveWorldCollisions,
    resolveTrafficCollisions
  };
})();
