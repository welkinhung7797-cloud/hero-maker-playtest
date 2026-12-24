"""做出遊戲的聲音：真實錄音疊層＋樂器音色庫。
素材：Kenney（CC0）的 RPG / Impact / Sci-Fi / Interface / Casino 音效包、FluidR3 GM 音色庫（MIT）。
用法：SRC=<素材資料夾> python3 tools/make-sounds.py [sfx|music]   → assets/sound/*.bin（mp3 打包）
"""
import os, sys, json, struct, subprocess, tempfile, glob, functools
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy import signal
import mido

SR, SRC, OUT = 44100, os.environ["SRC"], os.path.join(os.path.dirname(__file__), "../assets/sound")
SF2 = os.environ.get("SF2", "/usr/share/sounds/sf2/FluidR3_GM.sf2")
R = np.random.default_rng(7)
FILES = {os.path.basename(p)[:-4].lower().replace("-", "_"): p for p in glob.glob(SRC + "/**/*.ogg", recursive=True)}

# ── 基本工具 ──
@functools.lru_cache(None)
def raw(name):
    data = subprocess.run(["ffmpeg", "-v", "error", "-i", FILES[name], "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(data, np.float32).astype(float)
    loud = np.flatnonzero(np.abs(x) > .02 * np.abs(x).max())
    return x[max(0, loud[0] - 60):] / (np.abs(x).max() + 1e-9)
def S(name, rate=1., gain=1., length=None, start=0., fade=None):
    x = raw(name)[int(start * SR):]
    if rate != 1: x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    return tail(x[:int(length * SR)] if length else x, fade or (length * .6 if length else .03)) * gain
def tail(x, fade=.03): x = x.copy(); n = min(len(x), int(fade * SR)); x[len(x) - n:] *= np.linspace(1, 0, n) ** 2; return x
def T(length): return np.arange(int(length * SR)) / SR
def band(x, lo=None, hi=None, order=2):
    if lo: x = signal.sosfilt(signal.butter(order, lo, "hp", fs=SR, output="sos"), x, axis=0)
    if hi: x = signal.sosfilt(signal.butter(order, hi, "lp", fs=SR, output="sos"), x, axis=0)
    return x
def whoosh(length=.25, lo=500, hi=3800, peak=.55, gain=1., q=1.6):
    """空氣聲：窄頻雜音，中心頻率先升後降"""
    t = T(length) / length; n = len(t); noise = R.standard_normal(n + 2048); out = np.zeros(n + 2048); hop, win = 256, np.hanning(1024)
    for i in range(0, n, hop):
        k = min(1, i / n); up = k / peak if k < peak else 1 - (k - peak) / (1 - peak); f = lo * (hi / lo) ** max(0, up); spec = np.fft.rfft(noise[i:i + 1024] * win, 1024); fr = np.fft.rfftfreq(1024, 1 / SR) + 1
        out[i:i + 1024] += np.fft.irfft(spec * np.exp(-(np.log2(fr / f) * q) ** 2)) * win
    env = np.where(t < peak, (t / peak) ** 1.8, ((1 - t) / (1 - peak)) ** 1.6); x = out[:n] * env; return x / np.abs(x).max() * gain
def sub(f0=140, f1=38, length=.35, gain=1., drive=1.6, curve=.08):
    t = T(length); f = f1 + (f0 - f1) * np.exp(-t / curve); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (length * .32)); return tail(np.tanh(x * drive) / np.tanh(drive)) * gain
def ring(freqs, length=.6, decay=.18, gain=1., bright=1.):
    t = T(length); x = sum(a * np.sin(2 * np.pi * f * t + p) * np.exp(-t / (decay * d)) for f, a, d, p in [(f, 1 / (1 + i * .35) * bright ** i, 1 / (1 + i * .25), i * 1.3) for i, f in enumerate(freqs)]); return tail(x / np.abs(x).max()) * gain
def growl(length=.7, f0=70, f1=110, gain=1., rough=27, vowel=((420, 90), (900, 140), (2300, 260))):
    """喉音低吼：帶抖動的脈衝，過三個共振峰"""
    t = T(length); jitter = np.convolve(R.standard_normal(len(t)), np.hanning(900) / 60, "same"); f = np.interp(t / length, [0, .25, .6, 1], [f0, f1, f1 * .92, f0 * .7]) * (1 + .05 * jitter)
    ph = np.cumsum(f) / SR; src = (2 * (ph % 1) - 1) * (1 + .75 * np.sin(2 * np.pi * rough * t + 2 * jitter)) + .5 * R.standard_normal(len(t)) * (.4 + .6 * (ph % 1))
    x = sum(signal.lfilter(*signal.iirpeak(c * (1 + .0), c / w, fs=SR), src) * g for (c, w), g in zip(vowel, (1, .7, .35))) + band(src, None, 300) * .35
    x = np.tanh(x / np.abs(x).max() * 3); return x * np.interp(t / length, [0, .07, .4, .7, 1], [0, 1, .75, .3, 0]) * gain
def room(x, size=.5, wet=.18, dark=4200):
    ir = R.standard_normal(int(size * SR)) * np.exp(-np.arange(int(size * SR)) / (size * .22 * SR)); ir = band(ir, 180, dark); ir /= np.sqrt((ir ** 2).sum()); n = len(x) + len(ir)
    y = signal.fftconvolve(x, ir)[:n]; out = np.zeros(n); out[:len(x)] = x; out[:len(y)] += y * wet; return tail(out, .12)
def mix(*layers):
    """(開始秒數, 聲音) 疊在一起"""
    n = max(int(a * SR) + len(x) for a, x in layers); out = np.zeros(n)
    for a, x in layers: i = int(a * SR); out[i:i + len(x)] += x
    return out
def crush(x, drive=1.5): return np.tanh(x / np.abs(x).max() * drive)
def phone(x, amount=.55):
    """手機喇叭放不出 250Hz 以下：把低音的倍頻補到中頻，小喇叭也打得到肉"""
    low = band(x, 45, 260); m = np.abs(low).max()
    if m < 1e-6: return x
    return x + band(np.tanh(low / m * 5) * np.sqrt(np.abs(low) / m), 330, 2200) * m * amount
def level(x, target=-15., peak=.92, body=True):
    """用手機聽得到的頻段（300Hz 以上）、最響的 60 毫秒對齊音量，每個聲音聽起來才一樣大聲"""
    if x.ndim == 1 and body: x = phone(x); x = band(x, 48)
    y = x if x.ndim == 1 else x.mean(1); y = .75 * band(y, 300) + .25 * band(y, 90); w = int(.06 * SR); p = np.sqrt(np.convolve(y ** 2, np.ones(w) / w, "same").max() + 1e-12); x = x * (10 ** ((target - 3) / 20) / p); m = np.abs(x).max()
    return x if m <= peak else np.tanh(x / peak * 1.0) * peak if m < peak * 1.6 else np.tanh(x / m * 1.6) / np.tanh(1.6) * peak

# ── 樂器 ──
def midi(tracks, bpm, tailing=1.2, gain=.6):
    """tracks: [(樂器, 音量, 左右, [(拍, 音, 長度, 力度)…])]，樂器 -1 是鼓"""
    m = mido.MidiFile(ticks_per_beat=480); ch = 0
    for prog, vol, pan, notes in tracks:
        c = 9 if prog < 0 else ch; tr = mido.MidiTrack(); m.tracks.append(tr); tr.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(bpm)))
        if prog >= 0: ch += 1 + (ch == 8)
        tr.append(mido.Message("program_change", channel=c, program=0 if prog < 0 else prog)); tr.append(mido.Message("control_change", channel=c, control=7, value=vol)); tr.append(mido.Message("control_change", channel=c, control=10, value=pan))
        ev = [(b, 1, n, v) for b, n, l, v in notes] + [(b + l, 0, n, 0) for b, n, l, v in notes]; last = 0
        for b, on, n, v in sorted(ev): tk = round(b * 480); tr.append(mido.Message("note_on" if on else "note_off", channel=c, note=int(n), velocity=int(np.clip(v, 1, 127)) if on else 0, time=tk - last)); last = tk
    with tempfile.TemporaryDirectory() as d:
        m.save(d + "/a.mid"); subprocess.run(["fluidsynth", "-ni", "-q", "-g", str(gain), "-r", str(SR), "-R", "1", "-C", "0", "-F", d + "/a.wav", SF2, d + "/a.mid"], check=True, capture_output=True)
        x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", d + "/a.wav", "-f", "f32le", "-ac", "2", "-"], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(float)
    return x
