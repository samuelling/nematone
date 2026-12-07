// Nematone — the picture. Darkfield microscopy with NeuroPAL-style neurons:
// bodies are faint glass, every named neuron is a coloured point of light that
// flares when it fires, and the agar keeps a slowly fading memory of tracks.

import { R, NPTS, NEURONS, N, MOTOR } from './sim.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const KEY_HUE = [190, 330, 212, 44, 138, 282, 20];
const TS = 768;          // track canvas size
const TPAD = 30;

function profile(t, pred) {
  // t: 0 tail tip → 1 nose. Long tapering tail, blunt head.
  if (t < 0.32) return Math.pow(t / 0.32, 0.75);
  if (t > 0.92) {
    const q = (t - 0.92) / 0.08;
    return (pred ? 0.8 : 0.62) + (pred ? 0.2 : 0.38) * Math.sqrt(1 - q * q);
  }
  return 1;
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

    // agar grain
    const a = document.createElement('canvas');
    a.width = a.height = 256;
    const g = a.getContext('2d');
    for (let i = 0; i < 2600; i++) {
      const v = Math.random();
      g.fillStyle = `rgba(${150 + v * 80},${180 + v * 60},255,${0.03 + Math.random() * 0.09})`;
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
      const hue = KEY_HUE[p.key % KEY_HUE.length];
      const gr = g.createRadialGradient(160, 160, 0, 160, 160, 160);
      gr.addColorStop(0, `hsla(${hue},70%,62%,0.10)`);
      gr.addColorStop(0.8, `hsla(${hue},70%,62%,0.16)`);
      gr.addColorStop(0.93, `hsla(${hue},75%,68%,0.26)`); // lawns are thicker at the rim
      gr.addColorStop(1, `hsla(${hue},70%,62%,0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, 320, 320);
      for (let i = 0; i < 2200; i++) {
        const edge = Math.random() < 0.3;
        const r = (edge ? 0.84 + Math.random() * 0.14 : Math.sqrt(Math.random()) * 0.95) * 156;
        const a = Math.random() * TAU;
        g.fillStyle = `hsla(${hue + (Math.random() - 0.5) * 30},60%,${70 + Math.random() * 20}%,${0.12 + Math.random() * 0.4})`;
        g.beginPath();
        g.arc(160 + Math.cos(a) * r, 160 + Math.sin(a) * r, 0.5 + Math.random() * 1.1, 0, TAU);
        g.fill();
      }
      c.vis = 0;
      this.lawns.set(p.id, c);
    }
    return c;
  }

  ripple(x, y, hue, size = 60, life = 1.2, sat = 80) {
    if (this.ripples.length < 80) this.ripples.push({ x, y, hue, size, life, t: 0, sat });
  }

  // turn ecosystem events into light
  onEvent(e) {
    const w = e.w;
    const p = w ? w.pts[NPTS >> 1] : null;
    switch (e.type) {
      case 'egg': this.ripple(e.egg.x, e.egg.y, 44, 70, 2.2); break;
      case 'bite': this.ripple(p.x, p.y, 2, e.kill ? 150 : 100, 0.9, 100); this.ripple(p.x, p.y, 20, 50, 0.5, 100); break;
      case 'sense': {
        const h = w.head;
        if (e.n === 'touch') this.ripple(h.x, h.y, 40, 26, 0.5);
        else if (e.n === 'nose') this.ripple(h.x, h.y, 0, 30, 0.5);
        else if (e.n === 'AWC') this.ripple(h.x, h.y, 200, 22, 0.6);
        else if (e.n === 'AWA') this.ripple(h.x, h.y, 165, 22, 0.6);
        break;
      }
      case 'trap': this.ripple(e.ring.x, e.ring.y, 275, e.kind === 'caught' ? 110 : 50, 1.4); break;
      case 'hatch': this.ripple(p.x, p.y, 140, 50, 1.4); break;
      case 'state': if (e.to === 'T' && !w.pred) this.ripple(w.head.x, w.head.y, 50, 34, 0.8); break;
      case 'patch': this.ripple(e.patch.x, e.patch.y, KEY_HUE[e.patch.key % 7], e.patch.r * 1.6, 2.4); break;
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

    // camera
    const cam = this.cam;
    let txw = 0, tyw = 0, tz = 1;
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
    ctx.fillStyle = '#020309';
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * this.tx, dpr * this.ty);
    const px = 1 / s; // one css pixel in world units

    // the plate
    const bg = ctx.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.1, 0, 0, R * 1.05);
    bg.addColorStop(0, '#0d1626');
    bg.addColorStop(0.6, '#080e1a');
    bg.addColorStop(1, '#04070e');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(0, 0, R + 12, 0, TAU); ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = this.agar;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(-R - 20, -R - 20, 2 * R + 40, 2 * R + 40);
    ctx.globalAlpha = 1;

    // odour haloes and lawns
    ctx.globalCompositeOperation = 'lighter';
    for (const p of sim.patches) {
      const c = this.lawn(p);
      c.vis += (1 - c.vis) * Math.min(1, dt * 0.8);
      const hue = KEY_HUE[p.key % KEY_HUE.length];
      const a = clamp(p.amount, 0, 1) * c.vis;
      const hr = p.sig * 1.5;
      const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, hr);
      gr.addColorStop(0, `hsla(${hue},80%,55%,${0.10 * a})`);
      gr.addColorStop(1, `hsla(${hue},80%,55%,0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(p.x - hr, p.y - hr, hr * 2, hr * 2);
      ctx.globalAlpha = clamp(0.25 + a * 0.9, 0, 1) * c.vis;
      ctx.drawImage(c, p.x - p.r * 1.03, p.y - p.r * 1.03, p.r * 2.06, p.r * 2.06);
      ctx.globalAlpha = 1;
    }
    if (this.lawns.size > 12) for (const id of this.lawns.keys()) if (!sim.patches.some((p) => p.id === id)) this.lawns.delete(id);

    // tracks
    this.updateTracks(sim);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(this.trk, -R - TPAD, -R - TPAD, 2 * (R + TPAD), 2 * (R + TPAD));
    ctx.globalAlpha = 1;

    // fungal nets
    for (const t of sim.traps) {
      ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? 'rgba(225,205,255,0.5)' : 'rgba(150,110,255,0.10)';
        ctx.lineWidth = pass ? Math.max(px, 0.9) : 5;
        ctx.beginPath();
        for (const hph of t.hyphae) { ctx.moveTo(hph.x1, hph.y1); ctx.lineTo(hph.x2, hph.y2); }
        ctx.stroke();
      }
      for (const r of t.rings) {
        const ready = r.cool <= 0 && !r.held;
        const pulse = 0.5 + 0.5 * Math.sin(now * 2 + r.x);
        ctx.strokeStyle = `rgba(215,190,255,${ready ? 0.45 + 0.2 * pulse : 0.18})`;
        ctx.lineWidth = Math.max(px, 1.6);
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
        if (r.glow > 0.02) {
          ctx.globalAlpha = r.glow * (0.6 + 0.4 * Math.sin(now * 9));
          const sp = this.glow('#b48cff');
          ctx.drawImage(sp, r.x - r.r * 3, r.y - r.r * 3, r.r * 6, r.r * 6);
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
        ctx.globalAlpha = 0.35 + 0.4 * near * (0.6 + 0.4 * Math.sin(now * (2 + near * 8)));
        ctx.drawImage(this.glow('#ffd27a'), -9, -9, 18, 18);
      }
      ctx.globalAlpha = e.fertile ? 0.9 : 0.3 * clamp(1 - (e.t - 60) / 30, 0, 1);
      ctx.strokeStyle = e.fertile ? 'rgba(255,232,170,0.9)' : 'rgba(180,190,210,0.7)';
      ctx.lineWidth = Math.max(px, 0.6);
      ctx.beginPath(); ctx.ellipse(0, 0, 3.6, 2.4, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // animals
    for (const w of sim.worms) this.drawWorm(ctx, w, px, now);
    for (const p of sim.preds) this.drawWorm(ctx, p, px, now);

    // ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.t += dt;
      const q = r.t / r.life;
      if (q >= 1) { this.ripples.splice(i, 1); continue; }
      const e = 1 - Math.pow(1 - q, 3);
      ctx.strokeStyle = `hsla(${r.hue},${r.sat}%,70%,${0.55 * (1 - q)})`;
      ctx.lineWidth = Math.max(px, 1.4 * (1 - q) + 0.3);
      ctx.beginPath(); ctx.arc(r.x, r.y, r.size * e, 0, TAU); ctx.stroke();
    }

    if (focus && !focus.dead) {
      const m = focus.pts[NPTS >> 1];
      ctx.strokeStyle = `hsla(${focus.hue},80%,80%,0.35)`;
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
    ctx.strokeStyle = 'rgba(120,150,200,0.10)';
    ctx.beginPath(); ctx.arc(0, 0, R + 12, 0, TAU); ctx.stroke();
    ctx.lineWidth = Math.max(px, 1.2);
    ctx.strokeStyle = 'rgba(190,215,255,0.28)';
    ctx.beginPath(); ctx.arc(0, 0, R + 16.5, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,215,255,0.12)';
    ctx.beginPath(); ctx.arc(0, 0, R + 7.5, 0, TAU); ctx.stroke();
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(235,245,255,0.35)';
    ctx.beginPath(); ctx.arc(0, 0, R + 12, -2.5, -1.9); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,245,255,0.14)';
    ctx.beginPath(); ctx.arc(0, 0, R + 12, 0.7, 1.05); ctx.stroke();

    // vignette + ribbon in screen space
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = ctx.createRadialGradient(this.ox, this.oy, Math.min(this.w, this.h) * 0.35, this.ox, this.oy, Math.max(this.w, this.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.w, this.h);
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
          t.strokeStyle = w.pred ? 'hsla(14,90%,60%,0.10)' : `hsla(${w.hue},75%,72%,0.13)`;
          t.lineWidth = Math.max(1.2, w.W * 1.5 * sc);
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
    if (this.frame % 50 === 0) {
      const img = t.getImageData(0, 0, TS, TS), d = img.data;
      for (let i = 3; i < d.length; i += 4) if (d[i]) d[i] = d[i] > 3 ? d[i] - 3 : 0;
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
    const alpha = fade * born;
    if (alpha <= 0) return;

    // soft halo so bodies read against the dark field
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx[2], cy[2]);
    for (let i = 4; i < n; i += 2) ctx.lineTo(cx[i], cy[i]);
    ctx.lineWidth = W * 5.5;
    ctx.strokeStyle = w.pred
      ? `rgba(255,70,30,${(0.035 + 0.07 * w.hunt) * alpha})`
      : `hsla(${w.hue},85%,60%,${(0.045 + 0.05 * w.threat) * alpha})`;
    ctx.stroke();

    // glass body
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
    ctx.fillStyle = w.pred ? `rgba(120,40,20,${0.34 * alpha})` : `rgba(120,160,205,${0.13 * alpha})`;
    ctx.fill();
    ctx.lineWidth = Math.max(px * 0.9, W * 0.13);
    ctx.strokeStyle = w.pred
      ? `rgba(255,150,95,${0.85 * alpha})`
      : `hsla(${w.hue},60%,86%,${0.7 * alpha})`;
    ctx.stroke();

    const detail = W / px > 1.6; // only when there are pixels to spend
    const at = (sHead, lat) => {
      const f = (1 - sHead) * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i;
      const off = -lat * w.ind.ventral * W * 0.56;
      this._x = cx[i] + (cx[i + 1] - cx[i]) * u + (nx[i] + (nx[i + 1] - nx[i]) * u) * off;
      this._y = cy[i] + (cy[i + 1] - cy[i]) * u + (ny[i] + (ny[i + 1] - ny[i]) * u) * off;
    };

    if (detail) {
      // gut
      ctx.beginPath();
      const g0 = Math.floor(n * 0.14), g1 = Math.floor(n * 0.84);
      ctx.moveTo(cx[g0], cy[g0]);
      for (let i = g0 + 1; i <= g1; i++) ctx.lineTo(cx[i], cy[i]);
      ctx.lineWidth = W * 0.7;
      ctx.strokeStyle = w.pred ? `rgba(255,120,60,${0.10 * alpha})` : `rgba(255,214,150,${0.07 * alpha})`;
      ctx.stroke();
      // pharynx: two bulbs that swell with each pump
      const pump = w.act[N.MC];
      ctx.lineWidth = Math.max(px * 0.7, W * 0.09);
      ctx.strokeStyle = `rgba(255,255,255,${(0.22 + 0.5 * pump) * alpha})`;
      at(0.066, 0); ctx.beginPath(); ctx.arc(this._x, this._y, W * (0.5 + 0.12 * pump), 0, TAU); ctx.stroke();
      at(0.135, 0); ctx.beginPath(); ctx.arc(this._x, this._y, W * (0.6 + 0.1 * pump), 0, TAU); ctx.stroke();
      // eggs waiting in the uterus
      if (!w.pred && w.adult) {
        ctx.fillStyle = `rgba(255,228,160,${0.55 * alpha})`;
        for (let k2 = 0; k2 < w.eggs; k2++) {
          at(0.5 + (k2 - (w.eggs - 1) / 2) * 0.034, -0.15);
          ctx.beginPath(); ctx.arc(this._x, this._y, W * 0.27, 0, TAU); ctx.fill();
        }
      }
    }

    // neurons
    ctx.globalCompositeOperation = 'lighter';
    const minR = px * 1.3;
    if (w.pred) {
      // only its pharynx is drawn lit: that is the part of Pristionchus that is mapped
      const sp = this.glow('#ff5a36');
      const lit = clamp(w.act[N.MC] * 0.8 + w.hunt * 0.5 + (w.state === 'FEED' ? 0.5 : 0), 0, 1.4);
      for (const sH of [0.02, 0.066, 0.135]) {
        at(sH, 0);
        const r = Math.max(minR, W * (0.9 + 1.6 * lit));
        ctx.globalAlpha = clamp(0.3 + lit, 0, 1) * alpha;
        ctx.drawImage(sp, this._x - r, this._y - r, r * 2, r * 2);
      }
    } else {
      for (let i = 0; i < NEURONS.length; i++) {
        const nd = NEURONS[i], a = w.act[i];
        at(nd.pos, nd.lat);
        const r = Math.max(minR, W * (0.5 + 1.7 * a));
        ctx.globalAlpha = clamp(0.2 + 0.9 * a, 0, 1) * alpha;
        ctx.drawImage(this.glow(nd.color), this._x - r, this._y - r, r * 2, r * 2);
      }
    }
    // ventral cord: the body wave as light
    const rev = w.state === 'R';
    const fD = w.act[N.AVB], rD = w.act[N.AVA];
    for (const mc of MOTOR) {
      const drive = mc.dir > 0 ? fD : rD;
      if (drive < 0.05) continue;
      const sp = this.glow(w.pred ? '#ff8a4a' : mc.color);
      for (let c = 0; c < 9; c++) {
        const sH = 0.2 + c * 0.082 + (mc.side > 0 ? 0.02 : 0);
        const ph = rev ? w.phase - (TAU * (1 - sH)) / 0.62 : w.phase - (TAU * sH) / 0.62;
        const a = drive * Math.max(0, mc.side * Math.sin(ph));
        if (a < 0.06) continue;
        at(sH, mc.side > 0 ? -0.35 : -0.7);
        const r = Math.max(minR, W * (0.35 + 1.1 * a));
        ctx.globalAlpha = clamp(a, 0, 1) * 0.9 * alpha;
        ctx.drawImage(sp, this._x - r, this._y - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawRibbon(ctx, now) {
    const h = this.ribbonH, y0 = this.h - h, w = this.w;
    ctx.fillStyle = 'rgba(3,5,10,0.78)';
    ctx.fillRect(0, y0, w, h);
    ctx.fillStyle = 'rgba(160,190,230,0.14)';
    ctx.fillRect(0, y0, w, 1);
    const lanes = ['state', 'bass', 'sense', 'eggs', 'hunt'];
    const left = 46, span = 14, lh = (h - 8) / lanes.length;
    ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < lanes.length; i++) {
      const y = y0 + 4 + lh * (i + 0.5);
      ctx.fillStyle = 'rgba(150,175,215,0.45)';
      ctx.fillText(lanes[i], 8, y);
      ctx.fillStyle = 'rgba(150,175,215,0.06)';
      ctx.fillRect(left, y, w - left, 1);
    }
    // grid lines drifting with time
    ctx.fillStyle = 'rgba(150,175,215,0.05)';
    const off = now % 1;
    for (let t = off; t < span; t += 1) ctx.fillRect(w - (t / span) * (w - left), y0 + 2, 1, h - 4);
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.marks) {
      const age = now - m.t;
      if (age > span || age < 0) continue;
      const x = w - (age / span) * (w - left);
      const y = y0 + 4 + lh * (m.lane + 0.5);
      const a = (0.35 + 0.65 * m.amt) * (1 - (age / span) * 0.6);
      const fresh = clamp(1 - age * 3, 0, 1);
      ctx.fillStyle = `hsla(${m.hue},85%,${66 + fresh * 25}%,${a})`;
      if (m.lane === 0) ctx.fillRect(x - 1, y - lh * 0.42, m.variant === 1 ? 3 : 2, lh * 0.84);
      else if (m.lane === 1) ctx.fillRect(x - 1.5, y + (m.variant ? 0.5 : -lh * 0.4), 3, lh * 0.36);
      else if (m.lane === 2) ctx.fillRect(x - 1, y - lh * 0.4 + m.variant * lh * 0.2, 2, lh * 0.24);
      else if (m.lane === 3) { ctx.beginPath(); ctx.arc(x, y, m.variant === 1 ? 3 : 1.6, 0, TAU); ctx.fill(); }
      else ctx.fillRect(x - (m.variant === 2 ? 0.75 : 2), y - lh * 0.42, m.variant === 2 ? 1.5 : 4, lh * 0.84);
    }
    ctx.globalCompositeOperation = 'source-over';
    // playhead
    ctx.fillStyle = 'rgba(230,240,255,0.5)';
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

  // where on the loop is it?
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
  const cols = { F: '#4dffa6', R: '#ff4f9a', T: '#ffd23d' };
  const active = w.state === 'P' || w.state === 'X' ? 'F' : w.state;
  for (const key of ['F', 'R', 'T']) {
    const [a, b] = ARC[key];
    ctx.strokeStyle = cols[key];
    ctx.globalAlpha = key === active ? 0.95 : 0.22;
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
  ctx.fillStyle = 'rgba(235,242,255,0.95)';
  ctx.font = `600 ${Math.round(size * 0.1)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText(noteName, c, c - size * 0.02);
  ctx.fillStyle = 'rgba(170,190,225,0.75)';
  ctx.font = `${Math.round(size * 0.048)}px ui-monospace, Menlo, monospace`;
  const word = { F: 'forward', R: w.escape ? 'escape' : 'reverse', T: 'turn', P: 'pause', X: 'held' }[w.state] || '';
  ctx.fillText(word, c, c + size * 0.065);

  // neuron ring
  const nn = NEURONS.length;
  ctx.font = `${Math.max(7, Math.round(size * 0.037))}px ui-monospace, Menlo, monospace`;
  for (let i = 0; i < nn; i++) {
    const a = -Math.PI / 2 + (i / nn) * TAU, act = w.act[i];
    const x = c + Math.cos(a) * rN, y = c + Math.sin(a) * rN;
    ctx.globalAlpha = 0.25 + 0.75 * act;
    ctx.fillStyle = NEURONS[i].color;
    ctx.beginPath(); ctx.arc(x, y, 1.8 + act * 4.2, 0, TAU); ctx.fill();
    if (act > 0.3) {
      ctx.globalAlpha = (act - 0.3) * 0.5;
      ctx.beginPath(); ctx.arc(x, y, 4 + act * 8, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 0.4 + 0.6 * act;
    ctx.fillStyle = '#dfe8ff';
    ctx.fillText(NEURONS[i].id, c + Math.cos(a) * (rN + size * 0.068), c + Math.sin(a) * (rN + size * 0.068));
  }
  ctx.globalAlpha = 1;
}
