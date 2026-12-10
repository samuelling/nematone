import { Sim, R, NPTS, GENES } from './sim.js';
import { AudioEngine, MOODS, LAYERS, STYLES } from './audio.js';
import { Renderer, drawFocus } from './render.js';
import { MidiOut } from './midi.js';
import './vendor/invisible-hands.js';

const $ = (s) => document.querySelector(s);
const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const SEAT = ['root', 'third', 'fifth', 'seventh', 'ninth'];
const noteName = (m) => NOTE[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

// ---- settings --------------------------------------------------------------
const STORE = 'nematone.v1';
const cfg = {
  world: 'dish', habitat: 'apple', journey: 'wander', worms: 6, preds: 1, mood: 'tide', style: 'rack', speed: 1, clock: 5, quant: true, bpm: 96,
  maxWorms: 12, autoFeed: true, autoReseed: true, master: 0.8, levels: {}, evolve: 'off', food: 1,
};
try { Object.assign(cfg, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { /* fresh start */ }
if (!MOODS[cfg.mood]) cfg.mood = 'tide';
if (!STYLES[cfg.style]) cfg.style = 'rack';
if (cfg.world !== 'fruit') cfg.world = 'dish';
if (cfg.journey !== 'stay') cfg.journey = 'wander';
const MUT = { off: 0, slow: 0.02, fast: 0.06 };   // mutation per birth, as a share of each trait's range
if (!(cfg.evolve in MUT)) cfg.evolve = 'off';
if (!(cfg.food > 0)) cfg.food = 1;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) { /* private mode */ } };

// ---- world -----------------------------------------------------------------
const dishSim = new Sim({ maxWorms: cfg.maxWorms, clock: cfg.clock, autoFeed: cfg.autoFeed, autoReseed: cfg.autoReseed, mutation: MUT[cfg.evolve], food: cfg.food });
let sim = dishSim;
let fruitSim = null;     // the 3D world loads only when it is chosen
let view3 = null;
let HAB = null;          // the catalogue of homes, loaded with the 3D world
const inFruit = () => sim === fruitSim && !!fruitSim;
const audio = new AudioEngine();
const midi = new MidiOut();
const view = new Renderer($('#dish'));
let clock = 0;           // seconds of real time the plate has been shown
let running = false;     // past the intro
let paused = false;
let focus = null;
const focusState = {};

audio.mood = cfg.mood;
audio.styleId = cfg.style;
audio.quant = cfg.quant;
audio.bpm = cfg.bpm;
audio.master = cfg.master;
for (const l of LAYERS) if (typeof cfg.levels[l.id] === 'number') audio.levels[l.id] = cfg.levels[l.id];
audio.mark = (lane, hue, amt, variant) => view.addMark(clock, lane, hue, amt, variant);

function seed() {
  if (fruitSim) fruitSim.journey = cfg.journey;
  sim.seed({ worms: cfg.worms, preds: cfg.preds, traps: 1, habitat: cfg.habitat });
  audio.shift = 0;
  audio.retune();
  audio.setRoom(inFruit() ? sim.hab.room : 1);
  if (inFruit()) paintHome();
  view.clearTracks();
  view.lawns.clear();
  if (view3) view3.clear();
  setFocus(null);
  wantHunters = null;
  resetEvo();
}


// ---- evolution: watch the inherited traits move ---------------------------------
const evo = { hist: [], t: 0, base: null, now: null, told: {} };
const DRIFT = {
  'size+': 'Generation by generation, the colony is growing larger-bodied.', 'size-': 'Generation by generation, the colony is growing smaller-bodied.',
  'speed+': 'The colony is getting faster.', 'speed-': 'The colony is getting slower and thriftier.',
  'caution+': 'The colony is getting warier.', 'caution-': 'The colony is getting bolder.',
  'roam+': 'The colony is getting more restless.', 'roam-': 'The colony is settling into dwelling.',
};
function resetEvo() { evo.hist.length = 0; evo.t = 0; evo.base = null; evo.now = null; evo.told = {}; }
function sampleEvo(dt) {
  evo.t += dt;
  if (evo.t < 2) return;
  evo.t = 0;
  const s = sim.traitStats();
  if (!s.n) return;
  if (!evo.base) evo.base = s;
  evo.now = s;
  evo.hist.push(s);
  if (evo.hist.length > 360) evo.hist = evo.hist.filter((_, i) => i % 2 === 1);
  if (s.gen >= 2 && s.n >= 4) for (const G of GENES) {
    const d = (s[G.id].mean - evo.base[G.id].mean) / G.span, key = G.id + (d > 0 ? '+' : '-');
    if (Math.abs(d) > 0.35 && !evo.told[key]) { evo.told[key] = true; say(DRIFT[key]); }
  }
}
const pct = (g) => { const p = Math.round((Math.exp(g) - 1) * 100); return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%'; };
function traitWords(w) {
  const out = [];
  for (const G of GENES) { const d = w.genes[G.id] / G.span; if (Math.abs(d) > 0.3) out.push(d > 0 ? G.hi : G.lo); }
  return out.length ? out.join(', ') : 'typical';
}
function drawEvo() {
  const cv = $('#evo-cv');
  if (!cv || !cv.offsetWidth) return;      // the Workshop section is closed
  const st = sim.stats, lost = [];
  if (st.eaten) lost.push(`${st.eaten} eaten`);
  if (st.aged) lost.push(`${st.aged} of old age`);
  $('#evo-head').textContent = evo.now
    ? `Generation ${evo.now.gen.toFixed(1)} · ${evo.now.lines} of ${evo.now.founded} founding lines alive` + (lost.length ? ` · lost: ${lost.join(', ')}` : '')
    : 'Waiting for worms.';
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.offsetWidth, rowH = 48, H = rowH * GENES.length;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px'; }
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  const h = evo.hist, n = h.length;
  GENES.forEach((G, r) => {
    const y0 = r * rowH, top = y0 + 18, ph = 24, mid = top + ph / 2;
    const Y = (g) => mid - (Math.max(-G.span, Math.min(G.span, g)) / G.span) * (ph / 2);
    const X = (i) => (n > 1 ? (i / (n - 1)) * (W - 2) + 1 : W - 1);
    c.font = '500 11px "IBM Plex Sans", sans-serif'; c.textBaseline = 'alphabetic';
    c.fillStyle = '#93b8d8'; c.textAlign = 'left'; c.fillText(G.name, 0, y0 + 12);
    if (evo.now) {
      const m = evo.now[G.id].mean;
      c.fillStyle = '#e6f2fb'; c.textAlign = 'right';
      c.fillText(Math.abs(m) / G.span < 0.04 ? 'as founded' : `${m > 0 ? G.hi : G.lo} ${pct(m)}`, W, y0 + 12);
    }
    c.fillStyle = 'rgba(127,216,255,0.05)'; c.fillRect(0, top, W, ph);
    c.strokeStyle = 'rgba(127,216,255,0.22)'; c.lineWidth = 1; c.setLineDash([2, 3]);
    c.beginPath(); c.moveTo(0, mid + 0.5); c.lineTo(W, mid + 0.5); c.stroke(); c.setLineDash([]);
    if (n < 2) return;
    c.beginPath();
    for (let i = 0; i < n; i++) c.lineTo(X(i), Y(h[i][G.id].mean + h[i][G.id].sd));
    for (let i = n - 1; i >= 0; i--) c.lineTo(X(i), Y(h[i][G.id].mean - h[i][G.id].sd));
    c.closePath(); c.fillStyle = 'rgba(127,216,255,0.16)'; c.fill();
    c.beginPath();
    for (let i = 0; i < n; i++) c.lineTo(X(i), Y(h[i][G.id].mean));
    c.strokeStyle = '#7fd8ff'; c.lineWidth = 1.5; c.stroke();
    c.beginPath(); c.arc(X(n - 1) - 1, Y(h[n - 1][G.id].mean), 2.5, 0, 6.2832); c.fillStyle = '#e6f2fb'; c.fill();
  });
}
const applyEvo = () => { for (const s of [dishSim, fruitSim]) if (s) { s.cfg.mutation = MUT[cfg.evolve]; s.cfg.food = cfg.food; } };

// ---- Invisible Hands: let other apps move this one, and hear it back ------------------
// https://linglab.org/invisiblehands/ . Every value on the wire is 0..1.
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lin = (v, lo, hi) => lo + v * (hi - lo), unlin = (x, lo, hi) => clamp01((x - lo) / (hi - lo));
const expo = (v, lo, hi) => lo * Math.pow(hi / lo, v), unexpo = (x, lo, hi) => clamp01(Math.log(x / lo) / Math.log(hi / lo));
const pick = (v, n) => Math.min(n - 1, Math.floor(v * n)), unpick = (i, n) => (i + 0.5) / n;
const MOOD_IDS = Object.keys(MOODS), STYLE_IDS = Object.keys(STYLES);
let wantHunters = null;    // a remote hand's hunter count; null = nobody is holding it
const trig = (fire) => { let last = 0; return (v) => { if (v > 0.5 && last <= 0.5) fire(); last = v; }; };
const levelParam = (l) => ({
  id: 'level-' + l.id, label: l.name + ' level',
  get: () => clamp01(audio.levels[l.id]),
  set: (v) => { audio.setLevel(l.id, v); if (knobs['level-' + l.id]) knobs['level-' + l.id].value = v; },
});
// what this plate offers to others as modulation: its ecology, moment to moment
const outs = { population: 0, food: 0, threat: 0, hunt: 0, reversing: 0, dwelling: 0, wave: 0.5, laying: 0, bite: 0, dauers: 0, 'trait-size': 0.5, 'trait-speed': 0.5, 'trait-caution': 0.5, 'trait-roam': 0.5 };
function updateOuts(dt) {
  let live = 0, rev = 0, dwell = 0, lay = 0, dau = 0, threat = 0, first = null;
  for (const w of sim.worms) {
    if (w.dead) continue;
    live++;
    if (w.dauer) { dau++; continue; }
    if (!first) first = w;
    if (w.state === 'R') rev++;
    if (w.dwell) dwell++;
    if (w.eggActive) lay++;
    if (w.threat > threat) threat = w.threat;
  }
  let hunt = 0, food = 0;
  for (const q of sim.preds) if (q.hunt > hunt) hunt = q.hunt;
  for (const q of sim.patches) food += q.amount;
  const act = Math.max(1, live - dau), k = Math.min(1, dt / 0.35);
  const ease = (key, target) => { outs[key] += (clamp01(target) - outs[key]) * k; };
  ease('population', live / (inFruit() ? sim.cap : sim.cfg.maxWorms));
  ease('food', inFruit() ? sim.reserve : food / 4.6);   // dish: lawns standing; wild: what the home has left
  ease('threat', threat);
  ease('hunt', hunt);
  ease('reversing', rev / act);
  ease('dwelling', dwell / act);
  ease('laying', lay ? 1 : 0);
  ease('dauers', live ? dau / live : 0);
  outs.bite *= Math.exp(-dt / 0.45);
  if (evo.now) for (const G of GENES) ease('trait-' + G.id, 0.5 + (0.5 * evo.now[G.id].mean) / G.span);   // where evolution has taken the colony
  const lead = focus && !focus.dead ? focus : first;
  outs.wave = lead ? 0.5 + 0.5 * Math.sin(lead.phase) : 0.5;   // one worm's body wave: a living LFO
}
let huntersT = 0;
function tendHunters(dt) {
  if (wantHunters === null) return;
  huntersT += dt;
  if (huntersT < 0.4) return;
  huntersT = 0;
  if (inFruit()) sim.wantPreds = wantHunters;
  if (sim.preds.length < wantHunters && !noHunters()) sim.addPredator();
  else if (sim.preds.length > wantHunters) { sim.preds.pop(); }
}
// ---- Invisible Dongles: instruments and effects from other apps ------------------------
// https://linglab.org/invisibledongles/ . Sealed dongles only, loaded from that site (same origin on linglab.org;
// ?dongles=<base> points elsewhere). Only their manifests load here; each sound engine loads when it is first used.
// If the site can't be reached in a few seconds, Nematone runs as before.
const DG_BASE = new URL(new URLSearchParams(location.search).get('dongles') || '/invisibledongles/', location.href).href;
const DG_INSTRUMENTS = [['glass', null], ['acoustic', null], ['frisky', null], ['orbitakt', null]];
const DG_EFFECTS = [['crest', 'Adult, narrow'], ['pitch', 'Deep'], ['vocoder', 'Low drone'], ['scratch', 'Hands off']];
const DG_PARTS = [['pad', 'Chord voices'], ['bass', 'Body-wave bass'], ['egg', 'Egg-laying'], ['pred', 'Hunters\u2019 bites']];
const addScript = (src) => new Promise((ok, no) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = no; document.head.append(el); });
const DG = await Promise.race([
  (async () => {
    if (!globalThis.InvisibleDongles) await addScript(DG_BASE + 'invisible-dongles.js');
    const all = await Promise.all([...DG_INSTRUMENTS, ...DG_EFFECTS].map(async ([id, pre]) => {
      const d = await InvisibleDongles.load(null, `${DG_BASE}dongles/${id}/dongle.json`, { sealedOnly: true });
      d.preset(pre || (d.presets[0] && d.presets[0].name));
      d.sleep(true);
      return d;
    }));
    return Object.fromEntries(all.map((d) => [d.id, d]));
  })(),
  new Promise((ok) => setTimeout(() => ok(null), 5000)),
]).catch((err) => { console.warn('dongles', err); return null; });
cfg.dongles = cfg.dongles && typeof cfg.dongles === 'object' ? cfg.dongles : {};
cfg.fx = Array.isArray(cfg.fx) ? cfg.fx : [];
const qsFx = new URLSearchParams(location.search).get('fx');
if (qsFx != null) cfg.fx = qsFx.split(',').filter(Boolean);
for (const [part] of DG_PARTS) {
  const q = new URLSearchParams(location.search).get('dg-' + part);
  if (q != null) cfg.dongles[part] = q;
}

const hands = globalThis.InvisibleHands.create({
  app: 'nematone',
  name: 'Nematone',
  stateHz: 10,
  params: [
    { id: 'speed', label: 'Plate speed', get: () => unexpo(cfg.speed, 0.25, 4), set: (v) => { cfg.speed = expo(v, 0.25, 4); } },
    { id: 'lifeClock', label: 'Life clock', get: () => unexpo(cfg.clock, 1, 20), set: (v) => { cfg.clock = expo(v, 1, 20); dishSim.cfg.clock = cfg.clock; if (fruitSim) fruitSim.cfg.clock = cfg.clock; } },
    { id: 'tempo', label: 'Tempo', get: () => unlin(cfg.bpm, 60, 150), set: (v) => { cfg.bpm = Math.round(lin(v, 60, 150)); audio.setBpm(cfg.bpm); $('#bpm').value = cfg.bpm; $('#bpm-out').textContent = cfg.bpm; } },
    { id: 'voicing', label: 'Voicing', get: () => unpick(STYLE_IDS.indexOf(cfg.style), STYLE_IDS.length),
      set: (v) => { const id = STYLE_IDS[pick(v, STYLE_IDS.length)]; if (id !== cfg.style) { cfg.style = id; audio.setStyle(id); paintOpts(); paintHint(); } } },
    { id: 'scale', label: 'Scale', get: () => unpick(MOOD_IDS.indexOf(cfg.mood), MOOD_IDS.length),
      set: (v) => { const id = MOOD_IDS[pick(v, MOOD_IDS.length)]; if (id !== cfg.mood) { cfg.mood = id; audio.mood = id; audio.retune(); paintOpts(); paintHint(); } } },
    ...LAYERS.map(levelParam),
    { id: 'echo', label: 'Echo', get: () => audio.echo, set: (v) => { audio.setEcho(v); if (knobs.echo) knobs.echo.value = v; } },
    { id: 'space', label: 'Space', get: () => audio.space, set: (v) => { audio.setSpace(v); if (knobs.space) knobs.space.value = v; } },
    { id: 'hunters', label: 'Hunters (0 to 4)', get: () => Math.min(1, (wantHunters ?? sim.preds.length) / 4), set: (v) => { wantHunters = Math.round(lin(clamp01(v), 0, 4)); } },
    { id: 'zoom', label: 'Zoom', get: () => (inFruit() ? unexpo(view3.getZoom(), 2.2, 0.4) : unlin(view.userZoom || 1, 1, 3)),
      set: (v) => { if (inFruit()) view3.setZoom(expo(v, 2.2, 0.4)); else view.userZoom = lin(v, 1, 3); } },
    { id: 'spin', label: 'Spin (in the wild)', get: () => (view3 ? unlin(view3.spin, -4, 4) : unlin(0.35, -4, 4)), set: (v) => { if (view3) view3.spin = lin(v, -4, 4); } },
    { id: 'food', label: 'Food supply', get: () => unexpo(cfg.food, 0.45, 2), set: (v) => { cfg.food = expo(v, 0.45, 2); applyEvo(); paintOpts(); } },
    { id: 'feed', label: 'Drop food', kind: 'trig', get: () => 0, set: trig(feedNow) },
    { id: 'worm', label: 'Add a worm', kind: 'trig', get: () => 0, set: trig(addWormNow) },
    { id: 'visitor', label: 'Visitor: fungus or isopod', kind: 'trig', get: () => 0, set: trig(visitorNow) },
    { id: 'follow', label: 'Follow the next worm', kind: 'trig', get: () => 0, set: trig(followNext) },
    { id: 'moveOn', label: 'Next home (in the wild)', kind: 'trig', get: () => 0, set: trig(() => moveOnNow()) },
    ...(DG ? Object.values(DG).flatMap((d) => d.handsParams()) : []),
  ],
  outs: Object.keys(outs).map((id) => ({
    id, get: () => outs[id],
    label: { population: 'Population', food: 'Food left', threat: 'Threat', hunt: 'Hunt', reversing: 'Worms reversing', dwelling: 'Worms dwelling', wave: 'Body wave', laying: 'Egg-laying', bite: 'Bite', dauers: 'Dauers', 'trait-size': 'Evolved body size', 'trait-speed': 'Evolved speed', 'trait-caution': 'Evolved caution', 'trait-roam': 'Evolved roaming' }[id],
  })),
});
seed();

async function setWorld(world) {
  if (world === 'fruit') {
    if (!view3) {
      try {
        const [s3, r3, hb] = await Promise.all([import('./sim3d.js'), import('./render3d.js'), import('./habitats.js')]);
        HAB = hb;
        buildHomePickers();
        fruitSim = new s3.Sim3({ maxWorms: Math.max(cfg.maxWorms, 18), clock: cfg.clock, autoFeed: cfg.autoFeed, autoReseed: cfg.autoReseed, mutation: MUT[cfg.evolve], food: cfg.food });
        view3 = new r3.Renderer3($('#fruit'), $('#dish'));
      } catch (err) {
        console.error(err);
        say('The 3D fruit could not start in this browser.');
        world = 'dish';
      }
    }
  }
  cfg.world = world;
  document.body.classList.toggle('fruit', world === 'fruit');
  if (view3) view3.controls.enabled = world === 'fruit';
  sim = world === 'fruit' ? fruitSim : dishSim;
  audio.panScale = world === 'fruit' ? 1.6 : 1;
  window.nematone.sim = sim;
  setFocus(null);
  paintOpts();
  updateCounts();
  showStep();
}

// ---- the catalogue of homes ------------------------------------------------------
const EVIDENCE = { found: 'Wild C. elegans is known from this.', likely: 'The same kind of rot it is known from; not specifically reported.', relatives: 'Tropical: reported for close relatives of C. elegans.' };
function buildHomePickers() {
  const box = $('#home-opts'), sel = $('#habitat-sel');
  if (box.childElementCount) return;
  const mk = (id, label) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.val = id; b.textContent = label; return b; };
  box.append(mk('random', 'Surprise me'));
  sel.innerHTML = '<option value="random">Surprise me</option>';
  for (const g of HAB.GROUPS) {
    const h = document.createElement('h3'); h.textContent = g; box.append(h);
    const og = document.createElement('optgroup'); og.label = g; sel.append(og);
    for (const d of HAB.HABITATS.filter((x) => x.group === g)) {
      box.append(mk(d.id, d.name));
      const o = document.createElement('option'); o.value = d.id; o.textContent = d.name; og.append(o);
    }
  }
}
function paintHome() {
  const d = sim.hab;
  $('#home-blurb').innerHTML = `<b>${d.name}.</b> ${d.blurb} <i>${EVIDENCE[d.evidence]}</i>`;
  $('#habitat-sel').value = cfg.habitat;
  $('#habitat-note').textContent = `Now: ${d.name}. ${EVIDENCE[d.evidence]}`;
}

