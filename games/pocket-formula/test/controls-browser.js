'use strict'
// Optional browser integration test. Run with Playwright installed locally.
// Set CHROMIUM_PATH to use a system browser. The production server needs no
// browser dependency. Serve on loopback so assets and touch use real URLs.
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {readFile}=require('node:fs/promises')
const path=require('node:path')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../public')
const errors=[]
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost')
    const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname))
    if(!file.startsWith(root+path.sep))throw Error()
    const data=await readFile(file)
    res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css'})[path.extname(file)]||'application/octet-stream')
    res.end(data)
  }catch{res.writeHead(404).end()}
})
const center=async(page,selector)=>{
  const r=await page.locator(selector).boundingBox()
  assert.ok(r,selector)
  return {x:r.x+r.width/2,y:r.y+r.height/2}
}
async function race(browser,url,touch){
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:720},hasTouch:touch,isMobile:touch})
  page.on('pageerror',e=>errors.push(String(e)))
  page.setDefaultTimeout(5500)
  await page.route('https://**/*',route=>route.abort())
  await page.addInitScript(()=>{
    localStorage.setItem('pf.sound','off')
    window.pad={mapping:'standard',connected:true,id:'Xbox',index:0,axes:[0,0,0,0],buttons:Array(17).fill(0)}
    Object.defineProperty(navigator,'getGamepads',{value:()=>navigator.maxTouchPoints?[]:[window.pad]})
  })
  await page.goto(url)
  await page.locator('#start').click()
  await page.evaluate(()=>{count=-1})
  return page
}
async function touchInput(p){
  const cdp=await p.context().newCDPSession(p)
  return (type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map((pt,id)=>({id,...pt}))})
}
async function touchChecks(browser,base){
  const p=await race(browser,base+'?series=pod',true)
  const fingers=await touchInput(p)
  for(const layout of ['standard','mirror','stack']){
    await p.tap('#actionBtn')
    await p.tap('#actionRing [data-slot="4"]')
    await p.tap('#cp-'+layout)
    await p.tap('#cp-in')
    await p.tap('#cp-done')
    const stick=await center(p,'#left'),gas=await center(p,'#accelerate'),brake=await center(p,'#brake')
    assert.equal(stick.x>gas.x,layout==='mirror')
    assert.equal(gas.y<brake.y,layout==='stack')
    stick.x+=35
    await fingers('touchStart',stick)
    if(layout==='standard'){
      const actions=await center(p,'#actionBtn')
      await fingers('touchStart',stick,actions)
      await fingers('touchEnd',{...actions,id:1})
      const camera=await center(p,'#actionRing [data-slot="0"]')
      await fingers('touchStart',stick,camera)
      await fingers('touchEnd',{...camera,id:1})
      assert.ok(await p.evaluate(()=>cameraMode==='chase'&&!ActionWheel.isOpen&&controls().turn>.3))
    }
    await fingers('touchStart',stick,gas)
    assert.ok(await p.evaluate(()=>controls().throttle===1&&controls().turn>.3))
    await fingers('touchMove',stick,brake)
    assert.ok(await p.evaluate(()=>controls().throttle===-1&&controls().turn>.3))
    await fingers('touchCancel')
    assert.ok(await p.evaluate(()=>!controls().throttle&&!controls().turn))
  }
  assert.equal(await p.evaluate(()=>cameraZoom),.8625)
  await p.reload()
  assert.ok(await p.evaluate(()=>cameraZoom===.8625&&document.documentElement.dataset.layout==='stack'))
  await p.click('#controlsBtn')
  await p.click('#cp-map')
  await p.click('#cp-done')
  await p.click('#start')
  assert.equal(await p.isVisible('#map'),false)
  await p.keyboard.press('i')
  await p.click('#cp-reset')
  await p.click('#cp-done')
  assert.equal(await p.isVisible('#map'),true)
  assert.equal(await p.evaluate(()=>cameraZoom),.75)
  await p.goto(base+'?series=formula&mode=foot')
  await p.tap('#start')
  await p.waitForFunction(()=>!!me.walk)
  await p.tap('#actionBtn')
  await p.tap('#actionRing [data-slot="2"]')
  await p.getByText('Wave flag',{exact:true}).filter({visible:true}).tap()
  await p.waitForFunction(()=>me.walk.flag||me.walk.flagWait)
  await p.tap('#actionBtn')
  await p.tap('#actionRing [data-slot="5"]')
  await p.tap('#getComet')
  await p.waitForFunction(()=>!!me.walk.kart)
  assert.ok(await p.isVisible('#map'))
  await p.setViewportSize({width:844,height:390})
  const start=await center(p,'#actionBtn')
  await fingers('touchStart',start)
  const zoom=await center(p,'#actionRing [data-slot="1"]')
  await fingers('touchMove',zoom)
  await fingers('touchEnd')
  assert.equal(await p.evaluate(()=>cameraZoom),.7875)
  await p.tap('#actionBtn')
  await p.tap('#actionRing [data-slot="2"]')
  await p.tap('#actionRing [data-slot="0"]')
  await p.waitForFunction(()=>!!me.kart.park)
  assert.ok(await p.isVisible('#map'))
  await p.close()
}
async function wideChecks(browser,base){
  const p=await race(browser,base+'?series=formula',true)
  const fingers=await touchInput(p)
  const read=()=>p.evaluate(()=>[controls().turn,controls().throttle])
  const settings=async()=>{
    await p.tap('#actionBtn')
    await p.tap('#actionRing [data-slot="4"]')
  }
  await settings()
  assert.equal(await p.isVisible('#cp-wideTravel'),false)
  await p.tap('#cp-wide')
  assert.equal(await p.inputValue('#cp-wideTravel'),'100')
  await p.tap('#cp-done')
  assert.equal(await p.isVisible('#left'),false)
  assert.equal(await p.isVisible('#accelerate'),false)
  let fullWidth
  for(const {width,height} of [{width:390,height:844},{width:844,height:390}]){
    await p.setViewportSize({width,height})
    const bar=await p.locator('#wideSteer').boundingBox(),lever=await p.locator('#widePower').boundingBox()
    assert.ok(bar&&lever)
    if(width<height){
      fullWidth=bar.width
      assert.ok(bar.width>width*.8&&lever.y+lever.height<=bar.y)
    }else assert.ok(bar.width>width*.44&&bar.x+bar.width<=lever.x)
    const steer=await center(p,'#wideSteer'),power=await center(p,'#widePower')
    await fingers('touchStart',steer)
    await fingers('touchStart',steer,power)
    assert.deepEqual(await read(),[0,0])

    // 39 px is full lock on the standard pad. Check that both thumbs still
    // have real travel and that drifting across the other axis has no effect.
    const part={...power,y:power.y-lever.height*.15}
    await fingers('touchMove',{...steer,x:steer.x+39},part)
    const [turn,gas]=await read()
    assert.ok(turn>.1&&turn<.4&&gas>.1&&gas<.75)
    await fingers('touchMove',{x:steer.x+90,y:steer.y-80},{x:part.x-85,y:part.y})
    const [more,held]=await read()
    assert.ok(more>turn*2&&more<.85)
    assert.equal(held,gas)
    assert.ok((await center(p,'#wideSteer b')).x-steer.x>80)

    const left={...steer,x:bar.x+6},up={...power,y:lever.y+6}
    const right={...steer,x:bar.x+bar.width-6},down={...power,y:lever.y+lever.height-6}
    await fingers('touchMove',left,up)
    assert.deepEqual(await read(),[-1,1])
    await fingers('touchMove',right,down)
    assert.deepEqual(await read(),[1,-1])
    await fingers('touchEnd',{...down,id:1})
    assert.deepEqual(await read(),[1,0])
    await fingers('touchCancel')
    assert.deepEqual(await read(),[0,0])
    assert.ok(Math.abs((await center(p,'#wideSteer b')).x-steer.x)<1)
    assert.ok(Math.abs((await center(p,'#widePower b')).y-power.y)<1)
  }

  await p.setViewportSize({width:390,height:844})
  await settings()
  await p.locator('#cp-wideTravel').press('Home')
  assert.equal(await p.inputValue('#cp-wideTravel'),'60')
  await p.tap('#cp-done')
  await p.reload()
  await p.tap('#start')
  const short=await p.locator('#wideSteer').boundingBox()
  assert.ok(short&&short.width<fullWidth*.7)
  await p.goto(base+'?series=formula&mode=foot')
  await p.tap('#start')
  await p.waitForSelector('#runPad')
  assert.equal(await p.isVisible('#wideSteer'),false)
  assert.equal(await p.isVisible('#widePower'),false)
  await p.tap('#actionBtn')
  await p.tap('#actionRing [data-slot="5"]')
  await p.tap('#getComet')
  await p.waitForSelector('#wideSteer')
  assert.ok(await p.isVisible('#widePower'))
  await settings()
  await p.tap('#cp-standard')
  assert.equal(await p.isVisible('#cp-wideTravel'),false)
  await p.tap('#cp-done')
  assert.ok(await p.isVisible('#left')&&await p.isVisible('#accelerate'))
  assert.equal(await p.isVisible('#wideSteer'),false)

  // A cached stylesheet during rollout must never leave a driver
  // without pedals. Simulate the prior sheet without its wide styles.
  await settings()
  await p.tap('#cp-wide')
  await p.tap('#cp-done')
  await p.route('**/race-controls.css*',async route=>{
    const css=await route.fetch()
    await route.fulfill({response:css,body:(await css.text()).split(':root{--wide-layout')[0]})
  })
  await p.goto(base+'?series=pod')
  await p.tap('#start')
  assert.equal(await p.isVisible('#wideSteer'),false)
  assert.ok(await p.isVisible('#left')&&await p.isVisible('#accelerate'))
  await p.close()
}
async function quickPitChecks(browser,base){
  for(const touch of [true,false]){
    const p=await race(browser,base+'?series=formula&track=spa&mode=race',touch)
    const press=selector=>touch?p.tap(selector):p.click(selector)
    await p.waitForSelector('#pitBtn:enabled')
    assert.equal(await p.evaluate(()=>raceLaps),1)
    if(touch){
      const fingers=await touchInput(p),gas=await center(p,'#accelerate'),pit=await center(p,'#pitBtn')
      await fingers('touchStart',gas)
      await fingers('touchStart',gas,pit)
      await p.waitForTimeout(500)
      await fingers('touchEnd',{...pit,id:1})
      await p.waitForFunction(()=>me.order&&controls().throttle===1)
      await fingers('touchEnd')
    }else await p.keyboard.press('Shift+b')
    assert.ok(await p.evaluate(()=>!Garage.sheet&&me.order?.box===me.compound&&me.order.repair))
    await press('#pitBtn')
    await p.waitForSelector('#pitPlan')
    await press('#changes [data-rubber="hard"]')
    await press('#repairs')
    await press('#requestStop')
    assert.deepEqual(await p.evaluate(()=>me.order),{box:'hard',repair:false})
    await press('#pitBtn')
    await press('#stayOut')
    assert.equal(await p.evaluate(()=>me.order),null)
    if(touch){
      await press('#actionBtn')
      await press('#actionRing button:has-text("Quick pit")')
    }else{
      await p.evaluate(()=>{
        pad.buttons[8]=1;Controller.poll(performance.now())
        pad.axes[2]=1;pad.axes[3]=1;Controller.poll(performance.now())
        pad.buttons[8]=0;Controller.poll(performance.now())
      })
    }
    assert.ok(await p.evaluate(()=>!Garage.sheet&&me.order?.box===me.compound&&me.order.repair))
    await p.close()
  }
}
async function desktopChecks(browser,base){
  const p=await race(browser,base+'?series=bike',false)
  await p.keyboard.down('Tab')
  const aim=await center(p,'#actionRing [data-slot="1"]')
  await p.mouse.move(aim.x,aim.y)
  await p.keyboard.up('Tab')
  assert.equal(await p.evaluate(()=>cameraZoom),.7875)
  await p.keyboard.press('Minus')
  assert.equal(await p.evaluate(()=>cameraZoom),.75)
  await p.keyboard.down('Tab')
  await p.mouse.move(640,360)
  await p.mouse.wheel(0,90)
  await p.waitForFunction(()=>document.querySelector('#actionRing .aimed'))
  await p.keyboard.up('Tab')
  assert.equal(await p.evaluate(()=>cameraMode),'chase')
  const button=async(i,n)=>p.evaluate(([i,n])=>{pad.buttons[i]=n;Controller.poll(performance.now())},[i,n])
  await button(7,.65)
  await button(8,1)
  await p.evaluate(()=>{pad.axes[2]=-1;pad.axes[3]=-1;Controller.poll(performance.now())})
  assert.ok(await p.evaluate(()=>controls().throttle>.5&&Controller.look.x===0))
  await button(8,0)
  assert.equal(await p.evaluate(()=>cameraZoom),.7125)
  await p.evaluate(()=>{pad.axes.fill(0)})
  await button(7,0)
  await p.keyboard.press('Backspace')
  assert.equal(await p.evaluate(()=>cameraZoom),.75)
  await p.keyboard.press('i')
  const elapsed=await p.evaluate(()=>clock)
  await button(7,1)
  assert.equal(await p.evaluate(()=>controls().throttle),0)
  await button(7,0)
  assert.equal(await p.evaluate(()=>clock),elapsed)
  await button(1,1)
  await button(1,0)
  assert.equal(await p.isVisible('#cockpit'),false)
  await p.close()
}
async function handbrakeChecks(browser,base){
  const p=await race(browser,base+'?series=rally&track=forest&transmission=clutch',true)
  const fingers=await touchInput(p)
  const read=()=>p.evaluate(()=>{const c=controls();return [c.turn>.25,c.throttle>.5,c.handbrake,c.clutch]})
  for(const [layout,width,height] of [['standard',390,844],['mirror',320,568],['stack',844,390],['wide',740,360]]){
    await p.setViewportSize({width,height})
    await p.keyboard.press('i')
    await p.tap('#cp-'+layout)
    await p.tap('#cp-done')
    const wide=layout==='wide'
    const hand=await center(p,'#handbrake'),clutch=await center(p,'#clutchKey')
    const left=await center(p,wide?'#wideSteer':'#left'),gas=await center(p,wide?'#widePower':'#accelerate')
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y).closest('button')?.id,hand),'handbrake')
    left.x+=wide?85:49
    if(wide)gas.y-=48
    await fingers('touchStart',left,gas)
    assert.deepEqual(await read(),[true,true,false,false])
    if(!wide){
      await fingers('touchMove',left,hand)
      assert.deepEqual(await read(),[true,false,true,false])
      await p.waitForFunction(()=>me.handbrake&&$('handbrake').getAttribute('aria-pressed')==='true')
      await fingers('touchMove',left,gas)
      assert.deepEqual(await read(),[true,true,false,false])
    }
    await fingers('touchStart',left,gas,hand,clutch)
    assert.deepEqual(await read(),[true,true,true,true])
    await fingers('touchCancel')
    assert.deepEqual(await read(),[false,false,false,false])
  }
  await p.goto(base+'?series=atv&track=mesa')
  await p.tap('#start')
  assert.equal(await p.isVisible('#handbrake'),false)
  await p.close()
  const desktop=await race(browser,base+'?series=prototype&transmission=sequential',false)
  await desktop.keyboard.down('Space')
  await desktop.waitForFunction(()=>me.handbrake&&$('handbrake').getAttribute('aria-pressed')==='true')
  await desktop.keyboard.up('Space')
  await desktop.waitForFunction(()=>!me.handbrake)
  await desktop.evaluate(()=>window.pad.buttons[0]=1)
  await desktop.waitForFunction(()=>me.handbrake&&$('handbrakeKey').textContent==='A')
  await desktop.evaluate(()=>window.pad.buttons[0]=0)
  await desktop.waitForFunction(()=>!me.handbrake)
  const button=await center(desktop,'#handbrake')
  await desktop.mouse.move(button.x,button.y)
  await desktop.mouse.down()
  await desktop.waitForFunction(()=>me.handbrake)
  await desktop.mouse.up()
  await desktop.waitForFunction(()=>!me.handbrake)
  await desktop.close()
}
async function manualPadChecks(browser,base){
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.on('pageerror',e=>errors.push(String(e)))
  page.setDefaultTimeout(8000)
  await page.route('https://**/*',r=>r.abort())
  await page.addInitScript(()=>{
    localStorage.setItem('pf.sound','off')
    window.pad={mapping:'standard',connected:true,id:'Xbox Wireless Controller',index:0,axes:[0,0,0,0],buttons:Array(17).fill(0)}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[window.pad]})
  })
  await page.goto(base+'?series=chaos')
  const buttons=(...keys)=>page.evaluate(keys=>{
    pad.buttons.fill(0)
    for(const key of keys)pad.buttons[key]=1
    Controller.poll(performance.now())
  },keys)
  const tap=async key=>{await buttons(key);await buttons()}
  const bind=async(name,key)=>{
    await page.click('[data-bind='+name+']')
    await tap(key)
  }
  await page.waitForFunction(()=>$('controllerBtn').classList.contains('connected'))
  for(const id of ['#machine','[data-ride="0"]','#vehiclesDone','#configure','[data-transmission=clutch]','#apply','#start'])await page.click(id)
  await page.evaluate(()=>{count=-1})
  await buttons(7,4,1)
  await page.waitForFunction(()=>me.trans?.gear===2&&me.trans.clutch)
  assert.deepEqual(await page.evaluate(()=>[me.kind,me.engineOff,me.trans.seq,controls().throttle,$('shiftHints').textContent]),
    ['formula',false,1,1,'X −   B +   LB clutch'])
  await buttons()
  await tap(9)
  await page.click('#optionsBtn')
  await page.click('#controllerBtn')
  assert.equal(await page.inputValue('#padContext'),'manual')
  assert.ok(await page.evaluate(()=>$('padDone').getBoundingClientRect().bottom<=$('controllerSetup').getBoundingClientRect().bottom))
  await bind('up',5)
  assert.match(await page.innerText('#padMessage'),/Shift up → RB.*Camera → B/)
  await bind('clutch',15)
  await bind('gear',0)
  await page.selectOption('#padContext','foot')
  await bind('jump',1)
  await page.reload()
  await page.click('#start')
  await page.evaluate(()=>{count=-1})
  await buttons(7,15,5)
  await page.waitForFunction(()=>me.trans?.gear===2&&me.trans.clutch)
  assert.deepEqual(await page.evaluate(()=>[me.engineOff,me.trans.seq,$('shiftHints').textContent,Controller.key('jump','foot'),Controller.key('gear')]),
    [false,1,'X −   RB +   D-pad → clutch','B','A'])
  await buttons()
  await tap(1)
  assert.equal(await page.evaluate(()=>me.engineOff),false)
  await buttons(0)
  assert.ok(await page.evaluate(()=>ActionWheel.isOpen&&!controls().handbrake))
  await buttons()
  await tap(13)
  assert.equal(await page.evaluate(()=>me.engineOff),true)
  await page.close()
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port+'/'
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu']})
  try{
    await manualPadChecks(browser,base)
    await handbrakeChecks(browser,base)
    await quickPitChecks(browser,base)
    await touchChecks(browser,base)
    await wideChecks(browser,base)
    await desktopChecks(browser,base)
    await require('./navigation-browser.js')(browser,base,errors)
    await require('./stages-browser.js')(browser,base,errors)
    await require('./bike-hud-browser.js')(browser,base,errors)
    await require('./driving-browser.js')(browser,base,errors)
    await require('./wide-arena-browser.js')(browser,base,errors,touchInput,center)
    assert.deepEqual(errors,[])
    console.log('Touch, keyboard, mouse and gamepad controls passed.')
  }finally{await browser.close()}
}
main().catch(e=>{console.error(errors,e);process.exitCode=1}).finally(()=>server.close())
