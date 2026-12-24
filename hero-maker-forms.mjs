// 英雄型態：先爆笑、後帥。每種型態三階段，第一階是自己亂做的，第三階才是真的英雄。
// claw＝鋼爪狂獸（叉子 → 真爪 → 狂獸）；mech＝動力戰甲（紙箱 → 修一半 → 全裝甲）
import * as THREE from "three";
import { toon, piece, canvasTexture, GEO, INK, INK_BODY, INK_FINE } from "./hero-maker-hero-cel.mjs";

const { lerp, clamp } = THREE.MathUtils, V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

// 體型：數字是相對原本骨架的倍率。hunch 是往前彎、out 是手臂往外張
// 公仔：比例已經雕進零件裡，這裡只剩整體大小和姿勢
export const TOY = { size: 1, height: 1, head: 1, chest: 1, depth: 1, waist: 1, tall: .78, arm: 1, armL: 1, fore: 1, hand: 1, wide: 1, thigh: 1, legL: .49, calf: 1, foot: 1, hunch: 0, out: 0, belly: 0 };
export const SHAPES = {
  none: { ...TOY, size: .96, wide: .58, hunch: .08, out: .16 },
  claw: [null,
    { ...TOY, size: .98, wide: .58, hunch: .2, out: .5, hand: 1.05 },
    { ...TOY, size: 1.02, hunch: .1, out: .34 },
    { ...TOY, size: 1.12, arm: 1.08, chest: 1.06, hunch: .14, out: .46 }],
  mech: [null,
    { ...TOY, size: .98, wide: .66, out: .62 },
    { ...TOY, size: 1.02, out: .26 },
    { ...TOY, size: 1.12, hunch: -.08, out: .4 }],
};
// 練什麼長什麼：前期很誇張，變身之後收斂成壯
export function shapeOf(form, stage, grow = {}, body = "male") {
  const base = { ...(stage ? SHAPES[form][stage] : SHAPES.none) }, silly = [1, .8, .34, .16][stage], g = key => clamp((grow[key] ?? 0) / 12, 0, 1) ** .7;
  base.fore *= 1 + 1.3 * g("pow") * silly; base.hand *= 1 + 1.15 * g("pow") * silly; base.arm *= 1 + .8 * g("pow") * silly; base.armL *= 1 + .22 * g("pow") * silly; base.out += .5 * g("pow") * silly;
  base.thigh *= 1 + .75 * g("spd") * silly; base.calf *= 1 + 1.1 * g("spd") * silly; base.foot *= 1 + .5 * g("spd") * silly;
  base.out += .35 * g("vit") * silly; base.belly = 1.35 * g("vit") * silly * (stage > 1 ? .25 : 1); base.chest *= 1 + .14 * g("vit"); base.depth *= 1 + .16 * g("vit");
  base.head *= 1 + .8 * g("wit") * silly;
  base.legL *= 1 + .42 * g("cha") * silly; base.waist *= 1 - .1 * g("cha") * silly;
  if (body === "female") { base.waist *= .9; base.chest *= .92; base.arm *= .86; base.wide *= .92; base.thigh *= 1.1; base.legL *= 1.08; }
  if (body === "neutral") { base.chest *= 1.12; base.depth *= 1.1; base.arm *= .92; base.legL *= .88; base.size *= .97; }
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
const DISC = new THREE.CylinderGeometry(1, 1, 1, 24);

function paint(width, height, draw) { const board = canvasTexture(width, height); draw(board.ctx, width, height); board.texture.needsUpdate = true; return toon("#ffffff", { map: board.texture }); }
const cardboard = (ctx, w, h) => { ctx.fillStyle = "#d9a566"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "rgba(120,72,30,.28)"; ctx.lineWidth = 3; for (let x = 8; x < w; x += 18) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); } };
const tape = (ctx, x, y, w, h, turn = 0) => { ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.fillStyle = "#fff6dc"; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.restore(); };
const FONT = '"Hero Gothic","Noto Sans TC","Microsoft JhengHei",sans-serif';

