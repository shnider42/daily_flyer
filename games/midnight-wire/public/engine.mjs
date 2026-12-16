import {TALKS} from './dialogue.mjs';
export {TALKS};
export {desks, envoys, intent, responses, outcomes, MAX_TURNS, TARGET, bounded, clockAt, random32, startShift, nextTurn, consult, respond};
const desks = [
  {name:'Recife', chance:65, calls:3, loc:[-35,-8], job:'Press bureau'},
  {name:'Vienna', chance:92, calls:1, loc:[16,48], job:'Treaty office'},
  {name:'Perth', chance:80, calls:2, loc:[116,-32], job:'Foreign desk'}
];
const envoys = [
  {name:'Mara Venn', type:'Negotiator', weights:[43,34,23], read:'Prefers a deal. If you keep signing without question, she starts to bluff.'},
  {name:'Ivo Soren', type:'Gambler', weights:[30,48,22], read:'Likes to bluff. Repeated challenges make him much more likely to walk.'},
  {name:'Anya Kerr', type:'Hardliner', weights:[34,33,33], read:'Quick to walk. Giving ground makes a real offer more likely next minute.'}
];
const intent = ['Real offer','Bluff','Walkout'];
const responses = ['Sign the clause','Call their bluff','Give ground','No reply'];
const outcomes = [
  [
    [-9,1,'Both sides sign','Two copies slide across the table. Both have ink on them.'],
    [26,0,'You signed a blank promise','Orion never had the votes. Your signature is already on the evening news.'],
    [19,0,'No one left to sign','The chairs opposite you are empty. The press has your offer.']
  ],[
    [28,0,'A real offer, withdrawn','You called an honest envoy a liar in front of both delegations.'],
    [-4,1,'Bluff exposed','They ask you to keep the story quiet. In return, they sign the clause.'],
    [38,0,'They meant every word','You dared them to leave. They did. Only the private line is still open.']
  ],[
    [-12,0,'A chance slips away','They were ready to sign. You gave up the point for free.'],
    [-3,0,'Orion pockets the concession','They were bluffing. They will remember how easily you gave in.'],
    [-30,0,'The walkout stops','At the door, the envoy turns back. The talks can continue.']
  ],[
    [18,0,'The offer expires','The pen goes back in its case. Your delegation never answered.'],
    [22,0,'An unanswered bluff','Your silence lets their version of events lead the news.'],
    [29,0,'The line goes quiet','Nobody asked them to stay. The last car pulls away.']
  ]
];
const MAX_TURNS=8, TARGET=4;
const bounded=(v,min,max)=>Math.min(max,Math.max(min,v));
const clockAt=t=>t===8?'00:00':'23:'+String(52+t);
function random32(seed){
  return ()=>{
    let n=seed=(seed+0x6D2B79F5)|0;
    n=Math.imul(n^(n>>>15),n|1);
    n^=n+Math.imul(n^(n>>>7),n|61);
    return ((n^(n>>>14))>>>0)/4294967296;
  };
}
function startShift(seed, timed=false, first=false){
  const r=random32(seed);
  const envoy=first?0:Math.floor(r()*3);
  const deck=TALKS.map((_,i)=>i);
  for(let i=deck.length-1;i>(first?1:0);i--){
    const j=first+Math.floor(r()*(i+1-first));
    [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  const g={seed,timed,first,envoy,deck,history:[],calls:desks.map(d=>d.calls),tension:52,signed:0,status:'play'};
  nextTurn(g);
  return g;
}
// Commit the envoy's position and each desk's independent reading before the player acts.
// Each round has its own seed, so consulting a desk never changes the next deal.
function nextTurn(g){
  const t=g.history.length;
  if(t>=MAX_TURNS||!['play','result'].includes(g.status))return;
  const r=random32(g.seed ^ Math.imul(t+1,0xb5ad4ecb));
  const w=envoys[g.envoy].weights.slice();
  const prev=g.history[t-1];
  const recent=g.history.slice(-2);
  if(prev){
    if(prev.action===2)w[prev.truth===1?1:0]+=28;
    if(prev.action===1 && prev.truth===1)w[0]+=19;
    if(recent.every(a=>a.action===0))w[1]+=recent.length*21;
    if(recent.every(a=>a.action===1))w[2]+=recent.length*13;
    if(prev.truth===2 || g.history.filter(a=>a.truth===2).length>=3)w[2]=0;
  }
  const roll=r()*(w[0]+w[1]+w[2]);
  const truth=roll<w[0]?0:(roll<w[0]+w[1]?1:2);
  const topic=TALKS[g.deck[t]];
  // A bluff sometimes borrows the language of an honest offer or a hard ultimatum.
  const voice=truth===1 && r()<0.35 ? (r()<0.55?0:2) : truth;
  const quote=topic.lines[voice][+(r()>=0.5)];
  const readings=desks.map(d=>r()*100<d.chance?truth:(truth+(r()<0.5?1:2))%3);
  g.turn={truth,quote,readings,heard:[],topic:g.deck[t]};
  g.status='play';
}
function consult(g,i){
  if(g.status!=='play'||!g.calls[i]||g.turn.heard.includes(i)||g.turn.heard.length>=2)return false;
  g.calls[i]--;g.turn.heard.push(i);return true;
}
function respond(g,action){
  if(g.status!=='play'||!Number.isInteger(action)||action<0||action>3)return false;
  const {truth,heard,topic,quote,readings}=g.turn;
  const [effect,seals,headline,detail]=outcomes[action][truth];
  const before=g.tension;
  g.tension=bounded(g.tension+effect,0,100);
  g.signed+=seals;
  g.history.push({action,truth,heard:[...heard],readings,topic,quote,headline,detail,seals,before,after:g.tension});
  g.status=g.tension>=100?'war':g.signed>=TARGET?'accord':g.history.length===MAX_TURNS?'midnight':'result';
  return true;
}
