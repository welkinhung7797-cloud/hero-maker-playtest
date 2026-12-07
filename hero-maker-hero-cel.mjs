// 英雄製造所：賽璐璐英雄（少年漫畫的臉＋美式英雄的身形與戰衣）
// 架構沿用「分段式部位＋排版函式」：部位全部掛在同一層，縮放不巢狀；手腳用兩節 IK 擺位。
import * as THREE from "three";
import { createCartoonFire } from "./hero-maker-cartoon-fire.mjs";

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smooth = THREE.MathUtils.smoothstep;
const gauss = (x, mid, width) => Math.exp(-((x - mid) * (x - mid)) / (width * width));
const UP = new THREE.Vector3(0, 1, 0);
const INK = "#1b1420";

export const HERO_PALETTE = {
  skin: "#f6c49a", skinShade: "#d98f6c", hair: "#1c8fd8", hairStreak: "#f8f4e6",
  iris: "#19b6a4", suit: "#f26a1b", suitTrim: "#f8f4e6", trainee: "#31406b",
  trunks: "#1d2a5c", glove: "#1d2a5c", boot: "#1d2a5c", cape: "#16b5a6", capeInner: "#f8f4e6",
  belt: "#f8f4e6", emblem: "#f8f4e6", mask: "#1d2a5c", face: "hero", horns: false, hairStyle: "spiky",
};

export const VILLAIN_PALETTES = [
  { skin: "#9cc15a", skinShade: "#6d9440", hair: "#3a2a4c", hairStreak: "#3a2a4c", iris: "#f4e04a", suit: "#4d3c6e",
    suitTrim: "#c9c2d8", trainee: "#4d3c6e", trunks: "#2b2338", glove: "#2b2338", boot: "#2b2338", cape: "#2b2338",
    capeInner: "#8b3fb8", belt: "#c9c2d8", emblem: "#c9c2d8", mask: "#2b2338", face: "villain", horns: false, hairStyle: "slick" },
  { skin: "#c9a4e8", skinShade: "#9670c2", hair: "#f4f0ff", hairStreak: "#f4f0ff", iris: "#ff4d6d", suit: "#2f2a36",
    suitTrim: "#ff4d6d", trainee: "#2f2a36", trunks: "#ff4d6d", glove: "#ff4d6d", boot: "#17141c", cape: "#17141c",
    capeInner: "#ff4d6d", belt: "#ff4d6d", emblem: "#ff4d6d", mask: "#17141c", face: "villain", horns: true, hairStyle: "spiky" },
  { skin: "#f08a6a", skinShade: "#c25a48", hair: "#2c1d1a", hairStreak: "#2c1d1a", iris: "#fff06a", suit: "#6c7a2a",
    suitTrim: "#f3e9b8", trainee: "#6c7a2a", trunks: "#3e4718", glove: "#3e4718", boot: "#3e4718", cape: "#3e4718",
    capeInner: "#f3e9b8", belt: "#f3e9b8", emblem: "#f3e9b8", mask: "#3e4718", face: "villain", horns: true, hairStyle: "bald" },
  { skin: "#7fd3e0", skinShade: "#4d9fb5", hair: "#12303a", hairStreak: "#eafcff", iris: "#ffffff", suit: "#12303a",
    suitTrim: "#7fd3e0", trainee: "#12303a", trunks: "#0b1e25", glove: "#eafcff", boot: "#eafcff", cape: "#0b1e25",
    capeInner: "#7fd3e0", belt: "#eafcff", emblem: "#7fd3e0", mask: "#0b1e25", face: "villain", horns: false, hairStyle: "spiky" },
];

const FAMILY = {
  fire: "fire", explosion: "fire", magma: "fire", water: "water", rain: "water", steam: "water", mud: "earth",
  earth: "earth", sandstorm: "earth", air: "air", storm: "air", electric: "electric", plasma: "electric",
  thunder_rain: "electric", magnetism: "electric", ice: "ice",
};

let gradientMap = null;
function toonRamp() {
  if (gradientMap) return gradientMap;
  gradientMap = new THREE.DataTexture(new Uint8Array([118, 118, 118, 255, 196, 196, 196, 255, 255, 255, 255, 255]), 3, 1);
  gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

function toon(color, extra = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...extra });
}

// 反殼描邊：在視空間沿法線外推，粗細不受部位縮放影響
function inkMaterial(thickness) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { t: { value: thickness }, c: { value: new THREE.Color(INK) } },
    vertexShader: `uniform float t; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
      mv.xyz += normalize(normalMatrix * normal) * t; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }`,
  });
}
const INK_BODY = inkMaterial(0.03);
const INK_FINE = inkMaterial(0.02);

function piece(parent, geometry, material, ink = INK_BODY) {
  const mesh = new THREE.Mesh(geometry, material);
  if (ink) {
    const hull = new THREE.Mesh(geometry, ink);
    hull.name = "ink";
    mesh.add(hull);
  }
  parent.add(mesh);
  return mesh;
}

// 肌肉段：沿長度給半徑輪廓（0＝靠身體那端、1＝遠端），不是直筒
function muscleSegment(profile) {
  const points = new THREE.SplineCurve(profile.map(([t, r]) => new THREE.Vector2(r, t - 0.5))).getPoints(20);
  return new THREE.LatheGeometry(points, 18);
}

// 圓角方塊：拳頭、靴子、護具用。法線取放射方向，描邊殼才不會在稜線裂開
function roundedBlock(round = 0.42) {
  const geometry = new THREE.BoxGeometry(2, 2, 2, 6, 6, 6);
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const sphere = v.clone().normalize();
    v.lerp(sphere, round);
    p.setXYZ(i, v.x, v.y, v.z);
    sphere.lerp(v.clone().normalize(), 0.5).normalize();
    n.setXYZ(i, sphere.x, sphere.y, sphere.z);
  }
  return geometry;
}

const GEO = {
  upperArm: muscleSegment([[0, 0.92], [0.14, 1.06], [0.42, 1.22], [0.72, 0.94], [1, 0.76]]),
  foreArm: muscleSegment([[0, 0.8], [0.22, 1.16], [0.55, 0.94], [1, 0.6]]),
  thigh: muscleSegment([[0, 1.0], [0.25, 1.2], [0.62, 1.0], [1, 0.7]]),
  calf: muscleSegment([[0, 0.76], [0.3, 1.18], [0.62, 0.9], [1, 0.58]]),
  block: roundedBlock(0.42),
  plate: roundedBlock(0.2),
  ball: new THREE.SphereGeometry(1, 28, 20),
  limb: new THREE.CylinderGeometry(0.86, 1, 1, 16, 1),
  cuff: new THREE.CylinderGeometry(1.18, 0.92, 1, 16, 1),
  // 髮束：24 邊、帶一點弧度的圓錐（原本 7 邊的稜角太 low poly）
  cone: new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => new THREE.Vector2(Math.max(Math.pow(1 - i / 12, 0.8), 0.0005), i / 12)), 24),
  ring: new THREE.TorusGeometry(1, 0.085, 10, 32).rotateX(Math.PI / 2),
  box: new THREE.BoxGeometry(1, 1, 1),
  rock: new THREE.DodecahedronGeometry(1, 0),
  shard: new THREE.OctahedronGeometry(1, 0),
  halo: new THREE.TorusGeometry(1, 0.05, 6, 28).rotateX(Math.PI / 2),
};

function headGeometry() {
  const geometry = new THREE.SphereGeometry(0.52, 40, 28);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < 0) {
      const t = -y / 0.52;
      const taper = 1 - 0.30 * Math.pow(t, 1.6);
      p.setX(i, p.getX(i) * taper);
      p.setZ(i, p.getZ(i) * (1 - 0.20 * Math.pow(t, 1.6)));
      p.setY(i, y * 1.07);
    }
  }
  geometry.computeVertexNormals();
  geometry.rotateY(-Math.PI / 2);
  return geometry;
}

function canvasTexture(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, ctx: canvas.getContext("2d"), texture };
}

