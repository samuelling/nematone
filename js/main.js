import { Sim, R, NPTS } from './sim.js';
import { AudioEngine, MOODS, LAYERS, STYLES } from './audio.js';
import { Renderer, drawFocus } from './render.js';
import { MidiOut } from './midi.js';

const $ = (s) => document.querySelector(s);
const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const SEAT = ['root', 'third', 'fifth', 'seventh', 'ninth'];
const noteName = (m) => NOTE[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

// ---- settings --------------------------------------------------------------
const STORE = 'nematone.v1';
const cfg = {
  world: 'dish', habitat: 'apple', journey: 'wander', worms: 6, preds: 1, mood: 'tide', style: 'rack', speed: 1, clock: 5, quant: true, bpm: 96,
  maxWorms: 12, autoFeed: true, autoReseed: true, master: 0.8, levels: {},
};
try { Object.assign(cfg, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { /* fresh start */ }
if (!MOODS[cfg.mood]) cfg.mood = 'tide';
if (!STYLES[cfg.style]) cfg.style = 'rack';
if (cfg.world !== 'fruit') cfg.world = 'dish';
if (cfg.journey !== 'stay') cfg.journey = 'wander';
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) { /* private mode */ } };

// ---- world -----------------------------------------------------------------
const dishSim = new Sim({ maxWorms: cfg.maxWorms, clock: cfg.clock, autoFeed: cfg.autoFeed, autoReseed: cfg.autoReseed });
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
}
seed();

