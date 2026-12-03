// Tight Lines is a fishing game. Equipment and fish values are gameplay tuning.
export const METHODS = [
  {id:'spin',name:'Spin fishing',shortName:'Spinning',action:'Twitch',description:'Search the water with a moving lure.',instruction:'Cast, then hold Reel in short bursts. Twitch to make the lure dart.',tips:['Work the edges of weed beds and drop-offs.','A moving lure gets more attention than one sitting still.','Ease off the reel when a hooked fish makes a run.'],defaultBait:'spinner'},
  {id:'fly',name:'Fly fishing',shortName:'Fly',action:'Mend',description:'Place a fly, read the current, and keep a clean drift.',instruction:'Cast across the current. Mend the line to keep the fly drifting naturally.',tips:['The fly follows the river current after landing.','Mend regularly to reduce drag on your drift.','A shorter, cleaner drift can beat a long cast.'],defaultBait:'dry-fly'},
  {id:'surf',name:'Surf fishing',shortName:'Surf',action:'Feed line',description:'Send a bait beyond the breakers and let it settle.',instruction:'Make a long cast. Feed line to settle the bait; watch for a proper bite.',tips:['Let your sinker reach the bottom before retrieving.','Long casts can reach deeper water and bigger fish.','Heavy surf tackle handles powerful saltwater runs.'],defaultBait:'sand-eel'},
  {id:'float',name:'Float fishing',shortName:'Float',action:'Twitch bait',description:'Fish quietly around reeds and watch the float.',instruction:'Place the float near cover. A full red dip is your signal to strike.',tips:['Small float movements can be curious fish, not a hooked catch.','A gentle twitch helps fish find the bait.','Avoid dragging the float all the way back before a bite.'],defaultBait:'worm'},
  {id:'jig',name:'Deep-water jigging',shortName:'Jigging',action:'Jig',description:'Drop to a chosen depth, then lift the lure through fish.',instruction:'Let the jig sink. Match the marked depth, then jig to attract a fish.',tips:['Use the depth control to move the lure into the marked water.','A well-timed lift near the right depth builds interest quickly.','Boat tackle gains line steadily, but a hard run still needs slack.'],defaultBait:'metal-jig'},
  {id:'troll',name:'Offshore trolling',shortName:'Trolling',action:'Change pace',description:'Tow a lure behind a moving boat and search open water.',instruction:'Cast astern, choose a trolling pace, and steer. Slow down for a strike.',tips:['The boat cruises automatically while the lure is out.','Change pace to match the fish: the middle pace is a reliable start.','Give big fish room to run before reeling again.'],defaultBait:'skirted-lure'},
];

