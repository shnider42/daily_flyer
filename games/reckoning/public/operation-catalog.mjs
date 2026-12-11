/** Optional local actions, not reconstructions of named units or biographies.
 * The historical setting is documented; every viewpoint, order and map is fiction.
 * Standalone operations never change Karl's campaign choices or checkpoint.
 */
const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const clone = value => JSON.parse(JSON.stringify(value));

export const OPERATION_SOURCES = freeze([
  {id:'ops-dunkirk',title:'Defeat in the West, 1940',institution:'National Army Museum',url:'https://www.nam.ac.uk/explore/defeat-west'},
  {id:'ops-tobruk',title:'Battles for Tobruk',institution:'Australian War Memorial',url:'https://www.awm.gov.au/collection/E84833'},
  {id:'ops-stalingrad',title:'German Defeat at Stalingrad',institution:'United States Holocaust Memorial Museum',url:'https://encyclopedia.ushmm.org/content/en/timeline-event/holocaust/1942-1945/german-defeat-at-stalingrad'},
  {id:'ops-kursk',title:'Background to the Battle of Kursk',institution:'The Tank Museum',url:'https://tankmuseum.org/article/background-battle-kursk'},
  {id:'ops-ortona',title:'The Canadians at Ortona',institution:'Canadian Army',url:'https://www.canada.ca/en/army/services/line-sight/articles/2022/01/assimilating-urban-battle-experience-the-canadians-at-ortona.html'},
  {id:'ops-carentan',title:'Invasion of Normandy: Battle of Carentan',institution:'Army University Press',url:'https://www.armyupress.army.mil/staff-rides/virtual-staff-ride/invasion-of-normandy/'},
  {id:'ops-airborne',title:'Records Relating to D-Day',institution:'National Archives, United States',url:'https://www.archives.gov/research/military/ww2/d-day'},
  {id:'ops-ardennes',title:'Battle of the Bulge',institution:'United States Army',url:'https://www.army.mil/botb/'},
  {id:'ops-berlin',title:'World War II in Eastern Europe, 1942–1945',institution:'United States Holocaust Memorial Museum',url:'https://encyclopedia.ushmm.org/content/en/article/world-war-ii-in-eastern-europe-1942-1945'},
  {id:'ops-occupation',title:'The German Military and the Holocaust',institution:'United States Holocaust Memorial Museum',url:'https://encyclopedia.ushmm.org/content/en/article/the-german-military-and-the-holocaust'},
]);

