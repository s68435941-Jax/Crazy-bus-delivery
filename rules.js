/* 車資機制的所有數字都在這裡，要調難度只改這個檔 */
(function (root) {
  const RULES = {
    lastLevel: 10,          // 這套機制用到第幾關（試做中）
    bossEvery: 5,           // 每幾關一個魔王關
    fare: 10,               // 每位乘客付多少
    stars: [0.1, 0.5, 1],   // 1、2、3 星需要的車資比例；低於第一個就沒過關
    wait: { 1: 7, 2: 7, 3: 7, 4: 7, 5: 7, 6: 6, 7: 6, 8: 6, 9: 5, 10: 5 }, // 每關前排乘客願意等幾秒
    waitDefault: 6,
    leaveGap: 0.9,          // 倒數都歸零時，隔幾秒走一位
    price: { slot: 800, sort: 1000, vip: 1200 },
    gift: { slot: 1, sort: 1, vip: 1 } // 第一次玩送的道具
  };
  if (typeof module !== 'undefined') module.exports = RULES; else root.RULES = RULES;
})(typeof window !== 'undefined' ? window : globalThis);
