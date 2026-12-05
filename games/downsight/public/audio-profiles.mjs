/** Authored procedural layers and fallback sounds. Recorded layers are declared
 * separately in audio-samples.mjs. These are game sound designs, not measured models.
 * Every roster entry has its own report; a caliber family is never a fallback.
 * Times are seconds relative to the event. No game state changes happen here. */

import {createReportDetailLayers,getAcousticDetail} from './acoustic-signatures.mjs';

const noise = (at, duration, gain, frequency, filter = 'bandpass', q = .65, role = 'report', endFrequency = frequency) =>
  ({kind: 'noise', at, duration, gain, frequency, endFrequency, filter, q, role});
const tone = (at, duration, gain, frequency, endFrequency, role = 'body', wave = 'sine') =>
  ({kind: 'tone', at, duration, gain, frequency, endFrequency, wave, role});
const mechanism = (action, feed, material, clickFrequency, scrapeFrequency, bodyFrequency, gain, rate = 1) =>
  ({action, feed, material, clickFrequency, scrapeFrequency, bodyFrequency, gain, rate});
const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

export const WEAPON_AUDIO_PROFILES = freeze({
  'red-ryder': {
    description: 'A small spring snap, a woody knock and a brief puff of air.',
    echo: .035,
    reflections: {canopy:.055,landscape:.025},
    mechanical: mechanism('lever', 'reservoir', 'light wood and spring steel', 3200, 1750, 480, .62, .85),
    shot: [
      noise(0, .012, .075, 3300, 'bandpass', 1.2),
      tone(.001, .048, .043, 410, 300, 'mechanism', 'triangle'),
      noise(.006, .045, .055, 1250, 'highpass', .5, 'tail', 800),
      tone(.008, .034, .028, 185, 145),
      tone(.019, .057, .012, 920, 850, 'mechanism'),
    ],
  },
  'ruger-1022': {
    description: 'A firm, sharp rimfire crack followed by two light receiver ticks.',
    echo: .11,
    reflections: {canopy:.39,landscape:.31},
    mechanical: mechanism('semi', 'magazine', 'light receiver and rotary magazine', 2900, 1550, 640, .8, .82),
    shot: [
      noise(0, .037, .245, 2600, 'bandpass', .58, 'report', 1750),
      noise(.002, .012, .085, 4800, 'highpass', .5),
      tone(.002, .073, .073, 220, 125),
      noise(.008, .089, .09, 1150, 'lowpass', .7, 'tail', 620),
      noise(.032, .012, .056, 3100, 'bandpass', 2.1, 'mechanism'),
      tone(.047, .021, .017, 1050, 990, 'mechanism'),
    ],
  },
  cz457: {
    description: 'A fine, bright crack with a clean airy decay and no cycling rattle.',
    echo: .14,
    reflections: {canopy:.43,landscape:.39},
    mechanical: mechanism('bolt', 'magazine', 'small polished steel bolt', 3750, 2100, 790, .76, .88),
    shot: [
      noise(0, .019, .225, 3900, 'highpass', .5),
      noise(.001, .043, .13, 1900, 'bandpass', 1.1, 'report', 2600),
      tone(.003, .055, .052, 280, 160),
      noise(.014, .17, .092, 2200, 'bandpass', .48, 'tail', 950),
    ],
  },
  glock17: {
    description: 'A tight, bright snap with a compact body and a quick slide tap.',
    echo: .16,
    reflections: {canopy:.44,landscape:.28},
    mechanical: mechanism('semi', 'magazine', 'polymer frame and light slide', 3100, 1900, 580, .94, .86),
    shot: [
      noise(0, .042, .35, 3200, 'bandpass', .62, 'report', 2100),
      noise(.001, .014, .12, 5100, 'highpass', .5),
      tone(.003, .103, .12, 195, 93),
      noise(.007, .115, .17, 1250, 'lowpass', .65, 'tail', 650),
      noise(.026, .016, .07, 2800, 'bandpass', 1.8, 'mechanism'),
      tone(.047, .024, .024, 920, 820, 'mechanism'),
    ],
  },
  m1911: {
    description: 'A warm low bark, a rounded thump and a weighty steel slide clack.',
    echo: .19,
    reflections: {canopy:.49,landscape:.34},
    mechanical: mechanism('semi', 'magazine', 'heavy blued steel', 2100, 980, 360, 1.14, 1.13),
    shot: [
      noise(0, .061, .34, 1550, 'bandpass', .58, 'report', 1050),
      noise(.002, .026, .09, 3500, 'highpass', .55),
      tone(.004, .195, .17, 135, 62),
      noise(.008, .21, .22, 780, 'lowpass', .7, 'tail', 360),
      noise(.054, .029, .10, 1650, 'bandpass', 1.65, 'mechanism'),
      tone(.068, .048, .035, 490, 390, 'mechanism', 'triangle'),
    ],
  },
  glock22: {
    description: 'An abrupt, abrasive crack over a firm mid-low thump and a brisk slide knock.',
    echo: .17,
    reflections: {canopy:.47,landscape:.31},
    mechanical: mechanism('semi', 'magazine', 'polymer frame and firm slide', 2650, 1550, 470, 1.04, .95),
    shot: [
      noise(0, .019, .24, 4500, 'highpass', .5),
      noise(.003, .073, .36, 2350, 'bandpass', .48, 'report', 1400),
      tone(.004, .145, .15, 165, 69),
      noise(.008, .125, .19, 950, 'lowpass', .7, 'tail', 510),
      noise(.013, .041, .065, 3800, 'bandpass', 1.4),
      noise(.037, .02, .082, 2450, 'bandpass', 1.5, 'mechanism'),
      tone(.057, .031, .027, 740, 620, 'mechanism'),
    ],
  },
  remington700: {
    description: 'A cutting front crack, a focused low punch and a long, clean outdoor tail.',
    echo: .28,
    reflections: {canopy:.82,landscape:.96},
    mechanical: mechanism('bolt', 'magazine', 'smooth steel bolt and composite stock', 2850, 1250, 420, 1.02, 1.02),
    shot: [
      noise(0, .018, .22, 5200, 'highpass', .5),
      noise(.002, .071, .43, 3200, 'bandpass', .63, 'report', 1900),
      tone(.004, .25, .19, 128, 49),
      noise(.012, .34, .23, 1100, 'lowpass', .62, 'tail', 280),
      noise(.021, .13, .08, 2700, 'bandpass', .5, 'tail', 1100),
    ],
  },
  winchester94: {
    description: 'A woody midrange bark with a short, rounded rolling finish.',
    echo: .21,
    reflections: {canopy:.68,landscape:.72},
    mechanical: mechanism('lever', 'tube', 'walnut and linked steel lever', 1850, 1050, 340, 1.03, 1.03),
    shot: [
      noise(0, .06, .36, 1450, 'bandpass', .65, 'report', 1050),
      noise(.001, .015, .105, 3700, 'highpass', .55),
      tone(.005, .17, .18, 174, 72),
      noise(.009, .23, .24, 720, 'lowpass', .8, 'tail', 350),
      noise(.018, .073, .105, 980, 'bandpass', 1.15, 'body', 680),
    ],
  },
  garand: {
    description: 'A broad, chesty report with a metallic receiver chatter after the crack.',
    echo: .27,
    reflections: {canopy:.84,landscape:.91},
    mechanical: mechanism('semi', 'clip', 'long steel receiver and walnut', 2300, 1120, 390, 1.14, 1.1),
    shot: [
      noise(0, .08, .42, 2200, 'bandpass', .54, 'report', 1350),
      noise(.001, .024, .14, 4200, 'highpass', .55),
      tone(.004, .235, .20, 146, 52),
      noise(.01, .29, .22, 950, 'lowpass', .65, 'tail', 310),
      noise(.036, .033, .105, 1900, 'bandpass', 1.8, 'mechanism'),
      tone(.055, .049, .033, 630, 545, 'mechanism', 'triangle'),
      noise(.078, .02, .064, 2800, 'bandpass', 2.0, 'mechanism'),
    ],
  },
  mosin: {
    description: 'A hard tearing crack with a hollow low boom and a rough, lingering tail.',
    echo: .31,
    reflections: {canopy:.95,landscape:1.08},
    mechanical: mechanism('bolt', 'stripper', 'long rough steel action', 1680, 780, 280, 1.19, 1.23),
    shot: [
      noise(0, .023, .23, 4600, 'highpass', .5),
      noise(.003, .126, .45, 1850, 'bandpass', .53, 'report', 780),
      tone(.004, .37, .205, 99, 39),
      noise(.012, .43, .25, 650, 'lowpass', .9, 'tail', 200),
      noise(.024, .063, .12, 3200, 'bandpass', 1.15, 'report', 1550),
      tone(.018, .11, .045, 255, 175, 'body', 'triangle'),
    ],
  },
  barrett: {
    description: 'A sharp pressure slap, a deep rolling concussion and a heavy action clunk.',
    echo: .34,
    reflections: {canopy:1.02,landscape:1.20},
    mechanical: mechanism('semi', 'magazine', 'large reciprocating steel action', 1420, 680, 235, 1.36, 1.18),
    shot: [
      noise(0, .038, .31, 3800, 'highpass', .48),
      noise(.003, .105, .48, 1900, 'bandpass', .5, 'report', 950),
      tone(.006, .49, .25, 80, 29),
      noise(.012, .51, .31, 640, 'lowpass', .7, 'tail', 160),
      noise(.026, .185, .16, 1250, 'bandpass', .6, 'body', 430),
      noise(.092, .058, .12, 1250, 'bandpass', 1.1, 'mechanism'),
      tone(.119, .08, .048, 310, 205, 'mechanism', 'triangle'),
      noise(.065, .29, .12, 180, 'lowpass', .75, 'tail', 80),
    ],
  },
  boys: {
    description: 'A hard metallic onset over a broad low bellow and a slow coarse decay.',
    echo: .38,
    reflections: {canopy:1.06,landscape:1.24},
    mechanical: mechanism('bolt', 'magazine', 'massive steel bolt', 1150, 530, 170, 1.44, 1.32),
    shot: [
      noise(0, .013, .27, 5100, 'highpass', .5),
      noise(.002, .165, .49, 1200, 'bandpass', .6, 'report', 620),
      tone(.007, .64, .265, 61, 25),
      noise(.009, .67, .34, 420, 'lowpass', .82, 'tail', 125),
      noise(.019, .071, .165, 2700, 'bandpass', 1.2, 'body', 1550),
      tone(.013, .17, .06, 205, 105, 'body', 'triangle'),
      noise(.045, .36, .135, 760, 'bandpass', .55, 'tail', 220),
    ],
  },
  m249: {
    description: 'A clipped, bright crack and a dry bolt chatter that stay separate in a burst.',
    echo: .13,
    reflections: {canopy:.64,landscape:.59},
    mechanical: mechanism('auto', 'belt', 'stamped steel receiver and linked belt', 3400, 1400, 520, 1.13, .94),
    shot: [
      noise(0, .027, .345, 4100, 'bandpass', .55, 'report', 2400),
      noise(.001, .011, .105, 5800, 'highpass', .5),
      tone(.003, .069, .11, 200, 90),
      noise(.007, .1, .13, 1200, 'lowpass', .65, 'tail', 440),
      noise(.031, .015, .09, 2800, 'bandpass', 1.8, 'mechanism'),
      tone(.052, .018, .027, 1180, 1040, 'mechanism', 'triangle'),
    ],
  },
  'brown-bess': {
    description: 'A coarse low blast with a grainy rush and uneven crackling decay.',
    echo: .26,
    reflections: {canopy:.73,landscape:.86},
    mechanical: mechanism('muzzle', 'muzzle', 'flint lock, brass and long wood', 2850, 750, 320, .88, 1.2),
    shot: [
      noise(0, .024, .08, 3400, 'bandpass', 1.6, 'mechanism'),
      noise(.002, .28, .43, 850, 'bandpass', .55, 'report', 390),
      tone(.006, .34, .19, 121, 37),
      noise(.008, .56, .28, 520, 'lowpass', .68, 'tail', 170),
      noise(.034, .115, .12, 1900, 'bandpass', .6, 'report', 820),
      noise(.073, .056, .065, 2500, 'bandpass', 1.2, 'tail', 1400),
      noise(.147, .079, .048, 1400, 'highpass', .5, 'tail', 900),
      noise(.215, .12, .035, 1150, 'bandpass', .6, 'tail', 530),
    ],
  },
  remington870: {
    description: 'A wide, chesty boom with a ragged front edge and a fast bass roll-off.',
    echo: .24,
    reflections: {canopy:.74,landscape:.77},
    mechanical: mechanism('pump', 'tube', 'ribbed wood fore-end and steel bars', 1750, 950, 310, 1.2, 1.08),
    shot: [
      noise(0, .041, .20, 2900, 'highpass', .55),
      noise(.003, .14, .43, 1120, 'bandpass', .48, 'report', 510),
      tone(.004, .24, .205, 138, 45),
      noise(.009, .285, .28, 780, 'lowpass', .82, 'tail', 210),
      noise(.014, .073, .13, 2300, 'bandpass', .7, 'body', 1000),
      tone(.011, .095, .04, 290, 180, 'body', 'triangle'),
    ],
  },
  akm: {
    description:'A rough, forward crack with a compact bass kick and a coarse carrier rattle between reports.',
    echo:.25,reflections:{canopy:.77,landscape:.76},
    mechanical:mechanism('auto','magazine','stamped receiver, long carrier and curved steel magazine',2050,1050,350,1.12,1.06),
    shot:[
      noise(0,.026,.39,2850,'bandpass',.6,'report',1600),
      noise(.001,.012,.15,4800,'highpass',.5),
      tone(.004,.102,.14,175,72),
      noise(.007,.135,.15,950,'lowpass',.75,'tail',360),
      noise(.042,.019,.074,2100,'bandpass',1.5,'mechanism',1450),
      tone(.066,.035,.025,680,500,'mechanism','triangle'),
    ],
  },
  mp5: {
    description:'A quick, close nine-millimeter snap with a light internal bolt chatter and a tightly clipped decay.',
    echo:.16,reflections:{canopy:.44,landscape:.32},
    mechanical:mechanism('auto','magazine','compact roller action and left charging handle',3550,1750,690,.93,.84),
    shot:[
      noise(0,.020,.31,3400,'bandpass',.7,'report',2400),
      tone(.002,.058,.095,235,120),
      noise(.006,.068,.105,1650,'lowpass',.62,'tail',680),
      noise(.025,.012,.055,3550,'bandpass',1.7,'mechanism',2650),
      noise(.041,.018,.032,1800,'bandpass',1.1,'mechanism',1300),
      tone(.051,.020,.018,1100,900,'mechanism'),
    ],
  },
  fal: {
    description:'A broad battle-rifle crack, a weighty low punch and a fast carrier clack followed by a rolling outdoor return.',
    echo:.30,reflections:{canopy:.89,landscape:1.02},
    mechanical:mechanism('semi','magazine','long steel receiver, tilting bolt and left charging handle',2350,1210,405,1.17,1.04),
    shot:[
      noise(0,.022,.21,4700,'highpass',.5),
      noise(.004,.088,.43,2700,'bandpass',.56,'report',1250),
      tone(.005,.215,.17,137,52),
      noise(.011,.265,.21,950,'lowpass',.69,'tail',290),
      noise(.047,.026,.092,2050,'bandpass',1.8,'mechanism',1350),
      tone(.079,.044,.028,575,390,'mechanism','triangle'),
    ],
  },
  trg42: {
    description:'A sharp magnum crack over a sustained low pressure body, then strong separated returns from downrange.',
    echo:.35,reflections:{canopy:.97,landscape:1.16},
    mechanical:mechanism('bolt','magazine','long smooth magnum bolt and rigid chassis',2680,1080,315,1.23,1.17),
    shot:[
      noise(0,.017,.24,5600,'highpass',.5),
      noise(.002,.094,.46,3450,'bandpass',.6,'report',1700),
      tone(.007,.315,.19,113,43),
      noise(.015,.41,.24,800,'lowpass',.72,'tail',210),
      noise(.031,.17,.07,2500,'bandpass',.55,'tail',1050),
    ],
  },
  marlin1895: {
    description:'A blunt, chesty big-bore bark with a thick low roll and a separate weighty lever-and-cartridge gesture.',
    echo:.28,reflections:{canopy:.80,landscape:.88},
    mechanical:mechanism('lever','tube','large lever action, loading gate and walnut stock',1640,840,265,1.22,1.14),
    shot:[
      noise(0,.020,.12,3400,'highpass',.55),
      noise(.002,.11,.40,1180,'bandpass',.63,'report',650),
      tone(.006,.29,.22,102,42),
      noise(.013,.35,.26,650,'lowpass',.8,'tail',230),
      noise(.026,.09,.08,1450,'bandpass',.8,'body',670),
    ],
  },
  'lahti-l39': {
    description:'A sharp brake slap opens into a layered low cannon report, coarse gas roll, spring-loaded receiver slam and a long terrain return.',
    echo:.39,reflections:{canopy:1.15,landscape:1.25},
    mechanical:mechanism('semi','magazine','heavy receiver, large top magazine and charging crank',1180,470,151,1.55,1.46),
    shot:[
      noise(0,.018,.28,5300,'highpass',.55),
      noise(.003,.149,.44,1430,'bandpass',.52,'report',620),
      tone(.006,.72,.23,57,24),
      noise(.012,.70,.31,510,'lowpass',.8,'tail',120),
      noise(.024,.109,.15,2850,'bandpass',.73,'body',1150),
      noise(.125,.068,.13,930,'bandpass',1.4,'mechanism',480),
      tone(.177,.121,.063,239,117,'mechanism','triangle'),
      noise(.219,.241,.066,420,'lowpass',.7,'tail',155),
    ],
  },
  xm109: {
    description:'A broad pressure thump, tearing muzzle-front crack, two-stage gas collapse and a slow steel carrier knock leave a deep rolling return.',
    echo:.4,reflections:{canopy:1.20,landscape:1.25},
    mechanical:mechanism('semi','magazine','large prototype receiver and heavy cartridge magazine',940,410,125,1.61,1.51),
    shot:[
      noise(0,.031,.25,4300,'highpass',.53),
      noise(.004,.193,.47,1070,'bandpass',.57,'report',420),
      tone(.008,.84,.25,49,22),
      noise(.015,.81,.33,370,'lowpass',.77,'tail',100),
      noise(.027,.154,.17,1990,'bandpass',.59,'body',620),
      noise(.156,.093,.14,780,'bandpass',1.1,'mechanism',330),
      tone(.201,.142,.069,187,96,'mechanism','triangle'),
      noise(.285,.315,.055,530,'bandpass',.63,'tail',190),
    ],
  },
  'kestrel-coil': {
    description:'An inharmonic induction snap splits over a dense low impulse; a charged rail zing decays through a textured capacitor discharge and cooling contactor chatter.',
    echo:.26,reflections:{canopy:.88,landscape:1.05},
    mechanical:mechanism('bolt','magazine','induction sled, locking contactor and insulated slug cassette',3980,1660,461,1.07,1.22),
    shot:[
      noise(0,.022,.38,6800,'highpass',.6,'report',3200),
      noise(.003,.086,.33,2700,'bandpass',1.2,'report',1450),
      tone(.003,.267,.15,187,56),
      tone(.008,.219,.047,1723,1109,'energy'),
      tone(.013,.161,.034,2891,1837,'energy'),
      noise(.027,.381,.075,4300,'bandpass',.78,'energy',920),
      noise(.132,.166,.036,780,'lowpass',.9,'tail',350),
      tone(.039,.345,.028,537,271,'energy','triangle'),
    ],
  },
  'helios-plasma': {
    description:'A dense ignition clap grows into an uneven plasma roar with low chamber resonance, a fizzing thermal wake and a falling cooling-valve hiss.',
    echo:.32,reflections:{canopy:.91,landscape:.92},
    mechanical:mechanism('semi','magazine','ceramic chamber, pressure seal and insulated cartridge carrier',1570,690,217,1.11,1.27),
    shot:[
      noise(0,.027,.28,3900,'highpass',.5),
      {...noise(.006,.284,.39,1150,'bandpass',.58,'report',470),attack:.012,hold:.045},
      tone(.009,.55,.20,119,31),
      {...noise(.041,.692,.13,2350,'bandpass',.8,'energy',440),attack:.018,hold:.052},
      tone(.022,.241,.051,383,157,'energy','triangle'),
      noise(.117,.384,.062,5400,'highpass',.65,'energy',1600),
      noise(.192,.49,.079,630,'lowpass',.9,'tail',170),
      noise(.075,.047,.067,1370,'bandpass',1.4,'mechanism',710),
    ],
  },
  'vesper-sonic': {
    description:'A physical pressure slap and detuned resonator body expand into a throbbing broadband wash, chamber rebound and a slow, granular pressure release.',
    echo:.36,reflections:{canopy:1.08,landscape:1.13},
    mechanical:mechanism('pump','magazine','sliding pressure shroud, tuned chamber and six-cell cassette',1310,580,183,1.19,1.34),
    shot:[
      noise(0,.041,.32,2400,'bandpass',.61,'report',950),
      {...noise(.005,.211,.37,540,'lowpass',.65,'report',170),attack:.004,hold:.015},
      tone(.007,.73,.19,81,27),
      tone(.011,.44,.071,159,61,'energy'),
      tone(.019,.365,.044,247,97,'energy'),
      {...noise(.038,.614,.091,930,'bandpass',1.5,'energy',230),attack:.022,hold:.042},
      noise(.147,.355,.055,1780,'bandpass',.6,'tail',560),
      tone(.089,.42,.028,397,139,'energy','triangle'),
    ],
  },
});

