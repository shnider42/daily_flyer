/** Distinct handling, not a blanket speed bonus for the later war.
 * Magazine/action types are historical. All timings, damage and world-unit
 * ranges below are gameplay tuning for this compressed top-down simulation.
 * Provenance: docs/field-testing-and-weapons.md and docs/operation-history.md.
 * firstYear is the earliest year in which this game assigns the profile, not
 * a claim that every unit possessed it on 1 January of that year.
 */
const profiles = {
  g98: {id:'g98',label:'Gewehr 98',shortLabel:'G98',nation:'german',firstYear:1898,action:'bolt',capacity:5,reserve:45,reloadTime:3.65,interval:1.35,damage:70,range:760,spread:.022,movingSpread:.038,recoil:.022,recovery:.085,maxRecoil:.085,barrel:30},
  kar98k: {id:'kar98k',label:'Karabiner 98k',shortLabel:'K98k',nation:'german',firstYear:1935,action:'bolt',capacity:5,reserve:45,reloadTime:3.4,interval:1.25,damage:70,range:740,spread:.021,movingSpread:.036,recoil:.025,recovery:.09,maxRecoil:.09,barrel:27},
  g43: {id:'g43',label:'Gewehr 43',shortLabel:'G43',nation:'german',firstYear:1943,action:'self-loading',capacity:10,reserve:60,reloadTime:3.25,interval:.34,damage:64,range:720,spread:.024,movingSpread:.045,recoil:.029,recovery:.067,maxRecoil:.12,barrel:28},
  mp40: {id:'mp40',label:'MP40',shortLabel:'MP40',nation:'german',firstYear:1940,action:'automatic',capacity:32,reserve:96,reloadTime:3.3,interval:.12,damage:32,range:440,spread:.037,movingSpread:.04,recoil:.017,recovery:.043,maxRecoil:.145,barrel:21,magazine:'box'},
  mg08: {id:'mg08',label:'MG 08',shortLabel:'MG08',nation:'german',firstYear:1908,action:'automatic',support:true,mounted:true,capacity:250,reserve:500,reloadTime:6.8,interval:.15,damage:41,range:900,spread:.025,movingSpread:.11,recoil:.009,recovery:.09,maxRecoil:.11,barrel:34,magazine:'belt',burstMin:5,burstMax:9,burstPause:.9},
  mg0815: {id:'mg0815',label:'MG 08/15',shortLabel:'08/15',nation:'german',firstYear:1916,action:'automatic',support:true,capacity:100,reserve:300,reloadTime:5.9,interval:.15,damage:40,range:820,spread:.029,movingSpread:.095,recoil:.011,recovery:.08,maxRecoil:.14,barrel:33,magazine:'belt',burstMin:4,burstMax:7,burstPause:.85},
  mg34: {id:'mg34',label:'MG34',shortLabel:'MG34',nation:'german',firstYear:1934,action:'automatic',support:true,capacity:50,reserve:250,reloadTime:4.6,interval:.09,damage:39,range:910,spread:.026,movingSpread:.092,recoil:.011,recovery:.076,maxRecoil:.13,barrel:34,magazine:'belt',burstMin:5,burstMax:9,burstPause:.72},
  mg42: {id:'mg42',label:'MG42',shortLabel:'MG42',nation:'german',firstYear:1942,action:'automatic',support:true,capacity:50,reserve:250,reloadTime:4.8,interval:.06,damage:37,range:920,spread:.03,movingSpread:.1,recoil:.012,recovery:.073,maxRecoil:.15,barrel:35,magazine:'belt',burstMin:7,burstMax:12,burstPause:.82},
  springfield: {id:'springfield',label:'M1903 Springfield',shortLabel:'M1903',nation:'american',firstYear:1903,action:'bolt',capacity:5,reserve:45,reloadTime:3.5,interval:1.3,damage:69,range:750,spread:.022,movingSpread:.04,recoil:.025,recovery:.085,maxRecoil:.09,barrel:29},
  garand: {id:'garand',label:'M1 Garand',shortLabel:'M1',nation:'american',firstYear:1936,action:'self-loading',capacity:8,reserve:64,reloadTime:2.6,interval:.32,damage:64,range:740,spread:.023,movingSpread:.045,recoil:.03,recovery:.07,maxRecoil:.12,barrel:29,magazine:'clip',emptyCue:'clip'},
  thompson: {id:'thompson',label:'Thompson M1928A1',shortLabel:'THOMPSON',nation:'american',firstYear:1940,action:'automatic',capacity:20,reserve:100,reloadTime:2.8,interval:.1,damage:34,range:430,spread:.039,movingSpread:.043,recoil:.018,recovery:.049,maxRecoil:.15,barrel:22,magazine:'box'},
  bar1918: {id:'bar1918',label:'Browning M1918',shortLabel:'BAR',nation:'american',firstYear:1918,action:'automatic',support:true,capacity:20,reserve:100,reloadTime:3.7,interval:.13,damage:43,range:780,spread:.028,movingSpread:.085,recoil:.019,recovery:.08,maxRecoil:.14,barrel:31,magazine:'box',burstMin:3,burstMax:5,burstPause:.72},
  bar: {id:'bar',label:'Browning M1918A2',shortLabel:'BAR',nation:'american',firstYear:1940,action:'automatic',support:true,capacity:20,reserve:100,reloadTime:3.6,interval:.13,damage:43,range:790,spread:.027,movingSpread:.082,recoil:.018,recovery:.08,maxRecoil:.14,barrel:31,magazine:'box',burstMin:3,burstMax:5,burstPause:.68},
  leeEnfield: {id:'leeEnfield',label:'Lee–Enfield SMLE',shortLabel:'SMLE',nation:'british',firstYear:1907,action:'bolt',capacity:10,reserve:50,reloadTime:4.2,interval:1.15,damage:67,range:740,spread:.024,movingSpread:.042,recoil:.024,recovery:.085,maxRecoil:.09,barrel:29},
  lewis: {id:'lewis',label:'Lewis Mk I',shortLabel:'LEWIS',nation:'british',firstYear:1914,action:'automatic',support:true,capacity:47,reserve:141,reloadTime:4.7,interval:.13,damage:40,range:790,spread:.029,movingSpread:.09,recoil:.014,recovery:.08,maxRecoil:.14,barrel:33,magazine:'pan',burstMin:4,burstMax:7,burstPause:.8},
  bren: {id:'bren',label:'Bren Mk I',shortLabel:'BREN',nation:'british',firstYear:1938,action:'automatic',support:true,capacity:30,reserve:150,reloadTime:3.3,interval:.12,damage:41,range:820,spread:.025,movingSpread:.087,recoil:.014,recovery:.084,maxRecoil:.13,barrel:31,magazine:'top-box',burstMin:3,burstMax:5,burstPause:.68},
  berthier: {id:'berthier',label:'Berthier Mle 1916',shortLabel:'BERTHIER',nation:'french',firstYear:1916,action:'bolt',capacity:5,reserve:45,reloadTime:3.5,interval:1.4,damage:69,range:740,spread:.024,movingSpread:.044,recoil:.026,recovery:.081,maxRecoil:.095,barrel:31},
  chauchat: {id:'chauchat',label:'Chauchat Mle 1915',shortLabel:'CHAUCHAT',nation:'french',firstYear:1915,action:'automatic',support:true,capacity:20,reserve:100,reloadTime:4.3,interval:.25,damage:43,range:720,spread:.032,movingSpread:.1,recoil:.025,recovery:.078,maxRecoil:.15,barrel:31,magazine:'curved-box',burstMin:3,burstMax:5,burstPause:.82},
  mosin: {id:'mosin',label:'Mosin–Nagant M1891/30',shortLabel:'MOSIN',nation:'soviet',firstYear:1930,action:'bolt',capacity:5,reserve:45,reloadTime:3.6,interval:1.3,damage:70,range:760,spread:.023,movingSpread:.043,recoil:.027,recovery:.083,maxRecoil:.095,barrel:31},
  ppsh: {id:'ppsh',label:'PPSh-41',shortLabel:'PPSh',nation:'soviet',firstYear:1941,action:'automatic',capacity:71,reserve:142,reloadTime:4.3,interval:.075,damage:28,range:420,spread:.044,movingSpread:.048,recoil:.015,recovery:.05,maxRecoil:.16,barrel:23,magazine:'drum'},
  dp27: {id:'dp27',label:'Degtyaryov DP',shortLabel:'DP',nation:'soviet',firstYear:1927,action:'automatic',support:true,capacity:47,reserve:141,reloadTime:4.5,interval:.12,damage:41,range:820,spread:.028,movingSpread:.09,recoil:.016,recovery:.078,maxRecoil:.14,barrel:32,magazine:'pan',burstMin:4,burstMax:7,burstPause:.76},
  wz29: {id:'wz29',label:'Mauser wz.29',shortLabel:'wz.29',nation:'polish',firstYear:1929,action:'bolt',capacity:5,reserve:45,reloadTime:3.5,interval:1.3,damage:69,range:740,spread:.023,movingSpread:.041,recoil:.025,recovery:.084,maxRecoil:.09,barrel:28},
  wz28: {id:'wz28',label:'Browning wz.28',shortLabel:'wz.28',nation:'polish',firstYear:1928,action:'automatic',support:true,capacity:20,reserve:100,reloadTime:3.8,interval:.13,damage:42,range:790,spread:.029,movingSpread:.09,recoil:.019,recovery:.078,maxRecoil:.14,barrel:31,magazine:'box',burstMin:3,burstMax:5,burstPause:.75},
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
  const id=Object.hasOwn(WEAPON_PROFILES,key)&&WEAPON_PROFILES[key].firstYear<=year?key:year>=1939?'kar98k':'g98';
  const profile={...WEAPON_PROFILES[id]};
  if(profile.action==='bolt'&&year<1939){
    if(Number.isFinite(mission.boltCycle))profile.interval=Math.max(1,Math.min(2.5,mission.boltCycle));
    if(Number.isFinite(mission.reloadTime))profile.reloadTime=Math.max(2.8,Math.min(6,mission.reloadTime));
  }
  return profile;
}

