// 英雄製造所：骨架版英雄。身體與四肢用 Quaternius Universal Base Characters（CC0）的蒙皮模型與
// Universal Animation Library（CC0）的動作；頭、肚子、屁股這些要極端變形的部位是掛在骨頭上的獨立剛體，
// 所以放到多大都不會撕裂。戰衣不是貼圖，是著色器照「原始站姿座標」分區上色，區界是乾淨的直線。
import * as THREE from "three";
import { GLTFLoader } from "./assets/vendor/three-r160/GLTFLoader.js";
import { clone as cloneSkinned } from "./assets/vendor/three-r160/SkeletonUtils.js";
import { makeHead, drawFace, toon, toonRamp, piece, GEO, INK, INK_FINE, HERO_PALETTE } from "./hero-maker-hero-cel.mjs";
import { createCartoonFire, ELEMENT_FORMS } from "./hero-maker-cartoon-fire.mjs";

const clamp = THREE.MathUtils.clamp;
const MODEL = "./assets/models/quaternius/Superhero_Male_FullBody.gltf";
const MODEL_FEMALE = "./assets/models/quaternius/Superhero_Female_FullBody.gltf";
const CLIPS = "./assets/models/quaternius/UAL1_Standard.glb";
const TARGET_HEIGHT = 2.05;
// 胸徽代號 → 著色器裡的圖形編號（順序要跟 ZONE_GLSL 的 emblemMark 一致）
const EMBLEM_SHAPES = ["dumbbell", "star", "bolt", "chevron", "diamond", "ring"];
const POSE_CLIP = {
  idle: "Idle_Loop", cross: "Punch_Cross", raise: "Punch_Jab", reach: "Sword_Attack", hurt: "Hit_Chest",
  victory: "Dance_Loop", eat: "Idle_Talking_Loop", ko: "Death01",
};
const ONCE = new Set(["Punch_Cross", "Punch_Jab", "Sword_Attack", "Hit_Chest", "Death01"]);

// 屬性專屬髮型：每種屬性一列，每個元素是一束（x, y, z, 大小, 前後傾, 左右傾）。
// 形狀與動態來自 ELEMENT_FORMS，這裡只決定「這種屬性的頭髮長成什麼輪廓」。
const ELEMENT_HAIR = {
  // 火：往上竄的火焰鬃，中間最高
  fire: [[0, 0.2, -0.05, 1.1, 0, 0], [0.28, 0.14, -0.05, 0.8, 0, -0.45], [-0.28, 0.14, -0.05, 0.8, 0, 0.45], [0, 0.12, -0.32, 0.85, -0.5, 0], [0, 0.22, 0.2, 0.5, 0.45, 0]],
  // 爆炸：往四面八方炸開
  explosion: [[0, 0.2, 0, 0.9, 0, 0], [0.34, 0.1, 0, 0.85, 0, -1.1], [-0.34, 0.1, 0, 0.85, 0, 1.1], [0, 0.1, -0.34, 0.85, -1.1, 0],
    [0.24, 0.16, 0.2, 0.6, 0.7, -0.7], [-0.24, 0.16, 0.2, 0.6, 0.7, 0.7], [0.24, 0.12, -0.26, 0.7, -0.8, -0.8], [-0.24, 0.12, -0.26, 0.7, -0.8, 0.8]],
  // 岩漿：幾大坨熔岩往兩側垂
  magma: [[0, 0.2, -0.05, 0.95, 0, 0], [0.3, 0.08, -0.02, 0.75, 0, -0.9], [-0.3, 0.08, -0.02, 0.75, 0, 0.9], [0, 0.06, -0.36, 0.8, -1.2, 0]],
  // 水：濕髮往後往下流
  water: [[0, 0.22, 0.02, 0.7, -0.5, 0], [0.36, 0.02, -0.06, 0.8, 0, -2.7], [-0.36, 0.02, -0.06, 0.8, 0, 2.7], [0, 0.04, -0.38, 0.95, -2.5, 0], [0.1, 0.24, 0.2, 0.4, 0.9, 0]],
  // 雨：整圈往下淌
  rain: [[0.4, 0.04, 0.05, 0.7, 0, -2.9], [-0.4, 0.04, 0.05, 0.7, 0, 2.9], [0.3, 0.02, -0.3, 0.75, -2.7, -0.4], [-0.3, 0.02, -0.3, 0.75, -2.7, 0.4], [0, 0.03, -0.42, 0.85, -2.9, 0], [0, 0.24, 0, 0.4, 0, 0]],
  // 蒸氣：一大團蓬蓬的雲
  steam: [[0, 0.22, -0.02, 0.9, 0, 0], [0.3, 0.18, 0, 0.8, 0, -0.8], [-0.3, 0.18, 0, 0.8, 0, 0.8], [0, 0.18, -0.3, 0.8, -0.8, 0], [0.2, 0.24, 0.18, 0.6, 0.5, -0.4], [-0.2, 0.24, 0.18, 0.6, 0.5, 0.4]],
  // 風：整頭被吹向同一邊
  air: [[-0.1, 0.2, 0, 0.95, 0, -1.1], [0.12, 0.22, 0.05, 0.8, 0.2, -1.2], [0.05, 0.16, -0.2, 0.8, -0.4, -1.0], [-0.25, 0.14, 0, 0.55, 0, -0.8]],
  // 風暴：一根高高的龍捲
  storm: [[0, 0.22, -0.04, 1.45, 0, 0], [0.22, 0.12, -0.04, 0.55, 0, -0.7], [-0.22, 0.12, -0.04, 0.55, 0, 0.7]],
  // 沙暴：貼著頭往後掃
  sandstorm: [[0, 0.18, 0, 0.9, -1.2, 0], [0.26, 0.12, -0.05, 0.75, -1.2, -0.3], [-0.26, 0.12, -0.05, 0.75, -1.2, 0.3], [0, 0.06, -0.3, 0.8, -1.5, 0]],
  // 地：頭頂一排石塊
  earth: [[0, 0.2, 0.2, 0.6, 0.2, 0], [0, 0.24, 0, 0.8, 0, 0], [0, 0.2, -0.2, 0.75, -0.3, 0], [0.26, 0.14, 0, 0.55, 0, -0.5], [-0.26, 0.14, 0, 0.55, 0, 0.5]],
  // 泥：兩側往下塌
  mud: [[0.38, 0.06, 0, 0.7, 0, -2.4], [-0.38, 0.06, 0, 0.7, 0, 2.4], [0, 0.2, 0, 0.6, 0, 0], [0, 0.04, -0.38, 0.75, -2.4, 0]],
  // 電：靜電豎髮，根根直立
  electric: [[0, 0.22, 0, 1.1, 0, 0], [0.2, 0.2, 0, 1.0, 0, -0.22], [-0.2, 0.2, 0, 1.0, 0, 0.22], [0.36, 0.12, 0, 0.85, 0, -0.5], [-0.36, 0.12, 0, 0.85, 0, 0.5],
    [0, 0.18, -0.25, 0.95, -0.3, 0], [0, 0.2, 0.2, 0.7, 0.25, 0]],
  // 電漿：亂竄的電弧
  plasma: [[0, 0.2, 0, 1.0, 0, 0], [0.34, 0.1, 0, 0.9, 0, -1.3], [-0.34, 0.1, 0, 0.9, 0, 1.3], [0.2, 0.16, -0.25, 0.8, -0.9, -0.6], [-0.2, 0.16, -0.25, 0.8, -0.9, 0.6], [0, 0.2, 0.22, 0.6, 0.8, 0]],
  // 雷雨：中間雷往上、兩側雨往下
  thunder_rain: [[0, 0.22, 0, 1.1, 0, 0], [0.18, 0.2, -0.05, 0.85, 0, -0.3], [-0.18, 0.2, -0.05, 0.85, 0, 0.3], [0.4, 0.03, 0, 0.7, 0, -2.8], [-0.4, 0.03, 0, 0.7, 0, 2.8]],
  // 磁力：兩極各一組結晶往外翹，像馬蹄磁鐵
  magnetism: [[0.3, 0.16, 0, 0.95, 0, -0.6], [-0.3, 0.16, 0, 0.95, 0, 0.6], [0.14, 0.22, 0, 0.6, 0, -0.2], [-0.14, 0.22, 0, 0.6, 0, 0.2]],
  // 冰：一圈冰晶王冠，後面的最長
  ice: [[0, 0.2, 0.18, 0.6, 0.35, 0], [0.28, 0.18, 0.08, 0.7, 0.15, -0.5], [-0.28, 0.18, 0.08, 0.7, 0.15, 0.5], [0.34, 0.14, -0.18, 0.75, -0.5, -0.7],
    [-0.34, 0.14, -0.18, 0.75, -0.5, 0.7], [0, 0.16, -0.34, 0.9, -0.9, 0], [0, 0.24, -0.04, 0.85, 0, 0]],
};

let library = null;
export async function preloadRig() {
  if (library) return library;
  const loader = new GLTFLoader();
  const [model, female, motion] = await Promise.all([loader.loadAsync(MODEL), loader.loadAsync(MODEL_FEMALE), loader.loadAsync(CLIPS)]);
  // 動作只留旋轉（與骨盆位移），縮放一律由養成數值決定
  const clips = new Map(motion.animations.map(clip => {
    // 手指不吃動作庫（原動作是張開的手掌），由我們固定握成拳
    const finger = /^(index|middle|ring|pinky|thumb)_/;
    const tracks = clip.tracks.filter(track => (track.name.endsWith(".quaternion") && !finger.test(track.name)) || track.name === "pelvis.position");
    return [clip.name, new THREE.AnimationClip(clip.name, clip.duration, tracks)];
  }));
  library = { scenes: { male: model.scene, female: female.scene }, clips };
  return library;
}

// 種族表：每種一列（毛色／陰影色／耳內色）。人類沒有耳朵尾巴，膚色用配色表的。
export const SPECIES = {
  human: { name: "人類" },
  wolf: { name: "狼獸人", skin: "#a9b0c2", shade: "#7c8498", inner: "#f0c9c9" },
  cat: { name: "貓獸人", skin: "#f0b06a", shade: "#c98444", inner: "#ffd9d0" },
  rabbit: { name: "兔獸人", skin: "#f6efe2", shade: "#d9cdb8", inner: "#ffc4cf" },
};
export const BODIES = { male: "男", female: "女", neutral: "無性別" };

