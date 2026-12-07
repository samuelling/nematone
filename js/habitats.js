// Nematone — the homes. Every place a worm can live in the wild world is a
// shape here: a signed distance function (negative inside), optional solid
// things inside it (stones, seeds, hollows), and a few ecological numbers.
// No DOM and no three.js, so the whole catalogue can be tested in Node.
//
// evidence:
//   'found'     wild C. elegans has been reported from this (or it is the
//               textbook example of its class: rotting fruit, thick stems,
//               compost, mushrooms, leaf litter, snails and slugs)
//   'likely'    same kind of rotting plant matter, not specifically reported
//   'relatives' tropical; reported for other Caenorhabditis species

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ---- shape building blocks: each returns f(x, y, z) -------------------------
const ell = (cx, cy, cz, rx, ry, rz) => {
  const m = Math.min(rx, ry, rz);
  return (x, y, z) => {
    const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    if (k0 < 1e-6) return -m;
    const qx = px / rx, qy = py / ry, qz = pz / rz;
    const d = (k0 * (k0 - 1)) / Math.sqrt(qx * qx + qy * qy + qz * qz);
    // inside, never claim to be deeper than the thinnest axis allows
    return k0 < 1 ? Math.max(d, (k0 - 1) * m) : d;
  };
};
// a tube through points [x, y, z, radius], radius blending along each piece
const tube = (pts) => (x, y, z) => {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    const dx = px - bx * t, dy = py - by * t, dz = pz - bz * t;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - (a[3] + (b[3] - a[3]) * t);
    if (d < best) best = d;
  }
  return best;
};
const smin2 = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
};
const blend = (k, ...fs) => (x, y, z) => {
  let d = fs[0](x, y, z);
  for (let i = 1; i < fs.length; i++) d = smin2(d, fs[i](x, y, z), k);
  return d;
};
const carve = (f, g, k) => (x, y, z) => -smin2(-f(x, y, z), g(x, y, z), k);   // f minus g
const above = (f, y0) => (x, y, z) => Math.max(f(x, y, z), y0 - y);          // keep y > y0
const ribs = (f, n, amp) => (x, y, z) => {
  const s = 1 + amp * Math.cos(n * Math.atan2(z, x));
  return f(x / s, y, z / s);
};
const rotY = (f, ang) => {
  const c = Math.cos(ang), s = Math.sin(ang);
  return (x, y, z) => f(c * x + s * z, y, -s * x + c * z);
};
const curl = (f, kx, kz = 0) => (x, y, z) => f(x, y - kx * x * x - kz * z * z, z);
const arc = (len, bend, r0, r1, n = 14, taper = 0.55) => {
  // a tube along a gentle arc in the xy plane, thinner at both ends
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n - 0.5;
    const e = 1 - Math.pow(Math.abs(t) * 2, 2.4) * taper;
    pts.push([t * len, -bend * (1 - 4 * t * t) + bend * 0.5, 0, (r0 + (r1 - r0) * (i / n)) * e]);
  }
  return tube(pts);
};
const ringOf = (n, radius, y, rx, ry, rz) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    out.push({ c: [Math.cos(a) * radius, y, Math.sin(a) * radius], r: [rx, ry, rz] });
  }
  return out;
};

// ---- the catalogue --------------------------------------------------------------
// cap: how many worms it can hold (× the Workshop's "most worms")
// rich: how long it keeps feeding them (× the default rot time)
export const GROUPS = ['Orchard', 'Garden', 'Hedgerow stems', 'Compost & forest floor', 'Animals', 'Tropics'];