// ── 裝備 ──
export function createGear({ powerRoot, head, at, turnOf }) {
  const steel = toon("#eef3fa"), white = toon("#fbf7ea"), red = toon("#e02a2a"), wood = toon("#c98a48");
  const hot = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const groups = {}, group = (id, parent = powerRoot) => { const holder = new THREE.Group(); holder.visible = false; parent.add(holder); (groups[id] ??= []).push(holder); return holder; };
  const add = (parent, geometry, material, position = [0, 0, 0], scale = [1, 1, 1], turn = [0, 0, 0], ink = INK_FINE) => { const mesh = piece(parent, geometry, material, ink); mesh.position.set(...position); mesh.scale.set(...scale); mesh.rotation.set(...turn); mesh.traverse(node => { node.frustumCulled = false; }); return mesh; };

  const canInk = new THREE.MeshBasicMaterial({ color: "#15101c", side: THREE.BackSide });
  // 前臂：y 從手肘往手，z 是外側
  const arms = [0, 1].map(() => {
    const cans = group("cans");
    const label = paint(256, 128, (ctx, w, h) => { ctx.fillStyle = "#e02a2a"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#ffcf1f"; ctx.fillRect(0, 18, w, 12); ctx.fillRect(0, h - 30, w, 12); ctx.fillStyle = "#fff"; ctx.font = `900 50px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; for (const x of [64, 192]) ctx.fillText("鮪魚", x, h / 2 + 2); });
    for (const y of [-.3, .22]) { add(cans, DISC, label, [0, y, 0], [1.18, .42, 1.18], [0, 0, Math.PI], null); for (const e of [-.23, .23]) add(cans, DISC, steel, [0, y + e, 0], [1.28, .05, 1.28], [0, 0, 0], null); add(cans, DISC, canInk, [0, y, 0], [1.42, .58, 1.42], [0, 0, 0], null); }
    return { cans };
  });
  const blasts = [0, 1, 2].map(() => { const beam = group("blast"); beam.add(new THREE.Mesh(GEO.limb, new THREE.MeshBasicMaterial({ color: "#62f6ea", transparent: true, opacity: .8, depthWrite: false })), new THREE.Mesh(GEO.limb, hot), new THREE.Mesh(GEO.ball, hot), new THREE.Mesh(GEO.ball, new THREE.MeshBasicMaterial({ color: "#2bd4e8", side: THREE.BackSide })), new THREE.Mesh(GEO.ball, new THREE.MeshBasicMaterial({ color: "#15101c", side: THREE.BackSide }))); beam.children.forEach(mesh => { mesh.frustumCulled = false; }); return beam; });
  const DROP = new THREE.LatheGeometry(Array.from({ length: 17 }, (_, i) => { const t = i / 16; return new THREE.Vector2(Math.sin(Math.PI * Math.min(t * 1.0, 1) ** .55) * (1 - t * .25) + .0005, -t); }), 20);
  const jets = Array.from({ length: 4 }, () => { const jet = group("jet"); [["#1f8cff", .3, .1, .36], ["#3fe0ff", .72, .075, .28], ["#ffffff", 1, .042, .17]].forEach(([color, opacity, wide, long], i) => { const mesh = new THREE.Mesh(DROP, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide })); mesh.scale.set(wide, long, wide); mesh.position.y = -.012 * i; mesh.renderOrder = 3 - i; mesh.frustumCulled = false; jet.add(mesh); }); return jet; });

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
  // 肢體座標：y 沿著骨頭、z 盡量朝 front
  const basis = new THREE.Matrix4(), sideways = V(0, 0, 0), ahead = V(0, 0, 0);
  function along(object, from, to, front, at01, rx, length, rz = rx) {
    const axis = to.clone().sub(from), long = axis.length(); axis.divideScalar(long || 1);
    sideways.crossVectors(axis, front).normalize(); ahead.crossVectors(sideways, axis).normalize(); basis.makeBasis(sideways, axis, ahead);
    object.quaternion.setFromRotationMatrix(basis); object.position.copy(from).lerp(to, at01); object.scale.set(rx, length ?? long, rz); object.visible = true;
  }
  const VISIBLE = { claw: [[], [], [], []], mech: [[], ["cans", "box", "boxHead"], ["cans"], ["jet"]] };

  return {
    hidesHair: (form, stage) => form === "claw" ? stage >= 2 : form === "mech" && (stage === 1 || stage === 3), hidesHead: (form, stage) => form === "mech" && stage === 1,
    update({ form, stage, shape, time, pose, mood, blink, sides, scale, beam: long, glow = null, down = false }) {
      for (const list of Object.values(groups)) for (const item of list) item.visible = false;
      if (!stage) return;
      const show = new Set(VISIBLE[form][stage]), firing = pose === "cross" || pose === "raise" || pose === "reach", on = id => show.has(id);
      if (on("boxHead")) groups.boxHead[0].visible = true;
      if (on("boxHead")) drawBox(mood, blink);
      const onBody = (object, name, offset, size) => { object.quaternion.copy(turnOf(name)); object.position.copy(at(name)).add(offset.multiplyScalar(scale).applyQuaternion(object.quaternion)); object.scale.setScalar(size * scale); object.visible = true; };
      if (on("box")) { onBody(groups.box[0], "spine_03", V(0, .05, .035), .94); groups.box[0].rotation.z += Math.sin(time * 2.4) * .02; }
      sides.forEach(({ side, out, shoulder, elbow, hand, tip }, i) => {
        const back = V(out, .15, -.35).normalize();
        if (on("cans") && (stage === 1 || i === 0)) along(arms[i].cans, elbow, hand, back, .5, (stage === 1 ? .078 * Math.max(1, shape.fore * shape.arm) : .118) * scale, elbow.distanceTo(hand) * (stage === 1 ? .82 : 1.05));
        const knee = at(`calf_${side}`), ankle = at(`foot_${side}`);
        if (on("jet") && !down) { const jet = jets[i]; const sole = turnOf(`foot_${side}`); jet.quaternion.copy(sole); jet.position.copy(ankle).add(V(0, -.13, .06).multiplyScalar(scale * shape.foot).applyQuaternion(sole)); jet.scale.setScalar((1.35 + .16 * Math.sin(time * 31 + i)) * scale); jet.visible = true; }
      });
      if (on("jet") && !down) [0, 1].forEach(i => { const jet = jets[2 + i]; jet.quaternion.copy(turnOf("spine_03")); jet.position.copy(at("pelvis")).add(V(i ? .095 : -.095, .12, -.24).multiplyScalar(scale).applyQuaternion(jet.quaternion)); jet.scale.setScalar((.95 + .16 * Math.sin(time * 27 + i * 2)) * scale); jet.visible = true; });
      if (glow && form === "mech" && stage >= 2) glow.forEach((power, i) => {          // 掌心、掌心、胸口：越亮越大，滿了就射出去
        if (power < .04) return;
        const beam = blasts[i], hand = sides[i], ahead = i === 2 ? V(0, 0, 1).applyQuaternion(turnOf("spine_03")) : hand.knuckle.clone().negate(), from = i === 2 ? at("spine_03").addScaledVector(ahead, .3 * scale) : hand.hand.clone().addScaledVector(hand.tip, .1 * scale).addScaledVector(ahead, .13 * scale);
        along(beam, from, from.clone().add(ahead), UP, 0, 1, 1); const [outer, inner, flash, halo, edge] = beam.children, beat = (1 + .16 * Math.sin(time * 61)) * power * (i === 2 ? .95 : 1), shot = Boolean(long) && power >= .9; outer.visible = inner.visible = shot;
        const reach = 7; outer.position.y = inner.position.y = reach / 2; outer.scale.set(.12 * beat, reach, .12 * beat); inner.scale.set(.065 * beat, reach, .065 * beat); flash.scale.setScalar(.09 * beat); halo.scale.setScalar(.14 * beat); edge.scale.setScalar(.14 * beat + .016);
      });
      else if (form === "mech" && stage >= 2 && firing) sides.forEach(({ hand, tip }, i) => { if (i !== (sides[0].hand.y > sides[1].hand.y ? 0 : 1)) return; const beam = blasts[i], from = hand.clone().addScaledVector(tip, .17 * scale); along(beam, from, from.clone().add(tip), UP, 0, 1, 1); const [outer, inner, flash, halo, edge] = beam.children, beat = 1 + .25 * Math.sin(time * 60); outer.visible = inner.visible = Boolean(long); outer.position.y = inner.position.y = 1.1; outer.scale.set(.1 * beat, 2.2, .1 * beat); inner.scale.set(.05 * beat, 2.2, .05 * beat); flash.scale.setScalar(.075 * beat); halo.scale.setScalar(.115 * beat); edge.scale.setScalar(.115 * beat + .016); });
    },
    bounds(target) { for (const item of groups.boxHead) if (item.visible) target.expandByObject(item); },
  };
}
