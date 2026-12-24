(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  class CityWorld {
    constructor(levelConfig) {
      this.config = levelConfig;
      this.width = levelConfig.width || 1600;
      this.height = levelConfig.height || 1000;
      this.roads = levelConfig.roads || [];
      this.alleys = levelConfig.alleys || [];
      this.buildings = levelConfig.buildings || [];
      this.trees = levelConfig.trees || [];
      this.streetlights = levelConfig.streetlights || [];
      this.roadblocks = (levelConfig.roadblocks || []).map((b) => ({ ...b }));
      this.constructionZones = levelConfig.constructionZones || [];
      this.movingBarriers = (levelConfig.movingBarriers || []).map((mb) => ({
        ...mb,
        x: mb.baseX,
        y: mb.baseY,
        phase: mb.phase || 0
      }));
      this.switches = (levelConfig.switches || []).map((sw) => ({
        ...sw,
        active: Boolean(sw.initialActive)
      }));
      this.trafficLights = (levelConfig.trafficLights || []).map((tl) => ({
        ...tl,
        timer: tl.offset || 0,
        state: tl.initialState || "green"
      }));
      this.boostPickups = (levelConfig.boostPickups || []).map((bp) => ({
        ...bp,
        collected: false,
        respawnTimer: 0
      }));
    }

    getSurfaceAt(x, y, headingAngle) {
      for (const cz of this.constructionZones) {
        if (pointInRect(x, y, cz)) {
          return { multiplier: 0.56, label: "construction", oneWayPenalty: false };
        }
      }
      for (const alley of this.alleys) {
        if (pointInRect(x, y, alley)) {
          return { multiplier: 0.9, label: "alley", oneWayPenalty: false };
        }
      }
      for (const road of this.roads) {
        if (pointInRect(x, y, road)) {
          let oneWayPenalty = false;
          if (road.oneWay) {
            const vx = Math.cos(headingAngle);
            const vy = Math.sin(headingAngle);
            const dot = vx * road.oneWay.dx + vy * road.oneWay.dy;
            if (dot < -0.35) {
              oneWayPenalty = true;
            }
          }
          return {
            multiplier: oneWayPenalty ? 0.62 : 1.0,
            label: oneWayPenalty ? "wrong-way" : "road",
            oneWayPenalty
          };
        }
      }
      return { multiplier: 0.78, label: "sidewalk", oneWayPenalty: false };
    }

    render(ctx, camera, time) {
      const viewX = camera.x;
      const viewY = camera.y;
      const viewW = camera.width;
      const viewH = camera.height;

      // Sidewalk / city ground base
      ctx.fillStyle = "#334155";
      ctx.fillRect(0, 0, this.width, this.height);

      // Subtle sidewalk paving grid
      ctx.strokeStyle = "rgba(148, 163, 184, 0.1)";
      ctx.lineWidth = 1;
      const startGX = Math.floor(viewX / 48) * 48;
      const endGX = Math.min(this.width, viewX + viewW + 48);
      const startGY = Math.floor(viewY / 48) * 48;
      const endGY = Math.min(this.height, viewY + viewH + 48);

      for (let gx = startGX; gx <= endGX; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, startGY);
        ctx.lineTo(gx, endGY);
        ctx.stroke();
      }
      for (let gy = startGY; gy <= endGY; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(startGX, gy);
        ctx.lineTo(endGX, gy);
        ctx.stroke();
      }

      // Alleys / shortcuts
      for (const alley of this.alleys) {
        ctx.fillStyle = "#475569";
        ctx.fillRect(alley.x, alley.y, alley.w, alley.h);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.strokeRect(alley.x + 2, alley.y + 2, alley.w - 4, alley.h - 4);
        ctx.setLineDash([]);

        if (alley.label) {
          ctx.fillStyle = "rgba(125, 211, 252, 0.78)";
          ctx.font = "bold 11px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(alley.label, alley.x + alley.w / 2, alley.y + alley.h / 2 + 4);
        }
      }

      // Roads (curb border + asphalt)
      for (const road of this.roads) {
        ctx.fillStyle = "#64748b";
        ctx.fillRect(road.x - 4, road.y - 4, road.w + 8, road.h + 8);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(road.x, road.y, road.w, road.h);
      }

      // Road lane markings & one-way arrows
      for (const road of this.roads) {
        const isHorizontal = road.w >= road.h;
        ctx.strokeStyle = road.oneWay ? "rgba(56, 189, 248, 0.45)" : "rgba(250, 204, 21, 0.55)";
        ctx.lineWidth = 3;
        ctx.setLineDash([18, 16]);
        ctx.beginPath();
        if (isHorizontal) {
          ctx.moveTo(road.x + 12, road.y + road.h / 2);
          ctx.lineTo(road.x + road.w - 12, road.y + road.h / 2);
        } else {
          ctx.moveTo(road.x + road.w / 2, road.y + 12);
          ctx.lineTo(road.x + road.w / 2, road.y + road.h - 12);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        if (road.oneWay) {
          this.drawOneWayArrows(ctx, road);
        }
      }

      // Construction zones
      for (const cz of this.constructionZones) {
        ctx.fillStyle = "rgba(245, 158, 11, 0.25)";
        ctx.fillRect(cz.x, cz.y, cz.w, cz.h);
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 2;
        ctx.strokeRect(cz.x, cz.y, cz.w, cz.h);
        ctx.fillStyle = "#fbbf24";
        ctx.font = "bold 11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("WORK ZONE", cz.x + cz.w / 2, cz.y + cz.h / 2 + 4);
      }

      // Roadblocks (some toggleable by switch!)
      for (const rb of this.roadblocks) {
        if (rb.opened) continue;
        ctx.fillStyle = "#b91c1c";
        ctx.fillRect(rb.x, rb.y, rb.w, rb.h);
        ctx.fillStyle = "#fef08a";
        const stripeStep = 14;
        for (let sx = rb.x; sx < rb.x + rb.w; sx += stripeStep) {
          ctx.fillRect(sx, rb.y + 2, Math.min(6, rb.x + rb.w - sx), rb.h - 4);
        }
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2;
        ctx.strokeRect(rb.x, rb.y, rb.w, rb.h);
      }

      // Moving barriers
      for (const mb of this.movingBarriers) {
        ctx.fillStyle = "#f97316";
        ctx.fillRect(mb.x, mb.y, mb.w, mb.h);
        ctx.strokeStyle = "#fff7ed";
        ctx.lineWidth = 2;
        ctx.strokeRect(mb.x, mb.y, mb.w, mb.h);
      }

      // Boost pickups
      for (const bp of this.boostPickups) {
        if (bp.collected) continue;
        const pulse = 1 + Math.sin(time * 6) * 0.14;
        ctx.save();
        ctx.translate(bp.x, bp.y);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(2, -10);
        ctx.lineTo(-6, 1);
        ctx.lineTo(0, 1);
        ctx.lineTo(-2, 10);
        ctx.lineTo(6, -1);
        ctx.lineTo(0, -1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Environmental switches
      for (const sw of this.switches) {
        const pulse = Math.sin(time * 5) * 3;
        ctx.save();
        ctx.translate(sw.x, sw.y);
        ctx.strokeStyle = sw.active ? "#22c55e" : "#f59e0b";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 18 + pulse, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = sw.active ? "#22c55e" : "#f59e0b";
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 10px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(sw.label || "SWITCH", 0, -24);
        ctx.restore();
      }

      // Traffic lights
      for (const tl of this.trafficLights) {
        ctx.save();
        ctx.translate(tl.x, tl.y);
        ctx.fillStyle = "#020617";
        ctx.beginPath();
        ctx.roundRect(-10, -20, 20, 40, 5);
        ctx.fill();
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = tl.state === "red" ? "#ef4444" : "#450a0a";
        ctx.beginPath();
        ctx.arc(0, -9, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = tl.state === "green" ? "#22c55e" : "#052e16";
        ctx.beginPath();
        ctx.arc(0, 9, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Buildings with roof depth & labels
      for (const b of this.buildings) {
        // Drop shadow
        ctx.fillStyle = "rgba(2, 6, 23, 0.35)";
        ctx.fillRect(b.x + 6, b.y + 6, b.w, b.h);

        ctx.fillStyle = b.color || "#475569";
        ctx.fillRect(b.x, b.y, b.w, b.h);

        // Roof inset
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(b.x + 8, b.y + 8, Math.max(8, b.w - 16), Math.max(8, b.h - 16));

        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x, b.y, b.w, b.h);

        if (b.label) {
          ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
          ctx.font = "bold 12px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 4);
        }
      }

      // Trees
      for (const t of this.trees) {
        ctx.fillStyle = "rgba(2, 6, 23, 0.3)";
        ctx.beginPath();
        ctx.arc(t.x + 4, t.y + 4, t.r || 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#15803d";
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r || 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#22c55e";
        ctx.beginPath();
        ctx.arc(t.x - 3, t.y - 3, (t.r || 16) * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }

      // Streetlights
      for (const sl of this.streetlights) {
        ctx.fillStyle = "rgba(253, 224, 71, 0.14)";
        ctx.beginPath();
        ctx.arc(sl.x, sl.y, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.arc(sl.x, sl.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawOneWayArrows(ctx, road) {
      const { dx, dy } = road.oneWay;
      const angle = Math.atan2(dy, dx);
      const count = Math.max(2, Math.floor(Math.max(road.w, road.h) / 140));
      ctx.save();
      ctx.fillStyle = "rgba(56, 189, 248, 0.72)";
      for (let i = 1; i <= count; i++) {
        const t = i / (count + 1);
        const ax = road.w >= road.h ? road.x + road.w * t : road.x + road.w / 2;
        const ay = road.h > road.w ? road.y + road.h * t : road.y + road.h / 2;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, -7);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  const LEVELS = [
    {
      id: 1,
      title: "First Delivery",
      difficulty: "Easy",
      characterId: "chintu",
      width: 1400,
      height: 920,
      timeLimit: 95,
      maxHealth: 100,
      maxBoost: 100,
      boostRegenRate: 18,
      spawn: { x: 140, y: 200, angle: 0 },
      brief:
        "Welcome to Sunny Suburbs! Ride Chintu's red BMX to the Parcel Hub, grab the warm croissant box, avoid the decoy shop, and deliver it to Maple Cafe.",
      tutorialSteps: [
        "Hold W or Up Arrow to pedal forward; S / Down to brake.",
        "Use A / D or Left / Right Arrows to steer smoothly around blocks.",
        "Hold SPACE for a quick speed boost!",
        "Stop near the yellow PICKUP zone and press E to collect your parcel.",
        "Follow the GPS arrow to Maple Cafe and press E to deliver!"
      ],
      roads: [
        { x: 60, y: 150, w: 1280, h: 100 },
        { x: 60, y: 450, w: 1280, h: 100 },
        { x: 60, y: 740, w: 1280, h: 100 },
        { x: 100, y: 150, w: 100, h: 690 },
        { x: 640, y: 150, w: 100, h: 690 },
        { x: 1180, y: 150, w: 100, h: 690 }
      ],
      alleys: [],
      buildings: [
        { x: 240, y: 280, w: 360, h: 140, color: "#4f46e5", label: "Sunny Apartments" },
        { x: 780, y: 280, w: 360, h: 140, color: "#0d9488", label: "Toy Corner" },
        { x: 240, y: 580, w: 360, h: 130, color: "#b45309", label: "Book Nook" },
        { x: 780, y: 580, w: 360, h: 130, color: "#be185d", label: "Maple Cafe" }
      ],
      trees: [
        { x: 420, y: 95, r: 18 },
        { x: 960, y: 95, r: 18 },
        { x: 420, y: 880, r: 18 },
        { x: 960, y: 880, r: 18 }
      ],
      streetlights: [
        { x: 210, y: 140 },
        { x: 750, y: 140 },
        { x: 1170, y: 440 },
        { x: 210, y: 730 }
      ],
      roadblocks: [],
      constructionZones: [],
      movingBarriers: [],
      switches: [],
      trafficLights: [],
      boostPickups: [{ x: 690, y: 500, amount: 35, respawnTime: 10 }],
      trafficConfig: {
        vehicles: [
          {
            path: [
              { x: 150, y: 515 },
              { x: 1230, y: 515 }
            ],
            loop: false,
            speed: 110,
            color: "#38bdf8"
          }
        ],
        pedestrians: []
      },
      deliveries: [
        {
          id: "L1-D1",
          packageName: "Warm Croissant Box",
          pickup: { x: 690, y: 200, label: "Parcel Hub" },
          dropoff: { x: 1230, y: 790, label: "Maple Cafe" },
          wrongDropoffs: [{ x: 150, y: 790, label: "Book Nook" }],
          optimalDistance: 1130
        }
      ]
    },
    {
      id: 2,
      title: "City Traffic",
      difficulty: "Easy-Medium",
      characterId: "bheema",
      width: 1660,
      height: 1060,
      timeLimit: 110,
      maxHealth: 100,
      maxBoost: 75,
      boostRegenRate: 0,
      spawn: { x: 170, y: 190, angle: 0 },
      brief:
        "Bheema takes over the central district! Boost energy does not recharge here — conserve it, dodge pedestrians, and flip the Traffic Signal Switch to halt avenue cars.",
      roads: [
        { x: 90, y: 140, w: 1480, h: 100 },
        { x: 90, y: 460, w: 1480, h: 110 },
        { x: 90, y: 830, w: 1480, h: 100 },
        { x: 120, y: 140, w: 100, h: 790 },
        { x: 560, y: 140, w: 100, h: 790 },
        { x: 1000, y: 140, w: 100, h: 790 },
        { x: 1430, y: 140, w: 100, h: 790 }
      ],
      alleys: [],
      buildings: [
        { x: 260, y: 270, w: 260, h: 160, color: "#0369a1", label: "Metro Bank" },
        { x: 700, y: 270, w: 260, h: 160, color: "#7c3aed", label: "Central Mall" },
        { x: 1140, y: 270, w: 250, h: 160, color: "#0f766e", label: "Clocktower Plaza" },
        { x: 260, y: 600, w: 260, h: 190, color: "#b45309", label: "Baker's Depot" },
        { x: 700, y: 600, w: 260, h: 190, color: "#be123c", label: "Sports Arena" },
        { x: 1140, y: 600, w: 250, h: 190, color: "#475569", label: "Civic Hall" }
      ],
      trees: [
        { x: 400, y: 80, r: 18 },
        { x: 830, y: 80, r: 18 },
        { x: 1260, y: 80, r: 18 },
        { x: 400, y: 990, r: 18 },
        { x: 1260, y: 990, r: 18 }
      ],
      streetlights: [
        { x: 230, y: 130 },
        { x: 670, y: 130 },
        { x: 1110, y: 130 },
        { x: 670, y: 580 },
        { x: 1110, y: 580 }
      ],
      roadblocks: [],
      constructionZones: [],
      movingBarriers: [],
      switches: [
        {
          id: "L2-SW1",
          x: 530,
          y: 440,
          label: "Signal Control",
          targetTrafficLightId: "L2-TL1",
          forcedState: "red"
        }
      ],
      trafficLights: [
        { id: "L2-TL1", x: 685, y: 515, initialState: "green", period: 5.5 }
      ],
      boostPickups: [{ x: 1050, y: 515, amount: 35, respawnTime: 0 }],
      trafficConfig: {
        vehicles: [
          {
            path: [
              { x: 180, y: 505 },
              { x: 1470, y: 505 }
            ],
            loop: false,
            speed: 175,
            color: "#ef4444",
            trafficLightId: "L2-TL1"
          },
          {
            path: [
              { x: 1470, y: 535 },
              { x: 180, y: 535 }
            ],
            loop: false,
            speed: 165,
            color: "#f59e0b",
            trafficLightId: "L2-TL1"
          },
          {
            path: [
              { x: 1050, y: 190 },
              { x: 1050, y: 880 }
            ],
            loop: false,
            speed: 145,
            color: "#38bdf8"
          }
        ],
        pedestrians: [
          { path: [{ x: 250, y: 255 }, { x: 530, y: 255 }], speed: 48, color: "#ec4899" },
          { path: [{ x: 690, y: 585 }, { x: 960, y: 585 }], speed: 52, color: "#22c55e" },
          { path: [{ x: 1130, y: 815 }, { x: 1390, y: 815 }], speed: 44, color: "#a855f7" }
        ]
      },
      deliveries: [
        {
          id: "L2-D1",
          packageName: "Sweet Laddoo Crate",
          pickup: { x: 170, y: 515, label: "Baker's Depot" },
          dropoff: { x: 1480, y: 190, label: "Clocktower Plaza" },
          wrongDropoffs: [{ x: 1480, y: 880, label: "Civic Hall" }],
          optimalDistance: 1550
        },
        {
          id: "L2-D2",
          packageName: "Championship Trophy",
          pickup: { x: 1480, y: 190, label: "Clocktower Plaza" },
          dropoff: { x: 610, y: 880, label: "Sports Arena" },
          wrongDropoffs: [{ x: 170, y: 880, label: "Metro Bank" }],
          optimalDistance: 1480
        }
      ]
    },
    {
      id: 3,
      title: "Shortcut Challenge",
      difficulty: "Medium",
      characterId: "sheru",
      width: 1800,
      height: 1140,
      timeLimit: 115,
      maxHealth: 95,
      maxBoost: 85,
      boostRegenRate: 6,
      spawn: { x: 160, y: 170, angle: 0 },
      brief:
        "Sheru knows every alley in Midtown! Roadblocks seal the main avenues and one-way streets guard the grid — thread the narrow alley shortcuts to beat the clock.",
      roads: [
        { x: 90, y: 120, w: 1620, h: 100, oneWay: { dx: 1, dy: 0 } },
        { x: 90, y: 490, w: 1620, h: 100 },
        { x: 90, y: 920, w: 1620, h: 100, oneWay: { dx: -1, dy: 0 } },
        { x: 110, y: 120, w: 100, h: 900 },
        { x: 540, y: 120, w: 100, h: 900 },
        { x: 980, y: 120, w: 100, h: 900 },
        { x: 1580, y: 120, w: 100, h: 900 }
      ],
      alleys: [
        { x: 780, y: 215, w: 58, h: 710, label: "NORTH-SOUTH ALLEY" },
        { x: 635, y: 720, w: 950, h: 52, label: "EAST-WEST SHORTCUT" }
      ],
      buildings: [
        { x: 240, y: 250, w: 270, h: 210, color: "#0f766e", label: "Vinyl Records" },
        { x: 670, y: 250, w: 100, h: 210, color: "#334155", label: "Loft A" },
        { x: 850, y: 250, w: 100, h: 210, color: "#334155", label: "Loft B" },
        { x: 1110, y: 250, w: 430, h: 210, color: "#1d4ed8", label: "Tech Exchange" },
        { x: 240, y: 620, w: 270, h: 270, color: "#9333ea", label: "Neon Arcade" },
        { x: 670, y: 620, w: 100, h: 90, color: "#475569", label: "Kiosk" },
        { x: 850, y: 620, w: 100, h: 90, color: "#475569", label: "Studio" },
        { x: 670, y: 785, w: 100, h: 105, color: "#475569", label: "Garage" },
        { x: 850, y: 785, w: 100, h: 105, color: "#475569", label: "Tailor" },
        { x: 1110, y: 620, w: 430, h: 90, color: "#b45309", label: "Espresso Bar" },
        { x: 1110, y: 785, w: 430, h: 105, color: "#be123c", label: "Print Works" }
      ],
      trees: [
        { x: 420, y: 70, r: 16 },
        { x: 1200, y: 70, r: 16 },
        { x: 420, y: 1070, r: 16 },
        { x: 1200, y: 1070, r: 16 }
      ],
      streetlights: [
        { x: 525, y: 475 },
        { x: 965, y: 475 },
        { x: 1565, y: 475 }
      ],
      roadblocks: [
        { id: "L3-RB1", x: 540, y: 310, w: 100, h: 26 },
        { id: "L3-RB2", x: 980, y: 690, w: 100, h: 26 },
        { id: "L3-RB3", x: 1320, y: 490, w: 26, h: 100 }
      ],
      constructionZones: [],
      movingBarriers: [],
      switches: [],
      trafficLights: [],
      boostPickups: [
        { x: 809, y: 360, amount: 35, respawnTime: 16 },
        { x: 1250, y: 746, amount: 35, respawnTime: 16 }
      ],
      trafficConfig: {
        vehicles: [
          { path: [{ x: 160, y: 170 }, { x: 1620, y: 170 }], loop: true, speed: 175, color: "#0ea5e9" },
          { path: [{ x: 1620, y: 970 }, { x: 160, y: 970 }], loop: true, speed: 175, color: "#f97316" },
          { path: [{ x: 1630, y: 200 }, { x: 1630, y: 940 }], loop: false, speed: 150, color: "#eab308" }
        ],
        pedestrians: [
          { path: [{ x: 240, y: 472 }, { x: 510, y: 472 }], speed: 52, color: "#ec4899" },
          { path: [{ x: 1110, y: 605 }, { x: 1480, y: 605 }], speed: 50, color: "#38bdf8" }
        ]
      },
      deliveries: [
        {
          id: "L3-D1",
          packageName: "Master Vinyl LP",
          pickup: { x: 160, y: 540, label: "Vinyl Records" },
          dropoff: { x: 1630, y: 170, label: "Tech Exchange" },
          wrongDropoffs: [{ x: 1630, y: 970, label: "Print Works" }],
          optimalDistance: 1650
        },
        {
          id: "L3-D2",
          packageName: "Circuit Blueprints",
          pickup: { x: 1630, y: 170, label: "Tech Exchange" },
          dropoff: { x: 809, y: 746, label: "Midtown Alley Hub" },
          wrongDropoffs: [{ x: 590, y: 970, label: "Neon Arcade" }],
          optimalDistance: 1180
        },
        {
          id: "L3-D3",
          packageName: "Urgent Press Proofs",
          pickup: { x: 809, y: 746, label: "Midtown Alley Hub" },
          dropoff: { x: 160, y: 970, label: "Neon Arcade" },
          wrongDropoffs: [{ x: 1030, y: 540, label: "Espresso Bar" }],
          optimalDistance: 920
        }
      ]
    },
    {
      id: 4,
      title: "Rush Hour",
      difficulty: "Medium-Hard",
      characterId: "robopip",
      width: 1900,
      height: 1200,
      timeLimit: 125,
      maxHealth: 90,
      maxBoost: 80,
      boostRegenRate: 3,
      spawn: { x: 160, y: 180, angle: 0 },
      brief:
        "Robo-Pip enters 5 PM Rush Hour! Heavy vehicles, crosswalk crowds, construction slowdowns, and temporary road closures block your path — flip switches to open express gates.",
      roads: [
        { x: 90, y: 130, w: 1720, h: 100 },
        { x: 90, y: 490, w: 1720, h: 110 },
        { x: 90, y: 940, w: 1720, h: 110 },
        { x: 110, y: 130, w: 100, h: 920 },
        { x: 580, y: 130, w: 100, h: 920 },
        { x: 1120, y: 130, w: 100, h: 920 },
        { x: 1690, y: 130, w: 100, h: 920 }
      ],
      alleys: [
        { x: 850, y: 225, w: 58, h: 720, label: "SERVICE LANE" }
      ],
      buildings: [
        { x: 240, y: 260, w: 310, h: 200, color: "#0284c7", label: "Gadget Lab" },
        { x: 710, y: 260, w: 120, h: 200, color: "#475569", label: "Post Annex" },
        { x: 930, y: 260, w: 160, h: 200, color: "#0f766e", label: "City Clinic" },
        { x: 1250, y: 260, w: 410, h: 200, color: "#6d28d9", label: "Skyline Tower" },
        { x: 240, y: 630, w: 310, h: 280, color: "#b45309", label: "Grand Station" },
        { x: 710, y: 630, w: 120, h: 280, color: "#334155", label: "Parking Deck" },
        { x: 930, y: 630, w: 160, h: 280, color: "#be123c", label: "Metro Press" },
        { x: 1250, y: 630, w: 410, h: 280, color: "#047857", label: "Botanical Plaza" }
      ],
      trees: [
        { x: 400, y: 75, r: 17 },
        { x: 900, y: 75, r: 17 },
        { x: 1450, y: 75, r: 17 },
        { x: 400, y: 1120, r: 17 },
        { x: 1450, y: 1120, r: 17 }
      ],
      streetlights: [
        { x: 565, y: 475 },
        { x: 1105, y: 475 },
        { x: 1675, y: 475 }
      ],
      roadblocks: [
        { id: "L4-RB1", x: 850, y: 530, w: 58, h: 24 },
        { id: "L4-RB2", x: 580, y: 740, w: 100, h: 24 }
      ],
      constructionZones: [
        { x: 310, y: 495, w: 160, h: 98 },
        { x: 1320, y: 945, w: 210, h: 98 }
      ],
      movingBarriers: [],
      switches: [
        {
          id: "L4-SW1",
          x: 785,
          y: 465,
          label: "Gate Switch",
          targetRoadblockId: "L4-RB1"
        },
        {
          id: "L4-SW2",
          x: 1090,
          y: 465,
          label: "Rush Signal",
          targetTrafficLightId: "L4-TL1",
          forcedState: "red"
        }
      ],
      trafficLights: [
        { id: "L4-TL1", x: 1235, y: 545, initialState: "green", period: 5.0 }
      ],
      boostPickups: [
        { x: 630, y: 545, amount: 35, respawnTime: 18 },
        { x: 1740, y: 545, amount: 35, respawnTime: 18 }
      ],
      trafficConfig: {
        vehicles: [
          { path: [{ x: 170, y: 175 }, { x: 1740, y: 175 }], loop: false, speed: 185, color: "#ef4444" },
          { path: [{ x: 1740, y: 525 }, { x: 170, y: 525 }], loop: false, speed: 195, color: "#f59e0b", trafficLightId: "L4-TL1" },
          { path: [{ x: 170, y: 565 }, { x: 1740, y: 565 }], loop: false, speed: 180, color: "#38bdf8", trafficLightId: "L4-TL1" },
          { path: [{ x: 1740, y: 995 }, { x: 170, y: 995 }], loop: false, speed: 190, color: "#22c55e" },
          { path: [{ x: 1170, y: 190 }, { x: 1170, y: 990 }], loop: false, speed: 165, color: "#eab308", width: 58, height: 28 }
        ],
        pedestrians: [
          { path: [{ x: 240, y: 245 }, { x: 540, y: 245 }], speed: 55, color: "#ec4899" },
          { path: [{ x: 930, y: 615 }, { x: 1090, y: 615 }], speed: 58, color: "#38bdf8" },
          { path: [{ x: 1260, y: 475 }, { x: 1640, y: 475 }], speed: 54, color: "#a855f7" },
          { path: [{ x: 250, y: 925 }, { x: 530, y: 925 }], speed: 50, color: "#f97316" }
        ]
      },
      deliveries: [
        {
          id: "L4-D1",
          packageName: "Medical Cooling Pod",
          pickup: { x: 160, y: 545, label: "Gadget Lab" },
          dropoff: { x: 1170, y: 180, label: "City Clinic" },
          wrongDropoffs: [{ x: 1740, y: 180, label: "Skyline Tower" }],
          optimalDistance: 1350
        },
        {
          id: "L4-D2",
          packageName: "Evening Edition Bundle",
          pickup: { x: 1170, y: 180, label: "City Clinic" },
          dropoff: { x: 879, y: 995, label: "Metro Press" },
          wrongDropoffs: [{ x: 160, y: 995, label: "Grand Station" }],
          optimalDistance: 1050
        },
        {
          id: "L4-D3",
          packageName: "VIP Orchid Crate",
          pickup: { x: 879, y: 995, label: "Metro Press" },
          dropoff: { x: 1740, y: 995, label: "Botanical Plaza" },
          wrongDropoffs: [{ x: 1740, y: 545, label: "Skyline Tower" }],
          optimalDistance: 920
        }
      ]
    },
    {
      id: 5,
      title: "Extreme Delivery",
      difficulty: "Hard",
      characterId: "hayate",
      width: 2040,
      height: 1260,
      timeLimit: 132,
      maxHealth: 80,
      maxBoost: 70,
      boostRegenRate: 0,
      spawn: { x: 160, y: 175, angle: 0 },
      brief:
        "Hayate enters the Neon Financial Grid! With strict boost caps, limited bike durability, moving security barriers, and one-way avenues, every turn counts.",
      roads: [
        { x: 90, y: 125, w: 1860, h: 100, oneWay: { dx: 1, dy: 0 } },
        { x: 90, y: 520, w: 1860, h: 110 },
        { x: 90, y: 1000, w: 1860, h: 105, oneWay: { dx: -1, dy: 0 } },
        { x: 110, y: 125, w: 100, h: 980 },
        { x: 610, y: 125, w: 100, h: 980 },
        { x: 1210, y: 125, w: 100, h: 980 },
        { x: 1830, y: 125, w: 100, h: 980 }
      ],
      alleys: [
        { x: 920, y: 220, w: 56, h: 785, label: "NINJA PASS" },
        { x: 205, y: 770, w: 1630, h: 54, label: "UNDERPASS SHORTCUT" }
      ],
      buildings: [
        { x: 240, y: 255, w: 340, h: 235, color: "#1e1b4b", label: "Dojo Hall" },
        { x: 740, y: 255, w: 155, h: 235, color: "#334155", label: "Vault West" },
        { x: 1000, y: 255, w: 180, h: 235, color: "#0f766e", label: "Cyber Hub" },
        { x: 1340, y: 255, w: 460, h: 235, color: "#4338ca", label: "Apex Spire" },
        { x: 240, y: 655, w: 340, h: 95, color: "#b45309", label: "Noodle House" },
        { x: 240, y: 845, w: 340, h: 125, color: "#9333ea", label: "Lantern Market" },
        { x: 740, y: 655, w: 155, h: 95, color: "#475569", label: "Relay Post" },
        { x: 1000, y: 655, w: 180, h: 95, color: "#475569", label: "Watchhouse" },
        { x: 740, y: 845, w: 155, h: 125, color: "#be123c", label: "Crimson Loft" },
        { x: 1000, y: 845, w: 180, h: 125, color: "#0369a1", label: "Harbor Gate" },
        { x: 1340, y: 655, w: 460, h: 95, color: "#047857", label: "Zen Gardens" },
        { x: 1340, y: 845, w: 460, h: 125, color: "#334155", label: "Freight Yard" }
      ],
      trees: [
        { x: 420, y: 75, r: 16 },
        { x: 1000, y: 75, r: 16 },
        { x: 1580, y: 75, r: 16 },
        { x: 420, y: 1170, r: 16 },
        { x: 1580, y: 1170, r: 16 }
      ],
      streetlights: [
        { x: 595, y: 505 },
        { x: 1195, y: 505 },
        { x: 1815, y: 505 }
      ],
      roadblocks: [
        { id: "L5-RB1", x: 1210, y: 680, w: 100, h: 24 },
        { id: "L5-RB2", x: 610, y: 340, w: 100, h: 24 }
      ],
      constructionZones: [
        { x: 1450, y: 525, w: 220, h: 98 }
      ],
      movingBarriers: [
        { baseX: 390, baseY: 545, w: 32, h: 64, axis: "y", range: 34, speed: 2.2, phase: 0 },
        { baseX: 932, baseY: 360, w: 32, h: 22, axis: "x", range: 36, speed: 2.4, phase: 1.2 },
        { baseX: 1520, baseY: 1020, w: 30, h: 64, axis: "y", range: 34, speed: 2.5, phase: 2.1 }
      ],
      switches: [
        {
          id: "L5-SW1",
          x: 1165,
          y: 495,
          label: "Gate Key",
          targetRoadblockId: "L5-RB1"
        }
      ],
      trafficLights: [
        { id: "L5-TL1", x: 695, y: 575, initialState: "green", period: 4.5 }
      ],
      boostPickups: [
        { x: 948, y: 797, amount: 35, respawnTime: 0 },
        { x: 1880, y: 575, amount: 35, respawnTime: 0 }
      ],
      trafficConfig: {
        vehicles: [
          { path: [{ x: 170, y: 175 }, { x: 1880, y: 175 }], loop: true, speed: 205, color: "#ef4444" },
          { path: [{ x: 1880, y: 555 }, { x: 170, y: 555 }], loop: false, speed: 200, color: "#f59e0b", trafficLightId: "L5-TL1" },
          { path: [{ x: 170, y: 595 }, { x: 1880, y: 595 }], loop: false, speed: 190, color: "#38bdf8", trafficLightId: "L5-TL1" },
          { path: [{ x: 1880, y: 1052 }, { x: 170, y: 1052 }], loop: true, speed: 210, color: "#a855f7" },
          { path: [{ x: 1880, y: 180 }, { x: 1880, y: 1050 }], loop: false, speed: 185, color: "#eab308", width: 58, height: 28 }
        ],
        pedestrians: [
          { path: [{ x: 240, y: 240 }, { x: 560, y: 240 }], speed: 58, color: "#f43f5e" },
          { path: [{ x: 1000, y: 505 }, { x: 1180, y: 505 }], speed: 56, color: "#38bdf8" },
          { path: [{ x: 1350, y: 640 }, { x: 1760, y: 640 }], speed: 60, color: "#22c55e" }
        ]
      },
      deliveries: [
        {
          id: "L5-D1",
          packageName: "Encrypted Scroll",
          pickup: { x: 160, y: 575, label: "Dojo Hall" },
          dropoff: { x: 1260, y: 175, label: "Apex Spire" },
          wrongDropoffs: [{ x: 1880, y: 175, label: "Cyber Hub" }],
          optimalDistance: 1450
        },
        {
          id: "L5-D2",
          packageName: "Server Blade Pack",
          pickup: { x: 1260, y: 175, label: "Apex Spire" },
          dropoff: { x: 1880, y: 797, label: "Zen Gardens" },
          wrongDropoffs: [{ x: 1880, y: 1052, label: "Freight Yard" }],
          optimalDistance: 1220
        },
        {
          id: "L5-D3",
          packageName: "Bonsai Specimen",
          pickup: { x: 1880, y: 797, label: "Zen Gardens" },
          dropoff: { x: 660, y: 1052, label: "Crimson Loft" },
          wrongDropoffs: [{ x: 160, y: 1052, label: "Lantern Market" }],
          optimalDistance: 1480
        },
        {
          id: "L5-D4",
          packageName: "Harbor Manifest",
          pickup: { x: 660, y: 1052, label: "Crimson Loft" },
          dropoff: { x: 160, y: 1052, label: "Lantern Market" },
          wrongDropoffs: [{ x: 160, y: 575, label: "Noodle House" }],
          optimalDistance: 500
        }
      ]
    },
    {
      id: 6,
      title: "The Final City Rush",
      difficulty: "Very Hard",
      characterId: "motipattu",
      width: 2240,
      height: 1380,
      timeLimit: 145,
      maxHealth: 75,
      maxBoost: 65,
      boostRegenRate: 0,
      spawn: { x: 165, y: 180, angle: 0 },
      brief:
        "The ultimate championship shift! Moti pedals the Twin-Turbo Cargo Trike while Pattu navigates from the basket. Master every switch, alley shortcut, and traffic pattern to conquer the metropolis.",
      roads: [
        { x: 90, y: 130, w: 2060, h: 100, oneWay: { dx: 1, dy: 0 } },
        { x: 90, y: 540, w: 2060, h: 115 },
        { x: 90, y: 1110, w: 2060, h: 105, oneWay: { dx: -1, dy: 0 } },
        { x: 115, y: 130, w: 100, h: 1085 },
        { x: 640, y: 130, w: 100, h: 1085 },
        { x: 1280, y: 130, w: 100, h: 1085 },
        { x: 2020, y: 130, w: 100, h: 1085 }
      ],
      alleys: [
        { x: 960, y: 225, w: 58, h: 890, label: "METRO EXPRESS ALLEY" },
        { x: 1660, y: 225, w: 58, h: 890, label: "DOCKYARD CUT" },
        { x: 210, y: 825, w: 1815, h: 54, label: "CROSS-CITY TUNNEL" }
      ],
      buildings: [
        { x: 245, y: 260, w: 365, h: 250, color: "#991b1b", label: "Samosa Palace" },
        { x: 770, y: 260, w: 160, h: 250, color: "#334155", label: "North Depot" },
        { x: 1045, y: 260, w: 205, h: 250, color: "#0f766e", label: "City Hall" },
        { x: 1410, y: 260, w: 220, h: 250, color: "#1d4ed8", label: "Broadcast Spire" },
        { x: 1745, y: 260, w: 245, h: 250, color: "#6d28d9", label: "Grand Hotel" },
        { x: 245, y: 685, w: 365, h: 110, color: "#b45309", label: "Tea Corner" },
        { x: 245, y: 905, w: 365, h: 175, color: "#be123c", label: "Clock Arcade" },
        { x: 770, y: 685, w: 160, h: 110, color: "#475569", label: "Post Vault" },
        { x: 1045, y: 685, w: 205, h: 110, color: "#475569", label: "Signal Annex" },
        { x: 770, y: 905, w: 160, h: 175, color: "#047857", label: "Central Parkade" },
        { x: 1045, y: 905, w: 205, h: 175, color: "#0369a1", label: "Harbor Pier" },
        { x: 1410, y: 685, w: 220, h: 110, color: "#334155", label: "Press Annex" },
        { x: 1745, y: 685, w: 245, h: 110, color: "#7c2d12", label: "Cargo Customs" },
        { x: 1410, y: 905, w: 220, h: 175, color: "#4338ca", label: "FinTech Plaza" },
        { x: 1745, y: 905, w: 245, h: 175, color: "#0f172a", label: "Metro Terminus" }
      ],
      trees: [
        { x: 420, y: 75, r: 17 },
        { x: 1020, y: 75, r: 17 },
        { x: 1680, y: 75, r: 17 },
        { x: 420, y: 1290, r: 17 },
        { x: 1680, y: 1290, r: 17 }
      ],
      streetlights: [
        { x: 625, y: 525 },
        { x: 1265, y: 525 },
        { x: 2005, y: 525 },
        { x: 625, y: 1095 },
        { x: 1265, y: 1095 }
      ],
      roadblocks: [
        { id: "L6-RB1", x: 960, y: 580, w: 58, h: 24 },
        { id: "L6-RB2", x: 1280, y: 740, w: 100, h: 24 },
        { id: "L6-RB3", x: 640, y: 360, w: 100, h: 24 }
      ],
      constructionZones: [
        { x: 320, y: 548, w: 190, h: 98 },
        { x: 1440, y: 1114, w: 220, h: 96 }
      ],
      movingBarriers: [
        { baseX: 790, baseY: 565, w: 32, h: 66, axis: "y", range: 36, speed: 2.4, phase: 0 },
        { baseX: 1673, baseY: 390, w: 32, h: 22, axis: "x", range: 34, speed: 2.5, phase: 1.0 },
        { baseX: 1510, baseY: 565, w: 32, h: 66, axis: "y", range: 36, speed: 2.6, phase: 2.0 },
        { baseX: 1080, baseY: 1130, w: 32, h: 64, axis: "y", range: 34, speed: 2.5, phase: 0.7 }
      ],
      switches: [
        {
          id: "L6-SW1",
          x: 910,
          y: 510,
          label: "Express Gate",
          targetRoadblockId: "L6-RB1"
        },
        {
          id: "L6-SW2",
          x: 1240,
          y: 510,
          label: "Avenue Signal",
          targetTrafficLightId: "L6-TL1",
          forcedState: "red"
        },
        {
          id: "L6-SW3",
          x: 1405,
          y: 800,
          label: "Customs Gate",
          targetRoadblockId: "L6-RB2"
        }
      ],
      trafficLights: [
        { id: "L6-TL1", x: 1395, y: 598, initialState: "green", period: 4.5 },
        { id: "L6-TL2", x: 755, y: 598, initialState: "red", period: 4.5 }
      ],
      boostPickups: [
        { x: 989, y: 852, amount: 35, respawnTime: 0 },
        { x: 1689, y: 852, amount: 35, respawnTime: 0 },
        { x: 2070, y: 598, amount: 35, respawnTime: 0 }
      ],
      trafficConfig: {
        vehicles: [
          { path: [{ x: 170, y: 180 }, { x: 2070, y: 180 }], loop: true, speed: 215, color: "#ef4444" },
          { path: [{ x: 2070, y: 575 }, { x: 170, y: 575 }], loop: false, speed: 205, color: "#f59e0b", trafficLightId: "L6-TL1" },
          { path: [{ x: 170, y: 620 }, { x: 2070, y: 620 }], loop: false, speed: 200, color: "#38bdf8", trafficLightId: "L6-TL2" },
          { path: [{ x: 2070, y: 1162 }, { x: 170, y: 1162 }], loop: true, speed: 215, color: "#a855f7" },
          { path: [{ x: 1330, y: 190 }, { x: 1330, y: 1150 }], loop: false, speed: 190, color: "#22c55e", width: 58, height: 28 },
          { path: [{ x: 2070, y: 190 }, { x: 2070, y: 1150 }], loop: false, speed: 195, color: "#eab308", width: 58, height: 28 }
        ],
        pedestrians: [
          { path: [{ x: 250, y: 245 }, { x: 600, y: 245 }], speed: 60, color: "#ec4899" },
          { path: [{ x: 1045, y: 525 }, { x: 1245, y: 525 }], speed: 58, color: "#38bdf8" },
          { path: [{ x: 1410, y: 525 }, { x: 1620, y: 525 }], speed: 62, color: "#22c55e" },
          { path: [{ x: 1745, y: 1095 }, { x: 1990, y: 1095 }], speed: 56, color: "#f97316" }
        ]
      },
      deliveries: [
        {
          id: "L6-D1",
          packageName: "Golden Samosa Platter",
          pickup: { x: 165, y: 598, label: "Samosa Palace" },
          dropoff: { x: 1330, y: 180, label: "City Hall" },
          wrongDropoffs: [{ x: 2070, y: 180, label: "Grand Hotel" }],
          optimalDistance: 1580
        },
        {
          id: "L6-D2",
          packageName: "Mayor's Press Kit",
          pickup: { x: 1330, y: 180, label: "City Hall" },
          dropoff: { x: 1689, y: 598, label: "Broadcast Spire" },
          wrongDropoffs: [{ x: 2070, y: 598, label: "Cargo Customs" }],
          optimalDistance: 840
        },
        {
          id: "L6-D3",
          packageName: "Customs Clearance Seal",
          pickup: { x: 1689, y: 598, label: "Broadcast Spire" },
          dropoff: { x: 2070, y: 1162, label: "Metro Terminus" },
          wrongDropoffs: [{ x: 1330, y: 1162, label: "FinTech Plaza" }],
          optimalDistance: 1020
        },
        {
          id: "L6-D4",
          packageName: "Final Championship Trophy",
          pickup: { x: 2070, y: 1162, label: "Metro Terminus" },
          dropoff: { x: 165, y: 1162, label: "Clock Arcade" },
          wrongDropoffs: [{ x: 690, y: 1162, label: "Central Parkade" }],
          optimalDistance: 1905
        }
      ]
    }
  ];

  BM.CityWorld = CityWorld;
  BM.LEVELS = LEVELS;
})();
