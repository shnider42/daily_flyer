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
async function check(browser,base,width,height){
  const mobile=width<1000
  const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile})
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>errors.push(String(e)))
  await page.route('https://**/*',r=>r.abort())
  await page.addInitScript(()=>localStorage.setItem('pf.sound','off'))
  const tap=s=>mobile?page.tap(s):page.click(s)
  const load=async params=>{
    await page.goto(base+'/?'+params)
    await page.waitForFunction(()=>!!$('raceDesk').onclick)
    assert.deepEqual(errors,[])
  }
  // A direct link must work even with a different mode saved locally.
  await load('series=bike&rules=competitive')
  await tap('#start')
  assert.deepEqual(await page.evaluate(()=>[raceRules,raceActivities]),['competitive',false])
  await load('series=formula&event=championship&track=spa')
  for(const [i,track] of ['spa','mugello','suzuka'].entries()){
    if(i===1)await page.reload()
    await tap('#start')
    assert.deepEqual(await page.evaluate(()=>[circuit,raceEvent,raceRules,raceActivities]),
      [track,'championship','competitive',false])
    // Skip driving distance only in this local navigation fixture.
    await page.evaluate(()=>{count=-1;me.s=L*raceLaps;me.completed=raceLaps-1;me.t=0})
    await page.waitForFunction(()=>state==='done')
    assert.match(await page.innerText('#cupReport .mine'),new RegExp(25*(i+1)+' pts'))
  }
  await tap('#back')
  await tap('#raceDesk')
  await tap('#desk-escape')
  await tap('#start')
  await page.evaluate(()=>count=-1)
  await page.waitForFunction(()=>me.law?.stars===1)
  assert.deepEqual(await page.evaluate(()=>[raceLaps,raceRules,raceEvent]),[1,'chaos','escape'])
  await load('series=chaos&track=spa&event=standard')
  await tap('#start')
  await page.evaluate(()=>{count=-1})
  const openRadio=async()=>{
    await tap('#actionBtn')
    await tap('#actionRing button:has-text("Trackside")')
  }
  await openRadio()
  await tap('#desk-ritmo')
  await page.waitForFunction(()=>Ritmo.show(cars)?.owner===me.id)
  await openRadio()
  assert.ok(await page.isDisabled('#desk-ritmo'))
  assert.match(await page.innerText('#desk-ritmo'),/Next call in/)
  await load('series=chaos&track=monaco&mode=foot')
  await tap('#start')
  await tap('#actionBtn')
  await tap('#actionRing button:has-text("Trackside")')
  await tap('#desk-bicycle')
  await page.waitForFunction(()=>me.kart?.fleet==='bicycle')
  assert.equal(await page.innerText('#useText'),'Sprint')
  await tap('#useKit')
  await page.waitForFunction(()=>me.kart.beacon>0)
  await load('series=chaos&track=monaco&mode=foot')
  await tap('#start')
  await tap('#actionBtn')
  await tap('#actionRing button:has-text("Trackside")')
  await tap('#desk-helicopter')
  await page.waitForFunction(()=>me.kart?.fleet==='helicopter')
  assert.equal(await page.innerText('#useText'),'Take off')
  await tap('#useKit')
  await page.waitForFunction(()=>me.kart.z===8)
  assert.equal(await page.innerText('#useText'),'Land')
  assert.equal(await page.innerText('#flyText'),'Climb')
  assert.ok(await page.isVisible('#fly')&&!await page.isVisible('#flipComet'))
  await tap('#getKart')
  await page.waitForFunction(()=>!me.walk.kart)
  assert.deepEqual(await page.evaluate(()=>[me.kart.z,me.kart.occupied,me.completed]),[0,false,0])
  await load('series=pod&track=lemans&event=endurance')
  await tap('#start')
  assert.deepEqual(await page.evaluate(()=>[circuit,raceEvent,raceLaps,me.event.fuel]),['lemans','endurance',3,1])
  await page.close()
}
;(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--no-sandbox']})
  try{
    for(const [w,h] of [[390,844],[844,390],[320,568],[1280,720]])await check(browser,base,w,h)
    assert.deepEqual(errors,[])
    console.log('Race formats, championship resume, Escape, Don Ritmo, bicycle, helicopter and endurance passed.')
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
