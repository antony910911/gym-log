// 3D 肌肉人：用 three.js 把各部位的肌肉量做成立體的人
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const PARTS = ['胸', '背', '腿', '肩', '手臂', '核心'];
const SPH = new THREE.SphereGeometry(1, 32, 24);
const lerp = (a, b, k) => a + (b - a) * k;
const ease = k => 1 - Math.pow(1 - k, 3);
const inout = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;

// 姿勢：陣列 [左, 右]。sz 手臂往外抬、sx 手臂前後（負＝往前）、ez 手肘彎（正＝往上）、ex 手肘往前彎、hx 大腿前後、kx 膝蓋彎
const REST = { sz: [.14, .14], sx: [0, 0], ez: [0, 0], ex: [0, 0], hz: [.04, .04], hx: [0, 0], kx: [0, 0], ry: 0, chest: 0, traps: 0, head: 0, bi: 0, abs: 0 };
export const POSES = {
  '前展雙二頭肌': { sz: [1.42, 1.42], sx: [-.25, -.25], ez: [1.75, 1.75], hz: [.11, .11], bi: 1 },
  '前展背闊肌': { sz: [.6, .6], sx: [-.1, -.1], ez: [-1.55, -1.55], hz: [.1, .1], chest: 1, traps: .5 },
  '最大肌肉': { sz: [.38, .38], sx: [-.75, -.75], ez: [-.85, -.85], ex: [-.55, -.55], hz: [.12, .12], kx: [.12, .12], traps: 1, head: .22, chest: .6, bi: .6 },
  '腹部與腿': { sz: [2.75, 2.75], sx: [.15, .15], ez: [1.9, 1.9], hx: [0, -.38], kx: [0, .3], abs: 1, chest: .3 },
  '側展胸部': { sz: [.05, -.3], sx: [-.55, -.55], ez: [0, 0], ex: [-1.2, -1.3], hx: [0, -.22], kx: [0, .35], ry: -.6, chest: 1, bi: .5 },
  '單手二頭肌': { sz: [.6, 1.42], sx: [-.1, -.25], ez: [-1.55, 1.75], hz: [.08, .1], bi: 1 }
};
function mix(a, b, k) {
  const o = {};
  for (const key in REST) {
    const x = a[key] ?? REST[key], y = b[key] ?? REST[key];
    o[key] = Array.isArray(x) ? [lerp(x[0], y[0], k), lerp(x[1], y[1], k)] : lerp(x, y, k);
  }
  return o;
}
const poseOf = p => typeof p === 'string' ? mix(REST, POSES[p] || REST, 1) : mix(REST, POSES['前展雙二頭肌'], p || 0);

function paletteFor(style) {
  if (style === 'neon') return { skin: 0x0f3552, mus: 0x135a80, short: 0x2a0a3a, eye: 0x00e5ff, em: 0x00e5ff, emI: 0.28, shortEm: 0xff2bd6, rough: 0.35, metal: 0.2 };
  if (style === 'red') return { skin: 0xffffff, mus: 0xffe1d9, short: 0x161616, eye: 0x161616, em: 0x000000, emI: 0, shortEm: 0x000000, rough: 0.55, metal: 0 };
  return { skin: 0xd9573f, mus: 0xef7a60, short: 0xf1efea, eye: 0x1a1a1a, em: 0x000000, emI: 0, shortEm: 0x000000, rough: 0.5, metal: 0.02 };
}

