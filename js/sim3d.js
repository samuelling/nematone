// Nematone — the wild. A 3D world with the full life cycle, lived out on any
// of the homes in habitats.js (fruit, stems, compost, mushrooms, snails...).
//
// Worms keep the same nervous system and behavioural states as on the dish,
// but their body now lives in 3D: each worm carries a heading and a bending
// plane (its dorsoventral axis), undulates in that plane, and can roll the
// plane during turns, as worms do in 3D gels (Bilbao et al., 2018).
//
// The life cycle (Frézal & Félix, 2015; Schulenburg & Félix, 2017):
//   a few dauers arrive on a fresh fruit → bacteria bloom as it rots → the
//   dauers wake, feed, grow and self-fertilise → the population booms → food
//   runs out → crowded, hungry larvae become dauers → dauers climb to the skin
//   and nictate (stand on their tails and wave) → a passing isopod picks them
//   up → it carries them to the next fruit, and the cycle starts again.

import { Worm, Sim, NPTS, N, inherit } from './sim.js';
import { getHabitat, randomHabitatId } from './habitats.js';
const TAU = Math.PI * 2;

const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const gauss = () => {
  let u = 0;
  while (!u) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * Math.random());
};
const chance = (rate, dt) => Math.random() < 1 - Math.exp(-rate * dt);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ---- vectors {x, y, z} ------------------------------------------------------
export const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
export const mul = (a, s) => V(a.x * s, a.y * s, a.z * s);
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len = (a) => Math.sqrt(dot(a, a));
export const norm = (a) => { const l = len(a) || 1; return mul(a, 1 / l); };
export const lerp = (a, b, t) => V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
export const randUnit = () => {
  const z = rnd(-1, 1), t = rnd(TAU), r = Math.sqrt(1 - z * z);
  return V(r * Math.cos(t), r * Math.sin(t), z);
};
export const perp = (a) => {
  const t = Math.abs(a.x) < 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  return norm(sub(t, mul(a, dot(t, a))));
};

export class Worm3 extends Worm {
  constructor(sim, o = {}) {
    super(sim, o);
    this.dauer = !!o.dauer;
    this.recoverT = 0;
    this.recoverNeed = o.recoverNeed ?? rnd(25, 60);
    this.rollRate = 0;
    this.nict = null;
    this.swayAcc = rnd(1);
    this.layBody(o.pos || V(), o.dir ? norm(o.dir) : randUnit());
  }

  layBody(head, dir) {
    this.dir = dir;
    this.D = perp(dir);
    this.tailDir = mul(dir, -1);
    this.curDir = dir;
    this.frac = 0;
    const ds = this.ds, lam = this.L * 0.62, pts = [];
    let p = head, ph = this.phase;
    for (let i = 0; i < NPTS; i++) {
      pts.unshift(V(p.x, p.y, p.z));
      const a = this.ind.amp * Math.sin(ph);
      p = sub(p, mul(add(mul(dir, Math.cos(a)), mul(this.D, Math.sin(a))), ds));
      ph -= (TAU * ds) / lam;
    }
    this.pts = pts;
    this.C = this.sim.odor(head.x, head.y, head.z);
  }

  get mid() { return this.pts[NPTS >> 1]; }
  frontAxis3() { return norm(sub(this.pts[NPTS - 1], this.pts[NPTS - 1 - 22])); }
  rearAxis3() { return norm(sub(this.pts[0], this.pts[22])); }
  orthoD(axis = this.dir) {
    const d = sub(this.D, mul(axis, dot(this.D, axis)));
    this.D = len(d) < 1e-4 ? perp(axis) : norm(d);
  }
  localPhase(a, b, axis) {
    const local = norm(sub(a, b));
    const Dp = norm(sub(this.D, mul(axis, dot(this.D, axis))));
    const ang = Math.atan2(dot(local, Dp), dot(local, axis));
    return Math.asin(clamp(ang / this.ind.amp, -1, 1));
  }

  enter(state, dur = 0, extra) {
    const from = this.state;
    if (state === 'R' && from !== 'R') {
      const ax = this.rearAxis3();
      this.tailDir = ax;
      this.phase = this.localPhase(this.pts[0], this.pts[1], ax);
      this.frac = 0;
    } else if (state !== 'R' && from === 'R') {
      const ax = this.frontAxis3();
      this.dir = ax;
      this.orthoD();
      this.phase = this.localPhase(this.pts[NPTS - 1], this.pts[NPTS - 2], ax);
      this.frac = 0;
    }
    this.state = state;
    this.stateT = 0;
    this.stateDur = dur;
    if (state !== 'R' && state !== 'T') this.escape = false;
    this.emit('state', Object.assign({ from, to: state, escape: this.escape }, extra));
  }

