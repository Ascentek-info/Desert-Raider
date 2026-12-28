// 騎士：七頭半身，雙腳踩在蟲皮上、雙手握韁（關節用反向運動學），披風是真的布料模擬
(function () {
  'use strict';
  const T = THREE, { V, clamp, mix, smooth, n3, smin, capsule, ball, lin, lerp3 } = DR;
  const K = 2.6; // 騎士放大倍率（畫面上才看得清楚）
  const box = (x, y, z, c, h, r) => { const a = Math.max(Math.abs(x - c[0]) - h[0] + r, 0), b = Math.max(Math.abs(y - c[1]) - h[1] + r, 0), d = Math.max(Math.abs(z - c[2]) - h[2] + r, 0); return Math.hypot(a, b, d) - r; };
  const C = { coat: lin(0x8f7352), coat2: lin(0x6e5640), dark: lin(0x33261c), leather: lin(0x5b3820), worn: lin(0x9c6d43), metal: lin(0x8a8378), glass: lin(0x1b1410), wrap: lin(0xb19a78), pants: lin(0x5e4c39), glove: lin(0x4a2c18) };
  const cloth = (c, x, y, z) => { const k = 0.86 + 0.2 * n3(x * 14, y * 14, z * 14) + 0.07 * n3(x * 60, y * 60, z * 60); return [c[0] * k, c[1] * k, c[2] * k]; };
  const hide = (c, x, y, z) => lerp3(c, C.worn, clamp(0.28 + 0.75 * n3(x * 22, y * 22, z * 22) + 0.3 * n3(x * 70, y * 70, z * 70)) * 0.6);
  const pick = (list, x, y, z) => { let best = list[0], d = Infinity; for (const l of list) if (l[0] < d) { d = l[0]; best = l; } return (best[2] || cloth)(best[1], x, y, z); };

  // ── 軀幹 ──
  const torsoParts = (x, y, z) => {
    const fold = 0.007 * Math.sin(y * 46 + z * 17 + 3 * n3(x * 6, y * 5, z * 6)) + 0.010 * n3(x * 13, y * 8, z * 13);
    let b = smin(ball(x, y, z, [0, 0.03, 0], [0.128, 0.13, 0.165]), ball(x, y, z, [0.005, 0.2, 0], [0.112, 0.17, 0.142]), 0.08);
    b = smin(b, ball(x, y, z, [0.005, 0.355, 0], [0.132, 0.165, 0.182]), 0.08); b = smin(b, capsule(x, y, z, [-0.01, 0.462, -0.165], [-0.01, 0.462, 0.165], 0.066), 0.06); b = smin(b, capsule(x, y, z, [0, 0.45, 0], [0.012, 0.56, 0], 0.062), 0.05);
    const flare = 0.045 * smooth(0.08, -0.2, y), ell = (Math.hypot(x / (0.135 + flare), z / (0.172 + flare)) - 1) * 0.14, skirt = Math.max(Math.abs(ell) - 0.011 - fold * 0.6, y - 0.09, -0.2 - y + 0.02 * n3(x * 20, 0, z * 20), 0.035 - Math.abs(z) - 0.12 * (x > 0 ? 1 : 0) * 0 - (y > -0.02 ? 1 : 0));
    const coat = Math.min(b + fold, skirt), belt = Math.max(b - 0.016, Math.abs(y - 0.085) - 0.027), buckle = box(x, y, z, [0.143, 0.085, 0], [0.013, 0.03, 0.036], 0.008);
    const s1 = Math.max(b - 0.017, Math.abs((y - 0.28) - z * 0.95) * 0.72 - 0.021), s2 = Math.max(b - 0.013, Math.abs((y - 0.3) + z * 1.05) * 0.69 - 0.016);
    const pouch = Math.min(box(x, y, z, [0.045, 0.05, 0.178], [0.052, 0.05, 0.028], 0.016), box(x, y, z, [0.03, 0.055, -0.178], [0.042, 0.042, 0.026], 0.014), box(x, y, z, [-0.075, 0.05, 0.155], [0.032, 0.046, 0.03], 0.014));
    const pack = box(x, y, z, [-0.172, 0.31, 0], [0.058, 0.125, 0.112], 0.032) + 0.006 * n3(x * 18, y * 18, z * 18), roll = capsule(x, y, z, [-0.17, 0.468, -0.145], [-0.17, 0.468, 0.145], 0.052) + 0.005 * Math.sin(z * 80);
    let pad = 9; for (let i = 0; i < 3; i++) pad = Math.min(pad, Math.max(Math.abs(ball(x, y, z, [-0.005, 0.445 - i * 0.034, -0.19 - i * 0.012], [0.088 - i * 0.004, 0.066, 0.068])) - 0.008, 0.425 - i * 0.034 - y)); // 左肩三層甲
    return [[coat, C.coat], [belt, C.leather, hide], [buckle, C.metal, hide], [Math.min(s1, s2), C.leather, hide], [pouch, C.leather, hide], [pack, C.dark], [roll, C.wrap], [pad, C.leather, hide]];
  };
  const minOf = f => (x, y, z) => { let d = Infinity; for (const l of f(x, y, z)) if (l[0] < d) d = l[0]; return d; };
  const build = (f, lo, hi, step) => DR.sdfMesh(minOf(f), lo, hi, DR.low ? step * 1.45 : step, (x, y, z) => pick(f(x, y, z), x, y, z));
  // ── 頭：兜帽、護目鏡、面罩與濾罐 ──
  const headParts = (x, y, z) => {
    const f = 0.006 * n3(x * 22, y * 16, z * 22) + 0.004 * Math.sin(y * 70 + z * 30), face = smin(ball(x, y, z, [0.015, 0.135, 0], [0.093, 0.122, 0.078]), ball(x, y, z, [0.055, 0.07, 0], [0.05, 0.05, 0.05]), 0.04);
    let hood = smin(ball(x, y, z, [-0.02, 0.142, 0], [0.132, 0.142, 0.114]), capsule(x, y, z, [0.0, 0.255, 0], [-0.13, 0.225, 0], 0.036, 0.02), 0.075); hood = smin(hood, capsule(x, y, z, [-0.05, 0.03, -0.075], [-0.05, 0.03, 0.075], 0.062), 0.06); hood = Math.max(hood + f, -ball(x, y, z, [0.15, 0.122, 0], [0.142, 0.112, 0.093]));
    const ring = Math.hypot(Math.hypot((x - 0.005) * 0.95, z) - 0.083, (y - 0.012 - 0.02 * Math.sin(x * 14)) * 0.8) - 0.043 + 0.012 * Math.abs(Math.sin(y * 85 + 3 * Math.atan2(z, x))) * 0.7;
    const az = Math.abs(z), gog = Math.min(Math.max(Math.hypot(y - 0.15, az - 0.037) - 0.033, Math.abs(x - 0.1) - 0.02), Math.max(Math.hypot(y - 0.15, 0) - 0.014, Math.abs(x - 0.1) - 0.012, az - 0.02)), lens = Math.max(Math.hypot(y - 0.15, az - 0.037) - 0.025, Math.abs(x - 0.108) - 0.017), strap = Math.max(face - 0.008, Math.abs(y - 0.152) - 0.014);
    const mask = smin(ball(x, y, z, [0.095, 0.075, 0], [0.037, 0.042, 0.043]), capsule(x, y, az, [0.09, 0.066, 0.035], [0.112, 0.052, 0.066], 0.021), 0.012);
    return [[face - 0.002 + f * 0.6, C.wrap], [hood, C.coat2], [ring, C.wrap], [gog, C.metal, hide], [lens, C.glass], [strap, C.dark], [mask, C.dark, hide]];
  };
  // ── 四肢：骨頭沿 +x，從 0 到 len ──
  const crease = (x, y, z, k) => 0.006 * Math.sin(x * k + 4 * n3(x * 7, y * 9, z * 9)) + 0.006 * n3(x * 16, y * 16, z * 16);
  const UA = 0.29, FA = 0.262, TH = 0.44, SH = 0.445;
  const upperArm = (x, y, z) => [[capsule(x, y, z, [0, 0, 0], [UA, 0, 0], 0.062, 0.05) + crease(x, y, z, 62), C.coat]];
  const foreArm = (x, y, z) => { const b = capsule(x, y, z, [0, 0, 0], [FA, 0, 0], 0.051, 0.036); return [[b + crease(x, y, z, 70), C.coat], [Math.max(b - 0.007 - 0.004 * Math.abs(Math.sin(x * 105 + Math.atan2(z, y))), 0.075 - x, x - 0.2), C.wrap], [Math.max(b - 0.013, Math.abs(x - 0.09) - 0.009), C.leather, hide]]; };
  const thigh = (x, y, z) => { const b = capsule(x, y, z, [0, 0, 0], [TH, 0, 0], 0.086, 0.06); return [[b + crease(x, y, z, 40) * 1.2, C.pants], [Math.max(b - 0.012, Math.abs(x - 0.2) - 0.018), C.leather, hide], [box(x, y, z, [0.2, 0.0, 0.083], [0.065, 0.04, 0.022], 0.012), C.leather, hide]]; };
  const shin = (x, y, z) => { const b = smin(capsule(x, y, z, [0, 0, 0], [SH, 0, 0], 0.057, 0.042), ball(x, y, z, [0.13, -0.016, 0], [0.12, 0.05, 0.05]), 0.03), boot = Math.max(b - 0.012 - 0.004 * Math.sin(x * 60), 0.13 - x); return [[b + crease(x, y, z, 44), C.pants], [boot, C.leather, hide], [Math.max(b - 0.024, Math.min(Math.abs(x - 0.15), Math.abs(x - 0.26), Math.abs(x - 0.36)) - 0.010), C.dark, hide], [ball(x, y, z, [-0.005, 0.045, 0], [0.06, 0.032, 0.05]), C.leather, hide]]; };
  const foot = (x, y, z) => { const b = smin(smin(ball(x, y, z, [0.0, 0.045, 0], [0.056, 0.06, 0.044]), ball(x, y, z, [0.1, 0.028, 0], [0.095, 0.04, 0.046]), 0.05), capsule(x, y, z, [0, 0.04, 0], [0, 0.12, 0], 0.046), 0.03); return [[Math.max(b, 0.004 - y), C.leather, hide], [Math.max(b - 0.009, Math.abs(y - 0.002) - 0.012), C.dark, hide], [Math.max(b - 0.008, Math.abs(x - 0.055) - 0.012), C.dark, hide]]; };
  // ── 手：握拳包住韁繩的皮手套。x 掌骨方向、y 虎口方向、z 手背方向 ──
  const GRIP = [0.079, 0, -0.024];
  const FING = [0, 1, 2, 3].map(i => { const y = 0.034 - i * 0.0225, r = [0.0122, 0.0126, 0.012, 0.0106][i], l = [0.96, 1.04, 1, 0.88][i]; return [[0.092, y, 0.006], [0.092 + 0.029 * l, y * 1.02, -0.026], [0.092 + 0.008 * l, y * 0.98, -0.053], [0.066, y * 0.96, -0.046]].map(p => p.concat(r)); });
  const handSdf = (x, y, z) => {
    let d = box(x, y, z, [0.048, 0, 0.0], [0.05, 0.043, 0.019], 0.017); d = smin(d, ball(x, y, z, [0.03, 0.022, -0.014], [0.034, 0.026, 0.02]), 0.012); d = smin(d, ball(x, y, z, [0.03, -0.026, -0.012], [0.036, 0.02, 0.017]), 0.012);
    for (const f of FING) { let k = 9; for (let i = 0; i < 3; i++) k = Math.min(k, capsule(x, y, z, f[i], f[i + 1], f[0][3] * (1 - i * 0.06), f[0][3] * (0.94 - i * 0.06))); k = smin(k, ball(x, y, z, [f[0][0] + 0.003, f[0][1], f[0][2] + 0.004], [0.014, 0.0125, 0.012]), 0.006); d = smin(d, k, 0.0055); }
    let t = capsule(x, y, z, [0.018, 0.034, -0.008], [0.058, 0.055, -0.03], 0.0165, 0.0142); t = smin(t, capsule(x, y, z, [0.058, 0.055, -0.03], [0.095, 0.046, -0.057], 0.0138, 0.0128), 0.006); t = smin(t, capsule(x, y, z, [0.095, 0.046, -0.057], [0.112, 0.024, -0.056], 0.0128, 0.0112), 0.005); d = smin(d, t, 0.007);
    const cuff = capsule(x, y, z, [-0.075, 0, 0], [0.012, 0, 0], 0.046, 0.034); d = smin(d, cuff, 0.012); d = Math.max(d, -0.078 - x);
    return d - 0.0012 * n3(x * 160, y * 160, z * 160) - 0.0016 * n3(x * 55, y * 55, z * 55) - 0.0035 * smooth(0.006, 0, Math.abs(x + 0.068)) - 0.003 * smooth(0.005, 0.002, Math.abs(x + 0.012));
  };
  const handPaint = (x, y, z, a, b, c) => {
    let k = hide(C.glove, x, y, z); let seam = 1;
    for (const f of FING) for (let i = 1; i < 3; i++) seam = Math.min(seam, smooth(0, 0.0035, Math.abs(Math.hypot(x - f[i][0], z - f[i][2]) - 0.0128) + 0.4 * Math.max(0, Math.abs(y - f[i][1]) - 0.009) + (c < -0.2 ? 0 : 0.0015)));
    if (z > 0.008) for (const y0 of [0.022, 0, -0.022]) seam = Math.min(seam, smooth(0.0008, 0.0026, Math.abs(y - y0)) + (x > 0.085 || x < 0.02 ? 1 : 0)); // 手背三道縫線
    const pad = z > 0.002 && x > 0.078 && x < 0.112 ? 1 : 0; k = lerp3(k, hide(C.dark, x, y, z), pad * 0.75); if (Math.abs(x + 0.012) < 0.006) k = C.dark;
    const wear = clamp(0.5 * c + 0.4 * n3(x * 40, y * 40, z * 40)) * 0.4; k = lerp3(k, C.worn, wear); const s = 0.45 + 0.55 * clamp(seam); return [k[0] * s, k[1] * s, k[2] * s];
  };

  const G = {
    torso: build(torsoParts, [-0.27, -0.25, -0.29], [0.19, 0.6, 0.29], 0.0125), head: build(headParts, [-0.18, -0.06, -0.15], [0.16, 0.32, 0.15], 0.0085),
    upper: build(upperArm, [-0.08, -0.08, -0.08], [0.37, 0.08, 0.08], 0.0125), fore: build(foreArm, [-0.07, -0.07, -0.07], [0.32, 0.07, 0.07], 0.0095),
    thigh: build(thigh, [-0.11, -0.11, -0.11], [0.53, 0.11, 0.13], 0.0135), shin: build(shin, [-0.08, -0.09, -0.09], [0.52, 0.1, 0.09], 0.012), foot: build(foot, [-0.08, -0.03, -0.07], [0.22, 0.18, 0.07], 0.0105),
    hand: DR.sdfMesh(handSdf, [-0.085, -0.075, -0.085], [0.14, 0.085, 0.06], DR.low ? 0.006 : 0.0036, handPaint),
  };
  // 布與皮的細紋：依物件座標貼兩個尺度的雜訊，加一點逆光邊
  const gear = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  gear.onBeforeCompile = s => {
    s.uniforms.tNoise = { value: DR.tex.noise };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON; uniform sampler2D tNoise; ' + DR.BUMP)
      .replace('#include <normal_fragment_maps>', `vec3 aN=abs(vON); vec2 ou=aN.x>aN.y&&aN.x>aN.z?vO.yz:aN.y>aN.z?vO.xz:vO.xy; vec4 g1=texture2D(tNoise,ou*5.),g2=texture2D(tNoise,ou*14.);
        normal=bumpN(-vViewPosition,normal,ou*30.,(vec2(g1.a,g2.a)-.5)*.75+(vec2(g2.b,g1.b)-.45)*.35);`)
      .replace('#include <emissivemap_fragment>', 'float rim=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.); totalEmissiveRadiance+=diffuseColor.rgb*rim*.55; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.42,.25),.20*smoothstep(.2,1.,(vec4(normal,0.)*viewMatrix).y));');
  };
  const ropeMat = new T.MeshStandardMaterial({ color: 0x6b4526, roughness: 0.95 });
  ropeMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tw; varying vec2 vTw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTw=tw;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTw;').replace('#include <color_fragment>', 'diffuseColor.rgb*=.45+.75*abs(sin(vTw.x*3.1416+vTw.y*9.));'); };

  // ── 繩 ──
  class Rope {
    constructor(parent, r) { this.r = r; const S = this.S = 26, R = this.R = 7, g = new T.BufferGeometry(), tw = [], ix = []; for (let i = 0; i <= S; i++) for (let j = 0; j <= R; j++) { tw.push(j / R * 2, i / S * 9); if (i < S && j < R) { const a = i * (R + 1) + j, b = a + R + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } }
      this.pos = new T.BufferAttribute(new Float32Array((S + 1) * (R + 1) * 3), 3).setUsage(T.DynamicDrawUsage); this.nor = new T.BufferAttribute(new Float32Array((S + 1) * (R + 1) * 3), 3).setUsage(T.DynamicDrawUsage);
      g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('tw', new T.Float32BufferAttribute(tw, 2)); g.setIndex(ix); this.mesh = new T.Mesh(g, ropeMat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; parent.add(this.mesh); }
    set(a, b, c, d) { let n = 0; for (let i = 0; i <= this.S; i++) { const t = i / this.S, m = 1 - t; p.set(0, 0, 0).addScaledVector(a, m * m * m).addScaledVector(b, 3 * m * m * t).addScaledVector(c, 3 * m * t * t).addScaledVector(d, t * t * t); q.set(0, 0, 0).addScaledVector(a, -m * m).addScaledVector(b, m * m - 2 * m * t).addScaledVector(c, 2 * m * t - t * t).addScaledVector(d, t * t).normalize();
      u.set(0, 1, 0).cross(q).normalize(); v.crossVectors(q, u); for (let j = 0; j <= this.R; j++, n++) { const h = j / this.R * 6.2832, x = Math.cos(h), y = Math.sin(h); this.nor.setXYZ(n, u.x * x + v.x * y, u.y * x + v.y * y, u.z * x + v.z * y); this.pos.setXYZ(n, p.x + this.nor.getX(n) * this.r, p.y + this.nor.getY(n) * this.r, p.z + this.nor.getZ(n) * this.r); } } this.pos.needsUpdate = this.nor.needsUpdate = true; }
  }
  const p = V(), q = V(), u = V(), v = V();

  // ── 披風：11×15 個質點 ──
  const CW = 11, CH = 15;
  class Cape {
    constructor(parent, color) {
      this.x = Array.from({ length: CW * CH }, () => V()); this.o = this.x.map(() => V()); const g = this.g = new T.BufferGeometry(), ix = [], uv = [];
      for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { uv.push(i / (CW - 1), j / (CH - 1)); if (i && j) { const a = j * CW + i; ix.push(a - CW - 1, a - 1, a - CW, a - CW, a - 1, a); } }
      this.pos = new T.BufferAttribute(new Float32Array(CW * CH * 3), 3).setUsage(T.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const m = this.mat = new T.MeshStandardMaterial({ color, roughness: 0.92, side: T.DoubleSide });
      m.onBeforeCompile = s => { s.uniforms.tNoise = { value: DR.tex.noise }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=uv;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vC; uniform sampler2D tNoise;' + DR.BUMP)
          .replace('#include <color_fragment>', `vec4 n=texture2D(tNoise,vC*vec2(.7,1.)); float tear=texture2D(tNoise,vec2(vC.x*1.9,.31)).g; if(vC.y>.86+.30*(tear-.35)) discard;
            diffuseColor.rgb*=(.62+.55*n.r)*(.85+.3*sin(vC.x*900.)*sin(vC.y*1100.)*0.+.15); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.34,.20),smoothstep(.45,1.,vC.y)*.45*n.g*1.5); if(vC.x<.045||vC.x>.955) diffuseColor.rgb*=.55;`)
          .replace('#include <normal_fragment_maps>', 'normal=bumpN(-vViewPosition,normal,vC*40.,(texture2D(tNoise,vC*6.).ab-.5)*.6);')
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*.10;'); };
      this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; parent.add(this.mesh); this.fresh = true;
    }
    step(dt, pins, back, air, floorP, floorN, cols, time) { // pins：頸後兩端；back：身後方向
      const { x, o } = this, L = 1.32 * K / (CH - 1);
      const width = j => mix(0.4, 1.12, j / (CH - 1)) * K / (CW - 1);
      if (this.fresh) { for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const k = j * CW + i; x[k].lerpVectors(pins[0], pins[1], i / (CW - 1)).addScaledVector(back, j * L * 0.8); x[k].y -= j * L * 0.45; o[k].copy(x[k]); } this.fresh = false; }
      const n = 2, h = Math.min(dt, 1 / 30) / n; if (h < 1e-5) return;
      for (let s = 0; s < n; s++) {
        for (let j = 1; j < CH; j++) for (let i = 0; i < CW; i++) {
          const k = j * CW + i, a = x[k], b = o[k], vx = (a.x - b.x) / h, vy = (a.y - b.y) / h, vz = (a.z - b.z) / h;
          const l = x[k - (i ? 1 : 0)], r = x[k + (i < CW - 1 ? 1 : 0)], t = x[k - CW], d = x[j < CH - 1 ? k + CW : k]; p.subVectors(r, l); q.subVectors(d, t); u.crossVectors(p, q).normalize();
          const g = 1 + 0.55 * n3(a.x * 0.35 - time * 2.6, a.y * 0.4 + time * 0.7, a.z * 0.35), rx = air.x * g - vx, ry = air.y + 5.5 * n3(a.x * 0.5 - time * 3.1, a.z * 0.5, time * 1.3) - vy, rz = air.z * g - vz, f = clamp((rx * u.x + ry * u.y + rz * u.z) * 2.3, -70, 70), c = 0.85;
          b.copy(a); a.x += (vx * 0.995 + (u.x * f + rx * c) * h) * h; a.y += (vy * 0.995 + (u.y * f + ry * c - 17) * h) * h; a.z += (vz * 0.995 + (u.z * f + rz * c) * h) * h;
        }
        for (let i = 0; i < CW; i++) { const t = i / (CW - 1); x[i].lerpVectors(pins[0], pins[1], t).addScaledVector(back, 0.10 * K * Math.sin(Math.PI * t) * 0.6); o[i].copy(x[i]); }
        for (let it = 0; it < 7; it++) {
          for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const k = j * CW + i, w = width(j); if (j) { link(x[k - CW], x[k], L, j === 1); if (i) link(x[k - CW - 1], x[k], Math.hypot(L, w), j === 1); if (i < CW - 1) link(x[k - CW + 1], x[k], Math.hypot(L, w), j === 1); if (i) link(x[k - 1], x[k], w, false); } if (j > 1) link(x[k - 2 * CW], x[k], 2 * L, j === 2, 0.12); }
          for (let k = CW; k < x.length; k++) { const a = x[k]; for (const [c, r] of cols) { const d = a.distanceTo(c); if (d < r && d > 1e-4) a.sub(c).multiplyScalar(r / d).add(c); } const d = (a.x - floorP.x) * floorN.x + (a.y - floorP.y) * floorN.y + (a.z - floorP.z) * floorN.z; if (d < 0.25) a.addScaledVector(floorN, 0.25 - d); }
        }
      }
      for (let k = 0; k < x.length; k++) this.pos.setXYZ(k, x[k].x, x[k].y, x[k].z); this.pos.needsUpdate = true; this.g.computeVertexNormals();
    }
  }
  function link(a, b, len, fixed, k = 1) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (k < 1 && d > len) return; const f = (d - len) / d * k, m = fixed ? 0 : 0.5, n = fixed ? 1 : 0.5; a.x += dx * f * m; a.y += dy * f * m; a.z += dz * f * m; b.x -= dx * f * n; b.y -= dy * f * n; b.z -= dz * f * n; }

  const SEAT = DR.SEAT = 13;
  DR.Rider = class {
    constructor(scene, color) {
      this.g = new T.Group(); scene.add(this.g); const mk = (geo, flip) => { const m = new T.Mesh(geo, gear); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.flip = flip; this.g.add(m); return m; };
      this.m = { torso: mk(G.torso), head: mk(G.head) }; for (const s of [0, 1]) for (const k of ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot']) this.m[k + s] = mk(G[k], s === 0);
      this.ropes = [new Rope(this.g, 0.06), new Rope(this.g, 0.06)]; this.tails = [new Rope(this.g, 0.055), new Rope(this.g, 0.055)]; this.cape = new Cape(this.g, color);
      this.up = V(0, 1, 0); this.fw = V(1, 0, 0); this.hip = V(); this.eye = V(); this.look = V(1, 0, 0); this.reset();
    }
    reset() { this.cape.fresh = true; this.first = true; this.s = { squat: 0, lean: 0, side: 0, pull: 0, jolt: 0, joltz: 0 }; this.lastY = 0; this.vy = 0; }
    color(c) { this.cape.mat.color.set(c); }
    jolt(back, side) { this.s.jolt_v = (this.s.jolt_v || 0) + back; this.s.joltz_v = (this.s.joltz_v || 0) + side; }
    update(worm, w, dt, time, wind) {
      const vis = this.g.visible = worm.group.visible; if (!vis) { this.reset(); return; }
      const S = this.s, f = V(), U = V(), P = V(); worm.frame(SEAT, P, f, U);
      // 重心：跟著蟲背，但有慣性；往上頂時先蹲、再撐起
      const foot = [], a = 0.16; for (const s of [0, 1]) foot[s] = worm.surface(SEAT + (s ? 1.25 : -1.15), s ? a : -a * 1.15, V(0, 0.12, 0), V());
      const mid = V().addVectors(foot[0], foot[1]).multiplyScalar(0.5), up0 = U.clone().lerp(V(0, 1, 0), 0.5).normalize(), k = this.first ? 1 : 1 - Math.exp(-dt * 7);
      this.up.lerp(up0, k).normalize(); this.fw.lerp(f, this.first ? 1 : 1 - Math.exp(-dt * 9)).normalize();
      if (this.first) this.lastY = mid.y; const vy = dt > 0 ? (mid.y - this.lastY) / dt : 0, ay = clamp((vy - this.vy) / Math.max(dt, 0.008), -60, 60); this.lastY = mid.y; this.vy = this.first ? 0 : vy; this.first = false;
      DR.spring(S, 'squat', clamp(ay * 0.006, -0.05, 0.17), 6, dt); DR.spring(S, 'lean', clamp(f.y * 0.55, -0.35, 0.4), 4, dt); DR.spring(S, 'side', clamp(w.bounce > 0 ? 0 : w.turnInput, -1, 1), 5, dt);
      for (const j of ['jolt', 'joltz']) { const vk = j + '_v'; S[vk] = (S[vk] || 0) + (-60 * S[j] - 7 * (S[vk] || 0)) * dt; S[j] += S[vk] * dt; }
      const up = this.up, fw = this.fw.clone().addScaledVector(up, -this.fw.dot(up)).normalize(), rt = V().crossVectors(fw, up);
      const at = (x, y, z, o = V()) => o.copy(mid).addScaledVector(fw, x * K).addScaledVector(up, y * K).addScaledVector(rt, z * K);
      const breathe = 0.006 * Math.sin(time * 2.1), hy = 0.80 - S.squat + breathe, hip = this.hip.copy(at(-0.07, hy, 0.03 * S.side));
      const tilt = 0.20 - S.lean + S.jolt * -0.5, roll = 0.16 * S.side + S.joltz * 0.5; // 軀幹前傾、往轉彎側傾
      const tu = up.clone().addScaledVector(fw, tilt).addScaledVector(rt, roll).normalize(), tf = fw.clone().addScaledVector(tu, -fw.dot(tu)).applyAxisAngle(tu, -0.10 - 0.16 * S.side).normalize(), tr = V().crossVectors(tf, tu);
      set(this.m.torso, hip, tf, tu, tr); const T_ = (x, y, z) => hip.clone().addScaledVector(tf, x * K).addScaledVector(tu, y * K).addScaledVector(tr, z * K);
      const hu = tu.clone().lerp(up, 0.6).normalize(), hf = fw.clone().addScaledVector(rt, 0.42 * S.side); hf.addScaledVector(hu, -hf.dot(hu) - 0.10).normalize(); const hr = V().crossVectors(hf, hu).normalize(); hu.crossVectors(hr, hf); set(this.m.head, T_(0.02, 0.545, 0), hf, hu, hr);
      this.eye.copy(T_(0.02, 0.545, 0)).addScaledVector(hu, 0.155 * K).addScaledVector(hf, 0.10 * K); this.look.copy(hf); this.headUp = hu;
      for (const s of [0, 1]) {
        const z = s ? 1 : -1;
        // 腿
        const hp = hip.clone().addScaledVector(tr, z * 0.095 * K).addScaledVector(tu, -0.02 * K), ft = foot[s], ffw = fw.clone().applyAxisAngle(up, -z * 0.38), fn = U.clone(); ffw.addScaledVector(fn, -ffw.dot(fn)).normalize(); set(this.m['foot' + s], ft, ffw, fn, V().crossVectors(ffw, fn), z < 0);
        const ank = ft.clone().addScaledVector(fn, 0.1 * K), kn = ik(hp, ank, TH * K, SH * K, fw.clone().addScaledVector(rt, z * 0.55)); bone(this.m['thigh' + s], hp, kn, fw, z < 0); bone(this.m['shin' + s], kn, ank, fw, z < 0);
        // 手：轉哪邊就把哪邊的韁繩往後拉
        const pull = clamp(S.side * z, 0, 1), sh = T_(-0.005, 0.455, z * 0.19), wr = T_(0.33 + (this.fp ? 0.07 : 0) - 0.13 * pull + 0.03 * S.jolt, 0.27 + (this.fp ? 0.07 : 0) + 0.04 * pull + 0.012 * Math.sin(time * 1.7 + s), z * (0.165 + 0.05 * pull));
        const horn = worm.surface(DR.HORN.s, z * DR.HORN.a, V(DR.HORN.grip.x, DR.HORN.grip.y, 0), V()), el = ik(sh, wr, UA * K, FA * K, tr.clone().multiplyScalar(z * 0.75).addScaledVector(tu, -1)); bone(this.m['upper' + s], sh, el, tu, z < 0); bone(this.m['fore' + s], el, wr, tu, z < 0);
        const X = wr.clone().sub(el).normalize(), rope = horn.clone().sub(wr).normalize(); X.addScaledVector(fw, 0.5).normalize(); const Y = rope.clone().multiplyScalar(-1).addScaledVector(up, 0.55); Y.addScaledVector(X, -Y.dot(X)).normalize(); const Z = V().crossVectors(X, Y); if (Z.dot(tr) * z < 0) Z.negate(); set(this.m['hand' + s], wr, X, Y, Z);
        const grip = wr.clone().addScaledVector(X, GRIP[0] * K).addScaledVector(Z, GRIP[2] * K), lo = grip.clone().addScaledVector(Y, -0.05 * K), hi = grip.clone().addScaledVector(Y, 0.055 * K);
        const len = lo.distanceTo(horn), c1 = lo.clone().addScaledVector(Y, -len * 0.22).addScaledVector(rope, len * 0.15), c2 = horn.clone().lerp(lo, 0.35); c2.y -= 0.25; for (const c of [c1, c2]) { worm.frame(SEAT - 2 - (c === c2 ? 3 : 0), v1, v2, v3); const d = v4.subVectors(c, v1).length(); if (d < 6.8) c.copy(v1).addScaledVector(v4, 6.8 / d); } this.ropes[s].set(hi, c1, c2, horn);
        const e = hi.clone().addScaledVector(Y, 0.05 * K).addScaledVector(rt, z * 0.07 * K), sw = 0.03 * K * Math.sin(time * 5 + s); this.tails[s].set(grip, hi.clone().addScaledVector(Y, 0.05 * K), e, e.clone().addScaledVector(rt, z * 0.05 * K + sw * 0.5).addScaledVector(fw, -0.05 * K + sw).addScaledVector(up, -0.34 * K)); // 多出的一截從虎口往外側垂下
      }
      const v0 = DR.V(Math.cos(w.heading), 0, Math.sin(w.heading)).multiplyScalar(24 * 0.5), air = V(wind.x * 7, 1.5, wind.y * 7).add(v0), back = tf.clone().negate();
      this.cape.step(dt, [T_(-0.045, 0.505, -0.155), T_(-0.045, 0.505, 0.155)], back, air, mid, U, [[T_(0, 0.1, 0), 0.2 * K], [T_(-0.02, 0.3, 0), 0.2 * K], [T_(-0.12, 0.33, 0), 0.165 * K], [T_(-0.12, 0.45, 0), 0.13 * K]], time);
    }
    firstPerson(on) { this.fp = on; this.m.head.visible = !on; this.cape.mesh.visible = !on; this.m.torso.visible = !on; }
  };
  const v1 = V(), v2 = V(), v3 = V(), v4 = V(), M = new T.Matrix4();
  function set(m, o, x, y, z, flip) { const k = flip ? -K : K; m.matrix.makeBasis(x, y, z).scale(v1.set(K, K, k)).setPosition(o); m.matrixWorldNeedsUpdate = true; }
  function bone(m, a, b, hint, flip) { const x = V().subVectors(b, a), l = x.length(); x.divideScalar(l || 1); const y = hint.clone().addScaledVector(x, -hint.dot(x)).normalize(), z = V().crossVectors(x, y); set(m, a, x, y, z, flip); }
  function ik(a, b, l1, l2, hint) { const d = V().subVectors(b, a); let l = d.length(); const max = (l1 + l2) * 0.999; if (l > max) { b.copy(a).addScaledVector(d, max / l); d.subVectors(b, a); l = max; } d.divideScalar(l || 1); const c = (l1 * l1 + l * l - l2 * l2) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)); const n = hint.clone().addScaledVector(d, -hint.dot(d)).normalize(); return a.clone().addScaledVector(d, c).addScaledVector(n, h); }
})();
