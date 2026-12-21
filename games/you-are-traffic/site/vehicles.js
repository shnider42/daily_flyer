// Right-facing illustrations in street coordinates. Only cache still paintwork.
const sizes = {
  sedan:[65,33], hatch:[58,33], taxi:[67,34], police:[72,35], pickup:[76,36],
  van:[80,37], ambulance:[90,40], cab:[55,38], trailer:[110,41], bus:[124,40]
};
const cache = new Map();
const ink='#142232', tire='#101823', white='#fffbee', red='#f64431', gold='#ffb924';
const tint=(hex,v)=>'#'+hex.slice(1).match(/../g).map(x=>{
  const a=parseInt(x,16);
  return Math.round(a+(v>0?255-a:a)*v).toString(16).padStart(2,'0');
}).join('');

function paint(g) {
  function box(x,y,w,h,c,r=0) {
    g.fillStyle=c;
    if (!r) return g.fillRect(x,y,w,h);
    g.beginPath(); g.roundRect(x,y,w,h,r); g.fill();
  }
  function path(c,...p) {
    g.beginPath();
    for(let i=0;i<p.length;i+=2) g.lineTo(p[i],p[i+1]);
    g.closePath(); g.fillStyle=c; g.fill();
  }
  function grad(h,...colors) {
    const l=g.createLinearGradient(0,-h,0,h);
    colors.forEach((v,i)=>l.addColorStop(i/(colors.length-1),v));
    return l;
  }
  return {box,path,grad};
}

