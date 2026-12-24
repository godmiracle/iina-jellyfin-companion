// The marker contains only item IDs and a random pairing value. The Jellyfin
// access token remains in the plugin's local preferences, never in this URL.
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const PAIR = /^[a-f0-9]{32}$/;
const CONFIG_BASE = /^https?:\/\/[A-Za-z0-9.\-:[\]]+(?:\/[A-Za-z0-9._~/%-]+)*$/i;

export function parseBridgeConfig(raw) {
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

export function hasBridgeMarker(input) {
  return !!markerMatch(input);
}

export function stripBridgeUrl(input) {
  const match=markerMatch(input);
  return match ? input.slice(0,match.index) : input;
}

export function parseBridgeUrl(input, rawConfig) {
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
