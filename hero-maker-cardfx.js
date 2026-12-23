// 卡面：一張牌有多「完成」，畫就有多滿。
//   普通＝報紙一格：平塗底＋網點　　少見＝多了爆炸框，線會抖　　大招＝放射線轉起來、道具衝出格子
//   封面＝合成才有：整張漫畫封面，人物是玩家自己的英雄（由 hero-maker-cover-art.mjs 現拍）
(() => {
  const rules = globalThis.HeroMakerRules;
  // 底色、放射線、網點、爆炸框：跟著牌的屬性走，合成時一眼看得出材料；沒屬性的牌跟牌種走
  const INKS = {
    fire: ["#ffd31e", "#ffb01c", "#ef3f2d", "#fff3c4"], water: ["#8fdcff", "#5bbcf5", "#1b5fc0", "#ffffff"], air: ["#c9fbf0", "#8be6d8", "#2f9f98", "#ffffff"],
    earth: ["#f0c47c", "#dca35c", "#7a4d28", "#fff0cf"], electric: ["#a57be8", "#8358cc", "#3c2580", "#ffe93d"],
    餐點: ["#ffc2b4", "#ff9f8d", "#e23b2e", "#fff6ea"], 訓練: ["#bcd0ff", "#93b0fb", "#1f4fd8", "#ffffff"],
    裝置: ["#ffe88f", "#ffd84d", "#d99a00", "#fffbe6"], 恢復: ["#efe7d6", "#ddd2bb", "#a89a7d", "#ffffff"], 狀態: ["#8a8e99", "#777b86", "#4c4f58", "#b9bcc4"],
  };
  const glyphOf = id => rules.BASE_ELEMENTS[id]?.glyph ?? "";

  // ── 封面圖：第一次要用才載入、才拍；英雄變了就重拍，舊圖先撐著 ──
  const shots = new Map();
  let look = null, lookKey = "", artModule = null, working = false;
  const queue = new Set();
  function paint(element) {
    const shot = shots.get(element);
    if (!shot) return;
    document.querySelectorAll(`.cover-art[data-cover="${element}"]`).forEach(box => {
      if (box.dataset.shot === shot.key) return;
      box.dataset.shot = shot.key;
      box.innerHTML = layers(shot);
    });
  }
  const layers = shot => `<img class="cv-back" src="${shot.back}" alt="" draggable="false"><img class="cv-hero" src="${shot.hero}" alt="" draggable="false">`;
  async function work() {
    if (working) return;
    working = true;
    try {
      artModule ??= import("./hero-maker-cover-art.mjs");
      const art = await artModule;
      await art.ready;
      while (queue.size) {
        const [element] = queue, key = lookKey;
        queue.delete(element);
        if (shots.get(element)?.key === key) continue;
        shots.set(element, { key, ...art.renderCover(element, look, rules.EFFECTS) });
        paint(element);
        await new Promise(done => setTimeout(done, 30));
      }
    } catch (error) {
      console.warn("封面畫不出來，改用平面底圖", error);
      queue.clear();
    } finally { working = false; }
  }
  function want(element) {
    if (!look) look = rules.getHeroAppearance(rules.createFreshParts());
    if (shots.get(element)?.key === lookKey) return;
    queue.add(element);
    void work();
  }
  let dressed = false;
  function dress(read, refresh) {
    if (dressed && !refresh) return;
    dressed = true;
    const appearance = read(), key = JSON.stringify(appearance);
    if (key === lookKey) return;
    look = appearance;
    lookKey = key;
    for (const element of shots.keys()) if (document.querySelector(`.cover-art[data-cover="${element}"]`)) want(element);
  }
  function coverArt(element) {
    want(element);
    const shot = shots.get(element);
    return `<span class="cover-art" data-cover="${element}" ${shot ? `data-ready` : ""}>${shot ? layers(shot) : ""}</span><span class="cv-foil"></span>`;
  }

  const inkVars = ([sky, ray, dot, pop]) => `--sky:${sky};--ray:${ray};--dot:${dot};--pop:${pop}`;
  function coverVars(element) {
    const { color, light, dark } = rules.EFFECTS[element];
    return inkVars([color, light, dark, "#fff"]);
  }
  function backdrop(card) {
    if (card.cover) return `<span class="card-fx is-cover" style="${coverVars(card.cover)}">${coverArt(card.cover)}</span>`;
    const elements = Object.keys(card.effect?.elements ?? {});
    return `<span class="card-fx" style="${inkVars(INKS[elements[0]] ?? INKS[card.group] ?? INKS.恢復)}"><i class="fx-rays"></i><i class="fx-dots"></i><i class="fx-pop"></i></span>`
      + (elements.length ? `<span class="fx-elements">${elements.map(id => `<b style="--sky:${rules.EFFECTS[id].color};--dot:${rules.EFFECTS[id].dark}">${glyphOf(id)}</b>`).join("")}</span>` : "");
  }
  const poster = card => `<div class="cover-poster rarity-cover" style="${coverVars(card.cover)}">${coverArt(card.cover)}<small>英雄製造所</small><strong>${card.name}</strong></div>`;

  // ── 出牌 ──
  const WORDS = { 餐點: "嗑！", 訓練: "喝！", 裝置: "鏘！", 恢復: "呼～", 封面: "轟！" };
  function burst(parent, x, y, card) {
    const element = card.cover ?? Object.keys(card.effect?.elements ?? {})[0], big = rules.rarityOf(card) === "rare" || card.cover;
    const node = document.createElement("span");
    node.className = `fx-burst ${big ? "big" : ""}`;
    node.style.cssText = `left:${x}px;top:${y}px;${card.cover ? coverVars(card.cover) : inkVars(INKS[element] ?? INKS[card.group] ?? INKS.恢復)}`;
    node.innerHTML = `<i></i><i></i><b>${WORDS[card.group] ?? "啪！"}</b>`;
    parent.append(node);
    setTimeout(() => node.remove(), big ? 900 : 640);
  }
  function cutIn(parent, card) {
    const node = document.createElement("div");
    node.className = "cover-cutin";
    node.style.cssText = coverVars(card.cover);
    node.innerHTML = `<div>${coverArt(card.cover)}</div><strong>${card.name}</strong>`;
    parent.append(node);
    setTimeout(() => node.remove(), 1250);
  }

  // 游標在封面上移動：人物、背景、亮膜各走各的，看起來有厚度
  document.addEventListener("pointermove", event => {
    const card = event.target.closest?.(".rarity-cover");
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty("--mx", ((event.clientX - box.left) / box.width - .5).toFixed(3));
    card.style.setProperty("--my", ((event.clientY - box.top) / box.height - .5).toFixed(3));
  }, { passive: true });

  globalThis.HeroMakerCardFx = { backdrop, poster, burst, cutIn, dress };
})();
