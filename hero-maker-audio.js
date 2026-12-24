// 聲音：assets/sound 裡的錄音素材（tools/make-sounds.py 疊出來的）＋三首配樂
// sfx(名字, { step, pan, gain, rate, wait })；music("day" | "fight" | "boss" | null)
(() => {
  const BASE = "assets/sound/";
  const SEMI = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];          // 連鎖一路往上爬的音階
  // 遊戲裡叫的名字 → 一個或好幾個聲音疊起來：[聲音, 音量, 晚幾秒, 音高]
  const MIX = {
    hit: [["punch"]], dodge: [["whoosh"]], bell: [["bell"]], up: [["train"]],
    crit: [["crit"], ["heavy", .5]], hurt: [["hurt"]], freeze: [["freeze"], ["ice", .5, .16]],
    fork: [["fork"], ["punch", .45]], claw: [["slash"], ["punch", .35, .03]], rend: [["slash"], ["punch", .4, .03], ["scrape", .35, .05]],
    power: [["muscle"], ["bigwhoosh", .4]], buff: [["muscle"]], shieldup: [["block"]],
  };
  // 同一個聲音最短要隔多久、最多同時幾個，連打才不會糊成一團
  const GAP = { type: .045, pick: .04, chain: .035, step: .09, whoosh: .06 };
  const LOUD = { heavy: .5, crit: .4, burst: .5, core: .7, morph: 1.6, win: 2.4, lose: 2.4, graduate: 3, freeze: .5, roar: .5, bell: 1.2 };

  function create({ volume = .6, music = .35 } = {}) {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    let audio = null, out, fxBus, musicBus, duck, wanted = null, playing = null, loadMusic = null;
    const bank = new Map(), last = new Map(), turn = new Map(), tunes = new Map(), files = {};
    const load = name => files[name] ??= fetch(`${BASE}${name}.bin`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(data => {
      const size = new DataView(data).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
      return head.map(item => ({ ...item, data: data.slice(4 + size + item.at, 4 + size + item.at + item.size) }));
    }).catch(() => { delete files[name]; return []; });
    const decode = data => new Promise((done, fail) => { const p = audio.decodeAudioData(data, done, fail); p?.then?.(done, fail); });
    const curve = v => v <= 0 ? 0 : v ** 1.4;

    function open() {
      if (audio || !Context) return audio;
      audio = new Context({ latencyHint: "interactive" });
      out = audio.createGain(); out.gain.value = curve(volume) * 1.7;
      const limit = audio.createDynamicsCompressor(); limit.threshold.value = -11; limit.knee.value = 8; limit.ratio.value = 7; limit.attack.value = .003; limit.release.value = .16;
      fxBus = audio.createGain(); musicBus = audio.createGain(); duck = audio.createGain(); musicBus.gain.value = curve(music) * 1.5;
      musicBus.connect(duck).connect(limit); fxBus.connect(limit); limit.connect(out).connect(audio.destination);
      void load("sfx").then(list => Promise.all(list.map(async (item, i) => {
        try { const buffer = await decode(item.data); if (!bank.has(item.id)) bank.set(item.id, []); bank.get(item.id)[list.slice(0, i).filter(one => one.id === item.id).length] = { buffer, sec: item.sec }; } catch { /* 這一個解不開就少一個聲音 */ }
      })));
      return audio;
    }
    const wake = () => { if (open() && audio.state === "suspended") void audio.resume(); };

    function one(id, { gain = 1, pan = 0, rate = 1, wait = 0, jitter = .05 }) {
      const list = bank.get(id)?.filter(Boolean); if (!list?.length) return;
      const now = audio.currentTime + wait, before = last.get(id) ?? -9;
      if (now - before < (GAP[id] ?? .028)) return;
      last.set(id, now);
      const n = (turn.get(id) ?? Math.floor(Math.random() * 9)) + 1; turn.set(id, n);
      const { buffer, sec } = list[n % list.length], source = audio.createBufferSource(), amp = audio.createGain();
      source.buffer = buffer; source.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter); amp.gain.value = gain * (now - before < .12 ? .72 : 1);
      let end = source.connect(amp);
      if (pan && audio.createStereoPanner) { const p = audio.createStereoPanner(); p.pan.value = Math.max(-.7, Math.min(.7, pan)); end = end.connect(p); }
      end.connect(fxBus); source.start(Math.max(audio.currentTime, now)); source.stop(now + sec / source.playbackRate.value + .1);
      if (LOUD[id] && gain > .5) {                                // 大聲音出來時，配樂讓一下
        const g = duck.gain, t = Math.max(audio.currentTime, now); g.cancelScheduledValues(t); g.setTargetAtTime(.32, t, .015); g.setTargetAtTime(1, t + LOUD[id] * .6, .28);
      }
    }
    function sfx(name, options = 0) {
      if (volume <= 0) return; wake(); if (!audio) return;
      const o = typeof options === "number" ? { step: options } : options, step = o.step ?? 0;
      if (name === "chain") { one("chain", { ...o, rate: 2 ** (SEMI[Math.min(10, Math.max(0, step))] / 12), jitter: 0 }); return; }
      if (name === "hammer") { one("hammer", { ...o, rate: 2 ** (step * 2 / 12), jitter: .01 }); return; }
      const rate = (o.rate ?? 1) * (["punch", "slash", "zap", "fork", "claw", "rend"].includes(name) ? 1 + Math.min(9, step) * .022 : 1), pitched = ["win", "lose", "graduate", "morph", "heal", "shine", "train", "wah"].includes(name) ? 0 : .05;
      for (const [id, gain = 1, wait = 0, shift = 1] of MIX[name] ?? [[name]]) one(id, { ...o, gain: gain * (o.gain ?? 1), wait: wait + (o.wait ?? 0), rate: rate * shift, jitter: pitched });
    }

    async function tune(id) {
      if (tunes.has(id)) return tunes.get(id);
      const item = (await load("music")).find(one => one.id === id); if (!item) return null;
      try { tunes.set(id, { ...item, data: null, buffer: await decode(item.data.slice(0)) }); } catch { return null; }
      return tunes.get(id);
    }
    async function start(id) {
      if (loadMusic === id || playing?.id === id) return; loadMusic = id;
      const item = id && music > 0 ? await tune(id) : null; loadMusic = null;
      if (wanted !== id) return void start(wanted);
      const t = audio.currentTime;
      if (playing) { const old = playing; old.amp.gain.cancelScheduledValues(t); old.amp.gain.setTargetAtTime(0, t, .22); old.source.stop(t + 1.4); playing = null; }
      if (!item) return;
      const source = audio.createBufferSource(), amp = audio.createGain();
      source.buffer = item.buffer; source.loop = true; source.loopStart = .1; source.loopEnd = .1 + item.sec; source.connect(amp).connect(musicBus);
      amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(1, t + (id === "day" ? .9 : .12)); source.start(t + .02, .1); playing = { id, source, amp };
    }
    document.addEventListener("visibilitychange", () => { if (!audio) return; if (document.hidden) void audio.suspend(); else void audio.resume(); });
    return {
      open: wake, sfx, preload: () => void load("sfx"),
      music(id) { wanted = id; if (audio) void start(id); },
      setVolume(v) { volume = v; if (out) out.gain.setTargetAtTime(curve(v) * 1.7, audio.currentTime, .02); },
      setMusic(v) { const was = music; music = v; if (!audio) return; musicBus.gain.setTargetAtTime(curve(v) * 1.5, audio.currentTime, .05); if (was <= 0 && v > 0 && !playing) void start(wanted); },
      state: () => ({ on: audio?.state, bank: [...bank.values()].reduce((n, l) => n + l.filter(Boolean).length, 0), names: [...bank.keys()], tune: playing?.id ?? null, wanted }),
      tap: node => out?.connect(node), get context() { return audio; },
    };
  }
  globalThis.HeroAudio = { create };
})();
