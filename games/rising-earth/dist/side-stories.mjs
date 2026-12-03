/** Optional world activities. This module never advances the main campaign. */
const freezeRows = rows => Object.freeze(rows.map(row => Object.freeze(row)));
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const boundedRank = (value, max) => Number.isFinite(Number(value)) ? Math.max(0, Math.min(max, Math.floor(Number(value)))) : 0;

export const SIDE_OBJECTS = freezeRows([
  {id:'radar-coil',jobId:'bulma-radar',world:'earth',kind:'component',x:58,z:38,name:'Signal coil',description:'A survey probe left this coil beside the outpost trail.'},
  {id:'radar-lens',jobId:'bulma-radar',world:'earth',kind:'component',x:69,z:47,name:'Focusing lens',description:'The radar needs a clean lens to separate a Dragon Ball from background energy.'},
  {id:'radar-cell',jobId:'bulma-radar',world:'earth',kind:'component',x:92,z:39,name:'Power cell',description:'An intact capsule power cell, dropped during the field test.'},
  {id:'earth-scan-coast',jobId:'bulma-calibration',world:'earth',kind:'scan',x:16,z:78,name:'Coastal reading',description:'Record the clear signal where the coast opens toward the sea.'},
  {id:'earth-scan-forest',jobId:'bulma-calibration',world:'earth',kind:'scan',x:-48,z:21,name:'Foothill reading',description:'Measure interference beneath the Paozu canopy.'},
  {id:'earth-scan-valley',jobId:'bulma-calibration',world:'earth',kind:'scan',x:5,z:-20,name:'Valley reading',description:'Compare a third signal at the inland trail junction.'},
  {id:'precision-east',jobId:'krillin-precision',world:'earth',kind:'precision',x:32,z:57,name:'Near precision frame',description:'Send a Destructo Disc through the glowing center. The frame can be used again.'},
  {id:'precision-west',jobId:'krillin-precision',world:'earth',kind:'precision',x:40,z:57,name:'Far precision frame',description:'Line up a second distinct frame with the Destructo Disc.'},
  {id:'roshi-coast',jobId:'roshi-conditioning',world:'earth',kind:'checkpoint',x:4,z:70,name:'Coastal balance post',description:'Check your footing where the sand meets the coastal path.'},
  {id:'roshi-dunes',jobId:'roshi-conditioning',world:'earth',kind:'checkpoint',x:32,z:69,name:'Dune endurance post',description:'A wider loop builds the stamina that a short sprint cannot.'},
  {id:'roshi-foothills',jobId:'roshi-conditioning',world:'earth',kind:'checkpoint',x:-24,z:25,name:'Foothill breathing post',description:'Settle your breathing before returning to Kame House.'},
  {id:'namek-supply-1',jobId:'dende-supplies',world:'namek',kind:'supply',x:14,z:42,name:'Village medicine capsule',description:'Recover the supplies carried from the first shelter.'},
  {id:'namek-supply-2',jobId:'dende-supplies',world:'namek',kind:'supply',x:-16,z:30,name:'Water purifier capsule',description:'A portable purifier will keep the hidden families supplied.'},
  {id:'namek-supply-3',jobId:'dende-supplies',world:'namek',kind:'supply',x:18,z:2,name:'Emergency ration capsule',description:'Bring the last supply capsule back before the villagers move.'},
  {id:'namek-scan-reeds',jobId:'bulma-namek-survey',world:'namek',kind:'scan',x:-44,z:37,name:'Reedbed reading',description:'Separate the living reeds from the signal beneath them.'},
  {id:'namek-scan-sanctuary',jobId:'bulma-namek-survey',world:'namek',kind:'scan',x:17,z:-58,name:'Sanctuary reading',description:'Record the energy around the Elder’s settlement.'},
  {id:'namek-scan-crater',jobId:'bulma-namek-survey',world:'namek',kind:'scan',x:66,z:-66,name:'Eastern plateau reading',description:'Take a final reading on the plateau overlooking the eastern impact site.'},
]);

