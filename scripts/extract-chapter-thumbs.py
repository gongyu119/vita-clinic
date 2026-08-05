"""从科普视频按章节时间点导出缩略图。"""
from __future__ import annotations

import subprocess
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "videos" / "medical-agent.mp4"
OUT = ROOT / "public" / "videos" / "chapters"

# 略往后一点，避开黑场/转场
TIMES = [0.8, 7.0, 15.0, 24.5, 30.5, 39.0, 53.0]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    for i, t in enumerate(TIMES):
        dest = OUT / f"ch-{i + 1}.jpg"
        cmd = [
            ffmpeg,
            "-y",
            "-ss",
            str(t),
            "-i",
            str(SRC),
            "-frames:v",
            "1",
            "-vf",
            "scale=160:90:force_original_aspect_ratio=increase,crop=160:90",
            "-q:v",
            "3",
            str(dest),
        ]
        subprocess.run(cmd, check=True, capture_output=True)
        print(f"wrote {dest.name} @ {t}s")


if __name__ == "__main__":
    main()
