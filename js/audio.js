// Nematone — the sound.
//
// The mapping from behaviour to music is fixed; the instruments that play it
// are a choice of "voicing". Every role below dispatches to the voicing's
// instrument for that role:
//
//   pad      one held voice per worm: its seat in the chord of its last lawn;
//            reversing bends it into tension, the body wave animates its timbre
//   bass     one note per half body-wave (dorsal = root, ventral = fifth)
//   perc     sensory neurons: AWC shaker, AWA tick, gentle touch hat, nose knock
//   pump     pharyngeal pumping clocks an 8-step random loop per worm that
//            slowly rewrites itself
//   twitch   egg-laying active phase: a figure on each vulval twitch
//   egg      one note per egg laid
//   hunter   Pristionchus: a drone pulsed by its pharynx
//   bite     a bite (and a kill)
//   mel      small figures: turns, lawns, hatchings, deaths

import { R, NPTS } from './sim.js';

export const MOODS = {
  tide: { name: 'Tidepool', hint: 'Dorian in D. Cool, open, a little wistful.', root: 2, scale: [0, 2, 3, 5, 7, 9, 10] },
  day: { name: 'Daybreak', hint: 'Lydian in F. Bright and weightless.', root: 5, scale: [0, 2, 4, 6, 7, 9, 11] },
  ember: { name: 'Ember', hint: 'Phrygian in E. Dark, close, uneasy.', root: 4, scale: [0, 1, 3, 5, 7, 8, 10] },
  lantern: { name: 'Lantern', hint: 'Pentatonic in A. Nothing can clash.', root: 9, scale: [0, 3, 5, 7, 10] },
  pelog: { name: 'Pelog', hint: 'A five-note gamelan-like scale on E.', root: 4, scale: [0, 1, 3, 7, 8] },
};

export const STYLES = {
  rack: {
    name: 'Rack', hint: 'Eurorack: wavefolders, low-pass gates, tape echo.',
    pad: 'fold', bass: 'lpg', perc: 'rack', pump: 'res', mel: 'lpg', twitch: 'string', egg: 'modal', hunter: 'driven', bite: 'zap',
    fx: { rev: 2.4, revWet: 0.85, fb: 0.47, dlp: 2300, dly: 3, wow: 0.0013, sat: 1.6 },
  },
  glass: {
    name: 'Glass', hint: 'Soft analogue pads, kalimba and bells. The gentlest.',
    pad: 'soft', bass: 'saw', perc: 'soft', pump: 'sine', mel: 'tri', twitch: 'kalimba', egg: 'bell', hunter: 'brass', bite: 'stab',
    fx: { rev: 3.4, revWet: 0.9, fb: 0.36, dlp: 2600, dly: 3, wow: 0, sat: 0.6 },
  },
  chip: {
    name: 'Chip', hint: 'Game-console channels: pulse, triangle and noise.',
    pad: 'pulse', bass: 'tri', perc: 'chip', pump: 'pulse', mel: 'pulse', twitch: 'pulse', egg: 'arp', hunter: 'buzz', bite: 'chip',
    fx: { rev: 0.9, revWet: 0.3, fb: 0.3, dlp: 5000, dly: 2, wow: 0, sat: 0.4 },
  },
  wood: {
    name: 'Woodshop', hint: 'Marimba, upright bass, hand drums and reeds.',
    pad: 'reed', bass: 'upright', perc: 'hand', pump: 'wood', mel: 'marimba', twitch: 'marimba', egg: 'kalimba', hunter: 'bowed', bite: 'slap',
    fx: { rev: 1.8, revWet: 0.7, fb: 0.26, dlp: 1800, dly: 3, wow: 0.0006, sat: 0.9 },
  },
  gamelan: {
    name: 'Gamelan', hint: 'Beating metallophones and gongs. Try it with Pelog.',
    pad: 'ombak', bass: 'gong', perc: 'gamelan', pump: 'metal', mel: 'saron', twitch: 'saron', egg: 'gong', hunter: 'gongdrone', bite: 'gong',
    fx: { rev: 3, revWet: 0.85, fb: 0.24, dlp: 3500, dly: 4, wow: 0, sat: 0.5 },
  },
  nebula: {
    name: 'Nebula', hint: 'FM drones in a huge space. Slow and blurred.',
    pad: 'fm', bass: 'fm', perc: 'air', pump: 'glint', mel: 'fmbell', twitch: 'fmbell', egg: 'fmbell', hunter: 'sub', bite: 'swell',
    fx: { rev: 6, revWet: 0.55, fb: 0.4, dlp: 1600, dly: 6, wow: 0.002, sat: 0.5 },
  },
};

// Held voices. cut = filter cutoff for [dwelling, roaming, reversing, escaping].
const PADS = {
  fold: { o1: 'triangle', o2: 'sine', r2: 0.5, l2: 0.4, fold: true, q: 3.2, glide: 0.16, cut: [650, 1700, 2600, 3600], gain: 0.062 },
  soft: { o1: 'triangle', o2: 'sawtooth', r2: 1, c1: -5, c2: 6, l2: 0.32, q: 0.8, glide: 0.12, cut: [520, 1500, 2300, 3400], gain: 0.085 },
  pulse: { o1: 'pw25', o2: 'pw125', r2: 2, l2: 0.3, q: 0.3, glide: 0, drift: 0, cut: [3200, 5000, 7000, 8000], gain: 0.03 },
  reed: { o1: 'square', o2: 'sawtooth', r2: 1, c2: -7, l2: 0.3, q: 1.2, glide: 0.08, vib: 0.004, cut: [600, 1100, 1700, 2400], gain: 0.07 },
  ombak: { o1: 'sine', o2: 'sine', r2: 1, hz2: 4.5, l2: 0.9, mod: 3.5, idx: [0.3, 0.7, 1.4, 2.2], q: 0.5, glide: 0.03, drift: 0, cut: [3000, 4000, 5000, 6000], gain: 0.05 },
  fm: { o1: 'sine', o2: 'sine', r2: 1.004, l2: 0.6, mod: 2, idx: [0.4, 1.0, 2.2, 3.2], q: 0.5, glide: 0.5, cut: [1400, 2600, 3600, 5000], gain: 0.075 },
};

// Hunter drones. oscs: [wave, semitones, cents, level, extra Hz].
// cut: [base, + per unit of hunting, + while feeding].
const DRONES = {
  driven: { oscs: [['sawtooth', 0, -11, 1], ['sawtooth', 12, 9, 0.5], ['square', 0, 3, 0.35]], ftype: 'lowpass', q: 6.5, sat: true, sh: 130, cut: [200, 1500, 900], gain: 0.085 },
  brass: { oscs: [['sawtooth', 0, -9, 1], ['sawtooth', 12, 7, 0.5], ['square', 7, 0, 0.18]], ftype: 'lowpass', q: 2.2, cut: [190, 1500, 900], gain: 0.11 },
  buzz: { oscs: [['pw25', 0, 0, 1], ['pw125', -12, 0, 0.5]], ftype: 'lowpass', q: 0.3, cut: [1400, 3000, 1500], gain: 0.045 },
  bowed: { oscs: [['sawtooth', 0, -5, 1], ['sawtooth', 0, 6, 0.8], ['sawtooth', 7, 0, 0.3]], ftype: 'bandpass', q: 1.6, vib: 0.007, cut: [300, 900, 600], gain: 0.16 },
  gongdrone: { oscs: [['sine', 0, 0, 1], ['sine', 0, 0, 0.9, 3.5], ['sine', 12, 0, 0.25, 1.7], ['sine', 19, 0, 0.12]], ftype: 'lowpass', q: 0.5, cut: [1500, 2500, 1500], gain: 0.14 },
  sub: { oscs: [['sine', -12, 0, 1], ['triangle', 0, 0, 0.35], ['sawtooth', 7, 0, 0.08]], ftype: 'lowpass', q: 1, cut: [220, 900, 600], gain: 0.16 },
};