function drawFace(ctx, look, palette, tier) {
  // 臉型（規則檔的 getFace）：眼距、眼睛大小與斜度、眉毛粗細、臉上的記號；沒有就是原本的臉
  const feature = look.face ?? {};
  const cx = 512, eyeY = 272, ex = 82 * (feature.gap ?? 1);
  const villain = palette.face === "villain";
  // 兩種臉：日式＝大眼雙高光、臉頰紅暈；美式（look.style === "comic"）＝窄眼、壓低的黑粗眉、顴骨與下巴的黑塊陰影
  const comic = look.style === "comic";
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.fillStyle = palette.skin;
  ctx.fillRect(0, 0, 1024, 512);
  // 下巴與頸側的硬邊陰影（賽璐璐第二階）
  ctx.fillStyle = palette.skinShade;
  ctx.beginPath();
  ctx.moveTo(cx - 210, 512); ctx.quadraticCurveTo(cx, 420, cx + 210, 512); ctx.fill();
  ctx.fillRect(0, 0, cx - 250, 512); ctx.fillRect(cx + 250, 0, 1024, 512);

  // 面罩款式（個人戰衣決定）：domino 眼罩、cowl 頭罩、visor 護目鏡罩、goggles 風鏡、bandana 蒙面巾、none 露臉
  const maskStyle = villain ? "domino" : tier >= 1 ? palette.maskStyle ?? "domino" : "none";
  if (maskStyle === "cowl") {
    // 頭罩：眉線以上整片罩住，臉側往下包到顴骨，眼睛之後畫在上面（白色眼洞）
    ctx.fillStyle = palette.mask; ctx.strokeStyle = INK; ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(1024, 0); ctx.lineTo(1024, 512); ctx.lineTo(cx + 250, 512);
    ctx.lineTo(cx + 236, eyeY + 60); ctx.quadraticCurveTo(cx + 120, eyeY + 70, cx + 40, eyeY + 36);
    ctx.quadraticCurveTo(cx, eyeY + 20, cx - 40, eyeY + 36);
    ctx.quadraticCurveTo(cx - 120, eyeY + 70, cx - 236, eyeY + 60);
    ctx.lineTo(cx - 250, 512); ctx.lineTo(0, 512); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 250, 512); ctx.lineTo(cx + 236, eyeY + 60); ctx.quadraticCurveTo(cx + 120, eyeY + 70, cx + 40, eyeY + 36);
    ctx.quadraticCurveTo(cx, eyeY + 20, cx - 40, eyeY + 36); ctx.quadraticCurveTo(cx - 120, eyeY + 70, cx - 236, eyeY + 60);
    ctx.lineTo(cx - 250, 512); ctx.stroke();
  }
  if (maskStyle === "domino") {
    ctx.fillStyle = palette.mask;
    ctx.strokeStyle = INK; ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx - 236, eyeY - 30);
    ctx.quadraticCurveTo(cx - 120, eyeY - 96, cx, eyeY - 52);
    ctx.quadraticCurveTo(cx + 120, eyeY - 96, cx + 236, eyeY - 30);
    ctx.quadraticCurveTo(cx + 150, eyeY + 72, cx + 30, eyeY + 44);
    ctx.quadraticCurveTo(cx, eyeY + 30, cx - 30, eyeY + 44);
    ctx.quadraticCurveTo(cx - 150, eyeY + 72, cx - 236, eyeY - 30);
    ctx.fill(); ctx.stroke();
  }

  for (const side of [-1, 1]) {
    const x = cx + side * ex;
    const open = look.blink ? 0.08 : look.open;
    const rx = (comic ? 36 : 40) * (feature.eyeWide ?? 1), ry = (comic ? 22 : 52) * open * (feature.eyeTall ?? 1);
    const irisX = villain ? 13 : comic ? 15 : 25, irisY = villain ? 20 : comic ? 17 : 34;
    ctx.save();
    ctx.translate(x, eyeY);
    ctx.rotate(side * (feature.tilt ?? 0));
    // 眼白：上緣被眉壓成斜線（少年漫畫的銳利眼）
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, Math.max(ry, 3), 0, 0, Math.PI * 2);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = villain ? "#fff3a8" : "#ffffff";
    ctx.fillRect(-60, -70, 120, 140);
    if (open > 0.2) {
      const ix = -side * 5, iy = 6;
      ctx.fillStyle = palette.iris;
      ctx.beginPath(); ctx.ellipse(ix, comic ? 2 : iy, irisX, irisY, 0, 0, Math.PI * 2); ctx.fill();
      if (!villain && !comic) {
        ctx.fillStyle = "rgba(10,20,40,.42)";
        ctx.beginPath(); ctx.ellipse(ix, iy - 16, 25, 22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(ix, iy, 25, 34, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.ellipse(ix, comic ? 2 : iy + 2, villain ? 5 : comic ? 7 : 11, villain ? 12 : comic ? 8 : 16, 0, 0, Math.PI * 2); ctx.fill();
      if (!villain && !comic) {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.ellipse(ix - 10, iy - 16, 9, 11, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ix + 10, iy + 18, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      if (comic) { ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(ix - 5, -3, 3, 0, Math.PI * 2); ctx.fill(); }
      // 上眼瞼的影子
      ctx.fillStyle = "rgba(27,20,32,.22)";
      ctx.fillRect(-60, -70, 120, 70 - ry + 12);
    }
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.stroke();
    // 粗上睫毛＋外眼角上挑
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, Math.max(ry, 3), 0, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
    ctx.lineWidth = 9;
    if (!comic) {
      ctx.beginPath();
      ctx.moveTo(side * (rx - 4), -ry * 0.25); ctx.lineTo(side * (rx + 14), -ry * 0.25 - 16); ctx.stroke();
    }
    // 女性：外眼角多兩根上翹的睫毛；無性別不畫任何睫毛特徵
    if (look.body === "female") {
      ctx.lineWidth = 6;
      for (const [reach, lift] of [[20, 4], [24, -12]]) {
        ctx.beginPath(); ctx.moveTo(side * (rx - 6), -ry * 0.1 + lift * 0.2); ctx.lineTo(side * (rx + reach), -ry * 0.1 + lift - 8); ctx.stroke();
      }
    }
    // 眉：粗、帶角度。美式的眉是黑的、壓得很低，幾乎貼著眼睛
    const tilt = look.brow * 22 + (comic ? 8 : 0);
    if (comic) ctx.translate(0, 16);
    ctx.fillStyle = villain || comic ? INK : palette.hair;
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath();
    const thickBrow = 20 * ((feature.brow ?? 1) - 1);
    ctx.moveTo(-side * 44, -ry - 22 + tilt - thickBrow);
    ctx.lineTo(side * 30, -ry - 44 - tilt * 0.3 - thickBrow);
    ctx.lineTo(side * 56, -ry - 30 - tilt * 0.5);
    ctx.lineTo(side * 28, -ry - 22 - tilt * 0.2);
    ctx.lineTo(-side * 40, -ry - 2 + tilt);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (comic) {
      // 美式：顴骨下一塊黑影、下顎線一刀，不畫紅暈
      ctx.fillStyle = "rgba(27,20,32,.78)";
      ctx.beginPath();
      ctx.moveTo(cx + side * 150, eyeY + 40); ctx.lineTo(cx + side * 196, eyeY + 30); ctx.lineTo(cx + side * 176, eyeY + 96);
      ctx.lineTo(cx + side * 130, eyeY + 132); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(cx + side * 128, eyeY + 136); ctx.lineTo(cx + side * 54, eyeY + 176); ctx.stroke();
    } else {
      // 臉頰斜線（漫畫紅暈）
      ctx.strokeStyle = "#e0705e"; ctx.lineWidth = 5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + side * (150 + i * 14) - 5, eyeY + 70); ctx.lineTo(cx + side * (150 + i * 14) + 5, eyeY + 52); ctx.stroke();
      }
    }
  }
  // 獸人：口鼻是一塊比毛色淺的區域，鼻頭是黑色倒三角；貓有鬍鬚
  const beast = look.species && look.species !== "human";
  if (beast) {
    ctx.fillStyle = "#fff6e6";
    ctx.beginPath(); ctx.ellipse(cx, eyeY + 100, 104, 74, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.moveTo(cx - 22, eyeY + 44); ctx.lineTo(cx + 22, eyeY + 44); ctx.lineTo(cx, eyeY + 68); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx, eyeY + 68); ctx.lineTo(cx, eyeY + 88); ctx.stroke();
    if (look.species === "cat") {
      ctx.lineWidth = 4;
      for (const side of [-1, 1]) for (const lift of [-10, 6, 22]) {
        ctx.beginPath(); ctx.moveTo(cx + side * 70, eyeY + 86 + lift * 0.4); ctx.lineTo(cx + side * 150, eyeY + 76 + lift); ctx.stroke();
      }
    }
  }
  // 臉上的記號：雀斑、眼下痣、鼻樑貼布（都是常見的漫畫記號，不對應任何一位既有角色；不做疤痕，疤的位置太容易撞角色）
  if (feature.mark === "freckles") {
    ctx.fillStyle = "#b5653f";
    for (const side of [-1, 1]) for (const [dx, dy] of [[112, 62], [134, 74], [156, 60], [124, 90], [148, 88]]) { ctx.beginPath(); ctx.arc(cx + side * dx, eyeY + dy, 5, 0, Math.PI * 2); ctx.fill(); }
  }
  if (feature.mark === "mole") { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx + ex + 34, eyeY + 74, 7, 0, Math.PI * 2); ctx.fill(); }
  if (feature.mark === "plaster") {
    ctx.fillStyle = "#fff3d6"; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.save(); ctx.translate(cx, eyeY + (beast ? 18 : 34)); ctx.rotate(-0.12); ctx.beginPath(); ctx.rect(-46, -12, 92, 24); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3; for (const dx of [-28, 28]) { ctx.beginPath(); ctx.moveTo(dx, -7); ctx.lineTo(dx, 7); ctx.stroke(); } ctx.restore();
  }
  // 鼻
  ctx.strokeStyle = INK; ctx.lineWidth = comic ? 7 : 5;
  if (beast) {
    // 鼻子已經畫成鼻頭了
  } else if (comic) {
    // 美式：鼻樑一筆到鼻翼，下面一小塊黑影；下巴正中一道凹線
    ctx.beginPath(); ctx.moveTo(cx - 6, eyeY + 6); ctx.lineTo(cx + 12, eyeY + 56); ctx.lineTo(cx - 10, eyeY + 62); ctx.stroke();
    ctx.fillStyle = "rgba(27,20,32,.78)";
    ctx.beginPath(); ctx.moveTo(cx - 12, eyeY + 64); ctx.lineTo(cx + 14, eyeY + 60); ctx.lineTo(cx + 4, eyeY + 74); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, eyeY + 156); ctx.lineTo(cx, eyeY + 178); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(cx + 2, eyeY + 44); ctx.lineTo(cx + 10, eyeY + 58); ctx.lineTo(cx, eyeY + 60); ctx.stroke();
  }
  // 嘴
  const my = eyeY + 104;
  ctx.lineWidth = 7; ctx.strokeStyle = INK;
  if (look.mouth === "grin") {
    ctx.beginPath();
    ctx.moveTo(cx - 62, my - 14); ctx.quadraticCurveTo(cx, my - 2, cx + 66, my - 22);
    ctx.quadraticCurveTo(cx + 44, my + 44, cx - 8, my + 40); ctx.quadraticCurveTo(cx - 52, my + 34, cx - 62, my - 14);
    ctx.closePath();
    ctx.save(); ctx.clip();
    ctx.fillStyle = "#6b1a28"; ctx.fillRect(cx - 80, my - 30, 170, 90);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(cx - 80, my - 30, 170, villain ? 22 : 30);
    ctx.fillStyle = "#ff8f8f"; ctx.beginPath(); ctx.ellipse(cx + 6, my + 44, 34, 18, 0, 0, Math.PI * 2); ctx.fill();
    if (villain) {
      ctx.fillStyle = "#ffffff";
      for (const fx of [-36, 36]) { ctx.beginPath(); ctx.moveTo(cx + fx - 10, my - 10); ctx.lineTo(cx + fx, my + 16); ctx.lineTo(cx + fx + 10, my - 10); ctx.fill(); }
    }
    ctx.restore(); ctx.stroke();
  } else if (look.mouth === "shout") {
    ctx.beginPath(); ctx.ellipse(cx, my + 8, 50, 44, 0, 0, Math.PI * 2);
    ctx.save(); ctx.clip();
    ctx.fillStyle = "#6b1a28"; ctx.fillRect(cx - 70, my - 50, 140, 120);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(cx - 70, my - 50, 140, 30);
    ctx.fillStyle = "#ff8f8f"; ctx.beginPath(); ctx.ellipse(cx, my + 52, 34, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); ctx.stroke();
  } else if (look.mouth === "ouch") {
    ctx.beginPath(); ctx.roundRect(cx - 54, my - 16, 108, 40, 10);
    ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.stroke();
    ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 20, my - 16); ctx.lineTo(cx + i * 20, my + 24); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - 54, my + 4); ctx.lineTo(cx + 54, my + 4); ctx.stroke();
  } else if (look.mouth === "chew") {
    ctx.fillStyle = "#f29a8a";
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + side * 118, my - 4, 44, 36, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(cx - 34, my); ctx.quadraticCurveTo(cx - 16, my + 16, cx, my); ctx.quadraticCurveTo(cx + 16, my - 16, cx + 34, my); ctx.stroke();
    ctx.fillStyle = "#fff6d8"; ctx.beginPath(); ctx.arc(cx + 58, my + 16, 7, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(cx - 44, my + 2); ctx.quadraticCurveTo(cx + 6, my + 22, cx + 54, my - 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 48, my - 24); ctx.lineTo(cx + 62, my - 8); ctx.stroke();
  }
  // 狼有一對外露的尖牙，兔有兩顆門牙
  if (look.species === "wolf" || look.species === "rabbit") {
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    if (look.species === "wolf") {
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + side * 30, my - 6); ctx.lineTo(cx + side * 22, my + 18); ctx.lineTo(cx + side * 14, my - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    } else {
      ctx.beginPath(); ctx.roundRect(cx - 14, my - 4, 28, 26, 4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, my - 4); ctx.lineTo(cx, my + 22); ctx.stroke();
    }
  }
  if (maskStyle === "visor") {
    // 護目鏡罩：一整條橫帶，鏡片半透明看得到眼睛，上緣一道反光
    ctx.strokeStyle = INK; ctx.lineWidth = 8;
    ctx.fillStyle = palette.mask;
    ctx.fillRect(0, eyeY - 62, cx - 236, 112); ctx.fillRect(cx + 236, eyeY - 62, 1024 - cx - 236, 112);
    ctx.beginPath(); ctx.roundRect(cx - 240, eyeY - 66, 480, 116, 40);
    ctx.fillStyle = "rgba(120,230,255,.42)"; ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.beginPath(); ctx.moveTo(cx - 200, eyeY - 50); ctx.lineTo(cx + 40, eyeY - 50); ctx.lineTo(cx + 10, eyeY - 34); ctx.lineTo(cx - 210, eyeY - 34); ctx.closePath(); ctx.fill();
  } else if (maskStyle === "goggles") {
    // 風鏡：兩圈粗框＋綁帶繞到後腦
    ctx.fillStyle = palette.mask; ctx.strokeStyle = INK; ctx.lineWidth = 7;
    ctx.fillRect(0, eyeY - 26, 1024, 40); ctx.strokeRect(-10, eyeY - 26, 1044, 40);
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(cx + side * ex, eyeY, 76, 0, Math.PI * 2); ctx.arc(cx + side * ex, eyeY, 54, 0, Math.PI * 2, true);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,220,120,.28)";
      ctx.beginPath(); ctx.arc(cx + side * ex, eyeY, 54, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = palette.mask;
    }
  } else if (maskStyle === "bandana") {
    // 蒙面巾：鼻樑以下整片布，下緣在下巴打個尖角；表情只剩眼睛和眉
    ctx.fillStyle = palette.mask; ctx.strokeStyle = INK; ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, eyeY + 50); ctx.lineTo(cx - 236, eyeY + 50); ctx.quadraticCurveTo(cx, eyeY + 22, cx + 236, eyeY + 50);
    ctx.lineTo(1024, eyeY + 50); ctx.lineTo(1024, 512); ctx.lineTo(0, 512); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - 236, eyeY + 50); ctx.quadraticCurveTo(cx, eyeY + 22, cx + 236, eyeY + 50); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx - 60, eyeY + 120); ctx.quadraticCurveTo(cx, eyeY + 140, cx + 70, eyeY + 112); ctx.stroke();
  }
  // 鐵面君王的鐵面具：整張臉一片鐵板，只留兩道眼縫（眼睛從縫裡看得到）、嘴部一排通氣縫、兩側鉚釘
  if (palette.maskStyle === "ironmask") {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 250, eyeY - 150, 500, 512 - eyeY + 150);
    for (const side of [-1, 1]) {
      const x = cx + side * ex;
      ctx.moveTo(x - 58, eyeY - 6); ctx.lineTo(x + 58, eyeY - 6); ctx.lineTo(x + 50, eyeY + 16); ctx.lineTo(x - 50, eyeY + 16); ctx.closePath();
    }
    ctx.fillStyle = "#9aa3b0"; ctx.fill("evenodd");
    ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
    // 鼻樑一道稜線與下巴的陰影塊（賽璐璐硬邊）
    ctx.fillStyle = "#6f7886";
    ctx.beginPath(); ctx.moveTo(cx, eyeY + 20); ctx.lineTo(cx + 26, eyeY + 120); ctx.lineTo(cx, eyeY + 132); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx + 120, eyeY - 150, 130, 512);
    ctx.lineWidth = 6;
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 22, eyeY + 150); ctx.lineTo(cx + i * 22, eyeY + 196); ctx.stroke(); }
    ctx.fillStyle = "#d7dde6";
    for (const side of [-1, 1]) for (const dy of [-110, 60, 170]) { ctx.beginPath(); ctx.arc(cx + side * 214, eyeY + dy, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  // 眼睛射線：雙眼整顆發光（光束本身是 3D，出招時才射）
  if (palette.eyeGlow) {
    for (const side of [-1, 1]) {
      ctx.fillStyle = palette.eyeGlow; ctx.strokeStyle = "#ff7a1a"; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.ellipse(cx + side * ex, eyeY, 44, 26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.ellipse(cx + side * ex, eyeY, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 蜘蛛感應：太陽穴兩側各三道抖動的波紋（漫畫的危險感應符號）
  if (palette.senseLines) {
    ctx.strokeStyle = INK; ctx.lineWidth = 11;
    for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      const x0 = cx + side * (262 + k * 26), y0 = eyeY - 150 + k * 30;
      ctx.moveTo(x0, y0);
      for (let s = 1; s <= 6; s++) ctx.lineTo(x0 + side * (s % 2 ? 14 : -4), y0 + s * 18);
      ctx.stroke();
    }
  }
  if (look.sweat) {
    ctx.fillStyle = "#9fe3ff"; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 196, eyeY - 70); ctx.quadraticCurveTo(cx + 224, eyeY - 24, cx + 196, eyeY - 14);
    ctx.quadraticCurveTo(cx + 168, eyeY - 24, cx + 196, eyeY - 70); ctx.fill(); ctx.stroke();
  }
}

function drawSuit(ctx, shape, palette, suitColor) {
  const { tier, muscle, belly, academy } = shape;
  const W = 512, H = 512, cx = 256;
  const y = v => H * (1 - v);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.setTransform(2, 0, 0, 1, 0, 0);
  ctx.fillStyle = tier >= 1 ? suitColor : palette.trainee;
  ctx.fillRect(0, 0, W, H);
  if (tier === 0) {
    // 見習生運動服：肩到腰的雙白線＋胸前號碼布
    ctx.strokeStyle = palette.suitTrim; ctx.lineWidth = 12;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + side * 34, y(1)); ctx.lineTo(cx + side * 92, y(0.62)); ctx.lineTo(cx + side * 92, y(0)); ctx.stroke();
    }
    ctx.fillStyle = palette.suitTrim; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.roundRect(cx - 44, y(0.72), 88, 62, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = "900 44px 'Arial Black', Arial, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("01", cx, y(0.72) + 33);
  } else if (academy) {
    // 學院機動戰衣：深色緊身衣、肩到胸的強調色 V 形護胸、側腹分割線、左胸小徽
    ctx.fillStyle = palette.trunks; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = suitColor; ctx.strokeStyle = INK; ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, y(1)); ctx.lineTo(W, y(1)); ctx.lineTo(W, y(0.8)); ctx.lineTo(cx + 120, y(0.7)); ctx.lineTo(cx + 30, y(0.5));
    ctx.lineTo(cx, y(0.56)); ctx.lineTo(cx - 30, y(0.5)); ctx.lineTo(cx - 120, y(0.7)); ctx.lineTo(0, y(0.8)); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = palette.cape; ctx.lineWidth = 7;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + side * 112, y(0.66)); ctx.lineTo(cx + side * 84, y(0.36)); ctx.lineTo(cx + side * 100, y(0.1)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + side * 46, y(0.44)); ctx.lineTo(cx + side * 60, y(0.12)); ctx.stroke();
    }
    ctx.fillStyle = palette.suitTrim; ctx.fillRect(0, y(0.11), W, H * 0.07);
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, y(0.11)); ctx.lineTo(W, y(0.11)); ctx.moveTo(0, y(0.04)); ctx.lineTo(W, y(0.04)); ctx.stroke();
    ctx.fillStyle = palette.emblem; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(cx - 62, y(0.76), 20, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = palette.trunks; ctx.fillRect(cx - 74, y(0.76) - 4, 24, 8);
    if (tier >= 3) {
      ctx.strokeStyle = "#ffc933"; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(cx - 120, y(0.7)); ctx.lineTo(cx - 30, y(0.5)); ctx.lineTo(cx, y(0.56)); ctx.lineTo(cx + 30, y(0.5)); ctx.lineTo(cx + 120, y(0.7)); ctx.stroke();
    }
  } else {
    // 美漫重裝戰衣：側身深色飾板＋胸口大圓徽
    ctx.fillStyle = "rgba(10,14,40,.34)";
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + side * 128, y(1)); ctx.lineTo(cx + side * 86, y(0.42)); ctx.lineTo(cx + side * 110, y(0)); ctx.lineTo(cx + side * 256, y(0)); ctx.lineTo(cx + side * 256, y(1)); ctx.fill();
    }
    const ey = y(0.66), s = tier >= 2 ? 1.18 : 0.92;
    ctx.fillStyle = palette.emblem; ctx.strokeStyle = INK; ctx.lineWidth = 7;
    // 胸徽：圓章裡一支斜放的啞鈴（這位英雄是練出來的），原創記號
    ctx.beginPath(); ctx.ellipse(cx, ey, 56 * s, 58 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.translate(cx, ey); ctx.rotate(-0.42);
    ctx.fillStyle = suitColor; ctx.lineWidth = 5;
    for (const [x, y, w, h] of [[-30, -6, 60, 12], [-34, -24, 13, 48], [21, -24, 13, 48], [-45, -15, 9, 30], [36, -15, 9, 30]]) {
      ctx.beginPath(); ctx.roundRect(x * s, y * s, w * s, h * s, 3 * s); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    if (tier >= 3) {
      ctx.strokeStyle = palette.emblem; ctx.lineWidth = 9;
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + side * 40, y(1)); ctx.lineTo(cx + side * 104, y(0.80)); ctx.lineTo(cx + side * 128, y(0.5)); ctx.stroke(); }
    }
  }
  // 肌肉墨線：練出來才畫
  if (muscle > 0.18) {
    const a = smooth(muscle, 0.18, 0.6);
    ctx.strokeStyle = `rgba(27,20,32,${0.85 * a})`; ctx.lineWidth = 4 + 3 * a;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + side * 6, y(0.56)); ctx.quadraticCurveTo(cx + side * 56, y(0.50), cx + side * 104, y(0.60)); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cx, y(0.80)); ctx.lineTo(cx, y(0.57)); ctx.stroke();
    // 美式漫畫的黑塊陰影：胸肌下緣的月牙、肋側的斜排線
    ctx.fillStyle = `rgba(27,20,32,${0.5 * a})`;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + side * 6, y(0.56)); ctx.quadraticCurveTo(cx + side * 56, y(0.50), cx + side * 104, y(0.60));
      ctx.quadraticCurveTo(cx + side * 60, y(0.455), cx + side * 6, y(0.52)); ctx.closePath(); ctx.fill();
      for (const v of [0.44, 0.37, 0.3]) {
        ctx.beginPath(); ctx.moveTo(cx + side * 70, y(v)); ctx.lineTo(cx + side * 104, y(v + 0.045)); ctx.stroke();
      }
    }
    if (belly < 0.45) {
      ctx.lineWidth = 3 + 2 * a;
      ctx.beginPath(); ctx.moveTo(cx, y(0.50)); ctx.lineTo(cx, y(0.16)); ctx.stroke();
      for (const v of [0.42, 0.32, 0.22]) {
        for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + side * 5, y(v)); ctx.quadraticCurveTo(cx + side * 26, y(v) + 7, cx + side * 44, y(v) - 3); ctx.stroke(); }
      }
    }
  }
  // 吃太撐：衣服包不住，露出一圈肚皮
  if (belly > 0.38) {
    const a = smooth(belly, 0.38, 0.8);
    const top = y(0.10 + 0.20 * a);
    ctx.fillStyle = palette.skin;
    ctx.beginPath(); ctx.moveTo(0, y(0.06)); ctx.lineTo(W, y(0.06)); ctx.lineTo(W, top + 22);
    ctx.quadraticCurveTo(cx, top - 26, 0, top + 22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, top + 22); ctx.quadraticCurveTo(cx, top - 26, W, top + 22); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, y(0.13), 7, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = palette.skinShade;
    ctx.beginPath(); ctx.moveTo(cx - 70, y(0.09)); ctx.quadraticCurveTo(cx, y(0.05), cx + 70, y(0.09)); ctx.stroke();
  }
}

