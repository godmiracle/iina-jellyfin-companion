# Jellyfin Companion · STRM

[中文](README.md) | **English**

A lightweight Jellyfin playback companion for IINA on macOS, forked from [yxwyoyoyo/iina-jellyfin-companion](https://github.com/yxwyoyoyo/iina-jellyfin-companion). Together with the Jellyfin External Player · STRM userscript (formerly embyLaunchPotplayer), it loads Jellyfin external subtitles and reports playback progress while playing an STRM's original video URL.

Ideal for libraries where Jellyfin manages local STRM files, metadata and external subtitles, and the player accesses remote videos directly. No additional media browser or video proxy is required.

## Downloads

[Releases](https://github.com/godmiracle/iina-jellyfin-companion/releases) · [Changelog](CHANGELOG.md) · [Build status](https://github.com/godmiracle/iina-jellyfin-companion/actions)

| Component | Version | Install |
| --- | --- | --- |
| IINA Jellyfin Companion · STRM | 0.2.3 | [Download .iinaplgz](https://github.com/godmiracle/iina-jellyfin-companion/releases/download/v0.2.3/Jellyfin-Companion-STRM-v0.2.3.iinaplgz) |
| Jellyfin External Player · STRM | 1.2.9 | [Install userscript](https://raw.githubusercontent.com/godmiracle/iina-jellyfin-companion/main/userscript/embyLaunchPotplayer.user.js) |

Alternatively, select Install from GitHub in IINA's plugin settings and enter `godmiracle/iina-jellyfin-companion`. For first-time setup, the local package makes it easier to confirm the matching version.

## Features

- Preserve the original HTTP(S) STRM video URL and its 302 redirects; no added video proxy.
- Load Jellyfin external subtitle files in supported formats such as SRT, ASS, SSA and VTT.
- Match the actual item and media source IDs for subtitles and playback reporting.
- Continue to use existing userscript launchers, including SenPlayer.
- No changes to IINA source code or relaxation of URL scheme security restrictions.
- Only append bridge metadata for IINA when explicitly enabled, then remove it before mpv opens the stream.

## Installation and initial pairing

**Requirements:** macOS, IINA 1.4 or later (development used 1.5.2), a signed-in Jellyfin Web session, and a compatible userscript manager such as Tampermonkey. A trusted HTTPS Jellyfin address is recommended.

1. In IINA Settings → Plugins, disable the upstream Jellyfin Companion and other Jellyfin playback-reporting plugins to avoid duplicate updates.
2. Open the downloaded `.iinaplgz`, or choose Install Local Package in IINA's plugin settings. Enable the plugin and restart IINA.
3. Install/update the linked userscript and refresh Jellyfin Web. Open a video details page, then click the gear beside the external player buttons.
4. Select IINA, keep **STRM 直连** (STRM direct play) enabled, and click **复制 IINA 配对配置** (Copy IINA pairing configuration).
5. In IINA Settings → Plugins → Jellyfin Companion · STRM → Preferences, paste the copied configuration in the pairing field and close Settings to save. **It contains the current login token; do not share it. Clear the clipboard after pasting if desired.**
6. Back in Jellyfin, enable **IINA STRM 字幕桥接** (IINA STRM subtitle bridge), save, and click IINA.
7. Check the subtitle menu after playback starts. The plugin should display `Jellyfin: loaded N/N subtitles`. If there are multiple external tracks, select the desired track in IINA.

> Existing embyLaunchPotplayer users: the display name changed, but the update URL and internal settings keys are unchanged. If your manager installs it as a separate script, disable the old one to avoid duplicate buttons.

## How it works

```mermaid
flowchart LR
  A[Jellyfin Web and userscript] -->|Video URL and non-token item marker| B[IINA plugin]
  B -->|Strip marker; restore original URL| C[Remote video source]
  B -->|Item ID and media source ID| D[Jellyfin API]
  D -->|External subtitles| B
  B -->|Playback progress| D
```

The userscript appends an IINA-specific URL marker containing only a random pairing identifier, item ID, media source ID and subtitle index. The plugin uses mpv's `on_load` hook to restore the original video URL, retrieves the external subtitle files from Jellyfin, and loads them through IINA's plugin API.

The user explicitly copies the pairing configuration from the browser to IINA. The Jellyfin login token is stored in the plugin's local preferences (**not the system Keychain**), and is not added to the remote video URL. Never submit pairing configs, authentication data or URLs containing `api_key` to GitHub or issues.

## Emby STRM direct play

In an Emby item detail page, open the external-player settings below native playback controls, enable **STRM direct play**, and save. Reopen settings and click **检测播放线路** (Check playback route) to inspect whether an original HTTP(S) URL was selected or the Emby streaming endpoint was used. This only resolves media metadata; it does not request video bytes or follow redirects. Actual playback depends on the source, network and player's redirect support. Sources requiring special headers or an opening session, or not exposing an original URL, fall back to the server endpoint. Emby tokens are never appended to raw URLs. IINA subtitle bridging remains Jellyfin-only.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Copy IINA pairing button is missing | Select IINA in the userscript settings and save; verify this is Jellyfin, not Emby |
| Pairing configuration warning | Copy a fresh config, paste it and close IINA Settings; re-pair after changing account or server |
| Subtitles do not appear | Confirm the native Jellyfin Web player recognizes them, use the userscript's **检测字幕** (Check subtitles) button, and inspect IINA's plugin console (redact credentials) |
| Video cannot open | Disable the IINA bridge and test plain IINA direct play; some remote sources may restrict players or redirects |
| Duplicate playback updates | Disable other Jellyfin progress-sync plugins |
| Userscript updates | Install from the GitHub link above; the script points its update URL to this repository |

Automatic season playlist population is disabled in STRM bridge mode because the upstream Download API might return an STRM text file instead of a video. Ordinary Jellyfin Download URLs retain upstream behavior. Network playback compatibility with Movist Pro is not guaranteed; this plugin targets IINA.

## Development and build

Node.js 18+ and Python 3 are required. Packaging works on macOS and Linux without an IINA installation.

```sh
npm ci
npm run check
npm run pack
```

- `src/`: plugin source
- `dist/index.js`: bundled plugin entry for IINA's GitHub installation
- `userscript/`: userscript and its test
- `downloads/`: initial fallback package
- `build/release/`: locally generated plugin archives

### Updates and releases

- IINA: Install from this GitHub repository or its plugin package, then check for updates in IINA plugin settings. The plugin identifier stays unchanged, so preferences should normally be retained; re-pair if needed.
- Userscript: Install using the link above; compatible managers check the script version and update URL.
- Maintainers: Update the version in `Info.json`, `package.json` and `package-lock.json`, increment `ghVersion`, and bump the userscript version when it changes. Update the bilingual changelog, README versions and download guidance. Run `npm run check` and commit the generated `dist/index.js`.
- Merging a new version of `Info.json` into main publishes automatically. Alternatively, select main in Actions → Publish release → Run workflow, or push a matching `vX.Y.Z` tag. The workflow validates versions, packages files, produces SHA-256 checksums and creates a GitHub release without overwriting an existing release.

v0.2.3 / v1.2.9 places Emby external-player controls on a separate left-aligned row below native playback controls with responsive wrapping. Emby STRM resolution now consults PlaybackInfo and offers a route diagnostic; Jellyfin layout and playback logic are unchanged. v0.2.2 / v1.2.8 updates the userscript display name, attribution and release metadata only. v0.2.1 / v1.2.7 is the first GitHub publishing version. It updates metadata and update links from the tested local v0.2.0 / v1.2.6 pair without changing playback behavior. Automated tests cover STRM pairing, original URL recovery, subtitle API, media-source selection and progress sync. Different Jellyfin servers, remote video sources and IINA versions still need real-world validation.

## Credits and licenses

- Original IINA plugin: [yxwyoyoyo/iina-jellyfin-companion](https://github.com/yxwyoyoyo/iina-jellyfin-companion), MIT; see [LICENSE](LICENSE) and [upstream README](UPSTREAM-README.md).
- Original userscript: [bpking1/embyExternalUrl](https://github.com/bpking1/embyExternalUrl), MIT; original author @bpking, copyright notice jerry1119; see retained attribution in the script and its [license](userscript/LICENSE).
- STRM adaptation and maintenance: [@godmiracle](https://github.com/godmiracle).

Independent community project; not affiliated with Jellyfin or IINA. Use only with media and servers you are authorized to access.