// Per-instrument gain trims so every voicing sits at the same loudness.
export const TRIM = {
  'mel:lpg': 0.971,
  'mel:string': 1.04,
  'mel:modal': 0.534,
  'mel:tri': 1.15,
  'mel:kalimba': 0.998,
  'mel:bell': 0.775,
  'mel:pulse': 0.699,
  'mel:arp': 0.766,
  'mel:marimba': 0.792,
  'mel:saron': 0.459,
  'mel:gong': 0.419,
  'mel:fmbell': 0.847,
  'bass:lpg': 1,
  'bass:saw': 0.892,
  'bass:tri': 1,
  'bass:upright': 3.81,
  'bass:gong': 0.534,
  'bass:fm': 1.06,
  'rack:shaker': 0.251,
  'rack:tick': 0.14,
  'rack:hat': 0.296,
  'rack:knock': 0.13,
  'soft:shaker': 0.154,
  'soft:tick': 0.162,
  'soft:hat': 0.122,
  'soft:knock': 0.117,
  'chip:shaker': 0.0458,
  'chip:tick': 0.133,
  'chip:hat': 0.156,
  'chip:knock': 0.12,
  'hand:shaker': 0.129,
  'hand:tick': 0.15,
  'hand:hat': 0.162,
  'hand:knock': 0.129,
  'gamelan:shaker': 0.107,
  'gamelan:tick': 0.123,
  'gamelan:hat': 0.297,
  'gamelan:knock': 0.136,
  'air:shaker': 0.204,
  'air:tick': 0.163,
  'air:hat': 0.121,
  'air:knock': 0.145,
  'pump:res': 0.999,
  'pump:sine': 1.82,
  'pump:pulse': 1.4,
  'pump:wood': 1.36,
  'pump:metal': 1.41,
  'pump:glint': 1.77,
  'pad:pulse': 3.3,
  'hunter:bowed': 2.5,
  'hunter:buzz': 1.8,
  'hunter:brass': 1.4,
  'bite:zap': 1,
  'bite:stab': 0.82,
  'bite:chip': 2.2,
  'bite:slap': 1,
  'bite:gong': 0.7,
  'bite:swell': 1.25,
};

const BASIC = new Set(['sine', 'square', 'sawtooth', 'triangle']);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const MAKEUP = 1.5;
const DG_TRIM = 0.35;   // an instrument dongle's level next to the built-in voices

export const LAYERS = [
  { id: 'pad', name: 'Chord voices', level: 0.8, rev: 0.42, del: 0.1 },
  { id: 'bass', name: 'Body-wave bass', level: 0.8, rev: 0.12, del: 0.14 },
  { id: 'perc', name: 'Sensory percussion', level: 0.7, rev: 0.18, del: 0.28 },
  { id: 'pump', name: 'Pharynx sequence', level: 0.5, rev: 0.25, del: 0.3 },
  { id: 'egg', name: 'Egg-laying', level: 0.85, rev: 0.5, del: 0.4 },
  { id: 'pred', name: 'Hunters', level: 0.8, rev: 0.2, del: 0.08 },
];

