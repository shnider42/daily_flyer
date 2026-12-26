import {localLifeSummary} from './local-life.mjs';
import {politicalSummary} from './politics.mjs';
import {dispatchNote} from './port-dispatch.mjs';
import {workingWatch} from './watch-history.mjs';
/** An on-demand crew and communications desk. It only displays public local state. */
const text=value=>String(value??'');
const number=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const phases=new Set(['locking','towing','detained']);
const clock=seconds=>{const value=Math.max(0,Math.ceil(number(seconds)));return value>=60?`${Math.floor(value/60)}m ${value%60}s`:`${value}s`;};

export function custodyPresentation(game){
 const status=game?.custodyStatus?.();if(!status||!phases.has(status.phase))return null;
 const detained=status.phase==='detained',title=status.title||(detained?'In custody':status.phase==='towing'?'Tractor attached':'Tractor lock');
 const countdown=Number.isFinite(status.remainingSeconds)?clock(status.remainingSeconds):'';
 const actions=(status.actions||[]).filter(action=>typeof action?.id==='string').map(action=>({id:action.id,label:text(action.label||action.id),detail:text(action.detail),enabled:action.enabled!==false,reason:text(action.reason)}));
 return{...status,title,detained,countdown,actions,identity:countdown?`${title} · ${countdown}`:title,
  compact:detained?'Find the liaison or service panel. Tap for release conditions.':status.phase==='locking'?'Boost out of range. Open tractor status for options.':'Your ship is being towed. Open tractor status for options.',
  tone:'warning'};
}

export function custodyGuidePrompt(game){
 const status=custodyPresentation(game);if(!status)return null;
 return{id:`route:custody:${status.phase}`,topicId:'custody',flow:'route',critical:true,title:status.title,
  body:status.detail||status.compact,compactBody:status.compact,controlTarget:'situationButton',highlight:false};
}

export function screeningPresentation(game){
 const status=game?.solScreeningStatus?.();if(!status?.required||game?.custodyStatus?.())return null;
 return{...status,visible:true,identity:status.title,compact:status.phase==='processing'?(status.remainingSeconds?`${clock(status.remainingSeconds)} · Keep this ship at Threshold.`:'Collect the result at a Threshold service counter.'):'Visit Threshold’s port services. Tap for inspection details.',tone:'warning'};
}

export function screeningGuidePrompt(game){
 const status=screeningPresentation(game);if(!status)return null;
 return{id:`route:sol-screening:${status.phase}`,topicId:'sol-screening',flow:'route',critical:true,title:status.title,body:status.detail,compactBody:status.compact,controlTarget:'situationButton',highlight:false};
}