def note(prog, n, length=.4, vel=110, cut=1.2):
    x = midi([(prog, 120, 64, [(0, k, length * 2, vel) for k in (n if isinstance(n, (list, tuple)) else [n])])], 120).mean(1); i = np.flatnonzero(np.abs(x) > 1e-3 * np.abs(x).max())[0]; x = x[i:i + int(cut * SR)]; return tail(x / np.abs(x).max(), .15)

# ── 音效 ──（一個名字可以有好幾個版本，播放時輪流換）
def sfx():
    B = {}
    v = lambda fmt, *ids: [fmt.format(i) for i in ids]
    # 介面：木頭和紙的觸感，不要嗶聲
    B["click"] = [level(mix((0, S(a, 1.15, .7)), (0, S("card_place_%d" % (i + 1), 1.2, .5, .12))), -21) for i, a in enumerate(v("impact_wood_light_{:03d}", 0, 2, 3))]
    B["pick"] = [level(S("card_slide_%d" % i, 1.25, 1, .16), -25) for i in (1, 3, 5)]
    B["type"] = [level(S(a, 1.7, 1, .05), -31) for a in v("impact_generic_light_{:03d}", 0, 1, 2, 3)]
    B["draw"] = [level(S("card_slide_%d" % i, 1.05, 1, None, .03), -20) for i in (2, 4, 6, 7)]
    B["play"] = [level(mix((0, whoosh(.16, 700, 4200, .6, .5)), (.07, S("card_place_%d" % i, .85)), (.075, S("impact_soft_medium_00%d" % i, 1, .5))), -17) for i in (1, 2, 3)]
    B["turn"] = [level(mix((0, S("card_fan_1", 1.1, .8, .55, .2)), (.02, S("card_shove_2", 1, .7))), -20)]
    B["coin"] = [level(S("handle_coins", 1.1, 1, .5), -19), level(S("chips_stack_1", 1.15), -19)]
    B["bell"] = [level(room(mix((0, S("impact_bell_heavy_001", .8)), (.34, S("impact_bell_heavy_002", .8, .9)), (.68, S("impact_bell_heavy_001", .8, .9))), .9, .25), -14)]
    # 連鎖：木琴越敲越高（播放時改音高）
    mar = [note(12, 72, .25, 118, .7), note(12, 72, .25, 96, .7)]; glock = note(9, 84, .3, 90, .8)
    B["chain"] = [level(mix((0, m), (0, glock * .35), (0, S("impact_wood_light_001", 1.4, .25))), -17) for m in mar]
    # 揮拳與命中
    B["whoosh"] = [level(whoosh(l, lo, hi, .5), -20) for l, lo, hi in ((.2, 500, 3000), (.24, 380, 2600), (.17, 700, 3800))]
    B["bigwhoosh"] = [level(mix((0, whoosh(.42, 160, 2400, .62)), (.05, whoosh(.36, 80, 700, .6, .8))), -16)]
    B["punch"] = [level(crush(mix((0, S("impact_punch_medium_00%d" % i, .95)), (0, S("impact_punch_heavy_00%d" % j, 1.05, .8)), (0, sub(170, 55, .18, .8)), (0, band(S("chop", 1.05, .8, .1), 500)), (0, band(whoosh(.07, 1400, 1700, .12, .7, .6), 500)))), -13) for i, j in ((0, 1), (1, 2), (2, 3), (3, 4))]
    B["heavy"] = [level(room(crush(mix((0, S("impact_punch_heavy_00%d" % i, .8)), (0, S("explosion_crunch_00%d" % i, 1.1, .55, .5)), (0, S("impact_plank_medium_00%d" % i, .7, .9)), (0, band(whoosh(.16, 700, 1500, .08, .8, .6), 300)), (0, sub(150, 34, .55, 1.0))), 2), .5, .16), -10.5) for i in (0, 2)]
    B["crit"] = [level(room(crush(mix((0, S("impact_metal_heavy_001", .9, .5)), (0, S("impact_punch_heavy_000", .9)), (0, S("impact_glass_heavy_002", 1.1, .35)), (0, sub(200, 40, .45, 1.1))), 1.9), .6, .22), -11.5)]
    B["hurt"] = [level(crush(mix((0, S("impact_soft_heavy_00%d" % i, .9)), (0, S("impact_punch_medium_00%d" % i, .9, .9)), (0, band(S("chop", .8, .6, .1), 400)), (0, sub(120, 45, .22, .6)))), -14) for i in (0, 1, 3)]
    # 狂爪
    blade = lambda i, r, g=1: mix((0, whoosh(.17, 1500, 7500, .45, .55, 2.2)), (.03, band(S("knife_slice" if i % 2 else "knife_slice_2", r, 1, .2), 900)), (.045, ring([3150 * r, 4720 * r, 6890 * r, 8400 * r], .4, .09, .16)))
    B["slash"] = [level(crush(mix((0, blade(i, r)), (.055, S("chop", .95 + i * .06, .7, .2)), (.05, sub(190, 70, .14, .5))), 1.6), -14) for i, r in enumerate((1.0, 1.12, .92, 1.2))]
    B["snikt"] = [level(room(mix((0, S("metal_latch", 1.3, .6, .12)), (.03, band(S("draw_knife_%d" % i, 1.25, 1), 700)), (.1, ring([2790, 4180, 5960, 7870], .7, .2, .28))), .4, .16), -14.5) for i in (1, 2)]
    B["scrape"] = [level(band(mix((0, S("draw_knife_3", 1.5, .8, .3)), (.12, S("draw_knife_2", 1.7, .6, .25)), (.02, ring([3900, 5200, 7300], .35, .1, .1))), 900), -23)]
    B["roar"] = [level(room(mix((0, growl(.85, 62, 118)), (0, band(whoosh(.8, 250, 1500, .3, .4), 200)), (0, sub(80, 45, .7, .5))), .7, .2), -13)]
    B["growl"] = [level(growl(.5, 55, 74, rough=22), -22), level(growl(.42, 60, 82, rough=25), -22)]
    B["fork"] = [level(mix((0, whoosh(.12, 1200, 5000, .5, .3)), (.03, S("impact_metal_light_00%d" % i, 1.5, .8)), (.03, ring([2350 * r, 3890 * r, 5400 * r], .45, .15, .4)), (.03, S("impact_punch_medium_00%d" % i, 1.2, .45))), -15) for i, r in ((0, 1), (2, 1.09), (4, .94))]
    # 天鋼
    pew = lambda f0, f1, l: np.sign(np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-T(l) / (l * .22))) / SR)) * np.exp(-T(l) / (l * .4))
    B["beam"] = [level(room(crush(mix((0, S("laser_large_00%d" % i, .85)), (0, S("impact_punch_heavy_001", 1, .6)), (0, band(pew(1900, 160, .3), 200, 5000) * .22), (.02, S("thruster_fire_00%d" % i, 1.3, .35, .35)), (0, sub(210, 48, .35, 1))), 1.7), .5, .18), -12.5) for i in (0, 2, 4)]
    up = T(.55); B["charge"] = [level(mix((0, band(np.sin(2 * np.pi * np.cumsum(180 * (1400 / 180) ** (up / .55)) / SR) + .5 * np.sin(2 * np.pi * np.cumsum(271 * (2100 / 271) ** (up / .55)) / SR), 150) * (up / .55) ** 1.5 * .5), (0, S("force_field_002", 1.2, .5, .55)), (0, whoosh(.55, 300, 5000, .95, .4))), -18)]; B["charge"] = [tail(x, .05) for x in B["charge"]]
    B["core"] = [level(room(crush(mix((0, S("laser_large_003", .6)), (0, S("low_frequency_explosion_000", 1.1, .8, .9)), (0, S("thruster_fire_002", .8, .6, .8)), (0, band(pew(2600, 90, .7), 120, 6000) * .2), (0, sub(170, 32, .8, 1.3))), 2.1), .9, .24), -10.5)]
    B["servo"] = [level(band(mix((0, S("door_open_00%d" % i, 1.7, .8, .22)), (.12, S("metal_click", 1.2, .5))), 250), -23) for i in (0, 1, 2)]
    B["clank"] = [level(room(mix((0, S("impact_plate_medium_00%d" % i, .9)), (0, S("impact_metal_medium_00%d" % i, 1, .5)), (.07, S("metal_latch", 1.1, .5))), .3, .14), -16) for i in (0, 2, 3)]
    B["shell"] = [level(room(mix((0, S("door_close_001", 1.4, .5, .3)), (.1, S("impact_plate_heavy_001", 1)), (.17, S("impact_plate_medium_003", 1.15, .7)), (.24, S("metal_latch", .95, .8)), (.24, S("force_field_000", 1.3, .3, .5))), .4, .16), -14)]
    B["thruster"] = [level(band(S("thruster_fire_001", 1.1, 1, .7, 0, .35), 80, 6500), -21)]
    B["box"] = [level(mix((0, S("impact_soft_medium_00%d" % i, .75)), (0, band(S("drop_leather", .8, .8, .3), None, 2600)), (.02, S("card_shove_%d" % (i + 1), .6, .6))), -17) for i in (0, 1, 2)]
    B["can"] = [level(room(mix((0, S("impact_tin_medium_00%d" % i, 1.05)), (.09, S("impact_tin_medium_00%d" % ((i + 1) % 5), 1.3, .45)), (.17, S("impact_tin_medium_00%d" % ((i + 2) % 5), 1.45, .22))), .25, .12), -16) for i in (0, 2, 3)]
    # 防禦、屬性
    B["block"] = [level(room(crush(mix((0, S("impact_plate_heavy_00%d" % i, 1.05)), (0, S("impact_metal_heavy_00%d" % i, 1.2, .45)), (0, S("impact_soft_medium_001", 1, .5)), (0, sub(150, 70, .13, .5))), 1.4), .3, .14), -14.5) for i in (0, 2, 4)]
    crackle = lambda l, rate: band((R.random(int(l * SR)) < rate / SR) * R.standard_normal(int(l * SR)), 700, 7000) * 8
    B["fire"] = [level(mix((0, whoosh(.5, 180, 1500, .22, 1, 1.0)), (0, S("thruster_fire_00%d" % i, .8, .5, .5, 0, .3)), (.05, crackle(.5, 150) * .5 * np.linspace(1, 0, int(.5 * SR)))), -15) for i in (0, 3)]
    B["burst"] = [level(room(crush(mix((0, S("explosion_crunch_00%d" % i, .95, 1, .9)), (0, whoosh(.5, 200, 1800, .12, .6, 1)), (0, sub(140, 32, .6, 1.2)), (.1, crackle(.5, 120) * .3 * np.linspace(1, 0, int(.5 * SR)))), 1.8), .7, .18), -11) for i in (1, 3)]
    def spark(l): t = T(l); g = np.repeat(R.random(int(l * 90) + 1) > .35, int(SR / 90) + 1)[:len(t)]; return band(np.sign(np.sin(2 * np.pi * 95 * t)) * .5 + R.standard_normal(len(t)), 1300, 9500) * g * np.exp(-t / (l * .35))
    B["zap"] = [level(crush(mix((0, spark(.3)), (0, S("laser_small_00%d" % i, .7, .4)), (0, S("impact_metal_light_00%d" % i, 1.6, .4)), (0, sub(230, 60, .2, .8))), 1.7), -14) for i in (0, 2, 4)]
    B["ice"] = [level(room(mix((0, S("impact_glass_light_00%d" % i, 1.2)), (.03, S("impact_glass_medium_00%d" % i, 1.35, .5)), (.02, glock * .12)), .5, .2, 8000), -17) for i in (0, 2, 4)]
    B["freeze"] = [level(room(mix((0, whoosh(.4, 900, 7500, .8, .4)), (.18, S("impact_glass_heavy_000", .8)), (.2, S("impact_mining_002", .9, .8)), (.26, S("impact_glass_medium_003", 1.2, .5)), (.2, sub(130, 40, .4, .45))), .9, .26, 8000), -12.5)]
    B["rock"] = [level(crush(mix((0, S("impact_mining_00%d" % i, .75)), (0, S("impact_soft_heavy_00%d" % i, .7, .8)), (0, sub(120, 40, .25, .5)))), -13) for i in (0, 3)]
    B["wind"] = [level(mix((0, whoosh(.45, 350, 3600, .45)), (.08, whoosh(.32, 900, 6000, .5, .4))), -17)]
    # 養成
    B["muscle"] = [level(room(mix((0, S("creak_%d" % i, 1.3, .35, .3)), (0, note(47, 45, .3, 115, .9) * .9), (.0, whoosh(.3, 120, 900, .7, .5)), (.12, note(61, [48, 55, 60], .22, 112, .5) * .6)), .5, .14), -15) for i in (1, 2)]
    B["eat"] = [level(mix((0, S("impact_soft_medium_002", 1.4, .5)), (.02, S("footstep_snow_000", 1.5, .8, .14)), (.17, S("footstep_snow_002", 1.4, .8, .14)), (.33, S("footstep_snow_003", 1.6, .7, .14)), (.5, sub(420, 150, .12, .45, 1.1, .05))), -17)]
    glug = lambda f: sub(f, f * 1.9, .1, .8, 1.1, .05); B["heal"] = [level(room(mix(*[(i * .055, note(11, n, .3, 92, .9) * .6) for i, n in enumerate((67, 71, 74, 79))], (0, whoosh(.5, 700, 4500, .6, .2))), .8, .22), -18)]
    B["potion"] = [level(room(mix((0, S("impact_glass_light_001", 1.3, .5)), (.12, glug(210)), (.24, glug(250)), (.36, glug(300)), (.52, S("impact_glass_light_003", 1.1, .3))), .25, .1), -16)]
    B["train"] = [level(room(mix((0, S("impact_metal_medium_001", .8, .5)), (0, S("impact_plank_medium_001", .8, .7)), (.05, note(61, [60, 64, 67], .15, 112, .4) * .7), (.2, note(61, [65, 69, 72], .4, 120, .8))), .5, .15), -14)]
    B["hammer"] = [level(room(crush(mix((0, S("impact_metal_heavy_00%d" % i, .95)), (0, S("impact_mining_001", .8, .6)), (0, ring([880, 2130, 3470, 5210], .9, .3, .35)), (0, sub(150, 50, .22, .7))), 1.5), .7, .2), -13) for i in (0, 3)]
    B["shine"] = [level(room(mix(*[(i * .05, note(9, n, .5, 96, 1.2) * .8) for i, n in enumerate((79, 83, 86, 91, 95))], (0, note(46, [55, 62, 67], .5, 80, 1.2) * .5), (0, whoosh(.6, 1500, 8000, .4, .12))), 1.1, .28, 9000), -16)]
    # 動作的腳步與笑點
    B["step"] = [level(S("footstep_concrete_00%d" % i, 1), -25) for i in (0, 1, 2, 3)]; B["paw"] = [level(S("footstep_carpet_00%d" % i, .85), -24) for i in (0, 1, 3)]; B["stomp"] = [level(mix((0, S("footstep_wood_00%d" % i, .7)), (0, S("impact_plate_light_00%d" % i, .8, .5)), (0, sub(110, 50, .15, .7))), -18) for i in (0, 2)]
    B["land"] = [level(crush(mix((0, S("impact_soft_heavy_002", .75)), (0, S("footstep_wood_001", .7, .8)), (0, sub(120, 40, .22, .5)))), -14)]
    B["cloth"] = [level(S("cloth_%d" % i, 1.1, 1, .35), -25) for i in (1, 2, 3)]
    t = T(.42); B["boing"] = [level(mix((0, np.sin(2 * np.pi * np.cumsum(260 + 150 * np.exp(-t * 5) * np.sin(2 * np.pi * 13 * t) + 120 * t) / SR) * np.exp(-t * 7)), (0, S("impact_soft_medium_003", 1.4, .5))), -18)]
    fall = T(.6); B["slip"] = [level(mix((0, (np.sin(2 * np.pi * np.cumsum(1250 * (330 / 1250) ** (fall / .6) * (1 + .012 * np.sin(2 * np.pi * 6 * fall))) / SR) + .12 * band(R.standard_normal(len(fall)), 800, 4000)) * np.interp(fall, [0, .04, .5, .6], [0, 1, .8, 0]) * .6), (.58, S("impact_tin_medium_001", .8, .6))), -19)]
    B["wah"] = [level(mix((0, note(59, 58, .28, 105, .42)), (.36, note(59, 57, .28, 105, .42)), (.72, note(59, 56, .7, 110, 1.1))), -17)]
    # 變身：先一片片合體，再爆開
    B["build"] = [level(room(mix(*[(.09 * i + .02 * (i % 2), S(a, 1.1, .35 + .06 * i)) for i, a in enumerate(("metal_latch", "impact_plate_light_001", "metal_click", "impact_plate_light_003", "metal_latch", "impact_plate_medium_001", "impact_metal_medium_002", "impact_plate_medium_004", "impact_plate_heavy_002"))], (0, whoosh(.98, 150, 5200, .97, .7)), (0, note(47, 43, 1.0, 100, 1.0) * np.linspace(.1, .8, SR)[:len(note(47, 43, 1.0, 100, 1.0))])), .5, .16), -14)]
    big = midi([(61, 120, 54, [(0, n, 2.6, 120) for n in (48, 55, 60, 64, 67)]), (56, 112, 74, [(0, n, .45, 118) for n in (67, 72)] + [(.5, n, .45, 118) for n in (69, 74)] + [(1, n, 2, 124) for n in (72, 76, 79)]), (48, 100, 64, [(0, n, 3, 110) for n in (60, 67, 72)]), (47, 125, 64, [(0, 36, 1, 127), (.5, 36, .4, 110), (1, 36, 2, 127)]), (-1, 118, 64, [(0, 49, 2, 127), (0, 36, 1, 127), (1, 57, 2, 122), (1, 36, 1, 127)])], 128)[:int(2.6 * SR)]
    boom = mix((0, B["heavy"][0]), (0, S("low_frequency_explosion_001", 1, .7, 1.6))); st = np.zeros((max(len(big), len(boom)), 2)); st[:len(big)] += big / np.abs(big).max(); st[:len(boom)] += boom[:, None] * .7; B["morph"] = [level(np.apply_along_axis(tail, 0, st, .5), -11)]
    brass = lambda seq: [(b, n, l, v) for b, ns, l, v in seq for n in ns]
    B["win"] = [level(np.apply_along_axis(tail, 0, midi([(61, 118, 50, brass([(0, (60, 64, 67), .22, 108), (.33, (60, 64, 67), .22, 108), (.67, (60, 64, 67), .22, 112), (1, (65, 69, 72), .8, 118), (2, (62, 67, 71), .4, 112), (2.5, (64, 67, 72), 2, 124)])), (56, 116, 78, brass([(0, (72,), .22, 112), (.33, (72,), .22, 112), (.67, (72,), .22, 116), (1, (77,), .8, 122), (2, (74,), .4, 116), (2.5, (76, 79), 2, 126)])), (33, 120, 64, brass([(0, (36,), .3, 115), (1, (41,), .8, 118), (2, (43,), .4, 118), (2.5, (36,), 2, 122)])), (-1, 118, 64, [(0, 38, .2, 95), (.33, 38, .2, 95), (.67, 38, .2, 105), (1, 36, .3, 120), (1, 49, 1, 115), (2, 38, .2, 118), (2.5, 36, .3, 127), (2.5, 57, 2, 124)])], 148)[:int(2.6 * SR)], .6), -13)]
    B["lose"] = [level(np.apply_along_axis(tail, 0, midi([(58, 122, 60, brass([(0, (48,), .7, 105), (1, (47,), .7, 102), (2, (46,), .7, 100), (3, (45,), 2.4, 108)])), (59, 116, 74, brass([(0, (60, 63),  .7, 100), (1, (59, 62), .7, 98), (2, (58, 61), .7, 96), (3, (57, 60), 2.4, 102)])), (-1, 105, 64, [(5.2, 36, .3, 110), (5.2, 49, 1, 70)])], 150)[:int(2.7 * SR)], .5), -15)]
    B["graduate"] = [level(np.apply_along_axis(tail, 0, midi([(61, 118, 50, brass([(0, (55, 60, 64), .7, 112), (1, (55, 60, 64), .3, 106), (1.5, (57, 60, 65), .3, 108), (2, (59, 62, 67), .8, 116), (3, (60, 65, 69), .8, 118), (4, (60, 64, 67, 72), 3.4, 125)])), (56, 118, 78, brass([(0, (67,), .7, 116), (1, (67,), .3, 110), (1.5, (72,), .3, 112), (2, (74,), .8, 120), (3, (77,), .8, 122), (4, (79, 84), 3.4, 127)])), (48, 105, 64, brass([(0, (60, 67), 2, 100), (2, (62, 67, 71), 2, 105), (4, (64, 67, 72, 76), 3.6, 115)])), (47, 122, 64, brass([(0, (36,), .5, 118), (2, (43,), .5, 116), (3, (41,), .5, 116), (4, (36,), 2, 127)])), (14, 90, 90, brass([(4, (72, 79, 84), 3, 100)])), (-1, 116, 64, [(0, 49, 1, 110), (4, 57, 3, 125), (4, 36, .3, 127)])], 132)[:int(3.8 * SR)], .8), -12.5)]
    return B

