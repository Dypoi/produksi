#!/usr/bin/env python3
"""
Mesin Text-to-Speech + Word Timings untuk Studio Produksi 2D-in-3D.

Pemakaian:
  python scripts/tts_engine.py --job <job.json> --result <result.json>
  python scripts/tts_engine.py --list-voices edge

Provider:
  - edge       : Microsoft Edge Neural TTS (gratis, WordBoundary presisi)
  - elevenlabs : ElevenLabs /with-timestamps (alignment karakter -> kata)
  - google     : Google Cloud TTS (SSML <mark> timepoints)
  - openai     : OpenAI Audio Speech (timing kata proporsional thd durasi audio)
  - local      : Offline Windows SAPI (PowerShell System.Speech) / espeak-ng / espeak
"""
import argparse
import asyncio
import base64
import html
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from media_info import audio_info, get_ffmpeg  # noqa: E402

CURATED_VOICES = [
    # Edge Neural Indonesia & Internasional populer
    {"provider": "edge", "id": "id-ID-ArdiNeural", "name": "Ardi — Pria Indonesia (Neural)", "lang": "id-ID", "gender": "male"},
    {"provider": "edge", "id": "id-ID-GadisNeural", "name": "Gadis — Wanita Indonesia (Neural)", "lang": "id-ID", "gender": "female"},
    {"provider": "edge", "id": "jv-ID-DimasNeural", "name": "Dimas — Bahasa Jawa Pria", "lang": "jv-ID", "gender": "male"},
    {"provider": "edge", "id": "jv-ID-SitiNeural", "name": "Siti — Bahasa Jawa Wanita", "lang": "jv-ID", "gender": "female"},
    {"provider": "edge", "id": "su-ID-JajangNeural", "name": "Jajang — Bahasa Sunda Pria", "lang": "su-ID", "gender": "male"},
    {"provider": "edge", "id": "su-ID-TutiNeural", "name": "Tuti — Bahasa Sunda Wanita", "lang": "su-ID", "gender": "female"},
    {"provider": "edge", "id": "en-US-GuyNeural", "name": "Guy — English US Pria (Storyteller)", "lang": "en-US", "gender": "male"},
    {"provider": "edge", "id": "en-US-ChristopherNeural", "name": "Christopher — English US Deep", "lang": "en-US", "gender": "male"},
    {"provider": "edge", "id": "en-US-AriaNeural", "name": "Aria — English US Wanita", "lang": "en-US", "gender": "female"},
    {"provider": "edge", "id": "en-US-AndrewNeural", "name": "Andrew — English US Warm", "lang": "en-US", "gender": "male"},
    # ElevenLabs default voices
    {"provider": "elevenlabs", "id": "21m00Tcm4TlvDq8ikWAM", "name": "Rachel — Calm Narration", "lang": "multilingual", "gender": "female"},
    {"provider": "elevenlabs", "id": "pNInz6obpgDQGcFmaJgB", "name": "Adam — Deep Male", "lang": "multilingual", "gender": "male"},
    {"provider": "elevenlabs", "id": "EXAVITQu4vr4xnSDxMaL", "name": "Sarah — Soft Storyteller", "lang": "multilingual", "gender": "female"},
    {"provider": "elevenlabs", "id": "ErXwobaYiN019PkySvjV", "name": "Antoni — Well-rounded Male", "lang": "multilingual", "gender": "male"},
    # OpenAI
    {"provider": "openai", "id": "alloy", "name": "Alloy — Neutral", "lang": "multilingual", "gender": "neutral"},
    {"provider": "openai", "id": "onyx", "name": "Onyx — Deep Male", "lang": "multilingual", "gender": "male"},
    {"provider": "openai", "id": "nova", "name": "Nova — Energetic Female", "lang": "multilingual", "gender": "female"},
    {"provider": "openai", "id": "echo", "name": "Echo — Warm Male", "lang": "multilingual", "gender": "male"},
    {"provider": "openai", "id": "fable", "name": "Fable — British Storyteller", "lang": "multilingual", "gender": "male"},
    {"provider": "openai", "id": "shimmer", "name": "Shimmer — Clear Female", "lang": "multilingual", "gender": "female"},
    # Google Cloud TTS
    {"provider": "google", "id": "id-ID-Wavenet-A", "name": "Google ID Wavenet A (Pria)", "lang": "id-ID", "gender": "male"},
    {"provider": "google", "id": "id-ID-Wavenet-B", "name": "Google ID Wavenet B (Wanita)", "lang": "id-ID", "gender": "female"},
    {"provider": "google", "id": "id-ID-Chirp3-HD-Charon", "name": "Google ID Chirp3 HD Charon (Pria)", "lang": "id-ID", "gender": "male"},
    {"provider": "google", "id": "id-ID-Chirp3-HD-Kore", "name": "Google ID Chirp3 HD Kore (Wanita)", "lang": "id-ID", "gender": "female"},
    # Lokal offline
    {"provider": "local", "id": "auto", "name": "Suara Offline Sistem (Windows SAPI / espeak)", "lang": "id-ID", "gender": "auto"},
]


