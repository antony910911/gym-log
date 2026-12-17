// 3D 肌肉人：用 three.js 把各部位的肌肉量做成立體的人
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const PARTS = ['胸', '背', '腿', '肩', '手臂', '核心'];
const MAT = (o = {}) => new THREE.MeshStandardMaterial(o);
const SPH = new THREE.SphereGeometry(1, 32, 24);
const lerp = (a, b, k) => a + (b - a) * k;
// 手腳改成一整段平順的「錐形膠囊」，不再是一節一節的橢圓球（關節不會凹進去）
function limbGeo(keys, ratio = .25) {
  const r = t => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, a] = keys[i - 1], [t1, b] = keys[i], u = (t - t0) / (t1 - t0); return a + (b - a) * (u * u * (3 - 2 * u)); } return keys[keys.length - 1][1]; };
  const pts = [], C = 10, N = 28, r0 = r(0), r1 = r(1), c0 = r0 * ratio, c1 = r1 * ratio;
  for (let i = 0; i <= C; i++) { const a = i / C * Math.PI / 2; pts.push(new THREE.Vector2(r0 * Math.sin(a) + 1e-4, c0 * Math.cos(a))); }
  for (let i = 1; i < N; i++) { const t = i / N; pts.push(new THREE.Vector2(r(t), -t)); }
  for (let i = 0; i <= C; i++) { const a = i / C * Math.PI / 2; pts.push(new THREE.Vector2(r1 * Math.cos(a) + 1e-4, -1 - c1 * Math.sin(a))); }
  const g = new THREE.LatheGeometry(pts.reverse(), 32); g.computeVertexNormals(); return g;
}
const G_UA = limbGeo([[0, 1], [.38, 1.06], [1, .74]], .26), G_FA = limbGeo([[0, .9], [.25, 1.06], [1, .64]], .19);
const G_TH = limbGeo([[0, 1], [.3, 1.03], [1, .66]], .2), G_CA = limbGeo([[0, .9], [.3, 1.08], [1, .62]], .2);
const ease = k => 1 - Math.pow(1 - k, 3);
const inout = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;

// 姿勢：陣列 [左, 右]。sz 手臂往外抬、sx 手臂前後（負＝往前）、ez 手肘彎（正＝往上）、ex 手肘往前彎、hx 大腿前後、kx 膝蓋彎
const REST = { sz: [.14, .14], sx: [0, 0], ez: [0, 0], ex: [0, 0], hz: [.04, .04], hx: [0, 0], kx: [0, 0], ry: 0, chest: 0, traps: 0, head: 0, bi: 0, abs: 0 };
const SIT = { sz: [.5, .15], sx: [0, -.75], ez: [0, 0], ex: [0, -1.15], hz: [.14, .14], hx: [-1.5, -1.5], kx: [1.5, 1.5], head: -.15 };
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
  return { skin: 0xd9573f, mus: 0xe2644b, short: 0xf1efea, eye: 0x1a1a1a, em: 0x000000, emI: 0, shortEm: 0x000000, rough: 0.5, metal: 0.02 };
}

