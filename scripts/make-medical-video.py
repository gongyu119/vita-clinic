"""生成 ≥60s 的医疗智能体宣传片（模仿智慧体检/科技医院宣传风格，原创绘制，无版权素材）。"""

from __future__ import annotations

import math
import os
from pathlib import Path

import imageio.v2 as imageio
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parents[1] / 'public' / 'videos' / 'medical-agent.mp4'
OUT.parent.mkdir(parents=True, exist_ok=True)

W, H = 1280, 720
FPS = 24
DURATION = 72  # 至少 1 分钟

# 分镜：时间轴贴近「智慧体检中心」宣传节奏
# (start, end, scene_id, kicker, title, lines...)
SCENES = [
  (0, 8, 'open', 'VITA CLINIC', '智慧医疗 · 智能体时代', ['数字化问诊入口', '让健康咨询更高效、更安心']),
  (8, 18, 'scan', 'SMART CHECKUP', '全身智能检查流程', ['体征采集 · 指标解读 · 风险分层', '像走进现代化体检中心一样清晰']),
  (18, 30, 'lab', 'DIGITAL LAB', '检验数据实时汇聚', ['血液 / 影像 / 报告一站串联', 'AI 辅助提炼关键异常信号']),
  (30, 42, 'ai', 'MEDICAL AGENT', '医疗智能体「小维」', ['语音听懂你的描述', '结合知识库给出可执行建议']),
  (42, 54, 'care', 'CARE PATH', '从咨询到就医分层', ['可观察 · 门诊 · 急诊清晰提示', '急症优先，不替代医生诊断']),
  (54, 72, 'end', 'START NOW', '现在就开始体验', ['数字人问诊 · 科普视频 · 健康管理', 'VITA · 可信赖的医疗助手']),
]


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
  names = [
    ('msyhbd.ttc' if bold else 'msyh.ttc'),
    'msyh.ttc',
    'simhei.ttf',
    'arial.ttf',
  ]
  windir = Path(os.environ.get('WINDIR', r'C:\Windows')) / 'Fonts'
  for name in names:
    path = windir / name
    if path.exists():
      try:
        return ImageFont.truetype(str(path), size=size)
      except OSError:
        continue
  return ImageFont.load_default()


F_HERO = font(58, True)
F_TITLE = font(44, True)
F_SUB = font(26)
F_BODY = font(22)
F_TAG = font(18)
F_SMALL = font(15)


def clamp(v: float, a: float = 0.0, b: float = 1.0) -> float:
  return max(a, min(b, v))


def ease(t: float) -> float:
  t = clamp(t)
  return t * t * (3 - 2 * t)


def lerp(a: float, b: float, t: float) -> float:
  return a + (b - a) * t


def scene_at(t: float):
  for sc in SCENES:
    if sc[0] <= t < sc[1]:
      return sc
  return SCENES[-1]


def base_gradient(t: float) -> Image.Image:
  """深蓝医疗科技底，缓慢流动。"""
  img = Image.new('RGB', (W, H))
  px = img.load()
  pulse = 0.5 + 0.5 * math.sin(t * 0.7)
  for y in range(H):
    for x in range(W):
      nx = x / W
      ny = y / H
      wave = 0.12 * math.sin((nx * 4 + t * 0.35) * math.pi) * math.cos((ny * 3 - t * 0.25) * math.pi)
      r = int(8 + 18 * ny + 10 * pulse + 20 * wave)
      g = int(28 + 40 * (1 - ny) + 25 * pulse + 15 * wave)
      b = int(58 + 70 * (1 - abs(nx - 0.5)) + 35 * pulse)
      px[x, y] = (clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255))
  return img


def draw_grid(draw: ImageDraw.ImageDraw, t: float, alpha: int = 40) -> None:
  step = 48
  ox = int((t * 18) % step)
  oy = int((t * 12) % step)
  color = (90, 170, 220, alpha)
  overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
  d = ImageDraw.Draw(overlay)
  for x in range(-step, W + step, step):
    d.line((x + ox, 0, x + ox, H), fill=color, width=1)
  for y in range(-step, H + step, step):
    d.line((0, y + oy, W, y + oy), fill=color, width=1)
  return overlay


def draw_ecg(overlay: Image.Image, t: float, y0: int = 560) -> None:
  d = ImageDraw.Draw(overlay)
  pts = []
  for x in range(80, W - 80, 3):
    phase = (x * 0.045) + t * 6.0
    # 模拟心电 QRS
    local = (phase % 6.2)
    if 2.4 < local < 2.7:
      v = -70 * math.sin((local - 2.4) / 0.3 * math.pi)
    elif 2.7 <= local < 3.0:
      v = 110 * math.sin((local - 2.7) / 0.3 * math.pi)
    elif 3.0 <= local < 3.25:
      v = -40 * math.sin((local - 3.0) / 0.25 * math.pi)
    else:
      v = 8 * math.sin(phase * 2.2)
    pts.append((x, int(y0 + v)))
  if len(pts) > 1:
    d.line(pts, fill=(80, 220, 200, 160), width=2)


