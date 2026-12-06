#!/usr/bin/env python3
"""
Project Master Audio Mixer: Narration + Procedural SFX + Procedural Music Bed.

Pemakaian:
  python scripts/build_mix.py --spec <spec.json> --result <result.json>

Menghasilkan WAV 48 kHz stereo 24-bit ternormalisasi BS.1770-4 (default -15 LUFS, TP <= -1.2 dBTP),
dengan auto-ducking musik & SFX mengikuti envelope narasi.
"""
import argparse
import json
import math
import os
import subprocess
import sys
import tempfile

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "skill", "templates", "audio"))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dsp import (  # noqa: E402
    SR,
    bp,
    colored,
    convolve_st,
    dbg,
    hp,
    integrated,
    lp,
    make_ir,
    ns,
    pan,
    read_wav,
    st,
    true_peak,
    tt,
    write_wav,
)
from media_info import get_ffmpeg  # noqa: E402

RNG = np.random.default_rng(2026)
CEIL_DBTP = -1.2


# ---------------------------------------------------------------- SFX Synth
def sfx_whoosh(dur=0.36, center_freq=720.0, pan_pos=0.0):
    t = tt(dur)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    noise = colored(len(t), RNG, -2.2)
    w = bp(noise, max(80, center_freq * 0.45), min(SR * 0.45, center_freq * 1.9)) * env
    return pan(w * 0.8, pan_pos)


def sfx_impact(dur=0.34, f0=120.0, f1=38.0):
    n = ns(dur)
    t = t_arr = np.arange(n) / SR
    env = np.exp(-t_arr * 14.0)
    f_inst = f1 + (f0 - f1) * np.exp(-t * 28.0)
    phi = 2 * np.pi * np.cumsum(f_inst) / SR
    sine = np.sin(phi) * env
    click = np.exp(-t * 180.0) * colored(n, RNG, 2.0)
    return st(sine * 0.85 + click * 0.22)


def sfx_pop(dur=0.16):
    t = tt(dur)
    f = 420 * np.exp(t * 9.0) + 180
    phi = 2 * np.pi * np.cumsum(f) / SR
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.6 * np.exp(-t * 8)
    return st(np.sin(phi) * env * 0.65)


def sfx_chime(dur=1.15, f0=1174.66):
    n = ns(dur)
    t = np.arange(n) / SR
    strike = np.exp(-t * 140.0) * colored(n, RNG, 5.0) * 0.22
    m1 = np.sin(2 * np.pi * f0 * t) * np.exp(-t * 3.4)
    m2 = np.sin(2 * np.pi * f0 * 2.01 * t) * np.exp(-t * 5.0) * 0.38
    m3 = np.sin(2 * np.pi * f0 * 2.99 * t) * np.exp(-t * 7.0) * 0.18
    return pan((strike + m1 + m2 + m3) * 0.55, 0.15)


def sfx_cash(dur=0.85):
    n = ns(dur)
    t = np.arange(n) / SR
    mech = np.exp(-t * 80.0) * colored(n, RNG, 2.0) * 0.45
    b1 = np.sin(2 * np.pi * 1760 * t) * np.exp(-t * 6.5) * 0.45
    b2 = np.sin(2 * np.pi * 2637 * t) * np.exp(-t * 8.5) * 0.35
    coins = lp(colored(n, RNG, 4.0), 5500) * np.exp(-t * 9.0) * 0.25
    return pan(mech + b1 + b2 + coins, -0.15)


def sfx_beep(dur=0.28, f=1320.0):
    t = tt(dur)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5
    tone = np.sin(2 * np.pi * f * t) * env * 0.4
    chirp = np.sin(2 * np.pi * (f * 1.5) * t) * (env**2) * 0.15
    return pan(tone + chirp, 0.2)


def sfx_flash(dur=0.95):
    t = tt(dur)
    out = np.zeros(len(t))
    n_rise = int(0.45 * SR)
    t_rise = t[:n_rise]
    rise_env = (t_rise / 0.45) ** 3
    out[:n_rise] += bp(colored(n_rise, RNG, -2.0), 350, 2400) * rise_env * 0.65
    n_tail = len(t) - n_rise
    t_tail = np.arange(n_tail) / SR
    tail_env = np.exp(-t_tail * 4.5)
    sub = np.sin(2 * np.pi * (55 * np.exp(-t_tail * 8.0)) * t_tail) * tail_env * 0.85
    out[n_rise:] += sub
    return st(out)


