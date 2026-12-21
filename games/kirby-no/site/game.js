'use strict';
// Simulation coordinates are independent of screen size. One unit of time is a second.
const Apartment=(()=>{
  const {abs,sign,min,max,sin,cos,PI,random}=Math;
  const floor={x:0,right:3120,y:570,kind:'floor'},bedX=2644;
  const platforms=[[55,445,394,'counter'],[480,710,265,'shelf'],[750,1000,430,'table'],
    [1120,1355,438,'cabinet'],[1380,1700,296,'shelf'],[1760,1985,416,'console'],
    [2140,2338,410,'nightstand'],[2400,2888,418,'bed'],[2840,3090,268,'shelf']].map(([x,right,y,kind])=>({x,right,y,kind}));
  const surfaces=[...platforms,floor];
  const types={
    glass:['Water glass',18,49,15,'glass','#abedff',38], mug:['Coffee mug',21,38,24,'ceramic','#fff6c5',44],
    plant:['Succulent',29,72,45,'plant','#7ac990',42],bowl:['Salad bowl',27,30,30,'ceramic','#72d9f0',45],
    vase:['Heirloom',26,72,210,'ceramic','#fff3c1',43],stereo:['Radio',35,46,95,'electronics','#ff8471',40],
    frame:['Portrait',23,57,55,'glass','#ffc884',54],lamp:['Reading lamp',28,78,85,'glass','#f5c464',52],
    laptop:['Laptop',39,55,995,'electronics','#a290da',35],fish:['Toy aquarium',31,57,110,'glass','#6aecfe',44],
    clock:['Alarm clock',24,50,40,'electronics','#eb7775',50]
  };
  const placements = [[0,114,'mug'],[0,378,'glass'],[1,530,'bowl'],[1,654,'vase'],[2,820,'plant'],[2,951,'glass'],
    [3,1173,'frame'],[3,1292,'lamp'],[4,1430,'plant'],[4,1546,'stereo'],[4,1652,'mug'],[5,1819,'laptop'],[5,1934,'glass'],
    [6,2192,'lamp'],[6,2292,'clock'],[8,2902,'fish'],[8,3032,'vase']];
  const traps=[617,1040,1510,2080,2760];
  const clamp=(v,a,b)=>max(a,min(b,v)),room=x=>clamp(Math.floor(x/1040),0,2);
  const rooms=['Kitchen','Living room','Bedroom'];
  function game(night,fx) {
    const p={x:303,y:394,dir:1,vx:0,vy:0,phase:0,on:platforms[0],squish:0,paw:0,nap:false,jumps:0,hold:0,coyote:0,run:false,
      purr:0,buffer:0,napping:false,reach:0,queued:0};
    const h={x:bedX,state:'sleep',aim:1,phase:0,timer:0,goal:bedX,step:0,check:false,notice:0,range:370,forgive:0,watch:0,snore:0};
    const items=placements.map(([id,x,kind],i)=>{
      const [name,r,height,value,sound,color,push]=types[kind],base=platforms[id];
      return {i,x,y:base.y,base,name,r,height,value,sound,color,push,kind,vx:0,vy:0,a:0,fall:false,broken:false,putty:false,rock:0};
    });
    const g={night,p,h,items,t:0,limit:90,score:0,broken:0,fooled:0,zoom:0,chain:0,topChain:0,chainLeft:0,particles:[],marks:[],popups:[],
      shake:0,flash:0,defense:0,tip:'',tipTime:0,ended:'',spent:0,showHelp:true,trapTimer:0,target:items[1],fx};
    const pop=(x,y,text,color='#ffefad',life=1.24)=>g.popups.push({x,y,text,color,life,max:life});
    const tip=(s,time=3)=>{g.tip=s;g.tipTime=time};
    function defend(n,announce=true){
      if(n<=g.defense)return;
      if(g.defense<2&&n>=2)for(let a of items)if(!a.broken&&!a.fall&&a.value>=80)a.putty=true;
      g.defense=n;
      if(announce)tip(['','Foil on the floor! Jump over it.','Museum putty! An extra swat frees it.','Night lights! The human sees farther.'][n],3.8)
    }
    defend(min(3,night-1),false);
    function setHuman(state){h.timer=0;h.state=state;h.step=0}
    function noise(x){
      h.goal=clamp(x,80,3040);h.forgive=0;
      if(h.state==='sleep'){setHuman('rise');fx('alert');h.check=false;h.aim=sign(x-h.x)||-1}
      else if(h.state!=='rise'){setHuman('walk');h.aim=sign(x-h.x)||h.aim;h.check=false}
    }
    function award(n,x,y,what=''){
      g.score+=n;pop(x,y,(what?what+'  ':'')+'+$'+n)
    }
    function fleeBed(){
      g.zoom++;award(150,p.x,p.y-95,'Zoomies!');fx('zoom');fx('meow');noise(p.x)
    }
    function burst(x,y,color,n,power=1){
      for(let i=0;i<n;i++){
        let a=random()*PI;
        g.particles.push({x,y,vx:cos(a)*(65+random()*195)*power,vy:-(50+sin(a)*random()*354)*power,life:.37+random()*.58,
          r:1.5+random()*4.2,a,spin:random()*20-10,color:i%5===0?'#ffeed4':color})
      }
    }
    function smash(o){
      o.broken=true;g.broken++;
      g.chain=g.chainLeft>0?g.chain+1:1;g.chainLeft=4.5;g.topChain=max(g.topChain,g.chain);
      award(o.value+min(5,g.chain-1)*10,o.x,floor.y-46,g.chain>1?'×'+g.chain:'');
      g.shake=o.value>100?9:5;g.flash=.16;fx(o.sound);burst(o.x,floor.y-13,o.color,24);
      for(let j=0;j<9;j++)g.marks.push({x:o.x+(random()-.5)*100,y:floor.y+random()*10,r:2+random()*6,color:o.color,a:random()*PI});
      noise(o.x);defend(min(3,night-1+Math.floor(g.broken/3)));
      if(g.broken===1&&g.defense===0)tip('Here they come! Fake sleep or get out of sight.',3.6);
      g.showHelp=false;
    }
    function findTarget(){
      if(!p.on)return null;
      let a=null,cost=Infinity;
      for(let o of items)if(o.base===p.on&&!o.broken&&!o.fall){
        let d=o.x-p.x,rank=abs(d)+(d*p.dir<0?65:0);
        if(abs(d)<o.r+89&&rank<cost){cost=rank;a=o}
      }return a
    }
    function swat(){
      if(p.paw>.27){p.queued=.22;return}
      p.nap=p.napping=false;p.paw=1;p.queued=0;
      const o=findTarget();if(!o){fx('paw');return}
      p.dir=sign(o.x-p.x)||p.dir;fx('paw',p.dir);
      if(o.putty){o.putty=false;fx('tap');pop(o.x,o.y-o.height-18,'Loose!','#85ffef');burst(o.x,o.y-4,'#83efd5',5,.42);return}
      let amount=o.push+(p.run?46:0);
      o.vx=p.dir*amount*12;o.rock=1;fx('slide');
      // Follow a nudge by a small step so several distinct taps can move a glass.
      p.reach=.17;
    }
    function input(action){
      if(g.ended)return;
      if(action==='nap'){
        if(p.nap||p.napping){p.nap=p.napping=false;return}
        p.napping=true;p.buffer=0;
        // Keep the short follow-through when a second paw tap is already queued.
        if(p.queued<=0){p.paw=p.reach=0;p.vx*=.18}
      }else if(action==='jump'){
        p.nap=p.napping=false;p.buffer=.15;p.reach=0
      }else if(action==='swat')swat();
      else if(action==='left'||action==='right')p.nap=p.napping=false;
    }
    function player(dt,dir,sprint){
      p.squish=max(0,p.squish-dt*5);p.paw=max(0,p.paw-dt*4.4);p.queued-=dt;
      if(p.queued>0&&p.paw<=.27){
        const sleepAfter=p.napping;
        swat();
        if(sleepAfter){p.napping=true;p.reach=0}
      }
      if(p.napping&&p.on&&p.queued<=0){p.nap=true;p.napping=false;p.vx=p.paw=p.purr=0}
      if(p.nap){p.purr-=dt;if(p.purr<=0){fx('purr');p.purr=1.24}}
      if(p.nap||p.napping)dir=0;
      p.reach=max(0,p.reach-dt);if(!dir||dir!==p.dir)p.hold=0;else p.hold+=dt;
      if(dir)p.dir=dir;
      p.run=!!dir&&(p.hold>.48||sprint);
      let speed=dir*(p.run?417:225);
      if(!dir&&p.reach>0&&p.on&&p.x+p.dir*32>p.on.x&&p.x+p.dir*32<p.on.right)speed=p.dir*184;
      p.vx+=clamp(speed-p.vx,-dt*2300,dt*2300);p.coyote=max(0,p.coyote-dt);
      // Preserve the first leap's height when a player double-taps very quickly.
      if(p.buffer>0&&!p.on&&p.jumps===1&&p.vy < -408)p.buffer=.15;
      else if(p.buffer>0&&(p.on||p.coyote>0||p.jumps<2)){
        const air=!p.on&&!p.coyote;
        if(air)burst(p.x,p.y,'#fff1d3',6,.4);
        p.vy=air?-750:-842;p.jumps=air?2:1;p.buffer=p.coyote=0;p.on=null;fx('jump');
      }
      p.buffer-=dt;p.x=clamp(p.x+p.vx*dt,40,3080);
      if(p.on&&(p.x<p.on.x-5||p.x>p.on.right+5)){p.on=null;p.coyote=.11;p.jumps=1}
      if(!p.on){
        let from=p.y;p.vy+=1680*dt;p.y+=p.vy*dt;
        if(p.vy>0)for(let b of surfaces)if(from<=b.y&&p.y>=b.y&&p.x>=b.x-5&&p.x<=b.right+5){
          p.y=b.y;p.vy=0;p.on=b;p.squish=1;p.jumps=0;fx('land');break
        }
      }else if(abs(p.vx)>30)p.phase+=dt*abs(p.vx)*.061;
      if(p.run&&abs(p.vx)>300&&p.on===platforms[7]&&abs(p.x-bedX+60)<100&&h.state==='sleep'&&!g.zoom)fleeBed();
      g.trapTimer-=dt;
      if(g.defense&&p.on===floor&&!p.nap&&abs(p.vx)>35&&g.trapTimer<=0&&traps.some(x=>abs(p.x-x)<49)){
        fx('alarm');pop(p.x,p.y-95,'Crinkle!','#ffd993');noise(p.x);g.trapTimer=3
      }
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
      h.timer+=dt;h.forgive=max(0,h.forgive-dt);h.range=(g.defense>=3?485:335)+min(night-1,5)*15;
      const dx=p.x-h.x,dist=abs(dx),speed=253+min(120,(night-1)*23+g.broken*4);
      if(h.state==='sleep'){
        h.snore-=dt;if(h.snore<=0&&dist<650){fx('snore');h.snore=2.7}
        h.notice=max(0,h.notice-dt);return
      }
      if(h.state==='rise'){
        if(h.timer>1.15){setHuman('walk');h.aim=sign(h.goal-h.x)||1}
        return
      }
      if(h.state==='doubt'){
        if(!p.nap){
          h.notice=min(.9,h.notice+.42);h.goal=p.x;h.aim=sign(dx)||1;setHuman('walk');h.check=true
        }else if(h.timer>1.85+min(.9,(night-1)*.16)){
          h.check=true;h.forgive=1.35;h.notice=0;g.fooled++;award(25,p.x,p.y-72,'Fooled!');fx('safe');setHuman('return');h.aim=sign(bedX-h.x)||1;
          g.tipTime=0;
        }else {h.notice=max(0,h.notice-dt*.93);return}
      }
      const near=dist<107||dx*h.aim>=0&&dist<h.range;
      const seen=near&&h.forgive<=0;
      if(seen&&p.nap&&!h.check){
        h.aim=sign(dx)||1;
        if(dist<130){setHuman('doubt');fx('tap');return}
        h.goal=p.x;if(h.state!=='walk')setHuman('walk')
      }
      if(seen&&!p.nap){
        if(h.notice===0)fx('alert');
        h.notice+=dt*(.52+min(.3,(night-1)*.07)+(p.paw>0?.94:0)+(p.run?.2:0));
        if(h.notice>=1){h.notice=1;setHuman('caught');g.ended='caught';fx('meow');return}
        if(h.notice>.18){h.goal=p.x;h.aim=sign(dx)||h.aim;if(h.state!=='walk')setHuman('walk')}
      }else h.notice=max(0,h.notice-dt*.63);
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
        if(h.timer>2.22){setHuman('return');h.aim=sign(bedX-h.x)||1}
      }
      if(h.state!=='search')h.turned=false
    }
    function step(dt,dir=0,sprint=false){
      if(g.ended)return;
      g.t+=dt;g.tipTime-=dt;g.chainLeft-=dt;g.flash=max(0,g.flash-dt);g.shake=max(0,g.shake-dt*38);
      player(dt,dir,sprint);objects(dt);g.target=findTarget();person(dt);
      for(let o of g.particles){
        o.vy+=dt*920;o.x+=o.vx*dt;o.y+=o.vy*dt;o.a+=o.spin*dt;o.life-=dt;
        if(o.y>575){o.y=575;o.vy=-abs(o.vy)*.44;o.vx*=.7}
      }
      for(let o of g.popups){o.life-=dt;o.y-=dt*50}
      if(g.particles.length)g.particles=g.particles.filter(o=>o.life>0);
      if(g.popups.length)g.popups=g.popups.filter(o=>o.life>0);
      if(!g.ended&&(g.t>=g.limit||g.broken===items.length))g.ended=g.broken||g.zoom?'dawn':'quiet'
    }
    return Object.assign(g,{input,step})
  }
  return {game,platforms,traps,room,rooms,clamp,bedX}
})();
