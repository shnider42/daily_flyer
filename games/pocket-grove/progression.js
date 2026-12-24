// Discoveries and awards belong to the garden. Training and outfits belong to one pet.
export const regions=[
 {name:'Honeywood',wild:['bunny','squirrel'],fog:0xffce8d},
 {name:'Ripple Bay',wild:['duck','otter'],fog:0x8deafe},
 {name:'Moonfen',wild:['frog','bat'],fog:0x938bc8}
];
export const wildlife={
 bunny:    {name:'Bunny',part:'Floppy ears',slot:'ears',stat:'bond',nature:1,lesson:'Shared a quiet moment with a bunny.'},
 squirrel: {name:'Squirrel',part:'Plume tail',slot:'tail',stat:'run',nature:-1,lesson:'Raced a squirrel between the trees.'},
 duck:     {name:'Duck',part:'Duck flippers',slot:'feet',stat:'swim',nature:1,lesson:'Practiced paddling with a duck.'},
 otter:    {name:'Otter',part:'Otter tail',slot:'tail',stat:'swim',nature:-1,lesson:'Learned an underwater roll from an otter.'},
 frog:     {name:'Frog',part:'Frog feet',slot:'feet',stat:'run',nature:-1,lesson:'Leapt across the marsh with a frog.'},
 bat:      {name:'Bat',part:'Bat ears',slot:'ears',stat:'bond',nature:1,lesson:'Listened to a bat sing under the moon.'}
};
export const prizes={ribbon:'Race ribbon',goggles:'Bay goggles',crown:'Gold crown'};
export const stats={run:'Run',swim:'Swim',bond:'Bond'};
export const marks={run:'Ankle plumes',swim:'Frilled fins',bond:'Sprout blossom'};
export const coats=['Amber','Sky','Lilac','Lime','Rose','Mint','Sunset','Pearl'];
export const goldTime=14;
export function shape(p){
 // The latest lesson breaks ties, even after all skills are maxed.
 const order=[p.training,p.skill,'run','swim','bond'].filter(Boolean);
 const focus=order.reduce((a,b)=>p[b]>p[a]?b:a);
 const tier=p[focus]>=70?2:p[focus]>=40?1:0;
 return {focus:tier?focus:null,tier,alignment:p.nature>=2?'Gentle':p.nature<=-2?'Bold':'Balanced'};
}
export function influence(p,amount,stat){
 p.nature=Math.min(6,Math.max(-6,p.nature+amount));
 if(stat)p.training=stat;
}
export function lesson(s,id,encounter=false){
 const p=s.pets[s.selected],friend=wildlife[id];
 if(!p.born||!Object.keys(wildlife).includes(id)||(!encounter&&(!s.friends.includes(id)||s.berries<1)))return;
 const first=!s.friends.includes(id),prior=shape(p);
 if(first)s.friends.push(id);
 if(!encounter)s.berries--;
 const gain=encounter?12:7, before=p[friend.stat];
 p[friend.stat]=Math.min(100,before+gain);
 influence(p,friend.nature,friend.stat);
 p.memory=friend.lesson;
 const after=shape(p),changed=after.tier!==prior.tier||after.focus!==prior.focus||after.alignment!==prior.alignment;
 return {first,stat:friend.stat,gain:p[friend.stat]-before,changed};
}
export function equip(s,id,toggle=true){
 const p=s.pets[s.selected];
 if(!p.born)return false;
 if(s.friends.includes(id)){
  const slot=wildlife[id].slot;
  if(toggle&&p.parts[slot]===id)delete p.parts[slot];
  else p.parts[slot]=id;
 }else if(s.prizes.includes(id))p.prize=toggle&&p.prize===id?null:id;
 else return false;
 return true;
}
export function unlock(s,id){
 if(s.prizes.includes(id))return false;
 s.prizes.push(id);return true;
}
export function finishRings(s,time){
 const p=s.pets[s.selected],gold=time<=goldTime;
 const berries=Math.min(20-s.berries,gold?4:2);
 p.ringBest=Math.min(p.ringBest||Infinity,time);
 p.swim=Math.min(100,p.swim+5);
 p.run=Math.min(100,p.run+3);
 p.memory='Finished Ring Rush in '+time.toFixed(2)+'s.';
 influence(p,-1,'swim');
 s.berries=Math.min(20,s.berries+berries);
 const won=[];
 if(unlock(s,'goggles'))won.push('goggles');
 if(gold&&unlock(s,'crown'))won.push('crown');
 return {won,berries,gold};
}
export function validOutfit(p,s){
 return Number.isInteger(p.nature)&&Math.abs(p.nature)<=6&&
  (p.training===null||Object.keys(stats).includes(p.training))&&
  (p.prize===null||s.prizes.includes(p.prize))&&
  (p.ringBest===null||Number.isFinite(p.ringBest)&&p.ringBest>0)&&
  p.parts&&typeof p.parts==='object'&&!Array.isArray(p.parts)&&
  Object.entries(p.parts).every(([slot,id])=>s.friends.includes(id)&&wildlife[id].slot===slot);
}
