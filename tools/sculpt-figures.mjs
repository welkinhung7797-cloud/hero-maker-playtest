// 狂爪與天鋼的 Q 版公仔。node tools/sculpt-figures.mjs [只烤哪些零件] → assets/models/figures.bin
// 座標：head＝頭心、y 往上、臉朝 z；torso＝骨盆在 0、脖子在 .5；四肢＝起點關節在 0、y 往末端、z 朝外側或前面；foot＝腳踝在 0
import { readFileSync, writeFileSync } from "node:fs";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { cpus } from "node:os";
import * as K from "./sculpt-kit.mjs";
import cast from "./sculpt-cast.mjs";
const { ell, ball, box, cap, turned, tube, poly, curve, front, frontX, plate, tuft, uni, both, cut, grow, mirror, move, spin, size, abs, max, min, hypot, sin, cos, PI, smax } = K;
const parts = [], part = (id, seg, mat, kits, f, h = .02, more = {}) => parts.push({ id, seg, mat, kits: kits.split(" "), f, h, ...more });
const band = (pts, w) => (x, y) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = pts[i], [c, e] = pts[i + 1], dx = c - a, dy = e - b, t = K.clamp(((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy), 0, 1); d = min(d, hypot(x - a - dx * t, y - b - dy * t)); } return d - w; };
const lens = (x0, y0, x1, y1, w) => { const L = hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L; return poly([0, .15, .4, .7, 1, .7, .4, .15].map((t, i) => { const s = i > 4 ? -1 : 1, k = i === 0 || i === 4 ? 0 : w * [0, .75, 1, .62][min(i, 8 - i)]; return [x0 + (x1 - x0) * t + nx * k * s, y0 + (y1 - y0) * t + ny * k * s]; })); };
const slabY = (lo, hi) => (x, y, z) => max(lo - y, y - hi), hexa = (r, [cx, cy]) => (x, y) => { const a = abs(x - cx), b = abs(y - cy); return max(b * .866 + a * .5, a) - r; };
const discZ = (c, r, half, round = .008) => (x, y, z) => { const a = hypot(x - c[0], y - c[1]) - r + round, b = abs(z - c[2]) - half + round; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - round; };
const discY = (c, r, half, round = .008) => { const f = discZ([c[0], -c[2], c[1]], r, half, round); return (x, y, z) => f(x, -z, y); }, discX = (c, r, half, round = .008) => { const f = discZ([c[1], c[2], c[0]], r, half, round); return (x, y, z) => f(y, z, x); };
const hexZ = (c, r, half, round = .01) => { const p = hexa(r, c); return (x, y, z) => { const a = p(x, y) + round, b = abs(z - c[2]) - half + round; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - round; }; };

// 鋼爪：四個刀面（刀背厚、刀刃薄），每一面自己的法線，稜線才利
function blades(list, k) {
  const P = [], N = [], I = [], steps = 16;
  for (const [x0, fan, long] of list) {
    const ring = t => { const y = .15 + long * k * t, c = .088 - .15 * t * t * k, w = (.058 * (1 - t ** 2.4) + .012 * sin(min(t * 6, PI)) + .001) * k ** .5, th = .019 * (1 - t * .72) * (t > .999 ? .1 : 1), x = x0 + sin(fan) * long * k * t; return [[x, y, c + w], [x + th, y, c + w * .28], [x, y, c - w * 1.05], [x - th, y, c + w * .28]]; };
    for (let f = 0; f < 4; f++) { const start = P.length;
      for (let s = 0; s <= steps; s++) { const a = ring(s / steps), b = ring(min(s / steps + .01, 1.01)), p = a[f], q = a[(f + 1) % 4], up = b[f].map((v, i) => v - p[i]), across = q.map((v, i) => v - p[i]); let n = [across[1] * up[2] - across[2] * up[1], across[2] * up[0] - across[0] * up[2], across[0] * up[1] - across[1] * up[0]]; const l = hypot(...n) || 1; n = n.map(v => -v / l); const mid = [(p[0] + q[0]) / 2 - x0 - sin(fan) * long * k * s / steps, 0, (p[2] + q[2]) / 2 - a[0][2] * .5 - a[2][2] * .5]; if (n[0] * mid[0] + n[2] * mid[2] < 0) n = n.map(v => -v); P.push(p, q); N.push(n, n); }
      for (let s = 0; s < steps; s++) { const a = start + s * 2, tri = [a, a + 1, a + 3, a, a + 3, a + 2]; const [A, B, C] = tri.map(i => P[i]), u = B.map((v, i) => v - A[i]), w = C.map((v, i) => v - A[i]), g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], n = N[a]; I.push(...(g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0 ? [a, a + 3, a + 1, a, a + 2, a + 3] : tri)); } }
  }
  return { P, N, I };
}