const VARIATIONS = freeze([
  {pitch: 1, gain: 1, time: 1},
  {pitch: .982, gain: .96, time: 1.025},
  {pitch: 1.021, gain: 1.025, time: .985},
  {pitch: .991, gain: 1.012, time: 1.012},
]);
function variant(value) {
  const number = Number(value);
  const index = Number.isFinite(number) ? Math.trunc(number) : 0;
  return VARIATIONS[((index % VARIATIONS.length) + VARIATIONS.length) % VARIATIONS.length];
}
export function getWeaponAudioProfile(weaponOrId) {
  const id = typeof weaponOrId === 'string' ? weaponOrId : weaponOrId?.id;
  return Object.hasOwn(WEAPON_AUDIO_PROFILES, id) ? WEAPON_AUDIO_PROFILES[id] : null;
}
function makePlan(weaponOrId, layers, echo, description, variation) {
  const v = variant(variation);
  const varied = layers.map(layer => ({
    ...layer,
    at: layer.at * v.time,
    duration: layer.duration * v.time,
    gain: layer.gain * v.gain,
    frequency: layer.frequency * v.pitch,
    endFrequency: layer.endFrequency * v.pitch,
    ...(layer.attack == null ? {} : {attack:layer.attack * v.time}),
    ...(layer.hold == null ? {} : {hold:layer.hold * v.time}),
  }));
  return {
    weaponId: typeof weaponOrId === 'string' ? weaponOrId : weaponOrId.id,
    variation: ((Number.isFinite(Number(variation)) ? Math.trunc(Number(variation)) : 0) % 4 + 4) % 4,
    layers: varied,
    echo,
    duration: Math.max(...varied.map(layer => layer.at + layer.duration)),
    description,
  };
}
export function createShotPlan(weaponOrId, {variation = 0} = {}) {
  const profile = getWeaponAudioProfile(weaponOrId);
  if (!profile) return null;
  const id = typeof weaponOrId === 'string' ? weaponOrId : weaponOrId.id;
  // The old mix placed even an unprotected rimfire near its handling sounds.
  // These are relative game-mix gains, never a real SPL or equipment rating.
  const gain = ({'red-ryder':1,'ruger-1022':2.5,cz457:2.5,glock17:1.45,m1911:1.6,glock22:1.55,remington700:1.65,winchester94:1.6,garand:1.65,mosin:1.7,barrett:2.15,boys:3.1,m249:1.6,'brown-bess':3.25,remington870:1.65,akm:3.63,mp5:4.65,fal:1.75,trg42:1.95,marlin1895:1.75,'lahti-l39':3.15,xm109:3.1,'kestrel-coil':2.15,'helios-plasma':2.45,'vesper-sonic':2.6})[id];
  const layers = profile.shot.map(layer => ({...layer, gain:layer.gain * (layer.role === 'mechanism' ? 1.18 : gain)}));
  // A low pressure body adds weight below a recorded report. It is deliberately
  // not another broadband gunshot or a second copy of the original transient.
  const concussion = ({remington700:[.68,.055,145,58,.029,360],garand:[.58,.058,140,52,.031,340],mosin:[.79,.082,96,36,.042,260],fal:[.70,.070,128,46,.040,300],trg42:[.96,.13,94,33,.067,230],marlin1895:[.64,.070,92,33,.030,225],barrett:[.99,.18,74,29,.12,230],boys:[1.27,.24,59,24,.17,185],'brown-bess':[.98,.18,112,34,.15,360]})[id];
  if (concussion) {
    const [duration,body,start,end,air,cutoff] = concussion;
    layers.push(tone(.007,duration,body,start,end,'concussion'));
    layers.push(noise(.016,duration*.82,air,cutoff,'lowpass',.62,'concussion',cutoff*.38));
  }
  layers.push(...createReportDetailLayers(id));
  const plan = makePlan(weaponOrId,layers,profile.echo,profile.description,variation);
  plan.reportGain = gain;
  plan.reflections = {...profile.reflections};
  return plan;
}