export const LOCATIONS = [
  {id:'lake',name:'Pinewater Lake',subtitle:'Pines, lily pads & clear water',region:'The inland lakes',methodId:'spin',method:'spin',methods:['spin','float'],boat:false,color:'#7ea97c',weather:'Clear morning',wind:'NE 4 kt',current:'Still water',depthLabel:'1–15 m',description:'Walk the wooded bank and cast past the lily pads. Bass patrol the shelf; perch gather in the shallows.',species:['largemouth','smallmouth','yellow-perch','pickerel'],starterRod:'creek-spin',starterBait:'spinner',targetDepth:3,difficulty:'Easygoing',atmosphere:'pine'},
  {id:'river',name:'Alder Run',subtitle:'Cold current & a clean drift',region:'The upland river',methodId:'fly',method:'fly',methods:['fly','spin'],boat:false,color:'#aec6ae',weather:'High cloud',wind:'W 3 kt',current:'Southbound',depthLabel:'0.5–4 m',description:'A cold, winding trout river with gravel bars and deep seams. Cast across the current and mend your drift.',species:['brook-trout','rainbow-trout','brown-trout','atlantic-salmon'],starterRod:'alder-fly',starterBait:'dry-fly',targetDepth:1,difficulty:'Read the drift',atmosphere:'river'},
  {id:'coast',name:'Cape Breakwater',subtitle:'Rolling surf & a long cast',region:'The Atlantic shore',methodId:'surf',method:'surf',methods:['surf','spin'],boat:false,color:'#d3b979',weather:'Salt breeze',wind:'E 8 kt',current:'Falling tide',depthLabel:'1–24 m',description:'Fish the sandy beach and the old stone breakwater. Send a bait beyond the white water and wait for a strong pull.',species:['striped-bass','bluefish','flounder','mackerel'],starterRod:'cape-surf',starterBait:'sand-eel',targetDepth:7,difficulty:'Long casts',atmosphere:'surf'},
  {id:'marsh',name:'Willow Marsh',subtitle:'Quiet channels & watchful floats',region:'The lowland wetlands',methodId:'float',method:'float',methods:['float','fly'],boat:false,color:'#a9ad72',weather:'Warm haze',wind:'S 2 kt',current:'Gentle drift',depthLabel:'0.5–5 m',description:'Reed beds, timber, and narrow water channels. Place your float near the cover and watch for the decisive dip.',species:['bluegill','crappie','carp','tench'],starterRod:'willow-float',starterBait:'worm',targetDepth:2,difficulty:'Patient timing',atmosphere:'marsh'},
  {id:'fjord',name:'Northstar Fjord',subtitle:'Dark cliffs & deep marks',region:'The northern coast',methodId:'jig',method:'jig',methods:['jig'],boat:true,color:'#86b7c4',weather:'Cool overcast',wind:'NW 6 kt',current:'Slow swell',depthLabel:'10–110 m',description:'Take the little fishing boat between steep, pine-covered shores. Drop a jig to the marked depth and work it upward.',species:['cod','haddock','pollock','halibut'],starterRod:'northstar-jig',starterBait:'metal-jig',targetDepth:24,difficulty:'Depth control',atmosphere:'fjord'},
  {id:'offshore',name:'Bluewater Shelf',subtitle:'Open ocean & powerful runs',region:'Beyond the headland',methodId:'troll',method:'troll',methods:['troll','jig'],boat:true,color:'#6faac1',weather:'Bright & breezy',wind:'SW 9 kt',current:'Ocean swell',depthLabel:'20–220 m',description:'Cruise the offshore shelf with a lure in your wake. Follow the birds, change your pace, and prepare to give line.',species:['mahi-mahi','albacore','wahoo','sailfish'],starterRod:'bluewater-troll',starterBait:'skirted-lure',targetDepth:8,difficulty:'Big-fish fights',atmosphere:'ocean'},
];

export const RODS = [
  {id:'creek-spin',name:'Creeklight 6′6″',methodId:'spin',method:'spin',tier:'Starter',cost:0,starter:true,range:330,line:5,power:1,control:1,description:'A light spinning setup with a forgiving fight curve. A good first rod for lake fish.'},
  {id:'lake-spin-pro',name:'Lake Runner 7′2″',methodId:'spin',method:'spin',tier:'Upgrade',cost:280,range:410,line:9,power:1.35,control:1.22,description:'More reach, more backbone, and a little extra margin when bass make a run.'},
  {id:'alder-fly',name:'Alder 5-weight',methodId:'fly',method:'fly',tier:'Starter',cost:0,starter:true,range:285,line:4,power:.95,control:1.18,description:'A supple fly rod for delicate drifts and small-river trout.'},
  {id:'river-fly-pro',name:'Riverbend 7-weight',methodId:'fly',method:'fly',tier:'Upgrade',cost:310,range:355,line:7,power:1.3,control:1.35,description:'Longer mends and stronger fish. Useful when a salmon interrupts your trout day.'},
  {id:'cape-surf',name:'Cape Longcast 11′',methodId:'surf',method:'surf',tier:'Starter',cost:0,starter:true,range:470,line:14,power:1.12,control:1.08,description:'A long beach rod that reaches beyond the breakers and holds heavy bait.'},
  {id:'breaker-surf-pro',name:'Breakwater 12′6″',methodId:'surf',method:'surf',tier:'Upgrade',cost:420,range:555,line:22,power:1.45,control:1.28,description:'Extra casting distance and stopping power for the strongest fish off the beach.'},
  {id:'willow-float',name:'Willow Match 10′',methodId:'float',method:'float',tier:'Starter',cost:0,starter:true,range:295,line:5,power:.98,control:1.2,description:'An easy-handling float rod that makes small bites readable.'},
  {id:'reed-float-pro',name:'Reedmaster 12′',methodId:'float',method:'float',tier:'Upgrade',cost:260,range:350,line:9,power:1.32,control:1.36,description:'Better control around reeds and enough power to bring a large carp in safely.'},
  {id:'northstar-jig',name:'Northstar Boat 6′',methodId:'jig',method:'jig',tier:'Starter',cost:0,starter:true,range:245,line:23,power:1.1,control:1.08,description:'A short, stout boat rod for vertical work in deep water.'},
  {id:'deep-jig-pro',name:'Deepmark 30',methodId:'jig',method:'jig',tier:'Upgrade',cost:480,range:285,line:35,power:1.48,control:1.3,description:'Quicker lifts, stronger line, and more control over a fish below the boat.'},
  {id:'bluewater-troll',name:'Bluewater 30-class',methodId:'troll',method:'troll',tier:'Starter',cost:0,starter:true,range:300,line:30,power:1.15,control:1.05,description:'A balanced trolling outfit with room for a long offshore run.'},
  {id:'ocean-troll-pro',name:'Ocean Runner 50',methodId:'troll',method:'troll',tier:'Upgrade',cost:600,range:365,line:48,power:1.55,control:1.35,description:'Heavy offshore gear that makes the biggest fish manageable without erasing the fight.'},
];