// ════════ 狂爪 ════════
{
  const skull = uni(.18, ell([0, .07, -.03], [.54, .49, .5]), box([0, -.23, .1], [.3, .2, .27], .15));
  for (const kits of ["claw3", "claw2", "claw1 kid"]) part(`face${kits[4] ?? ""}${kits.length}`, "head", "face", kits, uni(.05, skull, ell([0, -.115, .485], [.05, .05, .07])), .03);
  const mouth = poly(curve([[-.4, -.13], [-.24, -.105], [-.1, -.17], [0, -.1], [.1, -.17], [.24, -.105], [.4, -.13], [.43, -.28], [.32, -.5], [0, -.62], [-.32, -.5], [-.43, -.28]], 5));
  const cowl = cut(.012, grow(skull, .04), front(mouth, 0));
  part("cowl", "head", "black", "claw3", cowl, .022);
  part("piping", "head", "red", "claw3", both(.006, grow(skull, .056), (x, y, z) => max(abs(mouth(x, y) + .004) - .016, .02 - z)), .014);
  const eye = poly(curve([[.06, -.005], [.13, -.055], [.27, -.05], [.375, .03], [.43, .2], [.25, .125], [.13, .06]], 4)), brow = poly(curve([[.0, .03], [.07, .03], [.25, .15], [.44, .235], [.52, .36], [.36, .3], [.18, .22], [.0, .13]], 4));
  part("brow", "head", "black", "claw3", both(.02, grow(skull, .088), frontX(brow, 0)), .015);
  part("eyes", "eyes", "eye", "claw3", both(.008, grow(skull, .056), frontX(eye, 0)), .013);
  part("pupil", "eyes", "pupil", "claw3", both(.003, grow(skull, .066), frontX(lens(.235, -.075, .262, .15, .019), 0)), .009);
  part("shine", "eyes", "hot", "claw3", both(.003, grow(skull, .071), frontX((x, y) => hypot(x - .295, y - .045) - .02, 0)), .009);
  part("war", "head", "red", "claw3", both(.004, grow(skull, .052), frontX((x, y) => min(lens(.2, -.085, .5, .02, .017)(x, y), lens(.29, -.115, .52, -.045, .014)(x, y)), 0)), .011);
  // 耳朵：往後掃的獸耳
  const lobe = (r, dz, k) => tuft([.37, .3, -.1 + dz], [.52, .5, -.14 + dz], [.6 * (k > .9 ? 1 : .96), .66 * k, -.46 + dz], r, .5, [.8, -.6, .2], .6);
  part("ears", "head", "black", "claw3", mirror(uni(.06, lobe(.2, 0, 1), ell([.36, .3, -.12], [.15, .14, .13]))), .012, { err: .0014 });
  part("earIn", "head", "charcoal", "claw3", mirror(tuft([.42, .36, .0], [.52, .5, -.03], [.59, .6, -.3], .11, .36, [.8, -.6, .2], .65)), .015);
  // 白鬃：平頭哥的招牌白背
  const mane = [[], []], ring = (a, r, x) => [x, .06 + sin(a) * r, -.03 + cos(a) * r];
  for (const [deg, len, r, up] of [[50, .42, .12, .3], [68, .62, .16, .36], [90, .7, .18, .36], [114, .72, .19, .32], [140, .72, .19, .27], [168, .7, .19, .22], [196, .64, .18, .2], [222, .5, .16, .2]]) {
    const a = deg * PI / 180, lock = (x, k, s) => { const sag = 1 - x * x * .9; mane[deg < 130 ? 0 : 1].push(tuft(ring(a, .42 * sag, x), ring(a + len * .45 * k, (.6 + up * .35 * k) * sag, x * 1.25), ring(a + len * k, (.6 + up * k) * sag, x * 1.5), r * s, .7, [1, 0, 0], .7)); };
    lock(0, 1, 1); if (deg > 60) for (const s of [-1, 1]) lock(.13 * s, .84, .84); if (deg > 80) for (const s of [-1, 1]) lock(.25 * s, .66, .68);
  }
  part("mane", "head", "fur", "claw3", uni(.022, ...mane[0]), .022); part("maneBack", "head", "fur", "claw3", uni(.022, ...mane[1]), .024);
  part("burns", "head", "hair", "claw3 claw2", mirror(uni(.02, tuft([.46, .02, .1], [.55, -.14, .24], [.42, -.34, .36], .1, .55, [0, .3, 1]), tuft([.47, -.06, .02], [.56, -.26, .14], [.43, -.5, .27], .11, .55, [0, .3, 1]), tuft([.44, -.12, -.1], [.54, -.38, -.02], [.42, -.6, .1], .11, .55, [0, .3, 1]))), .02);
  // 沒面罩時的頭髮
  const wild = [], cap0 = cut(.03, grow(skull, .05), front(poly(curve([[-.47, .02], [-.42, .24], [-.2, .3], [-.05, .21], [.12, .31], [.4, .25], [.47, .02], [.6, -.8], [-.6, -.8]], 4)), -.02), slabY(-9, -.2));
  for (const [x, y, z, tx, ty, tz, r] of [[.26, .42, .2, .5, .82, .1, .17], [.4, .28, .05, .84, .56, -.1, .17], [.44, .1, -.1, .88, .16, -.3, .16], [.3, .4, -.2, .56, .74, -.44, .18], [.36, .1, -.36, .68, .12, -.76, .17], [.26, -.12, -.38, .46, -.34, -.72, .16]]) for (const s of [-1, 1]) wild.push(tuft([s * x * .8, y * .85, z * .85], [s * (x + tx) / 2 * 1.02, (y + ty) / 2 + .06, (z + tz) / 2 + .03], [s * tx, ty, tz], r, .6, [s * .5, -.6, .4], .75));
  part("wild", "head", "hair", "claw2", uni(.03, cap0, ...wild, tuft([0, .3, -.36], [0, .4, -.7], [0, .3, -.92], .2, .7), tuft([-.16, .36, .36], [-.3, .36, .54], [-.34, .16, .56], .1, .6, [1, .2, 0]), tuft([.2, .4, .34], [.32, .36, .52], [.36, .2, .53], .09, .6, [1, .2, 0])), .025);
  part("streak", "head", "fur", "claw2", uni(.03, tuft([0, .4, .34], [-.02, .72, .4], [.06, .92, .12], .15, .7), tuft([.02, .46, .1], [0, .86, .1], [.04, .98, -.26], .16, .7), tuft([0, .4, .36], [.06, .46, .58], [-.08, .24, .62], .1, .6)), .022);

  // 身體
  const torso = uni(.07, ell([0, .33, -.005], [.275, .19, .175]), mirror(ell([.115, .365, .085], [.14, .1, .1])), mirror(cap([.06, .47, -.02], [.27, .42, -.02], .075, .085)), ell([0, .13, 0], [.195, .17, .145]), ell([0, .0, 0], [.205, .12, .155]));
  const pecLine = (x, y, z) => max(hypot(x, (y - .36) * .16) - .012, .05 - z);
  const suit = cut(.03, torso, pecLine);
  part("suit", "torso", "black", "claw3", suit, .018);
  part("vest", "torso", "navy", "claw2", cut(.012, suit, front(poly([[-.12, .6], [0, .3], [.12, .6]]), 0)), .018);
  part("skinChest", "torso", "skin", "claw2", grow(suit, -.012), .02);
  const absBlocks = []; for (const s of [-1, 1]) for (const [y, w] of [[.225, .05], [.155, .05], [.09, .044]]) absBlocks.push(box([s * .053, y, .135], [w * .88, .03, .035], .024));
  part("abs", "torso", "charcoal", "claw3", both(.01, uni(0, ...absBlocks), grow(torso, .018)), .013);
  part("slash", "torso", "red", "claw3", both(.004, grow(suit, .013), front((x, y) => min(lens(-.25, .47, .02, .24, .02)(x, y), lens(-.17, .5, .13, .245, .024)(x, y), lens(-.07, .5, .21, .275, .02)(x, y)), 0)), .011);
  part("flank", "torso", "red", "claw3", both(.004, grow(suit, .012), mirror((x, y, z) => { let d = 9; for (let i = 0; i < 3; i++) d = min(d, lens(.05, .115 + i * .07, .19, .165 + i * .07, .016)(abs(z) < .16 ? .19 - (z + .04) : 9, y)); return max(d, .09 - x); })), .012);
  part("belt", "torso", "leather", "claw3 claw2", both(.012, grow(torso, .042), slabY(.02, .078)), .012);
  const buckle = box([0, .048, .178], [.062, .044, .022], .014);
  part("buckle", "torso", "steel", "claw3 claw2", buckle, .01);
  part("buckleMark", "torso", "red", "claw3 claw2", both(.002, grow(buckle, .006), front((x, y) => min(...[-.03, 0, .03].map(o => lens(o + .012, .08, o - .012, .016, .008)(x, y))), .19)), .006);
  // 白色毛領
  const fur = [tube([0, .475, -.015], .17, .065, .82, .8)];
  for (let i = 0; i < 15; i++) { const a = (i + .5) / 15 * PI * 2, sx = sin(a), cz = cos(a), ahead = max(cz, 0), wide = .335 + .12 * abs(sx), r = .1 - .02 * ahead; if (ahead > .96) continue; fur.push(tuft([sx * .15, .49, cz * .12 - .015], [sx * (wide * .92), .55 - .05 * ahead, cz * (.21 + .02 * ahead) - .02], [sx * (wide + .11 * abs(sx)), .385 - .09 * ahead - .06 * max(-cz, 0), cz * .32 - .02], r, .62, [cz, .2, -sx], .8)); }
  part("collar", "torso", "fur", "claw3", uni(.02, ...fur), .018);
  part("collarUnder", "torso", "furDark", "claw3", uni(.02, ...Array.from({ length: 11 }, (_, i) => { const a = (i + 1) / 12 * PI * 2, sx = sin(a), cz = cos(a); return tuft([sx * .14, .47, cz * .1 - .02], [sx * .36, .47, cz * .21 - .02], [sx * .47, .31, cz * .3 - .03], .085, .6, [cz, .2, -sx], .8); }).filter((_, i) => i > 0 && i < 10)), .02);
  // 哨子
  part("cord", "torso", "gold", "claw2", spin(tube([0, .43, .035], .125, .011, .9), "x", .5, [0, .43, .03]), .01);
  part("whistle", "torso", "gold", "claw2", uni(.01, discX([0, .27, .2], .035, .024), box([0, .292, .245], [.018, .013, .035], .008)), .009);

  // 手
  part("upperArm", "upper", "skin", "claw3 claw2", uni(.045, ell([0, .015, 0], [.142, .135, .138]), ell([0, .125, -.045], [.095, .098, .085]), ell([0, .12, .055], [.098, .092, .092]), cap([0, 0, 0], [0, .22, 0], .08, .072)), .018);
  part("foreArm", "fore", "skin", "claw3 claw2", uni(.04, ball([0, 0, 0], .08), ell([0, .08, .012], [.1, .11, .098]), cap([0, .05, 0], [0, .22, 0], .08, .07)), .018);
  const cuff = turned([[.045, .085], [.03, .145], [.055, .158], [.1, .134], [.17, .118], [.235, .124], [.245, .09]], .01);
  part("cuff", "fore", "black", "claw3", uni(.012, cuff, ...[[.075, .17], [.125, .15], [.172, .13]].map(([y, r]) => tuft([0, y + .03, r * .72], [0, y + .015, r + .04], [0, y - .06, r + .1], .036, .5, [0, 1, 0]))), .015);
  part("cuffTrim", "fore", "red", "claw3", uni(0, tube([0, .043, 0], .15, .0145), tube([0, .215, 0], .121, .013)), .011);
  part("wrap", "fore", "wrap", "claw2", uni(.008, ...[.12, .152, .184, .214].map((y, i) => spin(tube([0, y, 0], .078 - i * .001, .02), "x", i % 2 ? .12 : -.1, [0, y, 0]))), .012);
  const knuckles = [-.078, -.026, .026, .078];
  const fist = uni(.02, box([0, .085, .005], [.108, .075, .085], .05), ...knuckles.map(x => cap([x, .14, .055], [x, .148, -.055], .036, .034)), ...knuckles.map(x => cap([x, .14, -.062], [x, .075, -.085], .031, .029)), cap([.11, .06, -.03], [.045, .115, -.112], .035, .031), cap([0, -.03, 0], [0, .05, 0], .062, .07));
  part("fist", "hand", "glove", "claw3", fist, .013); part("fistBare", "hand", "skin", "claw2", fist, .013);
  part("knucklePlate", "hand", "red", "claw3", cut(.006, uni(.01, box([0, .11, .09], [.098, .058, .022], .02), ...[-.062, 0, .062].map(x => box([x, .145, .092], [.024, .034, .03], .014))), (x, y, z) => max(abs(abs(x) - .031) - .005, .105 - z)), .01);
  for (const [kit, k] of [["claw3", 1], ["claw2", .82]]) part(kit === "claw3" ? "claws" : "clawsYoung", "claw", "blade", kit, null, 0, { raw: () => blades([[-.062, -.14, .6], [0, 0, .68], [.062, .14, .6]], k) });
  part("clawRoot", "hand", "gold", "claw3", uni(0, ...[-.062, 0, .062].map(x => box([x, .175, .082], [.026, .016, .042], .01))), .009);

  // 腿
  part("thigh", "thigh", "black", "claw3", uni(.04, ell([0, .07, 0], [.128, .15, .13]), cap([0, .02, 0], [0, .24, 0], .1, .085)), .018);
  part("thighStripe", "thigh", "red", "claw3", (() => { const base = uni(.04, ell([0, .07, 0], [.128, .15, .13]), cap([0, .02, 0], [0, .24, 0], .1, .085)); return both(.005, grow(base, .01), (x, y, z) => max(lens(-.1, 0, .22, 0, .05)(y, z), .02 - x)); })(), .013);
  part("shorts", "thigh", "navy", "claw2", uni(.02, uni(.04, ell([0, .07, 0], [.134, .15, .136]), cap([0, .02, 0], [0, .16, 0], .105, .115)), ...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * PI * 2; return tuft([sin(a) * .09, .15, cos(a) * .09], [sin(a) * .108, .2, cos(a) * .108], [sin(a) * .11, .25, cos(a) * .11], .045, .5, [cos(a), 0, -sin(a)]); })), .018);
  part("shinSkin", "shin", "skin", "claw2", uni(.03, ball([0, 0, 0], .085), ell([0, .07, -.015], [.088, .1, .09])), .02);
  const boot = turned([[-.005, .06], [-.02, .125], [.02, .142], [.07, .128], [.15, .118], [.22, .124], [.26, .1]], .012);
  part("boot", "shin", "black", "claw3", boot, .016);
  part("bootLow", "shin", "leather", "claw2", turned([[.08, .06], [.07, .118], [.1, .126], [.16, .112], [.22, .118], [.26, .1]], .012), .016);
  part("bootCuff", "shin", "red", "claw3", uni(.014, both(.008, grow(boot, .014), (x, y, z) => max(y - .045 - .03 * max(z, 0) / .1, -y - .03)), tuft([0, .03, .115], [0, -.04, .165], [0, -.125, .135], .075, .42, [1, 0, 0], .7)), .014);
  part("bootStrap", "shin", "leather", "claw3", both(.006, grow(boot, .024), slabY(.16, .2)), .009);
  const foot = both(.02, uni(.05, ell([0, -.035, .115], [.13, .105, .17]), ell([0, -.03, -.03], [.108, .11, .12]), cap([0, .06, -.01], [0, -.03, 0], .1, .1)), (x, y) => -.128 - y);
  part("foot", "foot", "black", "claw3", foot, .018); part("footLow", "foot", "leather", "claw2", foot, .018);
  part("sole", "foot", "red", "claw3", both(.008, grow(foot, .016), slabY(-.144, -.1)), .014); part("soleLow", "foot", "charcoal", "claw2", both(.008, grow(foot, .016), slabY(-.144, -.1)), .014);
  part("talons", "foot", "steel", "claw3", uni(0, ...[-.072, 0, .072].map(x => tuft([x, -.075, .22 - abs(x) * .4], [x * 1.12, -.03, .33 - abs(x) * .4], [x * 1.2, -.125, .385 - abs(x) * .5], .034, .8, [1, 0, 0], .7))), .011);
}

