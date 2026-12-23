// 封面卡的畫：拿玩家現在養出來的英雄，套上封面的屬性，用低角度鏡頭拍一張漫畫封面。
// 背景（放射線、網點、爆炸框）用 2D 畫，屬性造型用遊戲本來的 ELEMENT_FORMS，沒有外部素材。
import * as THREE from "three";
import { preloadRig, createRigHero } from "./hero-maker-hero-rig.mjs";
import { createCartoonFire } from "./hero-maker-cartoon-fire.mjs";

// 版面以 480×640 計算，實際輸出放大 SHARP 倍，手機大圖才不糊
const W = 480, H = 640, SHARP = 1.5, INK = "#121016";
// sky：底色、ray：放射線、dot：網點、pop：英雄背後的爆炸框
export const COVER_LOOK = {
  fire:         { sky: "#ffd31e", ray: "#ff9d1c", dot: "#ef3f2d", pop: "#fff3c4", shot: "punch" },
  water:        { sky: "#8fdcff", ray: "#3fa2ea", dot: "#1b5fc0", pop: "#ffffff", shot: "leap" },
  air:          { sky: "#d9fff6", ray: "#8be6d8", dot: "#2f9f98", pop: "#ffffff", shot: "leap" },
  earth:        { sky: "#f0c47c", ray: "#c98a48", dot: "#6b4526", pop: "#fff0cf", shot: "slam" },
  electric:     { sky: "#8a5fd0", ray: "#5d3aa6", dot: "#2e1c66", pop: "#ffe93d", shot: "strike" },
  explosion:    { sky: "#ff8a1c", ray: "#e8311c", dot: "#8f1410", pop: "#ffe96a", shot: "punch" },
  magma:        { sky: "#e8421c", ray: "#8f1d18", dot: "#3a0f14", pop: "#ffc53a", shot: "slam" },
  steam:        { sky: "#ff9fb0", ray: "#ff7088", dot: "#c4304c", pop: "#ffffff", shot: "strike" },
  plasma:       { sky: "#ff7ad9", ray: "#b02fa8", dot: "#4d1470", pop: "#d9fbff", shot: "strike" },
  rain:         { sky: "#5b86dc", ray: "#2f55a8", dot: "#17306c", pop: "#dff3ff", shot: "leap" },
  mud:          { sky: "#c8d35a", ray: "#8d9a38", dot: "#4f3626", pop: "#fff3d0", shot: "slam" },
  thunder_rain: { sky: "#33418f", ray: "#1f2763", dot: "#0f1338", pop: "#ffe96a", shot: "strike" },
  sandstorm:    { sky: "#ffcf6b", ray: "#e0983c", dot: "#8a5a24", pop: "#fff6dd", shot: "punch" },
  storm:        { sky: "#4ebac2", ray: "#2a7f9c", dot: "#26346e", pop: "#fff36a", shot: "leap" },
  muscle:       { sky: "#ff5a4a", ray: "#e3262e", dot: "#8f1410", pop: "#ffe96a", shot: "punch", form: "steam" },
  magnetism:    { sky: "#ff6b86", ray: "#c8305c", dot: "#423f83", pop: "#b9f1fa", shot: "punch" },
};
// 每種鏡頭：動作、動作停在哪一格、身體轉向、鏡頭位置與看的點
const SHOTS = {
  punch:  { pose: "cross", t: .3, turn: [0, .1, -.06], cam: [.42, .95, 2.05], look: [-.02, 1.42, 0], fov: 58 },
  strike: { pose: "raise", t: .24, turn: [0, -.1, .1], cam: [-.4, .85, 2.05], look: [.0, 1.42, 0], fov: 58 },
  slam:   { pose: "reach", t: .6, turn: [0, .1, .1], cam: [.3, .8, 2.15], look: [-.02, 1.28, 0], fov: 58 },
  leap:   { pose: "victory", t: 2, turn: [.1, .25, .2], cam: [.25, .6, 2.15], look: [-.12, 1.36, 0], fov: 58 },
};
// 背後那排屬性：x、y、z、外傾、大小
const PLUMES = [[-1.75, -.55, -1.9, .22, 1.7], [1.75, -.55, -1.9, -.22, 1.7], [-1.05, -.75, -1.4, .16, 1.25], [1.05, -.75, -1.4, -.16, 1.25],
  [-1.5, -.6, -.9, .3, .8], [1.5, -.6, -.9, -.3, .8], [-.45, -.8, -1.1, .05, .9], [.5, -.8, -1.1, -.05, .85]];

let kit = null;
function studio() {
  if (kit) return kit;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(SHARP);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0, 0);
  const lights = () => {
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(-3, 5, 6);
    return [new THREE.HemisphereLight(0xffffff, 0xb8a8c8, 1.15), key];
  };
  const front = new THREE.Scene(), behind = new THREE.Scene();
  front.add(...lights());
  const hero = createRigHero();
  front.add(hero.root);
  return kit = { renderer, front, behind, hero, camera: new THREE.PerspectiveCamera(56, W / H, .05, 60), clock: 8.7 };
}

function canvas() {
  const element = document.createElement("canvas");
  element.width = W * SHARP; element.height = H * SHARP;
  const ctx = element.getContext("2d");
  ctx.scale(SHARP, SHARP);
  return [element, ctx];
}

