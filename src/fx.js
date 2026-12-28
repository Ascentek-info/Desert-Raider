// 光、天空、暴風雪（有厚度的體積）、沙塵粒子、後製
(function () {
  'use strict';
  const T = THREE, { V, clamp, renderer } = DR, U = DR.sandU;
  const SUN = DR.SUN = V(0.60, 0.34, -0.72).normalize(); U.uSun.value.copy(SUN);
  const scene = DR.scene = new T.Scene(), dust = new T.Scene(), camera = DR.camera = new T.PerspectiveCamera(58, 1, 0.25, 2600);
  const low = DR.low, SM = low ? 1536 : 3072;
  const sun = new T.DirectionalLight(new T.Color().setRGB(1, 0.80, 0.56), 1.42 * Math.PI / 1.4); sun.castShadow = true; sun.shadow.mapSize.set(SM, SM); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; sun.shadow.radius = 2.2;
  const sc = sun.shadow.camera; sc.left = sc.bottom = -92; sc.right = sc.top = 92; sc.near = 10; sc.far = 420; scene.add(sun, sun.target);
  scene.add(new T.HemisphereLight(new T.Color().setRGB(0.52, 0.62, 0.80), new T.Color().setRGB(0.60, 0.38, 0.20), 0.62));
  const lx = V(0, 1, 0).cross(SUN).normalize(), ly = V().crossVectors(SUN, lx);
  DR.aimSun = c => { const s = 184 / SM, a = Math.round(c.dot(lx) / s) * s, b = Math.round(c.dot(ly) / s) * s, d = c.dot(SUN); sun.target.position.set(0, 0, 0).addScaledVector(lx, a).addScaledVector(ly, b).addScaledVector(SUN, d); sun.position.copy(sun.target.position).addScaledVector(SUN, 210); };
  scene.add(DR.ground);

  // ── 大氣：用深度還原位置，遠處沙霧＋暴風雪牆逐步累積 ──
  const HALF = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
  let W = 2, H = 2, rtMain, rtAir, mips = [], rtRay;
  const air = { tC: { value: null }, tD: { value: null }, uIP: { value: new T.Matrix4() }, uCW: { value: new T.Matrix4() }, uCam: { value: V() }, uSun: { value: SUN }, tNoise: { value: DR.tex.noise }, uTime: U.uTime, uRadius: U.uRadius, uWind: U.uWind, uSand: { value: 0 } };
  const airM = DR.pass(`varying vec2 vUv; uniform sampler2D tC,tD,tNoise; uniform mat4 uIP,uCW; uniform vec3 uCam,uSun; uniform float uTime,uRadius,uSand; uniform vec2 uWind;
    vec3 sky(vec3 d){ float y=max(d.y,0.),s=max(0.,dot(d,uSun)); vec3 c=mix(vec3(.80,.585,.385),vec3(.42,.47,.50),smoothstep(0.,.24,y)); c=mix(c,vec3(.13,.225,.36),smoothstep(.12,.85,y));
      c+=vec3(1.,.62,.28)*(pow(s,7.)*.42+pow(s,60.)*.7)+vec3(1.,.83,.58)*smoothstep(.99935,.9997,s)*26.;
      vec2 p=d.xz/(y+.13); float n=texture2D(tNoise,p*vec2(.055,.10)+uTime*.0009).r,m=texture2D(tNoise,p*vec2(.16,.34)+n*.22+uTime*.0014).g; float cl=smoothstep(.46,.78,n*.62+m*.44)*smoothstep(.015,.20,y); c=mix(c,vec3(.92,.74,.56)*(.72+.75*pow(s,4.)),cl*.62); return c; }
    vec4 storm(vec3 o,vec3 d,float far,float jit){ float l=length(d.xz); if(l<1e-4) return vec4(0.); vec2 k=d.xz/l; float b=dot(o.xz,k),c=dot(o.xz,o.xz)-uRadius*uRadius,q=b*b-c; float t0=c>0.?0.:(-b+sqrt(max(q,0.)))/l; if(t0>far) return vec4(0.);
      vec4 a=vec4(0.); float st=${low ? '17.' : '11.'}; for(int i=0;i<${low ? 8 : 13};i++){ float t=t0+(float(i)+jit)*st/l; if(t>far) break; vec3 p=o+d*t; float r=length(p.xz),an=atan(p.z,p.x)/6.2831853; if(p.y>150.) break;
        float sw=uTime*.021; vec4 n=textureLod(tNoise,vec2(an*7.-sw-r*.0018,p.y*.0052-an*3.+uTime*.008+r*.0011),0.),m=textureLod(tNoise,vec2(an*19.-sw*4.2+n.g*.12,p.y*.0125+an*4.+n.r*.16-uTime*.02),0.); float top=48.+80.*textureLod(tNoise,vec2(an*5.-sw*.8,.31),2.).r;
        float rho=smoothstep(-2.,34.,r-uRadius+n.r*34.-20.)*smoothstep(top,top*.18,p.y+(m.r-.5)*46.)*(.18+1.25*smoothstep(.32,.70,n.r*.62+m.r*.42)); float al=1.-exp(-rho*st*.085);
        float lit=.55+.45*dot(normalize(vec3(p.x,0.,p.z)),-uSun)*.5+.35*clamp(p.y/top,0.,1.); vec3 col=mix(vec3(.40,.45,.53),vec3(.90,.92,.95),clamp(lit*.72+(m.g-.42)*1.1+(n.g-.45)*.6,0.,1.)); col+=vec3(.55,.34,.16)*pow(max(0.,dot(d,uSun)),5.)*.7;
        a.rgb+=(1.-a.a)*al*col; a.a+=(1.-a.a)*al; if(a.a>.985) break; } return a; }
    void main(){ float z=texture2D(tD,vUv).r; vec4 v=uIP*vec4(vUv*2.-1.,z*2.-1.,1.); vec3 p=(uCW*vec4(v.xyz/v.w,1.)).xyz,d=p-uCam; float far=length(d); d/=far; bool bg=z>=.99999; vec3 c=bg?sky(d):texture2D(tC,vUv).rgb; if(bg) far=1e5;
      float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      float s=max(0.,dot(d,uSun)); vec3 haze=mix(vec3(.70,.505,.335),vec3(1.12,.76,.44),pow(s,6.)); float T=min(far,1500.),hd=.028,e=d.y*T*hd,od=.0021*exp(-max(uCam.y,0.)*hd)*T*(abs(e)<1e-3?1.:(1.-exp(-e))/e); if(!bg) c=mix(c,haze,1.-exp(-od*1.0)); else c=mix(c,haze,(1.-exp(-od*.35)));
      vec4 w=storm(uCam,d,far,jit); c=c*(1.-w.a)+w.rgb;
      gl_FragColor=vec4(max(c,0.),1.); }`, air);

  // ── 粒子：位置全由顯示卡依出生時間推算，JS 只負責撒 ──
  const N = 9000, g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = ['a', 'b', 'c'].map(k => { const x = new T.InstancedBufferAttribute(new Float32Array(N * 4).fill(-99), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, x); return x; }); g.instanceCount = N;
  // a=位置,出生 b=速度,壽命 c=大小,長大,種類(0 塵 1 沙粒 2 雪 3 血),透明度
  const pu = Object.assign({}, U, { tD: { value: null }, uRes: { value: new T.Vector2() }, uNF: { value: new T.Vector2(0.25, 2600) } });
  const pm = new T.ShaderMaterial({ uniforms: pu, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: DR.SANDGLSL + `attribute vec4 a,b,c; uniform float uTime; uniform vec2 uWind; uniform vec3 uSun; varying vec2 q; varying vec4 k; varying float vz,vl,vs; 
      void main(){ float t=uTime-a.w,l=t/b.w; if(t<0.||l>1.){ gl_Position=vec4(2.,2.,2.,1.); return; } float ty=c.z; bool grain=ty>.5; float dr=grain?.35:1.5; vec3 v=b.xyz,p=a.xyz+v*(1.-exp(-dr*t))/dr; vec2 w=uWind*(grain?3.:5.)*t*(grain?1.:min(1.,t)); p.xz+=w; p.y+=grain?-7.5*t*t:(.9*t-.5*t*t*.25);
        float gy=duneH(p.xz)+defH(p.xz); float sz=c.x*(grain?1.:(1.+c.y*sqrt(l))); if(grain&&p.y<gy-.2){ gl_Position=vec4(2.,2.,2.,1.); return; } if(!grain) p.y=max(p.y,gy+sz*.18);
        vec4 mv=viewMatrix*vec4(p,1.); float near=smoothstep(2.,11.,-mv.z); vec2 o=position.xy*sz; if(grain){ vec3 vv=(viewMatrix*vec4(v*exp(-dr*t)-vec3(0.,15.*t,0.),0.)).xyz; vec2 dir=normalize(vv.xy+1e-4); o=dir*position.y*sz*(1.+length(vv.xy)*.045)+vec2(-dir.y,dir.x)*position.x*sz; } else { float an=a.w*37.+t*.35*(fract(a.w*91.)-.5); o=mat2(cos(an),sin(an),-sin(an),cos(an))*o; }
        mv.xy+=o; gl_Position=projectionMatrix*mv; vz=-mv.z; q=position.xy; k=vec4(l,ty,c.w*(grain?1.:near),fract(a.w*13.7)); vs=sz; vec3 vd=normalize(p-cameraPosition); vl=pow(max(0.,dot(vd,uSun)),4.); }`,
    fragmentShader: `varying vec2 q; varying vec4 k; varying float vz,vl,vs; uniform sampler2D tD,tNoise; uniform vec2 uRes,uNF; 
      void main(){ float z=texture2D(tD,gl_FragCoord.xy/uRes).r; float sd=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); float d=length(q); if(d>1.) discard; float al; vec3 col;
        if(k.y<.5){ vec2 u=q*.13+k.w*vec2(7.,3.); float n=texture2D(tNoise,u+k.x*.05).r*.65+texture2D(tNoise,u*2.7-k.x*.08).g*.5; al=smoothstep(1.,.15,d+(n-.5)*.95)*smoothstep(.18+k.x*.42,.62+k.x*.32,n+.18*(1.-d)); al*=smoothstep(0.,.07,k.x)*pow(1.-k.x,1.35)*k.z*clamp((sd-vz)/(vs*.55),0.,1.);
          float lit=clamp(.55+.42*q.y+(n-.5)*1.1,0.,1.4); col=mix(vec3(.40,.255,.15),vec3(.90,.645,.41),lit)+vec3(1.,.62,.28)*vl*.85; }
        else { if(vz>sd+.05) discard; al=smoothstep(1.,.35,d)*k.z*smoothstep(1.,.75,k.x); col=k.y<1.5?mix(vec3(.55,.35,.19),vec3(.95,.68,.42),k.w)*(1.+vl):k.y<2.5?vec3(.90,.94,1.):vec3(.16,.008,.005); }
        float hz=1.-exp(-vz*.0021); col=mix(col,vec3(.70,.505,.335),hz); gl_FragColor=vec4(col*al,al); }` });
  const pts = new T.Mesh(g, pm); pts.frustumCulled = false; dust.add(pts);
  let head = 0, dirtyLo = Infinity, dirtyHi = -1;
  const r = (a = 1) => (Math.random() * 2 - 1) * a;
  DR.puff = (x, y, z, vx, vy, vz, size, life, kind = 0, alpha = 0.5, grow = 1.6) => { const i = head; head = (head + 1) % N; at[0].setXYZW(i, x, y, z, U.uTime.value - Math.random() * 0.016); at[1].setXYZW(i, vx, vy, vz, life); at[2].setXYZW(i, size, grow, kind, alpha); dirtyLo = Math.min(dirtyLo, i); dirtyHi = Math.max(dirtyHi, i); };
  DR.burst = (x, y, z, n, power, dx = 0, dz = 0, kind = 0) => { // 往四面噴
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = power * (0.4 + 0.8 * Math.random()), c = Math.cos(a), d = Math.sin(a); if (!kind) DR.puff(x + c * 3.5, y + Math.random() * 1.5, z + d * 3.5, c * s + dx, power * (0.25 + Math.random() * 0.75), d * s + dz, 1.8 + Math.random() * 2.4, 1.5 + Math.random() * 1.6, 0, 0.55, 2.2); const e = kind || 1; for (let j = 0; j < (kind ? 2 : 4); j++) { const h = Math.random() * 6.283, w = power * (0.3 + Math.random()); DR.puff(x + Math.cos(h) * 3 * Math.random(), y + r(1.2), z + Math.sin(h) * 3 * Math.random(), Math.cos(h) * w * 0.7 + dx, power * (0.4 + Math.random() * 1.1), Math.sin(h) * w * 0.7 + dz, 0.05 + Math.random() * 0.09, 1.2 + Math.random() * 1.2, e, 0.95); } }
  };
  DR.flushDust = () => { if (dirtyHi < 0) return; for (const x of at) { x.updateRange.offset = dirtyLo * 4; x.updateRange.count = (dirtyHi - dirtyLo + 1) * 4; x.needsUpdate = true; } dirtyLo = Infinity; dirtyHi = -1; };

  // ── 沙捲風：沙粒沿歪扭的漏斗盤旋 ──
  const dv = new T.InstancedBufferGeometry(); dv.setAttribute('position', g.attributes.position); dv.setIndex(g.index); dv.setAttribute('s', new T.InstancedBufferAttribute(Float32Array.from({ length: 420 * 4 }, Math.random), 4)); dv.instanceCount = 420;
  DR.Devil = class { constructor() { this.u = Object.assign({}, pu, { uP: { value: new T.Vector4(0, 0, 0, 0) } }); const m = pm.clone(); m.uniforms = this.u; m.vertexShader = DR.SANDGLSL + `attribute vec4 s; uniform vec4 uP; uniform float uTime; uniform vec3 uSun; varying vec2 q; varying vec4 k; varying float vz,vl,vs; void main(){ float h=fract(s.x+uTime*(.07+.09*s.y)); float H=h*h*34.; float an=s.z*6.283+uTime*(5.5-3.2*h); float R=(1.1+5.2*pow(h,1.25))*(.75+.4*s.w)+smoothstep(.10,0.,h)*3.5*s.y; vec2 bend=vec2(sin(uTime*.7+h*3.4),cos(uTime*.55+h*2.7))*h*4.2; vec3 p=vec3(uP.x+bend.x+cos(an)*R,0.,uP.y+bend.y+sin(an)*R); p.y=duneH(uP.xy)+H; float sz=(1.0+2.6*h)*(.7+.6*s.w); vec4 mv=viewMatrix*vec4(p,1.); mv.xy+=position.xy*sz*vec2(1.3,.8); gl_Position=uP.w<.01?vec4(2.):projectionMatrix*mv; vz=-mv.z; vs=sz; q=position.xy; k=vec4(.18+.45*h,0.,uP.w*(.42-.22*h)*smoothstep(4.,14.,vz),s.y); vl=pow(max(0.,dot(normalize(p-cameraPosition),uSun)),4.); }`; this.mesh = new T.Mesh(dv, m); this.mesh.frustumCulled = false; dust.add(this.mesh); this.life = 0; }
    start(x, z, life) { this.x = x; this.z = z; this.life = this.full = life; this.a = Math.random() * 6.28; }
    step(dt, time) { if (this.life <= 0) { this.mesh.visible = false; return; } this.life -= dt; this.mesh.visible = true; this.a += r(1.5) * dt; this.x += (Math.cos(this.a) * 4 + U.uWind.value.x * 3) * dt; this.z += (Math.sin(this.a) * 4 + U.uWind.value.y * 3) * dt; this.u.uP.value.set(this.x, this.z, 0, clamp(Math.min(this.life, this.full - this.life) / 3)); }
  };

  // ── 後製 ──
  const down = DR.pass('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; if(first>.5){ c=min(c,vec3(9.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.95,1.9,l); } return c; } void main(){ gl_FragColor=vec4(s(vec2(0))*.25+(s(vec2(-1))+s(vec2(1))+s(vec2(-1,1))+s(vec2(1,-1)))*.125+(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,2))+s(vec2(0,-2)))*.0625,1.); }', { t: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } });
  const upM = DR.pass('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++) c+=texture2D(t,vUv+vec2(i,j)*px).rgb*(i==0?2.:1.)*(j==0?2.:1.); gl_FragColor=vec4(c/16.*.85,1.); }', { t: { value: null }, px: { value: new T.Vector2() } }, { blending: T.AdditiveBlending, transparent: true });
  const rayM = DR.pass(`varying vec2 vUv; uniform sampler2D t,tD; uniform vec2 uS; void main(){ vec2 d=(uS-vUv)*.72/${low ? 14 : 30}.; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 a=vec3(0.); float w=1.; vec2 u=vUv+d*j; for(int i=0;i<${low ? 14 : 30};i++){ float z=texture2D(tD,u).r; if(z>.99999) a+=min(texture2D(t,u).rgb,vec3(2.5))*w*smoothstep(.55,0.,distance(u,uS)); w*=${low ? '.906' : '.955'}; u+=d; } gl_FragColor=vec4(a/${low ? 14 : 30}.,1.); }`, { t: { value: null }, tD: { value: null }, uS: { value: new T.Vector2() } });
  const fin = DR.pass(`varying vec2 vUv; uniform sampler2D t,tB,tR; uniform float uRay,uTime,uHurt,uCold,uFade; uniform vec2 uRes;
    vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
    void main(){ vec2 c=vUv-.5; float r2=dot(c,c); vec2 ca=c*r2*.006; vec3 x=vec3(texture2D(t,vUv+ca).r,texture2D(t,vUv).g,texture2D(t,vUv-ca).b);
      vec3 blur=(texture2D(t,vUv+vec2(.7,0)/uRes).rgb+texture2D(t,vUv-vec2(.7,0)/uRes).rgb+texture2D(t,vUv+vec2(0,.7)/uRes).rgb+texture2D(t,vUv-vec2(0,.7)/uRes).rgb)*.25; x=max(vec3(0.),x+(x-blur)*.35);
      x+=texture2D(tB,vUv).rgb*.16+texture2D(tR,vUv).rgb*uRay*vec3(1.,.80,.55); x*=1.22; x*=1.-r2*.85; x=mix(x,x*vec3(1.25,.55,.45)+vec3(.05,0.,0.),uHurt*smoothstep(.05,.5,r2)); x=mix(x,vec3(.78,.86,.98),uCold*smoothstep(.12,.55,r2)*.6);
      x=aces(x*1.08); float l=dot(x,vec3(.2126,.7152,.0722)); x=mix(vec3(l),x,1.04); x=mix(x,x*x*(3.-2.*x),.22); x=mix(12.92*x,1.055*pow(max(x,1e-5),vec3(1./2.4))-.055,step(.0031308,x)); x+=(h21(gl_FragCoord.xy+fract(uTime)*311.)-.5)*.020; gl_FragColor=vec4(x*uFade,1.); }`,
    { t: { value: null }, tB: { value: null }, tR: { value: null }, uRay: { value: 0 }, uTime: U.uTime, uHurt: { value: 0 }, uCold: { value: 0 }, uFade: { value: 1 }, uRes: { value: new T.Vector2() } });
  DR.post = fin.uniforms; DR.nearU = pu.uNF;
  DR.resize = (w, h, scale) => {
    renderer.setPixelRatio(1); renderer.setSize(w, h); const c = renderer.domElement; W = Math.max(2, Math.round(w * scale)); H = Math.max(2, Math.round(h * scale)); renderer.setSize(W, H, false); c.style.width = w + 'px'; c.style.height = h + 'px'; camera.aspect = w / h;
    for (const t of [rtMain, rtAir, rtRay, ...mips]) if (t) t.dispose();
    rtMain = new T.WebGLRenderTarget(W, H, { ...HALF, samples: low ? 0 : 4, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) }); rtAir = new T.WebGLRenderTarget(W, H, { ...HALF, depthBuffer: false }); rtRay = new T.WebGLRenderTarget(W >> 2, H >> 2, { ...HALF, depthBuffer: false });
    mips = []; for (let i = 1; i < 7; i++) mips.push(new T.WebGLRenderTarget(Math.max(1, W >> i), Math.max(1, H >> i), { ...HALF, depthBuffer: false })); pu.uRes.value.set(W, H); fin.uniforms.uRes.value.set(W, H);
  };
  const s4 = V();
  DR.render = target => {
    camera.updateMatrixWorld(); renderer.setRenderTarget(rtMain); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, camera);
    air.tC.value = rtMain.texture; air.tD.value = pu.tD.value = rtMain.depthTexture; air.uIP.value.copy(camera.projectionMatrixInverse); air.uCW.value.copy(camera.matrixWorld); air.uCam.value.copy(camera.position); DR.blit(airM, rtAir);
    DR.flushDust(); renderer.setRenderTarget(rtAir); renderer.render(dust, camera);
    let src = rtAir; mips.forEach((m, i) => { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; DR.blit(down, m); src = m; });
    for (let i = mips.length - 1; i > 0; i--) { upM.uniforms.t.value = mips[i].texture; upM.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); DR.blit(upM, mips[i - 1]); }
    s4.copy(camera.position).addScaledVector(SUN, 1000).project(camera); const face = camera.getWorldDirection(V()).dot(SUN), k = clamp((face - 0.35) * 2.2) * clamp(1.6 - Math.hypot(s4.x, s4.y) * 0.75); fin.uniforms.uRay.value = k * 0.32; if (k > 0.01) { rayM.uniforms.t.value = rtAir.texture; rayM.uniforms.tD.value = rtMain.depthTexture; rayM.uniforms.uS.value.set(s4.x * 0.5 + 0.5, s4.y * 0.5 + 0.5); DR.blit(rayM, rtRay); }
    fin.uniforms.t.value = rtAir.texture; fin.uniforms.tB.value = mips[0].texture; fin.uniforms.tR.value = rtRay.texture; DR.blit(fin, target || null);
  };
})();