const nationAliases={us:'american',usa:'american',american:'american',british:'british',english:'british',uk:'british',canadian:'british',australian:'british',commonwealth:'british',german:'german',germany:'german',soviet:'soviet',russian:'soviet',french:'french',france:'french',polish:'polish',poland:'polish'};

/** Deterministic scenario composition, never a random weapon change mid-fight.
 * Role assignments take precedence. Ordinary groups contain a support weapon
 * and close-range weapon rather than a row of identical automatic riflemen.
 */
export function selectActorWeapon(actor={}, {year=1944,nation,index=0,role}={}){
  year=Number(year)||1944;
  if(Object.hasOwn(WEAPON_PROFILES,actor.weapon)&&WEAPON_PROFILES[actor.weapon].firstYear<=year)return WEAPON_PROFILES[actor.weapon];
  const n=nationAliases[String(nation||actor.nation||'german').toLowerCase()]||'german';
  const r=String(role||actor.role||'').toLowerCase();
  const slot=((Math.trunc(Number(index)||0)%8)+8)%8;
  const explicitSupport=/support|gunner|machine/.test(r)||actor.support===true||actor.weaponClass==='support';
  const explicitRifle=/rifleman|medic|runner|sniper/.test(r)||actor.weaponClass==='bolt'||actor.weaponClass==='self-loading';
  const explicitClose=actor.weaponClass==='automatic'||/assault|leader|officer/.test(r);
  const support=explicitSupport||(!explicitRifle&&!explicitClose&&slot===0);
  const close=explicitClose||(!explicitRifle&&slot===3);
  let id;
  if(n==='american')id=year<1939?(support?'bar1918':'springfield'):support?'bar':close?'thompson':'garand';
  else if(n==='british')id=support?(year>=1939?'bren':'lewis'):close&&year>=1941?'thompson':'leeEnfield';
  else if(n==='french')id=support?'chauchat':'berthier';
  else if(n==='soviet')id=support?'dp27':close&&year>=1941?'ppsh':'mosin';
  else if(n==='polish')id=support?'wz28':'wz29';
  else if(year<1939)id=support?(actor.mounted||/gunner|machine/.test(r)?'mg08':'mg0815'):'g98';
  else id=support?(year>=1943&&slot%2===0?'mg42':'mg34'):close&&year>=1940?'mp40':year>=1944&&slot===5?'g43':'kar98k';
  const profile=WEAPON_PROFILES[id];
  return profile.firstYear<=year?profile:WEAPON_PROFILES[n==='american'?'springfield':n==='british'?'leeEnfield':'g98'];
}

/** Explicit national models win; legacy anonymous actor classes still work. */
export function actorWeapon(actor={},fallback=WEAPON_PROFILES.g98){
  if(Object.hasOwn(WEAPON_PROFILES,actor.weapon))return WEAPON_PROFILES[actor.weapon];
  if(actor.nation)return selectActorWeapon(actor,{year:actor.year||1944,nation:actor.nation,index:actor.weaponSlot??1,role:actor.role});
  const type=actor.weaponClass;
  if(type==='self-loading')return {...WEAPON_PROFILES.g43,id:'self-loading',label:'Self-loading rifle',shortLabel:'RIFLE'};
  if(type==='automatic')return {...WEAPON_PROFILES.mp40,id:'automatic',label:'Submachine gun',shortLabel:'SMG'};
  if(type==='bolt')return {...WEAPON_PROFILES.kar98k,id:'bolt',label:'Bolt-action rifle',shortLabel:'RIFLE'};
  return fallback;
}

export function weaponSpread(profile,actor,{crouch=false,moving=false,suppression=0}={}){
  return (profile.spread*(crouch?.58:1))+(moving?profile.movingSpread:0)+Math.max(0,actor?.recoil||0)+Math.max(0,suppression)*.024;
}
