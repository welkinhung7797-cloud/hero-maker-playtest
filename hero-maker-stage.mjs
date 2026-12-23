import * as THREE from "three";
import { OrbitControls } from "./assets/vendor/three-r160/OrbitControls.js";
import { VILLAIN_PALETTES } from "./hero-maker-hero-cel.mjs";
import { preloadRig, createRigHero } from "./hero-maker-hero-rig.mjs";
import { createProp } from "./hero-maker-props.mjs";

await preloadRig();

function makeRenderer(viewport) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute("aria-hidden", "true");
  viewport.append(renderer.domElement);
  return renderer;
}

function light(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a8c8, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-3, 5, 6);
  scene.add(key);
}

function blobShadow(scene) {
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40),
    new THREE.MeshBasicMaterial({ color: 0x1b1420, transparent: true, opacity: 0.28, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  scene.add(shadow);
  return shadow;
}

function loop(draw) {
  let active = false, request = null, last = null, elapsed = 0;
  function frame(now) {
    request = null;
    if (!active || document.hidden) return;
    const dt = last === null ? 1 / 60 : Math.min((now - last) / 1000, 0.04);
    last = now;
    elapsed += dt;
    draw(elapsed, dt);
    schedule();
  }
  function schedule() {
    if (!active || document.hidden) {
      if (request !== null) cancelAnimationFrame(request);
      request = null;
      last = null;
    } else if (request === null) request = requestAnimationFrame(frame);
  }
  document.addEventListener("visibilitychange", schedule);
  return { setActive(next) { active = next; schedule(); }, get active() { return active; } };
}

export function mountHeroPreview(viewport, initialAppearance) {
  const renderer = makeRenderer(viewport);
  const scene = new THREE.Scene();
  light(scene);
  const hero = createRigHero();
  scene.add(hero.root);
  const shadow = blobShadow(scene);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.36, 0.16, 48),
    new THREE.MeshBasicMaterial({ color: 0xef3f3d }));
  pad.position.y = -0.085;
  const padInk = new THREE.Mesh(new THREE.CylinderGeometry(1.31, 1.42, 0.2, 48), new THREE.MeshBasicMaterial({ color: 0x1b1420, side: THREE.BackSide }));
  padInk.position.y = -0.085;
  scene.add(pad, padInk);

  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 40);
  camera.position.set(2.4, 2.0, 8);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.5, 0);
  controls.enableDamping = true;
  controls.enablePan = controls.enableZoom = false;
  controls.minPolarAngle = Math.PI * 0.36;
  controls.maxPolarAngle = Math.PI * 0.54;
  controls.update();

  const size = new THREE.Vector3();
  let parts = initialAppearance, baseline = false, pose = "idle", oncePose = null, onceUntil = 0;
  let width = 0, height = 0, viewHeight = 3.8, top = 2.9, spanWide = 2.2;

  const runner = loop((time, dt) => {
    const shown = baseline ? initialAppearance : parts;
    if (oncePose && time > onceUntil) oncePose = null;
    hero.update(shown, time, dt, oncePose ?? pose);
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) { width = w; height = h; renderer.setSize(w, h, false); }
    hero.bounds.getSize(size);
    top = THREE.MathUtils.damp(top, Math.max(2.5, hero.bounds.max.y), 6, dt);
    spanWide = THREE.MathUtils.damp(spanWide, Math.max(2.2, Math.hypot(size.x, size.z)), 6, dt);
    shadow.scale.set(Math.max(0.6, size.x * 0.5), Math.max(0.4, size.z * 0.42), 1);
    const aspect = w / h;
    const fit = Math.max((top + 0.3) * 1.04, (spanWide + 0.5) / aspect);
    viewHeight = THREE.MathUtils.damp(viewHeight, fit, 8, dt);
    const focusY = top * 0.5 - 0.06;
    camera.position.y += focusY - controls.target.y;
    controls.target.y = focusY;
    camera.top = viewHeight / 2; camera.bottom = -camera.top;
    camera.right = camera.top * aspect; camera.left = -camera.right;
    camera.updateProjectionMatrix();
    controls.update();
    renderer.render(scene, camera);
    onceUntil -= 0;
    runner.time = time;
  });

  return {
    setActive(next) { controls.enabled = next; width = 0; runner.setActive(next); },
    update(next) { parts = next; },
    setBaseline(enabled) { baseline = enabled; },
    setPose(next) { pose = next; },
    playOnce(next, seconds = 1) { oncePose = next; onceUntil = (runner.time ?? 0) + seconds; },
    bands() {
      if (!width || !height) return null;
      const bones = hero.bones, point = new THREE.Vector3();
      const at = (x, y, z) => { point.set(x, y, z).project(camera); return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 }; };
      const world = bone => bone.getWorldPosition(new THREE.Vector3());
      const neck = world(bones.neck_01), pelvis = world(bones.pelvis), chest = world(bones.spine_03);
      hero.bounds.getSize(size);
      const centre = at(pelvis.x, pelvis.y, pelvis.z);
      const unit = Math.abs(at(1, 0, 0).x - at(0, 0, 0).x) || 1 / (camera.right - camera.left);
      return {
        x: centre.x, top: at(0, hero.bounds.max.y, 0).y, neck: at(0, neck.y + (chest.y - neck.y) * 0.6, 0).y,
        rawNeck: at(0, neck.y, 0).y, chest: at(0, chest.y, 0).y, pelvis: centre.y,
        waist: at(0, pelvis.y + (chest.y - pelvis.y) * 0.35, 0).y, hip: at(0, pelvis.y * 0.68, 0).y, feet: at(0, 0, 0).y,
        perUnit: 1 / (camera.right - camera.left), wide: size.x, unit,
      };
    },
    setOrbit(enabled) { controls.autoRotate = enabled; },
    setStyle() {}, setHandOpen() {}, setSkeletonVisible() {}, setHandDetail() {},
    setAngle(angle) {
      const radius = Math.hypot(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
      camera.position.x = controls.target.x + (angle === "side" ? radius : angle === "front" ? 0 : radius * 0.29);
      camera.position.z = controls.target.z + (angle === "side" ? 0 : angle === "front" ? radius : radius * 0.957);
      controls.update();
    },
  };
}

