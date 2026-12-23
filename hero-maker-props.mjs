// 會反擊的訓練器材：一張去背圖＋一對會眨、會瞪、會暈的眼睛，靠擠壓和傾斜演出情緒。
// 介面跟 3D 英雄一樣（root、update、bounds、bones），擂台可以混著用。
import * as THREE from "three";
import { EYES } from "./hero-maker-eyes.mjs";

const loader = new THREE.TextureLoader(), textures = new Map(), eyeSkins = {};
const load = art => {
  if (!textures.has(art)) {
    const [kind, name] = art.split(":"), texture = loader.load(`${kind === "m" ? "assets/foes" : "assets/cards/cut"}/${name}.webp`);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.set(art, texture);
  }
  return textures.get(art);
};
// 兩顆眼睛畫在一張小畫布：平常往左瞪英雄；look：calm、angry、ouch、dizzy、blink
function eyeSkin(look) {
  if (eyeSkins[look]) return eyeSkins[look];
  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 160;
  const ctx = canvas.getContext("2d");
  ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = "#121016"; ctx.lineWidth = 11;
  for (const [x, side] of [[70, -1], [186, 1]]) {
    if (look === "ouch") { ctx.lineWidth = 17; ctx.strokeStyle = "#fff"; for (const pass of [0, 1]) { if (pass) { ctx.lineWidth = 13; ctx.strokeStyle = "#121016"; } else ctx.lineWidth = 27; ctx.beginPath(); ctx.moveTo(x + side * 30, 56); ctx.lineTo(x - side * 24, 88); ctx.lineTo(x + side * 30, 120); ctx.stroke(); } ctx.lineWidth = 11; continue; }
    ctx.beginPath(); ctx.arc(x, 90, 50, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.stroke();
    if (look === "dizzy") { ctx.beginPath(); for (let a = 0; a < 15; a += .3) ctx.lineTo(x + Math.cos(a) * a * 2.4, 90 + Math.sin(a) * a * 2.4); ctx.lineWidth = 8; ctx.stroke(); ctx.lineWidth = 11; continue; }
    if (look === "blink") { ctx.beginPath(); ctx.arc(x, 90, 50, 0, 7); ctx.fillStyle = "#ffcf1f"; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - 46, 94); ctx.lineTo(x + 46, 94); ctx.stroke(); continue; }
    ctx.fillStyle = "#121016"; ctx.beginPath(); ctx.arc(x - (look === "angry" ? 20 : 14), 98, look === "angry" ? 15 : 20, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x - 8, 90, 6, 0, 7); ctx.fill();
    if (look === "angry") { ctx.lineWidth = 19; ctx.beginPath(); ctx.moveTo(x + side * 52, 26); ctx.lineTo(x - side * 40, 58); ctx.stroke(); ctx.lineWidth = 11; }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return eyeSkins[look] = texture;
}

const plane = new THREE.PlaneGeometry(1, 1);
export function createProp(art, { tall = 2.7, wide = 3.1, flip = false } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), texture = load(art), [ex, ey, es] = EYES[art] ?? [.5, .45, .3];
  const skin = new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: .02, depthWrite: false }), look = new THREE.MeshBasicMaterial({ map: eyeSkin("calm"), transparent: true, depthWrite: false });
  const picture = new THREE.Mesh(plane, skin), eyes = new THREE.Mesh(plane, look);
  picture.renderOrder = 2; eyes.renderOrder = 3;
  body.add(picture, eyes); root.add(body);
  const bounds = new THREE.Box3(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 2.4, .1)), waist = new THREE.Object3D(), chest = new THREE.Object3D(), head = new THREE.Object3D();
  root.add(waist, chest, head);
  let sized = 0, h = 2.4, seed = [...art].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 7, fall = 0;
  function fit() {
    const image = texture.image;
    if (!image?.width || sized === image.width) return;
    sized = image.width;
    const ratio = image.width / image.height, w = Math.min(wide, tall * ratio);
    h = w / ratio;
    picture.scale.set(flip ? -w : w, h, 1); picture.position.set(0, h / 2, 0);
    eyes.scale.set(w * es, w * es * .625, 1); eyes.position.set((ex - .5) * w * (flip ? -1 : 1), (1 - ey) * h, .02);
    bounds.min.set(-w / 2, 0, 0); bounds.max.set(w / 2, h, .1);
    waist.position.y = h * .45; chest.position.y = h * .7; head.position.y = h * .9;
  }
  return {
    root, bounds, bones: { spine_01: waist, spine_03: chest, Head: head }, flat: true,
    update(_, time, dt, pose) {
      fit();
      const t = time + seed, breathe = Math.sin(t * 3.1);
      let sx = 1 - breathe * .018, sy = 1 + breathe * .026, tilt = Math.sin(t * 1.7) * .014, face = t % 3.7 < .13 ? "blink" : "calm";
      if (pose === "hurt") { sx = 1.12; sy = .86; tilt = Math.sin(t * 46) * .07; face = "ouch"; }
      else if (pose === "cross" || pose === "raise") { tilt = pose === "cross" ? .3 : .08; sx = pose === "cross" ? 1.08 : .93; sy = pose === "cross" ? .94 : 1.12; face = "angry"; }
      else if (pose === "victory" || pose === "reach") { sy = 1.12 + Math.sin(t * 16) * .07; sx = .94; face = "angry"; }
      fall += ((pose === "ko" ? 1 : 0) - fall) * Math.min(1, dt * 9);
      if (pose === "ko") face = "dizzy";
      body.scale.set(sx, sy, 1); body.rotation.z = tilt - fall * 1.35; body.position.set(fall * h * .35, fall * .25, 0);
      look.map = eyeSkin(face);
    },
    tint(color) { skin.color.set(color); },
  };
}