export const BAITS = [
  {id:'spinner',name:'Copper spinner',methods:['spin'],description:'A flashing all-round lure for bass, perch, and trout.',attraction:1.1,targets:['largemouth','smallmouth','yellow-perch','rainbow-trout','mackerel']},
  {id:'soft-shad',name:'Soft shad',methods:['spin'],description:'A slower swimming lure that draws predators out of cover.',attraction:1,targets:['largemouth','pickerel','striped-bass','bluefish']},
  {id:'spoon',name:'Silver spoon',methods:['spin'],description:'A searching lure for deeper water and open-water predators.',attraction:1.04,targets:['smallmouth','pickerel','brown-trout','atlantic-salmon','bluefish','mackerel']},
  {id:'dry-fly',name:'Elk-hair dry fly',methods:['fly'],description:'A floating fly: a clean drift is the whole trick.',attraction:1.1,targets:['brook-trout','rainbow-trout','bluegill']},
  {id:'nymph',name:'Pheasant-tail nymph',methods:['fly'],description:'A subsurface fly for deeper seams and cautious fish.',attraction:1.03,targets:['brown-trout','rainbow-trout','tench','crappie']},
  {id:'streamer',name:'Olive streamer',methods:['fly'],description:'A bigger fly for an ambitious catch.',attraction:.97,targets:['brown-trout','atlantic-salmon','carp']},
  {id:'sand-eel',name:'Sand eel bait',methods:['surf'],description:'A reliable beach bait for fish working the surf.',attraction:1.1,targets:['striped-bass','bluefish','mackerel']},
  {id:'squid',name:'Squid strip',methods:['surf','jig'],description:'A sturdy saltwater offering that works close to the bottom.',attraction:1.05,targets:['flounder','cod','haddock','halibut']},
  {id:'worm',name:'Garden worm',methods:['float'],description:'A lively float bait with broad appeal.',attraction:1.12,targets:['bluegill','crappie','yellow-perch','tench']},
  {id:'sweetcorn',name:'Sweetcorn',methods:['float'],description:'A quiet-water bait that favors carp and tench.',attraction:1,targets:['carp','tench','largemouth']},
  {id:'metal-jig',name:'Silver metal jig',methods:['jig'],description:'Drop it to the mark, then make it dance.',attraction:1.1,targets:['cod','pollock','haddock','albacore','wahoo']},
  {id:'slow-jig',name:'Flutter jig',methods:['jig'],description:'A broad, slower fall for fish holding near deep structure.',attraction:1,targets:['halibut','cod','sailfish','mahi-mahi']},
  {id:'skirted-lure',name:'Blue skirted lure',methods:['troll'],description:'A lively surface lure with a wide offshore appeal.',attraction:1.08,targets:['mahi-mahi','albacore','sailfish']},
  {id:'diving-plug',name:'Deep-diving plug',methods:['troll'],description:'A swimming plug for fast fish below the wake.',attraction:1.05,targets:['wahoo','albacore','mahi-mahi']},
];

