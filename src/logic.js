// Desert Raider（Opus 5.6 版）規則層：不碰畫面，node 可直接測。座標是平面 x/z，高度 y 只有跳與潛會變。
(function (root) {
  'use strict';
  const CFG = {
    radius: 280, speed: 24, turn: 0.75, botSpeed: 0.85, foodDelay: 50,
    breath: 10, warn: 3, jumpTime: 2, jumpHeight: 15, clearY: 2.6, solidY: 12, ride: 13, ownNeck: 14,
    start: 7, win: 14, last: 3, segLen: 12, headExtra: 7, spacing: 1.2,
    bodyR: 5.8, headR: 5.8, mouth: 7, mouthR: 4.2, headZone: 14,
    immune: 2, grace: 10,
    shrinkEvery: 60, shrinkTime: 10, shrinkStep: 0.1, minRadius: 0.3, edge: 22,
    bots: 2, reach: 7,
  };
  const KINDS = {
    hopper: { name: '沙跳鼠', speed: 7, count: 3, y: 0, eatIn: 'surface' },
    ray: { name: '風鰩', speed: 9, count: 1, y: 8, eatIn: 'jump' },
    beetle: { name: '甲殼蟲', speed: 2, count: 2, y: -1.5, eatIn: 'dive' },
  };
  const NAMES = ['北風', '青蠍', '夜梟', '赤砂', '老鷹'];
  const TAU = Math.PI * 2;
  const { cos, sin, hypot, min, max, abs, sign, atan2, ceil, random } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));
  const between = (a, b) => a + random() * (b - a);
  const wrap = a => atan2(sin(a), cos(a));
  const inDisc = r => { const a = random() * TAU, d = Math.sqrt(random()) * r; return { x: cos(a) * d, z: sin(a) * d }; };
  const fullLength = segs => CFG.headExtra + CFG.segLen * segs;
  const TRAIL = ceil((fullLength(CFG.win) + 4) / CFG.spacing) + 1;

  function makeWorm(id, name, isPlayer, x, z, heading) {
    const trail = Array.from({ length: TRAIL }, (_, i) => ({ x: x - cos(heading) * i * CFG.spacing, z: z - sin(heading) * i * CFG.spacing, y: 0, under: false }));
    return {
      id, name, isPlayer, x, z, y: 0, heading, trail, state: 'surface', alive: true,
      segs: CFG.start, len: fullLength(CFG.start), turnInput: 0,
      jumpT: 0, diveT: 0, recover: 0, rising: false, covered: false,
      immune: 0, bounce: 0, bounceTo: 0, bounceRate: 0, respawn: 0,
      think: 0, mood: 0, hunting: false, bites: 0, gen: 0,
    };
  }

  function spawnCreature(kind, at) {
    const p = at || inDisc(CFG.radius * 0.9);
    return { kind, x: p.x, z: p.z, y: KINDS[kind].y, heading: random() * TAU, gone: 0 };
  }

  function radiusAt(t) {
    const minute = Math.floor(t / CFG.shrinkEvery), hold = CFG.shrinkEvery - CFG.shrinkTime;
    const k = clamp((t - minute * CFG.shrinkEvery - hold) / CFG.shrinkTime, 0, 1);
    return CFG.radius * max(CFG.minRadius, 1 - CFG.shrinkStep * (minute + k * k * (3 - 2 * k)));
  }

  function createWorld(opts = {}) {
    const bots = opts.bots ?? CFG.bots;
    const world = { worms: [makeWorm(0, '你', true, 0, 0, 0)], creatures: [], events: [], time: 0, winner: null, radius: CFG.radius };
    for (let i = 0; i < bots; i++) {
      const a = i / bots * TAU + 0.6;
      world.worms.push(makeWorm(i + 1, NAMES[i % NAMES.length], false, cos(a) * 140, sin(a) * 140, a + Math.PI / 2));
    }
    if (opts.creatures !== false) for (const kind in KINDS) for (let i = 0; i < KINDS[kind].count; i++) world.creatures.push(spawnCreature(kind));
    return world;
  }

  // ── 操作 ──
  function pressUp(w) {
    if (!w.alive) return false;
    if (w.state === 'surface') { w.state = 'jump'; w.jumpT = 0; return true; }
    if (w.state === 'dive') { w.rising = true; if (!w.covered) emerge(w); return true; }
    return false;
  }
  function pressDown(w) {
    if (!w.alive || w.state !== 'surface' || w.recover > 0) return false;
    w.state = 'dive'; w.diveT = 0; w.rising = w.covered = false; return true;
  }
  function emerge(w) { w.state = 'surface'; w.y = 0; w.rising = false; w.recover = max(0, w.diveT); w.diveT = 0; } // 潛多久就要換氣多久

  // ── 移動 ──
  function advance(w, dt) {
    const went = w.px0 === undefined ? 1 : hypot(w.x - w.px0, w.z - w.pz0) / (CFG.speed * dt), ease = clamp(went, 0.4, 1); w.px0 = w.x; w.pz0 = w.z;
    w.jam = w.state === 'surface' && went < 0.5 ? (w.jam || 0) + dt : max(0, (w.jam || 0) - dt * 2); if (w.jam > 0.7 + w.id * 0.15) { w.jam = 0; pressUp(w); } // 互相頂死：從對方身上翻過去
    // 頭被擋住時轉得慢，脖子才不會原地對折
    if (w.bounce > 0) {
      w.bounce -= dt;
      const d = wrap(w.bounceTo - w.heading);
      w.heading = wrap(w.heading + sign(d) * min(abs(d), (w.bounceRate || 2.6) * ease * dt));
    } else w.heading = wrap(w.heading + w.turnInput * CFG.turn * dt);
    const v = CFG.speed * (w.isPlayer ? 1 : CFG.botSpeed) * (w.pace || 1) * dt;
    w.x += cos(w.heading) * v; w.z += sin(w.heading) * v;
    if (w.state === 'jump') {
      w.jumpT += dt;
      const arc = sin(min(1, w.jumpT / CFG.jumpTime) * Math.PI) * CFG.jumpHeight, b = w.below;
      w.y = w.jumpT < CFG.jumpTime / 2 ? arc : max(arc, w.y - 22 * dt);
      if (b && w.jumpT > CFG.jumpTime / 2) { w.y = max(w.y, min(CFG.ride, w.y + 30 * dt)); w.x += b.nx * 9 * dt; w.z += b.nz * 9 * dt; }
      if (w.jumpT >= CFG.jumpTime && w.y <= 0.01 && !b) { w.state = 'surface'; w.y = 0; w.landed = (w.landed || 0) + 1; }
    } else if (w.state === 'dive') {
      w.diveT += dt; w.y = max(-3, w.y - 12 * dt);
      if (w.diveT >= CFG.breath) w.rising = true;
      if (w.rising && (!w.covered || w.diveT > CFG.breath + 3)) emerge(w); // 頭上壓著別人時先留在沙下
    } else w.recover = max(0, w.recover - dt);
    w.immune = max(0, w.immune - dt); w.calm = max(0, (w.calm || 0) - dt); // calm：剛撞開，這段時間不再算一次碰撞
    const goal = fullLength(w.segs);
    w.len += sign(goal - w.len) * min(abs(goal - w.len), 24 * dt);
    const t = w.trail;
    if (t.length > 60 && hypot(w.x - t[1].x, w.z - t[1].z) < CFG.spacing) t.shift(); // 頭被推回來時身體跟著縮，不留折角
    if (hypot(w.x - t[0].x, w.z - t[0].z) >= CFG.spacing) {
      t.unshift({ x: w.x, z: w.z, y: w.y, under: w.state === 'dive' });
      if (t.length > TRAIL) t.length = TRAIL;
    }
  }

  // ── 接觸：蟲頭與嘴是兩顆球，對方是一串球 ──
  const mouthOf = w => ({ x: w.x + cos(w.heading) * CFG.mouth, z: w.z + sin(w.heading) * CFG.mouth });
  const neckGap = (along, r) => min(r, 14 * sin(min(along / 14, Math.PI / 2))); // 離頭近的那段脖子本來就靠得近，容許的距離小一點
  function contact(world, w, solid, layer) { // layer：在空中或沙下時，只問同一層的身體
    const same = s => layer === 'dive' ? !!s.under : !s.under && s.y > 3 && abs(s.y - w.y) < 9;
    // solid：只問擋不擋得住（跳起的低處蟲身也算，自己轉回來的身體也算）
    const m = mouthOf(w), probes = [[w.x, w.z, CFG.headR], [m.x, m.z, CFG.mouthR]];
    let hit = null;
    for (const o of world.worms) {
      const own = o === w;
      if (!o.alive || (own ? !solid : (o.state === 'dive' && layer !== 'dive') || (!solid && o.state !== 'surface'))) continue;
      const n = min(o.trail.length, ceil(o.len / CFG.spacing)), top = solid ? CFG.solidY : CFG.clearY;
      const test = (s, along) => {
        for (const [px, pz, pr] of own && along < 26 ? probes.slice(0, 1) : probes) {
          const dx = px - s.x, dz = pz - s.z, r = own ? neckGap(along, CFG.bodyR + pr) : CFG.bodyR + pr, d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          const d = Math.sqrt(d2) || 1e-6;
          if (!hit || r - d > hit.depth) hit = { o, x: s.x, z: s.z, along, depth: r - d, nx: dx / d, nz: dz / d };
        }
      };
      if (!own && (layer ? o.state === layer && (layer === 'dive' || same(o)) : o.state === 'surface')) { test(mouthOf(o), 0); test(o, 0); }
      for (let i = own ? ceil(CFG.ownNeck / CFG.spacing) : 0; i < n; i++) { const s = o.trail[i]; if (layer ? same(s) : !s.under && s.y <= top) test(s, i * CFG.spacing); }
    }
    return hit;
  }

  function deflect(w, x, z) { // 沿接觸面反射
    const l = hypot(w.x - x, w.z - z) || 1, nx = (w.x - x) / l, nz = (w.z - z) / l;
    let dx = cos(w.heading), dz = sin(w.heading);
    const into = min(0, dx * nx + dz * nz);
    dx -= 2 * into * nx; dz -= 2 * into * nz;
    w.bounceTo = atan2(dz + nz * 0.5, dx + nx * 0.5); if (!w.isPlayer) { w.hunting = false; w.mood = between(3, 6); } // 電腦撞完先拉開，不黏著互咬
    w.bounceRate = 0; w.bounce = max(0.45, abs(wrap(w.bounceTo - w.heading)) / 2.6);
  }

  function say(world, type, w, more) { world.events.push(Object.assign({ type, who: w.id, t: world.time }, more)); }
  function grow(world, w) {
    if (++w.segs >= CFG.win && !world.winner) { world.winner = w; say(world, 'win', w, { text: `${w.name} 成為沙王` }); }
  }
  function bite(world, w, o, hit) {
    const fatal = o.segs <= CFG.last;
    if (!fatal) o.segs--;
    o.immune = CFG.immune; w.bites++;
    say(world, 'bite', w, { to: o.id, x: hit.x, z: hit.z, along: hit.along, text: `${w.name} 咬下 ${o.name} 一截` });
    grow(world, w);
    if (fatal) { o.alive = false; o.respawn = 5; say(world, 'out', o, { killed: o.id, text: `${o.name} 出局` }); }
  }

  function collide(world) {
    const hits = [];
    for (const w of world.worms) if (w.alive && w.state === 'surface' && w.bounce <= 0 && !(w.calm > 0)) { const h = contact(world, w); if (h) hits.push([w, h]); }
    for (const [w, h] of hits) {
      const o = h.o;
      if (!w.alive || !o.alive || w.bounce > 0) continue;
      if (h.along < CFG.headZone) {
        deflect(w, h.x, h.z); deflect(o, w.x, w.z);
        say(world, 'clash', w, { to: o.id, x: h.x, z: h.z, along: h.along, text: `${w.name} 與 ${o.name} 對撞` });
      } else if (o.immune <= 0) {
        deflect(w, h.x, h.z);
        if (!world.tutorial || w.isPlayer) bite(world, w, o, h);
      }
    }
    for (const w of world.worms) { // 蟲身是實體，任何時候都插不進去
      if (!w.alive) { w.wedged = 0; continue; }
      const h = contact(world, w, true, w.state === 'surface' ? null : w.state);
      if (h) { const push = min(h.depth, 0.9); w.x += h.nx * push; w.z += h.nz * push; }
      w.wedged = h && w.state === 'surface' && h.depth > 1.2 ? (w.wedged || 0) + 1 : 0;
      if (w.wedged > 8) { w.wedged = 0; pressUp(w); } // 四面被夾住、推不開：從上面翻出去
    }
  }

  // 快碰到自己的身體時順著它滑開。離得夠遠就完全不介入，操控不變
  function slideAlong(w, dt) {
    if (w.state === 'dive') return 0;
    const R = 13, hx = cos(w.heading), hz = sin(w.heading), n = min(w.trail.length, ceil(w.len / CFG.spacing)); let worst = 0, turn = 0;
    for (const reach of [0, CFG.mouth]) for (let i = ceil(CFG.ownNeck / CFG.spacing); i < n; i++) {
      const s = w.trail[i], dx = w.x + hx * reach - s.x, dz = w.z + hz * reach - s.z, d = hypot(dx, dz);
      if (d > 34 || s.under || s.y > CFG.solidY || (reach && i * CFG.spacing < 26) || (w.state === 'jump' && i * CFG.spacing > 26)) continue;
      const into = -(hx * dx + hz * dz) / (d || 1); if (into <= 0) continue;
      const need = neckGap(i * CFG.spacing, CFG.bodyR + CFG.headR) + 0.4 + R * (1 - Math.sqrt(1 - into * into)) - d;
      if (need > worst) { worst = need; turn = hx * dz - hz * dx > 0 ? 1 : -1; }
    }
    if (!worst) { w.slide = 0; return 0; }
    if (w.bounce > 0) { w.calm = max(w.calm || 0, w.bounce, 0.6); w.bounce = 0; } w.slide = w.slide || turn; // 選定一邊就滑到底，不左右抖
    w.heading = wrap(w.heading + w.slide * CFG.speed / R * min(1, 0.35 + worst / 3) * dt);
    return 1;
  }

  function stormWall(world, w) { // 以鏡射角度甩頭彈回
    const d = hypot(w.x, w.z);
    if (d < world.radius - CFG.edge) return;
    const out = atan2(w.z, w.x), going = w.bounce > 0 ? w.bounceTo : w.heading;
    if (cos(going - out) < 0) return;
    const off = wrap(w.heading - out);
    w.bounceTo = wrap(out + (off < 0 ? -1 : 1) * clamp(Math.PI - abs(off), 1.85, 2.44));
    w.bounceRate = 2.3; w.bounce = abs(wrap(w.bounceTo - w.heading)) / w.bounceRate + 0.05;
    if (w.isPlayer && !(world.time - w.edgeAt < 1.5) && (w.edgeAt = world.time)) say(world, 'edge', w, { text: '被暴風雪彈回來' });
  }

  // ── 動物 ──
  function edible(w, c) {
    const how = KINDS[c.kind].eatIn;
    if (how === 'jump') return w.state === 'jump' && abs(w.y - c.y) < 5;
    if (how === 'dive') return w.state === 'dive';
    return w.state === 'surface' || (w.state === 'jump' && w.y < CFG.clearY);
  }
  function feed(world) {
    for (const w of world.worms) {
      if (!w.alive || (world.tutorial && !w.isPlayer)) continue;
      for (const c of world.creatures) {
        if (c.gone > 0 || hypot(c.x - w.x, c.z - w.z) > CFG.reach || !edible(w, c)) continue;
        if (c.kind === 'beetle') w.diveT = max(0, w.diveT - 3); // 吃甲殼蟲補 3 秒氣
        say(world, 'eat', w, { eat: c.kind, x: c.x, z: c.z, y: c.y, text: `${w.name} 吃到${KINDS[c.kind].name}` });
        grow(world, w);
        Object.assign(c, spawnCreature(c.kind, inDisc(world.radius * 0.9)), { gone: CFG.foodDelay, still: false });
      }
    }
  }
  function roam(world, dt) {
    for (const c of world.creatures) {
      if (c.gone > 0) { c.gone -= dt; continue; }
      if (c.still) continue;
      let v = KINDS[c.kind].speed * dt;
      c.heading += between(-2, 2) * dt;
      if (hypot(c.x + cos(c.heading) * v, c.z + sin(c.heading) * v) > world.radius * 0.95) { c.heading = atan2(-c.z, -c.x) + between(-0.6, 0.6); v *= 2; }
      c.x += cos(c.heading) * v; c.z += sin(c.heading) * v;
      if (c.kind === 'ray') continue;
      const keep = CFG.bodyR + 2;
      for (const w of world.worms) { // 地上的動物會被蟲身推開
        if (!w.alive || w.state !== 'surface') continue;
        for (let i = ceil(CFG.headZone / CFG.spacing), n = min(w.trail.length, ceil(w.len / CFG.spacing)); i < n; i++) {
          const s = w.trail[i], dx = c.x - s.x, dz = c.z - s.z, d = hypot(dx, dz);
          if (s.under || s.y > CFG.clearY || d >= keep || d < 0.01) continue;
          c.x = s.x + dx / d * keep; c.z = s.z + dz / d * keep; c.heading = atan2(dz, dx);
        }
      }
    }
  }

  // ── 電腦 ──
  function botThink(world, w, dt) {
    w.think -= dt; w.mood -= dt;
    if (w.think > 0) return;
    w.think = 0.2;
    if (w.mood <= 0) { w.mood = between(4, 9); w.hunting = random() < 0.4; }
    let goal = null, best = Infinity, kind = null;
    const consider = (x, z, d, k) => { if (d < best) { best = d; goal = { x, z }; kind = k; } };
    if (w.hunting) for (const o of world.worms) {
      if (o === w || !o.alive || o.immune > 0 || o.state !== 'surface' || (o.isPlayer && world.time < CFG.grace)) continue;
      const s = o.trail[Math.floor(o.len * 0.45 / CFG.spacing)], d = s ? hypot(s.x - w.x, s.z - w.z) : Infinity;
      if (d < 110) consider(s.x, s.z, d, null);
    }
    if (!goal) for (const c of world.creatures) if (!(c.gone > 0)) consider(c.x, c.z, hypot(c.x - w.x, c.z - w.z) * (KINDS[c.kind].eatIn === 'surface' ? 1 : 1.6), c.kind);
    if (hypot(w.x, w.z) > world.radius - 50) { goal = { x: 0, z: 0 }; kind = null; }
    if (!goal) { w.turnInput = 0; return; }
    const d = hypot(goal.x - w.x, goal.z - w.z), off = wrap(atan2(goal.z - w.z, goal.x - w.x) - w.heading);
    w.turnInput = clamp(off * 2, -0.8, 0.8);
    if (kind === 'ray' && d < 16 && abs(off) < 0.3) pressUp(w);
    if (kind === 'beetle' && d < 14) pressDown(w);
    else if (w.state === 'dive' && (w.diveT > 3 || kind !== 'beetle')) pressUp(w);
  }

  function respawn(world, w) {
    const me = world.worms[0]; let p, tries = 0;
    do p = inDisc(world.radius * 0.8); while (hypot(p.x - me.x, p.z - me.z) < 120 && ++tries < 20);
    const { bites, gen } = w;
    Object.assign(w, makeWorm(w.id, w.name, w.isPlayer, p.x, p.z, atan2(-p.z, -p.x)), { bites, gen: gen + 1 });
  }

  function update(world, dt) {
    const me = world.worms[0];
    if (world.winner || (me.isPlayer && !me.alive && !world.spectate)) return;
    world.time += dt;
    world.radius = world.tutorial || world.noShrink ? CFG.radius : radiusAt(world.time);
    for (const w of world.worms) {
      if (!w.alive) { if (!w.isPlayer && (w.respawn -= dt) <= 0) respawn(world, w); continue; }
      if (!w.isPlayer && !world.tutorial) botThink(world, w, dt);
      stormWall(world, w);
      if (w.state === 'dive') w.covered = !!contact(world, w, true);
      w.below = w.state === 'jump' ? contact(world, w, true) : null;
      const sliding = slideAlong(w, dt), aim = w.heading;
      advance(w, dt); if (sliding) w.heading = aim;
    }
    collide(world); roam(world, dt); feed(world);
    if (world.events.length > 40) world.events.splice(0, world.events.length - 40);
  }

  const api = { CFG, KINDS, radiusAt, createWorld, update, pressUp, pressDown, respawn, fullLength, spawnCreature, makeWorm, length: w => w.len };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
})(typeof window !== 'undefined' ? window : globalThis);
