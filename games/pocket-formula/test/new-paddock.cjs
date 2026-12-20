'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=file=>readFileSync(join(__dirname,'../public',file),'utf8')

test('travel posters and course outlines draw independently of the active simulation',()=>{
  const circuits=['isleman','mugello','lemans','canyon','foundry','endurance','mesa','forest']
  const stages=['spruce','arroyo','fjord'],names=[...circuits,...stages]
  const palettes=new Set(),outlines=new Map()
  const marks=new Map()
  let depth=0,ink=[]
  function check(...points){for(const n of points)assert.ok(Number.isFinite(n))}
  const g={
    createLinearGradient(){return {addColorStop(t,color){ink.push(color)}}},
    save(){depth++},restore(){depth--},
    beginPath(){},closePath(){},fill(){},stroke(){},lineTo:check,moveTo:check,
    translate:check,rotate:check,scale:check,arc:check,ellipse:check,fillRect:check
  }
  const canvas={getContext:()=>g}
  function group(key,tracks){
    const buttons=tracks.map(track=>({
      dataset:{[key]:track},querySelector:()=>({getContext:()=>({
        clearRect(){marks.set(track,[])},
        stroke(path){outlines.set(track,path.points)},
        beginPath(){},fill(){},
        arc(x,y){if(!marks.get(track).length)marks.get(track).push([x,y])},
        fillRect(x,y,w,h){
          if(marks.get(track).length===1)marks.get(track).push([x+Math.floor(w/2),y+Math.floor(h/2)])
        }
      })})
    }))
    return {querySelectorAll:()=>buttons}
  }
  const elements={landscape:canvas,trackChoice:group('track',circuits),stageChoices:group('stage',stages)}
  const $=id=>elements[id]
  // The course selector must work before any of the long racing lines
  // have been sampled. There is intentionally no track.js in this harness.
  const show=new Function('g','$','Path2D',read('landmarks.js')+'\n;\n'+read('paddock.js')+`
    const me={kind:'pod'}
    return Paddock.show
  `)(g,$,class {constructor(path){this.points=path}})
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
  for(const [track,path] of outlines){
    assert.equal(path.endsWith('Z'),circuits.includes(track))
    const pairs=path.slice(1).replace(/Z$/,'').split(' ').map(pair=>pair.split(',').map(Number))
    if(stages.includes(track))assert.deepEqual(marks.get(track),[pairs[0],pairs.at(-1)])
    for(const [x,y] of pairs)assert.ok(x>=5&&x<=127&&y>=5&&y<=85,'allow room for the 9px outline')
  }
})
