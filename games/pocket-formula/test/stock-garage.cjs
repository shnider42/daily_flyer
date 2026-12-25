'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const Roster=require('../public/roster.js')
const read=name=>readFileSync(join(__dirname,'../public',name),'utf8')
const index=read('index.html')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','bike','chaos-drive','race','garage','records','timing','game'].map(name=>read(name+'.js')).join('\n;\n')

test('each pair of stock seats gets 33 different cars, complete styles, and a stable home slot',()=>{
  const track='talladega'
  assert.equal(Roster.stockEntries.length,32)
  assert.equal(Roster.size(33),33)
  assert.ok(Roster.valid(31,track)&&!Roster.valid(32,track)&&!Roster.valid(31,'indy'))
  assert.equal(Roster.grid([],33,'indy').length,22)
  const grid=Roster.grid([],22,track)
  assert.ok(grid.every(c=>c.stock&&Number.isInteger(c.livery)&&Roster.stockStyles[c.number]))
  assert.equal(new Set(grid.map(c=>Roster.stockStyles[c.number].note)).size,33)
  const ids=[null,...Roster.stockEntries.keys()]
  for(const host of ids)for(const guest of ids){
    const entries=Roster.grid([host,guest],33,track)
    assert.equal(entries.length,33)
    assert.equal(new Set(entries.map(c=>c.number)).size,33)
    assert.equal(entries.at(-1),Roster.stockEntries[host]||Roster.stockHome)
    if(host!==guest)assert.equal(entries.at(-2),Roster.stockEntries[guest]||Roster.stockHome)
    else if(host!==null)assert.equal(entries.at(-2).team,entries.at(-1).team)
  }
})

// Drive menu handlers against the same race reset as a live start. The
// fake DOM only needs the groups, buttons and saved preferences they use.
function game(prefs={},url='https://example.test/'){
  const nodes=new Map(),buttons=[],location=new URL(url)
  const noop=()=>{}
  let enabled
  function element(id){
    const names=new Set()
    return {id,style:{setProperty:noop},dataset:{},children:[],
      setAttribute(k,v){this[k]=v},
      add(c){this.children.push(c)},append(...list){this.children.push(...list)},
      replaceChildren(...list){this.children=list},
      querySelector:s=>$(id+s),querySelectorAll(){return this.children},
      classList:{toggle(k,v){if(v)names.add(k);else names.delete(k)},contains:k=>names.has(k)}}
  }
  function $(id){
    if(!nodes.has(id))nodes.set(id,element(id))
    return nodes.get(id)
  }
  const groups={series:'series',level:'levels',track:'trackChoice',laps:'lengths',grid:'gridSizes',mode:'steerModes',ride:'rides',format:'formats'}
  for(const [,attr,value] of index.matchAll(/<button data-(\w+)="([^"]+)"/g)){
    const b=element(value)
    b.dataset[attr]=value
    $(groups[attr]).add(b)
    buttons.push(b)
  }
  const requests=[]
  const env={
    CircusRace:require('../public/chariot/race.js'),crypto:require('node:crypto').webcrypto,
    fetch:async url=>{requests.push(url);return {ok:true,json:async()=>({rows:[]})}},setInterval:noop,
    $,textAt:(id,value)=>$(id).textContent=value,location,URL,URLSearchParams,history:{replaceState(a,b,path){location.href=new URL(path,url).href}},
    document:{createElement:element,querySelector:$,querySelectorAll:s=>buttons.filter(b=>Object.hasOwn(b.dataset,s.slice(6,-1)))},
    window:{addEventListener:noop},navigator:{maxTouchPoints:2},Option:class {constructor(name,value){this.text=name;this.value=value}},
    localStorage:{getItem:k=>prefs[k],setItem:(k,v)=>prefs[k]=v},
    RaceAudio:{setSpotter:on=>{enabled=on},silence:noop,unlock:noop},Online:{stop:noop,init:noop},
    onkeydown:null,onkeyup:null,onblur:null,requestAnimationFrame:noop,installRaceViewport:noop,
    dirty:false,samples:0,frameSum:0,carReport:noop
  }
  const create=new Function(...Object.keys(env),source+'\n;return {Garage,Timing,get cars(){return cars},get me(){return me},showMenu}')
  const app=create(...Object.values(env))
  function click(group,val){$(group).children.find(c=>Object.values(c.dataset).includes(String(val))).onclick()}
  return {$,location,app,click,requests,voice:()=>enabled}
}