function solveLimb(root, target, upper, lower, pole, joint) {
  const reach = target.clone().sub(root);
  const distance = clamp(reach.length(), Math.abs(upper - lower) + 1e-3, upper + lower - 1e-3);
  reach.normalize();
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
  const out = Math.sqrt(Math.max(upper * upper - along * along, 0));
  const bend = pole.clone().addScaledVector(reach, -pole.dot(reach));
  if (bend.lengthSq() < 1e-6) bend.set(0, 0, 1);
  bend.normalize();
  const end = target.clone().sub(root).normalize().multiplyScalar(distance).add(root);
  joint.copy(root).addScaledVector(reach, along).addScaledVector(bend, out);
  return end;
}

function span(mesh, from, to, rx, rz = rx) {
  const axis = to.clone().sub(from);
  const length = Math.max(axis.length(), 1e-4);
  mesh.position.copy(from).addScaledVector(axis, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, axis.multiplyScalar(1 / length));
  mesh.scale.set(rx, length, rz);
}

function layout(parts) {
  const level = (part, key) => clamp(parts[part]?.[key] ?? 0, 0, 5);
  const physique = parts.physique ?? {};
  const muscle = clamp(physique.muscle ?? physique.powerFrame ?? 0, 0, 1);
  const tier = clamp(Math.round(physique.tier ?? 0), 0, 3);
  // 路線到第二階戰衣才定型：academy＝學院機動（修長、護具），comic＝美漫重裝（寬肩、披風）
  const academy = tier >= 2 && physique.route === "academy" ? 1 : 0;
  const comic = tier >= 2 && physique.route !== "academy" ? 1 : 0;
  return {
    muscle, academy, comic,
    belly: clamp(physique.belly ?? 0, 0, 1),
    tier,
    head: (1 + 0.36 * level("head", "size")) * (1 - 0.12 * muscle),
    headLength: 1 + 0.12 * level("head", "length"),
    fist: 1 + 0.52 * level("arms", "size"),
    arm: 1.12 + 0.2 * level("arms", "length") + 0.12 * muscle + 0.1 * academy,
    core: (1 + 0.2 * level("core", "size")) * (1 - 0.08 * academy + 0.1 * comic),
    coreLength: (1 + 0.14 * level("core", "length")) * (1 + 0.20 * muscle),
    hips: 1 + 0.38 * level("butt", "size"),
    hipsLength: 1 + 0.32 * level("butt", "length"),
    boots: 1 + 0.28 * level("legs", "size"),
    leg: 0.8 + 0.13 * level("legs", "length") + 0.26 * muscle + 0.24 * academy,
  };
}

