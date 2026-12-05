/** Authored game animation timings, not real-world operating instructions. */
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const labels = {cycle:'Cycling action',open:'Opening action',close:'Closing action',eject:'Removing chamber contents',load:'Loading',unload:'Unloading',single:'Placing one round',clear:'Clearing stoppage',powder:'Handling charge',ram:'Seating projectile',prime:'Preparing ignition',maintain:'Bench maintenance'};
const phase = (at, id, label) => Object.freeze({at, id, label});
const cue = (at, name, phaseName = name) => Object.freeze({at, cue:name, phase:phaseName});
// Per-model pacing shares the same state milestones and bounded cue schedule.
const modelDurations = Object.freeze({
  'lahti-l39': Object.freeze({cycle:2.15,open:1.35,close:1.10,eject:1.55,load:3.30,unload:2.10,single:2.25}),
  xm109: Object.freeze({cycle:1.60,open:1.12,close:.92,eject:1.40,load:3.05,unload:1.95,single:1.95}),
  'kestrel-coil': Object.freeze({cycle:1.55,open:1.05,close:.88,eject:1.20,load:2.65,unload:1.70,single:1.65}),
  'helios-plasma': Object.freeze({cycle:1.40,open:.92,close:.85,eject:1.10,load:2.80,unload:1.80,single:1.70}),
  'vesper-sonic': Object.freeze({cycle:1.25,open:.95,close:.82,eject:1.15,load:2.50,unload:1.60,single:1.55}),
  akm: Object.freeze({cycle:1.05,open:.82,close:.72,eject:1.02,load:2.40,unload:1.50}),
  mp5: Object.freeze({cycle:1.10,open:.86,close:.68,eject:1.04,load:2.15,unload:1.32}),
  fal: Object.freeze({cycle:.95,open:.81,close:.70,eject:1.06,load:2.30,unload:1.45}),
  trg42: Object.freeze({cycle:1.35,open:.88,close:.76,eject:1.10,load:2.50,unload:1.65,single:1.65}),
  marlin1895: Object.freeze({cycle:.95,open:.85,close:.75,eject:1.10,load:1.25,unload:1.20,single:1.50}),
});

