// 估每關前排乘客要等多久：照解法玩，每隔 pace 秒開一台。node tools/wait-times.js
const fs = require('fs'), path = require('path'), E = require('../engine.js'), R = require('../rules.js');
const w = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../levels.js'), 'utf8'))(w);
function longest(l, pace) {
  const g = new E.Game(l, { wait: 1e9, leaveGap: 1, tools: {} }), sol = l.solution.slice(), due = []; let next = 0, bt = 0, max = 0; const dt = 0.03;
  for (let t = 0; !g.won(); t += dt) {
    if (sol.length && t >= next && g.freeSlot() > 0) { const s = g.take(sol.shift()); if (s < 0) throw new Error('take'); g.started = true; due.push([t + 1.4, s]); next = t + pace; }
    due.forEach(d => { if (d[0] <= t && d[1] >= 0) { g.slots[d[1]].arrived = true; d[1] = -1; } });
    if (t >= bt) { const p = g.pid[g.head], s = g.board(); if (s >= 0) { bt = t + 0.062; max = Math.max(max, g.clock - (g.since[p] || 0)); if (g.isFull(s)) g.slots[s] = null; } }
    g.tick(dt);
  }
  return max;
}
for (let n = 1; n <= R.lastLevel; n++) { const l = E.getLevel(n, w.LEVELS); console.log(n, '乘客', l.queue.length, '車', l.buses.length, '最久等待（每 1/2/3/4 秒開一台）', [1, 2, 3, 4].map(p => longest(l, p).toFixed(0)).join(' / '), '設定', R.wait[n] || R.waitDefault); }
