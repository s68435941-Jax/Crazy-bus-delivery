// 每關在指定倒數秒數下，最慢可以幾秒開一台車還拿得到 100% 車資（照著已知解法玩）。node tools/wait-times.js
const fs = require('fs'), path = require('path'), E = require('../engine.js'), R = require('../rules.js'), solve = require('./solve.js');
const w = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../levels.js'), 'utf8'))(w);
/* 回傳走掉的人數；開車、上車、離開的時間跟 game.js 相近 */
function play(l, order, pace, wait) {
  const g = new E.Game(l, { wait, leaveGap: R.leaveGap, tools: {} }), sol = order.slice(), due = [], free = []; let next = 0, bt = 0; const dt = 0.02;
  for (let t = 0; !g.won() && t < 600; t += dt) {
    if (sol.length && t >= next && g.freeSlot() > 0) { const s = g.take(sol.shift()); if (s < 0) return 999; g.started = true; due.push([t + 1.4, s]); next = t + pace; }
    due.forEach(d => { if (d[1] >= 0 && d[0] <= t) { g.slots[d[1]].arrived = true; d[1] = -1; } });
    if (t >= bt) { const s = g.board(); if (s >= 0) { bt = t + 0.067; if (g.isFull(s)) free.push([t + 0.24, s]); } }
    free.forEach(f => { if (f[1] >= 0 && f[0] <= t) { g.slots[f[1]] = null; f[1] = -1; } });
    g.tick(dt); if (g.expire()) return g.lostCount;
  }
  return g.won() ? 0 : 999;
}
function slowest(l, orders, wait) {
  let best = 0;
  for (const o of orders) for (let p = 0.1; p <= 6; p += 0.1) if (p > best && !play(l, o, p, wait)) best = p;
  return best;
}
for (let n = 1; n <= R.lastLevel; n++) {
  const l = E.getLevel(n, w.LEVELS), orders = [l.solution, solve(l, E.BASE_SLOTS, 400000).path];
  console.log(n, '車', l.buses.length, [5, 6, 7].map(t => t + '秒:' + slowest(l, orders, t).toFixed(1)).join('  '), ' 目前設定', R.wait[n] || R.waitDefault);
}
