(() => {
  "use strict";

  const key = "hero-maker-run-v1";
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

  function snapshot(value) {
    if (!isObject(value) || !["training", "battle"].includes(value.phase) || value.busy === true ||
        !integer(value.day, 1, 10) || !integer(value.assistantTurn, 1, 1000) ||
        !integer(value.maxEnergy, 3, 5) || !integer(value.energy, 0, value.maxEnergy) ||
        !number(value.load, 0, 100) || !number(value.risk, 0, 100) || !number(value.morale, 0, MAX_SPIRIT) ||
        typeof value.trainingResolved !== "boolean" || typeof value.mulliganAvailable !== "boolean" ||
        !["fatigue", "burnedCount", "playedCount"].every(field => integer(value[field], 0, 1000)) ||
        !cardIds(value.hand, 10) || !cardIds(value.drawPile, 100) || !cardIds(value.discard, 100) ||
        value.hand.length + value.drawPile.length + value.discard.length !== 20 ||
        !label(value.comboName) || !number(value.comboMultiplier, .5, 2.2)) return null;
    const terminal = value.load >= 100 || value.morale <= 0;
    if (value.trainingResolved !== terminal ||
        !(value.trainingResolved ? ["success", "failure"].includes(value.trainingOutcome) : value.trainingOutcome === null) ||
        (value.trainingOutcome === "success" && value.load < 100) ||
        (value.trainingOutcome === "failure" && value.morale > 0)) return null;
    if (!Array.isArray(value.combo) || value.combo.length > 20 || !value.combo.every(item =>
      isObject(item) && typeof item.cardId === "string" && Object.hasOwn(CARD_BY_ID, item.cardId) &&
      item.role === CARD_BY_ID[item.cardId].recipeRole && ALL_PARTS.includes(item.partId))) return null;
    const parts = readParts(value.parts);
    if (!parts) return null;
    const wins = value.wins ?? 0;
    const losses = value.losses ?? 0;
    const runNumber = value.runNumber ?? 1;
    const bestWins = value.bestWins ?? 0;
    if (!integer(wins, 0, 10) || !integer(losses, 0, 10) || !integer(runNumber, 1, 1000000) ||
        !integer(bestWins, 0, 10) || wins + losses !== value.day - (value.phase === "training" ? 1 : 0)) return null;
    const battle = value.phase === "battle" ? readBattle(value.battle) : null;
    if (value.phase === "battle" && (!value.trainingResolved || !battle)) return null;
    if (value.phase === "training" && !["player", "result"].includes(value.turnState)) return null;
    return {
      phase: value.phase, turnState: value.phase === "battle" ? "battle" : value.trainingResolved ? "result" : "player",
      day: value.day, assistantTurn: value.assistantTurn, maxEnergy: value.maxEnergy, energy: value.energy,
      load: value.load, risk: value.risk, morale: value.morale,
      brace: number(value.brace, 0, 99) ? value.brace : 0, hit: number(value.hit, 0, 99) ? value.hit : 0,
      trainingResolved: value.trainingResolved, trainingOutcome: value.trainingOutcome,
      combo: value.combo.map(({ role, cardId, partId }) => ({ role, cardId, partId })),
      comboName: value.comboName, comboMultiplier: value.comboMultiplier,
      hand: [...value.hand], drawPile: [...value.drawPile], discard: [...value.discard],
      fatigue: value.fatigue, burnedCount: value.burnedCount, playedCount: value.playedCount,
      mulliganAvailable: value.mulliganAvailable, parts, battle,
      wins, losses, runNumber, bestWins,
      // 個人戰衣（舊存檔沒有這欄＝還沒定型，下次到第二階再定）
      costume: globalThis.HeroMakerRules?.readCostume?.(value.costume) ?? null,
      // 中途事件：還沒選的事件留著，讀檔後照樣要選；閉關那天讀回來仍是閉關
      pendingEvent: value.phase === "training" && Object.hasOwn(globalThis.HeroMakerRules?.EVENTS ?? {}, value.pendingEvent) ? value.pendingEvent : null,
      studyDay: value.phase === "training" && value.studyDay === true,
      // 這一輪的紀錄（舊存檔沒有＝空的）；有怪字的那幾筆丟掉，不讓整份存檔作廢
      log: Array.isArray(value.log) ? value.log.filter(label).slice(-400) : [],
      busy: false, selectedCardId: null, previewCardId: null, draggingCardId: null,
      pointerDrag: null, suppressClickCardId: null,
    };
  }

  function save(state) {
    try {
      const data = snapshot(state);
      if (!data) return false;
      globalThis.HeroMakerStore.setItem(key, JSON.stringify({ version: 1, state: data }));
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
      return isObject(data) && data.version === 1 ? snapshot(data.state) : null;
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