// ---- one line of narration ---------------------------------------------------
let lineT = 0;
function say(text) {
  const el = $('#line');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(lineT);
  lineT = setTimeout(() => el.classList.remove('on'), 2600);
}
const lawnName = (key) => NOTE[(audio.deg(key, 3)) % 12];

function narrate(e) {
  switch (e.type) {
    case 'bite': say(e.kill ? 'A larva is taken.' : 'Bitten. It bolts from the lawn.'); break;
    case 'hatch': say('An egg hatches. A new, higher voice.'); break;
    case 'turf': say('A hunter takes a lawn and holds it.'); break;
    case 'trap':
      if (e.kind === 'caught') say('Snared in a fungal ring. One held note.');
      else if (e.kind === 'freed') say('It tears free.');
      else if (e.kind === 'consumed') say('The fungus keeps it.');
      break;
    case 'eggPhase': if (e.on) say('Egg-laying wakes: listen for the high figure.'); break;
    case 'patch': say(`A new lawn, in ${lawnName(e.patch.key)}.`); break;
    case 'patchGone': say('A lawn is grazed bare.'); break;
    case 'death': if (e.cause === 'age') say(e.w.pred ? 'An old hunter dies.' : 'An old worm goes quiet.'); break;
    case 'predLeave': sayOnce('predLeave', 'Crowded, a young hunter turns dauer and crawls away.'); break;
    case 'predHatch': sayOnce('predHatch', 'A young hunter hatches: no killing mouth yet, it only grazes.'); break;
    case 'adult': if (e.w.pred) say(e.w.eu ? 'A young hunter matures with the wide, killing mouth.' : 'A young hunter matures narrow-mouthed: a grazer.'); break;
    case 'arrive': if (e.w.pred) say(e.w.eu ? 'A hunter arrives, wide-mouthed: it can kill larvae.' : 'A hunter arrives, narrow-mouthed: it will only graze.'); break;
    case 'dauer': sayOnce('dauer', 'Crowded and short of food, a young larva seals itself into a dauer.'); break;
    case 'recover': sayOnce('recover', 'A dauer finds food and wakes.'); break;
    case 'nictate': sayOnce('nictate', 'A dauer climbs to the skin, stands on its tail and waves.'); break;
    case 'carrier': say('An isopod wanders across the skin.'); break;
    case 'board': say('A dauer catches a ride.'); break;
    case 'carrierGone': if (e.riders) say(`The isopod carries ${e.riders} dauer${e.riders === 1 ? '' : 's'} away.`); break;
    case 'newFruit': if (!e.first) { say(`${e.n} dauer${e.n === 1 ? '' : 's'} land on ${article(e.hab.name)}, a fifth higher.`); paintHome(); } break;
    case 'arrivals': say('Nobody is left. An isopod brings three dauers somewhere new.'); break;
  }
}
const article = (name) => (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name.toLowerCase();
const said = {};
function sayOnce(key, text) {
  if (clock - (said[key] ?? -99) < 20) return;
  said[key] = clock;
  say(text);
}

// ---- main loop -----------------------------------------------------------------
let last = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000);
  last = ts;
  if (!paused) {
    clock += dt;
    let left = dt * (running ? cfg.speed : 1);
    while (left > 1e-6) {
      const h = Math.min(1 / 60, left);
      sim.step(h);
      left -= h;
    }
    const v3 = inFruit();
    for (const e of sim.events) {
      if (e.type === 'bite') outs.bite = 1;
      if (v3) view3.onEvent(e); else view.onEvent(e);
      if (running) { audio.handle(e); narrate(e); }
    }
    sim.events.length = 0;
    if (running) audio.sync(sim, dt);
    updateOuts(dt);
    tendHunters(dt);
    sampleEvo(dt);
  } else sim.events.length = 0;

  if (focus && (focus.dead || !sim.worms.includes(focus))) setFocus(null);
  if (inFruit()) {
    view3.draw(sim, paused ? 0 : dt, clock, focus);
    view.drawOverlay(clock, sim.fade());
  } else view.draw(sim, paused ? 0 : dt, clock, focus);
  if (focus) updateFocusPanel();
  if (Math.floor(ts / 400) !== Math.floor((ts - dt * 1000) / 400)) { updateCounts(); drawEvo(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function updateCounts() {
  const parts = [];
  const fruit = inFruit();
  if (fruit) parts.push(`${sim.hab.name.toLowerCase()} · home ${sim.fruitNo}`);
  const n = sim.liveCount();
  parts.push(`${n} worm${n === 1 ? '' : 's'}`);
  { const d = sim.dauerCount(); if (d) parts.push(`${d} dauer${d === 1 ? '' : 's'}`); }
  const eggs = sim.eggs.filter((e) => e.fertile).length;
  if (eggs) parts.push(`${eggs} egg${eggs === 1 ? '' : 's'}`);
  { const live = sim.preds.filter((p) => !p.dead), young = live.filter((p) => !p.adult).length, n = live.length - young;
    if (n) parts.push(`${n} hunter${n === 1 ? '' : 's'}`);
    if (young) parts.push(`${young} young hunter${young === 1 ? '' : 's'}`); }
  if (evo.now && evo.now.gen >= 1) parts.push(`generation ${Math.round(evo.now.gen)}`);
  if (sim.patches.length) parts.push((fruit ? 'blooms ' : 'lawns ') + sim.patches.map((p) => lawnName(p.key)).join(' '));
  $('#counts').textContent = parts.join(' · ');
  $('#pred-out').textContent = sim.preds.length;
}

// ---- focus -------------------------------------------------------------------
function setFocus(w) {
  focus = w;
  audio.focusId = w ? w.id : -1;
  $('#focus').hidden = !w;
  delete focusState.q;
}
function updateFocusPanel() {
  const w = focus;
  drawFocus($('#focus-cv'), w, noteName(audio.padMidi(w)), focusState);
  if (w.pred) {
    $('#focus-text').innerHTML = `Pristionchus · ${!w.adult ? 'young: mouth not yet formed' : w.eu ? 'wide mouth: kills larvae' : 'narrow mouth: grazes only'}<br>${w.state === 'FEED' ? 'feeding on a kill' : w.turf ? (w.hunt > 0.25 ? 'patrolling its lawn' : 'holding a lawn') : 'looking for a lawn'}`;
    return;
  }
  const mode = w.state === 'N' ? 'nictating' : w.dauer ? 'waiting' : w.fleeT > 0 ? 'fleeing' : w.wary > 0.3 && w.onFood ? 'feeding from the rim' : w.dwell ? 'dwelling' : 'roaming';
  const stage = w.dauer ? 'dauer' : w.adult ? `${w.eggs} egg${w.eggs === 1 ? '' : 's'} aboard` : w.fed < 0.05 && !w.onFood ? 'larva, arrested' : 'larva';
  const learned = w.wary > 0.3 ? ' · has learned the bites' : w.bites ? ` · bitten ${w.bites}×` : '';
  $('#focus-text').innerHTML = `${SEAT[w.voiceIdx]} of ${lawnName(w.key)}<br>${mode} · ${stage}${learned}<br>gen ${w.gen} · ${traitWords(w)}`;
}
$('#focus-close').addEventListener('click', () => setFocus(null));

// ---- pointer -------------------------------------------------------------------
const cv = $('#dish');
let down = null;
cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
cv.addEventListener('pointerup', (e) => {
  if (!down || !running) { down = null; return; }
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  down = null;
  if (moved > 12) return;
  if (inFruit()) {
    const best = view3.pick(e.clientX, e.clientY, sim);
    if (best) { setFocus(best === focus ? null : best); return; }
    if (focus) { setFocus(null); return; }
    const p = view3.dropPoint(e.clientX, e.clientY);
    sim.addPatch(p.x, p.y, p.z, 55 + Math.random() * 25);
    return;
  }
  const p = view.toWorld(e.clientX, e.clientY);
  let best = null, bd = Math.max(26, 24 / view.s);
  for (const w of sim.worms) {
    if (w.dead) continue;
    for (let j = 0; j < NPTS; j += 3) {
      const d = Math.hypot(w.pts[j].x - p.x, w.pts[j].y - p.y);
      if (d < bd) { bd = d; best = w; }
    }
  }
  if (best) { setFocus(best === focus ? null : best); return; }
  if (focus) { setFocus(null); return; }
  if (Math.hypot(p.x, p.y) < R - 20) sim.addPatch(p.x, p.y, 70 + Math.random() * 30);
});
window.addEventListener('resize', () => { view.resize(); if (view3) view3.resize(); });
// ---- "What?": what this is, in plain words ----
const what = $('#what');
let whatFrom = null;
function openWhat() { whatFrom = document.activeElement; what.hidden = false; $('#what-close').focus(); }
function closeWhat() { what.hidden = true; if (whatFrom && whatFrom.focus) whatFrom.focus(); }
$('#what-btn').addEventListener('click', openWhat);
document.querySelectorAll('[data-what]').forEach((b) => b.addEventListener('click', openWhat));
$('#what-close').addEventListener('click', closeWhat);
what.addEventListener('click', (e) => { if (e.target === what) closeWhat(); });
$('#what-real').addEventListener('click', () => {
  closeWhat();
  $('#workshop').hidden = false;
  const d = $('#real-sum').parentElement;
  d.open = true;
  d.scrollIntoView({ block: 'start' });
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !what.hidden) { closeWhat(); return; }
  if (e.key === 'Escape') { setFocus(null); $('#workshop').hidden = true; }
  if (e.key === ' ' && running && e.target === document.body) { e.preventDefault(); togglePause(); }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.suspend();
  else if (running && !paused) { audio.resume(); keepAwake(); }
  last = performance.now();
});

// a long-running piece should not let the screen sleep
let wake = null;
async function keepAwake() {
  try { if (navigator.wakeLock && !document.hidden) wake = await navigator.wakeLock.request('screen'); } catch (err) { wake = null; }
}

function togglePause() {
  paused = !paused;
  $('#btn-pause').textContent = paused ? 'Play' : 'Pause';
  if (paused) { audio.suspend(); midi.allOff(); } else audio.resume();
}

// ---- dock ----------------------------------------------------------------------
const noHunters = () => inFruit() && sim.hab.hunters === false;
const NO_HUNTERS = 'No hunters here: Pristionchus is not known from snails or slugs.';
function addWormNow() {
  if (sim.liveCount() >= 30) return;
  if (inFruit()) {
    sim.addWorm({ size: 0.75 });
    say('A young worm wriggles out of the flesh.');
  } else {
    const a = Math.random() * Math.PI * 2;
    sim.addWorm({ x: Math.cos(a) * (R - 70), y: Math.sin(a) * (R - 70), heading: a + Math.PI });
    say('A worm crawls in from the edge.');
  }
}
function visitorNow() {   // dish: a fungus; wild: an isopod
  if (inFruit()) { if (sim.callCarrier) sim.callCarrier(); return; }
  const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 220;
  sim.addTrap(Math.cos(a) * r, Math.sin(a) * r);
  say('A ring-forming fungus takes hold.');
}
function feedNow() {
  if (inFruit()) { const q = sim.hab.sample(40); sim.addPatch(q.x, q.y, q.z, 55 + Math.random() * 25); return; }
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 120);
  sim.addPatch(Math.cos(a) * r, Math.sin(a) * r, 70 + Math.random() * 30);
}
function followNext() {   // step the close-up through the worms, then let go
  const live = sim.worms.filter((w) => !w.dead);
  const i = live.indexOf(focus);
  setFocus(i + 1 < live.length ? live[i + 1] : null);
}
$('#dock').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (!act) return;
  if (act === 'worm') addWormNow();
  else if (act === 'carrier' || act === 'fungus') visitorNow();
  else if (act === 'hunter') {
    wantHunters = null;
    if (noHunters()) say(NO_HUNTERS);
    else if (sim.preds.length < 8) sim.addPredator(); else say('Eight hunters is plenty.');
  } else if (act === 'pause') togglePause();
  else if (act === 'workshop') $('#workshop').hidden = !$('#workshop').hidden;
});