test('Total Chaos offers all nine machines, available grids and tracks without a timed mode',()=>{
  const saved={'pf.format':'sprint','pf.track':'indy','pf.grid':'6','pf.driverNumber':'16','pf.damage':'hardcore'}
  const prefs={...saved}
  const {$,app,click,requests,location}=game(prefs,'https://example.test/?series=chaos&mode=trial#room=ABCDEF')
  assert.ok(app.Garage.isChaos)
  assert.deepEqual(app.Garage.options(),{series:'chaos',track:'spa',laps:1,drivers:[3],pods:['vector'],compounds:['medium'],level:'medium',gridSize:12})
  assert.equal(app.Timing.mode,'race')
  assert.deepEqual($('formats').children.filter(b=>!b.hidden).map(b=>b.dataset.format),['race','foot'])
  assert.ok($('recordsBtn').hidden&&!$('chaosPicker').hidden&&!$('onlineBtn').hidden)
  $('recordsBtn').onclick()
  assert.equal(app.Garage.sheet,'')
  click('formats','hotlap')
  assert.equal(app.Timing.mode,'race')
  assert.equal($('driver').children.length,9)
  for(const [id,kind] of ['formula','stock','chariot','pod','bike','prototype','atv','rally','tuner'].entries()){
    click('rides',id)
    assert.equal(app.me.kind,kind)
    assert.equal(app.Garage.driverFor('chaos'),id)
    assert.equal($('startingTires').hidden,id>=2&&id<=4)
    assert.equal($('driver').value,String(id))
  }
  $('venue').onclick()
  for(const track of $('trackChoice').children){
    click('trackChoice',track.dataset.track)
    assert.equal(app.Garage.options().track,track.dataset.track)
  }
  assert.equal(location.hash,'#room=ABCDEF')
  for(const n of [6,12,22]){
    click('gridSizes',n)
    assert.equal(app.cars.length,n)
    assert.equal(new Set(app.cars.map(c=>c.kind)).size,Math.min(9,n))
  }
  $('driver').onchange({target:{value:'2'}})
  click('lengths',5)
  $('apply').onclick()
  $('start').onclick()
  assert.equal(app.me.kind,'chariot')
  assert.equal(app.me.walk,null)
  app.showMenu('grid')
  click('formats','foot')
  $('start').onclick()
  assert.ok(app.me.walk)
  assert.deepEqual(requests,[])
  for(const [key,value] of Object.entries(saved))assert.equal(prefs[key],value)
})

test('switching series restores separate setups and remembers in-room ride changes after a reset',()=>{
  const prefs={'pf.format':'trial','pf.track':'indy','pf.damage':'hardcore','pf.compound':'hard'}
  const {$,app,click}=game(prefs,'https://example.test/?series=chaos&track=nord')
  click('rides',0)
  click('tires','soft')
  click('levels','basic')
  click('formats','foot')
  const before=app.cars
  app.Garage.rememberRide(1)
  app.Garage.rememberRide(999)
  assert.equal(app.cars,before)
  assert.equal(app.Garage.driverFor('chaos'),1)
  app.showMenu('grid')
  assert.equal(app.me.kind,'stock')
  click('series','formula')
  assert.equal(app.Garage.options().track,'indy')
  assert.equal(app.Garage.options().level,'hardcore')
  assert.equal(app.me.compound,'hard')
  assert.equal(app.Timing.mode,'trial')
  assert.ok($('chaosPicker').hidden&&!$('recordsBtn').hidden)
  click('series','chaos')
  assert.deepEqual(app.Garage.options(),{series:'chaos',track:'nord',laps:1,drivers:[1],compounds:['soft'],level:'basic',gridSize:12})
  assert.ok(app.Timing.footStart)
  const restored=game(prefs)
  assert.deepEqual(restored.app.Garage.options(),app.Garage.options())
  assert.ok(restored.app.Timing.footStart)
})

