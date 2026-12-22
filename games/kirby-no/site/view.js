'use strict';
const View=(()=>{
  const {clamp,room,traps,bedX}=Apartment;
  const el=document.querySelector('#scene'),c=el.getContext('2d',{alpha:false}),{abs,sin,cos,min,max,PI}=Math;
  let w,h,px,sc,normal,l,title,backdrops=[],camera=0,elev=0,floorScreen=0,previous,set=0,ceiling,depth;
  const gamepad=document.querySelector('#touch');
  let padBox=null;
  const ink='#16132d',cream='#fff2ce',gold='#ffd567';
  function surface(width,height,scale){
    const cvs=document.createElement('canvas');cvs.width=Math.ceil(width*scale);cvs.height=Math.ceil(height*scale);
    const ctx=cvs.getContext('2d');ctx.scale(scale,scale);return ctx
  }
  function resize(){
    w=innerWidth;h=innerHeight;padBox=null;
    px=min(devicePixelRatio||1,2.5,Math.sqrt(3400000/(w*h)));
    el.width=Math.round(px*w);el.height=Math.round(px*h);c.setTransform(px,0,0,px,0,0);
    c.lineCap='round';c.lineJoin='round';
    sc=normal=max(w/3060,min(w/478,h/(w<h?825:667)));
    l=CatArt.layout(w,h);title=null;previous=null;
    const act=document.querySelector('#actions');
    act.style.left=l.tx+'px';act.style.top=(l.tall?h*.763:l.ty+267*l.ls)+'px';
  }
  function menu(t,cat){
    if(!title){const b=surface(w,h,px);CatArt.backdrop(b,l);title=b.canvas}
    c.drawImage(title,0,0,w,h);CatArt.cover(c,l,t,cat)
  }
  function paint(ctx,n,r){
    if(n===1)paintRoom(ctx,r);
    else if(n<=4)paintVenue(ctx,n,r);
    else paintTower(ctx,n,r)
  }
  // Reuse the scene itself behind the stage title.
  function postcard(canvas,n){
    const a=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
    a.save();a.fillStyle=ink;a.fillRect(0,0,W,H);
    const factor=W/1040;a.scale(factor,factor);a.translate(0,n===1?-262:n===7?420:-52);
    paint(a,n,1);a.restore();
    a.save();
    const tint=a.createLinearGradient(0,0,W,0);
    tint.addColorStop(0,'#100e26eb');tint.addColorStop(.44,'#120f27b5');tint.addColorStop(1,'#15102711');
    a.fillStyle=tint;a.fillRect(0,0,W,H);
    if(n===1){a.restore();return} // The album cover carries the duck.
    a.translate(W*.779,H*.84);const item=Nights.stages[n-1].props[2];
    const zoom=H*.68/(Nights.types[item]?.[2]||72);a.scale(zoom,zoom);a.rotate(.13);
    a.fillStyle='#180d2380';a.beginPath();a.ellipse(1,0,37,6,0,0,2*PI);a.fill();
    drawProp(a,item);a.restore()
  }
  function release(){
    for(let b of backdrops){b.width=b.height=1}
    backdrops=[];set=0;previous=null
  }
  function bake(g){
    if(set===g.level)return;
    release();set=g.level;
    ceiling=g.level===1?-360:max(g.level<=4?-1730:-2250,g.highShelf-800);
    depth=(g.level===1?720:860)-ceiling;
    // Bound the three cached sets even on retina devices. Moving objects
    // are drawn directly at display resolution on top of them.
    const q=min(1.75,max(1,px*sc),Math.sqrt(11200000/(3120*depth)));
    for(let i=0;i<3;i++){
      let b=surface(1040,depth,q);b.translate(0,-ceiling);
      b.fillStyle='#26233f';b.fillRect(0,ceiling,1040,depth);
      b.save();paint(b,g.level,i);b.restore();
      if(g.level>1){b.fillStyle='#0d0d272a';b.fillRect(0,ceiling,1040,depth)}
      b.translate(-1040*i,0);
      for(const o of g.platforms)if(!o.motion&&room(o.x)===i)drawPlatform(b,o);
      backdrops.push(b.canvas)
    }
  }
  function movingParts(g,visible,within){
    for(const a of g.platforms)if(a.motion&&visible(a.mid)&&within(a.y)){
      const x=a.x+a.w/2;
      c.save();c.translate(x,a.y);c.lineWidth=4;
      if(a.motion==='lift'){
        c.strokeStyle='#b0f5fc9c';
        for(let i=0;i<8;i++){
          const u=(i*.31+g.t*.71)%1;c.beginPath();
          c.arc(83*sin(i*2.4+g.t),122-100*u,3+8*u,0,2*PI);c.stroke()
        }
        c.fillStyle='#7fe3f74c';c.fillRect(-80,0,160,22)
      }
      if(a.motion==='slide'){box(a.mid-x-166,5,332,10,5,'#15132dc4');box(a.mid-x-165,7,330,3,1,'#bbdafd87')}
      if(a.motion==='spring'){
        box(-67,-14,134,27,11,ink);box(-64,-11,128,22,9,'#62ddc7');
        for(let i=-50;i<=50;i+=20){
          c.strokeStyle='#174057';c.beginPath();c.moveTo(i-6,-1);c.lineTo(i,-7);c.lineTo(i+6,-1);c.stroke()
        }
      }
      c.restore();drawPlatform(c,a);
      if(a.motion!=='spring')text(x,a.y+11,a.motion==='lift'?'↕':'↔',23,'#e8fff3',5)
    }
    for(let a of g.lasers)if(visible(a.x)&&within(a.y)){
      const col=a.cool>0?'#ff996333':'#ff365f';
      box(a.x-9,a.y-138,18,138,8,a.cool>0?'#ff996315':'#ff365f30');box(a.x-3,a.y-138,6,138,3,col);
      if(a.cool<=0)box(a.x-1,a.y-138,2,138,1,'#ffddbf');
      box(a.x-12,a.y-144,24,12,5,ink);box(a.x-6,a.y-140,12,4,2,col)
    }
    for(const f of g.fish)if(!f.taken&&visible(f.x)&&within(f.y)){
      c.save();c.translate(f.x,f.y+5*sin(g.t*3+f.x));c.rotate(.095*sin(g.t*4));
      const halo=c.createRadialGradient(0,0,2,0,0,52);halo.addColorStop(0,'#ffdc6bd7');halo.addColorStop(1,'#ffdc6b00');oval(0,0,52,52,halo);
      const shape=new Path2D('M-15 0 Q9 -31 29 0 Q6 28 -15 4 L-31 16 Q-24 2 -31 -14Z');
      c.strokeStyle=ink;c.lineWidth=5;c.stroke(shape);c.fillStyle=gold;c.fill(shape);
      oval(14,-2,3,3,ink);c.strokeStyle='#da8422';c.lineWidth=2;c.stroke(new Path2D('M6 -9Q-3 -1 6 8 M-2 -8Q-10 0 -2 8'));
      drawShine(18,-17,g.t*4);c.restore()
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
  function duckLanding(o,t){
    const age=t-o.landed;
    const u=min(1,age/.38),v=clamp((age-.38)/.24,0,1);
    const lift=4*(45*u*(1-u)+13*v*(1-v));
    const squish=.28*max(0,1-age*11)+.13*max(0,1-Math.abs(age-.38)*13);
    c.save();c.translate(o.x,570);
    oval(0,1,27-lift*.2,5,'#1510277a');
    c.translate(0,-lift);c.scale(1+squish,1-squish);c.rotate(.42*sin(age*16)*Math.exp(-age*4));
    drawProp(c,'duck');c.restore()
  }
  function drawHumanLayer(g){
    const {h,p,t}=g,down=h.state==='sleep'||h.state==='rise',dir=down?1:h.aim,y=down?418:570;
    c.save();c.translate(h.x,y);c.scale(dir,1);
    if(!down){
      oval(3,0,70,9,'#100c2855');
      // Light the actual view above the human as well as the space ahead.
      const beam=c.createLinearGradient(-107,0,h.range,0),r=h.notice>0?'#fc634c':'#ffe780';
      beam.addColorStop(0,r+'06');beam.addColorStop(.25,r+'28');beam.addColorStop(1,r+'08');
      if(!g.grace&&!h.stun&&h.forgive<=0&&h.state!=='doubt'){
        box(-107,-h.reach,107+h.range,h.reach,26,beam);
        c.fillStyle=r+'15';c.beginPath();c.moveTo(31,-173);c.lineTo(h.range-8,-h.reach);c.lineTo(h.range-8,0);c.fill()
      }
    }
    drawHuman(c,{name:h.name,lookUp:h.lookUp,time:t,state:h.state,phase:h.phase,progress:min(1,h.timer/(h.name==='Krista'?.77:1.15)),reaction:h.reaction,stun:h.stun});
    if(h.stun>0&&h.reaction==='pounce'){
      for(let i=0;i<3;i++){
        const angle=t*10+i*PI*2/3;
        drawShine(49*cos(angle),-225+13*sin(angle),angle,'#ffdf69')
      }
    }
    c.restore();
    const speechY=down?210:267;
    const obscured=abs(p.x-h.x)<170&&p.y<395&&p.y>222||
      g.popups.some(o=>abs(o.x-h.x)<215&&abs(o.y-speechY)<55);
    if(h.state==='caught')label(h.x,289,p.cat+', NO!','#ff906f');
    else if(h.talk>0&&h.x>=camera-40&&h.x<=camera+w/sc+40&&!obscured)label(h.x,speechY,h.line,'#ffd572');
    else if(h.state==='sleep')zzz(h.x-175,316,t);
    else if(h.state==='rise')text(h.x-131,225,'?!',35,gold,7);
    else if(!obscured&&h.state!=='return')text(h.x+dir*31,315,h.notice>.01?'!':'?',40+sin(t*7)*2,h.notice>.01?'#ff8969':gold,8)
  }
  function render(g,dt,touch){
    title=null;bake(g);
    const {p,h:human,t}=g;
    const tall=w/h<.91,capture=g.capture,stage=capture?.stage;
    const close=stage==='settle'||stage==='snuggle';
    // Reserve the actual thumb zone and two lines for a hint on short screens.
    if(touch&&!padBox){
      const bounds=document.getElementById('steer').getBoundingClientRect();
      if(bounds.width)padBox=bounds
    }
    const height=touch&&tall?min(h*.685,max(.52*h,(padBox?.top||h-171)-73)):h*(touch?.81:.859);
    // Keep both ends of the water arc in frame. Follow the carrying arms
    // on the walk back, then get close enough to see the paws wriggle.
    let scale=normal;
    const resting=g.duck&&p.nap&&p.on===g.bed;
    // Show the rug and the ledge together during the bounce. Leaving the
    // ledge immediately returns the camera to the player.
    const watching=g.duck?.fall&&p.on===g.duck.base&&
      (!g.duck.broken||g.t-g.duck.landed<.8);
    if(watching)scale=min(normal,(height-h*.21)/(570-p.y+88));
    if(resting)scale=min(w/300,h/(tall?518:370));
    if(capture){
      if(close)scale=min(w/382,h/(tall?544:408));
      else if(stage==='carry'||stage==='scoop')scale=min(w/396,h/(tall?595:486));
      else if(capture.high&&stage!=='escape')scale=min(normal,(height-h*.205)/(570-p.y+118));
    }
    scale=max(w/3060,scale);
    const anchor=camera+w/(2*sc);
    sc=previous===g?scale+(sc-scale)*Math.exp(-dt*(stage==='spray'?13:8)):scale;
    const vw=w/sc,focus=close?bedX-36:capture?(p.x*.8+human.x*.2):resting?p.x:p.x+p.dir*min(96,vw*.11);
    const target=clamp(focus-vw*.5,0,3120-vw);
    const center=touch&&tall?.485:.58;
    let high=max(0,570-p.y+(h*center-height)/sc-clamp(p.vy*.066,-85,85));
    if(watching)high=0;
    if(resting)high=570-p.y+(h*(tall?.48:.6)-height)/sc;
    if(capture)high=close?217+(h*(tall?.425:.48)-height)/sc:stage==='escape'?max(0,high):0;
    if(previous!==g){camera=target;elev=high;previous=g}
    else {
      const old=anchor-vw*.5;
      camera=clamp(old+(target-old)*(1-Math.exp(-dt*(capture?12:6.8))),0,3120-vw);
      elev+=(high-elev)*(1-Math.exp(-dt*9));
    }
    floorScreen=height+elev*sc;
    // A cat on the floor in a far corner can pass under the player's thumb.
    // Fade just that bank of controls, with its touch area still active.
    if(touch&&padBox&&!capture){
      const cx=(p.x-camera)*sc,cy=floorScreen+(p.y-570)*sc;
      const limit=padBox.width+max(24,min(66,w*.072));
      gamepad.classList.toggle('nearLeft',!tall&&cx<limit&&cy>padBox.top-4);
      gamepad.classList.toggle('nearRight',!tall&&cx>w-limit&&cy>padBox.top-4)
    }
    const top=570-floorScreen/sc,bottom=top+h/sc;
    const within=y=>y>top-170&&y<bottom+210;
    c.fillStyle='#18152f';c.fillRect(0,0,w,h);c.save();
    const kick=g.shake*sin(t*182);c.translate(-camera*sc+kick,floorScreen-570*sc+kick*.35);c.scale(sc,sc);
    const visible=x=>x>camera-255&&x<camera+vw+255;
    for(let i=0;i<3;i++)if(1040*i+1040>=camera&&1040*i<=camera+vw)c.drawImage(backdrops[i],1040*i,ceiling,1040.55,depth);
    if(top<ceiling+100){
      const fade=c.createLinearGradient(0,ceiling,0,ceiling+105);
      fade.addColorStop(0,'#18152f');fade.addColorStop(1,'#18152f00');c.fillStyle=fade;c.fillRect(camera,ceiling,vw,105)
    }
    movingParts(g,visible,within);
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
    if(g.duck?.broken&&visible(g.duck.x))duckLanding(g.duck,t);
    for(let o of g.items)if(!o.broken&&visible(o.x)&&within(o.y)){
      if(!o.fall)oval(o.x,o.y-1,o.r+3,4,o.putty?'#5cffe9':'#1509275c');
      if(o===g.duck&&!o.fall&&o!==g.target)text(o.x,o.y-82+5*sin(t*4),'★',28,'#ff92cc',5);
      c.save();c.translate(o.x,o.y);c.rotate(o.a+sin(o.rock*10)*.105*o.rock);
      if(o.fall)c.translate(0,o.height/2);drawProp(c,o.kind);c.restore();
      if(!o.fall&&o!==g.target)drawShine(o.x+o.r*.81,o.y-o.height-5,t*3+o.x,o.putty?'#85ffe9':'#ffecaa')
    }
    if(capture)drawCapture(c,g);
    else {
    if(top<580&&(visible(human.x+human.aim*210)||visible(human.x)))drawHumanLayer(g);
    if(p.on)oval(p.x,p.y-1,44,6,'#150d2b70');
    if(p.run&&!p.nap&&abs(p.vx)>300){
      c.strokeStyle='#fff6cfad';c.lineWidth=3;
      for(let i=0;i<3;i++){let x=p.x-p.dir*(58+i*6+6*sin(19*t+i));c.beginPath();c.moveTo(x,p.y-43+i*14);c.lineTo(x-(14+i*8)*p.dir,p.y-43+i*14);c.stroke()}
    }
    CatArt.cat(c,p,t);
    if(p.nap)zzz(p.x+20,p.y-55,t);
    if(g.yowl>0){
      c.save();c.globalAlpha=min(1,g.yowl*3);
      for(let j=0;j<3;j++){
        const r=42+j*19+70*(1-g.yowl);
        c.lineWidth=4;c.strokeStyle='#ffefad';c.beginPath();
        c.arc(p.x,p.y-55,r,p.dir===1?-.65:PI-.65,p.dir===1?.65:PI+.65);c.stroke()
      }
      c.restore()
    }
    if(g.swatHuman&&!p.nap&&!g.ended)label(p.x,p.y-110,human.state==='sleep'?(g.paidSwat?'Tug blanket':'Tug blanket · $125'):(g.paidSwat?'Swat ankles':'Swat ankles · $90'),gold);
    else if(g.target&&!p.nap&&!g.ended&&g.yowl<=0&&!g.popups.some(o=>abs(o.x-p.x)<192&&abs(o.y-p.y+116)<55)){
      const a=g.target;label(a.x,a.y-max(108,a.height+43)+sin(t*3)*3,(a.putty?'Stuck · ':a.name+' · ')+'$'+(a.value+max(0,Math.floor((300-a.base.y)/200))*15),gold)
    }
    }
    for(let o of g.particles){
      c.globalAlpha=min(1,o.life*4);c.save();c.translate(o.x,o.y);c.rotate(o.a);
      c.fillStyle=o.color;c.beginPath();c.moveTo(-o.r,-o.r);c.lineTo(o.r*1.4,-o.r*.45);c.lineTo(o.r*.4,o.r);c.fill();c.restore()
    }
    const labels=[];
    for(let o of g.popups){
      const sz=clamp(21/sc,21,32),gap=min(vw*.49,o.text.length*sz*.29+18);
      const x=clamp(o.x,camera+gap,camera+vw-gap);
      let y=clamp(o.y,top+h*.24/sc,bottom-h*.19/sc);
      for(const q of labels)if(abs(x-q.x)<gap+q.gap&&abs(y-q.y)<sz*1.21)y=q.y+sz*1.21;
      labels.push({x,y,gap});c.globalAlpha=min(1,o.life*3);
      text(x,y,o.text,sz,o.color,6)
    }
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
  function map(el,g){
    const W=el.width,H=el.height,a=el.getContext('2d');
    const top=g.highShelf-185,fy=y=>14+(y-top)*(H-38)/(570-top),fx=x=>W*x/3120;
    a.fillStyle='#19152d';a.fillRect(0,0,W,H);
    for(let i=1;i<=2;i++){a.fillStyle='#ffffff14';a.fillRect(i*W/3,0,2,H)}
    for(let p of g.platforms){
      a.fillStyle=p.motion?'#64dddb':p.kind==='bed'?'#ffb27e':'#9687ba';
      a.fillRect(fx(p.x),fy(p.y),fx(p.w),7)
    }
    a.fillStyle='#9588b3';a.fillRect(0,H-20,W,4);
    for(let f of g.fish)if(!f.taken){
      a.fillStyle=gold;a.beginPath();a.ellipse(fx(f.x),fy(f.y)-6,11,8,0,0,2*PI);a.fill();
      a.fill(new Path2D('M'+(fx(f.x)-6)+' '+(fy(f.y)-6)+'l-13 -9v18Z'))
    }
    function mark(x,y){a.fillStyle='#ff8ae3';a.font='bold 32px sans-serif';a.fillText('★',fx(x)-14,fy(y)-4)}
    for(const o of g.items)if(!o.broken&&o.kind===g.stage.goal)mark(o.x,o.y);
    if(g.duck?.broken&&!g.goals)mark(g.bed.x+70,g.bed.y);
    const hx=fx(g.h.x),hy=fy(['sleep','snuggle','settle','escape'].includes(g.h.state)?418:570);
    a.fillStyle='#ff816a';a.beginPath();a.arc(hx,hy-13,12,0,2*PI);a.fill();
    a.translate(fx(g.p.x),fy(g.p.y)-14);
    a.fillStyle=cream;a.fill(new Path2D('M-16 0L-15 -18L-5 -11H5L15 -18L16 0Q15 14 0 14Q-15 14 -16 0'));
    a.fillStyle=ink;a.fillRect(-8,-4,4,7);a.fillRect(4,-4,4,7);a.resetTransform()
  }
  return {resize,menu,render,postcard,map,release}
})();
