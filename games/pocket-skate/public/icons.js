const symbols={
 settings:'<path d="M9 3 10 1.8h4L15 5l2 .9 3-1 2 3.8-2.5 2v2.6l2.5 2-2 3.8-3-1-2 .9-1 3.2h-4L9 19l-2-.9-3 1-2-3.8 2.5-2v-2.6L2 8.7l2-3.8 3 1 2-.9Z"/><circle cx="12" cy="12" r="3.2"/>',
 audio:'<path d="M3 9h4l5-5v16l-5-5H3Z" fill="currentColor"/><path d="M16 9q3 3 0 6m3-9q6 6 0 12"/>',
 mute:'<path d="M3 9h4l5-5v16l-5-5H3Z" fill="currentColor"/><path d="m16 9 6 6m-6 0 6-6"/>',
 expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
 close:'<path d="m5 5 14 14M5 19 19 5"/>',
 board:'<g transform="rotate(37 12 12)"><rect x="8" y="1.5" width="8" height="21" rx="4"/><path d="M6.6 6.2h10.8M6.6 17.8h10.8M6 5v2.4M18 5v2.4M6 16.6V19M18 16.6V19"/></g>',
 pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
 prev:'<path d="m15 5-7 7 7 7" stroke-width="3.2"/>',
 next:'<path d="m9 5 7 7-7 7" stroke-width="3.2"/>',
 play:'<path d="M5 3v18l15-9Z" fill="currentColor"/>',
 goal:'<path d="M6 3h12v5q0 7-6 7T6 8ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-4 1h8"/>',
 book:'<path d="M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15M5 8l4 .8m-4 3 4 .8m6-4 4-.8m-4 4.8 4-.8"/>',
 pad:'<path d="M7 5Q4 5 3 10L1.7 17Q2 22 7.6 16H16q5 6 6.4 1L21 10Q20 5 17 5Z"/><path d="M6 10.5h4M8 8.5v4M16 12h.1M18 9h.1"/>',
 pause:'<path d="M8 5v14m8-14v14" stroke-width="4.6"/>',
 camera:'<path d="M2 7h5l2-3h6l2 3h5v13H2Z"/><circle cx="12" cy="13" r="4"/>',
 turn:'<path d="M5 8a8 8 0 1 1-.7 7M5 3v6h6"/>',
 check:'<path d="m4 12 5 5L20 6" stroke-width="3"/>'
}
export const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+symbols[name]+'</svg>'