export const SIDE_JOBS = freezeRows([
  {
    id:'bulma-radar',title:'A signal worth finding',npc:'bulma',world:'earth',x:75,z:35,
    description:'Help Bulma rebuild a damaged Dragon Radar from three components scattered around the Capsule outpost.',
    objective:'Recover the signal coil, focusing lens, and power cell. Return them to Bulma.',
    requirement:'Available at the Capsule outpost.',
    intro:'My Dragon Radar survived the landing. The field test was another story. Bring me the coil, lens, and power cell from the nearby probes, and I can put it back together.',
    progressLine:'Three components, all near the outpost. Anything you already recovered is still useful; you do not need to find it twice.',
    readyLine:'That is the full set. Give me a moment to reconnect the coil. There: a clean Dragon Ball signal. Keep the radar with you.',
    completeLine:'The radar is yours. Its range is limited for now, so use it while you explore. I have a calibration job when you are ready.',
    rewardLabel:'Dragon Radar · 40 XP · 90 Zeny',reward:Object.freeze({xp:40,zeny:90,unlock:'radar'}),
  },
  {
    id:'bulma-calibration',title:'Three points make a map',npc:'bulma',world:'earth',x:75,z:35,
    description:'Give the repaired radar three different reference readings: coast, forest, and inland valley.',
    objective:'Use the radar at all three survey stations, then return to Bulma.',
    requirement:'Finish A signal worth finding.',
    intro:'A strong signal is not the same as an accurate one. Take a reading at the coast, one beneath the forest canopy, and one at the valley junction. Then I can tune the radar and open the workshop.',
    progressLine:'Each survey station measures a different kind of interference. Repeating one reading will not replace the other two.',
    readyLine:'Those readings agree. Good fieldwork! The workshop is ready: radar improvements, tougher capsules, and a steadier ki regulator.',
    completeLine:'The workshop is open. Pick the upgrade that fits how you train; every design has a limit, so your own skill still matters.',
    rewardLabel:'Capsule Workshop · 65 XP · 110 Zeny',reward:Object.freeze({xp:65,zeny:110,unlock:'workshop'}),
  },
  {
    id:'krillin-precision',title:'A smaller opening',npc:'krillin',world:'earth',x:20,z:44,
    description:'Practice deliberate Destructo Disc throws through two reusable training frames near Kame House.',
    objective:'Hit both precision frames with the Destructo Disc, then report to Krillin.',
    requirement:'Learn Destructo Disc from Krillin after Roshi’s ki lesson.',
    intro:'Anyone can throw energy at a big target. These frames ask for a clear angle and a steady release. Send a disc through each center. They are reusable, so take your time.',
    progressLine:'Two distinct frames, two clean disc hits. A normal blast does not count. Find your angle before starting the throw.',
    readyLine:'Both centers. That is the idea: make the opening count instead of wasting everything around it. Keep that control when something is trying to hit back.',
    completeLine:'You can keep using the frames. Try changing your distance or angle; the technique is only as good as the opening you choose.',
    rewardLabel:'65 XP · 110 Zeny · 1 training point',reward:Object.freeze({xp:65,zeny:110,skillPoints:1}),
  },
  {
    id:'roshi-conditioning',title:'The long way home',npc:'roshi',world:'earth',x:0,z:42,
    description:'Follow Roshi’s three-post conditioning loop and complete one Body, Ki, or Spirit training drill.',
    objective:'Visit all three conditioning posts and finish one training drill. Return to Roshi.',
    requirement:'Available at Kame House.',
    intro:'Strength has to last longer than one punch. Visit the coast, dune, and foothill posts, then complete a training drill. If you have already done a drill, I have not forgotten it.',
    progressLine:'Three posts and one drill from the Training menu. Explore at your own pace. This lesson is about building a habit, not racing a clock.',
    readyLine:'A full loop, with training to finish. Good. Now eat something, rest, and remember that ordinary effort is what holds the impressive parts together.',
    completeLine:'That route is still there whenever you need to clear your head. Keep training properly, even when the sky starts to look more interesting.',
    rewardLabel:'60 XP · 90 Zeny · 1 Senzu bean',reward:Object.freeze({xp:60,zeny:90,senzu:1}),
  },
  {
    id:'dende-supplies',title:'What the village needs',npc:'dende',world:'namek',x:5,z:50,
    description:'Recover three supply capsules so the village can care for the people sheltering beyond the roads.',
    objective:'Recover the medicine, purifier, and ration capsules. Return to Dende.',
    requirement:'Reach Namek through the main journey.',
    intro:'We moved the families when the scouts came, but some supplies were left along the paths. Medicine, a purifier, and food would help more than another fight right now.',
    progressLine:'The three capsules are south of the occupied roads. If you find them before coming back to me, keep them safe; they will still count.',
    readyLine:'You brought all of them. The families can stay together now. Please take these beans; helping someone else should not mean forgetting to look after yourself.',
    completeLine:'The shelters have what they need. Bulma has been asking about unusual energy readings around the islands. Perhaps you can help her understand them.',
    rewardLabel:'80 XP · 130 Zeny · 2 Senzu beans',reward:Object.freeze({xp:80,zeny:130,senzu:2}),
  },
  {
    id:'bulma-namek-survey',title:'Under three suns',npc:'bulma',world:'namek',x:0,z:65,
    description:'Help Bulma adapt the Dragon Radar to Namek after the village supplies are safe.',
    objective:'Scan the reedbeds, sanctuary, and eastern plateau, then return to Bulma.',
    requirement:'Own the Dragon Radar and finish What the village needs.',
    intro:'Earth calibration only gets us so far under this sky. With the village supplies sorted, take readings at the reedbeds, sanctuary, and eastern plateau. Let us find out what this planet is doing to the signal.',
    progressLine:'Three distinct Namek readings. Keep the radar steady at each station, and do not let the eastern scouts decide where you stand.',
    readyLine:'There it is: the same signal under a completely different pattern of interference. Your survey gives us a proper reference for this world. Nicely done.',
    completeLine:'The Namek survey is complete. Keep the radar handy, and remember that collecting useful information can change a journey as much as collecting power.',
    rewardLabel:'90 XP · 170 Zeny · 1 training point',reward:Object.freeze({xp:90,zeny:170,skillPoints:1}),
  },
]);

