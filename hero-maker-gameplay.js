(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const rules = globalThis.HeroMakerRules;
  const {
    PARTS, ALL_PARTS, BASE_ELEMENTS, EFFECTS, CARDS, CARD_BY_ID, MAX_SPIRIT,
    createFreshParts, getCardTrainingValue, getCardRisk,
    applyCardEffect, resolveEffect
  } = rules;
  function getHeroAppearance(parts) {
    const appearance = rules.getHeroAppearance(parts);
    const physique = appearance.physique;
    physique.base = meta?.base() ?? { body: "male", species: "human" };
    const fresh = rules.getCostume(parts, physique.base, physique.route, physique.powers);
    if (parts === state.parts) {
      if (physique.tier >= 2 && !state.costume) state.costume = fresh;
      physique.costume = state.costume ?? fresh;
    } else physique.costume = fresh;
    return appearance;
  }
  globalThis.addEventListener("hero-base-changed", () => updateHeroPreview());
  const POWER_MOVES = {
    blast: { name: "雙掌連環爆破", damage: 1.6, partId: "arms" },
    engine: { name: "排氣全開迴旋踢", damage: 1.35, slow: 4, partId: "legs" },
    harden: { name: "岩甲硬碰硬", damage: 1.2, shield: 10, partId: "core" },
    web: { name: "絲線捆縛", damage: 1.1, slow: 7, partId: "arms" },
    armor: { name: "核心過載砲", damage: 1.5, shield: 4, partId: "core" },
    hammer: { name: "雷霆墜鎚", damage: 1.75, partId: "head" },
    rage: { name: "狂暴亂打", damage: 1.65, partId: "arms" },
    claws: { name: "三連爪擊", damage: 1.45, slow: 2, partId: "arms" },
    shield: { name: "圓盾衝撞", damage: 1.15, shield: 12, partId: "core" },
    hover: { name: "空中俯衝", damage: 1.3, slow: 5, partId: "legs" },
    eyebeam: { name: "雙眼射線", damage: 1.55, slow: 3, partId: "head" },
    stretch: { name: "橡膠火箭拳", damage: 1.5, slow: 3, partId: "arms" },
    blade: { name: "雙刀十字斬", damage: 1.6, partId: "arms" },
    bow: { name: "三連穿雲箭", damage: 1.4, slow: 4, partId: "head" },
    cannon: { name: "臂砲全力轟擊", damage: 1.7, partId: "arms" },
    magic: { name: "五行法陣", damage: 1.45, slow: 5, partId: "arms" },
    aura: { name: "鬥氣全開連打", damage: 1.75, partId: "core" },
    wings: { name: "振翅俯衝", damage: 1.3, slow: 5, partId: "legs" },
    speedster: { name: "殘影百連擊", damage: 1.35, slow: 7, partId: "legs" },
    psychic: { name: "念力碎石雨", damage: 1.5, slow: 5, partId: "head" },
    metal: { name: "鋼鐵衝撞", damage: 1.3, shield: 12, partId: "core" },
    shrink: { name: "縮小突襲", damage: 1.55, slow: 3, partId: "legs" },
    spirit: { name: "守護靈連打", damage: 1.8, partId: "arms" },
    backarms: { name: "四臂擒拿", damage: 1.4, slow: 6, partId: "core" },
    elembody: { name: "元素解放", damage: 1.7, shield: 6, partId: "core" },
    stealth: { name: "影子偷襲", damage: 1.6, slow: 4, partId: "legs" },
    clones: { name: "分身圍毆", damage: 1.65, slow: 3, partId: "arms" },
    genius_armor: { name: "全武裝齊射", damage: 1.9, shield: 6, partId: "arms" },
    iron_tyrant: { name: "鐵腕魔導砲", damage: 1.8, slow: 4, partId: "arms" },
    flame_body: { name: "烈焰新星", damage: 1.85, partId: "core" },
    rock_body: { name: "岩石重拳", damage: 1.7, shield: 14, partId: "arms" },
    spider_sense: { name: "危險感應反擊", damage: 1.5, slow: 6, partId: "legs" }
  };
  const ENEMY_TRAITS = [
    { weak: "legs", quirk: null, text: "弱點：雙腳的招式（跑得掉就不用加班）" },
    { weak: "arms", quirk: "regen", text: "弱點：雙手的招式（把表單撕了）｜會自己補血" },
    { weak: "head", quirk: "first", text: "弱點：頭部的招式（講道理講贏他）｜開場搶先出手" },
    { weak: "arms", quirk: "first", text: "弱點：雙手的招式（一掌按掉）｜開場搶先出手" },
    { weak: "legs", quirk: "thick", text: "弱點：雙腳的招式（下車用走的）｜血特別厚" },
    { weak: "core", quirk: "regen", text: "弱點：身體的招式（吃得比他多）｜會自己補血" },
    { weak: "core", quirk: "enrage", text: "弱點：身體的招式（身材比他好）｜血量過半後變兇" },
    { weak: "head", quirk: "first", text: "弱點：頭部的招式（考卷寫滿）｜開場搶先出手" },
    { weak: "butt", quirk: "thick", text: "弱點：屁股的招式（坐著不搬）｜血特別厚" },
    { weak: "butt", quirk: "enrage", text: "弱點：屁股的招式（把他的椅子坐垮）｜血量過半後變兇" }
  ];
  const HAIR_IDS = ["sidepart", "spiky", "slick", "mohawk", "ponytail", "afro", "long", "buns", "bald"];
  const MAX_HAND = rules.TRAIN.HAND_MAX;
  let battleHits = [], shownHp = null;
  const zoneLatch = { on: false, until: 0 };
  let trayHold = null;
  let heroPreview = null;
  let battlePreview = null;
  let previewModule = null;
  const meta = globalThis.HeroMakerMeta ?? null;
  const cardFx = globalThis.HeroMakerCardFx ?? null;

  const state = {
    phase: "map",
    turnState: "player",
    day: 3,
    run: null,
    maxMorale: MAX_SPIRIT,
    foe: null,
    goal: 100,
    cardsThisTurn: 0,
    fightFlags: {},
    runNumber: 1,
    wins: 0,
    losses: 0,
    bestWins: 0,
    assistantTurn: 1,
    maxEnergy: 3,
    energy: 3,
    load: 0,
    risk: 0,
    morale: MAX_SPIRIT,
    trainingResolved: false,
    trainingOutcome: null,
    combo: [],
    grid: null,
    gridDone: {},
    mastery: rules.freshMastery(),
    comboName: "等待前菜",
    comboMultiplier: 1,
    selectedCardId: null,
    previewCardId: null,
    draggingCardId: null,
    pointerDrag: null,
    suppressClickCardId: null,
    hand: [],
    drawPile: [],
    discard: [],
    fatigue: 0,
    burnedCount: 0,
    mulliganAvailable: true,
    playedCount: 0,
    busy: false,
    battleToken: 0,
    battle: null,
    costume: null,
    pendingEvent: null,
    studyDay: false,
    parts: createFreshParts()
  };

  const refs = {
    dayNumber: $("#dayNumber"),
    resetGameButton: $("#resetGameButton"),
    trainingScreen: $("#trainingScreen"),
    battleScreen: $("#battleScreen"),
    trainingZone: $("#trainingZone"),
    trainingHero: $("#trainingHero"),
    hero3DToggle: $("#hero3DToggle"),
    hero3DMessage: $("#hero3DMessage"),
    hero3DPreview: $("#hero3DPreview"),
    hero3DViewport: $("#hero3DViewport"),
    hero3DTargets: $("#hero3DTargets"),
    hero3DFront: $("#hero3DFront"),
    hero3DSide: $("#hero3DSide"),
    hero3DBaseline: $("#hero3DBaseline"),
    hero3DViewState: $("#hero3DViewState"),
    battleHero: $("#battleHero"),
    heroSpeech: $("#heroSpeech"),
    turnBanner: $("#turnBanner"),
    turnBannerTitle: $("#turnBannerTitle"),
    turnBannerDetail: $("#turnBannerDetail"),
    trainingOpponent: $("#trainingOpponent"),
    opponentActionLabel: $("#opponentActionLabel"),
    opponentIntentPanel: $("#opponentIntentPanel"),
    opponentIntentName: $("#opponentIntentName"),
    opponentIntentText: $("#opponentIntentText"),
    targetInstruction: $("#targetInstruction"),
    heroBuildLabel: $("#heroBuildLabel"),
    heroTypeLabel: $("#heroTypeLabel"),
    loadNumber: $("#loadNumber"),
    moraleNumber: $("#moraleNumber"),
    loadAxisNumber: $("#loadAxisNumber"),
    loadFill: $("#loadFill"),
    riskFill: $("#riskFill"),
    riskNumber: $("#riskNumber"),
    phaseTrainingNumber: $("#phaseTrainingNumber"),
    assistantTurnNumber: $("#assistantTurnNumber"),
    statusStrength: $("#statusStrength"),
    statusSpeed: $("#statusSpeed"),
    statusDefense: $("#statusDefense"),
    statusSpecial: $("#statusSpecial"),
    bodyPartsSummary: $("#bodyPartsSummary"),
    comboName: $("#comboName"),
    comboMultiplier: $("#comboMultiplier"),
    selectionEyebrow: $("#selectionEyebrow"),
    selectionTitle: $("#selectionTitle"),
    selectionDescription: $("#selectionDescription"),
    selectedEffects: $("#selectedEffects"),
    cancelSelectionButton: $("#cancelSelectionButton"),
    energyNumber: $("#energyNumber"),
    energyMaxNumber: $("#energyMaxNumber"),
    energyPips: $("#energyPips"),
    deckCount: $("#deckCount"),
    discardCount: $("#discardCount"),
    playedCount: $("#playedCount"),
    refreshHandButton: $("#refreshHandButton"),
    endTurnButton: $("#endTurnButton"),
    startBattleButton: $("#startBattleButton"),
    handCountLabel: $("#handCountLabel"),
    hand: $("#hand"),
    battleHeroName: $("#battleHeroName"),
    heroHpBar: $("#heroHpBar"),
    heroHpText: $("#heroHpText"),
    enemyName: $("#enemyName"),
    enemyHpBar: $("#enemyHpBar"),
    enemyHpText: $("#enemyHpText"),
    battleRoundLabel: $("#battleRoundLabel"),
    battleTimer: $("#battleTimer"),
    heroBattleSpeech: $("#heroBattleSpeech"),
    enemyBattleSpeech: $("#enemyBattleSpeech"),
    enemyFighter: $("#enemyFighter"),
    actionCallout: $("#actionCallout"),
    battleLog: $("#battleLog"),
    resultOverlay: $("#resultOverlay"),
    resultKicker: $("#resultKicker"),
    resultTitle: $("#resultTitle"),
    resultSummary: $("#resultSummary"),
    resultDamage: $("#resultDamage"),
    resultTaken: $("#resultTaken"),
    resultSkill: $("#resultSkill"),
    continueButton: $("#continueButton")
  };

  const frame = $("#gameFrame");
  const SVG_NS = "http://www.w3.org/2000/svg";
  let aimSvg = null, flightFrom = null, lastEnergy = null, lastImpact = null, previewDownAt = null;
  const drawMarks = new Map();
  const frameLocal = (x, y) => { const box = frame.getBoundingClientRect(); return [x - box.left, y - box.top]; };
  function fixedOrigin() {
    const probe = document.createElement("i");
    probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0";
    refs.hand.append(probe);
    const box = probe.getBoundingClientRect();
    probe.remove();
    return { x: box.left, y: box.top };
  }

  function drawAimArrow(startX, startY, endX, endY, hot) {
    if (!aimSvg) {
      aimSvg = document.createElementNS(SVG_NS, "svg");
      aimSvg.setAttribute("class", "aim-arrow");
      frame.append(aimSvg);
    }
    const [ax, ay] = frameLocal(startX, startY), [bx, by] = frameLocal(endX, endY);
    const cx = ax, cy = by - Math.abs(bx - ax) * .12;
    const unit = frame.clientWidth / 100, count = 15;
    let shapes = "";
    for (let index = 1; index <= count; index += 1) {
      const t = index / count, u = 1 - t;
      const x = u * u * ax + 2 * u * t * cx + t * t * bx, y = u * u * ay + 2 * u * t * cy + t * t * by;
      const angle = Math.atan2(2 * u * (cy - ay) + 2 * t * (by - cy), 2 * u * (cx - ax) + 2 * t * (bx - cx)) * 180 / Math.PI;
      const head = index === count, size = unit * (head ? 2 : .5 + .55 * t);
      shapes += `<polygon class="${head ? "head" : ""}" points="${head ? "-1,-.8 1,0 -1,.8 -.5,0" : "-.7,-.62 .7,0 -.7,.62 -.25,0"}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(${size.toFixed(2)})"/>`;
    }
    aimSvg.innerHTML = shapes;
    aimSvg.classList.toggle("hot", Boolean(hot));
    aimSvg.style.display = "block";
  }
  function hideAimArrow() {
    if (aimSvg) aimSvg.style.display = "none";
  }

  function spawnImpact(center, card) {
    const [x, y] = frameLocal(center.x, center.y);
    const burst = document.createElement("i");
    burst.className = "impact-burst";
    burst.style.left = `${x}px`;
    burst.style.top = `${y}px`;
    frame.append(burst);
    setTimeout(() => burst.remove(), 520);
    cardFx?.burst(frame, x, y, card);
    const shown = state.studyDay ? [{ text: `頭腦 +${rules.studyEffect(card.effect).brain}` }] : card.tags;
    shown.forEach((tag, index) => floatText(x, y, tag.text, tag.kind, index));
  }
  function floatText(x, y, label, kind, index = 0) {
    const number = document.createElement("b");
    number.className = `float-num ${kind || ""}`;
    number.textContent = label;
    number.style.left = `${x}px`;
    number.style.top = `${y - index * frame.clientWidth * .021}px`;
    number.style.animationDelay = `${index * 90}ms`;
    frame.append(number);
    setTimeout(() => number.remove(), 1400 + index * 90);
  }
  function gridStamp(label, learned) {
    const box = $("#bodyGrid").getBoundingClientRect();
    const [x, y] = frameLocal(box.left + box.width / 2, box.top + box.height * (learned ? .45 : .5));
    const stamp = document.createElement("b");
    stamp.className = `grid-stamp ${learned ? "learned" : ""}`;
    stamp.textContent = label;
    stamp.style.left = `${x}px`;
    stamp.style.top = `${y}px`;
    frame.append(stamp);
    setTimeout(() => stamp.remove(), learned ? 2600 : 1500);
  }
  function popNumber(element, label, kind) {
    if (!element) return;
    const box = element.getBoundingClientRect();
    const [x, y] = frameLocal(box.left + box.width / 2, box.bottom + frame.clientWidth * .035);
    floatText(x, y, label, kind);
    element.classList.remove("num-pop");
    void element.offsetWidth;
    element.classList.add("num-pop");
  }

  function placeDetail(anchor) {
    const panel = $(".ux-detail");
    if (!panel || !anchor) return;
    const room = $(".ux-room").getBoundingClientRect(), box = anchor.getBoundingClientRect();
    const stage = $("#hero3DViewport").getBoundingClientRect();
    const left = stage.left + stage.width * .02;
    const top = stage.bottom - panel.offsetHeight - stage.height * .1;
    panel.style.left = `${left - room.left}px`;
    panel.style.top = `${top - room.top}px`;
  }

  function layoutDropZones() {
    requestAnimationFrame(layoutDropZones);
    const targeting = refs.hero3DTargets.classList.contains("targeting");
    if (targeting && !zoneLatch.on) zoneLatch.until = performance.now() + 450;
    zoneLatch.on = targeting;
    if (!targeting || performance.now() > zoneLatch.until) return;
    const band = heroPreview?.bands?.();
    const view = refs.hero3DViewport.getBoundingClientRect(), host = refs.hero3DTargets.getBoundingClientRect();
    if (!band || !view.width || !host.width) return;
    const W = host.width, H = host.height;
    const py = value => view.top - host.top + value * view.height;
    const cx = view.left - host.left + band.x * view.width;
    const half = clamp(band.wide * band.perUnit * view.width * .27, W * .045, W * .085);
    let top = Math.max(H * .12, py(band.top) - H * .02);   // 上面那一條留給訓練進度
    let neck = Math.max(py(band.rawNeck), top + H * .1);   // 脖子骨頭的高度＝下巴
    let waist = Math.max(py(band.waist), neck + H * .07);
    let hip = Math.max(py(band.hip), waist + H * .07);
    let feet = Math.max(py(band.feet) + H * .03, hip + H * .1);
    feet = Math.min(feet, Math.max(H * .9, hip + H * .08));   // 最下面留給那一句提示：只裁掉雙腳那一塊的下緣，其他不動
    const headHalf = Math.max(W * .09, half * 1.5), armWide = W * .155, legHalf = Math.max(W * .1, half * 1.5);
    const boxes = {
      head: [cx - headHalf, top, headHalf * 2, neck - top],
      "arm-left": [cx - half - armWide, neck, armWide, hip - neck],
      "arm-right": [cx + half, neck, armWide, hip - neck],
      core: [cx - half, neck, half * 2, waist - neck],
      butt: [cx - half, waist, half * 2, hip - waist],
      legs: [cx - legHalf, hip, legHalf * 2, feet - hip],
    };
    for (const zone of refs.hero3DTargets.children) {
      const box = boxes[[...zone.classList].find(name => name.startsWith("zone-"))?.slice(5)];
      if (!box) continue;
      const left = clamp(box[0], 0, W - 20), right = clamp(box[0] + box[2], 20, W);
      const next = [left, box[1], right - left, box[3]].map(Math.round);
      const last = zone.zoneBox;
      if (last && last.width === W && next.every((value, index) => Math.abs(value - last.box[index]) < Math.max(4, H * .012))) continue;
      zone.zoneBox = { box: next, width: W };
      ["left", "top", "width", "height"].forEach((key, index) => zone.style.setProperty(key, `${next[index]}px`, "important"));
      zone.style.setProperty("right", "auto", "important");
      zone.style.setProperty("bottom", "auto", "important");
    }
  }

  const DROP_ZONES = [["head", "head"], ["arms", "arm-left"], ["arms", "arm-right"], ["core", "core"], ["butt", "butt"], ["legs", "legs"]];

  function init() {
    refs.trainingHero.innerHTML = heroArtMarkup("train");
    refs.battleHero.innerHTML = heroArtMarkup("battle");
    const battleViewport = document.createElement("div");
    battleViewport.id = "battle3DViewport";
    battleViewport.className = "battle-arena-3d";
    $(".battlefield").append(battleViewport);
    for (const [partId, place] of DROP_ZONES) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `hm-part drop-zone zone-${place}`;
      button.dataset.part = partId;
      button.innerHTML = `<b>${PARTS[partId].name}</b>`;
      refs.hero3DTargets.append(button);
    }
    bindEvents();
    requestAnimationFrame(layoutDropZones);
    $("#heroInfoButton").addEventListener("click", () => {
      const open = $(".ux-room").classList.toggle("show-info");
      $("#heroInfoButton").setAttribute("aria-pressed", String(open));
    });
    const saved = globalThis.HeroMakerSave.load();
    if (saved) {
      Object.assign(state, saved);
      refs.trainingScreen.hidden = state.phase === "battle";
      refs.battleScreen.hidden = state.phase !== "battle";
      updateAll();
      if (state.battle?.finished) {
        showBattleDetails();
        showBattleResult();
      }
      sayHero(`已接回第 ${state.run.act} 幕，繼續吧。`);
    } else {
      resetGame();
    }
    void toggleHeroPreview();
    if (state.phase === "battle") void ensureBattlePreview();
  }

  function bindEvents() {
    refs.resetGameButton.addEventListener("click", resetGame);
    refs.cancelSelectionButton.addEventListener("click", cancelSelection);
    refs.refreshHandButton.addEventListener("click", refreshHand);
    refs.endTurnButton.addEventListener("click", endAssistantTurn);
    refs.startBattleButton.addEventListener("click", afterFight);
    refs.continueButton.addEventListener("click", continueAfterBattle);
    refs.hero3DToggle.addEventListener("click", toggleHeroPreview);
    frame.addEventListener("click", event => {
      const button = event.target.closest("[data-act]");
      if (button && !button.disabled && button.getAttribute("aria-disabled") !== "true" && button.dataset.act) runAction(button);
    });
    frame.addEventListener("mouseover", event => {
      const node = event.target.closest("#runView [data-type]"), tip = $("#mapTip");
      if (tip) tip.textContent = node ? `${NODE_INFO[node.dataset.type][1]}：${NODE_INFO[node.dataset.type][2]}` : tip.dataset.default;
    });
    let aimFrame = 0, aimPoint = null;
    document.addEventListener("pointermove", pointerEvent => {
      aimPoint = { clientX: pointerEvent.clientX, clientY: pointerEvent.clientY };
      if (aimFrame) return;
      aimFrame = requestAnimationFrame(() => { aimFrame = 0; paintSelectedAim(aimPoint); });
    });
    const paintSelectedAim = event => {
      if (state.pointerDrag?.active || !state.selectedCardId || state.busy) return;
      const button = $(".menu-card.selected", refs.hand);
      if (!button) { hideAimArrow(); return; }
      const box = button.getBoundingClientRect();
      const near = nearestValidZone(event.clientX, event.clientY, CARD_BY_ID[state.selectedCardId]);
      $$(".drop-zone", refs.hero3DTargets).forEach(zone => zone.classList.toggle("drop-hover", zone === near));
      drawAimArrow(box.left + box.width / 2, box.top + box.height * .08, event.clientX, event.clientY, near);
    };
    const previewBox = $("#hero3DPreview");
    previewBox.addEventListener("pointerdown", event => { previewDownAt = [event.clientX, event.clientY]; });
    previewBox.addEventListener("click", event => {
      if (!state.selectedCardId || event.target.closest(".drop-zone, .hero-3d-toolbar, #bodyGrid")) return;
      if (previewDownAt && Math.hypot(event.clientX - previewDownAt[0], event.clientY - previewDownAt[1]) > 6) return;
      const zone = nearestValidZone(event.clientX, event.clientY, CARD_BY_ID[state.selectedCardId]);
      if (zone) void chooseTarget(zone.dataset.part, zone);
    });
    window.addEventListener("wheel", event => { if (gridAim && turnGridAim()) event.preventDefault(); }, { passive: false });
    window.addEventListener("keydown", event => { if (event.key === "r" || event.key === "R") turnGridAim(); });
    $("#bodyGrid").addEventListener("pointermove", event => {
      if (event.pointerType === "touch") return;
      if (state.selectedCardId && !state.pointerDrag) aimGridAt(event.clientX, event.clientY, CARD_BY_ID[state.selectedCardId]);
    });
    $("#bodyGrid").addEventListener("pointerleave", event => { if (event.pointerType !== "touch" && !state.pointerDrag && gridAim) { gridAim = null; renderGrid(); } });
    $("#bodyGrid").addEventListener("click", event => {
      const card = CARD_BY_ID[state.selectedCardId];
      if (!card || state.busy) return;
      event.stopPropagation();
      if (event.target.closest(".grid-turn")) { turnGridAim(); return; }
      gridTouch = event.pointerType === "touch" || event.pointerType === "pen";
      if (gridTouch) {
        const cell = gridCellAt(event.clientX, event.clientY);
        const held = gridAim && gridAim.cardId === card.id && cell && gridAim.options[gridAim.index].some(([row, col]) => row === cell.row && col === cell.col);
        if (held) void chooseTarget(gridAim.partId, $("#bodyGrid"), gridAim.options[gridAim.index]);
        else if (!aimGridAt(event.clientX, event.clientY, card)) renderGrid();
        return;
      }
      const aim = aimGridAt(event.clientX, event.clientY, card);
      if (aim) void chooseTarget(aim.partId, $("#bodyGrid"), aim.options[aim.index]);
    });
    window.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !state.selectedCardId || state.busy) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      cancelSelection();
    }, true);
    frame.addEventListener("contextmenu", event => {
      if (!state.selectedCardId || state.busy) return;
      event.preventDefault();
      cancelSelection();
    });
    refs.hero3DFront.addEventListener("click", () => heroPreview?.setAngle("front"));
    refs.hero3DSide.addEventListener("click", () => heroPreview?.setAngle("side"));
    refs.hero3DBaseline.addEventListener("click", () => {
      setHeroPreviewBaseline(refs.hero3DBaseline.getAttribute("aria-pressed") !== "true");
    });

    $$(".hm-part", refs.trainingZone).forEach(partElement => {
      partElement.addEventListener("click", () => chooseTarget(partElement.dataset.part, partElement));
      partElement.addEventListener("dragover", event => {
        const card = CARD_BY_ID[state.draggingCardId];
        if (!card || state.busy || state.turnState !== "player" || getCardLockReason(card)) return;
        if (!getValidTargets(card).includes(partElement.dataset.part)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      });
      partElement.addEventListener("drop", event => {
        event.preventDefault();
        const cardId = event.dataTransfer.getData("text/hero-maker-card") || state.draggingCardId;
        const card = CARD_BY_ID[cardId];
        if (!card || state.busy || state.turnState !== "player" || getCardLockReason(card)) return;
        state.selectedCardId = cardId;
        state.previewCardId = null;
        state.draggingCardId = null;
        void chooseTarget(partElement.dataset.part, partElement);
      });
    });

    document.addEventListener("pointerup", event => {
      const drag = state.pointerDrag;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const button = $(`.menu-card[data-card-id="${drag.cardId}"]`, refs.hand);
      if (button) finishPointerCardDrag(event, button);
    }, true);
  }

  async function toggleHeroPreview() {
    const show = refs.hero3DPreview.hidden;
    refs.hero3DMessage.hidden = true;
    if (show && !heroPreview) {
      if (location.protocol === "file:") {
        showHeroPreviewMessage("3D 檢視請從本機網頁伺服器開啟。");
        return;
      }
      refs.hero3DToggle.disabled = true;
      showHeroPreviewMessage("載入 3D 英雄…");
      try {
        previewModule ??= import("./hero-maker-stage.mjs");
        const { mountHeroPreview } = await previewModule;
        heroPreview = mountHeroPreview(refs.hero3DViewport, getHeroAppearance(createFreshParts()));
      } catch (error) {
        console.error("3D hero preview", error);
        showHeroPreviewMessage("3D 檢視無法載入，可繼續使用 2D。");
        return;
      } finally {
        refs.hero3DToggle.disabled = false;
      }
    }
    refs.hero3DMessage.hidden = true;
    refs.hero3DPreview.hidden = !show;
    refs.trainingHero.hidden = show;
    refs.trainingZone.classList.toggle("show-hero-3d", show);
    refs.hero3DToggle.textContent = show ? "2D" : "3D 檢視";
    refs.hero3DToggle.setAttribute("aria-label", show ? "切回 2D" : "3D 檢視");
    refs.hero3DToggle.setAttribute("aria-pressed", String(show));
    updateHeroPreview();
  }

  function showHeroPreviewMessage(message) {
    refs.hero3DMessage.textContent = message;
    refs.hero3DMessage.hidden = false;
  }

  function setHeroPreviewBaseline(enabled) {
    refs.hero3DBaseline.setAttribute("aria-pressed", String(enabled));
    refs.hero3DViewState.textContent = enabled ? "初始體型" : "目前體型";
    heroPreview?.setBaseline(enabled);
  }

  function updateHeroPreview() {
    if (battlePreview) {
      battlePreview.update(getHeroAppearance(state.parts));
      battlePreview.setActive(state.phase === "battle");
    }
    if (!heroPreview) return;
    const visible = state.phase === "training" && !refs.hero3DPreview.hidden;
    heroPreview.setActive(visible);
    if (visible) heroPreview.update(getHeroAppearance(state.parts));
    if (visible && refs.hero3DBaseline.getAttribute("aria-pressed") !== "true") {
      const physique = rules.getPowerPhysique(state.parts);
      const lean = physique.route === "academy" ? "學院機動" : "美漫重裝";
      refs.hero3DViewState.textContent = `${physique.tier >= 2 ? `路線：${lean}` : `傾向：${lean}`}｜髮型：${physique.hairName}`
        + (physique.archetype ? `｜${rules.ARCHETYPES[physique.archetype].name}` : "")
        + (physique.powerNames.length ? `｜超能：${physique.powerNames.join("＋")}` : "")
        + (physique.brain >= 1 ? `｜頭腦 ${Math.round(physique.brain)}` : "")
        + (state.costume ? `｜戰衣：${state.costume.name}` : physique.tier < 2 ? "｜第 26 張牌領個人戰衣" : "");
      refs.hero3DViewState.title = physique.hairReason;
    }
  }

  function addLog(text) {
    state.log = [...(state.log ?? []), `第 ${state.run?.act ?? 1} 幕｜${text}`.slice(0, 190)].slice(-400);
  }
  globalThis.HeroMakerLog = () => [...(state.log ?? [])];

  function resetGame() {
    state.log = [];
    state.battleToken += 1;
    cancelPointerCardDrag();
    $$(".card-flyer, .morph-particle").forEach(node => node.remove());
    state.phase = "map";
    state.turnState = "player";
    state.day = rules.RUN.SHOWDOWN_DAY[0];
    state.wins = 0;
    state.losses = 0;
    state.assistantTurn = 1;
    state.maxEnergy = 3;
    state.energy = state.maxEnergy;
    state.load = 0;
    state.risk = 0;
    state.brace = 0;
    state.hit = 0;
    state.grid = null;
    state.gridDone = {};
    state.trainingResolved = false;
    state.trainingOutcome = null;
    state.combo = [];
    state.comboName = "等待前菜";
    state.comboMultiplier = 1;
    state.selectedCardId = null;
    state.previewCardId = null;
    state.draggingCardId = null;
    state.pointerDrag = null;
    state.suppressClickCardId = null;
    state.hand = [];
    state.parts = createFreshParts();
    state.drawPile = [];
    state.discard = [];
    state.cardsThisTurn = 0;
    state.fightFlags = {};
    rules.createRun(state, meta?.level() ?? 0);   // 新的一輪：地圖、起始牌組、精神、贊助金
    state.fatigue = 0;
    state.burnedCount = 0;
    state.mulliganAvailable = false;
    state.playedCount = 0;
    state.busy = false;
    state.battle = null;
    state.mastery = rules.freshMastery();
    state.costume = null;
    state.pendingEvent = null;
    state.studyDay = false;
    battlePreview?.reset();
    setHeroPreviewBaseline(false);
    refs.resultOverlay.hidden = true;
    refs.battleScreen.hidden = true;
    refs.trainingScreen.hidden = false;
    hideTurnBanner();
    refs.trainingOpponent.classList.remove("acting");
    refs.opponentIntentPanel.classList.remove("enemy-turn");
    refs.opponentActionLabel.textContent = "正在觀察你的菜單";
    updateAll();
    sayHero("助手，今天不要再拿奇怪的東西給我吃了。");
  }

  function buildDeck() {
    return rules.buildTrainingDeck(state.parts ?? createFreshParts(), meta?.level() ?? 0);
  }

  function shuffle(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
    }
    return result;
  }

  function drawCard() {
    if (state.hand.length >= MAX_HAND) return { full: true };
    return rules.drawCards(state, 1) ? { drawn: state.hand.at(-1) } : { empty: true };
  }

  function selectCard(cardId) {
    if (state.busy || state.phase !== "training" || state.turnState !== "player" || state.trainingResolved) return;
    const card = CARD_BY_ID[cardId];
    if (!card) return;
    const lockReason = getCardLockReason(card);
    if (lockReason) {
      sayHero(lockReason === "能量不足" ? "助手，今天剩下的能量不夠啦！" : `這份菜單現在做不到：${lockReason}`);
      return;
    }

    if (state.selectedCardId === cardId) {
      cancelSelection();
      return;
    }

    state.selectedCardId = cardId;
    state.previewCardId = null;
    sayHero(card.prompt);
    updateAll();
  }

  function cancelSelection() {
    state.selectedCardId = null;
    state.previewCardId = null;
    sayHero("好，那你再慢慢挑。我先站在這裡。");
    updateAll();
  }

  function previewCard(cardId) {
    if (state.selectedCardId || state.busy || state.turnState !== "player" || state.trainingResolved) return;
    state.previewCardId = cardId;
    updateTargetHighlights();
    updateSelectionPanel();
  }

  function clearPreview(cardId) {
    if (state.previewCardId !== cardId || state.selectedCardId) return;
    state.previewCardId = null;
    updateTargetHighlights();
    updateSelectionPanel();
  }

  function getValidTargets(card) {
    return rules.getValidTargets(card, state);
  }

  function getCardLockReason(card) {
    if (state.pendingEvent) return "先處理中途事件";
    if (card.status) return "打不出去";
    if (card.cost > state.energy) return "能量不足";
    if (!getValidTargets(card).length) return card.conditionText || "現在放不上去";
    return "";
  }

  async function chooseTarget(partId, partElement, cells) {
    if (
      !state.selectedCardId ||
      state.busy ||
      state.phase !== "training" ||
      state.turnState !== "player" ||
      state.trainingResolved
    ) {
      if (!state.selectedCardId) sayHero("助手，先從下面選一張菜單給我。");
      return;
    }

    const card = CARD_BY_ID[state.selectedCardId];
    const validTargets = getValidTargets(card);
    if (!validTargets.includes(partId)) {
      sayHero(`這張「${card.name}」不能用在${PARTS[partId].name}。`);
      return;
    }

    const cardButton = $(`.menu-card[data-card-id="${card.id}"]`, refs.hand);
    await playCard(card, partId, cardButton, partElement, cells);
  }

  async function playCard(card, partId, cardButton, partElement, cells) {
    if (!state.hand.includes(card.id) || getCardLockReason(card) || !getValidTargets(card).includes(partId)) return;
    const token = state.battleToken;
    state.busy = true;
    state.turnState = "resolving";
    state.mulliganAvailable = false;
    $$(".menu-card", refs.hand).forEach(button => { button.disabled = true; });
    refs.endTurnButton.disabled = true;
    await animateCardFlight(card, cardButton, partElement);
    if (token !== state.battleToken) return;

    state.playedCount += 1;
    const hairBefore = rules.getHairStyle(state.parts);
    const powerIdsBefore = rules.getPowers(state.parts).map(power => power.id);
    const archetypeBefore = rules.getArchetype(state.parts)?.id ?? null;
    const trayBefore = state.combo.slice();
    const masteryBefore = state.mastery?.[partId] || 0;
    const outcome = rules.playTrainingCard(state, card, partId, cells);
    gridAim = null;
    if (outcome.grid?.full) {
      const learned = masteryBefore < rules.GRID.ULTIMATE && state.mastery[partId] >= rules.GRID.ULTIMATE;
      gridNews = learned ? `${PARTS[partId].name}練滿第 ${rules.GRID.ULTIMATE} 次：學會大招「${PARTS[partId].name}${PARTS[partId].action}」！`
        : `${PARTS[partId].name}排滿了：熟練 ${Math.min(state.mastery[partId], rules.GRID.ULTIMATE)} / ${rules.GRID.ULTIMATE}`;
      meta?.sfx(learned ? "crit" : "turn");
      gridStamp(learned ? `學會大招「${PARTS[partId].name}${PARTS[partId].action}」` : `${PARTS[partId].name}練滿！熟練 ${Math.min(state.mastery[partId], rules.GRID.ULTIMATE)} / ${rules.GRID.ULTIMATE}`, learned);
      $("#bodyGrid").classList.remove("just-full");
      void $("#bodyGrid").offsetWidth;
      $("#bodyGrid").classList.add("just-full");
    } else gridNews = "";
    if (outcome.completes) {
      trayHold = { items: [...trayBefore, { role: "收尾", cardId: card.id }], until: performance.now() + 1200 };
      setTimeout(renderTray, 1250);
    }
    state.comboName = outcome.completes ? "套餐完成" : outcome.order === "wrong" ? "順序不對" : "套餐進行中";
    const shoutResult = { message: card.spiritShout?.text ?? "" };
    if (card.cover) cardFx?.cutIn(frame, card);
    else if (rules.rarityOf(card) === "rare") ultimateStamp(card.name);
    const hairAfter = rules.getHairStyle(state.parts);
    const powersBefore = new Set(powerIdsBefore);
    const gained = rules.getPowers(state.parts).find(power => !powersBefore.has(power.id));
    const archetype = rules.getArchetype(state.parts);
    const hairNews = archetype && archetype.id !== archetypeBefore ? `成為「${archetype.name}」！${archetype.note}。`
      : gained ? `覺醒超能「${gained.name}」！${gained.note}。`
      : hairAfter.id !== hairBefore.id ? `髮型變成${hairAfter.name}了！${hairAfter.reason}。`
      : state.studyDay ? `閉關研究：這張牌變成頭腦 +${rules.studyEffect(card.effect).brain}。` : "";
    heroPreview?.playOnce(card.group === "餐點" ? "eat" : card.group === "訓練" ? "raise" : "victory", card.group === "餐點" ? 1.5 : 1);
    meta?.sfx(card.group === "餐點" ? "eat" : "train");
    setHeroPreviewBaseline(false);
    state.selectedCardId = null;
    state.previewCardId = null;

    updateAll();
    flashPart(partId);
    spawnMorphParticles(partElement, resolveEffect(state.parts[partId]));
    addLog(`${card.name} → ${PARTS[partId].name}（課表 +${outcome.progress}${outcome.completes ? "，套餐完成" : ""}${outcome.grid?.full ? "，練滿" : ""}${outcome.grid?.links ? `，同屬性相鄰 ×${outcome.grid.links}` : ""}）${hairNews ? `　★ ${hairNews}` : ""}`);
    showOutcome(outcome);
    sayHero(gridNews || hairNews || (outcome.completes ? "一整套吃完了！精神都回來了，再來一套吧！"
      : outcome.order === "wrong" ? "欸，這道菜是不是上錯順序了？"
      : outcome.fit === "hate" ? "這台機器好像不吃這一套……" : shoutResult.message ? `${card.reaction} ${shoutResult.message}` : card.reaction));
    state.busy = false;
    const trainingResult = resolveTrainingTerminalState();
    if (!trainingResult) state.turnState = "player";
    updateAll();

    if (trainingResult === "success") {
      await wait(320);
      if (token !== state.battleToken || state.phase !== "training") return;
      sayHero(state.foe?.kind === "boss" ? "魔王機器停下來了！外面有怪人在鬧事，送我出去！" : "這台機器被我練完了！看看有什麼獎勵！");
    } else if (trainingResult === "failure") {
      await wait(320);
      if (token !== state.battleToken || state.phase !== "training") return;
      sayHero("精神歸零了……這一輪到這裡為止。");
    } else if (state.energy === 0) {
      await wait(500);
      if (token !== state.battleToken || state.phase !== "training") return;
      sayHero("助手能量用完了。先結束這一回合，下一回合再抽新的菜單！");
    }
  }

  const toneClass = button => [...button.classList].filter(name => name.startsWith("tone-") || name.startsWith("rarity-")).join(" ");   // 分身要跟本尊同色
  async function animateCardFlight(card, cardButton, partElement) {
    if (!cardButton || !partElement) return;
    const from = cardButton.getBoundingClientRect();
    const to = partElement.getBoundingClientRect();
    const start = flightFrom ?? { x: from.left + from.width / 2, y: from.top + from.height / 2 };
    const end = { x: to.left + to.width / 2, y: to.top + to.height / 2 };
    flightFrom = null;
    lastImpact = end;
    hideAimArrow();
    const origin = fixedOrigin();
    const flyer = cardButton.cloneNode(true);
    flyer.removeAttribute("data-card-id");
    flyer.disabled = false;
    flyer.className = `menu-card ${toneClass(cardButton)} card-drag-ghost flying`;
    flyer.style.width = `${cardButton.offsetWidth}px`;
    flyer.style.height = `${cardButton.offsetHeight}px`;
    flyer.style.left = `${start.x - origin.x}px`;
    flyer.style.top = `${start.y - origin.y}px`;
    refs.hand.append(flyer);
    cardButton.style.visibility = "hidden";
    const dx = end.x - start.x, dy = end.y - start.y;
    const animation = flyer.animate([
      { transform: "translate(-50%, -50%) scale(.9) rotate(0deg)", opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * .45}px), calc(-50% + ${dy * .45 - 36}px)) scale(.62) rotate(-9deg)`, opacity: 1, offset: .5 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.1) rotate(16deg)`, opacity: .25 }
    ], { duration: 330, easing: "cubic-bezier(.35,.05,.35,1)" });
    await animation.finished;
    flyer.remove();
    spawnImpact(end, card);
  }

  function refreshHand() {}

  async function endAssistantTurn() {
    if (
      state.busy ||
      state.phase !== "training" ||
      state.turnState !== "player" ||
      state.trainingResolved
    ) return;
    const token = state.battleToken;
    state.busy = true;
    state.turnState = "opponent";
    state.mulliganAvailable = false;
    state.selectedCardId = null;
    state.previewCardId = null;
    state.draggingCardId = null;

    const incoming = rules.trainingIncoming(state);
    const enemyIntent = { ...incoming.intent, targetName: PARTS[incoming.intent.partId].name };
    const spiritLoss = incoming.total;
    const blocked = Math.min(incoming.brace, incoming.base + incoming.hit);
    addLog(`回合結束：${enemyIntent.name}，精神 -${spiritLoss}${blocked ? `（撐住擋掉 ${blocked}）` : ""}`);

    refs.trainingOpponent.classList.add("acting");
    $("#machinePanel").classList.add("acting");
    refs.opponentActionLabel.textContent = `${enemyIntent.name}！精神 -${spiritLoss}`;
    presentTurnBanner(
      enemyIntent.big ? "大招！" : "機器出招",
      `${enemyIntent.name} ${incoming.base}${incoming.hit ? `＋多扣 ${incoming.hit}` : ""}${blocked ? `－撐住 ${blocked}` : ""}＝精神 -${spiritLoss}`,
      true
    );
    updateAll();
    await wait(720);
    if (token !== state.battleToken) return;

    rules.endTrainingTurn(state);
    if (spiritLoss > 0) popNumber($("#spiritText"), `精神 -${spiritLoss}`, "bad");
    else popNumber($("#spiritText"), "全部擋下來了", "heal");
    $("#spiritBar").classList.remove("hud-hit");
    void $("#spiritBar").offsetWidth;
    if (spiritLoss > 0) $("#spiritBar").classList.add("hud-hit");
    flashPart(enemyIntent.partId);

    const trainingResult = resolveTrainingTerminalState();
    updateAll();
    await wait(420);
    if (token !== state.battleToken) return;
    refs.trainingOpponent.classList.remove("acting");
    $("#machinePanel").classList.remove("acting");

    if (trainingResult === "failure") {
      hideTurnBanner();
      refs.opponentActionLabel.textContent = "英雄精神力歸零";
      state.busy = false;
      updateAll();
      sayHero(`${enemyIntent.name}造成 ${spiritLoss} 點精神傷害，我撐不住了……`);
      return;
    }

    const drawnCount = rules.drawCards(state, rules.drawPerTurn(state));
    const drawLine = `抽 ${drawnCount} 張牌${enemyIntent.clog ? "・被塞了一張痠痛" : ""}`;
    meta?.sfx("turn");
    presentTurnBanner("你的回合", `能量 ${state.maxEnergy}/${state.maxEnergy}・${drawLine}`, false);
    refs.opponentActionLabel.textContent = "新的訓練意圖已鎖定";
    updateAll();
    await wait(680);
    if (token !== state.battleToken) return;
    hideTurnBanner();
    state.turnState = "player";
    state.busy = false;
    updateAll();

    const upcoming = rules.foeIntent(state);
    sayHero(upcoming.big ? `助手，下一招是「${upcoming.name}」，看起來很痛，要先準備一下嗎？`
      : spiritLoss === 0 ? "剛剛那一下完全沒感覺！繼續吧！" : `呼……「${enemyIntent.name}」扣了我 ${spiritLoss} 點精神。下一道菜是什麼？`);
  }

  function getOpponentIntent(turn = state.assistantTurn) {
    const intent = rules.foeIntent(state, turn);
    return { ...intent, targetName: PARTS[intent.partId].name };
  }

  function showOutcome(outcome) {
    if (outcome.progress) popNumber($("#courseText"), `課表 +${outcome.progress}`, outcome.fit === "like" || outcome.completes ? "element" : "");
    if (outcome.brace) popNumber($("#braceBadge"), `撐住 +${outcome.brace}`, "heal");
    if (outcome.heal) popNumber($("#spiritText"), `精神 +${outcome.heal}`, "heal");
    if (outcome.hit) popNumber($("#incomingNumber"), `多扣 ${outcome.hit}`, "bad");
    if (outcome.completes) {
      const tray = $("#mealTray");
      tray.classList.remove("done");
      void tray.offsetWidth;
      tray.classList.add("done");
    }
  }

  const toneOf = group => rules.GROUP_KIT[group]?.tone ?? "red";
  let gridAim = null, gridNews = "";
  const GRID_TAGS = { head: [0, 0, 2], arms: [1, 0, 2], core: [1, 4, 2], butt: [5, 5, 1], legs: [6, 5, 1] };
  const GRID_SHORT = { head: "頭", arms: "手", core: "身", butt: "臀", legs: "腳" };
  function gridCellAt(x, y) {
    const host = $("#bodyGrid"), box = host?.getBoundingClientRect();
    if (!box || !box.width || x < box.left || x >= box.right || y < box.top || y >= box.bottom) return null;
    const row = Math.floor((y - box.top) / (box.height / rules.GRID.rows)), col = Math.floor((x - box.left) / (box.width / rules.GRID.cols));
    return { row, col, partId: rules.GRID.partAt(row, col) };
  }
  function aimGridAt(x, y, card) {
    const cell = card && state.grid ? gridCellAt(x, y) : null;
    let next = null;
    if (cell?.partId && getValidTargets(card).includes(cell.partId)) {
      const options = rules.gridPlacements(card, cell.partId, state.grid).filter(cells => cells.some(([row, col]) => row === cell.row && col === cell.col));
      if (options.length) {
        const same = gridAim && gridAim.cardId === card.id && gridAim.row === cell.row && gridAim.col === cell.col;
        next = { cardId: card.id, partId: cell.partId, row: cell.row, col: cell.col, options, index: same ? gridAim.index % options.length : 0 };
      }
    }
    const before = gridAim ? `${gridAim.cardId}|${gridAim.row}|${gridAim.col}|${gridAim.index}` : "", after = next ? `${next.cardId}|${next.row}|${next.col}|${next.index}` : "";
    gridAim = next;
    if (before !== after) renderGrid();
    return next;
  }
  let gridTouch = false;
  function turnGridAim() {
    if (!gridAim || gridAim.options.length < 2) return false;
    gridAim.index = (gridAim.index + 1) % gridAim.options.length;
    renderGrid();
    return true;
  }
  function renderGrid() {
    const host = $("#bodyGrid");
    if (!host) return;
    host.style.display = state.grid ? "" : "none";
    if (!state.grid) { host.innerHTML = ""; return; }
    const G = rules.GRID, grid = state.grid || [], key = (row, col) => `${row},${col}`;
    const card = CARD_BY_ID[state.draggingCardId || state.selectedCardId];
    const open = state.phase === "training" && state.turnState === "player" && !state.trainingResolved;
    const valid = card && open && !getCardLockReason(card) ? getValidTargets(card) : [];
    const owner = new Map();
    grid.forEach((piece, index) => piece.cells.forEach(([row, col]) => owner.set(key(row, col), index)));
    const reach = new Set(valid.flatMap(partId => rules.gridPlacements(card, partId, grid)).flat().map(([row, col]) => key(row, col)));
    const aimCells = gridAim && card && gridAim.cardId === card.id ? gridAim.options[gridAim.index] : [];
    const aim = new Set(aimCells.map(([row, col]) => key(row, col)));
    const aimView = aimCells.length ? rules.previewGridPlacement(state, card, gridAim.partId, aimCells) : null;
    const aimTone = card ? rules.previewTrainingCard(card, state.combo, state).tone : "red";
    let html = "";
    for (let row = 0; row < G.rows; row += 1) {
      for (let col = 0; col < G.cols; col += 1) {
        const partId = G.partAt(row, col);
        if (!partId) continue;
        const index = owner.get(key(row, col)), piece = grid[index];
        const joined = (r, c) => piece ? owner.get(key(r, c)) === index : aim.has(key(row, col)) && aim.has(key(r, c));
        const classes = ["cell", `part-${partId}`,
          piece ? `filled tone-${piece.tone}` : "", !piece && aim.has(key(row, col)) ? `aim tone-${aimTone}` : "",
          !piece && reach.has(key(row, col)) ? "can" : "", state.gridDone?.[partId] ? "done" : "",
          joined(row - 1, col) ? "jt" : "", joined(row + 1, col) ? "jb" : "", joined(row, col - 1) ? "jl" : "", joined(row, col + 1) ? "jr" : "",
          G.partAt(row - 1, col) !== partId ? "et" : "", G.partAt(row + 1, col) !== partId ? "eb" : "", G.partAt(row, col - 1) !== partId ? "el" : "", G.partAt(row, col + 1) !== partId ? "er" : ""];
        const first = piece && piece.cells[0][0] === row && piece.cells[0][1] === col;
        const mark = first && piece.elements.length ? `<i style="--el:${BASE_ELEMENTS[piece.elements[0]]?.color || "#fff"}">${BASE_ELEMENTS[piece.elements[0]]?.glyph || ""}</i>` : "";
        html += `<span class="${classes.filter(Boolean).join(" ")}" data-row="${row}" data-col="${col}" data-part="${partId}" style="grid-row:${row + 1};grid-column:${col + 1}">${mark}</span>`;
      }
    }
    for (const [partId, [row, col, span]] of Object.entries(GRID_TAGS)) {
      const level = Math.min(G.ULTIMATE, state.mastery?.[partId] || 0), learned = level >= G.ULTIMATE;
      const pips = Array.from({ length: G.ULTIMATE }, (_, index) => `<u class="${index < level ? "on" : ""}"></u>`).join("");
      html += `<span class="tag part-${partId}${learned ? " learned" : ""}${span === 1 ? " narrow" : ""}" style="grid-row:${row + 1};grid-column:${col + 1} / span ${span}" title="${PARTS[partId].name}：排滿一次熟練 +1，${G.ULTIMATE} 次學會大招">${GRID_SHORT[partId]}${learned ? "<b>大招</b>" : pips}</span>`;
    }
    if (aimView && (aimView.full || aimView.links)) {
      html += `<span class="grid-tip">${aimView.full ? `排滿！課表 +${G.FULL_PROGRESS}・精神 +${G.FULL_SPIRIT}・熟練 +1` : ""}${aimView.full && aimView.links ? "　" : ""}${aimView.links ? `同屬性相鄰　課表 +${aimView.links * G.LINK_PROGRESS}` : ""}</span>`;
    } else if (gridTouch && gridAim) html += `<span class="grid-tip">再點一次亮起來的格子就放下</span>`;
    else if (gridAim && gridAim.options.length > 1) html += `<span class="grid-tip dim">滾輪或 R 換方向</span>`;
    if (gridTouch && gridAim && gridAim.options.length > 1) html += `<button type="button" class="grid-turn">換方向</button>`;
    host.innerHTML = html;
    host.classList.toggle("targeting", valid.length > 0);
  }
  function shapeIcon(card) {
    const cells = rules.cardShape(card), rows = Math.max(...cells.map(cell => cell[0])) + 1, cols = Math.max(...cells.map(cell => cell[1])) + 1;
    return `<svg class="kc-shape" viewBox="0 0 ${cols * 10} ${rows * 10}" width="${cols * 10}" height="${rows * 10}" aria-label="佔 ${cells.length} 格">`
      + cells.map(([row, col]) => `<rect x="${col * 10 + 1}" y="${row * 10 + 1}" width="8" height="8"/>`).join("") + "</svg>";
  }

  function renderTray() {
    const held = trayHold && performance.now() < trayHold.until;
    const tray = held ? trayHold.items : state.combo, find = role => tray.find(item => item.role === role);
    $("#mealTray").classList.toggle("served", Boolean(held));
    const sides = Math.min(2, tray.filter(item => item.role === "配菜").length);
    const nextRole = !find("前菜") ? "前菜" : !find("主菜") ? "主菜" : "收尾";
    const finish = rules.TRAIN.FINISH + sides * rules.TRAIN.SIDE_BONUS;
    $("#mealTray").innerHTML = `<small>套餐</small>` + [["前菜", 1], ["主菜", 2], ["收尾", 3]].map(([role, order]) => {
      const item = find(role), card = item ? CARD_BY_ID[item.cardId] : null;
      return `<span class="slot ${card ? `filled tone-${toneOf(card.group)}` : ""} ${!card && role === nextRole ? "next" : ""}"><b>${order}</b><em>${role}</em><i>${card ? card.name : ""}</i></span>`;
    }).join("");
    $("#mealTray").title = `照 1 → 2 → 3 的順序出牌就是一套：第 3 張進度乘 ${finish.toFixed(2)}、精神 +${rules.TRAIN.FINISH_SPIRIT}、多抽 ${rules.TRAIN.FINISH_DRAW} 張`;
  }

  function getRiskDamage(risk) {
    if (risk >= 60) return 10;
    if (risk >= 40) return 6;
    if (risk >= 20) return 3;
    return 0;
  }

  function presentTurnBanner(title, detail, enemy) {
    refs.turnBannerTitle.textContent = title;
    refs.turnBannerDetail.textContent = detail;
    refs.turnBanner.classList.toggle("enemy", enemy);
    refs.turnBanner.hidden = false;
  }

  function hideTurnBanner() {
    refs.turnBanner.hidden = true;
  }

  function resolveTrainingTerminalState() {
    if (state.trainingResolved) return state.trainingOutcome;
    if (state.load >= state.goal) {
      state.trainingResolved = true;
      state.trainingOutcome = "success";
      state.turnState = "result";
      state.combo = [];
      state.comboName = "這台練完了";
      state.comboMultiplier = 1;
      return state.trainingOutcome;
    }
    if (state.morale <= 0) {
      state.trainingResolved = true;
      state.trainingOutcome = "failure";
      state.turnState = "result";
      state.combo = [];
      state.comboName = "訓練失敗：精神耗盡";
      state.comboMultiplier = 1;
      return state.trainingOutcome;
    }
    return null;
  }

  function updateAll() {
    $("#runRecord").textContent = `第 ${state.runNumber} 輪 · 最佳評分 ${state.bestWins} / 10`;
    refs.dayNumber.textContent = state.day;
    refs.phaseTrainingNumber.textContent = state.day;
    refs.assistantTurnNumber.textContent = state.assistantTurn;
    refs.energyNumber.textContent = state.energy;
    refs.energyMaxNumber.textContent = state.maxEnergy;
    refs.loadNumber.textContent = state.load;
    refs.moraleNumber.textContent = state.morale;
    refs.loadAxisNumber.textContent = state.load;
    refs.loadFill.style.width = `${state.load}%`;
    refs.riskFill.style.width = `${state.risk}%`;
    refs.riskNumber.textContent = `事故風險 ${state.risk}`;
    refs.comboName.textContent = state.comboName;
    refs.comboMultiplier.textContent = `×${state.comboMultiplier.toFixed(2)}`;
    refs.deckCount.textContent = state.drawPile.length;
    refs.discardCount.textContent = state.discard.length;
    refs.playedCount.textContent = state.fatigue;
    refs.handCountLabel.textContent = `YOUR HAND · ${state.hand.length} / ${MAX_HAND}` + (state.studyDay ? "｜閉關研究中：出牌全部變成頭腦" : "");
    refs.refreshHandButton.disabled =
      state.busy ||
      state.turnState !== "player" ||
      state.trainingResolved ||
      !state.mulliganAvailable ||
      state.playedCount > 0 ||
      state.assistantTurn > 1;
    refs.endTurnButton.hidden = state.trainingResolved;
    refs.endTurnButton.disabled = state.busy || state.turnState !== "player";
    refs.endTurnButton.querySelector("span").textContent =
      state.turnState === "opponent" ? "機器出招中" : "結束回合";
    refs.endTurnButton.querySelector("small").textContent =
      state.turnState === "opponent" ? "" : `手牌全丟、抽 ${rules.drawPerTurn(state)} 張、能量回滿`;
    refs.startBattleButton.hidden = !state.trainingResolved;
    refs.startBattleButton.disabled = state.busy || !state.trainingResolved;
    refs.startBattleButton.classList.toggle("ready", state.trainingResolved);
    refs.startBattleButton.querySelector("span").textContent =
      state.trainingOutcome === "failure" ? "看結果" : state.foe?.kind === "boss" ? "出戰" : "領獎勵";
    refs.startBattleButton.querySelector("small").textContent =
      state.trainingOutcome === "failure" ? "精神歸零，這一輪結束了" : state.foe?.kind === "boss" ? "魔王機器停了，外面有怪人" : "這台機器練完了";
    updateOpponentIntent();
    renderGrid();
    renderEnergy();
    renderHand();
    updateSelectionPanel();
    updateHeroArt(refs.trainingHero);
    updateHeroArt(refs.battleHero);
    updateHeroPreview();
    updateHeroIdentity();
    updateComicStatus();
    updateTargetHighlights();
    updatePhaseTrack();
    renderEvent();
    renderRun();
    persistGame();
  }

  function persistGame() {
    if (state.busy || (state.phase === "battle" && !state.battle?.finished)) return;
    $("#saveStatus").textContent = globalThis.HeroMakerSave.save(state)
      ? "進度已儲存" : "目前無法儲存，關閉後進度會遺失";
  }

  function renderEnergy() {
    if (lastEnergy !== null && lastEnergy !== state.energy) {
      const orb = $(".energy-heading");
      orb.classList.remove("pulse");
      void orb.offsetWidth;
      orb.classList.add("pulse");
    }
    lastEnergy = state.energy;
    refs.energyPips.innerHTML = Array.from({ length: state.maxEnergy }, (_, index) => `
      <span class="energy-pip ${index >= state.energy ? "spent" : ""}">⚡</span>
    `).join("");
  }

  function updateOpponentIntent() {
    const machine = rules.machineOf(state), incoming = rules.trainingIncoming(state);
    const next = rules.foeIntent(state, state.assistantTurn + 1);
    const kind = state.foe?.kind || "normal";
    $(".machine-kicker").textContent = kind === "boss" ? "這一幕的魔王機器" : kind === "elite" ? "強敵機器" : "訓練機器";
    $("#machinePanel").dataset.kind = kind;
    refs.opponentIntentName.textContent = incoming.intent.name;
    refs.opponentIntentText.textContent = `精神 -${incoming.total}`;
    $("#machineName").textContent = machine.name;
    $("#machineStory").textContent = machine.story;
    const art = $("#machineArt"), artSrc = `assets/machines/${machine.id}.webp`;
    if (art.dataset.src !== artSrc) {
      art.dataset.src = artSrc;
      art.onload = () => $("#machinePanel").classList.remove("no-art");
      art.onerror = () => $("#machinePanel").classList.add("no-art");
      art.src = artSrc;
    }
    $("#machinePanel").classList.toggle("open", state.playedCount === 0 && state.assistantTurn === 1);
    $("#machineMove").textContent = `${incoming.intent.big ? "大招 " : ""}${incoming.intent.name}${incoming.intent.clog ? "（塞一張痠痛）" : ""}`;
    $("#incomingNumber").textContent = incoming.total > 0 ? `-${incoming.total}` : "擋住";
    $("#machineIntent").classList.toggle("big", incoming.intent.big);
    $("#machineIntent").classList.toggle("safe", incoming.total === 0);
    $("#incomingDetail").textContent = "";
    $("#machineIntent").title = ["回合結束時扣這麼多精神", incoming.hit || incoming.brace ? `出招 ${incoming.base}` : "", incoming.hit ? `出的牌多扣 +${incoming.hit}` : "", incoming.brace ? `撐住 -${incoming.brace}` : "",
      `下一回合：${next.name}，精神 -${next.damage}${next.big ? "（大招）" : ""}`, `適合 ${machine.likes}${machine.hates ? `、不適合 ${machine.hates}` : ""}`].filter(Boolean).join("｜");
    $("#machineNext").textContent = "";
    $("#machineNext").classList.remove("big", "done");
    if (state.trainingResolved) {
      $("#machineMove").textContent = state.trainingOutcome === "failure" ? "精神歸零" : "練完了";
      $("#incomingNumber").textContent = state.trainingOutcome === "failure" ? "失敗" : "完成";
      $("#incomingDetail").textContent = "";
      $("#machineNext").textContent = state.trainingOutcome === "failure" ? "這一輪到這裡為止" : kind === "boss" ? "按右下的「出戰」" : "按右下的「領獎勵」";
      $("#machineNext").classList.add("done");
      $("#machineIntent").classList.remove("big");
      $("#machineIntent").classList.add("safe");
    }
    $("#machineFit").innerHTML = `<span class="fit tone-${toneOf(machine.likes)}"><b>適合</b>${machine.likes}</span>`
      + (machine.hates ? `<span class="fit hate tone-${toneOf(machine.hates)}"><b>不適合</b>${machine.hates}</span>` : "");
    $("#courseFill").style.width = `${clamp(state.load / state.goal * 100, 0, 100)}%`;
    $("#courseText").textContent = `${Math.round(state.load)} / ${state.goal}`;
    const foe = enemyForDay(state.day);
    $("#machineFoe").textContent = kind === "boss" ? `練完要打：${foe.name}｜${foe.trait.text.split("｜")[0]}` : "";
    $("#spiritFill").style.width = `${state.morale / state.maxMorale * 100}%`;
    $("#spiritGhost").style.width = `${state.morale / state.maxMorale * 100}%`;
    $("#spiritText").textContent = `${state.morale} / ${state.maxMorale}`;
    $("#braceBadge").textContent = `撐住 ${state.brace || 0}`;
    $("#braceBadge").classList.toggle("on", Boolean(state.brace));
    renderTray();
  }

  function renderHand() {
    const handCount = state.hand.length;
    const handWidth = 58;
    const overlap = handCount <= 5
      ? -.36
      : Math.max(-6.8, (handWidth - 11.2 * handCount) / Math.max(1, handCount - 1));
    refs.hand.style.setProperty("--hand-overlap", `${overlap}cqw`);
    refs.hand.classList.toggle("crowded", handCount > 5);   // 牌多到要疊起來時，字靠左，才不會被右邊那張蓋住
    refs.hand.classList.toggle("packed", handCount > 7);    // 八張以上露出來的更窄：只留數字，牌名過長就收尾；滑鼠移上去整張會浮到最上面
    refs.hand.style.setProperty("--hand-strip", `${11.2 + overlap}cqw`);
    refs.hand.innerHTML = state.hand.map((cardId, index) => {
      const card = CARD_BY_ID[cardId];
      const lockReason = getCardLockReason(card);
      const isSelected = state.selectedCardId === card.id;
      const view = rules.previewTrainingCard(card, state.combo, state);
      const roleMark = { 前菜: "1", 主菜: "2", 收尾: "3", 配菜: "＋" }[card.recipeRole] ?? "";
      const swing = view.order === "wrong" || view.fit === "hate" ? "down" : view.completes || view.fit === "like" || view.multiplier > 1 ? "up" : "";
      const wipes = view.order === "restart" && state.combo.length > 1;
      const kitLine = [wipes ? "會打斷套餐" : "", view.brace ? `撐住 ${view.brace}` : "", view.heal ? `精神 +${view.heal}` : "", view.hit ? `多扣 ${view.hit}` : ""].filter(Boolean).join("・");
      const centerOffset = index - (handCount - 1) / 2;
      const fanRotate = centerOffset * (handCount <= 5 ? 1.6 : 1.1);
      const fanY = Math.abs(centerOffset) * .14;
      return `
        <button
          class="menu-card tone-${view.tone} rarity-${rules.rarityOf(card)} ${card.plus ? "plus" : ""} ${card.status ? "status" : ""} ${isSelected ? "selected" : ""} ${lockReason ? "locked" : ""} ${view.fit ? `fit-${view.fit}` : ""} ${view.order === "wrong" ? "off-order" : ""} ${wipes ? "wipes" : ""}"
          type="button"
          data-card-id="${card.id}"
          style="--card-accent:${card.accent};--fan-rotate:${fanRotate}deg;--fan-y:${fanY}cqw"
          draggable="false"
          ${state.busy || state.turnState !== "player" || state.trainingResolved ? "disabled" : ""}
          aria-disabled="${Boolean(lockReason || state.busy || state.turnState !== "player" || state.trainingResolved)}"
          aria-label="${card.name}，消耗 ${card.cost} 能量"
        >
          ${cardFx ? cardFx.backdrop(card) : ""}
          <span class="kc-art" aria-hidden="true">
            <i class="kc-rays"></i>
            <b class="kc-glyph">${getCardArtGlyph(card)}</b>
            ${card.status || card.cover ? "" : `<img class="kc-pic" src="assets/cards/cut/${rules.baseId(card.id)}.webp" alt="" loading="eager" draggable="false" onerror="this.remove()">`}
            <em class="kc-group">${card.group}</em>
          </span>
          <span class="kc-cost" aria-hidden="true">${card.cost}</span>
          ${roleMark ? `<span class="kc-role" aria-hidden="true" title="套餐的第 ${roleMark} 道：${card.recipeRole}"><b>${roleMark}</b></span>` : ""}
          ${rules.rarityOf(card) === "rare" ? '<span class="kc-ult">大招</span>' : ""}
          <span class="kc-title"><h3>${card.name}</h3></span>
          <div class="kc-plan"><b class="${swing}">${card.status ? "打不出去" : `<i class="kc-word">課表 </i>+${view.progress}`}</b>${kitLine ? `<span>${kitLine}</span>` : ""}</div>
          ${lockReason ? `<span class="card-lock-reason">${lockReason}</span>` : ""}
        </button>
      `;
    }).join("");

    const now = performance.now(), seen = new Map(), keys = new Set();
    let fresh = 0;
    $$(".menu-card", refs.hand).forEach(button => {
      const id = button.dataset.cardId, order = (seen.get(id) ?? 0) + 1;
      seen.set(id, order);
      const key = `${id}#${order}`;
      keys.add(key);
      if (!drawMarks.has(key)) { if (!fresh) meta?.sfx("draw"); drawMarks.set(key, now + fresh * 70); fresh += 1; }
      const startAt = drawMarks.get(key);
      if (now - startAt < 380) {
        button.classList.add("card-draw");
        button.style.animationDelay = `${Math.round(startAt - now)}ms`;
      }
    });
    for (const key of [...drawMarks.keys()]) if (!keys.has(key)) drawMarks.delete(key);

    $$(".menu-card", refs.hand).forEach(button => {
      button.addEventListener("click", () => {
        if (state.suppressClickCardId === button.dataset.cardId) {
          state.suppressClickCardId = null;
          return;
        }
        selectCard(button.dataset.cardId);
      });
      button.addEventListener("mouseenter", () => previewCard(button.dataset.cardId));
      button.addEventListener("mouseleave", () => clearPreview(button.dataset.cardId));
      button.addEventListener("dragstart", event => event.preventDefault());
      button.addEventListener("pointerdown", event => beginPointerCardDrag(event, button));
      button.addEventListener("pointermove", event => movePointerCardDrag(event, button));
      button.addEventListener("pointerup", event => finishPointerCardDrag(event, button));
      button.addEventListener("pointercancel", () => cancelPointerCardDrag());
    });
  }

  function faceTags(card) {
    const good = card.tags.filter(tag => tag.kind !== "bad");
    return [...good.filter(tag => tag.kind === "element"), ...good.filter(tag => tag.kind !== "element")].slice(0, 2);
  }

  function beginPointerCardDrag(event, button) {
    if (
      event.button !== 0 ||
      state.busy ||
      state.phase !== "training" ||
      state.turnState !== "player" ||
      state.trainingResolved
    ) return;
    const cardId = button.dataset.cardId;
    const card = CARD_BY_ID[cardId];
    if (!card || getCardLockReason(card)) return;
    state.pointerDrag = {
      cardId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      ghost: null
    };
    button.setPointerCapture?.(event.pointerId);
  }

  function movePointerCardDrag(event, button) {
    const drag = state.pointerDrag;
    if (!drag || drag.pointerId !== event.pointerId || drag.cardId !== button.dataset.cardId) return;
    const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    if (!drag.active && distance < 8) return;

    if (!drag.active) {
      drag.active = true;
      meta?.sfx("pick");
      state.draggingCardId = drag.cardId;
      state.previewCardId = drag.cardId;
      button.classList.add("dragging");
      refs.trainingHero.classList.add("drag-target-active");
      const card = CARD_BY_ID[drag.cardId];
      const box = button.getBoundingClientRect();
      const ghost = button.cloneNode(true);
      ghost.removeAttribute("data-card-id");
      ghost.className = `menu-card ${toneClass(button)} card-drag-ghost`;
      ghost.style.width = `${button.offsetWidth}px`;
      ghost.style.height = `${button.offsetHeight}px`;
      refs.hand.append(ghost);
      drag.ghost = ghost;
      drag.origin = fixedOrigin();
      drag.height = button.offsetHeight;
      updateTargetHighlights();
      updateSelectionPanel();
      sayHero(card.prompt);
    }

    drag.pointer = { x: event.clientX, y: event.clientY };
    if (drag.frame) return;
    drag.frame = requestAnimationFrame(() => {
      drag.frame = 0;
      if (state.pointerDrag === drag && drag.ghost) paintPointerCardDrag(drag);
    });
  }

  function paintPointerCardDrag(drag) {
    const event = { clientX: drag.pointer.x, clientY: drag.pointer.y };
    const stage = $("#hero3DViewport").getBoundingClientRect();
    const aiming = event.clientY < stage.bottom;
    let x = event.clientX, y = event.clientY;
    if (aiming) {
      x = stage.left + stage.width / 2;
      y = stage.bottom + drag.height * .4;
    }
    drag.ghost.classList.toggle("aiming", aiming);
    drag.ghost.style.left = `${x - drag.origin.x}px`;
    drag.ghost.style.top = `${y - drag.origin.y}px`;
    drag.at = { x, y };
    const onGrid = aimGridAt(event.clientX, event.clientY, CARD_BY_ID[drag.cardId]);
    const overGrid = Boolean(gridCellAt(event.clientX, event.clientY));
    const near = onGrid || overGrid ? null : nearestValidZone(event.clientX, event.clientY, CARD_BY_ID[drag.cardId]);
    $$(".drop-zone", refs.hero3DTargets).forEach(zone => zone.classList.toggle("drop-hover", zone === near));
    if (aiming && onGrid) hideAimArrow();
    else if (aiming) drawAimArrow(x, y - drag.height * .46, event.clientX, event.clientY, near);
    else hideAimArrow();
    $(".ux-detail").classList.toggle("aim-hide", aiming);
    if (!aiming) placeDetail(drag.ghost);
  }

  function nearestValidZone(x, y, card) {
    if (!card) return null;
    const valid = getValidTargets(card);
    const zones = $$(".drop-zone", refs.hero3DTargets).filter(zone => valid.includes(zone.dataset.part));
    if (!zones.length) return null;
    const area = $("#hero3DViewport").getBoundingClientRect();
    if (x < area.left || x > area.right || y < area.top || y > area.bottom) return null;
    const inside = zones.find(zone => { const box = zone.getBoundingClientRect(); return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom; });
    if (inside) return inside;
    const distance = zone => { const box = zone.getBoundingClientRect(); return Math.hypot(x - (box.left + box.width / 2), y - (box.top + box.height / 2)); };
    return zones.sort((a, b) => distance(a) - distance(b))[0];
  }

  function finishPointerCardDrag(event, button) {
    const drag = state.pointerDrag;
    if (!drag || drag.pointerId !== event.pointerId || drag.cardId !== button.dataset.cardId) return;
    if (!drag.active) {
      state.pointerDrag = null;
      return;
    }

    event.preventDefault();
    state.suppressClickCardId = drag.cardId;
    const card = CARD_BY_ID[drag.cardId];
    const aim = aimGridAt(event.clientX, event.clientY, card);
    const partElement = aim ? $("#bodyGrid") : gridCellAt(event.clientX, event.clientY) ? null : nearestValidZone(event.clientX, event.clientY, card);
    const partId = aim ? aim.partId : partElement?.dataset.part;
    const cells = aim ? aim.options[aim.index] : undefined;

    if (drag.pointer) { drag.pointer = { x: event.clientX, y: event.clientY }; paintPointerCardDrag(drag); }
    flightFrom = partId && drag.at ? { ...drag.at } : null;
    cleanupPointerCardDrag(button);
    if (partId) {
      state.selectedCardId = card.id;
      void chooseTarget(partId, partElement, cells);
    } else {
      gridAim = null;
      sayHero("拖到身體格子或英雄身上才算出牌，牌先放回手上。");
      updateTargetHighlights();
      updateSelectionPanel();
    }
  }

  function cancelPointerCardDrag() {
    const drag = state.pointerDrag;
    const button = drag ? $(`.menu-card[data-card-id="${drag.cardId}"]`, refs.hand) : null;
    cleanupPointerCardDrag(button);
  }

  function cleanupPointerCardDrag(button) {
    const drag = state.pointerDrag;
    drag?.ghost?.remove();
    if (drag?.frame) cancelAnimationFrame(drag.frame);
    $(".ux-detail").classList.remove("aim-hide");
    hideAimArrow();
    $$(".drop-zone", refs.hero3DTargets).forEach(zone => zone.classList.remove("drop-hover"));
    if (gridAim) { gridAim = null; renderGrid(); }
    button?.classList.remove("dragging");
    refs.trainingHero.classList.remove("drag-target-active");
    state.pointerDrag = null;
    state.draggingCardId = null;
    state.previewCardId = null;
  }

  function startCardDrag(event, button) {
    if (
      state.busy ||
      state.phase !== "training" ||
      state.turnState !== "player" ||
      state.trainingResolved
    ) {
      event.preventDefault();
      return;
    }
    const cardId = button.dataset.cardId;
    const card = CARD_BY_ID[cardId];
    if (!card || getCardLockReason(card)) {
      event.preventDefault();
      return;
    }
    state.draggingCardId = cardId;
    state.previewCardId = cardId;
    button.classList.add("dragging");
    refs.trainingHero.classList.add("drag-target-active");
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("text/hero-maker-card", cardId);
    updateTargetHighlights();
    sayHero(card.prompt);
  }

  function endCardDrag(button) {
    button.classList.remove("dragging");
    refs.trainingHero.classList.remove("drag-target-active");
    if (!state.busy) {
      state.draggingCardId = null;
      state.previewCardId = null;
      updateTargetHighlights();
    }
  }

  function getCardArtGlyph(card) {
    if (card.effect?.forcedEffect && EFFECTS[card.effect.forcedEffect]) {
      return EFFECTS[card.effect.forcedEffect].glyph;
    }
    const element = Object.keys(card.effect?.elements || {})[0];
    if (element && BASE_ELEMENTS[element]) return BASE_ELEMENTS[element].glyph;
    const groupGlyphs = {
      "訓練": "拳",
      "餐點": "食",
      "恢復": "癒",
      "裝置": "械",
      "精神": "喝"
    };
    return groupGlyphs[card.group] || "力";
  }

  function updateCombo(card, partId) {
    rules.updateCombo(state, card, partId);
  }

  function targetLabel(targets) {
    if (targets.length === ALL_PARTS.length) return "任意部位";
    return targets.map(partId => PARTS[partId].target).join("／");
  }

  function updateSelectionPanel() {
    const cardId = state.selectedCardId || state.draggingCardId || state.previewCardId;
    const card = cardId ? CARD_BY_ID[cardId] : null;
    refs.cancelSelectionButton.hidden = !state.selectedCardId;
    $(".ux-detail").classList.toggle("empty", !card);
    if (!card) {
      refs.selectionEyebrow.textContent = "";
      refs.selectionTitle.textContent = "這張牌";
      refs.selectionDescription.textContent = "滑鼠移到牌上，這裡會顯示完整效果。";
      refs.selectedEffects.innerHTML = "";
    } else {
      refs.selectionEyebrow.textContent = `${card.cost} 能量・${card.group}・${card.recipeRole}`;
      refs.selectionTitle.textContent = card.name;
      const valid = getValidTargets(card);
      refs.selectionDescription.textContent = valid.length ? `可以用在：${targetLabel(valid)}` : `現在不能用：${card.conditionText}`;
      const view = rules.previewTrainingCard(card, state.combo, state);
      const orderLine = view.completes ? `吃完一整套：這張 ×${view.multiplier.toFixed(2)}、精神 +${rules.TRAIN.FINISH_SPIRIT}、多抽 ${rules.TRAIN.FINISH_DRAW} 張`
        : view.order === "wrong" ? `順序不對（${card.recipeRole}前面還缺菜）：進度打 75 折`
        : view.order === "restart" ? "重新開一套（原本排到一半的會清掉）"
        : card.recipeRole === "前菜" ? "開始一套新的套餐" : `接在套餐後面：進度 ×${view.multiplier.toFixed(2)}`;
      refs.selectedEffects.innerHTML = [
        `<span class="plan">現在出：課表 +${view.progress}</span>`,
        `<span class="plan ${view.order === "wrong" ? "negative" : ""}">${orderLine}</span>`,
        `<span class="plan">${rules.GROUP_KIT[card.group]?.note ?? ""}</span>`,
        ...(view.fit ? [`<span class="plan ${view.fit === "hate" ? "negative" : ""}">${view.fit === "like" ? "這台機器適合這種牌：進度 ×1.5" : `這台機器不適合這種牌：進度打 75 折、多扣 ${rules.TRAIN.HATE_HIT} 精神`}</span>`] : []),
        ...card.tags.map(tag => `<span class="${tag.kind === "bad" ? "negative" : ""}">${tag.text}</span>`),
        ...(card.spiritShout ? [`<span>${card.spiritShout.text}</span>`] : [])
      ].join("");
    }
    const anchorId = card?.id;
    placeDetail(card ? (state.pointerDrag?.ghost ?? $(`.menu-card[data-card-id="${anchorId}"]`, refs.hand)) : null);
    updateHint();
  }

  function updateHint() {
    const hint = $("#uxHint");
    if (!hint) return;
    const cardId = state.selectedCardId || state.draggingCardId;
    const card = cardId ? CARD_BY_ID[cardId] : null;
    const playable = state.hand.some(id => !getCardLockReason(CARD_BY_ID[id]));
    const text = state.pendingEvent ? "先決定下面的事件要怎麼處理"
      : state.trainingResolved ? (state.trainingOutcome === "failure" ? "精神歸零了，按右邊的「看結果」" : state.foe?.kind === "boss" ? "魔王機器停了，按右邊的「出戰」" : "練完了，按右邊的「領獎勵」")
      : state.turnState !== "player" ? "機器出招中…"
      : card ? `把「${card.name}」放到英雄身上亮起來的部位`
      : !playable ? "沒有能出的牌了，按右邊的「結束回合」"
      : state.studyDay ? "閉關研究中：這一場出的牌全部變成頭腦"
      : state.playedCount === 0 && !state.run?.fights ? "把牌拖到英雄身上"
      : rules.trainingIncoming(state).intent.big && rules.trainingIncoming(state).total >= 6 ? "這回合是大招：出黃牌或白牌可以撐住"
      : "繼續出牌，或按「結束回合」";
    hint.textContent = text;
    hint.classList.toggle("act", Boolean(card) || state.trainingResolved || !playable);
    const myTurn = state.turnState === "player" && !state.pendingEvent && !state.busy;
    refs.endTurnButton.classList.toggle("nudge", myTurn && !state.trainingResolved && !playable);
    refs.startBattleButton.classList.toggle("nudge", state.trainingResolved);
  }

  function updateTargetHighlights() {
    const cardId = state.selectedCardId || state.draggingCardId || state.previewCardId;
    const card = cardId ? CARD_BY_ID[cardId] : null;
    const validTargets = card && !getCardLockReason(card) ? getValidTargets(card) : [];

    renderGrid();
    refs.hero3DTargets.classList.toggle("targeting", validTargets.length > 0 && Boolean(state.selectedCardId || state.draggingCardId));
    if (!state.selectedCardId && !state.pointerDrag?.active) hideAimArrow();
    $$(".hm-part", refs.trainingZone).forEach(partElement => {
      const isTargeting = Boolean(card);
      const isValid = validTargets.includes(partElement.dataset.part);
      partElement.classList.toggle("valid-target", isTargeting && isValid);
      partElement.classList.toggle("invalid-target", isTargeting && !isValid);
    });
  }

  function updateHeroIdentity() {
    const profile = getHeroProfile();
    refs.heroBuildLabel.textContent = profile.name;
    refs.heroTypeLabel.textContent = profile.type;
  }

  function updateComicStatus() {
    const profile = getHeroProfile();
    refs.statusStrength.textContent = Math.round(profile.totalPower);
    refs.statusSpeed.textContent = Math.round(profile.totalSpeed);
    refs.statusDefense.textContent = Math.round(profile.totalGuard);
    refs.statusSpecial.textContent = profile.effects.length;
    refs.bodyPartsSummary.innerHTML = profile.ranked
      .sort((a, b) => ALL_PARTS.indexOf(a.partId) - ALL_PARTS.indexOf(b.partId))
      .map(item => {
        const part = item.part;
        const sizeLabel = part.size >= 2.5
          ? "Massive"
          : part.length >= 2.5
            ? "Long"
            : part.size > .2 || part.length > .2
              ? "Growing"
              : "Normal";
        const effectLabel = item.effect === "neutral" ? "" : `, ${EFFECTS[item.effect].name}`;
        return `<span>${PARTS[item.partId].name.toUpperCase()}　${sizeLabel}${effectLabel}</span>`;
      })
      .join("");
    let hintBox = $("#growthHints");
    if (!hintBox) {
      hintBox = document.createElement("div");
      hintBox.id = "growthHints";
      hintBox.className = "growth-hints";
      refs.bodyPartsSummary.after(hintBox);
    }
    const hints = rules.getGrowthHints(state.parts);
    hintBox.replaceChildren(...[["髮型", hints.hair], ["超能", hints.power], ["天才", hints.genius]].filter(([, hint]) => hint).map(([kind, hint]) => {
      const row = document.createElement("div");
      row.className = "growth-hint";
      row.title = hint.how;
      const label = document.createElement("span");
      label.textContent = `快變成${kind}：${hint.name}`;
      const bar = document.createElement("i");
      bar.style.setProperty("--fill", `${Math.round(hint.score * 100)}%`);
      const how = document.createElement("small");
      how.textContent = hint.how;
      row.append(label, bar, how);
      return row;
    }));
  }

  function getHeroProfile() {
    const profile = rules.getHeroProfile(state.parts);
    const archetype = rules.getArchetype(state.parts);
    return archetype ? { ...profile, name: `${archetype.name}‧${profile.name}` } : profile;
  }

  function updateHeroArt(container) {
    ALL_PARTS.forEach(partId => {
      const part = state.parts[partId];
      const effect = EFFECTS[resolveEffect(part)];
      const sizeScale = 1 + part.size * .09;
      const lengthScale = 1 + part.length * .11;

      $$(`.hm-part[data-part="${partId}"]`, container).forEach(partElement => {
        partElement.style.setProperty("--part-color", effect.color);
        partElement.style.setProperty("--part-light", effect.light);
        partElement.style.setProperty("--part-dark", effect.dark);
        partElement.dataset.effect = resolveEffect(part);
        const glyph = $(".hm-glyph", partElement);
        if (glyph) glyph.textContent = effect.glyph;

        if (partId === "head") {
          partElement.style.transform = `scaleX(${sizeScale}) scaleY(${sizeScale * (1 + part.length * .035)})`;
        } else if (partId === "arms") {
          partElement.style.transform = `scaleX(${sizeScale}) scaleY(${lengthScale})`;
        } else if (partId === "core") {
          partElement.style.transform = `scaleX(${sizeScale}) scaleY(${1 + part.length * .06})`;
        } else if (partId === "butt") {
          partElement.style.transform = `scaleX(${1 + part.length * .18 + part.size * .045}) scaleY(${sizeScale})`;
        } else if (partId === "legs") {
          partElement.style.transform = `scaleX(${sizeScale}) scaleY(${lengthScale})`;
        }
      });
    });
  }

  function flashPart(partId) {
    $$(`.hm-part[data-part="${partId}"]`, refs.trainingZone).forEach(element => {
      element.classList.remove("part-flash");
      void element.getBoundingClientRect();
      element.classList.add("part-flash");
      setTimeout(() => element.classList.remove("part-flash"), 600);
    });
  }

  function spawnMorphParticles(partElement, effectId) {
    const measured = partElement.getBoundingClientRect();
    const rect = measured.width || !lastImpact ? measured : { left: lastImpact.x, top: lastImpact.y, width: 0, height: 0 };
    const effect = EFFECTS[effectId];
    for (let index = 0; index < 12; index += 1) {
      const particle = document.createElement("i");
      particle.className = "morph-particle";
      particle.style.left = `${rect.left + rect.width / 2}px`;
      particle.style.top = `${rect.top + rect.height / 2}px`;
      particle.style.setProperty("--particle", effect.color);
      particle.style.setProperty("--px", `${(Math.random() - .5) * 170}px`);
      particle.style.setProperty("--py", `${(Math.random() - .5) * 140}px`);
      document.body.append(particle);
      setTimeout(() => particle.remove(), 760);
    }
  }

  function sayHero(text) {
    refs.heroSpeech.textContent = text;
    refs.heroSpeech.classList.remove("talk");
    void refs.heroSpeech.offsetWidth;
    refs.heroSpeech.classList.add("talk");
  }

  function updatePhaseTrack() {
    $$("[data-phase-step]").forEach(step => {
      const phase = step.dataset.phaseStep;
      step.classList.toggle(
        "active",
        state.phase === "battle" ? phase === "battle" : state.selectedCardId ? phase === "target" : phase === "training"
      );
    });
  }

  async function startBattle() {
    if (state.busy || state.phase !== "training") return;
    if (!state.trainingResolved) {
      sayHero("訓練還沒分出勝負：負荷達到 100，或精神力歸零後才能離開。");
      return;
    }
    persistGame();
    state.busy = true;
    state.selectedCardId = null;
    state.previewCardId = null;
    state.phase = "battle";
    state.turnState = "battle";
    state.battleToken += 1;
    const token = state.battleToken;
    refs.trainingScreen.hidden = true;
    updateHeroPreview();
    refs.battleScreen.hidden = false;
    void ensureBattlePreview();
    refs.resultOverlay.hidden = true;
    updatePhaseTrack();
    updateHeroArt(refs.battleHero);

    const heroStats = deriveHeroCombatStats();
    const enemyStats = enemyForDay(state.day);
    state.battle = {
      token,
      tick: 0,
      hero: heroStats,
      enemy: enemyStats,
      heroHp: Math.round(heroStats.maxHp * clamp(.55 + .45 * state.morale / state.maxMorale, .55, 1)),
      enemyHp: enemyStats.maxHp,
      heroGauge: 0,
      enemyGauge: enemyStats.trait?.quirk === "first" ? 9 : 0,
      heroShield: 0,
      damage: 0,
      taken: 0,
      actionIndex: 0,
      lastSkill: heroStats.abilities[0]?.name || "普通拳擊",
      finished: false
    };

    showBattleDetails();
    battleHits = [];
    shownHp = null;
    refs.battleScreen.classList.remove("quiet");
    setTimeout(() => { if (token === state.battleToken && !state.battle?.finished) refs.battleScreen.classList.add("quiet"); }, 2400);
    refs.heroBattleSpeech.textContent = state.morale < state.maxMorale * .4 ? "我還站得住……大概吧！" : "交給我吧，助手！";
    refs.enemyBattleSpeech.textContent = enemyStats.intro;
    refs.battleLog.innerHTML = "<li></li>";
    refs.battleLog.firstElementChild.textContent = `${enemyStats.name}｜${enemyStats.trait?.text ?? "雙方正在確認彼此是不是認真的。"}`;
    setActionCallout("開打！", "英雄會照你養出來的部位自己出招");
    updateBattleHud();

    await wait(650);
    if (token !== state.battleToken || state.phase !== "battle") return;
    state.busy = false;
    runBattle(token);
  }

  function enemyAppearance(day) {
    const seed = n => { const x = Math.sin(day * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
    const grow = 0.5 + day * 0.28;
    const part = n => ({ size: seed(n) * grow, length: seed(n + 7) * grow * 0.5, effectId: "neutral", color: null });
    return {
      head: part(1), arms: part(2), core: part(3), butt: part(4), legs: part(5),
      physique: { muscle: clamp(0.2 + seed(8) * 0.4 + day * 0.05, 0, 1), belly: clamp(seed(9) * 1.1 - 0.2, 0, 1), tier: day >= 7 ? 3 : 2,
        route: seed(10) > 0.5 ? "academy" : "comic", hairStyle: HAIR_IDS[Math.floor(seed(11) * HAIR_IDS.length)],
        powers: day >= 4 ? [["blast", "engine", "harden", "web", "armor", "hammer", "rage", "claws", "shield", "hover"][Math.floor(seed(14) * 10)]] : [],
        base: { body: ["male", "female", "neutral"][Math.floor(seed(12) * 3)], species: ["human", "human", "wolf", "cat", "rabbit"][Math.floor(seed(13) * 5)] } }
    };
  }

  function syncArena() {
    if (!battlePreview) return;
    battlePreview.reset();
    battlePreview.setEnemy(enemyAppearance(state.day), state.day - 1);
    if (state.battle?.finished) battlePreview.finish(state.battle.victory);
    updateHeroPreview();
  }

  async function ensureBattlePreview() {
    if (battlePreview) {
      syncArena();
      return;
    }
    try {
      previewModule ??= import("./hero-maker-stage.mjs");
      const { mountBattleArena } = await previewModule;
      battlePreview = mountBattleArena($("#battle3DViewport"), getHeroAppearance(state.parts));
      battlePreview.onImpact(() => landBattleHit());
      $(".battlefield").classList.add("has-arena");
      syncArena();
    } catch (error) {
      console.error("Battle 3D", error);
      $("#battle3DMessage").hidden = false;
    }
  }

  function showBattleDetails() {
    refs.battleHeroName.textContent = getHeroProfile().name;
    refs.enemyName.textContent = state.battle.enemy.name;
    refs.battleRoundLabel.textContent = `第 ${state.run?.act ?? 1} 幕`;
    $("#enemyTrait").textContent = state.battle.enemy.trait?.text ?? "";
    refs.battleTimer.textContent = formatTime(Math.floor(state.battle.tick * .52));
    updateBattleHud();
  }

  function deriveHeroCombatStats() {
    const profile = getHeroProfile();
    const all = Object.values(state.parts);
    const totalSize = all.reduce((sum, part) => sum + part.size, 0);
    const totalLength = all.reduce((sum, part) => sum + part.length, 0);
    const totalElasticity = all.reduce((sum, part) => sum + part.elasticity, 0);
    const totalStrain = all.reduce((sum, part) => sum + part.strain, 0);
    const physique = rules.getPowerPhysique(state.parts);
    const diet = rules.getDiet(state.parts);
    const perks = meta?.perks() ?? { hp: 0, power: 0 };
    const maxHp = Math.round(72 + profile.totalGuard * 3 + totalSize * 4 + diet.fat * 5 + perks.hp + (physique.archetype === "rock_body" ? 40 : 0));
    const styled = physique.tier >= 2;
    const power = 8 + profile.totalPower * 1.4 + totalSize * .8 + physique.muscle * 4 + perks.power
      + (styled && physique.route === "comic" ? 3 + physique.tier : 0)
      + physique.powers.length * 3    // 每個超能再加一點攻擊
      + rules.brainOf(state.parts) * .45    // 頭腦：懂得打哪裡最痛
      + (physique.archetype ? 8 : 0);       // 特殊原型
    const speed = clamp(6 + profile.totalSpeed * .75 + totalLength * .65 + totalElasticity * .35 - totalStrain * .08 - physique.belly * 1.5
      + (styled && physique.route === "academy" ? 2 + physique.tier : 0), 4, 24);
    const guard = profile.totalGuard * .65 + totalSize * .25;
    const abilities = profile.ranked
      .map(item => {
        const part = item.part;
        const effect = EFFECTS[item.effect];
        const elementPower = Object.values(part.elements).reduce((sum, value) => sum + value, 0);
        const partMultipliers = { head: 1.02, arms: 1.18, core: .9, butt: 1.12, legs: 1.05 };
        return {
          partId: item.partId,
          name: `${item.effect === "neutral" ? "普通" : effect.name}${PARTS[item.partId].action}`,
          damage: 4 + part.power * 1.65 + part.size * 1.15 + elementPower * 1.35,
          weight: Math.max(1, item.score + 2) * partMultipliers[item.partId],
          effect: item.effect,
          ultimate: (state.mastery?.[item.partId] || 0) >= rules.GRID.ULTIMATE
        };
      })
      .sort((a, b) => b.weight - a.weight);

    return { maxHp, power, speed, guard, abilities };
  }

  function enemyForDay(day) {
    const roster = [
      {
        name: "加班怪人",
        maxHp: 72,
        power: 8,
        speed: 6.2,
        guard: 1,
        intro: "今天也要你加班！",
        attacks: ["公事包衝撞", "臭咖啡潑灑", "臨時會議"]
      },
      {
        name: "表單吞噬獸",
        maxHp: 102,
        power: 10,
        speed: 7.2,
        guard: 2,
        intro: "請先填完三百頁申請書！",
        attacks: ["表格纏繞", "紅字退件", "無限複製"]
      },
      {
        name: "終極主管",
        maxHp: 138,
        power: 11.5,
        speed: 8.1,
        guard: 3,
        intro: "這個週末大家自願來公司吧？",
        attacks: ["績效面談", "週末召集", "責任制重拳"]
      }
    ];
    const cast = [
      ["加班怪人", "今天也要你加班！", ["公事包衝撞", "臭咖啡潑灑", "臨時會議"]],
      ["表單吞噬獸", "請先填完三百頁申請書！", ["表格纏繞", "紅字退件", "無限複製"]],
      ["終極主管", "這個週末大家自願來公司吧？", ["績效面談", "週末召集", "責任制重拳"]],
      ["鬧鐘惡霸", "再五分鐘？一秒都不給！", ["貪睡鍵連打", "清晨五點鈴", "棉被掀翻"]],
      ["塞車魔王", "前方回堵二十公里，慢慢來。", ["龜速推擠", "喇叭轟炸", "變換車道"]],
      ["吃到飽店長", "沒吃完要加收費用喔！", ["餐盤飛鏢", "限時九十分", "甜點塔倒塌"]],
      ["健身房推銷員", "現在簽約送你三年！", ["合約綑綁", "體脂嘲諷", "教練課連擊"]],
      ["期末考教授", "這題上課講過，全錯。", ["紅筆突刺", "隨堂抽考", "當掉重修"]],
      ["房東大魔神", "下個月起租金漲一倍。", ["押金沒收", "半夜敲門", "漲租重擊"]],
      ["怪人總裁", "英雄？我公司裡不需要這種東西。", ["併購壓制", "裁員光線", "董事會決議"]]
    ][(day - 1) % 10];
    const trait = ENEMY_TRAITS[(day - 1) % 10];
    const base = { ...roster[(day - 1) % roster.length], name: cast[0], intro: cast[1], attacks: cast[2], trait };
    if (trait.quirk === "thick") base.maxHp = Math.round(base.maxHp * 1.2);
    const tier = Math.floor((day - 1) / roster.length);
    const loop = meta?.difficulty(state.runNumber) ?? 1;
    return {
      ...base,
      name: base.name,
      maxHp: Math.round(base.maxHp * 1.8 * Math.pow(1.33, day - 1) * loop),
      power: base.power * 1.6 * Math.pow(1.28, day - 1) * loop,
      speed: base.speed + tier * .5,
      guard: base.guard + tier
    };
  }

  async function runBattle(token) {
    while (
      state.battle
      && state.battle.token === token
      && !state.battle.finished
      && state.battle.tick < 48
    ) {
      await wait(620);
      if (!state.battle || state.battle.token !== token || state.battle.finished) return;
      stepBattle();
    }

    if (state.battle && state.battle.token === token && !state.battle.finished) {
      finishBattle(state.battle.heroHp / state.battle.hero.maxHp >= state.battle.enemyHp / state.battle.enemy.maxHp);
    }
  }

  function stepBattle() {
    const battle = state.battle;
    battle.tick += 1;
    const share = clamp(battle.hero.speed / (battle.hero.speed + battle.enemy.speed), .25, .75);
    battle.heroGauge += 12 * share;
    battle.enemyGauge += 12 * (1 - share);
    refs.battleTimer.textContent = formatTime(Math.floor(battle.tick * .52));

    if ((battle.heroGauge >= 10 || battle.enemyGauge >= 10) && battle.heroHp > 0 && battle.enemyHp > 0) {
      if (battle.heroGauge >= 10 && (battle.enemyGauge < 10 || battle.heroGauge >= battle.enemyGauge)) {
        battle.heroGauge -= 10;
        performHeroAction();
      } else {
        battle.enemyGauge -= 10;
        performEnemyAction();
      }
    }
    updateBattleHud();
    if (battle.enemyHp <= 0) finishBattle(true);
    if (battle.heroHp <= 0) finishBattle(false);
  }

  function performHeroAction() {
    const battle = state.battle;
    const abilities = battle.hero.abilities;
    const poolSize = Math.min(3, abilities.length);
    let ability = abilities[battle.actionIndex % poolSize];
    battle.actionIndex += 1;

    let damage = ability.damage + battle.hero.power * .32 - battle.enemy.guard;
    const brain = rules.brainOf(state.parts);
    const critical = Math.random() < clamp((battle.hero.speed - 6) * .018 + brain * .004, .05, .4);
    if (critical) damage *= 1.55;
    const archetypeId = rules.getArchetype(state.parts)?.id;
    const heroPowers = [...(archetypeId ? [{ id: archetypeId }] : []), ...rules.getPowers(state.parts)];
    const special = heroPowers.length && battle.actionIndex % 3 === 0
      ? POWER_MOVES[heroPowers[Math.floor(battle.actionIndex / 3) % heroPowers.length].id] : null;
    if (special) {
      damage *= special.damage;
      if (special.slow) battle.enemyGauge = Math.max(0, battle.enemyGauge - special.slow);
      if (special.shield) battle.heroShield = Math.max(battle.heroShield, Math.round(special.shield + state.parts.core.guard * .5));
      ability = { ...ability, name: special.name, partId: special.partId };
    }
    const ultimates = battle.hero.abilities.filter(item => item.ultimate);
    const ultimate = !special && ultimates.length && battle.actionIndex % 4 === 3 ? ultimates[Math.floor(battle.actionIndex / 4) % ultimates.length] : null;
    if (ultimate) {
      ability = { ...ultimate, name: `大招・${ultimate.name}` };
      damage = (ultimate.damage + battle.hero.power * .32 - battle.enemy.guard) * 1.9 * (critical ? 1.55 : 1);
    }
    const weakHit = battle.enemy.trait?.weak === ability.partId;
    if (weakHit) damage *= 1.4;
    damage = Math.max(2, Math.round(damage));

    if (ability.partId === "core") {
      battle.heroShield = Math.round(3 + state.parts.core.guard * .7);
    }
    if (battle.heroShield > 0 && (ability.partId === "core" || special?.shield)) battleFloat("hero", `護盾 ${battle.heroShield}`, "heal");
    if (ability.partId === "head") battle.enemyGauge = Math.max(0, battle.enemyGauge - 2);

    battle.enemyHp = Math.max(0, battle.enemyHp - damage);
    battle.damage += damage;
    battle.lastSkill = ability.name;
    setActionCallout(ability.name, `${weakHit ? "打中弱點！" : ""}${critical ? "暴擊！" : ""}造成 ${damage} 傷害`, "hero");
    refs.actionCallout.classList.toggle("ultimate", Boolean(ultimate));
    if (ultimate) { refs.battleScreen.classList.remove("ultimate-flash"); void refs.battleScreen.offsetWidth; refs.battleScreen.classList.add("ultimate-flash"); }
    queueBattleHit({ target: "enemy", damage, label: `${critical ? "暴擊 " : weakHit ? "弱點 " : ""}${damage}`, kind: critical ? "crit" : weakHit ? "weak" : "" });
    pushBattleLog(`英雄使用「${ability.name}」，造成 ${damage} 傷害${critical ? "（暴擊）" : ""}。`);
    battlePreview?.heroAttack(ability.partId === "head" ? "raise" : ability.partId === "arms" ? "cross" : "reach");
    meta?.sfx(critical ? "crit" : "hit");
  }

  function performEnemyAction() {
    const battle = state.battle;
    const attackName = battle.enemy.attacks[battle.tick % battle.enemy.attacks.length];
    const dodgeChance = clamp((battle.hero.speed - 7) * .014, 0, .24);
    const dodged = Math.random() < dodgeChance;
    const quirk = battle.enemy.trait?.quirk;
    const enraged = quirk === "enrage" && battle.enemyHp < battle.enemy.maxHp * .5;
    if (quirk === "regen" && battle.tick % 4 === 0) {
      const before = battle.enemyHp;
      battle.enemyHp = Math.min(battle.enemy.maxHp, battle.enemyHp + Math.round(battle.enemy.maxHp * .05));
      if (battle.enemyHp > before) battleFloat("enemy", `回復 +${battle.enemyHp - before}`, "heal");
    }
    if (enraged && !battle.enrageShown) {
      battle.enrageShown = true;
      battleFloat("enemy", "發怒！攻擊變強", "bad");
    }

    let damage = 0;
    if (!dodged) {
      damage = Math.max(
        1,
        Math.round(battle.enemy.power * (enraged ? 1.35 : 1) + Math.random() * 4 - battle.hero.guard * .28 - battle.heroShield)
      );
      battle.heroShield = 0;
      battle.heroHp = Math.max(0, battle.heroHp - damage);
      battle.taken += damage;
    }

    setActionCallout(attackName, dodged ? "英雄閃開了" : `英雄受到 ${damage} 傷害`, "enemy");
    queueBattleHit(dodged ? { target: "hero", damage: 0, label: "閃開！", kind: "heal" } : { target: "hero", damage, label: `-${damage}`, kind: "bad" });
    pushBattleLog(dodged ? `英雄閃過「${attackName}」。` : `怪人使用「${attackName}」，造成 ${damage} 傷害。`);
    battlePreview?.enemyAttack(!dodged, battle.tick % 2 ? "cross" : "reach");
    meta?.sfx(dodged ? "dodge" : "hurt");
  }

  function heroBattleLine(ability) {
    const lines = {
      head: `看我的「${ability.name}」！頭好重但很有用！`,
      arms: `助手，這拳是你餵出來的！`,
      core: "用身體接住！順便撞回去！",
      butt: "請大家退後，這招需要空間！",
      legs: "腿部菜單生效！我先上了！"
    };
    return lines[ability.partId];
  }

  function enemyBattleLine(attackName) {
    return `${attackName}！這是公司規定！`;
  }

  function animateFighter(element, className) {
    element.classList.remove(className);
    void element.getBoundingClientRect();
    element.classList.add(className);
    setTimeout(() => element.classList.remove(className), 460);
  }

  function battleFloat(who, label, kind) {
    const view = $("#battle3DViewport")?.getBoundingClientRect();
    const point = battlePreview?.screenPoint?.(who);
    if (!view?.width || !point || state.phase !== "battle") return;
    const [x, y] = frameLocal(view.left + point.x * view.width, Math.max(view.top + view.height * .2, view.top + point.y * view.height));
    floatText(x, y, label, `battle ${kind || ""}`);
  }

  function queueBattleHit(hit) {
    const battle = state.battle;
    Object.assign(hit, { heroHp: battle.heroHp, enemyHp: battle.enemyHp });
    battleHits.push(hit);
    if (!battlePreview?.onImpact) landBattleHit(hit);
    else setTimeout(() => { if (battleHits.includes(hit)) landBattleHit(hit); }, 420);
  }

  function landBattleHit(hit = battleHits[0]) {
    if (!hit || !battleHits.includes(hit) || !state.battle) return;
    battleHits.splice(battleHits.indexOf(hit), 1);
    shownHp = { hero: hit.heroHp, enemy: hit.enemyHp };
    battleFloat(hit.target, hit.label, hit.kind);
    updateBattleHud();
    if (hit.damage > 0) {
      const hud = $(hit.target === "hero" ? ".hero-hud" : ".enemy-hud");
      hud.classList.remove("hud-hit");
      void hud.offsetWidth;
      hud.classList.add("hud-hit");
    }
  }

  function setActionCallout(title, description, side = "") {
    refs.actionCallout.dataset.side = side;
    refs.actionCallout.classList.remove("ultimate");
    refs.actionCallout.innerHTML = `
      <strong>${title}</strong>
      <span>${description}</span>
    `;
    refs.actionCallout.classList.remove("pop");
    void refs.actionCallout.offsetWidth;
    refs.actionCallout.classList.add("pop");
  }

  function pushBattleLog(text) {
    refs.battleLog.insertAdjacentHTML("afterbegin", `<li>${text}</li>`);
    while (refs.battleLog.children.length > 4) refs.battleLog.lastElementChild.remove();
  }

  function updateBattleHud() {
    const battle = state.battle;
    if (!battle) return;
    if (!battleHits.length || battle.finished) shownHp = null;
    const heroHp = shownHp?.hero ?? battle.heroHp, enemyHp = shownHp?.enemy ?? battle.enemyHp;
    refs.heroHpText.textContent = `${Math.ceil(heroHp)} / ${battle.hero.maxHp}`;
    refs.enemyHpText.textContent = `${Math.ceil(enemyHp)} / ${battle.enemy.maxHp}`;
    const heroWidth = `${clamp(heroHp / battle.hero.maxHp * 100, 0, 100)}%`, enemyWidth = `${clamp(enemyHp / battle.enemy.maxHp * 100, 0, 100)}%`;
    refs.heroHpBar.style.width = heroWidth;
    refs.enemyHpBar.style.width = enemyWidth;
    $("#heroHpGhost").style.width = heroWidth;
    $("#enemyHpGhost").style.width = enemyWidth;
  }

  function finishBattle(victory) {
    const battle = state.battle;
    if (!battle || battle.finished) return;
    battle.finished = true;
    battle.victory = victory;
    state.wins += victory ? 1 : 0;
    state.losses += victory ? 0 : 1;
    rules.afterShowdown(state, victory);
    addLog(`實戰 對 ${battle.enemy.name}：${victory ? "勝利" : "落敗"}`);
    battlePreview?.finish(victory);
    meta?.sfx(victory ? "win" : "lose");
    battleHits.splice(0).slice(-1).forEach(hit => battleFloat(hit.target, hit.label, hit.kind));
    updateBattleHud();
    refs.battleScreen.classList.remove("quiet");
    refs.heroBattleSpeech.textContent = victory ? "贏了！助手的菜單有效！" : "下次……換一份菜單……";
    refs.enemyBattleSpeech.textContent = victory ? "這不合公司規定……" : "明天記得準時來加班！";
    setActionCallout(victory ? "打贏了！" : "被打倒了", `${battle.enemy.name}${victory ? " 倒下" : " 還站著"}`);
    state.busy = false;
    persistGame();
    const token = state.battleToken;
    setTimeout(() => {
      if (token === state.battleToken && state.battle === battle) showBattleResult();
    }, 480);
  }

  function showBattleResult() {
    const battle = state.battle;
    if (!battle?.finished) return;
    const victory = battle.victory;
    frame.querySelectorAll(".float-num").forEach(node => node.remove());
    refs.resultKicker.textContent = victory ? "實戰結束" : "收到訓練資料";
    const last = state.run.act >= rules.RUN.ACTS;
    refs.resultTitle.textContent = victory ? "勝利！" : "這次輸了！";
    refs.resultSummary.textContent = victory
      ? `第 ${state.run.act} 幕的怪人被打跑了：精神回三成${last ? "。" : "，還能挑一件魔王道具。"}`
      : `怪人暫時獲勝：精神扣兩成${last ? "。" : "，這次沒有魔王道具。"}`;
    $("#resultRunRecord").textContent = `第 ${state.runNumber} 輪 · 實戰 ${state.wins} 勝 ${state.losses} 敗`;
    refs.resultDamage.textContent = battle.damage;
    refs.resultTaken.textContent = battle.taken;
    refs.resultSkill.textContent = battle.lastSkill;
    refs.continueButton.textContent = "領獎勵";
    refs.resultOverlay.hidden = false;
    refs.continueButton.focus();
  }

  function continueAfterBattle() {
    if (state.phase !== "battle" || !state.battle?.finished || refs.resultOverlay.hidden) return;
    state.battleToken += 1;
    state.phase = "map";
    state.turnState = "player";
    state.busy = false;
    state.battle = null;
    cancelPointerCardDrag();
    setHeroPreviewBaseline(false);
    battlePreview?.setPose("idle");
    refs.resultOverlay.hidden = true;
    hideTurnBanner();
    refs.battleScreen.hidden = true;
    updateAll();
  }

  const NODE_INFO = {
    fight: ["練", "訓練機器", "打贏拿贊助金，挑一張新牌"],
    elite: ["強", "強敵機器", "出招比較痛，還會塞痠痛牌；打贏多拿一件道具"],
    event: ["？", "突發狀況", "不知道會遇到什麼"],
    rest: ["休", "休息站", "睡覺回三成精神，或特訓升級一張牌"],
    shop: ["店", "福利社", "買牌、道具、飲料，或花錢丟掉一張牌"],
    chest: ["寶", "置物櫃", "免費拿一件道具和一點贊助金"],
    boss: ["王", "魔王機器", "這一幕的最後一台；練完還有一場實戰"],
  };
  const ACT_NAMES = ["新人訓練營", "進階特訓中心", "畢業總驗收"];
  const LEGEND = [["red", "紅色：要打", ["fight", "elite", "boss"]], ["blue", "藍色：休息", ["rest"]], ["white", "白色：拿東西", ["shop", "chest", "event"]]];
  let deckMode = null, runTip = "", armedPotion = -1, mapTravel = null;

  function travelTo(id) {
    const map = $("#runView .run-map");
    const from = map?.querySelector(".map-node.here, .map-you.start"), to = map?.querySelector(`.map-node.open[data-id="${id}"]`);
    if (!map || !from || !to || matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (map.querySelector(".map-runner")) return true;
    const runner = document.createElement("i");
    runner.className = "map-runner";
    runner.style.left = from.style.left;
    runner.style.top = from.style.top;
    map.append(runner);
    map.classList.add("moving");
    to.classList.add("going");
    void runner.offsetWidth;
    runner.style.left = to.style.left;
    runner.style.top = to.style.top;
    setTimeout(() => {
      mapTravel = id;
      const target = $(`#runView .map-node[data-id="${id}"]`);
      if (target) target.click(); else mapTravel = null;
    }, 480);
    return true;
  }

  function afterFight() {
    if (state.busy || state.phase !== "training" || !state.trainingResolved) return;
    if (state.trainingOutcome === "failure") { endRun(false); return; }
    const boss = state.foe?.kind === "boss";
    if (state.run.screen !== "reward") {
      addLog(`練完「${rules.machineOf(state).name}」，精神剩 ${state.morale}`);
      rules.winFight(state);
    }
    state.selectedCardId = null;
    state.previewCardId = null;
    if (boss) { void startBattle(); return; }
    state.phase = "map";
    meta?.sfx("win");
    updateAll();
  }

  const runScore = () => Math.min(10, (state.run.bosses || 0) + state.wins * 2 + (state.run.elites ? 1 : 0));

  function endRun(cleared) {
    const run = state.run, score = runScore();
    state.bestWins = Math.max(state.bestWins, score);
    Object.assign(run, { screen: "over", cleared, score, graduated: cleared || run.act >= 2 });
    state.phase = "map";
    state.selectedCardId = null;
    addLog(cleared ? `通關！評分 ${score} / 10` : `精神歸零，停在第 ${run.act} 幕。評分 ${score} / 10`);
    if (run.graduated) meta?.graduate({ name: getHeroProfile().name, wins: score, losses: 10 - score,
      runNumber: state.runNumber, appearance: getHeroAppearance(state.parts), parts: state.parts });
    meta?.sfx(cleared ? "win" : "lose");
    updateAll();
  }

  function runCard(id, { price = null, act = "", index = "", disabled = false } = {}) {
    const card = CARD_BY_ID[id], kit = rules.GROUP_KIT[card.group] || {}, rarity = rules.rarityOf(card);
    const progress = Math.round((card.training || 0) * rules.TRAIN.SCALE * (kit.push || 1));
    const brace = kit.brace ? kit.brace + (card.plus ? rules.TRAIN.PLUS_BRACE : 0) : 0;
    const line = [brace ? `撐住 ${brace}` : "", kit.heal ? `精神 +${kit.heal}` : "", kit.hit ? `多扣 ${kit.hit}` : "",
      card.spiritShout ? card.spiritShout.text.replace("精神喊話：", "") : ""].filter(Boolean).join("・");
    const where = card.status ? "這場打完就消失" : `${card.targets.length === ALL_PARTS.length ? "任意部位" : targetLabel(card.targets)}`;
    const more = `${card.group}${card.recipeRole ? `・${card.recipeRole}` : ""}｜${where}`;
    return `<button type="button" class="run-card tone-${kit.tone || "red"} rarity-${rarity} ${card.plus ? "plus" : ""}" data-act="${act}" data-id="${id}" data-index="${index}" title="${more}" ${disabled ? "disabled" : ""}>
      ${cardFx ? cardFx.backdrop(card) : ""}
      <span class="rc-cost">${card.cost}</span>
      <span class="rc-art">${card.status || card.cover ? "" : `<img src="assets/cards/cut/${rules.baseId(id)}.webp" alt="" draggable="false" onerror="this.remove()">`}</span>
      ${rarity === "rare" ? '<em class="rc-ult">大招</em>' : ""}
      <strong>${card.name}</strong>
      <b>${card.status ? "打不出去" : `課表 +${progress}`}</b>
      <i>${line}</i>
      ${price === null ? "" : `<span class="rc-price">${price}</span>`}
    </button>`;
  }

  function mapMarkup(run) {
    const open = new Set(rules.openNodes(run)), visited = new Set(run.visited), rows = rules.RUN.ROWS, cols = rules.RUN.COLS;
    const spot = node => {
      const seed = [...node.id].reduce((total, letter) => total + letter.charCodeAt(0) * 7, 0);
      const x = node.type === "boss" ? 53 : 16 + node.col * (61 / (cols - 1)) + (seed % 5) - 2;
      const y = node.type === "boss" ? 9 : 85 - node.row * (64 / (rows - 1)) + (seed % 3) - 1;
      return [x, y];
    };
    const START = [53, 96];
    const rowOf = node => node.type === "boss" ? rows : node.row;
    const hereRow = run.at ? rowOf(rules.nodeOf(run, run.at)) : -1;
    const nextRow = open.size ? rowOf(rules.nodeOf(run, [...open][0])) : -1;
    const floors = Array.from({ length: rows + 1 }, (_, row) => {
      const y = row === rows ? 9 : 85 - row * (64 / (rows - 1));
      const cls = row === hereRow ? "here" : row === nextRow ? "next" : row < hereRow ? "done" : "";
      const name = row === rows ? "終點" : `第 ${row + 1} 站`;
      const text = row === hereRow ? "你在這" : row === nextRow ? "下一站" : row === rows ? "終點" : "";
      return `<div class="map-floor ${cls} ${row === rows ? "top" : ""}" style="top:${y}%;--i:${row}" title="${name}">${text ? `<span>${text}</span>` : ""}</div>`;
    }).join("");
    const reach = new Set(open);
    for (const id of reach) for (const nextId of rules.nodeOf(run, id).next) reach.add(nextId);
    const lines = run.map.nodes.flatMap(node => node.next.map(nextId => {
      const target = rules.nodeOf(run, nextId), [x1, y1] = spot(node), [x2, y2] = spot(target);
      const walked = visited.has(node.id) && visited.has(nextId), ahead = node.id === run.at && open.has(nextId);
      const live = reach.has(node.id) && reach.has(nextId);
      return `<line class="${walked ? "walked" : ahead ? "ahead" : live ? "" : "off"}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>`;
    })).concat(run.at ? [] : [...open].map(id => {
      const [x2, y2] = spot(rules.nodeOf(run, id));
      return `<line class="ahead" x1="${START[0]}" y1="${START[1]}" x2="${x2}" y2="${y2}"></line>`;
    })).join("");
    const nodes = run.map.nodes.map(node => {
      const [x, y] = spot(node), info = NODE_INFO[node.type], isOpen = open.has(node.id);
      const cls = [node.type, isOpen ? "open" : "", visited.has(node.id) ? "done" : "", node.id === run.at ? "here" : "", reach.has(node.id) || visited.has(node.id) ? "" : "off"].join(" ");
      return `<button type="button" class="map-node ${cls}" style="left:${x}%;top:${y}%" data-act="node" data-id="${node.id}" data-type="${node.type}"
        ${isOpen ? "" : 'aria-disabled="true" tabindex="-1"'} aria-label="${info[1]}：${info[2]}"><b>${info[0]}</b></button>`
        + (isOpen || node.type === "boss" ? `<span class="node-name ${isOpen ? "open" : ""} ${node.type} " style="left:${x}%;top:${y}%">${info[1]}</span>` : "");
    }).join("");
    const you = run.at ? "" : `<span class="map-you start" style="left:${START[0]}%;top:${START[1]}%">起點・你在這</span>`;
    const ladder = ACT_NAMES.map((name, index) => `<li class="${index + 1 === run.act ? "cur" : index + 1 < run.act ? "done" : ""}"><b>${index + 1}</b><span>${name}</span></li>`).reverse().join("");
    const station = run.visited.length;
    return `<div class="run-map-side">
        <small>訓練路線</small>
        <ol class="act-ladder">${ladder}</ol>
        <p class="map-tip" id="mapTip" data-default="${station ? "點發亮的站，繼續往上走。" : "點下面發亮的站，開始第一站。"}">${station ? "點發亮的站，繼續往上走。" : "點下面發亮的站，開始第一站。"}</p>
        <ul class="map-legend">${LEGEND.map(([tone, word, types]) => `<li class="${tone}"><strong>${word}</strong><span>${types.map(type => `<b class="map-node ${type}" data-type="${type}" title="${NODE_INFO[type][1]}：${NODE_INFO[type][2]}"><b>${NODE_INFO[type][0]}</b></b>`).join("")}</span></li>`).join("")}</ul>
      </div>
      <div class="run-map">${floors}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${nodes}${you}</div>`;
  }

  function rewardMarkup(run) {
    const reward = run.reward, full = run.potions.length >= rules.RUN.POTIONS;
    const title = reward.kind === "chest" ? "置物櫃打開了" : reward.kind === "boss" ? "這一幕打完了！" : reward.kind === "elite" ? "強敵練完了！" : "練完了！";
    const loot = [
      reward.goldTaken ? "" : `<button type="button" class="loot gold" data-act="take-gold"><b>贊助金 +${reward.gold}</b><span>點一下收下</span></button>`,
      reward.relic && !reward.relicTaken ? `<button type="button" class="loot relic" data-act="take-relic"><b>道具：${rules.RELICS[reward.relic].name}</b><span>${rules.RELICS[reward.relic].text}</span></button>` : "",
      reward.potion && !reward.potionTaken ? `<button type="button" class="loot potion" data-act="take-potion" ${full ? "disabled" : ""}><b>飲料：${rules.POTIONS[reward.potion].name}</b><span>${full ? "包包滿了（最多帶 2 瓶）" : rules.POTIONS[reward.potion].text}</span></button>` : "",
    ].join("");
    const boss = reward.bossRelics?.length ? `<div class="pick-row"><h3>魔王道具：三件挑一件</h3><div class="loot-list">${reward.bossRelics.map(id =>
      `<button type="button" class="loot relic boss" data-act="take-boss" data-id="${id}"><b>${rules.RELICS[id].name}</b><span>${rules.RELICS[id].text}</span></button>`).join("")}</div></div>` : "";
    const cards = reward.cardTaken ? "" : `<div class="pick-row"><div class="pick-head"><h3>挑一張加進牌組${reward.kind === "boss" ? "（都是大招）" : ""}</h3>
      <button type="button" class="run-skip" data-act="skip-card">都不要</button></div>
      <div class="card-row">${reward.cards.map(id => runCard(id, { act: "take-card" })).join("")}</div></div>`;
    const guide = !reward.goldTaken ? ["點一下，收下贊助金", "gold"]
      : reward.relic && !reward.relicTaken ? ["點一下，收下道具", "relic"]
      : reward.potion && !reward.potionTaken && !full ? ["點一下，收下飲料", "potion"]
      : reward.bossRelics?.length ? ["魔王道具：三件只能拿一件", "boss"]
      : !reward.cardTaken ? ["挑一張牌加進牌組", "card"]
      : ["都入帳了，按右下的「繼續」回到訓練路線", "go"];
    const step = ["gold", "relic", "potion"].includes(guide[1]) ? "loot" : guide[1];
    const got = [
      reward.goldTaken ? `<li class="gold"><b>贊助金 +${reward.gold}</b></li>` : "",
      reward.relic && reward.relicTaken ? `<li class="relic"><b>道具：${rules.RELICS[reward.relic].name}</b><span>${rules.RELICS[reward.relic].text}</span></li>` : "",
      reward.potion && reward.potionTaken ? `<li class="potion"><b>飲料：${rules.POTIONS[reward.potion].name}</b><span>${rules.POTIONS[reward.potion].text}</span></li>` : "",
      reward.potion && !reward.potionTaken && full ? `<li class="missed"><b>飲料：${rules.POTIONS[reward.potion].name}</b><span>包包滿了，沒拿</span></li>` : "",
    ].join("");
    const gains = got ? `<ul class="reward-got" aria-label="已經入帳">${got}</ul>` : "";
    const body = step === "loot" ? `<div class="loot-list">${loot}</div>` : step === "boss" ? gains + boss : step === "card" ? gains + cards : gains;
    return `<div class="run-panel reward" data-guide="${guide[1]}" data-step="${step}"><header><small>獎勵</small><h2>${title}</h2></header><p class="run-guide">${guide[0]}</p>
      ${body}</div>
      ${step === "go" ? `<button type="button" class="run-go" data-act="leave-reward">繼續</button>` : ""}`;
  }

  function restMarkup() {
    const can = state.run.deck.some(id => rules.canUpgrade(id)), fuse = rules.canFuseDeck(state);
    return `<div class="run-panel rest"><header><small>休息站</small><h2>休息一下</h2></header><p class="run-guide">三件事只能選一件，選完就回到訓練路線</p>
      <div class="choice-row">
        <button type="button" class="choice" data-act="rest-sleep" title="現在精神 ${state.morale} / ${state.maxMorale}；睡覺還會把全身負荷歸零"><b>睡覺</b><span>精神 +${Math.min(rules.restHeal(state), state.maxMorale - state.morale)}</span></button>
        <button type="button" class="choice" data-act="rest-train" title="升級後課表進度變 1.35 倍，黃牌白牌的撐住再 +3" ${can ? "" : "disabled"}><b>特訓</b><span>${can ? "挑一張牌變強" : "沒有能升級的牌"}</span></button>
        <button type="button" class="choice fuse" data-act="rest-fuse" title="兩張有屬性的牌合成一張封面卡，封面人物就是你的英雄" ${fuse ? "" : "disabled"}><b>合成</b><span>${fuse ? "兩張牌變一張封面卡" : "至少要兩張有屬性的牌"}</span></button>
      </div></div>`;
  }

  function shopMarkup(run) {
    const shop = run.shop, gold = run.gold, full = run.potions.length >= rules.RUN.POTIONS;
    const item = (kind, entry, index, name, text) => `<button type="button" class="loot ${kind} ${entry.sold ? "sold" : ""}" data-act="buy-${kind}" data-index="${index}"
      ${entry.sold || gold < entry.price || (kind === "potion" && full) ? "disabled" : ""}><b>${name}</b><span>${entry.sold ? "賣掉了" : text}</span><em>${entry.price}</em></button>`;
    return `<div class="run-panel shop"><header><small>福利社</small><h2>你有 ${gold} 贊助金</h2></header><p class="run-guide">亮著的買得起，點一下就買；逛完按右下的「離開福利社」</p>
      <div class="shop-shelves">
        <section class="shop-shelf cards"><h3>新牌</h3><div class="card-row">${shop.cards.map((entry, index) => entry.sold ? `<span class="run-card sold-slot">賣掉了</span>` : runCard(entry.id, { act: "buy-card", index, price: entry.price, disabled: gold < entry.price })).join("")}</div></section>
        <section class="shop-shelf goods"><h3>道具・飲料</h3><div class="loot-list">${shop.relics.map((entry, index) => item("relic", entry, index, rules.RELICS[entry.id].name, rules.RELICS[entry.id].text)).join("")}
          ${shop.potions.map((entry, index) => item("potion", entry, index, rules.POTIONS[entry.id].name, full ? "包包滿了（最多帶 2 瓶）" : rules.POTIONS[entry.id].text)).join("")}</div>
          <h3>服務</h3><div class="loot-list"><button type="button" class="loot remove" data-act="shop-remove" ${shop.removed || gold < run.removeCost ? "disabled" : ""}><b>丟掉一張牌</b><span>${shop.removed ? "這間店已經丟過了" : "牌組愈精簡，好牌愈常抽到"}</span><em>${run.removeCost}</em></button></div></section>
      </div>
      </div><button type="button" class="run-go" data-act="leave-node">離開福利社</button>`;
  }

  function eventMarkup(run) {
    const info = rules.RUN_EVENTS[run.event];
    return `<div class="run-panel event"><header><small>突發狀況</small><h2>${info.title}</h2></header><p class="event-story">${info.text}</p><p class="run-guide">選一個，選完就回到訓練路線</p>
      <div class="choice-row">${info.choices.map(choice => `<button type="button" class="choice" data-act="event" data-id="${choice.id}" ${choice.need && run.gold < choice.need ? "disabled" : ""}><b>${choice.label}</b><span>${choice.detail}</span></button>`).join("")}</div></div>`;
  }

  function overMarkup(run) {
    return `<div class="run-panel over ${run.cleared ? "cleared" : ""}"><header><small>第 ${state.runNumber} 輪結算</small><h2>${run.cleared ? "三幕全部通關！" : `精神歸零，停在第 ${run.act} 幕`}</h2></header>
      <div class="over-score"><b>${run.score}</b><span>/ 10 分</span></div>
      <ul class="over-list"><li>練完的機器 <b>${run.fights}</b> 台（魔王 ${run.bosses || 0}、強敵 ${run.elites}）</li><li>實戰 <b>${state.wins}</b> 勝 ${state.losses} 敗</li>
        <li>牌組 <b>${run.deck.length}</b> 張、道具 <b>${run.relics.length}</b> 件</li><li>${run.graduated ? "這位英雄會登錄名人堂" : "還沒打進第二幕，這位英雄不登錄名人堂"}</li></ul>
      </div><button type="button" class="run-go" data-act="new-run">養下一位英雄</button>`;
  }

  function fuseMarkup(run) {
    const picks = deckMode.picks, [first, second] = picks.map(index => run.deck[index]);
    const result = picks.length === 2 ? rules.fuseResult(first, second) : null, card = result && CARD_BY_ID[result];
    const slot = id => id ? runCard(id) : `<span class="fuse-slot">選一張</span>`;
    return `<div class="deck-sheet fuse-sheet"><header><h2>合成封面卡</h2><button type="button" class="run-skip" data-act="deck-close">取消</button></header>
      <div class="fuse-press">${slot(first)}<b class="fuse-sign">＋</b>${slot(second)}<b class="fuse-sign">＝</b>
        ${card ? runCard(result) : '<span class="fuse-slot cover">封面</span>'}
        <button type="button" class="fuse-go" data-act="fuse-go" ${card ? "" : "disabled"}>${card ? `合成「${card.name}」` : `再選 ${2 - picks.length} 張`}</button></div>
      <div class="card-row wrap">${run.deck.map((id, index) => rules.canFuse(id)
        ? runCard(id, { act: "fuse-pick", index }).replace('class="run-card', `class="${picks.includes(index) ? "picked " : ""}run-card`) : "").join("")}</div></div>`;
  }

  function coverMarkup() {
    const card = CARD_BY_ID[deckMode.id];
    return `<div class="cover-reveal">${cardFx.poster(card)}
      <div class="cover-info"><h2>${card.name}</h2><p>${card.tags.map(tag => `<b>${tag.text}</b>`).join("")}</p><p>${card.spiritShout.text.replace("精神喊話：", "")}</p>
      <button type="button" class="fuse-go" data-act="deck-close">收進牌組</button></div></div>`;
  }

  function deckMarkup(run) {
    if (deckMode.mode === "fuse") return fuseMarkup(run);
    if (deckMode.mode === "cover") return coverMarkup();
    const mode = deckMode.mode, fighting = state.phase === "training";
    const title = { view: `牌組 ${run.deck.length} 張`, upgrade: "挑一張牌升級", remove: "挑一張牌丟掉" }[mode];
    const piles = mode === "view" && fighting ? `<p class="deck-note">這一場：牌庫 ${state.drawPile.length} 張、用過 ${state.discard.length} 張、手上 ${state.hand.length} 張。牌庫抽完會把用過的洗回來。</p>` : "";
    const items = mode !== "view" ? "" : `<ul class="deck-relics">${run.relics.map(id => `<li><b>${rules.RELICS[id].name}</b>${rules.RELICS[id].text}</li>`).join("")}${run.potions.map(id => `<li><b>飲料・${rules.POTIONS[id].name}</b>${rules.POTIONS[id].text}</li>`).join("")}</ul>`;
    return `<div class="deck-sheet"><header><h2>${title}</h2><button type="button" class="run-skip" data-act="deck-close">${mode === "view" ? "關閉" : "取消"}</button></header>${piles}${items}
      <div class="card-row wrap">${run.deck.map((id, index) => runCard(id, { act: mode === "view" ? "" : "deck-pick", index, disabled: mode === "upgrade" && !rules.canUpgrade(id) })).join("")}</div></div>`;
  }

  function renderRun() {
    const run = state.run, layer = $("#runLayer");
    if (!run || !layer) return;
    const onMap = state.phase === "map";
    cardFx?.dress(() => getHeroAppearance(state.parts), onMap);   // 封面人物跟著英雄長大，只在路線圖上換，打機器時不重畫
    layer.hidden = !onMap;
    const top = `${$(".game-header").offsetHeight}px`;
    layer.style.top = top;
    $("#deckOverlay").style.top = top;
    refs.trainingScreen.hidden = state.phase !== "training";
    $("#floorLabel").textContent = `第 ${run.act} 幕・${run.at === "boss" ? "魔王" : run.visited.length ? `第 ${run.visited.length} 站` : "起點"}`;
    $("#moraleMax").textContent = state.maxMorale;
    for (const [selector, value] of [["#goldNumber", run.gold], ["#deckSize", run.deck.length]]) {
      const box = $(selector), changed = box.textContent !== "" && box.textContent !== String(value);
      box.textContent = value;
      if (changed) { box.classList.remove("bump"); void box.offsetWidth; box.classList.add("bump"); }
    }
    $("#relicRow").innerHTML = run.relics.map(id => `<button type="button" class="relic-chip ${rules.RELICS[id].boss ? "boss" : ""}" data-act="relic-tip" data-id="${id}" title="${rules.RELICS[id].text}">${rules.RELICS[id].name}</button>`).join("");
    $("#potionRow").innerHTML = Array.from({ length: rules.RUN.POTIONS }, (_, index) => {
      const id = run.potions[index];
      return id ? `<button type="button" class="potion-chip ${armedPotion === index ? "armed" : ""}" data-act="potion" data-index="${index}" title="${rules.POTIONS[id].text}">${rules.POTIONS[id].name}</button>` : `<span class="potion-chip empty">空瓶位</span>`;
    }).join("");
    const tip = $("#runTip");
    tip.textContent = runTip;
    tip.hidden = !runTip;
    const deck = $("#deckOverlay");
    deck.hidden = !deckMode;
    const sheet = deckMode ? deckMarkup(run) : "";
    if (deck.dataset.markup !== sheet) {
      const keep = deck.scrollTop;
      deck.dataset.markup = sheet;
      deck.innerHTML = sheet;
      deck.scrollTop = keep;
    }
    if (!onMap) return;
    const view = run.screen === "reward" && run.reward ? rewardMarkup(run) : run.screen === "rest" ? restMarkup() : run.screen === "shop" && run.shop ? shopMarkup(run)
      : run.screen === "event" && run.event ? eventMarkup(run) : run.screen === "over" ? overMarkup(run) : mapMarkup(run);
    const key = run.screen === "map" || !["reward", "rest", "shop", "event", "over"].includes(run.screen) ? "map" : run.screen;
    layer.dataset.view = key;
    layer.dataset.kind = key === "reward" ? run.reward?.kind || "" : "";
    if (layer.dataset.markup !== view) {
      layer.dataset.markup = view;
      const enterKey = `${key}|${run.act}|${run.at}|${state.runNumber}`;
      $("#runView").classList.toggle("fresh", layer.dataset.enterKey !== enterKey);
      layer.dataset.enterKey = enterKey;
      $("#runView").innerHTML = view;
      const here = key === "map" && $("#runView .map-node.open");
      if (here) here.scrollIntoView({ block: "center" }); else $("#runView").scrollTop = 0;
    }
  }

  function rewardFinished() {
    const reward = state.run.reward, full = state.run.potions.length >= rules.RUN.POTIONS;
    if (!reward || !reward.goldTaken || (reward.relic && !reward.relicTaken) || (reward.potion && !reward.potionTaken && !full) || reward.bossRelics?.length || !reward.cardTaken) return;
    leaveReward();
  }

  function leaveReward() {
    const run = state.run;
    if (run.reward?.kind === "boss") {
      if (!rules.nextAct(state)) { endRun(true); return; }
      state.day = rules.RUN.SHOWDOWN_DAY[run.act - 1];
      sayHero(`第 ${run.act} 幕！機器看起來更兇了。`);
    } else rules.leaveNode(state);
  }

  function enterFight() {
    state.phase = "training";
    state.turnState = "player";
    state.busy = false;
    state.selectedCardId = null;
    state.previewCardId = null;
    refs.opponentActionLabel.textContent = "正在觀察你的菜單";
    const machine = rules.machineOf(state);
    addLog(`遇到「${machine.name}」（${state.foe.kind === "boss" ? "魔王" : state.foe.kind === "elite" ? "強敵" : "一般"}）`);
    meta?.sfx("turn");
    sayHero(state.foe.kind === "boss" ? `是「${machine.name}」……這一幕的魔王，助手幫我撐住！` : state.foe.kind === "elite" ? `這台「${machine.name}」被改裝過，小心它塞痠痛牌給我。` : `今天是「${machine.name}」，菜單交給你了。`);
  }

  function runAction(button) {
    const run = state.run, act = button.dataset.act, id = button.dataset.id, index = Number(button.dataset.index);
    if (!run || state.busy) return;
    runTip = "";
    if (act !== "potion") armedPotion = -1;
    if (act === "relic-tip") runTip = `${rules.RELICS[id].name}：${rules.RELICS[id].text}`;
    else if (act === "potion") {
      const potion = rules.POTIONS[run.potions[index]];
      const fighting = state.phase === "training" && state.turnState === "player" && !state.trainingResolved;
      if (!potion) return;
      if (!fighting && !(potion.anytime && state.phase !== "battle")) runTip = `${potion.name}（${potion.text}）：打機器、輪到你的時候才能喝`;
      else if (armedPotion !== index) { armedPotion = index; runTip = `${potion.name}：${potion.text}。再點一次就喝掉`; }
      else { armedPotion = -1; rules.usePotion(state, index); meta?.sfx("eat"); addLog(`喝了${potion.name}`); sayHero(`${potion.name}！${potion.text}。`); }
    } else if (act === "deck-open") deckMode = deckMode ? null : { mode: "view" };
    else if (act === "deck-close") deckMode = null;
    else if (act === "deck-pick") {
      const mode = deckMode, name = CARD_BY_ID[run.deck[index]]?.name;
      let done = false;
      if (mode.from === "rest") { done = rules.upgradeCard(state, index); if (done) { addLog(`休息站特訓：${name} 升級`); rules.leaveNode(state); } }
      else if (mode.from === "shop") { done = rules.buyShop(state, "remove", index); if (done) addLog(`福利社丟掉：${name}`); }
      else if (mode.from === "event") { const result = rules.resolveRunEvent(state, mode.choice, index); done = Boolean(result); if (done) { addLog(`事件：${result.message}`); sayHero(result.message); runTip = result.message; rules.leaveNode(state); } }
      if (done) { deckMode = null; meta?.sfx("train"); }
    } else if (state.phase !== "map") return;
    else if (act === "fuse-pick") {
      const picks = deckMode.picks;
      deckMode.picks = picks.includes(index) ? picks.filter(item => item !== index) : [...picks, index].slice(-2);
      meta?.sfx("click");
    } else if (act === "fuse-go") {
      const id = rules.fuseCards(state, ...deckMode.picks);
      if (!id) return;
      addLog(`合成封面卡：${CARD_BY_ID[id].name}`);
      deckMode = { mode: "cover", id };
      meta?.sfx("crit");
      rules.leaveNode(state);
    } else if (act === "node") {
      if (mapTravel !== id && travelTo(id)) return;
      mapTravel = null;
      const node = rules.enterNode(state, id);
      if (!node) return;
      meta?.sfx("click");
      if (run.screen === "fight") enterFight();
    } else if (act === "take-gold" || act === "take-relic" || act === "take-potion") { if (rules.takeReward(state, act.slice(5))) { meta?.sfx("click"); rewardFinished(); } }
    else if (act === "take-card") { if (rules.takeReward(state, "card", id)) { meta?.sfx("draw"); addLog(`拿了新牌：${CARD_BY_ID[id].name}`); rewardFinished(); } }
    else if (act === "skip-card") { rules.takeReward(state, "skip"); rewardFinished(); }
    else if (act === "take-boss") { if (rules.takeReward(state, "boss", id)) { meta?.sfx("crit"); addLog(`魔王道具：${rules.RELICS[id].name}`); rewardFinished(); } }
    else if (act === "leave-reward") leaveReward();
    else if (act === "leave-node") rules.leaveNode(state);
    else if (act === "rest-sleep") { rules.restSleep(state); addLog("休息站睡覺"); meta?.sfx("eat"); sayHero("睡飽了！"); rules.leaveNode(state); }
    else if (act === "rest-train") deckMode = { mode: "upgrade", from: "rest" };
    else if (act === "rest-fuse") deckMode = { mode: "fuse", picks: [] };
    else if (act === "buy-card" || act === "buy-relic" || act === "buy-potion") { if (rules.buyShop(state, act.slice(4), index)) meta?.sfx("click"); }
    else if (act === "shop-remove") deckMode = { mode: "remove", from: "shop" };
    else if (act === "event") {
      const choice = rules.RUN_EVENTS[run.event].choices.find(item => item.id === id);
      if (choice?.choose) deckMode = { mode: choice.choose, from: "event", choice: id };
      else { const result = rules.resolveRunEvent(state, id); if (result) { addLog(`事件：${result.message}`); sayHero(result.message); runTip = result.message; rules.leaveNode(state); meta?.sfx("train"); } }
    } else if (act === "new-run") {
      const graduated = run.graduated;
      state.runNumber += 1;
      resetGame();
      persistGame();
      if (graduated) void meta?.showGraduation();
      return;
    }
    updateAll();
  }

  function ultimateStamp(name) {
    const box = refs.trainingZone.getBoundingClientRect();
    const [x, y] = frameLocal(box.left + box.width / 2, box.top + box.height * .3);
    const stamp = document.createElement("b");
    stamp.className = "grid-stamp learned ult-card";
    stamp.textContent = `大招・${name}`;
    stamp.style.left = `${x}px`;
    stamp.style.top = `${y}px`;
    frame.append(stamp);
    meta?.sfx("crit");
    setTimeout(() => stamp.remove(), 1500);
  }

  function renderEvent() {
    const panel = $("#eventPanel");
    if (!panel) return;
    if (panel.parentElement !== refs.trainingScreen) refs.trainingScreen.append(panel);
    const event = state.pendingEvent ? rules.EVENTS[state.pendingEvent] : null;
    panel.hidden = !event || state.phase !== "training";
    refs.hand.inert = !panel.hidden;
    if (!event) return;
    if (panel.dataset.event === state.pendingEvent) return;
    panel.dataset.event = state.pendingEvent;
    $("#eventTitle").textContent = event.title;
    $("#eventText").textContent = event.text;
    $("#eventChoices").replaceChildren(...event.choices.map(choice => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.choice = choice.id;
      const label = document.createElement("b");
      label.textContent = choice.label;
      const detail = document.createElement("small");
      detail.textContent = choice.detail;
      button.append(label, detail);
      button.addEventListener("click", () => chooseEvent(choice.id));
      return button;
    }));
  }

  function chooseEvent(choiceId) {
    if (!state.pendingEvent) return;
    const archetypeBefore = rules.getArchetype(state.parts)?.id ?? null;
    const eventInfo = rules.EVENTS?.[state.pendingEvent];
    const choiceInfo = eventInfo?.choices?.find?.(choice => choice.id === choiceId);
    addLog(`事件「${eventInfo?.title ?? state.pendingEvent}」：${choiceInfo?.label ?? choiceId}`);
    const result = rules.resolveEvent(state.parts, state.pendingEvent, choiceId);
    state.studyDay = result.studyDay;
    state.pendingEvent = null;
    $("#eventPanel").dataset.event = "";
    meta?.sfx("train");
    const archetype = rules.getArchetype(state.parts);
    if (archetype && archetype.id !== archetypeBefore) heroPreview?.playOnce("victory", 1);
    updateAll();
    sayHero(result.message);
  }

  function formatTime(seconds) {
    return `00:${String(seconds).padStart(2, "0")}`;
  }

  function heroArtMarkup(prefix) {
    return `
      <svg viewBox="0 0 600 610" role="img" aria-label="會依卡牌持續變形的Q版英雄">
        <defs>
          <filter id="${prefix}-shadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="8" dy="9" stdDeviation="0" flood-color="#11172a"/>
          </filter>
        </defs>

        <ellipse class="hm-floor-shadow" cx="300" cy="566" rx="150" ry="25"/>

        <g class="hm-part hm-butt" data-part="butt" filter="url(#${prefix}-shadow)">
          <path class="hm-fill" d="M324 351 C410 332 452 367 447 420 C440 474 379 481 317 444 Z"/>
          <path class="hm-shade" d="M353 372 C399 359 427 380 420 421 C411 449 384 454 351 443 Z"/>
          <text class="hm-glyph" x="391" y="420">—</text>
        </g>

        <g class="hm-part hm-leg" data-part="legs" filter="url(#${prefix}-shadow)">
          <path class="hm-fill" d="M222 403 C209 452 210 508 220 546 L279 546 L286 405 Z"/>
          <path class="hm-shade" d="M215 513 L285 513 L282 555 L201 555 C195 536 201 523 215 513 Z"/>
          <text class="hm-glyph" x="248" y="494">—</text>
        </g>
        <g class="hm-part hm-leg" data-part="legs" filter="url(#${prefix}-shadow)">
          <path class="hm-fill" d="M314 405 L321 546 L380 546 C390 501 391 450 378 402 Z"/>
          <path class="hm-shade" d="M315 513 L385 513 C402 525 405 538 398 555 L318 555 Z"/>
          <text class="hm-glyph" x="350" y="494">—</text>
        </g>

        <g class="hm-part hm-core" data-part="core" filter="url(#${prefix}-shadow)">
          <path class="hm-fill" d="M213 235 C260 206 342 207 388 239 C414 290 410 384 378 425 C329 451 266 450 218 424 C188 371 187 286 213 235 Z"/>
          <path class="hm-shade" d="M215 350 C263 374 337 376 384 350 L380 424 C328 450 268 449 218 424 Z"/>
          <path class="hm-emblem" d="M274 285 L301 251 L326 285 L313 289 L331 330 L271 299 L289 292 Z"/>
          <text class="hm-glyph" x="300" y="374">—</text>
        </g>

        <g aria-hidden="true">
          <path class="hm-suit" d="M220 251 L273 276 L300 255 L329 277 L381 250 L359 301 L300 280 L241 301 Z"/>
          <path class="hm-suit" d="M216 379 C267 396 334 397 383 379 L381 411 C330 429 269 429 218 411 Z"/>
        </g>

        <g class="hm-part hm-arm" data-part="arms" filter="url(#${prefix}-shadow)">
          <path class="hm-fill" d="M218 249 C182 229 151 247 137 280 L101 382 C90 418 126 440 151 412 L210 310 Z"/>
          <circle class="hm-fill" cx="119" cy="406" r="45"/>
          <path class="hm-shade" d="M82 401 C89 371 126 356 153 379 C174 402 157 444 125 451 C96 451 78 432 82 401 Z"/>
          <text class="hm-glyph" x="120" y="416">—</text>
        </g>
        <g class="hm-part hm-arm" data-part="arms" filter="url(#${prefix}-shadow)">
          <path class="hm-fill" d="M382 247 C420 228 449 248 464 281 L500 382 C511 419 473 441 449 411 L391 308 Z"/>
          <circle class="hm-fill" cx="482" cy="406" r="45"/>
          <path class="hm-shade" d="M447 379 C474 356 511 371 518 401 C522 432 504 451 475 451 C443 444 426 402 447 379 Z"/>
          <text class="hm-glyph" x="481" y="416">—</text>
        </g>

        <g class="hm-part hm-head" data-part="head" filter="url(#${prefix}-shadow)">
          <path class="hm-fill" d="M207 143 C170 132 158 171 180 195 C192 207 207 202 216 190 Z"/>
          <path class="hm-fill" d="M392 143 C430 132 441 171 419 195 C407 207 392 202 383 190 Z"/>
          <path class="hm-fill" d="M205 74 C257 30 344 31 394 78 C427 112 419 189 391 222 C349 262 251 262 207 220 C178 186 171 109 205 74 Z"/>
          <path class="hm-hair" d="M193 129 C181 62 234 26 301 30 C373 28 415 70 406 132 C375 119 355 96 339 69 C311 99 285 96 260 77 C245 108 222 126 193 129 Z"/>
          <path class="hm-brow" d="M226 153 C246 139 265 142 277 154 M324 153 C340 140 359 141 374 154"/>
          <ellipse class="hm-eye" cx="253" cy="174" rx="14" ry="18"/>
          <ellipse class="hm-eye" cx="348" cy="174" rx="14" ry="18"/>
          <circle class="hm-eye-shine" cx="258" cy="169" r="4"/>
          <circle class="hm-eye-shine" cx="353" cy="169" r="4"/>
          <path class="hm-nose" d="M301 174 L291 199 L310 201"/>
          <path class="hm-mouth" d="M260 218 C288 241 324 241 348 216 C342 253 318 267 299 267 C278 266 257 251 260 218 Z"/>
          <path class="hm-teeth" d="M265 222 C289 234 322 233 343 220 L337 235 L271 235 Z"/>
          <text class="hm-glyph" x="301" y="119">—</text>
        </g>
      </svg>
    `;
  }

  init();
})();