async function setWorld(world) {
  if (world === 'fruit') {
    if (!view3) {
      try {
        const [s3, r3, hb] = await Promise.all([import('./sim3d.js'), import('./render3d.js'), import('./habitats.js')]);
        HAB = hb;
        buildHomePickers();
        fruitSim = new s3.Sim3({ maxWorms: Math.max(cfg.maxWorms, 18), clock: cfg.clock, autoFeed: cfg.autoFeed, autoReseed: cfg.autoReseed });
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
    case 'trap':
      if (e.kind === 'caught') say('Snared in a fungal ring. One held note.');
      else if (e.kind === 'freed') say('It tears free.');
      else if (e.kind === 'consumed') say('The fungus keeps it.');
      break;
    case 'eggPhase': if (e.on) say('Egg-laying wakes: listen for the high figure.'); break;
    case 'patch': say(`A new lawn, in ${lawnName(e.patch.key)}.`); break;
    case 'patchGone': say('A lawn is grazed bare.'); break;
    case 'death': if (e.cause === 'age') say('An old worm goes quiet.'); break;
    case 'arrive': if (e.w.pred) say('A hunter arrives.'); break;
    case 'dauer': sayOnce('dauer', 'A hungry larva seals itself into a dauer.'); break;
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
      if (v3) view3.onEvent(e); else view.onEvent(e);
      if (running) { audio.handle(e); narrate(e); }
    }
    sim.events.length = 0;
    if (running) audio.sync(sim, dt);
  } else sim.events.length = 0;

  if (focus && (focus.dead || !sim.worms.includes(focus))) setFocus(null);
  if (inFruit()) {
    view3.draw(sim, paused ? 0 : dt, clock, focus);
    view.drawOverlay(clock, sim.fade());
  } else view.draw(sim, paused ? 0 : dt, clock, focus);
  if (focus) updateFocusPanel();
  if (Math.floor(ts / 400) !== Math.floor((ts - dt * 1000) / 400)) updateCounts();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function updateCounts() {
  const parts = [];
  const fruit = inFruit();
  if (fruit) parts.push(`${sim.hab.name.toLowerCase()} · home ${sim.fruitNo}`);
  const n = sim.liveCount();
  parts.push(`${n} worm${n === 1 ? '' : 's'}`);
  if (fruit) { const d = sim.dauerCount(); if (d) parts.push(`${d} dauer${d === 1 ? '' : 's'}`); }
  const eggs = sim.eggs.filter((e) => e.fertile).length;
  if (eggs) parts.push(`${eggs} egg${eggs === 1 ? '' : 's'}`);
  if (sim.preds.length) parts.push(`${sim.preds.length} hunter${sim.preds.length === 1 ? '' : 's'}`);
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
  const mode = w.state === 'N' ? 'nictating' : w.dauer ? 'waiting' : w.fleeT > 0 ? 'fleeing' : w.dwell ? 'dwelling' : 'roaming';
  const stage = w.dauer ? 'dauer' : w.adult ? `${w.eggs} egg${w.eggs === 1 ? '' : 's'} aboard` : 'larva';
  $('#focus-text').innerHTML = `${SEAT[w.voiceIdx]} of ${lawnName(w.key)}<br>${mode} · ${stage}`;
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
window.addEventListener('keydown', (e) => {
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
$('#dock').addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  if (!act) return;
  if (act === 'worm' && inFruit()) {
    sim.addWorm({ size: 0.75 });
    say('A young worm wriggles out of the flesh.');
  } else if (act === 'carrier') {
    if (sim.callCarrier) sim.callCarrier();
  } else if (act === 'worm') {
    const a = Math.random() * Math.PI * 2;
    sim.addWorm({ x: Math.cos(a) * (R - 70), y: Math.sin(a) * (R - 70), heading: a + Math.PI });
    say('A worm crawls in from the edge.');
  } else if (act === 'hunter') {
    if (sim.preds.length < 4) sim.addPredator(); else say('Four hunters is plenty.');
  } else if (act === 'fungus') {
    const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 220;
    sim.addTrap(Math.cos(a) * r, Math.sin(a) * r);
    say('A ring-forming fungus takes hold.');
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
    cfg.maxWorms = Math.min(16, cfg.worms + 4);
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
const slider = (label, value, on) => {
  const row = document.createElement('label');
  row.className = 'row';
  row.innerHTML = `${label} <input type="range" min="0" max="1.2" step="0.01" value="${value}">`;
  row.querySelector('input').addEventListener('input', (e) => on(Number(e.target.value)));
  mix.append(row);
};
slider('Master', cfg.master, (v) => { cfg.master = v; audio.setMaster(v); save(); });
for (const l of LAYERS) {
  slider(l.name, audio.levels[l.id], (v) => { cfg.levels[l.id] = v; audio.setLevel(l.id, v); save(); });
}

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
  else {
    cfg[key] = Number(b.dataset.val);
    if (key === 'clock') { dishSim.cfg.clock = cfg.clock; if (fruitSim) fruitSim.cfg.clock = cfg.clock; }
  }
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
  });
};
bind('quant', 'quant', (v) => { audio.quant = v; }, true);
bind('bpm', 'bpm', (v) => audio.setBpm(v));
bind('maxWorms', 'maxWorms', (v) => { dishSim.cfg.maxWorms = v; if (fruitSim) fruitSim.cfg.maxWorms = Math.max(v, 18); });
bind('autoFeed', 'autoFeed', (v) => { dishSim.cfg.autoFeed = v; if (fruitSim) fruitSim.cfg.autoFeed = v; }, true);
bind('autoReseed', 'autoReseed', (v) => { dishSim.cfg.autoReseed = v; if (fruitSim) fruitSim.cfg.autoReseed = v; }, true);

$('#pred-plus').addEventListener('click', () => { if (sim.preds.length < 4) sim.addPredator(); updateCounts(); });
$('#pred-minus').addEventListener('click', () => { sim.removePredator(); updateCounts(); });
$('#new-plate').addEventListener('click', () => { seed(); say(inFruit() ? 'A fresh start.' : 'A fresh plate.'); });
$('#call-carrier').addEventListener('click', () => { if (inFruit()) sim.callCarrier(); });
$('#move-on').addEventListener('click', () => { if (inFruit()) { sim.moveOn(); say('Everyone seals up and catches a ride.'); } });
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

paintOpts();
paintHint();
updateCounts();

// handle for poking at the plate from the console
window.nematone = { sim, audio, view, cfg, setWorld, reseed: seed, get view3() { return view3; } };
if (cfg.world === 'fruit') setWorld('fruit').then(seed);
