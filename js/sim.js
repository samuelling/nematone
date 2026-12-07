// Nematone — the ecosystem. No DOM in here, so it can run headless.
//
// What is grounded in the worm literature and what is invented is spelled out
// in README.md. Short version: the behavioural states, their timing, the
// sensory logic and the named neurons are real; the neuron "activities" are
// read off the behavioural state, not integrated from the connectome.

export const R = 500;            // dish radius, world units
export const NPTS = 40;          // points along a body
const TAU = Math.PI * 2;

const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const gauss = () => {
  let u = 0;
  while (!u) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * Math.random());
};
const chance = (rate, dt) => Math.random() < 1 - Math.exp(-rate * dt);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const angDiff = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

// Single identified neurons. pos = fraction of body length from the nose,
// lat = lateral offset in half-widths (negative = ventral).
export const NEURONS = [
  // sensory
  { id: 'AWC', pos: 0.105, lat: 0.45, color: '#5cc8ff', role: 'odour falling' },
  { id: 'AWA', pos: 0.112, lat: -0.4, color: '#3dffd0', role: 'odour rising' },
  { id: 'ASE', pos: 0.12, lat: 0.1, color: '#9dff5c', role: 'taste' },
  { id: 'ASH', pos: 0.098, lat: -0.1, color: '#ff3b3b', role: 'pain / nose touch' },
  { id: 'AVM', pos: 0.33, lat: -0.5, color: '#ffb340', role: 'gentle touch, front' },
  { id: 'ALM', pos: 0.42, lat: 0.5, color: '#ffc864', role: 'gentle touch, front' },
  { id: 'PLM', pos: 0.93, lat: 0.2, color: '#ff8a3c', role: 'gentle touch, rear' },
  // interneurons
  { id: 'AIY', pos: 0.14, lat: -0.35, color: '#7fa8ff', role: 'keep going' },
  { id: 'AIB', pos: 0.135, lat: 0.3, color: '#c58bff', role: 'turn back' },
  { id: 'RIM', pos: 0.15, lat: 0.0, color: '#ff66c4', role: 'reversal' },
  { id: 'AVA', pos: 0.128, lat: -0.25, color: '#ff4f9a', role: 'reverse command' },
  { id: 'AVE', pos: 0.145, lat: 0.45, color: '#ff7a8c', role: 'reverse command' },
  { id: 'AVB', pos: 0.155, lat: -0.45, color: '#4dffa6', role: 'forward command' },
  { id: 'RIB', pos: 0.16, lat: 0.2, color: '#74ffd8', role: 'forward' },
  { id: 'PVC', pos: 0.9, lat: -0.3, color: '#63ff86', role: 'forward command' },
  { id: 'SMD', pos: 0.118, lat: 0.5, color: '#fff35c', role: 'head bend / dorsal turn' },
  { id: 'RIV', pos: 0.13, lat: -0.5, color: '#ffd23d', role: 'ventral (omega) turn' },
  // neuromodulators
  { id: 'NSM', pos: 0.066, lat: 0.35, color: '#ff8cff', role: 'serotonin: dwell' },
  { id: 'PVP', pos: 0.88, lat: 0.3, color: '#62e8ff', role: 'PDF: roam' },
  // pharynx
  { id: 'MC', pos: 0.058, lat: -0.2, color: '#ffffff', role: 'pump pacemaker' },
  { id: 'M3', pos: 0.074, lat: -0.3, color: '#c8d0e6', role: 'pump relaxation' },
  // egg-laying
  { id: 'HSN', pos: 0.53, lat: -0.4, color: '#ffc34d', role: 'egg-laying switch' },
  { id: 'VC', pos: 0.5, lat: -0.7, color: '#ffe38a', role: 'vulval motor' },
  { id: 'vm', pos: 0.5, lat: -0.95, color: '#ff9b3c', role: 'vulval muscle' },
];
export const N = Object.fromEntries(NEURONS.map((n, i) => [n.id, i]));

// Ventral-cord motor classes: drawn as rows of cells with a travelling wave.
export const MOTOR = [
  { id: 'DB', color: '#48d8ff', dir: 1, side: 1 },
  { id: 'VB', color: '#5a9bff', dir: 1, side: -1 },
  { id: 'DA', color: '#ff6bb0', dir: -1, side: 1 },
  { id: 'VA', color: '#ff8fd6', dir: -1, side: -1 },
];

let WORM_HUES = [188, 262, 140, 44, 318, 210, 96, 20, 286, 168, 64, 340];

// ---- heredity ----------------------------------------------------------------
// Four heritable traits, each a log-multiplier around 0 (the founders' average).
// The worms self-fertilise, so an egg carries its one parent's values, nudged by mutation.
// Nothing here says which value is best: each one pays for itself differently
// depending on how much food there is and who is hunting.
export const GENES = [
  { id: 'size', name: 'Body size', lo: 'small', hi: 'large', span: 0.3 },
  { id: 'speed', name: 'Speed', lo: 'slow', hi: 'fast', span: 0.45 },
  { id: 'caution', name: 'Caution', lo: 'bold', hi: 'wary', span: 1.1 },
  { id: 'roam', name: 'Roaming', lo: 'dweller', hi: 'roamer', span: 1.1 },
];
const ZERO_GENES = { size: 0, speed: 0, caution: 0, roam: 0 };
// Founders differ, as wild isolates do. Each founds a line: a clone, bar mutation.
export function founderGenes() {
  const g = {};
  for (const G of GENES) g[G.id] = clamp(gauss() * 0.3 * G.span, -G.span, G.span);
  return g;
}
export function inherit(parent, mutation) {
  const g = {};
  for (const G of GENES) g[G.id] = clamp((parent?.[G.id] ?? 0) + gauss() * mutation * G.span, -G.span, G.span);
  return g;
}