export const WORKSHOP_UPGRADES = freezeRows([
  {id:'vitality',name:'Vitality capsule',description:'+18 maximum health per rank.',maxRank:3,costs:Object.freeze([110,180,270]),effects:Object.freeze({maxHp:18})},
  {id:'reservoir',name:'Ki reservoir',description:'+12 maximum ki per rank.',maxRank:3,costs:Object.freeze([110,180,270]),effects:Object.freeze({maxKi:12})},
  {id:'radar',name:'Radar amplifier',description:'+40 meters of radar range per rank. Rank 1 adds direction; rank 2 refines the readout.',maxRank:2,costs:Object.freeze([90,170]),effects:Object.freeze({radarRange:40,radarPrecision:1})},
  {id:'regulator',name:'Ki regulator',description:'+0.4 ki recovered per second and +2 charge speed per rank.',maxRank:2,costs:Object.freeze([140,230]),effects:Object.freeze({kiRegen:.4,chargeRate:2})},
]);

const JOB_IDS = new Set(SIDE_JOBS.map(job => job.id));
const OBJECT_BY_ID = new Map(SIDE_OBJECTS.map(item => [item.id,item]));
const kinds = {
  collected:new Set(SIDE_OBJECTS.filter(item => ['component','supply'].includes(item.kind)).map(item => item.id)),
  scanned:new Set(SIDE_OBJECTS.filter(item => item.kind==='scan').map(item => item.id)),
  precision:new Set(SIDE_OBJECTS.filter(item => item.kind==='precision').map(item => item.id)),
  checkpoints:new Set(SIDE_OBJECTS.filter(item => item.kind==='checkpoint').map(item => item.id)),
};
const cleanIds = (input, allowed) => [...new Set(Array.isArray(input) ? input.filter(id => typeof id==='string'&&allowed.has(id)) : [])];
const bucketFor = kind => kind==='scan'?'scanned':kind==='precision'?'precision':kind==='checkpoint'?'checkpoints':'collected';
const canonicalNpc = id => {
  const clean=String(id||'').toLowerCase().replace(/[-_ ]/g,'');
  return ['capsule','namekcapsule','capsuleresearcher'].includes(clean)?'bulma':clean==='masterroshi'?'roshi':clean;
};

export function normalizeSideStories(input) {
  const raw=object(input),completed=cleanIds(raw.completed,JOB_IDS);
  const accepted=[...new Set([...cleanIds(raw.accepted,JOB_IDS),...completed])];
  const side={version:1,accepted,completed,collected:cleanIds(raw.collected,kinds.collected),scanned:cleanIds(raw.scanned,kinds.scanned),precision:cleanIds(raw.precision,kinds.precision),checkpoints:cleanIds(raw.checkpoints,kinds.checkpoints),upgrades:{},tracked:accepted.includes(raw.tracked)&&!completed.includes(raw.tracked)?raw.tracked:null,radarUnlocked:completed.includes('bulma-radar'),workshopUnlocked:completed.includes('bulma-calibration')};
  // A damaged or hand-edited old save cannot introduce hidden free upgrades.
  for(const upgrade of WORKSHOP_UPGRADES)side.upgrades[upgrade.id]=side.workshopUnlocked?boundedRank(object(raw.upgrades)[upgrade.id],upgrade.maxRank):0;
  return side;
}

export function getSideStoryUnlocks(state) {
  const side=normalizeSideStories(state?.sideStories);
  return {radarUnlocked:side.radarUnlocked,workshopUnlocked:side.workshopUnlocked,namekSurveyComplete:side.completed.includes('bulma-namek-survey')};
}

