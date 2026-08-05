"""按视频分镜生成旁白（小维），语速正常偏快，时长贴近镜头。"""

from __future__ import annotations

import asyncio
import subprocess
import sys
from pathlib import Path

import edge_tts
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1]
VIDEO = ROOT / 'public' / 'videos' / 'medical-agent.mp4'
SILENT = VIDEO.with_suffix('.silent.mp4')
AUDIO = ROOT / 'public' / 'videos' / 'medical-agent-narration.mp3'
OUT = ROOT / 'public' / 'videos' / 'medical-agent-with-voice.mp4'
PARTS_DIR = ROOT / 'public' / 'videos' / '_narration_parts'

# 分镜对齐拼接素材；文案按镜头时长写够，减少大段空白
# 中文约 3.5~4 字/秒（语速 +10% 时），按此估算字数
SCENES: list[tuple[float, float, str]] = [
  (
    0.0,
    6.2,
    '大家好，欢迎来到小维医疗智能体科普。智慧医疗，正在走进日常。',
  ),
  (
    6.2,
    13.7,
    '智慧医院改变了体检与问诊方式。数字化流程更高效，也更安心。',
  ),
  (
    13.7,
    23.6,
    '从检查采集到检验报告，数据实时汇聚。关键指标一眼看清，健康管理更清晰。',
  ),
  (
    23.6,
    29.1,
    '智能体小维能听懂你的描述，结合知识库给出可执行建议。',
  ),
  (
    29.1,
    37.4,
    '请记住边界：不确诊、不开方、不替代医生。不确定时，建议及时线下就医。',
  ),
  (
    37.4,
    50.9,
    '从可观察到门诊评估，再到急诊就医，小维会分层提醒你。急症优先处理，千万别自己硬扛。平时注意休息，有疑问就及时咨询。',
  ),
  (
    50.9,
    75.9,
    '现在就开始体验吧。打开数字人问诊页面，用语音或文字，和小维自然沟通。从症状梳理、健康建议，到就医提醒，小维都会耐心陪着你。记住：健康第一，科学决策。感谢收看，我们下期再见。',
  ),
]

VOICE = 'zh-CN-XiaoxiaoNeural'
RATE = '+18%'


async def synth_line(text: str, path: Path) -> None:
  communicate = edge_tts.Communicate(text, VOICE, rate=RATE)
  await communicate.save(str(path))


def run_ff(args: list[str]) -> None:
  ff = imageio_ffmpeg.get_ffmpeg_exe()
  subprocess.check_call([ff, *args])


def probe_duration(path: Path) -> float:
  ff = imageio_ffmpeg.get_ffmpeg_exe()
  proc = subprocess.run(
    [ff, '-hide_banner', '-i', str(path)],
    capture_output=True,
    text=True,
    encoding='utf-8',
    errors='ignore',
  )
  out = (proc.stderr or '') + (proc.stdout or '')
  for line in out.splitlines():
    if 'Duration:' in line:
      part = line.split('Duration:')[1].split(',')[0].strip()
      h, m, s = part.split(':')
      return int(h) * 3600 + int(m) * 60 + float(s)
  return 0.0


def fit_line_to_scene(line: Path, seg: Path, scene_dur: float) -> None:
  """把旁白放入镜头：语速保持，略作时间拉伸以贴合镜头（限制在 0.92~1.15）。"""
  speech_dur = probe_duration(line)
  if speech_dur <= 0.01:
    speech_dur = scene_dur * 0.8

  # 目标：旁白占满镜头约 90%；长镜头允许更明显的时间拉伸
  target = max(0.9, scene_dur * 0.9)
  tempo = speech_dur / target
  min_tempo = 0.75 if scene_dur >= 12 else 0.88
  tempo = min(1.2, max(min_tempo, tempo))

  # atempo 合法范围 0.5~2.0；一次即可
  lead = min(0.28, scene_dur * 0.06)
  filter_complex = (
    f'[0:a]atempo={tempo:.4f},'
    f'adelay={int(lead * 1000)}|{int(lead * 1000)},'
    f'apad=whole_dur={scene_dur:.3f},atrim=0:{scene_dur:.3f},asetpts=PTS-STARTPTS[a]'
  )
  run_ff(
    [
      '-y',
      '-i',
      str(line),
      '-filter_complex',
      filter_complex,
      '-map',
      '[a]',
      '-ar',
      '24000',
      '-ac',
      '1',
      str(seg),
    ]
  )


def build_timeline_audio() -> None:
  PARTS_DIR.mkdir(parents=True, exist_ok=True)

  async def all_lines() -> None:
    for i, (_a, _b, text) in enumerate(SCENES):
      await synth_line(text, PARTS_DIR / f'line-{i}.mp3')

  asyncio.run(all_lines())

  segment_files: list[Path] = []
  for i, (start, end, text) in enumerate(SCENES):
    dur = max(0.8, end - start)
    line = PARTS_DIR / f'line-{i}.mp3'
    seg = PARTS_DIR / f'seg-{i}.wav'
    fit_line_to_scene(line, seg, dur)
    segment_files.append(seg)
    speech = probe_duration(line)
    print(f'scene {i}: {start:.1f}-{end:.1f}s  speech≈{speech:.1f}s  "{text[:18]}…"')

  list_file = PARTS_DIR / 'concat.txt'
  list_file.write_text(
    ''.join(f"file '{p.resolve().as_posix()}'\n" for p in segment_files),
    encoding='utf-8',
  )
  run_ff(
    [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      str(list_file),
      '-c:a',
      'libmp3lame',
      '-b:a',
      '96k',
      str(AUDIO),
    ]
  )
  print(f'audio: {AUDIO} ({AUDIO.stat().st_size} bytes)')


def mux() -> None:
  video_in = SILENT if SILENT.exists() else VIDEO
  run_ff(
    [
      '-y',
      '-i',
      str(video_in),
      '-i',
      str(AUDIO),
      '-filter_complex',
      '[1:a]apad,atrim=0:75.9,asetpts=PTS-STARTPTS[a]',
      '-map',
      '0:v:0',
      '-map',
      '[a]',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-shortest',
      '-movflags',
      '+faststart',
      str(OUT),
    ]
  )
  if video_in == VIDEO and not SILENT.exists():
    VIDEO.replace(SILENT)
  elif VIDEO.exists():
    VIDEO.unlink(missing_ok=True)
  OUT.replace(VIDEO)
  print(f'done: {VIDEO} ({VIDEO.stat().st_size} bytes)')


def main() -> None:
  if not VIDEO.exists() and not SILENT.exists():
    print('missing video', file=sys.stderr)
    sys.exit(1)
  build_timeline_audio()
  mux()


if __name__ == '__main__':
  main()
