import { casualtyLimbMissing } from './casualties.mjs';

// Muted, small marks at normal battlefield scale. No detached-parts animation
// or camera emphasis; the injury comes from authoritative simulation state.
export function casualtyVisualKey(actor){
  const injury=actor?.injury;return injury?`${injury.region}:${+!!injury.amputated}:${+!!injury.stabilized}`:'intact';
}
export function drawCasualtyWound(ctx,actor,{bloodEffects=true,body=false}={}){
  const injury=actor?.injury;if(!injury||!actor.downed&&actor.alive!==false&&!body)return;
  const left=casualtyLimbMissing(actor,'leftLeg'),right=casualtyLimbMissing(actor,'rightLeg');
  if(!bloodEffects&&!injury.stabilized)return;
  ctx.save();
  const x=left||right?(body?-13:-14):-2,y=left?-3.5:right?3.5:1;
  if(injury.stabilized){
    ctx.strokeStyle='#b9b299';ctx.lineWidth=2.7;ctx.beginPath();ctx.moveTo(x-1.5,y-2.5);ctx.lineTo(x+1.5,y+2.5);ctx.stroke();
  }else{
    ctx.fillStyle='#542c28';ctx.beginPath();ctx.ellipse(x,y,left||right?3.2:4,left||right?2:2.4,.2,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#382925';ctx.lineWidth=.8;ctx.stroke();
  }
  ctx.restore();
}