function available(state,side,id) {
  if(id==='bulma-calibration')return side.radarUnlocked;
  if(id==='krillin-precision')return state?.unlocks?.disc===true;
  if(id==='dende-supplies')return state?.unlocks?.namek===true;
  if(id==='bulma-namek-survey')return side.radarUnlocked&&side.completed.includes('dende-supplies')&&state?.unlocks?.namek===true;
  return true;
}

function progress(state,side,job) {
  const objects=SIDE_OBJECTS.filter(item => item.jobId===job.id),done=objects.filter(item => side[bucketFor(item.kind)].includes(item.id));
  let current=done.length,target=objects.length,detail;
  if(job.id==='roshi-conditioning'){
    const drilled=Number(state?.totals?.trainingSessions)>0||Object.values(object(state?.training)).some(value => Number(value)>0);
    current+=drilled?1:0;target++;
    detail=`Route posts ${done.length}/3 · Training drill ${drilled?1:0}/1`;
  }else detail=(job.id==='bulma-radar'?'Components':job.id==='krillin-precision'?'Precision frames':job.id==='dende-supplies'?'Supply capsules':'Survey readings')+` ${current}/${target}`;
  return {current,target,detail,done:current>=target};
}

export function getSideStories(state) {
  const side=normalizeSideStories(state?.sideStories);
  return SIDE_JOBS.map(job => {
    const p=progress(state,side,job),unlocked=available(state,side,job.id);
    const status=side.completed.includes(job.id)?'complete':side.accepted.includes(job.id)?p.done&&unlocked?'ready':'active':unlocked?'available':'locked';
    return {...job,status,current:p.current,target:p.target,detail:p.detail,tracked:side.tracked===job.id};
  });
}

export function getNpcJobs(state,npc,world=state?.world) {
  const id=canonicalNpc(npc);
  return getSideStories(state).filter(job => job.npc===id&&(!world||job.world===world));
}

export function getSideStoryObjective(state) {
  const jobs=getSideStories(state),side=normalizeSideStories(state?.sideStories);
  const candidates=jobs.filter(job => ['active','ready'].includes(job.status));
  const job=candidates.find(job => job.id===side.tracked)||candidates.find(job => job.world===state?.world&&job.status==='ready')||candidates.find(job => job.world===state?.world)||candidates[0];
  if(!job)return null;
  const ready=job.status==='ready';
  let x=job.x,z=job.z,objective=ready?`Return to ${job.npc==='bulma'?'Bulma':job.npc==='roshi'?'Master Roshi':job.npc==='krillin'?'Krillin':'Dende'} · ${job.title}`:job.objective;
  if(!ready){
    const remaining=SIDE_OBJECTS.filter(item => item.jobId===job.id&&!side[bucketFor(item.kind)].includes(item.id));
    if(remaining.length){
      const position=state?.position||{x:0,z:0};
      remaining.sort((a,b)=>Math.hypot(a.x-position.x,a.z-position.z)-Math.hypot(b.x-position.x,b.z-position.z));
      const next=remaining[0];x=next.x;z=next.z;
      objective=(next.kind==='scan'?'Scan ':next.kind==='precision'?'Land a disc hit on ':next.kind==='checkpoint'?'Visit ':'Recover ')+next.name+` · ${job.detail}`;
    }else if(job.id==='roshi-conditioning')objective='Complete one Body, Ki, or Spirit drill in Training, then return to Roshi.';
  }
  return {id:job.id,title:job.title,objective,world:job.world,x,z,current:job.current,target:job.target,ready,detail:job.detail};
}

export function getWorkshopUpgrades(state) {
  const side=normalizeSideStories(state?.sideStories),zeny=Number(state?.inventory?.zeny)||0;
  return WORKSHOP_UPGRADES.map(upgrade => {
    const rank=side.upgrades[upgrade.id],cost=upgrade.costs[rank]??null,maxed=rank>=upgrade.maxRank,locked=!side.workshopUnlocked;
    return {...upgrade,rank,cost,maxed,locked,available:!locked&&!maxed&&zeny>=cost,reason:locked?'Complete Bulma’s Earth calibration job.':maxed?'Fully upgraded':zeny<cost?`Needs ${cost} Zeny`:'Ready to install'};
  });
}

export function getSideStoryBonuses(state) {
  const side=normalizeSideStories(state?.sideStories),u=side.upgrades;
  return {maxHp:18*u.vitality,maxKi:12*u.reservoir,kiRegen:.4*u.regulator,chargeRate:2*u.regulator,radarRange:side.radarUnlocked?80+40*u.radar:0,radarPrecision:side.radarUnlocked?u.radar:0,radarUnlocked:side.radarUnlocked,workshopUnlocked:side.workshopUnlocked};
}

