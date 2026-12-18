import { sheaOverview } from './stadium-bowl.mjs?v=0.16.0';
import { getPark } from './parks.mjs?v=0.16.0';

const point=(x,y,z)=>({x,y,z});
const shot=(eye,look,fov)=>({eye:point(...eye),look:point(...look),fov});
export const plateView=aspect=>shot([0,aspect<1?3.5:2.9,aspect<1?-7.6:-6.8],[0,1.6,16],aspect<.8?61:51);

// Coordinates here live on the camera side of the field mirror. A park can
// have an aerial, a lower bowl view and a signature detail, while the at-bat
// shot always uses the same lens and location as the current device in play.
export function parkView(id,view,aspect,time=0){
  const phone=aspect<1,pan=Math.sin(time*.045)*2.2,park=getPark(id);
  if(view==='plate')return plateView(aspect);
  if(view==='landmark'){
    switch(id){
      case 'fenway':return shot([6+pan,6,phone?26:54],[40,10,91],phone?58:43);
      case 'wrigley':return shot([12+pan,6,phone?45:75],[0,11,122],phone?54:45);
      case 'shea':return shot([-6+pan,6,phone?14:68],[-33,15,132],phone?59:44);
      case 'yankee':return shot([22+pan,8,phone?3:65],[0,20,148],phone?60:43);
      case 'oracle':return shot([0,6,62],[69,10,130],phone?62:42);
      case 'pnc':return shot([-7,9,52],[-42,13,160],phone?63:43);
      default:{
        const {x=0,y=10,z=park.maxRadius+8}=park.stadium?.board||{};
        return shot([12+pan,8,park.maxRadius*(phone ? .32 : .64)],[-x,y,z],phone?61:45);
      }
    }
  }
  if(view==='field'){
    if(phone)return shot([pan,34,-32],[0,5,43],68);
    const offset=id==='fenway'?14:id==='wrigley'?5:id==='shea'?0:10;
    return shot([offset+pan,33,-35],[offset*.46,7,49],aspect>1.6?52:61);
  }
  if(id==='shea')return sheaOverview(time,phone);
  if(phone)return shot([61+pan,93,-65],[0,2,44],63);
  return shot([56+pan,53,-48],[0,1,42],52);
}

// Only cut away once a half is over, never during a live pitch, a review,
// a baserunning decision or a transition that changes the player's input.
export function parkCamera(id,state,options,aspect,time){
  if(options.menu||!state)return parkView(id,options.tourView||'aerial',aspect,time);
  if(state.phase==='half'&&!options.replay?.active)
    return parkView(id,state.half==='top'?'field':'landmark',aspect,time);
  return null;
}
