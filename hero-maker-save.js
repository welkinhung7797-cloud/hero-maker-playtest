// 存檔：整輪養成（含打到一半的那一場）是一個純 JSON 物件，整包存、整包讀；讀到壞的就當沒有。
(() => {
  "use strict";
  const KEY = "hero-maker-run-v5", OLD = ["hero-maker-run-v2", "hero-maker-run-v3", "hero-maker-run-v4"];
  const engine = globalThis.HeroMakerEngine, rules = globalThis.HeroMakerRules;
  const store = () => globalThis.HeroMakerStore;
  const cards = (list, limit = 200) => Array.isArray(list) && list.length <= limit && list.every(id => typeof id === "string" && Object.hasOwn(engine.CARD_IDS, id));
  const within = (value, low, high) => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
  const known = (table, list) => Array.isArray(list) && list.every(id => Object.hasOwn(table, id));
  function goodBattle(b) {
    return b && Array.isArray(b.foes) && b.foes.length > 0 && b.foes.length < 4 && b.foes.every(foe => Object.hasOwn(engine.FOES, foe?.id)) && b.foes[b.aim] && known(engine.RELICS, b.relics) && Object.keys(b.powers).every(key => Object.hasOwn(engine.POWERS, key))
      && [b.draw, b.hand, b.disc, b.gone].every(pile => Array.isArray(pile) && cards(pile.map(item => item.id), 400))
      && [b.hero.hp, b.hero.max, b.hero.block, b.hero.str, b.hero.tempStr, b.hero.dex, b.hero.vuln, b.hero.weak, b.hero.frail, b.energy, b.turn, b.total, b.attacks, ...b.foes.flatMap(foe => [foe.hp, foe.max, foe.block, foe.str, foe.burn, foe.chill, foe.limit, foe.at, foe.dmg, foe.vuln, foe.weak, foe.artifact, foe.ritual, foe.thorns, foe.curl])].every(value => within(value, -99, 1e7));
  }
  function good(run) {
    if (!run || run.v !== 5 || !cards(run.deck) || !known(engine.RELICS, run.relics) || !known(engine.POTIONS, run.potions)) return false;
    if (![1, 2, 3].includes(run.act) || !within(run.hp, 0, 999) || !within(run.max, 1, 999) || !within(run.gold, 0, 1e6) || !Array.isArray(run.visited) || !Array.isArray(run.map?.nodes)) return false;
    if (run.school !== null && !Object.hasOwn(engine.SCHOOLS, run.school)) return false;
    if (![run.boss, run.heat, run.pity, run.easy].every(value => within(value, -9, 99)) || !within(run.sip, -99, 999) || !within(run.purge, 0, 9999)) return false;
    if (![run.met, run.told, run.flags, run.breaks, run.fed].every(Array.isArray) || !Object.keys(engine.GROWTH).every(key => within(run.grow?.[key], 0, 12))) return false;
    if (run.at !== null && !run.map.nodes.some(node => node.id === run.at)) return false;
    if (run.dream && !Object.hasOwn(engine.FORMS, run.dream) || !within(run.stage ?? 0, 0, 3)) return false;
    // 停在哪個畫面，就要有那個畫面的資料
    const story = globalThis.HeroMakerStory, needs = { scene: () => story.SCENES[run.scene?.id]?.lines[run.scene.line], loot: () => Array.isArray(run.loot?.rows), pick: () => run.loot?.rows[run.picks]?.cards, bossrelic: () => known(engine.RELICS, run.picks), event: () => story.EVENTS[run.event?.id], drill: () => run.drill?.opts?.every(i => story.DRILLS[i]), shop: () => run.shop?.cards, over: () => run.ending?.title, school: () => true, dream: () => true, map: () => true, rest: () => true, fight: () => run.fight };
    if (!needs[run.screen]?.()) return false;
    rules.getHeroAppearance(run.parts);          // 身體資料壞掉的話這裡就會丟錯
    return run.screen !== "fight" || goodBattle(run.battle);
  }
  globalThis.HeroMakerSave = Object.freeze({
    load() {
      try {
        const run = JSON.parse(store().getItem(KEY) || "null");
        if (good(run) && run.battle) engine.wire(run.battle);
        return good(run) ? { run, phase: run.screen === "fight" ? "fight" : run.visited.length ? "run" : "map" } : null;
      } catch (error) { console.warn("存檔讀不出來，重新開始", error); return null; }
    },
    save(run) { try { store().setItem(KEY, JSON.stringify(run)); return true; } catch (error) { console.warn("存檔失敗", error); return false; } },
    clear() { for (const key of [KEY, ...OLD]) try { store().removeItem(key); } catch { /* 清不掉就算了 */ } },
  });
})();