/** Internal reducer consumed by progression.dispatchEvent; it never mutates input. */
export function dispatchSideStoryEvent(state,event={}) {
  const type=event.type;
  if(!['side-accept','side-turn-in','side-track','side-collect','side-scan','side-checkpoint','side-technique-hit','side-hit','workshop-buy'].includes(type))return null;
  const side=normalizeSideStories(state?.sideStories),notices=[],rewards=[],grant={xp:0,zeny:0,senzu:0,skillPoints:0};
  const result={sideStories:side,success:false,notices,rewards,grant,cost:0};
  const id=typeof event.id==='string'?event.id:'',job=SIDE_JOBS.find(value=>value.id===id);
  const currentWorld=state?.world,world=event.world||currentWorld;
  if(type==='side-track'){
    if(event.id===null||event.id===''){side.tracked=null;result.success=true;}
    else if(side.accepted.includes(id)&&!side.completed.includes(id)){side.tracked=id;result.success=true;}
    return result;
  }
  if(type==='workshop-buy'){
    const upgrade=getWorkshopUpgrades({...state,sideStories:side}).find(value=>value.id===id);
    if(!upgrade){notices.push('Unknown workshop design.');return result;}
    if(!upgrade.available){notices.push(upgrade.reason);return result;}
    if(!['earth','namek'].includes(currentWorld)){notices.push('Visit Bulma’s workshop on Earth or Namek.');return result;}
    result.cost=upgrade.cost;side.upgrades[id]++;result.success=true;
    notices.push(`${upgrade.name} · Rank ${side.upgrades[id]}`);
    rewards.push({type:'workshop-upgrade',id,rank:side.upgrades[id],label:upgrade.name});
    return result;
  }
  if(type==='side-accept'||type==='side-turn-in'){
    if(!job||job.world!==currentWorld||world!==currentWorld||(event.npc&&canonicalNpc(event.npc)!==job.npc)){notices.push('Visit the job’s mentor in their world.');return result;}
    const view=getSideStories({...state,sideStories:side}).find(value=>value.id===id);
    if(type==='side-accept'){
      if(view.status!=='available'){notices.push(view.status==='locked'?job.requirement:side.completed.includes(id)?'That request is already complete.':'That request is already in your journal.');return result;}
      side.accepted.push(id);side.tracked=id;result.success=true;notices.push(`Accepted · ${job.title}`);
      return result;
    }
    if(view.status!=='ready'){notices.push(view.status==='complete'?'That reward has already been collected.':'Finish the request and accept it before returning for the reward.');return result;}
    side.completed.push(id);if(side.tracked===id)side.tracked=null;result.success=true;
    Object.assign(grant,{...grant,...job.reward});delete grant.unlock;
    notices.push(`Complete · ${job.title}`);
    rewards.push({type:'side-story',id,label:job.title});
    if(job.reward.unlock){notices.push(job.reward.unlock==='radar'?'Dragon Radar repaired · Look for signals while exploring.':'Capsule Workshop open · Bulma can install upgrades.');rewards.push({type:'side-unlock',id:job.reward.unlock,label:job.reward.unlock==='radar'?'Dragon Radar':'Capsule Workshop'});}
    result.sideStories=normalizeSideStories(side);
    return result;
  }
  const item=OBJECT_BY_ID.get(id);
  if(!item||item.world!==currentWorld||world!==currentWorld){notices.push('That activity belongs to another location.');return result;}
  const expected=type==='side-collect'?['component','supply']:type==='side-scan'?['scan']:type==='side-checkpoint'?['checkpoint']:['precision'];
  if(!expected.includes(item.kind))return result;
  if(item.kind==='scan'&&!side.radarUnlocked){notices.push('Ask Bulma to repair the Dragon Radar first.');return result;}
  if(item.kind==='precision'&&(event.technique!=='disc'||state?.unlocks?.disc!==true)){notices.push('Use a learned Destructo Disc to hit the precision frame.');return result;}
  const bucket=side[bucketFor(item.kind)];
  if(bucket.includes(id))return result;
  bucket.push(id);result.success=true;
  notices.push(`${item.kind==='scan'?'Reading recorded':item.kind==='precision'?'Precision hit':item.kind==='checkpoint'?'Route post reached':'Recovered'} · ${item.name}`);
  rewards.push({type:'side-progress',id,jobId:item.jobId,label:item.name});
  return result;
}
