'use strict';
function check(DB,makeLab) {
  const L=makeLab(DB);
  function verify(b,msg){if(!b)throw Error('FAILED '+msg)}
  const now=Date.UTC(2026,1,1)/1000;
  verify(DB.people.length===36&&L.people.size===36,'roster');
  verify(!L.people.has(25)&&L.people.get(31).name==='Anubis','stable character ids');
  for(const p of DB.people)for(const k of p.kits){
    verify(k.title&&k.relic,'named loadout');
    for(const c of k.cards)verify(L.names.has(c.toLowerCase()),'missing card '+c);
  }
  const first={id:'a:0',character:0,started_at:now,finished_at:now+1200,result:'complete',length:9,round:9,loop:0,
    deck:[46986420,46986414,999999998],timeline:[{opponent:1,won:true,turns:12}]};
  const rr=[first,{...first,loop:1,id:'a:1'},{...first,id:'b:0',result:'lost',started_at:now+1500,finished_at:now+3000,round:3},
    {...first,id:'c:0',mode:'tag'},{...first,id:'d:0',character:1},{...first,id:'duplicate-secret',secret_challenge:'relicless'},
    {...first,id:'custom',character:123456},first];
  const file={'profile.json':JSON.stringify({payload:{run_history:rr},schema:1}),other:'not retained'};
  const batch=L.readFile(file);
  verify(batch.rows.length===5&&batch.skipped===2&&batch.duplicates===1,'backup filtering');
  verify(L.readFile({backup:{files:file}},batch.rows).rows.length===0,'repeat import');
  verify(L.readFile({run_history:rr}).rows.length===5,'profile');
  const rows=batch.rows;
  verify(rows[0].timeline[0].vs==='Seto Kaiba'&&rows[0].deck[2]==='Card #999999998','opponents and unknown cards');
  const rank=L.cardStats(rows,'deck')[0];
  verify(rank.name==='Dark Magician'&&rank.runs===5&&rank.copies===10,'alias handling');
  verify(!L.cardStats(rows,'picks').length,'no invented picks');
  const s=L.summarize(rows,0,'solo');
  verify(s.next.n===2&&s.next.p===.5&&s.share===2/3&&s.total===3,'exclude other modes and loops');
  const sequence=L.series(rows,0,'solo');
  verify(sequence[0].p===null&&sequence[1].p===2/3,'walk forward');
  verify(L.score(sequence,false).n===1&&L.score(sequence,true).n===0,'replay');
  const start=(now+4000)*1000;
  const pending=L.validate({...rows[0],id:'manual',source:'manual',start,end:null,win:null,wins:0,lock:{...s.next,at:start},note:'=1+3'});
  rows.push(pending);
  verify(L.forecast(rows,0,'solo').n===2&&L.score(L.series(rows,0,'solo'),true).n===0,'pending excluded');
  const old={...rows[0],id:'old',start:start-10000000,end:start-9999000};
  rows.push(old);
  pending.win=false;pending.end=start+1000;
  const points=L.series(rows,0,'solo'),live=L.score(points,true);
  verify(points.at(-1).p===.5&&live.n===1&&live.brier===.25,'frozen forecast');
  const restored=L.readFile({format:'dfe-duelist-v1',rows}).rows;
  verify(restored.length===rows.length&&restored.at(-1).lock.at===start,'journal round trip');
  verify(L.csv(rows).includes("'=1+3"),'spreadsheet safe notes');
  let denied=0;
  for(const obj of [{},null,{format:'dfe-duelist-v1',rows:[{...pending,who:99}]},{format:'dfe-duelist-v1',rows:[{...pending,lock:{...pending.lock,p:.32}}]}]){
    try{L.readFile(obj)}catch{denied++}
  }
  verify(denied===4,'bad backup protection');
  return 'Passed model checks for '+L.people.size+' characters and '+L.names.size+' distinct card names.';
}
if(typeof module!=='undefined')console.log(check(require('./public/data.js'),require('./public/model.js')));