class Body {
  constructor(style) {
    this.root = new THREE.Group();
    this.mat = {
      skin: new THREE.MeshStandardMaterial(),
      mus: new THREE.MeshStandardMaterial(),
      short: new THREE.MeshStandardMaterial(),
      eye: new THREE.MeshStandardMaterial({ roughness: 0.3 })
    };
    const m = (mat, parent = this.root) => { const x = new THREE.Mesh(SPH, mat); x.castShadow = true; parent.add(x); return x; };
    const g = (parent = this.root) => { const x = new THREE.Group(); parent.add(x); return x; };
    const M = this.mat;
    this.torso = g();
    this.pelvis = m(M.short, this.torso);
    this.abd = m(M.skin, this.torso);
    this.chest = m(M.skin, this.torso);
    this.traps = m(M.skin, this.torso);
    this.neck = m(M.skin, this.torso);
    this.headG = g(this.torso);
    this.head = m(M.skin, this.headG);
    this.eyes = [m(M.eye, this.headG), m(M.eye, this.headG)];
    this.pecs = [m(M.mus, this.torso), m(M.mus, this.torso)];
    this.abs = [];
    for (let r = 0; r < 3; r++) for (const s of [-1, 1]) { const a = m(M.mus, this.torso); a.userData = { r, s }; this.abs.push(a); }
    this.arms = [-1, 1].map(s => {
      const sh = g(this.torso), delt = m(M.mus, sh), up = m(M.skin, sh), bi = m(M.mus, sh), el = g(sh), fo = m(M.skin, el), ha = m(M.skin, el);
      return { s, sh, delt, up, bi, el, fo, ha };
    });
    this.legs = [-1, 1].map(s => {
      const hp = g(this.root), th = m(M.skin, hp), quad = m(M.mus, hp), kn = g(hp), ca = m(M.skin, kn), cb = m(M.mus, kn), ft = m(M.skin, kn);
      return { s, hp, th, quad, kn, ca, cb, ft };
    });
    this.setStyle(style, false);
  }
  setStyle(style, weak) {
    const p = paletteFor(style), M = this.mat, gray = new THREE.Color(0x8a8a8a);
    const col = (hex) => { const c = new THREE.Color(hex); return weak ? c.lerp(gray, 0.5) : c; };
    for (const [k, hex] of [['skin', p.skin], ['mus', p.mus], ['short', p.short]]) {
      M[k].color = col(hex); M[k].roughness = p.rough; M[k].metalness = p.metal;
      M[k].emissive = new THREE.Color(k === 'short' ? p.shortEm : p.em);
      M[k].emissiveIntensity = (k === 'mus' ? p.emI * 1.6 : p.emI) * (weak ? 0.5 : 1);
    }
    M.eye.color = new THREE.Color(p.eye); M.eye.emissive = new THREE.Color(style === 'neon' ? p.eye : 0); M.eye.emissiveIntensity = style === 'neon' ? 1 : 0;
  }
  // v：各部位 0~1；pose：0 自然站、1 秀二頭肌；droop：0~1 沒精神；t：時間（呼吸）
  pose(v, pz, droop, t = 0) {
    const q = (pz && typeof pz === 'object') ? pz : poseOf(pz), pose = Math.max(q.bi, (q.sz[0] + q.sz[1]) > 1 ? 1 : 0);
    const sh = v['肩'], ch = v['胸'], bk = v['背'], ar = v['手臂'], lg = v['腿'], co = v['核心'];
    const br = 1 + 0.018 * Math.sin(t * 1.8);
    const Wc = 0.82 + 0.6 * bk + 0.22 * sh, Ww = 0.62 + 0.12 * bk, Wh = 0.7 + 0.12 * lg, dY = -0.18 * droop;
    const S = (o, x, y, z, sx, sy, sz) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); };
    S(this.pelvis, 0, 3.75, 0, Wh, 0.55, 0.52);
    S(this.abd, 0, 4.6, 0.02, Ww, 0.85, 0.5 + 0.08 * co);
    S(this.chest, 0, 5.55 + dY, 0, Wc * (1 + .1 * q.chest), 0.95 * br, (0.58 + 0.14 * ch) * br * (1 + .06 * q.chest));
    S(this.traps, 0, 6.2 + dY + .08 * q.traps, -0.08, (0.45 + 0.45 * bk) * (1 + .15 * q.traps), (0.26 + 0.14 * bk) * (1 + .5 * q.traps), 0.34);
    S(this.neck, 0, 6.5 + dY, 0, 0.24 + 0.1 * bk, 0.4, 0.24 + 0.08 * bk);
    this.headG.position.set(0, 7.15 + dY * 1.4, 0.05 * droop);
    this.headG.rotation.x = 0.35 * droop + q.head;
    this.torso.rotation.y = q.ry * .35; this.root.userData.ry = q.ry;
    S(this.head, 0, 0, 0, 0.46, 0.54, 0.5);
    this.eyes.forEach((e, i) => S(e, (i ? 1 : -1) * 0.17, 0.05, 0.44, 0.06, 0.07, 0.04));
    this.pecs.forEach((p, i) => S(p, (i ? 1 : -1) * (0.3 + 0.16 * ch), 5.68 + dY, 0.32 + 0.18 * ch, 0.36 + 0.26 * ch, 0.26 + 0.12 * ch, 0.2 + 0.16 * ch));
    this.abs.forEach(a => { const k = (0.25 + 0.75 * co) * (1 + .25 * q.abs); S(a, a.userData.s * 0.16, 5.0 - a.userData.r * 0.34, 0.42 + 0.1 * co, 0.13 * k, 0.12 * k, 0.07 + 0.07 * co); a.visible = co > 0.15; });
    const Ws = Wc * 0.98, tU = 0.2 + 0.24 * ar, tF = 0.16 + 0.13 * ar;
    this.arms.forEach(A => {
      const s = A.s;
      A.sh.position.set(s * Ws, 6.0 + dY * 1.5, 0);
      const i = s > 0 ? 1 : 0;
      A.sh.rotation.z = s * (q.sz[i] - droop * 0.08);
      A.sh.rotation.x = q.sx[i];
      S(A.delt, 0, -0.05, 0, 0.3 + 0.26 * sh, 0.3 + 0.2 * sh, 0.3 + 0.22 * sh);
      S(A.up, 0, -0.78, 0, tU, 0.82, tU);
      S(A.bi, 0, -0.72, 0.1 + 0.08 * ar, tU * 0.9 + 0.06 * ar, 0.42 + 0.06 * q.bi, tU * (0.95 + 0.5 * ar * (0.5 + q.bi)));
      A.el.position.set(0, -1.55, 0);
      A.el.rotation.z = s * q.ez[i];
      A.el.rotation.x = q.ex[i];
      S(A.fo, 0, -0.68, 0, tF, 0.72, tF);
      S(A.ha, 0, -1.45, 0, 0.17, 0.2, 0.15);
    });
    const tT = 0.28 + 0.26 * lg, tC = 0.19 + 0.15 * lg;
    this.legs.forEach(L => {
      const s = L.s;
      L.hp.position.set(s * 0.36 * (Wh / 0.76), 3.55, 0);
      const j = s > 0 ? 1 : 0;
      L.hp.rotation.z = s * q.hz[j];
      L.hp.rotation.x = q.hx[j];
      S(L.th, 0, -0.95, 0, tT, 1.02, tT);
      S(L.quad, 0, -0.85, 0.08 + 0.06 * lg, tT * 0.92, 0.7, tT * (0.85 + 0.25 * lg));
      L.kn.position.set(0, -1.92, 0);
      L.kn.rotation.z = -s * pose * 0.06;
      L.kn.rotation.x = q.kx[j];
      S(L.ca, 0, -0.82, -0.02, tC, 0.86, tC);
      S(L.cb, 0, -0.55, -0.08 - 0.05 * lg, tC * 1.08, 0.42, tC * (1.1 + 0.3 * lg));
      S(L.ft, 0, -1.68, 0.18, 0.2, 0.12, 0.38);
    });
  }
}