function landmarks(mesh) {
  // 骨頭在「網格原始站姿座標」裡的位置，分區上色用
  const at = name => {
    const index = mesh.skeleton.bones.findIndex(bone => bone.name === name);
    return new THREE.Vector3().applyMatrix4(mesh.skeleton.boneInverses[index].clone().multiply(mesh.bindMatrix).invert());
  };
  const pelvis = at("pelvis"), head = at("Head");
  const up = head.clone().sub(pelvis);
  const torso = up.length();
  up.normalize();
  const right = at("hand_l").sub(at("hand_r"));
  const reach = right.length() / 2;
  right.normalize();
  const height = name => at(name).sub(pelvis).dot(up) / torso;
  const side = name => Math.abs(at(name).sub(pelvis).dot(right)) / reach;
  return {
    pelvis, up, right, forward: new THREE.Vector3().crossVectors(right, up).normalize(), torso, reach,
    neck: height("neck_01"), chest: height("spine_03"), knee: height("calf_l"), ankle: height("foot_l"),
    elbow: side("lowerarm_l"), shoulder: side("upperarm_l"), hip: side("thigh_l"),
  };
}

const ZONE_GLSL = /* glsl */`
  uniform vec3 uPelvis, uUp, uRight, uForward;
  uniform float uTorso, uReach, uNeck, uChest, uKnee, uAnkle, uElbow, uShoulder, uHip;
  uniform vec3 cSkin, cSuit, cSecond, cGlove, cBoot, cTrunks, cTrim, cEmblem, cEmblemMark;
  uniform float uTier, uAcademy, uBelly, uTime, uEmblemShape;
  // 胸徽圖形（q＝以徽章半徑正規化的座標）：0 啞鈴、1 星、2 閃電、3 箭羽、4 菱框、5 圓環
  bool emblemMark(vec2 q) {
    int shape = int(uEmblemShape + 0.5);
    if (shape == 1) {
      float a = atan(q.x, q.y);
      return length(q) < 0.3 + 0.45 * pow(0.5 + 0.5 * cos(5.0 * a), 2.2);
    }
    if (shape == 2) {
      float off = q.y > 0.0 ? 0.13 : -0.13;
      return abs(q.x + 0.42 * q.y - off) < 0.15 && abs(q.y) < 0.74;
    }
    if (shape == 3) return abs(q.y + 0.25 - 0.75 * abs(q.x)) < 0.17 && abs(q.x) < 0.66;
    if (shape == 4) { float m = abs(q.x) + abs(q.y); return m < 0.7 && m > 0.38; }
    if (shape == 5) { float m = length(q); return m < 0.62 && m > 0.36; }
    vec2 d = mat2(0.9, -0.42, 0.42, 0.9) * q;
    return abs(d.y) < 0.11 && abs(d.x) < 0.6 || abs(abs(d.x) - 0.42) < 0.11 && abs(d.y) < 0.42;
  }
  uniform vec4 uTint[4];      // 手臂、身體、屁股、雙腳：rgb＝屬性色，a＝變化程度（0 沒有、1 整個變成該屬性）
  uniform vec3 uGlow[4];      // 同上四區的屬性亮色
  varying vec3 vBind;
  vec3 elemental(vec3 col, int zone, float h, float r) {
    float amount = uTint[zone].a;
    if (amount <= 0.0) return col;
    // 低階只是染色；高階整塊換成屬性色，再加一道會流動的硬邊亮帶
    vec3 body = mix(col, uTint[zone].rgb, amount);
    float band = sin(h * 34.0 + r * 21.0 - uTime * 3.2 + sin(r * 17.0 + uTime) * 1.6);
    return amount > 0.6 && band > 0.55 ? uGlow[zone] : body;
  }
  vec3 zoneColor(float lum) {
    vec3 p = vBind - uPelvis;
    float h = dot(p, uUp) / uTorso;            // 0＝骨盆、1＝頭底
    float r = abs(dot(p, uRight)) / uReach;    // 0＝身體中線、1＝手腕
    float front = dot(p, uForward) / uTorso;
    bool arm = r > uShoulder * 1.25 && h > uChest * 0.55;
    bool leg = h < -0.02;
    vec3 col = cSuit;
    // 頭頸是膚色
    if (h > uNeck + 0.05 && !arm) return cSkin * lum;
    if (uTier < 0.5) {
      // 見習生：短袖運動服＋短褲，手腳露膚色
      col = cSecond;
      if (arm && r > mix(uShoulder, uElbow, 0.62)) col = cSkin;
      if (leg && h < uKnee * 0.62) col = cSkin;
      if (!arm && !leg && abs(r - uShoulder * 0.55) < 0.012) col = cTrim;
    } else if (uAcademy > 0.5) {
      // 學院機動：深色緊身衣，強調色的護胸、護臂、護脛
      col = cSecond;
      if (!arm && !leg && h > uChest * 0.78 - r * 0.9) col = cSuit;
      if (arm && r > uElbow * 1.02) col = cSuit;
      if (leg && h < uKnee * 1.05) col = cSuit;
      if (!arm && !leg && abs(h - (uChest * 0.78 - r * 0.9)) < 0.018) col = cTrim;
      if (!arm && !leg && h < 0.2 && abs(r - uHip * 0.9) < 0.014) col = cTrim;
    } else {
      // 美漫重裝：整身戰衣色＋外褲
      if (h < 0.12 && h > -0.2 + r * 1.9 && !arm) col = cTrunks;
    }
    // 腰帶
    if (uTier > 0.5 && !arm && abs(h - 0.13) < 0.035) col = cTrim;
    // 胸徽：站姿座標的正面圓章
    if (uTier > 1.5 && !arm && front > 0.0) {
      vec2 e = vec2(dot(p, uRight) / uTorso - (uAcademy > 0.5 ? 0.1 : 0.0), h - uChest * (uAcademy > 0.5 ? 1.06 : 0.98));
      float radius = uAcademy > 0.5 ? 0.045 : 0.1;
      float d = length(e);
      if (d < radius) col = d > radius * 0.82 ? vec3(0.1, 0.08, 0.12) : cEmblem;
      if (d < radius * 0.8 && emblemMark(e / radius)) col = cEmblemMark;
    }
    // 手套與靴子：區界是垂直手臂、垂直腿的直線
    if (r > 0.93 - (uAcademy > 0.5 ? 0.0 : 0.05) * step(0.5, uTier)) col = cGlove;
    if (leg && h < mix(uKnee, uAnkle, 0.45)) col = cBoot;
    if (leg && abs(h - mix(uKnee, uAnkle, 0.45)) < 0.02) col = cTrim;
    // 吃太撐：衣服包不住，肚子露一圈膚色
    if (uBelly > 0.4 && !arm && h > 0.17 && h < 0.17 + 0.22 * uBelly && uTier < 1.5) col = cSkin;
    // 屬性：哪個部位吃／練出屬性，那一區就整個變成該屬性
    if (arm && r > uElbow) col = elemental(col, 0, h, r);
    else if (leg && h < uKnee) col = elemental(col, 3, h, r);
    else if (!arm && h < 0.12 && h > uKnee * 0.45) col = elemental(col, 2, h, r);
    else if (!arm && !leg) col = elemental(col, 1, h, r);
    return col * lum;
  }
`;

function suitMaterial(map, marks, palette) {
  const material = new THREE.MeshToonMaterial({ map, gradientMap: toonRamp() });
  const color = hex => ({ value: new THREE.Color(hex) });
  const uniforms = {
    uPelvis: { value: marks.pelvis }, uUp: { value: marks.up }, uRight: { value: marks.right }, uForward: { value: marks.forward },
    uTorso: { value: marks.torso }, uReach: { value: marks.reach }, uNeck: { value: marks.neck }, uChest: { value: marks.chest },
    uKnee: { value: marks.knee }, uAnkle: { value: marks.ankle }, uElbow: { value: marks.elbow }, uShoulder: { value: marks.shoulder },
    uHip: { value: marks.hip },
    cSkin: color(palette.skin), cSuit: color(palette.suit), cSecond: color(palette.trainee), cGlove: color(palette.glove),
    cBoot: color(palette.boot), cTrunks: color(palette.trunks), cTrim: color(palette.suitTrim), cEmblem: color(palette.emblem),
    cEmblemMark: color(palette.suit), uEmblemShape: { value: 0 },
    uTier: { value: 0 }, uAcademy: { value: 0 }, uBelly: { value: 0 }, uTime: { value: 0 },
    uTint: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uGlow: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBind = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${ZONE_GLSL}`)
      .replace("#include <map_fragment>", /* glsl */`
        vec4 texel = texture2D(map, vMapUv);
        // 原貼圖只拿明暗當肌肉線條，再切成兩階，顏色全部由分區決定
        float lum = dot(texel.rgb, vec3(0.3, 0.59, 0.11));
        lum = lum < 0.16 ? 0.72 : 1.0;
        diffuseColor.rgb = zoneColor(lum);`);
  };
  material.userData.uniforms = uniforms;
  return material;
}

function inkHull(thickness) {
  const material = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>",
      `#include <begin_vertex>\ntransformed += normalize(normal) * ${thickness.toFixed(4)};`);
  };
  return material;
}

// 把一個群組掛到骨頭上，但保持「世界直立、世界尺寸」：之後骨頭怎麼縮放都不會帶歪它
function mountUpright(bone, root) {
  const holder = new THREE.Group();
  bone.add(holder);
  root.updateWorldMatrix(true, true);
  const boneQuat = bone.getWorldQuaternion(new THREE.Quaternion());
  const rootQuat = root.getWorldQuaternion(new THREE.Quaternion());
  holder.quaternion.copy(boneQuat.invert().multiply(rootQuat));
  const scale = bone.getWorldScale(new THREE.Vector3());
  holder.userData.unit = 1 / scale.x;
  holder.scale.setScalar(holder.userData.unit);
  return holder;
}

// 對外的英雄：裡面依體型各有一副身體（男與無性別共用男性骨架模型，女用女性模型），照外觀資料切換。
// 這樣同一個舞台上的英雄換基礎不用重建舞台。
export function createRigHero(options = {}) {
  const root = new THREE.Group();
  root.name = "rig-hero";
  const bodies = {};
  let active = null;
  const facade = {
    root, bounds: new THREE.Box3(), bones: null, arms: [], sleeves: [], setSkeletonVisible() {},
    getHandBounds(index, target) { return active.getHandBounds(index, target); },
    update(parts = {}, time = 0, dt = 0, pose = "idle", extra = {}) {
      const key = parts.physique?.base?.body === "female" ? "female" : "male";
      if (!bodies[key]) { bodies[key] = createRigBody(options, key); root.add(bodies[key].root); }
      if (bodies[key] !== active) {
        if (active) active.root.visible = false;
        active = bodies[key];
        active.root.visible = true;
        facade.bones = active.bones;
      }
      active.update(parts, time, dt, pose, extra);
      facade.bounds.copy(active.bounds);
    },
  };
  facade.update();
  return facade;
}