const FOLD = (() => {
  const n = 4096, c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = Math.sin(2 * Math.PI * ((i / (n - 1)) * 2 - 1));
  return c;
})();
const tanhCurve = (k) => {
  const n = 2048, c = new Float32Array(n), m = Math.tanh(k);
  for (let i = 0; i < n; i++) c[i] = Math.tanh(k * ((i / (n - 1)) * 2 - 1)) / m;
  return c;
};
const SAT = tanhCurve(1.6);
const SAT3 = tanhCurve(3);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.mood = 'tide';
    this.styleId = 'rack';
    this.bpm = 96;
    this.quant = true;
    this.master = 0.8;
    this.levels = Object.fromEntries(LAYERS.map((l) => [l.id, l.level]));
    this.pads = new Map();
    this.drones = new Map();
    this.holds = new Map();
    this.tm = new Map();
    this.strings = new Map();
    this.focusId = -1;
    this.mark = () => {};
    this.midi = null;
    this.pumpBudget = 0;
    this.nWorms = 1;
    this.shift = 0;      // key change per home, in semitones
    this.room = 1;       // reverb length follows the size of the home
    this.echo = 0.5;     // 0..1 around each voicing's own echo (0.5 = as designed)
    this.space = 0.5;    // 0..1 around each voicing's own reverb level
    this.panScale = 1;
    this.dg = {};        // layer id → an Invisible Dongle playing that layer's notes instead of its own synth
    this.padHeld = new Map();   // held chord-voice notes on the pad dongle, counted (two worms can share a note)
    this.onStart = null; // called once the graph exists (main.js plugs the effect chain in here)
  }

  get style() { return STYLES[this.styleId]; }
  get scale() { return MOODS[this.mood].scale; }
  get root() { return MOODS[this.mood].root + this.shift; }
  get grid() { return 60 / this.bpm / 4; }
  get fifth() { return this.scale.length === 5 ? 3 : 4; }

  deg(d, oct) {
    const s = this.scale, n = s.length;
    const o = Math.floor(d / n), i = ((d % n) + n) % n;
    return 12 * (oct + 1) + this.root + s[i] + 12 * o;
  }

  shaper(curve, over = 'none') {
    const s = this.ctx.createWaveShaper();
    s.curve = curve;
    s.oversample = over;
    return s;
  }

  async start() {
    if (this.ctx) { await this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
    this.t0 = ctx.currentTime;

    const pw = (d) => {
      const n = 64, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * d);
      return ctx.createPeriodicWave(re, im);
    };
    this.waves = { pw25: pw(0.25), pw125: pw(0.125) };

    // master: gain → drive → fixed tanh → trim → compressor
    this.out = ctx.createGain();
    this.out.gain.value = this.master * MAKEUP;
    this.drive = ctx.createGain();
    this.trimOut = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
    comp.attack.value = 0.006; comp.release.value = 0.2;
    this.post = ctx.createGain();   // after the compressor: the effect chain goes between here and the speakers
    this.out.connect(this.drive).connect(this.shaper(SAT3, '2x')).connect(this.trimOut).connect(comp).connect(this.post);

    this.revIn = ctx.createGain();
    this.revOut = ctx.createGain();
    this.revOut.connect(this.out);

    this.delay = ctx.createDelay(2);
    const wow = ctx.createOscillator();
    this.wowG = ctx.createGain();
    wow.frequency.value = 0.31;
    wow.connect(this.wowG).connect(this.delay.delayTime);
    wow.start();
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 210;
    this.dlp = ctx.createBiquadFilter(); this.dlp.type = 'lowpass';
    this.fb = ctx.createGain();
    this.delay.connect(hp).connect(this.dlp).connect(this.shaper(SAT)).connect(this.fb).connect(this.delay);
    const wet = ctx.createGain(); wet.gain.value = 0.9;
    this.dlp.connect(wet).connect(this.out);

    this.bus = {};
    for (const l of LAYERS) {
      const g = ctx.createGain();
      g.gain.value = this.levels[l.id];
      g.connect(this.out);
      const r = ctx.createGain(); r.gain.value = l.rev; g.connect(r).connect(this.revIn);
      const d = ctx.createGain(); d.gain.value = l.del; g.connect(d).connect(this.delay);
      this.bus[l.id] = g;
    }
    // a dongle playing a layer goes in through its own trim, so the layer's level, echo and reverb apply to it
    this.dgIn = {};
    for (const l of LAYERS) { const g = ctx.createGain(); g.gain.value = DG_TRIM; g.connect(this.bus[l.id]); this.dgIn[l.id] = g; }

    const sr = ctx.sampleRate;
    const nb = ctx.createBuffer(1, sr, sr), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
    // lo-fi console noise: random ±1 held for a few samples
    const cb = ctx.createBuffer(1, sr, sr), cd = cb.getChannelData(0);
    for (let i = 0, v = 1; i < cd.length; i++) { if (i % 5 === 0) v = Math.random() < 0.5 ? -1 : 1; cd[i] = v; }
    this.crunch = cb;

    this.applyFx();
    for (const id in this.dg) this.wireDongle(id);
    if (this.onStart) this.onStart(this); else this.post.connect(ctx.destination);
  }

  // ---- Invisible Dongles: an instrument from another app plays a layer ---------------------
  async setDongle(layer, d) {
    const old = this.dg[layer];
    if (old === (d || undefined)) return;
    if (old) {
      old.allNotesOff();
      if (old.output && this.dgIn) { try { old.output.disconnect(this.dgIn[layer]); } catch (e) { /* not wired yet */ } }
      old.sleep(true);                            // a dongle plays one layer at a time
    }
    if (layer === 'pad') { this.padHeld.clear(); for (const v of this.pads.values()) v.dm = null; }
    if (d) this.dg[layer] = d; else delete this.dg[layer];
    if (d) { d.sleep(false); await this.wireDongle(layer); }
  }
  async wireDongle(layer) {
    const d = this.dg[layer];
    if (!d || !this.ctx) return;
    await d.attach(this.ctx);
    if (this.dg[layer] !== d) return;             // changed while it was loading
    d.output.connect(this.dgIn[layer]);
  }
  // play a note on a layer: through its dongle if it has one, else with its own sound (own())
  play(layer, midi, vel, dur, t, own) {
    const d = this.dg[layer];
    if (!d) return own();
    if (d.ready && !(layer === 'pad' && this.padHeld.has(Math.round(midi)))) d.note(midi, clamp(vel, 0.05, 1), dur, t);
  }
  padNote(m, on) {
    const d = this.dg.pad;
    if (!d || !d.ready) return;
    const c = (this.padHeld.get(m) || 0) + (on ? 1 : -1);
    if (on && c === 1) d.noteOn(m, 0.6);
    if (!on && c === 0) d.noteOff(m);
    if (c <= 0) this.padHeld.delete(m); else this.padHeld.set(m, c);
  }

  applyFx() {
    if (!this.ctx) return;
    const ctx = this.ctx, fx = this.style.fx, now = ctx.currentTime;
    const revLen = fx.rev * this.room;
    const len = Math.floor(ctx.sampleRate * revLen);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        lp += (0.85 - 0.6 * k) * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.pow(1 - k, 2.6) * (i < 300 ? i / 300 : 1);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    this.revIn.disconnect();
    this.revIn.connect(conv).connect(this.revOut);
    if (this.conv) { const old = this.conv; setTimeout(() => old.disconnect(), 200); }
    this.conv = conv;
    // longer rooms build up more energy; keep the wet level comparable
    this.fxBase = { wet: fx.revWet / Math.sqrt(revLen / 2.4), fb: fx.fb };
    this.revOut.gain.setTargetAtTime(this.fxBase.wet * 2 * this.space, now, 0.05);
    this.fb.gain.setTargetAtTime(Math.min(0.86, this.fxBase.fb * 2 * this.echo), now, 0.05);
    this.dlp.frequency.setTargetAtTime(fx.dlp, now, 0.05);
    this.delay.delayTime.setTargetAtTime(Math.min(1.9, this.grid * fx.dly), now, 0.3);
    this.wowG.gain.setTargetAtTime(fx.wow, now, 0.05);
    this.drive.gain.setTargetAtTime(fx.sat / 3, now, 0.05);
    this.trimOut.gain.setTargetAtTime(Math.tanh(3) / Math.tanh(fx.sat), now, 0.05);
  }

  setEcho(v) {
    this.echo = clamp(v, 0, 1);
    if (this.ctx && this.fxBase) this.fb.gain.setTargetAtTime(Math.min(0.86, this.fxBase.fb * 2 * this.echo), this.ctx.currentTime, 0.03);
  }
  setSpace(v) {
    this.space = clamp(v, 0, 1);
    if (this.ctx && this.fxBase) this.revOut.gain.setTargetAtTime(this.fxBase.wet * 2 * this.space, this.ctx.currentTime, 0.03);
  }

  setRoom(v) {
    v = clamp(v, 0.6, 1.5);
    if (Math.abs(v - this.room) < 0.02) return;
    this.room = v;
    this.applyFx();
  }

  setStyle(id) {
    if (!STYLES[id] || id === this.styleId) return;
    this.styleId = id;
    if (!this.ctx) return;
    this.applyFx();
    const now = this.ctx.currentTime;
    for (const v of this.pads.values()) this.killPad(v, now);
    this.pads.clear();
    for (const v of this.drones.values()) this.killDrone(v, now);
    this.drones.clear();
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); }

  setLevel(id, v) {
    this.levels[id] = v;
    if (this.bus) this.bus[id].gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  setMaster(v) {
    this.master = v;
    if (this.out) this.out.gain.setTargetAtTime(v * MAKEUP, this.ctx.currentTime, 0.05);
  }
  setBpm(v) {
    this.bpm = v;
    if (this.delay) this.delay.delayTime.setTargetAtTime(Math.min(1.9, this.grid * this.style.fx.dly), this.ctx.currentTime, 0.3);
  }

  q(extra = 0) {
    const now = this.ctx.currentTime + 0.02;
    if (!this.quant) return now + extra * this.grid;
    const g = this.grid;
    return Math.ceil((now - this.t0) / g) * g + this.t0 + extra * g;
  }

  pan(x) { return clamp((x / R) * 0.85 * this.panScale, -1, 1); }
  spot(w) { return this.focusId < 0 ? 1 : w && w.id === this.focusId ? 1.7 : 0.5; }
  norm() { return 1 / Math.sqrt(Math.max(1, this.nWorms / 4)); }
  trim(k) { return TRIM[k] ?? 1; }

  midiNote(ch, note, vel, dur, t) {
    if (this.midi) this.midi.note(ch, note, clamp(vel, 0.05, 1), dur, (t - this.ctx.currentTime) * 1000);
  }

  // ---- building blocks -----------------------------------------------------
  setType(o, name) {
    if (BASIC.has(name)) o.type = name;
    else o.setPeriodicWave(this.waves[name]);
  }

  voice(layer, pan) {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(this.bus[layer]);
    return g;
  }

  osc(type, freq, t, dur, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    this.setType(o, type);
    o.frequency.value = freq;
    o.detune.value = detune;
    o.connect(dest);
    o.start(t);
    o.stop(t + dur);
    return o;
  }

  env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + attack, decay / 4);
  }

  noiseHit(t, { type = 'bandpass', freq = 4000, q = 1, gain = 0.2, dur = 0.05, pan = 0, layer = 'perc', sweep = 0, attack = 0.002, buf = null }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf || this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweep) { f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(sweep, t + attack + dur * 1.5); }
    const g = this.voice(layer, pan);
    src.connect(f).connect(g);
    src.start(t, Math.random() * 0.8);
    src.stop(t + attack + dur * 2 + 0.3);
    this.env(g, t, gain, attack, dur);
  }

  // damped sine with a falling pitch: drums, knocks, pinged filters
  thump(layer, f0, f1, t, gain, pan, decay, click = 0) {
    const g = this.voice(layer, pan);
    const o = this.osc('sine', f0, t, decay * 2 + 0.1, g);
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + Math.max(0.01, decay * 0.6));
    this.env(g, t, gain, 0.001, decay);
    if (click) this.noiseHit(t, { type: 'bandpass', freq: Math.min(9000, f0 * 2.5), q: 1.5, gain: gain * click, dur: 0.008, pan, layer });
  }

  ping(layer, freq, t, gain, pan, decay = 0.12, click = 0.5) {
    this.thump(layer, freq * 1.03, freq, t, gain, pan, decay, click);
  }

  hat(t, gain, pan, dur = 0.04, layer = 'perc') {
    const ctx = this.ctx;
    const g = this.voice(layer, pan);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6800; hp.Q.value = 0.8;
    const mix = ctx.createGain(); mix.gain.value = 0.5;
    mix.connect(hp).connect(g);
    for (const f of [410.6, 608.8, 739.2, 1045.4, 1080, 1600]) this.osc('square', f, t, dur * 2 + 0.2, mix);
    this.env(g, t, gain, 0.001, dur);
  }

  snare(t, gain, pan, layer = 'perc') {
    this.noiseHit(t, { type: 'bandpass', freq: 2100, q: 0.7, gain, dur: 0.15, pan, layer });
    this.noiseHit(t, { type: 'highpass', freq: 5200, q: 0.5, gain: gain * 0.5, dur: 0.09, pan, layer });
    this.thump(layer, 240, 150, t, gain * 0.9, pan, 0.1);
  }

  // low-pass gate: folded triangle whose brightness and loudness fall together
  bong(layer, midi, t, gain, pan, { decay = 0.4, fold = 0.34, bright = 1 } = {}) {
    const ctx = this.ctx, f = mtof(midi), dur = decay * 2 + 0.25;
    const g = this.voice(layer, pan);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 2.4;
    lp.frequency.setValueAtTime(Math.min(9000, f * 9 * bright + 500), t);
    lp.frequency.setTargetAtTime(f * 1.1 + 50, t, decay * 0.26);
    const pre = ctx.createGain();
    pre.gain.setValueAtTime(fold, t);
    pre.gain.setTargetAtTime(fold * 0.45, t, decay * 0.4);
    pre.connect(this.shaper(FOLD)).connect(lp).connect(g);
    this.osc('triangle', f, t, dur, pre);
    this.env(g, t, gain, 0.002, decay);
  }

  sawPluck(layer, midi, t, gain, pan, bright = 1, decay = 0.5) {
    const ctx = this.ctx, f = mtof(midi), dur = decay * 2;
    const g = this.voice(layer, pan);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(Math.min(9000, f * 7 * bright + 500), t);
    lp.frequency.setTargetAtTime(f * 1.6 + 120, t, 0.09);
    lp.connect(g);
    this.osc('sawtooth', f, t, dur, lp);
    this.osc('triangle', f * 2, t, dur, lp, 4);
    this.env(g, t, gain, 0.004, decay);
  }

  // console-style note: flat level, hard release
  chipNote(layer, wave, midi, t, gain, pan, hold, rel = 0.02) {
    const g = this.voice(layer, pan);
    this.osc(wave, mtof(midi), t, hold + rel + 0.05, g);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.002);
    g.gain.setValueAtTime(gain, t + hold);
    g.gain.linearRampToValueAtTime(0, t + hold + rel);
  }

  chipSweep(layer, m0, m1, t, gain, pan, dur) {
    const g = this.voice(layer, pan);
    const o = this.osc('pw25', mtof(m0), t, dur + 0.05, g);
    o.frequency.setValueAtTime(mtof(m0), t);
    o.frequency.exponentialRampToValueAtTime(mtof(m1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.linearRampToValueAtTime(0, t + dur);
  }

  blip(layer, midi, t, gain, pan, dur = 0.05, type = 'sine') {
    const g = this.voice(layer, pan);
    this.osc(type, mtof(midi), t, dur + 0.2, g);
    this.env(g, t, gain, 0.002, dur);
  }

  fmNote(layer, midi, t, gain, pan, { ratio = 1, idx = 2, decay = 0.6, attack = 0.003, idxDecay = 0.2, idxEnd = 0.1 } = {}) {
    const ctx = this.ctx, f = mtof(midi), dur = attack + decay * 2 + 0.1;
    const g = this.voice(layer, pan);
    const car = this.osc('sine', f, t, dur, g);
    const mod = ctx.createOscillator(), mg = ctx.createGain();
    mod.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * idx, t);
    mg.gain.setTargetAtTime(f * idx * idxEnd, t + attack, idxDecay);
    mod.connect(mg).connect(car.frequency);
    mod.start(t); mod.stop(t + dur);
    this.env(g, t, gain, attack, decay);
  }

  // A struck bar or plate: a few partials, each ringing its own length.
  // beat adds a twin of the fundamental a few Hz away (gamelan "ombak").
  bar(layer, f, t, gain, pan, modes, beat = 0, click = 0.4, drop = 0) {
    const ctx = this.ctx;
    const g = this.voice(layer, pan);
    g.gain.setValueAtTime(1, t);
    const ring = (fr, amp, dec) => {
      if (fr > 12000) return;
      const mg = ctx.createGain();
      mg.connect(g);
      const o = this.osc('sine', fr * (1 + drop), t, dec * 2 + 0.2, mg);
      if (drop) o.frequency.setTargetAtTime(fr, t, 0.12);
      this.env(mg, t, gain * amp, 0.001, dec);
    };
    for (const [ratio, amp, dec] of modes) ring(f * ratio, amp, dec);
    if (beat) ring(f + beat, modes[0][1] * 0.85, modes[0][2]);
    if (click) this.noiseHit(t, { type: 'bandpass', freq: Math.min(8000, f * 3), q: 1, gain: gain * click, dur: 0.012, pan, layer });
  }

  marimba(layer, midi, t, gain, pan, len = 1) {
    this.bar(layer, mtof(midi), t, gain, pan, [[1, 1, 0.5 * len], [3.93, 0.28, 0.12 * len], [9.9, 0.08, 0.04 * len]], 0, 0.35);
  }

  gong(layer, midi, t, gain, pan, len = 1) {
    this.bar(layer, mtof(midi), t, gain, pan, [[1, 1, 3 * len], [2.01, 0.32, 1.6 * len], [2.98, 0.14, 0.8 * len], [4.2, 0.05, 0.3 * len]], 2.4, 0.25, 0.012);
    this.noiseHit(t, { type: 'lowpass', freq: 300, q: 1, gain: gain * 0.5, dur: 0.06, pan, layer });
  }

  // Karplus-Strong string, rendered once per note and replayed
  string(midi) {
    let b = this.strings.get(midi);
    if (!b) {
      const sr = this.ctx.sampleRate, f = mtof(midi);
      const N = Math.max(2, Math.round(sr / f - 0.5));
      const len = Math.floor(sr * 1.8);
      b = this.ctx.createBuffer(1, len, sr);
      const d = b.getChannelData(0);
      const damp = Math.pow(0.1, 1 / (f * 1.2));
      let lp = 0;
      for (let i = 0; i < N; i++) { lp += 0.6 * ((Math.random() * 2 - 1) - lp); d[i] = lp; }
      for (let i = N; i < len; i++) d[i] = damp * 0.5 * (d[i - N] + (i - N - 1 >= 0 ? d[i - N - 1] : 0));
      let pk = 0;
      for (let i = 0; i < N * 4 && i < len; i++) pk = Math.max(pk, Math.abs(d[i]));
      for (let i = 0; i < len; i++) d[i] /= pk || 1;
      b.rate = (f * (N + 0.5)) / sr;
      this.strings.set(midi, b);
    }
    return b;
  }

  pluckString(layer, midi, t, gain, pan, lpf = 0, decay = 0) {
    const b = this.string(midi);
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = b.rate;
    const g = this.voice(layer, pan);
    if (lpf) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = lpf; lp.Q.value = 0.7;
      src.connect(lp).connect(g);
    } else src.connect(g);
    g.gain.setValueAtTime(gain, t);
    if (decay) g.gain.setTargetAtTime(0, t + 0.02, decay / 4);
    src.start(t);
    src.stop(t + 1.9);
  }

  kalimba(layer, midi, t, gain, pan) {
    this.fmNote(layer, midi, t, gain, pan, { ratio: 5.02, idx: 2.2, decay: 0.7, attack: 0.003, idxDecay: 0.035, idxEnd: 0 });
  }

  bell(layer, midi, t, gain, pan) {
    this.fmNote(layer, midi, t, gain, pan, { ratio: 3.5, idx: 1.6, decay: 3.6, attack: 0.002, idxDecay: 0.5, idxEnd: 0.075 });
    const g = this.voice(layer, pan);
    this.osc('sine', mtof(midi) * 2.76, t, 4, g);
    this.env(g, t, gain * 0.25, 0.002, 3);
  }

  zap(layer, midi, t, gain, pan, dur = 0.4, span = 6) {
    const ctx = this.ctx, f = mtof(midi);
    const g = this.voice(layer, pan);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 8;
    lp.frequency.setValueAtTime(Math.min(9000, f * span * 3), t);
    lp.frequency.exponentialRampToValueAtTime(f * 2.2, t + dur * 0.6);
    lp.connect(g);
    for (const det of [-9, 8]) {
      const o = this.osc('sawtooth', f * span, t, dur * 2 + 0.3, lp, det);
      o.frequency.setValueAtTime(f * span, t);
      o.frequency.exponentialRampToValueAtTime(f, t + dur * 0.22);
    }
    this.env(g, t, gain, 0.003, dur);
  }

  stab(layer, midis, t, gain, pan, dur = 0.7) {
    const ctx = this.ctx;
    const g = this.voice(layer, pan);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(260, t);
    lp.frequency.linearRampToValueAtTime(2600, t + 0.07);
    lp.frequency.setTargetAtTime(380, t + 0.07, dur / 3);
    lp.connect(g);
    for (const m of midis) {
      this.osc('sawtooth', mtof(m), t, dur + 0.5, lp, -7);
      this.osc('sawtooth', mtof(m), t, dur + 0.5, lp, 8);
    }
    this.env(g, t, gain, 0.02, dur);
  }

  // ---- role dispatch ---------------------------------------------------------
  mel(type, layer, midi, t, gain, pan, len = 1) {
    gain *= this.trim('mel:' + type);
    switch (type) {
      case 'lpg': return this.bong(layer, midi, t, gain, pan, { decay: 0.45 * len, fold: 0.36 });
      case 'tri': return this.blip(layer, midi, t, gain, pan, 0.4 * len, 'triangle');
      case 'pulse': return this.chipNote(layer, 'pw25', midi, t, gain, pan, 0.07 * len, 0.03 * len);
      case 'marimba': return this.marimba(layer, midi, t, gain, pan, len);
      case 'saron': return this.bar(layer, mtof(midi), t, gain, pan, [[1, 1, 1.4 * len], [2.76, 0.3, 0.6 * len], [5.4, 0.12, 0.25 * len]], 4, 0.3);
      case 'fmbell': return this.fmNote(layer, midi, t, gain, pan, { ratio: 3.5, idx: 1.4, decay: 2.4 * len, attack: 0.012, idxDecay: 0.8 * len, idxEnd: 0.1 });
      case 'string': return this.pluckString(layer, midi, t, gain, pan);
      case 'kalimba': return this.kalimba(layer, midi, t, gain, pan);
      case 'bell': return this.bell(layer, midi, t, gain, pan);
      case 'modal': return this.bar(layer, mtof(midi), t, gain, pan, [[1, 1, 3.4], [2.756, 0.5, 1.8], [5.404, 0.26, 1.0], [8.933, 0.12, 0.5]], 0, 0.5);
      case 'gong': return this.gong(layer, midi - 24, t, gain, pan, len);
      case 'arp': {
        const g = this.grid / 2;
        [0, 4, 7, 12].forEach((s, i) => this.chipNote(layer, 'pw125', midi + s, t + i * g, gain, pan, g * 0.8, 0.005));
        return;
      }
    }
  }

  bassVoice(midi, t, gain, pan, o) {
    const ty = this.style.bass;
    gain *= this.trim('bass:' + ty);
    switch (ty) {
      case 'lpg': return this.bong('bass', midi, t, gain, pan, { decay: o.small ? 0.22 : 0.42, fold: o.rev ? 0.62 : o.dwell ? 0.26 : 0.38, bright: o.rev ? 1.7 : 1 });
      case 'saw': return this.sawPluck('bass', midi, t, gain, pan, o.rev ? 1.6 : 1, 0.5);
      case 'tri': return this.chipNote('bass', 'triangle', midi, t, gain, pan, o.small ? 0.06 : 0.12, 0.01);
      case 'upright': return this.pluckString('bass', midi, t, gain, pan, mtof(midi) * (o.rev ? 10 : 5), o.small ? 0.3 : 0.9);
      case 'gong': return this.bar('bass', mtof(midi), t, gain, pan, [[1, 1, o.small ? 0.5 : 1.1], [2.0, 0.2, 0.4], [3.0, 0.08, 0.2]], 3, 0.3);
      case 'fm': return this.fmNote('bass', midi, t, gain, pan, { ratio: 1, idx: o.rev ? 4 : 2.2, decay: o.small ? 0.35 : 0.7, attack: 0.006, idxDecay: 0.12, idxEnd: 0.15 });
    }
  }

  percHit(role, t, gain, pan, key = 0) {
    const kit = this.style.perc;
    gain *= this.trim(kit + ':' + role);
    switch (kit) {
      case 'rack':
        if (role === 'shaker') {
          this.noiseHit(t, { type: 'bandpass', freq: 7400, q: 3, gain, dur: 0.06, pan, sweep: 5200 });
          this.noiseHit(t + this.grid * 0.5, { type: 'bandpass', freq: 6400, q: 3, gain: gain * 0.55, dur: 0.045, pan });
        } else if (role === 'tick') this.ping('perc', mtof(this.deg(key + 4, 6)), t, gain, pan, 0.14, 0.4);
        else if (role === 'hat') this.hat(t, gain, pan);
        else this.ping('perc', mtof(this.deg(key, 4)) * 1.5, t, gain, pan, 0.05, 0.8);
        return;
      case 'soft':
        if (role === 'shaker') {
          this.noiseHit(t, { type: 'bandpass', freq: 7200, q: 2.5, gain, dur: 0.07, pan });
          this.noiseHit(t + this.grid * 0.5, { type: 'bandpass', freq: 6400, q: 2.5, gain: gain * 0.55, dur: 0.05, pan });
        } else if (role === 'tick') this.thump('perc', mtof(this.deg(key + 4, 6)), mtof(this.deg(key + 4, 6)) * 0.97, t, gain, pan, 0.06);
        else if (role === 'hat') this.noiseHit(t, { type: 'highpass', freq: 9000, q: 0.7, gain, dur: 0.035, pan });
        else {
          this.blip('perc', 80, t, gain, pan, 0.03, 'square');
          this.noiseHit(t, { type: 'bandpass', freq: 2600, q: 3, gain: gain * 1.3, dur: 0.03, pan });
        }
        return;
      case 'chip':
        if (role === 'shaker') this.noiseHit(t, { type: 'highpass', freq: 5000, q: 0.5, gain, dur: 0.03, pan, buf: this.crunch });
        else if (role === 'tick') this.chipSweep('perc', this.deg(key + 4, 6), this.deg(key + 4, 5), t, gain, pan, 0.05);
        else if (role === 'hat') this.noiseHit(t, { type: 'highpass', freq: 9000, q: 0.5, gain, dur: 0.015, pan, buf: this.crunch });
        else this.chipSweep('perc', 57, 33, t, gain, pan, 0.07);
        return;
      case 'hand':
        if (role === 'shaker') this.noiseHit(t, { type: 'bandpass', freq: 5200, q: 1.2, gain, dur: 0.07, pan, attack: 0.012 });
        else if (role === 'tick') this.ping('perc', 1150, t, gain, pan, 0.06, 0.6);
        else if (role === 'hat') this.ping('perc', 2500, t, gain, pan, 0.05, 0.3);
        else {
          this.thump('perc', 190, 120, t, gain, pan, 0.18);
          this.noiseHit(t, { type: 'bandpass', freq: 900, q: 1, gain: gain * 0.6, dur: 0.02, pan });
        }
        return;
      case 'gamelan':
        if (role === 'shaker') { this.hat(t, gain, pan, 0.08); this.noiseHit(t, { type: 'highpass', freq: 7000, q: 0.5, gain: gain * 0.4, dur: 0.06, pan }); }
        else if (role === 'tick') this.bar('perc', mtof(this.deg(key + 4, 6)), t, gain, pan, [[1, 1, 0.3], [2.76, 0.3, 0.12]], 0, 0.2);
        else if (role === 'hat') this.hat(t, gain, pan, 0.035);
        else {
          this.thump('perc', 230, 150, t, gain, pan, 0.12);
          this.noiseHit(t, { type: 'bandpass', freq: 1200, q: 1, gain: gain * 0.6, dur: 0.015, pan });
        }
        return;
      case 'air':
        if (role === 'shaker') this.noiseHit(t, { type: 'bandpass', freq: 2500, q: 2, gain, dur: 0.2, pan, attack: 0.08, sweep: 8000 });
        else if (role === 'tick') this.ping('perc', mtof(this.deg(key + 4, 6)), t, gain, pan, 0.6, 0);
        else if (role === 'hat') this.noiseHit(t, { type: 'highpass', freq: 8000, q: 0.5, gain, dur: 0.1, pan, attack: 0.03 });
        else this.thump('perc', 90, 45, t, gain, pan, 0.3);
        return;
    }
  }

  pumpVoice(midi, t, gain, pan) {
    const ty = this.style.pump, f = mtof(midi);
    gain *= this.trim('pump:' + ty);
    switch (ty) {
      case 'res': {
        const ctx = this.ctx, g = this.voice('pump', pan);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 9;
        lp.frequency.setValueAtTime(Math.min(10000, f * 5), t);
        lp.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.05);
        lp.connect(g);
        this.osc('square', f, t, 0.25, lp);
        this.env(g, t, gain, 0.001, 0.05);
        return;
      }
      case 'sine': return this.blip('pump', midi, t, gain, pan, 0.03);
      case 'pulse': return this.chipNote('pump', 'pw125', midi, t, gain, pan, 0.03, 0.005);
      case 'wood': return this.marimba('pump', midi, t, gain, pan, 0.3);
      case 'metal': return this.bar('pump', f, t, gain, pan, [[1, 1, 0.25], [2.76, 0.3, 0.08]], 0, 0.15);
      case 'glint': return this.fmNote('pump', midi, t, gain, pan, { ratio: 2.5, idx: 1, decay: 0.15, attack: 0.004, idxDecay: 0.05 });
    }
  }

  biteVoice(kill, t, pan, pp) {
    const ty = this.style.bite, base = this.deg(0, 3);
    const k = this.trim('bite:' + ty);
    switch (ty) {
      case 'zap':
        this.snare(t, 0.34 * k, pan);
        if (kill) {
          this.zap('pred', base, t, 0.14 * k, pp, 0.5, 8);
          this.zap('pred', base - 6, t + 0.04, 0.14 * k, pp, 1.2, 4);
          this.noiseHit(t, { type: 'lowpass', freq: 6000, q: 2, gain: 0.16 * k, dur: 0.5, pan, layer: 'pred', sweep: 200 });
        } else this.zap('pred', base, t, 0.11 * k, pp, 0.3, 6);
        return;
      case 'stab':
        this.snare(t, 0.34 * k, pan);
        if (kill) this.stab('pred', [base, base + 6, base - 12], t, 0.2 * k, pp, 1.3);
        else this.stab('pred', [base, this.deg(1, 3)], t, 0.13 * k, pp, 0.5);
        return;
      case 'chip':
        this.noiseHit(t, { type: 'lowpass', freq: 3000, q: 0.5, gain: 0.3 * k, dur: 0.1, pan, buf: this.crunch });
        this.chipSweep('pred', base + 24, base, t, 0.12 * k, pp, kill ? 0.35 : 0.15);
        if (kill) this.chipSweep('pred', base + 12, base - 12, t + 0.12, 0.12 * k, pp, 0.6);
        return;
      case 'slap':
        this.thump('pred', 150, 70, t, 0.35 * k, pan, 0.25);
        this.noiseHit(t, { type: 'bandpass', freq: 1600, q: 0.8, gain: 0.3 * k, dur: 0.06, pan, layer: 'pred' });
        if (kill) this.pluckString('pred', base - 12, t + 0.03, 0.4 * k, pp, 600, 1.2);
        return;
      case 'gong':
        this.thump('pred', 210, 120, t, 0.3 * k, pan, 0.14);
        this.hat(t, 0.15 * k, pan, 0.12, 'pred');
        if (kill) this.gong('pred', base - 12, t + 0.02, 0.35 * k, pp, 1.2);
        return;
      case 'swell':
        this.noiseHit(t, { type: 'lowpass', freq: 200, q: 3, gain: 0.25 * k, dur: 0.35, pan, layer: 'pred', attack: 0.15, sweep: 4000 });
        this.fmNote('pred', base - 12, t, 0.25 * k, pp, { ratio: 1.5, idx: kill ? 6 : 3, decay: kill ? 1.6 : 0.6, attack: 0.02, idxDecay: 0.3 });
        if (kill) this.fmNote('pred', base - 24, t + 0.1, 0.25 * k, pp, { ratio: 1, idx: 3, decay: 2, attack: 0.05, idxDecay: 0.6 });
        return;
    }
  }

  // ---- held voices --------------------------------------------------------
  padMidi(w) {
    const n = this.scale.length;
    const d = w.key + 2 * w.voiceIdx + (w.size < 0.75 ? n : 0);
    if (w.state === 'R') return w.escape ? this.deg(d, 3) - 1 : this.deg(d + 1, 3);
    return this.deg(d, 3);
  }

  makePad(w) {
    const ctx = this.ctx, c = PADS[this.style.pad];
    const g = ctx.createGain(); g.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = c.q; lp.frequency.value = c.cut[1];
    const p = ctx.createStereoPanner();
    lp.connect(g).connect(p).connect(this.bus.pad);
    let inp = lp, pre = null;
    if (c.fold) {
      pre = ctx.createGain(); pre.gain.value = 0.25;
      pre.connect(this.shaper(FOLD, '2x')).connect(lp);
      inp = pre;
    }
    const f = mtof(this.padMidi(w));
    const o1 = ctx.createOscillator(); this.setType(o1, c.o1); o1.frequency.value = f; o1.detune.value = c.c1 || 0;
    const o2 = ctx.createOscillator(); this.setType(o2, c.o2); o2.frequency.value = f * c.r2 + (c.hz2 || 0); o2.detune.value = c.c2 || 0;
    const l2 = ctx.createGain(); l2.gain.value = c.l2;
    o1.connect(inp);
    o2.connect(l2).connect(c.fold ? lp : inp);
    const oscs = [o1, o2];
    let mo = null, mg = null, vg = null;
    if (c.mod) {
      mo = ctx.createOscillator(); mo.frequency.value = f * c.mod;
      mg = ctx.createGain(); mg.gain.value = 0;
      mo.connect(mg); mg.connect(o1.frequency); mg.connect(o2.frequency);
      oscs.push(mo);
    }
    if (c.vib) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 4.8 + Math.random();
      vg = ctx.createGain(); vg.gain.value = f * c.vib;
      lfo.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency);
      oscs.push(lfo);
    }
    oscs.forEach((o) => o.start());
    return { c, g, lp, p, pre, o1, o2, mo, mg, vg, oscs, f, midi: -1, wob: Math.random() * 6, drift: 0 };
  }

  killPad(v, now) {
    v.g.gain.cancelScheduledValues(now);
    v.g.gain.setTargetAtTime(0, now, 0.15);
    v.oscs.forEach((o) => o.stop(now + 1.2));
    if (this.midi && v.midi >= 0) this.midi.off(1, v.midi);
    if (v.dm != null) { this.padNote(v.dm, false); v.dm = null; }
  }

  makeDrone() {
    const ctx = this.ctx, c = DRONES[this.style.hunter];
    const g = ctx.createGain(); g.gain.value = 0;
    const pulse = ctx.createGain(); pulse.gain.value = 0.55;
    const filt = ctx.createBiquadFilter(); filt.type = c.ftype; filt.Q.value = c.q; filt.frequency.value = c.cut[0];
    const pn = ctx.createStereoPanner();
    const drive = ctx.createGain(); drive.gain.value = 0.5;
    if (c.sat) drive.connect(this.shaper(SAT)).connect(filt);
    else drive.connect(filt);
    filt.connect(pulse).connect(g).connect(pn).connect(this.bus.pred);
    const base = this.deg(0, 2);
    const oscs = [], specs = [];
    let vg = null;
    if (c.vib) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
      vg = ctx.createGain(); vg.gain.value = mtof(base) * c.vib;
      lfo.connect(vg); lfo.start();
      oscs.push(lfo);
    }
    for (const [type, semi, cents, lvl, hz = 0] of c.oscs) {
      const o = ctx.createOscillator(); this.setType(o, type);
      o.frequency.value = mtof(base + semi) + hz; o.detune.value = cents;
      const og = ctx.createGain(); og.gain.value = lvl;
      o.connect(og).connect(drive);
      if (vg) vg.connect(o.frequency);
      o.start();
      oscs.push(o);
      specs.push({ o, semi, hz });
    }
    return { c, g, pulse, filt, pn, drive, oscs, specs, sh: 0, rand: 0 };
  }

  killDrone(v, now) {
    v.g.gain.cancelScheduledValues(now);
    v.g.gain.setTargetAtTime(0, now, 0.2);
    v.oscs.forEach((o) => o.stop(now + 1.5));
  }

  sync(sim, dt) {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    this.pumpBudget = Math.min(3, this.pumpBudget + dt * 12);
    let live = 0;
    for (const w of sim.worms) if (!w.dead && !w.dauer) live++;
    this.nWorms = live;
    const norm = this.norm();

    const seen = new Set();
    for (const w of sim.worms) {
      if (w.dauer || w.riding) continue; // a dauer is sealed and silent
      seen.add(w.id);
      let v = this.pads.get(w.id);
      if (!v) { v = this.makePad(w); this.pads.set(w.id, v); }
      const c = v.c, rev = w.state === 'R';
      const m = this.padMidi(w);
      if (m !== v.midi) {
        const f = mtof(m), gl = c.glide ? (rev ? Math.min(0.04, c.glide) : c.glide) : 0;
        const set = (param, val) => (gl ? param.setTargetAtTime(val, now, gl) : param.setValueAtTime(val, now));
        set(v.o1.frequency, f);
        set(v.o2.frequency, f * c.r2 + (c.hz2 || 0));
        if (v.mo) set(v.mo.frequency, f * c.mod);
        if (v.vg) v.vg.gain.setTargetAtTime(f * c.vib, now, 0.05);
        v.f = f;
        if (this.midi) {
          if (v.midi >= 0) this.midi.off(1, v.midi);
          this.midi.on(1, m, 0.55);
        }
        v.midi = m;
      }
      if (this.dg.pad) {                           // the pad dongle holds one note per worm instead
        const want = w.dead || w.state === 'X' ? null : m;
        if (v.dm !== want) { if (v.dm != null) this.padNote(v.dm, false); if (want != null) this.padNote(want, true); v.dm = want; }
      }
      v.drift = clamp(v.drift * (1 - dt * 0.2) + (Math.random() - 0.5) * dt * 14, -8, 8);
      v.wob += dt * 5.5;
      v.o1.detune.setTargetAtTime((c.c1 || 0) + v.drift * (c.drift ?? 1) + w.threat * 38 * Math.sin(v.wob), now, 0.05);
      const wave = Math.abs(Math.sin(w.phase));
      const si = rev ? (w.escape ? 3 : 2) : w.dwell ? 0 : 1;
      if (v.pre) {
        const fold = (w.dwell ? 0.2 : 0.29) + 0.2 * wave + (rev ? (w.escape ? 0.42 : 0.26) : 0) + 0.18 * w.threat;
        v.pre.gain.setTargetAtTime(fold, now, 0.05);
      }
      if (v.mg) v.mg.gain.setTargetAtTime((c.idx[si] * (0.6 + 0.7 * wave) + w.threat) * v.f, now, 0.05);
      let gain = c.gain * this.trim('pad:' + this.style.pad) * Math.pow(w.size, 0.7) * norm * this.spot(w);
      gain *= 1 - 0.55 * w.threat;
      gain *= 0.72 + 0.28 * wave;
      if (w.state === 'X') gain *= 0.15;
      if (w.dead || this.dg.pad) gain = 0;
      v.g.gain.setTargetAtTime(gain, now, w.dead ? 0.5 : 0.06);
      v.lp.frequency.setTargetAtTime(c.cut[si] * (0.8 + 0.4 * wave), now, 0.12);
      v.p.pan.setTargetAtTime(this.pan(w.pts[NPTS >> 1].x), now, 0.1);
    }
    for (const [id, v] of this.pads) {
      if (seen.has(id)) continue;
      this.killPad(v, now);
      this.pads.delete(id);
      this.tm.delete(id);
    }

    const pseen = new Set();
    let grown = 0;
    for (const p of sim.preds) if (!p.dead && p.adult) grown++;
    const crowdGain = 1 / Math.sqrt(Math.max(1, grown / 2));   // more hunters, each a little quieter
    for (const p of sim.preds) {
      pseen.add(p.id);
      let v = this.drones.get(p.id);
      if (!v) { v = this.makeDrone(); this.drones.set(p.id, v); }
      // a young hunter drones an octave up, and softly
      const young = !p.adult, c = v.c, base = this.deg(0, young ? 3 : 2), bend = p.state === 'R' ? -2 : 0;
      for (const s of v.specs) s.o.frequency.setTargetAtTime(mtof(base + s.semi + bend) + s.hz, now, 0.2);
      const feeding = p.state === 'FEED';
      v.sh += dt;
      if (v.sh > 0.9) { v.sh = 0; v.rand = Math.random() * 2 - 1; }
      v.filt.frequency.setTargetAtTime(Math.max(80, c.cut[0] + c.cut[1] * p.hunt + (feeding ? c.cut[2] : 0) + (c.sh || 0) * v.rand), now, 0.35);
      if (c.sat) v.drive.gain.setTargetAtTime(0.45 + 1.6 * p.hunt + (feeding ? 0.8 : 0), now, 0.3);
      v.g.gain.setTargetAtTime(p.dead ? 0 : c.gain * this.trim('hunter:' + this.style.hunter) * crowdGain * (young ? 0.35 : 1) * (0.45 + 0.55 * p.hunt + (feeding ? 0.3 : 0)), now, 0.3);
      v.pn.pan.setTargetAtTime(this.pan(p.head.x), now, 0.1);
    }
    for (const [id, v] of this.drones) {
      if (pseen.has(id)) continue;
      this.killDrone(v, now);
      this.drones.delete(id);
    }
  }

  retune() {
    for (const v of this.pads.values()) v.midi = -1;
  }

  // A short phrase that shows off the current voicing.
  preview() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.q(1), g = this.grid, s = this.style;
    const bassDeg = [0, this.fifth, 0, this.fifth, 1, this.fifth, 0, this.fifth];
    bassDeg.forEach((d, i) => { const m = this.deg(d, 2), ti = t + i * 2 * g; this.play('bass', m, 0.68, 0.25, ti, () => this.bassVoice(m, ti, 0.17, (i % 2 ? 0.2 : -0.2), {})); });
    this.percHit('hat', t + g, 1, 0.4);
    this.percHit('tick', t + 3 * g, 1, -0.4);
    this.percHit('shaker', t + 5 * g, 1, 0.3);
    this.percHit('knock', t + 7 * g, 1, -0.3);
    this.percHit('hat', t + 9 * g, 1, 0.4);
    this.percHit('tick', t + 11 * g, 1, -0.4);
    [0, 2, 4, 2, 4, 7].forEach((d, i) => { const m = this.deg(d, 4), ti = t + 4 * g + i * g; this.play('egg', m, 0.6, 0.3, ti, () => this.mel(s.twitch, 'egg', m, ti, 0.2, -0.25)); });
    { const m = this.deg(4, 4), ti = t + 2 * g; this.play('pad', m, 0.5, 1, ti, () => this.mel(s.mel, 'pad', m, ti, 0.12, 0.3, 1.2)); }
    { const m = this.deg(7, 5), ti = t + 12 * g; this.play('egg', m, 0.9, 1.5, ti, () => this.mel(s.egg, 'egg', m, ti, 0.28, 0.25)); }
    for (let i = 0; i < 8; i++) this.pumpVoice(this.deg([0, 2, 4, 1, 3, 4, 2, 5][i], 5), t + 8 * g + i * g * 0.5, 0.05, 0);
  }

  // ---- events -------------------------------------------------------------
  handle(e) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const w = e.w, n = this.scale.length, s = this.style;
    const x = w ? w.pts[NPTS >> 1].x : 0;
    const pan = this.pan(x), spot = this.spot(w), norm = this.norm();

    switch (e.type) {
      case 'wave': {
        if (w.pred) return;
        const small = w.size < 0.75;
        const oct = small ? 4 : 2;
        const d = w.key + (e.side === 'D' ? 0 : this.fifth);
        let midi;
        if (e.rev) midi = w.escape ? this.deg(d, oct) - 1 : this.deg(d + 1, oct);
        else midi = this.deg(d, oct);
        const gain = (small ? 0.085 : 0.17) * (w.dwell ? 0.6 : 1) * (w.dauer ? 0.35 : 1) * norm * spot;
        const t = this.q();
        this.play('bass', midi, gain * 4, 0.25, t, () => this.bassVoice(midi, t, gain, pan, { small, rev: e.rev, dwell: w.dwell }));
        this.midiNote(2, midi, gain * 4, 0.25, t);
        this.mark(1, w.hue, small ? 0.5 : 1, e.side === 'D' ? 0 : 1);
        break;
      }
      case 'state': {
        if (w.pred) return;
        if (e.to === 'R') this.mark(0, e.escape ? 0 : 320, 1, 1);
        else if (e.to === 'T') this.mark(0, 50, 0.8, 2);
        else if (e.to === 'F' && e.from !== 'P') this.mark(0, 170, 0.6, 0);
        if (e.to === 'T') {
          const t = this.q(), up = w.turnSide > 0 ? 1 : -1;
          const d = w.key + 2 * w.voiceIdx;
          const m1 = this.deg(d - up * 2, 5), m2 = this.deg(d, 5), t2 = t + this.grid;
          this.play('pad', m1, 0.3 * spot, 0.3, t, () => this.mel(s.mel, 'pad', m1, t, 0.05 * spot, pan, 0.6));
          this.play('pad', m2, 0.35 * spot, 0.5, t2, () => this.mel(s.mel, 'pad', m2, t2, 0.06 * spot, pan, 1));
        }
        break;
      }
      case 'sense': {
        const t = this.q();
        const role = { AWC: 'shaker', AWA: 'tick', touch: 'hat', nose: 'knock' }[e.n];
        if (!role) return;
        this.percHit(role, t, spot, pan, w.key);
        this.midiNote(10, { shaker: 70, tick: 76, hat: 42, knock: 37 }[role], 0.5, 0.05, t);
        this.mark(2, w.hue, 0.7, { shaker: 0, tick: 1, hat: 2, knock: 3 }[role]);
        break;
      }
      case 'pump': {
        if (!w.onFood || this.pumpBudget < 1) return;
        this.pumpBudget -= 1;
        let reg = this.tm.get(w.id);
        if (!reg) {
          reg = { i: 0, steps: Array.from({ length: 8 }, () => Math.floor(Math.random() * (n + 2))) };
          this.tm.set(w.id, reg);
        }
        const k = reg.i++ % 8;
        if (Math.random() < 0.06) reg.steps[k] = Math.floor(Math.random() * (n + 2));
        this.pumpVoice(this.deg(w.key + reg.steps[k], w.size < 0.75 ? 6 : 5), this.ctx.currentTime + 0.01, 0.05 * w.size * spot, pan);
        break;
      }
      case 'twitch': {
        const pat = [0, 2, 4, 7, 4, 2, 5, 3];
        for (let j = 0; j < 3; j++) {
          const m = this.deg(w.key + pat[(e.step * 3 + j) % pat.length], 4), t = this.q(j);
          this.play('egg', m, 0.6 * spot, 0.3, t, () => this.mel(s.twitch, 'egg', m, t, 0.2 * spot, pan));
          this.midiNote(3, m, 0.6, 0.3, t);
        }
        this.mark(3, 44, 0.6, 0);
        break;
      }
      case 'egg': {
        const m = this.deg(w.key + [4, 7, 9, 11][Math.floor(Math.random() * 4)], 5), t = this.q();
        this.play('egg', m, 0.9 * spot, 1.5, t, () => this.mel(s.egg, 'egg', m, t, 0.28 * spot, pan));
        this.midiNote(3, m, 0.9, 1.5, t);
        this.mark(3, 44, 1, 1);
        break;
      }
      case 'eggPhase': {
        if (e.on) { const m = this.deg(w.key, 3), t = this.q(); this.play('egg', m, 0.5 * spot, 0.6, t, () => this.mel(s.twitch, 'egg', m, t, 0.2 * spot, pan)); }
        break;
      }
      case 'food': {
        { const m = this.deg(e.key, 5), t = this.q(); this.play('pad', m, 0.35 * spot * norm, 0.6, t, () => this.mel(s.mel, 'pad', m, t, 0.06 * spot * norm, pan, 1.3)); }
        break;
      }
      case 'patch': {
        const t = this.q(), p = this.pan(e.patch.x);
        const a = this.deg(e.patch.key, 3), b = this.deg(e.patch.key + this.fifth, 3), tb = t + this.grid * 2;
        this.play('pad', a, 0.5, 2, t, () => this.mel(s.mel, 'pad', a, t, 0.12, p, 4));
        this.play('pad', b, 0.4, 2, tb, () => this.mel(s.mel, 'pad', b, tb, 0.08, p, 4));
        break;
      }
      case 'bite': {
        const t = this.ctx.currentTime + 0.015;
        const base = this.deg(0, 3);
        this.play('pred', base, 0.9, e.kill ? 1 : 0.4, t, () => this.biteVoice(e.kill, t, pan, this.pan(e.p.head.x)));
        if (e.kill && this.dg.pred) this.play('pred', base - 12, 0.9, 1.4, t + 0.04, () => {});
        this.midiNote(10, 38, 0.9, 0.1, t);
        this.midiNote(4, this.deg(0, 3), 0.8, e.kill ? 1 : 0.4, t);
        if (e.kill) {
          // the lost voice falls away
          const g = this.voice('pad', pan);
          const o = this.osc('triangle', mtof(this.padMidi(w) + 12), t, 1.6, g);
          o.frequency.exponentialRampToValueAtTime(mtof(this.padMidi(w) - 12), t + 1.2);
          this.env(g, t, 0.08, 0.01, 0.9);
        }
        this.mark(4, 4, 1, e.kill ? 1 : 0);
        break;
      }
      case 'predPump': {
        const v = this.drones.get(w.id);
        if (!v) return;
        const t = this.ctx.currentTime + 0.01;
        v.pulse.gain.cancelScheduledValues(t);
        v.pulse.gain.setTargetAtTime(1.2, t, 0.008);
        v.pulse.gain.setTargetAtTime(0.45, t + 0.05, 0.11);
        if (w.hunt > 0.25 || w.state === 'FEED') this.mark(4, 24, 0.3 + 0.4 * w.hunt, 2);
        break;
      }
      case 'trap': {
        const t = this.ctx.currentTime + 0.02;
        if (e.kind === 'caught') {
          const ctx = this.ctx, f = mtof(this.deg(w.key + 2 * w.voiceIdx, 4));
          const g = this.voice('pad', pan);
          const pre = ctx.createGain();
          pre.gain.setValueAtTime(0.2, t);
          pre.gain.linearRampToValueAtTime(0.8, t + 22);
          pre.connect(this.shaper(FOLD)).connect(g);
          const o1 = this.osc('sine', f, t, 30, pre);
          const o2g = ctx.createGain(); o2g.gain.value = 0.3; o2g.connect(pre);
          const o2 = this.osc('sine', f * 1.498, t, 30, o2g);
          const lfo = ctx.createOscillator(), lg = ctx.createGain();
          lfo.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + 20);
          lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
          lfo.start(t); lfo.stop(t + 30);
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.1 * spot, t + 0.4);
          g.gain.setTargetAtTime(0, t + 0.4, 8);
          this.holds.set(w.id, g);
          this.percHit('tick', t, 1.4, pan, w.key);
          this.mark(2, 275, 1, 3);
        } else if (e.kind === 'escape') {
          for (let j = 0; j < 3; j++) this.percHit('hat', this.q(j), 1 - j * 0.25, pan);
        } else {
          const g = this.holds.get(w.id);
          if (g) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, e.kind === 'consumed' ? 1.2 : 0.15); this.holds.delete(w.id); }
          if (e.kind === 'consumed') {
            const g2 = this.voice('pred', pan);
            const o = this.osc('sine', 120, t, 2, g2);
            o.frequency.exponentialRampToValueAtTime(40, t + 1.2);
            this.env(g2, t, 0.25, 0.005, 1);
          }
        }
        break;
      }
      case 'hatch': {
        for (let j = 0; j < 3; j++) this.mel(s.mel, 'egg', this.deg(w.key + j * 2, 6), this.q(j), 0.06, pan, 0.4);
        this.mark(3, 140, 0.8, 2);
        break;
      }
      // ---- the fruit's life cycle
      case 'dauer': {
        const t = this.q();
        this.mel(s.mel, 'pad', this.deg(w.key + 4, 4), t, 0.06, pan, 1.2);
        this.mel(s.mel, 'pad', this.deg(w.key, 3), t + this.grid * 3, 0.06, pan, 2.5);
        this.mark(0, 200, 0.6, 0);
        break;
      }
      case 'recover': {
        for (let j = 0; j < 3; j++) this.mel(s.mel, 'pad', this.deg(w.key + j * 2, 4), this.q(j * 2), 0.06, pan, 0.8);
        this.mark(0, 200, 0.9, 1);
        break;
      }
      case 'nictate': {
        this.mel(s.twitch, 'egg', this.deg(w.key + 7, 5), this.q(), 0.09, pan);
        break;
      }
      case 'sway': {
        const d = w.key + [0, 2, 4, 2][e.k % 4];
        this.mel(s.mel, 'egg', this.deg(d, 6), this.q(), 0.025, pan, 0.6);
        break;
      }
      case 'carrier': {
        const p = this.pan(e.c.pos.x);
        this.mel(s.egg, 'pad', this.deg(0, 2), this.q(), 0.22, p, 3);
        this.noiseHit(this.ctx.currentTime + 0.02, { type: 'bandpass', freq: 400, q: 0.8, gain: 0.08, dur: 1.2, attack: 0.6, sweep: 1600, pan: p, layer: 'pred' });
        break;
      }
      case 'step': {
        // fourteen legs on the skin: the isopod brings a beat
        this.percHit(e.k % 2 ? 'knock' : 'tick', this.q(), 0.45, this.pan(e.x), 0);
        this.mark(4, 200, 0.4, 2);
        break;
      }
      case 'board': {
        this.mel(s.egg, 'egg', this.deg(w.key + 7, 5), this.q(), 0.24, pan);
        this.mark(3, 200, 1, 1);
        break;
      }
      case 'carrierGone': {
        if (e.riders) this.mel(s.egg, 'pad', this.deg(this.fifth, 2), this.q(), 0.2, 0, 3);
        break;
      }
      case 'newFruit': {
        // a fresh home, a fifth higher, in a room its own size
        if (!e.first) { this.shift = ((this.shift + 7 + 6) % 12) - 6; this.retune(); }
        if (e.hab) this.setRoom(e.hab.room);
        const t = this.q(2);
        this.mel(s.egg, 'pad', this.deg(0, 3), t, 0.2, -0.3, 4);
        this.mel(s.egg, 'pad', this.deg(this.fifth, 3), t + this.grid * 2, 0.16, 0.3, 4);
        this.mel(s.egg, 'egg', this.deg(7, 5), t + this.grid * 4, 0.2, 0, 1);
        break;
      }
      case 'death': {
        if (e.cause !== 'age' || w.pred) return;
        const t = this.q(), d = w.key + 2 * w.voiceIdx;
        this.mel(s.mel, 'pad', this.deg(d + 1, 4), t, 0.08, pan, 2);
        this.mel(s.mel, 'pad', this.deg(d - 1, 4), t + this.grid * 3, 0.07, pan, 3.5);
        break;
      }
    }
  }
}