  turn() {
    this.dir = this.frontAxis3();
    this.orthoD();
    let ang;
    if (this.inward) {
      // aim back into the fruit: put the centre in the bending plane, then bend toward it
      const target = mul(this.sim.hab.grad(this.head), -1);
      const t = sub(target, mul(this.dir, dot(target, this.dir)));
      if (len(t) > 1e-3) this.D = norm(t);
      ang = Math.max(0.9, Math.acos(clamp(dot(this.dir, target), -1, 1)) + rnd(-0.3, 0.3));
      this.rollRate = 0;
    } else {
      const side = Math.random() < 0.75 ? this.ind.ventral : -this.ind.ventral;
      const omega = Math.random() < (this.escape ? 0.85 : 0.55);
      ang = side * (omega ? rnd(2.0, 3.1) : rnd(0.7, 1.4));
      // in 3D the bending plane can roll during a turn
      this.rollRate = rnd(-1.6, 1.6);
    }
    const dur = 1.1 + Math.abs(ang) * 0.33;
    this.turnRate = ang / dur;
    this.turnSide = Math.sign(ang) * this.ind.ventral;
    this.inward = false;
    if (!this.pred) this.voiceIdx = (this.voiceIdx + (this.turnSide > 0 ? 1 : 4)) % 5;
    this.enter('T', dur);
  }

  decide(dt) {
    if (!this.dauer) return super.decide(dt);
    const sim = this.sim;
    this.stateAge = (this.stateAge || 0) + dt;
    // a dauer wakes when it finds good food
    if (this.onFood && this.patch && this.patch.amount > 0.3) {
      this.recoverT += (dt * sim.cfg.clock) / 5;
      if (this.recoverT > this.recoverNeed) { this.recover(); return; }
    }
    switch (this.state) {
      case 'N':
        this.nict.t += dt;
        this.swayAcc += dt * 0.75;
        if (this.swayAcc >= 1) { this.swayAcc -= 1; this.emit('sway', { k: Math.floor(this.nict.t) }); }
        if (sim.totalFood > 1.1 && chance(1 / 25, dt)) this.endNictation();
        else if (chance(1 / 240, dt)) this.endNictation();
        break;
      case 'F':
        if (chance(1 / 9, dt)) this.enter('P', rnd(3, 12));
        break;
      case 'P':
        if (this.stateT > this.stateDur) this.enter('F');
        break;
      case 'R':
        if (this.stateT > this.stateDur) { if (this.inward || Math.random() < 0.5) this.turn(); else this.enter('F'); }
        break;
      case 'T':
        if (this.stateT > this.stateDur) this.enter('F');
        break;
    }
  }

  // Nictation is for leaving: only when this fruit has little left, or it is crowded.
  wantsRide() {
    const sim = this.sim;
    return sim.totalFood < 0.7 || sim.reserve < 0.15 || sim.liveCount() >= sim.cap - 2 || this.stateAge > 90;
  }

  becomeDauer() {
    this.dauer = true;
    this.recoverT = 0;
    this.recoverNeed = rnd(25, 60);
    this.stateAge = 0;
    this.size = Math.max(this.size, 0.42);
    this.dwell = false;
    this.emit('dauer');
  }

  recover() {
    this.dauer = false;
    this.size = Math.max(this.size, 0.55);
    this.ageRate = 1;
    if (this.state === 'N') this.endNictation(true);
    this.emit('recover');
  }

  startNictation() {
    const hab = this.sim.hab;
    const base = hab.toSkin(this.head, 1.5), n = hab.gradOuter(base), u = perp(n);
    const ds = this.ds, pts = [];
    for (let i = 0; i < NPTS; i++) {
      const s = i * ds, lean = Math.pow(s / this.L, 2) * this.L * 0.22;
      pts.push(add(base, add(mul(n, s * 0.92), mul(u, lean))));
    }
    this.pts = pts;
    this.frac = 0;
    this.dir = n;
    this.D = u;
    this.nict = { base, n, u, v: cross(n, u), t: 0, ph: rnd(TAU), rate: rnd(0.9, 1.5) };
    this.enter('N');
    this.emit('nictate');
  }

