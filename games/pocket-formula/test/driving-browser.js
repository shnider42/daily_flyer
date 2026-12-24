'use strict'
// Visual controls only. No simulation, AI, scoring or network rules change.
const assert=require('node:assert/strict')

module.exports=async function drivingChecks(browser,base,errors){
  const p=await browser.newPage()
  p.on('pageerror',e=>errors.push(String(e)))
  p.setDefaultTimeout(8500)
  await p.route('https://**/*',r=>r.abort())
  await p.addInitScript(()=>{
    localStorage.setItem('pf.sound','off')
    localStorage.setItem('pf.laps','3')
  })
  async function start(series,mode='race'){
    await p.setViewportSize({width:1280,height:720})
    await p.goto(base+'?track=spa&series='+series+'&mode='+mode)
    await p.click('#start')
    await p.evaluate(()=>{count=-1})
    await p.waitForSelector(mode==='foot'?'#enterCar':'#profile')
  }
  async function instruments(ids){
    for(const [width,height] of [[2560,1440],[1280,720],[800,480],[640,360],[375,812]]){
      await p.setViewportSize({width,height})
      await p.waitForFunction(([w,h])=>W===w&&H===h,[width,height])
      const issues=await p.evaluate(names=>{
        const boxes=[],issues=[]
        for(const name of names){
          const el=document.getElementById(name),r=el.getBoundingClientRect()
          if(!r.width||!r.height||getComputedStyle(el).visibility==='hidden')issues.push('Missing '+name)
          if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)issues.push('Clipped '+name)
          for(const [id,b] of boxes){
            if(b.left<r.right&&b.top<r.bottom&&b.right>r.left&&b.bottom>r.top)issues.push(name+' overlaps '+id)
          }
          boxes.push([name,r])
        }
        return issues
      },ids)
      assert.deepEqual(issues,[],width+' × '+height+' '+issues.join(', '))
    }
    await p.setViewportSize({width:1280,height:720})
  }
  const shared=['cycleCam','pause','actionBtn','map']
  const driving=[...shared,'timing','speed','engine','profile']
  await start('formula')
  await instruments([...driving,'pitBtn','handbrake'])
  await p.click('#pitBtn')
  await p.waitForSelector('#pitPlan')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#pitPlan',{state:'hidden'})
  await p.keyboard.press('Tab')
  await p.waitForSelector('#actionRing')
  const camera=await p.evaluate(()=>cameraMode)
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('Enter')
  assert.notEqual(await p.evaluate(()=>cameraMode),camera)
  await p.keyboard.press('Tab')
  await p.keyboard.press('KeyC')
  assert.equal(await p.isVisible('#actionWheel'),false)
  // A binding used to open the wheel must not also select, back out, or
  // step through actions as it repeats. Release still commits stick aim.
  for(const opener of [0,1,9,12,13,14,15]){
    const result=await p.evaluate(button=>{
      const pad=(pressed,held,now,y=0)=>ActionWheel.pad(pressed,held,button,{x:0,y},now)
      const before=cameraMode
      pad([button],[button],1000)
      pad([],[button],1600)
      const idle=ActionWheel.isOpen&&!document.querySelector('#actionRing .aimed')
      pad([],[button],1700,-1)
      pad([],[],1800)
      return idle&&!ActionWheel.isOpen&&cameraMode!==before
    },opener)
    assert.ok(result,'wheel opener '+opener)
  }
  await start('tuner')
  await p.evaluate(()=>{cameraMode='onboard';cameraLabel()})
  await p.waitForSelector('#hud.mounted')
  await instruments([...driving,'pitBtn','handbrake'])
  await start('chaos')
  await p.evaluate(()=>{cameraMode='onboard';cameraLabel()})
  await p.waitForSelector('#hud.mounted')
  await instruments([...driving,'status','leaveCar','nextWeapon','useWeapon'])
  await start('chaos','foot')
  await instruments([...shared,'openGear','dashFoot','enterCar','footStatus','nextWeapon','useWeapon'])
  // In the second-level menu, fresh presses go back to fixed navigation.
  assert.ok(await p.evaluate(()=>{
    const pad=(pressed,held,x=0)=>ActionWheel.pad(pressed,held,1,{x,y:0},performance.now())
    pad([1],[1],1)
    pad([],[])
    const submenu=ActionWheel.isOpen&&$('actionRing').textContent.includes('Wave flag')
    pad([1],[1])
    const back=ActionWheel.isOpen&&$('actionRing').textContent.includes('Activities')
    pad([],[])
    pad([1],[1])
    return submenu&&back&&!ActionWheel.isOpen
  }))
  assert.equal(await p.isVisible('#engine'),false)
  assert.equal(await p.isVisible('#guitar'),false)
  await p.click('#actionBtn')
  await p.click('#actionRing [data-slot="2"]')
  await p.waitForSelector('#actionRing button:has-text("helmet")')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#actionRing button:has-text("Activities")')
  await p.keyboard.press('Escape')
  assert.equal(await p.isVisible('#actionWheel'),false)
  await p.click('#openGear')
  await p.waitForSelector('#guitar')
  await p.waitForSelector('#dragDriver')
  await p.setViewportSize({width:640,height:360})
  await p.hover('#sprayFire')
  await p.mouse.wheel(0,280)
  await p.waitForFunction(()=>$('footButtons').scrollTop>0)
  assert.equal(await p.evaluate(()=>Cockpit.prefs.zoom),100)
  await p.keyboard.press('Escape')
  await p.waitForSelector('#enterCar')
  assert.equal(await p.isVisible('#guitar'),false)
  assert.equal(await p.evaluate(()=>state),'run')
  await p.close()
}
