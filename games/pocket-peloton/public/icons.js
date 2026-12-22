const paths={
  help:'M9 9a3.1 3.1 0 1 1 4.6 2.7Q12 12.5 12 14m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  settings:'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4M17 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  sound:'M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 5q6 7 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5',
  cup:'M6 3h12v5q0 7-6 7T6 8zM6 5H2q0 7 5 6M18 5h4q0 7-5 6M12 15v5M7 21h10',
  flag:'M4 21V4q4-3 8 0t8 0v10q-4 3-8 0t-8 0',
  left:'M15 5 8 12l7 7',right:'M9 5l7 7-7 7',go:'M2 12h19M14 5l7 7-7 7',
  close:'M5 5l14 14M5 19 19 5',pause:'M8 5v14M16 5v14',
  cam:'M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  bolt:'M14 2 4 14h7l-1 8 10-13h-7z',
  pedal:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M12 12l5-9h4M12 12l-5 9H3',
  tuck:'M3 9l10 6 7-1M4 14l8 5h7M21 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  brake:'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 9v3m0 3h.01M4 5q-5 7 0 14m16-14q5 7 0 14',
  bail:'M3 10l7-1 6 4 5-3M10 9l-3 7H2m5 0 3 5M17 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  climb:'M2 19 14 4l8 15zM9 10l4 2 3-3',
  jersey:'M8 3q4 5 8 0l6 4-3 5-2-1v10H7V11l-2 1-3-5z',
};
export const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='pause'?4:2.2)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
export const $=id=>document.getElementById(id);
