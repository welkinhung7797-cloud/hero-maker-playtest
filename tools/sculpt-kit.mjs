// 雕塑工具：用距離場捏形狀 → 轉成平滑模型 → 減面 → 烤陰影。只在開發時跑，遊戲只讀烤好的檔。
export const { min, max, abs, sqrt, sin, cos, PI, hypot, sign } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
export { clamp, mix };
export const smin = (a, b, k) => { if (k <= 0) return min(a, b); const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
// 基本形
export const ell = ([cx, cy, cz], [rx, ry, rz]) => (x, y, z) => { x -= cx; y -= cy; z -= cz; const a = hypot(x / rx, y / ry, z / rz), b = hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return b < 1e-9 ? -min(rx, ry, rz) : a * (a - 1) / b; };
export const ball = (c, r) => ell(c, [r, r, r]);
export const box = ([cx, cy, cz], [hx, hy, hz], r = .02) => (x, y, z) => { const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r; return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r; };
export const cap = (a, b, ra, rb = ra) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = dx * dx + dy * dy + dz * dz; return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * dx + py * dy + pz * dz) / L, 0, 1); return hypot(px - dx * t, py - dy * t, pz - dz * t) - mix(ra, rb, t); }; };
// 繞 y 軸的剖面：[[y, r]…]，可壓扁 z
export const turned = (points, round = .012, flat = 1) => { const p = poly([[-.0001, points[0][0]], ...points.map(([y, r]) => [r, y]), [-.0001, points.at(-1)[0]]]); return (x, y, z) => (p(hypot(x, z / flat), y) + round) * min(1, flat) - round; };
export const tube = ([cx, cy, cz], R, r, flat = 1, tall = 1) => (x, y, z) => hypot(hypot(x - cx, (z - cz) / flat) - R, (y - cy) / tall) * min(1, flat, tall) - r * min(1, tall);
// 平面多邊形（有正負號的距離）
export function poly(pts) {
  const n = pts.length;
  return (x, y) => {
    let d = 1e9, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), qx = wx - ex * t, qy = wy - ey * t;
      d = min(d, qx * qx + qy * qy);
      const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * sqrt(d);
  };
}
// 把折線變圓滑（Catmull-Rom）
export const curve = (pts, steps = 6) => pts.flatMap((p, i) => { const n = pts.length, a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], d = pts[(i + 2) % n]; return Array.from({ length: steps }, (_, s) => { const t = s / steps, u = t * t, w = u * t; return [0, 1].map(k => .5 * (2 * p[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * p[k] + 4 * c[k] - d[k]) * u + (3 * p[k] - a[k] - 3 * c[k] + d[k]) * w)); }); });
export const front = (p2, z0 = 0) => (x, y, z) => max(p2(x, y), z0 - z);
export const frontX = (p2, z0 = 0) => (x, y, z) => max(p2(abs(x), y), z0 - z);
export const plate = (pts, depth, round = .01) => { const p = poly(pts); return (x, y, z) => { const a = p(x, y) + round, b = abs(z) - depth / 2 + round; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - round; }; };
// 毛束：貝茲曲線，越往尖端越細，可以壓扁
export function tuft(a, b, c, r, flat = .6, side = [1, 0, 0], sharp = .85) {
  const N = 14, P = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, u = 1 - t; return [0, 1, 2].map(k => u * u * a[k] + 2 * u * t * b[k] + t * t * c[k]); }), L = hypot(...side), s = side.map(v => v / L);
  const mid = P[7], reach = max(...P.map(q => hypot(q[0] - mid[0], q[1] - mid[1], q[2] - mid[2]))) + r * 1.2;
  return (x, y, z) => { const far = hypot(x - mid[0], y - mid[1], z - mid[2]) - reach; if (far > .2) return far; let best = 1e9; for (let i = 0; i < N; i++) { const p = P[i], q = P[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], wx = x - p[0], wy = y - p[1], wz = z - p[2], t = clamp((wx * dx + wy * dy + wz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), ox = wx - dx * t, oy = wy - dy * t, oz = wz - dz * t, u = ox * s[0] + oy * s[1] + oz * s[2], rest = sqrt(max(ox * ox + oy * oy + oz * oz - u * u, 0)), g = (i + t) / N, w = r * (1 - g) ** sharp * (.72 + .56 * min(g * 3, 1) * (1 - g * .4)) + .003; best = min(best, (hypot(u, rest / flat) - w) * flat); } return best; };
}
// 組合
export const uni = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
export const both = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smax(d, f[i](x, y, z), k); return d; };
export const cut = (k, f, ...g) => (x, y, z) => { let d = f(x, y, z); for (const h of g) d = smax(d, -h(x, y, z), k); return d; };
export const grow = (f, r) => (x, y, z) => f(x, y, z) - r;
export const shell = (f, r) => (x, y, z) => abs(f(x, y, z)) - r;
export const mirror = f => (x, y, z) => f(abs(x), y, z);
export const move = (f, [a, b, c]) => (x, y, z) => f(x - a, y - b, z - c);
export const size = (f, s) => (x, y, z) => f(x / s, y / s, z / s) * s;
export const spin = (f, axis, angle, [a, b, c] = [0, 0, 0]) => { const co = cos(-angle), si = sin(-angle); return axis === "x" ? (x, y, z) => { y -= b; z -= c; return f(x, co * y - si * z + b, si * y + co * z + c); } : axis === "y" ? (x, y, z) => { x -= a; z -= c; return f(co * x + si * z + a, y, -si * x + co * z + c); } : (x, y, z) => { x -= a; y -= b; return f(co * x - si * y + a, si * x + co * y + b, z); }; };
export const groove = (f, line, depth, width) => (x, y, z) => { const d = f(x, y, z), g = abs(line(x, y, z)); return g < width ? smax(d, depth * (1 - (g / width) ** 2) + d, 0) + depth * .0 : d; };