const TORSO_U = 36, TORSO_V = 20;
function torsoProfile(v, s) {
  const cap = v > 0.8 ? Math.sqrt(Math.max(1 - Math.pow((v - 0.8) / 0.215, 2), 0)) : 1;
  const foot = v < 0.1 ? 0.86 + 0.14 * Math.sin(v / 0.1 * Math.PI / 2) : 1;
  const width = (0.255 + 0.045 * Math.sin(Math.PI * v) + s.muscle * (0.33 * smooth(v, 0.3, 0.82) - 0.035 * gauss(v, 0.2, 0.16))
    + s.belly * 0.27 * gauss(v, 0.3, 0.3)) * s.core;
  const depth = (0.2 + 0.03 * Math.sin(Math.PI * v) + s.muscle * 0.11 * smooth(v, 0.38, 0.78) + s.belly * 0.13 * gauss(v, 0.3, 0.3)) * s.core;
  return { width: width * (0.36 + 0.64 * cap) * foot, depth: depth * (0.42 + 0.58 * cap) * foot, cap };
}

function shapeTorso(geometry, s) {
  const p = geometry.attributes.position;
  const height = 0.80 * s.coreLength;
  let i = 0;
  for (let row = 0; row <= TORSO_V; row++) {
    const v = row / TORSO_V;
    const { width, depth } = torsoProfile(v, s);
    for (let column = 0; column <= TORSO_U; column++) {
      const angle = column / TORSO_U * Math.PI * 2;
      const front = Math.max(-Math.cos(angle), 0);
      const sideways = -Math.sin(angle);
      const pecs = s.muscle * 0.085 * gauss(v, 0.66, 0.11) * gauss(Math.abs(sideways), 0.5, 0.36) * front * s.core;
      const gut = s.belly * 0.36 * gauss(v, 0.27, 0.27) * front * front * s.core;
      p.setXYZ(i++, sideways * width, v * height, -Math.cos(angle) * depth + pecs + gut);
    }
  }
  p.needsUpdate = true;
  geometry.computeVertexNormals();
  // 接縫兩側法線對齊，避免背後出現裂線
  const n = geometry.attributes.normal;
  for (let row = 0; row <= TORSO_V; row++) {
    const a = row * (TORSO_U + 1), b = a + TORSO_U;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b);
    const length = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / length, y / length, z / length); n.setXYZ(b, x / length, y / length, z / length);
  }
  geometry.computeBoundingSphere();
  return height;
}