// ---- guided start ----------------------------------------------------------------
let step = 0;
const steps = [...document.querySelectorAll('.step')];
const moodOpts = $('#mood-opts');
for (const [id, m] of Object.entries(MOODS)) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.val = id;
  b.innerHTML = `<b>${m.name}</b><span>${m.hint}</span>`;
  moodOpts.append(b);
}
for (const [id, st] of Object.entries(STYLES)) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.val = id;
  b.innerHTML = `<b>${st.name}</b><span>${st.hint}</span>`;
  $('#style-opts').append(b);
}
function paintOpts() {
  for (const box of document.querySelectorAll('.opts, .seg, .homes')) {
    const key = box.dataset.key;
    if (!key) continue;
    for (const b of box.querySelectorAll('button')) b.classList.toggle('sel', String(cfg[key]) === b.dataset.val);
  }
}
const liveSteps = () => steps.filter((s) => !s.dataset.world || s.dataset.world === cfg.world);
function showStep() {
  const list = liveSteps();
  step = Math.min(step, list.length - 1);
  steps.forEach((s) => { s.hidden = s !== list[step]; });
  $('#step-count').textContent = `Step ${step + 1} of ${list.length}`;
  $('#back').disabled = step === 0;
  $('#next').textContent = step === list.length - 1 ? 'Begin' : 'Next';
}
$('#intro').addEventListener('click', async (e) => {
  const b = e.target.closest('.opts button, .homes button');
  if (!b) return;
  const key = b.closest('[data-key]').dataset.key;
  if (key === 'world') {
    await setWorld(b.dataset.val);
    seed();
    save();
    return;
  }
  if (key === 'habitat') {
    cfg.habitat = b.dataset.val;
    seed(); // the home turns behind the card
    paintOpts(); save();
    return;
  }
  if (key === 'mood' || key === 'style') {
    cfg[key] = b.dataset.val;
    if (key === 'mood') audio.mood = cfg.mood; else audio.setStyle(cfg.style);
    paintOpts(); paintHint(); save();
    // audition: this tap is the gesture that lets sound start
    try { await audio.start(); audio.preview(); } catch (err) { /* no sound yet */ }
    return;
  }
  cfg[key] = Number(b.dataset.val);
  seed(); // the plate behind the card previews the choice
  paintOpts(); save();
});
$('#back').addEventListener('click', () => { step = Math.max(0, step - 1); showStep(); });
$('#next').addEventListener('click', async () => {
  if (step < liveSteps().length - 1) { step++; showStep(); return; }
  // iOS: play even with the ringer switch on silent
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (err) { /* older Safari */ }
  try { await audio.start(); } catch (err) { say('Sound could not start in this browser.'); }
  keepAwake();
  audio.midi = midi;
  // leave room to breed: eggs only hatch while the plate is under its cap
  if (cfg.maxWorms < cfg.worms + 4) {
    cfg.maxWorms = Math.min(30, cfg.worms + 4);
    dishSim.cfg.maxWorms = cfg.maxWorms;
    $('#maxWorms').value = cfg.maxWorms;
    $('#maxWorms-out').textContent = cfg.maxWorms;
    save();
  }
  seed();
  running = true;
  $('#intro').classList.add('gone');
  $('#dock').hidden = false;
  setTimeout(() => { $('#intro').style.display = 'none'; }, 800);
});
showStep();