function createRigBody(options, bodyKey) {
  if (!library) throw new Error("preloadRig() 要先跑完");
  const palette = { ...HERO_PALETTE, ...(options.palette ?? {}) };
  const root = new THREE.Group();
  root.name = `rig-body-${bodyKey}`;
  const model = cloneSkinned(library.scenes[bodyKey]);
  root.add(model);
  const bones = {};
  let body = null;
  model.traverse(node => {
    if (node.isBone) bones[node.name] = node;
    if (node.isSkinnedMesh) node.visible = false;   // 原模型的眼睛與眉毛不用，頭換成漫畫頭
    if (node.isSkinnedMesh && (!body || node.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = node;
  });
  body.visible = true;
  root.updateWorldMatrix(true, true);
  const marks = landmarks(body);
  const material = suitMaterial(body.material.map, marks, palette);
  body.material = material;
  body.frustumCulled = false;
  const hull = new THREE.SkinnedMesh(body.geometry, inkHull(marks.torso * 0.018));
  hull.bind(body.skeleton, body.bindMatrix);
  hull.frustumCulled = false;
  body.parent.add(hull);
  const uniforms = material.userData.uniforms;

  // 整體縮到目標身高（以頭骨高度為準，Box3 對蒙皮模型量不準）
  const headY = bones.Head.getWorldPosition(new THREE.Vector3()).y;
  const unit = TARGET_HEIGHT * 0.86 / headY;
  model.scale.multiplyScalar(unit);
  const baseScale = model.scale.x;
  root.updateWorldMatrix(true, true);

  // 漫畫頭：原模型的頭縮進脖子，換上畫臉的球面頭與尖刺髮
  const headMount = mountUpright(bones.Head, root);
  const { head, face, hairMeshes, hairStyles } = makeHead(headMount, palette);
  const defaultHairId = palette.hairStyle === "slick" ? "slick" : palette.hairStyle === "bald" ? "bald" : "sidepart";
  // 屬性形態的掛點：頭髮、兩拳、兩腳、屁股後方。形態本身就是「那個部位」，不是掛在旁邊的道具
  const mounts = {
    hand_l: mountUpright(bones.hand_l, root), hand_r: mountUpright(bones.hand_r, root),
    foot_l: mountUpright(bones.foot_l, root), foot_r: mountUpright(bones.foot_r, root),
  };
  const hairBase = hairMeshes[0]?.material ?? null;
  const rootTones = new Map();
  const rootTone = hex => { if (!rootTones.has(hex)) rootTones.set(hex, toon(hex)); return rootTones.get(hex); };
  const forms = new Map();
  function form(slot, effectId, parent) {
    const key = `${slot}:${effectId}`;
    if (!forms.has(key)) forms.set(key, { ...createCartoonFire(parent, effectId), slot });
    return forms.get(key);
  }
  // 頭髮形態：五簇，中間最大，位置照原本尖刺髮的輪廓
  const HAIR_TUFTS = [[0, 0.2, -0.06, 1, 0, 0], [0.3, 0.12, -0.06, 0.74, 0, -0.5], [-0.3, 0.12, -0.06, 0.74, 0, 0.5],
    [0, 0.1, -0.34, 0.8, -0.6, 0], [0.02, 0.24, 0.22, 0.5, 0.5, 0]];
  const capeGeo = new THREE.PlaneGeometry(1, 1, 6, 8);
  const capeMount = mountUpright(bones.spine_03, root);
  const cape = new THREE.Mesh(capeGeo, toon(palette.cape, { side: THREE.DoubleSide }));
  const capeInkGeo = new THREE.PlaneGeometry(1, 1, 6, 8);
  const capeInk = new THREE.Mesh(capeInkGeo, new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
  cape.frustumCulled = capeInk.frustumCulled = false;
  capeMount.add(cape, capeInk);
  const gutMount = mountUpright(bones.spine_01, root);
  const gut = piece(gutMount, GEO.ball, toon(palette.trainee));
  const buttMount = mountUpright(bones.pelvis, root);
  const butt = piece(buttMount, GEO.ball, toon(palette.trunks));

  // 獸人零件：耳朵掛在頭上、尾巴掛在屁股掛點上，三種各建一組，照種族切換顯示
  const earSkin = toon(palette.skin);
  const beastKits = {};
  for (const [id, spec] of Object.entries(SPECIES)) {
    if (id === "human") continue;
    const fur = toon(spec.skin), inner = toon(spec.inner);
    const ears = new THREE.Group(), tail = new THREE.Group();
    for (const side of [-1, 1]) {
      // 狼：高而尖；貓：矮而寬的三角；兔：又長又直
      const [x, y, z, lean, length, radius] = id === "wolf" ? [0.3, 0.36, -0.02, 0.32, 0.46, 0.17]
        : id === "cat" ? [0.33, 0.34, 0.0, 0.55, 0.3, 0.21] : [0.17, 0.4, -0.06, 0.16, 0.86, 0.12];
      const ear = piece(ears, GEO.cone, fur);
      ear.position.set(side * x, y, z);
      ear.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(side * lean, 1, id === "rabbit" ? -0.12 : 0).normalize());
      ear.scale.set(radius, length, radius * 0.55);
      const lining = piece(ears, GEO.cone, inner, null);
      lining.position.set(side * x, y + 0.02, z + radius * 0.3);
      lining.quaternion.copy(ear.quaternion);
      lining.scale.set(radius * 0.55, length * 0.72, radius * 0.25);
    }
    // 狼：三節蓬尾往後下垂；貓：細長上翹的六節；兔：一顆毛球
    const segments = id === "wolf" ? [[0, -0.02, -0.2, 0.1], [0, -0.1, -0.36, 0.115], [0, -0.22, -0.48, 0.08]]
      : id === "cat" ? [0, 1, 2, 3, 4, 5].map(i => [0, -0.02 + 0.012 * i * i, -0.16 - 0.075 * i, 0.048 - 0.003 * i])
      : [[0, 0.02, -0.2, 0.11]];
    for (const [x, y, z, radius] of segments) {
      const segment = piece(tail, GEO.ball, fur);
      segment.position.set(x, y, z);
      segment.scale.setScalar(radius);
    }
    head.add(ears);
    buttMount.add(tail);
    ears.visible = tail.visible = false;
    beastKits[id] = { ears, tail };
  }

  // 握拳：四指三個關節各彎一段，拇指收進來。以原始站姿的旋轉為基準，不會累加
  const curlAxis = new THREE.Vector3(Number(options.curlX ?? 1), 0, Number(options.curlZ ?? 0)).normalize();
  for (const [name, bone] of Object.entries(bones)) {
    const match = /^(index|middle|ring|pinky|thumb)_0([123])_([lr])$/.exec(name);
    if (!match) continue;
    const amount = match[1] === "thumb" ? 0.45 : match[2] === "1" ? 1.2 : 1.35;
    bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(curlAxis, amount * Number(options.curlSign ?? 1)));
  }
  // 靴子：包住腳掌與腳尖的硬殼，掛在腳骨上跟著腳動
  const bootMaterial = toon(palette.boot);
  for (const side of ["l", "r"]) {
    const shell = piece(bones[`foot_${side}`], GEO.block, bootMaterial);
    shell.position.set(0, 0.085, 0);
    shell.scale.set(0.058, 0.12, 0.066);
    const toe = piece(bones[`ball_${side}`], GEO.ball, bootMaterial);
    toe.position.set(0, 0.035, 0);
    toe.scale.set(0.058, 0.07, 0.05);
  }

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map();
  let current = null, lastPose = "", lastFace = "", lastCostume = null;
  function play(pose) {
    const name = POSE_CLIP[pose] ?? POSE_CLIP.idle;
    if (!actions.has(name)) {
      const action = mixer.clipAction(library.clips.get(name));
      if (ONCE.has(name)) { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; action.timeScale = name === "Death01" ? 1.4 : 2.2; }
      actions.set(name, action);
    }
    const next = actions.get(name);
    next.reset().fadeIn(0.1).play();
    if (current && current !== next) current.fadeOut(0.1);
    current = next;
  }

  // 超能零件：都掛在英雄根節點下，每一格照骨頭的世界位置擺（骨頭怎麼縮放都不會把零件拉歪）
  const powerRoot = new THREE.Group();
  root.add(powerRoot);
  const steel = toon("#c9d2de"), darkMetal = toon("#2a2f3d"), boneWhite = toon("#f5ecd0"), rockTone = toon("#8a6a4a");
  const accentTone = toon(palette.suit), creamTone = toon(palette.suitTrim), glowTone = new THREE.MeshBasicMaterial({ color: "#5ff2e0" });
  const sixth = [0, 1, 2, 3, 4, 5];
  const kit = {
    blast: [0, 1].map(() => piece(powerRoot, GEO.limb, accentTone)),
    blastBand: [0, 1].map(() => piece(powerRoot, GEO.cuff, darkMetal, INK_FINE)),
    web: [0, 1].map(() => piece(powerRoot, GEO.cuff, creamTone)),
    webNozzle: [0, 1].map(() => piece(powerRoot, GEO.plate, darkMetal, INK_FINE)),
    harden: sixth.map(() => piece(powerRoot, GEO.rock, rockTone)),
    claws: sixth.map(() => piece(powerRoot, GEO.cone, boneWhite, INK_FINE)),
    shield: [piece(powerRoot, new THREE.CylinderGeometry(1, 1, 0.16, 32), toon(palette.cape)), piece(powerRoot, new THREE.CylinderGeometry(0.46, 0.46, 0.24, 24), creamTone, INK_FINE)],
    hammer: [piece(powerRoot, GEO.limb, darkMetal), piece(powerRoot, GEO.block, steel), piece(powerRoot, GEO.plate, glowTone, null)],
    engine: [0, 1, 2, 3].map(() => piece(powerRoot, GEO.limb, steel)),
    armor: [piece(powerRoot, new THREE.CylinderGeometry(1, 1, 0.5, 6), glowTone, null), piece(powerRoot, new THREE.CylinderGeometry(1, 1, 0.3, 6), darkMetal),
      piece(powerRoot, GEO.plate, steel), piece(powerRoot, GEO.plate, steel)],
    hover: [new THREE.Mesh(GEO.halo, glowTone), new THREE.Mesh(GEO.halo, glowTone)],
  };
  kit.hover.forEach(ring => powerRoot.add(ring));
  // 特殊原型（2026-12-06 天才路線、實驗室事故）的零件。頭上的東西掛在頭的群組裡，跟著頭縮放
  const cloakTone = toon("#3b2a5a", { side: THREE.DoubleSide }), magicTone = new THREE.MeshBasicMaterial({ color: "#ffb329" });
  const beamTone = new THREE.MeshBasicMaterial({ color: "#fff3a0", transparent: true, opacity: 0.9 });
  const beamCore = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const helmetGeo = new THREE.SphereGeometry(0.585, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const hoodGeo = new THREE.SphereGeometry(0.64, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const special = {
    // 天才裝甲：護臂、護脛、背後推進器、開面頭盔（臉露出來）＋兩側耳罩
    gauntlet: [0, 1].map(() => piece(powerRoot, GEO.limb, steel)),
    palm: [0, 1].map(() => piece(powerRoot, GEO.plate, glowTone, null)),
    greave: [0, 1].map(() => piece(powerRoot, GEO.limb, steel)),
    thruster: [0, 1].map(() => piece(powerRoot, GEO.limb, darkMetal)),
    helmet: [piece(head, helmetGeo, steel), ...[-1, 1].map(() => piece(head, new THREE.CylinderGeometry(1, 1, 0.5, 20), darkMetal, INK_FINE))],
    // 鐵面君王：兜帽、兩片肩甲、雙手繞著屬性魔導環（臉上的鐵面具畫在臉上）
    hood: [piece(head, hoodGeo, cloakTone)],
    tyrantPad: [0, 1].map(() => piece(powerRoot, GEO.plate, steel)),
    magic: [0, 1, 2, 3].map(() => { const ring = new THREE.Mesh(GEO.halo, magicTone); powerRoot.add(ring); return ring; }),
    // 岩石之軀：肩、背、前臂都長出岩塊
    boulder: Array.from({ length: 10 }, () => piece(powerRoot, GEO.rock, rockTone)),
    // 眼睛射線：從兩眼往前射（掛在頭上，頭轉向就跟著轉）
    beam: [-1, 1].flatMap(() => [new THREE.Mesh(GEO.limb, beamTone), new THREE.Mesh(GEO.limb, beamCore)]),
    // 蜘蛛感應：頭的兩側各三道往外放射的黑色抖動線（漫畫的危險感應符號），從任何角度都看得到
    sense: Array.from({ length: 6 }, () => { const mesh = new THREE.Mesh(GEO.plate, new THREE.MeshBasicMaterial({ color: INK })); head.add(mesh); return mesh; }),
  };
  special.beam.forEach(mesh => { head.add(mesh); mesh.frustumCulled = false; });
  // 能力零件第二批（2026-12-06，照 100 個角色拆出來、原本缺的）：都是原創的簡單形狀，顏色跟個人戰衣走
  const auraTone = new THREE.MeshBasicMaterial({ color: "#ffbf1f", transparent: true, opacity: 0.9, depthWrite: false });
  const trailTone = new THREE.MeshBasicMaterial({ color: "#ffe45c" });
  const ghostTone = new THREE.MeshBasicMaterial({ color: "#8f7bff", transparent: true, opacity: 0.85, depthWrite: false });
  const ghostEye = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const mindTone = new THREE.MeshBasicMaterial({ color: "#d58bff" });
  const wingTone = new THREE.MeshBasicMaterial({ color: palette.suitTrim, side: THREE.DoubleSide });
  const wingInk = new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide });
  const wingShape = new THREE.Shape();
  [[0, 0], [0.22, 0.55], [0.95, 0.8], [0.8, 0.4], [1.02, 0.14], [0.66, -0.02], [0.74, -0.3], [0.38, -0.24], [0.12, -0.46]].forEach(([x, y], index) => { if (index) wingShape.lineTo(x, y); else wingShape.moveTo(x, y); });
  const wingGeo = new THREE.ShapeGeometry(wingShape);
  const bowGeo = new THREE.TorusGeometry(0.44, 0.024, 6, 20, Math.PI).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2);
  const loose = (geometry, material, parent = powerRoot) => { const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; parent.add(mesh); return mesh; };
  const extra = {
    blade: [0, 1].flatMap(() => [piece(powerRoot, GEO.block, steel, INK_FINE), piece(powerRoot, GEO.plate, darkMetal, INK_FINE)]),
    bow: [piece(powerRoot, bowGeo, accentTone, INK_FINE), loose(GEO.limb, darkMetal), piece(powerRoot, GEO.limb, creamTone, INK_FINE), loose(GEO.limb, darkMetal), loose(GEO.limb, darkMetal)],
    cannon: [piece(powerRoot, GEO.limb, steel), piece(powerRoot, GEO.cuff, darkMetal, INK_FINE), loose(GEO.ball, glowTone)],
    aura: Array.from({ length: 9 }, () => loose(GEO.cone, auraTone)),
    wings: [-1, 1].flatMap(() => [loose(wingGeo, wingInk), loose(wingGeo, wingTone)]),
    trail: Array.from({ length: 6 }, () => loose(GEO.plate, trailTone)),
    debris: Array.from({ length: 5 }, () => piece(powerRoot, GEO.rock, rockTone, INK_FINE)),
    mind: [loose(GEO.halo, mindTone, head), loose(GEO.halo, mindTone, head)],
    spirit: [loose(GEO.ball, ghostTone), loose(GEO.cone, ghostTone), loose(GEO.ball, ghostTone), loose(GEO.ball, ghostTone), loose(GEO.plate, ghostEye), loose(GEO.plate, ghostEye)],
    backarms: Array.from({ length: 4 }, () => [piece(powerRoot, GEO.limb, steel, INK_FINE), piece(powerRoot, GEO.limb, steel, INK_FINE), piece(powerRoot, GEO.cone, darkMetal, INK_FINE)]).flat(),
  };
  // 分身：左右各一個半透明的自己（頭＋身體的剪影），固定墨色影子，不跟戰衣走（橘色分身配尖刺髮會撞角色）
  const cloneTone = new THREE.MeshBasicMaterial({ color: "#2a2440", transparent: true, opacity: 0.5, depthWrite: false });
  extra.clones = [-1, 1].flatMap(() => [loose(GEO.ball, cloneTone), loose(GEO.limb, cloneTone), loose(GEO.limb, cloneTone)]);
  const HAIR_COLORS = ["#1c8fd8", "#c0392b", "#3a3f55", "#7a4a2a", "#2a6f7a", "#f4f0ff", "#2c1d1a", "#e86fa8", "#2f9e6a", "#ff8a2a", "#6b4fc2", "#9ad8e8"];
  const IRIS_COLORS = ["#19b6a4", "#7a4fd0", "#c8842a", "#e0b020", "#2f7fd8", "#d04060", "#3fae4a", "#19b6a4", "#c8842a", "#d04060", "#2f7fd8", "#7a4fd0"];
  for (const items of Object.values(extra)) items.forEach(item => { item.visible = false; });
  for (const items of Object.values(special)) items.forEach(item => { item.visible = false; });
  const UPWARD = new THREE.Vector3(0, 1, 0);
  const stretch = (mesh, from, to, radius) => {
    const axis = to.clone().sub(from);
    const length = Math.max(axis.length(), 1e-4);
    mesh.position.copy(from).addScaledVector(axis, 0.5);
    mesh.quaternion.setFromUnitVectors(UPWARD, axis.multiplyScalar(1 / length));
    mesh.scale.set(radius, length, radius);
  };

  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  const level = (parts, part, key) => clamp(parts[part]?.[key] ?? 0, 0, 5);

  function update(parts = {}, time = 0, dt = 0, pose = "idle", options2 = {}) {
    if (pose !== lastPose) { play(pose); lastPose = pose; }
    if (options2.clipTime !== undefined) { mixer.setTime(0); current.time = options2.clipTime; mixer.update(0); }
    else mixer.update(clamp(dt, 0, 1 / 20));

    const physique = parts.physique ?? {};
    const muscle = clamp(physique.muscle ?? 0, 0, 1);
    const belly = clamp(physique.belly ?? 0, 0, 1);
    const tier = clamp(Math.round(physique.tier ?? 0), 0, 3);
    const academy = tier >= 2 && physique.route === "academy" ? 1 : 0;
    const comic = tier >= 2 && physique.route !== "academy" ? 1 : 0;
    uniforms.uTier.value = tier; uniforms.uAcademy.value = academy; uniforms.uBelly.value = belly;
    // 個人戰衣：第二階起換成養成定型的配色、面罩、胸徽（見習期與怪人照原本的配色）
    const lockedCostume = palette.face !== "villain" && tier >= 2 && physique.costume?.primary ? physique.costume : null;
    // 撞角色排除：狂暴化（脹大、皮膚變色）配紫色（尤其紫短褲）太像某位巨人，紫色整個拿掉：
    // 配色升成主色，短褲、手套、靴子、披風改黑（配色本來就是黑就改橘）
    const purpleRage = lockedCostume?.primary === "#7b3fb5" && (physique.powers ?? []).includes("rage");
    const costume = purpleRage ? { ...lockedCostume, primary: lockedCostume.secondary,
      secondary: lockedCostume.secondary === "#1b1a22" ? "#f07a1a" : "#1b1a22", emblemMark: lockedCostume.secondary, key: `${lockedCostume.key}:rage` } : lockedCostume;
    // 學院機動的著色器是「緊身衣＝cSecond、護具＝cSuit」，所以兩色對調：身體一樣是主色（金、白配色不會整身貼著黃地板）
    const pal = costume ? { ...palette, suit: academy ? costume.secondary : costume.primary, trainee: academy ? costume.primary : costume.secondary, trunks: costume.secondary,
      glove: costume.secondary, boot: costume.secondary, cape: costume.secondary, capeInner: costume.primary,
      suitTrim: costume.trim, emblem: costume.emblemDisc, emblemMark: costume.emblemMark, mask: costume.secondary,
      maskStyle: costume.mask, emblemShape: EMBLEM_SHAPES.indexOf(costume.emblem) } : palette;
    const costumeKey = costume?.key ?? "";
    if (costumeKey !== lastCostume) {
      lastCostume = costumeKey;
      uniforms.cSuit.value.set(pal.suit); uniforms.cSecond.value.set(pal.trainee); uniforms.cGlove.value.set(pal.glove);
      uniforms.cBoot.value.set(pal.boot); uniforms.cTrunks.value.set(pal.trunks); uniforms.cTrim.value.set(pal.suitTrim);
      uniforms.cEmblem.value.set(pal.emblem); uniforms.cEmblemMark.value.set(pal.emblemMark ?? pal.suit);
      uniforms.uEmblemShape.value = Math.max(0, pal.emblemShape ?? 0);
      cape.material.color.set(pal.cape); bootMaterial.color.set(pal.boot);
      accentTone.color.set(pal.suit); creamTone.color.set(pal.suitTrim); kit.shield[0].material.color.set(pal.cape);
      // 鬥氣、守護靈、翅膀的顏色跟個人戰衣走（固定金色鬥氣、固定紫色分身都太像既有角色）
      auraTone.color.set(pal.trainee); ghostTone.color.set(pal.suit); wingTone.color.set(pal.suitTrim);
    }
    // 開場選的基礎：體型（男／女／無性別）與種族（人類／狼／貓／兔）
    const base = physique.base ?? {};
    const neutral = base.body === "neutral" ? 1 : 0;
    const speciesId = SPECIES[base.species] ? base.species : "human";
    const species = SPECIES[speciesId];
    // 髮色與瞳色跟開場選的基礎走（四種族 × 三體型＝十二組），不然每一位都是同一頭藍髮配青綠眼
    const lookIndex = ["human", "wolf", "cat", "rabbit"].indexOf(speciesId) * 3 + Math.max(0, ["male", "female", "neutral"].indexOf(base.body));
    const hairColor = palette.face === "villain" ? palette.hair : HAIR_COLORS[lookIndex] ?? palette.hair;
    const irisColor = palette.face === "villain" ? palette.iris : IRIS_COLORS[lookIndex] ?? palette.iris;
    if (hairBase) hairBase.color.set(hairColor);
    const powers = new Set(physique.powers ?? []);
    // 狂暴化：整個人脹大一號、皮膚變成燒紅色；浮空：整個人離地
    const raging = powers.has("rage");
    // 特殊原型：全身烈焰／岩石之軀是「整個身體變成那個屬性」，皮膚也跟著變
    const archetypeId = palette.face === "villain" ? null : physique.archetype ?? null;
    // 元素之軀（四個以上的部位同一種屬性）：十六種屬性都可以，皮膚顏色取那種屬性的色盤
    const villain = palette.face === "villain";
    const bodyForm = archetypeId === "flame_body" ? "fire" : archetypeId === "rock_body" ? "earth"
      : !villain && powers.has("elembody") && ELEMENT_FORMS[physique.bodyElement] ? physique.bodyElement : null;
    const bodySpec = bodyForm ? ELEMENT_FORMS[bodyForm] : null;
    const blend = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
    // 鋼鐵皮膚：整個人磁化成鋼，皮膚是亮銀色；縮小化：整個人縮到一半多一點；橡膠伸縮：手腳拉長，出招時再甩出去
    const metal = !villain && powers.has("metal"), shrunk = !villain && powers.has("shrink"), rubber = !villain && powers.has("stretch");
    const skinTone = bodyForm === "fire" ? "#ffd08a" : bodyForm === "earth" ? "#a7825a" : bodySpec ? blend(bodySpec.mid, bodySpec.core, 0.45)
      : metal ? "#d3dae2" : raging ? "#e2553a" : species.skin ?? palette.skin;
    const skinShade = bodyForm === "fire" ? "#f08a3a" : bodyForm === "earth" ? "#6e5236" : bodySpec ? blend(bodySpec.outer, bodySpec.mid, 0.35)
      : metal ? "#7c8896" : raging ? "#a8321f" : species.shade ?? palette.skinShade;
    uniforms.cSkin.value.set(skinTone);
    // 匿蹤：身體半透明，底下的黑色描邊透出來，整個人變成一道影子（頭、臉、手上的東西照常，不然玩家找不到自己的英雄）
    const hidden = !villain && powers.has("stealth");
    if (material.transparent !== hidden) { material.transparent = hidden; material.needsUpdate = true; }
    material.opacity = hidden ? 0.3 + 0.08 * Math.sin(time * 3) : 1;
    // 身材（規則檔的 getBuild）：練最多的部位決定骨架比例，怪人不套用
    const build = villain ? {} : physique.build ?? {};
    // 臉型（規則檔的 getFace）：頭的寬窄長短、眼睛、眉毛、臉上的記號
    const feature = villain ? null : physique.face ?? null;
    const bodyScale = (raging ? 1.3 : shrunk ? 0.58 : 1) * (build.height ?? 1);
    model.scale.setScalar(baseScale * bodyScale);
    powerRoot.scale.setScalar(shrunk ? 0.58 : 1);
    model.position.y = powers.has("hover") ? 0.26 + Math.sin(time * 2.2) * 0.05 : 0;

    // 骨頭縮放：粗細＝肌肉與路線，長度＝養成的長度值；手、腳、頭另外獨立放大
    // 無性別：同一副骨架收窄、拉長一點，肩和胸都不強調
    const thick = (0.7 + 0.34 * muscle + 0.12 * comic - 0.06 * academy) * (1 - 0.13 * neutral) * (raging ? 1.28 : 1);   // 狂暴化：整個人脹成肉山
    const attacking = pose === "cross" || pose === "raise" || pose === "reach";
    const armLength = (1 + 0.1 * level(parts, "arms", "length") + 0.05 * academy) * (rubber ? (attacking ? 2.3 + 0.25 * Math.sin(time * 16) : 1.75) : 1);
    const legLength = (1 + 0.09 * level(parts, "legs", "length") + 0.1 * academy) * (rubber ? 1.3 : 1);
    const fist = 1 + 0.52 * level(parts, "arms", "size");
    const foot = 1 + 0.28 * level(parts, "legs", "size");
    const chest = (0.78 + 0.26 * muscle + 0.14 * comic - 0.04 * academy) * (1 + 0.08 * level(parts, "core", "size")) * (1 - 0.12 * neutral) * (raging ? 1.25 : 1);
    const tall = (1 + 0.06 * level(parts, "core", "length")) * (build.torso ?? 1);
    const armThick = thick * (build.arm ?? 1), legThick = thick * (build.leg ?? 1), chestWide = chest * (build.shoulder ?? 1), chestDeep = chest * (build.depth ?? 1);
    const legLong = legLength * (build.legLength ?? 1);
    // 這副骨架的骨頭長軸是本地 Y
    for (const side of ["l", "r"]) {
      bones[`upperarm_${side}`].scale.set(armThick, armLength, armThick);
      bones[`lowerarm_${side}`].scale.set(1, 1, 1);
      bones[`hand_${side}`].scale.set(fist / armThick, fist / armLength, fist / armThick);
      bones[`thigh_${side}`].scale.set(legThick, legLong, legThick);
      bones[`calf_${side}`].scale.set(1, 1, 1);
      bones[`foot_${side}`].scale.set(foot / legThick, foot / legLong, foot / legThick);
      bones[`clavicle_${side}`].scale.set(1 / chest, 1 / tall, 1 / chest).multiplyScalar(1);
    }
    bones.spine_02.scale.set(chestWide, tall, chestDeep * (0.9 + 0.1 * muscle));
    bones.neck_01.scale.set(1 / chestWide, 1 / tall, 1 / (chestDeep * (0.9 + 0.1 * muscle)));
    for (const side of ["l", "r"]) bones[`clavicle_${side}`].scale.set(1, 1, 1);
    bones.Head.scale.setScalar(0.02);

    // 日式（學院機動與見習期）＝大頭；美式（美漫重裝）＝頭小一號、臉拉長，接近八頭身的美漫比例
    const headScale = (0.62 + 0.13 * level(parts, "head", "size")) * (1 - 0.06 * muscle) * (comic ? 0.84 : 1);
    headMount.scale.setScalar(headMount.userData.unit / 0.02);
    head.scale.set(headScale * (comic ? 0.9 : 1) * (feature?.headWide ?? 1), headScale * (1 + 0.12 * level(parts, "head", "length")) * (comic ? 1.08 : 1) * (feature?.headLong ?? 1), headScale);
    head.position.set(0, 0.52 * headScale * 0.8, 0.03);
    head.rotation.y = Math.sin(time * 1.3) * 0.05;
    const blink = time % 4.3 > 4.14;
    const look = pose === "eat" ? { mouth: "chew", brow: -0.4, open: 0.55 } : pose === "hurt" || pose === "ko" ? { mouth: "ouch", brow: -0.8, open: 0.5, sweat: true }
      : pose === "cross" || pose === "raise" || pose === "reach" ? { mouth: "shout", brow: 1, open: 0.86 }
      : pose === "victory" ? { mouth: "grin", brow: 0.2, open: 1 }
      : { mouth: muscle > 0.45 ? "grin" : "smirk", brow: 0.35 + 0.5 * muscle, open: 1 - 0.14 * muscle };
    look.style = comic ? "comic" : "anime";
    look.species = speciesId;
    look.face = feature;
    look.body = neutral ? "neutral" : bodyKey;
    // 臉上的原型標記：鐵面君王＝鐵面具、蜘蛛感應＝太陽穴的感應波紋、眼睛射線＝雙眼發光
    const eyeGlow = powers.has("eyebeam") ? "#ffe45c" : null;
    const facePal = { ...pal, hair: hairColor, iris: irisColor, skin: skinTone, skinShade,
      ...(archetypeId === "iron_tyrant" ? { maskStyle: "ironmask" } : {}),
      ...(raging && archetypeId !== "iron_tyrant" ? { maskStyle: "none" } : {}),   // 狂暴化：面罩撐破，露出整張臉
      senseLines: archetypeId === "spider_sense", eyeGlow };
    const faceKey = `${look.mouth}|${look.brow}|${look.open}|${blink}|${tier}|${look.style}|${speciesId}|${look.body}|${raging}|${costumeKey}|${archetypeId}|${eyeGlow}|${lookIndex}|${feature ? JSON.stringify(feature) : ""}`;
    if (faceKey !== lastFace) {
      lastFace = faceKey;
      drawFace(face.ctx, { ...look, blink }, facePal, tier);
      face.texture.needsUpdate = true;
    }
    // 獸人：耳朵長在頭上、尾巴長在屁股後，三種的輪廓各不相同
    for (const [id, kit] of Object.entries(beastKits)) {
      const shown = id === speciesId;
      kit.ears.visible = kit.tail.visible = shown;
      if (!shown) continue;
      kit.tail.children.forEach((segment, index) => {
        const wag = Math.sin(time * (id === "rabbit" ? 9 : 4) + index * 0.7) * 0.03 * (index + 1);
        segment.position.x = wag;
      });
    }
    earSkin.color.set(skinTone);

    // 屬性形態：等級 1 染色，2 以上那個部位整個變成該屬性（頭髮從 1 就變）
    uniforms.uTime.value = time;
    for (const item of forms.values()) item.mesh.visible = false;
    const element = partId => {
      // 全身烈焰／岩石之軀：頭髮、雙拳、雙腳、身體全部是那個屬性；屁股只染色（不長尾巴，免得蓋住身體）
      if (bodyForm) return { id: bodyForm, amount: partId === "butt" ? 1 : 3, spec: ELEMENT_FORMS[bodyForm] };
      const part = parts[partId];
      const id = part?.effectId && part.effectId !== "neutral" && ELEMENT_FORMS[part.effectId] ? part.effectId : null;
      const amount = id ? clamp(part.level ?? Object.values(part.elements ?? {}).reduce((sum, value) => sum + value, 0), 1, 5) : 0;
      return { id, amount, spec: id ? ELEMENT_FORMS[id] : null };
    };
    ["arms", "core", "butt", "legs"].forEach((partId, zone) => {
      const { id, amount, spec } = element(partId);
      const tint = uniforms.uTint.value[zone];
      if (!id) { tint.w = 0; return; }
      const base = new THREE.Color(spec.mid);
      tint.set(base.r, base.g, base.b, amount >= 2 ? 0.92 : 0.4);
      uniforms.uGlow.value[zone].set(spec.core);
    });
    // 鋼鐵皮膚：沒有屬性的部位，戰衣也一起變成鋼色
    if (metal) uniforms.uTint.value.forEach((tint, zone) => { if (tint.w === 0) { tint.set(0.72, 0.77, 0.83, 0.78); uniforms.uGlow.value[zone].set("#ffffff"); } });
    const hairElement = element("head");
    // 頭髮變成屬性：尖刺收掉，髮根（頭皮那一層）換成屬性色，上面長出五簇屬性形態
    // 髮型由養成決定（physique.hairStyle 是髮型代號）；光頭＝什麼都不顯示
    const wanted = physique.hairStyle ?? (typeof physique.hair === "number" ? hairStyles[physique.hair]?.id : null) ?? defaultHairId;
    const bald = wanted === "bald" || !hairStyles.length;
    const styleIndex = Math.max(0, hairStyles.findIndex(style => style.id === wanted));
    hairStyles.forEach((style, index) => { style.group.visible = !bald && !hairElement.id && index === styleIndex; });
    if (hairMeshes[0]) {
      // 光頭帶屬性：沒有頭髮可以變，整顆頭皮變成屬性色（發燙的光頭、結霜的光頭）
      hairMeshes[0].visible = !bald || Boolean(hairElement.id);
      // 有頭髮的：髮根留自己的髮色，長出去的髮束才是屬性（不然一有屬性大家都是同一頭藍髮或白髮）
      hairMeshes[0].material = hairElement.id && bald ? rootTone(hairElement.spec.mid) : hairBase;
    }
    if (hairElement.id && !bald) {
      // 每種屬性有自己的專屬髮型：火往上竄、冰是一圈王冠、雷根根直豎、水往後往下流…
      (ELEMENT_HAIR[hairElement.id] ?? HAIR_TUFTS).forEach(([x, y, z, size, tiltX, tiltZ], index) => {
        const tuft = form(`hair${index}`, hairElement.id, head);
        tuft.mesh.visible = true;
        tuft.mesh.position.set(x, y, z);
        tuft.mesh.rotation.set(tiltX, 0, tiltZ);
        // 屬性頭髮收小一號（2026-12-06）：原本最高到頭的兩倍高，整個人的輪廓只剩一團頭髮
        tuft.mesh.scale.setScalar(size * (0.4 + 0.03 * hairElement.amount));
        // 會動的屬性（火、風、電、水…）每一束各自一伸一縮，不同步
        if (hairElement.spec.speed !== 0) tuft.mesh.scale.y *= 1 + 0.14 * Math.sin(time * 6.5 + index * 2.1);
        tuft.update(time + index * 0.37);
      });
    }
    const armElement = element("arms"), legElement = element("legs"), buttElement = element("butt");
    const handBusy = !villain && (rubber || ["hammer", "claws", "blade", "bow", "cannon", "web", "magic", "shield"].some(id => powers.has(id)) || archetypeId === "spider_sense" || archetypeId === "iron_tyrant" || archetypeId === "genius_armor");
    for (const side of ["l", "r"]) {
      // 拳頭變成屬性：手骨縮到看不見，原位換成一整顆屬性拳
      // 手上有東西要拿（鎚、爪、刀、弓、砲、射絲、魔導環）或整個人是橡膠時，手保留原樣只染色，不然工具會被一團屬性蓋掉
      if (armElement.amount >= 2 && !handBusy) {
        bones[`hand_${side}`].scale.setScalar(0.03);
        const mount = mounts[`hand_${side}`];
        mount.scale.setScalar(mount.userData.unit / (0.03 * thick));
        const fistForm = form(`hand_${side}`, armElement.id, mount);
        fistForm.mesh.visible = true;
        fistForm.mesh.position.set(0, -0.1 * fist, 0);
        fistForm.mesh.scale.setScalar(0.17 * Math.min(fist, 1.7));   // 屬性拳不准寬過身體
        fistForm.update(time + (side === "l" ? 0.5 : 0));
      }
      if (legElement.amount >= 2) {
        bones[`foot_${side}`].scale.setScalar(0.03);
        const mount = mounts[`foot_${side}`];
        mount.scale.setScalar(mount.userData.unit / (0.03 * thick));
        const footForm = form(`foot_${side}`, legElement.id, mount);
        footForm.mesh.visible = true;
        footForm.mesh.rotation.set(Math.PI, 0, 0);     // 往下噴／往下長
        footForm.mesh.position.set(0, 0.1, 0.04);
        footForm.mesh.scale.setScalar(0.3 * foot);
        footForm.update(time + (side === "l" ? 0.3 : 0.8));
      }
    }

    // 披風：美漫重裝第二階起才有
    // 鐵面君王不論路線都披斗篷，顏色是深紫（葡萄紫戰衣改酒紅），刻意不用綠色兜帽
    const tyrant = archetypeId === "iron_tyrant";
    const cloak = pal.suit === "#7b3fb5" ? "#6b1a2a" : "#3b2a5a";
    cape.material.color.set(tyrant ? cloak : pal.cape);
    cloakTone.color.set(cloak);
    cape.visible = capeInk.visible = Boolean(comic) || tyrant;
    if (comic || tyrant) {
      const p = capeGeo.attributes.position, q = capeInkGeo.attributes.position;
      const fly = pose === "cross" || pose === "reach" ? 0.8 : pose === "victory" ? 0.4 : 0.12;
      let i = 0;
      for (let row = 0; row <= 8; row++) {
        const down = row / 8;
        for (let column = 0; column <= 6; column++) {
          const across = column / 6 - 0.5;
          const wave = (Math.sin(time * 2.6 + down * 4.2 + across * 3) * 0.05 + Math.sin(time * 1.7 + across * 7) * 0.03) * down;
          const x = across * (0.52 * chest + down * (0.34 + 0.3 * fly));
          const y = 0.2 - down * (1.25 + 0.1 * tier) * (1 - 0.3 * fly * down);
          const z = -0.15 * chest - down * (0.16 + 0.8 * fly) - wave + 0.05 * Math.abs(across);
          p.setXYZ(i, x, y, z);
          q.setXYZ(i, x + (column === 0 ? -0.03 : column === 6 ? 0.03 : 0), y - (row === 8 ? 0.035 : 0), z - 0.004);
          i++;
        }
      }
      p.needsUpdate = q.needsUpdate = true;
      capeGeo.computeVertexNormals();
    }

    // 肚子與屁股：獨立剛體
    gut.visible = belly > 0.2;
    const gutSize = 0.12 + 0.11 * belly;   // 肚子收小（2026-12-06）：原本吃多了整個上半身只剩一顆蛋，戰衣與胸徽都看不到
    gut.scale.set(gutSize * chest * 1.05, gutSize * 0.92, gutSize * 1.1);
    gut.position.set(0, 0, 0.08 + 0.08 * belly);
    gut.material.color.set(tier >= 2 && belly < 0.99 ? (academy ? pal.trainee : pal.suit) : belly > 0.4 && tier < 2 ? palette.skin : tier ? pal.suit : pal.trainee);
    const buttSize = level(parts, "butt", "size"), buttLength = level(parts, "butt", "length");
    butt.visible = buttSize + buttLength > 0.15;
    butt.scale.set(0.2 + 0.07 * buttSize, 0.17 + 0.06 * buttSize, 0.16 + 0.07 * buttSize + 0.2 * buttLength);
    butt.position.set(0, -0.02, -0.1 - 0.05 * buttSize - 0.16 * buttLength);
    butt.material.color.set(buttElement.id ? buttElement.spec.mid : comic || tier === 1 ? pal.trunks : pal.trainee);
    // 屁股屬性 2 級以上：尾端長出一整截屬性（火箭尾焰、冰柱尾、岩尾…）
    if (buttElement.amount >= 2) {
      const tail = form("tail", buttElement.id, buttMount);
      tail.mesh.visible = true;
      tail.mesh.rotation.set(-Math.PI / 2, 0, 0);
      tail.mesh.position.set(0, butt.position.y, butt.position.z - butt.scale.z * 0.7);
      tail.mesh.scale.setScalar(Math.min(0.24, 0.14 + 0.03 * buttSize + 0.03 * buttLength));   // 尾巴不准大過身體
      tail.update(time + 0.2);
    }

    root.updateWorldMatrix(true, true);

    // 超能零件：照骨頭現在的位置擺。at() 回傳英雄根節點座標（+z 是英雄的正面、+y 是上）
    const at = name => powerRoot.worldToLocal(bones[name].getWorldPosition(new THREE.Vector3()));
    for (const items of [...Object.values(kit), ...Object.values(special), ...Object.values(extra)]) items.forEach(item => { item.visible = false; });
    const show = id => { kit[id].forEach(item => { item.visible = true; }); return kit[id]; };
    const sides = ["l", "r"].map(side => {
      const elbow = at(`lowerarm_${side}`), hand = at(`hand_${side}`);
      return { side, elbow, hand, along: hand.clone().sub(elbow).normalize(), out: Math.sign(elbow.x) || (side === "l" ? 1 : -1) };
    });
    if (powers.has("blast")) {
      // 爆破掌：前臂套一對粗筒護臂，筒口朝拳頭
      show("blast").forEach((tube, index) => {
        const { elbow, hand } = sides[index];
        stretch(tube, elbow.clone().lerp(hand, 0.12), elbow.clone().lerp(hand, 0.86), 0.115);
      });
      show("blastBand").forEach((band, index) => {
        const { elbow, hand } = sides[index];
        stretch(band, elbow.clone().lerp(hand, 0.78), elbow.clone().lerp(hand, 0.92), 0.125);
      });
    }
    if (powers.has("web") || archetypeId === "spider_sense") {
      // 絲線射手：手腕一圈發射環＋朝外的噴嘴
      show("web").forEach((ring, index) => {
        const { elbow, hand } = sides[index];
        stretch(ring, elbow.clone().lerp(hand, 0.7), elbow.clone().lerp(hand, 0.94), 0.085);
      });
      show("webNozzle").forEach((nozzle, index) => {
        const { elbow, hand, out } = sides[index];
        nozzle.position.copy(elbow).lerp(hand, 0.82).add(new THREE.Vector3(out * 0.02, -0.07, 0.03));
        nozzle.scale.set(0.035, 0.03, 0.06);
      });
    }
    if (powers.has("harden") || archetypeId === "rock_body") {
      // 硬化：前臂外側長出三塊岩甲
      show("harden").forEach((rock, index) => {
        const { elbow, hand, out } = sides[index % 2];
        const step = Math.floor(index / 2);
        rock.position.copy(elbow).lerp(hand, 0.18 + 0.3 * step).add(new THREE.Vector3(out * 0.07, 0.03, 0.02));
        rock.rotation.set(index * 1.3, index * 0.7, index);
        rock.scale.setScalar(0.085 - 0.012 * step);
      });
    }
    if (powers.has("claws")) {
      // 利爪：每個拳頭前端三根，方向跟著前臂
      show("claws").forEach((claw, index) => {
        const { hand, along } = sides[index % 2];
        const spread = Math.floor(index / 2) - 1;
        const sideways = new THREE.Vector3().crossVectors(along, UPWARD).normalize();
        claw.position.copy(hand).addScaledVector(along, 0.09 * fist).addScaledVector(sideways, spread * 0.05 * fist);
        claw.quaternion.setFromUnitVectors(UPWARD, along.clone().addScaledVector(sideways, spread * 0.12).normalize());
        claw.scale.set(0.022 * fist, 0.24 * fist, 0.016 * fist);
      });
    }
    if (powers.has("shield")) {
      // 圓盾：掛在左前臂外側，盾面朝外前方
      const { elbow, hand, out } = sides[0];
      const face = new THREE.Vector3(out * 0.75, 0, 0.66).normalize();
      show("shield").forEach((disc, index) => {
        disc.position.copy(elbow).lerp(hand, 0.55).addScaledVector(face, 0.12 + 0.012 * index);
        disc.quaternion.setFromUnitVectors(UPWARD, face);
        disc.scale.set(0.32, 0.32, 0.32);
      });
    }
    if (powers.has("hammer")) {
      // 雷霆戰鎚：握在右手，鎚頭在上，側面一條發光的電槽
      const { hand } = sides[1];
      const [handle, headBlock, slot] = show("hammer");
      stretch(handle, hand.clone().add(new THREE.Vector3(0, -0.14, 0.02)), hand.clone().add(new THREE.Vector3(0, 0.5, 0.02)), 0.032);
      headBlock.position.copy(hand).add(new THREE.Vector3(0, 0.56, 0.02));
      headBlock.scale.set(0.2, 0.12, 0.13);
      slot.position.copy(headBlock.position).add(new THREE.Vector3(0, 0, 0.125));
      slot.scale.set(0.13, 0.03 + 0.012 * Math.sin(time * 14), 0.012);
    }
    if (powers.has("engine")) {
      // 引擎腿：小腿後側各兩根排氣管，往後下方噴
      show("engine").forEach((pipe, index) => {
        const side = index % 2 ? "r" : "l";
        const knee = at(`calf_${side}`), foot = at(`foot_${side}`);
        const mount = knee.clone().lerp(foot, 0.3 + 0.22 * Math.floor(index / 2)).add(new THREE.Vector3(0, 0, -0.07));
        stretch(pipe, mount, mount.clone().add(new THREE.Vector3(0, -0.07, -0.2)), 0.04);
      });
    }
    if (powers.has("armor") || archetypeId === "genius_armor") {
      // 動力裝甲：胸口六角能源核心（會明滅）＋兩片肩甲
      const chestAt = at("spine_03");
      const [core, rim, padLeft, padRight] = show("armor");
      const pulse = 0.085 + 0.008 * Math.sin(time * 5);
      for (const [part, radius, depth] of [[core, pulse, 0.02], [rim, 0.12, 0]]) {
        part.position.copy(chestAt).add(new THREE.Vector3(0, 0.03, 0.15 * chest + depth));
        part.quaternion.setFromUnitVectors(UPWARD, new THREE.Vector3(0, 0, 1));
        part.scale.set(radius, 0.1, radius);
      }
      [padLeft, padRight].forEach((pad, index) => {
        const shoulder = at(`upperarm_${index ? "r" : "l"}`);
        pad.position.copy(shoulder).add(new THREE.Vector3(Math.sign(shoulder.x) * 0.03, 0.08, 0));
        pad.rotation.set(0, 0, -Math.sign(shoulder.x) * 0.35);
        pad.scale.set(0.15, 0.05, 0.14);
      });
    }
    if (powers.has("hover")) {
      // 浮空：腳下兩圈反向旋轉的氣環
      show("hover").forEach((ring, index) => {
        ring.position.set(0, 0.05 + 0.07 * index, 0);
        ring.rotation.y = time * (index ? -3 : 3);
        ring.scale.setScalar(0.5 - 0.14 * index + 0.03 * Math.sin(time * 4 + index));
      });
    }

    // ── 特殊原型與眼睛射線 ──
    const showSpecial = id => { special[id].forEach(item => { item.visible = true; }); return special[id]; };
    const helmeted = archetypeId === "genius_armor" || archetypeId === "iron_tyrant";
    if (helmeted) {
      // 頭盔／兜帽底下不留頭髮（不然髮尖會穿出來）
      hairStyles.forEach(style => { style.group.visible = false; });
      if (hairMeshes[0]) hairMeshes[0].visible = false;
      for (const item of forms.values()) if (item.slot.startsWith("hair")) item.mesh.visible = false;
    }
    if (archetypeId === "genius_armor") {
      sides.forEach(({ elbow, hand }, index) => {
        stretch(special.gauntlet[index], elbow.clone().lerp(hand, 0.05), elbow.clone().lerp(hand, 0.9), 0.112);
        special.gauntlet[index].visible = true;
        const palm = special.palm[index];
        palm.visible = true;
        palm.position.copy(elbow).lerp(hand, 0.95);
        palm.scale.setScalar(0.05 + 0.006 * Math.sin(time * 6 + index));
      });
      ["l", "r"].forEach((side, index) => {
        const knee = at(`calf_${side}`), ankle = at(`foot_${side}`);
        stretch(special.greave[index], knee.clone().lerp(ankle, 0.08), knee.clone().lerp(ankle, 0.85), 0.1);
        special.greave[index].visible = true;
      });
      const back = at("spine_03");
      special.thruster.forEach((pipe, index) => {
        const mount = back.clone().add(new THREE.Vector3((index ? 1 : -1) * 0.09, 0.02, -0.15 * chest));
        stretch(pipe, mount, mount.clone().add(new THREE.Vector3(0, -0.22, -0.03)), 0.045);
        pipe.visible = true;
      });
      const [shell, earLeft, earRight] = showSpecial("helmet");
      shell.rotation.set(-0.42, 0, 0);
      shell.position.set(0, 0.02, -0.02);
      [earLeft, earRight].forEach((ear, index) => {
        ear.position.set((index ? 1 : -1) * 0.53, -0.04, -0.02);
        ear.rotation.set(0, 0, Math.PI / 2);
        ear.scale.set(0.16, 0.14, 0.16);
      });
    }
    if (archetypeId === "iron_tyrant") {
      const [hood] = showSpecial("hood");
      hood.rotation.set(-0.62, 0, 0);
      hood.position.set(0, 0.03, -0.05);
      special.tyrantPad.forEach((pad, index) => {
        const shoulder = at(`upperarm_${index ? "r" : "l"}`);
        pad.visible = true;
        pad.position.copy(shoulder).add(new THREE.Vector3(Math.sign(shoulder.x) * 0.04, 0.09, 0));
        pad.rotation.set(0, 0, -Math.sign(shoulder.x) * 0.45);
        pad.scale.set(0.17, 0.06, 0.16);
      });
    }
    if (archetypeId === "iron_tyrant" || (!villain && powers.has("magic"))) {
      // 雙手的屬性魔導（鐵面君王、魔導環共用）：顏色取身上最多的屬性（沒有屬性就是金色）
      const magicSpec = ["arms", "core", "head", "legs"].map(partId => element(partId)).find(item => item.id)?.spec;
      magicTone.color.set(magicSpec?.mid ?? "#ffb329");
      special.magic.forEach((ring, index) => {
        const { hand } = sides[index % 2];
        ring.visible = true;
        ring.position.copy(hand);
        ring.rotation.set(time * 2.4 + index, index > 1 ? Math.PI / 2 : 0, time * (index % 2 ? -3 : 3));
        ring.scale.setScalar((index > 1 ? 0.13 : 0.18) * fist);
      });
    }
    if (archetypeId === "rock_body") {
      // 肩膀、上背、上臂長滿岩塊（前臂那幾塊由「硬化」那段擺）
      special.boulder.forEach((rock, index) => {
        rock.visible = true;
        const side = index % 2 ? "r" : "l";
        const shoulder = at(`upperarm_${side}`), elbow = at(`lowerarm_${side}`);
        const step = Math.floor(index / 2);
        const spot = step < 2 ? shoulder.clone().lerp(elbow, 0.15 + 0.45 * step).add(new THREE.Vector3(Math.sign(shoulder.x) * 0.05, 0.06, 0))
          : at("spine_03").add(new THREE.Vector3((side === "l" ? -1 : 1) * (0.06 + 0.05 * (step - 2)), 0.05 - 0.09 * (step - 2), -0.13 * chest));
        rock.position.copy(spot);
        rock.rotation.set(index * 1.1, index * 0.6, index * 0.9);
        rock.scale.setScalar(0.1 - 0.008 * step);
      });
    }
    if (archetypeId === "spider_sense") {
      special.sense.forEach((line, index) => {
        const side = index < 3 ? -1 : 1, k = index % 3;
        const angle = 0.45 + k * 0.42;                       // 從耳朵上方往頭頂放射
        const jitter = 0.03 * Math.sin(time * 18 + index * 2);
        line.visible = true;
        line.position.set(side * Math.cos(angle) * (0.78 + jitter), Math.sin(angle) * (0.78 + jitter) - 0.02, 0.05);
        line.rotation.set(0, 0, side * (angle - Math.PI / 2) + (k % 2 ? 0.25 : -0.25));
        line.scale.set(0.035, 0.26, 0.035);
      });
    }
    if (powers.has("eyebeam")) {
      // 出招（舉手、出拳）時雙眼射出光束，平常只有眼睛發光（臉上畫的）
      const firing = pose === "raise" || pose === "cross" || pose === "reach";
      special.beam.forEach((mesh, index) => {
        const side = index < 2 ? -1 : 1, inner = index % 2 === 1;
        const length = 2.6 + 0.2 * Math.sin(time * 30 + index);
        mesh.visible = firing;
        mesh.rotation.set(Math.PI / 2, 0, 0);
        mesh.position.set(side * 0.25, -0.055, 0.47 + length / 2);
        const radius = inner ? 0.03 : 0.07 + 0.01 * Math.sin(time * 40);
        mesh.scale.set(radius, length, radius);
      });
    }

    // ── 能力零件第二批 ──
    if (!villain) {
      const showExtra = id => { extra[id].forEach(item => { item.visible = true; }); return extra[id]; };
      const back = at("spine_03"), hips = at("pelvis");
      if (powers.has("blade")) {
        // 雙刀：兩手各握一把，刀尖朝前上方；出招時往前劈
        const items = showExtra("blade");
        sides.forEach(({ hand, along, out }, index) => {
          const aim = new THREE.Vector3(out * 0.3, attacking ? 0.35 : 1, attacking ? 0.9 : 0.25).normalize();
          const edge = items[index * 2], guard = items[index * 2 + 1];
          stretch(edge, hand.clone().addScaledVector(aim, 0.06), hand.clone().addScaledVector(aim, 0.86), 0.03);
          edge.scale.set(0.05, edge.scale.y / 2, 0.012);
          guard.position.copy(hand).addScaledVector(aim, 0.07);
          guard.quaternion.copy(edge.quaternion);
          guard.scale.set(0.09, 0.022, 0.03);
        });
      }
      if (powers.has("bow")) {
        // 長弓：握在左手的一張弓＋弓弦，背後一個箭筒露出兩支箭
        const [arc, string, quiver, arrowA, arrowB] = showExtra("bow");
        const grip = sides[0].hand.clone().add(new THREE.Vector3(0, 0, 0.08));
        arc.position.copy(grip);
        arc.rotation.set(0, sides[0].out * 0.5, 0);
        arc.scale.setScalar(1.15);
        stretch(string, grip.clone().add(new THREE.Vector3(0, -0.5, 0)), grip.clone().add(new THREE.Vector3(0, 0.5, 0)), 0.006);
        const top = back.clone().add(new THREE.Vector3(0.2, 0.26, -0.17 * chest)), bottom = back.clone().add(new THREE.Vector3(-0.08, -0.2, -0.17 * chest));
        stretch(quiver, bottom, top, 0.06);
        [arrowA, arrowB].forEach((arrow, index) => {
          const tip = top.clone().add(new THREE.Vector3(0.06 + 0.05 * index, 0.2 - 0.03 * index, 0));
          stretch(arrow, top, tip, 0.012);
        });
      }
      if (powers.has("cannon")) {
        // 臂砲：右前臂整條變成砲管，砲口一顆會脹縮的光球
        const { elbow, hand, along } = sides[1];
        const [barrel, ring, muzzle] = showExtra("cannon");
        const mouth = hand.clone().addScaledVector(along, 0.16 * fist);
        stretch(barrel, elbow.clone().lerp(hand, 0.1), mouth, 0.14);
        stretch(ring, elbow.clone().lerp(hand, 0.2), elbow.clone().lerp(hand, 0.42), 0.15);
        muzzle.position.copy(mouth);
        muzzle.scale.setScalar((attacking ? 0.16 : 0.09) + 0.015 * Math.sin(time * 9));
      }
      if (powers.has("aura")) {
        // 鬥氣：一圈金色尖焰繞著身體往上竄（畫在身體後半圈，不擋臉）
        showExtra("aura").forEach((flame, index) => {
          const angle = Math.PI * (0.12 + 0.76 * index / 8) + Math.PI;        // 只排在背後那半圈
          const rise = (time * 0.9 + index * 0.37) % 1;
          flame.position.set(Math.cos(angle) * 0.66, 0.1 + rise * 0.6 + (index % 3) * 0.5, Math.sin(angle) * 0.3 - 0.05);
          flame.scale.set(0.2, (0.75 + 0.25 * (index % 2)) * (1 - 0.35 * rise) * (attacking ? 1.3 : 1), 0.03);
          flame.rotation.set(0, -angle + Math.PI / 2, 0);
        });
      }
      if (powers.has("wings")) {
        // 翅膀：背後一對，會拍
        const flap = 0.12 + 0.2 * Math.sin(time * (powers.has("hover") ? 7 : 3.2));
        showExtra("wings").forEach((wing, index) => {
          const side = index < 2 ? -1 : 1, ink = index % 2 === 0;
          wing.position.copy(back).add(new THREE.Vector3(side * 0.07, 0.04, -0.16 * chest - (ink ? 0.012 : 0)));
          wing.rotation.set(0, side * flap, side * 0.12);
          wing.scale.set(side * (ink ? 1.38 : 1.28), ink ? 1.38 : 1.28, 1);
          if (ink) wing.position.x -= side * 0.02;
        });
      }
      if (powers.has("speedster")) {
        // 閃電殘影：背後兩道往後拖的鋸齒閃電，一直抖
        const segments = showExtra("trail");
        [-1, 1].forEach((side, chain) => {
          let from = hips.clone().add(new THREE.Vector3(side * 0.34, 0.5 - 0.35 * chain, -0.05));
          for (let step = 0; step < 3; step++) {
            const kick = (step % 2 ? -1 : 1) * (0.13 + 0.05 * Math.sin(time * 23 + step + chain));
            const to = from.clone().add(new THREE.Vector3(side * (0.16 + Math.abs(kick) * 0.4), kick * 1.5, -0.2));
            stretch(segments[chain * 3 + step], from, to, 0.045 - 0.01 * step);
            from = to;
          }
        });
      }
      if (powers.has("psychic")) {
        // 念動力：頭上兩圈念波，身邊五塊碎石自己飄著轉
        showExtra("debris").forEach((rock, index) => {
          const angle = time * 0.9 + index * 1.26;
          rock.position.set(Math.cos(angle) * 0.72, 0.45 + 0.28 * index + 0.06 * Math.sin(time * 2 + index), Math.sin(angle) * 0.5 - 0.05);
          rock.rotation.set(time + index, time * 0.7, index);
          rock.scale.setScalar(0.05 + 0.012 * (index % 3));
        });
        showExtra("mind").forEach((ring, index) => {
          ring.position.set(0, 0.68 + 0.1 * index, 0);
          ring.rotation.set(0.12 * Math.sin(time * 2 + index), time * (index ? -2 : 2), 0);
          ring.scale.setScalar(0.5 - 0.16 * index + 0.03 * Math.sin(time * 5 + index));
        });
      }
      if (powers.has("spirit")) {
        // 守護靈：背後浮著一個半透明的分身（頭、倒三角身體、兩顆拳頭），出招時替你連打
        const [ghostHead, torso, fistLeft, fistRight, eyeLeft, eyeRight] = showExtra("spirit");
        const center = back.clone().add(new THREE.Vector3(0, 1.5 + 0.04 * Math.sin(time * 2.4), -0.3));
        ghostHead.position.copy(center).add(new THREE.Vector3(0, 0.3, 0));
        ghostHead.scale.setScalar(0.28);
        torso.position.copy(center).add(new THREE.Vector3(0, 0.02, 0));
        torso.rotation.set(Math.PI, 0, 0);
        torso.scale.set(0.5, 0.8, 0.26);
        [fistLeft, fistRight].forEach((ghostFist, index) => {
          const side = index ? 1 : -1;
          const rush = attacking ? 0.75 * Math.abs(Math.sin(time * 15 + index * 1.6)) : 0;
          ghostFist.position.copy(center).add(new THREE.Vector3(side * 0.68, -0.1, 0.25 + rush));
          ghostFist.scale.setScalar(0.2);
        });
        [eyeLeft, eyeRight].forEach((eye, index) => {
          eye.position.copy(ghostHead.position).add(new THREE.Vector3((index ? 1 : -1) * 0.1, 0.03, 0.26));
          eye.scale.set(0.06, 0.024, 0.01);
        });
      }
      if (powers.has("clones")) {
        // 分身：左右各一個半透明的剪影，跟著上下晃；出招時往前衝
        const items = showExtra("clones");
        const crown = at("Head");
        [-1, 1].forEach((side, index) => {
          const [ghostHead, body, legs] = items.slice(index * 3, index * 3 + 3);
          const shift = new THREE.Vector3(side * (0.85 + 0.05 * Math.sin(time * 5 + index)), 0, side * 0.45 + (attacking ? 0.4 : 0));   // 一前一後斜著站：正面（養成）和側面（戰鬥）都看得到
          const neck = back.clone().add(shift).add(new THREE.Vector3(0, 0.2, 0));
          ghostHead.position.copy(neck).add(new THREE.Vector3(0, 0.3, 0));
          ghostHead.scale.setScalar(0.3);
          stretch(body, neck, hips.clone().add(shift), 0.2);            // 倒過來放：肩寬、腰窄
          stretch(legs, hips.clone().add(shift), hips.clone().add(shift).setY(0.02), 0.13);
        });
      }
      if (powers.has("backarms")) {
        // 機械背臂：背後四條兩節機械臂，末端是夾爪，緩緩擺動
        const items = showExtra("backarms");
        for (let index = 0; index < 4; index++) {
          const side = index % 2 ? 1 : -1, upper = index < 2;
          const sway = 0.07 * Math.sin(time * 2.2 + index * 1.7);
          const base = back.clone().add(new THREE.Vector3(side * 0.08, upper ? 0.1 : -0.1, -0.15 * chest));
          const joint = base.clone().add(new THREE.Vector3(side * (0.62 + sway), upper ? 0.62 : 0.05, -0.2));
          const tip = joint.clone().add(new THREE.Vector3(side * 0.14, upper ? 0.05 + sway : -0.5, 0.5 + (attacking ? 0.25 : 0)));
          stretch(items[index * 3], base, joint, 0.048);
          stretch(items[index * 3 + 1], joint, tip, 0.042);
          const claw = items[index * 3 + 2];
          stretch(claw, tip, tip.clone().add(new THREE.Vector3(0, upper ? -0.04 : 0.02, 0.17)), 0.05);
        }
      }
    }

    bounds.makeEmpty();
    for (const name of ["Head", "hand_l", "hand_r", "foot_l", "foot_r", "pelvis"]) bounds.expandByPoint(bones[name].getWorldPosition(point));
    bounds.expandByObject(head);
    if (butt.visible) bounds.expandByObject(butt);
    bounds.expandByScalar(0.12 * Math.max(fist, foot));
    // 會超出身體的零件（守護靈、翅膀、鬥氣、背臂、念波）也算進外框，鏡頭才會退開，不會被裁掉
    for (const id of ["spirit", "wings", "aura", "backarms", "mind", "trail", "clones"]) for (const item of extra[id]) if (item.visible) bounds.expandByObject(item);
    bounds.min.y = Math.min(bounds.min.y, root.getWorldPosition(point).y);
  }

  play("idle");
  lastPose = "idle";
  update();
  return { root, update, bounds, bones, arms: [], sleeves: [], setSkeletonVisible() {}, getHandBounds(index, target) { return target.setFromCenterAndSize(bones[index ? "hand_r" : "hand_l"].getWorldPosition(point), new THREE.Vector3(0.3, 0.3, 0.3)); } };
}