export class Worm {
  constructor(sim, o = {}) {
    this.sim = sim;
    this.id = sim.nextId++;
    this.pred = o.kind === 'pristionchus';
    this.size = o.size ?? 1;
    this.genes = this.pred ? ZERO_GENES : (o.genes || founderGenes());
    this.line = this.pred ? -1 : (o.line ?? sim.nextLine++);   // which founder this worm descends from
    this.gen = o.gen ?? 0;              // generations since the founders
    const g = this.genes;
    this.T = { size: Math.exp(g.size), speed: Math.exp(g.speed), caution: Math.exp(g.caution), roam: Math.exp(g.roam) };
    this.Lmax = (this.pred ? 138 : 108) * this.T.size;
    this.age = 0;
    this.E = o.E ?? 0.6;                // energy reserve, 0..1
    this.shunPatch = null;              // a lawn it was bitten on and is staying off
    this.shunT = 0;
    this.shunN = 0;
    this.turf = null;                   // hunters: the lawn it holds
    this.patrolDir = Math.random() < 0.5 ? 1 : -1;
    this.ind = {
      speed: this.pred ? Math.exp(gauss() * 0.14) : this.T.speed * Math.exp(gauss() * 0.04),
      rev: Math.exp(gauss() * 0.3),
      amp: rnd(0.9, 1.08),
      ventral: Math.random() < 0.5 ? 1 : -1,
      life: rnd(6000, 8600),
    };
    this.hue = this.pred ? rnd(8, 26) : WORM_HUES[this.id % WORM_HUES.length];
    this.voiceIdx = o.voiceIdx ?? 0;
    this.key = o.key ?? 0;

    this.heading = o.heading ?? rnd(TAU);
    this.tailHeading = this.heading + Math.PI;
    this.phase = rnd(TAU);
    this.ampNow = this.ind.amp;
    this.frac = 0;
    this.curTh = this.heading;
    this.waveSign = 1;

    // lay the body out behind the head along a gentle sine
    const ds = this.ds;
    const pts = [];
    let x = o.x ?? 0, y = o.y ?? 0, ph = this.phase;
    const lam = this.L * 0.62;
    for (let i = 0; i < NPTS; i++) {
      pts.unshift({ x, y });
      const th = this.heading + this.ind.amp * Math.sin(ph);
      x -= ds * Math.cos(th);
      y -= ds * Math.sin(th);
      ph -= (TAU * ds) / lam;
    }
    this.pts = pts;

    this.state = 'F';
    this.stateT = 0;
    this.stateDur = 0;
    this.escape = false;
    this.turnRate = 0;
    this.turnSide = 1;
    this.inward = false;

    this.dwell = false;
    this.onFood = false;
    this.patch = null;
    this.offFoodT = 60;
    this.C = sim.odor(o.x ?? 0, o.y ?? 0);
    this.dC = 0;
    this.threat = 0;
    this.hunt = 0;
    this.fleeT = 0;
    this.boostT = 0;
    this.touchCool = rnd(1);
    this.biteCool = rnd(2, 5);
    this.trapImmune = 0;
    this.senseCool = { AWC: 0, AWA: 0 };
    this.bites = 0;

    this.pumpAcc = rnd(1);
    this.eggs = this.pred ? 0 : Math.floor(rnd(3, 8));
    this.eggAcc = 0;
    this.eggActive = false;
    this.eggT = 0;
    this.motif = 0;

    this.heldBy = null;
    this.holdT = 0;
    this.dead = false;
    this.deadT = 0;
    this.cause = '';

    this.act = new Float32Array(NEURONS.length);
  }

  get L() { return this.Lmax * this.size; }
  get ds() { return this.L / (NPTS - 1); }
  get W() { return this.L / 21; }
  get head() { return this.pts[NPTS - 1]; }
  get tail() { return this.pts[0]; }
  get adult() { return this.size >= 1; }
  get fed() { return clamp(this.E / 0.35, 0, 1); }   // how well fed: gates growth and eggs

  emit(type, extra) {
    this.sim.events.push(Object.assign({ type, w: this }, extra));
  }

  // Direction of the body axis near the front, averaged over ~one wavelength.
  frontAxis() {
    const a = this.pts[NPTS - 1], b = this.pts[NPTS - 1 - 22];
    return Math.atan2(a.y - b.y, a.x - b.x);
  }
  rearAxis() {
    const a = this.pts[0], b = this.pts[22];
    return Math.atan2(a.y - b.y, a.x - b.x);
  }

  enter(state, dur = 0, extra) {
    const from = this.state;
    if (state === 'R' && from !== 'R') {
      const axis = this.rearAxis();
      const local = Math.atan2(this.pts[0].y - this.pts[1].y, this.pts[0].x - this.pts[1].x);
      this.tailHeading = axis;
      this.phase = Math.asin(clamp(angDiff(local, axis) / this.ind.amp, -1, 1));
      this.frac = 0;
    } else if (state !== 'R' && from === 'R') {
      const axis = this.frontAxis();
      const n = NPTS - 1;
      const local = Math.atan2(this.pts[n].y - this.pts[n - 1].y, this.pts[n].x - this.pts[n - 1].x);
      this.heading = axis;
      this.phase = Math.asin(clamp(angDiff(local, axis) / this.ind.amp, -1, 1));
      this.frac = 0;
    }
    this.state = state;
    this.stateT = 0;
    this.stateDur = dur;
    if (state !== 'R' && state !== 'T') this.escape = false;
    this.emit('state', Object.assign({ from, to: state, escape: this.escape }, extra));
  }

  reverse(escape, inward = false) {
    if (this.state === 'X' || this.dead) return;
    this.escape = escape;
    this.inward = inward;
    this.enter('R', escape ? rnd(3.2, 5.5) : rnd(1.4, 3.6));
  }

