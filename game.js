/* ==========================================================================
   G1278: Loom Monochord — 2D HTML5 Canvas Single-Screen Adventure
   ========================================================================== */

(function () {
  "use strict";

  // ------------------------------------------------------------------------
  // 1. Configuration & Palette
  // ------------------------------------------------------------------------
  const CANVAS_W = 960;
  const CANVAS_H = 540;
  const FLOOR_BOUNDS = { minX: 74, maxX: 886, minY: 326, maxY: 452 };

  // Solid obstacles inside the walkable floor (e.g., drafting desk base, loom plinth)
  const OBSTACLES = [
    { x: 185, y: 315, w: 132, h: 42 }, // Drafting desk legs
    { x: 470, y: 312, w: 185, h: 40 }, // Great Loom base beam
  ];

  const PALETTE = {
    woodDark: "#1b130e",
    woodMid: "#362418",
    woodLight: "#5a3d29",
    woodWarm: "#7a5337",
    brass: "#d4a853",
    brassBright: "#f3cf7a",
    parchment: "#efe3c8",
    ink: "#231710",
    indigo: "#2a4c7d",
    indigoGlow: "#5c8ed6",
    saffron: "#d99b26",
    crimson: "#a63832",
    emerald: "#4f8a64",
    cream: "#f6ebd4",
  };

  // Monochord string definitions (acoustic frequencies based on A3 = 220 Hz)
  // On a monochord, frequency f = f0 / lengthRatio.
  const MONOCHORD_NOTCHES = [
    { label: "1:2", ratio: 0.5, name: "Octave" },
    { label: "2:3", ratio: 2 / 3, name: "Fifth" },
    { label: "3:4", ratio: 0.75, name: "Fourth" },
    { label: "5:6", ratio: 5 / 6, name: "Minor Third" },
    { label: "1:1", ratio: 1.0, name: "Unison" },
  ];

  const LOOM_STRINGS = [
    {
      id: "crimson",
      name: "I · Crimson Warp",
      color: "#c8463e",
      targetNotch: 4, // 1:1
      targetLabel: "1:1",
    },
    {
      id: "saffron",
      name: "II · Saffron Warp",
      color: "#e2a732",
      targetNotch: 2, // 3:4
      targetLabel: "3:4",
    },
    {
      id: "indigo",
      name: "III · Indigo Warp",
      color: "#4a80c4",
      targetNotch: 1, // 2:3
      targetLabel: "2:3",
    },
    {
      id: "gold",
      name: "IV · Gold Silk",
      color: "#f0cc6e",
      targetNotch: 0, // 1:2
      targetLabel: "1:2",
    },
  ];

  // ------------------------------------------------------------------------
  // 2. Web Audio Acoustic Synthesizer (No external audio files required)
  // ------------------------------------------------------------------------
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggle() {
      this.enabled = !this.enabled;
      return this.enabled;
    }

    playPluck(freq, duration = 1.4, volume = 0.22) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const master = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(Math.min(4800, freq * 6), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.4), now + duration * 0.7);

      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(volume, now + 0.012);
      master.gain.exponentialRampToValueAtTime(0.0008, now + duration);

      // Fundamental triangle + gentle 2nd harmonic sine for monochord warmth
      const osc1 = ctx.createOscillator();
      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(freq, now);

      const osc2 = ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freq * 2, now);
      const gain2 = ctx.createGain();
      gain2.gain.setValueAtTime(0.28, now);

      osc1.connect(filter);
      osc2.connect(gain2);
      gain2.connect(filter);
      filter.connect(master);
      master.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + duration + 0.05);
      osc2.stop(now + duration + 0.05);
    }

    playStep() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(95 + Math.random() * 20, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.055);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playPickup() {
      this.playPluck(523.25, 0.45, 0.14);
      setTimeout(() => this.playPluck(659.25, 0.55, 0.14), 75);
    }

    playLatchOpen() {
      this.playPluck(220, 1.3, 0.22);
      setTimeout(() => this.playPluck(330, 1.1, 0.16), 130);
      setTimeout(() => this.playPluck(440, 1.2, 0.15), 240);
    }

    playWeavePass(step) {
      const notes = [220, 293.33, 330, 440];
      this.playPluck(notes[step % notes.length], 0.9, 0.15);
    }

    playHarmonicFinale() {
      const chord = [220, 293.33, 330, 440];
      chord.forEach((f, idx) => {
        setTimeout(() => this.playPluck(f, 2.4, 0.18), idx * 140);
      });
    }
  }

  // ------------------------------------------------------------------------
  // 3. Item Definitions & Game State
  // ------------------------------------------------------------------------
  const ITEM_DEFS = {
    tuning_fork: {
      id: "tuning_fork",
      name: "Bone Tuning Fork",
      desc: "Carved ivory-bone fork tuned to A3 (220 Hz). Strikes true against bronze.",
    },
    raw_shuttle: {
      id: "raw_shuttle",
      name: "Linen Shuttle",
      desc: "Unbleached boat shuttle wound with pale flax thread. Needs woad-indigo dye.",
    },
    indigo_shuttle: {
      id: "indigo_shuttle",
      name: "Indigo Shuttle",
      desc: "Deep woad-stained shuttle ready to carry the night-sky warp.",
    },
    saffron_yarn: {
      id: "saffron_yarn",
      name: "Saffron Skein",
      desc: "Sun-gold wool skein scented with dried cedar and saffron.",
    },
    brass_bridge: {
      id: "brass_bridge",
      name: "Brass Bridge & Gold",
      desc: "Movable monochord bridge paired with a spool of spun gold silk.",
    },
  };

  function createInitialState() {
    return {
      mode: "title", // 'title' | 'loft' | 'loom' | 'epilogue'
      time: 0,
      showCodex: false,
      selectedItem: null,
      inventory: [],
      flags: {
        deskChecked: false,
        codexRead: false,
        spindleTaken: false,
        shuttleDyed: false,
        saffronTaken: false,
        chestOpened: false,
        loomStrung: false,
        tapestryCompleted: false,
      },
      player: {
        x: 340,
        y: 396,
        vx: 0,
        vy: 0,
        facing: 1, // 1 right, -1 left
        walkCycle: 0,
        stepTimer: 0,
        target: null, // { x, y, onArrive }
      },
      dialogue: {
        speaker: "Elara the Apprentice",
        text: "Welcome to the G1278 Weaving Loft. Gather the missing threads and tune the Great Loom Monochord.",
        timer: 7.5,
      },
      hoveredHotspot: null,
      loom: {
        // Initial dissonant/slack positions
        notches: [3, 4, 3, 2],
        vibrations: [0, 0, 0, 0],
        activeString: 0,
        weaving: false,
        weaveProgress: 0,
        weavePassTimer: 0,
        weavePassCount: 0,
      },
      particles: createAmbientParticles(),
    };
  }

  function createAmbientParticles() {
    const dust = [];
    for (let i = 0; i < 42; i++) {
      dust.push({
        type: "dust",
        x: 155 + Math.random() * 340,
        y: 70 + Math.random() * 340,
        r: 1 + Math.random() * 1.8,
        speedY: -4 - Math.random() * 8,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.15 + Math.random() * 0.45,
      });
    }
    const steam = [];
    for (let i = 0; i < 16; i++) {
      steam.push({
        type: "steam",
        x: 78 + Math.random() * 68,
        y: 255 - Math.random() * 55,
        r: 4 + Math.random() * 8,
        speedY: -12 - Math.random() * 10,
        alpha: 0.08 + Math.random() * 0.16,
      });
    }
    return { dust, steam };
  }

  // ------------------------------------------------------------------------
  // 4. Loft Hotspots (Single-Screen Interactive Stations)
  // ------------------------------------------------------------------------
  const HOTSPOTS = [
    {
      id: "dye_vats",
      label: "Indigo Dye Vats",
      rect: { x: 46, y: 230, w: 122, h: 122 },
      walkTo: { x: 146, y: 382 },
      interact(state, audio, helpers) {
        if (state.flags.shuttleDyed) {
          helpers.say("Dye Vats", "The woad-indigo bath steams gently. Your shuttle already holds its deep midnight hue.");
          return;
        }
        if (helpers.hasItem("raw_shuttle")) {
          helpers.removeItem("raw_shuttle");
          helpers.addItem("indigo_shuttle");
          state.flags.shuttleDyed = true;
          audio.playPickup();
          helpers.say("Indigo Dye Vat", "You dip the linen shuttle into the simmering woad bath. It emerges stained deep celestial indigo!");
        } else {
          helpers.say("Indigo Dye Vat", "Warm woad-indigo ripples in the copper vat. Bring an unbleached linen shuttle here to dye it.");
        }
      },
    },
    {
      id: "drafting_desk",
      label: "Drafting Desk & Codex",
      rect: { x: 185, y: 245, w: 132, h: 105 },
      walkTo: { x: 250, y: 382 },
      interact(state, audio, helpers) {
        if (!state.flags.deskChecked) {
          state.flags.deskChecked = true;
          state.flags.codexRead = true;
          helpers.addItem("tuning_fork");
          audio.playPickup();
          helpers.say(
            "Drafting Desk",
            "Found the Bone Tuning Fork (A3)! You also copy the G1278 Ratio Codex (1:1, 3:4, 2:3, 1:2) — press [J] or 'Codex' anytime."
          );
        } else {
          state.showCodex = true;
          audio.playPluck(293.33, 0.6, 0.12);
          helpers.say(
            "Ratio Codex",
            "Sacred Loom Ratios: Crimson 1:1 · Saffron 3:4 · Indigo 2:3 · Gold 1:2."
          );
        }
      },
    },
    {
      id: "spindle_rack",
      label: "Spindle Rack",
      rect: { x: 345, y: 162, w: 102, h: 130 },
      walkTo: { x: 396, y: 342 },
      interact(state, audio, helpers) {
        if (!state.flags.spindleTaken) {
          state.flags.spindleTaken = true;
          helpers.addItem("raw_shuttle");
          audio.playPickup();
          helpers.say("Spindle Rack", "You take an unbleached Linen Shuttle from the carved pegboard. It needs indigo dye before weaving.");
        } else {
          helpers.say("Spindle Rack", "Chalk tally marks etched beside the pegs read: 'G1278 — Four Strings, One Chord.'");
        }
      },
    },
    {
      id: "great_loom",
      label: "Great Loom Monochord",
      rect: { x: 472, y: 92, w: 188, h: 258 },
      walkTo: { x: 566, y: 374 },
      interact(state, audio, helpers) {
        if (state.flags.tapestryCompleted) {
          audio.playHarmonicFinale();
          helpers.say("G1278 Tapestry", "The Astral Monochord Tapestry shimmers with woven starlight, humming softly in perfect fifths.");
          return;
        }
        const hasIndigo = helpers.hasItem("indigo_shuttle");
        const hasSaffron = helpers.hasItem("saffron_yarn");
        const hasBridge = helpers.hasItem("brass_bridge");

        if (hasIndigo && hasSaffron && hasBridge) {
          if (!state.flags.loomStrung) {
            state.flags.loomStrung = true;
            helpers.removeItem("indigo_shuttle");
            helpers.removeItem("saffron_yarn");
            helpers.removeItem("brass_bridge");
            audio.playLatchOpen();
          }
          state.mode = "loom";
          helpers.say("Loom Monochord", "Place each brass bridge at its Codex ratio, pluck to test the pitch, then weave the G1278 tapestry.");
        } else {
          const missing = [];
          if (!hasIndigo) missing.push("Indigo Shuttle");
          if (!hasSaffron) missing.push("Saffron Skein");
          if (!hasBridge) missing.push("Brass Bridge & Gold");
          audio.playPluck(146.8, 0.5, 0.12);
          helpers.say(
            "Great Loom",
            "The warp frame stands unstrung. Still needed: " + missing.join(", ") + "."
          );
        }
      },
    },
    {
      id: "wool_basket",
      label: "Cedar Wool Basket",
      rect: { x: 676, y: 318, w: 88, h: 74 },
      walkTo: { x: 678, y: 406 },
      interact(state, audio, helpers) {
        if (!state.flags.saffronTaken) {
          state.flags.saffronTaken = true;
          helpers.addItem("saffron_yarn");
          audio.playPickup();
          helpers.say("Cedar Basket", "Beneath folded linen swatches, you uncover a bright Saffron Skein!");
        } else {
          helpers.say("Cedar Basket", "Only cedar shavings and clipped wool ends remain inside the woven basket.");
        }
      },
    },
    {
      id: "resonance_chest",
      label: "Resonance Chest",
      rect: { x: 774, y: 244, w: 120, h: 112 },
      walkTo: { x: 760, y: 378 },
      interact(state, audio, helpers) {
        if (state.flags.chestOpened) {
          helpers.say("Resonance Chest", "The bronze acoustic latch rests open. Inside is a velvet groove where the Brass Bridge sat.");
          return;
        }
        if (helpers.hasItem("tuning_fork")) {
          state.flags.chestOpened = true;
          helpers.addItem("brass_bridge");
          audio.playLatchOpen();
          helpers.say(
            "Resonance Chest",
            "You strike the Bone Tuning Fork against the bronze latch plate! A pure A3 resonance springs the lock — revealing the Brass Bridge & Gold Silk!"
          );
        } else {
          audio.playPluck(165, 0.35, 0.1);
          helpers.say(
            "Resonance Chest",
            "Sealed by a bronze harmonic plate engraved 'A3'. A pure tuning fork tone would vibrate the catch open."
          );
        }
      },
    },
  ];

  // ------------------------------------------------------------------------
  // 5. Canvas, HUD Elements & State Helpers
  // ------------------------------------------------------------------------
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const btnJournal = document.getElementById("btnJournal");
  const btnAudio = document.getElementById("btnAudio");
  const btnReset = document.getElementById("btnReset");

  const audio = new AudioEngine();
  let state = createInitialState();

  const keys = Object.create(null);
  let pointer = { x: 0, y: 0, down: false };

  const helpers = {
    hasItem(id) {
      return state.inventory.includes(id);
    },
    addItem(id) {
      if (!state.inventory.includes(id)) {
        state.inventory.push(id);
        state.selectedItem = id;
      }
    },
    removeItem(id) {
      state.inventory = state.inventory.filter((item) => item !== id);
      if (state.selectedItem === id) {
        state.selectedItem = state.inventory[0] || null;
      }
    },
    say(speaker, text, duration = 7.0) {
      state.dialogue = { speaker, text, timer: duration };
    },
  };

  function resetGame() {
    state = createInitialState();
    state.mode = "loft";
    btnJournal.textContent = "Codex";
  }

  // ------------------------------------------------------------------------
  // 6. Input Handling (Keyboard + Mouse mapped cleanly to 960x540)
  // ------------------------------------------------------------------------
  function toCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((clientY - rect.top) / rect.height) * CANVAS_H,
    };
  }

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function findNearestHotspot(x, y, maxDist = 85) {
    let best = null;
    let bestDist = maxDist;
    for (const hs of HOTSPOTS) {
      const cx = hs.walkTo.x;
      const cy = hs.walkTo.y;
      const d = Math.hypot(x - cx, y - cy);
      if (d < bestDist) {
        bestDist = d;
        best = hs;
      }
    }
    return best;
  }

  function triggerHotspot(hs) {
    if (!hs) return;
    const dist = Math.hypot(state.player.x - hs.walkTo.x, state.player.y - hs.walkTo.y);
    if (dist <= 32) {
      state.player.facing = hs.rect.x + hs.rect.w / 2 >= state.player.x ? 1 : -1;
      hs.interact(state, audio, helpers);
    } else {
      state.player.target = {
        x: hs.walkTo.x,
        y: hs.walkTo.y,
        onArrive: () => {
          state.player.facing = hs.rect.x + hs.rect.w / 2 >= state.player.x ? 1 : -1;
          hs.interact(state, audio, helpers);
        },
      };
    }
  }

  // Monochord board geometry for mouse & keyboard interaction
  function getLoomGeometry() {
    const board = { x: 130, y: 72, w: 700, h: 374 };
    const stringLeft = 290;
    const stringRight = 760;
    const stringLen = stringRight - stringLeft;
    const stringYs = [152, 208, 264, 320];
    return { board, stringLeft, stringRight, stringLen, stringYs };
  }

  function pluckLoomString(idx) {
    const notchIdx = state.loom.notches[idx];
    const ratio = MONOCHORD_NOTCHES[notchIdx].ratio;
    const freq = 220 / ratio;
    state.loom.vibrations[idx] = 1.0;
    audio.playPluck(freq, 1.5, 0.22);
  }

  function isLoomSolved() {
    return LOOM_STRINGS.every((s, idx) => state.loom.notches[idx] === s.targetNotch);
  }

  function startWeaving() {
    if (!isLoomSolved() || state.loom.weaving) return;
    state.loom.weaving = true;
    state.loom.weaveProgress = 0;
    state.loom.weavePassTimer = 0;
    state.loom.weavePassCount = 0;
    audio.playWeavePass(0);
    helpers.say("Loom Monochord", "All four strings sing in Pythagorean harmony! Weaving tapestry G1278...");
  }

  function handleCanvasClick(pos) {
    audio.ensureContext();

    if (state.mode === "title") {
      state.mode = "loft";
      audio.playPluck(220, 1.2, 0.16);
      return;
    }

    if (state.mode === "epilogue") {
      // Restart button inside epilogue card
      if (pointInRect(pos.x, pos.y, { x: 315, y: 356, w: 155, h: 42 })) {
        resetGame();
        audio.playPluck(330, 0.8, 0.15);
      } else if (pointInRect(pos.x, pos.y, { x: 490, y: 356, w: 155, h: 42 })) {
        state.mode = "loft";
      }
      return;
    }

    if (state.showCodex) {
      state.showCodex = false;
      return;
    }

    if (state.mode === "loom") {
      handleLoomClick(pos);
      return;
    }

    // Inventory bar click check (y >= 468)
    if (pos.y >= 468) {
      for (let i = 0; i < 5; i++) {
        const slotX = 24 + i * 56;
        const slotY = 478;
        if (pointInRect(pos.x, pos.y, { x: slotX, y: slotY, w: 48, h: 48 })) {
          const itemId = state.inventory[i];
          if (itemId) {
            state.selectedItem = itemId;
            const def = ITEM_DEFS[itemId];
            helpers.say(def.name, def.desc);
            audio.playPluck(392, 0.35, 0.08);
          }
          return;
        }
      }
      return;
    }

    // Check hotspot click
    for (let i = HOTSPOTS.length - 1; i >= 0; i--) {
      const hs = HOTSPOTS[i];
      if (pointInRect(pos.x, pos.y, hs.rect)) {
        triggerHotspot(hs);
        return;
      }
    }

    // Otherwise walk to clicked floor point
    const clamped = clampToFloor(pos.x, pos.y);
    state.player.target = { x: clamped.x, y: clamped.y, onArrive: null };
  }

  function handleLoomClick(pos) {
    if (state.loom.weaving) return;
    const { board, stringLeft, stringLen, stringYs } = getLoomGeometry();

    // Close / Return to Loft button
    if (pointInRect(pos.x, pos.y, { x: board.x + board.w - 118, y: board.y + 14, w: 100, h: 28 })) {
      state.mode = "loft";
      return;
    }

    // Weave Tapestry button
    const weaveBtn = { x: board.x + board.w / 2 - 115, y: board.y + board.h - 54, w: 230, h: 38 };
    if (pointInRect(pos.x, pos.y, weaveBtn)) {
      if (isLoomSolved()) {
        startWeaving();
      } else {
        audio.playPluck(155, 0.4, 0.14);
        helpers.say("Loom Monochord", "The chord is still out of tune. Match all 4 bridges to the Codex ratios (1:1, 3:4, 2:3, 1:2).");
      }
      return;
    }

    // Click on string notch or pluck button
    for (let i = 0; i < LOOM_STRINGS.length; i++) {
      const sy = stringYs[i];
      // Pluck button on left
      if (pointInRect(pos.x, pos.y, { x: board.x + 22, y: sy - 16, w: 128, h: 32 })) {
        state.loom.activeString = i;
        pluckLoomString(i);
        return;
      }
      // String notch zone
      if (Math.abs(pos.y - sy) <= 22 && pos.x >= stringLeft - 24 && pos.x <= stringLeft + stringLen + 24) {
        state.loom.activeString = i;
        let bestNotch = 0;
        let bestDist = Infinity;
        MONOCHORD_NOTCHES.forEach((n, nIdx) => {
          const nx = stringLeft + n.ratio * stringLen;
          const d = Math.abs(pos.x - nx);
          if (d < bestDist) {
            bestDist = d;
            bestNotch = nIdx;
          }
        });
        state.loom.notches[i] = bestNotch;
        pluckLoomString(i);
        return;
      }
    }
  }

  canvas.addEventListener("mousemove", (e) => {
    const pos = toCanvasCoords(e.clientX, e.clientY);
    pointer.x = pos.x;
    pointer.y = pos.y;
    if (state.mode === "loft" && !state.showCodex) {
      state.hoveredHotspot = null;
      for (let i = HOTSPOTS.length - 1; i >= 0; i--) {
        if (pointInRect(pos.x, pos.y, HOTSPOTS[i].rect)) {
          state.hoveredHotspot = HOTSPOTS[i];
          break;
        }
      }
    } else {
      state.hoveredHotspot = null;
    }
  });

  canvas.addEventListener("mousedown", (e) => {
    pointer.down = true;
    canvas.focus();
    const pos = toCanvasCoords(e.clientX, e.clientY);
    handleCanvasClick(pos);
  });

  window.addEventListener("mouseup", () => {
    pointer.down = false;
  });

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    keys[key] = true;

    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      e.preventDefault();
    }

    audio.ensureContext();

    if (state.mode === "title") {
      if (key === "enter" || key === " ") {
        state.mode = "loft";
        audio.playPluck(220, 1.2, 0.16);
      }
      return;
    }

    if (key === "m") {
      const on = audio.toggle();
      btnAudio.textContent = on ? "Sound: On" : "Sound: Off";
      return;
    }

    if (key === "j" && state.mode !== "epilogue") {
      state.showCodex = !state.showCodex;
      return;
    }

    if (key === "escape") {
      if (state.showCodex) {
        state.showCodex = false;
      } else if (state.mode === "loom" && !state.loom.weaving) {
        state.mode = "loft";
      }
      return;
    }

    if (state.mode === "loom" && !state.loom.weaving) {
      if (key === "arrowup" || key === "w") {
        state.loom.activeString = (state.loom.activeString + 3) % 4;
      } else if (key === "arrowdown" || key === "s") {
        state.loom.activeString = (state.loom.activeString + 1) % 4;
      } else if (key === "arrowleft" || key === "a") {
        const s = state.loom.activeString;
        state.loom.notches[s] = Math.max(0, state.loom.notches[s] - 1);
        pluckLoomString(s);
      } else if (key === "arrowright" || key === "d") {
        const s = state.loom.activeString;
        state.loom.notches[s] = Math.min(MONOCHORD_NOTCHES.length - 1, state.loom.notches[s] + 1);
        pluckLoomString(s);
      } else if (key === " " || key === "e") {
        pluckLoomString(state.loom.activeString);
      } else if (key === "enter" && isLoomSolved()) {
        startWeaving();
      } else if (["1", "2", "3", "4"].includes(key)) {
        const idx = Number(key) - 1;
        state.loom.activeString = idx;
        pluckLoomString(idx);
      }
      return;
    }

    if (state.mode === "loft" && !state.showCodex) {
      if (key === "e" || key === " ") {
        const near = findNearestHotspot(state.player.x, state.player.y, 92);
        if (near) {
          triggerHotspot(near);
        }
      } else if (["1", "2", "3", "4", "5"].includes(key)) {
        const idx = Number(key) - 1;
        const itemId = state.inventory[idx];
        if (itemId) {
          state.selectedItem = itemId;
          helpers.say(ITEM_DEFS[itemId].name, ITEM_DEFS[itemId].desc);
        }
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  btnJournal.addEventListener("click", () => {
    if (state.mode === "title") state.mode = "loft";
    state.showCodex = !state.showCodex;
    canvas.focus();
  });

  btnAudio.addEventListener("click", () => {
    const on = audio.toggle();
    btnAudio.textContent = on ? "Sound: On" : "Sound: Off";
    canvas.focus();
  });

  btnReset.addEventListener("click", () => {
    resetGame();
    canvas.focus();
  });

  // ------------------------------------------------------------------------
  // 7. Physics, Collision & Simulation Update
  // ------------------------------------------------------------------------
  function clampToFloor(x, y) {
    let cx = Math.max(FLOOR_BOUNDS.minX, Math.min(FLOOR_BOUNDS.maxX, x));
    let cy = Math.max(FLOOR_BOUNDS.minY, Math.min(FLOOR_BOUNDS.maxY, y));
    for (const box of OBSTACLES) {
      if (cx > box.x && cx < box.x + box.w && cy > box.y && cy < box.y + box.h) {
        const dTop = Math.abs(cy - box.y);
        const dBottom = Math.abs(box.y + box.h - cy);
        const dLeft = Math.abs(cx - box.x);
        const dRight = Math.abs(box.x + box.w - cx);
        const min = Math.min(dTop, dBottom, dLeft, dRight);
        if (min === dBottom) cy = box.y + box.h;
        else if (min === dTop) cy = box.y;
        else if (min === dLeft) cx = box.x;
        else cx = box.x + box.w;
      }
    }
    return { x: cx, y: cy };
  }

  function update(dt) {
    state.time += dt;

    // Dialogue decay
    if (state.dialogue && state.dialogue.timer > 0) {
      state.dialogue.timer = Math.max(0, state.dialogue.timer - dt);
    }

    // Ambient loft particles
    for (const d of state.particles.dust) {
      d.y += d.speedY * dt;
      d.x += Math.sin(state.time * 0.9 + d.drift) * 6 * dt;
      if (d.y < 55) {
        d.y = 415;
        d.x = 155 + Math.random() * 340;
      }
    }
    for (const s of state.particles.steam) {
      s.y += s.speedY * dt;
      s.x += Math.sin(state.time * 2 + s.y * 0.08) * 8 * dt;
      if (s.y < 175) {
        s.y = 258;
        s.x = 78 + Math.random() * 68;
      }
    }

    // Loom string vibration decay & weaving sequence
    if (state.mode === "loom") {
      for (let i = 0; i < 4; i++) {
        state.loom.vibrations[i] = Math.max(0, state.loom.vibrations[i] - dt * 1.1);
      }
      if (state.loom.weaving) {
        state.loom.weaveProgress += dt * 0.28;
        state.loom.weavePassTimer += dt;
        if (state.loom.weavePassTimer >= 0.48 && state.loom.weavePassCount < 7) {
          state.loom.weavePassTimer = 0;
          state.loom.weavePassCount += 1;
          state.loom.vibrations[state.loom.weavePassCount % 4] = 0.85;
          audio.playWeavePass(state.loom.weavePassCount);
        }
        if (state.loom.weaveProgress >= 1) {
          state.loom.weaving = false;
          state.flags.tapestryCompleted = true;
          state.mode = "epilogue";
          audio.playHarmonicFinale();
          helpers.say(
            "G1278 Complete",
            "The Astral Monochord Tapestry is woven — its four harmonic threads resound across the loft."
          );
        }
      }
      return;
    }

    if (state.mode !== "loft" || state.showCodex) return;

    // Player keyboard movement
    let dx = 0;
    let dy = 0;
    if (keys["a"] || keys["arrowleft"]) dx -= 1;
    if (keys["d"] || keys["arrowright"]) dx += 1;
    if (keys["w"] || keys["arrowup"]) dy -= 1;
    if (keys["s"] || keys["arrowdown"]) dy += 1;

    const speed = 185;
    let moving = false;

    if (dx !== 0 || dy !== 0) {
      // Cancel auto-walk target on manual movement
      state.player.target = null;
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      const next = clampToFloor(state.player.x + dx * speed * dt, state.player.y + dy * speed * dt);
      state.player.x = next.x;
      state.player.y = next.y;
      if (dx !== 0) state.player.facing = dx > 0 ? 1 : -1;
      moving = true;
    } else if (state.player.target) {
      const tx = state.player.target.x - state.player.x;
      const ty = state.player.target.y - state.player.y;
      const dist = Math.hypot(tx, ty);
      if (dist <= 6) {
        const cb = state.player.target.onArrive;
        state.player.x = state.player.target.x;
        state.player.y = state.player.target.y;
        state.player.target = null;
        if (cb) cb();
      } else {
        const step = Math.min(dist, speed * dt);
        const nx = (tx / dist) * step;
        const ny = (ty / dist) * step;
        const next = clampToFloor(state.player.x + nx, state.player.y + ny);
        if (Math.hypot(next.x - state.player.x, next.y - state.player.y) < 0.25) {
          // Blocked by furniture edge; try sliding along whichever axis is freer
          const slideX = clampToFloor(state.player.x + Math.sign(tx) * step, state.player.y);
          const slideY = clampToFloor(state.player.x, state.player.y + Math.sign(ty) * step);
          if (Math.hypot(slideX.x - state.player.x, slideX.y - state.player.y) >= 0.25) {
            state.player.x = slideX.x;
          } else if (Math.hypot(slideY.x - state.player.x, slideY.y - state.player.y) >= 0.25) {
            state.player.y = slideY.y;
          } else {
            state.player.target = null;
          }
        } else {
          state.player.x = next.x;
          state.player.y = next.y;
        }
        if (Math.abs(tx) > 2) state.player.facing = tx > 0 ? 1 : -1;
        moving = true;
      }
    }

    if (moving) {
      state.player.walkCycle += dt * 11;
      state.player.stepTimer += dt;
      if (state.player.stepTimer >= 0.34) {
        state.player.stepTimer = 0;
        audio.playStep();
      }
    } else {
      state.player.walkCycle = 0;
      state.player.stepTimer = 0.2;
    }
  }

  // ------------------------------------------------------------------------
  // 8. Canvas Rendering
  // ------------------------------------------------------------------------
  function render() {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    drawLoftEnvironment();
    drawHotspots();
    drawPlayer();
    drawSunbeamsAndDust();
    drawBottomHUD();

    if (state.mode === "loom") {
      drawLoomOverlay();
    } else if (state.showCodex) {
      drawCodexModal();
    } else if (state.mode === "title") {
      drawTitleOverlay();
    } else if (state.mode === "epilogue") {
      drawEpilogueOverlay();
    }
  }

  function drawLoftEnvironment() {
    // 1. Back wall plaster & warm timber gradient
    const wallGrad = ctx.createLinearGradient(0, 0, 0, 340);
    wallGrad.addColorStop(0, "#1c130d");
    wallGrad.addColorStop(0.55, "#2f2117");
    wallGrad.addColorStop(1, "#3b291c");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, CANVAS_W, 336);

    // Subtle plaster texture panels between timber studs
    ctx.fillStyle = "#3a2a1e";
    for (let x = 44; x < CANVAS_W - 44; x += 145) {
      ctx.fillRect(x, 65, 118, 260);
      ctx.strokeStyle = "#261910";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 65, 118, 260);
    }

    // 2. Arched Clerestory Window (twilight blue-gold sky)
    drawClerestoryWindow(192, 42, 118, 170);

    // 3. Perspective Plank Loft Floor
    const floorGrad = ctx.createLinearGradient(0, 326, 0, 470);
    floorGrad.addColorStop(0, "#46301f");
    floorGrad.addColorStop(1, "#2a1b11");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 326, CANVAS_W, 144);

    // Floorboards perspective lines
    ctx.strokeStyle = "rgba(18, 10, 6, 0.52)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 12; i++) {
      const topX = 40 + i * 74;
      const botX = -60 + i * 92;
      ctx.beginPath();
      ctx.moveTo(topX, 326);
      ctx.lineTo(botX, 468);
      ctx.stroke();
    }
    // Horizontal plank seams
    for (let y = 352; y < 465; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_W, y);
      ctx.stroke();
    }

    // Woven runner rug in the center of the loft
    drawFloorRug(320, 370, 315, 76);

    // 4. Timber Rafters & Sloped Ceiling Beams
    ctx.fillStyle = "#19110b";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(CANVAS_W, 0);
    ctx.lineTo(CANVAS_W, 52);
    ctx.lineTo(0, 52);
    ctx.closePath();
    ctx.fill();

    // Diagonal roof trusses
    ctx.strokeStyle = "#241810";
    ctx.lineWidth = 16;
    for (let x = 90; x <= 870; x += 195) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 42, 72);
      ctx.stroke();
    }

    // Hanging yarn hanks from ceiling beam
    drawHangingSkeins();

    // 5. Candle Sconces on walls
    drawCandleSconce(158, 178);
    drawCandleSconce(722, 168);
  }

  function drawClerestoryWindow(x, y, w, h) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + w / 2);
    ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();

    const skyGrad = ctx.createLinearGradient(x, y, x, y + h);
    skyGrad.addColorStop(0, "#354970");
    skyGrad.addColorStop(0.55, "#7d6864");
    skyGrad.addColorStop(1, "#e5b064");
    ctx.fillStyle = skyGrad;
    ctx.fill();

    // Leaded diamond/grid mullions
    ctx.strokeStyle = "#241810";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h * 0.45);
    ctx.lineTo(x + w, y + h * 0.45);
    ctx.moveTo(x, y + h * 0.72);
    ctx.lineTo(x + w, y + h * 0.72);
    ctx.stroke();

    // Stone sill
    ctx.fillStyle = "#5a4636";
    ctx.fillRect(x - 8, y + h - 4, w + 16, 12);
    ctx.restore();
  }

  function drawFloorRug(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = "#5e2824";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#d4a853";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
    ctx.fillStyle = "#2b4266";
    ctx.fillRect(x + 18, y + 14, w - 36, h - 28);
    // Diamond motif
    ctx.fillStyle = "#d4a853";
    for (let cx = x + 52; cx < x + w - 30; cx += 52) {
      ctx.beginPath();
      ctx.moveTo(cx, y + h / 2 - 11);
      ctx.lineTo(cx + 12, y + h / 2);
      ctx.lineTo(cx, y + h / 2 + 11);
      ctx.lineTo(cx - 12, y + h / 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHangingSkeins() {
    const colors = ["#b6463b", "#d99b26", "#3b659e", "#6d8f5e", "#c97b49"];
    for (let i = 0; i < colors.length; i++) {
      const sx = 355 + i * 24;
      const sy = 56 + (i % 2) * 8;
      ctx.strokeStyle = "#5b412c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, 48);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.ellipse(sx, sy + 20, 7, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCandleSconce(x, y) {
    const flicker = Math.sin(state.time * 9 + x) * 1.5;
    const glow = ctx.createRadialGradient(x, y - 14, 2, x, y - 14, 54 + flicker * 2);
    glow.addColorStop(0, "rgba(255, 205, 110, 0.42)");
    glow.addColorStop(1, "rgba(255, 160, 60, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y - 14, 56, 0, Math.PI * 2);
    ctx.fill();

    // Brass bracket & candle
    ctx.fillStyle = "#7a5b2b";
    ctx.fillRect(x - 6, y, 12, 5);
    ctx.fillStyle = "#e8d9b5";
    ctx.fillRect(x - 3, y - 12, 6, 12);
    ctx.fillStyle = "#ffd972";
    ctx.beginPath();
    ctx.ellipse(x, y - 16 + flicker * 0.3, 3.2, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHotspots() {
    drawDyeVats();
    drawDraftingDesk();
    drawSpindleRack();
    drawGreatLoom();
    drawWoolBasket();
    drawResonanceChest();

    // Highlight hovered or nearby hotspot
    const target = state.hoveredHotspot || (state.mode === "loft" ? findNearestHotspot(state.player.x, state.player.y, 70) : null);
    if (target && state.mode === "loft" && !state.showCodex) {
      const r = target.rect;
      ctx.save();
      ctx.strokeStyle = "rgba(243, 207, 122, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6);
      ctx.setLineDash([]);

      // Floating nameplate
      ctx.font = "600 13px Georgia, serif";
      const tw = ctx.measureText(target.label).width + 18;
      const lx = Math.max(12, Math.min(CANVAS_W - tw - 12, r.x + r.w / 2 - tw / 2));
      const ly = Math.max(14, r.y - 28);
      ctx.fillStyle = "rgba(22, 15, 10, 0.88)";
      ctx.fillRect(lx, ly, tw, 22);
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 1;
      ctx.strokeRect(lx, ly, tw, 22);
      ctx.fillStyle = PALETTE.parchment;
      ctx.textAlign = "center";
      ctx.fillText(target.label, lx + tw / 2, ly + 15);
      ctx.restore();
    }
  }

  function drawDyeVats() {
    // Timber bench
    ctx.fillStyle = "#48301e";
    ctx.fillRect(48, 294, 120, 56);
    ctx.fillStyle = "#312014";
    ctx.fillRect(54, 314, 12, 36);
    ctx.fillRect(148, 314, 12, 36);

    // Copper indigo vat
    ctx.fillStyle = "#8a5330";
    ctx.beginPath();
    ctx.ellipse(106, 286, 42, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1d375c";
    ctx.beginPath();
    ctx.ellipse(106, 272, 36, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#d4a853";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle animated dye ripples
    ctx.strokeStyle = "rgba(120, 175, 240, 0.45)";
    ctx.lineWidth = 1.2;
    const ripple = (state.time * 12) % 24;
    ctx.beginPath();
    ctx.ellipse(106, 272, 6 + ripple, 2 + ripple * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Rising steam
    for (const s of state.particles.steam) {
      ctx.fillStyle = `rgba(215, 228, 248, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDraftingDesk() {
    // Desk legs & top
    ctx.fillStyle = "#3c2718";
    ctx.fillRect(194, 298, 12, 52);
    ctx.fillRect(298, 298, 12, 52);
    ctx.fillStyle = "#624129";
    ctx.fillRect(184, 282, 136, 22);
    ctx.strokeStyle = "#24170e";
    ctx.lineWidth = 2;
    ctx.strokeRect(184, 282, 136, 22);

    // Open Codex parchment
    ctx.fillStyle = PALETTE.parchment;
    ctx.beginPath();
    ctx.moveTo(202, 286);
    ctx.lineTo(256, 280);
    ctx.lineTo(262, 298);
    ctx.lineTo(204, 302);
    ctx.closePath();
    ctx.fill();

    // Ink lines on parchment
    ctx.strokeStyle = "#6b4c35";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(212, 290);
    ctx.lineTo(248, 286);
    ctx.moveTo(212, 295);
    ctx.lineTo(246, 292);
    ctx.stroke();

    // Bone Tuning Fork (visible until collected)
    if (!state.flags.deskChecked) {
      ctx.strokeStyle = "#f4ebd7";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(276, 292);
      ctx.lineTo(288, 285);
      ctx.moveTo(288, 285);
      ctx.lineTo(298, 276);
      ctx.moveTo(288, 285);
      ctx.lineTo(302, 284);
      ctx.stroke();
    }
  }

  function drawSpindleRack() {
    // Wall-mounted wooden frame
    ctx.fillStyle = "#4b3220";
    ctx.fillRect(352, 174, 88, 114);
    ctx.strokeStyle = "#26180f";
    ctx.lineWidth = 2;
    ctx.strokeRect(352, 174, 88, 114);

    // Shelves & bobbins
    for (let row = 0; row < 3; row++) {
      const sy = 204 + row * 34;
      ctx.fillStyle = "#6b472d";
      ctx.fillRect(356, sy, 80, 6);
      for (let col = 0; col < 3; col++) {
        ctx.fillStyle = row === 1 && col === 1 ? "#e6d8bc" : "#8b5c3b";
        ctx.fillRect(365 + col * 24, sy - 16, 10, 16);
      }
    }

    // Raw Linen Shuttle hanging on peg until taken
    if (!state.flags.spindleTaken) {
      ctx.fillStyle = "#e6d6b5";
      ctx.beginPath();
      ctx.ellipse(422, 224, 15, 5, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#6a4d32";
      ctx.stroke();
    }
  }

  function drawGreatLoom() {
    const x = 478;
    const y = 96;
    const w = 176;
    const h = 250;

    // Uprights & crossbeams
    ctx.fillStyle = "#4d3320";
    ctx.fillRect(x, y, 16, h);
    ctx.fillRect(x + w - 16, y, 16, h);
    ctx.fillRect(x - 6, y, w + 12, 18); // Top beam
    ctx.fillRect(x - 8, y + h - 22, w + 16, 22); // Base beam

    // Carved G1278 emblem on top beam
    ctx.fillStyle = PALETTE.brass;
    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("G · 1278", x + w / 2, y + 13);

    // Inner warp area
    const innerX = x + 22;
    const innerY = y + 26;
    const innerW = w - 44;
    const innerH = h - 54;

    if (state.flags.tapestryCompleted) {
      // Completed glowing Astral Monochord Tapestry!
      const tapGrad = ctx.createLinearGradient(innerX, innerY, innerX, innerY + innerH);
      tapGrad.addColorStop(0, "#1c2d4f");
      tapGrad.addColorStop(0.5, "#2d4c7c");
      tapGrad.addColorStop(1, "#7c2e28");
      ctx.fillStyle = tapGrad;
      ctx.fillRect(innerX, innerY, innerW, innerH);

      // Woven golden geometric star & harmonic arcs
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(innerX + innerW / 2, innerY + innerH * 0.42, 34, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(innerX + innerW / 2, innerY + innerH * 0.42);
        ctx.lineTo(
          innerX + innerW / 2 + Math.cos(ang) * 44,
          innerY + innerH * 0.42 + Math.sin(ang) * 44
        );
        ctx.stroke();
      }
      // Harmonic wave bands at base
      ctx.strokeStyle = "#e2a732";
      ctx.beginPath();
      for (let px = 0; px <= innerW; px += 4) {
        const wy = innerY + innerH * 0.78 + Math.sin(px * 0.12 + state.time * 2) * 6;
        if (px === 0) ctx.moveTo(innerX + px, wy);
        else ctx.lineTo(innerX + px, wy);
      }
      ctx.stroke();
    } else {
      // Half-woven / unstrung loom
      ctx.fillStyle = "rgba(20, 14, 10, 0.55)";
      ctx.fillRect(innerX, innerY, innerW, innerH);

      // Base partial weave
      ctx.fillStyle = "#5c362c";
      ctx.fillRect(innerX, innerY + innerH - 42, innerW, 42);

      // 4 slack or strung warp chords
      const strColors = ["#8f3e38", "#b58b35", "#3d5e8c", "#b89c56"];
      for (let i = 0; i < 4; i++) {
        const sx = innerX + 20 + i * 30;
        ctx.strokeStyle = state.flags.loomStrung ? strColors[i] : "rgba(210, 195, 165, 0.35)";
        ctx.lineWidth = state.flags.loomStrung ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(sx, innerY);
        if (!state.flags.loomStrung) {
          ctx.quadraticCurveTo(sx + (i % 2 === 0 ? 8 : -8), innerY + innerH / 2, sx, innerY + innerH);
        } else {
          ctx.lineTo(sx, innerY + innerH);
        }
        ctx.stroke();
      }
    }
  }

  function drawWoolBasket() {
    const x = 684;
    const y = 334;
    // Wicker basket body
    ctx.fillStyle = "#7a5330";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 70, y);
    ctx.lineTo(x + 62, y + 48);
    ctx.lineTo(x + 8, y + 48);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#462c16";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Basket weave ribs
    ctx.strokeStyle = "#593b1f";
    for (let wy = y + 12; wy < y + 45; wy += 11) {
      ctx.beginPath();
      ctx.moveTo(x + 4, wy);
      ctx.lineTo(x + 66, wy);
      ctx.stroke();
    }

    // Saffron skein peeking out before taken
    if (!state.flags.saffronTaken) {
      ctx.fillStyle = PALETTE.saffron;
      ctx.beginPath();
      ctx.ellipse(x + 36, y + 2, 18, 9, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawResonanceChest() {
    const x = 782;
    const y = 278;
    const w = 104;
    const h = 68;

    // Chest body
    ctx.fillStyle = "#4c2e1c";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#26150c";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    // Lid (slightly ajar when opened)
    ctx.fillStyle = "#623d26";
    const lidOffset = state.flags.chestOpened ? -12 : 0;
    ctx.fillRect(x - 3, y - 16 + lidOffset, w + 6, 20);
    ctx.strokeRect(x - 3, y - 16 + lidOffset, w + 6, 20);

    // Brass straps & bronze acoustic latch
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(x + 14, y - 16 + lidOffset, 8, 20);
    ctx.fillRect(x + w - 22, y - 16 + lidOffset, 8, 20);

    // Circular bronze lock-plate
    ctx.fillStyle = state.flags.chestOpened ? "#5e7a56" : "#c79745";
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 14, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b1c0e";
    ctx.stroke();
  }

  function drawPlayer() {
    const p = state.player;
    const bob = Math.abs(Math.sin(p.walkCycle)) * 4;
    const legSwing = Math.sin(p.walkCycle) * 6;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    ctx.beginPath();
    ctx.ellipse(0, 2, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boots
    ctx.fillStyle = "#22160f";
    ctx.fillRect(-9 + legSwing * 0.4, -8, 7, 9);
    ctx.fillRect(2 - legSwing * 0.4, -8, 7, 9);

    // Cloak & tunic
    ctx.fillStyle = "#2f4e6e";
    ctx.beginPath();
    ctx.moveTo(-14, -10 - bob);
    ctx.lineTo(14, -10 - bob);
    ctx.lineTo(10, -48 - bob);
    ctx.lineTo(-10, -48 - bob);
    ctx.closePath();
    ctx.fill();

    // Saffron weaver's sash
    ctx.fillStyle = PALETTE.saffron;
    ctx.fillRect(-10, -28 - bob, 20, 5);

    // Head
    ctx.fillStyle = "#ebd0b2";
    ctx.beginPath();
    ctx.arc(0, -58 - bob, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Hood / Hair
    ctx.fillStyle = "#4d2f22";
    ctx.beginPath();
    ctx.arc(-p.facing * 2, -60 - bob, 11, Math.PI * 0.85, Math.PI * 2.15);
    ctx.fill();

    // Eye
    ctx.fillStyle = "#1b120c";
    ctx.beginPath();
    ctx.arc(p.facing * 4.5, -58 - bob, 1.7, 0, Math.PI * 2);
    ctx.fill();

    // Warm small lantern or shuttle glow held at side
    ctx.fillStyle = "rgba(243, 207, 122, 0.85)";
    ctx.beginPath();
    ctx.arc(p.facing * 13, -30 - bob, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSunbeamsAndDust() {
    ctx.save();
    const beamGrad = ctx.createLinearGradient(220, 60, 480, 430);
    beamGrad.addColorStop(0, "rgba(246, 206, 126, 0.16)");
    beamGrad.addColorStop(1, "rgba(246, 206, 126, 0.0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(192, 120);
    ctx.lineTo(310, 120);
    ctx.lineTo(525, 445);
    ctx.lineTo(285, 445);
    ctx.closePath();
    ctx.fill();

    for (const d of state.particles.dust) {
      ctx.fillStyle = `rgba(255, 234, 185, ${d.alpha})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBottomHUD() {
    // Tray background
    ctx.fillStyle = "#18110c";
    ctx.fillRect(0, 468, CANVAS_W, 72);
    ctx.strokeStyle = "#4d3726";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 468);
    ctx.lineTo(CANVAS_W, 468);
    ctx.stroke();

    // 5 Inventory Slots
    for (let i = 0; i < 5; i++) {
      const sx = 24 + i * 56;
      const sy = 479;
      const itemId = state.inventory[i];
      const isSelected = itemId && state.selectedItem === itemId;

      ctx.fillStyle = isSelected ? "#3a291b" : "#241911";
      ctx.fillRect(sx, sy, 48, 48);
      ctx.strokeStyle = isSelected ? PALETTE.brassBright : "#5c422c";
      ctx.lineWidth = isSelected ? 2 : 1.2;
      ctx.strokeRect(sx, sy, 48, 48);

      // Slot number badge
      ctx.fillStyle = "rgba(181, 165, 138, 0.55)";
      ctx.font = "10px Georgia, serif";
      ctx.textAlign = "left";
      ctx.fillText(String(i + 1), sx + 4, sy + 11);

      if (itemId) {
        drawItemIcon(itemId, sx + 24, sy + 26);
      }
    }

    // Dialogue / Narrative Box
    const dx = 318;
    const dy = 476;
    const dw = 485;
    const dh = 54;
    ctx.fillStyle = "#221710";
    ctx.fillRect(dx, dy, dw, dh);
    ctx.strokeStyle = "#523b28";
    ctx.lineWidth = 1;
    ctx.strokeRect(dx, dy, dw, dh);

    if (state.dialogue) {
      ctx.fillStyle = PALETTE.brass;
      ctx.font = "bold 12px Georgia, serif";
      ctx.textAlign = "left";
      ctx.fillText(state.dialogue.speaker, dx + 10, dy + 16);

      ctx.fillStyle = PALETTE.parchment;
      ctx.font = "12.5px Georgia, serif";
      drawWrappedText(state.dialogue.text, dx + 10, dy + 32, dw - 20, 15);
    }

    // Progress Pill on far right
    const readyCount = [
      helpers.hasItem("indigo_shuttle") || state.flags.loomStrung,
      helpers.hasItem("saffron_yarn") || state.flags.loomStrung,
      helpers.hasItem("brass_bridge") || state.flags.loomStrung,
      state.flags.tapestryCompleted,
    ].filter(Boolean).length;

    const px = 816;
    const py = 478;
    ctx.fillStyle = "#251a12";
    ctx.fillRect(px, py, 128, 50);
    ctx.strokeStyle = PALETTE.brass;
    ctx.strokeRect(px, py, 128, 50);

    ctx.fillStyle = PALETTE.brass;
    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("LOOM PROGRESS", px + 64, py + 18);

    ctx.fillStyle = state.flags.tapestryCompleted ? "#84d198" : PALETTE.parchment;
    ctx.font = "13px Georgia, serif";
    const statusText = state.flags.tapestryCompleted
      ? "G1278 Woven!"
      : `Parts: ${Math.min(3, readyCount)} / 3`;
    ctx.fillText(statusText, px + 64, py + 37);
  }

  function drawItemIcon(itemId, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    if (itemId === "tuning_fork") {
      ctx.strokeStyle = "#f4ebd7";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-10, 10);
      ctx.lineTo(-1, 1);
      ctx.lineTo(10, -10);
      ctx.moveTo(-1, 1);
      ctx.lineTo(11, -1);
      ctx.stroke();
    } else if (itemId === "raw_shuttle" || itemId === "indigo_shuttle") {
      ctx.fillStyle = itemId === "indigo_shuttle" ? "#3b6bb0" : "#e5d5b4";
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 6, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d4a853";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (itemId === "saffron_yarn") {
      ctx.fillStyle = PALETTE.saffron;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#8d5d10";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0.3, Math.PI * 1.6);
      ctx.stroke();
    } else if (itemId === "brass_bridge") {
      ctx.fillStyle = PALETTE.brassBright;
      ctx.beginPath();
      ctx.moveTo(-11, 10);
      ctx.lineTo(0, -10);
      ctx.lineTo(11, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fff1b8";
      ctx.beginPath();
      ctx.arc(8, -6, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWrappedText(text, x, y, maxWidth, lineHeight) {
    const words = text.split(" ");
    let line = "";
    let cy = y;
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, cy);
        line = words[i];
        cy += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, cy);
  }

  // ------------------------------------------------------------------------
  // 9. Monochord Tuning & Weaving Modal (Stage 2)
  // ------------------------------------------------------------------------
  function drawLoomOverlay() {
    ctx.fillStyle = "rgba(10, 7, 5, 0.78)";
    ctx.fillRect(0, 0, CANVAS_W, 468);

    const { board, stringLeft, stringRight, stringLen, stringYs } = getLoomGeometry();

    // Wooden soundbox frame
    ctx.fillStyle = "#2b1d14";
    ctx.fillRect(board.x, board.y, board.w, board.h);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(board.x, board.y, board.w, board.h);

    // Header
    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 18px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText("LOOM MONOCHORD — HARMONIC TUNING", board.x + 24, board.y + 34);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "12px Georgia, serif";
    ctx.fillText(
      "Click a notch or use Arrow Keys + Space to slide bridges to the Codex ratios (1:1, 3:4, 2:3, 1:2).",
      board.x + 24,
      board.y + 54
    );

    // Return button
    ctx.fillStyle = "#3a281b";
    ctx.fillRect(board.x + board.w - 118, board.y + 14, 100, 28);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(board.x + board.w - 118, board.y + 14, 100, 28);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "12px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("Back to Loft", board.x + board.w - 68, board.y + 32);

    // Fretboard notch ruler guides
    ctx.font = "bold 11px Georgia, serif";
    MONOCHORD_NOTCHES.forEach((n) => {
      const nx = stringLeft + n.ratio * stringLen;
      ctx.strokeStyle = "rgba(212, 168, 83, 0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(nx, 120);
      ctx.lineTo(nx, 350);
      ctx.stroke();

      ctx.fillStyle = PALETTE.brass;
      ctx.fillText(n.label, nx, 114);
    });

    // Draw the 4 strings
    for (let i = 0; i < LOOM_STRINGS.length; i++) {
      const s = LOOM_STRINGS[i];
      const sy = stringYs[i];
      const notchIdx = state.loom.notches[i];
      const ratio = MONOCHORD_NOTCHES[notchIdx].ratio;
      const bridgeX = stringLeft + ratio * stringLen;
      const inTune = notchIdx === s.targetNotch;
      const isSelected = state.loom.activeString === i;

      // Pluck label button
      ctx.fillStyle = isSelected ? "#453020" : "#22160f";
      ctx.fillRect(board.x + 22, sy - 16, 128, 32);
      ctx.strokeStyle = inTune ? "#78c88c" : isSelected ? PALETTE.brassBright : "#5e432d";
      ctx.lineWidth = inTune || isSelected ? 2 : 1;
      ctx.strokeRect(board.x + 22, sy - 16, 128, 32);

      ctx.fillStyle = s.color;
      ctx.font = "bold 12px Georgia, serif";
      ctx.textAlign = "left";
      ctx.fillText(s.name, board.x + 30, sy - 1);
      ctx.fillStyle = inTune ? "#94e3a7" : "#b8a88b";
      ctx.font = "11px Georgia, serif";
      ctx.fillText(
        inTune ? `Tuned (${s.targetLabel})` : `Target: ${s.targetLabel}`,
        board.x + 30,
        sy + 12
      );

      // Fixed nut peg (left) & tail peg (right)
      ctx.fillStyle = "#916b3b";
      ctx.beginPath();
      ctx.arc(stringLeft, sy, 5, 0, Math.PI * 2);
      ctx.arc(stringRight, sy, 5, 0, Math.PI * 2);
      ctx.fill();

      // Inactive tail segment (right of bridge)
      ctx.strokeStyle = "rgba(180, 165, 140, 0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bridgeX, sy);
      ctx.lineTo(stringRight, sy);
      ctx.stroke();

      // Active vibrating segment (left of bridge)
      const vib = state.loom.vibrations[i];
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let px = stringLeft; px <= bridgeX; px += 4) {
        const u = (px - stringLeft) / (bridgeX - stringLeft);
        const amp = Math.sin(u * Math.PI) * vib * 11 * Math.sin(state.time * 52 + i);
        if (px === stringLeft) ctx.moveTo(px, sy + amp);
        else ctx.lineTo(px, sy + amp);
      }
      ctx.stroke();

      // Movable Brass Bridge
      ctx.fillStyle = inTune ? "#8ee0a0" : PALETTE.brassBright;
      ctx.beginPath();
      ctx.moveTo(bridgeX, sy - 11);
      ctx.lineTo(bridgeX + 9, sy + 10);
      ctx.lineTo(bridgeX - 9, sy + 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#1b120b";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Weaving Shuttle Pass Animation
    if (state.loom.weaving) {
      const prog = state.loom.weaveProgress;
      const sx = stringLeft + Math.abs(Math.sin(prog * Math.PI * 5)) * stringLen;
      const sy = 152 + prog * 168;
      ctx.fillStyle = "#5c92db";
      ctx.beginPath();
      ctx.ellipse(sx, sy, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Weave Tapestry Button
    const solved = isLoomSolved();
    const weaveBtn = { x: board.x + board.w / 2 - 115, y: board.y + board.h - 54, w: 230, h: 38 };
    ctx.fillStyle = solved ? "#2d5a3b" : "#241911";
    ctx.fillRect(weaveBtn.x, weaveBtn.y, weaveBtn.w, weaveBtn.h);
    ctx.strokeStyle = solved ? "#94e3a7" : "#5c422c";
    ctx.lineWidth = 2;
    ctx.strokeRect(weaveBtn.x, weaveBtn.y, weaveBtn.w, weaveBtn.h);
    ctx.fillStyle = solved ? "#f3ffef" : "#8b7c65";
    ctx.font = "bold 14px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(
      state.loom.weaving
        ? "Weaving G1278 Tapestry..."
        : solved
        ? "Weave G1278 Tapestry [Enter]"
        : "Tune All 4 Strings to Weave",
      weaveBtn.x + weaveBtn.w / 2,
      weaveBtn.y + 24
    );
  }

  // ------------------------------------------------------------------------
  // 10. Codex, Title & Epilogue Modals
  // ------------------------------------------------------------------------
  function drawCodexModal() {
    ctx.fillStyle = "rgba(10, 7, 5, 0.72)";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const mx = 230;
    const my = 74;
    const mw = 500;
    const mh = 368;

    ctx.fillStyle = PALETTE.parchment;
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 4;
    ctx.strokeRect(mx, my, mw, mh);

    ctx.fillStyle = PALETTE.ink;
    ctx.font = "bold 20px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("CODEX G1278 — THE LOOM MONOCHORD", mx + mw / 2, my + 42);

    ctx.font = "italic 13px Georgia, serif";
    ctx.fillStyle = "#5c412c";
    ctx.fillText("Pythagorean String Ratios of the Celestial Tapestry", mx + mw / 2, my + 66);

    const rows = [
      { color: "#c8463e", title: "I · Crimson Warp", ratio: "1 : 1  (Unison · Open String)" },
      { color: "#e2a732", title: "II · Saffron Warp", ratio: "3 : 4  (Diatessaron · Fourth)" },
      { color: "#4a80c4", title: "III · Indigo Warp", ratio: "2 : 3  (Diapente · Fifth)" },
      { color: "#b68826", title: "IV · Gold Silk", ratio: "1 : 2  (Diapason · Octave)" },
    ];

    rows.forEach((r, idx) => {
      const ry = my + 104 + idx * 46;
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(mx + 64, ry - 4, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.ink;
      ctx.font = "bold 15px Georgia, serif";
      ctx.textAlign = "left";
      ctx.fillText(r.title, mx + 86, ry);

      ctx.font = "14px Georgia, serif";
      ctx.fillStyle = "#4d3522";
      ctx.fillText(r.ratio, mx + 245, ry);
    });

    ctx.fillStyle = "#5b412c";
    ctx.font = "13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(
      "Note: Shorter string lengths yield higher harmonic pitches.",
      mx + mw / 2,
      my + 306
    );
    ctx.fillStyle = "#8a5a26";
    ctx.font = "bold 12px Georgia, serif";
    ctx.fillText("Click anywhere or press [J] / [Esc] to close", mx + mw / 2, my + 340);
  }

  function drawTitleOverlay() {
    ctx.fillStyle = "rgba(12, 8, 6, 0.74)";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const cx = CANVAS_W / 2;
    ctx.fillStyle = "rgba(29, 21, 16, 0.94)";
    ctx.fillRect(cx - 260, 128, 520, 270);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 260, 128, 520, 270);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 32px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("G1278: LOOM MONOCHORD", cx, 192);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "italic 15px Georgia, serif";
    ctx.fillText("A Single-Screen Tapestry Loft Adventure", cx, 224);

    ctx.fillStyle = "#cdbda0";
    ctx.font = "14px Georgia, serif";
    drawWrappedText(
      "Explore the candlelit loft, dye and gather the missing weaver's threads, unlock the bronze resonance chest, and tune the Great Loom Monochord.",
      cx - 210,
      262,
      420,
      20
    );

    ctx.fillStyle = "#3a291a";
    ctx.fillRect(cx - 115, 326, 230, 44);
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(cx - 115, 326, 230, 44);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 16px Georgia, serif";
    ctx.fillText("Enter the Loft [Click / Space]", cx, 354);
  }

  function drawEpilogueOverlay() {
    ctx.fillStyle = "rgba(12, 8, 6, 0.72)";
    ctx.fillRect(0, 0, CANVAS_W, 468);

    const cx = CANVAS_W / 2;
    ctx.fillStyle = "rgba(28, 20, 14, 0.95)";
    ctx.fillRect(cx - 255, 112, 510, 304);
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 255, 112, 510, 304);

    ctx.fillStyle = "#94e3a7";
    ctx.font = "bold 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("HARMONY RESTORED", cx, 148);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText("Tapestry G1278 Completed", cx, 184);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "14px Georgia, serif";
    drawWrappedText(
      "As the indigo shuttle and gold silk cross the tuned warp strings, the entire weaving loft hums in unison, fourth, fifth, and octave — immortalizing the music of the stars in wool and gold.",
      cx - 205,
      228,
      410,
      22
    );

    // Two buttons
    ctx.fillStyle = "#3b2a1c";
    ctx.fillRect(315, 356, 155, 42);
    ctx.strokeStyle = PALETTE.brass;
    ctx.strokeRect(315, 356, 155, 42);

    ctx.fillStyle = "#2b4232";
    ctx.fillRect(490, 356, 155, 42);
    ctx.strokeStyle = "#94e3a7";
    ctx.strokeRect(490, 356, 155, 42);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "bold 14px Georgia, serif";
    ctx.fillText("Play Again", 392, 382);
    ctx.fillText("Admire Loft", 567, 382);
  }

  // ------------------------------------------------------------------------
  // 11. Main Game Loop
  // ------------------------------------------------------------------------
  let lastTime = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
