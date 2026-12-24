// 配角：誰用哪些零件、什麼顏色、什麼臉、什麼體型。零件的形狀在 tools/sculpt-cast.mjs
// 零件寫法：「名稱」用原本的顏色；「名稱=b」換成另一個顏色槽；「名稱:0」只裝在一邊
const FACE = "nFace nEar", SUIT = "nBody=b nJacket nLapel nCollar nTie nNeck sLong sFore sCuff nHand lThigh lShin fShoe fSole", MONSTER = { skin: "#8fca5a", hair: "#2f4a2a" };
const list = text => text.split(" ").filter(Boolean);
export const CAST = {
  // 錢所長：頭頂只剩三根、西裝太緊、腳上穿拖鞋
  boss: { parts: `nFaceBig nEar hSides hBack hComb fStache xSpecs nBody=b nJacket nCollar nTie nNeck nButton bA=b bButton sLong sFore sCuff nHand lThigh lShin fBare fSlip fStrap`, hair: "#4a3328", skin: "#f7bd8c", a: "#d99a2b", b: "#fff3d6", c: "#d8322f", d: "#7a4a24", eye: { kind: "dot", brow: "worry", lines: true }, shape: { belly: .85, chest: 1.12, depth: 1.1, legL: .4, armL: .92, size: .95, head: 1.02 } },
  // 福利社阿姨：頭巾、捲髮、大湯勺
  auntie: { parts: `${FACE} hPermLow xScarf xDots nBody nNeck nApron nPocket bA=b sShort sBand aFore nHand lSkirt lSkin lBoot=c fShoe=c fSoleW pLadle:0`, hair: "#6b3350", skin: "#f9c79c", a: "#e85a8c", b: "#fffaf0", c: "#e23a3a", d: "#5a4aa8", eye: { kind: "smile", lash: true, blush: 1 }, shape: { belly: .55, chest: 1.1, legL: .42, arm: 1.2, fore: 1.15, size: .94 } },
  // 鐵膝蓋：白鬍子、舊披風、一顆超大的鐵膝蓋
  knee: { parts: `${FACE} hCrop=fur fBrow fBeard fLip xBand nBody nVee nNeck nCapeS nBelt nBuckle bA aBuff aBuffFore sBand=b sGaunt sGauntS nHand=b lThigh lShin fShoe=b fSole kIron:0 kStar:0`, hair: "#f4efe2", skin: "#e8a878", a: "#5b6f94", b: "#c42a2a", c: "#ffc832", d: "#3f4a68", eye: { kind: "stern", brow: "none" }, noMouth: true, shape: { belly: .4, chest: 1.28, depth: 1.12, arm: 1.05, wide: .72, legL: .46, size: 1.02 } },
  // 完美學長：頭髮會自己飄、隨身帶鏡子
  rival: { parts: `${FACE} hSwoosh nBody nTrim nStand nStandIn nNeck nCapeS nBelt=c sLong sFore sCuff nHand=b lThigh lShin lBoot=a fShoe=a fSole pMirror:1 pMirrorGlass:1`, hair: "#ffd45e", skin: "#fbd0ae", a: "#fdfdff", b: "#14a5b5", c: "#ffc832", d: "#e6ecf6", eye: { kind: "pretty", lash: true, iris: "#2aa8e8" }, shape: { chest: 1.02, wide: .62, legL: .62, size: 1.04, head: .96, thigh: .92 } },
  // 加班怪人：領帶綁頭上、黑眼圈、公事包
  overtime: { parts: `nFace nEarLong hMess xHornS xBand=c nBody=b nJacket nLapel nCollar nTieBad nNeck nCardTag sLong sFore sCuff nHand lThigh lShin fShoe fSole pCase:0 pCaseTrim:0`, hair: "#27402c", skin: "#9ccf62", a: "#5d6a86", b: "#eef0e6", c: "#c8433c", d: "#48536c", eye: { kind: "tired", brow: "worry" }, fang: true, shape: { hunch: .3, chest: .96, legL: .5, size: .98 } },
  // 怪人總裁：大角、立領披風、全身黑紫金
  president: { parts: `nFace nEarLong hSpike xHorn xHornRing fGoat nBody nJacket nLapel=c nCollar nBow nStand nStandIn nCape nNeck nBelt nBuckle sLong sFore sCuff=c sGauntS=c nHand=b lThigh lShin fShoe fSole`, hair: "#3a1a5c", skin: "#b48ae0", a: "#2a2140", b: "#8a1f4a", c: "#ffc22e", d: "#231b36", eye: { kind: "evil", brow: "evil", iris: "#ffd23a" }, fang: true, shape: { chest: 1.2, wide: .72, legL: .62, size: 1.1 } },
  // 火鍋店督導：頭頂一鍋鴛鴦鍋、拿長筷子
  inspector: { parts: `nFace nEarLong fStache xPot xSoup xSoup2 xFood xChili xGreen nBody=b nJacket nLapel nCollar nTie nNeck nBadge bA=b bButton sLong sFore sCuff nHand lThigh lShin fShoe fSole pStick:0 pMeat:0`, hair: "#4a1616", skin: "#f08a5a", a: "#a8242c", b: "#ffeccb", c: "#2b1a22", d: "#3a1a22", eye: { kind: "evil", brow: "evil", iris: "#ffe04a" }, fang: true, shape: { belly: 1, chest: 1.2, depth: 1.12, legL: .4, size: 1.02 } },
  // 體重計君：站起來的體重計
  scale: { parts: `mScale mScaleBack mScaleRim mScaleFeet mScaleKnob nBowl nBowlRim nNeck=steel sBand aThin=steel aFore=steel nHand=b lSkin=steel lBoot fShoe=b fSole`, hair: "#ffffff", skin: "#eaf4ff", a: "#5a8ef0", b: "#ffc832", c: "#e2433a", d: "#3f64c0", flat: true, eye: { kind: "dial" }, shape: { legL: .34, armL: .9, size: .9, head: 1.06, chest: .82, wide: .5 } },
  // 辦公室的貓：真正的老闆，所以打領帶
  cat: { parts: `mCat mCatNose mCatEar mCatIn mCatTail mCatTip nCatBody nCatBib nTie nCollar aThin aFore nPaw lSkin fPaw`, hair: "#f0963a", skin: "#ffb65a", a: "#fff7e6", b: "#fff7e6", c: "#2f62d8", d: "#ffb65a", eye: { kind: "cat" }, shape: { legL: .3, armL: .84, size: .84, head: 1.02, chest: .98, wide: .5 } },

  // ── 只在訓練裡出現的對手 ──
  manager: { parts: `${FACE} hSlick xSquare ${SUIT} nBadge pBoard:1 pBoardPaper:1 pBoardClip:1`, hair: "#241d2c", skin: "#f3b88c", a: "#39476e", b: "#f4f7ff", c: "#d8322f", d: "#2c3856", eye: { kind: "stern" }, shape: { chest: 1.2, wide: .68, legL: .56, size: 1.06 } },
  buffet: { parts: `nFaceBig nEar xChef fStache nBody=b nNeck nScarfN nApron=c nButton bA=b sLong=b sFore=b nHand lThigh lShin fShoe fSole pTong:0`, hair: "#5a2c1c", skin: "#f9b98a", a: "#ffffff", b: "#fdf8ec", c: "#e2433a", d: "#46506a", eye: { kind: "dot", brow: "worry", blush: 1 }, shape: { belly: 1.05, chest: 1.16, depth: 1.12, legL: .4, size: 1 } },
  forms: { parts: `mForm mFormBack mFormClip mFormTooth nBody nNeck nTie nCollar sLong sFore sCuff nHand=c lThigh lShin fShoe fSole`, hair: "#ffffff", skin: "#fffaf0", a: "#7d8aa8", b: "#fffaf0", c: "#d8322f", d: "#55617e", flat: true, eye: { kind: "form" }, shape: { size: .98, head: 1.12, legL: .44, chest: .94 } },
  monitor: { parts: `${FACE} hBowl xSquare nBody=b nNeck nTie nCollar pWhistle nSash=c sShort=b sBand=c aThin aFore nHand lThigh lSkin fShoe=b fSole pBoard:1 pBoardPaper:1 pBoardClip:1`, hair: "#2a2230", skin: "#fbc79a", a: "#ffffff", b: "#f6f8ff", c: "#e2433a", d: "#2f4a86", eye: { kind: "stern", brow: "evil" }, shape: { size: .86, legL: .44, head: 1.08 } },
  courier: { parts: `${FACE} xHelm xHelmTrim nBody nTrim nNeck sLong sFore sCuff nHand=b lThigh lShin fShoe=c fSoleW pBox:0 pBoxTape:0`, hair: "#2a2230", skin: "#f0b384", a: "#19b06a", b: "#fff7e0", c: "#ffc832", d: "#33415e", eye: { kind: "dot", brow: "up" }, shape: { size: .9, legL: .5, head: 1.02 } },
  copier: { parts: `mCopy mCopyBack mCopyLid mCopyPaper mCopyTray nBody nNeck=steel nTie nCollar sLong sFore sCuff nHand=c lThigh lShin fShoe fSole`, hair: "#ffffff", skin: "#eef3fb", a: "#b9c6dc", b: "#ffffff", c: "#2a9fd8", d: "#5d6f90", flat: true, eye: { kind: "dial", mouth: "wide" }, shape: { size: .94, head: 1, legL: .42 } },
  trainer: { parts: `${FACE} hCrop xBand nBody nNeck nBadge aBuff aBuffFore sBand nHand lThigh lSkin fShoe=c fSoleW pDumb:0`, hair: "#3a241c", skin: "#d98a50", a: "#ff7a1a", b: "#ffffff", c: "#ffe04a", d: "#2b3046", eye: { kind: "dot", brow: "up" }, bigGrin: true, shape: { chest: 1.36, depth: 1.14, arm: 1.12, wide: .78, legL: .48, size: 1.04, head: .94 } },
  prof: { parts: `nFaceBig nEar hSides=fur hBack=fur fBrow fLip xSpecs nBody=b nCoat nJacket nCollar nBow nNeck sLong sFore nHand lThigh lShin fShoe fSole pBoard:1 pBoardPaper:1 pBoardClip:1`, hair: "#f4efe2", skin: "#f4bd92", a: "#fbfcff", b: "#b9d5ee", c: "#7a3fc0", d: "#5a5f78", eye: { kind: "stern", brow: "none", lines: true }, noMouth: false, shape: { hunch: .24, legL: .46, size: 1 } },
  dean: { parts: `nFaceBig nEar hSlick fBrush ${SUIT} nBelt pWhistle`, hair: "#3b3340", skin: "#eaa878", a: "#4f7a4a", b: "#fff6dc", c: "#7a2030", d: "#3f5a3c", eye: { kind: "stern", brow: "evil", lines: true }, shape: { belly: .5, chest: 1.2, wide: .68, legL: .48, size: 1.04 } },
  host: { parts: `${FACE} hPomp hPompLine nBody=b nJacket nLapel nBow nCollar nNeck nButton sLong sFore sCuff nHand lThigh lShin fShoe=b fSole pMic:0 pMicHead:0`, hair: "#8a2be0", skin: "#f7c090", a: "#ffc21e", b: "#ffffff", c: "#e2307a", d: "#e8a81a", eye: { kind: "pretty", brow: "up", iris: "#e2307a" }, bigGrin: true, shape: { chest: 1.08, legL: .58, size: 1.03 } },
  guard: { parts: `mBot mBotEye mBotGlow mBotLamp mBotJaw nBowl nBowlRim nNeck=steel sLong sFore sGaunt nHand=b lThigh lShin fShoe=b fSole pShield:1 pShieldLine:1`, hair: "#ffffff", skin: "#ffffff", a: "#7d8fb4", b: "#2b3c72", c: "#e2433a", d: "#5b6a90", faceless: true, eye: { kind: "none" }, shape: { size: .9, legL: .42, chest: 1.14, wide: .66, arm: 1.1 } },
  landlord: { parts: `nFaceBig nEarLong hPerm xHorn xHornRing nBody nNeck nApron nTrim bA=b sShort aFore nHand lSkirt lSkin fBare fSlip fStrap pKeys:0`, hair: "#d8452f", skin: "#8fb6e8", a: "#8a3fb0", b: "#ffd9e6", c: "#ffc832", d: "#5b2a86", eye: { kind: "evil", brow: "evil", iris: "#ff5a3c" }, fang: true, shape: { belly: .9, chest: 1.24, depth: 1.14, arm: 1.3, fore: 1.2, legL: .4, size: 1.08 } },
};
for (const spec of Object.values(CAST)) spec.pieces = new Map(list(spec.parts).map(text => { const [, id, , mat, , side] = /^(\w+)(=(\w+))?(:(\d))?$/.exec(text); return [id, { mat, side: side === undefined ? null : Number(side) }]; }));

