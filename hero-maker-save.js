// 存檔：整輪養成（含打到一半的那一場）是一個純 JSON 物件，整包存、整包讀；讀到壞的就當沒有。
(() => {
  "use strict";
  const KEY = "hero-maker-run-v3", OLD = ["hero-maker-run-v2"];
  const engine = globalThis.HeroMakerEngine, rules = globalThis.HeroMakerRules;
  const store = () => globalThis.HeroMakerStore;
  const cards = (list, limit = 200) => Array.isArray(list) && list.length <= limit && list.every(id => typeof id === "string" && Object.hasOwn(engine.CARD_IDS, id));
  const within = (value, low, high) => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
  const known = (table, list) => Array.isArray(list) && list.every(id => Object.hasOwn(table, id));
  function goodBattle(b) {
    return b && Object.hasOwn(engine.FOES, b.foe?.id) && known(engine.RELICS, b.relics) && Object.keys(b.powers).every(key => Object.hasOwn(engine.POWERS, key))
      && [b.draw, b.hand, b.disc, b.gone].every(pile => Array.isArray(pile) && cards(pile.map(item => item.id), 400))
      && [b.hero.hp, b.hero.max, b.hero.block, b.hero.str, b.hero.tempStr, b.foe.hp, b.foe.max, b.foe.block, b.foe.burn, b.foe.chill, b.foe.limit, b.energy, b.turn].every(value => within(value, -99, 1e7));
  }
  function good(run) {
    if (!run || run.v !== 3 || !cards(run.deck) || !known(engine.RELICS, run.relics) || !known(engine.POTIONS, run.potions)) return false;
    if (![1, 2, 3].includes(run.act) || !within(run.hp, 0, 999) || !within(run.max, 1, 999) || !within(run.gold, 0, 1e6) || !Array.isArray(run.visited) || !Array.isArray(run.map?.nodes)) return false;
    if (run.school !== null && !Object.hasOwn(engine.SCHOOLS, run.school)) return false;
    rules.getHeroAppearance(run.parts);          // 身體資料壞掉的話這裡就會丟錯
    return run.screen !== "fight" || goodBattle(run.battle);
  }
  globalThis.HeroMakerSave = Object.freeze({
    load() {
      try {
        const run = JSON.parse(store().getItem(KEY) || "null");
        return good(run) ? { run, phase: run.screen === "fight" ? "fight" : run.visited.length ? "run" : "map" } : null;
      } catch (error) { console.warn("存檔讀不出來，重新開始", error); return null; }
    },
    save(run) { try { store().setItem(KEY, JSON.stringify(run)); return true; } catch (error) { console.warn("存檔失敗", error); return false; } },
    clear() { for (const key of [KEY, ...OLD]) try { store().removeItem(key); } catch { /* 清不掉就算了 */ } },
  });
})();