export const SPECIES = [
  {id:'largemouth',name:'Largemouth bass',color:'#81975c',rarity:'Common',minWeight:.6,maxWeight:3.8,minLength:26,maxLength:55,power:.9,value:28,depth:[1,6]},
  {id:'smallmouth',name:'Smallmouth bass',color:'#9b8e5a',rarity:'Uncommon',minWeight:.4,maxWeight:2.7,minLength:23,maxLength:49,power:1.04,value:32,depth:[2,8]},
  {id:'yellow-perch',name:'Yellow perch',color:'#d2b450',rarity:'Common',minWeight:.12,maxWeight:.9,minLength:15,maxLength:35,power:.65,value:18,depth:[1,5]},
  {id:'pickerel',name:'Chain pickerel',color:'#8fa467',rarity:'Rare',minWeight:.5,maxWeight:3.2,minLength:31,maxLength:67,power:1.15,value:45,depth:[1,6]},
  {id:'brook-trout',name:'Brook trout',color:'#83aaa0',rarity:'Common',minWeight:.18,maxWeight:1.5,minLength:19,maxLength:39,power:.84,value:26,depth:[.3,2]},
  {id:'rainbow-trout',name:'Rainbow trout',color:'#c68f99',rarity:'Common',minWeight:.35,maxWeight:2.8,minLength:24,maxLength:53,power:1.02,value:30,depth:[.5,3]},
  {id:'brown-trout',name:'Brown trout',color:'#b9a16c',rarity:'Uncommon',minWeight:.4,maxWeight:3.7,minLength:25,maxLength:61,power:1.12,value:42,depth:[1,4]},
  {id:'atlantic-salmon',name:'Atlantic salmon',color:'#bbc6c7',rarity:'Rare',minWeight:1.8,maxWeight:7.5,minLength:49,maxLength:89,power:1.45,value:75,depth:[1,4]},
  {id:'striped-bass',name:'Striped bass',color:'#b1bdb0',rarity:'Uncommon',minWeight:1.4,maxWeight:13,minLength:41,maxLength:105,power:1.28,value:46,depth:[2,13]},
  {id:'bluefish',name:'Bluefish',color:'#7da6b6',rarity:'Common',minWeight:.7,maxWeight:7,minLength:31,maxLength:80,power:1.35,value:37,depth:[2,15]},
  {id:'flounder',name:'Summer flounder',color:'#b3a47b',rarity:'Common',minWeight:.4,maxWeight:3.5,minLength:26,maxLength:62,power:.8,value:30,depth:[3,18]},
  {id:'mackerel',name:'Atlantic mackerel',color:'#64a5af',rarity:'Common',minWeight:.15,maxWeight:1.1,minLength:20,maxLength:41,power:.85,value:20,depth:[1,10]},
  {id:'bluegill',name:'Bluegill',color:'#7dada4',rarity:'Common',minWeight:.08,maxWeight:.65,minLength:11,maxLength:26,power:.58,value:16,depth:[.4,2.5]},
  {id:'crappie',name:'Black crappie',color:'#9db6a0',rarity:'Common',minWeight:.12,maxWeight:1.2,minLength:16,maxLength:37,power:.73,value:22,depth:[1,4]},
  {id:'carp',name:'Common carp',color:'#c4a264',rarity:'Uncommon',minWeight:1.1,maxWeight:8.5,minLength:35,maxLength:83,power:1.18,value:38,depth:[1,5]},
  {id:'tench',name:'Tench',color:'#8e9f5d',rarity:'Rare',minWeight:.5,maxWeight:3.3,minLength:24,maxLength:52,power:1.02,value:40,depth:[1,4]},
  {id:'cod',name:'Atlantic cod',color:'#b7a58c',rarity:'Common',minWeight:1,maxWeight:12,minLength:43,maxLength:108,power:1.1,value:40,depth:[16,60]},
  {id:'haddock',name:'Haddock',color:'#b6bbcb',rarity:'Common',minWeight:.6,maxWeight:4.6,minLength:33,maxLength:69,power:.87,value:32,depth:[15,50]},
  {id:'pollock',name:'Pollock',color:'#8babae',rarity:'Uncommon',minWeight:.8,maxWeight:8,minLength:36,maxLength:89,power:1.15,value:42,depth:[10,45]},
  {id:'halibut',name:'Atlantic halibut',color:'#8c9588',rarity:'Rare',minWeight:4,maxWeight:31,minLength:64,maxLength:151,power:1.5,value:100,depth:[26,70]},
  {id:'mahi-mahi',name:'Mahi-mahi',color:'#b6d965',rarity:'Common',minWeight:2,maxWeight:15,minLength:54,maxLength:122,power:1.25,value:55,depth:[1,12]},
  {id:'albacore',name:'Albacore tuna',color:'#8faabd',rarity:'Common',minWeight:3,maxWeight:20,minLength:60,maxLength:119,power:1.35,value:65,depth:[2,30]},
  {id:'wahoo',name:'Wahoo',color:'#6da9bc',rarity:'Uncommon',minWeight:4,maxWeight:26,minLength:75,maxLength:159,power:1.5,value:85,depth:[4,35]},
  {id:'sailfish',name:'Sailfish',color:'#5e97be',rarity:'Rare',minWeight:10,maxWeight:45,minLength:132,maxLength:235,power:1.65,value:150,depth:[1,20]},
];