  endNictation(quiet) {
    const hab = this.sim.hab;
    const n = this.nict ? this.nict.n : hab.gradOuter(this.head);
    const u = this.nict ? this.nict.u : perp(n);
    const base = this.nict ? this.nict.base : hab.toSkin(this.head, 0);
    this.nict = null;
    // dive back in head first, from where it stood
    this.layBody(hab.pullIn(sub(base, mul(n, 22)), 16), norm(add(mul(n, -1), mul(u, 0.3))));
    this.state = 'F';
    this.stateT = 0;
    if (!quiet) this.emit('state', { from: 'N', to: 'F' });
  }

  move(dt) {
    if (this.state === 'N') return;
    const sim = this.sim, L = this.L, st = this.state;
    let v = 0;
    if (st === 'F') {
      if (this.pred) v = (this.turf ? 0.13 + 0.17 * this.hunt : 0.22) * L;
      else v = (this.dwell ? 0.08 : 0.27) * L * (this.fleeT > 0 ? 1.45 : 1) * (this.boostT > 0 ? 1.4 : 1);
      v *= this.ind.speed;
      if (this.dauer) v *= 0.8;
    } else if (st === 'T') v = 0.22 * L;
    else if (st === 'R') v = -(this.escape ? 0.5 : 0.33) * L;

    const targetAmp = this.ind.amp * (st === 'T' ? 0.4 : 1);
    this.ampNow += (targetAmp - this.ampNow) * Math.min(1, dt / 0.25);

    const h = this.head;
    if (st === 'F') {
      // yaw within the plane, a little pitch out of it, slow roll of the plane
      let a = gauss() * Math.sqrt(dt) * 0.13;
      let c = Math.cos(a), s = Math.sin(a);
      const d1 = add(mul(this.dir, c), mul(this.D, s));
      this.D = sub(mul(this.D, c), mul(this.dir, s));
      this.dir = d1;
      const n = cross(this.dir, this.D);
      a = gauss() * Math.sqrt(dt) * 0.08;
      this.dir = norm(add(mul(this.dir, Math.cos(a)), mul(n, Math.sin(a))));
      a = gauss() * Math.sqrt(dt) * 0.12;
      this.D = add(mul(this.D, Math.cos(a)), mul(cross(this.dir, this.D), Math.sin(a)));
      // weathervane up the odour gradient
      const e = 12, g = V(
        this.smell(h.x + e, h.y, h.z) - this.smell(h.x - e, h.y, h.z),
        this.smell(h.x, h.y + e, h.z) - this.smell(h.x, h.y - e, h.z),
        this.smell(h.x, h.y, h.z + e) - this.smell(h.x, h.y, h.z - e),
      );
      const gp = sub(g, mul(this.dir, dot(g, this.dir)));
      const gm = len(gp) / (2 * e);
      const climb = this.dauer && this.wantsRide();
      const turf = this.pred ? this.turf : null;
      if (gm > 1e-7 && !climb && !turf) {
        let k = clamp(gm / 0.003, 0, 1.5) * 0.3;
        if (this.fleeT > 0) k *= -0.6;
        this.dir = norm(add(this.dir, mul(norm(gp), k * dt)));
      }
      if (climb) this.dir = norm(add(this.dir, mul(sim.hab.gradOuter(h), 0.35 * dt)));   // climb toward the skin
      if (turf) {
        // a hunter holds its bloom: roused by an adult worm in it, it patrols the outer shell;
        // otherwise it grazes and only turns back near the edge. It does not give chase.
        const rv = sub(h, V(turf.x, turf.y, turf.z)), d = len(rv) || 1, rn = mul(rv, 1 / d);
        if (this.hunt > 0.25) {
          if (!this.patrolAxis) this.patrolAxis = randUnit();
          const tan = cross(this.patrolAxis, rn), pull = clamp((0.8 * turf.r - d) / (0.35 * turf.r), -1, 1);
          const want = norm(add(mul(tan, this.patrolDir), mul(rn, pull * 1.3)));
          this.dir = norm(add(this.dir, mul(want, (0.5 + 0.9 * this.hunt) * dt)));
        } else if (d > 0.72 * turf.r) this.dir = norm(add(this.dir, mul(rn, -0.9 * dt)));
      }
      this.orthoD();
    } else if (st === 'T') {
      const a = this.turnRate * dt, c = Math.cos(a), s = Math.sin(a);
      const d1 = add(mul(this.dir, c), mul(this.D, s));
      this.D = sub(mul(this.D, c), mul(this.dir, s));
      this.dir = d1;
      const r = this.rollRate * dt;
      this.D = add(mul(this.D, Math.cos(r)), mul(cross(this.dir, this.D), Math.sin(r)));
      this.orthoD();
    } else if (st === 'R') {
      this.tailDir = norm(add(this.tailDir, mul(this.D, gauss() * Math.sqrt(dt) * 0.1)));
    }

    if (v !== 0) {
      const dist = v * dt, ds = this.ds, lam = L * 0.62, pts = this.pts;
      this.frac += Math.abs(dist) / ds;
      this.phase += (TAU * dist) / lam;
      const s = Math.sin(this.phase), a = this.ampNow * s;
      if (dist > 0) {
        this.curDir = add(mul(this.dir, Math.cos(a)), mul(this.D, Math.sin(a)));
        while (this.frac >= 1) {
          this.frac -= 1;
          pts.push(add(pts[NPTS - 1], mul(this.curDir, ds)));
          pts.shift();
        }
      } else {
        const Dt = norm(sub(this.D, mul(this.tailDir, dot(this.D, this.tailDir))));
        this.curDir = add(mul(this.tailDir, Math.cos(a)), mul(Dt, Math.sin(a)));
        while (this.frac >= 1) {
          this.frac -= 1;
          pts.unshift(add(pts[0], mul(this.curDir, ds)));
          pts.pop();
        }
      }
      const sign = s >= 0 ? 1 : -1;
      if (sign !== this.waveSign) {
        this.waveSign = sign;
        this.emit('wave', { side: sign > 0 ? 'D' : 'V', rev: dist < 0 });
      }
    }

    // walls: the skin of the home, or a stone, seed or hollow inside it
    const lead = st === 'R' ? this.pts[0] : this.pts[NPTS - 1];
    if (sim.hab.field(lead) > -12) {
      if (this.dauer && !this.pred && st === 'F' && this.wantsRide() && sim.hab.skin(lead) > -14) { this.startNictation(); return; }
      if (st === 'R') this.enter('F');
      else if (st === 'F' || st === 'T') {
        this.act[N.ASH] = Math.max(this.act[N.ASH], 0.6);
        this.emit('sense', { n: 'nose' });
        this.reverse(false, true);
      }
    }
  }