function star(ctx, x, y, points, outer, inner, seed) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const wobble = 1 + .16 * Math.sin(i * 12.9898 + seed), r = (i % 2 ? inner : outer) * wobble, a = i / (points * 2) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 1.12);
  }
  ctx.closePath();
}

function paintSky(ctx, look, seed) {
  const cx = W / 2, cy = H * .47;
  ctx.fillStyle = look.sky;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = look.ray;
  for (let i = 0; i < 22; i += 1) {
    const a = i / 22 * Math.PI * 2 + seed, half = .07 + .035 * Math.sin(i * 7.3 + seed);
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a - half) * 900, cy + Math.sin(a - half) * 900);
    ctx.lineTo(cx + Math.cos(a + half) * 900, cy + Math.sin(a + half) * 900);
    ctx.fill();
  }
  ctx.fillStyle = look.dot;                       // 網點：越靠四角越大顆
  for (let row = 0; row * 11 < H + 11; row += 1) for (let col = 0; col * 13 < W + 13; col += 1) {
    const x = col * 13 + (row % 2) * 6.5, y = row * 11, d = Math.hypot((x - cx) / (W * .62), (y - cy) / (H * .62));
    const r = Math.min(7.6, (d - .62) * 11);
    if (r > .5) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  }
}

function setElement(appearance, element, effects) {
  if (!effects[element]) return appearance;                 // 力量流沒有屬性，就是英雄本人
  const { color, light, dark, name } = effects[element];
  const dressed = part => ({ ...part, effectId: element, effectName: name, color, light, dark });
  return { ...appearance, arms: dressed(appearance.arms), head: dressed(appearance.head) };
}

function outline(target, image, color, width) {
  const [mask, mctx] = canvas();
  mctx.drawImage(image, 0, 0, W, H);
  mctx.globalCompositeOperation = "source-in";
  mctx.fillStyle = color;
  mctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 24; i += 1) target.drawImage(mask, Math.cos(i / 24 * Math.PI * 2) * width, Math.sin(i / 24 * Math.PI * 2) * width, W, H);
}

// 回傳兩層圖：back 是整張背景，hero 是去背的英雄，卡片用 CSS 疊起來才有前後景深
export function renderCover(element, appearance, effects, override = {}) {
  const { renderer, front, behind, hero, camera } = studio();
  const look = COVER_LOOK[element], shot = { ...SHOTS[look.shot], ...override };
  const seed = [...element].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 17;
  const dressed = setElement(appearance, element, effects);
  hero.root.rotation.set(...shot.turn);
  for (let i = 0; i < 24; i += 1) hero.update(dressed, kit.clock + i / 60, 1 / 60, "idle");
  for (let i = 0, count = Math.round(shot.t * 60); i < count; i += 1) hero.update(dressed, kit.clock + 1 + i / 60, 1 / 60, shot.pose);
  camera.position.set(...shot.cam);
  camera.fov = shot.fov;
  camera.lookAt(...shot.look);
  camera.updateProjectionMatrix();

  const [back, bctx] = canvas(), [figure, fctx] = canvas();
  paintSky(bctx, look, seed);
  star(bctx, W / 2, H * .47, 13, 300, 190, seed); bctx.fillStyle = INK; bctx.fill();
  star(bctx, W / 2, H * .47, 13, 282, 178, seed); bctx.fillStyle = look.pop; bctx.fill();

  behind.clear();
  // 屬性從畫面底邊往上竄，兩側高、中間低，把英雄夾在中間
  const plumes = PLUMES.map(([x, y, z, lean, size], i) => {
    const plume = createCartoonFire(behind, look.form ?? element);
    plume.mesh.visible = true;
    plume.mesh.position.set(x, y, z);
    plume.mesh.rotation.set(0, i * 1.7, lean);
    plume.mesh.scale.set(size, size * 1.25, size);
    plume.update(3.1 + i * .77);
    return plume;
  });
  renderer.render(behind, camera);
  outline(bctx, renderer.domElement, INK, 4);
  bctx.drawImage(renderer.domElement, 0, 0, W, H);
  plumes.forEach(plume => plume.mesh.material.dispose());

  // 拳頭裹著屬性，往後拖出去
  hero.root.updateWorldMatrix(true, true);
  const fists = (look.form ? [] : ["hand_l", "hand_r"]).map((name, i) => {
    const flame = createCartoonFire(front, element), at = hero.bones[name].getWorldPosition(new THREE.Vector3());
    flame.mesh.visible = true;
    flame.mesh.position.copy(at).add(new THREE.Vector3((i ? -1 : 1) * .05, -.02, -.2));
    flame.mesh.rotation.set(-.35, 0, (i ? 1 : -1) * .75);
    flame.mesh.scale.setScalar(.36);
    flame.update(5.3 + i);
    return flame;
  });
  renderer.render(front, camera);
  fists.forEach(flame => { front.remove(flame.mesh); flame.mesh.material.dispose(); });
  outline(fctx, renderer.domElement, INK, 7);
  outline(fctx, renderer.domElement, "#fffaf0", 5);
  fctx.drawImage(renderer.domElement, 0, 0, W, H);
  return { back: back.toDataURL("image/webp", .9), hero: figure.toDataURL("image/webp", .92) };
}

export const ready = preloadRig();