function body(g,k,base,w,h) {
  const {box:b,path:p,grad}=paint(g);
  const taxi=k==='taxi', cop=k==='police', amb=k==='ambulance', bus=k==='bus';
  const pickup=k==='pickup', hatch=k==='hatch', cab=k==='cab', trailer=k==='trailer';
  const color=taxi?gold:cop?'#223e64':amb||bus?'#fcf6e9':base;
  const hi=tint(color,.54), lo=tint(color,-.32), metal=grad(h,lo,hi,color,color,color,lo);
  const glass=grad(12,'#284256','#6e9ab1','#33566d','#183247'), shine='#d7f8ff99';
  const silver=grad(h,'#6c7683','#eef4f4','#adbac1','#778893');
  const f=w-1, r=-f, hood=bus?4:trailer?0:amb?12:cab?9:pickup?17:14;
  const x=f-hood, a=x-11, rear=pickup?a-16:hatch?r+6:r+14;
  const sides=fn=>{fn();g.save();g.scale(1,-1);fn();g.restore();};
  function grille(x,y,w,h) {
    b(x-1,y-1,w+2,h+2,'#a3aeb2',1);
    b(x,y,w,h,ink,1);
    for(let i=y+1.5;i<y+h;i+=2.2) b(x+1,i,w-2,.8,'#8199a3');
  }

  b(-w+.3,-h+.7,2*w,2*h,'#08142277',6);
  sides(()=>{
    for(const pos of [r+10, trailer?r+22:f-11]) {
      b(pos-5,-h,10,5,tire,1.5);
      b(pos-3,-h+.5,6,1,'#38404b');
    }
  });

  b(r-1,-h+1,2*f+2,2*h-2,ink,trailer?2:5);
  b(r,-h+2,2*f,2*h-4,metal,trailer?1:4);
  sides(()=>{
    b(r+5,-h+2,2*f-10,1,hi);
    b(r+.2,-h+5,1.5,h-4,silver);
    b(r-.3,-h+3,2.8,6,'#811c20',1);
    b(r-.3,-h+3.5,1.6,4,red,.5);
    b(r-.2,-h+7.5,1.5,1.1,'#ffdcc4',.5);
    if (!trailer) {
      b(f-1.5,-h+5,1.8,h-4,silver);
      b(f-4,-h+3,4.6,7,ink,1.8);
      b(f-3.2,-h+4,3.8,5.8,white,1.4);
      b(f-3,-h+4,2,1.8,gold);
      p(hi,x-1,-h+4,x+2,-h+7,f-5,-h+6);
      p(lo,x,-h+7,x-1,-h+8,f-5,-h+6);
      b(x-4,-h+1,3,4,ink,1);
      b(x-6,-h-.6,5,3.6,ink,1.2);
      b(x-5,-h,3,1.7,hi,.7);
    }
  });
  b(r-.5,-3,1.7,6,white,.4);
  if(trailer) {
    b(r+1,-h+3,2*f-2,2*h-6,'#f6f2e3',1);
    for(let i=r+4;i<f-1;i+=4) b(i,-h+4,1,2*h-8,'#24384a28');
    sides(()=>{
      b(r+1,-h+3,2*f-2,3,color);
      for(let i=r+2;i<f-2;i+=9) b(i,-h+1,4,1.6,red);
    });
    b(r+1,-h+2,3,2*h-4,silver);
    b(f-4,-h+2,3,2*h-4,silver);
    // Twin painted arrows on the roof
    for(const i of [-12,0]) p(color,i,-10,i+8,-10,i+16,0,i+8,10,i,10,i+8,0);
    return;
  }
  b(f-1.4,-5,2,10,ink,.8);
  b(f-.6,-1.2,1.4,2.4,'#f2e9ce',.5);

  if(bus) {
    b(r+2,-h+4,2*f-10,2*h-8,white,2);
    sides(()=>{
      b(r+3,-h+1,2*f-6,4,gold);
      b(r+6,-h+2,2*f-14,1.8,ink);
      for(let i=r+6;i<f-9;i+=10) b(i,-h+2,1,2,white);
    });
    b(f-7,-h+3,5,2*h-6,glass,2);
    b(f-3,-h+4,1,2*h-8,shine);
    grille(r+3,-12,5,24);
    for(const j of [-30,24]) {
      b(j-10,-10,20,21,'#9eaaa9',2);
      b(j-10,-11,19,20,'#e1e5de',2);
      grille(j-7,-8,13,14);
    }
    b(-4,-6,10,12,silver,2);
    b(-3,-5,8,10,'#ebeee7',1);
    b(-2,-3,6,6,glass,1);
    b(42,-7,7,14,'#d5dcd7',2);
    b(44,-5,3,10,white,1);
    return;
  }

  if(amb||k==='van'||cab) {
    const end=x-9, start=cab?-5:r+.6;
    b(start,-h+1.7,end-start,2*h-3.4,ink,2);
    b(start+1,-h+2.7,end-start-2,2*h-5.4,metal,1);
    if(cab) {
      b(r,-h+2,-r-6,2*h-4,'#3a4a54',2);
      b(r+2,-9,-r-9,18,ink,2);
      b(r+4,-6,12,12,'#7b8b91',6);
      b(r+8,-2,4,4,ink,2);
      sides(()=>b(r+2,-h+2,15,6,tire,1));
      grille(f-4,-7,4,14);
    }
    sides(()=>{
      b(end+1,-h+3,8,2,glass,.8);
      b(start+2,-h+3,end-start-4,2,amb?red:hi);
    });
    b(end+1,-h+5,7,2*h-10,ink,2);
    b(end+2,-h+6,5,2*h-12,glass,1);
    p(shine,end+2,-h+10,end+7,-h+6,end+7,-h+2,end+2,-h+6);
    if (amb) {
      g.save();
      g.translate(-16,0);
      for(let i=0;i<3;i++) {
        b(-3,-11,6,22,'#086cbb',.5);
        g.rotate(Math.PI/3);
      }
      g.restore();
      b(-17,-7,2,14,white,1);
      for (const i of [-4,0,4]) p(white,-19,i-2,-13,i,-13,i+2,-19,i);
      sides(()=>b(r+2,-h+3,5,3,red,1));
      b(end-6,-13,6,26,ink,1);
      b(end-5,-12,4,24,white,.7);
    } else if(cab) {
      for(let i=start+4;i<end-1;i+=4) b(i,-h+6,1.5,2*h-12,lo,.6);
    } else {
      for(let i=-10;i<=10;i+=5) {
        b(r+5,i,36,2,lo,1); b(r+5,i,36,1.2,hi,.6);
      }
      b(r+4,-h+5,2,2*h-10,lo);
    }
    return;
  }

  // Glasshouse with raked screens, side glass and roof pillars
  const v=h-5;
  b(rear-(pickup?3:hatch?4:7),-v-1,x-rear+(pickup?3:hatch?4:7),2*v+2,ink,4);
  const u=pickup?2:hatch?3:6;
  b(rear-u,-v,u+2,2*v,glass,2);
  b(rear-u+1,-v+2,1,2*v-4,shine);
  p(glass,a,-v+3,x-2,-v,x-1,0,x-2,v,a,v-3);
  p(shine,a,-5,x-2,-11,x-2,-7,a,-1);
  p('#d7f8ff44',a,3,x-2,-3,x-2,-1,a,5);
  b(rear-1,-v+2,a-rear+2,2*v-4,metal,2);
  b(rear,-v+3,a-rear,2*v-6,cop?white:grad(v,hi,color,color,color,lo),1.5);
  if(hatch) {
    b(a-14,-v+4,12,2*v-8,ink,2);
    b(a-13,-v+5,10,2*v-10,glass,1);
    p(shine,a-13,-1,a-3,-6,a-3,-4,a-13,2);
  } else if(!pickup) {
    b(r+3,-4,1,8,lo,.5);
    b(r+4,-2,1,4,silver,.5);
  }
  sides(()=>{
    b(rear,-v,a-rear,1.8,'#436780');
    b(rear,-v+2,a-rear,1,hi);
    p(color,a-1,-v+3,a-1,-v+1,x-1,-v-1,x,-v);
    p(color,rear,-v+3,rear+1,-v+1,rear-u,-v-1,rear-u,-v);
    b(a-10,-v-1,2,3,cop?white:ink);
    b(a-8,-v-2,4,1.1,silver);
  });
  if(pickup) {
    b(r+2,-v, rear-r-5,2*v,lo,2);
    b(r+3,-v+1,rear-r-7,2*v-2,'#23303c',1);
    for(let i=-9;i<=9;i+=3) b(r+5,i,rear-r-11,1,'#4a5b65');
    sides(()=>b(r+7,-v+1,10,4,tire,1));
  } else if(taxi) {
    sides(()=>{
      for(let i=0;i<10;i++) b(rear+i*2.4,-h+1.5+i%2*1.6,2.4,1.6,ink);
    });
    b(-7,-7,8,14,ink,1.5); b(-6,-6,6,12,white,1);
    g.save();g.translate(-3,0);g.rotate(-Math.PI/2);
    g.fillStyle=ink;g.font='bold 4px sans-serif';g.textAlign='center';g.fillText('TAXI',0,1.5,10);g.restore();
  } else if(cop) {
    b(-4,-12,6,24,ink,1);
    b(-3,-11,4,22,white,.6);
    b(r+3,-6,2,12,'#487ba1');
  }
}

