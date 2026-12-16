import {envoys, desks, intent, responses, TALKS, clockAt, TARGET, MAX_TURNS} from './engine.mjs';
import {dispatch} from './stories.mjs';

const portrait=['venn','soren','kerr'];
const hints=['Accept a real offer','Expose a bluff','Stop a walkout'];
export const arrow='<svg class="arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12h19m-8-8 8 8-8 8"/></svg>';
const pair='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="8" cy="7" r="3.5"/><path d="M1 20v-1a7 6 0 0 1 14 0v1M15 4a3.5 3.5 0 0 1 0 7m2 2q5 1 5 7"/></svg>';
const wave='<svg class="wave" aria-hidden="true" viewBox="0 0 180 70" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="3"><path d="M0 35H28l5-8 4 16 7-29 6 47L59 3l8 62 6-45 6 27 5-15 5 3h9l5-8 5 17 6-29 6 40 7-31 5 18 4-7H180"/></svg>';
const phone='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M3 4L7 3l3 5-2 3q2 3 5 5l3-2 5 3-1 4C11 23 1 12 3 4Z"/></svg>';
const map='<div class="chart"><canvas id="world" role="img" aria-label="Wire connections between Recife, Vienna and Perth"></canvas><span class="carto mono">INTL. RELAY / 03</span><span class="live mono">Live</span></div>';
const clock='<svg viewBox="0 0 68 68" aria-hidden="true" class="clock"><circle cx="34" cy="34" r="31" fill="none" stroke="currentColor" stroke-width="1.5"/>'+Array.from({length:60},(_,i)=>'<path stroke="currentColor" stroke-width="'+(i%5?1:2)+'" d="M34 5v'+(i%5?2:5)+'" transform="rotate('+(i*6)+' 34 34)"/>').join('')+'<path stroke="currentColor" stroke-width="3" d="M34 34L32 17"/><path stroke="#ff6146" stroke-width="2.6" d="M34 34L16 18"/><circle cx="34" cy="34" r="3" fill="#ff6146"/></svg>';
const label=i=>['Co-op','Duel'][+(i==='duel')];
const delta=entry=>entry.after-entry.before;
const sign=n=>n>0?'+'+n:String(n).replace('-','−');
const pad=i=>String(i).padStart(2,'0');
const h=(title,body)=>'<h2 id="dialogTitle">'+title+'</h2>'+body;
const disabled=state=>state?'disabled':'';
export function welcome(timed,record){
  return `<section class="home">
    <div class="intro">
      <div class="eyebrow"><i></i> Atlas &nbsp; / &nbsp; Orion &nbsp; talks</div>
      <h1>Midnight<br><span>Wire</span>${wave}</h1>
      <p>The envoy is on the line. Get four clauses signed in eight turns. If tension hits 100, war breaks out.</p>
    </div>
    <div class="start">
      <button class="primary" data-do="solo">Play solo ${arrow}</button>
      <button class="secondary" data-do="multi">${pair} Multiplayer</button>
      <button class="switch" aria-pressed="${timed}" data-do="speed"><i></i> 30s solo timer</button>
      ${record.played?`<span class="stat mono">${record.won} / ${record.played} won solo</span>`:''}
    </div>
    <div class="console">
      <div class="instrument"><div>${clock}<b>23<span class="colon">:</span>52</b></div><div><span>Time to midnight</span><strong>08 MIN</strong></div></div>
      ${map}
      <div class="wireline"><span class="mono">On the wire</span><span id="cable">A train carrying 312 children is stuck at the border.</span></div>
    </div>
  </section>`;
}
export function invitation(){
  return h('Join the talks',`<p>A friend has invited you to a private game. Both players will see the first offer when you join.</p>
   <form id="join"><label for="code" class="mono">Room code</label><div><input id="code" name="code" maxlength="6" autocapitalize="characters" autocomplete="off" required><button class="primary">Join ${arrow}</button></div></form>
   <p class="error" role="alert"></p>`);
}
export function lobby(){
  return h('Multiplayer',`<p>Create a private room for two or join a friend. Each turn lasts until you’re ready.</p>
    <button data-do="coop" class="mode"><span>Co-op<small>Check sources and advise your partner, or make the final call. Switch jobs each turn.</small></span>${arrow}</button>
    <button data-do="duel" class="mode"><span>Duel<small>Same offer, separate calls. Lock in your replies in secret and compare the fallout.</small></span>${arrow}</button>
    <form id="join"><label class="mono" for="code">Have a room code?</label><div><input id="code" name="code" placeholder="ABC234" maxlength="6" autocomplete="off" spellcheck="false" autocapitalize="characters" required><button class="primary">Join ${arrow}</button></div></form>
    <p class="error" role="alert"></p>`);
}
export function waiting(s){
  return `<div class="wait"><div><div class="eyebrow"><i></i> ${label(s.mode)} &nbsp; / &nbsp; 1 of 2 connected</div>
    <h2>Invite a friend</h2><p>Send this code or share the link. The first cable arrives when your friend joins.</p>
    <div class="roomcode">${s.code}</div>
    <div class="actions"><button class="primary" data-do="copy">Copy link ${arrow}</button>
    ${navigator.share?'<button class="secondary" data-do="share">Share</button>':''}</div>
    <div class="mono waiting"><i></i> Waiting for player two</div></div>
    ${map}</div>`;
}
function score(g){
  const danger=g.tension>=75;
  return `<div class="instruments">
    <div class="readout"><strong>${clockAt(g.history.length)}</strong><span>Turn ${Math.min(MAX_TURNS,g.history.length+ +(g.status==='play'))} / ${MAX_TURNS}</span></div>
    <div class="risk ${danger?'hot':''}"><div><span>Tension</span> <strong>${g.tension}<small> / 100</small></strong></div><meter min="0" max="100" value="${g.tension}" aria-label="Tension"></meter></div>
    <div class="treaty"><div><span>Clauses</span><strong>${g.signed} / ${TARGET}</strong></div><div class="seals">${[1,2,3,4].map(n=>'<i class="'+(n<=g.signed?'signed':'')+'"></i>').join('')}</div></div>
  </div>`;
}
function team(s){
  if(!s)return '';
  const task=s.role==='analyst'?'Analyst':s.role==='diplomat'?'Diplomat':'Duel';
  const note=s.peer?`Rival · ${s.peer.signed} signed · ${s.peer.tension} tension`: s.phase==='play'?(s.role==='analyst'?'Check sources and advise your partner.':'Your partner checks sources. You reply.'):'Switch roles next turn.';
  return `${s.peerAway?'<p class="away" role="status">The other player lost contact. Their seat is saved while you wait.</p>':''}<div class="team"><b>${task}</b><span>${s.phase==='end'&&!s.peer?'Final report':note}</span><span class="mono">${s.code}</span></div>`;
}
function station(g,s,play){
  const e=envoys[g.envoy];
  const {heard,readings}=g.turn;
  const limit=heard.length>=2||s?.locked||!play||s?.role==='diplomat';
  const help=s?.role==='diplomat'?'Analyst’s reports':!play||s?.locked?'Reports':heard.length===2?'Call limit reached':g.first&&!g.history.length&&!heard.length?'Try a call before you reply':'Call up to two';
  return `<div class="envoy"><img alt="" src="${portrait[g.envoy]}.svg"><div><b>${e.name}</b><span class="mono">${e.type}</span><p>${e.read}</p></div></div>
   <div class="sourceHead"><span class="mono">Sources</span><span>${help}</span></div>
   <div class="sources">${desks.map((d,i)=>{
    const used=heard.includes(i);
    const muted=limit||used||!g.calls[i];
    return `<button class="desk ${used?'heard':''}" data-do="consult" data-value="${i}" ${disabled(muted)} aria-label="${d.name} · ${d.chance}% accurate · ${g.calls[i]} calls left${used?' · '+intent[readings[i]]:''}">
      <span>${d.name} ${!muted?phone:''}</span><small>${d.chance}% accurate</small>
      <strong>${used?intent[readings[i]]:g.calls[i]?g.calls[i]+' left':'No calls'}</strong></button>`;
    }).join('')}</div>`;
}
function current(g,s){
  const t=TALKS[g.turn.topic],analyst=s?.role==='analyst';
  const advice=s?.recommendation;
  let subtitle=analyst?'Recommend a reply':s?.peer?'Lock your reply':'Your reply';
  if(analyst&&advice!=null)subtitle='Advice sent · tap to change';
  if(s?.peerLocked)subtitle='Rival locked in · your reply';
  return `<div class="message">
    <div class="eyebrow"><i></i> Incoming cable &nbsp; / &nbsp; ${pad(g.history.length+1)} ${g.timed?'<strong id="countdown" role="timer">30s</strong>':''}</div>
    <h2>${t.title}</h2><p>${t.situation}</p>
    <blockquote>“${g.turn.quote}”<cite>${envoys[g.envoy].name} &nbsp; / &nbsp; Orion</cite></blockquote></div>
    <div class="reply">${s?.locked?`<div class="locked"><div class="mono">Reply locked</div>${responses[s.choice]}<small>Waiting for your rival…</small></div>`:
      `<div class="mono">${subtitle}</div>
      ${hints.map((hint,i)=>`<button class="decision ${advice===i?'advice':''}" data-do="${analyst?'recommend':'respond'}" data-value="${i}"><span class="key">${i+1}</span><span>${responses[i]}<small>${advice===i?(analyst?'Sent to diplomat':'Analyst’s pick'):hint}</small></span>${arrow}</button>`).join('')}`}</div>`;
}
const endings={
  accord:['Accord signed','Four clauses carry both signatures. The delegates leave together.'],
  war:['Talks collapse','Tension hit 100. The line goes dead as the two countries enter the war.'],
  midnight:['Midnight','The deadline has passed. The delegations leave without a treaty.']
};
function summary(a){
  const n=delta(a);
  return `<div class="summary"><strong>${responses[a.action]}</strong><span class="${n>0?'red':'mint'}">${sign(n)} tension</span><span>${a.seals?'+1 clause':'No clause'}</span></div>`;
}
function after(g,s,end){
  const a=g.history.at(-1),other=s?.peer?.history.at(-1);
  const duel=s?.mode==='duel',win=s?.winner===s?.seat;
  let [title,detail]=end?(endings[g.status]||['','']):[a.headline,a.detail];
  if(end&&duel){
    title=s.winner==='draw'?'Dead heat':win?'You win':'Rival wins';
    detail=g.status==='war'&&s.peer.status==='war'?'Both delegations went to war.':g.status==='war'?'Your talks broke down.':s.peer.status==='war'?'Your rival’s talks broke down.':g.signed!==s.peer.signed?'The player with more signed clauses wins.':s.winner==='draw'?'Clauses and tension are tied.':'Equal clauses. Lower tension decided the match.';
  }
  const success=end?(duel?win:g.status==='accord'):delta(a)<=0;
  const button=s?.ready?(duel?'Waiting for rival…':'Waiting for partner…'):end?s?'Rematch':'Play again':s?.mode==='coop'?'Switch roles':'Next cable';
  return `<div class="message"><div class="eyebrow ${success?'mint':'red'}">${end?'Final report':'Reply received'} &nbsp; / &nbsp; ${pad(g.history.length)}</div>
  <h2>${title}</h2><p>${detail}</p>
  <div class="reveal"><div class="mono">Orion’s intent &nbsp; / &nbsp; <b>${intent[a.truth]}</b></div>
    ${other?'<small>You</small>':''}${summary(a)}${other?'<small>Rival</small>'+summary(other):''}</div>
    <p class="dispatch">${dispatch(a)}</p></div>
    <div class="lower">${s?.peerReady?'<span class="mint">Other player ready</span>':''}
    <button data-do="next" class="primary" ${disabled(s?.ready)}>${button} ${s?.ready?'':arrow}</button>
    ${end?'<button class="plain" data-do="leave">Main menu</button>':''}</div>`;
}
export function board(g,s){
  const play=g.status==='play';
  const end=s?s.phase==='end':!['play','result'].includes(g.status);
  return `<section class="board">
    ${score(g)}${team(s)}
    <div class="grid">
      <div class="mapBox">${map}</div>
      <div class="intel">${station(g,s,play)}</div>
      <div class="sheet ${play?'':'resolved'}">${play?current(g,s):after(g,s,end)}</div>
      <button class="log" data-do="log" ${disabled(!g.history.length)}>View transcript &nbsp; (${pad(g.history.length)}) ${arrow}</button>
    </div>
  </section>`;
}
export function transcript(g,s){
  return h('Transcript',g.history.map((a,i)=>`<section class="entry"><span class="mono">${clockAt(i)} / ${intent[a.truth]}</span><h3>${TALKS[a.topic].title}</h3>
    <p>“${a.quote}”</p><p class="mint">${a.heard.map(n=>desks[n].name+' · '+intent[a.readings[n]]).join(' &nbsp; ')}</p>
    ${summary(a)}${s?.peer?'<small>Rival</small>'+summary(s.peer.history[i]):''}
    <p>${a.headline}. ${dispatch(a)}</p></section>`).join(''));
}
export function guide(){
  return h('How to play',`<p>You speak for Atlas. Convince Orion to sign <b>four clauses in eight turns</b>. At 100 tension, war breaks out. Each reply advances the clock one minute.</p>
    <h3>Read the envoy</h3>
    <p>Listen for a concrete commitment, a rumor or an ultimatum. A bluff can sound like either of the others. The envoy adapts to your choices.</p>
    <ul><li><b>Sign</b> a real offer to secure a clause.</li>
    <li><b>Call a bluff</b> to force a signature. Getting it wrong sends tension soaring.</li>
    <li><b>Give ground</b> to stop a walkout. Tension falls, but you lose a minute without a signature.</li></ul>
    <h3>Use your sources</h3><p>Call up to two desks per turn. Accuracy is the chance a report is correct. You get six calls for the whole game. Save Vienna’s one call for a tough decision.</p>
    <h3>Play together</h3><p><b>Co-op</b> pairs an analyst with a diplomat. Only the analyst can call desks. Tap a reply to send advice. The diplomat sees the reports and makes the final decision. Switch places after each turn.</p>
    <p><b>Duel</b> gives you the same offer and separate call budgets. Any source you both call gives the same report. Your choices stay hidden until both replies are locked. War loses. Otherwise, whoever signs more clauses wins. Lower tension breaks a tie.</p>
    <p>Online rooms are untimed. In solo, the optional 30-second timer counts silence as a missed reply. Use 1, 2, 3 to choose and Enter to advance.</p>`);
}
