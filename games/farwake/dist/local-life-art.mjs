/** Personal visual outcomes only. Never add a blocker to the shared layout. */
import { heaterRooms } from './local-life.mjs';

export function localProps(surface,state) {
  if (surface.id==='bastion') {
    const rooms=heaterRooms(state);
    return rooms.flatMap(room=>{
      const label=surface.decor.find(d=>d.kind==='label' && d.text===room);
      if (!label) return [];
      return [{kind:'radiator',x:Math.round(label.x)-24,y:Math.round(label.y)+10,w:24,h:24,
        mug:room==='OFF WATCH' && rooms.length===2}];
    });
  }
  if (surface.site?.crosswindSupport==='refuge' && surface.warzoneStories?.evacuation?.pets) {
    const owner=surface.entities.find(e=>e.data?.crosswindResident==='rescued-tenant'&&e.data.tenantIndex===1);
    if (owner) return [{kind:'cat',x:owner.x+22,y:owner.y-17,w:32,h:24}];
  }
  return [];
}

export function drawLocalProp(ctx,d,time) {
  const px=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(d.x+x,d.y+y,w,h);};
  if (d.kind==='radiator') {
    px(0,20,24,4,'#162534');px(3,17,3,6,'#aac0af');px(18,17,3,6,'#aac0af');
    px(1,5,22,16,'#152430');px(2,5,20,14,'#7e9997');px(3,5,18,2,'#c3cdb9');
    px(4,8,16,10,'#442a2b');
    for(const y of [9,12,15]){
      px(5,y,14,2,'#d97038');px(7,y,10,1,'#ffca69');
    }
    if (d.mug) {
      px(13,1,4,3,'#f3d3b2');px(13,2,3,1,'#37515a');
      px(8,0,6,5,'#f9e9c7');px(9,0,4,1,'#6c3b28');
      px(10,-3,1,2,'#b9ced0');px(11+Math.round(Math.sin(time*1.9)),-5,1,2,'#96abb3');
    }
    return;
  }
  // A tuxedo cat curled on Oren’s blue shirt.
  px(0,17,31,6,'#162631');px(2,11,28,10,'#477794');px(5,9,22,13,'#6a9db1');
  px(4,20,22,1,'#b8cfcd');px(28,16,4,4,'#5f8dac');
  const coat='#151e29', light='#303d47', cream='#f5ead0', up=Math.sin(time*2.2)>.4?1:0;
  px(10,7,17,11,coat);px(14,5-up,10,5,coat);px(16,6-up,7,1,light);
  px(23,9,6,7,coat);px(12,16,15,3,light);px(9,17,10,2,coat);px(8,17,4,2,cream);
  px(3,6,12,9,coat);px(4,3,2,5,coat);px(6,5,2,3,coat);px(13,3,2,6,coat);px(11,5,2,3,coat);
  px(4,6,1,2,'#ca908b');px(13,6,1,2,'#ca908b');
  px(5,10,3,1,'#99aba5');px(11,10,3,1,'#99aba5');px(7,12,5,3,cream);
  px(9,12,1,1,'#c57b72');px(12,14,4,2,cream);px(4,15,5,2,cream);
}
