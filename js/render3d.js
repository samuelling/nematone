// Nematone — the wild in 3D, in Night Print: a dark room, the home's skin as
// a pale rim-lit shell, its flesh as faint photogram cells and fibres, stones
// and seeds as dark solids, bacteria as
// drifting clouds of light, worms as pale glowing bodies with cyan neurons,
// and the hunter's ember as the only warm colour.

import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { NPTS, NEURONS, N, MOTOR } from './sim.js';
import { add, mul, sub, len, norm, cross, randUnit } from './sim3d.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const CYAN = [0.5, 0.85, 1.0];
const WHITE = [1, 1, 1];
const PALE = [0.9, 0.96, 1.0];
const EMBER = [1.0, 0.48, 0.27];

function texture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (kind === 'glow') {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, 'rgba(255,255,255,0.75)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  } else if (kind === 'ring') {
    const gr = g.createRadialGradient(64, 64, 40, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.8, 'rgba(255,255,255,0.25)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const inner = g.createRadialGradient(64, 64, 0, 64, 64, 44);
    inner.addColorStop(0, 'rgba(255,255,255,0.06)');
    inner.addColorStop(1, 'rgba(255,255,255,0.0)');
    g.fillStyle = inner;
    g.fillRect(0, 0, 128, 128);
  } else if (kind === 'dot') {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const PT_VS = `
attribute float size;
attribute float alpha;
attribute vec3 col;
uniform float scale;
varying float vA;
varying vec3 vC;
void main() {
  vA = alpha; vC = col;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(size * scale / -mv.z, 1.0, 512.0);
  gl_Position = projectionMatrix * mv;
}`;
const PT_FS_MAX = `
uniform sampler2D map;
uniform float fade;
varying float vA;
varying vec3 vC;
void main() {
  vec4 t = texture2D(map, gl_PointCoord);
  float a = t.a * vA * fade;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vC * a, 1.0);
}`;
const PT_FS = `
uniform sampler2D map;
uniform float fade;
varying float vA;
varying vec3 vC;
void main() {
  vec4 t = texture2D(map, gl_PointCoord);
  gl_FragColor = vec4(vC * t.rgb, t.a * vA * fade);
}`;

// One buffer of billboarded, size-attenuated, additive points.
class PointLayer {
  constructor(max, tex, owner, maxBlend = false) {
    this.max = max;
    this.n = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('col', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, scale: owner.scaleU, fade: owner.fadeU },
      vertexShader: PT_VS, fragmentShader: maxBlend ? PT_FS_MAX : PT_FS,
      transparent: true, depthWrite: false,
      blending: maxBlend ? THREE.CustomBlending : THREE.AdditiveBlending,
    });
    if (maxBlend) {
      this.mat.blendEquation = THREE.MaxEquation;
      this.mat.blendSrc = THREE.OneFactor;
      this.mat.blendDst = THREE.OneFactor;
    }
    this.obj = new THREE.Points(g, this.mat);
    this.obj.frustumCulled = false;
    owner.scene.add(this.obj);
  }
  begin() { this.n = 0; }
  push(p, c, size, alpha) {
    if (this.n >= this.max) return;
    const i = this.n++, i3 = i * 3;
    this.pos[i3] = p.x; this.pos[i3 + 1] = p.y; this.pos[i3 + 2] = p.z;
    this.col[i3] = c[0]; this.col[i3 + 1] = c[1]; this.col[i3 + 2] = c[2];
    this.size[i] = size; this.alpha[i] = alpha;
  }
  end() {
    const a = this.geo.attributes;
    a.position.needsUpdate = a.col.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = true;
    this.geo.setDrawRange(0, this.n);
  }
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scaleC = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

function profile(t, pred) {
  if (t < 0.32) return Math.pow(t / 0.32, 0.75);
  if (t > 0.92) {
    const q = (t - 0.92) / 0.08;
    return (pred ? 0.8 : 0.62) + (pred ? 0.2 : 0.38) * Math.sqrt(1 - q * q);
  }
  return 1;
}

export class Renderer3 {
  constructor(canvas, eventEl) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x02050b, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 5, 5000);
    this.camera.position.set(260, 180, 720);
    this.scaleU = { value: 500 };
    this.fadeU = { value: 1 };
    this.controls = new OrbitControls(this.camera, eventEl);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 90;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.35;
    this.controls.rotateSpeed = 0.6;
    this.focusDist = null;
    this.spin = 0.35;      // orbit speed
    this.zoomMul = 1;      // camera distance, as a multiple of the fitted distance
    this.zoomHold = 0;
    this.trail = [];
    this.trailLast = new Map();
    this.ripples = [];
    this.bloomCache = new Map();
    this.disp = [];
    this.tmpM = new THREE.Matrix4();
    this.tmpV = new THREE.Vector3();
    this.tmpQ = new THREE.Quaternion();
    this.tmpS = new THREE.Vector3();

    const glow = texture('glow'), ring = texture('ring'), dot = texture('dot');
    this.ringTex = ring;
    this.hab = null;
    this.homeObjs = [];
    this.skinGeo = new Map();
    this.bound = 270;
    this.skinMat = new THREE.ShaderMaterial({
      uniforms: { fade: this.fadeU },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float fade; varying vec3 vN; varying vec3 vV;
        void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 3.0) * 0.32 + 0.01; gl_FragColor = vec4(vec3(0.62,0.86,1.0), a * fade); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    // stones, seeds and hollows: dark, solid, rim-lit; they hide what is behind them
    this.solidMat = new THREE.ShaderMaterial({
      uniforms: { fade: this.fadeU },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float fade; varying vec3 vN; varying vec3 vV;
        void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          vec3 c = mix(vec3(0.016,0.05,0.10), vec3(0.30,0.52,0.72), pow(f, 2.5));
          gl_FragColor = vec4(mix(vec3(0.008,0.02,0.043), c, fade), 1.0); }`,
    });
    this.solidGeo = new THREE.SphereGeometry(1, 28, 18);
    this.fibMat = new THREE.LineBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false });

    this.dotTex = dot;

    // the isopod: a row of pale segment shells
    this.isoMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.iso = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), this.isoMat, 24);
    this.iso.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(24 * 3), 3);
    this.iso.frustumCulled = false;
    this.scene.add(this.iso);

    // worm bodies: soft pale discs along the body, max-blended so a body is an
    // even photogram silhouette rather than a stack of beads
    this.bodies = new PointLayer(2000, dot, this, true);
    this.trails = new PointLayer(7000, dot, this);
    this.blooms = new PointLayer(3200, dot, this);
    this.halos = new PointLayer(1400, glow, this);
    this.neurons = new PointLayer(2400, glow, this);
    this.eggsL = new PointLayer(400, glow, this);
    this.marks = new PointLayer(200, ring, this);
    this.sparks = new PointLayer(300, glow, this);

    this.resize();
    this.fitCamera(true);
  }

  // Build the current home: skin, speckles, flesh cells, fibres and solids.
  setHabitat(hab) {
    for (const o of this.homeObjs) {
      this.scene.remove(o);
      if (o.userData.own) { o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); }
    }
    this.homeObjs = [];
    this.hab = hab;
    this.tall = hab.ext[1];
    // frame long thin homes a little closer than their full length
    this.bound = 0.7 * hab.bound + 0.3 * hab.ext.slice().sort((x, y) => x - y)[1];
    const keep = (o, own = false, ownMat = false) => { o.userData.own = own; o.userData.ownMat = ownMat; this.scene.add(o); this.homeObjs.push(o); return o; };

    let geo = this.skinGeo.get(hab.id);
    if (!geo) {
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(hab.mesh.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(hab.mesh.nrm, 3));
      geo.setIndex(new THREE.BufferAttribute(hab.mesh.idx, 1));
      this.skinGeo.set(hab.id, geo);
    }
    const skin = keep(new THREE.Mesh(geo, this.skinMat));
    skin.frustumCulled = false;

    for (const sd of hab.solids) {
      const m = keep(new THREE.Mesh(this.solidGeo, this.solidMat));
      m.position.set(sd.c[0], sd.c[1], sd.c[2]);
      m.scale.set(sd.r[0], sd.r[1], sd.r[2]);
    }

    // pores on the skin
    const nSpeck = Math.round(Math.min(2400, Math.max(600, hab.bound * hab.bound * 0.018)));
    const speck = new PointLayer(nSpeck, this.dotTex, this);
    for (let i = 0; i < nSpeck; i++) speck.push(hab.skinPoint(), PALE, 2 + Math.random() * 3, 0.12 + Math.random() * 0.18);
    speck.end();
    keep(speck.obj, true, true);

    // cells in the flesh
    const nCell = Math.round(Math.min(700, Math.max(120, 380 * hab.room ** 3)));
    const flesh = new PointLayer(nCell, this.ringTex, this);
    const cellMax = Math.max(26, hab.inradius * 0.9);
    for (let i = 0; i < nCell; i++) flesh.push(hab.sample(3), [0.55, 0.78, 1.0], Math.min(26 + Math.random() * 46, cellMax), 0.022 + Math.random() * 0.035);
    flesh.end();
    keep(flesh.obj, true, true);

    // strands: along the grain in stems, wandering in fruit
    const line = (pts) => {
      if (pts.length < 3) return;
      const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q.x, q.y, q.z)));
      keep(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(60)), this.fibMat), true);
    };
    if (hab.fibres === 'axial') {
      const ax = hab.ext.indexOf(Math.max(...hab.ext)), key = 'xyz'[ax];
      for (let k = 0; k < 20; k++) {
        const start = hab.sample(6), fwd = [], back = [];
        for (const [arr, sgn] of [[fwd, 1], [back, -1]]) {
          let q = { ...start };
          for (let i = 0; i < 60; i++) {
            q = { x: q.x + (Math.random() - 0.5) * 5, y: q.y + (Math.random() - 0.5) * 5, z: q.z + (Math.random() - 0.5) * 5 };
            q[key] += sgn * 22;
            if (hab.field(q) > -5) break;
            arr.push(q);
          }
        }
        line([...back.reverse(), start, ...fwd]);
      }
    } else {
      const n = Math.round(14 * Math.max(0.7, hab.room));
      for (let k = 0; k < n; k++) {
        const a = hab.sample(4), b = hab.sample(4), pts = [];
        for (let i = 0; i <= 6; i++) {
          const t = i / 6;
          pts.push(hab.pullIn(add(add(mul(a, 1 - t), mul(b, t)), mul(randUnit(), 30 * Math.sin(Math.PI * t))), 4));
        }
        line(pts);
      }
    }

    this.clear();
    this.fitCamera(true);
  }

  fitCamera(jump) {
    const vf = (this.camera.fov * Math.PI) / 360;
    const hf = Math.atan(Math.tan(vf) * this.camera.aspect);
    // spinning never shortens a tall home, so its height must always fit
    this.homeDist = Math.max((this.bound * 1.12) / Math.sin(Math.min(vf, hf)), ((this.tall || 0) * 1.2) / Math.sin(vf));
    this.controls.maxDistance = this.homeDist * 2.4;
    if (jump) {
      const dir = this.camera.position.clone().sub(this.controls.target);
      if (dir.lengthSq() < 1) dir.set(0.34, 0.24, 0.91);
      this.controls.target.set(0, 0, 0);
      this.camera.position.copy(dir.normalize().multiplyScalar(this.homeDist));
      this.wasFocused = false;
      this.zoomMul = 1;
    }
  }

  getZoom() { return this.camera.position.distanceTo(this.controls.target) / this.homeDist; }
  setZoom(mul) { this.zoomMul = mul; this.zoomHold = 2; }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.scaleU.value = (h * dpr) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.w = w; this.h = h;
    this.fitCamera(false);
  }

  clear() {
    this.trail.length = 0;
    this.trailLast.clear();
    this.ripples.length = 0;
    this.bloomCache.clear();
  }

  ripple(p, c, size, life) {
    if (this.ripples.length < 60) this.ripples.push({ p: { x: p.x, y: p.y, z: p.z }, c, size, life, t: 0 });
  }

  onEvent(e) {
    const w = e.w;
    switch (e.type) {
      case 'egg': this.ripple(e.egg, PALE, 60, 2); break;
      case 'bite': this.ripple(w.mid, EMBER, e.kill ? 120 : 80, 0.9); break;
      case 'sense': this.ripple(w.head, e.n === 'nose' ? EMBER : CYAN, 26, 0.6); break;
      case 'hatch': this.ripple(w.mid, CYAN, 40, 1.2); break;
      case 'state': if (e.to === 'T' && !w.pred) this.ripple(w.head, CYAN, 30, 0.8); break;
      case 'patch': this.ripple(e.patch, PALE, e.patch.r * 2.2, 2.4); break;
      case 'board': this.ripple(e.c.pos, WHITE, 70, 1.4); break;
      case 'dauer': this.ripple(w.mid, CYAN, 36, 1.6); break;
      case 'recover': this.ripple(w.mid, WHITE, 44, 1.4); break;
      case 'newFruit': if (e.hab !== this.hab) this.setHabitat(e.hab); else this.clear(); break;
    }
  }

  // nictating dauers stand on their tails and wave the front of the body
  display(w, now) {
    const pts = w.body3(this.disp);
    if (w.state === 'N' && w.nict) {
      const nc = w.nict, n = pts.length;
      const a = nc.ph + now * nc.rate * 2.4;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        if (t < 0.3) continue;
        const k = Math.pow((t - 0.3) / 0.7, 1.6) * w.L * 0.28;
        pts[i] = add(pts[i], add(mul(nc.u, Math.cos(a - t * 2) * k), mul(nc.v, Math.sin(a - t * 2) * k)));
      }
    }
    return pts;
  }

  draw(sim, dt, now, focus) {
    const cam = this.camera, ctl = this.controls;
    if (sim.hab !== this.hab) this.setHabitat(sim.hab);
    const hab = this.hab;
    const fade = 1 - (sim.fade ? sim.fade() : 0);
    this.fadeU.value = fade;
    this.isoMat.opacity = fade;
    this.fibMat.opacity = 0.14 * fade;

    // follow a worm
    if (focus && !focus.dead) {
      const m = focus.mid;
      const k = Math.min(1, dt * 2.5);
      ctl.target.x += (m.x - ctl.target.x) * k;
      ctl.target.y += (m.y - ctl.target.y) * k;
      ctl.target.z += (m.z - ctl.target.z) * k;
      const d = cam.position.distanceTo(ctl.target);
      const want = 230;
      if (Math.abs(d - want) > 2) {
        this.tmpV.subVectors(cam.position, ctl.target).multiplyScalar((d + (want - d) * Math.min(1, dt * 2)) / d);
        cam.position.copy(ctl.target).add(this.tmpV);
      }
      ctl.autoRotateSpeed = this.spin * 0.43;
      this.wasFocused = true;
    } else {
      const k = Math.min(1, dt * 1.5);
      ctl.target.multiplyScalar(1 - k);
      ctl.autoRotateSpeed = this.spin;
      // drift back to the fitted distance after following a worm, or to where a remote hand holds the zoom
      if (this.wasFocused || this.zoomHold > 0) {
        this.zoomHold -= dt;
        const d = cam.position.distanceTo(ctl.target);
        const want = Math.max(ctl.minDistance, this.homeDist * this.zoomMul);
        if (Math.abs(d - want) > 4) {
          this.tmpV.subVectors(cam.position, ctl.target).multiplyScalar((d + (want - d) * Math.min(1, dt * 1.5)) / d);
          cam.position.copy(ctl.target).add(this.tmpV);
        } else this.wasFocused = false;
      }
    }
    ctl.update(dt);

    // bacterial blooms: clouds of points, cached per bloom
    this.blooms.begin();
    this.halos.begin();
    for (const p of sim.patches) {
      let c = this.bloomCache.get(p.id);
      if (!c) {
        c = { vis: 0, pts: [] };
        for (let i = 0; i < 700 && c.pts.length < 520; i++) {
          const o = mul(randUnit(), p.r * Math.pow(Math.random(), 0.6) * 0.95);
          if (hab.field({ x: p.x + o.x, y: p.y + o.y, z: p.z + o.z }) > -3) continue;   // bacteria stay in the flesh
          c.pts.push({ o, s: 1.5 + Math.random() * 3, a: 0.2 + Math.random() * 0.5, ph: Math.random() * TAU });
        }
        this.bloomCache.set(p.id, c);
      }
      c.vis += (1 - c.vis) * Math.min(1, dt * 0.8);
      const amt = clamp(p.amount, 0, 1) * c.vis;
      const n = Math.floor(c.pts.length * clamp(0.25 + amt, 0, 1));
      for (let i = 0; i < n; i++) {
        const q = c.pts[i];
        const drift = Math.sin(now * 0.4 + q.ph) * 2;
        this.blooms.push({ x: p.x + q.o.x + drift, y: p.y + q.o.y, z: p.z + q.o.z - drift }, PALE, q.s, q.a * (0.3 + 0.7 * amt));
      }
      this.halos.push(p, CYAN, p.r * 4.2, 0.07 * amt);
    }
    for (const id of this.bloomCache.keys()) if (!sim.patches.some((p) => p.id === id)) this.bloomCache.delete(id);
    this.blooms.end();

    // bodies, halos, neurons, trails
    const M = this.tmpM, P = this.tmpV, Q = this.tmpQ, S = this.tmpS;
    this.bodies.begin();
    this.neurons.begin();
    const addTrail = (w, lead, ember) => {
      const last = this.trailLast.get(w.id);
      if (!last || len(sub(lead, last)) > 3) {
        this.trail.push({ x: lead.x, y: lead.y, z: lead.z, t: now, e: ember });
        this.trailLast.set(w.id, { x: lead.x, y: lead.y, z: lead.z });
      }
    };
    const drawWorm = (w) => {
      const born = clamp(w.age / 1.5, 0, 1);
      const alpha = (w.dead ? clamp(1 - w.deadT / 3, 0, 1) : 1) * born;
      if (alpha <= 0 || w.riding) return;
      const pts = this.display(w, now), n = pts.length;
      const W = w.W * (w.dauer ? 0.7 : 1);
      const bc = w.pred ? [1.0, 0.82, 0.72] : w.dauer ? [0.55, 0.72, 0.88] : PALE;
      const ba = (w.pred ? 0.62 : w.dauer ? 0.42 : 0.55) * alpha;
      for (let i = 0; i < n; i++) {
        const r = Math.max(0.8, W * profile(i / (n - 1), w.pred));
        this.bodies.push(pts[i], bc, r * 2.6, ba);
      }
      // bloom along the body
      const hc = w.pred ? EMBER : CYAN;
      const ha = w.pred ? 0.045 + 0.06 * w.hunt : w.dauer ? 0.02 : 0.035 + 0.04 * w.threat;
      for (let i = 2; i < n; i += 5) this.halos.push(pts[i], hc, W * 7, ha * alpha);

      const at = (sHead, lat) => {
        const f = (1 - sHead) * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i;
        const p = { x: pts[i].x + (pts[i + 1].x - pts[i].x) * u, y: pts[i].y + (pts[i + 1].y - pts[i].y) * u, z: pts[i].z + (pts[i + 1].z - pts[i].z) * u };
        const o = -lat * w.ind.ventral * W * 0.56;
        return { x: p.x + w.D.x * o, y: p.y + w.D.y * o, z: p.z + w.D.z * o };
      };
      if (w.pred) {
        const lit = clamp(w.act[N.MC] * 0.8 + w.hunt * 0.5 + (w.state === 'FEED' ? 0.5 : 0), 0, 1.4);
        for (const sH of [0.02, 0.066, 0.135]) this.neurons.push(at(sH, 0), EMBER, W * (2 + 3 * lit), clamp(0.3 + lit, 0, 1) * alpha);
      } else {
        const dim = w.dauer ? 0.4 : 1;
        for (let i = 0; i < NEURONS.length; i++) {
          const nd = NEURONS[i], a = w.act[i];
          const p = at(nd.pos, nd.lat);
          this.neurons.push(p, CYAN, W * (0.8 + 1.6 * a), clamp(0.18 + 0.45 * a, 0, 1) * alpha * dim);
          if (a > 0.35) this.neurons.push(p, WHITE, W * (1.4 + 3.2 * a), clamp((a - 0.35) * 1.4, 0, 1) * alpha);
        }
        const rev = w.state === 'R';
        for (const mc of MOTOR) {
          const drive = mc.dir > 0 ? w.act[N.AVB] : w.act[N.AVA];
          if (drive < 0.05) continue;
          for (let c = 0; c < 9; c++) {
            const sH = 0.2 + c * 0.082 + (mc.side > 0 ? 0.02 : 0);
            const ph = rev ? w.phase - (TAU * (1 - sH)) / 0.62 : w.phase - (TAU * sH) / 0.62;
            const a = drive * Math.max(0, mc.side * Math.sin(ph));
            if (a < 0.06) continue;
            this.neurons.push(at(sH, mc.side > 0 ? -0.35 : -0.7), CYAN, W * (0.7 + 1.6 * a), a * 0.3 * alpha);
          }
        }
      }
      if (!w.dead && w.state !== 'N') addTrail(w, w.state === 'R' ? pts[0] : pts[n - 1], w.pred);
    };
    for (const w of sim.worms) drawWorm(w);
    for (const p of sim.preds) drawWorm(p);
    this.bodies.end();

    // long-exposure trails
    while (this.trail.length && now - this.trail[0].t > 40) this.trail.shift();
    if (this.trail.length > 6800) this.trail.splice(0, this.trail.length - 6800);
    this.trails.begin();
    for (const q of this.trail) {
      const a = 1 - (now - q.t) / 40;
      this.trails.push(q, q.e ? EMBER : CYAN, 4, (q.e ? 0.08 : 0.12) * a * a);
    }
    this.trails.end();

    // eggs
    this.eggsL.begin();
    for (const e of sim.eggs) {
      const near = e.fertile ? clamp(e.t / (e.hatch / sim.cfg.clock), 0, 1) : 0;
      const a = e.fertile ? 0.5 + 0.4 * near * (0.6 + 0.4 * Math.sin(now * (2 + near * 8))) : 0.2 * clamp(1 - (e.t - 60) / 30, 0, 1);
      this.eggsL.push(e, e.pred ? [1, 0.55, 0.36] : e.fertile ? PALE : [0.5, 0.6, 0.7], 8, a);
    }
    this.eggsL.end();

    // the isopod
    let segs = 0;
    const c = sim.carrier;
    if (c && c.hist.length) {
      const ic = this.iso.instanceColor, hist = c.hist, last = hist.length - 1;
      const nSeg = Math.min(11, hist.length);
      for (let k = 0; k < nSeg; k++) {
        const hq = hist[last - k], tan = hq.tan, up = hq.n;
        const side = norm(cross(tan, up));
        const t = k / 10;
        const width = 26 * Math.sin(Math.PI * (0.15 + 0.75 * t)) + 4;
        const pos = add(hq.pos, mul(up, width * 0.25 - 2));
        const basis = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(tan.x, tan.y, tan.z), new THREE.Vector3(up.x, up.y, up.z), new THREE.Vector3(side.x, side.y, side.z));
        Q.setFromRotationMatrix(basis);
        P.set(pos.x, pos.y, pos.z);
        S.set(8.5, width * 0.3, width * 0.5);
        M.compose(P, Q, S);
        this.iso.setMatrixAt(segs, M);
        const glowK = 0.07 + 0.03 * Math.sin(now * 3 + k);
        ic.setXYZ(segs, glowK * 0.9, glowK * 0.97, glowK);
        segs++;
      }
      this.iso.instanceMatrix.needsUpdate = true;
      ic.needsUpdate = true;
      // its passengers ride on its back
      for (let i = 0; i < c.riders.length; i++) {
        const hq = hist[Math.max(0, last - 2 - Math.round(i * 1.5))];
        this.neurons.push(add(hq.pos, mul(hq.n, 13)), WHITE, 10, 0.8);
      }
      this.halos.push(add(c.pos, mul(c.n, 6)), PALE, 140, 0.05);
    }
    this.iso.count = segs;
    this.halos.end();
    this.neurons.end();

    // ripples and the focus ring
    this.marks.begin();
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.t += dt;
      const q = r.t / r.life;
      if (q >= 1) { this.ripples.splice(i, 1); continue; }
      const e = 1 - Math.pow(1 - q, 3);
      this.marks.push(r.p, r.c, r.size * (0.2 + e), 0.6 * (1 - q));
    }
    if (focus && !focus.dead) this.marks.push(focus.mid, CYAN, focus.L * 1.5, 0.35 + 0.1 * Math.sin(now * 3));
    this.marks.end();

    this.renderer.render(this.scene, this.camera);
  }

  // screen-space picking: the worm whose body passes nearest the tap
  pick(px, py, sim) {
    let best = null, bd = 34;
    const v = this.tmpV;
    for (const w of sim.worms) {
      if (w.dead) continue;
      for (let j = 0; j < NPTS; j += 4) {
        const p = w.pts[j];
        v.set(p.x, p.y, p.z).project(this.camera);
        if (v.z > 1) continue;
        const sx = (v.x * 0.5 + 0.5) * this.w, sy = (-v.y * 0.5 + 0.5) * this.h;
        const d = Math.hypot(sx - px, sy - py);
        if (d < bd) { bd = d; best = w; }
      }
    }
    return best;
  }

  // where a tap on empty space lands: the point on the ray nearest the centre
  dropPoint(px, py) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1), this.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    const t = -(o.x * d.x + o.y * d.y + o.z * d.z);
    return { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
  }

  dispose() {
    this.controls.dispose();
    this.renderer.dispose();
  }
}

