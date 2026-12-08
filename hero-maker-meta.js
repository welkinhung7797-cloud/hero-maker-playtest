// 英雄製造所：局外層。標題畫面、英雄名人堂、事務所等級（局外成長）、設定、音效與配樂。
// 比 hero-maker-gameplay.js 先載入，對外只給 globalThis.HeroMakerMeta 這幾個掛勾。
(() => {
  "use strict";

  const KEY = "hero-maker-meta-v1";
  const frame = document.querySelector("#gameFrame");
  const desktop = globalThis.heroDesktop ?? null;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const data = load();
  function load() {
    const fresh = { fame: 0, runs: 0, hall: [], volume: 0.6, music: 0.35, seenIntro: false, base: { body: "male", species: "human" },
      rivals: [], duels: { wins: 0, losses: 0 }, codex: [] };
    try {
      const stored = JSON.parse(globalThis.HeroMakerStore.getItem(KEY) || "null");
      if (!stored || typeof stored !== "object") return fresh;
      return {
        fame: Number.isFinite(stored.fame) ? clamp(stored.fame, 0, 1e6) : 0,
        runs: Number.isInteger(stored.runs) ? clamp(stored.runs, 0, 1e6) : 0,
        hall: Array.isArray(stored.hall) ? stored.hall.filter(item => item && typeof item.name === "string").slice(0, 40) : [],
        volume: Number.isFinite(stored.volume) ? clamp(stored.volume, 0, 1) : 0.6,
        music: Number.isFinite(stored.music) ? clamp(stored.music, 0, 1) : 0.35,
        seenIntro: stored.seenIntro === true,
        // 挑戰擂台：存過的對手代碼、對戰戰績；圖鑑：養出過的能力、特殊原型、元素之軀
        rivals: Array.isArray(stored.rivals) ? stored.rivals.filter(item => item && typeof item.code === "string" && typeof item.name === "string").slice(0, 20) : [],
        duels: { wins: Number.isInteger(stored.duels?.wins) ? clamp(stored.duels.wins, 0, 1e6) : 0, losses: Number.isInteger(stored.duels?.losses) ? clamp(stored.duels.losses, 0, 1e6) : 0 },
        codex: Array.isArray(stored.codex) ? stored.codex.filter(item => typeof item === "string").slice(0, 200) : [],
        base: {
          body: ["male", "female", "neutral"].includes(stored.base?.body) ? stored.base.body : "male",
          species: ["human", "wolf", "cat", "rabbit"].includes(stored.base?.species) ? stored.base.species : "human",
        },
      };
    } catch {
      return fresh;
    }
  }
  function persist() {
    try { globalThis.HeroMakerStore.setItem(KEY, JSON.stringify(data)); } catch (error) { console.error("meta save", error); }
  }

  // ── 局外成長：每場勝利＝1 點名聲；每 4 點名聲事務所升一級，之後的英雄開局更壯 ──
  const RANKS = ["巷口事務所", "社區英雄站", "市立英雄署", "全國英雄局", "傳說製造所"];
  const level = () => Math.floor(data.fame / 4);
  const rankName = () => RANKS[Math.min(RANKS.length - 1, Math.floor(level() / 2))];
  const perks = () => ({ hp: level() * 4, power: level() * 0.5 });
  const grade = wins => wins >= 10 ? "S" : wins >= 8 ? "A" : wins >= 6 ? "B" : wins >= 4 ? "C" : "D";

  // ── 聲音：全部用 WebAudio 合成，不帶任何外部音檔 ──
  let audio = null, master = null, musicGain = null, musicTimer = null, step = 0;
  function ensureAudio() {
    if (audio) return audio;
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return null;
    audio = new Context();
    master = audio.createGain();
    master.gain.value = data.volume;
    master.connect(audio.destination);
    musicGain = audio.createGain();
    musicGain.gain.value = data.music * 0.5;
    musicGain.connect(master);
    return audio;
  }
  function tone(frequency, start, length, type = "square", gain = 0.2, slide = 0, out = master) {
    const osc = audio.createOscillator(), amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, frequency * slide), start + length);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(amp).connect(out);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }
  function noise(start, length, gain = 0.3, cutoff = 1800) {
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
    const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), amp = audio.createGain();
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(master);
    source.start(start);
  }
  const SOUNDS = {
    click: t => tone(660, t, 0.06, "square", 0.12),
    pick: t => tone(520, t, 0.05, "triangle", 0.1, 1.4),
    draw: t => { for (let i = 0; i < 3; i++) noise(t + i * 0.07, 0.05, 0.1, 3400); },
    turn: t => { tone(392, t, 0.08, "square", 0.1); tone(523, t + 0.09, 0.14, "square", 0.1); },
    eat: t => { for (let i = 0; i < 3; i++) noise(t + i * 0.13, 0.07, 0.3, 2600); tone(180, t + 0.42, 0.16, "sine", 0.25, 0.6); },
    train: t => { tone(220, t, 0.1, "sawtooth", 0.14, 1.5); tone(330, t + 0.1, 0.1, "sawtooth", 0.14, 1.5); tone(495, t + 0.2, 0.18, "square", 0.16, 1.2); },
    hit: t => { noise(t + 0.12, 0.14, 0.5, 900); tone(140, t + 0.12, 0.16, "sine", 0.4, 0.4); },
    crit: t => { noise(t + 0.12, 0.22, 0.6, 1400); tone(200, t + 0.12, 0.25, "sawtooth", 0.3, 0.3); tone(880, t + 0.12, 0.2, "square", 0.12, 1.6); },
    hurt: t => { noise(t + 0.12, 0.12, 0.4, 600); tone(110, t + 0.12, 0.2, "triangle", 0.35, 0.5); },
    dodge: t => { noise(t + 0.05, 0.2, 0.18, 4200); tone(700, t + 0.05, 0.16, "sine", 0.1, 1.9); },
    win: t => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.11, 0.22, "square", 0.16)),
    lose: t => [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * 0.16, 0.28, "triangle", 0.2)),
    graduate: t => [523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.12, 0.3, "square", 0.15)),
  };
  function sfx(name) {
    if (!ensureAudio() || !SOUNDS[name]) return;
    if (audio.state === "suspended") void audio.resume();
    SOUNDS[name](audio.currentTime + 0.01);
  }
  // 配樂：英雄進行曲風的八小節循環（低音＋琶音），排程式播放
  const BASS = [131, 131, 175, 175, 196, 196, 175, 147];
  const LEAD = [[523, 659, 784, 659], [523, 659, 784, 1047], [698, 880, 1047, 880], [698, 880, 1047, 1175],
    [784, 988, 1175, 988], [784, 988, 1175, 1319], [698, 880, 1047, 880], [587, 740, 880, 740]];
  function startMusic() {
    if (!ensureAudio() || musicTimer) return;
    let next = audio.currentTime + 0.1;
    musicTimer = setInterval(() => {
      while (next < audio.currentTime + 0.4) {
        const bar = Math.floor(step / 4) % 8, beat = step % 4;
        tone(BASS[bar], next, 0.2, "triangle", 0.3, 0, musicGain);
        tone(LEAD[bar][beat], next, 0.14, "square", 0.07, 0, musicGain);
        if (beat % 2 === 1) tone(LEAD[bar][beat] * 2, next + 0.12, 0.08, "square", 0.035, 0, musicGain);
        next += 0.24;
        step += 1;
      }
    }, 100);
  }

  // ── 畫面 ──
  const layer = document.createElement("div");
  layer.className = "meta-layer";
  layer.innerHTML = `
    <button class="meta-menu-button" id="metaMenuButton" type="button">選單</button>
    <button class="meta-menu-button journal-button" id="journalButton" type="button">紀錄・解鎖</button>
    <section class="meta-screen title-screen" id="titleScreen">
      <div class="title-burst" aria-hidden="true"></div>
      <div class="title-copy">
        <p class="title-kicker">HERO MAKER</p>
        <h1>英雄<br>製造所</h1>
        <p class="title-tagline">吃什麼、練什麼，<br><b>就長成什麼英雄。</b></p>
        <div class="title-actions">
          <button id="titleStart" type="button" class="primary">開始養成</button>
          <button id="titleHall" type="button">英雄名人堂</button>
          <button id="titleDuel" type="button">挑戰擂台</button>
          <button id="titleCodex" type="button">紀錄與解鎖</button>
          <button id="titleSettings" type="button">設定</button>
          <button id="titleQuit" type="button">離開遊戲</button>
        </div>
        <p class="title-office" id="titleOffice"></p>
      </div>
      <div class="title-hero" id="titleHero"></div>
      <p class="title-form" id="titleForm"></p>
    </section>
    <section class="meta-screen hall-screen" id="hallScreen" hidden>
      <header><h2>英雄名人堂</h2><p id="hallSummary"></p><button id="hallBack" type="button">返回</button></header>
      <ol class="hall-list" id="hallList"></ol>
      <div class="hall-stage"><div class="hall-hero" id="hallHero"></div><p id="hallCaption">還沒有畢業的英雄。打進第二幕的英雄就會登錄在這裡。</p></div>
    </section>
    <section class="meta-screen duel-screen" id="duelScreen" hidden>
      <header><h2>挑戰擂台</h2><p id="duelSummary"></p><button id="duelBack" type="button">返回</button></header>
      <div class="duel-side">
        <h3>我的英雄</h3>
        <select id="duelMineSelect" aria-label="選一位畢業的英雄"></select>
        <div class="duel-stage"><div class="hall-hero" id="duelMine"></div><p id="duelMineCaption"></p></div>
        <label class="duel-code"><span>我的角色代碼（給朋友）</span><textarea id="duelMineCode" readonly rows="2"></textarea></label>
        <button id="duelCopy" type="button">複製代碼</button>
      </div>
      <div class="duel-mid">
        <button id="duelFight" type="button" class="primary" disabled>開打</button>
        <p id="duelResult"></p>
        <ol id="duelLog"></ol>
      </div>
      <div class="duel-side">
        <h3>對手</h3>
        <select id="duelRivalSelect" aria-label="選一位存過的對手"></select>
        <div class="duel-stage"><div class="hall-hero" id="duelRival"></div><p id="duelRivalCaption"></p></div>
        <label class="duel-code"><span>貼上朋友的角色代碼</span><textarea id="duelRivalCode" rows="2" spellcheck="false"></textarea></label>
        <button id="duelLoad" type="button">載入對手</button>
      </div>
    </section>
    <section class="meta-screen codex-screen" id="codexScreen" hidden>
      <header><h2>紀錄與解鎖</h2><p id="codexSummary"></p><button id="codexBack" type="button">返回</button></header>
      <div class="codex-body" id="codexBody"></div>
    </section>
    <section class="meta-screen graduate-screen" id="graduateScreen" hidden>
      <div class="graduate-card">
        <p class="title-kicker">GRADUATION</p>
        <h2 id="graduateName"></h2>
        <div class="graduate-grade" id="graduateGrade">S</div>
        <p id="graduateRecord"></p>
        <p id="graduateFame"></p>
        <p id="graduateCodex"></p>
        <label class="duel-code"><span>角色代碼（傳給朋友，在「挑戰擂台」貼上就能跟這位英雄打）</span><textarea id="graduateCode" readonly rows="2"></textarea></label>
        <div class="title-actions">
          <button id="graduateCopy" type="button">複製角色代碼</button>
          <button id="graduateNext" type="button" class="primary">養下一位英雄</button>
          <button id="graduateTitle" type="button">回標題</button>
        </div>
      </div>
      <div class="hall-hero graduate-hero" id="graduateHero"></div>
    </section>
    <section class="meta-screen creator-screen" id="creatorScreen" hidden>
      <div class="creator-card">
        <p class="title-kicker">NEW HERO</p>
        <h2>選擇英雄的基礎</h2>
        <p class="creator-note">基礎是天生的，之後吃什麼、練什麼，髮型、體型、屬性和戰衣都會疊在這上面長。</p>
        <div class="creator-row"><span>體型</span><div class="segmented" id="creatorBody">
          <button type="button" data-body="male">男</button><button type="button" data-body="female">女</button><button type="button" data-body="neutral">無性別</button></div></div>
        <div class="creator-row"><span>種族</span><div class="segmented" id="creatorSpecies">
          <button type="button" data-species="human">人類</button><button type="button" data-species="wolf">狼獸人</button>
          <button type="button" data-species="cat">貓獸人</button><button type="button" data-species="rabbit">兔獸人</button></div></div>
        <div class="title-actions"><button id="creatorConfirm" type="button" class="primary">就養這一位</button></div>
      </div>
      <div class="hall-hero creator-hero" id="creatorHero"></div>
    </section>
    <section class="meta-screen settings-screen" id="introScreen" hidden>
      <div class="settings-card intro-card">
        <h2>助手上工須知</h2>
        <ol>
          <li><b>你是英雄的助手。</b>一輪有三幕，每一幕是一張往上走的地圖。挑一條路，走過就不能回頭，最上面是那一幕的魔王機器。</li>
          <li><b>遇到訓練機器就出牌。</b>每回合 3 點能量、抽 5 張牌，把牌拖到英雄身上的部位，把機器的<b>課表打滿</b>就贏。回合結束手牌全丟，下回合抽新的。</li>
          <li><b>機器每回合都會扣精神</b>，右上角的大數字就是這回合會扣多少。黃色裝置和白色恢復可以「撐住」擋掉它。<b>精神整輪共用</b>，扣到 0 這一輪就結束。</li>
          <li><b>照 1 → 2 → 3 上菜。</b>前菜、主菜、收尾照順序出完就是一套套餐，收尾那張進度大幅加成，還會回精神、多抽牌。順序亂了會打折。</li>
          <li><b>牌組是你一路組出來的。</b>每練完一台機器可以三張挑一張加進牌組。標著<b>大招</b>的牌最強；休息站可以把牌升級，福利社可以把爛牌丟掉。</li>
          <li><b>道具和飲料。</b>強敵機器、置物櫃、福利社會給道具，整輪有效；飲料最多帶兩瓶，危急的時候點上面那一條喝掉。</li>
          <li>每張牌都會讓那個部位變大或變長，還可能帶上火、水、風、地、電。<b>長相就是戰鬥方式</b>：每一幕魔王之後有一場英雄自己打的實戰，贏了回精神、拿魔王道具。</li>
          <li>三幕打完就畢業。評分越高名聲越高，事務所升級會解鎖新牌，下一位英雄開局更壯。</li>
        </ol>
        <div class="title-actions"><button id="introClose" type="button" class="primary">出發</button></div>
      </div>
    </section>
    <section class="meta-screen settings-screen" id="settingsScreen" hidden>
      <div class="settings-card">
        <h2>設定</h2>
        <label><span>音效音量</span><input id="volumeRange" type="range" min="0" max="100" step="1"><output id="volumeValue"></output></label>
        <label><span>配樂音量</span><input id="musicRange" type="range" min="0" max="100" step="1"><output id="musicValue"></output></label>
        <div class="settings-row"><span>顯示</span>
          <div class="segmented"><button id="windowedButton" type="button">視窗</button><button id="fullscreenButton" type="button">全螢幕</button></div></div>
        <div class="title-actions">
          <button id="settingsClose" type="button" class="primary">繼續</button>
          <button id="settingsTitle" type="button">回標題</button>
          <button id="settingsWipe" type="button" class="danger">刪除全部紀錄</button>
          <button id="settingsQuit" type="button">離開遊戲</button>
        </div>
        <p class="settings-note" id="settingsNote"></p>
      </div>
    </section>`;
  frame.append(layer);
  const $ = selector => layer.querySelector(selector);
  const screens = { title: $("#titleScreen"), hall: $("#hallScreen"), graduate: $("#graduateScreen"), settings: $("#settingsScreen"), intro: $("#introScreen"), creator: $("#creatorScreen"),
    duel: $("#duelScreen"), codex: $("#codexScreen") };
  let stageModule = null;
  const viewers = {};
  let titleCycle = null, settingsFrom = null, wipeArmed = false, pendingGraduate = null;

  async function viewer(id) {
    if (viewers[id]) return viewers[id];
    stageModule ??= import("./hero-maker-stage.mjs");
    const { mountHeroPreview } = await stageModule;
    viewers[id] = mountHeroPreview($(`#${id}`), {});
    return viewers[id];
  }

  function show(name) {
    for (const [key, node] of Object.entries(screens)) node.hidden = key !== name;
    layer.classList.toggle("open", name !== null);
    for (const [id, view] of Object.entries(viewers)) {
      view.setActive((id === "titleHero" && name === "title") || (id === "hallHero" && name === "hall")
        || (id === "graduateHero" && name === "graduate") || (id === "creatorHero" && name === "creator")
        || ((id === "duelMine" || id === "duelRival") && name === "duel"));
    }
    if (name !== "title" && titleCycle) { clearInterval(titleCycle); titleCycle = null; }
  }

  const part = (size = 0, length = 0, effectId = "neutral", color = null) => ({ size, length, effectId, color });
  const SHOWCASE = [
    ["第 1 天的見習生", {}],
    ["狂吃不練 → 肚子包不住", { core: part(1.4), butt: part(1.5), physique: { muscle: 0.05, belly: 1, tier: 0 } }],
    ["練力量 → 美漫重裝", { arms: part(1.2), core: part(0.8), physique: { muscle: 0.6, belly: 0, tier: 2, route: "comic" } }],
    ["練速度 → 學院機動", { legs: part(0.4, 1.6), arms: part(0.5, 0.8), physique: { muscle: 0.3, belly: 0, tier: 2, route: "academy" } }],
    ["只練手 → 巨拳火焰", { arms: part(3.6, 1, "fire", "#ef4a38"), physique: { muscle: 0.5, belly: 0, tier: 2, route: "comic" } }],
    ["頭槌流 → 巨頭冰河", { head: part(3.4, 0.6, "ice", "#9ce1ff"), physique: { muscle: 0.3, belly: 0.2, tier: 2, route: "academy" } }],
    ["美漫重裝・極限", { arms: part(2.6, 1), core: part(2.2), legs: part(1, 0.6), physique: { muscle: 1, belly: 0, tier: 3, route: "comic" } }],
    ["學院機動・極限", { legs: part(1.2, 3.2), arms: part(1.4, 1.6), physique: { muscle: 0.55, belly: 0, tier: 3, route: "academy" } }],
  ];

  async function showTitle() {
    show("title");
    const saved = globalThis.HeroMakerSave?.load();
    $("#titleStart").textContent = saved && saved.run.screen !== "over" && (saved.run.act > 1 || saved.run.visited.length > 0) ? `繼續養成（第 ${saved.run.act} 幕・第 ${saved.run.visited.length} 站）` : "開始養成";
    $("#titleOffice").textContent = `${rankName()}｜事務所第 ${level()} 級｜名聲 ${data.fame}｜已畢業 ${data.hall.length} 位英雄`;
    try {
      const view = await viewer("titleHero");
      view.setActive(!screens.title.hidden);
      let index = 0;
      const next = () => {
        const [label, look] = SHOWCASE[index % SHOWCASE.length];
        view.update(look);
        view.playOnce(index % SHOWCASE.length === 1 ? "eat" : index % SHOWCASE.length ? "raise" : "idle", 1.2);
        $("#titleForm").textContent = label;
        index += 1;
      };
      next();
      clearInterval(titleCycle);
      titleCycle = setInterval(next, 2600);
    } catch (error) {
      console.error("title hero", error);
    }
  }

  async function showHall() {
    show("hall");
    $("#hallSummary").textContent = `${rankName()}・事務所第 ${level()} 級（之後的英雄開局 HP +${perks().hp}、力量 +${perks().power}）`;
    const list = $("#hallList");
    list.innerHTML = "";
    const view = await viewer("hallHero").catch(() => null);
    view?.setActive(!screens.hall.hidden);
    const pick = (entry, button) => {
      list.querySelectorAll("button").forEach(item => item.classList.toggle("active", item === button));
      view?.update(entry.appearance || {});
      view?.playOnce("victory", 1.2);
      $("#hallCaption").textContent = `${entry.name}｜評分 ${entry.wins} / 10｜評級 ${grade(entry.wins)}`;
    };
    data.hall.forEach((entry, index) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = `<b></b><span></span><em></em>`;
      button.querySelector("b").textContent = grade(entry.wins);
      button.querySelector("span").textContent = entry.name;
      button.querySelector("em").textContent = `第 ${entry.runNumber} 輪・評分 ${entry.wins} / 10`;
      button.addEventListener("click", () => { sfx("click"); pick(entry, button); });
      item.append(button);
      list.append(item);
      if (index === 0) pick(entry, button);
    });
    if (!data.hall.length) { view?.update({}); $("#hallCaption").textContent = "還沒有畢業的英雄。打進第二幕的英雄就會登錄在這裡。"; }
  }

  // ── 角色代碼（2026-12-06 業主「記錄自己的角色代碼來挑戰其他角色」）──
  // 代碼就是英雄本身：名字、戰績、基礎、戰衣、五個部位的養成數值。不用伺服器，貼上就能還原出同一位英雄。
  const NUM_KEYS = ["size", "length", "elasticity", "power", "speed", "guard", "strain", "fat", "tone", "reps", "gear", "brain"];
  const rulesOf = () => globalThis.HeroMakerRules;
  const round2 = value => Math.round((Number(value) || 0) * 100) / 100;
  const checkOf = body => { let sum = 7; for (let index = 0; index < body.length; index += 1) sum = (sum * 31 + body.charCodeAt(index)) % 1296; return sum.toString(36).padStart(2, "0"); };
  function encodeHero(hero) {
    try {
      const rules = rulesOf(), elements = Object.keys(rules.BASE_ELEMENTS);
      const packed = rules.ALL_PARTS.map(id => {
        const part = hero.parts[id];
        return [NUM_KEYS.map(key => round2(part[key])), elements.map(key => round2(part.elements?.[key])),
          (part.elementOrder || []).map(key => elements.indexOf(key)).filter(index => index >= 0), part.forcedEffect || 0, part.mutation || 0];
      });
      const json = JSON.stringify({ v: 1, n: String(hero.name).slice(0, 60), w: hero.wins | 0, l: hero.losses | 0,
        b: [hero.base?.body || "male", hero.base?.species || "human"], c: rules.readCostume(hero.costume), p: packed });
      const bytes = new TextEncoder().encode(json);
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const body = btoa(binary).split("+").join("-").split("/").join("_").split("=").join("");
      return `HM1-${body}-${checkOf(body)}`;
    } catch (error) {
      console.error("hero code", error);
      return "";
    }
  }
  // 回傳 { name, wins, losses, parts, appearance, code }；代碼壞掉或被改過回傳 null
  function decodeHero(text) {
    try {
      const code = String(text || "").split(/[^A-Za-z0-9_-]/).join("");
      const cut = code.lastIndexOf("-");
      if (!code.startsWith("HM1-") || cut < 5) return null;
      const body = code.slice(4, cut);
      if (checkOf(body) !== code.slice(cut + 1)) return null;
      const binary = atob(body.split("-").join("+").split("_").join("/"));
      const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0))));
      const rules = rulesOf(), elements = Object.keys(rules.BASE_ELEMENTS);
      if (raw?.v !== 1 || !Array.isArray(raw.p) || raw.p.length !== rules.ALL_PARTS.length) return null;
      const parts = rules.createFreshParts();
      const number = value => (Number.isFinite(value) ? clamp(value, 0, 999) : 0);
      const word = value => (typeof value === "string" && value.length <= 24 && value.split(/[a-z_]/).join("") === "" ? value : null);
      rules.ALL_PARTS.forEach((id, index) => {
        const [numbers, amounts, order, forced, mutation] = raw.p[index];
        NUM_KEYS.forEach((key, at) => { parts[id][key] = number(numbers?.[at]); });
        elements.forEach((key, at) => { parts[id].elements[key] = number(amounts?.[at]); });
        parts[id].elementOrder = (Array.isArray(order) ? order : []).map(at => elements[at]).filter(Boolean).slice(0, elements.length);
        parts[id].forcedEffect = rules.EFFECTS[word(forced)] ? forced : null;
        parts[id].mutation = rules.ARCHETYPES[word(mutation)] ? mutation : null;
      });
      const base = { body: ["male", "female", "neutral"].includes(raw.b?.[0]) ? raw.b[0] : "male",
        species: ["human", "wolf", "cat", "rabbit"].includes(raw.b?.[1]) ? raw.b[1] : "human" };
      const appearance = rules.getHeroAppearance(parts);
      appearance.physique.base = base;
      appearance.physique.costume = rules.readCostume(raw.c) ?? rules.getCostume(parts, base, appearance.physique.route, appearance.physique.powers);
      return { name: String(raw.n || "無名英雄").slice(0, 60), wins: number(raw.w) | 0, losses: number(raw.l) | 0, parts, appearance, code };
    } catch {
      return null;
    }
  }
  async function copyText(text, button) {
    let done = false;
    try { await navigator.clipboard.writeText(text); done = true; } catch { /* 沒有剪貼簿權限時，代碼框本身可以全選複製 */ }
    const label = button.textContent;
    button.textContent = done ? "已複製" : "請在代碼框按 Ctrl+A、Ctrl+C";
    setTimeout(() => { button.textContent = label; }, 1800);
  }

  // ── 能力圖鑑：養出過的能力零件、特殊原型、元素之軀（畢業時登記）──
  function codexEntries() {
    const rules = rulesOf();
    const powers = rules.POWER_RULES.filter(rule => rule.id !== "elembody").map(rule => ({ key: `power:${rule.id}`, name: rule.name, note: rule.note, group: "能力零件" }));
    const bodies = Object.entries(rules.EFFECTS).filter(([id]) => id !== "neutral").map(([id, effect]) => ({ key: `body:${id}`, name: `${effect.name}之軀`,
      note: `四個以上的部位都是${effect.name}屬性，整個身體變成${effect.name}`, group: "元素之軀" }));
    const archetypes = Object.entries(rules.ARCHETYPES).map(([id, item]) => ({ key: `arch:${id}`, name: item.name, note: item.note, group: "特殊原型" }));
    return [...powers, ...bodies, ...archetypes];
  }
  function keysOf(parts) {
    const rules = rulesOf();
    const keys = rules.getPowers(parts).map(power => (power.id === "elembody" ? `body:${power.element}` : `power:${power.id}`));
    const archetype = rules.getArchetype(parts);
    if (archetype) keys.push(`arch:${archetype.id}`);
    return keys;
  }
  function discover(parts) {
    try {
      const names = Object.fromEntries(codexEntries().map(item => [item.key, item.name]));
      const fresh = keysOf(parts).filter(key => names[key] && !data.codex.includes(key));
      data.codex.push(...fresh);
      return fresh.map(key => names[key]);
    } catch (error) {
      console.error("codex", error);
      return [];
    }
  }
  // 紀錄與解鎖：這一輪做過什麼、事務所升級會開哪些牌、每種能力怎麼養出來（沒養過的也看得到名字和條件）
  let codexFrom = "title";
  function showCodex(from = "title") {
    codexFrom = from;
    show("codex");
    const entries = codexEntries();
    const have = entries.filter(item => data.codex.includes(item.key)).length;
    $("#codexSummary").textContent = `能力已養出 ${have}／${entries.length}｜${rankName()}第 ${level()} 級｜已畢業 ${data.hall.length} 位英雄`;
    const body = $("#codexBody");
    body.innerHTML = "";
    const section = (text, className) => {
      const title = document.createElement("h3"), list = document.createElement("ul");
      title.textContent = text;
      list.className = className;
      body.append(title, list);
      return list;
    };
    const row = (list, name, note, className) => {
      const cell = document.createElement("li"), head = document.createElement("b"), tail = document.createElement("span");
      cell.className = className;
      head.textContent = name;
      tail.textContent = note;
      cell.append(head, tail);
      list.append(cell);
    };
    const log = globalThis.HeroMakerLog?.() ?? [];
    if (from === "game" || log.length) {
      const list = section(`這一輪的紀錄（${log.length} 筆，新的在上面）`, "journal-log");
      if (!log.length) row(list, "還沒有紀錄", "出第一張牌之後，這裡會記下每一步", "locked");
      for (const line of [...log].reverse()) {
        const [day, ...rest] = line.split("｜");
        row(list, day, rest.join("｜"), line.includes("★") ? "found" : "plain");
      }
    }
    const cards = rulesOf().CARDS ?? [];
    const top = Math.max(0, ...cards.map(card => card.unlock ?? 0));
    const office = section("事務所升級會多出來的牌（英雄畢業時，那一輪贏幾場就加幾點名聲；每 4 點升一級）", "journal-office");
    for (let step = 1; step <= top; step += 1) {
      const names = cards.filter(card => (card.unlock ?? 0) === step).map(card => card.name).join("、");
      const open = level() >= step;
      row(office, open ? `第 ${step} 級　已解鎖` : `第 ${step} 級　還差 ${step * 4 - data.fame} 點名聲`, names, open ? "found" : "locked");
    }
    for (const group of ["能力零件", "元素之軀", "特殊原型"]) {
      const title = document.createElement("h3");
      const items = entries.filter(item => item.group === group);
      title.textContent = `${group}（${items.filter(item => data.codex.includes(item.key)).length}／${items.length}）`;
      const grid = document.createElement("ul");
      for (const item of items) {
        const found = data.codex.includes(item.key);
        const cell = document.createElement("li");
        cell.className = found ? "found" : "locked";
        const name = document.createElement("b"), note = document.createElement("span");
        name.textContent = found ? `${item.name}　已養出` : item.name;
        note.textContent = item.note;
        cell.append(name, note);
        grid.append(cell);
      }
      body.append(title, grid);
    }
  }

  // ── 挑戰擂台：我畢業的英雄 對 朋友代碼裡的英雄，自動打一場 ──
  // 同一組對戰（兩個代碼）每次結果都一樣，所以兩邊各自在自己電腦打，看到的勝負是同一個。
  let duelMine = null, duelRival = null, duelTimer = null;
  function fighterOf(hero) {
    const rules = rulesOf();
    const sum = key => rules.ALL_PARTS.reduce((total, id) => total + (hero.parts[id][key] || 0), 0);
    const elements = rules.ALL_PARTS.reduce((total, id) => total + Object.values(hero.parts[id].elements).reduce((a, b) => a + b, 0), 0);
    const powers = rules.getPowers(hero.parts), archetype = rules.getArchetype(hero.parts);
    const boost = 1 + 0.1 * powers.length + (archetype ? 0.15 : 0);
    return { name: hero.name, moves: [...(archetype ? [archetype.name] : []), ...powers.map(power => power.name)],
      hp: Math.round((120 + 4 * sum("size") + 3 * sum("guard") + 2 * sum("fat")) * (archetype ? 1.15 : 1)),
      attack: (10 + 0.9 * sum("power") + 0.35 * sum("size") + 0.15 * sum("brain") + 0.3 * elements) * boost,
      speed: 10 + sum("speed") + 0.5 * sum("length"), guard: 0.3 * sum("guard") + 0.1 * sum("elasticity") };
  }
  function runDuel(mine, rival) {
    const pair = [mine.code, rival.code].sort().join("|");
    let seed = 2166136261;
    for (let index = 0; index < pair.length; index += 1) seed = Math.imul(seed ^ pair.charCodeAt(index), 16777619) >>> 0;
    const random = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    // 行動順序照代碼排（不是照「誰是我」），兩邊電腦才會算出同一場
    const first = mine.code <= rival.code;
    const sides = [{ ...fighterOf(first ? mine : rival), mine: first }, { ...fighterOf(first ? rival : mine), mine: !first }];
    sides.forEach(side => { side.max = side.hp; side.gauge = 0; });
    const log = [];
    for (let action = 0; action < 40 && sides.every(side => side.hp > 0); ) {
      for (const side of sides) side.gauge += side.speed;
      for (const [index, side] of sides.entries()) {
        const other = sides[1 - index];
        if (side.gauge < 100 || side.hp <= 0 || other.hp <= 0) continue;
        side.gauge -= 100;
        action += 1;
        if (random() < clamp((other.speed - side.speed) / 400, 0, 0.25)) { log.push({ mine: side.mine, text: `${other.name} 閃開了 ${side.name} 的攻擊。` }); continue; }
        const move = side.moves.length && random() < 0.35 ? side.moves[Math.floor(random() * side.moves.length)] : null;
        const damage = Math.max(2, Math.round(side.attack * 0.42 * (0.8 + 0.4 * random()) * (move ? 1.5 : 1) - other.guard * 0.25));
        other.hp = Math.max(0, other.hp - damage);
        log.push({ mine: side.mine, text: `${side.name}${move ? `用「${move}」` : "出拳"}打出 ${damage}，${other.name} 剩 ${other.hp}。` });
      }
    }
    const me = sides.find(side => side.mine), foe = sides.find(side => !side.mine);
    const win = foe.hp <= 0 ? true : me.hp <= 0 ? false : me.hp / me.max >= foe.hp / foe.max;
    return { win, log, me, foe };
  }
  const describe = hero => {
    const fighter = fighterOf(hero);
    return `${hero.name}｜HP ${fighter.hp}・攻 ${Math.round(fighter.attack)}・速 ${Math.round(fighter.speed)}・防 ${Math.round(fighter.guard)}｜${fighter.moves.join("＋") || "沒有能力"}`;
  };
  async function setDuelSide(which, hero) {
    if (which === "mine") duelMine = hero; else duelRival = hero;
    const id = which === "mine" ? "duelMine" : "duelRival";
    $(`#${id}Caption`).textContent = hero ? describe(hero) : which === "mine" ? "還沒有帶代碼的畢業英雄。打進第二幕的英雄就會出現在這裡。" : "貼上代碼後按「載入對手」。";
    if (which === "mine") $("#duelMineCode").value = hero?.code || "";
    $("#duelFight").disabled = !(duelMine && duelRival);
    const view = await viewer(id).catch(() => null);
    view?.setActive(!screens.duel.hidden);
    view?.update(hero?.appearance || {});
    view?.setPose("idle");
  }
  function fillDuelLists() {
    const mine = $("#duelMineSelect"), rival = $("#duelRivalSelect");
    mine.innerHTML = ""; rival.innerHTML = "";
    data.hall.filter(entry => entry.code).forEach(entry => { const option = document.createElement("option"); option.value = entry.code; option.textContent = `${entry.name}（${entry.wins} 勝 ${entry.losses} 敗）`; mine.append(option); });
    const blank = document.createElement("option"); blank.value = ""; blank.textContent = data.rivals.length ? "存過的對手…" : "還沒有存過對手"; rival.append(blank);
    data.rivals.forEach(entry => { const option = document.createElement("option"); option.value = entry.code; option.textContent = entry.name; rival.append(option); });
    // 自己的名人堂也能當對手：沒有朋友的代碼時，拿兩位自己的英雄互打
    data.hall.filter(entry => entry.code).forEach(entry => { const option = document.createElement("option"); option.value = entry.code; option.textContent = `名人堂：${entry.name}`; rival.append(option); });
  }
  async function showDuel() {
    show("duel");
    clearInterval(duelTimer);
    $("#duelSummary").textContent = `擂台戰績 ${data.duels.wins} 勝 ${data.duels.losses} 敗。把代碼傳給朋友，兩邊各自開打，看到的勝負會一樣。`;
    $("#duelLog").innerHTML = ""; $("#duelResult").textContent = "";
    fillDuelLists();
    await setDuelSide("mine", decodeHero($("#duelMineSelect").value));
    await setDuelSide("rival", duelRival);
  }
  function loadRival(code) {
    const hero = decodeHero(code);
    $("#duelResult").textContent = hero ? "" : "這串代碼讀不出來：可能少複製了幾個字，請朋友重新複製一次。";
    if (!hero) return;
    if (!data.rivals.some(entry => entry.code === hero.code) && !data.hall.some(entry => entry.code === hero.code)) {
      data.rivals.unshift({ name: hero.name, code: hero.code });
      data.rivals.length = Math.min(data.rivals.length, 20);
      persist();
      fillDuelLists();
      $("#duelMineSelect").value = duelMine?.code || $("#duelMineSelect").value;
    }
    $("#duelRivalCode").value = "";
    void setDuelSide("rival", hero);
  }
  async function fight() {
    if (!duelMine || !duelRival) return;
    clearInterval(duelTimer);
    const result = runDuel(duelMine, duelRival);
    const list = $("#duelLog");
    list.innerHTML = ""; $("#duelResult").textContent = "對戰中…";
    $("#duelFight").disabled = true;
    const [mineView, rivalView] = await Promise.all([viewer("duelMine").catch(() => null), viewer("duelRival").catch(() => null)]);
    let index = 0;
    duelTimer = setInterval(() => {
      const line = result.log[index];
      if (line) {
        const item = document.createElement("li");
        item.className = line.mine ? "mine" : "rival";
        item.textContent = line.text;
        list.append(item);
        list.scrollTop = list.scrollHeight;
        (line.mine ? mineView : rivalView)?.playOnce("cross", 0.4);
        sfx("click");
        index += 1;
        return;
      }
      clearInterval(duelTimer);
      if (result.win) data.duels.wins += 1; else data.duels.losses += 1;
      persist();
      sfx(result.win ? "win" : "lose");
      (result.win ? mineView : rivalView)?.setPose("victory");
      $("#duelResult").textContent = `${result.win ? "勝利" : "落敗"}！${duelMine.name}（剩 ${result.me.hp}／${result.me.max}）對 ${duelRival.name}（剩 ${result.foe.hp}／${result.foe.max}）`;
      $("#duelSummary").textContent = `擂台戰績 ${data.duels.wins} 勝 ${data.duels.losses} 敗。把代碼傳給朋友，兩邊各自開打，看到的勝負會一樣。`;
      $("#duelFight").disabled = false;
    }, 320);
  }

  function graduate(entry) {
    const before = level();
    data.fame += entry.wins;
    data.runs += 1;
    const code = entry.parts ? encodeHero({ name: entry.name, wins: entry.wins, losses: entry.losses, parts: entry.parts,
      base: entry.appearance?.physique?.base, costume: entry.appearance?.physique?.costume }) : "";
    const found = entry.parts ? discover(entry.parts) : [];
    data.hall.unshift({ name: String(entry.name).slice(0, 60), wins: entry.wins, losses: entry.losses, runNumber: entry.runNumber, appearance: entry.appearance, code });
    data.hall.length = Math.min(data.hall.length, 40);
    entry = { ...entry, code, found };
    persist();
    const unlocked = (globalThis.HeroMakerRules?.CARDS ?? [])
      .filter(card => (card.unlock ?? 0) > before && (card.unlock ?? 0) <= level()).map(card => card.name);
    pendingGraduate = { entry, leveled: level() > before, unlocked };
    // Steam 成就（沒接 Steam 時 achieve 不存在，什麼都不會發生）
    desktop?.achieve?.("FIRST_GRADUATE");
    if (entry.wins >= 10) desktop?.achieve?.("PERFECT_HERO");
    if (entry.wins === 0) desktop?.achieve?.("ZERO_WIN_HERO");
    if (level() >= 5) desktop?.achieve?.("OFFICE_LV5");
    if (data.hall.length >= 10) desktop?.achieve?.("HALL_OF_TEN");
  }

  async function showGraduation() {
    if (!pendingGraduate) return false;
    const { entry, leveled, unlocked } = pendingGraduate;
    pendingGraduate = null;
    show("graduate");
    sfx("graduate");
    $("#graduateName").textContent = entry.name;
    $("#graduateGrade").textContent = grade(entry.wins);
    $("#graduateRecord").textContent = `這一輪評分 ${entry.wins} / 10，已登錄英雄名人堂。`;
    $("#graduateFame").textContent = `名聲 +${entry.wins}（累計 ${data.fame}）｜${rankName()}第 ${level()} 級${leveled ? "：事務所升級！下一位英雄開局更壯。" : ""}${unlocked.length ? `解鎖新菜單：${unlocked.join("、")}。` : ""}`;
    $("#graduateCode").value = entry.code || "";
    $("#graduateCodex").textContent = entry.found?.length ? `圖鑑新發現：${entry.found.join("、")}。` : "";
    const view = await viewer("graduateHero").catch(() => null);
    view?.setActive(!screens.graduate.hidden);
    view?.update(entry.appearance || {});
    view?.setPose("victory");
    return true;
  }

  function openSettings(from) {
    settingsFrom = from;
    wipeArmed = false;
    $("#settingsWipe").textContent = "刪除全部紀錄";
    $("#settingsNote").textContent = desktop?.steamStatus?.() ?? "";
    // 戰鬥是自動進行的，中途回標題會讓它在標題底下繼續打，所以戰鬥中先不給回
    const fighting = document.querySelector("#battleScreen")?.hidden === false && document.querySelector("#resultOverlay")?.hidden !== false;
    $("#settingsTitle").hidden = fighting;
    $("#volumeRange").value = Math.round(data.volume * 100);
    $("#musicRange").value = Math.round(data.music * 100);
    syncSettings();
    show("settings");
  }
  function syncSettings() {
    $("#volumeValue").textContent = `${Math.round(data.volume * 100)}`;
    $("#musicValue").textContent = `${Math.round(data.music * 100)}`;
    $("#volumeRange").style.setProperty("--fill", `${Math.round(data.volume * 100)}%`);
    $("#musicRange").style.setProperty("--fill", `${Math.round(data.music * 100)}%`);
    const full = Boolean(document.fullscreenElement) || desktop?.isFullscreen?.() === true;
    $("#fullscreenButton").classList.toggle("active", full);
    $("#windowedButton").classList.toggle("active", !full);
  }
  async function setFullscreen(on) {
    try {
      if (desktop?.setFullscreen) await desktop.setFullscreen(on);
      else if (on) await document.documentElement.requestFullscreen();
      else if (document.fullscreenElement) await document.exitFullscreen();
    } catch (error) {
      console.error("fullscreen", error);
    }
    setTimeout(syncSettings, 150);
  }
  function quit() {
    if (desktop?.quit) desktop.quit(); else globalThis.close();
  }

  layer.addEventListener("click", event => { if (event.target.closest("button")) { ensureAudio(); startMusic(); } }, true);
  // 開場選基礎：只有「全新的一位英雄」（第一幕、地圖上一站都還沒走）才會問，接續進度不問
  const isFreshHero = () => {
    const saved = globalThis.HeroMakerSave?.load();
    return !saved || (saved.run.act === 1 && saved.run.visited.length === 0 && saved.phase === "map");
  };
  const BODY_IDS = ["male", "female", "neutral"], SPECIES_IDS = ["human", "wolf", "cat", "rabbit"];
  function announceBase() {
    persist();
    globalThis.dispatchEvent(new Event("hero-base-changed"));
  }
  async function showCreator() {
    show("creator");
    const sync = () => {
      layer.querySelectorAll("#creatorBody button").forEach(button => button.classList.toggle("active", button.dataset.body === data.base.body));
      layer.querySelectorAll("#creatorSpecies button").forEach(button => button.classList.toggle("active", button.dataset.species === data.base.species));
    };
    sync();
    const view = await viewer("creatorHero").catch(() => null);
    view?.setActive(!screens.creator.hidden);
    const preview = () => { view?.update({ physique: { muscle: 0.2, tier: 0, base: { ...data.base } } }); view?.playOnce("victory", 0.9); };
    preview();
    layer.querySelector("#creatorBody").onclick = event => {
      const body = event.target.closest("button")?.dataset.body;
      if (!BODY_IDS.includes(body)) return;
      data.base.body = body; sfx("click"); sync(); preview();
    };
    layer.querySelector("#creatorSpecies").onclick = event => {
      const species = event.target.closest("button")?.dataset.species;
      if (!SPECIES_IDS.includes(species)) return;
      data.base.species = species; sfx("click"); sync(); preview();
    };
  }
  const enterGame = () => { if (isFreshHero()) void showCreator(); else show(null); };
  $("#creatorConfirm").addEventListener("click", () => { sfx("train"); announceBase(); show(null); });
  $("#titleStart").addEventListener("click", () => {
    sfx("click");
    if (data.seenIntro) { enterGame(); return; }
    show("intro");
  });
  $("#introClose").addEventListener("click", () => { sfx("click"); data.seenIntro = true; persist(); enterGame(); });
  $("#titleHall").addEventListener("click", () => { sfx("click"); void showHall(); });
  $("#titleSettings").addEventListener("click", () => { sfx("click"); openSettings("title"); });
  $("#titleQuit").addEventListener("click", quit);
  $("#hallBack").addEventListener("click", () => { sfx("click"); void showTitle(); });
  $("#titleDuel").addEventListener("click", () => { sfx("click"); void showDuel(); });
  $("#titleCodex").addEventListener("click", () => { sfx("click"); showCodex(); });
  $("#duelBack").addEventListener("click", () => { sfx("click"); clearInterval(duelTimer); void showTitle(); });
  $("#codexBack").addEventListener("click", () => { sfx("click"); if (codexFrom === "game") show(null); else void showTitle(); });
  $("#journalButton").addEventListener("click", () => { sfx("click"); showCodex("game"); });
  $("#duelCopy").addEventListener("click", () => void copyText($("#duelMineCode").value, $("#duelCopy")));
  $("#graduateCopy").addEventListener("click", () => void copyText($("#graduateCode").value, $("#graduateCopy")));
  $("#duelLoad").addEventListener("click", () => { sfx("click"); loadRival($("#duelRivalCode").value); });
  $("#duelMineSelect").addEventListener("change", event => void setDuelSide("mine", decodeHero(event.target.value)));
  $("#duelRivalSelect").addEventListener("change", event => { if (event.target.value) loadRival(event.target.value); });
  $("#duelFight").addEventListener("click", () => void fight());
  $("#graduateNext").addEventListener("click", () => { sfx("click"); enterGame(); });
  $("#graduateTitle").addEventListener("click", () => { sfx("click"); void showTitle(); });
  $("#metaMenuButton").addEventListener("click", () => { sfx("click"); openSettings("game"); });
  $("#settingsClose").addEventListener("click", () => { sfx("click"); if (settingsFrom === "title") void showTitle(); else show(null); });
  $("#settingsTitle").addEventListener("click", () => { sfx("click"); void showTitle(); });
  $("#settingsQuit").addEventListener("click", quit);
  $("#fullscreenButton").addEventListener("click", () => void setFullscreen(true));
  $("#windowedButton").addEventListener("click", () => void setFullscreen(false));
  $("#volumeRange").addEventListener("input", event => {
    data.volume = Number(event.target.value) / 100;
    if (master) master.gain.value = data.volume;
    syncSettings(); persist(); sfx("click");
  });
  $("#musicRange").addEventListener("input", event => {
    data.music = Number(event.target.value) / 100;
    if (musicGain) musicGain.gain.value = data.music * 0.5;
    syncSettings(); persist();
  });
  $("#settingsWipe").addEventListener("click", () => {
    if (!wipeArmed) {
      wipeArmed = true;
      $("#settingsWipe").textContent = "再按一次確定刪除";
      $("#settingsNote").textContent = "會清掉進行中的養成、名人堂與事務所等級，無法復原。";
      return;
    }
    globalThis.HeroMakerSave?.clear();
    try { globalThis.HeroMakerStore.removeItem(KEY); } catch (error) { console.error("meta wipe", error); }
    location.reload();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (!screens.settings.hidden) $("#settingsClose").click();
    else if (!layer.classList.contains("open")) openSettings("game");
  });
  document.addEventListener("fullscreenchange", syncSettings);

  globalThis.HeroMakerMeta = Object.freeze({
    sfx, perks, level, graduate, showGraduation, showTitle, encodeHero, decodeHero, runDuel,
    base: () => ({ ...data.base }),
    difficulty: runNumber => 1 + Math.max(0, runNumber - 1) * 0.08,
  });
  void showTitle();
})();
