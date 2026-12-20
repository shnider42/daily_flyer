'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=file=>readFileSync(join(__dirname,'../public',file),'utf8')

test('travel posters and course outlines draw independently of the active simulation',()=>{
  const names=['isleman','mugello','lemans','canyon','foundry','endurance','mesa','forest']
  const palettes=new Set(),outlines=new Map()
  let depth=0,ink=[]
  function check(...points){for(const n of points)assert.ok(Number.isFinite(n))}
  const g={
    createLinearGradient(){return {addColorStop(t,color){ink.push(color)}}},
    save(){depth++},restore(){depth--},
    beginPath(){},closePath(){},fill(){},stroke(){},lineTo:check,moveTo:check,
    translate:check,rotate:check,scale:check,arc:check,ellipse:check,fillRect:check
  }
  const canvas={getContext:()=>g}
  const buttons=names.map(track=>({
    dataset:{track},querySelector:()=>({getContext:()=>({
      clearRect:check,stroke(path){outlines.set(track,path.points)}
    })})
  }))
  const $=id=>id==='landscape'?canvas:{querySelectorAll:()=>buttons}
  // The course selector must work before any of the long racing lines
  // have been sampled. There is intentionally no track.js in this harness.
  const show=new Function('g','$','Path2D',read('landmarks.js')+'\n;\n'+read('paddock.js')+`
    const me={kind:'pod'}
    return Paddock.show
  `)(g,$,class {constructor(path){this.points=path.slice(1,-1)}})
  for(const track of names){
    ink=[]
    show(track)
    assert.equal(depth,0)
    assert.ok(ink.length>1)
    palettes.add(ink.join(','))
    ink=[]
    show(track)
    assert.equal(ink.length,0,'reuse the selected poster')
  }
  assert.equal(palettes.size,names.length)
  assert.equal(new Set(outlines.values()).size,names.length)
  for(const path of outlines.values())for(const pair of path.split(' ')){
    const [x,y]=pair.split(',').map(Number)
    assert.ok(x>=5&&x<=127&&y>=5&&y<=85,'allow room for the 9px outline')
  }
})
