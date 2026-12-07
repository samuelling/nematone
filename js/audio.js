// Nematone — the sound, voiced like a modular synth rack.
//
//   pad      complex oscillator per worm: triangle into a wavefolder, then a
//            resonant low-pass. The body wave turns the fold knob. Pitch is the
//            worm's seat in the chord of the last lawn it fed on, with glide.
//   bass     low-pass-gate plucks ("Buchla bongos"), one per half body-wave
//   perc     sensory neurons as pinged filters, noise bursts and metal hats
//   pump     pharyngeal pumping clocks a little looping random sequence per
//            worm (a shift register that slowly mutates)
//   egg      HSN active phase: plucked strings on vulval twitches, a struck
//            modal resonator for each egg
//   pred     Pristionchus: driven saws through a resonant filter, pulsed by
//            its pharynx; a filter zap on a bite
//   fx       wobbling tape-style echo with saturation in the loop, plate reverb

import { R, NPTS } from './sim.js';

export const MOODS = {
  tide: { name: 'Tidepool', hint: 'Dorian in D. Cool, open, a little wistful.', root: 2, scale: [0, 2, 3, 5, 7, 9, 10] },
  day: { name: 'Daybreak', hint: 'Lydian in F. Bright and weightless.', root: 5, scale: [0, 2, 4, 6, 7, 9, 11] },
  ember: { name: 'Ember', hint: 'Phrygian in E. Dark, close, uneasy.', root: 4, scale: [0, 1, 3, 5, 7, 8, 10] },
  lantern: { name: 'Lantern', hint: 'Pentatonic in A. Nothing can clash.', root: 9, scale: [0, 3, 5, 7, 10] },
};

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const MAKEUP = 1.5; // the mix is built quiet; saturation and a compressor follow

export const LAYERS = [
  { id: 'pad', name: 'Chord voices', level: 0.8, rev: 0.42, del: 0.1 },
  { id: 'bass', name: 'Body-wave bass', level: 0.8, rev: 0.12, del: 0.14 },
  { id: 'perc', name: 'Sensory percussion', level: 0.7, rev: 0.18, del: 0.28 },
  { id: 'pump', name: 'Pharynx sequence', level: 0.5, rev: 0.25, del: 0.3 },
  { id: 'egg', name: 'Egg-laying strings', level: 0.85, rev: 0.5, del: 0.4 },
  { id: 'pred', name: 'Hunters', level: 0.8, rev: 0.2, del: 0.08 },
];

