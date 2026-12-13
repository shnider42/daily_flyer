/** Fictional clubs plus a fan-made Backyard Baseball roster. Engine ratings are game adaptations. */
import { BODY_TYPES, BATTING_STANCES, SWING_STYLES } from './player-styles.mjs?v=0.15.0';
const deepFreeze = value => { if (value && typeof value === 'object') { Object.freeze(value); for (const child of Object.values(value)) deepFreeze(child); } return value; };

/** Release locations describe a right-handed delivery; the engine mirrors x for a lefty. */
export const DELIVERIES = deepFreeze({
  classic: { id: 'classic', label: 'Classic windup', duration: .65, start: { x: -.32, y: 1.88, z: 18.44 } },
  highKick: { id: 'highKick', label: 'High leg kick', duration: .92, start: { x: -.38, y: 2.03, z: 18.25 } },
  compact: { id: 'compact', label: 'Compact stretch', duration: .48, start: { x: -.34, y: 1.82, z: 18.44 } },
  sidearm: { id: 'sidearm', label: 'Sidearm', duration: .58, start: { x: -.67, y: 1.23, z: 18.35 } },
  submarine: { id: 'submarine', label: 'Submarine', duration: .78, start: { x: -.73, y: .82, z: 18.35 } },
  seated: { id: 'seated', label: 'Seated delivery', duration: .56, start: { x: -.40, y: 1.12, z: 18.35 } },
});

// Arm strength, throwing accuracy and glove work are deliberately independent.
// A reliable fielder can still need two hops to reach the plate from deep left.
const CLUB_DEFENSE = {
  harbor: [[.68,.86,.87],[.56,.77,.85],[.94,.79,.81],[.58,.81,.86],[.84,.74,.79],[.45,.52,.52],[.82,.85,.84],[.28,.60,.71],[.59,.87,.90]],
  foundry: [[.74,.84,.84],[.78,.66,.82],[.53,.78,.83],[.39,.57,.53],[.61,.91,.88],[.90,.72,.79],[.85,.82,.86],[.56,.83,.87],[.32,.71,.76]],
  queens: [[.64,.88,.91],[.72,.82,.89],[.83,.79,.80],[.47,.82,.85],[.77,.86,.87],[.43,.57,.59],[.87,.84,.86],[.39,.76,.78],[.60,.90,.92]],
  rivets: [[.79,.92,.94],[.87,.84,.91],[.58,.89,.91],[.41,.64,.62],[.95,.79,.85],[.88,.88,.91],[.91,.90,.93],[.66,.84,.87],[.69,.93,.95]],
  seals: [[.64,.86,.89],[.77,.84,.93],[.69,.82,.83],[.49,.83,.84],[.81,.77,.82],[.40,.56,.55],[.79,.86,.85],[.50,.82,.88],[.57,.89,.91]],
  outlaws: [[.85,.73,.83],[.92,.68,.85],[.64,.78,.82],[.48,.54,.52],[.97,.70,.80],[.93,.69,.81],[.96,.74,.87],[.75,.62,.76],[.72,.83,.86]],
  evergreens: [[.72,.88,.91],[.83,.87,.94],[.88,.85,.91],[.58,.86,.85],[.82,.86,.88],[.41,.60,.62],[.86,.88,.89],[.77,.83,.90],[.68,.91,.92]],
  firebirds: [[.79,.72,.81],[.87,.73,.82],[.69,.79,.83],[.47,.55,.54],[.91,.71,.78],[.86,.73,.79],[.89,.76,.84],[.72,.70,.76],[.69,.82,.84]],
  tides: [[.70,.81,.86],[.84,.78,.87],[.88,.73,.81],[.55,.78,.79],[.82,.76,.80],[.43,.53,.56],[.86,.78,.85],[.82,.73,.81],[.64,.85,.88]],
  motors: [[.87,.87,.88],[.94,.79,.87],[.76,.82,.84],[.49,.57,.55],[.98,.82,.85],[.96,.85,.87],[.97,.88,.92],[.91,.77,.81],[.83,.86,.88]],
  voyageurs: [[.65,.92,.93],[.70,.88,.91],[.75,.86,.86],[.48,.84,.86],[.78,.87,.87],[.40,.57,.60],[.82,.91,.92],[.57,.84,.87],[.62,.93,.94]],
};
// These are original clubs. Team colors, styles and ratings are game designs.
export const CLUB_STYLES = deepFreeze({
  harbor:{shortName:'HARBOR',mark:'H',cap:'#173f62',jersey:'#dfebf0',trim:'#b43a43',pants:'#e4e7e2',uniformStyle:'piping',offset:0,description:'Contact and balance, with a powerful right-field arm.'},
  foundry:{shortName:'FOUNDRY',mark:'F',cap:'#542f35',jersey:'#a83f48',trim:'#f3e4cb',pants:'#d9d4ca',uniformStyle:'shoulders',offset:3,description:'Middle-order power with a deep, varied bullpen.'},
  backyard:{shortName:'KIDS',mark:'B',cap:'#345b8c',jersey:'#ead05d',trim:'#f6ecd4',description:'The Backyard cast, with adapted playable ratings.'},
  queens:{shortName:'COMETS',mark:'Q',cap:'#174997',jersey:'#f0eee4',trim:'#e87936',pants:'#e9e8e0',uniformStyle:'pinstripes',offset:5,description:'Quick contact hitters, sure middle infielders, and patient pitching.'},
  rivets:{shortName:'RIVETS',mark:'P',cap:'#24272a',jersey:'#272b2d',trim:'#e9bd49',pants:'#deded8',uniformStyle:'shoulders',offset:7,description:'Strong gloves, accurate throws, and a heavy-hitting heart of the order.'},
  seals:{shortName:'SEALS',mark:'S',cap:'#153d44',jersey:'#eee2c9',trim:'#dc693b',pants:'#e8dfce',uniformStyle:'chestband',offset:2,description:'The fastest club: gap hitters and rangy outfielders, with less home-run power.'},
  outlaws:{shortName:'OUTLAWS',mark:'A',cap:'#492d49',jersey:'#d6b77a',trim:'#492d49',pants:'#e0d6c0',uniformStyle:'piping',offset:8,description:'Big swings and big outfield arms; command and accuracy take more care.'},
  evergreens:{shortName:'EVERGREENS',mark:'E',cap:'#153f35',jersey:'#dce5db',trim:'#97bf72',pants:'#dde1d7',uniformStyle:'piping',offset:4,homeParkId:'cascade',description:'Sure outfield gloves and durable, accurate pitching; built for gaps more than home runs.'},
  firebirds:{shortName:'FIREBIRDS',mark:'P',cap:'#6b2b32',jersey:'#f3d5ab',trim:'#41a6a0',pants:'#e6d6c0',uniformStyle:'shoulders',offset:1,homeParkId:'mesa',description:'Power throughout the order and strong arms; less forgiving contact and uneven gloves.'},
  tides:{shortName:'TIDES',mark:'M',cap:'#123f50',jersey:'#e26d76',trim:'#82ddd3',pants:'#e4eae7',uniformStyle:'chestband',offset:6,homeParkId:'tidewater',description:'Quick baserunners, lively outfield arms and versatile bats; throwing accuracy takes care.'},
  motors:{shortName:'MOTORS',mark:'D',cap:'#142942',jersey:'#263d59',trim:'#ef8a3c',pants:'#d0d5d8',uniformStyle:'pinstripes',offset:0,description:'The strongest defensive arms, power in the middle and deep pitching stamina; slower on the bases.'},
  voyageurs:{shortName:'VOYAGEURS',mark:'V',cap:'#284f86',jersey:'#eef0e8',trim:'#bd304a',pants:'#e0e3df',uniformStyle:'chestband',offset:3,description:'Contact, switch hitters and precise pitching; trade home-run power and stamina for control.'},
});
const SKINS = ['#f2d6bd','#eec6a4','#e5b694','#d8a47e','#cf9872','#c68a60','#b57b53','#a66d49',
  '#965d3d','#855136','#75432d','#633b28','#533123','#42271d','#d0ad8b','#a98059'];
