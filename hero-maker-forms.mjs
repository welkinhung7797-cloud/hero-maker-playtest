// 英雄型態：先爆笑、後帥。每種型態三階段，第一階是自己亂做的，第三階才是真的英雄。
// claw＝鋼爪狂獸（叉子 → 真爪 → 狂獸）；mech＝動力戰甲（紙箱 → 修一半 → 全裝甲）
import * as THREE from "three";
import { toon, piece, canvasTexture, GEO, INK, INK_BODY, INK_FINE } from "./hero-maker-hero-cel.mjs";

const { lerp, clamp } = THREE.MathUtils, V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), FRONT = V(0, 0, 1);

// 體型：數字是相對原本骨架的倍率。hunch 是往前彎、out 是手臂往外張
const BASE = { height: 1, head: 1, chest: .82, depth: .86, waist: .9, tall: 1, arm: .7, armL: 1, fore: 1, hand: 1.1, thigh: .72, legL: 1, calf: 1, foot: 1.1, hunch: 0, out: 0, belly: 0 };
export const SHAPES = {
  none: { ...BASE, head: 1.12, chest: .74, depth: .8, arm: .52, fore: 1.02, hand: 1.55, thigh: .56, legL: .92, calf: .95, foot: 1.5, hunch: .1 },
  claw: [null,
    { ...BASE, head: 1.16, chest: .76, depth: .8, arm: .5, armL: 1.12, fore: 1, hand: 1.6, thigh: .52, legL: .84, calf: .95, foot: 1.7, hunch: .26, out: .3 },
    { ...BASE, height: 1.04, head: .82, chest: 1.3, depth: 1.25, waist: 1, arm: 1.25, armL: 1.06, fore: 1.15, hand: 1.35, thigh: 1.05, legL: 1, calf: 1.02, foot: 1.2, hunch: .12, out: .34 },
    { ...BASE, height: 1.14, head: .8, chest: 1.85, depth: 1.7, waist: 1.14, tall: 1.06, arm: 1.9, armL: 1.14, fore: 1.2, hand: 1.75, thigh: 1.42, legL: 1, calf: 1.06, foot: 1.4, hunch: .16, out: .5 }],
  mech: [null,
    { ...BASE, head: 1.02, chest: .76, depth: .8, arm: .5, fore: 1, hand: 1.5, thigh: .5, legL: .78, calf: .92, foot: 1.6, out: .5 },
    { ...BASE, height: 1.03, head: .84, chest: 1.14, depth: 1.06, waist: .94, hunch: -.06, arm: .98, fore: 1.05, hand: 1.2, thigh: .92, legL: 1.06, calf: 1.05, foot: 1.2, out: .22 },
    { ...BASE, height: 1.14, head: .7, chest: 1.5, depth: 1.3, waist: 1, tall: 1.06, arm: 1.3, armL: 1.08, fore: 1.12, hand: 1.36, thigh: 1.16, legL: 1.16, calf: 1.1, foot: 1.25, hunch: -.14, out: .36 }],
};
// 練什麼長什麼：前期很誇張，變身之後收斂成壯
export function shapeOf(form, stage, grow = {}) {
  const base = { ...(stage ? SHAPES[form][stage] : SHAPES.none) }, silly = [1, .8, .34, .16][stage], g = key => clamp((grow[key] ?? 0) / 12, 0, 1) ** .7;
  base.fore *= 1 + 1.3 * g("pow") * silly; base.hand *= 1 + 1.15 * g("pow") * silly; base.arm *= 1 + .8 * g("pow") * silly; base.armL *= 1 + .22 * g("pow") * silly; base.out += .5 * g("pow") * silly;
  base.thigh *= 1 + 2.1 * g("spd") * silly; base.calf *= 1 + .3 * g("spd") * silly; base.foot *= 1 + .5 * g("spd") * silly;
  base.out += .35 * g("vit") * silly; base.belly = 1.35 * g("vit") * silly * (stage > 1 ? .25 : 1); base.chest *= 1 + .14 * g("vit"); base.depth *= 1 + .16 * g("vit");
  base.head *= 1 + .8 * g("wit") * silly;
  base.legL *= 1 + .42 * g("cha") * silly; base.waist *= 1 - .1 * g("cha") * silly;
  return base;
}
// 動作：換成型態自己的打法
export const FORM_CLIPS = {
  claw: { idle: ["Idle_Loop", "Idle_Loop", "Idle_Loop", "Idle_Loop"], cross: "Sword_Attack", raise: "Punch_Cross", reach: "Sword_Attack" },
  mech: { idle: ["Idle_Loop", "Idle_Loop", "Idle_Loop", "Idle_Loop"], cross: ["", "Punch_Cross", "Spell_Simple_Shoot", "Spell_Simple_Shoot"], raise: ["", "Punch_Jab", "Punch_Cross", "Spell_Simple_Shoot"], reach: ["", "Sword_Attack", "Spell_Simple_Shoot", "Spell_Simple_Shoot"] },
};
export const clipFor = (form, stage, pose) => { const clip = stage ? FORM_CLIPS[form]?.[pose] : null; return Array.isArray(clip) ? clip[stage] : clip; };

