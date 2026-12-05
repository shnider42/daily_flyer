// Authored target responses, not measured material recordings. The resolved
// contact supplies strength and resonance; this module never changes damage.
import {getAcousticDetail} from './acoustic-signatures.mjs';
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const numeric = (value, fallback) => value == null || !Number.isFinite(Number(value)) ? fallback : Number(value);
const unit = (value, fallback) => clamp(numeric(value, fallback), 0, 1);
const aliases = Object.freeze({metal:'steel',bottles:'glass',cans:'tin',clays:'ceramic',jugs:'water'});
const defaults = Object.freeze({paper:'puncture',cardboard:'puncture',steel:'dent',tin:'dent',glass:'shatter',ceramic:'shatter',wood:'chip',concrete:'chip',water:'leak',earth:'thud'});
const outcomes = Object.freeze({
  paper:['puncture','tear','char','thud'],cardboard:['puncture','tear','char','thud'],
  steel:['plink','dent','perforate','scorch','resonate','thud'],tin:['plink','dent','perforate','split','crumple','thud'],
  glass:['crack','shatter','thud'],ceramic:['chip','crack','shatter','thud'],
  wood:['thud','chip','perforate','split','scorch','fracture'],concrete:['thud','chip','crack','shatter','spall','fracture'],
  water:['thud','leak','burst','steam'],earth:['thud'],
});

/** A compact one-shot plan. Calls without a response retain a material-specific
 * legacy impact; a resolved passage through an existing hole stays silent. */
