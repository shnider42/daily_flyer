'use strict'
// Shared simulation tests drive the full roads. Here we skip ahead to put
// the browser on each timing line, then let its regular frame loop cross.
const assert=require('node:assert/strict')

module.exports=async function stages(browser,base,errors){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>errors.push(String(e)))
  await page.route('https://**/*',r=>r.abort())
  await page.addInitScript(()=>localStorage.setItem('pf.sound','off'))
  await page.goto(base+'?series=rally&track=forest')
  await page.tap('#machine')
  assert.equal(await page.locator('[data-stage]:visible').count(),3)
  await page.tap('[data-stage="spruce"]')
  await page.tap('#chooseSetup')
  assert.equal(await page.locator('#lengths').isVisible(),false)
  await page.tap('[data-pace="notes"]')
  await page.tap('#apply')
  await page.tap('#start')
  await page.waitForFunction(()=>state==='run'&&stageRace&&!timed)
  await page.evaluate(()=>{count=-1;clock=20;Object.assign(me,{s:850,v:20})})
  await page.waitForFunction(()=>$('paceCall').textContent==='jump')
  assert.equal(await page.locator('#pitBtn').isVisible(),false)
  assert.equal(await page.locator('#stageSplit').isVisible(),true)
  async function finish(seconds){
    for(let n=1;n<=3;n++){
      await page.evaluate(([n,seconds])=>{
        clock=n*seconds;count=-1
        Object.assign(me,{s:L*n/3-.02,t:0,v:25,yaw:0})
      },[n,seconds])
      await page.waitForFunction(n=>me.stageSplits.length===n,n)
    }
    await page.waitForFunction(()=>state==='done')
    assert.equal(await page.locator('#stageTimes strong').count(),3)
    return page.evaluate(()=>JSON.parse(localStorage.getItem('pf.stage.v1.spruce')))
  }
  const pb=await finish(48)
  assert.deepEqual(pb,await page.evaluate(()=>me.stageSplits))
  await page.tap('#start')
  assert.equal(await page.evaluate(()=>me.stageSplits.length),0)
  assert.deepEqual(await finish(54),pb)
  await page.tap('#back')
  await page.tap('[data-series="formula"]')
  assert.equal(await page.evaluate(()=>stageRace),false)
  await page.tap('#venue')
  assert.equal(await page.locator('[data-stage]:visible').count(),0)
  await page.goto(base+'?series=rally&track=arroyo&mode=trial')
  assert.deepEqual(await page.evaluate(()=>[circuit,Timing.mode,stageRace]),['arroyo','race',true])
  await page.close()
}