test('Rally garage, pit menu and timed rules expose only the relevant tire choices',()=>{
  const prefs={}
  const {$,app,click}=game(prefs,'https://example.test/?series=rally')
  const options=id=>$(id).children.filter(b=>!b.hidden).map(b=>b.dataset.rubber)
  const normal=['soft','medium','hard'],all=[...normal,'rally']
  $('venue').onclick()
  assert.deepEqual(options('tires'),all)
  assert.equal(app.me.compound,'rally')
  assert.match($('tireNote').textContent,/dirt.*gravel.*asphalt/)
  click('tires','soft')
  $('apply').onclick()
  $('start').onclick()
  assert.equal(app.me.compound,'soft')
  app.Garage.selectPit()
  assert.deepEqual(options('changes'),all)
  click('changes','rally')
  $('requestStop').onclick()
  assert.equal(app.me.order.box,'rally')
  app.showMenu('grid')
  click('formats','trial')
  $('venue').onclick()
  assert.match($('timedRules').textContent,/Rally tires/)
  $('apply').onclick()
  click('formats','race')
  click('series','formula')
  assert.deepEqual(options('tires'),normal)
  click('tires','rally')
  assert.equal(app.me.compound,'medium')
  $('start').onclick()
  app.Garage.selectPit()
  assert.deepEqual(options('changes'),normal)
  assert.equal(game(prefs,'https://example.test/?series=rally').app.me.compound,'soft')
})

test('Chaos keeps Rally tires on the Rally ride across garage and lobby changes',()=>{
  const prefs={'pf.chaos.compound':'hard'}
  const {app,click,$}=game(prefs,'https://example.test/?series=chaos')
  const rally=Roster.chaosEntries.findIndex(entry=>entry.kind==='rally')
  click('rides',rally)
  assert.equal(app.me.compound,'rally')
  assert.equal(app.Garage.compoundFor('chaos',0),'hard')
  click('tires','soft')
  $('driver').onchange({target:{value:'1'}})
  assert.equal(app.me.compound,'hard')
  assert.equal(app.Garage.compoundFor('chaos',rally),'soft')
  app.Garage.rememberRide(rally)
  assert.deepEqual(app.Garage.options().compounds,['soft'])
  const restored=game(prefs)
  assert.equal(restored.app.me.compound,'soft')
  restored.click('tires','rally')
  restored.click('rides',0)
  assert.equal(restored.app.me.compound,'hard')
  assert.equal(restored.app.Garage.compoundFor('chaos',rally),'rally')
  assert.equal(prefs['pf.chaos.compound'],'hard')
})

test('the shared stock link selects Talladega and the race uses the stock driver, V8 and saved radio setting',()=>{
  const prefs={'pf.track':'laguna','pf.grid':'12','pf.driverNumber':'16','pf.compound':'soft'}
  const {$,app,click,voice,location}=game(prefs,'https://example.test/?series=stock#room=AAAAAA')
  assert.equal(app.Garage.options().track,'talladega')
  assert.equal(app.Garage.options().gridSize,33)
  assert.ok(app.me.stock&&app.me.number==='42')
  assert.equal($('driver').children.length,33)
  $('venue').onclick()
  assert.ok($('gridSizes').hidden&&!$('spotterVoice').hidden)
  assert.ok(voice())
  $('spotterVoice').onclick()
  assert.ok(!voice())
  click('lengths',5)
  click('tires','hard')
  $('driver').onchange({target:{value:'31'}})
  $('rivals').onclick()
  assert.equal($('opponents').children.length,32)
  $('toSetup').onclick()
  $('apply').onclick()
  $('start').onclick()
  assert.equal($('engineLabel').textContent,'V8')
  assert.equal(app.me.number,Roster.stockEntries[31].number)
  assert.equal(app.me.compound,'hard')
  app.showMenu('grid')
  click('series','formula')
  assert.equal(location.search,'')
  assert.equal(location.hash,'#room=AAAAAA')
  assert.equal(app.cars.length,12)
  assert.equal(app.me.number,'16')
  assert.equal(app.me.compound,'soft')
  assert.equal(app.Garage.options().track,'talladega')
  assert.equal(app.Garage.options().series,'formula')
  assert.equal(app.Garage.driverFor('talladega'),31)
  assert.equal(app.Garage.compoundFor('talladega'),'hard')
  assert.equal($('driver').children.length,23)
  $('start').onclick()
  assert.equal($('engineLabel').textContent,'V10')
  const restored=game(prefs)
  assert.ok(!restored.voice())
  restored.click('series','stock')
  assert.equal(restored.app.me.number,Roster.stockEntries[31].number)
  assert.equal(restored.app.Garage.options().laps,5)
})