// ---- workshop --------------------------------------------------------------------
$('#ws-close').addEventListener('click', () => { $('#workshop').hidden = true; });

const mix = $('#mix');
const knobs = {};        // Workshop inputs by Invisible Hands id, so the screen follows remote moves
const slider = (label, value, on, hid, max = 1.2) => {
  const row = document.createElement('label');
  row.className = 'row';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', min: 0, max, step: 0.01, value });
  input.addEventListener('input', () => { on(Number(input.value)); if (hid) hands.recenter(hid); });
  row.append(name, input);
  mix.append(row);
  if (hid) { knobs[hid] = input; name.append(hands.tag(hid)); }
};
slider('Master', cfg.master, (v) => { cfg.master = v; audio.setMaster(v); save(); });
for (const l of LAYERS) {
  slider(l.name, audio.levels[l.id], (v) => { cfg.levels[l.id] = v; audio.setLevel(l.id, v); save(); }, 'level-' + l.id);
}
slider('Echo', audio.echo, (v) => audio.setEcho(v), 'echo', 1);
slider('Space', audio.space, (v) => audio.setSpace(v), 'space', 1);

// ---- Dongles: which part an instrument plays, and the effect chain on the whole plate ----------
let fxChain = null;
if (!DG) {
  $('#dg-sec').hidden = true;
} else {
  const voices = $('#dg-voices'), knobsBox = $('#dg-knobs'), panels = {};
  const used = () => new Set(Object.values(cfg.dongles));
  const drawKnobs = () => {
    knobsBox.textContent = '';
    for (const [part, label] of DG_PARTS) {
      const id = cfg.dongles[part];
      if (!id || !DG[id]) continue;
      const det = document.createElement('details');
      const sum = document.createElement('summary'); sum.textContent = `${DG[id].name} (${label.toLowerCase()})`;
      if (!panels[id]) panels[id] = InvisibleDongles.panel(DG[id], { hands });
      det.append(sum, panels[id]); knobsBox.append(det);
    }
  };
  const sels = {};
  const assign = (part, id) => {
    if (id && DG[id]) {
      for (const [p] of DG_PARTS) if (p !== part && cfg.dongles[p] === id) { delete cfg.dongles[p]; audio.setDongle(p, null); sels[p].value = ''; }
      cfg.dongles[part] = id;
    } else delete cfg.dongles[part];
    audio.setDongle(part, id && DG[id] ? DG[id] : null);
    drawKnobs(); save();
  };
  for (const [part, label] of DG_PARTS) {
    const row = document.createElement('label'); row.className = 'row';
    const name = document.createElement('span'); name.textContent = label;
    const sel = document.createElement('select'); sel.setAttribute('aria-label', label + ' played by');
    sel.append(new Option('Its own sound', ''));
    for (const [id] of DG_INSTRUMENTS) if (DG[id]) sel.append(new Option(DG[id].name, id));
    sel.value = DG[cfg.dongles[part]] ? cfg.dongles[part] : '';
    sel.addEventListener('change', () => assign(part, sel.value));
    sels[part] = sel; row.append(name, sel); voices.append(row);
  }
  // restore saved choices (the engines load when sound starts)
  for (const [part] of DG_PARTS) { const id = cfg.dongles[part]; if (DG[id] && DG_INSTRUMENTS.some(([i]) => i === id)) audio.setDongle(part, DG[id]); else delete cfg.dongles[part]; }
  drawKnobs();
  fxChain = InvisibleDongles.chain({
    dongles: DG_EFFECTS.map(([id]) => DG[id]).filter(Boolean), order: cfg.fx, empty: 'pass', hands,
    label: 'Effects on the whole plate', onchange: (o) => { cfg.fx = o; save(); },
  });
  $('#dg-chain').append(fxChain.el);
}
audio.onStart = (a) => { if (fxChain) fxChain.connect(a.ctx, a.post, a.ctx.destination); else a.post.connect(a.ctx.destination); };