const HAIR = ['#211915','#151211','#533826','#855332','#ae713d','#c5a568','#47372d','#302522','#78654e'];
const HEIGHTS = [.85,.88,.91,.93,.95,.97,.99,1.01,1.03,1.05,1.07,1.09,1.11,1.14,1.16];
const BUILDS = [.80,.84,.88,.92,.96,1,1.04,1.08,1.12,1.16,1.20,1.23,1.25];
const BODY_IDS=Object.keys(BODY_TYPES),STANCE_IDS=Object.keys(BATTING_STANCES),SWING_IDS=Object.keys(SWING_STYLES);
const styleOffset = value => {
  let hash=2166136261;for(const letter of value)hash=Math.imul(hash^letter.charCodeAt(0),16777619)>>>0;return hash;
};
function fictionalStyle(club,index) {
  // Roster slot and independent club salts distribute the full catalog through
  // every team. Skin, names, position, strength and other ratings are not inputs.
  // Bench/staff use their own ordinal slots so no reserve inherits a starter's
  // whole visual personality by sharing its old appearance index.
  return {
    bodyType:BODY_IDS[(index*5+styleOffset(`body/${club}`))%BODY_IDS.length],
    battingStance:STANCE_IDS[(index*5+Math.floor(index/8)*3+styleOffset(`stance/${club}`))%STANCE_IDS.length],
    swingStyle:SWING_IDS[(index*5+Math.floor(index/8)+styleOffset(`swing/${club}`))%SWING_IDS.length],
  };
}
const ORDINARY_ROUTINES=['settle','batTap','shoulderRoll','toeSet'];
const SIGNATURE_ROUTINES=['gloveTaps','handClap','batWaggle','batPoint','tallSet','highHands'];
function battingRoutine(club,index){
  // Two distinctive hitters per original club; everyone else has a modest
  // everyday routine. Names, skin, position and playing ratings are not inputs.
  if(club==='harbor'&&index===0)return 'gloveTaps';
  if(club==='harbor'&&index===3)return 'handClap';
  const ordinal=Object.keys(CLUB_STYLES).filter(id=>id!=='backyard').indexOf(club);
  if(club!=='harbor'&&index===ordinal*2%9)return SIGNATURE_ROUTINES[(ordinal+1)%6];
  if(club!=='harbor'&&index===(ordinal*2+4)%9)return SIGNATURE_ROUTINES[(ordinal+4)%6];
  return ORDINARY_ROUTINES[(index+styleOffset(`routine/${club}`))%ORDINARY_ROUTINES.length];
}
function fictionalAppearance(club, index, position, rosterIndex=index) {
  const style=CLUB_STYLES[club] || CLUB_STYLES.harbor,i=rosterIndex;
  const skin=(i*7+styleOffset(`skin/${club}`))%SKINS.length;
  const hair=(i*5+styleOffset(`hair/${club}`))%HAIR.length;
  const face=styleOffset(`face/${club}/${i}`),routine=battingRoutine(club,i);
  const silhouette=fictionalStyle(club,i);
  // Independent stable sequences prevent one complexion from repeatedly
  // appearing as the same tall/heavy/fast-looking silhouette.
  const height=routine==='tallSet'?1.16:HEIGHTS[(i*7+styleOffset(`height/${club}`))%HEIGHTS.length];
  const build=routine==='handClap'?1.17:BUILDS[(i*5+styleOffset(`build/${club}`))%BUILDS.length];
  if(routine==='tallSet')silhouette.bodyType='rangy';
  if(routine==='handClap')silhouette.bodyType='heavyweight';
  return {
    skin:SKINS[skin],hair:HAIR[hair],height,build,
    faceWidth:.90+(face%9)*.0275,jaw:.84+((face>>>4)%9)*.0425,nose:.79+((face>>>8)%8)*.065,
    brow:.78+((face>>>12)%7)*.08,eyes:.88+((face>>>16)%7)*.04,
    hairStyle:['short','short','curly','short','braids','long'][(i+styleOffset(`haircut/${club}`))%6],
    cap:style.cap, jersey:style.jersey, trim:style.trim, pants:style.pants,
    wordmark:style.shortName, uniformStyle:style.uniformStyle, pinstripe:style.cap,
    glasses:i%11===8, facialHair:['none','stubble','beard','none','goatee','mustache','none','stubble','none'][i%9],
    eyeBlack:i%4===1||i%7===4, highSocks:i%3 !== 1, sockColor:style.cap,
    sleeveSide:i%3===0?'left':i%3===1?'right':null, sleeveColor:style.cap,
    wristband:style.trim,...silhouette,battingRoutine:routine,
  };
}
const lineup = (club, rows, bench = false) => rows.map(([name, number, position, bats, speed, contact, power], i) => {
  const [arm, accuracy, fielding] = bench ? [[.62,.74,.76],[.55,.80,.79],[.68,.70,.77]][i % 3] : CLUB_DEFENSE[club][i];
  return {
  id: `${club}-${name.toLowerCase().replaceAll(' ', '-')}`, clubId:club, name, number, position, bats,
  throws: ['1B','LF','CF','RF'].includes(position) && bats === 'L' ? 'L' : 'R', speed, contact, power,
  arm, accuracy, fielding, appearance: fictionalAppearance(club, i + (bench ? 4 : 0), position, i + (bench ? 9 : 0)),
}; });
const STAFF_STYLE={queens:[1.07,1.04],rivets:[1.02,1.08],seals:[1.03,.96],outlaws:[.91,.95],
  evergreens:[1.10,1.08],firebirds:[.93,1.01],tides:[.97,.99],motors:[1.00,1.12],voyageurs:[1.13,.89]};