def http_post_json(url: str, payload: dict, headers: dict, timeout=120):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="POST")
    req.add_header("Content-Type", "application/json")
    for k, v in headers.items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")[:600]
        raise RuntimeError(f"HTTP {e.code} dari layanan TTS: {body}") from e


async def synth_edge(text: str, voice: str, rate: str, pitch: str, out_audio: str):
    import edge_tts

    comm = edge_tts.Communicate(text, voice, rate=rate or "+0%", pitch=pitch or "+0Hz")
    words = []
    with open(out_audio, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 10_000_000.0
                dur = chunk["duration"] / 10_000_000.0
                words.append(
                    {
                        "text": chunk["text"].strip(),
                        "start": round(start, 3),
                        "end": round(start + dur, 3),
                    }
                )
    return [w for w in words if w["text"]]


def synth_elevenlabs(text: str, voice: str, api_key: str, out_audio: str):
    if not api_key:
        raise RuntimeError("API Key ElevenLabs belum diisi di halaman Pengaturan / .env (ELEVENLABS_API_KEY).")
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_128"
    res = http_post_json(
        url,
        {
            "text": text,
            "model_id": "eleven_multilingual_v2",
            "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
        },
        {"xi-api-key": api_key},
    )
    audio_bytes = base64.b64decode(res["audio_base64"])
    with open(out_audio, "wb") as f:
        f.write(audio_bytes)

    align = res.get("alignment") or {}
    chars = align.get("characters") or []
    starts = align.get("character_start_times_seconds") or []
    ends = align.get("character_end_times_seconds") or []
    words = []
    buf = ""
    w_start = None
    w_end = None
    for ch, st, en in zip(chars, starts, ends):
        if ch.isspace():
            if buf:
                words.append({"text": buf, "start": round(float(w_start), 3), "end": round(float(w_end), 3)})
            buf = ""
            w_start = None
            w_end = None
        else:
            if w_start is None:
                w_start = st
            w_end = en
            buf += ch
    if buf:
        words.append({"text": buf, "start": round(float(w_start), 3), "end": round(float(w_end), 3)})
    return words


def synth_google(text: str, voice: str, lang: str, api_key: str, out_audio: str):
    if not api_key:
        raise RuntimeError("API Key Google Cloud TTS belum diisi (GOOGLE_TTS_API_KEY).")
    tokens = text.split()
    ssml_parts = ["<speak>"]
    for i, tok in enumerate(tokens):
        ssml_parts.append(f'<mark name="w{i}"/>{html.escape(tok)} ')
    ssml_parts.append("</speak>")
    res = http_post_json(
        f"https://texttospeech.googleapis.com/v1/text:synthesize?key={urllib.parse.quote(api_key)}",
        {
            "input": {"ssml": "".join(ssml_parts)},
            "voice": {"languageCode": lang or "id-ID", "name": voice},
            "audioConfig": {"audioEncoding": "MP3"},
            "enableTimePointing": ["SSML_MARK"],
        },
        {},
    )
    with open(out_audio, "wb") as f:
        f.write(base64.b64decode(res["audioContent"]))
    marks = {tp["markName"]: float(tp.get("timeSeconds", 0.0)) for tp in res.get("timepoints", [])}
    dur = audio_info(out_audio)["durationSec"]
    words = []
    for i, tok in enumerate(tokens):
        st = marks.get(f"w{i}", 0.0)
        en = marks.get(f"w{i+1}", dur)
        words.append({"text": tok, "start": round(st, 3), "end": round(max(st + 0.08, en - 0.02), 3)})
    return words


def synth_openai(text: str, voice: str, api_key: str, out_audio: str):
    if not api_key:
        raise RuntimeError("API Key OpenAI belum diisi (OPENAI_API_KEY).")
    req = urllib.request.Request(
        "https://api.openai.com/v1/audio/speech",
        data=json.dumps({"model": "gpt-4o-mini-tts", "voice": voice, "input": text, "response_format": "mp3"}).encode("utf-8"),
        method="POST",
    )
    req.add_header("Authorization", f"Bearer {api_key}")
    req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=180) as resp:
        with open(out_audio, "wb") as f:
            f.write(resp.read())
    return []


