'use strict';
const View=(()=>{
  const {clamp,room,rooms,platforms,traps,bedX}=Apartment;
  const el=document.querySelector('#scene'),c=el.getContext('2d',{alpha:false}),{abs,sin,cos,min,max,PI}=Math;
  let w,h,px,sc,l,title,backdrops=[],camera=0,elev=0,floorScreen=0,previous,grain;
  const ink='#16132d',cream='#fff2ce',gold='#ffd567';
  function surface(width,height,scale){
    const cvs=document.createElement('canvas');cvs.width=Math.ceil(width*scale);cvs.height=Math.ceil(height*scale);
    const ctx=cvs.getContext('2d');ctx.scale(scale,scale);return ctx
  }
  function resize(){
    w=innerWidth;h=innerHeight;
    px=min(devicePixelRatio||1,2.5,Math.sqrt(3400000/(w*h)));
    el.width=Math.round(px*w);el.height=Math.round(px*h);c.setTransform(px,0,0,px,0,0);
    c.lineCap='round';c.lineJoin='round';
    sc=max(w/3060,min(w/478,h/(w<h?825:667)));
    l=CatArt.layout(w,h);title=null;previous=null;
    const act=document.querySelector('#actions');
    act.style.left=l.tx+'px';act.style.top=(l.tall?h*.763:l.ty+267*l.ls)+'px';
  }
  function menu(t){
    if(!title){const b=surface(w,h,px);CatArt.backdrop(b,l);title=b.canvas}
    c.drawImage(title,0,0,w,h);CatArt.cover(c,l,t)
  }
  function bake(){
    if(backdrops.length)return;
    const q=min(1.75,max(1.2,px*sc));
    for(let i=0;i<3;i++){
      let b=surface(1040,1080,q);b.translate(0,360);
      b.fillStyle='#26233f';b.fillRect(0,-360,1040,1080);
      b.save();paintRoom(b,i);b.restore();
      b.translate(-1040*i,0);platforms.filter(o=>room(o.x)===i).forEach(o=>drawPlatform(b,o));backdrops.push(b.canvas)
    }
  }
  function box(x,y,a,b,r,col){c.beginPath();c.roundRect(x,y,a,b,r);c.fillStyle=col;c.fill()}
  function oval(x,y,rx,ry,col){c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*PI);c.fillStyle=col;c.fill()}
  function text(x,y,str,size,color,outline=0){
    c.font='700 '+size+'px Nunito, sans-serif';c.textAlign='center';c.textBaseline='middle';
    if(outline){c.strokeStyle=ink;c.lineWidth=outline;c.strokeText(str,x,y)}
    c.fillStyle=color;c.fillText(str,x,y)
  }
  function label(x,y,str,color){
    const sz=clamp(16/sc,17,26);
    c.font='700 '+sz+'px Nunito, sans-serif';let a=c.measureText(str).width+sz*1.35;
    const u=clamp(x,camera+a/2+8,camera+w/sc-a/2-8);
    box(u-a/2,y-sz*1.25,a,sz*1.7,sz*.7,ink);text(u,y-sz*.34,str,sz,color);
    c.beginPath();c.moveTo(x-9,y+sz*.33);c.lineTo(x,y+sz*.93);c.lineTo(x+9,y+sz*.33);c.fillStyle=ink;c.fill()
  }
  function zzz(x,y,t){
    for(let j=0;j<3;j++){let k=(t*.56+j*.333)%1;c.globalAlpha=sin(PI*k);text(x+sin(k*4)*14,y-68*k,'Z',15+12*k,cream,5)}
    c.globalAlpha=1
  }
  function drawShine(x,y,t,col=cream){
    c.save();c.translate(x,y);let a=.75+sin(t)*.25;c.scale(a,a);
    c.fillStyle=col;c.fill(new Path2D('M0 -13 Q1 -1 9 0 Q1 1 0 13 Q-1 1 -9 0 Q-1 -1 0 -13'));c.restore()
  }
  function drawHumanLayer(g){
    const {h,p,t}=g,down=h.state==='sleep'||h.state==='rise',dir=down?1:h.aim,y=down?418:570;
    c.save();c.translate(h.x,y);c.scale(dir,1);
    if(!down){
      oval(3,0,70,9,'#100c2855');
      const beam=c.createLinearGradient(16,-172,h.range,0),r=h.notice>0?'#fc634c':'#ffe780';
      beam.addColorStop(0,r+'54');beam.addColorStop(1,r+'08');
      c.fillStyle=beam;c.beginPath();c.moveTo(31,-173);c.lineTo(h.range,-400);c.quadraticCurveTo(h.range+20,-199,h.range,0);c.lineTo(77,0);c.fill();
    }
    drawHuman(c,{time:t,state:h.state,phase:h.phase,progress:min(1,h.timer/1.02)});
    c.restore();
    if(h.state==='caught')label(h.x,289,'Kirby, NO.','#ff906f');
    else if(h.state==='sleep')zzz(h.x-175,316,t);
    else if(h.state==='rise')text(h.x-131,225,'?!',35,gold,7);
    else if(h.state!=='return')text(h.x+dir*31,315,h.notice>.01?'!':'?',40+sin(t*7)*2,h.notice>.01?'#ff8969':gold,8)
  }
  function render(g,dt,touch){
    title=null;bake();
    const {p,h:human,t}=g;
    const vw=w/sc, target=clamp(p.x-vw*.5+p.dir*min(96,vw*.11),0,3120-vw);
    const high=max(0,225-p.y)*.84;
    if(previous!==g){camera=target;elev=high;previous=g}
    camera+=(target-camera)*(1-Math.exp(-dt*6.8));elev+=(high-elev)*(1-Math.exp(-dt*9));
    const tall=w/h<.91;
    floorScreen=(touch&&tall?min(h*.70,h-165):h*(touch?.81:.859))+elev*sc;
    c.fillStyle='#18152f';c.fillRect(0,0,w,h);c.save();
    const kick=g.shake*sin(t*182);c.translate(-camera*sc+kick,floorScreen-570*sc+kick*.35);c.scale(sc,sc);
    const visible=x=>x>camera-255&&x<camera+vw+255;
    for(let i=0;i<3;i++)if(1040*i+1040>=camera&&1040*i<=camera+vw)c.drawImage(backdrops[i],1040*i,-360,1040.55,1080);
    if(g.defense>=1)for(let x of traps)if(visible(x)){
      box(x-56,562,112,15,4,'#292642');box(x-55,563,110,11,3,'#a4abd4');
      for(let i=-50;i<52;i+=19){
        c.beginPath();c.moveTo(x+i,564);c.lineTo(x+i+16,564);c.lineTo(x+i+7,574);c.fillStyle='#e1efff';c.fill()
      }
      drawShine(x+29,559,5*t)
    }
    if(g.defense>=3)for(let x of [522,1562,2602]){
      const a=c.createRadialGradient(x,350,2,x,350,435);a.addColorStop(0,'#ffed9054');a.addColorStop(1,'#ffc76600');c.fillStyle=a;c.fillRect(x-440,-90,880,880);
    }
    for(let bit of g.marks){
      if(!visible(bit.x))continue;
      c.save();c.translate(bit.x,bit.y);c.rotate(bit.a);c.fillStyle=bit.color;c.beginPath();c.moveTo(-bit.r,0);c.lineTo(bit.r,-bit.r);c.lineTo(bit.r,2);c.fill();c.restore()
    }
    if(visible(human.x+human.aim*210)||visible(human.x))drawHumanLayer(g);
    for(let o of g.items)if(!o.broken&&visible(o.x)){
      if(!o.fall)oval(o.x,o.y-1,o.r+3,4,o.putty?'#5cffe9':'#1509275c');
      c.save();c.translate(o.x,o.y);c.rotate(o.a+sin(o.rock*10)*.105*o.rock);
      if(o.fall)c.translate(0,o.height/2);drawProp(c,o.kind);c.restore();
      if(!o.fall&&o!==g.target)drawShine(o.x+o.r*.81,o.y-o.height-5,t*3+o.x,o.putty?'#85ffe9':'#ffecaa')
    }
    if(p.on)oval(p.x,p.y-1,44,6,'#150d2b70');
    if(p.run&&!p.nap&&abs(p.vx)>300){
      c.strokeStyle='#fff6cfad';c.lineWidth=3;
      for(let i=0;i<3;i++){let x=p.x-p.dir*(58+i*6+6*sin(19*t+i));c.beginPath();c.moveTo(x,p.y-43+i*14);c.lineTo(x-(14+i*8)*p.dir,p.y-43+i*14);c.stroke()}
    }
    CatArt.cat(c,p,t);
    if(p.nap)zzz(p.x+20,p.y-55,t);
    if(g.target&&!p.nap&&!g.ended){
      const a=g.target;label(a.x,a.y-max(108,a.height+43)+sin(t*3)*3,(a.putty?'Stuck · ':a.name+' · ')+'$'+a.value,gold)
    }
    for(let o of g.particles){
      c.globalAlpha=min(1,o.life*4);c.save();c.translate(o.x,o.y);c.rotate(o.a);
      c.fillStyle=o.color;c.beginPath();c.moveTo(-o.r,-o.r);c.lineTo(o.r*1.4,-o.r*.45);c.lineTo(o.r*.4,o.r);c.fill();c.restore()
    }
    for(let o of g.popups){c.globalAlpha=min(1,o.life*3);text(clamp(o.x,camera+72,camera+vw-72),o.y,o.text,clamp(22/sc,22,33),o.color,6)}
    c.globalAlpha=1;c.restore();
    const v=c.createLinearGradient(0,0,0,h);
    v.addColorStop(0,'#120e28b3');v.addColorStop(.2,'#120e2800');v.addColorStop(tall&&touch?.60:.8,'#120e2800');v.addColorStop(tall&&touch?.78:.95,tall&&touch?'#17152f':'#15112db8');v.addColorStop(1,'#15122e');
    c.fillStyle=v;c.fillRect(0,0,w,h);
    if(human.notice>0){
      let danger=c.createRadialGradient(w/2,h/2,min(w,h)*.21,w/2,h/2,max(w,h)*.63);
      danger.addColorStop(0,'#ff453500');danger.addColorStop(1,'#ff4535');
      c.globalAlpha=human.notice*.61;c.fillStyle=danger;c.fillRect(0,0,w,h);c.globalAlpha=1
    }
  }
  return {resize,menu,render}
})();