function flash(g,x,h,t,brake) {
  const {box:b}=paint(g);
  for(const side of [-1,1]) {
    const active=brake || ((Math.floor(t*6)%2===0)===(side<0));
    const y=side*h;
    const c=side>0&&!brake?'#219bff':'#ff3024';
    const r=brake?9:16;
    const glow=g.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,c+'ee');glow.addColorStop(1,c+'00');
    if(active) b(x-r,y-r,r*2,r*2,glow);
    b(x-2,y-4,4,8,c,1);
    if(active) b(x-1.4,y-3,2.8,6,'#fffbdc',1);
  }
}

function human(g,color,phase,bike) {
  const {box:b,path:p}=paint(g);
  const sway=Math.sin(phase);
  const tone=parseInt(color.slice(1,3),16)%3;
  const skin=['#e9a276','#9d5943','#fbc597'][tone];
  if (bike) {
    b(-20,-2,40,4,tire,2);
    b(-18,-1,36,1,'#9daaad');
    b(-12,-1.5,24,3,'#ff9c21');
    b(9,-8,2.5,16,silverTone,1);
    b(17,-1.4,3,2.8,white,1);
    b(-20,-1.3,2.5,2.6,red,1);
  }
  for(const s of [-1,1]) {
    const leg=s*sway*(bike?3:5);
    b(leg-4,s*3-2,7,4,ink,2);
    if(bike) b(leg-2,s*6-1.8,6,3.6,ink,1.7);
    b(leg-1,s*3-2,4,4,white,2);
    const hand=bike?10:-leg;
    b(Math.min(hand,-1),s*6-2,Math.abs(hand+1)+3,4,ink,2);
    b(Math.min(hand,-1)+.5,s*6-1.5,Math.abs(hand+1)+2,3,color,1.5);
    b(hand,s*6-1.5,3,3,skin,1.5);
  }
  b(bike?-10:-6,-7,bike?14:11,14,ink,5);
  b(bike?-9:-5,-6,bike?12:9,12,color,4);
  b(bike?-6:-4,-5,2,10,tint(color,.6),1);
  const x=bike?4:1+.6*Math.cos(phase*2);
  b(x-4,-4.5,10,9,'#372932',4);
  b(x+1,-3,5,6,skin,3);
  if(bike) {
    b(x-4,-4,9,8,white,4);
    for(const y of [-2,1]) b(x-2,y,5,1.5,ink,.7);
  } else {
    b(x-4,-4,7,8,['#593736','#251a1e','#ae5d31'][tone],4);
    p('#85503d',x-3,-1,x-2,-3,x+1,-3);
  }
}
const silverTone='#bcccd0';

export function drawWalker(ctx,color,time=0) {
  human(ctx,color,time*11,false);
}

export function drawVehicle(ctx,kind,color,time=0,speed=0,braking=false) {
  if(kind==='bike') return human(ctx,color,speed>1?time*13:0,true);
  const [w,h]=sizes[kind];
  const key=kind+color;
  let sprite=cache.get(key);
  if(!sprite) {
    sprite=document.createElement('canvas');
    sprite.width=(w+4)*4; sprite.height=(h+4)*4;
    const g=sprite.getContext('2d');
    g.translate(sprite.width/2,sprite.height/2); g.scale(4,4);
    body(g,kind,color,w/2,h/2);
    if(cache.size>=96) cache.delete(cache.keys().next().value);
    cache.set(key,sprite);
  }
  ctx.drawImage(sprite,-w/2-2,-h/2-2,w+4,h+4);
  if(kind==='ambulance') flash(ctx,20,8,time,false);
  if(kind==='police') flash(ctx,-1,7,time,false);
  if(braking) flash(ctx,2-w/2,h/2-6,time,true);
}