def synth_local(text: str, voice: str, rate: str, out_audio: str):
    """Fallback offline: Windows SAPI (built-in Windows) atau espeak/espeak-ng (Linux/macOS)."""
    tmp_wav = out_audio + ".local.wav"
    rate_pct = 0
    m = re.match(r"([+-]?\d+)%", rate or "")
    if m:
        rate_pct = int(m.group(1))

    if platform.system() == "Windows":
        ps_script = (
            "Add-Type -AssemblyName System.Speech; "
            "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
            f"$s.Rate = {max(-10, min(10, round(rate_pct / 10)))}; "
        )
        if voice and voice not in ("auto", "default"):
            ps_script += f"$s.SelectVoice('{voice}'); "
        ps_script += (
            f"$s.SetOutputToWaveFile('{tmp_wav}'); "
            f"$s.Speak([System.IO.File]::ReadAllText('{out_audio}.txt', [System.Text.Encoding]::UTF8)); "
            "$s.Dispose();"
        )
        with open(out_audio + ".txt", "w", encoding="utf-8") as tf:
            tf.write(text)
        subprocess.run(["powershell", "-NoProfile", "-Command", ps_script], check=True, capture_output=True)
        try:
            os.remove(out_audio + ".txt")
        except OSError:
            pass
    else:
        exe = shutil.which("espeak-ng") or shutil.which("espeak")
        if not exe:
            raise RuntimeError(
                "Mesin TTS offline tidak ditemukan. Gunakan provider 'Edge Neural (Gratis)' saat online, "
                "isi API Key ElevenLabs/OpenAI/Google, upload file narasi MP3/WAV sendiri, "
                "atau instal espeak-ng (sudo apt install espeak-ng)."
            )
        speed = max(80, min(450, int(165 * (1 + rate_pct / 100.0))))
        lang = "id" if voice in ("auto", "id", "id-ID") else voice
        subprocess.run([exe, "-v", lang, "-s", str(speed), "-w", tmp_wav, text], check=True, capture_output=True)

    if out_audio.lower().endswith(".wav"):
        os.replace(tmp_wav, out_audio)
    else:
        ff = get_ffmpeg()
        subprocess.run(
            [ff, "-y", "-hide_banner", "-loglevel", "error", "-i", tmp_wav, "-codec:a", "libmp3lame", "-q:a", "4", out_audio],
            check=True,
            capture_output=True,
        )
        try:
            os.remove(tmp_wav)
        except OSError:
            pass
    return []


