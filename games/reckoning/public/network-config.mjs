/** Local previews share the HTTP server; production battles use their own service. */
export const COOP_SERVICE_URL = 'wss://dfe-reckoning-coop.onrender.com/ws';

export function coopServerURL(location = globalThis.location) {
  if (location && ['localhost', '127.0.0.1', '[::1]', '::1'].includes(location.hostname)) {
    return `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`;
  }
  return COOP_SERVICE_URL;
}
