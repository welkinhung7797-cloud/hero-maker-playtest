(() => {
  "use strict";

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const PARTS = {
    head: { name: "頭部", action: "頭槌", target: "頭部" },
    arms: { name: "雙手", action: "雙拳", target: "雙手" },
    core: { name: "身體", action: "衝撞", target: "身體" },
    butt: { name: "屁股", action: "臀擊", target: "屁股" },
    legs: { name: "雙腳", action: "飛踢", target: "雙腳" }
  };

  const BASE_ELEMENTS = {
    fire: { name: "火", glyph: "火", color: "#ef4a38", light: "#ffb34f", dark: "#9e2725" },
    water: { name: "水", glyph: "水", color: "#2c83d4", light: "#9ce1ff", dark: "#18528e" },
    air: { name: "空氣", glyph: "風", color: "#65cfc5", light: "#d7fff8", dark: "#267d7b" },
    earth: { name: "地", glyph: "地", color: "#9a6840", light: "#dcb477", dark: "#5c3c2a" },
    electric: { name: "電", glyph: "電", color: "#f2d83d", light: "#fff69a", dark: "#7253ad" }
  };

  const EFFECTS = {
    neutral: {
      name: "普通",
      glyph: "—",
      color: "#efb786",
      light: "#ffd5aa",
      dark: "#b96e56"
    },
    ...BASE_ELEMENTS,
    explosion: {
      name: "爆炸",
      glyph: "爆",
      color: "#ff9f1c",
      light: "#ffe55c",
      dark: "#d63c26"
    },
    magma: {
      name: "岩漿",
      glyph: "岩",
      color: "#e44325",
      light: "#ffb13b",
      dark: "#601d22"
    },
    steam: {
      name: "蒸氣",
      glyph: "蒸",
      color: "#d9e2e2",
      light: "#ffffff",
      dark: "#8298a0"
    },
    plasma: {
      name: "電漿",
      glyph: "漿",
      color: "#e549dd",
      light: "#ffb5ff",
      dark: "#612282"
    },
    rain: {
      name: "雨",
      glyph: "雨",
      color: "#4d78c9",
      light: "#a9d7ff",
      dark: "#314f8b"
    },
    mud: {
      name: "泥",
      glyph: "泥",
      color: "#75513d",
      light: "#aa835e",
      dark: "#463126"
    },
    thunder_rain: {
      name: "雷雨",
      glyph: "暴",
      color: "#5166bd",
      light: "#ffe96a",
      dark: "#303473"
    },
    sandstorm: {
      name: "沙暴",
      glyph: "沙",
      color: "#bd9551",
      light: "#f3d899",
      dark: "#705438"
    },
    storm: {
      name: "風暴",
      glyph: "暴",
      color: "#4ebac2",
      light: "#f1ec68",
      dark: "#4a4d92"
    },
    magnetism: {
      name: "磁力",
      glyph: "磁",
      color: "#db4269",
      light: "#78d8e7",
      dark: "#423f83"
    },
    ice: {
      name: "冰",
      glyph: "冰",
      color: "#9de7ff",
      light: "#edfdff",
      dark: "#4e91bc"
    }
  };

  const FUSIONS = {
    "air+fire": "explosion",
    "earth+fire": "magma",
    "fire+water": "steam",
    "electric+fire": "plasma",
    "air+water": "rain",
    "earth+water": "mud",
    "electric+water": "thunder_rain",
    "air+earth": "sandstorm",
    "air+electric": "storm",
    "earth+electric": "magnetism"
  };

  const ALL_PARTS = Object.keys(PARTS);

  const CARDS = [
    {
      id: "chili_menu",
      group: "餐點",
      name: "爆辣辣椒餐",
      cost: 1,
      targets: ALL_PARTS,
      conditionText: "負荷低於 6",
      condition: part => part.strain < 6,
      effect: { power: 2, speed: -1, strain: 1, elements: { fire: 1 }, size: .18 },
      tags: [
        { text: "火 +1", kind: "element" },
        { text: "力量 +2" },
        { text: "速度 -1", kind: "bad" },
        { text: "負荷 +1", kind: "bad" }
      ],
      prompt: "助手，那碗紅色的東西真的可以吃嗎？",
      reaction: "好辣！我感覺這個部位開始冒煙了！",
      accent: "#ef4a38"
    },
    {
      id: "ice_bath",
      group: "恢復",
      name: "冰桶特訓",
      cost: 1,
      targets: ALL_PARTS,
      conditionText: "任意部位",
      effect: { guard: 2, speed: -1, strain: 1, elements: { water: 1 }, elasticity: .12 },
      tags: [
        { text: "水 +1", kind: "element" },
        { text: "防禦 +2" },
        { text: "速度 -1", kind: "bad" }
      ],
      prompt: "這次是喝的，還是要我整個泡進去？",
      reaction: "冷冷冷！至少現在非常清醒！",
      accent: "#2c83d4"
    },
    {
      id: "mud_mask",
      group: "餐點",
      name: "大地泥膜",
      cost: 1,
      targets: ["core", "butt"],
      conditionText: "只能給身體／屁股",
      effect: { guard: 3, speed: -1, strain: 1, elements: { earth: 1 }, size: .28 },
      tags: [
        { text: "地 +1", kind: "element" },
        { text: "防禦 +3" },
        { text: "速度 -1", kind: "bad" }
      ],
      prompt: "等等，這份菜單為什麼裝在水桶裡？",
      reaction: "意外地扎實……但我現在走路有聲音。",
      accent: "#9a6840"
    },
    {
      id: "static_patch",
      group: "裝置",
      name: "靜電貼片",
      cost: 1,
      targets: ALL_PARTS,
      conditionText: "負荷低於 5",
      condition: part => part.strain < 5,
      effect: { speed: 2, guard: -1, strain: 1, elements: { electric: 1 }, length: .12 },
      tags: [
        { text: "電 +1", kind: "element" },
        { text: "速度 +2" },
        { text: "防禦 -1", kind: "bad" }
      ],
      prompt: "你說只是『微微麻』，我不太相信。",
      reaction: "啪！我的頭髮是不是全部站起來了？",
      accent: "#f2d83d"
    },
    {
      id: "cloud_candy",
      group: "餐點",
      name: "雲朵棉花糖",
      cost: 1,
      targets: ALL_PARTS,
      conditionText: "任意部位",
      effect: { speed: 2, power: -1, strain: 1, elements: { air: 1 }, elasticity: .28, length: .18 },
      tags: [
        { text: "空氣 +1", kind: "element" },
        { text: "速度 +2" },
        { text: "力量 -1", kind: "bad" }
      ],
      prompt: "這看起來太可愛了，真的算訓練嗎？",
      reaction: "身體變輕了！也變得有點像氣球。",
      accent: "#65cfc5"
    },
    {
      id: "punch_bag",
      group: "訓練",
      name: "沙包一百拳",
      cost: 2,
      targets: ["arms"],
      conditionText: "雙手負荷不超過 4",
      condition: part => part.strain <= 4,
      effect: { power: 4, guard: 1, strain: 2, size: .62 },
      tags: [
        { text: "力量 +4" },
        { text: "手臂體積 +0.6" },
        { text: "負荷 +2", kind: "bad" }
      ],
      prompt: "一百拳？你負責幫我數，不能偷偷加。",
      reaction: "九十九……一百！雙拳開始有份量了！",
      accent: "#ef4a3f"
    },
    {
      id: "book_helmet",
      group: "訓練",
      name: "頭頂百科全書",
      cost: 1,
      targets: ["head"],
      conditionText: "只能給頭部",
      effect: { power: 2, guard: 2, strain: 1, size: .4, brain: 1 },
      tags: [
        { text: "力量 +2" },
        { text: "防禦 +2" },
        { text: "頭腦 +1" },
        { text: "頭部體積 +0.4" }
      ],
      prompt: "所以知識的重量，是字面上的意思？",
      reaction: "我感覺變聰明了。或者只是頭變重了。",
      accent: "#d98d37"
    },
    {
      id: "frog_jump",
      group: "訓練",
      name: "蛙跳五十趟",
      cost: 2,
      targets: ["legs"],
      conditionText: "雙腳負荷不超過 4",
      condition: part => part.strain <= 4,
      effect: { speed: 4, power: 1, strain: 2, length: .56 },
      tags: [
        { text: "速度 +4" },
        { text: "力量 +1" },
        { text: "腿長 +0.6" },
        { text: "負荷 +2", kind: "bad" }
      ],
      prompt: "助手，你說的『一趟』到底多遠？",
      reaction: "腿好酸……但下一步感覺可以跨過一條街！",
      accent: "#23b7a5"
    },
    {
      id: "hip_thrust",
      group: "訓練",
      name: "英雄臀推",
      cost: 2,
      targets: ["butt"],
      conditionText: "屁股負荷不超過 4",
      condition: part => part.strain <= 4,
      effect: { power: 4, guard: 1, strain: 2, size: .72, length: .18 },
      tags: [
        { text: "力量 +4" },
        { text: "屁股體積 +0.7" },
        { text: "負荷 +2", kind: "bad" }
      ],
      prompt: "這個訓練姿勢一定要讓大家看嗎？",
      reaction: "完成！我覺得後方的存在感大幅提升。",
      accent: "#d15c75"
    },
    {
      id: "protein_tower",
      group: "餐點",
      name: "蛋白粉高塔",
      cost: 2,
      targets: ALL_PARTS,
      conditionText: "部位體積低於 4",
      condition: part => part.size < 4,
      effect: { power: 3, speed: -1, strain: 1, size: .62 },
      tags: [
        { text: "力量 +3" },
        { text: "體積 +0.6" },
        { text: "速度 -1", kind: "bad" }
      ],
      prompt: "這份量是餐點，還是建築材料？",
      reaction: "好撐……但肌肉真的長出來了！",
      accent: "#cf8142"
    },
    {
      id: "hero_yoga",
      group: "恢復",
      name: "英雄瑜伽",
      cost: 1,
      targets: ALL_PARTS,
      conditionText: "該部位負荷至少 1",
      condition: part => part.strain >= 1,
      effect: { speed: 2, guard: -1, strain: -2, elasticity: .55 },
      tags: [
        { text: "速度 +2" },
        { text: "負荷 -2" },
        { text: "防禦 -1", kind: "bad" }
      ],
      prompt: "這次真的只是伸展，沒有陷阱吧？",
      reaction: "呼——舒服多了。只是身體好像更軟。",
      accent: "#65cfc5"
    },
    {
      id: "rest_snack",
      group: "恢復",
      name: "偷懶點心",
      cost: 0,
      targets: ALL_PARTS,
      conditionText: "該部位負荷至少 2",
      condition: part => part.strain >= 2,
      effect: { power: -1, strain: -2 },
      tags: [
        { text: "消耗 0" },
        { text: "負荷 -2" },
        { text: "力量 -1", kind: "bad" }
      ],
      prompt: "終於有一張正常的休息菜單了！",
      reaction: "我休息好了。力量少一點也值得。",
      accent: "#8bbf7c"
    },
    {
      id: "weighted_suit",
      group: "裝置",
      name: "超重訓練服",
      cost: 3,
      targets: ["arms", "core", "legs"],
      conditionText: "手／身／腳，負荷低於 4",
      condition: part => part.strain < 4,
      effect: { power: 4, guard: 3, speed: -3, strain: 2, size: .45 },
      tags: [
        { text: "力量 +4" },
        { text: "防禦 +3" },
        { text: "速度 -3", kind: "bad" },
        { text: "負荷 +2", kind: "bad" }
      ],
      prompt: "助手，這件衣服比我本人還重！",
      reaction: "每一步都很痛苦……但現在很難把我推倒。",
      accent: "#4e596f"
    },
    {
      id: "rocket_shoes",
      group: "裝置",
      name: "不穩定火箭鞋",
      cost: 3,
      targets: ["legs"],
      conditionText: "雙腳負荷不超過 2",
      condition: part => part.strain <= 2,
      effect: { speed: 5, guard: -2, strain: 3, length: .4, elements: { fire: 1, electric: 1 } },
      tags: [
        { text: "火＋電", kind: "element" },
        { text: "速度 +5" },
        { text: "防禦 -2", kind: "bad" },
        { text: "負荷 +3", kind: "bad" }
      ],
      prompt: "為什麼鞋底正在倒數？",
      reaction: "起飛啦——助手，煞車在哪裡？",
      accent: "#f07d37"
    },
    {
      id: "frozen_pepper",
      group: "餐點",
      name: "冷凍辣椒",
      cost: 2,
      targets: ["head", "arms"],
      conditionText: "只能給頭部／雙手",
      effect: { power: 3, guard: 1, strain: 2, elements: { fire: 1, water: 1 }, size: .25 },
      tags: [
        { text: "火＋水", kind: "element" },
        { text: "力量 +3" },
        { text: "負荷 +2", kind: "bad" }
      ],
      prompt: "它同時很冰又很辣，這合理嗎？",
      reaction: "我的嘴在冒蒸氣！部位也是！",
      accent: "#8d83d5"
    },
    {
      id: "rain_dance",
      group: "訓練",
      name: "暴雨熱身操",
      cost: 2,
      targets: ["core", "legs"],
      conditionText: "只能給身體／雙腳",
      effect: { speed: 3, guard: 1, strain: 1, elements: { water: 1, air: 1 }, length: .25 },
      tags: [
        { text: "水＋空氣", kind: "element" },
        { text: "速度 +3" },
        { text: "防禦 +1" }
      ],
      prompt: "為什麼室內熱身需要帶雨傘？",
      reaction: "雨跟著我一起動！地板也開始滑了。",
      accent: "#4e9fc8"
    },
    {
      id: "thunder_shower",
      group: "裝置",
      name: "雷電淋浴",
      cost: 3,
      targets: ALL_PARTS,
      conditionText: "該部位必須已有水",
      condition: part => part.elements.water >= 1,
      effect: { power: 4, speed: 2, strain: 3, elements: { electric: 1 } },
      tags: [
        { text: "電 +1", kind: "element" },
        { text: "力量 +4" },
        { text: "速度 +2" },
        { text: "負荷 +3", kind: "bad" }
      ],
      prompt: "水裡接電？助手，你有看過安全手冊嗎？",
      reaction: "雷雨成形！我現在連自己都不敢碰。",
      accent: "#7073cb"
    },
    {
      id: "stone_skin",
      group: "訓練",
      name: "石膚拍打",
      cost: 2,
      targets: ALL_PARTS,
      conditionText: "任意部位",
      effect: { guard: 4, speed: -2, strain: 2, elements: { earth: 1 }, size: .3 },
      tags: [
        { text: "地 +1", kind: "element" },
        { text: "防禦 +4" },
        { text: "速度 -2", kind: "bad" }
      ],
      prompt: "你要拿石板拍我？至少先說拍幾下。",
      reaction: "硬是硬了，但轉身需要一點時間。",
      accent: "#81725e"
    },
    {
      id: "vacuum_drill",
      group: "訓練",
      name: "真空閉氣",
      cost: 2,
      targets: ["head", "core"],
      conditionText: "需已有空氣屬性",
      condition: part => part.elements.air >= 1,
      effect: { speed: 3, power: 2, guard: -2, strain: 2, elements: { air: 1 }, length: .3 },
      tags: [
        { text: "空氣 +1", kind: "element" },
        { text: "速度 +3" },
        { text: "防禦 -2", kind: "bad" }
      ],
      prompt: "閉氣訓練為什麼需要真空機？",
      reaction: "我聽不見自己的必殺技名稱了！",
      accent: "#6ca6a8"
    },
    {
      id: "magma_core",
      group: "餐點",
      name: "火山岩便當",
      cost: 2,
      targets: ["core", "butt"],
      conditionText: "需已有火屬性",
      condition: part => part.elements.fire >= 1,
      effect: { power: 4, guard: 2, speed: -2, strain: 2, elements: { earth: 1 }, size: .5 },
      tags: [
        { text: "地 +1", kind: "element" },
        { text: "力量 +4" },
        { text: "速度 -2", kind: "bad" }
      ],
      prompt: "便當盒融化了，這真的還能吃嗎？",
      reaction: "岩漿成形！衣服好像有一點危險。",
      accent: "#d7502c"
    },
    {
      id: "deep_freeze",
      group: "裝置",
      name: "急凍壓縮器",
      cost: 2,
      targets: ALL_PARTS,
      conditionText: "需已有水屬性",
      condition: part => part.elements.water >= 1,
      effect: { guard: 5, speed: -2, strain: 2, forcedEffect: "ice", size: .18 },
      tags: [
        { text: "水 → 冰", kind: "element" },
        { text: "防禦 +5" },
        { text: "速度 -2", kind: "bad" }
      ],
      prompt: "壓縮器上面寫著『不要對準人體』。",
      reaction: "結冰了！現在每個動作都會發出喀啦聲。",
      accent: "#9de7ff"
    },
    {
      id: "explosive_burpee",
      group: "訓練",
      name: "爆炸波比跳",
      cost: 3,
      targets: ["core", "legs"],
      conditionText: "身體／雙腳負荷低於 4",
      condition: part => part.strain < 4,
      effect: { power: 5, speed: 2, guard: -2, strain: 3, elements: { fire: 1, air: 1 }, size: .32, length: .24 },
      tags: [
        { text: "火＋空氣", kind: "element" },
        { text: "力量 +5" },
        { text: "防禦 -2", kind: "bad" },
        { text: "負荷 +3", kind: "bad" }
      ],
      prompt: "普通波比跳不夠嗎？為什麼地板有炸藥？",
      reaction: "砰！我完成一趟，訓練室少了一面牆。",
      accent: "#f17d31"
    },
    {
      id: "crystal_helmet",
      group: "裝置",
      name: "結晶安全帽",
      cost: 2,
      targets: ["head"],
      conditionText: "只能給頭部",
      effect: { guard: 5, speed: -2, strain: 2, elements: { earth: 2 }, size: .35 },
      tags: [
        { text: "地 +2", kind: "element" },
        { text: "防禦 +5" },
        { text: "速度 -2", kind: "bad" }
      ],
      prompt: "它很漂亮，但為什麼比我的頭還大？",
      reaction: "頭部超硬！脖子也快撐不住了。",
      accent: "#9571c9"
    },
    {
      id: "bubble_gloves",
      group: "裝置",
      name: "泡泡拳套",
      cost: 2,
      targets: ["arms"],
      conditionText: "只能給雙手",
      effect: { speed: 2, guard: 2, power: -1, strain: 1, elements: { water: 1, air: 1 }, elasticity: .5, size: .25 },
      tags: [
        { text: "水＋空氣", kind: "element" },
        { text: "速度 +2" },
        { text: "力量 -1", kind: "bad" }
      ],
      prompt: "這副拳套看起來只適合生日派對。",
      reaction: "拳頭會反彈！敵人最好不要笑。",
      accent: "#69c5d8"
    }
  ];

  // 2026-12-01 補的十二張牌：六張餐點、六張訓練。unlock＝事務所等級到幾級才會進牌組（0＝一開始就有）
  const strained = limit => part => part.strain <= limit;
  CARDS.push(
    { id: "bento_tower", group: "餐點", name: "巨無霸便當塔", cost: 2, targets: ["core"], conditionText: "只能給身體", unlock: 0,
      effect: { guard: 4, power: 1, speed: -2, strain: 1, size: .7 },
      tags: [{ text: "防禦 +4" }, { text: "身體體積 +0.7" }, { text: "速度 -2", kind: "bad" }],
      prompt: "這個便當比我的頭還高，你確定是一人份？", reaction: "吃完了……我現在是一面會走路的牆。", accent: "#e99a3d" },
    { id: "noodle_challenge", group: "餐點", name: "大胃王拉麵", cost: 1, targets: ["core", "butt"], conditionText: "身體或屁股", unlock: 0,
      effect: { guard: 2, speed: -1, size: .45, elements: { water: 1 } },
      tags: [{ text: "水 +1", kind: "element" }, { text: "防禦 +2" }, { text: "速度 -1", kind: "bad" }],
      prompt: "湯也要喝完嗎？那個碗可以拿來洗澡耶。", reaction: "嗝。湯好像直接變成我的一部分了。", accent: "#2c83d4" },
    { id: "ghost_pepper_wings", group: "餐點", name: "地獄辣雞翅", cost: 2, targets: ["arms", "head"], conditionText: "雙手或頭部", unlock: 1,
      effect: { power: 4, guard: -1, strain: 2, size: .3, elements: { fire: 2 } },
      tags: [{ text: "火 +2", kind: "element" }, { text: "力量 +4" }, { text: "防禦 -1", kind: "bad" }, { text: "負荷 +2", kind: "bad" }],
      prompt: "包裝上為什麼畫了三個骷髏頭？", reaction: "嗚啊啊啊！辣到可以拿來打人了！", accent: "#ef4a38" },
    { id: "thunder_soda", group: "餐點", name: "雷電汽水", cost: 1, targets: ALL_PARTS, conditionText: "任意部位", unlock: 1,
      effect: { speed: 3, guard: -1, elasticity: .2, elements: { electric: 1 } },
      tags: [{ text: "電 +1", kind: "element" }, { text: "速度 +3" }, { text: "防禦 -1", kind: "bad" }],
      prompt: "這罐在發光，而且會自己震動。", reaction: "氣泡在我身體裡放電！停不下來！", accent: "#f2d83d" },
    { id: "mochi_mountain", group: "餐點", name: "麻糬山", cost: 1, targets: ["butt", "legs"], conditionText: "屁股或雙腳", unlock: 3,
      effect: { guard: 3, speed: -1, elasticity: .5, size: .35 },
      tags: [{ text: "防禦 +3" }, { text: "彈性 +0.5" }, { text: "速度 -1", kind: "bad" }],
      prompt: "它黏在盤子上拿不起來，這算食物嗎？", reaction: "我變得又軟又彈，被打好像不太會痛了。", accent: "#e8c47b" },
    { id: "meteor_steak", group: "餐點", name: "隕石牛排", cost: 3, targets: ALL_PARTS, conditionText: "負荷不超過 3", unlock: 3, condition: strained(3),
      effect: { power: 6, guard: 2, speed: -2, strain: 2, size: .6, elements: { earth: 1, fire: 1 } },
      tags: [{ text: "地 + 火", kind: "element" }, { text: "力量 +6" }, { text: "防禦 +2" }, { text: "速度 -2", kind: "bad" }, { text: "負荷 +2", kind: "bad" }],
      prompt: "這塊肉是從天上掉下來的？還在冒煙耶。", reaction: "咬不動……吞下去了。我感覺得到地心引力變強。", accent: "#9a6840" },
    { id: "truck_pull", group: "訓練", name: "徒手拖卡車", cost: 2, targets: ["legs", "core"], conditionText: "負荷不超過 4", unlock: 0, condition: strained(4),
      effect: { power: 3, guard: 2, strain: 2, size: .5 },
      tags: [{ text: "力量 +3" }, { text: "防禦 +2" }, { text: "體積 +0.5" }, { text: "負荷 +2", kind: "bad" }],
      prompt: "司機先生有沒有放手煞車？助手你去確認一下。", reaction: "動了！雖然只有三公分，但它動了！", accent: "#ef4a3f" },
    { id: "headstand_pushup", group: "訓練", name: "倒立伏地挺身", cost: 2, targets: ["arms"], conditionText: "雙手負荷不超過 4", unlock: 0, condition: strained(4),
      effect: { power: 3, speed: 1, strain: 2, length: .45, size: .3 },
      tags: [{ text: "力量 +3" }, { text: "速度 +1" }, { text: "臂長 +0.5" }, { text: "負荷 +2", kind: "bad" }],
      prompt: "血都衝到頭上了，這樣練的到底是哪裡？", reaction: "手好像被拉長了。現在可以直接摸到天花板。", accent: "#ef4a3f" },
    { id: "wall_headbutt", group: "訓練", name: "鐵頭功撞牆", cost: 2, targets: ["head"], conditionText: "頭部負荷不超過 3", unlock: 1, condition: strained(3),
      effect: { power: 5, guard: 2, strain: 3, size: .65 },
      tags: [{ text: "力量 +5" }, { text: "防禦 +2" }, { text: "頭部體積 +0.7" }, { text: "負荷 +3", kind: "bad" }],
      prompt: "那面牆有做錯什麼事嗎？", reaction: "牆裂了，我的頭腫了。應該算我贏。", accent: "#d98d37" },
    { id: "sprint_ladder", group: "訓練", name: "百階衝刺", cost: 1, targets: ["legs"], conditionText: "只能給雙腳", unlock: 1,
      effect: { speed: 3, strain: 1, length: .4 },
      tags: [{ text: "速度 +3" }, { text: "腿長 +0.4" }, { text: "負荷 +1", kind: "bad" }],
      prompt: "一百階而已？喔，是來回一百趟。", reaction: "腿在抖，但是變長了，一步可以跨三階。", accent: "#23b7a5" },
    { id: "butt_bounce", group: "訓練", name: "彈力球臀跳", cost: 1, targets: ["butt"], conditionText: "只能給屁股", unlock: 3,
      effect: { speed: 2, power: 2, strain: 1, elasticity: .6, length: .3 },
      tags: [{ text: "速度 +2" }, { text: "力量 +2" }, { text: "彈性 +0.6" }, { text: "負荷 +1", kind: "bad" }],
      prompt: "坐在球上彈就好了嗎？這個我可以。", reaction: "彈太高撞到燈了。屁股現在自己會回彈。", accent: "#23b7a5" },
    { id: "hero_landing", group: "訓練", name: "英雄落地一千次", cost: 3, targets: ["core", "legs"], conditionText: "負荷不超過 3", unlock: 3, condition: strained(3),
      effect: { power: 4, guard: 4, strain: 3, size: .55 },
      tags: [{ text: "力量 +4" }, { text: "防禦 +4" }, { text: "體積 +0.6" }, { text: "負荷 +3", kind: "bad" }],
      prompt: "單膝落地真的對膝蓋很不好，你知道嗎？", reaction: "第一千次！地板凹下去了，我沒有。", accent: "#2b78bd" }
  );

  // 2026-12-01 第二批二十四張，補到六十張。四種牌各六張，屬性與部位刻意分散，讓每種髮型、超能、路線都有牌可以推。
  const quick = (id, group, name, cost, targets, conditionText, unlock, effect, tags, prompt, reaction, accent, condition) =>
    ({ id, group, name, cost, targets, conditionText, unlock, effect, tags, prompt, reaction, accent, ...(condition ? { condition } : {}) });
  const good = text => ({ text }), bad = text => ({ text, kind: "bad" }), elem = text => ({ text, kind: "element" });
  CARDS.push(
    quick("lava_hotpot", "餐點", "岩漿麻辣鍋", 2, ["core", "head"], "身體或頭部", 2, { power: 3, guard: 1, strain: 1, size: .35, elements: { fire: 1, earth: 1 } },
      [elem("火 + 地"), good("力量 +3"), bad("負荷 +1")], "鍋底在冒泡，而且那個泡泡是石頭。", "從喉嚨一路燙到腳底，我覺得我會噴火。", "#ef4a38"),
    quick("snow_cone_tower", "餐點", "三層剉冰塔", 1, ALL_PARTS, "任意部位", 2, { guard: 2, speed: 1, size: .2, elements: { water: 1, air: 1 } },
      [elem("水 + 空氣"), good("防禦 +2"), good("速度 +1")], "三層？最上面那層已經比我高了。", "頭好痛！可是身體變得好冰好硬。", "#9ce1ff"),
    quick("storm_ramune", "餐點", "暴風彈珠汽水", 1, ["legs", "arms"], "雙腳或雙手", 4, { speed: 3, elasticity: .3, elements: { air: 1, electric: 1 } },
      [elem("空氣 + 電"), good("速度 +3"), good("彈性 +0.3")], "彈珠卡住了，你幫我按一下……哇啊！", "氣一衝上來，我整個人差點飛出去。", "#65cfc5"),
    quick("iron_spinach", "餐點", "鐵罐菠菜", 1, ["arms"], "只能給雙手", 2, { power: 3, size: .4 },
      [good("力量 +3"), good("手臂體積 +0.4")], "罐頭要怎麼開？直接捏爆嗎？", "手臂自己鼓起來了，這罐有問題。", "#5f9c3a"),
    quick("midnight_ramen", "餐點", "宵夜豚骨拉麵", 1, ["core", "butt"], "身體或屁股", 4, { guard: 3, speed: -1, size: .5 },
      [good("防禦 +3"), good("體積 +0.5"), bad("速度 -1")], "都半夜了還吃這個，明天會後悔吧。", "不後悔。我現在很圓，但很滿足。", "#e99a3d"),
    quick("rainbow_jelly", "餐點", "彩虹果凍山", 1, ALL_PARTS, "任意部位", 5, { elasticity: .7, length: .25, guard: 1 },
      [good("彈性 +0.7"), good("長度 +0.3"), good("防禦 +1")], "它一直在抖，而且好像在看我。", "吞下去之後，換我一直在抖了。", "#c77dff"),
    quick("tire_flip", "訓練", "翻卡車輪胎", 2, ["arms", "core"], "負荷不超過 4", 2, { power: 4, guard: 1, strain: 2, size: .45 },
      [good("力量 +4"), good("體積 +0.5"), bad("負荷 +2")], "這個輪胎比我還重，你確定是用翻的？", "翻過去了！然後它滾回來壓到我。", "#ef4a3f", strained(4)),
    quick("rope_climb", "訓練", "百米爬繩", 2, ["arms"], "雙手負荷不超過 4", 2, { power: 2, speed: 2, strain: 2, length: .6 },
      [good("力量 +2"), good("速度 +2"), good("臂長 +0.6"), bad("負荷 +2")], "上面有什麼？為什麼一定要爬上去？", "爬到頂了，手好像被拉長了兩倍。", "#23b7a5", strained(4)),
    quick("balance_log", "訓練", "獨木樁金雞獨立", 1, ["legs", "butt"], "雙腳或屁股", 2, { guard: 2, speed: 1, strain: 1, length: .3 },
      [good("防禦 +2"), good("速度 +1"), bad("負荷 +1")], "站多久？站到你說好為止？", "腳在抖，但我一步都沒掉下來。", "#2b78bd"),
    quick("shadow_boxing", "訓練", "對空千拳", 1, ["arms"], "只能給雙手", 4, { speed: 3, power: 1, strain: 1, elasticity: .25 },
      [good("速度 +3"), good("力量 +1"), bad("負荷 +1")], "對空氣打一千拳，空氣會痛嗎？", "拳頭快到我自己都看不見了。", "#23b7a5"),
    quick("neck_bridge", "訓練", "鐵頸拱橋", 2, ["head"], "頭部負荷不超過 3", 4, { guard: 4, power: 2, strain: 2, size: .4, length: .2 },
      [good("防禦 +4"), good("力量 +2"), bad("負荷 +2")], "用頭撐住全身？助手你先示範。", "脖子變得跟柱子一樣粗了。", "#d98d37", strained(3)),
    quick("mountain_sprint", "訓練", "負重登山衝刺", 3, ["legs", "core"], "負荷不超過 3", 5, { speed: 4, power: 3, guard: 2, strain: 3, length: .45 },
      [good("速度 +4"), good("力量 +3"), good("防禦 +2"), bad("負荷 +3")], "背著冰箱跑上山，冰箱裡有飲料嗎？", "到山頂了。冰箱是空的。我恨你。", "#2b78bd", strained(3)),
    quick("spring_boots", "裝置", "彈簧靴", 1, ["legs"], "只能給雙腳", 2, { speed: 3, elasticity: .6, strain: 1 },
      [good("速度 +3"), good("彈性 +0.6"), bad("負荷 +1")], "穿上去之後我停不下來耶。", "跳太高，剛剛看到隔壁鄰居在曬衣服。", "#65cfc5"),
    quick("magnet_gauntlet", "裝置", "磁力拳套", 2, ["arms"], "只能給雙手", 2, { power: 3, guard: 2, strain: 1, elements: { electric: 1, earth: 1 } },
      [elem("電 + 地"), good("力量 +3"), good("防禦 +2"), bad("負荷 +1")], "它一直吸住旁邊的鐵櫃，拔不開。", "連鐵櫃一起揮出去了，威力不錯。", "#7253ad"),
    quick("jet_backpack", "裝置", "噴射背包", 2, ["core", "butt"], "身體或屁股", 4, { speed: 4, guard: -1, strain: 2, elements: { fire: 1, air: 1 } },
      [elem("火 + 空氣"), good("速度 +4"), bad("防禦 -1"), bad("負荷 +2")], "開關只有『開』，沒有『關』？", "飛起來了！要怎麼下去？助手？", "#ff7a24"),
    quick("frost_visor", "裝置", "冰霜護目鏡", 1, ["head"], "只能給頭部", 4, { guard: 3, speed: 1, elements: { water: 1, air: 1 } },
      [elem("水 + 空氣"), good("防禦 +3"), good("速度 +1")], "戴上去什麼都是藍色的。", "頭腦冷靜下來了，冷靜到結霜。", "#9ce1ff"),
    quick("thunder_belt", "裝置", "雷電腰帶", 2, ["core"], "只能給身體", 5, { power: 3, speed: 2, strain: 2, elements: { electric: 2 } },
      [elem("電 +2"), good("力量 +3"), good("速度 +2"), bad("負荷 +2")], "扣上去就一直放電，我不敢摸自己。", "現在我走到哪，哪裡的燈就會亮。", "#f2d83d"),
    quick("stone_shoulders", "裝置", "岩石肩甲", 2, ["arms", "core"], "雙手或身體", 5, { guard: 5, speed: -2, strain: 1, size: .4, elements: { earth: 2 } },
      [elem("地 +2"), good("防禦 +5"), bad("速度 -2"), bad("負荷 +1")], "這是肩甲還是兩塊墓碑？", "重到抬不起手，但誰打我誰手痛。", "#9a6840"),
    quick("hot_spring", "恢復", "英雄溫泉", 1, ALL_PARTS, "該部位負荷至少 1", 2, { strain: -2, guard: 1, elements: { water: 1 } },
      [elem("水 +1"), good("負荷 -2"), good("防禦 +1")], "可以泡多久？泡到皮皺掉為止嗎？", "活過來了。可以再練三天。", "#2c83d4", part => part.strain >= 1),
    quick("deep_massage", "恢復", "鐵肘按摩", 1, ALL_PARTS, "該部位負荷至少 2", 2, { strain: -3, power: 1 },
      [good("負荷 -3"), good("力量 +1")], "師傅的手肘比我的拳頭還硬。", "痛到叫出來，但負荷真的不見了。", "#23b7a5", part => part.strain >= 2),
    quick("nap_pod", "恢復", "膠囊午睡", 1, ["head"], "只能給頭部", 4, { strain: -2, speed: 1 },
      [good("負荷 -2"), good("速度 +1")], "只睡二十分鐘？鬧鐘我自己設喔。", "睡得太好，差點忘記自己是英雄。", "#7d8cc4"),
    quick("stretch_band", "恢復", "彈力帶伸展", 1, ["arms", "legs"], "雙手或雙腳", 4, { strain: -1, length: .4, elasticity: .4 },
      [good("負荷 -1"), good("長度 +0.4"), good("彈性 +0.4")], "這條帶子彈回來打到我臉了。", "筋拉開了，手腳都變長一截。", "#65cfc5"),
    quick("herbal_tea", "恢復", "二十四味涼茶", 1, ALL_PARTS, "任意部位", 5, { strain: -2, guard: 2, speed: -1 },
      [good("負荷 -2"), good("防禦 +2"), bad("速度 -1")], "好苦！這個真的不是在懲罰我？", "苦到清醒，身體卻不累了。", "#5f9c3a"),
    quick("sauna_duel", "恢復", "三溫暖耐力賽", 2, ALL_PARTS, "該部位負荷至少 1", 5, { strain: -2, power: 2, guard: 2, elements: { fire: 1, water: 1 } },
      [elem("火 + 水"), good("負荷 -2"), good("力量 +2"), good("防禦 +2")], "隔壁那位大叔已經坐了兩小時。", "我贏了大叔。雖然是被抬出來的。", "#ef4a38", part => part.strain >= 1)
  );

  // 2026-12-06 研究牌（業主「天才路線要跟智商有關」）：都只長頭腦，身體幾乎不長，要刻意放棄練身體才走得到天才那條路
  CARDS.push(
    quick("all_night_thesis", "訓練", "通宵寫論文", 1, ["head"], "只能給頭部", 0, { brain: 3, speed: -1, strain: 1 },
      [good("頭腦 +3"), bad("速度 -1"), bad("負荷 +1")], "論文明天早上要交，現在才寫摘要。", "天亮了。寫完了。我看得懂宇宙了。", "#7d8cc4"),
    quick("brain_fish_soup", "餐點", "補腦鮮魚湯", 1, ["head"], "只能給頭部", 0, { brain: 2, guard: 1 },
      [good("頭腦 +2"), good("防禦 +1")], "魚頭在看我。牠是不是比我聰明？", "喝完覺得自己可以背出圓周率後一百位。", "#4d78c9"),
    quick("garage_workshop", "裝置", "車庫焊接實驗", 2, ["head", "arms"], "頭部或雙手", 1, { brain: 2, power: 1, strain: 1 },
      [good("頭腦 +2"), good("力量 +1"), bad("負荷 +1")], "這台機器原本是吸塵器，現在會飛。", "焊好了！雖然眉毛燒掉一半。", "#8e98a8"),
    quick("speed_chess", "恢復", "百局快棋", 1, ["head"], "頭部負荷至少 1", 2, { brain: 2, strain: -2 },
      [good("頭腦 +2"), good("負荷 -2")], "對手是一位九十歲的阿伯，他在笑。", "輸了九十九局，最後一局贏了。腦袋好清楚。", "#5f9c3a", part => part.strain >= 1)
  );

  const CARD_RULES = {
    chili_menu: { training: 13, risk: 7, recipeRole: "前菜" },
    ice_bath: { training: 12, risk: 7, recipeRole: "前菜" },
    mud_mask: { training: 17, risk: 7, recipeRole: "前菜" },
    static_patch: {
      training: 12,
      risk: 7,
      recipeRole: "前菜",
      spiritShout: { text: "精神喊話：本回合獲得 1 點能量", energy: 1 }
    },
    cloud_candy: {
      training: 15,
      risk: 7,
      recipeRole: "前菜",
      spiritShout: { text: "精神喊話：抽 1 張牌", draw: 1 }
    },
    punch_bag: { training: 21, risk: 10, recipeRole: "主菜" },
    book_helmet: {
      training: 16,
      risk: 5,
      recipeRole: "主菜",
      spiritShout: { text: "精神喊話：抽 1 張牌", draw: 1 }
    },
    frog_jump: { training: 20, risk: 10, recipeRole: "主菜" },
    hip_thrust: { training: 23, risk: 10, recipeRole: "主菜" },
    bento_tower: { training: 22, risk: 9, recipeRole: "主菜" },
    noodle_challenge: { training: 14, risk: 6, recipeRole: "前菜" },
    ghost_pepper_wings: { training: 24, risk: 13, recipeRole: "主菜" },
    thunder_soda: { training: 14, risk: 8, recipeRole: "前菜" },
    mochi_mountain: { training: 13, risk: 4, recipeRole: "配菜" },
    meteor_steak: { training: 32, risk: 16, recipeRole: "收尾" },
    truck_pull: { training: 22, risk: 11, recipeRole: "主菜" },
    headstand_pushup: { training: 21, risk: 10, recipeRole: "主菜" },
    wall_headbutt: { training: 27, risk: 15, recipeRole: "收尾" },
    sprint_ladder: { training: 15, risk: 6, recipeRole: "前菜" },
    butt_bounce: { training: 18, risk: 7, recipeRole: "主菜" },
    hero_landing: { training: 34, risk: 17, recipeRole: "收尾" },
    lava_hotpot: { training: 24, risk: 11, recipeRole: "主菜" },
    snow_cone_tower: { training: 14, risk: 5, recipeRole: "前菜" },
    storm_ramune: { training: 15, risk: 7, recipeRole: "前菜" },
    iron_spinach: { training: 16, risk: 6, recipeRole: "前菜" },
    midnight_ramen: { training: 17, risk: 6, recipeRole: "配菜" },
    rainbow_jelly: { training: 14, risk: 4, recipeRole: "配菜" },
    tire_flip: { training: 23, risk: 11, recipeRole: "主菜" },
    rope_climb: { training: 22, risk: 10, recipeRole: "主菜" },
    balance_log: { training: 15, risk: 5, recipeRole: "配菜" },
    shadow_boxing: { training: 16, risk: 6, recipeRole: "前菜" },
    neck_bridge: { training: 25, risk: 13, recipeRole: "主菜" },
    mountain_sprint: { training: 35, risk: 18, recipeRole: "收尾" },
    spring_boots: { training: 17, risk: 8, recipeRole: "前菜" },
    magnet_gauntlet: { training: 24, risk: 11, recipeRole: "主菜" },
    jet_backpack: { training: 28, risk: 17, recipeRole: "收尾" },
    frost_visor: { training: 16, risk: 5, recipeRole: "配菜" },
    thunder_belt: { training: 26, risk: 13, recipeRole: "收尾" },
    stone_shoulders: { training: 24, risk: 9, recipeRole: "主菜" },
    hot_spring: { training: 8, risk: 2, recipeRole: "配菜", spiritShout: { text: "精神喊話：恢復 3 點精神", spirit: 3 } },
    deep_massage: { training: 6, risk: 2, recipeRole: "配菜" },
    nap_pod: { training: 4, risk: 1, recipeRole: "配菜", spiritShout: { text: "精神喊話：恢復 4 點精神", spirit: 4 } },
    stretch_band: { training: 10, risk: 2, recipeRole: "前菜" },
    herbal_tea: { training: 6, risk: 2, recipeRole: "配菜", spiritShout: { text: "精神喊話：恢復 2 點精神", spirit: 2 } },
    sauna_duel: { training: 18, risk: 8, recipeRole: "主菜" },
    all_night_thesis: { training: 18, risk: 6, recipeRole: "主菜" },
    brain_fish_soup: { training: 13, risk: 4, recipeRole: "前菜" },
    garage_workshop: { training: 22, risk: 10, recipeRole: "收尾" },
    speed_chess: { training: 8, risk: 2, recipeRole: "配菜", spiritShout: { text: "精神喊話：抽 1 張牌", draw: 1 } },
    protein_tower: { training: 15, risk: 7, recipeRole: "主菜" },
    hero_yoga: {
      training: 11,
      risk: 2,
      recipeRole: "配菜",
      spiritShout: { text: "精神喊話：恢復 3 點精神", spirit: 3 }
    },
    rest_snack: {
      training: 0,
      risk: 2,
      recipeRole: "配菜",
      spiritShout: { text: "精神喊話：恢復 4 點精神", spirit: 4 }
    },
    weighted_suit: { training: 25, risk: 16, recipeRole: "主菜" },
    rocket_shoes: { training: 29, risk: 19, recipeRole: "收尾" },
    frozen_pepper: { training: 24, risk: 10, recipeRole: "收尾" },
    rain_dance: { training: 24, risk: 5, recipeRole: "主菜" },
    thunder_shower: { training: 23, risk: 15, recipeRole: "收尾" },
    stone_skin: { training: 20, risk: 14, recipeRole: "主菜" },
    vacuum_drill: { training: 23, risk: 14, recipeRole: "主菜" },
    magma_core: { training: 28, risk: 14, recipeRole: "收尾" },
    deep_freeze: { training: 25, risk: 14, recipeRole: "收尾" },
    explosive_burpee: { training: 36, risk: 19, recipeRole: "收尾" },
    crystal_helmet: { training: 28, risk: 14, recipeRole: "收尾" },
    bubble_gloves: {
      training: 29,
      risk: 7,
      recipeRole: "配菜",
      spiritShout: { text: "精神喊話：抽 1 張牌", draw: 1 }
    }
  };

  CARDS.forEach(card => {
    Object.assign(card, CARD_RULES[card.id] || {
      training: 0,
      risk: 0,
      recipeRole: "配菜"
    });
  });

  const CARD_BY_ID = Object.fromEntries(CARDS.map(card => [card.id, card]));
  const MAX_SPIRIT = 30;

  function createFreshParts() {
    return Object.fromEntries(ALL_PARTS.map(partId => [
      partId,
      {
        size: 0,
        length: 0,
        elasticity: 0,
        power: 0,
        speed: 0,
        guard: 0,
        strain: 0,
        elements: Object.fromEntries(Object.keys(BASE_ELEMENTS).map(element => [element, 0])),
        elementOrder: [],
        forcedEffect: null,
        fat: 0,
        tone: 0,
        reps: 0,
        gear: 0,
        // 頭腦（2026-12-06 業主「天才路線」）：研究牌、閉關事件才長；變異只記在身體（core）上
        brain: 0,
        mutation: null
      }
    ]));
  }

  // 吃（餐點）長肚子、練（訓練）長肌肉並消掉一點肚子；每出一張牌都算一次資歷，資歷決定戰衣階段
  function trackDiet(part, card) {
    part.reps = clamp((part.reps || 0) + 1, 0, 200);
    if (card.group === "裝置") part.gear = clamp((part.gear || 0) + 1, 0, 40);
    if (card.group === "餐點") part.fat = clamp((part.fat || 0) + 1, 0, 40);
    if (card.group === "訓練") {
      part.tone = clamp((part.tone || 0) + 1, 0, 40);
      part.fat = clamp((part.fat || 0) - 0.5, 0, 40);
    }
  }

  function getDiet(parts) {
    const sum = key => ALL_PARTS.reduce((total, id) => total + (parts[id][key] || 0), 0);
    return { fat: sum("fat"), tone: sum("tone"), reps: sum("reps"), power: sum("power") };
  }

  // 髮型不是選的，是養出來的（業主 2026-12-01）：吃什麼、練什麼、中途出什麼事，頭髮就長成什麼樣。
  // 每種髮型一個分數，1 分以上才算成立，取最高的；都不成立就是起始的側分瀏海。
  // 頭部負荷衝到上限 6（訓練事故、怪人干擾）會掉成光頭；負荷每天恢復 1，頭髮會長回來。
  // 門檻不是憑感覺訂的：用 python tools/sim.py 模擬 600 位英雄，除數取各數值結束時約第 75 百分位，
  // 所以「明顯偏向某種養法」才會長出那種髮型，而且每一種都養得出來。
  const HAIR_RULES = [
    { id: "afro", name: "爆炸頭", reason: "吃太多，頭髮都蓬起來了", score: (p, t) => t.fat / 16 },
    { id: "buns", name: "雙丸子", reason: "食物都餵到頭上", score: p => (p.head.fat || 0) / 3.5 },
    { id: "spiky", name: "尖刺頭", reason: "頭的力量練出來了", score: p => p.head.power / 14.5 },
    { id: "mohawk", name: "龐克雞冠", reason: "頭部訓練量很大", score: p => (p.head.tone || 0) / 3.5 },
    { id: "ponytail", name: "高馬尾", reason: "速度很快，頭髮都往後飄", score: (p, t) => t.speed / 42 },
    { id: "long", name: "長直髮", reason: "身體被拉長，頭髮也跟著長", score: (p, t) => (t.length + t.elasticity) / 11 },
    { id: "slick", name: "後梳油頭", reason: "防禦很高，一絲不亂", score: (p, t) => t.guard / 63 },
  ];
  function getHairStyle(parts) {
    const sum = key => ALL_PARTS.reduce((total, id) => total + (parts[id][key] || 0), 0);
    // 光頭：全身負荷到頂，而且沒有任何一種髮型養得夠明顯（最高分不到 1.25）才會掉光。
    // 只靠負荷判斷行不通：實際遊戲每天都練到負荷 100，後半段五個部位常常全滿，
    // 門檻從「頭滿」一路收到「全身合計 30」，2026-12-01 實跑三輪仍有兩輪畢業是光頭。
    const totals = { fat: sum("fat"), speed: sum("speed"), guard: sum("guard"), length: sum("length"), elasticity: sum("elasticity") };
    let best = null, bestScore = 1;
    for (const rule of HAIR_RULES) {
      const score = rule.score(parts, totals);
      if (score >= bestScore) { best = rule; bestScore = score; }
    }
    if (parts.head.strain >= 6 && sum("strain") >= 28 && bestScore < 1.25) return { id: "bald", name: "光頭", reason: "全身負荷都到頂，頭髮掉光了（休息幾天會長回來）" };
    return best ? { id: best.id, name: best.name, reason: best.reason } : { id: "sidepart", name: "側分瀏海", reason: "還沒被養成改變" };
  }

  // 超能原型：取美式英雄與日式英雄作品裡常見的「能力類型」當原型（爆破、引擎、硬化、絲線、裝甲、雷鎚、狂暴、利爪、圓盾、浮空），
  // 造型、名字、徽記都是原創，不對應任何一位既有角色。（上限與混搭規則見下方「能力零件」）
  // 門檻用 python tools/sim.py 量過（起始牌池與六十張全解鎖的牌池各模擬 600 位，取兩邊都養得出來的折衷值）。
  // ── 能力零件（2026-12-06 業主「逆向思考，先列出最知名的 100 個角色，包含橡膠人都能做出來，各種 MIX 都能；訓練有盡頭，要設一個閥值」）──
  // 做法：不是一個角色做一個原型，而是把角色拆成「能力零件」。每個零件佔一個身體位置（slot），
  // 同一個位置只留分數最高的一個；不同位置的零件自由混搭。一位英雄最多同時有 POWER_CAP 個（特殊原型也算一個）。
  // 角色對照表與每個配方養不養得出來的實測：規劃/致敬角色對照表_100.md（python tools/recipes.py 產生）。
  // need＝門檻，用 tools/recipes.py 的「只對準這一個零件出牌」分佈校準；只取能力類型與輪廓，不用任何角色的名字、標誌、原版配色。
  const POWER_CAP = 3;
  const fireOn = part => part.elements.fire || 0;
  const root2 = (a, b) => Math.sqrt(Math.max(0, a) * Math.max(0, b));
  const POWER_RULES = [
    { id: "blast", slot: "hands", name: "爆破掌", note: "雙手的火練到會炸", need: 3.8, raw: p => fireOn(p.arms) },
    { id: "engine", slot: "legs", name: "引擎腿", note: "腿的速度快到要裝排氣管", need: 18.5, raw: p => p.legs.speed },
    { id: "harden", slot: "skin", name: "硬化", note: "防禦高到皮膚長出岩甲", need: 31, raw: p => p.arms.guard + p.core.guard },
    { id: "web", slot: "hands", name: "絲線射手", note: "手臂又長又有彈性", need: 3.2, raw: p => p.arms.length + p.arms.elasticity },
    { id: "armor", slot: "chest", name: "動力裝甲", note: "裝置用得夠多，胸口長出能源核心", need: 16, raw: (p, t) => t.gear },
    { id: "hammer", slot: "hands", name: "雷霆戰鎚", note: "雙手的電足以召喚一把鎚子", need: 3.6, raw: p => p.arms.elements.electric || 0 },
    { id: "rage", slot: "scale", name: "狂暴化", note: "體積練到爆表，整個人脹大變色", need: 14, raw: (p, t) => t.size },
    { id: "claws", slot: "hands", name: "利爪", note: "手不大但力量極高，指節長出爪", need: 17.5, raw: p => p.arms.size < 2.9 ? p.arms.power : 0 },
    { id: "shield", slot: "offhand", name: "圓盾", note: "身體防禦到頂", need: 19.2, raw: p => p.core.guard },
    { id: "hover", slot: "lift", name: "浮空", note: "全身都是風，腳離地了", need: 10.5, raw: (p, t) => t.air },
    // 眼睛射線（2026-12-06）：頭部的火或電練到滿出來，又練過頭的速度，眼睛會射出光束
    { id: "eyebeam", slot: "eyes", name: "眼睛射線", note: "頭部的火與電滿出來，從眼睛射出去", need: 3.6,
      raw: p => ((p.head.elements.fire || 0) + (p.head.elements.electric || 0)) * Math.min(1, 0.45 + p.head.speed / 9) },
    // 以下十三個是照 100 個角色拆出來、原本缺的零件
    { id: "stretch", slot: "skin", name: "橡膠伸縮", note: "手腳的彈性與長度練到整個人像橡膠", need: 7.5, raw: p => p.arms.elasticity + p.legs.elasticity + 0.5 * (p.arms.length + p.legs.length) },
    { id: "blade", slot: "hands", name: "雙刀", note: "雙手又快又有力，握得住刀", need: 17, raw: p => root2(p.arms.power, p.arms.speed) },
    { id: "bow", slot: "hands", name: "長弓", note: "眼睛快、手穩，百步穿楊", need: 10, raw: p => root2(p.head.speed, p.arms.guard) },
    { id: "cannon", slot: "hands", name: "臂砲", note: "手臂裝的裝置夠多，整條前臂變成砲", need: 15, raw: p => p.arms.gear },
    { id: "magic", slot: "hands", name: "魔導環", note: "五種屬性幾乎都練過，雙手繞出法陣", need: 7,
      raw: (p, t) => Math.min(...Object.keys(BASE_ELEMENTS).map(id => t.elements[id])) },
    { id: "aura", slot: "aura", name: "鬥氣", note: "力量與速度同時到頂，全身冒出鬥氣", need: 55, raw: (p, t) => root2(t.power, t.speed) },
    { id: "wings", slot: "back", name: "翅膀", note: "身體與屁股的風夠多，背後長出翅膀", need: 7.5, raw: p => (p.core.elements.air || 0) + (p.butt.elements.air || 0) + 0.5 * (p.core.length + p.butt.length) },
    { id: "speedster", slot: "legs", name: "閃電殘影", note: "全身的速度快到拖出殘影", need: 52, raw: (p, t) => t.speed },
    { id: "psychic", slot: "head", name: "念動力", note: "頭腦加上夠大的頭，東西自己飄起來", need: 50, raw: (p, t) => t.brain + 2 * p.head.size },
    { id: "metal", slot: "skin", name: "鋼鐵皮膚", note: "防禦加上電，全身磁化成鋼", need: 30, raw: (p, t) => root2(t.guard, t.elements.electric) },
    { id: "shrink", slot: "scale", name: "縮小化", note: "身體、屁股、頭的彈性把自己壓縮成一丁點", need: 5.8, raw: p => p.core.elasticity + p.butt.elasticity + 0.5 * p.head.elasticity },
    { id: "spirit", slot: "back", name: "守護靈", note: "頭腦與力量都夠，背後站出一個替你出拳的分身", need: 50, raw: (p, t) => root2(t.brain, t.power) },
    { id: "backarms", slot: "back", name: "機械背臂", note: "身體與屁股裝滿裝置，背後伸出四條機械臂", need: 14, raw: p => p.core.gear + p.butt.gear },
    // 元素之軀：五個部位裡有四個是同一種屬性（各自至少 2），整個身體變成那種屬性（冰之軀、水人、雷人、岩漿人…十六種）
    // 隱形與分身（2026-12-06 補）：對照表裡原本沒有零件可以對的兩種能力
    { id: "stealth", slot: "skin", name: "匿蹤", note: "水與風加上夠長的身體，整個人化成一道影子", need: 24, raw: (p, t) => root2(t.elements.water + t.elements.air, 4 * t.length) },
    { id: "clones", slot: "side", name: "分身", note: "吃得多又跑得快，快到身邊多出兩個自己", need: 38, raw: (p, t) => root2(t.speed, t.fat) },
    { id: "elembody", slot: "skin", name: "元素之軀", note: "四個以上的部位都是同一種屬性，整個身體變成那種屬性", need: 4,
      raw: p => bodyElementOf(p).count },
  ];
  // 一個部位算哪種屬性：融合後的屬性（冰、岩漿、沙暴…）算一票，最多的那個基本屬性（火、水、風、地、電）也算一票，
  // 所以「四個部位都以火為主」就是火之軀，不必每個部位都只有純火
  function bodyTallyOf(parts) {
    const tally = {};
    for (const id of ALL_PARTS) {
      const part = parts[id], effect = resolveEffect(part);
      if (effect === "neutral" || Object.values(part.elements).reduce((a, b) => a + b, 0) < 2) continue;
      const top = Object.entries(part.elements).sort((a, b) => b[1] - a[1])[0][0];
      tally[effect] = (tally[effect] || 0) + 1;
      if (top !== effect) tally[top] = (tally[top] || 0) + 1;
    }
    return tally;
  }
  function bodyElementOf(parts) {
    // 同票數時融合屬性優先（比較特別）
    const [element, count] = Object.entries(bodyTallyOf(parts)).sort((a, b) => b[1] - a[1] || (BASE_ELEMENTS[a[0]] ? 1 : 0) - (BASE_ELEMENTS[b[0]] ? 1 : 0))[0] || [null, 0];
    return { element, count };
  }
  function powerTotalsOf(parts) {
    const sum = key => ALL_PARTS.reduce((total, id) => total + (parts[id][key] || 0), 0);
    return { gear: sum("gear"), strain: sum("strain"), size: sum("size"), speed: sum("speed"), power: sum("power"), guard: sum("guard"),
      length: sum("length"), elasticity: sum("elasticity"), brain: sum("brain"), fat: sum("fat"),
      elements: Object.fromEntries(Object.keys(BASE_ELEMENTS).map(element => [element, ALL_PARTS.reduce((total, id) => total + (parts[id].elements[element] || 0), 0)])),
      air: ALL_PARTS.reduce((total, id) => total + (parts[id].elements.air || 0), 0) };
  }
  POWER_RULES.forEach(rule => { rule.score = (parts, totals) => rule.raw(parts, totals) / rule.need; });
  // 「快要變什麼」：還沒成立、但分數最接近 1 的髮型與超能，給畫面提示用（玩家才知道再養什麼會長出什麼）
  function getGrowthHints(parts) {
    const sum = key => ALL_PARTS.reduce((total, id) => total + (parts[id][key] || 0), 0);
    const hairTotals = { fat: sum("fat"), speed: sum("speed"), guard: sum("guard"), length: sum("length"), elasticity: sum("elasticity") };
    const powerTotals = powerTotalsOf(parts);
    const nearest = (rules, totals) => rules.map(rule => ({ name: rule.name, how: rule.reason || rule.note, score: rule.score(parts, totals) }))
      .filter(item => item.score > 0.25 && item.score < 1).sort((a, b) => b.score - a.score)[0] || null;
    // 天才路線：頭腦開始長才提示，讓玩家知道再研究下去會變成什麼
    const brain = brainOf(parts);
    const genius = !getArchetype(parts) && brain >= 4 && brain < BRAIN_GATE
      ? { name: "天才路線", how: `頭腦 ${Math.round(brain)} / ${BRAIN_GATE}（研究牌、閉關研究；再配裝置或防禦＋屬性）`, score: brain / BRAIN_GATE } : null;
    return { hair: nearest(HAIR_RULES, hairTotals), power: nearest(POWER_RULES, powerTotals), genius };
  }

  // 每個零件的分數（1 以上＝成立），不看位置與上限；模擬與提示用
  function getPowerScores(parts) {
    const totals = powerTotalsOf(parts);
    return Object.fromEntries(POWER_RULES.map(rule => [rule.id, rule.score(parts, totals)]));
  }
  // 成立的零件照分數排，同一個身體位置只留最高的一個，總數不超過 POWER_CAP（特殊原型佔一個）
  function getPowers(parts, limit = POWER_CAP) {
    const totals = powerTotalsOf(parts);
    const archetype = getArchetype(parts);
    const covered = new Set(ARCHETYPE_COVERS[archetype?.id] ?? []);
    const scored = POWER_RULES.map(rule => ({ id: rule.id, slot: rule.slot, name: rule.name, note: rule.note, score: rule.score(parts, totals) }))
      .filter(power => power.score >= 1 && !covered.has(power.id)).sort((a, b) => b.score - a.score);
    // 整個人已經是橡膠就不需要射絲器
    const rubber = scored.some(power => power.id === "stretch");
    const taken = new Set(), picked = [];
    for (const power of scored) {
      if (picked.length >= limit - (archetype ? 1 : 0)) break;
      if (taken.has(power.slot) || (rubber && power.id === "web")) continue;
      taken.add(power.slot);
      if (power.id === "elembody") {
        const element = bodyElementOf(parts).element;
        picked.push({ ...power, element, name: `${EFFECTS[element].name}之軀` });
      } else picked.push(power);
    }
    return picked;
  }

  // ── 天才路線與中途事件（業主 2026-12-06）──────────────────────────────
  // 「要先走特殊路線才有可能辦到，就是都跟智商有關，或是歷經一些問題全部變成提升頭腦能力；
  //   但提升頭腦能力也有可能變成蜘蛛、全身烈焰、岩石之軀」
  // 做法：頭腦（brain）只有研究牌和「重傷閉關」事件長得出來。頭腦夠高才會：
  //   ‧自己造出整套戰甲（天才裝甲：頭腦＋大量裝置）
  //   ‧戴鐵面具、披斗篷、雙手握屬性魔導（鐵面君王：頭腦＋高防禦＋多屬性）
  //   ‧碰上「實驗室事故」，衝進去救人就變異：全身烈焰、岩石之軀、蜘蛛感應，變哪一種看平常怎麼練
  // 這三種與天才兩種只取一個，放在獨立的原型欄位，不跟一般超能搶兩個位置。
  // 只取能力類型與輪廓，不用任何角色名字、標誌或原版配色。
  const brainOf = parts => ALL_PARTS.reduce((total, id) => total + (parts[id].brain || 0), 0);
  // 門檻：python tools/sim.py 量的（隨機出牌幾乎碰不到、刻意走研究路線十天內走得到）
  const BRAIN_GATE = 40, LAB_GATE = 34;
  const ARCHETYPES = {
    genius_armor: { name: "天才裝甲", note: "頭腦加上大量裝置，自己造出整套動力戰甲" },
    iron_tyrant: { name: "鐵面君王", note: "頭腦、防禦、屬性都高，戴上鐵面具、披上斗篷，雙手握著屬性魔導" },
    flame_body: { name: "全身烈焰", note: "實驗室事故之後，整個身體變成火焰" },
    rock_body: { name: "岩石之軀", note: "實驗室事故之後，整個身體變成岩石" },
    spider_sense: { name: "蜘蛛感應", note: "實驗室事故之後，頭上會閃危險感應，手腕能射絲" },
  };
  // 特殊原型已經包含的超能不再重複佔位
  const ARCHETYPE_COVERS = { genius_armor: ["armor", "cannon"], spider_sense: ["web"], iron_tyrant: ["magic"],
    flame_body: ["elembody", "harden", "metal"], rock_body: ["elembody", "harden", "metal"] };
  const MUTATIONS = ["flame_body", "rock_body", "spider_sense"];
  function getArchetype(parts) {
    const mutation = parts.core?.mutation;
    if (MUTATIONS.includes(mutation)) return { id: mutation, ...ARCHETYPES[mutation] };
    const brain = brainOf(parts);
    if (brain < BRAIN_GATE) return null;
    const sum = key => ALL_PARTS.reduce((total, id) => total + (parts[id][key] || 0), 0);
    const elements = ALL_PARTS.reduce((total, id) => total + Object.values(parts[id].elements).reduce((a, b) => a + b, 0), 0);
    const armor = sum("gear") / 12;
    const tyrant = Math.min(sum("guard") / 46, elements / 26);
    if (Math.max(armor, tyrant) < 1) return null;
    const id = armor >= tyrant ? "genius_armor" : "iron_tyrant";
    return { id, ...ARCHETYPES[id] };
  }
  // 變異成哪一種：照平常怎麼練（火多→全身烈焰、地與防禦多→岩石之軀、長度彈性速度多→蜘蛛）
  function mutationFor(parts) {
    const sum = key => ALL_PARTS.reduce((total, id) => total + (parts[id][key] || 0), 0);
    const element = id => ALL_PARTS.reduce((total, part) => total + (parts[part].elements[id] || 0), 0);
    const scores = {
      flame_body: element("fire") * 2 + element("electric") * 0.5 + 0.5,
      rock_body: element("earth") * 2 + sum("guard") / 25,
      spider_sense: (sum("length") + sum("elasticity")) * 1.7 + sum("speed") / 12,
    };
    return Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0];
  }
  const EVENTS = {
    injury_retreat: { title: "重傷閉關", text: "昨天那一戰傷得不輕，醫生說今天不准練身體。",
      choices: [{ id: "study", label: "閉關研究", detail: "今天出的每一張牌，效果全部變成頭腦" },
        { id: "push", label: "硬撐下去", detail: "照常訓練，但全身負荷 +1" }] },
    lab_accident: { title: "實驗室事故", text: "研究室的反應爐失控了，裡面還有人沒出來！",
      choices: [{ id: "rush", label: "衝進去救人", detail: "會被照到，身體起變化（變成什麼看你平常怎麼練）" },
        { id: "cut", label: "拉下總電閘", detail: "安全收場，頭腦 +2" }] },
  };
  // 每天開始前擲一次：頭腦夠了才可能碰上實驗室事故；打輸隔天比較容易重傷
  function rollEvent({ parts, day, lostLast = false, random = Math.random }) {
    if (day < 2) return null;
    if (!MUTATIONS.includes(parts.core?.mutation) && day >= 3 && brainOf(parts) >= LAB_GATE && random() < 0.45) return "lab_accident";
    if (random() < (lostLast ? 0.55 : 0.12)) return "injury_retreat";
    return null;
  }
  function resolveEvent(parts, eventId, choiceId) {
    if (eventId === "injury_retreat") {
      if (choiceId === "study") return { studyDay: true, message: "閉關研究！今天出的牌都會變成頭腦。" };
      ALL_PARTS.forEach(id => { parts[id].strain = clamp(parts[id].strain + 1, 0, 6); });
      return { studyDay: false, message: "咬牙硬撐，全身負荷 +1。" };
    }
    if (eventId === "lab_accident") {
      if (choiceId === "rush") {
        const mutation = mutationFor(parts);
        parts.core.mutation = mutation;
        return { studyDay: false, message: `救出來了！可是身體起了變化——${ARCHETYPES[mutation].name}！${ARCHETYPES[mutation].note}。` };
      }
      parts.head.brain = clamp((parts.head.brain || 0) + 2, 0, 30);
      return { studyDay: false, message: "電閘拉下來了，大家平安。頭腦 +2。" };
    }
    return { studyDay: false, message: "" };
  }
  // 閉關那天：牌的效果全部換算成頭腦（力量、速度、防禦、體型、屬性都算進去），負荷照舊
  function studyEffect(effect) {
    const positive = key => Math.max(0, effect[key] || 0);
    const shape = positive("size") + positive("length") + positive("elasticity");
    const elements = Object.values(effect.elements || {}).reduce((a, b) => a + b, 0);
    const brain = Math.max(1, Math.round((positive("power") + positive("speed") + positive("guard") + 3 * shape + elements) * 0.4 + positive("brain")));
    return typeof effect.strain === "number" ? { brain, strain: effect.strain } : { brain };
  }

  // 個人戰衣（業主 2026-12-01「至少要有 500 種以上的變化」）：見習期大家穿同一套橘色制服，
  // 出到第 26 張牌（戰衣第二階）領到自己的戰衣——主色看最突出的能力、配色看第二突出的能力與種族、
  // 面罩看頭部與超能、胸徽看主能力。主色刻意不跟屬性形態走，不然屬性拳／頭髮會跟身體糊成一塊。
  // 撞既有角色的組合（紅藍、紅金、紅黃、紫綠、綠黑、青黑、白洋紅、星形＋圓盾…）在這裡直接排除。
  const COSTUME_STATS = ["power", "size", "guard", "speed", "length", "elasticity"];
  // 牌池裡各數值的量級與分散度差很多（power 定型時三十幾、length 一兩點），所以比「高出一般人多少」：
  // (數值 − 中位數) ÷ 四分位距。兩個數字都是 python tools/sim.py 量到的「第 26 張牌時」分布
  // （起始牌池與第 5 級牌池取平均）。只除中位數會讓長尾的長度／彈性老是贏（第一版實測洋紅＋青佔六成）。
  const COSTUME_NORM = { power: [33, 17], size: [5.7, 2.7], guard: [32.5, 11.5], speed: [17, 13.5], length: [1.7, 1.45], elasticity: [2, 1.6] };
  const COSTUME_PRIMARY = {
    power: { id: "crimson", name: "赤紅", hex: "#d62f2a" },
    size: { id: "grape", name: "葡萄紫", hex: "#7b3fb5" },
    guard: { id: "ivory", name: "象牙白", hex: "#eeeae0" },
    speed: { id: "jade", name: "翡翠綠", hex: "#1aa65a" },
    length: { id: "magenta", name: "洋紅", hex: "#e0457e" },
    elasticity: { id: "teal", name: "湖水青", hex: "#14a5b5" },
  };
  const COSTUME_SECOND = [
    { id: "black", name: "黑", hex: "#1b1a22" }, { id: "navy", name: "海軍藍", hex: "#1d2a5c" },
    { id: "white", name: "白", hex: "#f4f1e8" }, { id: "gold", name: "金", hex: "#f2b51d" },
    { id: "silver", name: "銀灰", hex: "#8e98a8" }, { id: "forest", name: "森綠", hex: "#1f4d2e" },
    { id: "wine", name: "酒紅", hex: "#6b1a2a" }, { id: "orange", name: "橘", hex: "#f07a1a" },
  ];
  const COSTUME_BANNED = new Set(["crimson+navy", "crimson+gold", "crimson+black", "grape+forest", "jade+black",
    "teal+black", "ivory+magenta", "magenta+white", "ivory+white", "jade+forest", "crimson+wine", "crimson+orange", "grape+gold"]);
  const POWER_COSTUME_BANNED = { cannon: ["teal+white", "teal+navy", "teal+silver"], bow: ["grape+black", "grape+navy", "jade+gold"],
    stretch: ["teal+navy", "teal+black", "crimson+white"], speedster: ["crimson+white"], metal: ["ivory+silver"],
    clones: ["crimson+orange", "grape+orange", "ivory+orange", "jade+orange", "magenta+orange", "teal+orange"], stealth: ["teal+white", "teal+navy", "teal+silver"] };
  const EMBLEMS = { power: "chevron", size: "dumbbell", guard: "diamond", speed: "bolt", length: "star", elasticity: "ring" };
  const EMBLEM_IDS = ["dumbbell", "star", "bolt", "chevron", "diamond", "ring"];
  const MASKS = ["domino", "cowl", "visor", "goggles", "bandana", "none"];
  function getCostume(parts, base = {}, route = "comic", powers = []) {
    const sum = key => ALL_PARTS.reduce((total, id) => total + (parts[id][key] || 0), 0);
    const ranked = COSTUME_STATS.map(stat => ({ stat, value: (sum(stat) - COSTUME_NORM[stat][0]) / COSTUME_NORM[stat][1] })).sort((a, b) => b.value - a.value);
    const first = ranked[0].stat, second = ranked[1].stat;
    const primary = COSTUME_PRIMARY[first];
    const species = ["human", "wolf", "cat", "rabbit"].indexOf(base.species ?? "human");
    const bodyIndex = ["male", "female", "neutral"].indexOf(base.body ?? "male");
    const start = (COSTUME_STATS.indexOf(second) * 3 + Math.max(species, 0) + Math.max(bodyIndex, 0) * 2) % COSTUME_SECOND.length;
    // 能力＋配色合起來像某一位既有角色的組合也排除（臂砲配青藍、長弓配紫黑或綠金、橡膠配青藍）
    const powerBanned = new Set(powers.flatMap(id => POWER_COSTUME_BANNED[id] ?? []));
    let secondary = COSTUME_SECOND[start];
    for (let step = 0; step < COSTUME_SECOND.length; step++) {
      const pick = COSTUME_SECOND[(start + step) % COSTUME_SECOND.length];
      if (!COSTUME_BANNED.has(`${primary.id}+${pick.id}`) && !powerBanned.has(`${primary.id}+${pick.id}`)) { secondary = pick; break; }
    }
    const light = primary.id === "ivory";
    // 第三色（腰帶、袖口線）：深底配白、淺底配黑
    const trim = light ? "#1b1a22" : secondary.id === "white" ? "#1b1a22" : "#f4f1e8";
    // 胸徽：主能力定形狀；圓盾超能不配星形、雷鎚不配閃電，綠色不配圓環（都太像既有角色）
    let emblem = EMBLEMS[first];
    if ((emblem === "star" && powers.includes("shield")) || (emblem === "bolt" && powers.includes("hammer"))
      || (emblem === "ring" && primary.id === "jade")) emblem = EMBLEMS[second] === emblem ? "chevron" : EMBLEMS[second];
    if (emblem === "ring" && primary.id === "jade") emblem = "diamond";
    // 面罩：防禦型／動力裝甲＝護目鏡罩；速度型＝風鏡；利爪、硬化＝蒙面巾；
    // 其餘美漫重裝戴頭罩或眼罩、學院機動露臉或戴眼罩（日式英雄常露臉）
    let mask;
    if (powers.includes("armor") || first === "guard") mask = "visor";
    else if (powers.includes("engine") || powers.includes("hover") || first === "speed") mask = "goggles";
    else if (powers.includes("claws") || powers.includes("harden")) mask = "bandana";
    else if (route === "academy") mask = first === "power" || first === "size" ? "domino" : "none";
    else mask = first === "length" || first === "elasticity" ? "domino" : "cowl";
    return {
      key: `${primary.id}+${secondary.id}+${emblem}+${mask}`,
      name: `${primary.name}配${secondary.name}`,
      primary: primary.hex, secondary: secondary.hex, trim, emblem, mask,
      // 胸徽底色要跟戰衣分得開：淺色戰衣用配色當底
      emblemDisc: light ? secondary.hex : trim, emblemMark: light ? "#eeeae0" : primary.hex,
    };
  }
  function readCostume(value) {
    if (!value || typeof value !== "object") return null;
    const hex = item => typeof item === "string" && /^#[0-9a-f]{6}$/i.test(item);
    if (!["primary", "secondary", "trim", "emblemDisc", "emblemMark"].every(field => hex(value[field]))) return null;
    if (!EMBLEM_IDS.includes(value.emblem) || !MASKS.includes(value.mask) || typeof value.key !== "string" || typeof value.name !== "string") return null;
    return { key: value.key.slice(0, 60), name: value.name.slice(0, 20), primary: value.primary, secondary: value.secondary, trim: value.trim,
      emblem: value.emblem, mask: value.mask, emblemDisc: value.emblemDisc, emblemMark: value.emblemMark };
  }

  // 身材（2026-12-07）：練最多的部位決定骨架比例，最高的能力決定高矮寬窄，畢業生站在一起才分得出誰是誰。
  // 每一項先除以「一百位配方畢業生的中位數」再比：力量、防禦、雙手、身體的數字天生比較大，直接比的話 83% 都是同兩種。
  // 調平後的分佈（100 位）：倒三角 30／桶身 24／矮壯 24／長腿 22。倍率照出牌數漸進，五十張牌到頂，見習生一開始都一樣。
  const BUILD_TYPICAL = { power: 60, speed: 38, guard: 58, elasticity: 6.02, length: 4.34, size: 11.61 };
  const BUILD_TYPICAL_PART = { arms: 22.4, core: 22.92, butt: 13.28, legs: 11 };
  const BUILD_FRAMES = {
    arms: { id: "wedge", name: "倒三角", shoulder: 1.2, arm: 1.22, leg: 0.9 },
    legs: { id: "legs", name: "長腿", leg: 1.25, legLength: 1.1, shoulder: 0.92, arm: 0.9 },
    core: { id: "barrel", name: "桶身", shoulder: 1.1, depth: 1.25, torso: 1.08, legLength: 0.92 },
    butt: { id: "stocky", name: "矮壯", height: 0.9, leg: 1.2, shoulder: 1.06, legLength: 0.9 },
  };
  const BUILD_STATURE = { power: { height: 1.04 }, speed: { height: 1.06, arm: 0.88, leg: 0.9, shoulder: 0.94 }, guard: { height: 0.95, depth: 1.1 },
    elasticity: { height: 0.93 }, length: { height: 1.1, shoulder: 0.92 }, size: { shoulder: 1.08 } };
  function getBuild(parts) {
    const total = key => ALL_PARTS.reduce((sum, id) => sum + (parts[id]?.[key] || 0), 0);
    const reps = total("reps");
    if (reps <= 0) return null;
    const top = Object.keys(BUILD_TYPICAL).map(key => [key, total(key) / BUILD_TYPICAL[key]]).sort((a, b) => b[1] - a[1])[0][0];
    const trained = Object.keys(BUILD_TYPICAL_PART).map(id => [id, ((parts[id]?.reps || 0) + (parts[id]?.size || 0) * 4) / BUILD_TYPICAL_PART[id]])
      .sort((a, b) => b[1] - a[1])[0][0];
    const frame = BUILD_FRAMES[trained], stature = BUILD_STATURE[top];
    const strength = clamp(reps / 50, 0, 1);
    const build = { id: frame.id, name: frame.name };
    for (const key of ["height", "shoulder", "depth", "torso", "arm", "leg", "legLength"])
      build[key] = 1 + ((frame[key] ?? 1) * (stature[key] ?? 1) - 1) * strength;
    return build;
  }

  // 臉型（2026-12-07）：第二高的能力決定頭型與眼睛（最高的已經拿去決定高矮），練最多的部位再配一個臉上的記號。
  // 一樣先除以中位數再比，倍率照出牌數漸進；記號要出牌過半（25 張）才出現，免得見習生的臉每出一張牌就換一次。
  const FACE_TYPES = {
    power: { id: "square", name: "方臉吊眼", eyeTall: 0.72, tilt: -0.2, brow: 1.7, headWide: 1.1 },
    speed: { id: "narrow", name: "長臉細眼", eyeTall: 0.6, eyeWide: 1.15, tilt: -0.12, headWide: 0.9, headLong: 1.08 },
    guard: { id: "broad", name: "寬臉垂眼", eyeTall: 0.85, tilt: 0.2, brow: 1.5, headWide: 1.12, headLong: 0.94 },
    elasticity: { id: "round", name: "圓臉大眼", eyeTall: 1.15, eyeWide: 1.15, gap: 1.08, headWide: 1.06, headLong: 0.92 },
    length: { id: "long", name: "瘦長臉", eyeTall: 0.9, gap: 0.9, headWide: 0.88, headLong: 1.14 },
    size: { id: "wide", name: "大餅臉", eyeWide: 0.85, gap: 1.14, headWide: 1.16 },
  };
  const FACE_MARKS = [null, "freckles", "mole", "plaster"];
  function getFace(parts) {
    const total = key => ALL_PARTS.reduce((sum, id) => sum + (parts[id]?.[key] || 0), 0);
    const reps = total("reps");
    if (reps <= 0) return null;
    const keys = Object.keys(BUILD_TYPICAL);
    const ranked = keys.map(key => [key, total(key) / BUILD_TYPICAL[key]]).sort((a, b) => b[1] - a[1]);
    const second = ranked[1][0];
    const partIds = Object.keys(BUILD_TYPICAL_PART);
    const trained = partIds.map(id => [id, ((parts[id]?.reps || 0) + (parts[id]?.size || 0) * 4) / BUILD_TYPICAL_PART[id]]).sort((a, b) => b[1] - a[1])[0][0];
    const type = FACE_TYPES[second];
    const strength = clamp(reps / 50, 0, 1);
    const face = { id: type.id, name: type.name, mark: strength >= 0.5 ? FACE_MARKS[(keys.indexOf(second) + partIds.indexOf(trained) * 3 + keys.indexOf(ranked[0][0])) % FACE_MARKS.length] : null };
    for (const key of ["eyeTall", "eyeWide", "tilt", "brow", "gap", "headWide", "headLong"]) {
      const rest = key === "tilt" ? 0 : 1;
      face[key] = +(rest + ((type[key] ?? rest) - rest) * strength).toFixed(3);
    }
    return face;
  }

  function getPowerPhysique(parts) {
    const chest = clamp(0.72 * parts.core.size / 1.6 + 0.28 * parts.core.power / 9, 0, 1);
    const arms = clamp(0.70 * parts.arms.size / 1.05 + 0.30 * parts.arms.power / 9, 0, 1);
    const foundation = clamp(parts.legs.length / 0.65 + parts.legs.guard / 16, 0, 1);
    const powerFrame = chest * (0.58 + 0.34 * arms + 0.08 * foundation);
    const diet = getDiet(parts);
    // 一輪大約出 70 張牌（每天 7 張上下），係數照這個量攤：長相要到後半段才到頂
    const muscle = clamp(Math.max(powerFrame * 0.35, diet.tone * 0.04 + diet.power * 0.003), 0, 1);
    const belly = clamp(diet.fat * 0.075 - diet.tone * 0.02, 0, 1);
    const tier = diet.reps >= 50 ? 3 : diet.reps >= 26 ? 2 : diet.reps >= 8 ? 1 : 0;
    // 路線：投資偏力量與體積＝美漫重裝；偏速度、長度、彈性＝學院機動。
    // 牌池裡前者的總量是後者的 1.74 倍（2026-12-01 實算），所以後者乘 1.74 再比，兩條路才一樣好走
    const total = key => ALL_PARTS.reduce((sum, id) => sum + (parts[id][key] || 0), 0);
    const bulk = total("power") + 4 * total("size");
    const agile = (total("speed") + 4 * (total("length") + total("elasticity"))) * 1.74;
    const route = agile > bulk ? "academy" : "comic";
    const hair = getHairStyle(parts);
    const powers = getPowers(parts);
    return { chest, arms, foundation, powerFrame, muscle, belly, tier, route, bulk, agile,
      powers: powers.map(power => power.id), powerNames: powers.map(power => power.name), hairStyle: hair.id, hairName: hair.name, hairReason: hair.reason,
      costume: getCostume(parts, {}, route, powers.map(power => power.id)),
      bodyElement: powers.find(power => power.id === "elembody")?.element ?? null,
      archetype: getArchetype(parts)?.id ?? null, brain: brainOf(parts), build: getBuild(parts), face: getFace(parts) };
  }

  function getHeroAppearance(parts) {
    const appearance = Object.fromEntries(ALL_PARTS.map(partId => {
      const part = parts[partId];
      const effectId = resolveEffect(part);
      const { name: effectName, color, light, dark } = EFFECTS[effectId];
      return [partId, {
        size: part.size,
        length: part.length,
        elasticity: part.elasticity,
        effectId,
        effectName,
        color,
        light,
        dark,
        elements: { ...part.elements }
      }];
    }));
    return { ...appearance, physique: getPowerPhysique(parts) };
  }

  function getValidTargets(card, state) {
    return card.targets.filter(partId => {
      const part = state.parts[partId];
      return !card.condition || card.condition(part, state);
    });
  }

  function applyCardEffect(part, effect) {
    ["size", "length", "elasticity"].forEach(key => {
      if (typeof effect[key] === "number") part[key] = clamp(part[key] + effect[key], 0, 5);
    });
    ["power", "speed", "guard"].forEach(key => {
      if (typeof effect[key] === "number") part[key] = clamp(part[key] + effect[key], 0, 20);
    });
    if (typeof effect.brain === "number") part.brain = clamp((part.brain || 0) + effect.brain, 0, 30);
    if (typeof effect.strain === "number") {
      part.strain = clamp(part.strain + effect.strain, 0, 6);
    }
    if (effect.elements) {
      Object.entries(effect.elements).forEach(([element, amount]) => {
        part.elements[element] = clamp(part.elements[element] + amount, 0, 5);
        part.elementOrder = part.elementOrder.filter(item => item !== element);
        part.elementOrder.push(element);
      });
      part.forcedEffect = null;
    }
    if (effect.forcedEffect) part.forcedEffect = effect.forcedEffect;
  }

  function getCardTrainingValue(card) {
    return card.training;
  }

  function getCardRisk(card) {
    return card.risk;
  }

  function updateCombo(state, card, partId) {
    const role = card.recipeRole;

    if (role === "前菜") {
      state.combo = [{ role, cardId: card.id, partId }];
      state.comboName = `${card.name} → 等待主菜`;
      state.comboMultiplier = 1;
      return;
    }

    if (role === "主菜") {
      const hasStarter = state.combo.some(item => item.role === "前菜");
      state.combo.push({ role, cardId: card.id, partId });
      state.comboName = hasStarter ? `${card.name} → 等待收尾` : "缺少前菜";
      state.comboMultiplier = hasStarter ? 1.25 : .75;
      return;
    }

    if (role === "收尾") {
      const hasStarter = state.combo.some(item => item.role === "前菜");
      const hasMain = state.combo.some(item => item.role === "主菜");
      state.combo.push({ role, cardId: card.id, partId });
      if (hasStarter && hasMain) {
        const effectName = Object.keys(card.effect?.elements || {})[0];
        const prefix = effectName ? BASE_ELEMENTS[effectName].name : EFFECTS[card.effect?.forcedEffect]?.name || "";
        state.comboName = `${prefix}${PARTS[partId].action}套餐完成！`;
        state.comboMultiplier = 1.75;
      } else {
        state.comboName = "套餐失敗：缺少前菜或主菜";
        state.comboMultiplier = .5;
        state.morale = clamp(state.morale - 3, 0, MAX_SPIRIT);
      }
      state.combo = [];
      return;
    }

    if (state.combo.length) {
      state.combo.push({ role, cardId: card.id, partId });
      state.comboName = `${card.name}已加入套餐`;
      state.comboMultiplier = clamp(state.comboMultiplier + .12, 1, 1.6);
    } else {
      state.comboName = "配菜不能單獨成套";
      state.comboMultiplier = .75;
    }
  }

  function getHeroProfile(parts) {
    const ranked = ALL_PARTS.map(partId => {
      const part = parts[partId];
      const elementTotal = Object.values(part.elements).reduce((sum, value) => sum + value, 0);
      return {
        partId,
        part,
        effect: resolveEffect(part),
        score: part.power * 1.4 + part.speed + part.guard + part.size + part.length + elementTotal * 1.3
      };
    }).sort((a, b) => b.score - a.score);
    const top = ranked[0];
    const totalPower = ranked.reduce((sum, item) => sum + item.part.power, 0);
    const totalSpeed = ranked.reduce((sum, item) => sum + item.part.speed, 0);
    const totalGuard = ranked.reduce((sum, item) => sum + item.part.guard, 0);
    const effects = [...new Set(ranked.map(item => item.effect).filter(effect => effect !== "neutral"))];
    const shape = top.part.size >= 2.5 ? "巨型" : top.part.length >= 2.5 ? "超長" : "";
    const name = top.score <= 0
      ? "普通見習英雄"
      : `${EFFECTS[top.effect].name}${shape}${PARTS[top.partId].name}英雄`;

    let type = "尚未形成流派";
    if (top.score > 0) {
      if (effects.length >= 3) type = "多屬性特別型";
      else if (totalPower + totalGuard > totalSpeed * 1.35) type = "力量型";
      else if (totalSpeed > (totalPower + totalGuard) * .8) type = "速度型";
      else type = "技巧型";
    }
    return { ranked, top, totalPower, totalSpeed, totalGuard, effects, name, type };
  }

  function resolveEffect(part) {
    if (part.forcedEffect && EFFECTS[part.forcedEffect]) return part.forcedEffect;
    const active = Object.entries(part.elements)
      .filter(([, value]) => value > 0)
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return part.elementOrder.indexOf(b[0]) - part.elementOrder.indexOf(a[0]);
      })
      .map(([element]) => element);
    if (!active.length) return "neutral";
    if (active.length === 1) return active[0];
    return FUSIONS[[active[0], active[1]].sort().join("+")] || active[0];
  }

  // ══════════ 養成回合規則（2026-12-08 重作；遊戲和模擬器都只用這一份）══════════
  // 畫面上只追五樣：精神（你的血）、課表（機器的血，打到滿就出戰）、能量、套餐盤、這回合會扣多少精神。
  // 舊的「事故風險」拿掉，換成看得到的兩件事：機器這回合的出招，以及你出的牌適不適合這台機器。
  const TRAIN = {
    GOAL: 100,
    SCALE: 0.5, DRAW: 2, ENERGY_CAP: 3,             // 牌面訓練量換算成課表進度（調這個決定一天打幾回合）
    WRONG_ORDER: 0.75,      // 沒照順序上菜
    MAIN: 1.25,             // 前菜之後的主菜
    SIDE: 1.1,              // 套餐進行中的配菜
    FINISH: 1.75,           // 前菜＋主菜之後的收尾
    SIDE_BONUS: 0.15,       // 每道配菜讓收尾再多一點（最多算兩道）
    FINISH_SPIRIT: 4,       // 吃完一整套：回精神
    FINISH_DRAW: 1,         // 吃完一整套：多抽一張
    LIKE: 1.5,              // 這台機器適合的牌種：進度加成
    HATE_HIT: 3,            // 不適合的牌種：這回合多扣精神
    HATE: 0.75,
  };
  // 四種牌各有一個固定的脾氣（顏色＝牌種）：
  const GROUP_KIT = {
    餐點: { tone: "red", heal: 1, note: "吃的：精神 +1" },
    訓練: { tone: "blue", hit: 1, push: 1.2, note: "操的：進度高，但這回合多扣 1 精神" },
    裝置: { tone: "yellow", brace: 3, note: "裝備：撐住 3（擋掉這回合 3 點扣精神）" },
    恢復: { tone: "white", brace: 6, note: "休息：撐住 6（擋掉這回合 6 點扣精神）" },
  };
  // 十天十台機器。part＝這台機器操哪個部位（回合結束該部位負荷會上升，負荷高的部位有些牌放不上去）
  // likes／hates＝適合／不適合的牌種。moves＝出招循環，big 是提前一回合預告的大招。
  const MACHINES = [
    { name: "高速跑步機", part: "legs", likes: "餐點", hates: null,
      story: "第一天先測體能。跑步機不會等人，吃飽了再上去比較撐得住喔。",
      moves: [["加速", 5], ["爬坡", 6], ["全速衝刺", 12, true]] },
    { name: "超重沙包", part: "arms", likes: "訓練", hates: "裝置",
      story: "這顆沙包比你還重，打它只能靠自己的拳頭，戴護具它不認帳。",
      moves: [["反彈", 5], ["連續反彈", 6], ["整顆盪回來", 13, true]] },
    { name: "速讀翻頁機", part: "head", likes: "恢復", hates: "訓練",
      story: "一秒翻十頁，硬記只會頭痛。先讓腦袋休息，才讀得進去啦。",
      moves: [["翻頁", 5], ["倒著翻", 6], ["整本抽考", 12, true]] },
    { name: "清晨五點鈴", part: "head", likes: "餐點", hates: "裝置",
      story: "明天的對手專挑睡不飽的人下手，所以今天五點就把你叫起來了，先吃早餐吧。",
      moves: [["第一聲鈴", 6], ["貪睡被抓到", 7], ["掀棉被", 13, true]] },
    { name: "逆向輸送帶", part: "legs", likes: "裝置", hates: "餐點",
      story: "地板一直往後跑。吃太飽上去會吐，穿對鞋子才站得穩。",
      moves: [["倒退", 5], ["忽快忽慢", 6], ["整條加速", 13, true]] },
    { name: "低溫耐力室", part: "core", likes: "餐點", hates: "恢復",
      story: "零下二十度，在裡面睡著就輸了。肚子裡有熱的東西才撐得久。",
      moves: [["降溫", 6], ["結霜", 7], ["暴風雪", 14, true]] },
    { name: "全身鏡體態室", part: "butt", likes: "訓練", hates: "餐點",
      story: "四面都是鏡子，每個角度都躲不掉。今天只能練，嘴巴先閉起來。",
      moves: [["正面照", 6], ["側面照", 6], ["三百六十度旋轉台", 13, true]] },
    { name: "抽考閃卡機", part: "head", likes: "恢復", hates: "裝置",
      story: "閃卡一張比一張快，不准帶小抄。腦袋清楚的時候答得最準。",
      moves: [["閃卡", 6], ["倒數三秒", 7], ["全部重考", 14, true]] },
    { name: "羞恥姿勢攝影棚", part: "butt", likes: "裝置", hates: "訓練",
      story: "擺好姿勢不准動，攝影師說這樣才上相。有道具撐著會輕鬆很多。",
      moves: [["定格", 6], ["再低一點", 7], ["連拍一百張", 14, true]] },
    { name: "畢業總驗收", part: "core", likes: "訓練", hates: "恢復",
      story: "最後一天，前九天的機器一次全部開起來。沒有時間休息了，上吧。",
      moves: [["全機啟動", 7], ["輪番上陣", 8], ["總驗收", 15, true]] },
  ];
  const machineForDay = day => MACHINES[(Math.max(1, day) - 1) % MACHINES.length];
  function machineIntent(day, turn) {
    const machine = machineForDay(day), moves = machine.moves;
    const [name, damage, big = false] = moves[(Math.max(1, turn) - 1) % moves.length];
    // 每打完一輪出招，機器再兇一點：拖愈久愈痛
    const lap = Math.floor((Math.max(1, turn) - 1) / moves.length);
    return { name, damage: damage + lap * 2, big, partId: machine.part, strain: big ? 2 : 1 };
  }

  function shuffleCards(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [result[index], result[swap]] = [result[swap], result[index]];
    }
    return result;
  }
  // 今天的二十張牌（前五張是開場手牌）。level＝事務所等級，決定哪些牌已解鎖。
  function buildTrainingDeck(parts, level = 0) {
    const starters = ["chili_menu", "punch_bag", "frog_jump", "ice_bath", "mud_mask"];
    const payoffCards = ["deep_freeze", "magma_core", "thunder_shower"];
    const open = id => (CARD_BY_ID[id].unlock ?? 0) <= level;
    const remaining = CARDS.map(card => card.id).filter(id => !starters.includes(id) && !payoffCards.includes(id)).filter(open);
    const duplicates = ["static_patch", "cloud_candy", "protein_tower", "hero_yoga", "stone_skin", "frozen_pepper", "rain_dance"];
    // 天才路線：頭腦開始長了，牌組每天保證有研究牌
    const studying = brainOf(parts ?? createFreshParts()) >= 15 ? ["all_night_thesis", "brain_fish_soup", "garage_workshop"].filter(open) : [];
    const deck = shuffleCards([...starters, ...payoffCards, ...studying, ...shuffleCards([...remaining, ...duplicates])].slice(0, 20));
    // 開場手牌保證湊得出「前菜＋主菜」：套餐是主軸，第一回合就要能開始排
    const fresh = { parts: createFreshParts() };
    const usable = id => CARD_BY_ID[id].cost <= 2 && getValidTargets(CARD_BY_ID[id], fresh).length > 0;
    const opening = [];
    const take = test => { const index = deck.findIndex(test); if (index >= 0) opening.push(...deck.splice(index, 1)); };
    take(id => usable(id) && CARD_BY_ID[id].recipeRole === "前菜");
    take(id => usable(id) && CARD_BY_ID[id].recipeRole === "主菜");
    take(id => CARD_BY_ID[id].recipeRole === "收尾");
    opening.push(...deck.splice(0, 5 - opening.length));
    return [...shuffleCards(opening), ...deck];
  }

  // 這張牌現在打出去會怎樣（不改任何東西，畫面預覽和實際結算都用它）
  function previewTrainingCard(card, tray, day) {
    const machine = machineForDay(day), kit = GROUP_KIT[card.group] || {};
    const has = role => tray.some(item => item.role === role);
    const sides = Math.min(2, tray.filter(item => item.role === "配菜").length);
    const role = card.recipeRole;
    let order = "ok", multiplier = 1, completes = false, trayAfter = tray;
    if (role === "前菜") { trayAfter = [{ role }]; order = has("前菜") ? "restart" : "ok"; }
    else if (role === "主菜") {
      if (has("前菜")) { multiplier = TRAIN.MAIN; trayAfter = [...tray, { role }]; } else { multiplier = TRAIN.WRONG_ORDER; order = "wrong"; }
    } else if (role === "配菜") {
      if (has("前菜")) { multiplier = TRAIN.SIDE; trayAfter = [...tray, { role }]; } else { multiplier = TRAIN.WRONG_ORDER; order = "wrong"; }
    } else if (role === "收尾") {
      if (has("前菜") && has("主菜")) { multiplier = TRAIN.FINISH + sides * TRAIN.SIDE_BONUS; completes = true; trayAfter = []; }
      else { multiplier = TRAIN.WRONG_ORDER; order = "wrong"; }
    }
    const fit = machine.likes === card.group ? "like" : machine.hates === card.group ? "hate" : null;
    const fitScale = fit === "like" ? TRAIN.LIKE : fit === "hate" ? TRAIN.HATE : 1;
    return {
      role, order, multiplier, completes, trayAfter, fit, tone: kit.tone || "red",
      progress: Math.round((card.training || 0) * TRAIN.SCALE * multiplier * fitScale * (kit.push || 1)),
      brace: kit.brace || 0,
      hit: (kit.hit || 0) + (fit === "hate" ? TRAIN.HATE_HIT : 0),
      heal: (kit.heal || 0) + (completes ? TRAIN.FINISH_SPIRIT : 0),
      draws: completes ? TRAIN.FINISH_DRAW : 0,
    };
  }

  // 這回合結束會扣多少精神：機器出招＋不適合的牌多扣的－撐住
  function trainingIncoming(state) {
    const intent = machineIntent(state.day, state.assistantTurn);
    const raw = intent.damage + (state.hit || 0);
    return { intent, base: intent.damage, hit: state.hit || 0, brace: state.brace || 0, total: Math.max(0, raw - (state.brace || 0)) };
  }

  // 出一張牌（只算數字；動畫、抽牌由呼叫的人做）。回傳這張牌的結算。
  function playTrainingCard(state, card, partId) {
    const result = previewTrainingCard(card, state.combo, state.day);
    state.energy = clamp(state.energy - card.cost, 0, 5);
    state.combo = result.trayAfter.map(item => item.cardId ? item : { ...item, cardId: card.id, partId });
    state.comboMultiplier = result.multiplier;
    state.load = clamp(state.load + result.progress, 0, TRAIN.GOAL);
    state.brace = (state.brace || 0) + result.brace;
    state.hit = (state.hit || 0) + result.hit;
    if (result.heal) state.morale = clamp(state.morale + result.heal, 0, MAX_SPIRIT);
    applyCardEffect(state.parts[partId], state.studyDay ? studyEffect(card.effect) : card.effect);
    trackDiet(state.parts[partId], card);
    return result;
  }

  // 結束回合：機器出招、被操的部位負荷上升、進下一回合。回傳這回合實際扣了多少。
  function endTrainingTurn(state) {
    const incoming = trainingIncoming(state);
    state.morale = clamp(state.morale - incoming.total, 0, MAX_SPIRIT);
    const part = state.parts[incoming.intent.partId];
    part.strain = clamp(part.strain + incoming.intent.strain, 0, 6);
    state.brace = 0;
    state.hit = 0;
    state.risk = 0;
    if (state.morale > 0) {
      state.assistantTurn += 1;
      state.maxEnergy = Math.min(TRAIN.ENERGY_CAP, 2 + state.assistantTurn);
      state.energy = state.maxEnergy;
    }
    return incoming;
  }

  globalThis.HeroMakerRules = Object.freeze({
    PARTS, ALL_PARTS, BASE_ELEMENTS, EFFECTS, CARDS, CARD_BY_ID, MAX_SPIRIT,
    createFreshParts, getHeroAppearance, getValidTargets, applyCardEffect, trackDiet, getDiet, getPowerPhysique, getHairStyle, getPowers, getGrowthHints, getCostume, readCostume,
    getArchetype, ARCHETYPES, getPowerScores, POWER_RULES, POWER_CAP, bodyTallyOf, EVENTS, rollEvent, resolveEvent, studyEffect, mutationFor, brainOf, BRAIN_GATE, LAB_GATE,
    getCardTrainingValue, getCardRisk, updateCombo, getHeroProfile, resolveEffect,
    TRAIN, GROUP_KIT, MACHINES, buildTrainingDeck, machineForDay, machineIntent, previewTrainingCard, trainingIncoming, playTrainingCard, endTrainingTurn
  });
})();
