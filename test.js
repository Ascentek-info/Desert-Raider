// 規則測試：node test.js
const assert = require('assert');
const G = require('./src/logic.js');
const C = G.CFG;
const step = (w, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) G.update(w, 1 / 60); };
const empty = bots => G.createWorld({ bots, creatures: false });

let w = empty(0), p = w.worms[0];
assert.strictEqual(p.segs, 7, '開局 7 截');
assert(G.pressDown(p)); step(w, 9.9); assert.strictEqual(p.state, 'dive');
step(w, 0.2); assert.strictEqual(p.state, 'surface', '閉氣 10 秒後要浮出');
assert(!G.pressDown(p), '換氣中不能再潛'); step(w, 10.1); assert(G.pressDown(p));
step(w, 2); assert(G.pressUp(p)); assert.strictEqual(p.state, 'surface', '潛沙按上 = 浮出');
p.recover = 0;
assert(G.pressUp(p)); assert.strictEqual(p.state, 'jump', '沙面按上 = 跳'); step(w, 2.1); assert.strictEqual(p.state, 'surface');

// 玩家從原點往 +x 走，前方橫著一條靜止的對手（along = 撞到處離對手蟲頭多遠）
function wall(along) {
  const w = empty(1), p = w.worms[0], o = w.worms[1];
  Object.assign(o, G.makeWorm(1, '靶', false, 14, along, Math.PI / 2), { think: 1e9 });
  w.stayStill = o;
  return { w, p, o };
}
function run(t, sec) {
  for (let i = 0; i < sec * 60; i++) {
    const o = t.o, keep = { x: o.x, z: o.z, trail: o.trail.slice(), heading: o.heading, bounce: o.bounce };
    G.update(t.w, 1 / 60);
    if (o.alive) Object.assign(o, keep, { bounce: 0 });
  }
}
let t = wall(40); run(t, 1.5);
assert.deepStrictEqual([t.p.segs, t.o.segs], [8, 6], '撞側邊：我長一截、對方少一截');
assert(t.p.alive && t.o.alive, '咬一次不會死');
assert(t.o.immune > 0, '被咬後有保護');

// 蟲身是實體：保護中不扣截，但也穿不過去
t = wall(40); t.o.immune = 99;
for (let i = 0, keep; i < 90; i++) {
  keep = { x: t.o.x, z: t.o.z, trail: t.o.trail.slice(), heading: t.o.heading, immune: 99, bounce: 0 };
  G.update(t.w, 1 / 60); Object.assign(t.o, keep);
  const gap = Math.min(...t.o.trail.slice(0, Math.ceil(t.o.len / C.spacing)).map(s => Math.hypot(t.p.x - s.x, t.p.z - s.z)));
  assert(t.p.state === 'jump' || gap > C.bodyR + C.headR - 0.6, '蟲頭不能陷進別人身體：' + gap.toFixed(2));
}
assert.strictEqual(t.p.segs, C.start, '保護中不扣也不長');

// 自己的身體也是實體：一直往同一邊急轉、被撞彎，蟲頭都不能進到自己身體裡
{
  const w = empty(0), p = w.worms[0]; p.segs = 13; step(w, 5); let low = 99;
  for (let i = 0; i < 60 * 90; i++) {
    p.turnInput = 1; if (i % 200 === 0) { p.bounceTo = p.heading + 2.8; p.bounce = 1.2; p.bounceRate = 0; }
    G.update(w, 1 / 60); if (p.state !== 'surface') continue;
    p.trail.slice(22, Math.ceil(p.len / C.spacing)).forEach(s => { if (!s.under && s.y < 3) low = Math.min(low, Math.hypot(p.x - s.x, p.z - s.z)); });
  }
  assert(low > C.bodyR + C.headR - 3, '蟲頭不能穿進自己的身體：' + low.toFixed(2));
}

t = wall(0); run(t, 0.6);
assert.deepStrictEqual([t.p.segs, t.o.segs], [7, 7], '頭對頭不加不減');

