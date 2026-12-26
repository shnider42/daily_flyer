/** Side work is derived from existing passenger receipts and actual local
 * conditions. Nothing ticks off-screen and a signed manifest never changes. */
const routes = {
  hearth:{
    'kettle':['Morrow','a packet of wage slips','The night crew collected their back pay.'],
    'morrow':['Kettle Station','a rewound motor for the platform lift','The last shuttle can take wheelchairs again.']
  },
  nacre:{
    ward:['Bastion Three','a box of washable camp beds','The family room has proper beds tonight.'],
    bastion:['Ward','a return case of calibrated pumps','The ward reopened its portable treatment bays.'],
    'bastion-yard':['Ward','a rack of decommissioned rescue harnesses','The transfer crew has harnesses in three sizes.']
  },
  crosswind:{
    'crosswind-lorn':['Orsa','a pouch of family pay allotments','The drivers’ families can draw their wages locally.'],
    'crosswind-orsa':['Third Light','a signed copy of the safe-arrivals list','Third Light took a dozen names off its missing board.'],
    'crosswind-third-light':['Lorn','a case of reflective road markers','The cistern crews marked a night route clear of the convoys.']
  }
};
const forSystem = game => game.state.missions?.filter(m=>m.dispatchKey&&m.originSystem===game.state.systemId)||[];
const unmet = {
  'Supply shortage':['reserve filters','Repair crews have consumables again.','repair'],
  'Clinic under strain':['sterile field packs','A ward can take patients again.','rest'],
  'Displaced passengers':['folding transit cots','The transit lounge is serving as a shelter.','rest'],
  'Armed inspections':['sealed transponder kits','The nearest yard can certify replacement transponders.','repair']
};
const label = benefit => benefit==='rest'?'infirmary':'hull repair';
function next(game,body){
  const s=game.state, route=routes[s.systemId]?.[body.id];
  if(!route||s.openingMission?.status==='active')return null;
  const records=forSystem(game);
  if(records.some(m=>m.status!=='completed'))return null;
  const director=game.worldDirector||s.worldDirector, ports=game.system.bodies.filter(b=>b.id!==body.id && routes[s.systemId][b.id] && game.portAccess(b).ok);
  const unclaimed=key=>!records.some(m=>m.dispatchKey===key);
  for(const dest of ports){
    const issue=director?.conditions?.[s.systemId+':'+dest.id], supply=unmet[issue?.title];
    if(!supply||!issue.eventId||issue.until<=director.time||!unclaimed(issue.eventId))continue;
    const [cargo,after,benefit]=supply;
    return {key:issue.eventId,dest,title:issue.title+' · '+dest.name,detail:issue.text+' Move '+cargo+' from '+body.name+'.',after,benefit};
  }
  // A previous traveller can recommend one follow-up carrier at each home
  // port. They must have actually reached this place in the captain's ship.
  const passenger=s.narrative?.passengerHistory?.findLast(p=>p.destination===body.name);
  const dest=ports.find(b=>b.name===route[0]),key='referral:'+s.systemId+':'+body.id;
  if(!passenger||!dest||!unclaimed(key))return null;
  return {key,dest,title:'Referred by '+passenger.name,detail:passenger.name+' remembers the ride to '+body.name+' and has a load for the return crossing. Take '+route[1]+'.',
    after:route[2],benefit:s.systemId==='nacre'?'rest':'repair'};
}
export function dispatchJobs(game,body,definitions){
  const signed=forSystem(game).find(m=>m.originBody===body.id && m.status!=='completed');
  if(signed)return [...definitions,signed];
  const offer=next(game,body);
  if(!offer)return definitions;
  const {key,dest,title,detail,after,benefit}=offer;
  const faction=dest.faction||game.currentSystem.faction, pay=game.state.narrative?.pledge===faction?163:139;
  const assignment={id:'forward:'+key+':'+body.id,type:'delivery',goal:1,reward:pay,oreCost:0,targetSystem:game.state.systemId,targetBody:dest.id,
    faction,icon:'parcel',title,dispatchKey:key,dispatchBenefit:benefit,after,
    description:detail+' Check in at '+dest.name+' for 15% off '+label(benefit)+' for 20 minutes of voyage time.'};
  return [...definitions,assignment];
}
export function dispatchBenefit(game,action){
  if(!['rest','repair'].includes(action))return null;
  const s=game.state;
  const receipt=forSystem(game).findLast(m=>m.status==='completed'&&m.targetBody===s.locationId&&m.dispatchBenefit===action&&s.stats.time-m.completedAt<1200);
  return receipt?{label:receipt.title,multiplier:.85}:null;
}
export function dispatchNote(game){
  const s=game.state;
  if(!routes[s.systemId]||s.openingMission?.status==='active')return null;
  const body=game.system?.bodies?.find(b=>b.id===s.locationId);
  if(!body)return null;
  const receipt=forSystem(game).findLast(m=>m.status==='completed'&&m.targetBody===body.id);
  const pending=next(game,body);
  if(pending)return pending.title+' · Ask at the exchange about the run to '+pending.dest.name+'.';
  if(receipt)return receipt.after+(s.stats.time-receipt.completedAt<1200?' Your '+label(receipt.dispatchBenefit)+' rate is at least 15% lower.':'');
  return null;
}