function clubPitching(club,index){
  const style=STAFF_STYLE[club];if(!style)return {};
  return {control:+([1,.88,.96,.83,.74,.98,.94,1.04][index]*style[0]).toFixed(3),stamina:Math.round([60,50,55,70,24,55,28,35][index]*style[1])};
}
const staff = (club, names) => [
  ['balanced', 'R', 'classic', 21], ['power', 'R', 'highKick', 44],
  ['movement', 'R', 'compact', 31], ['knuckle', 'R', 'classic', 49],
  ['heat104', 'R', 'compact', 99], ['southpaw', 'L', 'highKick', 32],
  ['sidearm', 'R', 'sidearm', 56], ['finesse', 'L', 'submarine', 60],
].map(([profileId, throws, delivery, number], i) => ({
  id: `${club}-${profileId}`, clubId:club, name: names[i], number, profileId, throws, delivery, position: 'P', bats: throws,
  speed: 6.1 + (i % 3) * .18, contact: .84, power: .82,
  arm: [.62,.85,.64,.45,.96,.72,.61,.48][i], accuracy: [.80,.67,.86,.81,.59,.78,.82,.89][i],
  fielding: [.72,.63,.77,.71,.56,.75,.78,.82][i], appearance: fictionalAppearance(club, i + 2, 'P', i + 12),...clubPitching(club,i),
}));

/**
 * Original 1997 four-baseball card categories, transcribed from:
 * https://thegamehaus.com/gaming/all-backyard-baseball-1997-players-stats-steam-edition/2024/10/09/
 * Finer relative strengths use community-reported original hidden stats:
 * https://thegamehaus.com/sports/all-backyard-baseball-1997-players-secret-stats/2024/10/10/
 * These are secondary transcriptions, not verified original source code.
 * Appearance references: https://backyardsports.fandom.com/wiki/ + character name.
 * https://www.backyardsports.com/games/baseball97 confirms the original cast.
 * Speeds in m/s, contact/power multipliers, positions, numbers, handedness and
 * pitch repertoires are Pocket Baseball adaptations, not original-game claims.
 * Rows: card batting/running/pitching/fielding; power/contact/speed/catch/arm/accuracy/eye.
 */
