'use strict'
const Timing=(()=>{
  const {format,delta,key}=LapRecords
  const modes={
    hotlap:['Hot Lap','Flying start. Cross the line to start the clock. Keep driving for another attempt.'],
    trial:['Time Trial','Standing start. Your total time over three consecutive clean laps counts.'],
    sprint:['Sprint','Standing start. One clean lap from lights out to the flag.']
  }
  const rules=series=>(Roster.dedicated(series)?'Medium damage.':'Medium tires and damage.')+
    ' Wall contact or leaving the track invalidates the time.'
  const endpoint='https://dfe-pocket-formula-race.onrender.com/records'
  let mode='race',footStart=false,board,records,personal,current,submitted,local=false,improvement,notice=''
  const selected=()=>({series:Garage.options().series,track:circuit,mode:mode==='race'?'hotlap':mode})
  function random(){
    return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
  }
  async function send(b,token,run){
    const opts={headers:{'X-Driver':token},cache:'no-store',credentials:'omit'}
    if(run){
      opts.method='POST'
      opts.headers['Content-Type']='application/json'
      opts.body=JSON.stringify({...b,alias:run.alias,ms:run.ms,splits:run.splits})
    }
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),55000)
    try{
      const response=await fetch(endpoint+(run?'':'?'+new URLSearchParams(b)),{...opts,signal:controller.signal})
      if(!response.ok)throw Error('Records unavailable')
      return await response.json()
    }finally{clearTimeout(timer)}
  }
  const formatKey=()=>Garage.isChaos?'chaos.format':'format'
  function switchSeries(requested=pref(formatKey(),'race')){
    // Mixed-class times never enter a dedicated leaderboard,
    // even through an old Hot Lap preference or a copied URL.
    footStart=requested==='foot'
    mode=!Garage.isChaos&&Object.hasOwn(modes,requested)&&!location.hash.startsWith('#room=')?requested:'race'
  }
  function init(){
    records=LapRecords.create({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)},random,send,changed)
    switchSeries(new URLSearchParams(location.search).get('mode')||pref(formatKey(),'race'))
    for(const b of document.querySelectorAll('[data-format]'))b.onclick=()=>select(b.dataset.format)
    for(const b of document.querySelectorAll('[data-track]')){
      $('recordTrack').add(new Option(Garage.label(b.dataset.track),b.dataset.track))
    }
    $('recordsBtn').onclick=open
    $('boardsDone').onclick=()=>Garage.modal()
    for(const id of ['recordTrack','recordSeries','recordFormat'])$(id).onchange=load
    $('refreshTimes').onclick=load
    $('selectBoard').onclick=()=>{
      Garage.modal()
      Garage.select(board.series,board.track)
      select(board.mode)
    }
    $('sharedTimes').onclick=()=>{local=false;render()}
    $('myTimes').onclick=()=>{local=true;render()}
    $('saveName').onclick=()=>{
      const name=$('racerName').value.trim()
      $('nameStatus').textContent=records.rename(name)?'Saved as '+name:'Use 2–12 letters, digits, spaces, dashes or underscores.'
      if(state!=='run')menu()
    }
    $('racerName').onkeydown=e=>{if(e.key==='Enter')$('saveName').click()}
    $('shareRuns').onchange=()=>{records.share($('shareRuns').checked);menu();render()}
    setInterval(()=>{
      if(document.hidden)return
      if(Garage.sheet==='boards'&&!local)records.refresh(board)
      else if(mode!=='race'&&state==='run'&&timed)records.refresh(current)
      else if(state==='grid'&&mode!=='race')records.refresh(selected())
    },60000)
  }
  function select(next){
    if(Garage.isChaos&&next!=='race'&&next!=='foot')return
    footStart=next==='foot'
    mode=footStart?'race':next
    store(formatKey(),next)
    const url=new URL(location.href)
    if(url.searchParams.has('mode')){
      url.searchParams.delete('mode')
      history.replaceState(null,'',url.pathname+url.search+url.hash)
    }
    Garage.refresh()
  }
  function setup(){
    const solo=mode!=='race'
    $('garage').classList.toggle('solo',solo)
    $('timedRules').hidden=!solo
    $('rivals').hidden=solo
    if(solo){
      const series=selected().series
      $('meeting').textContent=Roster.labels[series]+' / '+modes[mode][0]
      $('timedRules').textContent=modes[mode][1]+' '+rules(series)+(Roster.dedicated(series)?'':' Tires refresh each lap.')
    }
  }
  function changed(b){
    if(Garage.sheet==='boards'&&key(b)===key(board))render()
    if(!Garage.isChaos&&state!=='run'&&key(b)===key(selected()))summary()
  }
  function summary(){
    const b=selected(),best=records.history(b)[0],status=records.status(b)
    const rank=status.personal?'  ·  P'+status.personal.rank:''
    const leader=status.rows[0]
    $('recordLine').textContent=(best?'PB '+format(best.ms)+(status.personal?.ms===best.ms?rank:''):'No personal best')+
      (leader?'  /  Best '+format(leader.ms):'')
    $('recordHint').textContent=mode==='race'?'All tracks':
      !records.durable?'Session only':!records.shared()?'Private runs':
      status.error?'Offline · retry':status.posting&&status.loading?'Posting…':records.alias()
  }
  function menu(){
    const grid=state==='grid',solo=grid?mode!=='race':!!timed
    $('formats').hidden=!grid
    $('recordsBtn').hidden=Garage.isChaos||!grid&&!solo
    $('timedInfo').hidden=!solo
    $('setup').hidden=!grid||solo
    $('onlineBtn').hidden=!grid||solo
    for(const b of document.querySelectorAll('[data-format]')){
      b.hidden=Garage.isChaos&&Object.hasOwn(modes,b.dataset.format)
      b.setAttribute('aria-pressed',String(b.dataset.format===(footStart?'foot':mode)))
    }
    if(grid){
      const role=me.kind==='bike'?'rider':me.kind==='pod'?'pilot':'driver'
      $('editRace').textContent=solo?'Track & '+role+' ›':'Race setup ›'
      $('venue').setAttribute('aria-label',solo?'Timed run setup':'Race setup')
      $('start').innerHTML=(solo?'Start '+modes[mode][0]:footStart?'Start on foot':'Start race')+' <span>➜</span>'
      if(footStart&&!Garage.isChaos)$('info').textContent='KARTS / COMET / RESCUE / JAM'
      if(solo){
        $('info').textContent='SOLO  /  '+(Roster.dedicated(me.kind)?'':'MEDIUM TIRES  /  ')+'MEDIUM DAMAGE  /  #'+me.number
        $('modeNotes').textContent=modes[mode][1]+' Avoid walls and stay on track.'
      }
    }else if(solo){
      const paused=state==='paused',r=timed.result
      if(!paused&&!me.d.out)$('title').innerHTML=r?.valid?(improvement?'NEW <em>BEST</em>':'<em>FINISH</em>'):'NO <em>TIME</em>'
      $('info').textContent=modes[mode][0].toUpperCase()+' / '+format(paused||me.d.out?
        Math.round(1000*(timed.started?clock-timed.start:0)):r?.ms)
      $('modeNotes').textContent=timed.dirty?'Invalid · '+timed.dirty:
        paused&&mode==='hotlap'?'Clean laps save automatically. Choose Setup to end this session.':
        me.d.out?'Retired · This attempt did not count.':notice||modes[mode][1]
      if(!paused)$('start').innerHTML='Try again <span>➜</span>'
    }
    if(Garage.isChaos)return
    summary()
    if(solo&&grid&&!records.status(selected()).loaded)records.refresh(selected())
  }
  function open(){
    if(Garage.isChaos)return
    board=selected()
    $('recordSeries').value=board.series
    $('recordTrack').value=board.track
    $('recordFormat').value=board.mode
    $('racerName').value=records.alias()
    $('shareRuns').checked=records.shared()
    $('nameStatus').textContent=''
    $('selectBoard').hidden=state!=='grid'
    local=!records.shared()
    Garage.modal('boards')
    load()
  }
  function load(){
    board={track:$('recordTrack').value,series:$('recordSeries').value,mode:$('recordFormat').value}
    records.refresh(board)
    render()
  }
  function render(){
    const status=records.status(board),list=$('timeRows')
    $('boardRule').textContent=modes[board.mode][1]+' '+rules(board.series)
    $('sharedTimes').setAttribute('aria-pressed',String(!local))
    $('myTimes').setAttribute('aria-pressed',String(local))
    $('who').textContent=local?'Run':'Driver'
    const rows=local?records.history(board).map((r,i)=>({...r,rank:i+1})):status.rows.slice()
    if(!local&&status.personal&&!rows.some(r=>r.mine))rows.push(status.personal)
    const empty=!rows.length
    $('times').hidden=empty
    $('emptyTimes').hidden=!empty
    $('emptyTimes').textContent=local?'No clean runs on this device yet.':status.loaded?'No times yet. Set the first one.':
      status.loading?'Connecting to timing server…':'Could not load times. Try Refresh or open My runs.'
    $('boardStatus').textContent=local?(records.durable?'Fastest 10 on this device':'Session only · browser storage unavailable'):
      status.error?'Offline · shared times may be out of date':status.loading?'Updating…':
      'Top 10'+(status.personal?'  /  Your rank P'+status.personal.rank+'  ·  '+format(status.personal.ms):'  /  One best per driver')
    list.replaceChildren()
    for(const r of rows){
      const tr=document.createElement('tr')
      if(r.mine)tr.className='mine'
      const label=local?new Date(r.at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):r.alias
      for(const text of [r.rank,label,format(r.ms),r.rank===1?'—':delta(r.ms-rows[0].ms)]){
        const cell=document.createElement('td')
        cell.textContent=text;tr.append(cell)
      }
      list.append(tr)
    }
  }
  function begin(){
    submitted=improvement=null;notice=''
    if(!timed||Garage.isChaos)return
    current=selected()
    personal=records.history(current)[0]
    records.refresh(current)
  }
  function score(){
    if(Garage.isChaos)return
    const run=timed.result
    if(submitted===run)return
    submitted=run
    const difference=personal?delta(run.ms-personal.ms):''
    improvement=records.finish(current,run)
    notice=!run.valid?'Invalid · '+run.reason:(improvement?'New PB':'Last')+' '+format(run.ms)+' '+difference
    personal=records.history(current)[0]
  }
  function hud(){
    $('splitPanel').hidden=!timed||!!me.d.out
    $('pitBtn').hidden=!!timed||me.kind==='chariot'||me.kind==='pod'||me.kind==='bike'
    $('hud').classList.toggle('solo',!!timed)
    if(!timed)return
    $('leaveCar').hidden=true
    if(me.d.out)return
    const n=timed.splits.length,flying=mode==='hotlap'
    textAt('place',timed.started?'S'+(n%3+1):count>0?String(Math.ceil(count)):'GO')
    textAt('fieldSize','')
    textAt('lapText',!timed.started?(count>0?'Ready':'Run-up'):flying?'Lap '+(me.completed+1):
      mode==='trial'?'Lap '+(me.completed+1)+'/3':'Sprint')
    textAt('timer',format(timed.started?Math.floor(1000*(clock-timed.start)):0))
    const boardState=records.status(current),leader=boardState.rows[0]
    const rank=personal&&boardState.personal?.ms===personal.ms?'P'+boardState.personal.rank+' · ':''
    const target=personal?rank+'PB '+format(personal.ms):'PB —'
    textAt('paceTarget',target+(leader&&!leader.mine?' · P1 '+format(leader.ms):''))
    let line='',tone=''
    if(timed.dirty){line='Invalid · '+timed.dirty;tone='slow'}
    else if(!timed.started)line=count>0?'Hold accelerate':'Cross the line'
    else if(flying&&notice&&clock-timed.start<6){
      line=notice;tone=!submitted.valid?'slow':improvement?'fast':''
    }else if(n){
      const split=timed.splits[n-1],diff=split-personal?.splits[n-1]
      line='S'+((n-1)%3+1)+'  '+format(split)
      if(Number.isFinite(diff)){line+='  '+delta(diff);tone=diff>0?'slow':'fast'}
    }else line=flying?'Flying lap':'Clean run'
    textAt('paceDelta',line)
    if($('paceDelta').className!==tone)$('paceDelta').className=tone
  }
  return {init,switchSeries,menu,setup,begin,hud,score,get footStart(){return footStart},get mode(){return mode}}
})()
