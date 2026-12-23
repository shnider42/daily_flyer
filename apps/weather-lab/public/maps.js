'use strict';
// One map per displayed location. Reuse the geographic view across products.
const WeatherMaps=(()=>{
  let leaflet, session, lastView;
  const baseTiles='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const zoom=7;
  const coord=city=>[city.lat,city.lon];
  function load(){
    if(window.L)return Promise.resolve(window.L);
    if(!leaflet)leaflet=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='vendor/leaflet.js';
      script.onload=()=>window.L?resolve(window.L):reject(Error('Mapping library unavailable'));
      script.onerror=()=>{leaflet=null;reject(Error('Mapping library unavailable'))};
      document.head.appendChild(script);
    });
    return leaflet;
  }
  function markup(){
    return `<section id="mapPanel" class="panel map-panel">
      <div class="maptools">
        <div class="layer-tabs" role="group" aria-label="Weather map">
          <a href="#radar">${icon('radar')}Radar</a>
          <a href="#snow">${icon('snow')}Snowfall</a>
        </div>
        <div class="map-actions">
          <button class="iconbtn" data-map="center" aria-label="Recenter on selected location" title="Recenter on selected location">${icon('center')}</button>
          <button class="iconbtn" data-map="expand" aria-label="Expand map" title="Expand map" aria-pressed="false">${icon('expand')}</button>
        </div>
      </div>
      <div id="weatherMap" role="region" aria-label="Weather map"></div>
      <div class="map-base-status" role="status" hidden></div>
      <div id="layerControls"><p class="small" role="status">Loading the map…</p></div>
      <div class="map-footer"><span id="mapLocation"></span><a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Report a map issue ↗︎</a></div>
    </section>`;
  }
  function resize(s){
    if(s.map && s===session)s.map.invalidateSize({animate:false,pan:true,debounceMoveend:true});
  }
  function expand(s,on){
    s.expanded=on;
    s.el.classList.toggle('large-map',on);
    document.body.classList.toggle('show-large-map',on);
    const button=s.el.querySelector('[data-map="expand"]');
    button.innerHTML=icon(on?'shrink':'expand');
    button.title=on?'Exit expanded map':'Expand map';
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',String(on));
    for(const sel of ['header','#side','footer','#main > :not(#mapPanel)']){
      document.querySelectorAll(sel).forEach(n=>{n.inert=on});
    }
    if(on)s.el.scrollTop=0;
    resize(s);
  }
  function unmount(){
    const s=session;
    if(!s)return;
    if(s.expanded)expand(s,false);
    s.observer?.disconnect();
    document.removeEventListener('keydown',s.keyboard);
    if(s.map){
      lastView={id:s.city.id,center:s.map.getCenter(),zoom:s.map.getZoom()};
      s.release?.();
      s.map.remove();
    }
    session=null;
  }
  function show(s,mode){
    s.mode=mode;
    const snow=mode==='snow';
    s.el.dataset.layer=mode;
    s.el.querySelectorAll('.layer-tabs a').forEach(a=>{
      if(a.hash==='#'+mode)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
    if(!s.map)return;
    s.release?.();
    s.release=null;
    s.controls.replaceChildren();
    if(snow){
      s.marker.remove();
      const handle=Snow.mount(s.controls,{map:s.map,city:s.city,unit:s.unit});
      s.release=()=>handle?.destroy();
    }else{
      s.marker.addTo(s.map);
      s.release=Radar.mount(s.map,s.controls,s.city);
    }
  }
  function switchLayer(mode){
    if(!session)return false;
    if(session.mode!==mode)show(session,mode);
    return true;
  }
  async function mount(el,city,unit,mode){
    unmount();
    const s=session={el,city,unit,controls:el.querySelector('#layerControls'),mode};
    const frame=el.querySelector('#weatherMap');
    const locationText=el.querySelector('#mapLocation');
    locationText.textContent=city.name+(city.station?' · '+city.station:'')+' · '+city.tz.replaceAll('_',' ');
    s.keyboard=e=>{
      if(e.key==='Escape'&&s.expanded){expand(s,false);el.querySelector('[data-map="expand"]').focus()}
    };
    document.addEventListener('keydown',s.keyboard);
    el.querySelector('[data-map="expand"]').onclick=()=>expand(s,!s.expanded);
    el.querySelector('[data-map="center"]').onclick=()=>s.map?.setView(coord(city),zoom);
    show(s,mode);
    try{
      const L=await load();
      if(s!==session||!el.isConnected)return;
      const prior=lastView?.id===city.id?lastView:null;
      const map=s.map=L.map(frame,{
        minZoom:3,maxZoom:11,zoomControl:false,scrollWheelZoom:false,
        maxBounds:[[-85,-180],[85,180]],maxBoundsViscosity:.85,
        worldCopyJump:false,attributionControl:false
      }).setView(prior?.center||coord(city),prior?.zoom||zoom);
      L.control.attribution({position:'bottomright',prefix:false}).addTo(map);
      L.control.zoom({position:'topleft'}).addTo(map);
      L.control.scale({position:'bottomleft',maxWidth:78,imperial:unit==='F',metric:unit==='C'}).addTo(map);
      const tiles=L.tileLayer(baseTiles,{
        className:'weather-base',noWrap:true,updateWhenIdle:true,keepBuffer:1,
        attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      });
      const warning=el.querySelector('.map-base-status');
      let errors=0;
      tiles.on('loading',()=>{errors=0});
      tiles.on('tileerror',()=>{errors++});
      tiles.on('load',()=>{
        warning.hidden=!errors;
        warning.textContent=errors?'Some background map tiles are unavailable. Try zooming or refreshing.':'';
      });
      tiles.addTo(map);
      s.marker=L.circleMarker(coord(city),{radius:6,interactive:false,weight:3,color:'#061d24',fillColor:'#55ffbf',fillOpacity:1});
      s.observer=new ResizeObserver(()=>resize(s));s.observer.observe(frame);
      show(s,s.mode);
    }catch(error){
      if(s===session)s.controls.innerHTML='<p class="small">This map could not load. <button data-act="refresh" class="link">Retry</button></p>';
    }
  }
  return {mount,markup,switchLayer,unmount};
})();
