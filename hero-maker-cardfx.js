/* 卡片特效：每張牌底下鋪一段循環動畫，打出去時同一段動畫在落點炸開。
   動畫是用 00GameDevs VFX Library（MIT，見 assets/cardfx/LICENSE.txt）的 Three.js 特效事先算好的圖條：
   一張圖 5 欄 × 4 列＝20 格，遊戲裡只播圖，不另外開 3D。要換某張牌的特效，改下面這張表就好。 */
(() => {
  "use strict";
  const CARD_FX = {
    // 餐點
    chili_menu: "flame-surge", mud_mask: "quicksand-seal", cloud_candy: "wind-vortex", protein_tower: "golden-chain-rain",
    frozen_pepper: "ice-shard", magma_core: "hellfire-pillar", bento_tower: "sacred-relic-descent", noodle_challenge: "tidal-surge",
    ghost_pepper_wings: "fire-vortex", thunder_soda: "energy-burst", mochi_mountain: "revival-bloom", meteor_steak: "meteor-strike",
    lava_hotpot: "flame-magic-bolt", snow_cone_tower: "frost-wheel", storm_ramune: "energy-vortex", iron_spinach: "thorn-crown",
    midnight_ramen: "burning-ground", rainbow_jelly: "rainbow-flame", brain_fish_soup: "aegis-weave",
    // 訓練
    punch_bag: "rolling-fireburst", book_helmet: "prism-guard", frog_jump: "azure-sweep", hip_thrust: "dimensional-rend",
    rain_dance: "thunderstorm", stone_skin: "shockwave", vacuum_drill: "black-hole", explosive_burpee: "starblade-explosion",
    truck_pull: "dust-devil", headstand_pushup: "shockwave", wall_headbutt: "fire-explosion", sprint_ladder: "energy-sword-wave",
    butt_bounce: "colorful-big-explosion", hero_landing: "hyperdimensional-meteor-arrow", tire_flip: "dust-devil",
    rope_climb: "golden-chain-rain", balance_log: "verdant-restoration", shadow_boxing: "thousand-slashes",
    neck_bridge: "dimensional-rend", mountain_sprint: "ice-pillar-skill", all_night_thesis: "arcane-arrow-rain",
    // 裝置
    static_patch: "energy-burst", weighted_suit: "dark-gravity-sphere", rocket_shoes: "lightning-fire-tornado",
    thunder_shower: "thunder-strike", deep_freeze: "ground-freeze-study", crystal_helmet: "prism-parry", bubble_gloves: "aegis-weave",
    spring_boots: "wind-vortex", magnet_gauntlet: "dark-gravity-sphere", jet_backpack: "fire-vortex", frost_visor: "ice-shield-study",
    thunder_belt: "five-thunder-lances", stone_shoulders: "quicksand-seal", garage_workshop: "dark-lightning",
    // 恢復
    ice_bath: "ice-shatter", hero_yoga: "revival-bloom", rest_snack: "watercolor-rose", hot_spring: "tidal-surge",
    deep_massage: "verdant-restoration", nap_pod: "rainbow-black-hole", stretch_band: "azure-sweep", herbal_tea: "venom-pool",
    sauna_duel: "steam-jet", speed_chess: "celestial-arrow-rain"
  };
  const FALLBACK = { 餐點: "flame-surge", 訓練: "shockwave", 裝置: "energy-burst", 恢復: "verdant-restoration" };
  const SLOW = { "watercolor-rose": 2600, "verdant-restoration": 2000, "ice-shield-study": 2000 };
  const LOOP = 1700;

  const effectOf = (baseId, group) => CARD_FX[baseId] || FALLBACK[group] || "steam-jet";
  const sheet = name => `url('assets/cardfx/${name}.webp')`;

  /* 手牌一更新就整排重畫；延遲用現在時間推回去，動畫才會接著播，不會每次從頭跳 */
  function backdrop(baseId, group) {
    const name = effectOf(baseId, group), loop = SLOW[name] || LOOP;
    return `<span class="card-fx" aria-hidden="true"><i style="background-image:${sheet(name)};--fx-loop:${loop}ms;--fx-at:${-Math.round(performance.now() % loop)}ms"></i></span>`;
  }

  function burst(parent, x, y, baseId, group, big) {
    const node = document.createElement("i");
    node.className = `fx-burst${big ? " big" : ""}`;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    const film = document.createElement("b");
    film.style.backgroundImage = sheet(effectOf(baseId, group));
    node.append(film);
    parent.append(node);
    setTimeout(() => node.remove(), big ? 1000 : 760);
  }

  window.HeroMakerCardFx = { CARD_FX, effectOf, backdrop, burst };
})();
