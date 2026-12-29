// 依 rules.js 的 pace（幾秒要開一台車）算出每關倒數秒數，寫進 waits.js。node tools/build-waits.js
const fs = require('fs'), path = require('path'), E = require('../engine.js'), R = require('../rules.js');
const w = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../levels.js'), 'utf8'))(w);
const out = {};
for (let n = 1; n <= 100; n++) {
  const l = E.getLevel(n, w.LEVELS); if (l.guide) { console.log(n, '教學關', l.wait); continue; }
  const r = E.waitFor(l, R.pace); r.wait++; out[n] = r.wait; // 多留 1 秒，吸收手機畫面更新的誤差
  let slow = R.pace; while (slow < 15 && !E.lossAt(l, r.order, slow + 0.1, r.wait)) slow += 0.1;
  console.log(n, '車', l.buses.length, '倒數', r.wait, '最慢', slow.toFixed(1), '秒一台');
}
fs.writeFileSync(path.join(__dirname, '../waits.js'), '/* 由 tools/build-waits.js 產生：每關前排乘客等幾秒 */\nwindow.WAITS = ' + JSON.stringify(out) + ';\n');
