// 牌組引擎：純規則、不碰畫面。所有結果都寫進 b.ev，由畫面照順序播。
// 出牌預覽＝複製一份狀態真的打一次，所以牌面寫多少就是打多少。
(() => {
  "use strict";
  const HAND_MAX = 10, CHAIN_MAX = 3;
  // 流派＝選哪種新人；kit 是起手的招牌牌，loop 是「怎麼滾起來」的三步，grow 是天生比較強的能力
  const SCHOOLS = {
    fire: { name: "燃燒流", glyph: "火", word: "燃燒", loop: ["點火", "越燒越旺", "引爆"], kit: ["chili_menu", "sauna_duel", "explosive_burpee"], color: "#ef3f2d", grow: "vit" },
    water: { name: "冰凍流", glyph: "冰", word: "冰凍", loop: ["疊冰", "凍住對手", "趁機痛打"], kit: ["frost_visor", "bubble_gloves"], color: "#1b7fd6", grow: "wit" },
    electric: { name: "連擊流", glyph: "電", word: "連打", loop: ["便宜牌狂出", "越出越多", "落雷"], kit: ["storm_ramune", "thunder_belt", "static_patch"], color: "#7a45d0", grow: "spd" },
    air: { name: "循環流", glyph: "風", word: "抽牌", loop: ["一直抽牌", "抽牌就打人", "停不下來"], kit: ["cloud_candy", "rainbow_jelly"], color: "#159a8c", grow: "cha" },
    earth: { name: "岩甲流", glyph: "地", word: "格擋", loop: ["疊高格擋", "格擋不消失", "拿格擋去撞"], kit: ["mud_mask", "weighted_suit"], color: "#94602f", grow: "vit" },
    muscle: { name: "力量流", glyph: "力", word: "力量", loop: ["長肌肉", "每一下都變痛", "連打"], kit: ["iron_spinach", "punch_bag", "wall_headbutt"], color: "#d6452b", grow: "pow" },
  };
  const TYPES = { attack: { name: "攻擊" }, skill: { name: "技能" }, power: { name: "能力" }, junk: { name: "狀態" } };
  // 關鍵字說明：牌、對手、遺物共用同一份
  const KEYWORDS = {
    格擋: "抵銷受到的傷害。你的回合開始時歸零。", 力量: "每一下攻擊多造成這麼多傷害。", 敏捷: "從牌獲得的格擋增加這麼多。",
    易傷: "受到的攻擊傷害增加 50%。每回合減少 1 層。", 虛弱: "攻擊造成的傷害減少 25%。每回合減少 1 層。", 脆弱: "從牌獲得的格擋減少 25%。每回合減少 1 層。",
    燃燒: "回合開始時，失去等同層數的生命，然後層數減 1。對手倒下時，剩下的燃燒會跳到下一名對手。", 引爆: "立即失去等同燃燒層數的生命，層數不會減少。",
    冰凍: "疊滿時結凍。", 結凍: "跳過下一回合，並且受到的攻擊傷害增加 50%。", 消耗: "打出後，直到戰鬥結束都不會再出現。", 升級: "牌的數值變強。每張牌只能升級一次。",
  };

  // v 的兩個數字＝[原本, 升級後]。{d..}＝攻擊傷害（會算進力量、虛弱、易傷），{b..}＝格擋（會算進敏捷、脆弱），其餘照寫。
  const A = "attack", S = "skill", P = "power";
  const C = (id, name, school, type, cost, rarity, v, text, play, more = {}) => ({ id, name, school, type, cost, rarity, v, text, play, gives: [], wants: [], ...more });
  const combo = b => b.played + 1;      // 牌還在手上時，打出去會是第幾張
  const CARDS = [
    // ── 起手牌 ──
    C("shadow_boxing", "對空千拳", null, A, 1, "basic", { d: [6, 9] }, "造成 {d} 點傷害。", (x, v) => x.hit(v.d), { wants: ["str"] }),
    C("stretch_band", "彈力帶伸展", null, S, 1, "basic", { b: [5, 8] }, "獲得 {b} 點格擋。", (x, v) => x.guard(v.b), { gives: ["block"] }),
    // ── 火：燃燒 ──
    C("chili_menu", "爆辣辣椒餐", "fire", S, 1, "common", { n: [7, 10] }, "給予 {n} 層燃燒。", (x, v) => x.burn(v.n), { gives: ["burn"] }),
    C("ghost_pepper_wings", "地獄辣雞翅", "fire", A, 1, "common", { d: [8, 10], n: [4, 6] }, "造成 {d} 點傷害。給予 {n} 層燃燒。", (x, v) => { x.hit(v.d); x.burn(v.n); }, { gives: ["burn"] }),
    C("midnight_ramen", "宵夜豚骨拉麵", "fire", S, 0, "common", { n: [4, 6] }, "給予所有對手 {n} 層燃燒。", (x, v) => x.all(() => x.burn(v.n)), { all: true, gives: ["burn", "cheap"] }),
    C("sauna_duel", "三溫暖耐力賽", "fire", S, 1, "common", { b: [10, 13], n: [4, 6] }, "獲得 {b} 點格擋。給予 {n} 層燃燒。", (x, v) => { x.guard(v.b); x.burn(v.n); }, { gives: ["burn", "block"] }),
    C("explosive_burpee", "爆炸波比跳", "fire", A, 1, "uncommon", { d: [7, 9], n: [1, 2] }, "造成 {d} 點傷害。引爆 {n} 次。", (x, v) => { x.hit(v.d); x.ignite(v.n); },
      { wants: ["burn"], live: b => b.foe.burn ? `引爆 ${b.foe.burn}` : "", ready: b => b.foe.burn >= 5 }),
    C("lava_hotpot", "岩漿麻辣鍋", "fire", S, 1, "uncommon", { m: [2, 3] }, "對手的燃燒變成 {m} 倍。抽 1 張牌。消耗。", (x, v) => { x.burn(x.b.foe.burn * (v.m - 1), true); x.draw(1); },
      { exhaust: true, wants: ["burn"], gives: ["burn"], live: (b, v) => b.foe.burn ? `${b.foe.burn} → ${b.foe.burn * v.m}` : "", ready: b => b.foe.burn >= 6 }),
    C("noodle_challenge", "大胃王拉麵", "fire", P, 1, "uncommon", { n: [7, 10] }, "每當你給予燃燒，獲得 {n} 點格擋。", (x, v) => x.power("burnBlock", v.n), { wants: ["burn"], gives: ["block"] }),
    C("jet_backpack", "噴射背包", "fire", A, 1, "uncommon", { d: [8, 10], n: [4, 6] }, "造成 {d} 點傷害。給予 {n} 層燃燒。抽 1 張牌。", (x, v) => { x.hit(v.d); x.burn(v.n); x.draw(1); }, { gives: ["burn", "draw"] }),
    C("magma_core", "火山岩便當", "fire", P, 2, "rare", { n: [5, 7] }, "你的回合開始時，給予所有對手 {n} 層燃燒。", (x, v) => x.power("turnBurn", v.n), { gives: ["burn"] }),
    C("rocket_shoes", "不穩定火箭鞋", "fire", P, [1, 0], "rare", {}, "燃燒的層數不再減少。", x => x.power("keepBurn", 1), { wants: ["burn"] }),
    C("meteor_steak", "隕石牛排", "fire", A, 2, "rare", { d: [10, 14], m: [3, 4] }, "造成 {d} 點傷害。再造成燃燒層數 {m} 倍的傷害。", (x, v) => { x.hit(v.d); if (x.b.foe.burn) x.zap(x.b.foe.burn * v.m, "fire"); },
      { wants: ["burn"], live: (b, v) => b.foe.burn ? `再 ${b.foe.burn * v.m}` : "", ready: b => b.foe.burn >= 6 }),
    // ── 冰：冰凍 ──
    C("ice_bath", "冰桶特訓", "water", S, 1, "common", { b: [6, 8], n: [4, 5] }, "獲得 {b} 點格擋。給予 {n} 層冰凍。", (x, v) => { x.guard(v.b); x.chill(v.n); }, { gives: ["chill", "block"] }),
    C("frost_visor", "冰霜護目鏡", "water", A, 1, "common", { d: [8, 11], n: [4, 5] }, "造成 {d} 點傷害。給予 {n} 層冰凍。", (x, v) => { x.hit(v.d); x.chill(v.n); }, { gives: ["chill"] }),
    C("snow_cone_tower", "三層剉冰塔", "water", A, 1, "common", { d: [5, 6], t: [3, 3] }, "造成 {d} 點傷害 {t} 次。每次給予 1 層冰凍。", (x, v) => { for (let i = 0; i < v.t; i++) { x.hit(v.d); x.chill(1); } }, { gives: ["chill"], wants: ["str"] }),
    C("frozen_pepper", "冷凍辣椒", "water", S, 1, "common", { n: [5, 6], m: [4, 5] }, "給予 {n} 層冰凍。給予 {m} 層燃燒。", (x, v) => { x.chill(v.n); x.burn(v.m); }, { gives: ["chill", "burn"] }),
    C("rain_dance", "暴雨熱身操", "water", S, 1, "uncommon", { n: [5, 6], m: [1, 2] }, "給予所有對手 {n} 層冰凍。抽 {m} 張牌。", (x, v) => { x.all(() => x.chill(v.n)); x.draw(v.m); }, { all: true, gives: ["chill", "draw"] }),
    C("herbal_tea", "二十四味涼茶", "water", P, 1, "uncommon", { n: [4, 5] }, "每當你給予冰凍，獲得 {n} 點格擋。", (x, v) => x.power("chillBlock", v.n), { wants: ["chill"], gives: ["block"] }),
    C("bubble_gloves", "泡泡拳套", "water", A, 1, "uncommon", { d: [12, 16] }, "造成 {d} 點傷害。如果對手結凍，改為造成 3 次。", (x, v) => x.hit(v.d, x.b.foe.frozen ? 3 : 1), { wants: ["chill"], ready: b => b.foe.frozen, live: b => b.foe.frozen ? "3 次" : "" }),
    C("hot_spring", "英雄溫泉", "water", S, 1, "uncommon", { n: [5, 8] }, "回復 {n} 點生命。給予 2 層冰凍。消耗。", (x, v) => { x.heal(v.n); x.chill(2); }, { exhaust: true, gives: ["chill"] }),
    C("crystal_helmet", "結晶安全帽", "water", P, 1, "rare", { n: [25, 35] }, "每當對手結凍，對牠造成 {n} 點傷害。", (x, v) => x.power("freezeHit", v.n), { wants: ["chill"] }),
    C("deep_freeze", "急凍壓縮器", "water", S, [2, 1], "rare", {}, "對手立即結凍。消耗。", x => x.freeze(), { exhaust: true, gives: ["chill"] }),
    // ── 電：連擊 ──
    C("storm_ramune", "暴風彈珠汽水", "electric", A, 0, "common", { d: [5, 8] }, "造成 {d} 點傷害。", (x, v) => x.hit(v.d), { gives: ["cheap"], wants: ["str"] }),
    C("static_patch", "靜電貼片", "electric", S, 0, "common", { b: [5, 8] }, "獲得 {b} 點格擋。", (x, v) => x.guard(v.b), { gives: ["cheap", "block"] }),
    C("thunder_soda", "雷電汽水", "electric", S, 0, "common", { n: [1, 2] }, "抽 {n} 張牌。", (x, v) => x.draw(v.n), { gives: ["cheap", "draw"] }),
    C("sprint_ladder", "百階衝刺", "electric", A, 1, "common", { d: [8, 12] }, "造成 {d} 點傷害。如果這是本回合第 3 張以後的牌，獲得 1 點能量。", (x, v) => { x.hit(v.d); if (x.b.played >= 3) x.energy(1); }, { wants: ["cheap"], gives: ["cheap"], ready: b => combo(b) >= 3 }),
    C("balance_log", "獨木樁金雞獨立", "electric", S, 1, "common", { b: [5, 8] }, "獲得 {b} 點格擋。如果這是本回合第 3 張以後的牌，抽 2 張牌。", (x, v) => { x.guard(v.b); if (x.b.played >= 3) x.draw(2); }, { wants: ["cheap"], gives: ["draw", "block"], ready: b => combo(b) >= 3 }),
    C("thunder_belt", "雷電腰帶", "electric", P, 1, "uncommon", { n: [9, 13] }, "你每打出 3 張牌，造成 {n} 點傷害。", (x, v) => x.power("thirdZap", v.n), { wants: ["cheap", "draw"] }),
    C("magnet_gauntlet", "磁力拳套", "electric", S, 1, "uncommon", { b: [4, 5] }, "本回合每打出 1 張牌，獲得 {b} 點格擋。", (x, v) => x.guard(v.b * x.b.played), { wants: ["cheap"], gives: ["block"], live: (b, v) => `格擋 ${v.b * combo(b)}`, ready: b => combo(b) >= 4 }),
    C("speed_chess", "百局快棋", "electric", S, 1, "uncommon", { n: [1, 2] }, "接下來 {n} 張攻擊牌會打出兩次。", (x, v) => x.power("double", v.n), { gives: ["double"], wants: ["bigHit"] }),
    C("all_night_thesis", "通宵寫論文", "electric", S, 0, "rare", { n: [2, 3] }, "獲得 {n} 點能量。消耗。", (x, v) => x.energy(v.n), { exhaust: true, gives: ["cheap"] }),
    C("garage_workshop", "車庫焊接實驗", "electric", P, 2, "rare", { n: [3, 5] }, "每當你打出 1 張牌，造成 {n} 點傷害。", (x, v) => x.power("eachZap", v.n), { wants: ["cheap", "draw"] }),
    C("thunder_shower", "雷電淋浴", "electric", A, 1, "rare", { n: [3, 5] }, "本回合每打出 1 張牌，對所有對手造成 {n} 點傷害 1 次。", (x, v) => { for (let i = 0; i < x.b.played; i++) x.all(() => x.zap(v.n, "electric")); }, { all: true, wants: ["cheap", "draw"], live: b => `${combo(b)} 次`, ready: b => combo(b) >= 4 }),
    // ── 風：多抽 ──
    C("cloud_candy", "雲朵棉花糖", "air", S, 1, "common", { n: [3, 4] }, "抽 {n} 張牌。", (x, v) => x.draw(v.n), { gives: ["draw"] }),
    C("spring_boots", "彈簧靴", "air", A, 1, "common", { d: [7, 10] }, "造成 {d} 點傷害。抽 1 張牌。", (x, v) => { x.hit(v.d); x.draw(1); }, { gives: ["draw"] }),
    C("rope_climb", "百米爬繩", "air", S, 1, "common", { b: [7, 10] }, "獲得 {b} 點格擋。抽 1 張牌。", (x, v) => { x.guard(v.b); x.draw(1); }, { gives: ["draw", "block"] }),
    C("frog_jump", "蛙跳五十趟", "air", A, 1, "common", { d: [4, 6], n: [2, 3] }, "造成 {d} 點傷害。本回合每額外抽 1 張牌，傷害 +{n}。", (x, v) => x.hit(v.d + v.n * x.b.extra), { wants: ["draw"], live: (b, v) => b.extra ? `傷害 +${b.extra * v.n}` : "", ready: b => b.extra >= 3 }),
    C("vacuum_drill", "真空閉氣", "air", S, 0, "uncommon", { n: [0, 1] }, "丟棄所有手牌，抽比原本多 {n} 張的牌。", (x, v) => { const count = x.discardHand(); x.draw(count + v.n); }, { gives: ["draw", "cheap"], live: b => `換 ${Math.max(0, b.hand.length - 1)} 張` }),
    C("nap_pod", "膠囊午睡", "air", S, 1, "uncommon", { n: [2, 3] }, "抽 {n} 張牌。獲得 1 點能量。", (x, v) => { x.draw(v.n); x.energy(1); }, { gives: ["draw", "cheap"] }),
    C("hero_yoga", "英雄瑜伽", "air", P, 1, "uncommon", { n: [3, 4] }, "每當你額外抽 1 張牌，獲得 {n} 點格擋。", (x, v) => x.power("drawBlock", v.n), { wants: ["draw"], gives: ["block"] }),
    C("rainbow_jelly", "彩虹果凍山", "air", P, 1, "uncommon", { n: [2, 3] }, "每當你額外抽 1 張牌，對所有對手造成 {n} 點傷害。", (x, v) => x.power("drawHit", v.n), { wants: ["draw"] }),
    C("snack_wind", "偷懶點心", "air", P, 1, "rare", { n: [2, 3] }, "你的回合開始時，額外抽 {n} 張牌。", (x, v) => x.power("turnDraw", v.n), { art: "rest_snack", gives: ["draw"] }),
    C("hero_landing", "英雄落地一千次", "air", A, 2, "rare", { d: [4, 6] }, "手牌中每有 1 張其他的牌，造成 {d} 點傷害 1 次。", (x, v) => { const n = x.b.hand.length; for (let i = 0; i < n; i++) x.hit(v.d); }, { wants: ["draw", "str"], live: b => `${Math.max(0, b.hand.length - 1)} 次`, ready: b => b.hand.length >= 6 }),
    // ── 地：擋 ──
    C("mud_mask", "大地泥膜", "earth", S, 1, "common", { b: [7, 9], n: [1, 2] }, "獲得 {b} 點格擋。給予 {n} 層虛弱。", (x, v) => { x.guard(v.b); x.weak(v.n); }, { gives: ["block"] }),
    C("stone_skin", "石膚拍打", "earth", A, 1, "common", { d: [6, 9], b: [5, 7] }, "獲得 {b} 點格擋。造成 {d} 點傷害。", (x, v) => { x.hit(v.d); x.guard(v.b); }, { gives: ["block"] }),
    C("truck_pull", "徒手拖卡車", "earth", S, 2, "common", { b: [12, 17] }, "獲得 {b} 點格擋。", (x, v) => x.guard(v.b), { gives: ["block"] }),
    C("bento_tower", "巨無霸便當塔", "earth", S, 1, "common", { b: [6, 8] }, "獲得 {b} 點格擋。下回合開始時，再獲得 {b} 點格擋。", (x, v) => { x.guard(v.b); x.power("nextBlock", v.b); }, { gives: ["block"] }),
    C("weighted_suit", "超重訓練服", "earth", A, [1, 0], "uncommon", {}, "造成等同你格擋的傷害。", x => x.hit(x.b.hero.block), { wants: ["block"], live: b => `傷害 ${b.hero.block + b.hero.str}`, ready: b => b.hero.block >= 12 }),
    C("protein_tower", "蛋白粉高塔", "earth", P, 1, "uncommon", { n: [3, 5] }, "每當你獲得格擋，造成 {n} 點傷害。", (x, v) => x.power("blockHit", v.n), { wants: ["block"] }),
    C("hip_thrust", "英雄臀推", "earth", A, 2, "uncommon", { d: [11, 16], b: [8, 11] }, "對所有對手造成 {d} 點傷害。獲得 {b} 點格擋。", (x, v) => { x.all(() => x.hit(v.d)); x.guard(v.b); }, { all: true, gives: ["block", "bigHit"] }),
    C("deep_massage", "鐵肘按摩", "earth", S, [1, 0], "rare", {}, "你的格擋變成 2 倍。", x => x.block(x.b.hero.block), { wants: ["block"], gives: ["block"], live: b => b.hero.block ? `${b.hero.block} → ${b.hero.block * 2}` : "", ready: b => b.hero.block >= 10 }),
    C("stone_shoulders", "岩石肩甲", "earth", P, [2, 1], "rare", {}, "你的格擋在回合開始時不再歸零。", x => x.power("keepBlock", 1), { wants: ["block"] }),
    // ── 力：力量 ──
    C("iron_spinach", "鐵罐菠菜", "muscle", P, 1, "common", { n: [2, 3], b: [7, 9] }, "獲得 {n} 點力量。獲得 {b} 點格擋。", (x, v) => { x.str(v.n); x.guard(v.b); }, { gives: ["str", "block"] }),
    C("punch_bag", "沙包一百拳", "muscle", A, 1, "common", { d: [2, 3], t: [5, 5] }, "造成 {d} 點傷害 {t} 次。", (x, v) => x.hit(v.d, v.t), { wants: ["str"], ready: b => b.hero.str >= 2 }),
    C("butt_bounce", "彈力球臀跳", "muscle", A, 1, "common", { d: [4, 6], b: [7, 9] }, "造成 {d} 點傷害 2 次。獲得 {b} 點格擋。", (x, v) => { x.hit(v.d, 2); x.guard(v.b); }, { wants: ["str"] }),
    C("tire_flip", "翻卡車輪胎", "muscle", A, 2, "common", { d: [12, 17] }, "對所有對手造成 {d} 點傷害。給予 1 層易傷。", (x, v) => x.all(() => { x.hit(v.d); x.vuln(1); }), { all: true, gives: ["bigHit", "vuln"], wants: ["double"] }),
    C("neck_bridge", "鐵頸拱橋", "muscle", S, 1, "common", { b: [10, 14], n: [1, 1] }, "獲得 {b} 點格擋。獲得 {n} 點力量。", (x, v) => { x.guard(v.b); x.str(v.n); }, { gives: ["str", "block"] }),
    C("wall_headbutt", "鐵頭功撞牆", "muscle", A, 1, "common", { d: [8, 10], n: [2, 3] }, "造成 {d} 點傷害。給予 {n} 層易傷。", (x, v) => { x.hit(v.d); x.vuln(v.n); }, { gives: ["vuln", "bigHit"], wants: ["str"] }),
    C("book_helmet", "頭頂百科全書", "muscle", S, 0, "uncommon", { n: [3, 5] }, "本回合獲得 {n} 點力量。", (x, v) => x.str(v.n, true), { gives: ["str", "cheap"] }),
    C("headstand_pushup", "倒立伏地挺身", "muscle", P, 1, "uncommon", { n: [1, 2] }, "你的回合開始時，獲得 {n} 點力量。", (x, v) => x.power("turnStr", v.n), { gives: ["str"] }),
    C("brain_fish_soup", "補腦鮮魚湯", "muscle", S, [1, 0], "rare", {}, "你的力量變成 2 倍。消耗。", x => x.str(x.b.hero.str), { exhaust: true, wants: ["str"], gives: ["str"], live: b => b.hero.str ? `${b.hero.str} → ${b.hero.str * 2}` : "", ready: b => b.hero.str >= 3 }),
    C("mountain_sprint", "負重登山衝刺", "muscle", A, 2, "rare", { d: [13, 16], m: [3, 5] }, "造成 {d} 點傷害。力量對這張牌的效果變成 {m} 倍。", (x, v) => x.hit(v.d + x.b.hero.str * (v.m - 1)), { wants: ["str"], gives: ["bigHit"], live: (b, v) => b.hero.str ? `傷害 +${b.hero.str * v.m}` : "", ready: b => b.hero.str >= 3 }),
  ];
  const junk = { ...C("sore", "痠痛", null, "junk", 0, "junk", {}, "無法打出。回合結束時消耗。", () => {}), locked: true };

  // ── 封面卡：合成才有，把兩個流派接在一起 ──
  const cover = (element, name, recipe, type, cost, v, text, play, more = {}) => C(`cover_${element}`, name, recipe[0], type, cost, "cover", v, text, play, { cover: element, recipe, ...more });
  const COVERS = [
    cover("fire", "火力全開", ["fire", "fire"], A, 2, { n: [8, 10], t: [2, 3] }, "給予 {n} 層燃燒。引爆 {t} 次。", (x, v) => { x.burn(v.n); x.ignite(v.t); }, { gives: ["burn"], wants: ["burn"], live: (b, v) => `引爆 ${b.foe.burn + v.n}×${v.t}`, ready: b => b.foe.burn >= 4 }),
    cover("water", "怒濤萬里", ["water", "water"], A, 2, { d: [10, 14] }, "對手立即結凍。造成 {d} 點傷害。消耗。", (x, v) => { x.freeze(); x.hit(v.d); }, { exhaust: true, gives: ["chill"] }),
    cover("electric", "一閃電光", ["electric", "electric"], A, 1, { n: [6, 9] }, "本回合每打出 1 張牌，造成 {n} 點傷害 1 次。", (x, v) => { for (let i = 0; i < x.b.played; i++) x.zap(v.n, "electric"); }, { wants: ["cheap", "draw"], live: b => `${combo(b)} 次`, ready: b => combo(b) >= 3 }),
    cover("air", "御風而行", ["air", "air"], S, 1, { n: [5, 7] }, "抽 {n} 張牌。獲得 1 點能量。", (x, v) => { x.draw(v.n); x.energy(1); }, { gives: ["draw", "cheap"] }),
    cover("earth", "不動如山", ["earth", "earth"], S, 2, { b: [14, 20] }, "獲得 {b} 點格擋。對所有對手造成等同你格擋的傷害。", (x, v) => { x.guard(v.b); x.all(() => x.hit(x.b.hero.block)); }, { all: true, gives: ["block"], wants: ["block"], live: (b, v) => `傷害 ${b.hero.block + v.b + b.hero.str}` }),
    cover("muscle", "肌肉爆發", ["muscle", "muscle"], A, 2, { n: [2, 3], d: [3, 4], t: [5, 6] }, "獲得 {n} 點力量。造成 {d} 點傷害 {t} 次。", (x, v) => { x.str(v.n); x.hit(v.d, v.t); }, { gives: ["str"], wants: ["str"] }),
    cover("explosion", "爆炸頭條", ["fire", "air"], P, 1, { n: [2, 3] }, "每當你額外抽 1 張牌，給予所有對手 {n} 層燃燒。", (x, v) => x.power("drawBurn", v.n), { wants: ["draw"], gives: ["burn"] }),
    cover("magma", "岩漿暴走", ["fire", "earth"], P, 1, { n: [3, 4] }, "每當你獲得格擋，給予 {n} 層燃燒。", (x, v) => x.power("blockBurn", v.n), { wants: ["block"], gives: ["burn"] }),
    cover("steam", "蒸氣沸騰", ["fire", "water"], A, 1, { m: [3, 4] }, "造成燃燒與冰凍層數總和 {m} 倍的傷害。", (x, v) => x.zap((x.b.foe.burn + x.b.foe.chill) * v.m, "steam"), { wants: ["burn", "chill"], live: (b, v) => `傷害 ${(b.foe.burn + b.foe.chill) * v.m}`, ready: b => b.foe.burn + b.foe.chill >= 6 }),
    cover("plasma", "電漿超載", ["fire", "electric"], P, 1, { n: [2, 3] }, "每當你打出 1 張牌，給予 {n} 層燃燒。", (x, v) => x.power("eachBurn", v.n), { wants: ["cheap", "draw"], gives: ["burn"] }),
    cover("rain", "傾盆大雨", ["water", "air"], P, 1, { n: [2, 3] }, "每當你額外抽 1 張牌，給予 {n} 層冰凍。", (x, v) => x.power("drawChill", v.n), { wants: ["draw"], gives: ["chill"] }),
    cover("mud", "泥沼亂鬥", ["water", "earth"], S, 1, { b: [12, 16], n: [6, 8] }, "獲得 {b} 點格擋。給予 {n} 層冰凍。", (x, v) => { x.guard(v.b); x.chill(v.n); }, { gives: ["block", "chill"] }),
    cover("thunder_rain", "雷雨狂奏", ["water", "electric"], P, 1, { n: [6, 9], m: [2, 3] }, "你每打出 3 張牌，造成 {n} 點傷害並給予 {m} 層冰凍。", (x, v) => { x.power("thirdZap", v.n); x.power("thirdChill", v.m); }, { wants: ["cheap", "draw"], gives: ["chill"] }),
    cover("sandstorm", "沙暴降臨", ["air", "earth"], P, 1, { n: [3, 4] }, "每當你額外抽 1 張牌，獲得 {n} 點格擋，並對所有對手造成 {n} 點傷害。", (x, v) => { x.power("drawBlock", v.n); x.power("drawHit", v.n); }, { wants: ["draw"], gives: ["block"] }),
    cover("storm", "風暴之眼", ["air", "electric"], P, 1, { n: [1, 2] }, "你每打出 3 張牌，抽 {n} 張牌並獲得 1 點能量。", (x, v) => { x.power("thirdDraw", v.n); x.power("thirdEnergy", 1); }, { wants: ["cheap"], gives: ["draw", "cheap"] }),
    cover("magnetism", "磁力全吸", ["earth", "electric"], P, 1, { n: [3, 4] }, "每當你打出 1 張牌，獲得 {n} 點格擋。", (x, v) => x.power("eachBlock", v.n), { wants: ["cheap", "draw"], gives: ["block"] }),
  ];
  // ── 變身：選一個想變成的英雄，練對應的兩項能力，總和到門檻就變一次 ──
  const FORMS = {
    claw: { name: "狂爪", color: "#e02a2a", keys: ["pow", "spd"], loop: ["伸出爪子", "一直追打", "傷口自己好"], stages: [null,
      { need: 0, name: "叉子俠", say: "「真的爪子要排三個月。你先用叉子。」", powers: { fork: 4 } },
      { need: 9, name: "長爪了", say: "指甲只是忘記剪，隔天醒來枕頭變成六塊。", powers: { claw: 3 }, card: "cover_claw" },
      { need: 20, name: "狂爪", say: "這一次，手上沒有叉子。", powers: { rend: 3, regrow: 3 }, card: "cover_wild" }] },
    mech: { name: "天鋼", color: "#1f4fd8", keys: ["wit", "vit"], loop: ["穿上裝甲", "掌心砲開火", "胸口光炮"], stages: [null,
      { need: 0, name: "紙箱俠", say: "「箱子上寫『易碎』。那是在說你。」", powers: { shell: 2 } },
      { need: 9, name: "半套戰甲", say: "預算只夠做一半。左手還是鮪魚罐頭。", powers: { shell: 2, palm: 3 }, card: "cover_palm" },
      { need: 20, name: "天鋼", say: "全系統啟動。鮪魚罐頭，已卸除。", powers: { shell: 3, palm: 4, core: 5 }, card: "cover_mech" }] },
  };
  const BOSS_STEP = 3;                                           // 打倒魔王也會推進，沒專心練的人最後也看得到完全體
  const formSum = (form, grow, bosses = 0) => FORMS[form].keys.reduce((sum, key) => sum + (grow[key] ?? 0), bosses * BOSS_STEP);
  const stageOf = (form, grow, bosses = 0) => FORMS[form].stages.reduce((best, stage, i) => stage && formSum(form, grow, bosses) >= stage.need ? i : best, 1);
  const own = (id, name, type, cost, v, text, play, more = {}) => C(`cover_${id}`, name, null, type, cost, "cover", v, text, play, { cover: id, ...more });
  const FORM_CARDS = [
    own("claw", "三爪連斬", A, 1, { d: [4, 5], t: [4, 5] }, "造成 {d} 點傷害 {t} 次。", (x, v) => x.hit(v.d, v.t), { look: "slash" }),
    own("wild", "狂爪亂舞", A, 2, { d: [5, 6], t: [6, 7], n: [5, 7] }, "造成 {d} 點傷害 {t} 次。回復 {n} 點生命。", (x, v) => { x.hit(v.d, v.t); x.heal(v.n); }, { look: "slash" }),
    own("palm", "掌心齊射", A, 1, { d: [12, 16], b: [8, 11] }, "造成 {d} 點傷害。獲得 {b} 點格擋。", (x, v) => { x.hit(v.d); x.guard(v.b); }, { look: "beam" }),
    own("mech", "天鋼全彈發射", A, 2, { d: [22, 30], b: [10, 14] }, "對所有對手造成 {d} 點傷害。獲得 {b} 點格擋。", (x, v) => { x.all(() => x.hit(v.d)); x.guard(v.b); }, { look: "beam", all: true }),
  ];
  const COVER_OF = {};
  for (const card of COVERS) COVER_OF[[...card.recipe].sort().join("+")] = card.id;

  // 整場有效的效果：畫面上的小牌子
  const POWERS = {
    fork: ["叉子", "你每回合打出的第一張攻擊牌，追加 # 點傷害。", "muscle"], claw: ["長爪", "你每回合打出的第一張攻擊牌，追加 3 下爪擊，每下 # 點傷害。", "muscle"],
    rend: ["狂爪", "你每打出 1 張攻擊牌，追加 3 下爪擊，每下 # 點傷害。", "muscle"], regrow: ["自癒", "你的回合開始時，回復 # 點生命。", "muscle"],
    shell: ["裝甲", "你的回合開始時，獲得 # 點格擋。", "water"], palm: ["掌心砲", "你的回合開始時，造成 # 點傷害。", "water"], core: ["胸口光炮", "你每打出 3 張牌，對所有對手造成 # 點傷害。", "water"],
    burnBlock: ["大胃王", "每當你給予燃燒，獲得 # 點格擋。", "fire"], turnBurn: ["火山", "你的回合開始時，給予所有對手 # 層燃燒。", "fire"], keepBurn: ["不熄火", "燃燒的層數不再減少。", "fire"],
    chillBlock: ["涼茶", "每當你給予冰凍，獲得 # 點格擋。", "water"], freezeHit: ["結晶", "每當對手結凍，對牠造成 # 點傷害。", "water"],
    thirdZap: ["落雷", "你每打出 3 張牌，造成 # 點傷害。", "electric"], thirdChill: ["冰雨", "你每打出 3 張牌，給予 # 層冰凍。", "water"], thirdDraw: ["風眼", "你每打出 3 張牌，抽 # 張牌。", "air"], thirdEnergy: ["充電", "你每打出 3 張牌，獲得 # 點能量。", "electric"],
    eachZap: ["焊接", "每當你打出 1 張牌，造成 # 點傷害。", "electric"], eachBurn: ["電漿", "每當你打出 1 張牌，給予 # 層燃燒。", "fire"], eachBlock: ["磁力", "每當你打出 1 張牌，獲得 # 點格擋。", "earth"], double: ["快棋", "接下來 # 張攻擊牌會打出兩次。", "electric"],
    drawBlock: ["瑜伽", "每當你額外抽 1 張牌，獲得 # 點格擋。", "air"], drawHit: ["彩虹", "每當你額外抽 1 張牌，對所有對手造成 # 點傷害。", "air"], drawBurn: ["頭條", "每當你額外抽 1 張牌，給予所有對手 # 層燃燒。", "fire"], drawChill: ["大雨", "每當你額外抽 1 張牌，給予 # 層冰凍。", "water"], turnDraw: ["偷懶", "你的回合開始時，額外抽 # 張牌。", "air"],
    nextBlock: ["便當", "下回合開始時，獲得 # 點格擋。", "earth"], blockHit: ["高塔", "每當你獲得格擋，造成 # 點傷害。", "earth"], blockBurn: ["岩漿", "每當你獲得格擋，給予 # 層燃燒。", "fire"], keepBlock: ["岩甲", "你的格擋在回合開始時不再歸零。", "earth"], turnStr: ["倒立", "你的回合開始時，獲得 # 點力量。", "muscle"],
  };

  const BY_ID = {};
  for (const base of [...CARDS, ...COVERS, ...FORM_CARDS, junk]) {
    for (const up of [0, 1]) {
      if (up && base === junk) continue;
      const v = Object.fromEntries(Object.entries(base.v).map(([key, pair]) => [key, pair[up]]));
      const id = up ? `${base.id}_up` : base.id;
      BY_ID[id] = { ...base, id, base: base.id, plus: Boolean(up), name: up ? `${base.name}＋` : base.name, v, cost: Array.isArray(base.cost) ? base.cost[up] : base.cost };
    }
  }
  const card = id => BY_ID[id];
  // 要選一名對手才能打的牌（攻擊、給狀態）；對全體或只顧自己的不用選
  const needsAim = id => { const { text, type } = card(id); return type !== "power" && /造成|給予|引爆|對手/.test(text.replace(/[^。]*所有對手[^。]*。/g, "")); };
  const canUpgrade = id => Boolean(BY_ID[id] && !BY_ID[id].plus && BY_ID[`${id}_up`]);

  // ── 訓練對手 ──
  // 招式：a＝攻擊、t＝次數、b＝格擋、s＝力量、S＝全隊力量、B＝全隊格擋、r＝每回合長力量、v＝易傷、k＝虛弱、f＝脆弱、j＝塞痠痛、h＝回血、w＝準備中（下一招很痛）
  // 特性：thorns＝被攻擊時反彈、curl＝第一次受傷時縮起來、angry＝你出技能牌就生氣、artifact＝擋掉負面狀態、clock＝第 12 張牌就打斷你、half＝剩一半血時變身
  const F = (name, say, art, hp, moves, more = {}) => ({ name, say, art, hp, moves, ...more });
  const FOES = {
    // 第一幕：新生訓練
    sandbag: F("沙包阿紅", "來啊，打我啊。我的工作就是這個。", "m:sandbag", [44, 50], [["回彈", { a: 7 }], ["晃來晃去", { a: 5, b: 6 }], ["鐵鍊甩尾", { a: 11 }]]),
    treadmill: F("跑步機暴衝號", "時速已調整為：後悔。", "m:treadmill", [42, 46], [["自動加速", { s: 2 }], ["皮帶絆腳", { a: 3, t: 2 }], ["緊急煞車", { a: 9 }]]),
    bento: F("七層便當塔", "吃不完要寫悔過書喔。", "i:bento_tower", [48, 54], [["再加一層", { r: 3 }], ["飯粒噴射", { a: 6 }]]),
    flashcard: F("單字卡發射機", "請問 abandon 是什麼意思？對，放棄。", "m:flashcard", [40, 44], [["連發單字", { a: 3, t: 3 }], ["突襲小考", { a: 6, j: 1 }], ["聽寫", { a: 5, k: 1 }]]),
    mirror: F("毒舌魔鏡", "魔鏡魔鏡，誰最帥？反正不是你。", "m:mirror_room", [45, 49], [["嫌你髮型", { v: 2 }], ["照妖", { a: 9 }], ["一聲長嘆", { k: 1, b: 7 }]]),
    minibag: F("小沙包", "我爸是沙包阿紅！", "i:punch_bag", [24, 28], [["撞你膝蓋", { a: 6 }], ["抱大腿", { a: 3, k: 1 }]], { curl: 6 }),
    tire: F("滾來滾去的輪胎", "別急，我轉一圈就回來。", "i:tire_flip", [60, 66], [["輾過去", { a: 12 }], ["原地空轉", { b: 8, s: 1 }], ["甩泥巴", { a: 7, f: 1 }]]),
    bootL: F("彈簧鞋左腳", "左右左！", "i:spring_boots", [28, 32], [["亂跳", { a: 7 }], ["互相打氣", { S: 1 }]]),
    bootR: F("彈簧鞋右腳", "是右左右！", "i:spring_boots", [28, 32], [["互相打氣", { S: 1 }], ["亂跳", { a: 7 }]], { flip: true }),
    stairs: F("沒有盡頭的樓梯", "快到了。（騙你的）", "i:sprint_ladder", [64, 70], [["再一層", { a: 4, t: 3 }], ["腿軟", { a: 6, f: 2 }], ["轉角平台", { b: 11 }]]),
    ramenA: F("拉麵大哥", "趁熱！", "i:noodle_challenge", [20, 24], [["湯汁噴濺", { a: 5 }], ["免費加麵", { b: 6 }]]),
    ramenB: F("拉麵二哥", "我是豚骨的。", "i:midnight_ramen", [20, 24], [["熱氣糊眼鏡", { k: 1, a: 3 }], ["湯汁噴濺", { a: 5 }]]),
    ramenC: F("麻辣小弟", "叫我小弟，我會辣你。", "i:lava_hotpot", [20, 24], [["免費加麵", { b: 5 }], ["辣到流淚", { a: 7 }]]),
    book: F("自動翻頁機", "今天看完三百頁就好。", "m:page_flipper", [62, 66], [["灰塵攻擊", { k: 2, a: 4 }], ["狂翻", { a: 3, t: 4 }], ["闔上夾手", { a: 14 }]]),
    chess: F("快棋鐘", "滴答。滴答。你在想什麼？快點。", "i:speed_chess", [54, 58], [["催催催", { a: 7, j: 1 }], ["將軍", { a: 13 }], ["悔棋", { b: 12 }]]),
    photo: F("網美攝影棚", "下巴收一點，再收，收到不見。", "m:photo_studio", [60, 64], [["閃光燈", { v: 2, a: 3 }], ["再笑一個", { a: 6, t: 2 }], ["修圖", { b: 10, s: 1 }]]),
    knee: F("鐵膝蓋前輩", "想當年我一個膝蓋打十個！現在剩半個。", { look: 7, palette: 2 }, [84, 88], [["暖身", { a: 6 }], ["前輩飛膝", { a: 14 }], ["想當年", { a: 6, v: 2 }]], { elite: true, angry: 2 }),
    alarm: F("凌晨四點的鬧鐘", "zzz……（它也還沒醒）", "m:alarm_bell", [106, 111], [["賴床", { b: 8 }], ["賴床", { b: 8 }], ["鈴鈴鈴！", { a: 18 }], ["貪睡五分鐘", { a: 10, k: 1, f: 1 }], ["鈴鈴鈴！", { a: 18 }]], { elite: true }),
    freezer: F("負四十度冷凍庫", "進來涼一下，門會自己關。", "m:cold_room", [90, 96], [["冰錐", { a: 7, t: 2 }], ["寒氣", { f: 2, k: 1, b: 6 }], ["用力關門", { a: 16 }]], { elite: true, thorns: 1 }),
    exam1: F("期中體測機", "請脫鞋站上來。請誠實面對自己。", "m:final_exam", [240, 250], [["量體重", { a: 12 }], ["測肺活量", { a: 3, t: 5 }], ["測心跳", { a: 6, j: 2 }], ["計算總分中", { w: 1, b: 12 }], ["不及格！", { a: 30 }]], { boss: true, half: { say: "第二題組，開始。", s: 2, b: 20 } }),
    manager: F("終極主管", "這位新人，週末有空吧？", { look: 3, palette: 2 }, [236, 244], [["績效面談", { v: 2, f: 2 }], ["責任制連打", { a: 5, t: 4 }], ["畫大餅", { s: 2, b: 14 }], ["深呼吸", { w: 1 }], ["責任制重拳", { a: 33 }]], { boss: true }),
    buffet: F("吃到飽店長", "沒吃完加收費用，吃完我會哭。", { look: 6, palette: 2 }, [150, 156], [["上菜！", { S: 2 }], ["餐盤飛鏢", { a: 4, t: 3 }], ["限時九十分", { a: 13 }], ["續盤", { B: 8 }]], { boss: true }),
    dishA: F("炸雞桶", "我很油。", "i:ghost_pepper_wings", [32, 36], [["油花四濺", { a: 6 }], ["油膩", { a: 3, k: 1 }]]),
    dishB: F("果凍山", "ㄉㄨㄞ～", "i:rainbow_jelly", [32, 36], [["ㄉㄨㄞ一下", { a: 5, f: 1 }], ["ㄉㄨㄞ兩下", { a: 4, t: 2 }]]),

    // 第二幕：實習
    belt: F("包裝輸送帶", "火鍋料一分鐘六十包，加油。", "m:conveyor", [92, 98], [["加速", { s: 3 }], ["貨物來襲", { a: 6, t: 2 }], ["卡住了", { b: 12 }], ["紙箱崩塌", { a: 17 }]]),
    overtime: F("加班怪人", "我不是壞人，我只是三天沒睡。", { look: 1, palette: 0 }, [88, 94], [["公事包衝撞", { a: 13 }], ["臨時會議", { a: 8, b: 8 }], ["臭咖啡潑灑", { a: 7, t: 2, k: 1 }]]),
    wings: F("地獄辣雞翅", "廁所在左轉。", "i:ghost_pepper_wings", [46, 50], [["辣到冒煙", { a: 9 }], ["後勁很強", { a: 5, v: 2 }]]),
    hotpot: F("冒泡麻辣鍋", "咕嚕咕嚕。", "i:lava_hotpot", [50, 54], [["咕嚕", { S: 1, b: 5 }], ["潑出來了", { a: 11 }]]),
    truck: F("拋錨的卡車", "叭。（拖車說明天才會來）", "i:truck_pull", [120, 126], [["手煞車", { b: 16 }], ["滑下來了！", { a: 22 }], ["叭叭叭", { a: 5, t: 3 }]]),
    wall: F("不讓路的牆", "此路不通。真的不通。", "i:wall_headbutt", [104, 110], [["站著", { b: 14 }], ["掉一塊磚", { a: 15 }], ["倒向你", { a: 11, f: 2 }]], { thorns: 2 }),
    forms: F("表單吞噬獸", "這格沒填，請重寫三百頁。", { look: 2, palette: 1 }, [100, 106], [["紅字退件", { a: 9, j: 1 }], ["無限複製", { a: 6, t: 3 }], ["補件通知", { k: 2, f: 2 }], ["蓋章重擊", { a: 20 }]]),
    monitor: F("糾察隊員", "鞋帶！頭髮！名牌！", { look: 13, palette: 0, small: true }, [40, 44], [["吹哨子", { S: 2 }], ["記你一支", { a: 9 }], ["抄名字", { a: 6, j: 1 }]]),
    courier: F("外送小哥", "你的餐到了！人也撞到了！", { look: 12, palette: 2, small: true }, [34, 38], [["飆車衝撞", { a: 10 }], ["催單", { s: 2 }], ["保溫箱連擊", { a: 4, t: 2 }]]),
    paparazzi: F("八卦攝影隊", "英雄，請問你昨天吃了幾碗飯？", "m:photo_studio", [98, 104], [["閃光燈風暴", { v: 2, k: 1 }], ["追著拍", { a: 5, t: 4 }], ["斷章取義", { a: 18 }]]),
    jelly: F("巨無霸果凍山", "ㄉㄨㄞ～～～～", "i:rainbow_jelly", [126, 134], [["ㄉㄨㄞㄉㄨㄞ", { a: 6, t: 3 }], ["吸收", { b: 14, h: 8 }], ["整坨壓下來", { a: 21 }]], { curl: 14 }),
    thesis: F("寫不完的報告", "明天早上八點交。", "i:all_night_thesis", [96, 102], [["老師說還要改", { r: 3 }], ["字數不夠", { a: 8, j: 1 }], ["檔案沒存", { a: 13 }]]),
    rival: F("完美學長", "不好意思，連擋住光的樣子都很完美。", { look: 10, palette: 3 }, [160, 168], [["撥瀏海", { s: 3, b: 10 }], ["優雅三連踢", { a: 7, t: 3 }], ["露齒一笑", { v: 2, k: 2 }], ["完美落地", { a: 24 }]], { elite: true, artifact: 1 }),
    copier: F("影印機雙胞胎", "我們一模一樣！一模一樣！", { look: 15, palette: 3 }, [82, 88], [["雙面列印", { a: 7, t: 2 }], ["卡紙", { a: 10, j: 1 }], ["碳粉升級", { S: 2, b: 8 }]], { elite: true }),
    trainer: F("健身房推銷員", "現在簽約送你三年！其實是綁你三年！", { look: 7, palette: 0 }, [164, 172], [["合約綑綁", { j: 2, f: 2 }], ["教練課連擊", { a: 9, t: 2 }], ["體脂嘲諷", { s: 2, v: 2 }], ["三年長約", { a: 25 }]], { elite: true, angry: 2 }),
    prof: F("期末考教授", "這題上課講過。上學期講的。", { look: 8, palette: 3 }, [300, 312], [["隨堂抽考", { a: 9, t: 2, j: 1 }], ["紅筆突刺", { a: 20 }], ["調整配分", { s: 2, b: 16 }], ["翻考卷", { w: 1, j: 1 }], ["當掉重修", { a: 38 }]], { boss: true, clock: 12 }),
    dean: F("教務主任", "全校都給我站好！包括我！", { look: 17, palette: 2 }, [228, 238], [["朝會訓話", { S: 2, b: 12 }], ["教鞭掃堂", { a: 9, t: 2 }], ["記大過", { a: 23 }], ["加強輔導", { B: 12, j: 1 }]], { boss: true }),
    host: F("尾牙主持人", "下一位才藝表演！就決定是你了！", { look: 16, palette: 1 }, [290, 300], [["點名上台", { v: 2, f: 2 }], ["麥克風尖叫", { a: 5, t: 4 }], ["敬酒一輪", { a: 13, k: 1 }], ["氣氛炒熱", { s: 3 }], ["抽獎箱砸臉", { a: 30 }]], { boss: true, half: { say: "安可！安可！（沒有人喊）", s: 3, b: 24 } }),

    // 第三幕：畢業考
    shoes: F("失控火箭鞋", "三、二、一……等一下，還沒綁鞋帶！", "i:rocket_shoes", [150, 158], [["點火", { r: 3 }], ["貼地飛行", { a: 14 }], ["撞天花板", { a: 9, t: 2 }]]),
    guard: F("保全機器人", "請、出、示、證、件。", { look: 14, palette: 1, small: true }, [82, 88], [["舉起盾牌", { B: 12 }], ["電擊棒", { a: 14 }], ["搜身", { a: 7, t: 2 }]]),
    jet: F("噴射背包", "安全帶？那是選配。", "i:jet_backpack", [176, 184], [["怠速", { b: 18, s: 2 }], ["低空掠過", { a: 10, t: 3 }], ["沒油了", { w: 1 }], ["又有油了", { a: 36 }]]),
    steak: F("隕石牛排", "五分熟，外面五分，裡面一千度。", "i:meteor_steak", [68, 74], [["鐵板燙手", { a: 14 }], ["油爆", { a: 6, t: 2 }]]),
    tower: F("蛋白粉高塔", "一天三匙，一匙一公斤。", "i:protein_tower", [66, 72], [["加粉", { S: 2 }], ["結塊砸頭", { a: 15 }]]),
    hugebento: F("終極便當塔", "這次是十四層。", "i:bento_tower", [72, 78], [["再來一碗", { B: 10 }], ["飯粒風暴", { a: 5, t: 3 }]]),
    essay: F("畢業論文", "指導教授說方向錯了。整個。", "i:all_night_thesis", [186, 194], [["題目重想", { r: 4 }], ["文獻回顧", { a: 10, j: 2 }], ["口試委員皺眉", { a: 18, f: 2 }]]),
    mirrorB: F("更毒舌的魔鏡", "你進步了。從不行變成不太行。", "m:mirror_room", [96, 102], [["嫌你全部", { v: 2, k: 1 }], ["照妖光線", { a: 17 }], ["冷笑", { b: 14, a: 8 }]]),
    truckB: F("連環車禍現場", "叭叭！叭叭叭！叭！", "i:truck_pull", [178, 186], [["推撞", { a: 13, t: 2 }], ["堵死", { b: 22, j: 1 }], ["全部滑下來", { a: 32 }]]),
    alarmA: F("第一個鬧鐘", "五點五十五分。", "m:alarm_bell", [84, 90], [["鈴！", { a: 13 }], ["貪睡", { b: 12 }]], { elite: true }),
    alarmB: F("第二個鬧鐘", "五點五十六分。", "m:alarm_bell", [84, 90], [["貪睡", { b: 12 }], ["鈴！", { a: 13 }]], { elite: true }),
    alarmC: F("第三個鬧鐘", "……你家到底有幾個？", "m:alarm_bell", [84, 90], [["互相吵醒", { S: 2 }], ["鈴鈴鈴！", { a: 5, t: 3 }]], { elite: true }),
    landlord: F("房東大魔神", "房租漲了。你人在外面也漲。", { look: 9, palette: 1 }, [250, 262], [["半夜敲門", { a: 12, t: 2 }], ["漲租", { s: 4 }], ["押金沒收", { a: 18, j: 1 }], ["換鎖", { b: 24, f: 2 }], ["漲租重擊", { a: 34 }]], { elite: true, artifact: 2 }),
    zero: F("絕對零度庫", "冷靜一下。永久的那種。", "m:cold_room", [215, 225], [["冰錐雨", { a: 7, t: 4 }], ["急凍", { f: 2, k: 2, b: 20 }], ["雪崩", { a: 29 }]], { elite: true, thorns: 3 }),
    exam3: F("畢業大考機", "本機累積當掉 4,096 人。", "m:final_exam", [450, 465], [["是非題", { a: 14, t: 2 }], ["選擇題", { a: 24, v: 2 }], ["申論題", { a: 8, j: 2, b: 20 }], ["計算總分中", { w: 1, s: 3 }], ["退學！", { a: 46 }]], { boss: true, clock: 12, half: { say: "加考題：做人的道理。", s: 3, b: 30 } }),
    chair: F("火鍋店督導", "這面牆打掉，那面也打掉，你也打掉。", { look: 18, palette: 0 }, [300, 312], [["量尺寸", { v: 2, f: 2 }], ["湯勺連打", { a: 5, t: 5 }], ["叫人來拆", { S: 3 }], ["整鍋端走", { a: 30 }], ["試營運", { B: 18 }]], { boss: true }),
    president: F("怪人總裁", "三十五塊。你知道三十五塊的利息，滾了二十年是多少嗎？", { look: 10, palette: 1 }, [470, 485], [["討債", { a: 16, t: 2 }], ["複利計算", { s: 4, b: 18 }], ["裁員光線", { a: 8, t: 4 }], ["財報美化", { w: 1, b: 26 }], ["連本帶利", { a: 44 }]], { boss: true, artifact: 1, half: { say: "我也想當英雄啊！你以為我想賣火鍋嗎！", s: 4, h: 40 } }),
  };
  // 每一場：[誰, 練到哪個能力]。easy＝每幕前三場訓練
  const G = (train, ...ids) => ({ train, ids });
  const ACTS = [
    { name: "新生訓練", easy: [G("pow", "sandbag"), G("spd", "treadmill"), G("vit", "bento"), G("wit", "flashcard"), G("cha", "mirror")],
      normal: [G("pow", "minibag", "minibag"), G("pow", "tire"), G("spd", "bootL", "bootR"), G("spd", "stairs"), G("vit", "ramenA", "ramenB", "ramenC"), G("vit", "bento", "ramenA"), G("wit", "book"), G("wit", "chess"), G("cha", "photo"), G("cha", "minibag", "mirror")],
      elite: [G("pow", "knee"), G("vit", "alarm"), G("wit", "freezer")], boss: [G("vit", "exam1"), G("wit", "manager"), G("cha", "dishA", "buffet", "dishB")] },
    { name: "實習", easy: [G("pow", "wall"), G("spd", "belt"), G("vit", "wings", "hotpot"), G("wit", "thesis"), G("cha", "overtime")],
      normal: [G("pow", "truck"), G("pow", "tire", "tire"), G("spd", "courier", "courier", "courier"), G("spd", "belt", "bootL"), G("vit", "jelly"), G("vit", "wings", "ramenC", "hotpot"), G("wit", "forms"), G("wit", "monitor", "chess"), G("cha", "paparazzi"), G("cha", "overtime", "monitor")],
      elite: [G("cha", "rival"), G("wit", "copier", "copier"), G("pow", "trainer")], boss: [G("wit", "prof"), G("spd", "monitor", "dean", "monitor"), G("cha", "host")] },
    { name: "畢業考", easy: [G("spd", "shoes"), G("pow", "guard", "guard"), G("vit", "steak", "tower"), G("wit", "essay"), G("cha", "mirrorB", "courier")],
      normal: [G("pow", "truckB"), G("pow", "wall", "guard"), G("spd", "jet"), G("spd", "courier", "shoes"), G("vit", "steak", "hugebento", "tower"), G("vit", "jelly", "hotpot"), G("wit", "forms", "monitor"), G("wit", "thesis", "monitor"), G("cha", "paparazzi", "mirrorB"), G("cha", "mirrorB", "mirrorB")],
      elite: [G("spd", "alarmA", "alarmB", "alarmC"), G("wit", "landlord"), G("vit", "zero")], boss: [G("wit", "exam3"), G("cha", "guard", "chair", "guard"), G("pow", "president")] },
  ];

  // ── 成長：五項能力，練到 3／7／12 各突破一次 ──
  const GROWTH = {
    pow: { name: "力氣", color: "#d6452b", steps: [[3, "手臂比腿粗", "每場戰鬥開始時，獲得 1 點力量。"], [7, "一拳開罐頭", "每場戰鬥開始時，給予所有對手 2 層易傷。"], [12, "人形起重機", "每回合打出的第一張攻擊牌，會打出兩次。"]] },
    spd: { name: "速度", color: "#7a45d0", steps: [[3, "搶便當第一名", "每場戰鬥的第一回合，額外抽 2 張牌。"], [7, "影子跟不上", "你的回合開始時，額外抽 1 張牌。"], [12, "比遲到還快", "每回合打出第 5 張牌時，獲得 1 點能量並抽 1 張牌。"]] },
    vit: { name: "體格", color: "#94602f", steps: [[3, "胃是無底洞", "最大生命 +12。"], [7, "打噴嚏不倒", "每場戰鬥開始時，獲得 10 點格擋。戰鬥結束時，回復 5 點生命。"], [12, "會走路的牆", "你的回合開始時，保留最多 15 點格擋。"]] },
    wit: { name: "腦袋", color: "#1b7fd6", steps: [[3, "終於看懂說明書", "選牌時，多 1 張可以選。"], [7, "考前猜題王", "每場戰鬥開始時，把起始手牌全部升級。"], [12, "腦袋有外掛", "你的回合開始時，多獲得 1 點能量。"]] },
    cha: { name: "魅力", color: "#e0468f", steps: [[3, "阿姨多給一塊肉", "商店全部 8 折。每場戰鬥多拿 10 金幣。"], [7, "笑容有殺氣", "每場戰鬥開始時，給予所有對手 2 層虛弱。"], [12, "帥到對手恍神", "每場戰鬥開始時，所有對手失去 15% 的生命。"]] },
  };

  // ── 遺物 ──
  const RELICS = {
    thermos: { name: "保溫瓶", text: "每場戰鬥開始時，回復 2 點生命。", joke: "裡面是昨天的湯。" }, belt: { name: "護腰", text: "每場戰鬥開始時，獲得 10 點格擋。", joke: "前輩說早戴早享受。" }, alarm: { name: "備用鬧鐘", text: "每場戰鬥的第一回合，額外抽 2 張牌。", joke: "響了三年，沒人起床。" },
    protein: { name: "蛋白粉", text: "每場戰鬥開始時，獲得 1 點力量。", tag: "str", joke: "香草口味。號稱。" }, pedometer: { name: "計步器", text: "你每打出 3 張牌，獲得 4 點格擋。", tag: "cheap", joke: "綁在狗身上也算。" }, snack: { name: "能量棒", text: "每場戰鬥的第一回合，獲得 1 點能量。", joke: "硬到可以當武器。" },
    lighter: { name: "打火機", text: "你給予燃燒時，多給予 1 層。", tag: "burn", joke: "所長說是抽獎抽到的。" }, icepack: { name: "冰敷袋", text: "你給予冰凍時，多給予 1 層。", tag: "chill", joke: "其實是冷凍水餃。" }, fan: { name: "隨身電扇", text: "每當你額外抽 1 張牌，造成 2 點傷害。", tag: "draw", joke: "風量：心理作用。" },
    battery: { name: "行動電源", text: "你每打出 3 張牌，造成 5 點傷害。", tag: "cheap", joke: "剩 1%，但它很努力。" }, brick: { name: "紀念磚頭", text: "每當你獲得格擋，造成 2 點傷害。", tag: "block", joke: "撞牆撞出來的紀念品。" },
    socks: { name: "幸運襪", text: "戰鬥獎勵多 12 金幣。", joke: "三個月沒洗，不敢洗。" }, towel: { name: "厚毛巾", text: "如果你的回合結束時沒有格擋，獲得 6 點格擋。", joke: "五星飯店借來的。" }, trophy: { name: "舊獎盃", text: "最大生命 +10。", joke: "國小跳繩第三名。" },
    matches: { name: "火柴盒", text: "每場戰鬥開始時，給予所有對手 4 層燃燒。", tag: "burn", joke: "小女孩賣剩的。" }, remote: { name: "冷氣遙控器", text: "每場戰鬥開始時，給予所有對手 4 層冰凍。", tag: "chill", joke: "永遠調不到剛剛好。" }, gloves: { name: "練習手套", text: "每場戰鬥的第一張攻擊牌會打出兩次。", tag: "bigHit", joke: "兩隻都是左手。" },
    chalk: { name: "止滑粉", text: "你的回合開始時，保留最多 8 點格擋。", tag: "block", joke: "不要吸。真的。" }, metronome: { name: "節拍器", text: "你每打出 10 張牌，獲得 1 點能量。", tag: "cheap", joke: "咚、咚、咚、咚。" }, spikes: { name: "釘鞋", text: "每回合打出的第一張攻擊牌，讓你獲得 4 點格擋。", tag: "str", joke: "地板維修費另計。" },
    whistle: { name: "勝利哨子", text: "每當一名對手倒下，獲得 1 點能量並抽 1 張牌。", joke: "吹了鄰居會來。" }, bandage: { name: "卡通繃帶", text: "每當一名對手倒下，回復 2 點生命。", joke: "貼了就不痛，科學的。" }, lamp: { name: "加班檯燈", text: "沒用完的能量會留到下回合。", joke: "亮著就代表還沒下班。" },
    calendar: { name: "撕頁日曆", text: "第 7 回合結束時，對所有對手造成 52 點傷害。", joke: "宜：動土。忌：偷懶。" }, bag: { name: "大背包", text: "藥水欄位 +2。", joke: "裡面還有一個小背包。" }, stamps: { name: "集點卡", text: "商店全部 5 折。", joke: "集滿十點換一點。" }, pillow: { name: "記憶枕", text: "休息時，多回復 15 點生命。", joke: "它記得你的口水。" },
    marble: { name: "一袋彈珠", text: "每場戰鬥開始時，給予所有對手 1 層易傷。", tag: "vuln", joke: "走路小心。" }, mask: { name: "口罩", text: "你不會再得到虛弱。", joke: "同時也不會再打招呼。" }, gum: { name: "口香糖", text: "你不會再得到脆弱。", joke: "嚼到沒味道才會變強。" },
    riceball: { name: "阿姨的飯糰", text: "戰鬥結束時，如果生命不到一半，回復 12 點生命。", special: true, joke: "三十年來沒公開的配方。" }, coin35: { name: "三十五元", text: "每場戰鬥的前 2 回合，多獲得 1 點能量。", special: true, joke: "黏在零錢盒底下二十年。" }, cat: { name: "辦公室的貓", text: "你的回合開始時，給予隨機一名對手 1 層虛弱。", special: true, joke: "牠才是這裡的老闆。" },
    vest: { name: "加壓背心", boss: true, text: "你的回合開始時，多獲得 1 點能量。所有對手的力量 +1。", joke: "對手看到你穿也很興奮。" }, megaphone: { name: "教練大聲公", boss: true, text: "你的回合開始時，額外抽 1 張牌。", joke: "只有一種音量。" }, dietitian: { name: "隨隊營養師", boss: true, text: "戰鬥結束時，回復 12 點生命。", joke: "她說的每句話都是不可以。" },
    stopwatch: { name: "倒數碼表", boss: true, text: "你的回合開始時，多獲得 1 點能量。每回合最多打出 6 張牌。", joke: "它按下去就沒有停過。" }, nightshift: { name: "夜班合約", boss: true, text: "你的回合開始時，多獲得 1 點能量。休息處不能再休息。", joke: "字很小的那行寫著你的靈魂。" }, blueprint: { name: "特訓藍圖", boss: true, text: "獲得時，隨機升級 5 張牌。", joke: "拿反了也看得懂。" }, broke: { name: "所長的信用卡", boss: true, text: "你的回合開始時，多獲得 1 點能量。不能再獲得金幣。", joke: "刷爆了，但很有氣勢。" },
  };
  const POTIONS = {
    sports: { name: "運動飲料", text: "回復 20% 的最大生命。", color: "#5cc46a" }, spark: { name: "提神飲", text: "獲得 2 點能量。", color: "#ffcf1f" }, shake: { name: "蛋白奶昔", text: "獲得 12 點格擋。", color: "#7fa8ff" }, refill: { name: "快充果凍", text: "抽 3 張牌。", color: "#8be6d8" },
    chiliwater: { name: "辣椒水", text: "給予所有對手 6 層燃燒。", color: "#ef3f2d" }, slush: { name: "超大杯冰沙", text: "一名對手立即結凍。", color: "#9ce1ff", aim: true }, bulk: { name: "增肌粉", text: "獲得 2 點力量。", color: "#d6452b" }, espresso: { name: "雙倍濃縮", text: "接下來 2 張攻擊牌會打出兩次。", color: "#5b3a22" }, cola: { name: "搖過的可樂", text: "對所有對手造成 15 點傷害。", color: "#7a2b1a" },
    fear: { name: "恐怖故事茶", text: "給予一名對手 3 層易傷。", color: "#7a45d0", aim: true }, yawn: { name: "助眠牛奶", text: "給予一名對手 3 層虛弱。", color: "#f4efe0", aim: true }, study: { name: "考前猜題汁", text: "將手牌全部升級，直到戰鬥結束。", color: "#e0468f" },
  };

  // ── 戰鬥 ──
  function random(b) { b.seed = (b.seed * 1664525 + 1013904223) >>> 0; return b.seed / 4294967296; }
  function shuffle(b, list) { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random(b) * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; }
  const shot = ({ hp, block, burn, chill, limit, frozen, str, vuln, weak, artifact, ritual, thorns, curl }) => ({ hp, block, burn, chill, limit, frozen, str, vuln, weak, artifact, ritual, thorns, curl });
  function emit(b, type, data = {}) {
    b.ev.push({ type, i: b.aim, ...data, aim: b.aim, foes: b.foes.map(shot),
      hhp: b.hero.hp, hb: b.hero.block, str: b.hero.str + b.hero.tempStr, dex: b.hero.dex, vuln: b.hero.vuln, weak: b.hero.weak, frail: b.hero.frail, energy: b.energy, played: b.played, extra: b.extra, counts: [b.draw.length, b.disc.length, b.gone.length] });
  }
  // b.foe 永遠是「現在瞄準的那隻」，所以牌的效果只要寫一次；存檔、複製之後要重新接上
  const wire = b => Object.defineProperty(b, "foe", { configurable: true, enumerable: false, get() { return this.foes[this.aim]; } });
  const won = b => b.foes.every(foe => foe.hp <= 0), over = b => b.hero.hp <= 0 || won(b);
  function aimAt(b, i) { if (b.foes[i]?.hp > 0) b.aim = i; return b.aim === i; }
  const nextFoe = b => { const i = b.foes.findIndex(foe => foe.hp > 0); if (i >= 0) b.aim = i; };
  const has = (b, id) => b.relics.includes(id), gift = (b, key, step) => (b.grow?.[key] ?? 0) >= step;

  // 傷害、擋、燃燒…全部走這裡，觸發才會互相接；depth 是第幾層連鎖，最多 3 層，不會無限自己打自己
  function api(b, depth = 0, source = null) {
    const next = name => api(b, depth + 1, name);
    const fire = (key, run) => {
      const n = b.powers[key];
      if (!n || depth >= CHAIN_MAX || over(b)) return;
      emit(b, "trigger", { key, depth: depth + 1 });
      run(next(key), n);
    };
    const relic = (id, run) => { if (has(b, id) && depth < CHAIN_MAX && !over(b)) { emit(b, "relic", { id, depth: depth + 1 }); run(next(id)); } };
    const x = {
      b, depth,
      // pierce：燃燒這種「失去生命」，格擋擋不住
      damage(amount, look, pierce = false) {
        if (over(b)) return 0;
        const foe = b.foe, total = Math.max(0, Math.floor(amount)), blocked = pierce ? 0 : Math.min(foe.block, total), n = Math.min(foe.hp, total - blocked);
        foe.block -= blocked; foe.hp -= n; b.dealt += n;
        emit(b, "hit", { n: total - blocked, blocked, look, depth, source });
        if (foe.hp <= 0) { x.down(); return total; }
        if (n && foe.curl) { const gain = foe.curl; foe.curl = 0; foe.block += gain; emit(b, "foeblock", { n: gain }); }
        const info = FOES[foe.id];
        if (info.half && !foe.halfDone && foe.hp <= foe.max / 2) { foe.halfDone = true; const { say, s: more = 0, b: wall = 0, h = 0 } = info.half; foe.vuln = foe.weak = foe.chill = foe.burn = 0; foe.str += more; foe.block += wall; foe.hp = Math.min(foe.max, foe.hp + h); emit(b, "phase", { say }); }
        return total;
      },
      hitFor(amount) { return Math.floor((amount + b.hero.str + b.hero.tempStr) * (b.hero.weak ? .75 : 1) * (b.foe.vuln ? 1.5 : 1) * (b.foe.frozen ? 1.5 : 1)); },
      // 打倒一隻：還有別隻就自動瞄下一隻，沒打完的連打會接著打過去
      down() {
        const carry = b.foe.burn;
        b.foe.burn = 0; b.foe.chill = 0; b.foe.frozen = false; b.foe.block = 0;
        emit(b, "down");
        if (won(b)) { emit(b, "win"); return; }
        nextFoe(b);
        if (carry) { b.foe.burn += carry; emit(b, "burn", { n: carry, spread: true, depth }); }   // 火勢延燒
        if (has(b, "bandage")) { emit(b, "relic", { id: "bandage", depth: depth + 1 }); x.heal(2); }
        relic("whistle", y => { y.energy(1); y.draw(1); });
      },
      // 對每一隻還站著的怪人各做一次，做完回到原本瞄準的那隻
      all(run) {
        const old = b.aim;
        for (let i = 0; i < b.foes.length && !over(b); i++) if (aimAt(b, i)) run();
        if (!over(b) && !aimAt(b, old)) nextFoe(b);
      },
      hit(amount, times = 1) { for (let i = 0; i < times && !over(b); i++) { const { thorns } = b.foe; x.damage(x.hitFor(amount), b.look || "punch"); if (thorns && !over(b)) { const eaten = Math.min(b.hero.block, thorns); b.hero.block -= eaten; b.hero.hp = Math.max(0, b.hero.hp - thorns + eaten); emit(b, "thorns", { n: thorns - eaten }); if (b.hero.hp <= 0) emit(b, "lose"); } } },
      zap(amount, look = "electric") { if (amount > 0) x.damage(amount, look); },
      ignite(times = 1) { const foe = b.foe; for (let i = 0; i < times && foe.burn > 0 && b.foe === foe && !over(b); i++) x.damage(b.foe.burn, "burst", true); },
      guard(n) { x.block(Math.max(0, Math.floor((n + b.hero.dex) * (b.hero.frail ? .75 : 1)))); },
      // 負面狀態：對手有「護身符」就先抵掉
      shrug() { if (!b.foe.artifact) return false; b.foe.artifact -= 1; emit(b, "shrug"); return true; },
      vuln(n) { if (over(b) || !n || x.shrug()) return; b.foe.vuln += n; emit(b, "mark", { n, word: "易傷" }); },
      weak(n) { if (over(b) || !n || x.shrug()) return; b.foe.weak += n; emit(b, "mark", { n, word: "虛弱" }); },
      polish(all) { for (const item of b.hand) if (canUpgrade(item.id)) item.id += "_up"; emit(b, "polish"); },
      block(n) {
        if (n <= 0 || over(b)) return;
        b.hero.block += n; emit(b, "block", { n, depth, source });
        fire("blockHit", (y, m) => y.zap(m, "rock")); fire("blockBurn", (y, m) => y.burn(m)); relic("brick", y => y.zap(2, "rock"));
      },
      burn(n, plain) {
        if (n <= 0 || over(b)) return;
        if (x.shrug()) return;
        const add = n + (!plain && has(b, "lighter") ? 1 : 0);
        b.foe.burn += add; emit(b, "burn", { n: add, depth, source });
        fire("burnBlock", (y, m) => y.block(m));
      },
      chill(n) {
        if (n <= 0 || over(b)) return;
        if (x.shrug()) return;
        const add = n + (has(b, "icepack") ? 1 : 0);
        b.foe.chill += add; emit(b, "chill", { n: add, depth, source });
        fire("chillBlock", (y, m) => y.block(m));
        if (b.foe.chill >= b.foe.limit && !b.foe.frozen) x.freeze();
      },
      freeze() {
        if (over(b) || b.foe.frozen) return;
        b.foe.chill = Math.max(0, b.foe.chill - b.foe.limit); b.foe.frozen = true; b.foe.limit += b.foe.boss ? 5 : 4;
        emit(b, "freeze");
        fire("freezeHit", (y, m) => y.zap(m, "ice"));
      },
      str(n, temp) { if (!n || over(b)) return; b.hero[temp ? "tempStr" : "str"] += n; emit(b, "str", { n, temp }); },
      energy(n) { if (over(b)) return; b.energy += n; emit(b, "energy", { n }); },
      heal(n) { if (over(b)) return; const add = Math.min(n, b.hero.max - b.hero.hp); b.hero.hp += add; emit(b, "heal", { n: add }); },
      hurt(n) { if (over(b)) return; b.hero.hp = Math.max(1, b.hero.hp - n); emit(b, "selfhurt", { n }); },
      power(key, n) { b.powers[key] = key === "keepBurn" || key === "keepBlock" ? 1 : (b.powers[key] || 0) + n; emit(b, "power", { key }); },
      draw(n, start = false) {
        for (let i = 0; i < n && !over(b); i++) {
          if (b.hand.length >= HAND_MAX) { emit(b, "full"); break; }
          if (!b.draw.length) { if (!b.disc.length) break; b.draw = shuffle(b, b.disc); b.disc = []; emit(b, "shuffle"); }
          const item = b.draw.shift();
          b.hand.push(item);
          if (!start) b.extra += 1;
          emit(b, "draw", { u: item.u, extra1: !start, depth });
          if (start) continue;
          fire("drawHit", (y, m) => y.all(() => y.zap(m, "wind"))); fire("drawBlock", (y, m) => y.block(m)); fire("drawBurn", (y, m) => y.all(() => y.burn(m))); fire("drawChill", (y, m) => y.chill(m));
          relic("fan", y => y.zap(2, "wind"));
        }
      },
      discardHand() { const count = b.hand.length; b.disc.push(...b.hand); b.hand = []; emit(b, "toss", { n: count }); return count; },
      after() {
        fire("eachZap", (y, m) => y.zap(m, "electric")); fire("eachBurn", (y, m) => y.burn(m)); fire("eachBlock", (y, m) => y.block(m));
        if (b.played % 3 === 0) {
          fire("thirdZap", (y, m) => y.zap(m, "electric")); fire("thirdChill", (y, m) => y.chill(m)); fire("thirdDraw", (y, m) => y.draw(m)); fire("thirdEnergy", (y, m) => y.energy(m));
          fire("core", (y, m) => y.all(() => y.zap(m, "beam")));
          relic("pedometer", y => y.block(4)); relic("battery", y => y.zap(5, "electric"));
        }
        b.total += 1;
        if (b.total % 10 === 0) relic("metronome", y => y.energy(1));
        if (b.played === 5 && gift(b, "spd", 12)) { emit(b, "gift", { key: "spd12" }); x.energy(1); x.draw(1); }
        for (let i = 0; i < b.foes.length; i++) { const foe = b.foes[i]; if (foe.hp > 0 && foe.clock && ++foe.ticks >= foe.clock) { foe.ticks = 0; foe.str += 2; emit(b, "clock", { i }); b.stop = true; } }
      },
    };
    return x;
  }

  const intentOf = (b, i = b.aim) => {
    const foe = b.foes[i], moves = FOES[foe.id].moves, once = moves[0][1].r ? 1 : 0;      // 「每回合長力量」只在第一回合用，之後輪其他招
    const [name, move] = foe.at < once ? moves[0] : moves[once + (foe.at - once) % (moves.length - once)], hurt = n => Math.max(0, Math.floor((Math.round(n * foe.dmg) + foe.str) * (foe.weak ? .75 : 1) * (b.hero.vuln ? 1.5 : 1)));
    return { name, each: move.a ? hurt(move.a) : 0, times: move.a ? move.t || 1 : 0, block: move.b || 0, str: move.s || 0, ritual: move.r || 0, junk: move.j || 0, vuln: move.v || 0, weak: move.k || 0, frail: move.f || 0, heal: move.h || 0, wait: Boolean(move.w), allStr: move.S || 0, allBlock: move.B || 0 };
  };
  // 這回合全部怪人加起來會打多少
  const incoming = b => b.foes.reduce((sum, foe, i) => { if (foe.hp <= 0 || foe.frozen) return sum; const it = intentOf(b, i); return sum + it.each * it.times; }, 0);

  // 難度微調：[生命, 傷害] 倍率，一幕一組
  const TUNE = [{ hp: .98, dmg: 1 }, { hp: 1.5, dmg: 1.2 }, { hp: 1.95, dmg: 1.35 }];
  function start({ deck, relics = [], hp, max, group, grow = {}, form = null, stage = 0, act = 1, tough = 1, fierce = 1, seed = Math.floor(Math.random() * 4294967296) }) {
    const extra = ["vest", "stopwatch", "nightshift", "broke"].filter(id => relics.includes(id)).length + ((grow.wit ?? 0) >= 12 ? 1 : 0), tune = TUNE[act - 1];
    const b = wire({ seed: seed >>> 0, turn: 0, energy: 0, max: 3 + extra, played: 0, attacks: 0, extra: 0, total: 0, dealt: 0, uid: 0, stop: false, relics: [...relics], grow: { ...grow }, form: form || "", stage, powers: {}, ev: [], hero: { hp, max, block: 0, str: 0, tempStr: 0, dex: 0, vuln: 0, weak: 0, frail: 0, fresh: [] }, foes: [], aim: 0, draw: [], hand: [], disc: [], gone: [] });
    b.foes = group.ids.map((id, slot) => { const foe = FOES[id], life = Math.round((foe.hp[0] + Math.floor(random(b) * (foe.hp[1] - foe.hp[0] + 1))) * tough * tune.hp);
      return { id, hp: life, max: life, block: 0, str: relics.includes("vest") ? 1 : 0, burn: 0, chill: 0, limit: foe.boss ? 10 : life < 60 ? 8 : 11, frozen: false, vuln: 0, weak: 0, artifact: foe.artifact ?? 0, ritual: 0, thorns: foe.thorns ?? 0, curl: foe.curl ?? 0, clock: foe.clock ?? 0, ticks: 0, halfDone: false, boss: Boolean(foe.boss), at: group.ids.indexOf(id) === slot || foe.moves[0][1].r ? 0 : slot, dmg: fierce * tune.dmg }; });
    b.draw = shuffle(b, deck.map(id => ({ u: ++b.uid, id })));
    const x = api(b), use = (id, run) => { if (has(b, id)) { emit(b, "relic", { id, depth: 1 }); run(); } }, grown = (key, step, run) => { if (gift(b, key, step)) { emit(b, "gift", { key: `${key}${step}` }); run(); } };
    use("protein", () => x.str(1)); use("thermos", () => x.heal(2)); use("gloves", () => x.power("double", 1)); use("marble", () => x.all(() => x.vuln(1))); use("matches", () => x.all(() => x.burn(4))); use("remote", () => x.all(() => x.chill(4)));
    grown("pow", 3, () => x.str(1)); grown("pow", 7, () => x.all(() => x.vuln(2))); grown("cha", 7, () => x.all(() => x.weak(2))); grown("cha", 12, () => x.all(() => x.damage(Math.ceil(b.foe.max * .15), "wind", true)));
    if (form && stage) Object.assign(b.powers, FORMS[form].stages[stage].powers);
    beginTurn(b);
    grown("wit", 7, () => x.polish()); use("belt", () => x.block(10)); grown("vit", 7, () => x.block(10));
    return b;
  }
  function beginTurn(b) {
    const saved = has(b, "lamp") ? b.energy : 0, keep = gift(b, "vit", 12) ? 15 : has(b, "chalk") ? 8 : 0;
    b.turn += 1; b.played = 0; b.attacks = 0; b.extra = 0; b.stop = false;
    if (!b.powers.keepBlock) b.hero.block = Math.min(keep, b.hero.block);
    b.energy = b.max + saved + (b.turn === 1 && has(b, "snack") ? 1 : 0) + (b.turn <= 2 && has(b, "coin35") ? 1 : 0);
    if (gift(b, "pow", 12)) b.powers.double = Math.max(1, b.powers.double ?? 0);
    emit(b, "turn");
    const x = api(b);
    x.draw(5 + (has(b, "megaphone") ? 1 : 0) + (gift(b, "spd", 7) ? 1 : 0) + (b.turn === 1 ? (has(b, "alarm") ? 2 : 0) + (gift(b, "spd", 3) ? 2 : 0) : 0), true);
    const each = (key, run, once) => { const n = b.powers[key]; if (!n || over(b)) return; if (once) delete b.powers[key]; emit(b, "trigger", { key, depth: 1 }); run(api(b, 1, key), n); };
    each("nextBlock", (y, n) => y.block(n), true); each("regrow", (y, n) => y.heal(n)); each("shell", (y, n) => y.block(n)); each("palm", (y, n) => y.zap(n, "beam")); each("turnStr", (y, n) => y.str(n)); each("turnBurn", (y, n) => y.all(() => y.burn(n))); each("turnDraw", (y, n) => y.draw(n));
    if (has(b, "cat") && !over(b)) { const alive = b.foes.map((foe, i) => foe.hp > 0 ? i : -1).filter(i => i >= 0), old = b.aim; emit(b, "relic", { id: "cat", depth: 1 }); aimAt(b, alive[Math.floor(random(b) * alive.length)]); x.weak(1); if (!aimAt(b, old)) nextFoe(b); }
  }
  function lockOf(b, item) {
    const info = card(item.id);
    return info.locked ? "這張牌無法打出" : b.stop ? "被打斷了，這回合不能再出牌" : has(b, "stopwatch") && b.played >= 6 ? "倒數碼表：這回合已經打出 6 張牌" : info.cost > b.energy ? "能量不足" : over(b) ? "戰鬥已結束" : "";
  }
  function play(b, u) {
    const at = b.hand.findIndex(item => item.u === u);
    if (at < 0 || lockOf(b, b.hand[at])) return false;
    const [item] = b.hand.splice(at, 1), info = card(item.id);
    b.energy -= info.cost; b.played += 1;
    emit(b, "play", { u, id: item.id });
    const x = api(b);
    if (info.type === "attack") { b.attacks += 1; if (b.attacks === 1 && has(b, "spikes")) { emit(b, "relic", { id: "spikes", depth: 1 }); api(b, 1, "spikes").block(4); } }
    b.look = info.look ?? (b.stage >= 2 ? { claw: "slash", mech: "beam" }[b.form] ?? "" : "");   // 變身後，普通攻擊的樣子也會變
    info.play(x, info.v);
    if (info.type === "attack" && b.powers.double && !over(b)) {
      b.powers.double -= 1; if (!b.powers.double) delete b.powers.double;
      emit(b, "again", { id: item.id });
      info.play(x, info.v);
    }
    if (info.type === "attack") {                       // 變身的追擊：接在攻擊牌後面
      const rake = (key, times) => { const n = b.powers[key]; if (!n || over(b)) return; emit(b, "trigger", { key, depth: 1 }); const y = api(b, 1, key); for (let i = 0; i < times && !over(b); i++) y.zap(n, "slash"); };
      if (b.attacks === 1) { rake("fork", 1); rake("claw", 3); }
      rake("rend", 3);
    }
    if (info.type === "power" || info.exhaust) { b.gone.push(item); emit(b, "gone", { id: item.id }); } else b.disc.push(item);
    x.after();
    return true;
  }
  const tick = foe => { if (foe.vuln) foe.vuln -= 1; if (foe.weak) foe.weak -= 1; };
  function endTurn(b) {
    if (over(b)) return;
    if (!b.hero.block && has(b, "towel")) { emit(b, "relic", { id: "towel", depth: 1 }); api(b, 1, "towel").block(6); }
    if (b.turn === 7 && has(b, "calendar")) { emit(b, "relic", { id: "calendar", depth: 1 }); const x = api(b); x.all(() => x.zap(52, "rock")); if (over(b)) return; }
    b.hero.tempStr = 0;
    for (const item of b.hand) (card(item.id).locked ? b.gone : b.disc).push(item);
    b.hand = [];
    emit(b, "end");
    // 先全部燒一輪，再一隻一隻出招
    const old = b.aim;
    for (let i = 0; i < b.foes.length; i++) {
      const foe = b.foes[i];
      if (foe.hp <= 0 || foe.burn <= 0) continue;
      b.aim = i;
      api(b, CHAIN_MAX, "burn").damage(foe.burn, "burn", true);
      if (over(b)) return;
      if (!b.powers.keepBurn && foe.burn > 0) foe.burn -= 1;
    }
    for (let i = 0; i < b.foes.length; i++) {
      const foe = b.foes[i];
      if (foe.hp <= 0) continue;
      b.aim = i; foe.block = 0;
      if (foe.frozen) { foe.frozen = false; emit(b, "thaw"); tick(foe); continue; }
      const intent = intentOf(b);
      emit(b, "foe", { name: intent.name, hits: intent.times });
      for (let t = 0; t < intent.times && b.hero.hp > 0; t++) {
        const blocked = Math.min(b.hero.block, intent.each), n = Math.min(b.hero.hp, intent.each - blocked);
        b.hero.block -= blocked; b.hero.hp -= n;
        emit(b, "foehit", { n: intent.each - blocked, blocked });
      }
      if (b.hero.hp <= 0) { emit(b, "lose"); return; }
      if (intent.block) { foe.block += intent.block; emit(b, "foeblock", { n: intent.block }); }
      if (intent.heal) { const n = Math.min(intent.heal, foe.max - foe.hp); foe.hp += n; emit(b, "foeheal", { n }); }
      if (intent.str) { foe.str += intent.str; emit(b, "foestr", { n: intent.str }); }
      if (intent.ritual) { foe.ritual += intent.ritual; emit(b, "foestr", { n: intent.ritual, each: true }); } else if (foe.ritual) { foe.str += foe.ritual; emit(b, "foestr", { n: foe.ritual }); }
      if (intent.allStr || intent.allBlock) b.foes.forEach((one, j) => { if (one.hp <= 0) return; one.str += intent.allStr; one.block += intent.allBlock; emit(b, intent.allStr ? "foestr" : "foeblock", { i: j, n: intent.allStr || intent.allBlock }); });
      for (const [key, word, ward] of [["vuln", "易傷"], ["weak", "虛弱", "mask"], ["frail", "脆弱", "gum"]]) if (intent[key]) { if (ward && has(b, ward)) emit(b, "relic", { id: ward, depth: 1 }); else { if (!b.hero[key]) b.hero.fresh.push(key); b.hero[key] += intent[key]; emit(b, "curse", { n: intent[key], word }); } }
      if (intent.wait) emit(b, "foewait");
      for (let j = 0; j < intent.junk; j++) { b.disc.push({ u: ++b.uid, id: "sore" }); emit(b, "foejunk"); }
      tick(foe);
      foe.at += 1;
    }
    if (!aimAt(b, old)) nextFoe(b);
    // 狀態在一輪結束時減 1 層；對手這輪才給你的，下一輪才開始減
    for (const key of ["vuln", "weak", "frail"]) if (b.hero[key]) { if (b.hero.fresh.includes(key)) b.hero.fresh = b.hero.fresh.filter(one => one !== key); else b.hero[key] -= 1; }
    beginTurn(b);
  }
  function drink(b, id) {
    const x = api(b);
    const all = run => x.all(run), DO = { sports: () => x.heal(Math.ceil(b.hero.max * .2)), spark: () => x.energy(2), shake: () => x.block(12), refill: () => x.draw(3), chiliwater: () => all(() => x.burn(6)), slush: () => x.freeze(), bulk: () => x.str(2), espresso: () => x.power("double", 2),
      cola: () => all(() => x.zap(15, "burst")), fear: () => x.vuln(3), yawn: () => x.weak(3), study: () => x.polish() };
    if (!DO[id]) return false;
    DO[id]();
    return true;
  }
  const copy = b => { const { ev, ...rest } = b; return wire({ ...structuredClone(rest), ev: [] }); };
  // 這張牌現在打出去會怎樣（真的在副本上打一次）
  function preview(b, u) {
    const item = b.hand.find(one => one.u === u);
    if (!item) return null;
    const test = copy(b);
    test.energy = Math.max(test.energy, card(item.id).cost);
    if (!play(test, u)) return null;
    const lost = b.foes.map((foe, i) => foe.hp - test.foes[i].hp);
    return { lost, kills: test.foes.map((foe, i) => foe.hp <= 0 && b.foes[i].hp > 0), hp: lost.reduce((sum, n) => sum + n, 0), block: test.hero.block - b.hero.block, freeze: test.foes.map((foe, i) => foe.frozen && !b.foes[i].frozen),
      chain: test.ev.filter(e => e.type === "trigger" || e.type === "relic").map(e => e.key ?? e.id) };
  }
  // 牌面文字：[{t:"打 "},{n:12,base:6,k:"d"}…]，畫面自己上色
  function describe(id, b = null) {
    const info = card(id), old = info.plus ? card(info.base).v : null, out = [];
    for (const part of info.text.split(/(\{\w+\})/)) {
      if (!part) continue;
      const key = part.match(/^\{(\w+)\}$/)?.[1];
      if (!key) { out.push({ t: part }); continue; }
      const base = info.v[key];
      let n = base;
      if (b && key[0] === "d") n = Math.max(0, Math.floor((base + b.hero.str + b.hero.tempStr) * (b.hero.weak ? .75 : 1) * (b.foe.hp > 0 && b.foe.vuln ? 1.5 : 1) * (b.foe.frozen ? 1.5 : 1)));
      if (b && key[0] === "b") n = Math.max(0, Math.floor((base + b.hero.dex) * (b.hero.frail ? .75 : 1)));
      out.push({ n, base, up: Boolean(old && old[key] !== base) });
    }
    return out;
  }

  // ── 連動：gives 對上 wants ──
  const linked = (one, two) => { const p = card(one), q = card(two); return p.gives.some(tag => q.wants.includes(tag)) || q.gives.some(tag => p.wants.includes(tag)); };
  function linksIn(deck, id) {
    const seen = new Map();
    for (const other of deck) if (card(other).base !== card(id).base && linked(id, other)) seen.set(card(other).base, (seen.get(card(other).base) || 0) + 1);
    return [...seen].sort((p, q) => (card(p[0]).rarity === "basic") - (card(q[0]).rarity === "basic")).map(([base, count]) => ({ base, count }));
  }
  function schoolsOf(deck) {
    const count = {};
    for (const id of deck) for (const school of new Set(card(id).recipe ?? [card(id).school])) if (school) count[school] = (count[school] || 0) + 1;
    return Object.entries(count).sort((p, q) => q[1] - p[1]);
  }

  // ── 合成 ──
  const canFuse = id => { const info = card(id); return Boolean(info?.school && !info.cover); };
  function fuseResult(first, second) {
    if (!canFuse(first) || !canFuse(second)) return null;
    const pair = [card(first).school, card(second).school].sort().join("+");
    const id = COVER_OF[pair] ?? `cover_${card(first).school === "muscle" ? card(second).school : card(first).school}`;
    return card(first).plus && card(second).plus ? `${id}_up` : id;
  }

  // ── 抽牌獎勵：六成是你正在走的流派，才湊得起來 ──
  const pick = list => list[Math.floor(Math.random() * list.length)];
  function rollCards(count, weights, deck, plusChance = 0) {
    const mine = schoolsOf(deck).slice(0, 2).map(([school]) => school), out = [], used = new Set();
    for (let guard = 0; out.length < count && guard < 300; guard++) {
      let roll = Math.random() * (weights.common + weights.uncommon + weights.rare);
      const rarity = (roll -= weights.common) < 0 ? "common" : (roll -= weights.uncommon) < 0 ? "uncommon" : "rare";
      const near = Math.random() < .6 && mine.length ? pick(mine.length > 1 && Math.random() < .3 ? [mine[1]] : [mine[0]]) : null;
      const pool = CARDS.filter(info => info.rarity === rarity && !used.has(info.id) && (!near || info.school === near));
      if (!pool.length) continue;
      const got = pick(pool);
      used.add(got.id);
      out.push(Math.random() < plusChance ? `${got.id}_up` : got.id);
    }
    return out;
  }
  const starter = school => [...Array(5).fill("shadow_boxing"), ...Array(4).fill("stretch_band"), ...SCHOOLS[school].kit];

  // ── 地圖：一幕 15 層＋魔王，7 條直行走 6 次，路線不交叉 ──
  const ROWS = 15, COLS = 7;
  function buildMap() {
    const at = new Map(), edges = Array.from({ length: ROWS }, () => []), id = (row, col) => `${row}-${col}`, dice = n => Math.floor(Math.random() * n);
    const spot = (row, col) => { if (!at.has(id(row, col))) at.set(id(row, col), { id: id(row, col), row, col, type: "train", next: [], dx: Math.random() - .5, dy: Math.random() - .5 }); return at.get(id(row, col)); };
    let first = -1;
    for (let path = 0; path < 6; path++) {
      let col = dice(COLS);
      if (path === 1) while (col === first) col = dice(COLS);
      if (!path) first = col;
      for (let row = 0; row < ROWS - 1; row++) {
        const node = spot(row, col), open = [col - 1, col, col + 1].filter(to => to >= 0 && to < COLS && !edges[row].some(([p, q]) => (p < col && q > to) || (p > col && q < to))), to = open.length ? open[dice(open.length)] : col;
        if (!node.next.includes(id(row + 1, to))) { node.next.push(id(row + 1, to)); edges[row].push([col, to]); }
        spot(row + 1, to); col = to;
      }
    }
    const nodes = [...at.values()].sort((p, q) => p.row - q.row || p.col - q.col), parents = node => nodes.filter(one => one.next.includes(node.id));
    const free = nodes.filter(node => ![0, 8, ROWS - 1].includes(node.row)), bag = [];
    for (const [type, share] of [["story", .27], ["drill", .15], ["rest", .1], ["elite", .1], ["shop", .06]]) for (let i = Math.round(free.length * share); i > 0; i--) bag.push(type);
    while (bag.length < free.length) bag.push("train");
    for (let i = bag.length - 1; i > 0; i--) { const j = dice(i + 1); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    for (const node of nodes) node.type = node.row === 0 ? "train" : node.row === 8 ? "chest" : node.row === ROWS - 1 ? "rest" : null;
    for (const node of free) {
      const up = parents(node), kin = up.flatMap(one => one.next).map(one => at.get(one)?.type);
      const fits = type => !(["elite", "rest"].includes(type) && node.row < 5) && !(type === "rest" && node.row === ROWS - 2) && !(["elite", "rest", "shop", "drill"].includes(type) && up.some(one => one.type === type)) && !(type !== "train" && kin.includes(type));
      const pickAt = bag.findIndex(fits);
      node.type = pickAt < 0 ? "train" : bag.splice(pickAt, 1)[0];
    }
    const kinds = Object.keys(GROWTH);
    for (const node of nodes) { if (node.type === "train") node.train = kinds[dice(5)]; if (node.row === ROWS - 1) node.next = ["boss"]; }
    nodes.push({ id: "boss", row: ROWS, col: 3, type: "boss", next: [], dx: 0, dy: 0 });
    return { nodes };
  }

  globalThis.HeroMakerEngine = Object.freeze({ SCHOOLS, FORMS, formSum, stageOf, TYPES, KEYWORDS, GROWTH, TUNE, needsAim, buildMap, shot, CARDS, COVERS, POWERS, FOES, ACTS, RELICS, POTIONS, HAND_MAX, CARD_IDS: BY_ID, card, canUpgrade, describe, start, play, endTurn, drink, preview, lockOf, intentOf, incoming, aimAt, wire, over, won,
    linked, linksIn, schoolsOf, canFuse, fuseResult, rollCards, starter, copy });
})();
