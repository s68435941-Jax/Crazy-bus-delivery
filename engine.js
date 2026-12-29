/* Crazy Bus Delivery — 遊戲規則與關卡產生器（純邏輯，不碰畫面；瀏覽器與 Node 共用） */
(function (root) {
  'use strict';
  const BW = 26;                       // 車寬
  const LEN = { 4: 42, 6: 58, 10: 82 }; // 座位數 -> 車長
  const GARAGE = 40;                   // 車庫邊長
  const BASE_SLOTS = 4, EXTRA_SLOTS = 2;
  const ROW = 18;                      // 一排站幾位乘客
  const RAD = Math.PI / 180;

  /* ---------- 幾何：有方向的矩形 {x,y,a(度),l,w} ---------- */
  function overlap(p, q, gap) {
    gap = gap || 0;
    const dx = q.x - p.x, dy = q.y - p.y;
    const reach = Math.hypot(p.l, p.w) / 2 + Math.hypot(q.l, q.w) / 2 + gap;
    if (dx * dx + dy * dy > reach * reach) return false;
    const pc = Math.cos(p.a * RAD), ps = Math.sin(p.a * RAD);
    const qc = Math.cos(q.a * RAD), qs = Math.sin(q.a * RAD);
    const c = Math.abs(pc * qc + ps * qs), s = Math.abs(pc * qs - ps * qc);
    const e = 1e-6 - gap;
    if (Math.abs(dx * pc + dy * ps) + e >= p.l / 2 + (q.l * c + q.w * s) / 2) return false;
    if (Math.abs(-dx * ps + dy * pc) + e >= p.w / 2 + (q.l * s + q.w * c) / 2) return false;
    if (Math.abs(dx * qc + dy * qs) + e >= q.l / 2 + (p.l * c + p.w * s) / 2) return false;
    if (Math.abs(-dx * qs + dy * qc) + e >= q.w / 2 + (p.l * s + p.w * c) / 2) return false;
    return true;
  }
  const body = b => ({ x: b.x, y: b.y, a: b.a, l: LEN[b.cap], w: BW });
  const garageBody = g => ({ x: g.x, y: g.y, a: g.a, l: GARAGE, w: GARAGE });
  /* 從車頭往前 d 掃過的範圍；略窄於車身，擦邊可以過 */
  function sweep(b, d) {
    const h = LEN[b.cap] / 2 + d / 2;
    return { x: b.x + Math.cos(b.a * RAD) * h, y: b.y + Math.sin(b.a * RAD) * h, a: b.a, l: d, w: BW - 5 };
  }

  /* ---------- 一局遊戲 ---------- */
  class Game {
    /* timed: { wait, leaveGap, tools } 有給就啟用車資倒數 */
    constructor(level, timed) {
      this.level = level;
      const n = level.buses.length;
      this.inLot = new Array(n).fill(true);
      this.slots = new Array(1 + BASE_SLOTS + EXTRA_SLOTS).fill(null); // 0 號是 VIP
      this.open = BASE_SLOTS;
      this.queue = level.queue.slice();
      this.head = 0;
      this.seq = 0;
      this.used = 0;
      this.tools = timed ? Object.assign({}, timed.tools) : { slot: 2, sort: 1, vip: 1 };
      this.spent = { slot: 0, sort: 0, vip: 0 };
      this.timed = timed || null;
      this.pid = this.queue.map((c, i) => i); // 每位乘客的編號，跟 queue 對齊
      this.clock = 0; this.started = false; this.lastLeft = -99;
      this.since = {}; this.boardedAt = {}; this.lost = {}; this.lostCount = 0;
      level.buses.forEach((b, i) => {
        if (!b.parked) return;
        this.inLot[i] = false; this.slots[this.freeSlot()] = { bus: i, filled: 0, arrived: true, seq: this.seq++ };
      });
      this.free = null; // 教學送的道具：用了不扣庫存，也不算用過
      this.revealed = level.buses.map(b => !b.hidden);
      this.garageOf = new Array(n).fill(-1);
      level.garages.forEach((g, k) => g.ids.forEach(i => { this.garageOf[i] = k; }));
      this.reveal();
    }
    /* 車庫裡的車一次只出來一台 */
    present(i) {
      if (!this.inLot[i]) return false;
      const k = this.garageOf[i];
      return k < 0 || this.level.garages[k].ids.find(j => this.inLot[j]) === i;
    }
    garageLeft(k) { return Math.max(0, this.level.garages[k].ids.filter(j => this.inLot[j]).length - 1); }
    blockers(i, dist) {
      const bs = this.level.buses, s = sweep(bs[i], dist || 900), out = [];
      for (let j = 0; j < bs.length; j++)
        if (j !== i && this.present(j) && overlap(s, body(bs[j]))) out.push(j);
      return out;
    }
    canExit(i) { return this.present(i) && this.blockers(i).length === 0; }
    /* 被擋住時，能往前開多遠才碰到 */
    room(i) {
      let lo = 0, hi = 900;
      for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (this.blockers(i, m).length) hi = m; else lo = m; }
      return lo;
    }
    reveal() { this.revealed.forEach((r, i) => { if (!r && (!this.inLot[i] || this.canExit(i))) this.revealed[i] = true; }); }
    freeSlot() { for (let s = 1; s <= this.open; s++) if (!this.slots[s]) return s; return -1; }
    take(i, vip) {
      const s = vip ? 0 : this.freeSlot();
      if (s < 0 || this.slots[s] || !this.present(i) || (!vip && !this.canExit(i))) return -1;
      this.inLot[i] = false;
      this.slots[s] = { bus: i, filled: 0, arrived: false, seq: this.seq++ };
      this.reveal();
      return s;
    }
    left() { return this.queue.length - this.head; }
    /* 隊伍最前面的人可以上哪一格的車；-1 表示沒有 */
    target() {
      if (!this.left()) return -1;
      const c = this.queue[this.head];
      let best = -1;
      this.slots.forEach((v, s) => {
        if (!v || !v.arrived) return;
        const b = this.level.buses[v.bus];
        if (b.color === c && v.filled < b.cap && (best < 0 || v.seq < this.slots[best].seq)) best = s;
      });
      return best;
    }
    board() {
      const s = this.target();
      if (s >= 0) { this.slots[s].filled++; this.boardedAt[this.pid[this.head]] = this.clock; this.head++; }
      return s;
    }
    isFull(s) { const v = this.slots[s]; return !!v && v.filled === this.level.buses[v.bus].cap; }
    settle() {
      this.slots.forEach(v => { if (v) v.arrived = true; });
      for (let s; (s = this.board()) >= 0;) if (this.isFull(s)) this.slots[s] = null;
    }
    won() { return !this.left(); }
    stuck() { return this.freeSlot() < 0 && this.target() < 0 && !this.won(); }
    /* ---- 車資倒數 ---- */
    spend(k) { if (this.free === k) { this.free = null; return; } this.tools[k]--; this.spent[k]++; this.used++; }
    tick(dt) {
      if (!this.timed || !this.started) return;
      this.clock += dt;
      for (let i = this.head; i < this.pid.length; i++) {
        const p = this.pid[i];
        if (i - this.head >= ROW) delete this.since[p]; else if (this.since[p] === undefined) this.since[p] = this.clock;
      }
    }
    /* 前排第 i 位還願意等幾秒 */
    patience(i) { const t = this.since[this.pid[this.head + i]]; return t === undefined ? this.timed.wait : Math.max(0, this.timed.wait - (this.clock - t)); }
    /* 有人等到歸零就離開；正在上車、或他的車已經在路上就再等一下 */
    expire() {
      if (!this.timed || !this.started || this.target() >= 0 || this.clock - this.lastLeft < this.timed.leaveGap) return null;
      for (let i = 0; i < Math.min(ROW, this.left()); i++) {
        const c = this.queue[this.head + i];
        if (this.patience(i) > 0 || this.slots.some(v => v && !v.arrived && this.level.buses[v.bus].color === c)) continue;
        const at = this.head + i, id = this.pid[at];
        this.queue.splice(at, 1); this.pid.splice(at, 1);
        this.lost[id] = true; this.lostCount++; this.lastLeft = this.clock;
        return { i, c };
      }
      return null;
    }
    /* 有乘客走掉後，這台車已經等不到人，可以直接開走 */
    idle(s) {
      const v = this.slots[s]; if (!v || !v.arrived || this.isFull(s)) return false;
      const c = this.level.buses[v.bus].color;
      let people = 0; for (let i = this.head; i < this.queue.length; i++) if (this.queue[i] === c) people++;
      this.slots.forEach(o => { if (o && o.seq < v.seq && this.level.buses[o.bus].color === c) people -= this.level.buses[o.bus].cap - o.filled; });
      return people <= 0;
    }
    ratio() { return this.head / this.level.queue.length; }
    addSlot() {
      if ((!this.tools.slot && this.free !== 'slot') || this.open >= BASE_SLOTS + EXTRA_SLOTS) return false;
      this.spend('slot'); this.open++;
      return true;
    }
    /* 讓車位上那些車要的乘客排到最前面；排了也不會變就回傳 null */
    sortPlan() {
      const need = {};
      const order = this.slots.filter(Boolean).sort((a, b) => a.seq - b.seq);
      order.forEach(v => { const b = this.level.buses[v.bus]; need[b.color] = (need[b.color] || 0) + b.cap - v.filled; });
      const rest = this.queue.slice(this.head), first = [], later = [];
      rest.forEach((c, k) => { const o = { c, p: this.pid[this.head + k] }; if (need[c] > 0) { need[c]--; first.push(o); } else later.push(o); });
      if (!first.length) return null;
      const rank = {}; order.forEach((v, k) => { const c = this.level.buses[v.bus].color; if (!(c in rank)) rank[c] = k; });
      first.sort((a, b) => rank[a.c] - rank[b.c]);
      const all = first.concat(later);
      return all.some((o, k) => o.c !== rest[k]) ? all : null;
    }
    sortQueue() {
      const all = this.tools.sort || this.free === 'sort' ? this.sortPlan() : null;
      if (!all) return false;
      this.queue = this.queue.slice(0, this.head).concat(all.map(o => o.c));
      this.pid = this.pid.slice(0, this.head).concat(all.map(o => o.p));
      this.spend('sort');
      return true;
    }
    stars() { return Math.max(1, 3 - this.used); }
    snapshot() {
      return JSON.stringify({ inLot: this.inLot, slots: this.slots, open: this.open, queue: this.queue, pid: this.pid, head: this.head, spent: this.spent,
        seq: this.seq, used: this.used, tools: this.tools, revealed: this.revealed });
    }
    restore(json) {
      const spent = this.spent, tools = this.tools;
      Object.assign(this, JSON.parse(json));
      if (this.timed) {
        // 時鐘不倒轉：走掉的人不會回來；下車的人從上車時剩的秒數接著倒數；道具還給玩家，買來的不會消失
        this.tools = tools; Object.keys(tools).forEach(k => { tools[k] += spent[k] - this.spent[k]; });
        for (let i = this.pid.length - 1; i >= this.head; i--) {
          const p = this.pid[i];
          if (this.lost[p]) { this.pid.splice(i, 1); this.queue.splice(i, 1); }
          else if (this.boardedAt[p] !== undefined) { if (this.since[p] !== undefined) this.since[p] += this.clock - this.boardedAt[p]; delete this.boardedAt[p]; }
        }
      }
      this.slots.forEach(v => { if (v) v.arrived = true; });
    }
  }

  /* ---------- 關卡產生器 ---------- */
  function rng(seed) {
    let t = seed >>> 0;
    const f = () => { t = (t + 0x6D2B79F5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
    f.int = n => Math.floor(f() * n);
    f.pick = a => a[f.int(a.length)];
    f.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = f.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return f;
  }
  const round5 = a => Math.round(a / 5) * 5;
  /* 每種排法決定某個位置的車要朝哪個角度 */
  const FIELDS = {
    grid: () => 90,
    rows: () => 0,
    diag: () => 45,
    chevron: (x) => (x < 0 ? 45 : 135),
    vee: (x) => (x < 0 ? 120 : 60),
    ring: (x, y) => round5(Math.atan2(y, x) / RAD + 90),
    star: (x, y) => round5(Math.atan2(y, x) / RAD),
    eye: (x, y) => round5(Math.atan2(y, x) / RAD + (Math.hypot(x, y) < 95 ? 0 : 90)),
    quad: (x, y) => (x * y > 0 ? 45 : 135)
  };
  const mod180 = a => ((a % 180) + 180) % 180;

  function layout(R, p) {
    const field = FIELDS[p.kind], W = p.w, H = p.h, cross = p.cross;
    const placed = [], garages = [];
    const inside = r => {
      const c = Math.abs(Math.cos(r.a * RAD)), s = Math.abs(Math.sin(r.a * RAD));
      return Math.abs(r.x) + (r.l * c + r.w * s) / 2 <= W / 2 && Math.abs(r.y) + (r.l * s + r.w * c) / 2 <= H / 2;
    };
    const free = (r, gap) => inside(r) && !placed.some(q => overlap(r, body(q), gap)) && !garages.some(g => overlap(r, garageBody(g), gap));
    const reserved = [];
    /* 車庫靠邊，車從門口往外開 */
    const spots = R.shuffle([[-1, -1, 90], [1, -1, 90], [-1, 1, 270], [1, 1, 270]]);
    for (let k = 0; k < p.garages; k++) {
      const [sx, sy, a] = spots[k];
      const g = { x: sx * (W / 2 - 24), y: sy * (H / 2 - 24), a, ids: [], count: 2 + R.int(3) };
      garages.push(g);
      reserved.push({ x: g.x, y: g.y + Math.sin(a * RAD) * (GARAGE / 2 + 3 + 29), a, cap: 6, garage: k });
    }
    placed.push(...reserved);
    while (placed.length < p.n) {
      let best = null, bs = 1e9;
      for (let t = 0; t < 220; t++) {
        const x = Math.round((R() - 0.5) * W), y = Math.round((R() - 0.5) * H);
        const xx = p.mirror && Math.abs(x) < 16 ? 0 : x;
        let a = mod180(field(xx, y) + (R() < cross ? 90 : 0));
        if (p.mirror && xx === 0) a = R() < 0.5 ? 0 : 90;
        const cap = R.pick(p.caps), b = { x: xx, y, a, cap };
        const score = Math.hypot(xx / W, y / H) * 400 - cap * 2 + R() * 14;
        if (score >= bs) continue;
        if (!free(body(b), 3)) continue;
        if (p.mirror && xx !== 0 && !free(body({ x: -xx, y, a: mod180(180 - a), cap }), 3)) continue;
        if (p.mirror && xx !== 0 && overlap(body(b), body({ x: -xx, y, a: mod180(180 - a), cap }), 3)) continue;
        best = b; bs = score;
      }
      if (!best) break;
      placed.push(best);
      if (p.mirror && best.x !== 0 && placed.length < p.n) placed.push({ x: -best.x, y: best.y, a: mod180(180 - best.a), cap: best.cap });
    }
    return { placed, garages };
  }

  /* 一台一台「剝」出去來決定車頭方向，因此一定存在出車順序 */
  function orient(R, p, lay) {
    const { placed, garages } = lay, n = placed.length;
    const dirs = placed.map(b => (b.garage !== undefined ? [b.a] : [b.a, b.a + 180]));
    const hits = placed.map((b, i) => dirs[i].map(a => {
      const s = sweep({ x: b.x, y: b.y, a, cap: b.cap }, 900);
      return garages.some(g => overlap(s, garageBody(g))) ? null : placed.map((q, j) => j).filter(j => j !== i && overlap(s, body(placed[j])));
    }));
    const gone = new Array(n).fill(false), order = [];
    let left = n;
    while (left) {
      const opts = [];
      for (let i = 0; i < n; i++) if (!gone[i]) hits[i].forEach((h, d) => {
        if (h && h.every(j => gone[j])) opts.push({ i, d, held: h.length });
      });
      if (!opts.length) { // 解不開就拿掉一台一般的車
        const c = placed.map((b, i) => i).filter(i => !gone[i] && placed[i].garage === undefined);
        if (!c.length) return null;
        const i = R.pick(c); gone[i] = true; left--; continue;
      }
      R.shuffle(opts);
      if (R() < p.tangle) opts.sort((a, b) => b.held - a.held);
      const o = opts[0];
      gone[o.i] = true; left--; order.push({ i: o.i, a: dirs[o.i][o.d] });
    }
    return order;
  }

  function generate(p, seed) {
    const R = rng(seed);
    const lay = layout(R, p), order = orient(R, p, lay);
    if (!order) return null;
    const buses = [], garages = lay.garages.map(g => ({ x: g.x, y: g.y, a: g.a, ids: [] }));
    order.forEach(o => {
      const b = lay.placed[o.i], times = b.garage === undefined ? 1 : lay.garages[b.garage].count;
      for (let k = 0; k < times; k++) {
        if (b.garage !== undefined) garages[b.garage].ids.push(buses.length);
        buses.push({ x: b.x, y: b.y, a: ((o.a % 360) + 360) % 360, cap: b.cap, color: 0 });
      }
    });
    const bag = buses.map((b, i) => i % p.colors);
    R.shuffle(bag); buses.forEach((b, i) => { b.color = bag[i]; });
    if (p.hidden) R.shuffle(buses.map((b, i) => i).filter(i => !garages.some(g => g.ids.includes(i)))).slice(0, p.hidden).forEach(i => { buses[i].hidden = true; });
    const level = { w: p.w, h: p.h, buses, garages, queue: [], solution: [] };

    /* 照一個隨機但合法的順序出車，邊停邊排乘客，保證用這個順序能過關 */
    const g = new Game(level), parked = [];
    let remaining = buses.length;
    while (remaining || parked.length) {
      const want = 1 + R.int(p.depth);
      while (remaining && parked.length < want) {
        const c = buses.map((b, i) => i).filter(i => g.canExit(i));
        const i = R.pick(c);
        g.inLot[i] = false; remaining--; level.solution.push(i);
        parked.push({ color: buses[i].color, need: buses[i].cap });
      }
      const col = R.pick(parked).color, v = parked.find(q => q.color === col);
      const k = R() < p.whole ? v.need : 1 + R.int(v.need);
      for (let t = 0; t < k; t++) level.queue.push(col);
      v.need -= k;
      if (!v.need) parked.splice(parked.indexOf(v), 1);
    }
    return level;
  }

  /* 用真正的規則重播解法 */
  function replay(level) {
    const g = new Game(level);
    let vip = false; g.settle();
    for (const i of level.solution) { // 教學關的解法會夾著道具名稱
      if (typeof i === 'string') { g.free = i; if (i === 'vip') { g.spend(i); vip = true; } else if (!(i === 'slot' ? g.addSlot() : g.sortQueue())) return false; }
      else { if (g.take(i, vip) < 0) return false; vip = false; }
      g.settle();
    }
    return g.won();
  }
  /* 模擬普通玩家：優先開隊伍前面需要的顏色，偶爾亂點 */
  function botWins(level, seed, slip) {
    const R = rng(seed), g = new Game(level);
    for (;;) {
      if (g.won()) return true;
      const free = level.buses.map((b, i) => i).filter(i => g.canExit(i));
      if (g.freeSlot() < 0 || !free.length) return false;
      let pick = R.pick(free);
      if (R() >= slip) {
        const parked = {};
        g.slots.forEach(v => { if (v) { const b = level.buses[v.bus]; parked[b.color] = (parked[b.color] || 0) + b.cap - v.filled; } });
        const first = {};
        for (let q = g.head; q < Math.min(g.queue.length, g.head + 36); q++) {
          const c = g.queue[q];
          if (parked[c] > 0) { parked[c]--; continue; }
          if (!(c in first)) first[c] = q;
        }
        const val = i => (g.revealed[i] && level.buses[i].color in first ? first[level.buses[i].color] : 1e6) + R();
        pick = free.reduce((a, b) => (val(b) < val(a) ? b : a));
      }
      g.take(pick); g.settle();
    }
  }
  function winRate(level, runs) { let w = 0; for (let k = 0; k < runs; k++) if (botWins(level, 77 + k * 131, 0.12)) w++; return w / runs; }

  /* 第 n 關的設定：慢慢變難，每 5 關一個難關 */
  function params(n) {
    const kinds = Object.keys(FIELDS), hard = n % 5 === 0, t = Math.min(1, n / 40);
    const size = Math.min(38, Math.round(10 + n * 0.75 + (hard ? 3 : 0)));
    const garages = n < 13 ? 0 : hard ? 2 : n % 3 === 1 ? 1 : 0;
    const w = Math.round(230 + 130 * Math.min(1, size / 30)), h = Math.round(w * 0.97);
    return {
      kind: n <= 3 ? 'grid' : kinds[(n * 4 + Math.floor(n / 9)) % kinds.length],
      w, h, n: size, mirror: n % 2 === 0, cross: n % 3 === 0 ? 0.35 : 0.15, garages,
      colors: Math.min(9, (n < 4 ? 3 : 4) + Math.floor(n / 6) + (hard ? 1 : 0)),
      caps: n < 4 ? [4, 6] : [4, 6, 6, 10], tangle: 0.35 + 0.6 * t,
      hidden: n < 9 ? 0 : (hard || n % 4 === 1) ? 2 + Math.floor(t * 4) : 0,
      depth: n < 4 ? 2 : hard || n > 12 ? 4 : 3, whole: 0.75 - 0.35 * t,
      target: n < 4 ? 1 : hard ? 0.35 - 0.27 * t : 0.75 - 0.45 * t
    };
  }
  /* 挑一個最接近目標難度、而且驗證過能解的版本 */
  function makeLevel(n, tries, runs) {
    const p = params(n);
    let best = null, bd = 9;
    for (let k = 0; k < tries || (!best && k < 200); k++) {
      const lv = generate(p, n * 7919 + k * 104729);
      if (!lv || !replay(lv)) continue;
      const d = Math.abs(winRate(lv, runs) - p.target);
      if (d < bd) { bd = d; best = lv; if (d < 0.03) break; }
    }
    return best;
  }

  /* 完整搜尋：不用道具、指定車位數時有沒有解（優先開最快用得到的車） */
  function solve(l, slots, limit) {
    const n = l.buses.length, inLot = new Array(n).fill(true), hits = l.buses.map((b, i) => {
      const s = sweep(b, 900); return l.buses.map((q, j) => j).filter(j => j !== i && overlap(s, body(l.buses[j]))); });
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

  /* ---- 倒數秒數：每隔 pace 秒開一台車，剛好能收到 100% 車資 ---- */
  function lossAt(l, order, pace, wait) {
    const g = new Game(l, { wait, leaveGap: 1, tools: {} }), sol = order.slice(), due = [], free = [], dt = 0.04;
    let next = 0, bt = 0;
    for (let t = 0; !g.won() && t < 900; t += dt) {
      if (sol.length && t >= next && g.freeSlot() > 0) { const s = g.take(sol.shift()); if (s < 0) return true; g.started = true; due.push([t + 1.4, s]); next = t + pace; }
      while (due.length && due[0][0] <= t) g.slots[due.shift()[1]].arrived = true;
      if (t >= bt) { const s = g.board(); if (s >= 0) { bt = t + 0.067; if (g.isFull(s)) free.push([t + 0.24, s]); } }
      while (free.length && free[0][0] <= t) g.slots[free.shift()[1]] = null;
      g.tick(dt); if (g.expire()) return true;
    }
    return !g.won();
  }
  function waitFor(l, pace) {
    const path = solve(l, BASE_SLOTS, 20000).path, orders = path ? [path, l.solution] : [l.solution];
    let best = 99, order = l.solution;
    orders.forEach(o => { for (let w = 3; w < best; w++) if (!lossAt(l, o, pace, w)) { best = w; order = o; } });
    return { wait: best, order };
  }

  const PARKED = [1, 2, 3, 4].map(color => ({ x: 0, y: 0, a: 270, cap: 4, color, parked: true }));
  const q = t => t.replace(/ /g, '').split('').map(Number);
  const TUTORIAL = [
    { w: 200, h: 194, garages: [], buses: [
      { x: -50, y: 0, a: 270, cap: 4, color: 0 }, { x: 0, y: 0, a: 270, cap: 4, color: 1 }, { x: 50, y: 0, a: 270, cap: 4, color: 2 }],
      queue: [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2], solution: [0, 1, 2] },
    /* 第 2 到 4 關是道具教學：guide 是引導步驟，parked 是一開始就停在車位的車 */
    { w: 240, h: 230, garages: [], wait: 25, buses: [
      { x: -60, y: 10, a: 270, cap: 4, color: 0 }, { x: 20, y: -40, a: 0, cap: 6, color: 2 }, { x: 20, y: 10, a: 270, cap: 4, color: 1 },
      { x: 80, y: 20, a: 90, cap: 4, color: 3 }].concat(PARKED),
      queue: q('0000 1111 2222 3333 4444 222222 1111 3333'), solution: ['slot', 0, 1, 2, 3],
      guide: [{ tool: 'slot', text: '車位滿了，紅車沒地方停，\n點「加車位」' }, { bus: 0, text: '多了一個車位！\n點紅車去載紅色乘客' }],
      after: '車會往箭頭方向開，\n前面有車擋住就出不來' },
    { w: 200, h: 194, garages: [], wait: 25, buses: [{ x: 0, y: -40, a: 270, cap: 6, color: 0 }].concat(PARKED),
      queue: q('000000 1234 1234 1234 1234'), solution: ['sort', 0],
      guide: [{ tool: 'sort', text: '紅色乘客擋住大家上車，\n點「排隊伍」' }, { bus: 0, text: '車位空出來了！\n點紅車載走紅色乘客' }] },
    { w: 240, h: 220, garages: [], wait: 25, buses: [
      { x: -20, y: 22, a: 270, cap: 6, color: 0 }, { x: -25, y: -24, a: 0, cap: 6, color: 1 },
      { x: 25, y: -24, a: 90, cap: 6, color: 2 }, { x: 28, y: 36, a: 180, cap: 6, color: 3 }],
      queue: q('000000 333333 222222 111111'), solution: ['vip', 0, 3, 2, 1],
      guide: [{ tool: 'vip', text: '車子互相卡住，紅車開不出來，\n點「直升機」' }, { bus: 0, text: '點紅車，\n直升機會把它吊到 VIP 車位' }],
      after: '其他車開得出來了！\n道具用完可以用車資買' }
  ];
  function getLevel(n, baked) {
    if (n <= TUTORIAL.length) return TUTORIAL[n - 1];
    if (baked && baked[n]) return unpack(baked[n]);
    return makeLevel(n, 6, 12);
  }
  /* 存檔用的精簡格式 */
  function pack(l) {
    return [l.w, l.h, l.buses.map(b => [b.x, b.y, b.a, b.cap, b.color].concat(b.hidden ? 1 : [])),
      l.garages.map(g => [g.x, g.y, g.a, g.ids]), l.queue.join(''), l.solution];
  }
  function unpack(d) {
    return { w: d[0], h: d[1], buses: d[2].map(b => ({ x: b[0], y: b[1], a: b[2], cap: b[3], color: b[4], hidden: !!b[5] })),
      garages: d[3].map(g => ({ x: g[0], y: g[1], a: g[2], ids: g[3] })), queue: d[4].split('').map(Number), solution: d[5] };
  }

  const api = { Game, ROW, BW, LEN, GARAGE, BASE_SLOTS, EXTRA_SLOTS, getLevel, makeLevel, params, pack, unpack, replay, winRate, solve, waitFor, lossAt, sweep, overlap, body, garageBody };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
