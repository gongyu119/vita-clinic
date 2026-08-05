"""压出多档清晰度（faststart）。片源为 1280x720，不向上拉到 1080。"""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "videos" / "medical-agent.mp4"
OUT_DIR = ROOT / "public" / "videos" / "qualities"

# (文件名, 高度, 视频码率|None=copy, 音频码率)
VARIANTS: list[tuple[str, int | None, str | None, str]] = [
    ("720hq", 720, "2200k", "128k"),  # 高码率 720
    ("720", None, None, ""),  # 直接复用原片
    ("480", 480, "900k", "96k"),
    ("360", 360, "450k", "64k"),
]


def copy_original(dest: Path) -> None:
    shutil.copy2(SRC, dest)
    print("copied", dest.name, f"{dest.stat().st_size / 1024:.0f} KB")


def encode(ffmpeg: str, height: int, vbit: str, abit: str, dest: Path) -> None:
    vf = f"scale=-2:{height}:flags=lanczos"
    buf = str(int(vbit.rstrip("k")) * 2) + "k"
    cmd = [
        ffmpeg,
        "-y",
        "-i",
        str(SRC),
        "-vf",
        vf,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-profile:v",
        "main",
        "-b:v",
        vbit,
        "-maxrate",
        vbit,
        "-bufsize",
        buf,
        "-c:a",
        "aac",
        "-b:a",
        abit,
        "-ac",
        "2",
        "-ar",
        "44100",
        "-movflags",
        "+faststart",
        "-pix_fmt",
        "yuv420p",
        str(dest),
    ]
    print("encoding", dest.name, "...")
    subprocess.run(cmd, check=True)
    print("ok", dest.name, f"{dest.stat().st_size / 1024:.0f} KB")


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"missing source: {SRC}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    for name, height, vbit, abit in VARIANTS:
        dest = OUT_DIR / f"medical-agent-{name}.mp4"
        if dest.exists() and dest.stat().st_size > 50_000:
            print("skip existing", dest.name)
            continue
        if vbit is None or height is None:
            copy_original(dest)
        else:
            encode(ffmpeg, height, vbit, abit, dest)


if __name__ == "__main__":
    main()
