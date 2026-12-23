# DeepSeek 聊天页面

> 2601B 第一周周考技能试题 · React + FastAPI + MySQL · Vibe Coding 全流程交付

一套高还原 DeepSeek 官方网页版体验的全栈聊天应用：支持**用户登录注册**、**SSE 流式对话输出**、**Markdown 流式渲染**、**深度思考**、**联网搜索**、**会话管理（列表 / 新建 / 删除 / 重命名）**、**Flash / V4 Pro 模型切换**，已实现 **Gitflow 分支管理** 与 **Docker Compose 三容器编排**。已接入真实 GitHub 仓库并启用 main 分支保护；本机裸仓库保留作离线示例。

![聊天界面](docs/screenshots/05-chat-thinking-search.png)

---

## 1. 功能总览

| 功能 | 实现说明 |
| --- | --- |
| 用户登录注册 | bcrypt 密码哈希 + JWT（HS256）鉴权；登录 / 注册切换页；错误提示与表单校验 |
| SSE 流式对话 | `POST /api/chat/stream` 返回 `text/event-stream`；`fetch + ReadableStream` 解析；逐片渲染，可随时停止生成 |
| Markdown 流式渲染 | `react-markdown` + `remark-gfm` + `highlight.js`；标题、列表、表格、引用、行内代码、代码块高亮、一键复制代码 |
| 深度思考 | 开启后使用推理模型（默认所选 Flash / V4 Pro），流式展示可折叠「已深度思考（用时 x 秒）」面板，思考内容落库 |
| 联网搜索 | 开启后 Tavily（可选）→ 百度 / 360 / 必应抓取；展示「已搜索到 N 篇相关资料」来源卡片；资料注入系统提示词并要求引用编号 |
| 会话管理 | 侧边栏会话列表、新建对话、悬停重命名 / 删除、按更新时间倒序、跨用户隔离 |
| 模型切换 | 输入框右下角下拉：`DeepSeek-V4.1-Flash` / `DeepSeek-V4 Pro`；每次请求携带所选模型并记录在消息上 |
| API Key / 余额 | 左下角显示余额（演示模式 / DeepSeek 账户余额）；「更换 API Key」弹窗保存或清除个人 Key |
| 无 Key 演示模式 | 未配置 API Key 时自动启用内置演示引擎，按真实 SSE 协议流式输出思考过程与 Markdown 回答，所有交互可完整验收 |

> **关于真实模型**：在页面左下角点击「更换 API Key」填入 DeepSeek（或任意 OpenAI 兼容网关）Key，或配置 `backend/.env` 的 `LLM_API_KEY`，即可切换为真实模型输出。模型名映射可通过 `LLM_MODEL_FLASH / LLM_MODEL_PRO` 调整。

---

## 2. 技术栈

- **前端**：React 18、Vite 6、react-markdown、remark-gfm、highlight.js、lucide-react
- **后端**：FastAPI 0.115、Uvicorn、SQLAlchemy 2.0、PyMySQL、PyJWT、bcrypt、httpx、BeautifulSoup4
- **数据库**：MySQL 8.0（utf8mb4，启动时自动建库建表）
- **部署**：Docker 多阶段构建、Nginx（静态资源 + `/api` 反代 + SSE 关闭缓冲）、Docker Compose

---

## 3. 目录结构

```
deepseek-chat/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI 入口（CORS、建库建表、路由注册）
│   │   ├── config.py          # 环境变量配置（自动加载 .env）
│   │   ├── database.py        # SQLAlchemy 引擎 / 自动建库
│   │   ├── models.py          # User / ChatSession / Message
│   │   ├── schemas.py         # Pydantic 模型
│   │   ├── security.py        # bcrypt + JWT
│   │   ├── deps.py            # 当前用户依赖
│   │   ├── routers/           # auth / sessions / chat / user
│   │   └── services/          # llm.py（真实调用 + 演示引擎）/ search.py（联网搜索）
│   ├── tests/test_api.py      # pytest 接口与模型协议测试
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api.js             # fetch 封装 + SSE 流解析
│   │   ├── App.jsx
│   │   ├── pages/             # AuthPage.jsx / ChatPage.jsx
│   │   ├── components/        # Sidebar / MessageList / Markdown / Composer / ApiKeyModal
│   │   └── styles/index.css
│   ├── nginx.conf
│   ├── Dockerfile
│   └── vite.config.js
├── docs/
│   ├── 规格设计文件.md         # 规格设计（Spec）
│   ├── 计划文档.md             # 开发计划（Plan）
│   ├── gitflow.md              # Gitflow 规范与远程保护说明
│   ├── 验收对照表.md           # 评分点逐条对照
│   └── screenshots/            # 运行截图
├── scripts/
│   ├── hooks/pre-receive       # 远程 main 保护钩子
│   ├── init_remote.sh          # 初始化模拟远程裸仓库
│   └── pr_merge.sh             # PR 合并脚本
├── docker-compose.yml
└── README.md
```

