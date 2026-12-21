// The capture animation lives entirely in the same world as the room.
// Only the human's local frame is mirrored. The cat keeps its own facing.
(() => {
  'use strict';
  const {PI,sin,cos,max,min} = Math, ink='#191630';
  const unit=x=>max(0,min(1,x));
  const star=new Path2D('M0 -10 L3 -3 L10 -2 L5 3 L6 10 L0 7 L-6 10 L-5 3 L-10 -2 L-3 -3Z');
  const heart=new Path2D('M0 10 C-3 8 -17 -2 -9 -8 Q-4 -12 0 -6 Q5 -12 10 -7 C15 -1 7 6 0 10Z');
  const drop=new Path2D('M0 -7 Q7 2 3 5 Q0 8 -3 5 Q-7 2 0 -7Z');
  const sprayer=new Path2D('M-7 -14 L7 -14 L9 -6 C16 -1 18 15 16 22 Q15 26 10 27 L-10 27 Q-17 26 -16 17 C-15 6 -9 4 -9 -5Z');
  function paint(c,shape,fill,stroke=ink,width=2.5){
    if(fill){c.fillStyle=fill;c.fill(shape)}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(shape)}
  }
  function sprite(c,x,y,angle,s,fn) {
    if(s<=0)return;
    c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);fn();c.restore()
  }
  function disk(c,x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,PI*2);c.fillStyle=color;c.fill()
  }
  function bottle(c,x,y,progress){
    const u=unit(progress/.19)*unit((1-progress)/.17);
    sprite(c,x,y,.11*(1-progress),u,()=>{
      paint(c,sprayer,'#aaeff9');
      paint(c,new Path2D('M-12 7 L11 3 Q18 24 10 24 H-10 Q-17 23 -12 7Z'),'#43a8eb',null);
      paint(c,new Path2D('M-7 -12 L7 -12 L7 -7 H-7Z'),'#ffc257',ink,1.6);
      paint(c,new Path2D('M-14 -14 L-13 -23 Q-8 -26 -2 -30 L-3 -36 L10 -38 L15 -26 L8 -24 L6 -14Z'),'#f58558');
      paint(c,new Path2D('M-4 -39 L-3 -33 L12 -34 L12 -41Z'),'#ffda73',ink,2);
      paint(c,new Path2D('M8 -20 Q21 -20 19 -9 L14 -9 Q14 -15 8 -14Z'),'#ffbb56',ink,2);
      disk(c,-5,12,6.4,'#ecfff5');
      disk(c,9,17,2.7,'#a0f2ff');
      paint(c,new Path2D('M-4 -3 L-9 5 M-9 9 L-10 12'),null,'#ffffff',2.8);
    })
  }
  function jet(c,x,y,targetX,targetY,progress){
    // Trace the stream from the nozzle to the actual cat, leaving the shelf
    // visible through a fan of distinct rivulets on high climbs.
    const head=unit((progress-.18)/.44),tail=unit((progress-.57)/.29);
    if(head<=tail)return;
    const length=Math.max(0,y-targetY);
    const bend=min(74,22+length*.11);
    const at=(u,side)=>[x+(targetX-x)*u+bend*4*u*(1-u)+side*31*u,y+(targetY-y)*u+side*10*u];
    for(let i=-1;i<=1;i++){
      const p=new Path2D();
      for(let j=0;j<=15;j++){
        const [a,b]=at(tail+(head-tail)*j/15,i);
        if(j===0)p.moveTo(a,b);else p.lineTo(a,b);
      }
      paint(c,p,null,'#207ab7b3',i?5:10);
      paint(c,p,null,i?'#b5f7ff':'#74d6ff',i?2:6);
      if(!i)paint(c,p,null,'#f6ffff',2);
    }
    for(let j=0;j<20;j++){
      const u=(j*.33388+progress*2.1)%1;
      if(u<head&&u>tail){
        const [x1,y1]=at(u,1.5*sin(6.77*j+1));
        disk(c,x1,y1,1.7+2.1*(j%4)/4,j%3?'#8bdcff':'#fff');
      }
    }
  }
  function wetFur(c,x,y,age,t){
    if(age<0)return;
    const r=unit(age/.4);
    if(r<1)for(let j=0;j<13;j++){
      const a=j*2*PI/13,dist=21+(48+16*(j%4))*r;
      sprite(c,x+cos(a)*dist,y+sin(a)*dist+46*r*r,a-PI/2,1.1-r,()=>{
        paint(c,drop,'#8cdeff','#3575be',1.7);disk(c,-1,2,1.5,'#fff')
      })
    }
    const fade=unit(age*11);
    for(let j=0;j<3;j++) {
      const a=t*9+j*PI*2/3;
      sprite(c,x+39*cos(a),y-48+9*sin(a),a*.65,(.86+.13*sin(a))*fade,()=>{
        paint(c,star,'#ffe278',ink,2.1);disk(c,-2,-2,1.8,'#ffffef')
      })
    }
    for(let j=0;j<5;j++) {
      const t=(j*.39+age*2.3)%1;
      sprite(c,x+cos(j*5.4)*35,y+21+t*71,.13*sin(j),.88*(1-t),()=>{
        paint(c,drop,'#72d2ff','#30447e');disk(c,-1,1,1.5,'#fff')
      })
    }
  }
  function affection(c,x,y,t,alpha,wiggle){
    if(alpha<=0)return;
    c.save();c.globalAlpha*=alpha;
    for(let i=0;i<4;i++){
      const f=(t*.66+i*.25)%1;
      const dx=(i%2?-1:1)*(22+37*f+11*sin(7*f));
      sprite(c,x+dx,y-f*100,.27*sin(t*2+i),sin(PI*f)*(.82+.26*(i%2)+.24*wiggle),()=>{
        paint(c,heart,i%2?'#ff809a':'#ffb5be','#481f4c',2.4);
        disk(c,-5,-5,1.9,'#ffefda');
      })
    }
    c.restore()
  }
  window.drawCapture=(c,g)=>{
    const {p,h,capture:q,t}=g, {stage,progress:u,beat=0,last=0}=q;
    const approach=stage==='approach',spray=stage==='spray',falling=stage==='fall';
    const settle=stage==='settle',snuggle=stage==='snuggle',free=stage==='escape';
    const dir=snuggle||settle||free?1:h.aim||1;
    const a=(p.x-h.x)*dir,b=p.y-570;
    c.save();c.translate(h.x,570);c.scale(dir,1);c.lineCap='round';c.lineJoin='round';
    const paintCat=()=>{
      c.save();c.scale(dir,1);c.translate(-h.x,-570);CatArt.cat(c,p,t);c.restore()
    };
    const paintSprayer=(x,y)=>{
      jet(c,x+3,y-40,a+11*dir*p.dir,b-39,u);
      bottle(c,x,y,u)
    };
    if(!snuggle&&!free) {
      c.save();if(settle)c.globalAlpha*=1-u;
      c.beginPath();c.ellipse(4,0,68,9,0,0,2*PI);c.fillStyle='#0c0a2666';c.fill();c.restore()
    }
    drawHuman(c,{
      name:h.name,time:t,phase:h.phase,state:approach?'walk':stage,progress:u,
      lookUp:spray||falling||(approach&&q.high)||(stage==='scoop'&&b< -130),
      scene:approach?null:{catX:a,catY:b,paintCat,paintSprayer,beat,last,high:q.high}
    });
    if(approach)paintCat();
    if(spray||falling)wetFur(c,a+10*dir*p.dir,b-43,spray?(u-.62)*.82:.31+q.t,t);
    if(settle||snuggle||free)affection(c,-68,-261,t,settle?unit((u-.4)*2.5):free?unit(1-u*5):1,beat);
    if(stage==='carry')affection(c,26,-222,t,.73,0);
    c.restore()
  }
})();