  // display positions: tail first, NPTS+1 points, sliding smoothly
  body3(out) {
    const p = this.pts, n = NPTS, ds = this.ds;
    const f = this.state === 'N' ? 0 : this.frac;
    out.length = 0;
    if (this.state === 'R') {
      out.push(add(p[0], mul(this.curDir, f * ds)));
      for (let i = 0; i < n - 1; i++) out.push(p[i]);
      out.push(lerp(p[n - 1], p[n - 2], f));
    } else {
      out.push(lerp(p[0], p[1], f));
      for (let i = 1; i < n; i++) out.push(p[i]);
      out.push(add(p[n - 1], mul(this.curDir, f * ds)));
    }
    return out;
  }
}

export class Sim3 {
  constructor(cfg = {}) {
    this.cfg = Object.assign({ maxWorms: 20, clock: 5, autoFeed: true, autoReseed: true, mutation: 0, food: 1 }, cfg);
    this.world = 'fruit';
    this.eatRate = 0.0035;  // a crowd strips a bloom fast
    this.wantPreds = 1;
    this.journey = 'wander';   // 'wander': each ride ends on a different kind of home; 'stay': the same kind
    this.hab = getHabitat('apple');
    this.reset();
  }

  reset() {
    this.time = 0;
    this.nextId = this.nextId || 0;
    this.nextLine = 0;
    this.worms = [];
    this.preds = [];
    this.eggs = [];
    this.patches = [];
    this.traps = [];
    this.events = [];
    this.keySeq = [0, 3, 4, 5, 1, 2];
    this.keyI = 0;
    this.feedT = 0;
    this.reseedT = 0;
    this.reserve = 1;
    this.totalFood = 0;
    this.carrier = null;
    this.carrierCool = 25;
    this.wanderT = rnd(150, 240);
    this.transition = null;
    this.predT = 0;
    this.fruitNo = 0;
    this.stats = { born: 0, eaten: 0, trapped: 0, aged: 0, bites: 0, eggs: 0, dauers: 0, rides: 0, fruits: 0 };
  }

  get cap() { return Math.max(4, Math.round(this.cfg.maxWorms * this.hab.cap)); }

  seed({ worms = 6, preds = 1, habitat = 'apple' } = {}) {
    this.reset();
    this.wantPreds = preds;
    const arrivals = [];
    for (let i = 0; i < worms; i++) arrivals.push({ size: rnd(0.42, 0.5) });
    this.newFruit(arrivals, true, habitat === 'random' ? randomHabitatId() : habitat);
    this.events.length = 0;
  }

  nextHabitat() {
    return this.journey === 'stay' ? this.hab.id : randomHabitatId(this.hab.id);
  }

