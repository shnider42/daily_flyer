// Set to the deployed WebSocket service URL for static hosting.
export const ONLINE_SERVER_URL='wss://dfe-northline-online.onrender.com/ws';
export function onlineServerURL(locationRef=globalThis.location) {
  if(!locationRef)return '';
  if(['localhost','127.0.0.1','[::1]'].includes(locationRef.hostname))return `${locationRef.protocol==='https:'?'wss:':'ws:'}//${locationRef.host}/ws`;
  return ONLINE_SERVER_URL;
}
