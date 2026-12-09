(function () {
  "use strict";

  const BM = (window.BikeMessenger = window.BikeMessenger || {});

  // Six original cartoon-inspired courier heroes (one unique hero per level)
  const CHARACTERS = {
    chintu: {
      id: "chintu",
      levelNumber: 1,
      name: "Chintu",
      archetype: "Mischievous Neighborhood Kid",
      tagline: "Quick on a red BMX and always dodging trouble!",
      personality: "Playful, fearless, and full of cheeky energy.",
      bikeName: "Crimson Spark BMX",
      bikeColor: "#ef4444",
      bikeAccent: "#facc15",
      trailColor: "250, 204, 21",
      shirtColor: "#ef4444",
      shortsColor: "#facc15",
      skinColor: "#fcd3a8",
      hairColor: "#1e1b2e",
      headgear: "spiky"
    },
    bheema: {
      id: "bheema",
      levelNumber: 2,
      name: "Bheema",
      archetype: "Mighty Village Hero",
      tagline: "Powered by sweet laddoos and unstoppable pedal strength.",
      personality: "Brave, loyal, and steady under heavy traffic.",
      bikeName: "Saffron Thunder Cruiser",
      bikeColor: "#f97316",
      bikeAccent: "#fde047",
      trailColor: "251, 146, 60",
      shirtColor: "#fbbf24",
      shortsColor: "#ea580c",
      skinColor: "#f3bc88",
      hairColor: "#1c1917",
      headgear: "headband"
    },
    sheru: {
      id: "sheru",
      levelNumber: 3,
      name: "Sheru",
      archetype: "Cool Streetwise Ace",
      tagline: "Knows every back-alley shortcut and rocks slick shades.",
      personality: "Confident, sharp-eyed, and born for tight alleys.",
      bikeName: "Cobalt Street Racer",
      bikeColor: "#0284c7",
      bikeAccent: "#2dd4bf",
      trailColor: "45, 212, 191",
      shirtColor: "#0f766e",
      shortsColor: "#1e293b",
      skinColor: "#e8b48a",
      hairColor: "#0f172a",
      headgear: "shades"
    },
    robopip: {
      id: "robopip",
      levelNumber: 4,
      name: "Robo-Pip",
      archetype: "Future Gadget Courier",
      tagline: "Equipped with pocket GPS, sensor ears, and turbo wheels!",
      personality: "Cheerful, inventive, and allergic to traffic jams.",
      bikeName: "Neon Cyber-Cycle",
      bikeColor: "#0ea5e9",
      bikeAccent: "#67e8f9",
      trailColor: "56, 189, 248",
      shirtColor: "#38bdf8",
      shortsColor: "#f8fafc",
      skinColor: "#f8fafc",
      hairColor: "#0284c7",
      headgear: "robohelmet"
    },
    hayate: {
      id: "hayate",
      levelNumber: 5,
      name: "Hayate",
      archetype: "Shadow Alley Ninja",
      tagline: "Dashes like the wind through narrow rooftops and gates.",
      personality: "Agile, disciplined, and lightning-fast in corners.",
      bikeName: "Night-Wind Track Bike",
      bikeColor: "#312e81",
      bikeAccent: "#f43f5e",
      trailColor: "244, 63, 94",
      shirtColor: "#1e1b4b",
      shortsColor: "#312e81",
      skinColor: "#fde2c8",
      hairColor: "#0f172a",
      headgear: "ninjacowl"
    },
    motipattu: {
      id: "motipattu",
      levelNumber: 6,
      name: "Moti & Pattu",
      archetype: "Dynamic Courier Duo",
      tagline: "Moti pedals the heavy cargo-trike while Pattu navigates from the basket!",
      personality: "Moti brings the brawn; Pattu brings the master route plan.",
      bikeName: "Twin-Turbo Cargo Trike",
      bikeColor: "#dc2626",
      bikeAccent: "#a3e635",
      trailColor: "163, 230, 53",
      shirtColor: "#e11d48",
      shortsColor: "#f8fafc",
      skinColor: "#f4be91",
      hairColor: "#1f2937",
      headgear: "duo"
    }
  };

  function getCharacter(id) {
    return CHARACTERS[id] || CHARACTERS.chintu;
  }

  function getCharacterByLevel(levelNumber) {
    return (
      Object.values(CHARACTERS).find((c) => c.levelNumber === levelNumber) || CHARACTERS.chintu
    );
  }

  function getAllCharacters() {
    return Object.values(CHARACTERS).sort((a, b) => a.levelNumber - b.levelNumber);
  }

  function renderWheel(ctx, x, y, radius, phase, steerAngle, accentColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steerAngle);

    // Tire
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(-radius, -3.5, radius * 2, 7, 3);
    ctx.fill();

    // Animated tread notches showing wheel rotation
    ctx.fillStyle = accentColor || "#94a3b8";
    const notchOffset = ((phase % 1) + 1) % 1;
    for (let i = -1; i <= 1; i++) {
      const nx = (i + notchOffset - 0.5) * (radius * 0.75);
      if (Math.abs(nx) < radius - 1.5) {
        ctx.fillRect(nx - 1, -2.5, 2, 5);
      }
    }
    ctx.restore();
  }

  function renderPlayerOnBike(ctx, player) {
    const ch = getCharacter(player.characterId);
    const now = performance.now() / 1000;
    const isMoving = Math.abs(player.speed) > 12;
    const idleBob = isMoving ? 0 : Math.sin(now * 4.5) * 0.9;
    const lean = player.steerInput * Math.min(1, Math.abs(player.speed) / 220) * 0.18;

    // Invulnerability blink
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 16) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      drawBikeAndRider(ctx, player, ch, idleBob, lean, now);
      ctx.restore();
    } else {
      drawBikeAndRider(ctx, player, ch, idleBob, lean, now);
    }

    // Delivery celebration burst around player
    if (player.celebrateTimer > 0) {
      const p = player.celebrateTimer / 1.3;
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.strokeStyle = `rgba(34, 197, 94, ${p})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 24 + (1 - p) * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Collision dizzy stars
    if (player.crashSquash > 0.05) {
      ctx.save();
      ctx.translate(player.x, player.y - 24);
      ctx.fillStyle = "#fde047";
      for (let i = 0; i < 3; i++) {
        const a = now * 8 + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 14, Math.sin(a) * 6, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawBikeAndRider(ctx, player, ch, idleBob, lean, now) {
    // Character-themed boost trail overrides default
    for (const t of player.trail) {
      const alpha = (t.life / t.maxLife) * 0.65;
      ctx.fillStyle = `rgba(${ch.trailColor}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 8 * (t.life / t.maxLife) + 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);

    const squashX = 1 - player.crashSquash * 0.16;
    const squashY = 1 + player.crashSquash * 0.16;
    ctx.scale(squashX, squashY);

    // Ground shadow
    ctx.fillStyle = "rgba(2, 6, 23, 0.42)";
    ctx.beginPath();
    ctx.ellipse(-1, 3, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boost flame jet
    if (player.isBoosting) {
      const flameLen = 14 + Math.sin(now * 40) * 5;
      ctx.fillStyle = ch.bikeAccent;
      ctx.beginPath();
      ctx.moveTo(-18, -4);
      ctx.lineTo(-18 - flameLen, 0);
      ctx.lineTo(-18, 4);
      ctx.closePath();
      ctx.fill();
    }

    // Brake taillight glow
    if (player.isBraking) {
      ctx.fillStyle = "rgba(239, 68, 68, 0.85)";
      ctx.beginPath();
      ctx.arc(-19, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    const frontSteer = player.steerInput * 0.42;

    // Rear wheel (or twin rear cargo wheels for Moti & Pattu)
    if (ch.id === "motipattu") {
      renderWheel(ctx, -15, -7, 8, player.wheelPhase, 0, ch.bikeAccent);
      renderWheel(ctx, -15, 7, 8, player.wheelPhase, 0, ch.bikeAccent);
    } else {
      renderWheel(ctx, -14, 0, 8, player.wheelPhase, 0, ch.bikeAccent);
    }

    // Front wheel
    renderWheel(ctx, 15, 0, 8, player.wheelPhase, frontSteer, ch.bikeAccent);

    // Bicycle frame
    ctx.strokeStyle = ch.bikeColor;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(13, 0);
    ctx.stroke();

    // Delivery cargo rack / package visual on rear
    if (player.carryingPackage) {
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-16, -6, 11, 12, 2);
      ctx.fill();
      ctx.stroke();
    }

    // Side-basket companion Pattu for Level 6 duo!
    if (ch.id === "motipattu") {
      ctx.fillStyle = "#bef264";
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(4, -17, 13, 10, 3);
      ctx.fill();
      ctx.stroke();
      // Pattu's head & glasses from top-down
      ctx.fillStyle = "#f4be91";
      ctx.beginPath();
      ctx.arc(10, -12, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1f2937";
      ctx.beginPath();
      ctx.arc(8.5, -12, 4.2, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fill();
    }

    // Handlebars turning
    ctx.save();
    ctx.translate(10, 0);
    ctx.rotate(frontSteer);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(2, 0);
    ctx.lineTo(0, 9);
    ctx.stroke();
    ctx.restore();

    // Animated pedaling knees
    const pedalSwing = Math.sin(player.pedalPhase) * 3.5;
    ctx.fillStyle = ch.shortsColor;
    ctx.beginPath();
    ctx.ellipse(-2 + pedalSwing, -6, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(-2 - pedalSwing, 6, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rider torso (leans into turn)
    ctx.save();
    ctx.translate(-2, lean * 14 + idleBob * 0.5);
    ctx.fillStyle = ch.shirtColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.5, ch.id === "motipattu" ? 11 : 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Arms reaching to handlebars (or cheering one arm when delivering)
    ctx.strokeStyle = ch.skinColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(2, -7);
    ctx.lineTo(10, -7 + Math.sin(frontSteer) * 3);
    ctx.moveTo(2, 7);
    if (player.celebrateTimer > 0) {
      ctx.lineTo(7, 14 + Math.sin(now * 20) * 2);
    } else {
      ctx.lineTo(10, 7 - Math.sin(frontSteer) * 3);
    }
    ctx.stroke();

    // Rider head (top-down cartoon look)
    ctx.fillStyle = ch.skinColor;
    ctx.beginPath();
    ctx.arc(2, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // Character-specific top-down hair/headgear
    drawTopDownHeadgear(ctx, ch, now);

    ctx.restore();
    ctx.restore();
  }

  function drawTopDownHeadgear(ctx, ch, now) {
    if (ch.headgear === "spiky") {
      ctx.fillStyle = ch.hairColor;
      ctx.beginPath();
      ctx.arc(0, 0, 6.8, Math.PI * 0.55, Math.PI * 1.45);
      ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.fillRect(4, -3.5, 2.5, 2.5);
      ctx.fillRect(4, 1, 2.5, 2.5);
    } else if (ch.headgear === "headband") {
      ctx.fillStyle = ch.hairColor;
      ctx.beginPath();
      ctx.arc(0, 0, 7, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(1.5, 0, 7.2, -0.9, 0.9);
      ctx.stroke();
    } else if (ch.headgear === "shades") {
      ctx.fillStyle = ch.hairColor;
      ctx.beginPath();
      ctx.arc(-1, 0, 7.2, Math.PI * 0.4, Math.PI * 1.6);
      ctx.fill();
      // Sunglasses visor
      ctx.fillStyle = "#020617";
      ctx.fillRect(5, -5.5, 3, 11);
    } else if (ch.headgear === "robohelmet") {
      ctx.fillStyle = "#0ea5e9";
      ctx.beginPath();
      ctx.arc(1, 0, 7.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(4, 0, 5.2, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.fill();
      // Glowing sensor eyes
      ctx.fillStyle = "#0284c7";
      ctx.fillRect(6, -3, 2, 2);
      ctx.fillRect(6, 1, 2, 2);
    } else if (ch.headgear === "ninjacowl") {
      ctx.fillStyle = "#1e1b4b";
      ctx.beginPath();
      ctx.arc(1.5, 0, 7.6, 0, Math.PI * 2);
      ctx.fill();
      // Red headband with fluttering tails
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(1.5, 0, 7.6, -1.2, 1.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, -2);
      ctx.lineTo(-14, -4 + Math.sin(now * 16) * 2.5);
      ctx.moveTo(-6, 2);
      ctx.lineTo(-14, 4 - Math.sin(now * 16) * 2.5);
      ctx.stroke();
    } else if (ch.headgear === "duo") {
      ctx.fillStyle = ch.hairColor;
      ctx.beginPath();
      ctx.arc(-1, 0, 6.8, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();
      // Mustache visible from front
      ctx.fillStyle = "#111827";
      ctx.fillRect(7.2, -4, 2, 8);
    }
  }

  // Expressive front-facing cartoon portrait for HUD, Intro, and Character Gallery
  function renderPortrait(ctx, charId, w, h, mood = "idle", time = 0) {
    const ch = getCharacter(charId);
    ctx.clearRect(0, 0, w, h);

    // Background badge
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.1, w * 0.5, h * 0.5, w * 0.55);
    grad.addColorStop(0, ch.bikeAccent);
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const bob = Math.sin(time * 3.5) * (h * 0.018);
    const cx = w * 0.5;
    const cy = h * 0.54 + bob;
    const r = Math.min(w, h) * 0.28;

    // Shoulders / outfit
    ctx.fillStyle = ch.shirtColor;
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 1.15, r * 1.2, r * 0.75, 0, Math.PI, 0);
    ctx.fill();

    // Robo-Pip yellow collar bell
    if (ch.id === "robopip") {
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(cx - r * 0.65, cy + r * 0.68, r * 1.3, r * 0.18);
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.85, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head base
    ctx.fillStyle = ch.id === "robopip" ? "#38bdf8" : ch.skinColor;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(2, w * 0.018);
    ctx.strokeStyle = "#0f172a";
    ctx.stroke();

    // Robo-Pip white face mask
    if (ch.id === "robopip") {
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.14, r * 0.82, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ninja cowl wrap
    if (ch.id === "hayate") {
      ctx.fillStyle = "#1e1b4b";
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.15, r * 0.98, 0.15, Math.PI - 0.15);
      ctx.fill();
      // Red headband
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(cx - r * 0.98, cy - r * 0.56, r * 1.96, r * 0.22);
    }

    // Hair / headgear
    if (ch.id === "chintu") {
      ctx.fillStyle = ch.hairColor;
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.18, r * 0.98, Math.PI, 0);
      ctx.fill();
      // Cheeky spiky tuft
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.4, cy - r * 0.9);
      ctx.lineTo(cx, cy - r * 1.25);
      ctx.lineTo(cx + r * 0.35, cy - r * 0.88);
      ctx.fill();
    } else if (ch.id === "bheema") {
      ctx.fillStyle = ch.hairColor;
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.22, r * 1.0, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(cx - r * 0.95, cy - r * 0.52, r * 1.9, r * 0.2);
    } else if (ch.id === "sheru") {
      ctx.fillStyle = ch.hairColor;
      ctx.beginPath();
      ctx.ellipse(cx + r * 0.06, cy - r * 0.72, r * 0.95, r * 0.45, -0.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (ch.id === "motipattu") {
      ctx.fillStyle = ch.hairColor;
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.2, r * 0.95, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
      // Little Pattu mini-face peeking on corner
      ctx.fillStyle = "#f4be91";
      ctx.beginPath();
      ctx.arc(cx + r * 0.95, cy + r * 0.55, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = Math.max(1.5, w * 0.012);
      ctx.beginPath();
      ctx.arc(cx + r * 0.82, cy + r * 0.52, r * 0.13, 0, Math.PI * 2);
      ctx.arc(cx + r * 1.08, cy + r * 0.52, r * 0.13, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Eyes & expressions
    const eyeY = cy - r * 0.1;
    const eyeSpread = r * 0.34;
    if (ch.id === "sheru") {
      // Cool shades
      ctx.fillStyle = "#020617";
      ctx.fillRect(cx - r * 0.7, eyeY - r * 0.16, r * 0.62, r * 0.34);
      ctx.fillRect(cx + r * 0.08, eyeY - r * 0.16, r * 0.62, r * 0.34);
      ctx.fillRect(cx - r * 0.12, eyeY - r * 0.08, r * 0.24, r * 0.08);
    } else if (mood === "hurt") {
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = Math.max(2, w * 0.02);
      [-1, 1].forEach((side) => {
        const ex = cx + side * eyeSpread;
        ctx.beginPath();
        ctx.moveTo(ex - r * 0.12, eyeY - r * 0.1);
        ctx.lineTo(ex + r * 0.12, eyeY + r * 0.1);
        ctx.moveTo(ex + r * 0.12, eyeY - r * 0.1);
        ctx.lineTo(ex - r * 0.12, eyeY + r * 0.1);
        ctx.stroke();
      });
    } else {
      [-1, 1].forEach((side) => {
        const ex = cx + side * eyeSpread;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, r * 0.17, r * 0.21, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.arc(ex + (mood === "boost" ? r * 0.04 : 0), eyeY, r * 0.09, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Moti's iconic handlebar mustache & Hayate's cheek swirls
    if (ch.id === "motipattu") {
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.24, cy + r * 0.24, r * 0.26, r * 0.11, -0.2, 0, Math.PI * 2);
      ctx.ellipse(cx + r * 0.24, cy + r * 0.24, r * 0.26, r * 0.11, 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (ch.id === "hayate") {
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 1.8;
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.arc(cx + side * r * 0.48, cy + r * 0.18, r * 0.1, 0, Math.PI * 1.6);
        ctx.stroke();
      });
    }

    // Mouth based on mood
    if (ch.id !== "hayate") {
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = Math.max(2, w * 0.018);
      ctx.beginPath();
      if (mood === "hurt") {
        ctx.arc(cx, cy + r * 0.54, r * 0.2, Math.PI * 1.15, Math.PI * 1.85);
      } else if (mood === "deliver" || mood === "boost") {
        ctx.fillStyle = "#ef4444";
        ctx.arc(cx, cy + r * 0.34, r * 0.28, 0, Math.PI);
        ctx.fill();
      } else {
        ctx.arc(cx, cy + r * 0.32, r * 0.24, 0.2, Math.PI - 0.2);
      }
      ctx.stroke();
    }
  }

  BM.characters = {
    CHARACTERS,
    getCharacter,
    getCharacterByLevel,
    getAllCharacters,
    renderPlayerOnBike,
    renderPortrait
  };
})();