function torsoGeometry() {
  const geometry = new THREE.BufferGeometry();
  const count = (TORSO_U + 1) * (TORSO_V + 1);
  const uv = new Float32Array(count * 2);
  const index = [];
  let i = 0;
  for (let row = 0; row <= TORSO_V; row++) {
    for (let column = 0; column <= TORSO_U; column++) { uv[i++] = column / TORSO_U; uv[i++] = row / TORSO_V; }
  }
  for (let row = 0; row < TORSO_V; row++) {
    for (let column = 0; column < TORSO_U; column++) {
      const a = row * (TORSO_U + 1) + column, b = a + 1, c = a + TORSO_U + 1, d = c + 1;
      index.push(a, b, c, b, d, c);
    }
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

const SPIKES = [
  [0, 1, 0.12, 0, 1, 0.28, 0.56, 0.27], [0.5, 0.86, 0, 0.62, 0.78, 0.12, 0.52, 0.25], [-0.5, 0.86, 0, -0.62, 0.78, 0.12, 0.52, 0.25],
  [0.92, 0.38, -0.1, 1, 0.3, -0.2, 0.44, 0.23], [-0.92, 0.38, -0.1, -1, 0.3, -0.2, 0.44, 0.23],
  [0, 0.72, -0.7, 0, 0.62, -0.8, 0.54, 0.27], [0.62, 0.42, -0.68, 0.72, 0.22, -0.7, 0.48, 0.25], [-0.62, 0.42, -0.68, -0.72, 0.22, -0.7, 0.48, 0.25],
  [0, 0.06, -1, 0, -0.24, -1, 0.40, 0.25], [0.52, -0.04, -0.86, 0.5, -0.3, -0.8, 0.34, 0.2], [-0.52, -0.04, -0.86, -0.5, -0.3, -0.8, 0.34, 0.2],
  [0.06, 0.74, 0.68, 0.22, -0.34, 0.9, 0.36, 0.17, 1], [0.4, 0.68, 0.6, 0.42, -0.5, 0.74, 0.30, 0.15, 0], [-0.36, 0.7, 0.62, -0.3, -0.46, 0.8, 0.28, 0.15, 0],
];

// 髮型表：每種髮型一列。pieces＝一般頭髮的零件（cone 尖束：位置方向／指向／長／粗；ball 髮團：位置／高／寬），
// tufts＝頭髮變成屬性時，屬性形態照這個髮型輪廓長的位置（x, y, z, 大小, 前後傾, 左右傾）
const cone = (...values) => ["cone", ...values];
const ball = (x, y, z, height, width, light = 0) => ["ball", x, y, z, 0, 0, 0, height, width, light];
export const HAIR_STYLES = [
  { id: "spiky", name: "尖刺頭", pieces: SPIKES.map(spike => cone(...spike)),
    tufts: [[0, 0.2, -0.06, 1, 0, 0], [0.3, 0.12, -0.06, 0.74, 0, -0.5], [-0.3, 0.12, -0.06, 0.74, 0, 0.5], [0, 0.1, -0.34, 0.8, -0.6, 0], [0.02, 0.24, 0.22, 0.5, 0.5, 0]] },
  { id: "slick", name: "後梳油頭", pieces: [cone(0, 0.9, 0.35, 0, 0.45, -1, 0.62, 0.3), cone(0.42, 0.8, 0.2, 0.3, 0.35, -1, 0.56, 0.26), cone(-0.42, 0.8, 0.2, -0.3, 0.35, -1, 0.56, 0.26),
      cone(0, 0.5, -0.8, 0, -0.1, -1, 0.5, 0.3), cone(0.6, 0.3, -0.7, 0.5, -0.2, -1, 0.42, 0.24), cone(-0.6, 0.3, -0.7, -0.5, -0.2, -1, 0.42, 0.24), cone(0.1, 0.85, 0.55, 0.3, 0.5, -0.8, 0.4, 0.14, 1)],
    tufts: [[0, 0.2, 0.05, 0.9, -0.9, 0], [0.26, 0.14, -0.05, 0.7, -1.0, -0.2], [-0.26, 0.14, -0.05, 0.7, -1.0, 0.2], [0, 0.05, -0.3, 0.8, -1.3, 0]] },
  { id: "mohawk", name: "龐克雞冠", pieces: [cone(0, 0.75, 0.66, 0, 0.8, 0.6, 0.5, 0.17), cone(0, 0.95, 0.3, 0, 1, 0.25, 0.68, 0.19, 1), cone(0, 1, -0.05, 0, 1, -0.05, 0.76, 0.2),
      cone(0, 0.9, -0.42, 0, 0.9, -0.4, 0.66, 0.19), cone(0, 0.6, -0.8, 0, 0.55, -0.8, 0.52, 0.18), cone(0, 0.2, -0.98, 0, 0.1, -1, 0.38, 0.17)],
    tufts: [[0, 0.16, 0.26, 0.62, 0.35, 0], [0, 0.24, 0.06, 1.05, 0.08, 0], [0, 0.2, -0.16, 0.95, -0.25, 0], [0, 0.1, -0.36, 0.72, -0.6, 0]] },
  { id: "ponytail", name: "高馬尾", pieces: [cone(0.1, 0.74, 0.68, 0.3, -0.4, 0.86, 0.36, 0.18, 1), cone(-0.3, 0.7, 0.62, -0.4, -0.5, 0.78, 0.3, 0.16), cone(0.4, 0.68, 0.6, 0.5, -0.5, 0.72, 0.28, 0.15),
      ball(0, 0.36, -0.42, 0.13, 0.13, 1), cone(0, 0.62, -0.78, 0, -0.55, -0.85, 1.05, 0.2), cone(0.12, 0.6, -0.78, 0.25, -0.75, -0.6, 0.8, 0.13)],
    tufts: [[0, 0.2, 0.05, 0.6, 0.2, 0], [0.24, 0.14, 0.02, 0.48, 0.2, -0.4], [-0.24, 0.14, 0.02, 0.48, 0.2, 0.4], [0, 0.22, -0.4, 1.25, -2.1, 0]] },
  { id: "afro", name: "爆炸頭", pieces: [ball(0, 0.36, -0.04, 0.36, 0.4), ball(0.34, 0.26, -0.02, 0.3, 0.32), ball(-0.34, 0.26, -0.02, 0.3, 0.32), ball(0, 0.26, -0.34, 0.3, 0.34),
      ball(0.2, 0.34, 0.2, 0.24, 0.26, 1), ball(-0.22, 0.34, 0.18, 0.24, 0.26), ball(0.46, 0.04, -0.14, 0.24, 0.24), ball(-0.46, 0.04, -0.14, 0.24, 0.24), ball(0, 0.02, -0.5, 0.26, 0.3)],
    tufts: [[0, 0.22, -0.04, 0.95, 0, 0], [0.34, 0.14, 0, 0.8, 0, -0.75], [-0.34, 0.14, 0, 0.8, 0, 0.75], [0, 0.12, -0.34, 0.8, -0.8, 0], [0.2, 0.2, 0.2, 0.6, 0.6, -0.4], [-0.2, 0.2, 0.2, 0.6, 0.6, 0.4]] },
  { id: "long", name: "長直髮", pieces: [cone(0.05, 0.74, 0.68, 0.2, -0.45, 0.85, 0.34, 0.18), cone(-0.34, 0.7, 0.6, -0.35, -0.55, 0.75, 0.3, 0.16, 1), cone(0.4, 0.68, 0.6, 0.45, -0.55, 0.7, 0.3, 0.15),
      cone(0.95, 0.2, 0, 0.25, -1, 0, 0.95, 0.19), cone(-0.95, 0.2, 0, -0.25, -1, 0, 0.95, 0.19), cone(0.7, 0.2, -0.7, 0.2, -1, -0.2, 1.05, 0.22),
      cone(-0.7, 0.2, -0.7, -0.2, -1, -0.2, 1.05, 0.22), cone(0, 0.25, -1, 0, -1, -0.25, 1.15, 0.26)],
    tufts: [[0, 0.2, 0, 0.7, 0, 0], [0.42, 0.02, -0.05, 0.85, 0, -2.6], [-0.42, 0.02, -0.05, 0.85, 0, 2.6], [0, 0.02, -0.4, 1.0, -2.6, 0]] },
  { id: "sidepart", name: "側分瀏海", pieces: [cone(-0.3, 0.86, 0.5, 0.85, -0.1, 0.5, 0.62, 0.24, 1), cone(-0.1, 0.92, 0.3, 0.9, 0.2, 0.2, 0.6, 0.24), cone(-0.55, 0.78, 0.2, -0.7, -0.5, 0.4, 0.34, 0.2),
      cone(0.5, 0.8, -0.2, 0.9, 0.3, -0.3, 0.44, 0.22), cone(0, 0.6, -0.8, 0.2, -0.2, -1, 0.4, 0.26), cone(-0.6, 0.35, -0.7, -0.5, -0.4, -0.8, 0.36, 0.22)],
    tufts: [[0.2, 0.2, 0.12, 0.95, 0.3, -0.9], [-0.05, 0.22, 0, 0.8, 0, -0.5], [-0.3, 0.14, 0.05, 0.5, 0.3, 0.6], [0, 0.1, -0.3, 0.6, -0.8, 0]] },
  { id: "buns", name: "雙丸子", pieces: [ball(0.36, 0.44, -0.08, 0.2, 0.2, 1), ball(-0.36, 0.44, -0.08, 0.2, 0.2), cone(0.05, 0.74, 0.68, 0.15, -0.45, 0.85, 0.32, 0.18),
      cone(-0.34, 0.7, 0.6, -0.35, -0.55, 0.75, 0.28, 0.16), cone(0.4, 0.68, 0.6, 0.45, -0.55, 0.7, 0.28, 0.15), cone(0, 0.3, -0.95, 0, -0.5, -0.9, 0.3, 0.24)],
    tufts: [[0.36, 0.3, -0.08, 0.9, 0, -0.45], [-0.36, 0.3, -0.08, 0.9, 0, 0.45], [0, 0.18, 0.12, 0.45, 0.4, 0]] },
];

function makeHead(root, palette) {
  const head = new THREE.Group();
  head.name = "head";
  root.add(head);
  const face = canvasTexture(1024, 512);
  const skull = piece(head, headGeometry(), toon(0xffffff, { map: face.texture }));
  const hair = toon(palette.hair), streak = toon(palette.hairStreak), skin = toon(palette.skin);
  for (const side of [-1, 1]) {
    const ear = piece(head, GEO.ball, skin, INK_FINE);
    ear.position.set(side * 0.5, -0.06, -0.02);
    ear.scale.set(0.07, 0.12, 0.09);
  }
  const hairMeshes = [];
  const hairStyles = [];
  if (palette.hairStyle !== "bald") {
    const cap = piece(head, new THREE.SphereGeometry(0.55, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.44), hair);
    cap.rotation.x = -0.46;
    cap.position.y = 0.012;
    hairMeshes.push(cap);
    // 每種髮型一個群組，全部先建好，之後照外觀資料切換顯示（同一位英雄換髮型不用重建）
    HAIR_STYLES.forEach((style, index) => {
      const group = new THREE.Group();
      group.name = `hair-${style.id}`;
      head.add(group);
      for (const [kind, nx, ny, nz, ax, ay, az, length, radius, light] of style.pieces) {
        const mesh = piece(group, kind === "ball" ? GEO.ball : GEO.cone, light ? streak : hair);
        if (kind === "ball") {
          mesh.position.set(nx, ny, nz);
          mesh.scale.set(radius, length, radius);
        } else {
          mesh.position.copy(new THREE.Vector3(nx, ny, nz).normalize()).multiplyScalar(0.44);
          mesh.quaternion.setFromUnitVectors(UP, new THREE.Vector3(ax, ay, az).normalize());
          mesh.scale.set(radius, length, radius * 0.8);
        }
      }
      group.visible = style.id === (palette.hairStyle === "slick" ? "slick" : "spiky") && index >= 0;
      hairStyles.push({ id: style.id, group, tufts: style.tufts });
    });
  }
  if (palette.horns) {
    const bone = toon("#f5ecd0");
    for (const side of [-1, 1]) {
      const horn = piece(head, GEO.cone, bone);
      horn.position.set(side * 0.3, 0.38, 0.16);
      horn.quaternion.setFromUnitVectors(UP, new THREE.Vector3(side * 0.5, 1, 0.2).normalize());
      horn.scale.set(0.09, 0.34, 0.09);
    }
  }
  return { head, face, hair, skull, hairMeshes, hairStyles };
}

function makeProps(root) {
  const mats = {
    water: toon("#58b8ff"), earth: toon("#a3703f"), air: toon("#bff7ea"), electric: toon("#ffe95a"), ice: toon("#c8f4ff"),
  };
  const pool = new Map();
  function get(part, family) {
    const key = `${part}:${family}`;
    if (pool.has(key)) return pool.get(key);
    const group = new THREE.Group();
    group.name = `effect-${key}`;
    const count = family === "air" ? 2 : 4;
    const geometry = { water: GEO.ball, earth: GEO.rock, air: GEO.halo, electric: GEO.shard, ice: GEO.cone }[family];
    for (let i = 0; i < count; i++) piece(group, geometry, mats[family], family === "air" ? null : INK_FINE);
    root.add(group);
    pool.set(key, group);
    return group;
  }
  return { get, pool };
}

export function createCelHero(options = {}) {
  const palette = { ...HERO_PALETTE, ...(options.palette ?? {}) };
  const root = new THREE.Group();
  root.name = "cel-hero";
  const m = {
    skin: toon(palette.skin), suitLimb: toon(palette.trainee), trunks: toon(palette.trunks), glove: toon(palette.glove),
    boot: toon(palette.boot), belt: toon(palette.belt), cape: toon(palette.cape, { side: THREE.DoubleSide }),
    capeInk: new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }),
    sole: toon("#2a2230"), trim: toon(palette.suitTrim), gold: toon("#ffc933"), armor: toon(palette.suitTrim),
    accent: toon(palette.suit), pelvis: toon(palette.trunks),
  };
  const base = { glove: new THREE.Color(palette.glove), boot: new THREE.Color(palette.boot), trunks: new THREE.Color(palette.trunks),
    hair: new THREE.Color(palette.hair), suit: new THREE.Color(palette.suit) };

  const { head, face, hair } = makeHead(root, palette);
  const neck = piece(root, GEO.limb, m.skin, INK_FINE);
  const suit = canvasTexture(1024, 512);
  const torsoGeo = torsoGeometry();
  const torso = piece(root, torsoGeo, toon(0xffffff, { map: suit.texture }));
  const pelvis = piece(root, GEO.ball, m.trunks);
  const butt = piece(root, GEO.ball, m.trunks);
  const belt = piece(root, GEO.ring, m.belt, INK_FINE);
  const buckle = piece(root, GEO.box, m.belt, INK_FINE);
  const capeGeo = new THREE.PlaneGeometry(1, 1, 8, 10);
  const capeInkGeo = new THREE.PlaneGeometry(1, 1, 8, 10);
  const cape = new THREE.Mesh(capeGeo, m.cape);
  const capeInk = new THREE.Mesh(capeInkGeo, m.capeInk);
  const collar = piece(root, GEO.ring, m.cape, INK_FINE);
  root.add(cape, capeInk);

  const arms = [-1, 1].map(side => ({
    side,
    shoulder: piece(root, GEO.ball, m.suitLimb), upper: piece(root, GEO.upperArm, m.suitLimb), elbow: piece(root, GEO.ball, m.suitLimb, null),
    fore: piece(root, GEO.foreArm, m.skin), cuff: piece(root, GEO.cuff, m.glove), fist: piece(root, GEO.block, m.glove),
    thumb: piece(root, GEO.ball, m.glove, INK_FINE),
    knuckles: [0, 1, 2, 3].map(() => piece(root, GEO.ball, m.glove, INK_FINE)),
    elbowPad: piece(root, GEO.plate, m.armor, INK_FINE), guard: piece(root, GEO.plate, m.armor),
    target: new THREE.Vector3(), joint: new THREE.Vector3(), root: new THREE.Vector3(), hand: new THREE.Vector3(), ready: false,
  }));
  const legs = [-1, 1].map(side => ({
    side,
    thigh: piece(root, GEO.thigh, m.suitLimb), knee: piece(root, GEO.ball, m.suitLimb, null), shin: piece(root, GEO.calf, m.suitLimb),
    cuff: piece(root, GEO.cuff, m.boot), boot: piece(root, GEO.block, m.boot), sole: piece(root, GEO.plate, m.sole),
    toe: piece(root, GEO.ball, m.trim, INK_FINE), kneePad: piece(root, GEO.plate, m.armor, INK_FINE),
    pouch: piece(root, GEO.plate, m.armor, INK_FINE),
    target: new THREE.Vector3(), joint: new THREE.Vector3(), root: new THREE.Vector3(), foot: new THREE.Vector3(), ready: false,
  }));
  const flames = Object.fromEntries(["head", "arms", "core", "butt", "legs"].map(part => [part, createCartoonFire(root)]));
  const props = makeProps(root);
  const food = new THREE.Group();
  const bun = piece(food, GEO.ball, toon("#e9a94e"), INK_FINE);
  bun.scale.set(0.15, 0.11, 0.15);
  const bite = piece(food, GEO.ball, toon("#fff3d0"), INK_FINE);
  bite.scale.set(0.09, 0.05, 0.09);
  bite.position.y = 0.09;
  food.visible = false;
  root.add(food);
  const aura = new THREE.Mesh(GEO.halo, new THREE.MeshBasicMaterial({ color: palette.emblem, transparent: true, opacity: 0.85 }));
  root.add(aura);

  const bounds = new THREE.Box3();
  const size = layout({});
  const velocity = Object.fromEntries(Object.keys(size).map(key => [key, 0]));
  const tint = new THREE.Color();
  const pole = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const mounts = {};
  let lastShape = "", lastSuit = "", lastFace = "", reaction = 0, poseTime = 0, lastPose = "idle";

  function repaintSuit(parts) {
    const core = parts.core;
    tint.copy(base.suit);
    if (core?.effectId && core.effectId !== "neutral" && core.color) tint.lerp(new THREE.Color(core.color), 0.38);
    const shape = { tier: size.tier, muscle: Math.round(size.muscle * 8) / 8, belly: Math.round(size.belly * 8) / 8, academy: size.academy };
    const key = `${shape.tier}|${shape.muscle}|${shape.belly}|${shape.academy}|${tint.getHexString()}`;
    if (key === lastSuit) return;
    lastSuit = key;
    drawSuit(suit.ctx, shape, palette, `#${tint.getHexString()}`);
    suit.texture.needsUpdate = true;
    // 學院機動：深色緊身衣＋強調色護具；美漫重裝：整身戰衣色＋外褲
    m.suitLimb.color.set(shape.tier < 1 ? palette.trainee : shape.academy ? palette.trunks : `#${tint.getHexString()}`);
    m.accent.color.set(`#${tint.getHexString()}`);
    pelvis.material = shape.academy ? m.suitLimb : m.trunks;
  }

  function repaintFace(look) {
    const key = `${look.mouth}|${look.brow}|${look.open}|${look.blink}|${look.sweat}|${size.tier}`;
    if (key === lastFace) return;
    lastFace = key;
    drawFace(face.ctx, look, palette, size.tier);
    face.texture.needsUpdate = true;
  }

  function tintParts(parts) {
    const apply = (material, original, part, strength) => {
      material.color.copy(original);
      const active = part?.effectId && part.effectId !== "neutral" && part.color;
      if (active) material.color.lerp(tint.set(part.color), strength);
    };
    apply(hair, base.hair, parts.head, 0.5);
    apply(m.glove, base.glove, parts.arms, 0.75);
    apply(m.trunks, base.trunks, parts.butt, 0.75);
    apply(m.boot, base.boot, parts.legs, 0.75);
  }

  function update(parts = {}, time = 0, dt = 0, pose = "idle") {
    const next = layout(parts);
    const shapeKey = JSON.stringify(parts);
    if (shapeKey !== lastShape) {
      reaction = lastShape ? 1 : 0;
      tintParts(parts);
    }
    lastShape = shapeKey;
    const step = clamp(dt, 0, 1 / 30);
    reaction *= Math.exp(-step * 3.4);
    for (const key of Object.keys(next)) {
      if (key === "tier" || key === "academy" || key === "comic" || dt === 0) { size[key] = next[key]; velocity[key] = 0; continue; }
      const mass = 0.75 + next[key] * 0.3;
      velocity[key] += (next[key] - size[key]) * 130 * step / mass;
      velocity[key] *= Math.exp(-8.5 * step);
      size[key] = Math.max(key === "muscle" || key === "belly" ? 0 : 0.2, size[key] + velocity[key] * step);
    }
    size.muscle = clamp(size.muscle, 0, 1.15);
    size.belly = clamp(size.belly, 0, 1.15);
    if (pose !== lastPose) { lastPose = pose; poseTime = 0; }
    poseTime += step;
    repaintSuit(parts);

    const s = size;
    const breath = Math.sin(time * 2.4);
    const bob = breath * 0.016 + (pose === "eat" ? Math.abs(Math.sin(time * 9)) * 0.02 : 0);
    const ankle = 0.24 * s.boots;
    const crouch = pose === "reach" ? 0.1 : pose === "hurt" ? 0.06 : pose === "raise" ? -0.02 : 0;
    const hipY = ankle + s.leg * (1 - crouch) + bob * 0.4;
    const hipWidth = (0.24 + 0.05 * s.muscle + 0.07 * s.belly) * (0.7 + 0.3 * s.hips) * s.core;
    const lean = pose === "reach" ? 0.34 : pose === "cross" ? 0.16 : pose === "hurt" ? -0.22 : pose === "victory" ? -0.06 : 0;
    const twist = pose === "cross" ? -0.42 : pose === "reach" ? 0.2 : 0;

    const torsoHeight = shapeTorso(torsoGeo, s);
    torso.position.set(0, hipY + 0.02, 0);
    torso.rotation.set(lean, twist, 0);
    torso.scale.set(1 + reaction * 0.07, 1 - reaction * 0.06 + breath * 0.008, 1 + reaction * 0.07);
    torso.updateMatrix();
    const onTorso = (x, v, z) => goal.set(x, v * torsoHeight, z).applyMatrix4(torso.matrix).clone();
    const chest = torsoProfile(0.8, s);
    const waist = torsoProfile(0.06, s);

    pelvis.position.set(0, hipY + 0.01, 0);
    pelvis.scale.set(hipWidth + 0.035, 0.19 + 0.03 * s.hips, waist.depth + 0.03);
    butt.position.set(0, hipY + 0.03, -(waist.depth * 0.55 + 0.13 * (s.hips - 1) + 0.24 * (s.hipsLength - 1)));
    butt.scale.set(hipWidth * (0.82 + 0.22 * (s.hips - 1)), 0.2 * (0.8 + 0.3 * s.hips), 0.2 * s.hips * (1 + 1.3 * (s.hipsLength - 1)));
    belt.position.copy(onTorso(0, 0.075, 0));
    belt.rotation.copy(torso.rotation);
    const beltLine = torsoProfile(0.075, s);
    belt.scale.set(beltLine.width + 0.012, 1, beltLine.depth + 0.012 + s.belly * 0.36 * gauss(0.075, 0.27, 0.27) * 0.5);
    belt.visible = buckle.visible = s.tier >= 1;
    buckle.position.copy(onTorso(0, 0.075, beltLine.depth + s.belly * 0.36 * gauss(0.075, 0.27, 0.27) * s.core + 0.02));
    buckle.rotation.copy(torso.rotation);
    buckle.scale.set(0.15 + 0.07 * s.comic, 0.13 + 0.05 * s.comic, 0.05);

    const neckBase = onTorso(0, 0.985, 0);
    const headRadius = 0.52 * s.head;
    const headCenter = onTorso(0, 1, 0.02).add(new THREE.Vector3(0, 0.05 + 0.1 * s.muscle + headRadius * 1.02 * s.headLength, lean * 0.1));
    span(neck, neckBase, headCenter, 0.115 * (1 + 0.5 * s.muscle), 0.11 * (1 + 0.5 * s.muscle));
    head.position.copy(headCenter).y += bob * 0.8;
    head.scale.set(s.head * (1 + reaction * 0.05), s.head * s.headLength * (1 - reaction * 0.05), s.head);
    head.rotation.set(-lean * 0.55 + (pose === "victory" ? -0.16 : pose === "eat" ? 0.12 : 0) + reaction * -0.08,
      Math.sin(time * 1.3) * 0.07 + twist * 0.35, Math.sin(time * 1.7) * 0.025);

    const blink = time % 4.3 > 4.14;
    const look = pose === "eat" ? { mouth: "chew", brow: -0.4, open: 0.55, sweat: false }
      : pose === "hurt" ? { mouth: "ouch", brow: -0.8, open: 0.5, sweat: true }
      : pose === "cross" || pose === "reach" || pose === "raise" ? { mouth: "shout", brow: 1, open: 0.86, sweat: false }
      : pose === "victory" ? { mouth: "grin", brow: 0.2, open: 1, sweat: false }
      : palette.face === "villain" ? { mouth: "grin", brow: 1, open: 0.8, sweat: false }
      : s.belly > 0.7 && s.muscle < 0.3 ? { mouth: "smirk", brow: -0.5, open: 0.72, sweat: true }
      : { mouth: s.muscle > 0.45 || reaction > 0.3 ? "grin" : "smirk", brow: 0.35 + 0.5 * s.muscle, open: 1 - 0.14 * s.muscle, sweat: false };
    repaintFace({ ...look, blink });

    // 披風：十列頂點自己飄
    const hasCape = s.tier >= 2 && !s.academy;
    cape.visible = capeInk.visible = collar.visible = hasCape;
    if (hasCape) {
      const shoulderLine = onTorso(0, 0.9, 0);
      const capeLength = (shoulderLine.y - ankle - 0.1) * (s.tier >= 3 ? 1 : 0.8);
      const p = capeGeo.attributes.position, q = capeInkGeo.attributes.position;
      const fly = pose === "reach" || pose === "cross" ? 0.9 : pose === "victory" ? 0.5 : 0.16;
      let i = 0;
      for (let row = 0; row <= 10; row++) {
        const r = row / 10;
        for (let column = 0; column <= 8; column++) {
          const c = column / 8 - 0.5;
          const wave = Math.sin(time * 2.6 + r * 4.2 + c * 3) * 0.05 * r + Math.sin(time * 1.7 + c * 7) * 0.03 * r;
          const x = c * (chest.width * 1.7 + r * (0.5 + 0.3 * fly));
          const y = shoulderLine.y + 0.04 - r * capeLength * (1 - 0.35 * fly * r);
          const z = shoulderLine.z - chest.depth * (0.9 - 0.5 * Math.abs(c)) - 0.05 - r * (0.22 + fly * 0.9) - wave - Math.max(0, 1 - r * 3) * 0.02
            - s.hipsLength * 0 - (r > 0.45 ? (butt.scale.z + Math.abs(butt.position.z) - 0.2) * smooth(r, 0.45, 0.7) * 0.8 : 0);
          p.setXYZ(i, x, y, z);
          const edge = (column === 0 ? -1 : column === 8 ? 1 : 0) * 0.035;
          q.setXYZ(i, x + edge, y - (row === 10 ? 0.04 : 0), z - 0.004);
          i++;
        }
      }
      p.needsUpdate = q.needsUpdate = true;
      capeGeo.computeVertexNormals();
      collar.position.copy(onTorso(0, 0.955, 0));
      collar.rotation.copy(torso.rotation);
      const collarLine = torsoProfile(0.95, s);
      collar.scale.set(collarLine.width + 0.03, 1.5, collarLine.depth + 0.03);
    }

    // 手臂：姿勢只給拳頭目標，手肘位置由 IK 解
    const upperLength = 0.3 * s.arm, lowerLength = 0.3 * s.arm, reach = upperLength + lowerLength;
    const fistRadius = 0.165 * s.fist;
    for (const arm of arms) {
      const { side } = arm;
      arm.root.copy(onTorso(side * (chest.width * 1.02 + 0.05 + 0.03 * s.muscle), 0.84, 0));
      const lead = side === 1;
      if (pose === "raise") { goal.set(side * 0.34, 0.66, 0.08).multiplyScalar(reach).add(arm.root); pole.set(side, -0.5, -0.2); }
      else if (pose === "cross") {
        const jab = lead ? Math.min(poseTime * 9, 1) : 0;
        if (lead) { goal.set(-0.1, 0.05, 0.3 + 0.7 * jab).multiplyScalar(reach).add(arm.root); pole.set(side, -0.6, 0); }
        else { goal.set(side * 0.2, -0.1, 0.42).multiplyScalar(reach).add(arm.root); pole.set(side, -1, -0.2); }
      } else if (pose === "reach") { goal.set(side * 0.5, -0.2, -0.75).multiplyScalar(reach).add(arm.root); pole.set(side, 0.3, -0.4); }
      else if (pose === "hurt") { goal.set(side * 0.85, 0.42, 0.1).multiplyScalar(reach).add(arm.root); pole.set(side, -0.6, -0.4); }
      else if (pose === "victory" && lead) { goal.set(side * 0.12, 0.98, 0.05).multiplyScalar(reach).add(arm.root); pole.set(side, 0, -0.3); }
      else if (pose === "eat" && lead) {
        goal.copy(head.position).add(new THREE.Vector3(side * 0.1, -0.26 * s.head + Math.sin(time * 9) * 0.04, headRadius + fistRadius * 0.8));
        pole.set(side, -0.8, 0.2);
      } else if (pose === "eat") { goal.copy(onTorso(side * 0.06, 0.3, torsoProfile(0.3, s).depth + s.belly * 0.3 + fistRadius * 0.7)); pole.set(side, -0.4, 0); }
      else {
        // 美式英雄站姿：拳頭插腰
        goal.set(side * (Math.max(waist.width, hipWidth) + fistRadius * 1.02 + s.belly * 0.2), hipY + 0.1 - 0.05 * (s.fist - 1), 0.05);
        pole.set(side * 1, 0.1, -0.9);
      }
      if (!arm.ready || dt === 0) arm.target.copy(goal); else arm.target.lerp(goal, 1 - Math.exp(-14 * step));
      arm.ready = true;
      arm.hand.copy(solveLimb(arm.root, arm.target, upperLength, lowerLength, pole, arm.joint));
      const bulk = 1 + 0.75 * s.muscle;
      const armPower = 1 + 0.07 * clamp(parts.arms?.size ?? 0, 0, 5);
      arm.shoulder.position.copy(arm.root);
      // 最高階戰衣：金色肩甲
      arm.shoulder.scale.setScalar(0.125 * bulk * (1 + 0.25 * s.muscle) * (s.tier >= 3 ? 1.35 : 1));
      arm.shoulder.material = s.tier >= 3 ? m.gold : m.suitLimb;
      span(arm.upper, arm.root, arm.joint, 0.092 * bulk * armPower, 0.104 * bulk * armPower * (1 + 0.12 * s.muscle));
      arm.elbow.position.copy(arm.joint);
      arm.elbow.scale.setScalar(0.082 * bulk);
      const wrist = arm.joint.clone().lerp(arm.hand, 0.62);
      span(arm.fore, arm.joint, wrist, 0.082 * bulk * armPower);
      arm.upper.material = s.tier >= 1 ? m.suitLimb : m.skin;
      arm.elbow.material = s.tier >= 1 ? m.suitLimb : m.skin;
      // 學院機動：前臂是護臂（強調色）；美漫重裝：整條手臂同戰衣色
      arm.fore.material = s.tier < 1 ? m.skin : s.academy ? m.accent : m.suitLimb;
      span(arm.cuff, wrist, arm.hand, 0.1 * bulk * (0.8 + 0.2 * s.fist) * (1 + 0.25 * s.comic));
      arm.fist.position.copy(arm.hand).addScaledVector(arm.hand.clone().sub(arm.joint).normalize(), fistRadius * 0.55);
      arm.fist.quaternion.copy(arm.cuff.quaternion);
      arm.fist.scale.set(fistRadius * 0.98, fistRadius * 0.9, fistRadius * 0.86);
      const onFist = (x, y, z) => arm.fist.position.clone().add(new THREE.Vector3(x, y, z).multiplyScalar(fistRadius).applyQuaternion(arm.fist.quaternion));
      arm.thumb.position.copy(onFist(-side * 0.62, 0.1, 0.72));
      arm.thumb.scale.set(fistRadius * 0.34, fistRadius * 0.5, fistRadius * 0.34);
      arm.thumb.quaternion.copy(arm.fist.quaternion);
      arm.knuckles.forEach((knuckle, index) => {
        knuckle.position.copy(onFist((index - 1.5) * 0.44, 0.74, 0.5));
        knuckle.scale.setScalar(fistRadius * 0.27);
      });
      arm.elbowPad.visible = Boolean(s.academy);
      arm.elbowPad.position.copy(arm.joint).addScaledVector(pole.clone().normalize(), 0.05 * bulk);
      arm.elbowPad.quaternion.copy(arm.fore.quaternion);
      arm.elbowPad.scale.set(0.085 * bulk, 0.1 * bulk, 0.085 * bulk);
      // 單邊大肩甲：學院機動的招牌不對稱
      arm.guard.visible = Boolean(s.academy) && side === -1;
      arm.guard.position.copy(arm.root).add(new THREE.Vector3(side * 0.06, 0.07, 0));
      arm.guard.rotation.set(0, 0, side * -0.5);
      arm.guard.scale.set(0.2 * bulk, 0.09 * bulk, 0.19 * bulk);
    }

    food.visible = pose === "eat";
    if (food.visible) {
      food.position.copy(arms[1].fist.position).add(new THREE.Vector3(-fistRadius * 0.7, fistRadius * 0.9, fistRadius * 0.5));
      food.scale.setScalar(0.8 + 0.5 * s.fist);
      food.rotation.set(0.3, time * 2, 0.2);
    }

    // 腿
    const half = s.leg * 0.52;
    for (const leg of legs) {
      const { side } = leg;
      leg.root.set(side * hipWidth * 0.62, hipY, 0);
      const kick = pose === "reach" && side === 1 ? Math.min(poseTime * 8, 1) : 0;
      goal.set(side * (hipWidth * 0.62 + 0.11 + 0.05 * s.muscle + 0.1 * (s.boots - 1)), ankle, 0.02 + side * 0.03);
      if (pose === "cross") goal.z += side === 1 ? -0.3 : 0.34;
      if (pose === "victory") goal.x += side * 0.08;
      if (kick) goal.set(side * 0.1, lerp(ankle, hipY + 0.05, kick), lerp(0.02, s.leg * 0.98, kick));
      if (pose === "reach" && side === -1) goal.z -= 0.2;
      pole.set(side * 0.25, 0, 1);
      if (!leg.ready || dt === 0) leg.target.copy(goal); else leg.target.lerp(goal, 1 - Math.exp(-16 * step));
      leg.ready = true;
      leg.foot.copy(solveLimb(leg.root, leg.target, half, half, pole, leg.joint));
      const thick = (0.104 + 0.06 * s.muscle + 0.03 * s.belly) * (0.88 + 0.12 * s.hips) * (1 + 0.05 * clamp(parts.legs?.size ?? 0, 0, 5));
      span(leg.thigh, leg.root, leg.joint, thick * 1.12, thick * 1.16);
      leg.knee.position.copy(leg.joint);
      leg.knee.scale.setScalar(thick * 0.94);
      const top = leg.joint.clone().lerp(leg.foot, 0.7);
      span(leg.shin, leg.joint, top, thick * 0.92);
      span(leg.cuff, leg.foot, leg.foot.clone().lerp(leg.joint, 0.42), 0.12 * s.boots * (1 + 0.3 * s.muscle));
      leg.cuff.scale.x *= 1; leg.cuff.rotateX(Math.PI);
      const toe = kick ? new THREE.Vector3(0, 0.4, 1).multiplyScalar(0.1 * s.boots) : new THREE.Vector3(side * 0.03, -0.1, 0.11).multiplyScalar(s.boots);
      leg.boot.position.copy(leg.foot).add(toe);
      leg.boot.rotation.set(kick ? -1.1 * kick : 0, side * 0.24, 0);
      leg.boot.scale.set(0.135 * s.boots, 0.115 * s.boots, 0.23 * s.boots);
      leg.sole.position.copy(leg.boot.position).add(new THREE.Vector3(0, -0.1 * s.boots, 0).applyEuler(leg.boot.rotation));
      leg.sole.rotation.copy(leg.boot.rotation);
      leg.sole.scale.set(0.15 * s.boots, 0.035 * s.boots, 0.25 * s.boots);
      leg.toe.position.copy(leg.boot.position).add(new THREE.Vector3(0, -0.01 * s.boots, 0.15 * s.boots).applyEuler(leg.boot.rotation));
      leg.toe.rotation.copy(leg.boot.rotation);
      leg.toe.scale.set(0.125 * s.boots, 0.095 * s.boots, 0.11 * s.boots);
      leg.thigh.material = leg.knee.material = m.suitLimb;
      leg.shin.material = s.academy ? m.accent : m.suitLimb;
      leg.kneePad.visible = Boolean(s.academy);
      leg.kneePad.position.copy(leg.joint).add(new THREE.Vector3(0, 0, thick * 0.75));
      leg.kneePad.quaternion.copy(leg.shin.quaternion);
      leg.kneePad.scale.set(thick * 0.95, thick * 1.15, thick * 0.6);
      leg.pouch.visible = Boolean(s.academy);
      leg.pouch.position.copy(onTorso(side * (waist.width + 0.03), 0.03, waist.depth * 0.35));
      leg.pouch.rotation.copy(torso.rotation);
      leg.pouch.scale.set(0.07, 0.1, 0.1);
    }

    // 屬性：火沿用卡通火，其他屬性用同一套硬邊小道具繞著部位
    mounts.head = [head.position.x, head.position.y + headRadius * s.headLength * 0.9, head.position.z - 0.05, s.head * 0.6];
    mounts.arms = [arms[1].fist.position.x, arms[1].fist.position.y, arms[1].fist.position.z, s.fist * 0.46];
    mounts.core = [0, hipY + torsoHeight * 0.62, chest.depth + 0.08, s.core * 0.42];
    mounts.butt = [0, butt.position.y, butt.position.z - butt.scale.z * 0.8, s.hips * 0.46];
    mounts.legs = [legs[1].boot.position.x, legs[1].boot.position.y, legs[1].boot.position.z, s.boots * 0.44];
    for (const group of props.pool.values()) group.visible = false;
    for (const [part, flame] of Object.entries(flames)) {
      const family = FAMILY[parts[part]?.effectId];
      const [x, y, z, scale] = mounts[part];
      flame.mesh.visible = family === "fire";
      if (family === "fire") {
        flame.mesh.position.set(x, y, z);
        flame.mesh.scale.setScalar(scale);
        flame.update(time);
      } else if (family) {
        const group = props.get(part, family);
        group.visible = true;
        const radius = scale * (part === "core" ? 0.75 : 0.62);
        group.children.forEach((item, index) => {
          const angle = time * (family === "electric" ? 5 : family === "air" ? 3 : 1.3) + index * Math.PI * 2 / group.children.length;
          if (family === "air") {
            item.position.set(x, y + (index - 0.5) * scale * 0.5, z);
            item.rotation.set(0.3 * Math.sin(time * 2 + index), angle, 0.25);
            item.scale.setScalar(radius * (1.1 + 0.25 * index));
          } else {
            item.position.set(x + Math.cos(angle) * radius, y + Math.sin(time * 3 + index * 1.7) * scale * 0.22, z + Math.sin(angle) * radius);
            const unit = scale * (family === "electric" ? 0.13 + 0.07 * Math.abs(Math.sin(time * 23 + index)) : 0.17);
            item.scale.set(unit, unit * (family === "ice" ? 2.4 : family === "electric" ? 2.6 : family === "water" ? 1.3 : 1), unit);
            item.rotation.set(index * 1.3, angle, family === "ice" ? -Math.PI / 2 - angle * 0 : index * 0.9 + time * (family === "electric" ? 9 : 0.6));
          }
        });
      }
    }
    aura.visible = s.tier >= 3;
    if (aura.visible) {
      aura.position.set(0, 0.03, 0);
      aura.scale.setScalar(0.78 + 0.05 * Math.sin(time * 4));
      aura.rotation.y = time * 1.2;
    }

    root.updateWorldMatrix(true, true);
    bounds.makeEmpty();
    for (const item of [head, torso, butt, ...arms.map(arm => arm.fist), ...legs.map(leg => leg.boot)]) bounds.expandByObject(item);
    if (hasCape) bounds.expandByObject(cape);
    bounds.max.y += 0.42 * s.head;
    bounds.min.y = Math.min(bounds.min.y, 0);
  }

  update();
  return {
    root, update, bounds, arms: [], sleeves: [], setSkeletonVisible() {},
    getHandBounds(index, target) { return target.setFromObject(arms[index].fist); },
  };
}
export { makeHead, drawFace, toon, toonRamp, piece, canvasTexture, GEO, INK, INK_BODY, INK_FINE, FAMILY };