  // leave now: whoever is alive seals up and rides (or three new dauers, if nobody is)
  moveOn() {
    if (this.transition) return;
    const riders = this.worms.filter((w) => !w.dead).slice(0, 5).map((w) => ({ size: 0.45, key: w.key, genes: w.genes, gen: w.gen, line: w.line }));
    while (riders.length < 3) riders.push({ size: 0.45 });
    this.carrier = null;
    this.transition = { t: 0, riders, done: false };
  }

  // A fresh home: new blooms, and the riders are dropped beside the first one.
  newFruit(riders, first = false, habId = this.nextHabitat()) {
    for (const w of this.worms) w.dead = true;
    this.worms = [];
    this.preds = [];
    this.eggs = [];
    this.patches = [];
    this.carrier = null;
    this.reserve = 1;
    this.fruitNo++;
    this.stats.fruits = this.fruitNo;
    const hab = (this.hab = getHabitat(habId));
    // blooms: spread out, well inside
    const r = clamp(hab.inradius * 1.1, 45, 80), spots = [];
    const nBlooms = hab.cap >= 1.3 ? 4 : 3;
    for (let b = 0; b < nBlooms; b++) {
      let best = null, bd = -1;
      for (let t = 0; t < 14; t++) {
        const p = hab.sample(r * 0.7);
        let d = 1e9;
        for (const q of spots) d = Math.min(d, len(sub(p, q)));
        if (d > bd) { bd = d; best = p; }
      }
      spots.push(best);
      this.addPatch(best.x, best.y, best.z, r * (1 - b * 0.08), [0.75, 0.6, 0.5, 0.5][b]);
    }
    const p0 = this.patches[0];
    riders.forEach((rd) => {
      const pos = hab.pullIn(add(V(p0.x, p0.y, p0.z), mul(randUnit(), 25)), 14);
      this.addWorm({ pos, dauer: true, size: rd.size ?? 0.45, recoverNeed: first ? rnd(4, 16) : rnd(10, 30), key: p0.key, genes: rd.genes, gen: rd.gen, line: rd.line });
    });
    this.predT = this.wantPreds ? (first ? rnd(8, 20) : rnd(40, 80)) : 0;
    this.events.push({ type: 'newFruit', n: riders.length, first, fruitNo: this.fruitNo, hab });
  }

  odor(x, y, z = 0, skip) {
    let c = 0;
    for (const p of this.patches) {
      if (p === skip) continue;
      const dx = x - p.x, dy = y - p.y, dz = z - p.z;
      c += p.amount * Math.exp(-(dx * dx + dy * dy + dz * dz) / (2 * p.sig * p.sig));
    }
    return c;
  }

  patchAt(x, y, z = 0) {
    for (const p of this.patches) {
      const dx = x - p.x, dy = y - p.y, dz = z - p.z;
      if (dx * dx + dy * dy + dz * dz < p.r * p.r) return p;
    }
    return null;
  }

  addPatch(x, y, z = 0, r = 70, amount = 0.92) {
    const c = this.hab.pullIn(V(x, y, z), r * 0.6);
    const key = this.keySeq[this.keyI++ % this.keySeq.length];
    const p = { id: this.nextId++, x: c.x, y: c.y, z: c.z, r, sig: r * 1.9, amount, key, seed: Math.random() };
    this.patches.push(p);
    if (this.patches.length > 5) {
      let low = this.patches[0];
      for (const q of this.patches) if (q !== p && q.amount < low.amount) low = q;
      this.patches.splice(this.patches.indexOf(low), 1);
    }
    this.events.push({ type: 'patch', patch: p });
    return p;
  }

  addTrap() { return null; }

  liveCount() {
    let n = 0;
    for (const w of this.worms) if (!w.dead) n++;
    return n;
  }

  dauerCount() {
    let n = 0;
    for (const w of this.worms) if (!w.dead && w.dauer) n++;
    return n;
  }

  pickVoice() {
    const use = [0, 0, 0, 0, 0];
    for (const w of this.worms) if (!w.dead) use[w.voiceIdx]++;
    let best = 0;
    for (let i = 1; i < 5; i++) if (use[i] < use[best]) best = i;
    return best;
  }

  addWorm(o = {}) {
    if (!o.pos) {
      const p = this.patches[Math.floor(rnd(this.patches.length))];
      o.pos = p ? this.hab.pullIn(add(V(p.x, p.y, p.z), mul(randUnit(), p.r * 0.6)), 14) : this.hab.sample(30);
    }
    const w = new Worm3(this, Object.assign({ voiceIdx: this.pickVoice() }, o));
    this.worms.push(w);
    return w;
  }

