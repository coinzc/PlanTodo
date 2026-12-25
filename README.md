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

## 核心特性（v1.0.0）

### 1. 规划未来与近 7 日轻量视界（防过载）
- **近 7 日滚动视界 + 容量标尺**：保留极简 5 导航，规划页顶部附带明天至 `+7d` 的 7 日胶囊条（含每日预算占用微缩条）；结合近 14 天个人估时偏差系数预警，超载自动提示。
- **核心必做硬上限（最多 3 件）**：每天最多标记 3 件核心任务（MIT）；支持拖拽排序及核心/备选跨区拖放，满 3 件时弹出原子替换引导。
- **Schema v3 智能周期例行模板**：支持为固定事项设定「每天 / 工作日 / 周末 / 自定义星期」及默认固定时段，规划与晨间开局时一键批量注入当日匹配项。
- **自然语言行内速记 & 全局闪念窗**：支持 `45m / 1.5h`、`@14:00`、`!core`、`#今天/#明天`、`#会议` 实时解析；应用内按 `Q`、Electron 桌面端跨应用按 `Ctrl+Alt+N` 即可 3 秒速记不打断心流。

### 2. 执行今天与会议预算联动（强感知）
- **晨间开局仪式（Morning Kickoff）**：早起空今日页提供动态余量预算建议、匹配例行一键注入与收集箱速挑，30 秒排定今天。
- **今日轻量时间轴 & 会议占用扣减**：支持任务拖入 `15m` 吸附时段、底边拖拽调时长与完工时间实时推算；支持离线导入或订阅只读 `.ics` 日历，固定会议以斜纹占位自动绕行专注任务并提示一键扣减净专注预算。
- **白昼节拍尺与专注微闭环**：双轨对比白天流逝与有效推进；倒计时归零触发系统桌面通知，支持 `+5m/+15m` 续钟、不计入工时的 `5m` 番茄休息态、9 主题全屏时钟与迷你专注悬浮条。
- **全局命令与历史检索（`Ctrl+K`）**：毫秒级模糊搜索全部历史任务、备注、子步骤、收尾日志与快捷动作，支持直达定位。

### 3. 晚间收尾与复盘资产化（不堆积）
- **引导式 30 秒收尾 + 连续顺延拆解引导**：对未完成专注项逐条表决（`明天` / `收集箱` / `放弃`），3 次及以上顺延自动触发拆小步引导；主动改期不计入拖延顺延。
- **52 周热力图、估时偏差散点与周报导出**：支持近 7 天 / 本周 / 本月环比复盘；点击热力图或日志可展开当日任务账单与备注；一键复制/下载 Markdown 周期复盘小结。

### 4. 本地优先、BYOS 无账号同步与 PWA
- **Windows 桌面客户端（Electron）**：支持 NSIS 安装版与单文件便携版 `.exe`、沉浸式顶栏、托盘常驻、`Ctrl+Alt+P` 唤起、`Ctrl+Alt+N` 全局速记、迷你悬浮条与 GitHub Release 自动检查更新。
- **无账号跨端同步（BYOS）**：支持本地云盘目录（OneDrive / 坚果云）双向守护（启动自动感知另一设备新备份，先存本地快照再安全导入）及标准 WebDAV 推拉同步。
- **离线 PWA 移动端壳层**：支持主屏幕安装、离线可用、安全区适配、右下角单手速记悬浮球与长按图标直达 `/?capture=1` 速记。
- **Schema v3 迁移与 5 槽位快照自愈**：数据全量持久化于本机 `IndexedDB`，升级/导入/清空前自动留存快照，支持一键回滚与 JSON 完整备份恢复。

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
git tag -a v1.0.0 -m "PlanTodo v1.0.0"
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