def render_sfx_kind(kind: str, idx: int, pan_pos: float):
    if kind == "whoosh":
        return sfx_whoosh(0.32 + (idx % 3) * 0.04, 600 + (idx % 4) * 140, pan_pos)
    if kind == "impact":
        return sfx_impact(0.32, 125, 36)
    if kind == "pop":
        return sfx_pop()
    if kind == "chime":
        return sfx_chime(1.1, [1046.5, 1174.66, 1318.5][idx % 3])
    if kind == "cash":
        return sfx_cash()
    if kind == "beep":
        return sfx_beep(0.26, 1200 + (idx % 4) * 180)
    if kind == "flash":
        return sfx_flash()
    return None


# ---------------------------------------------------------------- Procedural Music
def mtof(m):
    return 440.0 * (2.0 ** ((m - 69) / 12.0))


def pluck_note(midi, dur=0.55, vel=0.5, warm=2400.0):
    f = mtof(midi)
    t = tt(dur)
    env = np.exp(-t * 5.5) * np.minimum(1.0, t / 0.004)
    sig = (
        np.sin(2 * np.pi * f * t) * 0.6
        + np.sin(2 * np.pi * 2 * f * t) * 0.22 * np.exp(-t * 6)
        + np.sin(2 * np.pi * 3 * f * t) * 0.1 * np.exp(-t * 10)
    )
    return lp(sig * env * vel, warm)


def bass_note(midi, dur=0.42, vel=0.5):
    f = mtof(midi)
    t = tt(dur)
    env = np.exp(-t * 4.0) * np.minimum(1.0, t / 0.008)
    sig = np.sin(2 * np.pi * f * t) * 0.8 + np.sin(2 * np.pi * 2 * f * t) * 0.18
    return lp(sig * env * vel, 600)


def pad_chord(midis, dur, vel=0.25, warm=1100.0):
    t = tt(dur)
    att = np.minimum(1.0, t / 0.35)
    rel = np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.45))
    env = att * rel
    acc = np.zeros_like(t)
    for m in midis:
        f = mtof(m)
        for det in (-4, 3):
            fd = f * (2 ** (det / 1200.0))
            acc += np.sin(2 * np.pi * fd * t) + 0.3 * np.sin(2 * np.pi * 2 * fd * t)
    acc /= max(1, len(midis) * 2.6)
    return lp(acc * env * vel, warm)


def soft_kick(dur=0.18, vel=0.35):
    t = tt(dur)
    f = 48 + 75 * np.exp(-t * 30)
    phi = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(phi) * np.exp(-t * 20) * vel


def shaker(dur=0.08, vel=0.08):
    n = ns(dur)
    t = np.arange(n) / SR
    return hp(colored(n, RNG, 1.5), 5000) * np.exp(-t * 55) * vel


