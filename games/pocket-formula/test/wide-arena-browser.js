'use strict'
// Called by controls-browser.js. Observe the input the arena actually
// consumes, including a transition to the on-foot controls during a drag.
const assert=require('node:assert/strict')
module.exports=async function arenaChecks(browser,base,errors,touchInput,center){
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  p.on('pageerror',e=>errors.push(String(e)))
  p.setDefaultTimeout(9000)
  await p.addInitScript(()=>localStorage.setItem('dfe.chariot.v1.setup','{"muted":true}'))
  await p.goto(base+'chariot.html')
  await p.tap('#extras [data-controls]')
  await p.tap('#cp-wide')
  await p.tap('#cp-done')
  await p.evaluate(()=>{
    const step=CircusRace.step
    CircusRace.step=(state,input,...args)=>{
      window.sample={...input}
      if(input.bash)window.lastBash=input.bash
      return step(state,input,...args)
    }
  })
  await p.tap('#start')
  assert.equal(await p.isVisible('#steering'),false)
  assert.equal(await p.isVisible('[data-hold=push]'),false)
  const rail=await p.locator('#wideSteer').boundingBox()
  const lever=await p.locator('#widePower').boundingBox()
  assert.ok(rail.width>340&&lever.y+lever.height<rail.y)
  const fingers=await touchInput(p)
  const steer=await center(p,'#wideSteer'),power=await center(p,'#widePower')
  const turn={...steer,x:steer.x+68},surge={...power,y:power.y-29},brake={...power,y:power.y+32}
  await fingers('touchStart',steer)
  await fingers('touchStart',steer,power)
  await fingers('touchMove',turn,surge)
  await p.waitForFunction(()=>window.sample&&sample.steer>.3&&sample.steer<.6&&sample.push>.2&&sample.push<.7&&sample.brake===0)
  await fingers('touchMove',turn,brake)
  await p.waitForFunction(()=>sample.push===0&&sample.brake>.2&&sample.brake<.8)
  const bash=await center(p,'[data-hold=bashL]')
  await fingers('touchStart',turn,brake,bash)
  await p.waitForFunction(()=>window.lastBash===-1)
  await fingers('touchEnd',{...bash,id:2})
  await p.setViewportSize({width:844,height:390})
  await p.waitForFunction(()=>sample.push===0&&sample.brake===0&&sample.steer===0)
  await fingers('touchCancel')
  const side=await p.locator('#wideSteer').boundingBox()
  assert.ok(side.width>410&&side.x+side.width<(await p.locator('#widePower').boundingBox()).x)
  const reins=await center(p,'#widePower'),slow={...reins,y:reins.y+56}
  await fingers('touchStart',slow)
  await p.waitForFunction(()=>sample.brake>.7)
  const exit=await center(p,'#mount')
  await fingers('touchStart',slow,exit)
  await fingers('touchEnd',{...exit,id:1})
  await p.waitForSelector('#stick')
  await p.waitForFunction(()=>sample.push===0&&sample.brake===0&&sample.steer===0)
  assert.equal(await p.isVisible('#wideSteer'),false)
  assert.equal(await p.isVisible('#widePower'),false)
  await fingers('touchCancel')
  await p.close()
}
