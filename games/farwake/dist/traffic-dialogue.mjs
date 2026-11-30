/** Radio replies describe the contact's current situation without granting access. */
import {isPeacekeeper} from './peacekeeper.mjs';
import {solClearance} from './sol-access.mjs';
import {solCordonStatus,solCordonVesselId} from './sol-cordon.mjs';
import {solCordonReview} from './sol-conduct.mjs';

const reply=(message,radioState,restricted=false,clearance=false,status)=>({message,radioState,restricted,clearance,...(status?{status}:{})});
const destroyed=contact=>contact?.destroyed===true||Number.isFinite(contact?.hp)&&contact.hp<=0||Number.isFinite(contact?.hull)&&contact.hull<=0;

export function trafficRadioReply(game,contact,{peacekeeperPermission=null}={}){
 if(destroyed(contact))return reply('No reply. The contact is a wreck; its live channel is silent.','silent',false,false,'No live response');
 if(isPeacekeeper(contact)){
  if(peacekeeperPermission?.ok)return reply('“Service identity confirmed. Resolute operations. You may use the duty channel for fleet traffic. Keep the civilian approach clear and maintain separation. Docking is not authorized.”','service',true,true);
  if(peacekeeperPermission?.code==='military-standing')return reply('“Vessel calling Resolute: your service clearance is suspended. Withdraw from our patrol envelope. Do not approach this ship. Resolute out.”','restricted',true);
  return reply('“Unidentified civilian vessel, this is Freewake warship Resolute. This is a restricted fleet channel. Alter course, maintain separation, and clear our patrol envelope. No boarding or docking is authorized. Resolute out.”','restricted',true);
 }
 const vesselId=solCordonVesselId(game),state=contact?.supercapitalState;
 if(contact?.factionSupercapital&&contact.faction==='concord'&&game?.state?.systemId==='sol'){
  const custody=game.state.custody,visit=game.system?.solCordon?.visits?.[vesselId],review=solCordonReview(game.system,vesselId);
  if(custody?.phase==='detained'&&custody.captorId===contact.id)return reply(`“${contact.name} holding desk. Inspection is in progress. Your ship and belongings are secured. Use the liaison or service panel; transfer to Threshold follows completion.”`,'custody',true,false,'Inspection in progress');
  if(visit?.tractor?.sourceId===contact.id)return reply(`“${contact.name} control. ${visit.tractor.phase==='locking'?'Tractor acquisition is active.':'Your ship is being towed to our secure hangar.'} Comply for inspection, counterpulse, or withdraw before capture. Earth landing is not authorized.”`,'tractor',true,false,visit.tractor.phase==='locking'?'Tractor acquisition':'Tractor tow');
  if(visit?.aggressive)return reply(`“${contact.name} control. Your attack is recorded. Cease fire and withdraw from Earth. Reach Threshold for a bounded inspection before using the protected approach again.”`,'hostile',true,false,'Armed response');
  if(review.required)return reply(`“${contact.name} control. We retained the record of your attack. Your expedition evidence is unchanged, but this hull must complete inspection at Threshold before the protected approach is restored. Keep clear of Earth.”`,'review',true,false,'Inspection required');
  const permission=solClearance(game),cordon=solCordonStatus(game),screening=game.solScreeningStatus?.();
  const destroyedBatteries=game.system?.solCordon?.destroyedBatteryIds||[];
  if(screening?.phase==='processing')return reply(screening.remainingSeconds>0?`“${contact.name} control. Threshold’s inspection has ${screening.remainingSeconds} seconds remaining. Keep the ship at its berth, then collect the result from a service counter.”`:`“${contact.name} control. Threshold’s checks are complete. Collect your departure result from a service counter; the receipt has not been issued yet.”`,'departure-screen',true,permission.entry,screening.remainingSeconds>0?'Departure inspection in progress':'Departure result ready');
  if(Array.from({length:6},(_,index)=>`sol:cordon:battery:${index+2}`).every(id=>destroyedBatteries.includes(id)))return reply(`“${contact.name} control. The orbital screen is breached. Physical passage does not establish a safe route or complete an inspection. Threshold is still accepting ships for screening.”`,'breach',!permission.entry,permission.entry,'Orbital screen breached');
  if(screening||game.state.ship?.solScreening?.pending)return reply(`“${contact.name} control. This hull has a pending departure check. Bring the ship, cargo and passengers to Threshold before leaving Sol. Your existing expedition permission is unchanged.”`,'departure-screen',true,permission.entry,'Departure inspection required');
  if(cordon.active)return reply(`“${contact.name} control. ${cordon.text} Threshold remains the inspection refuge. This is not Earth landing permission.”`,cordon.phase==='warning'?'warning':'interception',true,false,'Cordon challenge');
  if(permission.landing)return reply(`“${contact.name} control. Your screened expedition and Earth landing route are recognized. Remain within the authorized route; outbound screening still applies.”`,'cleared',false,true,'Recognized expedition');
  if(permission.entry)return reply(`“${contact.name} control. Your screened expedition is recognized. Answer Threshold’s arrival hail before landing on Earth.”`,'approach-cleared',true,true,'Landing answer required');
  return reply(`“${contact.hail||'Last Accord control. Unauthorized Earth approaches are intercepted.'} Threshold remains the inspection refuge; Earth landing is not authorized.”`,'quarantine',true);
 }
 if(contact?.factionSupercapital&&state?.hostileVesselIds?.includes(vesselId))return reply(`“${contact.name} defense watch. Your hull fired on this ship. Cease fire and withdraw beyond our marked firing range.”`,'hostile',true,false,'Defensive response');
 if(contact?.hail)return reply(`“${contact.hail}”`,'routine');
 return reply('“Quiet on our route. Safe travels, captain.”','routine');
}
