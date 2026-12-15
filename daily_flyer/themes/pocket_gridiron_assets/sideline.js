import {weatherSideline} from './weather-presentation.js?v=33';
import {specialStory} from './special-teams.js?v=33';
// Casey Reed is an original fictional PGI reporter. Reports use snapshots of
// this game's lineup and box score. Coach dialogue is labeled PGI fiction.
export const REPORTER={id:'casey',name:'Casey Reed',label:'CASEY',location:'ON THE SIDELINE'};
const intros=[
 'Let’s go down to Casey Reed on the sideline.',
 'Casey Reed has a closer look from field level. Casey?',
 'Before we come back to the board, Casey, what stands out down there?',
 'A quick stop at field level. Here is Casey Reed.',
 'Casey, what should we be looking for on that side?',
 'Casey Reed is down by the bench. What have you got?',
 'Let’s get the view from the other end of the headset.'
];
const tags=[
 ['Back to you, Al. John, I can see the yellow marker from here.','That means the cap is off. Thank you, Casey!'],
 ['Back to the booth. I have the microphone; you two have the comfortable chairs.','A fair division of labor. Thanks, Casey.'],
 ['That is the view from down here. Back to you.','Thanks, Casey. Different angle, same team effort.'],
 ['Back upstairs. I will leave the circles to John.','Good! I brought enough yellow ink for both sidelines.'],
 ['Al, back to you.','Thanks, Casey.'],
 ['That’s the detail I’d keep from down here.','Glad you caught that, Casey.'],
 ['I’ll let you two take it from there.','We’ve got it. Thanks, Casey.'],
 ['One for your notebook, John.','Already underlined it twice.'],
 ['Back upstairs, guys.','Appreciate it, Casey.']
];

export function sidelineSlot(report,visit=0){
 const mode=report.mode||'halftime';
 // One at the break. Pregame and final-whistle visits rotate across games.
 const period=mode==='pregame'?2:mode==='postgame'?3:1;
 if(visit%period!==0)return null;
 const appearance=Math.floor(visit/period),team=appearance%2;
 const weatherIndex=report.segments.findIndex(s=>s.topic==='weather');
 if(mode==='pregame'&&report.weather&&weatherIndex>=0&&appearance%5===0)return {index:weatherIndex,team,appearance,text:weatherSideline(report.weather)};
 if(mode==='pregame'){
  const index=report.segments.findIndex(s=>s.topic==='special');
  const c=report.segments[index]?.context;if(index<0||!c?.kr||!c?.kicker||!c?.punter)return null;
  const lines=[
   `${c.kr} is the selected kickoff returner for ${c.team}, with ${c.pr} handling punts. The return can go left, middle, or right. The blockers need a direction before that ball arrives.`,
   `${c.kicker} handles place kicks for ${c.team}; ${c.punter} handles punts. Power buys distance, but placement and coverage decide what happens after the ball comes down.`,
   `${c.gunner} leads one edge of the ${c.team} coverage unit. A fast trip downfield helps only if the coverage keeps the returner inside the help.`,
   `For ${c.team}, watch ${c.pr} on punts and ${c.kr} on kickoffs. A fair catch can be a useful decision. There is no bonus for running directly into somebody's shoulder pads.`
  ];
  const row=name=>report.rows?.find(r=>r[0]===name)?.[team+1];
  if(row('Quarterback')&&row('Running back')&&appearance%3===0){
   return {index,team,appearance,text:`Keep an eye on ${row('Running back')} for ${report.teams[team].city}. Even on a pass, watch the first two steps. Does he stay home to help ${row('Quarterback')}, or slip out into the flat?`};
  }
  return {index,team:report.segments[index].team,appearance,text:lines[appearance%lines.length]};
 }
 if(!report.box||!report.teams?.[team])return null;
 const index=report.segments.findIndex(s=>s.topic==='special'&&s.visual==='stats');
 if(index<0)return null;
 const b=report.box[team],name=report.teams[team].city,other=report.teams[1-team].city;
 const injury=report.injuries?.find(i=>i.team===team&&!i.returned);
 const stories=[];
 if(injury)stories.push(`A personnel change here for ${name}. ${injury.name} is still out of the rotation. ${injury.backup} is the replacement.`);
 if(b.longest?.yards>=10&&b.longest.player)stories.push(`The one that got away from ${other}? ${b.longest.player} for ${b.longest.yards} yards on a ${b.longest.kind}. That’s the longest gain on the ${name} sheet.`);
 if(b.takeaways)stories.push(`${name} took the ball away ${b.takeaways===1?'once':b.takeaways+' times'}. That’s when you have to watch the bench. The offense can go from sitting down to needing eleven guys in seconds.`);
 const k=b.special;
 if(k&&(k.returnTD||k.inside20||k.fgAttempts||k.kickReturns||k.puntReturns))stories.push(specialStory(report,team));
 if(b.attempts)stories.push(`${name} completed ${b.completions} of ${b.attempts} throws for ${b.passYards} yards. ${b.completions?'From this angle I look at the cushion before the snap. That tells you how much room there is for the quick throw.':'I’d be looking for a short route with a clean release.'}`);
 if(b.rushYards>0)stories.push(`${b.rushYards} yards on the ground for ${name}. I like watching the first defender past the line. If he has to turn his shoulders, the back has a choice of lanes.`);
 if(mode==="halftime"&&report.receivingTeam===team)stories.push(`${report.teams[report.receivingTeam].city} gets the next kickoff. The first matchup out of the locker room is the return unit against the coverage team.`);
 const margin=(report.scores?.[team]??0)-(report.scores?.[1-team]??0);
 stories.push(margin===0?`Nothing between ${name} and ${other} on the scoreboard. I’d start with field position when we look back at this one.`:`${name} ${margin>0?'ahead':'behind'} by ${Math.abs(margin)}. ${Math.abs(margin)<=8?'That’s the difference a single possession can make.':'That puts more than a single possession between these teams.'}`);
 // Each team gets its own turn through the available stories.
 return {index,team,appearance,text:stories[Math.floor(appearance/2)%stories.length]};
}

export function addSideline(report,visit=0){
 const slot=sidelineSlot(report,visit);if(!slot)return report;
 const {index,team,appearance,text}=slot;
 const turn=appearance+(report.mode==='pregame'?0:report.mode==='postgame'?5:2);
 const [tag,response]=tags[turn%tags.length];
 const turns=[{speaker:'al',text:intros[turn%intros.length],pose:'explain'},
  {speaker:REPORTER.id,text:`${text} ${tag}`,pose:appearance%2?'explain':'talk'},
  {speaker:tag.includes('John')?'john':'al',text:response,pose:appearance%2?'nod':'chuckle'}];
 const segments=[...report.segments];
 segments[index]={...segments[index],title:'A word from the field',visual:'sideline',sideline:true,team,turns,closing:null,
  al:turns.filter(t=>t.speaker==='al').map(t=>t.text).join(' '),john:turns.filter(t=>t.speaker==='john').map(t=>t.text).join(' '),
  caption:`${report.teams[team].city} sideline`,tag:'CASEY REED · FIELD REPORT'};
 return {...report,segments};
}