const DEFS = [
  // ---------------------------------------------------------------- orchard
  {
    id: 'apple', name: 'Apple', group: 'Orchard', evidence: 'found', ext: [280, 260, 280], cap: 1, rich: 1,
    blurb: 'The classic. Windfall apples in an orchard near Paris gave the first good look at wild populations.',
    shape: () => carve(carve(ell(0, 0, 0, 265, 245, 265), ell(0, 262, 0, 85, 70, 85), 50), ell(0, -262, 0, 70, 50, 70), 40),
    solids: () => ringOf(5, 46, 0, 9, 20, 9),
  },
  {
    id: 'pear', name: 'Pear', group: 'Orchard', evidence: 'likely', ext: [245, 345, 245], cap: 1, rich: 1,
    blurb: 'Soft, sweet and quick to rot: a fat base and a narrow neck to explore.',
    shape: () => blend(90, ell(0, -90, 0, 230, 215, 230), ell(0, 190, 0, 115, 150, 115)),
    solids: () => ringOf(4, 40, -70, 8, 18, 8),
  },
  {
    id: 'plum', name: 'Plum', group: 'Orchard', evidence: 'found', ext: [205, 230, 195], cap: 0.8, rich: 0.8,
    blurb: 'Rotting plums are a documented home. The stone in the middle is a wall to steer around.',
    shape: () => ell(0, 0, 0, 195, 220, 185),
    solids: () => [{ c: [0, 0, 0], r: [58, 96, 40] }],
  },
  {
    id: 'peach', name: 'Peach', group: 'Orchard', evidence: 'likely', ext: [270, 265, 265], cap: 1, rich: 1,
    blurb: 'A big furrowed stone at the heart, with a thick shell of flesh around it.',
    shape: () => carve(ell(0, 0, 0, 255, 250, 250), ell(0, 250, 0, 60, 60, 60), 40),
    solids: () => [{ c: [0, -5, 0], r: [78, 104, 62] }],
  },
  {
    id: 'cherry', name: 'Cherry', group: 'Orchard', evidence: 'likely', ext: [165, 160, 165], cap: 0.55, rich: 0.55,
    blurb: 'Tiny. A handful of worms fills it, and it is spent in minutes.',
    shape: () => carve(ell(0, 0, 0, 155, 150, 155), ell(0, 150, 0, 40, 30, 40), 25),
    solids: () => [{ c: [0, -4, 0], r: [48, 56, 42] }],
  },
  {
    id: 'fig', name: 'Fig', group: 'Orchard', evidence: 'likely', ext: [225, 300, 225], cap: 0.9, rich: 0.9,
    blurb: 'A teardrop packed with seeds. Each seed is a pebble in the way.',
    shape: () => blend(80, ell(0, -55, 0, 212, 205, 212), ell(0, 180, 0, 62, 105, 62)),
    solids: () => [...ringOf(6, 95, -70, 11, 11, 11), ...ringOf(4, 50, 10, 10, 10, 10)],
  },
  {
    id: 'orange', name: 'Orange', group: 'Orchard', evidence: 'found', ext: [275, 265, 275], cap: 1, rich: 1.1,
    blurb: 'Rotting oranges are a documented home. A pithy column runs down the middle.',
    shape: () => ell(0, 0, 0, 262, 250, 262),
    solids: () => [{ c: [0, 0, 0], r: [20, 205, 20] }],
  },
  {
    id: 'grape', name: 'Grape', group: 'Orchard', evidence: 'likely', ext: [160, 185, 160], cap: 0.55, rich: 0.5,
    blurb: 'A single fallen grape with two pips. Small, sugary and soon gone.',
    shape: () => ell(0, 0, 0, 150, 175, 150),
    solids: () => [{ c: [-26, 0, 0], r: [14, 30, 12] }, { c: [26, 6, 0], r: [14, 30, 12] }],
  },
  // ---------------------------------------------------------------- garden
  {
    id: 'tomato', name: 'Tomato', group: 'Garden', evidence: 'likely', ext: [300, 240, 300], cap: 1, rich: 0.9,
    blurb: 'A soft lobed globe that collapses fast once it splits.',
    shape: () => carve(ribs(ell(0, 0, 0, 280, 222, 280), 5, 0.045), ell(0, 228, 0, 80, 50, 80), 40),
  },
  {
    id: 'pumpkin', name: 'Pumpkin', group: 'Garden', evidence: 'likely', ext: [395, 305, 395], cap: 1.5, rich: 1.6,
    blurb: 'The biggest fruit here: ribbed, roomy, with an empty seed chamber. It feeds a crowd for a long time.',
    shape: () => carve(ribs(ell(0, 0, 0, 365, 285, 365), 10, 0.05), ell(0, 300, 0, 90, 70, 90), 50),
    solids: () => [{ c: [0, 0, 0], r: [120, 85, 120] }],
  },
  {
    id: 'squash', name: 'Butternut squash', group: 'Garden', evidence: 'likely', ext: [235, 400, 235], cap: 1.2, rich: 1.3,
    blurb: 'A round bulb and a long solid neck: two rooms joined by a corridor.',
    shape: () => blend(80, ell(0, -170, 0, 215, 205, 215), tube([[0, -60, 0, 125], [0, 250, 0, 118], [0, 262, 0, 110]])),
    solids: () => [{ c: [0, -180, 0], r: [70, 60, 70] }],
  },
  {
    id: 'courgette', name: 'Courgette', group: 'Garden', evidence: 'likely', ext: [440, 120, 120], cap: 1, rich: 1,
    blurb: 'A long straight run. Sound spreads wide from end to end.',
    fibres: 'axial',
    shape: () => tube([[-320, 0, 0, 92], [-150, 0, 0, 108], [260, 0, 0, 108], [320, 0, 0, 96]]),
  },
  {
    id: 'strawberry', name: 'Strawberry', group: 'Garden', evidence: 'likely', ext: [210, 250, 210], cap: 0.7, rich: 0.6,
    blurb: 'A soft cone. Wide at the shoulders, a tight point at the tip.',
    shape: () => tube([[0, 120, 0, 110], [0, 60, 0, 185], [0, -60, 0, 140], [0, -200, 0, 40]]),
  },
  {
    id: 'melon', name: 'Melon', group: 'Garden', evidence: 'likely', ext: [400, 345, 345], cap: 1.5, rich: 1.5,
    blurb: 'Thick sweet walls around a hollow seed cavity.',
    shape: () => ell(0, 0, 0, 385, 330, 330),
    solids: () => [{ c: [0, 0, 0], r: [170, 120, 120] }],
  },
  {
    id: 'potato', name: 'Potato', group: 'Garden', evidence: 'likely', ext: [330, 215, 235], cap: 1, rich: 1.2,
    blurb: 'A lumpy tuber gone soft in the compost. Dense and slow to give out.',
    shape: () => blend(70, ell(-90, 0, 0, 215, 190, 205), ell(130, 20, 20, 180, 165, 175), ell(0, -70, -90, 130, 110, 120)),
  },
  // ---------------------------------------------------------------- stems
  {
    id: 'hogweed', name: 'Hogweed stem', group: 'Hedgerow stems', evidence: 'found', ext: [490, 135, 135], cap: 1.1, rich: 1,
    blurb: 'Thick hollow stems of big umbellifers rot from the inside. The worms live in the wall around the hollow.',
    fibres: 'axial',
    shape: () => tube([[-360, 0, 0, 116], [0, 6, 0, 122], [360, 0, 0, 116]]),
    solids: () => [{ c: [0, 4, 0], r: [400, 44, 44] }],
  },
  {
    id: 'butterbur', name: 'Butterbur stalk', group: 'Hedgerow stems', evidence: 'found', ext: [440, 190, 115], cap: 1, rich: 0.9,
    blurb: 'A fleshy leaf stalk from a damp riverbank, curved like a bow.',
    fibres: 'axial',
    shape: () => arc(800, 120, 100, 86, 14, 0.3),
  },
  {
    id: 'comfrey', name: 'Comfrey stem', group: 'Hedgerow stems', evidence: 'found', ext: [400, 260, 110], cap: 0.9, rich: 0.8,
    blurb: 'A branching stem: one main run and a side shoot to get lost in.',
    fibres: 'axial',
    shape: () => blend(40, tube([[-360, -60, 0, 84], [0, -40, 0, 88], [360, -70, 0, 74]]), tube([[-40, -40, 0, 70], [120, 110, 0, 62], [210, 220, 0, 46]])),
  },
  {
    id: 'arum', name: 'Arum stem', group: 'Hedgerow stems', evidence: 'found', ext: [150, 420, 150], cap: 0.9, rich: 0.9,
    blurb: 'A soft upright stem of lords-and-ladies, swelling at the base. A documented home.',
    fibres: 'axial',
    shape: () => tube([[0, 380, 0, 52], [0, 200, 0, 70], [0, -120, 0, 84], [0, -270, 0, 128], [0, -300, 0, 110]]),
  },
  // ------------------------------------------------- compost and forest floor
  {
    id: 'compost', name: 'Compost heap', group: 'Compost & forest floor', evidence: 'found', ext: [450, 260, 450], cap: 1.6, rich: 2,
    blurb: 'Where the species was known from for a century. A broad mound, mostly full of waiting dauers.',
    shape: () => above(ell(0, -170, 0, 430, 400, 430), -170),
    solids: () => [{ c: [-150, -120, 60], r: [60, 40, 50] }, { c: [130, -60, -110], r: [45, 55, 45] }, { c: [40, 40, 120], r: [40, 30, 50] }],
  },
  {
    id: 'mushroom', name: 'Mushroom', group: 'Compost & forest floor', evidence: 'found', ext: [320, 330, 320], cap: 1, rich: 0.7,
    blurb: 'A decaying cap and stalk. The lab strain N2 came from mushroom compost in Bristol.',
    shape: () => blend(40, above(ell(0, 60, 0, 300, 200, 300), 60), tube([[0, 90, 0, 84], [0, -230, 0, 96], [0, -262, 0, 84]])),
  },
  {
    id: 'leaf', name: 'Leaf litter', group: 'Compost & forest floor', evidence: 'found', ext: [400, 150, 260], cap: 0.8, rich: 0.6,
    blurb: 'One curled, sodden leaf. Nearly flat: the worms live in a sheet.',
    shape: () => curl(ell(0, -50, 0, 380, 50, 235), 0.0009, 0.0006),
  },
  {
    id: 'log', name: 'Rotten log', group: 'Compost & forest floor', evidence: 'likely', ext: [440, 215, 215], cap: 1.3, rich: 1.8,
    blurb: 'Soft wood under bark: large, slow, and long-lived. A knot blocks the middle.',
    fibres: 'axial',
    shape: () => blend(50, tube([[-330, 0, 0, 185], [330, 0, 0, 195]]), tube([[60, 120, 0, 80], [110, 205, 30, 62]])),
    solids: () => [{ c: [40, 20, 0], r: [70, 80, 70] }],
  },
  // ---------------------------------------------------------------- animals
  {
    id: 'snail', name: 'Snail', group: 'Animals', evidence: 'found', ext: [460, 400, 230], cap: 0.9, rich: 0.8, hunters: false,
    blurb: 'Dauers ride on snails, and worms survive inside them. A coiled shell over a soft foot. No hunters here: Pristionchus pacificus travels on beetles and has not been found in snails.',
    shape: () => {
      // a logarithmic spiral standing on edge, whorls just touching
      const pts = [], n = 44, turns = 2.6 * TAU, phase = -1.2 - turns;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * turns, rr = 12 * Math.exp(0.18 * a);
        pts.push([-20 + Math.cos(a + phase) * rr, 70 + Math.sin(a + phase) * rr, (1 - i / n) * 70 - 20, rr * 0.5 + 8]);
      }
      return blend(30, tube(pts), tube([[-300, -235, 0, 34], [-120, -245, 0, 62], [160, -245, 0, 70], [330, -232, 0, 46]]));
    },
  },
  {
    id: 'slug', name: 'Slug', group: 'Animals', evidence: 'found', ext: [440, 170, 150], cap: 0.9, rich: 0.8, hunters: false,
    blurb: 'Worms are swallowed with rotting plants and have been recovered alive from slug guts: a moving home, and a ride. No hunters here: Pristionchus pacificus travels on beetles and has not been found in slugs.',
    fibres: 'axial',
    shape: () => tube([[-380, -30, 0, 34], [-240, -10, 30, 92], [-40, 14, 10, 124], [180, 0, -30, 106], [330, -20, -10, 66], [392, -24, 0, 40]]),
  },
  // ---------------------------------------------------------------- tropics
  {
    id: 'banana', name: 'Banana', group: 'Tropics', evidence: 'relatives', ext: [420, 200, 115], cap: 0.9, rich: 0.8,
    blurb: 'A curved run of soft pulp. In the tropics, related Caenorhabditis species take over fruit like this.',
    fibres: 'axial',
    shape: () => arc(780, 150, 100, 92, 16, 0.6),
  },
  {
    id: 'cacao', name: 'Cacao pod', group: 'Tropics', evidence: 'relatives', ext: [200, 370, 200], cap: 1.1, rich: 1.2,
    blurb: 'A ridged pod with a column of beans. Rotting pods on the forest floor teem with nematodes.',
    shape: () => ribs(ell(0, 0, 0, 180, 350, 180), 10, 0.06),
    solids: () => [...ringOf(4, 62, 120, 30, 42, 30), ...ringOf(4, 62, -90, 30, 42, 30)],
  },
  {
    id: 'pricklypear', name: 'Prickly pear', group: 'Tropics', evidence: 'relatives', ext: [215, 290, 215], cap: 0.9, rich: 1,
    blurb: 'A barrel-shaped cactus fruit. Rotting cactus has its own specialist Caenorhabditis.',
    shape: () => carve(ell(0, 0, 0, 200, 275, 200), ell(0, 280, 0, 90, 50, 90), 40),
    solids: () => [...ringOf(5, 80, 60, 12, 12, 12), ...ringOf(5, 80, -80, 12, 12, 12)],
  },
  {
    id: 'flower', name: 'Fallen flower', group: 'Tropics', evidence: 'relatives', ext: [370, 150, 370], cap: 0.8, rich: 0.5,
    blurb: 'Six rotting petals around a heart. Thin, bright and brief.',
    shape: () => {
      const petal = ell(195, 0, 0, 150, 36, 80);
      const parts = [ell(0, 0, 0, 95, 62, 95)];
      for (let i = 0; i < 6; i++) parts.push(rotY(petal, (i / 6) * TAU));
      return curl(blend(28, ...parts), 0.0011, 0.0011);
    },
  },
];

