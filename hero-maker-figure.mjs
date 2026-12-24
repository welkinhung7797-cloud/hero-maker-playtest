// Q 版公仔：讀烤好的零件，配上軟膠／金屬材質，照骨架擺姿勢。造型在 tools/sculpt-figures.mjs
import * as THREE from "three";
import { CAST, drawCastFace } from "./hero-maker-cast.mjs";
const INK = "#15101c", V = (x, y, z) => new THREE.Vector3(x, y, z), LOW = { fur: [.62, .56, .74], face: [.86, .66, .66], skin: [.72, .5, .54] };

// 材質：把「一顆打好光的球」畫成貼圖，每個方向該多亮都固定，才有公仔那種乾淨的反光
const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
function sphere({ dark, mid, light, rim = null, spot = .5, metal = 0, soft = .05, glow = false }) {
  const S = 256, board = document.createElement("canvas"); board.width = board.height = S;
  const ctx = board.getContext("2d"), image = ctx.createImageData(S, S), D = hex(dark), M = hex(mid), L = hex(light), R = hex(rim ?? light);
  const step = (e, x, w = soft) => { const t = Math.min(1, Math.max(0, (x - e + w) / (2 * w))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    let x = (i + .5) / S * 2 - 1, y = 1 - (j + .5) / S * 2; const l = Math.hypot(x, y); if (l > .995) { x *= .995 / l; y *= .995 / l; }
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)), key = -.46 * x + .62 * y + .64 * z, c = [0, 0, 0];
    let a = step(.12, key), b = step(.8, key, soft * 1.6);
    if (metal) {                                                  // 金屬：天空亮帶、地平線暗帶、地面反光
      const ry = 2 * z * y, sky = step(.34, ry, .09), line = step(-.16, ry, .06) * (1 - step(.2, ry, .05)), floor = 1 - step(-.62, ry, .12);
      a = a * (1 - metal) + metal * Math.max(sky * .95 + .28, floor * .72) * (1 - .62 * line); b = b * (1 - metal) + metal * step(.7, ry, .12) * step(-.5, key);
    }
    const edge = step(.82, l, .07) * step(-.1, x * .75 - y * .5, .25) * .8, h = step(.962, -.42 * x + .6 * y + .68 * z, .012) * spot, h2 = metal * step(.985, .62 * x - .3 * y + .72 * z, .006) * .5;
    for (let q = 0; q < 3; q++) { let v = D[q] + (M[q] - D[q]) * a; v += (L[q] - v) * b; v += (R[q] - v) * edge; v += (255 - v) * Math.min(1, h + h2); c[q] = glow ? L[q] : v; }
    const o = (j * S + i) * 4; image.data[o] = c[0]; image.data[o + 1] = c[1]; image.data[o + 2] = c[2]; image.data[o + 3] = 255;
  }
  ctx.putImageData(image, 0, 0); const texture = new THREE.CanvasTexture(board); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}