# ── 配樂 ──（原創；主題旋律三首共用，換節奏和情緒）
def loop(tracks, bpm, bars, target):
    """多算兩輪，把第二輪切下來，尾音才會自然接回開頭"""
    beats = bars * 4; twice = [(p, v, n, ev + [(b + beats, k, l, q) for b, k, l, q in ev]) for p, v, n, ev in tracks]; x = midi(twice, bpm, gain=.5); n = round(beats * 60 / bpm * SR); y = x[n:2 * n]
    if len(y) < n: y = np.vstack([y, np.zeros((n - len(y), 2))])
    y = band(y, 32); r = np.sqrt((band(y.mean(1), 90) ** 2).mean()); y = y * (10 ** (target / 20) / r); return np.tanh(y * 1.05) / 1.05
def human(ev, sway=.008, loud=6): return [(max(0, b + R.normal(0, sway)), n, l, v + R.normal(0, loud)) for b, n, l, v in ev]
CH = {"C": (0, 4, 7), "F": (5, 9, 12), "G": (7, 11, 14), "Am": (9, 12, 16), "Em": (4, 7, 11), "D7": (2, 6, 12), "Dm": (2, 5, 9), "Bb": (10, 14, 17), "G7": (7, 11, 17), "E7": (4, 8, 14), "A7": (9, 13, 19), "Cm": (0, 3, 7), "Ab": (8, 12, 15), "Eb": (3, 7, 10), "Fm": (5, 8, 12), "B7": (11, 15, 21), "Db": (1, 5, 8)}
def music():
    M = {}; root = lambda c: min(CH[c]) % 12
    # 訓練日常：放克，走路的速度，小號有點臭屁
    bars = ["C", "C", "F", "C", "Am", "D7", "F", "G7", "C", "C", "F", "C", "F", "D7", "Dm", "G7"]; bass, gtr, vib, brs, mel, dr = [], [], [], [], [], []
    for i, c in enumerate(bars):
        o, r = i * 4, 36 + root(c) if root(c) < 8 else 24 + root(c)
        bass += [(o, r, .4, 112), (o + .75, r, .2, 90), (o + 1.5, r + 12, .3, 104), (o + 2, r + 7, .35, 102), (o + 2.75, r + 9 if c in ("C", "F", "G7", "D7") else r + 10, .2, 92), (o + 3.25, r + 12, .2, 100), (o + 3.5, r + 11 if i % 2 else r + 7, .4, 98)]
        ch = [60 + (n % 12) for n in CH[c]]
        for b, q in ((.5, 78), (1.25, 62), (1.5, 84), (2.5, 78), (3.25, 58), (3.5, 82)): gtr += [(o + b, n + (12 if n < 64 else 0), .12, q) for n in ch]
        if i % 4 in (1, 3) or i in (12, 13): brs += [(o + b, n, l, 100) for b, l in ((2.5, .2), (3, .45)) for n in ch]
        vib += [(o + b, n, .9, 64) for b in (0,) for n in ch]
        for b in range(4): dr += [(o + b, 42, .1, 78), (o + b + .5, 42 if b != 3 else 46, .1, 60 if b != 3 else 72)]
        dr += [(o, 36, .1, 116), (o + .75, 36, .1, 84), (o + 2.5, 36, .1, 104), (o + 1, 38, .1, 108), (o + 3, 38, .1, 110), (o + 1.75, 38, .1, 34), (o + 2.25, 38, .1, 38)] + ([(o + 3.5, 38, .1, 90), (o + 3.75, 45, .1, 96)] if i % 8 == 7 else [])
        if i % 8 == 0: dr += [(o, 49, 1, 78)]
    T1 = [(0, 67, .4), (.5, 72, .4), (1, 76, .9), (2.5, 74, .3), (3, 72, .7), (4, 67, .4), (4.5, 69, .4), (5, 72, 1.3), (8, 69, .4), (8.5, 72, .4), (9, 77, .9), (10.5, 76, .3), (11, 74, .7), (12, 76, .4), (12.5, 74, .4), (13, 72, 1.6), (16, 76, .4), (16.5, 76, .4), (17, 79, .9), (18.5, 76, .3), (19, 74, .7), (20, 72, .4), (20.5, 74, .4), (21, 78, 1.4), (24, 77, .7), (25, 76, .4), (25.5, 74, .4), (26, 72, .7), (27, 69, .7), (28, 71, .4), (28.5, 74, .4), (29, 77, .7), (30, 74, 1.2)]
    mel = [(b, n, l, 98) for b, n, l in T1]; ans = [(32 + b, n - 12, l, 88) for b, n, l in T1[:16]] + [(56, 74, .4, 90), (56.5, 77, .4, 92), (57, 81, 1, 96), (60, 79, .4, 92), (60.5, 77, .4, 90), (61, 74, .4, 90), (61.5, 71, .4, 90), (62, 74, 1, 94)]
    M["day"] = loop([(36, 118, 64, human(bass)), (28, 84, 34, human(gtr, .006)), (11, 70, 92, vib), (61, 84, 80, human(brs)), (59, 104, 58, human(mel)), (66, 92, 72, human(ans)), (-1, 108, 64, human(dr, .005))], 108, 16, -20), 108, 64
    # 對打：快、鼓點往前推，銅管吹主題
    bars = ["Am", "Am", "F", "G", "Am", "Am", "F", "E7", "Dm", "Am", "F", "C", "Dm", "F", "G", "E7"]; bass, gt, gt2, st, br, dr = [], [], [], [], [], []
    for i, c in enumerate(bars):
        o, r = i * 4, 36 + root(c) if root(c) < 5 else 24 + root(c)
        bass += [(o + b / 2, r + (12 if b in (3, 6) else 0), .42, 112 if b % 2 == 0 else 98) for b in range(8)]
        for b, l, q in ((0, .4, 112), (.75, .2, 92), (1.5, .4, 106), (2.5, .2, 92), (3, .4, 108), (3.5, .3, 98)): gt += [(o + b, r + k, l, q) for k in (12, 19, 24)]
        st += [(o + b / 4, 60 + (CH[c][(0, 1, 2, 1)[b % 4]] % 12) + 12 * (b % 8 > 3), .22, 76 + 12 * (b % 4 == 0)) for b in range(16)]
        if i % 2: br += [(o + b, 60 + n % 12, .2, 112) for b in (3, 3.5) for n in CH[c]]
        for b in range(4): dr += [(o + b, 42, .1, 96), (o + b + .5, 42, .1, 76)]
        dr += [(o, 36, .1, 124), (o + .5, 36, .1, 100), (o + 1.75, 36, .1, 92), (o + 2.5, 36, .1, 116), (o + 1, 38, .1, 120), (o + 3, 38, .1, 122)]
        if i % 4 == 3: dr += [(o + 3 + k / 4, (48, 47, 45, 43)[k], .1, 108 + 5 * k) for k in range(4)]
        if i % 4 == 0: dr += [(o, 49, 1, 108)]
    T2 = [(0, 69, .7), (.75, 72, .5), (1.5, 76, 1.8), (4, 74, .4), (4.5, 72, .4), (5, 74, .4), (5.5, 76, 1.9), (8, 77, .7), (8.75, 76, .5), (9.5, 72, 1.6), (12, 74, .4), (12.5, 76, .4), (13, 79, 1.2), (14.5, 74, 1), (16, 69, .7), (16.75, 72, .5), (17.5, 76, 1.8), (20, 79, .4), (20.5, 76, .4), (21, 81, 2.4), (24, 77, .7), (24.75, 81, .5), (25.5, 77, 1.6), (28, 76, .7), (28.75, 74, .5), (29.5, 71, .4), (30, 68, 1.4)]
    lead = [(b, n, l, 112) for b, n, l in T2]; low = [(32, 65, 1.4, 100), (33.5, 69, .4, 100), (34, 74, 1.8, 108), (36, 72, 1.4, 104), (37.5, 69, .4, 100), (38, 76, 1.8, 108), (40, 77, .9, 108), (41, 76, .9, 106), (42, 72, 1.8, 106), (44, 79, 1.4, 112), (45.5, 76, .4, 104), (46, 72, 1.6, 106), (48, 74, .7, 108), (48.75, 77, .7, 110), (49.5, 81, 2, 116), (52, 81, .7, 114), (52.75, 77, .7, 110), (53.5, 72, 2, 106), (56, 79, .7, 114), (56.75, 83, .7, 116), (57.5, 86, 2, 120), (60, 83, 1.4, 118), (61.5, 80, 1, 114), (62.5, 76, 1.2, 110)]
    M["fight"] = loop([(34, 120, 64, human(bass, .004)), (29, 74, 26, human(gt, .006)), (30, 62, 102, human(gt, .009)), (48, 74, 70, st), (61, 100, 52, human(lead + low)), (56, 84, 78, human([(b, n + 0, l, v - 6) for b, n, l, v in lead + low], .01)), (61, 90, 84, human(br)), (-1, 116, 64, human(dr, .004))], 140, 16, -18), 140, 64
    # 魔王：低音銅管＋定音鼓，半音往上逼
    bars = ["Cm", "Cm", "Db", "Cm", "Cm", "Ab", "Fm", "G7", "Cm", "Eb", "Db", "Cm", "Ab", "Fm", "G7", "G7"]; bass, st, lo, hi, dr, tim, ch = [], [], [], [], [], [], []
    for i, c in enumerate(bars):
        o, r = i * 4, 36 + root(c) if root(c) < 7 else 24 + root(c)
        bass += [(o + b / 2, r, .3, 116 if b in (0, 3, 6) else 88) for b in range(8)]; st += [(o + b, 48 + k, .28, 112 if b in (0, 1.5, 3) else 84) for b in (0, .5, 1, 1.5, 2, 2.5, 3, 3.5) for k in (root(c), root(c) + 12, root(c) + (7 if c not in ("G7",) else 4))]
        lo += [(o + b, r + 12, l, 116) for b, l in ((0, 1.3), (1.5, 1.3), (3, .8))]; ch += [(o, 60 + n % 12, 3.8, 78) for n in CH[c]]
        tim += [(o, r + 12 if r < 36 else r, .5, 120), (o + 1.5, r + 12 if r < 36 else r, .5, 104), (o + 3, r + 12 if r < 36 else r, .5, 110)] + ([(o + 3 + k / 4, 43, .2, 84 + 10 * k) for k in range(4)] if i % 4 == 3 else [])
        dr += [(o, 36, .1, 124), (o + 1.5, 36, .1, 110), (o + 3, 36, .1, 112), (o + 2, 38, .1, 122)] + [(o + b / 2, 51 if i > 7 else 42, .1, 88 - 14 * (b % 2)) for b in range(8)] + ([(o, 57, 1, 112)] if i % 4 == 0 else []) + ([(o + 3.5, 38, .1, 104), (o + 3.75, 38, .1, 114)] if i % 4 == 3 else [])
    T3 = [(0, 72, 1.4), (1.5, 75, 1.4), (3, 79, .9), (4, 78, 2), (6, 75, 1.8), (8, 77, 1.4), (9.5, 80, 1.4), (11, 77, .9), (12, 75, 3), (16, 72, 1.4), (17.5, 75, 1.4), (19, 79, .9), (20, 80, 2), (22, 84, 1.8), (24, 80, 1.4), (25.5, 77, 1.4), (27, 80, .9), (28, 79, 2.5), (30.5, 74, 1.3), (32, 75, .7), (32.75, 79, .7), (33.5, 84, 2.2), (36, 87, 1.4), (37.5, 82, 2.2), (40, 85, 1.4), (41.5, 80, 1.4), (43, 77, .9), (44, 79, 3.4), (48, 84, 1.4), (49.5, 80, 2.3), (52, 80, .9), (53, 77, .9), (54, 72, 1.8), (56, 74, .9), (57, 77, .9), (58, 79, .9), (59, 83, .9), (60, 86, 1.9), (62, 83, 1.8)]
    hi = [(b, n - 12, l, 114) for b, n, l in T3]
    M["boss"] = loop([(33, 118, 64, human(bass, .003)), (48, 98, 44, human(st, .004)), (58, 108, 72, human(lo)), (57, 92, 80, human(lo)), (60, 100, 46, human(hi)), (56, 88, 82, human([(b, n + 12, l, v - 12) for b, n, l, v in hi if b >= 32])), (52, 58, 64, ch), (47, 122, 64, tim), (-1, 108, 64, human(dr, .004))], 126, 16, -18), 126, 64
    return M

