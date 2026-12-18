'use strict'
// Casual Chaos scores have their own storage, queue, endpoint and rankings.
// Use the timed boards' anonymous driver identity and respect their opt-out.
const FeatsUI=(()=>{
  const events={
    escape:['Fastest Great Escape','Finish the one-lap pursuit in a race vehicle. Lowest time wins.'],
    flight:['Longest flight','Land a jump or parachute glide. Your longest single flight counts.'],
    wrecks:['Vehicles destroyed','Disable other vehicles by direct hits or impacts in one race.'],
    rescues:['Drivers rescued','Revive a driver or pull them to safety. Each driver counts once per race.'],
    pursuit:['Longest pursuit','Keep moving while wanted. The clock pauses when you stop and scores when the chase or race ends.'],
    steals:['Rides stolen','Take over other vehicles in a single race. Only completed thefts count.']
  }
  const endpoint='https://dfe-pocket-formula-race.onrender.com/feats'
  const boards=new Map(),memory=new Map(),keys=Object.keys(events)
  let driver,previous={},current,durable=true
  function get(key){
    if(memory.has(key))return memory.get(key)
    try{return localStorage.getItem('pf.'+key)}
    catch{durable=false;return null}
  }
  function put(key,value){
    try{localStorage.setItem('pf.'+key,value);memory.delete(key)}
    catch{durable=false;memory.set(key,value)}
  }
  function identity(){
    const token=get('records.token')
    return /^[a-f0-9]{32}$/.test(token)?token:null
  }
  function name(){
    const alias=get('records.alias'),token=identity()
    return LapRecords.validAlias(alias)?alias:token?'Racer '+token.slice(-4).toUpperCase():'Guest'
  }
  const shared=()=>!!identity()&&get('records.share')!=='off'&&get('feats.share')!=='off'
  const format=(feat,value)=>!value?'—':feat==='flight'?(value/100).toFixed(2)+' m':
    feat==='escape'||feat==='pursuit'?LapRecords.format(value):String(value)
  function board(track,feat){
    const key='feats.'+track+'.'+feat
    if(boards.has(key))return boards.get(key)
    let stored
    try{stored=JSON.parse(get(key))}catch{}
    const record={best:Feats.valid(feat,stored?.best)?stored.best:null}
    if(Feats.valid(feat,stored?.sent))record.sent=stored.sent
    if(Feats.valid(feat,stored?.pending?.score)&&LapRecords.validAlias(stored.pending.alias))
      record.pending=stored.pending
    const b={key,track,feat,record,rows:[],personal:null}
    boards.set(key,b)
    return b
  }
  const save=b=>put(b.key,JSON.stringify(b.record))
  async function refresh(b){
    if(b.loading)return
    const run=shared()?b.record.pending:null
    const token=identity(),headers=token?{'X-Driver':token}:{}
    const opts={headers,cache:'no-store',credentials:'omit'}
    const query={track:b.track,feat:b.feat}
    if(run){
      headers['Content-Type']='application/json'
      opts.method='POST'
      opts.body=JSON.stringify({...query,score:run.score,alias:run.alias})
    }
    b.loading=true;b.error=false;render(b)
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),55000)
    try{
      const response=await fetch(endpoint+(run?'':'?'+new URLSearchParams(query)),{...opts,signal:controller.signal})
      if(!response.ok)throw Error()
      const data=await response.json()
      if(!Array.isArray(data.rows))throw Error()
      b.rows=data.rows;b.personal=data.personal
      if(run){
        b.record.sent=run.score
        if(b.record.pending===run)delete b.record.pending
        save(b)
      }
    }catch{b.error=true}
    finally{
      clearTimeout(timer)
      b.loading=false;render(b)
      if(shared()&&b.record.pending&&b.record.pending!==run)schedule(b)
    }
  }
  function schedule(b){
    if(b.timer||b.loading)return
    b.timer=setTimeout(()=>{
      b.timer=null
      if(shared()&&b.record.pending)refresh(b)
    },1200)
  }
  function observe(c,track){
    if(!c?.feats||!track)return
    if(driver!==c){driver=c;previous={}}
    for(const feat of keys){
      const value=c.feats[feat]
      if(!value||previous[feat]===value||!Feats.valid(feat,value))continue
      previous[feat]=value
      const b=board(track,feat),r=b.record
      const best=Feats.better(feat,value,r.best)
      if(best)r.best=value
      // A private best must neither be published later nor suppress a
      // subsequent shared attempt. Only queue the new result itself.
      const submit=shared()&&Feats.better(feat,value,r.pending?.score||r.sent)
      if(submit)r.pending={score:value,alias:name()}
      if(best||submit)save(b)
      if(submit)schedule(b)
      render(b)
    }
  }
  function render(b){
    if(current!==b||Garage.sheet!=='feats')return
    const fmt=v=>format(b.feat,v)
    $('featGoal').textContent=events[b.feat][1]
    $('featPB').textContent=fmt(b.record.best)
    $('featRank').textContent=b.personal?'#'+b.personal.rank:'—'
    $('featStorage').textContent=durable?'Device best':'Session best'
    const body=$('featRows')
    body.replaceChildren()
    const row=r=>{
      const tr=body.insertRow()
      if(r.mine)tr.className='mine'
      tr.insertCell().textContent=r.rank
      tr.insertCell().textContent=r.alias+(r.mine?' · You':'')
      tr.insertCell().textContent=fmt(r.score)
    }
    for(const r of b.rows)row(r)
    if(b.personal?.rank>10)row(b.personal)
    $('featTable').hidden=!b.rows.length
    $('featStatus').textContent=b.loading?'Checking standings…':
      b.error?b.record.pending&&shared()?'Saved here. Refresh to retry sharing.':'Standings offline. Refresh to retry.':
      b.rows.length?'Top 10 · '+Garage.label(b.track):'No shared scores yet on this circuit.'
  }
  function load(){
    current=board($('featTrack').value,$('featKind').value)
    render(current)
    refresh(current)
  }
  function build(){
    const sheet=document.createElement('section')
    sheet.id='feats';sheet.className='sheet';sheet.hidden=true
    sheet.setAttribute('role','dialog')
    sheet.setAttribute('aria-modal','true')
    sheet.setAttribute('aria-labelledby','featTitle')
    sheet.innerHTML=`
      <header><div><div class="legend">Total Chaos</div><h2 id="featTitle">Leaderboards</h2></div>
        <button id="featClose">Done</button></header>
      <div class="featFilters">
        <select id="featKind" aria-label="Challenge"></select>
        <select id="featTrack" aria-label="Circuit"></select>
      </div>
      <p id="featGoal"></p>
      <div class="featBest">
        <div><small id="featStorage"></small><strong id="featPB"></strong></div>
        <div><small>Your rank</small><strong id="featRank"></strong></div>
      </div>
      <div class="featHeading"><span id="featStatus" role="status"></span>
        <button id="featRefresh">Refresh</button></div>
      <table id="featTable" hidden><thead><tr><th>Pos</th><th>Driver</th><th>Best</th></tr></thead>
        <tbody id="featRows"></tbody></table>
      <label class="check"><input type="checkbox" id="featShare"><span id="featShareName"></span></label>
      <p id="featPrivacy"></p>`
    $('overlay').append(sheet)
    for(const feat of keys)$('featKind').add(new Option(events[feat][0],feat))
    for(const b of document.querySelectorAll('[data-track]'))
      $('featTrack').add(new Option(Garage.label(b.dataset.track),b.dataset.track))
    $('featClose').onclick=()=>Garage.modal()
    $('featTrack').onchange=$('featKind').onchange=$('featRefresh').onclick=load
    $('featShare').onchange=()=>{
      put('feats.share',$('featShare').checked?'on':'off')
      privacy()
      if(shared())load()
    }
  }
  function privacy(){
    const input=$('featShare'),global=get('records.share')!=='off'
    input.checked=shared()
    input.disabled=!identity()||!global
    $('featShareName').textContent='Share Chaos scores as '+name()
    $('featPrivacy').textContent=!identity()?'No driver ID available. Scores stay here.':
      !global?'Sharing is off in the timed leaderboard settings.':
      'These casual scores are reported by players and kept separate from timed races.'
  }
  function open(){
    if(!$('feats'))build()
    $('featTrack').value=circuit
    const selected=keys.find(k=>me?.feats?.[k])
    if(selected)$('featKind').value=selected
    else if(typeof raceEvent!=='undefined'&&raceEvent==='escape')$('featKind').value='escape'
    Garage.modal('feats')
    privacy()
    load()
    $('featClose').focus({preventScroll:true})
  }
  return {open,observe}
})()
