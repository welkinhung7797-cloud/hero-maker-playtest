import * as THREE from "three";
import { OrbitControls } from "./assets/vendor/three-r160/OrbitControls.js";
import { VILLAIN_PALETTES } from "./hero-maker-hero-cel.mjs";
import { preloadRig, createRigHero } from "./hero-maker-hero-rig.mjs";
import { createMotion, FIDGETS } from "./hero-maker-motion.mjs";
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

// ── 動作的配角：刀光、煙塵 ──
const stripes = new Map();
function trailSkin(kind) {                                          // 爪子是好幾道、拳頭是一整片
  if (stripes.has(kind)) return stripes.get(kind);
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"); canvas.width = 8; canvas.height = 128;
  const bar = (y, h, core, edge) => { ctx.fillStyle = "#17121f"; ctx.fillRect(0, y, 8, h); ctx.fillStyle = edge; ctx.fillRect(0, y + 3, 8, h - 6); ctx.fillStyle = core; ctx.fillRect(0, y + h * .5, 8, h * .5 - 4); };
  if (kind === "claw3") [[4, 34], [47, 34], [90, 34]].forEach(([y, h]) => bar(y, h, "#ffffff", "#ff3b30"));
  else if (kind === "claw2") [[6, 30], [49, 30], [92, 30]].forEach(([y, h]) => bar(y, h, "#ffffff", "#9fd4ff"));
  else if (kind === "claw1") [[10, 16], [38, 16], [66, 16], [94, 16]].forEach(([y, h]) => bar(y, h, "#ffffff", "#ffcf1f"));
  else { const g = ctx.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.35, "rgba(255,255,255,.75)"); g.addColorStop(1, "rgba(255,207,31,.95)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 128); }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; stripes.set(kind, map); return map;
}
const TRAIL = 30;
function createTrail(scene) {
  const geometry = new THREE.BufferGeometry(), position = new Float32Array(TRAIL * 6), uv = new Float32Array(TRAIL * 4), index = [];
  for (let i = 0; i < TRAIL - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3)); geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; scene.add(mesh);
  const points = [], LIFE = .13, core = new THREE.Vector3();
  return {
    add(base, end, dt) {                                             // 手沒在動就不留痕跡，越快刀光越寬
      const old = points.at(-1); if (old?.cut) points.length = 0;
      const speed = old && !old.cut ? old.end.distanceTo(end) / Math.max(1e-3, dt) : 0; points.push({ base, end, age: 0, wide: Math.min(1, Math.max(0, speed - 3) / 9) }); if (points.length > TRAIL) points.shift();
    },
    cut() { for (const p of points) p.age = Math.max(p.age, LIFE * .55); if (points.length) points.at(-1).cut = true; },
    clear() { points.length = 0; mesh.visible = false; },
    update(dt, kind) {
      for (const p of points) p.age += dt;
      while (points.length && points[0].age > LIFE) points.shift();
      mesh.visible = points.length > 2 && points.some(p => p.wide > .15); if (!mesh.visible) return;
      const map = trailSkin(kind); if (mesh.material.map !== map) { mesh.material.map = map; mesh.material.needsUpdate = true; }
      for (let i = 0; i < TRAIL; i++) {                               // 越舊越細，往爪尖收
        const p = points[Math.min(i, points.length - 1)], left = Math.max(0, 1 - p.age / LIFE), tail = Math.min(1, i / Math.max(1, points.length * .4)); core.copy(p.end).lerp(p.base, left * tail * p.wide);
        p.end.toArray(position, i * 6); core.toArray(position, i * 6 + 3); uv.set([i / TRAIL, 0, i / TRAIL, 1], i * 4);
      }
      geometry.attributes.position.needsUpdate = geometry.attributes.uv.needsUpdate = true;
    },
  };
}
let puffSkin = null;
function createPuffs(scene, count = 14) {
  if (!puffSkin) {
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"); canvas.width = canvas.height = 128;
    const blobs = [[46, 74, 30], [80, 78, 28], [64, 50, 28]]; ctx.fillStyle = "#17121f"; for (const [x, y, r] of blobs) { ctx.beginPath(); ctx.arc(x, y, r + 7, 0, 7); ctx.fill(); }
    ctx.fillStyle = "#fffaf0"; for (const [x, y, r] of blobs) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); } ctx.fillStyle = "#e2d8c8"; for (const [x, y, r] of blobs.slice(0, 2)) { ctx.beginPath(); ctx.arc(x, y + r * .45, r * .55, 0, Math.PI); ctx.fill(); }
    puffSkin = new THREE.CanvasTexture(canvas); puffSkin.colorSpace = THREE.SRGBColorSpace;
  }
  const list = Array.from({ length: count }, () => { const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffSkin, transparent: true, depthWrite: false })); sprite.visible = false; sprite.renderOrder = 5; scene.add(sprite); return { sprite, age: 9, life: 1, vx: 0, vy: 0, size: 1 }; });
  let next = 0;
  return {
    burst(x, y, z, n = 5, size = .5, power = 1) { for (let i = 0; i < n; i++) { const p = list[next++ % count], side = n === 1 ? -1 : i / (n - 1) * 2 - 1; Object.assign(p, { age: 0, life: .3 + Math.random() * .16, vx: side * (1.5 + Math.random()) * power, vy: (.35 + Math.random() * .5) * power, size: size * (.7 + Math.random() * .6) }); p.sprite.position.set(x + side * .16, y + size * .3, z + .6); p.sprite.material.rotation = Math.random() * 6; p.sprite.visible = true; } },
    update(dt) { for (const p of list) { if (!p.sprite.visible) continue; p.age += dt; const k = p.age / p.life; if (k >= 1) { p.sprite.visible = false; continue; } p.vx *= Math.exp(-dt * 6); p.sprite.position.x += p.vx * dt; p.sprite.position.y += p.vy * dt; p.sprite.scale.setScalar(p.size * (.5 + .8 * Math.sqrt(k)) * (k > .55 ? (1 - k) / .45 : 1)); } },
  };
}
const VOICE = { fork: "fork", claw: "claw", rend: "rend", palm: "beam", core: "core", shell: "shell", regrow: "heal" };
const kindOf = physique => physique?.form === "claw" || physique?.form === "mech" ? physique.stage ? physique.form + Math.min(3, physique.stage) : "none" : physique?.form === "none" ? "none" : null;
// 會自己動的英雄：身體＋動作＋刀光＋煙塵＋聲音
function createActor(scene, { sound = null, cheat = 0, pan = 0, beam = false, seed = 0, roof = 9 } = {}) {
  const avatar = createRigHero(), trails = { L: createTrail(scene), R: createTrail(scene) }, puffs = createPuffs(scene); let was = "", kind = null;
  scene.add(avatar.root);
  const motion = createMotion({ seed, sound(name, gain, quiet) {
    const { x, z } = avatar.root.position, floor = avatar.root.position.y;
    if (name === "land") puffs.burst(x, floor, z, 7, .62, 1.5); else if (name === "stomp") puffs.burst(x, floor, z, 5, .5, 1.1); else if (name === "step" || name === "paw") puffs.burst(x, floor, z, 1, .3, .7);
    sound?.(name, { gain: gain * (quiet ? .5 : 1), pan });
  } });
  const actor = {
    avatar, motion, puffs, get kind() { return kind; },
    clear() { trails.L.clear(); trails.R.clear(); },
    update(parts, time, dt, pose, extra) {
      kind = kindOf(parts?.physique);
      if (!kind) { avatar.update(parts, time, dt, pose, extra); return null; }
      motion.become(kind);
      const steps = motion.trail || motion.name === "ready" ? Math.min(9, Math.max(2, Math.ceil(dt * 260))) : 1; let view = motion.pose;
      for (let i = 0; i < steps; i++) {
        view = motion.step(dt / steps); const now = motion.trail;
        if (now && dt > 0) { avatar.root.updateWorldMatrix(true, false); for (const tip of avatar.tips(view)) if (now.includes(tip.side)) trails[tip.side].add(tip.base.applyMatrix4(avatar.root.matrixWorld), tip.end.applyMatrix4(avatar.root.matrixWorld), dt / steps); }
        if (was && was !== now) for (const side of was) if (!now.includes(side)) trails[side].cut(); was = now;
      }
      if (view.fly > roof && motion.name !== "enter") view = { ...view, fly: roof + (view.fly - roof) * .3 };   // 戰鬥畫面上緣有字，飛太高頭會被切掉
      avatar.update(parts, time, dt, "idle", { motion: view, mood: motion.mood, cheat, beam, ...extra });
      return view;
    },
    after(dt) { trails.L.update(dt, kind ?? "none"); trails.R.update(dt, kind ?? "none"); puffs.update(dt); },
  };
  return actor;
}