def draw_scan_ring(overlay: Image.Image, cx: int, cy: int, r: int, progress: float, t: float) -> None:
  d = ImageDraw.Draw(overlay)
  bbox = (cx - r, cy - r, cx + r, cy + r)
  d.ellipse(bbox, outline=(70, 160, 210, 70), width=2)
  # 进度弧
  start = -90
  end = start + int(360 * clamp(progress))
  d.arc(bbox, start=start, end=end, fill=(90, 210, 255, 210), width=5)
  # 旋转扫描线
  ang = t * 1.8
  x2 = cx + int(math.cos(ang) * r)
  y2 = cy + int(math.sin(ang) * r)
  d.line((cx, cy, x2, y2), fill=(140, 230, 255, 180), width=2)
  d.ellipse((cx - 6, cy - 6, cx + 6, cy + 6), fill=(160, 240, 255, 220))


def draw_panel(overlay: Image.Image, box: tuple[int, int, int, int], title: str, rows: list[str], t: float) -> None:
  d = ImageDraw.Draw(overlay)
  x0, y0, x1, y1 = box
  d.rounded_rectangle(box, radius=16, fill=(8, 28, 48, 150), outline=(100, 180, 230, 120), width=1)
  d.text((x0 + 18, y0 + 14), title, font=F_TAG, fill=(140, 220, 255, 230))
  for i, row in enumerate(rows):
    yy = y0 + 48 + i * 28
    # 动态小条
    bar_w = int(40 + 80 * (0.5 + 0.5 * math.sin(t * 2 + i)))
    d.rounded_rectangle((x0 + 18, yy + 6, x0 + 18 + bar_w, yy + 14), radius=4, fill=(50, 160, 210, 160))
    d.text((x0 + 18 + bar_w + 12, yy), row, font=F_SMALL, fill=(210, 230, 245, 220))


def draw_cards(overlay: Image.Image, items: list[tuple[str, str]], t: float, y: int = 470) -> None:
  d = ImageDraw.Draw(overlay)
  n = len(items)
  gap = 16
  card_w = (W - 160 - gap * (n - 1)) // n
  for i, (a, b) in enumerate(items):
    x0 = 80 + i * (card_w + gap)
    lift = int(4 * math.sin(t * 2.2 + i))
    box = (x0, y + lift, x0 + card_w, y + 96 + lift)
    d.rounded_rectangle(box, radius=14, fill=(10, 36, 62, 170), outline=(90, 170, 220, 130), width=1)
    d.text((x0 + 18, y + 18 + lift), a, font=F_BODY, fill=(150, 230, 255, 240))
    d.text((x0 + 18, y + 52 + lift), b, font=F_TAG, fill=(190, 210, 230, 210))


def vignette(img: Image.Image) -> Image.Image:
  mask = Image.new('L', (W, H), 0)
  m = ImageDraw.Draw(mask)
  m.ellipse((-80, -120, W + 80, H + 120), fill=255)
  mask = mask.filter(ImageFilter.GaussianBlur(80))
  dark = Image.new('RGB', (W, H), (4, 14, 28))
  return Image.composite(img, dark, mask)


