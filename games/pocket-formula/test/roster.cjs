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