  turn() {
    // Leave the reversal first so heading is re-read from the body.
    const axis = this.frontAxis();
    let ang;
    if (this.inward) {
      const h = this.head;
      const target = Math.atan2(-h.y, -h.x) + rnd(-0.7, 0.7);
      ang = angDiff(target, axis);
      if (Math.abs(ang) < 0.9) ang = 0.9 * (ang < 0 ? -1 : 1);
    } else {
      const side = Math.random() < 0.75 ? this.ind.ventral : -this.ind.ventral;
      const omega = Math.random() < (this.escape ? 0.85 : 0.55);
      ang = side * (omega ? rnd(2.0, 3.1) : rnd(0.7, 1.4));
    }
    const dur = 1.1 + Math.abs(ang) * 0.33;
    this.turnRate = ang / dur;
    this.turnSide = Math.sign(ang) * this.ind.ventral; // +1 = ventral
    // every turn moves this worm one seat along its chord
    if (!this.pred) this.voiceIdx = (this.voiceIdx + (this.turnSide > 0 ? 1 : 4)) % 5;
    this.inward = false;
    this.enter('T', dur);
  }

  touched(where) {
    if (this.dead || this.state === 'X') return;
    this.touchCool = 2.5;
    if (where === 'ant') {
      this.act[N.AVM] = 1;
      this.act[N.ALM] = 1;
      this.emit('sense', { n: 'touch' });
      if (this.state === 'F' && Math.random() < 0.45) this.reverse(false);
    } else {
      this.act[N.PLM] = 1;
      this.emit('sense', { n: 'touch' });
      this.boostT = 4;
      if (this.state === 'R' || this.state === 'P') this.enter('F');
    }
  }

  // A bite that does not kill. Most bites drive the worm off the lawn, and each one teaches it to
  // stay off that lawn for longer. How long the lesson lasts is the inherited part (caution).
  bitten(lawn, expel = true) {
    this.act[N.ASH] = 1;
    this.bites++;
    if (lawn) {
      this.shunN = (this.shunPatch === lawn ? this.shunN : 0) + 1;
      this.shunPatch = lawn;
      this.shunT = Math.min(600, 45 * this.T.caution * this.shunN) * (5 / this.sim.cfg.clock);
    }
    if (this.state === 'X') return;
    if (!expel) { this.reverse(false); return; }
    this.fleeT = lawn ? 12 : 35;
    this.dwell = false;
    this.reverse(true);
  }

  // what this worm smells: every lawn except one it has learned to stay off
  smell(x, y, z) { return this.sim.odor(x, y, z, this.shunT > 0 ? this.shunPatch : undefined); }
  get shunning() { return this.shunT > 0; }

  die(cause) {
    if (this.dead) return;
    this.dead = true;
    this.cause = cause;
    this.deadT = 0;
    if (this.heldBy) { this.heldBy.held = null; this.heldBy = null; }
    this.emit('death', { cause });
  }

  // ---- one tick ----------------------------------------------------------
  step(dt) {
    const sim = this.sim;
    if (this.dead) { this.deadT += dt; return; }
    const clock = sim.cfg.clock;
    // a larva with nothing to eat stops developing and all but stops ageing (as in L1 arrest)
    this.age += dt * (this.ageRate ?? 1) * (!this.pred && this.size < 1 && this.E <= 0 ? 0.15 : 1);
    if (this.shunT > 0) { this.shunT -= dt; if (this.shunT <= 0 || this.shunPatch.amount < 0.1) { this.shunT = 0; this.shunPatch = null; this.shunN = 0; } }
    this.stateT += dt;
    this.fleeT = Math.max(0, this.fleeT - dt);
    this.boostT = Math.max(0, this.boostT - dt);
    this.touchCool -= dt;
    this.biteCool -= dt;
    this.trapImmune -= dt;
    this.senseCool.AWC -= dt;
    this.senseCool.AWA -= dt;

    // growth and ageing (elegans only)
    if (!this.pred) {
      if (this.size < 1 && !this.dauer) {
        // a bigger body takes longer to build, and nothing grows on an empty gut
        this.size = Math.min(1, this.size + ((dt * 0.72 * clock) / 1200) * this.fed / Math.pow(this.T.size, 0.7));
        if (this.size >= 1) this.emit('adult');
      }
      if (this.age > this.ind.life / clock) { this.die('age'); return; }
    }

    // --- sensing ---
    const h = this.head;
    const C = this.smell(h.x, h.y, h.z);
    const raw = (C - this.C) / dt;
    this.C = C;
    this.dC += (raw - this.dC) * Math.min(1, dt / 0.8);

    const patch = sim.patchAt(h.x, h.y, h.z);
    const wasOn = this.onFood;
    // a lawn it has been bitten off is not food to it for now
    this.onShunned = this.shunT > 0 && patch === this.shunPatch;
    this.onFood = !!patch && patch.amount > 0.08 && !this.onShunned;
    if (this.onFood) {
      if (!wasOn || patch !== this.patch) {
        this.patch = patch;
        if (!this.pred) {
          this.key = patch.key;
          this.emit('food', { key: patch.key });
        }
      }
      this.offFoodT = 0;
      patch.amount -= ((sim.eatRate ?? 0.001) * this.size * this.T.size * this.T.size * dt * (this.pred ? 0.5 : 1)) / sim.foodScale;
    } else {
      this.offFoodT += dt;
    }

    if (this.pred) this.decidePred(dt);
    else this.decide(dt);
    this.move(dt);
    this.neurons(dt);

    // --- pharynx ---
    let rate;
    if (this.pred) rate = this.state === 'FEED' ? 3.2 : 0.9 + 0.9 * this.hunt;
    else {
      rate = this.onFood ? (this.dwell ? 4.3 : 3.2) : 0.5;
      if (this.state === 'R' || this.state === 'X') rate *= 0.15;
      if (this.dauer || this.state === 'N') rate = 0;
      else {
        // energy: what the pharynx takes in from this lawn, less what moving costs.
        // Speed is paid for by the square; dwelling and pausing are cheap.
        const lawn = this.onFood ? patch.amount / (patch.amount + 0.3) : 0;
        const intake = (rate / 4.3) * lawn * 2.6;
        const burn = 0.25 + 0.3 * this.T.speed * this.T.speed * (this.dwell ? 0.45 : 1) * (this.state === 'P' ? 0.3 : 1);
        // (in plate seconds, not life-clock time: a worm crawls no faster when its life is sped up)
        // Hunger does not kill here: it stops growth and egg-making, which is how scarcity selects.
        this.E = clamp(this.E + ((intake - burn) * dt) / 110, 0, 1);
      }
    }
    this.pumpAcc += rate * dt;
    if (this.pumpAcc >= 1) {
      this.pumpAcc -= 1;
      this.act[N.MC] = 1;
      this.emit(this.pred ? 'predPump' : 'pump');
    }

    if (!this.pred && this.adult) this.eggLaying(dt, clock);
  }

