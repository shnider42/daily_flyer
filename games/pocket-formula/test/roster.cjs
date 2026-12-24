'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const R=runInNewContext(readFileSync(require.resolve('../public/roster.js'),'utf8')+'\nRoster')
test('opening grid has 11 teams, two per team, correct unique numbers and default custom seat',()=>{
  const real=R.grid([2])
  assert.equal(real.length,22)
  assert.equal(new Set(real.map(c=>c.team)).size,11)
  for(const c of real)assert.equal(real.filter(r=>r.team===c.team).length,2)
  assert.deepEqual(Array.from(real,c=>Number(c.number)).sort((a,b)=>a-b),[1,3,5,6,10,11,12,14,16,18,23,27,30,31,41,43,44,55,63,77,81,87])
  assert.deepEqual(R.grid([null,null]),R.grid())
  assert.equal(R.grid().at(-1).number,'42')
  assert.equal(R.grid([2,null]).at(-2).number,'42')
  assert.equal(R.grid([0,0]).at(-2).number,'44')
})
test('all seat pairs give full, unique grids with stable slot assignment',()=>{
  for(const n of [6,12,22])for(const a of [null,...R.entries.keys()])for(const b of [null,...R.entries.keys()]){
    const grid=R.grid([a,b],n)
    assert.equal(grid.length,n)
    assert.equal(new Set(grid.map(c=>c.name)).size,n)
    assert.equal(new Set(grid.map(c=>c.number)).size,n)
    assert.equal(grid.at(-1),R.entries[a]||R.home)
    if(b!==null&&b!==a)assert.equal(grid.at(-2),R.entries[b])
  }
  for(const size of [0,NaN,undefined,2,23,'6'])assert.equal(R.grid([],size).length,22)
})
test('stored driver follows team and number changes, or falls back to the custom car',()=>{
  assert.equal(R.entries[R.saved('','1')].name,'Carlos Sainz')
  assert.equal(R.entries[R.saved('','2')].name,'Lewis Hamilton')
  assert.equal(R.entries[R.saved('','4')].number,'1')
  assert.equal(R.saved('','16'),null)
  assert.equal(R.saved('dfe','4'),null)
  assert.equal(R.saved('6','4'),7)
})

test('all AI styles are unique, tied to the driver and independent of seat or field size',()=>{
  assert.equal(new Set(R.entries.map(c=>R.styles[c.number].note)).size,22)
  const scores=R.entries.map(c=>{
    const {attack,brake,apex,care,defend}=R.styles[c.number]
    const values=[attack,brake,apex,care,defend]
    assert.ok(values.every(n=>n>=0&&n<=1))
    return values.join()
  })
  assert.equal(new Set(scores).size,22)
  for(const count of [6,12,22])for(const grid of [R.grid([],count),R.grid([0,4],count)]){
    for(const c of grid)if(c!==R.home)assert.ok(R.styles[c.number])
  }
})

test('Total Chaos uses nine selectable machines and stable unique numbers for every seat combination',()=>{
  const types=['formula','stock','chariot','pod','bike','prototype','atv','rally','tuner']
  assert.deepEqual(Array.from(R.chaosEntries,c=>c.kind),types)
  assert.equal(R.grid([],undefined,'indy','chaos').length,12)
  for(const id of [-1,9,'1',null,undefined,1.5])assert.equal(R.valid(id,'indy','chaos'),false)
  for(const size of [6,12,22])for(let mask=0;mask<types.length**4;mask++){
    const picks=Array.from({length:4},(_,i)=>Math.floor(mask/types.length**i)%types.length)
    const all=R.grid(picks,size,'talladega','chaos')
    assert.equal(all.length,size)
    assert.equal(new Set(all.map(c=>c.number)).size,size)
    assert.deepEqual(all.slice(-4),R.grid(picks,size,'indy','chaos',4))
    for(const [slot,choice] of picks.entries()){
      assert.equal(all.at(-1-slot).kind,types[choice])
      assert.equal(all.at(-1-slot).number,R.grid(picks.slice(0,slot+1),size,'indy','chaos').at(-1-slot).number)
    }
    const ai=all.slice(0,-4)
    assert.equal(new Set(ai.map(c=>c.kind)).size,Math.min(types.length,size-4))
    assert.equal(new Set(all.map(c=>c.kind)).size,Math.min(types.length,new Set(picks).size+ai.length))
    for(const c of ai)assert.ok((c.stock?R.stockStyles:R.styles)[c.sourceNumber])
    for(const c of all){
      assert.equal(c.stock,c.kind==='stock')
      if(c.kind==='chariot')assert.ok(c.teamIndex>=0&&c.teamIndex<8)
    }
  }
})

test('mixed chariots use their arena stable colors and names, in the browser and on the server',()=>{
  const server=require('../public/roster.js')
  const CircusRace=require('../public/chariot/race.js')
  const browser=runInNewContext(readFileSync(require.resolve('../public/roster.js'),'utf8')+'\nRoster',{CircusRace})
  for(const r of [browser,server]){
    const field=r.grid([2,2,2,2],22,'spa','chaos')
    for(const c of field.filter(c=>c.kind==='chariot')){
      const profile=CircusRace.teams[c.teamIndex]
      assert.equal(c.team,profile.name)
      assert.equal(c.color,profile.color)
    }
  }
})
