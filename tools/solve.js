// 完整搜尋：不用任何道具，指定車位數時一關到底有沒有解。
// node tools/solve.js [車位數] [起始關] [結束關]
const E = require('../engine.js');
function solve(l, slots, limit) {
  const n = l.buses.length, inLot = new Array(n).fill(true), hits = l.buses.map((b, i) => {
    const s = E.sweep(b, 900); return l.buses.map((q, j) => j).filter(j => j !== i && E.overlap(s, E.body(l.buses[j]))); });
  l.garages.forEach(g => g.ids.forEach((i, k) => hits[i].push(...g.ids.slice(0, k))));
  const seen = new Set(); let nodes = 0;
  const go = (parked, head, left) => {
    // 上車
    parked = parked.map(v => v.slice());
    for (;;) { const v = parked.find(v => l.buses[v[0]].color === l.queue[head] && head < l.queue.length); if (!v) break; head++; if (!--v[1]) parked.splice(parked.indexOf(v), 1); }
    if (head === l.queue.length) return [];
    if (parked.length >= slots) return null;
    const key = inLot.map(v => (v ? 1 : 0)).join('') + '|' + parked.map(v => v.join(':')).sort();
    if (seen.has(key)) return null; seen.add(key);
    if (++nodes > limit) throw new Error('limit');
    const have = {}; parked.forEach(v => { const c = l.buses[v[0]].color; have[c] = (have[c] || 0) + v[1]; });
    const first = {}; for (let q = head; q < l.queue.length; q++) { const c = l.queue[q]; if (have[c] > 0) have[c]--; else if (!(c in first)) first[c] = q; }
    const opts = []; for (let i = 0; i < n; i++) if (inLot[i] && !hits[i].some(j => inLot[j])) opts.push(i);
    opts.sort((a, b) => (first[l.buses[a].color] ?? 1e6) - (first[l.buses[b].color] ?? 1e6));
    for (const i of opts) { inLot[i] = false; const r = go(parked.concat([[i, l.buses[i].cap]]), head, left - 1); if (r) return [i, ...r]; inLot[i] = true; }
    return null;
  };
  try { const r = go([], 0, n); return { ok: !!r, path: r, nodes }; } catch (e) { if (e.message !== 'limit') throw e; return { ok: null, nodes }; }
}
module.exports = solve;
if (require.main === module) {
  const fs = require('fs'), path = require('path'), w = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../levels.js'), 'utf8'))(w);
  const [s, a, b] = [+process.argv[2] || E.BASE_SLOTS, +process.argv[3] || 1, +process.argv[4] || 100];
  for (let n = a; n <= b; n++) { const r = solve(E.getLevel(n, w.LEVELS), s, 400000); console.log(n, r.ok === null ? 'UNKNOWN' : r.ok ? 'ok' : 'NO', r.nodes); }
}
