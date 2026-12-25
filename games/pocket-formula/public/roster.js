'use strict'
// 2026 opening line-up. Original team-inspired colors, equal performance.
const Roster=(()=>{
  const maxPlayers=4
  const teams=[
    ['Ferrari','#fa3635','#ffe783',16,'Charles Leclerc',44,'Lewis Hamilton'],
    ['Mercedes','#28e6ca','#d6eeef',63,'George Russell',12,'Kimi Antonelli'],
    ['McLaren','#ff9117','#151a26',1,'Lando Norris',81,'Oscar Piastri'],
    ['Red Bull Racing','#455ac2','#ffdf29',3,'Max Verstappen',6,'Isack Hadjar'],
    ['Aston Martin','#009b75','#d2f444',14,'Fernando Alonso',18,'Lance Stroll'],
    ['Williams','#35a2ff','#fafcff',23,'Alex Albon',55,'Carlos Sainz'],
    ['Alpine','#ff98cc','#297fe7',10,'Pierre Gasly',43,'Franco Colapinto'],
    ['Haas','#f5f5f6','#ff3545',31,'Esteban Ocon',87,'Oliver Bearman'],
    ['Racing Bulls','#7289ff','#fafbfc',30,'Liam Lawson',41,'Arvid Lindblad'],
    ['Audi','#b8c1cc','#ff422d',27,'Nico Hülkenberg',5,'Gabriel Bortoleto'],
    ['Cadillac','#3b414f','#f8fbff',11,'Sergio Pérez',77,'Valtteri Bottas']
  ]
  // Fictional racecraft profiles, anchored to a driver number so changing
  // seats or grid size never transfers one opponent's habits to another.
  // Scores from 1 to 5: initiative, late braking, apex, tire care, defense.
  function style(attack,brake,apex,care,defend,note){
    return {attack:(attack-1)/4,brake:(brake-1)/4,apex:(apex-1)/4,
      care:(care-1)/4,defend:(defend-1)/4,note}
  }
  const styles={
    16:style(5,5,4,2,3,'Attacks small gaps and brakes late into the apex.'),
    44:style(3,4,3,5,4,'Protects the tires and covers the inside under pressure.'),
    63:style(4,4,5,3,4,'Turns in tight and defends the inside early.'),
    12:style(5,3,4,1,2,'Goes for the first opening and pushes on worn tires.'),
     1:style(4,3,2,4,2,'Takes a wider arc and saves tires for the finish.'),
    81:style(3,4,5,4,3,'Waits for a clear run and clips the apex.'),
     3:style(5,5,5,2,5,'Brakes deep, hugs the inside and defends it firmly.'),
     6:style(4,5,2,2,2,'Brakes late on a wide line and commits early to passes.'),
    14:style(2,4,4,4,5,'Picks passing chances carefully and guards the inside.'),
    18:style(3,2,2,3,4,'Brakes early and holds a wide arc in clean air.'),
    23:style(2,2,3,5,4,'Leaves room under braking and runs long on tires.'),
    55:style(3,3,4,5,3,'Holds a tight line and stretches the stint.'),
    10:style(4,4,3,2,3,'Looks for early openings and carries speed into bends.'),
    43:style(5,4,2,1,3,'Attacks on a wide line and spends tire grip freely.'),
    31:style(3,5,4,3,5,'Defends the inside and brakes at the last moment.'),
    87:style(4,3,5,2,2,'Cuts a tight apex and moves quickly into open space.'),
    30:style(5,4,3,2,5,'Challenges small gaps and fights to hold the inside.'),
    41:style(4,2,4,2,1,'Moves out early to pass and leaves room in defense.'),
    27:style(2,5,2,3,3,'Waits for a speed advantage and brakes deep on a wide line.'),
     5:style(2,2,5,4,2,'Slows early to hold a tight line and preserve grip.'),
    11:style(1,3,2,5,3,'Waits for a big opening and saves tires for long runs.'),
    77:style(2,3,1,4,1,'Uses the widest arc and leaves space for a faster car.')
  }
  const entries=teams.flatMap(([team,color,accent,...pair])=>[0,2].map(i=>({
    team,color,accent,number:String(pair[i]),name:pair[i+1]
  })))
  const home={name:'Car 42',team:'DFE',number:'42',color:'#d7ff20',accent:'#ffffff'}
  // The stock-car series has its own numbers and driver ratings. A seat
  // stays tied to its driver even when a multiplayer guest takes another car.
  const stockPaddock=[
    ['Red Rock','#e74829','#ffde53',
      [4,'Nolan Vega',5,4,5,1,4,'Takes the low line early and tries to keep it.'],
      [14,'Sasha Park',3,3,2,5,2,'Runs high in traffic and saves the tires for the finish.']],
    ['Bay State','#3780ed','#ffcf28',
      [9,'Leah Dyer',4,5,2,3,3,'Stays in the outside draft until a late opening.'],
      [39,'Gavin Walsh',2,2,3,4,2,'Lifts early in the pack and gives the next lane room.']],
    ['Lantern','#ffb41a','#351c62',
      [18,'Jules Rowe',4,4,4,2,5,'Picks the lower lane and defends it under pressure.'],
      [28,'Theo Zhao',1,3,1,5,3,'Takes a patient line around the top of the banking.']],
    ['Ironwood','#078e66','#f4f5b6',
      [2,'Kit Lawson',3,2,4,3,5,'Holds the bottom lane and lifts early behind a slower car.'],
      [22,'Rory Serra',5,5,1,2,1,'Goes around the outside at the first chance.']],
    ['Skywire','#e3f5ff','#df302f',
      [37,'Dani Leal',2,3,5,4,1,'Waits near the apron and leaves space for a pass.'],
      [57,'Micah Snow',4,5,3,2,4,'Brakes late and challenges gaps in the middle lane.']],
    ['Turnpike','#773edc','#48faf5',
      [51,'Sid Gaines',3,4,1,3,4,'Protects a high line through the turns.'],
      [81,'Veronica Cole',5,3,4,2,3,'Moves low for a run at the first sign of daylight.']],
    ['Delta Coast','#28cdea','#1d2051',
      [11,'Nia Cross',1,2,2,5,2,'Waits in line and keeps the tires fresh.'],
      [91,'Russ Webb',4,4,5,3,5,'Guards the shortest path around the speedway.']],
    ['Ridgeway','#f377ac','#142133',
      [8,'Tori Klein',5,5,3,1,4,'Takes a late gap even on tired rubber.'],
      [88,'Owen Blake',3,4,5,4,2,'Runs the inside groove with a steady pace.']],
    ['Alley Cat','#262f42','#fb8129',
      [7,'Avery Payne',5,4,2,2,4,'Makes an early move high and tries to keep the lane.'],
      [77,'Tomas Reid',2,2,4,5,4,'Covers the low lane while conserving rubber.']],
    ['Gulf Tide','#eff82d','#1876ad',
      [26,'Emil Knox',3,5,2,2,5,'Stays fast into traffic and protects the outer groove.'],
      [46,'Carmen Soto',1,1,3,5,1,'Gives up a tight gap to settle into the draft.']],
    ['Six Mile','#ba2435','#f8ebe0',
      [63,'Devin Bell',2,4,5,3,4,'Waits for a strong run on the inside.'],
      [93,'Rae Poole',4,3,1,3,2,'Swings high for a pass and leaves the next lane open.']],
    ['Switchyard','#b9ddff','#6932bc',
      [17,'Callie Benton',4,5,4,2,1,'Takes late openings near the bottom of the banking.'],
      [47,'Dale Garner',3,2,2,4,4,'Defends the upper lane and leaves a braking margin.']],
    ['Flint City','#fa6024','#111c34',
      [24,'Vic Hart',5,4,3,3,2,'Likes to go through the middle while the pack is close.'],
      [64,'Riley Frost',2,3,4,4,3,'Runs a long stint in the lower groove.']],
    ['Blackwater','#27445b','#6cf7ba',
      [3,'Jada McKee',1,3,2,5,4,'Protects a steady outside line until the pack spreads.'],
      [33,'Wes Kirk',4,4,3,3,3,'Makes a move when both lanes open up.']],
    ['Cobalt','#3459de','#e4fb60',
      [15,'Miles Tate',4,3,5,2,4,'Spends tire grip to stay along the apron.'],
      [55,'Kaia Stone',3,1,1,4,3,'Lifts early and takes the high side through the turns.']],
    ['Goldleaf','#ffcf39','#913231',
      [20,'Trey Silva',2,5,3,4,2,'Waits for speed in the draft before making a late move.'],
      [90,'Indie Banks',5,4,4,1,5,'Goes low early and fights for every position.']]
  ]
  const stockStyles={42:style(3,3,3,3,3,'Holds a steady line in the draft.')}
  const stockHome={...home,stock:true,livery:0}
  // Total Chaos selects a machine instead of a numbered driver. Keep a
  // distinct number per class and seat, even when everyone picks the same
  // ride or a guest changes classes after another player has joined.
  const stables=typeof CircusRace!=='undefined'?CircusRace.teams:
    typeof module!=='undefined'&&module.exports&&typeof require==='function'?require('./chariot/race.js').teams:[]
  function chariot(teamIndex){
    const stable=stables[teamIndex]
    return {teamIndex,team:stable?.name||'Aurelia',color:stable?.color||'#ec4428',accent:'#ffe294'}
  }
  // US manual cars. Dimensions in metres, curb weights in lb. The
  // speed caps (mph), gear speeds (m/s) and tire limits are game targets.
  // Model identity travels with the chassis, independent of driver/slot.
  const tuners=[
    {id:'supra',name:'Supra Mk4',make:'Toyota',model:'Supra Mk4 Turbo',year:1993,drive:'RWD',motor:'I6',engine:'3.0 L twin-turbo I6',
      hp:320,torque:315,lb:3480,length:4.52,width:1.81,wheelbase:2.55,redline:6800,gears:[15.8,25.7,36.8,46.6,60,75.5],
      mph:160,push:6.45,brake:9.67,grip:.95,spool:.27,color:'#ff781e',accent:'#222938',
      note:'The second turbo comes on strong. Progressive throttle keeps the rear tires hooked up.'},
    {id:'viper',name:'Viper GTS',make:'Dodge',model:'Viper GTS',year:1997,drive:'RWD',motor:'V10',engine:'8.0 L V10',
      hp:450,torque:490,lb:3375,length:4.49,width:1.92,wheelbase:2.44,redline:6000,gears:[25.8,38.6,52.4,68.7,93,137],
      mph:185,push:7.25,brake:9.1,grip:.98,spool:0,color:'#2458cd',accent:'#f7fbff',
      note:'No stability control. Straighten the wheel before using all 490 lb-ft or the rear can come around.'},
    {id:'sti',name:'WRX STi',make:'Subaru',model:'Impreza WRX STi',year:2004,drive:'AWD',motor:'H4',engine:'2.5 L turbo flat-four',
      hp:300,torque:300,lb:3263,length:4.42,width:1.74,wheelbase:2.54,redline:7000,gears:[14.8,22.6,30.8,40.7,53.3,68.2],
      mph:145,push:7.15,brake:9.43,grip:.90,spool:.18,color:'#2467fa',accent:'#f7c346',
      note:'Launch hard on all four tires. Brake early to keep the nose from pushing wide under power.'},
    {id:'evo',name:'Evo IX',make:'Mitsubishi',model:'Lancer Evolution IX',year:2006,drive:'AWD',motor:'I4',engine:'2.0 L turbo I4',
      hp:286,torque:289,lb:3274,length:4.54,width:1.77,wheelbase:2.63,redline:7000,gears:[16.8,25.9,35.2,47.6,70.5],
      mph:155,push:6.85,brake:10.15,grip:.96,spool:.21,color:'#ef3738',accent:'#252838',
      note:'Quick turn-in and strong braking. Use the front grip to set up an early exit on boost.'},
    {id:'rx7',name:'RX-7 FD',make:'Mazda',model:'RX-7 FD',year:1993,drive:'RWD',motor:'2R',engine:'1.3 L twin-turbo rotary',
      hp:255,torque:217,lb:2789,length:4.29,width:1.76,wheelbase:2.43,redline:8000,gears:[17.8,29.4,42.7,59,82],
      mph:156,push:5.95,brake:9.98,grip:.97,spool:.2,color:'#ffd22d',accent:'#292438',
      note:'A light, short chassis changes direction quickly. Catch the rear early as boost builds.'},
    {id:'z32',name:'300ZX TT',make:'Nissan',model:'300ZX Twin Turbo',year:1996,drive:'RWD',motor:'V6',engine:'3.0 L twin-turbo V6',
      hp:300,torque:283,lb:3532,length:4.31,width:1.79,wheelbase:2.45,redline:7000,gears:[19.5,32.4,48.4,63,83.6],
      mph:155,push:5.54,brake:9.22,grip:.90,spool:.24,color:'#c5ced7',accent:'#303e54',
      note:'The heaviest car here. Finish braking before turn-in and let the twin turbos pull you out.'},
    {id:'s2000',name:'S2000',make:'Honda',model:'S2000',year:2000,drive:'RWD',motor:'I4',engine:'2.0 L VTEC I4',
      hp:240,torque:153,lb:2780,length:4.12,width:1.75,wheelbase:2.4,redline:9000,gears:[19.6,30,41.5,53.2,63.7,73],
      mph:146,push:5.32,brake:9.72,grip:.92,spool:0,color:'#17bdaa',accent:'#202a31',
      note:'Keep it above 6,000 rpm. Downshift before the apex to stay in the power band.'},
    {id:'integra',name:'Integra R',make:'Acura',model:'Integra Type R',year:2001,drive:'FWD',motor:'I4',engine:'1.8 L VTEC I4',
      hp:195,torque:130,lb:2639,length:4.4,width:1.71,wheelbase:2.57,redline:8400,gears:[18.2,27.9,39.1,51.5,67.4],
      mph:143,push:4.95,brake:9.65,grip:.92,spool:0,color:'#fff8df',accent:'#d51f35',
      note:'The front tires steer and drive. Lift to tuck the nose in, then unwind the wheel as you accelerate.'}
  ]
  const byModel=new Map()
  for(const t of tuners){
    const kg=t.lb*.45359237,top=t.mph*.44704,base=.17
    // Wheel power per unit mass limits acceleration as speed builds.
    const watts=t.hp*745.7*(t.drive==='AWD'?.79:.85)/kg
    Object.assign(t,{top,base,watts,air:(watts/top-base)/top**2*.95,
      mass:kg/800,hull:{length:t.length*.5,width:t.width*.5+.065,offset:0}})
    byModel.set(t.id,t)
  }
  const tuner=id=>byModel.get(id)||tuners[0]
  function fitTuners(field,players,choices,track){
    const chosen=new Map()
    function fit(i,spec){
      const count=chosen.get(spec.id)||0
      // Reserve the signature paint for the first driver of each model.
      // Duplicate cars still carry their number and distinguishing trim.
      const color=count?['#bd243f','#d7e6ea','#636a79','#52c68a'][(tuners.indexOf(spec)+count)%4]:spec.color
      field[i]={...field[i],tunerModel:spec.id,color,accent:spec.accent}
      chosen.set(spec.id,count+1)
    }
    for(let slot=0;slot<players;slot++){
      const i=field.length-1-slot
      if(field[i].kind==='tuner')fit(i,tuner(choices?.[slot]))
    }
    // Vary the smaller mixed grids by venue. Peer and host rebuilds
    // must always pick the same rivals, even across a reconnect.
    let order,next=0
    for(let i=0;i<field.length-players;i++)if(field[i].kind==='tuner'){
      if(!order){
        const start=Array.from(track||'').reduce((n,c)=>n+c.charCodeAt(0),0)%tuners.length
        order=tuners.slice(start).concat(tuners.slice(0,start))
        order.sort((a,b)=>chosen.has(a.id)-chosen.has(b.id))
      }
      fit(i,order[next++%order.length])
    }
    return field
  }
  const chaosEntries=[
    {...home,name:'Formula',kind:'formula',stock:false},
    {...stockHome,name:'Stock',kind:'stock',number:'24',team:'Flint City',color:'#fa6024',accent:'#111c34'},
    {name:'Chariot',kind:'chariot',number:'7',...chariot(0),stock:false},
    {name:'Pod',kind:'pod',number:'99',team:'Slipstream',color:'#43e5f0',accent:'#4938c5',stock:false},
    {name:'Motorcycle',kind:'bike',number:'88',team:'Redline',color:'#ff375b',accent:'#f6f4df',stock:false},
    {name:'Prototype',kind:'prototype',number:'51',team:'Port Racing',color:'#56dffa',accent:'#ff6c38',stock:false},
    {name:'ATV',kind:'atv',number:'31',team:'Mesa Works',color:'#ff993b',accent:'#1e2042',stock:false},
    {name:'Rally',kind:'rally',number:'12',team:'Northstar',color:'#296bfb',accent:'#ffdd49',stock:false},
    {name:'Tuners',kind:'tuner',number:'80',team:'Street',color:tuners[0].color,accent:tuners[0].accent,stock:false}
  ]
  const guestNumbers=[[47,46,45],[29,26,25],[8,9,10],[98,97,96],[87,86,85],[52,53,54],[32,33,34],[13,14,15],[79,78,77]]
  const stockEntries=stockPaddock.flatMap(([team,color,accent,...pair],i)=>
    pair.map(([number,name,...profile],j)=>{
      stockStyles[number]=style(...profile)
      return {name,team,number:String(number),stock:true,livery:(i+3*j)%8,
        color:j?accent:color,accent:j?color:accent}
    }))
  // The livery travels with the chassis, including through a Chaos swap.
  // Keep its stable numeric code separate from the driver's grid index.
  const legends=[
    ['jarrett',100,88,'Dale Jarrett',1999,'Ford Taurus','taurus','Quality Care','#1145a3','#ee291f','#ed251d','#fff'],
    ['gordon',101,24,'Jeff Gordon',1997,'Chevrolet Monte Carlo','monte','DuPont','#103293','#fa3535','#fff52e','#080d20'],
    ['earnhardt',102,3,'Dale Earnhardt',1998,'Chevrolet Monte Carlo','monte','GM Goodwrench','#191a20','#c4c7cd','#fff','#bd2b30'],
    ['petty',103,43,'Richard Petty',1970,'Plymouth Superbird','superbird','Petty Blue','#17a5ee','#effaff','#fff','#10375d'],
    ['waltrip',104,11,'Darrell Waltrip',1981,'Buick Regal','regal','Mountain Dew','#f7f7ec','#095037','#fff','#073828'],
    ['allison',105,22,'Bobby Allison',1983,'Buick Regal','regal','Miller High Life','#fcf8ef','#d4a643','#d91c35','#dfb65a'],
    ['elliott',106,9,'Bill Elliott',1985,'Ford Thunderbird','aero','Coors','#df202a','#f5eee4','#fff','#9b6625'],
    ['kulwicki',107,7,'Alan Kulwicki',1992,'Ford Thunderbird','underbird','Hooters','#fffcf2','#ff521a','#9d1e17','#fff5df'],
    ['martin',108,6,'Mark Martin',1998,'Ford Taurus','taurus','Valvoline','#152360','#ef2337','#fff','#e42936'],
    ['stewart',109,20,'Tony Stewart',2002,'Pontiac Grand Prix','pontiac','The Home Depot','#ff6813','#191a20','#fff','#13181f'],
    ['ups',110,88,'Dale Jarrett',2001,'Ford Taurus','taurus01','UPS','#fffdf4','#45271e','#3c241e','#ffbd25','jarrett'],
    ['flames',111,24,'Jeff Gordon',2001,'Chevrolet Monte Carlo','monte01','DuPont Flames','#123792','#ff4418','#ffef23','#061437','gordon'],
    ['wrangler',112,3,'Dale Earnhardt',1987,'Chevrolet Monte Carlo SS Aerocoupe','aerocoupe','Wrangler','#ffdc13','#143b89','#ffdd11','#0b225b','earnhardt'],
    ['stp',113,43,'Richard Petty',1974,'Dodge Charger','charger','STP','#17a9f3','#fe3024','#fff','#17365b','petty']
  ].map(([id,livery,n,name,year,model,body,team,color,accent,ink,outline,alternateOf])=>
    ({id,livery,number:String(n),name,year,model,body,team,color,accent,ink,outline,alternateOf,stock:true}))
  const legendIndex=new Map(legends.flatMap(c=>[[c.id,c],[c.livery,c]]))
  const legend=id=>legendIndex.get(id)

  // A throwback brings its contemporaries and other historic cars onto
  // the same grid. Original races use the untouched roster. Resolve human
  // numbers in join order first, then fill only existing Stock AI seats.
  function fitLegends(field,players,choices){
    if(!choices?.some((id,i)=>i<players&&field.at(-1-i)?.stock&&legend(id)))return field
    const used=new Set(),picked=new Set()
    let spare=99
    function place(i,spec){
      const car=field[i]
      let number=spec?.number??car.number
      if(used.has(number)){
        while(used.has(String(spare))||legends.some(l=>l.number===String(spare)))spare--
        number=String(spare--)
      }
      used.add(number)
      if(!spec&&number===car.number)return
      const next={...car,number,sourceNumber:car.sourceNumber??car.number}
      if(spec){
        // Preserve the underlying team for drafting partners and the
        // 17 shared pit boxes on road courses. Sponsors live in the art.
        const {name,livery,color,accent}=spec
        Object.assign(next,{name,livery,color,accent})
        picked.add(spec.id)
      }
      field[i]=next
    }
    const end=field.length-players
    for(let i=0;i<players;i++){
      const index=field.length-1-i
      place(index,field[index].stock&&legend(choices[i]))
    }
    const rivals=legends.filter(l=>!l.alternateOf&&!picked.has(l.id)&&!used.has(l.number))
    // Spread the classics across the pack, including one alongside the player.
    const slots=[]
    for(let i=end-1;i>=0;i--)if(field[i].stock)slots.push(i)
    const count=Math.min(rivals.length,slots.length)
    const assigned=new Set()
    for(let j=0;j<count;j++){
      const i=slots[Math.floor(j*slots.length/count)]
      place(i,rivals[j])
      assigned.add(i)
    }
    for(let i=0;i<end;i++)if(!assigned.has(i))place(i)
    return field
  }
  function stockGrid(seats){
    // Keep teammates apart in the starting rows, putting player seats last.
    const field=[]
    for(let pass=0;pass<2;pass++)for(let i=0;i<stockPaddock.length;i++){
      const c=stockEntries[2*i+(i+pass)%2]
      if(!seats.includes(c))field.push(c)
    }
    if(!seats.includes(stockHome))field.push(stockHome)
    return field.concat(seats)
  }
  // Each chassis shares the twin-engine model, including one-sided
  // damage. Top speed and braking use m/s and m/s², charge rates are
  // fractions of a full tank per second. Other coefficients are relative
  // to the original Vector, including collision mass and damage resistance.
  const pods=[
    {id:'vector',name:'Vector',tag:'Balanced',note:'Predictable banking and steady boost for a mix of bends and straights.',
      top:125,brake:23,grip:1,response:1,thrust:1,drag:1,boost:1,drain:.28,regen:.13,armour:1,mass:1},
    {id:'dart',name:'Dart',tag:'Agile',note:'Sharp turns and fast recharge reward short bursts, but the light frame dents easily.',
      top:114,brake:27,grip:1.13,response:1.45,thrust:1.09,drag:1.29,boost:.88,drain:.34,regen:.21,armour:.86,mass:.82},
    {id:'hammer',name:'Hammer',tag:'Armored',note:'Reinforced turbines and long boosts carry a heavy frame that needs earlier braking.',
      top:118,brake:19,grip:.92,response:.78,thrust:.9,drag:.98,boost:.91,drain:.20,regen:.11,armour:1.32,mass:1.28},
    {id:'tempest',name:'Tempest',tag:'Top speed',note:'Save the strongest boost for long straights. It drains quickly and recharges slowly.',
      top:138,brake:22,grip:.94,response:.91,thrust:1.02,drag:.91,boost:1.49,drain:.4,regen:.10,armour:.93,mass:.96}
  ]
  const motors=new Map(pods.map(spec=>[spec.id,spec]))
  const pod=id=>motors.get(id)||pods[0]
  // Never add a player's choice to a shared driver template. Rival pods
  // rotate through the other machines before repeating a player's pick.
  function fitPods(field,players,choices){
    const chosen=new Set()
    for(let slot=0;slot<players;slot++){
      const i=field.length-1-slot,c=field[i]
      if(c.kind!=='pod')continue
      const podModel=pod(choices?.[slot]).id
      field[i]={...c,podModel}
      chosen.add(podModel)
    }
    const order=pods.filter(p=>!chosen.has(p.id)).concat(pods.filter(p=>chosen.has(p.id)))
    let next=0
    for(let i=0;i<field.length-players;i++)if(field[i].kind==='pod')
      field[i]={...field[i],podModel:order[next++%order.length].id}
    return field
  }
  // Single-class bikes and pods share racecraft profiles and a fictional
  // championship roster. The kind selects a drivetrain, never a ruleset.
  const motorsport=kind=>kind==='prototype'||kind==='atv'||kind==='rally'||kind==='tuner'
  const dedicated=series=>motorsport(series)||series==='bike'||series==='pod'||series==='chariot'
  const labels={formula:'Formula',stock:'Stock cars',bike:'Bikes',pod:'Pods',chariot:'Chariots',prototype:'Prototypes',atv:'ATVs',rally:'Rally',tuner:'Tuners',chaos:'Total Chaos'}
  const seriesIds=Object.keys(labels)
  const squads=[
    ['Redline','Inez Cruz','Ezra Green'],['Seabird','Sol Alves','Cleo Shen'],
    ['Apex Works','Kit Webb','Omar Diaz'],['Indigo','Zoe Chen','Emil Ruiz'],
    ['Forge','Cal Reyes','Mika Byrne'],['Slipstream','Nina Roy','Devin Kim'],
    ['Disco','Tae Lim','Viv Jones'],['Summit','Mae Ivers','Akio Mori'],
    ['Cloud Nine','Ira Long','Liv Bell'],['Archer','Ada Blake','Kofi Hart'],
    ['Granite','Lex Stone','Pia Costa']
  ]
  const oneMake={}
  for(const kind of ['bike','pod','prototype','atv','rally','tuner']){
    const list=entries.map(({number,color,accent},i)=>{
      const pair=squads[i>>1],a=styles[number]
      const note=a.attack>.7?'Attacks small gaps.':a.defend>.7?'Protects the inside.':'Waits for an opening.'
      const method=a.brake>.7?'Brakes late.':a.apex>.6?'Holds a tight line.':'Takes a wider arc.'
      return {kind,number,team:pair[0],name:pair[1+(i%2)],color:i%2?accent:color,accent:i%2?color:accent,
        style:{...a,note:note+' '+method}}
    })
    const role=kind==='bike'||kind==='atv'?'Rider':kind==='pod'?'Pilot':'Driver'
    oneMake[kind]={list,home:{...home,kind,name:role+' 42'}}
  }
  // Several drivers can race for the same arena stable on larger grids.
  // Stable colors and horses stay consistent between both venues.
  const reins=['Maro','Sabina','Orso','Livia','Aulus','Juno','Titus','Flavia','Lucan','Marcia','Linus',
    'Gaia','Dorian','Drusa','Remus','Viola','Brutus','Julia','Florus','Nona','Pavo','Octavia']
  oneMake.chariot={
    home:{...home,...chariot(0),kind:'chariot',name:'Driver 42'},
    list:entries.map(({number},i)=>{
      const team=chariot((i+1)%8),stable=stables[team.teamIndex],profile=styles[number]
      const attack=(profile.attack+(stable?.aggression??.5))/2
      const defend=(profile.defend+(stable?.nerve??.5))/2
      const move=attack>.65?'Bashes when teams draw level.':attack<.4?'Avoids wheel contact.':'Surges into clear gaps.'
      const line=defend>.6?'Guards the inside.':'Leaves room for a wider exit.'
      return {...team,number,kind:'chariot',name:reins[i],style:{...profile,attack,defend,note:move+' '+line}}
    })
  }
  const entrants=id=>dedicated(id)?oneMake[id].list:id==='stock'?stockEntries:id==='chaos'?chaosEntries:entries
  const local=id=>dedicated(id)?oneMake[id].home:id==='stock'?stockHome:home
  // Saved races and older clients selected the car type through the track.
  // An explicit series always wins, even on either of the two ovals.
  const series=(track,choice)=>choice??(track==='talladega'?'stock':'formula')
  const valid=(id,track,choice)=>Number.isInteger(id)&&!!entrants(series(track,choice))[id]
  const sizes=[6,12,22]
  const size=n=>n===33||sizes.includes(n)?n:22
  // The previous garage saved array offsets. Migrate by driver, so a team
  // change or reassigned racing number never silently selects a stranger.
  const oldGrid=[0,11,1,2,4,5,6,20,8,9,10,null,12,14,18,null,null,null,21,null]
  function saved(key,legacy){
    if(key){const id=entries.findIndex(c=>c.number===key);return valid(id)?id:null}
    return oldGrid[legacy]??null
  }
  function sprintGrid(seats,gridSize,pool){
    // Mix team colors through the pack and spread small grids across teams.
    const field=[],seen=new Set(seats.map(c=>c.team))
    for(let pass=0;pass<2;pass++){
      teams.forEach((_,i)=>{
        for(const side of [i%2,1-i%2]){
          const car=pool[i*2+side]
          if(seen.has(car.team)!==!!pass||seats.includes(car)||field.includes(car))continue
          field.push(car)
          seen.add(car.team)
        }
      })
    }
    return field.slice(0,Math.min(22,size(gridSize))-seats.length).concat(seats)
  }
  function chaosGrid(drivers,gridSize,playersOnly){
    const n=Math.min(maxPlayers,Math.max(1,playersOnly||drivers.length))
    const seats=Array.from({length:n},(_,slot)=>{
      const id=valid(drivers[slot],null,'chaos')?drivers[slot]:0
      const car={...chaosEntries[id]}
      if(slot){
        car.number=String(guestNumbers[id][slot-1])
        car.color=['#ffcf33','#b790ff','#60eba7'][slot-1]
        if(car.stock)car.livery=slot
        if(car.kind==='chariot')Object.assign(car,chariot(slot))
      }
      return car
    }).reverse()
    if(playersOnly)return seats
    const count=(sizes.includes(gridSize)?gridSize:12)-n
    // Prioritize missing classes on small grids. A full cycle always
    // contains one of each, even if four riders picked the same machine.
    const taken=new Set(seats.map(c=>c.kind))
    const order=chaosEntries.map(c=>c.kind).sort((a,b)=>taken.has(a)-taken.has(b))
    const used=new Set(seats.map(c=>c.number))
    let formula=0,stock=0,team=4,spare=60
    // In the partial third cycle of classes use smaller vehicles alongside
    // parked players. Leave a clear lane for foot starts and recovery.
    const tail=['prototype','atv','bike']
    const ai=Array.from({length:count},(_,i)=>{
      const kind=tail[i-2*order.length]??order[i%order.length]
      const base=kind==='stock'?stockEntries[stock++]:entries[formula++]
      const car={...base,kind,stock:kind==='stock',sourceNumber:base.number}
      if(kind==='chariot')Object.assign(car,chariot(team++%8))
      while(used.has(car.number))car.number=String(spare++)
      used.add(car.number)
      return car
    })
    return ai.concat(seats)
  }
  // Assign seats in join order, from the back of the grid. Adding a
  // guest must never change an earlier driver's assigned car.
  function grid(drivers=[],gridSize,track,choice,playersOnly=0,podChoices,tunerChoices,legendChoices){
    const n=Math.min(maxPlayers,Math.max(1,playersOnly||drivers.length))
    if(choice==='chaos'){
      const field=fitPods(chaosGrid(drivers,gridSize,playersOnly),n,podChoices)
      return fitLegends(fitTuners(field,n,tunerChoices,track),n,legendChoices)
    }
    const id=series(track,choice),stock=id==='stock'
    const pool=entrants(id),custom=local(id)
    const select=id=>valid(id,track,choice)?pool[id]:custom
    const seats=[select(drivers[0])]
    const build=()=>stock?stockGrid(seats):sprintGrid(seats,gridSize,pool)
    let field=build()
    for(let slot=1;slot<Math.min(drivers.length,maxPlayers);slot++){
      const id=drivers[slot]
      let car=select(id)
      if(seats.includes(car)){
        // Prefer a teammate. Stock has always paired duplicate #42s
        // with the last roster entry. Otherwise take the next open car.
        car=car===custom?(stock?pool.at(-1):null):pool[id^1]
      }
      if(!car||seats.includes(car))seats.unshift(field.at(-1-slot))
      else{
        seats.unshift(car)
        field=build()
      }
    }
    // Resolve duplicates from the normal roster first. A small private
    // field then contains just the occupied seats, with no placeholder cars.
    if(playersOnly)field=field.slice(-playersOnly)
    if(stock)return fitLegends(field,n,legendChoices)
    if(id==='tuner')return fitTuners(field,n,tunerChoices,track)
    return id==='pod'?fitPods(field,n,podChoices):field
  }
  return {maxPlayers,legends,legend,pods,pod,tuners,tuner,dedicated,motorsport,labels,seriesIds,entrants,local,home,entries,valid,grid,size,saved,series,styles,stockEntries,stockHome,stockStyles,chaosEntries}
})()

if(typeof module!=='undefined'&&module.exports)module.exports=Roster
