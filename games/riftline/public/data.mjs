// Shared browser/server contract. Coordinates and all ranges are world units; timers seconds.
export const VERSION = '0.1.0';
const ability=(name,description,cooldown,cost,range,icon)=>({name,description,cooldown,cost,range,icon});
export const HEROES = [
 {id:'rook',name:'Rook',role:'Vanguard',color:'#efb54f',description:'Lead the push. Break enemy formations and shield your team.',stats:{hp:1120,mana:280,speed:198,damage:54,range:115,attackInterval:.7},abilities:[ability('Shock Ram','A wide shockwave damages and slows enemies.',6,35,260,'shock'),ability('Breach','Charge forward; stun the first hero you hit.',10,40,280,'charge'),ability('Bulwark','Shield yourself and nearby allies for four seconds.',12,45,250,'shield'),ability('Faultbreaker','After a warning, slam a large area and stun enemies.',44,90,340,'quake')]},
 {id:'vesper',name:'Vesper',role:'Marksman',color:'#e4b7ae',description:'Long sightlines. Piercing shots, traps, and relentless rifle fire.',stats:{hp:740,mana:300,speed:226,damage:46,range:490,attackInterval:.54},abilities:[ability('Railshot','Fire a narrow shot that pierces every enemy in its path.',7,35,760,'rail'),ability('Sidestep','Dash in your movement direction, or toward your aim.',9,30,220,'step'),ability('Trip Flare','Place a trap that damages, reveals, and heavily slows.',11,40,400,'trap'),ability('Long Watch','Gain range and rapid piercing fire for four seconds.',40,85,630,'scope')]},
 {id:'volt',name:'Volt',role:'Arcanist',color:'#76d8fa',description:'Punish clustered enemies with chained lightning and electric storms.',stats:{hp:780,mana:380,speed:216,damage:36,range:390,attackInterval:.7},abilities:[ability('Arc Bolt','A bolt jumps to two additional nearby enemies.',6,35,520,'bolt'),ability('Static Field','A lingering electric field damages and slows enemies.',10,45,420,'field'),ability('Overcharge','Gain movement speed and empowered basic attacks.',12,45,0,'charge'),ability('Storm Well','A warned area erupts into a devastating four-second storm.',48,100,480,'storm')]},
 {id:'briar',name:'Briar',role:'Warden',color:'#8bd6aa',description:'Keep allies alive and turn escape routes into hostile ground.',stats:{hp:870,mana:370,speed:216,damage:33,range:380,attackInterval:.65},abilities:[ability('Thornline','A piercing thorn roots the first enemy hero struck.',7,30,560,'thorn'),ability('Mend','Heal yourself and allies in a nearby circle.',10,45,260,'heal'),ability('Brambles','A thorn patch damages and strongly slows enemies.',11,40,420,'bramble'),ability('Sanctuary','Create a healing sanctuary that also reduces incoming damage.',50,100,300,'sanctuary')]},
 {id:'shade',name:'Shade',role:'Duelist',color:'#be9cf5',description:'Find an opening. Blink into the backline and disappear under pressure.',stats:{hp:710,mana:290,speed:250,damage:48,range:125,attackInterval:.48},abilities:[ability('Fan of Knives','Throw three blades; close enemies can be hit by all three.',6,30,420,'knives'),ability('Riftstep','Blink forward, dealing damage at your destination.',10,40,260,'blink'),ability('Smoke Veil','Briefly evade automated targeting; attacking breaks the veil.',13,40,0,'smoke'),ability('Execution Line','Dash through a line; damage increases against wounded heroes.',46,90,520,'execute')]},
 {id:'forge',name:'Forge',role:'Engineer',color:'#e89556',description:'Build a foothold. Support your squad with sentries and repair pulses.',stats:{hp:890,mana:330,speed:207,damage:40,range:360,attackInterval:.65},abilities:[ability('Scrap Cannon','Blast five short-range pellets in a wide cone.',6,30,290,'scrap'),ability('Sentry','Deploy an attackable sentry. Replaces your previous sentry.',14,50,170,'turret'),ability('Repair Pulse','Heal yourself and your sentry; shield nearby allies.',11,40,240,'repair'),ability('Siege Rig','Deploy or overclock a sentry with rapid, explosive fire.',48,95,170,'siege')]}
];
export const ITEMS = [
 {id:'weapon',name:'Weapon',description:'+12 attack damage per rank. Three ranks.',cost:180,costs:[180,300,480]},
 {id:'circuit',name:'Circuit',description:'+10% ability power and 5% cooldown reduction per rank.',cost:180,costs:[180,300,480]},
 {id:'plating',name:'Plating',description:'+150 health and 3% damage reduction per rank.',cost:180,costs:[180,300,480]}
];
export const MAP = {width:3000,height:2200,bases:[{x:260,y:1940},{x:2740,y:260}],lanes:[
 {id:'upper',name:'Foundry',points:[{x:260,y:1940},{x:300,y:750},{x:460,y:410},{x:1100,y:280},{x:2740,y:260}]},
 {id:'middle',name:'Riftway',points:[{x:260,y:1940},{x:880,y:1510},{x:1500,y:1100},{x:2120,y:690},{x:2740,y:260}]},
 {id:'lower',name:'Lowlands',points:[{x:260,y:1940},{x:1900,y:1920},{x:2540,y:1790},{x:2700,y:1450},{x:2740,y:260}]}
],camps:[
 {id:'c0',name:'Ironbacks',x:750,y:1030,radius:125,type:'camp'},
 {id:'c1',name:'Mirelings',x:1150,y:1780,radius:125,type:'camp'},
 {id:'c2',name:'Ironbacks',x:2250,y:1170,radius:125,type:'camp'},
 {id:'c3',name:'Mirelings',x:1850,y:420,radius:125,type:'camp'},
 {id:'warden',name:'Rift Warden',x:1240,y:716,radius:170,type:'boss'}
]};
