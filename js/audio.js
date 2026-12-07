// Nematone — the sound. Every voice is driven by something a worm is doing.
//
//   pad      one sustained voice per worm; its note is the worm's seat in the
//            chord of the last lawn it fed on. Reversing bends it into tension.
//   bass     one pluck per half body-wave (dorsal = root, ventral = fifth)
//   perc     sensory neurons: AWC shaker, AWA woodblock, touch hats, ASH snare
//   pump     pharyngeal pumping as grains
//   egg      HSN active phase: kalimba motif on vulval twitches, a bell per egg
//   pred     Pristionchus: a low drone pulsed by its pharynx, brass on a bite

import { R, NPTS } from './sim.js';

export const MOODS = {
  tide: { name: 'Tidepool', hint: 'Dorian in D. Cool, open, a little wistful.', root: 2, scale: [0, 2, 3, 5, 7, 9, 10] },
  day: { name: 'Daybreak', hint: 'Lydian in F. Bright and weightless.', root: 5, scale: [0, 2, 4, 6, 7, 9, 11] },
  ember: { name: 'Ember', hint: 'Phrygian in E. Dark, close, uneasy.', root: 4, scale: [0, 1, 3, 5, 7, 8, 10] },
  lantern: { name: 'Lantern', hint: 'Pentatonic in A. Nothing can clash.', root: 9, scale: [0, 3, 5, 7, 10] },
};

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const MAKEUP = 1.9; // the mix is built quiet; the compressor after this catches peaks

