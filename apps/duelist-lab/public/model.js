/* Duelist Lab • standalone model. Dates are epoch milliseconds. */
function makeLab(db) {
  const people = new Map(db.people.map(p=>[p.id,p]));
  const names = new Map(Object.entries(db.cards).map(([id,c])=>[c[0].toLowerCase(),{id,...c}]));
  const cardName = id=>db.cards[id]?.[0] || ('Card #'+id);
  const text = (v,n=90)=>typeof v==='string'?v.trim().slice(0,n):'';
  const int = (v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  const validDate = v=>Number.isFinite(v)&&v>=946684800000&&v<=Date.now()+86400000;
  const asc = (a,b)=>a.start-b.start || a.id.localeCompare(b.id);
  const first = r=>r.loop===0;
  const done = r=>r.win!==null;
  const clearRate = rr=>rr.length ? rr.filter(r=>r.win).length/rr.length : null;
  const eligible = (r,who,mode)=>first(r)&&r.who===who&&r.mode===mode;
  // A forecast needs at least one completed pick. Beta(1,1) prior.
  function forecast(rows,who,mode,when=Infinity) {
    const past=rows.filter(r=>eligible(r,who,mode)&&done(r)&&r.end<=when);
    const n=past.length, w=past.filter(r=>r.win).length;
    return {n,w,p:n?(w+1)/(n+2):null};
  }
  function summarize(rows,who,mode) {
    const all=rows.filter(r=>first(r)&&r.mode===mode).sort(asc);
    const picks=all.filter(r=>r.who===who), closed=picks.filter(done);
    const recent=all.slice(-20), used=recent.filter(r=>r.who===who).length;
    return {picks,closed,total:all.length,recent:recent.length,used,share:all.length?picks.length/all.length:null,
      rate:clearRate(closed),next:forecast(closed,who,mode)};
  }
  // A replay may use only results available by the time of this pick.
  function series(rows,who,mode) {
    const picked=rows.filter(r=>eligible(r,who,mode)).sort(asc);
    const events=picked.filter(done).sort((a,b)=>a.end-b.end);
    let n=0,w=0,j=0;
    return picked.map((r,i)=>{
      while(j<events.length&&events[j].end<r.start){n++;w+=Number(events[j++].win)}
      const replay=n?(w+1)/(n+2):null;
      const live=r.lock!=null;
      return {r,i:i+1,live,p:live?r.lock.p:replay,n:live?r.lock.n:n};
    });
  }
  function score(series,live){
    const items=series.filter(t=>t.live===live&&t.p!==null&&done(t.r));
    return {n:items.length, brier:items.length?items.reduce((acc,t)=>acc+(t.p-Number(t.r.win))**2,0)/items.length:null};
  }
  function cardStats(rows,field) {
    const counts=new Map();
    for (const r of rows) {
      const seen=new Set();
      for (const name of r[field]) {
        let c=counts.get(name);
        if(!c){c={name,copies:0,runs:0,finished:0,wins:0};counts.set(name,c)}
        c.copies++;
        if(!seen.has(name)){
          c.runs++; if(done(r)){c.finished++;c.wins+=Number(r.win)}
          seen.add(name);
        }
      }
    }
    return [...counts.values()].sort((a,b)=>b.runs-a.runs||b.copies-a.copies||a.name.localeCompare(b.name));
  }
  function sourceRow(x) {
    if(!x||!people.has(x.character)||!['complete','lost'].includes(x.result)||
      (x.secret_challenge==='relicless'&&x.result==='complete')) return null;
    const start=Math.round((x.started_at||x.finished_at)*1000),end=Math.round((x.finished_at||x.started_at)*1000);
    const loop=x.loop??0;
    if(!validDate(start)||!validDate(end)||end<start||!int(loop,0,9999)) return null;
    const length=int(x.length,1,999)?x.length:9;
    const mode=x.mode==='tag'?'tag':'solo',who=x.character;
    const id='game-'+(text(x.id,135)||[who,start,loop,mode].join('-'));
    const timeline=(Array.isArray(x.timeline)?x.timeline:[]).filter(d=>d&&typeof d.won==='boolean').slice(0,999)
      .map(d=>({vs:db.opponents[d.opponent]||'Opponent '+(int(d.opponent,0,99999)?'#'+d.opponent:'unknown'),won:d.won,turns:int(d.turns,0,9999)?d.turns:0}));
    return {id,start,end,who,mode,loop,length,win:x.result==='complete',
      wins:x.result==='complete'?length:int(x.round,0,length)?x.round:Math.min(length,timeline.filter(d=>d.won).length),
      level:int(x.challenge_level,-1,99)?x.challenge_level:null,easy:!!x.easy,
      kit:[0,1].includes(x.variant)?x.variant:null, source:'game', lock:null,
      deck:(Array.isArray(x.deck)?x.deck:[]).filter(cid=>int(cid,1,999999999)).slice(0,500).map(cardName),
      picks:[],note:'',timeline};
  }
  function validate(r) {
    const bad=()=>{throw Error('Invalid run in the backup. Your history is unchanged.')};
    if(!r||typeof r!=='object'||!text(r.id,150)||text(r.id,150)!==r.id||!people.has(r.who)||
      !['manual','game','linked','example'].includes(r.source)||!['solo','tag'].includes(r.mode)||
      ![null,true,false].includes(r.win)||!validDate(r.start)||
      (done(r)?(!validDate(r.end)||r.end<r.start):r.end!==null)||
      !int(r.length,1,999)||!int(r.wins,0,r.length)||!int(r.loop,0,9999)||
      (r.win===true&&r.wins!==r.length)||![null,0,1].includes(r.kit)||
      (r.level!==null&&!int(r.level,-1,99)))bad();
    for(const xs of [r.deck,r.picks])if(!Array.isArray(xs)||xs.length>500||xs.some(v=>!text(v)||v!==text(v)))bad();
    if(!Array.isArray(r.timeline)||r.timeline.length>999||r.timeline.some(t=>!t||!text(t.vs)||typeof t.won!=='boolean'||!int(t.turns,0,9999)))bad();
    const {id,start,end,who,mode,loop,length,win,wins,level,kit,source,lock}=r;
    if(lock!=null&&(!int(lock.n,1,1000000)||!int(lock.w,0,lock.n)||lock.p!==(lock.w+1)/(lock.n+2)||
      !validDate(lock.at)||lock.at>start||!first(r)))bad();
    return {id,start,end,who,mode,loop,length,win,wins,level,kit,source,easy:!!r.easy,
      lock:lock?{n:lock.n,w:lock.w,p:lock.p,at:lock.at}:null,
      deck:r.deck.slice(),picks:r.picks.slice(),note:text(r.note,500),
      timeline:r.timeline.map(t=>({vs:text(t.vs),won:t.won,turns:t.turns}))};
  }
  function readFile(value,existing=[]) {
    const backup=value?.format==='dfe-duelist-v1';
    let raw;
    if(backup)raw=value.rows;
    else {
      const files=value?.backup?.files||value?.files||value;
      let profile=files?.['profile.json']??files;
      if(typeof profile==='string')profile=JSON.parse(profile);
      raw=(profile?.payload??profile)?.run_history;
    }
    if(!Array.isArray(raw)||raw.length>25000)throw Error('Choose a Rogue Duelist save backup, profile.json or Duelist Lab backup.');
    const seen=new Set(existing.map(r=>r.id)), rows=[];
    let skipped=0,duplicates=0;
    for(const x of raw){
      const r=backup?validate(x):sourceRow(x);
      if(!r||r.source==='example'){skipped++;continue}
      if(seen.has(r.id)){duplicates++;continue}
      seen.add(r.id);rows.push(validate(r));
    }
    return {rows:rows.sort(asc),duplicates,skipped,backup};
  }
  function csv(rows){
    const quote=v=>{let s=String(v??'');if(/^\s*[=+@\-\t\r]/.test(s)&&typeof v==='string')s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
    return [['started UTC','finished UTC','character','loadout','mode','level','easy','loop','wins','length','result','logged picks','final deck','source','projected clear','forecast issued UTC','prior runs','notes'],
      ...rows.slice().sort(asc).map(r=>[new Date(r.start).toISOString(),r.end?new Date(r.end).toISOString():'',people.get(r.who).name,people.get(r.who).kits[r.kit]?.title??'',r.mode,r.level,r.easy,r.loop+1,r.wins,r.length,done(r)?r.win?'clear':'loss':'pending',r.picks.join(' | '),r.deck.join(' | '),r.source,r.lock?.p,r.lock?new Date(r.lock.at).toISOString():'',r.lock?.n,r.note])]
      .map(row=>row.map(quote).join(',')).join('\r\n');
  }
  return {people,names,asc,done,first,forecast,summarize,series,score,cardStats,readFile,validate,csv};
}
if(typeof module!=='undefined')module.exports=makeLab;
