const icons = {
  pin: '<path d="m16 3 5 5-4 1-3 5v3l-2 2-3-4-4-3 2-2h3l5-3 1-4Z"/><path d="m9 15-6 6"/>',
  review: '<path d="m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4M21 13v3a2 2 0 0 1-2 2H3"/>',
  alert: '<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v5M12 17v.01"/>',
  archive: '<rect x="3" y="3" width="18" height="4" rx="1"/><path d="M5 7v14h14V7M9 11h6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  audit: '<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 12-4.8m1-7a3 3 0 0 1 0 5.7m1 6 2 2 4-5"/>',
  megaphone: '<path d="M3 10v4l5 1 11 4V5L8 9l-5 1Zm5 5 2 5h3l-2-4M21 10v4"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 5v14m6-14v14M5 8h2m4 0h2m4 0h2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M4 10h16m-13 4h2m3 0h2"/>',
  note: '<path d="M5 3h14v13l-5 5H5zM14 21v-6h5M8 8h8m-8 4h6"/>',
  chart: '<path d="M3 3v18h18M7 16v-3m5 3V9m5 7V5"/>',
  source: '<path d="m10 13 4-4m-6 6-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 2 1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0" transform="translate(1 0)"/>',
  settings: '<path d="M3 6h7m5 0h6M3 12h11m5 0h2M3 18h3m5 0h10"/><circle cx="12" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  gap: '<path d="M7 12h10"/>',
  linked: '<circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  brief: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12c5 3 13 3 18 0m-10 2v2h2v-2"/>',
  leaf: '<path d="M4 19C4 8 10 4 21 3c-1 10-4 16-14 16m-3 2L16 9"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-10v12"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m0-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5"/>',
  bag: '<path d="M4 8h16l1 13H3L4 8Zm4 1V7a4 4 0 0 1 8 0v2"/>',
  trend: '<path d="m3 17 6-6 4 4 8-10m-7 0h7v7"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18m-9-9c-5 5-5 13 0 18 5-5 5-13 0-18Z"/>',
  stack: '<path d="m2 8 10-5 10 5-10 5L2 8Zm0 5 10 5 10-5m-20 5 10 5 10-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  edit: '<path d="m4 16-1 5 5-1L20 8l-4-4L4 16Zm9-9 4 4"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  external: '<path d="M14 3h7v7m0-7-11 11m-1-9H4v15h15v-5"/>',
  flag: '<path d="M5 22V3m0 1c6-4 9 4 15 0v11c-6 4-9-4-15 0"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>'
};
export function icon(name, size = 18) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (icons[name] || '') + '</svg>';
}
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  } [c]));
}
export function initials(name) {
  return name.split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();
}
export function dateText(date, options = {
  month: 'short',
  day: 'numeric'
}) {
  return date ? new Intl.DateTimeFormat('en-US', options).format(new Date(date + 'T12:00:00')) : 'Undated';
}
export function money(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: Number.isInteger(n) ? 0 : 2
  }).format(n);
}