const fictionNote = 'The local action, playable people and compressed map are fictional. Historical context is documented separately. Completing an order is not an endorsement of the invasion or an acquittal of its participants.';
const operations = [
  {
    id:'dunkirk-1940',title:'The canal road',date:'Late May 1940',year:1940,location:'Dunkirk perimeter · fictional canal sector',theaterLabel:'Dunkirk',anchorChapterId:'easy-report',
    viewpoint:{name:'Karl Adler',role:'Reserve signals soldier',kind:'karl'},excludeWhen:[],
    summary:'A canal crossing, an exposed towpath, and a radio that calls the campaign finished while the fighting continues.',
    briefing:[{speaker:'Karl',text:'From the signal post I can see boats through the smoke. The radio calls it a victory. On the bank below us, a family waits for someone to tell them which road is still open.'},{speaker:'Orders',text:'Cross by the towpath, reconnect the relay, then hold the approach while the signals section pulls back from the water. The far bank has longer sight lines than the streets behind it.'}],
    facts:[{text:'German forces defeated France and forced the British Expeditionary Force from continental Europe in 1940. The evacuation at Dunkirk nevertheless rescued a large Allied force; a German military victory and a successful evacuation are not contradictory descriptions.',sourceIds:['ops-dunkirk']}],
    debrief:['The relay returns to service. It is a useful military result within an invasion. Across the Channel, evacuated soldiers will fight again.','Karl writes down the family on the bank. Writing it down does not open the road for them.'],
    mission:{terrain:'town',mode:'hold',seed:19400531,enemyCount:18,artillery:.25,weather:'overcast',weapon:'kar98k',enemyNation:'british',enemyLabel:'British and French rearguards',objective:'Cross the canal approach, repair the relay and cover the signals team’s withdrawal.',tasks:[{kind:'reach',label:'Reach the canal approach'},{kind:'interact',label:'Reconnect the canal relay',duration:3},{kind:'hold',label:'Cover the signals team',duration:28,automatic:true},{kind:'extract',label:'Withdraw along the towpath'}]},
  },
  {
    id:'tobruk-1941',title:'Beyond the wire',date:'April 1941',year:1941,location:'Tobruk perimeter · fictional Axis signal position',theaterLabel:'Tobruk',anchorChapterId:'east',
    viewpoint:{name:'Otto Keller',role:'German signals corporal in North Africa',kind:'parallel'},excludeWhen:[],
    summary:'A separate soldier’s account: open desert, concrete positions, dust, and a siege that does not bring the promised quick capture.',
    briefing:[{speaker:'Parallel account',text:'Otto Keller is a fictional signals corporal. Karl is not in North Africa. This dispatch shows another front without moving Karl away from his established route.'},{speaker:'Otto',text:'The wire runs out into ground with nowhere to disappear. A vehicle can cross it in a moment. On foot, each burst seems to hold you there.'},{speaker:'Orders',text:'Reach the damaged forward cable, recover the stranded operator and return behind the stone works. The fortress has not fallen.'}],
    facts:[{text:'The 1941 siege of Tobruk was resisted by Australian, British and other Allied troops, supplied by sea. The siege was lifted later that year. Axis forces captured Tobruk in June 1942, a separate battle.',sourceIds:['ops-tobruk']}],
    debrief:['Otto’s section brings one operator back. The 1941 siege continues without the quick Axis victory promised to them.','This is one invented military account of a colonial battlefield. It does not make Libya an empty place or Rommel’s campaign separate from Axis aggression.'],
    mission:{terrain:'desert',mode:'rescue',seed:19410418,enemyCount:18,artillery:.32,weather:'dust',weapon:'kar98k',enemyNation:'british',enemyLabel:'Commonwealth defenders',objective:'Follow the cable through the desert positions, recover the operator and return to shelter.',tasks:[{kind:'reach',label:'Reach the exposed cable run'},{kind:'rescue',label:'Recover the stranded operator',duration:3},{kind:'extract',label:'Return behind the stone works'}]},
  },
  {
    id:'stalingrad-1942',title:'The room across the street',date:'October 1942',year:1942,location:'Stalingrad · fictional factory quarter',theaterLabel:'Stalingrad',anchorChapterId:'road-out',
    viewpoint:{name:'Friedrich Weber',role:'German infantry signal runner',kind:'parallel'},excludeWhen:[],
    summary:'A separate account in a ruined factory quarter: adjoining rooms, broken walls, Soviet automatic fire and civilians still sheltering nearby.',
    briefing:[{speaker:'Parallel account',text:'Friedrich Weber is fictional. This account does not place Karl inside the Stalingrad pocket or erase the campaign’s choice to desert.'},{speaker:'Friedrich',text:'The map still draws a whole block. There are three standing rooms and a stair that ends in daylight. In a cellar somebody is boiling water.'},{speaker:'Orders',text:'Pass through the workshop, restore the local telephone and bring the runner to the sheltered lane. Walls may be broken by blast; the street is observed.'}],
    facts:[{text:'The battle for Stalingrad ended with the defeat and surrender of the German forces trapped there in the winter of 1942–1943. This October scene is an invented local action before that encirclement and surrender.',sourceIds:['ops-stalingrad']}],
    debrief:['One message passes across a street. The larger battle is not resolved, and Friedrich’s eventual fate is not supplied as a reward.','The civilians in the cellar are living in a city Germany invaded. The attacker’s fear does not change that relationship.'],
    mission:{terrain:'town',mode:'rescue',seed:19421019,enemyCount:22,artillery:.42,weather:'overcast',weapon:'mp40',enemyNation:'soviet',enemyLabel:'Soviet defenders',objective:'Move through the factory blocks, reconnect the telephone and extract the wounded runner.',tasks:[{kind:'reach',label:'Cross into the workshop block'},{kind:'interact',label:'Restore the local telephone',duration:3},{kind:'rescue',label:'Recover the runner',duration:3},{kind:'extract',label:'Reach the sheltered lane'}]},
  },
  {
    id:'kursk-1943',title:'The field telephone',date:'July 1943',year:1943,location:'Kursk salient · fictional forward communications sector',theaterLabel:'Kursk',anchorChapterId:'missing-names',
    viewpoint:{name:'Karl Adler',role:'Reserve signals soldier who remained in service',kind:'karl'},excludeWhen:['leaveEarly'],
    summary:'Karl’s continuing-service route: broad fields, gun pits, armoured movement, and another offensive that will fail.',
    briefing:[{speaker:'Karl',text:'There is enough open ground to see the next ditch. That is not the same as reaching it. The tanks pass, and the telephone crew waits for the dust to settle.'},{speaker:'Orders',text:'Move through the drainage cuts, reconnect the field post and withdraw the cable team before the next barrage. Crossing a vehicle’s lane gives it no reason to stop.'}],
    facts:[{text:'The German offensive at Kursk began in July 1943. The wider battle ended with the Soviet Union retaining the initiative on the Eastern Front. This mission depicts a fictional signals task, not a reconstruction of the tank battle at Prokhorovka.',sourceIds:['ops-kursk']}],
    debrief:['Karl completes another assignment because he chose to remain. The record of what he knew now sits beside the record of work he continued to do.','The battle will end in German failure. That outcome does not make the earlier decision unavoidable.'],
    mission:{terrain:'field',mode:'withdraw',seed:19430707,enemyCount:22,artillery:.48,weather:'clear',weapon:'kar98k',enemyNation:'soviet',enemyLabel:'Soviet infantry and armour',objective:'Use the drainage cuts, connect the forward post and bring the cable team back.',tasks:[{kind:'reach',label:'Reach the drainage cut'},{kind:'interact',label:'Connect the field telephone',duration:4},{kind:'hold',label:'Cover the cable team',duration:24,automatic:true},{kind:'extract',label:'Withdraw from the vehicle lane'}]},
  },
  {
    id:'ortona-1943',title:'Walls without rooms',date:'December 1943',year:1943,location:'Ortona · fictional residential block',theaterLabel:'Italy · Ortona',anchorChapterId:'missing-names',
    viewpoint:{name:'Otto Keller',role:'Fictional signals corporal later assigned to Italy',kind:'parallel'},excludeWhen:[],
    summary:'Otto’s later assignment: narrow streets, connected interiors, breached walls and Canadian infantry beyond the next corner.',
    briefing:[{speaker:'Parallel account',text:'This is a later fictional assignment for Otto Keller, separate from Karl’s route. It is not a claim that one real unit followed this biography.'},{speaker:'Otto',text:'The family has moved downstairs. We are told the upper floor is a position now. I can hear their crockery each time a shell shakes the walls.'},{speaker:'Orders',text:'Cross the block through the courtyards. Reach the cut-off operator and take the rear lane. Watch the upper observation positions and the broken interior walls.'}],
    facts:[{text:'Canadian troops captured Ortona in December 1943 after costly urban fighting. Connected buildings, rubble and street exposure shaped the fighting. The playable block and its occupants are fictional.',sourceIds:['ops-ortona']}],
    debrief:['The team leaves through a wall that was somebody’s kitchen. The residents have no equivalent order telling them where safety has moved.','Otto survives this local withdrawal. The game does not convert that survival into a defence of the occupation.'],
    mission:{terrain:'town',mode:'rescue',seed:19431223,enemyCount:21,artillery:.3,weather:'rain',weapon:'mp40',enemyNation:'canadian',enemyLabel:'Canadian infantry',objective:'Cross the connected courtyards, recover the operator and withdraw through the rear lane.',tasks:[{kind:'reach',label:'Enter the connected courtyard'},{kind:'rescue',label:'Recover the cut-off operator',duration:3},{kind:'extract',label:'Withdraw through the rear lane'}]},
  },
  {
    id:'carentan-1944',title:'The bell tower road',date:'June 1944',year:1944,location:'Near Carentan · fictional causeway and church square',theaterLabel:'Normandy · Carentan',anchorChapterId:'different-order',
    viewpoint:{name:'Karl Adler',role:'Signals soldier on the continuing-service route',kind:'karl'},excludeWhen:['leaveEarly','leaveLate'],requireFlags:{leaveLate:false},
    summary:'Causeways and flooded ground limit movement. American airborne infantry advance from the hedgerows; a church tower observes the long road.',
    briefing:[{speaker:'Karl',text:'The road is dry because somebody raised it above the fields. Everywhere else the water decides where we can walk. From the tower, a man can watch the whole approach.'},{speaker:'Orders',text:'Reach the church-square relay, cover the causeway and pull the section through the orchard. The American paratroopers are already fighting on the ground. Keep the civilians’ shelter clear.'}],
    facts:[{text:'Taking Carentan helped join the American Utah and Omaha beachheads. The 101st Airborne attacked German defenders, and later German counterattacks were repelled with armoured support. The church observation position and local mission here are fictional.',sourceIds:['ops-carentan']},{text:'The major American airborne landings in Normandy began on 6 June 1944. Paratroopers around Carentan subsequently fought as infantry; this scene does not depict a new parachute landing into the town.',sourceIds:['ops-airborne']}],
    debrief:['Karl’s team leaves its position. Carentan and the beachhead link cannot be won back by the result of this small encounter.','A tower gave someone a view of the road. It gave nobody the right to treat the people below as scenery.'],
    mission:{terrain:'bocage',mode:'withdraw',seed:19440611,enemyCount:22,artillery:.34,weather:'overcast',weapon:'g43',enemyNation:'american',enemyLabel:'American airborne infantry',objective:'Reach the church-square relay, cover the causeway and withdraw by the orchard.',tasks:[{kind:'reach',label:'Reach the church-square relay'},{kind:'hold',label:'Cover the causeway withdrawal',duration:30,automatic:true},{kind:'extract',label:'Withdraw through the orchard'}]},
  },
  {
    id:'ardennes-1944',title:'One road through the trees',date:'December 1944',year:1944,location:'Ardennes · fictional river crossing',theaterLabel:'Ardennes',anchorChapterId:'different-order',
    viewpoint:{name:'Emil Brandt',role:'Fictional German signals sergeant',kind:'parallel'},excludeWhen:[],
    summary:'A separate account: snow, a narrow bridge, American resistance, vehicles sharing one road, and a retreat through woods.',
    briefing:[{speaker:'Parallel account',text:'Emil Brandt is a fictional signals sergeant. Karl’s desertion or surrender remains in effect; this operation cannot place him back in German service.'},{speaker:'Emil',text:'Every driver asks whether the bridge is open. Every person on foot asks where to go if it closes. Headquarters asks how quickly we can move.'},{speaker:'Orders',text:'Hold the crossing while the rear section passes. Then trigger the prepared demolition and leave by the secondary crossing. Clear the bridge before you destroy it.'}],
    facts:[{text:'The German Ardennes offensive began on 16 December 1944. Dense woods and limited roads made crossings and road junctions important. The offensive failed; the playable bridge action and the character are fictional.',sourceIds:['ops-ardennes']}],
    debrief:['The bridge is broken. The main road has stopped being an option for soldiers and civilians alike.','Emil’s section leaves by another crossing. A successful local demolition does not change the failed offensive or the lives it disrupted.'],
    mission:{terrain:'winter',mode:'withdraw',seed:19441222,enemyCount:22,artillery:.28,weather:'snow',weapon:'mp40',enemyNation:'american',enemyLabel:'American infantry',objective:'Hold the bridge, demolish the cleared crossing and withdraw by the secondary route.',tasks:[{kind:'reach',label:'Reach the bridge control point'},{kind:'hold',label:'Cover the rear section',duration:30,automatic:true},{kind:'interact',label:'Demolish the cleared main bridge',duration:4,bridgeAction:'demolish',bridgeId:'main-bridge'},{kind:'extract',label:'Withdraw by the secondary crossing'}]},
  },
  {
    id:'berlin-1945',title:'The cellar door',date:'April 1945',year:1945,location:'Berlin · fictional canal-side residential quarter',theaterLabel:'Berlin',anchorChapterId:'what-you-say',
    viewpoint:{name:'Paul Voss',role:'Fictional adult German signals soldier in Berlin',kind:'parallel'},excludeWhen:[],
    summary:'A separate final account: tram tracks, barricades, ruined homes and a cellar full of people who need a way out.',
    briefing:[{speaker:'Parallel account',text:'Paul Voss is a fictional adult soldier. Karl’s ending is not rewritten to put him in Berlin. This local action is about leaving a collapsing position and helping people reach shelter.'},{speaker:'Paul',text:'The notice on the wall promises relief. The wall behind it opens into the next street. A woman in the cellar asks whether the door at the far end still opens.'},{speaker:'Orders',text:'Reach the cellar entrance, clear the sheltered passage and withdraw through the canal quarter. The city cannot be saved for the regime by holding this block.'}],
    facts:[{text:'Soviet forces encircled Berlin in April 1945 and captured the city in the final weeks of the European war. Germany’s defeat did not erase the persecution and mass murder carried out by the Nazi regime and its collaborators.',sourceIds:['ops-berlin','ops-occupation']}],
    debrief:['The passage opens and some people can move. Others remain outside the part of the city Paul can see.','The operation ends with withdrawal, not a heroic last stand for the regime. Surviving witnesses still face the work of accounting for what happened.'],
    mission:{terrain:'town',mode:'withdraw',seed:19450427,enemyCount:22,artillery:.44,weather:'overcast',weapon:'mp40',enemyNation:'soviet',enemyLabel:'Soviet infantry',objective:'Reach the cellar entrance, open the sheltered passage and withdraw with the local group.',tasks:[{kind:'reach',label:'Reach the cellar entrance'},{kind:'interact',label:'Open the sheltered passage',duration:4,civilianAction:'evacuate'},{kind:'extract',label:'Withdraw through the canal quarter'}]},
  },
];

export const OPERATIONS = freeze(operations.map(operation => ({
  ...operation,fictionNote,
  sourceIds:[...new Set(operation.facts.flatMap(fact => fact.sourceIds))],
  mission:{...operation.mission,id:operation.id,operationId:operation.id,theater:operation.id,year:operation.year,date:operation.date,title:operation.title,playerName:operation.viewpoint.name,playerNation:'german',squadCount:2,completionText:operation.debrief[0]},
})));

export function getOperation(id){
  const operation=OPERATIONS.find(item=>item.id===id);
  return operation?clone(operation):null;
}

export function createOperationMission(id){
  return getOperation(id)?.mission??null;
}

/** Eligibility does not select a chapter or write saves. The caller can display
 * an operation at its anchorChapterId; standalone replay always shows all eight.
 */
export function availableOperations(flags={}, {standalone=false}={}){
  return OPERATIONS.filter(operation=>standalone||(
    !operation.excludeWhen.some(key=>flags[key]===true)&&
    Object.entries(operation.requireFlags||{}).every(([key,value])=>Object.hasOwn(flags,key)&&flags[key]===value)
  )).map(clone);
}
