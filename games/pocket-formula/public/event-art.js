'use strict'

// The server sends progress, never particles. Rendering costs one tint
// and a bounded path of rain streaks even on a high-resolution display.
const EventArt=(()=>{
  function draw(g,w,h){
    if(me?.event?.fuel==null)return
    const p=me.event.progress,wet=RaceEvents.rain(p),night=RaceEvents.dark(p)
    if(!wet&&!night)return
    g.save()
    g.setTransform(g.canvas.width/w,0,0,g.canvas.height/h,0,0)
    const dusk=4*night*(1-night)
    const tint=g.createRadialGradient(.5*w,.53*h,0,.5*w,.53*h,.64*Math.max(w,h))
    tint.addColorStop(0,'#11234970')
    tint.addColorStop(1,'#050d23')
    g.fillStyle=tint
    g.globalAlpha=.17*wet+.72*night
    g.fillRect(0,0,w,h)
    if(dusk>.01){
      g.fillStyle='#ff9e49'
      g.globalAlpha=dusk*.13
      g.fillRect(0,0,w,h)
    }
    if(wet>.01){
      g.globalAlpha=.33*wet
      g.strokeStyle='#def6ff'
      g.lineWidth=1
      g.beginPath()
      const count=Math.min(165,Math.ceil(w*h/6200)),speed=1+.009*me.v
      for(let i=0;i<count;i++){
        const x=((i*1471+clock*91)%(w+8))-8
        const y=((i*2579+clock*(410+i%5*27))%(h+20))-20
        g.moveTo(x,y)
        g.lineTo(x+2,y+speed*(5+i%5))
      }
      g.stroke()
    }
    g.restore()
  }

  function gate(g,cam){
    if(me?.event?.patch!==0)return
    const s=L/3
    if(Math.abs(me.s-s)>330||typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,s))return
    const p=point(s,0),width=at(s).halfWidth??8.6
    g.save()
    if(project(cam,p,p.a+Math.PI/2)){
      g.fillStyle='#112730'
      g.fillRect(-width,-1.35,2*width,2.7)
      g.fillStyle='#dbff40'
      for(const side of [-1,1]){
        g.fillRect(-width,side*1.2-.1,2*width,.2)
        for(let i=2.4;i<width-.6;i+=1.6){
          const x=side*i
          g.beginPath()
          g.moveTo(x,-.85);g.lineTo(x+.7,-.13);g.lineTo(x+.7,.58)
          g.lineTo(x,-.14);g.lineTo(x-.7,.58);g.lineTo(x-.7,-.13);g.fill()
        }
      }
      g.fillStyle='#f3fff8'
      g.fillRect(-.95,-.28,1.9,.56);g.fillRect(-.28,-.95,.56,1.9)
    }
    g.restore()
  }
  return {draw,gate}
})()
