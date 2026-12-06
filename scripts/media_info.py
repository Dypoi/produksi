#!/usr/bin/env python3
"""Util metadata media lintas-platform: dimensi & alpha gambar, durasi audio."""
import json
import os
import subprocess
import sys
import wave


def get_ffmpeg():
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def image_info(path: str):
    from PIL import Image

    with Image.open(path) as im:
        im.load()
        w, h = im.size
        fmt = im.format or ""
        has_alpha = False
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            alpha = rgba.getchannel("A")
            lo, hi = alpha.getextrema()
            # Benar-benar punya piksel transparan (bukan sekadar channel alpha penuh 255)
            has_alpha = lo < 250
        return {
            "width": w,
            "height": h,
            "hasAlpha": has_alpha,
            "format": fmt,
            "mode": im.mode,
        }


def audio_info(path: str):
    duration = None
    try:
        from mutagen import File as MutagenFile

        mf = MutagenFile(path)
        if mf is not None and mf.info is not None and getattr(mf.info, "length", None):
            duration = float(mf.info.length)
    except Exception:
        pass

    if not duration and path.lower().endswith(".wav"):
        try:
            with wave.open(path, "rb") as wf:
                duration = wf.getnframes() / float(wf.getframerate())
        except Exception:
            pass

    if not duration:
        # Fallback: baca durasi dari output ffmpeg -i
        ff = get_ffmpeg()
        proc = subprocess.run(
            [ff, "-hide_banner", "-i", path, "-f", "null", "-"],
            capture_output=True,
            text=True,
        )
        err = proc.stderr or ""
        for line in err.splitlines():
            if "Duration:" in line:
                part = line.split("Duration:")[1].split(",")[0].strip()
                h, m, s = part.split(":")
                duration = int(h) * 3600 + int(m) * 60 + float(s)
                break
        if not duration and "time=" in err:
            tail = err.rsplit("time=", 1)[-1].split()[0]
            try:
                h, m, s = tail.split(":")
                duration = int(h) * 3600 + int(m) * 60 + float(s)
            except Exception:
                pass

    return {"durationSec": round(float(duration or 0.0), 3)}


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == "--images":
        results = []
        for p in sys.argv[2:]:
            try:
                results.append({"path": p, **image_info(p)})
            except Exception as exc:
                results.append({"path": p, "error": str(exc)})
        print(json.dumps(results))
        return

    if len(sys.argv) < 3:
        print(json.dumps({"error": "usage: media_info.py <image|audio> <path> | --images <paths...>"}))
        sys.exit(2)
    kind, path = sys.argv[1], sys.argv[2]
    if not os.path.exists(path):
        print(json.dumps({"error": f"file not found: {path}"}))
        sys.exit(1)
    try:
        res = image_info(path) if kind == "image" else audio_info(path)
        print(json.dumps(res))
    except Exception as exc:
        print(json.dumps({"error": str(exc)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