const BACKYARD_SKILLS = {
  'Pete Wheeler': [[3,4,3,3],[80,50,100,79,82,64,12]],
  'Stephanie Morgan': [[3,3,2,3],[40,72,68,55,56,68,88]],
  'Pablo Sanchez': [[4,4,3,4],[100,63,95,100,72,78,68]],
  'Kiesha Phillips': [[4,4,2,3],[87,67,82,69,86,51,21]],
  'Achmed Khan': [[4,3,2,2],[95,84,66,71,31,29,38]],
  'Mikey Thomas': [[4,1,2,3],[90,81,31,65,100,49,58]],
  'Tony Delvecchio': [[3,2,2,3],[74,56,53,53,100,70,55]],
  'Ernie Steele': [[2,2,3,4],[62,36,57,98,34,85,71]],
  'Annie Frazier': [[3,3,1,3],[38,96,74,81,49,19,49]],
  'Jocinda Smith': [[4,2,2,4],[54,100,44,65,63,94,82]],
  'Vicki Kawaguchi': [[1,4,3,4],[1,15,84,100,52,59,76]],
  'Dmitri Petrovich': [[3,3,1,2],[78,57,66,39,53,28,43]],
  'Kenny Kawaguchi': [[2,3,4,2],[19,49,70,36,43,38,100]],
  'Sally Dobbs': [[2,3,2,3],[94,1,67,63,86,84,31]],
  'Angela Delvecchio': [[3,1,4,1],[89,40,34,1,15,22,63]],
  'Lisa Crocket': [[2,3,3,2],[67,16,78,46,73,19,68]],
  'Ronny Dobbs': [[3,2,3,2],[86,24,52,23,88,68,31]],
  'Luanne Lui': [[2,4,3,1],[18,77,96,70,24,1,29]],
  'Amir Khan': [[3,2,3,2],[73,64,56,42,26,36,100]],
  'Marky Dubois': [[3,1,3,3],[57,49,37,81,57,71,49]],
};
const BACKYARD_LOOKS = {
  'Pete Wheeler': { skin:'#efc6a1',hair:'#bf632d',height:1.08,build:.87,hairStyle:'short',cap:'#b54b35',jersey:'#eee9df',trim:'#b74739',freckles:true },
  'Stephanie Morgan': { skin:'#8b583d',hair:'#241a15',height:.96,build:.96,hairStyle:'short',cap:'#c34642',jersey:'#c4c8c7',trim:'#c7443e' },
  'Pablo Sanchez': { skin:'#bd865b',hair:'#281c14',height:.87,build:1.16,hairStyle:'short',cap:'#edc34c',capTrim:'#315c96',jersey:'#eee9dc',trim:'#bf3b3f' },
  'Kiesha Phillips': { skin:'#70432e',hair:'#2b1c16',height:.98,build:1.18,hairStyle:'curly',hairBuns:true,cap:'#d8aa3b',jersey:'#e6c34c',trim:'#3f784b' },
  'Achmed Khan': { skin:'#be8b5b',hair:'#443024',height:.96,build:1.04,hairStyle:'curly',cap:'#c7a448',jersey:'#dfbc47',trim:'#b53f3b',accessory:'headphones' },
  'Mikey Thomas': { skin:'#926344',hair:'#503220',height:.94,build:1.10,hairStyle:'curly',cap:'#4c796d',jersey:'#eeeadf',trim:'#4e8277' },
  'Tony Delvecchio': { skin:'#e5b78f',hair:'#35251d',height:1.01,build:1.03,hairStyle:'short',pompadour:true,cap:'#3a577e',jersey:'#f0ece0',trim:'#345a84' },
  'Ernie Steele': { skin:'#75462f',hair:'#231912',height:1.10,build:.86,hairStyle:'short',cap:'#caa444',jersey:'#d8b951',trim:'#ac4d3c' },
  'Annie Frazier': { skin:'#efc59f',hair:'#d7b764',height:.97,build:.98,hairStyle:'curly',cap:'#88aec6',jersey:'#b0d3de',trim:'#dcac47',rainbow:true },
  'Jocinda Smith': { skin:'#89583c',hair:'#35251c',height:1.02,build:1.10,hairStyle:'long',cap:'#3c71ac',jersey:'#83a4c8',trim:'#b84b42',ponytail:true },
  'Vicki Kawaguchi': { skin:'#dfb38a',hair:'#211a17',height:.89,build:.87,hairStyle:'long',cap:'#b64f6d',jersey:'#d58aaa',trim:'#704a6e' },
  'Dmitri Petrovich': { skin:'#edc7a4',hair:'#70462d',height:.96,build:1.15,hairStyle:'short',cap:'#55789a',jersey:'#dfb74b',trim:'#4c7790',glasses:true },
  'Kenny Kawaguchi': { skin:'#dab18b',hair:'#201a16',height:.92,build:.94,hairStyle:'short',cap:'#385f99',jersey:'#c74e40',trim:'#e9d9b1',wheelchair:true },
  'Sally Dobbs': { skin:'#edc49d',hair:'#ad713d',height:.99,build:.98,hairStyle:'long',cap:'#486f8c',jersey:'#6796b4',trim:'#e8ddbe' },
  'Angela Delvecchio': { skin:'#e6b58f',hair:'#533622',height:.94,build:1.08,hairStyle:'long',cap:'#466590',jersey:'#597da5',trim:'#eee8d9' },
  'Lisa Crocket': { skin:'#e4bc96',hair:'#30251f',height:.97,build:.90,hairStyle:'long',cap:'#d9bc4d',jersey:'#a76655',trim:'#dbbe64' },
  'Ronny Dobbs': { skin:'#e8bb92',hair:'#a36839',height:.85,build:1.02,hairStyle:'short',cap:'#d4bc53',jersey:'#e9ce60',trim:'#c58da6' },
  'Luanne Lui': { skin:'#dcad83',hair:'#403023',height:.84,build:.87,hairStyle:'long',cap:'#d8bb50',jersey:'#e9ce63',trim:'#61894f' },
  'Amir Khan': { skin:'#ba8657',hair:'#3c2a1e',height:.87,build:.95,hairStyle:'curly',cap:'#b76a38',jersey:'#d17c3f',trim:'#a64a31' },
  'Marky Dubois': { skin:'#e4b58c',hair:'#9d6437',height:.98,build:1.08,hairStyle:'short',cap:'#a27848',jersey:'#7391ad',trim:'#ded8bd' },
};
// Familiar silhouettes stay recognizable; batting personalities are original
// game adaptations. Kenny uses the same upper-body vocabulary in his seated rig.
const BACKYARD_STYLES = {
  'Pete Wheeler':['lean','upright','compact'],
  'Stephanie Morgan':['balanced','highHands','level'],
  'Pablo Sanchez':['stocky','lowHands','uppercut'],
  'Kiesha Phillips':['broad','wide','twoHand'],
  'Achmed Khan':['solid','open','longArc'],
  'Mikey Thomas':['stocky','crouched','compact'],
  'Tony Delvecchio':['tapered','closed','oneHand'],
  'Ernie Steele':['rangy','upright','longArc'],
  'Annie Frazier':['balanced','lowHands','level'],
  'Jocinda Smith':['broad','wide','twoHand'],
  'Vicki Kawaguchi':['lean','closed','compact'],
  'Dmitri Petrovich':['solid','lowHands','uppercut'],
  'Kenny Kawaguchi':['compact','upright','twoHand'],
  'Sally Dobbs':['balanced','open','oneHand'],
  'Angela Delvecchio':['compact','closed','level'],
  'Lisa Crocket':['lean','highHands','compact'],
  'Ronny Dobbs':['compact','lowHands','twoHand'],
  'Luanne Lui':['lean','wide','compact'],
  'Amir Khan':['tapered','balanced','level'],
  'Marky Dubois':['stocky','crouched','longArc'],
};
// Profile baselines retain short-relief/knuckleball tradeoffs. Card pitching
// changes command and endurance, without turning every kid into the same arm.
// These values and multipliers are game balancing, not original velocity claims.
const BACKYARD_PITCHING_BASE = {
  balanced:[1,60], power:[.88,50], movement:[.96,55], knuckle:[.83,70],
  heat104:[.74,24], southpaw:[.98,55], sidearm:[.94,28], finesse:[1.04,35],
};
function backyardPlayer(name, number, position, bats = 'R', extra = {}) {
  const [cards, hidden] = BACKYARD_SKILLS[name];
  const [batting,running,pitching,fieldingCard] = cards;
  const [power,contact,speed,catching,arm,accuracy,eye] = hidden;
  const [bodyType,battingStance,swingStyle] = BACKYARD_STYLES[name];
  const base = BACKYARD_PITCHING_BASE[extra.profileId];
  const pitchingAttributes = base ? {
    control: +Math.min(1.18, base[0] * [0,.78,.90,1.01,1.14][pitching]).toFixed(3),
    stamina: Math.round(base[1] * [0,.62,.80,1.04,1.28][pitching]),
  } : {};
  return {
    id: `backyard-${name.toLowerCase().replaceAll(' ', '-')}`, name, number, position, bats,
    throws: ['1B','LF','CF','RF'].includes(position) && bats === 'L' ? 'L' : 'R',
    speed: +(4.8 + speed * .032).toFixed(3), contact: +(.80 + contact * .0032).toFixed(3),
    power: +(.72 + power * .0045).toFixed(3), arm: arm / 100, accuracy: accuracy / 100,
    fielding: catching / 100, eye: eye / 100,
    classicRatings: { batting, running, pitching, fielding:fieldingCard, scale:4 },
    appearance: { glasses:false, noCap:!['Pablo Sanchez','Stephanie Morgan','Kenny Kawaguchi','Lisa Crocket'].includes(name), ...BACKYARD_LOOKS[name], bodyType, battingStance, swingStyle,battingRoutine:ORDINARY_ROUTINES[styleOffset(name)%ORDINARY_ROUTINES.length] },
    ...pitchingAttributes, ...extra,
  };
}

