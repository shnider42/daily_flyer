'use strict'

// Local coordinates in metres, nose pointing toward negative Y.
// Only bodywork is cached. The suspension, wheel state, rear light and
// particle plumes are independent so a lost wheel never leaves a shadow.
const CarArt = (() => {
  const { sin, cos, abs, min, max, PI } = Math
  const skins = new WeakMap()
  const carbon = '#12171d', edge = '#070a0e'
  const numbers = ['07','24','52','16','89','42']
  const helmets = ['#ffd638','#f14a52','#20cee8','#a0f65e','#ff632d','#3b96ff']
  const trim = ['#ffefca','#faffff','#94eefe','#fff7ff','#3074e5','#fff']
  const clean = {front:0, rear:0, body:0, engine:0, electric:0, drive:0, tires:[0,0,0,0]}

  function rect(g,color,x,y,w,h) {
    g.fillStyle=color
    g.fillRect(x,y,w,h)
  }
  function shape(g,color,...pts) {
    g.fillStyle=color
    g.beginPath()
    g.moveTo(pts[0],pts[1])
    for(let i=2;i<pts.length;i+=2) g.lineTo(pts[i],pts[i+1])
    g.closePath()
    g.fill()
  }
  function line(g,color,width,...pts) {
    g.strokeStyle=color
    g.lineWidth=width
    g.beginPath()
    g.moveTo(pts[0],pts[1])
    for(let i=2;i<pts.length;i+=2) g.lineTo(pts[i],pts[i+1])
    g.stroke()
  }
  function disc(g,color,x,y,r) {
    g.fillStyle=color
    g.beginPath()
    g.arc(x,y,r,0,2*PI)
    g.fill()
  }

  // Render just one half of an aerofoil. A damaged outboard section folds
  // first, then sheds the endplate, then leaves only an inboard splinter.
  function wing(g,color,rear,wear) {
    const width = rear ? 1.12 : 1.31
    const torn = wear >= .4
    const end = torn ? width * (wear >= .72 ? .26 : .67) : width
    const sweep = rear ? .01 : .17
    g.save()
    if (wear>.16) g.rotate((rear ? -.17 : .21)*wear)
    shape(g,'#06080c77',0,.1,end,.08+sweep,end,.69,0,.58)
    shape(g,edge,-.01,0,end,sweep,end,.56+sweep*.35,.63*end,.52,0,.48)
    shape(g,color,-.01,.04,end-.015,sweep+.04,end-.02,sweep+.22,0,.25)
    line(g,'#ffffff8c',.033,0,.045,end-.04,sweep+.045)
    shape(g,color,0,.33,end-.04,.34+sweep*.7,end-.04,.44+sweep*.6,0,.4)
    if(!torn){
      shape(g,edge,end-.13,sweep-.01,end,sweep-.02,end+.01,.63,end-.09,.64)
      rect(g,color,end-.09,sweep,.076,.52-sweep*.6)
      rect(g,'#fff',end-.25,.32,.058,.17)
    }
    if(wear>.01){
      const x = end*.75
      line(g,'#07111a',.065,x-.14,.05+sweep,x+.04,.24,x-.1,.32,x+.07,.52)
      line(g,'#d7d5c6',.032,x-.14,.09+sweep,x,.24,x-.1,.32)
      if(torn){
        shape(g,'#bcc2bd',end,.15,end-.19,.18,end-.02,.23,end-.16,.37,end,.28)
        shape(g,edge,end,-.01,end-.075,.23,end+.08,.31,end-.1,.43,end,.54)
      }
    }
    g.restore()
  }

  function body(g,c,d) {
    const paint = c.color, accent = trim[c.id] || '#fff'
    g.lineJoin='round'
    // Ground shadow, flat floor, tail crash structure, and rear diffuser.
    shape(g,'#0007',-.21,-2.44,.41,-2.44,.69,-.47,1,.07,1.02,1.39,.71,2.48,-.55,2.48,-.71,1.18,-.81,-.08,-.3,-.66)
    shape(g,edge,-.91,-.26,.91,-.26,.94,1.09,.69,1.6,.71,2.23,-.71,2.23,-.69,1.6,-.94,1.09)
    rect(g,carbon,-.5,1.52,1,1)
    for(let i=-3;i<=3;i++) rect(g,'#323943',i*.18-.025,1.83,.05,.48)
    rect(g,edge,-.21,2.31,.42,.39)
    // Independent wings. Missing sections reveal the central mount.
    for(let side of [-1,1]){
      g.save()
      g.scale(side,1)
      if(d.front<1) {
        g.save()
        g.translate(0,-2.8)
        wing(g,paint,false,side===d.frontSide ? d.front : 0)
        g.restore()
      }
      if(d.rear<1){
        g.save()
        g.translate(0,2.09)
        wing(g,paint,true,side===d.rearSide ? d.rear : 0)
        g.restore()
      }
      g.restore()
    }
    // Tapered nose and lower monocoque.
    shape(g,carbon,-.25,-2.53,.25,-2.53,.41,-.85,.54,.08,.26,1.67,-.26,1.67,-.54,.08,-.41,-.85)
    shape(g,paint,-.17,-2.58,.17,-2.58,.39,-.67,.46,.4,-.46,.4,-.39,-.67)
    shape(g,'#fff7',-.15,-2.48,-.08,-2.48,-.16,-.6,-.34,-.6)
    shape(g,'#11182761',.095,-2.56,.165,-2.56,.375,-.64,.26,-.64)
    shape(g,carbon,-.18,-2.3,.18,-2.3,.22,-2.14,-.22,-2.14)
    rect(g,accent,-.085,-2.09,.17,.47)
    if(d.front>=1) {
      shape(g,edge,-.21,-2.65,.23,-2.65,.25,-2.28,.06,-2.39,-.05,-2.19,-.19,-2.35)
      line(g,'#b2ad98',.04,-.16,-2.32,-.05,-2.2,.07,-2.38,.18,-2.33)
    }
    // Mirror stalks, inlets, undercuts and paint on each sidepod.
    for(let side of [-1,1]){
      const wear=side===d.bodySide ? d.body : 0
      g.save()
      g.scale(side,1)
      shape(g,paint,.2,-.48,.69,-.5,.86,-.32,.86,.55,.35,1.47,.19,1.63)
      shape(g,side===1 ? '#0b142949' : '#ffffff45',.84,-.28,.86,.52,.35,1.47,.65,.45)
      shape(g,carbon,.44,-.4,.69,-.39,.8,-.29,.72,-.15,.48,-.21)
      line(g,'#ffffffbf',.038,.46,-.4,.69,-.39,.8,-.29)
      shape(g,accent,.43,.17,.86,.11,.86,.32,.41,.42)
      shape(g,carbon,.37,.52,.84,.4,.77,.59,.32,.73)
      if(wear<.5) {
        line(g,carbon,.076,.36,-.45,.73,-.69)
        rect(g,paint,.67,-.76,.28,.17)
        rect(g,edge,.68,-.63,.25,.055)
      }
      if(wear>.01){
        const scratch = .13+wear*.34
        for(let j=0;j<3;j++){
          const x=.77-j*.1, y=-.11+j*.18
          line(g,edge,.063,x,y,x-.075,y+scratch,x-.05,y+scratch+.14)
          line(g,'#b9b5ab',.028,x+.04,y,x-.038,y+scratch)
        }
        if(wear>.27){
          shape(g,carbon,.86,-.16,.64,.05,.77,.09,.59,.28,.75,.22,.65,.6,.87,.57)
          line(g,'#9ca1a1',.04,.85,-.12,.64,.05,.77,.09,.59,.28)
        }
        if(wear>.6){
          shape(g,edge,.87,-.31,.52,-.15,.61,.06,.47,.53,.6,.42,.42,.91,.88,.67)
          for(let j=0;j<4;j++) line(g,'#666c70',.058,.58,j*.13,.8,j*.13-.05)
        }
      }
      g.restore()
    }
    // Upper engine fairing with race number and central airbox.
    shape(g,carbon,-.43,.05,.43,.05,.46,.71,.2,2.09,-.2,2.09,-.46,.71)
    shape(g,paint,-.38,.1,.38,.1,.41,.7,.15,1.98,-.15,1.98,-.41,.7)
    shape(g,'#ffffff6b',-.36,.42,-.26,.47,-.1,1.88,-.16,1.9,-.4,.68)
    shape(g,'#07142347',.36,.42,.24,.47,.09,1.88,.16,1.9,.4,.68)
    shape(g,edge,-.21,.36,.21,.36,.14,.61,-.14,.61)
    g.fillStyle=carbon
    g.textAlign='center'
    g.textBaseline='middle'
    g.font='italic 1000 44px Arial, sans-serif'
    g.save()
    g.scale(.01,.01)
    g.fillText(numbers[c.id]||'01',0,101)
    g.restore()
    rect(g,carbon,-.065,1.36,.13,.58)
    if(d.engine>=.4 || d.fire){
      shape(g,'#242126',-.34,.77,-.12,.9,.13,.75,.28,1.31,.1,1.77,-.17,1.63)
      line(g,'#b99465',.038,-.29,.86,-.01,1,.07,1.26,.21,1.41)
    }
    // Cockpit tub, helmet, dark visor, and safety halo.
    disc(g,carbon,0,-.12,.48)
    disc(g,edge,0,-.1,.4)
    disc(g,'#fff',0,-.065,.292)
    disc(g,helmets[c.id]||'#ff7b44',0,-.065,.253)
    rect(g,'#fff',-.049,-.18,.098,.36)
    shape(g,'#112436',-.245,-.21,-.065,-.28,.065,-.28,.245,-.21,.24,-.13,0,-.16,-.24,-.13)
    line(g,'#ade3ff',.027,-.178,-.219,-.04,-.245,.08,-.234)
    line(g,edge,.11,-.38,-.03,-.4,-.28,-.27,-.47,0,-.56,.27,-.47,.4,-.28,.38,-.03)
    line(g,paint,.06,-.38,-.03,-.4,-.28,-.27,-.47,0,-.56,.27,-.47,.4,-.28,.38,-.03)
    rect(g,edge,-.055,-.81,.11,.29)
    rect(g,'#f2f3ef',-.04,-.79,.034,.23)
  }

  // Rasterize once at inspection quality and invalidate only for new scars.
  function skin(g,c,d) {
    const key=[c.id,c.color,d.front,d.rear,d.body,d.frontSide,d.rearSide,d.bodySide,d.engine>=.4,d.fire].join('|')
    let entry=skins.get(c)
    if(!entry || entry.key!==key){
      if(typeof document==='undefined') return body(g,c,d)
      let image=entry?.image || document.createElement('canvas')
      const px=72
      image.width=px*3
      image.height=px*6
      let b=image.getContext('2d')
      b.setTransform(px,0,0,px,px*1.5,px*3)
      body(b,c,d)
      entry={key,image}
      skins.set(c,entry)
    }
    g.drawImage(entry.image,-1.5,-3,3,6)
  }

  function tire(g,wear,phase,rear) {
    const flat=wear>=.75
    g.save()
    if(rear) g.scale(1.13,1)
    if(flat){
      g.rotate(.13*sin(phase))
      shape(g,'#080a0cc9',-.33,-.4,.41,-.3,.28,.12,.46,.39,.12,.41,-.34,.22)
      shape(g,edge,-.26,-.39,.32,-.33,.21,.11,.37,.42,.08,.26,-.22,.44,-.32,.1)
      rect(g,'#67717c',-.19,-.26,.38,.5)
      rect(g,'#272b30',-.12,-.27,.23,.52)
      line(g,'#ff8235',.068,-.22,-.24,-.12,.02,-.21,.27)
      line(g,'#d0c8b4',.037,.18,-.29,.1,-.06,.18,.14,.13,.27)
    } else {
      rect(g,'#0006',-.2,-.38,.56,1)
      shape(g,'#07090d',-.2,-.49,.2,-.49,.28,-.39,.28,.38,.2,.49,-.2,.49,-.28,.38,-.28,-.39)
      rect(g,'#191c23',-.23,-.37,.46,.65)
      rect(g,'#333840',-.21,-.37,.42,.11)
      rect(g,'#474d52',-.23,-.25,.038,.54)
      rect(g,'#ffcf52',-.215,.27,.43,.052)
      if(wear>.03) {
        line(g,'#a19378',.039,-.13,-.37,-.17,.09,-.11,.23)
        if(wear>.35) line(g,'#bbb4a8',.055,.13,-.33,.038,-.08,.09,.34)
      }
    }
    g.restore()
  }

  function draw(g,c,time=0) {
    const d=c.d || clean
    g.save()
    for(let i=0;i<4;i++){
      const side=i%2?1:-1, rear=i>=2, y=rear?1.51:-1.56, wear=d.tires[i]
      g.save()
      g.scale(side,1)
      g.translate(0,y)
      if(wear>=1){
        line(g,edge,.105,.23,-.27,.64,-.06,.72,.23)
        line(g,'#bab6a9',.045,.31,.29,.68,.1)
        disc(g,'#322e2e',.68,.1,.15)
        disc(g,'#ff8044',.68,.1,.079)
      } else {
        line(g,edge,.10,.19,-.36,.86,0,.24,.4)
        line(g,'#65717b',.036,.24,-.34,.8,-.02)
        rect(g,carbon,.2,-.06,.68,.13)
        g.translate(1,0)
        if(!rear) g.rotate(side*max(-.27,min(.27,(c.u||0)*.021)))
        tire(g,wear,c.v>0?time*min(36,c.v*2):0,rear)
      }
      g.restore()
    }
    skin(g,c,d)
    const outage=d.cut || d.electric>=1 || (d.electric>.1 && sin(time*27)>.24)
    rect(g,outage?'#251a21':'#ff3631',-.125,2.64,.25,.113)
    if(!outage) rect(g,'#ffe7c7',-.075,2.665,.15,.043)
    g.restore()
  }

  function sparks(g,x,y,time,count,color) {
    for(let i=0;i<count;i++){
      let k=(time*3.1+i*.382)%1
      let dx=sin(i*13+Math.floor(time*3.1+i*.382))*.81
      let dy=.7+abs(cos(i*7))*1.35
      line(g,i%2?color:'#fff6be',.075*(1-k)+.011,x+dx*k,y+dy*k,x+dx*(k+.16),y+dy*(k+.16))
    }
  }

  function effects(g,c,time=0) {
    const d=c.d || clean
    g.save()
    const alpha=g.globalAlpha
    const flow=min(1,(c.v||0)/39)
    // Emitter offsets and phases are stable across frames, including a pause.
    if(d.engine>=.4 || d.fire){
      const intensity=d.fire ? 1 : d.engine
      const n=d.fire?19:11
      for(let i=n-1;i>=0;i--){
        const k=(time*(.55+flow*.7)+i/n)%1
        const x=k*(1.78*(1-flow)+sin(i*2.17+k*4)*1.02)
        const y=1.4+k*(2.7+flow*5)+.22*cos(i*4)
        g.globalAlpha=alpha*(.82-k*.82)*intensity
        disc(g,d.fire ? (i%2?'#302c30':'#171a20') : (i%2?'#cdd0d2':'#a4a6aa'),x,y,(.38+k*.96)*intensity)
      }
      g.globalAlpha=alpha
    }
    if(d.fire){
      for(let i=0;i<7;i++){
        const k=(time*2+i/7)%1,x=sin(i*8.9)*.46
        const y=1.11+1.27*k
        const tip=x+.35*sin(i+time*14)+.5*(1-flow)
        const length=.98+.41*sin(time*19+i*5)+flow*.43
        g.globalAlpha=alpha*(1-.55*k)
        disc(g,'#ff4713',x,y,.35)
        shape(g,'#ff4915',x-.35,y,x+.38,y,tip,y+length)
        shape(g,'#ffb116',x-.24,y-.1,x+.24,y-.1,tip,y+length*.7)
        disc(g,'#fff2a0',x,y,.14)
      }
      g.globalAlpha=alpha
      sparks(g,0,2.18,time,6,'#ff792d')
    }
    if(d.electric>.14 && (d.cut || sin(time*9)>.76)){
      sparks(g,.32,.6,time,4,'#8addea')
      line(g,'#c8faff',.076,.13,.52,.51,.66,.35,.77,.74,.92)
    }
    if(c.v>2){
      if(d.drive>.42 || (d.rear>=1 && sin(time*6)>.23)) sparks(g,0,2.49,time,6,'#ff9a29')
      for(let i=0;i<4;i++) if(d.tires[i]>=.75){
        const x=i%2?1:-1,y=i>=2?1.7:-1.4
        sparks(g,x,y,time+i,d.tires[i]===1?9:4,'#ff822a')
        for(let j=0;j<4;j++){
          const k=(time*1.7+j/4)%1
          g.globalAlpha=alpha*.38*(1-k)
          disc(g,'#dccfbd',x+x*.46*k,y+1.8*k,.12+.33*k)
        }
        g.globalAlpha=alpha
      }
    }
    g.restore()
  }

  function debris(g,p) {
    g.save()
    if(p.type==='wheel'){
      disc(g,'#0006',.11,.12,.49)
      disc(g,edge,0,0,.47)
      disc(g,'#494b4d',0,0,.3)
      disc(g,'#11151b',0,0,.22)
      for(let i=0;i<5;i++){
        g.rotate(2*PI/5)
        rect(g,'#abb0ac',-.033,0,.066,.24)
      }
      disc(g,'#ffab45',0,0,.087)
      rect(g,'#ffce46',-.1,-.411,.2,.069)
    } else if(p.type==='wing'){
      g.translate(-1.05,-.25)
      rect(g,edge,0,0,2.1,.47)
      rect(g,p.color,0,.04,2.1,.2)
      rect(g,'#cbcdd2',0,.34,1.92,.04)
      rect(g,edge,0,-.05,.1,.57)
    } else if(p.type==='spark'){
      line(g,'#ff7f2b',.093,0,-.38,0,.38)
      line(g,'#fff6bc',.057,0,-.38,0,.15)
    } else {
      shape(g,edge,-.23,-.17,.35,-.07,.14,.08,-.11,.19)
      shape(g,p.color,-.23,-.17,.35,-.07,-.1,.03)
    }
    g.restore()
  }
  return {draw,effects,debris}
})()
