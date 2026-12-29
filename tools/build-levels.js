// 重新產生 levels.js：node tools/build-levels.js
const fs = require('fs'), path = require('path'), E = require('../engine.js');
const out = {};
for (let n = 3; n <= 100; n++) {
  const lv = E.makeLevel(n, 30, 60);
  if (!lv) throw new Error('level ' + n);
  out[n] = E.pack(lv);
  console.log(n, E.params(n).kind, 'buses', lv.buses.length, 'garages', lv.garages.length, 'colors', new Set(lv.queue).size,
    'free', lv.buses.filter((b, i) => new E.Game(lv).canExit(i)).length, 'win', E.winRate(lv, 60).toFixed(2), 'target', E.params(n).target.toFixed(2));
}
fs.writeFileSync(path.join(__dirname, '../levels.js'), '/* 由 tools/build-levels.js 產生，請勿手改 */\nwindow.LEVELS = {\n' +
  Object.keys(out).map(k => k + ':' + JSON.stringify(out[k])).join(',\n') + '\n};\n');