export function createImpactPlan(material = 'paper', {response, weaponId, variation = 0, score = 0} = {}) {
  const contact = response && typeof response === 'object' ? response : {};
  const source = contact.material || material, resolved = aliases[source] || source;
  material = Object.hasOwn(defaults, resolved) ? resolved : 'earth';
  if (contact.outcome === 'pass-through' || contact.contact === false) return null;
  const strength = unit(contact.strength, .5);
  if (strength === 0) return null;
  const outcome = outcomes[material].includes(contact.outcome) ? contact.outcome : defaults[material];
  const integrity = unit(contact.remainingIntegrity, 1);
  const ring = unit(contact.ring, (material === 'steel' ? .85 : material === 'tin' ? .45 : .1) * (.3 + integrity * .7));
  const debris = unit(contact.debris, strength * .6), impulse = unit(contact.impulse, strength);
  const sourceWeaponId = contact.weaponId || weaponId || null, acoustic = getAcousticDetail(sourceWeaponId);
  const effectKind = ['coil','plasma','resonance'].includes(contact.effectKind) ? contact.effectKind : acoustic?.mode || 'ballistic';
  const [contactPitch,bodyWeight,fragmentTexture,settlingTime] = acoustic?.impact || [1,1,1,1];
  const s = Math.sqrt(strength), d = Math.sqrt(debris), layers = [];
  variation = ((Math.floor(numeric(variation, 0)) % 4) + 4) % 4;
  const pitch = [1,.972,1.019,.991][variation], timing = [1,1.025,.98,1.01][variation];
  const noise = (role, at, duration, gain, frequency, filter = 'bandpass', endFrequency, q = .8) => layers.push({kind:'noise',role,at:at*timing,duration:duration*timing,gain,frequency:frequency*pitch,filter,q,...(endFrequency?{endFrequency:endFrequency*pitch}:{})});
  const tone = (role, at, duration, gain, frequency, endFrequency = frequency) => layers.push({kind:'tone',role,at:at*timing,duration:duration*timing,gain,frequency:frequency*pitch,endFrequency:endFrequency*pitch,wave:'sine'});
  let echo = .035;

  if (material === 'steel') {
    const thickness = clamp(numeric(contact.thicknessMm, 8), .1, 100);
    const stiffness = clamp(Math.sqrt(thickness / 8), .70, 1.45) * (contact.grade === 'hardened' ? 1.05 : 1);
    const fundamental = (score >= 9 ? 830 : 950) * stiffness;
    echo = outcome === 'perforate' ? .08 : .07 + ring * .09;
    if (outcome === 'plink' || outcome === 'thud' || outcome === 'scorch') {
      noise('contact',0,.013,.016+.045*s,3200,'highpass');
      tone('ring',.002,.12+.40*ring,(.010+.032*s)*ring,fundamental*1.38,fundamental*1.365);
      tone('ring',.003,.065+.19*ring,(.004+.014*s)*ring,fundamental*2.16,fundamental*2.14);
    } else if (outcome === 'dent' || outcome === 'resonate') {
      noise('contact',0,.034,.08+.15*s,2200,'bandpass',1200);
      tone('body',.002,.08+.10*impulse,.018+.05*s,190*stiffness,100*stiffness);
      tone('ring',.005,.22+.78*ring,(.025+.080*s)*ring,fundamental,fundamental*.985);
      tone('ring',.008,.12+.43*ring,(.012+.035*s)*ring,fundamental*1.71,fundamental*1.685);
    } else {
      noise('contact',0,.027,.19+.20*s,3100,'highpass');
      noise('rupture',.009,.08+.08*strength,.07+.15*s,950,'bandpass',480);
      tone('body',.003,.09+.08*impulse,.045+.09*s,155,68);
      tone('ring',.018,.055+.22*ring,(.012+.03*s)*ring,fundamental*.83,fundamental*.79);
      noise('debris',.045,.07+.11*debris,.012+.035*d,3300,'highpass');
    }
  } else if (material === 'paper') {
    noise('contact',0,.018,.017+.063*s,2700,'highpass');
    if (outcome === 'tear') {
      noise('rupture',.008,.07+.13*strength,.03+.105*s,1600,'bandpass',720);
      noise('debris',.044,.09+.12*debris,.009+.028*d,3400,'highpass');
    } else if (outcome === 'puncture') noise('rupture',.005,.018+.023*strength,.01+.034*s,1900,'highpass');
    else if (outcome === 'char') noise('char',.009,.075+.05*strength,.012+.034*s,2450,'bandpass',900);
  } else if (material === 'cardboard') {
    tone('body',0,.045+.035*impulse,.014+.04*s,210,115);
    noise('contact',0,.032,.03+.09*s,1150,'bandpass');
    if (outcome !== 'thud') noise(outcome==='char'?'char':'rupture',.009,outcome === 'tear' ? .10+.17*strength : outcome==='char'?.11:.035,.017+(outcome === 'tear' ? .10 : .045)*s,820,'bandpass',420);
    if (outcome === 'tear') noise('debris',.055,.13,.016+.035*d,2600,'highpass');
  } else if (material === 'tin') {
    echo = .055 + ring * .045;
    noise('contact',0,.016,.025+.12*s,3500,'highpass');
    const rough = outcome === 'perforate' || outcome === 'split';
    tone('body',.002,.10+.13*ring,.022+.075*s,460,rough?210:350);
    tone('ring',.005,rough ? .045+.09*ring : .13+.27*ring,(.012+.043*s)*ring,1720,rough?1320:1680);
    if (outcome !== 'plink' && outcome !== 'thud') noise(outcome==='crumple'?'crumple':'rupture',.015,rough?.17:outcome==='crumple'?.15:.085,.025+(rough?.12:.055)*s,rough?1550:2300,'bandpass',rough?620:1250);
    if (outcome === 'split') noise('debris',.08,.19,.015+.05*d,2900,'highpass');
  } else if (material === 'glass') {
    echo = .045;
    noise('contact',0,.017,.025+.14*s,5200,'highpass');
    tone('crack',.003,.045,.01+.035*s,3600,3150);
    if (outcome === 'shatter') {
      noise('rupture',.014,.075,.045+.11*s,3800,'highpass');
      noise('debris',.044,.16+.14*debris,.02+.08*d,2600,'bandpass',4300);
      tone('debris',.08,.105,.007+.02*d,2400,2120);
      tone('debris',.145,.11,.005+.014*d,4100,3800);
    }
  } else if (material === 'ceramic') {
    noise('contact',0,.022,.035+.13*s,2700,'bandpass');
    tone('body',.002,.035,.012+.04*s,790,580);
    if (outcome === 'shatter' || outcome === 'crack') noise('rupture',.012,outcome==='shatter'?.13:.065,.02+.10*s,1300,'bandpass',850);
    if (outcome !== 'thud') noise('debris',.036,.065+.14*debris,.012+.062*d,3200,'highpass');
  } else if (material === 'wood') {
    noise('contact',0,.035+.04*impulse,.04+.13*s,480,'bandpass');
    tone('body',.001,.06+.04*impulse,.015+.055*s,160,85);
    if (outcome !== 'thud' && outcome !== 'scorch') noise(outcome==='fracture'?'fracture':'rupture',.009,outcome==='split'?.23:outcome==='fracture'?.16:outcome==='perforate'?.11:.045,.025+.11*s,outcome==='split'||outcome==='fracture'?750:1650,'bandpass',outcome==='split'||outcome==='fracture'?310:900);
    if (outcome === 'perforate' || outcome === 'split' || outcome === 'fracture') noise('debris',.04,.075+.15*debris,.015+.055*d,2400,'highpass');
  } else if (material === 'concrete') {
    noise('contact',0,.038,.04+.14*s,720,'bandpass');
    tone('body',.003,.052,.014+.045*s,125,72);
    if (outcome !== 'thud') noise(outcome==='spall'?'spall':'fracture',.009,outcome==='shatter'?.19:outcome==='fracture'?.16:outcome==='spall'?.13:outcome==='crack'?.11:.04,.027+.12*s,1900,'bandpass',850);
    if (outcome === 'shatter' || outcome === 'crack' || outcome === 'spall' || outcome === 'fracture') {
      noise('debris',.045,.12+.18*debris,.018+.07*d,1100,'bandpass',420);
      noise('debris',.13,.075,.009+.03*d,2800,'highpass');
    }
  } else if (material === 'water') {
    const burst = outcome === 'burst' || (outcome === 'steam' && contact.destroyed === true);
    tone('container',0,.045+.035*impulse,.012+.04*s,240,105);
    noise('contact',0,.023,.015+.085*s,1800,'bandpass');
    if (outcome !== 'thud') {
      noise('fluid',.012,burst?.38:.24,(burst?.07:.018)+(burst?.20:.04)*s,burst?850:450,'lowpass',burst?2400:1400);
      tone('bubble',burst?.12:.08,.075,.007+(burst?.025:.012)*s,380,190);
      tone('bubble',burst?.26:.20,.095,.005+(burst?.017:.009)*s,230,400);
      if (burst) noise('splash',.055,.27,.025+.085*d,3600,'highpass');
    }
  } else noise('contact',0,.05+.065*strength,.025+.10*s,430,'lowpass',220);

  // Material modes retain their own pitches: a plate remains a plate. The
  // projectile changes the exciting contact, body weight and fragment texture,
  // rather than pitch-shifting the whole target into another material.
  for (const layer of layers) {
    if (['contact','rupture','fracture'].includes(layer.role)) {
      layer.frequency *= contactPitch;
      if (layer.endFrequency) layer.endFrequency *= contactPitch;
    }
    if (['body','container'].includes(layer.role)) layer.gain *= .78 + bodyWeight*.22;
    if (layer.role === 'debris') layer.gain *= .7 + fragmentTexture*.3;
  }
  // Delayed settling gives the contact a physical aftermath. It is excited by
  // resolved debris/impulse, never by an arbitrary score or a missed projectile.
  const settling = {
    paper:[.052,.13,3100,1700,'highpass',.016],
    cardboard:[.069,.19,1850,690,'bandpass',.023],
    steel:[.081,.14,2600,1250,'bandpass',.025],
    tin:[.095,.22,1940,720,'bandpass',.029],
    glass:[.102,.28,4600,2150,'highpass',.036],
    ceramic:[.083,.23,2450,980,'bandpass',.034],
    wood:[.073,.25,1320,470,'bandpass',.028],
    concrete:[.111,.31,1520,510,'bandpass',.037],
    water:[.164,.39,2430,780,'bandpass',.026],
    earth:[.067,.19,850,280,'lowpass',.022],
  }[material];
  const [settleAt,settleDuration,settleFrequency,settleEnd,settleFilter,settleGain] = settling;
  const aftermath = material === 'steel' || material === 'tin' ? Math.max(debris,impulse*.22) : debris;
  if (aftermath > .005) {
    noise('settling',settleAt,settleDuration*settlingTime,settleGain*Math.sqrt(aftermath)*fragmentTexture,settleFrequency,settleFilter,settleEnd,.8);
    layers.at(-1).attack=.005;layers.at(-1).hold=.018;
  }
  if (material === 'steel' && impulse > .08) {
    noise('mount',.025,.085+.05*impulse,.009+.016*impulse,620,'bandpass',280,1.1);
  } else if (material === 'water' && (outcome === 'burst' || (outcome === 'steam' && contact.destroyed === true))) {
    noise('droplets',.31,.21*settlingTime,.022*d,3200,'highpass',1800,.6);
  }
  const heat=unit(contact.heat,effectKind==='plasma'?.8:0),resonance=unit(contact.resonance,effectKind==='resonance'?.8:0);
  if (effectKind === 'coil') {
    noise('induction-contact',.003,.032,.015+.052*s,6200,'highpass',3300,.6);
    if (['steel','tin'].includes(material)) tone('induction-decay',.016,.17,.015*s,2457,1641);
    else noise('accelerated-fragments',.025,.12,.021*s,3400,'bandpass',1200,.8);
  } else if (effectKind === 'plasma') {
    const wet=material==='water',metal=['steel','tin'].includes(material),mineral=['glass','ceramic','concrete'].includes(material);
    noise(wet?'steam':metal?'metal-sizzle':mineral?'thermal-spall':'scorch',.018,wet?.65:metal?.57:.43,(wet?.10:metal?.073:.055)*s*Math.max(.2,heat),wet?1450:metal?3700:2200,'bandpass',wet?380:metal?720:460,.65);
    layers.at(-1).attack=.012;layers.at(-1).hold=.045;
    noise(wet?'steam-collapse':'cooling-grain',wet?.24:.14,wet?.41:.27,.024*s,wet?680:3100,wet?'lowpass':'highpass',wet?250:1350,.7);
  } else if (effectKind === 'resonance') {
    const solid=['steel','tin','concrete','wood'].includes(material),f=solid?154:material==='water'?235:420;
    tone('pressure-rebound',.014,.28+.18*resonance,.047*s*Math.max(.25,resonance),f,f*.43);
    noise('resonant-fracture',.058,.22+.12*resonance,.037*s,solid?980:1900,'bandpass',solid?310:680,1.35);
    layers.at(-1).attack=.009;layers.at(-1).hold=.022;
  }
  const bounded = layers.filter(layer => layer.gain > .00001).map(layer => ({...layer,gain:clamp(layer.gain,0,.48),frequency:clamp(layer.frequency,20,9800),...(layer.endFrequency?{endFrequency:clamp(layer.endFrequency,20,9800)}:{})}));
  return {weaponId:`impact-${sourceWeaponId || 'legacy'}-${material}-${outcome}`,sourceWeaponId,effectKind,variation,material,outcome,strength,ring,perforated:Boolean(contact.perforated),destroyed:Boolean(contact.destroyed),layers:bounded,duration:Math.max(...bounded.map(layer=>layer.at+layer.duration))+.012,echo};
}
