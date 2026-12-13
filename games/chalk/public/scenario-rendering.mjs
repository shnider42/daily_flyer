// Public mission markers only. This module never consults actors, private AI
// routes or simulation objectives. Both teams' support requests appear only in
// an explicitly local computer-battle observer projection.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
const colors={blue:'#99cbe7',red:'#e5aa88',neutral:'#d8cda9',support:'#c8d2a5',case:'#edc482'};
const supportNames={artillery:'ARTILLERY',airstrike:'AIR STRIKE',reinforcement:'RESERVES',supply:'SUPPLIES',smoke:'SMOKE'};
const finite=(n,f=0)=>Number.isFinite(n)?n:f;

export function scenarioMarkers(state,{showMap=false}={}){
  if(!state?.scenario||!state.scenarioState)return [];
  const data=state.scenarioState,markers=[],mode=state.scenarioConfig?.gameType,
    observer=state.scenarioConfig?.playMode==='spectate'&&state.spectatorView===true&&state.spectatorOmniscient===true&&!state.coop;
  if(mode==='sectors')for(const [index,p] of (Array.isArray(data.sectors)?data.sectors:[]).slice(0,3).entries()){
    if(!valid(p))continue;
    const owner=['blue','red'].includes(p.owner)?p.owner:'neutral',capture=clamp(finite(p.capture),-1,1),letter=['A','B','C'][index];
    markers.push({kind:'sector',id:p.id||`sector-${letter}`,x:p.x,y:p.y,radius:clamp(finite(p.radius,92),20,200),
      label:`${letter} · ${owner.toUpperCase()}`,shortLabel:letter,owner,capture,color:colors[owner]});
  }
  if(mode==='recovery'){
    if(observer){for(const team of ['blue','red']){const p=data.deployments?.[team];if(valid(p))markers.push({kind:'extraction',id:`extraction-${team}`,x:p.x,y:p.y,radius:130,label:`${team.toUpperCase()} EXTRACTION`,shortLabel:'EX',color:colors[team]});}}
    else if(valid(data.extraction))markers.push({kind:'extraction',id:'your-extraction',x:data.extraction.x,y:data.extraction.y,radius:130,label:'YOUR EXTRACTION',shortLabel:'EX',color:colors[data.team]||colors.blue});
    // A last-known marker is a copied observation, never a live hidden carrier.
    if(valid(data.recoveryCase))markers.push({kind:'case',id:'recovery-case',x:data.recoveryCase.x,y:data.recoveryCase.y,radius:40,
      label:data.recoveryCase.lastKnown?'LAST KNOWN CASE':data.recoveryCase.carried?'CASE CARRIER':'RECOVERY CASE',shortLabel:data.recoveryCase.lastKnown?'CASE ?':'CASE',color:colors.case});
  }
  if(showMap)for(const team of ['blue','red']){
    const p=data.deployments?.[team];if(valid(p))markers.push({kind:'deployment',id:`deployment-${team}`,x:p.x,y:p.y,radius:25,
      label:`${team.toUpperCase()} ASSEMBLY`,shortLabel:team==='blue'?'B':'R',color:colors[team]});
  }
  for(const p of (Array.isArray(data.vehicleLogistics?.depots)?data.vehicleLogistics.depots:[]).slice(0,4)){
    if(!valid(p))continue;
    const stock=p.supplies||{},ammo=Math.max(0,Math.floor(finite(stock.ammo))),parts=Math.max(0,Math.floor(finite(stock.parts))),fuel=Math.max(0,Math.floor(finite(stock.fuel)));
    markers.push({kind:'depot',id:p.id,x:p.x,y:p.y,radius:clamp(finite(p.radius,150),30,220),
      label:showMap?`DEPOT · AMMO ${ammo} · PARTS ${parts} · FUEL ${fuel}`:'SERVICE DEPOT',shortLabel:'S',color:colors.support});
  }
  for(const p of (Array.isArray(data.vehicleRecon?.flares)?data.vehicleRecon.flares:[]).slice(0,8)){
    if(!valid(p)||!(p.expiresAt>finite(state.time)))continue;
    markers.push({kind:'flare',id:p.id,x:p.x,y:p.y,radius:clamp(finite(p.radius,500),50,600),
      label:`RECON FLARE · ${Math.ceil(p.expiresAt-finite(state.time))}s`,shortLabel:'✦',color:'#ead7a4'});
  }
  for(const p of (Array.isArray(data.vehicleRecon?.contacts)?data.vehicleRecon.contacts:[]).slice(0,96)){
    if(!valid(p)||p.unconfirmed!==true||!(p.expiresAt>finite(state.time)))continue;
    markers.push({kind:'recon-contact',id:p.id,x:p.x,y:p.y,radius:clamp(finite(p.radius,35),20,60),
      label:'UNCONFIRMED · LAST KNOWN',shortLabel:'?',color:'#e48a75',alpha:clamp((p.expiresAt-finite(state.time))/5,.25,.8)});
  }
  for(const p of (Array.isArray(data.pendingSupport)?data.pendingSupport:[]).slice(0,32)){
    if(!valid(p)||!Object.hasOwn(supportNames,p.kind)||!Number.isFinite(p.at)||p.at<finite(state.time)-1)continue;
    const team=observer&&['blue','red'].includes(p.team)?p.team:null;
    const existing=markers.find(m=>m.kind==='support'&&m.supportKind===p.kind&&(!observer||m.team===team)&&Math.hypot(m.x-p.x,m.y-p.y)<100&&Math.abs(m.at-p.at)<3);
    if(existing){existing.count++;existing.at=Math.min(existing.at,p.at);continue;}
    markers.push({kind:'support',id:`support-${team?`${team}-`:''}${p.kind}-${p.at}`,supportKind:p.kind,x:p.x,y:p.y,at:p.at,radius:60,count:1,color:team?colors[team]:colors.support,...(observer?{team}:{})});
  }
  for(const m of markers)if(m.kind==='support'){
    const seconds=Math.max(0,Math.ceil(m.at-finite(state.time)));
    m.label=`${m.team?`${m.team.toUpperCase()} `:''}${supportNames[m.supportKind]}${m.count>1?` ×${m.count}`:''} · ${seconds}s`;m.shortLabel=String(seconds);
  }
  return markers;
}
export function scenarioReplacesObjective(state){
  return !!state?.scenario&&scenarioMarkers(state).some(m=>['sector','case','extraction'].includes(m.kind));
}
function path(ctx,points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();}
function label(ctx,text,y,zoom,color,touch){
  const font=(touch?10:11)/zoom;ctx.font=`600 ${font}px ui-monospace, monospace`;ctx.textAlign='center';ctx.textBaseline='middle';
  const width=ctx.measureText(text).width+12/zoom,height=18/zoom;
  ctx.fillStyle='rgba(17,27,23,.86)';ctx.fillRect(-width/2,y-height/2,width,height);
  ctx.fillStyle=color;ctx.fillText(text,0,y);
}
export function drawScenarioMarkers(ctx,state,view={},bounds){
  if(view.menu)return;
  const zoom=clamp(finite(view.zoom,1),.05,10),pixel=1/zoom;
  for(const m of scenarioMarkers(state,view)){
    if(bounds&&(m.x+m.radius+120*pixel<bounds.left||m.x-m.radius-120*pixel>bounds.right||m.y+m.radius+40*pixel<bounds.top||m.y-m.radius-40*pixel>bounds.bottom))continue;
    ctx.save();ctx.translate(m.x,m.y);ctx.strokeStyle=m.color;ctx.lineWidth=1.5*pixel;ctx.fillStyle='rgba(17,27,23,.72)';
    if(m.kind==='sector'){
      ctx.globalAlpha=.55;ctx.setLineDash([7*pixel,7*pixel]);ctx.beginPath();ctx.arc(0,0,m.radius,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
      ctx.fillRect(-12*pixel,-12*pixel,24*pixel,24*pixel);ctx.strokeRect(-12*pixel,-12*pixel,24*pixel,24*pixel);
      ctx.font=`bold ${13*pixel}px ui-monospace, monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=m.color;ctx.fillText(m.shortLabel,0,0);
      if(Math.abs(m.capture)>.001){ctx.fillStyle='rgba(17,27,23,.85)';ctx.fillRect(-24*pixel,16*pixel,48*pixel,4*pixel);ctx.fillStyle=colors[m.capture<0?'red':'blue'];ctx.fillRect(-24*pixel,16*pixel,48*Math.abs(m.capture)*pixel,4*pixel);}
      label(ctx,m.label,-25*pixel,zoom,m.color,view.touch);
    }else if(m.kind==='extraction'){
      ctx.globalAlpha=.45;ctx.setLineDash([8*pixel,9*pixel]);ctx.beginPath();ctx.arc(0,0,m.radius,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
      path(ctx,[[-10*pixel,2*pixel],[0,-8*pixel],[10*pixel,2*pixel]]);path(ctx,[[0,-8*pixel],[0,12*pixel]]);
      label(ctx,m.label,-25*pixel,zoom,m.color,view.touch);
    }else if(m.kind==='case'){
      ctx.fillRect(-10*pixel,-7*pixel,20*pixel,14*pixel);ctx.strokeRect(-10*pixel,-7*pixel,20*pixel,14*pixel);
      path(ctx,[[-4*pixel,-7*pixel],[-4*pixel,-11*pixel],[4*pixel,-11*pixel],[4*pixel,-7*pixel]]);
      label(ctx,m.label,22*pixel,zoom,m.color,view.touch);
    }else if(m.kind==='deployment'){
      path(ctx,[[-8*pixel,8*pixel],[-8*pixel,-8*pixel],[8*pixel,-8*pixel],[8*pixel,8*pixel]]);
      label(ctx,m.label,26*pixel,zoom,m.color,view.touch);
    }else if(m.kind==='depot'){
      ctx.globalAlpha=.4;ctx.setLineDash([5*pixel,9*pixel]);ctx.beginPath();ctx.arc(0,0,m.radius,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
      ctx.fillRect(-11*pixel,-9*pixel,22*pixel,18*pixel);ctx.strokeRect(-11*pixel,-9*pixel,22*pixel,18*pixel);
      path(ctx,[[-5*pixel,0],[5*pixel,0]]);path(ctx,[[0,-5*pixel],[0,5*pixel]]);
      label(ctx,m.label,26*pixel,zoom,m.color,view.touch);
    }else if(m.kind==='flare'){
      ctx.globalAlpha=.2;ctx.setLineDash([3*pixel,12*pixel]);ctx.beginPath();ctx.arc(0,0,m.radius,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=.8;
      path(ctx,[[-8*pixel,0],[8*pixel,0]]);path(ctx,[[0,-8*pixel],[0,8*pixel]]);
      if(view.showMap)label(ctx,m.label,24*pixel,zoom,m.color,view.touch);
    }else if(m.kind==='recon-contact'){
      // Deliberately diffuse: this is a frozen, anonymous observation cell,
      // never a precise target or the current location of a hidden actor.
      ctx.fillStyle=m.color;
      for(let ring=6;ring>=1;ring--){ctx.globalAlpha=m.alpha*.055;ctx.beginPath();ctx.arc(0,0,m.radius*ring/6,0,Math.PI*2);ctx.fill();}
      ctx.globalAlpha=m.alpha;ctx.font=`600 ${11*pixel}px ui-monospace, monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('?',0,0);
    }else{
      ctx.setLineDash([4*pixel,5*pixel]);ctx.beginPath();ctx.arc(0,0,17*pixel,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
      if(['artillery','airstrike'].includes(m.supportKind)){path(ctx,[[-7*pixel,-7*pixel],[7*pixel,7*pixel]]);path(ctx,[[-7*pixel,7*pixel],[7*pixel,-7*pixel]]);}
      else if(m.supportKind==='supply'){ctx.strokeRect(-6*pixel,-6*pixel,12*pixel,12*pixel);path(ctx,[[0,-6*pixel],[0,6*pixel]]);}
      else if(m.supportKind==='reinforcement'){path(ctx,[[-7*pixel,5*pixel],[0,-3*pixel],[7*pixel,5*pixel]]);path(ctx,[[-7*pixel,-1*pixel],[0,-9*pixel],[7*pixel,-1*pixel]]);}
      else{ctx.beginPath();ctx.arc(0,0,7*pixel,0,Math.PI*2);ctx.stroke();}
      label(ctx,m.label,31*pixel,zoom,m.color,view.touch);
    }
    ctx.restore();
  }
}
export function drawScenarioMinimap(ctx,state,scale){
  if(!(scale>0))return;
  for(const m of scenarioMarkers(state,{showMap:true})){
    if(m.kind==='support')continue;
    ctx.save();ctx.translate(m.x,m.y);ctx.fillStyle='#14231c';ctx.strokeStyle=m.color;ctx.lineWidth=1/scale;
    if(m.kind==='recon-contact'||m.kind==='flare'){
      ctx.globalAlpha=m.kind==='recon-contact'?.45:.25;ctx.fillStyle=m.color;ctx.beginPath();ctx.arc(0,0,m.kind==='recon-contact'?4/scale:m.radius,0,Math.PI*2);
      if(m.kind==='recon-contact')ctx.fill();else ctx.stroke();ctx.restore();continue;
    }
    const size=(m.kind==='sector'?5:3)/scale;ctx.fillRect(-size,-size,size*2,size*2);ctx.strokeRect(-size,-size,size*2,size*2);
    if(m.kind==='sector'){ctx.font=`bold ${8/scale}px ui-monospace, monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=m.color;ctx.fillText(m.shortLabel,0,0);}
    ctx.restore();
  }
}
