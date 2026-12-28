// 觸控操作：左邊滑動轉向，右邊兩顆按鈕躍起／潛沙。碰螢幕就切到觸控，按鍵盤就切回鍵盤
(function () {
  'use strict';
  const $ = id => document.getElementById(id), root = document.documentElement, body = document.body;
  const on = v => { if (touch.on === v) return; touch.on = v; body.classList.toggle('touch', v); release(); if (touch.changed) touch.changed(); };
  const touch = DR.touch = { on: false, turn: 0, turned: false, changed: null, act: {} };

  // 直拿時把整個畫面轉 90 度：開了直向鎖定、或在社群 App 內建瀏覽器裡（畫面不會自己轉）也能橫著玩
  touch.fit = () => {
    const w = innerWidth, h = innerHeight, t = touch.turned = touch.on && h > w && w < 600;
    body.classList.toggle('turn', t); body.style.transform = t ? `translateX(${w}px) rotate(90deg)` : '';
    const s = { w: t ? h : w, h: t ? w : h }; root.style.setProperty('--w', s.w + 'px'); root.style.setProperty('--h', s.h + 'px'); return s;
  };

  // ── 轉向 ──
  const pad = $('pad'), ring = $('ring'), knob = $('knob'), DEAD = 5, FULL = 44; let id = null, ox = 0;
  const local = e => touch.turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
  const release = () => { id = null; touch.turn = 0; pad.classList.remove('on'); };
  pad.addEventListener('pointerdown', e => {
    const p = local(e), w = touch.turned ? innerHeight : innerWidth; if (e.pointerType === 'mouse' || id !== null || p.x > w * 0.55) return;
    id = e.pointerId; try { pad.setPointerCapture(id); } catch (x) { } ox = p.x; ring.style.left = p.x + 'px'; ring.style.top = p.y + 'px'; knob.style.transform = ''; pad.classList.add('on');
  });
  pad.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return; const x = local(e).x; let d = x - ox;
    if (Math.abs(d) > FULL + 12) { ox = x - Math.sign(d) * (FULL + 12); d = x - ox; ring.style.left = ox + 'px'; } // 滑過頭時中心跟著走，要反向馬上就有反應
    const a = Math.abs(d); touch.turn = a < DEAD ? 0 : Math.sign(d) * Math.min(1, (a - DEAD) / (FULL - DEAD)); knob.style.transform = `translateX(${d}px)`;
  });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(k, e => { if (e.pointerId === id) release(); });
  addEventListener('blur', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });

  // ── 按鈕 ──：跳與潛一碰就動作，其他放開才算
  for (const k of ['up', 'down']) $('t-' + k).addEventListener('pointerdown', e => { e.preventDefault(); touch.act[k](); });
  const menu = $('menu'), openMenu = v => { DR.menu = v; menu.classList.toggle('on', v); release(); }; DR.menu = false; touch.closeMenu = () => openMenu(false);
  document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b) return; const k = b.dataset.do; if (k === 'menu') return openMenu(true); if (k === 'full') return touch.full(true); if (k !== 'sound') openMenu(false); if (touch.act[k]) touch.act[k](); });
  menu.addEventListener('click', e => { if (e.target === menu) openMenu(false); });

  // 全螢幕：Android 可以，iPhone 的瀏覽器不開放
  const canFull = !!(document.fullscreenEnabled && root.requestFullscreen); if (!canFull) body.classList.add('nofull');
  touch.full = toggle => {
    if (!canFull) return; if (document.fullscreenElement) { if (toggle) document.exitFullscreen(); return; }
    root.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => { });
  };

  // 擋掉縮放、捲動、長按選單
  for (const k of ['touchstart', 'touchmove']) pad.addEventListener(k, e => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('contextmenu', e => { if (touch.on) e.preventDefault(); });

  if (!DR.q.has('attract')) {
    if (DR.coarse) on(true);
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') on(true); }, true);
    addEventListener('keydown', e => { if (/^(Key[A-Z]|Arrow\w+|Space|Enter)$/.test(e.code)) on(false); }, true);
  }
})();