export const FORM_SUIT = {
  claw: [null, { a: "#31406b", b: "#31406b", c: "#f8f4e6", d: "#1d2a5c" }, { a: "#3a3d52", b: "#3a3d52", c: "#f8f4e6", d: "#1b1a22" }, { a: "#1f1d2a", b: "#e02a2a", c: "#fff4d8", d: "#1b1a22" }],
  mech: [null, { a: "#31406b", b: "#31406b", c: "#f8f4e6", d: "#1d2a5c" }, { a: "#f6f2e4", b: "#2a2f45", c: "#ffc21c", d: "#1f4fd8" }, { a: "#fbf7ea", b: "#2a2f45", c: "#ffc21c", d: "#1f4fd8" }],
};

// ── 形狀 ──
const outlineShape = points => { const shape = new THREE.Shape(); points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y)); return shape; };
function slab(points, depth, bevel = .02) {
  const geometry = new THREE.ExtrudeGeometry(outlineShape(points), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 8 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}
const lathe = (profile, sides = 20) => { const geometry = new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y - .5)), sides); return geometry; };
// 鋼爪：微彎、單面開鋒，寬到遠遠看得出來
const CLAW = slab([[-.5, 0], [.5, 0], [.56, .3], [.44, .62], [.08, 1.02], [-.06, .74], [-.34, .4]], .42, .04);
const TINE = new THREE.BoxGeometry(1, 1, 1), DISC = new THREE.CylinderGeometry(1, 1, 1, 24), HEX = new THREE.CylinderGeometry(1, 1, 1, 6), HALF = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI * .52);
const GAUNTLET = lathe([[0, .72], [.03, .98], [.2, 1.12], [.5, 1.02], [.74, .9], [.78, 1.14], [.97, 1.2], [1, .8]]);
const GREAVE = lathe([[0, .74], [.03, 1.02], [.12, 1.14], [.4, 1.12], [.72, .92], [.9, 1.12], [.98, 1.3], [1, .9]]);
const PEC = slab([[0, .5], [.92, .62], [1.1, .2], [.86, -.42], [.3, -.56], [0, -.4]], .4, .1), PEC_L = slab([[0, .5], [-.92, .62], [-1.1, .2], [-.86, -.42], [-.3, -.56], [0, -.4]].reverse(), .4, .1);
const FIN = slab([[-.5, 0], [.5, 0], [.24, .7], [-.3, 1]], .3, .03);
const FUR = GEO.cone;

function paint(width, height, draw) { const board = canvasTexture(width, height); draw(board.ctx, width, height); board.texture.needsUpdate = true; return toon("#ffffff", { map: board.texture }); }
const cardboard = (ctx, w, h) => { ctx.fillStyle = "#d9a566"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "rgba(120,72,30,.28)"; ctx.lineWidth = 3; for (let x = 8; x < w; x += 18) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); } };
const tape = (ctx, x, y, w, h, turn = 0) => { ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.fillStyle = "#fff6dc"; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.restore(); };
const FONT = '"Hero Gothic","Noto Sans TC","Microsoft JhengHei",sans-serif';

