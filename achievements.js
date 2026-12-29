/* 成就清單。each: now(s) 目前進度、goal 目標；s 是存檔。要新增成就就在這裡加一筆 */
(function (root) {
  'use strict';
  const R = root.RULES || (typeof require !== 'undefined' && require('./rules.js')), LAST = R.lastLevel;
  const levels = f => { const a = []; for (let n = 1; n <= LAST; n++) if (f(n)) a.push(n); return a; };
  const cleared = (s, n) => (s.stars[n] || 0) > 0 || s.max > n;
  const best = s => Math.max(0, ...levels(n => cleared(s, n)));
  const FAST = 50;
  const pass = (id, name, goal) => ({ id, name, how: '通關第 ' + goal + ' 關', goal, now: best, unit: '關' });
  const money = (id, name, goal) => ({ id, name, how: '錢包存到 ' + goal.toLocaleString('en-US'), goal, now: s => s.money, unit: '' });
  const angry = (id, name, goal) => ({ id, name, how: '累計讓 ' + goal + ' 個乘客生氣離開', goal, now: s => s.angry, unit: '人' });
  const LIST = [
    pass('driver5', '見習職業司機', 5),
    pass('driver15', '專業職業司機', 15),
    pass('driver25', '進階職業司機', 25),
    pass('driver40', '大師職業司機', 40),
    { id: 'stingy', name: '你真摳', how: '全部 ' + LAST + ' 關都有不用道具的通關紀錄', goal: LAST, now: s => levels(n => s.clean[n]).length, unit: '關',
      redo: s => [
        { title: '用了道具，點關卡重刷', levels: levels(n => cleared(s, n) && !s.clean[n] && s.dirty[n]) },
        { title: '以前過的，沒有道具紀錄，要重刷', levels: levels(n => cleared(s, n) && !s.clean[n] && !s.dirty[n]) }] },
    { id: 'fast', name: '手速快好厲害', how: '累計 10 個不同關卡在 ' + FAST + ' 秒內通關，從開出第一台車算起', goal: 10, now: s => levels(n => s.time[n] < FAST).length, unit: '關' },
    money('money1', '第一桶金', 10000),
    money('money5', '小開', 30000),
    money('money15', '郭台銘', 60000),
    { id: 'undo', name: '退一步來說', how: '點擊退一步 500 次', goal: 500, now: s => s.undos, unit: '次' },
    angry('angry10', '載得不錯下次別載了?', 10),
    angry('angry30', '不想幹直接說', 30),
    angry('angry100', '樹懶?', 100)
  ];
  if (typeof module !== 'undefined') module.exports = LIST; else root.ACHIEVEMENTS = LIST;
})(typeof window !== 'undefined' ? window : globalThis);