const moodSeg = $('#mood-seg');
for (const [id, m] of Object.entries(MOODS)) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.val = id; b.textContent = m.name;
  moodSeg.append(b);
}
const styleSeg = $('#style-seg');
for (const [id, st] of Object.entries(STYLES)) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.val = id; b.textContent = st.name;
  styleSeg.append(b);
}
const paintHint = () => {
  $('#mood-hint').textContent = MOODS[cfg.mood].hint;
  $('#style-hint').textContent = STYLES[cfg.style].hint;
};
$('#workshop').addEventListener('click', async (e) => {
  const b = e.target.closest('.seg button');
  if (!b) return;
  const key = b.parentElement.dataset.key;
  if (key === 'world') {
    if (b.dataset.val === cfg.world) return;
    await setWorld(b.dataset.val);
    seed();
    save();
    say(cfg.world === 'fruit' ? 'Out in the wild.' : 'Back to the dish.');
    return;
  }
  if (key === 'journey') {
    cfg.journey = b.dataset.val;
    if (fruitSim) fruitSim.journey = cfg.journey;
    paintOpts(); save();
    return;
  }
  if (key === 'mood') { cfg.mood = b.dataset.val; audio.mood = cfg.mood; audio.retune(); paintHint(); }
  else if (key === 'style') {
    cfg.style = b.dataset.val; audio.setStyle(cfg.style); paintHint();
    if (running) say(`Voicing: ${STYLES[cfg.style].name}.`); else audio.preview();
  }
  else if (key === 'evolve') { cfg.evolve = b.dataset.val; applyEvo(); }
  else {
    cfg[key] = Number(b.dataset.val);
    if (key === 'food') applyEvo();
    if (key === 'clock') { dishSim.cfg.clock = cfg.clock; if (fruitSim) fruitSim.cfg.clock = cfg.clock; }
  }
  hands.recenter({ mood: 'scale', style: 'voicing', speed: 'speed', clock: 'lifeClock', food: 'food' }[key]);
  paintOpts(); save();
});

