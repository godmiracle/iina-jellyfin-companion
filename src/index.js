import { createJellyfinApi } from './lib/jellyfin-api.js';
import { createIinaPlaylistLoader } from './lib/iina-playlist.js';
import { createPlaybackController } from './lib/playback-controller.js';
import { createSeasonPlaylist } from './lib/season-playlist.js';
import { createSubtitleLoader } from './lib/subtitles.js';
import { parseBridgeUrl, hasBridgeMarker, stripBridgeUrl } from './lib/bridge.js';
import { parseJellyfinUrl } from './lib/url.js';

const { core, event, file, http, mpv, utils, preferences, playlist, console } = iina;
const PREFIX = '[Jellyfin Companion]';

function log(message) {
  // Never write a configured access token to IINA's plugin console.
  let safe = String(message).replace(/([?&](?:api_key|apikey)=)[^&#\s]+/gi, '$1[redacted]');
  try {
    const token = JSON.parse(String(preferences.get('bridge_config') || '{}')).apiKey;
    if (token) safe = safe.split(token).join('[redacted]');
  } catch {}
  console.log(`${PREFIX} ${safe}`);
}

function deviceId() {
  let value = preferences.get('device_id');
  if (!value) {
    value = `iina-jellyfin-companion-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    preferences.set('device_id', value);
    preferences.sync();
  }
  return value;
}

const api = createJellyfinApi({ http, deviceId: deviceId() });
const playback = createPlaybackController({
  api,
  getStatus: () => core.status,
  setTimer: (callback, interval) => setInterval(callback, interval),
  clearTimer: (timer) => clearInterval(timer),
  log
});
const subtitles = createSubtitleLoader({ http, utils, core, log });
const playlistLoader = createIinaPlaylistLoader({ file, utils, mpv });
const seasonPlaylist = createSeasonPlaylist({
  api,
  playlist,
  loadSeason: playlistLoader.loadSeason,
  setCurrentTitle: playlistLoader.setCurrentTitle,
  log
});
let activeUrl = null;
let pendingBridge = null;

// force-media-title is global to the player. Clear it before mpv starts loading
// the next playlist entry so IINA does not snapshot the previous video's title
// into the new row. file-loaded is too late for IINA's playlist rendering.
mpv.addHook('on_load', 50, async (next) => {
  pendingBridge = null;
  try {
    playlistLoader.clearCurrentTitle();
    const input = mpv.getString('stream-open-filename') || '';
    if (hasBridgeMarker(input)) {
      const clean = stripBridgeUrl(input);
      pendingBridge = { input, clean };
      // Only strip our own suffix. The exact original signed URL is used
      // for playback, without even the non-secret marker on the wire.
      mpv.set('stream-open-filename', clean);
    }
  } catch (error) { log('STRM hook failed: ' + error.message); }
  finally { if (next) next(); }
});

async function fileLoaded(url) {
  const reportedUrl = url || core.status.url || core.status.path;
  const sourceUrl = pendingBridge && (reportedUrl === pendingBridge.clean ||
      reportedUrl === pendingBridge.input || hasBridgeMarker(reportedUrl))
    ? pendingBridge.input : reportedUrl;
  if (sourceUrl && sourceUrl === activeUrl) return;
  activeUrl = sourceUrl || null;

  subtitles.cancel();
  const marked = hasBridgeMarker(sourceUrl);
  const context = marked
    ? parseBridgeUrl(sourceUrl, preferences.get('bridge_config'))
    : parseJellyfinUrl(sourceUrl);
  if (marked && !context) core.osd('Jellyfin STRM：请检查配对配置');
  if (!context) {
    seasonPlaylist.reset();
    await playback.stop({ capturePosition: false });
    return;
  }

  log(`Starting Jellyfin item ${context.itemId}`);
  // Upstream season entries use /Items/Download which may return STRM files.
  // Keep the direct stream and leave the user playlist untouched in bridge mode.
  if (context.bridge) seasonPlaylist.reset();
  else void seasonPlaylist.populate(context)
    .then((result) => {
      if (result.added <= 0) return;
      log(`Added ${result.added} episodes to a ${result.total}-episode season playlist`);
      core.osd(`Jellyfin: loaded ${result.total}-episode season playlist`);
    })
    .catch((error) => log(`Season playlist failed: ${error.message}`));
  const started = await playback.start(context);
  if (!started || !started.playbackInfo) {
    if (context.bridge) core.osd('Jellyfin STRM：无法获取播放信息，请检查配对配置');
    return;
  }

  const result = await subtitles.load({
    context,
    playbackInfo: started.playbackInfo,
    isCurrent: () => playback.isCurrent(started.session)
  });

  if (!playback.isCurrent(started.session)) return;
  log(`Loaded ${result.loaded}/${result.total} subtitles (${result.failed} failed)`);
  if (context.bridge || result.total > 0) {
    core.osd(`Jellyfin: loaded ${result.loaded}/${result.total} subtitles`);
  }
}

event.on('iina.file-loaded', (url) => {
  void fileLoaded(url).catch((error) => log(`File setup failed: ${error.message}`));
});
event.on('mpv.pause.changed', () => {
  void playback.reportProgress();
});
event.on('mpv.end-file', () => {
  void playback.stop({ capturePosition: true });
});
event.on('iina.window-will-close', () => {
  void playback.stop({ capturePosition: true });
});

log('Plugin loaded');

// Reloading or enabling a plugin does not emit iina.file-loaded for the file
// that is already playing. Bootstrap that file so every feature, including the
// season playlist, works immediately after installation or a plugin reload.
setTimeout(() => {
  if (core.status.idle) return;
  void fileLoaded(core.status.url || core.status.path)
    .catch((error) => log(`Initial file setup failed: ${error.message}`));
}, 0);