---

## 4. 本地快速启动

### 4.1 环境要求

- Node.js ≥ 18（已验证 v24）、Python ≥ 3.10（已验证 3.12）、MySQL 8（已验证 8.0.12）
- 可选：Docker Desktop（用于容器化部署验证）

### 4.2 启动数据库

确保 MySQL 已启动即可（本机默认 `root / root`，可在 `backend/.env` 中修改）。后端首次启动会自动创建 `deepseek_chat` 数据库与 `users / chat_sessions / messages` 三张表。

> 也可以用 Docker 只启动数据库：`docker compose up -d db`

### 4.3 启动后端

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env        # 按需修改数据库密码、LLM_API_KEY 等
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- 健康检查：<http://127.0.0.1:8000/api/health>
- 接口文档：<http://127.0.0.1:8000/docs>

### 4.4 启动前端

```bash
cd frontend
npm install
npm run dev
```

打开浏览器访问 <http://localhost:5173>，注册账号后即可开始对话。

### 4.5 配置真实模型（可选）

方式一：页面左下角「更换 API Key」填写 Key（保存在当前账号下，优先于全局配置）。
方式二：在 `backend/.env` 中设置：

```env
LLM_API_KEY=sk-xxxxxxxxxxxxxxxx
LLM_BASE_URL=https://api.deepseek.com
LLM_MODEL_FLASH=deepseek-flash
LLM_MODEL_PRO=deepseek-v4-pro
TAVILY_API_KEY=            # 可选：联网搜索优先使用 Tavily
```

未配置 Key 时自动进入**演示模式**，可验证 SSE、Markdown、会话管理与开关交互；回答与思考文本来自固定样例，不能替代真实模型功能验收。联网搜索会独立尝试真实检索，失败时仅显示标明用途的搜索入口。

---

## 5. Docker Compose 部署

```bash
# 在项目根目录执行
docker compose up -d --build

# 查看容器状态（应为 db / backend / frontend 三个容器，db healthy）
docker compose ps
```

| 服务 | 容器 | 端口 | 说明 |
| --- | --- | --- | --- |
| db | deepseek-db | 3306（仅容器网络） | MySQL 8.0，数据卷 `mysql_data`，健康检查 |
| backend | deepseek-backend | 8001 → 8000 | FastAPI，等待 db healthy 后启动 |
| frontend | deepseek-frontend | 3000 → 80 | Nginx 托管前端并反代 `/api`，SSE 关闭缓冲 |

- 浏览器访问：<http://localhost:3000>
- 可选环境变量：`LLM_API_KEY`、`LLM_BASE_URL`、`TAVILY_API_KEY` 通过宿主机环境变量或根目录 `.env` 传入，例如：
  ```bash
  LLM_API_KEY=sk-xxx docker compose up -d --build
  ```
- 停止并清理：`docker compose down`（加 `-v` 同时删除数据库卷）

---

## 6. Gitflow 与 GitHub 远程仓库

