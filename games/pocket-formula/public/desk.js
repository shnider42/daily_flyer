'use strict'
// One format picker for every circuit. A competition always owns its own
// rules. Trackside choices use the existing action sequence and overlay.
const RaceDesk=(()=>{
  const query=new URLSearchParams(location.search)
  let event=query.get('event')||'standard',rules=query.get('rules')==='competitive'?'competitive':'casual'
  let activities=true,previous='formula',ready=false,cup,lastScore
  const notes={
    standard:'Race the grid. Choose laps, track and drivers in Race setup.',
    endurance:'3, 5 or 10 laps through rain, dusk and dawn. Coast to save fuel. Pit to refuel and cool the drivetrain.',
    championship:'Competitive · Three rounds. Top ten score points.',
    junkyard:'Start with a damaged machine. Pit for repairs on any lap. Single-lap races also get a free patch one third of the way around.',
    escape:'One lap in Total Chaos. Every sixth of the course raises the minimum wanted level. Beat the pursuit to the flag.'
  }
  const names={competitive:'Competitive',casual:'Casual',chaos:'Total Chaos'}
  function options(){
    const o=Garage.options()
    return Meeting.rules({...o,activities,event,rules,footStart:Timing.footStart})
  }
  const keyFor=o=>'cup.v1.'+[o.series,o.track,o.gridSize,o.laps,o.drivers[0],o.pods?.[0]??o.tuners?.[0]??o.legends?.[0]].join('.')
  function season(o){
    const key=keyFor(o),calendar=Meeting.calendar(o.track)
    if(cup?.key===key&&cup.round<3)return cup
    try{
      const saved=JSON.parse(pref(key,'null'))
      if(saved?.key===key&&[1,2].includes(saved.round)&&Array.isArray(saved.scores)&&
        saved.scores.every(x=>Number.isInteger(x)&&x>=0&&x<=50))return {...saved,calendar}
    }catch{}
    return {key,calendar,round:0,scores:[]}
  }
  function prepare(o){
    const format=options()
    Object.assign(o,format)
    lastScore=null
    if(o.event!=='championship'||o.mode!=='race'){cup=null;return}
    cup=season(o)
    o.track=cup.calendar[cup.round]
  }
  function stop(next){
    if(!ready||!['done','retired'].includes(next)||raceEvent!=='championship'||Online.active||!cup||lastScore?.driver===me)return
    // Solo classification freezes the remaining runners at the player's flag.
    // A DNF leaves the field in its current running order.
    const totals=cars.map(c=>{
      const place=position(c),gain=Meeting.points(place,!c.d.out)
      cup.scores[c.id]=(cup.scores[c.id]||0)+gain
      return {c,gain,total:cup.scores[c.id],place}
    }).sort((a,b)=>b.total-a.total||a.place-b.place)
    cup.round++
    lastScore={driver:me,totals}
    store(cup.key,JSON.stringify(cup.round===3?null:cup))
  }
  function report(){
    const el=$('cupReport')
    el.hidden=true
    if(!lastScore||lastScore.driver!==me||!cup||state==='grid')return
    const standings=lastScore.totals,rank=standings.findIndex(row=>row.c===me)+1
    const top=standings.slice(0,3)
    if(rank>3)top.push(standings[rank-1])
    const next=cup.round===3?'Final':'Next · '+Garage.label(cup.calendar[cup.round])
    el.hidden=false
    const heading=document.createElement('strong')
    heading.textContent='Cup '+cup.round+'/3 · '+next
    const table=document.createElement('div')
    table.className='standings'
    for(const row of top){
      const entry=document.createElement('div'),points=document.createElement('b')
      entry.textContent=(standings.indexOf(row)+1)+'. '+(row.c===me?'You':'#'+row.c.number)
      points.textContent=row.total+' pts · +'+row.gain
      entry.append(points)
      if(row.c===me)entry.className='mine'
      table.append(entry)
    }
    el.replaceChildren(heading,table)
    $('start').textContent=cup.round===3?'New championship ➜':'Next round ➜'
  }
  function refresh(){
    if(!ready)return
    const grid=state==='grid',chaos=grid?Garage.isChaos:mixedSeries
    $('panel').classList.remove('resumeCup')
    if(grid&&Timing.footStart){event='standard';rules='casual';activities=true}
    const race=grid&&Timing.mode==='race'
    $('raceChoices').hidden=!grid
    $('raceDesk').hidden=!grid
    $('chaosRecords').hidden=!chaos
    report()
    if(!grid)return
    const o=options(),label=Meeting.labels[o.event]
    const name=$('formats').querySelector('[aria-pressed=true]')?.textContent
    $('raceDesk').textContent=race&&!Timing.footStart?label:name
    const caption=document.createElement('small')
    caption.textContent='Event · '+(race?(o.rules==='chaos'?'Chaos':names[o.rules]):'Solo')
    $('raceDesk').prepend(caption)
    if(Meeting.isStage(Garage.options().track)){
      $('raceDesk').textContent='Point to point'
      caption.textContent='Rally stage'
      $('raceDesk').prepend(caption)
    }
    if(!race)return
    $('setup').hidden=o.rules==='competitive'
    if(!o.footStart){
      $('info').textContent=$('info').textContent.replace(/ · MEDIUM DAMAGE$/, '')
      $('info').textContent=$('info').textContent.replace(/^\d+ LAPS? /,o.laps+(o.laps===1?' LAP ':' LAPS '))
      if(o.rules==='competitive')$('info').textContent+=' · MEDIUM DAMAGE'
    }
    if(o.event==='championship'){
      const s=season({...Garage.options(),...o})
      $('start').textContent=(s.round?'Resume':'Start')+' cup · '+(s.round+1)+'/3 ➜'
      $('panel').classList.toggle('resumeCup',!!s.round)
      if(s.round)$('info').textContent='NEXT · '+Garage.label(s.calendar[s.round]).toUpperCase()+' · '+o.laps+' LAP'+(o.laps===1?'':'S')
    }
  }
  function setup(){
    if(!ready||Timing.mode!=='race')return
    const o=options()
    const endurance=o.event==='endurance',escape=o.event==='escape'
    for(const b of document.querySelectorAll('[data-laps]')){
      const n=Number(b.dataset.laps)
      b.disabled=endurance&&n===1||escape&&n!==1
      b.setAttribute('aria-pressed',String(o.laps===n))
    }
    if(endurance||escape||o.event==='junkyard')$('raceNote').textContent=notes[o.event]
  }
  function section(label){
    const h=document.createElement('div')
    h.className='legend';h.textContent=label
    const list=document.createElement('div')
    list.className='deskGroup'
    $('meetingBody').append(h,list)
    return list
  }
  function button(group,id,title,tip,run,active=false,disabled=false){
    const b=document.createElement('button'),span=document.createElement('small')
    b.type='button';b.id='desk-'+id;b.textContent=title
    if(tip){span.textContent=tip;b.append(span)}
    b.disabled=disabled
    if(active)b.setAttribute('aria-pressed','true')
    b.onclick=run;group.append(b)
  }
  function open(title,meta){
    $('formats').hidden=state!=='grid'
    $('meetingBody').replaceChildren()
    $('meetingTitle').textContent=title
    $('meetingMeta').textContent=meta
    if(Garage.sheet!=='meetingSheet'){Garage.modal('meetingSheet');$('meetingDone').focus({preventScroll:true})}
  }
  function selectRule(id){
    if(Timing.footStart)Timing.select('race')
    if(id==='chaos'&&!Garage.isChaos){
      previous=Garage.options().series
      Garage.select('chaos',Garage.options().track)
    }
    if(id!=='chaos'&&Garage.isChaos)Garage.select(previous,Garage.options().track)
    rules=id==='competitive'?'competitive':'casual'
    if(event==='championship'&&id!=='competitive')event='standard'
    if(event==='escape'&&id!=='chaos'||event==='junkyard'&&id==='competitive')event='standard'
    Timing.select('race')
  }
  function format(){
    if(Meeting.isStage(Garage.options().track))return $('venue').click()
    open('Race format',Garage.label(Garage.options().track))
    const o=options(),racing=Timing.mode==='race'&&!Timing.footStart
    const group=section('Race rules')
    const ruleNotes={competitive:'Medium damage · No interference',casual:'Choose damage and activities',chaos:'Mixed grid · All activities'}
    group.classList.add('three')
    for(const [id,title] of Object.entries(names))button(group,id,title,ruleNotes[id],()=>{
      selectRule(id);format()
      $('desk-'+id).focus({preventScroll:true})
    },id===o.rules)
    const events=section('Race events')
    for(const [id,title] of Object.entries(Meeting.labels)){
      const note=id==='championship'?notes[id]+' '+Meeting.calendar(Garage.options().track).map(Garage.label).join(' → '):notes[id]
      button(events,id,title,note,()=>{
        const target=id==='escape'?'chaos':id==='championship'?'competitive':
          id==='junkyard'&&o.rules==='competitive'?'casual':o.rules
        selectRule(target)
        event=id
        Timing.select('race')
        Garage.modal()
      },racing&&id===o.event)
    }
    if(o.rules==='casual'){
      button(events,'activities','Trackside activities',
        'On foot, support vehicles, marshal and pit crew.',()=>{
          activities=!activities
          if(!activities&&Timing.footStart)Timing.select('race')
          store('trackside',activities?'on':'off')
          Garage.refresh();format()
          $('desk-activities').focus({preventScroll:true})
        },activities)
      const toggle=$('desk-activities')
      toggle.setAttribute('aria-pressed',activities)
      toggle.setAttribute('aria-label','Trackside activities')
    }
    if(o.rules!=='chaos'){
      const solo=section('Verified times')
      button(solo,'ghost','Ghost racing','Race your best, the leader or a shared challenge.',()=>{
        Garage.modal()
        Timing.select('hotlap');Timing.open()
      })
      button(solo,'boards','Leaderboards','Choose a circuit, series and timed event.',()=>{Garage.modal();Timing.open()})
    }
  }
  function trackside(){
    if(state!=='run'||timed||me.finished||Online.ended)return
    const w=me.walk,retired=!!me.d.out,free=w&&w.post&&!w.hit&&!w.jump&&!w.safe&&!w.gust&&!w.kart&&
      !w.kit&&!w.chute&&!w.invasion&&!w.instrument&&!w.scoot&&!w.camera&&w.ride==null&&!w.theft
    const available=free||!w&&retired&&Foot.canExit(me)
    const blocked=Fleet.blocked(me)
    open('Trackside',names[raceRules]+'  /  '+Garage.label(circuit))
    function act(id){
      Garage.modal()
      if(id==='exit'||id==='kart')requestAction(id)
      else requestDuty(id)
    }
    const add=(group,id,title,tip,enabled=true)=>button(group,id,title,tip,()=>act(id),me.role?.kind===id,!enabled)
    if(retired){
      const jobs=section('Stay in the race')
      add(jobs,'commentator',raceActivities?'Commentator':'Spectate','Follow drivers and switch camera angles.')
      if(raceActivities){
        add(jobs,'pitCrew','Pit crew','Spot a teammate or speed up their next stop.')
        add(jobs,'marshal','Marshal','Wave yellow to warn approaching drivers.',available)
      }
      if(me.role)add(jobs,'offDuty','Off duty','Return to your driver.')
    }
    if(!raceActivities)return
    if(mixedSeries&&typeof Ritmo!=='undefined'){
      const group=section('Chaos radio')
      add(group,'ritmo','Call Don Ritmo',' ',true)
      syncRitmo()
    }
    if(mixedSeries&&typeof Football!=='undefined'&&w&&!w.kart&&!w.hit){
      const group=section('Football · Live traffic')
      const m=Football.state(cars)?.match,joined=m?.players.includes(me.id)
      const ready=Football.ready(me)
      if(!m)add(group,'football','Throw a football','Face a runner and throw. A teammate joins you for solo catch.',ready)
      add(group,'five',joined?'Leave 5v5':m?'Join 5v5':'Start 5v5',
        joined?'Your substitute takes over.':m?'Move to the field to take a team spot.':
          'Wait for the snap. Four downs, one pass per play. First to two touchdowns wins.',ready)
    }
    const heading=count>0?'Available after the start':!w&&!retired?'Stop, cut the engine and step out':
      blocked||(available?'Choose a ride':w?.kart?'Hop out to change vehicles':w?.hit?'Call a medic to recover':'Stand clear with empty hands')
    const rides=section(heading)
    if(w?.kart&&me.kart?.fleet==='helicopter')add(rides,'kart',me.kart.stopping?'Cancel exit':'Land & exit','Land on clear pavement and step out.')
    else if(w?.kart)add(rides,'kart','Hop out','Brake and leave this ride.')
    else if(!w&&!retired)add(rides,'exit','Step out','Return to Trackside once on foot.',Foot.canExit(me)&&count<=0)
    for(const [id,m] of Object.entries(Fleet.models)){
      if(Fleet.allowed(id))add(rides,id,m.name,m.tip,!!available&&!blocked&&count<=0)
    }
    const stunts=section('Stunts')
    add(stunts,'chute',w?.chute?'Flare':'Parachute','Launch on foot or bail out of an airborne Comet.',Stunts.canChute(me))
    if(mixedSeries)add(stunts,'invade',w?.invasion?'End invasion':'Track invasion','Cross to the orange target before security catches you.',Stunts.canInvade(me))
  }
  function syncRitmo(){
    const button=$('desk-ritmo')
    if(!button)return
    const reason=Ritmo.reason(me,cars)
    const detail=reason||'Four beats in 8 seconds. Stay on the gas within 20 m for a boost, or stop on foot to dance.'
    const caption=button.querySelector('small')
    if(caption.textContent!==detail)caption.textContent=detail
    button.disabled=!!reason
  }
  function hud(){
    if(mixedSeries&&Garage.sheet==='meetingSheet'&&typeof Ritmo!=='undefined')syncRitmo()
    if(!raceActivities)$('leaveCar').hidden=true
    const w=me.walk,k=me.kart,f=Fleet.hud(me,cars)
    if(f){
      const helicopter=k.fleet==='helicopter'
      const speed=helicopter?Math.hypot(k.v,k.u):k.v
      textAt('where',f.name+' · '+(me.stock?Math.round(speed/.44704)+' mph':Math.round(speed*3.6)+' km/h'))
      textAt('crewTask',f.name+' · '+f.status)
      const key=typeof Controller!=='undefined'&&Controller.key?.('engine')||(touch?'':'E')
      const hint=f.job?.b?[key,f.action+' #'+f.job.b.number].filter(Boolean).join(' · '):f.tip
      const recent=w.ttl&&w.notice!==f.status&&(!helicopter||!k.z)&&!f.job?.b
      textAt('crewHint',recent?w.notice:hint)
      $('crewBar').hidden=!helicopter
      if(helicopter){
        $('crewBar').firstElementChild.style.transform='scaleX('+k.z/Helicopter.ceiling+')'
      }else{
        textAt('useText',f.action)
        const short=f.job?.b?'#'+f.job.b.number:f.job?.reason?
          !Kart.stopped(k)?'Stop':k.fleet==='towTruck'?'10 m':'6 m':f.status
        textAt('useTip',[key,short].filter(Boolean).join(' · '))
        $('useKit').disabled=!!k.d.out||!!k.stopping
      }
    }
    const stunt=Stunts.hint(me)
    if(stunt){
      textAt('crewTask',w.chute?'Parachute':'Track invasion')
      textAt('crewHint',stunt)
      $('crewBar').hidden=true
    }
    const pull=$('pullChute')
    pull.hidden=!(raceActivities&&(w?.chute||w?.kart&&k?.comet)&&Stunts.canChute(me))
    if(!pull.hidden)textAt('pullChute',w.chute?'Flare':'Parachute')
    const pace=raceActivities&&Fleet.pacer(cars)
    const show=mixedSeries&&typeof Ritmo!=='undefined'&&Ritmo.show(cars)
    const music=show&&Ritmo.near(me,show)?'Don Ritmo · '+(Ritmo.gain(me,cars)>1?'¡Vamos!':show.age<7?'On the gas!':'¡Otra vez!'):''
    const status=pace?'Safety car · '+Math.ceil(pace.beacon)+' s':RaceEvents.status(me,cars)||music
    $('eventLine').hidden=!status||!!w||count>0||me.d.out||!$('raceRadio').hidden
    if(status)textAt('eventLine',status)
  }
  function edit(room){
    $('roomRulesLabel').hidden=!room.meeting||room.series==='chaos'
    $('roomEventLabel').hidden=!room.meeting
    $('roomActivitiesLabel').hidden=!room.meeting
    if(!room.meeting)return
    $('roomRules').value=room.rules
    $('roomRules').querySelector('option[value="chaos"]').disabled=room.rules!=='chaos'
    $('roomEvent').replaceChildren(...Object.entries(Meeting.labels)
      .filter(([id])=>!(id==='championship'&&room.rules==='chaos'||id==='escape'&&room.rules!=='chaos'))
      .map(([id,title])=>new Option(title,id)))
    $('roomEvent').value=room.event
    $('roomActivities').checked=!!room.activities
  }
  function roomOptions(){
    return {rules:$('roomRules').value,event:$('roomEvent').value,activities:$('roomActivities').checked}
  }
  function syncRoom(e){
    if($('roomEventLabel').hidden)return
    const o=roomOptions()
    if(o.event==='championship'&&o.rules!=='competitive'){
      if(e?.target===$('roomRules'))$('roomEvent').value='standard'
      else $('roomRules').value='competitive'
    }
    if(o.event==='junkyard'&&o.rules==='competitive'){
      if(e?.target===$('roomRules'))$('roomEvent').value='standard'
      else $('roomRules').value='casual'
    }
    const {rules,event}=roomOptions(),competitive=rules==='competitive'
    $('roomActivitiesLabel').hidden=rules!=='casual'
    $('roomLevel').disabled=competitive
    if(competitive)$('roomLevel').value='medium'
    $('roomFoot').disabled=competitive||event!=='standard'||rules==='casual'&&!o.activities
    if($('roomFoot').disabled)$('roomFoot').checked=false
    $('roomLaps').disabled=event==='escape'
    if(event==='escape')$('roomLaps').value='1'
    if(event==='endurance'&&$('roomLaps').value==='1')$('roomLaps').value='3'
  }
  function init(){
    activities=pref('trackside','on')==='on'
    ready=true
    if(query.has('event')||query.has('rules')){
      if(!Object.hasOwn(Meeting.labels,event))event='standard'
      if(!query.has('ghost')&&!query.has('mode'))selectRule(event==='escape'?'chaos':event==='championship'?'competitive':Garage.isChaos?'chaos':rules)
    }
    refresh()
    $('raceDesk').onclick=format
    for(const b of document.querySelectorAll('[data-format]')){
      // Timing selects the mode first. Stay in the picker for further race choices.
      b.addEventListener('click',()=>b.dataset.format==='race'?format():Garage.modal())
    }
    $('meetingDone').onclick=()=>Garage.modal()
    $('chaosRecords').onclick=()=>FeatsUI.open()
    $('pullChute').onclick=()=>requestDuty('chute')
    for(const id of ['roomRules','roomEvent','roomActivities','roomLaps'])$(id).addEventListener('change',syncRoom)
    window.addEventListener('keydown',e=>{
      if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||state!=='run'||Garage.sheet||Cockpit.isOpen||timed)return
      if(e.code==='Slash'&&(raceActivities||me.d.out)){e.preventDefault();ActionWheel.close();trackside()}
      if(e.code==='Backslash'&&!$('pullChute').hidden){e.preventDefault();requestDuty('chute')}
    })
  }
  return {init,options,refresh,setup,trackside,prepare,stop,hud,edit,roomOptions,syncRoom,
    get busy(){return Garage.sheet==='meetingSheet'}}
})()
