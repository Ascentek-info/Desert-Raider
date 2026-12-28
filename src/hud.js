// 介面：血量、排行、小地圖、提示、選蟲、教學
(function () {
  'use strict';
  const $ = id => document.getElementById(id), G = window.Game, C = G.CFG;
  const keep = (id, html) => { const e = $(id); if (e._h !== html) e.innerHTML = e._h = html; };
  DR.store = { get: k => { try { return localStorage.getItem('desertRaiderOpus.' + k); } catch (e) { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem('desertRaiderOpus.' + k) : localStorage.setItem('desertRaiderOpus.' + k, v); } catch (e) { } } };
  let toastT = 0;
  DR.toast = (text, color = '#ffe9c8', t = 1.8) => { const e = $('toast'); e.textContent = text; e.style.color = color; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); toastT = t; };
  const map = $('map'), g = map.getContext('2d'); { const d = Math.min(2, devicePixelRatio || 1); map.width = map.height = 220 * d; g.scale(d, d); }
  function drawMap(world, me, colors) {
    const S = 220, h = S / 2, k = h / 215; g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(h, h, h - 3, 0, 7); g.clip(); g.fillStyle = 'rgba(226,236,248,.86)'; g.fillRect(0, 0, S, S);
    g.translate(h, h); g.rotate(-me.heading - Math.PI / 2); g.scale(k, k); g.translate(-me.x, -me.z);
    g.beginPath(); g.arc(0, 0, world.radius, 0, 7); g.fillStyle = '#6f4a2a'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); if (!world.tutorial) { g.beginPath(); g.arc(0, 0, G.radiusAt((Math.floor(world.time / 60) + 1) * 60), 0, 7); g.setLineDash([10, 10]); g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,.45)'; g.stroke(); g.setLineDash([]); }
    for (const c of world.creatures) if (!(c.gone > 0)) { g.beginPath(); g.arc(c.x, c.z, 6.5, 0, 7); g.fillStyle = { hopper: '#ffe1a6', ray: '#8fe3ff', beetle: '#b98bff' }[c.kind]; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke(); }
    g.lineCap = g.lineJoin = 'round'; for (const w of world.worms) { if (!w.alive) continue; g.beginPath(); g.moveTo(w.x, w.z); for (let i = 0; i < w.trail.length && i * C.spacing < w.len; i += 3) g.lineTo(w.trail[i].x, w.trail[i].z); g.globalAlpha = w.state === 'dive' ? 0.45 : 1; g.lineWidth = 13; g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke(); g.lineWidth = 9; g.strokeStyle = colors[w.id]; g.stroke(); g.beginPath(); g.arc(w.x, w.z, 8.5, 0, 7); g.fillStyle = colors[w.id]; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); g.globalAlpha = 1; }
    g.restore(); g.beginPath(); g.arc(h, h, h - 3, 0, 7); g.lineWidth = 2; g.strokeStyle = 'rgba(255,217,160,.65)'; g.stroke(); g.beginPath(); g.moveTo(h, 5); g.lineTo(h - 6, 15); g.lineTo(h + 6, 15); g.fillStyle = '#fff'; g.fill();
  }
  let endShown = false;
  DR.hud = (world, colors, dt) => {
    const me = world.worms[0]; if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('pop');
    keep('hp', `<b>血量 ${me.alive ? me.segs : 0}<small> / ${C.win}</small></b><div>` + Array.from({ length: C.win }, (_, i) => `<i class="${i < me.segs && me.alive ? me.segs <= C.last ? 'low' : 'on' : ''}${i === C.last - 1 || i === C.start - 1 ? ' gap' : ''}"></i>`).join('') + '</div>');
    keep('rank', [...world.worms].sort((a, b) => b.segs * b.alive - a.segs * a.alive).map(w => `<div style="color:${colors[w.id]}"${w === me ? ' class="me"' : ''}><span>${w.name}</span><u><s style="width:${w.alive ? w.segs / C.win * 100 : 0}%"></s></u><b>${w.alive ? w.segs : '倒下'}</b></div>`).join(''));
    let label = '', v = 0, warn = false; if (me.state === 'dive') { const left = Math.max(0, C.breath - me.diveT); label = left <= C.warn ? '快沒氣了' : '閉氣中'; v = left / C.breath; warn = left <= C.warn; } else if (me.recover > 0) { label = '換氣中'; v = 1 - me.recover / C.breath; }
    $('bar').style.opacity = label ? 1 : 0; if (label) { $('label').textContent = label; $('fill').style.width = v * 100 + '%'; $('bar').className = warn ? 'warn' : ''; }
    const s = C.shrinkEvery - world.time % C.shrinkEvery, min = world.radius <= C.radius * C.minRadius + 0.1; $('zone').textContent = world.tutorial ? '' : min ? '暴風雪已收到最小' : s <= C.shrinkTime ? '暴風雪正在收攏' : `暴風雪 ${Math.ceil(s - C.shrinkTime)} 秒後收攏`; $('zone').classList.toggle('warn', !min && s <= C.shrinkTime);
    drawMap(world, me, colors);
    if (DR.touch.on) { const under = me.state === 'dive'; keep('t-up', under ? '浮出' : '躍起'); $('t-up').classList.toggle('off', me.state === 'jump'); $('t-down').classList.toggle('off', me.state !== 'surface' || me.recover > 0); }
    const over = world.winner || !me.alive; if (!!over !== endShown) { endShown = !!over; $('end').classList.toggle('on', endShown); if (over) { const won = world.winner === me; $('endTitle').textContent = won ? '你成為沙王' : world.winner ? `${world.winner.name}成為沙王` : '你的沙蟲倒下了'; $('endSub').textContent = `${won ? '第一關完成　·　' : ''}${Math.floor(world.time / 60)} 分 ${Math.floor(world.time % 60)} 秒　·　咬下 ${me.bites} 截`; } }
  };
  DR.hudReset = () => { endShown = false; $('end').classList.remove('on'); $('toast').classList.remove('pop'); };

  // ── 選蟲 ──
  let at = 0, onPick = null; const box = $('pick'); DR.picking = false;
  const mark = n => { at = (n + LOOKS.length) % LOOKS.length; box.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === at)); };
  DR.openPick = (now, done) => { DR.picking = true; onPick = done; if (!box.children.length) { box.innerHTML = '<h2>選一條沙蟲</h2><div>' + LOOKS.map((l, i) => `<button type="button" style="--c:${l.ui}"><img src="assets/worm${i}.jpg" alt="${l.name}的正面"><b>${l.name}</b><span>${l.note}</span></button>`).join('') + '</div><p class="kb">點選，或按 1–4、← → 加 Enter。外觀不影響強弱，遊戲中按 V 可以再換。</p><p class="tc">點一條開始。外觀不影響強弱，之後可以從選單再換。</p>'; box.querySelectorAll('button').forEach((b, i) => { b.onclick = () => choose(i); b.onpointerenter = e => { if (e.pointerType === 'mouse') mark(i); }; }); } box.classList.add('on'); mark(now); };
  const choose = i => { DR.picking = false; box.classList.remove('on'); DR.store.set('worm', i); onPick(i); };
  DR.pickKey = e => { const n = Number(e.key) - 1; if (n >= 0 && n < LOOKS.length) choose(n); else if (e.code === 'ArrowLeft' || e.code === 'KeyA') mark(at - 1); else if (e.code === 'ArrowRight' || e.code === 'KeyD') mark(at + 1); else if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) choose(at); };

  // ── 新手教學 ──
  DR.Lesson = class {
    constructor(world, onDone) {
      this.w = world; this.done = onDone; world.tutorial = true; this.i = -1; this.ok = 0; this.f = { turned: 0 }; this.seen = new Set(); const me = this.me = world.worms[0], foe = this.foe = world.worms[1], prey = this.prey = world.creatures[0], f = this.f;
      for (const w of world.worms.slice(1)) { w.alive = false; w.respawn = 1e9; } for (const c of world.creatures) c.gone = 1e9;
      const ahead = d => { const x = me.x + Math.cos(me.heading) * d, z = me.z + Math.sin(me.heading) * d, k = Math.min(1, (C.radius - 60) / (Math.hypot(x, z) || 1)); return { x: x * k, z: z * k }; }, lost = o => Math.hypot(o.x - me.x, o.z - me.z) > 150;
      const putPrey = () => Object.assign(prey, ahead(60), { gone: 0, still: true, heading: Math.random() * 6 }), putFoe = () => { const p = ahead(85), h = me.heading + Math.PI / 2; Object.assign(foe, G.makeWorm(1, '練習蟲', false, p.x + Math.cos(h) * 45, p.z + Math.sin(h) * 45, h), { gen: foe.gen + 1, pace: 0.35, turnInput: 0.25 }); };
      this.steps = [
        { t: '歡迎來到第一關', x: '你騎著沙蟲在沙海裡爭地盤。蟲只會往前衝，<br><span class="kb">用 <kbd>A</kbd> <kbd>D</kbd>（或 ← →）轉向。</span><span class="tc">左手按住螢幕，往左右滑動轉向。</span>', goal: '轉一轉', ok: () => f.turned > 1.2 },
        { t: '血量就是蟲的截數', x: `開局 ${C.start} 截，長到 <b>${C.win} 截</b>成為沙王。<br>剩 ${C.last} 截時再被咬一口就倒下。越長，蟲看起來越兇。`, hl: 'hp' },
        { t: '小地圖', x: '上方永遠是你的前方。長條是騎士（紅色是你），<br>小圓點是可以吃的動物，白色是暴風雪。', hl: 'map' },
        { t: '躍起與潛沙', x: `<span class="kb"><kbd>W</kbd> 躍起，<kbd>S</kbd> 潛進沙裡（閉氣 ${C.breath} 秒，再按 <kbd>W</kbd> 浮出）。</span><span class="tc">用右邊的按鈕躍起、潛沙。閉氣 ${C.breath} 秒，再按「浮出」回到沙面。</span><br>在空中或沙裡咬不到人，也不會被咬。`, goal: '跳一次、潛一次', tick: () => { f.jump = f.jump || me.state === 'jump'; f.dive = f.dive || me.state === 'dive'; }, ok: () => f.jump && f.dive && me.state === 'surface' },
        { t: '進食', x: '前面有一隻沙跳鼠，用蟲頭碰牠，<b>多長一截</b>。<br>風鰩要跳起來吃，甲殼蟲要潛下去吃。', goal: '吃掉沙跳鼠', enter: putPrey, tick: () => lost(prey) && putPrey(), ok: () => f.eat },
        { t: '攻擊', x: '用<b>蟲頭撞對方蟲身的側面</b>，咬下一截：你多一截，對方少一截。<br>頭對頭只會互相彈開。', goal: '咬練習蟲一口', enter: putFoe, tick: () => lost(foe) && putFoe(), ok: () => f.bite },
        { t: '暴風雪', x: '場地外圍是暴風雪，碰到會被彈回來。<br>每分鐘收攏一圈，戰場越來越小。' },
        { t: '準備好了', x: `接下來是正式的第一關：你和另外兩位騎士。<br>先長到 ${C.win} 截的人成為沙王。` },
      ];
      this.go(DR.clamp(Number(DR.q.get('tutor')) || 0, 0, 7));
    }
    go(i) { if (i >= this.steps.length) return this.finish(); this.i = i; this.ok = 0; const s = this.steps[i]; if (s.enter) s.enter(); for (const id of ['hp', 'map']) $(id).classList.toggle('hl', s.hl === id); this.show(); }
    show() { const s = this.steps[this.i], n = this.steps.length; $('tutor').classList.add('on'); keep('tutor', `<h3>${s.t}</h3><p>${s.x}</p><footer class="${this.ok ? 'ok' : ''}">${this.ok ? '✔ 做到了' : s.goal ? '目標：' + s.goal : '<span class="kb">按 <kbd>Enter</kbd> 繼續</span><button type="button" class="tc" data-key="Enter">繼續</button>'}<span>${this.steps.map((_, k) => `<i class="${k <= this.i ? 'on' : ''}"></i>`).join('')}</span><em><span class="kb"><kbd>X</kbd> 跳過教學</span><button type="button" class="tc" data-key="KeyX">跳過</button></em></footer>`); }
    key(code) { if (code === 'KeyX') this.finish(); else if (code === 'Enter' && !this.steps[this.i].goal) this.go(this.i + 1); }
    step(dt) { const s = this.steps[this.i], f = this.f; f.turned += Math.abs(this.me.turnInput) * dt; for (const e of this.w.events) if (!this.seen.has(e)) { this.seen.add(e); if (e.who === 0 && (e.type === 'eat' || e.type === 'bite')) f[e.type] = true; } if (this.ok) { if ((this.ok -= dt) <= 0) this.go(this.i + 1); return; } if (s.tick) s.tick(); if (s.goal && s.ok()) { this.ok = 1.4; this.show(); } }
    close() { $('tutor').classList.remove('on'); for (const id of ['hp', 'map']) $(id).classList.remove('hl'); }
    finish() { this.close(); DR.store.set('lesson', '1'); this.done(); }
  };
})();