  addPredator() {
    if (this.hab.hunters === false) return null;   // a home the hunters are not known from
    const sp = this.hab.skinPoint(), e = this.hab.gradOuter(sp);
    const w = new Worm3(this, { kind: 'pristionchus', pos: this.hab.pullIn(sub(sp, mul(e, 60)), 20), dir: norm(add(mul(e, -1), mul(randUnit(), 0.3))) });
    w.eu = Math.random() < this.euShare;
    this.preds.push(w);
    this.events.push({ type: 'arrive', w });
    return w;
  }

  spawnHunter(e) {
    const w = new Worm3(this, { kind: 'pristionchus', pos: V(e.x, e.y, e.z), size: 0.35, dir: randUnit() });
    w.E = 0.5;
    this.preds.push(w);
    this.events.push({ type: 'predHatch', w });
    return w;
  }

  removePredator() {
    const w = this.preds.pop();
    if (w) this.events.push({ type: 'gone', w });
    this.wantPreds = this.preds.length;
  }

  layEgg(w) {
    const q = this.eggSpot(w, w.mid), p = q === w.mid ? q : this.hab.pullIn(q, 6);
    const fertile = this.liveCount() + this.eggs.filter((e) => e.fertile).length < this.cap;
    const egg = {
      id: this.nextId++, x: p.x + rnd(-4, 4), y: p.y + rnd(-4, 4), z: p.z + rnd(-4, 4), t: 0,
      fertile, hatch: rnd(330, 420), key: w.key,
      genes: inherit(w.genes, this.cfg.mutation), gen: w.gen + 1, line: w.line,
    };
    this.eggs.push(egg);
    this.stats.eggs++;
    this.events.push({ type: 'egg', w, egg });
  }

  // An isopod walks over the skin, steering toward waiting dauers. Nictating
  // dauers it brushes past climb aboard.
  callCarrier(targets = []) {
    if (this.carrier || this.transition) return false;
    const hab = this.hab;
    let pos, tan;
    const tangentAt = (p) => { const n = hab.gradOuter(p); return norm(cross(n, randUnit())); };
    if (targets.length) {
      // start some way off: walk away from the first dauer, then turn round
      pos = hab.toSkin(targets[0], 10);
      tan = tangentAt(pos);
      for (let i = 0; i < 34; i++) {
        pos = hab.toSkin(add(pos, mul(tan, 12)), 10);
        const n = hab.gradOuter(pos);
        tan = norm(sub(tan, mul(n, dot(tan, n))));
      }
      tan = mul(tan, -1);
    } else {
      pos = hab.toSkin(hab.skinPoint(), 10);
      tan = tangentAt(pos);
    }
    this.carrier = { pos, n: hab.gradOuter(pos), tan, targets: targets.slice(0, 4), t: 0, dur: 46, leaveT: targets.length ? null : rnd(22, 30), riders: [], step: 0, foot: 0, hist: [], lastHist: null };
    this.events.push({ type: 'carrier', c: this.carrier });
    return true;
  }