const bind = (id, key, apply, isCheck) => {
  const el = $('#' + id), out = $('#' + id + '-out');
  if (isCheck) el.checked = cfg[key]; else el.value = cfg[key];
  if (out) out.textContent = cfg[key];
  el.addEventListener('input', () => {
    cfg[key] = isCheck ? el.checked : Number(el.value);
    if (out) out.textContent = cfg[key];
    apply(cfg[key]); save();
    if (id === 'bpm') hands.recenter('tempo');
  });
};
bind('quant', 'quant', (v) => { audio.quant = v; }, true);
bind('bpm', 'bpm', (v) => audio.setBpm(v));
bind('maxWorms', 'maxWorms', (v) => { dishSim.cfg.maxWorms = v; if (fruitSim) fruitSim.cfg.maxWorms = Math.max(v, 18); });
bind('autoFeed', 'autoFeed', (v) => { dishSim.cfg.autoFeed = v; if (fruitSim) fruitSim.cfg.autoFeed = v; }, true);
bind('autoReseed', 'autoReseed', (v) => { dishSim.cfg.autoReseed = v; if (fruitSim) fruitSim.cfg.autoReseed = v; }, true);

$('#pred-plus').addEventListener('click', () => { wantHunters = null; hands.recenter('hunters'); if (noHunters()) say(NO_HUNTERS); else if (sim.preds.length < 8) sim.addPredator(); updateCounts(); });
$('#pred-minus').addEventListener('click', () => { wantHunters = null; hands.recenter('hunters'); sim.removePredator(); updateCounts(); });
$('#new-plate').addEventListener('click', () => { seed(); say(inFruit() ? 'A fresh start.' : 'A fresh plate.'); });
const moveOnNow = () => { if (inFruit() && !sim.transition) { sim.moveOn(); say('Everyone seals up and catches a ride.'); } };
$('#call-carrier').addEventListener('click', visitorNow);
$('#move-on').addEventListener('click', moveOnNow);
$('#habitat-sel').addEventListener('change', (e) => { cfg.habitat = e.target.value; save(); if (inFruit()) { seed(); paintOpts(); } });
$('#clear-fungus').addEventListener('click', () => {
  for (const w of sim.worms) if (w.state === 'X') {
    sim.events.push({ type: 'trap', kind: 'freed', w, ring: w.heldBy });
    w.heldBy = null; w.state = 'F'; w.reverse(true);
  }
  sim.traps.length = 0;
});
$('#clear-tracks').addEventListener('click', () => view.clearTracks());

