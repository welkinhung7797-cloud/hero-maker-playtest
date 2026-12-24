// 主程式：一輪養成的流程（選新人→地圖→訓練／特訓／劇情→成長→結局）和訓練對決畫面。
// 規則在 engine、劇本在 story；對決時先算完，再把 engine 吐出來的事件一個一個演出來。
(() => {
  "use strict";
  const engine = globalThis.HeroMakerEngine, rules = globalThis.HeroMakerRules, store = globalThis.HeroMakerSave, meta = globalThis.HeroMakerMeta, cardFx = globalThis.HeroMakerCardFx, story = globalThis.HeroMakerStory, { icon, potion: potionIcon } = globalThis.HeroMakerIcons;
  const lessons = globalThis.HeroMakerLesson, { SCHOOLS, RELICS, POTIONS, POWERS, FOES, ACTS, GROWTH, FORMS, KEYWORDS, card } = engine, { CAST, SCENES, DRILLS, GRIT, EVENTS } = story;
  const $ = selector => document.querySelector(selector);
  const frame = $("#gameFrame"), battleBox = $("#hmBattle"), screenBox = $("#hmScreen"), sheetBox = $("#hmSheet"), topBar = $("#hmTop"), tipBox = $("#hmTip"), handBox = $("#hmHand");
  const pick = list => list[Math.floor(Math.random() * list.length)], between = (low, high) => low + Math.floor(Math.random() * (high - low + 1));
  const shuffled = list => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sfx = (name, step = 0) => meta?.sfx(name, step);
  const has = id => run.relics.includes(id), slots = () => has("bag") ? 5 : 3, KINDS = Object.keys(GROWTH), GROW_MAX = 12;

  // ── 一輪 ──
  let run = null, log = [];
  globalThis.HeroMakerLog = () => log;
  const floorOf = () => (run.act - 1) * 16 + (run.at ? nodeOf(run.at).row + 1 : 0);
  const note = text => { log.push(`第 ${floorOf()} 層｜${text}`); if (log.length > 200) log.shift(); };
  const save = () => { if (run) store.save(run); };
  // 難度：畢業一次開一級，前面的規則會一直疊上去
  const HEATS = ["一般", "菁英的生命 +15%", "對手的傷害 +10%", "開場失去 10 點生命", "魔王之後只回復 60% 的生命", "魔王的生命 +15%"], HEAT_KEY = "hero-maker-heat";
  const topHeat = () => { try { return Math.min(HEATS.length - 1, Math.max(0, Number(globalThis.HeroMakerStore.getItem(HEAT_KEY)) || 0)); } catch { return 0; } };
  const nodeOf = id => run.map.nodes.find(node => node.id === id), openNodes = () => run.at ? nodeOf(run.at).next : run.map.nodes.filter(node => node.row === 0).map(node => node.id);
  const newBoss = act => Math.floor(Math.random() * ACTS[act - 1].boss.length);
  function newRun(runNumber = 1) {
    const max = 80 + (meta?.perks().hp ?? 0);
    run = { v: 5, runNumber, screen: "dream", dream: null, stage: 0, act: 1, map: engine.buildMap(), at: null, visited: [], school: null, deck: [], relics: [], potions: [], hp: max, max, gold: 99, grow: Object.fromEntries(KINDS.map(key => [key, 0])),
      parts: rules.createFreshParts(), costume: null, purge: 75, wins: 0, elites: 0, bosses: 0, best: 0, tough: 0, told: [], flags: [], met: [], fed: [], breaks: [], boss: newBoss(1), heat: 0, pity: -5, sip: 40, easy: 0,
      battle: null, fight: null, loot: null, event: null, drill: null, shop: null, picks: null, scene: null, ending: null };
    log = [];
  }
  function heroLook() {
    const look = rules.getHeroAppearance(run.parts), physique = look.physique;
    physique.base = meta?.base() ?? { body: "male", species: "human" };
    const fresh = rules.getCostume(run.parts, physique.base, physique.route, physique.powers);
    if (physique.tier >= 2 && !run.costume) run.costume = fresh;
    physique.costume = run.costume ?? fresh;
    Object.assign(physique, { form: run.dream ?? "none", stage: run.stage ?? 0, grow: { ...run.grow } });
    return look;
  }
  const lookAs = (form, stage, plain) => { const look = heroLook(); Object.assign(look.physique, { form, stage }, plain ? { grow: {} } : {}); return look; };
  // 出過的牌會留在身體上：每場每種牌算一次
  function feed(id) {
    const base = card(id).base;
    if (run.fed.includes(base)) return;
    const old = rules.CARD_BY_ID[card(id).art ?? base] ?? (card(id).cover === "muscle" ? rules.CARD_BY_ID.iron_spinach : null);
    if (!old?.effect) return;
    run.fed.push(base);
    if (run.fed.length % 2) return;                              // 一輪比以前長，身體改變放慢一半
    const part = run.parts[old.targets[(run.fed.length + run.wins) % old.targets.length]];
    rules.applyCardEffect(part, { ...old.effect, strain: 0 });
    rules.trackDiet(part, old);
  }
  // 成長直接長在身上：力氣長手臂、速度長腿、體格長肚子和背、腦袋長頭、魅力變柔軟
  const BODY = { pow: ["arms", { power: 1.6, size: .3 }, "tone"], spd: ["legs", { speed: 1.6, length: .22 }, "tone"], vit: ["core", { guard: 1.6, size: .3 }, "fat"], wit: ["head", { brain: 2, size: .22 }], cha: ["butt", { elasticity: .4, speed: .8 }] };
  function gainGrow(key, n) {
    const old = run.grow[key], now = run.grow[key] = Math.min(GROW_MAX, old + n), [part, effect, track] = BODY[key], mark = run.breaks.length;
    for (let i = old; i < now; i++) { rules.applyCardEffect(run.parts[part], effect); if (track) run.parts[part][track] = (run.parts[part][track] ?? 0) + .5; }
    for (const [step] of GROWTH[key].steps) if (old < step && now >= step) { run.breaks.push([key, step]); if (key === "vit" && step === 3) { run.max += 12; run.hp += 12; } note(`${GROWTH[key].name}突破 ${step}`); }
    while (run.dream && run.stage < engine.stageOf(run.dream, run.grow, run.bosses)) { run.stage += 1; const next = FORMS[run.dream].stages[run.stage]; if (next.card) run.deck.push(next.card); run.breaks.splice(mark, 0, ["morph", run.stage]); note(`變身：${next.name}`); }
    return now - old;
  }
  const gainGold = n => { const got = n > 0 && has("broke") ? 0 : n; run.gold = Math.max(0, run.gold + got); return got; };
  const heal = n => { const got = Math.min(run.max - run.hp, Math.round(n)); run.hp += got; return got; };

  // ── 角色頭像：第一次用到才拍，拍好就留著 ──
  const busts = new Map(), lineup = [];
  let artRoom = null, shooting = false;
  const castLook = id => { const look = rules.getHeroAppearance(rules.createFreshParts()); Object.assign(look.physique, { form: "none", stage: 0, grow: {}, cast: id, powers: [], base: { body: "male", species: "human" } }); return look; };
  const bustKey = (id, mood) => id === "hero" ? `hero|${mood}|${run.dream}${run.stage}|${JSON.stringify(run.grow)}|${run.wins}` : `${id}|${mood}`;
  function bust(id, mood = "") {
    const key = bustKey(id, mood);
    if (!busts.has(key) && !lineup.some(item => item.key === key)) { lineup.push({ key, id, mood }); void shoot(); }
    return `<span class="bust" data-bust="${key.replaceAll('"', "'")}">${busts.has(key) ? `<img src="${busts.get(key)}" alt="" draggable="false">` : ""}</span>`;
  }
  // 全身照：plain＝不管現在練成怎樣，只看型態本來的樣子
  const POSES = { claw: ["victory", .8], mech: ["idle", 0], none: ["idle", 0] };
  function figure(form, stage, plain = false) {
    const key = `figure|${form}${stage}|${plain ? "" : JSON.stringify(run.grow)}|${JSON.stringify(meta?.base() ?? "")}`;
    if (!busts.has(key) && !lineup.some(item => item.key === key)) { lineup.push({ key, form, stage, plain }); void shoot(); }
    return `<span class="bust figure" data-bust="${key.replaceAll('"', "'")}">${busts.has(key) ? `<img src="${busts.get(key)}" alt="" draggable="false">` : ""}</span>`;
  }
  async function shoot() {
    if (shooting) return;
    shooting = true;
    try {
      artRoom ??= import("./hero-maker-cover-art.mjs");
      const art = await artRoom;
      await art.ready;
      while (lineup.length) {
        const { key, id, mood, form, stage, plain } = lineup[0];
        busts.set(key, form ? art.renderFigure(lookAs(form, stage, plain), ...(stage === 3 ? POSES[form] : POSES.none), form === "claw" ? .1 : .35, stage === 3 ? (form === "claw" ? 4 : 3.55) : 3.1) : id === "hero" ? art.renderBust(heroLook(), mood) : art.renderBust(castLook(id), mood));
        lineup.shift();
        document.querySelectorAll(".bust[data-bust]").forEach(box => { if (box.dataset.bust === key.replaceAll('"', "'") && !box.firstChild) box.innerHTML = `<img src="${busts.get(key)}" alt="" draggable="false">`; });
        await wait(16);
      }
    } catch (error) { console.warn("頭像畫不出來，改用文字", error); lineup.length = 0; } finally { shooting = false; }
  }
  const castOf = art => art.startsWith("c:") ? art.slice(2) : null;
  const foePic = art => castOf(art) ? bust(castOf(art)) : `<img src="${art[0] === "m" ? "assets/foes" : "assets/cards/cut"}/${art.slice(2)}.webp" alt="" draggable="false">`;
  const itemPic = art => art.includes(":") ? foePic(art) : `<img src="assets/cards/cut/${art}.webp" alt="" draggable="false">`;

  // ── 擂台 ──
  let arena = null, fx = null, arenaReady = null;
  async function readyArena() {
    if (arenaReady) return arenaReady;
    fx = globalThis.HeroMakerBattleFx.mount($("#hmFx"));
    fx.onFrame = aimFx;
    arenaReady = import("./hero-maker-stage.mjs").then(({ mountBattleArena }) => { arena = mountBattleArena($("#hmArena"), heroLook(), { sound: (name, options) => meta?.sfx(name, options) }); }).catch(error => console.error("3D 擂台載入失敗，改用平面", error));
    return arenaReady;
  }
  // ── 小提示：有 data-tip 的東西，滑過去或點一下就說明 ──
  function showTip(target) {
    if (!target && lifted !== null) return;                      // 正在看某張牌：旁邊的關鍵字說明留著
    const text = armed >= 0 && target?.matches(".pot") ? "" : target?.dataset.tip;
    tipBox.hidden = !text;
    if (!text) return;
    tipBox.innerHTML = cardFx.wordy(text);
    const [x, y] = local(target, .5, 1), [, top] = local(target, .5, 0);
    tipBox.style.left = `${Math.min(84, Math.max(16, x * 100))}%`;
    tipBox.className = `hm-tip ${y > .7 ? "above" : ""}`;
    tipBox.style.top = `${(y > .7 ? top : y) * 100}%`;
  }
  // 直拿手機時整個畫面轉 90 度，所以座標一律換算成「畫面內的比例」
  const turned = () => getComputedStyle(frame).rotate === "90deg";
  function inside(x, y) {
    const box = frame.getBoundingClientRect();
    return turned() ? [(y - box.top) / box.height, (box.right - x) / box.width] : [(x - box.left) / box.width, (y - box.top) / box.height];
  }
  function local(node, fx0, fy0) {
    const box = node.getBoundingClientRect();
    return turned() ? inside(box.right - box.width * fy0, box.top + box.height * fx0) : inside(box.left + box.width * fx0, box.top + box.height * fy0);
  }
  document.addEventListener("pointerover", event => { if (event.pointerType === "mouse") showTip(event.target.closest?.("[data-tip]")); });
  document.addEventListener("pointerdown", event => { if (event.pointerType !== "mouse") showTip(event.target.closest?.("[data-tip]")); });

  // ── 戰鬥畫面 ──
  let b = null, view = null, queue = [], playing = false, fighting = false, chain = 0, dealt = 0, lifted = null, drag = null, token = 0;
  const cards = new Map();                                       // 手上看得到的牌：u → 按鈕
  const chip = (kind, id, n, word, tip) => `<span class="st ${kind}" data-tip="<b>${word}</b>${tip}">${icon(id)}<b>${n}</b></span>`;
  const plain = (kind, id, n, word) => chip(kind, id, n, word, KEYWORDS[word]);

  // 每名對手一塊：頭上寫牠下一招，腳下是血條；點牠就改瞄牠
  const foesBox = $("#hmFoes");
  const DAMAGE = it => `${it.each}${it.times > 1 ? `<small>×${it.times}</small>` : ""}`;
  function intentHtml(it) {
    if (!it) return "";
    const parts = [], say = text => `data-tip="<b>${it.name}</b>${text}"`, curses = [["易傷", it.vuln], ["虛弱", it.weak], ["脆弱", it.frail]].filter(([, n]) => n);
    if (it.times) parts.push(`<b class="hit" ${say(`對手打算造成 ${it.each} 點傷害${it.times > 1 ? ` ${it.times} 次` : ""}。`)}>${icon(it.each * it.times >= 20 ? "smash" : "attack")}<span>${DAMAGE(it)}</span></b>`);
    if (it.block || it.allBlock) parts.push(`<b ${say(it.allBlock ? `所有對手獲得 ${it.allBlock} 點格擋。` : `對手打算獲得 ${it.block} 點格擋。`)}>${icon("block")}</b>`);
    if (it.str || it.allStr || it.ritual || it.heal) parts.push(`<b ${say(it.ritual ? `每回合獲得 ${it.ritual} 點力量。` : it.allStr ? `所有對手獲得 ${it.allStr} 點力量。` : it.str ? `對手打算獲得 ${it.str} 點力量。` : `對手打算回復 ${it.heal} 點生命。`)}>${icon("buff")}</b>`);
    if (curses.length) parts.push(`<b ${say(`對手打算給予你 ${curses.map(([word, n]) => `${n} 層${word}`).join("、")}。`)}>${icon("debuff")}</b>`);
    if (it.junk) parts.push(`<b ${say(`對手打算把 ${it.junk} 張「痠痛」放進你的棄牌堆。`)}>${icon("junk")}</b>`);
    if (it.wait) parts.push(`<b ${say("這回合不攻擊。下一招會非常痛！")}>${icon("wait")}</b>`);
    return parts.join("");
  }
  const pct = (n, max) => `${Math.max(0, Math.min(100, n / max * 100))}%`;
  function drawUnits(preview = null) {
    const incoming = view.over ? 0 : view.foes.reduce((sum, foe, i) => { const it = view.intents[i]; return sum + (foe.hp > 0 && !foe.frozen && it && !preview?.kills[i] && !preview?.freeze[i] ? it.each * it.times : 0); }, 0);
    const leak = Math.max(0, incoming - view.hb - (preview?.block ?? 0)), group = b.foes.length > 1, curse = (key, word) => view[key] ? plain("bad", key, view[key], word) : "";
    $("#hmHero").innerHTML = `<div class="hp ${view.hb ? "guarded" : ""}"><u style="width:${pct(view.hhp, b.hero.max)}"></u><i style="width:${pct(view.hhp - leak, b.hero.max)}"></i><b>${view.hhp}/${b.hero.max}</b>${view.hb ? `<em class="shield" data-tip="<b>格擋</b>${KEYWORDS.格擋}">${view.hb}</em>` : ""}</div>
      <div class="sts">${view.str ? plain("", "str", view.str, "力量") : ""}${view.dex ? plain("", "dex", view.dex, "敏捷") : ""}${curse("vuln", "易傷")}${curse("weak", "虛弱")}${curse("frail", "脆弱")}${leak ? `<span class="st leak">−${leak}</span>` : incoming ? '<span class="st safe">完全格擋</span>' : ""}</div>`;
    view.foes.forEach((foe, i) => {
      const box = foesBox.children[i], info = FOES[b.foes[i].id], max = b.foes[i].max, gone = foe.hp <= 0, lose = gone ? 0 : preview?.lost[i] ?? 0, kill = preview?.kills[i], tick = foe.burn, clock = b.foes[i].clock;
      box.classList.toggle("gone", gone);
      box.classList.toggle("aimed", !gone && group && Boolean(preview) && (preview.all || view.aim === i));
      box.querySelector(".body").innerHTML = gone ? "" : `<div class="hp ${foe.block ? "guarded" : ""}"><u style="width:${pct(foe.hp, max)}"></u><i style="width:${pct(foe.hp - (lose || tick), max)}" class="${lose ? "aim" : tick ? "burning" : ""}"></i><b>${foe.hp}/${max}</b>${foe.block ? `<em class="shield" data-tip="<b>格擋</b>抵銷受到的傷害。對手的回合開始時歸零。">${foe.block}</em>` : ""}</div>
        <div class="sts">${foe.burn ? plain("", "burn", foe.burn, "燃燒") : ""}${foe.chill || foe.frozen ? `<span class="st chill" style="--fill:${pct(foe.chill, foe.limit)}" data-tip="<b>${foe.frozen ? "結凍" : "冰凍"}</b>${foe.frozen ? KEYWORDS.結凍 : `疊到 ${foe.limit} 層時結凍，跳過下一回合。`}">${icon("chill")}<b>${foe.frozen ? "結凍" : `${foe.chill}/${foe.limit}`}</b></span>` : ""}${foe.vuln ? plain("", "vuln", foe.vuln, "易傷") : ""}${foe.weak ? plain("", "weak", foe.weak, "虛弱") : ""}${foe.str ? plain("", "str", foe.str, "力量") : ""}${foe.ritual ? chip("", "ritual", foe.ritual, "越來越強", `回合結束時，獲得 ${foe.ritual} 點力量。`) : ""}${foe.thorns ? chip("", "thorns", foe.thorns, "尖刺", `每次被攻擊時，反彈 ${foe.thorns} 點傷害。`) : ""}${foe.curl ? chip("", "curl", foe.curl, "縮成一團", `第一次受到傷害時，獲得 ${foe.curl} 點格擋。`) : ""}${foe.artifact ? chip("", "artifact", foe.artifact, "護身符", `抵銷接下來 ${foe.artifact} 次負面效果。`) : ""}${info.angry ? chip("", "buff", info.angry, "容易生氣", `你每打出 1 張技能牌，對手獲得 ${info.angry} 點力量。`) : ""}${clock ? chip("", "clock", b.foes[i].ticks, "時間到", `你打出 ${clock} 張牌後，立刻結束你的出牌，對手獲得 2 點力量。`) : ""}</div><strong>${info.name}</strong>
        ${lose || kill ? `<div class="aim-num ${kill ? "kill" : ""}">${kill ? "擊倒！" : `−${lose}`}</div>` : ""}`;
      const plan = box.querySelector(".hm-intent"), html = gone || view.over ? "" : foe.frozen ? `<b data-tip="<b>結凍</b>${KEYWORDS.結凍}">${icon("chill")}</b>` : intentHtml(view.intents[i]);
      if (plan.dataset.html !== html) { plan.dataset.html = html; plan.innerHTML = html; }
    });
  }
  function layFoes() {
    foesBox.className = `hm-foes n${b.foes.length}`;
    foesBox.innerHTML = b.foes.map((foe, i) => `<div class="hm-unit foe" data-i="${i}"><button type="button" class="foe-hit" data-foe="${i}" aria-label="選擇${FOES[foe.id].name}"></button><div class="hm-intent"></div><i class="aim-mark" aria-hidden="true"></i><div class="body"></div><q class="say" hidden></q></div>`).join("");
    placed = "";
    aimFx();
  }
  function talk(i, text, ms = 2200) {
    const box = foesBox.children[i]?.querySelector(".say");
    if (!box) return;
    box.textContent = text; box.hidden = false;
    clearTimeout(box.timer); box.timer = setTimeout(() => { box.hidden = true; }, ms);
  }
  // 血條、下一招跟著對手站的位置走
  let placed = "";
  function placeFoes() {
    const key = fx.spots.foes.map((spot, i) => `${(spot[0] * 100).toFixed(1)},${(fx.tops[i] * 44).toFixed(1)}`).join();
    if (key === placed) return;
    placed = key;
    $("#hmHero").style.left = `${b.foes.length > 1 ? fx.spots.hero[0] * 100 : 25}%`;
    [...foesBox.children].forEach((box, i) => { box.style.left = `${fx.spots.foes[i][0] * 100}%`; box.style.setProperty("--head", `${3.8 + fx.tops[i] * 44}cqw`); });
  }
  function aim(i) {
    if (!b || !engine.aimAt(b, i)) return false;
    view.aim = i; fx?.aim(i); arena?.aim(i);
    return true;
  }
  const drawPowers = () => { $("#hmPowers").innerHTML = Object.entries(b.powers).map(([key, n]) => { const [name, text, school] = POWERS[key]; return `<span class="pw" data-key="${key}" data-tip="${`<b>${name}</b>${text.replace("#", n)}`}" style="--c:${SCHOOLS[school].color}"><i>${name}</i>${key.startsWith("keep") ? "" : `<b>${n}</b>`}</span>`; }).join(""); };
  function drawMeters() {
    $("#hmEnergy").innerHTML = `<b>${view.energy}/${b.max}</b>`;
    $("#hmEnergy").classList.toggle("empty", !view.energy);
    $("#hmDraw").innerHTML = `${icon("deck")}<b>${view.counts[0]}</b>`;
    $("#hmDisc").innerHTML = `${icon("deck")}<b>${view.counts[1]}</b>`;
    $("#hmGone").hidden = !view.counts[2];
    $("#hmGone").innerHTML = `${icon("ghost")}<b>${view.counts[2]}</b>`;
  }
  function drawChain() {
    const box = $("#hmChain");
    box.innerHTML = view.played ? `<span class="combo ${view.played % 3 === 0 ? "third" : ""}">出牌 <b>${view.played}</b></span>${view.extra ? `<span class="extra">抽牌 <b>+${view.extra}</b></span>` : ""}${chain > 1 ? `<span class="links" style="--n:${Math.min(chain, 14)}">連鎖 ×<b>${chain}</b></span>` : ""}${dealt ? `<span class="sum">傷害 <b>${dealt}</b></span>` : ""}` : "";
  }
  function layoutHand() {
    const nodes = [...cards.values()], n = nodes.length, gap = Math.min(10.6, 66 / Math.max(1, n)), at = lifted === null ? -1 : nodes.findIndex(node => Number(node.dataset.u) === lifted);
    nodes.forEach((node, i) => {
      const t = i - (n - 1) / 2, push = at >= 0 && i !== at ? Math.sign(i - at) * 3.2 : 0;
      node.style.setProperty("--x", `${50 + t * gap + push}cqw`);
      node.style.setProperty("--y", `${Math.abs(t) * Math.abs(t) * .22}cqw`);
      node.style.setProperty("--r", `${t * Math.min(3.2, 16 / n)}deg`);
      node.style.zIndex = i === at ? 60 : i + 1;
    });
  }
  function drawHand() {
    let any = false;
    for (const [u, node] of cards) {
      const item = b.hand.find(one => one.u === u);
      if (!item) { node.classList.remove("lifted", "linked", "ready"); node.classList.add("queued"); continue; }
      const info = card(item.id), lock = engine.lockOf(b, item), ready = !lock && info.ready?.(b);
      any ||= !lock;
      const face = cardFx.face(item.id, { b, live: lock ? "" : info.live?.(b, info.v) || "" });
      if (node.dataset.face !== face) { node.dataset.face = face; node.innerHTML = face; }
      node.classList.toggle("locked", Boolean(lock));
      node.classList.toggle("ready", Boolean(ready));
      node.classList.toggle("lifted", u === lifted);
      node.classList.toggle("linked", lifted !== null && u !== lifted && Boolean(b.hand.find(one => one.u === lifted)) && engine.linked(b.hand.find(one => one.u === lifted).id, item.id));
      node.setAttribute("aria-label", `${info.name}，${info.locked ? "無法打出" : `${info.cost} 點能量`}，${node.querySelector(".hc-text").textContent}`);
    }
    $("#hmEnd").classList.toggle("urge", fighting && !playing && !any);
    layoutHand();
  }
  function lift(u, again = false) {
    if (lifted === u && !again) return;
    lifted = u;
    const item = u === null ? null : b?.hand.find(one => one.u === u);
    const preview = item && !engine.lockOf(b, item) ? { ...engine.preview(b, u), all: card(item.id).all } : null;
    document.querySelectorAll(".pw").forEach(node => node.classList.toggle("will", Boolean(preview?.chain.includes(node.dataset.key))));
    if (view && b) { drawUnits(preview); drawHand(); }
    const words = item ? keywords(item.id) : "";
    tipBox.hidden = !words;
    if (words) { tipBox.innerHTML = words; const x = parseFloat(cards.get(u).style.getPropertyValue("--x")); tipBox.className = `hm-tip ${x > 50 ? "west" : "east"}`; tipBox.style.left = `${x + (x > 50 ? -9 : 9)}%`; tipBox.style.top = "97%"; }
  }
  function keywords(id) {
    const info = card(id), out = Object.keys(KEYWORDS).filter(word => info.text.includes(word) && !(word === "冰凍" && !info.text.includes("層冰凍") && !info.text.includes("給予冰凍")));
    if (info.exhaust && !out.includes("消耗")) out.push("消耗");
    return out.slice(0, 4).map(word => `<p><b>${word}</b>${KEYWORDS[word]}</p>`).join("");
  }
  function addCard(u, id) {
    if (cards.has(u)) return;
    const node = document.createElement("button");
    node.type = "button";
    node.className = `${cardFx.classOf(id)} in-hand dealing`;
    node.dataset.u = u;
    handBox.append(node);
    cards.set(u, node);
    setTimeout(() => node.classList.remove("dealing"), 30);
  }
  function dropCard(u, how) {
    const node = cards.get(u);
    if (!node) return;
    cards.delete(u);
    node.classList.remove("lifted", "linked", "ready");
    node.classList.add("leaving", how);
    setTimeout(() => node.remove(), 420);
  }
  function pop(who, html, kind, size = 3) {
    if (!fx) return;
    const node = document.createElement("b"), [x, y0] = who === "hero" ? fx.spots.hero : fx.spots.foes[who === "foe" ? at : who] ?? [.72, .5], y = Math.max(.42, y0), tight = b.foes.length > 1 && who !== "hero";
    node.className = `pop ${kind}`;
    node.innerHTML = html;
    node.style.cssText = `left:${x * 100 + (Math.random() - .5) * (tight ? 7 : 13)}%;top:${y * 100 - 6 - Math.random() * 20}%;font-size:${size * (tight ? .85 : 1)}cqw`;
    $("#hmPops").append(node);
    setTimeout(() => node.remove(), 900);
  }
  function banner(html, kind = "", ms = 900) {
    const box = $("#hmBanner");
    box.className = `hm-banner show ${kind}`;
    box.innerHTML = html;
    void box.offsetWidth;
    clearTimeout(banner.timer);
    banner.timer = setTimeout(() => { box.className = "hm-banner"; }, ms);
  }
  function quake(power) {
    if (calm()) return;
    battleBox.style.setProperty("--quake", `${Math.min(1.6, power)}cqw`);
    battleBox.classList.remove("quake");
    void battleBox.offsetWidth;
    battleBox.classList.add("quake");
  }
  const bounce = node => { if (!node) return; node.classList.remove("fire"); void node.offsetWidth; node.classList.add("fire"); };

  // 每種事件怎麼演；回傳要停多久（毫秒）
  // 戰甲站在原地開砲，其他人衝過去打
  const armed3d = () => run.dream === "mech" && run.stage >= 2, FAR = .26;                    // FAR：對手那一邊的聲音偏右
  const kindNow = () => run.dream && run.stage ? run.dream + run.stage : "none";
  // 同樣是打一拳，拿叉子、伸爪子、開砲的聲音都不一樣
  const FIST = { none: "punch", claw1: "fork", claw2: "claw", claw3: "rend", mech1: "clank", mech2: "beam", mech3: "beam" };
  let acting = false, skill = "";                                 // acting：正在出攻擊牌；skill：哪個型態技能正在發動
  const aimed = () => armed3d() && arena?.ready() ? () => arena.palmPoint("hero") : null;
  const melee = n => { const kind = kindNow(); if (armed3d()) { fx.beam(n, aimed()); fx.punch(n); } else if (kind === "claw2" || kind === "claw3") { fx.slash(n); if (n > 9) fx.punch(n); } else fx.punch(n); };
  const HIT = {
    slash: ["", n => { fx.slash(n); if (armed3d()) fx.beam(n, aimed()); if (n > 9) fx.punch(n); }], beam: ["beam", n => fx.beam(n, aimed())],
    punch: ["", melee], electric: ["zap", n => fx.bolt(n)], fire: ["burst", n => fx.burst(n)], burst: ["burst", n => fx.burst(n)], burn: ["fire", n => fx.fire(n)],
    wind: ["wind", n => { fx.wind(n); fx.punch(n); }], rock: ["rock", n => fx.rock(n)], ice: ["ice", n => { fx.ice(n); fx.punch(n); }], steam: ["burst", n => fx.steam(n)],
  };
  let at = 0;                                                    // 這個事件發生在第幾名對手身上
  let lastDown = 0;
  const ACT = {
    turn() { chain = 0; dealt = 0; banner("你的回合", "yours", 700); return 200; },
    draw(e) { const item = b.hand.concat(b.disc, b.gone, b.draw).find(one => one.u === e.u); if (item) addCard(e.u, item.id); sfx("pick"); if (e.extra1) bounce($("#hmDraw")); return e.extra1 ? 90 : 60; },
    shuffle() { bounce($("#hmDraw")); return 90; },
    full() { banner("手牌已滿", "small", 700); return 60; },
    play(e) {
      const info = card(e.id);
      chain = 0; skill = ""; acting = info.type === "attack";
      dropCard(e.u, info.type === "power" ? "to-power" : "to-foe");
      if (!run.lesson) feed(e.id);
      sfx("play");
      if (info.cover) {
        cardFx.cutIn(frame, info); sfx("crit"); arena?.update(heroLook());
        if (info.cover === "mech" && armed3d()) { skill = "core"; arena?.perform("core"); return 1000; }   // 全彈發射：等他蓄滿才打到
        setTimeout(() => { if (fighting) { arena?.windup("hero", .22); sfx("bigwhoosh"); } }, 540); return 760;
      }
      if (acting) { arena?.windup("hero", .17); if (!armed3d()) sfx("whoosh", { pan: -.1 }); return 175; }
      arena?.act("hero", info.type === "power" ? "power" : "cast");
      return 110;
    },
    again(e) { pop("hero", "再一次！", "word", 3); acting = true; arena?.windup("hero", .16); sfx("whoosh"); return 170; },
    trigger(e) {
      skill = e.key;
      if (["fork", "claw", "rend"].includes(e.key)) acting = true;
      if (e.key === "core" && armed3d()) { arena?.perform("blast"); chain += 1; bounce(document.querySelector(`.pw[data-key="core"]`)); return 330; }
      if (e.key === "palm" && armed3d()) { acting = true; arena?.windup("hero", .16); chain += 1; bounce(document.querySelector(`.pw[data-key="palm"]`)); return 175; }
      if (e.key === "regrow") arena?.act("hero", "power");
      chain += 1; bounce(document.querySelector(`.pw[data-key="${e.key}"]`)); sfx("chain", chain - 1); return 70; },
    relic(e) { chain += 1; bounce(document.querySelector(`.rel[data-id="${e.id}"]`)); sfx("chain", chain - 1); return 60; },
    hit(e) {
      const total = e.n + e.blocked, [sound, draw] = HIT[e.look] ?? HIT.punch, power = Math.min(2, .35 + total / 16);
      dealt += e.n;
      if (skill === "core" && armed3d()) { fx.beam(26 + total, () => arena.palmPoint("hero")); fx.burst(total); sfx("core"); }
      else { draw(total); if (acting && e.look !== "burn") arena?.strike("hero", power); sfx(sound || (e.look === "slash" && kindNow() === "none" ? "slash" : FIST[kindNow()]), { step: Math.min(9, chain), pan: FAR }); }
      arena?.hurt(at, power, !e.n);
      if (!e.n) sfx("block", { pan: FAR, gain: .7 });
      pop("foe", `${e.n || "格擋"}`, e.n ? e.look : "blocked", Math.min(9, 3.2 + e.n * .11));
      if (total >= 18) { quake(.35 + total / 60); sfx("heavy", { pan: FAR }); return 220; }
      return 110;
    },
    block(e) { fx.shield(e.n); sfx(armed3d() ? "shell" : kindNow() === "mech1" ? "box" : "block"); if (!acting) arena?.act("hero", "guard"); pop("hero", `格擋 +${e.n}`, "block", Math.min(5, 2.6 + e.n * .06)); return 90; },
    burn(e) {
      if (e.spread) { fx.leap(lastDown); sfx("fire", 3); pop("foe", `燃燒 ${e.n}`, "fire", 3); return 330; }
      fx.fire(e.n); sfx("fire"); pop("foe", `燃燒 +${e.n}`, "fire", Math.min(5, 2.5 + e.n * .08)); return 100;
    },
    chill(e) { fx.ice(e.n); sfx("ice"); pop("foe", `冰凍 +${e.n}`, "ice", Math.min(5, 2.5 + e.n * .08)); return 100; },
    freeze() { fx.freeze(); arena?.freeze(at, true); sfx("freeze"); quake(.8); banner("結凍！", "ice", 1000); return 420; },
    thaw() { fx.thaw(); arena?.freeze(at, false); sfx("ice"); view.intents[at] = null; pop("foe", "解凍", "ice", 3); return 380; },
    str(e) { fx.muscle(e.n); sfx("muscle"); if (!acting) arena?.act("hero", "power"); pop("hero", `力量 +${e.n}`, "str", Math.min(5, 2.8 + e.n * .15)); return 150; },
    energy(e) { bounce($("#hmEnergy")); sfx("chain", 4); pop("hero", `能量 +${e.n}`, "en", 2.8); return 90; },
    heal(e) { if (!e.n) return 0; fx.heal(e.n); sfx("heal"); if (!acting) arena?.act("hero", "nod"); pop("hero", `+${e.n}`, "heal", 3); return 120; },
    selfhurt(e) { sfx("hurt"); pop("hero", `−${e.n}`, "hurt", 3); arena?.hurt("hero", .6); return 90; },
    power() { drawPowers(); sfx("train"); return 90; },
    toss() { for (const u of [...cards.keys()]) if (!b.hand.some(item => item.u === u) || true) dropCard(u, "to-disc"); sfx("turn"); return 120; },
    end() { acting = false; skill = ""; for (const u of [...cards.keys()]) dropCard(u, "to-disc"); sfx("turn"); return 240; },
    foe(e) { view.intents[at] = null; banner(e.name, "foe", 900); acting = false; if (e.hits) { arena?.windup(at, .26); sfx("whoosh", { pan: FAR, wait: .14, rate: .8 }); } else { arena?.act(at, "power"); sfx("wind", { pan: FAR, gain: .6 }); } return 270; },
    foehit(e) { arena?.strike(at); arena?.hurt("hero", e.n ? Math.min(2, .5 + e.n / 14) : .4, !e.n); fx.punch(e.n + 4, "hero"); sfx(e.n ? "hurt" : "block", { pan: -FAR }); if (e.n && armed3d()) sfx("clank", { pan: -FAR, gain: .6 }); pop("hero", e.n ? `−${e.n}` : "格擋", e.n ? "hurt" : "block", Math.min(8, 3.4 + e.n * .12)); if (e.n > 11) quake(.3 + e.n / 40); return 190; },
    foeblock(e) { pop("foe", `格擋 +${e.n}`, "block", 3); sfx("block"); return 200; },
    foestr(e) { pop("foe", e.each ? `每回合力量 +${e.n}` : `力量 +${e.n}`, "str", 3); sfx("muscle"); return 220; },
    foeheal(e) { if (!e.n) return 0; pop("foe", `+${e.n}`, "heal", 3.4); sfx("eat"); return 220; },
    mark(e) { pop("foe", `${e.word} +${e.n}`, "word", 2.8); sfx("chain", 1); return 110; },
    shrug() { pop("foe", "無效！", "word", 3); sfx("block"); return 150; },
    curse(e) { pop("hero", `${e.word} +${e.n}`, "hurt", 3); sfx("hurt"); return 230; },
    thorns(e) { pop("hero", e.n ? `−${e.n}` : "格擋", e.n ? "hurt" : "block", 3); sfx(e.n ? "hurt" : "block"); return 60; },
    polish() { sfx("shine"); drawHand(); banner("手牌升級！", "small", 800); return 220; },
    gift(e) { const key = e.key.slice(0, 3), step = Number(e.key.slice(3)); banner(`<small>${GROWTH[key].name}突破</small>${GROWTH[key].steps.find(([n]) => n === step)[1]}`, "gift", 800); sfx("shine"); return 340; },
    clock(e) { banner("時間到！", "foe", 1100); sfx("bell"); quake(.7); return 420; },
    phase(e) { talk(at, e.say, 3000); fx.burst(20); arena?.act(at, "power"); sfx("roar", { pan: FAR }); banner("變身！", "foe", 1100); sfx("crit"); sfx("heavy"); quake(1.2); return 900; },
    foewait() { pop("foe", "準備中…", "word", 3); sfx("muscle"); return 260; },
    foejunk() { pop("hero", "痠痛 +1", "word", 2.4); sfx("slip"); return 180; },
    down(e) {
      const last = e.foes.every(foe => foe.hp <= 0);
      lastDown = at; arena?.down(at, last);
      if (!last) { fx.down(); sfx("heavy"); sfx("crit"); quake(.9); pop("foe", "擊倒！", "punch", 4.6); }
      return last ? 0 : 360;
    },
    win() { fx.ko(); arena?.finish(true); sfx("heavy"); sfx("crit"); sfx("win", { wait: .22 }); meta?.music(null); quake(1.4); banner("擊倒！", "ko", 1300); return 1250; },
    lose() { arena?.finish(false); meta?.music(null); sfx("lose", { wait: .35 }); banner("倒下了", "foe", 1600); return 1700; },
    gone() { return 0; },
  };
  function sync(e) {
    Object.assign(view, { foes: e.foes, aim: e.aim, hhp: e.hhp, hb: e.hb, str: e.str, dex: e.dex, vuln: e.vuln, weak: e.weak, frail: e.frail, energy: e.energy, played: e.played, extra: e.extra, counts: e.counts, over: e.hhp <= 0 || e.foes.every(foe => foe.hp <= 0) });
    fx?.level(view);
    drawMeters(); drawUnits(); drawChain(); drawTop();
  }
  // 特效對準兩個人現在的腰和腳（英雄會長大，鏡頭會跟著拉遠）
  function aimFx() {
    if (!arena || !b) return;
    if (!arena.ready()) return;
    const good = point => point.waist.concat(point.feet, point.top).every(Number.isFinite), hero = arena.bodyPoint("hero");
    if (good(hero)) { fx.spots.hero = hero.waist; fx.spots.body = hero.now; fx.feet.hero = hero.feet; }
    b?.foes.forEach((_, i) => { const spot = arena.bodyPoint(i); if (good(spot)) { fx.spots.foes[i] = spot.waist; fx.feet.foes[i] = spot.feet; if (view.foes[i].hp > 0) fx.tops[i] = spot.top[1]; } });
    if (fx.spots.foes.length >= foesBox.children.length) placeFoes();
  }
  async function pump() {
    if (playing) return;
    playing = true;
    const mine = token;
    while (queue.length && mine === token) {
      const e = queue.shift();
      at = e.i ?? e.aim; fx?.aim(at); arena?.aim(at);
      const ms = ACT[e.type]?.(e) ?? 0;
      sync(e);
      if (["draw", "toss", "play", "end"].includes(e.type)) drawHand();
      // 連鎖越長、排隊越多，節奏越快
      if (ms) await wait(ms * (e.type === "win" || e.type === "lose" ? 1 : Math.max(.34, 1 - chain * .055) / (1 + queue.length / 40)));
    }
    if (mine !== token) return;
    playing = false;
    settle();
  }
  function settle() {
    if (!fighting) return;
    view.intents = b.foes.map((_, i) => engine.intentOf(b, i));
    view.aim = b.aim; fx?.aim(b.aim); arena?.aim(b.aim);
    drawPowers(); drawUnits(); coach();
    for (const item of b.hand) if (!cards.has(item.u)) addCard(item.u, item.id);
    for (const u of [...cards.keys()]) if (!b.hand.some(item => item.u === u)) dropCard(u, "to-disc");
    drawHand();
    arena?.update(heroLook());
    if (run.lesson) { teachOn(); save(); return; }
    if (engine.over(b)) { fighting = false; noArrow(); b.hero.hp > 0 ? won() : lost(); } else save();
  }
  function commit() { queue.push(...b.ev); b.ev = []; void pump(); }
  function playCard(u) {
    noArrow();
    if (!fighting || engine.over(b)) return;
    const item = b.hand.find(one => one.u === u), node = cards.get(u);
    if (!item || !node) return;
    if (run.lesson && !lessonOk(item.id)) { node.classList.remove("nope"); void node.offsetWidth; node.classList.add("nope"); scold(); return; }
    const lock = engine.lockOf(b, item);
    if (lock) { node.classList.remove("nope"); void node.offsetWidth; node.classList.add("nope"); banner(lock, "small", 700); return; }
    lifted = null; tipBox.hidden = true;
    if (card(item.id).type === "power") drawPowers();
    engine.play(b, u);
    if (run.lesson) nextStep();
    commit();
    drawHand();
  }
  function endTurn() {
    if (!fighting || playing || engine.over(b)) return;
    if (run.lesson) { if (!stepNow()?.end) { scold(); return; } nextStep(); }
    lifted = null; tipBox.hidden = true;
    engine.endTurn(b);
    commit();
  }
  async function openBattle(fresh) {
    token += 1; queue = []; playing = false; chain = 0; dealt = 0; lifted = null;
    b = run.battle; cards.clear(); handBox.innerHTML = ""; $("#hmPops").innerHTML = "";
    view = { foes: b.foes.map(engine.shot), aim: b.aim, intents: b.foes.map((_, i) => engine.intentOf(b, i)), hhp: b.hero.hp, hb: b.hero.block, str: b.hero.str + b.hero.tempStr, dex: b.hero.dex, vuln: b.hero.vuln, weak: b.hero.weak, frail: b.hero.frail, energy: b.energy, played: b.played, extra: b.extra, counts: [b.draw.length, b.disc.length, b.gone.length], over: false };
    battleBox.dataset.act = run.act;
    if (fx) { fx.spots.foes.length = fx.feet.foes.length = 0; }
    lessonBox.hidden = pointBox.hidden = true; battleBox.classList.toggle("teaching", Boolean(run.lesson));
    layFoes(); drawUnits(); drawMeters(); drawPowers(); drawChain();
    const mine = token, main = b.foes.map(foe => FOES[foe.id]).sort((p, q) => q.hp[1] - p.hp[1])[0], speaker = b.foes.findIndex(foe => FOES[foe.id] === main), kind = run.lesson ? `第 ${run.lesson.n + 1} 課` : main.boss ? "魔王" : main.elite ? "菁英" : `${GROWTH[run.fight.train].name}訓練`;
    await readyArena();
    if (mine !== token) return;
    arena?.setEnemies(b.foes.map(({ id }) => { const foe = FOES[id]; const who = castOf(foe.art); if (who) return { parts: castLook(who), size: foe.boss ? 1.16 : 1.06 }; return { art: foe.art, flip: Boolean(foe.flip), size: foe.boss ? 1.12 : 1 }; }));
    arena?.reset(); arena?.update(heroLook()); arena?.aim(b.aim);
    b.foes.forEach((foe, i) => { if (foe.hp <= 0) arena?.down(i); else if (foe.frozen) arena?.freeze(i, true); });
    stageOn(); acting = false; skill = ""; meta?.music(main.boss ? "boss" : "fight");
    fx.clear(); fx.level(view);
    fighting = true;
    const events = b.ev; b.ev = [];
    if (fresh) { arena?.act("hero", "enter"); banner(`<small>${kind}</small>${run.lesson ? lessonNow().name : teamName(b.foes.map(foe => foe.id))}`, "intro", 1300); if (!run.lesson?.n) talk(speaker, main.say, 3200); sfx("turn"); await wait(calm() ? 500 : 1250); if (mine !== token) return; }
    queue = fresh ? events : [];
    void pump();
  }

  // 出牌：滑鼠點一下就打；手指先點一下看清楚，再點一下打出去；往上拖也可以
  handBox.addEventListener("pointerdown", event => {
    const node = event.target.closest(".in-hand");
    if (!node || !cards.has(Number(node.dataset.u)) || event.button) return;
    event.preventDefault();
    drag = { u: Number(node.dataset.u), node, start: inside(event.clientX, event.clientY), moved: false, was: lifted === Number(node.dataset.u), id: event.pointerId };
    try { node.setPointerCapture(event.pointerId); } catch { /* 沒抓到也能玩 */ }
    lift(drag.u);
  });
  const alive = () => b.foes.filter(foe => foe.hp > 0).length, idOf = u => b.hand.find(one => one.u === u)?.id;
  // 瞄準箭頭：從牌拉到對手，一節一節的粗墨線
  const arrowBox = $("#hmArrow");
  let targeting = null;
  function arrow(u, x, y) {
    const from = cards.get(u);
    if (!from) { arrowBox.innerHTML = ""; return; }
    const x0 = parseFloat(from.style.getPropertyValue("--x")), y0 = 40, x1 = x * 100, y1 = y * 56.25, mx = x0 + (x1 - x0) * .15, my = Math.max(5, y1 - Math.abs(x1 - x0) * .12 - 4), at = t => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * my + t * t * y1];
    let out = "";
    for (let i = 1; i < 13; i++) { const [px, py] = at(i / 13), [qx, qy] = at(i / 13 + .02), turn = Math.atan2(qy - py, qx - px) * 57.3; out += `<path d="M-1.100-${(.7 + i * .05).toFixed(2)}h1.400l.8 ${(.7 + i * .05).toFixed(2)}-.8 ${(.7 + i * .05).toFixed(2)}h-1.400l.7-${(.7 + i * .05).toFixed(2)}Z" transform="translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(${turn.toFixed(1)})"/>`; }
    const [ax, ay] = at(.97), turn = Math.atan2(y1 - ay, x1 - ax) * 57.3;
    arrowBox.innerHTML = `${out}<path d="M-2.600-2.400 2.200 0-2.600 2.400-1.300 0Z" transform="translate(${x1.toFixed(2)} ${y1.toFixed(2)}) rotate(${turn.toFixed(1)})"/>`;
  }
  const noArrow = () => { arrowBox.innerHTML = ""; targeting = null; };
  handBox.addEventListener("pointermove", event => {
    if (!drag || drag.id !== event.pointerId) { if (event.pointerType === "mouse" && !drag && targeting === null) lift(Number(event.target.closest(".in-hand")?.dataset.u) || null); return; }
    const [x, y] = inside(event.clientX, event.clientY), dx = (x - drag.start[0]) * 100, dy = (y - drag.start[1]) * 56.25;
    if (Math.hypot(dx, dy) > 1.4) drag.moved = true;
    if (!drag.moved) return;
    drag.up = dy < -7;
    const aimed = engine.needsAim(idOf(drag.u) ?? "sore");
    if (aimed && drag.up) { drag.node.classList.remove("dragging"); drag.node.classList.add("armed"); aimNear(x); tipBox.hidden = true; arrow(drag.u, x, y); return; }
    arrowBox.innerHTML = "";
    drag.node.classList.add("dragging"); drag.node.style.setProperty("--dx", `${dx}cqw`); drag.node.style.setProperty("--dy", `${dy}cqw`); drag.node.classList.toggle("armed", drag.up);
    if (drag.up) tipBox.hidden = true;
  });
  function release(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const { u, node, moved, up, was } = drag;
    drag = null; noArrow();
    node.classList.remove("dragging", "armed");
    if (event.type === "pointercancel") return;
    if (moved) { if (up) playCard(u); return; }
    if (event.pointerType === "mouse" && engine.needsAim(idOf(u) ?? "sore") && alive() > 1 && !engine.lockOf(b, b.hand.find(one => one.u === u))) { targeting = u; return; }
    if (event.pointerType === "mouse" || was) playCard(u);
  }
  battleBox.addEventListener("pointermove", event => {
    if (targeting === null) return;
    const [x, y] = inside(event.clientX, event.clientY);
    aimNear(x);
    if (y < .62) arrow(targeting, x, y); else arrowBox.innerHTML = "";
  });
  handBox.addEventListener("pointerup", release);
  handBox.addEventListener("pointercancel", release);
  handBox.addEventListener("pointerleave", event => { if (event.pointerType === "mouse" && !drag && targeting === null) lift(null); });
  battleBox.addEventListener("pointerdown", event => { if (!event.target.closest(".in-hand")) { noArrow(); lift(null); } });
  // 點一下自己的英雄，他會做自己的小動作
  battleBox.addEventListener("click", event => {
    if (!fx || !fighting || playing || event.target.closest("button, .in-hand, [data-act]")) return;
    const area = $("#hmFx").getBoundingClientRect(), x = (event.clientX - area.left) / area.width, y = (event.clientY - area.top) / area.height, [hx, hy] = fx.spots.hero;
    if (Math.abs(x - hx) < .1 && Math.abs(y - hy) < .32) arena?.fool();
  });
  $("#hmEnd").addEventListener("click", endTurn);
  document.addEventListener("keydown", event => {
    if (run?.screen !== "fight" || !fighting || document.querySelector(".meta-layer.open") || !sheetBox.hidden) return;
    if (event.key === "e" || event.key === "E") endTurn();
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); aimStep(event.key === "ArrowLeft" ? -1 : 1); return; }
    const index = "1234567890".indexOf(event.key), node = index >= 0 ? [...cards.values()][index] : event.key === "Enter" ? document.activeElement?.closest?.(".in-hand") : null;
    if (node) { event.preventDefault(); playCard(Number(node.dataset.u)); }
  });

  // 點起一張牌之後，點對手就是把牌打在牠身上
  foesBox.addEventListener("pointerdown", event => {
    const hit = event.target.closest(".foe-hit");
    if (!hit || !fighting || playing) return;
    event.stopPropagation();
    const u = targeting ?? lifted, picked = targeting !== null;
    if (!aim(Number(hit.dataset.foe))) return;
    sfx("click"); noArrow();
    if (u !== null && (picked || event.pointerType !== "mouse")) playCard(u); else { lift(u, true); drawUnits(); }
  });
  // 拖著牌：瞄離手指最近的那隻
  function aimNear(x) {
    if (b.foes.length < 2 || playing) return;
    let best = -1, gap = 9;
    b.foes.forEach((foe, i) => { const far = Math.abs((fx?.spots.foes[i]?.[0] ?? .7) - x); if (foe.hp > 0 && far < gap) { gap = far; best = i; } });
    if (best >= 0 && best !== b.aim && aim(best)) lift(drag?.u ?? targeting, true);
  }
  function aimStep(step) {
    if (playing || b.foes.length < 2) return;
    for (let n = 1; n <= b.foes.length; n++) { const i = (b.aim + step * n + b.foes.length * n) % b.foes.length; if (b.foes[i].hp > 0) { aim(i); lift(lifted, true); drawUnits(); sfx("click"); return; } }
  }

  // 第一場的提示：跟著玩家做到哪裡就講哪一句
  const COACHED = "hero-maker-coached", coachBox = $("#hmCoach");
  const coached = () => { try { return globalThis.HeroMakerStore.getItem(COACHED) === "1"; } catch { return true; } };
  function coach() {
    coachBox.hidden = true;
    if (run.lesson || coached() || engine.over(b)) return;
    if (b.turn > 3 || run.wins) { try { globalThis.HeroMakerStore.setItem(COACHED, "1"); } catch { /* 記不住就下次再講 */ } return; }
    const any = b.hand.some(item => !engine.lockOf(b, item)), hits = engine.incoming(b) > b.hero.block;
    coachBox.textContent = !any ? "能量用完了，按「結束回合」。" : b.turn === 1 && !b.played ? "對手頭上是牠下一招。點牌打出去，左下角是能量。" : hits ? "對手要攻擊了，用「格擋」抵銷傷害。" : "傷害都擋住了，剩下的能量拿去攻擊。";
    coachBox.hidden = false;
  }
  const teamName = ids => { const count = {}; for (const id of ids) count[id] = (count[id] ?? 0) + 1; return Object.entries(count).sort((p, q) => FOES[q[0]].hp[1] - FOES[p[0]].hp[1]).map(([id, n]) => `${FOES[id].name}${n > 1 ? ` ×${n}` : ""}`).join("、"); };

  // ── 上場前教學：一步一步帶，只有現在該做的那件事做得了 ──
  const TAUGHT = "hero-maker-taught", lessonBox = $("#hmLesson"), pointBox = $("#hmPoint");
  const taught = () => { try { return JSON.parse(globalThis.HeroMakerStore.getItem(TAUGHT) ?? "[]"); } catch { return []; } };
  const lessonList = () => lessons.lessonsOf(run.school, run.lesson.short), lessonNow = () => lessonList()[run.lesson.n], stepNow = () => lessonNow().steps[run.lesson.step];
  const lessonOk = id => stepNow()?.play === id, nextStep = () => { run.lesson.step += 1; lessonBox.classList.remove("wrong"); pointBox.hidden = true; };
  function teach() {
    const known = taught();
    if (known.includes(run.school)) { go("map"); return; }
    run.lesson = { n: 0, step: 0, short: known.length > 0 };
    openLesson();
  }
  function openLesson() {
    run.fight = { kind: "train", train: SCHOOLS[run.school].grow };
    run.battle = lessons.setup(lessonNow(), run);
    sheet = null; run.screen = "fight"; save(); render(true);
  }
  function endLessons() {
    try { globalThis.HeroMakerStore.setItem(TAUGHT, JSON.stringify([...new Set([...taught(), run.school])])); globalThis.HeroMakerStore.setItem(COACHED, "1"); } catch { /* 記不住就下次再教 */ }
    fighting = false; token += 1; run.lesson = null; run.battle = null; lessonBox.hidden = pointBox.hidden = true; go("map");
  }
  function scold() { sfx("deny"); lessonBox.classList.remove("wrong"); void lessonBox.offsetWidth; lessonBox.classList.add("wrong"); const line = lessonBox.querySelector("p"); if (line) line.innerHTML = stepNow()?.look ? "等一下，先聽我講完，按「懂了」。" : lessonNow().wrong; }
  function teachOn() {
    const lesson = lessonNow(), step = stepNow(), list = lessonList(), last = run.lesson.n === list.length - 1;
    const talkBox = (mood, text, button) => { lessonBox.className = `hm-lesson ${step ? "" : "finish"}`; lessonBox.innerHTML = `${bust("knee", mood)}<div><small>${list.length > 1 ? `第 ${run.lesson.n + 1} 課／共 ${list.length} 課` : "新流派"}　${lesson.name}</small><p>${text}</p>${button}</div>${step ? '<button type="button" class="lesson-skip" data-act="lesson-skip">我會了，跳過</button>' : ""}`; lessonBox.hidden = false; };
    for (const [u, node] of cards) { const id = b.hand.find(item => item.u === u)?.id; node.classList.toggle("teach", Boolean(step?.play) && id === step.play && ![...cards.values()].some(other => other !== node && other.classList.contains("teach"))); node.classList.toggle("dim", !step?.play || id !== step.play); }
    $("#hmEnd").classList.toggle("teach", Boolean(step?.end));
    if (step) { talkBox("", step.say, step.look ? '<button type="button" class="go" data-act="lesson-ok">懂了</button>' : ""); point(step); return; }
    fighting = false; noArrow(); pointBox.hidden = true; sfx("win"); arena?.act("hero", "win");
    const next = `<button type="button" class="go" data-act="lesson-next">${last ? "開始訓練！" : "下一課"}</button>`;
    if (!lesson.combo) { talkBox("grin", `<b>${lesson.done[0]}</b>${lesson.done[1]}`, next); return; }
    const { right, wrong } = lessons.damageOf(lessons.setup(lesson, run), lesson);
    talkBox("yell", `<b>記住：${lesson.rule}</b>同樣這幾張牌，順序不同差這麼多：<span class="versus"><i>照順序<b>${right}</b></i><i class="low">亂丟<b>${wrong}</b></i></span>`, next);
  }
  // 大箭頭：指著現在要按的東西
  function point(step) {
    const target = step.play ? handBox.querySelector(".in-hand.teach") : step.end ? $("#hmEnd") : step.look === "energy" ? $("#hmEnergy") : foesBox.querySelector(".hm-intent");
    if (!target) { pointBox.hidden = true; return; }
    const mine = run.lesson.step, put = () => { if (!run?.lesson || run.lesson.step !== mine || !target.isConnected) return; const side = step.look === "intent", [x, y] = local(target, side ? 1 : .5, side ? .5 : 0); pointBox.className = `hm-point ${side ? "from-right" : ""}`; pointBox.style.left = `${x * 100}%`; pointBox.style.top = `${y * 100}%`; pointBox.hidden = false; };
    setTimeout(put, 260); setTimeout(put, 700);
  }

  // ── 走進一站 ──
  let walking = false;
  async function walk(id) {
    if (walking || !openNodes().includes(id)) return;
    walking = true;
    sfx("click");
    const to = screenBox.querySelector(`.stop[data-id="${id}"]`), node = nodeOf(id);
    to?.classList.add("going"); to?.parentElement.classList.add("chosen");
    sfx(FIGHTS.includes(node.type) ? "hammer" : "bell"); cast?.line?.act(0, FIGHTS.includes(node.type) ? "power" : "win");
    await wait(calm() ? 60 : 620);
    walking = false;
    run.at = id; run.visited.push(id); run.fed = [];
    if (node.type === "boss") play(`a${run.act}boss`, "enter");
    else if (node.row === 5) play(`a${run.act}mid`, "enter");
    else enter();
  }
  // 劇情播完要接什麼：存成名字，關掉遊戲再回來也接得上
  const AFTER = { enter: () => enter(), map: () => go("map"), act: () => nextAct(), over: () => over(true), a1open: () => play("a1open", "teach"), teach: () => teach() };
  function play(id, then) {
    if (run.told.includes(id)) { AFTER[then](); return; }
    run.told.push(id); run.scene = { id, line: 0, then };
    go("scene");
  }
  function enter() {
    const node = nodeOf(run.at);
    if (node.type === "train" || node.type === "elite" || node.type === "boss") { const group = groupOf(node); if (node.type !== "boss") { if (node.type === "train") run.easy += 1; run.met.push(groupKey(group)); } battle(group, node.type); return; }
    if (node.type === "chest") {
      run.loot = { title: "置物櫃", who: "cat", say: "「喵。」（這是我藏的，算你便宜，不用錢。）", rows: [{ kind: "gold", n: between(23, 35) }, ...freeRelics(1).map(id => ({ kind: "relic", id }))], from: "chest" };
      go("loot"); return;
    }
    if (node.type === "shop") stockShop();
    if (node.type === "story") { run.event = { id: pickEvent(), done: null }; run.met.push(run.event.id); go("event"); return; }
    if (node.type === "drill") { run.drill = { opts: shuffled(KINDS).slice(0, 3).map(key => pick(DRILLS.map((_, i) => i).filter(i => DRILLS[i].key === key && !run.met.includes(`d${i}`)).concat(run.met.length > 60 ? DRILLS.map((_, i) => i).filter(i => DRILLS[i].key === key) : []) ) ?? DRILLS.findIndex(item => item.key === key)), at: null, done: null }; go("drill"); return; }
    go(node.type);
  }
  const FIGHTS = ["train", "elite", "boss"], groupKey = group => `${run.act}${group.ids.join("+")}`;
  // 對手在選路的時候就決定好，畫面上看到誰就會打到誰
  const groupOf = node => node.type === "boss" ? ACTS[run.act - 1].boss[run.boss] : node.group ??= draft(node.type, node.train);
  function draft(type, train) {
    const act = ACTS[run.act - 1], list = type === "elite" ? act.elite : run.easy < 3 ? act.easy : act.normal, fresh = group => !run.met.includes(groupKey(group));
    const same = list.filter(group => group.train === train), pool = [same.filter(fresh), same, list.filter(fresh), list].find((one, i) => one.length && (type === "train" ? true : i > 1));
    return pick(pool);
  }
  function battle(group, kind) {
    const { heat } = run;
    run.fight = { kind, train: group.train };
    run.battle = engine.start({ deck: run.deck, relics: run.relics, hp: run.hp, max: run.max, group, grow: run.grow, form: run.dream, stage: run.stage, act: run.act, tough: (kind === "elite" && heat >= 1 ? 1.15 : 1) * (kind === "boss" && heat >= 5 ? 1.15 : 1), fierce: heat >= 2 ? 1.1 : 1 });
    run.fed = []; sheet = null; run.screen = "fight"; save(); render(true);
  }

  // ── 訓練結束：戰利品 ──
  const WEIGHTS = { train: { common: 60, uncommon: 37, rare: 3 }, elite: { common: 50, uncommon: 40, rare: 10 }, boss: { common: 0, uncommon: 0, rare: 1 }, shop: { common: 54, uncommon: 37, rare: 9 } };
  function freeRelics(count) {
    const pool = Object.keys(RELICS).filter(id => !RELICS[id].boss && !RELICS[id].special && !has(id)), mine = run.deck.flatMap(id => card(id).gives.concat(card(id).wants)), out = [];
    while (out.length < count && pool.length) { const near = pool.filter(id => RELICS[id].tag && mine.filter(tag => tag === RELICS[id].tag).length > 2), id = near.length && Math.random() < .5 ? pick(near) : pick(pool); out.push(id); pool.splice(pool.indexOf(id), 1); }
    return out;
  }
  function gainRelic(id) {
    run.relics.push(id);
    if (id === "trophy") { run.max += 10; run.hp += 10; }
    if (id === "blueprint") upgradeSome(5);
    note(`獲得遺物：${RELICS[id].name}`);
  }
  function upgradeSome(n) {
    const got = [];
    for (let i = 0; i < n; i++) { const open = run.deck.map((_, index) => index).filter(index => engine.canUpgrade(run.deck[index])), good = open.filter(index => card(run.deck[index]).rarity !== "basic"); if (!open.length) break; const index = pick(good.length ? good : open); got.push(card(run.deck[index]).name); run.deck[index] += "_up"; }
    return got;
  }
  // 稀有牌：每看到一張普通牌，下次出現稀有的機率就多一點；出現過就歸零
  function offer(kind) {
    const odds = { ...WEIGHTS[kind] };
    if (kind !== "boss") odds.rare = Math.max(0, odds.rare + run.pity);
    const list = engine.rollCards(3 + (run.grow.wit >= 3 ? 1 : 0), odds, run.deck, [0, .25, .5][run.act - 1]);
    if (kind !== "boss") run.pity = list.some(id => card(id).rarity === "rare") ? -5 : Math.min(40, run.pity + list.filter(id => card(id).rarity === "common").length);
    return list;
  }
  function won() {
    const { kind, train } = run.fight, foe = teamName(b.foes.map(one => one.id)), before = b.hero.hp;
    run.hp = before; run.wins += 1; run.best = Math.max(run.best, dealt);
    if (kind === "elite") run.elites += 1;
    if (kind === "boss") run.bosses += 1;
    if (has("dietitian")) heal(12);
    if (run.grow.vit >= 7) heal(5);
    if (has("riceball") && run.hp < run.max / 2) heal(12);
    const gold = (kind === "boss" ? between(95, 105) : kind === "elite" ? between(25, 35) : between(10, 20)) + (has("socks") ? 12 : 0) + (run.grow.cha >= 3 ? 10 : 0), rows = [];
    rows.push(kind === "boss" ? { kind: "grow", any: true, n: 2 } : { kind: "grow", key: train, n: kind === "elite" ? 2 : 1 });
    if (!has("broke")) rows.push({ kind: "gold", n: gold });
    if (kind === "elite") for (const id of freeRelics(1)) rows.push({ kind: "relic", id });
    if (Math.random() * 100 < run.sip) { run.sip -= 10; rows.push({ kind: "potion", id: pick(Object.keys(POTIONS)) }); } else run.sip += 10;
    if (!(kind === "boss" && run.act === 3)) rows.push({ kind: "card", cards: offer(kind) });
    note(`擊倒${foe}，剩 ${run.hp} 點生命`);
    const [who, say] = pick(story.REMARKS[kind === "boss" ? "boss" : train]);
    run.battle = null; run.loot = { title: "戰利品", who, say, rows, from: kind };
    go("loot");
  }
  function lost() { run.battle = null; run.hp = 0; over(false); }
  function doneLoot() {
    // 金幣和成長不會漏拿；牌、藥水、遺物可以不要
    for (const row of run.loot.rows) if (!row.taken) { if (row.kind === "gold") gainGold(row.n); if (row.kind === "grow" && !row.any) gainGrow(row.key, row.n); if (row.kind === "grow" && row.any) { row.taken = true; openSheet({ mode: "growpick", n: row.n, row: run.loot.rows.indexOf(row) }); return; } if (row.kind !== "card") row.taken = row.taken || row.kind === "gold" || row.kind === "grow"; }
    const { from } = run.loot;
    if (from === "boss") {
      if (run.act === 3) { const ids = ACTS[2].boss[run.boss].ids; play(ids.includes("president") ? "end_president" : ids.includes("chair") ? "end_chair" : "end_exam3", "over"); return; }
      run.picks = shuffled(Object.keys(RELICS).filter(id => RELICS[id].boss && !has(id))).slice(0, 3); go("bossrelic"); return;
    }
    go("map");
  }
  function nextAct() {
    const back = run.heat >= 4 ? Math.ceil((run.max - run.hp) * .6) : run.max;
    run.act += 1; run.hp = Math.min(run.max, run.hp + back); run.map = engine.buildMap(); run.at = null; run.visited = []; run.easy = 0; run.boss = newBoss(run.act);
    note(`進入${ACTS[run.act - 1].name}`);
    play(`a${run.act}open`, "map");
  }
  // ── 結局 ──
  function endingOf() {
    const list = KINDS.map(key => [key, run.grow[key]]).sort((p, q) => q[1] - p[1]);
    const key = list[0][1] < 5 ? "none" : list[4][1] >= 5 && list[0][1] - list[4][1] <= 4 ? "all" : [list[0][0], list[1][0]].sort().join("+");
    return story.ENDINGS.find(item => item.key === key);
  }
  function over(cleared) {
    const score = Math.min(10, run.bosses * 2 + Math.min(2, run.elites) + (cleared ? 2 : 0)), end = cleared ? endingOf() : { title: story.FAILS[run.act][0], text: story.FAILS[run.act][1] };
    Object.assign(run, { cleared, score, graduated: cleared || run.act >= 2, ending: { title: end.title, text: end.text, quote: cleared ? null : pick(Object.values(story.FALLS)) } });
    if (cleared && run.heat >= topHeat() && run.heat < HEATS.length - 1) { try { globalThis.HeroMakerStore.setItem(HEAT_KEY, String(run.heat + 1)); run.opened = run.heat + 1; } catch { /* 記不住就算了 */ } }
    note(cleared ? `畢業：${end.title}` : `倒在${ACTS[run.act - 1].name}`);
    if (run.graduated) meta?.graduate({ name: end.title, wins: score, losses: 10 - score, runNumber: run.runNumber, appearance: heroLook(), parts: run.parts });
    go("over");
  }
  function go(screen) { run.screen = screen; sheet = null; save(); render(); }

  // ── 事件：效果寫在劇本的 fx，說明文字和實際結果都從這裡來 ──
  const RARITY = { common: "普通", uncommon: "罕見", rare: "稀有" }, main = () => [...KINDS].sort((p, q) => run.grow[q] - run.grow[p])[0], least = () => [...KINDS].sort((p, q) => run.grow[p] - run.grow[q])[0];
  const good = text => `<em class="good">${text}</em>`, bad = text => `<em class="bad">${text}</em>`;
  function tell(fx = {}) {
    const out = [];
    if (fx.gold > 0) out.push(good(`獲得 ${fx.gold} 金幣。`)); if (fx.gold < 0) out.push(bad(`失去 ${-fx.gold} 金幣。`));
    if (fx.hp) out.push(bad(`失去 ${fx.hp} 點生命。`)); if (fx.heal) out.push(good(`回復 ${fx.heal} 點生命。`)); if (fx.max) out.push(good(`最大生命 +${fx.max}。`));
    for (const [key, n] of Object.entries(fx.grow ?? {})) out.push(good(`${GROWTH[key].name} +${n}。`));
    if (fx.top) out.push(good(`${GROWTH[main()].name} +${fx.top}。`)); if (fx.low) out.push(good(`${GROWTH[least()].name} +${fx.low}。`));
    if (fx.card) out.push(good(`獲得 1 張${RARITY[fx.card]}牌。`)); if (fx.other) out.push(good(`獲得 1 張別派的${RARITY[fx.other]}牌。`));
    if (fx.relic) out.push(good(typeof fx.relic === "string" ? `獲得遺物「${RELICS[fx.relic].name}」。` : "獲得 1 個遺物。")); if (fx.potion) out.push(good(`獲得 ${fx.potion} 瓶藥水。`));
    if (fx.up) out.push(good(`隨機升級 ${fx.up} 張牌。`)); if (fx.sore) out.push(bad("獲得 1 張「痠痛」。")); if (fx.cure) out.push(good("移除牌組中的「痠痛」。"));
    return out.join("");
  }
  const SHEET_TEXT = { upgrade: "升級 1 張牌。", remove: "移除 1 張牌。", copy: "複製 1 張牌。", swap: "交出 1 張牌，換 1 張本派的好牌。" };
  const tellChoice = choice => choice.odds ? choice.odds.map(([p, fx]) => `${Math.round(p * 100)}%：${tell(fx)}`).join(" ") : choice.sheet ? good(SHEET_TEXT[choice.sheet]) : choice.fight ? `${bad("和一名菁英對決。")}${good("獲得菁英的戰利品。")}` : tell(choice.fx);
  const needText = need => [need?.gold && run.gold < need.gold ? `需要 ${need.gold} 金幣` : "", need?.hp && run.hp <= need.hp ? `需要超過 ${need.hp} 點生命` : "", ...Object.entries(need?.grow ?? {}).filter(([key, n]) => run.grow[key] < n).map(([key, n]) => `需要${GROWTH[key].name} ${n}`)].filter(Boolean).join("、");
  const lockChoice = choice => needText(choice.need) || (choice.fx?.hp && run.hp <= choice.fx.hp ? "生命不足" : "") || (choice.odds?.some(([, fx]) => fx.hp >= run.hp) ? "生命不足" : "") || (choice.sheet === "upgrade" && !run.deck.some(engine.canUpgrade) ? "沒有可以升級的牌" : "");
  const mainSchool = () => engine.schoolsOf(run.deck)[0]?.[0] ?? run.school;
  const drawFrom = (school, rarity) => pick(engine.CARDS.filter(info => info.school === school && info.rarity === rarity)).id;
  function apply(fx = {}) {
    const got = { grow: [], cards: [], items: [] }, grow = (key, n) => { const now = gainGrow(key, n); if (now) got.grow.push([key, now]); };
    if (fx.gold) { const n = gainGold(fx.gold); if (n) got.items.push(["coin", `${n > 0 ? "+" : ""}${n} 金幣`]); }
    if (fx.hp) { run.hp = Math.max(1, run.hp - fx.hp); got.items.push(["heart", `−${fx.hp} 生命`]); }
    if (fx.max) { run.max += fx.max; run.hp += fx.max; got.items.push(["heart", `最大生命 +${fx.max}`]); }
    if (fx.heal) { const n = heal(fx.heal); got.items.push(["heart", `+${n} 生命`]); }
    for (const [key, n] of Object.entries(fx.grow ?? {})) grow(key, n);
    if (fx.top) grow(main(), fx.top); if (fx.low) grow(least(), fx.low);
    const add = id => { run.deck.push(id); got.cards.push(id); };
    if (fx.card) add(drawFrom(mainSchool(), fx.card)); if (fx.other) add(drawFrom(pick(Object.keys(SCHOOLS).filter(key => key !== mainSchool())), fx.other)); if (fx.sore) add("sore");
    if (fx.relic) { const id = typeof fx.relic === "string" ? fx.relic : freeRelics(1)[0]; if (id && !has(id)) { gainRelic(id); got.items.push([id, RELICS[id].name, RELICS[id].text]); } }
    for (let i = 0; i < (fx.potion ?? 0) && run.potions.length < slots(); i++) { const id = pick(Object.keys(POTIONS)); run.potions.push(id); got.items.push([`potion:${id}`, POTIONS[id].name, POTIONS[id].text]); }
    if (fx.up) for (const name of upgradeSome(fx.up)) got.items.push(["buff", `升級「${name}」`]);
    if (fx.cure) run.deck = run.deck.filter(id => id !== "sore");
    if (fx.mutate) rules.resolveEvent(run.parts, "lab_accident", fx.mutate);
    return got;
  }
  function pickEvent() {
    const ok = Object.keys(EVENTS).filter(key => { const when = EVENTS[key].when ?? {}; return run.act >= (when.act ?? 1) && (!when.flag || run.flags.includes(when.flag)) && (!when.hurt || run.hp < run.max * .6 || run.deck.includes("sore")); }), fresh = ok.filter(key => !run.met.includes(key)), sequel = fresh.filter(key => EVENTS[key].when?.flag);
    return sequel.length && Math.random() < .6 ? pick(sequel) : pick(fresh.length ? fresh : ok);
  }
  function choose(index) {
    const choice = EVENTS[run.event.id].choices[index];
    if (run.event.done || lockChoice(choice)) return;
    note(`${EVENTS[run.event.id].title}：${choice.name}`);
    if (choice.set) run.flags.push(choice.set);
    if (choice.fight) { battle(draft("elite"), "elite"); return; }
    if (choice.sheet) { run.event.say = choice.say; openSheet({ mode: choice.sheet, must: true, from: "event" }); return; }
    let { fx, say } = choice;
    if (choice.odds) { let roll = Math.random(); const hit = choice.odds.find(([p]) => (roll -= p) < 0) ?? choice.odds.at(-1); [, fx, say] = hit; }
    finishEvent(say, apply(fx));
  }
  function finishEvent(say, got) { run.event.done = { say, got }; sfx(got.grow.length ? "train" : "pick"); save(); render(); cheer(got.grow); }
  // 成長的回饋：跳數字，有突破就開慶祝畫面
  function cheer(grow = []) {
    grow.forEach(([key, n], i) => setTimeout(() => { floater(`${icon(key)}${GROWTH[key].name} +${n}`); sfx("chain", 4 + i * 2); }, i * 260));
    if (run.breaks.length) setTimeout(() => { if (run.breaks.length && !sheet) nextBreak(); }, calm() ? 60 : 620);
  }
  function floater(html) { const node = document.createElement("div"); node.className = "hm-float"; node.innerHTML = html; frame.append(node); setTimeout(() => node.remove(), 1300); }
  function nextBreak() { const [item] = run.breaks; if (!item) return false; if (item[0] === "morph") { void morph(item[1]); return true; } openSheet({ mode: "breakup", key: item[0], step: item[1] }); sfx("crit"); sfx("win"); const box = sheetBox.querySelector(".break-hero"); if (box) { sparks(box, 26); setTimeout(() => sparks(box, 26), 260); } return true; }

  // ── 畫面零件 ──
  const NODE = { train: ["訓練", "和一名對手對決。獲得成長、金幣和牌。"], elite: ["菁英", "很難的對決。獲得遺物和 2 點成長。"], story: ["突發事件", "會發生什麼呢？"], drill: ["特訓", "不用對決。選一項能力直接成長。"], rest: ["休息處", "休息、升級或合成。"], shop: ["福利社", "購買牌、遺物、藥水，或移除牌。"], chest: ["置物櫃", "獲得一個遺物。"], boss: ["魔王", "這一幕的最後一戰。"] };
  const big = (id, act = "", extra = "") => `<button type="button" class="${cardFx.classOf(id)} big" ${act ? `data-act="${act}" data-id="${id}"` : 'tabindex="-1"'} ${extra}>${cardFx.face(id)}</button>`;
  const names = list => list.map(item => `<b>${card(item.base).name}</b>`).join("、");
  function linkLine(id, owned = false) {
    const links = engine.linksIn(run.deck, id), total = links.reduce((sum, item) => sum + item.count, 0), same = run.deck.filter(other => card(other).base === card(id).base).length - (owned ? 1 : 0), shown = links.filter(item => card(item.base).rarity !== "basic").slice(0, 2);
    return `<div class="why ${total > 3 ? "hot" : ""}">${total ? `<strong>和 ${total} 張牌連動</strong>${shown.length ? `<span>${names(shown)}${links.length > shown.length ? "…" : ""}</span>` : ""}` : "<strong class='new'>新路線</strong>"}${same ? `<em>已有 ${same} 張</em>` : ""}</div>`;
  }
  const schoolChips = deck => engine.schoolsOf(deck).map(([key, count]) => `<span class="school" style="--c:${SCHOOLS[key].color}">${SCHOOLS[key].name} <b>${count}</b></span>`).join("");
  const itemIcon = id => id.startsWith("potion:") ? potionIcon(POTIONS[id.slice(7)].color) : icon(id);
  const relicTip = id => `<b>${RELICS[id].name}</b>${RELICS[id].text}<i>${RELICS[id].joke}</i>`;
  // 變身：先把前後兩張全身照拍好，才開演，不會演到一半沒有人
  async function morph(stage) {
    const mine = run, shots = [figure(run.dream, stage - 1), figure(run.dream, stage)];
    screenBox.inert = true;                                      // 等照片的這一下不能先走掉
    for (let i = 0; i < 60 && shots.length && lineup.length; i++) await wait(50);
    screenBox.inert = false;
    if (run !== mine || run.breaks[0]?.[0] !== "morph") return;
    openSheet({ mode: "morph", stage });
    sfx("build");
    setTimeout(() => {
      sfx("morph"); const host = sheetBox.querySelector(".morph-new"); if (!host || run !== mine) return;
      void goLive(host, [lookAs(run.dream, stage, false)], { turns: [.34], tall: stage !== 3 ? 3.3 : run.dream === "mech" ? 3.95 : 3.5, floor: .13, shift: [0] }, line => { line.act(0, "power"); clearTimeout(parade.timer); parade.timer = setTimeout(() => { if (cast?.line === line) parade(line, stage); }, calm() ? 400 : 1500); });
    }, calm() ? 0 : 960);
    setTimeout(() => { const box = sheetBox.querySelector(".morph-new"); if (box) { sparks(box, 26); setTimeout(() => sparks(box, 26), 240); } }, calm() ? 0 : 980);
  }
  // 變身進度：現在的樣子 → 下一個樣子（剪影）
  function formStrip() {
    if (!run.dream) return "";
    const { stages, color, keys, name } = FORMS[run.dream], next = stages[run.stage + 1], sum = engine.formSum(run.dream, run.grow, run.bosses), from = stages[run.stage]?.need ?? 0;
    return `<button type="button" class="form-strip" style="--c:${color}" data-act="grow">${figure(run.dream, run.stage)}<span class="form-text"><strong>${stages[run.stage]?.name ?? name}</strong>${next ? `<span class="bar"><i style="width:${Math.min(100, (sum - from) / (next.need - from) * 100)}%"></i></span><small>${keys.map(key => icon(key)).join("")}還差 ${next.need - sum} 點</small>` : "<small>完全變身</small>"}</span>${next ? `<span class="form-next">${figure(run.dream, run.stage + 1, true)}<b>？</b></span>` : ""}</button>`;
  }
  const powerList = powers => Object.entries(powers).map(([key, n]) => `<li><b>${POWERS[key][0]}</b>${POWERS[key][1].replace("#", n)}</li>`).join("");
  const speaker = (who, say, mood = "") => `<div class="speaker" style="--c:${CAST[who].color}">${bust(who, mood)}<q><b>${CAST[who].name}</b>${say}</q></div>`;
  // 成長表：五條，刻度在 3、7、12
  function growTable(small = false) {
    return `<ul class="grow-table ${small ? "small" : ""}">${KINDS.map(key => { const n = run.grow[key], info = GROWTH[key], next = info.steps.find(([step]) => n < step);
      return `<li style="--c:${info.color}" data-tip="<b>${info.name} ${n}</b>${info.steps.map(([step, name, text]) => `<p${n >= step ? " class='got'" : ""}>${step}　${name}：${text}</p>`).join("")}">${icon(key)}<strong>${info.name}</strong><span class="bar"><i style="width:${n / GROW_MAX * 100}%"></i>${info.steps.map(([step]) => `<u class="${n >= step ? "got" : ""}" style="left:${step / GROW_MAX * 100}%"></u>`).join("")}</span><b>${n}</b>${small ? "" : `<em>${next ? `${next[0]}：${next[2]}` : "已練到頂"}</em>`}</li>`; }).join("")}</ul>`;
  }
  const gotList = got => `<div class="got">${got.grow.map(([key, n]) => `<span class="grew" style="--c:${GROWTH[key].color}">${icon(key)}${GROWTH[key].name} +${n}</span>`).join("")}${got.items.map(([id, name, text]) => `<span ${text ? `data-tip="<b>${name}</b>${text}"` : ""}>${itemIcon(id)}${name}</span>`).join("")}</div>${got.cards.length ? `<div class="got-cards">${got.cards.map(id => big(id)).join("")}</div>` : ""}`;

  const LOOT = {
    gold: row => [icon("coin"), `${row.n} 金幣`], relic: row => [icon(row.id), `<b>${RELICS[row.id].name}</b><small>${RELICS[row.id].text}</small>`], potion: row => [potionIcon(POTIONS[row.id].color), `<b>${POTIONS[row.id].name}</b><small>${POTIONS[row.id].text}</small>`],
    card: () => [icon("deck"), "<b>將一張牌加入牌組</b>"], grow: row => [icon(row.any ? "grow" : row.key), row.any ? `<b>任選一項成長 +${row.n}</b>` : `<b>${GROWTH[row.key].name} +${row.n}</b><small>${growHint(row.key, row.n)}</small>`],
  };
  function growHint(key, n) { const now = run.grow[key], next = GROWTH[key].steps.find(([step]) => now < step); return !next ? "已練到頂" : now + n >= next[0] ? `<em class="boom">突破！${next[1]}</em>` : `再 ${next[0] - now} 點突破`; }

  const SCREENS = {
    dream: () => `<div class="hm-page dream"><h2>你想變成誰？</h2><div class="dream-row">${Object.entries(FORMS).map(([key, form]) => `<button type="button" class="dream-card ${key}" data-act="demo" data-id="${key}" data-stage="3" style="--c:${form.color}"><i class="dream-bg"></i><span class="dream-big">${figure(key, 3, true)}</span><strong>${form.name}</strong><span class="dream-keys">${form.keys.map(id => `<i>${icon(id)}${GROWTH[id].name}</i>`).join("")}</span><span class="dream-see">看他示範</span><span class="loop">${form.loop.map(step => `<i>${step}</i>`).join("")}</span><span class="dream-small">${figure(key, 1, true)}<em>但是第一天的你</em></span></button>`).join("")}</div></div>`,
    school: () => `<div class="hm-page schools"><header><h2>選擇你的新人</h2>${topHeat() ? `<div class="heat">${HEATS.slice(0, topHeat() + 1).map((name, i) => `<button type="button" data-act="heat" data-index="${i}" aria-pressed="${run.heat === i}" data-tip="${i ? `<b>難度 ${i}</b>${HEATS.slice(1, i + 1).join("。")}。` : "沒有額外規則。"}">${i ? `難度 ${i}` : name}</button>`).join("")}</div>` : ""}</header><div class="school-grid">${Object.entries(SCHOOLS).map(([key, school]) => `<button type="button" class="school-card" data-act="school" data-id="${key}" style="--c:${school.color}">
        <span class="pics">${school.kit.slice(0, 2).map(id => `<img src="assets/cards/cut/${card(id).art ?? id}.webp" alt="">`).join("")}</span><strong>${school.name}</strong><small>${icon(school.grow)}${GROWTH[school.grow].name} +1</small><span class="loop">${school.loop.map(step => `<i>${step}</i>`).join("")}</span></button>`).join("")}</div></div>`,
    scene: () => { const { id, line } = run.scene, { title, lines } = SCENES[id], [who, say, mood = ""] = lines[line], other = [...lines.slice(0, line + 1)].reverse().find(([one]) => one !== "hero" && one !== who)?.[0], left = who === "hero";
      return `<div class="hm-scene act${run.act}" data-act="scene-next" role="button" tabindex="0">${globalThis.HeroMakerScenery.stage(run.act)}<h2>${title}</h2><div class="cast left ${left ? "on" : ""}">${bust("hero", left ? mood : "")}</div><div class="cast right ${left ? "" : "on"}">${left && other ? bust(other) : left ? "" : bust(who, mood)}</div>
        <div class="line ${left ? "left" : "right"} ${mood}" style="--c:${CAST[who].color}"><strong>${CAST[who].name}<small>${CAST[who].role}</small></strong><p aria-live="polite">${say}</p><i class="more"></i></div><span class="count">${line + 1} / ${lines.length}</span><button type="button" class="quiet skip" data-act="scene-skip">跳過</button></div>`; },
    map: mapPage,
    loot: () => { const { title, rows, who, say, from } = run.loot; return `<div class="hm-page spoils"><div class="loot-box"><h2>${title}</h2><ul>${rows.map((row, i) => { const [pic, text] = LOOT[row.kind](row), full = row.kind === "potion" && run.potions.length >= slots(); return row.taken ? "" : `<li><button type="button" data-act="loot" data-index="${i}" class="loot-${row.kind}" ${full ? 'aria-disabled="true"' : ""}>${pic}<span>${text}${full ? "<small>藥水欄位已滿</small>" : ""}</span></button></li>`; }).join("") || '<li class="empty">全部拿完了。</li>'}</ul></div><aside>${speaker(who, say, "grin")}${from === "chest" ? "" : growTable(true)}</aside><button type="button" class="go next" data-act="loot-done">繼續</button></div>`; },
    pick: () => { const row = run.loot.rows[run.picks]; return `<div class="hm-page"><header class="mid"><h2>選擇一張牌</h2></header><div class="pick-row n${row.cards.length}">${row.cards.map((id, i) => `<div class="pick" style="--i:${i}">${big(id, "take-card")}${linkLine(id)}</div>`).join("")}</div><footer><div class="mine">${schoolChips(run.deck)}</div><button type="button" class="quiet" data-act="pick-back">跳過</button></footer></div>`; },
    bossrelic: () => `<div class="hm-page"><header class="mid"><h2>選擇一個魔王遺物</h2></header><div class="relic-row">${run.picks.map(id => relicCard(id, "take-relic")).join("")}</div><footer><span></span><button type="button" class="quiet" data-act="skip-relic">跳過</button></footer></div>`,
    rest: () => { const n = Math.min(run.max - run.hp, sleepHeal()), noSleep = has("nightshift"), fusable = run.deck.filter(engine.canFuse).length, up = run.deck.some(engine.canUpgrade); return `<div class="hm-page rest"><header class="mid"><h2>休息處</h2><p>宿舍的沙發會吃零錢，但很好睡。</p></header><div class="rest-row">
        <button type="button" data-act="rest-sleep" ${noSleep ? "disabled" : ""}><span>${icon("rest")}</span><strong>休息</strong><small>${noSleep ? "夜班合約：不能休息" : `回復 ${n} 點生命`}</small></button>
        <button type="button" data-act="rest-up" ${up ? "" : "disabled"}><span>${icon("smash")}</span><strong>鍛鍊</strong><small>升級 1 張牌</small></button>
        <button type="button" data-act="rest-fuse" ${fusable > 1 ? "" : "disabled"}><span>${icon("ritual")}</span><strong>合成</strong><small>${fusable > 1 ? "2 張牌變成 1 張封面卡" : "需要 2 張流派牌"}</small></button></div></div>`; },
    shop: () => { const shop = run.shop, poor = cost => run.gold < cost ? "disabled" : "", tag = (item, extra = "") => `<div class="price ${run.gold < item.cost ? "poor" : ""} ${item.sale ? "sale" : ""}">${icon("coin")}${item.cost}${extra}</div>`; return `<div class="hm-page shop">${speaker("auntie", shop.say, "grin")}<div class="pick-row shop-cards">${shop.cards.map((item, i) => item ? `<div class="pick" style="--i:${i}">${big(item.id, "buy-card", `data-index="${i}" ${poor(item.cost)}`)}${tag(item)}</div>` : '<div class="pick sold"></div>').join("")}</div>
        <div class="shelf">${shop.relics.map((item, i) => item ? `<button type="button" data-act="buy-relic" data-index="${i}" ${poor(item.cost)} data-tip="${relicTip(item.id)}">${icon(item.id)}<span>${RELICS[item.id].name}</span>${tag(item)}</button>` : "<i></i>").join("")}${shop.potions.map((item, i) => item ? `<button type="button" data-act="buy-potion" data-index="${i}" ${run.potions.length >= slots() ? "disabled" : poor(item.cost)} data-tip="<b>${POTIONS[item.id].name}</b>${POTIONS[item.id].text}">${potionIcon(POTIONS[item.id].color)}<span>${POTIONS[item.id].name}</span>${tag(item)}</button>` : "<i></i>").join("")}
          <button type="button" class="trash" data-act="shop-remove" ${shop.removed || run.gold < removeCost() ? "disabled" : ""} data-tip="<b>移除一張牌</b>牌組越薄，好牌越常抽到。之後每次貴 25 金幣。">${icon("junk")}<span>${shop.removed ? "已使用" : "移除一張牌"}</span>${shop.removed ? "" : tag({ cost: removeCost() })}</button></div>
        <button type="button" class="go next" data-act="leave">離開</button></div>`; },
    event: () => { const event = EVENTS[run.event.id], { done } = run.event; return `<div class="hm-page event"><div class="event-pic" style="--c:${CAST[event.who].color}">${bust(event.who, done ? "grin" : "")}</div><div class="event-text"><h2>${event.title}</h2><p>${done ? done.say : event.text}</p>${done ? `${gotList(done.got)}<button type="button" class="choice" data-act="leave"><b>離開</b></button>`
        : event.choices.map((choice, i) => { const lock = lockChoice(choice); return `<button type="button" class="choice" data-act="event" data-index="${i}" ${lock ? "disabled" : ""}><b>${choice.name}</b><span>${lock || tellChoice(choice)}</span></button>`; }).join("")}</div></div>`; },
    drill: () => { const { opts, at, done } = run.drill; if (done) { const item = DRILLS[at]; return `<div class="hm-page event drill"><div class="event-pic" style="--c:${GROWTH[item.key].color}">${bust("hero", ["grin", "yell", "ouch"][done.grit])}<span class="prop">${itemPic(item.art)}</span></div><div class="event-text"><h2>${item.name}</h2><p>${item.say[done.grit]}</p>${gotList(done.got)}<button type="button" class="choice" data-act="leave"><b>離開</b></button></div></div>`; }
      if (at !== null) { const item = DRILLS[at]; return `<div class="hm-page event drill"><div class="event-pic" style="--c:${GROWTH[item.key].color}">${bust("hero")}<span class="prop">${itemPic(item.art)}</span></div><div class="event-text"><h2>${item.name}</h2><p>${item.line}</p>${GRIT.map((grit, i) => `<button type="button" class="choice" data-act="grit" data-index="${i}" ${grit.hp && run.hp <= grit.hp ? "disabled" : ""}><b>${grit.name}</b><span>${tell({ grow: { [item.key]: grit.grow }, heal: grit.heal, hp: grit.hp })} ${growHint(item.key, grit.grow)}</span></button>`).join("")}</div></div>`; }
      return `<div class="hm-page"><header class="mid"><h2>今天練什麼？</h2></header><div class="drill-row">${opts.map((i, n) => { const item = DRILLS[i]; return `<button type="button" class="drill-card" data-act="drill" data-index="${i}" style="--c:${GROWTH[item.key].color};--i:${n}"><span class="pic">${itemPic(item.art)}</span><strong>${item.name}</strong><p>${item.line}</p><em>${icon(item.key)}${GROWTH[item.key].name} ${run.grow[item.key]}<small>${growHint(item.key, 2)}</small></em></button>`; }).join("")}</div>${growTable(true)}</div>`; },
    over: () => `<div class="hm-page over ${run.cleared ? "cleared" : ""}"><div class="over-hero">${run.cleared && run.dream ? figure(run.dream, run.stage) : bust("hero", run.cleared ? "grin" : "ouch")}</div><div class="over-text"><small>${run.cleared ? `畢業典禮${run.dream ? `｜${FORMS[run.dream].stages[run.stage].name}` : ""}` : `倒在${ACTS[run.act - 1].name}`}</small><h2>${run.ending.title}</h2><p>${run.ending.text}</p>${run.ending.quote ? speaker(run.ending.quote[0], run.ending.quote[1]) : ""}${run.opened ? `<p class="grew">解鎖難度 ${run.opened}：${HEATS[run.opened]}</p>` : ""}
        <ul class="tally"><li><b>${floorOf()}</b>層</li><li><b>${run.wins}</b>場勝利</li><li><b>${run.elites}</b>名菁英</li><li><b>${run.deck.length}</b>張牌</li><li><b>${run.score}</b>分</li></ul>${growTable(true)}<button type="button" class="go" data-act="new-run">培養下一位新人</button></div></div>`,
  };
  const relicCard = (id, act) => `<button type="button" class="relic-card" data-act="${act}" data-id="${id}">${icon(id)}<strong>${RELICS[id].name}</strong><span>${cardFx.wordy(RELICS[id].text)}</span><i>${RELICS[id].joke}</i></button>`;
  const sleepHeal = () => Math.ceil(run.max * .3) + (has("pillow") ? 15 : 0);
  const sale = cost => Math.round(cost * (has("stamps") ? .5 : 1) * (run.grow.cha >= 3 ? .8 : 1)), removeCost = () => sale(run.purge);
  function stockShop() {
    const COST = { common: 50, uncommon: 75, rare: 150 }, about = n => Math.round(n * (.9 + Math.random() * .2)), cards = engine.rollCards(6, WEIGHTS.shop, run.deck, .1).map(id => ({ id, cost: sale(about(COST[card(id).rarity]) + (card(id).plus ? 25 : 0)) })), cheap = pick(cards);
    cheap.cost = Math.round(cheap.cost / 2); cheap.sale = true;
    run.shop = { removed: false, say: pick(["「看什麼看，買啊！」", "「這個今天特價，明天也特價。」", "「免費試吃在旁邊，一次一口，我有在算。」", "「缺什麼？缺錢我也沒有。」"]), cards, relics: freeRelics(3).map(id => ({ id, cost: sale(about(150)) })), potions: shuffled(Object.keys(POTIONS)).slice(0, 3).map(id => ({ id, cost: sale(about(50)) })) };
  }
  function deckGrid(act, allow = () => true, chosen = []) {
    const order = run.deck.map((id, index) => ({ id, index })).filter(item => allow(item.id)).sort((p, q) => (card(p.id).rarity === "basic") - (card(q.id).rarity === "basic") || String(card(p.id).school).localeCompare(String(card(q.id).school)) || p.id.localeCompare(q.id));
    return `<div class="deck-grid">${order.map(({ id, index }) => big(id, act, `data-index="${index}" ${chosen.includes(index) ? 'aria-pressed="true"' : ""}`)).join("") || "<p>沒有可以選的牌。</p>"}</div>`;
  }

  // ── 選路：一次只看眼前三個選擇，寫清楚要不要打、會拿到什麼 ──
  const BOSS_ROW = 15, bossOf = () => { const { ids } = ACTS[run.act - 1].boss[run.boss], lead = ids.find(id => FOES[id].boss); return { id: lead, name: teamName(ids.filter(id => FOES[id].boss)) }; };
  const facePic = id => foePic(FOES[id].art), plus = (mark, text) => `<li>${mark}${text}</li>`;
  const wants = node => node.type === "train" && Boolean(run.dream) && run.stage < 3 && FORMS[run.dream].keys.includes(node.train);
  function stopInfo(node) {
    const fight = FIGHTS.includes(node.type), group = fight ? groupOf(node) : null, foes = group ? [...new Set(group.ids)] : [], mate = foes.length ? `<span class="crowd n${Math.min(3, foes.length)}">${foes.slice(0, 3).map(facePic).join("")}</span>` : "";
    if (node.type === "train") { const { name } = GROWTH[node.train]; return { title: `練${name}`, sub: `對手：${teamName(group.ids)}`, pic: mate, color: GROWTH[node.train].color, tag: "要打", list: plus(icon(node.train), `${name} <b>+1</b>${wants(node) ? "<u>變身要練</u>" : ""}`) + plus(icon("deck"), "選 1 張新牌") + plus(icon("coin"), "金幣") }; }
    if (node.type === "elite") return { title: "打菁英", sub: `對手：${teamName(group.ids)}`, pic: mate, color: "#a3182c", tag: "很難打", hot: true, list: plus(icon("chest"), "<b>1 個遺物</b>") + plus(icon(group.train), `${GROWTH[group.train].name} <b>+2</b>`) + plus(icon("deck"), "選 1 張新牌") };
    if (node.type === "boss") return { title: teamName(group.ids.filter(id => FOES[id].boss)), sub: "這一幕的最後一關", pic: mate, color: "#5a1690", tag: "魔王", hot: true, list: plus(icon("grow"), "<b>變身進度 +3</b>") + plus(icon("chest"), "魔王遺物") + plus(icon("deck"), "稀有牌") };
    const card3 = (...arts) => `<span class="props">${arts.map(art => itemPic(art)).join("")}</span>`;
    return {
      story: { title: "突發事件", sub: "會遇到怪事，有好有壞", pic: '<span class="what">？</span>', color: "#7a45d0", tag: "不用打", list: plus(icon("story"), "看劇情，自己選結果") },
      drill: { title: "特訓", sub: "選一項能力來練", pic: card3("tire_flip"), color: "#159a8c", tag: "不用打", list: plus(icon("grow"), "能力 <b>+1 到 +3</b>") + plus(icon("heart"), "練越兇，越傷身體") },
      rest: { title: "休息處", sub: "三件事選一件做", pic: card3("nap_pod"), color: "#1b7fd6", tag: "不用打", list: plus(icon("heart"), `回復 <b>${Math.min(run.max - run.hp, sleepHeal())}</b> 點生命`) + plus(icon("smash"), "或升級 1 張牌") + plus(icon("ritual"), "或合成封面卡") },
      shop: { title: "福利社", sub: `你有 ${run.gold} 金幣`, pic: `<span class="crowd n1">${bust("auntie", "grin")}</span>`, color: "#e0457e", tag: "不用打", list: plus(icon("deck"), "買牌、遺物、藥水") + plus(icon("junk"), "丟掉一張爛牌") },
      chest: { title: "置物櫃", sub: "辦公室的貓藏的", pic: `<span class="crowd n1">${bust("cat")}</span>`, color: "#f0a51c", tag: "免費", list: plus(icon("chest"), "<b>1 個遺物</b>") + plus(icon("coin"), "金幣") },
    }[node.type];
  }
  // 鐵膝蓋給的建議：一次只說一個理由
  function adviceOf(open) {
    if (open.length < 2) return null;
    if (run.act === 1 && !run.at) { const first = open.find(wants) ?? open[0]; return [first, "三個選一個就好。白色那塊寫的，就是你會拿到的。"]; }
    const find = type => open.find(node => node.type === type), low = run.hp / run.max, train = open.find(wants) ?? find("train"), name = train && GROWTH[train.train].name;
    if (low < .45 && find("rest")) return [find("rest"), "你血快沒了。去躺一下，不丟臉。"];
    if (low < .4 && open.some(node => !FIGHTS.includes(node.type))) return [open.find(node => !FIGHTS.includes(node.type)), "你現在站都站不穩，挑不用打的。"];
    if (run.gold >= 170 && find("shop")) return [find("shop"), "錢放著不會變強，去買東西。"];
    if (low > .75 && run.visited.length > 6 && find("elite")) return [find("elite"), "你現在很能打，去搶遺物！"];
    if (train && wants(train)) return [train, `你想變身，就先把${name}練起來。`];
    if (find("drill") && low > .5) return [find("drill"), "特訓不用打，能力白白拿。"];
    return train ? [train, "先打一場，順便拿新牌。"] : [open[0], "閉著眼睛選這個就對了。"];
  }
  const railOf = () => { const now = run.at ? nodeOf(run.at).row + 1 : 0; return `<ol class="rail" aria-label="第 ${now + 1} 站，共 16 站">${Array.from({ length: BOSS_ROW }, (_, i) => `<li class="${i < now ? "past" : i === now ? "now" : ""} ${i === 8 ? "gift" : i === 14 ? "bed" : ""}">${i === 8 ? icon("chest") : i === 14 ? icon("rest") : i === now ? "" : ""}</li>`).join("")}<li class="end ${now === BOSS_ROW ? "now" : ""}">${facePic(bossOf().id)}</li></ol>`; };
  function mapPage() {
    const open = openNodes().map(nodeOf), advice = adviceOf(open), row = open[0]?.row ?? 0, title = open[0]?.type === "boss" ? "魔王在等你" : open.length === 1 ? "下一站" : "下一站去哪？";
    save();
    return `<div class="route act${run.act}">${globalThis.HeroMakerScenery.stage(run.act)}<div class="route-hero"></div>${formStrip()}
      <header><small>第 ${run.act} 幕　${ACTS[run.act - 1].name}</small><h2>${title}</h2></header>
      <div class="stops n${open.length}">${open.map((node, i) => { const info = stopInfo(node), good = advice?.[0] === node; return `<button type="button" class="stop ${node.type} ${info.hot ? "hot" : ""} ${good ? "good" : ""}" data-act="node" data-id="${node.id}" style="--c:${info.color};--i:${i}"><span class="stop-pic">${info.pic}<em>${info.tag}</em></span><strong>${info.title}</strong><small>${info.sub}</small><ul>${info.list}</ul>${good ? '<i class="tip-mark">推薦</i>' : ""}</button>`; }).join("")}</div>
      ${advice ? `<div class="route-tip">${bust("knee")}<q><b>鐵膝蓋</b>${advice[1]}</q></div>` : ""}
      <footer>${railOf()}<button type="button" class="quiet" data-act="mapview">看整條路</button></footer></div>`;
  }
  // 整條路：一站一欄，不用捲
  function wholeMap() {
    const open = new Set(openNodes()), now = run.at ? nodeOf(run.at).row + 1 : 0, rows = Array.from({ length: BOSS_ROW }, (_, row) => run.map.nodes.filter(node => node.row === row));
    return `<header><h2>第 ${run.act} 幕　${ACTS[run.act - 1].name}</h2><p>每一站選一個。走到最後就是魔王：${bossOf().name}。</p></header><div class="whole"><div class="lanes">${rows.map((list, row) => `<div class="lane ${row < now ? "past" : row === now ? "now" : ""}"><b>${row + 1}</b>${list.map(node => `<span class="spot ${node.type} ${run.visited.includes(node.id) ? "done" : ""} ${open.has(node.id) ? "open" : ""}" data-tip="<b>${node.type === "train" ? `練${GROWTH[node.train].name}` : NODE[node.type][0]}</b>${NODE[node.type][1]}">${icon(node.type === "train" ? node.train : node.type)}</span>`).join("")}</div>`).join("")}<div class="lane last"><span class="boss-face">${facePic(bossOf().id)}</span></div></div>
      <ul class="keys"><li class="fight">${icon("train")}五項能力＝練能力，要打</li><li class="fight">${icon("elite")}菁英，很難打</li>${["story", "drill", "rest", "shop", "chest"].map(key => `<li>${icon(key)}${NODE[key][0]}</li>`).join("")}</ul></div>`;
  }

  // ── 疊在上面的一層：牌組、挑牌、升級、合成、突破 ──
  let sheet = null, showUp = false;
  const SHEETS = {
    deck: () => `<header><h2>牌組（${run.deck.length}）</h2><div class="mine">${schoolChips(run.deck)}</div><button type="button" class="quiet" data-act="toggle-up">${showUp ? "查看原本" : "查看升級"}</button></header>${showUp ? `<div class="deck-grid">${run.deck.map(id => big(engine.canUpgrade(id) ? `${id}_up` : id)).join("")}</div>` : deckGrid("")}`,
    grow: () => `<header><h2>成長表</h2><p>練到 3、7、12 時突破。${run.dream ? "打倒魔王，變身進度 +3。" : ""}</p></header>${run.dream ? `<div class="form-row" style="--c:${FORMS[run.dream].color}">${FORMS[run.dream].stages.map((stage, i) => stage ? `<section class="${run.stage >= i ? "got" : ""} ${run.stage === i ? "now" : ""}">${figure(run.dream, i, run.stage !== i)}<div><h3>${run.stage >= i ? stage.name : "？？？"}</h3><small>${FORMS[run.dream].keys.map(key => `${icon(key)}${GROWTH[key].name}`).join("＋")} ${stage.need ? `共 ${stage.need}` : "開始"}</small><ul>${powerList(stage.powers)}</ul>${stage.card ? `<em>專屬牌：${card(stage.card).name}</em>` : ""}${run.stage >= i ? `<button type="button" class="see" data-act="demo" data-id="${run.dream}" data-stage="${i}">看他示範</button>` : ""}</div></section>` : "").join("")}</div>` : ""}<div class="grow-big">${KINDS.map(key => { const info = GROWTH[key], n = run.grow[key]; return `<section style="--c:${info.color}"><h3>${icon(key)}${info.name}<b>${n}</b></h3><ol>${info.steps.map(([step, name, text]) => `<li class="${n >= step ? "got" : ""}"><b>${step}</b><strong>${name}</strong><span>${text}</span></li>`).join("")}</ol></section>`; }).join("")}</div>${run.relics.length ? `<h3>遺物</h3><ul class="relic-list">${run.relics.map(id => `<li>${icon(id)}<span><b>${RELICS[id].name}</b>${cardFx.wordy(RELICS[id].text)}<i>${RELICS[id].joke}</i></span></li>`).join("")}</ul>` : ""}`,
    map: () => wholeMap(),
    pile: () => { const list = sheet.which === "draw" ? [...b.draw].sort((p, q) => p.id.localeCompare(q.id)) : sheet.which === "gone" ? b.gone : b.disc; return `<header><h2>${{ draw: "抽牌堆", disc: "棄牌堆", gone: "消耗堆" }[sheet.which]}（${list.length}）</h2><p>${{ draw: "這裡的順序不是抽牌順序。", disc: "抽牌堆抽完時，棄牌堆會洗回去。", gone: "消耗的牌在這場戰鬥不會再出現。" }[sheet.which]}</p></header><div class="deck-grid">${list.map(item => big(item.id)).join("")}</div>`; },
    upgrade: () => `<header><h2>選擇一張牌升級</h2></header>${deckGrid("up-pick", engine.canUpgrade)}`,
    compare: () => { const id = run.deck[sheet.index]; return `<div class="compare"><div class="side">${big(id)}</div><div class="mid"><i class="arrow"></i><button type="button" class="go" data-act="up-go">確認升級</button><button type="button" class="quiet" data-act="up-back">返回</button></div><div class="side after">${big(`${id}_up`)}${card(id).cost !== card(`${id}_up`).cost ? `<em>能量 ${card(id).cost} → ${card(`${id}_up`).cost}</em>` : ""}</div></div>`; },
    remove: () => `<header><h2>選擇一張牌移除</h2></header>${deckGrid("remove-pick")}`,
    copy: () => `<header><h2>選擇一張牌複製</h2></header>${deckGrid("copy-pick", id => card(id).rarity !== "junk")}`,
    swap: () => `<header><h2>選擇一張牌交出</h2></header>${deckGrid("swap-pick")}`,
    fuse: () => { const [first, second] = sheet.picks, made = second !== undefined ? engine.fuseResult(run.deck[first], run.deck[second]) : null, slot = index => index === undefined ? '<span class="slot">選一張</span>' : big(run.deck[index], "fuse-pick", `data-index="${index}"`);
      return `<header><h2>合成封面卡</h2><p>選擇 2 張流派牌。這 2 張會消失。</p></header><div class="fuse-bar">${slot(first)}<b>＋</b>${slot(second)}<b>＝</b>${made ? big(made) : '<span class="slot dark">封面卡</span>'}<button type="button" class="go" data-act="fuse-go" ${made ? "" : "disabled"}>確認合成</button></div>${deckGrid("fuse-pick", engine.canFuse, sheet.picks)}`; },
    reveal: () => { const info = card(sheet.id); return `<div class="reveal">${cardFx.poster(info)}<div class="tell"><h2>${info.name}</h2>${big(sheet.id)}${linkLine(sheet.id, true)}<button type="button" class="go" data-act="reveal-ok">加入牌組</button></div></div>`; },
    growpick: () => `<header class="mid"><h2>選擇一項成長 +${sheet.n}</h2></header><div class="grow-choice">${KINDS.map(key => `<button type="button" data-act="growpick" data-id="${key}" style="--c:${GROWTH[key].color}" ${run.grow[key] >= GROW_MAX ? "disabled" : ""}>${icon(key)}<strong>${GROWTH[key].name} ${run.grow[key]}<u>→ ${Math.min(GROW_MAX, run.grow[key] + sheet.n)}</u></strong><small>${growHint(key, sheet.n)}</small></button>`).join("")}</div>`,
    morph: () => { const { stages, color } = FORMS[run.dream], info = stages[sheet.stage]; return `<div class="morph ${run.dream} s${sheet.stage}" style="--c:${color}"><div class="morph-rays"></div><div class="morph-old">${figure(run.dream, sheet.stage - 1)}</div><div class="morph-new">${figure(run.dream, sheet.stage)}</div><div class="morph-flash"></div><div class="morph-text"><small>${["", "你的第一套裝備", "變身！", "完全變身！"][sheet.stage]}</small><h2>${info.name}</h2><p>${info.say}</p><ul>${Object.entries(info.powers).map(([key, n]) => `<li data-act="morph-show" data-id="${key}" role="button" tabindex="0"><b>${POWERS[key][0]}</b>${POWERS[key][1].replace("#", n)}</li>`).join("")}</ul><button type="button" class="go" data-act="break-ok">${["", "……好吧", "再來", "出發"][sheet.stage]}</button></div>${info.card ? `<div class="morph-card">${big(info.card)}<b>加入牌組</b></div>` : ""}</div>`; },
    // 示範場：英雄對沙包演給你看
    demo: () => {
      const { form, stage } = sheet, { stages, color, name, keys } = FORMS[form], pick = !run.dream, open = i => pick || run.stage >= i;
      return `<div class="demo ${form}" style="--c:${color}"><div class="demo-host"></div>
        <div class="demo-tabs">${stages.map((item, i) => item ? `<button type="button" class="${i === stage ? "on" : ""}" data-act="demo-stage" data-stage="${i}" ${open(i) ? "" : "disabled"}><small>${["", "第一天", `${keys.map(key => GROWTH[key].name).join("＋")} ${item.need}`, `${keys.map(key => GROWTH[key].name).join("＋")} ${item.need}`][i]}</small>${open(i) ? item.name : "？？？"}</button>` : "").join("")}</div>
        <div class="demo-list">${theatre.skills(form, stage).map((item, i) => `<button type="button" data-act="demo-skill" data-index="${i}"><b>${item.key === "card" ? "專屬牌：" : ""}${item.name}</b><span>${item.text}</span></button>`).join("")}</div>
        <div class="demo-foot">${pick ? `<button type="button" class="go" data-act="dream" data-id="${form}">就當${name}</button><button type="button" class="quiet" data-act="demo-other">看另一個</button>` : ""}<button type="button" class="quiet" data-act="demo-back">返回</button></div></div>`;
    },
    breakup: () => { const { key, step } = sheet, [, name, text] = GROWTH[key].steps.find(([n]) => n === step); return `<div class="breakup" style="--c:${GROWTH[key].color}"><div class="break-hero">${bust("hero", "grin")}</div><div><small>${icon(key)}${GROWTH[key].name} ${step} 突破！</small><h2>${name}</h2><p>${text}</p><button type="button" class="go" data-act="break-ok">太強了</button></div></div>`; },
  };
  const CLOSABLE = ["deck", "grow", "map", "pile", "upgrade", "remove", "fuse"];
  function openSheet(value) { sheet = value; drawSheet(); sheetBox.scrollTop = 0; }
  // ── 會動的英雄 ──（選目標、變身畫面；離開就收掉，畫布不會越積越多）
  const theatre = globalThis.HeroMakerDemo.create({ sfx, engine, calm });
  let cast = null;
  async function goLive(host, looks, options, then) {
    dropLive();
    const mine = cast = { host, line: null };
    try {
      const { mountLineup } = await import("./hero-maker-stage.mjs");
      if (cast !== mine || !host.isConnected) return;
      const layer = document.createElement("div"); layer.className = "live"; host.append(layer);
      mine.line = mountLineup(layer, looks, { sound: options.quiet ? null : (name, more) => sfx(name, more), ...options }); mine.line.setActive(true);
      requestAnimationFrame(() => requestAnimationFrame(() => { if (cast === mine) { host.classList.add("is-live"); then?.(mine.line); } }));
    } catch (error) { console.error("英雄動不起來，改用圖片", error); }
  }
  function dropLive() { cast?.line?.dispose(); cast?.host.classList.remove("is-live"); cast = null; }
  function sweepLive() { if (cast && !cast.host.isConnected) dropLive(); if (theatre.on && sheet?.mode !== "demo") theatre.stop(); }
  const VOICE = { fork: "fork", claw: "claw", rend: "rend", palm: "beam", core: "core", shell: "shell", regrow: "heal" };
  const showOff = (line, key) => line.act(0, key, { onStrike: (i, last) => { sfx(VOICE[key]); if (last && key !== "regrow" && key !== "shell") sfx("heavy"); } });
  // 變身完：把新招從頭到尾演一遍
  function parade(line, stage, from = 0) {
    const mine = cast, keys = Object.keys(FORMS[run.dream].stages[stage].powers), key = keys[from % keys.length], long = showOff(line, key);
    sheetBox.querySelectorAll(".morph-text li").forEach(item => item.classList.toggle("on", item.dataset.id === key));
    clearTimeout(parade.timer); parade.timer = setTimeout(() => { if (cast === mine && cast?.line) parade(line, stage, from + 1); }, long * 1000 + 1900);
  }
  function drawSheet() {
    sheetBox.hidden = !sheet;
    sheetBox.className = `hm-sheet ${sheet?.mode ?? ""}`;
    sheetBox.innerHTML = sheet ? SHEETS[sheet.mode]() + (CLOSABLE.includes(sheet.mode) && !sheet.must ? '<button type="button" class="close" data-act="sheet-close">返回</button>' : "") : "";
    sweepLive();
    if (sheet?.mode === "demo") {
      const mark = at => sheetBox.querySelectorAll(".demo-list button").forEach((node, i) => node.classList.toggle("on", i === at));
      void theatre.show(sheetBox.querySelector(".demo-host"), { form: sheet.form, stage: sheet.stage, look: lookAs(sheet.form, sheet.stage, !run.dream || run.stage !== sheet.stage) }, { change: mark });
    }
  }

  let armed = -1;
  function drawTop() {
    if (!run) return;
    const hp = run.screen !== "fight" ? run.hp : view && b === run.battle ? view.hhp : run.battle.hero.hp;
    topBar.innerHTML = `<span class="hp" data-tip="<b>生命</b>歸零時，這一輪就結束。">${icon("heart")}<b>${hp}/${run.max}</b></span><span class="gold" data-tip="<b>金幣</b>可以在福利社使用。">${icon("coin")}<b>${run.gold}</b></span>
      <span class="pots">${Array.from({ length: slots() }, (_, i) => { const id = run.potions[i]; return id ? `<button type="button" class="pot ${armed === i ? "armed" : ""}" data-act="potion" data-index="${i}" data-tip="<b>${POTIONS[id].name}</b>${POTIONS[id].text}" aria-label="${POTIONS[id].name}">${potionIcon(POTIONS[id].color)}</button>` : `<span class="pot none" data-tip="空的藥水欄位。">${potionIcon("none")}</span>`; }).join("")}${armed >= 0 && run.potions[armed] ? `<span class="pot-menu" style="--i:${armed}"><p><b>${POTIONS[run.potions[armed]].name}</b>${POTIONS[run.potions[armed]].text}</p><button type="button" data-act="drink" data-index="${armed}">喝下</button><button type="button" data-act="toss" data-index="${armed}">丟棄</button></span>` : ""}</span>
      <span class="floor">第 <b>${floorOf()}</b> 層</span><span class="tools"><button type="button" class="grow" data-act="grow" data-tip="成長表" aria-label="成長表">${icon("grow")}</button><button type="button" class="map" data-act="mapview" data-tip="地圖" aria-label="地圖">${icon("map")}</button><button type="button" class="deck" data-act="deck" data-tip="牌組" aria-label="牌組">${icon("deck")}<b>${run.deck.length}</b></button></span>
      ${run.relics.length ? `<span class="rels">${run.relics.map(id => `<span class="rel" data-id="${id}" data-tip="${relicTip(id)}">${icon(id)}</span>`).join("")}</span>` : ""}`;
    topBar.hidden = ["dream", "school", "scene", "over"].includes(run.screen);
    frame.classList.toggle("has-relics", run.relics.length > 0 && !topBar.hidden);
  }
  function stageOn() { const on = run.screen === "fight" && !document.querySelector(".meta-layer.open"); arena?.setActive(on); fx?.setActive(on); }
  function render(fresh = false) {
    const fight = run.screen === "fight";
    tipBox.hidden = true; armed = -1;
    battleBox.hidden = !fight;
    if (fight && battleBox.dataset.set !== String(run.act)) { battleBox.dataset.set = run.act; battleBox.querySelector(".hm-sky").innerHTML = globalThis.HeroMakerScenery.wall(run.act); battleBox.querySelector(".hm-floor").innerHTML = globalThis.HeroMakerScenery.floor(run.act); }
    screenBox.hidden = fight;
    drawTop(); drawSheet(); stageOn();
    if (fight) { void openBattle(fresh); return; }
    fighting = false; token += 1; meta?.music("day");
    screenBox.className = `hm-screen on-${run.screen}`;
    screenBox.innerHTML = SCREENS[run.screen]();
    screenBox.scrollTop = 0; sweepLive();
    if (run.screen === "dream") void goLive(screenBox.querySelector(".dream-row"), Object.keys(FORMS).map(key => lookAs(key, 3, true)), { quiet: true, turns: [.42, .3], tall: 3.35, floor: .17, shift: [.09, .1] });
    if (run.screen === "map" && run.dream) void goLive(screenBox.querySelector(".route-hero"), [lookAs(run.dream, run.stage)], { turns: [.4], tall: 3.7, floor: .16, shift: [0] });
    if (run.screen === "scene") typeLine();
    cardFx.dress(heroLook, true);
  }
  // 對話一個字一個字出來；點一下先全部出現，再點才換下一句
  let typing = null;
  function typeLine() {
    clearInterval(typing); typing = null;
    const box = screenBox.querySelector(".line p");
    if (!box || calm()) return;
    const text = box.textContent;
    box.innerHTML = [...text].map(letter => `<span>${letter}</span>`).join("");
    const letters = [...box.children];
    let i = 0;
    typing = setInterval(() => { letters[i++]?.classList.add("on"); if (i % 2) sfx("type"); if (i >= letters.length) { clearInterval(typing); typing = null; } }, 26);
  }
  function sceneNext(skip) {
    if (typing && !skip) { clearInterval(typing); typing = null; screenBox.querySelectorAll(".line p span").forEach(node => node.classList.add("on")); return; }
    clearInterval(typing); typing = null;
    const { id, then } = run.scene;
    if (skip || run.scene.line >= SCENES[id].lines.length - 1) { run.scene = null; sfx("click"); AFTER[then](); return; }
    run.scene.line += 1; save(); render();
  }

  // 選到牌：蓋章一樣拍進牌組
  async function slam(button) { sfx("draw"); sfx("hammer", 1); button.closest(".pick, .deck-grid, .relic-row, .school-grid")?.classList.add("chosen"); button.classList.add("slam"); screenBox.inert = true; await wait(calm() ? 60 : 430); screenBox.inert = false; bounce(topBar.querySelector(".deck")); }
  // 升級：敲三下，越敲越高，最後換成新牌
  async function hammer(index) {
    const id = run.deck[index], side = sheetBox.querySelector(".compare"), { from } = sheet;
    if (!side || !engine.canUpgrade(id)) return;
    sheetBox.inert = true;
    run.deck[index] = `${id}_up`;
    note(`升級：${card(id).name}`);
    side.className = "compare forging";
    side.innerHTML = `<div class="side anvil">${big(id)}</div>`;
    const anvil = side.firstElementChild;
    for (let i = 0; i < 3; i++) { await wait(calm() ? 60 : 210); sfx("hammer", i * 2); anvil.classList.remove("struck"); void anvil.offsetWidth; anvil.classList.add("struck"); sparks(anvil, 7 + i * 5); }
    await wait(calm() ? 60 : 160);
    sfx("shine");
    anvil.className = "side anvil done";
    anvil.innerHTML = `${big(`${id}_up`)}<strong class="stamp">升級！</strong>`;
    sparks(anvil, 24);
    await wait(calm() ? 500 : 1050);
    sheetBox.inert = false;
    closeSheet(from, { grow: [], cards: [`${id}_up`], items: [] });
  }
  function sparks(parent, count) { if (calm()) return; for (let i = 0; i < count; i++) { const node = document.createElement("i"), a = Math.random() * 6.28, r = 9 + Math.random() * 16; node.className = "spark"; node.style.cssText = `--dx:${Math.cos(a) * r}cqw;--dy:${Math.sin(a) * r}cqw;--s:${.6 + Math.random() * 1.3}cqw;--h:${["#ffcf1f", "#fffdf5", "#ff7a3d"][i % 3]}`; parent.append(node); setTimeout(() => node.remove(), 620); } }
  // 挑完牌：事件接結果，福利社留在店裡，休息處就回地圖
  function closeSheet(from, got) { sheet = null; if (from === "event") finishEvent(run.event.say, got); else if (run.screen === "shop") { save(); render(); } else go("map"); }

  async function action(button) {
    const { act, id } = button.dataset, index = Number(button.dataset.index);
    if (!run || button.getAttribute("aria-disabled") === "true") return;
    if (!["potion", "drink", "toss"].includes(act) && armed >= 0) { armed = -1; drawTop(); }
    const toggle = mode => { if (sheet && !CLOSABLE.includes(sheet.mode) || sheet?.must) return; sfx("click"); openSheet(sheet?.mode === mode ? null : { mode }); };
    if (act === "deck" || act === "grow") toggle(act);
    else if (act === "mapview") toggle("map");
    else if (act === "toggle-up") { showUp = !showUp; sfx("click"); drawSheet(); }
    else if (act === "pile") { if (b && !playing) { sfx("click"); openSheet({ mode: "pile", which: id }); } }
    else if (act === "sheet-close") { sfx("click"); openSheet(null); }
    else if (act === "potion") { armed = armed === index ? -1 : index; sfx("click"); drawTop(); tipBox.hidden = true; }
    else if (act === "toss") { note(`丟棄${POTIONS[run.potions[index]].name}`); run.potions.splice(index, 1); armed = -1; sfx("turn"); save(); run.screen === "loot" ? render() : drawTop(); }
    else if (act === "drink") {
      const potion = run.potions[index], out = run.screen !== "fight";
      if (!potion || (out ? run.screen === "over" : !fighting || playing)) return;
      if (out && potion !== "sports") { floater("只能在戰鬥中使用"); return; }
      armed = -1; run.potions.splice(index, 1); sfx("potion"); arena?.act("hero", "eat"); note(`喝下${POTIONS[potion].name}`);
      if (out) { heal(Math.ceil(run.max * .2)); save(); render(); } else { engine.drink(b, potion); drawTop(); commit(); }
    }
    else if (act === "scene-next" || act === "scene-skip") sceneNext(act === "scene-skip");
    else if (act === "demo") { sfx("click"); openSheet({ mode: "demo", form: id, stage: Number(button.dataset.stage), back: sheet }); }
    else if (act === "demo-stage") { sfx("click"); openSheet({ ...sheet, stage: Number(button.dataset.stage) }); }
    else if (act === "demo-other") { sfx("click"); openSheet({ ...sheet, form: sheet.form === "claw" ? "mech" : "claw" }); }
    else if (act === "demo-skill") { sfx("pick"); theatre.play(index); }
    else if (act === "demo-back") { sfx("click"); openSheet(sheet.back ?? null); }
    else if (act === "morph-show") { if (cast?.line) { sfx("pick"); parade(cast.line, sheet.stage, Object.keys(FORMS[run.dream].stages[sheet.stage].powers).indexOf(id)); } }
    else if (act === "dream") {
      button.classList.add("slam"); sfx("hammer", 2); sfx("crit"); sheetBox.inert = true; await wait(calm() ? 60 : 480); sheetBox.inert = false; sheet = null;
      run.dream = id; note(`目標：${FORMS[id].name}`); run.screen = run.school ? "map" : "school";
      for (const key of FORMS[id].keys) gainGrow(key, 1);
      save(); render(); nextBreak();
    }
    else if (act === "school") { button.classList.add("slam"); sfx("hammer", 2); sfx("crit"); screenBox.inert = true; await wait(calm() ? 60 : 480); screenBox.inert = false; run.school = id; run.deck = engine.starter(id); gainGrow(SCHOOLS[id].grow, 1); if (run.heat >= 3) run.hp = Math.max(1, run.hp - 10); note(`選擇${SCHOOLS[id].name}`); play("a1open", "teach"); }
    else if (act === "lesson-ok") { sfx("click"); nextStep(); teachOn(); save(); }
    else if (act === "lesson-next") { sfx("click"); if (run.lesson.n >= lessonList().length - 1) endLessons(); else { run.lesson.n += 1; run.lesson.step = 0; openLesson(); } }
    else if (act === "lesson-skip") { sfx("click"); endLessons(); }
    else if (act === "node") { if (!nextBreak()) void walk(id); }        // 還有沒看完的變身或突破，先演完再走
    else if (act === "loot") {
      const row = run.loot.rows[index];
      if (!row || row.taken) return;
      if (row.kind === "card") { run.picks = index; sfx("click"); go("pick"); return; }
      if (row.kind === "grow" && row.any) { sfx("click"); openSheet({ mode: "growpick", n: row.n, row: index }); return; }
      if (row.kind === "potion" && run.potions.length >= slots()) return;
      row.taken = true;
      let grown = [];
      if (row.kind === "gold") { gainGold(row.n); sfx("coin"); } else if (row.kind === "relic") { gainRelic(row.id); sfx("shine"); } else if (row.kind === "potion") { run.potions.push(row.id); sfx("potion"); } else { const n = gainGrow(row.key, row.n); if (n) grown = [[row.key, n]]; sfx("train"); }
      save(); render(); cheer(grown);
    }
    else if (act === "loot-done") { sfx("click"); const before = run.breaks.length; doneLoot(); if (run.breaks.length > before || run.breaks.length) nextBreak(); }
    else if (act === "growpick") { const n = gainGrow(id, sheet.n), { row } = sheet; if (run.loot) run.loot.rows[row].taken = true; sfx("train"); sheet = null; save(); render(); cheer([[id, n]]); }
    else if (act === "break-ok") { run.breaks.shift(); sfx("click"); sheet = null; if (!nextBreak()) { save(); if (run.screen !== "fight") render(); else drawSheet(); } }
    else if (act === "take-card") { const row = run.loot.rows[run.picks]; if (row.taken) return; row.taken = true; await slam(button); run.deck.push(id); note(`獲得牌：${card(id).name}`); go("loot"); }
    else if (act === "pick-back") { sfx("click"); go("loot"); }
    else if (act === "leave") { sfx("click"); go("map"); }
    else if (act === "take-relic") { if (!run.picks.includes(id) || has(id)) return; await slam(button); gainRelic(id); play(`a${run.act}end`, "act"); }
    else if (act === "skip-relic") { sfx("click"); play(`a${run.act}end`, "act"); }
    else if (act === "rest-sleep") { if (has("nightshift")) return; heal(sleepHeal()); sfx("heal"); note("休息"); go("map"); }
    else if (act === "rest-up") { sfx("click"); openSheet({ mode: "upgrade" }); }
    else if (act === "rest-fuse") { sfx("click"); openSheet({ mode: "fuse", picks: [] }); }
    else if (act === "up-pick") { sfx("pick"); openSheet({ mode: "compare", index, back: sheet, from: sheet.from }); }
    else if (act === "up-back") { sfx("click"); openSheet(sheet.back ?? null); }
    else if (act === "up-go") void hammer(sheet.index);
    else if (act === "remove-pick") { const { from } = sheet, [gone] = run.deck.splice(index, 1); sfx("eat"); note(`移除：${card(gone).name}`); if (run.screen === "shop") { run.gold -= removeCost(); run.purge += 25; run.shop.removed = true; } closeSheet(from, { grow: [], cards: [], items: [["junk", `移除「${card(gone).name}」`]] }); }
    else if (act === "copy-pick") { const { from } = sheet; run.deck.push(run.deck[index]); note(`複製：${card(run.deck[index]).name}`); sfx("shine"); closeSheet(from, { grow: [], cards: [run.deck[index]], items: [] }); }
    else if (act === "swap-pick") { const { from } = sheet, [gone] = run.deck.splice(index, 1), got = drawFrom(mainSchool(), Math.random() < .35 ? "rare" : "uncommon"); run.deck.push(got); note(`${card(gone).name} 換成 ${card(got).name}`); sfx("shine"); closeSheet(from, { grow: [], cards: [got], items: [["junk", `交出「${card(gone).name}」`]] }); }
    else if (act === "heat") { run.heat = Math.min(index, topHeat()); sfx("click"); save(); render(); }
    else if (act === "fuse-pick") { const picks = sheet.picks; sheet.picks = picks.includes(index) ? picks.filter(item => item !== index) : [...picks, index].slice(-2); sfx(sheet.picks.length === 2 ? "chain" : "pick", 3); drawSheet(); }
    else if (act === "fuse-go") {
      const [first, second] = sheet.picks, made = engine.fuseResult(run.deck[first], run.deck[second]);
      if (!made) return;
      sheetBox.inert = true; sheetBox.querySelector(".fuse-bar").classList.add("smash"); sfx("hammer", 0); await wait(calm() ? 60 : 420); sheetBox.inert = false;
      run.deck = run.deck.filter((_, i) => i !== first && i !== second).concat(made);
      note(`合成：${card(made).name}`); run.screen = "map"; save(); sfx("heavy"); sfx("shine"); openSheet({ mode: "reveal", id: made });
    }
    else if (act === "reveal-ok") { sfx("click"); go("map"); }
    else if (act === "buy-card" || act === "buy-relic" || act === "buy-potion") {
      const list = run.shop[`${act.slice(4)}s`], item = list[index];
      if (!item || run.gold < item.cost || (act === "buy-potion" && run.potions.length >= slots())) return;
      list[index] = null; run.gold -= item.cost;
      if (act === "buy-card") { await slam(button); run.deck.push(item.id); note(`購買：${card(item.id).name}`); } else { sfx("coin"); act === "buy-relic" ? gainRelic(item.id) : run.potions.push(item.id); }
      save(); render();
    }
    else if (act === "shop-remove") { sfx("click"); openSheet({ mode: "remove" }); }
    else if (act === "event") choose(index);
    else if (act === "drill") { sfx("click"); run.drill.at = index; run.met.push(`d${index}`); save(); render(); }
    else if (act === "grit") { if (run.drill.done) return; const grit = GRIT[index], item = DRILLS[run.drill.at]; note(`特訓「${item.name}」${grit.name}`); if (index === 2) run.tough += 1; run.drill.done = { grit: index, got: apply({ hp: grit.hp, heal: grit.heal, grow: { [item.key]: grit.grow } }) }; sfx("train"); sfx("muscle"); save(); render(); cheer(run.drill.done.got.grow); }
    else if (act === "new-run") { const { graduated } = run; newRun(run.runNumber + 1); save(); render(); if (graduated) void meta?.showGraduation(); }
  }
  frame.addEventListener("click", event => { const button = event.target.closest("[data-act]"); if (button && !button.disabled && !event.target.closest(".meta-layer")) void action(button); });
  frame.addEventListener("keydown", event => { if ((event.key === " " || event.key === "Enter") && event.target.matches(".hm-scene")) { event.preventDefault(); sceneNext(false); } });
  frame.addEventListener("dragstart", event => event.preventDefault());

  // 直拿手機時畫面轉了 90 度，瀏覽器不會幫忙捲動：自己跟著手指捲，放手後再滑一段
  const markTurned = () => frame.classList.toggle("turned", turned());
  markTurned(); globalThis.addEventListener("resize", markTurned);
  let pan = null, slide = 0, swiped = 0;
  const scroller = node => { for (let box = node; box && box !== frame; box = box.parentElement) if (box.scrollHeight > box.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(box).overflowY)) return box; return null; };
  frame.addEventListener("pointerdown", event => {
    cancelAnimationFrame(slide); pan = null;
    if (event.pointerType !== "touch" || !turned() || event.target.closest(".meta-layer")) return;
    const box = scroller(event.target);
    if (box) pan = { box, id: event.pointerId, y: inside(event.clientX, event.clientY)[1], from: box.scrollTop, speed: 0, last: performance.now(), moved: false };
  }, true);
  frame.addEventListener("pointermove", event => {
    if (!pan || pan.id !== event.pointerId) return;
    const y = inside(event.clientX, event.clientY)[1], way = (pan.y - y) * frame.clientHeight, now = performance.now();
    if (!pan.moved && Math.abs(way) < 8) return;
    const before = pan.box.scrollTop;
    pan.moved = true; pan.box.scrollTop = pan.from + way;
    pan.speed = pan.speed * .6 + (pan.box.scrollTop - before) / Math.max(1, now - pan.last) * .4; pan.last = now;
  }, true);
  const letGo = event => {
    if (!pan || pan.id !== event.pointerId) return;
    const { box, moved } = pan;
    let { speed } = pan, last = performance.now();
    pan = null;
    if (!moved) return;
    swiped = last;
    const glide = now => { box.scrollTop += speed * (now - last); speed *= .95 ** ((now - last) / 16); last = now; if (Math.abs(speed) > .03) slide = requestAnimationFrame(glide); };
    slide = requestAnimationFrame(glide);
  };
  frame.addEventListener("pointerup", letGo, true); frame.addEventListener("pointercancel", letGo, true);
  // 剛捲完放手不算點擊，才不會誤走一步
  document.addEventListener("click", event => { if (performance.now() - swiped < 120) { event.stopPropagation(); event.preventDefault(); } }, true);

  // ── 開始 ──
  run = store.load()?.run ?? null;
  if (!run) newRun();
  run.stage ??= 0; run.dream ??= null;
  if (!run.dream && ["map", "school"].includes(run.screen)) run.screen = "dream";      // 舊的進度還沒選過目標
  globalThis.addEventListener("hero-base-changed", () => { arena?.update(heroLook()); cardFx.dress(heroLook, true); for (const key of [...busts.keys()]) if (key.startsWith("hero|")) busts.delete(key); if (run.screen !== "fight") render(); });
  // 標題、設定蓋住時 3D 不用跑
  new MutationObserver(stageOn).observe($(".meta-layer") ?? frame, { attributes: true, attributeFilter: ["class"] });
  render(false);
})();
