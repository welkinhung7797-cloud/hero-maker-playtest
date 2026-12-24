// 三幕的場景：體育館、街上、畢業考會場。漫畫線稿＋平塗，比人物淡一階，人才跳得出來。
// wall＝地板線以上（底邊對齊地板），floor＝地板線以下
(() => {
  "use strict";
  const T = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
  const R = (x, y, w, h, fill, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
  const P = (d, fill = "none", more = "") => `<path d="${d}" fill="${fill}" ${more}/>`;
  const C = (x, y, r, fill, more = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const L = (list, width = 3) => `<g fill="none" stroke-width="${width}">${list.map(d => `<path d="${d}"/>`).join("")}</g>`;
  const word = (x, y, size, text, fill, more = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" stroke="none" text-anchor="middle" font-weight="900" font-family="'Hero Gothic','Noto Sans TC',sans-serif" ${more}>${text}</text>`;
  const none = 'stroke="none"';
  // 網點：從一角散開，越遠越小
  const dots = (x0, y0, color, dir = 1, cols = 16, rows = 9, gap = 15) => `<g fill="${color}" stroke="none">${T(cols, i => T(rows, j => { const r = 6.2 * (1 - i / cols) * (1 - j / rows * .55) - .5; return r > .7 ? `<circle cx="${(x0 + dir * (i + (j % 2) / 2) * gap).toFixed(1)}" cy="${y0 + j * gap * .87}" r="${r.toFixed(1)}"/>` : ""; }))}</g>`;
  const wrap = (id, box, ink, body, fit) => `<svg class="scenery ${id}" viewBox="0 0 1000 ${box}" preserveAspectRatio="${fit}" aria-hidden="true"><g stroke="${ink}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;

  // ── 第一幕：訓練所的舊體育館 ──
  const window1 = x => `${R(x, 34, 138, 104, "#fff6c9")}${P(`M${x} 138 L${x + 52} 34 H${x + 86} L${x + 34} 138 Z`, "#ffffff", none)}${P(`M${x + 70} 138 L${x + 112} 34 H${x + 124} L${x + 82} 138 Z`, "#ffffff", none)}${R(x, 34, 138, 104, "none", 'stroke-width="5"')}${L([`M${x + 46} 34 V138`, `M${x + 92} 34 V138`, `M${x} 82 H${x + 138}`], 4)}${R(x - 6, 138, 150, 9, "#ffffff")}`;
  const locker = (x, c, more = "") => `${R(x, 172, 42, 148, c)}${L([`M${x + 9} 188 h24 M${x + 9} 196 h24 M${x + 9} 204 h24`, `M${x + 33} 244 v14`], 3)}${more}`;
  const gym = `${R(-10, 0, 1020, 330, "#9fd0f7", none)}${R(-10, 0, 1020, 20, "#7db9ec", none)}${T(12, i => R(i * 90 - 14, 0, 12, 20, "#6aa7de", none))}
    ${P("M190 0 L330 320 H80 L120 0 Z M470 0 L640 320 H420 L410 0 Z M740 0 L960 320 H740 L690 0 Z", "#c4e4fc", none)}${dots(0, 24, "#83bdee")}${dots(1000, 24, "#83bdee", -1)}
    ${[60, 236, 626, 802].map(window1).join("")}
    ${R(-10, 214, 1020, 110, "#f4e3b8", none)}${R(-10, 204, 1020, 14, "#e2483f")}${T(21, i => P(`M${i * 50 + 4} 219 V322`, "none", 'stroke="#d9c08a" stroke-width="3"'))}
    <g>${T(9, i => R(22, 176 + i * 16, 128, 6, "#d98f4a", 'stroke-width="2.4"'))}${R(16, 162, 10, 160, "#b86f34")}${R(80, 162, 10, 160, "#b86f34")}${R(146, 162, 10, 160, "#b86f34")}</g>
    <g>${P("M408 30 V52 M592 30 V52", "none", 'stroke-width="4"')}${P("M392 50 Q500 72 608 50 L604 112 Q500 134 396 112 Z", "#e2483f", 'stroke-width="4"')}<path id="hm-bn" d="M400 91 Q500 113 600 91" stroke="none" fill="none"/><text font-size="26" font-weight="900" fill="#fff6c9" stroke="none" font-family="'Hero Gothic','Noto Sans TC',sans-serif"><textPath href="#hm-bn" startOffset="50%" text-anchor="middle">歡迎唯一的新人</textPath></text></g>
    <g>${R(446, 142, 108, 58, "#ffffff", 'stroke-width="4"')}${R(478, 162, 44, 30, "none", 'stroke="#e2483f" stroke-width="4"')}<ellipse cx="500" cy="200" rx="25" ry="6" fill="none" stroke="#e2483f" stroke-width="5"/>${L(["M478 203 L488 236 M490 205 L496 238 M510 205 L504 238 M522 203 L512 236", "M481 214 L518 214 M485 226 L515 226"], 2)}</g>
    ${locker(872, "#5b8fe0")}${locker(914, "#4c80d2")}${locker(956, "#5b8fe0")}${P("M868 172 h134", "none", 'stroke-width="5"')}
    <g>${P("M880 172 q2 -22 20 -22 h22 q14 0 18 22 Z", "#ffcf4a")}${P("M892 152 q10 -14 20 0", "none")}${C(964, 154, 18, "#f08a3c")}${L(["M946 154 h36 M964 136 v36 M951 142 q12 12 0 24 M977 142 q-12 12 0 24"], 2.4)}</g>
    <g>${P("M176 262 h86 v-26 h-86 Z", "#e2483f")}${P("M170 288 h98 v-26 h-98 Z", "#5b8fe0")}${P("M164 322 h110 v-34 h-110 Z", "#ffcf4a")}${L(["M206 300 h26"], 5)}</g>`;
  const gymFloor = `${R(-10, 0, 1020, 420, "#f7bd55", none)}${T(25, i => { const x = (i - 12) * 46 + 500, far = (i - 12) * 104 + 500; return P(`M${x} 0 L${far} 420`, "none", 'stroke="#e09f35" stroke-width="3"'); })}${T(20, i => { const y = 14 + (i * 97) % 300, k = 1 + y / 420 * 1.26, x = 500 + ((i * 7) % 24 - 12) * 46 * k; return P(`M${x} ${y} h${46 * k}`, "none", 'stroke="#e09f35" stroke-width="3"'); })}
    ${P("M-10 34 H1010", "none", 'stroke="#fff6dc" stroke-width="9"')}<ellipse cx="500" cy="34" rx="210" ry="46" fill="none" stroke="#fff6dc" stroke-width="9"/>${R(-10, 0, 1020, 9, "#c67f2a", none)}${dots(0, 150, "#ffd27a")}${dots(1000, 150, "#ffd27a", -1)}`;

  // ── 第二幕：傍晚的街上 ──
  const block = (x, w, h, c, lit, seed) => `${R(x, 320 - h, w, h + 4, c)}${T(Math.floor(h / 30), r => T(Math.floor(w / 24), k => (r * 7 + k * 5 + seed) % 4 ? R(x + 9 + k * 24, 332 - h + r * 28, 12, 15, (r * 3 + k + seed) % 5 < 2 ? lit : "#0002", none) : ""))}`;
  const town = `${R(-10, 0, 1020, 330, "#ffb45e", none)}${R(-10, 0, 1020, 60, "#ff8d56", none)}${P("M-10 60 Q120 40 250 62 T500 58 T760 64 T1010 54 V112 Q860 126 700 110 T380 116 T-10 108 Z", "#ffa055", none)}${C(500, 190, 96, "#ffe28a", none)}${C(500, 190, 74, "#fff3bd", none)}${dots(0, 8, "#ff7c4d")}${dots(1000, 8, "#ff7c4d", -1)}
    <g opacity=".75">${block(-6, 76, 196, "#e8705a", "#ffd98a", 1)}${block(92, 64, 158, "#ee7d5e", "#ffd98a", 3)}${block(318, 70, 170, "#ee7d5e", "#ffd98a", 2)}${block(612, 66, 182, "#e8705a", "#ffd98a", 4)}${block(840, 92, 208, "#ee7d5e", "#ffd98a", 0)}</g>
    ${block(40, 96, 128, "#b94a5a", "#ffe7a0", 2)}${block(906, 104, 142, "#b94a5a", "#ffe7a0", 1)}
    <g>${R(150, 178, 190, 146, "#f6e7c4")}${R(168, 236, 70, 88, "#7fb8d8")}${P("M168 300 L214 236 M196 324 L238 262", "none", 'stroke="#fff" stroke-width="5"')}${R(254, 236, 66, 60, "#7fb8d8")}${T(8, i => P(`M${146 + i * 25} 206 h25 v24 q-12.5 12 -25 0 Z`, i % 2 ? "#ffffff" : "#2f8f7a"))}${R(158, 158, 174, 42, "#2f8f7a")}${word(245, 187, 20, "二十四小時健身房", "#fff")}</g>
    <g>${R(676, 160, 216, 164, "#7c2d45")}${R(696, 240, 84, 84, "#3b1830")}${R(794, 240, 80, 50, "#ffcf6a")}${P("M690 240 h188 v14 h-188 Z", "#c8392f")}${R(664, 134, 240, 62, "#d9342f", 'stroke-width="4"')}${word(784, 178, 36, "怪人火鍋", "#ffe28a")}${R(706, 262, 64, 40, "#fff6dc", 'transform="rotate(-6 738 282)"')}${word(738, 279, 13, "準備拆掉", "#c8392f", 'transform="rotate(-6 738 282)"')}${word(738, 294, 13, "對面那間", "#c8392f", 'transform="rotate(-6 738 282)"')}${C(684, 220, 13, "#ff6a4a")}${C(888, 220, 13, "#ff6a4a")}</g>
    <g>${R(428, 92, 9, 232, "#5b3148")}${R(404, 104, 58, 8, "#5b3148")}${L(["M-10 86 Q210 128 406 108 M462 108 Q730 140 1010 78", "M-10 104 Q210 146 406 112 M462 112 Q730 160 1010 98"], 2.6)}${P("M560 324 V206 q0 -20 22 -20 h12", "none", 'stroke-width="8"')}${P("M586 178 h36 l8 18 h-52 Z", "#fff3bd")}</g>
    ${R(-10, 306, 1020, 20, "#d9c7b8")}`;
  const townFloor = `${R(-10, 0, 1020, 420, "#8f86a8", none)}${R(-10, 0, 1020, 26, "#d9c7b8")}${T(15, i => P(`M${i * 72 - 20} 0 l${(i - 7) * 5} 26`, "none", 'stroke="#b7a391" stroke-width="3"'))}${T(9, i => { const x = 500 + (i - 4) * 118, k = 500 + (i - 4) * 230; return P(`M${x - 34} 46 h68 L${k + 66} 420 h-132 Z`, "#c9c1d6", none); })}${dots(0, 60, "#a59dbd")}${dots(1000, 60, "#a59dbd", -1)}`;

  // ── 第三幕：畢業考會場 ──
  const fan = (x, y, c, i) => `${P(`M${x - 21} ${y + 42} q-2 -24 21 -24 t21 24 Z`, c)}${C(x, y + 8, 14, c)}${i % 4 === 1 ? P(`M${x + 16} ${y + 20} L${x + 24} ${y - 14}`, "none", 'stroke-width="7"') : ""}`;
  const hall = `${R(-10, 0, 1020, 330, "#5a3d9e", none)}${R(-10, 0, 1020, 70, "#45308a", none)}
    ${P("M120 -10 L20 320 H300 Z M360 -10 L300 320 H520 Z M640 -10 L480 320 H700 Z M880 -10 L700 320 H980 Z", "#7a5cc4", 'stroke="none" opacity=".75"')}${dots(0, 6, "#3d2a7c")}${dots(1000, 6, "#3d2a7c", -1)}
    ${T(23, i => fan(i * 46 - 8, 196 + (i % 3) * 5, ["#8f73d0", "#8468c6", "#9a80d8"][i % 3], i))}${T(21, i => fan(i * 50 + 6, 232 + (i % 2) * 6, ["#6a4db4", "#7455bd"][i % 2], i + 1))}
    <g>${R(60, 150, 126, 46, "#fff6dc", 'transform="rotate(-5 120 170)"')}${word(122, 182, 25, "不要緊張", "#c8392f", 'transform="rotate(-5 120 170)"')}${R(796, 146, 150, 46, "#ffcf4a", 'transform="rotate(4 870 170)"')}${word(871, 178, 25, "便當先留著", "#2a1a50", 'transform="rotate(4 870 170)"')}</g>
    <g transform="translate(-96 0)">${P("M420 -4 V30 M580 -4 V30", "none", 'stroke-width="6"')}${R(372, 28, 256, 124, "#241645", 'stroke-width="6"')}${R(384, 40, 232, 100, "#33205f", none)}${word(500, 88, 42, "畢業考", "#ffcf4a")}${word(500, 126, 26, "通過率 3%", "#ff8d86")}${T(9, i => C(384 + i * 29, 28, 5, i % 2 ? "#ffcf4a" : "#fff6dc", 'stroke-width="2"'))}</g>
    ${P("M-10 -10 H150 Q120 120 34 176 Q56 250 40 324 H-10 Z", "#c62f3b", 'stroke-width="4"')}${P("M1010 -10 H850 Q880 120 966 176 Q944 250 960 324 H1010 Z", "#c62f3b", 'stroke-width="4"')}${L(["M40 -10 Q36 90 -2 150 M94 -10 Q84 90 18 166", "M960 -10 Q964 90 1002 150 M906 -10 Q916 90 982 166"], 3)}${P("M14 168 q16 14 34 4", "none", 'stroke="#ffcf4a" stroke-width="9"')}${P("M986 168 q-16 14 -34 4", "none", 'stroke="#ffcf4a" stroke-width="9"')}
    ${R(-10, 284, 1020, 40, "#2c1b57")}${T(26, i => C(i * 40 + 4, 304, 6, "#ffcf4a", 'stroke-width="2"'))}`;
  const hallFloor = `${R(-10, 0, 1020, 420, "#e0463f", none)}${P("M-10 0 H300 L110 420 H-10 Z M700 0 H1010 V420 H890 Z", "#c9363a", none)}${P("M300 0 L110 420 M700 0 L890 420", "none", 'stroke="#ffcf4a" stroke-width="10"')}${R(-10, 0, 1020, 9, "#8e2230", none)}<ellipse cx="500" cy="60" rx="240" ry="44" fill="#ee6a56" stroke="none"/>${dots(0, 120, "#b32c34")}${dots(1000, 120, "#b32c34", -1)}`;

  const SETS = { 1: [gym, gymFloor, "#2b5c94", "#a3641c"], 2: [town, townFloor, "#5b2740", "#5d5478"], 3: [hall, hallFloor, "#1f1242", "#8e2230"] };
  const wall = act => wrap("wall", 320, SETS[act][2], SETS[act][0], "xMidYMax slice"), floor = act => wrap("floor", 420, SETS[act][3], SETS[act][1], "xMidYMin slice");
  globalThis.HeroMakerScenery = Object.freeze({ wall, floor, stage: act => `<div class="set act${act}"><div class="set-wall">${wall(act)}</div><div class="set-floor">${floor(act)}</div></div>` });
})();
