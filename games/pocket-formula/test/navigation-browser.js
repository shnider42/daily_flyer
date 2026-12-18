'use strict'
// Called by controls-browser.js. These are private menu interactions. They
// must never feed a simulated driver or change a live race's options.
const assert=require('node:assert/strict')
module.exports=async function menus(browser,base,errors){
  for(const touch of [false,true]){
    const page=await browser.newPage({
      viewport:touch?{width:390,height:844}:{width:1280,height:720},
      isMobile:touch,hasTouch:touch
    })
    page.setDefaultTimeout(7000)
    page.on('pageerror',e=>errors.push(String(e)))
    await page.route('https://**/*',route=>route.abort())
    await page.addInitScript(()=>localStorage.setItem('pf.sound','off'))
    const click=id=>touch?page.tap(id):page.click(id)
    const sheet=async id=>assert.equal(await page.evaluate(()=>Garage.sheet),id)
    await page.goto(base+'?series=formula&track=spa')
    for(const size of touch?[[320,568],[844,390],[390,844]]:[[2560,1440],[1280,720]]){
      await page.setViewportSize({width:size[0],height:size[1]})
      await page.waitForFunction(([w,h])=>W===w&&H===h,size)
      assert.deepEqual(await page.evaluate(()=>{
        const ids=['series','raceDesk','configure','venue','start','onlineBtn','controlsBtn','recordsBtn','optionsBtn']
        return ids.filter(id=>{
          const el=$(id),r=el.getBoundingClientRect()
          return !r.width||!r.height||r.x<0||r.y<0||r.right>innerWidth+1||r.bottom>innerHeight+1||
            el.scrollWidth>el.clientWidth+1||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })
      }),[],'Race controls within '+size.join('×'))
    }
    if(!touch){
      await page.focus('[data-series="formula"]')
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.series),'stock')
    }
    await click('#venue')
    assert.equal(await page.locator('#trackChoice button:visible').count(),14)
    await click('[data-track="monaco"]')
    await click('#chooseSetup')
    await click('[data-grid="12"]')
    await click('[data-laps="3"]')
    await click('[data-level="hardcore"]')
    await click('#rivals');await sheet('styles')
    await click('#toSetup');await sheet('garage')
    assert.ok(await page.isVisible('#levels'))
    await click('#apply')
    assert.equal(await page.innerText('#configBrief'),'3 laps · 12 cars')
    assert.equal(await page.innerText('#trackName'),'Monaco')
    await click('#raceDesk')
    await click('[data-format="trial"]')
    await sheet('')
    assert.equal(await page.isVisible('#onlineBtn'),false)
    assert.ok(await page.isVisible('#ghostControls'))
    await click('#raceDesk')
    await click('#desk-competitive')
    await click('#desk-endurance')
    assert.equal(await page.isVisible('#onlineBtn'),true)
    await click('#configure')
    assert.equal(await page.isVisible('#levels'),false)
    await click('#apply')
    await click('#onlineBtn');await sheet('lobby')
    await click('#leaveRoom');await sheet('')
    await click('[data-series="pod"]')
    await click('#machine')
    await click('[data-model="dart"]')
    await click('#vehiclesDone')
    assert.equal(await page.innerText('#machineName'),'Dart')
    await click('[data-series="chaos"]')
    await click('#machine')
    await click('[data-ride="4"]')
    assert.equal(await page.isVisible('#podRack'),false)
    await click('#vehiclesDone')
    await click('#raceDesk')
    await click('[data-format="foot"]')
    await click('#start')
    await page.evaluate(()=>{count=-1;RaceDesk.trackside()})
    await sheet('meetingSheet')
    assert.equal(await page.isVisible('#formats'),false)
    await click('#meetingDone')
    await click('#pause')
    const snapshot=()=>page.evaluate(()=>[raceRules,raceEvent,raceLaps,circuit,clock])
    const before=await snapshot()
    await click('#optionsBtn')
    await click('#angle')
    await click('#mixBtn');await sheet('soundMix')
    await click('#mixDone');await sheet('options')
    if(touch){
      await click('#tune')
      await click('#saveSteer')
    }else{
      await click('#controllerBtn');await sheet('controllerSetup')
      await page.keyboard.press('Escape')
    }
    await sheet('options')
    await click('#optionsDone');await sheet('')
    assert.deepEqual(await snapshot(),before)
    await click('#start')
    assert.equal(await page.evaluate(()=>state),'run')
    await page.close()
  }
}
