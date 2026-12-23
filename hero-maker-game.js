// 主程式：一輪養成的流程（選流派→地圖→打架→選牌→強化／合成）和戰鬥畫面。
// 規則全在 engine；戰鬥時先算完，再把 engine 吐出來的事件一個一個演出來。
(() => {
  "use strict";
  const engine = globalThis.HeroMakerEngine, rules = globalThis.HeroMakerRules, store = globalThis.HeroMakerSave, meta = globalThis.HeroMakerMeta, cardFx = globalThis.HeroMakerCardFx;
  const { SCHOOLS, RELICS, POTIONS, POWERS, FOES, ACTS, card } = engine;
  const $ = selector => document.querySelector(selector);
  const frame = $("#gameFrame"), battleBox = $("#hmBattle"), screenBox = $("#hmScreen"), sheetBox = $("#hmSheet"), topBar = $("#hmTop"), tipBox = $("#hmTip"), handBox = $("#hmHand");
  const pick = list => list[Math.floor(Math.random() * list.length)], between = (low, high) => low + Math.floor(Math.random() * (high - low + 1));
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sfx = (name, step = 0) => meta?.sfx(name, step);
  const bag = () => run.relics.includes("bag") ? 5 : 3;

  // ── 一輪 ──
  let run = null, log = [];
  globalThis.HeroMakerLog = () => log;
  const note = text => { log.push(`第 ${run.act} 幕｜${text}`); if (log.length > 200) log.shift(); };
  const save = () => { if (run) store.save(run); };
  // 難度：破關一次開一級，前面的規則會一直疊上去
  const HEATS = ["一般", "強敵更硬", "怪人打更痛", "開局少 10 血", "打完魔王只回一點血", "魔王更硬"], HEAT_KEY = "hero-maker-heat";
  const topHeat = () => { try { return Math.min(HEATS.length - 1, Math.max(0, Number(globalThis.HeroMakerStore.getItem(HEAT_KEY)) || 0)); } catch { return 0; } };
  const drawBoss = act => pick(ACTS[act - 1].boss.map((_, i) => i));
  function newRun(runNumber = 1) {
    const max = 72 + (meta?.perks().hp ?? 0);
    run = { v: 4, runNumber, screen: "school", act: 1, map: rules.buildMap(), at: null, visited: [], school: null, deck: [], relics: [], potions: ["sports"], hp: max, max, gold: 50,
      parts: rules.createFreshParts(), costume: null, removed: 0, wins: 0, elites: 0, bosses: 0, best: 0, seen: [], lastFoe: null, todo: [], reward: null, shop: null, event: null, battle: null, fed: [], boss: drawBoss(1), heat: 0, pity: 0, sip: 0, ambush: false, met: [] };
    log = [];
  }
  function heroLook() {
    const look = rules.getHeroAppearance(run.parts), physique = look.physique;
    physique.base = meta?.base() ?? { body: "male", species: "human" };
    const fresh = rules.getCostume(run.parts, physique.base, physique.route, physique.powers);
    if (physique.tier >= 2 && !run.costume) run.costume = fresh;
    physique.costume = run.costume ?? fresh;
    return look;
  }
  // 出過的牌會留在身體上：每場每種牌算一次
  function grow(id) {
    const base = card(id).base;
    if (run.fed.includes(base)) return;
    const old = rules.CARD_BY_ID[card(id).art ?? base] ?? (card(id).cover === "muscle" ? rules.CARD_BY_ID.iron_spinach : null);
    if (!old?.effect) return;
    run.fed.push(base);
    const part = run.parts[old.targets[(run.fed.length + run.wins) % old.targets.length]];
    rules.applyCardEffect(part, { ...old.effect, strain: 0 });
    rules.trackDiet(part, old);
  }

  // ── 擂台 ──
  let arena = null, fx = null, arenaReady = null;
  async function readyArena() {
    if (arenaReady) return arenaReady;
    fx = globalThis.HeroMakerBattleFx.mount($("#hmFx"));
    fx.onFrame = aimFx;
    arenaReady = import("./hero-maker-stage.mjs").then(({ mountBattleArena }) => { arena = mountBattleArena($("#hmArena"), heroLook()); }).catch(error => console.error("3D 擂台載入失敗，改用平面", error));
    return arenaReady;
  }
  const HAIR = ["sidepart", "spiky", "slick", "mohawk", "ponytail", "afro", "long", "buns", "bald"];
  function foeLook(day) {
    const seed = n => { const x = Math.sin(day * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
    const size = .5 + (day > 10 ? day % 5 + 2 : day) * .28, part = n => ({ size: seed(n) * size, length: seed(n + 7) * size * .5, effectId: "neutral", color: null });
    return { head: part(1), arms: part(2), core: part(3), butt: { ...part(4), size: part(4).size * .5 }, legs: part(5),
      physique: { muscle: Math.min(1, .2 + seed(8) * .4 + day * .05), belly: Math.max(0, Math.min(1, seed(9) * 1.1 - .2)), tier: day >= 7 ? 3 : 2, route: seed(10) > .5 ? "academy" : "comic", hairStyle: HAIR[Math.floor(seed(11) * HAIR.length)],
        powers: day >= 4 ? [["blast", "engine", "harden", "web", "armor", "hammer", "rage", "claws", "shield", "hover"][Math.floor(seed(14) * 10)]] : [],
        base: { body: ["male", "female", "neutral"][Math.floor(seed(12) * 3)], species: ["human", "human", "wolf", "cat", "rabbit"][Math.floor(seed(13) * 5)] } } };
  }

  // ── 小提示：有 data-tip 的東西，滑過去或點一下就說明 ──
  function showTip(target) {
    if (!target && lifted !== null) return;                      // 正在看某張牌：旁邊的關鍵字說明留著
    const text = target?.dataset.tip;
    tipBox.hidden = !text;
    if (!text) return;
    tipBox.innerHTML = cardFx.wordy(text);
    const [x, y] = local(target, .5, 1), [, top] = local(target, .5, 0);
    tipBox.style.left = `${Math.min(84, Math.max(16, x * 100))}%`;
    tipBox.classList.toggle("above", y > .7);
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
  const chip = (kind, glyph, n, tip) => `<span class="st ${kind}" data-tip="${tip}"><i>${glyph}</i><b>${n}</b></span>`;

  // 每隻怪人一塊：頭上寫牠下一招，腳下是血條；點牠就改瞄牠
  const foesBox = $("#hmFoes");
  function intentHtml(it) {
    if (!it) return "";
    const parts = [];
    if (it.times) parts.push(`<b class="hit" data-tip="下一招「${it.name}」：打你 ${it.each}${it.times > 1 ? `，連打 ${it.times} 下` : ""}">打 ${it.each}${it.times > 1 ? `<small>×${it.times}</small>` : ""}</b>`);
    if (it.block) parts.push(`<b class="def" data-tip="下一招「${it.name}」：幫自己擋 ${it.block}">擋 ${it.block}</b>`);
    if (it.str) parts.push(`<b class="buff" data-tip="下一招「${it.name}」：之後每一下多打 ${it.str}">力量 +${it.str}</b>`);
    if (it.allStr) parts.push(`<b class="buff" data-tip="下一招「${it.name}」：所有怪人每一下多打 ${it.allStr}">全隊力量 +${it.allStr}</b>`);
    if (it.allBlock) parts.push(`<b class="def" data-tip="下一招「${it.name}」：所有怪人都擋 ${it.allBlock}">全隊擋 ${it.allBlock}</b>`);
    if (it.junk) parts.push(`<b class="junk" data-tip="把打不出去的痠痛牌塞進你的牌堆，抽到會佔一格，回合結束就消失">塞 ${it.junk} 張痠痛</b>`);
    if (it.wait) parts.push('<b class="buff" data-tip="這回合不打人，下一招會很痛">蓄力中</b>');
    return parts.join("");
  }
  const pct = (n, max) => `${Math.max(0, Math.min(100, n / max * 100))}%`;
  function drawUnits(preview = null) {
    const incoming = view.over ? 0 : view.foes.reduce((sum, foe, i) => { const it = view.intents[i]; return sum + (foe.hp > 0 && !foe.frozen && it && !preview?.kills[i] && !preview?.freeze[i] ? it.each * it.times : 0); }, 0);
    const leak = Math.max(0, incoming - view.hb - (preview?.block ?? 0)), group = b.foes.length > 1;
    $("#hmHero").innerHTML = `<div class="hp"><u style="width:${pct(view.hhp, b.hero.max)}"></u><i style="width:${pct(view.hhp - leak, b.hero.max)}"></i><b>${view.hhp} / ${b.hero.max}</b>${view.hb ? `<em class="shield" data-tip="擋：先扣這個才扣血">${view.hb}</em>` : ""}</div>
      <div class="sts">${view.str ? chip("str", "力", view.str, `力量 ${view.str}：你的每一下攻擊多打 ${view.str}`) : ""}${leak ? `<span class="st leak">會扣 ${leak} 血</span>` : incoming ? '<span class="st safe">全部擋住</span>' : ""}</div>`;
    view.foes.forEach((foe, i) => {
      const box = foesBox.children[i], info = FOES[b.foes[i].id], max = b.foes[i].max, gone = foe.hp <= 0, lose = gone ? 0 : preview?.lost[i] ?? 0, kill = preview?.kills[i], tick = foe.burn;
      box.classList.toggle("gone", gone);
      box.classList.toggle("aimed", !gone && group && (preview?.all || view.aim === i));
      box.querySelector(".body").innerHTML = gone ? "" : `<div class="hp"><u style="width:${pct(foe.hp, max)}"></u><i style="width:${pct(foe.hp - (lose || tick), max)}" class="${lose ? "aim" : tick ? "burning" : ""}"></i><b>${foe.hp} / ${max}</b>${foe.block ? `<em class="shield" data-tip="怪人的擋：要先打掉才扣得到血">${foe.block}</em>` : ""}</div>
        <div class="sts"><strong>${info.name}</strong>${foe.burn ? chip("burn", "火", foe.burn, `燃燒 ${foe.burn}：怪人回合先被燒 ${foe.burn} 血`) : ""}${foe.chill || foe.frozen ? `<span class="st chill" style="--fill:${pct(foe.chill, foe.limit)}" data-tip="冰凍疊到 ${foe.limit} 就結凍，怪人停一回合"><i>冰</i><b>${foe.frozen ? "結凍" : `${foe.chill}/${foe.limit}`}</b></span>` : ""}${foe.str ? chip("fstr", "力", foe.str, `怪人每一下多打 ${foe.str}`) : ""}</div>
        ${lose || kill ? `<div class="aim-num ${kill ? "kill" : ""}">${kill ? "打倒！" : `−${lose}`}</div>` : ""}`;
      const plan = box.querySelector(".hm-intent"), html = gone || view.over ? "" : foe.frozen ? '<b class="ice" data-tip="這回合停住不能動，你打牠的傷害 ×1.5">結凍</b>' : intentHtml(view.intents[i]);
      if (plan.dataset.html !== html) { plan.dataset.html = html; plan.innerHTML = html; }
    });
  }
  function layFoes() {
    foesBox.className = `hm-foes n${b.foes.length}`;
    foesBox.innerHTML = b.foes.map((foe, i) => `<div class="hm-unit foe" data-i="${i}"><button type="button" class="foe-hit" data-foe="${i}" aria-label="瞄準${FOES[foe.id].name}"></button><div class="hm-intent"></div><i class="aim-mark" aria-hidden="true"></i><div class="body"></div></div>`).join("");
    placed = "";
    aimFx();
  }
  // 血條、下一招跟著 3D 怪人站的位置走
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
  const drawPowers = () => { $("#hmPowers").innerHTML = Object.entries(b.powers).map(([key, n]) => { const [name, text, school] = POWERS[key]; return `<span class="pw" data-key="${key}" data-tip="${text.replace("#", n)}" style="--c:${SCHOOLS[school].color}"><i>${name}</i>${key.startsWith("keep") ? "" : `<b>${n}</b>`}</span>`; }).join(""); };
  function drawMeters() {
    $("#hmEnergy").innerHTML = `<b>${view.energy}</b><small>能量</small>`;
    $("#hmEnergy").classList.toggle("empty", !view.energy);
    $("#hmDraw").innerHTML = `<b>${view.counts[0]}</b><small>牌堆</small>`;
    $("#hmDisc").innerHTML = `<b>${view.counts[1]}</b><small>用過</small>`;
    $("#hmGone").hidden = !view.counts[2];
    $("#hmGone").innerHTML = `消失 <b>${view.counts[2]}</b>`;
  }
  function drawChain() {
    const box = $("#hmChain");
    box.innerHTML = view.played ? `<span class="combo ${view.played % 3 === 0 ? "third" : ""}">連擊 <b>${view.played}</b></span>${view.extra ? `<span class="extra">多抽 <b>${view.extra}</b></span>` : ""}${chain > 1 ? `<span class="links" style="--n:${Math.min(chain, 14)}">連鎖 ×<b>${chain}</b></span>` : ""}${dealt ? `<span class="sum">打了 <b>${dealt}</b></span>` : ""}` : "";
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
      node.setAttribute("aria-label", `${info.name}，${info.locked ? "打不出去" : `能量 ${info.cost}`}，${node.querySelector(".hc-text").textContent}`);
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
    if (words) { tipBox.innerHTML = words; const x = parseFloat(cards.get(u).style.getPropertyValue("--x")); tipBox.classList.add("above"); tipBox.style.left = `${Math.min(84, Math.max(16, x))}%`; tipBox.style.top = "43%"; }
  }
  function keywords(id) {
    const info = card(id), text = info.text + (info.note ?? ""), out = [];
    for (const [key, school] of Object.entries(SCHOOLS)) if (key !== "earth" && text.includes(school.word)) out.push(`<b>${school.word}</b>${school.tip}`);
    if (info.note) out.push(cardFx.wordy(info.note));
    if (info.type === "power") out.push("<b>整場有效</b>打一次，這場打完前都有用");
    if (info.exhaust) out.push("<b>用完消失</b>這場不會再抽到");
    return out.map(line => `<p>${line}</p>`).join("");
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
  const HIT = {
    punch: ["punch", (n) => fx.punch(n)], electric: ["zap", n => fx.bolt(n)], fire: ["heavy", n => fx.burst(n)], burst: ["heavy", n => fx.burst(n)], burn: ["fire", n => fx.fire(n)],
    wind: ["zap", n => { fx.wind(n); fx.punch(n); }], rock: ["punch", n => fx.rock(n)], ice: ["ice", n => { fx.ice(n); fx.punch(n); }], steam: ["heavy", n => fx.steam(n)],
  };
  let at = 0;                                                    // 這個事件發生在第幾隻怪人身上
  let lastDown = 0;
  const ACT = {
    turn() { chain = 0; dealt = 0; banner("你的回合", "yours", 700); return 200; },
    draw(e) { const item = b.hand.concat(b.disc, b.gone, b.draw).find(one => one.u === e.u); if (item) addCard(e.u, item.id); sfx("pick"); if (e.extra1) bounce($("#hmDraw")); return e.extra1 ? 90 : 60; },
    shuffle() { bounce($("#hmDraw")); return 90; },
    full() { banner("手牌滿了（10 張）", "small", 700); return 60; },
    play(e) {
      const info = card(e.id);
      chain = 0;
      dropCard(e.u, info.type === "power" ? "to-power" : "to-foe");
      grow(e.id);
      if (info.cover) { cardFx.cutIn(frame, info); sfx("crit"); arena?.update(heroLook()); return 760; }
      sfx("draw");
      if (info.type === "attack") { arena?.flurry("hero", .3); return 130; }
      arena?.cast("hero", info.type === "power" ? "victory" : "raise");
      return 90;
    },
    again(e) { pop("hero", "再一次！", "word", 3); arena?.flurry("hero", .3); return 160; },
    trigger(e) { chain += 1; bounce(document.querySelector(`.pw[data-key="${e.key}"]`)); sfx("chain", chain - 1); return 70; },
    relic(e) { chain += 1; bounce(document.querySelector(`.rel[data-id="${e.id}"]`)); sfx("chain", chain - 1); return 60; },
    hit(e) {
      const total = e.n + e.blocked, [sound, draw] = HIT[e.look] ?? HIT.punch;
      dealt += e.n;
      draw(total);
      if (e.look === "punch") arena?.flurry("hero", .24);
      arena?.hurt(at, Math.min(2, .35 + total / 16));
      sfx(sound, Math.min(9, chain));
      pop("foe", `${e.n || "擋住"}`, e.n ? e.look : "blocked", Math.min(9, 3.2 + e.n * .11));
      if (total >= 18) { quake(.35 + total / 60); if (e.look !== "fire") sfx("heavy"); return 210; }
      return 110;
    },
    block(e) { fx.shield(e.n); sfx("block"); pop("hero", `擋 +${e.n}`, "block", Math.min(5, 2.6 + e.n * .06)); return 90; },
    burn(e) {
      if (e.spread) { fx.leap(lastDown); sfx("fire", 3); pop("foe", `火跳過來 ${e.n}`, "fire", 3); return 330; }
      fx.fire(e.n); sfx("fire"); pop("foe", `燃燒 +${e.n}`, "fire", Math.min(5, 2.5 + e.n * .08)); return 100;
    },
    chill(e) { fx.ice(e.n); sfx("ice"); pop("foe", `冰凍 +${e.n}`, "ice", Math.min(5, 2.5 + e.n * .08)); return 100; },
    freeze() { fx.freeze(); arena?.freeze(at, true); sfx("freeze"); quake(.8); banner("結凍！", "ice", 1000); return 420; },
    thaw() { fx.thaw(); arena?.freeze(at, false); sfx("ice"); view.intents[at] = null; pop("foe", "解凍了", "ice", 3); return 380; },
    str(e) { fx.muscle(e.n); sfx("muscle"); arena?.cast("hero", "victory"); pop("hero", `力量 +${e.n}`, "str", Math.min(5, 2.8 + e.n * .15)); return 150; },
    energy(e) { bounce($("#hmEnergy")); sfx("chain", 4); pop("hero", `能量 +${e.n}`, "en", 2.8); return 90; },
    heal(e) { if (!e.n) return 0; sfx("eat"); pop("hero", `血 +${e.n}`, "heal", 3); return 120; },
    selfhurt(e) { sfx("hurt"); pop("hero", `−${e.n}`, "hurt", 3); arena?.hurt("hero", .6); return 90; },
    power() { drawPowers(); sfx("train"); return 90; },
    toss() { for (const u of [...cards.keys()]) if (!b.hand.some(item => item.u === u) || true) dropCard(u, "to-disc"); sfx("turn"); return 120; },
    end() { for (const u of [...cards.keys()]) dropCard(u, "to-disc"); sfx("turn"); return 240; },
    foe(e) { view.intents[at] = null; banner(e.name, "foe", 900); if (e.hits) arena?.flurry(at, .34); else arena?.cast(at, "victory"); return 240; },
    foehit(e) { arena?.flurry(at, .26); arena?.hurt("hero", e.n ? .9 : .3); fx.punch(e.n + 4, "hero"); sfx(e.n ? "hurt" : "block"); pop("hero", e.n ? `−${e.n}` : "擋住！", e.n ? "hurt" : "block", Math.min(8, 3.4 + e.n * .12)); if (e.n > 11) quake(.3 + e.n / 40); return 190; },
    foeblock(e) { pop("foe", `擋 +${e.n}`, "block", 3); sfx("block"); return 200; },
    foestr(e) { pop("foe", `力量 +${e.n}`, "str", 3); sfx("muscle"); return 220; },
    foewait() { pop("foe", "蓄力…", "word", 3); sfx("muscle"); return 260; },
    foejunk() { pop("hero", "塞進 1 張痠痛", "word", 2.4); sfx("hurt"); return 180; },
    down(e) {
      const last = e.foes.every(foe => foe.hp <= 0);
      lastDown = at; arena?.down(at, last);
      if (!last) { fx.down(); sfx("heavy"); sfx("crit"); quake(.9); pop("foe", "打倒！", "punch", 4.6); }
      return last ? 0 : 360;
    },
    win() { fx.ko(); arena?.finish(true); sfx("heavy"); sfx("win"); quake(1.4); banner("打倒！", "ko", 1300); return 1250; },
    lose() { arena?.finish(false); sfx("lose"); banner("倒下了", "foe", 1600); return 1700; },
    gone() { return 0; },
  };
  function sync(e) {
    Object.assign(view, { foes: e.foes, aim: e.aim, hhp: e.hhp, hb: e.hb, str: e.str, energy: e.energy, played: e.played, extra: e.extra, counts: e.counts, over: e.hhp <= 0 || e.foes.every(foe => foe.hp <= 0) });
    fx?.level(view);
    drawMeters(); drawUnits(); drawChain(); drawTop();
  }
  // 特效對準兩個人現在的腰和腳（英雄會長大，鏡頭會跟著拉遠）
  function aimFx() {
    if (!arena || !b) return;
    if (!arena.ready()) return;
    const good = point => point.waist.concat(point.feet, point.top).every(Number.isFinite), hero = arena.bodyPoint("hero");
    if (good(hero)) { fx.spots.hero = hero.waist; fx.feet.hero = hero.feet; }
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
    if (engine.over(b)) { fighting = false; b.hero.hp > 0 ? won() : lost(); } else save();
  }
  function commit() { queue.push(...b.ev); b.ev = []; void pump(); }
  function playCard(u) {
    if (!fighting || engine.over(b)) return;
    const item = b.hand.find(one => one.u === u), node = cards.get(u);
    if (!item || !node) return;
    const lock = engine.lockOf(b, item);
    if (lock) { node.classList.remove("nope"); void node.offsetWidth; node.classList.add("nope"); banner(lock, "small", 700); return; }
    lifted = null; tipBox.hidden = true;
    if (card(item.id).type === "power") drawPowers();
    engine.play(b, u);
    commit();
    drawHand();
  }
  function endTurn() {
    if (!fighting || playing || engine.over(b)) return;
    lifted = null; tipBox.hidden = true;
    engine.endTurn(b);
    commit();
  }
  async function openBattle(fresh) {
    token += 1; queue = []; playing = false; chain = 0; dealt = 0; lifted = null;
    b = run.battle; cards.clear(); handBox.innerHTML = ""; $("#hmPops").innerHTML = "";
    view = { foes: b.foes.map(({ hp, block, burn, chill, limit, frozen, str }) => ({ hp, block, burn, chill, limit, frozen, str })), aim: b.aim, intents: b.foes.map((_, i) => engine.intentOf(b, i)), hhp: b.hero.hp, hb: b.hero.block, str: b.hero.str + b.hero.tempStr, energy: b.energy, played: b.played, extra: b.extra, counts: [b.draw.length, b.disc.length, b.gone.length], over: false };
    battleBox.dataset.act = run.act;
    if (fx) { fx.spots.foes.length = fx.feet.foes.length = 0; }
    layFoes(); drawUnits(); drawMeters(); drawPowers(); drawChain();
    const mine = token, main = b.foes.map(foe => FOES[foe.id]).sort((p, q) => q.hp - p.hp)[0], kind = main.boss ? "魔王" : main.elite ? "強敵" : b.foes.length > 1 ? `${b.foes.length} 隻怪人` : "怪人";
    await readyArena();
    if (mine !== token) return;
    arena?.setEnemies(b.foes.map(({ id }) => { const foe = FOES[id]; return { parts: foeLook(foe.look), palette: foe.palette, size: foe.small ? .74 : b.foes.length > 1 ? .92 : 1 }; }));
    arena?.reset(); arena?.update(heroLook()); arena?.aim(b.aim);
    b.foes.forEach((foe, i) => { if (foe.hp <= 0) arena?.down(i); else if (foe.frozen) arena?.freeze(i, true); });
    stageOn();
    fx.clear(); fx.level(view);
    fighting = true;
    const events = b.ev; b.ev = [];
    if (fresh) { banner(`<small>${kind}</small>${teamName(b.foes.map(foe => foe.id))}<em>「${main.say}」</em>`, "intro", 1500); sfx("turn"); await wait(calm() ? 500 : 1250); if (mine !== token) return; }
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
  handBox.addEventListener("pointermove", event => {
    if (!drag || drag.id !== event.pointerId) { if (event.pointerType === "mouse" && !drag) lift(Number(event.target.closest(".in-hand")?.dataset.u) || null); return; }
    const [x, y] = inside(event.clientX, event.clientY), dx = (x - drag.start[0]) * 100, dy = (y - drag.start[1]) * 56.25;
    if (Math.hypot(dx, dy) > 1.4) drag.moved = true;
    if (drag.moved) { drag.node.classList.add("dragging"); drag.node.style.setProperty("--dx", `${dx}cqw`); drag.node.style.setProperty("--dy", `${dy}cqw`); drag.up = dy < -9; drag.node.classList.toggle("armed", drag.up); if (drag.up) { aimNear(x); tipBox.hidden = true; } }
  });
  function release(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const { u, node, moved, up, was } = drag;
    drag = null;
    node.classList.remove("dragging", "armed");
    if (event.type === "pointercancel") return;
    if (moved ? up : event.pointerType === "mouse" || was) playCard(u);
  }
  handBox.addEventListener("pointerup", release);
  handBox.addEventListener("pointercancel", release);
  handBox.addEventListener("pointerleave", event => { if (event.pointerType === "mouse" && !drag) lift(null); });
  battleBox.addEventListener("pointerdown", event => { if (!event.target.closest(".in-hand")) lift(null); });
  $("#hmEnd").addEventListener("click", endTurn);
  document.addEventListener("keydown", event => {
    if (run?.screen !== "fight" || !fighting || document.querySelector(".meta-layer.open") || !sheetBox.hidden) return;
    if (event.key === "e" || event.key === "E") endTurn();
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); aimStep(event.key === "ArrowLeft" ? -1 : 1); return; }
    const index = "1234567890".indexOf(event.key), node = index >= 0 ? [...cards.values()][index] : event.key === "Enter" ? document.activeElement?.closest?.(".in-hand") : null;
    if (node) { event.preventDefault(); playCard(Number(node.dataset.u)); }
  });

  // 瞄準：點怪人；手指已經點起一張牌時，點怪人就是把牌打在牠身上
  foesBox.addEventListener("pointerdown", event => {
    const hit = event.target.closest(".foe-hit");
    if (!hit || !fighting || playing) return;
    event.stopPropagation();
    const u = lifted;
    if (!aim(Number(hit.dataset.foe))) return;
    sfx("click");
    if (u !== null && event.pointerType !== "mouse") playCard(u); else { lift(u, true); drawUnits(); }
  });
  // 拖著牌：瞄離手指最近的那隻
  function aimNear(x) {
    if (b.foes.length < 2 || playing) return;
    let best = -1, gap = 9;
    b.foes.forEach((foe, i) => { const far = Math.abs((fx?.spots.foes[i]?.[0] ?? .7) - x); if (foe.hp > 0 && far < gap) { gap = far; best = i; } });
    if (best >= 0 && best !== b.aim && aim(best)) lift(drag.u, true);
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
    if (coached() || engine.over(b)) return;
    if (b.turn > 3 || run.wins) { try { globalThis.HeroMakerStore.setItem(COACHED, "1"); } catch { /* 記不住就下次再講 */ } return; }
    const any = b.hand.some(item => !engine.lockOf(b, item)), hits = engine.incoming(b) > b.hero.block;
    coachBox.textContent = !any ? "能量用完了，按右邊的「結束回合」。" : b.turn === 1 && !b.played ? "怪人旁邊寫牠下一招。點一張牌打出去，左下角是你的能量。" : hits ? "這回合會被打，先出「擋」；擋夠了再打人。" : "擋夠了，剩下的能量拿去打人。";
    coachBox.hidden = false;
  }
  const teamName = ids => { const count = {}; for (const id of ids) count[id] = (count[id] ?? 0) + 1; return Object.entries(count).sort((p, q) => FOES[q[0]].hp - FOES[p[0]].hp).map(([id, n]) => `${FOES[id].name}${n > 1 ? ` ×${n}` : ""}`).join("、"); };

  // ── 打完 ──
  const WEIGHTS = { fight: { common: 58, uncommon: 34, rare: 8 }, elite: { common: 30, uncommon: 48, rare: 22 }, boss: { common: 0, uncommon: 0, rare: 1 } };
  const freeRelics = count => { const pool = Object.keys(RELICS).filter(id => !RELICS[id].boss && !run.relics.includes(id)), mine = run.deck.flatMap(id => card(id).gives.concat(card(id).wants)), out = [];
    while (out.length < count && pool.length) { const near = pool.filter(id => RELICS[id].tag && mine.filter(tag => tag === RELICS[id].tag).length > 2), id = near.length && Math.random() < .5 ? pick(near) : pick(pool); out.push(id); pool.splice(pool.indexOf(id), 1); } return out; };
  function gainRelic(id) {
    run.relics.push(id);
    if (id === "trophy") { run.max += 10; run.hp += 10; }
    if (id === "blueprint") for (let i = 0; i < 4; i++) { const open = run.deck.map((card, index) => index).filter(index => engine.canUpgrade(run.deck[index])), good = open.filter(index => card(run.deck[index]).rarity !== "basic"); if (open.length) run.deck[pick(good.length ? good : open)] += "_up"; }
    note(`拿到道具：${RELICS[id].name}`);
  }
  function won() {
    const kind = run.ambush ? "elite" : rules.nodeOf(run, run.at).type, foe = { name: teamName(b.foes.map(one => one.id)) }, before = rules.getPowers(run.parts).map(power => power.name);
    run.hp = Math.min(run.max, b.hero.hp + (run.relics.includes("dietitian") ? 8 : 0));
    run.wins += 1; run.best = Math.max(run.best, dealt);
    if (kind === "elite") run.elites += 1;
    if (kind === "boss") run.bosses += 1;
    const gold = (kind === "boss" ? 60 : kind === "elite" ? 30 : between(13, 19)) + (run.relics.includes("socks") ? 10 : 0);
    run.gold += gold;
    const loot = [`贊助金 +${gold}`], fresh = before.filter(name => !run.seen.includes(name));
    run.seen.push(...fresh);
    if (kind === "elite") { const [relic] = freeRelics(1); if (relic) { gainRelic(relic); loot.push(`道具「${RELICS[relic].name}」：${RELICS[relic].text}`); } }
    const sip = Math.random() < .4 + run.sip * .1;                 // 沒掉就下次更容易掉
    run.sip = sip ? -1 : run.sip + 1;
    if (run.potions.length < bag() && sip) { const potion = pick(Object.keys(POTIONS)); run.potions.push(potion); loot.push(`飲料「${POTIONS[potion].name}」：${POTIONS[potion].text}`); }
    note(`打倒${foe.name}，剩 ${run.hp} 血`);
    run.battle = null;
    if (kind === "boss" && run.act === 3) { over(true); return; }
    const odds = { ...(WEIGHTS[kind] ?? WEIGHTS.fight) };
    if (kind !== "boss") odds.rare += run.pity * 3;                // 稀有牌保底：一直沒出現，機率就一直加
    const offer = engine.rollCards(3, odds, run.deck, run.act * .1 - .02);
    run.pity = offer.some(id => card(id).rarity === "rare") ? 0 : run.pity + 1;
    run.ambush = false;
    run.reward = { foe: foe.name, kind, loot, fresh, cards: offer, heal: 0 };
    run.todo = kind === "elite" ? ["upgrade"] : kind === "boss" ? ["upgrade", "relic"] : [];
    go("reward");
  }
  function lost() { run.battle = null; run.hp = 0; over(false); }
  function over(cleared) {
    const score = Math.min(10, run.bosses * 2 + Math.min(2, run.elites) + (cleared ? 2 : 0) + Math.min(2, Math.floor(run.wins / 5)));
    Object.assign(run, { cleared, score, graduated: cleared || run.act >= 2 });
    if (cleared && run.heat >= topHeat() && run.heat < HEATS.length - 1) { try { globalThis.HeroMakerStore.setItem(HEAT_KEY, String(run.heat + 1)); run.opened = run.heat + 1; } catch { /* 記不住就算了 */ } }
    note(cleared ? "三幕全破！" : `倒在第 ${run.act} 幕`);
    if (run.graduated) { const look = heroLook(), kind = rules.getArchetype(run.parts); meta?.graduate({ name: `${kind ? `${kind.name}‧` : ""}${rules.getHeroProfile(run.parts).name}`, wins: score, losses: 10 - score, runNumber: run.runNumber, appearance: look, parts: run.parts }); }
    go("over");
  }
  const shuffled = list => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
  // 一站的事都做完了：還有沒領的就領，沒有就回地圖（打完魔王就進下一幕）
  function next() {
    const step = run.todo.shift();
    if (step === "relic") run.reward = { ...run.reward, relics: shuffled(Object.keys(RELICS).filter(id => RELICS[id].boss && !run.relics.includes(id))).slice(0, 3) };
    if (step) { go(step); return; }
    if (run.at && rules.nodeOf(run, run.at).type === "boss") {
      const heal = Math.ceil(run.max * (run.heat >= 4 ? .2 : .4));
      run.hp = Math.min(run.max, run.hp + heal); run.act += 1; run.map = rules.buildMap(); run.at = null; run.visited = []; run.boss = drawBoss(run.act);
      note(`進入${ACTS[run.act - 1].name}`);
    }
    go("map");
  }
  function go(screen) { run.screen = screen; sheet = null; save(); render(); }

  // ── 各個畫面 ──
  const NODE = { fight: ["打", "怪人", "打贏拿一張新牌"], elite: ["強", "強敵", "比較硬；打贏多拿道具，再免費強化一張牌"], event: ["？", "突發狀況", "去了才知道"], rest: ["休", "休息站", "睡覺回血、強化一張牌，或把兩張牌合成"],
    shop: ["店", "福利社", "買牌、買道具、丟掉不要的牌"], chest: ["寶", "置物櫃", "三件道具挑一件"], boss: ["王", "魔王", "這一幕最後一戰"] };
  const LEGEND = [["紅色：要打", ["fight", "elite", "boss"]], ["藍色：休息", ["rest"]], ["白色：拿東西", ["shop", "chest", "event"]]];
  const big = (id, act = "", extra = "") => `<button type="button" class="${cardFx.classOf(id)} big" ${act ? `data-act="${act}" data-id="${id}"` : 'tabindex="-1"'} ${extra}>${cardFx.face(id)}</button>`;
  const names = list => list.map(item => `<b>${card(item.base).name}</b>`).join("、");
  function linkLine(id, owned = false) {
    const links = engine.linksIn(run.deck, id), total = links.reduce((sum, item) => sum + item.count, 0), same = run.deck.filter(other => card(other).base === card(id).base).length - (owned ? 1 : 0);
    const shown = links.filter(item => card(item.base).rarity !== "basic").slice(0, 3);
    return `<div class="why ${total > 3 ? "hot" : ""}">${total ? `<strong>和 ${total} 張牌連動</strong>${shown.length ? `<span>${names(shown)}${links.length > shown.length ? "…" : ""}</span>` : ""}` : "<strong class='new'>新路線</strong><span>牌組裡還沒有能接的牌</span>"}${same ? `<em>已經有 ${same} 張</em>` : ""}</div>`;
  }
  const schoolChips = deck => engine.schoolsOf(deck).map(([key, count]) => `<span class="school" style="--c:${SCHOOLS[key].color}" data-tip="${SCHOOLS[key].word}：${SCHOOLS[key].tip}">${SCHOOLS[key].name} <b>${count}</b></span>`).join("");

  const SCREENS = {
    school: () => `<div class="hm-page schools"><header><h2>這位英雄練哪一派？</h2><p>起手牌會照流派給。路上抽到別派的牌，可以混著練，也可以合成。</p>${topHeat() ? `<div class="heat">${HEATS.slice(0, topHeat() + 1).map((name, i) => `<button type="button" data-act="heat" data-index="${i}" aria-pressed="${run.heat === i}" data-tip="${i ? `難度 ${i}：${HEATS.slice(1, i + 1).join("、")}` : "沒有額外規則"}">${i ? `難度 ${i}` : name}</button>`).join("")}</div>` : ""}</header><div class="school-grid">${Object.entries(SCHOOLS).map(([key, school]) => `<button type="button" class="school-card" data-act="school" data-id="${key}" style="--c:${school.color}">
        <span class="pics">${school.kit.slice(0, 2).map(id => `<img src="assets/cards/cut/${card(id).art ?? id}.webp" alt="">`).join("")}</span><strong>${school.name}</strong><span class="loop">${school.loop.map(step => `<i>${step}</i>`).join("")}</span></button>`).join("")}</div></div>`,
    map: mapPage,
    reward: () => { const reward = run.reward; return `<div class="hm-page reward"><header><h2>打倒${reward.foe}！挑一張牌</h2><ul class="loot-line">${reward.loot.map(text => `<li>${text}</li>`).join("")}${reward.fresh.map(name => `<li class="grew">身體長出「${name}」</li>`).join("")}</ul></header>
        <div class="pick-row">${reward.cards.map((id, i) => `<div class="pick" style="--i:${i}">${big(id, "take-card")}${linkLine(id)}</div>`).join("")}</div>
        <footer><div class="mine">${schoolChips(run.deck)}</div><button type="button" class="quiet" data-act="skip-card">都不要</button></footer></div>`; },
    upgrade: () => `<div class="hm-page"><header><h2>免費強化一張牌</h2></header>${deckGrid("up-pick", engine.canUpgrade)}<footer><span></span><button type="button" class="quiet" data-act="skip-up">不強化</button></footer></div>`,
    relic: () => `<div class="hm-page"><header><h2>魔王的道具，挑一件</h2></header><div class="relic-row">${run.reward.relics.map(id => relicCard(id, "take-relic")).join("")}</div></div>`,
    chest: () => `<div class="hm-page"><header><h2>置物櫃，挑一件</h2></header><div class="relic-row">${run.reward.relics.map(id => relicCard(id, "take-relic")).join("")}</div></div>`,
    rest: () => { const heal = Math.min(run.max - run.hp, sleepHeal()), noSleep = run.relics.includes("nightshift"), fusable = run.deck.filter(engine.canFuse).length; return `<div class="hm-page rest"><header><h2>休息站，做一件事</h2></header><div class="choice-row">
        <button type="button" data-act="rest-sleep" class="sleep" ${noSleep ? "disabled" : ""}><strong>睡覺</strong><span>${noSleep ? "簽了夜班合約，不能睡" : `回 ${heal} 血（現在 ${run.hp}/${run.max}）`}</span></button>
        <button type="button" data-act="rest-up" class="up" ${run.deck.some(engine.canUpgrade) ? "" : "disabled"}><strong>強化</strong><span>一張牌變強</span></button>
        <button type="button" data-act="rest-fuse" class="mix" ${fusable > 1 ? "" : "disabled"}><strong>合成</strong><span>${fusable > 1 ? "兩張流派牌變成一張封面卡" : "要有兩張流派牌才能合成"}</span></button></div></div>`; },
    shop: () => { const shop = run.shop; return `<div class="hm-page shop"><header><h2>福利社</h2><p>你有 <b>${run.gold}</b> 贊助金</p></header><div class="pick-row five">${shop.cards.map((item, i) => item ? `<div class="pick" style="--i:${i}">${big(item.id, "buy-card", `data-index="${i}" ${run.gold < item.cost ? "disabled" : ""}`)}<div class="price ${run.gold < item.cost ? "poor" : ""}">${item.cost}</div>${linkLine(item.id)}</div>` : '<div class="pick sold">賣掉了</div>').join("")}</div>
        <div class="relic-row small">${shop.relics.map((item, i) => item ? relicCard(item.id, "buy-relic", item.cost, i) : "").join("")}${shop.potions.map((item, i) => item ? `<button type="button" class="relic-card potion" data-act="buy-potion" data-index="${i}" ${run.gold < item.cost || run.potions.length >= bag() ? "disabled" : ""}><strong>${POTIONS[item.id].name}</strong><span>${POTIONS[item.id].text}</span><em>${item.cost}</em></button>` : "").join("")}
          <button type="button" class="relic-card trash" data-act="shop-remove" ${shop.removed || run.gold < removeCost() ? "disabled" : ""}><strong>丟掉一張牌</strong><span>牌組變薄，好牌更常抽到</span><em>${removeCost()}</em></button></div>
        <footer><span></span><button type="button" class="go" data-act="leave">走了</button></footer></div>`; },
    event: () => { const event = EVENTS[run.event]; return `<div class="hm-page event"><header><h2>${event.title}</h2><p>${event.text}</p></header><div class="choice-row">${event.choices.map((choice, i) => `<button type="button" data-act="event" data-index="${i}" ${choice.ok && !choice.ok() ? "disabled" : ""}><strong>${choice.name}</strong><span>${choice.text}</span></button>`).join("")}</div></div>`; },
    over: () => `<div class="hm-page over ${run.cleared ? "cleared" : ""}"><header><h2>${run.cleared ? "三幕全破！" : `倒在${ACTS[run.act - 1].name}`}</h2>${run.opened ? `<p class="grew">開了難度 ${run.opened}：${HEATS[run.opened]}</p>` : ""}<p>${run.graduated ? "這位英雄會登上名人堂。" : "打進第二幕的英雄才會登上名人堂。"}</p></header>
        <ul class="tally"><li><b>${run.score}</b>評分（滿分 10）</li><li><b>${run.wins}</b>打倒的怪人</li><li><b>${run.bosses}</b>魔王</li><li><b>${run.deck.length}</b>張牌</li></ul><div class="mine">${schoolChips(run.deck)}</div>
        <footer><span></span><button type="button" class="go" data-act="new-run">養下一位英雄</button></footer></div>`,
  };
  const relicCard = (id, act, cost = null, index = 0) => `<button type="button" class="relic-card" data-act="${act}" data-id="${id}" data-index="${index}" ${cost !== null && run.gold < cost ? "disabled" : ""}><strong>${RELICS[id].name}</strong><span>${cardFx.wordy(RELICS[id].text)}</span>${cost === null ? "" : `<em>${cost}</em>`}</button>`;
  const sleepHeal = () => Math.ceil(run.max * .3) + (run.relics.includes("pillow") ? 15 : 0);
  const sale = cost => Math.round(cost * (run.relics.includes("stamps") ? .7 : 1));
  const removeCost = () => sale(50 + run.removed * 25);
  function deckGrid(act, allow = () => true, chosen = []) {
    const order = run.deck.map((id, index) => ({ id, index })).filter(item => allow(item.id)).sort((p, q) => (card(p.id).rarity === "basic") - (card(q.id).rarity === "basic") || String(card(p.id).school).localeCompare(String(card(q.id).school)) || p.id.localeCompare(q.id));
    return `<div class="deck-grid">${order.map(({ id, index }) => big(id, act, `data-index="${index}" ${chosen.includes(index) ? 'aria-pressed="true"' : ""}`)).join("") || "<p>沒有可以選的牌。</p>"}</div>`;
  }

  // 地圖
  const bossGroup = () => ACTS[run.act - 1].boss[run.boss] ?? ACTS[run.act - 1].boss[0];
  const bossName = () => FOES[bossGroup()[0].find(id => FOES[id].boss)].name;
  let walking = false;
  function mapPage() {
    const open = new Set(rules.openNodes(run)), visited = new Set(run.visited), rows = rules.RUN.ROWS, cols = rules.RUN.COLS, START = [53, 96];
    const spot = node => { const seed = [...node.id].reduce((sum, letter) => sum + letter.charCodeAt(0) * 7, 0); return node.type === "boss" ? [53, 9] : [16 + node.col * (61 / (cols - 1)) + seed % 5 - 2, 85 - node.row * (64 / (rows - 1)) + seed % 3 - 1]; };
    const reach = new Set(open);
    for (const id of reach) for (const nextId of rules.nodeOf(run, id).next) reach.add(nextId);
    const line = ([x1, y1], [x2, y2], kind) => `<line class="${kind}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>`;
    const lines = run.map.nodes.flatMap(node => node.next.map(id => line(spot(node), spot(rules.nodeOf(run, id)), visited.has(node.id) && visited.has(id) ? "walked" : node.id === run.at && open.has(id) ? "ahead" : reach.has(node.id) && reach.has(id) ? "" : "off")))
      .concat(run.at ? [] : [...open].map(id => line(START, spot(rules.nodeOf(run, id)), "ahead"))).join("");
    const nodes = run.map.nodes.map(node => {
      const [x, y] = spot(node), [glyph, base, text] = NODE[node.type], name = node.type === "boss" ? bossName() : base, isOpen = open.has(node.id);
      return `<button type="button" class="map-node ${node.type} ${isOpen ? "open" : ""} ${visited.has(node.id) ? "done" : ""} ${node.id === run.at ? "here" : ""} ${reach.has(node.id) || visited.has(node.id) ? "" : "off"}" style="left:${x}%;top:${y}%" data-act="node" data-id="${node.id}" data-tip="${name}：${text}" ${isOpen ? "" : 'aria-disabled="true" tabindex="-1"'} aria-label="${name}：${text}"><b>${glyph}</b></button>${isOpen || node.type === "boss" ? `<span class="node-name ${isOpen ? "open" : ""} ${node.type}" style="left:${x}%;top:${y}%">${name}</span>` : ""}`;
    }).join("");
    return `<div class="run-view hm-map"><div class="run-map-side"><small>目前位置</small><ol class="act-ladder">${ACTS.map((act, i) => `<li class="${i + 1 === run.act ? "cur" : i + 1 < run.act ? "done" : ""}"><b>${i + 1}</b><span>${act.name}</span></li>`).reverse().join("")}</ol>
        <div class="map-schools"><small>你的流派</small>${schoolChips(run.deck)}</div>
        <ul class="map-legend">${LEGEND.map(([word, types]) => `<li><strong>${word}</strong><span>${types.map(type => `<b class="map-node ${type}" data-tip="${NODE[type][1]}：${NODE[type][2]}"><b>${NODE[type][0]}</b></b>`).join("")}</span></li>`).join("")}</ul></div>
      <div class="run-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${nodes}${run.at ? "" : `<span class="map-you start" style="left:${START[0]}%;top:${START[1]}%">點上面發亮的站</span>`}</div></div>`;
  }
  async function walk(id) {
    if (walking || !rules.openNodes(run).includes(id)) return;
    walking = true;
    sfx("click");
    const map = $(".run-map"), from = map.querySelector(".map-node.here, .map-you.start"), to = map.querySelector(`.map-node[data-id="${id}"]`);
    if (from && !calm()) { const runner = document.createElement("i"); runner.className = "map-runner"; runner.style.left = from.style.left; runner.style.top = from.style.top; map.append(runner); map.classList.add("moving"); to.classList.add("going"); void runner.offsetWidth; runner.style.left = to.style.left; runner.style.top = to.style.top; await wait(460); }
    walking = false;
    arrive(id);
  }
  // 抽一組怪人：這一幕打過的先不要再出現
  function draft(kind) {
    const pool = ACTS[run.act - 1][kind], key = group => `${run.act}${group[0].join("+")}`, fresh = pool.filter(group => !run.met.includes(key(group))), group = pick(fresh.length ? fresh : pool);
    run.met.push(key(group));
    return group;
  }
  function battle(group, node) {
    const heat = run.heat, boss = group[0].some(id => FOES[id].boss), elite = group[0].some(id => FOES[id].elite);
    run.battle = engine.start({ deck: run.deck, relics: run.relics, hp: run.hp, max: run.max, group, act: run.act, row: node.row, tough: (elite && heat >= 1 ? 1.15 : 1) * (boss && heat >= 5 ? 1.15 : 1), fierce: heat >= 2 ? 1.12 : 1 });
    run.fed = []; sheet = null; run.screen = "fight"; save(); render(true);
  }
  function arrive(id) {
    const node = rules.nodeOf(run, id);
    run.at = id; run.visited.push(id); run.todo = []; run.fed = [];
    if (["fight", "elite", "boss"].includes(node.type)) { battle(node.type === "boss" ? bossGroup() : draft(node.type === "elite" ? "elite" : node.row <= 1 ? "easy" : "normal"), node); return; }
    if (node.type === "chest") { run.gold += 15; run.reward = { relics: freeRelics(3) }; if (!run.reward.relics.length) { next(); return; } }
    if (node.type === "shop") {
      const cost = { common: 35, uncommon: 55, rare: 85 };
      run.shop = { removed: false, cards: engine.rollCards(5, { common: 45, uncommon: 38, rare: 17 }, run.deck, .15).map(id => ({ id, cost: sale(cost[card(id).rarity] + (card(id).plus ? 20 : 0) + between(-4, 4)) })), relics: freeRelics(2).map(id => ({ id, cost: sale(between(98, 118)) })), potions: shuffled(Object.keys(POTIONS)).slice(0, 2).map(id => ({ id, cost: sale(25) })) };
    }
    if (node.type === "event") { const pool = Object.keys(EVENTS).filter(key => (key !== "accident" || run.act > 1) && !(EVENTS[key].when && !EVENTS[key].when())), fresh = pool.filter(key => !run.met.includes(key)); run.event = pick(fresh.length ? fresh : pool); run.met.push(run.event); }
    go(node.type);
  }
  const mainSchool = () => engine.schoolsOf(run.deck)[0]?.[0] ?? run.school;
  const drawFrom = (school, rarity) => pick(engine.CARDS.filter(info => info.school === school && rarity.includes(info.rarity))).id;
  const EVENTS = {
    dojo: { title: "流派道場", text: "老師傅看了你的牌組，點點頭。", choices: [
      { name: "學本門絕招", text: "拿一張你這派的稀有牌，扣 8 血", ok: () => run.hp > 8, run() { run.hp -= 8; return { gain: drawFrom(mainSchool(), ["rare"]) }; } },
      { name: "偷看隔壁派", text: "拿一張別派的牌", run: () => ({ gain: drawFrom(pick(Object.keys(SCHOOLS).filter(key => key !== mainSchool())), ["uncommon", "rare"]) }) }] },
    sponsor: { title: "贊助商來電", text: "「拍一支廣告就好，很快。」", choices: [
      { name: "拍！", text: "贊助金 +60，扣 7 血", ok: () => run.hp > 7, run() { run.hp -= 7; run.gold += 60; return { say: "廣告拍了十七次。贊助金 +60" }; } },
      { name: "要產品就好", text: "拿一件道具，花 30 贊助金", ok: () => run.gold >= 30, run() { run.gold -= 30; const [id] = freeRelics(1); if (id) gainRelic(id); return { say: id ? `拿到「${RELICS[id].name}」：${RELICS[id].text}` : "倉庫空了" }; } }] },
    coach: { title: "老教練", text: "「你那張牌，練得不夠狠。」", choices: [{ name: "拜託他教", text: "強化一張牌", ok: () => run.deck.some(engine.canUpgrade), run: () => ({ sheet: "upgrade" }) }, { name: "陪他泡茶", text: "回 15 血", run() { run.hp = Math.min(run.max, run.hp + 15); return { say: "茶很好喝。回 15 血" }; } }] },
    declutter: { title: "大掃除", text: "儲藏室堆太滿，有些招式根本用不到。", choices: [{ name: "丟掉一張牌", text: "牌組變薄，好牌更常抽到", run: () => ({ sheet: "remove" }) }, { name: "翻翻舊箱子", text: "贊助金 +25", run() { run.gold += 25; return { say: "箱子裡有 25 贊助金" }; } }] },
    vending: { title: "故障的販賣機", text: "燈一閃一閃，裡面的東西看起來都還能喝。", choices: [
      { name: "踹一腳", text: "掉 2 罐飲料，扣 4 血", ok: () => run.hp > 4 && run.potions.length < bag(), run() { run.hp -= 4; const got = []; while (got.length < 2 && run.potions.length < bag()) { const id = pick(Object.keys(POTIONS)); run.potions.push(id); got.push(POTIONS[id].name); } return { say: `掉出來：${got.join("、")}` }; } },
      { name: "乖乖投錢", text: "花 20 贊助金，血量上限 +5", ok: () => run.gold >= 20, run() { run.gold -= 20; run.max += 5; run.hp += 5; return { say: "營養滿分。血量上限 +5" }; } }] },
    stall: { title: "夜市套圈圈", text: "老闆說：「套中就翻倍，套不中也很好玩。」", choices: [
      { name: "賭一把", text: "花 30 贊助金；一半機會拿回 90", ok: () => run.gold >= 30, run() { const win = Math.random() < .5; run.gold += win ? 60 : -30; return { say: win ? "全場歡呼！拿到 90 贊助金" : "圈圈滾進水溝了。" }; } },
      { name: "吃完就走", text: "回 10 血", run() { run.hp = Math.min(run.max, run.hp + 10); return { say: "烤玉米很香。回 10 血" }; } }] },
    mirror: { title: "鏡子教室", text: "鏡子裡的你，也在做一樣的動作。", choices: [
      { name: "跟鏡子學", text: "選一張牌，多拿一張一樣的", run: () => ({ sheet: "copy" }) },
      { name: "練體能就好", text: "血量上限 +6", run() { run.max += 6; run.hp += 6; return { say: "練到鏡子起霧。血量上限 +6" }; } }] },
    trade: { title: "換卡市集", text: "一群小英雄蹲在地上換卡。", choices: [
      { name: "換一張", text: "交出一張牌，隨機拿一張你這派的好牌", run: () => ({ sheet: "swap" }) },
      { name: "賣故事", text: "贊助金 +30", run() { run.gold += 30; return { say: "他們聽得入迷。贊助金 +30" }; } }] },
    gym: { title: "廢棄健身房", text: "器材生鏽了，角落的櫃子還鎖著。", choices: [
      { name: "硬撬開", text: "拿一件道具；牌組多一張「痠痛」", run() { const [id] = freeRelics(1); if (id) gainRelic(id); run.deck.push("sore"); return { say: `${id ? `拿到「${RELICS[id].name}」：${RELICS[id].text}。` : ""}手拉傷了，牌組多一張「痠痛」` }; } },
      { name: "算了", text: "什麼都不拿", run: () => ({ say: "安全第一。" }) }] },
    challenger: { title: "路邊挑戰者", text: "「聽說你很強？來一場！」他後面還站著人。", choices: [
      { name: "接受挑戰", text: "打一場強敵，獎勵也照強敵給", ok: () => run.hp > 20, run() { run.ambush = true; return { fight: "elite" }; } },
      { name: "簽個名給他", text: "贊助金 +15", run() { run.gold += 15; return { say: "他開心地走了。贊助金 +15" }; } }] },
    clinic: { title: "老醫師的診所", text: "「你這個痠痛，拖很久了吧。」", when: () => run.deck.includes("sore") || run.hp < run.max * .6, choices: [
      { name: "好好治療", text: "花 25 贊助金，回 25 血，「痠痛」全部丟掉", ok: () => run.gold >= 25, run() { run.gold -= 25; run.hp = Math.min(run.max, run.hp + 25); run.deck = run.deck.filter(id => id !== "sore"); return { say: "整個人輕了起來。" }; } },
      { name: "拿痠痛貼布", text: "回 10 血", run() { run.hp = Math.min(run.max, run.hp + 10); return { say: "涼涼的。回 10 血" }; } }] },
    secret: { title: "祕密特訓", text: "地下室傳來吆喝聲，門縫有光。", choices: [
      { name: "練到倒下", text: "隨機強化 2 張牌，扣 12 血", ok: () => run.hp > 12 && run.deck.some(engine.canUpgrade), run() { run.hp -= 12; const got = []; for (let i = 0; i < 2; i++) { const open = run.deck.map((_, index) => index).filter(index => engine.canUpgrade(run.deck[index])); if (!open.length) break; const index = pick(open); got.push(card(run.deck[index]).name); run.deck[index] += "_up"; } return { say: `強化了：${got.join("、")}` }; } },
      { name: "偷學兩招", text: "拿一張別派的稀有牌", run: () => ({ gain: drawFrom(pick(Object.keys(SCHOOLS).filter(key => key !== mainSchool())), ["rare"]) }) }] },
    accident: { title: "研究所爆炸", text: "裡面還有人，電閘就在旁邊。", choices: [
      { name: "衝進去救人", text: "身體會突變；拿一張稀有牌，扣 12 血", ok: () => run.hp > 12, run() { run.hp -= 12; const result = rules.resolveEvent(run.parts, "lab_accident", "rush"); return { gain: drawFrom(pick([mainSchool(), pick(Object.keys(SCHOOLS))]), ["rare"]), say: result.message }; } },
      { name: "先拉電閘", text: "大家平安，贊助金 +40", run() { rules.resolveEvent(run.parts, "lab_accident", "cut"); run.gold += 40; return { say: "大家平安。贊助金 +40" }; } }] },
  };

  // ── 疊在上面的一層：看牌組、選要強化的牌、合成、揭曉 ──
  let sheet = null, showUp = false;
  const SHEETS = {
    deck: () => `<header><h2>牌組 ${run.deck.length} 張</h2><div class="mine">${schoolChips(run.deck)}</div><button type="button" class="quiet" data-act="toggle-up">${showUp ? "看現在的樣子" : "看強化後的樣子"}</button></header>
      ${showUp ? `<div class="deck-grid">${run.deck.map(id => big(engine.canUpgrade(id) ? `${id}_up` : id)).join("")}</div>` : deckGrid("")}${run.relics.length ? `<h3>道具</h3><ul class="relic-list">${run.relics.map(id => `<li><b>${RELICS[id].name}</b>${cardFx.wordy(RELICS[id].text)}</li>`).join("")}</ul>` : ""}`,
    pile: () => { const list = sheet.which === "draw" ? [...b.draw].sort((p, q) => p.id.localeCompare(q.id)) : sheet.which === "gone" ? b.gone : b.disc; return `<header><h2>${{ draw: "牌堆", disc: "用過的牌", gone: "消失的牌" }[sheet.which]} ${list.length} 張</h2><p>${{ draw: "抽完會把用過的牌洗回來；這裡不是抽牌順序。", disc: "牌堆抽完就洗回去。", gone: "這場不會再抽到，下一場就回來。" }[sheet.which]}</p></header><div class="deck-grid">${list.map(item => big(item.id)).join("")}</div>`; },
    upgrade: () => `<header><h2>強化哪一張？</h2></header>${deckGrid("up-pick", engine.canUpgrade)}`,
    compare: () => { const id = run.deck[sheet.index]; return `<div class="compare"><div class="side">${big(id)}</div><div class="mid"><i class="arrow"></i><button type="button" class="go" data-act="up-go">強化！</button><button type="button" class="quiet" data-act="up-back">換一張</button></div><div class="side after">${big(`${id}_up`)}${card(id).cost !== card(`${id}_up`).cost ? `<em>能量 ${card(id).cost} → ${card(`${id}_up`).cost}</em>` : ""}</div></div>`; },
    remove: () => `<header><h2>丟掉哪一張？</h2></header>${deckGrid("remove-pick")}`,
    copy: () => `<header><h2>哪一張要多一張？</h2></header>${deckGrid("copy-pick", id => card(id).rarity !== "junk")}`,
    swap: () => `<header><h2>交出哪一張？</h2></header>${deckGrid("swap-pick")}`,
    fuse: () => { const [first, second] = sheet.picks, made = second !== undefined ? engine.fuseResult(run.deck[first], run.deck[second]) : null, slot = index => index === undefined ? '<span class="slot">選一張</span>' : big(run.deck[index], "fuse-pick", `data-index="${index}"`);
      return `<header><h2>合成封面卡</h2><p>選兩張流派牌。同派變成本派大招，不同派會把兩派接起來。兩張都會用掉。</p></header><div class="fuse-bar">${slot(first)}<b>＋</b>${slot(second)}<b>＝</b>${made ? big(made) : '<span class="slot dark">封面卡</span>'}<button type="button" class="go" data-act="fuse-go" ${made ? "" : "disabled"}>合成！</button></div>${deckGrid("fuse-pick", engine.canFuse, sheet.picks)}`; },
    reveal: () => { const info = card(sheet.id); return `<div class="reveal">${cardFx.poster(info)}<div class="tell"><h2>${info.name}</h2>${big(sheet.id)}${linkLine(sheet.id, true)}<button type="button" class="go" data-act="reveal-ok">收下</button></div></div>`; },
    gain: () => `<div class="gain">${sheet.say ? `<p>${sheet.say}</p>` : ""}${sheet.id ? `<div class="pick">${big(sheet.id)}${linkLine(sheet.id, true)}</div>` : ""}<button type="button" class="go" data-act="gain-ok">好</button></div>`,
  };
  const CLOSABLE = ["deck", "pile", "upgrade", "remove", "fuse"];
  function openSheet(value) { sheet = value; drawSheet(); sheetBox.scrollTop = 0; }
  function drawSheet() {
    sheetBox.hidden = !sheet;
    sheetBox.className = `hm-sheet ${sheet?.mode ?? ""}`;
    sheetBox.innerHTML = sheet ? SHEETS[sheet.mode]() + (CLOSABLE.includes(sheet.mode) && !sheet.must ? '<button type="button" class="close" data-act="sheet-close">返回</button>' : "") : "";
  }

  function drawTop() {
    if (!run) return;
    const hp = run.screen === "fight" && view ? view.hhp : run.hp;
    topBar.innerHTML = `<strong class="act">${ACTS[run.act - 1].name}</strong><strong class="hp">血 <b>${hp}</b>/${run.max}</strong><strong class="gold">贊助金 <b>${run.gold}</b></strong>
      <span class="rels">${run.relics.map(id => `<span class="rel" data-id="${id}" data-tip="${RELICS[id].name}：${RELICS[id].text}">${RELICS[id].name.slice(0, 1)}</span>`).join("")}</span>
      <span class="pots">${run.potions.map((id, i) => `<button type="button" class="pot ${armed === i ? "armed" : ""}" data-act="potion" data-index="${i}" data-tip="${POTIONS[id].name}：${POTIONS[id].text}（點兩下喝掉）">${armed === i ? "喝！" : POTIONS[id].name}</button>`).join("")}</span>
      <button type="button" class="deck" data-act="deck">牌組 <b>${run.deck.length}</b></button>`;
    topBar.hidden = run.screen === "school";
  }
  function stageOn() { const on = run.screen === "fight" && !document.querySelector(".meta-layer.open"); arena?.setActive(on); fx?.setActive(on); }
  function render(fresh = false) {
    const fight = run.screen === "fight";
    tipBox.hidden = true;
    battleBox.hidden = !fight;
    screenBox.hidden = fight;
    drawTop(); drawSheet(); stageOn();
    if (fight) { void openBattle(fresh); return; }
    fighting = false; token += 1;
    screenBox.className = `hm-screen on-${run.screen}`;
    screenBox.innerHTML = SCREENS[run.screen]();
    screenBox.scrollTop = 0;
    cardFx.dress(heroLook, true);
  }

  // 選到牌：蓋章一樣拍進牌組
  async function slam(button) { sfx("draw"); sfx("hammer", 1); button.closest(".pick, .deck-grid, .relic-row, .school-grid")?.classList.add("chosen"); button.classList.add("slam"); screenBox.inert = true; await wait(calm() ? 60 : 430); screenBox.inert = false; bounce(topBar.querySelector(".deck")); }
  // 強化：敲三下，越敲越高，最後換成新牌
  async function hammer(index) {
    const id = run.deck[index], side = sheetBox.querySelector(".compare");
    if (!side || !engine.canUpgrade(id)) return;
    sheetBox.inert = true;
    run.deck[index] = `${id}_up`;
    note(`強化：${card(id).name}`);
    side.className = "compare forging";
    side.innerHTML = `<div class="side anvil">${big(id)}</div>`;
    const anvil = side.firstElementChild;
    for (let i = 0; i < 3; i++) { await wait(calm() ? 60 : 210); sfx("hammer", i * 2); anvil.classList.remove("struck"); void anvil.offsetWidth; anvil.classList.add("struck"); sparks(anvil, 7 + i * 5); }
    await wait(calm() ? 60 : 160);
    sfx("shine");
    anvil.className = "side anvil done";
    anvil.innerHTML = `${big(`${id}_up`)}<strong class="stamp">強化！</strong>`;
    sparks(anvil, 24);
    await wait(calm() ? 500 : 1050);
    sheetBox.inert = false;
    finishSheet();
  }
  function sparks(parent, count) { if (calm()) return; for (let i = 0; i < count; i++) { const node = document.createElement("i"), a = Math.random() * 6.28, r = 9 + Math.random() * 16; node.className = "spark"; node.style.cssText = `--dx:${Math.cos(a) * r}cqw;--dy:${Math.sin(a) * r}cqw;--s:${.6 + Math.random() * 1.3}cqw;--h:${["#ffcf1f", "#fffdf5", "#ff7a3d"][i % 3]}`; parent.append(node); setTimeout(() => node.remove(), 620); } }
  function finishSheet() { sheet = null; if (run.screen === "shop") { save(); render(); } else next(); }

  function reward(id, say) { run.todo = []; run.screen = "map"; save(); drawTop(); openSheet({ mode: "gain", id, say }); }

  let armed = -1;
  async function action(button) {
    const { act, id } = button.dataset, index = Number(button.dataset.index);
    if (!run || button.getAttribute("aria-disabled") === "true") return;
    if (act !== "potion" && armed >= 0) { armed = -1; drawTop(); }
    if (act === "deck") { sfx("click"); openSheet(sheet?.mode === "deck" ? null : { mode: "deck" }); }
    else if (act === "toggle-up") { showUp = !showUp; sfx("click"); drawSheet(); }
    else if (act === "pile") { if (b && !playing) { sfx("click"); openSheet({ mode: "pile", which: id }); } }
    else if (act === "sheet-close") { sfx("click"); openSheet(null); }
    else if (act === "potion") {
      const potion = run.potions[index], out = run.screen !== "fight";
      if (!potion) return;
      if (out && potion !== "sports") { banner("打架的時候才能喝", "small"); return; }
      if (out ? run.screen === "over" : !fighting || playing) return;
      if (armed !== index) { armed = index; sfx("click"); drawTop(); return; }
      armed = -1; run.potions.splice(index, 1); sfx("eat"); note(`喝了${POTIONS[potion].name}`);
      if (out) { run.hp = Math.min(run.max, run.hp + 15); save(); render(); } else { engine.drink(b, potion); drawTop(); commit(); }
    }
    else if (act === "school") { button.classList.add("slam"); sfx("hammer", 2); sfx("crit"); screenBox.inert = true; await wait(calm() ? 60 : 480); screenBox.inert = false; run.school = id; run.deck = engine.starter(id); if (run.heat >= 3) run.hp = Math.max(1, run.hp - 10); note(`開始練${SCHOOLS[id].name}`); go("map"); }
    else if (act === "node") void walk(id);
    else if (act === "take-card") { if (run.reward?.taken) return; run.reward.taken = true; await slam(button); run.deck.push(id); note(`拿了新牌：${card(id).name}`); next(); }
    else if (act === "skip-card" || act === "skip-up" || act === "leave") { sfx("click"); next(); }
    else if (act === "take-relic") { if (run.reward.taken2) return; run.reward.taken2 = true; await slam(button); gainRelic(id); run.reward.taken2 = false; next(); }
    else if (act === "rest-sleep") { if (run.relics.includes("nightshift")) return; run.hp = Math.min(run.max, run.hp + sleepHeal()); sfx("eat"); note("睡了一覺"); next(); }
    else if (act === "rest-up") { sfx("click"); openSheet({ mode: "upgrade" }); }
    else if (act === "rest-fuse") { sfx("click"); openSheet({ mode: "fuse", picks: [] }); }
    else if (act === "up-pick") { sfx("pick"); openSheet({ mode: "compare", index, back: sheet, from: run.screen }); }
    else if (act === "up-back") { sfx("click"); openSheet(sheet.back ?? null); }
    else if (act === "up-go") void hammer(sheet.index);
    else if (act === "remove-pick") { const [gone] = run.deck.splice(index, 1); sfx("eat"); note(`丟掉：${card(gone).name}`); if (run.screen === "shop") { run.gold -= removeCost(); run.removed += 1; run.shop.removed = true; } finishSheet(); }
    else if (act === "copy-pick") { run.deck.push(run.deck[index]); note(`多一張：${card(run.deck[index]).name}`); sfx("shine"); reward(run.deck[index], "多了一張一樣的！"); }
    else if (act === "swap-pick") { const [gone] = run.deck.splice(index, 1), got = drawFrom(mainSchool(), ["uncommon", "rare"]); run.deck.push(got); note(`${card(gone).name} 換成 ${card(got).name}`); sfx("shine"); reward(got, `用「${card(gone).name}」換到：`); }
    else if (act === "heat") { run.heat = Math.min(index, topHeat()); sfx("click"); save(); render(); }
    else if (act === "fuse-pick") { const picks = sheet.picks; sheet.picks = picks.includes(index) ? picks.filter(item => item !== index) : [...picks, index].slice(-2); sfx(sheet.picks.length === 2 ? "chain" : "pick", 3); drawSheet(); }
    else if (act === "fuse-go") {
      const [first, second] = sheet.picks, made = engine.fuseResult(run.deck[first], run.deck[second]);
      if (!made) return;
      sheetBox.inert = true; sheetBox.querySelector(".fuse-bar").classList.add("smash"); sfx("hammer", 0); await wait(calm() ? 60 : 420); sheetBox.inert = false;
      run.deck = run.deck.filter((_, i) => i !== first && i !== second).concat(made);
      note(`合成：${card(made).name}`); run.screen = "map"; save(); sfx("heavy"); sfx("shine"); openSheet({ mode: "reveal", id: made });
    }
    else if (act === "reveal-ok" || act === "gain-ok") { sfx("click"); finishSheet(); }
    else if (act === "buy-card" || act === "buy-relic" || act === "buy-potion") {
      const list = run.shop[`${act.slice(4)}s`], item = list[index];
      if (!item || run.gold < item.cost) return;
      if (act === "buy-potion" && run.potions.length >= bag()) return;
      list[index] = null; run.gold -= item.cost;
      if (act === "buy-card") { await slam(button); run.deck.push(item.id); note(`買了：${card(item.id).name}`); } else { sfx("chain", 5); act === "buy-relic" ? gainRelic(item.id) : run.potions.push(item.id); }
      save(); render();
    }
    else if (act === "shop-remove") { sfx("click"); openSheet({ mode: "remove" }); }
    else if (act === "event") {
      const choice = EVENTS[run.event].choices[index];
      if (choice.ok && !choice.ok()) return;
      const result = choice.run();
      sfx("train"); note(`${EVENTS[run.event].title}：${choice.name}`);
      if (result.fight) { battle(draft(result.fight), rules.nodeOf(run, run.at)); return; }
      if (result.sheet) { openSheet({ mode: result.sheet, must: true }); return; }
      if (result.gain) run.deck.push(result.gain);
      run.todo = []; run.screen = "map"; save(); drawTop(); openSheet({ mode: "gain", id: result.gain, say: result.say });
    }
    else if (act === "new-run") { const graduated = run.graduated; newRun(run.runNumber + 1); save(); render(); if (graduated) void meta?.showGraduation(); }
  }
  frame.addEventListener("click", event => { const button = event.target.closest("[data-act]"); if (button && !button.disabled && !event.target.closest(".meta-layer")) void action(button); });
  frame.addEventListener("dragstart", event => event.preventDefault());

  // ── 開始 ──
  run = store.load()?.run ?? null;
  if (!run) newRun();
  globalThis.addEventListener("hero-base-changed", () => { arena?.update(heroLook()); cardFx.dress(heroLook, true); });
  // 標題、設定蓋住時 3D 不用跑
  new MutationObserver(stageOn).observe($(".meta-layer") ?? frame, { attributes: true, attributeFilter: ["class"] });
  render(false);
})();
