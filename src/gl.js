// 共用底層：GPU 烘焙材質、距離場轉網格、幾何拼裝
(function () {
  'use strict';
  const T = THREE, DR = window.DR = {};
  T.ColorManagement.legacyMode = false; T.ColorManagement.enabled = true;
  const q = DR.q = new URLSearchParams(location.search);
  // 手機、平板用輕量設定：網格、貼圖、陰影減半。?low 或 ?high 可強制
  DR.coarse = matchMedia('(pointer:coarse)').matches; const low = DR.low = q.has('low') || (DR.coarse && !q.has('high'));
  DR.clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  DR.mix = (a, b, t) => a + (b - a) * t;
  DR.smooth = (a, b, v) => { const t = DR.clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  DR.V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  DR.seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // 臨界阻尼彈簧：有加速、有減速，不會一瞬間到位
  DR.spring = (o, key, goal, omega, dt) => {
    const vk = key + '_v', x = o[key] - goal, v = o[vk] || 0, e = Math.exp(-omega * dt), k = (v + omega * x) * dt;
    o[vk] = (v - omega * k) * e; return o[key] = goal + (x + k) * e;
  };

  const renderer = DR.renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: q.has('shot') });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.NoToneMapping; renderer.outputEncoding = T.LinearEncoding; renderer.autoClear = false;
  renderer.info.autoReset = false;

  // ── 全螢幕著色 ──
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new T.BufferGeometry(), fsScene = new T.Scene();
  tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const fsMesh = new T.Mesh(tri); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
  DR.pass = (frag, uniforms = {}, extra = {}) => new T.ShaderMaterial(Object.assign({
    uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: DR.NOISE + frag,
  }, extra));
  DR.blit = (mat, target) => { fsMesh.material = mat; renderer.setRenderTarget(target || null); renderer.render(fsScene, cam); };

  DR.NOISE = `
  precision highp float;
  float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
  float vn(vec2 p, vec2 per){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(h21(mod(i,per)),h21(mod(i+vec2(1,0),per)),f.x),mix(h21(mod(i+vec2(0,1),per)),h21(mod(i+1.,per)),f.x),f.y); }
  float fbmT(vec2 p, vec2 per, int oct){ float s=0.,a=.5; for(int i=0;i<8;i++){ if(i>=oct) break; s+=a*vn(p+float(i)*17.,per); p*=2.; per*=2.; a*=.5; } return s; }
  // 可拼接的細胞圖：x=最近距離 y=到邊界距離 z=細胞編號
  vec3 cell(vec2 p, vec2 per, float jit){ vec2 n=floor(p),f=p-n; vec2 mr; float md=9.,id=0.; vec2 mg;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j); vec2 c=mod(n+g,per); vec2 r=g+.5+jit*(h22(c)-.5)-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;id=h21(c+7.);} }
    float e=9.; for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j); vec2 r=g+.5+jit*(h22(mod(n+g,per))-.5)-f; if(dot(mr-r,mr-r)>1e-5) e=min(e,dot(.5*(mr+r),normalize(r-mr))); }
    return vec3(sqrt(md),e,id); }
  `;
  DR.bake = (size, frag, uniforms) => {
    if (low && size > 512) { frag = frag.split(size + '.').join(size / 2 + '.'); size /= 2; }
    const rt = new T.WebGLRenderTarget(size, size, { type: T.UnsignedByteType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false });
    rt.texture.anisotropy = low ? 4 : 8;
    const m = DR.pass(frag, uniforms); DR.blit(m, rt); m.dispose(); renderer.setRenderTarget(null);
    return rt.texture;
  };

  DR.tex = {};
  // r,g：兩組雲霧 b：細胞 a：細粒
  DR.tex.noise = DR.bake(512, `varying vec2 vUv; void main(){ vec2 u=vUv;
    vec2 w=vec2(fbmT(u*4.,vec2(4.),5),fbmT(u*4.+9.,vec2(4.),5));
    gl_FragColor=vec4(fbmT(u*6.,vec2(6.),7),fbmT(u*8.+3.,vec2(8.),6)*.6+.4*fbmT(u*8.+floor(w*8.)*0.+3.,vec2(8.),3),cell(u*12.,vec2(12.),.95).x,fbmT(u*64.,vec2(64.),3)); }`);
  // 蟲皮：前後交疊的不規則甲片，片上有生長紋、裂痕、麻點。rg 法線 b 高度 a 溝槽
  DR.tex.hide = DR.bake(2048, `varying vec2 vUv;
    float hide(vec2 u,out float cav){
      vec2 w=vec2(fbmT(u*7.,vec2(7.),5),fbmT(u*7.+3.3,vec2(7.),5))-.5;
      vec2 p=u*vec2(6.,5.)+w*vec2(.55,.42); float row=floor(p.y); p.x+=.5*mod(row,2.)+.0;
      // 三排中找最上層的甲片（後緣蓋住下一排的前緣）
      float h=0.,edge=0.,id=0.; 
      for(int k=0;k<2;k++){ float r=row-float(k); vec2 q=vec2(u.x*6.+w.x*.55+.5*mod(r,2.),u.y*5.+w.y*.42-r);
        float c=floor(q.x); float rnd=h21(vec2(mod(c,6.),mod(r,5.))); float x=(q.x-c)*2.-1.; 
        float len=1.12+.34*rnd-.42*x*x-.10*fbmT(vec2(u.x*40.,r),vec2(40.),3);
        float in_=smoothstep(0.,.035,len-q.y); float lift=(q.y/len);
        float hh=in_*(.30+.52*pow(clamp(lift,0.,1.),1.5)-.16*pow(abs(x),5.)+.1*rnd);
        if(hh>h){h=hh;id=rnd;edge=smoothstep(0.,.13,len-q.y)*smoothstep(1.,.86,abs(x));} }
      vec3 c1=cell(u*vec2(22.,20.)+w*2.6,vec2(22.,20.),.95), c2=cell(u*70.+w*5.,vec2(70.),.9);
      float crack=smoothstep(0.,.07,c1.y), fine=smoothstep(0.,.10,c2.y);
      float grow=vn(vec2(u.x*30.+w.x*8.,u.y*150.+w.y*40.),vec2(30.,150.));
      float pits=smoothstep(.17,.30,cell(u*46.,vec2(46.),1.).x);
      cav=mix(.35,1.,edge)*mix(.45,1.,crack)*mix(.8,1.,fine);
      return h+.10*crack+.030*fine+.05*grow+.045*pits+.09*c1.z*crack+.10*fbmT(u*20.,vec2(20.),6);
    }
    void main(){ float c,d; vec2 e=vec2(1./2048.,0.); float h=hide(vUv,c),hx=hide(vUv+e.xy,d),hy=hide(vUv+e.yx,d);
      vec2 n=vec2(h-hx,h-hy)*2048./12.*.62; gl_FragColor=vec4(n/sqrt(1.+dot(n,n))*.5+.5,clamp(h*.82,0.,1.),c); }`);
  // 岩板：碎成大小塊、各自傾斜的厚殼，縫隙很深。一格＝身上 12 公尺，高度 1 約 1 公尺。rg 法線 b 高度 a 縫隙
  DR.tex.rock = DR.bake(2048, `varying vec2 vUv;
    vec4 slab(vec2 p, vec2 per, float jit, float tilt){ vec2 n=floor(p),f=p-n,mr,mg; float md=9.; vec2 id;
      for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),c=mod(n+g,per),r=g+.5+jit*(h22(c)-.5)-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;id=c;} }
      float e=9.; for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j),r=g+.5+jit*(h22(mod(n+g,per))-.5)-f; if(dot(mr-r,mr-r)>1e-5) e=min(e,dot(.5*(mr+r),normalize(r-mr))); }
      return vec4(e,h21(id+3.),dot(mr,(h22(id+11.)-.5)*2.)*tilt,0.); }
    float rock(vec2 u,out float cav){ vec2 w=vec2(fbmT(u*8.,vec2(8.),6),fbmT(u*8.+4.1,vec2(8.),6))-.5;
      vec4 a=slab(u*vec2(6.,5.)+w*.75,vec2(6.,5.),.95,.42), b=slab(u*vec2(17.,15.)+w*1.7,vec2(17.,15.),.95,.6);
      float chip=fbmT(u*26.,vec2(26.),5)-.5, ga=smoothstep(.0,.15,a.x+chip*.10), gb=smoothstep(0.,.17,b.x+chip*.10), split=mix(.25,1.,step(.42,a.y));
      float strata=abs(fract((u.y*21.+w.y*5.+a.z*3.))-.5)*2.; cav=ga*mix(1.,gb,.7*split);
      return ga*(.46+.22*a.y+a.z*.5)+ga*split*(.13*gb*(.5+b.y)+.09*b.z*gb)+.035*strata*ga+.10*chip+.05*fbmT(u*70.,vec2(70.),4); }
    void main(){ float c,d; vec2 e=vec2(1./2048.,0.); float h=rock(vUv,c),hx=rock(vUv+e.xy,d),hy=rock(vUv+e.yx,d);
      vec2 n=vec2(h-hx,h-hy)*2048./12.*1.05*.9; gl_FragColor=vec4(n/sqrt(1.+dot(n,n))*.5+.5,clamp(h,0.,1.),c); }`);
  // 口腔：環狀肌肉皺褶、乳突、血管
  DR.tex.flesh = DR.bake(1024, `varying vec2 vUv;
    float flesh(vec2 u,out float vein){ vec2 w=vec2(fbmT(u*5.,vec2(5.),5),fbmT(u*5.+2.,vec2(5.),5))-.5;
      float fold=1.-abs(sin(3.14159*(u.y*9.+w.y*2.6+w.x*.8))); vec3 pa=cell(u*34.+w*3.,vec2(34.),.9);
      float bump=1.-smoothstep(.0,.48,pa.x); vec3 v=cell(u*6.+w*2.6,vec2(6.),1.); vein=1.-smoothstep(.015,.07,v.y+.03*fbmT(u*30.,vec2(30.),3));
      float v2=1.-smoothstep(.01,.06,cell(u*15.+w*4.,vec2(15.),1.).y); vein=max(vein,v2*.55);
      return .55*pow(fold,2.)*-1.+.6+.22*bump*(1.-fold)+.13*vein+.16*fbmT(u*24.,vec2(24.),5); }
    void main(){ float v,d; vec2 e=vec2(1./1024.,0.); float h=flesh(vUv,v),hx=flesh(vUv+e.xy,d),hy=flesh(vUv+e.yx,d);
      vec2 n=vec2(h-hx,h-hy)*1024./5.*.34; gl_FragColor=vec4(n/sqrt(1.+dot(n,n))*.5+.5,clamp(h,0.,1.),v); }`);
  // 風成沙紋：會分岔、合併，間距不均。rg 法線 b 高度 a 細粒
  DR.tex.sand = DR.bake(1024, `varying vec2 vUv;
    float rip(vec2 u){ vec2 w=vec2(fbmT(u*3.,vec2(3.),5),fbmT(u*4.+5.,vec2(4.),5))-.5;
      float ph=u.y*18.+w.x*2.3+w.y*.9; float s=fract(ph); float saw=s<.68?s/.68:(1.-s)/.32; saw=saw*saw*(3.-2.*saw);
      float amp=smoothstep(.25,.62,fbmT(u*5.+8.,vec2(5.),4)); return saw*(.35+.65*amp)*.16+.05*fbmT(u*40.,vec2(40.),4); }
    void main(){ vec2 e=vec2(1./1024.,0.); float h=rip(vUv); vec2 n=vec2(h-rip(vUv+e.xy),h-rip(vUv+e.yx))*1024./26.*.8;
      gl_FragColor=vec4(n/sqrt(1.+dot(n,n))*.5+.5,h*4.,h21(floor(vUv*1024.))); }`);

  // ── 距離場 → 平滑網格（surface nets）──
  // sdf(x,y,z) 負值在內部；paint(x,y,z,nx,ny,nz) 回傳 [r,g,b]
  DR.smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  DR.capsule = (x, y, z, a, b, ra, rb = ra) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = DR.clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
  };
  DR.ball = (x, y, z, c, r) => { const k = Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]); return (k - 1) * Math.min(r[0], r[1], r[2]); };
  DR.sdfMesh = (sdf, lo, hi, step, paint) => {
    const nx = Math.ceil((hi[0] - lo[0]) / step) + 1, ny = Math.ceil((hi[1] - lo[1]) / step) + 1, nz = Math.ceil((hi[2] - lo[2]) / step) + 1;
    const g = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[at(i, j, k)] = sdf(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
    const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const v = []; let m = 0;
      for (let c = 0; c < 8; c++) { v[c] = g[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (v[c] < 0) m++; }
      if (!m || m === 8) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
      id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / n) * step, lo[1] + (j + sy / n) * step, lo[2] + (k + sz / n) * step);
    }
    const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = g[at(i, j, k)] < 0;
      if (s !== g[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s);
      if (s !== g[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s);
      if (s !== g[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s);
    }
    const nor = new Float32Array(pos.length), col = new Float32Array(pos.length), e = step * 0.6;
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
      let a = sdf(x + e, y, z) - sdf(x - e, y, z), b = sdf(x, y + e, z) - sdf(x, y - e, z), c = sdf(x, y, z + e) - sdf(x, y, z - e); const l = Math.hypot(a, b, c) || 1;
      a /= l; b /= l; c /= l; nor[i] = a; nor[i + 1] = b; nor[i + 2] = c;
      const p = paint ? paint(x, y, z, a, b, c) : [1, 1, 1], d = step * 3.5, ao = DR.clamp(0.3 + 0.75 * sdf(x + a * d, y + b * d, z + c * d) / d, 0.25, 1); // 凹處自然變暗
      col[i] = p[0] * ao; col[i + 1] = p[1] * ao; col[i + 2] = p[2] * ao;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setIndex(idx);
    return geo;
  };
  DR.lin = hex => { const c = new T.Color(hex); return [c.r, c.g, c.b]; };
  DR.lerp3 = (a, b, t) => [DR.mix(a[0], b[0], t), DR.mix(a[1], b[1], t), DR.mix(a[2], b[2], t)];
  // JS 端的平滑雜訊（給衣褶、角、配色用）
  const hsh = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  DR.n3 = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), m = DR.mix;
    return m(m(m(hsh(i, j, k), hsh(i + 1, j, k), u), m(hsh(i, j + 1, k), hsh(i + 1, j + 1, k), u), v), m(m(hsh(i, j, k + 1), hsh(i + 1, j, k + 1), u), m(hsh(i, j + 1, k + 1), hsh(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
  };
  // 在標準材質裡用貼圖法線（不需要切線屬性）
  DR.BUMP = `vec3 bumpN(vec3 vp, vec3 n, vec2 uv, vec2 nxy){ vec3 dp1=dFdx(vp),dp2=dFdy(vp); vec2 d1=dFdx(uv),d2=dFdy(uv);
    vec3 a=cross(dp2,n),b=cross(n,dp1); vec3 t=a*d1.x+b*d2.x, bt=a*d1.y+b*d2.y; float m=max(dot(t,t),dot(bt,bt)); if(m<1e-16) return n; float s=inversesqrt(m);
    return normalize(t*s*nxy.x+bt*s*nxy.y+n*sqrt(max(.05,1.-dot(nxy,nxy)))); }`;
})();
