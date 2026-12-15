// Fictional PGI coaches respond only to the current simulated game.
export function coachInterview(report,visit=0){
 if(report.mode!=='halftime'||!report.box)return null;
 const team=visit%2,t=report.teams[team],b=report.box[team],other=report.box[1-team];
 const margin=report.scores[team]-report.scores[1-team];
 const situation=margin<0?`Down ${-margin}`:margin>0?`Up ${margin}`:'All square';
 const lost=b.fumblesLost+b.interceptions;
 const questions=[];
 if(lost)questions.push([`Coach, ${lost===1?'one giveaway':lost+' giveaways'} so far. What can you clean up right away?`,
  b.interceptions?'If the window closes, let it go. I’d rather have another down than force the ball in there.':'Two hands in traffic. You can fight for the extra yard once you’ve tucked it away.']);
 if(b.longest?.player&&b.longest.yards>=10)questions.push([`What did you like about that ${b.longest.yards}-yard gain by ${b.longest.player}?`,
  'We gave him room. Watch the guys away from the ball on that play. That’s the effort I want again.']);
 if(b.attempts)questions.push([`${b.completions} of ${b.attempts} through the air. Where do you want the first read?`,
  b.completions*2>=b.attempts?'Keep taking the short one until they walk somebody up. Then look behind him.':'Let’s give our quarterback an easy throw early. Get the ball out before the rush gets home.']);
 if(b.rushYards>0)questions.push([`${b.rushYards} rushing yards, Coach. How do you build on that?`,
  'Same look, change the direction. If everybody follows that first step we can come back across.']);
 questions.push([situation+'. What’s the first thing you tell the offense?',margin<0?'We don’t need every point on one throw. Get a first down and go from there.':margin>0?'We still need first downs. Keep calling the plays that give us a chance to move the chains.':'Start clean. Give me second and short and we can open up the playbook.']);
 const [question,answer]=questions[Math.floor(visit/2)%questions.length];
 const followups=[];
 const active=report.injuries?.find(i=>i.team===team&&!i.returned);
 if(active)followups.push([`With ${active.name} out, what are you asking of ${active.backup}?`,'Know the call and trust the guy next to you. We’ll keep the first assignment simple.']);
 if(other.rushYards>0)followups.push([`They’ve run for ${other.rushYards}. Where do you need help?`,'On the edge. Turn the runner back inside so the pursuit can get there.']);
 if(other.passYards>0)followups.push([`They’ve thrown for ${other.passYards}. What changes in coverage?`,'Talk through those crossing routes. We can’t have two guys follow one receiver.']);
 if(report.receivingTeam===team)followups.push(['You get the ball coming out. What do you want from the return unit?','Make the catch first. Then pick a lane and let the blocks develop.']);
 followups.push(['What will you watch on the first defensive series?','The first tackle. Get there together and don’t give them yards after contact.'],
  ['One thing you want from the bench?','Be ready before your number comes up. We can’t lose a down getting lined up.']);
 const [follow,reply]=followups[active?0:Math.floor(visit/2)%followups.length];
 const turns=[{speaker:'al',text:[`Casey is with the ${t.city} head coach.`,`Down to Casey before ${t.city} heads inside.`,`Casey caught up with the coach on the ${t.city} side.`][visit%3],pose:'explain'},
 {speaker:'casey',text:question,pose:'talk'},
 {speaker:'coach',text:answer,pose:'explain'},
 {speaker:'casey',text:follow,pose:'explain'},
 {speaker:'coach',text:reply,pose:'smile'},
 {speaker:'casey',text:['Thanks for the time, Coach. Al?','We’ll let you get inside. Back upstairs.','Appreciate it, Coach. Back to you.','Good luck in the second half. Al, all yours.'][visit%4],pose:'talk'}];
 return {title:`Halftime with the ${t.abbr} head coach`,topic:'coach',visual:'sideline',sideline:true,interview:true,team,weather:report.weather,turns,caption:`${t.city} · fictional PGI head coach`,tag:'HALFTIME INTERVIEW · PGI FICTION',al:turns[0].text,john:''};
}
export function addCoachInterview(report,visit=0){const segment=coachInterview(report,visit);if(!segment)return report;const segments=[...report.segments];segments.splice(Math.max(1,segments.length-1),0,segment);return {...report,segments};}