// wavefolder: drive it harder and the wave folds back on itself
const FOLD = (() => {
  const n = 4096, c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = Math.sin(2 * Math.PI * ((i / (n - 1)) * 2 - 1));
  return c;
})();
const SAT = (() => {
  const n = 2048, c = new Float32Array(n), k = Math.tanh(1.6);
  for (let i = 0; i < n; i++) c[i] = Math.tanh(1.6 * ((i / (n - 1)) * 2 - 1)) / k;
  return c;
})();

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.mood = 'tide';
    this.bpm = 96;
    this.quant = true;
    this.master = 0.8;
    this.levels = Object.fromEntries(LAYERS.map((l) => [l.id, l.level]));
    this.pads = new Map();
    this.drones = new Map();
    this.holds = new Map();
    this.tm = new Map();       // per-worm looping random sequences
    this.strings = new Map();  // plucked-string buffers by note
    this.focusId = -1;
    this.mark = () => {};
    this.midi = null;
    this.pumpBudget = 0;
    this.nWorms = 1;
  }

  get scale() { return MOODS[this.mood].scale; }
  get root() { return MOODS[this.mood].root; }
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

    this.out = ctx.createGain();
    this.out.gain.value = this.master * MAKEUP;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
    comp.attack.value = 0.006; comp.release.value = 0.2;
    this.out.connect(this.shaper(SAT, '2x')).connect(comp).connect(ctx.destination);

    // plate-ish reverb
    const len = Math.floor(ctx.sampleRate * 2.4);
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
    this.rev = ctx.createConvolver();
    this.rev.buffer = ir;
    const revOut = ctx.createGain();
    revOut.gain.value = 0.85;
    this.rev.connect(revOut).connect(this.out);

    // tape echo: filtered, saturated feedback and a slow wow on the delay time
    this.delay = ctx.createDelay(2);
    this.delay.delayTime.value = this.grid * 3;
    const wow = ctx.createOscillator(), wowG = ctx.createGain();
    wow.frequency.value = 0.31; wowG.gain.value = 0.0013;
    wow.connect(wowG).connect(this.delay.delayTime);
    wow.start();
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 210;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2300;
    const fb = ctx.createGain(); fb.gain.value = 0.47;
    this.delay.connect(hp).connect(lp).connect(this.shaper(SAT)).connect(fb).connect(this.delay);
    const wet = ctx.createGain(); wet.gain.value = 0.9;
    lp.connect(wet).connect(this.out);

    this.bus = {};
    for (const l of LAYERS) {
      const g = ctx.createGain();
      g.gain.value = this.levels[l.id];
      g.connect(this.out);
      const r = ctx.createGain(); r.gain.value = l.rev; g.connect(r).connect(this.rev);
      const d = ctx.createGain(); d.gain.value = l.del; g.connect(d).connect(this.delay);
      this.bus[l.id] = g;
    }

    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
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
    if (this.delay) this.delay.delayTime.setTargetAtTime(this.grid * 3, this.ctx.currentTime, 0.3);
  }

  // next clock tick (or now, if the clock is off)
  q(extra = 0) {
    const now = this.ctx.currentTime + 0.02;
    if (!this.quant) return now + extra * this.grid;
    const g = this.grid;
    return Math.ceil((now - this.t0) / g) * g + this.t0 + extra * g;
  }

  pan(x) { return clamp((x / R) * 0.85, -1, 1); }
  spot(w) { return this.focusId < 0 ? 1 : w && w.id === this.focusId ? 1.7 : 0.5; }
  norm() { return 1 / Math.sqrt(Math.max(1, this.nWorms / 4)); }

  // ---- modules -----------------------------------------------------------
  voice(layer, pan) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 0;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(this.bus[layer]);
    return g;
  }

  osc(type, freq, t, dur, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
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

  // Low-pass gate: folded triangle whose brightness and loudness fall together.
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

  // A pinged resonant filter is a damped sine; a click gives it the knock.
  ping(layer, freq, t, gain, pan, decay = 0.12, click = 0.5) {
    const dur = decay * 2 + 0.1;
    const g = this.voice(layer, pan);
    const o = this.osc('sine', freq * 1.03, t, dur, g);
    o.frequency.setTargetAtTime(freq, t, 0.004);
    this.env(g, t, gain, 0.001, decay);
    if (click) this.noiseHit(t, { type: 'bandpass', freq: Math.min(9000, freq * 2), q: 1.5, gain: gain * click, dur: 0.008, pan, layer });
  }

  noiseHit(t, { type = 'bandpass', freq = 4000, q = 1, gain = 0.2, dur = 0.05, pan = 0, layer = 'perc', sweep = 0 }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweep) { f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(sweep, t + dur * 1.5); }
    const g = this.voice(layer, pan);
    src.connect(f).connect(g);
    src.start(t, Math.random() * 0.8);
    src.stop(t + dur * 2 + 0.3);
    this.env(g, t, gain, 0.002, dur);
  }

  // six detuned squares through a high-pass: the classic analogue metal hat
  hat(t, gain, pan, dur = 0.04) {
    const ctx = this.ctx;
    const g = this.voice('perc', pan);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6800; hp.Q.value = 0.8;
    const mix = ctx.createGain(); mix.gain.value = 0.5;
    mix.connect(hp).connect(g);
    for (const f of [410.6, 608.8, 739.2, 1045.4, 1080, 1600]) this.osc('square', f, t, dur * 2 + 0.2, mix);
    this.env(g, t, gain, 0.001, dur);
  }

  snare(t, gain, pan) {
    this.noiseHit(t, { type: 'bandpass', freq: 2100, q: 0.7, gain, dur: 0.15, pan });
    this.noiseHit(t, { type: 'highpass', freq: 5200, q: 0.5, gain: gain * 0.5, dur: 0.09, pan });
    const g = this.voice('perc', pan);
    const o = this.osc('triangle', 240, t, 0.3, g);
    o.frequency.setTargetAtTime(150, t, 0.025);
    this.env(g, t, gain * 0.9, 0.001, 0.1);
    this.midiNote(10, 38, gain * 3, 0.1, t);
  }

  // Plucked string (Karplus-Strong), rendered once per note and replayed.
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

  pluckString(midi, t, gain, pan) {
    const b = this.string(midi);
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = b.rate;
    const g = this.voice('egg', pan);
    src.connect(g);
    g.gain.setValueAtTime(gain, t);
    src.start(t);
    this.midiNote(3, midi, gain * 5, 0.3, t);
  }

  // Struck modal resonator: a few inharmonic partials, each ringing its own length.
  modal(midi, t, gain, pan) {
    const f = mtof(midi), ctx = this.ctx;
    const g = this.voice('egg', pan);
    g.gain.setValueAtTime(1, t);
    const modes = [[1, 1, 3.4], [2.756, 0.5, 1.8], [5.404, 0.26, 1.0], [8.933, 0.12, 0.5]];
    for (const [ratio, amp, dec] of modes) {
      if (f * ratio > 12000) continue;
      const mg = ctx.createGain();
      mg.connect(g);
      this.osc('sine', f * ratio, t, dec * 2 + 0.2, mg);
      this.env(mg, t, gain * amp, 0.001, dec);
    }
    this.noiseHit(t, { type: 'bandpass', freq: Math.min(8000, f * 3), q: 1, gain: gain * 0.5, dur: 0.012, pan, layer: 'egg' });
    this.midiNote(3, midi, gain * 6, 1.5, t);
  }

  // Filter zap: oscillator and resonant filter falling together.
  zap(midi, t, gain, pan, dur = 0.4, span = 6) {
    const ctx = this.ctx, f = mtof(midi);
    const g = this.voice('pred', pan);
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
    this.midiNote(4, midi, 0.8, dur, t);
  }

  midiNote(ch, note, vel, dur, t) {
    if (this.midi) this.midi.note(ch, note, clamp(vel, 0.05, 1), dur, (t - this.ctx.currentTime) * 1000);
  }

  // ---- continuous voices --------------------------------------------------
  padMidi(w) {
    const n = this.scale.length;
    const d = w.key + 2 * w.voiceIdx + (w.size < 0.75 ? n : 0);
    if (w.state === 'R') return w.escape ? this.deg(d, 3) - 1 : this.deg(d + 1, 3);
    return this.deg(d, 3);
  }

  sync(sim, dt) {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    this.pumpBudget = Math.min(3, this.pumpBudget + dt * 12);
    let live = 0;
    for (const w of sim.worms) if (!w.dead) live++;
    this.nWorms = live;
    const norm = this.norm();

    const seen = new Set();
    for (const w of sim.worms) {
      seen.add(w.id);
      let v = this.pads.get(w.id);
      if (!v) {
        const g = ctx.createGain(); g.gain.value = 0;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3.2; lp.frequency.value = 700;
        const p = ctx.createStereoPanner();
        lp.connect(g).connect(p).connect(this.bus.pad);
        const pre = ctx.createGain(); pre.gain.value = 0.25;
        pre.connect(this.shaper(FOLD, '2x')).connect(lp);
        const f = mtof(this.padMidi(w));
        const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f;
        const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f / 2;
        const sub = ctx.createGain(); sub.gain.value = 0.4;
        o1.connect(pre); o2.connect(sub).connect(lp);
        o1.start(); o2.start();
        v = { g, lp, p, pre, o1, o2, midi: -1, wob: Math.random() * 6, drift: 0 };
        this.pads.set(w.id, v);
      }
      const m = this.padMidi(w);
      if (m !== v.midi) {
        // slew: quick snap into a reversal, slower glide everywhere else
        const glide = w.state === 'R' ? 0.04 : 0.16;
        v.o1.frequency.setTargetAtTime(mtof(m), now, glide);
        v.o2.frequency.setTargetAtTime(mtof(m) / 2, now, glide);
        if (this.midi) {
          if (v.midi >= 0) this.midi.off(1, v.midi);
          this.midi.on(1, m, 0.55);
        }
        v.midi = m;
      }
      // oscillator drift, plus a wobble when a hunter is close
      v.drift = clamp(v.drift * (1 - dt * 0.2) + (Math.random() - 0.5) * dt * 14, -8, 8);
      v.wob += dt * 5.5;
      v.o1.detune.setTargetAtTime(v.drift + w.threat * 38 * Math.sin(v.wob), now, 0.05);
      const wave = Math.abs(Math.sin(w.phase));
      const rev = w.state === 'R';
      const fold = (w.dwell ? 0.2 : 0.29) + 0.2 * wave + (rev ? (w.escape ? 0.42 : 0.26) : 0) + 0.18 * w.threat;
      v.pre.gain.setTargetAtTime(fold, now, 0.05);
      let gain = 0.062 * Math.pow(w.size, 0.7) * norm * this.spot(w);
      gain *= 1 - 0.55 * w.threat;
      gain *= 0.72 + 0.28 * wave;
      if (w.state === 'X') gain *= 0.15;
      if (w.dead) gain = 0;
      v.g.gain.setTargetAtTime(gain, now, w.dead ? 0.5 : 0.06);
      const cut = rev ? (w.escape ? 3600 : 2600) : w.dwell ? 650 : 1700;
      v.lp.frequency.setTargetAtTime(cut * (0.8 + 0.4 * wave), now, 0.12);
      v.p.pan.setTargetAtTime(this.pan(w.pts[NPTS >> 1].x), now, 0.1);
    }
    for (const [id, v] of this.pads) {
      if (seen.has(id)) continue;
      v.g.gain.setTargetAtTime(0, now, 0.2);
      v.o1.stop(now + 1.5); v.o2.stop(now + 1.5);
      if (this.midi && v.midi >= 0) this.midi.off(1, v.midi);
      this.pads.delete(id);
      this.tm.delete(id);
    }

    // hunters
    const pseen = new Set();
    for (const p of sim.preds) {
      pseen.add(p.id);
      let v = this.drones.get(p.id);
      if (!v) {
        const g = ctx.createGain(); g.gain.value = 0;
        const pulse = ctx.createGain(); pulse.gain.value = 0.55;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6.5; lp.frequency.value = 220;
        const pn = ctx.createStereoPanner();
        const drive = ctx.createGain(); drive.gain.value = 0.5;
        drive.connect(this.shaper(SAT)).connect(lp).connect(pulse).connect(g).connect(pn).connect(this.bus.pred);
        const base = this.deg(0, 2);
        const mk = (type, m, det, lvl) => {
          const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(m); o.detune.value = det;
          const og = ctx.createGain(); og.gain.value = lvl;
          o.connect(og).connect(drive); o.start();
          return o;
        };
        v = {
          g, pulse, lp, pn, drive,
          oscs: [mk('sawtooth', base, -11, 1), mk('sawtooth', base + 12, 9, 0.5), mk('square', base, 3, 0.35)],
          offs: [0, 12, 0], sh: 0, rand: 0,
        };
        this.drones.set(p.id, v);
      }
      const base = this.deg(0, 2);
      const bend = p.state === 'R' ? -2 : 0;
      v.oscs.forEach((o, i) => o.frequency.setTargetAtTime(mtof(base + v.offs[i] + bend), now, 0.2));
      const feeding = p.state === 'FEED';
      // a slewed sample-and-hold keeps the filter restless
      v.sh += dt;
      if (v.sh > 0.9) { v.sh = 0; v.rand = Math.random() * 2 - 1; }
      v.lp.frequency.setTargetAtTime(Math.max(90, 200 + 1500 * p.hunt + (feeding ? 900 : 0) + 130 * v.rand), now, 0.35);
      v.drive.gain.setTargetAtTime(0.45 + 1.6 * p.hunt + (feeding ? 0.8 : 0), now, 0.3);
      v.g.gain.setTargetAtTime(0.085 * (0.45 + 0.55 * p.hunt + (feeding ? 0.3 : 0)), now, 0.3);
      v.pn.pan.setTargetAtTime(this.pan(p.head.x), now, 0.1);
    }
    for (const [id, v] of this.drones) {
      if (pseen.has(id)) continue;
      v.g.gain.setTargetAtTime(0, now, 0.3);
      v.oscs.forEach((o) => o.stop(now + 2));
      this.drones.delete(id);
    }
  }

  retune() {
    for (const v of this.pads.values()) v.midi = -1;
  }

  // ---- events -------------------------------------------------------------
  handle(e) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const w = e.w, n = this.scale.length;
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
        const gain = (small ? 0.085 : 0.17) * (w.dwell ? 0.6 : 1) * norm * spot;
        const t = this.q();
        this.bong('bass', midi, t, gain, pan, {
          decay: small ? 0.22 : 0.42,
          fold: e.rev ? 0.62 : w.dwell ? 0.26 : 0.38,
          bright: e.rev ? 1.7 : 1,
        });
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
          this.bong('pad', this.deg(d - up * 2, 5), t, 0.05 * spot, pan, { decay: 0.3, fold: 0.3 });
          this.bong('pad', this.deg(d, 5), t + this.grid, 0.06 * spot, pan, { decay: 0.5, fold: 0.42 });
        }
        break;
      }
      case 'sense': {
        const t = this.q();
        if (e.n === 'AWC') {
          this.noiseHit(t, { type: 'bandpass', freq: 7400, q: 3, gain: 0.24 * spot, dur: 0.06, pan, sweep: 5200 });
          this.noiseHit(t + this.grid * 0.5, { type: 'bandpass', freq: 6400, q: 3, gain: 0.13 * spot, dur: 0.045, pan });
          this.midiNote(10, 70, 0.5, 0.05, t);
          this.mark(2, w.hue, 0.6, 0);
        } else if (e.n === 'AWA') {
          this.ping('perc', mtof(this.deg(w.key + 4, 6)), t, 0.14 * spot, pan, 0.14, 0.4);
          this.midiNote(10, 76, 0.5, 0.05, t);
          this.mark(2, w.hue, 0.6, 1);
        } else if (e.n === 'touch') {
          this.hat(t, 0.3 * spot, pan);
          this.midiNote(10, 42, 0.5, 0.05, t);
          this.mark(2, w.hue, 0.7, 2);
        } else if (e.n === 'nose') {
          this.ping('perc', mtof(this.deg(w.key, 4)) * 1.5, t, 0.13 * spot, pan, 0.05, 0.8);
          this.midiNote(10, 37, 0.5, 0.05, t);
          this.mark(2, w.hue, 0.8, 3);
        }
        break;
      }
      case 'pump': {
        if (!w.onFood || this.pumpBudget < 1) return;
        this.pumpBudget -= 1;
        // each worm carries an 8-step loop of random notes that slowly rewrites itself
        let reg = this.tm.get(w.id);
        if (!reg) {
          reg = { i: 0, steps: Array.from({ length: 8 }, () => Math.floor(Math.random() * (n + 2))) };
          this.tm.set(w.id, reg);
        }
        const k = reg.i++ % 8;
        if (Math.random() < 0.06) reg.steps[k] = Math.floor(Math.random() * (n + 2));
        const t = this.ctx.currentTime + 0.01, f = mtof(this.deg(w.key + reg.steps[k], w.size < 0.75 ? 6 : 5));
        const ctx = this.ctx, g = this.voice('pump', pan);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 9;
        lp.frequency.setValueAtTime(Math.min(10000, f * 5), t);
        lp.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.05);
        lp.connect(g);
        this.osc('square', f, t, 0.25, lp);
        this.env(g, t, 0.05 * w.size * spot, 0.001, 0.05);
        break;
      }
      case 'twitch': {
        const pat = [0, 2, 4, 7, 4, 2, 5, 3];
        for (let j = 0; j < 3; j++) {
          const d = w.key + pat[(e.step * 3 + j) % pat.length];
          this.pluckString(this.deg(d, 4), this.q(j), 0.22 * spot, pan);
        }
        this.mark(3, 44, 0.6, 0);
        break;
      }
      case 'egg': {
        const d = w.key + [4, 7, 9, 11][Math.floor(Math.random() * 4)];
        this.modal(this.deg(d, 5), this.q(), 0.15 * spot, pan);
        this.mark(3, 44, 1, 1);
        break;
      }
      case 'eggPhase': {
        if (e.on) this.pluckString(this.deg(w.key, 3), this.q(), 0.22 * spot, pan);
        break;
      }
      case 'food': {
        this.bong('pad', this.deg(e.key, 5), this.q(), 0.06 * spot * norm, pan, { decay: 0.6, fold: 0.3 });
        break;
      }
      case 'patch': {
        const t = this.q(), p = this.pan(e.patch.x);
        this.bong('pad', this.deg(e.patch.key, 3), t, 0.12, p, { decay: 2.2, fold: 0.5 });
        this.bong('pad', this.deg(e.patch.key + this.fifth, 3), t + this.grid * 2, 0.08, p, { decay: 2.2, fold: 0.4 });
        break;
      }
      case 'bite': {
        const t = this.ctx.currentTime + 0.015;
        this.snare(t, 0.34, pan);
        const base = this.deg(0, 3), pp = this.pan(e.p.head.x);
        if (e.kill) {
          this.zap(base, t, 0.14, pp, 0.5, 8);
          this.zap(base - 12 + 6, t + 0.04, 0.14, pp, 1.2, 4);
          this.noiseHit(t, { type: 'lowpass', freq: 6000, q: 2, gain: 0.16, dur: 0.5, pan, layer: 'pred', sweep: 200 });
          // the lost voice falls away
          const g = this.voice('pad', pan);
          const o = this.osc('triangle', mtof(this.padMidi(w) + 12), t, 1.6, g);
          o.frequency.exponentialRampToValueAtTime(mtof(this.padMidi(w) - 12), t + 1.2);
          this.env(g, t, 0.08, 0.01, 0.9);
        } else {
          this.zap(base, t, 0.11, pp, 0.3, 6);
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
          // one held, slowly folding note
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
          this.ping('perc', 2400, t, 0.14, pan, 0.25, 0.8);
          this.mark(2, 275, 1, 3);
        } else if (e.kind === 'escape') {
          for (let j = 0; j < 3; j++) this.hat(this.q(j), 0.27 - j * 0.06, pan, 0.03);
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
        for (let j = 0; j < 3; j++) this.ping('egg', mtof(this.deg(w.key + j * 2, 6)), this.q(j), 0.06, pan, 0.16, 0.3);
        this.mark(3, 140, 0.8, 2);
        break;
      }
      case 'death': {
        if (e.cause !== 'age') return;
        const t = this.q(), d = w.key + 2 * w.voiceIdx;
        this.bong('pad', this.deg(d + 1, 4), t, 0.08, pan, { decay: 0.9, fold: 0.3 });
        this.bong('pad', this.deg(d - 1, 4), t + this.grid * 3, 0.07, pan, { decay: 1.6, fold: 0.22 });
        break;
      }
    }
  }
}
