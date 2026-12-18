import { getRoster, getBatter } from './rosters.mjs?v=0.16.0';
import { getPark } from './parks.mjs?v=0.16.0';

// All boards are painted on the same 1024 × 400 grid. They refresh only on
// a score, count or lineup change. No timers or animation loop on the signs.
export function drawScoreboard(c, parkId, state, video=false) {
  const box=(x,y,w,h,color)=>{ c.fillStyle=color;c.fillRect(x,y,w,h); };
  const label=(str,x,y,size,color,width=950,family='Arial')=>{
    c.font='bold '+size+'px '+family;c.fillStyle=color;c.fillText(String(str),x,y,width);
  };
  c.textAlign='center';c.textBaseline='middle';
  const white='#fff6de', gold='#ffd775', clubs=[getRoster(0,state),getRoster(1,state)];
  const batter=state?.play?.batter||state?.pitch?.batter||getBatter(state);
  const batterName=batter.name?.toUpperCase()||'';
  const manual=(parkId==='wrigley'||parkId==='fenway')&&!video;
  const queens=parkId==='shea',bronx=parkId==='yankee';
  const base=manual?(parkId==='wrigley'?'#315545':'#245346'):queens?'#173c83':bronx?'#132e59':video?'#153d31':'#163d36';
  const trim=queens?'#fa782e':bronx?'#be3347':video?'#bb343e':'#ccb989';
  const cell=manual?'#11382f':queens?'#081932':'#091e2d';
  box(0,0,1024,400,base);
  if(manual) {
    box(11,10,1002,4,white);box(11,386,1002,4,white);
    for(const x of [11,1009])box(x,10,4,380,white);
    label(parkId==='wrigley'?'CHICAGO  •  NATIONAL LEAGUE':'FENWAY PARK     •     BOSTON',512,56,45,white,910,'Georgia');
  } else if(queens||bronx||video) {
    // Split video and line score panels. The club names, hitter number and
    // displayed inning follow the local game, including substitutions.
    box(0,0,1024,110,cell);box(0,108,1024,9,trim);
    box(0,0,236,108,trim);
    label('AT BAT',118,27,25,white);label(batter.number??'—',118,75,68,white,192);
    label(batterName,626,59,64,white,713);
    if(queens){
      for(const x of [255,992])for(let y=13;y<100;y+=15)box(x,y,7,7,gold);
    }
  } else label(getPark(parkId).shortName,512,58,52,white,940,'Georgia');
  const first=Math.max(1,(state?.inning??1)-8);
  const columns=[...Array.from({length:9},(_,i)=>first+i),'R','H'];
  const left=230,step=69;
  for(const [i,title] of columns.entries()){
    const x=left+i*step+(i>=9?18:0);
    label(title,x,143,34,i>=9?gold:white,53);
    for(const side of [0,1]){
      const y=199+side*67;
      box(x-31,y-29,62,59,cell);
      const value=i===9?state?.score?.[side]??0:i===10?state?.hits?.[side]??0:state?.lineScore?.[side]?.[title-1]??'';
      label(value,x,y+2,47,i===9?gold:white,58,'monospace');
    }
  }
  for(const side of [0,1]){
    const y=200+side*67;
    box(29,y-29,150,59,cell);label(clubs[side].abbrev,105,y+2,49,white,133);
    if(state?.battingSide===side)box(29,y-28,7,57,manual?gold:trim);
  }
  box(23,308,978,3,manual?white:trim);
  for(const [i,[name,n,count,lit]] of [
    ['BALL',state?.balls,3,'#85ff95'],['STRIKE',state?.strikes,2,'#ff685d'],['OUT',state?.outs,2,gold]
  ].entries()) {
    const x=114+i*334;
    label(name,x,351,33,white,150);
    for(let j=0;j<count;j++) {
      c.beginPath();c.arc(x+107+j*41,350,15,0,2*Math.PI);c.fillStyle=n>j?lit:cell;c.fill();
    }
  }
}

export function rightCenterBoard(scenery) {
  const panel=scenery.items.find(p=>p.id==='fenway-right-center-board');
  return panel && {...panel,z:panel.z-panel.depth/2-.10,width:panel.width-1.5,height:panel.height-1.5};
}