function lights(scene, style) {
  scene.add(new THREE.HemisphereLight(0xffffff, style === 'neon' ? 0x0a0f2a : 0x404040, style === 'neon' ? 0.55 : 1.1));
  const key = new THREE.DirectionalLight(0xffffff, style === 'neon' ? 1.1 : 2.2); key.position.set(4, 9, 8); scene.add(key);
  const rim = new THREE.DirectionalLight(style === 'neon' ? 0xff2bd6 : 0xffe2c8, style === 'neon' ? 2.4 : 1.2); rim.position.set(-6, 5, -6); scene.add(rim);
  if (style === 'neon') { const c = new THREE.PointLight(0x00e5ff, 40, 30); c.position.set(5, 3, 4); scene.add(c); }
}
function ground(scene, style) {
  const g = new THREE.Mesh(new THREE.CircleGeometry(1.9, 48), new THREE.MeshBasicMaterial({ color: style === 'neon' ? 0x00e5ff : 0x000000, transparent: true, opacity: style === 'neon' ? 0.18 : 0.16 }));
  g.rotation.x = -Math.PI / 2; g.position.y = -0.2; scene.add(g);
  if (style === 'neon') { const r = new THREE.Mesh(new THREE.RingGeometry(1.85, 1.95, 64), new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.7 })); r.rotation.x = -Math.PI / 2; r.position.y = -0.19; scene.add(r); }
}
const curStyle = () => document.documentElement.dataset.style === 'neon' ? 'neon' : 'classic';

