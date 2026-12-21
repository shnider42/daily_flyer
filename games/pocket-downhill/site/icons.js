const art={
 bail:'M15 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M3 5l5 4 5-1 5 2 3-3M12 8l-2 5-5 1-2 3m7-4 5 2 4-1M6 21l13-2q2-.3 2-2',
 car:'M3 11 5.8 5h12.4l2.8 6M3 11h18l1 2v5H2v-5zM4 18v2m16-2v2M5 14h2m10 0h2',
 lab:'M9 3h6M10 4v6L4 19q-1 2 2 2h12q3 0 2-2l-6-9V4M8 14q2-1 4 0t4 0M11 17h.01',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M6 9l6 6 6-6',go:'M4 5l7 7-7 7m10-14 7 7-7 7',
 close:'M5 5l14 14M19 5 5 19',pause:'M8 5h1v14H8zM15 5h1v14h-1z',
 settings:'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4M13 4h4v4h-4zM7 10h4v4H7zM13 16h4v4h-4z',
 help:'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
 sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q6 7 0 14',
 muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
 mountain:'M2 19 10 5l8 14H2zm12-7 3-4 6 11h-5M7 11l2 1 2-2 3 2',
 road:'M4 21 8 3m12 18L16 3M12 3v3m0 5v2m0 5v3',
 deck:'M4 15 14 4a4.24 4.24 0 0 1 6 6L10 21a4.24 4.24 0 0 1-6-6zM7 12l6 6m-2-10 6 6',
 clock:'M12 6a8 8 0 1 0 .1 0M10 2h4m-2 0v4m6 2 2-2m-8 4v4l3 1',
 slide:'M3 15q3 3 9 0t9 0M3 20q3 3 9 0t9 0M3 6l13 5q3 1 5-1M6 10h.1M15 13h.1',
 brake:'M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0M12 8v5m0 3h.01M3 5q-5 7 0 14M21 5q5 7 0 14',
 kick:'M8 3l-3 7 3 4 10 4q3 1 4-2l-1-2-5-2-3-6m-6 5 5-1M3 19h6M2 15h2',
 speed:'M5 13l7-7 7 7m-14 6 7-7 7 7',forward:'M12 21V4M5 11l7-7 7 7',
 turnR:'M5 21v-8q0-6 6-6h10m-6-5 6 5-6 6',turnL:'M19 21v-8q0-6-6-6H3m6-5L3 7l6 6',
 flag:'M5 22V3q4-2 8 0t8 0v11q-4 2-8 0T5 14',check:'M3 13l6 6L21 5',
 recover:'M4 12a8 8 0 1 1 2 6M4 4v8h8',map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6 2V5'
};
export const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+art[name]+'"/></svg>';
export const $=id=>document.getElementById(id);
export const put=(id,html)=>{const el=$(id);if(el._html!==html){el.innerHTML=html;el._html=html}};
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