export const TEAM_ROSTERS = deepFreeze([
  {
    id: 'harbor', name: 'Boston Harbor', abbrev: 'BOS',
    lineup: lineup('harbor', [
      ['Evan Ward', 1, 'SS', 'R', 6.8, 1, 1],
      ['Mateo Cruz', 7, 'CF', 'L', 7.7, 1.06, .93],
      ['Darius Cole', 24, 'RF', 'R', 7.1, 1.02, 1.08],
      ['Sam Mercer', 35, '1B', 'L', 6.4, .94, 1.12],
      ['Nico Reyes', 12, '3B', 'S', 6.9, 1.03, 1.02],
      ['Owen Brooks', 18, 'DH', 'L', 6.6, .97, 1.09],
      ['Cal Bennett', 6, 'C', 'R', 6.3, 1.04, .95],
      ['Luis Vega', 9, 'LF', 'L', 7.5, .98, .97],
      ['Theo Park', 4, '2B', 'R', 7.3, 1.08, .90],
    ]),
    bench: lineup('harbor', [
      ['Jamie Holt', 22, 'UTIL', 'R', 7.0, .96, .94],
      ['Marco Silva', 29, 'UTIL', 'L', 6.8, .98, .96],
      ['Alex Kim', 14, 'UTIL', 'S', 7.2, .95, .92],
    ], true),
    pitchers: staff('harbor', ['Jack Sullivan', 'Marcus Hale', 'Rafael Torres', 'Wes Finnegan', 'Jace Navarro', 'Eli Brennan', 'Dean Okafor', 'Silas Reed']),
  },
  {
    id: 'foundry', name: 'Brooklyn Foundry', abbrev: 'BKN',
    lineup: lineup('foundry', [
      ['Miles Grant', 2, 'SS', 'R', 6.8, 1, 1],
      ['Andre Banks', 8, 'CF', 'L', 7.6, 1.07, .92],
      ['Tomás Rios', 27, '1B', 'L', 6.5, .98, 1.10],
      ['Julian Stone', 42, 'DH', 'R', 6.4, .94, 1.12],
      ['Kenji Sato', 16, 'RF', 'S', 7.1, 1.05, 1.01],
      ['Ben Osei', 15, '3B', 'R', 6.8, 1.02, 1.04],
      ['Noah Keene', 11, 'C', 'R', 6.3, 1.03, .96],
      ['Gabriel Soto', 5, '2B', 'L', 7.4, 1.08, .90],
      ['Finn Abbott', 19, 'LF', 'L', 7.3, .99, .98],
    ]),
    bench: lineup('foundry', [
      ['Casey Dunn', 23, 'UTIL', 'L', 7.0, .97, .93],
      ['Ramon Felix', 30, 'UTIL', 'R', 6.8, .96, .97],
      ['Avery Chen', 13, 'UTIL', 'S', 7.2, .95, .92],
    ], true),
    pitchers: staff('foundry', ['Isaac Porter', 'Dante Briggs', 'Hugo Castillo', 'Benji Walsh', 'Troy Vance', 'Adrian Ellis', 'Roman Bell', 'Milo Quinn']),
  },
  {
    id:'backyard', name:'Backyard Kids', abbrev:'YARD',
    ratingsNote:'1997 card ratings · Movement, arm strength, pitching command, endurance and pitch styles are adapted for Pocket Baseball.',
    lineup: [
      backyardPlayer('Pete Wheeler',20,'CF','R'),
      backyardPlayer('Stephanie Morgan',11,'SS','L'),
      backyardPlayer('Pablo Sanchez',25,'2B','R'),
      backyardPlayer('Kiesha Phillips',10,'RF','R'),
      backyardPlayer('Achmed Khan',17,'DH','R'),
      backyardPlayer('Mikey Thomas',29,'C','L'),
      backyardPlayer('Tony Delvecchio',26,'3B','R'),
      backyardPlayer('Ernie Steele',30,'1B','R'),
      backyardPlayer('Annie Frazier',13,'LF','S'),
    ],
    bench: [
      backyardPlayer('Jocinda Smith',14,'UTIL','R'),
      backyardPlayer('Vicki Kawaguchi',4,'UTIL','L'),
      backyardPlayer('Dmitri Petrovich',21,'UTIL','S'),
    ],
    // Every profile has a different kid; pitchers never appear twice in the lineup.
    pitchers: [
      backyardPlayer('Kenny Kawaguchi',19,'P','R',{profileId:'balanced',throws:'R',delivery:'seated'}),
      backyardPlayer('Sally Dobbs',6,'P','R',{profileId:'power',throws:'R',delivery:'highKick'}),
      backyardPlayer('Angela Delvecchio',3,'P','R',{profileId:'movement',throws:'R',delivery:'compact'}),
      backyardPlayer('Lisa Crocket',15,'P','R',{profileId:'knuckle',throws:'R',delivery:'classic'}),
      backyardPlayer('Ronny Dobbs',16,'P','R',{profileId:'heat104',throws:'R',delivery:'compact'}),
      backyardPlayer('Luanne Lui',12,'P','L',{profileId:'southpaw',throws:'L',delivery:'highKick'}),
      backyardPlayer('Amir Khan',18,'P','R',{profileId:'sidearm',throws:'R',delivery:'sidearm'}),
      backyardPlayer('Marky Dubois',23,'P','L',{profileId:'finesse',throws:'L',delivery:'submarine'}),
    ],
  },
  {
    id:'queens', name:'Queens Comets', abbrev:'QUE',
    lineup:lineup('queens',[
      ['Jalen Price',2,'SS','S',8.1,1.12,.88],['Rafael Marín',8,'CF','L',8.4,1.08,.90],
      ['Adrian Flores',17,'RF','R',7.2,1.10,1.04],['Vincent Russo',34,'1B','L',6.6,1.02,1.13],
      ['Dev Malik',13,'3B','R',7.1,1.08,1.03],['Isaiah Ford',28,'DH','L',6.9,1.09,1.08],
      ['Hector Peña',5,'C','R',6.5,1.05,.96],['Elliot Chen',9,'LF','L',7.8,1.10,.89],
      ['Luca Moretti',4,'2B','S',7.9,1.12,.86],
    ]),
    bench:lineup('queens',[
      ['Aaron Fields',22,'UTIL','R',7.7,1.01,.91],['Kai Nakamura',26,'UTIL','L',7.5,1.04,.90],['Diego Solis',15,'UTIL','S',7.2,1.02,.95],
    ],true),
    pitchers:staff('queens',['Patrick Doyle','Javier Santos','Min Park','Oscar Bellamy','Zane Mercer','Nate Cabrera','Omar Hayes','Shane Ocampo']),
  },
  {
    id:'rivets', name:'Pittsburgh Rivets', abbrev:'PIT',
    lineup:lineup('rivets',[
      ['Malik Jefferson',3,'SS','R',7.3,1.06,.97],['Wesley Knox',10,'CF','L',7.6,1.04,1.00],
      ['Caleb Barrett',25,'1B','L',6.3,1.01,1.16],['Dominic Voss',40,'DH','R',6.2,.94,1.22],
      ['Enrique Vidal',18,'RF','R',7.0,1.00,1.15],['Brendan Walsh',12,'3B','R',6.7,1.04,1.11],
      ['Micah Ellis',7,'C','S',6.4,1.06,1.04],['Tommy Grady',16,'LF','L',6.9,1.02,1.08],
      ['Sergio Costa',6,'2B','R',7.2,1.08,.94],
    ]),
    bench:lineup('rivets',[
      ['Leo Dempsey',23,'UTIL','L',7.1,1.00,.97],['Darnell James',29,'UTIL','R',6.8,.97,1.05],['Mason Cho',14,'UTIL','S',7.4,.99,.94],
    ],true),
    pitchers:staff('rivets',['Graham Bishop','Desmond King','Tomas Beltran','Walter Quinn','Cole Maddox','Felix Vega','Reggie Tate','Jonah Miles']),
  },
  {
    id:'seals', name:'Bay City Seals', abbrev:'BAY',
    lineup:lineup('seals',[
      ['Taj Williams',1,'SS','S',8.3,1.12,.86],['Nolan Pacifico',11,'CF','L',8.6,1.09,.89],
      ['Daniel Aoki',19,'RF','L',7.8,1.13,.99],['Jorge Acosta',36,'1B','R',7.0,1.08,1.07],
      ['Quentin Reed',15,'3B','R',7.6,1.07,1.02],['Rory Ochoa',27,'DH','L',7.5,1.10,1.03],
      ['Emilio West',6,'C','R',6.8,1.06,.92],['Asa Robinson',24,'LF','L',8.2,1.05,.91],
      ['Kieran Wu',4,'2B','S',8.0,1.14,.84],
    ]),
    bench:lineup('seals',[
      ['Santi Moreno',22,'UTIL','R',8.0,1.01,.88],['Reed Campbell',28,'UTIL','L',7.7,1.03,.91],['Kobe Diaz',13,'UTIL','S',7.9,1.00,.90],
    ],true),
    pitchers:staff('seals',['Theo Castillo','Damon Burke','Hiro Tanaka','Remy Laurent','Trey Sandoval','Austin Hale','Nikhil Shah','Elias Dunn']),
  },
  {
    id:'outlaws', name:'Austin Outlaws', abbrev:'AUS',
    lineup:lineup('outlaws',[
      ['Cameron Redd',2,'SS','R',7.4,1.02,1.05],['Dante Rivers',9,'CF','S',7.9,.99,1.05],
      ['Mateo Salazar',33,'1B','L',6.5,.98,1.20],['Beau Callahan',45,'DH','R',6.1,.92,1.26],
      ['Xavier Boone',20,'RF','R',7.2,.96,1.18],['Andres Mendez',17,'3B','L',6.8,1.00,1.15],
      ['Colton Banks',8,'C','R',6.4,.98,1.09],['Jules St Pierre',12,'LF','L',7.3,1.01,1.11],
      ['Drew Navarro',5,'2B','S',7.5,1.05,.99],
    ]),
    bench:lineup('outlaws',[
      ['Wyatt Keane',23,'UTIL','L',6.9,.96,1.08],['Marcel Harris',30,'UTIL','R',7.5,.97,1.03],['Evan Kimura',14,'UTIL','S',7.2,1.01,.97],
    ],true),
    pitchers:staff('outlaws',['Cody Barrett','Marcos Delgado','Ruben Shaw','Arlo Finch','Jett McCoy','Seth Alvarez','Tariq Moss','Owen Serrano']),
  },
  {
    id:'evergreens', name:'Seattle Evergreens', abbrev:'SEA',
    lineup:lineup('evergreens',[
      ['Malcolm Avery',3,'SS','S',7.8,1.10,.91],['Ren Ishikawa',10,'CF','L',8.2,1.06,.94],
      ['Hugo Serrano',26,'RF','R',7.6,1.08,1.02],['Elliot Vance',37,'1B','L',6.6,1.04,1.08],
      ['Jasper Okoro',16,'3B','R',7.1,1.06,1.04],['Luca Torres',28,'DH','L',6.9,1.08,1.02],
      ['Cristian Hale',8,'C','R',6.4,1.06,.93],['Felix Mendoza',24,'LF','L',8.0,1.03,.94],
      ['Niko Lind',5,'2B','S',7.7,1.12,.88],
    ]),
    bench:lineup('evergreens',[
      ['Eamon Blake',23,'UTIL','R',7.6,1.01,.91],['Yuto Reyes',29,'UTIL','L',7.4,1.04,.89],['Warren Seo',14,'UTIL','S',7.3,1.03,.92],
    ],true),
    pitchers:staff('evergreens',['Adrian Kline','Darius Bell','Emil Navarro','Russell Grove','Makai Lawson','Bennett Choi','Ismael Boone','Harlan Frost']),
  },
  {
    id:'firebirds', name:'Phoenix Firebirds', abbrev:'PHX',
    lineup:lineup('firebirds',[
      ['Deshawn Kane',2,'SS','R',7.5,1.02,1.03],['Arturo Valdez',11,'CF','S',7.9,1.00,1.05],
      ['Cruz Maxwell',25,'1B','R',6.4,.97,1.21],['Solomon Vega',40,'DH','L',6.1,.93,1.24],
      ['Esteban Rojas',19,'RF','R',7.0,.99,1.17],['Gavin Saenz',17,'3B','R',6.8,1.01,1.14],
      ['Micah Stone',7,'C','L',6.3,1.00,1.06],['Dante Leon',27,'LF','L',7.4,1.02,1.10],
      ['Jude Castillo',6,'2B','S',7.3,1.05,.98],
    ]),
    bench:lineup('firebirds',[
      ['Milo Herrera',23,'UTIL','R',7.1,.97,1.05],['Isaac Vaughn',30,'UTIL','L',6.7,1.00,1.02],['Benicio Moss',15,'UTIL','S',7.5,.99,.98],
    ],true),
    pitchers:staff('firebirds',['Roman Medina','Abel Cross','Santiago Nash','Gareth Moss','Ace Holloway','Vicente Redd','Dorian Clarke','Joel Espinoza']),
  },
  {
    id:'tides', name:'Miami Tides', abbrev:'MIA',
    lineup:lineup('tides',[
      ['Julio Batista',1,'SS','S',8.2,1.08,.92],['Zaire Fletcher',9,'CF','L',8.5,1.05,.96],
      ['Rene Cardenas',18,'RF','R',7.6,1.07,1.07],['Denzel Pierre',35,'1B','L',6.8,1.03,1.12],
      ['Elian Ramos',13,'3B','R',7.4,1.05,1.06],['Orlando Vazquez',28,'DH','S',7.2,1.04,1.09],
      ['Marvin Baptiste',8,'C','R',6.4,1.02,.99],['Tiago Campos',20,'LF','L',8.1,1.06,.96],
      ['Dariel Costa',4,'2B','S',7.9,1.10,.89],
    ]),
    bench:lineup('tides',[
      ['Camilo Diaz',22,'UTIL','L',7.8,1.00,.94],['Leonel Carr',29,'UTIL','R',7.5,1.02,.97],['Nate Toussaint',14,'UTIL','S',8.0,.99,.92],
    ],true),
    pitchers:staff('tides',['Raul Serrano','Kendrick Price','Matias Rios','Andre Delmar','Lazaro Banks','Nicolas Fuentes','Josue Wallace','Hector Duval']),
  },
  {
    id:'motors', name:'Detroit Motors', abbrev:'DET',
    lineup:lineup('motors',[
      ['Khalil Mason',3,'SS','R',7.0,1.05,1.01],['Connor Aziz',10,'CF','L',7.5,1.02,1.05],
      ['Reece Whitaker',25,'1B','L',6.2,1.00,1.19],['Damon Brooks',43,'DH','R',6.0,.94,1.25],
      ['Trent Okafor',18,'RF','R',6.8,1.01,1.15],['Rafael Grant',12,'3B','R',6.5,1.04,1.12],
      ['Omar Keene',7,'C','S',6.3,1.05,1.04],['Mason Aguirre',16,'LF','L',7.0,1.02,1.09],
      ['Declan Park',6,'2B','S',7.1,1.08,.96],
    ]),
    bench:lineup('motors',[
      ['Everett Long',23,'UTIL','R',6.8,.99,1.04],['Nelson Archer',30,'UTIL','L',7.0,1.00,1.00],['Jamal Russo',14,'UTIL','S',7.3,.98,.95],
    ],true),
    pitchers:staff('motors',['Jonas Keller','Terrell Bishop','Emilio Kwan','Cormac Doyle','Brady Knox','Amari Rhodes','Nolan Ibarra','Silvio Reed']),
  },
  {
    id:'voyageurs', name:'Montreal Voyageurs', abbrev:'MTL',
    lineup:lineup('voyageurs',[
      ['Étienne Bouchard',2,'SS','S',7.4,1.16,.86],['Malik Gagnon',11,'CF','L',7.7,1.12,.90],
      ['Alexis Moreau',19,'RF','R',7.0,1.14,1.00],['Cedric Laurent',36,'1B','L',6.4,1.08,1.07],
      ['Luc Beaulieu',15,'3B','S',6.9,1.12,.98],['Armand Bélanger',27,'DH','R',6.7,1.10,1.03],
      ['Jules Martel',8,'C','L',6.2,1.11,.92],['Isaiah Fortin',24,'LF','L',7.5,1.13,.90],
      ['Pascal Nguyen',5,'2B','S',7.3,1.18,.84],
    ]),
    bench:lineup('voyageurs',[
      ['Theo Dufour',22,'UTIL','S',7.1,1.06,.89],['Amine Lavoie',29,'UTIL','R',7.0,1.04,.93],['Remi Sinclair',14,'UTIL','L',7.4,1.05,.88],
    ],true),
    pitchers:staff('voyageurs',['Mathieu Desrosiers','Gabriel Fournier','Karim Lacroix','Louis Mercier','Antoine Deschamps','Bastien Aubry','Philippe Roy','Simon Haddad']),
  },
]);