const LOOK = {
  skin: { dark: "#c9785a", mid: "#f3b88c", light: "#ffd3ab", rim: "#ffe3c4", spot: .28 },
  black: { dark: "#0e0c16", mid: "#262433", light: "#454259", rim: "#7f7aa8", spot: .5 }, charcoal: { dark: "#1f1d2b", mid: "#3d3a4d", light: "#625e78", rim: "#8c86ad", spot: .4 },
  hair: { dark: "#1a1220", mid: "#352a3c", light: "#5a4a62", rim: "#8a76a0", spot: .3 }, hero: { dark: "#0c5fa0", mid: "#1c8fd8", light: "#5fc0f5", rim: "#a8e4ff", spot: .5 },
  leather: { dark: "#1c1318", mid: "#4a2f2c", light: "#7a5042", rim: "#a87a60", spot: .4 }, navy: { dark: "#1a2342", mid: "#33416a", light: "#5468a0", rim: "#8a9cd0", spot: .2 },
  rubber: { dark: "#b0560c", mid: "#ffb326", light: "#ffdc72", rim: "#fff0b0", spot: .8 }, pink: { dark: "#a8506a", mid: "#f29aa8", light: "#ffc4c8", spot: .1 },
  red: { dark: "#8c0f22", mid: "#e02a2a", light: "#ff6248", rim: "#ff9a80", spot: .7 }, glove: { dark: "#0e0c16", mid: "#2c2938", light: "#504c66", rim: "#8781ae", spot: .5 },
  fur: { dark: "#a99db8", mid: "#fbf6ea", light: "#ffffff", rim: "#ffffff", spot: 0 }, furDark: { dark: "#4a4258", mid: "#8d839c", light: "#b9b0c6", rim: "#d8d0e4", spot: 0 }, wrap: { dark: "#b39a74", mid: "#f3e4c0", light: "#fff6df", spot: .1 },
  blade: { dark: "#8b99b8", mid: "#e6eef8", light: "#ffffff", rim: "#ffffff", spot: .6, metal: .35 }, tone: { dark: "#dcaea6", mid: "#ffffff", light: "#ffffff", spot: .12 },
  steel: { dark: "#5a6684", mid: "#cbd6e6", light: "#ffffff", rim: "#f0f8ff", spot: 1, metal: .92 }, silver: { dark: "#4a5470", mid: "#a9b6cc", light: "#eaf2ff", rim: "#dcecff", spot: .8, metal: .8 },
  white: { dark: "#9aa0c0", mid: "#f3f1ec", light: "#ffffff", rim: "#cfe8ff", spot: 1, metal: .42 }, cobalt: { dark: "#0c2280", mid: "#1f55e0", light: "#6ea2ff", rim: "#7fd8ff", spot: 1, metal: .5 },
  leaf: { dark: "#1f6a2c", mid: "#4fb84a", light: "#9be07a", spot: .3 }, glassy: { dark: "#7ac8e8", mid: "#d6f4ff", light: "#ffffff", rim: "#ffffff", spot: 1 },
  gold: { dark: "#9a5a08", mid: "#ffba1c", light: "#fff0a0", rim: "#fff6c8", spot: 1, metal: .8 }, dark: { dark: "#0d1020", mid: "#2a3048", light: "#56607f", rim: "#7f9ac8", spot: .6, metal: .5 },
};
let mats = null, ink = null, lib = null;
function materials() {
  if (mats) return mats;
  mats = Object.fromEntries(Object.entries(LOOK).map(([id, look]) => { const m = new THREE.MeshMatcapMaterial({ matcap: sphere(look) }); shadeWith(m, id); return [id, m]; }));
  mats.eye = new THREE.MeshBasicMaterial({ color: "#ffc21c" }); mats.deep = new THREE.MeshBasicMaterial({ color: "#0c1230" }); mats.pupil = new THREE.MeshBasicMaterial({ color: INK }); mats.glow = new THREE.MeshBasicMaterial({ color: "#5ff4ff" }); mats.hot = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  ink = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { c: { value: new THREE.Color(INK) } },
    vertexShader: "attribute float shade; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal); p.xyz += n * .0125; gl_Position = projectionMatrix * viewMatrix * p; }", fragmentShader: "uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }" });
  return mats;
}
// 烤好的陰影：凹處染成偏紫的深色，不是單純變灰
function shadeWith(material, id) {
  const [r, g, b] = LOW[id] ?? [.42, .3, .5];
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float shade; varying float vShade;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvShade = shade;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vShade;").replace("#include <opaque_fragment>", `outgoingLight *= mix(vec3(${r}, ${g}, ${b}), vec3(1.0), smoothstep(${id === "face" ? "-.25, .42" : ".12, .78"}, vShade));\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `figure-${id}`;
}
export async function preloadFigures() {
  if (lib) return lib;
  const reply = await fetch(new URL("./assets/models/figures.bin", import.meta.url)); if (!reply.ok) throw new Error("figures.bin " + reply.status);
  const bytes = await reply.arrayBuffer(), length = new DataView(bytes).getUint32(0, true), base = 4 + length, list = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)));
  lib = list.map(({ lo, hi, n, i, p, a, x, ...info }) => {
    const g = new THREE.BufferGeometry(), P = new Uint16Array(bytes, base + p, n * 3), N = new Int8Array(bytes, base + a, n * 4), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), shade = new Float32Array(n), uv = info.mat === "face" ? new Float32Array(n * 2) : null;
    for (let k = 0; k < n; k++) { for (let q = 0; q < 3; q++) { pos[k * 3 + q] = lo[q] + P[k * 3 + q] / 65535 * (hi[q] - lo[q]); nor[k * 3 + q] = N[k * 4 + q] / 127; } shade[k] = N[k * 4 + 3] / 127; if (uv) { uv[k * 2] = pos[k * 3] / 1.2 + .5; uv[k * 2 + 1] = (pos[k * 3 + 1] + .02) / 1.2 + .5; } }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("shade", new THREE.BufferAttribute(shade, 1)); if (uv) g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes, base + x, i), 1)); return { ...info, geometry: g };
  });
  return lib;
}
const PAIR = ["upper", "fore", "hand", "claw", "pad", "thigh", "shin", "foot"];
const NO_INK = ["glow", "hot", "pupil", "deep"];
export const FACE = 1024;
// parent＝全身座標、head＝頭的座標。回傳每一節的掛點，擺位置的事交給 hero-maker-forms
const tones = new Map(), blendHex = (a, b, t) => { const p = hex(a), q = hex(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
const toneOf = (color, id) => { const key = id + color; if (!tones.has(key)) tones.set(key, sphere({ dark: blendHex(color, "#4a1238", .42), mid: color, light: blendHex(color, "#ffffff", .4), rim: blendHex(color, "#ffffff", .6), spot: id === "skin" ? .28 : .5 })); return tones.get(key); };
export function createFigure(parent, head) {
  materials();
  const own = { hero: new THREE.MeshMatcapMaterial({ matcap: mats.hero.matcap }), skin: new THREE.MeshMatcapMaterial({ matcap: mats.skin.matcap }) }; shadeWith(own.hero, "hero"); shadeWith(own.skin, "skin");
  let tint = {};
  const kits = {}, face = document.createElement("canvas"); face.width = face.height = FACE;
  const texture = new THREE.CanvasTexture(face); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const skin = new THREE.MeshMatcapMaterial({ matcap: mats.tone.matcap, map: texture }); shadeWith(skin, "face");
  // 配角的顏色槽：每個人自己一套
  const dyes = new Map(), dye = (kit, slot) => { const key = kit + slot; if (!dyes.has(key)) { const m = new THREE.MeshMatcapMaterial({ matcap: toneOf(CAST[kit][{ hero: "hair" }[slot] ?? slot], slot === "skin" ? "skin" : "hero") }); shadeWith(m, slot === "skin" ? "skin" : "hero"); dyes.set(key, m); } return dyes.get(key); };
  function build(kit) {
    const spec = CAST[kit], paint = slot => slot === "face" ? skin : spec && ["hero", "skin", "a", "b", "c", "d"].includes(slot) ? dye(kit, slot) : own[slot] ?? mats[slot];
    const make = (seg, side) => { const g = new THREE.Group(); for (const part of lib) if (part.seg === seg && (spec ? spec.pieces.has(part.id) && part.kits[0] === `one-${part.id}` && [null, side].includes(spec.pieces.get(part.id).side) : part.kits.includes(kit))) { const mesh = new THREE.Mesh(part.geometry, paint(spec?.pieces.get(part.id).mat ?? part.mat)); mesh.name = part.id; mesh.frustumCulled = false; g.add(mesh); if (!NO_INK.includes(part.mat)) { const line = new THREE.Mesh(part.geometry, ink); line.name = "ink"; line.frustumCulled = false; mesh.add(line); } } g.userData.side = side; g.matrixAutoUpdate = false; g.visible = false; return g; };
    const set = { head: make("head"), eyes: make("eyes"), torso: make("torso"), core: make("core"), belly: make("belly"), ears: Object.fromEntries(["human", "wolf", "cat", "rabbit"].map(id => [id, make(id)])) };
    for (const g of Object.values(set.ears)) { set.head.add(g); g.matrixAutoUpdate = true; }
    head.add(set.head); set.head.add(set.eyes); set.eyes.visible = true; parent.add(set.torso); set.torso.add(set.core); set.core.visible = true; parent.add(set.belly);
    set.head.matrixAutoUpdate = set.eyes.matrixAutoUpdate = set.core.matrixAutoUpdate = true;
    for (const seg of PAIR) { set[seg] = [0, 1].map(i => make(seg, i)); set[seg].forEach(g => parent.add(g)); }
    return set;
  }
  // 把一節擺到兩點之間：y 沿骨頭、z 朝 front、mir＝-1 是另一側的鏡像
  const X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0), M = new THREE.Matrix4(), SIZE = V(1, 1, 1);
  function put(g, from, axis, front, mir, sx, sy = sx, sz = sx) {
    Y.copy(axis).normalize(); X.crossVectors(Y, front); if (X.lengthSq() < 1e-5) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y);
    g.matrix.copy(M.makeBasis(X.multiplyScalar(mir), Y, Z).setPosition(from).scale(SIZE.set(sx, sy, sz))); g.matrixWorldNeedsUpdate = true; g.visible = true;
  }
  function hide() { for (const set of Object.values(kits)) for (const [name, item] of Object.entries(set)) if (name !== "ears") for (const g of [item].flat()) g.visible = false; head.visible = false; }
  let faceKey = "";
  function update({ id, shape, size: S, at, turnOf, sides, time, mood, blink, firing, bare = -1, look = {}, claw = null, headTurn = null }) {
    hide(); const set = kits[id] ??= build(id), turn = (name, v) => v.applyQuaternion(turnOf(name)), len = (a, b, base) => Math.min(1.35, Math.max(.82, a.distanceTo(b) / (base * S)));
    if (look.key !== tint.key) { tint = look; faceKey = ""; own.hero.matcap = toneOf(look.hair, "hero"); own.skin.matcap = toneOf(look.skin, "skin"); }
    for (const [name, g] of Object.entries(set.ears)) g.visible = name === (look.species ?? "human");
    const key = `${id}|${mood}|${blink}`; if (key !== faceKey && id !== "mech3" && id !== "mech1") { faceKey = key; CAST[id] ? drawCastFace(face.getContext("2d"), id, mood, blink, FACE, blendHex) : drawFigureFace(face.getContext("2d"), id, mood, blink, look); texture.needsUpdate = true; }
    const hips = at("pelvis"), spine = at("neck_01").sub(hips).normalize(), ahead = turn("spine_03", V(0, 0, 1)), breath = 1 + .012 * Math.sin(time * 2.6), plump = 1 + .22 * (shape.belly ?? 0);
    put(set.torso, hips, spine, ahead, 1, S * shape.chest * breath, S, S * shape.depth * breath * plump);
    const beat = 1 + .1 * Math.sin(time * 5) + (firing ? .25 : 0); set.core.scale.setScalar(beat); set.core.position.set(0, .3 * (1 - beat), .225 * (1 - beat)); set.core.visible = true;
    if (set.belly.children.length && shape.belly > .12) { const b = shape.belly, at0 = hips.clone().addScaledVector(spine, .17 * S).addScaledVector(ahead, (.02 + .1 * b) * S); put(set.belly, at0, spine, ahead, 1, S * (.55 + .72 * b) * breath, S * (.5 + .5 * b), S * (.45 + .7 * b) * breath); }
    const h = .8 * shape.head * S; head.visible = set.head.visible = set.eyes.visible = true; if (headTurn) head.quaternion.copy(headTurn); else head.quaternion.copy(turnOf("spine_03")).slerp(turnOf("Head"), .55); head.scale.setScalar(h);
    head.position.copy(hips).addScaledVector(spine, .5 * S).add(V(0, .05 * S + .45 * h, .05 * S).applyQuaternion(head.quaternion));
    const open = blink ? .08 : mood === "ouch" ? .4 : mood === "shout" ? 1.14 : 1; set.eyes.scale.set(1, open, 1); set.eyes.position.y = .04 * (1 - open);
    sides.forEach(({ side, out, shoulder, elbow, hand, tip, back: given, knuckle }, i) => {
      const mir = -out, arm = S * shape.arm, fore = arm * shape.fore, fist = S * shape.hand, u = turn(`upperarm_${side}`, V(0, 0, 1)), back = given ?? turn(`lowerarm_${side}`, V(0, 1, 0)).multiplyScalar(.62).add(turn(`lowerarm_${side}`, V(0, 0, 1)).multiplyScalar(.78)), top = knuckle ?? back;
      const lift = turn("spine_03", V(-out * .12, 1, 0)).addScaledVector(elbow.clone().sub(shoulder).normalize(), -.55), padAt = shoulder.clone().add(turn("spine_03", V(out * .035, .035, 0)).multiplyScalar(S)), pad = S * (.6 + .4 * shape.arm);
      put(set.pad[i], padAt, lift, ahead, mir, pad);
      put(set.upper[i], shoulder, elbow.clone().sub(shoulder), u, mir, arm, S * len(shoulder, elbow, .22), arm);
      if (i !== bare) put(set.fore[i], elbow, hand.clone().sub(elbow), back, mir, fore, S * len(elbow, hand, .22), fore);
      put(set.hand[i], hand, tip, top, mir, fist); put(set.claw[i], hand, tip, top, mir, fist, fist * (claw ?? (firing ? 1.28 : 1)), fist * (claw === null ? firing ? 1.12 : 1 : .8 + .2 * Math.min(1.5, claw)));
      const hip = at(`thigh_${side}`), knee = at(`calf_${side}`), ankle = at(`foot_${side}`), thigh = S * shape.thigh, calf = S * (.5 + .5 * shape.thigh) * shape.calf, foot = S * shape.foot, toe = turn(`foot_${side}`, V(out * .16, 0, 1)), up = turn(`foot_${side}`, V(0, 1, 0));
      put(set.thigh[i], hip, knee.clone().sub(hip), turn(`thigh_${side}`, V(0, 0, 1)), mir, thigh, S * len(hip, knee, .24), thigh);
      put(set.shin[i], knee, ankle.clone().sub(knee), turn(`calf_${side}`, V(out * .12, 0, 1)), mir, calf, S * len(knee, ankle, .24), calf);
      put(set.foot[i], ankle, up, toe, out, foot);
    });
    return set;
  }
  const long = new Map();                                            // 爪子（或拳頭）從手腕算起有多長
  const reach = id => { const kit = id === "kid__" ? "kid" : id; if (!long.has(kit)) { let top = 0; for (const part of lib) if ((part.seg === "claw" || part.seg === "hand") && part.kits.includes(kit)) { part.geometry.computeBoundingBox(); top = Math.max(top, part.geometry.boundingBox.max.y); } long.set(kit, top || .2); } return long.get(kit); };
  return { update, hide, reach, kit: id => kits[id] ??= build(id), head, bounds: target => { if (!head.visible) return; for (const set of Object.values(kits)) if (set.torso.visible) for (const seg of ["head", "torso", "claw", "hand", "foot"]) for (const g of [set[seg]].flat()) if (g.visible && g.children.length) target.expandByObject(g); } };
}