export function getHandlingProfile(weapon, action) {
  const heavy = weapon.id === 'boys' || weapon.id === 'barrett';
  const muzzle = weapon.action === 'muzzle';
  let duration = 1, commitAt = .62, ejectAt = null, closeAt = null;
  let phases = [phase(0,'reach','Reach and grip'),phase(.23,'position','Position'),phase(.62,'contact','Seat and secure'),phase(.88,'return','Return to grip')];
  let cues = [cue(.12,'reach'),cue(.38,'align'),cue(.88,'withdraw','return')];
  if (action === 'cycle') {
    duration = weapon.action === 'bolt' ? (heavy ? 1.85 : weapon.id === 'mosin' ? 1.30 : weapon.id === 'cz457' ? .88 : 1.10) : weapon.action === 'lever' ? (weapon.feed === 'reservoir' ? .66 : .80) : weapon.action === 'pump' ? .88 : weapon.action === 'auto' ? 1.15 : heavy ? 1.32 : .78;
    ejectAt = .34; closeAt = commitAt = .76;
    phases = [phase(0,'reach','Grip action'),phase(.16,'unlock','Unlock and draw back'),phase(.34,'extract','Extract'),phase(.53,'forward','Return forward'),phase(.76,'lock','Close and lock'),phase(.88,'return','Return to grip')];
    cues = [cue(.12,'reach','unlock'),cue(.55,'align','forward'),cue(.88,'withdraw','return')];
  } else if (action === 'open' || action === 'eject') {
    duration = action === 'open' ? (heavy ? 1.02 : .72) : (heavy ? 1.25 : .94); commitAt = .60;
    phases = [phase(0,'reach','Grip action'),phase(.20,'unlock','Unlock and draw back'),phase(.60,'extract','Extract'),phase(.88,'return','Release grip')];
  } else if (action === 'close') {
    duration = heavy ? .92 : .62; commitAt = .66;
    phases = [phase(0,'reach','Grip action'),phase(.24,'forward','Return forward'),phase(.66,'lock','Close and lock'),phase(.88,'return','Return to grip')];
  } else if (action === 'load') {
    duration = muzzle ? 2.15 : weapon.feed === 'belt' ? 5.20 : weapon.feed === 'stripper' ? 2.65 : weapon.feed === 'clip' ? 2.40 : weapon.feed === 'reservoir' ? 2.70 : weapon.feed === 'tube' ? 1.05 : heavy ? 2.85 : weapon.category === 'Pistol' ? 1.85 : 2.15;
    if (weapon.feed === 'belt') {
      phases = [phase(0,'reach','Reach feed'),phase(.18,'open-cover','Open feed cover'),phase(.42,'feed','Position belt'),phase(.62,'seat','Seat feed'),phase(.78,'close-cover','Close feed cover'),phase(.90,'return','Return to grip')];
      cues = [cue(.12,'reach'),cue(.28,'align'),cue(.42,'feed'),cue(.83,'align','close-cover'),cue(.91,'withdraw','return')];
    } else phases = [phase(0,'reach',muzzle?'Reach projectile':'Reach ammunition'),phase(.27,'position',muzzle?'Position at muzzle':'Position feed'),phase(.62,'seat',muzzle?'Place projectile':'Seat ammunition'),phase(.88,'return','Return to grip')];
  } else if (action === 'unload') {
    duration = muzzle ? 5.20 : weapon.feed === 'belt' ? 3.30 : weapon.feed === 'reservoir' ? 2.30 : weapon.feed === 'tube' || weapon.feed === 'stripper' ? 1.05 : heavy ? 1.85 : 1.30;
    phases = [phase(0,'reach','Reach feed'),phase(.24,'release','Release'),phase(.62,'remove','Remove contents'),phase(.88,'return','Return to grip')];
  } else if (action === 'single') {
    duration = muzzle ? 2.15 : heavy ? 1.85 : 1.35;
    phases = [phase(0,'reach','Reach cartridge'),phase(.26,'position','Position cartridge'),phase(.62,'seat','Place cartridge'),phase(.88,'return','Return to grip')];
  } else if (action === 'clear') {
    duration = muzzle ? 2.85 : heavy ? 3.20 : weapon.feed === 'belt' ? 3.60 : 2.35; commitAt = .72; ejectAt = muzzle ? null : .44;
    phases = [phase(0,'reach','Grip mechanism'),phase(.22,'work','Work mechanism'),phase(.44,'extract',muzzle?'Attend ignition':'Remove obstruction'),phase(.72,'clear','Finish clearing'),phase(.88,'return','Return to grip')];
    cues = [cue(.12,'reach'),cue(.30,'align','work'),cue(.58,'align','work'),cue(.88,'withdraw','return')];
  } else if (action === 'powder') {
    duration = 3.20; commitAt = .68;
    phases = [phase(0,'reach','Reach charge'),phase(.22,'position','Position at muzzle'),phase(.40,'pour','Handle charge'),phase(.68,'complete','Charge placed'),phase(.88,'return','Return to grip')];
    cues = [cue(.12,'reach'),cue(.32,'pour'),cue(.52,'pour'),cue(.88,'withdraw','return')];
  } else if (action === 'ram') {
    duration = 3.65; commitAt = .74;
    phases = [phase(0,'reach','Take ramrod'),phase(.18,'position','Position ramrod'),phase(.28,'ram','Seat projectile'),phase(.74,'stow','Stow ramrod'),phase(.90,'return','Return to grip')];
    cues = [cue(.12,'reach'),cue(.28,'ram'),cue(.49,'ram'),cue(.70,'ram'),cue(.90,'withdraw','return')];
  } else if (action === 'prime') {
    duration = 1.85; commitAt = .64;
    phases = [phase(0,'reach','Reach lock'),phase(.24,'position','Position hand'),phase(.38,'prime','Prepare ignition'),phase(.64,'complete','Ignition prepared'),phase(.88,'return','Return to grip')];
    cues = [cue(.12,'reach'),cue(.38,'prime'),cue(.88,'withdraw','return')];
  } else if (action === 'maintain') {
    duration = 4.00; commitAt = .80;
    phases = [phase(0,'reach','Set firearm on bench'),phase(.22,'work','Bench maintenance'),phase(.80,'complete','Maintenance finished'),phase(.91,'return','Return to grip')];
    cues = [cue(.12,'reach'),cue(.32,'align','work'),cue(.58,'align','work'),cue(.91,'withdraw','return')];
  }
  duration = modelDurations[weapon.id]?.[action] ?? duration;
  if (['mp5','fal'].includes(weapon.id) && ['cycle','open','close','eject','clear'].includes(action)) {
    phases = phases.map(item => item.id === 'reach' ? phase(item.at,item.id,'Reach left charging handle') : item.id === 'unlock' ? phase(item.at,item.id,'Draw charging handle') : item);
  }
  if (['akm','fal'].includes(weapon.id) && action === 'load') {
    phases = phases.map(item => item.id === 'position' ? phase(item.at,item.id,'Align magazine') : item.id === 'seat' ? phase(item.at,item.id,'Rock and seat magazine') : item);
  }
  if (weapon.id === 'lahti-l39' && ['load','unload'].includes(action)) {
    phases = phases.map(item => item.id === 'reach' ? phase(item.at,item.id,'Reach top magazine') : item);
  }
  if (weapon.fictional) {
    const names = weapon.energyMode === 'coil' ? {reach:'Reach charge sled',unlock:'Draw charge sled',extract:'Remove spent cell',forward:'Align induction cell',lock:'Latch charge sled'}
      : weapon.energyMode === 'plasma' ? {reach:'Reach chamber latch',unlock:'Open thermal chamber',extract:'Remove capsule',forward:'Close thermal chamber',lock:'Seal chamber'}
      : {reach:'Grip resonator shroud',unlock:'Draw resonator',extract:'Release spent cell',forward:'Return resonator',lock:'Latch pressure cell'};
    if (['cycle','open','close','eject'].includes(action)) phases = phases.map(item => names[item.id] ? phase(item.at,item.id,names[item.id]) : item);
    if (['load','unload','single'].includes(action)) phases = phases.map(item => item.id === 'reach' ? phase(item.at,item.id,'Reach sealed cell feed') : item.id === 'seat' ? phase(item.at,item.id,'Seat cell feed') : item);
  }
  return Object.freeze({action,label:labels[action] || 'Handling',duration,commitAt,ejectAt,closeAt,phases:Object.freeze(phases),cues:Object.freeze(cues)});
}

export function getHandlingPhase(profile, progress) {
  const p = clamp(Number(progress) || 0, 0, 1);
  let current = profile.phases[0];
  for (const item of profile.phases) { if (item.at > p + 1e-9) break; current = item; }
  return current;
}
