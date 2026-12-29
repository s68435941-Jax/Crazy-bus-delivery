/* 車資機制的所有數字都在這裡，要調難度只改這個檔 */
(function (root) {
  const RULES = {
    lastLevel: 100,         // 最後一關
    congrats: { 100: '恭喜您完成\n職業司機大師考照' }, // 破這一關時的祝賀
    finalLink: ['馬上去載人', 'https://www.capital-bus.com.tw/service/service_3.php'], // 最後一關破關後的按鈕
    hintLevels: 5,          // 前幾關顯示提示
    bossEvery: 5,           // 每幾關一個魔王關
    fare: 10,               // 每位乘客付多少
    stars: [0.1, 0.5, 1],   // 1、2、3 星需要的車資比例；低於第一個就沒過關
    wait: {},               // 每關秒數在 waits.js；想單獨改某一關就寫在這裡，例如 { 5: 12 }
    pace: 4,                // 每幾秒要開一台車才收得到 100% 車資；改了要重跑 tools/build-waits.js
    leaveGap: 0.9,          // 倒數都歸零時，隔幾秒走一位
    price: { slot: 800, sort: 1000, vip: 1200 },
    gift: { slot: 1, sort: 1, vip: 1 } // 第一次玩送的道具
  };
  if (typeof module !== 'undefined') module.exports = RULES; else root.RULES = RULES;
})(typeof window !== 'undefined' ? window : globalThis);