/** Nearby entries are supplied by the same proximity/visibility rule as E/Use. */
export function createCrewCommsUI({getGame,getNetwork=()=>null,getAwareness=()=>null,getContacts=()=>[],dialog,invoke,acceptResult,
 openCrew,openOnline,openRecentMessages,openDuty=null,onChange=()=>{}}){
 let revision=0,pending=false,view=null,signature='';
 const element=(tag,className='',value='')=>{const node=document.createElement(tag);node.className=className;node.textContent=text(value);return node;};
 const append=(parent,tag,className,value)=>{const node=element(tag,className,value);parent.append(node);return node;};
 const context=()=>({game:getGame(),captainId:getGame()?.state?.multiplayer?.captainId,revision,kind:dialog.kind});
 const current=owner=>owner.game===getGame()&&owner.captainId===getGame()?.state?.multiplayer?.captainId&&owner.revision===revision&&dialog.opened&&owner.kind===dialog.kind;
 const publicContacts=()=>(getContacts()||[]).filter(contact=>contact?.id&&contact.available!==false&&typeof contact.open==='function').slice(0,4);
 const reports=()=>{const game=getGame(),s=game.state;
  if(!s.systemId||!s.ship)return null;
  const local=localLifeSummary(game),extra=dispatchNote(game);
  if(extra)local.push(extra);
  const [identity,...politics]=politicalSummary(game);
  return {local,identity,politics,incident:s.ship.watchIncident,watch:workingWatch(game)};
 };
 const snapshot=()=>{const status=custodyPresentation(getGame());return JSON.stringify({incident:getGame()?.state?.ship?.watchIncident?.phase,cycle:getGame()?.state?.worldDirector?.revision,screening:screeningPresentation(getGame()),custody:status&&{phase:status.phase,title:status.title,countdown:status.countdown,detail:status.detail,captorName:status.captorName,vesselName:status.vesselName,factors:status.factors,actions:status.actions},contacts:publicContacts().map(({id,label,detail})=>({id,label,detail})),crew:getGame()?.livingCrew?.map(({id,name,health,status})=>({id,name,health,status})),awareness:getAwareness(),connected:getNetwork()?.connected});};
 function begin(title,kind,eyebrow){revision++;dialog.open(title,kind,{eyebrow});const root=append(dialog.body,'div','crew-comms');view=kind;return root;}
 function message(root,heading,detail,{warning=false}={}){
  const card=append(root,'section',`comms-status${warning?' comms-warning':''}`);append(card,'strong','',heading);if(detail)append(card,'p','',detail);return card;
 }
 function row(root,{id,label,detail,action,disabled=false}){
  const button=append(root,'button','comms-row');button.type='button';button.disabled=disabled;button.dataset.dialogKey=id;
  const copy=append(button,'span','comms-row-copy');append(copy,'strong','',label);if(detail)append(copy,'small','',detail);append(button,'span','comms-arrow','›').setAttribute('aria-hidden','true');
  const owner=context();button.onclick=()=>{if(!button.disabled&&current(owner))return action();};return button;
 }
 function open(){
  const game=getGame(),network=getNetwork(),awareness=getAwareness(),status=custodyPresentation(game),contacts=publicContacts();
  const root=begin('Crew & comms','crew-comms',network?'SHARED GALAXY · LIVE COMMUNICATIONS':'SHIP COMPUTER · PEOPLE & MESSAGES');
  const info=reports();
  if(info?.incident?.phase==='warning'){
    const ship=game.state.ship.id,can=network?game.state.multiplayer?.canIsolateBypass:game.state.mode==='ship'||game.state.interior?.kind==='ship';
    message(root,'Unauthorized power reroute',info.incident.text,{warning:true});
    row(root,{id:'cut-bypass',label:'Cut the bypass',detail:can?'Isolate the weapons bus and relieve the operator.':'Alert the captain or a cleared helm officer.',disabled:pending||!can,action:async()=>{
      if(pending||getGame()?.state?.ship?.id!==ship)return;
      pending=true;const waiting=context();
      try{const result=await invoke('isolateBypass',{});if(!current(waiting))return;acceptResult(result);if(result?.ok)onChange(result);}
      finally{pending=false;if(current(waiting))open();}
    }});
  }
  if(status)row(root,{id:'custody',label:status.identity,detail:status.compact,action:openCustody});
  const screening=screeningPresentation(game);if(screening)row(root,{id:'sol-screening',label:screening.identity,detail:screening.compact,action:openScreening});
  const crew=game?.livingCrew||[],names=crew.slice(0,2).map(member=>member.name).filter(Boolean).join(', ');
  if(openDuty&&game?.crewDutyStatus?.())row(root,{id:'crew-duty',label:'Crew stations & orders',detail:'Helm, gunners, repairs, medical and security watch',action:openDuty});
  if(info)row(root,{id:'dispatches',label:'Local work & dispatches',detail:info.local[0]||info.politics[0]||info.identity,action:openReports});
  row(root,{id:'manifest',label:'Crew manifest',detail:crew.length?`${crew.length} living crewmate${crew.length===1?'':'s'}${names?' · '+names:''}${crew.length>2?' +'+(crew.length-2):''}`:'Crew, berths, health and hiring',action:openCrew});
  row(root,{id:'shared-crew',label:network?'Shared crew & boarding':'Play together',detail:network?.connected?awareness?.detail||'Captains, invitations and ship permissions':network?'Reconnecting to your galaxy':'Create or join a shared galaxy',action:openOnline});
  if(contacts.length){append(root,'h3','comms-section-title','Within reach');for(const contact of contacts)row(root,{id:'contact:'+contact.id,label:contact.label||'Open channel',detail:contact.detail,action:()=>{
   const fresh=publicContacts().find(value=>value.id===contact.id);if(fresh)return fresh.open();open();
  }});}
  row(root,{id:'recent-messages',label:'Recent messages',detail:'Read the complete notices from this visit',action:openRecentMessages});
  if(network)append(root,'p','comms-live-note','The shared galaxy keeps moving while this panel is open.');
  dialog.choices([{label:'Return to the world',action:()=>dialog.close()}]);signature=snapshot();return root;
 }
 function openReports(){
  const info=reports(),game=getGame();
  if(!info)return open();
  const root=begin('Local work & dispatches','port-dispatches',game.currentSystem?.name||'PUBLIC FREQUENCY');
  message(root,'How you’re known here',info.identity);
  if(info.local.length){
    append(root,'h3','comms-section-title','Around the system');
    for(const line of info.local)append(root,'p','comms-report',line);
  }
  append(root,'h3','comms-section-title','Public channels');
  for(const text of info.politics.length?info.politics:['No new joint relief or border notices.'])append(root,'p','comms-report',text);
  if(info.incident)message(root,'Engineering review',info.incident.text,{warning:info.incident.phase==='warning'});
  if(info.watch.length){append(root,'h3','comms-section-title','Aboard your ship');for(const line of info.watch)append(root,'p','comms-report',line);}
  if(getNetwork())append(root,'p','comms-live-note','This is a snapshot. Reopen for a fresh dispatch.');
  dialog.choices([{label:'Crew & comms',action:open},{label:'Return to the world',action:()=>dialog.close()}]);
  return root;
 }
 function openCustody(){
  const game=getGame(),status=custodyPresentation(game),root=begin(status?.detained?'Custody & release':'Tractor status','custody',status?.captorName||'CURRENT SITUATION');
  if(!status){message(root,'No active custody','Your current position and ship status are shown in the world.');dialog.choices([{label:'Crew & comms',action:open},{label:'Return to the world',action:()=>dialog.close()}]);signature=snapshot();return root;}
  message(root,status.identity,status.detail||status.compact,{warning:true});
  if(status.vesselName)append(root,'p','comms-location',`Your ship · ${status.vesselName}`);
  if(status.factors?.length){const details=append(root,'details','comms-factors');details.dataset.dialogKey='custody-factors';append(details,'summary','','What affects your position');const list=append(details,'dl','');for(const factor of status.factors){append(list,'dt','',factor.label);append(list,'dd','',factor.value);}}
  const owner=context();
  dialog.choices(status.actions.map(action=>({id:action.id,label:action.label,detail:action.enabled?action.detail:action.reason||action.detail,disabled:pending||!action.enabled,
   action:()=>act(action.id,owner,status.phase,status.captorName)})));
  if(pending)append(root,'p','comms-pending','Waiting for acknowledgement…').setAttribute('role','status');
  if(getNetwork())append(root,'p','comms-live-note','Time and ship movement continue in this shared galaxy.');
  dialog.choices([{label:status.detained?'Return to the brig':'Return to flight',action:()=>dialog.close()},{label:'Crew & comms',action:open}]);signature=snapshot();return root;
 }
 async function act(id,owner,phase,captor){
  if(pending||!current(owner))return;
  const status=custodyPresentation(getGame()),action=status?.actions.find(value=>value.id===id);
  if(!status||status.phase!==phase||status.captorName!==captor||!action?.enabled){openCustody();return;}
  pending=true;openCustody();const waiting=context();
  try{const answer=await invoke('custodyAction',{action:id});if(!current(waiting))return;acceptResult(answer);if(answer?.ok)onChange(answer);}
  finally{pending=false;if(current(waiting))openCustody();}
 }
 function openScreening(){
  const status=screeningPresentation(getGame()),root=begin('Threshold inspection','sol-screening','SHIP, CARGO & PASSENGERS');
  if(!status){message(root,'No pending inspection','This hull has no pending departure screen or cordon conduct review.');}
  else{
   message(root,status.title,status.detail,{warning:true});
   if(status.atThreshold)append(root,'p','comms-location','Stand near a port service counter to submit or collect the result.');
   const owner=context();
   dialog.choices([{id:'sol-screen',label:status.actionLabel,detail:status.enabled?'Threshold port service · no fee':status.reason,disabled:pending||!status.enabled,action:async()=>{
    if(pending||!current(owner))return;pending=true;openScreening();const waiting=context();
    try{const answer=await invoke('service',{action:'sol-screen'});if(!current(waiting))return;acceptResult(answer);if(answer?.ok)onChange(answer);}
    finally{pending=false;if(current(waiting))openScreening();}
   }}]);
  }
  dialog.choices([{label:'Return to the world',action:()=>dialog.close()},{label:'Crew & comms',action:open}]);signature=snapshot();return root;
 }
 function refresh(){
  if(pending||!dialog.opened||dialog.kind!==view||!['crew-comms','custody','sol-screening'].includes(view))return false;
  const next=snapshot();if(next===signature)return false;
  if(view==='custody')openCustody();else if(view==='sol-screening')openScreening();else open();return true;
 }
 return{open,openCustody,openScreening,refresh};
}
