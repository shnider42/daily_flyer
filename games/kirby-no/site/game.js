'use strict';
// Simulation coordinates are independent of screen size. One unit of time is a second.
const Apartment=(()=>{
  const {abs,sign,min,max,sin,cos,PI,random}=Math;
  const floor={x:0,right:3120,y:570,kind:'floor'},bedX=2644;
  const classic=[[55,445,394,'counter'],[480,710,265,'shelf'],[750,1000,430,'table'],
    [1120,1985,438,'sofa'],[1380,1700,266,'shelf'],
    [2140,2338,410,'nightstand'],[2400,2888,418,'bed'],[2840,3090,268,'shelf']].map(([x,right,y,kind])=>({x,right,y,kind}));

  const types={...Nights.types,
    glass:['Water glass',18,49,15,'glass','#abedff',38], mug:['Coffee mug',21,38,24,'ceramic','#fff6c5',44],
    plant:['Succulent',29,72,45,'plant','#7ac990',42],bowl:['Salad bowl',27,30,30,'ceramic','#72d9f0',45],
    vase:['Heirloom',26,72,210,'ceramic','#fff3c1',43],stereo:['Radio',35,46,95,'electronics','#ff8471',40],
    frame:['Portrait',23,57,55,'glass','#ffc884',54],lamp:['Reading lamp',28,78,85,'glass','#f5c464',52],
    laptop:['Laptop',39,55,995,'electronics','#a290da',35],fish:['Toy aquarium',31,57,110,'glass','#6aecfe',44],
    clock:['Alarm clock',24,50,40,'electronics','#eb7775',50],
    soda:['Fizzy can',16,49,35,'soda','#f78f89',54]
  };
  const placements = [[0,114,'mug'],[0,378,'glass'],[1,530,'bowl'],[1,654,'vase'],[2,820,'plant'],[2,951,'glass'],
    [3,1173,'frame'],[3,1285,'lamp'],[4,1430,'plant'],[4,1546,'stereo'],[4,1652,'mug'],[3,1819,'laptop'],[3,1934,'glass'],
    [5,2192,'soda'],[5,2292,'clock'],[7,2902,'fish'],[7,3032,'vase']];
  const traps=[617,1040,1510,2080,2760];
  const clamp=(v,a,b)=>max(a,min(b,v)),room=x=>clamp(Math.floor(x/1040),0,2);
  const rooms=['Kitchen','Living room','Bedroom'];
  function game(night=1,fx=()=>{},cat='Kirby',human='Tom') {
    const level=clamp(night,1,Nights.stages.length);
    const {platforms,items:layout,stage,fish,lasers}=Nights.make(level,classic,placements);
    const surfaces=[...platforms,floor],bed=platforms.find(v=>v.kind==='bed');
    const panda=cat==='Panda',krista=human==='Krista',gravity=level===6?1190:1680;
    const traits=panda
      ? {creep:176,walk:258,sprint:485,swat:108,ankle:142,cooldown:2.8,attention:1,fade:.63}
      : {creep:134,walk:225,sprint:417,swat:89,ankle:104,cooldown:4.5,attention:.65,fade:1.05};
    const checkTime=1.85+min(.9,(night-1)*.16)+(krista?.5:0);
    const highShelf=min(...platforms.map(v=>v.y));
    const p={cat,level,x:level===1?303:platforms[0].mid+26,y:394,dir:1,vx:0,vy:0,phase:0,on:platforms[0],squish:0,paw:0,nap:false,jumps:0,hold:0,coyote:0,run:false,
      pose:'',wriggle:0,lunge:0,purr:0,napTime:0,buffer:0,second:false,napping:false,reach:0,queued:0};
    const h={name:human,lookUp:false,reach:480,stun:0,reaction:'',line:"",talk:0,x:bedX,state:'sleep',aim:1,phase:0,timer:0,goal:bedX,step:0,check:false,notice:0,range:370,forgive:0,watch:0,snore:0};
    const items=layout.map(([id,x,kind],i)=>{
      const [name,r,height,value,sound,color,push=46]=types[kind],base=platforms[id];
      return {i,x,y:base.y,base,name,r,height,value,sound,color,push,kind,vx:0,vy:0,a:0,fall:false,broken:false,putty:false,rock:0};
    });
    const duck=items.find(o=>o.kind==='duck');
    const g={night,level,stage,p,h,items,platforms,fish,lasers,bed,duck,checkTime,highShelf,t:0,elapsed:0,limit:stage.limit,
      catches:0,escapes:0,grace:0,capture:null,
      goals:0,pranks:0,prankPoints:0,meowCooldown:0,pawCooldown:0,yowl:0,bait:false,caughtFish:0,peak:0,score:0,broken:0,fooled:0,zoom:0,chain:0,topChain:0,chainLeft:0,particles:[],marks:[],popups:[],
      shake:0,flash:0,defense:0,tip:'',tipTime:0,ended:'',spent:0,showHelp:true,trapTimer:0,target:items[1],fx};
    const pop=(x,y,text,color='#ffefad',life=1.24)=>g.popups.push({x,y,text,color,life,max:life});
    const tip=(s,time=3)=>{g.tip=s;g.tipTime=time};
    function progress(){
      if(g.goals)return;
      const goal=stage.goal;
      if(duck){
        if(!duck.broken||g.capture||p.on!==bed||!p.nap||p.napTime<1.1)return;
        g.goals=1;fx('goal');tip('★ Asleep the whole time.',3);
        return
      }
      if(goal==='chain'?g.topChain>=3:goal==='pranks'?g.pranks>=2:items.some(o=>o.kind===goal&&o.broken)){
        g.goals=1;fx('goal');tip('★ '+stage.mission+'  •  Done!',2.2)
      }
    }
    function defend(n,announce=true){
      if(n<=g.defense)return;
      if(g.defense<2&&n>=2)for(let a of items)if(!a.broken&&!a.fall&&a.value>=80)a.putty=true;
      g.defense=n;
      if(announce)tip(['','Foil on the floor! Jump over it.','Museum putty! An extra swat frees it.','Night lights! The human sees farther.'][n],3.8)
    }
    defend(min(3,night-1),false);
    function setHuman(state){h.timer=0;h.state=state;h.step=0}
    function noise(x){
      if(g.capture||g.ended)return;
      h.goal=clamp(x,80,3040);h.forgive=0;
      if(h.state==='sleep'){setHuman('rise');fx('alert');h.check=false;h.aim=sign(x-h.x)||-1}
      else if(h.state!=='rise'){setHuman('walk');h.aim=sign(x-h.x)||h.aim;h.check=false}
    }
    function award(n,x,y,what=''){
      g.score+=n;pop(x,y,(what?what+'  ':'')+'+$'+n)
    }
    function say(line,duration=1.65){h.line=line;h.talk=duration}
    // Credit a trick once per room. More damage or finding a fish resets the payout.
    const antics=new Set();
    const used=kind=>antics.has(kind+room(p.x));
    function prank(n,label,reply,kind='zoom'){
      say(reply);
      if(used(kind)){
        tip('Try a new prank, room or breakable!',2.25);
        return false
      }
      antics.add(kind+room(p.x));
      g.pranks++;g.prankPoints+=n;award(n,p.x,p.y-107,label);fx('bonus');
      return true
    }
    function fleeBed(){
      g.zoom++;prank(150,'Zoomies!',krista?'My RIBS!':'Oof!');fx('zoom');fx('meow');noise(p.x)
    }
    function meow(){
      if(g.meowCooldown>0)return;
      p.nap=p.napping=false;
      const wake=h.state==='sleep';
      g.meowCooldown=6;g.yowl=1.05;fx('yowl');
      if(!g.bait){
        g.bait=prank(wake?35:20,wake?'Wake-up call!':'Pest!',wake?(krista?'It’s still dark!':'Five more minutes…'):'I heard that!','meow');
        if(g.bait)tip('Hide or fake sleep to earn another $75',2.6)
      }
      noise(p.x)
    }
    function tricked(){
      if(!g.bait)return;
      g.bait=false;g.prankPoints+=75;award(75,p.x,p.y-112,'Decoy!');
      say(krista?'How did you…?':'Must be the pipes.');fx('safe')
    }
    function canSwatHuman(){
      if(g.pawCooldown>0||h.state==='rise')return false;
      if(h.state==='sleep')return p.on===bed&&abs(p.x-bedX)<194;
      return abs(p.x-h.x)<traits.ankle&&p.y>=402
    }
    function annoy(kind){
      const bedPull=kind==='blanket',bounce=kind==='pounce';
      p.dir=sign(h.x-p.x)||p.dir;
      prank(bedPull?125:bounce?110:90,bedPull?'Blanket heist!':bounce?'Head hop!':'Ankle ambush!',
        bedPull?'Hey, that’s mine!':bounce?'I’m not a shelf!':krista?'My slippers!':'Hey!',kind);
      noise(p.x);h.reaction=kind;h.stun=bedPull?.2:.72;h.notice=min(h.notice,.22);
      if(panda&&!bedPull){p.lunge=.25;fx('pounce')}
      g.pawCooldown=traits.cooldown;g.shake=4;fx(bounce?'spring':'paw');burst(h.x,bounce?385:p.y-25,'#ffe576',9,.55)
    }
    function burst(x,y,color,n,power=1){
      for(let i=0;i<n;i++){
        let a=random()*PI;
        g.particles.push({x,y,vx:cos(a)*(65+random()*195)*power,vy:-(50+sin(a)*random()*354)*power,life:.37+random()*.58,
          r:1.5+random()*4.2,a,spin:random()*20-10,color:i%5===0?'#ffeed4':color})
      }
    }
    function smash(o){
      o.broken=true;g.broken++;antics.clear();
      g.chain=g.chainLeft>0?g.chain+1:1;g.chainLeft=4.5;g.topChain=max(g.topChain,g.chain);
      const air=max(0,Math.floor((300-o.base.y)/200))*15;
      award(o.value+air+min(5,g.chain-1)*10,o.x,min(floor.y-46,p.y-105),g.chain>1?'×'+g.chain:air?'High drop!':'');
      g.shake=o===duck?3:o.value>100?9:5;g.flash=.16;fx(o.sound);
      if(o===duck){
        // Like the other targets it scores once on impact, but rubber bounces.
        o.landed=g.t;
        say(krista?'Was that a duck?':'Who brought a duck?',2)
      }else{
        burst(o.x,floor.y-13,o.color,24);
        for(let j=0;j<9;j++)g.marks.push({x:o.x+(random()-.5)*100,y:floor.y+random()*10,r:2+random()*6,color:o.color,a:random()*PI});
      }
      noise(o.x);defend(min(3,night-1+Math.floor(g.broken/3)));
      if(o===duck)tip('Squeak! Now nap on the bed →',2.5);
      else if(g.broken===1&&g.defense===0)tip(human+' is coming! Fake sleep or climb.',3.6);
      g.showHelp=false;
    }
    function findTarget(){
      if(!p.on)return null;
      let a=null,cost=Infinity;
      for(let o of items)if(o.base===p.on&&!o.broken&&!o.fall){
        let d=o.x-p.x,rank=abs(d)+(d*p.dir<0?65:0);
        if(abs(d)<o.r+traits.swat&&rank<cost){cost=rank;a=o}
      }return a
    }
    function swat(){
      if(p.paw>.27){p.queued=.22;return}
      p.nap=p.napping=false;p.paw=1;p.queued=0;
      if(canSwatHuman()){annoy(h.state==='sleep'?'blanket':'ankle');return}
      const o=findTarget();if(!o){fx('paw');return}
      p.dir=sign(o.x-p.x)||p.dir;fx('paw',p.dir);
      const charge=panda&&p.run;
      if(charge){p.lunge=.26;fx('pounce');o.putty=false}
      if(o.putty){o.putty=false;fx('tap');pop(o.x,o.y-o.height-18,'Loose!','#85ffef');burst(o.x,o.y-4,'#83efd5',5,.42);return}
      let amount=o.push+(p.run?46:0)+(panda?charge?52:14:5);
      o.vx=p.dir*amount*12;o.rock=1;fx('slide');
      // Follow a nudge by a small step so several distinct taps can move a glass.
      p.reach=.17;
    }
    // Use a separate animation clock while the player is in the human's arms.
    // The clock stops for cuddles, so waiting never completes the night for you.
    const ease=u=>u*u*(3-2*u);
    const mix=(a,b,u)=>a+(b-a)*u;
    function phase(stage,duration=0){
      const a=g.capture;
      setHuman(stage);
      Object.assign(a,{stage,t:0,progress:0,duration,fromX:p.x,fromY:p.y,hx:h.x,face:h.aim});
      if(stage==='spray')h.lookUp=true;
      if(stage==='fall')p.pose='soaked';
      if(stage==='scoop'){fx('scoop');h.lookUp=false}
      if(stage==='carry'){
        a.forward=sign(bedX-h.x)||1;
        a.pivot=a.forward===h.aim?0:.26;
        a.duration=a.pivot+max(.45,abs(h.x-bedX)/585);
        p.pose='held'
      }
      if(stage==='settle'){fx('land');h.aim=p.dir=1}
      if(stage==='snuggle'){p.pose='hug';fx('cuddle')}
      if(stage==='escape'){p.pose='free';p.dir=-1;p.wriggle=0;fx('escape')}
    }
    const grabY=floor.y-183; // A counter is reachable. The floating shelves need a spray.
    function catchCat(){
      g.catches++;g.bait=false;g.chainLeft=0;g.yowl=g.tipTime=0;
      g.target=null;g.swatHuman=false;g.showHelp=false;
      Object.assign(p,{pose:'alert',vx:0,vy:0,on:null,squish:0,paw:0,queued:0,hold:0,reach:0,run:false,nap:false,napping:false,buffer:0,coyote:0,second:false,lunge:0});
      Object.assign(h,{notice:0,check:false,stun:0,talk:0,reaction:'',lookUp:p.y<grabY});
      if(g.catches===3){
        setHuman('caught');h.notice=1;g.ended='caught';fx('meow');return
      }
      let facing=sign(p.x-h.x)||h.aim;
      if(p.x<96)facing=-1;
      if(p.x>3024)facing=1;
      h.aim=facing;
      const tx=p.x-56*facing;
      g.capture={high:p.y<grabY,tx,wiggles:0,needed:g.catches===1?6:8,last:0,beat:0};
      phase('approach',max(.18,abs(h.x-tx)/595));fx('alert')
    }
    function wiggle(action){
      const a=g.capture;
      if(a.stage!=='snuggle'||(action!=='left'&&action!=='right'))return;
      const side=action==='left'?-1:1;
      if(a.last===side)return;
      a.last=side;a.beat=1;a.wiggles++;fx('wiggle',side);
      if(a.wiggles>=a.needed)phase('escape',.52)
    }
    function release(){
      g.capture=null;g.grace=3;g.escapes++;
      Object.assign(p,{x:bed.x+34,y:bed.y,on:bed,pose:'',wriggle:0,dir:-1,jumps:0,squish:.65});
      Object.assign(h,{x:bedX,goal:bedX,aim:1,lookUp:false,notice:0,check:false,snore:1.5});
      setHuman('sleep');g.pawCooldown=g.meowCooldown=0;
      tip(g.catches===2?'Last chance! Get away from the bed.':'You’re free! Make a run for it.',2.45)
    }
    function captureStep(dt){
      const a=g.capture;
      a.t+=dt;h.timer=a.t;
      a.progress=a.duration?min(1,a.t/a.duration):0;
      const u=a.progress,s=ease(u);
      switch(a.stage){
        case 'approach':
          h.phase+=dt*24;h.x=mix(a.hx,a.tx,u);
          if(u===1)phase(a.high?'spray':'scoop',a.high?.82:.54);
          break;
        case 'spray':
          if(u>.2&&!a.sprayed){a.sprayed=true;fx('spritz')}
          if(u>=.62&&p.pose!=='soaked'){p.pose='soaked';fx('soaked');burst(p.x,p.y-38,'#80eaff',18,.54)}
          if(u===1)phase('fall',Math.sqrt((492-p.y)*2/1610));
          break;
        case 'fall':
          p.y=mix(a.fromY,492,u*u);
          if(u===1)phase('scoop',.54);
          break;
        case 'scoop':
          p.y=mix(a.fromY,492,s)-12*sin(PI*u);
          if(a.high||u>.26){p.dir=h.aim;p.pose='held'}
          if(u===1)phase('carry');
          break;
        case 'carry':{
          const v=clamp((a.t-a.pivot)/(a.duration-a.pivot),0,1);
          const turn=a.pivot?ease(min(1,a.t/a.pivot)):1;
          h.x=mix(a.hx,bedX,v);
          if(v>0)h.phase+=dt*22;
          p.dir=h.aim=turn<.5?a.face:a.forward;
          p.x=h.x+56*mix(a.face,a.forward,turn);
          p.y=492+3*cos(h.phase*2)-12*sin(PI*turn);
          if(u===1)phase('settle',.74);
          break
        }
        case 'settle':
          p.x=mix(a.fromX,bedX-46,s);
          p.y=mix(a.fromY,412,s)-45*sin(PI*u);
          if(u>.58)p.pose='hug';
          if(u===1)phase('snuggle');
          break;
        case 'snuggle':
          a.beat=max(0,a.beat-dt*4);
          p.wriggle=a.last*a.beat;
          p.x=bedX-46+p.wriggle*10;p.y=412-a.beat*6;
          break;
        case 'escape':
          p.x=mix(a.fromX,bed.x+34,u);p.y=mix(a.fromY,bed.y,u)-119*sin(PI*u);
          if(u===1)release();
          break
      }
    }
    function input(action){
      if(g.ended)return;
      if(g.capture){wiggle(action);return}
      if(action==='meow'){meow();return}
      if(action==='drop'){
        p.napping=p.nap=p.second=false;p.buffer=p.reach=0;
        if(p.on&&p.on!==floor){
          p.y+=3;p.vy=105;p.on=null;p.coyote=0;p.jumps=1;fx('drop')
        }else if(!p.on)p.vy=max(p.vy,570);
        return
      }
      if(action==='nap'){
        if(p.nap||p.napping){p.nap=p.napping=false;return}
        p.napping=true;p.second=false;p.buffer=0;
        // Keep the short follow-through when a second paw tap is already queued.
        if(p.queued<=0){p.paw=p.reach=0;p.vx*=.18}
      }else if(action==='jump'){
        // A low frame rate can deliver both taps before the next physics tick.
        p.second=p.buffer>0&&!!(p.on||p.coyote);
        p.nap=p.napping=false;p.buffer=.15;p.reach=0
      }else if(action==='swat')swat();
      else if(action==='left'||action==='right')p.nap=p.napping=false;
    }
    function player(dt,dir,sprint,walk){
      p.lunge=max(0,p.lunge-dt);
      p.squish=max(0,p.squish-dt*5);p.paw=max(0,p.paw-dt*4.4);p.queued-=dt;
      if(p.queued>0&&p.paw<=.27){
        const sleepAfter=p.napping;
        swat();
        if(sleepAfter){p.napping=true;p.reach=0}
      }
      if(p.napping&&p.on&&p.queued<=0){p.nap=true;p.napping=false;p.vx=p.paw=p.purr=p.napTime=0}
      p.napTime=p.nap?p.napTime+dt:0;
      if(p.nap){p.purr-=dt;if(p.purr<=0){fx('purr');p.purr=1.24}}
      if(p.nap||p.napping)dir=0;
      p.reach=max(0,p.reach-dt);if(!dir||dir!==p.dir)p.hold=0;else p.hold+=dt;
      if(dir)p.dir=dir;
      p.run=!!dir&&!walk&&(p.hold>.48||sprint);
      let speed=dir*(walk?traits.creep:p.run?traits.sprint:traits.walk);
      if(!dir&&p.reach>0&&p.on&&p.x+p.dir*32>p.on.x&&p.x+p.dir*32<p.on.right)speed=p.dir*184;
      const acceleration=panda&&dir?2740:2300;
      p.vx+=clamp(speed-p.vx,-dt*acceleration,dt*acceleration);p.coyote=max(0,p.coyote-dt);
      // Preserve the first leap's height when a player double-taps very quickly.
      if(p.buffer>0&&!p.on&&p.jumps===1&&p.vy < -365)p.buffer=.15;
      else if(p.buffer>0&&(p.on||p.coyote>0||p.jumps<2)){
        const air=!p.on&&!p.coyote;
        if(air)burst(p.x,p.y,'#fff1d3',6,.4);
        p.vy=(air?-750:-842)*(panda?1.058:1);p.jumps=air?2:1;p.buffer=p.second?.15:0;p.coyote=0;p.second=false;p.on=null;fx('jump');
      }
      p.buffer-=dt;p.x=clamp(p.x+p.vx*dt,40,3080);
      if(p.on&&(p.x<p.on.x-5||p.x>p.on.right+5)){p.on=null;p.coyote=.11;p.jumps=1}
      if(!p.on){
        let from=p.y;p.vy+=gravity*dt;p.y+=p.vy*dt;
        if(p.vy>0){
          let landing=null;
          for(let b of surfaces)if(from<=(b.prevY??b.y)&&p.y>=b.y&&p.x>=b.x-5&&p.x<=b.right+5&&(!landing||b.y<landing.y))landing=b;
          if(g.pawCooldown<=0&&h.state!=='sleep'&&h.state!=='rise'&&abs(p.x-h.x)<51&&from<=371&&p.y>=371&&(!landing||landing.y>371)){
            p.y=371;p.vy=-925;p.jumps=1;annoy('pounce')
          }else if(landing){
            p.y=landing.y;p.vy=0;p.on=landing;p.squish=1;p.jumps=0;fx('land');
            if(landing.motion==='spring'&&abs(p.x-landing.mid)<65&&!p.napping){
              p.vy=-1220;p.jumps=1;p.on=null;p.buffer=0;fx('spring');burst(p.x,p.y,'#8affda',12,.52)
            }
          }
        }
      }else if(abs(p.vx)>30)p.phase+=dt*abs(p.vx)*.061;
      if(p.run&&abs(p.vx)>300&&p.on===bed&&abs(p.x-bedX+60)<100&&h.state==='sleep'&&!g.zoom)fleeBed();
      g.trapTimer-=dt;
      if(g.defense&&(panda||p.run)&&p.on===floor&&!p.nap&&abs(p.vx)>35&&g.trapTimer<=0&&traps.some(x=>abs(p.x-x)<49)){
        fx('alarm');pop(p.x,p.y-95,'Crinkle!','#ffd993');noise(p.x);g.trapTimer=3
      }
    }
    function machinery(dt){
      for(const a of platforms){
        if(!a.motion)continue;
        let ox=a.x;a.prevY=a.y;
        if(a.motion==='slide')a.x=a.homeX+sin(g.elapsed*1.58+a.phase)*90;
        if(a.motion==='lift')a.y=a.homeY+sin(g.elapsed*1.86+a.phase)*108;
        a.right=a.x+a.w;
        if(p.on===a){p.x+=a.x-ox;p.y=a.y}
      }
      for(const a of lasers){
        a.x=a.base.mid+sin(g.elapsed*1.45+a.phase)*141;a.cool-=dt;
        if(!p.nap&&a.cool<=0&&abs(p.x-a.x)<32&&p.y>a.y-127&&p.y<a.y+51){
          noise(p.x);h.notice=min(.82,h.notice+.32);a.cool=4;fx('alarm');tip('Alarm! Jump the beam or fake sleep.',2.2)
        }
      }
    }
    function collect(){
      for(const f of fish)if(!f.taken&&abs(f.x-p.x)<54&&abs(f.y-(p.y-36))<52){
        f.taken=true;g.caughtFish++;antics.clear();fx('collect');burst(f.x,f.y,'#ffcc49',16,.75);
        award(g.caughtFish===3?300:100,f.x,f.y-60,g.caughtFish===3?'Full set!':'Goldfish!');
        if(g.caughtFish===3)tip('All three fish! Make it to dawn.',2.6)
      }
      if(p.on&&p.y<g.peak){g.peak=p.y;if(p.y===highShelf&&!g.caughtFish)fx('lift')}
    }
    function objects(dt){
      for(const o of items){
        if(o.broken)continue;
        if(o.fall){
          o.vy+=1350*dt;o.y+=o.vy*dt;o.x=clamp(o.x+o.vx*dt,15,3105);o.a+=dt*o.spin;
          if(o.y>=floor.y-o.r*.55)smash(o);
          continue;
        }
        o.rock=max(0,o.rock-3.8*dt);
        const dx=o.vx/12*(1-Math.exp(-12*dt));
        o.vx*=Math.exp(-12*dt);
        if(abs(o.vx)<.5)o.vx=0;
        o.x+=dx;
        for(let other of items)if(other!==o&&o.base===other.base&&!other.broken&&!other.fall&&dx*(other.x-o.x)>0&&abs(other.x-o.x)<o.r+other.r-2){
          if(other.putty){
            other.putty=false;o.x=other.x-sign(dx)*(o.r+other.r);o.vx=0;
            fx('tap');pop(other.x,other.y-other.height-10,'Loose!','#85ffef');continue
          }
          other.vx=sign(dx)*max(330,abs(o.vx)*.79);o.vx*=.46;other.rock=1;
          other.x=o.x+sign(dx)*(o.r+other.r);fx('tap')
        }
        if(o.x<o.base.x+1||o.x>o.base.right-1){
          let d=o.x<o.base.x+1?-1:1;o.fall=true;o.vy=-70;o.vx=d*(95+abs(o.vx)*.16);o.spin=d*(3.9+random()*4);o.y-=o.height/2
        }
      }
    }
    function person(dt){
      h.talk=max(0,h.talk-dt);h.forgive=max(0,h.forgive-dt);h.range=(g.defense>=3?445:335)+min(night-1,5)*12+(krista?38:0);
      h.lookUp=p.y<260&&abs(p.x-h.x)<h.range+80&&h.state!=='sleep'&&h.state!=='rise';
      h.reach=(krista?790:490)+(g.defense>=3?95:0);
      if(h.stun>0){h.stun=max(0,h.stun-dt);return}
      h.timer+=dt;
      const dx=p.x-h.x,dist=abs(dx),speed=(krista?228:253)+min(105,(night-1)*18+g.broken*4+g.pranks*3);
      if(h.state==='sleep'){
        h.snore-=dt;if(h.snore<=0&&dist<650){fx('snore');h.snore=2.7}
        h.notice=max(0,h.notice-dt);return
      }
      if(h.state==='rise'){
        if(h.timer>(krista?.77:1.15)){setHuman('walk');h.aim=sign(h.goal-h.x)||1}
        return
      }
      if(h.state==='doubt'){
        if(!p.nap){
          h.notice=min(.9,h.notice+.42);h.goal=p.x;h.aim=sign(dx)||1;setHuman('walk');h.check=true
        }else if(h.timer>checkTime){
          h.check=true;h.forgive=1.35;h.notice=0;g.fooled++;if(!used('bluff')){award(25,p.x,p.y-78,'Fooled!');antics.add('bluff'+room(p.x))}if(g.bait)tricked();else fx('safe');setHuman('return');h.aim=sign(bedX-h.x)||1;
          g.tipTime=0;
        }else {h.notice=max(0,h.notice-dt*.93);return}
      }
      const near=dist<107||dx*h.aim>=0&&dist<h.range;
      const seen=near&&g.grace<=0&&h.forgive<=0&&p.y>=570-h.reach;
      if(h.notice>.35&&g.bait&&!p.nap&&seen&&h.talk<=0)say(cat+'!',1.1);
      if(seen&&p.nap&&!h.check){
        h.aim=sign(dx)||1;
        if(dist<94){setHuman('doubt');fx('tap');return}
        h.goal=p.x;if(h.state!=='walk')setHuman('walk')
      }
      if(seen&&!p.nap){
        if(h.notice===0)fx('alert');
        h.notice+=dt*(p.run&&!panda?.88:traits.attention)*(.52+min(.3,(night-1)*.07)+(p.paw>0?.94:0)+(p.run?.2:0));
        if(h.notice>=1){catchCat();return}
        if(h.notice>.18){h.goal=p.x;h.aim=sign(dx)||h.aim;if(h.state!=='walk')setHuman('walk')}
      }else{
        const before=h.notice;
        h.notice=max(0,h.notice-dt*traits.fade);
        if(!panda&&before>=.15&&h.notice<.15&&!p.nap&&g.grace<=0&&h.state!=='return'){
          fx('sneak');tip('Lost '+human+'!',1.25)
        }
      }
      if(h.state==='walk'||h.state==='return'){
        let back=h.state==='return',gap=(back?bedX:h.goal)-h.x;
        if(abs(gap)>12){
          h.aim=sign(gap);let step=dt*(back?speed*.81:speed);
          h.x+=h.aim*min(abs(gap),step);h.phase+=step*PI/(back?39:54);h.step-=dt;
          if(h.step<0&&dist<750){fx('step');h.step=.28}
        }else if(back){h.x=bedX;h.notice=0;setHuman('sleep')}
        else if(!seen||p.nap)setHuman('search');
      }else if(h.state==='search'){
        if(h.timer>.76&&!h.turned){h.aim*=-1;h.turned=true}
        if(h.timer>(krista?3.15:2.22)){tricked();setHuman('return');h.aim=sign(bedX-h.x)||1}
      }
      if(h.state!=='search')h.turned=false
    }
    function step(dt,dir=0,sprint=false,walk=false){
      if(g.ended)return;
      g.t+=dt;g.tipTime-=dt;g.chainLeft-=dt;g.flash=max(0,g.flash-dt);g.shake=max(0,g.shake-dt*38);
      g.pawCooldown=max(0,g.pawCooldown-dt);g.meowCooldown=max(0,g.meowCooldown-dt);g.yowl=max(0,g.yowl-dt);
      if(g.capture){
        objects(dt);progress();captureStep(dt)
      }else{
        g.elapsed+=dt;g.grace=max(0,g.grace-dt);
        machinery(dt);player(dt,dir,sprint,walk);collect();objects(dt);
        p.pose=p.nap?'':p.lunge>0?'lunge':!panda&&p.on&&!p.run&&abs(p.vx)>22&&!p.paw?'prowl':'';
        g.target=findTarget();person(dt);progress();
        g.swatHuman=!g.capture&&!g.ended&&canSwatHuman();
        g.paidSwat=used(h.state==='sleep'?'blanket':'ankle');g.paidMeow=used('meow')
      }
      for(let o of g.particles){
        o.vy+=dt*920;o.x+=o.vx*dt;o.y+=o.vy*dt;o.a+=o.spin*dt;o.life-=dt;
        if(o.y>575){o.y=575;o.vy=-abs(o.vy)*.44;o.vx*=.7}
      }
      for(let o of g.popups){o.life-=dt;o.y-=dt*50}
      if(g.particles.length)g.particles=g.particles.filter(o=>o.life>0);
      if(g.popups.length)g.popups=g.popups.filter(o=>o.life>0);
      const cleared=g.broken===items.length&&(!duck||g.goals);
      if(!g.ended&&!g.capture&&(g.elapsed>=g.limit||cleared))g.ended=g.broken||g.pranks||g.caughtFish?'dawn':'quiet'
    }
    return Object.assign(g,{input,step})
  }
  return {game,traps,room,rooms,clamp,bedX}
})();