def synth_music(total_sec: float, mood: str):
    N = ns(total_sec)
    bed = np.zeros((2, N))
    reverb_send = np.zeros((2, N))

    def put(w, start_s, pan_p=0.0, wet=0.18):
        if w.ndim == 1:
            s = pan(w, pan_p)
        else:
            s = w
        i0 = max(0, ns(start_s))
        if i0 >= N:
            return
        L = min(N - i0, s.shape[1])
        bed[:, i0 : i0 + L] += s[:, :L]
        reverb_send[:, i0 : i0 + L] += s[:, :L] * wet

    if mood == "dramatic":
        bpm = 92.0
        chords = [[50, 53, 57, 62], [46, 50, 53, 58], [43, 46, 50, 55], [45, 49, 52, 57]]
        arp = [62, 65, 69, 74, 69, 65, 72, 69]
        base_root = 38
    elif mood == "chill":
        bpm = 82.0
        chords = [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 55]]
        arp = [72, 76, 79, 83, 79, 76, 74, 71]
        base_root = 36
    else:  # upbeat
        bpm = 108.0
        chords = [[48, 52, 55, 60], [43, 47, 50, 55], [45, 48, 52, 57], [41, 45, 48, 53]]
        arp = [72, 76, 79, 76, 74, 79, 81, 79]
        base_root = 36

    beat = 60.0 / bpm
    bar = beat * 4
    n_bars = int(math.ceil(total_sec / bar)) + 1

    for b in range(n_bars):
        t0 = b * bar
        ch = chords[b % len(chords)]
        put(pad_chord(ch, min(bar + 0.25, max(0.1, total_sec - t0)), vel=0.22 if mood != "dramatic" else 0.3), t0, 0.0, wet=0.25)
        root = base_root + [0, 7, 9, 5][b % 4]
        for k in range(4):
            tb = t0 + k * beat
            if tb >= total_sec:
                break
            put(bass_note(root if k % 2 == 0 else root + 7, beat * 0.85, vel=0.32), tb, 0.0, wet=0.02)
            if mood == "upbeat":
                put(soft_kick(vel=0.26 if k % 2 == 0 else 0.16), tb, 0.0, wet=0.0)
            put(shaker(vel=0.05 if k % 2 == 0 else 0.08), tb + beat * 0.5, 0.25 if k % 2 else -0.25, wet=0.05)
            if mood == "dramatic" and k == 0:
                put(sfx_impact(0.45, 90, 42)[0] * 0.12, tb, 0.0, wet=0.2)
        if mood != "dramatic" or b % 2 == 0:
            for s in range(8):
                ts = t0 + s * (beat / 2)
                if ts >= total_sec:
                    break
                if mood == "chill" and s % 2 == 1:
                    continue
                note = arp[(s + b * 2) % len(arp)] + (ch[0] - 48)
                vel = 0.16 if s % 2 == 0 else 0.11
                put(pluck_note(note, 0.6, vel=vel, warm=2200 if mood == "upbeat" else 1500), ts, -0.3 if s % 2 == 0 else 0.3, wet=0.3)

    ir = make_ir(1.4, seed=99, length=1.2, pre=0.015)
    wet_sig = convolve_st(reverb_send, ir)
    music = bed + wet_sig * 0.22
    # Fade in 0.25s & fade out 0.9s
    fi = min(N, ns(0.25))
    fo = min(N, ns(0.9))
    if fi > 0:
        music[:, :fi] *= np.linspace(0, 1, fi)
    if fo > 0:
        music[:, -fo:] *= np.linspace(1, 0, fo)
    return lp(music, 9000)


# ---------------------------------------------------------------- IO & Ducking
def load_voice_48k(path: str, N: int):
    if not path or not os.path.exists(path):
        return np.zeros((2, N))
    ff = get_ffmpeg()
    fd, tmp_wav = tempfile.mkstemp(suffix="_voice48k.wav")
    os.close(fd)
    try:
        subprocess.run(
            [ff, "-y", "-hide_banner", "-loglevel", "error", "-i", path, "-ar", str(SR), "-ac", "2", tmp_wav],
            check=True,
            capture_output=True,
        )
        x, _sr = read_wav(tmp_wav)
    finally:
        try:
            os.remove(tmp_wav)
        except OSError:
            pass
    out = np.zeros((2, N))
    m = min(N, x.shape[1])
    out[:, :m] = x[:, :m]
    return out


CTRL_SR = 1000  # control-rate 1 kHz untuk envelope gain (cepat & halus)


def smooth_env_ctrl(x: np.ndarray, att_s: float, rel_s: float):
    a_att = math.exp(-1.0 / max(1.0, att_s * CTRL_SR))
    a_rel = math.exp(-1.0 / max(1.0, rel_s * CTRL_SR))
    out = np.empty_like(x)
    cur = float(x[0]) if len(x) else 0.0
    for i in range(len(x)):
        v = float(x[i])
        coef = a_att if v > cur else a_rel
        cur = coef * cur + (1.0 - coef) * v
        out[i] = cur
    return out


def _to_blocks(x: np.ndarray):
    blk = SR // CTRL_SR
    n_blk = int(math.ceil(len(x) / blk))
    padded = np.pad(x, (0, n_blk * blk - len(x)))
    return padded.reshape(n_blk, blk), blk


def _from_blocks(b: np.ndarray, blk: int, length: int):
    # Linear interpolation antar titik kontrol 1 kHz -> bebas zipper noise
    xp = np.arange(len(b)) * blk + blk * 0.5
    xi = np.arange(length)
    return np.interp(xi, xp, b).astype(np.float64)


def voice_activity_envelope(voice: np.ndarray):
    mono = np.max(np.abs(voice), axis=0)
    blocks, blk = _to_blocks(mono)
    rms = np.sqrt(np.mean(blocks**2, axis=1))
    active = np.clip((rms - 0.008) / 0.03, 0.0, 1.0)
    env = smooth_env_ctrl(active, 0.04, 0.38)
    return _from_blocks(env, blk, mono.shape[0])