  decide(dt) {
    // roaming vs dwelling: serotonin (NSM) holds the worm on food, PDF sends it off
    if (this.onFood && this.fleeT <= 0) {
      // the roaming trait tilts this switch; everyone gives up sooner on a thinning lawn
      const thin = this.patch ? 1 + 4 * Math.max(0, 0.35 - this.patch.amount) / 0.35 : 1;
      // and a hungry worm settles faster and stays longer
      const hungry = 1 - this.fed;
      if (!this.dwell && chance(((1 + 3 * hungry) / 12) / this.T.roam, dt)) this.dwell = true;
      else if (this.dwell && chance((this.T.roam * thin * (1 - 0.6 * hungry)) / 70, dt)) this.dwell = false;
    } else if (this.dwell && chance(1 / 2, dt)) this.dwell = false;

    switch (this.state) {
      case 'F': {
        let dCn = clamp(this.dC / 0.06, -2, 2);
        if (this.fleeT > 0) dCn = -dCn * 0.5;
        // area-restricted search: lots of turning just after leaving food
        // (a roamer gives up the local search sooner and runs straighter; a dweller keeps circling)
        const search = this.onFood ? 1 : (1 + (2.5 / this.T.roam) * Math.exp((-this.offFoodT * this.T.roam) / 45)) / Math.sqrt(this.T.roam);
        const rate = this.ind.rev * (1 / 22) * search * Math.exp(-0.9 * dCn) *
          (this.dwell ? 1.5 : 1) * (1 + 2.5 * this.threat);
        // nosing into a lawn it has learned to avoid: back out again
        if (this.onShunned && chance(1.2, dt)) this.reverse(true);
        else if (chance(rate, dt)) this.reverse(false);
        else if (this.dwell && chance(1 / 7, dt)) this.enter('P', rnd(1, 4));
        break;
      }
      case 'P':
        if (this.stateT > this.stateDur) this.enter('F');
        break;
      case 'R':
        if (this.stateT > this.stateDur) {
          if (this.inward || Math.random() < (this.escape ? 0.9 : 0.5)) this.turn();
          else this.enter('F');
        }
        break;
      case 'T':
        if (this.stateT > this.stateDur) this.enter('F');
        break;
    }
  }

  decidePred(dt) {
    switch (this.state) {
      case 'F':
        if (chance(1 / 30, dt)) this.reverse(false);
        break;
      case 'P':
      case 'FEED':
        if (this.stateT > this.stateDur) this.enter('F');
        break;
      case 'R':
        if (this.stateT > this.stateDur) {
          if (this.inward || Math.random() < 0.5) this.turn();
          else this.enter('F');
        }
        break;
      case 'T':
        if (this.stateT > this.stateDur) this.enter('F');
        break;
    }
  }

  move(dt) {
    const sim = this.sim, L = this.L, st = this.state;
    let v = 0;
    if (st === 'F') {
      if (this.pred) v = (this.turf ? 0.13 + 0.17 * this.hunt : 0.22) * L;   // grazing; patrolling when roused; travelling
      else v = (this.dwell ? 0.08 : 0.27) * L * (this.fleeT > 0 ? 1.45 : 1) * (this.boostT > 0 ? 1.4 : 1);
      v *= this.ind.speed;
    } else if (st === 'T') v = 0.22 * L;
    else if (st === 'R') v = -(this.escape ? 0.5 : 0.33) * L;

    const targetAmp = this.ind.amp * (st === 'T' ? 0.4 : 1);
    this.ampNow += (targetAmp - this.ampNow) * Math.min(1, dt / 0.25);

    const h = this.head;
    if (st === 'F') {
      this.heading += gauss() * Math.sqrt(dt) * 0.13;
      // weathervane: curve gently up the odour gradient
      const nx = -Math.sin(this.heading), ny = Math.cos(this.heading);
      const g = (this.smell(h.x + nx * 12, h.y + ny * 12) - this.smell(h.x - nx * 12, h.y - ny * 12)) / 24;
      let wv = clamp(g / 0.003, -1.5, 1.5) * 0.3;
      if (this.fleeT > 0) wv *= -0.6;
      const t = this.pred ? this.turf : null;
      if (!t) this.heading += wv * dt * (this.pred ? 1.6 : 1);
      else {
        // a hunter holds its lawn. Roused by an adult worm on it, it patrols the thick edge;
        // otherwise it grazes, only turning back when it nears the edge. It does not give chase.
        const rx = h.x - t.x, ry = h.y - t.y, d = Math.hypot(rx, ry) || 1;
        if (this.hunt > 0.25) {
          const ring = 0.8 * t.r, pull = clamp((ring - d) / (0.35 * t.r), -1, 1);
          const tx = (-ry / d) * this.patrolDir + (rx / d) * pull * 1.3, ty = (rx / d) * this.patrolDir + (ry / d) * pull * 1.3;
          this.heading += clamp(angDiff(Math.atan2(ty, tx), this.heading), -1, 1) * (0.5 + 0.9 * this.hunt) * dt;
        } else if (d > 0.72 * t.r) {
          this.heading += clamp(angDiff(Math.atan2(-ry, -rx), this.heading), -1, 1) * 0.9 * dt;
        }
      }
    } else if (st === 'T') {
      this.heading += this.turnRate * dt;
    } else if (st === 'R') {
      this.tailHeading += gauss() * Math.sqrt(dt) * 0.1;
    }

    if (v !== 0) {
      const dist = v * dt, ds = this.ds, lam = L * 0.62;
      const pts = this.pts;
      this.frac += Math.abs(dist) / ds;
      this.phase += (TAU * dist) / lam;
      const s = Math.sin(this.phase);
      if (dist > 0) {
        this.curTh = this.heading + this.ampNow * s;
        while (this.frac >= 1) {
          this.frac -= 1;
          const p = pts[NPTS - 1];
          pts.push({ x: p.x + ds * Math.cos(this.curTh), y: p.y + ds * Math.sin(this.curTh) });
          pts.shift();
        }
      } else {
        this.curTh = this.tailHeading + this.ampNow * s;
        while (this.frac >= 1) {
          this.frac -= 1;
          const p = pts[0];
          pts.unshift({ x: p.x + ds * Math.cos(this.curTh), y: p.y + ds * Math.sin(this.curTh) });
          pts.pop();
        }
      }
      // each half body-wave is one step of this worm's sequencer
      const sign = s >= 0 ? 1 : -1;
      if (sign !== this.waveSign) {
        this.waveSign = sign;
        this.emit('wave', { side: sign > 0 ? 'D' : 'V', rev: dist < 0 });
      }
    }

    // dish wall: a nose touch is an ASH event
    const lead = st === 'R' ? this.pts[0] : this.pts[NPTS - 1];
    const d = Math.hypot(lead.x, lead.y);
    if (d > R - 22) {
      if (st === 'R') this.enter('F');
      else if (st === 'F' || st === 'T') {
        this.act[N.ASH] = Math.max(this.act[N.ASH], 0.6);
        this.emit('sense', { n: 'nose' });
        this.reverse(false, true);
      }
    }
  }

