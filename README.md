# PlanTodo · 日计

> **现实预算 · 白昼节拍 · 晚间收尾**  
> 一款本地优先（Local-First）的每日规划与执行工具，专为解决“头天脑内把明天排得太满，白天失去抓手与进度感知，晚上才发现一堆任务没做完”而设计。

---

## 为什么做 PlanTodo？

普通的待办清单允许你无限添加任务、自动无脑顺延，结果清单很快变成焦虑堆场。**PlanTodo** 用一套克制的每日三步闭环来对抗“过度规划”与“白天失控”：

```mermaid
flowchart LR
    Inbox["脑内收集箱\n随时零门槛倾倒念头"] --> Tomorrow["规划明天\n时间预算软预警 + 核心3件硬上限"]
    Tomorrow --> Today["执行今天\n此刻专注 + 白昼节拍尺 + 节点提醒"]
    Today --> Shutdown["晚间收尾 30s\n盘点 + 逐条表决未完成"]
    Shutdown -->|移入明天| Tomorrow
    Shutdown -->|退回收集箱| Inbox
    Shutdown -->|生成复盘| Review["7 / 30 天复盘洞察\n完成率 + 估算偏差建议"]
```

---

## 核心特性

### 1. 规划明天（防过载）
- **明日容量标尺**：为任务快速点选预估耗时（`0:15 / 0:30 / 1:00 / 2:00` 或自定义），实时与当日可用专注预算（默认 `6:00`，支持步进微调）对比；`85%–100%` 呈现斜纹缓冲偏紧提示，超过 100% 亮起红色超载预警。
- **核心必做硬上限（最多 3 件）**：每天最多标记 3 件核心任务（MIT）；支持拖拽排序及核心/备选跨区拖放，满 3 件时弹出替换引导。
- **收集箱速挑 & 常用例行模板**：底部可展开收集箱抽屉与例行模板抽屉，一键把高频固定事项或念头排入明日核心/备选。

### 2. 执行今天（强感知）
- **白昼节拍尺（Dual-Track Horizon Bar）**：双轨实时对比「今日白天已流逝 %」与「有效推进 %」（已完成项 + 进行中任务的实际专注时长与子步骤部分折算）；落后超过 15% 时以细斜纹呈现差值。
- **此刻专注卡片**：顶部锁定当前唯一任务，默认按**剩余预估时长**倒计时（不硬截断 60m，也支持番茄 25m 与正计时），状态持久化至本地防重启丢失；勾选任务行会自动结算停表；内置轻量自定义任务切换菜单与「折叠已完成」开关。
- **防误删撤销与效率快捷键**：删除或完成任务支持 `Ctrl+Z` 及 Toast 5 秒一键撤销；支持 `1–5` 切视图、`Space` 启停专注、`C` 打开全屏时钟、`/` 或 `N` 快速聚焦添加框。
- **全屏桌面时钟（沉浸专注）**：内置 4 种时钟模式——**数字时钟**（含零依赖公历/农历/星期）、**3D 翻页时钟**、**专注倒计时**（与今日任务双向联动，同时支持自由倒计时与提示音）、**秒表**（支持 `0.01s` 毫秒精度）；支持 9 套克制主题、点击/按 `H` 唤出自动隐藏底栏、双击/`F11` 原生真全屏（Electron + Web）与屏幕防休眠（Wake Lock）。
- **多天未收尾合并兜底**：若过去连续几天忘记收尾，次日顶部自动汇总并支持一键合并收尾。

### 3. 晚间收尾与复盘洞察（不堆积）
- **引导式 30 秒收尾 + 连续顺延拆解引导**：对每条未完成项强制逐条表决（`明天` / `收集箱` / `放弃`）；当某项任务即将迎来第 3 次及以上顺延时，当场弹出防拖延引导，鼓励拆出一个 `0:15` 的最小第一步或果断放弃；收尾后修改当日任务会自动同步复盘记录。
- **7 / 30 天复盘统计**：查看完成率趋势、核心达成率、规划总时长偏差与**单任务真实投入 vs 预估校准**、高频未完成原因排行与现实预算建议。

### 4. 本地优先与桌面客户端体验
- **Windows 桌面客户端（Electron）**：支持打包为 NSIS 安装版与单文件便携版 `.exe`，内置 Google Flow 定制多分辨率品牌图标。
  - **沉浸式顶栏 & 深色防闪白**：融合 Windows 原生窗口控制按钮，冷启动即同步浅/深色背景与多显示器越界保护。
  - **迷你专注悬浮条（Mini Mode）**：一键收缩为屏幕角落 `360×104` 置顶小条，仅保留当前任务、倒计时与完成按钮。
  - **系统托盘常驻 & 全局快捷键**：点击关闭最小化到托盘（首次提示），悬停实时显示进度/倒计时；按 `Ctrl+Alt+P` 在任意应用一键唤起/隐藏。
  - **本地同步目录静默自动备份**：可在设置中选择 OneDrive / 坚果云等本地目录，每次晚间收尾后自动写入最新 JSON 备份。
