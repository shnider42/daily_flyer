import { buildingSupports } from './structural-damage.mjs';
const hash=n=>{const v=Math.sin(n*12.9898+78.233)*43758.5453;return v-Math.floor(v);};
const line=(ctx,x1,y1,x2,y2,color,width=1)=>{ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();};
const inBounds=(r,b)=>!b||r.x+r.w>=b.left&&r.x<=b.right&&r.y+r.h>=b.top&&r.y<=b.bottom;

/** This footprint is baked into the existing small house cutaway once when a
 * collapse commits; no full-size terrain texture is rebuilt in combat. */
export function drawCollapsedBuilding(ctx,b){
  const {x,y,w,h}=b,seed=x*.23+y*.61,wood=b.structuralDamage?.material==='timber';
  ctx.fillStyle='#625f50';ctx.fillRect(x,y,w,h);
  ctx.fillStyle='rgba(28,29,23,.38)';ctx.fillRect(x+7,y+7,w-14,h-14);
  ctx.fillStyle='#777464';ctx.fillRect(x+14,y+13,w-28,h-26);
  for(let i=0;i<64;i++){
    const px=x+8+hash(seed+i*11)*(w-20),py=y+7+hash(seed+i*13)*(h-18);
    const rw=5+hash(seed+i*5)*22,rh=3+hash(seed+i*7)*11;
    ctx.fillStyle=i%4===0?'#494c41':wood?(i%2?'#9a8867':'#74684e'):(i%2?'#a39d84':'#837d69');
    ctx.fillRect(px,py,Math.min(rw,x+w-px-2),Math.min(rh,y+h-py-2));
  }
  for(let i=0;i<7;i++){
    const px=x+16+hash(seed+i*23)*(w-50),py=y+15+hash(seed+i*29)*(h-50);
    line(ctx,px,py,Math.min(x+w-9,px+24+hash(seed+i)*50),Math.min(y+h-9,py+10+hash(seed+i+4)*30),wood?'#514936':'#4d5046',wood?5:3);
  }
  // Low broken foundations are traversable rubble, not standing wall hitboxes.
  ctx.strokeStyle='#89836b';ctx.lineWidth=3;ctx.setLineDash([14,9,6,17]);ctx.strokeRect(x+3,y+3,w-6,h-6);ctx.setLineDash([]);
}

/** Paint only small damage overlays over the cached map, under shared fog. */
export function drawStructuralDamage(ctx,world,time=0,view={},bounds,canSee=()=>true){
  let chips=view.quality==='performance'?100:220;
  for(const cell of world.destroyedCover||[]){
    if(!inBounds(cell,bounds))continue;
    ctx.fillStyle=['wood','timber','rubber'].includes(cell.material)?'#716b52':'#777264';
    ctx.fillRect(cell.x,cell.y,cell.w,cell.h);
    ctx.fillStyle='rgba(35,36,29,.24)';ctx.fillRect(cell.x+2,cell.y+2,Math.max(1,cell.w-4),Math.max(1,cell.h-4));
    const seed=cell.x+cell.y*1.7,count=Math.min(chips,9);chips-=count;
    for(let i=0;i<count;i++){
      const x=cell.x+hash(seed+i*7)*Math.max(1,cell.w-7),y=cell.y+hash(seed+i*11)*Math.max(1,cell.h-6);
      ctx.fillStyle=i%2?'#afa187':'#514e3f';ctx.fillRect(x,y,4+hash(seed+i)*5,3);
    }
  }
  for(const b of world.buildings||[]){
    if(!inBounds(b,bounds)||!b.structuralDamage)continue;
    const d=b.structuralDamage;
    if(b.collapsed){
      const age=time-(d.collapsedAt??-100);
      if(age>=0&&age<2.4&&!view.reducedMotion&&!view.menu&&!view.showMap){
        ctx.save();ctx.globalAlpha=(1-age/2.4)*.32;ctx.fillStyle='#aaa18b';
        for(let i=0;i<8;i++){
          const x=b.x+b.w/2+Math.cos(i*.7854)*(b.w*.25+age*17),y=b.y+b.h/2+Math.sin(i*.7854)*(b.h*.25+age*17);
          if(!canSee({x,y}))continue;
          ctx.beginPath();ctx.ellipse(x,y,28+age*15,18+age*10,0,0,Math.PI*2);ctx.fill();
        }
        ctx.restore();
      }
      continue;
    }
    const supports=buildingSupports(b);
    for(let i=0;i<4;i++){
      const integrity=d.integrity[i];if(integrity>=100)continue;
      const p=supports[i],signX=i===0||i===3?1:-1,signY=i<2?1:-1,severity=1-integrity/100;
      ctx.fillStyle=integrity===0?'#4a4539':'rgba(44,42,32,.26)';ctx.fillRect(p.x-7,p.y-7,14,14);
      line(ctx,p.x,p.y,p.x+signX*(12+severity*21),p.y+signY*(8+severity*9),'#454438',1.5+severity);
      line(ctx,p.x+signX*15,p.y+signY*9,p.x+signX*9,p.y+signY*(19+severity*14),'#c2b08c',1);
    }
    if(d.condition==='unstable'&&!view.menu&&!view.showMap&&
      [{x:b.x-2,y:b.y-2},{x:b.x+b.w+2,y:b.y-2},{x:b.x+b.w+2,y:b.y+b.h+2},{x:b.x-2,y:b.y+b.h+2}].some(canSee)){
      ctx.save();ctx.globalAlpha=view.reducedMotion ? .8 : .65+Math.sin(time*10)*.15;
      ctx.strokeStyle='#d99c68';ctx.lineWidth=3;ctx.setLineDash([11,7]);ctx.strokeRect(b.x-3,b.y-3,b.w+6,b.h+6);ctx.setLineDash([]);
      ctx.font='bold 12px ui-monospace, monospace';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='#201e18';ctx.fillRect(b.x+b.w/2-98,b.y+b.h/2-12,196,24);
      ctx.fillStyle='#f4cf9b';ctx.fillText('COLLAPSING — EVACUATE',b.x+b.w/2,b.y+b.h/2);ctx.restore();
    }
  }
}