// ── 臉 ──
const EYE_Y = 272, CX = 512;
export function drawFormFace(ctx, form, stage, mood, blink) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  if (form === "claw" && stage === 1) {                          // 奇異筆畫的鬍渣和一字眉
    ctx.strokeStyle = ctx.fillStyle = "#1b1a22"; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(CX - 128, EYE_Y - 84); for (let i = 1; i <= 12; i++) ctx.lineTo(CX - 128 + i * 21.4, EYE_Y - 72 + (i % 2 ? 11 : -11)); ctx.stroke();
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) { const y = EYE_Y + 6 + i * 21; ctx.beginPath(); ctx.moveTo(CX + side * (236 - i * 5), y); ctx.lineTo(CX + side * (176 - i * 4 + (i % 2) * 20), y + 15); ctx.stroke(); }
    ctx.lineWidth = 6; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(CX + i * 24, EYE_Y + 156); ctx.lineTo(CX + i * 25, EYE_Y + 172); ctx.stroke(); }
  }
  if (form === "claw" && stage >= 2) {
    // 下巴鬍渣、鬢角、眼周黑紋、獠牙
    ctx.fillStyle = "rgba(70,40,34,.34)"; ctx.beginPath(); ctx.moveTo(CX - 236, EYE_Y + 40); ctx.quadraticCurveTo(CX - 120, EYE_Y + 70, CX - 88, EYE_Y + 100); ctx.quadraticCurveTo(CX, EYE_Y + 66, CX + 88, EYE_Y + 100); ctx.quadraticCurveTo(CX + 120, EYE_Y + 70, CX + 236, EYE_Y + 40); ctx.lineTo(CX + 236, 512); ctx.lineTo(CX - 236, 512); ctx.fill();
    ctx.fillStyle = "#2b2230"; ctx.strokeStyle = INK; ctx.lineWidth = 6;
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(CX + side * 256, EYE_Y - 90); ctx.lineTo(CX + side * 196, EYE_Y - 40); ctx.lineTo(CX + side * 206, EYE_Y + 30); ctx.lineTo(CX + side * 150, EYE_Y + 78); ctx.lineTo(CX + side * 186, EYE_Y + 82); ctx.lineTo(CX + side * 118, EYE_Y + 142); ctx.lineTo(CX + side * 196, EYE_Y + 142); ctx.lineTo(CX + side * 262, EYE_Y + 90); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    if (stage === 3) {
      ctx.translate(CX, EYE_Y); ctx.scale(1.2, 1.2); ctx.translate(-CX, -EYE_Y + 6);
      for (const side of [-1, 1]) {
        const x = CX + side * 82;
        ctx.fillStyle = "#1f1d2a"; ctx.beginPath(); ctx.moveTo(CX + side * 8, EYE_Y - 14); ctx.quadraticCurveTo(x, EYE_Y - 92, CX + side * 206, EYE_Y - 118); ctx.lineTo(CX + side * 168, EYE_Y - 6); ctx.lineTo(CX + side * 196, EYE_Y + 70); ctx.quadraticCurveTo(x + side * 30, EYE_Y + 50, CX + side * 40, EYE_Y + 38); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = blink ? "#1f1d2a" : "#fffdf0"; ctx.beginPath(); ctx.moveTo(CX + side * 40, EYE_Y + 10); ctx.lineTo(CX + side * 138, EYE_Y - 34); ctx.quadraticCurveTo(CX + side * 128, EYE_Y + 24, CX + side * 74, EYE_Y + 26); ctx.closePath(); ctx.fill(); ctx.stroke();
        if (!blink) { ctx.fillStyle = "#e02a2a"; ctx.beginPath(); ctx.arc(CX + side * 88, EYE_Y + 3, 10, 0, 7); ctx.fill(); }
      }
      const wide = mood === "shout" || mood === "grin", my = EYE_Y + 112;
      ctx.fillStyle = "#6b1a28"; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(CX - 82, my - 20); ctx.quadraticCurveTo(CX, my - (wide ? 6 : 2), CX + 82, my - 24); ctx.quadraticCurveTo(CX + 60, my + (wide ? 62 : 26), CX, my + (wide ? 60 : 26)); ctx.quadraticCurveTo(CX - 60, my + (wide ? 60 : 26), CX - 82, my - 20); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = "#fffdf5"; ctx.fillRect(CX - 90, my - 34, 180, 32 + (wide ? 8 : 8)); if (!wide) ctx.fillRect(CX - 90, my + 9, 180, 20);
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(CX + side * 34, my - 10); ctx.lineTo(CX + side * 48, my + 32); ctx.lineTo(CX + side * 62, my - 10); ctx.fill(); }
      ctx.lineWidth = 4; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(CX + i * 22, my - 30); ctx.lineTo(CX + i * 22, my + 8); ctx.stroke(); } ctx.restore(); ctx.lineWidth = 8; ctx.stroke();
      ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(CX - 14, EYE_Y + 34); ctx.lineTo(CX + 14, EYE_Y + 60); ctx.lineTo(CX - 12, EYE_Y + 66); ctx.stroke();
      ctx.strokeStyle = "#c2453a"; ctx.lineWidth = 8; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(CX + 128 + i * 20, EYE_Y + 48); ctx.lineTo(CX + 112 + i * 20, EYE_Y + 96); ctx.stroke(); }
    }
  }
  if (form === "mech" && stage === 3) {                          // 整張面罩
    ctx.fillStyle = "#fbf7ea"; ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = "#1f4fd8"; ctx.fillRect(0, 0, CX - 216, 512); ctx.fillRect(CX + 216, 0, 1024, 512);
    ctx.strokeStyle = INK; ctx.lineWidth = 9;
    ctx.fillStyle = "#1f4fd8"; ctx.beginPath(); ctx.moveTo(CX - 216, 0); ctx.lineTo(CX - 216, EYE_Y - 96); ctx.lineTo(CX - 70, EYE_Y - 60); ctx.lineTo(CX, EYE_Y - 118); ctx.lineTo(CX + 70, EYE_Y - 60); ctx.lineTo(CX + 216, EYE_Y - 96); ctx.lineTo(CX + 216, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#d5cfbd"; for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(CX + side * 216, EYE_Y - 20); ctx.lineTo(CX + side * 150, EYE_Y + 60); ctx.lineTo(CX + side * 120, 512); ctx.lineTo(CX + side * 216, 512); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    for (const side of [-1, 1]) {
      ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(CX + side * 26, EYE_Y + 24); ctx.lineTo(CX + side * 176, EYE_Y - 40); ctx.lineTo(CX + side * 160, EYE_Y + 34); ctx.lineTo(CX + side * 54, EYE_Y + 48); ctx.closePath(); ctx.fill();
      ctx.fillStyle = blink ? "#178a94" : "#62f6ea"; ctx.beginPath(); ctx.moveTo(CX + side * 46, EYE_Y + 22); ctx.lineTo(CX + side * 158, EYE_Y - 22); ctx.lineTo(CX + side * 146, EYE_Y + 22); ctx.lineTo(CX + side * 62, EYE_Y + 34); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(CX + side * 78, EYE_Y + 16); ctx.lineTo(CX + side * 146, EYE_Y - 10); ctx.lineTo(CX + side * 138, EYE_Y + 10); ctx.lineTo(CX + side * 84, EYE_Y + 24); ctx.closePath(); ctx.fill();
    }
    ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(CX - 70, EYE_Y + 108); ctx.lineTo(CX - 44, EYE_Y + 136); ctx.lineTo(CX + 44, EYE_Y + 136); ctx.lineTo(CX + 70, EYE_Y + 108); ctx.stroke();
    ctx.lineWidth = 6; for (const x of [-24, 0, 24]) { ctx.beginPath(); ctx.moveTo(CX + x, EYE_Y + 154); ctx.lineTo(CX + x, EYE_Y + 188); ctx.stroke(); }
    ctx.fillStyle = "#ffc21c"; ctx.beginPath(); ctx.moveTo(CX, EYE_Y - 92); ctx.lineTo(CX + 22, EYE_Y - 58); ctx.lineTo(CX, EYE_Y - 24); ctx.lineTo(CX - 22, EYE_Y - 58); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// ── 裝備 ──
export function createGear({ powerRoot, head, at, turnOf }) {
  const steel = toon("#eef3fa"), steelDark = toon("#7d8aa0"), dark = toon("#2a2f45"), white = toon("#fbf7ea"), cobalt = toon("#1f4fd8"), gold = toon("#ffc21c"), red = toon("#e02a2a"), black = toon("#1f1d2a"), hair = toon("#2b2230"), streak = toon("#f8f4e6"), wrap = toon("#fff0c8"), wood = toon("#c98a48");
  const glow = new THREE.MeshBasicMaterial({ color: "#62f6ea" }), hot = new THREE.MeshBasicMaterial({ color: "#ffffff" }), flameOut = new THREE.MeshBasicMaterial({ color: "#ff8a1c" }), flameIn = new THREE.MeshBasicMaterial({ color: "#fff3a0" });
  const groups = {}, group = (id, parent = powerRoot) => { const holder = new THREE.Group(); holder.visible = false; parent.add(holder); (groups[id] ??= []).push(holder); return holder; };
  const add = (parent, geometry, material, position = [0, 0, 0], scale = [1, 1, 1], turn = [0, 0, 0], ink = INK_FINE) => { const mesh = piece(parent, geometry, material, ink); mesh.position.set(...position); mesh.scale.set(...scale); mesh.rotation.set(...turn); mesh.traverse(node => { node.frustumCulled = false; }); return mesh; };

  // 每隻手一組：原點在手，y 往指尖，z 往手背
  const hands = [0, 1].map(() => {
    const fork = group("fork"), claws = group("claws"), knuckle = group("knuckle");
    for (const [i, x] of [-.1, 0, .1].entries()) {
      const one = new THREE.Group(); one.position.set(x, .08, .03); one.rotation.z = -x * 2.2; fork.add(one);
      add(one, GEO.limb, steel, [0, .1, 0], [.017, .24, .013]); add(one, GEO.plate, steel, [0, .26, 0], [.048, .035, .013]);
      for (const t of [-.036, -.012, .012, .036]) add(one, TINE, steel, [t, .35, 0], [.013, .15, .013]);
      add(claws, CLAW, steel, [x * 1.02, .03, .05 - Math.abs(x) * .16], [.075, .62 - Math.abs(x) * .7, .05], [0, Math.PI / 2 * .32, -x * 1.5]).userData.lead = i;
    }
    add(fork, GEO.cuff, wrap, [0, -.02, 0], [.105, .1, .105]); add(fork, GEO.cuff, wrap, [0, .07, 0], [.11, .05, .115], [.2, 0, .12]);
    add(knuckle, GEO.plate, black, [0, .03, .06], [.17, .055, .05]); for (const x of [-.105, 0, .105]) add(knuckle, GEO.ball, red, [x, .035, .11], [.03, .03, .024]);
    return { fork, claws, knuckle };
  });
  // 前臂：y 從手肘往手，z 是外側
  const arms = [0, 1].map(() => {
    const cans = group("cans"), gaunt = group("gaunt"), band = group("band");
    const label = paint(256, 128, (ctx, w, h) => { ctx.fillStyle = "#e02a2a"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#ffcf1f"; ctx.fillRect(0, 18, w, 12); ctx.fillRect(0, h - 30, w, 12); ctx.fillStyle = "#fff"; ctx.font = `900 50px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; for (const x of [64, 192]) ctx.fillText("鮪魚", x, h / 2 + 2); });
    for (const y of [-.3, .22]) { add(cans, DISC, label, [0, y, 0], [1.18, .42, 1.18]); for (const e of [-.23, .23]) add(cans, DISC, steel, [0, y + e, 0], [1.28, .05, 1.28]); }
    add(gaunt, GAUNTLET, white); add(gaunt, GEO.plate, cobalt, [0, .02, .95], [.5, .3, .34]); add(gaunt, HEX, dark, [0, .02, 1.28], [.26, .1, .26], [Math.PI / 2, 0, 0]); add(gaunt, HEX, glow, [0, .02, 1.33], [.17, .1, .17], [Math.PI / 2, 0, 0], null);
    add(gaunt, DISC, gold, [0, .28, 0], [1.05, .05, 1.05]); add(gaunt, FIN, cobalt, [0, -.36, 1.02], [.5, .6, .5], [2.9, Math.PI / 2, 0]);
    add(band, GEO.cuff, black, [0, .2, 0], [1.12, .34, 1.12]); add(band, DISC, red, [0, .05, 0], [1.2, .06, 1.2]); add(band, DISC, red, [0, .37, 0], [1.2, .06, 1.2]);
    return { cans, gaunt, band };
  });
  const palms = [0, 1].map(() => { const palm = group("palm"); add(palm, DISC, dark, [0, .02, 0], [.085, .05, .085]); add(palm, DISC, glow, [0, .06, 0], [.06, .03, .06], [0, 0, 0], null); add(palm, DISC, hot, [0, .075, 0], [.032, .03, .032], [0, 0, 0], null); return palm; });
  const blasts = [0, 1].map(() => { const beam = group("blast"); beam.add(new THREE.Mesh(GEO.limb, new THREE.MeshBasicMaterial({ color: "#62f6ea", transparent: true, opacity: .8, depthWrite: false })), new THREE.Mesh(GEO.limb, hot), new THREE.Mesh(GEO.ball, hot)); beam.children.forEach(mesh => { mesh.frustumCulled = false; }); return beam; });
  // 肩膀：y 往上、x 往外
  const shoulders = [-1, 1].map(side => {
    const pad = group("pad"), fur = group("fur");
    add(pad, HALF, white, [0, 0, 0], [.21, .2, .21], [0, 0, 0], INK_BODY); add(pad, DISC, gold, [0, -.005, 0], [.222, .032, .222]); add(pad, HALF, cobalt, [side * .035, .075, 0], [.165, .165, .165]); add(pad, GEO.plate, dark, [side * .165, .02, 0], [.03, .035, .1]); add(pad, GEO.plate, glow, [side * .19, .02, 0], [.016, .018, .08], [0, 0, 0], null);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; add(fur, FUR, hair, [Math.cos(a) * .075, .035, Math.sin(a) * .1], [.075, .23, .06], [Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15 - side * .3]); }
    return { pad, fur };
  });
  // 胸：原點在上胸
  const chest = group("chest");
  add(chest, PEC, white, [.012, .02, .15], [.185, .2, .16], [0, .3, 0], INK_BODY); add(chest, PEC_L, white, [-.012, .02, .15], [.185, .2, .16], [0, -.3, 0], INK_BODY);
  add(chest, GEO.plate, cobalt, [0, .15, .05], [.17, .045, .12], [.35, 0, 0]);
  const core = [add(chest, HEX, dark, [0, .005, .235], [.098, .07, .098], [Math.PI / 2, 0, 0]), add(chest, HEX, glow, [0, .005, .262], [.074, .06, .074], [Math.PI / 2, 0, 0], null), add(chest, HEX, hot, [0, .005, .278], [.036, .06, .036], [Math.PI / 2, 0, 0], null)];
  add(chest, GEO.plate, cobalt, [0, .02, -.2], [.2, .2, .08], [0, 0, 0], INK_BODY);
  const pack = [-1, 1].map(side => { add(chest, FIN, white, [side * .2, .06, -.24], [.17, .46, .2], [-.3, 0, -side * .72], INK_BODY); add(chest, FIN, cobalt, [side * .21, -.03, -.25], [.12, .32, .18], [-.3, 0, -side * 1.25]); add(chest, GEO.cuff, dark, [side * .1, -.2, -.25], [.06, .12, .06]); return V(side * .1, -.28, -.26); });
  const beamCore = group("unibeam"); beamCore.add(new THREE.Mesh(GEO.limb, new THREE.MeshBasicMaterial({ color: "#62f6ea", transparent: true, opacity: .8, depthWrite: false })), new THREE.Mesh(GEO.limb, hot)); beamCore.children.forEach(mesh => { mesh.frustumCulled = false; });
  // 腰
  const belt = group("belt"); add(belt, DISC, dark, [0, 0, 0], [.205, .085, .15]); add(belt, HEX, gold, [0, 0, .15], [.062, .05, .062], [Math.PI / 2, 0, 0]); for (const side of [-1, 1]) add(belt, GEO.plate, white, [side * .2, -.08, 0], [.04, .12, .1], [0, 0, side * .24]);
  const clawBelt = group("clawBelt"); add(clawBelt, DISC, black, [0, 0, 0], [.225, .075, .165]); add(clawBelt, GEO.plate, steel, [0, 0, .17], [.066, .046, .026]); for (const x of [-.032, 0, .032]) add(clawBelt, TINE, red, [x, 0, .2], [.012, .06, .012], [0, 0, -.35], null);
  // 小腿和膝蓋
  const shins = [0, 1].map(() => { const greave = group("greave"), knee = group("knee"); add(greave, GREAVE, white, [0, 0, 0], [1, 1, 1], [0, 0, 0], INK_BODY); add(greave, GEO.plate, cobalt, [0, .06, .92], [.46, .33, .3]); add(greave, DISC, gold, [0, .33, 0], [1.12, .05, 1.12]); add(knee, GEO.ball, cobalt, [0, 0, .05], [.092, .1, .08]); add(knee, GEO.ball, gold, [0, 0, .125], [.035, .038, .02]); return { greave, knee }; });
  const jets = Array.from({ length: 4 }, () => { const jet = group("jet"); add(jet, FUR, flameOut, [0, 0, 0], [.075, .4, .075], [Math.PI, 0, 0]); const inner = new THREE.Mesh(FUR, flameIn); inner.scale.set(.042, .26, .042); inner.rotation.x = Math.PI; inner.frustumCulled = false; jet.add(inner); return jet; });

  // 紙箱戰甲
  const box = group("box");
  const boxFront = paint(512, 512, (ctx, w, h) => {
    cardboard(ctx, w, h); tape(ctx, w / 2, 26, w, 44); tape(ctx, 60, 440, 150, 38, -.5);
    ctx.strokeStyle = "#e02a2a"; ctx.fillStyle = "#62f6ea"; ctx.lineWidth = 15; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .5; ctx.lineTo(w / 2 + Math.cos(a) * 88 + (i % 2) * 8, 206 + Math.sin(a) * 84); } ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#1b1a22"; ctx.textAlign = "center"; ctx.font = `900 40px ${FONT}`; ctx.save(); ctx.translate(w / 2, 220); ctx.rotate(-.08); ctx.fillText("能源", 0, 0); ctx.restore();
    ctx.save(); ctx.translate(w / 2 + 40, 404); ctx.rotate(-.07); ctx.strokeStyle = "#e02a2a"; ctx.lineWidth = 10; ctx.strokeRect(-150, -54, 300, 104); ctx.fillStyle = "#e02a2a"; ctx.font = `900 78px ${FONT}`; ctx.fillText("易 碎", 0, 28); ctx.restore();
  }), boxSide = paint(256, 256, (ctx, w, h) => { cardboard(ctx, w, h); tape(ctx, w / 2, 14, w, 24); ctx.fillStyle = "#1b1a22"; ctx.textAlign = "center"; ctx.font = `900 34px ${FONT}`; ctx.fillText("此面朝上", w / 2, 150); ctx.font = `900 70px ${FONT}`; ctx.fillText("↓", w / 2, 220); }), boxPlain = paint(128, 128, cardboard);
  const crate = new THREE.BoxGeometry(1, 1, 1);
  const carton = (parent, position, scale, mats, turn = [0, 0, 0]) => { const mesh = new THREE.Mesh(crate, mats), hull = new THREE.Mesh(crate, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); hull.scale.set(1 + .05 / scale[0], 1 + .05 / scale[1], 1 + .05 / scale[2]); mesh.add(hull); mesh.position.set(...position); mesh.scale.set(...scale); mesh.rotation.set(...turn); mesh.frustumCulled = hull.frustumCulled = false; parent.add(mesh); return mesh; };
  carton(box, [0, -.13, .02], [.64, .66, .5], [boxSide, boxSide, boxPlain, boxPlain, boxFront, boxSide], [0, 0, .04]);
  for (const side of [-1, 1]) { carton(box, [side * .4, -.44, .02], [.2, .02, .44], boxPlain, [0, 0, side * .75]);
    const cola = toon("#6b2a1c"); add(box, GEO.ball, cola, [side * .13, .1, -.36], [.085, .12, .085]); add(box, GEO.limb, cola, [side * .13, -.02, -.36], [.085, .26, .085]); add(box, DISC, red, [side * .13, -.02, -.36], [.092, .1, .092]); add(box, DISC, white, [side * .13, -.18, -.36], [.04, .06, .04]); }
  const boxHead = group("boxHead", head), eyes = canvasTexture(512, 512), eyesTone = toon("#ffffff", { map: eyes.texture });
  carton(boxHead, [0, .02, 0], [1.16, 1.06, 1.06], [boxSide, boxSide, boxPlain, boxPlain, eyesTone, boxPlain], [0, 0, -.06]);
  add(boxHead, GEO.limb, steel, [.34, .74, 0], [.022, .42, .022], [0, 0, -.2]); add(boxHead, GEO.ball, steel, [.39, 1.02, 0], [.1, .13, .035], [0, 0, -.2]);     // 湯匙天線
  for (const side of [-1, 1]) add(boxHead, DISC, wood, [side * .63, -.02, 0], [.15, .08, .15], [0, 0, Math.PI / 2]);
  let boxMood = "";
  function drawBox(mood, blink) {
    const key = `${mood}${blink}`; if (key === boxMood) return; boxMood = key;
    const { ctx } = eyes; cardboard(ctx, 512, 512); tape(ctx, 256, 20, 512, 34);
    ctx.fillStyle = "#33202a"; ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(58, 150); ctx.lineTo(452, 132); ctx.lineTo(462, 282); ctx.lineTo(48, 296); ctx.closePath(); ctx.fill(); ctx.stroke();
    for (const side of [-1, 1]) { const x = 256 + side * 92, wide = mood === "ouch" ? .7 : 1.05; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(x, 214, 58, blink ? 5 : 58 * wide, 0, 0, 7); ctx.fill(); if (!blink) { ctx.fillStyle = "#19b6a4"; ctx.beginPath(); ctx.arc(x - side * 12, 220, 27, 0, 7); ctx.fill(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x - side * 12, 220, 14, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x - side * 12 - 8, 210, 8, 0, 7); ctx.fill(); } }
    ctx.lineWidth = 11; ctx.strokeStyle = "#e02a2a"; ctx.beginPath(); if (mood === "ouch") { ctx.moveTo(180, 400); for (let i = 1; i < 7; i++) ctx.lineTo(180 + i * 25, 400 + (i % 2 ? -18 : 18)); } else { ctx.moveTo(150, 364); ctx.quadraticCurveTo(256, mood === "shout" ? 480 : 440, 366, 352); if (mood === "shout" || mood === "grin") ctx.closePath(); } ctx.stroke();
    ctx.fillStyle = "#1b1a22"; ctx.textAlign = "center"; ctx.font = `900 42px ${FONT}`; ctx.save(); ctx.translate(256, 96); ctx.rotate(-.05); ctx.fillText("戰甲 1 號", 0, 0); ctx.restore();
    eyes.texture.needsUpdate = true;
  }
  // 頭：狂獸的鬃毛、戰甲的頭盔
  const mane = group("mane", head), burns = group("burns", head), helmet = group("helmet", head);
  for (const [x, y, z, ax, ay, az, length, radius, light] of [[0, .95, .4, .12, .5, -.7, .78, .24, 1], [.34, .9, .32, .52, .74, -.45, .72, .24], [-.34, .9, .32, -.52, .74, -.45, .72, .24], [.66, .72, .1, .95, .62, -.4, .7, .22], [-.66, .72, .1, -.95, .62, -.4, .7, .22], [.86, .3, -.12, 1, .12, -.45, .62, .2], [-.86, .3, -.12, -1, .12, -.45, .62, .2],
    [0, .8, -.35, 0, .55, -1, .85, .28], [.42, .6, -.6, .5, .25, -1, .8, .26], [-.42, .6, -.6, -.5, .25, -1, .8, .26], [0, .3, -.95, 0, -.25, -1, .82, .28], [.5, .02, -.82, .6, -.45, -.8, .68, .24], [-.5, .02, -.82, -.6, -.45, -.8, .68, .24], [0, -.2, -.95, 0, -.9, -.6, .62, .26]]) {
    const mesh = add(mane, FUR, light ? streak : hair, [0, 0, 0], [radius, length, radius * .72], [0, 0, 0], INK_BODY); mesh.position.copy(V(x, y, z).normalize()).multiplyScalar(.42); mesh.quaternion.setFromUnitVectors(UP, V(ax, ay, az).normalize());
  }
  for (const side of [-1, 1]) for (const [y, z, down, length] of [[-.02, .16, -.55, .32], [-.16, .2, -.8, .32], [-.28, .22, -1.1, .3]]) { const mesh = add(burns, FUR, hair, [side * .45 + side * y * .12, y, z], [.1, length, .07]); mesh.quaternion.setFromUnitVectors(UP, V(side * .62, down, .32).normalize()); }
  add(helmet, new THREE.SphereGeometry(.575, 32, 18, 0, Math.PI * 2, 0, Math.PI * .5), cobalt, [0, .035, -.05], [1, 1.04, 1.02], [-.42, 0, 0], INK_BODY);
  add(helmet, FIN, gold, [0, .4, -.02], [.62, .42, .16], [0, Math.PI / 2, 0]); add(helmet, GEO.plate, white, [0, -.42, .27], [.17, .09, .14], [-.2, 0, 0]);
  for (const side of [-1, 1]) { add(helmet, DISC, white, [side * .53, -.02, -.02], [.18, .14, .18], [0, 0, Math.PI / 2], INK_BODY); add(helmet, DISC, glow, [side * .61, -.02, -.02], [.09, .04, .09], [0, 0, Math.PI / 2], null); add(helmet, FIN, gold, [side * .6, .1, -.06], [.16, .5, .12], [-.5, Math.PI / 2, 0]); }
  // 撕破的袖子、狗牌似的哨子
  const rags = [0, 1].map(() => { const rag = group("rag"); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; add(rag, FUR, toon("#3a3d52"), [Math.cos(a) * .62, .1, Math.sin(a) * .62], [.42, .5, .2], [Math.sin(a) * .3, -a, -Math.cos(a) * .3]); } return rag; });
  const whistle = group("whistle"); add(whistle, GEO.ring, gold, [0, .16, .02], [.12, .12, .12], [1.15, 0, 0], null); add(whistle, GEO.ball, gold, [0, .02, .2], [.042, .042, .03]); add(whistle, GEO.plate, gold, [.045, .035, .2], [.04, .014, .02]);

  // 肢體座標：y 沿著骨頭、z 盡量朝 front
  const basis = new THREE.Matrix4(), sideways = V(0, 0, 0), ahead = V(0, 0, 0);
  function along(object, from, to, front, at01, rx, length, rz = rx) {
    const axis = to.clone().sub(from), long = axis.length(); axis.divideScalar(long || 1);
    sideways.crossVectors(axis, front).normalize(); ahead.crossVectors(sideways, axis).normalize(); basis.makeBasis(sideways, axis, ahead);
    object.quaternion.setFromRotationMatrix(basis); object.position.copy(from).lerp(to, at01); object.scale.set(rx, length ?? long, rz); object.visible = true;
  }
  const VISIBLE = { claw: [[], ["fork"], ["claws", "burns", "mane", "whistle"], ["claws", "knuckle", "band", "fur", "mane", "burns", "clawBelt"]], mech: [[], ["cans", "box", "boxHead"], ["cans", "gaunt", "palm", "pad", "chest", "belt", "greave", "knee"], ["gaunt", "palm", "pad", "chest", "belt", "greave", "knee", "helmet", "jet"]] };

  return {
    hidesHair: (form, stage) => form === "claw" ? stage >= 2 : form === "mech" && (stage === 1 || stage === 3), hidesHead: (form, stage) => form === "mech" && stage === 1,
    update({ form, stage, shape, time, pose, mood, blink, sides, scale, beam: long }) {
      for (const list of Object.values(groups)) for (const item of list) item.visible = false;
      if (!stage) return;
      const show = new Set(VISIBLE[form][stage]), firing = pose === "cross" || pose === "raise" || pose === "reach", on = id => show.has(id);
      for (const id of ["boxHead", "mane", "burns", "helmet"]) if (on(id)) groups[id][0].visible = true;
      if (on("mane")) groups.mane[0].scale.setScalar(stage === 3 ? 1.12 : .86);
      if (on("boxHead")) drawBox(mood, blink);
      const upper = at("spine_03"), turn = turnOf("spine_03"), wide = .5 + shape.chest * .5;
      const onBody = (object, name, offset, size) => { object.quaternion.copy(turnOf(name)); object.position.copy(at(name)).add(offset.multiplyScalar(scale).applyQuaternion(object.quaternion)); object.scale.setScalar(size * scale); object.visible = true; };
      if (on("box")) { onBody(groups.box[0], "spine_03", V(0, .02, 0), 1); groups.box[0].rotation.z += Math.sin(time * 2.4) * .02; }
      if (on("chest")) { onBody(chest, "spine_03", V(0, .05, 0), .72 + shape.chest * .3); const pulse = 1 + .1 * Math.sin(time * 5); core[1].scale.set(.074 * pulse, .06, .074 * pulse); }
      if (on("belt")) onBody(belt, "pelvis", V(0, .13, 0), .72 + shape.waist * .3);
      if (on("clawBelt")) onBody(clawBelt, "pelvis", V(0, .13, 0), .78 + shape.waist * .3);
      if (on("whistle")) onBody(whistle, "spine_03", V(0, .02, .05), .9 + shape.chest * .1);
      sides.forEach(({ side, out, shoulder, elbow, hand, tip }, i) => {
        const real = stage === 3 || i === 1, back = V(out, .15, -.35).normalize(), r = .066 * shape.arm * shape.fore * scale;
        // 爪子和叉子：沿著前臂往外伸，出拳時更長
        const dir = tip, reach = hand.clone().addScaledVector(dir, .1 * shape.hand * scale), end = reach.clone().add(dir), size = shape.hand * scale;
        if (on("fork")) along(hands[i].fork, reach, end, back, 0, .92 * size, .92 * size);
        if (on("claws")) along(hands[i].claws, reach, end, back, 0, (stage === 3 ? 1 : .86) * size, (stage === 3 ? 1.1 : .86) * (firing ? 1.22 : 1) * size);
        if (on("knuckle")) along(hands[i].knuckle, reach, end, back, 0, .74 * size, .8 * size);
        if (on("cans") && (stage === 1 || i === 0)) along(arms[i].cans, elbow, hand, back, .5, .098 * scale, elbow.distanceTo(hand) * .82);
        if (on("gaunt") && real) along(arms[i].gaunt, elbow, hand, back, .53, 1.42 * r, elbow.distanceTo(hand) * 1.02);
        if (on("band")) along(arms[i].band, elbow, hand, back, .62, 1.14 * r, elbow.distanceTo(hand));
        if (on("rag")) along(rags[i], shoulder, elbow, FRONT, .2, .12 * shape.arm * scale, .3 * scale);
        if (on("palm") && real) { along(palms[i], hand, hand.clone().add(dir), back, 0, size, size); palms[i].position.addScaledVector(dir, .13 * size); }
        if (on("pad") && real) { const pad = shoulders[i].pad; pad.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromAxisAngle(FRONT, -out * .5)); pad.position.copy(shoulder).add(V(out * .035, .05, 0).multiplyScalar(scale)); pad.scale.setScalar((.62 + .3 * shape.arm) * scale); pad.visible = true; }
        if (on("fur")) { const fur = shoulders[i].fur; fur.quaternion.copy(turn); fur.position.copy(shoulder).add(V(-out * .02, .1, -.07).multiplyScalar(scale)); fur.scale.setScalar(1.05 * wide * scale); fur.visible = true; }
        const knee = at(`calf_${side}`), ankle = at(`foot_${side}`), shin = .088 * shape.thigh * shape.calf * scale;
        if (on("greave")) along(shins[i].greave, knee, ankle, FRONT, .56, 1.42 * shin, knee.distanceTo(ankle) * .86);
        if (on("knee")) { shins[i].knee.position.copy(knee); shins[i].knee.scale.setScalar((.62 + .42 * shape.thigh) * scale); shins[i].knee.position.z += .03 * shape.thigh * scale; shins[i].knee.visible = true; }
        if (on("jet")) { const jet = jets[i]; jet.position.copy(ankle).add(V(0, -.16 * scale, 0)); jet.scale.setScalar((1.25 + .2 * Math.sin(time * 31 + i)) * scale); jet.visible = true; }
      });
      if (on("jet")) pack.forEach((spot, i) => { const jet = jets[2 + i]; jet.position.copy(chest.position).add(spot.clone().multiplyScalar(chest.scale.x).applyQuaternion(chest.quaternion)); jet.scale.setScalar((.95 + .16 * Math.sin(time * 27 + i * 2)) * scale); jet.visible = true; });
      if (form === "mech" && stage >= 2 && firing) sides.forEach(({ hand, tip }, i) => { if (i !== (sides[0].hand.y > sides[1].hand.y ? 0 : 1)) return; const beam = blasts[i], from = hand.clone().addScaledVector(tip, .2 * scale); along(beam, from, from.clone().add(tip), UP, 0, 1, 1); const [outer, inner, flash] = beam.children, beat = 1 + .25 * Math.sin(time * 60); outer.visible = inner.visible = Boolean(long); outer.position.y = inner.position.y = 1.1; outer.scale.set(.1 * beat, 2.2, .1 * beat); inner.scale.set(.05 * beat, 2.2, .05 * beat); flash.scale.setScalar((long ? .11 : .19) * beat); });
    },
    bounds(target) { for (const id of ["claws", "fork", "chest", "boxHead", "pad", "mane"]) for (const item of groups[id]) if (item.visible) target.expandByObject(item); },
  };
}