# ── 打包 ──（開頭是 JSON 目錄，後面接 mp3）
def mp3(x, rate):
    x = np.asarray(x); ch = 1 if x.ndim == 1 else 2
    return subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", str(ch), "-i", "-", "-c:a", "libmp3lame", "-b:a", rate, "-f", "mp3", "-"], input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
def pack(path, items):
    head, body = [], b""
    for info, data in items: head.append({**info, "at": len(body), "size": len(data)}); body += data
    j = json.dumps(head, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4); open(path, "wb").write(struct.pack("<I", len(j)) + j + body); print(os.path.basename(path), len(items), "個", round(os.path.getsize(path) / 1024), "KB")
if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); what = sys.argv[1] if len(sys.argv) > 1 else "all"; wav = os.environ.get("WAV")
    with ThreadPoolExecutor(4) as pool:
        if what in ("all", "sfx"):
            flat = [(k, i, x) for k, l in sfx().items() for i, x in enumerate(l)]; pack(OUT + "/sfx.bin", list(zip([{"id": k, "sec": round(len(x) / SR, 4)} for k, i, x in flat], pool.map(lambda a: mp3(a[2], "128k" if a[2].ndim == 2 else "80k"), flat))))
            if wav: np.savez(wav + "/sfx.npz", **{f"{k}.{i}": x for k, i, x in flat})
        if what in ("all", "music"):
            m = music(); pack(OUT + "/music.bin", list(zip([{"id": k, "sec": round(len(x) / SR, 5), "bpm": b} for k, (x, b, n) in m.items()], pool.map(lambda a: mp3(np.vstack([a[0][-SR // 10:], a[0], a[0][:SR // 5]]), "112k"), m.values()))))
            if wav: np.savez(wav + "/music.npz", **{k: x for k, (x, b, n) in m.items()})
