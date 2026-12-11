/** Distinct handling, not a blanket speed bonus for the later war.
 * Magazine/action types are historical. All timings, damage and world-unit
 * ranges below are gameplay tuning for this compressed top-down simulation.
 * Provenance: docs/field-testing-and-weapons.md.
 */
const profiles = {
  g98: {id:'g98',label:'Gewehr 98',shortLabel:'G98',action:'bolt',capacity:5,reserve:45,reloadTime:3.65,interval:1.35,damage:70,range:760,spread:.022,movingSpread:.038,recoil:.022,recovery:.085,maxRecoil:.085,barrel:30},
  kar98k: {id:'kar98k',label:'Karabiner 98k',shortLabel:'K98k',action:'bolt',capacity:5,reserve:45,reloadTime:3.4,interval:1.25,damage:70,range:740,spread:.021,movingSpread:.036,recoil:.025,recovery:.09,maxRecoil:.09,barrel:27},
  g43: {id:'g43',label:'Gewehr 43',shortLabel:'G43',action:'self-loading',capacity:10,reserve:60,reloadTime:3.25,interval:.34,damage:64,range:720,spread:.024,movingSpread:.045,recoil:.029,recovery:.067,maxRecoil:.12,barrel:28},
  mp40: {id:'mp40',label:'MP40',shortLabel:'MP40',action:'automatic',capacity:32,reserve:96,reloadTime:3.3,interval:.12,damage:32,range:440,spread:.037,movingSpread:.04,recoil:.017,recovery:.043,maxRecoil:.145,barrel:21},
};
export const WEAPON_PROFILES=Object.freeze(Object.fromEntries(Object.entries(profiles).map(([id,p])=>[id,Object.freeze(p)])));

export function missionYear(mission={},context={}){
  const explicit=Number(context.year??mission.year);
  if(Number.isFinite(explicit)&&explicit>=1914&&explicit<=1945)return explicit;
  if(['trench-defense','trench-assault','village-command'].includes(mission.operation))return 1918;
  const seed=String(mission.seed??'');
  const candidate=Number(seed.slice(0,4));
  return candidate>=1914&&candidate<=1945?candidate:1918;
}

export function resolveWeapon(mission={},context={}){
  const year=missionYear(mission,context),key=mission.weapon;
  // Old saves refer to chapter IDs, not equipment. Legacy "carbine" definitions
  // become a period-appropriate bolt action; self-loading is explicitly chosen.
  const id=Object.hasOwn(WEAPON_PROFILES,key)?key:year>=1939?'kar98k':'g98';
  const profile={...WEAPON_PROFILES[id]};
  if(profile.action==='bolt'&&year<1939){
    if(Number.isFinite(mission.boltCycle))profile.interval=Math.max(1,Math.min(2.5,mission.boltCycle));
    if(Number.isFinite(mission.reloadTime))profile.reloadTime=Math.max(2.8,Math.min(6,mission.reloadTime));
  }
  return profile;
}

/** Opponent classes intentionally do not give Allied troops German model names. */
export function actorWeapon(actor={},fallback=WEAPON_PROFILES.g98){
  if(Object.hasOwn(WEAPON_PROFILES,actor.weapon))return WEAPON_PROFILES[actor.weapon];
  const type=actor.weaponClass;
  if(type==='self-loading')return {...WEAPON_PROFILES.g43,id:'self-loading',label:'Self-loading rifle',shortLabel:'RIFLE'};
  if(type==='automatic')return {...WEAPON_PROFILES.mp40,id:'automatic',label:'Submachine gun',shortLabel:'SMG'};
  if(type==='bolt')return {...WEAPON_PROFILES.kar98k,id:'bolt',label:'Bolt-action rifle',shortLabel:'RIFLE'};
  return fallback;
}

export function weaponSpread(profile,actor,{crouch=false,moving=false,suppression=0}={}){
  return (profile.spread*(crouch?.58:1))+(moving?profile.movingSpread:0)+Math.max(0,actor?.recoil||0)+Math.max(0,suppression)*.024;
}
