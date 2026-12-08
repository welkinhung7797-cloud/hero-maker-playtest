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
  // 髮型由養成決定（rules.getHairStyle），外觀資料裡已經帶著，這裡不再另外指定
  // 開場選的基礎（體型與種族）存在局外層，這裡併進外觀資料
  function getHeroAppearance(parts) {
    const appearance = rules.getHeroAppearance(parts);
    const physique = appearance.physique;
    physique.base = meta?.base() ?? { body: "male", species: "human" };
    // 個人戰衣：戰衣第二階（第 26 張牌）那一刻定型、存進存檔，之後不會每天換色
    const fresh = rules.getCostume(parts, physique.base, physique.route, physique.powers);
    if (parts === state.parts) {
      if (physique.tier >= 2 && !state.costume) state.costume = fresh;
      physique.costume = state.costume ?? fresh;
    } else physique.costume = fresh;
    return appearance;
  }
  globalThis.addEventListener("hero-base-changed", () => updateHeroPreview());
  // 超能的專屬招式：名稱、傷害倍率、附帶效果（slow＝打掉對手的行動值，shield＝給自己護盾）、用哪個部位的動作演出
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
    // 能力零件第二批（2026-12-06）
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
    // 特殊原型（天才路線、實驗室事故）的招式：跟超能一起輪，而且排在最前面
    genius_armor: { name: "全武裝齊射", damage: 1.9, shield: 6, partId: "arms" },
    iron_tyrant: { name: "鐵腕魔導砲", damage: 1.8, slow: 4, partId: "arms" },
    flame_body: { name: "烈焰新星", damage: 1.85, partId: "core" },
    rock_body: { name: "岩石重拳", damage: 1.7, shield: 14, partId: "arms" },
    spider_sense: { name: "危險感應反擊", damage: 1.5, slow: 6, partId: "legs" }
  };
  // 十個怪人各自的弱點（用那個部位的招式打，傷害 ×1.4）與特殊機制：
  // first＝開場搶先出手、regen＝每隔幾拍回血、enrage＝血量過半後變兇、thick＝血特別厚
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
  const MAX_HAND = 10;
  let battleHits = [], shownHp = null;
  const zoneLatch = { on: false, until: 0 };
  let trayHold = null;
  let heroPreview = null;
  let battlePreview = null;
  let previewModule = null;
  const meta = globalThis.HeroMakerMeta ?? null;

  const state = {
    phase: "training",
    turnState: "player",
    day: 1,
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
    // 中途事件：pendingEvent＝還沒選的事件代號；studyDay＝今天閉關研究（出牌全部變頭腦）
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

  // ── 動態（2026-12-08 業主：操作與動態要做到卡牌遊戲標竿的程度，包含指引箭頭）──
  const frame = $("#gameFrame");
  const SVG_NS = "http://www.w3.org/2000/svg";
  let aimSvg = null, flightFrom = null, lastEnergy = null, lastImpact = null, previewDownAt = null;
  const drawMarks = new Map();
  const frameLocal = (x, y) => { const box = frame.getBoundingClientRect(); return [x - box.left, y - box.top]; };
  // position: fixed 在這個畫框裡是相對畫框還是相對視窗，看瀏覽器怎麼處理容器；放一個探針量出原點，兩種都對
  function fixedOrigin() {
    const probe = document.createElement("i");
    probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0";
    refs.hand.append(probe);
    const box = probe.getBoundingClientRect();
    probe.remove();
    return { x: box.left, y: box.top };
  }

  // 瞄準箭頭：從牌的上緣彎到游標，一節一節由小到大，最後一節是箭頭；指到可用部位時變色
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

  // 牌打到部位上：一圈爆點＋每個效果一行數字往上飄
  function spawnImpact(center, card) {
    const [x, y] = frameLocal(center.x, center.y);
    const burst = document.createElement("i");
    burst.className = "impact-burst";
    burst.style.left = `${x}px`;
    burst.style.top = `${y}px`;
    frame.append(burst);
    setTimeout(() => burst.remove(), 520);
    const shown = state.studyDay ? [{ text: `頭腦 +${rules.studyEffect(card.effect).brain}` }] : card.tags;
    shown.forEach((tag, index) => floatText(x, y, tag.text, tag.kind, index));
  }
  // 一行往上飄的字；同時好幾行就一行一行往上排、錯開一點時間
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
  // 某個數字變了：它自己跳一下，旁邊飄出變化量
  function popNumber(element, label, kind) {
    if (!element) return;
    const box = element.getBoundingClientRect();
    const [x, y] = frameLocal(box.left + box.width / 2, box.bottom + frame.clientWidth * .035);
    floatText(x, y, label, kind);
    element.classList.remove("num-pop");
    void element.offsetWidth;
    element.classList.add("num-pop");
  }

  // 提示框跟著那張牌：放在牌的右邊，右邊放不下就放左邊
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

  // 落點框跟著英雄現在的身材與位置走：只在拿著牌的時候，每一格畫面照骨架重排一次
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
      // 英雄站著會呼吸晃動：差不到幾個像素就不動，框才不會跟著抖（也才點得準）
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
    // 落點：蓋在 3D 英雄身上的區塊（雙手左右各一塊），拿著牌的時候才出現。整個區塊都能放，不用瞄準小按鈕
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
      sayHero(`已接回第 ${state.day} 天，繼續安排今天的菜單吧。`);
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
    refs.startBattleButton.addEventListener("click", startBattle);
    refs.continueButton.addEventListener("click", continueAfterBattle);
    refs.hero3DToggle.addEventListener("click", toggleHeroPreview);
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
      if (!state.selectedCardId || event.target.closest(".drop-zone, .hero-3d-toolbar")) return;
      // 轉動英雄（按住拖）放開時也會有 click，位移超過幾個像素就不算點
      if (previewDownAt && Math.hypot(event.clientX - previewDownAt[0], event.clientY - previewDownAt[1]) > 6) return;
      const zone = nearestValidZone(event.clientX, event.clientY, CARD_BY_ID[state.selectedCardId]);
      if (zone) void chooseTarget(zone.dataset.part, zone);
    });
    // Esc 平常是開選單；手上選著牌的時候先取消選牌，不開選單（所以搶在最前面攔下來）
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

  // 這一輪的紀錄：每一筆是一句話（第幾天做了什麼），給「紀錄與解鎖」畫面看；跟著存檔走
  function addLog(text) {
    state.log = [...(state.log ?? []), `第 ${state.day} 天｜${text}`.slice(0, 190)].slice(-400);
  }
  globalThis.HeroMakerLog = () => [...(state.log ?? [])];

  function resetGame() {
    state.log = [];
    state.battleToken += 1;
    cancelPointerCardDrag();
    $$(".card-flyer, .morph-particle").forEach(node => node.remove());
    state.phase = "training";
    state.turnState = "player";
    state.day = 1;
    state.wins = 0;
    state.losses = 0;
    state.assistantTurn = 1;
    state.maxEnergy = 3;
    state.energy = state.maxEnergy;
    state.load = 0;
    state.risk = 0;
    state.brace = 0;
    state.hit = 0;
    state.morale = MAX_SPIRIT;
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
    state.parts = createFreshParts();   // 牌組看頭腦決定要不要放研究牌，所以先清身體再抽
    state.drawPile = buildDeck();
    state.discard = [];
    state.fatigue = 0;
    state.burnedCount = 0;
    state.mulliganAvailable = true;
    state.playedCount = 0;
    state.busy = false;
    state.battle = null;
    state.parts = createFreshParts();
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
    drawToFive();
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

  function drawCard({ allowFatigue = true } = {}) {
    if (!state.drawPile.length) {
      if (!allowFatigue) return { empty: true };
      state.fatigue += 1;
      state.morale = clamp(state.morale - state.fatigue, 0, MAX_SPIRIT);
      popNumber($("#spiritText"), `牌庫空了 精神 -${state.fatigue}`, "bad");
      return { fatigue: state.fatigue };
    }

    const nextCard = state.drawPile.shift();
    if (state.hand.length >= MAX_HAND) {
      state.discard.push(nextCard);
      state.burnedCount += 1;
      return { burned: nextCard };
    }

    state.hand.push(nextCard);
    return { drawn: nextCard };
  }

  function drawToFive() {
    while (state.hand.length < 5 && state.drawPile.length) {
      drawCard({ allowFatigue: false });
    }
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
    if (card.cost > state.energy) return "能量不足";
    if (!getValidTargets(card).length) return card.conditionText;
    return "";
  }

  async function chooseTarget(partId, partElement) {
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
    await playCard(card, partId, cardButton, partElement);
  }

  async function playCard(card, partId, cardButton, partElement) {
    if (!state.hand.includes(card.id) || getCardLockReason(card) || !getValidTargets(card).includes(partId)) return;
    const token = state.battleToken;
    state.busy = true;
    state.turnState = "resolving";
    state.mulliganAvailable = false;
    $$(".menu-card", refs.hand).forEach(button => { button.disabled = true; });
    refs.endTurnButton.disabled = true;
    await animateCardFlight(card, cardButton, partElement);
    if (token !== state.battleToken) return;

    const handIndex = state.hand.indexOf(card.id);
    if (handIndex >= 0) state.hand.splice(handIndex, 1);
    state.discard.push(card.id);
    state.playedCount += 1;
    const hairBefore = rules.getHairStyle(state.parts);
    const powerIdsBefore = rules.getPowers(state.parts).map(power => power.id);
    const archetypeBefore = rules.getArchetype(state.parts)?.id ?? null;
    // 能量、套餐盤、課表進度、撐住、精神、身體變化都在規則檔結算（閉關研究那天牌的效果換算成頭腦）
    const trayBefore = state.combo.slice();
    const outcome = rules.playTrainingCard(state, card, partId);
    if (outcome.completes) {
      trayHold = { items: [...trayBefore, { role: "收尾", cardId: card.id }], until: performance.now() + 1200 };
      setTimeout(renderTray, 1250);
    }
    state.comboName = outcome.completes ? "套餐完成" : outcome.order === "wrong" ? "順序不對" : "套餐進行中";
    const shoutResult = applySpiritShout(card);
    for (let index = 0; index < outcome.draws; index += 1) drawCard();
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
    addLog(`${card.name} → ${PARTS[partId].name}（課表 +${outcome.progress}${outcome.completes ? "，套餐完成" : ""}）${hairNews ? `　★ ${hairNews}` : ""}`);
    showOutcome(outcome);
    sayHero(hairNews || (outcome.completes ? "一整套吃完了！精神都回來了，再來一套吧！"
      : outcome.order === "wrong" ? "欸，這道菜是不是上錯順序了？"
      : outcome.fit === "hate" ? "這台機器好像不吃這一套……" : shoutResult.message ? `${card.reaction} ${shoutResult.message}` : card.reaction));
    state.busy = false;
    const trainingResult = resolveTrainingTerminalState();
    if (!trainingResult) state.turnState = "player";
    updateAll();

    if (trainingResult === "success") {
      await wait(320);
      if (token !== state.battleToken || state.phase !== "training") return;
      sayHero("課表全部練完了！助手，可以送我去出戰了！");
    } else if (trainingResult === "failure") {
      await wait(320);
      if (token !== state.battleToken || state.phase !== "training") return;
      sayHero("精神歸零了……今天練不下去。只能帶著傷去出戰了，血量會剩六成。");
    } else if (state.energy === 0) {
      await wait(500);
      if (token !== state.battleToken || state.phase !== "training") return;
      sayHero("助手能量用完了。先結束這一回合，下一回合再抽新的菜單！");
    }
  }

  function applySpiritShout(card) {
    const shout = card.spiritShout;
    if (!shout) return { message: "" };
    const messages = [shout.text];

    if (shout.energy) {
      state.energy = clamp(state.energy + shout.energy, 0, state.maxEnergy);
    }
    if (shout.spirit) {
      state.morale = clamp(state.morale + shout.spirit, 0, MAX_SPIRIT);
      popNumber($("#spiritText"), `精神 +${shout.spirit}`, "heal");
    }
    for (let index = 0; index < (shout.draw || 0); index += 1) {
      const drawResult = drawCard();
      if (drawResult.burned) messages.push(`手牌已滿，「${CARD_BY_ID[drawResult.burned].name}」被燒掉！`);
      if (drawResult.fatigue) messages.push(`牌庫已空，疲勞造成 ${drawResult.fatigue} 點精神傷害！`);
    }
    return { message: messages.join(" ") };
  }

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
    flyer.className = "menu-card card-drag-ghost flying";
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

  function refreshHand() {
    if (
      state.busy ||
      state.phase !== "training" ||
      state.turnState !== "player" ||
      state.trainingResolved ||
      !state.mulliganAvailable ||
      state.playedCount > 0 ||
      state.assistantTurn > 1
    ) {
      sayHero("起手調度已經結束；現在抽到的牌要自己規劃。");
      return;
    }

    const returnedCards = [...state.hand];
    state.hand = [];
    state.selectedCardId = null;
    state.previewCardId = null;
    drawToFive();
    state.drawPile = shuffle([...state.drawPile, ...returnedCards]);
    state.mulliganAvailable = false;
    sayHero("起手全部換掉！這五張不會立刻又抽回來。");
    updateAll();
  }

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

    const draws = Array.from({ length: rules.TRAIN.DRAW }, () => drawCard());
    const drawResult = draws.find(item => item.fatigue) ?? draws[0];
    const afterDrawResult = resolveTrainingTerminalState();
    if (afterDrawResult === "failure") {
      hideTurnBanner();
      refs.opponentActionLabel.textContent = `疲勞 ${drawResult.fatigue} 點`;
      state.busy = false;
      updateAll();
      sayHero(`牌庫空了！疲勞造成 ${drawResult.fatigue} 點精神傷害，我倒下了……`);
      return;
    }

    const drawnCount = draws.filter(item => item.drawn).length;
    const drawLine = drawResult.fatigue ? `牌庫已空，疲勞 ${drawResult.fatigue}`
      : draws.some(item => item.burned) ? "手牌滿了，多的牌直接丟掉" : `抽 ${drawnCount} 張牌`;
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

    const upcoming = rules.machineIntent(state.day, state.assistantTurn);
    sayHero(upcoming.big ? `助手，下一招是「${upcoming.name}」，看起來很痛，要先準備一下嗎？`
      : spiritLoss === 0 ? "剛剛那一下完全沒感覺！繼續吧！" : `呼……「${enemyIntent.name}」扣了我 ${spiritLoss} 點精神。下一道菜是什麼？`);
  }

  function getOpponentIntent(turn = state.assistantTurn) {
    const intent = rules.machineIntent(state.day, turn);
    return { ...intent, targetName: PARTS[intent.partId].name };
  }

  // 出一張牌之後，數字從各自的位置飄出來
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
  // 套餐盤：三格照順序填，配菜另外記；下一道該上什麼會亮起來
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
    }).join("") + `<span class="tray-side ${sides ? "on" : ""}" title="套餐進行中才能加配菜，每道配菜讓收尾再多 0.15 倍（最多兩道）">配菜 ${sides}</span>`
      + `<strong title="照 1 → 2 → 3 的順序上菜，上到收尾就算吃完一整套：這張收尾的課表進度乘 ${finish.toFixed(2)}、精神 +${rules.TRAIN.FINISH_SPIRIT}、多抽 ${rules.TRAIN.FINISH_DRAW} 張">吃完 ×${finish.toFixed(2)}</strong>`;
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
    if (state.load >= 100) {
      state.trainingResolved = true;
      state.trainingOutcome = "success";
      state.turnState = "result";
      state.combo = [];
      state.comboName = "今日訓練完成";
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
    $("#runRecord").textContent = `第 ${state.runNumber} 輪 · ${state.wins} 勝 ${state.losses} 敗 · 最佳 ${state.bestWins} 勝`;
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
      state.turnState === "opponent" ? "" : `下一回合抽 ${rules.TRAIN.DRAW} 張、能量回滿`;
    refs.startBattleButton.hidden = !state.trainingResolved;
    refs.startBattleButton.disabled = state.busy || !state.trainingResolved;
    refs.startBattleButton.classList.toggle("ready", state.trainingResolved);
    refs.startBattleButton.querySelector("span").textContent =
      state.trainingOutcome === "failure" ? "帶傷出戰" : "出戰";
    refs.startBattleButton.querySelector("small").textContent =
      state.trainingOutcome === "failure" ? "精神耗盡，這場會比較難打" : "今天的訓練完成了";
    updateOpponentIntent();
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
    const machine = rules.machineForDay(state.day), incoming = rules.trainingIncoming(state);
    const next = rules.machineIntent(state.day, state.assistantTurn + 1);
    refs.opponentIntentName.textContent = incoming.intent.name;
    refs.opponentIntentText.textContent = `精神 -${incoming.total}`;
    $("#machineName").textContent = machine.name;
    $("#machineStory").textContent = machine.story;
    $("#machinePanel").classList.toggle("open", state.playedCount === 0 && state.assistantTurn === 1);
    $("#machineMove").textContent = `${incoming.intent.big ? "大招 " : ""}${incoming.intent.name}`;
    $("#incomingNumber").textContent = incoming.total > 0 ? `-${incoming.total}` : "擋住";
    $("#machineIntent").classList.toggle("big", incoming.intent.big);
    $("#machineIntent").classList.toggle("safe", incoming.total === 0);
    $("#incomingDetail").textContent = [incoming.hit || incoming.brace ? `出招 ${incoming.base}` : "", incoming.hit ? `出的牌多扣 +${incoming.hit}` : "", incoming.brace ? `撐住 -${incoming.brace}` : ""].filter(Boolean).join("　");
    $("#machineNext").textContent = `下一回合　${next.name}　精神 -${next.damage}${next.big ? "　大招" : ""}`;
    $("#machineNext").classList.toggle("big", next.big);
    if (state.trainingResolved) {
      // 練完（或精神歸零）之後機器停下來，不再顯示會扣多少
      $("#machineMove").textContent = state.trainingOutcome === "failure" ? "精神歸零" : "今天練完了";
      $("#incomingNumber").textContent = state.trainingOutcome === "failure" ? "失敗" : "完成";
      $("#incomingDetail").textContent = "";
      $("#machineNext").textContent = state.trainingOutcome === "failure" ? "帶傷出戰：這場血量只剩六成" : "按右下的「出戰」";
      $("#machineNext").classList.remove("big");
      $("#machineIntent").classList.remove("big");
      $("#machineIntent").classList.add("safe");
    }
    $("#machineFit").innerHTML = `<span class="fit tone-${toneOf(machine.likes)}"><b>適合</b>${machine.likes}</span>`
      + (machine.hates ? `<span class="fit hate tone-${toneOf(machine.hates)}"><b>不適合</b>${machine.hates}</span>` : "");
    $("#courseFill").style.width = `${clamp(state.load, 0, 100)}%`;
    $("#courseText").textContent = `${Math.round(state.load)} / 100`;
    const foe = enemyForDay(state.day);
    $("#machineFoe").textContent = `練完要打：${foe.name}｜${foe.trait.text.split("｜")[0]}`;
    $("#spiritFill").style.width = `${state.morale / MAX_SPIRIT * 100}%`;
    $("#spiritGhost").style.width = `${state.morale / MAX_SPIRIT * 100}%`;
    $("#spiritText").textContent = `${state.morale} / ${MAX_SPIRIT}`;
    $("#braceBadge").textContent = `撐住 ${state.brace || 0}`;
    $("#braceBadge").classList.toggle("on", Boolean(state.brace));
    renderTray();
  }

  function renderHand() {
    const handCount = state.hand.length;
    const handWidth = 51;
    const overlap = handCount <= 5
      ? -.36
      : Math.max(-6.8, (handWidth - 11.2 * handCount) / Math.max(1, handCount - 1));
    refs.hand.style.setProperty("--hand-overlap", `${overlap}cqw`);
    refs.hand.innerHTML = state.hand.map((cardId, index) => {
      const card = CARD_BY_ID[cardId];
      const lockReason = getCardLockReason(card);
      const isSelected = state.selectedCardId === card.id;
      const view = rules.previewTrainingCard(card, state.combo, state.day);
      const roleMark = { 前菜: "1", 主菜: "2", 收尾: "3", 配菜: "＋" }[card.recipeRole] ?? "";
      const swing = view.order === "wrong" || view.fit === "hate" ? "down" : view.completes || view.fit === "like" || view.multiplier > 1 ? "up" : "";
      const wipes = view.order === "restart" && state.combo.length > 1;
      const kitLine = [wipes ? "會清掉排到一半的套餐" : "", view.brace ? `撐住 ${view.brace}` : "", view.heal ? `精神 +${view.heal}` : "", view.hit ? `多扣 ${view.hit}` : ""].filter(Boolean).join("・");
      const centerOffset = index - (handCount - 1) / 2;
      const fanRotate = centerOffset * (handCount <= 5 ? 4 : 2.3);
      const fanY = Math.abs(centerOffset) * (handCount <= 5 ? .52 : .28);
      return `
        <button
          class="menu-card tone-${view.tone} ${isSelected ? "selected" : ""} ${lockReason ? "locked" : ""} ${view.fit ? `fit-${view.fit}` : ""} ${view.order === "wrong" ? "off-order" : ""} ${wipes ? "wipes" : ""}"
          type="button"
          data-card-id="${card.id}"
          style="--card-accent:${card.accent};--fan-rotate:${fanRotate}deg;--fan-y:${fanY}cqw"
          draggable="false"
          ${state.busy || state.turnState !== "player" || state.trainingResolved ? "disabled" : ""}
          aria-disabled="${Boolean(lockReason || state.busy || state.turnState !== "player" || state.trainingResolved)}"
          aria-label="${card.name}，消耗 ${card.cost} 能量"
        >
          <span class="kc-art" aria-hidden="true">
            <i class="kc-rays"></i>
            <b class="kc-glyph">${getCardArtGlyph(card)}</b>
            <img class="kc-pic" src="assets/cards/${card.id}.webp" alt="" loading="eager" draggable="false" onerror="this.remove()">
            <em class="kc-group">${card.group}</em>
          </span>
          <span class="kc-cost" aria-hidden="true">${card.cost}</span>
          <span class="kc-role" aria-hidden="true"><b>${roleMark}</b>${card.recipeRole}</span>
          ${view.fit ? `<span class="kc-fit">${view.fit === "like" ? "適合" : "不適合"}</span>` : ""}
          <span class="kc-title"><h3>${card.name}</h3></span>
          <div class="kc-plan"><b class="${swing}">課表 +${view.progress}</b>${kitLine ? `<span>${kitLine}</span>` : ""}</div>
          <div class="kc-tags">
            ${faceTags(card).slice(0, 2).map(tag => `<span class="${tag.kind || ""}">${tag.text}</span>`).join("")}
          </div>
          <span class="kc-foot"><b>${card.group}</b><i>${targetLabel(card.targets)}</i></span>
          ${lockReason ? `<span class="card-lock-reason">${lockReason}</span>` : ""}
        </button>
      `;
    }).join("");

    // 畫面常常連續重畫兩三次，所以記下每張新牌「什麼時候開始飛」，重畫時接著原本的進度飛，不會重頭或被切掉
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
      // 只留一條拖曳路徑（pointer）；瀏覽器原生拖曳一律擋掉，不然會搶走 pointer 事件、只剩瀏覽器自己的殘影
      button.addEventListener("dragstart", event => event.preventDefault());
      button.addEventListener("pointerdown", event => beginPointerCardDrag(event, button));
      button.addEventListener("pointermove", event => movePointerCardDrag(event, button));
      button.addEventListener("pointerup", event => finishPointerCardDrag(event, button));
      button.addEventListener("pointercancel", () => cancelPointerCardDrag());
    });
  }

  // 卡面只放最重要的兩個效果（屬性優先，再來是加成）；扣分、負荷、訓練量、風險、喊話都收到左邊的說明欄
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
      // 拖的就是那張牌本身（縮小一點跟著游標），不是一塊文字
      const box = button.getBoundingClientRect();
      const ghost = button.cloneNode(true);
      ghost.removeAttribute("data-card-id");
      ghost.className = "menu-card card-drag-ghost";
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
    // 游標在英雄那一格時，最近的可用部位先亮起來：放手就是給它
    const near = nearestValidZone(event.clientX, event.clientY, CARD_BY_ID[drag.cardId]);
    $$(".drop-zone", refs.hero3DTargets).forEach(zone => zone.classList.toggle("drop-hover", zone === near));
    if (aiming) drawAimArrow(x, y - drag.height * .46, event.clientX, event.clientY, near);
    else hideAimArrow();
    // 瞄準的時候把說明框收起來，不擋英雄和提示
    $(".ux-detail").classList.toggle("aim-hide", aiming);
    if (!aiming) placeDetail(drag.ghost);
  }

  // 放手的位置對應到哪個部位：直接壓在可用區塊上就用它；否則只要在英雄檢視區裡，就給最近的可用部位
  function nearestValidZone(x, y, card) {
    if (!card) return null;
    const valid = getValidTargets(card);
    const zones = $$(".drop-zone", refs.hero3DTargets).filter(zone => valid.includes(zone.dataset.part));
    if (!zones.length) return null;
    // 只認英雄那一格：放回手牌區、放到兩邊欄位都算「不出了」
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
    const partElement = nearestValidZone(event.clientX, event.clientY, card);
    const partId = partElement?.dataset.part;

    if (drag.pointer) { drag.pointer = { x: event.clientX, y: event.clientY }; paintPointerCardDrag(drag); }
    flightFrom = partId && drag.at ? { ...drag.at } : null;
    cleanupPointerCardDrag(button);
    if (partId) {
      state.selectedCardId = card.id;
      void chooseTarget(partId, partElement);
    } else {
      sayHero("拖到英雄身上才算出牌，牌先放回手上。");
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
    // 說明欄：滑過、選起來、拖著的那張牌都會顯示完整內容；卡面上只留兩個重點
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
      const view = rules.previewTrainingCard(card, state.combo, state.day);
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

  // 下一步提示：一次只講一件事
  function updateHint() {
    const hint = $("#uxHint");
    if (!hint) return;
    const cardId = state.selectedCardId || state.draggingCardId;
    const card = cardId ? CARD_BY_ID[cardId] : null;
    const playable = state.hand.some(id => !getCardLockReason(CARD_BY_ID[id]));
    const text = state.pendingEvent ? "先決定下面的事件要怎麼處理"
      : state.trainingResolved ? "今天練完了，按右邊的「出戰」"
      : state.turnState !== "player" ? "機器出招中…"
      : card ? `把「${card.name}」放到發亮的部位`
      : !playable ? "沒有能出的牌了，按右邊的「結束回合」"
      : state.studyDay ? "閉關研究中：今天出的牌全部變成頭腦"
      : state.playedCount === 0 && state.day === 1 ? "照 1 → 2 → 3 的順序把牌拖到英雄身上，排出一套套餐"
      : rules.trainingIncoming(state).intent.big && rules.trainingIncoming(state).total >= 6 ? "這回合是大招：出黃牌或白牌可以撐住"
      : "繼續出牌，或按「結束回合」";
    hint.textContent = text;
    hint.classList.toggle("act", Boolean(card) || state.trainingResolved || !playable);
    // 該按哪顆按鈕，那顆就跳、旁邊出一個指過去的箭頭
    const myTurn = state.turnState === "player" && !state.pendingEvent && !state.busy;
    refs.endTurnButton.classList.toggle("nudge", myTurn && !state.trainingResolved && !playable);
    refs.startBattleButton.classList.toggle("nudge", state.trainingResolved);
  }

  function updateTargetHighlights() {
    const cardId = state.selectedCardId || state.draggingCardId || state.previewCardId;
    const card = cardId ? CARD_BY_ID[cardId] : null;
    const validTargets = card && !getCardLockReason(card) ? getValidTargets(card) : [];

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
    // 成長提示：離成立最近的髮型與超能各一個，附進度條，玩家才知道往哪養會長出什麼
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
    // 特殊原型（天才裝甲、岩石之軀…）放在名字最前面：頂部名牌、戰鬥血條、畢業名人堂都看得到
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
      heroHp: state.trainingOutcome === "failure" ? Math.round(heroStats.maxHp * .6) : heroStats.maxHp,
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
    // 開場各講一句就收起來，打起來之後畫面只留招式名牌和飄出來的數字
    setTimeout(() => { if (token === state.battleToken && !state.battle?.finished) refs.battleScreen.classList.add("quiet"); }, 2400);
    refs.heroBattleSpeech.textContent =
      state.trainingOutcome === "failure" ? "我還站得住……大概吧！" : "交給我吧，助手！";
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

  // 怪人跟英雄用同一套身體系統，越後面的天數部位越誇張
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
    refs.battleRoundLabel.textContent = `第 ${state.day} 天`;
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
    // 吃出來的肚子＝血厚但跑不動；練出來的肌肉＝打得痛
    const physique = rules.getPowerPhysique(state.parts);
    const diet = rules.getDiet(state.parts);
    const perks = meta?.perks() ?? { hp: 0, power: 0 };
    const maxHp = Math.round(72 + profile.totalGuard * 3 + totalSize * 4 + diet.fat * 5 + perks.hp + (physique.archetype === "rock_body" ? 40 : 0));
    // 戰衣定型後的路線加成：美漫重裝打得更重，學院機動出手更快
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
          effect: item.effect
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
    // 十天十個不同的怪人：數值仍照上面三種體質輪替，名字、台詞、招式每天不同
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
    // 每畢業一輪，怪人整體變強一點，讓事務所等級的加成有對手
    const loop = meta?.difficulty(state.runNumber) ?? 1;
    return {
      ...base,
      name: base.name,
      // 2026-12-01 加了超能招式與弱點加成後，機器人打法連兩輪十戰全勝，所以血 1.5→1.8、攻擊 1.45→1.6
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
    // 速度決定「誰出手比較多」，不決定節拍快慢：兩邊每拍合計 12 點行動值，慢的一方至少拿 25%
    const share = clamp(battle.hero.speed / (battle.hero.speed + battle.enemy.speed), .25, .75);
    battle.heroGauge += 12 * share;
    battle.enemyGauge += 12 * (1 - share);
    refs.battleTimer.textContent = formatTime(Math.floor(battle.tick * .52));

    // Resolve every earned action so a fast hero cannot starve the enemy's turn.
    // 一拍只出一招，讓每一下出拳都看得到；速度快的一方會連續拿到出手權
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
    // 頭腦：看穿對手的破綻，暴擊率跟著上去（天才路線放棄練身體，要有回報）
    const brain = rules.brainOf(state.parts);
    const critical = Math.random() < clamp((battle.hero.speed - 6) * .018 + brain * .004, .05, .4);
    if (critical) damage *= 1.55;
    // 超能招式：每第三次出手換成超能的專屬招，傷害更高並帶一個各自的效果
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
    // 打中怪人的弱點部位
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
    // 怪人的特殊機制：血量過半後變兇；會補血的每四拍回 5%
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

  // ── 戰鬥的畫面回饋：數字等出招碰到的那一格才飄出來，血條同一格才掉 ──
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
    // 沒有 3D 場景，或分頁被蓋住動畫停了：不等命中通知，直接顯示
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
    // 還有招式在半路上：血條先停在上一次命中的數字，碰到的那一格才掉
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
    addLog(`實戰 對 ${battle.enemy.name}：${victory ? "勝利" : "落敗"}`);
    state.bestWins = Math.max(state.bestWins, state.wins);
    battlePreview?.finish(victory);
    meta?.sfx(victory ? "win" : "lose");
    battleHits.splice(0).slice(-1).forEach(hit => battleFloat(hit.target, hit.label, hit.kind));
    updateBattleHud();
    refs.battleScreen.classList.remove("quiet");
    refs.heroBattleSpeech.textContent = victory ? "贏了！助手的菜單有效！" : "下次……換一份菜單……";
    refs.enemyBattleSpeech.textContent = victory ? "這不合公司規定……" : "明天記得準時來加班！";
    setActionCallout(victory ? "打贏了！" : "被打倒了", `${battle.enemy.name}${victory ? " 倒下" : " 還站著"}`);
    if (state.day === 10) meta?.graduate({ name: getHeroProfile().name, wins: state.wins, losses: state.losses,
      runNumber: state.runNumber, appearance: getHeroAppearance(state.parts), parts: state.parts });
    $("#runRecord").textContent = `第 ${state.runNumber} 輪 · ${state.wins} 勝 ${state.losses} 敗 · 最佳 ${state.bestWins} 勝`;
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
    refs.resultTitle.textContent = state.day === 10 ? "十日養成完成！" : victory ? "勝利！" : "這次輸了！";
    refs.resultSummary.textContent = victory
      ? `第 ${state.day} 天實戰完成，英雄正在等你的下一份菜單。`
      : "怪人暫時獲勝，但英雄保留所有養成結果，可以繼續調整菜單。";
    if (state.day === 10) refs.resultSummary.textContent =
      `你養成了「${getHeroProfile().name}」，十場實戰取得 ${state.wins} 勝 ${state.losses} 敗。下一輪會從新英雄和新牌組開始。`;
    $("#resultRunRecord").textContent = `第 ${state.runNumber} 輪 · ${state.wins} 勝 ${state.losses} 敗 · 最佳紀錄 ${state.bestWins} 勝`;
    refs.resultDamage.textContent = battle.damage;
    refs.resultTaken.textContent = battle.taken;
    refs.resultSkill.textContent = battle.lastSkill;
    refs.continueButton.textContent = state.day < 10 ? "進入下一個訓練日" : "開始下一輪養成";
    refs.resultOverlay.hidden = false;
    refs.continueButton.focus();
  }

  function continueAfterBattle() {
    if (state.phase !== "battle" || !state.battle?.finished || refs.resultOverlay.hidden) return;
    state.battleToken += 1;
    if (state.day >= 10) {
      state.runNumber += 1;
      resetGame();
      persistGame();
      void meta?.showGraduation();
      return;
    }

    const lostLast = state.battle?.victory === false;
    state.day += 1;
    state.studyDay = false;
    // 中途事件：每天開始前擲一次（規則在 rules.rollEvent，模擬器用同一支）
    state.pendingEvent = rules.rollEvent({ parts: state.parts, day: state.day, lostLast });
    state.assistantTurn = 1;
    state.maxEnergy = 3;
    state.energy = state.maxEnergy;
    state.load = 0;
    state.risk = 0;
    state.brace = 0;
    state.hit = 0;
    state.morale = MAX_SPIRIT;
    state.trainingResolved = false;
    state.trainingOutcome = null;
    state.combo = [];
    state.comboName = "等待前菜";
    state.comboMultiplier = 1;
    state.phase = "training";
    state.turnState = "player";
    state.busy = false;
    state.battle = null;
    state.selectedCardId = null;
    state.previewCardId = null;
    state.draggingCardId = null;
    cancelPointerCardDrag();
    setHeroPreviewBaseline(false);
    battlePreview?.setPose("idle");
    state.hand = [];
    state.drawPile = buildDeck();
    state.discard = [];
    state.fatigue = 0;
    state.burnedCount = 0;
    state.mulliganAvailable = true;
    state.playedCount = 0;
    Object.values(state.parts).forEach(part => {
      part.strain = clamp(part.strain - 1, 0, 6);
    });
    drawToFive();
    refs.resultOverlay.hidden = true;
    hideTurnBanner();
    refs.trainingOpponent.classList.remove("acting");
    refs.opponentIntentPanel.classList.remove("enemy-turn");
    refs.opponentActionLabel.textContent = "正在觀察你的菜單";
    refs.battleScreen.hidden = true;
    refs.trainingScreen.hidden = false;
    updateAll();
    sayHero(state.pendingEvent ? `第 ${state.day} 天……等等，出事了！` : `第 ${state.day} 天！昨天的負荷恢復了一點，今天菜單是什麼？`);
  }

  // 中途事件面板：蓋在手牌區（檢視區下緣），選完才能出牌
  function renderEvent() {
    const panel = $("#eventPanel");
    if (!panel) return;
    if (panel.parentElement !== refs.trainingScreen) refs.trainingScreen.append(panel);
    const event = state.pendingEvent ? rules.EVENTS[state.pendingEvent] : null;
    panel.hidden = !event || state.phase !== "training";
    // 事件還沒選：整個手牌區不能點（不然卡牌浮起來會擋到選項）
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