test('changing circuits keeps the selected series, and changing series keeps the selected circuit',()=>{
  const prefs={'pf.track':'indy','pf.grid':'6'}
  const {app,click,$}=game(prefs)
  $('venue').onclick()
  const choices=$('trackChoice').children.map(b=>b.dataset.track)
  assert.deepEqual(choices.sort(),['canyon','endurance','forest','foundry','imola','indy','isleman','laguna','lemans','mesa','monaco','mugello','nord','sonoma','spa','suzuka','talladega'])
  for(const track of choices){
    for(const series of ['formula','stock']){
      click('series',series)
      click('trackChoice',track)
      const v8=series==='stock'
      assert.equal(app.Garage.options().series,series)
      assert.equal(app.Garage.options().track,track)
      assert.equal(app.cars.length,v8?33:6)
      assert.ok(app.cars.every(c=>!!c.stock===v8))
      assert.equal($('series').children[+v8]['aria-pressed'],'true')
      assert.equal($('gridSizes').hidden,v8)
      assert.equal($('spotterVoice').hidden,!v8)
      assert.equal(prefs['pf.grid'],'6')
      const reload=game(prefs)
      assert.equal(reload.app.cars.length,app.cars.length)
      assert.equal(reload.app.Garage.options().track,track)
    }
    click('series','formula')
    assert.equal(app.Garage.options().track,track)
  }
})

test('a direct venue link respects series, saved driver and room code without locking future selections',()=>{
  const prefs={'pf.track':'talladega','pf.grid':'12','pf.driverNumber':'16'}
  const {app,location,click}=game(prefs,'https://example.test/?track=monaco&series=formula#room=ABCDEF')
  assert.equal(app.Garage.options().track,'monaco')
  assert.equal(app.me.number,'16')
  assert.equal(app.cars.length,12)
  click('trackChoice','imola')
  assert.equal(location.search,'')
  assert.equal(location.hash,'#room=ABCDEF')
  assert.equal(game(prefs).app.Garage.options().track,'imola')
  const stock=game(prefs,'https://example.test/?series=stock&track=suzuka')
  assert.equal(stock.app.Garage.options().track,'suzuka')
  assert.ok(stock.app.me.stock)
})

test('Sonoma’s postcard shows the chosen grid and every track has a circuit outline',()=>{
  const rows=[],outlines=new Set()
  const g=new Proxy({
    fillText(label){rows.push(label)},
    createLinearGradient(){return {addColorStop(){}}},
    stroke(path){if(path)outlines.add(path)}
  },{get:(o,k)=>o[k]??(()=>{})})
  const canvas={getContext:()=>g}
  const controls=Array.from(index.matchAll(/<button data-track="([^"]+)"/g),([,track])=>({
    dataset:{track},querySelector:()=>canvas
  }))
  const $=id=>id==='landscape'?canvas:{querySelectorAll:()=>controls}
  const show=new Function('g','$','Path2D',read('landmarks.js')+'\n;\n'+read('paddock.js')+`
    let me,startGrid
    return grid=>{startGrid=grid;me=grid.at(-1);Paddock.show('sonoma')}
  `)(g,$,class {constructor(path){assert.match(path,/^M[0-9, ]+Z$/)}})
  for(const series of ['stock','formula'])for(const driver of [null,0]){
    const grid=Roster.grid([driver],series==='stock'?33:22,'sonoma',series)
    show(grid)
    assert.equal(outlines.size,controls.length)
    assert.deepEqual(rows,['SONOMA',...grid.slice(0,6).flatMap((c,i)=>[i+1,c.number])])
    rows.length=0
    show(grid)
    assert.deepEqual(rows,[],'an unchanged field should reuse the poster')
  }
})

