// 上場前教學：鐵膝蓋帶著打四小課。每一課只教一件事，手牌和對手都先排好。
// 規則全部用真的引擎跑，數字不是寫死的；連招課的對手生命剛好等於整套打完的傷害。
(() => {
  "use strict";
  const engine = globalThis.HeroMakerEngine, HIT = "shadow_boxing", GUARD = "stretch_band";
  // 步驟：play＝要打出哪張牌、look＝看一下某個地方、end＝按結束回合
  const play = (id, say) => ({ play: id, say }), look = (at, say) => ({ look: at, say }), end = say => ({ end: true, say });
  // 每個流派自己的一套連招
  const COMBOS = {
    fire: { hand: ["chili_menu", "sauna_duel", "explosive_burpee"], steps: [play("chili_menu", "先放火。火不會馬上痛，但是會一直疊上去。"), play("sauna_duel", "再加一把火！這張還順便幫你擋。"), play("explosive_burpee", "火夠旺了。<b>引爆！</b>")], rule: "先放火，再引爆" },
    water: { hand: ["frost_visor", "frost_visor", "bubble_gloves"], steps: [play("frost_visor", "先讓它變冷。它腳下的藍色條，滿了就會結凍。"), play("frost_visor", "再冷一點。這下會<b>凍住</b>！"), play("bubble_gloves", "凍住了！這張打冰塊會<b>連打 3 次</b>。")], rule: "先凍住，再痛打" },
    electric: { hand: ["thunder_belt", "storm_ramune", "storm_ramune", HIT, "storm_ramune", HIT], steps: [play("thunder_belt", "先繫腰帶。之後每打 <b>3 張牌</b>，就會打一次雷。"), play("storm_ramune", "這張不用能量，直接丟。"), play("storm_ramune", "第 3 張了，看天上！"), play(HIT, "繼續數，第 4 張。"), play("storm_ramune", "第 5 張，也是免費的。"), play(HIT, "第 6 張，<b>再打一次雷！</b>")], rule: "先繫腰帶，再狂丟便宜的牌" },
    air: { hand: ["rainbow_jelly", "rainbow_jelly", "cloud_candy"], draw: ["storm_ramune", "storm_ramune", "storm_ramune"], steps: [play("rainbow_jelly", "先放果凍。之後每<b>多抽 1 張牌</b>，果凍就會打它一下。"), play("rainbow_jelly", "再放一個，效果會加起來。"), play("cloud_candy", "現在抽牌！抽 3 張，打 3 下。"), play("storm_ramune", "抽到免費的牌，全部丟出去！"), play("storm_ramune", "還有！"), play("storm_ramune", "<b>停不下來！</b>")], rule: "先放果凍，再狂抽牌" },
    earth: { hand: ["mud_mask", GUARD, "weighted_suit"], steps: [play("mud_mask", "先把自己包厚一點。格擋不只能擋。"), play(GUARD, "再疊高一點。看你血條上的藍色數字。"), play("weighted_suit", "你有多少格擋，就撞多痛。<b>撞！</b>")], rule: "先疊格擋，再拿去撞" },
    muscle: { hand: ["iron_spinach", "wall_headbutt", "punch_bag"], steps: [play("iron_spinach", "先吃菠菜。長了力量，<b>每一下</b>都會更痛。"), play("wall_headbutt", "頭槌！它會變得容易受傷。"), play("punch_bag", "這張會打 5 下，每一下都吃到剛剛的加成。<b>打！</b>")], rule: "先長力量，再連打" },
  };
  const BASICS = [
    { name: "先打一下", foe: { hp: 12, at: 1 }, hand: [HIT, HIT], steps: [play(HIT, "看到這張<b>攻擊牌</b>沒有？把它打在沙包身上。"), play(HIT, "漂亮！再一張，讓它躺平。")],
      wrong: "你在打哪裡？", done: ["就這樣。攻擊牌就是拿來打人的。", "它本來就不會躲，但我還是很感動。"] },
    { name: "它打你怎麼辦", foe: { hp: 60, at: 0 }, hand: [GUARD, GUARD, HIT], steps: [look("intent", "看它頭上！<b>紅色 10</b> 就是它等一下會打你 10 點。"), play(GUARD, "這張是<b>擋牌</b>，可以擋 5 點。先打一張。"), play(GUARD, "還差 5 點。再擋一張！"), look("energy", "這顆是<b>能量</b>，每回合有 3 點。你剛剛用了 2 點。"), play(HIT, "還剩 1 點能量，不要浪費，打它。"), end("能量用完了。按<b>結束回合</b>，換它打你。")],
      wrong: "它要打你 10 點耶，你先擋啦！", done: ["一滴血都沒掉！", "先看它頭上，再決定要打還是要擋。我當年就是沒看，才有這個膝蓋。"] },
    { name: "它不打你的時候", foe: { hp: 18, at: 1 }, hand: [HIT, GUARD, HIT, GUARD, HIT], steps: [look("intent", "它在喘。頭上<b>沒有紅色數字</b>，這回合不會打你。"), play(HIT, "那就不用擋。3 點能量全部拿去打！"), play(HIT, "再來！"), play(HIT, "收工！")],
      wrong: "它又沒有要打你，你在擋空氣喔？", done: ["它打你就擋，它休息你就打。", "你已經比上一個新人強了。他現在賣保險。"] },
  ];
  const lessonsOf = (school, taught) => { const { rule, ...set } = COMBOS[school], combo = { name: "你的必殺連招", combo: true, rule, foe: { at: 1 }, wrong: "順序不對！先後打錯，威力差很多。", ...set }; return taught ? [combo] : [...BASICS, combo]; };

  // 排好一場教學用的對戰
  function setup(lesson, { hp, max }) {
    const b = engine.start({ deck: [], hp, max, group: { ids: ["dummy"] } }), pack = ids => ids.map(id => ({ u: ++b.uid, id }));
    b.hand = pack(lesson.hand); b.draw = pack(lesson.draw ?? []).reverse(); b.disc = [];
    Object.assign(b.foe, { at: lesson.foe.at, hp: lesson.foe.hp ?? 9999, max: lesson.foe.hp ?? 9999, limit: 8 });
    b.ev = [];
    if (lesson.combo) { const { right } = damageOf(b, lesson); b.foe.hp = b.foe.max = right; }
    return b;
  }
  // 照順序打、倒過來打，各會造成多少傷害
  function damageOf(b, lesson) {
    const run = order => { const test = engine.copy(b); test.foe.hp = test.foe.max = 9999; let left = order, before; do { before = left.length; left = left.filter(id => { const item = test.hand.find(one => one.id === id); return !item || !engine.play(test, item.u); }); } while (left.length && left.length < before); return 9999 - test.foe.hp; };
    const ids = lesson.steps.map(step => step.play);
    return { right: run(ids), wrong: run([...ids].reverse()) };
  }
  globalThis.HeroMakerLesson = Object.freeze({ lessonsOf, setup, damageOf });
})();