  neurons(dt) {
    const a = this.act, st = this.state;
    const to = (i, target, tau) => { a[i] += (target - a[i]) * Math.min(1, dt / tau); };
    const fwd = st === 'F' ? 1 : st === 'T' ? 0.6 : st === 'P' ? 0.2 : 0;
    const rev = st === 'R' ? 1 : 0;
    const off = clamp(-this.dC / 0.06, 0, 1), on = clamp(this.dC / 0.06, 0, 1);
    to(N.AWC, off, 0.4);
    to(N.AWA, on, 0.4);
    to(N.ASE, on * 0.8, 0.6);
    to(N.ASH, this.threat * 0.35, 0.7);
    to(N.AVM, 0, 0.6);
    to(N.ALM, 0, 0.6);
    to(N.PLM, 0, 0.6);
    to(N.AIY, Math.max(on, fwd * 0.3), 0.5);
    to(N.AIB, Math.max(rev * 0.8, off), 0.4);
    to(N.RIM, rev, 0.35);
    to(N.AVA, rev, 0.25);
    to(N.AVE, rev * 0.9, 0.3);
    to(N.AVB, fwd, 0.3);
    to(N.RIB, fwd * 0.9, 0.4);
    to(N.PVC, fwd * 0.8, 0.35);
    const turning = st === 'T' ? 1 : 0;
    to(N.SMD, Math.max(turning * (this.turnSide < 0 ? 1 : 0.3), fwd * 0.3 * Math.abs(Math.sin(this.phase))), 0.2);
    to(N.RIV, turning * (this.turnSide > 0 ? 1 : 0.15), 0.25);
    to(N.NSM, this.dwell ? 1 : 0.05, 2.5);
    to(N.PVP, this.dwell ? 0.1 : 0.85, 2.5);
    to(N.MC, 0, 0.07);
    to(N.M3, a[N.MC] * 0.8, 0.1);
    to(N.HSN, this.eggActive ? 0.75 : 0.03, 0.5);
    to(N.VC, 0, 0.35);
    to(N.vm, 0, 0.5);

    if (!this.pred) {
      if (a[N.AWC] > 0.55 && this.senseCool.AWC <= 0) { this.senseCool.AWC = 1.4; this.emit('sense', { n: 'AWC' }); }
      if (a[N.AWA] > 0.55 && this.senseCool.AWA <= 0) { this.senseCool.AWA = 1.4; this.emit('sense', { n: 'AWA' }); }
    }
  }

  // HSN flips the circuit between a long quiet phase and a short active one.
  // Inside the active phase the vulval muscles twitch, and some twitches
  // release an egg. Eggs waiting in the uterus make the active phase likelier.
  eggLaying(dt, clock) {
    // eggs are made from food: none on an empty gut, and a big worm's big eggs come slower
    this.eggAcc += ((dt * clock) / 150) * this.fed / Math.pow(this.T.size, 0.8);
    if (this.eggAcc >= 1 && this.eggs < 12) { this.eggAcc = 0; this.eggs++; this.E = Math.max(0, this.E - Math.min(0.06, 0.15 / clock)); }
    if (!this.eggActive) {
      const stretch = clamp(this.eggs / 6, 0, 1.6);
      // (a worm kept off a lawn by bites lays its eggs out in the open)
      const rate = ((this.onFood || this.shunT > 0 ? 1 : 0.15) * stretch * clock) / 1200;
      if (this.eggs > 0 && this.state !== 'X' && chance(rate, dt)) {
        this.eggActive = true;
        this.eggT = (rnd(70, 150)) / clock;
        this.motif = 0;
        this.emit('eggPhase', { on: true });
      }
    } else {
      this.eggT -= dt;
      if (chance(clock / 6, dt)) {
        this.act[N.VC] = 1;
        this.act[N.HSN] = 1;
        this.emit('twitch', { step: this.motif++ });
      }
      if (this.eggs > 0 && chance(clock / 20, dt)) {
        this.eggs--;
        this.act[N.vm] = 1;
        this.act[N.VC] = 1;
        this.sim.layEgg(this);
      }
      if (this.eggT <= 0 || this.eggs === 0) {
        this.eggActive = false;
        this.emit('eggPhase', { on: false });
      }
    }
  }

