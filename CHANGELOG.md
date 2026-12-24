# 更新日志 / Changelog

## v0.2.3 — 2026-12-24

IINA 插件 0.2.3 · 油猴脚本 1.2.9 / IINA plugin 0.2.3 · Userscript 1.2.9

### 中文

- 修复高版本 Emby 详情页外部播放器按钮位置偏右、显示在媒体选择器上方的问题。
- 在 Emby 原生播放操作组内增加独立、左对齐的外部播放器行，窄屏自动换行。
- Emby STRM 直连新增 PlaybackInfo 查询、准确匹配媒体源、保留原始签名链接及「检测播放线路」，未获得直链或需要特殊请求头时回退至 Emby 接口。
- 处理原生控件延迟渲染导致工具栏顺序变化的情况，保留 Jellyfin 原有布局、设置及播放逻辑。IINA 插件仅为组合发布递增版本。

### English

- Fix external-player buttons appearing too far right and above media selectors in newer Emby detail pages.
- Mount a separate, left-aligned external-player row within Emby's native playback controls, with responsive wrapping.
- Resolve Emby STRM URLs through PlaybackInfo, match the selected media source, preserve signed URLs and expose route diagnostics; fall back to Emby when a source is unavailable or requires special headers.
- Handle late-rendered native controls while preserving Jellyfin's existing layout, settings and playback behavior. The IINA plugin version is bumped only for a coordinated release.

## v0.2.2 — 2026-12-24

IINA 插件 0.2.2 · 油猴脚本 1.2.8 / IINA plugin 0.2.2 · Userscript 1.2.8

### 中文

- 油猴脚本显示名称更改为 Jellyfin 外部播放器 · STRM（原 embyLaunchPotplayer）。
- 保留原作者 @bpking、原项目链接及 MIT 版权声明，添加 @godmiracle 的 STRM 适配和维护署名。
- 保留原脚本路径、更新地址、内部设置键及 Emby 兼容功能。播放行为和 IINA 桥接逻辑不变，插件版本仅为组合发布递增。

### English

- Rename the userscript to Jellyfin External Player · STRM (formerly embyLaunchPotplayer).
- Retain original author @bpking, upstream repository and MIT copyright notice; credit @godmiracle for STRM adaptation and maintenance.
- Preserve the script path, update URLs, settings keys and Emby compatibility. Playback and IINA bridge behavior are unchanged; the plugin version is bumped for a coordinated release.

## v0.2.1 — 2026-12-24

IINA 插件 0.2.1 · 油猴脚本 1.2.7 / IINA plugin 0.2.1 · Userscript 1.2.7

### 中文

- 首次公开发布 Jellyfin Companion · STRM。
- 配合油猴脚本，保留 STRM 原始视频直链，自动加载 Jellyfin 外挂字幕并同步播放进度。
- 支持 SRT、ASS、SSA、VTT 等 IINA 可识别的字幕格式。
- 配对令牌存储在 IINA 本地插件偏好设置中，不加入远程视频直链。
- 提供双语安装与排错指南、GitHub 更新配置、自动化构建和发布流程。
- STRM 桥接模式暂不支持自动整季播放列表；普通 Jellyfin 下载链接仍使用原版行为。

### English

- First public release of Jellyfin Companion · STRM.
- Preserve original STRM direct-play URLs, load external Jellyfin subtitles and report playback progress with the companion userscript.
- Support IINA-compatible subtitle formats such as SRT, ASS, SSA and VTT.
- Keep pairing credentials in local IINA plugin preferences, out of the remote video URL.
- Provide bilingual setup and troubleshooting, GitHub update configuration, and automated build and release workflows.
- Automatic season playlists are disabled in STRM bridge mode; ordinary Jellyfin download links retain upstream behavior.
