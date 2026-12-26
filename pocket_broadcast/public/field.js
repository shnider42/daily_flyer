// Adapted from DailyFlyer Pocket Gridiron (feat/pocket-gridiron),
// daily_flyer/themes/pocket_gridiron_assets/{app,uniforms}.js.
// The snap, ball spot and outcome are feed events. Paths are illustrative.
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function txt(c,text,x,y,size=10,color='#e4edd4',align='center'){c.fillStyle=color;c.font=`bold ${size}px monospace`;c.textAlign=align;c.fillText(text,Math.round(x),Math.round(y));}
function turfTint(hex,amount){const n=hex.slice(1).match(/../g).map(v=>Math.round(parseInt(v,16)*(1-amount)+255*amount));return '#'+n.map(v=>v.toString(16).padStart(2,'0')).join('');}
// Uniform identity follows the team index, never possession or player role.
const luminance=hex=>{const rgb=hex.replace('#','').match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
function uniformFor(team,index){
 if(team.uniforms){const kit=team.uniforms[index===1?'away':'home'];if(kit)return {...kit};}
 const primary=team.color||'#173c54',accent=team.accent||primary;
 const dark=luminance(primary)<.24?primary:luminance(accent)<.24?accent:'#24313e';
 const jersey=index===1?'#f5f3e9':dark;
 return {jersey,helmet:accent,stripe:dark,pants:index===1?dark:'#e7e9ce',number:index===1?dark:'#fff5da'};
}

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const progress=(t,a,b)=>clamp((t-a)/(b-a));
const smooth=x=>x*x*(3-2*x);
const lerp=(a,b,f)=>a+(b-a)*f;
const mix=(a,b,f)=>[lerp(a[0],b[0],f),lerp(a[1],b[1],f)];
const ease=(t,a,b)=>smooth(progress(t,a,b));

// The designated home team didn't always wear dark jerseys. Keep the actual
// combinations tied to the game, independent of feed ordering and possession.
const navy='#092443',silver='#c6d3e0',white='#fcfcf7';
const classicKit=(helmet,jersey,pants,stripe,trim)=>({helmet,jersey,pants,stripe,trim});
const blueNE=classicKit(silver,navy,silver,silver,'#eb3446');
const whiteNE=classicKit(silver,white,navy,navy,'#eb3446');
const editions={
  sb36:{NE:blueNE,STL:classicKit('#102345',white,'#d2b36c','#122745','#dab76b'),
    title:'XXXVI',city:'NEW ORLEANS',green:'#21684f',ink:'#183c6e',edge:'#e86158'},
  tuck:{NE:blueNE,OAK:classicKit('#b3c1ce',white,'#b3c1ce','#10191e','#171e28'),
    title:'AFC',city:'FOXBORO',green:'#97b4b3',ink:navy,edge:'#d34b4b',snow:true},
  sb38:{NE:blueNE,CAR:classicKit(silver,white,white,'#151c26','#009cde'),
    title:'XXXVIII',city:'HOUSTON',green:'#397238',ink:'#253768',edge:'#ed6645'},
  sb39:{NE:whiteNE,PHI:classicKit('#004652','#00505b',white,'#c9dcdb','#0e242b'),
    title:'XXXIX',city:'JACKSONVILLE',green:'#347341',ink:'#104f6b',edge:'#f9a44c'},
  sb49:{NE:whiteNE,SEA:classicKit('#102941','#102941','#102941','#9cb2bd','#8bd82e'),
    title:'XLIX',city:'GLENDALE',green:'#366b39',ink:'#364d65',edge:'#f77640'},
  sb51:{NE:whiteNE,ATL:classicKit('#181b20','#c41832',white,'#161920','#e0e3e5'),
    title:'LI',city:'HOUSTON',green:'#227045',ink:'#213859',edge:'#d74c44'},
  sb53:{NE:whiteNE,LAR:classicKit('#10264c','#2146ae','#ffc714','#ffc714','#ffc714'),
    title:'LIII',city:'ATLANTA',green:'#287044',ink:'#143760',edge:'#ea3c62'}
};

export function uniformColors(gameId,abbr){
  return editions[gameId]?.[abbr];
}

function uniform(team,game){
  const vintage=game.classic&&uniformColors(game.id,team.abbr);
  if(vintage)return vintage;
  const ne=team.abbr==='NE', kc=team.abbr==='KC', away=team.abbr===game.away.abbr;
  const color=ne?'#062548':kc?'#ce1630':team.color||'#20568d';
  const kit=uniformFor({color,accent:ne?'#c8d5df':color},away?1:0);
  return {...kit,helmet:ne?'#ced8e4':color,jersey:away?'#fafaff':color,
    pants:away?color:'#f5f5ef',stripe:ne?'#ce2442':kc?'#ffca54':'#efefee'};
}

// Pocket Gridiron's stepped pixel sprite, with a visor and shoulder bands
// instead of numbers. All players on each side share the same kit.
function sprite(c,x,y,kit,phase,running,carrier,dir,fall){
  c.save();c.translate(Math.round(x),Math.round(y));c.scale(dir*1.47,1.47);
  rect(c,-8,8,18,5,'#04201f6c');
  if(carrier){
    c.beginPath();c.ellipse(0,10,16,7,0,0,Math.PI*2);
    c.lineWidth=6;c.strokeStyle='#0a182f';c.stroke();
    c.strokeStyle='#ffde5b';c.lineWidth=3;c.stroke();
  }
  c.translate(0,fall*6);c.rotate(fall*1.36+(running?.1:0));
  const step=running?(Math.sin(phase)>0?2:-2):0;
  rect(c,-5,5,4,7+step,kit.pants);rect(c,2,5,4,7-step,kit.pants);
  rect(c,-6,10+step,5,3,'#15252b');rect(c,2,10-step,5,3,'#15252b');
  rect(c,-8,-4,16,11,'#132e32');rect(c,-7,-5,14,11,kit.jersey);
  rect(c,-10,-3,3,7,'#ac7855');rect(c,8,-3,3,7,'#ac7855');
  rect(c,-10,-4,4,4,kit.jersey);rect(c,7,-4,4,4,kit.jersey);
  rect(c,-10,-2,4,1.5,kit.stripe);rect(c,7,-2,4,1.5,kit.stripe);
  rect(c,-10,3,3,2,'#eef2e5');rect(c,8,3,3,2,'#eef2e5');
  rect(c,-7,4,14,1,'#071a342f');
  rect(c,-5,-11,11,8,'#12242b');rect(c,-4,-12,9,7,kit.helmet);
  rect(c,-1,-12,2,7,kit.stripe);rect(c,2,-8,4,3,'#132434');
  if(kit.trim){
    // Shoulder piping, helmet glint and pants trim.
    rect(c,-10,-3,4,1,kit.trim);rect(c,7,-3,4,1,kit.trim);
    rect(c,-5,7,1,3+step,kit.trim);rect(c,5,7,1,3-step,kit.trim);
    rect(c,-4,-11,7,1,'#ffffff77');rect(c,-2,-5,5,2,kit.stripe);
    rect(c,-7,-2,1,8,kit.trim);rect(c,6,-2,1,8,kit.trim);
    rect(c,-3,-1,6,2,'#ffffff15');
  }
  rect(c,2,-5,5,1,'#aab8c5');rect(c,6,-7,1,3,'#aab8c5');
  c.restore();
}

// Keep the paint anchored to the field while the camera follows the ball.
function grounds(c,x,edition){
  if(edition.snow){
    // Snow banks outside the boundary and tracks along the scraped lines.
    for(const y of [35,496])rect(c,0,y,960,8,'#eff7ffca');
    for(let n=0;n<=100;n+=5){
      const px=x(n);
      if(px<-20||px>980)continue;
      rect(c,px-7,43,15,454,'#2c514f65');
      for(let i=0;i<31;i++){
        const row=45+i*14;
        rect(c,px-10+(i*31+n)%9,row,12+((i+n)*23)%10,16,'#29453537');
        const seed=(i*113+n*579+i*n*73)%131;
        rect(c,px+10+seed%46,row+(seed%7),7+(seed*13)%19,3+seed%5,'#e7ffff35');
      }
    }
    return;
  }
  // Small original title stencil. Lower contrast than the scrimmage marks.
  if(x(50)<-120||x(50)>1080)return;
  c.save();c.translate(x(50),270);c.globalAlpha=.48;
  for(const sign of [-1,1]){
    for(let j=0;j<3;j++){
      const span=97-j*15;
      rect(c,-span,sign*(35+8*j)-3,span*2,5,j===0?edition.edge:'#effbef');
    }
  }
  rect(c,-105,-30,210,60,edition.ink);
  rect(c,-111,-21,6,42,edition.edge);rect(c,105,-21,6,42,edition.edge);
  c.font='italic 900 48px Arial, sans-serif';c.textAlign='center';c.fillStyle=white;
  c.fillText(edition.title,0,17,195);c.restore();
}
function flurries(c,t){
  // A seek should redraw the same scene, even with the timeline paused.
  for(let i=0;i<162;i++){
    const depth=i%3;
    const x=(i*397+t*(18+depth*12))%969;
    const y=(i*i*37+i*51+t*(39+depth*24))%541;
    rect(c,x,y,2+depth,2+depth,depth===2?'#ffffffe8':'#eefbffaa');
  }
}
function turf(c,x,dy,left,right,p,dir,los,kicking,edition){
  const top=43,bottom=497;
  rect(c,0,0,960,540,'#132f35');
  // Pixel crowd and painted sidelines.
  for(const side of [0,1]){
    const team=side?left:right;
    for(let i=0;i<124;i++){
      const offset=Math.round(x(0)*.5)%8;
      const col=i*8+offset-8;
      const seed=(i*43+side*3)%17;
      const y=side?526:2;
      rect(c,col,y+(seed%3),6,9,seed<6?team.color:seed<11?'#42636a':'#b3c2b0');
      rect(c,col+1,y,4,4,'#172e37');
    }
    rect(c,0,side?501:15,960,24,'#385550');
    rect(c,0,side?497:39,960,4,'#eef2dc');
    for(let n=-10;n<=110;n+=2){
      if(n<20||n>80||n%14===0)continue;
      const px=x(n),py=side?509:28;
      rect(c,px-7,py-4,14,10,team.color);
      rect(c,px-4,py-7,8,7,'#f3efd9');
    }
  }
  const green=edition?.green||'#286743',light=turfTint(green,.055);
  rect(c,0,top,960,bottom-top,green);
  for(let i=0;i<100;i+=5){
    rect(c,x(i),top,x(i+5)-x(i)+1,bottom-top,i%10?light:green);
  }
  for(const [n,team,sign] of [[-10,left,-1],[100,edition?.snow?left:right,1]]){
    const a=x(n),b=x(n+10);
    if(a>960||b<0)continue;
    rect(c,a,top,b-a,bottom-top,team.color);
    for(let j=0;j<455;j+=15)rect(c,(sign<0?b-8:a+5),top+j,3,8,'#ffffff70');
    c.save();c.translate((a+b)/2,270);c.rotate(sign*Math.PI/2);
    const label=(team.name||team.abbr).toUpperCase();
    c.fillStyle='#f8f6e9';c.font='italic 900 53px Arial, sans-serif';c.textAlign='center';
    if(edition){
      const trim=edition[team.abbr]?.trim||edition.edge;
      for(const sign of [-1,1])rect(c,-226,sign*59-4,452,8,trim);
      c.lineWidth=6;c.strokeStyle='#0c1a2a';c.strokeText(label,0,18,390);
      c.fillStyle=team.abbr==='LAR'?'#ffdc54':'#f8f6e9';
    }
    c.fillText(label,0,18,390);c.restore();
    if(edition?.snow)rect(c,a,top,b-a,bottom-top,'#d9edef66');
    if(edition){
      // Back boundary and walkway visible during field goals.
      const edge=sign<0?a:b;
      rect(c,edge+(sign<0?-126:0),top,126,bottom-top,edition.snow?'#90a4ae':'#315056');
      rect(c,edge-3,top,6,bottom-top,white);
      for(let j=0;j<12;j++){
        const px=edge+sign*(42+(j*73)%25),py=60+36*j;
        rect(c,px-7,py-5,15,12,j%3?'#34799a':'#f7c458');
        rect(c,px-4,py-8,9,8,'#1b2530');rect(c,px-12*sign-5,py-2,10,6,'#111d27');
      }
    }
  }
  if(edition)grounds(c,x,edition);
  for(let n=0;n<=100;n++){
    const px=x(n);
    if(px<-25||px>985)continue;
    if(n%5===0){
      rect(c,px-1,top,n===0||n===100?4:n%10?1:2,bottom-top,n===0||n===100?'#fffdef':'#d0e5c588');
      if(n%10===0&&n>0&&n<100){
        for(const side of [-1,1]){
          c.save();c.translate(px,270+side*153);if(side<0)c.rotate(Math.PI);
          if(edition&&n!==50){
            c.save();c.scale((n<50?-1:1)*side,1);
            c.fillStyle='#f5f9eac9';c.beginPath();c.moveTo(26,-5);c.lineTo(38,0);c.lineTo(26,5);c.fill();c.restore();
          }
          txt(c,Math.min(n,100-n),0,12,34,edition?.snow?'#f8fcff':'#deecd3dc');c.restore();
        }
      }
    }else for(const y of [49,dy(-3.08),dy(3.08),491])rect(c,px,y-4,1.5,8,'#c8dfbfaa');
  }
  if(edition){
    const label=edition.city+'   /   '+edition.title;
    const span=label.length*7+26;
    rect(c,480-span,500,span*2,37,edition.ink);
    for(const sign of [-1,1])rect(c,477+sign*span,500,6,37,edition.edge);
    txt(c,label,480,527,23,white);
  }
  if(!kicking&&p.down&&p.distance>0){
    const first=clamp(los+dir*p.distance,0,100);
    rect(c,x(first)-2,top,4,bottom-top,'#ffdc39ee');
    rect(c,x(first)-5,top-8,10,12,'#ffdc39');
  }
  if(!kicking){
    rect(c,x(los)-2,top,4,bottom-top,'#59c2ff');
    if(p.down&&x(los)>18&&x(los)<942){
      rect(c,x(los)-17,5,34,34,'#ff913d');rect(c,x(los)-14,8,28,28,'#0c1728');
      txt(c,p.down,x(los),31,24,'#fff3d7');
    }
  }
  for(const n of [0,100])for(const y of [40,490])rect(c,x(n)-4,y,8,10,'#ff8033');
}

// Project a leather panel's seam onto the near side of the ball. The laces
// travel across the short axis, disappear behind the ball, then come back.
function spiral(c,roll){
  c.beginPath();c.ellipse(0,0,12,7,0,0,Math.PI*2);c.clip();
  const leather=c.createLinearGradient(0,-7,0,7);
  leather.addColorStop(0,'#ee9253');leather.addColorStop(.52,'#b04824');leather.addColorStop(1,'#601e20');
  c.fillStyle=leather;c.fill();
  for(let panel=0;panel<4;panel++){
    const theta=roll+panel*Math.PI/2,front=Math.cos(theta);
    if(front<=0)continue;
    const y=7*Math.sin(theta);
    c.beginPath();c.moveTo(-12,0);
    c.bezierCurveTo(-10,y*4/3,10,y*4/3,12,0);
    c.strokeStyle='#64221e';c.lineWidth=1.5*front;c.stroke();
    if(panel===0){
      c.beginPath();c.moveTo(-6,y*.91);c.quadraticCurveTo(0,y*1.09,6,y*.91);
      for(const x of [-4,0,4]){
        const h=y*Math.sqrt(1-x*x/144);
        c.moveTo(x,h-2.6*front);c.lineTo(x,h+2.6*front);
      }
      c.strokeStyle='#fff5d9';c.lineWidth=2.1*front;c.stroke();
    }
  }
}

function football(c,x,y,z,angle,roll){
  c.save();c.translate(x,y);
  c.fillStyle='#051f2844';c.beginPath();c.ellipse(0,10,10,5,0,0,Math.PI*2);c.fill();
  c.translate(0,-z);c.rotate(angle);
  c.beginPath();c.ellipse(0,0,14,9,0,0,Math.PI*2);
  c.fillStyle='#9a381e';c.fill();
  c.strokeStyle='#10182d';c.lineWidth=7;c.stroke();
  c.strokeStyle='#fff9d8';c.lineWidth=3;c.stroke();
  if(roll===undefined)rect(c,-3,-1,7,2,'#ffeab8');
  else spiral(c,roll);
  c.restore();
}

// Show possession at the sideline without covering a runner or the yard lines.
function direction(c,team,dir){
  const x=dir>0?16:944;
  c.save();c.translate(x,515);c.scale(dir,1);
  c.beginPath();c.moveTo(0,-22);c.lineTo(89,-22);c.lineTo(113,0);
  c.lineTo(89,22);c.lineTo(0,22);c.closePath();
  c.fillStyle='#091c2d';c.fill();
  c.strokeStyle='#e9f3ff';c.lineWidth=2;c.stroke();
  rect(c,2,-20,9,40,team.color);
  c.translate(46,0);c.scale(dir,1);
  txt(c,team.abbr,0,11,31,'#f9fcff');
  c.restore();
}

function pointer(c,x,y){
  c.save();c.translate(clamp(x,20,940),y);
  const flip=y<84;
  c.scale(1,flip?-1:1);
  c.beginPath();c.moveTo(-17,-52);c.lineTo(17,-52);c.lineTo(0,-30);c.closePath();
  c.fillStyle='#ffde5b';c.fill();c.strokeStyle='#0c1c27';c.lineWidth=3.5;c.stroke();
  c.restore();
}

// The camera looks down from the near sideline. The two uprights share the
// back end line, and appear slightly staggered so both stay visible.
function goal(c,post,dir){
  c.save();c.translate(post,270);c.scale(dir,1);
  c.lineJoin='round';c.lineCap='round';c.beginPath();
  c.moveTo(17,8);c.lineTo(17,-24);c.lineTo(0,-27);
  c.moveTo(-7,-153);c.lineTo(-7,-53);c.lineTo(7,-1);c.lineTo(7,-101);
  c.strokeStyle='#102338';c.lineWidth=11;c.stroke();
  c.strokeStyle='#ffe45b';c.lineWidth=6;c.stroke();
  c.restore();
}

const attack=[[-.95,-8],[-.95,-4],[-.95,0],[-.95,4],[-.95,8],[-5,0],[-6,4],[-1,-21],[-2,-14],[-2,14],[-1,21]];
const defense=[[1.4,-8],[1.4,-3],[1.4,3],[1.4,8],[5.5,-6],[6,1],[5,7],[4,-20],[10,-13],[12,12],[4,20]];

export function render(c,w,h,p,game,t){
  c.save();c.scale(w/960,h/540);c.imageSmoothingEnabled=false;
  const edition=game.classic&&editions[game.id];
  const off=game.home.abbr===p.team?game.home:game.away;
  const def=off===game.home?game.away:game.home;
  const dir=off.abbr==='NE'?1:-1,kind=p.kind;
  const start=clamp(p.start??25,0,100),finish=clamp(p.end??start,0,100);
  const los=dir===1?start:100-start;
  const side=p.side==='left'?-1:p.side==='right'?1:0;
  const fg=kind==='fieldgoal'||kind==='extra',kick=kind==='kickoff',punt=kind==='punt',kicking=kick||punt||fg;
  const intercepted=kind==='interception',incomplete=kind==='incomplete';
  const passing=kind==='pass'||intercepted||incomplete;
  const fumble=kind==='other'&&/fumble/i.test(p.text||'');
  const run=kind==='run',sack=kind==='sack',dead=!run&&!sack&&!passing&&!kicking&&!fumble;
  // Play IDs let the replay add details without relying on the caption or clock.
  const snapId=edition?game.id+'/'+p.id:'';
  const tuck=snapId==='tuck/3670';
  const kneel=edition&&run&&/knee/i.test(p.text||'');
  const spike=edition&&incomplete&&/spik/i.test(p.text||'');
  const scramble=edition&&run&&/scrambl/i.test(p.text||'');
  const onside=edition&&kick&&/onside/i.test(p.text||'');
  const deflected=snapId==='sb49/4138'||snapId==='sb51/3901';
  const slant=snapId==='sb49/4205';
  const direct=edition&&run&&p.twoPoint&&p.team==='NE';
  const touchback=/touchback/i.test(p.text||'');
  const sideline=(kick||punt)&&/out of bounds/i.test((p.text||'').split(/PENALTY/i)[0]);
  const short=fg&&!p.good&&/\bshort\b/i.test(p.text||'');
  const blocked=fg&&!p.good&&/\bblocked\b/i.test(p.text||'');
  const recovered=(p.text||'').match(/recovered by .*? at ([A-Z]{2,4}) (\d+)/i);
  const lostAt=recovered?(recovered[1]===off.abbr?+recovered[2]:100-recovered[2])-start:-4;
  // A completed pass and a strip sack can both end in the same recovery
  // event. Trajectories here illustrate the action before the loose ball.
  const strip=edition&&fumble;
  const afterCatch=strip&&(snapId==='sb36/1614'||snapId==='sb39/908');
  const fumbler=afterCatch?8:strip&&p.yards>0?6:5;
  const contact=afterCatch?[p.yards,-10]:[p.yards,-2];
  const gain=finish-start,move=progress(t,.7,4.9);
  const pickSix=edition&&intercepted&&p.td;
  const release=fg?1.65:kicking?1.35:pickSix?1.65:spike?1.15:2.15;
  const landing=kicking?4:pickSix?2.5:spike?1.6:tuck?2.7:3.45;
  const after=progress(t,landing,5.12);
  const offset=slant?7:side*(run?11:18);
  const yac=Number.isFinite(p.yac)?p.yac:clamp(gain*.26,0,edition?24:7);
  // The interception spot precedes the return. A goal-line pick may be
  // inside the end zone, beyond the usual limit on a play's final spot.
  const pickX=edition&&Number.isFinite(p.returnYards)?
    clamp(gain+p.returnYards,-start,109-start):Math.min(100-start,Math.max(4,gain+5));
  const catchX=tuck?-6:spike?0:incomplete?Math.min(100-start,Math.max(6,p.distance||10)):
    intercepted?pickX:clamp(gain-yac,-10,100-start);
  const catchY=offset||-2;
  const target=side===-1?7:side===1?10:8;
  // The feed gives the attempted distance and result, not the landing point.
  // Carry successful kicks beyond the posts and stop short kicks inside the
  // end zone. The holder's depth follows the reported attempt distance.
  const postX=110-start;
  const hold=fg&&p.yards>0?clamp(postX-p.yards,-10,-6):-7;
  const kickSpot=fg?(blocked?0:postX+(short?-6:4)):
    p.yards>0?Math.min(107-start,p.yards):Math.min(101-start,gain+7);
  const landY=fg?(p.good||short||blocked?0:(side||1)*12):sideline?(side||1)*27:onside?12:offset;
  const noReturn=touchback||sideline||/fair catch|downed by/i.test(p.text||'');
  const respot=(punt||kick)&&noReturn&&(Math.abs(kickSpot-gain)>1||sideline);
  // Recompute from the game clock so seeking or replaying cannot leak trails.
  function pose(t){
    const snap=progress(t,.65,.92);
    const flight=progress(t,release,landing);
    const after=progress(t,landing,5.12);
    const rec=mix(attack[target],[catchX,catchY],progress(t,.7,landing));
    const runner=mix(rec,[gain,offset],after);
    if(pickSix)runner[1]+=Math.sin(after*Math.PI)*(side||-1)*6;
    const drop=fg?hold:punt?-12:kick?0:spike||kneel?-1:-5;
    const qb=mix([drop,0],[sack?gain:-6,sack?offset*.35:1.3],ease(t,1,sack?4:2.1));
    const hand=mix(attack[6],[-5,1],ease(t,.7,1.55));
    const back=mix(direct?[-5,0]:hand,[gain,offset],progress(t,direct ? .92 : 1.55,5.12));
    let ball=[0,0],arc=0,carrier=-1,pass=null;
    if(!dead){
      ball=mix([0,0],[drop,0],snap);
      if(snap===1&&!kicking)carrier=5;
      if(kneel&&t>.92){
        ball=mix([drop,0],[gain,0],ease(t,.92,1.6));
      }else if(scramble&&t>=.92){
        ball=mix(qb,[gain,offset],progress(t,1.9,5.12));
      }else if(direct&&t>=.92){
        ball=back;carrier=6;
      }else if(strip&&t>.92){
        const toss=progress(t,1.65,2.7);
        if(afterCatch&&t<2.7){
          const from=[-5,0],to=[p.yards-3,-9];
          ball=mix(from,to,toss);
          if(t>1.65){
            carrier=-1;arc=45*Math.sin(Math.PI*toss);
            pass={dx:to[0]-from[0],dy:to[1]-from[1],flight:toss,seconds:t-1.65};
          }
        }else if(t<3.3){
          ball=afterCatch?mix([p.yards-3,-9],contact,ease(t,2.7,3.3)):
            mix([-5,0],contact,ease(t,1.15,3.3));
          carrier=t<1.15?5:fumbler;
        }else if(t<4){
          const loose=progress(t,3.3,4);
          ball=mix(contact,[lostAt,-2],loose);carrier=-1;arc=12*Math.sin(Math.PI*loose);
        }else{
          ball=mix([lostAt,-2],[gain,offset],progress(t,4,5.12));carrier=12;
        }
      }else if(fumble&&t>.92){
        ball=mix([-5,0],[lostAt,-2],ease(t,.92,2.1));carrier=-1;
        if(t>2.1){
          carrier=p.turnover?12:5;
          ball=mix(ball,[gain,offset],progress(t,2.1,5.1));
        }
      }else if(sack||passing){
        if(t>=.92)ball=qb;
        if(passing&&t>=release){
          ball=mix(qb,[catchX,catchY],flight);arc=(tuck||spike?9:54)*Math.sin(Math.PI*flight);carrier=-1;
          if(!tuck&&!spike&&flight<1)pass={dx:catchX-qb[0],dy:catchY-qb[1],flight,seconds:t-release};
          if(flight===1){
            if(deflected&&t<4.32){
              const bounce=progress(t,landing,4.32);
              ball=runner;arc=32*Math.abs(Math.sin(bounce*Math.PI*2))*(1-.65*bounce);
            }else if(tuck||spike)ball=[catchX,catchY];
            else if(incomplete)ball=mix(rec,[catchX+3,catchY+2],ease(t,3.45,4));
            else {ball=runner;carrier=intercepted?target+11:target;}
          }
        }
      }else if(run){
        if(t>1)ball=mix([-5,0],back,ease(t,1,1.55));
        if(t>=1.55)carrier=6;
      }else if(kicking&&t>=release){
        ball=mix([drop,0],[kickSpot,landY],flight);
        // Keep a made kick above the crossbar as it crosses the end line.
        arc=onside?20*Math.abs(Math.sin(Math.PI*3*flight)):(blocked?16:124)*Math.sin(Math.PI*flight);
        if(fg&&!short&&!blocked)arc+=57*flight;
        if(!fg&&flight===1&&!noReturn){
          ball=mix([kickSpot,landY],[gain,offset],after);
          carrier=21;
        }
      }
    }
    if(dead)ball=[gain*ease(t,1.5,3.25),0];
    return {ball,arc,carrier,rec,runner,qb,back,drop,pass};
  }
  const {ball,arc,carrier,rec,runner,qb,back,drop,pass}=pose(t);
  const bx=los+dir*ball[0],sx=15.5,sy=8.5;
  const targetX=respot?lerp(bx,los+dir*gain,ease(t,4.35,5.35)):bx;
  const padding=fg?8:0;
  const center=clamp(lerp(los+dir*6,targetX+dir*3,ease(t,1,3.1)),480/sx-10-padding,110+padding-480/sx);
  const x=n=>480+(n-center)*sx,y=n=>270+n*sy;
  const local=n=>x(los+dir*n);
  turf(c,x,y,dir>0?off:def,dir>0?def:off,p,dir,los,kicking,edition);
  if(edition?.snow)flurries(c,t);
  if(fg)goal(c,local(postX),dir);
  const players=[];
  const kits=[uniform(off,game),uniform(def,game)];
  for(let i=0;i<22;i++){
    const d=i>=11,j=i%11,base=d?defense[j]:attack[j];
    let pos=base;
    if(!dead){
      if(kick){
        const lane=(j-5)*4.5;
        pos=d?(j===10?mix([kickSpot,landY],[gain,offset],after):onside?[10+2*(j%2),lane+move*4]:[Math.min(100-start,14+(j%3)*10+move*14),lane+2]):
          [(-5+5*ease(t,.7,1.35))+Math.max(0,kickSpot-8)*progress(t,1.35,5.15),lane];
      }else if(!d){
        if(j<5)pos=[base[0]+move*(run?2:-1.2),base[1]+Math.sin(j*8)*move];
        else if(j===5)pos=kicking?[drop,0]:run?mix(base,[-5,-2],move):qb;
        else if(j===6)pos=run&&!kneel&&!scramble?back:fg?mix([hold-4,4],[hold,1],ease(t,.9,1.6)):mix(base,[-2,9],move);
        else if(j===target&&passing&&!tuck&&!spike)pos=intercepted?rec:runner;
        else pos=[Math.min(102-start,base[0]+move*(kicking&&!punt?1:13+j%3*4)),base[1]+move*(j%2?2:-2)];
        if(pickSix&&after>0&&(j===target||j===5||j===6)){
          const pursuit=[gain+(j===target?6:j===5?18:11),offset+(j===6?7:-4)];
          pos=mix(pos,pursuit,after);
        }
      }else{
        if(j<4)pos=[base[0]+move*(run?1.7:-1.6),base[1]+Math.sin(j*7)*move];
        else pos=[Math.min(102-start,base[0]+move*(j>=7?13:-3)),base[1]+move*(j%2?2:-2)];
        if(fumble&&j===1)pos=mix(base,[lostAt,-2],ease(t,.8,strip?4:2.1));
        if(strip&&j===5)pos=mix(base,[contact[0]+1,contact[1]],ease(t,.8,3.3));
        if(sack&&j===2)pos=mix(base,[gain+1,ball[1]+1],progress(t,.7,4));
        if(tuck&&j===4)pos=mix(base,[-5,.6],ease(t,.8,2.2));
        if(!kicking&&!sack&&!fumble&&!tuck&&!spike&&!kneel&&(j===target||j===5||j===6)){
          const chase=passing?[catchX+2,catchY+2]:[gain+1,offset];
          pos=mix(base,chase,progress(t,.7,passing?landing:5.1));
          if(pickSix&&j!==target){
            const escort=mix(base,[catchX-4,catchY+(j===5?-5:5)],progress(t,.7,landing));
            pos=mix(escort,[gain+2,offset+(j===5?-6:6)],after);
          }else if(j!==target)pos=mix(base,[gain+4+(j-5)*2,offset+(j===5?-5:5)],move);
          else if(passing)pos=intercepted?(edition?mix(base,runner,progress(t,.7,landing)):runner):mix(pos,[gain+1,offset+1],after);
        }
        if(punt&&j===10)pos=mix([kickSpot,landY],[gain,offset],after);
      }
    }
    if(i===21&&(punt||kick)){
      const base=onside?[13,15]:[Math.min(100-start,50),0];
      const destination=noReturn?[kickSpot-4,8]:[kickSpot,landY];
      pos=mix(base,destination,ease(t,1.35,3.95));
    }
    if(kneel||spike)pos=i===5?[kneel&&t>.92?ball[0]:-2,0]:base;
    if(direct&&i===5)pos=[-2,11];
    if(strip&&i===fumbler)pos=t>=3.3?contact:
      afterCatch?mix(base,[p.yards-3,-9],progress(t,.7,2.7)):mix(base,[-5,0],ease(t,.7,1.15));
    if(i===carrier)pos=ball;
    const tick=dead||spike||kneel?false:t>.7&&t<(sack?4:tuck?2.5:5.1);
    const fall=strip&&i===fumbler?ease(t,3.3,3.7):
      deflected&&(i===target||i===target+11)?ease(t,3.35,4.15):
      tuck&&i===5?ease(t,2.15,2.6):kneel?(i===5 ? .55*ease(t,1.3,1.8) : 0):
      !p.td&&!p.twoPoint&&(sack||run||kind==='pass')&&(i===carrier||i===11+(sack?2:target))?ease(t,sack?4:5.05,sack?4.4:5.45):0;
    players.push({i,px:local(pos[0]),py:y(dir*pos[1]),kit:kits[+d],tick,fall,d});
  }
  const px=x(bx),py=y(dir*ball[1])-arc;
  const reset=(incomplete||respot)&&t>4.25;
  // Leave the formation visible while keeping the ball readable at phone size.
  const light=reset?ease(t,4.25,5.15):0;
  const fx=lerp(px,local(gain),light),fy=lerp(py,270,light);
  const focus=c.createRadialGradient(fx,fy,45,fx,fy,390);
  focus.addColorStop(0,'#02132200');focus.addColorStop(1,'#02132248');
  rect(c,0,0,960,540,focus);
  if(t>.65){
    c.save();c.lineJoin='round';c.lineCap='round';
    function trail(from,to,air){
      if(to<=from)return;
      c.beginPath();
      const count=air?22:12;
      for(let i=0;i<=count;i++){
        const q=pose(lerp(from,to,i/count));
        c.lineTo(local(q.ball[0]),y(dir*q.ball[1])-q.arc);
      }
      c.setLineDash(air?[13,13]:[]);
      c.strokeStyle='#001723b5';c.lineWidth=10;c.stroke();
      c.strokeStyle=air?'#f5fcff':'#ffdf62';c.lineWidth=5.5;c.stroke();
    }
    if(afterCatch){
      trail(.65,Math.min(t,1.65),false);
      trail(1.65,Math.min(t,2.7),true);
      trail(2.7,t,false);
    }else if(kicking||passing){
      trail(.65,Math.min(t,release),false);
      trail(release,Math.min(t,landing),true);
      if(!fg&&!noReturn&&!incomplete)trail(landing,t,false);
    }else trail(.65,t,false);
    c.restore();
  }
  const endSpot=local(gain);
  if(t>5.15&&!fg){
    c.save();c.globalAlpha=ease(t,5.15,5.5);
    c.setLineDash([9,10]);c.beginPath();c.moveTo(endSpot,43);c.lineTo(endSpot,497);
    c.strokeStyle='#f9ffffb8';c.lineWidth=3;c.stroke();
    rect(c,endSpot-11,482,22,15,'#0b2032');
    rect(c,endSpot-7,486,14,11,'#fffdf2');
    c.restore();
  }
  for(const a of players.sort((a,b)=>Number(a.i===carrier)-Number(b.i===carrier)||a.py-b.py)){
    if(a.px<-24||a.px>984)continue;
    c.globalAlpha=a.i===carrier?1:1-.33*clamp((Math.hypot(a.px-px,a.py-py)-28)/120)*ease(t,.55,1.5);
    sprite(c,a.px,a.py,a.kit,t*17+a.i,a.tick,a.i===carrier,a.d?-dir:dir,a.fall);
  }
  c.globalAlpha=1;
  const returning=carrier>=11;
  const facing=returning?-dir:dir;
  const focusTeam=returning||t>=5.15&&p.nextTeam===def.abbr?def:off;
  direction(c,focusTeam,focusTeam===def?-dir:dir);
  if(reset){
    // Re-spot a dead ball without suggesting a reception or kick return.
    c.save();c.globalAlpha=1-ease(t,4.25,5.05);football(c,px,py,0,-.52);c.restore();
    c.save();c.globalAlpha=ease(t,4.35,5.05);
    football(c,endSpot,270,0,-.52);pointer(c,endSpot,270);c.restore();
  }else{
    if(pass){
      // Project the throw independently of the tracking camera. Gently lift
      // the nose on release and lower it into the catch, even going left.
      const bearing=Math.atan2(dir*sy*pass.dy,dir*sx*pass.dx);
      const pitch=.18*Math.cos(bearing)*Math.cos(Math.PI*pass.flight);
      football(c,px,y(dir*ball[1]),arc,bearing-pitch,pass.seconds*6*Math.PI);
    }else{
      football(c,px+(carrier<0?0:14*facing),y(dir*ball[1]),arc,arc>1?t*13:-.52);
    }
    pointer(c,px,py);
  }
  if((kind==='penalty'&&t>.9)||(kicking&&(touchback||sideline)&&t>3.95)||(fumble&&t>(strip?3.3:1.2))||(fg&&t>=landing)||
     (tuck&&t>2.6)||(p.twoPoint&&t>=5.15)||(edition&&intercepted&&t>=landing)){
    const flag=kind==='penalty',label=tuck?(t<5.15?'REVIEW':'INCOMPLETE'):
      p.twoPoint?(p.good?'TWO POINTS':'NO GOOD'):intercepted?'INTERCEPTION':
      fg?(p.good?'GOOD':short?'SHORT':blocked?'BLOCKED':'NO GOOD'):
      flag?'FLAG':fumble?'FUMBLE':touchback?'TOUCHBACK':'OUT OF BOUNDS';
    const width=label.length*14+32;
    const centerX=clamp(fg?local(postX-4):fx,width/2+10,950-width/2);
    const captionY=edition&&py<166?426:69;
    rect(c,centerX-width/2,captionY,width,36,flag?'#ffdd5c':'#072036');
    txt(c,label,centerX,captionY+26,23,flag?'#182941':'#fff5d5');
  }
  c.restore();
}