  // Body outline source: NPTS+1 points, tail tip first, sliding smoothly
  // between track points.
  body(out) {
    const p = this.pts, n = NPTS, f = this.frac, ds = this.ds;
    out.length = 0;
    if (this.state === 'R') {
      out.push({ x: p[0].x + f * ds * Math.cos(this.curTh), y: p[0].y + f * ds * Math.sin(this.curTh) });
      for (let i = 0; i < n - 1; i++) out.push(p[i]);
      out.push({ x: p[n - 1].x + (p[n - 2].x - p[n - 1].x) * f, y: p[n - 1].y + (p[n - 2].y - p[n - 1].y) * f });
    } else {
      out.push({ x: p[0].x + (p[1].x - p[0].x) * f, y: p[0].y + (p[1].y - p[0].y) * f });
      for (let i = 1; i < n; i++) out.push(p[i]);
      out.push({ x: p[n - 1].x + f * ds * Math.cos(this.curTh), y: p[n - 1].y + f * ds * Math.sin(this.curTh) });
    }
    return out;
  }
}

export class Sim {
  constructor(cfg = {}) {
    this.cfg = Object.assign({ maxWorms: 10, clock: 5, autoFeed: true, autoReseed: true, mutation: 0, food: 1 }, cfg);
    this.reset();
  }

  // how far a lawn goes: the Food setting (scarce 0.45, plenty 1, rich 2) on top of a base
  // chosen so that "plenty" keeps a full plate fed with only the odd lean spell
  get foodScale() { return 1.6 * (this.cfg.food ?? 1); }

  // the population's traits right now: mean and spread of each, and how many generations in
  traitStats() {
    const live = this.worms.filter((w) => !w.dead);
    const out = { n: live.length, gen: 0, lines: new Set(live.map((w) => w.line)).size, founded: this.nextLine };
    for (const G of GENES) {
      let m = 0, v = 0;
      for (const w of live) m += w.genes[G.id];
      m = live.length ? m / live.length : 0;
      for (const w of live) v += (w.genes[G.id] - m) ** 2;
      out[G.id] = { mean: m, sd: live.length ? Math.sqrt(v / live.length) : 0 };
    }
    for (const w of live) out.gen += w.gen / live.length;
    return out;
  }

  reset() {
    this.time = 0;
    this.nextId = 0;
    this.nextLine = 0;
    this.worms = [];   // C. elegans
    this.preds = [];   // Pristionchus
    this.eggs = [];
    this.patches = [];
    this.traps = [];
    this.events = [];
    this.keySeq = [0, 3, 4, 5, 1, 2];
    this.keyI = 0;
    this.feedT = 0;
    this.reseedT = 0;
    this.stats = { born: 0, eaten: 0, trapped: 0, aged: 0, bites: 0, eggs: 0 };
  }