const IMPACT_WORDS = ["POW!", "BAM!", "WHAM!", "轟！", "KA-POW!", "碰！"];

function impactSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: true, depthWrite: false, transparent: true }));
  sprite.visible = false;
  function draw(word, fill) {
    ctx.clearRect(0, 0, 512, 512);
    ctx.lineJoin = "miter";
    ctx.beginPath();
    for (let i = 0; i < 28; i++) {
      const radius = i % 2 ? 150 + (i * 37 % 40) : 236 - (i * 53 % 30);
      const angle = i / 28 * Math.PI * 2;
      ctx[i ? "lineTo" : "moveTo"](256 + Math.cos(angle) * radius, 256 + Math.sin(angle) * radius);
    }
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 14; ctx.strokeStyle = "#1b1420"; ctx.stroke();
    ctx.save();
    ctx.translate(256, 262); ctx.rotate(-0.14);
    ctx.font = `900 ${word.length > 5 ? 84 : 112}px Impact, "Arial Black", "Microsoft JhengHei", sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 16; ctx.strokeStyle = "#1b1420"; ctx.strokeText(word, 0, 0);
    ctx.fillStyle = "#ffffff"; ctx.fillText(word, 0, 0);
    ctx.restore();
    texture.needsUpdate = true;
  }
  return { sprite, draw };
}

export function mountBattleArena(viewport, heroAppearance) {
  const renderer = makeRenderer(viewport);
  const scene = new THREE.Scene();
  light(scene);
  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 60);
  camera.position.set(0, 0, 20);
  camera.lookAt(0, 0, 0);

  // 站位：英雄在左；怪人 1～3 隻往右排，隻數越多站得越開
  const HERO_HOME = [-2.1, -2.75, -3.05], FOE_HOME = [[2.1], [1.05, 3.05], [0.35, 1.95, 3.5]];
  function fighter(avatar, side) {
    scene.add(avatar.root);
    return { avatar, side, home: side * 2.1, size: 1, goal: null, parts: {}, shadow: blobShadow(scene), action: null, t: 0, pose: "idle", x: side * 2.1, ko: 0, state: "idle" };
  }
  const hero = fighter(createRigHero(), -1);
  hero.parts = heroAppearance;
  const enemies = [], enemyCache = new Map();
  let foes = [];                                               // 這一場站在台上的怪人
  // 同一個配色可能同時站兩隻，所以連第幾隻一起當鑰匙
  function enemyAt(slot, index, art, count, flip) {
    const key = art ? `${slot}:${art}:${count}` : `${slot}:${index}`;
    if (!enemyCache.has(key)) enemyCache.set(key, art ? createProp(art, { tall: count > 1 ? 2.1 : 2.75, wide: [3.3, 2.05, 1.6][count - 1], flip }) : createRigHero({ palette: VILLAIN_PALETTES[index] }));
    if (!enemies[slot]) enemies[slot] = fighter(enemyCache.get(key), 1);
    else { scene.remove(enemies[slot].avatar.root); enemies[slot].avatar = enemyCache.get(key); scene.add(enemies[slot].avatar.root); }
    return enemies[slot];
  }
  const unitOf = who => who === "hero" ? hero : foes[typeof who === "number" ? who : 0];
  const rival = unit => unit === hero ? (unit.goal?.state === "lose" ? null : unit.goal) ?? foes.find(foe => foe.state !== "lose") ?? foes[0] : hero;
  const impact = impactSprite();
  scene.add(impact.sprite);
  let impactTime = 9, shake = 0, wordIndex = 0, width = 0, height = 0, viewHalf = 3.4, listener = null;
  const size = new THREE.Vector3();

  function burst(target, fill) {
    impact.draw(IMPACT_WORDS[wordIndex++ % IMPACT_WORDS.length], fill);
    const waist = target.avatar.bones.spine_01.getWorldPosition(new THREE.Vector3());
    impact.sprite.position.set(target.x - target.side * 0.9, waist.y + 0.35, -2.5);
    impact.sprite.visible = true;
    impactTime = 0;
    shake = 1;
  }

  function animate(unit, other, time, dt) {
    let x = unit.home, pose = "idle", lean = 0, y = 0;
    if (unit.action) {
      unit.t += dt;
      const { type } = unit.action;
      if (type === "attack") {
        const reachX = other.home - other.side * 1.9;   // 停在一臂半之外：拳頭碰得到，兩個人的頭和身體不疊在一起
        const go = unit.t < 0.13 ? unit.t / 0.13 : unit.t < 0.36 ? 1 : Math.max(0, 1 - (unit.t - 0.36) / 0.2);
        x = THREE.MathUtils.lerp(unit.home, reachX, go * go * (3 - 2 * go));
        y = Math.sin(Math.min(unit.t / 0.36, 1) * Math.PI) * 0.25;
        pose = unit.t < 0.42 ? unit.action.pose : "idle";
        if (!unit.action.landed && unit.t >= 0.13) {
          unit.action.landed = true;
          if (unit.action.hits) {
            other.action = { type: "hit" };
            other.t = 0;
            burst(other, unit.side === -1 ? "#ffd52e" : "#ff5a4a");
          }
          listener?.(unit.action.hits ? "hit" : "miss", other === hero ? "hero" : "enemy");
        }
        if (unit.t > 0.58) unit.action = null;
      } else if (type === "hit") {
        const k = Math.max(0, 1 - unit.t / 0.4);
        x = unit.home + unit.side * 0.45 * Math.sin(k * Math.PI);
        lean = unit.side * 0.2 * k;
        pose = "hurt";
        if (unit.t > 0.4) unit.action = null;
      } else if (type === "flurry") {                          // 衝過去站定連打，打完才退回來
        const { hold } = unit.action, reachX = other.home - other.side * 1.75;
        const go = unit.t < 0.1 ? unit.t / 0.1 : unit.t < hold ? 1 : Math.max(0, 1 - (unit.t - hold) / 0.18);
        x = THREE.MathUtils.lerp(unit.home, reachX, go * go * (3 - 2 * go));
        const beat = Math.floor(unit.t / 0.17);
        pose = unit.t < hold ? (beat % 2 ? "raise" : "cross") : "idle";
        if (unit.t > hold + 0.2) unit.action = null;
      } else if (type === "cast") {
        y = Math.sin(Math.min(unit.t / 0.32, 1) * Math.PI) * 0.16;
        pose = unit.t < 0.36 ? unit.action.pose : "idle";
        if (unit.t > 0.4) unit.action = null;
      } else if (type === "dodge") {
        const k = Math.sin(Math.min(unit.t / 0.4, 1) * Math.PI);
        x = unit.home + unit.side * 0.7 * k;
        y = 0.35 * k;
        if (unit.t > 0.4) unit.action = null;
      }
    }
    if (unit.state === "win") pose = "victory";
    if (unit.state === "lose") pose = "ko";
    unit.x = x;
    const root = unit.avatar.root;
    root.position.set(x, y, unit.side * -0.2 - (unit.depth ?? 0));
    root.scale.setScalar(unit.size);
    root.rotation.set(0, unit.avatar.flat ? 0 : -unit.side * 0.95, unit.avatar.flat ? 0 : lean);
    unit.avatar.tint?.(unit.frozen ? "#8fd2ff" : "#ffffff");
    if (unit.frozen) {                                         // 結凍：動作停在這一格，只剩發抖
      root.position.x += Math.sin(time * 70) * 0.012;
      unit.avatar.update(unit.parts, unit.frozen, 0, "hurt");
    } else unit.avatar.update(unit.parts, time + (unit.side > 0 ? 1.7 + (unit.depth ?? 0) * 5 : 0), dt, pose);
    if (unit.fade > 0) {                                       // 旁邊還有別隻：倒下後縮掉，讓出位置
      unit.fade -= dt * 1.5;
      const left = Math.max(0, Math.min(1, unit.fade * 2));
      root.scale.setScalar(Math.max(.001, unit.size * left));
      if (unit.fade <= 0) root.visible = unit.shadow.visible = false;
    }
    unit.avatar.bounds.getSize(size);
    unit.shadow.position.x = x;
    unit.shadow.scale.set(Math.max(0.7 * unit.size, size.x * 0.45), unit.avatar.flat ? 0.2 : 0.42, 1);
  }

  const runner = loop((time, dt) => {
    if (foes.length) animate(hero, rival(hero), time, dt);
    for (const foe of foes) animate(foe, hero, time, dt);
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) { width = w; height = h; renderer.setSize(w, h, false); }
    const aspect = w / h;
    const tall = Math.max(hero.avatar.bounds.max.y + (hero.parts.physique?.stage === 3 ? .4 : 0), ...foes.map(foe => foe.avatar.bounds.max.y * foe.size + (foes.length > 1 ? .5 : 0)), 2.6) + 0.6;
    viewHalf = THREE.MathUtils.damp(viewHalf, Math.max(tall / 2, 4.4 / aspect), 6, dt);
    impactTime += dt;
    shake *= Math.exp(-dt * 14);
    if (impact.sprite.visible) {
      const pop = Math.min(impactTime / 0.07, 1);
      impact.sprite.scale.setScalar(viewHalf * 0.78 * (0.5 + 0.5 * pop));
      impact.sprite.material.rotation = Math.sin(impactTime * 40) * 0.05;
      if (impactTime > 0.34) impact.sprite.visible = false;
    }
    camera.top = viewHalf * 2.24 - 1.45; camera.bottom = -1.45;
    camera.right = viewHalf * aspect; camera.left = -camera.right;
    camera.position.x = Math.sin(time * 90) * shake * 0.12;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  });

  return {
    setActive(next) { width = 0; runner.setActive(next); },
    ready: () => width > 0 && foes.length > 0,
    update(next) { hero.parts = next; },
    // list：[{ parts, palette, size }]，照順序從左排到右
    setEnemies(list) {
      hero.home = HERO_HOME[list.length - 1]; hero.goal = null;
      foes = list.map(({ parts, palette = 0, size: scale = 1, art, flip }, slot) => {
        const foe = enemyAt(slot, palette % VILLAIN_PALETTES.length, art, list.length, flip);
        Object.assign(foe, { parts, size: scale, home: FOE_HOME[list.length - 1][slot], depth: list.length > 1 ? slot % 2 * 0.8 : 0, action: null, state: "idle", frozen: 0, fade: 0 });
        foe.avatar.root.visible = true;
        foe.avatar.update(parts, 0, 0, "idle");
        return foe;
      });
      enemies.forEach((foe, slot) => { foe.avatar.root.visible = foe.shadow.visible = slot < list.length; });
    },
    aim(index) { hero.goal = foes[index] ?? null; },
    flurry(who, hold = 0.3) {
      const unit = unitOf(who);
      if (!unit) return;
      if (unit.action?.type === "flurry") { unit.action.hold = Math.max(unit.action.hold, Math.min(unit.t, unit.action.hold) + hold); return; }
      unit.action = { type: "flurry", hold }; unit.t = 0;
    },
    cast(who, pose = "victory") { const unit = unitOf(who); if (unit && unit.action?.type !== "flurry") { unit.action = { type: "cast", pose }; unit.t = 0; } },
    hurt(who, power = 1) {
      const unit = unitOf(who);
      if (!unit) return;
      if (unit.action?.type !== "flurry" && unit.state !== "lose") { unit.action = { type: "hit" }; unit.t = 0; }
      shake = Math.min(2.4, shake + power);
    },
    freeze(who, on) { const unit = unitOf(who); if (unit) { unit.frozen = on ? 3 : 0; unit.action = null; } },
    down(who, stay = false) { const unit = unitOf(who); if (unit) { unit.state = "lose"; unit.action = null; unit.frozen = 0; unit.fade = stay ? 0 : 1; } },
    finish(victory) { hero.state = victory ? "win" : "lose"; for (const foe of foes) if (foe.state !== "lose") foe.state = victory ? "lose" : "win"; },
    reset() { hero.state = "idle"; hero.action = null; for (const foe of foes) Object.assign(foe, { state: "idle", action: null, frozen: 0 }); },
    onImpact(handler) { listener = handler; },
    screenPoint(who) {
      const unit = unitOf(who);
      const head = unit.avatar.bones.Head.getWorldPosition(new THREE.Vector3());
      const chest = unit.avatar.bones.spine_03.getWorldPosition(new THREE.Vector3());
      const point = head.setY(head.y + (head.y - chest.y) * 2.1).project(camera);
      return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
    },
    // 舉起來的那隻手掌：光砲從這裡射出去
    palmPoint(who) {
      const { bones } = unitOf(who).avatar, spots = ["hand_l", "hand_r"].map(name => bones[name].getWorldPosition(new THREE.Vector3())), at = spots[0].y > spots[1].y ? spots[0] : spots[1];
      const point = at.project(camera); return [(point.x + 1) / 2, (1 - point.y) / 2];
    },
    // 身體中間和腳底的位置（站在原位時）：打擊從中間炸開，火和冰從腳底長
    bodyPoint(who) {
      const unit = unitOf(who);
      const waist = unit.avatar.bones.spine_01.getWorldPosition(new THREE.Vector3());
      const at = y => { const point = new THREE.Vector3(unit.home, y, 0).project(camera); return [(point.x + 1) / 2, (1 - point.y) / 2]; };
      return { waist: at(unit.state === "lose" ? 1 : waist.y + 0.25), feet: at(0), top: at(unit.state === "lose" ? 2 : unit.avatar.bounds.max.y * unit.size) };
    },
    setPose() {}, setBaseline() {}, setAngle() {},
  };
}
