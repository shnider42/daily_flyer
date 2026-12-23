'use strict';
const icon=(key)=>{
  const strokes={
    map:'m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15',
    radar:'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 8-8m-7 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
    snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4m12 0-1 4 4 1M3 14l4 1-1 4m12 0-1-4 4-1',
    center:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v5m0 10v5M2 12h5m10 0h5M12 12h.1',
    expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    shrink:'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 6v6l4 2',chart:'M3 3v18h18M6 15l5-6 4 3 6-8',target:'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9m-4 0v4h4',
    history:'M3 5v5h5M4 9a9 9 0 1 1 0 7m8-9v5l4 2',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    refresh:'M3 10a9 9 0 0 1 15-5l2 3m0-6v6h-6M21 14a9 9 0 0 1-15 5l-2-3m0 6v-6h6',
    pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0zm-5.2 0a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 1 1 5.6 0',
    star:'m12 2 3 6.5 7 .9-5.2 5 .9 7L12 18l-5.7 3.4.9-7-5.2-5 7-.9z',
    plus:'M12 5v14M5 12h14',close:'M5 5l14 14M19 5 5 19',down:'m6 9 6 6 6-6',
    wind:'M2 8h11a3 3 0 1 0-3-3M4 12h15a3 3 0 1 0-3-3M2 16h10a3 3 0 1 1-3 3',
    drop:'M12 2c-2 4-7 9-7 13a7 7 0 0 0 14 0c0-4-5-9-7-13zM8.5 15a3.5 3.5 0 0 0 3.5 3.5',
    rain:'M5 14a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 1 1 2 6M8 15l-2 4m7-4-3 6m8-6-2 4',
    right:'M3 12h18m-7-7 7 7-7 7',download:'M12 2v13M7 10l5 5 5-5M3 15v5h18v-5',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6',check:'m4 12 5 5L20 6',
    info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v6m0-10v.3'
  };
  return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${strokes[key]}"/></svg>`;
};
let symbolId=0;
function sky(name,night=false) {
  if(name==='No description')return '<svg viewBox="0 0 100 100" class="weather" role="img" aria-label="Condition unavailable"><path d="M30 50h40" stroke="#97a8bf" stroke-width="6" stroke-linecap="round"/></svg>';
  const id='sky'+(++symbolId);
  const wet=['Drizzle','Showers','Rain','Thunderstorms','Freezing rain','Snow'].includes(name);
  const sun=night?'<path d="M54 10a39 39 0 1 0 35 52A38 38 0 0 1 54 10Z" fill="#c1ceff"/>':`<g stroke="#ffc450" stroke-linecap="round" stroke-width="4.5">${Array.from({length:8},(_,i)=>`<path d="M50 8v8" transform="rotate(${i*45} 50 50)"/>`).join('')}</g><circle cx="50" cy="50" r="26" fill="url(#${id}s)"/>`;
  const cloud=`<path d="M24 71a18 18 0 1 1 2-36 25 25 0 0 1 48 5 15.6 15.6 0 1 1 3 31Z" fill="url(#${id}c)"/>`;
  const rain=name==='Snow'?'<path stroke="#d2efff" stroke-width="4" stroke-linecap="round" d="M27 72v15m-6-11 12 7m-12 0 12-7M51 78v15m-6-11 12 7m-12 0 12-7M75 72v15m-6-11 12 7m-12 0 12-7"/>':
    name==='Thunderstorms'?'<path d="M50 53h18L54 71h12L37 97l9-20H35Z" fill="#ffc349"/>':
    name==='Fog'?'<path stroke="#a2c1dd" stroke-width="5" stroke-linecap="round" d="M18 74h65M29 85h48"/>':
    wet?'<path stroke="#69baff" stroke-width="6" stroke-linecap="round" d="M33 72l-5 10m23-10-8 17m26-17-5 10"/>':'';
  return `<svg viewBox="0 0 100 100" class="weather" role="img" aria-label="${name}"><defs>
    <linearGradient x1="0" y1="0" x2=".2" y2="1" id="${id}c"><stop stop-color="#f8fcff"/><stop offset="1" stop-color="${wet?'#8faecc':'#b1c9e2'}"/></linearGradient>
    <linearGradient x1=".3" y1="0" x2=".5" y2="1" id="${id}s"><stop stop-color="#ffe58b"/><stop offset="1" stop-color="#ffaa32"/></linearGradient></defs>
    ${name==='Clear'?sun:(['Partly cloudy','Showers'].includes(name)?'<g transform="translate(28,-4) scale(.75)">'+sun+'</g>':
      name==='Overcast'?'<g transform="translate(21,1) scale(.82)" opacity=".6">'+cloud+'</g>':'')+
      '<g transform="translate(0,'+(wet||name==='Fog'?-9:9)+')">'+cloud+'</g>'+rain}</svg>`;
}
