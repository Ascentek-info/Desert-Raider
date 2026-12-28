// 沙蟲：身體沿脊線彎曲，頭是三瓣可張合的顎（顎間有肉膜相連，不會露出空洞）
(function () {
  'use strict';
  const T = THREE, { V, clamp, mix, smooth, spring, n3 } = DR, TAU = Math.PI * 2;
  const NODES = 150, SP = 1.2, RB = 5.8, RN = 5.45, ROWS = 8;
  DR.WORM = { NODES, SP, RB };
  const low = DR.low, cut = (n, k, m) => low ? Math.max(m, Math.round(n * k)) : n; // 手機用的減面
  const data = new Float32Array(NODES * ROWS * 4), spineTex = new T.DataTexture(data, NODES, ROWS, T.RGBAFormat, T.FloatType);
  spineTex.magFilter = spineTex.minFilter = T.NearestFilter;

  // ── 四款外觀 ──
  // jaw 顎長倍率；horns：[角度, 前後, 外翻, 前(+)後(-), 長, 粗, 彎, 牙?]
  const pair = (a, ...r) => [[a, ...r], [-a, ...r]];
  const LOOKS = window.LOOKS = [
    { name: '赤岩', note: '三瓣厚顎，身上像燒過的岩層', tint: 0x86603f, cape: 0xd09a18, ui: '#f0c23a', jaw: 1, horns: [] },
    { name: '藍角', note: '長顎，頭頂一對向後彎的巨角', tint: 0x66727f, cape: 0x1c62c8, ui: '#58a8ff', jaw: 1.32, horns: [...pair(0.46, -0.2, 0.95, -0.55, 8.6, 1.25, -5.2)] },
    { name: '象牙', note: '短顎，兩根往前挑的長牙', tint: 0x6e6c4a, cape: 0x23883c, ui: '#64d878', jaw: 0.8, horns: [...pair(1.75, 0.2, 0.8, 0.45, 5.4, 1.05, 6.4, 1), ...pair(0.34, -0.8, 1, -0.5, 2.4, 0.9, -0.6), ...pair(0.75, -0.8, 1, -0.5, 1.9, 0.8, -0.5)] },
    { name: '棘王', note: '一圈細長的棘，像豎起的鬃', tint: 0x69505f, cape: 0x7d38bc, ui: '#c690ff', jaw: 1.02, horns: [0, 0.3, 0.6, 0.92, 1.26, 1.62, 2.0].flatMap((a, i) => (a ? pair : (x, ...r) => [[x, ...r]])(a, -0.7 - (i % 2) * 0.9, 1, -0.45 - (i % 2) * 0.3, 6.6 - i * 0.5 - (i % 2) * 1.4, 0.34, -1.9)) },
  ];

  // ── 幾何拼裝 ──
  class Builder {
    constructor() { this.p = []; this.n = []; this.j = []; this.s = []; this.i = []; }
    grid(nu, nv, f, flip, fixedN) { // f(i,j) → [位置, uvx, uvy, 種類, 明暗, 顎資料]
      const base = this.p.length / 3, P = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const r = f(i / nu, j / nv); P.push(r[0]); this.p.push(r[0].x, r[0].y, r[0].z); this.s.push(r[1], r[2], r[3], r[4]); this.j.push(...(r[5] || [0, 0, 0, 0])); }
      const N = P.map(() => V()), w = nv + 1, tri = [];
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j, b = a + w, c = a + 1, d = b + 1; flip ? tri.push(a, c, b, c, d, b) : tri.push(a, b, c, c, b, d); }
      const e1 = V(), e2 = V();
      for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [P[tri[t]], P[tri[t + 1]], P[tri[t + 2]]]; e1.subVectors(b, a).cross(e2.subVectors(c, a)); for (let k = 0; k < 3; k++) N[tri[t + k]].add(e1); this.i.push(base + tri[t], base + tri[t + 1], base + tri[t + 2]); }
      for (let i = 0; i <= nu; i++) if (P[i * w].distanceToSquared(P[i * w + nv]) < 1e-6) { const m = N[i * w].add(N[i * w + nv]); N[i * w + nv].copy(m); } // 接縫法線合併
      P.forEach((p, k) => { const n = fixedN ? fixedN(p) : N[k].normalize(); this.n.push(n.x, n.y, n.z); });
    }
    // 彎曲的錐體：牙、角、棘
    spike(root, dir, bend, len, rad, kind, ao, jaw, o = {}) {
      const sides = cut(o.sides || 7, 0.62, 5), rings = cut(o.rings || 5, 0.55, 3), d = dir.clone().normalize(), u = V().crossVectors(d, Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), v = V().crossVectors(d, u), blunt = o.blunt || 0, seed = o.seed || 0;
      this.grid(rings, sides, (t, a) => {
        const cap = o.snap ? 1 : blunt ? Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.86) / 0.14), 2))) : 1, an = a * TAU;
        let r = rad * mix(1, blunt, Math.pow(t, o.pow || 0.85)) * cap;
        if (t >= 1) r = 0; else if (o.rough) r *= 1 + o.rough * (0.6 * n3(Math.cos(an) * 1.6 + seed, Math.sin(an) * 1.6, t * 7) + 0.5 * Math.pow(Math.abs(Math.sin(t * 19 + seed + 0.6 * Math.sin(an * 2))), 0.6) - 0.3);
        const jag = o.snap && t > 0.8 ? o.snap * (t - 0.8) * 5 * n3(Math.cos(an) * 1.7 + seed, Math.sin(an) * 1.7, seed) : 0;
        return [root.clone().addScaledVector(d, len * (t + jag)).addScaledVector(bend, t * t).addScaledVector(u, Math.cos(an) * r * (o.flat || 1)).addScaledVector(v, Math.sin(an) * r), a, t, kind, ao, jaw];
      }, true);
    }
    done() {
      const g = new T.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n));
      A('position', this.p, 3); A('normal', this.n, 3); A('aJaw', this.j, 4); A('aSurf', this.s, 4); g.setIndex(this.i); return g;
    }
  }

  const radial = (a, r = 1, x = 0) => V(x, Math.cos(a) * r, Math.sin(a) * r);
  function headGeometry(look) {
    const b = new Builder(), L = 9.4 * look.jaw, JAWS = [0, TAU / 3, -TAU / 3], rnd = DR.seeded(5);
    const X = u => -1.6 + (L + 1.6) * u, bend = u => smooth(-0.02, 0.5, X(u) / L) * 0.9 + 0.1 * smooth(0, 0.1, X(u) / L);
    const Ro = u => Math.max(0.3, RN * Math.pow(1 - Math.pow(u, 2.1), 0.7)) + 0.35 * smooth(0.14, 0, u);
    const thick = (u, v) => mix(1.35, 0.4, u) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v), 7)), 0.5);
    const spread = u => (TAU / 6) * (1 - 0.1 * u);
    for (const phi of JAWS) {
      const jaw = u => [phi, phi, 0, bend(u)];
      b.grid(cut(46, 0.6, 1), cut(84, 0.62, 1) & ~3, (u, c) => {
        const outer = c < 0.5, v = outer ? c * 4 - 1 : 3 - c * 4, a = phi + v * spread(u), th = thick(u, v);
        let r = Ro(u) - th * 0.5 + (outer ? 0.5 : -0.5) * th;
        const q = n3(u * 9 + phi, v * 5, 3);
        if (outer) { const f = u * 5.2 + 0.25 * v * v + 0.2 * q; r += smooth(0, 0.12, 1 - Math.abs(v)) * (0.5 * (1 - (f - Math.floor(f))) * (1 - 0.5 * u) + 0.75 * Math.exp(-Math.pow(v / 0.17, 2)) * Math.sin(Math.PI * clamp(u, 0, 1)) + 0.22 * q); }
        else r += smooth(0, 0.2, 1 - Math.abs(v)) * (0.42 * Math.pow(Math.abs(Math.sin(u * 17 + 0.9 * v * v)), 1.6) * (1 - u * 0.5) - 0.55 * Math.exp(-v * v / 0.05) * Math.sin(Math.PI * u) + 0.12 * q);
        const lip = outer ? smooth(0.9, 1, Math.abs(v)) * 0.6 : smooth(0.6, 0.94, 1 - Math.abs(v)) * 0 + mix(1, 0.6, smooth(0.93, 1, Math.abs(v)));
        return [radial(a, Math.max(0.05, r), X(u)), outer ? (a / TAU) * 3 : a * 0.8, outer ? -X(u) / 12 : -X(u) / 5, lip, outer ? 1 : mix(0.5, 1, smooth(0, 0.5, u)), jaw(u)];
      }, true);
      // 牙：顎緣一排大牙，往內兩排漸小、都向喉嚨倒鉤
      for (const side of [-1, 1]) for (const [vv, n, size, lean] of [[0.95, 12, 1.95, 0.25], [0.74, 11, 1.05, 0.5], [0.5, 9, 0.68, 0.75], [0.25, 7, 0.5, 0.9]]) for (let i = 0; i < n; i++) {
        const u = mix(0.2, 0.95, (i + 0.5 * (vv < 0.9) + rnd() * 0.35) / n), v = side * (vv + (rnd() - 0.5) * 0.05), a = phi + v * spread(u), s = size * (0.72 + 0.5 * Math.sin(Math.PI * clamp(u * 1.05, 0, 1)) + rnd() * 0.3) * (0.85 + 0.15 * look.jaw);
        const root = radial(a, Ro(u) - thick(u, v) * (vv > 0.9 ? 0.55 : 0.95), X(u));
        const dir = radial(a, -1, -lean).add(V(0, -Math.sin(a), Math.cos(a)).multiplyScalar(-side * 0.28));
        const stub = rnd() < 0.16, ss = s * (stub ? 0.55 : 0.8 + rnd() * 0.5); b.spike(root, dir, V(-0.35 * ss, 0, (rnd() - 0.5) * 0.3 * ss), ss, 0.19 * s + 0.08, 2, 0.95, jaw(u), stub ? { sides: 8, rings: 6, blunt: 0.6, snap: 0.3, seed: i } : { sides: 8, rings: 6, rough: 0.1, seed: i });
      }
      b.spike(radial(phi, Ro(0.955) - 0.3, X(0.955)), radial(phi, -0.75, 0.75), radial(phi, -0.9, -0.5), 3.0, 0.5, 2, 1, jaw(0.955), { sides: 9, rings: 8 });
      for (const a of [-0.3, 0.3]) b.spike(radial(phi + a, Ro(0.86) - 0.3, X(0.86)), radial(phi + a, -0.8, 0.5), radial(phi, -0.5, -0.5), 2.3, 0.36, 2, 1, jaw(0.86), { sides: 8, rings: 6 });
      for (let i = 0; i < 4; i++) { const u = 0.2 + i * 0.17; b.spike(radial(phi, Ro(u) + 0.3, X(u)), radial(phi, 0.8, -0.75), V(-0.7, 0, 0), (i % 2 ? 2.3 : 3.3) - i * 0.3, 0.95 - i * 0.12, 3, 1, jaw(u), { sides: 10, rings: 8, rough: 0.3, seed: i + phi, blunt: i === 1 ? 0.5 : 0.14, snap: i === 1 ? 0.25 : 0, flat: 0.6 }); }
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) { const u = 0.12 + i * 0.19, a = phi + side * (0.42 + 0.12 * (i % 2)); b.spike(radial(a, Ro(u) - 0.1, X(u)), radial(a, 0.7, -0.8), V(-0.5, 0, 0), 1.3 + rnd() * 1.1, 0.62, 3, 1, jaw(u), { sides: 8, rings: 6, rough: 0.32, seed: i * 2 + side, blunt: 0.22 }); } // 顎背的脊刺
      // 顎與顎之間的肉膜：張嘴時被拉開，嘴角永遠是封住的
      const seam = phi + TAU / 6, next = phi + TAU / 3;
      for (const inner of [0, 1]) b.grid(14, 16, (u, w) => { const k = u * (0.66 - 0.26 * Math.sin(Math.PI * w)); return [radial(seam, Ro(k) - 0.55 - inner * 0.16, X(k)), w * 1.4, k * 2.2, 1, mix(0.55, 0.95, u), [phi, next, w, bend(k)]]; }, !inner, () => radial(seam, inner ? -1 : 1));
    }
    // 咽喉：一圈圈收緊的肌肉，越深越暗
    b.grid(cut(40, 0.6, 1), cut(60, 0.5, 1), (u, w) => { const a = w * TAU, x = 0.6 - 14 * u, fold = Math.pow(Math.abs(Math.sin(u * 20 + 0.3 * Math.sin(a * 3))), 1.5); return [radial(a, mix(4.55, 1.0, Math.pow(u, 0.8)) + 0.95 * smooth(0.075, 0, u) - 0.42 * smooth(0, 0.08, u) * fold * (1 - u * 0.4) + 0.1 * n3(Math.cos(a) * 3, Math.sin(a) * 3, u * 12), x), w * 5, u * 4.4, 1, Math.pow(1 - u, 1.7) * 0.8 * (0.55 + 0.45 * fold)]; }, true);
    for (let k = 0; k < 7; k++) { const n = 20 - k, u = 0.05 + k * 0.085; for (let i = 0; i < n; i++) { const a = (i + 0.5 * (k % 2) + rnd() * 0.3) / n * TAU, s = (1.25 - k * 0.1) * (0.8 + rnd() * 0.4); b.spike(radial(a, mix(4.55, 1.0, Math.pow(u, 0.8)) - 0.25, 0.6 - 14 * u), radial(a, -1, -0.7), V(-0.5 * s, 0, 0), s, 0.15 * s + 0.04, 2, Math.pow(1 - u, 1.7) * 0.9, null, { sides: 6, rings: 4 }); } }
    // 頸甲：一圈往後張開的硬甲，蓋住頭與身體的接合處
    for (let row = 0; row < 2; row++) for (let i = 0; i < 26; i++) { const a = (i + row * 0.5 + (rnd() - 0.5) * 0.4) / 26 * TAU, s = (row ? 3.4 : 2.3) * (0.55 + rnd() * 0.85); b.spike(radial(a, RN - 0.25 + row * 0.2, 0.7 - row * 1.5), radial(a, 0.42 + rnd() * 0.25, -1), radial(a, 0.35, -0.2), s, 0.62 + rnd() * 0.3, 2.62, 0.9, null, { sides: 10, rings: 9, blunt: rnd() < 0.12 ? 0.4 : 0.05, rough: 0.26, seed: i, pow: 0.8 }); }
    look.horns.forEach(([a, x, out, fwd, len, rad, curve, tusk], i) => b.spike(radial(a, RN - 0.6, x), radial(a, out, fwd), V(curve, tusk ? 1.6 : 0.4, 0), len, rad, tusk ? 2.35 : 3, 1, null, { sides: 14, rings: 22, blunt: tusk ? 0.05 : 0.12, rough: tusk ? 0.05 : 0.17, seed: i * 3, pow: 1.15 }));
    return b.done();
  }

  // 身體：aJaw = (s 或 長度比例, 角度, 0 管身 / 1 附著物, 0)；附著物的 position 是 (前, 外, 側) 的局部座標
  const HORN = DR.HORN = { s: 5.2, a: 0.98, grip: V(-1.1, 3.0, 0) };
  function bodyGeometry() {
    const b = new Builder(), RINGS = cut(640, 0.5, 1), SIDES = cut(108, 0.5, 1);
    b.grid(RINGS, SIDES, (u, w) => [V(u, w, 0), w * 3, 0, 0, 1, [u, (w - 0.5) * TAU, 0, 0]], false, () => V(0, 1, 0));
    const rnd = DR.seeded(21);
    for (let i = 0; i < 52; i++) { // 背脊：一片片缺角的骨刃，大小參差，有幾片斷了
      const s = 22 + i * 2.9 + rnd() * 1.1, big = i % 3 === 0, h = (big ? 4.4 : 2.5) * (0.7 + rnd() * 0.6) * smooth(14, 40, s), snap = rnd() < 0.22;
      b.spike(V(0, -0.9, 0), V(-0.62, 1, (rnd() - 0.5) * 0.35), V(-0.55 * h, 0, 0), (h + 0.9) * (snap ? 0.6 : 1), h * 0.40 + 0.25, 3, 1, [s, (rnd() - 0.5) * 0.16, 1, 0], { sides: 12, rings: 11, rough: 0.3, seed: i, flat: 0.42, pow: 1.25, blunt: snap ? 0.55 : 0.06, snap: snap ? 0.3 : 0 });
    }
    for (let i = 0; i < 96; i++) { // 兩側：粗短的岩刺
      const side = i % 2 ? 1 : -1, s = 14 + i * 1.62 + rnd() * 1.4, a = side * (0.5 + rnd() * 1.15), h = 1.1 + rnd() * rnd() * 2.6;
      b.spike(V(0, -0.8, 0), V(-0.8, 1, (rnd() - 0.5) * 0.5), V(-0.35 * h, 0, 0), h + 0.8, 0.45 + h * 0.22, 3, 1, [s, a, 1, 0], { sides: 9, rings: 7, rough: 0.36, seed: i * 1.7, blunt: rnd() < 0.3 ? 0.5 : 0.14 });
    }
    for (const side of [-1, 1]) { // 綁韁繩的角：粗、鈍、風化崩裂
      b.spike(V(0, -0.9, 0), V(-0.3, 1, side * 0.1), V(-1.0, 0, 0), 5.0, 1.12, 3, 1, [HORN.s, side * HORN.a, 1, 0], { sides: 22, rings: 30, rough: 0.3, seed: 40 + side, blunt: 0.5, pow: 1.3 });
      for (let k = 0; k < 4; k++) b.grid(6, 20, (t, w) => { const a = w * TAU, c = t * TAU, r = 0.88 - k * 0.02 + 0.13 * Math.cos(c); const y = 2.55 + k * 0.24 + 0.13 * Math.sin(c) + 0.05 * Math.sin(a * 2 + k); return [V(-0.3 * (y + 0.9) - 0.4 * Math.pow((y + 0.9) / 5, 2) * 2 + Math.cos(a) * r, y, side * 0.1 * (y + 0.9) + Math.sin(a) * r), w * 14, t, 4, 0.9, [HORN.s, side * HORN.a, 1, 0]]; }, false);
    }
    return b.done();
  }

  // ── 著色 ──
  const SPINE = `uniform sampler2D tSpine,tRock,tNoise; uniform float uRow,uLen,uSeed;
    float relief(float s,float th){ float x=s+.9*sin(th*2.+uSeed*20.)+.5*sin(th*5.+s*.2),f=fract(x/6.); // 每 6 公尺一圈往後翹的甲緣，加上不規則的隆起
      float lump=textureLod(tNoise,vec2(th*.3183+uSeed,s*.028),3.).r-.5; return (.72*f*smoothstep(1.,.90,f)-.26)+1.2*lump; }
    float calm(float s,float th){ return mix(.35,1.,smoothstep(1.,7.,s))*mix(1.,.30,smoothstep(1.1,.6,abs(th))*smoothstep(5.,2.5,abs(s-13.))); }
    void spine(float s,out vec3 P,out vec3 F,out vec3 U){ float x=clamp(s,0.,min(uLen,${((NODES - 2) * SP).toFixed(1)}))/${SP.toFixed(1)}; int i=int(x); float f=x-float(i); int r=int(uRow);
      vec4 a=texelFetch(tSpine,ivec2(i,r),0),b=texelFetch(tSpine,ivec2(i+1,r),0),c=texelFetch(tSpine,ivec2(i,r+1),0),d=texelFetch(tSpine,ivec2(i+1,r+1),0);
      P=mix(a.xyz,b.xyz,f); U=normalize(mix(c.xyz,d.xyz,f)); vec3 e=texelFetch(tSpine,ivec2(max(i-1,0),r),0).xyz,g=texelFetch(tSpine,ivec2(i+2>${NODES - 1}?${NODES - 1}:i+2,r),0).xyz; F=normalize(mix(e-b.xyz,a.xyz-g,f)); U=normalize(U-F*dot(U,F)); P-=F*min(0.,s); }
    float bodyR(float s){ float k=clamp((uLen-s)/(uLen*.5),0.,1.); return ${RB.toFixed(1)}*mix(.10,1.,pow(k,.6))*mix(.93,1.,smoothstep(0.,7.,s)); }`;
  const VERT = {
    body: SPINE + `void wv(out vec3 P,out vec3 N){ vec3 F,U,C; float th=aJaw.y; vec3 rd,sd; 
      if(aJaw.z<.5){ float s=mix(-.9,uLen,aJaw.x); vS=vec4(aJaw.y/6.2831853*3.,s/12.,0.,1.); spine(s,C,F,U); vec3 R=cross(F,U); rd=U*cos(th)+R*sin(th); float r=bodyR(s),tp=r/${RB.toFixed(1)};
        float cm=calm(s,th)*tp,h=(textureLod(tRock,vS.xy,${low ? 3.9 : 4.4}).b*1.05-.55+relief(s,th))*cm; P=C+rd*(r+h); float dr=(bodyR(s+.6)-bodyR(s-.6))/1.2+(relief(s+.25,th)-relief(s-.25,th))*2.*cm,dt=(relief(s,th+.05)-relief(s,th-.05))*10.*cm/r; sd=R*cos(th)-U*sin(th); N=normalize(rd+F*dr-sd*dt); vT=th; vSs=s; }
      else { float s=aJaw.x; spine(s,C,F,U); vec3 R=cross(F,U); rd=U*cos(th)+R*sin(th); sd=R*cos(th)-U*sin(th); float k=smoothstep(uLen,uLen-16.,s)*(s<10.?1.:.85+.5*uRage); float r=bodyR(s);
        P=C+rd*(r+position.y*k)+F*position.x*k+sd*position.z*k; N=normalize(F*normal.x+rd*normal.y+sd*normal.z); vS=aSurf; vT=th; vSs=s; } }`,
    head: `uniform float uOpen; uniform sampler2D tRock; uniform vec2 uNeck; const float RN=${RN.toFixed(2)};
      vec3 swing(vec3 p,float phi,float a,float r0){ vec3 n=vec3(0.,cos(phi),sin(phi)); float r=dot(p,n)-r0,c=cos(a),s=sin(a); return p-n*(r+r0)-vec3(p.x,0.,0.)+vec3(p.x*c-r*s,0.,0.)+n*(p.x*s+r*c+r0); }
      void wv(out vec3 P,out vec3 N){ float a=uOpen*aJaw.w; vec3 pp=position+normal*(textureLod(tRock,aSurf.xy,${low ? 3.7 : 4.2}).b*1.0-.45)*(1.-smoothstep(.0,.3,aSurf.z)); P=swing(pp,aJaw.x,a,RN); N=swing(normal,aJaw.x,a,0.);
        if(aJaw.z>0.||aJaw.x!=aJaw.y){ P=mix(P,swing(position,aJaw.y,a,RN),aJaw.z); N=normalize(mix(N,swing(normal,aJaw.y,a,0.),aJaw.z)); P*=vec3(1.,1.-.10*sin(3.1416*aJaw.z)*uOpen*vec2(1.)); }
        float nk=min(0.,position.x); P.yz+=uNeck*nk*nk*(1.-smoothstep(0.,.05,aJaw.w)); vS=aSurf; vT=atan(position.z,position.y); vSs=-position.x; }`,
  };
  const HEADER = 'attribute vec4 aJaw,aSurf; varying vec4 vS; varying float vT,vSs; varying vec3 vWP; uniform float uRage;\n';
  const FRAG = `varying vec4 vS; varying float vT,vSs; varying vec3 vWP; uniform vec3 uTint; uniform float uRage,uSeed,uHit,uOpenF; uniform sampler2D tHide,tFlesh,tNoise,tRock; vec3 gN,gFx; float gR; ${DR.BUMP}
    void wormSkin(inout vec3 col,vec3 n,vec3 vp){ gFx=vec3(0.); float k=vS.z,ao=vS.w; vec2 uv=vS.xy; vec3 sand=vec3(.70,.47,.27); float up=(vec4(n,0.)*viewMatrix).y;
      vec4 q=texture2D(tNoise,vec2(vT*.16+uSeed,vSs*.021)),q2=texture2D(tNoise,vec2(vT*.7+uSeed,vSs*.11));
      if(k<1.5){ vec4 h=texture2D(tHide,uv*2.),f=texture2D(tFlesh,uv),rk=texture2D(tRock,uv); float m=smoothstep(.25,.75,k);
        float ht=clamp(rk.b*1.05+(h.b-.45)*.35,0.,1.),cv=h.a*mix(.10,1.,rk.a); vec3 deep=mix(uTint,vec3(.085,.038,.02),uRage*.80);
        vec3 s=deep*(.40+.95*ht)*(.80+.45*q.r); s=mix(s,deep*vec3(1.25,1.0,.80)+.03,smoothstep(.62,.95,ht)*.55); s*=mix(vec3(.13,.10,.09),vec3(1.12),cv);
        float belly=smoothstep(1.5,2.6,abs(vT)); s=mix(s,s*1.25+vec3(.05,.035,.02),belly*.5);
        float dust=clamp(smoothstep(.1,.95,up)*(.25+.55*smoothstep(.42,.62,q2.r))+(1.-cv)*.34*smoothstep(-.4,.4,up),0.,1.)*(1.-.55*uRage); s=mix(s,sand*(.55+.5*cv),dust*.62);
        // 長大之後的磨損：成組的深溝傷口與血漬
        vec2 g=vec2(vT*3.4+uSeed*9.,vSs/6.5+vT*.35); vec2 c=floor(g),z=fract(g)-.5; vec4 r=texture2D(tNoise,(c+.5)/64.+uSeed); float has=step(1.-uRage*.62,fract(r.a*7.3+r.b*3.1)); float warp=(q2.g-.5)*.35;
        float cut=0.; for(int i=-1;i<=1;i++){ float w=z.x+z.y*(r.r-.5)*1.4+warp-float(i)*.17; cut=max(cut,smoothstep(.045,.012,abs(w))*smoothstep(.42,.30,abs(z.y+float(i)*.06))); } cut*=has;
        float blood=smoothstep(.60-.03*uRage,.67-.03*uRage,q2.r*.6+q.g*.4)*smoothstep(.08,.5,uRage); s=mix(s,vec3(.062,.010,.007)*(.5+.9*ht),blood*.78); s=mix(s,vec3(.20,.022,.014),cut); 
        vec3 fl=mix(vec3(.17,.035,.026),vec3(.50,.20,.145),f.b*f.b); fl=mix(fl,vec3(.11,.014,.028),f.a*.7); fl*=.62+.55*texture2D(tNoise,uv*1.7).r; fl*=ao*ao*1.05+.02;
        col=mix(s*mix(.55,1.,ao),fl,m); vec2 nr=(rk.xy*2.-1.)*1.0+(h.xy*2.-1.)*.45; nr/=max(1.,length(nr)/.95); vec2 nn=mix(nr,f.xy*2.-1.,m); nn.y+=cut*.3; gN=bumpN(vp,n,uv,nn*mix(.97,.95,m));
        float wet=smoothstep(.50,.78,texture2D(tNoise,uv*2.3+.2).g+f.b*.25); gR=mix(mix(1.,.90,ht)-.35*blood*uRage,mix(.62,.24,wet),m);
        // 肉會透一點光
        gFx=fl*m*ao*vec3(.55,.20,.13)*.35*(1.-.5*f.a); }
      else if(k<2.5){ float t=uv.y; float st=texture2D(tNoise,vec2(uv.x*.5+uSeed,t*.22+vSs*.1)).g; col=mix(vec3(.30,.17,.085),vec3(.64,.55,.40),smoothstep(-.05,.55,t+(st-.5)*.5)); col=mix(col,vec3(.24,.02,.012),smoothstep(.55,.2,t+st*.4)*(.25+.6*uRage)); col*=ao*(.75+.4*st); gN=n; gR=.34+.25*st; }
      else if(k<3.5){ float t=uv.y; vec4 a=texture2D(tNoise,vec2(uv.x*1.0,t*.18+uSeed+vSs*.013)),b=texture2D(tNoise,vec2(uv.x*2.,t*1.3+vSs*.07)); vec3 base=mix(uTint*.55+vec3(.035,.025,.018),vec3(.055,.03,.02),uRage*.6);
        col=mix(base*.55,vec3(.42,.32,.215),smoothstep(.15,1.,t)*.75+.25*(a.r-.4)); col*=.55+.9*b.r; col=mix(col,sand*.8,smoothstep(.35,1.,up)*.34*(1.-t)); col*=ao; gN=bumpN(vp,n,vec2(uv.x*4.,t*4.),(vec2(a.a,b.r)-.5)*1.5); { vec4 rk=texture2D(tRock,vec2(uv.x*.34,t*.42+vSs*.03)); col*=mix(.30,1.08,rk.a); gN=bumpN(vp,gN,vec2(uv.x,t),(rk.xy*2.-1.)*.8); } gR=.88; }
      else { col=vec3(.25,.155,.085)*(.55+.6*abs(sin(uv.x*3.1416+uv.y*6.283))); gN=n; gR=.95; }
      col=mix(col,vec3(.75,.12,.06),uHit*.25*step(k,1.5)); }`;
  const shared = { tSpine: { value: spineTex }, tHide: { value: DR.tex.hide }, tFlesh: { value: DR.tex.flesh }, tRock: { value: DR.tex.rock }, tNoise: { value: DR.tex.noise } };
  function material(kind, own) {
    const hook = depth => s => {
      Object.assign(s.uniforms, shared, own);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEADER + VERT[kind]);
      if (depth) { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed,gNn; wv(transformed,gNn);'); return; }
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 gP,objectNormal; wv(gP,objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed=gP; vWP=gP;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
        .replace('#include <color_fragment>', 'vec3 gn0=normalize(vNormal); wormSkin(diffuseColor.rgb,gn0,-vViewPosition);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <normal_fragment_maps>', 'normal=gN;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gFx;')
        .replace('#include <aomap_fragment>', 'if(vS.z>.5&&vS.z<2.5){ reflectedLight.directDiffuse*=mix(.25,1.,vS.w); reflectedLight.directSpecular*=vS.w*vS.w; reflectedLight.indirectDiffuse*=vS.w; reflectedLight.indirectSpecular*=vS.w; }');
    };
    const m = new T.MeshStandardMaterial({ roughness: 0.9 }); m.onBeforeCompile = hook(false); m.customProgramCacheKey = () => 'worm-' + kind;
    const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); d.onBeforeCompile = hook(true); d.customProgramCacheKey = () => 'wormd-' + kind;
    return [m, d];
  }

  const bodyGeo = bodyGeometry(), headGeos = {};
  const TOP = DR.WORM.TOP = 3.5; // 蟲心離沙面多高：下半身埋在沙裡

  DR.WormView = class {
    constructor(scene, slot) {
      this.slot = slot; this.p = Array.from({ length: NODES }, () => V()); this.u = Array.from({ length: NODES }, () => V(0, 1, 0)); this.q = Array.from({ length: NODES }, () => V());
      this.own = { uRow: { value: slot * 2 }, uLen: { value: 91 }, uTint: { value: new T.Color() }, uRage: { value: 0 }, uSeed: { value: slot * 0.37 }, uOpen: { value: 0.4 }, uNeck: { value: new T.Vector2() }, uHit: { value: 0 } };
      const [bm, bd] = material('body', this.own), [hm, hd] = material('head', this.own);
      this.body = new T.Mesh(bodyGeo, bm); this.body.customDepthMaterial = bd; this.head = new T.Mesh(new T.BufferGeometry(), hm); this.head.customDepthMaterial = hd;
      this.group = new T.Group(); this.group.add(this.body, this.head); scene.add(this.group);
      for (const m of [this.body, this.head]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = true; }
      this.head.matrixAutoUpdate = false; this.reset();
    }
    reset() { this.off = TOP; this.off_v = 0; this.open = 0.4; this.open_v = 0; this.rage = 0; this.chomp = 9; this.want = 0; this.hit = null; this.hitGlow = 0; this.gen = -1; this.prevState = 'surface'; this.depth = 0; }
    setLook(i) { this.look = LOOKS[i]; this.lookId = i; this.head.geometry = headGeos[i] = headGeos[i] || headGeometry(this.look); this.own.uTint.value.set(this.look.tint); }
    bitten(along, side) { this.hit = { s: along, side, t: 0 }; this.hitGlow = 1; }
    frame(s, P, F, U) { // JS 端的脊線取樣，與著色器同一套
      const x = clamp(s, 0, (NODES - 2) * SP) / SP, i = Math.floor(x), f = x - i, p = this.p;
      P.lerpVectors(p[i], p[i + 1], f); const a = p[Math.max(i - 1, 0)], b = p[i + 1], c = p[i], d = p[Math.min(i + 2, NODES - 1)];
      F.set(mix(a.x - b.x, c.x - d.x, f), mix(a.y - b.y, c.y - d.y, f), mix(a.z - b.z, c.z - d.z, f)).normalize(); U.lerpVectors(this.u[i], this.u[i + 1], f); U.addScaledVector(F, -U.dot(F)).normalize();
    }
    radiusAt(s) { const k = clamp((this.w.len - s) / (this.w.len * 0.5)); return RB * mix(0.1, 1, Math.pow(k, 0.6)) * mix(0.93, 1, smooth(0, 7, s)); }
    surface(s, a, local, out) { // 蟲皮上某點的世界座標
      this.frame(s, t1, t2, t3); t4.crossVectors(t2, t3); const c = Math.cos(a), n = Math.sin(a), r = this.radiusAt(s) + local.y;
      return out.copy(t1).addScaledVector(t3, c * r - n * local.z).addScaledVector(t4, n * r + c * local.z).addScaledVector(t2, local.x);
    }
    update(w, dt, time, others) {
      this.w = w; const vis = this.group.visible = w.alive || this.depth > -14; if (!vis) return;
      const tr = w.trail, G = DR.height;
      if (this.gen !== w.gen || !this.lp) this.lp = { x: w.x, z: w.z, ox: 0, oz: 0 };
      { // 規則把蟲頭硬推開時，畫面用零點幾秒滑過去，不瞬移
        const l = this.lp, dx = w.x - l.x, dz = w.z - l.z, d = Math.hypot(dx, dz), cap = 26 * dt; if (d > cap && dt > 0) { const k = 1 - cap / d; l.ox -= dx * k; l.oz -= dz * k; }
        const m = Math.hypot(l.ox, l.oz); const e = m > 1e-6 ? Math.min(12, m - Math.min(m * 9, 15) * dt) / m : 0; l.ox *= e; l.oz *= e; l.x = w.x; l.z = w.z; // 補回的速度有上限，被連續推開時也不會瞬移
      }
      const hx = w.x + this.lp.ox, hz = w.z + this.lp.oz;
      if (this.gen !== w.gen) { const g = w.gen; this.reset(); this.gen = g; for (const t of tr) t.vy = undefined; }
      // 頭的高度：跳、潛、浮都經過彈簧，再疊上避開別人身體的高度
      let goal = TOP + 0.55 * Math.sin(time * 1.3 + this.slot * 2), om = 3.4;
      if (!w.alive) goal = -16; else if (w.state === 'jump') { goal = TOP + w.y; om = 9; } else if (w.state === 'dive') goal = -9.5;
      const g0 = G(w.x, w.z);
      if (w.alive) { const ax = hx + Math.cos(w.heading) * 9, az = hz + Math.sin(w.heading) * 9, now = g0 + this.off; // 也看前方 9 公尺，提早拱起或下鑽
        for (const o of others) { if (!o.w || !o.group.visible) continue; const own = o === this; if (own && !this.ready) continue; for (let i = own ? 20 : 0; i < NODES && i * SP < o.w.len; i++) {
          const n = o.p[i]; if (own && Math.abs(n.y - g0 - TOP) > 5) continue; const dh = Math.hypot(n.x - hx, n.z - hz), d = Math.min(dh, Math.hypot(n.x - ax, n.z - az)); if (d > 13) continue; const rel = n.y - now, gap = 13 * Math.sqrt(1 - (d / 13) ** 2); let over = w.state === 'jump';
          if (w.state === 'surface') { if (Math.abs(rel) < 4.5 && dh > 8) continue; over = rel < 4.5; } // 同高度就是撞上，交給規則處理；真的疊進去了就從上面翻過去
          goal = over ? Math.max(goal, n.y - g0 + gap) : Math.min(goal, n.y - g0 - gap); om = Math.max(om, 7); } } }
      goal = clamp(goal, -17, TOP + 26); spring(this, 'off', goal, om, dt); this.depth = this.off;
      const hy = g0 + this.off;
      for (let i = 0; i < tr.length && tr[i].vy === undefined; i++) { const t = tr[i], live = i < 3 && this.ready; t.vy = live ? hy : G(t.x, t.z) + TOP; t.px = live ? hx : t.x; t.pz = live ? hz : t.z; } this.ready = true;
      // 先等距取樣再抹平：節點跟著頭連續滑動，彎折經過時不會一節一節跳
      const p = this.p, q = this.q; p[0].set(hx, hy, hz); let k = 0, ax = hx, ay = hy, az = hz, b = tr[0], seg = Math.hypot(b.px - ax, b.pz - az), gone = 0;
      for (let i = 1; i < NODES; i++) { const s = i * SP; while (gone + seg < s && k < tr.length - 1) { gone += seg; ax = b.px; ay = b.vy; az = b.pz; b = tr[++k]; seg = Math.hypot(b.px - ax, b.pz - az); } const f = seg > 1e-6 ? (s - gone) / seg : 0; p[i].set(ax + (b.px - ax) * f, ay + (b.vy - ay) * Math.min(f, 1), az + (b.pz - az) * f); }
      for (let r = 0; r < 3; r++) { for (let i = 0; i < NODES; i++) { const m = Math.min(i, 4, NODES - 1 - i), o = q[i].set(0, 0, 0); for (let j = -m; j <= m; j++) o.add(p[i + j]); o.multiplyScalar(1 / (2 * m + 1)); } for (let i = 0; i < NODES; i++) p[i].copy(q[i]); }
      if (this.hit) { this.hit.t += dt; if (this.hit.t > 2.4) this.hit = null; }
      this.hitGlow *= Math.exp(-dt * 3);
      const lift = 2.5 * clamp((this.off + 7) / 8);
      for (let i = 0; i < NODES; i++) {
        const s = i * SP; p[i].y += lift * smooth(17, 1, s) + 0.32 * Math.sin(s * 0.16 - time * 1.1) * smooth(6, 20, s);
        const a = p[Math.max(0, i - 1)], c = p[Math.min(NODES - 1, i + 1)]; t2.set(a.x - c.x, 0, a.z - c.z).normalize(); t4.set(-t2.z, 0, t2.x);
        let sway = 0.35 * Math.sin(s * 0.11 - time * 1.7 + this.slot) * smooth(8, 40, s);
        if (this.hit) { const h = this.hit; sway += h.side * 2.6 * Math.exp(-(((s - h.s) / 15) ** 2)) * Math.sin(Math.min(h.t * 4.2, 40)) * Math.exp(-h.t * 1.7) * smooth(0, 0.12, h.t); }
        q[i].copy(t4).multiplyScalar(sway);
      }
      for (let i = 0; i < NODES; i++) p[i].add(q[i]);
      const D = data, r0 = this.slot * 2 * NODES * 4, r1 = r0 + NODES * 4;
      for (let i = 0; i < NODES; i++) {
        const a = p[Math.max(0, i - 1)], c = p[Math.min(NODES - 1, i + 1)], e = p[Math.max(0, i - 6)], f = p[Math.min(NODES - 1, i + 6)]; t2.subVectors(a, c).normalize();
        const turn = (e.x - p[i].x) * (p[i].z - f.z) - (e.z - p[i].z) * (p[i].x - f.x); // 轉彎時身體往內側傾
        const u = this.u[i].set(-t2.z, 0, t2.x).multiplyScalar(clamp(-turn / 52 * 0.42, -0.32, 0.32)); u.y = 1; u.addScaledVector(t2, -u.dot(t2)).normalize();
        const o = i * 4; D[r0 + o] = p[i].x; D[r0 + o + 1] = p[i].y; D[r0 + o + 2] = p[i].z; D[r1 + o] = u.x; D[r1 + o + 1] = u.y; D[r1 + o + 2] = u.z;
      }
      spineTex.needsUpdate = true;
      // 嘴：平常半張喘息，獵物在前張大，咬到就俐落兩口
      this.chomp += dt; const c = this.chomp; let open = 0.42 + 0.07 * Math.sin(time * 1.9 + this.slot), so = 7;
      if (this.want) open = 1; if (w.state === 'dive') open = 0.05;
      if (c < 0.95) { open = c < 0.12 ? 1.1 : c < 0.34 ? 0.02 : c < 0.6 ? 0.85 : 0.02; so = 24; }
      spring(this, 'open', open, so, dt); this.own.uOpen.value = Math.max(0, this.open) * 1.02;
      spring(this, 'rage', clamp((w.segs - 7) / 7), 1.2, dt); this.own.uRage.value = clamp(this.rage); this.own.uLen.value = w.len; this.own.uHit.value = this.hitGlow;
      this.frame(0, t1, t2, t3); t4.crossVectors(t2, t3); this.head.matrix.makeBasis(t2, t3, t4).setPosition(t1); { const a = this.p[9], x = a.x - t1.x, y = a.y - t1.y, z = a.z - t1.z, k = 1 / (10.8 * 10.8); this.own.uNeck.value.set((x * t3.x + y * t3.y + z * t3.z) * k, (x * t4.x + y * t4.y + z * t4.z) * k); } this.head.matrixWorldNeedsUpdate = true; // 咽喉與頸甲跟著脖子彎
    }
    stamp() { // 告訴沙面自己壓在哪裡
      const bow = DR.bows[this.slot]; bow.w = 0; if (!this.group.visible) return; { const p = this.p[2], y = p.y - DR.height(p.x, p.z), h = Math.abs(y) < 6.6 ? 1 : y < 0 ? 0.45 * clamp((14 + y) / 8) : 0; bow.set(p.x, p.z, 5, h); } const n = Math.min(NODES, Math.floor(this.w.len / SP));
      for (let i = 0; i < n; i++) { const p = this.p[i], y = p.y - DR.height(p.x, p.z), r = this.radiusAt(i * SP); if (Math.abs(y) < r) DR.stamp(p.x, p.z, Math.sqrt(r * r - y * y), 1, 0); else if (y < 0 && y > -17) DR.stamp(p.x, p.z, 5, 0.75 * (1 - (-y - r) / (17 - r)), 1); }
    }
  };
  // 蟲身互相推擠：每 2.4 公尺取一點，兩段身體（別人的或自己的）疊到就往兩旁讓開；已經交叉的，上面那段抬高
  const STEP = 2, KNEE = 14;
  DR.squeeze = (views, dt) => {
    const all = [];
    for (const v of views) { const w = v.w; if (!w || !w.alive || !v.group.visible || v.gen !== w.gen) continue; const n = Math.min(w.trail.length, Math.floor(w.len / SP)), a = [];
      for (let i = 0; i < n; i += STEP) { const t = w.trail[i]; if (t.vy === undefined) break; a.push({ t, s: i * SP, r: v.radiusAt(i * SP), m: 0.02 + smooth(3, 14, i * SP), x: 0, y: 0, z: 0 }); } all.push(a); }
    const push = (a, b, need) => {
      const dx = a.t.px - b.t.px, dz = a.t.pz - b.t.pz, dy = a.t.vy - b.t.vy; if (Math.abs(dx) > need || Math.abs(dz) > need || Math.abs(dy) > need) return; const h2 = dx * dx + dz * dz, room = need * need - dy * dy; if (h2 >= room) return;
      const h = Math.sqrt(h2), k = Math.sqrt(room) - h, ka = k * a.m / (a.m + b.m), kb = k - ka; // 蟲頭由規則帶著走，不讓的那份由對方讓
      if (h > need * 0.35) { const x = dx / h, z = dz / h; if (ka > Math.hypot(a.x, a.z)) { a.x = x * ka; a.z = z * ka; } if (kb > Math.hypot(b.x, b.z)) { b.x = -x * kb; b.z = -z * kb; } }
      else { const up = dy >= 0 ? a : b; up.y = Math.max(up.y, Math.sqrt(need * need - h2) - Math.abs(dy)); }
    };
    for (let m = 0; m < all.length; m++) { const A = all[m];
      for (let i = 0; i < A.length; i++) {
        for (let j = i + 5; j < A.length; j++) { const arc = (j - i) * STEP * SP; push(A[i], A[j], Math.min(A[i].r + A[j].r, KNEE * Math.sin(Math.min(arc / KNEE, 1.57)))); }
        for (let o = m + 1; o < all.length; o++) for (const b of all[o]) push(A[i], b, A[i].r + b.r);
      } }
    for (let m = 0; m < all.length; m++) { const A = all[m], g = Math.min(1, dt * 9), cap = 11 * dt;
      for (let i = 0; i < A.length; i++) { // 沿身體抹開，整段一起讓，不會凹一個角
        let x = 0, y = 0, z = 0, sum = 0; for (let j = -4; j <= 4; j++) { const b = A[i + j]; if (!b) continue; const c = 5 - Math.abs(j); x += b.x * c; y += b.y * c; z += b.z * c; sum += c; }
        const k = g * smooth(3, 14, A[i].s) * 1.8 / sum; x *= k; y *= k; z *= k; const l = Math.hypot(x, y, z), e = l > cap ? cap / l : 1; A[i].d = [x * e, y * e, z * e]; } }
    let m = 0; for (const v of views) { const w = v.w; if (!w || !w.alive || !v.group.visible || v.gen !== w.gen) continue; const A = all[m++];
      for (let i = 0; i < A.length * STEP; i++) { const a = A[Math.floor(i / STEP)], b = A[Math.floor(i / STEP) + 1] || a, f = (i % STEP) / STEP, t = w.trail[i]; if (!t || t.vy === undefined) continue; const x = mix(a.d[0], b.d[0], f), y = mix(a.d[1], b.d[1], f), z = mix(a.d[2], b.d[2], f); t.px += x; t.x += x; t.pz += z; t.z += z; const up = t.up || 0, sag = a.y > 0 || b.y > 0 ? 0 : Math.min(up, 6 * dt), h = y - sag; t.up = up + h; t.vy += h; t.y += h; } // 底下的身體走掉後慢慢沉回沙面
       }
  };
  const t1 = V(), t2 = V(), t3 = V(), t4 = V();
})();