/** A mechanical sound belongs to the weapon that emitted the event. Partial
 * actions have partial sound gestures: opening never includes the closing clack,
 * and a manual firearm report never silently adds a pump/bolt/lever cycle. */
export function createMechanicalPlan(weaponOrId, type, {variation = 0, event = {}} = {}) {
  const profile = getWeaponAudioProfile(weaponOrId);
  if (!profile) return null;
  if (type && typeof type === 'object') {event = {...type, ...event}; type = type.type && type.type !== 'mechanical' ? type.type : type.action;}
  const id = typeof weaponOrId === 'string' ? weaponOrId : weaponOrId.id;
  const m = profile.mechanical;
  const layers = [];
  const click = (at, gain = .09, frequency = m.clickFrequency, body = true) => {
    layers.push(noise(at, .019 * m.rate, gain * m.gain, frequency, 'bandpass', 1.6, 'mechanism'));
    if (body) layers.push(tone(at + .002, .029 * m.rate, gain * .22 * m.gain, m.bodyFrequency, m.bodyFrequency * .78, 'mechanism', 'triangle'));
  };
  const scrape = (at, duration, gain = .055, frequency = m.scrapeFrequency) =>
    layers.push(noise(at, duration, gain * m.gain, frequency, 'bandpass', .85, 'mechanism', frequency * .7));
  const open = (at, pace = 1) => {
    if(id==='lahti-l39'){
      click(at,.10,1170);scrape(at+.035*pace,.145*pace,.09,480);click(at+.114*pace,.037,1830,false);scrape(at+.165*pace,.092*pace,.064,640);click(at+.27*pace,.079,870);
    }else if(id==='xm109'){
      click(at,.096,950);scrape(at+.031*pace,.177*pace,.085,410);click(at+.22*pace,.09,710);click(at+.254*pace,.026,1670,false);
    }else if(id==='akm'){
      click(at,.082,1700);scrape(at+.025*pace,.135*pace,.078,940);click(at+.178*pace,.066,2280,false);
    }else if(id==='mp5'){
      click(at,.052,3650,false);scrape(at+.018*pace,.115*pace,.041,1950);click(at+.148*pace,.043,2850);click(at+.177*pace,.018,4400,false);
    }else if(id==='fal'){
      click(at,.068,2550);scrape(at+.022*pace,.097*pace,.066,1180);click(at+.139*pace,.058,1830,false);
    }else if (m.action === 'bolt') {
      click(at, .075); scrape(at + .034 * pace, .105 * pace); click(at + .145 * pace, .052, m.clickFrequency * .73, false);
    } else if (m.action === 'pump') {
      click(at, .092, m.clickFrequency * .82); scrape(at + .017 * pace, .13 * pace, .095); click(at + .151 * pace, .073, m.clickFrequency * 1.3, false);
    } else if (m.action === 'lever') {
      click(at, .072); scrape(at + .027 * pace, .1 * pace, .055); click(at + .119 * pace, .055, m.clickFrequency * 1.45, false);
    } else {
      click(at, .07); scrape(at + .014 * pace, .078 * pace, .06); click(at + .095 * pace, .055, m.clickFrequency * .8, false);
    }
  };
  const close = (at, pace = 1) => {
    if(id==='lahti-l39'){scrape(at,.12*pace,.092,720);click(at+.143*pace,.154,1110);click(at+.192*pace,.035,1910,false);}
    else if(id==='xm109'){scrape(at,.153*pace,.096,610);click(at+.169*pace,.162,880);click(at+.212*pace,.042,1390,false);}
    else if(id==='akm'){scrape(at,.081*pace,.067,1250);click(at+.089*pace,.125,1880);click(at+.12*pace,.024,3100,false);}
    else if(id==='mp5'){scrape(at,.036*pace,.042,2450);click(at+.043*pace,.092,3350);click(at+.065*pace,.022,4100,false);}
    else if(id==='fal'){scrape(at,.058*pace,.055,1460);click(at+.066*pace,.12,2500);}
    else{
      scrape(at, (m.action === 'pump' ? .105 : m.action === 'bolt' ? .085 : .057) * pace, m.action === 'pump' ? .08 : .048);
      click(at + (m.action === 'pump' ? .109 : m.action === 'bolt' ? .093 : .065) * pace, .12, m.clickFrequency * 1.11);
    }
  };
  switch (type) {
    case 'clip':
      if (m.feed !== 'clip') return null;
      click(0, .055, 3400, false);
      layers.push(tone(.004, .48, .092, 1780, 1740, 'mechanism'));
      layers.push(tone(.006, .29, .047, 2680, 2620, 'mechanism'));
      layers.push(tone(.012, .16, .018, 3910, 3850, 'mechanism'));
      // The final-round ping follows the report and reciprocating action.
      if (event.afterShot) for (const layer of layers) layer.at += .085;
      break;
    case 'open':
      if (m.action === 'muzzle') return null;
      open(0, .88); break;
    case 'close':
      if (m.action === 'muzzle') return null;
      close(0, 1);
      if (event.chambered) scrape(.022, .042, .018, m.scrapeFrequency * 1.4);
      break;
    case 'cycle':
      if (m.action === 'muzzle') return null;
      open(0, m.rate);
      close((id==='akm'?.215:id==='mp5'?.210:id==='fal'?.195:m.action === 'bolt' ? .235 : m.action === 'pump' ? .195 : m.action === 'lever' ? .175 : .115) * m.rate, m.rate);
      if (event.chambered) scrape(.17 * m.rate, .045, .02, m.scrapeFrequency * 1.4);
      break;
    case 'load':
      if (m.feed === 'reservoir') {
        click(0, .035, 3100, false);
        for (const [at, frequency] of [[.035, 3900], [.076, 2700], [.123, 4500], [.169, 3200]]) click(at, .035, frequency, false);
        scrape(.02, .19, .022, 2700);
      } else if (m.feed === 'belt') {
        scrape(0, .13, .07, 1850); click(.075, .06, 3100, false); click(.15, .06, 2500, false); click(.26, .11, 1200); scrape(.31, .12, .04, 2200);
      } else if (m.feed === 'stripper') {
        scrape(0, .15, .06, 1950); click(.08, .045, 2800, false); click(.145, .045, 2300, false); click(.225, .07, 3200);
      } else if (m.feed === 'clip') {
        scrape(0, .095, .06); click(.08, .075, 2400); click(.145, .10, 1850);
      } else if (m.feed === 'tube') {
        scrape(0, .11, .045); click(.115, .072, m.clickFrequency * 1.35); layers.push(tone(.128, .045, .012, 1400, 1310, 'mechanism'));
      } else if (m.feed === 'muzzle') {
        scrape(0, .19, .032, 690); click(.16, .045, 950);
      } else {
        scrape(0, .09 * m.rate, .045, m.scrapeFrequency * .75); click(.095 * m.rate, .10, m.clickFrequency * .85);
        click(.137 * m.rate, .033, m.clickFrequency * 1.35, false);
      }
      break;
    case 'unload':
      click(0, .061, m.clickFrequency * 1.2); scrape(.023, m.feed === 'belt' ? .19 : .105, .043);
      if (m.feed === 'reservoir') {click(.06, .025, 3400, false); click(.12, .026, 4200, false);}
      else if (m.feed === 'stripper' || m.feed === 'tube') click(.115, .034, 2450, false);
      break;
    case 'eject':
      scrape(0, .075, .038); click(.079, .058, m.clickFrequency * 1.2); click(.14, .025, 3200, false); break;
    case 'single':
      scrape(0, .052, .026, m.scrapeFrequency * 1.3); click(.059, .056, m.clickFrequency * 1.35); break;
    case 'clear':
      click(0, .074); scrape(.045, .13, .07); click(.20, .07, m.clickFrequency * .76); click(.35, .105, m.clickFrequency * 1.13); break;
    case 'dryfire':
      // A blocked trigger has no hammer/striker drop. Keep this a quiet tactile
      // contact, distinct from the empty, cocked action's dry-fire sound.
      if (event.reason && event.reason !== 'empty') {
        click(0, .018, m.clickFrequency * .65, false);
        break;
      }
      click(0, .074, m.clickFrequency * 1.22);
      if (m.action === 'muzzle') scrape(.015, .065, .031, 2750);
      break;
    case 'jam':
    case 'blocked':
      click(0, type === 'blocked' ? .042 : .074, m.clickFrequency * 1.22);
      if (m.action === 'muzzle') scrape(.015, .065, .031, 2750);
      break;
    case 'powder':
      if (m.action !== 'muzzle') return null;
      scrape(0, .27, .029, 2100); scrape(.036, .18, .018, 3700); break;
    case 'ram':
      if (m.action !== 'muzzle') return null;
      scrape(0, .21, .047, 530); click(.215, .071, 780); scrape(.25, .19, .033, 900); break;
    case 'prime':
      if (m.action !== 'muzzle') return null;
      click(0, .043, 3250); scrape(.037, .13, .026, 2300); click(.18, .052, 2850, false); break;
    case 'maintain':
      scrape(0, .18, .023, 1800); scrape(.22, .17, .02, 1350); break;
    case 'inspect':
      scrape(0, event.inspecting === false ? .09 : .18, .017, event.inspecting === false ? 920 : 1350);
      click(event.inspecting === false ? .04 : .12, .022, m.clickFrequency * .72, false);
      if (event.inspecting !== false) scrape(.19, .11, .011, 820);
      break;
    case 'safety':
      // The simulator exposes a virtual safety on every gun. A Glock has no
      // separate user-operated selector to invent a large metal clack for.
      click(0, id.startsWith('glock') ? .016 : .045, m.clickFrequency * (event.safety === false ? 1.25 : 1.44), !id.startsWith('glock'));
      break;
    case 'aim':
      scrape(0, event.aiming === false ? .14 : .105, .013, event.aiming === false ? 880 : 1450);
      click(event.aiming === false ? .085 : .052, .012, m.clickFrequency * .68, false);
      break;
    case 'zoom':
      scrape(0, .055, .012, 1250); click(.025, .018, 2700, false); break;
    case 'steady':
      layers.push(noise(0, event.steady ? .17 : .29, .008, event.steady ? 950 : 650, 'bandpass', .55, 'foley', 480));
      break;
    case 'breath': {
      const phase = event.phase || 'hold', exhausted = phase === 'exhausted', release = phase === 'release' || exhausted, recovered = phase === 'recovered' || phase === 'recover';
      const duration = exhausted ? .72 : release ? .43 : recovered ? .29 : .32;
      const gain = exhausted ? .033 : release ? .019 : recovered ? .011 : .016;
      layers.push(noise(0,duration,gain,release?820:1250,'bandpass',.45,'breath',release?380:700));
      layers.push(noise(exhausted?.15:.045,duration*.62,gain*.38,release?380:2100,'lowpass',.5,'breath',release?190:1050));
      break;
    }
    case 'hearing': {
      // Cushions, headband flex and clothing movement; no artificial tinnitus.
      const on = event.worn !== false, duration = Math.max(.35,Math.min(1.25,Number(event.duration)||.75)), contact=duration*.65;
      layers.push(noise(0,on?.24:.20,.038,1150,'bandpass',.6,'foley',580));
      layers.push(noise(Math.max(.08,contact-.07),on?.17:.14,.026,on?480:1450,'lowpass',.65,'foley',on?210:700));
      layers.push(tone(contact,.055,.019,235,150,'foley','triangle'));
      click(contact+.035,.024,1800,false);
      break;
    }
    case 'binoculars': {
      const raising = event.raising !== false;
      layers.push(noise(0,raising?.21:.28,.025,raising?1100:720,'bandpass',.6,'foley',470));
      click(raising?.13:.20,.022,1450,false);
      layers.push(noise(raising?.22:.09,.12,.012,1700,'highpass',.55,'foley',900));
      break;
    }
    case 'binocular-zoom':
      scrape(0,.075,.017,1550);click(.034,.021,2250,false);break;
    case 'movement':
      layers.push(noise(0,.18,.018,850,'bandpass',.65,'foley',410));break;
    case 'step': {
      const gravel = event.surface === 'gravel';
      layers.push(noise(0, gravel ? .105 : .047, gravel ? .037 : .025, gravel ? 1750 : 1150, 'bandpass', .65, 'foley', gravel ? 800 : 700));
      layers.push(tone(.006, .065, .018, gravel ? 100 : 155, 65, 'foley'));
      if (gravel) layers.push(noise(.047, .09, .016, 3200, 'highpass', .7, 'foley', 1800));
      break;
    }
    case 'casing': {
      if (m.action === 'muzzle' || m.feed === 'reservoir' || event.ejected === 'empty') return null;
      const live = event.ejected === 'live', shell = m.action === 'pump', gravel = event.surface === 'gravel';
      const heavy = ['barrett','boys','trg42','marlin1895','lahti-l39','xm109'].includes(id), small = id === 'ruger-1022' || id === 'cz457';
      const base = ({'lahti-l39':1040,xm109:850,'kestrel-coil':2750,'helios-plasma':1690,'vesper-sonic':1210})[id] || (heavy ? 1450 : small ? 4550 : shell ? 1850 : 3200);
      const start = .36 + Math.max(0, Math.min(.25, Number(event.ejectionDelay) || 0));
      const taps = gravel ? [[0, .023], [.075, .009]] : [[0, .047], [.086, .023], [.153, .010]];
      for (const [at, gain] of taps) {
        layers.push(noise(start + at, shell || gravel ? .028 : .012, gain * (live ? .82 : 1), gravel ? 1450 : base, 'bandpass', 1.3, 'foley', base * .78));
        if (!gravel) layers.push(tone(start + at + .002, live || shell ? .024 : .058, gain * (live || shell ? .18 : .32), base * (live ? .62 : 1), base * (live ? .60 : .96), 'foley'));
      }
      break;
    }
    default:
      return null;
  }
  const acoustic = getAcousticDetail(id);
  if (acoustic?.mode !== 'ballistic' && ['open','close','cycle','load','unload','single'].includes(type)) {
    // These belong to the actual contact being performed. An open-only gesture
    // vents/unseats; it never contains the latch or charge cue of closing.
    const seating = ['close','cycle','load','single'].includes(type);
    const at = Math.max(0,...layers.map(layer=>layer.at+layer.duration)) * .72;
    if (acoustic.mode === 'coil') {
      layers.push(tone(at,.19,.013,seating?340:970,seating?970:340,'mechanism'));
      layers.push(noise(at+.016,.085,.022,3200,'bandpass',1.3,'mechanism',1800));
    } else if (acoustic.mode === 'plasma') {
      layers.push(noise(at,.23,.029,seating?620:1750,'bandpass',.7,'mechanism',seating?1380:480));
      layers.push(tone(at+.028,.09,.012,280,140,'mechanism'));
    } else {
      layers.push(noise(at,.21,.027,seating?410:870,'lowpass',.8,'mechanism',seating?930:220));
      layers.push(tone(at+.009,.17,.017,183,seating?268:79,'mechanism'));
    }
  }
  return makePlan(weaponOrId, layers, type === 'clip' ? .07 : .012, `${profile.description} ${type} gesture.`, variation);
}

