import { casualtyWoundAnchor } from './fallen-person-art.mjs';

// Muted, small marks at normal battlefield scale. No detached-parts animation
// or camera emphasis; the injury comes from authoritative simulation state.
export function casualtyVisualKey(actor){
  const injury=actor?.injury;return injury?`${injury.region}:${+!!injury.amputated}:${+!!injury.stabilized}`:'intact';
}
export function drawCasualtyWound(ctx,actor,{bloodEffects=true,body=false}={}){
  const injury=actor?.injury;if(!injury||!actor.downed&&actor.alive!==false&&!body)return;
  if(!bloodEffects&&!injury.stabilized)return;
  const anchor=casualtyWoundAnchor(actor,{body});
  ctx.save();ctx.translate(anchor.x,anchor.y);ctx.rotate(anchor.angle);
  if(injury.stabilized){
    // The wrap remains visible when blood is disabled: it is physical aid,
    // placed across the same joint drawn by the body artwork.
    ctx.strokeStyle='#a7a18b';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-.4,-2.7);ctx.lineTo(.4,2.7);ctx.stroke();
    ctx.strokeStyle='#d3cbb3';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-.8,-2.5);ctx.lineTo(-.2,2.5);ctx.stroke();
  }else{
    ctx.fillStyle='#542c28';ctx.beginPath();ctx.ellipse(0,0,anchor.leg?1.5:anchor.width,anchor.leg?anchor.width:2.4,.12,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#382925';ctx.lineWidth=.8;ctx.stroke();
  }
  ctx.restore();
}