// ════════ 第一天的菜鳥 ════════（細手細腳、大頭大鞋）
{
  const all = "kid claw1 mech1", bare = "kid claw1", skull = uni(.18, ell([0, .07, -.03], [.54, .49, .5]), box([0, -.23, .1], [.3, .2, .27], .15));
  const line = poly(curve([[-.5, -.02], [-.45, .2], [-.24, .3], [-.02, .27], [.2, .32], [.43, .22], [.5, -.02], [.62, -.8], [-.62, -.8]], 4)), locks = [];
  for (const [x, y, z, tx, ty, tz, r] of [[-.2, .42, .2, -.42, .86, .2, .17], [.24, .42, .18, .5, .8, .16, .17], [.02, .44, -.05, .06, 1.0, -.2, .2], [-.36, .3, .0, -.78, .56, -.1, .17], [.38, .28, -.02, .8, .5, -.14, .17], [-.3, .24, -.3, -.6, .5, -.66, .19], [.3, .24, -.3, .6, .46, -.68, .19], [0, .3, -.38, 0, .62, -.88, .2], [-.36, .0, -.26, -.68, .0, -.5, .15], [.36, .0, -.26, .68, -.02, -.5, .15], [0, -.02, -.44, 0, -.1, -.84, .19]]) locks.push(tuft([x * .85, y * .85, z * .85], [(x + tx) / 2 * 1.08, (y + ty) / 2 + .02, (z + tz) / 2 + .03], [tx, ty, tz], r, .7, [ty, -tx, .2], .72));
  part("hairKid", "head", "hero", bare, uni(.03, cut(.03, grow(skull, .05), front(line, -.06), slabY(-9, -.18)), ...locks, tuft([-.22, .38, .32], [-.4, .32, .54], [-.42, .1, .52], .12, .55, [1, .3, 0]), tuft([-.05, .4, .36], [-.16, .34, .62], [-.2, .14, .6], .11, .55, [1, .3, 0])), .025);
  part("quiff", "head", "fur", bare, uni(.03, tuft([.06, .4, .3], [.12, .62, .56], [.36, .5, .74], .15, .62, [.6, -.8, .3]), tuft([.12, .38, .34], [.26, .4, .56], [.36, .2, .56], .1, .6, [1, .2, 0])), .02);
  part("earKid", "human", "skin", bare, mirror(cut(.02, ell([.545, -.05, -.02], [.075, .13, .1]), ell([.6, -.05, .03], [.04, .075, .05]))), .016);
  // 種族的耳朵（人類就是普通耳朵）
  const furry = "kid claw1 claw2 mech1 mech2", wolfEar = tuft([.27, .4, -.02], [.42, .72, .0], [.47, 1.0, -.1], .19, .5, [.9, -.4, 0], .75), catEar = tuft([.3, .4, .0], [.44, .62, .02], [.5, .86, -.02], .21, .45, [.9, -.45, 0], .8), rabbitEar = uni(.02, tuft([.16, .44, -.04], [.2, .95, -.1], [.4, 1.42, -.04], .15, .5, [1, -.1, 0], .32));
  part("wolfEar", "wolf", "hero", furry, mirror(wolfEar), .013, { err: .0014 }); part("wolfIn", "wolf", "pink", furry, mirror(tuft([.3, .46, .055], [.42, .7, .07], [.46, .9, -.02], .11, .35, [.9, -.4, 0], .75)), .016);
  part("catEar", "cat", "hero", furry, mirror(catEar), .013, { err: .0014 }); part("catIn", "cat", "pink", furry, mirror(tuft([.33, .46, .075], [.435, .62, .085], [.485, .78, .04], .125, .35, [.9, -.45, 0], .8)), .016);
  part("rabbitEar", "rabbit", "hero", furry, mirror(rabbitEar), .015, { err: .0014 }); part("rabbitIn", "rabbit", "pink", furry, mirror(tuft([.17, .56, .03], [.21, .96, -.02], [.37, 1.32, .03], .085, .35, [1, -.1, 0], .32)), .016);
  // 身體：運動服太大件
  const body = uni(.07, ell([0, .34, -.01], [.195, .15, .13]), ell([0, .17, .015], [.19, .16, .155]), ell([0, .02, 0], [.18, .11, .145]), cap([-.17, .43, -.01], [.17, .43, -.01], .07));
  part("tee", "torso", "navy", all, body, .018); part("neckKid", "torso", "skin", all, cap([0, .42, 0], [0, .58, .01], .068), .02);
  part("zip", "torso", "fur", all, uni(0, both(.004, grow(body, .01), (x, y, z) => max(abs(abs(x) - .115 + .12 * (.45 - y)) - .011, .02 - z, y - .47, .04 - y)), spin(tube([0, .475, .0], .095, .022, .95), "x", .12, [0, .475, 0])), .011);
  part("tag", "torso", "gold", all, box([0, .345, .13], [.052, .036, .022], .012), .01);
  part("navel", "belly", "skin", all, cut(.03, ball([0, 0, 0], .3), ball([0, -.02, .31], .028)), .03);
  part("sleeve", "upper", "navy", all, uni(.02, ell([0, .02, 0], [.088, .1, .086]), turned([[-.02, .05], [.03, .078], [.11, .083], [.125, .06]], .01)), .016);
  part("armThin", "upper", "skin", all, cap([0, .02, 0], [0, .22, 0], .047, .044), .02);
  part("foreThin", "fore", "skin", all, uni(.03, ball([0, 0, 0], .05), cap([0, 0, 0], [0, .22, 0], .044, .048)), .02);
  part("plasterArm", "fore", "wrap", bare, uni(.004, spin(box([0, .09, .035], [.045, .018, .022], .012), "z", .5, [0, .09, 0]), spin(box([0, .09, .035], [.045, .018, .022], .012), "z", -.5, [0, .09, 0])), .01);
  part("sweat", "fore", "fur", "kid", tube([0, .17, 0], .046, .022, 1, 1.5), .013);
  const knuckles = [-.078, -.026, .026, .078], fist = uni(.02, box([0, .085, .005], [.108, .075, .085], .05), ...knuckles.map(x => cap([x, .14, .055], [x, .148, -.055], .036, .034)), ...knuckles.map(x => cap([x, .14, -.062], [x, .075, -.085], .031, .029)), cap([.11, .06, -.03], [.045, .115, -.112], .035, .031), cap([0, -.03, 0], [0, .05, 0], .05, .06));
  part("fistKid", "hand", "skin", all, fist, .014);
  // 叉子：膠帶纏三支
  const fork = (x, fan, long) => { const f = uni(.006, cap([0, .12, 0], [0, .12 + long, 0], .012, .014), both(.008, ell([0, .17 + long, 0], [.052, .07, .06]), (a, b, c) => abs(c) - .009), ...[-.036, -.012, .012, .036].map(q => cap([q, .19 + long, 0], [q * 1.05, .31 + long, .012], .0088, .0062))); return spin(move(f, [x, 0, .06]), "z", -fan, [x, .1, 0]); };
  part("forks", "claw", "steel", "claw1", uni(0, fork(-.085, -.24, .16), fork(0, 0, .22), fork(.085, .24, .16)), .0095, { err: .0012 });
  part("tapeHand", "hand", "wrap", "claw1", uni(.012, spin(tube([0, .1, .01], .098, .036, .82, 1.1), "x", .16, [0, .1, 0]), spin(tube([0, .155, .02], .09, .03, .72, 1), "z", -.14, [0, .155, 0]), spin(tube([0, .045, 0], .072, .028, .9, 1), "z", .16, [0, .05, 0]), tuft([.1, .1, .05], [.19, .08, .08], [.2, -.0, .07], .028, .4, [0, 0, 1], .3)), .012);
  // 細腿、大鞋、一長一短的襪子
  part("shortsKid", "thigh", "navy", all, uni(.02, ell([0, .05, 0], [.112, .11, .115]), turned([[.0, .06], [.02, .1], [.14, .115], [.155, .08]], .01)), .017);
  part("thighThin", "thigh", "skin", all, cap([0, .08, 0], [0, .24, 0], .055, .05), .02);
  part("shinThin", "shin", "skin", all, uni(.02, ball([0, 0, .01], .062), cap([0, 0, 0], [0, .22, 0], .05, .045)), .018);
  part("plaster", "shin", "wrap", bare, uni(.004, spin(box([0, -.005, .062], [.042, .017, .016], .01), "z", .55, [0, 0, 0]), spin(box([0, -.005, .062], [.042, .017, .016], .01), "z", -.55, [0, 0, 0])), .01);
  part("sock", "shin", "fur", all, uni(.008, turned([[.1, .045], [.11, .064], [.24, .062], [.25, .04]], .01), tube([0, .115, 0], .055, .017)), .013);
  const shoe = both(.02, uni(.05, ell([0, -.03, .13], [.135, .108, .175]), ell([0, -.02, -.03], [.1, .11, .115]), cap([0, .05, -.01], [0, -.02, 0], .085, .09)), (x, y) => -.125 - y);
  part("shoe", "foot", "rubber", all, shoe, .017); part("shoeSole", "foot", "fur", all, uni(.006, both(.008, grow(shoe, .02), slabY(-.144, -.085)), both(.01, grow(shoe, .012), (x, y, z) => max(.2 - z, y + .02))), .014);
  part("lace", "foot", "fur", all, uni(.004, ...[[.02, .1], [.055, .125], [.09, .115]].map(([o]) => both(.004, grow(shoe, .014), (x, y, z) => max(abs(z - .03 - o * 1.1 + y * .5) - .011, abs(x) - .06, .0 - y))), tuft([.01, .07, .1], [.07, .11, .13], [.12, .05, .14], .02, .5, [0, 1, 0], .3), tuft([-.01, .07, .1], [-.07, .11, .13], [-.12, .05, .14], .02, .5, [0, 1, 0], .3)), .01);
}