export const COMPETITIONS = [
  {id:'lake-three',name:'Pinewater Three',locationId:'lake',methodId:null,format:'best-three',duration:180,description:'Your three heaviest fish count. Upgrade a small catch with a bigger one.',rule:'Best 3 total weight',unit:'kg',prizes:[180,100,55],rivals:[{name:'Jo Mercer',target:4.2},{name:'Eli Brooks',target:3.2},{name:'Robin Pike',target:2.4}]},
  {id:'river-length',name:'Alder Fly Classic',locationId:'river',methodId:'fly',format:'length',duration:180,description:'Fly tackle only. Every landed fish adds its length to your total.',rule:'Total length · fly only',unit:'cm',prizes:[200,115,60],rivals:[{name:'Sam Alder',target:165},{name:'Kit Rivers',target:135},{name:'Alex Reed',target:105}]},
  {id:'coast-biggest',name:'Breakwater Big Fish',locationId:'coast',methodId:null,format:'biggest',duration:150,description:'One strong fish can change everything. Your single heaviest catch wins.',rule:'Heaviest single fish',unit:'kg',prizes:[200,110,60],rivals:[{name:'Morgan Cole',target:7.2},{name:'Lee Shore',target:5.4},{name:'Fin Walsh',target:3.6}]},
  {id:'marsh-species',name:'Willow Species Hunt',locationId:'marsh',methodId:null,format:'species',duration:180,description:'Catch as many different species as you can. Change your bait to widen the search.',rule:'Different species',unit:'species',prizes:[180,100,55],rivals:[{name:'Jess Wren',target:3},{name:'Drew Banks',target:2},{name:'Charlie Moss',target:2}]},
  {id:'fjord-total',name:'Northstar Boat Cup',locationId:'fjord',methodId:'jig',format:'total',duration:180,description:'Find the right depth and build a bag. Every fish adds to your total weight.',rule:'Total catch weight',unit:'kg',prizes:[240,140,75],rivals:[{name:'Theo North',target:20},{name:'Mika Cove',target:15},{name:'Jules Grey',target:10}]},
  {id:'offshore-sprint',name:'Bluewater Sprint',locationId:'offshore',methodId:'troll',format:'biggest',duration:180,description:'Trolling tackle only. Find and land the heaviest fish before the horn.',rule:'Heaviest fish · trolling only',unit:'kg',prizes:[280,160,85],rivals:[{name:'Rae Marlin',target:20},{name:'Noah Wake',target:14},{name:'Casey Blue',target:9}]},
];

const indexed = values => Object.freeze(Object.fromEntries(values.map(v => [v.id, Object.freeze(v)])));
export const METHOD_BY_ID = indexed(METHODS);
export const LOCATION_BY_ID = indexed(LOCATIONS);
export const ROD_BY_ID = indexed(RODS);
export const BAIT_BY_ID = indexed(BAITS);
export const SPECIES_BY_ID = indexed(SPECIES);
export const COMPETITION_BY_ID = indexed(COMPETITIONS);

export const formatWeight = value => `${Number(value || 0).toFixed(2)} kg`;
export const formatLength = value => `${Math.round(Number(value || 0))} cm`;
