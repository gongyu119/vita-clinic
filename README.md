# VITA Clinic · 维他诊所

[English](#english) | [中文](#中文)

医疗数字人健康助手：讯飞数字人播报 + 有道实时语音识别 + 大模型流式对话，并覆盖智能体展厅、健康档案、随访工单等业务页面。

A medical digital-human health assistant combining iFlytek avatar TTS, Youdao streaming ASR, and LLM chat — plus exhibition hall, health records, and follow-up tickets.

**Repository:** https://github.com/gongyu119/vita-clinic

---

<a id="中文"></a>

## 中文

### 项目简介

**VITA Clinic（维他诊所）** 是一套面向健康咨询场景的 Web 应用。用户可通过文字或语音与「小维」医疗助手对话；回答由大模型流式生成，并由讯飞数字人朗读。项目同时提供 3D/展厅展示、健康档案、随访工单、智能体列表等模块，适合课程答辩、演示与二次开发。

> **免责声明：** 本助手不替代执业医师诊断。紧急情况请立即拨打当地急救电话或前往医院就诊。

### 核心能力

| 能力          | 说明                                            |
| ------------- | ----------------------------------------------- |
| 数字人问诊    | 讯飞虚拟人形象、动作、TTS 播报                  |
| 实时 ASR      | 有道流式语音识别，边说边写入输入框              |
| 流式对话      | WebSocket `/ws/chat` + OpenAI 兼容大模型接口    |
| 智能体 / 展厅 | `AgentsPage`、`ExhibitionHallPage` 等展示与交互 |
| 健康档案      | `RecordsPage` 问诊 / 随访相关记录               |
| 工单系统      | `TicketsPage` + `ticket-server`（Spring Boot）  |
| 工程规范      | ESLint + Prettier + Husky + lint-staged         |

### 技术栈

**前端**

- React 19 + TypeScript + Vite 7
- Three.js（本地口型 / 3D 辅助）
- 讯飞数字人 Web SDK

**后端**

- Node.js + Koa + WebSocket（`server/`，默认端口 `3001`）
- 可选：Java Spring Boot 随访服务（`ticket-server/`，默认端口 `8080`）

**外部服务**

- 大模型：火山方舟等 OpenAI 兼容 `/chat/completions`
- ASR：有道智云实时语音识别
- TTS / 数字人：讯飞开放平台虚拟人

### 系统架构

```
浏览器 (Vite :5173)
  ├─ 麦克风 → /ws/asr → Koa → 有道 ASR → 文字进输入框
  ├─ 聊天   → /ws/chat → Koa → LLM 流式 delta → 气泡 + 数字人 writeText
  ├─ /api/* → Koa（聊天 HTTP、医院/知识库等）
  └─ /api/auth|followups|notifications → Java :8080（随访）
讯飞数字人 ← TTS / 动作驱动
```

### 快速开始

#### 环境要求

- Node.js 20+
- npm
- （可选）JDK 17+ / Maven —— 仅当需要随访工单 Java 服务时

#### 安装

```bash
git clone https://github.com/gongyu119/vita-clinic.git
cd vita-clinic
npm install
cp .env.example .env   # Windows 可用 copy .env.example .env
```

编辑 `.env`，至少配置：

1. 讯飞数字人：`VITE_XFYUN_*`
2. 大模型：`OPENAI_BASE_URL` / `OPENAI_API_KEY` / `OPENAI_MODEL`
3. 有道 ASR：`YOUDAO_APP_KEY` / `YOUDAO_APP_SECRET`

未配置大模型 Key 时，后端会使用本地关键词兜底回复，便于先跑通界面。

#### 启动

打开两个终端：

```bash
# 终端 1 — API + WebSocket
npm run server

# 终端 2 — 前端
npm run dev
```

浏览器访问 Vite 提示的本地地址（一般为 `http://localhost:5173`）。

可选随访服务：

```bash
npm run ticket-server
```

### npm 脚本

| 命令                    | 说明                          |
| ----------------------- | ----------------------------- |
| `npm run dev`           | 启动 Vite 前端                |
| `npm run server`        | 启动 Koa 后端（`:3001`）      |
| `npm run ticket-server` | 启动 Java 随访服务（`:8080`） |
| `npm run build`         | 生产构建                      |
| `npm run preview`       | 预览构建产物                  |
| `npm run lint`          | ESLint                        |
| `npm run format`        | Prettier 格式化               |

### 环境变量说明

详见仓库根目录 `.env.example`。

| 变量                                           | 用途                                                          |
| ---------------------------------------------- | ------------------------------------------------------------- |
| `PORT`                                         | Koa 端口，默认 `3001`                                         |
| `VITE_XFYUN_APP_ID` / `API_KEY` / `API_SECRET` | 讯飞前端 SDK                                                  |
| `VITE_XFYUN_SERVICE_ID` / `AVATAR_ID` / `VCN`  | 场景、形象、音色                                              |
| `OPENAI_BASE_URL`                              | 大模型网关，如方舟 `https://ark.cn-beijing.volces.com/api/v3` |
| `OPENAI_API_KEY` / `OPENAI_MODEL`              | 对话鉴权与模型名                                              |
| `YOUDAO_APP_KEY` / `YOUDAO_APP_SECRET`         | 有道实时语音识别（仅服务端）                                  |
| `XFYUN_*`（无 VITE_ 前缀）                     | 服务端虚拟人相关配置（如需要）                                |

**安全提示：** 切勿把真实密钥提交到 Git；`.env` 已在 `.gitignore` 中。

### 目录结构（节选）

```
vita-clinic/
├── src/
│   ├── App.tsx              # 主问诊页：聊天 + 数字人 + ASR
│   ├── XfyunAvatar.tsx      # 讯飞数字人封装
│   ├── youdaoAsrClient.ts   # 浏览器采音 → /ws/asr
│   ├── AgentsPage.tsx       # 智能体
│   ├── ExhibitionHallPage.tsx
│   ├── RecordsPage.tsx      # 健康档案
│   ├── TicketsPage.tsx      # 工单
│   └── sdk/                 # 讯飞 Web SDK
├── server/
│   ├── index.ts             # Koa + /ws/chat + /ws/asr
│   ├── youdaoAsr.ts         # 有道签名与协议
│   ├── knowledge.ts         # 知识相关
│   └── hospitals.ts
├── ticket-server/           # Spring Boot 随访
├── public/
├── .env.example
└── package.json
```

### 主要交互流程

1. **文字问诊：** 输入问题 → `/ws/chat` → 模型流式 delta → 气泡展示 → `writeText` 数字人朗读
2. **语音问诊：** 点麦克风 → PCM 经 `/ws/asr` → 有道识别 → 输入框实时出字 → 发送走同一聊天链路
3. **数字人：** SDK 推流播放；闲时动作 + 回答时动作/TTS

### 文档与扩展阅读

仓库内还有中文专题文档（答辩 / 方案向）：

- `项目.md` —— 工程规范、ASR、WebSocket、LLM、TTS 说明
- `讯飞数字人制作指南.md`
- `视频功能实现指南.md`
- `医疗智能体3D展厅方案.md`

### 常见问题

**Q: 数字人黑屏 / 无声音？**  
检查 `VITE_XFYUN_*` 是否完整；需 HTTPS 或 localhost；浏览器需允许自动播放/取消静音。

**Q: 麦克风无识别结果？**  
确认后端已启动、`.env` 中有道 Key 已填，并在控制台开通「实时语音识别」且绑定实例。

**Q: 模型不回答？**  
检查 `OPENAI_*`；未配置时会走本地 `fallbackReply`。

**Q: 推送被拒绝 / 历史冲突？**  
若远程仅有初始化提交，可用 `git push -u origin main --force`（确认无他人重要提交后再用）。

### License

私有课程 / 演示项目。发布前请自行补充开源协议与密钥合规说明。

---

<a id="english"></a>

## English

### Overview

**VITA Clinic** is a web app for conversational health assistance. Users chat with the “Xiao Wei” medical assistant via text or voice. Replies are streamed from an LLM and spoken by an **iFlytek digital human**. The repo also includes exhibition / agents pages, health records, and follow-up tickets — suitable for demos, coursework, and further development.

> **Disclaimer:** This assistant does **not** replace professional medical diagnosis. In emergencies, call local emergency services immediately.

### Features

| Feature               | Description                                       |
| --------------------- | ------------------------------------------------- |
| Digital human consult | iFlytek avatar, gestures, TTS                     |
| Streaming ASR         | Youdao realtime speech-to-text into the input box |
| Streaming chat        | WebSocket `/ws/chat` + OpenAI-compatible LLM API  |
| Agents / hall         | Exhibition and agent showcase pages               |
| Health records        | Consultation / follow-up oriented UI              |
| Tickets               | UI + optional Spring Boot `ticket-server`         |
| Engineering hygiene   | ESLint, Prettier, Husky, lint-staged              |

### Tech Stack

- **Frontend:** React 19, TypeScript, Vite 7, Three.js, iFlytek avatar Web SDK
- **Backend:** Koa + `ws` on port `3001`; optional Spring Boot on `8080`
- **Providers:** OpenAI-compatible LLM (e.g. Volcengine Ark), Youdao ASR, iFlytek avatar/TTS

### Architecture

```
Browser (Vite :5173)
  ├─ Mic → /ws/asr → Koa → Youdao ASR → transcript → input
  ├─ Chat → /ws/chat → Koa → LLM stream deltas → UI + avatar.writeText
  ├─ /api/* → Koa
  └─ /api/auth|followups|notifications → Java :8080
iFlytek avatar ← TTS / motion
```

### Getting Started

**Requirements:** Node.js 20+, npm; optional JDK 17+ / Maven for tickets.

```bash
git clone https://github.com/gongyu119/vita-clinic.git
cd vita-clinic
npm install
cp .env.example .env
```

Fill `.env` (iFlytek `VITE_XFYUN_*`, LLM `OPENAI_*`, Youdao `YOUDAO_*`). Without an LLM key, the server uses a local keyword fallback so the UI still runs.

```bash
npm run server   # terminal 1
npm run dev      # terminal 2 → http://localhost:5173
```

Optional:

```bash
npm run ticket-server
```

### Scripts

| Script                      | Purpose                |
| --------------------------- | ---------------------- |
| `npm run dev`               | Vite frontend          |
| `npm run server`            | Koa API + WebSockets   |
| `npm run ticket-server`     | Spring Boot follow-ups |
| `npm run build` / `preview` | Production build       |
| `npm run lint` / `format`   | Quality tooling        |

### Environment Variables

See `.env.example`. Never commit real secrets. Key groups:

- `VITE_XFYUN_*` — browser avatar SDK
- `OPENAI_BASE_URL` / `OPENAI_API_KEY` / `OPENAI_MODEL` — chat completions
- `YOUDAO_APP_KEY` / `YOUDAO_APP_SECRET` — server-side ASR only

### Project Layout (abbreviated)

```
src/App.tsx, XfyunAvatar.tsx, youdaoAsrClient.ts, *Page.tsx, sdk/
server/index.ts, youdaoAsr.ts, knowledge/, hospitals.ts, ...
ticket-server/   # Spring Boot
```

### Typical Flows

1. **Text consult:** message → `/ws/chat` → streamed reply → avatar TTS
2. **Voice consult:** mic → `/ws/asr` → live transcript → send via chat path
3. **Avatar:** streamed video + idle/answer motions

### Troubleshooting

- **Black avatar / no audio:** verify `VITE_XFYUN_*`, use localhost/HTTPS, unmute player
- **ASR empty:** ensure `npm run server`, Youdao keys, and “realtime ASR” product binding
- **No LLM reply:** check `OPENAI_*`; fallback replies apply when key missing

### License

Course / demo project. Add an explicit license before public redistribution.

---

Made for VITA Clinic · Digital Human Health Assistant  
https://github.com/gongyu119/vita-clinic