export function mountHeroPreview(viewport, initialAppearance, { sound = null } = {}) {
  const renderer = makeRenderer(viewport);
  const scene = new THREE.Scene();
  light(scene);
  const actor = createActor(scene, { sound, beam: true }), hero = actor.avatar, { motion } = actor;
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
    const move = actor.update(shown, time, dt, oncePose ?? pose);
    hero.root.position.x = move ? move.go * .8 : 0; actor.after(dt);
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) { width = w; height = h; renderer.setSize(w, h, false); }
    hero.bounds.getSize(size);
    top = THREE.MathUtils.damp(top, Math.max(2.5, hero.bounds.max.y), 6, dt);
    spanWide = THREE.MathUtils.damp(spanWide, Math.max(2.2, Math.hypot(size.x, size.z)), 6, dt);
    shadow.scale.set(Math.max(0.6, size.x * 0.5), Math.max(0.4, size.z * 0.42), 1);
    const aspect = w / h;
    const fit = Math.max((top + 0.3) * 1.04, (Math.min(3.4, spanWide) + 0.5) / aspect);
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

  let fooled = 0;
  const view = {
    setActive(next) { controls.enabled = next; width = 0; runner.setActive(next); },
    update(next) { parts = next; },
    setBaseline(enabled) { baseline = enabled; },
    setPose(next) { pose = next; },
    playOnce(next, seconds = 1) { oncePose = next; onceUntil = (runner.time ?? 0) + seconds; if (actor.kind) view.act({ victory: "power", cross: "strike", raise: "cast", reach: "strike" }[next] ?? next); },
    // 演一招；回傳要演多久（秒）
    act(name) {
      if (!actor.kind) return 0;
      if (name === "strike") { motion.play("ready"); setTimeout(() => motion.strike(), 180); return .8; }
      return motion.play(name, { onStrike: () => sound?.(VOICE[name] ?? "punch", {}) });
    },
    // 平常的小動作，點一下英雄也會做
    fool() { const list = FIDGETS[actor.kind]; return list ? motion.play(list[fooled++ % list.length]) : 0; },
    get kind() { return actor.kind; }, get busy() { return motion.busy; },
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
  return view;
}

