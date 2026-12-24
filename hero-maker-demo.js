// 示範場：英雄親自對沙包打一套給你看。招式、特效、聲音都和真的戰鬥共用
(() => {
  "use strict";
  function create({ sfx, engine, calm = () => false }) {
    const { FORMS, POWERS } = engine, box = document.createElement("div");
    box.className = "demo-stage"; box.innerHTML = '<div class="demo-floor"></div><div class="demo-title"></div><div class="demo-3d"></div><canvas class="demo-fx"></canvas><div class="demo-pops"></div>';
    const pops = box.querySelector(".demo-pops"), title = box.querySelector(".demo-title");
    let floorAt = 0, arena = null, fx = null, ready = null, token = 0, look = null, kind = "", form = "claw", stage = 3, list = [], index = 0, onChange = null;
    const timers = new Set(), later = (ms, run) => { const mine = token, id = setTimeout(() => { timers.delete(id); if (mine === token) run(); }, ms); timers.add(id); };
    const FAR = .26, foe = () => 0;

    // 這個階段會的招：能力＋專屬牌
    function skills(id = form, at = stage) {
      const info = FORMS[id].stages[at], out = Object.entries(info.powers).map(([key, n]) => ({ key, n, name: POWERS[key][0], text: POWERS[key][1].replace("#", n) }));
      if (info.card) { const card = engine.card(info.card); out.push({ key: "card", card, name: card.name, text: card.text.replace(/\{(\w)\}/g, (_, name) => card.v[name]) }); }
      return out;
    }
    async function open() {
      ready ??= import("./hero-maker-stage.mjs").then(({ mountBattleArena }) => {
        arena = mountBattleArena(box.querySelector(".demo-3d"), look, { sound: sfx, room: 1.15 }); fx = globalThis.HeroMakerBattleFx.mount(box.querySelector(".demo-fx"));
        fx.onFrame = () => { if (!arena.ready()) return; const hero = arena.bodyPoint("hero"), bag = arena.bodyPoint(0), good = p => p.waist.concat(p.feet, p.top).every(Number.isFinite); if (good(hero)) { fx.spots.hero = hero.waist; fx.spots.body = hero.now; fx.feet.hero = hero.feet; } if (good(bag)) { fx.spots.foes[0] = bag.waist; fx.feet.foes[0] = bag.feet; fx.tops[0] = bag.top[1]; const line = Math.round(bag.feet[1] * 1000) / 10; if (line !== floorAt) { floorAt = line; box.style.setProperty("--floor", line); } } };
      });
      await ready; return arena;
    }
    function pop(who, text, color, size) {
      const node = document.createElement("b"), [x, y] = who === "hero" ? fx.spots.hero : fx.spots.foes[0];
      node.textContent = text; node.style.cssText = `left:${x * 100 + (Math.random() * 8 - 4)}%;top:${y * 100 - 12 - Math.random() * 8}%;--c:${color};--s:${size}cqw`; pops.append(node); setTimeout(() => node.remove(), 800);
    }
    const palm = () => arena.palmPoint("hero");
    // 打中一下：畫面、聲音、數字、沙包反應
    function hit(n, { last = false, sound, draw }) {
      draw(n); sfx(sound, { pan: FAR }); arena.hurt(foe(), last ? 1.9 : .8); pop("foe", n, "#fff", last ? 7 : 4.6);
      if (last) { sfx("heavy", { pan: FAR }); fx.punch(24); quake(); }
    }
    function quake() { if (calm()) return; box.classList.remove("quake"); void box.offsetWidth; box.classList.add("quake"); }
    const slash = n => fx.slash(n + 6), stab = n => fx.punch(n), shoot = n => { fx.beam(n + 6, palm); fx.punch(n); };
    const MOVES = {
      fork: n => arena.perform("fork", (i, last) => hit(n, { last, sound: "fork", draw: stab })),
      claw: n => arena.perform("claw", (i, last) => hit(n, { last, sound: "claw", draw: slash })),
      rend: n => arena.perform("rend", (i, last) => hit(n, { last, sound: "rend", draw: slash })),
      palm: n => arena.perform("palm", (i, last) => hit(n, { last, sound: "beam", draw: shoot })),
      core: n => arena.perform("core", () => { fx.beam(64, palm); hit(n, { last: true, sound: "core", draw: m => fx.burst(m + 18) }); [120, 240, 360, 480].forEach(ms => later(ms, () => { arena.hurt(0, .9); fx.beam(56, palm); fx.punch(12); })); }),
      // 先挨一拳，傷口自己好
      regrow(n) { arena.windup(0, .3); later(300, () => { arena.strike(0); fx.punch(8, "hero"); sfx("hurt", { pan: -FAR }); pop("hero", "−8", "#ff5a4a", 5); arena.perform("regrow", () => { fx.heal(8); sfx("heal", { pan: -FAR }); pop("hero", `+${n}`, "#5fe07a", 7); }); }); return 2.2; },
      shell(n) { const long = arena.perform("shell", null); arena.windup(0, .48); sfx("whoosh", { pan: FAR, wait: .3 }); later(500, () => { arena.strike(0); fx.shield(n + 12); fx.punch(6, "hero"); sfx("shell", { pan: -FAR }); pop("hero", "擋住了！", "#8fc0ff", 5); quake(); }); return long; },
      card({ card }) {
        if (card.cover === "mech") { const go = i => { arena.strike("hero"); hit(card.v.d, { sound: "beam", draw: shoot }); if (i < 4) later(130, () => go(i + 1)); else later(260, () => { const long = MOVES.core(card.v.d); void long; }); }; arena.windup("hero", .22); later(230, () => go(0)); return 3.9; }
        if (card.cover === "palm") return MOVES.palm(card.v.d);
        const wild = card.cover === "wild", times = card.v.t + (wild ? 1 : 0); arena.windup("hero", .24); sfx("bigwhoosh", { pan: -.1 });
        for (let i = 0; i < times; i++) later(250 + i * 115, () => { arena.strike("hero"); hit(card.v.d, { last: i === times - 1, sound: wild ? "rend" : "claw", draw: slash }); });
        if (wild) later(250 + times * 115 + 420, () => { fx.heal(6); sfx("heal", { pan: -FAR }); arena.act("hero", "power"); pop("hero", `+${card.v.n}`, "#5fe07a", 6); });
        return .25 + times * .115 + (wild ? 1.3 : .7);
      },
    };
    function perform(at) {
      token += 1; for (const id of timers) clearTimeout(id); timers.clear();
      index = at % list.length; const skill = list[index];
      arena.reset(); fx.clear(); title.innerHTML = `<b>${skill.name}</b>`; title.classList.remove("on"); void title.offsetWidth; title.classList.add("on"); onChange?.(index);
      const long = (skill.key === "card" ? MOVES.card(skill) : MOVES[skill.key](skill.n)) || 2;
      later(long * 1000 + 900, () => perform(index + 1));           // 一招接一招輪流演
    }
    return {
      skills, box,
      // 放進哪個框、演哪個型態的第幾階段
      async show(host, next, { first = 0, change = null } = {}) {
        host.prepend(box); ({ form, stage, look } = next); list = skills(); onChange = change; token += 1; const mine = token;
        await open(); if (mine !== token || !box.isConnected) return;
        const fresh = kind !== form + stage; kind = form + stage; box.dataset.form = form;
        arena.update(look); arena.setEnemies([{ art: "m:sandbag" }]); arena.setActive(true); fx.setActive(true); arena.reset();
        await new Promise(done => setTimeout(done, 60)); if (mine !== token) return;
        if (fresh) { arena.act("hero", "enter"); later(1150, () => perform(first)); } else perform(first);
      },
      play(at) { if (arena) perform(at); },
      stop() { token += 1; for (const id of timers) clearTimeout(id); timers.clear(); kind = ""; arena?.setActive(false); fx?.setActive(false); box.remove(); },
      get on() { return box.isConnected; }, state: () => ({ kind, index, list: list.map(item => item.name) }),
    };
  }
  globalThis.HeroMakerDemo = Object.freeze({ create });
})();