// ---- building a home ------------------------------------------------------------
function surfaceNets(f, ext, res = 46) {
  const h = (2 * Math.max(ext[0], ext[1], ext[2])) / res;
  const n = ext.map((e) => Math.ceil((2 * e) / h) + 5);
  const o = ext.map((e, i) => -(n[i] - 1) * h * 0.5);
  const [nx, ny, nz] = n;
  const val = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    val[i + nx * (j + ny * k)] = f(o[0] + i * h, o[1] + j * h, o[2] + k * h);
  }
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const pos = [], idx = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = val[i + C[c][0] + nx * (j + C[c][1] + ny * (k + C[c][2]))];
      if (v[c] < 0) neg++;
    }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of E) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += C[a][0] + (C[b][0] - C[a][0]) * t;
      sy += C[a][1] + (C[b][1] - C[a][1]) * t;
      sz += C[a][2] + (C[b][2] - C[a][2]) * t;
      m++;
    }
    cell[i + (nx - 1) * (j + (ny - 1) * k)] = pos.length / 3;
    pos.push(o[0] + (i + sx / m) * h, o[1] + (j + sy / m) * h, o[2] + (k + sz / m) * h);
  }
  const cid = (i, j, k) => cell[i + (nx - 1) * (j + (ny - 1) * k)];
  const quad = (a, b, c, d) => { if (a >= 0 && b >= 0 && c >= 0 && d >= 0) idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[i + nx * (j + ny * k)] < 0;
    if (s !== (val[i + 1 + nx * (j + ny * k)] < 0)) quad(cid(i, j - 1, k - 1), cid(i, j, k - 1), cid(i, j, k), cid(i, j - 1, k));
    if (s !== (val[i + nx * (j + 1 + ny * k)] < 0)) quad(cid(i - 1, j, k - 1), cid(i, j, k - 1), cid(i, j, k), cid(i - 1, j, k));
    if (s !== (val[i + nx * (j + ny * (k + 1))] < 0)) quad(cid(i - 1, j - 1, k), cid(i, j - 1, k), cid(i, j, k), cid(i - 1, j, k));
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

class Habitat {
  constructor(def) {
    Object.assign(this, { fibres: 'random' }, def);
    this.outer = def.shape();
    this.solids = def.solids ? def.solids() : [];
    this._solid = this.solids.map((s) => ell(s.c[0], s.c[1], s.c[2], s.r[0], s.r[1], s.r[2]));

    // mesh the skin; if the box given was too tight, grow it and try again
    let mesh;
    this.ext = def.ext.slice();
    for (let tries = 0; tries < 6; tries++) {
      mesh = surfaceNets(this.outer, this.ext);
      const reach = [0, 0, 0];
      for (let i = 0; i < mesh.pos.length; i += 3) for (let a = 0; a < 3; a++) reach[a] = Math.max(reach[a], Math.abs(mesh.pos[i + a]));
      const tight = reach.map((r, a) => r > this.ext[a] - 6);
      if (!tight.some(Boolean)) break;
      this.ext = this.ext.map((e, a) => (tight[a] ? e * 1.2 : e));
    }
    const nrm = new Float32Array(mesh.pos.length);
    let bound = 0;
    for (let i = 0; i < mesh.pos.length; i += 3) {
      // settle each vertex onto the true surface
      for (let it = 0; it < 2; it++) {
        const q = { x: mesh.pos[i], y: mesh.pos[i + 1], z: mesh.pos[i + 2] };
        const d = this.skin(q), gq = this.gradOuter(q);
        mesh.pos[i] -= gq.x * d; mesh.pos[i + 1] -= gq.y * d; mesh.pos[i + 2] -= gq.z * d;
      }
      const x = mesh.pos[i], y = mesh.pos[i + 1], z = mesh.pos[i + 2];
      const g = this.gradOuter({ x, y, z });
      nrm[i] = g.x; nrm[i + 1] = g.y; nrm[i + 2] = g.z;
      bound = Math.max(bound, Math.hypot(x, y, z));
    }
    this.mesh = { pos: mesh.pos, idx: mesh.idx, nrm };
    this.bound = bound;

    // volume, the deepest point, and how far it is from any wall
    let inside = 0, deep = null, dmin = 0;
    const N = 5000, e = this.ext;
    for (let i = 0; i < N; i++) {
      const p = { x: (Math.random() * 2 - 1) * e[0], y: (Math.random() * 2 - 1) * e[1], z: (Math.random() * 2 - 1) * e[2] };
      const d = this.field(p);
      if (d < 0) inside++;
      if (d < dmin) { dmin = d; deep = p; }
    }
    this.volume = (inside / N) * 8 * e[0] * e[1] * e[2];
    this.deep = deep || { x: 0, y: 0, z: 0 };
    this.inradius = -dmin;
    this.room = clamp(Math.cbrt(this.volume / 7.2e7), 0.65, 1.5);   // an apple is 1
  }

  // negative inside the home and outside every solid thing in it
  field(p) {
    let d = this.outer(p.x, p.y, p.z);
    for (const s of this._solid) { const q = -s(p.x, p.y, p.z); if (q > d) d = q; }
    return d;
  }
  skin(p) { return this.outer(p.x, p.y, p.z); }
  _grad(fn, p) {
    const e = 2;
    const gx = fn(p.x + e, p.y, p.z) - fn(p.x - e, p.y, p.z);
    const gy = fn(p.x, p.y + e, p.z) - fn(p.x, p.y - e, p.z);
    const gz = fn(p.x, p.y, p.z + e) - fn(p.x, p.y, p.z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    return { x: gx / l, y: gy / l, z: gz / l };
  }
  gradOuter(p) { return this._grad(this.outer, p); }
  grad(p) { return this._grad((x, y, z) => this.field({ x, y, z }), p); }

  // a random point inside, at least `margin` from any wall
  sample(margin = 10) {
    const e = this.ext, m = Math.min(margin, this.inradius * 0.8);
    for (let i = 0; i < 300; i++) {
      const p = { x: (Math.random() * 2 - 1) * e[0], y: (Math.random() * 2 - 1) * e[1], z: (Math.random() * 2 - 1) * e[2] };
      if (this.field(p) < -m) return p;
    }
    return { ...this.deep };
  }
  // push a point until it is at least `margin` inside
  pullIn(p, margin = 10) {
    const m = Math.min(margin, this.inradius * 0.8);
    let q = { x: p.x, y: p.y, z: p.z };
    for (let i = 0; i < 12; i++) {
      const d = this.field(q);
      if (d <= -m) return q;
      const g = this.grad(q);
      q = { x: q.x - g.x * (d + m), y: q.y - g.y * (d + m), z: q.z - g.z * (d + m) };
    }
    return this.field(q) < 0 ? q : { ...this.deep };
  }
  // snap a point to `lift` above the skin
  toSkin(p, lift = 0) {
    let q = { x: p.x, y: p.y, z: p.z };
    for (let i = 0; i < 4; i++) {
      const d = this.skin(q) - lift, g = this.gradOuter(q);
      q = { x: q.x - g.x * d, y: q.y - g.y * d, z: q.z - g.z * d };
    }
    return q;
  }
  skinPoint() {
    const i = Math.floor(Math.random() * (this.mesh.pos.length / 3)) * 3, m = this.mesh.pos;
    return { x: m[i], y: m[i + 1], z: m[i + 2] };
  }
}

const cache = new Map();
export const HABITATS = DEFS.map((d) => ({ id: d.id, name: d.name, group: d.group, blurb: d.blurb, evidence: d.evidence }));
export function getHabitat(id) {
  const def = DEFS.find((d) => d.id === id) || DEFS[0];
  if (!cache.has(def.id)) cache.set(def.id, new Habitat(def));
  return cache.get(def.id);
}
export function randomHabitatId(not) {
  const pool = DEFS.filter((d) => d.id !== not);
  return pool[Math.floor(Math.random() * pool.length)].id;
}
