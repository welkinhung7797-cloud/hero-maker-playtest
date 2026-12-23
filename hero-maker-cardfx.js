// 牌面：一張牌一個樣子，到處共用（手牌、獎勵、福利社、牌組、強化、合成）。
// 底色＝流派；上緣和牌名＝種類（紅攻擊、藍招式、黃整場有效）；越稀有畫面越滿；封面卡整張是玩家自己的英雄。
(() => {
  "use strict";
  const engine = globalThis.HeroMakerEngine, rules = globalThis.HeroMakerRules;
  // 底色、放射線、網點、爆炸框
  const INKS = {
    fire: ["#ffd31e", "#ffb01c", "#ef3f2d", "#fff3c4"], water: ["#a9e4ff", "#74c8f7", "#1b5fc0", "#ffffff"], air: ["#c9fbf0", "#8be6d8", "#2f9f98", "#ffffff"],
    earth: ["#f0c47c", "#dca35c", "#7a4d28", "#fff0cf"], electric: ["#b592ee", "#8f66d6", "#3c2580", "#ffe93d"], muscle: ["#ffb3a4", "#ff8d7a", "#c01f26", "#fff1e8"], none: ["#efe7d6", "#ddd2bb", "#a89a7d", "#ffffff"],
  };
  const inkVars = ([sky, ray, dot, pop]) => `--sky:${sky};--ray:${ray};--dot:${dot};--pop:${pop}`;
  const FORM_INKS = { claw: ["#ff5a3c", "#e3262e", "#2a0a10", "#fff"], wild: ["#ffcf1f", "#e3262e", "#2a0a10", "#fff"], palm: ["#9fe8ff", "#3f8bff", "#123a9c", "#fff"], mech: ["#2f6bea", "#1f4fd8", "#0a1740", "#8ff6ff"] };
  const coverVars = element => { const effect = rules.EFFECTS[element]; return FORM_INKS[element] ? inkVars(FORM_INKS[element]) : effect ? inkVars([effect.color, effect.light, effect.dark, "#fff"]) : inkVars(["#ff5a4a", "#e3262e", "#8f1410", "#fff"]); };

  // ── 封面圖：第一次要用才拍；英雄變了就重拍，舊圖先撐著 ──
  const shots = new Map(), queue = new Set();
  let look = null, lookKey = "", artModule = null, working = false, dressed = false;
  const layers = shot => `<img class="cv-back" src="${shot.back}" alt="" draggable="false"><img class="cv-hero" src="${shot.hero}" alt="" draggable="false">`;
  function paint(element) {
    const shot = shots.get(element);
    if (shot) document.querySelectorAll(`.cover-art[data-cover="${element}"]`).forEach(box => { if (box.dataset.shot !== shot.key) { box.dataset.shot = shot.key; box.innerHTML = layers(shot); } });
  }
  // 變身專屬牌：不管現在練到哪，牌上一定是變身後的樣子
  const FORM_LOOK = { claw: ["claw", 2], wild: ["claw", 3], palm: ["mech", 2], mech: ["mech", 3] };
  const dressAs = element => { if (!FORM_LOOK[element]) return look; const [form, stage] = FORM_LOOK[element]; return { ...look, physique: { ...look.physique, form, stage, grow: {} } }; };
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
        shots.set(element, { key, ...art.renderCover(element, dressAs(element), rules.EFFECTS) });
        paint(element);
        await new Promise(done => setTimeout(done, 30));
      }
    } catch (error) { console.warn("封面畫不出來，改用平面底圖", error); queue.clear(); } finally { working = false; }
  }
  function want(element) {
    look ??= rules.getHeroAppearance(rules.createFreshParts());
    if (shots.get(element)?.key === lookKey) return;
    queue.add(element);
    void work();
  }
  function dress(read, refresh) {
    if (dressed && !refresh) return;
    dressed = true;
    const appearance = read(), key = JSON.stringify(appearance);
    if (key === lookKey) return;
    look = appearance; lookKey = key;
    for (const element of shots.keys()) if (document.querySelector(`.cover-art[data-cover="${element}"]`)) want(element);
  }
  const coverArt = element => { want(element); const shot = shots.get(element); return `<span class="cover-art" data-cover="${element}">${shot ? layers(shot) : ""}</span><span class="cv-foil"></span>`; };

  // 牌上的字：數字比原本高＝綠、低＝紅；強化會變的數字加底線；流派關鍵字上色
  const WORDS = { 燃燒: "fire", 引爆: "fire", 冰凍: "water", 結凍: "water", 抽: "air", 力量: "muscle", 格擋: "earth", 易傷: "muscle", 虛弱: "electric", 脆弱: "electric", 消耗: "key" };
  const wordy = text => text.replace(/燃燒|引爆|冰凍|結凍|力量|格擋|易傷|虛弱|脆弱|消耗/g, word => `<em class="w-${WORDS[word]}">${word}</em>`);
  const textOf = (id, b = null) => engine.describe(id, b).map(part => part.t ? wordy(part.t) : `<b class="${part.n > part.base ? "up" : part.n < part.base ? "down" : ""} ${part.up ? "plus" : ""}">${part.n}</b>`).join("")
    .split(/(?<=[，。])/).map(clause => `<span class="cl">${clause}</span>`).join("");          // 換行只在標點後面，不會把「燃燒」切成兩半

  function face(id, { b = null, live = "" } = {}) {
    const info = engine.card(id), school = info.school && engine.SCHOOLS[info.school];
    const chips = (info.recipe ? [...new Set(info.recipe)] : info.school ? [info.school] : []).map(key => `<i style="--c:${engine.SCHOOLS[key].color}">${engine.SCHOOLS[key].glyph}</i>`).join("");
    const back = info.cover ? `<span class="card-fx is-cover" style="${coverVars(info.cover)}">${coverArt(info.cover)}</span>`
      : `<span class="card-fx" style="${inkVars(INKS[school ? info.school : "none"])}"><i class="fx-rays"></i><i class="fx-dots"></i><i class="fx-pop"></i></span>`;
    return `${back}<span class="hc-cost">${info.locked ? "—" : info.cost}</span><span class="hc-chips">${chips}</span>
      ${info.cover || info.locked ? '<span class="hc-pic"></span>' : `<img class="hc-pic" src="assets/cards/cut/${info.art ?? info.base}.webp" alt="" draggable="false">`}
      <strong class="hc-name">${info.name}</strong><span class="hc-text">${textOf(id, b)}</span>${live ? `<span class="hc-live">${live}</span>` : ""}`;
  }
  const classOf = id => { const info = engine.card(id); return `hc type-${info.type} rarity-${info.rarity} ${info.plus ? "plus" : ""}`; };
  const poster = info => `<div class="cover-poster rarity-cover" style="${coverVars(info.cover)}">${coverArt(info.cover)}<small>英雄製造所</small><strong>${info.name}</strong></div>`;
  function cutIn(parent, info) {
    const node = document.createElement("div");
    node.className = "cover-cutin";
    node.style.cssText = coverVars(info.cover);
    node.innerHTML = `<div>${coverArt(info.cover)}</div><strong>${info.name}</strong>`;
    parent.append(node);
    setTimeout(() => node.remove(), 1150);
  }
  document.addEventListener("pointermove", event => {
    const node = event.target.closest?.(".rarity-cover");
    if (!node) return;
    const box = node.getBoundingClientRect();
    node.style.setProperty("--mx", ((event.clientX - box.left) / box.width - .5).toFixed(3));
    node.style.setProperty("--my", ((event.clientY - box.top) / box.height - .5).toFixed(3));
  }, { passive: true });
  globalThis.HeroMakerCardFx = { face, classOf, textOf, wordy, poster, cutIn, dress };
})();