// ── 臉：跟主角同一種畫法（粗墨線、白眼球、會變的嘴），每個人的眼神不一樣 ──
const INK = "#15101c";
export function drawCastFace(ctx, id, mood, blink, FACE_SIZE, tone) {
  const spec = CAST[id], { eye } = spec, F = FACE_SIZE, S = F / 1.2, X = x => (x / 1.2 + .5) * F, Y = y => (.5 - (y + .02) / 1.2) * F;
  const path = (points, close = true) => { ctx.beginPath(); points.forEach((p, i) => p.length === 2 ? ctx[i ? "lineTo" : "moveTo"](X(p[0]), Y(p[1])) : ctx.quadraticCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3]))); if (close) ctx.closePath(); };
  const oval = (x, y, rx, ry, fill, line = 0) => { ctx.beginPath(); ctx.ellipse(X(x), Y(y), rx * S, ry * S, 0, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (line) { ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.stroke(); } };
  const stroke = (points, width, color = INK) => { ctx.strokeStyle = color; ctx.lineWidth = width; path(points, false); ctx.stroke(); }, shape = (points, fill, width = 0) => { ctx.fillStyle = fill; path(points); ctx.fill(); if (width) { ctx.strokeStyle = INK; ctx.lineWidth = width; ctx.stroke(); } };
  const hurt = mood === "ouch", loud = mood === "shout", grin = mood === "grin", dark = tone(spec.skin, "#4a1238", .3), brow = spec.hair === "#ffffff" || spec.hair === "#f4efe2" ? "#8d839c" : tone(spec.hair, "#0a0814", .35);
  ctx.save(); ctx.lineJoin = ctx.lineCap = "round"; ctx.fillStyle = spec.skin; ctx.fillRect(0, 0, F, F);
  if (spec.faceless) { ctx.restore(); return; }
  if (eye.kind === "dial") {                                     // 機器的臉：一塊黑螢幕，眼睛嘴巴是亮的
    const lit = hurt ? "#ff8d7a" : "#8ff6ff"; ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(X(-.44), Y(id === "scale" ? .46 : .24), .88 * S, (id === "scale" ? .66 : .5) * S, .09 * S); ctx.fill(); ctx.fillStyle = "#1d3560"; ctx.beginPath(); ctx.roundRect(X(-.41), Y(id === "scale" ? .43 : .21), .82 * S, (id === "scale" ? .6 : .44) * S, .07 * S); ctx.fill();
    const top = id === "scale" ? .12 : .06; for (const s of [-1, 1]) { if (blink || hurt) hurt ? (stroke([[s * .25, top + .06], [s * .13, top], [s * .25, top - .06]], 24, lit)) : stroke([[s * .25, top], [s * .13, top]], 24, lit); else if (grin) stroke([[s * .27, top - .03], [s * .19, top + .1, s * .11, top - .03]], 24, lit); else { oval(s * .19, top, .058, .088, lit); oval(s * .19 + .02, top + .035, .02, .026, "#fff"); } }
    if (loud) oval(0, top - .16, .09, .055, lit); else stroke(hurt ? [[-.08, top - .17], [-.03, top - .13], [.03, top - .18], [.08, top - .13]] : [[-.09, top - .13], [0, top - .2, .09, top - .13]], 19, lit);
    if (id === "scale") { ctx.fillStyle = lit; ctx.font = `900 ${.13 * S}px "Hero Gothic", "Noto Sans TC", sans-serif`; ctx.textAlign = "center"; ctx.fillText(loud ? "超重!" : hurt ? "錯誤" : grin ? "完美" : "88.8", X(0), Y(.27)); for (const s of [-1, 1]) { ctx.fillStyle = "#c9dcf6"; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(X(s * .24), Y(-.29 - i * .062), .11 * S, .016 * S, 0, 0, 7); ctx.fill(); } } }
    ctx.restore(); return;
  }
  if (eye.kind === "form") { ctx.fillStyle = "#c9d3e6"; for (let i = 0; i < 9; i++) ctx.fillRect(X(-.42), Y(.5 - i * .125), (i % 3 === 2 ? .5 : .84) * S, 9); ctx.strokeStyle = "#e2433a"; ctx.lineWidth = 13; ctx.save(); ctx.translate(X(.24), Y(-.4)); ctx.rotate(-.25); ctx.strokeRect(-.15 * S, -.07 * S, .3 * S, .14 * S); ctx.fillStyle = "#e2433a"; ctx.font = `900 ${.105 * S}px "Hero Gothic", "Noto Sans TC", sans-serif`; ctx.textAlign = "center"; ctx.fillText("退件", 0, .04 * S); ctx.restore(); }
  if (eye.kind === "cat") {
    ctx.fillStyle = "#fffaf0"; ctx.beginPath(); ctx.ellipse(X(0), Y(-.22), .27 * S, .19 * S, 0, 0, 7); ctx.fill();
    for (const [x, w] of [[0, .05], [-.13, .038], [.13, .038]]) shape([[x - w, .62], [x + w, .62], [x * .8, .27]], "#d8701c"); for (const s of [-1, 1]) for (const y of [.0, -.12]) shape([[s * .64, y + .035], [s * .64, y - .035], [s * .42, y - .01]], "#d8701c");
    for (const s of [-1, 1]) { if (blink || hurt || grin) stroke(hurt ? [[s * .16, .1], [s * .33, .04], [s * .16, -.02]] : [[s * .13, .02], [s * .24, grin ? .12 : -.04, s * .36, .03]], 18); else { ctx.save(); path([[s * .1, .05], [s * .22, .16, s * .39, .09], [s * .37, -.05, s * .24, -.06], [s * .12, -.05, s * .1, .05]]); ctx.fillStyle = "#ffe57a"; ctx.fill(); ctx.clip(); oval(s * .24, .03, loud ? .04 : .024, .1, INK); if (!loud) { ctx.fillStyle = spec.skin; ctx.fillRect(X(-.5), Y(.2), F, .125 * S); ctx.fillStyle = "rgba(20,10,40,.18)"; ctx.fillRect(X(-.5), Y(.076), F, .03 * S); } ctx.restore(); stroke([[s * .1, .05], [s * .22, .16, s * .39, .09], [s * .37, -.05, s * .24, -.06], [s * .12, -.05, s * .1, .05]], 10); if (!loud) stroke([[s * .08, .068], [s * .4, .078]], 17); } }
    for (const s of [-1, 1]) for (const [y, e] of [[-.17, -.12], [-.22, -.23], [-.265, -.33]]) stroke([[s * .3, y], [s * .56, e]], 7);
    if (loud) { shape([[-.09, -.2], [0, -.23, .09, -.2], [.08, -.36, 0, -.37], [-.08, -.36, -.09, -.2]], "#6e1626", 10); for (const s of [-1, 1]) shape([[s * .03, -.21], [s * .07, -.21], [s * .05, -.26]], "#fff"); } else for (const s of [-1, 1]) stroke([[0, -.14], [s * .005, -.24, s * .07, -.235], [s * .13, -.23, s * .14, -.19]], 11);
    ctx.restore(); return;
  }
  // 腮紅、皺紋、黑眼圈
  for (const s of [-1, 1]) oval(s * .36, -.13, .082, .045, eye.blush ? "rgba(236,84,96,.5)" : "rgba(226,92,80,.26)");
  if (eye.lines) for (const s of [-1, 1]) { stroke([[s * .15, -.17], [s * .24, -.21, s * .25, -.31]], 8, dark); stroke([[s * .41, .02], [s * .46, .05]], 7, dark); stroke([[s * .41, -.02], [s * .46, -.03]], 7, dark); }
  if (eye.kind === "tired") for (const s of [-1, 1]) { shape([[s * .07, -.05], [s * .2, -.2, s * .35, -.05], [s * .2, -.14, s * .07, -.05]], "rgba(58,40,84,.62)"); stroke([[s * .1, -.13], [s * .21, -.195, s * .33, -.125]], 7, "rgba(58,40,84,.6)"); }
  const kind = eye.kind, up = loud ? 1.12 : 1;
  for (const s of [-1, 1]) {
    const at = (x, y) => [s * x, y];
    if (hurt) stroke([at(.1, .09), at(.29, .01), at(.1, -.07)], 18);
    else if (blink || (kind === "smile" && !loud) || (grin && kind !== "evil" && kind !== "tired")) stroke([at(.09, -.03), [s * .21, .1, s * .335, -.02]], 19);
    else if (kind === "dot" || kind === "form") { oval(s * .21, .01, .118 * up, .125 * up, "#fff", 13); oval(s * (loud ? .21 : .19), .0, loud ? .028 : .042, loud ? .03 : .05, INK); if (!loud) oval(s * .19 + .015, .022, .013, .016, "#fff"); }
    else {
      const evil = kind === "evil", low = { stern: .055, tired: .075, evil: .045, smile: 0, pretty: 0 }[kind] * (loud ? .2 : 1);
      const rim = evil ? [at(.06, .0), [s * .2, .06, s * .4, .15], [s * .39, -.04, s * .24, -.07], [s * .12, -.07, s * .06, .0]] : [at(.075, .07), [s * .2, .18, s * .345, .13], [s * .385, .01, s * .3, -.09], [s * .19, -.135, s * .1, -.075], [s * .055, -.01, s * .075, .07]];
      ctx.save(); path(rim); ctx.fillStyle = evil ? eye.iris : "#fff"; ctx.fill(); ctx.clip();
      if (evil) oval(s * .225, .02, .022, .1, INK);
      else { const g = ctx.createLinearGradient(0, Y(.14), 0, Y(-.12)), color = eye.iris ?? "#5a3a2a"; g.addColorStop(0, tone(color, "#0a1040", .55)); g.addColorStop(1, tone(color, "#ffffff", .2)); const r = kind === "pretty" ? .092 : .064; oval(s * .2, .0, r, r * 1.3, g, 8); oval(s * .2, .0, r * .45, r * .62, INK); oval(s * .2 - .03, .045, r * .34, r * .38, "#fff"); if (kind === "pretty") { oval(s * .2 + .034, -.05, .016, .016, "#fff"); oval(s * .2 + .03, .02, .01, .01, "#fff"); } }
      if (low) { ctx.fillStyle = tone(spec.skin, "#4a1238", kind === "tired" ? .22 : .12); path(evil ? [[s * 0, .3], [s * .5, .4], [s * .5, .2 - low], [s * 0, .02 - low]] : [[s * 0, .3], [s * .5, .3], [s * .5, .155 - low], [s * 0, .13 - low]]); ctx.fill(); }
      ctx.restore(); stroke(rim, 10);
      stroke(evil ? [at(.04, .015 - low * .3), at(.41, .16 - low * .5)] : [at(.06, .1 - low * .9), [s * .2, .19 - low * 1.2, s * .37, .145 - low * .8]], 20);
      if (eye.lash) { stroke([at(.345, .13), at(.42, .17)], 12); stroke([at(.36, .1), at(.43, .11)], 10); }
    }
    if (kind === "smile" && eye.lash && !loud && !hurt) { stroke([at(.325, .0), at(.385, .045)], 11); stroke([at(.29, .04), at(.34, .095)], 10); }
    // 眉毛
    const lift = loud ? .035 : hurt ? .03 : 0, by = kind === "dot" ? .05 : 0;
    if (eye.brow === "worry") shape([at(.07, .24 + by + lift), [s * .2, .29 + by + lift, s * .36, .2 + by + lift], [s * .24, .24 + by + lift, s * .08, .19 + by + lift]], brow);
    else if (eye.brow === "evil") shape([at(.04, .1 + lift), at(.07, .165 + lift), [s * .24, .27 + lift, s * .46, .29 + lift], [s * .3, .2 + lift, s * .04, .1 + lift]], brow);
    else if (eye.brow === "up") shape([at(.09, .21 + lift), [s * .22, .34 + lift, s * .4, .23 + lift], [s * .24, .29 + lift, s * .09, .21 + lift]], brow);
    else if (eye.brow !== "none" && kind !== "form") shape([at(.07, .2 + by + lift), [s * .22, .285 + by + lift, s * .4, .22 + by + lift], [s * .23, .24 + by + lift, s * .08, .165 + by + lift]], brow);
  }
  if (!spec.noMouth) {
    const y0 = -.285, wide = spec.bigGrin ? .21 : kind === "form" ? .3 : .13;
    if (hurt) stroke([[-wide, y0], ...[1, 2, 3, 4, 5].map(i => [-wide + i * wide / 3, y0 + (i % 2 ? .035 : -.02)])], 13);
    else if (kind === "tired" && !loud && !grin) stroke([[-.1, y0 - .02], [0, y0 + .035, .1, y0 - .03]], 13);
    else if (kind === "stern" && !loud && !grin && !spec.bigGrin) stroke([[-.1, y0 - .012], [0, y0 + .02, .1, y0 - .012]], 13);
    else {
      const open = loud ? .15 : grin || spec.bigGrin ? .11 : .055, mouth = [[-wide, y0 + .02], [0, y0 - .03, wide, y0 + .03], [wide, y0 - open * .9, 0, y0 - .02 - open], [-wide, y0 - open * .9, -wide, y0 + .02]];
      ctx.save(); path(mouth); ctx.fillStyle = "#6e1626"; ctx.fill(); ctx.clip(); if (open > .1) oval(0, y0 - open - .02, wide * .6, .05, "#e8606a"); ctx.fillStyle = "#fffdf4"; path([[-.4, y0 + .1], [.4, y0 + .1], [.4, y0 - .0], [0, y0 - (spec.bigGrin ? .075 : .06), -.4, y0 - .0]]); if (!spec.fang) ctx.fill(); else for (const s of [-1, 1]) shape([[s * wide * .35, y0 + .05], [s * wide * .85, y0 + .05], [s * wide * .62, y0 - .065]], "#fffdf4"); ctx.restore(); stroke([...mouth, mouth[0]], 12);
    }
    if (spec.fang && (hurt || (kind === "tired" && !loud && !grin))) shape([[.03, y0 - .0], [.075, y0 - .01], [.052, y0 - .07]], "#fffdf4", 7);
  }
  if (mood === "ouch") { shape([[.42, .3], [.49, .16, .43, .13], [.36, .15, .42, .3]], "#8fdcff", 7); }
  ctx.restore();
}