export function mountBattleArena(viewport, heroAppearance, { sound = null, room = .6 } = {}) {
  const renderer = makeRenderer(viewport);
  const scene = new THREE.Scene();
  light(scene);
  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 60);
  camera.position.set(0, 0, 20);
  camera.lookAt(0, 0, 0);

  // 站位：英雄在左；怪人 1～3 隻往右排，隻數越多站得越開
  const HERO_HOME = [-2.1, -2.75, -3.05], FOE_HOME = [[2.1], [1.05, 3.05], [0.35, 1.95, 3.5]];
  const actor = createActor(scene, { roof: .36, sound, cheat: 24, pan: -.28 }), { motion } = actor;
  function fighter(avatar, side) {
    scene.add(avatar.root);
    return { avatar, side, home: side * 2.1, size: 1, goal: null, parts: {}, shadow: blobShadow(scene), x: side * 2.1, state: "idle", clip: null, until: 0, near: 0, hold: 0, dash: 0, ready: 0, beat: 0, push: spring(330, 21), tip: spring(380, 20), squash: spring(620, 20) };
  }
  // 彈簧：被打、落地都是「推一下，自己彈回來」
  function spring(k, c) { return { x: 0, v: 0, step(dt) { for (let i = 0; i < 2; i++) { const h = dt / 2; this.v += (-k * this.x - c * this.v) * h; this.x += this.v * h; } return this.x; }, clear() { this.x = this.v = 0; } }; }
  const hero = fighter(actor.avatar, -1);
  hero.parts = heroAppearance; hero.motion = motion;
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
  let reach = 2.3, shake = 0, stop = 0, width = 0, height = 0, viewHalf = 3.4, zoom = 0;
  const size = new THREE.Vector3();
  const toy = unit => unit === hero && Boolean(actor.kind), say = (unit, clip, seconds) => { unit.clip = clip; unit.until = seconds; };

  function animate(unit, other, time, dt) {
    unit.hold -= dt; unit.until -= dt; unit.dash -= dt;
    const staying = unit.hold > 0 && unit.dash <= 0 && unit.state === "idle", rate = staying ? 34 : 9;
    unit.near += ((staying ? 1 : 0) - unit.near) * (1 - Math.exp(-dt * rate));
    const away = other.home - other.side * (toy(unit) ? 1.62 : 1.75), move = toy(unit) ? motion.pose.go : 0, back = !staying && unit.near > .03 ? Math.sin(Math.PI * Math.min(1, unit.near)) * .26 : 0;   // 打完往後跳回來
    if (unit.ready > 0) unit.ready = Math.max(0, unit.ready - dt);
    const wind = unit.ready > 0 && !unit.motion ? Math.sin(Math.min(1, (1 - unit.ready / unit.wound) * 1.6) * Math.PI / 2) : 0;  // 怪人出手前先往後縮
    const x = THREE.MathUtils.lerp(unit.home, away, unit.near) + (away - unit.home) * move + unit.side * (unit.push.step(dt) + wind * .42), y = back + (unit.state === "lose" && unit.fly > 0 ? (unit.fly -= dt, Math.sin(Math.max(0, unit.fly) / .45 * Math.PI) * .7) : 0);
    const lean = -unit.side * (unit.tip.step(dt) + wind * .2 - (staying && !unit.motion ? .16 : 0)), press = unit.squash.step(dt) - wind * .1, pose = unit.state === "win" ? "victory" : unit.state === "lose" ? "ko" : unit.until > 0 ? unit.clip : "idle";
    unit.x = x;
    const root = unit.avatar.root;
    root.position.set(x, y, unit.side * -0.2 - (unit.depth ?? 0));
    root.scale.set(unit.size * (1 - press * .55), unit.size * (1 + press), unit.size * (1 - press * .55));
    root.rotation.set(0, unit.avatar.flat ? 0 : -unit.side * (unit !== hero && unit.parts?.physique?.cast ? .62 : .95), lean * (unit.avatar.flat ? 1 : .8));
    unit.avatar.tint?.(unit.frozen ? "#8fd2ff" : "#ffffff");
    if (unit.frozen) {                                         // 結凍：動作停在這一格，只剩發抖
      root.position.x += Math.sin(time * 70) * 0.012;
      unit.avatar.update(unit.parts, unit.frozen, 0, "hurt");
    } else if (unit === hero) actor.update(unit.parts, time, dt, pose);
    else unit.avatar.update(unit.parts, time + 1.7 + (unit.depth ?? 0) * 5, dt, pose);
    if (unit.fade > 0) {                                       // 旁邊還有別隻：倒下後縮掉，讓出位置
      unit.fade -= dt * 1.5;
      const left = Math.max(0, Math.min(1, unit.fade * 2));
      root.scale.setScalar(Math.max(.001, unit.size * left));
      if (unit.fade <= 0) root.visible = unit.shadow.visible = false;
    }
    unit.avatar.bounds.getSize(size);
    unit.shadow.position.x = x;
    const high = 1 / (1 + Math.max(0, toy(unit) ? motion.pose.fly : y) * .5);
    unit.shadow.scale.set(Math.min(1.5, Math.max(0.7 * unit.size, size.x * 0.4)) * high, (unit.avatar.flat ? 0.2 : 0.42) * high, 1);
  }

  const runner = loop((time, real) => {
    stop -= real; const dt = stop > 0 ? real * .05 : real;       // 打到的瞬間停一下，力道才出得來
    if (foes.length) animate(hero, rival(hero), time, dt);
    for (const foe of foes) animate(foe, hero, time, dt);
    if (toy(hero) && !motion.busy && hero.near < .05) reach += (hero.avatar.bounds.max.y + (hero.parts.physique.stage === 3 ? .4 : 0) - reach) * Math.min(1, real * 3);   // 鏡頭看站著的身高，跳起來不會跟著晃
    actor.after(real); zoom *= Math.exp(-real * 9);
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) { width = w; height = h; renderer.setSize(w, h, false); }
    const aspect = w / h;
    const tall = Math.max(toy(hero) ? reach : hero.avatar.bounds.max.y, ...foes.map(foe => foe.avatar.bounds.max.y * foe.size + (foes.length > 1 ? .5 : 0)), 2.6) + room;
    viewHalf = THREE.MathUtils.damp(viewHalf, Math.max(tall / 2, 4.4 / aspect), 6, dt);
    shake *= Math.exp(-real * 13);
    camera.top = viewHalf * 2.24 - 1.45; camera.bottom = -1.45;
    camera.right = viewHalf * aspect; camera.left = -camera.right;
    camera.position.x = Math.sin(time * 90) * shake * 0.1; camera.position.y = Math.cos(time * 77) * shake * .06; camera.zoom = 1 + zoom;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  });

  let fooled = 0;
  return {
    setActive(next) { width = 0; runner.setActive(next); },
    ready: () => width > 0 && foes.length > 0,
    update(next) { hero.parts = next; },
    // list：[{ parts, palette, size }]，照順序從左排到右
    setEnemies(list) {
      hero.home = HERO_HOME[list.length - 1]; hero.goal = null;
      foes = list.map(({ parts, palette = 0, size: scale = 1, art, flip }, slot) => {
        const foe = enemyAt(slot, parts?.physique?.cast ? null : palette % VILLAIN_PALETTES.length, art, list.length, flip);
        Object.assign(foe, { parts, size: scale, home: FOE_HOME[list.length - 1][slot], depth: list.length > 1 ? slot % 2 * 0.8 : 0, state: "idle", frozen: 0, fade: 0, near: 0, hold: 0, fly: 0 });
        foe.avatar.root.visible = true;
        foe.avatar.update(parts, 0, 0, "idle");
        return foe;
      });
      enemies.forEach((foe, slot) => { foe.avatar.root.visible = foe.shadow.visible = slot < list.length; });
    },
    aim(index) { hero.goal = foes[index] ?? null; },
    // 蓄力：先縮再衝（出牌的瞬間呼叫，隔一下才打到）
    windup(who, seconds = .19) {
      const unit = unitOf(who); if (!unit || unit.state !== "idle" || unit.frozen) return;
      if (toy(unit)) { motion.play("ready"); if (!motion.far) { unit.dash = Math.max(.06, seconds - .1); unit.hold = seconds + .3; if (unit.near < .4) actor.puffs.burst(unit.x - .3, 0, 0, 3, .42, .9); } }
      else { unit.ready = unit.wound = seconds; unit.dash = seconds * .8; unit.hold = seconds + .24; }
    },
    // 打一下：連續呼叫就會左右手輪流打
    strike(who, power = .5) {
      const unit = unitOf(who); if (!unit || unit.state !== "idle" || unit.frozen) return;
      unit.dash = unit.ready = 0;
      if (toy(unit)) { motion.strike(); if (!motion.far) { unit.hold = .3; unit.near = Math.max(unit.near, .86); } }
      else { unit.hold = .26; unit.near = Math.max(unit.near, .7); say(unit, unit.beat++ % 2 ? "raise" : "cross", .24); unit.squash.v += 1.2; }
    },
    // 其他動作：guard cast power eat enter nod…
    act(who, name, options) {
      const unit = unitOf(who); if (!unit || unit.state !== "idle" || unit.frozen) return 0;
      if (toy(unit)) { if (motion.busy && ["guard", "eat"].includes(name) && motion.name !== "ready" && motion.time < .2) return 0; return motion.play(name, options); }
      if (name === "guard") { unit.squash.v -= 2.4; return .3; }
      say(unit, name === "power" ? "victory" : name === "enter" || name === "nod" ? "idle" : "raise", .42); unit.squash.v += 2.2; return .42;
    },
    // 示範一招：每打到一下就叫一次 onStrike
    perform(name, onStrike) { hero.near = 0; hero.hold = 0; return motion.play(name, { onStrike }); },
    hurt(who, power = 1, blocked = false) {
      const unit = unitOf(who);
      if (!unit) return;
      shake = Math.min(2.2, shake + power * .8); stop = Math.max(stop, Math.min(.11, .018 + power * .045)); zoom = Math.max(zoom, Math.min(.05, power * .02));
      if (unit.state === "lose") return;
      const kick = blocked ? .35 : 1;
      unit.push.v += (1.6 + power * 2.2) * kick; unit.tip.v += (1.2 + power * 2) * kick; unit.squash.v -= (1.1 + power * 1.7) * kick;
      if (toy(unit)) { if (blocked) motion.play("guard"); else if (motion.name !== "strike" && motion.name !== "ready") motion.play("hurt"); }
      else if (!blocked) say(unit, "hurt", .34);
    },
    freeze(who, on) { const unit = unitOf(who); if (unit) { unit.frozen = on ? 3 : 0; unit.hold = 0; } },
    down(who, stay = false) { const unit = unitOf(who); if (unit) { unit.state = "lose"; unit.hold = 0; unit.frozen = 0; unit.fade = stay ? 0 : 1; unit.fly = .45; unit.push.v += 5; if (toy(unit)) motion.play("ko"); } },
    finish(victory) {
      hero.state = victory ? "win" : "lose"; stop = Math.max(stop, .16); zoom = .07;
      if (actor.kind) { if (victory) setTimeout(() => { if (hero.state === "win") motion.play("win"); }, 260); else motion.play("ko"); }
      for (const foe of foes) if (foe.state !== "lose") { foe.state = victory ? "lose" : "win"; if (victory) { foe.fly = .45; foe.push.v += 7; } }
    },
    reset() { motion.stop(); motion.breakCombo(); actor.clear(); for (const unit of [hero, ...foes]) { Object.assign(unit, { state: "idle", frozen: 0, near: 0, hold: 0, ready: 0, until: 0, fly: 0 }); unit.push.clear(); unit.tip.clear(); unit.squash.clear(); } },
    // 點英雄：做一個自己的小動作
    fool() { if (!actor.kind || motion.busy || hero.state !== "idle") return false; const list = FIDGETS[actor.kind]; motion.play(list[fooled++ % list.length]); return true; },
    kind: () => actor.kind, far: () => Boolean(actor.kind) && motion.far,
    screenPoint(who) {
      const unit = unitOf(who);
      const head = unit.avatar.bones.Head.getWorldPosition(new THREE.Vector3());
      const chest = unit.avatar.bones.spine_03.getWorldPosition(new THREE.Vector3());
      const point = head.setY(head.y + (head.y - chest.y) * 2.1).project(camera);
      return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
    },
    // 舉起來的那隻手掌：光砲從這裡射出去
    palmPoint(who) {
      const { bones } = unitOf(who).avatar, spots = ["hand_l", "hand_r"].map(name => bones[name].getWorldPosition(new THREE.Vector3())), chest = who === "hero" && actor.kind && motion.pose.fC > .5, at = chest ? bones.spine_03.getWorldPosition(new THREE.Vector3()) : who === "hero" && actor.kind ? spots[motion.pose.fL > motion.pose.fR ? 0 : 1] : spots[0].y > spots[1].y ? spots[0] : spots[1];
      const point = at.project(camera); return [(point.x + 1) / 2, (1 - point.y) / 2];
    },
    // 身體中間和腳底的位置（站在原位時）：打擊從中間炸開，火和冰從腳底長
    bodyPoint(who) {
      const unit = unitOf(who);
      const waist = toy(unit) ? new THREE.Vector3(0, reach * .3, 0) : unit.avatar.bones.spine_01.getWorldPosition(new THREE.Vector3());
      const at = y => { const point = new THREE.Vector3(unit.home, y, 0).project(camera); return [(point.x + 1) / 2, (1 - point.y) / 2]; };
      const now = new THREE.Vector3(unit.x ?? unit.home, 0, 0).project(camera); return { now: (now.x + 1) / 2, waist: at(unit.state === "lose" ? 1 : waist.y + 0.25), feet: at(0), top: at(unit.state === "lose" ? 2 : (toy(unit) ? reach - .1 : unit.avatar.bounds.max.y) * unit.size) };
    },
    setPose() {}, setBaseline() {}, setAngle() {},
  };
}

