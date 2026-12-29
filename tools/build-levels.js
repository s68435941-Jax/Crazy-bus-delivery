// 重新產生 levels.js（多核心同時跑）：node tools/build-levels.js
const fs = require('fs'), path = require('path'), { fork } = require('child_process'), E = require('../engine.js');
const LAST = 100, W = Math.max(1, Math.min(4, require('os').cpus().length));
if (process.argv[2] === 'worker') {
  for (let n = 3 + +process.argv[3]; n <= LAST; n += W) {
    const lv = E.makeLevel(n, 30, 60); if (!lv) throw new Error('level ' + n);
    process.send({ n, d: E.pack(lv), log: [n, E.params(n).kind, '車', lv.buses.length, '色', new Set(lv.queue).size, '一開始可動', lv.buses.filter((b, i) => new E.Game(lv).canExit(i)).length,
      '模擬玩家過關率', E.winRate(lv, 60).toFixed(2), '目標', E.params(n).target.toFixed(2)].join(' ') });
  }
} else {
  const out = {}; let done = 0;
  for (let k = 0; k < W; k++) fork(__filename, ['worker', k]).on('message', m => { out[m.n] = m; }).on('exit', c => {
    if (c) { console.error('產生失敗'); process.exit(1); }
    if (++done < W) return;
    const ns = Object.keys(out).map(Number).sort((a, b) => a - b); ns.forEach(n => console.log(out[n].log));
    fs.writeFileSync(path.join(__dirname, '../levels.js'), '/* 由 tools/build-levels.js 產生，請勿手改 */\nwindow.LEVELS = {\n' + ns.map(n => n + ':' + JSON.stringify(out[n].d)).join(',\n') + '\n};\n');
  });
}
