'use strict';
// RainViewer publishes a rolling set of observed radar composites. Use the
// actual frame paths (opaque IDs), never a rounded clock or forecast timestamp.
const Radar = (() => {
  const endpoint='https://api.rainviewer.com/public/weather-maps.json';
  const minute=60000;
  let cached=null;

  function parse(data, now=Date.now()) {
    if(!/^https:\/\/(?:[\w-]+\.)*rainviewer\.com\/?$/i.test(data?.host) ||
       !Array.isArray(data.radar?.past)) throw Error('Invalid radar manifest');
    const host=data.host.replace(/\/$/,'');
    const valid=new Map();
    for(const frame of data.radar.past){
      const at=frame?.time*1000;
      if(!Number.isSafeInteger(frame?.time) || at>now+minute || at<now-6*60*minute ||
         !/^\/v2\/radar\/[\w-]+$/.test(frame.path))continue;
      valid.set(at,{at,url:host+frame.path});
    }
    const sorted=[...valid.values()].sort((a,b)=>a.at-b.at);
    if(!sorted.length)throw Error('No recent radar frames');
    const frames=sorted.filter(f=>f.at>=sorted.at(-1).at-120*minute).slice(-13);
    return {host,frames};
  }

  function label(time,tz,long=false){
    return new Date(time).toLocaleString('en-US',{timeZone:tz,
      ...(long?{weekday:'short',timeZoneName:'short'}:{}),hour:'numeric',minute:'2-digit'});
  }

  function mount(map,el,city){
    el.innerHTML=`<div class="rv">
      <div class="rv-heading">
        <div><b class="rv-time">Radar history</b><small class="rv-age"></small></div>
        <button type="button" data-rv="refresh" class="rv-refresh">Refresh radar</button>
      </div>
      <div class="rv-transport">
        <button type="button" class="rv-play" data-rv="play" disabled aria-label="Play radar"></button>
        <div><input type="range" min="0" max="0" step="1" value="0" aria-label="Radar frame" disabled>
          <div class="rv-ends"><span></span><span></span></div>
        </div>
        <button type="button" class="rv-step" data-rv="prev" aria-label="Previous radar frame" disabled>‹</button>
        <button type="button" class="rv-step" data-rv="next" aria-label="Next radar frame" disabled>›</button>
      </div>
      <div class="rv-status" role="status">Checking for recent radar frames…</div>
      <div class="rv-legend">
        <span>Weak</span><i aria-hidden="true"></i><span>Strong</span>
        <span class="rv-mask-key">Outside coverage</span>
      </div>
      <div class="rv-credit"><a href="https://www.rainviewer.com/" target="_blank" rel="noopener">Weather data by RainViewer</a>
        · Frame times are local to the selected city. Gaps in coverage can occur.</div>
    </div>`;
    const $=s=>el.querySelector(s);
    const play=$('.rv-play'),refresh=$('.rv-refresh'),range=$('input'),prev=$('[data-rv="prev"]'),next=$('[data-rv="next"]');
    const time=at=>label(at,city.tz);
    const full=at=>label(at,city.tz,true);
    const layers=new Map();
    let frames=[],host,shown=-1,selected=-1,playing=false,moving=false,closed=false;
    let frameTimer,seekTimer,panTimer,mask,request,loadError='',maskError=false;

    // A 512px tile at level z-1 covers four 256px Leaflet tiles at level z.
    // Reuse the same tile URLs above the provider's native zoom of seven.
    function layer(url,opacity=0,coverage=false){
      const screen=map.getSize();
      const size=screen.x*screen.y>1100000?256:512;
      return L.tileLayer(url+'/'+size+'/{z}/{x}/{y}/'+(coverage?'0/0_0':'2/1_0')+'.png',{
        tileSize:512,zoomOffset:-1,maxNativeZoom:8,maxZoom:19,
        opacity,zIndex:coverage?205:210,updateWhenIdle:true,keepBuffer:0,
        className:coverage?'rv-coverage':'rv-reflectivity'
      });
    }
    function glyph(){
      play.setAttribute('aria-label',playing?'Pause radar':'Play radar');
      play.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true"><path d="'+
        (playing?'M5 4h5v16H5zm9 0h5v16h-5z':'M6 3v18l15-9z')+'"/></svg>';
    }
    function pause(){
      playing=false;clearTimeout(frameTimer);glyph();
    }
    function controls(){
      const ready=frames.length>1&&!moving;
      play.disabled=range.disabled=!ready;
      prev.disabled=!ready||selected<=0;
      next.disabled=!ready||selected>=frames.length-1;
      if(selected>=0){
        range.value=String(selected);
        range.setAttribute('aria-valuetext',full(frames[selected].at));
      }
    }
    function status(){
      const current=layers.get(shown);
      const newest=frames.at(-1);
      const stale=newest && Date.now()-newest.at>30*minute;
      const warning=loadError || (current?.failed?
        (current.loaded?'Some radar tiles are missing.':'Radar image unavailable. Try another frame or refresh radar.'):
        maskError?'Coverage mask unavailable.':stale?'Radar is delayed. Check the frame time.':'');
      const pending=selected!==shown&&selected>=0;
      const msg=$('.rv-status');
      msg.classList.toggle('rv-warning',!!warning);
      msg.textContent=warning||(moving?'Updating radar area…':pending?'Loading '+time(frames[selected].at)+'…':'');
      if(shown>=0){
        $('.rv-time').textContent=full(frames[shown].at);
        $('.rv-age').textContent=shown===frames.length-1?'Latest frame · '+Math.max(0,Math.round((Date.now()-newest.at)/minute))+' min ago':
          'Frame '+(shown+1)+' of '+frames.length;
      }
    }
    function drop(item){
      clearTimeout(item.timer);
      item.layer.remove();
      item.layer.off();
    }
    function reset(){
      for(const item of layers.values())drop(item);
      layers.clear();
      if(mask){mask.remove();mask.off();mask=null}
      shown=-1;maskError=false;
      $('.rv-mask-key').hidden=true;
      $('.rv-time').textContent='Radar history';
      $('.rv-age').textContent='';
    }
    function show(i){
      const item=layers.get(i);
      if(!item?.ready || i!==selected || moving || closed)return;
      if(i!==shown){
        item.layer.setOpacity(.8);
        layers.get(shown)?.layer.setOpacity(0);
        shown=i;
      }
      if(!item.loaded)pause();
      controls();status();
      clearTimeout(frameTimer);
      if(playing){
        const j=(shown+1)%frames.length;
        prepare(j);
        frameTimer=setTimeout(()=>seek(j),i===frames.length-1?1350:650);
      }
    }
    function prepare(i){
      if(layers.has(i))return;
      const tile=layer(frames[i].url);
      const item={layer:tile,ready:false,failed:0,loaded:0};
      layers.set(i,item);
      function complete(){
        if(layers.get(i)!==item)return;
        clearTimeout(item.timer);
        item.ready=true;
        show(i);
      }
      tile.on('tileload',()=>item.loaded++);
      tile.on('tileerror',()=>item.failed++);
      tile.on('load',complete);
      item.timer=setTimeout(()=>{item.failed++;complete()},18000);
      tile.addTo(map);
    }
    function seek(i,debounce=false){
      if(!frames.length||moving||closed)return;
      clearTimeout(seekTimer);clearTimeout(frameTimer);
      selected=Math.min(frames.length-1,Math.max(0,i));
      controls();
      const update=()=>{
        if(layers.get(selected)?.ready)show(selected);
        else {status();prepare(selected)}
      };
      if(debounce)seekTimer=setTimeout(update,150);else update();
    }
    function display(){
      if(!frames.length||moving||closed)return;
      mask=layer(host+'/v2/coverage/0',.36,true);
      mask.on('tileerror',()=>{maskError=true;$('.rv-mask-key').hidden=true;status()});
      mask.on('load',()=>{$('.rv-mask-key').hidden=maskError});
      mask.addTo(map);
      seek(selected);
    }
    function moveStart(){
      if(moving)return;
      moving=true;
      clearTimeout(frameTimer);clearTimeout(seekTimer);
      reset();controls();status();
    }
    function moveEnd(){
      if(!moving)moveStart();
      clearTimeout(panTimer);
      panTimer=setTimeout(()=>{moving=false;controls();display()},200);
    }
    async function refreshFrames(force=false){
      if(request||closed)return;
      refresh.disabled=true;
      const ctrl=request=new AbortController();
      const timeout=setTimeout(()=>ctrl.abort(),14000);
      try{
        let data=cached?.data;
        if(!cached || Date.now()-cached.at>(force?30:120)*1000){
          const response=await fetch(endpoint,{signal:ctrl.signal,cache:'no-cache'});
          if(!response.ok)throw Error('Radar feed failed');
          data=await response.json();
        }
        if(closed)return;
        const parsed=parse(data);
        if(data!==cached?.data)cached={at:Date.now(),data};
        loadError='';
        if(!force&&frames.length&&frames.at(-1).url===parsed.frames.at(-1).url){status();return}
        pause();clearTimeout(seekTimer);reset();
        ({frames,host}=parsed);
        selected=frames.length-1;
        range.max=String(selected);
        $('.rv-ends span:first-child').textContent=time(frames[0].at);
        $('.rv-ends span:last-child').textContent=time(frames.at(-1).at);
        controls();display();
      }catch{
        if(!closed){
          loadError=frames.length?'Refresh failed. Showing the earlier radar series.':'No recent radar available. Try refreshing in a moment.';
          status();
        }
      }finally{
        clearTimeout(timeout);
        request=null;refresh.disabled=false;
      }
    }
    function visibility(){
      if(document.hidden)pause();
      else if(!cached||Date.now()-cached.at>10*minute)refreshFrames();
      else status();
    }
    range.oninput=()=>{pause();seek(Number(range.value),true)};
    range.onchange=()=>{pause();seek(Number(range.value))};
    play.onclick=()=>{
      if(playing)return pause();
      playing=true;glyph();
      seek(selected===frames.length-1?0:selected);
    };
    prev.onclick=()=>{pause();seek(selected-1)};
    next.onclick=()=>{pause();seek(selected+1)};
    refresh.onclick=()=>refreshFrames(true);
    glyph();
    $('.rv-mask-key').hidden=true;
    const poll=setInterval(()=>{if(!document.hidden)refreshFrames()},10*minute);
    const age=setInterval(()=>{if(!document.hidden&&frames.length)status()},minute);
    document.addEventListener('visibilitychange',visibility);
    map.on('movestart',moveStart);
    map.on('moveend',moveEnd);
    refreshFrames();
    return ()=>{
      closed=true;request?.abort();pause();
      clearInterval(poll);clearInterval(age);clearTimeout(seekTimer);clearTimeout(panTimer);
      document.removeEventListener('visibilitychange',visibility);
      map.off('movestart',moveStart);map.off('moveend',moveEnd);
      reset();el.replaceChildren();
    };
  }
  return {mount,parse,label};
})();
if(typeof module!=='undefined')module.exports=Radar;
