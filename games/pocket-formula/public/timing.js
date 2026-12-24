'use strict'
const Timing=(()=>{
  const {format,delta,key}=LapRecords
  const modes={
    hotlap:['Hot Lap','Flying start. Cross the line to start the clock. Keep driving for another attempt.'],
    trial:['Time Trial','Standing start. Your total time over three consecutive clean laps counts.'],
    sprint:['Sprint','Standing start. One clean lap from lights out to the flag.']
  }
  const fixedTires=series=>Roster.dedicated(series)&&!Roster.motorsport(series)
  const rules=series=>(fixedTires(series)?'Medium damage.':series==='rally'?'Rally tires and medium damage.':'Medium tires and damage.')+
    ' Wall contact or leaving the track invalidates the time.'+
    (series==='tuner'?' All models share one Tuners board.':'')
  const endpoint='https://dfe-pocket-formula-race.onrender.com/records'
  let mode='race',footStart=false,board,records,personal,current,submitted,local=false,improvement,notice=''
  const selected=()=>({series:Garage.options().series,track:circuit,mode:mode==='race'?'hotlap':mode})
  function random(){
    return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
  }
  async function send(b,token,run){
    // Deliver an outstanding pre-upgrade result to its original board.
    if(ghosts&&run&&!run.proof){
      await request(b,token,run,false)
      run=null
    }
    return request(b,token,run,ghosts)
  }
  async function request(b,token,run,verified,ghost){
    const opts={headers:token?{'X-Driver':token}:{},cache:'no-store',credentials:'omit'}
    const query=new URLSearchParams(run?{}:b)
    if(verified)query.set('verified','1')
    if(ghost)query.set('ghost',ghost)
    if(run){
      opts.method='POST'
      opts.headers['Content-Type']='application/json'
      opts.body=JSON.stringify({...b,alias:run.alias,ms:run.ms,splits:run.splits,proof:run.proof})
    }
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),55000)
    try{
      const response=await fetch(endpoint+(query.toString()?'?'+query:''),{...opts,signal:controller.signal})
      if(!response.ok){
        const error=Error('Records unavailable')
        error.rejected=verified&&run&&[400,413,422].includes(response.status)
        throw error
      }
      return await response.json()
    }finally{clearTimeout(timer)}
  }
  const ghosts=typeof Ghosts!=='undefined'
  let classic=false,archive={},selectedDriver,challenge,choice,remote,requestId=''
  function initGhosts(){
    const scope=$('recordScope')
    $('sharedTimes').textContent='Verified'
    const old=document.createElement('button')
    old.id='classicTimes';old.textContent='Classic';scope.append(old)
    old.onclick=()=>{local=false;classic=true;load()}
    const control=document.createElement('div')
    control.innerHTML='<div id="ghostControls" role="group" aria-label="Race a ghost">'+
      '<span>Ghost</span><button data-ghost="mine">My best</button><button data-ghost="leader">Leader</button>'+
      '<button data-ghost="rival" hidden>Rival</button><button data-ghost="off">Off</button></div>'+
      '<div id="ghostHint" role="status"></div>'
    $('timedInfo').append(control)
    choice=pref('ghost','mine')
    if(!['mine','leader','off'].includes(choice))choice='mine'
    const params=new URLSearchParams(location.search),id=params.get('ghost')
    if(mode!=='race'&&id&&/^[a-f0-9-]{36}$/.test(id)){
      challenge={key:key(Object.fromEntries(params)),ghost:id}
    }
    for(const button of control.querySelectorAll('[data-ghost]'))button.onclick=()=>{
      const pick=button.dataset.ghost
      if(challenge)challenge.active=pick==='rival'
      if(pick!=='rival'){
        choice=pick;store('ghost',choice)
        if(location.search.includes('ghost=')){
          const url=new URL(location.href)
          url.searchParams.delete('ghost')
          history.replaceState(null,'',url.pathname+url.search+url.hash)
        }
      }
      if(pick==='leader')records.refresh(selected())
      syncOpponent(selected())
    }
  }
  function syncOpponent(b){
    const id=key(b),view=records.status(b)
    const friend=challenge?.key===id,pick=friend&&challenge.active!==false?'rival':choice
    const hint=$('ghostHint')
    for(const button of $('ghostControls').querySelectorAll('button')){
      button.hidden=button.dataset.ghost==='rival'&&!friend
      button.setAttribute('aria-pressed',String(button.dataset.ghost===pick))
    }
    const driver=pick==='rival'?challenge:pick==='leader'?view.rows[0]:null
    const own=pick==='mine'&&Ghosts.read(id)
    const show=row=>{
      const model=b.series==='tuner'&&row.replay?.tuner?' · '+Roster.tuner(row.replay.tuner).name:''
      if(Ghosts.target(row))hint.textContent=(row.alias||'My best')+model+' · '+format(row.ms)+' · No contact'
      else hint.textContent='Ghost unavailable'
    }
    const next=driver?.ghost?id+'/'+driver.ghost+'/'+(driver.ms||0):''
    if(next&&remote?.id===next){requestId=next;show(remote.row);return}
    if(next&&requestId===next)return
    requestId=next
    if(own){show(own);return}
    Ghosts.target(null)
    if(!next){
      hint.textContent=pick==='mine'?'Finish a clean run to save a ghost.':
        pick==='leader'?view.error?'Leader unavailable':view.loaded?'No verified leader yet.':'Finding leader…':''
      return
    }
    hint.textContent='Loading ghost…'
    request(b,null,null,true,driver.ghost).then(row=>{
      if(requestId!==next)return
      remote={id:next,row};show(row)
    }).catch(()=>{
      if(requestId===next){requestId='';hint.textContent='Ghost unavailable · tap to retry'}
    })
  }
  async function copyChallenge(row,button){
    const link=new URL(location.pathname,location.origin)
    link.search=new URLSearchParams({...board,ghost:row.ghost})
    try{await navigator.clipboard.writeText(link.href);button.textContent='Copied'}
    catch{
      const field=document.createElement('input')
      field.type='text';field.readOnly=true;field.value=link.href
      field.setAttribute('aria-label','Copy challenge link')
      button.replaceWith(field);field.select()
    }
  }
  function ghostRow(row,tr,list){
    const button=document.createElement('button')
    button.className='ghostDriver';button.textContent=row.alias
    button.setAttribute('aria-label','Race or share '+row.alias+' ghost')
    button.setAttribute('aria-expanded',String(selectedDriver===row.ghost))
    tr.cells[1].replaceChildren(button)
    button.onclick=()=>{
      selectedDriver=selectedDriver===row.ghost?null:row.ghost
      render()
      list.querySelector('[aria-expanded="true"]')?.focus({preventScroll:true})
    }
    if(selectedDriver!==row.ghost)return
    const more=document.createElement('tr'),cell=document.createElement('td'),bar=document.createElement('div')
    cell.colSpan=4;bar.className='ghostActions'
    if(state==='grid'||current&&key(board)===key(current)){
      const race=document.createElement('button')
      race.textContent='Race ghost'
      race.onclick=()=>{
        challenge={key:key(board),ghost:row.ghost,ms:row.ms}
        Garage.modal()
        if(state==='grid'){
          Garage.select(board.series,board.track)
          select(board.mode)
        }
        syncOpponent(board)
      }
      bar.append(race)
    }
    const copy=document.createElement('button')
    copy.textContent='Copy link';copy.onclick=()=>copyChallenge(row,copy)
    bar.append(copy);cell.append(bar);more.append(cell);list.append(more)
  }
  async function loadClassic(){
    const response=archive={loading:true,rows:[]}
    render()
    try{
      const data=await request(board,null,null,false)
      Object.assign(response,data,{loaded:true})
    }catch{response.error=true}
    response.loading=false
    if(classic&&archive===response)render()
  }
  const formatKey=()=>Garage.isChaos?'chaos.format':'format'
  function switchSeries(requested=pref(formatKey(),'race')){
    // Mixed-class times never enter a dedicated leaderboard,
    // even through an old Hot Lap preference or a copied URL.
    if(typeof isStage==='function'&&isStage(Garage.options().track))requested='race'
    footStart=requested==='foot'
    mode=!Garage.isChaos&&Object.hasOwn(modes,requested)&&!location.hash.startsWith('#room=')?requested:'race'
  }
  function init(){
    records=LapRecords.create({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)},random,send,changed)
    switchSeries(new URLSearchParams(location.search).get('mode')||pref(formatKey(),'race'))
    if(ghosts)initGhosts()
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
    $('sharedTimes').onclick=()=>{local=classic=false;load()}
    $('myTimes').onclick=()=>{local=true;classic=false;render()}
    $('saveName').onclick=()=>{
      const name=$('racerName').value.trim()
      $('nameStatus').textContent=records.rename(name)?'Saved as '+name:'Use 2–12 letters, digits, spaces, dashes or underscores.'
      if(state!=='run')menu()
    }
    $('racerName').onkeydown=e=>{if(e.key==='Enter')$('saveName').click()}
    $('shareRuns').onchange=()=>{records.share($('shareRuns').checked);menu();render()}
    setInterval(()=>{
      if(document.hidden)return
      if(Garage.sheet==='boards'&&!local&&!classic)records.refresh(board)
      else if(mode!=='race'&&state==='run'&&timed)records.refresh(current)
      else if(state==='grid'&&mode!=='race')records.refresh(selected())
    },60000)
  }
  function select(next){
    if(typeof isStage==='function'&&isStage(Garage.options().track))return
    if(Garage.isChaos&&next!=='race'&&next!=='foot')return
    footStart=next==='foot'
    mode=footStart?'race':next
    store(formatKey(),next)
    const url=new URL(location.href)
    if(url.searchParams.has('mode')||url.searchParams.has('ghost')){
      url.searchParams.delete('ghost')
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
      $('timedRules').textContent=modes[mode][1]+' '+rules(series)+(fixedTires(series)?'':' Tires refresh each lap.')
    }
  }
  function changed(b){
    if(Garage.sheet==='boards'&&key(b)===key(board))render()
    if(!Garage.isChaos&&key(b)===key(selected())){
      if(state!=='run')summary()
      else if(ghosts&&timed)syncOpponent(b)
    }
  }
  function summary(){
    const b=selected(),best=records.history(b)[0],status=records.status(b)
    if(ghosts&&mode!=='race')syncOpponent(b)
    const rank=status.personal?'  ·  P'+status.personal.rank:''
    const leader=status.rows[0]
    $('recordLine').textContent=(best?'PB '+format(best.ms)+(status.personal?.ms===best.ms?rank:''):'No personal best')+
      (leader?'  /  Best '+format(leader.ms):'')
    $('recordHint').textContent=mode==='race'?'All tracks':
      !records.durable?'Session only':!records.shared()?'Private runs':
      status.warning|| (status.error?'Offline · retry':status.posting&&status.loading?'Posting…':records.alias())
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
        const tires=fixedTires(me.kind)?'':me.kind==='rally'?'RALLY TIRES  /  ':'MEDIUM TIRES  /  '
        $('info').textContent='SOLO  /  '+tires+'MEDIUM DAMAGE  /  #'+me.number
        $('modeNotes').textContent=modes[mode][1]+' Avoid walls and stay on track.'
      }
    }else if(solo){
      const paused=state==='paused',r=timed.result
      if(paused)$('back').textContent='End session'
      if(!paused&&!me.d.out)$('title').innerHTML=r?.valid?(improvement?'NEW <em>BEST</em>':'<em>FINISH</em>'):'NO <em>TIME</em>'
      $('info').textContent=modes[mode][0].toUpperCase()+' / '+format(paused||me.d.out?
        Math.round(1000*(timed.started?clock-timed.start:0)):r?.ms)
      $('modeNotes').textContent=timed.dirty?'Invalid · '+timed.dirty:
        paused&&mode==='hotlap'?'Clean laps save automatically. Choose End session when you’re done.':
        me.d.out?'Retired · This attempt did not count.':notice||modes[mode][1]
      if(!paused)$('start').innerHTML='Try again <span>➜</span>'
    }
    if(me.stageSplits){$('recordsBtn').hidden=true;return}
    if(Garage.isChaos)return
    summary()
    if(solo&&grid&&!records.status(selected()).loaded)records.refresh(selected())
  }
  function open(){
    if(Garage.isChaos||me.stageSplits)return
    board=selected()
    $('recordSeries').value=board.series
    $('recordTrack').value=board.track
    $('recordFormat').value=board.mode
    $('racerName').value=records.alias()
    $('shareRuns').checked=records.shared()
    $('nameStatus').textContent=''
    $('selectBoard').hidden=state!=='grid'
    classic=false;local=!records.shared()
    Garage.modal('boards')
    load()
  }
  function load(){
    board={track:$('recordTrack').value,series:$('recordSeries').value,mode:$('recordFormat').value}
    selectedDriver=null
    if(classic)return loadClassic()
    records.refresh(board)
    render()
  }
  function render(){
    const status=classic?archive:records.status(board),list=$('timeRows')
    const verified=ghosts&&!classic&&!local
    if(ghosts)$('classicTimes').setAttribute('aria-pressed',String(classic))
    $('boardRule').textContent=modes[board.mode][1]+' '+rules(board.series)
    $('sharedTimes').setAttribute('aria-pressed',String(!local&&!classic))
    $('myTimes').setAttribute('aria-pressed',String(local))
    $('who').textContent=local?'Run':verified?'Race ghost':'Driver'
    const rows=local?records.history(board).map((r,i)=>({...r,rank:i+1})):status.rows.slice()
    if(!local&&status.personal&&!rows.some(r=>r.mine))rows.push(status.personal)
    const empty=!rows.length
    $('times').hidden=empty
    $('emptyTimes').hidden=!empty
    $('emptyTimes').textContent=local?'No clean runs on this device yet.':status.loaded?classic?'No classic times.':'No times yet. Set the first one.':
      status.loading?'Connecting to timing server…':'Could not load times. Try Refresh or open My runs.'
    $('boardStatus').textContent=local?(records.durable?'Fastest 10 on this device':'Session only · browser storage unavailable'):
      status.warning|| (status.error?'Offline · shared times may be out of date':status.loading?'Updating…':
      classic?'Classic · unverified times':
      (verified?'Verified · tap a driver to race or share':'Top 10')+(status.personal?'  /  You P'+status.personal.rank:''))
    if(ghosts)$('times').classList.toggle('verified',verified)
    list.replaceChildren()
    for(const r of rows){
      const tr=document.createElement('tr')
      if(r.mine)tr.className='mine'
      const date=local?new Date(r.at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''
      const label=local&&r.tuner?Roster.tuner(r.tuner).name:local?date:r.alias
      if(local&&r.tuner)tr.title=date
      for(const text of [r.rank,label,format(r.ms),r.rank===1?'—':delta(r.ms-rows[0].ms)]){
        const cell=document.createElement('td')
        cell.textContent=text;tr.append(cell)
      }
      list.append(tr)
      if(verified&&r.ghost)ghostRow(r,tr,list)
    }
  }
  function begin(){
    submitted=improvement=null;notice=''
    if(!timed||Garage.isChaos)return
    current=selected()
    if(ghosts){Ghosts.begin(key(current));syncOpponent(current)}
    personal=records.history(current)[0]
    records.refresh(current)
  }
  function score(){
    if(Garage.isChaos)return
    const run=timed.result
    if(submitted===run)return
    submitted=run
    const difference=personal?delta(run.ms-personal.ms):''
    improvement=records.finish(current,run,ghosts?Ghosts.proof:null,me.tunerModel)
    if(ghosts&&run.valid)syncOpponent(current)
    notice=!run.valid?'Invalid · '+run.reason:(improvement?'New PB':'Last')+' '+format(run.ms)+' '+difference
    personal=records.history(current)[0]
  }
  function hud(){
    $('splitPanel').hidden=!timed||!!me.d.out
    const service=typeof raceEvent!=='undefined'&&['endurance','junkyard'].includes(raceEvent)
    $('pitBtn').hidden=!!me.stageSplits||!!timed||!service&&!me.pit&&['chariot','pod','bike'].includes(me.kind)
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
    const rival=ghosts?Ghosts.rival:null
    textAt('paceTarget',rival?'Ghost · '+(rival.alias||'My best')+' '+format(rival.ms):
      target+(leader&&!leader.mine?' · P1 '+format(leader.ms):''))
    let line='',tone=''
    if(timed.dirty){line='Invalid · '+timed.dirty;tone='slow'}
    else if(!timed.started)line=count>0?'Hold accelerate':'Cross the line'
    else if(flying&&notice&&clock-timed.start<6){
      line=notice;tone=!submitted.valid?'slow':improvement?'fast':''
    }else if(n){
      const split=timed.splits[n-1],diff=split-(rival?.replay.splits[n-1]??personal?.splits[n-1])
      line='S'+((n-1)%3+1)+'  '+format(split)
      if(Number.isFinite(diff)){line+='  '+delta(diff);tone=diff>0?'slow':'fast'}
    }else line=flying?'Flying lap':'Clean run'
    textAt('paceDelta',line)
    if($('paceDelta').className!==tone)$('paceDelta').className=tone
  }
  return {init,switchSeries,select,open,menu,setup,begin,hud,score,get footStart(){return footStart},get mode(){return mode}}
})()