for(const series of ['bike','pod','chariot'])test(series+' · dedicated setup, timed boards and stored seats survive series changes',()=>{
  const prefs={'pf.grid':'6','pf.driverNumber':'16'}
  const {$,app,click,requests}=game(prefs,'https://example.test/?series='+series+'&track=monaco')
  assert.equal(app.Garage.options().track,'monaco')
  assert.equal(app.me.kind,series)
  assert.equal(app.cars.length,12)
  assert.ok($('chaosPicker').hidden&&!$('recordsBtn').hidden&&!$('onlineBtn').hidden)
  assert.ok($('formats').children.every(b=>!b.hidden))
  $('venue').onclick()
  assert.ok($('startingTires').hidden&&!$('rideNote').hidden)
  assert.doesNotMatch($('rideNote').textContent,/kick|weapon|police/i)
  click('gridSizes',22)
  $('driver').onchange({target:{value:'5'}})
  $('apply').onclick()
  click('formats','hotlap')
  assert.ok($('onlineBtn').hidden)
  $('recordsBtn').onclick()
  assert.equal($('recordSeries').value,series)
  assert.ok(requests.length&&requests.every(s=>s.includes('series='+series)))
  $('boardsDone').onclick()
  $('start').onclick()
  assert.equal(app.cars.length,1)
  assert.equal(app.me.kind,series)
  app.showMenu('grid')
  click('formats','race')
  click('series','formula')
  assert.equal(app.cars.length,6)
  assert.equal(app.me.number,'16')
  assert.ok(!app.me.kind)
  click('series',series)
  assert.equal(app.cars.length,22)
  assert.equal(app.Garage.options().drivers[0],5)
  assert.deepEqual(game(prefs).app.Garage.options(),app.Garage.options())
})

test('pod links, model buttons and setup select follow a driver into Chaos and back',()=>{
  const prefs={}
  const {app,click,$,location}=game(prefs,'https://example.test/?series=pod&track=foundry&pod=hammer#room=ABCDEF')
  assert.equal(app.me.podModel,'hammer')
  assert.equal($('podRack').children.length,4)
  click('podRack','tempest')
  assert.equal($('podSelect').value,'tempest')
  assert.equal(location.hash,'#room=ABCDEF')
  assert.equal(location.searchParams.has('pod'),false)
  assert.equal(game(prefs,location.href).app.me.podModel,'tempest')
  $('podSelect').onchange({target:{value:'dart'}})
  assert.equal(app.me.podModel,'dart')
  click('series','chaos')
  assert.equal(app.me.podModel,'dart')
  click('rides',4)
  assert.equal($('podHangar').hidden,true)
  click('rides',3)
  assert.equal($('podHangar').hidden,false)
  click('podRack','hammer')
  click('series','pod')
  assert.equal(app.me.podModel,'hammer')
  assert.equal(app.Garage.options().track,'foundry')
  assert.equal(game(prefs).app.me.podModel,'hammer')
})

test('every new circuit supports all nine single-class grids and mixed races',()=>{
  const {app,click}=game()
  for(const series of ['formula','stock','bike','chariot','pod','prototype','atv','rally','tuner','chaos']){
    click('series',series)
    for(const track of ['canyon','foundry','isleman','mugello','lemans','endurance','mesa','forest']){
      click('trackChoice',track)
      const o=app.Garage.options()
      assert.deepEqual([o.series,o.track],[series,track])
      assert.equal(app.cars.length,o.gridSize)
      const kinds=new Set(app.cars.map(c=>c.kind||(c.stock?'stock':'formula')))
      assert.deepEqual(kinds,new Set(series==='chaos'?['formula','stock','chariot','pod','bike','prototype','atv','rally','tuner']:[series]))
    }
  }
})

