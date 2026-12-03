// Authored regional landforms. The flight, radar and both renderers consume the
// same 64-metre surface through terrain.mjs; these are game-scale landscapes.
export const THEATER_REGIONS = Object.freeze({
  coastal: { id:'coastal', label:'Breakwater Coast', biome:'coast', description:'Cliff-lined mainland, harbor approaches and offshore islands.', ground:['#647f70','#82917a','#b5b397','#526d64'], water:'#286b80', top:'#4e83a4', fog:'#abc2c7', landmark:'harbor' },
  alpine: { id:'alpine', label:'Greywall Alps', biome:'mountains', description:'Two winding valleys cut through steep ridges and high snowfields.', ground:['#526e63','#78867d','#d1d7d0','#485c56'], water:'#3f7984', top:'#497697', fog:'#afc3cf', landmark:'dam' },
  industrial: { id:'industrial', label:'Meridian River', biome:'countryside', description:'A wide river, industrial banks, rail yards and bridge crossings.', ground:['#737d63','#8b9076','#a8a58c','#53685c'], water:'#466e75', top:'#678596', fog:'#b8c0ba', landmark:'industry' },
  desert: { id:'desert', label:'Sable Frontier', biome:'desert', description:'Layered mesas, open flats and a remote communications complex.', ground:['#b18d69','#d1b085','#e0c7a0','#87664c'], water:'#426d7b', top:'#507f9d', fog:'#d0baa0', landmark:'array' },
  arctic: { id:'arctic', label:'Northglass Fjords', biome:'south_atlantic', description:'Dark channels beneath snow-covered ridges and isolated installations.', ground:['#bbc9ce','#e4e8df','#8babae','#617e84'], water:'#294e68', top:'#526f91', fog:'#bacbd7', landmark:'station' },
});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
export function regionOf(mission){
  if(!mission||typeof mission!=='object')return null;
  return THEATER_REGIONS[mission.regionId||mission.theaterId||mission.theater?.mapId]||null;
}
export function regionPalette(mission){const r=regionOf(mission);return r?{ground:r.ground,water:r.water,top:r.top,fog:r.fog}:null;}
export function regionHeight(x,z,mission){
  const region=regionOf(mission);if(!region)return null;
  let y=0;
  if(region.id==='coastal'){
    const shore=2650+Math.sin(z/2700)*520+Math.sin(z/780)*95;
    const inland=smooth((shore-x)/420);
    y=-12+inland*(52+75*Math.sin(z/3100)**2+42*Math.sin(x/2100)**2);
    for(const [ix,iz,r,h] of [[6200,6500,1900,390],[8000,13000,1200,250],[5100,-4200,1050,185]]){
      const d=Math.hypot(x-ix,(z-iz)*.8)/r;
      if(d<1)y=Math.max(y,-8+Math.pow(1-d,1.6)*h);
    }
  }else if(region.id==='alpine'){
    const valley=620*Math.sin(z/1900)+210*Math.sin(z/650);
    const cross=4900+620*Math.sin(x/1700);
    const western=-2500+180*Math.sin(z/2100);
    const d=Math.min(Math.abs(x-valley),Math.abs(x-western),Math.abs(z-cross)*1.2);
    const ridge=smooth((d-300)/1250);
    y=100+35*Math.sin(z/3100)+ridge*(1400+400*Math.sin(z/2700)**2+220*Math.cos(x/1500)**2);
  }else if(region.id==='industrial'){
    const river=1050+650*Math.sin(z/3100),d=Math.abs(x-river);
    y=-10+smooth((d-180)/190)*(47+8*Math.sin(x/1800)+6*Math.sin(z/2500));
  }else if(region.id==='desert'){
    const flats=25+Math.sin(x/620)*7+Math.sin(z/850)*8;
    const mesa=smooth((Math.abs(x+700*Math.sin(z/2900))-3600)/700);
    const cap=480+180*Math.sin(z/1800)**2;
    y=flats+mesa*cap+Math.max(0,Math.abs(x)-9000)*.025;
  }else{
    const channel=650*Math.sin(z/2600)+180*Math.sin(z/700);
    const d=Math.abs(x-channel);
    y=-18+smooth((d-450)/850)*(980+380*Math.cos(z/2100)**2)+Math.max(0,d-2200)*.055;
  }
  // Authored ground routes are passable causeways. Their center height follows
  // the region at the first point, avoiding invisible visual-only bridges.
  for(const road of mission.theater?.roads||mission.roads||[]){
    const points=road.points||[];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz;
      if(!len)continue;const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/len,0,1),d=Math.hypot(x-a.x-dx*t,z-a.z-dz*t);
      const shoulder=Math.max(24,road.width||30)*1.7;
      if(d<shoulder&&y<8)y=8+(y-8)*smooth(d/shoulder);
    }
  }
  return y;
}