export function clubStyle(id) { return CLUB_STYLES[resolveTeamId(id)]; }
export function playerUniformName(actor, home = false) {
  if (actor?.appearance?.wordmark) return actor.appearance.wordmark;
  const identity=String(actor?.playerId || actor?.id || '');
  const club=TEAM_ROSTERS.find(team=>team.id===actor?.clubId || identity.startsWith(`${team.id}-`));
  return club?.id==='backyard'?'BACKYARD':CLUB_STYLES[club?.id || (home?'foundry':'harbor')].shortName;
}

/** Unknown or inherited-object keys always fall back to a real catalog entry. */
export function resolveTeamId(id, fallback = 'harbor') {
  const candidate = id === 'backyard-kids' ? 'backyard' : id;
  return TEAM_ROSTERS.find(team => team.id === candidate)?.id
    || TEAM_ROSTERS.find(team => team.id === fallback)?.id || 'harbor';
}
/** Backward compatible without options; state and plain options are both accepted. */
export function getRoster(side = 0, stateOrOptions) {
  const options = stateOrOptions?.options || stateOrOptions;
  const fallback = side === 1 ? 'foundry' : 'harbor';
  const id = resolveTeamId(side === 1 ? options?.opponentTeam : options?.team, fallback);
  return TEAM_ROSTERS.find(team => team.id === id);
}
/** The nine batting slots survive an ejection; a reserve takes the removed player's slot. */
export function getLineup(state, side = state?.battingSide === 1 ? 1 : 0) {
  const roster = getRoster(side, state), changes = state?.lineupChanges?.[side] || {};
  return roster.lineup.map(original => {
    const replacement = roster.bench.find(player => player.id === changes[original.id]);
    return replacement ? { ...replacement, position: original.position, replaces: original.id } : original;
  });
}
export function getBatter(state) {
  const side = state?.battingSide === 1 ? 1 : 0;
  const index = Number.isInteger(state?.batterIndex?.[side]) ? state.batterIndex[side] : 0;
  return getLineup(state, side)[((index % 9) + 9) % 9];
}
export function getPitcher(state, side = 1 - (state?.battingSide === 1 ? 1 : 0)) {
  const roster = getRoster(side, state), activeId = state?.pitching?.[side]?.activeId;
  const profile = side === 0 ? state?.options?.pitcher : state?.options?.opponentPitcher;
  return roster.pitchers.find(p => p.id === activeId) || roster.pitchers.find(p => p.profileId === profile) || roster.pitchers[0];
}
export function getBatterHand(state) {
  const batter = getBatter(state);
  return batter.bats === 'S' ? (getPitcher(state).throws === 'L' ? 'R' : 'L') : batter.bats;
}
/** A standing body capsule, in the same batter's box used by both renderers. */
export function getBatterBody(state) {
  // A delivered pitch belongs to its original hitter even after the lineup
  // advances. Keep the same stature bounds as the two presentation backends.
  const batter = state?.pitch?.batter || getBatter(state), appearance = batter.appearance || {};
  const height = Math.max(.78, Math.min(1.16, appearance.height || 1));
  const build = Math.max(.80, Math.min(1.25, appearance.build || 1));
  const hand = state?.pitch?.batter?.hand || getBatterHand(state);
  return { hand, x: hand === 'L' ? 1.02 : -1.02, z: -.04, bottom: .30 * height, top: 1.52 * height, radius: .22 * build };
}
