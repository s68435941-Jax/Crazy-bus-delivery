/* Crazy Bus Delivery — 畫面、動畫、操作、音效 */
(function () {
  'use strict';
  const E = window.Engine, RULES = window.RULES, $ = id => document.getElementById(id), RAD = Math.PI / 180, TAU = Math.PI * 2;
  // 名稱只供閱讀：紅 藍 黃 綠 紫 粉 青 橘 棕
  const COL = [
    ['#e8413f', '#a92326', '#ff6f66'], ['#2f7df0', '#1b51ad', '#62a2ff'], ['#f9c622', '#bd8a06', '#ffdf62'],
    ['#2fae4e', '#187534', '#5ed079'], ['#8a4fe0', '#5a2ba4', '#ad7dfa'], ['#fb8fc4', '#c4538c', '#ffb9dc'],
    ['#1ec3d8', '#0c8698', '#6be3f0'], ['#f67c1b', '#b04f06', '#ffa354'], ['#8a5a3c', '#583420', '#ad7a58']];
  const DARK = ['#59627a', '#373e51', '#727c96'];

  /* ---------- 存檔 ---------- */
  const KEY = 'crazy-bus-delivery';
  let save = { max: 1, stars: {}, mute: false };
  const ITEM = { slot: '加車位', sort: '排隊伍', vip: '直升機' };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 無痕模式 */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 略 */ } };

  if (!save.items) { // 第一次用車資規則：送道具，試做關卡的星數重新計
    save.items = Object.assign({}, RULES.gift); save.money = 0; save.boss = {};
    for (let i = 1; i <= RULES.lastLevel; i++) delete save.stars[i];
    save.trial = RULES.lastLevel; store();
  }
  if ((save.trial || 10) < RULES.lastLevel) { // 後面的關卡也改用車資規則，星數重新計
    for (let i = (save.trial || 10) + 1; i <= RULES.lastLevel; i++) delete save.stars[i];
    save.trial = RULES.lastLevel; store();
  }
  save.max = Math.min(save.max, RULES.lastLevel);
  const isTimed = n => n <= RULES.lastLevel, isBoss = n => isTimed(n) && n % RULES.bossEvery === 0;

  /* 成就要用的紀錄：不用道具通關、用道具通關、最快秒數、退一步次數、已達成 */
  ['clean', 'dirty', 'time', 'ach'].forEach(k => { save[k] = save[k] || {}; });
  save.undos = save.undos || 0; save.angry = save.angry || 0; save.fresh = save.fresh || []; // fresh：剛達成、還沒在過關畫面顯示的成就

  /* ---------- 音效（全部用程式合成） ---------- */
  let ac = null;
  function wake() {
    if (save.mute) return;
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch (e) { ac = null; }
  }
  function tone(f, t, d, type, vol, f2) {
    if (!ac || save.mute || ac.state !== 'running') return;
    const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + d);
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, s + d);
    o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d + 0.02);
  }
  let combo = 0, comboAt = 0;
  const sfx = {
    go: () => tone(130, 0, 0.35, 'triangle', 0.16, 260),
    bump: () => { tone(330, 0, 0.13, 'square', 0.05); tone(415, 0, 0.13, 'square', 0.05); },
    pop: () => { const n = performance.now(); combo = n - comboAt < 260 ? Math.min(combo + 1, 14) : 0; comboAt = n; tone(520 * Math.pow(1.0595, combo), 0, 0.09, 'sine', 0.13); },
    full: () => { tone(784, 0, 0.12, 'triangle', 0.14); tone(1175, 0.08, 0.2, 'triangle', 0.14); },
    angry: () => { tone(300, 0, 0.16, 'sawtooth', 0.06, 190); tone(230, 0.13, 0.22, 'sawtooth', 0.06, 130); },
    coin: () => { tone(988, 0, 0.08, 'square', 0.04); tone(1319, 0.07, 0.22, 'square', 0.04); },
    tool: () => { tone(440, 0, 0.1, 'triangle', 0.13); tone(660, 0.07, 0.14, 'triangle', 0.13); },
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.3, 'triangle', 0.15)),
    lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.28, 'triangle', 0.13))
  };

  /* ---------- 版面 ---------- */
  const cv = $('cv'), cx = cv.getContext('2d');
  const V = {}; // u: 每單位像素, ox: 欄位左緣, H: 高度(單位)
  const SLOT_Y = 178, ROAD_Y = 219;
  function resize() {
    const w = innerWidth, h = innerHeight, cs = getComputedStyle($('ui'));
    V.dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(w * V.dpr); cv.height = Math.round(h * V.dpr);
    V.top = parseFloat(cs.paddingTop) || 0; const bot = parseFloat(cs.paddingBottom) || 0;
    V.u = Math.min(w / 390, (h - V.top - bot) / 620);
    document.documentElement.style.setProperty('--col', Math.max(330, 390 * V.u) + 'px');
    document.documentElement.style.setProperty('--hint', V.top + 173 * V.u + 'px');
    document.documentElement.style.setProperty('--low', h - bot - 74 - 66 + 'px');
    V.ox = (w - 390 * V.u) / 2; V.H = (h - V.top - bot) / V.u; V.w = w; V.h = h;
    V.toolH = 74 / V.u;
    sprites.clear(); fitLot();
    if (G) rebuild();
  }
  function fitLot() {
    if (!G) return;
    const L = G.level, top = ROAD_Y + 11, availH = V.H - V.toolH - 24 - top;
    V.s = Math.min(350 / L.w, availH / L.h, 1.35);
    V.lx = 195; V.ly = top + Math.min(availH, L.h * V.s + (availH - L.h * V.s)) / 2;
    const hw = 175, hh = Math.max(L.h * V.s, availH) / 2;
    V.road = { l: V.lx - hw - 11, r: V.lx + hw + 11, t: ROAD_Y, b: V.ly + hh + 11 };
  }
  const lot = (x, y) => [V.lx + x * V.s, V.ly + y * V.s];
  const slotX = s => 195 + (s - (E.BASE_SLOTS + E.EXTRA_SLOTS) / 2) * 55;

  /* ---------- 車子圖：一層一層往上疊出立體感 ---------- */
  const sprites = new Map();
  const PARK = 0.86, ZH = 13;
  function rr(c, x, y, w, h, r) {
    c.beginPath(); r = Math.min(r, w / 2, h / 2);
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function busSprite(color, cap, ang, scale) {
    const a = ((Math.round(ang / 5) * 5) % 360 + 360) % 360, key = color + '|' + cap + '|' + a + '|' + scale.toFixed(2);
    let s = sprites.get(key);
    if (s) { sprites.delete(key); sprites.set(key, s); return s; }
    const l = E.LEN[cap] - 3, w = E.BW - 2, R = Math.hypot(l, w) / 2 + 4, k = scale * V.u * V.dpr;
    s = document.createElement('canvas'); s.width = Math.ceil(2 * R * k); s.height = Math.ceil((2 * R + ZH) * k); s.R = R; s.k = k;
    const c = s.getContext('2d'), P = color < 0 ? DARK : COL[color];
    c.scale(k, k);
    const layer = z => { c.setTransform(k, 0, 0, k, R * k, (R + ZH - z) * k); c.rotate(a * RAD); };
    const step = 0.7;
    for (let z = 0; z <= ZH; z += step) {
      layer(z);
      if (z < 2) { c.fillStyle = '#232838'; [-1, 1].forEach(q => [-l / 2 + 9, l / 2 - 10].forEach(x => { rr(c, x - 4, q * (w / 2 - 2) - 2.5, 8, 5, 1.5); c.fill(); })); if (z < 1) continue; }
      if (z >= 1) { rr(c, -l / 2, -w / 2, l, w, 5); c.fillStyle = z < 6 ? P[1] : P[0]; c.fill(); }
      if (z >= 6 && z < 11) {
        rr(c, -l / 2 + 0.2, -w / 2 + 0.2, l - 0.4, w - 0.4, 4.6); c.fillStyle = '#20304e'; c.fill();
        c.fillStyle = P[0];
        const n = cap === 4 ? 2 : cap === 6 ? 3 : 5;
        for (let i = 0; i <= n; i++) c.fillRect(-l / 2 + 4 + (l - 14) * i / n - 1, -w / 2, 2.2, w);
        c.fillRect(-l / 2, -w / 2 + 3, 3, w - 6);
      }
      if (z >= 3 && z < 5) { c.fillStyle = '#fff3b0'; c.fillRect(l / 2 - 1.2, -w / 2 + 3, 1.4, 5); c.fillRect(l / 2 - 1.2, w / 2 - 8, 1.4, 5); }
    }
    layer(ZH);
    rr(c, -l / 2, -w / 2, l, w, 5); c.fillStyle = P[0]; c.fill();
    rr(c, -l / 2 + 2, -w / 2 + 2, l - 4, w - 4, 4); c.fillStyle = P[2]; c.fill();
    rr(c, -l / 2 + 3.4, -w / 2 + 3.4, l - 6.8, w - 6.8, 3); c.fillStyle = P[0]; c.fill();
    sprites.set(key, s);
    if (sprites.size > 170) sprites.delete(sprites.keys().next().value);
    return s;
  }
  function drawShadow(e) {
    cx.save(); cx.translate(e.x + 2 * e.k + (e.z || 0) * 0.3, e.y + 3 * e.k + (e.z || 0) * 0.2); cx.rotate(e.a * RAD); cx.globalAlpha = 0.22; cx.fillStyle = '#101a33';
    const l = E.LEN[e.cap] * e.k, w = E.BW * e.k; rr(cx, -l / 2, -w / 2, l, w, 6 * e.k); cx.fill(); cx.restore();
  }
  function drawBus(e, now) {
    const hidden = G && e.id >= 0 && !G.revealed[e.id];
    const s = busSprite(hidden ? -1 : e.color, e.cap, e.a, e.big || e.k > 1 ? Math.max(1, V.s || 1) : 1);
    const pulse = 1 + 0.09 * Math.max(0, 1 - (now - (e.hit || -1e9)) / 140), k = e.k * pulse;
    const w = s.width / s.k * k, h = s.height / s.k * k, y = e.y - (e.z || 0);
    cx.drawImage(s, e.x - w / 2, y - (s.R + ZH) * k, w, h);
    cx.save(); cx.translate(e.x, y - ZH * k);
    if (hidden) { cx.fillStyle = '#fff'; cx.font = '900 ' + 17 * k + 'px ui-rounded,system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('?', 0, k); }
    else if (e.count !== undefined) {
      cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(0, 0, 10.5 * k, 0, TAU); cx.fill();
      cx.fillStyle = '#22304f'; cx.font = '800 ' + 14 * k + 'px ui-rounded,system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(e.count, 0, 0.8 * k);
    } else {
      cx.rotate(e.a * RAD); cx.scale(k, k);
      const t = Math.min(E.LEN[e.cap] / 2 - 10, 20);
      cx.beginPath(); cx.moveTo(-t, -2.6); cx.lineTo(t - 6, -2.6); cx.lineTo(t - 6, -7.5); cx.lineTo(t + 3, 0); cx.lineTo(t - 6, 7.5); cx.lineTo(t - 6, 2.6); cx.lineTo(-t, 2.6); cx.closePath();
      cx.lineJoin = 'round'; cx.lineWidth = 2; cx.strokeStyle = COL[e.color][1]; cx.stroke(); cx.fillStyle = '#fff'; cx.fill();
    }
    cx.restore();
  }
  function personSprite(c) {
    const key = 'p' + c; let s = sprites.get(key);
    if (s) { sprites.delete(key); sprites.set(key, s); return s; }
    const k = V.u * V.dpr * 1.3; s = document.createElement('canvas'); s.width = Math.ceil(20 * k); s.height = Math.ceil(30 * k); s.k = k;
    const g = s.getContext('2d'), P = COL[c]; g.scale(k, k); g.translate(10, 28);
    g.fillStyle = 'rgba(16,26,51,.2)'; g.beginPath(); g.ellipse(1, 0, 7, 2.4, 0, 0, TAU); g.fill();
    g.fillStyle = '#2b3550'; g.fillRect(-4, -6, 3.2, 6); g.fillRect(0.8, -6, 3.2, 6);
    rr(g, -6.6, -17, 13.2, 13, 5); g.fillStyle = P[1]; g.fill();
    rr(g, -5, -17, 10, 13, 4.5); g.fillStyle = P[0]; g.fill();
    g.fillStyle = '#ffd9b8'; g.beginPath(); g.arc(0, -20, 5.2, 0, TAU); g.fill();
    g.fillStyle = P[0]; g.beginPath(); g.arc(0, -20.6, 5.6, Math.PI, TAU); g.fill(); rr(g, -6.6, -21.4, 13.2, 2.2, 1); g.fillStyle = P[1]; g.fill();
    g.fillStyle = '#22304f'; g.beginPath(); g.arc(-1.8, -17.8, 0.8, 0, TAU); g.arc(1.8, -17.8, 0.8, 0, TAU); g.fill();
    sprites.set(key, s); return s;
  }
  function drawPerson(c, x, y, k) { const s = personSprite(c); cx.drawImage(s, x - 10 * k, y - 28 * k, 20 * k, 30 * k); }

  /* ---------- 遊戲狀態 ---------- */
  let G = null, N = 1, mode = 'home', ents = [], fly = [], conf = [], undo = [], qShift = 0, lastBoard = 0, deadAt = 0, vipMode = false, over = false, pending = -1, gone = [], floats = [], guide = null, emerge = {};
  const entOf = id => ents.find(e => e.id === id);
  function busEnt(i) {
    const b = G.level.buses[i], [x, y] = lot(b.x, b.y);
    return { id: i, color: b.color, cap: b.cap, x, y, a: b.a, k: V.s, big: true, st: 'lot' };
  }
  function rebuild() {
    ents = []; fly = []; pending = -1;
    G.level.buses.forEach((b, i) => { if (G.present(i)) ents.push(busEnt(i)); });
    G.slots.forEach((v, s) => {
      if (!v) return;
      v.arrived = true;
      const b = G.level.buses[v.bus];
      ents.push({ id: v.bus, color: b.color, cap: b.cap, x: slotX(s), y: SLOT_Y, a: 270, k: PARK, st: 'park', slot: s, count: b.cap - v.filled });
    });
    qShift = 0; deadAt = 0; hud();
  }
  function start(n) {
    const lv = E.getLevel(n, window.LEVELS); N = n; guide = null; G = new E.Game(lv, isTimed(n) ? { wait: RULES.wait[n] || lv.wait || window.WAITS[n], leaveGap: RULES.leaveGap, tools: save.items } : null);
    gone = []; floats = []; $('fare').hidden = !G.timed;
    undo = []; conf = []; over = false; setVip(false); mode = 'play'; emerge = {};
    $('home').hidden = $('levels').hidden = $('ach').hidden = $('dlg').hidden = true; $('ui').hidden = false;
    fitLot(); rebuild();
    guide = G.level.guide ? { i: 0, on: false } : null;
    $('hint').classList.toggle('low', !!guide);
    hint({ 1: '倒數歸零前，\n派同顏色的公車載走乘客', 5: '魔王關！\n收到 100% 車資才能過關' }[n]); hud();
  }
  /* ---- 教學引導：guide.on 時只有這一步指定的東西點得動 ---- */
  const gstep = () => (guide && guide.on ? G.level.guide[guide.i] : null);
  function guideShow() { const g = G.level.guide[guide.i]; guide.on = true; G.free = g.tool || (g.bus !== undefined ? G.free : null); notice(g.text); hud(); }
  function guideNext() {
    guide.on = false; notice('');
    if (++guide.i >= G.level.guide.length) { guide = null; undo = []; if (G.level.after) notice(G.level.after); }
    hud();
  }
  let hintT = 0;
  /* hint 是教學，只在前幾關出現；notice 說明為什麼點了沒作用，每一關都要出現 */
  function hint(t, ms) { notice(N > RULES.hintLevels ? '' : t, ms); }
  function notice(t, ms) { const h = $('hint'); clearTimeout(hintT); if (!t) { h.classList.remove('on'); return; } h.textContent = t; h.classList.add('on'); if (ms) hintT = setTimeout(() => h.classList.remove('on'), ms); }
  function hud() {
    if (!G) return;
    $('lvlName').textContent = '第 ' + N + ' 關'; $('lvlName').classList.toggle('boss', isBoss(N)); $('wallet').textContent = G.timed ? save.money : ''; people();
    $('tUndo').disabled = !undo.length || !!guide; const gs = gstep();
    [['tSlot', 'slot'], ['tSort', 'sort'], ['tVip', 'vip']].forEach(([id, t]) => {
      const n = G.tools[t], em = $(id).querySelector('em'), shop = !!G.timed && !n;
      $(id).disabled = t === 'slot' && G.timed ? G.open >= E.BASE_SLOTS + E.EXTRA_SLOTS : !G.timed && !n;
      em.textContent = shop ? '$' + RULES.price[t] : n; em.classList.toggle('buy', shop);
      $(id).classList.toggle('point', !!gs && gs.tool === t);
      if (guide) $(id).disabled = !gs || gs.tool !== t;
      if (gs && gs.tool === t) { em.textContent = '免費'; em.classList.add('buy'); }
    });
    if (G.timed) { save.items = Object.assign({}, G.tools); store(); }
  }
  function people() {
    $('left').textContent = '剩 ' + G.left() + ' 人'; if (!G.timed) return;
    const all = G.level.queue.length;
    $('fareFill').style.width = G.ratio() * 100 + '%'; $('fareTxt').textContent = '車資 ' + G.head * RULES.fare + ' / ' + all * RULES.fare;
  }
  const remember = () => { undo.push(G.snapshot()); };
  function setVip(on) { vipMode = on; $('tVip').classList.toggle('sel', on); notice(on ? '點任何一台車，\n直升機會把它吊走' : ''); }

  /* 從停車格開到上方車位的路線 */
  function route(e, s) {
    const c = Math.cos(e.a * RAD), n = Math.sin(e.a * RAD), r = V.road, pts = [];
    const tx = c > 1e-6 ? (r.r - e.x) / c : c < -1e-6 ? (r.l - e.x) / c : 1e9, ty = n > 1e-6 ? (r.b - e.y) / n : n < -1e-6 ? (r.t - e.y) / n : 1e9;
    const t = Math.min(tx, ty), qx = e.x + c * t, qy = e.y + n * t, X = slotX(s);
    pts.push([qx, qy]);
    if (ty < tx && n > 0) { const side = qx + X < 390 ? r.l : r.r; pts.push([side, r.b], [side, r.t]); }
    else if (tx <= ty) pts.push([c > 0 ? r.r : r.l, r.t]);
    pts.push([X, r.t], [X, SLOT_Y]);
    return pts;
  }
  function tapBus(i, now) {
    const e = entOf(i);
    if (!e || e.st !== 'lot') return;
    if (vipMode) {
      if (G.slots[0]) { sfx.bump(); return notice('直升機車位還有車', 1800); }
      const snap = G.snapshot();
      if (G.take(i, true) < 0) return;
      undo.push(snap); G.spend('vip'); G.started = true; setVip(false); sfx.tool();
      if (guide) { undo = []; guideNext(); }
      Object.assign(e, { st: 'lift', t: 0, sx: e.x, sy: e.y, sa: e.a, sk: e.k, slot: 0 }); popGarage(i, now); hud(); return;
    }
    if (!G.canExit(i)) {
      const d = Math.min(G.room(i), 200) * V.s, j = G.blockers(i, G.room(i) + 2)[0];
      Object.assign(e, { st: 'bump', t: 0, bx: e.x, by: e.y, d }); const o = entOf(j); if (o) o.hitBy = now + 120; sfx.bump(); return;
    }
    if (G.freeSlot() < 0) {
      /* 還有人在上車，馬上可能空出車位：先記住這台，空了就開 */
      if (G.target() >= 0 || G.slots.some((v, s) => v && (!v.arrived || G.isFull(s)))) { pending = i; return; }
      sfx.bump(); notice('車位滿了，等車開走或加車位', 1800); return; }
    remember(); const s = G.take(i); deadAt = 0; G.started = true;
    Object.assign(e, { st: 'drive', pts: route(e, s), slot: s, v: 160 }); sfx.go(); popGarage(i, now); hud();
    if (guide) guideNext(); else hint('');
  }
  function popGarage(i, now) {
    const k = G.garageOf[i]; if (k < 0) return;
    const nx = G.level.garages[k].ids.find(j => G.inLot[j]);
    if (nx !== undefined) { const e = busEnt(nx); e.st = 'emerge'; e.t = -0.25; const g = G.level.garages[k], [gx, gy] = lot(g.x, g.y); e.gx = gx; e.gy = gy; e.tx = e.x; e.ty = e.y; e.x = gx; e.y = gy; ents.push(e); }
  }

  /* ---------- 每一格動畫 ---------- */
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  function turn(a, b, m) { const d = ((b - a) % 360 + 540) % 360 - 180; return Math.abs(d) <= m ? b : a + Math.sign(d) * m; }
  function step(dt, now) {
    let moving = false;
    for (const e of ents) {
      if (e.st === 'drive') {
        moving = true; e.v = Math.min(760, e.v + 1500 * dt);
        let go = e.v * dt;
        while (go > 0 && e.pts.length) {
          const [tx, ty] = e.pts[0], d = Math.hypot(tx - e.x, ty - e.y);
          if (d > 0.5) e.dir = Math.atan2(ty - e.y, tx - e.x) / RAD;
          if (d <= go) { e.x = tx; e.y = ty; go -= d; e.pts.shift(); } else { e.x += (tx - e.x) / d * go; e.y += (ty - e.y) / d * go; go = 0; }
        }
        e.a = turn(e.a, e.dir, 1100 * dt); e.k += (PARK - e.k) * Math.min(1, 7 * dt);
        if (!e.pts.length) arrive(e, now);
      } else if (e.st === 'lift') {
        moving = true; e.t = Math.min(1, e.t + dt / 0.95); const q = ease(e.t);
        e.x = e.sx + (slotX(0) - e.sx) * q; e.y = e.sy + (SLOT_Y - e.sy) * q; e.z = Math.sin(e.t * Math.PI) * 46; e.a = turn(e.a, 270, 420 * dt); e.k = e.sk + (PARK - e.sk) * q;
        if (e.t >= 1) { e.z = 0; arrive(e, now); }
      } else if (e.st === 'bump') {
        e.t += dt; const T = 0.12 + e.d / 700, c = Math.cos(e.a * RAD), n = Math.sin(e.a * RAD);
        const q = e.t < T ? e.t / T : Math.max(0, 1 - (e.t - T) / (T * 1.4)), m = e.d * q * q + (e.d < 2 ? Math.sin(e.t * 50) * 2 * q : 0);
        e.x = e.bx + c * m; e.y = e.by + n * m; if (e.t > T * 2.4) { e.st = 'lot'; e.x = e.bx; e.y = e.by; }
      } else if (e.st === 'emerge') {
        e.t = Math.min(1, e.t + dt / 0.3); const q = ease(Math.max(0, e.t)); e.x = e.gx + (e.tx - e.gx) * q; e.y = e.gy + (e.ty - e.gy) * q; if (e.t >= 1) e.st = 'lot';
      } else if (e.st === 'leave') {
        e.v += 1300 * dt; e.a = turn(e.a, 0, 520 * dt); e.x += Math.cos(e.a * RAD) * e.v * dt; e.y += Math.sin(e.a * RAD) * e.v * dt * 0.42;
        if (e.x > (V.w - V.ox) / V.u + 60) e.dead = true;
      }
    }
    ents = ents.filter(e => !e.dead);
    /* 上車 */
    const gap = G.inLot.some(Boolean) ? 62 : 38;
    if (now - lastBoard > gap && !over) {
      const c = G.queue[G.head], from = qPos(0), s = G.board();
      if (s >= 0) { lastBoard = now; qShift = Math.min(qShift + 1, 3); fly.push({ c, x: from[0], y: from[1], bus: G.slots[s].bus, t: 0 }); }
    }
    qShift = Math.max(0, qShift - dt * 1000 / 58);
    for (const f of fly) {
      f.t += dt / 0.24;
      if (f.t >= 1) {
        f.dead = true; const e = entOf(f.bus); if (!e) continue;
        e.count--; e.hit = now; sfx.pop();
        if (e.count === 0) depart(e, now);
      }
    }
    if (fly.some(f => f.dead)) { fly = fly.filter(f => !f.dead); people(); }
    if (G.timed && !over) timers(dt, now);
    for (const f of floats) f.t += dt; floats = floats.filter(f => f.t < 1.1);
    for (const p of gone) p.t += dt; gone = gone.filter(p => p.t < 1.1);
    if (!fly.length && !moving && G.target() < 0) pending = -1;
    if (guide && !guide.on && !over && !fly.length && !moving && G.target() < 0 && !ents.some(e => e.st === 'leave')) guideShow();
    if (!over && !fly.length && !moving) {
      if (G.won()) { if (G.timed) finish(); else win(); }
      else if (G.timed) { if (!guide && G.stuck() && !deadAt) { deadAt = now; hint('車位滿了，用道具或退一步，不然乘客會走掉', 3500); } }
      else if (G.stuck()) { deadAt = deadAt || now; if (now - deadAt > 450) lose(); }
      else deadAt = 0;
    }
  }
  function depart(e, now) {
    const paid = e.cap - (e.count || 0);
    G.slots[e.slot] = null; delete e.count; e.st = 'leave'; e.v = 60; deadAt = 0;
    if (G.timed && paid) { floats.push({ x: e.x, y: e.y - 34, text: '+' + paid * RULES.fare, t: 0 }); sfx.coin(); } else sfx.full();
    if (pending >= 0 && G.freeSlot() > 0) { const i = pending; pending = -1; tapBus(i, now); }
  }
  /* 倒數、生氣離開、空位等不到人的車開走 */
  function timers(dt, now) {
    G.tick(dt);
    const out = G.expire();
    if (out) {
      const [x, y] = qPos(out.i); gone.push({ c: out.c, x, y, t: 0 }); sfx.angry(); people(); deadAt = 0;
      save.angry++; store(); award(); // 失敗或重玩的關卡也算
      if (isBoss(N)) return bossFail();
    }
    for (const e of ents) if (e.st === 'park' && G.idle(e.slot) && !fly.some(f => f.bus === e.id)) depart(e, now);
  }
  function arrive(e) { e.st = 'park'; e.a = 270; e.k = PARK; e.x = slotX(e.slot); e.y = SLOT_Y; e.count = e.cap; G.slots[e.slot].arrived = true; }

  /* 隊伍兩排：前排由左往右，再折回後排 */
  const ROW = 18, GAPX = 19.6;
  function qPos(i) {
    const at = j => { const r = Math.floor(j / ROW), k = j % ROW; return [26 + (r % 2 ? ROW - 1 - k : k) * GAPX, 119 - r * 25]; };
    if (i < 0) return at(0);
    const a = at(Math.floor(i)), b = at(Math.floor(i) + 1), t = i % 1; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  /* ---------- 畫圖 ---------- */
  function scenery() {
    const L = -V.ox / V.u - 1, Rr = (V.w - V.ox) / V.u + 1;
    cx.fillStyle = '#7cc46b'; cx.fillRect(L, -V.top / V.u, Rr - L, V.h / V.u + 1);
    cx.fillStyle = '#72ba61'; for (let y = 0; y < V.h / V.u; y += 56) cx.fillRect(L, y - V.top / V.u, Rr - L, 28);
    cx.fillStyle = '#f1e4c8'; cx.fillRect(L, 58, Rr - L, 76); cx.fillStyle = '#d8c6a0'; cx.fillRect(L, 131, Rr - L, 5);
    cx.fillStyle = '#8c98b3'; cx.fillRect(L, 136, Rr - L, 70);
  }
  function drawPlay(now) {
    const r = V.road, L = G.level;
    scenery();
    /* 環場道路與停車場 */
    cx.fillStyle = '#8c98b3'; rr(cx, r.l - 13, r.t - 20, r.r - r.l + 26, r.b - r.t + 33, 16); cx.fill();
    cx.fillStyle = '#a7b2ca'; rr(cx, r.l + 11, r.t + 11, r.r - r.l - 22, r.b - r.t - 22, 12); cx.fill();
    cx.strokeStyle = 'rgba(255,255,255,.55)'; cx.lineWidth = 1.6; cx.setLineDash([9, 9]); rr(cx, r.l, r.t, r.r - r.l, r.b - r.t, 14); cx.stroke(); cx.setLineDash([]);
    /* 車位 */
    const full = G.freeSlot() < 0, locked = E.BASE_SLOTS + E.EXTRA_SLOTS;
    for (let s = 0; s <= locked; s++) {
      const x = slotX(s) - 21, vip = s === 0, lock = s > G.open;
      cx.fillStyle = vip ? '#f2a93b' : lock ? '#7d89a5' : full && now % 900 < 450 ? '#c26a7c' : '#6c7896'; rr(cx, x, 140, 42, 64, 8); cx.fill();
      cx.lineWidth = 1.8; cx.strokeStyle = lock ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.85)'; if (lock) cx.setLineDash([5, 4]); cx.stroke(); cx.setLineDash([]);
      cx.fillStyle = lock ? 'rgba(255,255,255,.75)' : '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      if (vip) { cx.font = '900 13px ui-rounded,system-ui,sans-serif'; cx.fillText('VIP', slotX(0), 173); }
      if (lock) { cx.font = '800 24px ui-rounded,system-ui,sans-serif'; cx.fillText('+', slotX(s), 173); }
    }
    /* 乘客 */
    const n = Math.min(G.left(), ROW * 2);
    for (let i = n - 1; i >= 0; i--) { if (i < ROW) continue; const [x, y] = qPos(i + qShift); drawPerson(G.queue[G.head + i], x, y, 0.94); }
    for (let i = Math.min(n, ROW) - 1; i >= 0; i--) { const [x, y] = qPos(i + qShift); drawPerson(G.queue[G.head + i], x, y, 0.94); }
    if (G.timed) patience(now);
    else if (G.left()) { const [x] = qPos(0); cx.fillStyle = '#22304f'; cx.beginPath(); cx.moveTo(x - 5, 129); cx.lineTo(x + 5, 129); cx.lineTo(x, 122.5); cx.fill(); }
    /* 車 */
    ents.forEach(e => { if (e.st !== 'emerge') drawShadow(e); });
    const list = ents.map(e => ({ y: e.st === 'emerge' ? e.y - 30 : e.y + (e.z ? 900 : 0) + (e.st === 'leave' ? 400 : 0), f: () => {
      if (e.hitBy && now > e.hitBy && now < e.hitBy + 220) { const x = e.x; e.x += Math.sin(now / 16) * 1.8; drawBus(e, now); e.x = x; } else drawBus(e, now);
      if (e.st === 'lift') copter(e, now); } }));
    L.garages.forEach((g, k) => list.push({ y: lot(g.x, g.y)[1], f: () => garage(g, k) }));
    list.sort((a, b) => a.y - b.y).forEach(o => o.f());
    /* 上車中的乘客 */
    fly.forEach(f => { const e = entOf(f.bus); if (!e) return; const t = Math.min(1, f.t); drawPerson(f.c, f.x + (e.x - f.x) * t, f.y + (e.y - 8 - f.y) * t - Math.sin(t * Math.PI) * 14, 0.94 - 0.3 * t); });
    drawGone();
    if (N === 1 && !over) { const e = ents.find(q => q.st === 'lot' && q.color === G.queue[G.head]); if (e && !fly.length) finger(e, now); }
    { const gs = gstep(), e = gs && gs.bus !== undefined && entOf(gs.bus); if (e) finger(e, now); }
    drawConf();
  }
  /* 前排每人腳下一條耐心條，最急的那位顯示秒數 */
  function patience(now) {
    const n = Math.min(E.ROW, G.left()), T = G.timed.wait; let low = 0;
    for (let i = 0; i < n; i++) {
      const p = G.patience(i), q = p / T, [x] = qPos(i + qShift); if (p < G.patience(low)) low = i;
      cx.fillStyle = 'rgba(34,48,79,.22)'; cx.fillRect(x - 7.5, 122.5, 15, 3.6);
      cx.fillStyle = q > 0.5 ? '#2fae4e' : q > 0.25 ? '#f08a1d' : '#e0302e'; cx.fillRect(x - 7.5, 122.5, 15 * q, 3.6);
    }
    if (n) {
      const p = G.patience(low), hot = p / T <= 0.25, [x0] = qPos(low + qShift), x = Math.max(19, x0), k = hot ? 1 + 0.08 * Math.sin(now / 70) : 1;
      cx.save(); cx.translate(x, 135); cx.scale(k, k); cx.fillStyle = hot ? '#e0302e' : '#22304f'; rr(cx, -14, -8, 28, 16, 8); cx.fill();
      cx.fillStyle = '#fff'; cx.font = '800 12.5px ui-rounded,system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(Math.ceil(p), 0, 0.6); cx.restore();
    }
  }
  function drawGone() {
    gone.forEach(p => {
      const x = p.x + p.t * 10, y = p.y - 6 - p.t * 22 - Math.abs(Math.sin(p.t * 16)) * 5; cx.globalAlpha = Math.max(0, Math.min(1, (1.1 - p.t) * 3)); drawPerson(p.c, x, y, 1.15);
      cx.fillStyle = '#e0302e'; cx.beginPath(); cx.arc(x + 9, y - 29, 8, 0, TAU); cx.fill(); cx.fillStyle = '#fff'; cx.font = '900 11px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('怒', x + 9, y - 28.500); cx.globalAlpha = 1;
    });
    floats.forEach(f => {
      cx.globalAlpha = Math.min(1, (1.1 - f.t) * 3); cx.font = '900 19px ui-rounded,system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = 4; cx.lineJoin = 'round'; cx.strokeStyle = '#22304f'; cx.fillStyle = '#ffd23f';
      cx.strokeText(f.text, f.x, f.y - f.t * 26 + 20); cx.fillText(f.text, f.x, f.y - f.t * 26 + 20); cx.globalAlpha = 1;
    });
  }
  function garage(g, k) {
    const [x, y] = lot(g.x, g.y), h = E.GARAGE / 2 * V.s, up = g.a === 270, z = 15 * V.s;
    cx.fillStyle = '#4d3a86'; rr(cx, x - h, y - h - (up ? 0 : 0), 2 * h, 2 * h, 5); cx.fill();
    cx.fillStyle = '#7a62c4'; rr(cx, x - h, y - h - z, 2 * h, 2 * h, 5); cx.fill();
    cx.fillStyle = '#957fdb'; rr(cx, x - h + 3, y - h - z + 3, 2 * h - 6, 2 * h - 6, 4); cx.fill();
    if (!up) { cx.fillStyle = '#241a45'; cx.fillRect(x - h * 0.72, y + h - z + 2, h * 1.44, z - 2); }
    cx.fillStyle = '#fff'; cx.font = '900 ' + 20 * V.s + 'px ui-rounded,system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(G.garageLeft(k), x, y - z + 1);
  }
  function copter(e, now) {
    const y = e.y - e.z - 46; cx.strokeStyle = '#22304f'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(e.x, y); cx.lineTo(e.x, e.y - e.z - 12); cx.stroke();
    cx.fillStyle = '#f2a93b'; cx.beginPath(); cx.ellipse(e.x, y, 15, 10, 0, 0, TAU); cx.fill(); cx.fillRect(e.x - 32, y - 3, 20, 4); cx.fillRect(e.x - 34, y - 8, 4, 10);
    cx.fillStyle = '#20304e'; cx.beginPath(); cx.ellipse(e.x + 7, y - 1, 6, 5, 0, 0, TAU); cx.fill();
    cx.fillRect(e.x - 1, y - 15, 2, 6); const w = 30 * Math.abs(Math.cos(now / 28)) + 4; cx.fillRect(e.x - w, y - 16, 2 * w, 2);
  }
  function finger(e, now) {
    const b = Math.abs(Math.sin(now / 260)) * 7, x = e.x + 5, y = e.y + 8 + b;
    cx.fillStyle = '#fff'; cx.strokeStyle = '#22304f'; cx.lineWidth = 2; cx.lineJoin = 'round';
    cx.beginPath(); cx.moveTo(x - 4, y + 3); cx.arc(x, y + 1, 4, Math.PI, 0); cx.lineTo(x + 4, y + 14); cx.lineTo(x + 14, y + 17); cx.quadraticCurveTo(x + 18, y + 19, x + 16, y + 25); cx.lineTo(x + 13, y + 36); cx.lineTo(x - 3, y + 36); cx.lineTo(x - 11, y + 23); cx.quadraticCurveTo(x - 10, y + 17, x - 4, y + 21); cx.closePath(); cx.fill(); cx.stroke();
  }
  function drawConf() { conf.forEach(p => { cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = COL[p.c][0]; cx.fillRect(-4, -2.5, 8, 5 * Math.abs(Math.cos(p.r * 1.7)) + 1); cx.restore(); }); }

  /* 主選單：公車來回跑 */
  const parade = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ id: -1, color: i, cap: [6, 10, 4, 6, 10, 4, 6, 10][i], lane: i % 3, nth: Math.floor(i / 3) }));
  function drawHome(now) {
    const L = -V.ox / V.u - 1, Rr = (V.w - V.ox) / V.u + 1, H = V.h / V.u, mid = H * 0.55, span = Math.max(620, Rr - L + 140);
    cx.fillStyle = '#7cc46b'; cx.fillRect(L, -99, Rr - L, H + 200); cx.fillStyle = '#72ba61'; for (let y = 0; y < H; y += 56) cx.fillRect(L, y - 40, Rr - L, 28);
    cx.fillStyle = '#f1e4c8'; cx.fillRect(L, mid - 96, Rr - L, 26); cx.fillStyle = '#8c98b3'; cx.fillRect(L, mid - 70, Rr - L, 140);
    cx.strokeStyle = 'rgba(255,255,255,.7)'; cx.lineWidth = 2.500; cx.setLineDash([16, 14]); [-23, 23].forEach(d => { cx.beginPath(); cx.moveTo(L, mid + d); cx.lineTo(Rr, mid + d); cx.stroke(); }); cx.setLineDash([]);
    for (let i = 0; i * 34 < Rr - L; i++) drawPerson((i * 5 + 2) % 9, L + 14 + i * 34, mid - 72 - Math.abs(Math.sin(now / 240 + i)) * 4, 1.05);
    const bs = parade.map(b => { const back = b.lane === 1; const q = (now * (0.07 + b.lane * 0.018) + b.nth * span / 3 + b.lane * 70) % span; return Object.assign({}, b, { x: back ? Rr + 70 - q : L - 70 + q, y: mid + (b.lane - 1) * 46 + 5, a: back ? 180 : 0, k: 1.15 }); });
    bs.forEach(drawShadow); bs.sort((a, b) => a.y - b.y).forEach(b => drawBus(b, now));
  }
  let last = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.04, (now - last) / 1000 || 0); last = now;
    if (!$('levels').hidden || !$('ach').hidden) return;
    cx.setTransform(V.dpr * V.u, 0, 0, V.dpr * V.u, V.ox * V.dpr, V.top * V.dpr);
    if (mode === 'home') return drawHome(now);
    step(dt, now);
    conf.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.r += p.w * dt; }); conf = conf.filter(p => p.y < V.H + 40);
    drawPlay(now);
  }

  /* ---------- 對話框 ---------- */
  function dialog(title, text, stars, buttons) {
    $('dT').textContent = title; $('dP').textContent = text; $('stars').innerHTML = $('dA').innerHTML = '';
    if (stars) for (let i = 0; i < 3; i++) $('stars').insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" class="' + (i < stars ? 'on' : '') + '"><path d="M12 2.500 15 9l7 .8-5.200 4.800L18.200 21.500 12 18l-6.200 3.500 1.400-6.900L2 9.800 9 9z"/></svg>');
    $('dB').innerHTML = '';
    buttons.forEach(([t, f, main]) => {
      const link = typeof f === 'string', b = document.createElement(link ? 'a' : 'button'); b.className = main ? 'big' : 'ghost'; b.textContent = t;
      if (link) { b.href = f; b.target = '_blank'; b.rel = 'noopener'; } // 開新分頁，遊戲畫面留著
      else b.onclick = () => { wake(); $('dlg').hidden = true; f(); };
      $('dB').append(b);
    });
    $('dlg').hidden = false;
  }
  function win() {
    over = true; sfx.win(); const st = G.stars(), n = N;
    save.stars[n] = Math.max(save.stars[n] || 0, st); save.max = Math.max(save.max, n + 1); store();
    confetti();
    const g = G; setTimeout(() => { if (G !== g || mode !== 'play') return; dialog('全部送達！', st === 3 ? '沒用道具，滿分過關' : '用了 ' + g.used + ' 次道具', st, [['下一關', () => start(n + 1), 1], ['再玩一次', () => start(n)]]); }, 1100);
  }
  function confetti() {
    for (let i = 0; i < 90; i++) conf.push({ x: Math.random() * 390, y: -Math.random() * 160, vx: Math.random() * 120 - 60, vy: 60 + Math.random() * 160, r: Math.random() * 6, w: Math.random() * 10 - 5, c: i % 8 });
  }
  /* 車資關卡結算 */
  function finish() {
    over = true; const n = N, g = G, r = G.ratio(), st = RULES.stars.filter(x => r >= x).length, got = G.head * RULES.fare;
    if (!st) { sfx.lose(); return later(g, () => dialog('車資太少', '只收到 ' + Math.floor(r * 100) + '%，至少要 ' + RULES.stars[0] * 100 + '% 才能過關', 0, [['重玩這一關', () => start(n), 1]])); }
    sfx.win(); save.stars[n] = Math.max(save.stars[n] || 0, st); save.max = Math.min(RULES.lastLevel, Math.max(save.max, n + 1)); save.money += got;
    const sec = G.clock; save.time[n] = Math.min(save.time[n] || 9999, sec);
    if (G.used) save.dirty[n] = 1; else save.clean[n] = 1;
    let text = '收到 ' + Math.floor(r * 100) + '% 車資，賺 ' + got + '\n用時 ' + (Math.floor(sec * 10) / 10).toFixed(1) + ' 秒' + (G.lostCount ? '\n有 ' + G.lostCount + ' 位乘客生氣走了' : '');
    if (isBoss(n) && !save.boss[n]) {
      const k = Object.keys(ITEM)[Math.floor(Math.random() * 3)]; save.boss[n] = 1; G.tools[k]++; text += '\n魔王關獎勵：' + ITEM[k] + ' 1 個';
    }
    hud(); confetti(); award();
    const cheer = RULES.congrats[n]; if (cheer) [1200, 2400, 3600, 4800].forEach(t => setTimeout(() => { if (G === g) confetti(); }, t));
    later(g, () => { dialog(cheer || (isBoss(n) ? '魔王關過關！' : r >= 1 ? '全部送達！' : '過關！'), text, st,
      n === RULES.lastLevel ? [RULES.finalLink.concat(1), ['再玩一次', () => start(n)], ['回主選單', home]] : [['下一關', () => start(n + 1), 1], ['再玩一次', () => start(n)]]);
      showFresh(); });
  }
  function bossFail() {
    over = true; sfx.lose(); const n = N;
    later(G, () => dialog('魔王關失敗', '有乘客生氣走了\n要收到 100% 車資才能過關', 0, [['重玩這一關', () => start(n), 1], ['回主選單', home]]));
  }
  const later = (g, f) => setTimeout(() => { if (G === g && mode === 'play') f(); }, 1100);
  /* 沒有道具時用車資買，買了直接用；開著視窗時倒數暫停 */
  function shop(k, use) {
    over = true; setVip(false); const p = RULES.price[k], back = () => { over = false; };
    if (save.money < p) return dialog('車資不夠', ITEM[k] + '要 ' + p + '，錢包有 ' + save.money, 0, [['知道了', back, 1]]);
    dialog('買一個' + ITEM[k] + '？', '花 ' + p + '，錢包有 ' + save.money, 0, [['購買並使用', () => { over = false; save.money -= p; G.tools[k]++; hud(); use(); }, 1], ['先不要', back]]);
  }
  const withShop = (k, use) => () => { if (G.free === k) { use(); if (guide) guideNext(); } else if (G.timed && !G.tools[k]) shop(k, use); else use(); };
  function lose() {
    over = true; sfx.lose(); const b = [];
    b.push(['退一步', doUndo, 1]);
    if (G.tools.slot) b.push(['加一個車位', () => { over = false; useSlot(); }]);
    if (G.tools.sort) b.push(['重排隊伍', () => { over = false; useSort(); }]);
    b.push(['重玩這一關', () => start(N)]);
    dialog('車位塞滿了', '停著的車都載不到最前面的乘客', 0, b);
  }
  function doUndo() { if (!undo.length) return; save.undos++; store(); award(); G.restore(undo.pop()); over = false; setVip(false); rebuild(); sfx.tool(); }
  function useSlot() { const s = G.snapshot(); if (G.addSlot()) { undo.push(s); deadAt = 0; sfx.tool(); hud(); } }
  function useSort() {
    const s = G.snapshot();
    if (G.sortQueue()) { undo.push(s); deadAt = 0; sfx.tool(); hud(); }
  }

  /* ---------- 成就 ---------- */
  const ACH = window.ACHIEVEMENTS, toasts = []; let toasting = false;
  function toast(t) {
    if (t) toasts.push(t); if (toasting || !toasts.length) return;
    toasting = true; const e = $('toast'); e.textContent = toasts.shift(); e.classList.add('on');
    setTimeout(() => { e.classList.remove('on'); setTimeout(() => { toasting = false; toast(); }, 350); }, 2600);
  }
  /* 達成後就永久保留，之後把錢花掉也不會消失 */
  function award(quiet) {
    const got = ACH.filter(a => !save.ach[a.id] && a.now(save) >= a.goal); if (!got.length) return;
    got.forEach(a => { save.ach[a.id] = 1; if (!quiet) save.fresh.push(a.id); }); store();
    if (quiet) toast('已達成 ' + got.length + ' 個成就');
  }
  const MEDAL = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 27 8 45l8-3 5 5 4-13zM35 27l5 18-8-3-5 5-4-13z"/><circle cx="24" cy="19" r="17"/><path fill="#fff" d="m24 8 3.300 7 7.700.9-5.700 5.200 1.500 7.600L24 24.900l-6.800 3.800 1.500-7.600L13 15.900l7.700-.9z"/></svg>';
  /* 過關畫面列出新獲得的成就 */
  function showFresh() {
    ACH.filter(a => save.fresh.includes(a.id)).forEach(a => {
      const c = el('div', 'ach done'), d = el('div'); c.innerHTML = MEDAL; d.append(el('p', '', '獲得成就'), el('h3', '', a.name)); c.append(d); $('dA').append(c);
    });
    if (save.fresh.length) { save.fresh = []; store(); sfx.coin(); }
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function achPage() {
    const box = $('achList'), done = a => !!save.ach[a.id], num = v => Math.floor(v).toLocaleString('en-US');
    $('achT').textContent = '成就 ' + ACH.filter(done).length + '/' + ACH.length; $('achHide').checked = !!save.hideDone; box.innerHTML = '';
    ACH.filter(a => !(save.hideDone && done(a))).forEach(a => {
      const c = el('article', 'ach' + (done(a) ? ' done' : '')), d = el('div'), h = el('h3', '', a.name), now = Math.min(a.goal, a.now(save));
      c.innerHTML = MEDAL;
      if (done(a)) h.append(el('small', '', '已完成')); d.append(h, el('p', '', a.how));
      if (!done(a)) {
        const m = el('div', 'meter'), i = el('i'), b = el('b'); b.style.width = now / a.goal * 100 + '%'; i.append(b);
        m.append(i, el('span', '', num(now) + ' / ' + num(a.goal) + (a.unit ? ' ' + a.unit : ''))); d.append(m);
        (a.redo ? a.redo(save) : []).filter(g => g.levels.length).forEach(g => {
          const r = el('section', 'redo'), row = el('div'); r.append(el('h4', '', g.title), row); d.append(r);
          g.levels.forEach(n => { const k = el('button', '', n); k.setAttribute('aria-label', '重玩第 ' + n + ' 關'); k.onclick = () => { wake(); start(n); }; row.append(k); });
        });
      }
      c.append(d); box.append(c);
    });
    if (!box.children.length) box.append(el('p', '', '全部成就都完成了！'));
    $('home').hidden = true; $('ach').hidden = false;
  }

  /* ---------- 操作 ---------- */
  cv.addEventListener('pointerdown', ev => {
    wake(); if (mode !== 'play' || over) return;
    const x = (ev.clientX - V.ox) / V.u, y = (ev.clientY - V.top) / V.u, now = performance.now();
    if (y > 138 && y < 206) { if (guide && !(gstep() && gstep().tool === 'slot')) return; for (let s = G.open + 1; s <= E.BASE_SLOTS + E.EXTRA_SLOTS; s++) if (Math.abs(x - slotX(s)) < 27) return withShop('slot', useSlot)(); return; }
    let best = null, bd = 1e9;
    ents.forEach(e => {
      if (e.st !== 'lot') return;
      const dx = x - e.x, dy = y - (e.y - ZH * e.k * 0.6), c = Math.cos(e.a * RAD), n = Math.sin(e.a * RAD);
      const ox = Math.max(0, Math.abs(dx * c + dy * n) - E.LEN[e.cap] * e.k / 2), oy = Math.max(0, Math.abs(-dx * n + dy * c) - E.BW * e.k / 2);
      const d = Math.hypot(ox, oy) * 100 + Math.abs(-dx * n + dy * c);
      if (Math.hypot(ox, oy) < 9 && d < bd) { bd = d; best = e; }
    });
    if (guide && !(gstep() && best && gstep().bus === best.id)) return;
    if (best) tapBus(best.id, now);
  });
  const btn = (id, f) => { $(id).onclick = () => { wake(); f(); }; };
  const live = f => () => { if (!over) f(); };
  btn('tUndo', live(doUndo)); btn('tSlot', live(withShop('slot', useSlot))); btn('tSort', live(() => {
    if (G.sortPlan()) return withShop('sort', useSort)();
    sfx.bump(); notice(G.slots.some(Boolean) ? '車位上的車要載的人\n已經排在最前面了' : '先把車開進車位，\n再把同色乘客排到前面', 2600); // 不扣道具
  })); btn('tVip', live(() => (vipMode ? setVip(false) : withShop('vip', () => setVip(true))())));
  btn('bRestart', live(() => start(N)));
  btn('bPlay', () => start(save.max));
  function home() { mode = 'home'; $('home').hidden = false; $('ui').hidden = $('levels').hidden = $('ach').hidden = $('dlg').hidden = true; $('achN').textContent = ACH.filter(a => save.ach[a.id]).length + '/' + ACH.length; $('bPlay').textContent = save.max > 1 ? '玩第 ' + save.max + ' 關' : '開始'; }
  btn('bHome', home); btn('bBack', home); btn('bAchBack', home); btn('bAch', () => { achPage(); $('achList').scrollTop = 0; });
  $('achHide').onchange = e => { save.hideDone = e.target.checked; store(); achPage(); };
  btn('bLevels', () => {
    const g = $('grid'), n = RULES.lastLevel; g.innerHTML = '';
    for (let i = 1; i <= n; i++) {
      const b = document.createElement('button'), s = document.createElement('small'); b.textContent = i; s.textContent = '★'.repeat(save.stars[i] || 0); b.append(s);
      if (i % 5 === 0) b.className = 'hard'; b.disabled = i > save.max; b.onclick = () => { wake(); start(i); }; g.append(b);
    }
    $('home').hidden = true; $('levels').hidden = false;
    const cur = g.children[save.max - 1]; if (cur) cur.scrollIntoView({ block: 'center' });
  });
  const muteUi = () => $('bSound').classList.toggle('muted', save.mute);
  btn('bSound', () => { save.mute = !save.mute; store(); muteUi(); wake(); });
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && vipMode) setVip(false); });
  addEventListener('resize', resize);
  window.__bus = { get g() { return G; }, get ents() { return ents; }, V, start, get over() { return over; } };
  muteUi(); $('ui').hidden = false; award(true); resize(); home(); requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:' && /github\.io$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
