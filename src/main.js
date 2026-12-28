// 主迴圈：把規則世界接到畫面、鏡頭、聲音
(function () {
  'use strict';
  const T = THREE, G = window.Game, { V, clamp, mix, smooth, spring, q, store, camera, scene, renderer } = DR, U = DR.sandU, $ = id => document.getElementById(id);
  const ATTRACT = q.has('attract'), SHOT = q.has('shot'); if (ATTRACT) document.body.classList.add('attract'); if (SHOT) document.body.classList.add('shot');
  $('stage').appendChild(renderer.domElement);
  if (SHOT) { const s = Number(q.get('seed') || 3), r = DR.seeded(s); Math.random = r; }

  let world, lesson = null, views = [], riders = [], fauna = [], colors = [], look = Number(q.get('look') ?? store.get('worm') ?? 0) % 4 || 0, view = Number(q.get('view') || 0), hidden = false, seen = new WeakSet(), time = 0, slow = 0, shake = 0;
  const devils = [new DR.Devil(), new DR.Devil()]; let devilT = 14;
  const held = {}, CR = { yaw: 0, init: false, pos: V(), aim: V(), fov: 58 };

  function begin(withLesson) {
    if (lesson) lesson.close(); lesson = null; DR.hudReset(); world = G.createWorld(); seen = new WeakSet();
    if (ATTRACT) { world.noShrink = true; world.spectate = true; world.worms[0].isPlayer = false; world.worms[0].name = '赤沙'; }
    const rivals = [0, 1, 2, 3].filter(i => i !== look);
    world.worms.forEach((w, i) => { if (!views[i]) { views[i] = new DR.WormView(scene, i); riders[i] = new DR.Rider(scene, 0xffffff); } const l = i ? rivals[(i - 1) % 3] : look; views[i].reset(); views[i].ready = false; views[i].setLook(l); riders[i].reset(); riders[i].color(i ? LOOKS[l].cape : 0x9c1c14); colors[i] = i ? LOOKS[l].ui : '#ff5a3c'; });
    for (const f of fauna) if (f) scene.remove(f.g); fauna = world.creatures.map(c => new DR.Fauna[c.kind](scene));
    DR.clearSand(); CR.init = false; slow = 0;
    if (withLesson && !ATTRACT) lesson = new DR.Lesson(world, () => begin(false)); else if (!ATTRACT) DR.toast('第一關　沙海初獵', '#ffe9c8', 3);
  }

  // ── 操作 ──
  const setHidden = h => { hidden = h; document.body.classList.toggle('clean', h); };
  addEventListener('keydown', e => {
    if (ATTRACT || e.ctrlKey || e.metaKey || e.altKey) return; DR.sound.start(); if (e.code === 'KeyM' && !e.repeat) { location.href = 'index.html'; return; } if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (DR.picking) return DR.pickKey(e); if (DR.menu) DR.touch.closeMenu(); held[e.code] = true; if (e.repeat) return; const me = world.worms[0];
    switch (e.code) {
      case 'KeyW': case 'ArrowUp': case 'Space': G.pressUp(me); break; case 'KeyS': case 'ArrowDown': G.pressDown(me); break;
      case 'KeyC': view = (view + 1) % 4; CR.init = false; break; case 'KeyH': setHidden(!hidden); break; case 'KeyN': DR.toast(DR.sound.toggle() ? '靜音' : '聲音開啟', '#ffe9c8', 1); break;
      case 'KeyR': begin(false); break; case 'KeyT': begin(true); break; case 'KeyV': pick(); break; default: if (lesson) lesson.key(e.code);
    }
  });
  addEventListener('keyup', e => { held[e.code] = false; }); addEventListener('blur', () => { for (const k in held) held[k] = false; }); for (const k of ['pointerdown', 'pointerup', 'click']) addEventListener(k, () => { if (!ATTRACT) DR.sound.start(); });
  Object.assign(DR.touch.act, { up: () => G.pressUp(world.worms[0]), down: () => G.pressDown(world.worms[0]), view: () => { view = (view + 1) % 4; CR.init = false; }, restart: () => begin(false), lesson: () => begin(true), pick: () => pick(), home: () => { location.href = 'index.html'; }, sound: () => { const m = DR.sound.toggle(); document.querySelector('#menu [data-do=sound]').textContent = m ? '聲音：關' : '聲音：開'; } });
  $('tutor').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (b && lesson) lesson.key(b.dataset.key); });
  function pick(then) { const first = !!then; DR.openPick(look, i => { if (DR.touch.on && DR.low) DR.touch.full(); const changed = i !== look; look = i; if (first) then(); else if (changed || world.winner || !world.worms[0].alive) begin(!!lesson); }); }

  // ── 事件 → 效果 ──
  function onEvent(e) {
    const me = world.worms[0], w = world.worms[e.who], vw = views[e.who], d = Math.hypot((e.x ?? w.x) - camera.position.x, (e.z ?? w.z) - camera.position.z), mine = e.who === 0 || e.to === 0;
    if (e.type === 'bite' || e.type === 'eat') vw.chomp = 0;
    if (e.type === 'bite') { const o = views[e.to], ow = world.worms[e.to], i = clamp(Math.round(e.along / 1.2), 1, 140), a = o.p[i - 1], b = o.p[i + 1], side = Math.sign((b.x - a.x) * (o.p[i].z - w.z) - (b.z - a.z) * (o.p[i].x - w.x)) || 1; o.bitten(e.along, side); const y = o.p[i].y + 1; DR.burst(e.x, y, e.z, 26, 9, 0, 0, 3); DR.burst(e.x, y - 3, e.z, 16, 10); riders[e.to].jolt(1.6, side * 2.2); riders[e.who].jolt(1.8, 0); DR.sound.play('bite', mine ? 0 : d); if (mine) shake = Math.max(shake, 0.55); if (e.to === 0) DR.post.uHurt.value = 1; }
    if (e.type === 'eat') { DR.burst(e.x, DR.height(e.x, e.z) + (e.eat === 'ray' ? 9 : 1.5), e.z, 7, 5, 0, 0, 3); DR.sound.play('eat', mine ? 0 : d); }
    if (e.type === 'clash') { riders[e.who].jolt(2.2, 0.8); if (riders[e.to]) riders[e.to].jolt(2.2, -0.8); DR.burst(e.x, DR.height(e.x, e.z) + 4, e.z, 22, 11); DR.sound.play('clash', mine ? 0 : d); if (mine) shake = 0.7; }
    if (e.type === 'win' || e.type === 'out') DR.sound.play(e.type, 0);
    if (ATTRACT || !e.text) return; if (e.type === 'clash' && !mine) return; if (e.type === 'eat' && e.who) return;
    DR.toast(e.type === 'eat' ? `吃到${G.KINDS[e.eat].name}　+1 截` : e.type === 'bite' && !e.who ? `咬下${world.worms[e.to].name}一截　+1` : e.type === 'bite' && !e.to ? `被${w.name}咬掉一截　-1` : e.type === 'clash' ? '對撞' : e.text, e.to === 0 && e.type === 'bite' ? '#ff7a5c' : e.type === 'edge' ? '#dcebff' : e.who === 0 ? '#ffd36b' : '#ffe9c8');
  }

  // ── 沙塵：從蟲身兩側的沙線往外掀，不往嘴裡灌 ──
  const c1 = V(), c2 = V(), c3 = V(); const every = views.map(() => 0);
  function dustFrom(i, dt) {
    const v = views[i], w = world.worms[i]; if (!v.group.visible) return; const dist = Math.hypot(w.x - camera.position.x, w.z - camera.position.z); if (dist > 330) return; const rate = dist < 150 ? 1 : 0.45, n = Math.floor(w.len / 1.2);
    every[i] = (every[i] || 0) + dt * 60 * rate; while (every[i] >= 1) { every[i] -= 1;
      for (let k = 0; k < 5; k++) { // 前段掀得高，後段貼地
        const f = Math.random(), j = clamp(Math.floor(k < 3 ? 1 + f * 9 : 9 + f * f * (n - 10)), 1, 147), p = v.p[j], y = DR.height(p.x, p.z), h = p.y - y, r = v.radiusAt(j * 1.2); if (Math.abs(h) > r + 1.5) continue; const half = Math.sqrt(Math.max(4, r * r - h * h)), a = v.p[j - 1], b = v.p[j + 1]; c1.set(a.x - b.x, 0, a.z - b.z).normalize(); const s = Math.random() < 0.5 ? -1 : 1, nx = -c1.z * s, nz = c1.x * s, front = k < 3 ? 1 - f * 0.55 : 0.16, o = half + 0.6 + Math.random();
        DR.puff(p.x + nx * o, y + 0.5, p.z + nz * o, nx * 8.5 * front + c1.x * 5 * front, 4.6 * front + 0.5, nz * 8.5 * front + c1.z * 5 * front, 1.1 + 1.5 * Math.random(), 1.3 + 1.5 * Math.random(), 0, 0.15 + 0.32 * front, 2.4);
        if (k < 3) for (let m = 0; m < 3; m++) DR.puff(p.x + nx * o, y + 0.6, p.z + nz * o, nx * (5 + 8 * Math.random()) + c1.x * 8, 3 + 6.5 * Math.random(), nz * (5 + 8 * Math.random()) + c1.z * 8, 0.04 + 0.07 * Math.random(), 1.1, 1, 0.9);
        else if (Math.random() < 0.35) { const e = (Math.random() - 0.5) * 1.3; v.surface(j * 1.2, e, c3.set(0, 0.1, 0), c2); DR.puff(c2.x, c2.y, c2.z, nx * 2, -0.5, nz * 2, 0.04 + 0.05 * Math.random(), 1.4, 1, 0.8); } // 蟲背上抖落的沙
      } }
    // 進出沙面、落地
    const st = w.alive ? w.state : 'gone'; if (st !== v.prevState) { const y = DR.height(w.x, w.z), hx = Math.cos(w.heading), hz = Math.sin(w.heading);
      if (st === 'jump') { DR.burst(w.x, y, w.z, 34, 11, hx * 6, hz * 6); DR.crater(w.x, w.z, 7, 0.35); DR.sound.play('jump', i ? dist : 0); }
      else if (st === 'dive') { DR.burst(w.x + hx * 5, y, w.z + hz * 5, 34, 10, hx * 4, hz * 4); DR.crater(w.x + hx * 6, w.z + hz * 6, 8, 0.6); DR.sound.play('land', i ? dist : 40); }
      else if (v.prevState === 'jump') { DR.burst(w.x, y, w.z, 60, 15, hx * 5, hz * 5); DR.crater(w.x, w.z, 10, 1); riders[i].jolt(-1.6, 0); DR.sound.play('land', i ? dist : 0); shake = Math.max(shake, 0.6 * clamp(1 - dist / 120)); }
      else if (v.prevState === 'dive') { DR.burst(w.x, y, w.z, 40, 13, hx * 6, hz * 6); DR.crater(w.x, w.z, 7, 0.4); DR.sound.play('jump', i ? dist : 0); }
      v.prevState = st; }
  }
  let amb = 0; function ambient(dt) { // 風沙與近場細粒；靠近暴風雪會飄雪
    amb += dt * 60; const wx = U.uWind.value.x, wz = U.uWind.value.y, edge = smooth(70, 5, world.radius - Math.hypot(camera.position.x, camera.position.z)); while (amb >= 1) { amb -= 1; const a = Math.random() * 6.28, r = 12 + Math.random() * 70, x = camera.position.x + Math.cos(a) * r, z = camera.position.z + Math.sin(a) * r; if (Math.random() < 0.35) DR.puff(x, DR.height(x, z) + 0.6, z, wx * 7, 0.2, wz * 7, 2 + 3 * Math.random(), 2.5 + 2 * Math.random(), 0, 0.10, 1.8);
      DR.puff(x, DR.height(x, z) + 1 + Math.random() * 14, z, wx * 13 + (Math.random() - 0.5) * 3, 5, wz * 13, 0.025 + 0.03 * Math.random(), 1.6, 1, 0.55); for (let k = 0; k < edge * 6; k++) { const h = Math.random() * 6.28, d = 4 + Math.random() * 30; DR.puff(camera.position.x + Math.cos(h) * d, camera.position.y + Math.random() * 12 - 2, camera.position.z + Math.sin(h) * d, wx * 14, 5, wz * 14, 0.035 + 0.05 * Math.random(), 1.6, 2, 0.8); } }
  }

  // ── 鏡頭 ──
  const goal = V(), aim = V(), tmp = V(), upv = V(0, 1, 0);
  function clear(p) { // 鏡頭永遠在蟲身外、沙面上
    for (let it = 0; it < 3; it++) for (const v of views) { if (!v.group.visible) continue; for (let i = 0; i < v.p.length && i * 1.2 < v.w.len; i++) { const n = v.p[i], r = v.radiusAt(i * 1.2) + 3.3, d = p.distanceTo(n); if (d < r) { tmp.subVectors(p, n); tmp.y += 0.6; tmp.normalize(); p.copy(n).addScaledVector(tmp, r); } } }
    p.y = Math.max(p.y, DR.height(p.x, p.z) + 1.5); return p;
  }
  let att = { who: 0, t: 0, kind: 0 };
  function moveCamera(dt) {
    let who = 0, vw = view; if (ATTRACT) { att.t -= dt; const w = world.worms[att.who]; if (att.t <= 0 || !w.alive) { att.t = 8 + Math.random() * 3; let best = -1; world.worms.forEach((a, i) => { if (!a.alive) return; let s = Math.random() * 40; for (const b of world.worms) if (b !== a && b.alive) s += Math.max(0, 160 - Math.hypot(a.x - b.x, a.z - b.z)); if (s > best) { best = s; att.who = i; } }); att.kind = (att.kind + 1) % 3; att.side = Math.random() < 0.5 ? -1 : 1; CR.init = false; } who = att.who; }
    const w = world.worms[who], v = views[who], r = riders[who], P = v.p, k = CR.init ? 1 : 0; const dh = Math.atan2(Math.sin(w.heading - CR.yaw), Math.cos(w.heading - CR.yaw)); CR.yaw = k ? CR.yaw + dh * (1 - Math.exp(-dt * 2.6)) : w.heading;
    const fx = Math.cos(CR.yaw), fz = Math.sin(CR.yaw), sx = -fz, sz = fx, at = (o, i, f, u, s) => o.copy(P[i]).add(tmp.set(fx * f + sx * s, u, fz * f + sz * s)); let fov = 58, fast = 9;
    if (w.state === 'dive') spring(CR, 'dip', 1, 2.2, dt); else spring(CR, 'dip', 0, 2.2, dt); const base = mix(0, Math.max(0, DR.height(w.x, w.z) + 3 - P[8].y), clamp(CR.dip || 0));
    if (ATTRACT) { const s = att.side || 1; if (att.kind === 0) { at(goal, 4, 25, 4.5, s * 23); at(aim, 6, -6, 1.5, 0); fov = 50; } else if (att.kind === 1) { at(goal, 14, -16, 12, s * 11); at(aim, 4, 14, 0, -s * 3); fov = 54; } else { at(goal, 8, 34, 7, -s * 14); at(aim, 7, 0, 2, 0); fov = 46; } goal.y += base; aim.y += base * 0.6; fast = 5; }
    else if (vw === 0) { at(goal, 11, -20.5, 12.6 + base, 0); at(aim, 11, 22, 3.6 + base * 0.7, 0); fov = 60; }
    else if (vw === 1) { at(goal, 6, 27, 3.4 + base, 31); at(aim, 9, 0, 3.2 + base * 0.6, 0); fov = 50; }
    else if (vw === 2) { at(goal, 16, -34, 58 + base * 0.3, 0); at(aim, 6, 20, 0, 0); fov = 55; }
    else { fast = 40; fov = 72; }
    if (q.has('cam')) { const c = q.get('cam').split(',').map(Number); at(goal, c[6] || 4, c[0], c[1], c[2]); at(aim, c[6] || 4, c[3], c[4], c[5]); fov = c[7] || 45; fast = 60; }
    if (q.has('fix')) { const [kind, d, h, a, f] = q.get('fix').split(','), c = world.creatures.find(c => c.kind === kind), y = DR.height(c.x, c.z) + (kind === 'ray' ? 9.5 : 1.4), b = c.heading + Number(a); goal.set(c.x + Math.cos(b) * d, y + Number(h), c.z + Math.sin(b) * d); aim.set(c.x, y, c.z); fov = Number(f || 40); fast = 90; }
    const fp = !ATTRACT && vw === 3 && !q.has('cam'); r.firstPerson(fp); riders.forEach((o, i) => i !== who && o.firstPerson(false));
    if (fp) { goal.copy(r.eye).addScaledVector(r.headUp, 0.12); aim.copy(goal).addScaledVector(r.look, 10); aim.y -= 3.0; if (goal.y < DR.height(goal.x, goal.z) + 0.7) goal.y = DR.height(goal.x, goal.z) + 0.7; }
    const e = k ? 1 - Math.exp(-dt * fast) : 1; if (k && !fp) { const vx = Math.cos(w.heading) * 24 * (w.isPlayer ? 1 : 0.85) * dt, vz = Math.sin(w.heading) * 24 * (w.isPlayer ? 1 : 0.85) * dt; CR.pos.x += vx; CR.pos.z += vz; CR.aim.x += vx; CR.aim.z += vz; }
    CR.pos.lerp(goal, e); CR.aim.lerp(aim, e); CR.fov = mix(CR.fov, fov, k ? 1 - Math.exp(-dt * 4) : 1); CR.init = true; if (!fp) clear(CR.pos);
    shake *= Math.exp(-dt * 3.2); const S = shake * shake; camera.position.copy(CR.pos).add(tmp.set(DR.n3(time * 9, 0, 0), DR.n3(0, time * 9, 0), DR.n3(0, 0, time * 9)).multiplyScalar(S * (fp ? 0.5 : 2.0))); camera.up.copy(upv); if (fp) camera.up.lerp(r.headUp, 0.6); camera.lookAt(CR.aim); camera.fov = CR.fov; camera.near = fp ? 0.25 : 0.6; pnear(camera.near); camera.updateProjectionMatrix();
    DR.post.uCold.value = clamp((Math.hypot(camera.position.x, camera.position.z) - world.radius + 22) / 26);
  }
  const pnear = n => { DR.nearU && (DR.nearU.value.x = n); };

  // ── 一格 ──
  const nrm = V();
  function frame(dt) {
    const me = world.worms[0]; const paused = DR.picking || DR.menu;
    if (!paused) { time += dt; U.uTime.value = time; me.turnInput = me.isPlayer ? (held.KeyD || held.ArrowRight ? 1 : 0) - (held.KeyA || held.ArrowLeft ? 1 : 0) + DR.touch.turn : me.turnInput; if (DR.script) DR.script(world, time, held, G);
      const over = world.winner || (!me.alive && me.isPlayer); slow = over ? Math.min(1, slow + dt * 0.8) : 0; G.update(world, dt); if (ATTRACT && world.winner) { begin(false); return; } if (lesson) lesson.step(dt); if (over) { for (const w of world.worms) if (w.alive && slow < 1) glide(w, dt * (1 - slow)); }
      const wa = 0.7 + 0.9 * Math.sin(time * 0.031) + 0.5 * Math.sin(time * 0.083 + 1); U.uWind.value.set(Math.cos(wa), Math.sin(wa)); U.uRadius.value = world.radius; }
    const d = paused ? 0 : dt; for (const e of world.events) if (!seen.has(e)) { seen.add(e); onEvent(e); }
    views.forEach((v, i) => { const w = world.worms[i]; v.want = 0; if (w.alive && w.state === 'surface') { const mx = w.x + Math.cos(w.heading) * 13, mz = w.z + Math.sin(w.heading) * 13; for (const o of world.worms) if (o !== w && o.alive && o.state === 'surface') for (let j = 0; j < o.len / 1.2; j += 3) if (Math.hypot(o.trail[j].x - mx, o.trail[j].z - mz) < 13) { v.want = 1; break; } for (const c of world.creatures) if (!(c.gone > 0) && Math.hypot(c.x - mx, c.z - mz) < 12) v.want = 1; } if (w.state === 'jump') v.want = 1; v.update(w, d, time, views); });
    if (d) DR.squeeze(views, d);
    views.forEach((v, i) => riders[i].update(v, world.worms[i], d, time, U.uWind.value));
    DR.faunaTime.value = time; world.creatures.forEach((c, i) => { const f = fauna[i]; f.g.visible = !(c.gone > 0); if (!f.g.visible) { f.h = null; return; } const y = DR.height(c.x, c.z), e = 1.5; nrm.set(DR.height(c.x - e, c.z) - DR.height(c.x + e, c.z), 2 * e, DR.height(c.x, c.z - e) - DR.height(c.x, c.z + e)).normalize(); let avoid = 0; if (c.kind === 'ray') for (const v of views) if (v.group.visible) for (const p of v.p) if (Math.hypot(p.x - c.x, p.z - c.z) < 13) avoid = Math.max(avoid, p.y - y + 9.5); if (f.update(c, d, time, y, nrm, avoid)) DR.puff(c.x, y + 0.3, c.z, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, 0.7, 0.9, 0, 0.35); });
    if (d) { devilT -= d; if (devilT < 0) { devilT = 25 + Math.random() * 30; const f = devils.find(x => x.life <= 0); if (f) { const a = Math.random() * 6.28, r = Math.random() * world.radius * 0.7; f.start(Math.cos(a) * r, Math.sin(a) * r, 16 + Math.random() * 10); } } devils.forEach(x => x.step(d, time)); views.forEach((_, i) => dustFrom(i, d)); ambient(d); }
    moveCamera(Math.max(d, 1e-4)); const f = ATTRACT ? att.who : 0, w = world.worms[f]; DR.stepSand(d, w.x - Math.cos(w.heading) * 25, w.z - Math.sin(w.heading) * 25, () => views.forEach(v => v.stamp()));
    tmp.copy(camera.position).lerp(views[f].p[14], view === 2 ? 0.9 : 0.7); DR.aimSun(tmp); DR.placeGround(camera.position.x, camera.position.z); DR.post.uHurt.value *= Math.exp(-dt * 2.2);
    if (!ATTRACT) { DR.hud(world, colors, dt); DR.sound.update(1, me.state === 'dive', clamp(me.y / 12), 0.5 + 0.5 * Math.sin(time * 0.6)); }
  }
  function glide(w, dt) { const v = 24 * dt; w.x += Math.cos(w.heading) * v; w.z += Math.sin(w.heading) * v; if (Math.hypot(w.x, w.z) > world.radius - 24) w.heading += dt * 1.6; const t = w.trail; if (Math.hypot(w.x - t[0].x, w.z - t[0].z) >= 1.2) { t.unshift({ x: w.x, z: w.z, y: 0, under: false }); t.pop(); } } // 結束後慢慢滑停

  // ── 啟動與畫質 ──
  const low = DR.low; let scale = Number(q.get('scale')) || Math.min(devicePixelRatio || 1, ATTRACT ? 1 : low ? 1.5 : 1.25); const fit = () => { const s = DR.touch.fit(); DR.resize(s.w, s.h, scale); }; addEventListener('resize', fit); DR.touch.changed = fit; fit();
  if (low) { while (scale > 0.8 && innerWidth * innerHeight * scale * scale > 1.1e6) scale *= 0.94; fit(); renderer.shadowMap.autoUpdate = false; } // 平板畫面大，先壓總像素；影子隔格更新
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); const l = $('load'); l.textContent = '畫面中斷了，點一下重新載入'; l.classList.remove('off'); l.onclick = () => location.reload(); });
  window.DRTEST = { frame, get scale() { return scale; }, get view() { return view; }, begin: l => begin(l), get world() { return world; }, views, riders, get colors() { return colors; }, G, render: () => { renderer.info.reset(); DR.render(); return renderer.info.render; }, setView: v => { view = v; CR.init = false; }, held, sync: () => { const g = renderer.getContext(), b = new Uint8Array(4); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, b); } };
  begin(!SHOT && !ATTRACT && (q.has('tutor') || (!q.has('pick') && !store.get('lesson'))));
  if (SHOT) { window.READY = true; return; }
  const needPick = !ATTRACT && (q.has('pick') || store.get('worm') === null) && !q.has('look');
  let last = 0, avg = 0, n = low ? -90 : 0, tick = 0; const tried = [], floor = low ? 0.75 : 0.6;
  const loop = now => {
    requestAnimationFrame(loop); if (document.hidden) { last = now; return; } const raw = Math.min(0.1, (now - last) / 1000 || 0.016); last = now; const sub = raw > 0.034 ? 2 : 1; for (let i = 0; i < sub; i++) frame(Math.min(0.034, raw / sub)); if (low) renderer.shadowMap.needsUpdate = !(tick++ & 1); renderer.info.reset(); DR.render();
    if (++n > 0) avg += raw; if (n === 90) { const ms = avg / 90 * 1000; // 跑不動就自動降解析度；降了兩次都沒變快，表示是省電模式鎖住幀數，還原後不再動
      if (tried.length === 2 && ms > tried[0].ms * 0.92) { scale = tried[0].scale; tried.push(0); fit(); } else if (ms > 24 && scale > floor && tried[2] !== 0) { tried.push({ ms, scale }); scale = Math.max(floor, scale * 0.85); fit(); } avg = n = 0; }
  };
  requestAnimationFrame(t => { last = t; frame(0.016); DR.render(); $('load').classList.add('off'); if (ATTRACT && parent !== window) parent.postMessage('attract-ready', '*'); if (needPick) pick(() => begin(q.has('pick') ? !store.get('lesson') : true)); requestAnimationFrame(loop); });
})();