  seed({ worms = 6, preds = 1, traps = 1 } = {}) {
    this.reset();
    const a0 = rnd(TAU);
    this.addPatch(Math.cos(a0) * 210, Math.sin(a0) * 210, 105);
    this.addPatch(Math.cos(a0 + 2.4) * 230, Math.sin(a0 + 2.4) * 230, 90);
    for (let i = 0; i < traps; i++) {
      const a = a0 + 4.3 + i * 1.1;
      this.addTrap(Math.cos(a) * rnd(220, 300), Math.sin(a) * rnd(220, 300));
    }
    for (let i = 0; i < worms; i++) {
      const a = rnd(TAU), r = rnd(0, 170);
      this.addWorm({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    for (let i = 0; i < preds; i++) this.addPredator();
    this.events.length = 0;
  }

  odor(x, y, _z, skip) {
    let c = 0;
    for (const p of this.patches) {
      if (p === skip) continue;
      const dx = x - p.x, dy = y - p.y;
      c += p.amount * Math.exp(-(dx * dx + dy * dy) / (2 * p.sig * p.sig));
    }
    return c;
  }

  patchAt(x, y) {
    for (const p of this.patches) {
      const dx = x - p.x, dy = y - p.y;
      if (dx * dx + dy * dy < p.r * p.r) return p;
    }
    return null;
  }

  addPatch(x, y, r = 95) {
    const d = Math.hypot(x, y), max = R - r * 0.6;
    if (d > max) { x *= max / d; y *= max / d; }
    const key = this.keySeq[this.keyI++ % this.keySeq.length];
    const p = { id: this.nextId++, x, y, r, sig: r * 2.2, amount: 0.92, key, seed: Math.random() };
    this.patches.push(p);
    if (this.patches.length > 5) {
      // the thinnest lawn gives way
      let low = this.patches[0];
      for (const q of this.patches) if (q !== p && q.amount < low.amount) low = q;
      this.patches.splice(this.patches.indexOf(low), 1);
    }
    this.events.push({ type: 'patch', patch: p });
    return p;
  }

  liveCount() {
    let n = 0;
    for (const w of this.worms) if (!w.dead) n++;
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
    const w = new Worm(this, Object.assign({ voiceIdx: this.pickVoice() }, o));
    this.worms.push(w);
    return w;
  }

  addPredator() {
    const a = rnd(TAU);
    const w = new Worm(this, {
      kind: 'pristionchus', x: Math.cos(a) * (R - 90), y: Math.sin(a) * (R - 90), heading: a + Math.PI + rnd(-0.6, 0.6),
    });
    this.preds.push(w);
    this.events.push({ type: 'arrive', w });
    return w;
  }

  removePredator() {
    const w = this.preds.pop();
    if (w) this.events.push({ type: 'gone', w });
  }

  addTrap(x, y) {
    const d = Math.hypot(x, y);
    if (d > R - 110) { x *= (R - 110) / d; y *= (R - 110) / d; }
    const t = { id: this.nextId++, x, y, hyphae: [], rings: [], tips: [] };
    const branches = 5 + Math.floor(rnd(3));
    for (let b = 0; b < branches; b++) {
      let a = (b / branches) * TAU + rnd(-0.3, 0.3), px = x, py = y;
      const segs = 3 + Math.floor(rnd(3));
      for (let s = 0; s < segs; s++) {
        a += rnd(-0.55, 0.55);
        const len = rnd(16, 30);
        const nx = px + Math.cos(a) * len, ny = py + Math.sin(a) * len;
        t.hyphae.push({ x1: px, y1: py, x2: nx, y2: ny });
        if (Math.random() < 0.35) {
          const sa = a + (Math.random() < 0.5 ? 1 : -1) * rnd(0.6, 1.2), sl = rnd(10, 22);
          t.hyphae.push({ x1: nx, y1: ny, x2: nx + Math.cos(sa) * sl, y2: ny + Math.sin(sa) * sl });
        }
        px = nx; py = ny;
      }
      t.tips.push({ x: px, y: py, a });
    }
    for (let i = 0; i < 4 && i < t.tips.length; i++) this.growRing(t);
    this.traps.push(t);
    if (this.traps.length > 4) this.traps.shift();
    return t;
  }

  growRing(t) {
    const free = t.tips.filter((p) => !p.used);
    if (!free.length || t.rings.length >= 7) return;
    const tip = free[Math.floor(rnd(free.length))];
    tip.used = true;
    const r = 15;
    t.rings.push({ x: tip.x + Math.cos(tip.a) * r, y: tip.y + Math.sin(tip.a) * r, r, cool: 0, glow: 0, held: null });
  }

  layEgg(w) {
    const p = w.pts[NPTS >> 1];
    const fertile = this.liveCount() + this.eggs.filter((e) => e.fertile).length < this.cfg.maxWorms;
    const egg = {
      id: this.nextId++, x: p.x + rnd(-4, 4), y: p.y + rnd(-4, 4), t: 0, rot: rnd(TAU),
      fertile, hatch: rnd(330, 420), key: w.key, hue: w.hue,
      genes: inherit(w.genes, this.cfg.mutation), gen: w.gen + 1, line: w.line,
    };
    this.eggs.push(egg);
    this.stats.eggs++;
    this.events.push({ type: 'egg', w, egg });
  }

  // Hunters hold lawns. Each takes the lawn it is standing on and keeps it until it is grazed out.
  // An adult worm on that lawn rouses it to patrol the edge; larvae and other hunters do not.
  tendTurf(dt) {
    for (const p of this.preds) {
      const here = this.patchAt(p.head.x, p.head.y, p.head.z);
      if (here && here !== p.turf) { p.turf = here; this.events.push({ type: 'turf', p }); }
      else if (p.turf && !this.patches.includes(p.turf)) p.turf = null;
      let adult = 0;
      if (p.turf) for (const w of this.worms) if (!w.dead && w.size >= 0.85 && !w.dauer && this.patchAt(w.head.x, w.head.y, w.head.z) === p.turf) { adult = 1; break; }
      p.hunt += (adult - p.hunt) * Math.min(1, dt / (adult ? 0.8 : 2.5));
      if (chance(1 / 45, dt)) p.patrolDir = -p.patrolDir;
    }
  }

  // The chance that a contact becomes a bite. Adults are bitten to defend food: hardly at all where
  // there is none, most where it is scarce, less as it gets plentiful. Larvae are bitten as prey:
  // most where there is no food, less as it gets plentiful.
  biteProb(p, w) {
    const lawn = this.patchAt(p.head.x, p.head.y, p.head.z), A = lawn ? lawn.amount : 0;
    if (w.L >= 64) return lawn ? clamp(0.95 - 0.7 * A, 0.25, 0.8) : 0.12;
    return lawn ? 0.85 - 0.45 * A : 0.9;
  }

  bite(p, w) {
    p.biteCool = 5;
    p.act[N.ASH] = 0; // (predator has no need of it; keeps display honest)
    const lawn = this.patchAt(p.head.x, p.head.y, p.head.z);
    // small bodies die of one bite, big ones survive it: what matters is length, not age
    const kill = !w.dauer && Math.random() < clamp(1.6 - w.L / 40, 0, 0.85);
    this.stats.bites++;
    this.events.push({ type: 'bite', p, w, kill });
    if (kill) {
      this.stats.eaten++;
      w.die('eaten');
      if (!lawn || Math.random() < 0.81) p.enter('FEED', 6); else p.enter('P', 0.8);   // on a lawn it does not always bother to eat
    } else {
      w.bitten(lawn, Math.random() < 0.65);   // about two bites in three drive an adult off the lawn
      p.enter('P', 0.8);
    }
  }

  step(dt) {
    this.time += dt;
    const clock = this.cfg.clock;

    // lawns regrow slowly and thin out when grazed
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const p = this.patches[i];
      p.amount += 0.004 * this.foodScale * p.amount * (1 - p.amount) * dt;
      if (p.amount < 0.1) {   // grazed out (a worm cannot feed below 0.08, so a lawn must not linger there)
        this.patches.splice(i, 1);
        this.events.push({ type: 'patchGone', patch: p });
      }
    }
    const food = this.foodScale;
    if (this.cfg.autoFeed && this.patches.length < (food > 2.4 ? 3 : 2)) {
      this.feedT += dt;
      if (this.feedT > 14 / food) {
        this.feedT = 0;
        for (let tries = 0; tries < 20; tries++) {
          const a = rnd(TAU), r = rnd(60, R - 150), x = Math.cos(a) * r, y = Math.sin(a) * r;
          if (this.patches.every((q) => Math.hypot(q.x - x, q.y - y) > 260) || tries === 19) {
            this.addPatch(x, y, rnd(85, 110));
            break;
          }
        }
      }
    } else this.feedT = 0;

    for (const t of this.traps) for (const r of t.rings) {
      r.cool -= dt;
      r.glow += ((r.held ? 1 : 0) - r.glow) * Math.min(1, dt / 0.6);
    }

    // threat and hunting fields
    for (const w of this.worms) {
      let th = 0;
      if (!w.dead) for (const p of this.preds) {
        const d = Math.hypot(p.head.x - w.pts[NPTS >> 1].x, p.head.y - w.pts[NPTS >> 1].y);
        th = Math.max(th, clamp(1 - d / 190, 0, 1));
      }
      w.threat += (th - w.threat) * Math.min(1, dt / 0.5);
    }
    this.tendTurf(dt);

    for (const w of this.worms) w.step(dt);
    for (const p of this.preds) p.step(dt);

    // --- contacts ---
    const all = this.worms;
    for (const a of all) {
      if (a.dead || a.state === 'X') continue;
      const h = a.head;
      // fungal rings
      if ((a.state === 'F' || a.state === 'T') && a.trapImmune <= 0) {
        for (const t of this.traps) for (const r of t.rings) {
          if (r.cool > 0 || r.held) continue;
          if (Math.hypot(h.x - r.x, h.y - r.y) < r.r) {
            a.act[N.ALM] = 1; a.act[N.AVM] = 1;
            if (Math.random() < (a.adult ? 0.62 : 0.4)) {
              r.cool = 5; a.trapImmune = 4;
              this.events.push({ type: 'trap', kind: 'escape', w: a, ring: r });
              a.reverse(true);
            } else {
              r.held = a; a.heldBy = r; a.holdT = 0;
              a.enter('X');
              this.events.push({ type: 'trap', kind: 'caught', w: a, ring: r });
            }
          }
        }
      }
      if (a.state !== 'F' || a.touchCool > 0) continue;
      // nose against a hunter's body: its cuticle chemistry alone is aversive
      for (const p of this.preds) {
        const lim = (a.W + p.W) * 1.1;
        for (let j = 0; j < NPTS; j += 3) {
          const q = p.pts[j];
          if (Math.abs(q.x - h.x) < lim && Math.hypot(q.x - h.x, q.y - h.y) < lim) {
            a.act[N.ASH] = 0.8; a.touchCool = 3;
            this.events.push({ type: 'sense', n: 'nose', w: a });
            a.reverse(true);
            j = NPTS;
          }
        }
        if (a.state !== 'F') break;
      }
      if (a.state !== 'F') continue;
      for (const b of all) {
        if (b === a || b.dead) continue;
        const lim = (a.W + b.W) * 1.1;
        for (let j = 0; j < NPTS - 4; j += 3) {
          const q = b.pts[j];
          if (Math.abs(q.x - h.x) < lim && Math.hypot(q.x - h.x, q.y - h.y) < lim) {
            a.touched('ant');
            if (b.touchCool <= 0) b.touched(j < NPTS / 2 ? 'post' : 'ant');
            j = NPTS;
          }
        }
        if (a.touchCool > 0) break;
      }
    }

    // trapped worms: held, struggling, then consumed
    for (const w of all) {
      if (w.dead || w.state !== 'X') continue;
      w.holdT += dt;
      const r = w.heldBy;
      if (chance(0.008, dt)) {
        r.held = null; r.cool = 20; w.heldBy = null; w.trapImmune = 5;
        this.events.push({ type: 'trap', kind: 'freed', w, ring: r });
        w.state = 'F'; // so reverse() takes
        w.reverse(true);
      } else if (w.holdT > 24) {
        this.events.push({ type: 'trap', kind: 'consumed', w, ring: r });
        this.stats.trapped++;
        r.cool = 40;
        w.die('consumed');
        const t = this.traps.find((tr) => tr.rings.includes(r));
        if (t) this.growRing(t);
      }
    }

    // hunters bite on nose contact
    for (const p of this.preds) {
      if (p.biteCool > 0 || (p.state !== 'F' && p.state !== 'T')) continue;
      const h = p.head;
      outer: for (const w of all) {
        if (w.dead) continue;
        const lim = (p.W + w.W) * 1.15;
        for (let j = 0; j < NPTS; j += 2) {
          const q = w.pts[j];
          if (Math.abs(q.x - h.x) < lim && Math.hypot(q.x - h.x, q.y - h.y) < lim) {
            // contact is only a chance to bite; whether it does depends on the food it stands on
            p.biteCool = 3;
            if (!w.pred && Math.random() < this.biteProb(p, w)) this.bite(p, w);
            break outer;
          }
        }
      }
    }

    // eggs
    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const e = this.eggs[i];
      e.t += dt;
      if (e.fertile && e.t > e.hatch / clock) {
        this.eggs.splice(i, 1);
        const w = this.addWorm({ x: e.x, y: e.y, size: 0.28, key: e.key, genes: e.genes, gen: e.gen, line: e.line });
        this.stats.born++;
        this.events.push({ type: 'hatch', w });
      } else if (!e.fertile && e.t > 90) this.eggs.splice(i, 1);
    }

    // clear the fallen
    for (let i = all.length - 1; i >= 0; i--) {
      const w = all[i];
      if (w.dead && w.deadT > 3) {
        if (w.cause === 'age') this.stats.aged++;
        all.splice(i, 1);
      }
    }

    // an empty plate gets new arrivals
    if (this.cfg.autoReseed && this.liveCount() === 0 && !this.eggs.some((e) => e.fertile)) {
      this.reseedT += dt;
      if (this.reseedT > 12) {
        this.reseedT = 0;
        for (let i = 0; i < 3; i++) {
          const a = rnd(TAU);
          const w = this.addWorm({ x: Math.cos(a) * (R - 60), y: Math.sin(a) * (R - 60), heading: a + Math.PI });
          this.events.push({ type: 'arrive', w });
        }
      }
    } else this.reseedT = 0;
  }
}
