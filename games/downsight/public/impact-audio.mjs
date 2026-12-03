// Authored target responses, not measured material recordings. The resolved
// contact supplies strength and resonance; this module never changes damage.
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const numeric = (value, fallback) => value == null || !Number.isFinite(Number(value)) ? fallback : Number(value);
const unit = (value, fallback) => clamp(numeric(value, fallback), 0, 1);
const aliases = Object.freeze({metal:'steel',bottles:'glass',cans:'tin',clays:'ceramic',jugs:'water'});
const defaults = Object.freeze({paper:'puncture',cardboard:'puncture',steel:'dent',tin:'dent',glass:'shatter',ceramic:'shatter',wood:'chip',concrete:'chip',water:'leak',earth:'thud'});
const outcomes = Object.freeze({
  paper:['puncture','tear','thud'],cardboard:['puncture','tear','thud'],
  steel:['plink','dent','perforate','thud'],tin:['plink','dent','perforate','split','thud'],
  glass:['crack','shatter','thud'],ceramic:['chip','crack','shatter','thud'],
  wood:['thud','chip','perforate','split'],concrete:['thud','chip','crack','shatter'],
  water:['thud','leak','burst'],earth:['thud'],
});

/** A compact one-shot plan. Calls without a response retain a material-specific
 * legacy impact; a resolved passage through an existing hole stays silent. */
export function createImpactPlan(material = 'paper', {response, variation = 0, score = 0} = {}) {
  const contact = response && typeof response === 'object' ? response : {};
  const source = contact.material || material, resolved = aliases[source] || source;
  material = Object.hasOwn(defaults, resolved) ? resolved : 'earth';
  if (contact.outcome === 'pass-through') return null;
  const strength = unit(contact.strength, .5);
  if (strength === 0) return null;
  const outcome = outcomes[material].includes(contact.outcome) ? contact.outcome : defaults[material];
  const integrity = unit(contact.remainingIntegrity, 1);
  const ring = unit(contact.ring, (material === 'steel' ? .85 : material === 'tin' ? .45 : .1) * (.3 + integrity * .7));
  const debris = unit(contact.debris, strength * .6), impulse = unit(contact.impulse, strength);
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
    if (outcome === 'plink' || outcome === 'thud') {
      noise('contact',0,.013,.016+.045*s,3200,'highpass');
      tone('ring',.002,.12+.40*ring,(.010+.032*s)*ring,fundamental*1.38,fundamental*1.365);
      tone('ring',.003,.065+.19*ring,(.004+.014*s)*ring,fundamental*2.16,fundamental*2.14);
    } else if (outcome === 'dent') {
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
  } else if (material === 'cardboard') {
    tone('body',0,.045+.035*impulse,.014+.04*s,210,115);
    noise('contact',0,.032,.03+.09*s,1150,'bandpass');
    if (outcome !== 'thud') noise('rupture',.009,outcome === 'tear' ? .10+.17*strength : .035,.017+(outcome === 'tear' ? .10 : .045)*s,820,'bandpass',420);
    if (outcome === 'tear') noise('debris',.055,.13,.016+.035*d,2600,'highpass');
  } else if (material === 'tin') {
    echo = .055 + ring * .045;
    noise('contact',0,.016,.025+.12*s,3500,'highpass');
    const rough = outcome === 'perforate' || outcome === 'split';
    tone('body',.002,.10+.13*ring,.022+.075*s,460,rough?210:350);
    tone('ring',.005,rough ? .045+.09*ring : .13+.27*ring,(.012+.043*s)*ring,1720,rough?1320:1680);
    if (outcome !== 'plink' && outcome !== 'thud') noise('rupture',.015,rough?.17:.085,.025+(rough?.12:.055)*s,rough?1550:2300,'bandpass',rough?620:1250);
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
    if (outcome !== 'thud') noise('rupture',.009,outcome==='split'?.23:outcome==='perforate'?.11:.045,.025+.11*s,outcome==='split'?750:1650,'bandpass',outcome==='split'?310:900);
    if (outcome === 'perforate' || outcome === 'split') noise('debris',.04,.075+.15*debris,.015+.055*d,2400,'highpass');
  } else if (material === 'concrete') {
    noise('contact',0,.038,.04+.14*s,720,'bandpass');
    tone('body',.003,.052,.014+.045*s,125,72);
    if (outcome !== 'thud') noise('fracture',.009,outcome==='shatter'?.19:outcome==='crack'?.11:.04,.027+.12*s,1900,'bandpass',850);
    if (outcome === 'shatter' || outcome === 'crack') {
      noise('debris',.045,.12+.18*debris,.018+.07*d,1100,'bandpass',420);
      noise('debris',.13,.075,.009+.03*d,2800,'highpass');
    }
  } else if (material === 'water') {
    const burst = outcome === 'burst';
    tone('container',0,.045+.035*impulse,.012+.04*s,240,105);
    noise('contact',0,.023,.015+.085*s,1800,'bandpass');
    if (outcome !== 'thud') {
      noise('fluid',.012,burst?.38:.24,(burst?.07:.018)+(burst?.20:.04)*s,burst?850:450,'lowpass',burst?2400:1400);
      tone('bubble',burst?.12:.08,.075,.007+(burst?.025:.012)*s,380,190);
      tone('bubble',burst?.26:.20,.095,.005+(burst?.017:.009)*s,230,400);
      if (burst) noise('splash',.055,.27,.025+.085*d,3600,'highpass');
    }
  } else noise('contact',0,.05+.065*strength,.025+.10*s,430,'lowpass',220);

  const bounded = layers.filter(layer => layer.gain > .00001).map(layer => ({...layer,gain:clamp(layer.gain,0,.48)}));
  return {weaponId:`impact-${material}-${outcome}`,variation,material,outcome,strength,ring,perforated:Boolean(contact.perforated),destroyed:Boolean(contact.destroyed),layers:bounded,duration:Math.max(...bounded.map(layer=>layer.at+layer.duration))+.012,echo};
}
