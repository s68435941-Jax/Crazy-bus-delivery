// 不用任何道具，指定車位數時每一關到底有沒有解。node tools/solve.js [車位數] [起始關] [結束關]
const fs = require('fs'), path = require('path'), E = require('../engine.js');
const w = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../levels.js'), 'utf8'))(w);
const [s, a, b] = [+process.argv[2] || E.BASE_SLOTS, +process.argv[3] || 1, +process.argv[4] || 100];
for (let n = a; n <= b; n++) { const l = E.getLevel(n, w.LEVELS); if (l.guide) continue; const r = E.solve(l, s, 400000); console.log(n, r.ok === null ? 'UNKNOWN' : r.ok ? 'ok' : 'NO', r.nodes); }
