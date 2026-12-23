// Small, locally styled vector basemap. Leaflet supplies pan, scale, keyboard
// controls and projection. Standard OSM tiles cover failed vector requests.
import {VectorTile, Pbf} from './vendor/decoder.mjs';
const {L} = window;
const attribution='<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
let tileSource;
async function template(){
  if(!tileSource) tileSource=fetch('https://tiles.openfreemap.org/planet',{signal:AbortSignal.timeout(11000)})
    .then(r=>r.json()).then(t=>{if(!t.tiles[0].startsWith('https://tiles.openfreemap.org/'))throw Error();return t.tiles[0]})
    .catch(e=>{tileSource=null;throw e});
  return tileSource;
}
function draw(ctx,layers,z){
  const each=(layer,fn)=>{
    const l=layers[layer];
    if(l) for(let i=0;i<l.length;i++){const f=l.feature(i);fn(f,f.properties,512/f.extent)}
  };
  function path(f,k){
    const p=new Path2D();
    for(const line of f.loadGeometry()){
      p.moveTo(line[0].x*k,line[0].y*k);
      for(let i=1;i<line.length;i++)p.lineTo(line[i].x*k,line[i].y*k);
      if(f.type===3)p.closePath();
    }
    return p;
  }
  ctx.fillStyle='#edece2';ctx.fillRect(0,0,512,512);
  const fill=(layer,palette)=>each(layer,(f,p,k)=>{
    const color=typeof palette==='string'?palette:palette[p.class];
    if(f.type===3&&color){ctx.fillStyle=color;ctx.fill(path(f,k),'evenodd')}
  });
  fill('landuse',{cemetery:'#caddb6',recreation_ground:'#c2dca9',pitch:'#b9d59f',stadium:'#cbdcb8',park:'#c5dfae',university:'#e7e6d9',school:'#e6e5da',hospital:'#ecdfd9',industrial:'#e2e2d8',forest:'#b7d7a6',railway:'#deddd3'});
  fill('park','#c9e2b2');
  fill('landcover',{wood:'#b1d29b',forest:'#b1d29b',grass:'#c7e1ad',wetland:'#bdd9c4',farmland:'#e2e4c5',sand:'#f4e9c9'});
  fill('water','#a7d6e4');
  each('waterway',(f,p,k)=>{ctx.strokeStyle='#a7d6e4';ctx.lineWidth=p.class==='river'?3:1;ctx.stroke(path(f,k))});
  if(z>=14)fill('building','#dcdcd0');
  const roadWidths={motorway:6.3,trunk:5.6,primary:4.8,secondary:3.9,tertiary:3,minor:2.1,service:1.2,path:.95,track:1.1};
  const roads=[];
  each('transportation',(f,p,k)=>{
    let width=roadWidths[p.class];
    if(!width||width<1.5&&z<13||f.type!==2)return;
    width*=Math.min(2,Math.pow(1.29,z-12))*(p.ramp ? .66 : 1);
    roads.push({p:path(f,k),w:width,major:['motorway','trunk'].includes(p.class),tunnel:p.brunnel==='tunnel'});
  });
  ctx.lineCap=ctx.lineJoin='round';
  for(const edge of [true,false])for(const r of roads){
    if(edge&&r.w<2.5)continue;
    ctx.lineWidth=r.w+(edge?1.6:0);
    ctx.strokeStyle=edge?(r.major?'#d3c7ad':'#deddd1'):r.tunnel?'#e3e2d9':r.major?'#ffefc5':'#fffffc';
    ctx.stroke(r.p);
  }
  const used=[];
  function label(s,x,y,font,color,angle=0){
    ctx.font=font;const width=ctx.measureText(s).width;
    const w=Math.abs(Math.cos(angle))*width/2+5,h=Math.abs(Math.sin(angle))*width/2+9;
    if(x-w<0||y-h<0||x+w>512||y+h>512||used.some(b=>Math.abs(b.x-x)<b.w+w+25&&Math.abs(b.y-y)<b.h+h+12))return;
    used.push({x,y,w,h});ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3.2;ctx.strokeStyle='rgba(255,255,251,.92)';
    ctx.strokeText(s,0,0);ctx.fillStyle=color;ctx.fillText(s,0,0);ctx.restore();
  }
  each('place',(f,p,k)=>{
    if(!p.name||!['city','town','village','suburb','neighbourhood','hamlet'].includes(p.class))return;
    const prominent=['city','town'].includes(p.class);
    if(z<10&&!prominent||z<8&&p.class!=='city'||z>13&&prominent)return;
    const {x,y}=f.loadGeometry()[0][0];
    label(prominent?p.name:p.name.toUpperCase(),x*k,y*k,prominent?'600 17px Inter, sans-serif':'600 11px Inter, sans-serif',prominent?'#4c544d':'#707869');
  });
  each('transportation_name',(f,p,k)=>{
    if(!p.name||!['primary','secondary','tertiary','trunk','minor'].includes(p.class)||p.class==='minor'&&z<14)return;
    const pts=f.loadGeometry()[0],a=pts[0],b=pts.at(-1);
    if(Math.hypot(b.x-a.x,b.y-a.y)*k<Math.max(115,p.name.length*7))return;
    label(p.name,(a.x+b.x)*k/2,(a.y+b.y)*k/2,'500 10.5px Inter, sans-serif','#858677',Math.atan((b.y-a.y)/(b.x-a.x)));
  });
}
const FieldLayer=L.GridLayer.extend({
  createTile({x,y,z},done){
    const c=document.createElement('canvas');c.width=c.height=1024;
    const ctx=c.getContext('2d');ctx.scale(2,2);
    (async()=>{
      try{
        const bundled=this.options.sample && (z===11&&x===619&&y===757 ||
          z===12&&[1238,1239].includes(x)&&[1514,1515].includes(y));
        const url=bundled?'boston/'+z+'-'+x+'-'+y+'.pbf':L.Util.template(await template(),{x,y,z});
        const r=await fetch(url,{signal:AbortSignal.timeout(15000)});
        if(!r.ok)throw Error();
        draw(ctx,new VectorTile(new Pbf(await r.arrayBuffer())).layers,z);
        done(null,c);
      }catch{
        const image=new Image();
        image.onload=()=>{ctx.drawImage(image,0,0,512,512);done(null,c)};
        image.onerror=()=>done(Error('Map unavailable'),c);
        image.src='https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png';
      }
    })();
    return c;
  }
});
export function fieldMap(el,{pick,start,onMarker,sample=false,initial=[]}){
  const map=L.map(el,{zoomAnimation:false,zoomControl:false,attributionControl:false,scrollWheelZoom:false,zoomSnap:.25,minZoom:2,maxZoom:20,worldCopyJump:true});
  L.control.attribution({prefix:false}).addTo(map);
  const warn=L.control({position:'bottomleft'});
  warn.onAdd=()=>{const n=L.DomUtil.create('div','mapwarn');n.textContent='Map tiles unavailable';return n};
  const base=new FieldLayer({tileSize:512,sample,maxNativeZoom:15,attribution,updateWhenIdle:true,keepBuffer:1});
  // A 512 px tile covers the area of four ordinary 256 px Leaflet tiles.
  const makeTile=base.createTile.bind(base);
  base.createTile=({x,y,z},done)=>makeTile({x,y,z:z-1},done);
  let active=true;
  base.on('tileerror',()=>active&&warn.addTo(map)).on('loading',()=>warn.remove()).addTo(map);
  const marks=L.layerGroup().addTo(map);
  const status=L.layerGroup().addTo(map);
  function pin(lat,lon){
    status.clearLayers();
    L.marker([lat,lon],{icon:L.divIcon({className:'pickpin',html:'<b></b>',iconSize:[32,32],iconAnchor:[16,32]}),interactive:false,keyboard:false}).addTo(status);
  }
  function points(items,refit=true){
    marks.clearLayers();
    const groups=new Map();
    for(const it of items){
      const key=[it.lat,it.lon].join(',');
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(it);
    }
    for(const group of groups.values()){
      const item=group[0];
      const name=group.map(i=>i.name).join(', ');
      const icon=L.divIcon({className:'plotpin '+item.state,html:'<b>'+(group.length>1?"<span>"+group.length+"</span>":item.icon)+'</b>',iconSize:[40,44],iconAnchor:[20,43]});
      const marker=L.marker([item.lat,item.lon],{icon,title:name,alt:name,riseOnHover:true}).addTo(marks);
      marker.getElement().setAttribute('aria-label',name);
      marker.on('click',()=>onMarker?.(group));
    }
    if(refit&&items.length)fit(items);
  }
  function fit(items){
      const small=map.getSize().x<550;
      map.fitBounds(items.map(i=>[i.lat,i.lon]),{paddingTopLeft:[small?35:64,small?77:100],paddingBottomRight:[small?49:72,small?42:76],maxZoom:sample&&items.length>3?13.25:16,animate:false});
  }
  if(initial.length)fit(initial);
  else map.setView(start||[42.358,-71.105],start?17:12);
  map.on('click',e=>pick?.(e.latlng.lat,e.latlng.wrap().lng,e.latlng));
  map.on('focus',()=>map.scrollWheelZoom.enable()).on('blur',()=>map.scrollWheelZoom.disable());
  const watcher=new ResizeObserver(()=>map.invalidateSize({animate:false}));watcher.observe(el);
  return {map,pin,points,destroy(){active=false;watcher.disconnect();map.remove()}};
}