test('a saved tuner follows the driver between Suzuka, race setup and the Chaos garage',()=>{
  const saved={}
  const {app,click,$,location}=game(saved,'https://example.test/?series=tuner#room=ABCDEF')
  assert.equal(app.me.tunerModel,'supra')
  assert.equal(app.Garage.options().track,'suzuka')
  assert.equal($('tunerRack').children.length,8)
  click('tunerRack','viper')
  assert.equal(app.me.tunerModel,'viper')
  assert.equal(game(saved).app.me.tunerModel,'viper')
  click('series','chaos')
  click('rides',8)
  assert.deepEqual(app.Garage.options().tuners,['viper'])
  $('tunerSelect').onchange({target:{value:'sti'}})
  click('series','tuner')
  assert.equal(app.me.tunerModel,'sti')
  assert.equal(location.hash,'#room=ABCDEF')
  assert.equal(game(saved,'https://example.test/?series=chaos&vehicle=tuner&tuner=evo').app.me.tunerModel,'evo')
  click('series','formula')
  assert.ok($('tunerGarage').hidden)
  assert.ok(!app.Garage.options().tuners)
})

test('each historic car joins a 33-car field without reassigning pit crews or AI profiles',()=>{
  assert.equal(Roster.legends.length,14)
  assert.equal(new Set(Roster.legends.map(c=>c.id)).size,14)
  assert.equal(new Set(Roster.legends.map(c=>c.livery)).size,14)
  assert.equal(new Set(Roster.legends.map(c=>c.name)).size,10)
  for(const spec of Roster.legends){
    assert.equal(Roster.legend(spec.id),spec)
    assert.equal(Roster.legend(spec.livery),spec)
    if(spec.alternateOf)assert.equal(spec.name,Roster.legend(spec.alternateOf).name)
    const args=[[15],33,'sonoma','stock']
    const standard=Roster.grid(...args)
    const field=Roster.grid(...args,0,null,null,[spec.id])
    assert.equal(field.length,33)
    assert.equal(new Set(field.map(c=>c.number)).size,33)
    assert.equal(new Set(field.filter(c=>Roster.legend(c.livery)).map(c=>c.name)).size,10)
    assert.deepEqual(field.map(c=>c.team),standard.map(c=>c.team))
    assert.deepEqual(field.map(c=>c.sourceNumber??c.number),standard.map(c=>c.number))
    assert.equal(field.at(-1).livery,spec.livery)
    assert.equal(field.at(-1).number,spec.number)
    assert.deepEqual(Roster.grid(...args,0,null,null,['unknown']),standard)
    assert.ok(standard.every(c=>c.livery<8))
  }
})

test('historic paint follows Stock into Chaos and leaves other rides and the original seat intact',()=>{
  const prefs={'pf.stock.driverNumber':'90'}
  const {app,click,$,location}=game(prefs,'https://example.test/?series=stock&legend=jarrett#room=ABCDEF')
  assert.equal(app.me.number,'88')
  assert.equal(app.me.name,'Dale Jarrett')
  app.Garage.modal('vehicles')
  assert.equal($('legendRack').children.length,10)
  $('legendAlternate').onclick()
  assert.equal(app.me.livery,Roster.legend('ups').livery)
  assert.equal(prefs['pf.stock.legend'],'ups')
  assert.equal(location.hash,'#room=ABCDEF')
  assert.equal(location.searchParams.has('legend'),false)
  click('series','chaos')
  click('rides',1)
  assert.equal(app.me.number,'88')
  assert.equal(app.me.kind,'stock')
  assert.ok(app.cars.every(c=>c.stock||!Roster.legend(c.livery)))
  click('rides',0)
  assert.equal(app.Garage.options().legends,undefined)
  assert.equal($('legendGarage').hidden,true)
  click('series','stock')
  assert.equal(app.me.livery,Roster.legend('ups').livery)
  $('legendReset').onclick()
  assert.equal(app.me.number,'90')
  assert.ok(app.cars.every(c=>c.livery<8))
  assert.equal(prefs['pf.stock.legend'],'')
})

test('first pick keeps its number when historic, original and alternate paint compete',()=>{
  for(const series of ['stock','chaos']){
    const drivers=series==='stock'?[15,15,0,24]:[1,1,1,1]
    const picks=['jarrett','ups','jarrett','gordon']
    for(const n of [0,4]){
      const field=Roster.grid(drivers,22,'indy',series,n,null,null,picks)
      assert.equal(new Set(field.map(c=>c.number)).size,field.length)
      assert.equal(field.at(-1).number,'88')
      assert.equal(field.at(-4).number,'24')
      assert.deepEqual(field.slice(-4).reverse().map(c=>Roster.legend(c.livery).id),picks)
    }
  }
})
