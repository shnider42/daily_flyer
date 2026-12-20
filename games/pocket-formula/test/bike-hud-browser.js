'use strict'
const assert=require('node:assert/strict')

// Exercise the warnings using the shared bike controls. Run each sequence
// between rendered frames so the outcome does not depend on host speed.
module.exports=async function bikeHud(browser,base,errors){
  for(const [series,mode,width,height,layout] of [
    ['bike','clutch',844,390,'standard'],
    ['chaos','auto',375,667,'standard'],
    ['bike','auto',568,320,'wide']
  ]){
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true})
    try{
      page.setDefaultTimeout(8000)
      page.on('pageerror',e=>errors.push(String(e)))
      await page.route('https://**/*',r=>r.abort())
      await page.addInitScript(layout=>{
        localStorage.setItem('pf.sound','off')
        localStorage.setItem('pf.chaos.ride','4')
        localStorage.setItem('pf.cockpit.1',JSON.stringify({layout}))
      },layout)
      await page.goto(base+'?series='+series+'&track=mugello&transmission='+mode)
      await page.tap('#start')
      const out=await page.evaluate(mode=>{
        function prepare(speed){
          reset('medium',()=>.5,Garage.options())
          count=-1;clock=12
          Object.assign(me,{s:200,t:0,v:speed})
        }
        function hold(turn,throttle,frames){
          for(let i=0;i<frames&&!me.moto?.crash;i++)
            drive(me,1/90,turn,throttle,false,{transmission:mode})
          drawHud(throttle)
          ShiftControls.update()
          return $('warning').textContent
        }
        prepare(68)
        hold(1,0,10)
        const wobble=hold(-1,0,10)
        prepare(45)
        const rear=hold(1,1,45)
        const meter=$('bikeLean')
        const visible=meter.getBoundingClientRect().height>0
        const bank=Number(meter.style.getPropertyValue('--bank'))
        const r=$('speed').getBoundingClientRect()
        const overlap=['loadout','actionBtn','chaosBoost','wideSteer','widePower','pedals','left','shiftKeys'].filter(id=>{
          const b=$(id).getBoundingClientRect()
          return Math.min(r.right,b.right)>Math.max(r.left,b.left)&&Math.min(r.bottom,b.bottom)>Math.max(r.top,b.top)
        })
        prepare(55)
        const front=hold(-1,-1,20),fall=hold(-1,-1,50)
        reset('medium',()=>.5,{track:'mugello',series:'formula'})
        drawHud()
        return {visible,bank,wobble,rear,overlap,front,fall,
          cleared:meter.hidden&&!$('warning').classList.contains('bikeAdvice')}
      },mode)
      assert.ok(out.visible&&out.bank>.5&&out.cleared)
      assert.match(out.wobble,/Wobble/)
      assert.match(out.rear,/Rear slide/)
      assert.match(out.front,/Front slip/)
      assert.equal(out.fall,'Lowside')
      assert.deepEqual(out.overlap,[],layout+' '+width)
    }finally{await page.close()}
  }
}