// 一排會自己動的英雄（選目標、變身畫面）：一張畫布、每人一格。用完要 dispose，手機的畫布數量有限
export function mountLineup(viewport, looks, { sound = null, turns = [.3], tall = 3, floor = .1, shift = [0], beam = true } = {}) {
  const renderer = makeRenderer(viewport); renderer.setScissorTest(true);
  const cells = looks.map((look, i) => { const scene = new THREE.Scene(); light(scene); const actor = createActor(scene, { sound, beam, seed: i * .9 }); actor.avatar.root.rotation.y = turns[i % turns.length]; const shadow = blobShadow(scene); shadow.scale.set(.9, .3, 1); return { scene, actor, look, shadow, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 40), stop: 0 }; });
  for (const { camera } of cells) { camera.position.set(0, 1.1, 14); camera.lookAt(0, .75, 0); }
  let width = 0, height = 0;
  const runner = loop((time, dt) => {
    const w = viewport.clientWidth, h = viewport.clientHeight; if (!w || !h) return;
    if (w !== width || h !== height) { width = w; height = h; renderer.setSize(w, h, false); }
    cells.forEach((cell, i) => {
      const each = w / cells.length, half = tall / 2 * (each / h), side = shift[i % shift.length] * half * 2, move = cell.actor.update(cell.look, time + i * 3, dt, "idle"), { root } = cell.actor.avatar;
      root.position.x = (move?.go ?? 0) * .7; cell.shadow.position.x = root.position.x; cell.actor.after(dt);
      Object.assign(cell.camera, { left: -half - side, right: half - side, bottom: -.75 - tall * floor, top: -.75 - tall * floor + tall }); cell.camera.updateProjectionMatrix();
      renderer.setViewport(each * i, 0, each, h); renderer.setScissor(each * i, 0, each, h); renderer.render(cell.scene, cell.camera);
    });
  });
  return {
    setActive: runner.setActive, act: (i, name, options) => cells[i].actor.motion.play(name, options), busy: i => cells[i].actor.motion.busy,
    look(i, next) { cells[i].look = next; },
    dispose() { runner.setActive(false); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); },
  };
}