/** Small contacts between the operation's recorded mechanical milestones.
 * Cues are emitted by the simulation as the hands reach, align and withdraw;
 * this function never schedules the rest of an operation ahead of game time. */
export function createHandlingCuePlan(weaponOrId, event = {}, {variation = 0} = {}) {
  const profile = getWeaponAudioProfile(weaponOrId);
  if (!profile) return null;
  const m = profile.mechanical, cue = event.cue || event.phase;
  const cloth = (duration, gain = .022, frequency = 900) => noise(0,duration,gain,frequency,'bandpass',.58,'foley',frequency*.48);
  const contact = (at = 0, gain = .03, frequency = m.clickFrequency*.75) => noise(at,.018,gain*m.gain,frequency,'bandpass',1.1,'foley',frequency*.82);
  let layers;
  switch (cue) {
    case 'grip': layers = [cloth(.10,.023,720),contact(.032,.018)]; break;
    case 'reach': layers = [cloth(.23,.022,1050)]; break;
    case 'align': layers = [cloth(.11,.012,620),contact(.055,.026,m.scrapeFrequency*1.45)]; break;
    case 'withdraw': layers = [cloth(.18,.019,850),contact(.09,.012,1500)]; break;
    case 'ram':
      if (m.action !== 'muzzle') return null;
      layers = [noise(0,.18,.043,520,'bandpass',.65,'foley',270),tone(.15,.07,.025,190,95,'foley')]; break;
    case 'feed': layers = [noise(0,.18,.035,1700,'bandpass',.8,'foley',950),contact(.05,.031,2600),contact(.13,.024,2050)]; break;
    case 'pour':
      if (m.action !== 'muzzle') return null;
      layers = [noise(0,.30,.031,2400,'bandpass',.6,'foley',1500),noise(.065,.24,.012,3900,'highpass',.6,'foley',2100)]; break;
    case 'prime':
      if (m.action !== 'muzzle') return null;
      layers = [contact(0,.022,3100),noise(.03,.13,.022,2300,'bandpass',.6,'foley',1600)]; break;
    default: return null;
  }
  return makePlan(weaponOrId,layers,.008,`${cue} contact during ${event.operationAction || event.action || 'handling'}.`,variation);
}
