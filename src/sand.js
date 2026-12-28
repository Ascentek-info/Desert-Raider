// 沙：沙丘地形、會被蟲推開並像水波一樣散開的沙面模擬、沙的著色
(function () {
  'use strict';
  const T = THREE, { clamp, mix, smooth, renderer } = DR;
  // ── 沙丘：1024 公尺循環的高度圖，JS 與著色器讀同一份 ──
  const N = 512, SIZE = 1024, H = new Float32Array(N * N);
  const rnd = DR.seeded(77), P = Array.from({ length: 4 }, () => Float32Array.from({ length: 8192 }, rnd));
  const wrapI = (i, n) => ((i % n) + n) % n, soft = t => t * t * t * (t * (t * 6 - 15) + 10);
  const vn = (x, y, px, py, s) => { const i = Math.floor(x), j = Math.floor(y), u = soft(x - i), v = soft(y - j), g = (a, b) => P[s][wrapI(b, py) * 64 + wrapI(a, px)]; return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, wx = vn(u * 6, v * 6, 6, 6, 0) - 0.5, wy = vn(u * 6, v * 6, 6, 6, 1) - 0.5;
    const ridge = 1 - Math.abs(2 * vn(u * 7 + wx * 1.1, v * 11 + wy * 0.9, 7, 11, 2) - 1); // 長條沙脊
    const r2 = 1 - Math.abs(2 * vn(u * 16 + wy, v * 24 + wx, 16, 24, 3) - 1);
    H[j * N + i] = Math.pow(ridge, 2.2) * 7 + Math.pow(r2, 2) * 1.7 + vn(u * 4, v * 4, 4, 4, 1) * 5;
  }
  const F32 = renderer.extensions.has('OES_texture_float_linear') && !DR.q.has('half'); // 有些手機的 32 位元貼圖不能內插，改用 16 位元（誤差不到 1 公分）
  const hTex = new T.DataTexture(F32 ? H : Uint16Array.from(H, T.DataUtils.toHalfFloat), N, N, T.RedFormat, F32 ? T.FloatType : T.HalfFloatType); hTex.wrapS = hTex.wrapT = T.RepeatWrapping; hTex.magFilter = hTex.minFilter = T.LinearFilter; hTex.needsUpdate = true;
  const height = DR.height = (x, z) => {
    const u = x / SIZE * N - 0.5, v = z / SIZE * N - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, w = n => ((n % N) + N) % N;
    const a = w(j) * N, b = w(j + 1) * N; return mix(mix(H[a + w(i)], H[a + w(i + 1)], f), mix(H[b + w(i)], H[b + w(i + 1)], f), g);
  };

  // ── 沙面模擬：r 永久溝痕 g 波高 b 波速 a 新鮮度 ──
  const RES = 512, SPAN = 230, TEX = SPAN / RES;
  const mk = () => new T.WebGLRenderTarget(RES, RES, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  let A = mk(), B = mk(); const S = mk();
  const U = DR.sandU = { tDune: { value: hTex }, tDef: { value: A.texture }, tStamp: { value: S.texture }, uDef: { value: new T.Vector3(0, 0, SPAN) }, tSand: { value: DR.tex.sand }, tNoise: { value: DR.tex.noise }, uTime: { value: 0 }, uWind: { value: new T.Vector2(1, 0) }, uRadius: { value: 280 }, uSun: { value: new T.Vector3() } };
  DR.SANDGLSL = `uniform sampler2D tDune,tDef,tStamp; uniform vec3 uDef;
    float duneH(vec2 p){ return texture2D(tDune,p/${SIZE}.).r; }
    vec4 defAt(vec2 p){ vec2 u=(p-uDef.xy)/uDef.z+.5; vec2 k=smoothstep(.5,.44,abs(u-.5)); return texture2D(tDef,u)*k.x*k.y; }
    float defH(vec2 p){ vec4 d=defAt(p); return d.r+d.g; }`;
  const MAX = 640, stampG = new T.InstancedBufferGeometry(), sA = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(T.DynamicDrawUsage), sB = new T.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(T.DynamicDrawUsage);
  stampG.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); stampG.setIndex([0, 1, 2, 0, 2, 3]);
  stampG.setAttribute('a', sA); stampG.setAttribute('b', sB);
  // a = x, z, 半寬, 種類權重；b：0 蟲身 1 沙下隆起 2 落地坑
  const stampM = new T.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    vertexShader: `attribute vec4 a; attribute float b; uniform vec3 uDef; varying vec2 q; varying vec3 k; void main(){ float R=a.z+9.; q=position.xy*R; k=vec3(a.zw,b); gl_Position=vec4((a.xy+q-uDef.xy)/uDef.z*2.,0.,1.); }`,
    fragmentShader: `varying vec2 q; varying vec3 k; void main(){ float d=length(q); vec4 o=vec4(0.);
      if(k.z<.5){ o.r=smoothstep(k.x+.3,k.x-1.2,d)*k.y; float e=d-k.x; o.g=exp(-e*e/(e<0.?1.5:9.))*k.y; }
      else if(k.z<1.5) o.b=exp(-d*d/(k.x*k.x))*k.y; else o.a=exp(-d*d/(k.x*k.x))*k.y;
      gl_FragColor=o; }` });
  const stampS = new T.Scene(), stampMesh = new T.Mesh(stampG, stampM), ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); stampMesh.frustumCulled = false; stampS.add(stampMesh);
  let n = 0; const later = [];
  DR.stamp = (x, z, half, power, kind) => { if (n >= MAX || Math.abs(x - U.uDef.value.x) > SPAN / 2 + 14 || Math.abs(z - U.uDef.value.y) > SPAN / 2 + 14) return; sA.setXYZW(n, x, z, half, power); sB.setX(n++, kind); };
  DR.crater = (x, z, r, p) => later.push([x, z, r, p]);
  const simM = DR.pass(`varying vec2 vUv; uniform sampler2D tPrev,tStamp; uniform vec2 uShift; uniform float uDt,uTime; uniform vec3 uDef; uniform vec4 uBow[3];
    vec4 P(vec2 u){ vec2 e=smoothstep(.5,.485,abs(u-.5)); return texture2D(tPrev,u)*e.x*e.y; }
    void main(){ vec2 u=vUv+uShift; float t=1./${RES}.; vec4 s=P(u),l=P(u-vec2(t,0)),r=P(u+vec2(t,0)),d=P(u-vec2(0,t)),p=P(u+vec2(0,t)); vec4 m=texture2D(tStamp,vUv);
      vec4 lap=l+r+d+p-4.*s; float body=clamp(m.r,0.,1.);
      // 沙往兩邊讓：新壓到的地方把沙推起來，波往外跑
      s.b+=uDt*(${(150 / TEX / TEX / 1).toFixed(1)}*lap.g*1.0); vec2 wp=uDef.xy+(vUv-.5)*uDef.z; for(int i=0;i<3;i++){ vec4 b=uBow[i]; float e=length(wp-b.xy)-b.z-1.2; s.b+=uDt*b.w*(330.*sin(uTime*21.+float(i)))*exp(-e*e/2.2)*(1.-body); } s.b-=m.a*9.; s.b*=exp(-uDt*(.75+7.*body)); s.g+=s.b*uDt; s.g*=exp(-uDt*(.32+9.*body));
      s.g=clamp(s.g,-2.2,2.2);
      s.r+=s.g*uDt*.55;                                      // 波走過留下一圈圈沙稜
      float goal=mix(m.g*.75,-1.9,smoothstep(.15,.8,m.r)); float w=max(m.r,m.g*.8); s.r=mix(s.r,goal,w*(1.-exp(-uDt*7.)));
      s.r=mix(s.r,m.b*2.4,m.b*(1.-exp(-uDt*6.))); s.r-=m.a*2.6;
      s.r+=lap.r*min(.2,uDt*(.22+smoothstep(.35,1.2,abs(lap.r))*9.));   // 太陡的沙會自己塌
      s.r*=exp(-uDt*.038); s.a=max(max(body,m.b),s.a*exp(-uDt*.09)); s.a=max(s.a,m.a); s.a=max(s.a,min(.9,abs(s.g)*1.5));
      gl_FragColor=s; }`, { tPrev: { value: null }, tStamp: U.tStamp, uShift: { value: new T.Vector2() }, uTime: U.uTime, uDef: U.uDef, uBow: { value: DR.bows = [0, 1, 2].map(() => new T.Vector4()) }, uDt: { value: 1 / 60 } });
  let acc = 0;
  DR.stepSand = (dt, x, z, addBodies) => { // 以固定步長跑，畫面快慢都一樣
    acc = Math.min(acc + dt, 1 / 20);
    while (acc >= 1 / 60) {
      acc -= 1 / 60; n = 0;
      const c = U.uDef.value, nx = Math.round(x / TEX) * TEX, nz = Math.round(z / TEX) * TEX;
      simM.uniforms.uShift.value.set((nx - c.x) / SPAN, (nz - c.y) / SPAN); c.x = nx; c.y = nz;
      addBodies(); for (const l of later) DR.stamp(...l, 2); later.length = 0;
      stampG.instanceCount = n; sA.needsUpdate = sB.needsUpdate = true;
      renderer.info.render.frame++; renderer.setRenderTarget(S); renderer.setClearColor(0, 0); renderer.clear(); if (n) renderer.render(stampS, ortho);
      simM.uniforms.tPrev.value = A.texture; DR.blit(simM, B); [A, B] = [B, A]; U.tDef.value = A.texture;
    }
    renderer.setRenderTarget(null);
  };
  DR.clearSand = () => { for (const t of [A, B]) { renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); } renderer.setRenderTarget(null); };

  // ── 沙地網格：中央等距、外圍逐漸放大，跟著鏡頭走（對齊格點，不會游動）──
  const [HALF, CORE, CELL, GROW] = DR.low ? [112, 76, 1.2, 1.145] : [190, 130, 0.72, 1.085], line = [];
  for (let i = -HALF; i <= HALF; i++) { const a = Math.abs(i), e = Math.max(0, a - CORE); line.push(Math.sign(i) * (Math.min(a, CORE) * CELL + CELL * (Math.pow(GROW, e) - 1) / (GROW - 1))); }
  const M = line.length, gp = new Float32Array(M * M * 3), gi = [];
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const o = (j * M + i) * 3; gp[o] = line[i]; gp[o + 2] = line[j]; if (i && j) { const a = j * M + i, b = a - 1, c = a - M, d = c - 1; gi.push(d, b, c, c, b, a); } }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(gp, 3)); geo.setAttribute('normal', new T.BufferAttribute(new Float32Array(M * M * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); geo.setIndex(gi);
  const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + DR.SANDGLSL + 'varying vec3 vW;')
      .replace('#include <begin_vertex>', 'vec2 wp=position.xz+vec2(modelMatrix[3][0],modelMatrix[3][2]); vec3 transformed=vec3(position.x,duneH(wp)+defH(wp),position.z); vW=vec3(wp.x,transformed.y,wp.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + DR.SANDGLSL + `
      uniform sampler2D tSand,tNoise; uniform float uTime,uRadius; uniform vec2 uWind; uniform vec3 uSun; varying vec3 vW; float gSnow,gFresh,gAO;
      vec3 sandN(){ vec2 p=vW.xz; float dist=length(vW-cameraPosition); const float e=2.2;
        vec2 g=vec2(duneH(p+vec2(e,0.))-duneH(p-vec2(e,0.)),duneH(p+vec2(0.,e))-duneH(p-vec2(0.,e)))/(2.*e);
        float f=${TEX.toFixed(4)}; vec4 d=defAt(p); g+=vec2(defH(p+vec2(f,0.))-defH(p-vec2(f,0.)),defH(p+vec2(0.,f))-defH(p-vec2(0.,f)))/(2.*f)*1.35;
        gFresh=clamp(d.a,0.,1.); vec2 su=(p-uDef.xy)/uDef.z+.5; vec2 k=smoothstep(.5,.46,abs(su-.5)); vec4 st=texture2D(tStamp,su)*k.x*k.y; gAO=1.-.5*clamp(st.g*st.g,0.,1.);
        float nz=texture2D(tNoise,p/170.).r; vec2 a=texture2D(tSand,p/26.).xy*2.-1., b=texture2D(tSand,p.yx*vec2(1.,-1.)/61.+.37).yx*vec2(-1.,1.)*2.-vec2(-1.,1.);
        float calm=(1.-.85*gFresh)*smoothstep(260.,30.,dist)*smoothstep(.30,.56,nz); vec2 r=a*.55*calm*smoothstep(170.,25.,dist)+b*.13*(1.-gFresh)*smoothstep(420.,60.,dist);
        vec2 grain=(texture2D(tNoise,p*.31).ar-.5)*(.14+.34*gFresh)*smoothstep(70.,6.,dist)+(texture2D(tNoise,p*.083).rg-.5)*.7*gFresh*smoothstep(200.,30.,dist);
        return normalize(vec3(-g.x,1.,-g.y)+vec3(r.x,0.,r.y)+vec3(grain.x,0.,grain.y)); }`)
      .replace('#include <normal_fragment_maps>', 'vec3 wN=sandN(); normal=normalize((viewMatrix*vec4(wN,0.)).xyz);')
      .replace('#include <color_fragment>', `{ vec2 p=vW.xz; float a=texture2D(tNoise,p/230.).r,b=texture2D(tNoise,p/37.).g,c=texture2D(tNoise,p*.7).a,dist=length(vW-cameraPosition);
        vec3 col=mix(vec3(.56,.335,.165),vec3(.80,.545,.315),clamp(a*1.5-.25+(b-.5)*.5,0.,1.)); col*=.86+.28*mix(.5,c,smoothstep(90.,10.,dist));
        float fr=clamp(defAt(p).a,0.,1.); col=mix(col,vec3(.50,.29,.145)*(.8+.4*c),fr*.42);      // 剛翻出來的沙比較深
        vec2 q=vec2(dot(p,uWind),dot(p,vec2(-uWind.y,uWind.x))); float drift=texture2D(tNoise,vec2(q.x/85.-uTime*.16,q.y/21.)).r*texture2D(tNoise,vec2(q.x/190.-uTime*.05,q.y/140.)).g;
        col=mix(col,vec3(.83,.60,.375),smoothstep(.26,.42,drift)*.30);                              // 貼地的飛沙，同色系，不發白
        gSnow=smoothstep(uRadius-20.,uRadius+16.,length(p)+(b-.5)*34.); col=mix(col,vec3(.80,.85,.92),gSnow*.85); diffuseColor.rgb=col; }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO; reflectedLight.directDiffuse*=mix(1.,gAO,.35);')
      .replace('#include <emissivemap_fragment>', `{ vec3 v=normalize(cameraPosition-vW); vec2 g=floor(vW.xz*22.); float r=h21s(g); float d=length(vW-cameraPosition);
        float sp=step(.9965,r)*pow(max(0.,dot(normalize(wN+(vec3(h21s(g+3.),.5,h21s(g+9.))-.5)*1.3),normalize(v+uSun))),60.); totalEmissiveRadiance+=vec3(1.,.82,.55)*sp*2.2*smoothstep(45.,8.,d); }`)
      .replace('void main() {', 'float h21s(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }\nvoid main() {');
  };
  const ground = DR.ground = new T.Mesh(geo, mat); ground.frustumCulled = false; ground.receiveShadow = true;
  DR.placeGround = (x, z) => { const s = CELL * 8; ground.position.set(Math.round(x / s) * s, 0, Math.round(z / s) * s); };
})();