export const LAYERS = [
  { id: 'pad', name: 'Chord voices', level: 0.8, rev: 0.55, del: 0 },
  { id: 'bass', name: 'Body-wave bass', level: 0.8, rev: 0.16, del: 0 },
  { id: 'perc', name: 'Sensory percussion', level: 0.7, rev: 0.22, del: 0.15 },
  { id: 'pump', name: 'Pharynx grains', level: 0.5, rev: 0.35, del: 0 },
  { id: 'egg', name: 'Egg-laying bells', level: 0.85, rev: 0.6, del: 0.35 },
  { id: 'pred', name: 'Hunters', level: 0.8, rev: 0.28, del: 0 },
];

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

  async start() {
    if (this.ctx) { await this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
    this.t0 = ctx.currentTime;

    this.out = ctx.createGain();
    this.out.gain.value = this.master * MAKEUP;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4;
    comp.attack.value = 0.006; comp.release.value = 0.22;
    this.out.connect(comp).connect(ctx.destination);

    // reverb: a generated impulse, darker as it decays
    const len = Math.floor(ctx.sampleRate * 3.4);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        const a = 0.75 - 0.6 * k;
        lp += a * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.pow(1 - k, 2.4) * (i < 400 ? i / 400 : 1);
      }
    }
    this.rev = ctx.createConvolver();
    this.rev.buffer = ir;
    const revOut = ctx.createGain();
    revOut.gain.value = 0.9;
    this.rev.connect(revOut).connect(this.out);

    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = this.grid * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.36;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2600;
    this.delay.connect(dlp).connect(fb).connect(this.delay);
    dlp.connect(this.out);

    this.bus = {};
    for (const l of LAYERS) {
      const g = ctx.createGain();
      g.gain.value = this.levels[l.id];
      g.connect(this.out);
      const r = ctx.createGain(); r.gain.value = l.rev; g.connect(r).connect(this.rev);
      if (l.del) { const d = ctx.createGain(); d.gain.value = l.del; g.connect(d).connect(this.delay); }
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
    if (this.delay) this.delay.delayTime.setTargetAtTime(this.grid * 3, this.ctx.currentTime, 0.2);
  }

  // next grid line (or now, if quantise is off)
  q(extra = 0) {
    const now = this.ctx.currentTime + 0.02;
    if (!this.quant) return now + extra * this.grid;
    const g = this.grid;
    return Math.ceil((now - this.t0) / g) * g + this.t0 + extra * g;
  }

  pan(x) { return clamp((x / R) * 0.85, -1, 1); }
  spot(w) { return this.focusId < 0 ? 1 : w && w.id === this.focusId ? 1.7 : 0.5; }
  norm() { return 1 / Math.sqrt(Math.max(1, this.nWorms / 4)); }

  // ---- small synth building blocks ---------------------------------------
  voice(layer, t, dur, pan) {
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

  pluck(midi, t, gain, pan, bright = 1) {
    const ctx = this.ctx, f = mtof(midi), dur = 0.9;
    const g = this.voice('bass', t, dur, pan);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(Math.min(9000, f * 7 * bright + 500), t);
    lp.frequency.setTargetAtTime(f * 1.6 + 120, t, 0.09);
    lp.connect(g);
    this.osc('sawtooth', f, t, dur, lp);
    const o2 = this.osc('triangle', f * 2, t, dur, lp, 4);
    void o2;
    this.env(g, t, gain, 0.004, 0.5);
    this.midiNote(2, midi, gain * 4, 0.25, t);
  }

  kalimba(midi, t, gain, pan) {
    const ctx = this.ctx, f = mtof(midi), dur = 1.4;
    const g = this.voice('egg', t, dur, pan);
    const car = this.osc('sine', f, t, dur, g);
    const mod = ctx.createOscillator(), mg = ctx.createGain();
    mod.frequency.value = f * 5.02;
    mg.gain.setValueAtTime(f * 2.2, t);
    mg.gain.setTargetAtTime(0, t, 0.035);
    mod.connect(mg).connect(car.frequency);
    mod.start(t); mod.stop(t + dur);
    this.env(g, t, gain, 0.003, 0.7);
    this.midiNote(3, midi, gain * 5, 0.3, t);
  }

  bell(midi, t, gain, pan) {
    const ctx = this.ctx, f = mtof(midi), dur = 5;
    const g = this.voice('egg', t, dur, pan);
    const car = this.osc('sine', f, t, dur, g);
    const mod = ctx.createOscillator(), mg = ctx.createGain();
    mod.frequency.value = f * 3.5;
    mg.gain.setValueAtTime(f * 1.6, t);
    mg.gain.setTargetAtTime(f * 0.12, t, 0.5);
    mod.connect(mg).connect(car.frequency);
    mod.start(t); mod.stop(t + dur);
    const g2 = ctx.createGain(); g2.gain.value = 0.25; g2.connect(g);
    this.osc('sine', f * 2.76, t, dur, g2);
    this.env(g, t, gain, 0.002, 3.6);
    this.midiNote(3, midi, gain * 6, 1.5, t);
  }

  blip(layer, midi, t, gain, pan, dur = 0.05, type = 'sine') {
    const g = this.voice(layer, t, dur + 0.2, pan);
    this.osc(type, mtof(midi), t, dur + 0.2, g);
    this.env(g, t, gain, 0.002, dur);
  }

  noiseHit(t, { type = 'bandpass', freq = 4000, q = 1, gain = 0.2, dur = 0.05, pan = 0, layer = 'perc' }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.voice(layer, t, dur, pan);
    src.connect(f).connect(g);
    src.start(t, Math.random() * 0.8);
    src.stop(t + dur * 2 + 0.3);
    this.env(g, t, gain, 0.002, dur);
  }

  snare(t, gain, pan) {
    this.noiseHit(t, { type: 'bandpass', freq: 1900, q: 0.6, gain, dur: 0.16, pan });
    this.noiseHit(t, { type: 'highpass', freq: 5000, q: 0.5, gain: gain * 0.5, dur: 0.1, pan });
    const g = this.voice('perc', t, 0.3, pan);
    const o = this.osc('triangle', 210, t, 0.3, g);
    o.frequency.setTargetAtTime(140, t, 0.03);
    this.env(g, t, gain * 0.9, 0.002, 0.11);
    this.midiNote(10, 38, gain * 3, 0.1, t);
  }

  stab(midis, t, gain, pan, dur = 0.7) {
    const ctx = this.ctx;
    const g = this.voice('pred', t, dur + 0.5, pan);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(260, t);
    lp.frequency.linearRampToValueAtTime(2600, t + 0.07);
    lp.frequency.setTargetAtTime(380, t + 0.07, dur / 3);
    lp.connect(g);
    for (const m of midis) {
      this.osc('sawtooth', mtof(m), t, dur + 0.5, lp, -7);
      this.osc('sawtooth', mtof(m), t, dur + 0.5, lp, 8);
      this.midiNote(4, m, 0.8, dur, t);
    }
    this.env(g, t, gain, 0.02, dur);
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
    this.pumpBudget = Math.min(3, this.pumpBudget + dt * 14);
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
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.8; lp.frequency.value = 700;
        const p = ctx.createStereoPanner();
        lp.connect(g).connect(p).connect(this.bus.pad);
        const f = mtof(this.padMidi(w));
        const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f; o1.detune.value = -5;
        const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f; o2.detune.value = 6;
        const sg = ctx.createGain(); sg.gain.value = 0.32;
        o1.connect(lp); o2.connect(sg).connect(lp);
        o1.start(); o2.start();
        v = { g, lp, p, o1, o2, midi: -1, wob: Math.random() * 6 };
        this.pads.set(w.id, v);
      }
      const m = this.padMidi(w);
      if (m !== v.midi) {
        const glide = w.state === 'R' ? 0.03 : 0.12;
        v.o1.frequency.setTargetAtTime(mtof(m), now, glide);
        v.o2.frequency.setTargetAtTime(mtof(m), now, glide);
        if (this.midi) {
          if (v.midi >= 0) this.midi.off(1, v.midi);
          this.midi.on(1, m, 0.55);
        }
        v.midi = m;
      }
      v.wob += dt * 5.5;
      const det = w.threat * 38 * Math.sin(v.wob);
      v.o1.detune.setTargetAtTime(-5 + det, now, 0.05);
      v.o2.detune.setTargetAtTime(6 - det, now, 0.05);
      let gain = 0.085 * Math.pow(w.size, 0.7) * norm * this.spot(w);
      gain *= 1 - 0.55 * w.threat;
      gain *= 0.5 + 0.5 * Math.abs(Math.sin(w.phase)); // the body wave breathes the note
      if (w.state === 'X') gain *= 0.15;
      if (w.dead) gain = 0;
      v.g.gain.setTargetAtTime(gain, now, w.dead ? 0.5 : 0.06);
      const cut = w.state === 'R' ? (w.escape ? 3400 : 2300) : w.dwell ? 520 : 1500;
      v.lp.frequency.setTargetAtTime(cut, now, 0.25);
      v.p.pan.setTargetAtTime(this.pan(w.pts[NPTS >> 1].x), now, 0.1);
    }
    for (const [id, v] of this.pads) {
      if (seen.has(id)) continue;
      v.g.gain.setTargetAtTime(0, now, 0.2);
      v.o1.stop(now + 1.5); v.o2.stop(now + 1.5);
      if (this.midi && v.midi >= 0) this.midi.off(1, v.midi);
      this.pads.delete(id);
    }

    // hunters
    const pseen = new Set();
    for (const p of sim.preds) {
      pseen.add(p.id);
      let v = this.drones.get(p.id);
      if (!v) {
        const g = ctx.createGain(); g.gain.value = 0;
        const pulse = ctx.createGain(); pulse.gain.value = 0.55;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.2; lp.frequency.value = 220;
        const pn = ctx.createStereoPanner();
        lp.connect(pulse).connect(g).connect(pn).connect(this.bus.pred);
        const base = this.deg(0, 2);
        const mk = (type, m, det, lvl) => {
          const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(m); o.detune.value = det;
          const og = ctx.createGain(); og.gain.value = lvl;
          o.connect(og).connect(lp); o.start();
          return o;
        };
        v = {
          g, pulse, lp, pn, base,
          oscs: [mk('sawtooth', base, -9, 1), mk('sawtooth', base + 12, 7, 0.5), mk('square', base + 7, 0, 0.18)],
          offs: [0, 12, 7],
        };
        this.drones.set(p.id, v);
      }
      const base = this.deg(0, 2);
      const bend = p.state === 'R' ? -2 : 0;
      v.oscs.forEach((o, i) => o.frequency.setTargetAtTime(mtof(base + v.offs[i] + bend), now, 0.2));
      const feeding = p.state === 'FEED';
      v.lp.frequency.setTargetAtTime(190 + 1500 * p.hunt + (feeding ? 900 : 0), now, 0.3);
      v.g.gain.setTargetAtTime(0.11 * (0.4 + 0.6 * p.hunt + (feeding ? 0.3 : 0)), now, 0.3);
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
    // mood changed: pads pick it up on the next sync; force the comparison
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
        let midi;
        const oct = small ? 4 : 2;
        const d = w.key + (e.side === 'D' ? 0 : this.fifth);
        if (e.rev) midi = w.escape ? this.deg(d, oct) - 1 : this.deg(d + 1, oct);
        else midi = this.deg(d, oct);
        const gain = (small ? 0.09 : 0.2) * (w.dwell ? 0.6 : 1) * norm * spot;
        this.pluck(midi, this.q(), gain, pan, e.rev ? 1.6 : 1);
        this.mark(1, w.hue, small ? 0.5 : 1, e.side === 'D' ? 0 : 1);
        break;
      }
      case 'state': {
        if (w.pred) return;
        if (e.to === 'R') this.mark(0, e.escape ? 0 : 320, 1, 1);
        else if (e.to === 'T') this.mark(0, 50, 0.8, 2);
        else if (e.to === 'F' && e.from !== 'P') this.mark(0, 170, 0.6, 0);
        if (e.to === 'T') {
          // the turn: a small rising or falling figure as the worm changes seat
          const t = this.q(), up = w.turnSide > 0 ? 1 : -1;
          const d = w.key + 2 * w.voiceIdx;
          this.blip('pad', this.deg(d - up * 2, 5), t, 0.035 * spot, pan, 0.25, 'triangle');
          this.blip('pad', this.deg(d, 5), t + this.grid, 0.045 * spot, pan, 0.4, 'triangle');
        }
        break;
      }
      case 'sense': {
        const t = this.q();
        if (e.n === 'AWC') {
          this.noiseHit(t, { type: 'bandpass', freq: 7200, q: 2.5, gain: 0.16 * spot, dur: 0.07, pan });
          this.noiseHit(t + this.grid * 0.5, { type: 'bandpass', freq: 6400, q: 2.5, gain: 0.09 * spot, dur: 0.05, pan });
          this.midiNote(10, 70, 0.5, 0.05, t);
          this.mark(2, w.hue, 0.6, 0);
        } else if (e.n === 'AWA') {
          const g = this.voice('perc', t, 0.3, pan);
          const o = this.osc('sine', mtof(this.deg(w.key + 4, 6)), t, 0.3, g);
          o.frequency.setTargetAtTime(mtof(this.deg(w.key + 4, 6)) * 0.97, t, 0.02);
          this.env(g, t, 0.09 * spot, 0.001, 0.06);
          this.midiNote(10, 76, 0.5, 0.05, t);
          this.mark(2, w.hue, 0.6, 1);
        } else if (e.n === 'touch') {
          this.noiseHit(t, { type: 'highpass', freq: 9000, q: 0.7, gain: 0.15 * spot, dur: 0.035, pan });
          this.midiNote(10, 42, 0.5, 0.05, t);
          this.mark(2, w.hue, 0.7, 2);
        } else if (e.n === 'nose') {
          const g = this.voice('perc', t, 0.2, pan);
          this.osc('square', 820, t, 0.2, g);
          this.env(g, t, 0.06 * spot, 0.001, 0.03);
          this.noiseHit(t, { type: 'bandpass', freq: 2600, q: 3, gain: 0.08 * spot, dur: 0.03, pan });
          this.midiNote(10, 37, 0.5, 0.05, t);
          this.mark(2, w.hue, 0.8, 3);
        }
        break;
      }
      case 'pump': {
        if (!w.onFood || this.pumpBudget < 1) return;
        this.pumpBudget -= 1;
        const t = this.ctx.currentTime + 0.01;
        const d = w.key + [0, 2, 4][w.id % 3];
        this.blip('pump', this.deg(d, w.size < 0.75 ? 7 : 6), t, 0.07 * w.size * spot, pan, 0.03);
        break;
      }
      case 'twitch': {
        const pat = [0, 2, 4, 7, 4, 2, 5, 3];
        for (let j = 0; j < 3; j++) {
          const d = w.key + pat[(e.step * 3 + j) % pat.length];
          this.kalimba(this.deg(d, 4), this.q(j), 0.11 * spot, pan);
        }
        this.mark(3, 44, 0.6, 0);
        break;
      }
      case 'egg': {
        const d = w.key + [4, 7, 9, 11][Math.floor(Math.random() * 4)];
        this.bell(this.deg(d, 5), this.q(), 0.16 * spot, pan);
        this.mark(3, 44, 1, 1);
        break;
      }
      case 'eggPhase': {
        if (e.on) this.kalimba(this.deg(w.key, 4), this.q(), 0.09 * spot, pan);
        break;
      }
      case 'food': {
        this.blip('pad', this.deg(e.key, 5), this.q(), 0.05 * spot * norm, pan, 0.6, 'triangle');
        break;
      }
      case 'patch': {
        const t = this.q(), p = this.pan(e.patch.x);
        this.blip('pad', this.deg(e.patch.key, 3), t, 0.09, p, 2.2, 'triangle');
        this.blip('pad', this.deg(e.patch.key + this.fifth, 3), t + this.grid * 2, 0.06, p, 2.2, 'triangle');
        break;
      }
      case 'bite': {
        const t = this.ctx.currentTime + 0.015;
        this.snare(t, 0.34, pan);
        const base = this.deg(0, 3), pp = this.pan(e.p.head.x);
        if (e.kill) {
          this.stab([base, base + 6, base - 12], t, 0.2, pp, 1.3);
          // the lost voice falls away
          const g = this.voice('pad', t, 1.6, pan);
          const o = this.osc('triangle', mtof(this.padMidi(w) + 12), t, 1.6, g);
          o.frequency.exponentialRampToValueAtTime(mtof(this.padMidi(w) - 12), t + 1.2);
          this.env(g, t, 0.08, 0.01, 0.9);
        } else {
          this.stab([base, this.deg(1, 3)], t, 0.13, pp, 0.5);
        }
        this.mark(4, 4, 1, e.kill ? 1 : 0);
        break;
      }
      case 'predPump': {
        const v = this.drones.get(w.id);
        if (!v) return;
        const t = this.ctx.currentTime + 0.01;
        v.pulse.gain.cancelScheduledValues(t);
        v.pulse.gain.setTargetAtTime(1.15, t, 0.012);
        v.pulse.gain.setTargetAtTime(0.5, t + 0.06, 0.13);
        if (w.hunt > 0.25 || w.state === 'FEED') this.mark(4, 24, 0.3 + 0.4 * w.hunt, 2);
        break;
      }
      case 'trap': {
        const t = this.ctx.currentTime + 0.02;
        if (e.kind === 'caught') {
          const ctx = this.ctx, f = mtof(this.deg(w.key + 2 * w.voiceIdx, 4));
          const g = this.voice('pad', t, 30, pan);
          const o1 = this.osc('sine', f, t, 30, g);
          const o2g = ctx.createGain(); o2g.gain.value = 0.3; o2g.connect(g);
          const o2 = this.osc('sine', f * 1.498, t, 30, o2g);
          const lfo = ctx.createOscillator(), lg = ctx.createGain();
          lfo.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + 20);
          lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
          lfo.start(t); lfo.stop(t + 30);
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.13 * spot, t + 0.4);
          g.gain.setTargetAtTime(0, t + 0.4, 8);
          this.holds.set(w.id, g);
          this.noiseHit(t, { type: 'bandpass', freq: 3200, q: 6, gain: 0.12, dur: 0.2, pan });
          this.mark(2, 275, 1, 3);
        } else if (e.kind === 'escape') {
          for (let j = 0; j < 3; j++) {
            this.noiseHit(this.q(j), { type: 'highpass', freq: 8000, q: 0.7, gain: 0.09 - j * 0.02, dur: 0.03, pan });
          }
        } else {
          const g = this.holds.get(w.id);
          if (g) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, e.kind === 'consumed' ? 1.2 : 0.15); this.holds.delete(w.id); }
          if (e.kind === 'consumed') {
            const g2 = this.voice('pred', t, 2, pan);
            const o = this.osc('sine', 110, t, 2, g2);
            o.frequency.exponentialRampToValueAtTime(42, t + 1.2);
            this.env(g2, t, 0.25, 0.01, 1);
          }
        }
        break;
      }
      case 'hatch': {
        const d = w.key;
        for (let j = 0; j < 3; j++) this.blip('egg', this.deg(d + j * 2, 6), this.q(j), 0.05, pan, 0.12, 'sine');
        this.mark(3, 140, 0.8, 2);
        break;
      }
      case 'death': {
        if (e.cause !== 'age') return;
        const t = this.q(), d = w.key + 2 * w.voiceIdx;
        this.blip('pad', this.deg(d + 1, 4), t, 0.07, pan, 0.9, 'triangle');
        this.blip('pad', this.deg(d - 1, 4), t + this.grid * 3, 0.06, pan, 1.6, 'triangle');
        break;
      }
      default:
        void n;
    }
  }
}