def estimate_words(text: str, duration: float):
    tokens = text.split()
    if not tokens or duration <= 0:
        return []
    weights = []
    for t in tokens:
        clean = re.sub(r"[^a-zA-Z0-9]", "", t)
        w = max(1.5, len(clean) * 0.55)
        if re.search(r"[.!?]$", t):
            w += 2.2
        elif re.search(r"[,;:]$", t):
            w += 1.1
        weights.append(w)
    total_w = sum(weights)
    usable = max(0.3, duration - 0.12)
    cursor = 0.06
    out = []
    for tok, w in zip(tokens, weights):
        d = (w / total_w) * usable
        out.append({"text": tok, "start": round(cursor, 3), "end": round(cursor + d, 3)})
        cursor += d
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--job")
    ap.add_argument("--result")
    ap.add_argument("--list-voices", action="store_true")
    args = ap.parse_args()

    if args.list_voices:
        local_ok = platform.system() == "Windows" or bool(shutil.which("espeak-ng") or shutil.which("espeak"))
        print(json.dumps({"voices": CURATED_VOICES, "localAvailable": local_ok}))
        return

    if not args.job:
        print("job file required", file=sys.stderr)
        sys.exit(2)

    with open(args.job, "r", encoding="utf-8") as f:
        job = json.load(f)

    provider = job.get("provider", "edge")
    text = (job.get("text") or "").strip()
    voice = job.get("voiceId") or "id-ID-ArdiNeural"
    rate = job.get("rate") or "+0%"
    pitch = job.get("pitch") or "+0Hz"
    lang = job.get("language") or "id-ID"
    out_audio = job["outAudio"]
    out_words = job["outWords"]
    api_key = job.get("apiKey") or ""

    if not text:
        raise RuntimeError("Naskah kosong — isi naskah terlebih dahulu sebelum membuat narasi.")

    os.makedirs(os.path.dirname(out_audio), exist_ok=True)
    os.makedirs(os.path.dirname(out_words), exist_ok=True)

    try:
        if provider == "edge":
            words = asyncio.run(synth_edge(text, voice, rate, pitch, out_audio))
        elif provider == "elevenlabs":
            words = synth_elevenlabs(text, voice, api_key, out_audio)
        elif provider == "google":
            words = synth_google(text, voice, lang, api_key, out_audio)
        elif provider == "openai":
            words = synth_openai(text, voice, api_key, out_audio)
        elif provider == "local":
            words = synth_local(text, voice, rate, out_audio)
        else:
            raise RuntimeError(f"Provider TTS tidak dikenal: {provider}")

        info = audio_info(out_audio)
        duration = info["durationSec"]
        if not words:
            words = estimate_words(text, duration)

        with open(out_words, "w", encoding="utf-8") as wf:
            json.dump(words, wf, ensure_ascii=False, indent=2)

        result = {
            "ok": True,
            "durationSec": duration,
            "wordCount": len(words),
            "sizeBytes": os.path.getsize(out_audio),
            "provider": provider,
            "voiceId": voice,
            "exactTimings": provider in ("edge", "elevenlabs", "google"),
        }
        if args.result:
            with open(args.result, "w", encoding="utf-8") as rf:
                json.dump(result, rf, ensure_ascii=False)
        print(json.dumps(result))
    except Exception as exc:
        msg = str(exc)
        if provider == "edge" and ("connect" in msg.lower() or "network" in msg.lower() or "ssl" in msg.lower() or "timeout" in msg.lower() or "10054" in msg or "getaddrinfo" in msg.lower()):
            msg = (
                "Tidak dapat terhubung ke server Edge-TTS Microsoft (butuh internet ke speech.platform.bing.com). "
                "Periksa koneksi internet, gunakan provider lain, atau upload narasi MP3/WAV sendiri. Detail: " + msg
            )
        err = {"ok": False, "error": msg}
        if args.result:
            with open(args.result, "w", encoding="utf-8") as rf:
                json.dump(err, rf, ensure_ascii=False)
        print(json.dumps(err), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
