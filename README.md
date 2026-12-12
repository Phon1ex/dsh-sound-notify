# dsh-sound-notify（DSH 音效提醒插件）

让 **DeepSeek Harness (DSH)** 在**一轮任务结束**或**需要你授权**时，在运行 DSH 的本机播放系统提示音，不用一直盯着屏幕等它跑完。

## 功能特点

- **双事件提醒**：
  - `turn/end`：Agent 跑完一轮任务时提醒（默认仅 `completed`，可按需扩展）
  - `approval/asked`：Agent 请求批准提权 / 危险操作时提醒
- **内置图形配置页**：在侧边栏「插件 → 已安装插件 → 音效提醒」里直接提供：
  - **0–100% 音量滑动条** + 快捷音量按钮（静音 / 25% / 50% / 75% / 100%）
  - **实时「测试播放 / 试听」按钮**（拖动滑块后直接试听，不用先保存）
  - **12 种内置系统音效下拉选择**（深浅色主题自适应，也支持填自定义音频路径）
  - 总开关、完成/授权开关、仅主会话提醒、短任务过滤与冷却防抖
  - 保存后**原地生效，无需重启**
- **零外部 npm 依赖**：安装快，不依赖额外二进制或 npm 依赖下载。
- **跨平台**：支持 Windows（`System.Media.SoundPlayer` + PCM 音量无削波缩放）、macOS（`afplay -v`）与 Linux（`paplay`）。

## 安装方法

### 方式一：DSH 图形界面通过 GitHub 安装（推荐）

1. 打开 DeepSeek Harness 左侧边栏 **插件**；
2. 点击右上角 **添加插件** → **安装第三方插件**；
3. 输入仓库地址并点击 **安装**：
   ```text
   github:Phon1ex/dsh-sound-notify
   ```
   （或完整地址 `https://github.com/Phon1ex/dsh-sound-notify.git`）
4. 安装完成后点击 **立即启用** 即可。

### 方式二：通过 `.tgz` 离线安装包安装（适合无法访问 GitHub 的环境）

1. 从 [Releases](https://github.com/Phon1ex/dsh-sound-notify/releases) 下载 `dsh-sound-notify-1.2.0.tgz`（或由朋友直接发送）；
2. 在 DSH 中打开 **插件 → 添加插件 → 安装第三方插件**；
3. 填入该 `.tgz` 文件的**本地绝对路径**（例如 `C:\Users\你的用户名\Downloads\dsh-sound-notify-1.2.0.tgz`）并点击 **安装 → 立即启用**。

### 方式三：命令行安装

```bash
dsh plugin add github:Phon1ex/dsh-sound-notify
```

## 使用与配置

安装启用后，打开 **侧边栏 → 插件 → 已安装插件 → 音效提醒**，页面顶部即显示 **音效与音量设置**：

| 配置项 | 默认值 | 说明 |
|---|---|---|
| `enabled` | `true` | 总开关 |
| `volume` | `100` | 播放音量百分比（`100` = 最大不失真响度，`0` = 静音） |
| `onTurnEnd` | `true` | 一轮任务完成时提醒 |
| `turnEndSound` | `notify` | 任务完成音效 |
| `onApproval` | `true` | Agent 请求授权时提醒 |
| `approvalSound` | `chime` | 授权提醒音效 |
| `rootSessionsOnly` | `true` | 只对主会话提醒（忽略 subagent 子会话） |
| `minTurnMs` | `0` | 短于该毫秒数的任务不提醒（`0` = 一律提醒） |
| `cooldownMs` | `300` | 两条提醒的最小间隔毫秒数 |

### 内置音效预设

`notify`、`notify2`、`email`、`messaging`、`ding`、`chime`、`chord`、`tada`、`alert`、`error`、`subtle`、`none`（静音）。

如需自定义音频文件，可在 profile 的 `cordis.patch.yml` 中将 `turnEndSound` / `approvalSound` 设为音频绝对路径（Windows 需 `.wav` 格式）。

### 排查日志

默认开启轻量调试日志（上限 256 KB 自动轮转），路径位于系统临时目录：

- Windows：`%TEMP%\dsh-sound-notify\sound-notify.log`
- macOS / Linux：`/tmp/dsh-sound-notify/sound-notify.log`

## 许可证

[MIT](./LICENSE)
