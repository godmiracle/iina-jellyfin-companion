# 更新日志 / Changelog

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
