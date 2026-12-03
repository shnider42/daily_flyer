// Fictional game difficulty and crew pilot preferences, shared by the client,
// mission builder and room relay. Flight assistance remains a separate setting.
export const CREW_DIFFICULTIES=Object.freeze({
  rookie:Object.freeze({id:'rookie',label:'Rookie',description:'Lighter incoming fire, fewer reinforcements, wider drop zones and more time to finish crew tasks.',enemyDamage:.62,fireInterval:1.35,enemyCount:.75,targetHealth:.85,taskFraction:.65,dropRadius:1.25,deadline:1.2}),
  standard:Object.freeze({id:'standard',label:'Standard',description:'The intended balance of opposition, task windows and crew workload.',enemyDamage:1,fireInterval:1,enemyCount:1,targetHealth:1,taskFraction:.85,dropRadius:1,deadline:1}),
  veteran:Object.freeze({id:'veteran',label:'Veteran',description:'More reinforcements and heavier incoming fire, with tighter drop zones and stricter task targets.',enemyDamage:1.28,fireInterval:.82,enemyCount:1.3,targetHealth:1.12,taskFraction:1,dropRadius:.82,deadline:.9}),
});

export const CREW_PILOT_STYLES=Object.freeze({
  safe:Object.freeze({id:'safe',label:'Safe',description:'Smooth turns, wider threat clearance and earlier evasive action.',benefit:'Steadier sight and more room to recover.',drawback:'Slower repositioning and longer shots from farther out.'}),
  balanced:Object.freeze({id:'balanced',label:'Balanced',description:'A measured approach that keeps useful firing passes while responding to danger.',benefit:'A practical mix of station time, speed and protection.',drawback:'Less standoff than Safe; less aggressive positioning than Reckless.'}),
  reckless:Object.freeze({id:'reckless',label:'Reckless',description:'Faster approaches, tighter turns and closer attack passes.',benefit:'Quicker repositioning and closer firing opportunities.',drawback:'Shorter stable windows and more exposure to enemy fire.'}),
});

export const isCrewDifficulty=value=>typeof value==='string'&&Object.hasOwn(CREW_DIFFICULTIES,value);
export const isCrewPilotStyle=value=>typeof value==='string'&&Object.hasOwn(CREW_PILOT_STYLES,value);
export function normalizeCrewOptions(value={},fallback={}){
  return {
    crewDifficulty:isCrewDifficulty(value?.crewDifficulty)?value.crewDifficulty:isCrewDifficulty(fallback?.crewDifficulty)?fallback.crewDifficulty:'standard',
    pilotStyle:isCrewPilotStyle(value?.pilotStyle)?value.pilotStyle:isCrewPilotStyle(fallback?.pilotStyle)?fallback.pilotStyle:'balanced',
  };
}
