/** Shared water geometry: rendering and fishing use the same shoreline. */
export const WORLD_WIDTH = 1800;
export const WORLD_HEIGHT = 1200;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const riverCenter = y => 900 + Math.sin(y / 220) * 145 + Math.sin(y / 93) * 24;
export const riverWidth = y => 147 + Math.sin(y / 170 + 1) * 31;
export const coastEdge = y => 700 + Math.sin(y / 170) * 65 + Math.sin(y / 57) * 12 + y * .11;
const ellipse = (x,y,cx,cy,rx,ry,rough = 0) => {
  const dx=(x-cx)/rx, dy=(y-cy)/ry, a=Math.atan2(dy,dx);
  return (1+Math.sin(a*3+.7)*rough+Math.sin(a*7)*rough*.45-Math.hypot(dx,dy))*Math.min(rx,ry);
};
const rect = (x,y,l,t,w,h) => x >= l && x <= l+w && y >= t && y <= t+h;
export function shoreDistance(id,x,y) {
  if (id==='river') return riverWidth(y)-Math.abs(x-riverCenter(y));
  if (id==='coast') {
    let d=x-coastEdge(y);
    // A low stone breakwater and its little timber pier.
    if(rect(x,y,620,240,425,48)) d=-Math.min(y-240,288-y,x-620,1045-x);
    if(rect(x,y,670,918,235,35)) d=-Math.min(y-918,953-y,x-670,905-x);
    return d;
  }
  if(id==='fjord') {
    const left=275+Math.sin(y/180)*80+Math.sin(y/51)*15;
    const right=1510+Math.sin(y/210+1)*92+Math.sin(y/78)*28;
    let d=Math.min(x-left,right-x);
    d=Math.min(d,-ellipse(x,y,760,220,120,85,.055));
    d=Math.min(d,-ellipse(x,y,1240,890,102,145,.06));
    return d;
  }
  if(id==='offshore') {
    return Math.min(-ellipse(x,y,205,195,240,180,.07),-ellipse(x,y,1570,1035,130,80,.04),500);
  }
  if(id==='marsh') {
    let d=ellipse(x,y,950,535,690,425,.065);
    d=Math.min(d,-ellipse(x,y,1100,445,96,71,.09));
    d=Math.min(d,-ellipse(x,y,630,445,56,43,.08));
    return d;
  }
  return ellipse(x,y,950,535,710,435,.045);
}
export function isDock(id,x,y) {
  return id==='lake' && (rect(x,y,790,885,42,180)||rect(x,y,768,875,87,29))
    || id==='marsh' && (rect(x,y,865,815,38,245)||rect(x,y,845,810,78,27))
    || id==='river' && rect(x,y,riverCenter(210)-260,199,520,33)
    || id==='coast' && rect(x,y,790,255,220,26);
}
export function getTerrain(id,x,y) {
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<18||y<18||x>WORLD_WIDTH-18||y>WORLD_HEIGHT-18)
    return {water:false,depth:0,walkable:false,shore:-999,kind:'edge'};
  const shore=shoreDistance(id,x,y),dock=isDock(id,x,y),water=shore>0&&!dock;
  const max={lake:15,river:3.4,coast:24,marsh:3.8,fjord:110,offshore:220}[id]||15;
  const gain={lake:.045,river:.026,coast:.045,marsh:.014,fjord:.30,offshore:.43}[id]||.045;
  const depth=water?clamp(.45+shore*gain,max*.025,max):0;
  return {water,depth,walkable:!water,shore,kind:dock?'dock':water?'water':'land'};
}
const spawns={
  lake:{x:585,y:990,angle:-.95,boat:false},
  river:{x:riverCenter(660)-riverWidth(660)-57,y:660,angle:-.18,boat:false},
  coast:{x:coastEdge(725)-58,y:725,angle:-.2,boat:false},
  marsh:{x:775,y:1000,angle:-1.32,boat:false},
  fjord:{x:900,y:670,angle:-.7,boat:true},
  offshore:{x:1030,y:680,angle:-.6,boat:true},
};
export function getSpawn(id){return {...(spawns[id]||spawns.lake)};}
