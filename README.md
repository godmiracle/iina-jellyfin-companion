# Jellyfin Companion · STRM

**中文** | [English](README.en.md)

Mac 上的轻量 Jellyfin 播放桥接插件，基于 [yxwyoyoyo/iina-jellyfin-companion](https://github.com/yxwyoyoyo/iina-jellyfin-companion)，配合 Jellyfin 外部播放器 · STRM 油猴脚本（原 embyLaunchPotplayer），让 IINA 在 STRM 直连播放时自动加载 Jellyfin 外挂字幕并同步播放进度。

> 适用于使用 Jellyfin 管理本地 STRM、外挂字幕和元数据，同时由播放器直接访问远程视频链接的媒体库。无需在 IINA 内另建媒体库，也无需新增视频中转服务。

## 下载与版本

[正式发布](https://github.com/godmiracle/iina-jellyfin-companion/releases) · [更新日志](CHANGELOG.md) · [构建状态](https://github.com/godmiracle/iina-jellyfin-companion/actions)

| 组件 | 版本 | 安装 |
| --- | --- | --- |
| IINA Jellyfin Companion · STRM | 0.2.3 | [下载 .iinaplgz](https://github.com/godmiracle/iina-jellyfin-companion/releases/download/v0.2.3/Jellyfin-Companion-STRM-v0.2.3.iinaplgz) |
| Jellyfin 外部播放器 · STRM | 1.2.9 | [安装油猴脚本](https://raw.githubusercontent.com/godmiracle/iina-jellyfin-companion/main/userscript/embyLaunchPotplayer.user.js) |

也可以在 IINA 的插件设置中选择「从 GitHub 安装」，输入 `godmiracle/iina-jellyfin-companion`。建议首次使用下载包，以便确认安装的是匹配版本。

## 特性

- 保留 STRM 原始 HTTP(S) 视频地址及 302 直连，不通过额外的服务器中转视频。
- 从 Jellyfin 的字幕 API 获取本地外挂字幕，支持 SRT、ASS、SSA、VTT 等 IINA 兼容格式。
- 依据真实影片 ID 和媒体源 ID 匹配外挂字幕、同步播放进度。
- 油猴脚本负责读取当前媒体源及字幕选择，也可继续使用 SenPlayer 等原有播放器。
- 不修改 IINA 源码，不关闭其 URL Scheme 安全机制。
- 只在 IINA 启用桥接时追加配对标记，插件在 mpv 打开视频前移除该标记。

## 安装及首次配对

**要求：** macOS、IINA 1.4 或更新版本（开发时使用 1.5.2）、已登录的 Jellyfin Web、Tampermonkey 等兼容油猴脚本管理器。建议通过可信的 HTTPS 地址访问 Jellyfin。

1. 在 IINA → 设置 → 插件，停用原版 Jellyfin Companion 及其他 Jellyfin 播放进度同步插件，避免重复上报。
2. 下载并打开上方 `.iinaplgz`，或从 IINA 的插件设置中安装本地包。开启插件并重新启动 IINA。
3. 安装/更新上方油猴脚本，刷新 Jellyfin 网页。在任意影片详情页点击外部播放器旁的齿轮。
4. 将 IINA 加入选用的播放器，保留「STRM 直连」开启，点击「复制 IINA 配对配置」。
5. 在 IINA → 设置 → 插件 → Jellyfin Companion · STRM → 偏好设置，将配置粘贴到配对框，关闭设置保存。**配置包含当前登录令牌，勿分享，粘贴后可清空剪贴板。**
6. 回到 Jellyfin，在脚本设置中开启「IINA STRM 字幕桥接」，保存并点击 IINA。
7. 播放开始后，检查 IINA 的字幕菜单；正常时会提示 `Jellyfin: loaded N/N subtitles`。如果有多条外挂字幕，可手动选择所需轨道。

> 原 embyLaunchPotplayer 用户：脚本已更名，保留原更新链接和内部设置标识。若脚本管理器将其识别为新脚本，请停用旧版，避免重复按钮。

## 工作原理

```mermaid
flowchart LR
  A[Jellyfin Web / 油猴脚本] -->|视频链接 + 非令牌影片标记| B[IINA 插件]
  B -->|移除标记，恢复原始 URL| C[远程视频源]
  B -->|影片 ID 与媒体源 ID| D[Jellyfin API]
  D -->|本地外挂字幕| B
  B -->|播放进度| D
```

脚本为 IINA 附加一段 URL 标记，仅包含随机配对标识、影片 ID、媒体源 ID 和字幕索引。插件通过 mpv 的 `on_load` 钩子还原原始链接，调用 Jellyfin API 获取外挂字幕，再通过 IINA 官方 API 加载字幕。

配对配置由用户主动从浏览器复制到 IINA，本地插件偏好设置存储登录令牌（**不是系统钥匙串**）。令牌不会被加入远程视频直链。请勿将配对配置、登录信息、带 `api_key` 的链接提交到 GitHub 或贴到 Issue。

## Emby STRM 直连

在 Emby 影片详情页，点击原生播放操作下方的外部播放器设置，开启「STRM 直连」并保存。再次进入设置点击「检测播放线路」，查看脚本是否解析到原始 HTTP(S) 链接，或回退到 Emby 播放接口。检测仅请求媒体元数据，不请求视频、不跟随 302；真实可播放性取决于远程源、播放器的网络访问和重定向支持。需要请求头、打开会话或未暴露原始链接的媒体源会回退到服务器接口。原始链接不会附加 Emby Token。IINA 的外挂字幕桥接仍仅支持 Jellyfin。

## 常见问题

| 现象 | 建议 |
| --- | --- |
| 没有看到「复制 IINA 配对配置」 | 在脚本中选用 IINA、保存，确认当前是 Jellyfin 而非 Emby |
| 提示检查配对配置 | 重新复制配对配置，粘贴后关闭 IINA 设置；账号或服务器变更后也需要重新配对 |
| 字幕没有加载 | 先确认 Jellyfin 网页播放器能显示字幕，并通过脚本「检测字幕」验证接口，检查 IINA 插件控制台（分享前删除凭证） |
| 视频无法播放 | 关闭 IINA STRM 字幕桥接，确认原 IINA 直连能够正常播放；某些视频源可能限制播放器或重定向 |
| 进度同步重复 | 停用其他 Jellyfin 进度同步插件 |
| 油猴脚本更新 | 使用上方 GitHub 安装链接，此版本配置了同仓库的更新地址 |

STRM 桥接模式暂不自动构建整季播放列表，因为上游 Download API 可能只返回 STRM 文本。普通 Jellyfin Download URL 仍沿用上游行为。Movist Pro 的网络播放兼容性未保证；本插件的适配对象是 IINA。

## 开发与构建

需要 Node.js 18+ 和 Python 3；macOS、Linux 均可构建，无需安装 IINA。

```sh
npm ci
npm run check
npm run pack
```

- `src/`：插件源代码
- `dist/index.js`：构建后的插件入口，供 IINA 从 GitHub 安装
- `userscript/`：油猴脚本及其测试
- `downloads/`：首版备用安装包
- `build/release/`：本地构建的安装包

### 更新与发布

- IINA：通过 GitHub 仓库安装，或安装本仓库下载的插件包后，在 IINA 插件设置中检查更新。插件标识保持不变，更新通常保留配对设置；必要时重新配对。
- 油猴：使用上方安装链接，脚本管理器会根据 `@version` 和更新地址检查更新。
- 维护者：更新 `Info.json`、`package.json`、`package-lock.json` 的版本，递增 `ghVersion`；油猴脚本变更时同步更新其 `@version`。更新双语日志、README 版本与下载指引，运行 `npm run check` 并提交生成的 `dist/index.js`。
- 将新版本的 `Info.json` 合并到 main 会自动发布，也可在 Actions → Publish release → Run workflow 中手动发布，或推送与插件版本一致的 `vX.Y.Z` 标签。流程会校验版本、打包、生成 SHA-256 校验文件并创建 GitHub Release，不覆盖已发布的版本。

v0.2.3 / v1.2.9 调整 Emby 详情页外部播放器按钮的位置：原生播放操作下方独立一行、左对齐、窄屏自动换行；Emby STRM 直连优先查询 PlaybackInfo 并增加线路检测；Jellyfin 布局和播放逻辑不变。v0.2.2 / v1.2.8 仅更新油猴脚本名称、作者署名及发布信息，播放逻辑未改动。v0.2.1 / v1.2.7 是首次 GitHub 发布版本，在已测试的本地适配版 v0.2.0 / v1.2.6 基础上整理发布信息与更新地址，播放逻辑未改动。自动化测试覆盖 STRM 配对、原始链接恢复、字幕 API、媒体源选择与进度同步。不同 Jellyfin 服务器、远程视频源和 IINA 版本仍需自行验证。

## 署名及许可证

- IINA 插件原项目：[yxwyoyoyo/iina-jellyfin-companion](https://github.com/yxwyoyoyo/iina-jellyfin-companion)，MIT，保留 [LICENSE](LICENSE) 与 [原版 README](UPSTREAM-README.md)。
- 油猴脚本原项目：[bpking1/embyExternalUrl](https://github.com/bpking1/embyExternalUrl)，MIT，原作者 @bpking，版权声明保留 jerry1119，保留 [原始许可证](userscript/LICENSE)。
- STRM 适配及维护：[@godmiracle](https://github.com/godmiracle)。

非 Jellyfin 或 IINA 官方项目。请仅用于有权访问的媒体及服务器。