t = wall(40); G.pressDown(t.p); run(t, 1.5); assert.deepStrictEqual([t.p.segs, t.o.segs], [7, 7], '潛沙咬不到人');
t = wall(40); G.pressUp(t.p); run(t, 1.3); assert.deepStrictEqual([t.p.segs, t.o.segs], [7, 7], '跳在空中咬不到人');
t = wall(40); t.o.state = 'dive'; t.o.diveT = -1e9; run(t, 1.5); assert.strictEqual(t.o.segs, 7, '潛沙不會被咬');

t = wall(40); t.o.segs = 4; run(t, 1.5); assert(t.o.alive && t.o.segs === 3, '4 截被咬剩 3 截，還活著');
t = wall(30); t.o.segs = 3; run(t, 1.5); assert(!t.o.alive, '3 截再被咬就死');
t = wall(40); t.p.segs = 13; run(t, 1.5); assert.strictEqual(t.w.winner, t.p, '到 14 截勝利');

// 暴風圈
assert.strictEqual(G.radiusAt(0), C.radius);
assert.strictEqual(G.radiusAt(49), C.radius, '前 50 秒不縮');
assert(Math.abs(G.radiusAt(60) - C.radius * 0.9) < 0.01, '第一分鐘縮 10%');
assert(Math.abs(G.radiusAt(120) - C.radius * 0.8) < 0.01);
assert(Math.abs(G.radiusAt(3600) - C.radius * C.minRadius) < 0.01, '最小剩 30%');
// 暴風雪是牆：直直衝過去會被彈回，圈子收攏時也一直留在裡面
for (const angle of [0, 0.5, 1.3, -1]) {
  const w = empty(0), p = w.worms[0]; p.x = C.radius - 60; p.heading = angle;
  let far = -1e9, turned = false;
  for (let i = 0; i < 60 * 200; i++) {
    G.update(w, 1 / 60);
    far = Math.max(far, Math.hypot(p.x, p.z) - w.radius);
    turned = turned || Math.cos(p.heading) < 0;
  }
  assert(turned, '會掉頭'); assert(far < 0, '蟲頭不會穿出雪牆：' + far); assert.strictEqual(p.segs, 7);
}

// 各生物只能用對應的方式吃，吃到長一截
function feed(kind, act) {
  const w = empty(0), p = w.worms[0];
  if (act) { act(p); step(w, 0.45); }
  w.creatures.push(G.spawnCreature(kind, { x: p.x, z: p.z }));
  G.update(w, 1 / 60);
  return p.segs === 8;
}
assert(feed('hopper')); assert(!feed('hopper', G.pressDown));
assert(!feed('ray')); assert(feed('ray', G.pressUp));
assert(!feed('beetle')); assert(feed('beetle', G.pressDown));

// 電腦自己打很多局：量一局多久、數值不壞掉
const lengths = [], count = { bite: 0, eat: 0, clash: 0, out: 0 };
for (let game = 0; game < 30; game++) {
  const w = G.createWorld(); w.spectate = true; w.worms[0].alive = false;
  const seen = new Set();
  for (let i = 0; i < 60 * 600 && !w.winner; i++) {
    G.update(w, 1 / 60);
    for (const e of w.events) if (!seen.has(e)) { seen.add(e); if (e.type in count) count[e.type]++; }
  }
  for (const b of w.worms) assert(Number.isFinite(b.x) && Math.hypot(b.x, b.z) < C.radius + 30);
  lengths.push(w.winner ? w.time : 600);
}
lengths.sort((a, b) => a - b);
console.log('全部通過；電腦對打 30 局：一局中位數', Math.round(lengths[15]), '秒（', Math.round(lengths[0]), '~', Math.round(lengths[29]), '），每局平均 咬', (count.bite / 30).toFixed(1), '吃', (count.eat / 30).toFixed(1), '對撞', (count.clash / 30).toFixed(1), '出局', (count.out / 30).toFixed(1));
