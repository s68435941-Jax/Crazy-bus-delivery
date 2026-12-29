// 檢查每一關：規則重播能過關、車子沒有重疊、乘客數等於座位數。node tools/check-levels.js
const fs = require('fs'), path = require('path'), E = require('../engine.js');
const window = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../levels.js'), 'utf8'))(window);
let bad = 0;
for (let n = 1; n <= 130; n++) {
  const t = Date.now(), l = E.getLevel(n, window.LEVELS), errs = [];
  if (!E.replay(l)) errs.push('解法無法過關');
  const g = new E.Game(l), on = l.buses.map((b, i) => i).filter(i => g.present(i));
  on.forEach((i, k) => on.slice(k + 1).forEach(j => { if (E.overlap(E.body(l.buses[i]), E.body(l.buses[j]))) errs.push('重疊 ' + i + ',' + j); }));
  on.forEach(i => l.garages.forEach(q => { if (E.overlap(E.body(l.buses[i]), E.garageBody(q))) errs.push('撞車庫 ' + i); }));
  const need = {}; l.buses.forEach(b => { need[b.color] = (need[b.color] || 0) + b.cap; }); l.queue.forEach(c => need[c]--);
  if (Object.values(need).some(v => v)) errs.push('人數不符');
  if (errs.length) { bad++; console.log(n, errs.join('; ')); }
  if (n > 100 && Date.now() - t > 1500) console.log(n, '產生太慢', Date.now() - t, 'ms');
}
console.log(bad ? bad + ' 關有問題' : '130 關全部通過');
process.exit(bad ? 1 : 0);
