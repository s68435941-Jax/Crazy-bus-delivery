// 用真的瀏覽器點擊試玩（需要 playwright）：node tools/playtest.js
const { chromium } = require('playwright'), path = require('path'), E = require('../engine.js');
const url = 'file://' + path.join(__dirname, '../index.html'), errs = [], out = []; let b2;
const only = process.argv[2] === 'pace'; // node tools/playtest.js pace：只跑節奏測試
const PACE = [[2, 4, 1], [5, 4, 1], [8, 4, 1], [10, 4, 1], [15, 4, 1], [32, 4, 1], [5, 5, 0], [10, 5, 0], [25, 5, 0]];
const ok = (c, m) => { out.push((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const open = async (w = 390, h = 664) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true })).newPage();
    p.on('pageerror', e => errs.push(e.message)); await p.goto(url); return p;
  };
  const tap = async (p, i) => {
    await p.waitForFunction(i => { const e = __bus.ents.find(e => e.id === i); return e && e.st === 'lot'; }, i, { timeout: 8000 });
    const q = await p.evaluate(i => { const e = __bus.ents.find(e => e.id === i), V = __bus.V; return [V.ox + e.x * V.u, V.top + (e.y - 8 * e.k) * V.u]; }, i);
    await p.touchscreen.tap(q[0], q[1]);
  };
  const settled = p => p.waitForFunction(() => __bus.over || (__bus.ents.every(e => e.st === 'lot' || e.st === 'park') && __bus.g.target() < 0), null, { timeout: 30000 });
  const dlg = p => p.locator('#dT').textContent();
  const solve = async (n, w, h) => {
    const p = await open(w, h); await p.evaluate(n => __bus.start(n), n);
    const sol = await p.evaluate(() => __bus.g.level.solution);
    for (const i of sol) { await tap(p, i); await p.waitForFunction(i => !__bus.g.inLot[i], i, { timeout: 5000 }); await settled(p); }
    await p.waitForSelector('#dlg:not([hidden])', { timeout: 20000 });
    ok(await dlg(p) === '全部送達！', `第 ${n} 關照解法點完會過關 (${w}x${h})`); return p;
  };
  await Promise.all((only ? [
    ...PACE.map(async ([n, pace, full]) => { // 用固定節奏玩（遊戲時間，兩倍速播放）
      const c = await b.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
      await p.addInitScript(() => { const r = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance); window.requestAnimationFrame = f => r(t => f(t * 2)); performance.now = () => now() * 2; });
      await p.goto(url); await p.evaluate(n => __bus.start(n), n);
      await p.evaluate(pace => { // 在頁面裡照遊戲時鐘點，不受測試程式延遲影響
        const order = Engine.waitFor(__bus.g.level, RULES.pace).order.slice(); let next = 0;
        const f = () => {
          const g = __bus.g, V = __bus.V, e = __bus.ents.find(e => e.id === order[0]);
          if (__bus.over || !order.length) return;
          if (g.clock >= next && g.freeSlot() > 0 && e && e.st === 'lot') {
            document.getElementById('cv').dispatchEvent(new PointerEvent('pointerdown', { clientX: V.ox + e.x * V.u, clientY: V.top + (e.y - 8 * e.k) * V.u }));
            if (!g.inLot[order[0]]) { order.shift(); next = g.clock + pace; }
          }
          requestAnimationFrame(f);
        }; f();
      }, pace);
      await p.waitForSelector('#dlg:not([hidden])', { timeout: 200000 });
      const lost = await p.evaluate(() => __bus.g.lostCount), sv = await p.evaluate(() => JSON.parse(localStorage.getItem('crazy-bus-delivery')));
      ok(full ? lost === 0 && sv.stars[n] === 3 : lost > 0, `第 ${n} 關每 ${pace} 秒開一台：走掉 ${lost} 人（${full ? '應該 100%' : '應該有人走掉'}）`);
    }),
  ] : [
    solve(1, 390, 664), solve(2, 375, 553), solve(101, 430, 800), solve(103, 1280, 800),
    (async () => { // 車資規則：生氣離開、魔王失敗、星數、購買、退一步
      const p = await open(), later = s => p.evaluate(s => { __bus.g.clock += s; }, s), store = () => p.evaluate(() => JSON.parse(localStorage.getItem('crazy-bus-delivery')));
      await p.evaluate(() => { RULES.wait[4] = 25; RULES.wait[10] = 20; __bus.start(4); }); await p.waitForTimeout(1500);
      ok(await p.evaluate(() => __bus.g.clock) === 0, '還沒動第一台車，倒數不會開始');
      const [a, b] = await p.evaluate(() => { const g = __bus.g, h = g.queue[0], c = g.level.buses.map((b, i) => i).filter(i => g.canExit(i)); return [c.find(i => g.level.buses[i].color === h), c.find(i => g.level.buses[i].color !== h)]; });
      await tap(p, b); await settled(p); await tap(p, a); await settled(p); await p.waitForTimeout(400);
      const h0 = await p.evaluate(() => [__bus.g.head, __bus.g.clock]); await p.locator('#tUndo').tap(); await p.waitForTimeout(50);
      const h1 = await p.evaluate(() => [__bus.g.head, __bus.g.clock]); ok(h1[0] < h0[0] && h1[1] >= h0[1], '退一步：乘客下車，倒數不倒轉');
      await later(20); await p.waitForTimeout(100); await p.screenshot({ path: '/tmp/t/hurry.png' }); await later(8); await p.waitForTimeout(2600); await p.screenshot({ path: '/tmp/t/angry.png' });
      const lost = await p.evaluate(() => __bus.g.lostCount); ok(lost >= 2 && lost <= 4, '歸零後一位一位離開 (' + lost + ')');
      await p.locator('#tUndo').tap(); ok(await p.evaluate(() => __bus.g.left() + __bus.g.lostCount + __bus.g.head === __bus.g.level.queue.length) && await p.evaluate(() => __bus.g.lostCount) >= lost, '退一步不會讓走掉的人回來');
      for (const [r, st] of [[0.09, 0], [0.12, 1], [0.6, 2], [0.99, 2]]) { // 直接設定收到幾成，看結算
        await p.evaluate(r => { localStorage.removeItem('x'); __bus.start(9); const g = __bus.g, all = g.level.queue.length; g.head = Math.ceil(all * r); g.queue.length = g.head; g.pid.length = g.head; g.lostCount = all - g.head; }, r);
        await p.waitForSelector('#dlg:not([hidden])', { timeout: 5000 }); const got = await p.locator('#stars .on').count(); ok(got === st, `收到 ${r * 100}% 車資是 ${st} 星`); if (r === 0.6) await p.screenshot({ path: '/tmp/t/two.png' });
        await p.locator('#dB button').last().tap();
      }
      const m0 = (await store()).money; await p.evaluate(() => __bus.start(6));
      await p.locator('#tSlot').tap(); await p.waitForTimeout(100); ok((await store()).items.slot === 0 && await p.evaluate(() => __bus.g.open) === 5, '用掉道具會扣庫存'); await p.screenshot({ path: '/tmp/t/shop0.png' });
      await p.locator('#tSlot').tap(); ok((await dlg(p)).includes('買一個'), '沒庫存時跳出購買'); await p.screenshot({ path: '/tmp/t/shop.png' });
      await p.getByText('購買並使用').tap(); await p.waitForTimeout(100); ok((await store()).money === m0 - 800 && await p.evaluate(() => __bus.g.open) === 6, '購買扣車資並直接使用');
      await p.locator('#tUndo').tap(); await p.waitForTimeout(100); ok((await store()).items.slot === 1 && await p.evaluate(() => __bus.g.open) === 5, '退一步會退回道具');
      await p.evaluate(() => __bus.start(10)); await tap(p, b2 = await p.evaluate(() => { const g = __bus.g; return g.level.buses.findIndex((b, i) => g.canExit(i) && b.color !== g.queue[0]); })); await settled(p); await later(21);
      await p.waitForSelector('#dlg:not([hidden])', { timeout: 5000 }); ok(await dlg(p) === '魔王關失敗', '魔王關有人走掉就失敗'); await p.screenshot({ path: '/tmp/t/bossfail.png' });
      await p.evaluate(() => __bus.start(4)); await tap(p, a); await p.waitForTimeout(1500); // 完全不管，最後要能結算，不會卡死
      for (let k = 0; k < 100 && !await p.locator('#dlg').isVisible(); k++) { await later(30); await p.waitForTimeout(120); }
      ok(await p.locator('#dlg').isVisible(), '放著不管也會結算，不會卡死');
      await p.evaluate(() => __bus.start(101)); ok(await p.evaluate(() => !__bus.g.timed && __bus.g.tools.slot === 2 && document.getElementById('fare').hidden), '第 101 關維持原本規則');
    })(),
    (async () => { // 主選單 -> 過關 -> 存檔
      const p = await open(); await p.locator('#bPlay').tap();
      for (const i of [0, 1, 2]) await tap(p, i); // 連點不等
      await p.waitForSelector('#dlg:not([hidden])', { timeout: 15000 }); await p.screenshot({ path: '/tmp/t/win.png' });
      await p.reload(); ok((await p.locator('#bPlay').textContent()).includes('2'), '過關後重新整理，進度還在');
      await p.locator('#bLevels').tap(); ok(await p.locator('#grid button:enabled').count() === 2, '選關頁只開放已解鎖的關卡'); await p.screenshot({ path: '/tmp/t/levels.png' });
    })(),
    (async () => { // 故意塞滿 -> 失敗 -> 退一步 -> 道具
      const p = await open(); await p.evaluate(() => __bus.start(130));
      for (let k = 0; k < 40; k++) {
        await settled(p); if (await p.evaluate(() => __bus.over || __bus.g.stuck())) break;
        const i = await p.evaluate(() => { const g = __bus.g, c = g.level.buses.map((b, i) => i).filter(i => g.canExit(i)); return c.find(i => g.level.buses[i].color !== g.queue[g.head] && !g.slots.some(v => v && g.level.buses[v.bus].color === g.level.buses[i].color)) ?? c[0]; });
        await tap(p, i);
      }
      await p.waitForSelector('#dlg:not([hidden])', { timeout: 8000 }); ok(await dlg(p) === '車位塞滿了', '車位塞滿會跳出失敗'); await p.screenshot({ path: '/tmp/t/lose.png' });
      await p.getByText('退一步').last().tap(); await p.waitForTimeout(300);
      ok(await p.evaluate(() => !__bus.over && __bus.g.freeSlot() > 0), '退一步後可以繼續');
      await p.locator('#tSlot').tap(); ok(await p.evaluate(() => __bus.g.open) === E.BASE_SLOTS + 1, '加車位');
      const left = await p.evaluate(() => __bus.g.left()); await p.locator('#tSort').tap(); await p.waitForTimeout(3000); ok(await p.evaluate(() => __bus.g.left()) < left, '排隊伍後乘客會上車');
      const blocked = await p.evaluate(() => { const g = __bus.g; return g.level.buses.findIndex((b, i) => g.present(i) && !g.canExit(i)); });
      await tap(p, blocked); await p.waitForTimeout(900); ok(await p.evaluate(i => __bus.g.inLot[i], blocked), '被擋住的車開不走');
      await p.locator('#tVip').tap(); await tap(p, blocked); await p.waitForTimeout(450); await p.screenshot({ path: '/tmp/t/vip.png' }); ok(await p.evaluate(i => !__bus.g.inLot[i], blocked), '直升機可以吊走被擋住的車');
    })(),
    ...[17, 40, 105, 110].map(async n => { // 亂點、亂退，檢查人數永遠對得上
      const p = await open(); await p.evaluate(n => __bus.start(n), n); let bad = 0, wins = 0;
      const t = Date.now(); let k = 0;
      while (Date.now() - t < 25000) {
        k++; const c = await p.evaluate(() => __bus.g.level.buses.map((b, i) => i).filter(i => __bus.g.canExit(i) && __bus.ents.some(e => e.id === i && e.st === 'lot')));
        if (await p.locator('#dlg').isVisible()) { if (/全部送達|過關！|恭喜/.test(await dlg(p))) { wins++; break; } await p.locator('#dB button').nth(k % 2).tap(); }
        else if (k % 9 === 0 && await p.locator('#tUndo').isEnabled()) await p.locator('#tUndo').tap({ timeout: 500 }).catch(() => {});
        else if (c.length) { const q = await p.evaluate(i => { const e = __bus.ents.find(e => e.id === i), V = __bus.V; return e && [V.ox + e.x * V.u, V.top + (e.y - 8 * e.k) * V.u]; }, c[k * 7 % c.length]); if (q) await p.touchscreen.tap(q[0], q[1]); }
        bad += await p.evaluate(() => { const g = __bus.g, d = {}; if (g.timed) return g.left() + g.lostCount + g.head === g.level.queue.length && g.pid.length === g.queue.length && new Set(g.pid).size === g.pid.length ? 0 : 1; g.level.buses.forEach((b, i) => { if (g.inLot[i]) d[b.color] = (d[b.color] || 0) + b.cap; }); g.slots.forEach(v => { if (v) { const b = g.level.buses[v.bus]; d[b.color] = (d[b.color] || 0) + b.cap - v.filled; } }); g.queue.slice(g.head).forEach(c => { d[c] = (d[c] || 0) - 1; }); return Object.values(d).some(v => v) ? 1 : 0; });
        await p.waitForTimeout(60);
      }
      ok(bad === 0, `第 ${n} 關亂點 ${k} 次，人數始終對得上`);
    })
  ]).map(q => q.catch(e => ok(false, e.message.split('\n')[0] + (e.stack.match(/playtest.js:\d+/) || '')))));
  ok(!errs.length, '沒有程式錯誤 ' + errs.slice(0, 3).join('|')); console.log(out.join('\n')); await b.close();
})();
