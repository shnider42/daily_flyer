/** Character identity and original conversation material shared by UI and world. */
const profiles = {
  bulma: {
    name:'Bulma', title:'Capsule Corporation · Field engineer', shortRole:'Engineer & explorer', color:'#71ddd2', activity:'radar',
    description:'A scientist with a toolkit, a stubborn streak, and a solution that usually starts with taking something apart.',
    barks:['That signal is real. The interference is the problem.','Mind the instruments. They cost more than the bench.','A spare capsule beats carrying everything by hand.'],
    topics:[
      {id:'radar',label:'The Dragon Radar',lines:['Dragon Balls give off a very particular signal. My radar can pick it out, but a damaged receiver turns every rock into a promising lead.','Bring me the three missing components around the outpost. Once the receiver works, we can calibrate it in the field and improve its range.']},
      {id:'fieldwork',label:'Why work out here?',lines:['Because the interesting readings are out here. A laboratory is useful, but it cannot tell me what landed beyond that ridge.','You handle the things with teeth. I will handle the equipment that tells us where they are.']},
      {id:'capsules',label:'Capsule equipment',lines:['A capsule is only useful if the equipment inside it works. I test the housings, seals, and power regulators before anything leaves this bench.','Finish the radar field tests and I can fit upgrades to your training kit. They cost Zeny; replacing equipment after someone blasts it is surprisingly expensive.']},
    ],
  },
  roshi: {
    name:'Master Roshi',title:'Turtle School · Founding master',shortRole:'Fundamentals & recovery',color:'#f2ba75',activity:'teaching',
    description:'The old master still believes a strong fighter needs balance, patience, a good meal, and a reason to come home.',
    barks:['A little less hurry. Let your feet catch up.','There is time to train, and time for lunch.','A good stance survives a bad surprise.'],
    topics:[
      {id:'school',label:'The Turtle School',lines:['Everyone wants the big technique first. I want to see how you stand, how you breathe, and whether you remember to come back after a hard day.','Break the training dummies, then return to me. Your first lesson in ki starts there.']},
      {id:'conditioning',label:'Training beyond a fight',lines:['Take the coastal route, cross the dunes, and find your way through the foothills. Keep moving even when nobody is chasing you.','Finish a conditioning session as well. Training is the small work you repeat, not just the dramatic part people remember.']},
      {id:'rest',label:'A moment to recover',lines:['Sit down when you need to. There is no medal for arriving at the next fight already exhausted.','Speak with me after your lesson and I will help you get back on your feet. Keep a Senzu for the moments when you cannot make it home.']},
    ],
  },
  krillin: {
    name:'Krillin',title:'Turtle School · Precision specialist',shortRole:'Destructo Disc & technique',color:'#ffd779',activity:'relaxed',
    description:'A quick-thinking fighter who makes a narrow opening matter.',
    barks:['A clean angle. That is all you need.','I put up two practice targets near the beach.','You can be careful and brave at the same time.'],
    topics:[
      {id:'precision',label:'A disc, not a blast',lines:['A blast spreads its force. A disc needs a thin, steady edge. Give it a moment above your hand, then commit to a clear line.','It does not chase anyone. Move first, find the angle, and throw when you can see the whole path.']},
      {id:'practice',label:'The practice targets',lines:['Those two round targets near the shore are built to reset. You can keep working on your aim without destroying the whole training ground.','Once you know Destructo Disc, land a throw on each target for my precision request. Repeating the same easy shot will not finish the exercise.']},
      {id:'size',label:'Fighting someone stronger',lines:['Watch the space around them. If all you see is the opponent, you miss the rock behind you and the opening beside them.','A dodge is useful because of where you end up. Make that position count.']},
    ],
  },
  piccolo: {
    name:'Piccolo',title:'Wasteland dojo · Ki master',shortRole:'Ki control & flight',color:'#b6d39a',activity:'meditating',
    description:'A severe teacher who watches the hesitation before a strike as closely as the strike itself.',
    barks:['Settle your breathing.','You are announcing the next move.','Keep your energy beneath you.'],
    topics:[
      {id:'control',label:'Controlling ki',lines:['Stop pouring energy into every movement. Hold it until you have a purpose for it.','Charge with room around you. If you stand still in front of an opponent, they will decide when your practice ends.']},
      {id:'flight',label:'Holding your altitude',lines:['Flight is a continuous act of control. Keep enough energy in reserve to come down where you choose.','Climb to gain a clear view. Descend when you need cover. Height is useful only if you still understand the ground below.']},
      {id:'arrival',label:'The impact crater',lines:['The creatures in this valley are a warning. The power beyond the crater is something else.','When you are ready, go east. If you are not ready, train. There is no benefit in pretending.']},
    ],
  },
  dende: {
    name:'Dende',title:'Ajisa Village · Healer',shortRole:'Village aid & recovery',color:'#a7e8a5',activity:'relaxed',
    description:'A young healer keeping the remaining villagers supplied while scouts occupy the waterways.',
    barks:['The supply capsules must still be nearby.','Thank you for coming back.','There are people beyond the fighting.'],
    topics:[
      {id:'supplies',label:'Helping the village',lines:['We moved supplies when the scouts arrived. Some capsules were left along the paths outside the village.','Bring back what you can. A small delivery makes a difference to someone who cannot leave home.']},
      {id:'namek',label:'These quiet islands',lines:['The water makes the villages seem close. The paths between them are longer than they look.','Watch the shore before crossing. The scouts use those same narrow approaches.']},
      {id:'elder',label:'The village elder',lines:['The elder is north of the landing site, beyond the pools. First we need to make the paths safe.','He will know what to ask of you when the scouts are gone.']},
    ],
  },
  elder: {
    name:'Village Elder',title:'Namek · Keeper of the sanctuary',shortRole:'The village’s Dragon Balls',color:'#d7d7ac',activity:'meditating',
    description:'The sanctuary’s keeper measures a victory by what remains safe afterward.',
    barks:['The village remembers who helped.','Listen to this place before you leave.'],
    topics:[
      {id:'safety',label:'What the village needs',lines:['A path is not safe because a strong fighter can cross it. It is safe when our children can cross it.','Return the scattered Dragon Balls and give the village that peace.']},
      {id:'strength',label:'The purpose of strength',lines:['You will find many reasons to become stronger. Keep one reason that has nothing to do with yourself.','You have already seen how easily power can empty a home. Remember what it takes to bring people back.']},
    ],
  },
  kingkai: {
    name:'King Kai',title:'Other World · Master of gravity',shortRole:'Advanced conditioning',color:'#a9dbf6',activity:'teaching',
    description:'A demanding trainer with a tiny planet, a very heavy training routine, and plenty of confidence in his own jokes.',
    barks:['Small planet. Big training bill.','Yes, the gravity is supposed to feel like that.','Try walking before you make a dramatic entrance.'],
    topics:[
      {id:'gravity',label:'Training in this gravity',lines:['Ordinary movement takes more effort here. That makes every trip across the lawn part of your training.','Choose a discipline in Training. Conditioning here awards more experience, and the training orbs restore ki as you explore.']},
      {id:'planet',label:'A whole world this small?',lines:['Everything I need is here. A house, a road, space to train, and an excellent view.','The lack of room for a long walk is why I recommend taking several short ones.']},
    ],
  },
};

export function canonicalNpcId(value){
  const id=String(value||'').toLowerCase().replace(/[\s_-]/g,'');
  return ['capsule','namekcapsule','bulma'].includes(id)?'bulma':id;
}
export function getCharacterProfile(id){return profiles[canonicalNpcId(id)]||{name:'Traveler',title:'A world worth exploring',shortRole:'Traveler',color:'#d2e3cf',activity:'idle',description:'',topics:[],barks:[]};}
export function getCharacterProfiles(){return Object.entries(profiles).map(([id,profile])=>({id,...profile}));}
