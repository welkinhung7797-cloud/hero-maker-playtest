// 英雄製造所：存檔的落地處。桌面版交給主程序同步寫成檔案（強制關閉也不會掉最後一筆，
// 2026-12-01 實測 localStorage 在程式被強制結束時會漏掉最後幾秒的寫入）；網頁版退回 localStorage。
(() => {
  "use strict";
  const desktop = globalThis.heroDesktop?.storage;
  globalThis.HeroMakerStore = Object.freeze(desktop ? {
    getItem: key => desktop.getItem(key),
    setItem(key, value) { if (!desktop.setItem(key, String(value))) throw new Error("存檔寫入失敗"); },
    removeItem: key => { desktop.removeItem(key); },
  } : {
    getItem: key => globalThis.localStorage.getItem(key),
    setItem: (key, value) => globalThis.localStorage.setItem(key, value),
    removeItem: key => globalThis.localStorage.removeItem(key),
  });
})();
