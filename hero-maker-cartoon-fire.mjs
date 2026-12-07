import * as THREE from "three";

/*
Simplex noise copyright (C) 2011 Ashima Arts. All rights reserved.
https://github.com/ashima/webgl-noise

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/

// Mode B from the original hero-maker-fire-lab.html.
const SNOISE = `
  vec3 mod289(vec3 x){ return x - floor(x*(1.0/289.0))*289.0; }
  vec4 mod289(vec4 x){ return x - floor(x*(1.0/289.0))*289.0; }
  vec4 permute(vec4 x){ return mod289(((x*34.0)+1.0)*x); }
  vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314*r; }
  float snoise(vec3 v){
    const vec2 Cc = vec2(1.0/6.0, 1.0/3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, Cc.yyy));
    vec3 x0 = v - i + dot(i, Cc.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + Cc.xxx;
    vec3 x2 = x0 - i2 + Cc.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0))
      + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0*floor(p*ns.z*ns.z);
    vec4 x_ = floor(j*ns.z);
    vec4 y_ = floor(j - 7.0*x_);
    vec4 x = x_*ns.x + ns.yyyy;
    vec4 y = y_*ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0)*2.0 + 1.0;
    vec4 s1 = floor(b1)*2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m*m;
    return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }
  // 兩層版：形狀更大塊、更圖形化，適合卡通火
  float fbm2(vec3 p){
    return abs(snoise(p)) * 0.62 + abs(snoise(p * 2.05)) * 0.3;
  }
`;

// 卡通火配色：外焰橘 → 中焰黃 → 核心近白，最外圈黑邊呼應英雄描邊
const CEL = `
  const vec3 OUTLINE_C = vec3(0.10, 0.07, 0.04);
  uniform vec3 OUTER_C; uniform vec3 MID_C; uniform vec3 CORE_C;
`;

// 參數表：每種屬性一列（輪廓／三色／捲動速度／啃咬強度）。新屬性＝加一列，不另寫著色器。
// 捲動速度 0＝靜止的結晶或岩塊；負值＝往下流（水、雨）。
export const ELEMENT_FORMS = {
  fire:         { shape: "flame",   outer: "#ff4a21", mid: "#ffb329", core: "#fff5cc", speed: 2.0, turb: 1.0 },
  explosion:    { shape: "flame",   outer: "#e8311c", mid: "#ff8a1c", core: "#fff1a8", speed: 3.4, turb: 1.5 },
  magma:        { shape: "boulder", outer: "#5a2418", mid: "#ff5a1f", core: "#ffd24a", speed: 0.5, turb: 1.1 },
  water:        { shape: "drop",    outer: "#1f6fd0", mid: "#58b8ff", core: "#e6f7ff", speed: -1.4, turb: 0.7 },
  rain:         { shape: "drop",    outer: "#2f6fa8", mid: "#7fc4f0", core: "#f0fbff", speed: -2.6, turb: 0.9 },
  steam:        { shape: "flame",   outer: "#9fb4c4", mid: "#dfeaf0", core: "#ffffff", speed: 1.0, turb: 1.3 },
  air:          { shape: "flame",   outer: "#3fb8ab", mid: "#aef2e6", core: "#ffffff", speed: 3.0, turb: 1.4 },
  storm:        { shape: "flame",   outer: "#4a5f8c", mid: "#9fb6e6", core: "#fff6a0", speed: 4.0, turb: 1.6 },
  sandstorm:    { shape: "flame",   outer: "#a87938", mid: "#e2c07a", core: "#fff3cf", speed: 2.6, turb: 1.7 },
  earth:        { shape: "boulder", outer: "#6b4526", mid: "#a8743f", core: "#e0b877", speed: 0.0, turb: 0.9 },
  mud:          { shape: "boulder", outer: "#4f3626", mid: "#80583a", core: "#b78a5c", speed: -0.4, turb: 1.0 },
  electric:     { shape: "bolt",    outer: "#7253ad", mid: "#f2d83d", core: "#fffbd0", speed: 6.0, turb: 1.9 },
  plasma:       { shape: "bolt",    outer: "#b02fa8", mid: "#ff7ad9", core: "#fff0fb", speed: 5.0, turb: 1.6 },
  thunder_rain: { shape: "bolt",    outer: "#2f4f9c", mid: "#8fc8ff", core: "#fff9b8", speed: 5.0, turb: 1.7 },
  magnetism:    { shape: "crystal", outer: "#5a2f8c", mid: "#c04a5a", core: "#e8ecf5", speed: 0.8, turb: 0.6 },
  ice:          { shape: "crystal", outer: "#3f8fc4", mid: "#9ce1ff", core: "#f4fdff", speed: 0.0, turb: 0.45 },
};

const FLAME_H = 1.85;
const flamePts = [];
for (let i = 0; i <= 30; i++) {
  const t = i / 30;
  const r = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.80)), 0.55) * (1 - 0.62 * t) * 0.56;
  flamePts.push(new THREE.Vector2(Math.max(r, 0.0005), t * FLAME_H));
}
const toonFlameGeo = new THREE.LatheGeometry(flamePts, 38);
const profile = (count, radius) => Array.from({ length: count + 1 },
  (_, i) => new THREE.Vector2(Math.max(radius(i / count), 0.0005), i / count * FLAME_H));
const SHAPES = {
  flame: toonFlameGeo,
  // 結晶：六角、直線收尖，稜面分明
  crystal: new THREE.LatheGeometry(profile(8, t => (t < 0.22 ? 0.2 + 1.2 * t : 0.464 * (1 - (t - 0.22) / 0.78)) * 0.95), 8),
  // 岩塊：七角的矮胖石頭
  boulder: new THREE.LatheGeometry(profile(10, t => t > 0.7 ? 0 : Math.pow(Math.sin(Math.PI * t / 0.7), 0.5) * 0.56), 14),
  // 水滴：下圓上尖
  drop: new THREE.LatheGeometry(profile(24, t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 0.9) * (1 - 0.5 * t) * 0.5), 28),
  // 閃電：細長、四角的鋸齒狀
  bolt: new THREE.LatheGeometry(profile(12, t => (0.1 + 0.26 * Math.abs(Math.sin(t * Math.PI * 3.2))) * (1 - 0.8 * t)), 8),
};

export function createCartoonFire(parent, effectId = "fire") {
  const form = ELEMENT_FORMS[effectId] ?? ELEMENT_FORMS.fire;
  const tone = hex => ({ value: new THREE.Color(hex).convertLinearToSRGB() });
  const toonFlameMat = new THREE.ShaderMaterial({
    transparent: false, depthWrite: true, side: THREE.FrontSide,
    uniforms: { uTime: { value: 0 }, uTurb: { value: form.turb }, uSpeed: { value: form.speed },
      // 結晶與岩塊是硬的，不擺動；其他形態都會擺
      uSway: { value: form.shape === "crystal" || form.shape === "boulder" ? 0 : form.shape === "bolt" ? 1.5 : 1 },
      OUTER_C: tone(form.outer), MID_C: tone(form.mid), CORE_C: tone(form.core) },
    vertexShader: `
      varying vec3 vLocal; varying vec3 vN; varying vec3 vView;
      uniform float uTime; uniform float uSpeed; uniform float uSway;
      void main(){
        vLocal = position;
        vN = normalize(normalMatrix * normal);
        // 動態靠形狀自己動，不靠雜訊：火舌越高擺越大、帶一點扭轉，整體再呼吸
        // （業主 2026-12-01：「火焰也不夠動畫感 太多雜訊」）
        vec3 p = position;
        float h = clamp(p.y / 1.85, 0.0, 1.0);
        float t = uTime * abs(uSpeed);
        float lean = h * h * uSway;
        p.x += sin(p.y * 3.1 - t * 1.7) * 0.2 * lean;
        p.z += cos(p.y * 2.5 - t * 1.4 + 1.7) * 0.15 * lean;
        float twist = sin(t * 0.9 + p.y * 1.3) * 0.5 * lean;
        p.xz = mat2(cos(twist), -sin(twist), sin(twist), cos(twist)) * p.xz;
        p.xz *= 1.0 + 0.08 * sin(t * 2.4 + p.y * 2.2) * uSway;
        p.y *= 1.0 + 0.1 * sin(t * 2.0) * uSway;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: SNOISE + CEL + `
      uniform float uTime; uniform float uTurb; uniform float uSpeed;
      varying vec3 vLocal; varying vec3 vN; varying vec3 vView;
      void main(){
        float h = clamp(vLocal.y / 1.85, 0.0, 1.0);
        // 正對鏡頭的地方最「厚」→ 核心自然落在輪廓中央
        float facing = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
        // 噪聲往上捲動＋垂直拉長，做出舔動的火舌；越高處啃得越兇
        // 只用一層低頻雜訊：咬出來的是幾塊大火舌，不是碎點
        float n = abs(snoise(vec3(vLocal.xz * 1.15, vLocal.y * 0.62 - uTime * uSpeed * 0.8)));
        float body = 1.0 - pow(h, 1.5);
        // 啃咬只發生在輪廓邊緣與頂端；正對鏡頭的內部完全不咬，色層才會是乾淨的同心層
        float edge = pow(1.0 - facing, 1.6);
        float bite = (n - 0.3) * edge * (0.35 + 1.6 * h) * 1.5 * uTurb;
        float d = body * (0.34 + 0.92 * facing) - bite;
        if (d < 0.10) discard;                       // 硬邊，不做羽化
        vec3 c = d < 0.20 ? OUTLINE_C                // 內緣暗邊＝英雄描邊的同一語言
               : d < 0.70 ? OUTER_C                  // 橘焰主導
               : d < 1.02 ? MID_C : CORE_C;          // 核心只留最中央一小塊
        gl_FragColor = vec4(c, 1.0);
      }
    `
  });
  const toonFlame = new THREE.Mesh(SHAPES[form.shape], toonFlameMat);
  toonFlame.renderOrder = 5;

  toonFlame.visible = false;
  parent.add(toonFlame);
  return { mesh: toonFlame, update(time) { toonFlameMat.uniforms.uTime.value = time; } };
}