// ════════ 天鋼 ════════
{
  const skull = uni(.12, ell([0, .06, -.02], [.52, .5, .5]), box([0, -.2, .12], [.28, .2, .29], .12));
  const half = [[0, .2], [.09, .245], [.22, .33], [.36, .31], [.44, .17], [.445, -.04], [.4, -.2], [.33, -.33], [.2, -.42]], visor = poly([...half, ...half.slice(1).reverse().map(([x, y]) => [-x, y])]);
  const helmet = cut(.02, grow(skull, .045), front((x, y) => visor(x, y) - .02, .05));
  const ridge = both(.02, grow(skull, .068), (x, y, z) => max(abs(x) - .1 + .02 * max(z, 0), .24 - y));
  part("helmet", "head", "white", "mech3", helmet, .02); part("ridge", "head", "cobalt", "mech3", both(.008, ridge, (x, y, z) => .26 - y + max(-z, 0) * .55), .018);
  const socket0 = poly([[.05, .01], [.13, -.07], [.34, -.035], [.415, .125], [.22, .07]]);
  const open = cut(.03, grow(skull, .055), front(poly(curve([[-.44, .02], [-.4, .24], [-.2, .33], [0, .3], [.2, .33], [.4, .24], [.44, .02], [.42, -.3], [.3, -.7], [-.3, -.7], [-.42, -.3]], 4)), -.02));
  part("helmetOpen", "head", "white", "mech2", open, .022);
  part("helmetRim", "head", "cobalt", "mech2", both(.006, grow(skull, .072), (x, y, z) => max(abs(poly(curve([[-.44, .02], [-.4, .24], [-.2, .33], [0, .3], [.2, .33], [.4, .24], [.44, .02], [.42, -.3], [.3, -.7], [-.3, -.7], [-.42, -.3]], 4))(x, y) - .004) - .02, .0 - z)), .015);
  // 掀在額頭上的面罩
  const lifted = f => { const a = -1.12, co = cos(a), si = sin(a); return (x, y, z) => { const Y = y - .3, Z = z - .1; return f(x * 1.12, (co * Y + si * Z + .0) * 1.05, -si * Y + co * Z - .03 + .1); }; };
  part("visorUp", "head", "cobalt", "mech2", (x, y, z) => lifted((a, b, c) => { const s = skull(a, b, c); return smax(smax(smax(abs(s - .075) - .022, visor(a, b), .01), .12 - c, .01), -max(frontX(socket0, .1)(a, b, c), -s + .05), .008); })(x, y, z), .015);
  part("visorUpEyes", "head", "dark", "mech2", (x, y, z) => lifted((a, b, c) => max(abs(skull(a, b, c) - .062) - .012, socket0(abs(a), b) - .012, .12 - c))(x, y, z), .015);
  part("hinge", "head", "gold", "mech2", mirror(discX([.565, .1, .02], .06, .03, .012)), .012);
  part("faceMech", "head", "face", "mech2", uni(.05, skull, ell([0, -.115, .47], [.045, .045, .06])), .03);
  part("fringe", "head", "hero", "mech2", uni(.02, tuft([-.06, .3, .42], [.1, .34, .58], [.24, .12, .6], .12, .5, [1, .5, 0]), tuft([-.16, .3, .4], [-.16, .3, .58], [-.02, .13, .62], .1, .5, [1, .3, 0]), tuft([-.24, .28, .36], [-.33, .28, .52], [-.27, .1, .55], .09, .5, [1, .2, 0])), .018);
  const socket = poly([[.05, .01], [.13, -.07], [.34, -.035], [.415, .125], [.22, .07]]), glow = poly([[.078, .008], [.14, -.047], [.325, -.012], [.385, .096], [.22, .046]]);
  const seam = frontX(band([[.36, -.03], [.29, -.13], [.27, -.24], [.15, -.44]], .008), .1), seam2 = frontX(band([[.22, .07], [.2, .2], [.27, .33]], .006), .1);
  const vent = frontX((x, y) => poly([[-.01, -.25], [.11, -.25], [.135, -.262], [.1, -.278], [-.01, -.278]])(x, y), .1);
  const deep = f => (x, y, z) => max(f(x, y, z), -skull(x, y, z) + .034);
  part("visor", "head", "cobalt", "mech3", cut(.008, both(.02, uni(.03, grow(skull, .07), both(.02, grow(skull, .09), frontX((x, y) => poly([[-.1, -.33], [.1, -.33], [.12, -.6], [-.1, -.6]])(x, y)))), front(visor, .05)), deep(seam), deep(seam2), deep(vent), deep(frontX(socket, .1))), .0135);
  part("socket", "head", "deep", "mech3", both(.004, grow(skull, .038), frontX((x, y) => min(visor(x, y) - .04, socket(x, y) - .012, vent(x, y, 1) - .01, seam(x, y, 1) - .008), .1)), .02);
  part("eyeGlow", "eyes", "glow", "mech3", both(.004, grow(skull, .05), frontX(glow, .1)), .012);
  part("chin", "head", "white", "mech3", both(.01, grow(skull, .098), front((x, y) => poly([[-.13, -.36], [-.07, -.345], [.07, -.345], [.13, -.36], [.09, -.6], [-.09, -.6]])(x, y), .2)), .013);
  // 冠：一片往後收的金色刀鋒
  const crest = plate([[.5, .27], [.6, .4], [.5, .6], [.24, .76], [-.12, .82], [-.46, .72], [-.2, .62], [.1, .54], [.36, .34]], .055, .014), side = f => (x, y, z) => f(z, y, x);
  part("crest", "head", "gold", "mech3", side(crest), .014);
  part("gem", "head", "glow", "mech3", (x, y, z) => (abs(x) / .042 + abs(y - .235) / .07 + abs(z - .55) / .035 - 1) * .026, .009);
  const ear = f => (x, y, z) => f(abs(x), y, z);
  part("earDisc", "head", "white", "mech3", ear(uni(.01, discX([.53, -.01, -.02], .165, .055, .03), discX([.57, -.01, -.02], .125, .045, .02))), .015);
  part("earRing", "head", "gold", "mech3", ear(cut(.004, discX([.61, -.01, -.02], .092, .02, .01), discX([.63, -.01, -.02], .066, .05))), .01);
  part("earGlow", "head", "glow", "mech3", ear(discX([.6, -.01, -.02], .066, .02, .01)), .012);
  const wing = plate([[.08, -.02], [.1, .06], [-.04, .16], [-.36, .3], [-.74, .36], [-.44, .16], [-.16, .02]], .045, .012);
  part("earWing", "head", "white", "mech3", ear((x, y, z) => { return wing(z + .01, y - .04, x - .6 + (z + .02) * .16); }), .014);
  const wing2 = plate([[.02, -.02], [.0, .04], [-.24, .1], [-.6, .12], [-.36, -.02], [-.12, -.08]], .04, .01);
  part("earWing2", "head", "cobalt", "mech3", ear((x, y, z) => wing2(z + .03, y - .0, x - .612 + (z + .02) * .1)), .014);

  // 身體
  const inner = uni(.06, ell([0, .33, 0], [.24, .18, .16]), ell([0, .14, 0], [.165, .16, .13]), ell([0, .0, 0], [.19, .11, .15]), cap([0, .42, 0], [0, .56, 0], .1, .09));
  part("inner", "torso", "dark", "mech3 mech2", inner, .022);
  const block = both(.03, uni(.05, ell([0, .345, .01], [.33, .175, .225]), mirror(box([.14, .36, .1], [.15, .09, .1], .05))), slabY(.2, .52), (x, y, z) => (y - .5) * .8 + abs(x) * .3 - .0 - .02);
  const pec = poly([[.012, .47], [.2, .45], [.31, .385], [.27, .25], [.11, .2], [.012, .225]]), corePos = [0, .3, .22];
  part("chest", "torso", "white", "mech3 mech2", cut(.012, cut(.016, block, (x, y, z) => max(abs(x) - .011, .1 - z)), hexZ([0, .3, .22], .098, .2), mirror(front((x, y) => band([[.09, .215], [.17, .3], [.3, .315]], .006)(x, y), .06))), .015);
  part("chestTop", "torso", "cobalt", "mech3 mech2", both(.01, grow(block, .016), frontX((x, y) => poly([[.055, .52], [.075, .415], [.2, .395], [.265, .44], [.3, .56]])(x, y), -.5), (x, y, z) => .405 - y), .015);
  part("coreRing", "torso", "gold", "mech3 mech2", cut(.006, hexZ([0, .3, .205], .098, .055, .016), hexZ([0, .3, .3], .07, .1)), .01);
  part("core", "core", "glow", "mech3 mech2", hexZ([0, .3, .215], .072, .035, .02), .01);
  part("coreHot", "core", "hot", "mech3 mech2", hexZ([0, .3, .24], .036, .02, .01), .01);
  part("abs", "torso", "silver", "mech3 mech2", uni(0, ...[[.165, .105], [.112, .095]].map(([y, w]) => both(.008, grow(inner, .02), box([0, y, .1], [w, .02, .1], .01)))), .012);
  part("waist", "torso", "white", "mech3 mech2", both(.014, grow(inner, .04), slabY(.012, .068)), .015);
  part("buckle", "torso", "gold", "mech3 mech2", hexZ([0, .04, .17], .058, .025, .012), .01);
  part("skirt", "torso", "white", "mech3 mech2", mirror(uni(0, spin(spin(plate([[-.07, .05], [.07, .05], [.09, -.07], [.0, -.13], [-.09, -.07]], .045, .016), "y", PI / 2), "z", .32, [0, .05, 0]) && ((x, y, z) => { const q = plate([[-.075, .05], [.075, .05], [.095, -.07], [.0, -.13], [-.095, -.07]], .045, .016), a = -.3, X = x - .215, Y = y + .0; return q(z, cos(a) * Y - sin(a) * X, cos(a) * X + sin(a) * Y); }), (x, y, z) => { const q = plate([[-.06, .05], [.055, .05], [.05, -.07], [.0, -.11], [-.07, -.06]], .04, .014), a = -.22, Z = z - .165; return q(x - .095, cos(a) * y - sin(a) * Z, cos(a) * Z + sin(a) * y); })), .014);
  part("skirtLine", "torso", "cobalt", "mech3 mech2", mirror((x, y, z) => { const q = plate([[-.03, .03], [.03, .03], [.04, -.055], [.0, -.085], [-.04, -.055]], .062, .01), a = -.3, X = x - .215; return q(z, cos(a) * y - sin(a) * X, cos(a) * X + sin(a) * y); }), .011);
  part("collar", "torso", "gold", "mech3 mech2", tube([0, .5, 0], .125, .022, .95), .012);
  part("pack", "torso", "cobalt", "mech3 mech2", uni(.02, box([0, .33, -.21], [.16, .13, .075], .045), box([0, .39, -.24], [.075, .1, .065], .03)), .017);
  part("nozzle", "torso", "steel", "mech3 mech2", mirror(cut(.006, (x, y, z) => turned([[-.05, .068], [.03, .045], [.08, .045]], .01)(x - .095, y - .17, z + .24), (x, y, z) => max(hypot(x - .095, z + .24) - .046, y - .16))), .012);
  const bigWing = plate([[0, -.02], [.04, .1], [.2, .3], [.5, .52], [.42, .28], [.26, .08], [.1, -.06]], .05, .014), lowWing = plate([[0, .02], [.08, .08], [.42, .1], [.3, -.03], [.1, -.09]], .045, .012);
  part("wings", "torso", "white", "mech3", mirror((x, y, z) => bigWing(x - .1, y - .36, z + .27 + (x - .1) * .4)), .015);
  part("wingTip", "torso", "cobalt", "mech3", mirror((x, y, z) => max(plate([[.27, .2], [.36, .46], [.6, .62], [.44, .22]], .066, .01)(x - .1, y - .36, z + .27 + (x - .1) * .4), bigWing(x - .1, y - .36, 0) - .008)), .013);
  part("wingsLow", "torso", "cobalt", "mech3", mirror((x, y, z) => lowWing(x - .1, y - .27, z + .27 + (x - .1) * .35)), .014);

  // 肩、手
  const padBall = ell([0, .0, 0], [.185, .165, .185]);
  part("pad", "pad", "white", "mech3 mech2", cut(.012, both(.02, padBall, (x, y) => -.06 - y), (x, y, z) => max(abs(y + .012) - .006, .16 - hypot(x, z))), .016);
  part("padCap", "pad", "cobalt", "mech3 mech2", both(.008, grow(padBall, .014), (x, y, z) => .062 - y - .02 * cos(4 * Math.atan2(z, x))), .014);
  part("padRim", "pad", "gold", "mech3 mech2", tube([0, -.055, 0], .165, .02, 1, 1), .012);
  part("padLight", "pad", "glow", "mech3 mech2", both(.004, grow(padBall, .012), box([.18, .018, 0], [.05, .016, .06], .012)), .01);
  part("upperArm", "upper", "dark", "mech3 mech2", uni(.02, cap([0, 0, 0], [0, .22, 0], .078, .07), tube([0, .13, 0], .068, .018), tube([0, .175, 0], .066, .018)), .018);
  const gaunt = turned([[.02, .07], [.005, .115], [.03, .142], [.1, .152], [.175, .138], [.21, .118], [.225, .13], [.255, .128], [.265, .09]], .012);
  part("gaunt", "fore", "white", "mech3 mech2", cut(.006, gaunt, (x, y, z) => max(abs(y - .19) - .005, .12 - hypot(x, z)), (x, y, z) => max(abs(abs(x) - .066) - .005, .06 - z, abs(y - .1) - .085)), .0145);
  part("gauntPanel", "fore", "cobalt", "mech3 mech2", uni(.004, both(.008, grow(gaunt, .014), (x, y, z) => max(poly([[-.05, .02], [.05, .02], [.056, .13], [.0, .175], [-.056, .13]])(x, y), .03 - z)), plate([[.13, .03], [.2, .05], [.27, -.03], [.3, -.12], [.18, -.05], [.12, .0]], .045, .012) && ((x, y, z) => plate([[.13, .12], [.2, .09], [.245, .0], [.255, -.09], [.17, -.02], [.12, .04]], .045, .012)(z, y, x))), .0135);
  part("gauntRing", "fore", "gold", "mech3 mech2", tube([0, .238, 0], .13, .0155), .011);
  part("gauntLight", "fore", "glow", "mech3 mech2", both(.004, grow(gaunt, .024), (x, y, z) => max(poly([[-.018, .055], [.018, .055], [.018, .115], [0, .135], [-.018, .115]])(x, y), .03 - z)), .008);
  part("elbow", "fore", "steel", "mech3 mech2", ball([0, 0, 0], .084), .02);
  const palm = uni(.015, box([0, .06, 0], [.092, .045, .082], .035), cap([0, -.03, 0], [0, .04, 0], .06, .068));
  part("palm", "hand", "dark", "mech3 mech2", palm, .014);
  const finger = (x, z, ox, oz) => uni(.006, cap([x, .07, z], [x + ox * .8, .1, z + oz * .8], .033, .032), cap([x + ox * .85, .106, z + oz * .85], [x + ox * 1.25, .16, z + oz * 1.2], .031, .025));
  part("fingers", "hand", "cobalt", "mech3 mech2", uni(0, finger(-.075, .05, -.05, .05), finger(-.026, .07, -.015, .06), finger(.026, .07, .015, .06), finger(.075, .05, .05, .05), finger(.05, -.07, .05, -.06)), .012);
  part("emitRing", "hand", "gold", "mech3 mech2", cut(.004, discY([0, .108, 0], .066, .016, .01), discY([0, .13, 0], .045, .03)), .009);
  part("emit", "hand", "glow", "mech3 mech2", discY([0, .105, 0], .047, .014, .008), .01);
  part("emitHot", "hand", "hot", "mech3 mech2", discY([0, .118, 0], .024, .01, .006), .008);

  // 腿
  part("thigh", "thigh", "dark", "mech3 mech2", cap([0, .0, 0], [0, .25, 0], .1, .08), .022);
  const thighPlate = uni(.03, ell([0, .08, .0], [.135, .115, .138]), cap([0, .03, 0], [0, .15, 0], .118, .11));
  part("thighPlate", "thigh", "white", "mech3 mech2", cut(.006, both(.014, thighPlate, slabY(-.01, .185)), (x, y, z) => max(abs(y - .14) - .005, .1 - hypot(x, z))), .016);
  const greave = turned([[.0, .07], [-.012, .118], [.02, .138], [.07, .132], [.12, .13], [.17, .152], [.225, .185], [.245, .18], [.25, .12]], .012);
  part("greave", "shin", "white", "mech3 mech2", cut(.006, greave, (x, y, z) => max(abs(y - .185) - .005, .13 - hypot(x, z)), (x, y, z) => max(abs(abs(x) - .072) - .005, .02 - z, abs(y - .1) - .08)), .016);
  part("greavePanel", "shin", "cobalt", "mech3 mech2", both(.008, grow(greave, .015), (x, y, z) => max(poly([[-.045, .03], [.045, .03], [.062, .13], [.04, .17], [-.04, .17], [-.062, .13]])(x, y), .03 - z)), .013);
  part("greaveRing", "shin", "gold", "mech3 mech2", tube([0, .232, 0], .18, .017), .012);
  part("knee", "shin", "cobalt", "mech3 mech2", both(.02, ell([0, -.01, .075], [.092, .1, .09]), (x, y) => y - .06 + abs(x) * .3), .014);
  part("kneeCap", "shin", "gold", "mech3 mech2", discZ([0, .0, .155], .034, .018, .012), .009);
  part("calfVent", "shin", "steel", "mech3 mech2", uni(0, ...[.05, .085, .12].map(y => box([0, y, -.13], [.05, .011, .03], .008))), .01);
  const foot = both(.02, uni(.04, ell([0, -.045, .085], [.115, .085, .155]), box([0, -.05, -.02], [.1, .08, .11], .05), cap([0, .05, 0], [0, -.03, 0], .09, .09)), (x, y) => -.12 - y);
  part("foot", "foot", "cobalt", "mech3 mech2", foot, .018);
  part("toe", "foot", "white", "mech3 mech2", both(.01, grow(foot, .014), (x, y, z) => max(.135 - z - .2 * abs(x), -.105 - y, y + .055)), .015);
  part("sole", "foot", "dark", "mech3 mech2", both(.008, grow(foot, .014), slabY(-.138, -.1)), .014);
  part("soleGlow", "foot", "glow", "mech3 mech2", discY([0, -.138, .06], .062, .012, .008), .012);
}

