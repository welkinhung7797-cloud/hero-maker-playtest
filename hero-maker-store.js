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
