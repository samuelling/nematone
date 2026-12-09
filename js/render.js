// Nematone — the picture, in "Night Print": a darkfield room with a cyanotype
// plate inside it. Worms are pale photogram silhouettes with a cyan bloom,
// every neuron shares one cyan hue and flares white when it fires, the agar
// keeps long-exposure trails, and the hunter's ember is the only warm colour.

import { R, NPTS, NEURONS, N, MOTOR } from './sim.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const LAWN_HUE = [196, 206, 188, 214, 200, 184, 210];
const TS = 768;          // track canvas size
const TPAD = 30;

// palette
const NIGHT = '#02050b';
const CYAN = '#7fd8ff';
const PALE = '#e6f6ff';
const EMBER = '#ff7a45';
const C_RGB = '127,216,255';
const P_RGB = '230,246,255';
const E_RGB = '255,122,69';

function profile(t, pred) {
  // t: 0 tail tip → 1 nose. Long tapering tail, blunt head.
  if (t < 0.32) return Math.pow(t / 0.32, 0.75);
  if (t > 0.92) {
    const q = (t - 0.92) / 0.08;
    return (pred ? 0.8 : 0.62) + (pred ? 0.2 : 0.38) * Math.sqrt(1 - q * q);
  }
  return 1;
}

// Sun-print paper: soft streaky blotches, darker and lighter than the plate.
function paperTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, size, size);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const octave = (w, h, a) => {
    const s = document.createElement('canvas');
    s.width = w; s.height = h;
    const sg = s.getContext('2d'), img = sg.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    sg.putImageData(img, 0, 0);
    g.globalAlpha = a;
    g.drawImage(s, 0, 0, size, size);
  };
  octave(6, 16, 0.55);   // wide, streaky (paper coated with a brush)
  octave(12, 32, 0.35);
  octave(28, 64, 0.22);
  octave(96, 160, 0.12);
  g.globalAlpha = 1;
  const img = g.getImageData(0, 0, size, size), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i] / 255 - 0.5;
    if (v < 0) { d[i] = 5; d[i + 1] = 14; d[i + 2] = 30; d[i + 3] = Math.min(255, -v * 3.2 * 255); }
    else { d[i] = 40; d[i + 1] = 96; d[i + 2] = 156; d[i + 3] = Math.min(255, v * 1.6 * 255); }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.cam = { x: 0, y: 0, z: 1 };
    this.ripples = [];
    this.marks = [];
    this.sprites = new Map();
    this.lawns = new Map();
    this.prev = new Map();
    this.frame = 0;
    this.body = [];
    this.cx = new Float32Array(NPTS + 1);
    this.cy = new Float32Array(NPTS + 1);
    this.nx = new Float32Array(NPTS + 1);
    this.ny = new Float32Array(NPTS + 1);
    this.hw = new Float32Array(NPTS + 1);
    this.ribbonH = 62;

    this.trk = document.createElement('canvas');
    this.trk.width = this.trk.height = TS;
    this.tctx = this.trk.getContext('2d', { willReadFrequently: true });

    this.paper = paperTexture();

    // fine grain on top of the paper
    const a = document.createElement('canvas');
    a.width = a.height = 256;
    const g = a.getContext('2d');
    for (let i = 0; i < 2200; i++) {
      const v = Math.random();
      g.fillStyle = `rgba(${170 + v * 60},${205 + v * 40},255,${0.025 + Math.random() * 0.07})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
    }
    this.agar = this.ctx.createPattern(a, 'repeat');
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.cv.width = Math.round(this.w * this.dpr);
    this.cv.height = Math.round(this.h * this.dpr);
    this.ribbonH = this.w < 520 ? 54 : 64;
  }

  layout() {
    const availH = this.h - this.ribbonH;
    this.ox = this.w / 2;
    this.oy = availH / 2;
    this.base = (Math.min(this.w, availH) * 0.488) / (R + 16);
    this.s = this.base * this.cam.z;
    this.tx = this.ox - this.cam.x * this.s;
    this.ty = this.oy - this.cam.y * this.s;
  }

  toWorld(px, py) {
    return { x: (px - this.tx) / this.s, y: (py - this.ty) / this.s };
  }

  glow(color) {
    let c = this.sprites.get(color);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.14, color);
      gr.addColorStop(0.45, color + '50');
      gr.addColorStop(1, color + '00');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      this.sprites.set(color, c);
    }
    return c;
  }

  lawn(p) {
    let c = this.lawns.get(p.id);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = 320;
      const g = c.getContext('2d');
      const hue = LAWN_HUE[p.key % LAWN_HUE.length];
      // an over-exposed patch: pale, soft-edged, a little brighter at the rim
      const gr = g.createRadialGradient(160, 160, 0, 160, 160, 160);
      gr.addColorStop(0, `hsla(${hue},70%,88%,0.10)`);
      gr.addColorStop(0.78, `hsla(${hue},70%,88%,0.14)`);
      gr.addColorStop(0.92, `hsla(${hue},80%,92%,0.22)`);
      gr.addColorStop(1, `hsla(${hue},70%,88%,0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, 320, 320);
      for (let i = 0; i < 1700; i++) {
        const edge = Math.random() < 0.3;
        const r = (edge ? 0.84 + Math.random() * 0.14 : Math.sqrt(Math.random()) * 0.95) * 156;
        const a = Math.random() * TAU;
        g.fillStyle = `hsla(${hue},70%,${86 + Math.random() * 12}%,${0.1 + Math.random() * 0.35})`;
        g.beginPath();
        g.arc(160 + Math.cos(a) * r, 160 + Math.sin(a) * r, 0.5 + Math.random() * 1.0, 0, TAU);
        g.fill();
      }
      c.vis = 0;
      this.lawns.set(p.id, c);
    }
    return c;
  }

  // ripple colours: c = cyan, p = pale white, e = ember
  ripple(x, y, tone, size = 60, life = 1.2) {
    if (this.ripples.length < 80) this.ripples.push({ x, y, tone, size, life, t: 0 });
  }

  onEvent(e) {
    const w = e.w;
    const p = w ? w.pts[NPTS >> 1] : null;
    switch (e.type) {
      case 'egg': this.ripple(e.egg.x, e.egg.y, 'p', 70, 2.2); break;
      case 'bite': this.ripple(p.x, p.y, 'e', e.kill ? 150 : 100, 0.9); this.ripple(p.x, p.y, 'e', 50, 0.5); break;
      case 'sense': {
        const h = w.head;
        if (e.n === 'touch') this.ripple(h.x, h.y, 'p', 26, 0.5);
        else if (e.n === 'nose') this.ripple(h.x, h.y, 'e', 30, 0.5);
        else this.ripple(h.x, h.y, 'c', 22, 0.6);
        break;
      }
      case 'trap': this.ripple(e.ring.x, e.ring.y, 'p', e.kind === 'caught' ? 110 : 50, 1.4); break;
      case 'hatch': this.ripple(p.x, p.y, 'c', 50, 1.4); break;
      case 'state': if (e.to === 'T' && !w.pred) this.ripple(w.head.x, w.head.y, 'c', 34, 0.8); break;
      case 'patch': this.ripple(e.patch.x, e.patch.y, 'p', e.patch.r * 1.6, 2.4); break;
    }
  }

  addMark(t, lane, hue, amt, variant) {
    this.marks.push({ t, lane, hue, amt, variant });
    if (this.marks.length > 900) this.marks.splice(0, 200);
  }

  // ------------------------------------------------------------------------
  draw(sim, dt, now, focus) {
    const ctx = this.ctx, dpr = this.dpr;
    this.frame++;

    const cam = this.cam;
    let txw = 0, tyw = 0, tz = this.userZoom || 1;
    if (focus && !focus.dead) {
      const m = focus.pts[NPTS >> 1];
      txw = m.x; tyw = m.y;
      tz = this.w < 700 ? 2.7 : 2.2;
    }
    const k = Math.min(1, dt * 3);
    cam.x += (txw - cam.x) * k; cam.y += (tyw - cam.y) * k; cam.z += (tz - cam.z) * k;
    this.layout();
    const s = this.s;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = NIGHT;
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * this.tx, dpr * this.ty);
    const px = 1 / s;

    // the plate: a cyanotype print lit from the upper left
    const bg = ctx.createRadialGradient(-R * 0.22, -R * 0.3, R * 0.08, 0, 0, R * 1.05);
    bg.addColorStop(0, '#133d6b');
    bg.addColorStop(0.62, '#0a2240');
    bg.addColorStop(1, '#050d1b');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(0, 0, R + 12, 0, TAU); ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.75;
    ctx.drawImage(this.paper, -R - 20, -R - 20, 2 * R + 40, 2 * R + 40);
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = this.agar;
    ctx.fillRect(-R - 20, -R - 20, 2 * R + 40, 2 * R + 40);
    ctx.globalAlpha = 1;

    // odour blooms and lawns
    ctx.globalCompositeOperation = 'lighter';
    for (const p of sim.patches) {
      const c = this.lawn(p);
      c.vis += (1 - c.vis) * Math.min(1, dt * 0.8);
      const a = clamp(p.amount, 0, 1) * c.vis;
      const hr = p.sig * 1.4;
      const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, hr);
      gr.addColorStop(0, `rgba(${C_RGB},${0.07 * a})`);
      gr.addColorStop(1, `rgba(${C_RGB},0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(p.x - hr, p.y - hr, hr * 2, hr * 2);
      ctx.globalAlpha = clamp(0.25 + a * 0.9, 0, 1) * c.vis;
      ctx.drawImage(c, p.x - p.r * 1.03, p.y - p.r * 1.03, p.r * 2.06, p.r * 2.06);
      ctx.globalAlpha = 1;
    }
    if (this.lawns.size > 12) for (const id of this.lawns.keys()) if (!sim.patches.some((p) => p.id === id)) this.lawns.delete(id);

    // long-exposure trails
    this.updateTracks(sim);
    ctx.globalAlpha = 0.6;
    ctx.drawImage(this.trk, -R - TPAD, -R - TPAD, 2 * (R + TPAD), 2 * (R + TPAD));
    ctx.globalAlpha = 1;

    // fungal nets, like a pressed-plant photogram
    for (const t of sim.traps) {
      ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? 'rgba(200,232,255,0.42)' : 'rgba(127,216,255,0.08)';
        ctx.lineWidth = pass ? Math.max(px, 0.9) : 5;
        ctx.beginPath();
        for (const hph of t.hyphae) { ctx.moveTo(hph.x1, hph.y1); ctx.lineTo(hph.x2, hph.y2); }
        ctx.stroke();
      }
      for (const r of t.rings) {
        const ready = r.cool <= 0 && !r.held;
        const pulse = 0.5 + 0.5 * Math.sin(now * 2 + r.x);
        ctx.strokeStyle = `rgba(${P_RGB},${ready ? 0.38 + 0.18 * pulse : 0.14})`;
        ctx.lineWidth = Math.max(px, 1.5);
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
        if (r.glow > 0.02) {
          ctx.globalAlpha = r.glow * (0.6 + 0.4 * Math.sin(now * 9));
          ctx.drawImage(this.glow('#cfefff'), r.x - r.r * 3, r.y - r.r * 3, r.r * 6, r.r * 6);
          ctx.globalAlpha = 1;
        }
      }
    }

    // eggs on the agar
    for (const e of sim.eggs) {
      const near = e.fertile ? clamp(e.t / (e.hatch / sim.cfg.clock), 0, 1) : 0;
      ctx.save();
      ctx.translate(e.x, e.y); ctx.rotate(e.rot);
      if (e.fertile) {
        ctx.globalAlpha = 0.3 + 0.45 * near * (0.6 + 0.4 * Math.sin(now * (2 + near * 8)));
        ctx.drawImage(this.glow('#cfefff'), -9, -9, 18, 18);
      }
      ctx.globalAlpha = e.fertile ? 0.9 : 0.3 * clamp(1 - (e.t - 60) / 30, 0, 1);
      ctx.fillStyle = e.pred ? 'rgba(255,150,105,0.8)' : e.fertile ? `rgba(${P_RGB},0.75)` : 'rgba(150,180,210,0.5)';
      ctx.beginPath(); ctx.ellipse(0, 0, 3.4, 2.3, 0, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    for (const w of sim.worms) this.drawWorm(ctx, w, px, now);
    for (const p of sim.preds) this.drawWorm(ctx, p, px, now);

    // ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.t += dt;
      const q = r.t / r.life;
      if (q >= 1) { this.ripples.splice(i, 1); continue; }
      const e = 1 - Math.pow(1 - q, 3);
      const rgb = r.tone === 'e' ? E_RGB : r.tone === 'p' ? P_RGB : C_RGB;
      ctx.strokeStyle = `rgba(${rgb},${0.5 * (1 - q)})`;
      ctx.lineWidth = Math.max(px, 1.4 * (1 - q) + 0.3);
      ctx.beginPath(); ctx.arc(r.x, r.y, r.size * e, 0, TAU); ctx.stroke();
    }

    if (focus && !focus.dead) {
      const m = focus.pts[NPTS >> 1];
      ctx.strokeStyle = `rgba(${C_RGB},0.45)`;
      ctx.lineWidth = Math.max(px, 0.7);
      ctx.setLineDash([3, 6]);
      ctx.lineDashOffset = -now * 8;
      ctx.beginPath(); ctx.arc(m.x, m.y, focus.L * 0.72, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore(); // dish clip
    ctx.globalCompositeOperation = 'source-over';

    // glass rim
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(120,170,220,0.12)';
    ctx.beginPath(); ctx.arc(0, 0, R + 12, 0, TAU); ctx.stroke();
    ctx.lineWidth = Math.max(px, 1.2);
    ctx.strokeStyle = 'rgba(190,225,255,0.3)';
    ctx.beginPath(); ctx.arc(0, 0, R + 16.5, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,225,255,0.12)';
    ctx.beginPath(); ctx.arc(0, 0, R + 7.5, 0, TAU); ctx.stroke();
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(225,245,255,0.38)';
    ctx.beginPath(); ctx.arc(0, 0, R + 12, -2.5, -1.9); ctx.stroke();
    ctx.strokeStyle = 'rgba(225,245,255,0.13)';
    ctx.beginPath(); ctx.arc(0, 0, R + 12, 0.7, 1.05); ctx.stroke();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = ctx.createRadialGradient(this.ox, this.oy, Math.min(this.w, this.h) * 0.35, this.ox, this.oy, Math.max(this.w, this.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.w, this.h);
    this.drawRibbon(ctx, now);
  }

  // In the fruit world this canvas only carries the vignette, fades and the score.
  drawOverlay(now, fade = 0) {
    const ctx = this.ctx, dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.w, this.h);
    const cxo = this.w / 2, cyo = (this.h - this.ribbonH) / 2;
    const vg = ctx.createRadialGradient(cxo, cyo, Math.min(this.w, this.h) * 0.35, cxo, cyo, Math.max(this.w, this.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.w, this.h);
    if (fade > 0) { ctx.fillStyle = `rgba(2,5,11,${fade})`; ctx.fillRect(0, 0, this.w, this.h); }
    this.drawRibbon(ctx, now);
  }

  updateTracks(sim) {
    const t = this.tctx, sc = TS / (2 * (R + TPAD));
    t.lineCap = 'round';
    const draw = (w) => {
      if (w.dead) { this.prev.delete(w.id); return; }
      const lead = w.state === 'R' ? w.pts[0] : w.pts[NPTS - 1];
      const key = w.id, pv = this.prev.get(key);
      if (pv && pv.r === (w.state === 'R')) {
        const d = Math.hypot(lead.x - pv.x, lead.y - pv.y);
        if (d < 1.2) return;
        if (d < 40) {
          t.strokeStyle = w.pred ? `rgba(${E_RGB},0.08)` : `rgba(${C_RGB},0.1)`;
          t.lineWidth = Math.max(1.2, w.W * 1.3 * sc);
          t.beginPath();
          t.moveTo((pv.x + R + TPAD) * sc, (pv.y + R + TPAD) * sc);
          t.lineTo((lead.x + R + TPAD) * sc, (lead.y + R + TPAD) * sc);
          t.stroke();
        }
      }
      this.prev.set(key, { x: lead.x, y: lead.y, r: w.state === 'R' });
    };
    for (const w of sim.worms) draw(w);
    for (const p of sim.preds) draw(p);
    if (this.frame % 60 === 0) {
      const img = t.getImageData(0, 0, TS, TS), d = img.data;
      for (let i = 3; i < d.length; i += 4) if (d[i]) d[i] = d[i] > 2 ? d[i] - 2 : 0;
      t.putImageData(img, 0, 0);
    }
  }

  clearTracks() {
    this.tctx.clearRect(0, 0, TS, TS);
    this.prev.clear();
  }

  drawWorm(ctx, w, px, now) {
    const b = w.body(this.body), n = b.length, W = w.W;
    const cx = this.cx, cy = this.cy, nx = this.nx, ny = this.ny, hw = this.hw;
    for (let i = 0; i < n; i++) {
      const p0 = b[Math.max(0, i - 1)], p1 = b[Math.min(n - 1, i + 1)];
      let dx = p1.x - p0.x, dy = p1.y - p0.y;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      cx[i] = b[i].x; cy[i] = b[i].y;
      nx[i] = -dy; ny[i] = dx;
      hw[i] = W * profile(i / (n - 1), w.pred);
    }
    const fade = w.dead ? clamp(1 - w.deadT / 3, 0, 1) : 1;
    const born = clamp(w.age / 1.5, 0, 1);
    // a dauer is sealed, thin and still: drawn faint
    const alpha = fade * born * (w.dauer ? 0.45 : 1);
    if (alpha <= 0) return;
    const hRGB = w.pred ? E_RGB : C_RGB;

    // bloom: two soft passes along the centreline
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx[2], cy[2]);
    for (let i = 4; i < n; i += 2) ctx.lineTo(cx[i], cy[i]);
    ctx.lineWidth = W * 7;
    ctx.strokeStyle = `rgba(${hRGB},${(w.pred ? 0.03 + 0.05 * w.hunt : 0.03 + 0.04 * w.threat) * alpha})`;
    ctx.stroke();
    ctx.lineWidth = W * 3.2;
    ctx.strokeStyle = `rgba(${hRGB},${(w.pred ? 0.07 + 0.07 * w.hunt : 0.07) * alpha})`;
    ctx.stroke();

    // photogram body
    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath();
    ctx.moveTo(cx[0], cy[0]);
    for (let i = 1; i < n - 1; i++) {
      const ax = cx[i] + nx[i] * hw[i], ay = cy[i] + ny[i] * hw[i];
      const bx = cx[i + 1] + nx[i + 1] * hw[i + 1], by = cy[i + 1] + ny[i + 1] * hw[i + 1];
      ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    const e = n - 1, ang = Math.atan2(ny[e], nx[e]) - Math.PI / 2;
    ctx.arc(cx[e], cy[e], hw[e], ang + Math.PI / 2, ang - Math.PI / 2, true);
    for (let i = n - 2; i > 0; i--) {
      const ax = cx[i] - nx[i] * hw[i], ay = cy[i] - ny[i] * hw[i];
      const bx = cx[i - 1] - nx[i - 1] * hw[i - 1], by = cy[i - 1] - ny[i - 1] * hw[i - 1];
      ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    ctx.closePath();
    ctx.fillStyle = w.pred ? `rgba(255,217,199,${0.5 * alpha})` : `rgba(${P_RGB},${0.42 * alpha})`;
    ctx.fill();
    ctx.lineWidth = Math.max(px * 1.2, W * 0.32);
    ctx.strokeStyle = w.pred ? `rgba(255,224,208,${0.55 * alpha})` : `rgba(${P_RGB},${0.55 * alpha})`;
    ctx.stroke();

    const detail = W / px > 1.6;
    const at = (sHead, lat) => {
      const f = (1 - sHead) * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i;
      const off = -lat * w.ind.ventral * W * 0.56;
      this._x = cx[i] + (cx[i + 1] - cx[i]) * u + (nx[i] + (nx[i + 1] - nx[i]) * u) * off;
      this._y = cy[i] + (cy[i + 1] - cy[i]) * u + (ny[i] + (ny[i + 1] - ny[i]) * u) * off;
    };

    if (detail) {
      // gut as a darker shadow through the print
      ctx.beginPath();
      const g0 = Math.floor(n * 0.14), g1 = Math.floor(n * 0.84);
      ctx.moveTo(cx[g0], cy[g0]);
      for (let i = g0 + 1; i <= g1; i++) ctx.lineTo(cx[i], cy[i]);
      ctx.lineWidth = W * 0.6;
      ctx.strokeStyle = w.pred ? `rgba(90,35,20,${0.25 * alpha})` : `rgba(18,58,102,${0.3 * alpha})`;
      ctx.stroke();
      const pump = w.act[N.MC];
      ctx.lineWidth = Math.max(px * 0.7, W * 0.09);
      ctx.strokeStyle = `rgba(18,58,102,${(0.35 + 0.35 * pump) * alpha})`;
      at(0.066, 0); ctx.beginPath(); ctx.arc(this._x, this._y, W * (0.5 + 0.12 * pump), 0, TAU); ctx.stroke();
      at(0.135, 0); ctx.beginPath(); ctx.arc(this._x, this._y, W * (0.6 + 0.1 * pump), 0, TAU); ctx.stroke();
      if (!w.pred && w.adult) {
        ctx.fillStyle = `rgba(255,255,255,${0.7 * alpha})`;
        for (let k2 = 0; k2 < w.eggs; k2++) {
          at(0.5 + (k2 - (w.eggs - 1) / 2) * 0.034, -0.15);
          ctx.beginPath(); ctx.arc(this._x, this._y, W * 0.27, 0, TAU); ctx.fill();
        }
      }
    }

    // neurons: one cyan hue at rest; a firing cell flares to white
    ctx.globalCompositeOperation = 'lighter';
    const minR = px * 1.3;
    if (w.pred) {
      const sp = this.glow(EMBER);
      const lit = clamp(w.act[N.MC] * 0.8 + w.hunt * 0.5 + (w.state === 'FEED' ? 0.5 : 0), 0, 1.4);
      for (const sH of [0.02, 0.066, 0.135]) {
        at(sH, 0);
        const r = Math.max(minR, W * (0.9 + 1.6 * lit));
        ctx.globalAlpha = clamp(0.3 + lit, 0, 1) * alpha;
        ctx.drawImage(sp, this._x - r, this._y - r, r * 2, r * 2);
      }
    } else {
      const cyan = this.glow(CYAN), white = this.glow('#ffffff');
      for (let i = 0; i < NEURONS.length; i++) {
        const nd = NEURONS[i], a = w.act[i];
        at(nd.pos, nd.lat);
        let r = Math.max(minR, W * (0.45 + 0.9 * a));
        ctx.globalAlpha = clamp(0.28 + 0.5 * a, 0, 1) * alpha;
        ctx.drawImage(cyan, this._x - r, this._y - r, r * 2, r * 2);
        if (a > 0.35) {
          r = Math.max(minR, W * (0.6 + 1.6 * a));
          ctx.globalAlpha = clamp((a - 0.35) * 1.4, 0, 1) * alpha;
          ctx.drawImage(white, this._x - r, this._y - r, r * 2, r * 2);
        }
      }
    }
    // ventral cord: the body wave as light
    const rev = w.state === 'R';
    const fD = w.act[N.AVB], rD = w.act[N.AVA];
    const cord = this.glow(w.pred ? EMBER : CYAN);
    for (const mc of MOTOR) {
      const drive = mc.dir > 0 ? fD : rD;
      if (drive < 0.05) continue;
      for (let c = 0; c < 9; c++) {
        const sH = 0.2 + c * 0.082 + (mc.side > 0 ? 0.02 : 0);
        const ph = rev ? w.phase - (TAU * (1 - sH)) / 0.62 : w.phase - (TAU * sH) / 0.62;
        const a = drive * Math.max(0, mc.side * Math.sin(ph));
        if (a < 0.06) continue;
        at(sH, mc.side > 0 ? -0.35 : -0.7);
        const r = Math.max(minR, W * (0.35 + 1.0 * a));
        ctx.globalAlpha = clamp(a, 0, 1) * 0.75 * alpha;
        ctx.drawImage(cord, this._x - r, this._y - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawRibbon(ctx, now) {
    const h = this.ribbonH, y0 = this.h - h, w = this.w;
    ctx.fillStyle = 'rgba(3,7,15,0.82)';
    ctx.fillRect(0, y0, w, h);
    ctx.fillStyle = 'rgba(127,216,255,0.16)';
    ctx.fillRect(0, y0, w, 1);
    const lanes = ['state', 'bass', 'sense', 'eggs', 'hunt'];
    const left = 46, span = 14, lh = (h - 8) / lanes.length;
    ctx.font = '9px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < lanes.length; i++) {
      const y = y0 + 4 + lh * (i + 0.5);
      ctx.fillStyle = 'rgba(147,184,216,0.6)';
      ctx.fillText(lanes[i], 8, y);
      ctx.fillStyle = 'rgba(127,216,255,0.07)';
      ctx.fillRect(left, y, w - left, 1);
    }
    ctx.fillStyle = 'rgba(127,216,255,0.05)';
    const off = now % 1;
    for (let t = off; t < span; t += 1) ctx.fillRect(w - (t / span) * (w - left), y0 + 2, 1, h - 4);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const m of this.marks) {
      const age = now - m.t;
      if (age > span || age < 0) continue;
      const x = w - (age / span) * (w - left);
      const y = y0 + 4 + lh * (m.lane + 0.5);
      const a = (0.35 + 0.65 * m.amt) * (1 - (age / span) * 0.6);
      const fresh = clamp(1 - age * 3, 0, 1);
      const rgb = m.lane === 4 ? E_RGB : m.lane === 0 && m.variant === 1 ? P_RGB : C_RGB;
      ctx.fillStyle = `rgba(${rgb},${a})`;
      ctx.strokeStyle = `rgba(${rgb},${a})`;
      if (fresh > 0) { ctx.fillStyle = `rgba(255,255,255,${a * (0.5 + 0.5 * fresh)})`; ctx.strokeStyle = ctx.fillStyle; }
      if (m.lane === 1 || m.lane === 2) {
        // sun-print dashes
        ctx.lineWidth = 2.2;
        const yy = m.lane === 1 ? y + (m.variant ? lh * 0.2 : -lh * 0.2) : y - lh * 0.25 + m.variant * lh * 0.17;
        ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + 5 + 6 * m.amt, yy); ctx.stroke();
      } else if (m.lane === 0) ctx.fillRect(x - 1, y - lh * 0.42, m.variant === 1 ? 3 : 2, lh * 0.84);
      else if (m.lane === 3) { ctx.beginPath(); ctx.arc(x, y, m.variant === 1 ? 3 : 1.6, 0, TAU); ctx.fill(); }
      else ctx.fillRect(x - (m.variant === 2 ? 0.75 : 2), y - lh * 0.42, m.variant === 2 ? 1.5 : 4, lh * 0.84);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(230,246,255,0.55)';
    ctx.fillRect(w - 1.5, y0 + 2, 1.5, h - 4);
  }
}

// ---- the close-listening panel: this worm's loop, and its neurons ----------
const ARC = { F: [0, 0.62], R: [0.62, 0.86], T: [0.86, 1] };

export function drawFocus(cv, w, noteName, st) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = cv.clientWidth;
  if (cv.width !== Math.round(size * dpr)) { cv.width = cv.height = Math.round(size * dpr); }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const c = size / 2, rLoop = size * 0.25, rN = size * 0.385;
  const angOf = (q) => -Math.PI / 2 + q * TAU;

  let q;
  if (w.state === 'R') q = ARC.R[0] + (ARC.R[1] - ARC.R[0]) * clamp(w.stateT / (w.stateDur || 1), 0, 1);
  else if (w.state === 'T') q = ARC.T[0] + (ARC.T[1] - ARC.T[0]) * clamp(w.stateT / (w.stateDur || 1), 0, 1);
  else if (w.state === 'F') q = ARC.F[1] * (1 - Math.exp(-w.stateT / 12)) * 0.97;
  else q = st.q ?? 0;
  if (st.q === undefined) st.q = q;
  let d = q - st.q;
  if (d < -0.5) d += 1;
  st.q = (st.q + d * 0.25 + 1) % 1;

  ctx.lineCap = 'butt';
  // one hue: forward cyan, reverse white, turn pale
  const cols = { F: CYAN, R: '#ffffff', T: '#b9e6ff' };
  const active = w.state === 'P' || w.state === 'X' ? 'F' : w.state;
  for (const key of ['F', 'R', 'T']) {
    const [a, b] = ARC[key];
    ctx.strokeStyle = cols[key];
    ctx.globalAlpha = key === active ? 0.95 : 0.2;
    ctx.lineWidth = key === active ? 3 : 2;
    ctx.beginPath(); ctx.arc(c, c, rLoop, angOf(a) + 0.04, angOf(b) - 0.04); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const pa = angOf(st.q);
  const pxx = c + Math.cos(pa) * rLoop, pyy = c + Math.sin(pa) * rLoop;
  const gr = ctx.createRadialGradient(pxx, pyy, 0, pxx, pyy, 10);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, cols[active]); gr.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(pxx, pyy, 10, 0, TAU); ctx.fill();

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(236,246,255,0.96)';
  ctx.font = `italic 500 ${Math.round(size * 0.13)}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText(noteName, c, c - size * 0.025);
  ctx.fillStyle = 'rgba(147,184,216,0.85)';
  ctx.font = `${Math.round(size * 0.046)}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
  const word = { F: 'forward', R: w.escape ? 'escape' : 'reverse', T: 'turn', P: 'pause', X: 'held' }[w.state] || '';
  ctx.fillText(word, c, c + size * 0.07);

  const nn = NEURONS.length;
  ctx.font = `${Math.max(7, Math.round(size * 0.037))}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
  for (let i = 0; i < nn; i++) {
    const a = -Math.PI / 2 + (i / nn) * TAU, act = w.act[i];
    const x = c + Math.cos(a) * rN, y = c + Math.sin(a) * rN;
    ctx.globalAlpha = 0.3 + 0.7 * act;
    ctx.fillStyle = act > 0.5 ? '#ffffff' : CYAN;
    ctx.beginPath(); ctx.arc(x, y, 1.8 + act * 4.2, 0, TAU); ctx.fill();
    if (act > 0.3) {
      ctx.globalAlpha = (act - 0.3) * 0.45;
      ctx.fillStyle = CYAN;
      ctx.beginPath(); ctx.arc(x, y, 4 + act * 8, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 0.4 + 0.6 * act;
    ctx.fillStyle = '#e6f2fb';
    ctx.fillText(NEURONS[i].id, c + Math.cos(a) * (rN + size * 0.068), c + Math.sin(a) * (rN + size * 0.068));
  }
  ctx.globalAlpha = 1;
}
