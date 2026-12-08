(() => {
  "use strict";

  // 第二版（2026-12-08 爬塔）：多了地圖、牌組、道具、飲料。舊的十日制存檔格式不相容，讀不到就開新的一輪。
  const key = "hero-maker-run-v2";
  const { ALL_PARTS, BASE_ELEMENTS, EFFECTS, CARD_BY_ID, MAX_SPIRIT } = globalThis.HeroMakerRules;
  const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const number = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
  const integer = (value, min, max) => Number.isInteger(value) && number(value, min, max);
  const label = value => typeof value === "string" && value.length <= 200 && !/[<>&\u0000-\u001f]/u.test(value);
  const cardIds = (value, max) => Array.isArray(value) && value.length <= max &&
    value.every(id => typeof id === "string" && Object.hasOwn(CARD_BY_ID, id));

  function readParts(parts) {
    if (!isObject(parts)) return null;
    const result = {};
    for (const id of ALL_PARTS) {
      const part = parts[id];
      if (!isObject(part) || !isObject(part.elements)) return null;
      if (!["size", "length", "elasticity"].every(field => number(part[field], 0, 5)) ||
          !["power", "speed", "guard"].every(field => number(part[field], 0, 20)) ||
          !number(part.strain, 0, 6)) return null;
      const elements = Object.keys(BASE_ELEMENTS);
      if (!elements.every(element => number(part.elements[element], 0, 5)) ||
          !Array.isArray(part.elementOrder) || part.elementOrder.length > elements.length ||
          new Set(part.elementOrder).size !== part.elementOrder.length ||
          !part.elementOrder.every(element => elements.includes(element)) ||
          !(part.forcedEffect === null || (typeof part.forcedEffect === "string" && Object.hasOwn(EFFECTS, part.forcedEffect)))) return null;
      result[id] = {
        size: part.size, length: part.length, elasticity: part.elasticity,
        power: part.power, speed: part.speed, guard: part.guard, strain: part.strain,
        elements: Object.fromEntries(elements.map(element => [element, part.elements[element]])),
        elementOrder: [...part.elementOrder], forcedEffect: part.forcedEffect,
        fat: number(part.fat, 0, 40) ? part.fat : 0, tone: number(part.tone, 0, 40) ? part.tone : 0,
        reps: number(part.reps, 0, 200) ? part.reps : 0, gear: number(part.gear, 0, 40) ? part.gear : 0,
        // 天才路線（舊存檔沒有＝0／沒變異）
        brain: number(part.brain, 0, 30) ? part.brain : 0,
        mutation: ["flame_body", "rock_body", "spider_sense"].includes(part.mutation) ? part.mutation : null,
      };
    }
    return result;
  }

  function readCombatant(value, hero) {
    if (!isObject(value) || !number(value.maxHp, 1, 100000) ||
        !["power", "speed", "guard"].every(field => number(value[field], 0, 10000))) return null;
    const result = { maxHp: value.maxHp, power: value.power, speed: value.speed, guard: value.guard };
    if (hero) {
      if (!Array.isArray(value.abilities) || value.abilities.length < 1 || value.abilities.length > ALL_PARTS.length ||
          !value.abilities.every(ability => isObject(ability) && ALL_PARTS.includes(ability.partId) &&
            label(ability.name) && number(ability.damage, 0, 10000) && number(ability.weight, 0, 10000) &&
            typeof ability.effect === "string" && Object.hasOwn(EFFECTS, ability.effect))) return null;
      result.abilities = value.abilities.map(({ partId, name, damage, weight, effect }) => ({ partId, name, damage, weight, effect }));
    } else {
      if (!label(value.name) || !label(value.intro) || !Array.isArray(value.attacks) ||
          !value.attacks.length || value.attacks.length > 12 || !value.attacks.every(label)) return null;
      Object.assign(result, { name: value.name, intro: value.intro, attacks: [...value.attacks] });
    }
    return result;
  }

  function readBattle(value) {
    if (!isObject(value) || value.finished !== true || typeof value.victory !== "boolean") return null;
    const hero = readCombatant(value.hero, true);
    const enemy = readCombatant(value.enemy, false);
    if (!hero || !enemy || !number(value.heroHp, 0, hero.maxHp) || !number(value.enemyHp, 0, enemy.maxHp) ||
        !integer(value.tick, 0, 1000) || !integer(value.actionIndex, 0, 1000) ||
        !["heroGauge", "enemyGauge", "heroShield", "damage", "taken"].every(field => number(value[field], 0, 100000)) ||
        !label(value.lastSkill)) return null;
    return {
      hero, enemy, heroHp: value.heroHp, enemyHp: value.enemyHp,
      tick: value.tick, actionIndex: value.actionIndex,
      heroGauge: value.heroGauge, enemyGauge: value.enemyGauge, heroShield: value.heroShield,
      damage: value.damage, taken: value.taken, lastSkill: value.lastSkill,
      finished: true, victory: value.victory,
    };
  }

  const RULES = globalThis.HeroMakerRules;
  const NODE_TYPES = ["fight", "elite", "event", "rest", "shop", "chest", "boss"];
  const SCREENS = ["map", "fight", "reward", "rest", "shop", "event", "over"];
  const idList = (value, max, table) => Array.isArray(value) && value.length <= max && value.every(id => typeof id === "string" && Object.hasOwn(table, id));
  const offers = (value, max, table) => Array.isArray(value) && value.length <= max && value.every(item => isObject(item) &&
    typeof item.id === "string" && Object.hasOwn(table, item.id) && integer(item.price, 0, 9999) && typeof item.sold === "boolean");
  const copyOffers = list => list.map(({ id, price, sold }) => ({ id, price, sold }));

  function readRun(value) {
    const { RELICS, POTIONS, RUN, RUN_EVENTS, MACHINE_BY_ID } = RULES;
    if (!isObject(value) || !integer(value.act, 1, RUN.ACTS) || !isObject(value.map) || !Array.isArray(value.map.nodes) ||
        value.map.nodes.length < 2 || value.map.nodes.length > 40) return null;
    const nodes = [];
    for (const node of value.map.nodes) {
      if (!isObject(node) || typeof node.id !== "string" || node.id.length > 8 || !integer(node.row, 0, 12) || !number(node.col, 0, 8) ||
          !NODE_TYPES.includes(node.type) || !Array.isArray(node.next) || node.next.length > 4 ||
          !node.next.every(id => typeof id === "string" && id.length <= 8)) return null;
      nodes.push({ id: node.id, row: node.row, col: node.col, type: node.type, next: [...node.next] });
    }
    const ids = new Set(nodes.map(node => node.id));
    if (ids.size !== nodes.length || !nodes.every(node => node.next.every(id => ids.has(id)))) return null;
    if (!(value.at === null || ids.has(value.at)) || !Array.isArray(value.visited) || value.visited.length > 20 || !value.visited.every(id => ids.has(id))) return null;
    if (!SCREENS.includes(value.screen) || !cardIds(value.deck, 80) || value.deck.length < 1 || value.deck.includes("sore")) return null;
    if (!integer(value.gold, 0, 99999) || !idList(value.relics, 20, RELICS) || !idList(value.potions, RUN.POTIONS, POTIONS) || !integer(value.removeCost, 0, 9999)) return null;
    let reward = null, shop = null;
    if (value.reward !== null && value.reward !== undefined) {
      const item = value.reward;
      if (!isObject(item) || !["normal", "elite", "boss", "chest"].includes(item.kind) || !integer(item.gold, 0, 999) || !cardIds(item.cards, 3) ||
          !["goldTaken", "cardTaken", "relicTaken", "potionTaken"].every(field => typeof item[field] === "boolean") ||
          !(item.relic === null || Object.hasOwn(RELICS, item.relic)) || !(item.potion === null || Object.hasOwn(POTIONS, item.potion)) ||
          !(item.bossRelics === null || idList(item.bossRelics, 3, RELICS))) return null;
      reward = { kind: item.kind, gold: item.gold, goldTaken: item.goldTaken, cards: [...item.cards], cardTaken: item.cardTaken, relic: item.relic, relicTaken: item.relicTaken,
        potion: item.potion, potionTaken: item.potionTaken, bossRelics: item.bossRelics ? [...item.bossRelics] : null };
    }
    if (value.shop !== null && value.shop !== undefined) {
      const item = value.shop;
      if (!isObject(item) || !offers(item.cards, 6, CARD_BY_ID) || !offers(item.relics, 4, RELICS) || !offers(item.potions, 4, POTIONS) || typeof item.removed !== "boolean") return null;
      shop = { cards: copyOffers(item.cards), relics: copyOffers(item.relics), potions: copyOffers(item.potions), removed: item.removed };
    }
    const event = typeof value.event === "string" && Object.hasOwn(RUN_EVENTS, value.event) ? value.event : null;
    if ((value.screen === "reward" && !reward) || (value.screen === "shop" && !shop) || (value.screen === "event" && !event)) return null;
    const count = (field, max) => integer(value[field], 0, max) ? value[field] : 0;
    return {
      act: value.act, map: { nodes }, at: value.at, visited: [...value.visited], screen: value.screen, deck: [...value.deck], gold: value.gold,
      relics: [...new Set(value.relics)], potions: [...value.potions], removeCost: value.removeCost, reward, shop, event,
      lastFoe: typeof value.lastFoe === "string" && Object.hasOwn(MACHINE_BY_ID, value.lastFoe) ? value.lastFoe : null,
      lastEvent: typeof value.lastEvent === "string" && Object.hasOwn(RUN_EVENTS, value.lastEvent) ? value.lastEvent : null,
      level: count("level", 1000), fights: count("fights", 100), elites: count("elites", 100), bosses: count("bosses", 3),
      cleared: value.cleared === true, graduated: value.graduated === true, score: count("score", 10),
    };
  }

  function snapshot(value) {
    const { MACHINE_BY_ID } = RULES;
    if (!isObject(value) || !["map", "training", "battle"].includes(value.phase) || value.busy === true) return null;
    const run = readRun(value.run);
    if (!run || !integer(value.maxMorale, 1, 300) || !number(value.morale, 0, value.maxMorale) || !integer(value.day, 1, 10)) return null;
    const parts = readParts(value.parts);
    if (!parts) return null;
    const wins = value.wins ?? 0, losses = value.losses ?? 0, runNumber = value.runNumber ?? 1, bestWins = value.bestWins ?? 0;
    if (!integer(wins, 0, 3) || !integer(losses, 0, 3) || !integer(runNumber, 1, 1000000) || !integer(bestWins, 0, 10)) return null;
    // 打機器的那些欄位：正在打（或剛打完、還在看實戰結果）才檢查；在地圖上的時候一律清成空的
    const fighting = value.phase !== "map";
    let fight = { foe: null, goal: 100, load: 0, assistantTurn: 1, maxEnergy: 3, energy: 3, brace: 0, hit: 0, combo: [], comboName: "等待前菜", comboMultiplier: 1,
      hand: [], drawPile: [], discard: [], trainingResolved: false, trainingOutcome: null, playedCount: 0, cardsThisTurn: 0, fightFlags: {} };
    if (fighting) {
      const foe = value.foe;
      if (!isObject(foe) || typeof foe.id !== "string" || !Object.hasOwn(MACHINE_BY_ID, foe.id) || !["normal", "elite", "boss"].includes(foe.kind) || !number(foe.scale, .2, 9)) return null;
      if (!integer(value.goal, 1, 2000) || !number(value.load, 0, value.goal) || !integer(value.assistantTurn, 1, 1000) ||
          !integer(value.maxEnergy, 3, 5) || !integer(value.energy, 0, 12) || typeof value.trainingResolved !== "boolean" ||
          !cardIds(value.hand, 12) || !cardIds(value.drawPile, 120) || !cardIds(value.discard, 120) ||
          !label(value.comboName) || !number(value.comboMultiplier, .5, 2.6)) return null;
      const terminal = value.load >= value.goal || value.morale <= 0;
      if (value.trainingResolved !== terminal ||
          !(value.trainingResolved ? ["success", "failure"].includes(value.trainingOutcome) : value.trainingOutcome === null)) return null;
      if (!Array.isArray(value.combo) || value.combo.length > 20 || !value.combo.every(item =>
        isObject(item) && typeof item.cardId === "string" && Object.hasOwn(CARD_BY_ID, item.cardId) &&
        item.role === CARD_BY_ID[item.cardId].recipeRole && ALL_PARTS.includes(item.partId))) return null;
      fight = {
        foe: { id: foe.id, kind: foe.kind, scale: foe.scale }, goal: value.goal, load: value.load, assistantTurn: value.assistantTurn,
        maxEnergy: value.maxEnergy, energy: value.energy, brace: number(value.brace, 0, 999) ? value.brace : 0, hit: number(value.hit, 0, 99) ? value.hit : 0,
        combo: value.combo.map(({ role, cardId, partId }) => ({ role, cardId, partId })), comboName: value.comboName, comboMultiplier: value.comboMultiplier,
        hand: [...value.hand], drawPile: [...value.drawPile], discard: [...value.discard],
        trainingResolved: value.trainingResolved, trainingOutcome: value.trainingOutcome,
        playedCount: integer(value.playedCount, 0, 1000) ? value.playedCount : 0, cardsThisTurn: integer(value.cardsThisTurn, 0, 100) ? value.cardsThisTurn : 0,
        fightFlags: { protein: value.fightFlags?.protein === true },
      };
    }
    const battle = value.phase === "battle" ? readBattle(value.battle) : null;
    if (value.phase === "battle" && (!fight.trainingResolved || !battle || !run.reward)) return null;
    return {
      phase: value.phase, turnState: value.phase === "battle" ? "battle" : fight.trainingResolved ? "result" : "player",
      day: value.day, run, maxMorale: value.maxMorale, morale: value.morale, ...fight,
      risk: 0, grid: null, gridDone: {},
      mastery: Object.fromEntries(ALL_PARTS.map(partId => [partId, number(value.mastery?.[partId], 0, 99) ? value.mastery[partId] : 0])),
      fatigue: 0, burnedCount: 0, mulliganAvailable: false, parts, battle,
      wins, losses, runNumber, bestWins,
      // 個人戰衣（還沒定型＝null，下次到第二階再定）
      costume: RULES?.readCostume?.(value.costume) ?? null,
      pendingEvent: null,
      studyDay: value.studyDay === true,
      // 這一輪的紀錄；有怪字的那幾筆丟掉，不讓整份存檔作廢
      log: Array.isArray(value.log) ? value.log.filter(label).slice(-400) : [],
      busy: false, selectedCardId: null, previewCardId: null, draggingCardId: null,
      pointerDrag: null, suppressClickCardId: null,
    };
  }

  function save(state) {
    try {
      const data = snapshot(state);
      if (!data) return false;
      globalThis.HeroMakerStore.setItem(key, JSON.stringify({ version: 2, state: data }));
      return true;
    } catch {
      return false;
    }
  }

  function load() {
    try {
      const stored = globalThis.HeroMakerStore.getItem(key);
      if (!stored || stored.length > 100000) return null;
      const data = JSON.parse(stored);
      return isObject(data) && data.version === 2 ? snapshot(data.state) : null;
    } catch {
      return null;
    }
  }

  function clear() {
    try {
      globalThis.HeroMakerStore.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  globalThis.HeroMakerSave = Object.freeze({ key, save, load, clear });
})();