// 臉：大眼、粗眉、會變的嘴。座標用頭的單位，跟雕塑同一套
export function drawFigureFace(ctx, kit, mood = "smirk", blink = false, { skin = "#f6bd92", hair = "#1c8fd8", iris: eye = "#19b6a4" } = {}) {
  const X = x => (x / 1.2 + .5) * FACE, Y = y => (.5 - (y + .02) / 1.2) * FACE, S = FACE / 1.2, covered = kit === "claw3", kid = kit === "kid" || kit === "claw1"; const claw = kit === "claw2" || covered;
  const path = (points, close = true) => { ctx.beginPath(); points.forEach((p, i) => p.length === 2 ? ctx[i ? "lineTo" : "moveTo"](X(p[0]), Y(p[1])) : ctx.quadraticCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3]))); if (close) ctx.closePath(); };
  ctx.save(); ctx.lineJoin = ctx.lineCap = "round"; ctx.fillStyle = skin; ctx.fillRect(0, 0, FACE, FACE);
  if (claw) {                                                   // 鬍渣
    ctx.fillStyle = "rgba(96,58,62,.42)"; path([[-.5, -.12], [-.36, -.18, -.2, -.215], [0, -.2, .2, -.215], [.36, -.18, .5, -.12], [.5, -.7], [-.5, -.7]]); ctx.fill();
    ctx.fillStyle = "rgba(50,30,44,.5)"; for (let i = 0; i < 70; i++) { const a = i * 2.399, r = .06 + (i / 70) * .3, x = Math.cos(a) * r * 1.15, y = -.33 + Math.sin(a) * r * .42; if (y < -.21) ctx.fillRect(X(x), Y(y), 5, 11); }
    ctx.fillStyle = skin; path([[-.17, -.225], [0, -.2, .17, -.225], [.2, -.32, .13, -.4], [0, -.43, -.13, -.4], [-.2, -.32, -.17, -.225]]); ctx.fill();
  }
  if (!covered) {
    ctx.fillStyle = "rgba(226,92,80,.32)"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(X(s * .36), Y(-.13), .075 * S, .04 * S, 0, 0, 7); ctx.fill(); }
    for (const s of [-1, 1]) {
      const at = (x, y) => [s * x, y], hurt = mood === "ouch", lid = claw ? .06 : kid ? -.012 : .035, iris = claw ? ["#b8760c", "#ffc21c"] : [blendHex(eye, "#0a1040", .5), blendHex(eye, "#ffffff", .15)];
      if (blink || hurt) { ctx.strokeStyle = INK; ctx.lineWidth = 17; if (hurt) path([at(.1, .08), at(.28, .01), at(.1, -.06)], false); else path([at(.08, -.01), [s * .2, -.07, s * .34, .01]], false); ctx.stroke(); }
      else {
        ctx.save(); path([at(.075, .065 - lid * .5), [s * .2, .16 - lid, s * .345, .15 - lid * .4], [s * .385, .02, s * .3, -.085], [s * .19, -.13, s * .1, -.07], [s * .055, -.01, s * .075, .065 - lid * .5]]); ctx.fillStyle = "#fff"; ctx.fill(); ctx.clip();
        const g = ctx.createLinearGradient(0, Y(.14), 0, Y(-.12)); g.addColorStop(0, iris[0]); g.addColorStop(1, iris[1]); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(X(s * (kid ? .185 : .205)), Y(.01), (kid ? .07 : .087) * S, (kid ? .09 : .118) * S, 0, 0, 7); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
        ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(X(s * (kid ? .185 : .205)), Y(.012), (claw ? .026 : kid ? .034 : .042) * S, (kid ? .045 : .07) * S, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "rgba(20,10,40,.28)"; ctx.fillRect(X(-.5), Y(.2), FACE, .125 * S);
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(X(s * .205 - .032), Y(.055), .03 * S, .034 * S, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(X(s * .205 + .035), Y(-.052), .015 * S, 0, 7); ctx.fill(); ctx.restore();
        ctx.fillStyle = INK; path([at(.055, .045 - lid * .5), [s * .2, .19 - lid, s * .365, .18 - lid * .4], at(.405, .2 - lid * .4), at(.375, .12), [s * .2, .13 - lid, s * .07, .045 - lid * .5]]); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 7; path([at(.12, -.085), [s * .2, -.128, s * .3, -.085]], false); ctx.stroke();
      }
      ctx.fillStyle = claw ? "#2c2033" : blendHex(hair, "#0a1030", .4); const d = mood === "shout" ? -.025 : hurt ? .05 : 0;
      path([at(.05, .115 + d), at(.09, .175 + d), [s * .24, .275, s * .43, .255], [s * .3, .215, s * .22, .185], [s * .13, .15, s * .05, .115 + d]]); ctx.fill();
    }
    if (kit === "claw1") {                                        // 奇異筆畫的一字眉和鬍子
      ctx.strokeStyle = "#1b1a22"; ctx.lineWidth = 15; path([[-.4, .215], ...Array.from({ length: 17 }, (_, i) => [-.375 + i * .047, .19 + (i % 2 ? .04 : -.012) - Math.abs(i - 8) * .001])], false); ctx.stroke();
      for (const s of [-1, 1]) { ctx.lineWidth = 13; path([[s * .47, -.1], ...Array.from({ length: 9 }, (_, i) => [s * ((i % 2 ? .47 : .335) - i * .009), -.12 - i * .034])], false); ctx.stroke(); }
      ctx.lineWidth = 10; for (let i = -4; i <= 4; i++) { path([[i * .042, -.425 + Math.abs(i) * .006], [i * .046 + .008, -.47 + Math.abs(i) * .008]], false); ctx.stroke(); }
    } else if (kid) { ctx.fillStyle = "#fff0c8"; ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.save(); ctx.translate(X(.33), Y(-.16)); ctx.rotate(-.5); ctx.beginPath(); ctx.roundRect(-52, -17, 104, 34, 14); ctx.fill(); ctx.stroke(); ctx.restore(); }
    else if (!claw) { ctx.strokeStyle = "rgba(30,24,40,.65)"; ctx.lineWidth = 13; for (const [a, b, c, d] of [[.27, -.17, .4, -.2], [.29, -.21, .37, -.23]]) { path([[a, b], [c, d]], false); ctx.stroke(); } }
  }
  // 嘴
  const y0 = -.275, wide = claw ? .165 : .14; ctx.strokeStyle = INK; ctx.lineWidth = 11;
  if (mood === "ouch") { path([[-wide, y0 - .05], ...[1, 2, 3, 4, 5, 6].map(i => [-wide + i * wide / 3.5, y0 - .05 + (i % 2 ? .035 : -.03)])], false); ctx.stroke(); }
  else {
    const open = mood === "shout" ? .16 : mood === "grin" ? .115 : mood === "chew" ? .05 : claw ? .07 : .06, tilt = mood === "smirk" ? .03 : .012;
    path([[-wide, y0 + .012], [0, y0 - .045, wide, y0 + .012 + tilt], [wide * 1.02, y0 - open * .8, .01, y0 - .03 - open], [-wide * .9, y0 - open, -wide, y0 + .012]]); ctx.fillStyle = "#6e1626"; ctx.fill(); ctx.save(); ctx.clip();
    ctx.fillStyle = "#e8606a"; ctx.beginPath(); ctx.ellipse(X(.01), Y(y0 - open - .035), .085 * S, .055 * S, 0, 0, 7); if (open > .1) ctx.fill();
    ctx.fillStyle = "#fffdf4"; path([[-.25, y0 + .1], [.25, y0 + .1], [.25, y0 - .012], [0, y0 - .085, -.25, y0 - .012]]); ctx.fill(); if (claw) { if (open < .1) ctx.fillRect(X(-.25), Y(y0 - .07), .5 * S, .1 * S); else for (const s of [-1, 1]) { path([[s * .055, y0 - .03], [s * .085, y0 - .125], [s * .125, y0 - .02]]); ctx.fill(); }
      ctx.lineWidth = 5; for (let i = -3; i <= 3; i++) { path([[i * .043, y0 + .05], [i * .041, y0 - (open < .1 ? .15 : .058)]], false); ctx.stroke(); } if (open < .1) { path([[-.2, y0 - .055], [0, y0 - .085, .2, y0 - .05]], false); ctx.stroke(); } }
    if (kid) { ctx.fillStyle = '#6e1626'; ctx.fillRect(X(.012), Y(y0 + .02), .05 * S, .085 * S); }                // 缺一顆牙
    ctx.restore(); ctx.lineWidth = 12; path([[-wide, y0 + .012], [0, y0 - .045, wide, y0 + .012 + tilt], [wide * 1.02, y0 - open * .8, .01, y0 - .03 - open], [-wide * .9, y0 - open, -wide, y0 + .012]]); ctx.stroke();
    ctx.lineWidth = 9; path([[wide - .005, y0 + .035 + tilt], [wide + .035, y0 + .005 + tilt, wide + .03, y0 - .02 + tilt]], false); ctx.stroke();
  }
  ctx.restore();
}