  updateCarrier(dt) {
    if (!this.carrier) {
      if (this.transition) return;
      this.carrierCool -= dt;
      this.wanderT -= dt;
      const nict = this.worms.filter((w) => !w.dead && w.state === 'N');
      const waited = nict.some((w) => w.nict.t > 45);
      const ready = nict.length >= 3 || (nict.length >= 1 && (this.totalFood < 0.25 || waited));
      if (this.carrierCool <= 0 && ready) {
        // visit them nearest-first
        const left = nict.map((w) => w.nict.base), route = [left.splice(Math.floor(rnd(left.length)), 1)[0]];
        while (left.length && route.length < 4) {
          let bi = 0, bd = 1e9;
          left.forEach((q, i) => { const d = len(sub(q, route[route.length - 1])); if (d < bd) { bd = d; bi = i; } });
          route.push(left.splice(bi, 1)[0]);
        }
        this.callCarrier(route);
      } else if (this.wanderT <= 0) {
        this.wanderT = rnd(150, 260);
        this.callCarrier(); // just passing through
      }
      return;
    }
    const c = this.carrier, hab = this.hab;
    c.t += dt;
    if (c.targets.length) {
      const to = sub(c.targets[0], c.pos);
      if (len(to) < 42) c.targets.shift();
      else {
        const flat = sub(to, mul(c.n, dot(to, c.n)));
        if (len(flat) > 1e-3) c.tan = norm(add(c.tan, mul(norm(flat), 2.4 * dt)));
      }
      if (!c.targets.length && c.leaveT === null) c.leaveT = c.t + 7;
    } else {
      c.tan = norm(add(c.tan, mul(cross(c.n, c.tan), gauss() * Math.sqrt(dt) * 0.5)));
    }
    c.pos = hab.toSkin(add(c.pos, mul(c.tan, 34 * dt)), 10);
    c.n = hab.gradOuter(c.pos);
    c.tan = norm(sub(c.tan, mul(c.n, dot(c.tan, c.n))));
    if (!c.lastHist || len(sub(c.pos, c.lastHist)) > 7) {
      c.lastHist = c.pos;
      c.hist.push({ pos: c.pos, n: c.n, tan: c.tan });
      if (c.hist.length > 48) c.hist.shift();
    }
    // footsteps: fourteen legs, a slow rolling gait
    c.foot += dt * 3.2;
    if (c.foot >= 1) { c.foot -= 1; c.step++; this.events.push({ type: 'step', c, x: c.pos.x, k: c.step }); }
    for (const w of this.worms) {
      if (w.dead || w.state !== 'N') continue;
      if (len(sub(w.nict.base, c.pos)) < 58) {
        c.riders.push({ size: w.size, key: w.key, id: w.id, genes: w.genes, gen: w.gen, line: w.line });
        w.dead = true;
        w.deadT = 99;
        w.riding = true;
        this.stats.rides++;
        this.events.push({ type: 'board', w, c });
      }
    }
    if (c.t >= c.dur || (c.leaveT !== null && c.t >= c.leaveT)) {
      this.events.push({ type: 'carrierGone', c, riders: c.riders.length });
      if (c.riders.length) this.transition = { t: 0, riders: c.riders, done: false };
      this.carrier = null;
      this.carrierCool = rnd(18, 32);
    }
  }

  fade() {
    if (!this.transition) return 0;
    const t = this.transition.t;
    return t < 2.4 ? t / 2.4 : clamp(1 - (t - 2.4) / 2.4, 0, 1);
  }

  step(dt) {
    this.time += dt;
    const clock = this.cfg.clock;

    if (this.transition) {
      this.transition.t += dt;
      if (this.transition.t > 2.4 && !this.transition.done) {
        this.transition.done = true;
        this.newFruit(this.transition.riders);
      }
      if (this.transition.t > 4.8) this.transition = null;
    }

    // the fruit rots: blooms grow while it has something left to give
    this.reserve = Math.max(0, this.reserve - (dt * 0.0022 * clock) / 5 / this.hab.rich / (this.cfg.food ?? 1));
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const p = this.patches[i];
      p.amount += 0.012 * p.amount * (1 - p.amount) * dt * this.reserve;
      if (p.amount < 0.1) {   // grazed out (a worm cannot feed below 0.08, so a lawn must not linger there)
        this.patches.splice(i, 1);
        this.events.push({ type: 'patchGone', patch: p });
      }
    }
    if (this.cfg.autoFeed && this.patches.length < 2 && this.reserve > 0.12) {
      this.feedT += dt;
      if (this.feedT > 10) {
        this.feedT = 0;
        this.reserve -= 0.12;
        const fp = this.hab.sample(50);
        this.addPatch(fp.x, fp.y, fp.z, clamp(this.hab.inradius * 1.1, 45, 80), 0.4 + 0.5 * this.reserve);
      }
    } else this.feedT = 0;
    let food = 0;
    for (const p of this.patches) food += p.amount;
    this.totalFood = food;

    // threat and hunting
    for (const w of this.worms) {
      let th = 0;
      if (!w.dead && w.state !== 'N') for (const p of this.preds) th = Math.max(th, clamp(1 - len(sub(p.head, w.mid)) / 190, 0, 1));
      w.threat += (th - w.threat) * Math.min(1, dt / 0.5);
    }
    this.tendTurf(dt);
    this.tendHunterYoung(dt);

    // crowding and hunger: larvae become dauers; adults starve
    const live = this.liveCount();
    for (const w of this.worms) {
      if (w.dead) continue;
      if (w.dauer) { w.ageRate = 0.05; continue; }
      if (w.size < 0.5 && (food < 0.6 || w.offFoodT > 25) && (live >= 6 || food < 0.2) && chance(0.08, dt)) {
        w.becomeDauer();
        this.stats.dauers++;
        continue;
      }
      w.ageRate = w.adult && w.offFoodT > 40 && food < 0.3 ? 6 : 1;
    }

    for (const w of this.worms) w.step(dt);
    for (const p of this.preds) p.step(dt);

