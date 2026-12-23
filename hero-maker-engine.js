// 牌組戰鬥引擎：純規則、不碰畫面。所有結果都寫進 b.ev，由畫面照順序播。
// 出牌預覽＝複製一份狀態真的打一次，所以牌面寫多少就是打多少。
(() => {
  "use strict";
  const HAND_MAX = 10, CHAIN_MAX = 3;
  // 流派：一個流派只有一個關鍵字，loop 是「怎麼滾起來」的三步
  const SCHOOLS = {
    fire: { name: "燃燒流", glyph: "火", word: "燃燒", loop: ["點火", "越燒越大", "引爆"], tip: "怪人每回合先被燒掉這麼多血，然後少 1；怪人倒下，火會跳到下一隻", kit: ["chili_menu", "sauna_duel", "explosive_burpee"], color: "#ef3f2d" },
    water: { name: "冰凍流", glyph: "冰", word: "冰凍", loop: ["疊冰", "凍住怪人", "趁機痛打"], tip: "疊滿就結凍：怪人停一回合，這段時間你打的傷害 ×1.5", kit: ["frost_visor", "bubble_gloves"], color: "#1b7fd6" },
    electric: { name: "連擊流", glyph: "電", word: "連擊", loop: ["便宜牌狂出", "連擊變高", "落雷"], tip: "這回合出了幾張牌，連擊就是幾", kit: ["storm_ramune", "thunder_belt", "static_patch"], color: "#7a45d0" },
    air: { name: "循環流", glyph: "風", word: "多抽", loop: ["一直抽牌", "抽牌就打人", "停不下來"], tip: "靠牌效果抽到的牌都算「多抽」，回合開始那 5 張不算", kit: ["cloud_candy", "rainbow_jelly"], color: "#159a8c" },
    earth: { name: "岩甲流", glyph: "地", word: "擋", loop: ["疊高擋", "擋不消失", "拿擋去撞"], tip: "擋掉怪人的攻擊，你的下回合開始時歸零", kit: ["mud_mask", "weighted_suit"], color: "#94602f" },
    muscle: { name: "力量流", glyph: "力", word: "力量", loop: ["長肌肉", "每一下都變痛", "連打"], tip: "你的每一下攻擊都多打這麼多", kit: ["iron_spinach", "punch_bag", "neck_bridge"], color: "#d6452b" },
  };
  const TYPES = { attack: { name: "攻擊", tone: "red" }, skill: { name: "招式", tone: "blue" }, power: { name: "整場有效", tone: "yellow" }, junk: { name: "廢牌", tone: "gray" } };

  // v 的兩個數字＝[原本, 強化後]。字面上 {d..}＝打（會算進力量），{b..}＝擋，其餘照寫。
  const A = "attack", S = "skill", P = "power";
  const C = (id, name, school, type, cost, rarity, v, text, play, more = {}) => ({ id, name, school, type, cost, rarity, v, text, play, gives: [], wants: [], ...more });
  const combo = b => b.played + 1;      // 牌還在手上時，打出去會是第幾張
  const CARDS = [
    // ── 起手牌 ──
    C("shadow_boxing", "對空千拳", null, A, 1, "basic", { d: [6, 9] }, "打 {d}", (x, v) => x.hit(v.d), { wants: ["str"] }),
    C("stretch_band", "彈力帶伸展", null, S, 1, "basic", { b: [5, 8] }, "擋 {b}", (x, v) => x.block(v.b), { gives: ["block"] }),
    // ── 火：燃燒 ──
    C("chili_menu", "爆辣辣椒餐", "fire", S, 1, "common", { n: [7, 10] }, "燃燒 {n}", (x, v) => x.burn(v.n), { gives: ["burn"] }),
    C("ghost_pepper_wings", "地獄辣雞翅", "fire", A, 1, "common", { d: [8, 10], n: [4, 6] }, "打 {d}，燃燒 {n}", (x, v) => { x.hit(v.d); x.burn(v.n); }, { gives: ["burn"] }),
    C("midnight_ramen", "宵夜豚骨拉麵", "fire", S, 0, "common", { n: [4, 6] }, "全部燃燒 {n}", (x, v) => x.all(() => x.burn(v.n)), { all: true, gives: ["burn", "cheap"] }),
    C("sauna_duel", "三溫暖耐力賽", "fire", S, 1, "common", { b: [9, 12], n: [4, 6] }, "擋 {b}，燃燒 {n}", (x, v) => { x.block(v.b); x.burn(v.n); }, { gives: ["burn", "block"] }),
    C("explosive_burpee", "爆炸波比跳", "fire", A, 1, "uncommon", { d: [6, 8], n: [1, 2] }, "打 {d}，引爆 {n} 次", (x, v) => { x.hit(v.d); x.ignite(v.n); },
      { wants: ["burn"], live: b => b.foe.burn ? `引爆 ${b.foe.burn}` : "", ready: b => b.foe.burn >= 5, note: "引爆：馬上照燃燒的數字扣一次血，燃燒不會變少" }),
    C("lava_hotpot", "岩漿麻辣鍋", "fire", S, 1, "uncommon", { m: [2, 3] }, "燃燒變 {m} 倍，抽 1，用完消失", (x, v) => { x.burn(x.b.foe.burn * (v.m - 1), true); x.draw(1); },
      { exhaust: true, wants: ["burn"], gives: ["burn"], live: (b, v) => b.foe.burn ? `${b.foe.burn} → ${b.foe.burn * v.m}` : "", ready: b => b.foe.burn >= 6 }),
    C("noodle_challenge", "大胃王拉麵", "fire", P, 1, "uncommon", { n: [6, 9] }, "每次加燃燒：擋 {n}", (x, v) => x.power("burnBlock", v.n), { wants: ["burn"], gives: ["block"] }),
    C("jet_backpack", "噴射背包", "fire", A, 1, "uncommon", { d: [8, 10], n: [4, 6] }, "打 {d}，燃燒 {n}，抽 1", (x, v) => { x.hit(v.d); x.burn(v.n); x.draw(1); }, { gives: ["burn", "draw"] }),
    C("magma_core", "火山岩便當", "fire", P, 2, "rare", { n: [5, 7] }, "每回合開始：全部燃燒 {n}", (x, v) => x.power("turnBurn", v.n), { gives: ["burn"] }),
    C("rocket_shoes", "不穩定火箭鞋", "fire", P, [2, 1], "rare", {}, "燃燒不會再變少", x => x.power("keepBurn", 1), { wants: ["burn"] }),
    C("meteor_steak", "隕石牛排", "fire", A, 2, "rare", { d: [10, 14], m: [3, 4] }, "打 {d}，再打燃燒的 {m} 倍", (x, v) => { x.hit(v.d); if (x.b.foe.burn) x.zap(x.b.foe.burn * v.m, "fire"); },
      { wants: ["burn"], live: (b, v) => b.foe.burn ? `再打 ${b.foe.burn * v.m}` : "", ready: b => b.foe.burn >= 6 }),
    // ── 冰：冰凍 ──
    C("ice_bath", "冰桶特訓", "water", S, 1, "common", { b: [5, 7], n: [3, 4] }, "擋 {b}，冰凍 {n}", (x, v) => { x.block(v.b); x.chill(v.n); }, { gives: ["chill", "block"] }),
    C("frost_visor", "冰霜護目鏡", "water", A, 1, "common", { d: [7, 10], n: [3, 4] }, "打 {d}，冰凍 {n}", (x, v) => { x.hit(v.d); x.chill(v.n); }, { gives: ["chill"] }),
    C("snow_cone_tower", "三層剉冰塔", "water", A, 1, "common", { d: [3, 4], t: [3, 3] }, "打 {d}，連打 {t} 下，每下冰凍 1", (x, v) => { for (let i = 0; i < v.t; i++) { x.hit(v.d); x.chill(1); } }, { gives: ["chill"], wants: ["str"] }),
    C("frozen_pepper", "冷凍辣椒", "water", S, 1, "common", { n: [4, 5], m: [3, 4] }, "冰凍 {n}，燃燒 {m}", (x, v) => { x.chill(v.n); x.burn(v.m); }, { gives: ["chill", "burn"] }),
    C("rain_dance", "暴雨熱身操", "water", S, 1, "uncommon", { n: [4, 5], m: [1, 2] }, "全部冰凍 {n}，抽 {m}", (x, v) => { x.all(() => x.chill(v.n)); x.draw(v.m); }, { all: true, gives: ["chill", "draw"] }),
    C("herbal_tea", "二十四味涼茶", "water", P, 1, "uncommon", { n: [3, 4] }, "每次加冰凍：擋 {n}", (x, v) => x.power("chillBlock", v.n), { wants: ["chill"], gives: ["block"] }),
    C("bubble_gloves", "泡泡拳套", "water", A, 1, "uncommon", { d: [9, 12] }, "打 {d}；怪人結凍時打 3 下", (x, v) => x.hit(v.d, x.b.foe.frozen ? 3 : 1), { wants: ["chill"], ready: b => b.foe.frozen, live: b => b.foe.frozen ? "結凍中 ×3" : "" }),
    C("hot_spring", "英雄溫泉", "water", S, 1, "uncommon", { n: [5, 8] }, "回血 {n}，冰凍 2，用完消失", (x, v) => { x.heal(v.n); x.chill(2); }, { exhaust: true, gives: ["chill"] }),
    C("crystal_helmet", "結晶安全帽", "water", P, 1, "rare", { n: [20, 28] }, "怪人結凍時：打 {n}", (x, v) => x.power("freezeHit", v.n), { wants: ["chill"] }),
    C("deep_freeze", "急凍壓縮器", "water", S, [2, 1], "rare", {}, "馬上凍住怪人，用完消失", x => x.freeze(), { exhaust: true, gives: ["chill"] }),
    // ── 電：連擊 ──
    C("storm_ramune", "暴風彈珠汽水", "electric", A, 0, "common", { d: [4, 7] }, "打 {d}", (x, v) => x.hit(v.d), { gives: ["cheap"], wants: ["str"] }),
    C("static_patch", "靜電貼片", "electric", S, 0, "common", { b: [4, 7] }, "擋 {b}", (x, v) => x.block(v.b), { gives: ["cheap", "block"] }),
    C("thunder_soda", "雷電汽水", "electric", S, 0, "common", { n: [1, 2] }, "抽 {n}", (x, v) => x.draw(v.n), { gives: ["cheap", "draw"] }),
    C("sprint_ladder", "百階衝刺", "electric", A, 1, "common", { d: [7, 11] }, "打 {d}；連擊 3 以上：能量 +1", (x, v) => { x.hit(v.d); if (x.b.played >= 3) x.energy(1); }, { wants: ["cheap"], gives: ["cheap"], ready: b => combo(b) >= 3 }),
    C("balance_log", "獨木樁金雞獨立", "electric", S, 1, "common", { b: [6, 9] }, "擋 {b}；連擊 3 以上：抽 2", (x, v) => { x.block(v.b); if (x.b.played >= 3) x.draw(2); }, { wants: ["cheap"], gives: ["draw", "block"], ready: b => combo(b) >= 3 }),
    C("thunder_belt", "雷電腰帶", "electric", P, 1, "uncommon", { n: [7, 10] }, "每出 3 張牌：落雷 {n}", (x, v) => x.power("thirdZap", v.n), { wants: ["cheap", "draw"] }),
    C("magnet_gauntlet", "磁力拳套", "electric", S, 1, "uncommon", { b: [4, 5] }, "擋 {b}，連擊幾就擋幾次", (x, v) => x.block(v.b * x.b.played), { wants: ["cheap"], gives: ["block"], live: (b, v) => `連擊 ${combo(b)}：擋 ${v.b * combo(b)}`, ready: b => combo(b) >= 4 }),
    C("speed_chess", "百局快棋", "electric", S, 1, "uncommon", { n: [1, 2] }, "接下來 {n} 張攻擊牌打兩次", (x, v) => x.power("double", v.n), { gives: ["double"], wants: ["bigHit"] }),
    C("all_night_thesis", "通宵寫論文", "electric", S, 0, "rare", { n: [2, 3] }, "能量 +{n}，用完消失", (x, v) => x.energy(v.n), { exhaust: true, gives: ["cheap"] }),
    C("garage_workshop", "車庫焊接實驗", "electric", P, 2, "rare", { n: [2, 4] }, "每出 1 張牌：落雷 {n}", (x, v) => x.power("eachZap", v.n), { wants: ["cheap", "draw"] }),
    C("thunder_shower", "雷電淋浴", "electric", A, 1, "rare", { n: [3, 5] }, "全部落雷 {n}，連擊幾就打幾下", (x, v) => { for (let i = 0; i < x.b.played; i++) x.all(() => x.zap(v.n, "electric")); }, { all: true, wants: ["cheap", "draw"], live: b => `落雷 ${combo(b)} 下`, ready: b => combo(b) >= 4 }),
    // ── 風：多抽 ──
    C("cloud_candy", "雲朵棉花糖", "air", S, 1, "common", { n: [3, 4] }, "抽 {n}", (x, v) => x.draw(v.n), { gives: ["draw"] }),
    C("spring_boots", "彈簧靴", "air", A, 1, "common", { d: [7, 10] }, "打 {d}，抽 1", (x, v) => { x.hit(v.d); x.draw(1); }, { gives: ["draw"] }),
    C("rope_climb", "百米爬繩", "air", S, 1, "common", { b: [7, 10] }, "擋 {b}，抽 1", (x, v) => { x.block(v.b); x.draw(1); }, { gives: ["draw", "block"] }),
    C("frog_jump", "蛙跳五十趟", "air", A, 1, "common", { d: [4, 6], n: [2, 3] }, "打 {d}；這回合每多抽 1 張，再加 {n}", (x, v) => x.hit(v.d + v.n * x.b.extra), { wants: ["draw"], live: (b, v) => b.extra ? `多抽 ${b.extra}：+${b.extra * v.n}` : "", ready: b => b.extra >= 3 }),
    C("vacuum_drill", "真空閉氣", "air", S, 0, "uncommon", { n: [0, 1] }, "手牌全丟，抽一樣多張再多 {n}", (x, v) => { const count = x.discardHand(); x.draw(count + v.n); }, { gives: ["draw", "cheap"], live: b => `換 ${Math.max(0, b.hand.length - 1)} 張` }),
    C("nap_pod", "膠囊午睡", "air", S, 1, "uncommon", { n: [2, 3] }, "抽 {n}，能量 +1", (x, v) => { x.draw(v.n); x.energy(1); }, { gives: ["draw", "cheap"] }),
    C("hero_yoga", "英雄瑜伽", "air", P, 1, "uncommon", { n: [3, 4] }, "每多抽 1 張：擋 {n}", (x, v) => x.power("drawBlock", v.n), { wants: ["draw"], gives: ["block"] }),
    C("rainbow_jelly", "彩虹果凍山", "air", P, 1, "uncommon", { n: [2, 3] }, "每多抽 1 張：全部打 {n}", (x, v) => x.power("drawHit", v.n), { wants: ["draw"] }),
    C("snack_wind", "偷懶點心", "air", P, 1, "rare", { n: [2, 3] }, "每回合開始：多抽 {n}", (x, v) => x.power("turnDraw", v.n), { art: "rest_snack", gives: ["draw"] }),
    C("hero_landing", "英雄落地一千次", "air", A, 2, "rare", { d: [4, 6] }, "手上每有 1 張別的牌，就打 {d} 一下", (x, v) => { const n = x.b.hand.length; for (let i = 0; i < n; i++) x.hit(v.d); }, { wants: ["draw", "str"], live: b => `打 ${Math.max(0, b.hand.length - 1)} 下`, ready: b => b.hand.length >= 6 }),
    // ── 地：擋 ──
    C("mud_mask", "大地泥膜", "earth", S, 1, "common", { b: [7, 10] }, "擋 {b}", (x, v) => x.block(v.b), { gives: ["block"] }),
    C("stone_skin", "石膚拍打", "earth", A, 1, "common", { d: [5, 7], b: [4, 6] }, "打 {d}，擋 {b}", (x, v) => { x.hit(v.d); x.block(v.b); }, { gives: ["block"] }),
    C("truck_pull", "徒手拖卡車", "earth", S, 2, "common", { b: [13, 18] }, "擋 {b}", (x, v) => x.block(v.b), { gives: ["block"] }),
    C("bento_tower", "巨無霸便當塔", "earth", S, 1, "common", { b: [5, 7] }, "擋 {b}；下回合開始再擋 {b}", (x, v) => { x.block(v.b); x.power("nextBlock", v.b); }, { gives: ["block"] }),
    C("weighted_suit", "超重訓練服", "earth", A, [1, 0], "uncommon", {}, "擋有多少，就打多少", x => x.hit(x.b.hero.block), { wants: ["block"], live: b => `打 ${b.hero.block + b.hero.str}`, ready: b => b.hero.block >= 12 }),
    C("protein_tower", "蛋白粉高塔", "earth", P, 1, "uncommon", { n: [2, 3] }, "每次加擋：打 {n}", (x, v) => x.power("blockHit", v.n), { wants: ["block"] }),
    C("hip_thrust", "英雄臀推", "earth", A, 2, "uncommon", { d: [9, 13], b: [7, 10] }, "全部打 {d}，擋 {b}", (x, v) => { x.all(() => x.hit(v.d)); x.block(v.b); }, { all: true, gives: ["block", "bigHit"] }),
    C("deep_massage", "鐵肘按摩", "earth", S, [1, 0], "rare", {}, "擋變 2 倍", x => x.block(x.b.hero.block, true), { wants: ["block"], gives: ["block"], live: b => b.hero.block ? `${b.hero.block} → ${b.hero.block * 2}` : "", ready: b => b.hero.block >= 10 }),
    C("stone_shoulders", "岩石肩甲", "earth", P, [2, 1], "rare", {}, "你的擋不會再歸零", x => x.power("keepBlock", 1), { wants: ["block"] }),
    // ── 力：力量 ──
    C("iron_spinach", "鐵罐菠菜", "muscle", P, 1, "common", { n: [2, 3], b: [5, 7] }, "力量 +{n}，擋 {b}", (x, v) => { x.str(v.n); x.block(v.b); }, { gives: ["str", "block"] }),
    C("punch_bag", "沙包一百拳", "muscle", A, 1, "common", { d: [2, 3], t: [5, 5] }, "打 {d}，連打 {t} 下", (x, v) => x.hit(v.d, v.t), { wants: ["str"], ready: b => b.hero.str >= 2 }),
    C("butt_bounce", "彈力球臀跳", "muscle", A, 1, "common", { d: [4, 5], b: [6, 8] }, "打 {d}，連打 2 下，擋 {b}", (x, v) => { x.hit(v.d, 2); x.block(v.b); }, { wants: ["str"] }),
    C("tire_flip", "翻卡車輪胎", "muscle", A, 2, "common", { d: [14, 20] }, "全部打 {d}", (x, v) => x.all(() => x.hit(v.d)), { all: true, gives: ["bigHit"], wants: ["double"] }),
    C("neck_bridge", "鐵頸拱橋", "muscle", S, 1, "common", { b: [9, 13], n: [1, 1] }, "擋 {b}，力量 +{n}", (x, v) => { x.block(v.b); x.str(v.n); }, { gives: ["str", "block"] }),
    C("wall_headbutt", "鐵頭功撞牆", "muscle", A, 0, "uncommon", { d: [10, 14] }, "打 {d}，自己扣 2", (x, v) => { x.hit(v.d); x.hurt(2); }, { gives: ["cheap", "bigHit"], wants: ["str"] }),
    C("book_helmet", "頭頂百科全書", "muscle", S, 0, "uncommon", { n: [3, 5] }, "這回合力量 +{n}", (x, v) => x.str(v.n, true), { gives: ["str", "cheap"] }),
    C("headstand_pushup", "倒立伏地挺身", "muscle", P, 1, "uncommon", { n: [1, 2] }, "每回合開始：力量 +{n}", (x, v) => x.power("turnStr", v.n), { gives: ["str"] }),
    C("brain_fish_soup", "補腦鮮魚湯", "muscle", S, [1, 0], "rare", {}, "力量變 2 倍，用完消失", x => x.str(x.b.hero.str), { exhaust: true, wants: ["str"], gives: ["str"], live: b => b.hero.str ? `${b.hero.str} → ${b.hero.str * 2}` : "", ready: b => b.hero.str >= 3 }),
    C("mountain_sprint", "負重登山衝刺", "muscle", A, 2, "rare", { d: [13, 16], m: [3, 5] }, "打 {d}，力量算 {m} 倍", (x, v) => x.hit(v.d + x.b.hero.str * (v.m - 1)), { wants: ["str"], gives: ["bigHit"], live: (b, v) => b.hero.str ? `力量 +${b.hero.str * v.m}` : "", ready: b => b.hero.str >= 3 }),
  ];
  const junk = { ...C("sore", "痠痛", null, "junk", 0, "junk", {}, "打不出去，回合結束就消失", () => {}), locked: true };

  // ── 封面卡：合成才有，把兩個流派接在一起 ──
  const cover = (element, name, recipe, type, cost, v, text, play, more = {}) => C(`cover_${element}`, name, recipe[0], type, cost, "cover", v, text, play, { cover: element, recipe, ...more });
  const COVERS = [
    cover("fire", "火力全開", ["fire", "fire"], A, 2, { n: [8, 10], t: [2, 3] }, "燃燒 {n}，引爆 {t} 次", (x, v) => { x.burn(v.n); x.ignite(v.t); }, { gives: ["burn"], wants: ["burn"], live: (b, v) => `引爆 ${b.foe.burn + v.n}×${v.t}`, ready: b => b.foe.burn >= 4 }),
    cover("water", "怒濤萬里", ["water", "water"], A, 2, { d: [10, 14] }, "馬上凍住怪人，再打 {d}，用完消失", (x, v) => { x.freeze(); x.hit(v.d); }, { exhaust: true, gives: ["chill"] }),
    cover("electric", "一閃電光", ["electric", "electric"], A, 1, { n: [6, 9] }, "落雷 {n}，連擊幾就打幾下", (x, v) => { for (let i = 0; i < x.b.played; i++) x.zap(v.n, "electric"); }, { wants: ["cheap", "draw"], live: b => `落雷 ${combo(b)} 下`, ready: b => combo(b) >= 3 }),
    cover("air", "御風而行", ["air", "air"], S, 1, { n: [5, 7] }, "抽 {n}，能量 +1", (x, v) => { x.draw(v.n); x.energy(1); }, { gives: ["draw", "cheap"] }),
    cover("earth", "不動如山", ["earth", "earth"], S, 2, { b: [14, 20] }, "擋 {b}，然後擋有多少，就全部打多少", (x, v) => { x.block(v.b); x.all(() => x.hit(x.b.hero.block)); }, { all: true, gives: ["block"], wants: ["block"], live: (b, v) => `打 ${b.hero.block + v.b + b.hero.str}` }),
    cover("muscle", "肌肉爆發", ["muscle", "muscle"], A, 2, { n: [2, 3], d: [3, 4], t: [5, 6] }, "力量 +{n}，然後打 {d}，連打 {t} 下", (x, v) => { x.str(v.n); x.hit(v.d, v.t); }, { gives: ["str"], wants: ["str"] }),
    cover("explosion", "爆炸頭條", ["fire", "air"], P, 1, { n: [2, 3] }, "每多抽 1 張：全部燃燒 {n}", (x, v) => x.power("drawBurn", v.n), { wants: ["draw"], gives: ["burn"] }),
    cover("magma", "岩漿暴走", ["fire", "earth"], P, 1, { n: [3, 4] }, "每次加擋：燃燒 {n}", (x, v) => x.power("blockBurn", v.n), { wants: ["block"], gives: ["burn"] }),
    cover("steam", "蒸氣沸騰", ["fire", "water"], A, 1, { m: [3, 4] }, "燃燒加冰凍的 {m} 倍，全部打出去", (x, v) => x.zap((x.b.foe.burn + x.b.foe.chill) * v.m, "steam"), { wants: ["burn", "chill"], live: (b, v) => `打 ${(b.foe.burn + b.foe.chill) * v.m}`, ready: b => b.foe.burn + b.foe.chill >= 6 }),
    cover("plasma", "電漿超載", ["fire", "electric"], P, 1, { n: [2, 3] }, "每出 1 張牌：燃燒 {n}", (x, v) => x.power("eachBurn", v.n), { wants: ["cheap", "draw"], gives: ["burn"] }),
    cover("rain", "傾盆大雨", ["water", "air"], P, 1, { n: [2, 3] }, "每多抽 1 張：冰凍 {n}", (x, v) => x.power("drawChill", v.n), { wants: ["draw"], gives: ["chill"] }),
    cover("mud", "泥沼亂鬥", ["water", "earth"], S, 1, { b: [12, 16], n: [6, 8] }, "擋 {b}，冰凍 {n}", (x, v) => { x.block(v.b); x.chill(v.n); }, { gives: ["block", "chill"] }),
    cover("thunder_rain", "雷雨狂奏", ["water", "electric"], P, 1, { n: [6, 9], m: [2, 3] }, "每出 3 張牌：落雷 {n}，冰凍 {m}", (x, v) => { x.power("thirdZap", v.n); x.power("thirdChill", v.m); }, { wants: ["cheap", "draw"], gives: ["chill"] }),
    cover("sandstorm", "沙暴降臨", ["air", "earth"], P, 1, { n: [3, 4] }, "每多抽 1 張：擋 {n}，全部打 {n}", (x, v) => { x.power("drawBlock", v.n); x.power("drawHit", v.n); }, { wants: ["draw"], gives: ["block"] }),
    cover("storm", "風暴之眼", ["air", "electric"], P, 1, { n: [1, 2] }, "每出 3 張牌：抽 {n}，能量 +1", (x, v) => { x.power("thirdDraw", v.n); x.power("thirdEnergy", 1); }, { wants: ["cheap"], gives: ["draw", "cheap"] }),
    cover("magnetism", "磁力全吸", ["earth", "electric"], P, 1, { n: [3, 4] }, "每出 1 張牌：擋 {n}", (x, v) => x.power("eachBlock", v.n), { wants: ["cheap", "draw"], gives: ["block"] }),
  ];
  const COVER_OF = {};
  for (const card of COVERS) COVER_OF[[...card.recipe].sort().join("+")] = card.id;

  // 整場有效的效果：畫面上的小牌子
  const POWERS = {
    burnBlock: ["大胃王", "每次加燃燒：擋 #", "fire"], turnBurn: ["火山", "每回合開始：全部燃燒 #", "fire"], keepBurn: ["不熄火", "燃燒不會變少", "fire"],
    chillBlock: ["涼茶", "每次加冰凍：擋 #", "water"], freezeHit: ["結晶", "怪人結凍時：打 #", "water"],
    thirdZap: ["落雷", "每出 3 張牌：落雷 #", "electric"], thirdChill: ["冰雨", "每出 3 張牌：冰凍 #", "water"], thirdDraw: ["風眼", "每出 3 張牌：抽 #", "air"], thirdEnergy: ["充電", "每出 3 張牌：能量 +#", "electric"],
    eachZap: ["焊接", "每出 1 張牌：落雷 #", "electric"], eachBurn: ["電漿", "每出 1 張牌：燃燒 #", "fire"], eachBlock: ["磁力", "每出 1 張牌：擋 #", "earth"], double: ["快棋", "接下來 # 張攻擊牌打兩次", "electric"],
    drawBlock: ["瑜伽", "每多抽 1 張：擋 #", "air"], drawHit: ["彩虹", "每多抽 1 張：全部打 #", "air"], drawBurn: ["頭條", "每多抽 1 張：全部燃燒 #", "fire"], drawChill: ["大雨", "每多抽 1 張：冰凍 #", "water"], turnDraw: ["偷懶", "每回合開始：多抽 #", "air"],
    nextBlock: ["便當", "下回合開始：擋 #", "earth"], blockHit: ["高塔", "每次加擋：打 #", "earth"], blockBurn: ["岩漿", "每次加擋：燃燒 #", "fire"], keepBlock: ["岩甲", "擋不會歸零", "earth"], turnStr: ["倒立", "每回合開始：力量 +#", "muscle"],
  };

  const BY_ID = {};
  for (const base of [...CARDS, ...COVERS, junk]) {
    for (const up of [0, 1]) {
      if (up && base === junk) continue;
      const v = Object.fromEntries(Object.entries(base.v).map(([key, pair]) => [key, pair[up]]));
      const id = up ? `${base.id}_up` : base.id;
      BY_ID[id] = { ...base, id, base: base.id, plus: Boolean(up), name: up ? `${base.name}＋` : base.name, v, cost: Array.isArray(base.cost) ? base.cost[up] : base.cost };
    }
  }
  const card = id => BY_ID[id];
  const canUpgrade = id => Boolean(BY_ID[id] && !BY_ID[id].plus && BY_ID[`${id}_up`]);

  // ── 怪人 ──
  // 招式：a＝打、t＝幾下、b＝擋、s＝力量、j＝塞痠痛、w＝蓄力（什麼都不做，下一招很痛）、S＝全隊力量、B＝全隊擋
  const FOES = {
    // 小怪：一次來好幾隻
    memo: { name: "便利貼小弟", say: "這張也貼，那張也貼！", hp: 17, look: 11, palette: 3, small: true, moves: [["貼你一臉", { a: 5 }], ["塞便條", { a: 3, j: 1 }]] },
    courier: { name: "外送小哥", say: "你的餐到了，還有你的拳頭！", hp: 24, look: 12, palette: 2, small: true, moves: [["飆車衝撞", { a: 8 }], ["催單", { s: 2 }], ["保溫箱連擊", { a: 3, t: 2 }]] },
    monitor: { name: "糾察隊員", say: "鞋帶！頭髮！名牌！", hp: 27, look: 13, palette: 0, small: true, moves: [["吹哨子", { S: 1 }], ["記你一支", { a: 7 }], ["抄名字", { a: 4, j: 1 }]] },
    guard: { name: "保全機器人", say: "請、出、示、證、件。", hp: 34, look: 14, palette: 1, small: true, moves: [["舉起盾牌", { B: 6 }], ["電擊棒", { a: 8 }], ["搜身", { a: 5, t: 2 }]] },
    // 一般
    overtime: { name: "加班怪人", say: "今天也要你加班！", hp: 42, look: 1, palette: 0, moves: [["公事包衝撞", { a: 9 }], ["臨時會議", { a: 5, b: 6 }], ["臭咖啡潑灑", { a: 6, t: 2 }]] },
    alarm: { name: "鬧鐘惡霸", say: "再五分鐘？一秒都不給！", hp: 38, look: 4, palette: 3, moves: [["貪睡鍵連打", { a: 3, t: 3 }], ["上緊發條", { s: 2, b: 5 }], ["清晨五點鈴", { a: 9 }]] },
    forms: { name: "表單吞噬獸", say: "請先填完三百頁申請書！", hp: 46, look: 2, palette: 1, moves: [["紅字退件", { a: 7, j: 1 }], ["無限複製", { a: 4, t: 2 }], ["表格纏繞", { b: 10 }], ["蓋章重擊", { a: 13 }]] },
    traffic: { name: "塞車魔王", say: "前方回堵二十公里，慢慢來。", hp: 58, look: 5, palette: 0, moves: [["慢慢靠近", { w: 1, b: 8 }], ["變換車道", { a: 17 }], ["喇叭轟炸", { a: 5, t: 3 }]] },
    buffet: { name: "吃到飽店長", say: "沒吃完要加收費用喔！", hp: 52, look: 6, palette: 2, moves: [["餐盤飛鏢", { a: 4, t: 4 }], ["限時九十分", { a: 8, j: 1 }], ["續盤", { s: 2, b: 8 }]] },
    // 強敵
    trainer: { name: "健身房推銷員", say: "現在簽約送你三年！", hp: 68, look: 7, palette: 2, elite: true, moves: [["體脂嘲諷", { s: 1, b: 8 }], ["教練課連擊", { a: 4, t: 3 }], ["合約綑綁", { a: 9, j: 1 }], ["三年長約", { a: 15 }]] },
    landlord: { name: "房東大魔神", say: "下個月起租金漲一倍。", hp: 74, look: 9, palette: 1, elite: true, moves: [["半夜敲門", { a: 6, t: 2 }], ["漲租", { s: 2 }], ["押金沒收", { a: 10, j: 1 }], ["漲租重擊", { a: 16 }]] },
    copier: { name: "影印機雙胞胎", say: "我們一模一樣！一模一樣！", hp: 40, look: 15, palette: 3, elite: true, moves: [["雙面列印", { a: 4, t: 2 }], ["卡紙", { a: 6, j: 1 }], ["碳粉升級", { S: 1, b: 5 }]] },
    // 魔王
    boss1: { name: "終極主管", say: "這個週末大家自願來公司吧？", hp: 118, look: 3, palette: 2, boss: true, moves: [["績效面談", { a: 10 }], ["週末召集", { s: 1, b: 10 }], ["責任制連打", { a: 4, t: 3 }], ["深呼吸", { w: 1, b: 10 }], ["責任制重拳", { a: 24 }]] },
    party: { name: "尾牙主持人", say: "全部上台，不准請假！", hp: 86, look: 16, palette: 1, boss: true, moves: [["帶動唱", { S: 1 }], ["麥克風尖叫", { a: 5, t: 2 }], ["抽獎箱砸臉", { a: 13 }], ["敬酒一輪", { a: 6, j: 1 }]] },
    boss2: { name: "期末考教授", say: "這題上課講過，全錯。", hp: 135, look: 8, palette: 3, boss: true, moves: [["隨堂抽考", { a: 6, t: 2, j: 1 }], ["紅筆突刺", { a: 15 }], ["調整配分", { s: 2, b: 12 }], ["翻考卷", { w: 1, j: 2 }], ["當掉重修", { a: 27 }]] },
    dean: { name: "教務主任", say: "全校都給我站好！", hp: 98, look: 17, palette: 2, boss: true, moves: [["朝會訓話", { S: 1, b: 8 }], ["教鞭掃堂", { a: 6, t: 2 }], ["大過一支", { a: 17 }], ["加強輔導", { B: 8, j: 1 }]] },
    boss3: { name: "怪人總裁", say: "英雄？我公司裡不需要這種東西。", hp: 150, look: 10, palette: 1, boss: true, moves: [["併購壓制", { a: 11, b: 8 }], ["裁員光線", { a: 5, t: 4 }], ["董事會決議", { s: 2, j: 1 }], ["財報美化", { w: 1, b: 20 }], ["清倉大拍賣", { a: 28 }]] },
    chair: { name: "董事長夫人", say: "這孩子，不合我們家的格調。", hp: 116, look: 18, palette: 0, boss: true, moves: [["珍珠連彈", { a: 3, t: 5 }], ["使個眼色", { S: 2 }], ["鑽戒巴掌", { a: 17 }], ["叫保全", { B: 12 }], ["支票砸人", { a: 24 }]] },
  };
  // 一場的陣容：[怪人們, 血量倍率]。easy＝每幕前兩站
  const solo = id => [[id], 1];
  const ACTS = [
    { name: "上班族大街", easy: [solo("overtime"), solo("alarm"), [["memo", "memo"], 1]], normal: [solo("forms"), [["memo", "courier"], 1.1], [["memo", "alarm"], .8], [["memo", "memo", "memo"], .95], [["courier", "courier"], 1]], elite: [solo("trainer"), solo("landlord")], boss: [solo("boss1"), [["memo", "party", "memo"], 1]], hp: 1, dmg: 1 },
    { name: "怪人校園", easy: [solo("traffic"), solo("buffet"), [["monitor", "courier"], 1]], normal: [[["forms", "monitor"], .85], [["courier", "memo", "monitor"], .95], [["overtime", "alarm"], .75], [["guard", "monitor"], 1.05], solo("traffic")], elite: [solo("landlord"), [["copier", "copier"], 1], solo("trainer")], boss: [solo("boss2"), [["monitor", "dean", "monitor"], .95]], hp: 1.42, dmg: 1.14 },
    { name: "怪人總部", easy: [[["guard", "guard"], 1], [["buffet", "memo"], .85], [["overtime", "courier"], .85]], normal: [[["traffic", "guard"], .72], [["buffet", "monitor"], .8], [["courier", "guard", "courier"], .85], [["alarm", "overtime", "memo"], .62]], elite: [[["copier", "copier"], 1], [["guard", "landlord"], .8], [["trainer", "monitor"], .85]], boss: [solo("boss3"), [["guard", "chair", "guard"], .85]], hp: 2.05, dmg: 1.25 },
  ];

  // ── 道具 ──
  const RELICS = {
    thermos: { name: "保溫瓶", text: "每場開打：回血 3" }, belt: { name: "護腰", text: "每場開打：擋 10" }, alarm: { name: "鬧鐘", text: "每場第一回合：多抽 2" },
    protein: { name: "蛋白粉", text: "每場開打：力量 +1", tag: "str" }, pedometer: { name: "計步器", text: "每出 3 張牌：擋 4", tag: "cheap" }, snack: { name: "能量棒", text: "每場第一回合：能量 +1" },
    lighter: { name: "打火機", text: "每次加燃燒：再多 1", tag: "burn" }, icepack: { name: "冰敷袋", text: "每次加冰凍：再多 1", tag: "chill" }, fan: { name: "隨身電扇", text: "每多抽 1 張：打 2", tag: "draw" },
    battery: { name: "行動電源", text: "每出 3 張牌：落雷 5", tag: "cheap" }, brick: { name: "紀念磚頭", text: "每次加擋：打 2", tag: "block" },
    socks: { name: "幸運襪", text: "打贏多拿 10 贊助金" }, towel: { name: "厚毛巾", text: "回合結束時沒有擋：擋 6" }, trophy: { name: "舊獎盃", text: "血量上限 +10" },
    matches: { name: "火柴盒", text: "每場開打：全部燃燒 4", tag: "burn" }, remote: { name: "冷氣遙控器", text: "每場開打：全部冰凍 4", tag: "chill" }, gloves: { name: "練習手套", text: "每場第一張攻擊牌打兩次", tag: "bigHit" },
    chalk: { name: "止滑粉", text: "擋歸零時，留住 8 點", tag: "block" }, metronome: { name: "節拍器", text: "每出 10 張牌：能量 +1", tag: "cheap" }, spikes: { name: "釘鞋", text: "每回合第一張攻擊牌：擋 4", tag: "str" },
    whistle: { name: "勝利哨子", text: "每打倒一個怪人：能量 +1，抽 1" }, bandage: { name: "卡通繃帶", text: "每打倒一個怪人：回血 2" }, lamp: { name: "加班檯燈", text: "沒用完的能量留到下回合" },
    calendar: { name: "撕頁日曆", text: "第 6 回合開始：全部打 40" }, bag: { name: "大背包", text: "多帶 2 罐飲料" }, stamps: { name: "集點卡", text: "福利社全部 7 折" }, pillow: { name: "記憶枕", text: "睡覺多回 15 血" },
    vest: { name: "加壓背心", boss: true, text: "每回合能量 +1；怪人的力量也 +1" }, megaphone: { name: "教練大聲公", boss: true, text: "每回合多抽 1 張牌" }, dietitian: { name: "隨隊營養師", boss: true, text: "打贏後：回血 8" },
    stopwatch: { name: "倒數碼表", boss: true, text: "每回合能量 +1；每回合最多出 6 張牌" }, nightshift: { name: "夜班合約", boss: true, text: "每回合能量 +1；休息站不能睡覺" }, blueprint: { name: "特訓藍圖", boss: true, text: "現在隨機強化 4 張牌" },
  };
  const POTIONS = {
    sports: { name: "運動飲料", text: "回血 15" }, spark: { name: "提神飲", text: "能量 +2" }, shake: { name: "蛋白奶昔", text: "擋 15" }, refill: { name: "快充果凍", text: "抽 3" },
    chiliwater: { name: "辣椒水", text: "全部燃燒 7" }, slush: { name: "超大杯冰沙", text: "馬上凍住你瞄準的怪人" }, bulk: { name: "增肌粉", text: "力量 +3" }, espresso: { name: "雙倍濃縮", text: "接下來 2 張攻擊牌打兩次" }, cola: { name: "搖過的可樂", text: "全部打 18" },
  };

  // ── 戰鬥 ──
  function random(b) { b.seed = (b.seed * 1664525 + 1013904223) >>> 0; return b.seed / 4294967296; }
  function shuffle(b, list) { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random(b) * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; }
  function emit(b, type, data = {}) {
    b.ev.push({ type, i: b.aim, ...data, aim: b.aim, foes: b.foes.map(({ hp, block, burn, chill, limit, frozen, str }) => ({ hp, block, burn, chill, limit, frozen, str })),
      hhp: b.hero.hp, hb: b.hero.block, str: b.hero.str + b.hero.tempStr, energy: b.energy, played: b.played, extra: b.extra, counts: [b.draw.length, b.disc.length, b.gone.length] });
  }
  // b.foe 永遠是「現在瞄準的那隻」，所以牌的效果只要寫一次；存檔、複製之後要重新接上
  const wire = b => Object.defineProperty(b, "foe", { configurable: true, enumerable: false, get() { return this.foes[this.aim]; } });
  const won = b => b.foes.every(foe => foe.hp <= 0), over = b => b.hero.hp <= 0 || won(b);
  function aimAt(b, i) { if (b.foes[i]?.hp > 0) b.aim = i; return b.aim === i; }
  const nextFoe = b => { const i = b.foes.findIndex(foe => foe.hp > 0); if (i >= 0) b.aim = i; };
  const has = (b, id) => b.relics.includes(id);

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
      damage(amount, look) {
        if (over(b)) return 0;
        const total = Math.max(0, Math.floor(amount * (b.foe.frozen ? 1.5 : 1))), blocked = Math.min(b.foe.block, total), n = Math.min(b.foe.hp, total - blocked);
        b.foe.block -= blocked; b.foe.hp -= n; b.dealt += n;
        emit(b, "hit", { n: total - blocked, blocked, look, depth, source });
        if (b.foe.hp <= 0) x.down();
        return total;
      },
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
      hit(amount, times = 1) { for (let i = 0; i < times && !over(b); i++) x.damage(amount + b.hero.str + b.hero.tempStr, "punch"); },
      zap(amount, look = "electric") { if (amount > 0) x.damage(amount, look); },
      ignite(times = 1) { const foe = b.foe; for (let i = 0; i < times && foe.burn > 0 && b.foe === foe && !over(b); i++) x.damage(b.foe.burn, "burst"); },
      block(n) {
        if (n <= 0 || over(b)) return;
        b.hero.block += n; emit(b, "block", { n, depth, source });
        fire("blockHit", (y, m) => y.zap(m, "rock")); fire("blockBurn", (y, m) => y.burn(m)); relic("brick", y => y.zap(2, "rock"));
      },
      burn(n, plain) {
        if (n <= 0 || over(b)) return;
        const add = n + (!plain && has(b, "lighter") ? 1 : 0);
        b.foe.burn += add; emit(b, "burn", { n: add, depth, source });
        fire("burnBlock", (y, m) => y.block(m));
      },
      chill(n) {
        if (n <= 0 || over(b)) return;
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
          relic("pedometer", y => y.block(4)); relic("battery", y => y.zap(5, "electric"));
        }
        b.total += 1;
        if (b.total % 10 === 0) relic("metronome", y => y.energy(1));
      },
    };
    return x;
  }

  const intentOf = (b, i = b.aim) => {
    const foe = b.foes[i], moves = FOES[foe.id].moves, [name, move] = moves[foe.at % moves.length], scaled = n => Math.round(n * foe.dmg);
    return { name, each: move.a ? Math.max(0, scaled(move.a) + foe.str) : 0, times: move.a ? move.t || 1 : 0, block: move.b ? scaled(move.b) : 0, str: move.s || 0, junk: move.j || 0, wait: Boolean(move.w), allStr: move.S || 0, allBlock: move.B ? scaled(move.B) : 0 };
  };
  // 這回合全部怪人加起來會打多少
  const incoming = b => b.foes.reduce((sum, foe, i) => { if (foe.hp <= 0 || foe.frozen) return sum; const it = intentOf(b, i); return sum + it.each * it.times; }, 0);

  function start({ deck, relics = [], hp, max, group, act = 1, row = 0, tough = 1, fierce = 1, seed = Math.floor(Math.random() * 4294967296) }) {
    const [ids, share] = group, scale = ACTS[act - 1], extra = ["vest", "stopwatch", "nightshift"].filter(id => relics.includes(id)).length;
    const foes = ids.map((id, slot) => { const foe = FOES[id], life = Math.round(foe.hp * share * tough * scale.hp * (1 + row * .02));
      return { id, hp: life, max: life, block: 0, str: relics.includes("vest") ? 1 : 0, burn: 0, chill: 0, limit: foe.boss ? 12 : foe.small ? 7 : 10, frozen: false, boss: Boolean(foe.boss), at: ids.indexOf(id) === slot ? 0 : slot, dmg: scale.dmg * fierce * [1, .82, .72][ids.length - 1] }; });
    const b = wire({ seed: seed >>> 0, turn: 0, energy: 0, max: 3 + extra, played: 0, attacks: 0, extra: 0, total: 0, dealt: 0, uid: 0, relics: [...relics], powers: {}, ev: [], hero: { hp, max, block: 0, str: 0, tempStr: 0 }, foes, aim: 0, draw: [], hand: [], disc: [], gone: [] });
    b.draw = shuffle(b, deck.map(id => ({ u: ++b.uid, id })));
    const x = api(b);
    if (has(b, "protein")) x.str(1);
    if (has(b, "thermos")) x.heal(3);
    if (has(b, "gloves")) x.power("double", 1);
    if (has(b, "matches")) x.all(() => x.burn(4));
    if (has(b, "remote")) x.all(() => x.chill(4));
    beginTurn(b);
    if (has(b, "belt")) x.block(10);
    return b;
  }
  function beginTurn(b) {
    const saved = has(b, "lamp") ? b.energy : 0;
    b.turn += 1; b.played = 0; b.attacks = 0; b.extra = 0;
    if (!b.powers.keepBlock) b.hero.block = has(b, "chalk") ? Math.min(8, b.hero.block) : 0;
    b.energy = b.max + saved + (b.turn === 1 && has(b, "snack") ? 1 : 0);
    emit(b, "turn");
    const x = api(b);
    x.draw(5 + (has(b, "megaphone") ? 1 : 0) + (b.turn === 1 && has(b, "alarm") ? 2 : 0), true);
    const each = (key, run, once) => { const n = b.powers[key]; if (!n || over(b)) return; if (once) delete b.powers[key]; emit(b, "trigger", { key, depth: 1 }); run(api(b, 1, key), n); };
    each("nextBlock", (y, n) => y.block(n), true); each("turnStr", (y, n) => y.str(n)); each("turnBurn", (y, n) => y.all(() => y.burn(n))); each("turnDraw", (y, n) => y.draw(n));
    if (b.turn === 6 && has(b, "calendar")) { emit(b, "relic", { id: "calendar", depth: 1 }); x.all(() => x.zap(40, "rock")); }
  }
  function lockOf(b, item) {
    const info = card(item.id);
    return info.locked ? "打不出去" : has(b, "stopwatch") && b.played >= 6 ? "這回合出滿 6 張了" : info.cost > b.energy ? "能量不夠" : over(b) ? "結束了" : "";
  }
  function play(b, u) {
    const at = b.hand.findIndex(item => item.u === u);
    if (at < 0 || lockOf(b, b.hand[at])) return false;
    const [item] = b.hand.splice(at, 1), info = card(item.id);
    b.energy -= info.cost; b.played += 1;
    emit(b, "play", { u, id: item.id });
    const x = api(b);
    if (info.type === "attack") { b.attacks += 1; if (b.attacks === 1 && has(b, "spikes")) { emit(b, "relic", { id: "spikes", depth: 1 }); api(b, 1, "spikes").block(4); } }
    info.play(x, info.v);
    if (info.type === "attack" && b.powers.double && !over(b)) {
      b.powers.double -= 1; if (!b.powers.double) delete b.powers.double;
      emit(b, "again", { id: item.id });
      info.play(x, info.v);
    }
    if (info.type === "power" || info.exhaust) { b.gone.push(item); emit(b, "gone", { id: item.id }); } else b.disc.push(item);
    x.after();
    return true;
  }
  function endTurn(b) {
    if (over(b)) return;
    if (!b.hero.block && has(b, "towel")) api(b, 1, "towel").block(6);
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
      api(b, CHAIN_MAX, "burn").damage(foe.burn, "burn");
      if (over(b)) return;
      if (!b.powers.keepBurn && foe.burn > 0) foe.burn -= 1;
    }
    for (let i = 0; i < b.foes.length; i++) {
      const foe = b.foes[i];
      if (foe.hp <= 0) continue;
      b.aim = i; foe.block = 0;
      if (foe.frozen) { foe.frozen = false; emit(b, "thaw"); continue; }
      const intent = intentOf(b);
      emit(b, "foe", { name: intent.name, hits: intent.times });
      for (let t = 0; t < intent.times && b.hero.hp > 0; t++) {
        const blocked = Math.min(b.hero.block, intent.each), n = Math.min(b.hero.hp, intent.each - blocked);
        b.hero.block -= blocked; b.hero.hp -= n;
        emit(b, "foehit", { n: intent.each - blocked, blocked });
      }
      if (b.hero.hp <= 0) { emit(b, "lose"); return; }
      if (intent.block) { foe.block += intent.block; emit(b, "foeblock", { n: intent.block }); }
      if (intent.str) { foe.str += intent.str; emit(b, "foestr", { n: intent.str }); }
      if (intent.allStr || intent.allBlock) b.foes.forEach((one, j) => { if (one.hp <= 0) return; one.str += intent.allStr; one.block += intent.allBlock; emit(b, intent.allStr ? "foestr" : "foeblock", { i: j, n: intent.allStr || intent.allBlock }); });
      if (intent.wait) emit(b, "foewait");
      for (let j = 0; j < intent.junk; j++) { b.disc.push({ u: ++b.uid, id: "sore" }); emit(b, "foejunk"); }
      foe.at += 1;
    }
    if (!aimAt(b, old)) nextFoe(b);
    beginTurn(b);
  }
  function drink(b, id) {
    const x = api(b);
    if (id === "sports") x.heal(15); else if (id === "spark") x.energy(2); else if (id === "shake") x.block(15); else if (id === "refill") x.draw(3);
    else if (id === "chiliwater") x.all(() => x.burn(7)); else if (id === "slush") x.freeze(); else if (id === "bulk") x.str(3); else if (id === "espresso") x.power("double", 2); else if (id === "cola") x.all(() => x.zap(18, "burst")); else return false;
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
      if (b && key[0] === "d") n = Math.floor((base + b.hero.str + b.hero.tempStr) * (b.foe.frozen ? 1.5 : 1));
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
  const starter = school => [...Array(4).fill("shadow_boxing"), ...Array(4).fill("stretch_band"), ...SCHOOLS[school].kit];

  globalThis.HeroMakerEngine = Object.freeze({ SCHOOLS, TYPES, CARDS, COVERS, POWERS, FOES, ACTS, RELICS, POTIONS, HAND_MAX, CARD_IDS: BY_ID, card, canUpgrade, describe, start, play, endTurn, drink, preview, lockOf, intentOf, incoming, aimAt, wire, over, won,
    linked, linksIn, schoolsOf, canFuse, fuseResult, rollCards, starter, copy });
})();
