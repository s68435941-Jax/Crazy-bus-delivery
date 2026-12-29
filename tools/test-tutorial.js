// 照引導玩第 2 到 4 關（需要 playwright）：node tools/test-tutorial.js [截圖資料夾]
const { chromium } = require('playwright'), path = require('path'), dir = process.argv[2];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const play = async (n, w, h) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true })).newPage();
    p.on('pageerror', e => ok(false, e.message)); await p.goto('file://' + path.join(__dirname, '../index.html'));
    // 庫存歸零也要能過教學；驗證道具不扣
    await p.evaluate(() => { const k = 'crazy-bus-delivery', s = JSON.parse(localStorage.getItem(k)); s.items = { slot: 0, sort: 0, vip: 0 }; localStorage.setItem(k, JSON.stringify(s)); }); await p.reload();
    await p.evaluate(n => __bus.start(n), n); let shot = 0;
    const snap = async () => { if (dir) { await p.waitForTimeout(350); await p.screenshot({ path: `${dir}/g${n}-${shot++}.png` }); } };
    const at = i => p.evaluate(i => { const e = __bus.ents.find(e => e.id === i && e.st === 'lot'), V = __bus.V; return e ? [V.ox + e.x * V.u, V.top + (e.y - 8 * e.k) * V.u] : null; }, i);
    const state = () => p.evaluate(() => { const g = __bus.g; return JSON.stringify([g.inLot, g.open, g.queue, g.tools, g.used]); });
    const guide = await p.evaluate(() => __bus.g.level.guide), btn = { slot: '#tSlot', sort: '#tSort', vip: '#tVip' };
    for (const s of guide) {
      await p.waitForFunction(t => document.getElementById('hint').textContent === t && document.getElementById('hint').classList.contains('on'), s.text, { timeout: 15000 }); await snap();
      const before = await state(); // 亂點其他東西都不能有反應
      for (let i = 0; i < await p.evaluate(() => __bus.g.level.buses.length); i++) if (i !== s.bus) { const q = await at(i); if (q) await p.touchscreen.tap(...q); }
      for (const k in btn) if (k !== s.tool) ok(await p.locator(btn[k]).isDisabled(), `第 ${n} 關「${s.text.replace('\n', '')}」時 ${k} 按不動`);
      ok(await state() === before && await p.evaluate(() => __bus.g.clock) === 0, '　亂點沒反應、倒數沒開始');
      if (s.tool) await p.locator(btn[s.tool]).tap({ force: true }); else await p.touchscreen.tap(...await at(s.bus));
    }
    await snap(); ok(await p.evaluate(() => __bus.g.used === 0 && Object.values(__bus.g.tools).every(v => v === 0)), `第 ${n} 關教學道具不扣庫存、不算用過`);
    for (let k = 0; k < 40 && !await p.locator('#dlg').isVisible(); k++) {
      const i = await p.evaluate(() => { const g = __bus.g, c = g.level.buses.map((b, i) => i).filter(i => g.canExit(i)); return c.find(i => g.level.buses[i].color === g.queue[g.head]) ?? -1; });
      const q = i >= 0 && await at(i); if (q) await p.touchscreen.tap(...q); await p.waitForTimeout(500);
    }
    const s = await p.evaluate(() => JSON.parse(localStorage.getItem('crazy-bus-delivery')));
    ok(s.stars[n] === 3 && s.clean[n] === 1, `第 ${n} 關照引導玩完 3 星，記為沒用道具`);
  };
  await Promise.all([play(2, 390, 664), play(3, 375, 553), play(4, 390, 763)].map(q => q.catch(e => ok(false, e.message.split('\n')[0]))));
  await b.close();
})();