def frame_at(t: float) -> np.ndarray:
  start, end, sid, kicker, title, lines = scene_at(t)
  local = (t - start) / max(0.001, end - start)
  fade_in = ease(clamp(local / 0.18))
  fade_out = ease(clamp((1 - local) / 0.16))
  fade = fade_in * fade_out
  fade = max(0.25, fade)

  bg = base_gradient(t)
  # 轻微缩放呼吸（Ken Burns 感）
  scale = 1.0 + 0.03 * math.sin(t * 0.4)
  nw, nh = int(W * scale), int(H * scale)
  bg = bg.resize((nw, nh), Image.Resampling.BILINEAR)
  left = (nw - W) // 2
  top = (nh - H) // 2
  bg = bg.crop((left, top, left + W, top + H))
  bg = vignette(bg)

  overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
  grid = draw_grid(ImageDraw.Draw(overlay), t, alpha=28)
  overlay = Image.alpha_composite(overlay, grid)
  d = ImageDraw.Draw(overlay)

  # 外框
  d.rectangle((36, 28, W - 36, H - 28), outline=(110, 190, 230, int(90 * fade)), width=2)
  d.rectangle((48, 40, W - 48, H - 40), outline=(60, 130, 180, int(50 * fade)), width=1)

  # 左上角品牌
  d.text((72, 56), 'VITA', font=F_TAG, fill=(80, 200, 240, int(220 * fade)))
  d.text((120, 56), 'SMART HOSPITAL', font=F_SMALL, fill=(160, 200, 220, int(180 * fade)))

  # 主文案
  ink = (int(235 * fade + 20), int(245 * fade + 10), 255)
  soft = (int(170 * fade + 30), int(205 * fade + 20), int(230 * fade + 10))
  d.text((72, 120), kicker, font=F_TAG, fill=(70, 190, 230, int(230 * fade)))
  d.text((72, 156), title, font=F_HERO if len(title) < 14 else F_TITLE, fill=(*ink, int(250 * fade)))
  yy = 240
  for line in lines:
    d.text((72, yy), line, font=F_SUB, fill=(*soft, int(220 * fade)))
    yy += 40

  # 场景专属视觉
  if sid == 'open':
    draw_scan_ring(overlay, 980, 330, 120, local, t)
    draw_cards(overlay, [('ASR', '语音理解'), ('LLM', '健康建议'), ('Avatar', '数字人讲解')], t)
  elif sid == 'scan':
    draw_scan_ring(overlay, 1000, 300, 140, local, t)
    draw_panel(overlay, (720, 430, 1200, 620), 'CHECKUP MODULES', ['体温 / 血压采集', '影像预约建议', '风险分层输出'], t)
  elif sid == 'lab':
    draw_ecg(overlay, t, 520)
    draw_panel(overlay, (760, 150, 1200, 360), 'LAB STREAM', ['血红蛋白 正常', '血脂 关注', '影像待复核'], t)
    draw_cards(overlay, [('CT', '影像'), ('Blood', '检验'), ('Report', '报告')], t, y=430)
  elif sid == 'ai':
    draw_scan_ring(overlay, 980, 280, 110, 0.55 + 0.4 * math.sin(t), t)
    draw_panel(overlay, (72, 430, 560, 640), 'AGENT PIPELINE', ['听懂主诉', '检索知识库', '生成分层建议'], t)
    draw_cards(overlay, [('问诊', '自然语言'), ('边界', '不确诊不开方'), ('转诊', '急症提醒')], t, y=430)
  elif sid == 'care':
    steps = ['可观察', '门诊评估', '急诊就医']
    for i, s in enumerate(steps):
      x0 = 72 + i * 220
      on = local > i / 3
      col = (70, 200, 230, 220) if on else (80, 110, 140, 120)
      d.rounded_rectangle((x0, 430, x0 + 190, 510), radius=14, fill=(10, 34, 58, 160), outline=col, width=2)
      d.text((x0 + 28, 458), f'{i + 1}. {s}', font=F_BODY, fill=col)
      if i < 2:
        d.line((x0 + 196, 470, x0 + 216, 470), fill=(90, 160, 200, 160), width=2)
  else:
    draw_scan_ring(overlay, 980, 300, 130, 1.0, t)
    d.rounded_rectangle((72, 430, 640, 540), radius=18, fill=(20, 90, 150, int(160 * fade)), outline=(120, 210, 255, 180), width=1)
    d.text((100, 460), '打开「数字人问诊」立即体验', font=F_SUB, fill=(230, 245, 255, int(240 * fade)))

  # 底部时间轴进度
  d.rectangle((72, H - 58, W - 72, H - 52), fill=(40, 80, 120, 100))
  prog = t / DURATION
  d.rectangle((72, H - 58, 72 + int((W - 144) * prog), H - 52), fill=(80, 200, 240, 200))
  d.text((72, H - 46), '医疗智能体宣传片 · 原创演示', font=F_SMALL, fill=(150, 190, 220, 180))
  d.text((W - 150, H - 46), f'{int(t):02d}s / {DURATION}s', font=F_SMALL, fill=(150, 190, 220, 180))

  out = Image.alpha_composite(bg.convert('RGBA'), overlay).convert('RGB')
  return np.asarray(out)


def main() -> None:
  total = DURATION * FPS
  print(f'rendering {DURATION}s @ {FPS}fps -> {OUT}')
  writer = imageio.get_writer(
    OUT.as_posix(),
    fps=FPS,
    codec='libx264',
    quality=8,
    pixelformat='yuv420p',
    macro_block_size=1,
  )
  try:
    for i in range(total):
      if i % (FPS * 6) == 0:
        print(f'  {i / FPS:.0f}s / {DURATION}s')
      writer.append_data(frame_at(i / FPS))
  finally:
    writer.close()
  print(f'done: {OUT} ({OUT.stat().st_size / 1024 / 1024:.2f} MB)')


if __name__ == '__main__':
  main()