$('#midi-on').addEventListener('click', async () => {
  const sel = $('#midi-port');
  if (!midi.supported) { say('This browser has no Web MIDI.'); return; }
  let outs = [];
  try { outs = await midi.enable(); } catch (err) { say('MIDI access was declined.'); return; }
  sel.innerHTML = '<option value="">Off</option>' + outs.map((o) => `<option value="${o.id}">${o.name}</option>`).join('');
  sel.hidden = false;
  if (!outs.length) say('No MIDI outputs found.');
});
$('#midi-port').addEventListener('change', (e) => { midi.select(e.target.value); audio.retune(); });

// the Invisible Hands mark on everything a remote hand can move
const tagOn = (sel, id) => { const el = $(sel); if (el) el.append(hands.tag(id)); };
tagOn('#speed-label', 'speed');
tagOn('#clock-label', 'lifeClock');
tagOn('#bpm-label', 'tempo');
tagOn('#voicing-sum', 'voicing');
tagOn('#harmony-sum', 'scale');
tagOn('#hunters-label', 'hunters');
tagOn('#food-label', 'food');
tagOn('#call-carrier', 'visitor');
tagOn('#move-on', 'moveOn');
tagOn('#dock button[data-act="worm"]', 'worm');
tagOn('#dock button[data-act="fungus"]', 'visitor');
tagOn('#dock button[data-act="carrier"]', 'visitor');
$('#hands-panel').append(hands.panel());
$('#top').append(hands.badge());

paintOpts();
paintHint();
updateCounts();

// handle for poking at the plate from the console
window.nematone = { sim, audio, view, cfg, setWorld, hands, outs, reseed: seed, dongles: DG, get fx() { return fxChain; }, get view3() { return view3; } };
if (cfg.world === 'fruit') setWorld('fruit').then(seed);
