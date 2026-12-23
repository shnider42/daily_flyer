const icons={
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  calendar:'M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2M7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1M7 17h1m3 0h1',
  history:'M3 5v5h5M3.6 9.5A9 9 0 1112 21a9 9 0 01-8.5-6M12 7v5l3 2',
  settings:'M4 7h4m4 0h8M4 17h9m4 0h3M12 7a2.5 2.5 0 11-5 0 2.5 2.5 0 115 0M18 17a2.5 2.5 0 11-5 0 2.5 2.5 0 115 0',
  plus:'M12 5v14M5 12h14',minus:'M5 12h14',x:'M6 6l12 12M6 18L18 6',right:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',arrow:'M4 12h16m-6-6 6 6-6 6',
  search:'M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 1113 0M15.2 15.2l5 5',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0116 0ZM15 10a3 3 0 11-6 0 3 3 0 116 0Z',
  fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M15 12a3 3 0 11-6 0 3 3 0 116 0Z',
  expand:'M3 9V3h6M3 3l7 7M21 15v6h-6m6 0-7-7M15 3h6v6m0-6-7 7M3 15v6h6m-6 0 7-7',
  locate:'M20 12a8 8 0 11-16 0 8 8 0 1116 0ZM12 2v4m10 6h-4M12 22v-4M2 12h4M14 12a2 2 0 11-4 0 2 2 0 114 0',
  check:'m4 12 5 5L20 6',log:'M15 5h3a2 2 0 012 2v13a1 1 0 01-1 1H5a1 1 0 01-1-1V7a2 2 0 012-2h3M9 3h6v4H9zM8 14l3 3 5-6',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.4M3 12h.4M3 18h.4',
  edit:'M15 5l4 4M4 16 16.5 3.5a2.8 2.8 0 014 4L8 20l-5 1Z',nav:'m3 11 18-8-8 18-2-8Z',
  refresh:'M21 4v6h-6M3 20v-6h6M20.5 10a9 9 0 00-16-3m-1 7a9 9 0 0016 3',
  cloud:'M6 18a4 4 0 01-1-8 7 7 0 0113 1 3.6 3.6 0 010 7H6Z',
  info:'M21 12a9 9 0 11-18 0 9 9 0 1118 0M12 11v5m0-9v.3',
  rain:'M12 3C11 6 5.5 10 5.5 14a6.5 6.5 0 0013 0C18.5 10 13 6 12 3Z',
  back:'M20 12H4m6 6-6-6 6-6',save:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  Pruning:'M10 7a3.5 3.5 0 11-7 0 3.5 3.5 0 117 0ZM10 17a3.5 3.5 0 11-7 0 3.5 3.5 0 117 0ZM9 9l12 10M9 15 21 5',
  Watering:'M12 2C10 6 5 10 5 14a7 7 0 0014 0c0-4-5-8-7-12ZM9 14q0 3 3 3',
  Cleanup:'M4 20C5 14 13 9 16 8M7 16C1 3 16 6 21 3c1 12-4 18-14 13Z',
  Mowing:'M3 20h18M7 20C7 14 5 10 3 8q6 2 8 7c0-6 2-10 5-12q-2 7-1 12 2-4 6-5-3 5-3 10',
  Planting:'M5 21h14M12 21v-8Q11 7 3 8q0 8 9 7M12 13Q12 3 21 3q0 9-9 9',
  Weeding:'M12 12V6M9 9h6M9 7l6 4m-6 0 6-4M12 13v8Q12 15 4 15q1 6 8 6 7 0 8-7-7 0-8 7',
  Other:'M4 5h16v15H4zM8 3v4m8-4v4M8 14l3 3 5-6'
};
export const icon=(id,size=19)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[id]+'"/></svg>';
const botany={
  Mowing:['#e4efc9','<path fill="#95b95d" d="M20 51Q19 34 8 22q14 3 18 17Q24 18 37 7q-3 23-1 27 6-13 19-16-9 10-12 33Z"/><path fill="#368051" d="M17 52Q13 36 7 34q12-1 20 11L21 16q11 10 14 27 9-12 22-14L44 52Z"/><path fill="#1e5940" d="M28 53q12-15 25-10l-12 10ZM16 53l-6-9 17 9Z"/>'],
  Pruning:['#e4ebd3','<path fill="#277255" d="M29 42Q4 45 10 22q19 1 19 20ZM31 28Q26 8 46 8q1 18-15 20ZM32 37Q43 21 57 29 53 45 32 37Z"/><path d="M27 55Q29 31 33 22M29 42 16 30m15 7 14-4" stroke="#174b37" stroke-width="2.6" fill="none"/><circle cx="22" cy="19" r="7" fill="#ec9253"/><circle cx="43" cy="46" r="8" fill="#ca593c"/><path d="M37 45q7 1 7-7" fill="#87ae4d"/>'],
  Watering:['#daeef1','<path fill="#5fa6bc" d="M30 5C26 17 13 26 13 37a17 17 0 0 0 34 0C47 27 34 15 30 5Z"/><path fill="#337d94" d="M13 37q12 6 33-7 5 21-14 24-16 0-19-17Z"/><path fill="none" stroke="#fff" stroke-linecap="round" stroke-width="3.5" d="M20 31q-3 10 5 14"/><path fill="#76ab69" d="M43 21Q41 8 54 10 56 22 43 21Z"/>'],
  Cleanup:['#f8e8cc','<path fill="#d87932" d="M25 46Q4 40 13 19q10 3 12 10Q26 13 45 7q8 23-3 30l15-2Q47 55 25 46"/><path fill="#ba522f" d="M25 46Q40 34 45 7q-17 7-20 39Z"/><path stroke="#795231" stroke-width="2.2" fill="none" d="M14 55q15-8 25-32M31 37l-1-12M23 48l-5-17m9 13 19-3"/>'],
  Weeding:['#ece9d8','<path d="m31 56 2-33" stroke="#317357" stroke-width="3"/><path fill="#528553" d="M32 54q-18 1-20-18 17 0 20 18Zm0-7q6-18 21-15-1 14-21 15Z"/><g fill="#f2b236">'+[0,60,120,180,240,300].map(a=>'<ellipse cx="33" cy="13" rx="6" ry="10" transform="rotate('+a+' 33 23)"/>').join('')+'</g><circle cx="33" cy="23" r="7" fill="#95572a"/>'],
  Planting:['#f0e4d9','<path fill="#427249" d="M32 35Q5 32 10 14q20 1 22 21ZM32 32Q28 6 52 7q2 23-20 25Z"/><path d="m32 38 1-15" stroke="#1a5536" stroke-width="3"/><path fill="#c7694b" d="M16 34h32l-5 22H21Z"/><path fill="#e58c5a" d="M14 32h36v7H14Z"/>']
};
export function plant(task){
  const [bg,paths]=botany[task]||botany.Planting;
  return '<svg aria-hidden="true" class="botany" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="'+bg+'"/>'+paths+'</svg>';
}
export function sky(code){
  if(!Number.isFinite(code))return icon('cloud',33);
  const wet=code>50,snow=[71,73,75,77,85,86].includes(code);
  const sun='<circle cx="18" cy="18" r="10" fill="#f8b53e"/><path stroke="#ee9b27" stroke-linecap="round" stroke-width="2.6" d="M18 1v3m0 28v3M1 18h3m28 0h3M6 6l2 2m20 20 2 2M6 30l2-2M28 8l2-2"/>';
  const cloud='<path fill="'+(wet?'#90abc0':'#b6cbd3')+'" d="M14 32a7 7 0 010-14 10 10 0 0119 2 6 6 0 010 12Z"/><path fill="'+(wet?'#b5cbd7':'#dbe5e9')+'" d="M9 33a5 5 0 010-10 8 8 0 0116 2 4 4 0 010 8Z"/>';
  return '<svg aria-hidden="true" width="42" height="42" viewBox="0 0 44 44">'+(code<3?'<g transform="translate('+(code===0?'4 4':'-1 0')+')">'+sun+'</g>':'')+(code?'<g transform="translate(0 '+(wet?-4:0)+')">'+cloud+'</g>':'')+(wet?code>=95?'<path fill="#f3aa29" d="M23 25h6l-8 9h5l-10 10 3-8h-5Z"/>':'<path stroke="#5399c6" stroke-width="'+(snow?4:2.8)+'" stroke-linecap="round" d="'+(snow?'M13 35v.2m8 3v.2m8-3v.2':'M15 33l-2 4m10-4-3 7m10-7-2 4')+'"/>':'')+'</svg>';
}
