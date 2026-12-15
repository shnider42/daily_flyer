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
  const compounds = {soft:'#ff535d',medium:'#ffd641',hard:'#f0f3fa'}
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

  // The survival cell stays rigid. The impact absorbers shorten toward it,
  // shearing away from the harder-hit side. Folded geometry is shared by
  // the inspection drawing, projected surfaces, shadows and attachments.
  function deformation(d){
    const [fl=0,fr=0,l=0,r=0,rl=0,rr=0]=d.crush||[]
    const f=max(fl,fr),b=max(rl,rr)
    const lost=d.broken||0
    // Beyond a dent the crash boxes concertina into the bulkheads.
    // Keep the leading edge, broken floor, wings and rain light together.
    const fold=v=>min(1,max(0,(v-.14)/.58))
    const front=fold(f),rear=fold(b)
    return {f,b,l,r,dx:(fl-fr)*(.63+.12*front),dy:f*1.04+.34*min(fl,fr)+front*(.22-.12*min(fl,fr)),
      tx:(rl-rr)*(.52+.09*rear),ty:b*.76+.21*min(rl,rr)+.2*rear,
      twist:lost===31?(d.bodySide||1):0,
      lost,noNose:lost&1,noTail:lost&8,noFloor:lost&16}
  }
  const missingPod=(m,side)=>m.lost&(side<0?2:4)

  // Two overhanging ridges with opposite folds. The dark underside,
  // narrow bright lip and torn paint need to survive downsampling.
  function pleats(g,paint,x,y,width,depth){
    g.save()
    g.translate(x,y)
    g.scale(width,depth)
    shape(g,edge,-.43,.06,-.21,.22,.11,0,.5,.18,.32,.36,.49,.62,.31,1,-.39,.94,-.51,.62)
    for(let i=0;i<2;i++){
      shape(g,'#59636d',-.48,.11,-.16,.27,.12,.06,.47,.19,.27,.43,-.08,.31,-.39,.52)
      shape(g,paint,-.48,.11,-.16,.27,-.4,.5,-.55,.35)
      shape(g,'#253039',-.16,.27,.12,.06,.06,.32,-.37,.51)
      shape(g,'#bbc4c6',.12,.06,.47,.19,.26,.23,.07,.3)
      line(g,'#e5e6d9',.048,-.49,.12,-.16,.27,.12,.06,.46,.18)
      g.translate(0,.46)
      g.scale(-.94,1)
    }
    g.restore()
  }

  // The torn ends keep a little paint from the livery. Light exposed
  // honeycomb and black fracture edges read even at racing scale.
  function frontBulkhead(g,c,d,m){
    g.save()
    g.scale(m.twist||d.frontSide||1,1)
    shape(g,edge,-.48,.36,-.49,-.47,-.36,-.71,-.42,-.96,-.19,-.89,
      -.11,-1.08,.09,-.92,.33,-1.04,.39,-.72,.54,-.32,.43,.38)
    shape(g,c.color,-.47,-.24,-.33,-.83,-.16,-.7,.1,-.84,.32,-.73,.47,-.23,.42,.3,-.4,.29)
    shape(g,edge,-.38,-.43,-.66,-.93,-.41,-.89,-.49,-1.15,-.18,-.98,
      .02,-1.13,.07,-.93,.46,-1.03,.28,-.53)
    shape(g,'#916540',-.49,-.95,-.21,-.99,-.03,-1.06,.08,-.87,.38,-.98,.2,-.7,-.34,-.7)
    line(g,'#e2b476',.052,-.43,-.99,-.28,-.91,-.21,-.97,-.15,-.88,-.03,-1.04,.08,-.87,.32,-.95)
    pleats(g,c.color,-.05,-.89,.87,.48)
    shape(g,c.color,-.47,-.36,-.6,-.87,-.44,-.81,-.45,-1.07,-.26,-.88,-.44,-.66,-.32,-.57)
    line(g,'#ffffffbd',.041,-.56,-.82,-.45,-.79,-.44,-1.04,-.31,-.87)
    g.restore()
  }
  function rearBulkhead(g,c,d,m){
    // A split roll hoop fairing, two exposed mounting lugs and the
    // orange loom that broke away from the detached power unit.
    const paint=d.fire?'#393333':c.color
    g.save()
    g.scale(m.twist||d.rearSide||1,1)
    shape(g,edge,-.41,.12,.41,.21,.64,.64,.49,.61,.62,1.02,.27,.81,.06,.94,
      -.12,.76,-.31,.91,-.27,.69,-.56,.82)
    shape(g,paint,-.39,.18,.34,.23,.55,.56,.24,.43,.29,.64,.05,.55,-.13,.65,-.09,.44,-.45,.62)
    shape(g,'#fffb',-.39,.18,-.21,.2,-.23,.41,-.45,.62)
    shape(g,edge,-.22,.3,.19,.37,.13,.51,-.17,.48)
    pleats(g,paint,.02,.42,.86,.43)
    shape(g,paint,.26,.5,.49,.64,.55,.91,.36,.74,.24,.83,.37,.65)
    line(g,'#dce6e1',.033,.29,.55,.47,.65,.55,.91)
    for(const side of [-1,1]){
      disc(g,'#d2c9ad',side*.24,.73+side*.05,.079)
      disc(g,edge,side*.24,.73+side*.05,.034)
    }
    line(g,edge,.11,-.09,.6,-.4,.75,-.3,1.04,.07,.84,.18,1.06,.32,.99)
    line(g,'#e58436',.052,-.09,.6,-.4,.75,-.3,1.04,.07,.84,.18,1.06,.32,.99)
    g.restore()
  }
  function tornFlank(g,c,side,m){
    // Both pods separate independently. Keep the split lips staggered
    // so a stripped tub never has a perfectly mirrored silhouette.
    const lip=side<0?-.23:.18
    if(m.twist){
      // The folded sill is crushed inward on the struck side. A shard of
      // the opposite side's livery fans out past the exposed carbon.
      if(side===m.twist)g.transform(.84,-.24,.1,1,0,.05)
      else {
        shape(g,edge,.32,-.35,.69,-.58,.61,-.29,.79,-.04,.59,.6,.37,.45)
        shape(g,c.color,.41,-.26,.64,-.5,.57,-.26,.72,-.04,.51,.19)
        shape(g,c.accent||'#fff',.48,-.1,.7,-.07,.61,.08,.48,.03)
      }
    }
    shape(g,edge,.28,-.57,.51,-.53,.46,-.35,.59,-.17,.47,.06,.55,.17,.46,.31,
      .59,.61,.39,.47,.31,.78,.18,.42)
    shape(g,c.color,.32,-.52,.46,-.48,.42,-.31,.49,-.14,.4,.1,.49,.14,.41,.36,.32,.43)
    line(g,'#7f8b93',.044,.49,-.37,.45,-.25,.55,-.18,.42,.08,.51,.18,.41,.34,.52,.54)
    shape(g,edge,.42,lip-.14,.77,lip-.08,.59,lip+.06,.7,lip+.23,.43,lip+.16)
    shape(g,'#b6bdbf',.48,lip-.07,.69,lip-.04,.55,lip+.06,.49,lip+.02)
    shape(g,'#52616a',.53,lip+.06,.66,lip+.2,.47,lip+.12)
    line(g,side<0?'#c17546':'#6eafb9',.053,.39,lip+.08,.59,lip+.17,.55,lip+.32,.71,lip+.39)
  }

  // Fractured composite shell around an exposed, corrugated crash box.
  function brokenNose(g,c,m){
    const x=m.dx,y=-2.58+m.dy
    const kink=x*.24+(x<0?.19:-.19)*m.f
    const joint=-.75+(y+.75)*.58
    const width=.235+.085*m.f
    const end=m.noTail?.71:1.67
    shape(g,edge,-.41,-.71,kink-.33,joint,x-width,y,x+width,y,
      kink+.33,joint,.41,-.71,.54,.08,.26,end,-.26,end,-.54,.08)
    shape(g,c.color,-.4,-.64,kink-.3,joint,kink-.09,joint+.11,
      kink+.07,joint-.06,kink+.31,joint+.14,.4,-.65,.46,.4,-.46,.4)
    shape(g,'#fff7',-.35,-.68,kink-.29,joint,kink-.11,joint+.09,-.18,-.69)
    shape(g,'#101d3d77',.29,-.68,kink+.14,joint+.08,kink+.29,joint+.15,.39,-.68)
    // Torn, overlapping skins form light and dark facets across the fold.
    shape(g,c.color,x-width+.04,y,x+width-.03,y+.04,kink+.27,joint-.04,
      kink+.01,joint-.16,kink-.13,joint+.02,kink-.3,joint-.11)
    shape(g,'#030b1c8c',x+width-.03,y+.04,kink+.27,joint-.04,
      kink+.01,joint-.16,x-.03,y+.11)
    line(g,'#dde2dd',.043,kink-.29,joint,kink-.09,joint+.11,kink+.07,joint-.06,kink+.31,joint+.14)
    shape(g,carbon,x-width-.02,y-.03,x-.08,y+.04,x+.08,y-.11,x+width,y+.07,x+.19,y+.2,x-.23,y+.14)
    if(m.f>.36){
      const s=x<0?-1:1
      // A buckled crash box peels paint out either side of the crease.
      const fold=joint-.21
      pleats(g,c.color,kink,fold,.69+.25*m.f,.47)
      shape(g,edge,kink-s*.23,fold+.13,kink-s*.61,fold-.16,kink-s*.52,fold+.11,
        kink-s*.66,fold+.17,kink-s*.31,fold+.53)
      shape(g,c.color,kink-s*.29,fold+.19,kink-s*.54,fold-.06,kink-s*.46,fold+.15,
        kink-s*.57,fold+.19,kink-s*.34,fold+.43)
      line(g,'#e5e6d9',.044,kink-s*.52,fold-.02,kink-s*.43,fold+.15,kink-s*.56,fold+.2)
      for(let j=0;j<4;j++){
        const u=x-.2+j*.108
        line(g,'#c4985f',.049,u,y+.12,u+.05,y+.02,u+.105,y+.11)
      }
      shape(g,edge,kink+s*.19,joint-.07,x+s*.24,y+.06,x+s*.46,y-.18,x+s*.34,y+.15,kink+s*.37,joint+.2)
      shape(g,c.color,kink+s*.28,joint+.03,x+s*.43,y-.12,x+s*.31,y+.18)
      line(g,'#a4a9aa',.036,x-.16,y+.05,x-.23,y-.11,x-.32,y-.05)
    }
  }

  function foldedPod(g,c,crush){
    const outer=.86-.37*crush,split=.06+.2*crush
    shape(g,carbon,.2,-.48,outer,-.39,outer+.08,.07,outer-.06,.32,outer+.11,.68,.37,1.44,.2,1.6)
    shape(g,c.color,.24,-.49,outer-.02,-.48,outer+.04,-.29,outer-.12,split,
      outer,split+.04,.33,.64,.32,.05)
    shape(g,'#fffffe87',.39,-.41,outer-.02,-.48,outer+.04,-.29,.36,-.24)
    line(g,'#cad2d5',.039,outer,-.29,outer-.12,split,outer+.02,split+.05)
    // Inboard radiator fins beneath an outer skin peeling away at the seam.
    if(crush>.32){
      shape(g,edge,.42,-.11,outer+.15,-.07,outer+.08,.65,.41,.84)
      for(let i=0;i<5;i++)line(g,i%2?'#687780':'#bbc3bb',.056,.43,.09+i*.13,outer+.1,-.02+i*.13)
      line(g,'#bc784d',.06,outer+.16,.01,outer+.04,.29,outer+.17,.62)
    }
    const corner=.93+.21*crush
    shape(g,edge,outer,.5,corner-.22,.26,corner-.24,.39,corner,.25,corner-.15,.55,corner-.04,.7,.44,1.24,.37,.82)
    shape(g,c.color,outer,.5,corner-.25,.35,corner-.32,.54,corner-.07,.34,corner-.22,.62,.46,1.09)
    shape(g,'#fff7',outer,.5,corner-.25,.35,corner-.31,.58)
    line(g,'#bfc7c7',.034,corner-.06,.32,corner-.2,.51,corner-.1,.63,.61,.94)
    if(crush<.47){
      line(g,carbon,.08,.33,-.45,.73,-.58)
      shape(g,c.color,.59,-.69,.87,-.61,.81,-.46,.57,-.53)
    }
  }

  // Render just one half of an aerofoil. A damaged outboard section folds
  // first, then sheds the endplate, then leaves only an inboard splinter.
  function span(rear,wear){
    const width = rear ? 1.12 : 1.31
    return width * (wear >= .72 ? .26 : wear >= .4 ? .67 : 1)
  }
  function wing(g,color,rear,wear) {
    const torn = wear >= .4
    const end = span(rear,wear)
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

  // Shared footprint for the broken floor, contact patch and cast shadow.
  function brokenPlan(g,m,color,shadow){
    const width=side=>{
      const panel=missingPod(m,side)?.49:.85-.35*(side<0?m.l:m.r)
      return shadow?max(panel,m.noFloor?.43:.88):m.noFloor?.43:.88
    }
    const l=width(-1),r=width(1)
    const nose=m.noNose?0:m.dx,front=m.noNose?-.91:-2.45+m.dy
    const tail=m.noTail?0:m.tx,end=m.noTail?.72:2.41-m.ty
    const h=m.noTail?.31:.54
    shape(g,color,nose-.29,front,nose+.29,front,.43,-.61,r,-.27,r-.06,.13,
      r+.03,.37,r-.04,m.noTail?.57:.97,tail+h,end,tail-h,end,
      -l,m.noTail?.46:1.04,-l+.03,.19,-l,-.29,-.4,-.62)
  }
  function floor(g,m) {
    // Ground shadow, flat floor, tail crash structure, and rear diffuser.
    if(m.lost){
      g.save();g.translate(.08,.09)
      brokenPlan(g,m,'#0007',true)
      g.restore()
      brokenPlan(g,m,edge,false)
      if(m.noTail)return
    }else{
      shape(g,'#0007',m.dx-.21,-2.44+m.dy,m.dx+.41,-2.44+m.dy,.69,-.47,1-.33*m.r,.07,
        1.02-.24*m.r,1.39,m.tx+.71,2.48-m.ty,m.tx-.55,2.48-m.ty,-.71,1.18,-.81+.24*m.l,-.08,-.3,-.66)
      shape(g,edge,-.91+.31*m.l,-.26,.91-.31*m.r,-.26,.94-.22*m.r,1.09,
        m.tx+.65,2.23-m.ty,m.tx-.65,2.23-m.ty,-.94+.22*m.l,1.09)
    }
    g.save()
    g.translate(m.tx,-m.ty)
    rect(g,carbon,-.5,1.52,1,1)
    for(let i=-3;i<=3;i++) rect(g,'#323943',i*.18-.025,1.83,.05,.48)
    rect(g,edge,-.21,2.31,.42,.39)
    g.restore()
  }
  function aerofoil(g,c,d,rear) {
    const name=rear?'rear':'front'
    if(d[name]>=1)return
    for(let side of [-1,1]){
      g.save()
      g.scale(side,1)
      wing(g,c.color,rear,side===d[name+'Side'] ? d[name] : 0)
      g.restore()
    }
  }
  function nose(g,paint,accent,d,m) {
    // Tapered nose and lower monocoque.
    const end=m.noTail?.71:1.67
    shape(g,carbon,-.25,-2.53,.25,-2.53,.41,-.85,.54,.08,.26,end,-.26,end,-.54,.08,-.41,-.85)
    shape(g,paint,-.17,-2.58,.17,-2.58,.39,-.67,.46,.4,-.46,.4,-.39,-.67)
    shape(g,'#fff7',-.15,-2.48,-.08,-2.48,-.16,-.6,-.34,-.6)
    shape(g,'#11182761',.095,-2.56,.165,-2.56,.375,-.64,.26,-.64)
    shape(g,carbon,-.18,-2.3,.18,-2.3,.22,-2.14,-.22,-2.14)
    rect(g,accent,-.085,-2.09,.17,.47)
    if(d.front>=1) {
      shape(g,edge,-.21,-2.65,.23,-2.65,.25,-2.28,.06,-2.39,-.05,-2.19,-.19,-2.35)
      line(g,'#b2ad98',.04,-.16,-2.32,-.05,-2.2,.07,-2.38,.18,-2.33)
    }
  }
  function body(g,c,d,m) {
    const paint = c.color, accent = c.accent || trim[c.id] || '#fff'
    if(m.noNose)frontBulkhead(g,c,d,m)
    else if(m.f>.14)brokenNose(g,c,m)
    else nose(g,paint,accent,d,m)
    // Mirror stalks, inlets, undercuts and paint on each sidepod.
    for(let side of [-1,1]){
      const wear=side===d.bodySide ? d.body : 0
      g.save()
      g.scale(side,1)
      if(missingPod(m,side)){
        tornFlank(g,c,side,m)
        g.restore()
        continue
      }
      if(m.noTail)g.transform(1,0,0,.66,0,-.16)
      const crush=side>0?m.r:m.l
      if(crush>.13)foldedPod(g,c,crush)
      else pod(g,paint,accent,side,wear)
      if(d.leak>0 && side===(d.bodySide||1)){
        shape(g,'#151d23',.79,-.17,.53,.09,.71,.03,.58,.46,.82,.17)
        line(g,'#9bdadf',.046,.73,.05,.65,.27,.74,.18,.72,.48)
      }
      if(d.fire){
        shape(g,'#151314e6',.19,.2,.48,.58,.81,.27,.78,.75,.47,1.45,.22,1.52)
        line(g,'#685e59',.054,.32,.6,.53,.86,.74,.62)
      }
      g.restore()
    }
  }
  function pod(g,paint,accent,side,wear){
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
  }
  function engine(g,c,d,m) {
    if(m.noTail)return rearBulkhead(g,c,d,m)
    const paint=c.color
    g.save()
    g.transform(1,0,m.tx*.54,1-m.ty*.43,-m.tx*.19,m.ty*.15)
    // Upper engine fairing with race number and central airbox.
    shape(g,carbon,-.43,.05,.43,.05,.46,.71,.2,2.09,-.2,2.09,-.46,.71)
    shape(g,paint,-.38,.1,.38,.1,.41,.7,.15,1.98,-.15,1.98,-.41,.7)
    shape(g,'#ffffff6b',-.36,.42,-.26,.47,-.1,1.88,-.16,1.9,-.4,.68)
    shape(g,'#07142347',.36,.42,.24,.47,.09,1.88,.16,1.9,.4,.68)
    shape(g,edge,-.21,.36,.21,.36,.14,.61,-.14,.61)
    const value=parseInt(paint.slice(1),16)
    const light=.3*(value>>16)+.59*(value>>8&255)+.11*(value&255)
    g.fillStyle=light<120?'#fff':carbon
    g.textAlign='center'
    g.textBaseline='middle'
    g.font='italic bold 44px Arial, sans-serif'
    g.save()
    g.scale(.01,.01)
    g.fillText(String(c.number??numbers[c.id]??'01'),0,101)
    g.restore()
    rect(g,carbon,-.065,1.36,.13,.58)
    if(d.engine>=.4 || d.fire){
      shape(g,'#242126',-.34,.77,-.12,.9,.13,.75,.28,1.31,.1,1.77,-.17,1.63)
      line(g,'#b99465',.038,-.29,.86,-.01,1,.07,1.26,.21,1.41)
    }
    if(m.b>.15){
      const hit=1.62-.57*m.b
      shape(g,edge,-.32,hit-.16,.02,hit-.01,.28,hit-.24,.39,hit+.16,.18,2.06,-.24,1.89,-.41,hit+.29)
      pleats(g,paint,-.02,hit-.12,.82+.2*m.b,.58+.25*m.b)
      line(g,'#d07b3b',.056,-.33,hit-.07,-.16,hit+.21,-.27,hit+.5,.12,1.91)
      shape(g,paint,.14,hit-.09,.52,hit-.37,.29,hit-.03,.56,hit+.12,.22,hit+.39)
      line(g,'#ede1c4',.047,.14,hit-.09,.51,hit-.36,.29,hit-.03)
    }
    if(d.fire){
      shape(g,'#1b191a',-.37,.56,.03,.77,.38,.46,.31,1.19,.15,1.95,-.17,1.9,-.35,1.01)
      line(g,'#746562',.05,-.23,.83,.08,1.02,-.09,1.33,.09,1.74)
    }
    g.restore()
  }
  function occupant(c){
    return c.walk?'empty':c.helmetThrown?'hood':'helmet'
  }
  function cockpit(g,c,d,m) {
    const paint=c.color,seat=occupant(c)
    // The carbon tub and halo stay with the car when its driver leaves.
    if(m.twist){
      g.save()
      g.rotate(-.26*m.twist)
    }
    disc(g,carbon,0,-.12,.48)
    disc(g,edge,0,-.1,.4)
    if(seat==='empty'){
      for(const side of [-1,1])
        line(g,'#435568',.065,.17*side,.13,.08*side,-.17,.19*side,-.32)
    }else if(seat==='hood'){
      disc(g,'#a1adb9',0,-.065,.186)
      disc(g,'#edf1ee',-.014,-.085,.156)
      line(g,'#72808b',.02,0,.09,0,-.20)
      line(g,edge,.054,-.114,-.177,0,-.208,.114,-.177)
    }else{
      disc(g,'#fff',0,-.065,.292)
      disc(g,helmets[c.number==='42'?5:c.id%helmets.length]||'#ff7b44',0,-.065,.253)
      rect(g,'#fff',-.049,-.18,.098,.36)
      shape(g,'#112436',-.245,-.21,-.065,-.28,.065,-.28,.245,-.21,.24,-.13,0,-.16,-.24,-.13)
      line(g,'#ade3ff',.027,-.178,-.219,-.04,-.245,.08,-.234)
    }
    line(g,edge,.11,-.38,-.03,-.4,-.28,-.27,-.47,0,-.56,.27,-.47,.4,-.28,.38,-.03)
    line(g,paint,.06,-.38,-.03,-.4,-.28,-.27,-.47,0,-.56,.27,-.47,.4,-.28,.38,-.03)
    if(m.twist){
      // Cockpit remains recognisable inside the torn shroud. The seat
      // and halo cant together, whichever occupant is currently cached.
      g.scale(m.twist,1)
      shape(g,edge,-.07,-.54,.04,-.75,.31,-.79,.16,-.65,.05,-.52)
      line(g,'#f2f3ef',.04,0,-.56,.07,-.71,.26,-.74)
      line(g,'#a7b5bb',.046,.29,-.39,.37,-.28,.36,-.18)
      g.restore()
    }else{
      rect(g,edge,-.055,-.81,.11,.29)
      rect(g,'#f2f3ef',-.04,-.79,.034,.23)
    }
  }

  // One packed sheet per car. Each surface moves independently as the
  // car and camera rotate. Use 36 pixels per metre for small cars, then
  // upgrade once for close-ups instead of rebuilding as speeds fluctuate.
  const px=72
  let rows=0
  function plate(paint,top,bottom){
    const strip={paint,top,y:rows+1,h:Math.ceil((bottom-top)*px)}
    rows+=strip.h+2
    return strip
  }
  const chassis=plate(body,-2.75,1.75),cover=plate(engine,0,2.16)
  const driver=plate(cockpit,-.86,.43)
  const front=plate((g,c,d)=>aerofoil(g,c,d,false),-.05,1.06)
  const rear=plate((g,c,d)=>aerofoil(g,c,d,true),-.27,.76)
  const panels=[chassis,cover,driver,front,rear]
  function skin(c,d,view) {
    if(typeof document==='undefined')return null
    const key=[c.id,c.number,c.color,c.accent,occupant(c),d.front,d.rear,d.body,d.frontSide,d.rearSide,d.bodySide,d.engine>=.4,d.fire,d.leak>0,d.crush,d.broken].join('|')
    let entry=skins.get(c)
    const small=view&&view.center.k*(typeof D==='number'?D:1)<=px/2
    const scale=small && entry?.scale!==1 ? .5 : 1
    if(!entry || entry.key!==key || entry.scale!==scale){
      let image=entry?.image || document.createElement('canvas')
      image.width=px*3*scale
      image.height=Math.ceil(rows*scale)
      let b=image.getContext('2d')
      const m=deformation(d)
      b.lineJoin='round'
      for(const part of panels){
        b.setTransform(px*scale,0,0,px*scale,px*1.5*scale,(part.y-part.top*px)*scale)
        part.paint(b,c,d,m)
      }
      entry={key,image,scale,m}
      skins.set(c,entry)
    }
    return entry
  }

  function tire(g,wear,phase,rear,band) {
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
      rect(g,band,-.215,.27,.43,.067)
      if(wear>.03) {
        line(g,'#a19378',.039,-.13,-.37,-.17,.09,-.11,.23)
        if(wear>.35) line(g,'#bbb4a8',.055,.13,-.33,.038,-.08,.09,.34)
      }
    }
    g.restore()
  }

  // Lift a vertex by one metre in the car's local drawing coordinates.
  // Differentiate the road perspective along the height axis, then undo
  // the ground shear and car rotation already applied to the context.
  function rise({cam,center,rotation}) {
    const u=(center.x-cam.x)/cam.f,v=(center.y-cam.y)/cam.f
    const y=(v*cam.cr-cam.sr)*center.z/cam.cr
    const x=u*(cam.cr-cam.sr*y)
    const co=cos(rotation),si=sin(rotation)
    return {x:x*co+y*si,y:y*co-x*si}
  }

  // The wheel is a cylinder around its axle. Align the drawing space to
  // the projected tread, with the nearer hub facing positive X. The rubber
  // stays round when the steering changes or a wreck rotates sideways.
  function slick(g,x,y,rear,r,band,wear){
    const n=Math.sqrt(1+y*y),q=abs(x)/n
    const w=rear?.315:.28
    g.transform(x>0?-1:1,0,x*y/n,n,0,0)
    rect(g,edge,-w,-r,2*w,2*r)
    if(q>.045){
      g.save()
      g.scale(q,1)
      disc(g,edge,-w/q,0,r)
      g.restore()
    }
    const cut=q*r
    shape(g,'#1c222a',-w-.49*cut,-.855*r,w-.49*cut,-.855*r,
      w-cut,0,w-.6*cut,.8*r,-w-.6*cut,.8*r,-w-cut,0)
    shape(g,'#2c323c',-w-.56*cut,-.8*r,w-.56*cut,-.8*r,w-cut,0,-w-cut,0)
    shape(g,'#454d57',-w-.74*cut,-.65*r,w-.74*cut,-.65*r,
      w-.95*cut,-.28*r,-w-.95*cut,-.28*r)
    shape(g,band,-w+.035-.85*cut,.52*r,w-.035-.85*cut,.52*r,
      w-.035-.72*cut,.69*r,-w+.035-.72*cut,.69*r)
    if(wear>.03)line(g,'#b2a389',.042,-.06-cut,-.2,.057-cut,.025,-.051-cut,.19)
    if(wear>.35)line(g,'#968773',.052,.12-cut,-.11,.07-cut,.12)
    if(q>.045){
      g.translate(w,0)
      g.scale(q,1)
      disc(g,'#080b10',0,0,r)
      disc(g,band,0,0,r*.89)
      disc(g,'#11171d',0,0,r*.76)
      if(q>.25){
        disc(g,'#79828a',0,0,r*.62)
        disc(g,'#20242b',0,0,r*.51)
        disc(g,'#bfc4c7',0,0,.072)
      }
    }
  }

  function draw(g,c,time=0,view) {
    const d=c.d || clean
    const raised=view && view.cam.sr>0
    const {x,y}=raised?rise(view):{x:0,y:0}
    const atlas=skin(c,d,view)
    // Distant cars in a full grid can share their last rendered pose across
    // frames. Keep dynamic smoke and debris out of this cache. Near cars
    // always get continuous steering, perspective and suspension movement.
    if(atlas && view && view.center.z>1.10 && view.center.k<=17 && abs(x)<2.1 && abs(y)<4){
      const stamp=atlas.stamp
      const pose=[c.compound,Math.round((c.steer||0)*3),d.tires,d.suspension,d.floor,
        d.cut,d.electric>.1&&sin(time*27)>.24,c.wear?.some(v=>v>.77)].join('|')
      if(!stamp||stamp.pose!==pose||abs(stamp.x-x)>.13||abs(stamp.y-y)>.13){
        const image=stamp?.image||document.createElement('canvas')
        if(!stamp){image.width=168;image.height=288}
        const b=image.getContext('2d')
        b.setTransform(24,0,0,24,84,144)
        b.clearRect(-3.5,-6,7,12)
        paintCar(b,c,d,time,view,raised,x,y,atlas)
        atlas.stamp={pose,image,x,y}
      }
      g.drawImage(atlas.stamp.image,-3.5,-6,7,12)
      return
    }
    paintCar(g,c,d,time,view,raised,x,y,atlas)
  }
  function paintCar(g,c,d,time,view,raised,x,y,atlas){
    const band=compounds[c.compound]||compounds.medium
    const m=atlas?.m||deformation(d)
    const bend=i=>{
      const depth=d.crush?.[i<2?i:i+2]||0
      return max(d.suspension?.[i]||0,.57*depth+.26*max(0,depth-.14))
    }
    const setback=(i,bend)=>(i<2?1:-1)*(.4*bend+.35*max(0,bend-.14))
    const hub=bend=>1-.13*bend-.13*max(0,bend-.14)
    function panel(part,height,slope=0,offset=0){
      // Plane z = height + slope * localY, e.g. the tapered engine cover.
      g.save()
      g.transform(1,0,x*slope,1+y*slope,x*height,offset+y*height)
      if(atlas)g.drawImage(atlas.image,0,part.y*atlas.scale,atlas.image.width,part.h*atlas.scale,-1.5,part.top,3,part.h/px)
      else part.paint(g,c,d,m)
      g.restore()
    }
    function face(a,b,u,v,h,k,color){
      shape(g,color,a,b,u,v,u+x*k,v+y*k,a+x*h,b+y*h)
    }
    function spoiler(){
      if(d.rear>=1)return
      g.save()
      g.transform(1,m.tx*.67,0,1,m.tx,-m.ty)
      if(raised){
        for(const side of [-1,1]){
          const wear=side===d.rearSide?d.rear:0
          const end=side*span(true,wear)
          const z=.72,drop=wear>.16?-.17*wear*abs(end):0
          // Two pylons, dark back of the aerofoil and colored endplates.
          face(.12*side,2.33,.22*side,2.33,z,z,'#0a0e13')
          shape(g,edge,.5*x,2.57+.5*y,end+.5*x,2.57+.5*y+drop,
              end+z*x,2.57+z*y+drop,z*x,2.57+z*y)
          if(wear<.4){
            face(end,2.11+drop,end,2.65+drop,.72,.72,edge)
            face(end,2.28+drop,end,2.53+drop,.68,.68,c.color)
          }
        }
      }
      panel(rear,.72,0,2.09)
      g.restore()
    }
    function splitter(){
      if(d.front>=1)return
      g.save()
      g.transform(1,-m.dx*.8,0,1,m.dx,m.dy)
      panel(front,.20,0,-2.8)
      g.restore()
    }
    g.save()
    if(raised){
      // Cast the shadow toward a fixed point of the circuit, independent
      // of chase smoothing, and keep the four contact patches separate.
      const a=view.cam.rot-view.rotation
      const sx=.3*cos(a)-.18*sin(a),sy=.3*sin(a)+.18*cos(a)
      g.save()
      g.translate(sx,sy)
      if(m.lost)brokenPlan(g,m,'#05090c69',true)
      else shape(g,'#05090c69',m.dx-.33,-2.34+m.dy,m.dx+.33,-2.34+m.dy,.94-.31*m.r,-.19,
        .89-.24*m.r,1.21,m.tx+.47,2.55-m.ty,m.tx-.47,2.55-m.ty,-.89+.24*m.l,1.21,-.94+.31*m.l,-.19)
      if(d.rear<1)rect(g,'#05090c52',m.tx-span(true,d.rearSide===-1?d.rear:0),2.06-m.ty,1.12+span(true,d.rear),.58)
      g.restore()
      for(let i=0;i<4;i++)if(d.tires[i]<1){
        const angle=bend(i)
        rect(g,'#0008',(i%2?1:-1)*hub(angle)-.33+sx*.32,(i<2?-1.56:1.51)-.38+sy*.32+setback(i,angle),.67,.86)
      }
    }
    floor(g,m)
    if(d.floor>.04&&!m.noFloor){
      g.save()
      g.scale(d.bodySide||1,1)
      const tip=m.noTail?.66:1.24+.69*d.floor-.35*m.ty
      shape(g,edge,.64,.28,.99,.09,.93,.57,1.04,.75,.83,tip,.65,1.15)
      line(g,'#c2b4a4',.064,.93,.36,.91,.64,1,.77,.82,tip)
      if(d.floor>.3&&!m.noTail)line(g,'#9b8874',.067,.49,1.43-.38*m.ty,.28,2.27-m.ty,.54,2.45-m.ty)
      g.restore()
    }
    if(y>0)spoiler()
    if(y<=0)splitter()
    function wheel(i){
      const side=i%2?1:-1, back=i>=2, axle=back?1.51:-1.56
      const wear=max(d.tires[i],(c.wear?.[i]||0)-.42)
      g.save()
      if(back?m.noTail:m.noNose){
        // Torn wishbones end at the bulkhead. The old exposed wheel
        // hubs would float a full metre beyond the shortened chassis.
        g.translate(x*.21,y*.21)
        g.scale(side,back?-1:1)
        const end=[-.88,-1.09,-.72,-.86][i]
        line(g,edge,.099,.31,-.38,.66,end+.16,.75,end)
        line(g,'#aeb4b9',.04,.36,-.42,.68,end+.13,.75,end)
        if(i===0||i===3)line(g,'#ab6337',.045,.33,-.61,.47,end,.71,end-.05,.64,end+.14)
        g.restore()
        return
      }
      g.translate(x*.24,axle+y*.24)
      g.scale(side,1)
      const damage=bend(i),shift=setback(i,damage)
      if(wear>=1){
        g.translate(0,shift)
        line(g,edge,.105,.23,-.27,.64,-.06,.72,.23)
        line(g,'#bab6a9',.045,.31,.29,.68,.1)
        disc(g,'#322e2e',.68,.1,.15)
        disc(g,'#ff8044',.68,.1,.079)
        if(damage>.25){
          line(g,'#aea699',.079,.29,.24,.58,.39,.83,.3,1.01,.47)
          line(g,'#994b28',.051,.59,-.14,.73,-.27,.91,-.13,.83,.18)
        }
      } else {
        const arm=hub(damage)
        line(g,edge,.10,.19,-.36,arm-.14,shift,.24,.4)
        line(g,'#65717b',.036,.24,-.34,arm-.2,shift-.02)
        const kink=damage>.14?(back?1:-1)*damage*.26:-.22*damage
        line(g,carbon,.13,.2,0,.52,kink,arm-.12,shift)
        if(damage>.12)line(g,'#e3c4a1',.068,.29,.06,.52,kink,arm-.19,shift)
        if(damage>.39){
          // Buckled upper arm and exposed link, doubled back under the tire.
          line(g,edge,.117,.25,shift*.46,.61,kink,.8,kink*.4,arm,shift)
          line(g,'#bac2c1',.048,.25,shift*.46,.61,kink,.8,kink*.4,arm,shift)
        }
        const toe=1.03*damage+.5*max(0,damage-.14)
        const turn=(back?0:(c.steer||0)*.32)+side*(toe+.08*damage*sin(time*min(c.v||0,18)))
        g.scale(side,1)
        if(raised&&wear<.75){
          const radius=back?.375:.335,offset=radius-.24
          g.translate(side*arm+x*offset,shift+y*offset)
          g.rotate(turn)
          slick(g,x*cos(turn)+y*sin(turn),y*cos(turn)-x*sin(turn),back,radius,band,wear)
        }else{
          g.translate(side*arm,shift)
          g.rotate(turn)
          tire(g,wear,c.v>0?time*min(36,c.v*2):0,back,band)
        }
      }
      g.restore()
    }
    // In a side view the nearer wheels mask the bodywork.
    const nearSide=abs(x)>.7?(x<0?1:0):-1
    for(let i=0;i<4;i++)if(i%2!==nearSide)wheel(i)
    if(raised){
      const end=m.noTail?.63:1.47
      for(const side of [-1,1]){
        const outer=side*(missingPod(m,side)?.45:.86-.37*(side<0?m.l:m.r))
        if(m.noNose)face(.31*side,-.94,.39*side,-.67,.28,.36,carbon)
        else face(m.dx+.17*side,-2.58+m.dy,.39*side,-.67,.23+.066*m.dy,.36,carbon)
        face(outer,-.32,outer,.55,.38,.44,edge)
        face(outer,.55,.35*side,end,.44,.5,carbon)
        if(missingPod(m,side)){
          face(outer,-.32,side*.59,.07,.29,.18,'#39434d')
          face(side*.59,.07,outer,.51,.18,.35,'#212a32')
          face(outer,.23,side*.51,.49,.33,.09,c.color)
        }
      }
      face(-.35,end,.35,end,.5,.5,carbon)
      if(m.noNose){
        face(-.31,-.94,.31,-.94,.28,.28,edge)
        face(-.31,-.94,-.13,-1.04,.26,.1,'#4b565f')
        face(-.13,-1.04,.07,-.98,.1,.32,'#232b32')
        face(.07,-.98,.29,-.94,.32,.13,'#93673d')
      }
      if(m.noTail){
        for(let i=-2;i<=2;i++){
          const u=i*.13
          face(u,end,u+.07,end,.32,.42,i%2?'#555b63':'#323943')
        }
      }
    }
    // Tilt the sheared end up toward the halo. Otherwise a low chase
    // camera hides the exposed honeycomb directly behind the helmet.
    panel(chassis,m.twist?.34:.4,m.noNose?-.12:.066)
    const reverseCover=m.noTail&&y>0
    const coverHeight=m.twist?.43:.69
    if(reverseCover)panel(cover,coverHeight,-.151)
    if(raised){
      disc(g,edge,x*.4,-.12+y*.4,.47)
      face(-.42,-.12,.42,-.12,.59,.59,carbon)
    }
    panel(driver,m.twist?.56:.745)
    if(!reverseCover)panel(cover,coverHeight,-.151)
    if(nearSide>=0){wheel(nearSide);wheel(nearSide+2)}
    if(y>0)splitter()
    if(y<=0)spoiler()
    if(m.noTail){g.restore();return}
    g.transform(1,m.tx*.68,0,1,m.tx,-m.ty)
    const outage=d.fire || m.b>.76 || d.cut || d.electric>=1 || (d.electric>.1 && sin(time*27)>.24)
    if(raised){
      face(-.63,2.26,.63,2.26,.16,.16,edge)
      for(const side of [-1,1]){
        face(side*.25,2.51,side*.56,2.31,.24,.15,'#303944')
        line(g,'#79838d',.043,side*.32,2.34,side*.31+.18*x,2.29+.18*y)
      }
      g.translate(.12*x,.12*y)
      if(!outage)rect(g,'#ff2b2261',-.19,2.55,.38,.28)
    }
    rect(g,outage?'#251a21':'#ff3631',-.125,2.64,.25,.13)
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
    const age=c.retired||0
    const lost=d.broken||0,noTail=lost&8
    const flame=d.fire?max(0,min(1,(16-age)/11)):0
    const drain=noTail?max(0,1-age/6):1
    const steam=min(1,.75*(d.leak||0)+max(0,(d.heat||0)-.56)*1.55)*drain
    if(steam>0&&!d.fire){
      const side=d.bodySide||1
      const offset=(lost&(side<0?2:4))?.42:.76
      for(let i=0;i<9;i++){
        const k=(time*(.86+flow)+i/9)%1
        const x=side*(offset+k*(.84-.48*flow)+k*.41*sin(i*3.7+time*4))
        const y=.07+k*(flow*4.6-.95)+.21*sin(i*5)
        g.globalAlpha=alpha*(1-k)*(.25+.52*steam)
        disc(g,i%2?'#d5f6ff':'#fff',x,y,(.13+.61*k)*(.57+steam*.54))
      }
      g.globalAlpha=alpha
    }
    // Emitter offsets and phases are stable across frames, including a pause.
    if((d.engine>=.4&&drain>0)||d.fire){
      const intensity=d.fire ? .38+.62*flame : d.engine*drain
      const n=d.fire?7+Math.round(12*flame):11
      for(let i=n-1;i>=0;i--){
        const k=(time*(.55+flow*.7)+i/n)%1
        const x=k*(1.78*(1-flow)+sin(i*2.17+k*4)*1.02)
        const y=(noTail?.71:1.4)+k*(2.7+flow*5)+.22*cos(i*4)
        g.globalAlpha=alpha*(.82-k*.82)*intensity
        disc(g,d.fire ? (i%2?'#302c30':'#171a20') : (i%2?'#cdd0d2':'#a4a6aa'),x,y,(.38+k*.96)*intensity)
      }
      g.globalAlpha=alpha
    }
    if(flame>0){
      for(let i=0;i<7;i++){
        const k=(time*2+i/7)%1,x=sin(i*8.9)*.46
        const y=noTail?.54+.38*k:1.11+1.27*k
        const tip=x+.35*sin(i+time*14)+.5*(1-flow)
        const length=(.98+.41*sin(time*19+i*5)+flow*.43)*flame
        g.globalAlpha=alpha*(1-.55*k)*flame
        disc(g,'#ff4713',x,y,.35)
        shape(g,'#ff4915',x-.35,y,x+.38,y,tip,y+length)
        shape(g,'#ffb116',x-.24,y-.1,x+.24,y-.1,tip,y+length*.7)
        disc(g,'#fff2a0',x,y,.14)
      }
      g.globalAlpha=alpha*flame
      sparks(g,0,noTail?.82:2.18,time,6,'#ff792d')
      g.globalAlpha=alpha
    }
    if(d.electric>.14 && (d.cut || sin(time*9)>.76)){
      sparks(g,.32,.6,time,4,'#8addea')
      line(g,'#c8faff',.076,.13,.52,.51,.66,.35,.77,.74,.92)
    }
    if(c.v>2){
      if(d.floor>.04&&!c.gravel&&flow*(.3+d.floor)>.33+.24*sin(31*time)){
        sparks(g,(d.bodySide||1)*.57,noTail?.59:2.07,time,3+Math.round(9*d.floor),'#ffb233')
      }
      for(let i=0;i<4;i++)if(d.suspension?.[i]>.45&&d.tires[i]<1&&!c.gravel){
        sparks(g,(i%2?1:-1)*.78,i>1?1.85:-1.13,time+i,5,'#ff8128')
      }
      if(!noTail&&(d.drive>.42 || (d.rear>=1 && sin(time*6)>.23))) sparks(g,0,2.49,time,6,'#ff9a29')
      for(let i=0;i<4;i++) if(d.tires[i]>=.75&&!(lost&(i<2?1:8))){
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
    } else if(p.type==='nose'){
      // Striped nose cone with the fasteners ripped out at the wide end.
      shape(g,edge,-.18,-.7,.16,-.67,.29,.59,.09,.49,.03,.71,-.1,.55,-.28,.64)
      shape(g,p.color,-.15,-.62,.13,-.61,.25,.45,.05,.39,-.06,.57,-.24,.48)
      shape(g,'#fff9',-.14,-.61,-.07,-.61,-.12,.43,-.22,.46)
      shape(g,'#0811288c',.06,-.6,.13,-.61,.25,.45,.1,.4)
      rect(g,carbon,-.18,-.48,.36,.13)
      rect(g,p.accent||'#fff',-.07,-.3,.14,.48)
      line(g,'#bfc2ba',.043,-.26,.5,-.06,.59,.06,.4,.25,.47)
    } else if(p.type==='pod'){
      g.scale(p.side<0?-1:1,1)
      shape(g,edge,-.32,-.77,.19,-.83,.34,-.6,.3,.12,-.21,.84,-.15,.4,-.3,.21,-.2,-.25)
      shape(g,p.color,-.27,-.72,.17,-.78,.3,-.58,.27,.03,.08,-.17,-.07,-.08,-.22,-.31)
      shape(g,carbon,-.18,-.65,.11,-.69,.21,-.56,.12,-.42,-.16,-.47)
      line(g,'#fff9',.044,-.22,-.67,.12,-.71,.24,-.54)
      for(let i=0;i<4;i++)line(g,i%2?'#a8bec4':'#607078',.055,-.19,-.01+i*.11,.12,-.1+i*.11)
      shape(g,p.color,.28,-.15,.26,.1,-.16,.71,-.05,.36,.14,.19,.09,.05)
      line(g,'#cd844a',.051,-.18,-.22,-.22,.31,-.11,.38,-.26,.55)
      line(g,p.accent||'#fff',.07,-.2,-.28,.28,-.35)
    } else if(p.type==='tail'){
      // Split cowling around the cylinder banks and exhaust collectors.
      shape(g,edge,-.6,-.52,-.29,-.46,-.16,-.74,.12,-.56,.42,-.7,.61,-.37,
        .53,.22,.27,.32,.21,.73,-.23,.68,-.3,.33,-.62,.13)
      for(const side of [-1,1]){
        g.save();g.scale(side,1)
        shape(g,p.color,.03,-.49,.36,-.62,.53,-.42,.18,-.27,.09,-.16)
        rect(g,'#596570',.1,-.34,.2,.56)
        for(let i=0;i<5;i++){
          const y=-.33+i*.114
          line(g,i%2?'#a77f59':'#deb884',.066,.22,y,.43,y-.06,.5,y+.06,.27,.33)
        }
        line(g,'#91999d',.082,.52,.16,.18,.4,.11,.58)
        line(g,'#dee4e4',.036,.15,-.32,.15,.18)
        g.restore()
      }
      rect(g,carbon,-.105,-.4,.21,.72)
      rect(g,p.color,-.08,-.38,.16,.31)
      rect(g,'#626d72',-.13,.37,.26,.23)
      rect(g,edge,-.09,.48,.18,.14)
      line(g,'#b96b42',.049,-.52,-.5,-.63,-.65,-.45,-.71)
    } else if(p.type==='floor'){
      shape(g,edge,-.3,-.85,.12,-.55,.24,-.69,.3,.31,.08,.77,-.06,.61,-.24,.85)
      shape(g,'#29333c',-.24,-.72,-.02,-.51,.03,.51,-.19,.69)
      line(g,'#69757a',.038,-.26,-.77,-.2,.68)
      line(g,'#a58055',.072,.15,-.5,.18,.21,.04,.62)
      line(g,'#b9b9ab',.032,-.15,.72,-.06,.57,.07,.73,.17,.53)
    } else if(p.type==='arm'){
      line(g,edge,.099,-.34,-.38,.14,-.28,.36,.02,-.31,.37)
      line(g,'#a4b0b1',.031,-.32,-.4,.16,-.3,.37,.02,-.32,.35)
      disc(g,edge,.33,.03,.115)
      disc(g,'#aa8052',.33,.03,.062)
    } else if(p.type==='carbon'){
      if(p.index%2)g.scale(.62,1.3)
      shape(g,edge,-.19,-.15,.06,-.09,.2,-.17,.09,.12,-.17,.17,-.08,.03)
      shape(g,p.index%3?'#53606b':p.color,-.14,-.12,.04,-.05,.14,-.1,.07,.02)
    } else if(p.type==='panel'){
      shape(g,edge,-.62,-.26,-.16,-.43,.51,-.24,.25,.05,.6,.39,.09,.32,-.34,.46)
      shape(g,p.color,-.56,-.24,-.14,-.39,.45,-.22,-.06,.14,-.27,.34)
      shape(g,'#fff8',-.53,-.22,-.18,-.36,-.08,.09)
      line(g,'#c3b9ac',.062,.22,-.02,.39,.21,.09,.15,.19,.37)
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