class Body {
  constructor(style) {
    this.root = new THREE.Group();
    this.mat = {
      skin: MAT(),
      mus: MAT(),
      short: MAT(),
      eye: MAT({ roughness: 0.3 })
    };
    const m = (mat, parent = this.root) => { const x = new THREE.Mesh(SPH, mat); x.castShadow = true; parent.add(x); return x; };
    const g = (parent = this.root) => { const x = new THREE.Group(); parent.add(x); return x; };
    const M = this.mat;
    this.bodyG = g();
    this.torso = g(this.bodyG);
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
      const sh = g(this.torso), delt = m(M.mus, sh), up = m(M.skin, sh), bi = m(M.mus, sh), el = g(sh), ej = m(M.skin, el), fo = m(M.skin, el), ha = m(M.skin, el), tb = m(M.skin, el);
      up.geometry = G_UA; fo.geometry = G_FA;
      return { s, sh, delt, up, bi, el, ej, fo, ha, tb };
    });
    this.legs = [-1, 1].map(s => {
      const hp = g(this.bodyG), th = m(M.skin, hp), quad = m(M.mus, hp), kn = g(hp), kj = m(M.skin, kn), ca = m(M.skin, kn), cb = m(M.mus, kn), ft = m(M.skin, kn), hl = m(M.skin, kn);
      th.geometry = G_TH; ca.geometry = G_CA;
      return { s, hp, th, quad, kn, kj, ca, cb, ft, hl };
    });
    this.buildGear(style);
    this.setStyle(style, false);
    this.mood = 'normal'; this.eq = {};
  }
  buildGear(style) {
    const neon = style === 'neon';
    const MS = (o) => MAT(o);
    const GOLD = MS({ color: 0xe2a11b, metalness: .85, roughness: .28, emissive: neon ? 0x664400 : 0, emissiveIntensity: neon ? .4 : 0 });
    const BLACK = MS({ color: 0x111111, metalness: .4, roughness: .15 }), RED = MS({ color: neon ? 0xff2bd6 : 0xd81e2a, roughness: .5, emissive: neon ? 0xff2bd6 : 0, emissiveIntensity: neon ? .35 : 0, side: THREE.DoubleSide });
    const WHITE = MS({ color: 0xf4f4f4, roughness: .4 }), DROP = MS({ color: 0x8fdcff, roughness: .05, transparent: true, opacity: .85 });
    const SOFA = MS({ color: neon ? 0x231a4a : 0x4f5d7a, roughness: .8, emissive: neon ? 0x2b1060 : 0, emissiveIntensity: neon ? .5 : 0 });
    const mesh = (geo, mat, parent) => { const x = new THREE.Mesh(geo, mat); parent.add(x); return x; };
    const grp = parent => { const x = new THREE.Group(); parent.add(x); return x; };
    const G = this.gear = {};
    // 頭帶
    G.headband = mesh(new THREE.TorusGeometry(.5, .07, 12, 40), RED, this.headG); G.headband.position.set(0, .16, 0); G.headband.rotation.x = Math.PI / 2; G.headband.scale.set(.95, 1.06, 1);
    // 皇冠
    G.crown = grp(this.headG); G.crown.position.set(0, .5, 0);
    { const r = mesh(new THREE.TorusGeometry(.3, .05, 10, 32), GOLD, G.crown); r.rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, c = mesh(new THREE.ConeGeometry(.07, .22, 8), GOLD, G.crown); c.position.set(Math.sin(a) * .3, .12, Math.cos(a) * .3); } }
    // 墨鏡
    G.glasses = grp(this.headG);
    for (const sx of [-1, 1]) { const l = mesh(SPH, BLACK, G.glasses); l.position.set(sx * .17, .06, .46); l.scale.set(.16, .1, .05); }
    { const b = mesh(new THREE.BoxGeometry(.16, .03, .03), BLACK, G.glasses); b.position.set(0, .09, .49); }
    // 拳擊手套
    G.gloves = this.arms.map(A => { const x = mesh(SPH, RED, A.el); x.position.set(0, -1.45, .02); x.scale.set(.27, .3, .27); return x; });
    // 金腰帶
    G.belt = grp(this.torso);
    G.beltRing = mesh(new THREE.TorusGeometry(1, .11, 12, 48), GOLD, G.belt); G.beltRing.rotation.x = Math.PI / 2;
    G.buckle = mesh(new THREE.BoxGeometry(.42, .3, .08), GOLD, G.belt);
    // 馬賽克（不穿褲子，重點部位打碼）
    { const cv = document.createElement('canvas'); cv.width = 6; cv.height = 5; const cx = cv.getContext('2d');
      const tones = ['#f3b9a6', '#e07a5f', '#b8442f', '#ffd9cc', '#8f3324', '#f09a80', '#d0d0d0', '#a8a8a8'];
      for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { cx.fillStyle = tones[Math.floor(Math.random() * tones.length)]; cx.fillRect(x, y, 1, 1); }
      const tx = new THREE.CanvasTexture(cv); tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.colorSpace = THREE.SRGBColorSpace;
      G.mosaic = mesh(new THREE.BoxGeometry(.62, .52, .14), new THREE.MeshBasicMaterial({ map: tx }), this.torso); }
    // 丁字褲
    { const TH = MS({ color: neon ? 0xff2bd6 : 0x161616, roughness: .45, emissive: neon ? 0xff2bd6 : 0, emissiveIntensity: neon ? .35 : 0 });
      G.thong = grp(this.torso); const pouch = mesh(SPH, TH, G.thong); pouch.scale.set(.2, .2, .09); pouch.position.set(0, -.02, 0); pouch.rotation.x = .25;
      G.thongBand = mesh(new THREE.TorusGeometry(1, .03, 8, 48), TH, this.torso); G.thongBand.rotation.x = Math.PI / 2;
      for (const sx of [-1, 1]) { const st = mesh(new THREE.CylinderGeometry(.025, .025, .5, 6), TH, G.thong); st.position.set(sx * .27, .2, -.05); st.rotation.z = sx * 1.05; } }
    // 大象（不穿褲子，重點部位是一隻小象）
    { const GR = MS({ color: neon ? 0x6b7cff : 0x9aa1ab, roughness: .6, emissive: neon ? 0x2a2a90 : 0, emissiveIntensity: neon ? .4 : 0 }), PK = MS({ color: 0xf2a7b5, roughness: .6 }), EY = MS({ color: 0x111111, roughness: .3 });
      const e = G.ele = grp(this.torso);
      const hd = mesh(SPH, GR, e); hd.scale.set(.2, .19, .17);
      for (const sx of [-1, 1]) {
        const ear = mesh(SPH, GR, e); ear.position.set(sx * .21, .03, -.04); ear.scale.set(.14, .16, .035); ear.rotation.y = sx * -.5;
        const inn = mesh(SPH, PK, e); inn.position.set(sx * .215, .03, -.015); inn.scale.set(.1, .11, .02); inn.rotation.y = sx * -.5;
        const ey = mesh(SPH, EY, e); ey.position.set(sx * .075, .07, .15); ey.scale.set(.025, .03, .02);
      }
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -.02, .14), new THREE.Vector3(0, -.16, .2), new THREE.Vector3(0, -.3, .2), new THREE.Vector3(0, -.38, .28), new THREE.Vector3(0, -.36, .36)]);
      const tr = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .055, 12, false), GR); e.add(tr); tr.userData.trunk = true; e.userData.trunk = tr;
      const tip = mesh(SPH, GR, e); tip.position.set(0, -.36, .36); tip.scale.set(.06, .06, .06);
      G.eleBand = mesh(new THREE.TorusGeometry(1, .025, 8, 48), GR, this.torso); G.eleBand.rotation.x = Math.PI / 2; }
    // 披風
    G.cape = mesh(new THREE.CylinderGeometry(1, 1.45, 3.4, 28, 1, true, Math.PI * .6, Math.PI * .8), RED, this.torso);
    // 拿在手上的東西（獎盃、搖搖杯、洋芋片），保持直立
    const held = (A) => { const x = grp(A.el); x.position.set(0, -1.55, .12); return x; };
    G.trophy = held(this.arms[1]);
    { const cup = mesh(new THREE.CylinderGeometry(.3, .12, .42, 24), GOLD, G.trophy); cup.position.y = .55;
      const st = mesh(new THREE.CylinderGeometry(.05, .05, .25, 10), GOLD, G.trophy); st.position.y = .22;
      const bs = mesh(new THREE.BoxGeometry(.32, .1, .32), GOLD, G.trophy); bs.position.y = .06;
      for (const sx of [-1, 1]) { const hd = mesh(new THREE.TorusGeometry(.12, .03, 8, 16, Math.PI), GOLD, G.trophy); hd.position.set(sx * .3, .58, 0); hd.rotation.z = sx * -Math.PI / 2; } }
    G.shaker = held(this.arms[0]);
    { const b = mesh(new THREE.CylinderGeometry(.16, .14, .55, 18), WHITE, G.shaker); b.position.y = .3; const c = mesh(new THREE.CylinderGeometry(.165, .165, .12, 18), BLACK, G.shaker); c.position.y = .62; }
    G.chips = held(this.arms[1]);
    { const b = mesh(new THREE.BoxGeometry(.45, .62, .14), RED, G.chips); b.position.y = .32; }
    // 汗珠
    G.sweat = [0, 1, 2].map(i => { const d = mesh(SPH, DROP, this.headG); d.scale.set(.05, .08, .05); d.userData.o = i; return d; });
    // 沙發
    G.sofa = grp(this.root);
    [[3.6, .9, 1.6, 0, .55, -.5], [3.6, 2.0, .5, 0, 1.6, -1.15], [.5, 1.2, 1.6, -1.8, 1.0, -.5], [.5, 1.2, 1.6, 1.8, 1.0, -.5]].forEach(([w, h, d, x, y, z]) => { const b = mesh(new THREE.BoxGeometry(w, h, d), SOFA, G.sofa); b.position.set(x, y - .2, z); });
    // ===== 擴充配件 =====
    const YEL = MS({ color: 0xffd23f, roughness: .5 }), PINK = MS({ color: 0xffb3c7, roughness: .6 }), BLK2 = MS({ color: 0x1a1a1a, roughness: .7 }), SILV = MS({ color: 0xcfd6de, metalness: .9, roughness: .25 });
    const HALO = MS({ color: 0xffe27a, emissive: 0xffc400, emissiveIntensity: .9, metalness: .6, roughness: .3 });
    // 棒球帽
    G.cap = grp(this.headG); G.cap.position.set(0, .12, 0);
    { const d = mesh(new THREE.SphereGeometry(.52, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), RED, G.cap); d.scale.set(.95, .9, 1);
      const b = mesh(new THREE.CylinderGeometry(.36, .36, .04, 24, 1, false, -Math.PI / 2, Math.PI), RED, G.cap); b.position.set(0, .02, .38); b.scale.set(1.1, 1, 1.2); }
    // 聖誕帽
    G.santa = grp(this.headG); G.santa.position.set(0, .32, 0);
    { const c = mesh(new THREE.ConeGeometry(.46, .9, 24), MS({ color: 0xd81e2a, roughness: .7 }), G.santa); c.position.set(0, .4, -.05); c.rotation.x = -.35;
      const r = mesh(new THREE.TorusGeometry(.45, .1, 10, 28), WHITE, G.santa); r.rotation.x = Math.PI / 2;
      const ball = mesh(SPH, WHITE, G.santa); ball.position.set(0, .78, -.36); ball.scale.setScalar(.12); }
    // 兔耳
    G.bunny = grp(this.headG); G.bunny.position.set(0, .45, 0);
    for (const sx of [-1, 1]) { const e = mesh(SPH, PINK, G.bunny); e.position.set(sx * .2, .38, 0); e.scale.set(.1, .38, .06); e.rotation.z = -sx * .2; const i = mesh(SPH, WHITE, G.bunny); i.position.set(sx * .2, .38, .04); i.scale.set(.06, .3, .03); i.rotation.z = -sx * .2; }
    // 惡魔角
    G.horns = grp(this.headG);
    for (const sx of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(.08, .32, 12), MS({ color: 0xb3121d, roughness: .4 }), G.horns); h.position.set(sx * .28, .5, .05); h.rotation.z = -sx * .45; }
    // 天使光環
    G.halo = mesh(new THREE.TorusGeometry(.34, .045, 10, 40), HALO, this.headG); G.halo.position.set(0, .82, 0); G.halo.rotation.x = Math.PI / 2 - .25;
    // 八字鬍
    G.mustache = grp(this.headG);
    for (const sx of [-1, 1]) { const m = mesh(SPH, BLK2, G.mustache); m.position.set(sx * .1, -.14, .46); m.scale.set(.12, .045, .04); m.rotation.z = sx * .35; }
    // 耳機
    G.phones = grp(this.headG);
    { const band = mesh(new THREE.TorusGeometry(.5, .04, 8, 30, Math.PI), BLK2, G.phones); band.position.set(0, .05, 0);
      for (const sx of [-1, 1]) { const cup = mesh(new THREE.CylinderGeometry(.16, .16, .1, 20), RED, G.phones); cup.rotation.z = Math.PI / 2; cup.position.set(sx * .48, .0, 0); } }
    // 金項鍊
    G.chain = mesh(new THREE.TorusGeometry(1, .05, 8, 40), GOLD, this.torso); G.chain.rotation.set(0, 0, 0);
    // 金牌
    G.medal = grp(this.torso);
    { G.medalRibbon = mesh(new THREE.TorusGeometry(1, .025, 6, 30), RED, G.medal);
      const d = G.medalDisk = mesh(new THREE.CylinderGeometry(.2, .2, .06, 28), GOLD, G.medal); d.rotation.x = Math.PI / 2; }
    // 護腕
    G.wrist = this.arms.map(A => { const w = mesh(new THREE.TorusGeometry(.2, .07, 8, 20), WHITE, A.el); w.rotation.x = Math.PI / 2; w.position.set(0, -1.2, 0); return w; });
    // 啞鈴、香蕉（拿在左手）
    G.dumbbell = held(this.arms[0]);
    { const bar = mesh(new THREE.CylinderGeometry(.05, .05, .9, 10), SILV, G.dumbbell); bar.rotation.z = Math.PI / 2; bar.position.y = .1;
      for (const sx of [-1, 1]) { const pl = mesh(new THREE.CylinderGeometry(.2, .2, .14, 20), BLK2, G.dumbbell); pl.rotation.z = Math.PI / 2; pl.position.set(sx * .36, .1, 0); } }
    G.banana = held(this.arms[0]);
    { const b = mesh(new THREE.TorusGeometry(.32, .09, 10, 20, Math.PI * .75), YEL, G.banana); b.position.set(-.1, .1, 0); b.rotation.z = .5; }
    // 光環特效（腳下旋轉）
    G.aura = grp(this.root); G.aura.position.y = .05;
    G.auraGold = mesh(new THREE.TorusGeometry(1.7, .05, 8, 64), HALO, G.aura); G.auraGold.rotation.x = Math.PI / 2;
    G.auraRain = grp(G.aura);
    [0xff5c8a, 0xffd23f, 0x3ccf8e, 0x4aa3ff, 0xb36bff].forEach((c, i) => { const r = mesh(new THREE.TorusGeometry(1.5 + i * .12, .035, 6, 64), MS({ color: c, emissive: c, emissiveIntensity: .8 }), G.auraRain); r.rotation.x = Math.PI / 2; r.position.y = i * .12; });
    // ===== 更多手持物（左手） =====
    const HM = (c, o = {}) => MS({ color: c, roughness: .55, ...o });
    G.drum = held(this.arms[0]);
    { const meat = mesh(SPH, HM(0xb8652b, { roughness: .45 }), G.drum); meat.scale.set(.3, .4, .3); meat.position.y = .62;
      const crisp = mesh(SPH, HM(0xd98a3d, { roughness: .4 }), G.drum); crisp.scale.set(.18, .14, .1); crisp.position.set(-.1, .78, .2);
      const bone = mesh(new THREE.CylinderGeometry(.055, .055, .38, 10), WHITE, G.drum); bone.position.y = .2;
      for (const sx of [-1, 1]) { const k = mesh(SPH, WHITE, G.drum); k.scale.setScalar(.08); k.position.set(sx * .06, .02, 0); } }
    G.scale = held(this.arms[0]);
    { const plate = mesh(new THREE.BoxGeometry(.62, .62, .09), HM(0xf2f2f2, { roughness: .3 }), G.scale); plate.position.y = .42;
      const dial = mesh(new THREE.CylinderGeometry(.17, .17, .03, 24), HM(0x222222), G.scale); dial.rotation.x = Math.PI / 2; dial.position.set(0, .5, .06);
      const face = mesh(new THREE.CylinderGeometry(.14, .14, .02, 24), WHITE, G.scale); face.rotation.x = Math.PI / 2; face.position.set(0, .5, .075);
      const ndl = mesh(new THREE.BoxGeometry(.02, .12, .01), HM(0xe02a2a), G.scale); ndl.position.set(.03, .53, .09); ndl.rotation.z = -.6;
      for (const sx of [-1, 1]) { const pad = mesh(new THREE.BoxGeometry(.18, .26, .02), HM(0xcfcfcf), G.scale); pad.position.set(sx * .17, .28, .055); } }
    G.potato = held(this.arms[0]);
    { const sp = mesh(SPH, HM(0x9a3b5a, { roughness: .8 }), G.potato); sp.scale.set(.17, .4, .17); sp.position.y = .45; sp.rotation.z = .25;
      const bite = mesh(SPH, HM(0xffc94a, { roughness: .5 }), G.potato); bite.scale.set(.13, .06, .13); bite.position.set(-.09, .82, 0); bite.rotation.z = .25; }
    G.crab = held(this.arms[0]);
    { const red = HM(0xe2452f, { roughness: .4 }), body = mesh(SPH, red, G.crab); body.scale.set(.42, .2, .32); body.position.y = .55;
      for (const sx of [-1, 1]) {
        const st = mesh(new THREE.CylinderGeometry(.02, .02, .14, 6), red, G.crab); st.position.set(sx * .09, .75, .2);
        const ey = mesh(SPH, WHITE, G.crab); ey.scale.setScalar(.05); ey.position.set(sx * .09, .83, .2); const pu = mesh(SPH, HM(0x111111), G.crab); pu.scale.setScalar(.025); pu.position.set(sx * .09, .84, .24);
        const arm = mesh(new THREE.CylinderGeometry(.045, .045, .3, 8), red, G.crab); arm.position.set(sx * .45, .62, .1); arm.rotation.z = sx * 1.1;
        const claw = mesh(SPH, red, G.crab); claw.scale.set(.16, .13, .1); claw.position.set(sx * .62, .76, .12);
        const pin = mesh(new THREE.ConeGeometry(.05, .16, 8), red, G.crab); pin.position.set(sx * .68, .9, .12); pin.rotation.z = -sx * .4;
        for (let i = 0; i < 3; i++) { const lg = mesh(new THREE.CylinderGeometry(.02, .02, .28, 6), red, G.crab); lg.position.set(sx * .36, .42, -.12 + i * .12); lg.rotation.z = sx * 2.2; } } }
    G.cone = held(this.arms[0]);
    { const or = HM(0xff7a1a, { roughness: .45 });
      const base = mesh(new THREE.BoxGeometry(.56, .06, .56), HM(0xe0601a), G.cone); base.position.y = .03;
      const c = mesh(new THREE.ConeGeometry(.24, .78, 24), or, G.cone); c.position.y = .45;
      const band = mesh(new THREE.CylinderGeometry(.155, .19, .12, 24, 1, true), WHITE, G.cone); band.position.y = .42; }
    G.drum.scale.setScalar(1.75); G.scale.scale.setScalar(1.6); G.potato.scale.setScalar(1.8); G.crab.scale.setScalar(1.55); G.cone.scale.setScalar(2);
    // ===== 原創健身小怪獸（夥伴） =====
    const PM = (c, o = {}) => MS({ color: c, roughness: .55, ...o });
    const eyes = (parent, x, y, z, r = .07, gap = .14) => { for (const sx of [-1, 1]) { const w = mesh(SPH, WHITE, parent); w.position.set(x + sx * gap, y, z); w.scale.setScalar(r * 1.5); const b = mesh(SPH, BLK2, parent); b.position.set(x + sx * gap, y, z + r * .9); b.scale.setScalar(r * .8); } };
    // 另一半：站在肌肉人左邊，手會去牽肌肉人的手
    G.pals = {};
    {
      const SKIN2 = MS({ color: neon ? 0x2a6f9a : 0xf0c2a2, roughness: .6, emissive: neon ? 0x0a4a6a : 0, emissiveIntensity: neon ? .35 : 0 });
      const HAIR = c => MS({ color: c, roughness: .7 }), CL = (c, e) => MS({ color: c, roughness: .6, emissive: neon ? (e || c) : 0, emissiveIntensity: neon ? .3 : 0 });
      const DOT = MS({ color: 0x1a1a1a, roughness: .4 }), BLUSH = MS({ color: 0xf28b8b, roughness: .8, transparent: true, opacity: .7 });
      // 另一半也是肌肉人：同一套肌肉結構，縮小一點，站在左邊
      const make = (k, o) => {
        const g = grp(this.root); g.visible = false; g.position.set(-3.05, .1, .1); g.rotation.y = .3; g.scale.setScalar(.62); G.pals[k] = g;
        const body = grp(g); g.userData.body = body;
        const SK = o.skin, MU = o.mus;
        const P = (mat, par, x, y, z, sx, sy, sz, geo = SPH) => { const m = mesh(geo, mat, par); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };
        const Wc = o.wc, Ww = .69, Wh = .77;
        P(o.bot, body, 0, 3.75, 0, Wh, .55, .52);
        P(SK, body, 0, 4.6, .02, Ww, .85, .55);
        P(SK, body, 0, 5.55, 0, Wc, .95, .64);
        P(SK, body, 0, 6.2, -.08, .68, .32, .34);
        P(SK, body, 0, 6.45, -.02, .24, .55, .23);
        for (const sx of [-1, 1]) { const pc = P(MU, body, sx * (.25 + .1 * Wc), 5.72, .22, .55 * Wc / 1.3, .37, .38); pc.rotation.z = -sx * .18;
          if (o.bikini) { const bt = P(o.top, body, sx * (.25 + .1 * Wc), 5.68, .5, .3, .24, .14); bt.rotation.z = -sx * .18; } }
        if (o.bikini) P(o.top, body, 0, 5.82, .5, .06, .05, .05);
        for (let r = 0; r < 3; r++) for (const sx of [-1, 1]) P(MU, body, sx * .155, 5.0 - r * .29, .49, .14, .11, .085);
        // 頭、臉、頭髮
        const hd = grp(body); hd.position.set(0, 7.15, 0); g.userData.head = hd;
        P(SK, hd, 0, 0, 0, .5, .57, .53);
        for (const sx of [-1, 1]) { P(DOT, hd, sx * .18, .05, .48, .065, .075, .04); P(BLUSH, hd, sx * .29, -.12, .44, .09, .05, .02); }
        const sm = mesh(new THREE.TorusGeometry(.08, .018, 6, 16, Math.PI), DOT, hd); sm.position.set(0, -.16, .5); sm.rotation.z = Math.PI;
        P(o.hair, hd, 0, .14, -.04, .53, .5, .52);
        if (o.long) { P(o.hair, hd, 0, -.4, -.26, .52, .8, .3); P(o.hair, hd, 0, .34, .3, .46, .16, .2); P(o.acc, hd, .34, .44, .1, .17, .11, .08); P(o.acc, hd, .34, .44, .1, .05, .05, .1); }
        else { const fr = P(o.hair, hd, .04, .36, .3, .42, .14, .22); fr.rotation.z = -.2; }
        // 手臂：三角肌、上臂、二頭肌、前臂、拳頭；靠肌肉人那隻會去牽手
        const arm = sx => { P(MU, body, sx * Wc * .98, 5.9, 0, .42, .46, .4); const sh = grp(body); sh.position.set(sx * Wc * .98, 6.0, 0);
          P(SK, sh, 0, -.05, 0, .32, 1.5, .32, G_UA); P(MU, sh, 0, -.72, .15, .3, .52, .34);
          const el = grp(sh); el.position.y = -1.55; P(SK, el, 0, 0, 0, .23, 1.36, .23, G_FA); P(SK, el, 0, -1.5, .01, .23, .26, .22);
          sh.userData.el = el; return sh; };
        const far = arm(-1); far.rotation.z = -.12; g.userData.far = far;
        const near = arm(1); g.userData.near = near;
        // 腿
        for (const sx of [-1, 1]) { const hp = grp(body); hp.position.set(sx * .37, 3.55, 0);
          P(SK, hp, 0, .05, 0, .42, 1.95, .42, G_TH); P(MU, hp, 0, -.78, .08, .36, .78, .37);
          if (o.shortsLeg) P(o.bot, hp, 0, -.2, 0, .47, .5, .47);
          const kn = grp(hp); kn.position.y = -1.92;
          P(SK, kn, 0, 0, -.02, .27, 1.62, .27, G_CA); P(MU, kn, 0, -.5, -.09, .27, .45, .31);
          P(o.shoe, kn, 0, -1.72, .2, .34, .17, .46); P(o.shoe, kn, 0, -1.66, -.02, .3, .18, .28); }
        // 愛心（牽到手時出現）
        const hs = new THREE.Shape(); hs.moveTo(0, -.18); hs.bezierCurveTo(-.32, .06, -.14, .3, 0, .14); hs.bezierCurveTo(.14, .3, .32, .06, 0, -.18);
        const heart = mesh(new THREE.ShapeGeometry(hs), MS({ color: 0xff4d6d, roughness: .4, emissive: 0xff4d6d, emissiveIntensity: .35, side: THREE.DoubleSide }), this.root); heart.visible = false; heart.scale.setScalar(1.3); g.userData.heart = heart;
      };
      const MUS2 = MS({ color: neon ? 0x2f86b8 : 0xe6ad8a, roughness: .55, emissive: neon ? 0x0a5a80 : 0, emissiveIntensity: neon ? .45 : 0 });
      make('pgf', { wc: 1.15, bikini: true, long: true, skin: SKIN2, mus: MUS2, top: CL(0xe8657a, 0xff2bd6), bot: CL(0xe8657a, 0xff2bd6), shoe: CL(0xffffff), hair: HAIR(0x3b2416), acc: CL(0xffd23f) });
      make('pbf', { wc: 1.31, skin: SKIN2, mus: MUS2, bot: CL(0x3d7fd9, 0x00e5ff), shortsLeg: true, shoe: CL(0xf2f2f2), hair: HAIR(0x1d1a18) });
    }
    G.pets = {};
    const petG = () => { const g = grp(this.root); g.position.set(1.55, -.2, .9); g.scale.setScalar(1.45); g.visible = false; return g; };
    { const g = G.pets.pturtle = petG(), sk = PM(0x6bbf59);
      const body = mesh(SPH, sk, g); body.scale.set(.45, .22, .55); body.position.y = .3;
      const head = mesh(SPH, sk, g); head.scale.setScalar(.22); head.position.set(0, .42, .55); eyes(g, 0, .5, .72, .045, .09);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => { const l = mesh(SPH, sk, g); l.scale.set(.12, .1, .12); l.position.set(x * .32, .12, z * .32); });
      const bar = mesh(new THREE.CylinderGeometry(.05, .05, 1.1, 10), SILV, g); bar.rotation.z = Math.PI / 2; bar.position.y = .6;
      for (const sx of [-1, 1]) { const pl = mesh(new THREE.CylinderGeometry(.28, .28, .14, 22), BLK2, g); pl.rotation.z = Math.PI / 2; pl.position.set(sx * .42, .6, 0); }
      g.userData.kind = 'hop'; }
    { const g = G.pets.pslime = petG();
      const b = mesh(SPH, PM(0x9b6b43, { roughness: .2, transparent: true, opacity: .92 }), g); b.scale.set(.5, .42, .5); b.position.y = .42; g.userData.blob = b;
      const hi = mesh(SPH, MS({ color: 0xffffff, transparent: true, opacity: .5 }), g); hi.scale.set(.1, .06, .05); hi.position.set(-.2, .7, .32);
      eyes(g, 0, .5, .42, .06, .13);
      const scoop = mesh(new THREE.CylinderGeometry(.08, .1, .12, 12), WHITE, g); scoop.position.set(.1, .9, 0); scoop.rotation.z = .4;
      g.userData.kind = 'squash'; }
    { const g = G.pets.pchick = petG();
      const b = mesh(SPH, WHITE, g); b.scale.set(.4, .45, .4); b.position.y = .5;
      const h2 = mesh(SPH, WHITE, g); h2.scale.setScalar(.27); h2.position.set(0, 1.0, .05);
      eyes(g, 0, 1.05, .25, .045, .1);
      const beak = mesh(new THREE.ConeGeometry(.07, .18, 10), PM(0xffa21f), g); beak.rotation.x = Math.PI / 2; beak.position.set(0, .97, .33);
      for (let i = 0; i < 3; i++) { const c = mesh(SPH, PM(0xe02a2a), g); c.scale.setScalar(.08); c.position.set(0, 1.3 + (i === 1 ? .05 : 0), (i - 1) * .1); }
      const band = mesh(new THREE.TorusGeometry(.27, .04, 8, 24), PM(0xe02a2a), g); band.rotation.x = Math.PI / 2; band.position.set(0, 1.13, .05);
      for (const sx of [-1, 1]) { const w = mesh(SPH, WHITE, g); w.scale.set(.08, .25, .2); w.position.set(sx * .4, .55, 0); w.rotation.z = sx * .4; g.userData['w' + sx] = w; }
      for (const sx of [-1, 1]) { const l = mesh(new THREE.CylinderGeometry(.03, .03, .2, 6), PM(0xffa21f), g); l.position.set(sx * .12, .08, 0); }
      g.userData.kind = 'hop'; }
    { const g = G.pets.pfrog = petG(), sk = PM(0x3fae5a);
      const b = mesh(SPH, sk, g); b.scale.set(.5, .38, .42); b.position.y = .38;
      for (const sx of [-1, 1]) { const e = mesh(SPH, sk, g); e.scale.setScalar(.15); e.position.set(sx * .2, .75, .15); }
      eyes(g, 0, .78, .28, .06, .2);
      const belly = mesh(SPH, PM(0xd9f0b8), g); belly.scale.set(.32, .26, .12); belly.position.set(0, .34, .34);
      for (let r = 0; r < 4; r++) for (const sx of [-1, 1]) { const a = mesh(SPH, PM(0xbfe39a), g); a.scale.set(.07, .045, .04); a.position.set(sx * .07, .48 - r * .085, .45); }
      for (const sx of [-1, 1]) { const l = mesh(SPH, sk, g); l.scale.set(.18, .1, .26); l.position.set(sx * .38, .1, .1); }
      g.userData.kind = 'hop'; }
    { const g = G.pets.pdragon = petG(), sk = PM(0x8a5cf0, { emissive: neon ? 0x4a20a0 : 0, emissiveIntensity: neon ? .4 : 0 });
      g.position.set(1.6, 1.2, .6);
      const b = mesh(SPH, sk, g); b.scale.set(.35, .42, .35);
      const hd = mesh(SPH, sk, g); hd.scale.setScalar(.26); hd.position.set(0, .5, .12); eyes(g, 0, .55, .34, .05, .1);
      const belly = mesh(SPH, PM(0xf3d36b), g); belly.scale.set(.22, .3, .1); belly.position.set(0, -.02, .28);
      for (const sx of [-1, 1]) { const tr = mesh(SPH, PM(0xb08cff), g); tr.scale.set(.42, .32, .18); tr.position.set(sx * .42, .25, -.15); g.userData['w' + sx] = tr;
        const hn = mesh(new THREE.ConeGeometry(.05, .2, 8), PM(0xf3d36b), g); hn.position.set(sx * .12, .78, .08); hn.rotation.z = -sx * .3; }
      const tail = mesh(new THREE.ConeGeometry(.12, .55, 10), sk, g); tail.position.set(0, -.35, -.3); tail.rotation.x = -2.2;
      g.userData.kind = 'fly'; }
    this.held = [G.trophy, G.shaker, G.chips, G.dumbbell, G.banana, G.drum, G.scale, G.potato, G.crab, G.cone];
  }
  setGear(eq = {}, mood = this.mood) {
    this.eq = eq; this.mood = mood; const G = this.gear;
    ['cap', 'santa', 'bunny', 'horns', 'halo'].forEach(k => G[k].visible = eq.head === k || (k === 'halo' && eq.head === 'halo'));
    G.mustache.visible = eq.face === 'mustache'; G.phones.visible = eq.ears === 'phones';
    G.chain.visible = eq.neck === 'chain'; G.medal.visible = eq.neck === 'medal';
    G.wrist.forEach(w => w.visible = eq.hands === 'wrist');
    G.dumbbell.visible = eq.hold === 'dumbbell' && mood !== 'fresh'; G.banana.visible = eq.hold === 'banana' && mood !== 'fresh';
    G.aura.visible = !!eq.aura && mood !== 'lazy'; G.auraGold.visible = eq.aura === 'auragold'; G.auraRain.visible = eq.aura === 'aurarain';
    G.pets && Object.entries(G.pets).forEach(([k, g]) => g.visible = eq.pet === k);
    G.pals && Object.entries(G.pals).forEach(([k, g]) => { g.visible = eq.pal === k; if (g.userData.heart) g.userData.heart.visible = false; });
    // 有另一半時整組往右挪一點，兩個人都放得進畫面
    { const on = !!(eq.pal && G.pals[eq.pal]); this.root.position.x = on ? .55 : 0; this.root.scale.setScalar(on ? .86 : 1); }
    ['drum', 'scale', 'potato', 'crab', 'cone'].forEach(k => { if (G[k]) G[k].visible = eq.hold === k && mood !== 'fresh' && mood !== 'lazy'; });
    // 換回「原本」時要先把顏色重設成目前風格的預設值
    if (this._style !== undefined) this.setStyle(this._style, this._weak); else this.applySkin();
    G.headband.visible = eq.head === 'headband'; G.crown.visible = eq.head === 'crown';
    G.glasses.visible = eq.face === 'glasses';
    G.gloves.forEach((x, i) => { x.visible = eq.hands === 'gloves'; this.arms[i].ha.visible = eq.hands !== 'gloves'; });
    { const nude = eq.shorts === 'shmosaic' || eq.shorts === 'shele' || eq.shorts === 'shthong'; G.thong.visible = G.thongBand.visible = eq.shorts === 'shthong'; this.pelvis.material = nude ? this.mat.skin : this.mat.short; G.mosaic.visible = eq.shorts === 'shmosaic'; G.ele.visible = G.eleBand.visible = eq.shorts === 'shele'; }
    G.belt.visible = eq.waist === 'belt'; G.cape.visible = eq.back === 'cape';
    G.trophy.visible = eq.hold === 'trophy' && mood !== 'lazy';
    G.shaker.visible = mood === 'fresh'; G.chips.visible = mood === 'lazy';
    G.sweat.forEach(d => d.visible = mood === 'fresh'); G.sofa.visible = mood === 'lazy';
  }
  applySkin() {
    const eq = this.eq || {}, M = this.mat;
    const SK = { skgold: [0xe2a11b, 0xffcf4a, .85, .28], skchrome: [0xb8c2cc, 0xe6edf3, 1, .14], skgreen: [0x3f9b4a, 0x63c46f, 0, .55], skalien: [0x4a7fe0, 0x7fb0ff, .1, .4], skchoc: [0x5e3520, 0x8a5233, .1, .45] };
    const SH = { shblack: 0x161616, shpink: 0xff6fa5, shblue: 0x2f6fd8, shgold: 0xe2a11b };
    if (SK[eq.skin]) { const [a, b, mt, r] = SK[eq.skin]; M.skin.color.setHex(a); M.mus.color.setHex(b); M.skin.metalness = M.mus.metalness = mt; M.skin.roughness = M.mus.roughness = r; }
    if (SH[eq.shorts]) { M.short.color.setHex(SH[eq.shorts]); M.short.metalness = eq.shorts === 'shgold' ? .8 : 0; }
  }
  setStick(k, style, weak) { const was = (this.stick || 0) > .5; this.stick = k; if ((k > .5) !== was) this.setStyle(style, weak); }
  setStyle(style, weak) {
    this._style = style; this._weak = weak;
    const p = paletteFor(style), M = this.mat, gray = new THREE.Color(0x8a8a8a);
    const col = (hex) => { const c = new THREE.Color(hex); return weak ? c.lerp(gray, 0.5) : c; };
    for (const [k, hex] of [['skin', p.skin], ['mus', p.mus], ['short', p.short]]) {
      M[k].color = col(hex); M[k].roughness = p.rough; M[k].metalness = p.metal;
      M[k].emissive = new THREE.Color(k === 'short' ? p.shortEm : p.em);
      M[k].emissiveIntensity = (k === 'mus' ? p.emI * 1.6 : p.emI) * (weak ? 0.5 : 1);
    }
    this.applySkin && this.gear && this.applySkin();
    if (this.stick > .5) { const sc = new THREE.Color(style === 'neon' ? 0x7fefff : 0xb9b9be); ['skin', 'mus', 'short'].forEach(k => { M[k].color = sc.clone(); M[k].metalness = 0; M[k].roughness = .7; M[k].emissive = new THREE.Color(style === 'neon' ? 0x00e5ff : 0); M[k].emissiveIntensity = style === 'neon' ? .5 : 0; }); }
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
    const TR = this.eq && this.eq.body === 'bigtraps';
    S(this.traps, 0, 6.2 + dY + .08 * q.traps + (TR ? .2 : 0), TR ? -.2 : -0.08, (0.45 + 0.45 * bk) * (1 + .15 * q.traps) * (TR ? 1.8 : 1), (0.26 + 0.14 * bk) * (1 + .5 * q.traps) * (TR ? 2.2 : 1), TR ? .46 : 0.34);
    S(this.neck, 0, 6.45 + dY, -0.02, (0.27 + 0.1 * bk) * (this.eq && this.eq.body === 'bigtraps' ? 1.9 : 1), 0.55, (0.25 + 0.08 * bk) * (this.eq && this.eq.body === 'bigtraps' ? 1.6 : 1));
    this.headG.position.set(0, 7.15 + dY * 1.4, 0.05 * droop);
    this.headG.rotation.x = 0.35 * droop + q.head;
    this.torso.rotation.y = q.ry * .35; this.root.userData.ry = q.ry;
    S(this.head, 0, 0, 0, 0.5, 0.57, 0.53);
    this.eyes.forEach((e, i) => S(e, (i ? 1 : -1) * 0.18, 0.05, 0.48, 0.065, 0.075, 0.04));
    this.pecs.forEach((p, i) => { S(p, (i ? 1 : -1) * (0.27 + 0.16 * ch), 5.72 + dY, 0.14 + 0.17 * ch, 0.44 + 0.26 * ch, 0.32 + 0.12 * ch, 0.32 + 0.12 * ch); p.rotation.z = (i ? -1 : 1) * .18; });
    this.abs.forEach(a => { const k = (0.6 + 0.4 * co) * (1 + .12 * q.abs); S(a, a.userData.s * 0.155, 5.0 - a.userData.r * 0.29, 0.44 + 0.09 * co, 0.165 * k, 0.13 * k, 0.07 + 0.03 * co); a.visible = co > 0.3; });
    const Ws = Wc * 0.98, tU = 0.2 + 0.24 * ar, tF = 0.16 + 0.13 * ar;
    this.arms.forEach(A => {
      const s = A.s;
      A.sh.position.set(s * Ws, 6.0 + dY * 1.5, 0);
      const i = s > 0 ? 1 : 0;
      A.sh.rotation.z = s * (q.sz[i] - droop * 0.08);
      A.sh.rotation.x = q.sx[i];
      S(A.delt, 0, -0.1, 0, 0.3 + 0.24 * sh, 0.36 + 0.2 * sh, 0.3 + 0.2 * sh);
      S(A.up, 0, -0.05, 0, tU, 1.5, tU);
      S(A.bi, 0, -0.72, 0.06 + 0.09 * ar, tU * 0.85 + 0.05 * ar, 0.5 + 0.06 * q.bi, tU * (0.9 + 0.45 * ar * (0.5 + q.bi)));
      A.el.position.set(0, -1.55, 0);
      A.el.rotation.z = s * q.ez[i];
      A.el.rotation.x = q.ex[i];
      S(A.fo, 0, 0, 0, tF, 1.36, tF); A.ej.visible = false;
      { const fw = tF * .62 + .09; S(A.ha, 0, -1.5, 0.01, fw, fw * 1.12, fw * .95); A.ha.rotation.set(0, 0, 0); S(A.tb, -s * fw * .55, -1.43, fw * .62, fw * .38, fw * .5, fw * .38); A.tb.visible = A.ha.visible; }
    });
    if (this.gear) {
      const G = this.gear;
      G.belt.position.set(0, 4.22, .02); G.beltRing.scale.set(Ww * 1.04, (0.5 + 0.08 * co) * 1.1, 1); G.buckle.position.set(0, 0, (0.5 + 0.08 * co) * 1.1 + .03);
      G.cape.position.set(0, 4.55 + dY, -.05); G.cape.scale.set(Wc * 1.02, 1, .72 + .1 * bk);
      if (G.chain.visible || G.medal.visible) {
        // 項鍊和獎牌沿著胸口表面繞一圈，跟著胸肌、斜方肌大小重畫
        const TR2 = this.eq && this.eq.body === 'bigtraps', cz = this.chest.scale.z, sw = (0.5 + 0.32 * bk) * (TR2 ? 1.5 : 1);
        const key = [cz, sw, dY].map(x => Math.round(x * 25)).join();
        if (G.chain.userData.key !== key) {
          G.chain.userData.key = key; const V3 = (x, y, z) => new THREE.Vector3(x, y, z), f = cz + .09;
          const cpts = [V3(0, 5.72 + dY, f), V3(.3, 5.86 + dY, f * .92), V3(sw * .9, 6.2 + dY, cz * .45), V3(sw * .7, 6.45 + dY, -.12), V3(0, 6.55 + dY, -.28), V3(-sw * .7, 6.45 + dY, -.12), V3(-sw * .9, 6.2 + dY, cz * .45), V3(-.3, 5.86 + dY, f * .92)];
          G.chain.geometry.dispose(); G.chain.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cpts, true), 80, .075, 8, true);
          const md = 5.22 + dY, mf = cz * .96 + .1;
          const rpts = [V3(-sw * .62, 6.5 + dY, -.1), V3(-sw * .85, 6.15 + dY, cz * .5), V3(-.3, 5.75 + dY, cz + .07), V3(-.08, md + .2, mf), V3(.08, md + .2, mf), V3(.3, 5.75 + dY, cz + .07), V3(sw * .85, 6.15 + dY, cz * .5), V3(sw * .62, 6.5 + dY, -.1), V3(0, 6.6 + dY, -.25)];
          G.medalRibbon.geometry.dispose(); G.medalRibbon.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rpts, true), 80, .04, 6, true);
          G.medalDisk.position.set(0, md, mf + .02);
        }
      }
      G.mosaic.position.set(0, 3.58, 0.5); G.mosaic.scale.set(Wh / .76, 1, 1);
      G.ele.position.set(0, 3.58, 0.48); G.ele.scale.setScalar(1.45); G.ele.rotation.x = Math.sin(t * 2.4) * .06 + pose * -.25; G.ele.rotation.z = Math.sin(t * 1.7) * .05;
      G.eleBand.position.set(0, 3.95, 0); G.eleBand.scale.set(Wh * 1.0, 0.5, 1);
      G.thong.position.set(0, 3.6, 0.5); G.thong.scale.set(Wh / .76, 1, 1); G.thongBand.position.set(0, 3.98, 0); G.thongBand.scale.set(Wh * 1.0, 0.5, 1);
      { const kk = Math.max(.001, 1 - (this.stick || 0)); G.mosaic.scale.multiplyScalar(kk); G.ele.scale.setScalar(1.45 * kk); G.eleBand.scale.multiplyScalar(kk); G.thong.scale.multiplyScalar(kk); G.thongBand.scale.multiplyScalar(kk); }
      { const pg = this.eq && G.pets && G.pets[this.eq.pet];
        if (pg && pg.visible) { const kd = pg.userData.kind, jump = pose * .6;
          if (kd === 'fly') { pg.position.y = 1.2 + Math.sin(t * 2.2) * .15 + jump * .6; pg.rotation.y = Math.sin(t * .8) * .4 + pose * Math.PI; [-1, 1].forEach(sx => { const w = pg.userData['w' + sx]; if (w) w.rotation.z = sx * (Math.sin(t * 9) * .35); }); }
          else if (kd === 'squash') { const ph = Math.abs(Math.sin(t * 3)); pg.position.y = -.2 + ph * .25 + jump; const bl = pg.userData.blob; if (bl) bl.scale.set(.5 * (1 + .12 * (1 - ph)), .42 * (1 - .12 * (1 - ph)), .5 * (1 + .12 * (1 - ph))); }
          else { pg.position.y = -.2 + Math.abs(Math.sin(t * 3.2)) * .18 + jump; pg.rotation.y = -.25 + Math.sin(t * .7) * .25; [-1, 1].forEach(sx => { const w = pg.userData['w' + sx]; if (w) w.rotation.z = sx * (.4 + Math.abs(Math.sin(t * 8)) * .5 * pose); }); }
        } }
      G.aura.rotation.y = t * .8; G.auraRain.position.y = Math.sin(t * 2) * .05;
      G.sweat.forEach(d => { const ph = ((t * .7 + d.userData.o / 3) % 1); d.position.set((d.userData.o - 1) * .32, .3 - ph * .9, .38 - Math.abs(d.userData.o - 1) * .12); });
    }
    const tT = 0.28 + 0.26 * lg, tC = 0.19 + 0.15 * lg;
    this.legs.forEach(L => {
      const s = L.s;
      L.hp.position.set(s * 0.36 * (Wh / 0.76), 3.55, 0);
      const j = s > 0 ? 1 : 0;
      L.hp.rotation.z = s * q.hz[j];
      L.hp.rotation.x = q.hx[j];
      S(L.th, 0, 0.05, 0, tT, 1.95, tT);
      S(L.quad, 0, -0.78, 0.04 + 0.06 * lg, tT * 0.86, 0.78, tT * (0.82 + 0.2 * lg));
      L.kn.position.set(0, -1.92, 0);
      L.kn.rotation.z = -s * pose * 0.06;
      L.kn.rotation.x = q.kx[j];
      S(L.ca, 0, 0, -0.02, tC, 1.62, tC); L.kj.visible = false;
      S(L.cb, 0, -0.5, -0.05 - 0.04 * lg, tC * 1.0, 0.45, tC * (1.0 + 0.25 * lg));
      { const fz = .2 + .1 * lg; S(L.ft, 0, -1.72, 0.2, fz + .04, 0.15, 0.42 + .06 * lg); S(L.hl, 0, -1.66, -0.02, fz, 0.17, fz * .95); }
    });
    // 火柴人：很久沒練時，身體縮成細線、肌肉消失
    const k = this.stick || 0;
    if (k > 0) {
      const thin = (m, r, ys) => { m.scale.x = lerp(m.scale.x, r, k); m.scale.z = lerp(m.scale.z, r, k); if (ys !== undefined) m.scale.y = lerp(m.scale.y, ys, k); };
      const gone = m => { m.scale.multiplyScalar(Math.max(.001, 1 - k)); };
      thin(this.chest, .09, 1.05); this.chest.position.y = lerp(this.chest.position.y, 5.5, k);
      thin(this.abd, .09, .9); thin(this.pelvis, .14, .22); thin(this.neck, .07, .45);
      gone(this.traps); this.pecs.forEach(gone); this.abs.forEach(gone);
      this.arms.forEach(A => { thin(A.up, .07); thin(A.fo, .07); A.ej.scale.lerp(new THREE.Vector3(.075, .075, .075), k); gone(A.bi); gone(A.delt); A.ha.scale.lerp(new THREE.Vector3(.12, .12, .12), k); gone(A.tb); A.sh.position.x = lerp(A.sh.position.x, A.s * .14, k); });
      this.legs.forEach(L => { thin(L.th, .07); thin(L.ca, .07); L.kj.scale.lerp(new THREE.Vector3(.075, .075, .075), k); gone(L.quad); gone(L.cb); L.hp.position.x = lerp(L.hp.position.x, L.s * .12, k); L.ft.scale.lerp(new THREE.Vector3(.14, .07, .2), k); gone(L.hl); });
      this.head.scale.lerp(new THREE.Vector3(.5, .5, .5), k);
    }
    // 手上拿的東西保持直立
    { const G = this.gear, pg = this.eq && G && G.pals && G.pals[this.eq.pal];
      if (pg && pg.visible) {
        const ud = pg.userData, near = ud.near, nel = near.userData.el, A1 = 1.55, A2 = 1.5, sway = Math.sin(t * 1.6) * .04;
        ud.body.rotation.z = sway * .5; ud.far.rotation.z = -.12 + Math.sin(t * 1.6) * .05; ud.far.userData.el.rotation.z = -.12; ud.head.rotation.z = Math.sin(t * 1.3) * .06 + .08;
        this.root.updateMatrixWorld(true);
        const hand = this.arms[0].ha.getWorldPosition(new THREE.Vector3()), loc = ud.body.worldToLocal(hand.clone()), d = loc.clone().sub(near.position), L = d.length();
        const shw = this.arms[0].sh.getWorldPosition(new THREE.Vector3()), hang = hand.clone().sub(shw).normalize().y < -.82;
        const hold = hang && L < (A1 + A2) * 1.12 && d.y < -.6 && !(this.stick > .5) && !(this.eq && this.eq.hold);
        near.scale.set(1, 1, 1);
        if (hold) {
          // 兩節手臂：手肘自然往後下方彎，手剛好碰到肌肉人的手
          const D = Math.max(.4, Math.min(L, A1 + A2 - .02)), u = d.clone().normalize();
          const al = Math.acos(Math.max(-1, Math.min(1, (A1 * A1 + D * D - A2 * A2) / (2 * A1 * D))));
          const pole = new THREE.Vector3(.2, -.4, -1), v = pole.sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
          const E = u.clone().multiplyScalar(A1 * Math.cos(al)).add(v.multiplyScalar(A1 * Math.sin(al)));
          const DN = new THREE.Vector3(0, -1, 0);
          near.quaternion.setFromUnitVectors(DN, E.clone().normalize());
          const f = u.clone().multiplyScalar(D).sub(E).normalize().applyQuaternion(near.quaternion.clone().invert());
          nel.quaternion.setFromUnitVectors(DN, f);
        } else {
          // 沒牽手：自然垂下；肌肉人擺姿勢時舉手揮一揮
          const wv = Math.min(1, pose * 3);
          near.quaternion.setFromEuler(new THREE.Euler(0, 0, .12 + wv * 2.25));
          nel.quaternion.setFromEuler(new THREE.Euler(0, 0, -.12 + wv * (.55 + Math.sin(t * 8) * .45)));
        }
        const ht = ud.heart; ht.visible = hold && !this.snap;
        if (ht.visible) { const mid = this.root.worldToLocal(hand.clone()); ht.position.set(mid.x - .1, mid.y + 1.1 + Math.sin(t * 2.5) * .12, mid.z + .3); ht.rotation.y = -this.root.rotation.y; const k = 1.1 + Math.sin(t * 5) * .12; ht.scale.setScalar(k); }
      } }
    if (this.held) { this.root.updateMatrixWorld(true); const rq = new THREE.Quaternion(), pq = new THREE.Quaternion();
      this.root.getWorldQuaternion(rq);
      const rqi = rq.clone().invert(), a = new THREE.Vector3(), b = new THREE.Vector3(), Rx = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
      // 手臂往下垂時（手肘在手上方），東西往前傾，才不會插進前臂或屁股
      this.held.forEach(h => { if (!h.visible) return; h.getWorldPosition(a); h.parent.getWorldPosition(b); b.sub(a).applyQuaternion(rqi).normalize();
        const k = Math.max(0, Math.min(1, b.y * 1.25)), hp = this.root.worldToLocal(a.clone());
        // 手貼在身上（叉腰、抱胸）時也往前傾，離開身體
        const c = (hp.y > 3.2 && hp.y < 6.8 && hp.z < 1.2) ? Math.max(0, Math.min(1, (1.5 - Math.abs(hp.x)) / .45)) : 0;
        Rx.setFromAxisAngle(X, Math.max(k * 1.1, c * 1.35) * (h.userData.tilt ?? 1));
        h.parent.getWorldQuaternion(pq); h.quaternion.copy(pq.invert().multiply(rq).multiply(Rx)); }); }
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
  const draw = (sc, cam) => renderer.render(sc, cam);
  el.prepend(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(28, 2 / 3, 0.1, 100);
  camera.position.set(0, 4.1, 19.5); camera.lookAt(0, 3.75, 0);
  let scene, body, style, weak = false, mood = 'normal', eq = {}, flash = null, flashT = -1, stick = 0;
  const build = () => {
    style = curStyle(); scene = new THREE.Scene(); lights(scene, style); ground(scene, style);
    const old = body; body = new Body(style); body.stick = stick; body.setStyle(style, weak); body.setGear(eq, mood); scene.add(body.root);
    flash = new THREE.SpotLight(0xfff2cc, 0, 40, .5, .5); flash.position.set(0, 14, 9); flash.target.position.set(0, 4, 0); scene.add(flash, flash.target);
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
    const base = mood === 'lazy' ? SIT : REST;
    pz = target ? mix(base, target, k) : mix(base, base, 0);
    body.bodyG.position.y = mood === 'lazy' ? -2.15 * (1 - k) : 0; body.bodyG.position.z = mood === 'lazy' ? lerp(-.15, 1.35, Math.min(1, k * 1.6)) : 0;
    if (flash) flash.intensity = flashT >= 0 ? Math.max(0, 900 * (1 - (now - flashT) / 900)) : 0;
    if (flexT >= 0 && !dragging) {
      // 擺姿勢時轉向正面，像在台上對評審
      const r = body.root.rotation.y, T = Math.PI * 2, face = Math.round(r / T) * T + (target && target.ry ? target.ry * .5 : 0);
      body.root.rotation.y = r + (face - r) * 0.14;
    } else if (!dragging && now > idle && !reduce) body.root.rotation.y += 0.006;
    if (to) body.pose(cur(), pz, droop * (1 - k), reduce ? 0 : t);
    draw(scene, camera);
    requestAnimationFrame(frame);
  };
  const loop = () => { const want = visible && !document.hidden && el.offsetParent !== null; if (want && !running) { running = true; requestAnimationFrame(frame); } else if (!want) running = false; };
  new IntersectionObserver(es => { visible = es[0].isIntersecting; loop(); }).observe(el);
  document.addEventListener('visibilitychange', loop);

  el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; moved = 0; el.setPointerCapture && el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; moved += Math.abs(dx); body.root.rotation.y += dx * 0.012; });
  const up = () => { if (!dragging) return; dragging = false; idle = performance.now() + 2500; if (moved < 6) {
      const names = Object.keys(POSES).filter(n => n !== lastPose), name = names[Math.floor(Math.random() * names.length)];
      lastPose = name; target = POSES[name]; flexT = flashT = performance.now();
      if (reduce) { body.pose(cur(), mix(REST, target, 1), 0, 0); draw(scene, camera); }
      onTap && onTap(name);
    } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { dragging = false; });
  el.style.touchAction = 'pan-y';

  return {
    show(fromV, toV, droopV, weakV, moodV = 'normal', eqV = eq, stickV = 0) {
      from = fromV; to = toV; t0 = performance.now(); droop = moodV === 'lazy' ? 0 : droopV; mood = moodV; eq = eqV || {}; stick = stickV;
      body.setStick(stick, style, weak);
      body.setGear(eq, mood);
      if (weakV !== weak) { weak = weakV; body.setStyle(style, weak); }
      if (curStyle() !== style) build();
      body.pose(fromV || toV, 0, droop, 0); loop();
    },
    setGear(e) { eq = e || {}; body.setGear(eq, mood); },
    restyle() { build(); if (to) body.pose(to, 0, droop, 0); draw(scene, camera); },
    wake: loop
  };
}

let snapR = null;
// 產生一張靜態圖（月報、IG 限動圖用）
export function snapshot(v, { pose = 0, droop = 0, weak = false, style = curStyle(), w = 400, h = 600, angle = -0.45, gear = {}, stick = 0 } = {}) {
  if (!snapR) { snapR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); snapR.outputColorSpace = THREE.SRGBColorSpace; }
  snapR.setPixelRatio(1); snapR.setSize(w, h, false);
  const scene = new THREE.Scene(); lights(scene, style); ground(scene, style);
  const body = new Body(style); body.stick = stick; body.setStyle(style, weak); body.setGear(gear, 'normal'); body.pose(v, pose, droop * (1 - (typeof pose === 'number' ? pose : 1)), 0); body.root.rotation.y = angle; scene.add(body.root);
  const cam = new THREE.PerspectiveCamera(28, w / h, 0.1, 100); cam.position.set(0, 4.1, 19.5); cam.lookAt(0, 3.75, 0);
  snapR.render(scene, cam);
  return snapR.domElement.toDataURL('image/png');
}
