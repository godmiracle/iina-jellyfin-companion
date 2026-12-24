(function(){
"use strict";
const modules={"index.js": function(load){
const { createJellyfinApi } = load("lib/jellyfin-api.js");
const { createIinaPlaylistLoader } = load("lib/iina-playlist.js");
const { createPlaybackController } = load("lib/playback-controller.js");
const { createSeasonPlaylist } = load("lib/season-playlist.js");
const { createSubtitleLoader } = load("lib/subtitles.js");
const { parseBridgeUrl, hasBridgeMarker, stripBridgeUrl } = load("lib/bridge.js");
const { parseJellyfinUrl } = load("lib/url.js");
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

return {};
},
"lib/jellyfin-api.js": function(load){
const { appendApiKey } = load("lib/url.js");
const TICKS_PER_SECOND = 10_000_000;

function responseData(response) {
  if (response?.data && typeof response.data === 'object') return response.data;
  if (typeof response?.data === 'string' && response.data.length > 0) {
    return JSON.parse(response.data);
  }
  if (typeof response?.text === 'string' && response.text.length > 0) {
    return JSON.parse(response.text);
  }
  return null;
}

function ensureSuccess(response, operation) {
  const status = Number(response?.statusCode ?? 0);
  if (status < 200 || status >= 300) {
    throw new Error(`${operation} failed with HTTP ${status || 'unknown'}`);
  }
}

function secondsToTicks(seconds) {
  const value = Number(seconds);
  return Number.isFinite(value) && value > 0 ? Math.round(value * TICKS_PER_SECOND) : 0;
}

function createJellyfinApi({ http, deviceId, version = '0.1.2' }) {
  const userIds = new Map();

  function headers(apiKey, json = false) {
    const result = {
      Accept: 'application/json',
      Authorization: `MediaBrowser Client="IINA Jellyfin Companion", Device="IINA", DeviceId="${deviceId}", Version="${version}", Token="${apiKey}"`
    };
    if (json) result['Content-Type'] = 'application/json';
    return result;
  }

  async function getUserId(context) {
    const cacheKey = `${context.serverBase}\n${context.apiKey}`;
    let userIdPromise = userIds.get(cacheKey);
    if (!userIdPromise) {
      userIdPromise = (async () => {
        const userUrl = appendApiKey(`${context.serverBase}/Users/Me`, context.apiKey);
        const userResponse = await http.get(userUrl, { headers: headers(context.apiKey) });
        ensureSuccess(userResponse, 'Users/Me');
        const userId = responseData(userResponse)?.Id;
        if (!userId) throw new Error('Users/Me returned no user ID');
        return userId;
      })();
      userIds.set(cacheKey, userIdPromise);
    }
    try {
      return await userIdPromise;
    } catch (error) {
      if (userIds.get(cacheKey) === userIdPromise) userIds.delete(cacheKey);
      throw error;
    }
  }

  async function getPlaybackInfo(context) {
    const userId = await getUserId(context);

    const authenticatedUrl = appendApiKey(
      `${context.serverBase}/Items/${encodeURIComponent(context.itemId)}/PlaybackInfo`,
      context.apiKey
    );
    const url = `${authenticatedUrl}&UserId=${encodeURIComponent(userId)}` +
      (context.mediaSourceId ? `&MediaSourceId=${encodeURIComponent(context.mediaSourceId)}` : '');
    const response = await http.get(url, { headers: headers(context.apiKey) });
    ensureSuccess(response, 'PlaybackInfo');
    const data = responseData(response);
    if (!data) throw new Error('PlaybackInfo returned no data');
    if (context.mediaSourceId) {
      const matching = data.MediaSources?.find(source => source.Id === context.mediaSourceId);
      if (!matching) throw new Error('Selected media source not found');
      return { ...data, MediaSources: [matching] };
    }
    return data;
  }

  async function getSeasonPlaylist(context) {
    const userId = await getUserId(context);
    const itemUrl = appendApiKey(
      `${context.serverBase}/Users/${encodeURIComponent(userId)}/Items/${encodeURIComponent(context.itemId)}`,
      context.apiKey
    );
    const itemResponse = await http.get(itemUrl, { headers: headers(context.apiKey) });
    ensureSuccess(itemResponse, 'Item details');
    const item = responseData(itemResponse);
    if (item?.Type !== 'Episode' || !item.SeriesId || !item.SeasonId) return null;

    const episodesUrl = appendApiKey(
      `${context.serverBase}/Shows/${encodeURIComponent(item.SeriesId)}/Episodes`
        + `?UserId=${encodeURIComponent(userId)}&SeasonId=${encodeURIComponent(item.SeasonId)}`,
      context.apiKey
    );
    const episodesResponse = await http.get(episodesUrl, { headers: headers(context.apiKey) });
    ensureSuccess(episodesResponse, 'Season episodes');
    const items = responseData(episodesResponse)?.Items;
    if (!Array.isArray(items)) return null;

    const episodes = items
      .filter((episode) => (
        episode?.Id
        && episode.Type === 'Episode'
        && episode.LocationType !== 'Virtual'
        && episode.IsMissing !== true
      ))
      .map((episode) => ({
        id: episode.Id,
        title: episode.Name || episode.Id,
        url: appendApiKey(
          `${context.serverBase}/Items/${encodeURIComponent(episode.Id)}/Download`,
          context.apiKey
        )
      }));
    const currentIndex = episodes.findIndex((episode) => episode.id === context.itemId);
    if (currentIndex === -1) return null;

    return {
      key: `${context.serverBase}\n${item.SeriesId}\n${item.SeasonId}`,
      currentIndex,
      episodes
    };
  }

  function playbackPayload(session, positionSeconds, isPaused = false) {
    return {
      ItemId: session.itemId,
      MediaSourceId: session.mediaSourceId || session.itemId,
      PlaySessionId: session.playSessionId || undefined,
      PositionTicks: secondsToTicks(positionSeconds),
      IsPaused: Boolean(isPaused),
      CanSeek: true,
      PlayMethod: 'DirectPlay'
    };
  }

  async function report(endpoint, session, positionSeconds, isPaused) {
    const url = appendApiKey(`${session.serverBase}${endpoint}`, session.apiKey);
    const response = await http.post(url, {
      headers: headers(session.apiKey, true),
      data: playbackPayload(session, positionSeconds, isPaused)
    });
    ensureSuccess(response, endpoint);
  }

  return {
    getPlaybackInfo,
    getSeasonPlaylist,
    reportStart: (session, position) => report('/Sessions/Playing', session, position, false),
    reportProgress: (session, position, paused) =>
      report('/Sessions/Playing/Progress', session, position, paused),
    reportStop: (session, position) =>
      report('/Sessions/Playing/Stopped', session, position, false)
  };
}

return {secondsToTicks,createJellyfinApi};
},
"lib/url.js": function(load){
function decode(value) {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

function queryParameters(query) {
  const result = new Map();
  for (const part of query.split('&')) {
    if (!part) continue;
    const separator = part.indexOf('=');
    const rawName = separator === -1 ? part : part.slice(0, separator);
    const rawValue = separator === -1 ? '' : part.slice(separator + 1);
    result.set(decode(rawName).toLowerCase(), decode(rawValue));
  }
  return result;
}

function parseJellyfinUrl(input) {
  if (typeof input !== 'string' || input.length === 0) return null;

  const match = input.match(/^(https?):\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?/i);
  if (!match) return null;

  const [, protocol, host, pathname, query = ''] = match;
  const itemMatch = pathname.match(/^(.*?)\/Items\/([^/]+)(?:\/|$)/i);
  if (!itemMatch) return null;

  const parameters = queryParameters(query);
  const apiKey = parameters.get('api_key') || parameters.get('apikey');
  if (!apiKey) return null;

  const basePath = itemMatch[1].replace(/\/$/, '');
  return {
    serverBase: `${protocol.toLowerCase()}://${host}${basePath}`,
    itemId: decode(itemMatch[2]),
    apiKey
  };
}

function appendApiKey(url, apiKey) {
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}api_key=${encodeURIComponent(apiKey)}`;
}


return {parseJellyfinUrl,appendApiKey};
},
"lib/iina-playlist.js": function(load){
function m3uTitle(value) {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

function createIinaPlaylistLoader({ file, utils, mpv }) {
  const playlistPath = '@tmp/jellyfin-season.m3u';

  function clearCurrentTitle() {
    mpv.set('force-media-title', '');
  }

  function setCurrentTitle(season) {
    const current = season.episodes[season.currentIndex];
    mpv.set('force-media-title', m3uTitle(current.title));
  }

  function loadSeason(season) {
    const queued = season.episodes.filter((_, index) => index !== season.currentIndex);
    if (queued.length === 0) return;

    const lines = ['#EXTM3U'];
    for (const episode of queued) {
      lines.push(`#EXTINF:-1,${m3uTitle(episode.title)}`, episode.url);
    }
    file.write(playlistPath, `${lines.join('\n')}\n`);

    // Loading an M3U lets mpv/IINA retain a display title for every queued
    // episode. The playing item starts at index 0; move it into its canonical
    // season position after appending the other entries.
    mpv.command('loadlist', [utils.resolvePath(playlistPath), 'append']);
    for (let index = 1; index <= season.currentIndex; index += 1) {
      mpv.command('playlist-move', [String(index), String(index - 1)]);
    }
  }

  return { clearCurrentTitle, loadSeason, setCurrentTitle };
}

return {createIinaPlaylistLoader};
},
"lib/playback-controller.js": function(load){
function numericPosition(status) {
  const position = Number(status?.position);
  return Number.isFinite(position) && position >= 0 ? position : null;
}

function createPlaybackController({
  api,
  getStatus,
  setTimer,
  clearTimer,
  log,
  progressIntervalSeconds = 10
}) {
  let current = null;
  let generation = 0;

  function capture(session) {
    const position = numericPosition(getStatus());
    if (position !== null) session.position = position;
    return session.position;
  }

  function hasPendingReports(session) {
    return Boolean(
      session.inFlight
      || session.pendingStart
      || session.pendingProgress
      || session.pendingStop
    );
  }

  function resolveReportWaiters(session) {
    if (hasPendingReports(session)) return;
    const waiters = session.reportWaiters.splice(0);
    for (const resolve of waiters) resolve();
  }

  function pumpReports(session) {
    if (session.inFlight) return;

    let operation = null;
    if (session.pendingStart) {
      const { position } = session.pendingStart;
      session.pendingStart = null;
      operation = () => api.reportStart(session, position);
    } else if (session.pendingStop) {
      const { position } = session.pendingStop;
      session.pendingStop = null;
      operation = () => api.reportStop(session, position);
    } else if (session.pendingProgress) {
      const { position, paused } = session.pendingProgress;
      session.pendingProgress = null;
      operation = () => api.reportProgress(session, position, paused);
    }

    if (!operation) {
      resolveReportWaiters(session);
      return;
    }

    session.inFlight = Promise.resolve()
      .then(operation)
      .catch((error) => log(`Playback report failed: ${error.message}`))
      .finally(() => {
        session.inFlight = null;
        pumpReports(session);
      });
  }

  function waitForReports(session) {
    if (!hasPendingReports(session)) return Promise.resolve();
    return new Promise((resolve) => session.reportWaiters.push(resolve));
  }

  function scheduleStart(session, position) {
    session.pendingStart = { position };
    pumpReports(session);
  }

  function scheduleProgress(session, position, paused) {
    if (session.pendingStop) return;
    session.pendingProgress = { position, paused };
    pumpReports(session);
  }

  function scheduleStop(session, position) {
    session.pendingProgress = null;
    session.pendingStop = { position };
    pumpReports(session);
  }

  async function stop({ capturePosition = true } = {}) {
    const session = current;
    if (!session) return;

    current = null;
    if (session.timer) clearTimer(session.timer);
    if (capturePosition) capture(session);
    scheduleStop(session, session.position);
    await waitForReports(session);
  }

  async function start(context) {
    if (current) await stop({ capturePosition: false });

    const session = {
      ...context,
      generation: ++generation,
      position: numericPosition(getStatus()) ?? 0,
      playSessionId: null,
      mediaSourceId: context.mediaSourceId || context.itemId,
      elapsed: 0,
      inFlight: null,
      pendingStart: null,
      pendingProgress: null,
      pendingStop: null,
      reportWaiters: [],
      timer: null
    };
    current = session;

    let playbackInfo = null;
    try {
      playbackInfo = await api.getPlaybackInfo(context);
      if (current !== session) return null;
      session.playSessionId = playbackInfo.PlaySessionId || null;
      session.mediaSourceId = playbackInfo.MediaSources?.[0]?.Id || context.itemId;
    } catch (error) {
      log(`PlaybackInfo failed: ${error.message}`);
      if (context.bridge && current === session) {
        current = null;
        return null;
      }
    }

    if (current !== session) return null;
    capture(session);
    scheduleStart(session, session.position);

    session.timer = setTimer(() => {
      if (current !== session) return;
      capture(session);
      session.elapsed += 1;
      if (session.elapsed < progressIntervalSeconds) return;
      session.elapsed = 0;
      const paused = Boolean(getStatus()?.paused);
      const position = session.position;
      scheduleProgress(session, position, paused);
    }, 1000);

    return { session, playbackInfo };
  }

  function reportProgress() {
    const session = current;
    if (!session) return Promise.resolve();
    capture(session);
    session.elapsed = 0;
    const paused = Boolean(getStatus()?.paused);
    const position = session.position;
    scheduleProgress(session, position, paused);
    return waitForReports(session);
  }

  return {
    start,
    stop,
    reportProgress,
    isCurrent: (session) => current === session,
    current: () => current
  };
}

return {createPlaybackController};
},
"lib/season-playlist.js": function(load){
const { parseJellyfinUrl } = load("lib/url.js");
function createSeasonPlaylist({ api, playlist, loadSeason, setCurrentTitle, log }) {
  let generation = 0;
  let managedSeason = null;

  function playlistItemId(entry) {
    return parseJellyfinUrl(entry?.filename)?.itemId ?? null;
  }

  function normalize(season, entries, playingIndex) {
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      if (index !== playingIndex) playlist.remove(index);
    }

    if (loadSeason) {
      loadSeason(season);
    } else {
      for (let index = season.currentIndex - 1; index >= 0; index -= 1) {
        playlist.add(season.episodes[index].url, 0);
      }
      for (let index = season.currentIndex + 1; index < season.episodes.length; index += 1) {
        // IINA 1.4.x's JavaScript bridge converts an omitted integer argument
        // to 0 even though the public API documents it as optional. Pass -1
        // explicitly to append instead of accidentally prepending every item.
        playlist.add(season.episodes[index].url, -1);
      }
    }
  }

  async function populate(context) {
    const request = ++generation;
    let season = managedSeason?.episodes.some((episode) => episode.id === context.itemId)
      ? {
          ...managedSeason,
          currentIndex: managedSeason.episodes.findIndex((episode) => episode.id === context.itemId)
        }
      : await api.getSeasonPlaylist(context);
    if (request !== generation || !season || season.episodes.length < 2) {
      return { added: 0, total: season?.episodes.length ?? 0 };
    }
    setCurrentTitle?.(season);

    const entries = playlist.list();
    const playingIndex = entries.findIndex((entry) => entry.isPlaying);
    const itemIds = entries.map(playlistItemId);
    const seasonItemIds = new Set(season.episodes.map((episode) => episode.id));
    const expectedIds = season.episodes.map((episode) => episode.id);
    const alreadyOrdered = itemIds.length === expectedIds.length
      && itemIds.every((itemId, index) => itemId === expectedIds[index]);

    if (alreadyOrdered) {
      managedSeason = season;
      return { added: 0, total: season.episodes.length, reused: true };
    }

    const isSingleCurrent = entries.length === 1 && itemIds[0] === context.itemId;
    const isRecognizableSeason = entries.length >= season.episodes.length
      && itemIds.every((itemId) => itemId && seasonItemIds.has(itemId))
      && season.episodes.every((episode) => itemIds.includes(episode.id));
    if (playingIndex === -1 || itemIds[playingIndex] !== context.itemId
      || (!isSingleCurrent && !isRecognizableSeason)) {
      log('Skipped season playlist because the IINA playlist is already in use');
      return { added: 0, total: season.episodes.length };
    }

    normalize(season, entries, playingIndex);
    managedSeason = season;
    return { added: season.episodes.length - 1, total: season.episodes.length };
  }

  function reset() {
    generation += 1;
    managedSeason = null;
  }

  return { populate, reset };
}

return {createSeasonPlaylist};
},
"lib/subtitles.js": function(load){
const { appendApiKey } = load("lib/url.js");
function safePart(value) {
  return String(value ?? 'unknown').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function extensionForStream(stream) {
  const codec = String(stream?.Codec ?? '').toLowerCase();
  if (codec === 'subrip' || codec === 'srt') return 'srt';
  if (codec === 'ass') return 'ass';
  if (codec === 'ssa') return 'ssa';
  if (codec.includes('vtt')) return 'vtt';
  if (stream?.IsTextSubtitleStream !== false) return 'srt';
  if (codec.includes('pgs') || codec.includes('hdmv')) return 'sup';
  if (codec.includes('dvd') || codec.includes('dvb')) return 'sub';
  return safePart(codec || 'sub');
}

function subtitleStreams(playbackInfo) {
  const mediaSource = playbackInfo?.MediaSources?.[0];
  if (!mediaSource) return { mediaSource: null, streams: [] };

  const streams = (mediaSource.MediaStreams ?? []).filter(
    (stream) => stream?.Type === 'Subtitle'
      && stream.IsExternal === true
      && Number.isInteger(Number(stream.Index))
  );
  return { mediaSource, streams };
}

function subtitleUrl(context, mediaSourceId, stream) {
  const extension = extensionForStream(stream);
  const base = [
    context.serverBase,
    'Videos',
    encodeURIComponent(context.itemId),
    encodeURIComponent(mediaSourceId || context.itemId),
    'Subtitles',
    encodeURIComponent(stream.Index),
    `Stream.${extension}`
  ].join('/');
  return appendApiKey(base, context.apiKey);
}

function createSubtitleLoader({ http, utils, core, log }) {
  let generation = 0;
  let queue = Promise.resolve();

  function cancel() {
    generation += 1;
  }

  function load({ context, playbackInfo, isCurrent }) {
    const jobGeneration = ++generation;
    const { mediaSource, streams } = subtitleStreams(playbackInfo);
    if (context.subtitleIndex != null) {
      streams.sort((a, b) => Number(Number(a.Index) === context.subtitleIndex) -
        Number(Number(b.Index) === context.subtitleIndex));
    }

    const run = async () => {
      if (!mediaSource || streams.length === 0) {
        return { loaded: 0, failed: 0, total: 0 };
      }

      let loaded = 0;
      let failed = 0;

      for (const stream of streams) {
        if (jobGeneration !== generation || !isCurrent()) break;

        const extension = extensionForStream(stream);
        const fileName = [
          'jellyfin',
          safePart(context.itemId),
          safePart(mediaSource.Id || context.itemId),
          safePart(stream.Index),
          safePart(stream.Language || 'und')
        ].join('_') + `.${extension}`;
        const localPath = `@tmp/${fileName}`;

        try {
          await http.download(subtitleUrl(context, mediaSource.Id, stream), localPath);
          if (jobGeneration !== generation || !isCurrent()) break;
          core.subtitle.loadTrack(utils.resolvePath(localPath));
          loaded += 1;
        } catch (error) {
          failed += 1;
          log(`Subtitle ${stream.Index} failed: ${error.message}`);
        }
      }

      return { loaded, failed, total: streams.length };
    };

    const result = queue.catch(() => {}).then(run);
    queue = result.then(() => undefined, () => undefined);
    return result;
  }

  return { cancel, load };
}

return {extensionForStream,subtitleStreams,subtitleUrl,createSubtitleLoader};
},
"lib/bridge.js": function(load){
// The marker contains only item IDs and a random pairing value. The Jellyfin
// access token remains in the plugin's local preferences, never in this URL.
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const PAIR = /^[a-f0-9]{32}$/;
const CONFIG_BASE = /^https?:\/\/[A-Za-z0-9.\-:[\]]+(?:\/[A-Za-z0-9._~/%-]+)*$/i;

function parseBridgeConfig(raw) {
  try {
    const value = JSON.parse(String(raw || ''));
    const serverBase = String(value.serverBase || '').replace(/\/+$/, '');
    const apiKey = String(value.apiKey || '');
    const pair = String(value.pair || '');
    if (!CONFIG_BASE.test(serverBase) || !PAIR.test(pair)
      || !/^[A-Za-z0-9_-]{8,256}$/.test(apiKey)) return null;
    return { serverBase, apiKey, pair };
  } catch { return null; }
}

const MARKER = /(?:#|%23|&)iina_jf=v1\.([a-f0-9]{32})\.([A-Za-z0-9_-]{1,128})\.([A-Za-z0-9_-]{1,128})\.(\d{1,8}|x)$/i;

function markerMatch(input) {
  if (typeof input !== 'string' || !/^https?:\/\//i.test(input)) return null;
  const match = input.match(MARKER);
  if (!match) return null;
  if (match[0][0] === '&' && !/(#|%23)/i.test(input.slice(0,match.index))) return null;
  return match;
}

function hasBridgeMarker(input) {
  return !!markerMatch(input);
}

function stripBridgeUrl(input) {
  const match=markerMatch(input);
  return match ? input.slice(0,match.index) : input;
}

function parseBridgeUrl(input, rawConfig) {
  if (typeof input !== 'string' || !/^https?:\/\//i.test(input)) return null;
  const match = markerMatch(input);
  if (!match) return null;
  const config = parseBridgeConfig(rawConfig);
  const [, pair, itemId, mediaSourceId, subtitleIndex] = match;
  if (!config || pair !== config.pair || !ID.test(itemId) || !ID.test(mediaSourceId)) return null;
  return {
    serverBase: config.serverBase,
    apiKey: config.apiKey,
    itemId,
    mediaSourceId,
    subtitleIndex: subtitleIndex === 'x' ? null : Number(subtitleIndex),
    bridge: true
  };
}

return {parseBridgeConfig,hasBridgeMarker,stripBridgeUrl,parseBridgeUrl};
}};
const cache={}; function load(id){ if(!Object.prototype.hasOwnProperty.call(cache,id)) cache[id]=modules[id](load); return cache[id]; }
load("index.js");
})();