def lookahead_limit(x: np.ndarray, ceil_db: float = CEIL_DBTP):
    from scipy.ndimage import minimum_filter1d

    ceil = dbg(ceil_db)
    peak = np.max(np.abs(x), axis=0)
    blocks, blk = _to_blocks(peak)
    blk_peak = np.max(blocks, axis=1)
    need = np.minimum(1.0, ceil / np.maximum(blk_peak, 1e-9))
    need = minimum_filter1d(need, size=9)
    gain_ctrl = smooth_env_ctrl(need, 0.001, 0.08)
    gain = _from_blocks(gain_ctrl, blk, x.shape[1])
    y = x * gain
    return np.clip(y, -ceil, ceil)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True)
    ap.add_argument("--result", required=True)
    args = ap.parse_args()

    with open(args.spec, "r", encoding="utf-8") as f:
        spec = json.load(f)

    total_sec = max(0.5, float(spec.get("totalSec", 10.0)))
    N = ns(total_sec)
    voice_path = spec.get("voicePath")
    out_path = spec["outPath"]
    sfx_enabled = bool(spec.get("sfxEnabled", True))
    music_enabled = bool(spec.get("musicEnabled", True))
    sfx_db = float(spec.get("sfxVolumeDb", -5.5))
    music_db = float(spec.get("musicVolumeDb", -17.0))
    voice_db = float(spec.get("voiceVolumeDb", 0.0))
    target_lufs = float(spec.get("targetLufs", -15.0))
    mood = spec.get("musicMood") or "upbeat"
    events = spec.get("events") or []

    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    voice = load_voice_48k(voice_path, N) * dbg(voice_db)
    act = voice_activity_envelope(voice) if np.max(np.abs(voice)) > 1e-5 else np.zeros(N)

    # SFX track
    sfx = np.zeros((2, N))
    placed_count = 0
    if sfx_enabled:
        for idx, ev in enumerate(events):
            w = render_sfx_kind(ev.get("kind", "whoosh"), idx, float(ev.get("pan", 0.0)))
            if w is None:
                continue
            t0 = max(0.0, float(ev.get("timeSec", 0.0)))
            i0 = ns(t0)
            if i0 >= N:
                continue
            L = min(N - i0, w.shape[1])
            g = dbg(float(ev.get("gainDb", -4.0)))
            sfx[:, i0 : i0 + L] += w[:, :L] * g
            placed_count += 1

    # Music track
    music = synth_music(total_sec, mood) if music_enabled else np.zeros((2, N))

    # Auto-ducking: music turun ~7 dB & SFX turun ~2 dB ketika narasi aktif
    music_duck = dbg(-7.0 * act)
    sfx_duck = dbg(-2.0 * act)
    mix = voice + music * music_duck * dbg(music_db) + sfx * sfx_duck * dbg(sfx_db)

    lufs_before = integrated(mix)
    if np.isfinite(lufs_before) and np.max(np.abs(mix)) > 1e-7:
        norm = mix * dbg(target_lufs - lufs_before)
    else:
        norm = mix
    norm = lookahead_limit(norm, CEIL_DBTP)
    lufs_after = integrated(norm)
    tp_db = true_peak(norm)
    if tp_db > CEIL_DBTP + 0.1:
        norm *= dbg(CEIL_DBTP - tp_db)
        tp_db = true_peak(norm)

    write_wav(out_path, norm, bits=24)
    res = {
        "ok": True,
        "outPath": out_path,
        "durationSec": round(N / SR, 3),
        "sampleRate": SR,
        "lufsBefore": round(float(lufs_before), 2) if np.isfinite(lufs_before) else None,
        "lufsAfter": round(float(integrated(norm)), 2) if np.isfinite(integrated(norm)) else None,
        "truePeakDbtp": round(float(true_peak(norm)), 2),
        "sfxEventsPlaced": placed_count,
        "hasVoice": bool(voice_path and np.max(np.abs(voice)) > 1e-6),
        "hasMusic": music_enabled,
        "sizeBytes": os.path.getsize(out_path),
    }
    with open(args.result, "w", encoding="utf-8") as rf:
        json.dump(res, rf, ensure_ascii=False, indent=2)
    print(json.dumps(res))


if __name__ == "__main__":
    main()
