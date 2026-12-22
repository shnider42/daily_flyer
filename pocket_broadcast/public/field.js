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

function uniform(team,game){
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
  rect(c,2,-5,5,1,'#aab8c5');rect(c,6,-7,1,3,'#aab8c5');
  c.restore();
}

function turf(c,x,dy,left,right,p,dir,los,kicking){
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
  const green='#286743',light=turfTint(green,.055);
  rect(c,0,top,960,bottom-top,green);
  for(let i=0;i<100;i+=5){
    rect(c,x(i),top,x(i+5)-x(i)+1,bottom-top,i%10?light:green);
  }
  for(const [n,team,sign] of [[-10,left,-1],[100,right,1]]){
    const a=x(n),b=x(n+10);
    if(a>960||b<0)continue;
    rect(c,a,top,b-a,bottom-top,team.color);
    for(let j=0;j<455;j+=15)rect(c,(sign<0?b-8:a+5),top+j,3,8,'#ffffff70');
    c.save();c.translate((a+b)/2,270);c.rotate(sign*Math.PI/2);
    const label=(team.name||team.abbr).toUpperCase();
    c.fillStyle='#f8f6e9';c.font='italic 900 53px Arial, sans-serif';c.textAlign='center';
    c.fillText(label,0,18,390);c.restore();
  }
  for(let n=0;n<=100;n++){
    const px=x(n);
    if(px<-25||px>985)continue;
    if(n%5===0){
      rect(c,px-1,top,n===0||n===100?4:n%10?1:2,bottom-top,n===0||n===100?'#fffdef':'#d0e5c588');
      if(n%10===0&&n>0&&n<100){
        for(const side of [-1,1]){
          c.save();c.translate(px,270+side*153);if(side<0)c.rotate(Math.PI);
          txt(c,Math.min(n,100-n),0,12,34,'#deecd3dc');c.restore();
        }
      }
    }else for(const y of [49,dy(-3.08),dy(3.08),491])rect(c,px,y-4,1.5,8,'#c8dfbfaa');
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

function football(c,x,y,z,spin){
  c.save();c.translate(x,y);
  c.fillStyle='#051f2844';c.beginPath();c.ellipse(0,10,10,5,0,0,Math.PI*2);c.fill();
  c.translate(0,-z);c.rotate(spin);
  c.beginPath();c.ellipse(0,0,14,9,0,0,Math.PI*2);
  c.fillStyle='#9a381e';c.fill();c.strokeStyle='#10182d';c.lineWidth=7;c.stroke();
  c.strokeStyle='#fff9d8';c.lineWidth=3;c.stroke();
  rect(c,-3,-1,7,2,'#ffeab8');c.restore();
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
  const touchback=/touchback/i.test(p.text||'');
  const sideline=(kick||punt)&&/out of bounds/i.test((p.text||'').split(/PENALTY/i)[0]);
  const short=fg&&!p.good&&/\bshort\b/i.test(p.text||'');
  const blocked=fg&&!p.good&&/\bblocked\b/i.test(p.text||'');
  const recovered=(p.text||'').match(/recovered by .*? at ([A-Z]{2,4}) (\d+)/i);
  const lostAt=recovered?(recovered[1]===off.abbr?+recovered[2]:100-recovered[2])-start:-4;
  const gain=finish-start,move=progress(t,.7,4.9);
  const release=fg?1.65:kicking?1.35:2.15;
  const after=progress(t,kicking?4:3.45,5.12);
  const offset=side*(run?11:18);
  const yac=Number.isFinite(p.yac)?p.yac:clamp(gain*.26,0,7);
  const catchX=incomplete?Math.min(100-start,Math.max(6,p.distance||10)):
    intercepted?Math.min(100-start,Math.max(4,gain+5)):clamp(gain-yac,-10,100-start);
  const catchY=offset||-2;
  const target=side===-1?7:side===1?10:8;
  // The feed gives the attempted distance and result, not the landing point.
  // Carry successful kicks beyond the posts and stop short kicks inside the
  // end zone. The holder's depth follows the reported attempt distance.
  const postX=110-start;
  const hold=fg&&p.yards>0?clamp(postX-p.yards,-10,-6):-7;
  const kickSpot=fg?(blocked?0:postX+(short?-6:4)):
    p.yards>0?Math.min(107-start,p.yards):Math.min(101-start,gain+7);
  const landY=fg?(p.good||short||blocked?0:(side||1)*12):sideline?(side||1)*27:offset;
  const noReturn=touchback||sideline||/fair catch|downed by/i.test(p.text||'');
  const respot=(punt||kick)&&noReturn&&(Math.abs(kickSpot-gain)>1||sideline);
  const landing=kicking?4:3.45;
  // Recompute from the game clock so seeking or replaying cannot leak trails.
  function pose(t){
    const snap=progress(t,.65,.92);
    const flight=progress(t,release,landing);
    const after=progress(t,landing,5.12);
    const rec=mix(attack[target],[catchX,catchY],progress(t,.7,3.45));
    const runner=mix(rec,[gain,offset],after);
    const drop=fg?hold:punt?-12:kick?0:-5;
    const qb=mix([drop,0],[sack?gain:-6,sack?offset*.35:1.3],ease(t,1,sack?4:2.1));
    const hand=mix(attack[6],[-5,1],ease(t,.7,1.55));
    const back=mix(hand,[gain,offset],progress(t,1.55,5.12));
    let ball=[0,0],arc=0,carrier=-1;
    if(!dead){
      ball=mix([0,0],[drop,0],snap);
      if(snap===1&&!kicking)carrier=5;
      if(fumble&&t>.92){
        ball=mix([-5,0],[lostAt,-2],ease(t,.92,2.1));carrier=-1;
        if(t>2.1){
          carrier=p.turnover?12:5;
          ball=mix(ball,[gain,offset],progress(t,2.1,5.1));
        }
      }else if(sack||passing){
        if(t>=.92)ball=qb;
        if(passing&&t>=release){
          ball=mix(qb,[catchX,catchY],flight);arc=54*Math.sin(Math.PI*flight);carrier=-1;
          if(flight===1){
            if(incomplete)ball=mix(rec,[catchX+3,catchY+2],ease(t,3.45,4));
            else {ball=runner;carrier=intercepted?target+11:target;}
          }
        }
      }else if(run){
        if(t>1)ball=mix([-5,0],back,ease(t,1,1.55));
        if(t>=1.55)carrier=6;
      }else if(kicking&&t>=release){
        ball=mix([drop,0],[kickSpot,landY],flight);
        // Keep a made kick above the crossbar as it crosses the end line.
        arc=(blocked?16:124)*Math.sin(Math.PI*flight);
        if(fg&&!short&&!blocked)arc+=57*flight;
        if(!fg&&flight===1&&!noReturn){
          ball=mix([kickSpot,landY],[gain,offset],after);
          carrier=21;
        }
      }
    }
    if(dead)ball=[gain*ease(t,1.5,3.25),0];
    return {ball,arc,carrier,rec,runner,qb,back,drop};
  }
  const {ball,arc,carrier,rec,runner,qb,back,drop}=pose(t);
  const bx=los+dir*ball[0],sx=15.5;
  const targetX=respot?lerp(bx,los+dir*gain,ease(t,4.35,5.35)):bx;
  const padding=fg?8:0;
  const center=clamp(lerp(los+dir*6,targetX+dir*3,ease(t,1,3.1)),480/sx-10-padding,110+padding-480/sx);
  const x=n=>480+(n-center)*sx,y=n=>270+n*8.5;
  const local=n=>x(los+dir*n);
  turf(c,x,y,dir>0?off:def,dir>0?def:off,p,dir,los,kicking);
  if(fg)goal(c,local(postX),dir);
  const players=[];
  const kits=[uniform(off,game),uniform(def,game)];
  for(let i=0;i<22;i++){
    const d=i>=11,j=i%11,base=d?defense[j]:attack[j];
    let pos=base;
    if(!dead){
      if(kick){
        const lane=(j-5)*4.5;
        pos=d?(j===10?mix([kickSpot,landY],[gain,offset],after):[Math.min(100-start,14+(j%3)*10+move*14),lane+2]):
          [(-5+5*ease(t,.7,1.35))+Math.max(0,kickSpot-8)*progress(t,1.35,5.15),lane];
      }else if(!d){
        if(j<5)pos=[base[0]+move*(run?2:-1.2),base[1]+Math.sin(j*8)*move];
        else if(j===5)pos=kicking?[drop,0]:run?mix(base,[-5,-2],move):qb;
        else if(j===6)pos=run?back:fg?mix([hold-4,4],[hold,1],ease(t,.9,1.6)):mix(base,[-2,9],move);
        else if(j===target&&passing)pos=intercepted?rec:runner;
        else pos=[Math.min(102-start,base[0]+move*(kicking&&!punt?1:13+j%3*4)),base[1]+move*(j%2?2:-2)];
      }else{
        if(j<4)pos=[base[0]+move*(run?1.7:-1.6),base[1]+Math.sin(j*7)*move];
        else pos=[Math.min(102-start,base[0]+move*(j>=7?13:-3)),base[1]+move*(j%2?2:-2)];
        if(fumble&&j===1)pos=mix(base,[lostAt,-2],ease(t,.8,2.1));
        if(sack&&j===2)pos=mix(base,[gain+1,ball[1]+1],progress(t,.7,4));
        if(!kicking&&!sack&&!fumble&&(j===target||j===5||j===6)){
          const chase=passing?[catchX+2,catchY+2]:[gain+1,offset];
          pos=mix(base,chase,progress(t,.7,passing?3.45:5.1));
          if(j!==target)pos=mix(base,[gain+4+(j-5)*2,offset+(j===5?-5:5)],move);
          else if(passing)pos=intercepted?runner:mix(pos,[gain+1,offset+1],after);
        }
        if(punt&&j===10)pos=mix([kickSpot,landY],[gain,offset],after);
      }
    }
    if(i===carrier)pos=ball;
    if(i===21&&(punt||kick)){
      const base=[Math.min(100-start,50),0];
      const destination=noReturn?[kickSpot-4,8]:[kickSpot,landY];
      pos=mix(base,destination,ease(t,1.35,3.95));
      if(!noReturn&&t>=landing)pos=ball;
    }
    const tick=dead?false:t>.7&&t<(sack?4:5.1);
    const fall=!p.td&&(sack||run||kind==='pass')&&(i===carrier||i===11+(sack?2:target))?ease(t,sack?4:5.05,sack?4.4:5.45):0;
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
    if(kicking||passing){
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
    football(c,px+(carrier<0?0:14*facing),y(dir*ball[1]),arc,arc>1?t*13:-.52);
    pointer(c,px,py);
  }
  if((kind==='penalty'&&t>.9)||(kicking&&(touchback||sideline)&&t>3.95)||(fumble&&t>1.2)||(fg&&t>=landing)){
    const flag=kind==='penalty',label=fg?(p.good?'GOOD':short?'SHORT':blocked?'BLOCKED':'NO GOOD'):
      flag?'FLAG':fumble?'FUMBLE':touchback?'TOUCHBACK':'OUT OF BOUNDS';
    const width=label.length*14+32;
    const centerX=clamp(fg?local(postX-4):fx,width/2+10,950-width/2);
    rect(c,centerX-width/2,69,width,36,flag?'#ffdd5c':'#072036');
    txt(c,label,centerX,95,23,flag?'#182941':'#fff5d5');
  }
  c.restore();
}