- **零注册、完全离线**：数据持久化于本机 `IndexedDB`（自动降级 `localStorage`），代码层抽离统一 `PlanRepository` 接口以便后续平滑接入云同步；内置 **JSON 完整备份导出与导入恢复**。
- **账本式界面**：纯白底色、深墨文字、细分隔线、等宽 `h:mm` 数字与松针绿单一强调色（仅超载出现红色），搭配 200px 窄侧栏与 720px 单列居中布局，支持浅色 / 深色 / 跟随系统与移动端响应式。
- **节点提醒**：支持配置午间核对、下午冲刺与晚间收尾时间，并在授权后发送系统桌面通知。

---

## 技术栈

- **框架**：React 19 + TypeScript + Vite 6
- **桌面端**：Electron 35 + electron-builder + rcedit
- **样式**：Tailwind CSS v4 + 自定义 CSS Design Tokens
- **状态管理**：Zustand 5
- **图标与资产**：Google Flow 定制原图 + sharp / png-to-ico 多分辨率切片 + Lucide React
- **本地存储**：原生 IndexedDB（`localStorage` 降级）+ JSON 快照校验
- **测试**：Vitest + Testing Library + jsdom

---

## 快速开始

### 环境要求
- Node.js >= 20
- pnpm >= 9（推荐使用 `pnpm`）

### 本地运行

```bash
# 1. 克隆仓库
git clone https://github.com/coinzc/PlanTodo.git
cd PlanTodo

# 2. 安装依赖
pnpm install

# 3. 启动开发服务器
pnpm dev
```

打开终端输出的地址（默认 `http://localhost:5173`）即可开始使用。首次进入空白页面时，可点击「一键体验示例数据」快速感受完整闭环。

### 常用命令

```bash
pnpm dev             # 启动 Web 开发服务器
pnpm desktop:dev     # 并行启动 Vite 与 Electron 桌面端开发窗口
pnpm desktop:build   # 构建并打包 Windows NSIS 安装包与便携版 .exe（输出至 release/）
pnpm icons:gen       # 从 build/source-icon.jpg 重新切片生成多分辨率 .ico / 托盘图标
pnpm test -- --run   # 单次运行全部自动化测试
pnpm typecheck       # 执行 TypeScript 类型检查
pnpm build           # 类型检查并构建前端生产产物（输出至 dist/）
```

> **提示（国内网络加速打包）**：首次打包下载 Electron / NSIS 二进制时，可在 PowerShell 中先设置镜像环境变量：
> ```powershell
> $env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
> $env:ELECTRON_BUILDER_BINARIES_MIRROR='https://npmmirror.com/mirrors/electron-builder-binaries/'
> pnpm desktop:build
> ```

### 自动发布 Windows Release（GitHub Actions）

项目已内置 [.github/workflows/release.yml](.github/workflows/release.yml)。每次更新 `package.json` 版本号并推送 `v*` 标签时，GitHub Actions 会自动在 Windows 云端环境执行类型检查、单元测试、Electron 打包，并将 NSIS 安装包与便携版 `.exe` 自动附加发布到 GitHub Releases：

```bash
git tag -a v0.2.1 -m "PlanTodo v0.2.1"
git push origin main --follow-tags
```

---

## 项目结构

```text
build/               # Google Flow 源图、多分辨率 icon.ico 与托盘图标
electron/            # Electron 主进程（app:// 协议、托盘、快捷键）与 Preload 桥接
scripts/             # 图标多尺寸切片与 Windows 可执行文件 rcedit 嵌入脚本
src/
├── components/
│   ├── clock/       # 全屏桌面时钟（数字、3D 翻页、专注联动倒计时、秒表、9 主题）
│   ├── layout/      # AppShell 侧边栏、移动端底栏与全局 Toast
│   ├── today/       # 今日执行、白昼节拍尺、此刻专注卡片
│   ├── tomorrow/    # 明日规划、容量预算标尺
│   ├── shutdown/    # 晚间收尾 2 步表决弹窗
│   ├── inbox/       # 脑内收集箱
│   ├── review/      # 7/30 天复盘统计与估算偏差诊断
│   ├── settings/    # 预算、提醒、主题与 JSON 备份恢复
│   └── shared/      # 统一任务卡片、时长选择器、核心 3 件替换弹窗
├── hooks/           # 防漂移专注计时器与分钟级节拍/通知 Hook
├── storage/         # PlanRepository 抽象、IndexedDB 适配器与示例数据
├── store/           # Zustand 核心状态中心与领域规则
├── types/           # TypeScript 领域模型与常量定义
└── utils/           # 本地时区日期工具与节拍/复盘指标算法
```

---

## 许可证

本项目基于 [MIT License](./LICENSE) 开源。
