'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const Roster=require('../public/roster.js')
const read=name=>readFileSync(join(__dirname,'../public',name),'utf8')
const index=read('index.html')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race','garage','game'].map(name=>read(name+'.js')).join('\n;\n')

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
  const groups={series:'series',level:'levels',track:'trackChoice',laps:'lengths',grid:'gridSizes',mode:'steerModes'}
  for(const [,attr,value] of index.matchAll(/<button data-(\w+)="([^"]+)"/g)){
    const b=element(value)
    b.dataset[attr]=value
    $(groups[attr]).add(b)
    buttons.push(b)
  }
  const env={
    $,location,URL,URLSearchParams,history:{replaceState(a,b,path){location.href=new URL(path,url).href}},
    document:{createElement:element,querySelector:$,querySelectorAll:s=>buttons.filter(b=>Object.hasOwn(b.dataset,s.slice(6,-1)))},
    window:{addEventListener:noop},navigator:{maxTouchPoints:2},Option:class {constructor(name,value){this.text=name;this.value=value}},
    localStorage:{getItem:k=>prefs[k],setItem:(k,v)=>prefs[k]=v},
    RaceAudio:{setSpotter:on=>{enabled=on},silence:noop,unlock:noop},Online:{stop:noop,init:noop},
    onkeydown:null,onkeyup:null,onblur:null,requestAnimationFrame:noop,installRaceViewport:noop,
    dirty:false,samples:0,frameSum:0,carReport:noop
  }
  const create=new Function(...Object.keys(env),source+'\n;return {Garage,get cars(){return cars},get me(){return me},showMenu}')
  const app=create(...Object.values(env))
  function click(group,val){$(group).children.find(c=>Object.values(c.dataset).includes(String(val))).onclick()}
  return {$,location,app,click,voice:()=>enabled}
}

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
  assert.equal(app.Garage.options().track,'laguna')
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

test('selecting a different circuit switches the series and restores the saved Formula grid',()=>{
  const prefs={'pf.track':'indy','pf.grid':'6'}
  const {app,click,$}=game(prefs)
  $('venue').onclick()
  click('trackChoice','talladega')
  assert.equal(app.cars.length,33)
  assert.equal($('series').children[1]['aria-pressed'],'true')
  assert.equal(prefs['pf.grid'],'6')
  const reload=game(prefs)
  assert.equal(reload.app.cars.length,33)
  reload.click('series','formula')
  assert.equal(reload.app.Garage.options().track,'indy')
  click('trackChoice','spa')
  assert.equal(app.cars.length,6)
  assert.ok(!$('gridSizes').hidden&&$('spotterVoice').hidden)
  assert.equal($('series').children[0]['aria-pressed'],'true')
})
