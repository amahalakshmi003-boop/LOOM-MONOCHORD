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
  const PLAYER_FOOT_RADIUS = 6;
  const BRIDGE_HALF_RATIO = 0.016;

  // Solid obstacles inside the walkable floor (desk legs, loom plinth, wool basket)
  const OBSTACLES = [
    { x: 185, y: 315, w: 132, h: 42 }, // Drafting desk legs
    { x: 470, y: 312, w: 185, h: 40 }, // Great Loom base beam
    { x: 686, y: 348, w: 66, h: 32 },  // Cedar wool basket base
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
  // On a monochord, dividing string length by exact rational ratio num:den
  // yields exact frequency f = f0 * (den / num).
  const MONOCHORD_NOTCHES = [
    { label: "1:3", num: 1, den: 3, ratio: 1 / 3, name: "Twelfth" },
    { label: "1:2", num: 1, den: 2, ratio: 1 / 2, name: "Octave" },
    { label: "2:3", num: 2, den: 3, ratio: 2 / 3, name: "Fifth" },
    { label: "3:4", num: 3, den: 4, ratio: 3 / 4, name: "Fourth" },
    { label: "1:1", num: 1, den: 1, ratio: 1.0, name: "Unison" },
  ];

  const FIRST_THREAD_STRING = {
    id: "first_thread",
    name: "I · First Thread",
    color: "#e8a848",
    targetNotch: 1, // 1:2
    targetLabel: "1:2",
  };

  const LEVEL2_STRINGS = [
    {
      id: "crimson_l2",
      name: "I · Crimson Thread",
      color: "#e05a52",
      targetNotch: 0, // 1:3
      targetLabel: "1:3",
    },
    {
      id: "cyan_l2",
      name: "II · Indigo Thread",
      color: "#4aa6e0",
      targetNotch: 2, // 2:3
      targetLabel: "2:3",
    },
  ];

  // Animated 3-phase barrier cycle: Cyan (Safe) -> Amber (Warning) -> Red (Dangerous)
  const BARRIER_PHASES = [
    {
      id: "cyan",
      name: "CYAN PHASE",
      status: "SAFE",
      dangerous: false,
      color: "#3cc8d8",
      fill: "rgba(60, 200, 216, 0.16)",
      badgeBg: "#11323a",
      badgeText: "#8ef1fc",
      hint: "CYAN (Safe): Move bridges freely across zones!",
    },
    {
      id: "amber",
      name: "AMBER PHASE",
      status: "WARNING",
      dangerous: false,
      color: "#e8a838",
      fill: "rgba(232, 168, 56, 0.22)",
      badgeBg: "#3a250b",
      badgeText: "#ffd782",
      hint: "AMBER (Warning): Turning Red soon — move clear!",
    },
    {
      id: "red",
      name: "RED PHASE",
      status: "DANGEROUS",
      dangerous: true,
      color: "#e05a52",
      fill: "rgba(224, 90, 82, 0.30)",
      badgeBg: "#4a1412",
      badgeText: "#ffb6b1",
      hint: "RED (Dangerous): Barrier locked — bridge blocked!",
    },
  ];

  // Rotating monochord zone spans guarded per Cyan -> Amber -> Red round
  const BARRIER_ZONES_L2 = [
    { zones: [{ minRatio: 0.6, maxRatio: 0.8 }], safeNotch: 4 },
    { zones: [{ minRatio: 0.3, maxRatio: 0.56 }], safeNotch: 4 },
    { zones: [{ minRatio: 0.72, maxRatio: 1.03 }], safeNotch: 1 },
  ];

  const BARRIER_ZONES_L4_L5 = [
    { zones: [{ minRatio: 0.63, maxRatio: 0.79 }], safeNotch: 2 },
    { zones: [{ minRatio: 0.30, maxRatio: 0.54 }], safeNotch: 4 },
    {
      zones: [
        { minRatio: 0.22, maxRatio: 0.29 },
        { minRatio: 0.80, maxRatio: 1.03 },
      ],
      safeNotch: 3,
    },
  ];

  const LEVEL4_NOTCHES = [
    { label: "1:4", num: 1, den: 4, ratio: 0.25, name: "Double Octave" },
    { label: "1:3", num: 1, den: 3, ratio: 1 / 3, name: "Twelfth" },
    { label: "1:2", num: 1, den: 2, ratio: 1 / 2, name: "Octave" },
    { label: "2:3", num: 2, den: 3, ratio: 2 / 3, name: "Fifth" },
    { label: "3:4", num: 3, den: 4, ratio: 3 / 4, name: "Fourth" },
    { label: "5:6", num: 5, den: 6, ratio: 5 / 6, name: "Minor Third" },
    { label: "1:1", num: 1, den: 1, ratio: 1.0, name: "Unison" },
  ];

  const LEVEL4_BASE_STRINGS = [
    { id: "l4_crimson", name: "I · Crimson Shift", color: "#e05a52" },
    { id: "l4_amber", name: "II · Amber Shift", color: "#e8a838" },
    { id: "l4_cyan", name: "III · Cyan Shift", color: "#3cc8d8" },
    { id: "l4_gold", name: "IV · Gold Shift", color: "#f0cc6e" },
  ];

  // Level 4 changing target ratio sets (shift every 18s with 4s telegraph)
  const LEVEL4_TARGET_SETS = [
    {
      name: "Set A",
      targets: [0, 2, 3, 4], // 1:4, 1:2, 2:3, 3:4
    },
    {
      name: "Set B",
      targets: [1, 4, 2, 5], // 1:3, 3:4, 1:2, 5:6
    },
  ];

  const LOOM_STRINGS = [
    {
      id: "crimson",
      name: "I · Crimson Warp",
      color: "#c8463e",
      targetNotch: 3, // 3:4
      targetLabel: "3:4",
    },
    {
      id: "saffron",
      name: "II · Saffron Warp",
      color: "#e2a732",
      targetNotch: 2, // 2:3
      targetLabel: "2:3",
    },
    {
      id: "indigo",
      name: "III · Indigo Warp",
      color: "#4a80c4",
      targetNotch: 1, // 1:2
      targetLabel: "1:2",
    },
    {
      id: "gold",
      name: "IV · Gold Silk",
      color: "#f0cc6e",
      targetNotch: 0, // 1:3
      targetLabel: "1:3",
    },
  ];

  // Level 5: Master of the Monochord — 3 sequential multi-string exact ratio puzzles
  const LEVEL5_OBJECTIVES = [
    {
      id: "obj1",
      name: "I · Pythagorean Quartet",
      shortName: "I · Quartet",
      targets: [0, 2, 3, 4], // 1:4, 1:2, 2:3, 3:4
    },
    {
      id: "obj2",
      name: "II · Chromatic Inversion",
      shortName: "II · Inversion",
      targets: [5, 1, 4, 2], // 5:6, 1:3, 3:4, 1:2
    },
    {
      id: "obj3",
      name: "III · Master's Crown",
      shortName: "III · Crown",
      targets: [1, 3, 0, 5], // 1:3, 2:3, 1:4, 5:6
    },
  ];

  // ------------------------------------------------------------------------
  // 2. Web Audio Acoustic Synthesizer (No external audio files required)
  // ------------------------------------------------------------------------
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.masterGain = null;
      this.musicGain = null;
      this.musicTimer = null;
      this.musicStep = 0;
      this.lastSlideAt = 0;
      this.paused = false;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = 0.92;
          this.masterGain.connect(this.ctx.destination);

          this.musicGain = this.ctx.createGain();
          this.musicGain.gain.value = 0.24;
          this.musicGain.connect(this.masterGain);
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (this.ctx && !this.musicTimer && this.enabled) {
        this.startWorkshopMusic();
      }
      return this.ctx;
    }

    getOut() {
      return this.masterGain || (this.ctx ? this.ctx.destination : null);
    }

    setPaused(isPaused) {
      this.paused = !!isPaused;
      if (!this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      const target = !this.enabled ? 0.0001 : this.paused ? 0.06 : 0.24;
      this.musicGain.gain.setTargetAtTime(target, now, 0.08);
    }

    startWorkshopMusic() {
      if (this.musicTimer || !this.enabled) return;
      // Gentle A Dorian fantasy workshop motif (lute/harp melody + warm drone)
      const melody = [
        220.0, 261.63, 293.33, 329.63,
        369.99, 329.63, 293.33, 246.94,
        220.0, 329.63, 392.0, 369.99,
        329.63, 293.33, 261.63, 246.94,
      ];
      const bass = [110.0, 146.83, 130.81, 164.81];
      this.musicTimer = setInterval(() => {
        if (!this.enabled || this.paused || !this.ctx || this.ctx.state !== "running") return;
        const step = this.musicStep++;
        const note = melody[step % melody.length];
        this.playMusicNote(note, 0.85, 0.14);
        if (step % 4 === 0) {
          this.playMusicNote(bass[Math.floor(step / 4) % bass.length], 2.1, 0.16);
        }
      }, 620);
    }

    stopWorkshopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    playMusicNote(freq, duration = 0.8, volume = 0.14) {
      if (!this.enabled || !this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1050, now);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(volume, now + 0.045);
      env.gain.exponentialRampToValueAtTime(0.0008, now + duration);

      const osc = this.ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + duration + 0.04);
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.setTargetAtTime(this.enabled ? 0.92 : 0.0001, now, 0.03);
      }
      if (this.enabled) {
        this.ensureContext();
        this.setPaused(this.paused);
      } else {
        this.stopWorkshopMusic();
      }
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

      // Fundamental triangle + 2nd harmonic sine for monochord warmth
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
      master.connect(this.getOut());

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + duration + 0.05);
      osc2.stop(now + duration + 0.05);
    }

    playStringVibration(freq, isMatch = false) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const dur = isMatch ? 1.75 : 1.35;
      const env = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(Math.min(5200, freq * 7), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.5), now + dur * 0.75);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(isMatch ? 0.24 : 0.2, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      // Resonant fundamental + 2nd + 3rd harmonic partials with subtle vibrato LFO
      const osc1 = ctx.createOscillator();
      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(freq, now);

      const osc2 = ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freq * 2, now);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.32, now);

      const osc3 = ctx.createOscillator();
      osc3.type = "sine";
      osc3.frequency.setValueAtTime(freq * 3, now);
      const g3 = ctx.createGain();
      g3.gain.setValueAtTime(isMatch ? 0.14 : 0.08, now);

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(6.2, now);
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(Math.max(1.2, freq * 0.007), now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(osc1.frequency);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      osc3.connect(g3);
      g3.connect(filter);
      filter.connect(env);
      env.connect(this.getOut());

      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      lfo.start(now);
      osc1.stop(now + dur + 0.05);
      osc2.stop(now + dur + 0.05);
      osc3.stop(now + dur + 0.05);
      lfo.stop(now + dur + 0.05);
    }

    playBridgeSlide(ratio = 0.5) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const nowMs = performance.now();
      if (nowMs - this.lastSlideAt < 75) return;
      this.lastSlideAt = nowMs;

      const now = ctx.currentTime;
      const baseFreq = 250 + Math.max(0.2, Math.min(1, ratio)) * 210;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.045);

      filter.type = "bandpass";
      filter.frequency.setValueAtTime(900, now);
      filter.Q.setValueAtTime(2.2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.065);
    }

    playCorrectRatio(stringIdx = 0) {
      const root = 523.25 + stringIdx * 32;
      this.playPluck(root, 0.55, 0.14);
      setTimeout(() => this.playPluck(root * 1.5, 0.75, 0.14), 65);
      setTimeout(() => this.playPluck(root * 2.0, 0.9, 0.11), 130);
    }

    playCollision() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Low wood/brass thud + dissonant snap
      const oscLow = ctx.createOscillator();
      const gLow = ctx.createGain();
      oscLow.type = "sine";
      oscLow.frequency.setValueAtTime(125, now);
      oscLow.frequency.exponentialRampToValueAtTime(44, now + 0.24);
      gLow.gain.setValueAtTime(0.28, now);
      gLow.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      oscLow.connect(gLow);
      gLow.connect(this.getOut());
      oscLow.start(now);
      oscLow.stop(now + 0.28);

      [138.59, 148.0].forEach((f) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.78, now + 0.34);
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1400, now);
        filter.frequency.exponentialRampToValueAtTime(220, now + 0.34);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.getOut());
        osc.start(now);
        osc.stop(now + 0.38);
      });
    }

    playBlockedBump() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(88, now + 0.09);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g);
      g.connect(this.getOut());
      osc.start(now);
      osc.stop(now + 0.11);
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
      gain.connect(this.getOut());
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
      const notes = [293.33, 330, 440, 660];
      this.playPluck(notes[step % notes.length], 0.9, 0.15);
    }

    playHarmonicFinale() {
      const chord = [293.33, 330, 440, 660];
      chord.forEach((f, idx) => {
        setTimeout(() => this.playPluck(f, 2.4, 0.18), idx * 140);
      });
    }

    playLevelComplete(level = 1) {
      const fanfare =
        level >= 5
          ? [220.0, 293.33, 369.99, 440.0, 587.33, 659.25, 880.0, 1174.66]
          : [293.33, 369.99, 440.0, 587.33, 739.99];
      fanfare.forEach((f, idx) => {
        setTimeout(() => this.playPluck(f, level >= 5 ? 2.2 : 1.5, 0.17), idx * 95);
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

  // Distinct visual palettes & lighting across all 5 levels
  const LEVEL_THEMES = {
    1: {
      wallTop: "#1f140b",
      wallMid: "#362415",
      wallBot: "#472f1c",
      bayFill: "#402d1e",
      wainscot: "#2c1d12",
      floorTop: "#523723",
      floorBot: "#2e1d11",
      rugOuter: "#365439",
      rugInner: "#223b56",
      rugAccent: "#d4a853",
      skyTop: "#36659e",
      skyMid: "#7ea9c9",
      skyBot: "#f3cf86",
      beamColor: "rgba(255, 224, 146, 0.20)",
      dustRgb: "255, 240, 198",
      balconyTop: "#274373",
      balconyMid: "#4d678c",
      balconyBot: "#b0886b",
      hasMoon: false,
      starAlpha: 0.15,
    },
    2: {
      wallTop: "#16101b",
      wallMid: "#291e32",
      wallBot: "#37273b",
      bayFill: "#31243a",
      wainscot: "#211626",
      floorTop: "#422d31",
      floorBot: "#24161a",
      rugOuter: "#5c2532",
      rugInner: "#1d3d4a",
      rugAccent: "#3cc8d8",
      skyTop: "#1b2e5e",
      skyMid: "#6c517a",
      skyBot: "#e68a5c",
      beamColor: "rgba(236, 174, 128, 0.17)",
      dustRgb: "182, 238, 255",
      balconyTop: "#17254a",
      balconyMid: "#3f386b",
      balconyBot: "#855a66",
      hasMoon: false,
      starAlpha: 0.45,
    },
    3: {
      wallTop: "#0f0d1a",
      wallMid: "#1d182d",
      wallBot: "#29213a",
      bayFill: "#241d34",
      wainscot: "#181224",
      floorTop: "#37283b",
      floorBot: "#1c1320",
      rugOuter: "#3d2038",
      rugInner: "#1b2546",
      rugAccent: "#b06ee6",
      skyTop: "#090f24",
      skyMid: "#1a284d",
      skyBot: "#3d3f6b",
      beamColor: "rgba(170, 188, 255, 0.14)",
      dustRgb: "218, 206, 255",
      balconyTop: "#0b1126",
      balconyMid: "#182447",
      balconyBot: "#393857",
      hasMoon: true,
      starAlpha: 0.9,
    },
    4: {
      wallTop: "#1f0e0c",
      wallMid: "#381b15",
      wallBot: "#4b251b",
      bayFill: "#422119",
      wainscot: "#2b130f",
      floorTop: "#4e281d",
      floorBot: "#29140e",
      rugOuter: "#69281c",
      rugInner: "#3b2818",
      rugAccent: "#e8a838",
      skyTop: "#331526",
      skyMid: "#8a2e2e",
      skyBot: "#f09a42",
      beamColor: "rgba(245, 160, 95, 0.18)",
      dustRgb: "255, 208, 150",
      balconyTop: "#241122",
      balconyMid: "#5c2529",
      balconyBot: "#a85a3a",
      hasMoon: true,
      starAlpha: 0.6,
    },
    5: {
      wallTop: "#0c1224",
      wallMid: "#192440",
      wallBot: "#242e4c",
      bayFill: "#1e2947",
      wainscot: "#121a30",
      floorTop: "#30334a",
      floorBot: "#181a2b",
      rugOuter: "#1f345e",
      rugInner: "#5c222d",
      rugAccent: "#ffe599",
      skyTop: "#0d2342",
      skyMid: "#2a6e82",
      skyBot: "#f3cf7a",
      beamColor: "rgba(243, 215, 138, 0.21)",
      dustRgb: "255, 244, 188",
      balconyTop: "#0a1933",
      balconyMid: "#1d455e",
      balconyBot: "#7c6d5c",
      hasMoon: true,
      starAlpha: 1.0,
    },
  };

  function getLevelTheme(lvl = state.level) {
    return LEVEL_THEMES[lvl] || LEVEL_THEMES[1];
  }

  const SCORE_SAVE_KEY = "g1278_loom_score_v1";
  const LEVEL_TIME_LIMITS = { 1: 90, 2: 120, 3: 180, 4: 150, 5: 180 };
  const LEVEL_CATALOG = [
    {
      id: 1,
      name: "First Threads",
      difficulty: "Apprentice",
      stars: 1,
      ratios: "1:2",
      color: "#94f2b1",
      desc: "Single monochord, 1 bridge & exact octave tuning.",
    },
    {
      id: 2,
      name: "Colorful Barriers",
      difficulty: "Initiate",
      stars: 2,
      ratios: "1:3 & 2:3",
      color: "#3cc8d8",
      desc: "Cyan/Amber/Red barriers & fast repositioning.",
    },
    {
      id: 3,
      name: "Tangled Warp",
      difficulty: "Artisan",
      stars: 3,
      ratios: "3:4 · 2:3 · 1:2 · 1:3",
      color: "#b06ee6",
      desc: "4 strings, loft quest & moving tangled warp knots.",
    },
    {
      id: 4,
      name: "The Shifting Loom",
      difficulty: "Virtuoso",
      stars: 4,
      ratios: "Set A ↔ Set B",
      color: "#e8a838",
      desc: "8-node board, fast barriers & shifting target chords.",
    },
    {
      id: 5,
      name: "Master of the Monochord",
      difficulty: "Grandmaster",
      stars: 5,
      ratios: "3 Grand Trials",
      color: "#f3cf7a",
      desc: "Grand loft combining all obstacles & 3 ratio chords.",
    },
  ];

  function loadSavedScoreData() {
    const emptyCompleted = { 1: false, 2: false, 3: false, 4: false, 5: false };
    try {
      const raw = window.localStorage ? window.localStorage.getItem(SCORE_SAVE_KEY) : null;
      if (!raw) return { score: 0, highScore: 0, level: 1, maxUnlockedLevel: 1, completedLevels: emptyCompleted, breakdown: null };
      const parsed = JSON.parse(raw);
      const completed = { ...emptyCompleted, ...(parsed.completedLevels || {}) };
      const maxUnlocked = Math.max(1, Math.min(5, Number(parsed.maxUnlockedLevel) || 1));
      return {
        score: Number(parsed.score) || 0,
        highScore: Number(parsed.highScore) || 0,
        level: Number(parsed.level) || 1,
        maxUnlockedLevel: maxUnlocked,
        completedLevels: completed,
        breakdown: parsed.breakdown || null,
      };
    } catch (_) {
      return { score: 0, highScore: 0, level: 1, maxUnlockedLevel: 1, completedLevels: emptyCompleted, breakdown: null };
    }
  }

  function createInitialState() {
    const saved = loadSavedScoreData();
    return {
      mode: "title", // 'title' | 'level_select' | 'loft' | 'loom' | 'level1_complete' | 'level2_complete' | 'level3_complete' | 'level4_complete' | 'victory' | 'epilogue' | 'gameover'
      returnMode: "title",
      level: 1, // 1 = First Threads, 2 = Colorful Barriers, 3 = Tangled Warp, 4 = The Shifting Loom, 5 = Master of the Monochord
      maxUnlockedLevel: saved.maxUnlockedLevel || 1,
      completedLevels: { ...(saved.completedLevels || { 1: false, 2: false, 3: false, 4: false, 5: false }) },
      hoverLevelCard: -1,
      transitionAlpha: 0,
      floatingTexts: [],
      stepPuffs: [],
      time: 0,
      elapsedTime: 0,
      levelStartTime: 0,
      levelTimeLimit: LEVEL_TIME_LIMITS[1],
      levelTimeRemaining: LEVEL_TIME_LIMITS[1],
      loseReason: null,
      level1CompleteTimer: 0,
      level2CompleteTimer: 0,
      barrierTime: 0,
      barrierHitCooldown: 0,
      lastBarrierRound: 0,
      barrierHitThisRound: false,
      tangledTime: 0,
      avoidanceTimer: 0,
      shiftTime: 0,
      lastShiftIdx: 0,
      level5Objective: 0,
      level5CompletedObjs: [false, false, false],
      victoryTime: 0,
      playerHitCooldown: 0,
      invalidMoveCooldown: 0,
      levelHits: 0,
      paused: false,
      lives: 3,
      maxLives: 3,
      score: 0,
      highScore: saved.highScore || 0,
      savedRunScore: saved.score || 0,
      savedRunLevel: saved.level || 1,
      scoreBreakdown: {
        ratio: 0,
        objectives: 0,
        avoidance: 0,
        speed: 0,
        penalties: 0,
      },
      scoredStrings: [false, false, false, false],
      showCodex: false,
      selectedItem: null,
      inventory: [],
      flags: {
        level1Done: false,
        level2Done: false,
        level3Done: false,
        level4Done: false,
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
        dir: "down", // 'down' | 'up' | 'left' | 'right'
        walkCycle: 0,
        stepTimer: 0,
        blinkTimer: 2.6,
        isBlinking: false,
        moveAmount: 0,
        target: null, // { x, y, onArrive }
      },
      dialogue: {
        speaker: "Elara the Apprentice",
        text: "Level 1: First Threads — Walk to the Great Loom Monochord (click it or press E) to solve the 1:2 string puzzle.",
        timer: 8.5,
      },
      hoveredHotspot: null,
      loom: {
        // Initial off-target positions (red feedback until tuned to target ratios)
        notches: [4, 0, 3, 2],
        bridgeRatios: [1.0, 1 / 3, 0.75, 2 / 3],
        vibrations: [0, 0, 0, 0],
        blockedFlash: [0, 0, 0, 0],
        hitFlash: [0, 0, 0, 0],
        activeString: 0,
        draggingString: -1,
        hoverString: -1,
        hoverNotch: -1,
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
    const sparks = [];
    const sparkColors = ["#e8786e", "#f3c15a", "#78aff5", "#fff0a8"];
    for (let i = 0; i < 18; i++) {
      sparks.push({
        x: 505 + Math.random() * 122,
        y: 135 + Math.random() * 185,
        r: 1.2 + Math.random() * 1.8,
        speedY: -9 - Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
        color: sparkColors[i % sparkColors.length],
      });
    }
    const stars = [];
    for (let i = 0; i < 18; i++) {
      stars.push({
        rx: Math.random(),
        ry: Math.random(),
        r: 0.8 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
      });
    }
    return { dust, steam, sparks, stars };
  }

  // ------------------------------------------------------------------------
  // 4. Loft Hotspots (Single-Screen Interactive Stations)
  // ------------------------------------------------------------------------
  const HOTSPOTS = [
    {
      id: "dye_vats",
      label: "Indigo Dye Vats",
      rect: { x: 48, y: 256, w: 120, h: 96 },
      walkTo: { x: 146, y: 382 },
      interact(state, audio, helpers) {
        if (state.level < 3) {
          helpers.say(
            "Indigo Dye Vat",
            state.level === 1
              ? "Leave the dye vats for later — in Level 1, focus on the single First Thread on the Great Loom!"
              : "Level 2's Colorful Barriers are active on the Great Loom! Workshop dyeing unlocks in Level 3."
          );
          return;
        }
        if (state.flags.shuttleDyed) {
          helpers.say("Dye Vats", "The woad-indigo bath steams gently. Your shuttle already holds its deep midnight hue.");
          return;
        }
        if (helpers.hasItem("raw_shuttle")) {
          helpers.removeItem("raw_shuttle");
          helpers.addItem("indigo_shuttle");
          state.flags.shuttleDyed = true;
          addScore(150, "objectives");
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
      rect: { x: 184, y: 272, w: 136, h: 78 },
      walkTo: { x: 250, y: 382 },
      interact(state, audio, helpers) {
        if (state.level < 3) {
          helpers.say(
            "Drafting Desk",
            state.level === 1
              ? "In Level 1: First Threads, head straight to the Great Loom to learn the 1:2 monochord division!"
              : "Approach the Great Loom to master the 1:3 & 2:3 ratios across the cycling Colorful Barriers!"
          );
          return;
        }
        if (!state.flags.deskChecked) {
          state.flags.deskChecked = true;
          state.flags.codexRead = true;
          addScore(100, "objectives");
          helpers.addItem("tuning_fork");
          audio.playPickup();
          helpers.say(
            "Drafting Desk",
            "Found the Bone Tuning Fork (A3)! You also copy the G1278 Ratio Codex (3:4, 2:3, 1:2, 1:3) — press [J] or 'Codex' anytime."
          );
        } else {
          state.showCodex = true;
          audio.playPluck(293.33, 0.6, 0.12);
          helpers.say(
            "Ratio Codex",
            "Sacred Loom Ratios: Crimson 3:4 · Saffron 2:3 · Indigo 1:2 · Gold 1:3."
          );
        }
      },
    },
    {
      id: "spindle_rack",
      label: "Spindle Rack",
      rect: { x: 350, y: 172, w: 92, h: 118 },
      walkTo: { x: 396, y: 342 },
      interact(state, audio, helpers) {
        if (state.level < 3) {
          helpers.say(
            "Spindle Rack",
            state.level === 1
              ? "The tangled warp spools rest untouched during Level 1. Tune the single First Thread on the Great Loom first!"
              : "A few tangled warp threads are now stirring on the Great Loom! Head there for Level 2."
          );
          return;
        }
        if (!state.flags.spindleTaken) {
          state.flags.spindleTaken = true;
          addScore(100, "objectives");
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
        if (state.level === 1) {
          state.mode = "loom";
          audio.playPluck(220, 0.9, 0.14);
          helpers.say(
            "Level 1: First Threads",
            "Slide the wooden bridge halfway (1:2) between the two fixed nodes until it turns green!"
          );
          return;
        }
        if (state.level === 2) {
          state.mode = "loom";
          audio.playPluck(330, 0.9, 0.14);
          helpers.say(
            "Level 2: Colorful Barriers",
            "Dodge the cycling Red, Amber, and Cyan barriers and lock String I (1:3) & String II (2:3) quickly!"
          );
          return;
        }
        if (state.level === 4) {
          state.mode = "loom";
          audio.playPluck(440, 0.9, 0.14);
          helpers.say(
            "Level 4: The Shifting Loom",
            "8-node monochord, faster barriers, moving snares & shifting targets! Keep all 4 bridges safe and aligned."
          );
          return;
        }
        if (state.level === 5 && !state.flags.tapestryCompleted) {
          state.mode = "loom";
          const obj = LEVEL5_OBJECTIVES[state.level5Objective] || LEVEL5_OBJECTIVES[0];
          audio.playLatchOpen();
          helpers.say(
            "Level 5: Master of the Monochord",
            `Grand Trial (${state.level5Objective + 1}/${LEVEL5_OBJECTIVES.length}): Complete ${obj.name} past barriers & tangled snares!`
          );
          return;
        }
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
            addScore(100, "objectives");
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
      rect: { x: 682, y: 326, w: 74, h: 58 },
      walkTo: { x: 678, y: 406 },
      interact(state, audio, helpers) {
        if (state.level < 3) {
          helpers.say(
            "Cedar Basket",
            state.level === 1
              ? "Save the wool skeins for Level 3 — tune the single 1:2 string on the Great Loom first!"
              : "Tangled threads on the Great Loom need your attention for Level 2: Colorful Barriers!"
          );
          return;
        }
        if (!state.flags.saffronTaken) {
          state.flags.saffronTaken = true;
          addScore(100, "objectives");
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
      rect: { x: 778, y: 260, w: 112, h: 88 },
      walkTo: { x: 760, y: 378 },
      interact(state, audio, helpers) {
        if (state.level < 3) {
          helpers.say(
            "Resonance Chest",
            state.level === 1
              ? "This bronze chest unlocks later. For now, practice the 1:2 division on the Great Loom!"
              : "Solve Level 2: Colorful Barriers on the Great Loom before unlocking the Resonance Chest in Level 3!"
          );
          return;
        }
        if (state.flags.chestOpened) {
          helpers.say("Resonance Chest", "The bronze acoustic latch rests open. Inside is a velvet groove where the Brass Bridge sat.");
          return;
        }
        if (helpers.hasItem("tuning_fork")) {
          state.flags.chestOpened = true;
          addScore(200, "objectives");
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
  let currentDpr = 1;
  const loftBackdropCache = Object.create(null);

  function syncCanvasResolution() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const targetW = Math.round(CANVAS_W * dpr);
    const targetH = Math.round(CANVAS_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    currentDpr = dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", syncCanvasResolution);
  syncCanvasResolution();

  const btnLevels = document.getElementById("btnLevels");
  const btnJournal = document.getElementById("btnJournal");
  const btnAudio = document.getElementById("btnAudio");
  const btnHudAudio = document.getElementById("btnHudAudio");
  const btnPause = document.getElementById("btnPause");
  const btnReset = document.getElementById("btnReset");

  const hudEls = {
    level: document.getElementById("hudLevel"),
    objective: document.getElementById("hudObjective"),
    ratio: document.getElementById("hudRatio"),
    progressBar: document.getElementById("hudProgressBar"),
    progressText: document.getElementById("hudProgressText"),
    timer: document.getElementById("hudTimer"),
    lives: document.getElementById("hudLives"),
    score: document.getElementById("hudScore"),
  };
  let lastHudSnapshot = "";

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

  function triggerTransition(alpha = 0.42) {
    state.transitionAlpha = Math.max(state.transitionAlpha || 0, alpha);
  }

  function spawnFloatingText(x, y, text, color = "#ffe599") {
    if (!state.floatingTexts) state.floatingTexts = [];
    if (state.floatingTexts.length >= 14) {
      state.floatingTexts.shift();
    }
    state.floatingTexts.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
  }

  function spawnStepPuff(x, y) {
    if (!state.stepPuffs) state.stepPuffs = [];
    if (state.stepPuffs.length >= 16) {
      state.stepPuffs.shift();
    }
    state.stepPuffs.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y + 1,
      r: 2.5 + Math.random() * 2,
      vx: (Math.random() - 0.5) * 14,
      vy: -8 - Math.random() * 8,
      life: 0.42,
      maxLife: 0.42,
    });
  }

  function saveCurrentScore() {
    try {
      if (!window.localStorage) return;
      state.highScore = Math.max(state.highScore || 0, state.score);
      state.savedRunScore = state.score;
      state.savedRunLevel = state.level;
      window.localStorage.setItem(
        SCORE_SAVE_KEY,
        JSON.stringify({
          score: state.score,
          highScore: state.highScore,
          level: state.level,
          maxUnlockedLevel: state.maxUnlockedLevel,
          completedLevels: state.completedLevels,
          elapsedTime: Math.floor(state.elapsedTime),
          mode: state.mode,
          breakdown: state.scoreBreakdown,
          savedAt: Date.now(),
        })
      );
    } catch (_) {
      // Ignore storage quota or sandbox restrictions
    }
  }

  function addScore(delta, category = "objectives") {
    if (!delta) return;
    if (delta > 0) {
      state.score += delta;
      if (state.scoreBreakdown && Object.prototype.hasOwnProperty.call(state.scoreBreakdown, category)) {
        state.scoreBreakdown[category] += delta;
      }
      if (state.mode === "loom") {
        const { stringLeft, stringLen, stringYs } = getLoomGeometry();
        const sIdx = Math.min(stringYs.length - 1, Math.max(0, state.loom.activeString));
        const r = state.loom.bridgeRatios ? state.loom.bridgeRatios[sIdx] : 0.5;
        spawnFloatingText(
          stringLeft + r * stringLen,
          stringYs[sIdx] - 34,
          `+${delta} ${category.toUpperCase()}`,
          category === "ratio" ? "#94f2b1" : "#ffe599"
        );
      } else {
        spawnFloatingText(state.player.x, state.player.y - 68, `+${delta}`, "#ffe599");
      }
    } else {
      const actualLoss = Math.min(state.score, Math.abs(delta));
      state.score = Math.max(0, state.score + delta);
      if (state.scoreBreakdown) {
        state.scoreBreakdown.penalties += actualLoss;
      }
      if (state.mode === "loom") {
        const { stringLeft, stringLen, stringYs } = getLoomGeometry();
        const sIdx = Math.min(stringYs.length - 1, Math.max(0, state.loom.activeString));
        const r = state.loom.bridgeRatios ? state.loom.bridgeRatios[sIdx] : 0.5;
        spawnFloatingText(stringLeft + r * stringLen, stringYs[sIdx] - 34, `${delta}`, "#ff8c85");
      } else {
        spawnFloatingText(state.player.x, state.player.y - 68, `${delta}`, "#ff8c85");
      }
    }
    state.highScore = Math.max(state.highScore || 0, state.score);
    saveCurrentScore();
    syncHUD();
  }

  function calcLevelSpeedBonus(parSeconds, maxBonus) {
    const levelElapsed = Math.max(0, state.elapsedTime - state.levelStartTime);
    const windowLen = parSeconds * 1.8;
    const factor = Math.max(0, Math.min(1, (windowLen - levelElapsed) / windowLen));
    return Math.round(maxBonus * factor);
  }

  function awardLevelCompletionBonus(basePts, parSeconds, maxSpeedBonus, lifeUnitBonus) {
    const speedBonus = calcLevelSpeedBonus(parSeconds, maxSpeedBonus);
    const avoidBonus = state.level >= 2 && state.levelHits === 0 ? 100 + state.level * 25 : 0;
    const lifeBonus = state.lives * lifeUnitBonus;
    addScore(basePts + lifeBonus, "objectives");
    if (speedBonus > 0) addScore(speedBonus, "speed");
    if (avoidBonus > 0) addScore(avoidBonus, "avoidance");
    return {
      totalBonus: basePts + lifeBonus + speedBonus + avoidBonus,
      speedBonus,
      avoidBonus,
      lifeBonus,
    };
  }

  function penalizeInvalidBridgeMove(stringIdx, hazard) {
    if (state.invalidMoveCooldown > 0) return;
    state.invalidMoveCooldown = 0.65;
    addScore(-10, "penalties");
    if (hazard) {
      helpers.say(
        hazard.kind === "barrier" ? `${hazard.label} Blocked (-10 pts)` : `${hazard.label} Blocked (-10 pts)`,
        `Invalid move onto Bridge ${stringIdx + 1} prevented! Wait for a Safe phase or clear gap.`
      );
    }
  }

  function triggerGameOver(reason, title, desc) {
    state.loseReason = reason || "collisions";
    state.mode = "gameover";
    state.loom.draggingString = -1;
    state.loom.weaving = false;
    state.player.target = null;
    for (const k of Object.keys(keys)) keys[k] = false;
    saveCurrentScore();
    audio.playCollision();
    helpers.say(title, desc);
    syncHUD();
  }

  function retryCurrentLevel() {
    const lvl = state.level;
    const savedScore = state.score;
    const wasStrung = state.flags.loomStrung;
    state.lives = state.maxLives;
    state.loseReason = null;
    state.paused = false;
    state.player.x = 200;
    state.player.y = 396;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.target = null;
    if (lvl <= 1) {
      resetGame();
      state.mode = "loom";
      return;
    }
    if (lvl === 2) {
      advanceToLevel2();
      state.score = savedScore;
      state.mode = "loom";
    } else if (lvl === 3) {
      advanceToLevel3();
      state.score = savedScore;
      state.flags.loomStrung = wasStrung;
      state.mode = wasStrung ? "loom" : "loft";
    } else if (lvl === 4) {
      advanceToLevel4();
      state.score = savedScore;
      state.mode = "loom";
    } else {
      advanceToLevel5();
      state.score = savedScore;
      state.mode = "loom";
    }
    triggerTransition(0.35);
    saveCurrentScore();
    syncHUD();
  }

  function markLevelCompleted(levelNum) {
    if (!state.completedLevels) {
      state.completedLevels = { 1: false, 2: false, 3: false, 4: false, 5: false };
    }
    state.completedLevels[levelNum] = true;
    state.maxUnlockedLevel = Math.max(state.maxUnlockedLevel || 1, Math.min(5, levelNum + 1));
    saveCurrentScore();
  }

  function getLevelSelectLayout() {
    const panel = { x: 70, y: 42, w: 820, h: 446 };
    const closeBtn = { x: 776, y: 56, w: 96, h: 28 };
    const cards = LEVEL_CATALOG.map((info, idx) => {
      if (idx < 3) {
        return {
          ...info,
          rect: { x: 94 + idx * 264, y: 118, w: 248, h: 152 },
        };
      }
      return {
        ...info,
        rect: { x: 100 + (idx - 3) * 392, y: 284, w: 368, h: 148 },
      };
    });
    return { panel, closeBtn, cards };
  }

  function openLevelSelect() {
    if (state.mode === "level_select") {
      closeLevelSelect();
      return;
    }
    state.returnMode = state.mode === "gameover" ? "title" : state.mode;
    state.paused = false;
    audio.setPaused(false);
    state.showCodex = false;
    state.loom.draggingString = -1;
    state.hoverLevelCard = -1;
    state.mode = "level_select";
    triggerTransition(0.28);
    syncHUD();
  }

  function closeLevelSelect() {
    if (state.mode !== "level_select") return;
    state.mode = state.returnMode || "title";
    state.hoverLevelCard = -1;
    triggerTransition(0.24);
    syncHUD();
  }

  function launchSelectedLevel(levelId) {
    if (levelId > (state.maxUnlockedLevel || 1)) {
      audio.playBlockedBump();
      helpers.say(
        `Level ${levelId} Locked`,
        `Complete Level ${levelId - 1} to unlock ${LEVEL_CATALOG[levelId - 1].name}!`
      );
      return;
    }

    const keepUnlocked = Math.max(state.maxUnlockedLevel || 1, levelId);
    const keepCompleted = { ...(state.completedLevels || {}) };
    state = createInitialState();
    state.maxUnlockedLevel = keepUnlocked;
    state.completedLevels = keepCompleted;
    state.lives = state.maxLives;
    state.paused = false;
    state.hoverLevelCard = -1;
    btnJournal.textContent = "Codex";

    if (levelId === 1) {
      state.level = 1;
      state.mode = "loft";
      helpers.say(
        "Level 1: First Threads",
        "Approach the Great Loom Monochord (click or press E) to solve the 1:2 ratio puzzle."
      );
    } else if (levelId === 2) {
      advanceToLevel2();
    } else if (levelId === 3) {
      state.flags.level1Done = true;
      advanceToLevel3();
    } else if (levelId === 4) {
      state.flags.level1Done = true;
      state.flags.level2Done = true;
      state.flags.loomStrung = true;
      advanceToLevel4();
    } else {
      state.flags.level1Done = true;
      state.flags.level2Done = true;
      state.flags.level3Done = true;
      state.flags.loomStrung = true;
      advanceToLevel5();
    }
    audio.playPickup();
    triggerTransition(0.45);
    saveCurrentScore();
    syncHUD();
  }

  function resetGame() {
    const keepUnlocked = state.maxUnlockedLevel || 1;
    const keepCompleted = { ...(state.completedLevels || {}) };
    state = createInitialState();
    state.maxUnlockedLevel = keepUnlocked;
    state.completedLevels = keepCompleted;
    state.mode = "loft";
    btnJournal.textContent = "Codex";
    triggerTransition(0.4);
    saveCurrentScore();
    syncHUD();
  }

  function resetLoomBridges(notches, bridgeRatios) {
    state.flags.tapestryCompleted = false;
    state.levelStartTime = state.elapsedTime;
    state.levelTimeLimit = LEVEL_TIME_LIMITS[state.level] || 150;
    state.levelTimeRemaining = state.levelTimeLimit;
    state.loseReason = null;
    state.levelHits = 0;
    state.lastBarrierRound = 0;
    state.barrierHitThisRound = false;
    state.avoidanceTimer = 0;
    state.invalidMoveCooldown = 0;
    state.loom.weaving = false;
    state.loom.weaveProgress = 0;
    state.loom.notches = notches.slice();
    state.loom.bridgeRatios = bridgeRatios.slice();
    state.loom.vibrations = [0, 0, 0, 0];
    state.loom.blockedFlash = [0, 0, 0, 0];
    state.loom.hitFlash = [0, 0, 0, 0];
    state.loom.activeString = 0;
    state.loom.draggingString = -1;
    state.scoredStrings = [false, false, false, false];
    saveCurrentScore();
  }

  function advanceToLevel2() {
    state.level = 2;
    state.mode = "loft";
    state.flags.level1Done = true;
    state.level1CompleteTimer = 0;
    state.level2CompleteTimer = 0;
    state.barrierTime = 0;
    state.barrierHitCooldown = 0;
    resetLoomBridges([4, 1, 3, 2], [1.0, 0.5, 0.75, 2 / 3]); // String I at 1:1, String II at 1:2 (off targets 1:3 & 2:3)
    helpers.say(
      "Level 2: Colorful Barriers",
      "A few tangled warp threads awaken on the Great Loom! Click it (or press E) to tackle the 1:3 & 2:3 barrier puzzle."
    );
    syncHUD();
  }

  function advanceToLevel3() {
    state.level = 3;
    state.mode = "loft";
    state.flags.level2Done = true;
    state.level2CompleteTimer = 0;
    state.tangledTime = 0;
    state.playerHitCooldown = 0;
    state.barrierHitCooldown = 0;
    resetLoomBridges([4, 0, 3, 2], [1.0, 1 / 3, 0.75, 2 / 3]);
    helpers.say(
      "Level 3: Tangled Warp",
      "Active tangled warp threads patrol the loft! Time your movement to gather all threads and tune the 4-string loom."
    );
    syncHUD();
  }

  function advanceToLevel4() {
    state.level = 4;
    state.mode = "loft";
    state.flags.level3Done = true;
    state.flags.tapestryCompleted = false;
    state.lives = Math.max(state.lives, 3);
    state.barrierTime = 0;
    state.barrierHitCooldown = 0;
    state.tangledTime = 0;
    state.shiftTime = 0;
    state.lastShiftIdx = 0;
    state.playerHitCooldown = 0;
    resetLoomBridges([6, 6, 6, 6], [1.0, 1.0, 1.0, 1.0]); // All start at 1:1 on 7-notch Level 4 board
    helpers.say(
      "Level 4: The Shifting Loom",
      "A final challenge! Approach the Great Loom (avoiding fast warp knots) to master The Shifting Loom."
    );
    syncHUD();
  }

  function advanceToLevel5() {
    state.level = 5;
    state.mode = "loft";
    state.flags.level4Done = true;
    state.flags.tapestryCompleted = false;
    state.lives = Math.max(state.lives, 3);
    state.barrierTime = 0;
    state.barrierHitCooldown = 0;
    state.tangledTime = 0;
    state.playerHitCooldown = 0;
    state.level5Objective = 0;
    state.level5CompletedObjs = [false, false, false];
    state.victoryTime = 0;
    state.player.x = 186;
    state.player.y = 398;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.target = null;
    resetLoomBridges([6, 6, 6, 6], [1.0, 1.0, 1.0, 1.0]);
    helpers.say(
      "Level 5: Master of the Monochord",
      "Welcome to the Grand Weaving Loft! Cross the patrolling tangled warps to reach the Loom and complete all 3 ratio objectives."
    );
    syncHUD();
  }

  function togglePause() {
    if (
      state.mode === "title" ||
      state.mode === "level_select" ||
      state.mode === "epilogue" ||
      state.mode === "victory" ||
      state.mode === "gameover" ||
      state.mode === "level1_complete" ||
      state.mode === "level2_complete" ||
      state.mode === "level3_complete" ||
      state.mode === "level4_complete"
    ) {
      return;
    }
    state.paused = !state.paused;
    audio.setPaused(state.paused);
    if (state.paused) {
      state.loom.draggingString = -1;
      for (const k of Object.keys(keys)) keys[k] = false;
    }
    syncHUD();
  }

  function syncAudioButtons(on) {
    const label = on ? "Sound: On" : "Sound: Off";
    const hudLabel = on ? "Audio: On" : "Audio: Off";
    if (btnAudio) {
      btnAudio.textContent = label;
      btnAudio.classList.toggle("is-muted", !on);
      btnAudio.setAttribute("aria-pressed", String(on));
    }
    if (btnHudAudio) {
      btnHudAudio.textContent = hudLabel;
      btnHudAudio.classList.toggle("is-muted", !on);
      btnHudAudio.setAttribute("aria-pressed", String(on));
    }
  }

  function toggleAudioControl() {
    const on = audio.toggle();
    syncAudioButtons(on);
    return on;
  }

  function formatTimer(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function computeHudData() {
    let level = "1 · First Threads";
    if (state.flags.tapestryCompleted || state.mode === "epilogue" || state.mode === "victory") {
      level = "5 · Grand Master";
    } else if (state.level === 2) {
      level = "2 · Colorful Barriers";
    } else if (state.level === 3) {
      level = "3 · Tangled Warp";
    } else if (state.level === 4) {
      level = "4 · The Shifting Loom";
    } else if (state.level === 5) {
      level = "5 · Master of the Monochord";
    }

    const activeStrings = getActiveLoomStrings();
    let objective = "Inspect the Drafting Desk";
    let targetRatio =
      state.level === 1
        ? "1:2"
        : state.level === 2
          ? "1:3 & 2:3"
          : state.level === 3
            ? "3:4 · 2:3 · 1:2 · 1:3"
            : activeStrings.map((s) => s.targetLabel).join(" · ");

    if (state.mode === "gameover") {
      objective = "Tapestry unraveled — Restart";
    } else if (state.mode === "level_select") {
      objective = "Select a level to play or replay";
      targetRatio = `${state.maxUnlockedLevel}/5 Unlocked`;
    } else if (state.mode === "level1_complete") {
      objective = "Level 1 Complete! Continue";
      targetRatio = "1:2 Solved!";
    } else if (state.mode === "level2_complete") {
      objective = "Level 2 Complete! Continue";
      targetRatio = "1:3 & 2:3 Solved!";
    } else if (state.mode === "level3_complete") {
      objective = "Level 3 Complete! Enter Level 4";
      targetRatio = "3:4 · 2:3 · 1:2 · 1:3 Solved!";
    } else if (state.mode === "level4_complete") {
      objective = "Level 4 Complete! Enter Level 5";
      targetRatio = "Shifting Loom Mastered!";
    } else if (state.mode === "victory" || state.mode === "epilogue" || state.flags.tapestryCompleted) {
      objective = "Master of the Monochord!";
      targetRatio = "All 3 Trials Crowned";
    } else if (state.mode === "title") {
      objective = "Enter Level 1: First Threads";
    } else if (state.level === 1) {
      if (state.mode === "loom") {
        if (isLoomSolved()) {
          objective = "1:2 Ratio Achieved!";
          targetRatio = "1:2 (Matched!)";
        } else {
          objective = "Move wooden bridge to 1:2";
          targetRatio = "1:2 (Halfway)";
        }
      } else {
        objective = "Approach Great Loom & tune 1:2";
        targetRatio = "1:2 (Halfway)";
      }
    } else if (state.level === 2) {
      if (state.mode === "loom") {
        const b = getBarrierState();
        if (isLoomSolved()) {
          objective = "1:3 & 2:3 Matched!";
          targetRatio = "1:3 & 2:3 (Solved!)";
        } else {
          const s = LEVEL2_STRINGS[state.loom.activeString] || LEVEL2_STRINGS[0];
          objective = `${b.phase.name} (${b.phase.status}): Tune ${s.name}`;
          targetRatio = `I: 1:3 · II: 2:3 (${b.phase.status})`;
        }
      } else {
        objective = "Open Great Loom (Barriers Active)";
        targetRatio = "1:3 & 2:3";
      }
    } else if (state.level === 4) {
      const shift = getLevel4ShiftState();
      if (state.mode === "loom") {
        if (state.loom.weaving) {
          objective = "Weaving Celestial Tapestry...";
          targetRatio = "All Tuned";
        } else if (isLoomSolved()) {
          objective = "Click Weave Tapestry [Enter]";
          targetRatio = "All Tuned (4/4)";
        } else {
          const s = activeStrings[state.loom.activeString] || activeStrings[0];
          objective = `${shift.set.name} · Tune ${s.name} to ${s.targetLabel}`;
          targetRatio = `${activeStrings.map((st) => st.targetLabel).join(" · ")} (${Math.ceil(shift.timeLeft)}s)`;
        }
      } else {
        objective = "Dodge knots & open Shifting Loom";
        targetRatio = `${shift.set.name}: ${activeStrings.map((st) => st.targetLabel).join(" · ")}`;
      }
    } else if (state.level === 5) {
      const obj = LEVEL5_OBJECTIVES[state.level5Objective] || LEVEL5_OBJECTIVES[0];
      const objLabel = `Obj ${state.level5Objective + 1}/${LEVEL5_OBJECTIVES.length}`;
      if (state.mode === "loom") {
        if (state.loom.weaving) {
          objective = "Crowning Masterpiece Tapestry...";
          targetRatio = "All Objectives Complete!";
        } else if (isLoomSolved()) {
          objective =
            state.level5Objective < LEVEL5_OBJECTIVES.length - 1
              ? `Lock ${objLabel} [Enter]`
              : "Crown Masterpiece [Enter]";
          targetRatio = `${objLabel}: All Tuned (4/4)`;
        } else {
          const s = activeStrings[state.loom.activeString] || activeStrings[0];
          objective = `${objLabel} (${obj.shortName}) · ${s.name}`;
          targetRatio = activeStrings.map((st) => st.targetLabel).join(" · ");
        }
      } else {
        objective = `Reach Grand Loom · ${objLabel}`;
        targetRatio = activeStrings.map((st) => st.targetLabel).join(" · ");
      }
    } else if (state.mode === "loom") {
      if (state.loom.weaving) {
        objective = "Weaving Celestial Tapestry...";
        targetRatio = "All Tuned";
      } else if (isLoomSolved()) {
        objective = "Click Weave Tapestry [Enter]";
        targetRatio = "All Tuned (4/4)";
      } else {
        const s = LOOM_STRINGS[state.loom.activeString];
        objective = `Tune ${s.name} to ${s.targetLabel}`;
        targetRatio = `${s.targetLabel} (Active)`;
      }
    } else {
      if (!state.flags.deskChecked) {
        objective = "Inspect Drafting Desk (Fork)";
      } else if (!state.flags.spindleTaken) {
        objective = "Take Linen Shuttle (Spindle)";
      } else if (!state.flags.shuttleDyed) {
        objective = "Dye Shuttle at Indigo Vat";
      } else if (!state.flags.saffronTaken) {
        objective = "Find Saffron in Wool Basket";
      } else if (!state.flags.chestOpened) {
        objective = "Open Chest with Tuning Fork";
      } else {
        objective = "Tune the Great Loom Monochord";
      }
    }

    let progressPct = 0;
    if (state.level === 1) {
      if (state.flags.level1Done || state.mode === "level1_complete") {
        progressPct = 100;
      } else if (state.mode === "loom" && isLoomSolved()) {
        progressPct = 100;
      } else if (state.mode === "loom") {
        progressPct = 50;
      } else {
        progressPct = 15;
      }
    } else if (state.level === 2) {
      if (state.flags.level2Done || state.mode === "level2_complete") {
        progressPct = 100;
      } else {
        const tunedCount = LEVEL2_STRINGS.filter((_, idx) => evaluateBridgeDivision(idx).isMatch).length;
        progressPct = state.mode === "loom" ? 25 + tunedCount * 35 : 15;
      }
    } else if (state.level === 4) {
      if (state.flags.level4Done || state.mode === "level4_complete") {
        progressPct = 100;
      } else {
        const tunedCount = activeStrings.filter((_, idx) => evaluateBridgeDivision(idx).isMatch).length;
        progressPct = state.mode === "loom" ? 20 + tunedCount * 20 : 15;
      }
    } else if (state.level === 5) {
      if (state.flags.tapestryCompleted || state.mode === "victory" || state.mode === "epilogue") {
        progressPct = 100;
      } else {
        const doneObjs = state.level5CompletedObjs.filter(Boolean).length;
        const tunedCount = activeStrings.filter((_, idx) => evaluateBridgeDivision(idx).isMatch).length;
        progressPct = Math.min(98, doneObjs * 32 + Math.round((tunedCount / 4) * 28) + (state.mode === "loom" ? 6 : 0));
      }
    } else if (state.flags.level3Done || state.mode === "level3_complete") {
      progressPct = 100;
    } else {
      const tunedCount = LOOM_STRINGS.filter((_, idx) => evaluateBridgeDivision(idx).isMatch).length;
      const stepsDone =
        (state.flags.deskChecked ? 1 : 0) +
        (state.flags.spindleTaken ? 1 : 0) +
        (state.flags.shuttleDyed ? 1 : 0) +
        (state.flags.saffronTaken ? 1 : 0) +
        (state.flags.chestOpened ? 1 : 0) +
        (state.flags.loomStrung ? 1 : 0) +
        (state.flags.level3Done ? 4 : Math.min(3, tunedCount));
      progressPct = state.flags.level3Done ? 100 : Math.min(95, Math.round((stepsDone / 10) * 100));
    }

    return { level, objective, targetRatio, progressPct };
  }

  function syncHUD() {
    if (!hudEls.level) return;
    const data = computeHudData();
    const timerStr = formatTimer(state.levelTimeRemaining);
    const isLowTime =
      state.levelTimeRemaining <= 15 &&
      state.levelTimeRemaining > 0 &&
      state.mode !== "gameover" &&
      !state.flags.tapestryCompleted;
    const hearts = Array.from({ length: state.maxLives }, (_, i) => (i < state.lives ? "\u2665" : "\u2661")).join(" ");
    const snapshot = `${data.level}|${data.objective}|${data.targetRatio}|${data.progressPct}|${timerStr}|${isLowTime}|${state.lives}|${state.score}|${state.paused}|${state.mode}`;
    if (snapshot === lastHudSnapshot) return;
    lastHudSnapshot = snapshot;

    hudEls.level.textContent = data.level;
    hudEls.objective.textContent = data.objective;
    hudEls.ratio.textContent = data.targetRatio;
    hudEls.progressBar.style.width = `${data.progressPct}%`;
    hudEls.progressText.textContent = `${data.progressPct}%`;
    hudEls.timer.textContent = timerStr;
    hudEls.timer.classList.toggle("is-low", isLowTime);
    hudEls.timer.title = `Level Time Left: ${timerStr} · Total Elapsed: ${formatTimer(state.elapsedTime)}`;
    hudEls.lives.textContent = hearts;
    hudEls.lives.classList.toggle("is-low", state.lives <= 1 && state.lives > 0);
    hudEls.lives.setAttribute("aria-label", `${state.lives} of ${state.maxLives} lives remaining`);
    hudEls.score.textContent = String(state.score);
    hudEls.score.title = `Saved Score: ${state.score} pts · Best: ${state.highScore} pts`;

    if (btnPause) {
      btnPause.textContent = state.paused ? "Resume" : "Pause";
      btnPause.classList.toggle("is-paused", state.paused);
      btnPause.disabled =
        state.mode === "title" ||
        state.mode === "level_select" ||
        state.mode === "epilogue" ||
        state.mode === "victory" ||
        state.mode === "gameover" ||
        state.mode === "level1_complete" ||
        state.mode === "level2_complete" ||
        state.mode === "level3_complete" ||
        state.mode === "level4_complete";
    }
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

  function faceHotspot(hs) {
    const cx = hs.rect.x + hs.rect.w / 2;
    const cy = hs.rect.y + hs.rect.h / 2;
    const dx = cx - state.player.x;
    const dy = cy - state.player.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      state.player.facing = dx >= 0 ? 1 : -1;
      state.player.dir = dx >= 0 ? "right" : "left";
    } else {
      state.player.dir = dy < 0 ? "up" : "down";
    }
  }

  function triggerHotspot(hs) {
    if (!hs) return;
    const dist = Math.hypot(state.player.x - hs.walkTo.x, state.player.y - hs.walkTo.y);
    if (dist <= 32) {
      faceHotspot(hs);
      hs.interact(state, audio, helpers);
    } else {
      state.player.target = {
        x: hs.walkTo.x,
        y: hs.walkTo.y,
        onArrive: () => {
          faceHotspot(hs);
          hs.interact(state, audio, helpers);
        },
      };
    }
  }

  // Monochord board geometry for mouse & keyboard interaction
  function getActiveNotches() {
    return state.level >= 4 ? LEVEL4_NOTCHES : MONOCHORD_NOTCHES;
  }

  function getLevel4ShiftState() {
    const SHIFT_LEN = 18.0;
    const WARN_LEN = 4.0;
    const idx = Math.floor(state.shiftTime / SHIFT_LEN) % LEVEL4_TARGET_SETS.length;
    const elapsed = state.shiftTime % SHIFT_LEN;
    const timeLeft = SHIFT_LEN - elapsed;
    const warning = timeLeft <= WARN_LEN;
    return {
      setIdx: idx,
      set: LEVEL4_TARGET_SETS[idx],
      nextSet: LEVEL4_TARGET_SETS[(idx + 1) % LEVEL4_TARGET_SETS.length],
      elapsed,
      timeLeft,
      warning,
      progress: elapsed / SHIFT_LEN,
    };
  }

  function getActiveLoomStrings() {
    if (state.level === 1) return [FIRST_THREAD_STRING];
    if (state.level === 2) return LEVEL2_STRINGS;
    if (state.level === 3) return LOOM_STRINGS;
    const targets =
      state.level === 5
        ? (LEVEL5_OBJECTIVES[state.level5Objective] || LEVEL5_OBJECTIVES[0]).targets
        : getLevel4ShiftState().set.targets;
    return LEVEL4_BASE_STRINGS.map((base, i) => {
      const targetNotch = targets[i];
      return {
        ...base,
        targetNotch,
        targetLabel: LEVEL4_NOTCHES[targetNotch].label,
      };
    });
  }

  function getLoomGeometry() {
    const board = { x: 130, y: 72, w: 700, h: 374 };
    const stringLeft = 290;
    const stringRight = 760;
    const stringLen = stringRight - stringLeft;
    const stringYs =
      state.level === 1 ? [232] : state.level === 2 ? [192, 272] : [152, 208, 264, 320];
    return { board, stringLeft, stringRight, stringLen, stringYs };
  }

  function getBarrierState() {
    const isL5 = state.level === 5;
    const isL4 = state.level === 4;
    const cyanLen = isL5 ? 1.0 : isL4 ? 1.15 : 1.6;
    const amberLen = isL5 ? 0.85 : isL4 ? 0.9 : 1.2;
    const redLen = isL5 ? 1.5 : isL4 ? 1.65 : 2.0;
    const cycleLen = cyanLen + amberLen + redLen;

    const zoneSets = isL4 || isL5 ? BARRIER_ZONES_L4_L5 : BARRIER_ZONES_L2;
    const roundIdx = Math.floor(state.barrierTime / cycleLen);
    const zoneDef = zoneSets[roundIdx % zoneSets.length];
    const elapsed = state.barrierTime % cycleLen;

    let phaseIdx = 0;
    let timeLeft = 0;
    let progress = 0;
    if (elapsed < cyanLen) {
      phaseIdx = 0; // Cyan = Safe
      timeLeft = cyanLen - elapsed;
      progress = elapsed / cyanLen;
    } else if (elapsed < cyanLen + amberLen) {
      phaseIdx = 1; // Amber = Warning
      timeLeft = cyanLen + amberLen - elapsed;
      progress = (elapsed - cyanLen) / amberLen;
    } else {
      phaseIdx = 2; // Red = Dangerous
      timeLeft = cycleLen - elapsed;
      progress = (elapsed - cyanLen - amberLen) / redLen;
    }

    const basePhase = BARRIER_PHASES[phaseIdx];
    const phase = { ...basePhase, safeNotch: zoneDef.safeNotch };
    return {
      roundIdx,
      phaseIdx,
      phase,
      zones: zoneDef.zones,
      armed: phase.dangerous,
      timeLeft,
      progress,
    };
  }

  function getActiveBarrierAtRatio(ratio) {
    if ((state.level !== 2 && state.level !== 4 && state.level !== 5) || state.mode !== "loom") return null;
    const b = getBarrierState();
    if (!b.armed) return null;
    for (const z of b.zones) {
      if (ratio + BRIDGE_HALF_RATIO >= z.minRatio && ratio - BRIDGE_HALF_RATIO <= z.maxRatio) {
        return {
          kind: "barrier",
          barrier: b,
          label: b.phase.name,
          minRatio: z.minRatio,
          maxRatio: z.maxRatio,
          color: b.phase.color,
        };
      }
    }
    return null;
  }

  function isRatioInActiveBarrier(ratio) {
    return !!getActiveBarrierAtRatio(ratio);
  }

  // Levels 3-5 periodic moving tangled warp obstacles (Loft & Monochord)
  function getLevel3LoftObstacles() {
    if (
      state.level < 3 ||
      state.flags.tapestryCompleted ||
      (state.level === 3 && state.flags.loomStrung)
    ) {
      return [];
    }
    const t = state.tangledTime;
    const speedMult = state.level === 5 ? 1.48 : state.level === 4 ? 1.38 : 1.0;
    const amp = state.level >= 4 ? 54 : 48;
    const obs = [
      {
        id: "left_snare",
        x: 328,
        y: 390 + Math.sin(t * 1.55 * speedMult) * amp,
        r: state.level >= 4 ? 16 : 15,
        color: "#e05a52",
      },
      {
        id: "right_snare",
        x: 614,
        y: 390 - Math.sin(t * 1.75 * speedMult) * amp,
        r: state.level >= 4 ? 16 : 15,
        color: "#b06ee6",
      },
    ];
    if (state.level === 5) {
      obs.push({
        id: "center_snare",
        x: 472,
        y: 392 + Math.cos(t * 2.05) * 52,
        r: 15,
        color: "#3cc8d8",
      });
    }
    return obs;
  }

  function buildSweepKnot(id, strings, center, halfWidth, color, label) {
    return {
      id,
      type: "sweep",
      strings,
      minRatio: center - halfWidth,
      maxRatio: center + halfWidth,
      centerRatio: center,
      armed: true,
      warn: false,
      color,
      label,
    };
  }

  function getLevel3LoomObstacles() {
    if (state.level === 4) return getLevel4LoomObstacles();
    if (state.level === 5) return getLevel5LoomObstacles();
    if (state.level !== 3 || state.mode !== "loom" || state.loom.weaving || state.flags.tapestryCompleted) {
      return [];
    }
    const t = state.tangledTime;
    const sweepCenter = 0.5 + Math.sin(t * 1.05) * 0.13;
    const cycle = t % 6.4;
    const pulseArmed = cycle >= 4.1;
    const pulseWarn = cycle >= 3.2 && cycle < 4.1;
    return [
      buildSweepKnot("sweep_knot", [1, 2], sweepCenter, 0.042, "#e66078", "SWEEP KNOT"),
      {
        id: "pulse_snare",
        type: "pulse",
        strings: [0, 1],
        minRatio: 0.62,
        maxRatio: 0.79,
        centerRatio: 0.705,
        armed: pulseArmed,
        warn: pulseWarn,
        timeLeft: cycle < 3.2 ? 3.2 - cycle : cycle < 4.1 ? 4.1 - cycle : 6.4 - cycle,
        color: "#a864e8",
        label: pulseArmed ? "SNARE ACTIVE" : pulseWarn ? "SNARE INCOMING" : "SNARE CLEAR",
      },
    ];
  }

  function getLevel4LoomObstacles() {
    if (state.level !== 4 || state.mode !== "loom" || state.loom.weaving || state.flags.tapestryCompleted) {
      return [];
    }
    const t = state.tangledTime;
    const upperCenter = 0.39 + Math.sin(t * 1.45) * 0.15;
    const lowerCenter = 0.76 - Math.sin(t * 1.65) * 0.14;
    return [
      buildSweepKnot("l4_sweep_upper", [0, 1], upperCenter, 0.036, "#e05a52", "UPPER KNOT"),
      buildSweepKnot("l4_sweep_lower", [2, 3], lowerCenter, 0.036, "#b06ee6", "LOWER KNOT"),
    ];
  }

  function getLevel5LoomObstacles() {
    if (state.level !== 5 || state.mode !== "loom" || state.loom.weaving || state.flags.tapestryCompleted) {
      return [];
    }
    const t = state.tangledTime;
    const tempo = 1.0 + state.level5Objective * 0.09;
    const upperCenter = 0.39 + Math.sin(t * 1.52 * tempo) * 0.15;
    const lowerCenter = 0.76 - Math.sin(t * 1.7 * tempo) * 0.14;
    const cycle = t % 5.4;
    const pulseArmed = cycle >= 3.5;
    const pulseWarn = cycle >= 2.6 && cycle < 3.5;
    return [
      buildSweepKnot("l5_sweep_upper", [0, 1], upperCenter, 0.036, "#e05a52", "WARP KNOT I"),
      buildSweepKnot("l5_sweep_lower", [2, 3], lowerCenter, 0.036, "#b06ee6", "WARP KNOT II"),
      {
        id: "l5_pulse_mid",
        type: "pulse",
        strings: [1, 2],
        minRatio: 0.45,
        maxRatio: 0.56,
        centerRatio: 0.505,
        armed: pulseArmed,
        warn: pulseWarn,
        timeLeft: cycle < 2.6 ? 2.6 - cycle : cycle < 3.5 ? 3.5 - cycle : 5.4 - cycle,
        color: "#3cc8d8",
        label: pulseArmed ? "CENTER SNARE" : pulseWarn ? "SNARE WARN" : "CENTER CLEAR",
      },
    ];
  }

  function isPointBlockedByL3Obstacle(stringIdx, ratio) {
    const obs = getLevel3LoomObstacles();
    for (const ob of obs) {
      if (
        ob.armed &&
        ob.strings.includes(stringIdx) &&
        ratio + BRIDGE_HALF_RATIO >= ob.minRatio &&
        ratio - BRIDGE_HALF_RATIO <= ob.maxRatio
      ) {
        return ob;
      }
    }
    return null;
  }

  function getBridgeHazardAt(stringIdx, ratio) {
    const barrierHit = getActiveBarrierAtRatio(ratio);
    if (barrierHit) return barrierHit;
    const ob = isPointBlockedByL3Obstacle(stringIdx, ratio);
    if (ob) {
      return {
        kind: "tangled",
        obstacle: ob,
        label: ob.label,
        minRatio: ob.minRatio,
        maxRatio: ob.maxRatio,
        color: ob.color,
      };
    }
    return null;
  }

  function findBridgePathCollision(stringIdx, fromRatio, toRatio) {
    const delta = toRatio - fromRatio;
    const steps = Math.max(8, Math.ceil(Math.abs(delta) / 0.015));
    let lastSafeRatio = fromRatio;
    for (let s = 1; s <= steps; s++) {
      const r = fromRatio + (delta * s) / steps;
      const hit = getBridgeHazardAt(stringIdx, r);
      if (hit) {
        return { blocked: true, hazard: hit, lastSafeRatio };
      }
      lastSafeRatio = r;
    }
    return { blocked: false, hazard: null, lastSafeRatio: toRatio };
  }

  function pickSafeFallbackNotch(stringIdx, currentNotchIdx) {
    const notches = getActiveNotches();
    const order = [];
    for (let offset = 0; offset < notches.length; offset++) {
      if (currentNotchIdx + offset < notches.length) order.push(currentNotchIdx + offset);
      if (offset > 0 && currentNotchIdx - offset >= 0) order.push(currentNotchIdx - offset);
    }
    for (const cand of order) {
      if (!getBridgeHazardAt(stringIdx, notches[cand].ratio)) {
        return cand;
      }
    }
    if (state.level === 2 || state.level === 4 || state.level === 5) {
      return Math.min(notches.length - 1, getBarrierState().phase.safeNotch);
    }
    return notches.length - 1;
  }

  function evaluateBridgeDivision(idx) {
    const activeStrings = getActiveLoomStrings();
    const notches = getActiveNotches();
    const s = activeStrings[idx] || activeStrings[0];
    const targetNotch = notches[s.targetNotch] || notches[0];
    const currentNotchIdx = Math.min(notches.length - 1, Math.max(0, state.loom.notches[idx]));
    const currentNotch = notches[currentNotchIdx];
    const bridgeRatio = state.loom.bridgeRatios ? state.loom.bridgeRatios[idx] : currentNotch.ratio;

    const targetRatio = targetNotch.num / targetNotch.den;
    const isExactFraction = currentNotch.num * targetNotch.den === targetNotch.num * currentNotch.den;
    const isWithinTolerance = Math.abs(bridgeRatio - targetRatio) <= 0.025;
    const isMatch = state.loom.draggingString === idx ? isExactFraction && isWithinTolerance : isExactFraction;

    // Exact inverse frequency calculation f = f0 * (den / num)
    const exactFreq = 220 * (currentNotch.den / currentNotch.num);
    return {
      currentNotch,
      targetNotch,
      bridgeRatio,
      exactFreq,
      isMatch,
    };
  }

  function awardStringScore(idx) {
    if (!state.scoredStrings[idx] && evaluateBridgeDivision(idx).isMatch) {
      state.scoredStrings[idx] = true;
      const pts = state.level === 1 ? 100 : state.level === 2 ? 125 : 150;
      addScore(pts, "ratio");
      audio.playCorrectRatio(idx);
    }
  }

  function penalizeOutOfTuneWeave() {
    if (state.level === 1) return;
    state.lives = Math.max(0, state.lives - 1);
    addScore(-50, "penalties");
    audio.playCollision();
    if (state.lives <= 0) {
      triggerGameOver(
        "dissonance",
        "Dissonance Shatter",
        "Too many out-of-tune weaves snapped the warp threads! Retry this level or restart."
      );
    } else {
      helpers.say(
        "Dissonant Weave (-1 Life, -50 pts)",
        `Red bridges are still out of tune! ${state.lives} ${state.lives === 1 ? "life" : "lives"} remaining. Align all 4 bridges to green.`
      );
    }
  }

  function pluckLoomString(idx) {
    const evalResult = evaluateBridgeDivision(idx);
    state.loom.vibrations[idx] = 1.0;
    audio.playStringVibration(evalResult.exactFreq, evalResult.isMatch);
    awardStringScore(idx);
  }

  function isLoomSolved() {
    const activeStrings = getActiveLoomStrings();
    return activeStrings.every((_, idx) => evaluateBridgeDivision(idx).isMatch);
  }

  function startWeaving() {
    if (!isLoomSolved() || state.loom.weaving) return;
    state.loom.draggingString = -1;
    state.loom.weaving = true;
    state.loom.weaveProgress = 0;
    state.loom.weavePassTimer = 0;
    state.loom.weavePassCount = 0;
    audio.playWeavePass(0);
    helpers.say(
      state.level === 5 ? "Grand Monochord Loom" : "Loom Monochord",
      state.level === 5
        ? "All 3 Grand Ratio Trials mastered! Crown tapestry weaving..."
        : "All four strings sing in Pythagorean harmony! Weaving tapestry G1278..."
    );
  }

  function submitLevel5Objective() {
    if (!isLoomSolved()) {
      penalizeOutOfTuneWeave();
      return;
    }
    state.level5CompletedObjs[state.level5Objective] = true;
    addScore(250, "objectives");
    if (state.level5Objective < LEVEL5_OBJECTIVES.length - 1) {
      state.level5Objective += 1;
      state.scoredStrings = [false, false, false, false];
      state.loom.vibrations = [1, 1, 1, 1];
      audio.playLatchOpen();
      const nextObj = LEVEL5_OBJECTIVES[state.level5Objective];
      const nextTargets = getActiveLoomStrings().map((s) => s.targetLabel).join(" · ");
      helpers.say(
        `Objective ${state.level5Objective}/${LEVEL5_OBJECTIVES.length} Locked! (+250 pts)`,
        `Next Trial — ${nextObj.name}: ${nextTargets}`
      );
      syncHUD();
    } else {
      startWeaving();
    }
  }

  function handleCanvasClick(pos) {
    audio.ensureContext();

    if (state.mode === "title") {
      if (pointInRect(pos.x, pos.y, { x: 492, y: 326, w: 212, h: 44 })) {
        openLevelSelect();
        audio.playPluck(293.33, 0.5, 0.12);
      } else {
        state.mode = "loft";
        audio.playPluck(220, 1.2, 0.16);
      }
      return;
    }

    if (state.mode === "level_select") {
      const { closeBtn, cards } = getLevelSelectLayout();
      if (pointInRect(pos.x, pos.y, closeBtn)) {
        closeLevelSelect();
        return;
      }
      for (const card of cards) {
        if (pointInRect(pos.x, pos.y, card.rect)) {
          launchSelectedLevel(card.id);
          return;
        }
      }
      return;
    }

    if (state.paused) {
      // Resume or Restart buttons inside Pause modal
      if (pointInRect(pos.x, pos.y, { x: 315, y: 294, w: 155, h: 42 })) {
        togglePause();
      } else if (pointInRect(pos.x, pos.y, { x: 490, y: 294, w: 155, h: 42 })) {
        resetGame();
        audio.playPluck(330, 0.8, 0.15);
      }
      return;
    }

    if (state.mode === "gameover") {
      if (pointInRect(pos.x, pos.y, { x: 295, y: 330, w: 175, h: 42 })) {
        retryCurrentLevel();
        audio.playPluck(330, 0.8, 0.15);
      } else if (pointInRect(pos.x, pos.y, { x: 490, y: 330, w: 175, h: 42 })) {
        resetGame();
        audio.playPluck(220, 0.8, 0.15);
      }
      return;
    }

    if (state.mode === "level1_complete") {
      if (pointInRect(pos.x, pos.y, { x: 300, y: 342, w: 180, h: 42 })) {
        advanceToLevel2();
        audio.playPickup();
      } else if (pointInRect(pos.x, pos.y, { x: 496, y: 342, w: 164, h: 42 })) {
        retryCurrentLevel();
      }
      return;
    }

    if (state.mode === "level2_complete") {
      if (pointInRect(pos.x, pos.y, { x: 300, y: 342, w: 180, h: 42 })) {
        advanceToLevel3();
        audio.playPickup();
      } else if (pointInRect(pos.x, pos.y, { x: 496, y: 342, w: 164, h: 42 })) {
        retryCurrentLevel();
      }
      return;
    }

    if (state.mode === "level3_complete") {
      if (pointInRect(pos.x, pos.y, { x: 300, y: 342, w: 180, h: 42 })) {
        advanceToLevel4();
        audio.playPickup();
      } else if (pointInRect(pos.x, pos.y, { x: 496, y: 342, w: 164, h: 42 })) {
        retryCurrentLevel();
      }
      return;
    }

    if (state.mode === "level4_complete") {
      if (pointInRect(pos.x, pos.y, { x: 300, y: 342, w: 180, h: 42 })) {
        advanceToLevel5();
        audio.playPickup();
      } else if (pointInRect(pos.x, pos.y, { x: 496, y: 342, w: 164, h: 42 })) {
        retryCurrentLevel();
      }
      return;
    }

    if (state.mode === "victory") {
      if (pointInRect(pos.x, pos.y, { x: 249, y: 376, w: 146, h: 42 })) {
        retryCurrentLevel();
        audio.playPluck(330, 0.8, 0.15);
      } else if (pointInRect(pos.x, pos.y, { x: 407, y: 376, w: 146, h: 42 })) {
        resetGame();
        audio.playPluck(220, 0.8, 0.15);
      } else if (pointInRect(pos.x, pos.y, { x: 565, y: 376, w: 146, h: 42 })) {
        state.mode = "loft";
      }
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

    // Walk only when clicking inside the walkable loft floor (ignore accidental background clicks)
    if (
      pos.y >= FLOOR_BOUNDS.minY - 6 &&
      pos.y <= FLOOR_BOUNDS.maxY + 12 &&
      pos.x >= FLOOR_BOUNDS.minX - 24 &&
      pos.x <= FLOOR_BOUNDS.maxX + 24
    ) {
      const clamped = clampToFloor(pos.x, pos.y);
      state.player.target = { x: clamped.x, y: clamped.y, onArrive: null };
    }
  }

  function nearestNotchForX(px, stringLeft, stringLen) {
    let bestNotch = 0;
    let bestDist = Infinity;
    getActiveNotches().forEach((n, nIdx) => {
      const nx = stringLeft + n.ratio * stringLen;
      const d = Math.abs(px - nx);
      if (d < bestDist) {
        bestDist = d;
        bestNotch = nIdx;
      }
    });
    return bestNotch;
  }

  function handleLoomClick(pos) {
    if (state.loom.weaving) return;
    const { board, stringLeft, stringRight, stringLen, stringYs } = getLoomGeometry();

    // Close / Return to Loft button
    if (pointInRect(pos.x, pos.y, { x: board.x + board.w - 118, y: board.y + 14, w: 100, h: 28 })) {
      state.loom.draggingString = -1;
      state.mode = "loft";
      return;
    }

    // Action / Weave button (Levels 3, 4 & 5; Levels 1 & 2 complete automatically when targets lock)
    if (state.level >= 3) {
      const weaveBtn = { x: board.x + board.w / 2 - 115, y: board.y + board.h - 54, w: 230, h: 38 };
      if (pointInRect(pos.x, pos.y, weaveBtn)) {
        if (state.level === 5) {
          submitLevel5Objective();
        } else if (isLoomSolved()) {
          startWeaving();
        } else {
          penalizeOutOfTuneWeave();
        }
        return;
      }
    }

    // Click on string track (grab & slide movable bridge) or left pluck button
    const activeStrings = getActiveLoomStrings();
    const notches = getActiveNotches();
    const minRatio = notches[0].ratio;
    for (let i = 0; i < activeStrings.length; i++) {
      const sy = stringYs[i];
      if (pointInRect(pos.x, pos.y, { x: board.x + 22, y: sy - 17, w: 126, h: 34 })) {
        state.loom.activeString = i;
        pluckLoomString(i);
        return;
      }
      if (Math.abs(pos.y - sy) <= 22 && pos.x >= stringLeft - 14 && pos.x <= stringRight + 14) {
        state.loom.activeString = i;
        const fromRatio =
          state.loom.bridgeRatios && typeof state.loom.bridgeRatios[i] === "number"
            ? state.loom.bridgeRatios[i]
            : notches[state.loom.notches[i]].ratio;
        const clampedRatio = Math.max(minRatio, Math.min(1.0, (pos.x - stringLeft) / stringLen));
        const bestNotch = nearestNotchForX(pos.x, stringLeft, stringLen);
        const notchRatio = notches[bestNotch].ratio;
        const path = findBridgePathCollision(i, fromRatio, clampedRatio);
        const endHazard = getBridgeHazardAt(i, notchRatio);
        const blocked = path.hazard || endHazard;
        if (blocked) {
          if (state.loom.blockedFlash) state.loom.blockedFlash[i] = 0.35;
          audio.playBlockedBump();
          penalizeInvalidBridgeMove(i, blocked);
          return;
        }
        state.loom.draggingString = i;
        state.loom.bridgeRatios[i] = clampedRatio;
        state.loom.notches[i] = bestNotch;
        audio.playBridgeSlide(clampedRatio);
        pluckLoomString(i);
        return;
      }
    }
  }

  function updateCanvasCursor(pos) {
    if (state.mode === "level_select") {
      const { closeBtn, cards } = getLevelSelectLayout();
      if (pointInRect(pos.x, pos.y, closeBtn)) {
        state.hoverLevelCard = -1;
        canvas.style.cursor = "pointer";
        return;
      }
      for (const card of cards) {
        if (pointInRect(pos.x, pos.y, card.rect)) {
          state.hoverLevelCard = card.id;
          canvas.style.cursor = card.id <= (state.maxUnlockedLevel || 1) ? "pointer" : "not-allowed";
          return;
        }
      }
      state.hoverLevelCard = -1;
      canvas.style.cursor = "default";
      return;
    }

    if (
      state.mode === "title" ||
      state.mode === "epilogue" ||
      state.mode === "victory" ||
      state.mode === "gameover" ||
      state.mode === "level1_complete" ||
      state.mode === "level2_complete" ||
      state.mode === "level3_complete" ||
      state.mode === "level4_complete" ||
      state.showCodex ||
      state.paused
    ) {
      canvas.style.cursor = "pointer";
      return;
    }

    if (state.mode === "loom") {
      if (state.loom.weaving) {
        canvas.style.cursor = "wait";
        return;
      }
      if (state.loom.draggingString >= 0) {
        canvas.style.cursor = "grabbing";
        return;
      }
      const { board, stringLeft, stringRight, stringLen, stringYs } = getLoomGeometry();
      const weaveBtn = { x: board.x + board.w / 2 - 115, y: board.y + board.h - 54, w: 230, h: 38 };
      const closeBtn = { x: board.x + board.w - 118, y: board.y + 14, w: 100, h: 28 };
      if (
        pointInRect(pos.x, pos.y, closeBtn) ||
        (state.level >= 3 && isLoomSolved() && pointInRect(pos.x, pos.y, weaveBtn))
      ) {
        canvas.style.cursor = "pointer";
        return;
      }
      const activeStrings = getActiveLoomStrings();
      for (let i = 0; i < activeStrings.length; i++) {
        const sy = stringYs[i];
        if (pointInRect(pos.x, pos.y, { x: board.x + 22, y: sy - 17, w: 126, h: 34 })) {
          canvas.style.cursor = "pointer";
          return;
        }
        const bridgeX = stringLeft + (state.loom.bridgeRatios ? state.loom.bridgeRatios[i] : 0.5) * stringLen;
        if (Math.abs(pos.y - sy) <= 22 && Math.abs(pos.x - bridgeX) <= 18) {
          canvas.style.cursor = "grab";
          return;
        }
        if (Math.abs(pos.y - sy) <= 22 && pos.x >= stringLeft - 14 && pos.x <= stringRight + 14) {
          canvas.style.cursor = "pointer";
          return;
        }
      }
      canvas.style.cursor = "default";
      return;
    }

    if (state.hoveredHotspot) {
      canvas.style.cursor = "pointer";
      return;
    }
    if (pos.y >= 468) {
      for (let i = 0; i < state.inventory.length; i++) {
        if (pointInRect(pos.x, pos.y, { x: 24 + i * 56, y: 478, w: 48, h: 48 })) {
          canvas.style.cursor = "pointer";
          return;
        }
      }
    }
    canvas.style.cursor = "default";
  }

  function handlePointerMove(clientX, clientY) {
    const pos = toCanvasCoords(clientX, clientY);
    pointer.x = pos.x;
    pointer.y = pos.y;

    const insideCanvas = pos.x >= 0 && pos.x <= CANVAS_W && pos.y >= 0 && pos.y <= CANVAS_H;
    if (state.paused || state.mode === "gameover") {
      state.hoveredHotspot = null;
      state.loom.hoverString = -1;
      state.loom.hoverNotch = -1;
      updateCanvasCursor(pos);
      return;
    }

    if (!insideCanvas && state.loom.draggingString < 0) {
      state.hoveredHotspot = null;
      state.loom.hoverString = -1;
      state.loom.hoverNotch = -1;
      return;
    }

    if (state.mode === "loom" && !state.loom.weaving) {
      state.hoveredHotspot = null;
      const { stringLeft, stringRight, stringLen, stringYs } = getLoomGeometry();
      if (state.loom.draggingString >= 0) {
        const idx = state.loom.draggingString;
        const notches = getActiveNotches();
        const fromRatio =
          state.loom.bridgeRatios && typeof state.loom.bridgeRatios[idx] === "number"
            ? state.loom.bridgeRatios[idx]
            : notches[state.loom.notches[idx]].ratio;
        const clampedRatio = Math.max(notches[0].ratio, Math.min(1.0, (pos.x - stringLeft) / stringLen));
        const path = findBridgePathCollision(idx, fromRatio, clampedRatio);
        const allowedRatio = path.blocked ? path.lastSafeRatio : clampedRatio;
        const allowedX = stringLeft + allowedRatio * stringLen;
        const bestNotch = nearestNotchForX(allowedX, stringLeft, stringLen);
        const notchRatio = notches[bestNotch].ratio;

        if (path.blocked && state.loom.blockedFlash) {
          state.loom.blockedFlash[idx] = 0.22;
          penalizeInvalidBridgeMove(idx, path.hazard);
        }
        if (!getBridgeHazardAt(idx, allowedRatio)) {
          if (Math.abs(allowedRatio - state.loom.bridgeRatios[idx]) > 0.008) {
            audio.playBridgeSlide(allowedRatio);
          }
          state.loom.bridgeRatios[idx] = allowedRatio;
          if (!getBridgeHazardAt(idx, notchRatio) && bestNotch !== state.loom.notches[idx]) {
            state.loom.notches[idx] = bestNotch;
            pluckLoomString(idx);
          }
        }
        state.loom.hoverString = idx;
        state.loom.hoverNotch = bestNotch;
        updateCanvasCursor(pos);
        return;
      }

      state.loom.hoverString = -1;
      state.loom.hoverNotch = -1;
      const activeStrings = getActiveLoomStrings();
      for (let i = 0; i < activeStrings.length; i++) {
        const sy = stringYs[i];
        if (Math.abs(pos.y - sy) <= 22 && pos.x >= stringLeft - 14 && pos.x <= stringRight + 14) {
          state.loom.hoverString = i;
          state.loom.hoverNotch = nearestNotchForX(pos.x, stringLeft, stringLen);
          break;
        }
      }
      updateCanvasCursor(pos);
      return;
    }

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
    updateCanvasCursor(pos);
  }

  window.addEventListener("pointermove", (e) => {
    handlePointerMove(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    pointer.down = true;
    canvas.focus();
    const pos = toCanvasCoords(e.clientX, e.clientY);
    pointer.x = pos.x;
    pointer.y = pos.y;
    handleCanvasClick(pos);
    updateCanvasCursor(pos);
  });

  function stopDragging() {
    pointer.down = false;
    if (state.loom && state.loom.draggingString >= 0) {
      state.loom.draggingString = -1;
      updateCanvasCursor(pointer);
    }
  }

  window.addEventListener("pointerup", stopDragging);
  window.addEventListener("pointercancel", stopDragging);

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    keys[key] = true;

    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      e.preventDefault();
    }

    audio.ensureContext();

    if (state.mode === "title") {
      if (key === "l") {
        openLevelSelect();
      } else if (key === "enter" || key === " ") {
        state.mode = "loft";
        audio.playPluck(220, 1.2, 0.16);
      }
      return;
    }

    if (state.mode === "level_select") {
      if (key === "escape" || key === "l") {
        closeLevelSelect();
      } else if (["1", "2", "3", "4", "5"].includes(key)) {
        launchSelectedLevel(Number(key));
      }
      return;
    }

    if (key === "l" && !state.loom.weaving) {
      openLevelSelect();
      return;
    }

    if (key === "m") {
      toggleAudioControl();
      return;
    }

    if (key === "p") {
      togglePause();
      return;
    }

    if (e.shiftKey && key === "r") {
      resetGame();
      audio.playPluck(220, 0.8, 0.15);
      return;
    }

    if (state.mode === "level1_complete") {
      if (key === "enter" || key === " ") {
        advanceToLevel2();
        audio.playPickup();
      } else if (key === "r") {
        retryCurrentLevel();
      }
      return;
    }

    if (state.mode === "level2_complete") {
      if (key === "enter" || key === " ") {
        advanceToLevel3();
        audio.playPickup();
      } else if (key === "r") {
        retryCurrentLevel();
      }
      return;
    }

    if (state.mode === "level3_complete") {
      if (key === "enter" || key === " ") {
        advanceToLevel4();
        audio.playPickup();
      } else if (key === "r") {
        retryCurrentLevel();
      }
      return;
    }

    if (state.mode === "level4_complete") {
      if (key === "enter" || key === " ") {
        advanceToLevel5();
        audio.playPickup();
      } else if (key === "r") {
        retryCurrentLevel();
      }
      return;
    }

    if (state.mode === "victory") {
      if (key === "enter" || key === " ") {
        retryCurrentLevel();
        audio.playPluck(330, 0.8, 0.15);
      } else if (key === "r") {
        resetGame();
        audio.playPluck(220, 0.8, 0.15);
      }
      return;
    }

    if (state.mode === "gameover") {
      if (key === "enter" || key === " ") {
        retryCurrentLevel();
        audio.playPluck(330, 0.8, 0.15);
      } else if (key === "r") {
        resetGame();
        audio.playPluck(220, 0.8, 0.15);
      }
      return;
    }

    if (state.paused) {
      if (key === "escape" || key === "enter" || key === " ") {
        togglePause();
      } else if (key === "r") {
        resetGame();
        audio.playPluck(220, 0.8, 0.15);
      }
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
      const activeStrings = getActiveLoomStrings();
      const maxStrings = activeStrings.length;
      const notches = getActiveNotches();
      if (key === "arrowup" || key === "w") {
        state.loom.activeString = (state.loom.activeString + maxStrings - 1) % maxStrings;
      } else if (key === "arrowdown" || key === "s") {
        state.loom.activeString = (state.loom.activeString + 1) % maxStrings;
      } else if (key === "arrowleft" || key === "a") {
        const s = state.loom.activeString;
        const curNotch = state.loom.notches[s];
        const nextNotch = Math.max(0, curNotch - 1);
        const nr = notches[nextNotch].ratio;
        const path = findBridgePathCollision(s, notches[curNotch].ratio, nr);
        const keyHazard = path.hazard || getBridgeHazardAt(s, nr);
        if (nextNotch !== curNotch && !keyHazard) {
          state.loom.notches[s] = nextNotch;
          audio.playBridgeSlide(nr);
          pluckLoomString(s);
        } else {
          if (state.loom.blockedFlash) state.loom.blockedFlash[s] = 0.32;
          audio.playBlockedBump();
          if (keyHazard) penalizeInvalidBridgeMove(s, keyHazard);
        }
      } else if (key === "arrowright" || key === "d") {
        const s = state.loom.activeString;
        const curNotch = state.loom.notches[s];
        const nextNotch = Math.min(notches.length - 1, curNotch + 1);
        const nr = notches[nextNotch].ratio;
        const path = findBridgePathCollision(s, notches[curNotch].ratio, nr);
        const keyHazard = path.hazard || getBridgeHazardAt(s, nr);
        if (nextNotch !== curNotch && !keyHazard) {
          state.loom.notches[s] = nextNotch;
          audio.playBridgeSlide(nr);
          pluckLoomString(s);
        } else {
          if (state.loom.blockedFlash) state.loom.blockedFlash[s] = 0.32;
          audio.playBlockedBump();
          if (keyHazard) penalizeInvalidBridgeMove(s, keyHazard);
        }
      } else if (key === " " || key === "e") {
        pluckLoomString(state.loom.activeString);
      } else if (key === "enter" && state.level >= 3) {
        if (state.level === 5) {
          submitLevel5Objective();
        } else if (isLoomSolved()) {
          startWeaving();
        } else {
          penalizeOutOfTuneWeave();
        }
      } else if (["1", "2", "3", "4"].includes(key)) {
        const idx = Number(key) - 1;
        if (idx < maxStrings) {
          state.loom.activeString = idx;
          pluckLoomString(idx);
        }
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

  window.addEventListener("blur", () => {
    for (const k of Object.keys(keys)) {
      keys[k] = false;
    }
    stopDragging();
  });

  if (btnLevels) {
    btnLevels.addEventListener("click", () => {
      if (!state.loom.weaving) {
        openLevelSelect();
      }
      canvas.focus();
    });
  }

  btnJournal.addEventListener("click", () => {
    if (state.paused || state.mode === "gameover") return;
    if (state.mode === "title") state.mode = "loft";
    state.showCodex = !state.showCodex;
    canvas.focus();
  });

  btnAudio.addEventListener("click", () => {
    toggleAudioControl();
    canvas.focus();
  });

  if (btnHudAudio) {
    btnHudAudio.addEventListener("click", () => {
      toggleAudioControl();
      canvas.focus();
    });
  }

  btnPause.addEventListener("click", () => {
    togglePause();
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
    const r = PLAYER_FOOT_RADIUS;
    for (const box of OBSTACLES) {
      const left = box.x - r;
      const right = box.x + box.w + r;
      const top = box.y - r;
      const bottom = box.y + box.h + r;
      if (cx > left && cx < right && cy > top && cy < bottom) {
        const dTop = Math.abs(cy - top);
        const dBottom = Math.abs(bottom - cy);
        const dLeft = Math.abs(cx - left);
        const dRight = Math.abs(right - cx);
        const min = Math.min(dTop, dBottom, dLeft, dRight);
        if (min === dBottom) cy = bottom;
        else if (min === dTop) cy = top;
        else if (min === dLeft) cx = left;
        else cx = right;
      }
    }
    return { x: cx, y: cy };
  }

  function resolveActiveBridgeCollisions(dt) {
    state.barrierHitCooldown = Math.max(0, state.barrierHitCooldown - dt);
    if (state.barrierHitCooldown > 0) return false;

    const activeStrings = getActiveLoomStrings();
    const notches = getActiveNotches();
    for (let i = 0; i < activeStrings.length; i++) {
      const ratioNow = state.loom.bridgeRatios[i];
      const notchIdx = Math.min(notches.length - 1, Math.max(0, state.loom.notches[i]));
      const notchRatio = notches[notchIdx].ratio;
      const hit = getBridgeHazardAt(i, ratioNow) || getBridgeHazardAt(i, notchRatio);
      if (!hit) continue;

      const safeNotch = pickSafeFallbackNotch(i, notchIdx);
      state.barrierHitCooldown = 0.95;
      state.levelHits += 1;
      if (hit.kind === "barrier") {
        state.barrierHitThisRound = true;
      }
      state.loom.draggingString = -1;
      state.loom.notches[i] = safeNotch;
      state.loom.bridgeRatios[i] = notches[safeNotch].ratio;
      state.loom.vibrations[i] = 1.0;
      if (state.loom.hitFlash) state.loom.hitFlash[i] = 0.75;
      state.lives = Math.max(0, state.lives - 1);
      addScore(-40, "penalties");
      audio.playCollision();

      if (state.lives <= 0) {
        triggerGameOver(
          "collisions",
          hit.kind === "barrier" ? "Phase Barrier Shatter" : "Collision Limit Exceeded",
          hit.kind === "barrier"
            ? "Exceeded allowed collision limit against color barriers!"
            : "Exceeded allowed collision limit with tangled warp knots!"
        );
        return true;
      }
      helpers.say(
        `${hit.label} Hit (-1 Life, -40 pts)`,
        `Bridge ${i + 1} knocked clear into a safe pocket (${state.lives} ${state.lives === 1 ? "life" : "lives"} left).`
      );
      return false;
    }
    return false;
  }

  function checkLoftObstacleCollisions(p) {
    if (state.level < 3 || state.playerHitCooldown > 0) return;
    const loftObs = getLevel3LoftObstacles();
    for (const ob of loftObs) {
      const dist = Math.hypot(p.x - ob.x, p.y - ob.y);
      if (dist < ob.r + 11) {
        state.playerHitCooldown = 1.1;
        state.levelHits += 1;
        state.avoidanceTimer = 0;
        p.target = null;
        p.vx = 0;
        p.vy = 0;
        const nx = dist > 0.01 ? (p.x - ob.x) / dist : p.x >= ob.x ? 1 : -1;
        const ny = dist > 0.01 ? (p.y - ob.y) / dist : 0;
        const pushed = clampToFloor(p.x + nx * 32, p.y + ny * 32);
        p.x = pushed.x;
        p.y = pushed.y;
        state.lives = Math.max(0, state.lives - 1);
        addScore(-30, "penalties");
        audio.playCollision();
        if (state.lives <= 0) {
          triggerGameOver(
            "collisions",
            "Collision Limit Exceeded",
            "Caught too many times by moving warp threads in the loft!"
          );
          return;
        }
        helpers.say(
          "Tangled Warp Snare (-1 Life, -30 pts)",
          `Avoid the moving warp knots on the floor! (${state.lives} ${state.lives === 1 ? "life" : "lives"} remaining)`
        );
        break;
      }
    }
  }

  function update(dt) {
    if (state.paused || state.mode === "gameover") return;

    state.time += dt;
    state.transitionAlpha = Math.max(0, (state.transitionAlpha || 0) - dt * 2.1);
    state.invalidMoveCooldown = Math.max(0, state.invalidMoveCooldown - dt);

    if (state.floatingTexts && state.floatingTexts.length) {
      for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
        const ft = state.floatingTexts[i];
        ft.y -= 26 * dt;
        ft.life -= dt;
        if (ft.life <= 0) state.floatingTexts.splice(i, 1);
      }
    }
    if (state.stepPuffs && state.stepPuffs.length) {
      for (let i = state.stepPuffs.length - 1; i >= 0; i--) {
        const sp = state.stepPuffs[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.r += 4 * dt;
        sp.life -= dt;
        if (sp.life <= 0) state.stepPuffs.splice(i, 1);
      }
    }
    if (state.mode === "victory") {
      state.victoryTime += dt;
    }
    if (state.mode === "loft" || state.mode === "loom") {
      state.elapsedTime += dt;
      if (!state.flags.tapestryCompleted && !state.loom.weaving && !(state.level <= 2 && isLoomSolved())) {
        state.levelTimeRemaining = Math.max(0, state.levelTimeRemaining - dt);
        if (state.levelTimeRemaining <= 0) {
          triggerGameOver(
            "timeout",
            "Time Expired!",
            "You ran out of time before completing all required ratio puzzles!"
          );
          return;
        }
      }
      if (state.level >= 3 && !state.flags.tapestryCompleted) {
        state.tangledTime += dt;
        state.playerHitCooldown = Math.max(0, state.playerHitCooldown - dt);
        state.avoidanceTimer += dt;
        if (state.avoidanceTimer >= 5.0) {
          state.avoidanceTimer -= 5.0;
          addScore(25, "avoidance");
        }
      }
    }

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
    for (const sp of state.particles.sparks) {
      sp.y += sp.speedY * dt;
      sp.x += Math.sin(state.time * 1.6 + sp.phase) * 5 * dt;
      if (sp.y < 126) {
        sp.y = 315;
        sp.x = 505 + Math.random() * 122;
      }
    }

    // Loom string vibration decay, smooth bridge sliding & weaving sequence
    if (state.mode === "loom") {
      const bridgeBlend = 1 - Math.exp(-18 * dt);
      const notches = getActiveNotches();
      const activeCount = getActiveLoomStrings().length;
      for (let i = 0; i < activeCount; i++) {
        state.loom.vibrations[i] = Math.max(0, state.loom.vibrations[i] - dt * 1.1);
        if (state.loom.blockedFlash) {
          state.loom.blockedFlash[i] = Math.max(0, state.loom.blockedFlash[i] - dt);
        }
        if (state.loom.hitFlash) {
          state.loom.hitFlash[i] = Math.max(0, state.loom.hitFlash[i] - dt);
        }
        if (state.loom.draggingString !== i) {
          const idx = Math.min(notches.length - 1, Math.max(0, state.loom.notches[i]));
          const targetRatio = notches[idx].ratio;
          state.loom.bridgeRatios[i] += (targetRatio - state.loom.bridgeRatios[i]) * bridgeBlend;
        }
      }

      // Level 1 completes automatically when the 1:2 ratio is achieved
      if (state.level === 1 && !state.flags.level1Done) {
        if (evaluateBridgeDivision(0).isMatch && state.loom.draggingString !== 0) {
          state.level1CompleteTimer += dt;
          if (state.level1CompleteTimer >= 0.45) {
            state.flags.level1Done = true;
            markLevelCompleted(1);
            const res = awardLevelCompletionBonus(250, 35, 200, 50);
            state.mode = "level1_complete";
            audio.playLevelComplete(1);
            helpers.say(
              "Level 1 Complete!",
              `1:2 solved (+${res.totalBonus} pts incl. +${res.speedBonus} speed bonus)! Ready for Level 2.`
            );
          }
        } else {
          state.level1CompleteTimer = 0;
        }
      }

      // Level 2: Cycling Colorful Barriers & 1:3 / 2:3 Fast Bridge Repositioning
      if (state.level === 2 && !state.flags.level2Done) {
        state.barrierTime += dt;
        const b = getBarrierState();
        if (b.roundIdx > state.lastBarrierRound) {
          state.lastBarrierRound = b.roundIdx;
          if (!state.barrierHitThisRound) {
            addScore(60, "avoidance");
          }
          state.barrierHitThisRound = false;
        }
        if (resolveActiveBridgeCollisions(dt)) return;

        const safeSolved =
          isLoomSolved() &&
          state.loom.draggingString === -1 &&
          !getBridgeHazardAt(0, state.loom.bridgeRatios[0]) &&
          !getBridgeHazardAt(1, state.loom.bridgeRatios[1]);

        if (safeSolved) {
          state.level2CompleteTimer += dt;
          if (state.level2CompleteTimer >= 0.35) {
            state.flags.level2Done = true;
            markLevelCompleted(2);
            const res = awardLevelCompletionBonus(400, 55, 250, 50);
            state.mode = "level2_complete";
            audio.playLevelComplete(2);
            helpers.say(
              "Level 2 Complete!",
              `Colorful Barriers mastered (+${res.totalBonus} pts: +${res.speedBonus} speed, +${res.avoidBonus} dodge)!`
            );
          }
        } else {
          state.level2CompleteTimer = 0;
        }
      }

      // Level 3: Periodic Moving Tangled Warp Obstacles on the 4-String Monochord
      if (state.level === 3 && !state.loom.weaving && !state.flags.tapestryCompleted) {
        if (resolveActiveBridgeCollisions(dt)) return;
      }

      // Levels 4 & 5: Faster Red/Amber/Cyan Barriers + Moving Tangled Knots (+ Shifting Targets in L4)
      if ((state.level === 4 || state.level === 5) && !state.loom.weaving && !state.flags.tapestryCompleted) {
        state.barrierTime += dt;
        const b = getBarrierState();
        if (b.roundIdx > state.lastBarrierRound) {
          state.lastBarrierRound = b.roundIdx;
          if (!state.barrierHitThisRound) {
            addScore(60, "avoidance");
          }
          state.barrierHitThisRound = false;
        }

        if (state.level === 4) {
          state.shiftTime += dt;
          const shift = getLevel4ShiftState();
          if (shift.setIdx !== state.lastShiftIdx) {
            state.lastShiftIdx = shift.setIdx;
            state.scoredStrings = [false, false, false, false];
            audio.playPluck(330, 0.45, 0.14);
            helpers.say(
              `Target Ratios Shifted (${shift.set.name})`,
              `New target ratios: ${getActiveLoomStrings().map((s) => s.targetLabel).join(" · ")}!`
            );
          }
        }

        if (resolveActiveBridgeCollisions(dt)) return;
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
          if (state.level === 3) {
            state.flags.level3Done = true;
            markLevelCompleted(3);
            const res = awardLevelCompletionBonus(450, 95, 300, 100);
            state.mode = "level3_complete";
            audio.playLevelComplete(3);
            helpers.say(
              "Level 3 Complete!",
              `Tangled Warp mastered (+${res.totalBonus} pts: +${res.speedBonus} speed, +${res.avoidBonus} dodge)!`
            );
          } else if (state.level === 4) {
            state.flags.level4Done = true;
            markLevelCompleted(4);
            const res = awardLevelCompletionBonus(550, 80, 350, 120);
            state.mode = "level4_complete";
            audio.playLevelComplete(4);
            helpers.say(
              "Level 4 Complete!",
              `The Shifting Loom mastered (+${res.totalBonus} pts: +${res.speedBonus} speed, +${res.avoidBonus} dodge)!`
            );
          } else {
            state.flags.tapestryCompleted = true;
            markLevelCompleted(5);
            const res = awardLevelCompletionBonus(750, 105, 450, 200);
            state.victoryTime = 0;
            state.mode = "victory";
            saveCurrentScore();
            audio.playLevelComplete(5);
            helpers.say(
              "Master of the Monochord!",
              `Final Score: ${state.score} (+${res.speedBonus} speed, +${res.avoidBonus} dodge, +${res.lifeBonus} life)!`
            );
          }
        }
      }
      return;
    }

    if (state.mode !== "loft" || state.showCodex) return;

    // Player smooth 4-way movement (WASD / Arrow keys + click-to-walk)
    const p = state.player;
    let dx = 0;
    let dy = 0;
    if (keys["a"] || keys["arrowleft"]) dx -= 1;
    if (keys["d"] || keys["arrowright"]) dx += 1;
    if (keys["w"] || keys["arrowup"]) dy -= 1;
    if (keys["s"] || keys["arrowdown"]) dy += 1;

    const maxSpeed = 188;
    const accel = 15;
    let targetVx = 0;
    let targetVy = 0;
    let arriving = false;

    if (dx !== 0 || dy !== 0) {
      // Manual keyboard input overrides click-to-walk target
      p.target = null;
      const len = Math.hypot(dx, dy);
      targetVx = (dx / len) * maxSpeed;
      targetVy = (dy / len) * maxSpeed;
    } else if (p.target) {
      const tx = p.target.x - p.x;
      const ty = p.target.y - p.y;
      const dist = Math.hypot(tx, ty);
      if (dist <= 6) {
        const cb = p.target.onArrive;
        p.x = p.target.x;
        p.y = p.target.y;
        p.vx = 0;
        p.vy = 0;
        p.target = null;
        arriving = true;
        if (cb) cb();
      } else {
        const approachSpeed = dist < 26 ? maxSpeed * (0.45 + (dist / 26) * 0.55) : maxSpeed;
        targetVx = (tx / dist) * approachSpeed;
        targetVy = (ty / dist) * approachSpeed;
      }
    }

    if (!arriving) {
      // Smooth exponential velocity easing for responsive starts and soft stops
      const blend = 1 - Math.exp(-accel * dt);
      p.vx += (targetVx - p.vx) * blend;
      p.vy += (targetVy - p.vy) * blend;
      if (targetVx === 0 && Math.abs(p.vx) < 3) p.vx = 0;
      if (targetVy === 0 && Math.abs(p.vy) < 3) p.vy = 0;

      const stepX = p.vx * dt;
      const stepY = p.vy * dt;

      if (stepX !== 0 || stepY !== 0) {
        const next = clampToFloor(p.x + stepX, p.y + stepY);
        const moved = Math.hypot(next.x - p.x, next.y - p.y);
        if (p.target && moved < 0.2) {
          // Blocked while auto-walking; slide along the freer axis
          const slideX = clampToFloor(p.x + stepX, p.y);
          const slideY = clampToFloor(p.x, p.y + stepY);
          if (Math.hypot(slideX.x - p.x, slideX.y - p.y) >= 0.2) {
            p.x = slideX.x;
          } else if (Math.hypot(slideY.x - p.x, slideY.y - p.y) >= 0.2) {
            p.y = slideY.y;
          } else {
            p.target = null;
            p.vx = 0;
            p.vy = 0;
          }
        } else {
          p.x = next.x;
          p.y = next.y;
        }
      }
    }

    const speedNow = Math.hypot(p.vx, p.vy);
    p.moveAmount = Math.min(1, speedNow / maxSpeed);

    // Update 4-direction facing from active input or velocity
    if (speedNow > 12) {
      if (Math.abs(p.vx) >= Math.abs(p.vy)) {
        p.dir = p.vx > 0 ? "right" : "left";
        p.facing = p.vx > 0 ? 1 : -1;
      } else {
        p.dir = p.vy < 0 ? "up" : "down";
      }
      p.walkCycle += dt * (8 + p.moveAmount * 5);
      p.stepTimer += dt;
      if (p.stepTimer >= 0.34) {
        p.stepTimer = 0;
        spawnStepPuff(p.x, p.y);
        audio.playStep();
      }
    } else {
      p.walkCycle = 0;
      p.stepTimer = 0.2;
    }

    // Idle eye-blink cycle
    p.blinkTimer -= dt;
    if (p.blinkTimer <= 0) {
      if (p.isBlinking) {
        p.isBlinking = false;
        p.blinkTimer = 2.4 + Math.random() * 2.5;
      } else {
        p.isBlinking = true;
        p.blinkTimer = 0.13;
      }
    }

    // Levels 3-5: Periodic moving tangled warp obstacles on the loft floor
    checkLoftObstacleCollisions(p);
  }

  // ------------------------------------------------------------------------
  // 8. Canvas Rendering
  // ------------------------------------------------------------------------
  function render() {
    syncCanvasResolution();
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    drawLoftEnvironment();
    drawHotspots();
    drawSunbeamsAndDust();
    drawBottomHUD();

    if (state.paused) {
      drawPauseOverlay();
    } else if (state.mode === "gameover") {
      drawGameOverOverlay();
    } else if (state.mode === "level1_complete") {
      drawLevel1CompleteOverlay();
    } else if (state.mode === "level2_complete") {
      drawLevel2CompleteOverlay();
    } else if (state.mode === "level3_complete") {
      drawLevel3CompleteOverlay();
    } else if (state.mode === "level4_complete") {
      drawLevel4CompleteOverlay();
    } else if (state.mode === "victory") {
      drawVictoryOverlay();
    } else if (state.mode === "loom") {
      drawLoomOverlay();
    } else if (state.showCodex) {
      drawCodexModal();
    } else if (state.mode === "title") {
      drawTitleOverlay();
    } else if (state.mode === "level_select") {
      drawLevelSelectOverlay();
    } else if (state.mode === "epilogue") {
      drawEpilogueOverlay();
    }

    drawFloatingTexts();

    if (state.transitionAlpha > 0.005) {
      ctx.save();
      ctx.fillStyle = `rgba(12, 8, 6, ${state.transitionAlpha})`;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.restore();
    }

    syncHUD();
  }

  function drawFloatingTexts() {
    if (!state.floatingTexts || !state.floatingTexts.length) return;
    ctx.save();
    ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const ft of state.floatingTexts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.fillStyle = "rgba(15, 10, 7, 0.85)";
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  function getOrBuildLoftCache(levelNum) {
    const key = `${levelNum}_${currentDpr}`;
    if (loftBackdropCache[key]) return loftBackdropCache[key];

    const off = document.createElement("canvas");
    off.width = Math.round(CANVAS_W * currentDpr);
    off.height = Math.round(468 * currentDpr);
    const g = off.getContext("2d");
    g.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
    const theme = getLevelTheme(levelNum);

    // 1. Back wall plaster & level-specific ambient palette
    const wallGrad = g.createLinearGradient(0, 0, 0, 340);
    wallGrad.addColorStop(0, theme.wallTop);
    wallGrad.addColorStop(0.5, theme.wallMid);
    wallGrad.addColorStop(1, theme.wallBot);
    g.fillStyle = wallGrad;
    g.fillRect(0, 0, CANVAS_W, 336);

    for (let x = 36; x < CANVAS_W - 36; x += 148) {
      g.fillStyle = theme.bayFill;
      g.fillRect(x, 76, 126, 250);
      g.strokeStyle = "#22150d";
      g.lineWidth = 2;
      g.strokeRect(x, 76, 126, 250);
    }

    // Timber wainscoting
    g.fillStyle = theme.wainscot;
    g.fillRect(0, 254, CANVAS_W, 74);
    g.fillStyle = "#4d3423";
    g.fillRect(0, 250, CANVAS_W, 6);
    g.strokeStyle = "#1a100a";
    g.lineWidth = 1.5;
    for (let px = 18; px < CANVAS_W; px += 48) {
      g.strokeRect(px, 262, 36, 56);
    }

    // Clerestory Window backdrop sky + stonework (stars animate dynamically on top)
    {
      const x = 192, y = 54, w = 116, h = 162;
      g.save();
      g.beginPath();
      g.moveTo(x, y + h);
      g.lineTo(x, y + w / 2);
      g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
      g.lineTo(x + w, y + h);
      g.closePath();
      const skyGrad = g.createLinearGradient(x, y, x, y + h);
      skyGrad.addColorStop(0, theme.skyTop);
      skyGrad.addColorStop(0.55, theme.skyMid);
      skyGrad.addColorStop(1, theme.skyBot);
      g.fillStyle = skyGrad;
      g.fill();
      g.strokeStyle = "#241810";
      g.lineWidth = 3;
      g.stroke();
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x + w / 2, y);
      g.lineTo(x + w / 2, y + h);
      g.moveTo(x, y + h * 0.45);
      g.lineTo(x + w, y + h * 0.45);
      g.moveTo(x, y + h * 0.72);
      g.lineTo(x + w, y + h * 0.72);
      g.stroke();
      g.fillStyle = "#5a4636";
      g.fillRect(x - 8, y + h - 4, w + 16, 12);
      g.restore();
    }

    // Balcony Arch static masonry & hills (stars animate live on top)
    {
      const x = 774, y = 88, w = 114, h = 138;
      g.save();
      g.beginPath();
      g.moveTo(x, y + h);
      g.lineTo(x, y + w * 0.48);
      g.arc(x + w / 2, y + w * 0.48, w / 2, Math.PI, 0);
      g.lineTo(x + w, y + h);
      g.closePath();
      const nightGrad = g.createLinearGradient(x, y, x, y + h);
      nightGrad.addColorStop(0, theme.balconyTop);
      nightGrad.addColorStop(0.7, theme.balconyMid);
      nightGrad.addColorStop(1, theme.balconyBot);
      g.fillStyle = nightGrad;
      g.fill();
      g.save();
      g.clip();
      if (theme.hasMoon) {
        g.fillStyle = "#f5e3ad";
        g.beginPath();
        g.arc(x + w * 0.66, y + 40, 11, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = theme.balconyTop;
        g.beginPath();
        g.arc(x + w * 0.66 + 4, y + 37, 9.5, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#1c1a29";
      g.beginPath();
      g.moveTo(x, y + h);
      g.lineTo(x, y + h - 28);
      g.lineTo(x + w * 0.35, y + h - 42);
      g.lineTo(x + w * 0.7, y + h - 24);
      g.lineTo(x + w, y + h - 36);
      g.lineTo(x + w, y + h);
      g.closePath();
      g.fill();
      g.restore();
      g.strokeStyle = "#3a2517";
      g.lineWidth = 4;
      g.stroke();
      g.fillStyle = "#4d3320";
      g.fillRect(x - 6, y + h - 18, w + 12, 20);
      g.strokeStyle = "#23150c";
      g.lineWidth = 1.5;
      g.strokeRect(x - 6, y + h - 18, w + 12, 20);
      g.restore();
    }

    // 2. Perspective Plank Loft Floor
    const floorGrad = g.createLinearGradient(0, 326, 0, 468);
    floorGrad.addColorStop(0, theme.floorTop);
    floorGrad.addColorStop(1, theme.floorBot);
    g.fillStyle = floorGrad;
    g.fillRect(0, 326, CANVAS_W, 142);
    g.fillStyle = "rgba(255, 220, 175, 0.03)";
    for (let row = 0; row < 5; row += 2) {
      g.fillRect(0, 326 + row * 28, CANVAS_W, 28);
    }
    g.strokeStyle = "rgba(18, 10, 6, 0.48)";
    g.lineWidth = 1.5;
    for (let i = 0; i <= 12; i++) {
      g.beginPath();
      g.moveTo(40 + i * 74, 326);
      g.lineTo(-60 + i * 92, 468);
      g.stroke();
    }
    for (let y = 354; y < 465; y += 28) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(CANVAS_W, y);
      g.stroke();
    }

    // 3. Level-themed Floor Rug
    {
      const x = 312, y = 370, w = 336, h = 76;
      g.save();
      g.strokeStyle = "#d9c8a2";
      g.lineWidth = 1.5;
      for (let fy = y + 6; fy < y + h - 4; fy += 6) {
        g.beginPath();
        g.moveTo(x - 9, fy);
        g.lineTo(x, fy);
        g.moveTo(x + w, fy);
        g.lineTo(x + w + 9, fy);
        g.stroke();
      }
      g.fillStyle = theme.rugOuter;
      g.fillRect(x, y, w, h);
      g.strokeStyle = theme.rugAccent;
      g.lineWidth = 2;
      g.strokeRect(x + 5, y + 5, w - 10, h - 10);
      g.fillStyle = theme.rugInner;
      g.fillRect(x + 16, y + 13, w - 32, h - 26);
      g.fillStyle = theme.rugAccent;
      for (let cx = x + 48; cx < x + w - 28; cx += 48) {
        g.beginPath();
        g.moveTo(cx, y + h / 2 - 12);
        g.lineTo(cx + 13, y + h / 2);
        g.lineTo(cx, y + h / 2 + 12);
        g.lineTo(cx - 13, y + h / 2);
        g.closePath();
        g.fill();
        g.fillStyle = theme.rugOuter;
        g.beginPath();
        g.arc(cx, y + h / 2, 3.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = theme.rugAccent;
      }
      g.restore();
    }

    // 4. Secondary Loom & Loft Catwalk Beams
    {
      const x = 666, y = 152, w = 82, h = 158;
      g.fillStyle = "#462e1d";
      g.fillRect(x, y, 10, h);
      g.fillRect(x + w - 10, y, 10, h);
      g.fillRect(x - 4, y + 4, w + 8, 12);
      g.fillRect(x - 4, y + h - 14, w + 8, 12);
      g.fillStyle = "#6c482d";
      g.fillRect(x + 8, y + 66, w - 16, 7);
      for (let i = 0; i < 6; i++) {
        const wx = x + 16 + i * 10;
        g.strokeStyle = i % 2 === 0 ? "rgba(216, 188, 134, 0.35)" : "rgba(170, 140, 100, 0.3)";
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(wx, y + 16);
        g.lineTo(wx, y + h - 14);
        g.stroke();
      }
      const tx = x + 12, ty = y + h - 64, tw = w - 24, th = h - 92;
      g.fillStyle = theme.rugOuter;
      g.fillRect(tx, ty, tw, th);
      g.strokeStyle = theme.rugAccent;
      g.lineWidth = 2;
      for (let row = 0; row < 3; row++) {
        const ry = ty + 14 + row * 20;
        g.beginPath();
        g.moveTo(tx + 4, ry);
        g.lineTo(tx + tw * 0.25, ry - 7);
        g.lineTo(tx + tw * 0.5, ry);
        g.lineTo(tx + tw * 0.75, ry - 7);
        g.lineTo(tx + tw - 4, ry);
        g.stroke();
      }
    }

    // Upper rafters & catwalk bridge shell
    g.fillStyle = "#170f0a";
    g.fillRect(0, 0, CANVAS_W, 40);
    g.strokeStyle = "#261910";
    g.lineWidth = 14;
    for (let bx = 85; bx <= 880; bx += 195) {
      g.beginPath();
      g.moveTo(bx, 0);
      g.lineTo(bx - 36, 60);
      g.stroke();
    }
    const by = 56;
    g.fillStyle = "#3d2819";
    g.fillRect(0, by, CANVAS_W, 14);
    g.fillStyle = "#26180f";
    g.fillRect(0, by + 12, CANVAS_W, 4);
    g.fillStyle = "#4e3422";
    g.fillRect(0, by - 18, CANVAS_W, 5);
    g.fillStyle = "#3a2517";
    for (let px = 18; px < CANVAS_W; px += 34) {
      g.fillRect(px, by - 13, 5, 13);
    }
    g.strokeStyle = "#332115";
    g.lineWidth = 8;
    for (const cx of [185, 455, 745]) {
      g.beginPath();
      g.arc(cx, by + 34, 24, Math.PI, Math.PI * 1.5);
      g.stroke();
      g.beginPath();
      g.arc(cx + 10, by + 34, 24, Math.PI * 1.5, Math.PI * 2);
      g.stroke();
    }

    loftBackdropCache[key] = off;
    return off;
  }

  function drawLoftEnvironment() {
    // Blit pre-rendered static architecture & level palette in a single draw call
    ctx.drawImage(getOrBuildLoftCache(state.level), 0, 0, CANVAS_W, 468);

    const theme = getLevelTheme();

    // Animated Clerestory & Balcony twinkling stars
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const st = state.particles.stars[i];
      const tw = (0.35 + Math.sin(state.time * 2.5 + st.phase) * 0.35) * theme.starAlpha;
      if (tw > 0.04) {
        ctx.fillStyle = `rgba(255, 245, 210, ${tw})`;
        ctx.beginPath();
        ctx.arc(204 + st.rx * 92, 68 + st.ry * 72, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let i = 8; i < state.particles.stars.length; i++) {
      const st = state.particles.stars[i];
      const tw = (0.35 + Math.sin(state.time * 2.2 + st.phase) * 0.4) * theme.starAlpha;
      if (tw > 0.04) {
        ctx.fillStyle = `rgba(245, 238, 210, ${tw})`;
        ctx.beginPath();
        ctx.arc(784 + st.rx * 94, 100 + st.ry * 90, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Level-specific animated floor accents
    if (state.level === 4) {
      const brassPulse = 0.28 + Math.sin(state.time * 3.4) * 0.14;
      ctx.save();
      ctx.strokeStyle = `rgba(232, 168, 56, ${brassPulse})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -state.time * 28;
      ctx.beginPath();
      ctx.moveTo(250, 370);
      ctx.quadraticCurveTo(410, 412, 566, 366);
      ctx.stroke();
      ctx.restore();
    } else if (state.level === 5) {
      drawGrandWeavingLoftDecor();
    }

    // Swaying Wall Tapestry + Hanging Skeins + Lanterns & Candles
    drawWallTapestry(48, 86, 108, 124);
    drawHangingLantern(172, 70, 0.3);
    drawHangingLantern(748, 70, 1.9);
    drawHangingSkeins();
    drawCandleSconce(166, 178);
    drawCandleSconce(754, 168);

    // Subtle footstep dust puffs under Elara
    if (state.stepPuffs && state.stepPuffs.length) {
      ctx.save();
      for (const sp of state.stepPuffs) {
        const a = Math.max(0, (sp.life / sp.maxLife) * 0.32);
        ctx.fillStyle = `rgba(232, 212, 172, ${a})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Subtle floor destination ring when walking to a clicked point
    if (state.mode === "loft" && state.player.target) {
      const t = state.player.target;
      const pulse = 0.65 + Math.sin(state.time * 7) * 0.25;
      ctx.save();
      ctx.strokeStyle = `rgba(243, 207, 122, ${pulse})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + 2, 14, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawGrandWeavingLoftDecor() {
    ctx.save();
    // Grand golden resonance circle inlaid around the Great Loom dais
    const pulse = 0.45 + 0.3 * Math.sin(state.time * 2.8);
    ctx.strokeStyle = `rgba(243, 207, 122, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(566, 364, 108, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(60, 200, 216, ${pulse * 0.7})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(566, 364, 128, 34, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Ceremonial multi-color harmonic garlands draped along upper rafters
    const garlandCols = ["#e05a52", "#e8a838", "#3cc8d8", "#f3cf7a"];
    for (let g = 0; g < 4; g++) {
      const gx1 = 68 + g * 218;
      const gx2 = gx1 + 196;
      ctx.strokeStyle = garlandCols[g];
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.moveTo(gx1, 70);
      ctx.quadraticCurveTo((gx1 + gx2) / 2, 102 + Math.sin(state.time * 2 + g) * 3, gx2, 70);
      ctx.stroke();
      ctx.fillStyle = PALETTE.brassBright;
      ctx.beginPath();
      ctx.arc((gx1 + gx2) / 2, 87 + Math.sin(state.time * 2 + g) * 1.5, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWallTapestry(x, y, w, h) {
    ctx.save();
    // Wooden hanging rod with brass endcaps
    ctx.fillStyle = "#5c3d27";
    ctx.fillRect(x - 6, y, w + 12, 6);
    ctx.fillStyle = PALETTE.brass;
    ctx.beginPath();
    ctx.arc(x - 6, y + 3, 4, 0, Math.PI * 2);
    ctx.arc(x + w + 6, y + 3, 4, 0, Math.PI * 2);
    ctx.fill();

    // Tapestry cloth body
    const sway = Math.sin(state.time * 1.4) * 1.2;
    ctx.fillStyle = "#692826";
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x + w, y + 6);
    ctx.lineTo(x + w + sway, y + h);
    ctx.lineTo(x + sway, y + h);
    ctx.closePath();
    ctx.fill();

    // Indigo inner field & gold geometric border
    ctx.fillStyle = "#223859";
    ctx.fillRect(x + 12, y + 18, w - 24, h - 32);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 12, y + 18, w - 24, h - 32);

    // Woven crescent moon & star pattern
    ctx.fillStyle = "#f0cc6e";
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 54, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#223859";
    ctx.beginPath();
    ctx.arc(x + w / 2 + 6, y + 50, 13, 0, Math.PI * 2);
    ctx.fill();

    // Stepped diamond motif below moon
    ctx.fillStyle = "#d99b26";
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + 76);
    ctx.lineTo(x + w / 2 + 16, y + 92);
    ctx.lineTo(x + w / 2, y + 108);
    ctx.lineTo(x + w / 2 - 16, y + 92);
    ctx.closePath();
    ctx.fill();

    // Bottom fringe tassels
    ctx.strokeStyle = "#dfd0ad";
    ctx.lineWidth = 1.5;
    for (let fx = x + 6; fx <= x + w - 6; fx += 8) {
      ctx.beginPath();
      ctx.moveTo(fx + sway, y + h);
      ctx.lineTo(fx + sway * 1.5, y + h + 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHangingLantern(x, y, phase) {
    const swing = Math.sin(state.time * 1.6 + phase) * 3;
    const lx = x + swing;
    const ly = y + 22;

    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 42);
    glow.addColorStop(0, "rgba(255, 206, 112, 0.35)");
    glow.addColorStop(1, "rgba(255, 170, 70, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 42, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#23170f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(lx, ly - 9);
    ctx.stroke();

    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(lx - 6, ly - 9, 12, 3);
    ctx.fillStyle = "#ffd977";
    ctx.fillRect(lx - 4, ly - 6, 8, 11);
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(lx - 6, ly + 5, 12, 3);
  }

  function drawHangingSkeins() {
    const groups = [
      { startX: 332, colors: ["#c4483d", "#e3a62e", "#3d6ca8", "#4d8a5e", "#94487a", "#e6d6b5"] },
      { startX: 668, colors: ["#e3a62e", "#3d6ca8", "#c4483d"] },
    ];

    ctx.save();
    for (const g of groups) {
      for (let i = 0; i < g.colors.length; i++) {
        const anchorX = g.startX + i * 23;
        const anchorY = 70;
        const sway = Math.sin(state.time * 1.8 + i * 0.75 + g.startX * 0.02) * 3.5;
        const len = 36 + (i % 3) * 10;

        // Suspension cord from wooden bridge
        ctx.strokeStyle = "#6c4e35";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(anchorX, anchorY);
        ctx.lineTo(anchorX + sway * 0.5, anchorY + 12);
        ctx.stroke();

        // Dyed wool skein body
        ctx.fillStyle = g.colors[i];
        ctx.beginPath();
        ctx.ellipse(anchorX + sway, anchorY + 12 + len * 0.45, 6.5, len * 0.45, sway * 0.03, 0, Math.PI * 2);
        ctx.fill();

        // Loose trailing thread tail
        ctx.strokeStyle = g.colors[i];
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(anchorX + sway, anchorY + 12 + len * 0.85);
        ctx.quadraticCurveTo(
          anchorX + sway * 1.4,
          anchorY + 12 + len + 10,
          anchorX + sway * 1.8,
          anchorY + 12 + len + 20
        );
        ctx.stroke();
      }
    }
    ctx.restore();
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
    drawResonanceChest();

    // Depth-sort the foreground Cedar Wool Basket against the apprentice
    if (state.player.y >= 378) {
      drawWoolBasket();
      drawPlayer();
    } else {
      drawPlayer();
      drawWoolBasket();
    }

    // Level 3: Periodic moving tangled warp obstacles on the loft floor
    drawLevel3LoftObstacles();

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

  function drawLevel3LoftObstacles() {
    const obs = getLevel3LoftObstacles();
    if (!obs.length) return;
    ctx.save();
    for (const ob of obs) {
      // Vertical track guide line across the aisle
      ctx.strokeStyle = "rgba(224, 90, 82, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ob.x, 336);
      ctx.lineTo(ob.x, 444);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving tangled warp thread tethered top & bottom
      ctx.strokeStyle = ob.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ob.x - 10, 334);
      ctx.quadraticCurveTo(ob.x + Math.sin(state.time * 6) * 8, (334 + ob.y) / 2, ob.x, ob.y);
      ctx.quadraticCurveTo(ob.x - Math.sin(state.time * 6) * 8, (ob.y + 448) / 2, ob.x + 10, 448);
      ctx.stroke();

      // Glowing tangled warp knot orb
      ctx.shadowColor = ob.color;
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#2b1218";
      ctx.beginPath();
      ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ob.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Crossed inner warp knot threads
      ctx.beginPath();
      ctx.moveTo(ob.x - 9, ob.y - 7);
      ctx.lineTo(ob.x + 9, ob.y + 7);
      ctx.moveTo(ob.x + 9, ob.y - 7);
      ctx.lineTo(ob.x - 9, ob.y + 7);
      ctx.stroke();
    }
    ctx.restore();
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

    // Carved wooden monochord practice bridge on right side of desk
    ctx.fillStyle = "#4d2f1c";
    ctx.beginPath();
    ctx.moveTo(262, 286);
    ctx.lineTo(271, 276);
    ctx.lineTo(280, 286);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(269, 275, 4, 3);

    // Bone Tuning Fork (visible until collected)
    if (!state.flags.deskChecked) {
      ctx.strokeStyle = "#f4ebd7";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(282, 294);
      ctx.lineTo(294, 286);
      ctx.moveTo(294, 286);
      ctx.lineTo(304, 277);
      ctx.moveTo(294, 286);
      ctx.lineTo(308, 285);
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

    // Carved wooden finials atop both uprights
    ctx.fillStyle = "#5d3e28";
    ctx.beginPath();
    ctx.moveTo(x - 1, y);
    ctx.lineTo(x + 8, y - 14);
    ctx.lineTo(x + 17, y);
    ctx.moveTo(x + w - 17, y);
    ctx.lineTo(x + w - 8, y - 14);
    ctx.lineTo(x + w + 1, y);
    ctx.fill();

    // Uprights & crossbeams
    ctx.fillStyle = "#4d3320";
    ctx.fillRect(x, y, 16, h);
    ctx.fillRect(x + w - 16, y, 16, h);
    ctx.fillRect(x - 6, y, w + 12, 18); // Top beam
    ctx.fillRect(x - 8, y + h - 22, w + 16, 22); // Base beam

    // Carved wooden pegs & brass winding gear along right upright
    ctx.fillStyle = PALETTE.brass;
    ctx.beginPath();
    ctx.arc(x + w + 2, y + 34, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7a5337";
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(x + 28 + i * 32, y - 4, 6, 5);
    }

    // Carved G1278 emblem on top beam
    ctx.fillStyle = PALETTE.brassBright;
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
      tapGrad.addColorStop(0, "#172747");
      tapGrad.addColorStop(0.5, "#2b4a7a");
      tapGrad.addColorStop(1, "#7c2e28");
      ctx.fillStyle = tapGrad;
      ctx.fillRect(innerX, innerY, innerW, innerH);

      // Decorative woven border & geometric corner motifs
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 2;
      ctx.strokeRect(innerX + 5, innerY + 5, innerW - 10, innerH - 10);

      // Woven golden celestial star & harmonic arcs
      ctx.save();
      ctx.shadowColor = "rgba(243, 207, 122, 0.7)";
      ctx.shadowBlur = 10;
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(innerX + innerW / 2, innerY + innerH * 0.4, 32, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + state.time * 0.12;
        ctx.beginPath();
        ctx.moveTo(innerX + innerW / 2, innerY + innerH * 0.4);
        ctx.lineTo(
          innerX + innerW / 2 + Math.cos(ang) * 42,
          innerY + innerH * 0.4 + Math.sin(ang) * 42
        );
        ctx.stroke();
      }
      ctx.restore();

      // Harmonic wave bands at base
      ctx.strokeStyle = "#e2a732";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let px = 4; px <= innerW - 4; px += 4) {
        const wy = innerY + innerH * 0.78 + Math.sin(px * 0.12 + state.time * 2.2) * 6;
        if (px === 4) ctx.moveTo(innerX + px, wy);
        else ctx.lineTo(innerX + px, wy);
      }
      ctx.stroke();
    } else {
      // Half-woven / glowing warp loom
      ctx.fillStyle = "rgba(18, 12, 9, 0.62)";
      ctx.fillRect(innerX, innerY, innerW, innerH);

      // Base partial textile weave with diamond trim
      ctx.fillStyle = "#5c3128";
      ctx.fillRect(innerX, innerY + innerH - 46, innerW, 46);
      ctx.strokeStyle = "#d4a853";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let px = 0; px < innerW; px += 16) {
        ctx.moveTo(innerX + px, innerY + innerH - 36);
        ctx.lineTo(innerX + px + 8, innerY + innerH - 43);
        ctx.lineTo(innerX + px + 16, innerY + innerH - 36);
      }
      ctx.stroke();

      // Carved wooden monochord bridge spanning the warp frame
      const bridgeY = innerY + 86;
      ctx.fillStyle = "#6e492c";
      ctx.fillRect(innerX - 4, bridgeY, innerW + 8, 9);
      ctx.strokeStyle = "#2b1b10";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(innerX - 4, bridgeY, innerW + 8, 9);

      // 4 glowing harmonic warp strings (or single First Thread in Level 1 — no tangled warps)
      const strColors = ["#e25b50", "#f3b944", "#5c92db", "#ffe08a"];
      const glowPulse = 0.55 + Math.sin(state.time * 3.1) * 0.25;
      if (state.level === 1) {
        const sx = innerX + innerW / 2;
        ctx.save();
        ctx.strokeStyle = "#f3b944";
        ctx.shadowColor = "#f3b944";
        ctx.shadowBlur = 12 * glowPulse;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx, innerY);
        ctx.lineTo(sx, innerY + innerH);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = PALETTE.brassBright;
        ctx.beginPath();
        ctx.moveTo(sx - 5, bridgeY + 9);
        ctx.lineTo(sx, bridgeY - 3);
        ctx.lineTo(sx + 5, bridgeY + 9);
        ctx.closePath();
        ctx.fill();

        // Introductory Level 1 floating beacon above the Great Loom
        if (state.mode === "loft" && !state.paused && (!state.hoveredHotspot || state.hoveredHotspot.id !== "great_loom")) {
          const by = y - 34 + Math.sin(state.time * 3.2) * 3;
          ctx.fillStyle = "rgba(28, 20, 14, 0.92)";
          ctx.fillRect(x + w / 2 - 74, by, 148, 22);
          ctx.strokeStyle = PALETTE.brassBright;
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x + w / 2 - 74, by, 148, 22);
          ctx.fillStyle = PALETTE.brassBright;
          ctx.font = "bold 11.5px 'Segoe UI', system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("Level 1: Click Loom [E]", x + w / 2, by + 15);
        }
      } else if (state.level === 2) {
        // Level 2: 2 active strings + tangled crimson/amber/cyan warp threads
        const tangledCols = ["#e05a52", "#e8a838", "#3cc8d8"];
        for (let t = 0; t < 3; t++) {
          ctx.save();
          ctx.strokeStyle = tangledCols[t];
          ctx.globalAlpha = 0.52 + Math.sin(state.time * 4 + t * 2) * 0.22;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(innerX + 12 + t * 38, innerY);
          ctx.bezierCurveTo(
            innerX + innerW - 18,
            innerY + innerH * 0.35,
            innerX + 18,
            innerY + innerH * 0.65,
            innerX + innerW - 14 - t * 32,
            innerY + innerH - 46
          );
          ctx.stroke();
          ctx.restore();
        }
        for (let i = 0; i < 2; i++) {
          const sx = innerX + 38 + i * 56;
          ctx.save();
          ctx.strokeStyle = i === 0 ? "#e05a52" : "#4aa6e0";
          ctx.shadowColor = i === 0 ? "#e05a52" : "#4aa6e0";
          ctx.shadowBlur = 10 * glowPulse;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(sx, innerY);
          ctx.lineTo(sx, innerY + innerH);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = PALETTE.brassBright;
          ctx.beginPath();
          ctx.moveTo(sx - 5, bridgeY + 9);
          ctx.lineTo(sx, bridgeY - 3);
          ctx.lineTo(sx + 5, bridgeY + 9);
          ctx.closePath();
          ctx.fill();
        }

        if (state.mode === "loft" && !state.paused && (!state.hoveredHotspot || state.hoveredHotspot.id !== "great_loom")) {
          const by = y - 34 + Math.sin(state.time * 3.2) * 3;
          ctx.fillStyle = "rgba(28, 20, 14, 0.92)";
          ctx.fillRect(x + w / 2 - 74, by, 148, 22);
          ctx.strokeStyle = "#3cc8d8";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x + w / 2 - 74, by, 148, 22);
          ctx.fillStyle = "#8ef1fc";
          ctx.font = "bold 11.5px 'Segoe UI', system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("Level 2: Click Loom [E]", x + w / 2, by + 15);
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const sx = innerX + 20 + i * 30;
          const isStrung = state.flags.loomStrung;

          ctx.save();
          ctx.strokeStyle = isStrung ? strColors[i] : "rgba(232, 208, 165, 0.45)";
          ctx.shadowColor = isStrung ? strColors[i] : "rgba(243, 207, 122, 0.45)";
          ctx.shadowBlur = isStrung ? 12 * glowPulse : 5 * glowPulse;
          ctx.lineWidth = isStrung ? 2.8 : 1.6;
          ctx.beginPath();
          ctx.moveTo(sx, innerY);
          if (!isStrung) {
            ctx.quadraticCurveTo(sx + (i % 2 === 0 ? 7 : -7), innerY + innerH / 2, sx, innerY + innerH);
          } else {
            ctx.lineTo(sx, innerY + innerH);
          }
          ctx.stroke();
          ctx.restore();

          // Small wooden bridge saddle under each string
          ctx.fillStyle = PALETTE.brass;
          ctx.beginPath();
          ctx.moveTo(sx - 4, bridgeY + 9);
          ctx.lineTo(sx, bridgeY - 2);
          ctx.lineTo(sx + 4, bridgeY + 9);
          ctx.closePath();
          ctx.fill();
        }
        if (state.mode === "loft" && !state.paused && (!state.hoveredHotspot || state.hoveredHotspot.id !== "great_loom")) {
          const by = y - 34 + Math.sin(state.time * 3.2) * 3;
          const label =
            state.level === 3
              ? "Level 3: Click Loom [E]"
              : state.level === 4
                ? "Level 4: Shifting Loom [E]"
                : "Level 5: Grand Loom [E]";
          const strokeCol = state.level === 3 ? "#b06ee6" : state.level === 4 ? "#e8a838" : "#f3cf7a";
          const textCol = state.level === 3 ? "#e5c8ff" : state.level === 4 ? "#ffd782" : "#ffe599";
          ctx.fillStyle = "rgba(28, 20, 14, 0.94)";
          ctx.fillRect(x + w / 2 - 80, by, 160, 22);
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 1.4;
          ctx.strokeRect(x + w / 2 - 80, by, 160, 22);
          ctx.fillStyle = textCol;
          ctx.font = "bold 11.5px 'Segoe UI', system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(label, x + w / 2, by + 15);
        }
      }
    }

    // Floating glowing string motes rising gently from the Great Loom
    ctx.save();
    for (const sp of state.particles.sparks) {
      const alpha = (state.flags.loomStrung || state.flags.tapestryCompleted ? 0.65 : 0.25) *
        (0.5 + 0.5 * Math.sin(state.time * 4 + sp.phase));
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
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
    const moveAmt = p.moveAmount || 0;
    const idleBreath = Math.sin(state.time * 2.8) * 1.1 * (1 - moveAmt);
    const bob = Math.abs(Math.sin(p.walkCycle)) * 3.6 * moveAmt + idleBreath;
    const stride = Math.sin(p.walkCycle) * 5.5 * moveAmt;
    const armSwing = Math.sin(p.walkCycle) * 5.0 * moveAmt;
    const dir = p.dir || "down";
    const scarfLag = -p.vx * 0.03 + Math.sin(state.time * 4.5) * (1.5 + moveAmt * 2.5);

    ctx.save();
    if (state.playerHitCooldown > 0 && Math.floor(state.time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }
    ctx.translate(p.x, p.y);
    const lean = Math.max(-0.045, Math.min(0.045, (p.vx || 0) * 0.00024));
    ctx.rotate(lean);

    // Soft ground shadow
    ctx.fillStyle = "rgba(10, 6, 4, 0.38)";
    ctx.beginPath();
    ctx.ellipse(0, 2, 15 - moveAmt * 1.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stepping leather boots
    ctx.fillStyle = "#24160e";
    if (dir === "left" || dir === "right") {
      ctx.fillRect(-5 + stride, -8, 7, 8);
      ctx.fillRect(-2 - stride, -8, 7, 8);
    } else {
      ctx.fillRect(-8, -8 + Math.max(0, -stride * 0.4), 6, 8);
      ctx.fillRect(2, -8 + Math.max(0, stride * 0.4), 6, 8);
    }

    // Trailing woven apprentice scarf (drawn behind body when facing down/side)
    if (dir !== "up") {
      ctx.strokeStyle = "#b94137";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-p.facing * 4, -42 - bob);
      ctx.quadraticCurveTo(-p.facing * 11 + scarfLag, -32 - bob, -p.facing * 13 + scarfLag * 1.3, -21 - bob);
      ctx.stroke();
    }

    // Back arm (side profile)
    if (dir === "left" || dir === "right") {
      ctx.fillStyle = "#26405b";
      ctx.fillRect(p.facing * 2 - armSwing * 0.5, -39 - bob, 5, 13);
    }

    // Indigo weaver's tunic & flared skirt hem
    ctx.fillStyle = "#2f5173";
    ctx.beginPath();
    ctx.moveTo(-12, -8 - bob);
    ctx.lineTo(12, -8 - bob);
    ctx.lineTo(9, -43 - bob);
    ctx.lineTo(-9, -43 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#1b2e42";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Cream woven apprentice apron (front/side) & saffron sash
    if (dir === "down") {
      ctx.fillStyle = "#e6d8bc";
      ctx.fillRect(-6, -24 - bob, 12, 15);
      ctx.fillStyle = "#c9b58e";
      ctx.fillRect(-5, -18 - bob, 10, 2); // Apron pocket trim
    } else if (dir === "left" || dir === "right") {
      ctx.fillStyle = "#e6d8bc";
      ctx.fillRect(p.facing > 0 ? 1 : -7, -24 - bob, 6, 15);
    }

    // Saffron belt sash
    ctx.fillStyle = PALETTE.saffron;
    ctx.fillRect(-9.5, -27 - bob, 19, 4.5);

    // Tiny hanging brass bobbin charm at hip
    ctx.fillStyle = PALETTE.brassBright;
    ctx.beginPath();
    ctx.arc(dir === "up" ? 7 : -p.facing * 8, -21 - bob, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Scarf collar wrap
    ctx.fillStyle = "#c6483d";
    ctx.fillRect(-8, -45 - bob, 16, 4.5);

    // Head
    ctx.fillStyle = "#ecd1b4";
    ctx.beginPath();
    ctx.arc(0, -54 - bob, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Auburn hair & apprentice hood/cap
    ctx.fillStyle = "#543222";
    if (dir === "up") {
      // Full back of hood & braided hair tail
      ctx.beginPath();
      ctx.arc(0, -55 - bob, 10.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3f2418";
      ctx.fillRect(-2.5, -47 - bob, 5, 11);
      // Scarf ribbon hanging down back
      ctx.strokeStyle = "#c6483d";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(2, -43 - bob);
      ctx.quadraticCurveTo(4 + scarfLag * 0.6, -33 - bob, 3 + scarfLag, -23 - bob);
      ctx.stroke();
    } else if (dir === "down") {
      // Hair framing forehead + hood rim
      ctx.beginPath();
      ctx.arc(0, -56 - bob, 10, Math.PI * 0.92, Math.PI * 2.08);
      ctx.fill();
      // Expressive blinking eyes & warm rosy cheeks
      ctx.fillStyle = "rgba(214, 112, 95, 0.35)";
      ctx.beginPath();
      ctx.arc(-5, -52 - bob, 2.1, 0, Math.PI * 2);
      ctx.arc(5, -52 - bob, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1b120c";
      if (p.isBlinking) {
        ctx.fillRect(-5, -54 - bob, 3, 1.2);
        ctx.fillRect(2, -54 - bob, 3, 1.2);
      } else {
        ctx.beginPath();
        ctx.arc(-3.5, -54 - bob, 1.5, 0, Math.PI * 2);
        ctx.arc(3.5, -54 - bob, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Side profile hood/hair & single blinking eye
      ctx.beginPath();
      ctx.arc(-p.facing * 2, -56 - bob, 10, Math.PI * 0.85, Math.PI * 2.15);
      ctx.fill();
      ctx.fillStyle = "#1b120c";
      if (p.isBlinking) {
        ctx.fillRect(p.facing * 3, -54 - bob, 3, 1.2);
      } else {
        ctx.beginPath();
        ctx.arc(p.facing * 4.5, -54 - bob, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Foreground arm & miniature wooden weaving shuttle
    if (dir === "left" || dir === "right") {
      const handX = p.facing * 7 + armSwing * 0.6;
      const handY = -27 - bob;
      ctx.fillStyle = "#3a6085";
      ctx.fillRect(p.facing * 2 + armSwing * 0.4, -39 - bob, 5, 13);
      ctx.fillStyle = "#ecd1b4";
      ctx.beginPath();
      ctx.arc(handX, handY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Miniature wooden shuttle in hand
      ctx.fillStyle = "#c89652";
      ctx.beginPath();
      ctx.ellipse(handX + p.facing * 4, handY, 5.5, 2.2, 0.2 * p.facing, 0, Math.PI * 2);
      ctx.fill();
    } else if (dir === "down") {
      ctx.fillStyle = "#3a6085";
      ctx.fillRect(-12, -39 - bob + armSwing * 0.3, 4.5, 13);
      ctx.fillRect(7.5, -39 - bob - armSwing * 0.3, 4.5, 13);
      ctx.fillStyle = "#ecd1b4";
      ctx.beginPath();
      ctx.arc(-9.8, -25 - bob + armSwing * 0.3, 2.4, 0, Math.PI * 2);
      ctx.arc(9.8, -25 - bob - armSwing * 0.3, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawSunbeamsAndDust() {
    const theme = getLevelTheme();
    ctx.save();
    const beamGrad = ctx.createLinearGradient(220, 60, 480, 430);
    beamGrad.addColorStop(0, theme.beamColor);
    beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(192, 120);
    ctx.lineTo(310, 120);
    ctx.lineTo(525, 445);
    ctx.lineTo(285, 445);
    ctx.closePath();
    ctx.fill();

    for (const d of state.particles.dust) {
      ctx.fillStyle = `rgba(${theme.dustRgb}, ${d.alpha})`;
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
    ctx.fillText(
      state.level === 1
        ? "LEVEL 1 GOAL"
        : state.level === 2
          ? "LEVEL 2 GOAL"
          : state.level === 4
            ? "SHIFTING LOOM"
            : state.level === 5
              ? "GRAND TRIAL"
              : "LOOM PROGRESS",
      px + 64,
      py + 18
    );

    ctx.fillStyle =
      state.flags.tapestryCompleted ||
      ((state.level === 1 || state.level === 2 || state.level === 4 || state.level === 5) && isLoomSolved())
        ? "#84d198"
        : PALETTE.parchment;
    ctx.font = "13px Georgia, serif";
    const statusText =
      state.level === 1
        ? isLoomSolved() || state.flags.level1Done
          ? "1:2 Solved!"
          : "Tune 1:2 String"
        : state.level === 2
          ? isLoomSolved() || state.flags.level2Done
            ? "1:3 & 2:3 Done!"
            : "Tune 1:3 & 2:3"
          : state.level === 4
            ? state.flags.level4Done
              ? "Shifting Done!"
              : `${getLevel4ShiftState().set.name} · ${Math.ceil(getLevel4ShiftState().timeLeft)}s`
            : state.level === 5
              ? state.flags.tapestryCompleted
                ? "Grand Master!"
                : `Obj ${state.level5Objective + 1}/3 · ${getActiveLoomStrings().filter((_, idx) => evaluateBridgeDivision(idx).isMatch).length}/4`
              : state.flags.level3Done || state.flags.tapestryCompleted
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
    ctx.fillStyle = "rgba(10, 7, 5, 0.8)";
    ctx.fillRect(0, 0, CANVAS_W, 468);

    const { board, stringLeft, stringRight, stringLen, stringYs } = getLoomGeometry();
    const solved = isLoomSolved();

    // Wooden soundbox frame & brass corner mounts
    ctx.fillStyle = "#2b1d14";
    ctx.fillRect(board.x, board.y, board.w, board.h);
    ctx.fillStyle = "#20140d";
    ctx.fillRect(stringLeft - 16, 102, stringLen + 36, 264);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(board.x, board.y, board.w, board.h);

    // Header
    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 18px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(
      state.level === 1
        ? "LEVEL 1: FIRST THREADS — 1:2 MONOCHORD"
        : state.level === 2
          ? "LEVEL 2: COLORFUL BARRIERS — 1:3 & 2:3"
          : state.level === 3
            ? "LEVEL 3: TANGLED WARP — 4 STRINGS & TIMED SNARES"
            : state.level === 4
              ? "LEVEL 4: THE SHIFTING LOOM — MULTI-NODE HARMONY"
              : "LEVEL 5: MASTER OF THE MONOCHORD — GRAND TRIAL",
      board.x + 24,
      board.y + 34
    );

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "12px Georgia, serif";
    ctx.fillText(
      state.level === 1
        ? "One string, two fixed nodes, one movable bridge. Slide the bridge to 1:2 (halfway) to complete Level 1."
        : state.level === 2
          ? "Barriers cycle Cyan (Safe) -> Amber (Warning) -> Red (Dangerous). Move bridges through Safe/Warning phases!"
          : state.level === 3
            ? "Tune all 4 bridges (3:4, 2:3, 1:2, 1:3) around the moving tangled warp snares, then press Enter to weave!"
            : state.level === 4
              ? "Fast Cyan (Safe) -> Amber (Warn) -> Red (Danger) cycles, moving knots & shifting targets! Tune cleanly [Enter]."
              : "Complete all 3 ratio objectives past Cyan/Amber/Red barriers & tangled warp snares!",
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

    // Fixed Node Labels on top ruler
    ctx.fillStyle = "#b8a27b";
    ctx.font = "bold 10px Georgia, serif";
    ctx.fillText("FIXED NUT (0)", stringLeft, 100);
    ctx.fillText("FIXED ANCHOR (1)", stringRight - 14, 100);

    // Fretboard notch ruler guides
    const activeNotches = getActiveNotches();
    ctx.font = "bold 11px Georgia, serif";
    activeNotches.forEach((n, nIdx) => {
      const nx = stringLeft + n.ratio * stringLen;
      const isHoverCol = state.loom.hoverNotch === nIdx;
      ctx.strokeStyle = isHoverCol ? "rgba(243, 207, 122, 0.55)" : "rgba(212, 168, 83, 0.24)";
      ctx.lineWidth = isHoverCol ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(nx, 122);
      ctx.lineTo(nx, 356);
      ctx.stroke();

      ctx.fillStyle = isHoverCol ? PALETTE.brassBright : state.level === 1 && n.label === "1:2" ? "#94f2b1" : PALETTE.brass;
      ctx.fillText(state.level === 1 && n.label === "1:2" ? "1:2 (GOAL)" : n.label, nx, 116);
    });

    // Levels 2, 4 & 5: Activated Tangled Warp Threads + Cycling Red/Amber/Cyan Barriers
    const activeStrings = getActiveLoomStrings();
    let activeBarrier = null;
    if (state.level === 2 || state.level === 4 || state.level === 5) {
      activeBarrier = getBarrierState();
      const ph = activeBarrier.phase;

      // Tangled warp threads crossing behind the monochord strings
      ctx.save();
      const tangledCols = ["#3cc8d8", "#e8a838", "#e05a52"];
      for (let t = 0; t < 3; t++) {
        ctx.strokeStyle = ph.color;
        ctx.globalAlpha = ph.dangerous ? 0.55 : ph.warning ? 0.36 : 0.22;
        ctx.lineWidth = ph.dangerous ? 2.3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(stringLeft + 18 + t * 135, 134);
        ctx.bezierCurveTo(
          stringLeft + 260,
          170 + t * 36,
          stringLeft + 170,
          290 - t * 28,
          stringRight - 24 - t * 95,
          336
        );
        ctx.stroke();
      }
      ctx.restore();

      // Animated Color-Coded Barrier Zone(s): Cyan (Safe) -> Amber (Warning) -> Red (Dangerous)
      const zoneY = state.level >= 4 ? 124 : 126;
      const zoneH = state.level >= 4 ? 222 : 204;
      const pulse = 0.5 + 0.5 * Math.sin(state.time * (ph.dangerous ? 10 : 14));

      activeBarrier.zones.forEach((zone, zIdx) => {
        const bx1 = stringLeft + Math.max(activeNotches[0].ratio - 0.03, zone.minRatio) * stringLen - 6;
        const bx2 = stringLeft + Math.min(1.03, zone.maxRatio) * stringLen + 6;
        const bw = Math.max(24, bx2 - bx1);

        ctx.save();
        ctx.fillStyle = ph.fill;
        ctx.fillRect(bx1, zoneY, bw, zoneH);

        // Animated phase pattern clipped cleanly inside barrier rectangle
        ctx.save();
        ctx.beginPath();
        ctx.rect(bx1, zoneY, bw, zoneH);
        ctx.clip();
        if (ph.dangerous) {
          // Red = Dangerous: fast scrolling hazard stripes & intense edge glow
          ctx.strokeStyle = "rgba(255, 118, 108, 0.34)";
          ctx.lineWidth = 4;
          const offset = (state.time * 48) % 24;
          for (let sx = bx1 - zoneH; sx < bx2 + zoneH; sx += 24) {
            ctx.beginPath();
            ctx.moveTo(sx + offset, zoneY);
            ctx.lineTo(sx + offset + zoneH * 0.45, zoneY + zoneH);
            ctx.stroke();
          }
        } else if (ph.warning) {
          // Amber = Warning: scrolling chevron caution stripes
          ctx.strokeStyle = `rgba(246, 194, 84, ${0.22 + pulse * 0.2})`;
          ctx.lineWidth = 2.5;
          const offset = (state.time * 32) % 18;
          for (let sx = bx1 - zoneH; sx < bx2 + zoneH; sx += 18) {
            ctx.beginPath();
            ctx.moveTo(sx + offset, zoneY);
            ctx.lineTo(sx + offset + zoneH * 0.35, zoneY + zoneH);
            ctx.stroke();
          }
        } else {
          // Cyan = Safe: calm flowing harmonic waves indicating free bridge passage
          ctx.strokeStyle = "rgba(110, 240, 255, 0.28)";
          ctx.lineWidth = 1.6;
          for (let wy = zoneY + 18; wy < zoneY + zoneH - 12; wy += 28) {
            ctx.beginPath();
            for (let rx = 0; rx <= bw; rx += 8) {
              const yOff = Math.sin(rx * 0.08 + state.time * 4.5 + wy * 0.04) * 3.5;
              if (rx === 0) ctx.moveTo(bx1 + rx, wy + yOff);
              else ctx.lineTo(bx1 + rx, wy + yOff);
            }
            ctx.stroke();
          }
        }
        ctx.restore();

        // Outer barrier frame indicator
        ctx.strokeStyle = ph.color;
        ctx.lineWidth = ph.dangerous ? 2.5 : ph.warning ? 2.0 : 1.5;
        if (!ph.dangerous) {
          ctx.setLineDash(ph.warning ? [7, 4] : [4, 5]);
          ctx.globalAlpha = ph.warning ? 0.65 + pulse * 0.35 : 0.72;
        }
        ctx.strokeRect(bx1, zoneY, bw, zoneH);
        ctx.setLineDash([]);

        // Visual indicator pill at top of barrier zone
        if (zIdx === 0 || bw >= 86) {
          ctx.globalAlpha = 1;
          const tagW = Math.min(126, Math.max(82, bw - 4));
          ctx.fillStyle = ph.dangerous ? ph.color : ph.badgeBg;
          ctx.fillRect(bx1 + bw / 2 - tagW / 2, zoneY + 2, tagW, 18);
          ctx.strokeStyle = ph.color;
          ctx.lineWidth = 1.1;
          ctx.strokeRect(bx1 + bw / 2 - tagW / 2, zoneY + 2, tagW, 18);
          ctx.fillStyle = ph.dangerous ? "#180a08" : ph.badgeText;
          ctx.font = "bold 9.5px 'Segoe UI', system-ui, sans-serif";
          ctx.textAlign = "center";
          const icon = ph.dangerous ? "✖" : ph.warning ? "⚠" : "✓";
          ctx.fillText(
            `${icon} ${ph.id.toUpperCase()} · ${ph.status} ${activeBarrier.timeLeft.toFixed(1)}s`,
            bx1 + bw / 2,
            zoneY + 14.5
          );
        }
        ctx.restore();
      });
    }

    if (state.level >= 3) {
      const tunedCount = activeStrings.filter((_, idx) => evaluateBridgeDivision(idx).isMatch).length;
      if (tunedCount > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(110, 231, 148, ${0.14 + tunedCount * 0.06})`;
        ctx.lineWidth = 1.5;
        for (let w = 0; w < tunedCount * 2; w++) {
          const wx = stringLeft + 34 + w * 46;
          ctx.beginPath();
          ctx.moveTo(wx, 146);
          ctx.lineTo(wx, 330);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Render active periodic tangled warp obstacles on the 4-string monochord
      const l3Obs = getLevel3LoomObstacles();
      for (const ob of l3Obs) {
        const ox1 = stringLeft + ob.minRatio * stringLen;
        const ox2 = stringLeft + ob.maxRatio * stringLen;
        const ow = ox2 - ox1;
        const topY = stringYs[ob.strings[0]] - 20;
        const botY = stringYs[ob.strings[ob.strings.length - 1]] + 20;
        const oh = botY - topY;

        ctx.save();
        if (ob.type === "sweep") {
          // Moving sweeping tangled knot ribbon
          ctx.fillStyle = "rgba(230, 96, 120, 0.22)";
          ctx.fillRect(ox1, topY, ow, oh);
          ctx.strokeStyle = ob.color;
          ctx.lineWidth = 2;
          ctx.strokeRect(ox1, topY, ow, oh);

          const kx = stringLeft + ob.centerRatio * stringLen;
          const ky = (topY + botY) / 2;
          ctx.beginPath();
          ctx.moveTo(kx - 14, topY);
          ctx.quadraticCurveTo(kx + 12, ky, kx - 12, botY);
          ctx.moveTo(kx + 14, topY);
          ctx.quadraticCurveTo(kx - 12, ky, kx + 12, botY);
          ctx.stroke();

          ctx.fillStyle = "#2b1019";
          ctx.beginPath();
          ctx.arc(kx, ky, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#ffb8c6";
          ctx.font = "bold 9.5px 'Segoe UI', system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(ob.label, kx, topY - 4);
        } else {
          // Periodic pulsing tangled snare over 2:3 - 3:4 on Strings I & II
          ctx.fillStyle = ob.armed
            ? "rgba(168, 100, 232, 0.25)"
            : ob.warn
            ? "rgba(168, 100, 232, 0.11)"
            : "rgba(168, 100, 232, 0.04)";
          ctx.fillRect(ox1, topY, ow, oh);
          ctx.strokeStyle = ob.color;
          ctx.lineWidth = ob.armed ? 2.2 : 1.2;
          if (!ob.armed) ctx.setLineDash([5, 4]);
          ctx.strokeRect(ox1, topY, ow, oh);
          ctx.setLineDash([]);

          if (ob.armed || ob.warn) {
            ctx.fillStyle = ob.armed ? "#e5c8ff" : "#caa6f0";
            ctx.font = "bold 9.5px 'Segoe UI', system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(`${ob.label} (${ob.timeLeft.toFixed(1)}s)`, ox1 + ow / 2, topY - 4);
          }
        }
        ctx.restore();
      }
    }

    // Draw the active monochord string(s) between two fixed nodes
    for (let i = 0; i < activeStrings.length; i++) {
      const s = activeStrings[i];
      const sy = stringYs[i];
      const notchIdx = state.loom.notches[i];
      const evalDiv = evaluateBridgeDivision(i);
      const notchInfo = evalDiv.currentNotch;
      const smoothRatio = evalDiv.bridgeRatio;
      const bridgeX = stringLeft + smoothRatio * stringLen;
      const inTune = evalDiv.isMatch;
      const isSelected = state.loom.activeString === i;
      const isDragging = state.loom.draggingString === i;
      const isHovered = state.loom.hoverString === i;

      // Active / hovered track highlight
      if (isSelected || isHovered || isDragging) {
        ctx.fillStyle = inTune
          ? "rgba(110, 231, 148, 0.07)"
          : isDragging
          ? "rgba(224, 90, 82, 0.09)"
          : "rgba(212, 168, 83, 0.05)";
        ctx.fillRect(stringLeft - 14, sy - 22, stringLen + 32, 44);
      }

      // Left pluck & ratio status button (green when matched, red when incorrect)
      ctx.fillStyle = inTune ? "#193322" : isSelected ? "#3b1c1b" : "#2b1615";
      ctx.fillRect(board.x + 22, sy - 17, 126, 34);
      ctx.strokeStyle = inTune ? "#6ee794" : isSelected ? "#ff7b72" : "#d9534f";
      ctx.lineWidth = isSelected ? 2.2 : 1.5;
      ctx.strokeRect(board.x + 22, sy - 17, 126, 34);

      ctx.fillStyle = s.color;
      ctx.font = "bold 11.5px Georgia, serif";
      ctx.textAlign = "left";
      ctx.fillText(s.name, board.x + 29, sy - 2);
      ctx.fillStyle = inTune ? "#94f2b1" : "#ffa19b";
      ctx.font = "bold 10.5px Georgia, serif";
      ctx.fillText(
        inTune ? `MATCH · ${s.targetLabel}` : `${notchInfo.label} -> Target ${s.targetLabel}`,
        board.x + 29,
        sy + 12
      );

      // Notch socket inlays along each string
      activeNotches.forEach((n, nIdx) => {
        const nx = stringLeft + n.ratio * stringLen;
        const isCurrentNotch = nIdx === notchIdx;
        const isHoverTarget = isHovered && state.loom.hoverNotch === nIdx;
        ctx.fillStyle = isCurrentNotch
          ? inTune
            ? "#6ee794"
            : "#e05a52"
          : isHoverTarget
          ? "#f3cf7a"
          : "#563d28";
        ctx.beginPath();
        ctx.arc(nx, sy, isCurrentNotch || isHoverTarget ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fill();
      });

      // Inactive / damped string segment (between movable bridge and right fixed anchor)
      if (bridgeX < stringRight - 2) {
        ctx.strokeStyle = "rgba(185, 168, 140, 0.28)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(bridgeX, sy);
        ctx.lineTo(stringRight, sy);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Active vibrating glowing segment (between left fixed nut and movable bridge)
      const vib = state.loom.vibrations[i];
      const visualSpeed = 38 / Math.max(0.25, smoothRatio);
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.shadowColor = inTune ? "#6ee794" : s.color;
      ctx.shadowBlur = inTune ? 14 : vib > 0.05 ? 12 : 5;
      ctx.lineWidth = inTune ? 3.5 : 3;
      ctx.beginPath();
      for (let px = stringLeft; px <= bridgeX; px += 3) {
        const u = (px - stringLeft) / Math.max(1, bridgeX - stringLeft);
        const amp = Math.sin(u * Math.PI) * vib * 11 * Math.sin(state.time * visualSpeed + i);
        if (px === stringLeft) ctx.moveTo(px, sy + amp);
        else ctx.lineTo(px, sy + amp);
      }
      ctx.stroke();
      ctx.restore();

      // Multiple Monochord Nodes (End anchors + intermediate harmonic nodes in Levels 2-4)
      const endNodes = [stringLeft, stringRight];
      for (const nodeX of endNodes) {
        ctx.fillStyle = "#3a2517";
        ctx.beginPath();
        ctx.arc(nodeX, sy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = PALETTE.brass;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = PALETTE.brassBright;
        ctx.beginPath();
        ctx.arc(nodeX, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (state.level >= 2) {
        for (let nIdx = 0; nIdx < activeNotches.length - 1; nIdx++) {
          const nodeX = stringLeft + activeNotches[nIdx].ratio * stringLen;
          ctx.fillStyle = "#2b1c12";
          ctx.beginPath();
          ctx.arc(nodeX, sy, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#c89b48";
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
      }

      // Movable Carved Wooden Bridge with Green (Correct) / Red (Incorrect) & Collision Flash Feedback
      const isBlockedFlash = state.loom.blockedFlash && state.loom.blockedFlash[i] > 0;
      const isHitFlash = state.loom.hitFlash && state.loom.hitFlash[i] > 0;
      if (isBlockedFlash || isHitFlash) {
        ctx.save();
        ctx.strokeStyle = isHitFlash ? "#ff524c" : "#f3cf7a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bridgeX, sy + 2, 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = inTune ? "rgba(110, 231, 148, 0.72)" : "rgba(224, 90, 82, 0.68)";
      ctx.lineWidth = isDragging || isHovered ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.arc(bridgeX, sy + 2, 16, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#6e4629";
      ctx.beginPath();
      ctx.moveTo(bridgeX, sy - 11);
      ctx.lineTo(bridgeX + 11, sy + 12);
      ctx.lineTo(bridgeX - 11, sy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#1b120b";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Colored crest saddle (green for match, red for mismatch)
      ctx.fillStyle = inTune ? "#6ee794" : "#e05a52";
      ctx.fillRect(bridgeX - 5, sy - 11, 10, 4.5);

      // Clear String Division Ratio Badge above the bridge
      const freqHz = Math.round(evalDiv.exactFreq);
      const badgeText = inTune
        ? `${notchInfo.label} · MATCH (${freqHz}Hz)`
        : `${notchInfo.label} != ${s.targetLabel} (${freqHz}Hz)`;
      ctx.font = "bold 10.5px Georgia, serif";
      const bw = ctx.measureText(badgeText).width + 12;
      const bx = Math.max(stringLeft + 6, Math.min(board.x + board.w - bw - 12, bridgeX - bw / 2));
      const by = sy - 30;
      ctx.fillStyle = inTune ? "#193b24" : "#451b1a";
      ctx.fillRect(bx, by, bw, 16);
      ctx.strokeStyle = inTune ? "#6ee794" : "#e05a52";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx, by, bw, 16);
      ctx.fillStyle = inTune ? "#b8f9cb" : "#ffb6b1";
      ctx.textAlign = "center";
      ctx.fillText(badgeText, bx + bw / 2, by + 11.5);
    }

    if (state.level === 1) {
      // Simple Level 1 Tutorial & Status Card inside the board
      ctx.fillStyle = "rgba(31, 21, 14, 0.92)";
      ctx.fillRect(board.x + 150, 286, 495, 62);
      ctx.strokeStyle = solved ? "#6ee794" : PALETTE.brass;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(board.x + 150, 286, 495, 62);

      ctx.fillStyle = PALETTE.brassBright;
      ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("HOW TO PLAY — LEVEL 1: FIRST THREADS", board.x + 166, 306);

      ctx.fillStyle = PALETTE.parchment;
      ctx.font = "12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("1. Drag the wooden bridge, click any notch, or press Left / Right Arrow keys.", board.x + 166, 324);
      ctx.fillText("2. Divide the string at 1:2 (halfway between the fixed nodes) to turn it GREEN.", board.x + 166, 340);

      // Level 1 status banner at bottom of board
      const statusBox = { x: board.x + board.w / 2 - 165, y: board.y + board.h - 54, w: 330, h: 38 };
      ctx.fillStyle = solved ? "#1f472c" : "#241911";
      ctx.fillRect(statusBox.x, statusBox.y, statusBox.w, statusBox.h);
      ctx.strokeStyle = solved ? "#6ee794" : "#6c4e33";
      ctx.lineWidth = 2;
      ctx.strokeRect(statusBox.x, statusBox.y, statusBox.w, statusBox.h);
      ctx.fillStyle = solved ? "#b8f9cb" : "#e3d4b7";
      ctx.font = "bold 13.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        solved ? "1:2 Ratio Achieved! Completing Level 1..." : "Target: Move Bridge to 1:2 (Halfway)",
        statusBox.x + statusBox.w / 2,
        statusBox.y + 24
      );
      return;
    }

    if (state.level === 2) {
      // Level 2 Phase Cycle Bar & Fast-Repositioning Hint
      const b = activeBarrier || getBarrierState();
      const pillW = 104;
      const startX = board.x + 24;
      const pillY = board.y + board.h - 86;

      BARRIER_PHASES.forEach((ph, idx) => {
        const px = startX + idx * (pillW + 8);
        const isCurrent = b.phaseIdx === idx;
        ctx.fillStyle = isCurrent ? ph.fill : "#1d140e";
        ctx.fillRect(px, pillY, pillW, 24);
        ctx.strokeStyle = isCurrent ? ph.color : "#4d3726";
        ctx.lineWidth = isCurrent ? 2.2 : 1;
        ctx.strokeRect(px, pillY, pillW, 24);
        ctx.fillStyle = isCurrent ? "#fff7e6" : "#8f7f67";
        ctx.font = "bold 10.5px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${ph.id.toUpperCase()} · ${ph.status}`, px + pillW / 2, pillY + 16);
      });

      // Phase countdown bar & hint
      const barX = startX + 3 * (pillW + 8) + 8;
      const barW = board.w - (barX - board.x) - 24;
      ctx.fillStyle = "#18100b";
      ctx.fillRect(barX, pillY, barW, 24);
      ctx.strokeStyle = b.phase.color;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(barX, pillY, barW, 24);

      ctx.fillStyle = b.phase.fill;
      ctx.fillRect(barX + 2, pillY + 2, Math.max(0, (barW - 4) * (1 - b.progress)), 20);
      ctx.fillStyle = PALETTE.parchment;
      ctx.font = "bold 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${b.phase.hint} (${b.timeLeft.toFixed(1)}s)`, barX + barW / 2, pillY + 16);

      // Level 2 Status Box
      const statusBox = { x: board.x + board.w / 2 - 185, y: board.y + board.h - 50, w: 370, h: 36 };
      ctx.fillStyle = solved ? "#1f472c" : "#241911";
      ctx.fillRect(statusBox.x, statusBox.y, statusBox.w, statusBox.h);
      ctx.strokeStyle = solved ? "#6ee794" : b.phase.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(statusBox.x, statusBox.y, statusBox.w, statusBox.h);
      ctx.fillStyle = solved ? "#b8f9cb" : "#f3e5c8";
      ctx.font = "bold 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(
        solved
          ? "1:3 & 2:3 Locked! Completing Level 2..."
          : "Goal: Lock String I at 1:3 & String II at 2:3",
        statusBox.x + statusBox.w / 2,
        statusBox.y + 23
      );
      return;
    }

    // Level 4: Fast Barrier + Shifting Target Ratios Telemetry Strip
    if (state.level === 4) {
      const b = activeBarrier || getBarrierState();
      const shift = getLevel4ShiftState();
      const stripY = board.y + board.h - 80;
      const halfW = (board.w - 58) / 2;

      // Left bar: Faster Barrier Cycle
      ctx.fillStyle = "#18100b";
      ctx.fillRect(board.x + 24, stripY, halfW, 20);
      ctx.strokeStyle = b.phase.color;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(board.x + 24, stripY, halfW, 20);
      ctx.fillStyle = b.phase.fill;
      ctx.fillRect(board.x + 26, stripY + 2, Math.max(0, (halfW - 4) * (1 - b.progress)), 16);
      ctx.fillStyle = "#fff6e5";
      ctx.font = "bold 10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        `${b.phase.id.toUpperCase()} · ${b.phase.status} (${b.timeLeft.toFixed(1)}s)`,
        board.x + 24 + halfW / 2,
        stripY + 13.5
      );

      // Right bar: Shifting Target Ratios Countdown
      const rx = board.x + 24 + halfW + 10;
      ctx.fillStyle = "#18100b";
      ctx.fillRect(rx, stripY, halfW, 20);
      ctx.strokeStyle = shift.warning ? "#f3cf7a" : "#6ee794";
      ctx.lineWidth = shift.warning ? 1.8 : 1.2;
      ctx.strokeRect(rx, stripY, halfW, 20);
      ctx.fillStyle = shift.warning ? "rgba(243, 207, 122, 0.25)" : "rgba(110, 231, 148, 0.2)";
      ctx.fillRect(rx + 2, stripY + 2, Math.max(0, (halfW - 4) * (1 - shift.progress)), 16);
      ctx.fillStyle = shift.warning ? "#ffe799" : "#d9ffe5";
      ctx.fillText(
        `${shift.set.name} -> ${shift.nextSet.name} in ${shift.timeLeft.toFixed(1)}s`,
        rx + halfW / 2,
        stripY + 13.5
      );
    }

    // Level 5: Fast Barrier + 3 Objective Completion Seals Strip
    if (state.level === 5) {
      const b = activeBarrier || getBarrierState();
      const stripY = board.y + board.h - 80;
      const barrierW = 248;

      ctx.fillStyle = "#18100b";
      ctx.fillRect(board.x + 24, stripY, barrierW, 20);
      ctx.strokeStyle = b.phase.color;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(board.x + 24, stripY, barrierW, 20);
      ctx.fillStyle = b.phase.fill;
      ctx.fillRect(board.x + 26, stripY + 2, Math.max(0, (barrierW - 4) * (1 - b.progress)), 16);
      ctx.fillStyle = "#fff6e5";
      ctx.font = "bold 10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        `${b.phase.id.toUpperCase()} · ${b.phase.status} (${b.timeLeft.toFixed(1)}s)`,
        board.x + 24 + barrierW / 2,
        stripY + 13.5
      );

      const pillStartX = board.x + 24 + barrierW + 10;
      const pillW = (board.w - 48 - barrierW - 22) / 3;
      LEVEL5_OBJECTIVES.forEach((obj, idx) => {
        const ox = pillStartX + idx * (pillW + 6);
        const isDone = state.level5CompletedObjs[idx];
        const isCurr = idx === state.level5Objective && !isDone;
        ctx.fillStyle = isDone ? "#1c4229" : isCurr ? "#3a2815" : "#18100b";
        ctx.fillRect(ox, stripY, pillW, 20);
        ctx.strokeStyle = isDone ? "#6ee794" : isCurr ? "#f3cf7a" : "#4d3726";
        ctx.lineWidth = isCurr || isDone ? 1.5 : 1;
        ctx.strokeRect(ox, stripY, pillW, 20);
        ctx.fillStyle = isDone ? "#b8f9cb" : isCurr ? "#ffe599" : "#8b7c65";
        ctx.fillText(`${isDone ? "✓ " : ""}${obj.shortName}`, ox + pillW / 2, stripY + 13.5);
      });
    }

    // Shuttle resting ready or gliding across the weft during weaving (Levels 3-5)
    const shuttleX = state.loom.weaving
      ? stringLeft + Math.abs(Math.sin(state.loom.weaveProgress * Math.PI * 5)) * stringLen
      : board.x + 88;
    const shuttleY = state.loom.weaving ? 152 + state.loom.weaveProgress * 168 : board.y + board.h - 35;

    ctx.save();
    ctx.fillStyle = solved || state.loom.weaving ? "#4c80c4" : "#6e4e34";
    ctx.beginPath();
    ctx.ellipse(shuttleX, shuttleY, 24, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = solved ? PALETTE.brassBright : "#9e7c4c";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = "#e8d8b5";
    ctx.fillRect(shuttleX - 9, shuttleY - 2.5, 18, 5);
    ctx.restore();

    // Action / Weave Tapestry Button (Levels 3-5)
    const weaveBtn = { x: board.x + board.w / 2 - 115, y: board.y + board.h - 54, w: 230, h: 38 };
    ctx.fillStyle = solved ? "#2d5a3b" : "#241911";
    ctx.fillRect(weaveBtn.x, weaveBtn.y, weaveBtn.w, weaveBtn.h);
    ctx.strokeStyle = solved ? "#94e3a7" : "#5c422c";
    ctx.lineWidth = 2;
    ctx.strokeRect(weaveBtn.x, weaveBtn.y, weaveBtn.w, weaveBtn.h);
    ctx.fillStyle = solved ? "#f3ffef" : "#8b7c65";
    ctx.font = "bold 14px Georgia, serif";
    ctx.textAlign = "center";
    const actionLabel = state.loom.weaving
      ? state.level === 5
        ? "Weaving Masterpiece Crown..."
        : "Weaving G1278 Tapestry..."
      : state.level === 5
        ? solved
          ? state.level5Objective < LEVEL5_OBJECTIVES.length - 1
            ? `Lock Objective ${state.level5Objective + 1}/3 [Enter]`
            : "Crown Masterpiece [Enter]"
          : `Objective ${state.level5Objective + 1}/3: Tune All 4`
        : solved
          ? "Weave G1278 Tapestry [Enter]"
          : "Tune All 4 Strings to Weave";
    ctx.fillText(actionLabel, weaveBtn.x + weaveBtn.w / 2, weaveBtn.y + 24);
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
    ctx.fillText(
      state.level === 1
        ? "Level 1: First Threads — Divide the single string at 1:2 (Halfway)"
        : state.level === 2
        ? "Level 2: Colorful Barriers — Lock String I at 1:3 & String II at 2:3"
        : "Level 3: Tangled Warp — Master 4 Ratios Around Moving Snares",
      mx + mw / 2,
      my + 66
    );

    const rows = [
      { color: "#c8463e", title: "I · Crimson Warp", ratio: "3 : 4  (Diatessaron · Fourth)" },
      { color: "#e2a732", title: "II · Saffron Warp", ratio: "2 : 3  (Diapente · Fifth)" },
      { color: "#4a80c4", title: "III · Indigo Warp", ratio: "1 : 2  (Diapason · Octave)" },
      { color: "#b68826", title: "IV · Gold Silk", ratio: "1 : 3  (Twelfth · Octave + Fifth)" },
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

    if (state.highScore > 0 || state.savedRunScore > 0) {
      ctx.fillStyle = "#f3cf7a";
      ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(
        `Saved Best Score: ${state.highScore} pts  ·  Last Saved Run: Lvl ${state.savedRunLevel} (${state.savedRunScore} pts)`,
        cx,
        387
      );
    }

    ctx.fillStyle = "#244a30";
    ctx.fillRect(256, 326, 224, 44);
    ctx.strokeStyle = "#6ee794";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(256, 326, 224, 44);

    ctx.fillStyle = "#3a291a";
    ctx.fillRect(492, 326, 212, 44);
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(492, 326, 212, 44);

    ctx.font = "bold 15px Georgia, serif";
    ctx.fillStyle = "#ecfff1";
    ctx.fillText("Start Level 1 [Space]", 368, 354);
    ctx.fillStyle = PALETTE.brassBright;
    ctx.fillText(`Select Level (${state.maxUnlockedLevel}/5) [L]`, 598, 354);
  }

  function drawLevelSelectOverlay() {
    ctx.fillStyle = "rgba(10, 7, 5, 0.84)";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const { panel, closeBtn, cards } = getLevelSelectLayout();
    ctx.fillStyle = "rgba(27, 19, 14, 0.97)";
    ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(panel.x, panel.y, panel.w, panel.h);

    // Header & Close button
    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 21px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("SELECT LEVEL — FIVE-STAGE LOOM MONOCHORD", panel.x + panel.w / 2 - 20, panel.y + 34);

    ctx.fillStyle = "#cdbda0";
    ctx.font = "12.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      `Unlocked: ${state.maxUnlockedLevel}/5 Levels  ·  Complete a level to unlock the next  ·  Click or press [1]–[5] to play or replay`,
      panel.x + panel.w / 2,
      panel.y + 56
    );

    ctx.fillStyle = "#3a281b";
    ctx.fillRect(closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Close [Esc]", closeBtn.x + closeBtn.w / 2, closeBtn.y + 18);

    // Five Level Cards (Levels 1-5)
    cards.forEach((card) => {
      const r = card.rect;
      const isUnlocked = card.id <= (state.maxUnlockedLevel || 1);
      const isCompleted = !!(state.completedLevels && state.completedLevels[card.id]);
      const isCurrent = card.id === state.level && state.returnMode !== "title";
      const isHovered = state.hoverLevelCard === card.id;

      ctx.save();
      ctx.fillStyle = !isUnlocked
        ? "#181310"
        : isHovered
          ? "#342419"
          : isCompleted
            ? "#1a2b20"
            : "#251a12";
      ctx.fillRect(r.x, r.y, r.w, r.h);

      ctx.strokeStyle = !isUnlocked
        ? "#4a3b30"
        : isHovered
          ? "#ffe599"
          : isCompleted
            ? "#6ee794"
            : card.color;
      ctx.lineWidth = isHovered || isCurrent ? 2.4 : 1.6;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      // Top bar: Level index + Lock/Complete status pill
      ctx.fillStyle = !isUnlocked ? "#7d6f62" : card.color;
      ctx.font = "bold 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`LEVEL ${card.id}`, r.x + 14, r.y + 22);

      const pillW = isCompleted ? 92 : isUnlocked ? 78 : 82;
      const pillX = r.x + r.w - pillW - 12;
      ctx.fillStyle = !isUnlocked ? "#2a201a" : isCompleted ? "#1c4529" : "#3b2917";
      ctx.fillRect(pillX, r.y + 9, pillW, 19);
      ctx.strokeStyle = !isUnlocked ? "#5c4a3c" : isCompleted ? "#6ee794" : PALETTE.brass;
      ctx.lineWidth = 1;
      ctx.strokeRect(pillX, r.y + 9, pillW, 19);
      ctx.fillStyle = !isUnlocked ? "#9c8d7c" : isCompleted ? "#b8f9cb" : "#ffe599";
      ctx.font = "bold 10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        !isUnlocked ? "🔒 LOCKED" : isCompleted ? "✓ REPLAY" : "▶ PLAY",
        pillX + pillW / 2,
        r.y + 22
      );

      // Level Name
      ctx.textAlign = "left";
      ctx.fillStyle = !isUnlocked ? "#8b7c6e" : PALETTE.brassBright;
      ctx.font = "bold 16px Georgia, serif";
      ctx.fillText(card.name, r.x + 14, r.y + 46);

      // Difficulty + Stars
      const starsStr = "★".repeat(card.stars) + "☆".repeat(5 - card.stars);
      ctx.fillStyle = !isUnlocked ? "#6e6155" : "#f3cf7a";
      ctx.font = "bold 11.5px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(`Difficulty: ${starsStr}  (${card.difficulty})`, r.x + 14, r.y + 68);

      // Target Ratios
      ctx.fillStyle = !isUnlocked ? "#65584c" : "#8ef1fc";
      ctx.font = "bold 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(`Ratios: ${card.ratios}`, r.x + 14, r.y + 88);

      // Brief level description
      ctx.fillStyle = !isUnlocked ? "#66594f" : "#d9cbb1";
      ctx.font = "11.5px 'Segoe UI', system-ui, sans-serif";
      drawWrappedText(card.desc, r.x + 14, r.y + 108, r.w - 28, 15);

      // Bottom unlock / replay note on longer cards or locked hint
      if (!isUnlocked) {
        ctx.fillStyle = "#b58b6e";
        ctx.font = "italic 10.5px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(`Unlock by completing Level ${card.id - 1}`, r.x + 14, r.y + r.h - 10);
      } else if (isCompleted) {
        ctx.fillStyle = "#84d198";
        ctx.font = "bold 10.5px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(`Completed · Click or press [${card.id}] to replay`, r.x + 14, r.y + r.h - 10);
      }
      ctx.restore();
    });
  }

  function drawLevel1CompleteOverlay() {
    ctx.fillStyle = "rgba(10, 7, 5, 0.78)";
    ctx.fillRect(0, 0, CANVAS_W, 468);

    const cx = CANVAS_W / 2;
    ctx.fillStyle = "rgba(28, 20, 14, 0.96)";
    ctx.fillRect(cx - 245, 114, 490, 292);
    ctx.strokeStyle = "#6ee794";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 245, 114, 490, 292);

    ctx.fillStyle = "#94f2b1";
    ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("LEVEL 1 COMPLETE", cx, 148);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText("First Threads Tuned!", cx, 184);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    drawWrappedText(
      "You divided the single monochord into 1:2 (Octave · 440Hz), doubling its pitch cleanly. Now the full weaving loft awakens for Level 2!",
      cx - 195,
      224,
      390,
      22
    );

    ctx.fillStyle = "#f3cf7a";
    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`Score: ${state.score}  ·  Time: ${formatTimer(state.elapsedTime)}`, cx, 304);

    // Continue & Replay buttons
    ctx.fillStyle = "#244a30";
    ctx.fillRect(300, 342, 180, 42);
    ctx.strokeStyle = "#6ee794";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(300, 342, 180, 42);

    ctx.fillStyle = "#3b2a1c";
    ctx.fillRect(496, 342, 164, 42);
    ctx.strokeStyle = PALETTE.brass;
    ctx.strokeRect(496, 342, 164, 42);

    ctx.fillStyle = "#ecfff1";
    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Next Level → [Enter]", 390, 368);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText("Retry Level 1 [R]", 578, 368);
  }

  function drawLevel2CompleteOverlay() {
    ctx.fillStyle = "rgba(10, 7, 5, 0.78)";
    ctx.fillRect(0, 0, CANVAS_W, 468);

    const cx = CANVAS_W / 2;
    ctx.fillStyle = "rgba(28, 20, 14, 0.96)";
    ctx.fillRect(cx - 245, 114, 490, 292);
    ctx.strokeStyle = "#3cc8d8";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 245, 114, 490, 292);

    ctx.fillStyle = "#8ef1fc";
    ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("LEVEL 2 COMPLETE", cx, 148);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText("Colorful Barriers Cleared!", cx, 184);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    drawWrappedText(
      "You outmaneuvered the Red, Amber, and Cyan barriers and locked both 1:3 and 2:3 across the tangled warp threads. Level 3: Tangled Warp awaits!",
      cx - 195,
      224,
      390,
      22
    );

    ctx.fillStyle = "#f3cf7a";
    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`Score: ${state.score}  ·  Lives: ${state.lives}/${state.maxLives}  ·  Time: ${formatTimer(state.elapsedTime)}`, cx, 304);

    // Continue & Replay buttons
    ctx.fillStyle = "#244a30";
    ctx.fillRect(300, 342, 180, 42);
    ctx.strokeStyle = "#6ee794";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(300, 342, 180, 42);

    ctx.fillStyle = "#3b2a1c";
    ctx.fillRect(496, 342, 164, 42);
    ctx.strokeStyle = PALETTE.brass;
    ctx.strokeRect(496, 342, 164, 42);

    ctx.fillStyle = "#ecfff1";
    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Next Level → [Enter]", 390, 368);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText("Retry Level 2 [R]", 578, 368);
  }

  function drawLevel3CompleteOverlay() {
    ctx.fillStyle = "rgba(10, 7, 5, 0.78)";
    ctx.fillRect(0, 0, CANVAS_W, 468);

    const cx = CANVAS_W / 2;
    ctx.fillStyle = "rgba(28, 20, 14, 0.96)";
    ctx.fillRect(cx - 245, 114, 490, 292);
    ctx.strokeStyle = "#b06ee6";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 245, 114, 490, 292);

    ctx.fillStyle = "#dfb8ff";
    ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("LEVEL 3 COMPLETE", cx, 148);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText("Tangled Warp Untangled!", cx, 184);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    drawWrappedText(
      "You timed every bridge slide past the sweeping knot and pulsing snare to weave all four Pythagorean ratios! Final challenge ahead: Level 4 — The Shifting Loom.",
      cx - 195,
      224,
      390,
      22
    );

    ctx.fillStyle = "#f3cf7a";
    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`Score: ${state.score}  ·  Lives: ${state.lives}/${state.maxLives}  ·  Time: ${formatTimer(state.elapsedTime)}`, cx, 304);

    // Continue & Replay buttons
    ctx.fillStyle = "#244a30";
    ctx.fillRect(300, 342, 180, 42);
    ctx.strokeStyle = "#6ee794";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(300, 342, 180, 42);

    ctx.fillStyle = "#3b2a1c";
    ctx.fillRect(496, 342, 164, 42);
    ctx.strokeStyle = PALETTE.brass;
    ctx.strokeRect(496, 342, 164, 42);

    ctx.fillStyle = "#ecfff1";
    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Next Level → [Enter]", 390, 368);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText("Retry Level 3 [R]", 578, 368);
  }

  function drawLevel4CompleteOverlay() {
    ctx.fillStyle = "rgba(10, 7, 5, 0.78)";
    ctx.fillRect(0, 0, CANVAS_W, 468);

    const cx = CANVAS_W / 2;
    ctx.fillStyle = "rgba(28, 20, 14, 0.96)";
    ctx.fillRect(cx - 245, 114, 490, 292);
    ctx.strokeStyle = "#f3cf7a";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 245, 114, 490, 292);

    ctx.fillStyle = "#ffe599";
    ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("LEVEL 4 COMPLETE", cx, 148);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText("The Shifting Loom Mastered!", cx, 184);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    drawWrappedText(
      "You adapted to faster Red, Amber & Cyan barriers, swept past moving warp knots, and solved shifting target ratios! Final challenge ahead: Level 5 — Master of the Monochord.",
      cx - 195,
      224,
      390,
      22
    );

    ctx.fillStyle = "#f3cf7a";
    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`Score: ${state.score}  ·  Lives: ${state.lives}/${state.maxLives}  ·  Time: ${formatTimer(state.elapsedTime)}`, cx, 304);

    // Continue & Replay buttons
    ctx.fillStyle = "#244a30";
    ctx.fillRect(300, 342, 180, 42);
    ctx.strokeStyle = "#6ee794";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(300, 342, 180, 42);

    ctx.fillStyle = "#3b2a1c";
    ctx.fillRect(496, 342, 164, 42);
    ctx.strokeStyle = PALETTE.brass;
    ctx.strokeRect(496, 342, 164, 42);

    ctx.fillStyle = "#ecfff1";
    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Next Level → [Enter]", 390, 368);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText("Retry Level 4 [R]", 578, 368);
  }

  function drawVictoryOverlay() {
    const t = state.victoryTime;
    const cx = CANVAS_W / 2;
    const cy = 232;

    // Deep astral backdrop + golden radiance
    const bgGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 500);
    bgGrad.addColorStop(0, "rgba(48, 32, 14, 0.90)");
    bgGrad.addColorStop(0.55, "rgba(18, 20, 42, 0.90)");
    bgGrad.addColorStop(1, "rgba(8, 6, 12, 0.94)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_W, 468);

    // Rotating celestial golden starburst beams
    ctx.save();
    ctx.translate(cx, cy);
    for (let r = 0; r < 18; r++) {
      const ang = (r * Math.PI * 2) / 18 + t * 0.16;
      ctx.fillStyle = r % 2 === 0 ? "rgba(243, 207, 122, 0.08)" : "rgba(60, 200, 216, 0.05)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang - 0.06) * 520, Math.sin(ang - 0.06) * 520);
      ctx.lineTo(Math.cos(ang + 0.06) * 520, Math.sin(ang + 0.06) * 520);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 4 Singing Monochord Waves across the sky
    const waveCols = ["#e05a52", "#e8a838", "#3cc8d8", "#ffe599"];
    waveCols.forEach((col, wi) => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const baseY = 92 + wi * 94;
      for (let px = 0; px <= CANVAS_W; px += 14) {
        const wy = baseY + Math.sin(px * 0.018 + t * (2.2 + wi * 0.45) + wi) * 16;
        if (px === 0) ctx.moveTo(px, wy);
        else ctx.lineTo(px, wy);
      }
      ctx.stroke();
      ctx.restore();
    });

    // Expanding harmonic resonance shockwave rings
    for (let ring = 0; ring < 3; ring++) {
      const p = (t * 0.48 + ring * 0.333) % 1;
      ctx.save();
      ctx.strokeStyle = `rgba(243, 207, 122, ${(1 - p) * 0.55})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy - 18, 46 + p * 235, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Floating golden victory sparks & stars
    const sparkCols = ["#ffe599", "#94f2b1", "#8ef1fc", "#ffb6b1"];
    for (let s = 0; s < 28; s++) {
      const phase = s * 1.37;
      const sx = ((s * 97 + Math.sin(t * 1.4 + phase) * 34 + t * 18) % (CANVAS_W - 40)) + 20;
      const sy = 450 - ((t * (38 + (s % 5) * 9) + s * 41) % 430);
      const rad = 1.8 + 1.4 * Math.sin(t * 5 + phase);
      ctx.fillStyle = sparkCols[s % sparkCols.length];
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(0.8, rad), 0, Math.PI * 2);
      ctx.fill();
    }

    // Centerpiece Trophy Scroll Card
    ctx.fillStyle = "rgba(25, 17, 12, 0.94)";
    ctx.fillRect(cx - 260, 74, 520, 356);
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - 260, 74, 520, 356);
    ctx.strokeStyle = "rgba(110, 231, 148, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx - 252, 82, 504, 340);

    // Animated rotating golden compass star crest at top
    ctx.save();
    ctx.translate(cx, 118);
    ctx.rotate(t * 0.65);
    ctx.fillStyle = "#ffe599";
    for (let p = 0; p < 8; p++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(4, -5);
      ctx.lineTo(0, 0);
      ctx.lineTo(-4, -5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = "#94f2b1";
    ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("VICTORY · ALL 5 LEVELS & GRAND TRIALS COMPLETED", cx, 152);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 28px Georgia, serif";
    ctx.fillText("Master of the Monochord", cx, 186);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "13.5px 'Segoe UI', system-ui, sans-serif";
    drawWrappedText(
      "Through First Threads, Colorful Barriers, Tangled Warps, the Shifting Loom, and all three Grand Monochord Trials, every sacred ratio rings true across the Grand Weaving Loft!",
      cx - 214,
      216,
      428,
      21
    );

    // Score & Mastery Telemetry Banner
    const sb = state.scoreBreakdown || { ratio: 0, objectives: 0, avoidance: 0, speed: 0, penalties: 0 };
    ctx.fillStyle = "#1c130d";
    ctx.fillRect(cx - 224, 286, 448, 76);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(cx - 224, 286, 448, 76);

    ctx.fillStyle = "#ffe599";
    ctx.font = "bold 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      `FINAL SCORE: ${state.score}   ·   BEST: ${state.highScore}   ·   TIME: ${formatTimer(state.elapsedTime)}`,
      cx,
      310
    );
    ctx.fillStyle = "#e6d8bc";
    ctx.font = "bold 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      `Ratio +${sb.ratio}  ·  Objectives +${sb.objectives}  ·  Dodges +${sb.avoidance}  ·  Speed +${sb.speed}  ·  Penalties -${sb.penalties}`,
      cx,
      331
    );
    ctx.fillStyle = "#94f2b1";
    ctx.font = "bold 11.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      `Lives Remaining: ${state.lives}/${state.maxLives}   ·   Grand Objectives: 3/3   ·   Score Saved`,
      cx,
      351
    );

    // Retry Level 5, Instant Restart & Admire Grand Loft buttons
    ctx.fillStyle = "#244a30";
    ctx.fillRect(249, 376, 146, 42);
    ctx.strokeStyle = "#6ee794";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(249, 376, 146, 42);

    ctx.fillStyle = "#3b2a1c";
    ctx.fillRect(407, 376, 146, 42);
    ctx.strokeStyle = PALETTE.brass;
    ctx.strokeRect(407, 376, 146, 42);

    ctx.fillStyle = "#22344d";
    ctx.fillRect(565, 376, 146, 42);
    ctx.strokeStyle = "#3cc8d8";
    ctx.strokeRect(565, 376, 146, 42);

    ctx.font = "bold 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#ecfff1";
    ctx.fillText("Retry Level 5", 322, 402);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText("Restart Game [R]", 480, 402);
    ctx.fillStyle = "#c9f5ff";
    ctx.fillText("Admire Loft", 638, 402);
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
    ctx.fillText("ALL 4 LEVELS MASTERED", cx, 148);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText("Tapestry G1278 Completed", cx, 184);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "14px Georgia, serif";
    drawWrappedText(
      "From First Threads and Colorful Barriers to the Tangled Warp and Shifting Loom, your golden strings sing through every shifting ratio — immortalizing the music of the stars in wool and brass.",
      cx - 205,
      224,
      410,
      22
    );

    ctx.fillStyle = "#f3cf7a";
    ctx.font = "bold 13.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`Final Score: ${state.score}  ·  Time: ${formatTimer(state.elapsedTime)}`, cx, 326);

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

  function drawPauseOverlay() {
    ctx.fillStyle = "rgba(10, 7, 5, 0.78)";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const cx = CANVAS_W / 2;
    ctx.fillStyle = "rgba(28, 20, 14, 0.96)";
    ctx.fillRect(cx - 220, 146, 440, 218);
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 220, 146, 440, 218);

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = "bold 28px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("GAME PAUSED", cx, 198);

    const hud = computeHudData();
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`Objective: ${hud.objective}`, cx, 234);
    ctx.fillStyle = "#b9a98e";
    ctx.font = "13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`Time: ${formatTimer(state.elapsedTime)}  ·  Score: ${state.score}  ·  Progress: ${hud.progressPct}%`, cx, 262);

    ctx.fillStyle = "#2b4d34";
    ctx.fillRect(315, 294, 155, 42);
    ctx.strokeStyle = "#6ee794";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(315, 294, 155, 42);

    ctx.fillStyle = "#3b2a1c";
    ctx.fillRect(490, 294, 155, 42);
    ctx.strokeStyle = PALETTE.brass;
    ctx.strokeRect(490, 294, 155, 42);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("Resume [P]", 392, 320);
    ctx.fillText("Restart", 567, 320);
  }

  function drawGameOverOverlay() {
    ctx.fillStyle = "rgba(18, 8, 8, 0.85)";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const cx = CANVAS_W / 2;
    ctx.fillStyle = "rgba(32, 16, 14, 0.97)";
    ctx.fillRect(cx - 245, 118, 490, 276);
    ctx.strokeStyle = state.loseReason === "timeout" ? "#e8a838" : "#e05a52";
    ctx.lineWidth = 2.8;
    ctx.strokeRect(cx - 245, 118, 490, 276);

    const isTimeout = state.loseReason === "timeout";
    const isDissonance = state.loseReason === "dissonance";

    ctx.fillStyle = isTimeout ? "#ffd782" : "#ff8c85";
    ctx.font = "bold 12.5px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      isTimeout
        ? `TIME RAN OUT · LEVEL ${state.level}`
        : isDissonance
          ? `DISSONANCE LIMIT EXCEEDED · LEVEL ${state.level}`
          : `COLLISION LIMIT EXCEEDED (${state.maxLives}/${state.maxLives}) · LEVEL ${state.level}`,
      cx,
      152
    );

    ctx.fillStyle = "#ffe5df";
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText(
      isTimeout ? "Out of Time!" : isDissonance ? "Dissonance Shatter" : "Threads Snapped!",
      cx,
      188
    );

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    drawWrappedText(
      isTimeout
        ? "The hourglass ran dry before all required ratio puzzles on this level were solved. Move bridges decisively during Cyan & Amber windows!"
        : isDissonance
          ? "Too many out-of-tune weave attempts drained your remaining lives. Align every bridge to GREEN before locking!"
          : "You exceeded the 3 allowed obstacle collisions with active Red barriers or moving tangled warp snares.",
      cx - 200,
      222,
      400,
      21
    );

    ctx.fillStyle = "#f3cf7a";
    ctx.font = "bold 13.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      `Score: ${state.score}  ·  Collisions: ${state.levelHits}/${state.maxLives}  ·  Time Left: ${formatTimer(state.levelTimeRemaining)}`,
      cx,
      304
    );

    // Retry Level & Instant Restart buttons
    ctx.fillStyle = "#244a30";
    ctx.fillRect(295, 330, 175, 42);
    ctx.strokeStyle = "#6ee794";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(295, 330, 175, 42);

    ctx.fillStyle = "#4b2422";
    ctx.fillRect(490, 330, 175, 42);
    ctx.strokeStyle = "#ff8c85";
    ctx.strokeRect(490, 330, 175, 42);

    ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#ecfff1";
    ctx.fillText("Retry Level [Enter]", 382, 356);
    ctx.fillStyle = "#fff1f0";
    ctx.fillText("Instant Restart [R]", 577, 356);
  }

  // ------------------------------------------------------------------------
  // 11. Main Game Loop
  // ------------------------------------------------------------------------
  syncAudioButtons(audio.enabled);
  syncHUD();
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