// ── 距離場 → 模型 ──
export function mesh(f, lo, hi, h) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k), B = 6, R = B * h * .87 * 1.9;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + B / 2) * h, lo[1] + (j + B / 2) * h, lo[2] + (k + B / 2) * h), far = abs(c) > R;
    for (let c3 = k; c3 < min(k + B, nz); c3++) for (let b = j; b < min(j + B, ny); b++) for (let a = i; a < min(i + B, nx); a++) D[id(a, b, c3)] = far ? c : f(lo[0] + a * h, lo[1] + b * h, lo[2] + c3 * h);
  }
  const grad = (x, y, z, e = h * .35) => { const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l, l / (2 * e)]; };
  const cell = new Int32Array(nx * ny * nz).fill(-1), P = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map(c => D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]); let m = 0; for (let c = 0; c < 8; c++) if (v[c] < 0) m |= 1 << c;
    if (!m || m === 255) continue;
    const cross = []; for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); cross.push([0, 1, 2].map(q => lo[q] + ([i, j, k][q] + mix(a >> q & 1, b >> q & 1, t)) * h)); }
    let p = [0, 1, 2].map(q => cross.reduce((s, c) => s + c[q], 0) / cross.length); const g = cross.map(c => grad(...c));
    for (let it = 0; it < 6; it++) { const o = [0, 0, 0]; cross.forEach((c, q) => { const d = g[q][0] * (p[0] - c[0]) + g[q][1] * (p[1] - c[1]) + g[q][2] * (p[2] - c[2]); for (let w = 0; w < 3; w++) o[w] -= d * g[q][w]; }); p = p.map((x, w) => clamp(x + o[w] / cross.length * 1.2, lo[w] + ([i, j, k][w] - .1) * h, lo[w] + ([i, j, k][w] + 1.1) * h)); }
    cell[id(i, j, k)] = P.length; P.push(p);
  }
  const I = [], quad = (a, b, c, d, flip) => { if (min(a, b, c, d) < 0) return; const l1 = hypot(...[0, 1, 2].map(q => P[a][q] - P[c][q])), l2 = hypot(...[0, 1, 2].map(q => P[b][q] - P[d][q])); const t = l1 < l2 ? [a, b, c, a, c, d] : [a, b, d, b, c, d]; flip ? I.push(t[0], t[2], t[1], t[3], t[5], t[4]) : I.push(...t); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = D[id(i, j, k)] < 0;
    if (s !== D[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !s);
    if (s !== D[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !s);
    if (s !== D[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !s); }
  for (const p of P) { const d = f(...p), g = grad(...p); if (abs(d) < h) for (let q = 0; q < 3; q++) p[q] -= g[q] * clamp(d / max(g[3], .3), -h * .5, h * .5); }
  return { P, I, grad };
}
export function compact({ P, I, ...rest }) { const map = new Map(), Q = []; const J = I.map(i => { if (!map.has(i)) { map.set(i, Q.length); Q.push(P[i]); } return map.get(i); }); return { P: Q, I: J, ...rest }; }
// 陰影：往外走幾步，看離別的零件多近
export const shade = (all, p, n) => { let s = 0, w = 1; for (const d of [.025, .055, .1, .16]) { s += w * max(0, d - all(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d)) / d; w *= .72; } return clamp(1 - s * .42, 0, 1); };