export function mount(el, { onTap } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'av3d';
  el.prepend(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(28, 2 / 3, 0.1, 100);
  camera.position.set(0, 4.1, 19.5); camera.lookAt(0, 3.75, 0);
  let scene, body, style, weak = false;
  const build = () => {
    style = curStyle(); scene = new THREE.Scene(); lights(scene, style); ground(scene, style);
    const old = body; body = new Body(style); body.setStyle(style, weak); scene.add(body.root);
    if (old) body.root.rotation.y = old.root.rotation.y;
  };
  build();
  const size = () => { const w = el.clientWidth, h = el.clientHeight; if (w && h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); } };
  const ro = new ResizeObserver(size); ro.observe(el); size();

  let from = null, to = null, t0 = 0, dur = 1400, droop = 0, pz = mix(REST, REST, 0), target = null, lastPose = '', flexT = -1, spin = 0.0, dragging = false, lastX = 0, moved = 0, idle = 0, running = false, visible = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cur = () => { if (!from) return to; const k = reduce ? 1 : Math.min(1, (performance.now() - t0) / dur), e = ease(k), o = {}; PARTS.forEach(p => o[p] = lerp(from[p], to[p], e)); return o; };

  const frame = (now) => {
    if (!running) return;
    const t = now / 1000;
    let k = 0;
    if (flexT >= 0) { const f = now - flexT; k = f < 380 ? f / 380 : f < 2000 ? 1 : Math.max(0, 1 - (f - 2000) / 380); k = inout(k); if (f > 2380) flexT = -1; }
    pz = target ? mix(REST, target, k) : mix(REST, REST, 0);
    if (flexT >= 0 && !dragging) {
      // 擺姿勢時轉向正面，像在台上對評審
      const r = body.root.rotation.y, T = Math.PI * 2, face = Math.round(r / T) * T + (target && target.ry ? target.ry * .5 : 0);
      body.root.rotation.y = r + (face - r) * 0.14;
    } else if (!dragging && now > idle && !reduce) body.root.rotation.y += 0.006;
    if (to) body.pose(cur(), pz, droop * (1 - k), reduce ? 0 : t);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  };
  const loop = () => { const want = visible && !document.hidden && el.offsetParent !== null; if (want && !running) { running = true; requestAnimationFrame(frame); } else if (!want) running = false; };
  new IntersectionObserver(es => { visible = es[0].isIntersecting; loop(); }).observe(el);
  document.addEventListener('visibilitychange', loop);

  el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; moved = 0; el.setPointerCapture && el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; moved += Math.abs(dx); body.root.rotation.y += dx * 0.012; });
  const up = () => { if (!dragging) return; dragging = false; idle = performance.now() + 2500; if (moved < 6) {
      const names = Object.keys(POSES).filter(n => n !== lastPose), name = names[Math.floor(Math.random() * names.length)];
      lastPose = name; target = POSES[name]; flexT = performance.now();
      if (reduce) { body.pose(cur(), mix(REST, target, 1), 0, 0); renderer.render(scene, camera); }
      onTap && onTap(name);
    } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { dragging = false; });
  el.style.touchAction = 'pan-y';

  return {
    show(fromV, toV, droopV, weakV) {
      from = fromV; to = toV; t0 = performance.now(); droop = droopV;
      if (weakV !== weak) { weak = weakV; body.setStyle(style, weak); }
      if (curStyle() !== style) build();
      body.pose(fromV || toV, 0, droop, 0); loop();
    },
    restyle() { build(); if (to) body.pose(to, 0, droop, 0); renderer.render(scene, camera); },
    wake: loop
  };
}

let snapR = null;
// 產生一張靜態圖（月報、IG 限動圖用）
export function snapshot(v, { pose = 0, droop = 0, weak = false, style = curStyle(), w = 400, h = 600, angle = -0.45 } = {}) {
  if (!snapR) { snapR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); snapR.outputColorSpace = THREE.SRGBColorSpace; }
  snapR.setPixelRatio(1); snapR.setSize(w, h, false);
  const scene = new THREE.Scene(); lights(scene, style); ground(scene, style);
  const body = new Body(style); body.setStyle(style, weak); body.pose(v, pose, droop * (1 - pose), 0); body.root.rotation.y = angle; scene.add(body.root);
  const cam = new THREE.PerspectiveCamera(28, w / h, 0.1, 100); cam.position.set(0, 4.1, 19.5); cam.lookAt(0, 3.75, 0);
  snapR.render(scene, cam);
  return snapR.domElement.toDataURL('image/png');
}