线上仓库：[l05ty21/-1](https://github.com/l05ty21/-1)。`origin` 指向该仓库；`offline` 保留原本机裸仓库。

- main：初始文档提交后启用 GitHub 分支保护，要求通过 PR 合并，禁止强推和删除，对管理员同样生效。
- dev：集成分支；任务从 dev 创建 feature 分支，完成后以 `--no-ff` 合并回 dev。
- feature/testing-docs：接续 Claude 的未提交工作，完善接口测试、模型协议、Docker 运行验证及文档。
- 功能集成后推送 dev，创建 dev → main 的真实 GitHub PR。PR 合并状态请查看仓库的 Pull requests 页面。
- `scripts/pr_merge.sh` 和本机裸仓库仅保留为离线示例；GitHub 发布请使用真实平台 PR，不执行模拟脚本。

```bash
git branch -a
git log --graph --oneline --all --decorate
```

---

## 7. 测试与验证

### 7.1 后端接口测试（pytest）

```bash
cd backend
python -m pytest tests -v
```

覆盖：健康检查、注册 / 登录 / 参数校验 / 401、会话 CRUD 与用户隔离、SSE 事件顺序与消息落库、重新生成、无思考 / 无搜索路径、API Key 与余额接口。测试使用独立数据库 `deepseek_chat_test` 与演示引擎，不消耗真实 Key。搜索结果在接口测试中固定；模型协议测试使用模拟 HTTP 服务，覆盖 Flash / Pro 与思考开关的四种组合。真实搜索另行冒烟验证。

测试依赖：`python -m pip install -r requirements-dev.txt`。

### 7.2 前端构建

```bash
cd frontend
npm run build
```

### 7.3 端到端界面验证

已使用 Puppeteer 驱动 Chrome 完成全流程验证并留存截图（见 `docs/screenshots/`）：注册登录 → 点击「昆明三天旅游规划」建议卡片（深度思考 + 联网搜索）→ 流式渲染思考面板 / 搜索来源 / Markdown 表格 → 重命名会话 → 新建对话切换 V4 Pro 模型并输出高亮代码块 → 刷新后历史恢复 → 删除会话 → 退出登录。浏览器控制台 0 报错、网络请求 0 失败。

---

## 8. 接口速览

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/health` | 否 | 健康检查 |
| POST | `/api/auth/register` | 否 | 注册（自动登录） |
| POST | `/api/auth/login` | 否 | 登录 |
| GET | `/api/auth/me` | 是 | 当前用户 |
| GET/POST | `/api/sessions` | 是 | 会话列表 / 新建 |
| PATCH/DELETE | `/api/sessions/{id}` | 是 | 重命名 / 删除 |
| GET | `/api/sessions/{id}/messages` | 是 | 会话历史消息 |
| POST | `/api/chat/stream` | 是 | SSE 流式对话 |
| GET | `/api/user/balance` | 是 | 余额 / 演示模式状态 |
| PUT | `/api/user/api-key` | 是 | 保存 / 清除个人 API Key |

SSE 事件：`session` →（可选 `search` start/done）→ `reasoning` / `content` 增量 → `done`；异常时 `error`。详见 `docs/规格设计文件.md`。

---

## 9. 常见问题

- **后端启动报数据库连接失败**：确认 MySQL 已启动且 `backend/.env` 中账号密码正确；后端会重试 20 次（每次 1.5 秒）并自动创建数据库。
- **Docker 无法启动**：先启动 Docker Desktop；确认 3000 / 8001 端口未被占用。
- **页面消息一次性出现**：开发环境确认通过 Vite 代理访问（`/api` → 8000）；生产 Nginx 已配置 `proxy_buffering off` 与后端 `X-Accel-Buffering: no`。
- **API Key 无效**：真实调用返回 401 时页面会提示点击「更换 API Key」重新设置；清除后自动回到演示模式。

## 接续开发验证与未完成项

- Docker 部署页面：<http://localhost:3000>；容器 API 文档：<http://localhost:8001/docs>。本地开发仍使用 5173 / 8000，二者数据库彼此独立。
- 真实模型默认使用 `deepseek-flash` / `deepseek-v4-pro`，并显式发送 `thinking.type=enabled/disabled`；开启思考不会改变所选模型。
- 官方协议参考：[模型名称](https://api-docs.deepseek.com/quick_start/pricing/)、[思考开关](https://api-docs.deepseek.com/guides/thinking_mode/)。使用第三方网关时须确认其支持这些模型和参数。
- 当前没有配置模型 API Key，真实模型回答与真实推理未联调；请在页面填写本人 Key 后验证。Claude Code 的模型额度与此项目的 DeepSeek API 额度彼此独立。
- `origin` 为真实 GitHub 仓库 `https://github.com/l05ty21/-1.git`；main 已启用要求 PR、禁止强推、禁止删除及管理员同样受限的分支保护。
- 旧截图来自前一轮本地开发验证；接续验证结论以 `docs/接续验证记录.md` 为准。