    // nobody leaves through a wall
    for (const w of [...this.worms, ...this.preds]) {
      if (w.dead || w.state === 'N') continue;
      const d = this.hab.field(w.head);
      if (d > 6) {
        const g = this.hab.grad(w.head), k = d + 14;
        for (const q of w.pts) { q.x -= g.x * k; q.y -= g.y * k; q.z -= g.z * k; }
      }
    }

    // contacts
    const all = this.worms;
    for (const a of all) {
      if (a.dead || a.state !== 'F' || a.touchCool > 0) continue;
      const h = a.head;
      for (const p of this.preds) {
        const lim = (a.W + p.W) * 1.1;
        for (let j = 0; j < NPTS; j += 3) {
          if (len(sub(p.pts[j], h)) < lim) {
            a.act[N.ASH] = 0.8; a.touchCool = 3;
            this.events.push({ type: 'sense', n: 'nose', w: a });
            a.reverse(true);
            break;
          }
        }
        if (a.state !== 'F') break;
      }
      if (a.state !== 'F') continue;
      for (const b of all) {
        if (b === a || b.dead || b.state === 'N') continue;
        const lim = (a.W + b.W) * 1.1;
        for (let j = 0; j < NPTS - 4; j += 3) {
          if (len(sub(b.pts[j], h)) < lim) {
            a.touched('ant');
            if (b.touchCool <= 0) b.touched(j < NPTS / 2 ? 'post' : 'ant');
            break;
          }
        }
        if (a.touchCool > 0) break;
      }
    }

    for (const p of this.preds) {
      if (p.dead || p.biteCool > 0 || (p.state !== 'F' && p.state !== 'T')) continue;
      const h = p.head;
      outer: for (const w of all) {
        if (w.dead || w.state === 'N') continue;
        const lim = (p.W + w.W) * 1.15;
        for (let j = 0; j < NPTS; j += 2) {
          if (len(sub(w.pts[j], h)) < lim) {
            p.biteCool = 3;
            if (!w.pred) this.contact(p, w);
            break outer;
          }
        }
      }
    }

    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const e = this.eggs[i];
      e.t += dt;
      if (e.fertile && e.t > e.hatch / clock) {
        this.eggs.splice(i, 1);
        if (e.pred) { this.spawnHunter(e); continue; }
        const w = this.addWorm({ pos: V(e.x, e.y, e.z), size: 0.28, key: e.key, genes: e.genes, gen: e.gen, line: e.line });
        this.stats.born++;
        this.events.push({ type: 'hatch', w });
      } else if (!e.fertile && e.t > 90) this.eggs.splice(i, 1);
    }

    for (let i = all.length - 1; i >= 0; i--) {
      const w = all[i];
      if (w.dead && w.deadT > 3) {
        if (w.cause === 'age') this.stats.aged++;
        all.splice(i, 1);
      }
    }
    for (let i = this.preds.length - 1; i >= 0; i--) if (this.preds[i].dead && this.preds[i].deadT > 3) this.preds.splice(i, 1);

    this.updateCarrier(dt);

    if (this.predT > 0) {
      this.predT -= dt;
      if (this.predT <= 0 && this.hab.hunters !== false) while (this.preds.length < this.wantPreds) this.addPredator();
    }

    // an empty fruit: an isopod drops a few dauers on a fresh one
    if (this.cfg.autoReseed && !this.transition && !this.carrier && this.liveCount() === 0 && !this.eggs.some((e) => e.fertile)) {
      this.reseedT += dt;
      if (this.reseedT > 10) {
        this.reseedT = 0;
        this.transition = { t: 0, riders: [{ size: 0.45 }, { size: 0.45 }, { size: 0.45 }], done: false };
        this.events.push({ type: 'arrivals', n: 3 });
      }
    } else this.reseedT = 0;
  }
}
Sim3.prototype.traitStats = Sim.prototype.traitStats;
// hunters hold blooms here exactly as they hold lawns in the dish (dauers are bitten but, sealed in their cuticle, not eaten)
for (const k of ['tendTurf', 'biteProb', 'contact', 'bite', 'depthIn', 'eggSpot', 'layHunterEgg', 'tendHunterYoung']) Sim3.prototype[k] = Sim.prototype[k];
for (const k of ['contactScale', 'euShare']) Object.defineProperty(Sim3.prototype, k, Object.getOwnPropertyDescriptor(Sim.prototype, k));
Object.defineProperty(Sim3.prototype, 'foodScale', { get() { return 2.2 * (this.cfg.food ?? 1); } });   // blooms last long enough to raise a brood on, now that eggs are made from food
