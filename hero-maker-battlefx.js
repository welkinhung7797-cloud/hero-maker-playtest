// 戰鬥特效：一張 2D 畫布，全部是粗墨線＋平塗的漫畫形狀，不用外部素材。
// 一次性的（拳、火、雷、冰、石、風）用粒子；疊在怪人身上的（燃燒、冰霜）跟著數字變大。
(() => {
  "use strict";
  const INK = "#121016", TAU = Math.PI * 2;
  const rand = (low, high) => low + Math.random() * (high - low), calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function mount(canvas) {
    const ctx = canvas.getContext("2d");
    let items = [], on = false, last = 0, W = 0, H = 0, u = 1, armor = 0, aura = 0, time = 0, target = 0, foes = [];
    const show = { armor: 0, aura: 0 }, spots = { hero: [.28, .5], foes: [[.72, .5]] }, feet = { hero: [.28, .84], foes: [[.72, .84]] };
    const at = who => { const [x, y] = who === "hero" ? spots.hero : spots.foes[target] ?? spots.foes[0] ?? [.72, .5]; return [x * W, y * H]; };
    function poly(points, fill, line = 3) {
      ctx.beginPath();
      points.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y));
      ctx.closePath();
      ctx.lineJoin = "round"; ctx.lineWidth = line * u; ctx.strokeStyle = INK; if (line) ctx.stroke();
      ctx.fillStyle = fill; ctx.fill();
    }
    const star = (x, y, spikes, outer, inner, turn = 0) => Array.from({ length: spikes * 2 }, (_, i) => { const r = i % 2 ? inner : outer * (1 + .22 * Math.sin(i * 7.3 + turn * 9)), a = i / spikes / 2 * TAU + turn; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
    // 一朵火：外橘、中黃、裡白；高度會抖
    function flame(x, y, size, phase) {
      const sway = Math.sin(time * 9 + phase) * size * .16, tall = size * (1.5 + .22 * Math.sin(time * 13 + phase * 2));
      for (const [scale, fill, line] of [[1, "#ef3f2d", 3], [.66, "#ff9d1c", 0], [.36, "#fff3c4", 0]]) {
        const w = size * .55 * scale, h = tall * scale;
        ctx.beginPath(); ctx.moveTo(x - w, y);
        ctx.bezierCurveTo(x - w * 1.35, y - h * .45, x - w * .35, y - h * .5, x + sway * scale, y - h);
        ctx.bezierCurveTo(x + w * .3, y - h * .62, x + w * 1.4, y - h * .4, x + w, y);
        ctx.quadraticCurveTo(x, y + h * .2, x - w, y); ctx.closePath();
        if (line) { ctx.lineWidth = line * u; ctx.strokeStyle = INK; ctx.stroke(); }
        ctx.fillStyle = fill; ctx.fill();
      }
    }
    const crystal = (x, y, w, h, tilt, fill = "#9ce1ff") => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
      poly([[-w, 0], [-w * .8, -h * .62], [0, -h], [w * .8, -h * .56], [w, 0]], fill);
      poly([[-w * .25, -h * .08], [-w * .3, -h * .6], [0, -h * .9], [w * .05, -h * .1]], "#f4fdff", 0);
      ctx.restore();
    };
    const DRAW = {
      plus(p, k) { ctx.globalAlpha = k > .6 ? (1 - k) / .4 : 1; const s = p.size * Math.min(1, k * 6), t = s * .36; poly([[-t, -s], [t, -s], [t, -t], [s, -t], [s, t], [t, t], [t, s], [-t, s], [-t, t], [-s, t], [-s, -t], [-t, -t]].map(([a, b]) => [p.x + a, p.y + b]), "#5fe07a"); },
      star(p, k) { const s = p.size * (k < .25 ? .4 + k * 2.6 : 1 + (k - .25) * .25); ctx.globalAlpha = k > .7 ? (1 - k) / .3 : 1; poly(star(p.x, p.y, p.spikes, s, s * .52, p.turn), p.fill, 5); poly(star(p.x, p.y, p.spikes, s * .62, s * .32, p.turn + .2), p.core, 0); },
      line(p, k) { const r0 = p.r0 + (p.r1 - p.r0) * Math.min(1, k * 1.6), r1 = p.r0 + (p.r1 - p.r0) * Math.max(0, k * 1.6 - .5), c = Math.cos(p.a), s = Math.sin(p.a), w = p.w * (1 - k); poly([[p.x + c * r1 - s * w, p.y + s * r1 + c * w], [p.x + c * r0, p.y + s * r0], [p.x + c * r1 + s * w, p.y + s * r1 - c * w]], p.fill, 2); },
      chunk(p, k) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.turn + k * p.spin); const s = p.size * (1 - k * .5); poly([[-s, -s * .5], [-s * .1, -s], [s, -s * .3], [s * .7, s * .8], [-s * .7, s * .7]], p.fill); ctx.restore(); },
      flame(p, k) { flame(p.x, p.y, p.size * (1 - k), p.phase); },
      shard(p, k) { ctx.globalAlpha = 1 - k * k; crystal(p.x, p.y, p.size * .28, p.size, p.turn + k * p.spin); },
      bolt(p, k) {
        ctx.globalAlpha = k < .55 ? 1 : (1 - k) / .45;
        const jitter = Math.floor(k * 6), line = [];
        for (let i = 0; i <= 8; i++) { const t = i / 8; line.push([p.x0 + (p.x - p.x0) * t + (i && i < 8 ? Math.sin(i * 12.9 + jitter * 4.1 + p.seed) * p.w * 1.9 : 0), p.y0 + (p.y - p.y0) * t]); }
        for (const [w, color] of [[p.w + 9 * u, INK], [p.w, p.fill], [p.w * .4, "#fffbd0"]]) { ctx.beginPath(); line.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y)); ctx.lineWidth = w; ctx.lineJoin = "miter"; ctx.strokeStyle = color; ctx.stroke(); }
      },
      ring(p, k) { ctx.globalAlpha = 1 - k; const r = p.r0 + (p.r1 - p.r0) * (1 - (1 - k) ** 3); for (const [w, color] of [[p.w + 6 * u, INK], [p.w, p.fill]]) { ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * (p.flat ?? 1), 0, 0, TAU); ctx.lineWidth = w * (1 - k * .7); ctx.strokeStyle = color; ctx.stroke(); } },
      gust(p, k) { ctx.globalAlpha = Math.min(1, (1 - k) * 2); const span = p.x1 - p.x, head = Math.min(1, k * 1.7), tail = Math.max(0, k * 1.7 - .7); for (const [w, color] of [[p.w + 6 * u, INK], [p.w, p.fill]]) { ctx.beginPath(); for (let i = 0; i <= 14; i++) { const t = tail + (head - tail) * i / 14; ctx[i ? "lineTo" : "moveTo"](p.x + span * t, p.y + Math.sin(t * 7 + p.phase) * p.wave); } ctx.lineCap = "round"; ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke(); } },
      slash(p, k) { const head = Math.min(1, k * 3.2), fade = k > .5 ? (1 - k) / .5 : 1, w = p.w * fade, c = Math.cos(p.a), s = Math.sin(p.a), at = t => [p.x + c * p.long * t - s * p.bow * (1 - t * t), p.y + s * p.long * t + c * p.bow * (1 - t * t)], n = 9, side = grow => Array.from({ length: n + 1 }, (_, i) => { const t = -1 + 2 * head * i / n, [x, y] = at(t), wide = w * grow * Math.sin(Math.PI * i / n); return [x, y, wide]; }), draw = (grow, fill, line) => { const pts = side(grow); poly([...pts.map(([x, y, d]) => [x - s * d, y + c * d]), ...pts.reverse().map(([x, y, d]) => [x + s * d, y - c * d])], fill, line); }; draw(1, p.fill, 6); draw(.45, "#ffffff", 0); },
      beam(p, k) { if (k > .93) return; if (p.aim) [p.x, p.y] = p.aim(); const reach = Math.min(1, k * 5), w = p.w * (k > .55 ? (1 - k) / .45 : 1) * (1 + .15 * Math.sin(k * 60)), x = p.x + (p.x1 - p.x) * reach, y = p.y + (p.y1 - p.y) * reach; for (const [wide, color] of [[w + 10 * u, INK], [w, "#2bd4e8"], [w * .62, "#a8fff6"], [w * .28, "#ffffff"]]) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(x, y); ctx.lineWidth = Math.max(0, wide); ctx.lineCap = "round"; ctx.strokeStyle = color; ctx.stroke(); } },
      wall(p, k) { ctx.globalAlpha = k > .6 ? (1 - k) / .4 : 1; const grow = Math.min(1, k * 5), s = p.size * (.6 + .4 * grow); poly([[p.x - s * .8, p.y - s], [p.x, p.y - s * 1.24], [p.x + s * .8, p.y - s], [p.x + s * .7, p.y + s * .45], [p.x, p.y + s], [p.x - s * .7, p.y + s * .45]], p.fill, 5); poly([[p.x - s * .5, p.y - s * .68], [p.x, p.y - s * .85], [p.x, p.y + s * .6], [p.x - s * .44, p.y + s * .26]], "#ffffff", 0); },
    };
    function add(kind, life, data) { items.push({ kind, life, age: 0, vx: 0, vy: 0, g: 0, ...data }); if (items.length > 260) items.splice(0, items.length - 260); }
    function spray(kind, count, x, y, speed, data) { for (let i = 0; i < count; i++) { const a = rand(0, TAU), v = rand(.4, 1) * speed * u; add(kind, rand(.35, .7), { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * .35 * u, g: 900 * u, turn: rand(0, TAU), spin: rand(-6, 6), phase: rand(0, 9), ...data() }); } }
    function frame(now) {
      if (!on) return;
      requestAnimationFrame(frame);
      const dt = Math.min(.04, (now - last) / 1000 || .016); last = now; time += dt;
      const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(1.5, devicePixelRatio || 1);
      if (!w) return;
      if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      W = canvas.width; H = canvas.height; u = W / 1280;
      api.onFrame?.();
      const ease = 1 - Math.exp(-dt * 9);
      for (const foe of foes) { foe.burn += (foe.to.burn - foe.burn) * ease; foe.frost += (foe.to.chill - foe.frost) * ease; }
      show.armor += (armor - show.armor) * ease; show.aura += (aura - show.aura) * ease;
      const [homeX, hy] = at("hero"), hx = spots.body == null ? homeX : spots.body * W;
      // 力量：英雄腳邊往外炸的氣勢線，力量越高越長
      if (show.aura > .4) for (let i = 0; i < 12; i++) { const a = -Math.PI * (i + .5) / 12, beat = .75 + .25 * Math.sin(time * 14 + i * 2.4), long = Math.min(150, 34 + show.aura * 10) * u * beat, r = 118 * u, c = Math.cos(a), s = Math.sin(a), ww = 8 * u; ctx.globalAlpha = .9; poly([[hx + c * r - s * ww, hy + s * r + c * ww], [hx + c * (r + long), hy + s * (r + long)], [hx + c * r + s * ww, hy + s * r - c * ww]], "#ff5a4a", 2); }
      ctx.globalAlpha = 1;
      // 擋：繞著英雄轉的石板，擋越高越多塊
      const plates = Math.min(9, Math.ceil(show.armor / 5 - .1));
      for (let i = 0; i < plates; i++) { const a = time * .9 + i / plates * TAU, x = hx + Math.cos(a) * 118 * u, y = hy + 40 * u + Math.sin(a) * 34 * u, s = (15 + Math.min(10, show.armor * .2)) * u; poly([[x - s, y - s * .7], [x + s * .2, y - s], [x + s, y - s * .2], [x + s * .6, y + s * .9], [x - s * .8, y + s * .6]], i % 2 ? "#c98a48" : "#e0b877"); }
      // 每隻怪人身上的狀態：燃燒是腳邊的火，冰凍是從腳往上長的冰晶，結凍就整個人包住
      foes.forEach((foe, index) => {
        if (foe.to.hp <= 0 || !spots.foes[index] || !feet.foes[index]) return;
        const fx = spots.foes[index][0] * W, fy = spots.foes[index][1] * H, footY = feet.foes[index][1] * H, wide = foes.length > 1 ? .66 : 1, tall = Math.max(.7 * u, (footY - fy) / 128);
        if (foe.burn > .3) { const count = Math.min(wide < 1 ? 6 : 9, 2 + Math.floor(foe.burn / 3)), size = Math.min(92, 20 + foe.burn * 2.6) * u * (wide < 1 ? .85 : 1); for (let i = 0; i < count; i++) { const t = count > 1 ? i / (count - 1) * 2 - 1 : 0; flame(fx + t * 100 * wide * u, footY + 4 * u + (1 - t * t) * 12 * u, size * (.72 + .28 * Math.sin(i * 2.1 + 1)), i * 1.9 + index); } }
        if (foe.frost > .3 && !foe.to.frozen) { const count = Math.min(8, 1 + Math.ceil(foe.frost)); for (let i = 0; i < count; i++) { const t = count > 1 ? i / (count - 1) * 2 - 1 : 0; crystal(fx + t * 96 * wide * u, footY + (1 - t * t) * 12 * u, 13 * u, (22 + foe.frost * 7 * (1 - Math.abs(t) * .4)) * u, t * .4); } }
        if (foe.to.frozen) { ctx.globalAlpha = .62; const s = 128 * tall, w = s * (wide < 1 ? .72 : 1); poly([[fx - w * .8, fy + s], [fx - w, fy - s * .3], [fx - w * .55, fy - s * 1.35], [fx + w * .1, fy - s * 1.62], [fx + w * .7, fy - s * 1.2], [fx + w, fy - s * .1], [fx + w * .82, fy + s]], "#9ce1ff", 6); ctx.globalAlpha = .85; poly([[fx - w * .62, fy + s * .5], [fx - w * .74, fy - s * .3], [fx - w * .4, fy - s * 1.1], [fx - w * .22, fy - s * .4]], "#ffffff", 0); poly([[fx + w * .42, fy + s * .7], [fx + w * .62, fy - s * .1], [fx + w * .7, fy + s * .5]], "#ffffff", 0); ctx.globalAlpha = 1; }
      });
      items = items.filter(p => (p.age += dt) < p.life);
      for (const p of items) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; ctx.save(); if (p.age >= 0) DRAW[p.kind](p, p.age / p.life); ctx.restore(); }
    }
    const later = (ms, run) => setTimeout(run, ms);
    const api = {
      setActive(next) { if (next && !on) { on = true; last = performance.now(); requestAnimationFrame(frame); } on = next; if (!next) items = []; },
      spots, feet, tops: [], clear() { items = []; foes = []; Object.assign(show, { armor: 0, aura: 0 }); },
      aim(index) { target = index; },
      level(state) { foes = state.foes.map((to, i) => ({ burn: foes[i]?.burn ?? 0, frost: foes[i]?.frost ?? 0, to })); armor = state.hb; aura = state.str; },
      punch(power = 1, who = "foe") {
        const [x0, y0] = at(who), x = x0 + rand(-46, 46) * u, y = y0 + rand(-66, 30) * u, s = Math.min(170, 46 + power * 4) * u;
        add("star", .3, { x, y, size: s, spikes: 9, turn: rand(0, 1), fill: who === "foe" ? "#ffcf1f" : "#e3262e", core: "#fffdf5" });
        if (calm()) return;
        for (let i = 0; i < 7; i++) add("line", .26, { x, y, a: rand(0, TAU), r0: s * .9, r1: s * rand(1.6, 2.3), w: 8 * u, fill: "#fffdf5" });
      },
      // 三道爪痕：一次三條平行，方向每次交錯
      slash(n = 5) {
        const [x, y] = at("foe"), size = Math.min(190, 96 + n * 4) * u, turn = (api.flip = -(api.flip ?? 1)) * rand(.55, .95) + Math.PI / 2 * 0, a = turn > 0 ? turn : Math.PI + turn, dx = rand(-30, 30) * u, dy = rand(-34, 20) * u;
        for (let i = -1; i <= 1; i++) add("slash", .3, { x: x + dx - Math.sin(a) * i * 36 * u, y: y + dy + Math.cos(a) * i * 36 * u, a, long: size * (i ? .82 : 1), bow: 16 * u, w: (10 + Math.min(9, n * .5)) * u, fill: "#ff3b30" });
      },
      beam(n = 5, from = null) {
        const [hx, hy] = at("hero"), aim = from && (() => { const [px, py] = from(); return [px * W, py * H]; }), [x0, y0] = aim ? aim() : [hx + 90 * u, hy - 60 * u], [x, y] = at("foe"), s = Math.min(170, 60 + n * 4) * u, x1 = x + rand(-20, 20) * u, y1 = y + rand(-40, 20) * u;
        add("beam", .34, { x: x0, y: y0, aim, x1, y1, w: Math.min(64, 18 + n * 1.6) * u }); add("star", .32, { x: x1, y: y1, size: s, spikes: 10, turn: rand(0, 1), fill: "#2bd4e8", core: "#ffffff" });
        if (!calm()) for (let i = 0; i < 6; i++) add("line", .28, { x: x1, y: y1, a: rand(0, TAU), r0: s * .8, r1: s * rand(1.5, 2.2), w: 8 * u, fill: "#a8fff6" });
      },
      fire(n = 5) { const [x, y] = at("foe"); spray("flame", Math.min(12, 3 + n), x, y + 40 * u, 420, () => ({ size: rand(16, 32) * u })); },
      burst(n = 5) { const [x, y] = at("foe"), s = Math.min(230, 90 + n * 5) * u; add("star", .42, { x, y, size: s, spikes: 12, turn: rand(0, 1), fill: "#ef3f2d", core: "#ffd31e" }); add("ring", .4, { x, y, r0: s * .4, r1: s * 1.7, w: 18 * u, fill: "#ff9d1c" }); if (!calm()) spray("flame", Math.min(16, 5 + n), x, y, 640, () => ({ size: rand(18, 38) * u })); },
      bolt(n = 5) { const [x0, y0] = at("foe"), x = x0 + rand(-44, 44) * u, y = y0 + rand(-20, 50) * u; add("bolt", .26, { x, y, x0: x + rand(-90, 90) * u, y0: -30, w: Math.min(26, 9 + n * .7) * u, fill: "#ffe93d", seed: rand(0, 9) }); add("star", .22, { x, y, size: (40 + n * 2) * u, spikes: 7, turn: rand(0, 1), fill: "#a57be8", core: "#fffbd0" }); },
      ice(n = 3) { const [x, y] = at("foe"); if (!calm()) spray("shard", Math.min(10, 3 + n), x, y, 380, () => ({ size: rand(22, 42) * u })); },
      freeze() { const [x, y] = at("foe"); add("ring", .5, { x, y, r0: 40 * u, r1: 330 * u, w: 26 * u, fill: "#9ce1ff" }); if (!calm()) spray("shard", 18, x, y, 720, () => ({ size: rand(30, 62) * u })); },
      thaw() { const [x, y] = at("foe"); if (!calm()) spray("shard", 14, x, y, 560, () => ({ size: rand(30, 58) * u })); },
      rock(n = 5) { const [x, y] = at("foe"); add("star", .26, { x, y, size: Math.min(150, 50 + n * 3) * u, spikes: 8, turn: rand(0, 1), fill: "#e0b877", core: "#fff0cf" }); if (!calm()) spray("chunk", Math.min(9, 3 + n / 2), x, y, 520, () => ({ size: rand(9, 18) * u, fill: "#a8743f" })); },
      wind(n = 1) { const [x0, y0] = at("hero"), [x1] = at("foe"); for (let i = 0; i < 2; i++) add("gust", .38, { x: x0 + 40 * u, x1: x1 + 60 * u, y: y0 + rand(-90, 50) * u, w: rand(7, 13) * u, wave: rand(10, 26) * u, phase: rand(0, 6), fill: i ? "#ffffff" : "#8be6d8" }); },
      steam(n = 10) { api.burst(n); api.freeze(); },
      shield(n = 5) { const [x, y] = at("hero"); add("wall", .42, { x, y, size: Math.min(130, 62 + n * 2) * u, fill: "#3f7bff" }); },
      // 補血：綠十字往上飄
      heal(n = 3) { const [x, y] = at("hero"); add("ring", .5, { x, y, r0: 40 * u, r1: 190 * u, w: 15 * u, fill: "#5fe07a" }); for (let i = 0; i < Math.min(9, 4 + n); i++) add("plus", rand(.5, .85), { x: x + rand(-90, 90) * u, y: y + rand(0, 90) * u, vy: -rand(120, 260) * u, size: rand(13, 24) * u }); },
      muscle(n = 1) { const [x, y] = at("hero"); add("ring", .45, { x, y, r0: 60 * u, r1: 260 * u, w: 22 * u, fill: "#ff5a4a" }); for (let i = 0; i < 12; i++) add("line", .4, { x, y, a: i / 12 * TAU, r0: 80 * u, r1: (190 + n * 12) * u, w: 11 * u, fill: "#ffcf1f" }); },
      // 火從倒下的那隻跳到下一隻
      leap(from) { const a = spots.foes[from], b = spots.foes[target]; if (!a || !b || calm()) return; for (let i = 0; i < 9; i++) add("flame", .45, { x: a[0] * W + rand(-30, 30) * u, y: a[1] * H + rand(-20, 60) * u, vx: (b[0] - a[0]) * W / .42, vy: -520 * u, g: 2400 * u, size: rand(24, 40) * u, phase: rand(0, 9) }); },
      down() { const [x, y] = at("foe"); add("star", .4, { x, y, size: 150 * u, spikes: 11, turn: rand(0, 1), fill: "#ffcf1f", core: "#fffdf5" }); add("ring", .45, { x, y, r0: 50 * u, r1: 260 * u, w: 22 * u, fill: "#fffdf5" }); },
      ko() { const mine = target, [x, y] = at("foe"); for (let i = 0; i < 4; i++) later(i * 110, () => { target = mine; api.punch(26 + i * 6); add("ring", .5, { x, y, r0: 60 * u, r1: (260 + i * 110) * u, w: 24 * u, fill: i % 2 ? "#ffcf1f" : "#fffdf5" }); }); },
    };
    return api;
  }
  globalThis.HeroMakerBattleFx = Object.freeze({ mount });
})();
