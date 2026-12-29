// 測試成就系統（需要 playwright）：node tools/test-achievements.js
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ok = (c, m) => {
    console.log(c ? 'PASS' : 'FAIL', m);
    if (!c) process.exitCode = 1;
  };
  const open = async (sv, w = 390) => {
    const c = await b.newContext({ viewport: { width: w, height: 664 }, deviceScaleFactor: 2, hasTouch: true });
    const p = await c.newPage();
    p.on('pageerror', (e) => console.log('ERR', e.message));
    await p.goto('file://' + require('path').join(__dirname, '../index.html'));
    if (sv) {
      await p.evaluate((s) => localStorage.setItem('crazy-bus-delivery', JSON.stringify(s)), sv);
      await p.reload();
    }
    return p;
  };
  const S = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('crazy-bus-delivery')));
  const win = async (p, n, o = {}) => {
    await p.evaluate(
      ([n, o]) => {
        __bus.start(n);
        const g = __bus.g;
        if (o.used) g.used = 1;
        g.clock = o.t ?? 40;
        g.head = g.queue.length;
      },
      [n, o],
    );
    await p.waitForSelector('#dlg:not([hidden])');
  };
  const base = { max: 18, stars: { 1: 3, 2: 3 }, money: 9900, items: { slot: 1, sort: 1, vip: 1 }, boss: {}, trial: 100, mute: true };
  await Promise.all([
    (async () => {
      const p = await open(base);
      await p.waitForTimeout(600);
      let s = await S(p);
      ok(s.ach.driver5 && s.ach.driver15 && !s.ach.driver25, '舊進度會補發通關成就');
      await win(p, 3, { used: 1 });
      await p.waitForTimeout(300);
      s = await S(p);
      ok(s.dirty[3] && !s.clean[3] && s.ach.money1, '用道具有記錄；存到 1 萬達成');
      await p.waitForTimeout(2900);
      ok((await p.locator('#dA').innerText()).includes('第一桶金'), '過關畫面顯示新成就');
      await win(p, 4, { t: 12 });
      ok((await p.locator('#dA').innerText()) === '', '顯示過的不會再出現');
      s = await S(p);
      ok(s.clean[4] && s.time[4] === 12, '不用道具與秒數有記錄 ' + s.time[4]);
      await p.locator('#dB').getByText('再玩一次').tap();
      await p.locator('#bHome').tap();
      await p.locator('#bAch').tap();
      await p.waitForTimeout(3200);
      const secs = await p.locator('.redo').allInnerTexts();
      console.log(JSON.stringify(secs));
      await p.locator('.redo').first().scrollIntoViewIfNeeded();
      await p.locator('#achHide').tap();
      ok((await p.locator('.ach.done').count()) === 0 && (await p.locator('.ach').count()) === 10, '隱藏已完成');
      await p.reload();
      await p.locator('#bAch').tap();
      ok((await p.locator('.ach').count()) === 10, '隱藏設定會記住');
      await p.locator('.redo button').first().tap();
      ok((await p.locator('#lvlName').textContent()).includes('第 3 關'), '點關卡直接重刷');
      await win(p, 3, {});
      s = await S(p);
      ok(s.clean[3], '重刷後消掉');
      await p.locator('#dB').getByText('再玩一次').tap();
      await p.locator('#bHome').tap();
      await p.locator('#bAch').tap();
      ok(!(await p.locator('.redo').allInnerTexts()).join().includes('用了道具'), '清單不再列出');
    })(),
    (async () => {
      const all = {};
      for (let i = 1; i < 40; i++) all[i] = 1;
      const t = {};
      for (let i = 1; i < 10; i++) t[i] = 20;
      const p = await open({ ...base, max: 40, stars: all, clean: all, time: t, money: 59000, undos: 499, angry: 100, ach: { money1: 1, money5: 1 } });
      await win(p, 40, { t: 29 });
      let s = await S(p);
      await p.waitForTimeout(900);
      ok((await p.locator('#dA .ach').count()) === 4, '第 40 關一次列出 4 個');
      ok(s.ach.driver40 && s.ach.stingy && s.ach.fast && s.ach.money15, '大師、你真摳、手速、郭台銘 ' + s.money);
      await p.locator('#dB').getByText('再玩一次').tap();
      const xy = await p.evaluate(() => {
        const g = __bus.g,
          V = __bus.V,
          i = g.level.buses.findIndex((b, i) => g.canExit(i)),
          e = __bus.ents.find((e) => e.id === i);
        return [V.ox + e.x * V.u, V.top + (e.y - 8 * e.k) * V.u];
      });
      await p.touchscreen.tap(...xy);
      await p.locator('#tUndo').tap();
      s = await S(p);
      ok(s.undos === 500 && s.ach.undo, '退一步 500 次');
      await win(p, 6);
      ok((await p.locator('#dA').innerText()).includes('退一步來說'), '關卡中達成的，下次過關才顯示');
      await p.locator('#dB').getByText('再玩一次').tap();
      await p.locator('#bHome').tap();
      await p.locator('#bAch').tap();
      await p.locator('#achHide').tap();
      ok((await p.locator('#achList').innerText()).includes('全部'), '全部完成');
    })(),
    (async () => {
      const p = await open(null);
      await p.waitForTimeout(300);
      ok((await p.locator('#toast.on').count()) === 0 && (await p.locator('#achN').textContent()) === '0/13', '新玩家 0/13');
      // 真的讓乘客等到生氣：一般關走 9 人，重玩後在魔王關再走 1 人
      const out = async (n, k) => {
        await p.evaluate(n => { __bus.start(n); __bus.g.started = true; }, n); await p.waitForTimeout(100);
        for (let i = 0; i < 200 && (await p.evaluate(() => __bus.g.lostCount)) < k; i++) { await p.evaluate(() => { __bus.g.clock += 30; }); await p.waitForTimeout(40); }
      };
      await out(6, 9); const a9 = await S(p); await out(10, 1); const a10 = await S(p);
      ok(a9.angry >= 9 && a10.angry === a9.angry + 1 && a10.ach.angry10 && !a10.ach.angry30, '生氣人數跨關累計，失敗的魔王關也算 ' + a10.angry);
      await win(p, 7); ok((await p.locator('#dA').innerText()).includes('載得不錯下次別載了?'), '過關畫面顯示生氣成就');
      await p.locator('#dB').getByText('再玩一次').tap();
      await p.evaluate(() => __bus.start(6));
      await p.locator('#tSlot').tap();
      ok((await p.evaluate(() => __bus.g.used)) === 1, '用道具計數');
      await p.locator('#tUndo').tap();
      ok((await p.evaluate(() => __bus.g.used)) === 0, '退回道具就不算用過');
    })(),
  ]);
  await b.close();
})();