// ════════ 配角 ════════
cast(part, { discX, discY, discZ, slabY, band });

// ════════ 烤 ════════（分給每個核心；有指定零件時只換掉那幾個）
const box3 = f => { const lo = [9, 9, 9], hi = [-9, -9, -9], s = .05; for (let x = -1.1; x <= 1.1; x += s) for (let y = -.9; y <= 1.6; y += s) for (let z = -1.1; z <= 1.1; z += s) if (f(x, y, z) < s * .9) { lo[0] = min(lo[0], x); lo[1] = min(lo[1], y); lo[2] = min(lo[2], z); hi[0] = max(hi[0], x); hi[1] = max(hi[1], y); hi[2] = max(hi[2], z); } return [lo.map(v => v - s * .6), hi.map(v => v + s * .6)]; };
const near = { eyes: "head", human: "head", wolf: "head", cat: "head", rabbit: "head", core: "torso", claw: "hand" }, frame = p => near[p.seg] ?? p.seg;
function bake(p, M) {
  if (p.raw) { const { P, N, I } = p.raw(), lo = [0, 1, 2].map(q => min(...P.map(v => v[q]))), hi = [0, 1, 2].map(q => max(...P.map(v => v[q]))); return { meta: { id: p.id, seg: p.seg, mat: p.mat, kits: p.kits, lo, hi, n: P.length, i: I.length }, data: [new Uint16Array(P.flatMap(v => v.map((x, q) => Math.round((x - lo[q]) / (hi[q] - lo[q]) * 65535)))), new Int8Array(N.flatMap(v => [...v.map(x => Math.round(x * 127)), 127])), new Uint16Array(I)] }; }
  const [lo, hi] = box3(p.f); let m = K.mesh(p.f, lo, hi, p.h * .72);
  const others = p.kits.map(k => parts.filter(o => o !== p && o.f && !["human", "wolf", "cat", "rabbit"].includes(o.seg) && frame(o) === frame(p) && o.kits.includes(k))), inside = v => others.every(list => list.some(o => o.f(...v) < -.02));
  const hidden = m.P.map(inside), I = []; for (let i = 0; i < m.I.length; i += 3) if (!(hidden[m.I[i]] && hidden[m.I[i + 1]] && hidden[m.I[i + 2]])) I.push(m.I[i], m.I[i + 1], m.I[i + 2]);
  m = K.compact({ ...m, I });
  const pos = new Float32Array(m.P.flat()), nor = new Float32Array(m.P.flatMap(v => m.grad(...v, .006).slice(0, 3)));
  const [idx] = M.simplifyWithAttributes(new Uint32Array(m.I), pos, 3, nor, 3, [.06, .06, .06], null, 60, p.err ?? .0022, ["ErrorAbsolute"]);
  m = K.compact({ P: m.P, I: [...idx], grad: m.grad });
  const near2 = [...others[0].filter(o => others.every(list => list.includes(o))), ...parts.filter(o => p.with?.includes(o.id))], all = (x, y, z) => { let d = p.f(x, y, z); for (const o of near2) d = min(d, o.f(x, y, z)); return d; };
  const n = m.P.length, P16 = new Uint16Array(n * 3), N8 = new Int8Array(n * 4);
  m.P.forEach((v, i) => { const g = m.grad(...v, .006); for (let q = 0; q < 3; q++) { P16[i * 3 + q] = Math.round(K.clamp((v[q] - lo[q]) / (hi[q] - lo[q]), 0, 1) * 65535); N8[i * 4 + q] = Math.round(g[q] * 127); } N8[i * 4 + 3] = p.noShade ? 127 : Math.round(K.shade(all, v, g) * 127); });
  return { meta: { id: p.id, seg: p.seg, mat: p.mat, kits: p.kits, lo: lo.map(v => +v.toFixed(5)), hi: hi.map(v => +v.toFixed(5)), n, i: m.I.length }, data: [P16, N8, new Uint16Array(m.I)] };
}
const key = p => `${p.id}|${p.kits.join()}`;
if (!isMainThread) {
  const { MeshoptSimplifier: M } = await import(process.env.MESHOPT ?? "meshoptimizer"); await M.ready;
  parentPort.on("message", i => { if (i < 0) process.exit(0); const t = Date.now(), r = bake(parts[i], M); if (Date.now() - t > 6000) console.log("慢", parts[i].id, Date.now() - t); parentPort.postMessage([i, r]); }); parentPort.postMessage(null);
} else {
  const out = process.env.OUT ?? new URL("../assets/models/figures.bin", import.meta.url).pathname, only = process.argv[2]?.split(","), old = new Map();
  if (only) { const b = readFileSync(out), n = b.readUInt32LE(0), base = 4 + n; for (const e of JSON.parse(b.subarray(4, base))) old.set(key(e), { meta: e, data: [b.subarray(base + e.p, base + e.p + e.n * 6), b.subarray(base + e.a, base + e.a + e.n * 4), b.subarray(base + e.x, base + e.x + e.i * 2)] }); }
  const done = parts.map(p => only && !only.includes(p.id) ? old.get(key(p)) ?? null : null), todo = parts.map((_, i) => i).filter(i => !done[i]).sort((a, b) => parts[a].h - parts[b].h);
  await Promise.all(Array.from({ length: min(cpus().length, todo.length) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url)); w.on("error", no); w.on("exit", ok); w.on("message", r => { if (r) done[r[0]] = r[1]; const i = todo.shift(); w.postMessage(i ?? -1); }); })));
  let at = 0, total = 0; const chunks = [], sums = {}, push = a => { const bytes = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - bytes.length % 4) % 4, start = at; chunks.push(bytes, Buffer.alloc(pad)); at += bytes.length + pad; return start; };
  const head = done.map(({ meta: { p, a, x, ...meta }, data }) => { total += meta.i / 3; for (const k of meta.kits) sums[k] = (sums[k] ?? 0) + meta.i / 3 * (["head", "eyes", "torso", "core", "human", "wolf", "cat", "rabbit", "belly"].includes(meta.seg) ? 1 : 2); return { ...meta, p: push(data[0]), a: push(data[1]), x: push(data[2]) }; });
  let json = Buffer.from(JSON.stringify(head)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const first = Buffer.alloc(4); first.writeUInt32LE(json.length); const file = Buffer.concat([first, json, ...chunks]); writeFileSync(out, file);
  console.log("parts", head.length, "triangles", total, "KB", Math.round(file.length / 1024), JSON.stringify(sums));
}
