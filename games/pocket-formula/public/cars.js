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
    return c.walk||c.rescue?.body?'empty':c.helmetThrown?'hood':'helmet'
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

  // A stock car has a full-width shell around the tires. The door sills,
  // hood, deck and roof are separate planes so that the window posts stay
  // anchored to the body when the driver spins or the camera turns.
  const historic=typeof createHistoricArt==='function'&&createHistoricArt({rect,shape,line,disc,edge,raceNumber})
  const historicSpec=c=>c.livery>=100&&historic&&Roster.legend(c.livery)
  function stockShape(c,d){
    const spec=historicSpec(c),classic=spec?historic.profile(spec):null
    const m=deformation(d),[fl=0,fr=0,,,rl=0,rr=0]=d.crush||[]
    const cell=m.noNose&&m.noTail
    const half=cell?.91:1.12
    const width=side=>max(.68,half-(missingPod(m,side)?.36:.32*(side<0?m.l:m.r)))
    // The same stroke as contactHull. A hard offset hit pushes the
    // crossmember over and peels just the struck corner away.
    const tip=m.noNose?-1.10:-(classic?.length??2.54)+.90*m.f
    const end=m.noTail?1.06:2.52-.92*m.b
    const nose=m.noNose?0:(fl-fr)*.25,tail=m.noTail?0:(rl-rr)*.22
    const back=m.noTail?.96:min(classic?.back??1.62,end-.36)
    const w=(classic&&!m.noNose?classic.nose:half-.18)-.18*m.f,h=half-(spec?.body==='regal'?.04:.1)-.19*m.b
    const shoulder=tip+(classic&&!m.noNose?classic.corner*(1-.52*m.f):.23)
    const corner=(removed,crush)=>removed?half-.09:half-.18*crush
    // The exposed corner rails form an uneven perimeter on a bare cage.
    const plan=cell?[
      -.8,-1.02,-.47,-.93,-.18,-1.1,.45,-.96,.8,-1.09,
      half,-.62,width(1),-.26,width(1),.46,.85,.89,.51,.84,.36,1.06,-.19,.88,
      -.67,1.04,-.88,.78,-width(-1),.43,-width(-1),-.31,-half,-.62
    ]:[
      nose-w,tip,nose+w,tip,corner(m.noNose,fr),shoulder,
      half,-.82,width(1),-.18,width(1),.58,half,.96,corner(m.noTail,rr),end-.12,
      tail+h,end,tail-h,end,-corner(m.noTail,rl),end-.12,-half,.96,-width(-1),.58,
      -width(-1),-.18,-half,-.82,-corner(m.noNose,fl),shoulder
    ]
    const buckle=max(m.l,m.r),shift=.14*(m.l-m.r)+m.twist*.095
    const deck=.78-.08*max(m.f,m.b)-.07*buckle
    const drop=classic&&!m.noNose?classic.rake*(1-m.f):0
    return {...m,classic,drop,shoulder,half,width,tip,end,nose,tail,plan,back,w,h,buckle,shift,
      deck,crown:m.twist?1.02:(classic?.height??1.30)-.14*buckle,roof:min(classic?.roof??.74,half-.13)-.09*buckle,
      glass:min(.97,half-.055)-.10*buckle,roofBack:min(classic?.rear??.78,back-(classic?.spec.body==='regal'?.32:.38)),roofFront:m.noNose?-.47:classic?.front??-.39,
      glassFront:m.noNose?-.98:classic?.glass??-1.12,pattern:classic?-1:(c.livery??c.id??0)%8}
  }
  function stockAxle(d,m,i){
    const rear=i>1,fold=rear?m.b:m.f
    const bent=max(d.suspension?.[i]||0,d.crush?.[rear?i+2:i]||0)
    return (rear?1:-1)*(1.54-.35*bent-.15*fold)
  }
  // Black keyline and a narrow colored backplate keep the roof number
  // readable in a three-wide group at phone scale.
  function raceNumber(g,c,x,y,k,spec){
    g.save()
    g.translate(x,y)
    g.scale(.01*k,.01*k)
    g.transform(1,0,-.16,1,0,0)
    g.font='900 103px Arial, sans-serif'
    g.textAlign='center'
    g.textBaseline='middle'
    g.lineJoin='round'
    const label=String(c.number??'42')
    if(g.strokeText){
      g.lineWidth=spec?16:20;g.strokeStyle=spec?.outline||c.accent||'#ffd539';g.strokeText(label,-2,7,112)
      g.lineWidth=spec?9:13;g.strokeStyle=spec?.outline||'#08111c';g.strokeText(label,0,3,112)
    }
    g.fillStyle=spec?.ink||'#fffdef'
    g.fillText(label,0,3,112)
    g.restore()
  }
  function roofPaint(g,c,d,m){
    const w=m.roof,f=m.roofFront,b=m.roofBack
    const accent=c.accent||'#fff'
    shape(g,edge,-w+.1,f-.03,w-.1,f-.03,w+.04,f+.08,w+.04,b-.03,w-.04,b+.04,
      -w+.04,b+.04,-w-.04,b-.03,-w-.04,f+.08)
    shape(g,m.classic?historic.roofColor(m.classic.spec):c.color,-w+.08,f+.01,w-.08,f+.01,w,f+.1,w,b-.06,w-.06,b,-w+.06,b,-w,b-.06,-w,f+.1)
    if(m.classic)historic.roof(g,m.classic.spec,w,f,b)
    if(m.pattern%3===0)rect(g,accent,-.17,f+.02,.34,b-f-.03)
    if(m.pattern%3===1)shape(g,accent,-w,b-.05,.4,f+.02,w-.07,f+.02,-.28,b)
    if(m.pattern%3===2)rect(g,carbon,-w+.03,f+.04,2*w-.06,b-f-.06)
    for(const s of [-1,1]){
      const x=s*(w-.074)
      line(g,s>0?'#0e112daa':'#ffffff9e',.048,x,f+.06,x,b-.05)
      line(g,'#1b264d77',.019,x-s*.065,b-.17,x-s*.31,b-.17,x-s*.33,b-.04)
    }
    raceNumber(g,c,0,(f+b)*.5,min(w*1.4,b-f-.1),m.classic?.spec)
    if(m.buckle>.32||d.fire){
      g.save()
      g.scale(m.l>m.r?-1:1,1)
      const fold=.4*m.buckle
      shape(g,'#0d152299',w-.07,f,w-.12-fold,.14,w-.16,b-.03,w-.21,.36,w+.02,.18)
      line(g,'#eeefdf',.03,w-.06,f+.03,w-.12-fold,.14,w-.16,b-.03)
      if(d.fire){
        shape(g,'#251f1fe8',-w+.12,f,w-.04,f,w,.14,.34,f+.11,-.02,f+.3,-.31,f+.21,-w+.12,f+.28)
        line(g,'#826155',.055,-w+.09,f+.08,-.29,f+.15,.12,f+.07,.36,f+.13)
      }
      g.restore()
    }
    if(m.twist){
      shape(g,edge,w,b-.04,w-.45,b-.12,w-.11,b-.24,w-.24,b-.31,w+.11,b-.49)
      shape(g,accent,w+.08,b-.37,w-.16,b-.27,w-.02,b-.19,w-.35,b-.08,w,b+.07)
      line(g,edge,.084,-w+.05,b-.05,-.24,b-.3,-.11,b-.18,.28,b-.42,w,b-.32)
      line(g,'#f1f1e8',.035,-w+.03,b-.09,-.24,b-.34,-.11,b-.22,.28,b-.46,w,b-.36)
      // Rolled sheet metal reveals a short section of the upper cage.
      shape(g,edge,-w,f+.02,-.29,f+.08,-.41,f+.24,-.26,f+.35,-w,f+.49)
      line(g,'#87989f',.048,-w+.04,f+.36,-.36,f+.09)
      line(g,'#f9ecda',.03,-.29,f+.08,-.41,f+.24,-.26,f+.35,-w,f+.49)
    }
  }
  function hoodPaint(g,c,d,m){
    const stripe=m.pattern>=6?c.color:c.accent||'#fff'
    // Map each livery onto the remaining length of the crushed hood.
    const len=-m.tip-1.10
    g.save()
    g.transform(1,0,-m.nose,len,m.nose,m.tip)
    shape(g,'#121b3152',-.76,.04,.79,.04,.67,.95,-.66,.95)
    shape(g,c.color,-.72,.05,.72,.05,.62,.97,-.61,.97)
    if(m.pattern<2){
      const x=m.pattern?-.38:0
      rect(g,stripe,x-.26,0,.22,.94)
      rect(g,stripe,x+.04,0,.22,.94)
      line(g,edge,.035,x-.31,.05,x-.31,.87)
      line(g,edge,.035,x+.31,.05,x+.31,.87)
    }else if(m.pattern<4){
      if(m.pattern===3)g.scale(-1,1)
      shape(g,edge,-.92,.04,-.33,.04,.76,.93,.25,.93)
      shape(g,stripe,-.72,.04,-.21,.04,.8,.91,.48,.91)
      shape(g,stripe,-.92,.1,.14,.94,-.13,.94,-.92,.34)
    }else if(m.pattern<6){
      for(const s of [-1,1]){
        g.save();g.scale(s,1)
        shape(g,stripe,0,.17,.87,.49,.71,.74,0,.43)
        shape(g,edge,0,.42,.57,.68,.44,.77,0,.59)
        g.restore()
      }
      if(m.pattern===5)rect(g,carbon,-.21,.02,.42,.94)
    }else{
      shape(g,carbon,-.68,.05,.67,.05,.57,.91,-.57,.91)
      if(m.pattern===6){
        shape(g,stripe,-.4,.05,.03,.05,.29,.37,-.01,.37,.36,.86,-.31,.42,-.09,.42)
      }else for(let j=0;j<3;j++)shape(g,stripe,-.54+j*.35,.67,-.27+j*.35,.19,
          -.07+j*.35,.19,-.33+j*.35,.67)
    }
    g.restore()
    for(const s of [-1,1]){
      g.save();g.scale(s,1)
      const h=m.tip
      // Headlamp decals, hood pins, wheel arch flares and cooling louvers.
      const crush=d.crush?.[s<0?0:1]||0,t=m.w-.06+s*m.nose
      if(crush<.34&&d.front<1){
        shape(g,edge,t-.4,h+.04,t+.06,h+.03,1.08,h+.24,.85,h+.21)
        line(g,'#fffbe6',.066,t-.31,h+.09,t+.03,h+.09,1.01,h+.18)
        line(g,'#ffac39',.039,1.01,h+.23,1.03,h+.34)
      }
      shape(g,'#fff6',.83-.16*crush,h+.24,.98-.11*crush,h+.34,1.03,-.89,.80,-1.16)
      shape(g,'#10142061',.84-.09*crush,h+.22,.77,h+.34,.75,-1.20,.85,-1.13)
      for(let i=0;i<3;i++){
        const y=-1.22-i*.091
        line(g,carbon,.059,.24,y,.57,y-.048)
        line(g,'#ffffff92',.026,.24,y+.03,.57,y-.012)
      }
      disc(g,edge,.69,h+.29,.061);disc(g,'#e6e4db',.69,h+.29,.031)
      g.restore()
    }
    if(d.front<1)line(g,edge,.088,m.nose-m.w,m.tip,m.nose+m.w,m.tip)
    if(d.front>.05){
      g.save()
      g.scale(d.frontSide||1,1)
      line(g,edge,.052,.99,m.tip+.13,.75,m.tip+.43,.64,m.tip+.36,.39,m.tip+.49)
      line(g,'#eee9db',.033,1,m.tip+.17,.74,m.tip+.47,.6,m.tip+.41)
      g.restore()
    }
  }
  // Torn panels reveal the inner rail and radiator or the luggage floor.
  // Work from the damaged end inward so rear and front have matching seams.
  function stockFold(g,c,d,m,front){
    const removed=front?m.noNose:m.noTail,fold=front?m.f:m.b
    if(!removed&&fold<.12)return
    const start=front?m.tip:-m.end,toward=front?m.nose:m.tail
    const dir=toward?Math.sign(-toward):(front?d.frontSide:d.rearSide)||1
    g.save()
    g.scale(dir,front?1:-1)
    g.translate(0,start)
    if(removed){
      // The jagged firewall and the ends of the rails stay with the cage.
      const w=m.half
      rect(g,edge,-w,-.04,w*2,.34)
      for(const s of [-1,1]){
        g.save();g.scale(s,1)
        line(g,'#7e878e',.133,w-.14,.27,w-.33,.07,w-.25,-.036)
        line(g,'#e2e0d0',.038,w-.17,.27,w-.36,.07,w-.28,-.036)
        shape(g,c.color,w-.18,.34,w-.26,.19,w-.42,.1,w-.12,.13,w,.03,w-.08,.22)
        line(g,'#d58c55',.039,.07,.15,.32,.05,.42,.18,.6,.1)
        g.restore()
      }
      pleats(g,c.color,.04,.02,1.06,.31)
    }else{
      const reach=.22+.77*fold
      shape(g,edge,-reach,.06,.09,.24,.44,.07,.68,.18,.99,.07,
        1.05,.36,.67,.59,.24,.35,-.22,.46)
      pleats(g,c.color,.46-.36*fold,.013,.44+1.16*fold,.25+.24*fold)
      shape(g,c.color,.38,.23,.97,.09,.82,.36,1.06,.66,.58,.48)
      line(g,'#fff9',.046,.38,.23,.97,.09,.82,.36,1.06,.66)
      if(fold>.43){
        // Fold back the painted skin, leaving dark gaps between the ribs.
        shape(g,carbon,-.66,.11,-.08,.16,.03,.04,.4,.29,.2,.47,-.46,.36)
        for(let j=0;j<6;j++){
          const x=-.57+j*.136,y=j<3?.1+j*.04:.28-j*.028
          line(g,j%2?'#8b969e':'#525760',.09,x,y,x+.075,y+.17)
          line(g,'#dcdac8',.027,x-.038,y,x+.037,y+.17)
        }
        line(g,'#c38459',.043,-.76,.27,-.37,.38,-.17,.3,.14,.43,.64,.25)
        shape(g,c.color,-.82,.33,-.45,.34,-.17,.49,.09,.42,.31,.53,-.66,.61)
        line(g,'#f8eeda',.042,-.82,.33,-.45,.34,-.17,.49,.09,.42,.31,.53)
      }
    }
    g.restore()
  }
  function stockFlank(g,c,d,m,side){
    const w=m.width(side),fold=side>0?m.r:m.l
    if(missingPod(m,side)){
      shape(g,edge,w-.19,-.78,m.half+.02,-.84,m.half,.95,w-.24,.69)
      line(g,'#88909a',.08,w-.07,-.77,w+.08,-.59,w-.19,-.16,w+.06,.48,w-.08,.67)
      line(g,c.color,.09,w+.16,-.7,w+.03,-.4,w+.15,-.26,w,.13)
      return
    }
    line(g,side<0?'#fff9':'#141c2a88',.096,1.02,-.86,w-.05,-.12,w-.05,.55,1.01,.96)
    if(fold>.1||d.body>.17&&d.bodySide===side){
      line(g,carbon,.08,1,-.62,w-.15,-.47,w-.05,-.33,w-.18,.04,w,.39)
      line(g,'#c1c8cd',.038,1.04,-.58,w-.1,-.47,w,-.32,w-.12,.05,w+.04,.39)
    }
    if(fold>.32){
      shape(g,carbon,w-.02,-.6,w+.15,-.38,w-.08,.08,w+.14,.65,w-.16,.56,w-.26,.02)
      line(g,'#c9ced0',.057,w-.07,-.54,w+.02,-.35,w-.17,.05,w+.04,.32,w-.13,.56)
      line(g,'#cf9955',.031,w+.02,-.57,w-.18,-.21,w-.11,.12,w+.05,.39)
    }
  }
  function deckPaint(g,c,d,m){
    const paint=c.color,accent=c.accent||'#fff'
    shape(g,edge,...m.plan)
    g.save()
    g.scale(.97,.982)
    shape(g,paint,...m.plan)
    g.restore()
    if(!m.noNose){
      if(m.classic)historic.hood(g,c,d,m)
      else hoodPaint(g,c,d,m)
    }
    if(!m.noTail&&m.classic)historic.deck(g,c,m)
    // Lost wheels rip an opening in the fender. In plan view the outer
    // tire is otherwise fully enclosed by the stock car's wider shell.
    for(let i=0;i<4;i++){
      const wear=d.tires[i]
      if(wear<.75||(i<2?m.noNose:m.noTail))continue
      const rear=i>=2
      const axle=stockAxle(d,m,i)
      g.save()
      g.translate(0,axle)
      g.scale(i%2?1:-1,rear?-1:1)
      shape(g,edge,1.13,-.42,.91,-.31,.69,-.46,.74,.17,.54,.29,1.06,.38)
      line(g,'#dec9b0',.067,.72,-.27,1.04,-.16,.84,.1,1.07,.21)
      if(wear===1){
        line(g,'#616d78',.11,.76,.05,.97,-.02)
        disc(g,'#f18543',.88,.07,.092)
      }else{
        line(g,'#c1beb6',.05,.74,-.18,.69,.06,.84,.18)
      }
      g.restore()
    }
    if(!m.noTail&&!m.classic){
      const y=m.end
      shape(g,'#0e1b3375',-.98,m.back,.96,m.back,1.04,y-.08,-1.04,y-.08)
      shape(g,paint,-.74,m.back,.74,m.back,.84,y-.12,-.84,y-.12)
      shape(g,accent,-.86,y-.36,-.36,y-.36,.03,y-.1,-.43,y-.1)
      shape(g,accent,-.25,y-.36,.03,y-.36,.37,y-.1,.09,y-.1)
      for(const s of [-1,1]){
        line(g,'#fff9',.04,s*.88,m.back,s*.9,y-.11)
        line(g,edge,.102,s*.48,y-.067,s*.98,y-.067)
        line(g,'#fe454a',.061,s*.55,y-.067,s*.93,y-.067)
      }
    }
    for(const side of [-1,1]){
      g.save();g.scale(side,1)
      stockFlank(g,c,d,m,side)
      g.restore()
    }
    stockFold(g,c,d,m,true);stockFold(g,c,d,m,false)
    if(d.fire){
      g.save()
      g.translate(0,m.tip+.07);g.scale(1,max(.36,-m.tip-.88))
      shape(g,'#1c191be6',-.93,.33,-.48,.17,-.26,.32,.55,.06,.72,.48,.49,.71,.58,.88,
        -.12,.97,-.34,.78,-.82,.85,-.64,.51)
      shape(g,'#0b0c0e',-.76,.4,.32,.14,.55,.54,-.17,.87,-.34,.63)
      line(g,'#8a6550',.052,-.78,.41,-.47,.38,-.17,.57,.03,.44,.47,.51)
      g.restore()
    }
  }
  function doorPaint(g,c,d,m){
    if(m.classic)return historic.door(g,c,m.classic.spec)
    const accent=c.accent||'#fff'
    rect(g,c.color,-1.10,-.35,2.20,.70)
    rect(g,'#061a3f72',-1.1,-.35,2.2,.7)
    rect(g,'#09111d',-1.10,.25,2.20,.12)
    shape(g,accent,-1.10,.23,-.57,.15,1.10,-.35,1.1,-.07,-.34,.23)
    line(g,'#ffffff80',.044,-1.1,-.34,1.1,-.34)
    raceNumber(g,c,.09,0,.62)
    for(let j=0;j<3;j++)rect(g,j===1?accent:'#f3f5eb',.71,-.25+.134*j,.24,.079)
    line(g,carbon,.036,-.98,.16,-.66,.16)
  }
  function fascia(g,c,d,m){
    if(m.classic)return historic.face(g,m.classic.spec,true)
    const w=1.12
    rect(g,edge,-w,-.37,2*w,.74)
    rect(g,c.color,-w,-.30,2*w,.46)
    rect(g,'#06112482',-w,-.30,2*w,.46)
    if(!m.noTail){
      rect(g,edge,-w,-.24,2*w,.22)
      for(const s of [-1,1]){
        line(g,'#b52637',.113,s*.38,-.13,s*.97,-.13)
        line(g,'#ff6c55',.035,s*.44,-.16,s*.91,-.16)
      }
      line(g,edge,.065,-.44,.07,.44,.07)
      for(let i=-3;i<=3;i++)rect(g,'#505561',i*.21-.026,.18,.052,.16)
    }
  }
  function intake(g,c,d,m){
    if(m.classic&&d.front<1)return historic.face(g,m.classic.spec,false)
    const w=1.12
    rect(g,edge,-w,-.37,2*w,.74)
    if(d.front===1){
      for(let j=-4;j<=4;j++){
        rect(g,'#4a5360',j*.2-.05,-.27,.12,.5)
        rect(g,'#a3aba7',j*.2-.05,-.27,.04,.39)
      }
      line(g,c.color,.09,-1,.08,-.68,.2,-.44,.14,.23,.28,.49,.13,.75,.15,1,.04)
      return
    }
    rect(g,c.color,-w,-.34,2*w,.53)
    rect(g,'#1418225f',-w,-.34,2*w,.53)
    shape(g,edge,-.66,.22,-.49,-.15,.49,-.15,.66,.22)
    for(let i=0;i<3;i++)rect(g,'#343c48',-.48,-.09+.094*i,.96,.034)
    for(const s of [-1,1]){
      line(g,edge,.18,s*.49,-.24,s*1.06,-.17)
      line(g,'#fff1c7',.089,s*.58,-.25,s*1,-.19)
      line(g,carbon,.12,s*.79,.06,s*1,.09)
    }
  }
  // Draw the cockpit as a frustum. The glass is an inclined plane,
  // never a second top-down outline laid over the windscreen.
  function greenhouse(g,c,d,m,x,y,face){
    const left=x*m.deck,right=x*m.crown+m.shift
    const toe=y*m.deck,top=y*m.crown
    const a=m.glassFront+toe,b=m.back+toe,u=m.roofFront+top,v=m.roofBack+top
    const w=m.glass,r=m.roof
    // A dark interior under the windscreen prevents road showing at the
    // steepest camera angles and between two adjacent antialiased panes.
    shape(g,edge,left-w,a,left+w,a,left+w,b,left-w,b)
    for(const s of [-1,1]){
      const near=left+s*w,far=right+s*r
      if(s*(near-far)*face<=0)continue
      shape(g,c.color,near,a,far,u,far,v,near,b)
      shape(g,edge,near,a+.16,far,u+.07,far,v-.085,near,b-.19)
      const x1=near+.14*(far-near),x2=near+.83*(far-near)
      const y1=a+.19+.14*(u-a),y2=u+.07+.17*(a-u)
      shape(g,'#213145',x1,y1,x2,y2,x2,v-.13+.17*(b-v),x1,b-.25+.14*(v-b))
      line(g,'#88a6bb',.028,near,a+.16,far,u+.07)
      line(g,carbon,.1,near,toe+.39,far,top+.33)
      line(g,carbon,.067,near,b-.19,far,v-.085)
      if(missingPod(m,s)){
        line(g,'#bdc7c8',.071,x1,b-.28+.14*(v-b),x2,y2)
        line(g,'#78848b',.082,x1,y1,x2,v-.13+.17*(b-v))
        line(g,c.color,.043,near,b-.12,near,toe+.22,far,top+.37)
      }
      if(s===-1&&abs(x)>.36){
        // Driver net on the left and a visible helmet when occupied.
        const seatX=(x1+x2)*.5,seatY=(toe+top)*.5-.09
        if(occupant(c)!=='empty'&&(!m.classic||y<=.2)){
          disc(g,edge,seatX,seatY,.22)
          disc(g,c.helmetThrown?'#edf1ee':(helmets[c.number==='42'?5:c.id%6]||'#3b96ff'),seatX,seatY,.18)
          line(g,carbon,.076,seatX-.12,seatY-.07,seatX+.09,seatY-.12)
        }
        for(let i=0;i<4;i++)line(g,'#030a12a1',.031,x1,toe+.24-i*.18,x2,top+.24-i*.18)
      }
    }
    // Connect corresponding points on the windshield and upper frame.
    for(const front of [true,false]){
      const lo=front?a:b,hi=front?u:v
      if((front?hi-lo:lo-hi)*face<=0)continue
      const hue=front?'#213751':'#162337'
      shape(g,edge,left-w,lo,left+w,lo,right+r,hi,right-r,hi)
      const pt=(side,f)=>[left+(right-left)*f+side*(w+(r-w)*f),lo+(hi-lo)*f]
      shape(g,hue,...pt(-.9,.08),...pt(.9,.08),...pt(.91,.90),...pt(-.91,.90))
      shape(g,front?'#557996':'#304e69',...pt(-.9,.11),...pt(-.65,.11),...pt(.24,.89),...pt(-.47,.89))
      shape(g,front?'#a2c8d8':'#57738f',...pt(-.52,.11),...pt(-.41,.11),...pt(.37,.89),...pt(.26,.89))
      const broken=front?m.noNose:m.noTail
      if(broken){
        // With an end torn away, black gaps and the cage replace
        // the intact window reflection above that bulkhead.
        shape(g,edge,...pt(-.94,.06),...pt(.91,.08),...pt(.67,.38),...pt(.9,.54),
          ...pt(.52,.93),...pt(-.16,.85),...pt(-.43,.94),...pt(-.91,.65))
        for(const s of [-1,1]){
          line(g,'#647381',.093,...pt(s*.74,.06),...pt(-s*.62,.92))
          line(g,'#aeb8bd',.032,...pt(s*.71,.06),...pt(-s*.65,.92))
        }
        line(g,'#d3d7d7',.04,...pt(-.91,.64),...pt(-.43,.94),...pt(-.18,.84),...pt(.3,.92))
      }
      if(front&&(!m.classic||y>.2||x<=.36)){
        const [xx,yy]=pt(-.43,.53)
        const seat=occupant(c)
        g.save();g.translate(xx,yy);g.scale(1,min(1.22,abs(hi-lo)*.98))
        disc(g,'#09121f',0,0,.244)
        if(seat==='empty'){
          line(g,'#435568',.058,-.13,-.13,-.03,.11,.13,-.13)
        }else{
          disc(g,seat==='hood'?'#edf1ee':(helmets[c.number==='42'?5:c.id%6]||'#3b96ff'),0,0,.185)
          line(g,'#f3f3ea',.048,-.02,-.16,-.02,.17)
          line(g,edge,.078,-.15,-.06,0,-.1,.15,-.06)
        }
        g.restore()
      }
      for(const s of [-1,1]){
        line(g,carbon,.044,...pt(s*(front?.13:.45),.08),...pt(s*(front?.13:.45),.95))
        line(g,c.color,.072,...pt(s,0),...pt(s,1))
      }
      line(g,'#ffffff85',.04,...pt(-.91,.07),...pt(.91,.07))
      if((front?m.f:m.b)>.41||m.twist){
        const side=front?d.frontSide||1:d.rearSide||1
        line(g,'#dbeaf6',.028,...pt(.84*side,.02),...pt(.44*side,.36),...pt(.58*side,.48),...pt(.13*side,.86))
        line(g,'#90afc2',.029,...pt(.44*side,.36),...pt(.22*side,.23),...pt(-.32*side,.53))
        if(!broken&&(front?m.f:m.b)>.66){
          shape(g,'#0a1018',...pt(.76*side,.12),...pt(.18*side,.32),...pt(.53*side,.57),...pt(.72*side,.46))
          line(g,'#c9dce5',.026,...pt(-.63*side,.07),...pt(-.34*side,.49),...pt(.24*side,.32),...pt(-.14*side,.87))
        }
      }
    }
  }
  function underbody(g,d,m){
    shape(g,'#14191f',...m.plan)
    for(const s of [-1,1]){
      g.save();g.scale(s,1)
      line(g,'#414852',.15,.62,m.tip+.12,.58,m.end-.06)
      line(g,'#727779',.042,.65,m.tip+.12,.61,m.end-.06)
      if(!m.noNose){
        line(g,'#a68a6b',.103,.25,m.tip+.31,.39,-.81,.38,-.39,.7,-.09)
        line(g,'#57453a',.06,.23,m.tip+.31,.37,-.81,.36,-.39,.68,-.09)
      }
      for(let i=s>0?1:0;i<4;i+=2){
        if(i>1?m.noTail:m.noNose)continue
        const axle=stockAxle(d,m,i)
        line(g,'#9399a0',.075,.51,axle-.28,1,axle,.49,axle+.21)
        if(d.tires[i]===1)continue
        rect(g,edge,.8,axle-.37,.31,.74)
        rect(g,'#30373d',.84,axle-.31,.16,.62)
      }
      line(g,'#545b62',.092,.55,-.74,-.56,.72)
      g.restore()
    }
    rect(g,'#3b444c',-.15,-.85,.3,1.69)
    if(!m.noFloor){
      rect(g,carbon,-.69,-.82,1.38,1.7)
      for(const s of [-1,1])line(g,'#706e6b',.062,.51*s,-.73,.51*s,.73)
    }
    if(!m.noTail)rect(g,'#672524',-.43,m.end-.46,.86,.35)
  }
  // A compressed panel folds upward and doubles over on itself. The
  // ridge rises with the collapsing rail instead of shrinking as a decal.
  function buckledSheet(g,c,d,m,x,y,front){
    if(front?m.noNose:m.noTail)return
    const fold=front?m.f:m.b
    if(fold<.28)return
    const dir=front?1:-1,side=front?d.frontSide||1:d.rearSide||1
    const h=(fold-.28)*.65,peakX=x*h*side,peakY=y*h*dir
    const start=front?m.tip:-m.end,w=.24+.49*fold
    g.save()
    g.translate(x*m.deck,dir*start+y*m.deck)
    g.scale(side,dir)
    const ridge=[-w+peakX,.16+peakY,-.14+peakX,.29+peakY,.39+peakX,.14+peakY,.81+peakX,.21+peakY]
    shape(g,edge,-w,.06,...ridge,.84,.03,.36,.22)
    shape(g,'#5e676d',-w,.06,...ridge,.87,.23,.39,.18)
    shape(g,d.fire&&front?'#352824':c.color,-w,.48,...ridge,.72,.37,.27,.32,-.23,.55)
    shape(g,'#141a277a',-.14+peakX,.29+peakY,.39+peakX,.14+peakY,.27,.32,-.23,.55)
    line(g,edge,.041,-w,.48,...ridge,.72,.37)
    line(g,'#f1ebdc',.031,...ridge)
    g.restore()
  }
  // Rotate the transverse and up vectors around the car's long axis.
  // Project those vectors onto the current camera plane, then resolve
  // height relative to the projected floor for the ordinary panel painter.
  function rollPose(roll,m,x,y,pivot=.6){
    const cs=cos(roll.angle),sn=sin(roll.angle)
    const a=cs-x*sn,b=-y*sn
    const floor=max(0,m.half*abs(sn)+(cs>0 ? pivot : m.crown-pivot)*abs(cs)-pivot)
    const height=max(floor,roll.lift)+pivot*(1-cs)
    const scale=abs(a)<.003?(a<0?-.003:.003):a
    const riseX=(sn+x*cs)/scale
    return {scale,b,x:-pivot*sn+x*height,y:y*height,riseX,riseY:y*cs-b*riseX}
  }
  function stockCar(g,c,d,time,view,x,y,atlas,roll){
    const m=atlas?.m||stockShape(c,d)
    const z=m.deck
    const outline=m.plan,edgeCount=outline.length
    function tile(part){
      if(atlas)g.drawImage(atlas.image,0,part.y*atlas.scale,atlas.image.width,part.h*atlas.scale,
        -1.5,part.top,3,part.h/px)
      else part.paint(g,c,d,m)
    }
    g.save()
    // Ground shadow plus the shaded strip connecting each visible lower
    // sill to its raised flank. Reuse the deck outline for crushed ends.
    const angle=view?view.cam.rot-view.rotation:0
    g.save()
    g.translate(.28*cos(angle)-.16*sin(angle),.28*sin(angle)+.16*cos(angle))
    let face=1
    if(roll){
      g.scale(abs(cos(roll.angle))+.51*abs(sin(roll.angle)),1)
      g.globalAlpha*=1/(1+.55*roll.lift)
    }
    if(!c.jumpZ||roll)shape(g,'#05090c78',...outline)
    g.restore()
    if(roll){
      const pose=rollPose(roll,m,x,y)
      g.transform(pose.scale,pose.b,0,1,pose.x,pose.y)
      x=pose.riseX;y=pose.riseY
      face=Math.sign(pose.scale)
    }
    const dx=x*z,dy=y*z
    shape(g,edge,...outline)
    if(face<0){
      g.save();g.translate(x*m.crown+m.shift,y*m.crown);tile(stockRoof);g.restore()
      greenhouse(g,c,d,m,x,y,face)
    }
    if(dx||dy){
      for(let i=0;i<edgeCount;i+=2){
        const j=(i+2)%edgeCount
        const l=outline[i],a=outline[i+1],r=outline[j],b=outline[j+1]
        if(((r-l)*dy-(b-a)*dx)*face<=0)continue
        const left=a===m.tip?z-m.drop:z,right=b===m.tip?z-m.drop:z
        const lx=l+x*left,ly=a+y*left,rx=r+x*right,ry=b+y*right
        shape(g,edge,l,a,r,b,rx,ry,lx,ly)
        const torn=(m.noTail&&a>.54&&b>.54)||(m.noNose&&a<-.54&&b<-.54)
        const end=m.classic&&(a<-.7&&b<-.7||a>.9&&b>.9)
        const spec=m.classic?.spec
        const paint=end?historic.endColor(spec,a>0):c.color
        shape(g,torn?'#393f47':paint,l+dx*.21,a+dy*.21,r+dx*.21,b+dy*.21,rx,ry,lx,ly)
        if(end&&spec.id==='stp'&&a!==b)shape(g,spec.accent,l+dx*.22,a+dy*.22,r+dx*.22,b+dy*.22,rx,ry,lx,ly)
        shape(g,'#0013377d',l+dx*.21,a+dy*.21,r+dx*.21,b+dy*.21,rx,ry,lx,ly)
      }
    }
    if(abs(x)>.025){
      const side=x*face<0?1:-1
      const w=m.width(side)
      g.save()
      g.transform(0,-side,-x*z/.78,-y*z/.78,side*w+x*z*.5,y*z*.5+.04)
      if(!missingPod(m,side)){
        tile(stockDoor)
        if((side<0?m.l:m.r)>.23){
          shape(g,edge,-.49,-.31,-.13,-.08,.53,-.23,.35,.03,.82,.28,-.27,.17)
          line(g,'#a5abb7',.059,-.36,-.22,-.13,-.08,.44,-.17,.32,.01,.54,.21)
          line(g,c.color,.051,-.61,.01,-.08,.09,.25,.08)
        }
      }else{
        rect(g,edge,-.79,-.36,1.58,.72)
        line(g,'#889498',.078,-.81,-.34,.78,.29,-.72,.34,.78,-.29)
        line(g,'#dcb867',.052,-.81,.22,-.32,.08,.17,.26,.64,.17)
      }
      g.restore()
      for(const rear of [false,true]){
        if(rear?m.noTail:m.noNose)continue
        const i=(side>0?1:0)+(rear?2:0),wear=d.tires[i]
        const bent=max(d.suspension?.[i]||0,d.crush?.[rear?i+2:i]||0)
        const axle=stockAxle(d,m,i)
        const height=wear>=.75?.22:.365
        // Actual circles in the vertical (wheel) plane. The fender
        // conceals the tread and exposes the hub on the nearer side.
        g.save()
        g.transform(side*.22*bent,-side,-x-side*.18*bent,-y,side*(1.125-.11*bent)+x*height,axle+y*height)
        disc(g,edge,0,0,.403)
        if(wear===1){
          disc(g,'#694e3c',0,0,.194)
          disc(g,'#df8738',0,0,.104)
          line(g,'#a5b0bb',.051,-.24,.06,.05,.14,.17,.31)
        }else{
          if(wear>.74)g.scale(1,.62)
          disc(g,carbon,0,0,.347)
          disc(g,'#e7b341',0,0,.31)
          disc(g,edge,0,0,.278)
          disc(g,m.classic?historic.wheelColor(m.classic.spec):'#7d8796',0,0,.222)
          disc(g,'#1c232f',0,0,.167)
          disc(g,'#c7caca',0,0,.067)
        }
        g.restore()
      }
    }
    if(abs(y)>.025){
      const tail=y*face<0
      g.save()
      const width=tail?m.h:m.w,height=tail?z:z-m.drop
      g.transform((tail?1:-1)*width/1.12,0,-x*height/.78,-y*height/.78,
        (tail?m.tail:m.nose)+x*height*.5,(tail?m.end:m.tip)+y*height*.5)
      if(tail?m.noTail:m.noNose){
        rect(g,edge,-1.12,-.28,2.24,.56)
        pleats(g,c.color,0,-.24,1.94,.43)
        for(const s of [-1,1]){
          line(g,'#92999b',.085,s*.88,.3,s*.75,.11,s*.94,-.24)
          line(g,'#d9dbcf',.04,s*.91,.31,s*.79,.11,s*.98,-.23)
        }
        line(g,'#b06a39',.044,-.89,.16,-.5,.06,-.24,.21,.27,.08,.42,.28,.78,.09)
      }else{
        tile(tail?stockRear:stockFront)
        if(tail&&c.pedal<-.12&&!d.fire&&!d.cut&&m.b<.65){
          for(const s of [-1,1]){
            line(g,'#ff2828',.163,s*.39,-.13,s*.98,-.13)
            line(g,'#ffc889',.063,s*.42,-.13,s*.95,-.13)
          }
        }
        const fold=tail?m.b:m.f
        if(fold>.17){
          const side=tail?d.rearSide||1:-(d.frontSide||1)
          g.scale(side,1)
          const reach=.55*fold
          shape(g,edge,.95,.25,.36-reach,.13,.57-reach,-.03,.75-reach,-.31,1.09,-.16)
          pleats(g,c.color,.76-reach*.6,-.31,.51+reach,.51)
          line(g,'#ebe9db',.036,1.1,-.25,.89,-.34,.53,-.11,.18,.06)
        }
      }
      g.restore()
    }
    if(face<0){underbody(g,d,m);g.restore();return}
    g.save();g.translate(dx,dy)
    if(m.drop&&atlas){
      // Project the nose as a second, sloping plane. Both slices meet
      // at the fender shoulders and sample the same painted panel.
      const joint=m.shoulder,k=m.drop/(joint-m.tip),p=stockDeck
      const cut=(joint-p.top)*px,scale=atlas.scale
      g.drawImage(atlas.image,0,(p.y+cut)*scale,atlas.image.width,(p.h-cut)*scale,
        -1.5,joint,3,(p.h-cut)/px)
      if(1+y*k>0){
        g.translate(0,joint);g.transform(1,0,x*k,1+y*k,0,0)
        g.drawImage(atlas.image,0,p.y*scale,atlas.image.width,cut*scale,-1.5,-cut/px,3,cut/px)
      }
    }else tile(stockDeck)
    g.restore()
    if(m.f>.28||m.b>.28)buckledSheet(g,c,d,m,x,y,y<=0)
    greenhouse(g,c,d,m,x,y,face)
    g.save();g.translate(x*m.crown+m.shift,y*m.crown);tile(stockRoof);g.restore()
    if(m.f>.28||m.b>.28)buckledSheet(g,c,d,m,x,y,y>0)
    if(m.twist){
      // A separated roll cage keeps its roof and recognizable number.
      // Broken windshield rails fold over the exposed window net.
      g.save()
      g.translate(dx,dy);g.scale(m.twist,1)
      shape(g,edge,-.88,-.83,-.67,-1.09,-.52,-.72,-.33,-.81,-.57,-.32)
      line(g,'#bac4c9',.058,-.91,-.86,-.65,-1.04,-.54,-.75,-.35,-.8)
      line(g,carbon,.081,.08,.78,.48,.63,.59,1.03,.89,.91,.78,1.07)
      line(g,'#ba6733',.046,.19,.77,.47,.72,.61,1.08,.75,.98)
      g.restore()
    }
    if(!m.noTail&&d.rear<1&&m.classic?.spec.body==='superbird'){
      historic.wing(g,c,d,m,x,y)
    }else if(!m.noTail&&d.rear<1){
      const end=m.end-.10
      const h=(m.classic?.lip??.206)*(1-.5*m.b)
      const x0=m.tail+dx,y0=end+dy
      for(const side of [-1,1]){
        const bend=side===d.rearSide?d.rear:0
        const w=side*(bend>.65?.44:m.h),tip=end+.12*bend
        shape(g,edge,x0,y0,x0+w,tip+dy,x0+w+x*h,tip+dy+y*h,x0+x*h,y0+y*h)
        line(g,'#070b10',.136,x0+x*h,y0+y*h,x0+w+x*h,tip+dy+y*h)
        line(g,c.accent||'#fff',.053,x0+x*h,y0+y*h-.017,x0+w+x*h,tip+dy+y*h-.017)
      }
    }
    g.restore()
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
  // The two classes reuse the same atlas budget, never both at once.
  const formulaRows=rows
  rows=0
  const stockDeck=plate(deckPaint,-2.71,2.71),stockRoof=plate(roofPaint,-.56,.87)
  const stockDoor=plate(doorPaint,-.44,.44),stockRear=plate(fascia,-.41,.41)
  const stockFront=plate(intake,-.41,.41)
  const stockPanels=[stockDeck,stockRoof,stockDoor,stockRear,stockFront]
  function skin(c,d,view) {
    if(typeof document==='undefined')return null
    const openings=c.stock&&d.tires.map(t=>t===1?2:t>=.75?1:0)
    const key=[c.stock,c.livery,openings,c.stock&&d.suspension,c.id,c.number,c.color,c.accent,occupant(c),
      d.front,d.rear,d.body,d.frontSide,d.rearSide,d.bodySide,
      d.engine>=.4,d.fire,d.leak>0,d.crush,d.broken].join('|')
    let entry=skins.get(c)
    const small=view&&view.center.k*(typeof D==='number'?D:1)<=px/2
    const scale=small && entry?.scale!==1 ? .5 : 1
    if(!entry || entry.key!==key || entry.scale!==scale){
      let image=entry?.image || document.createElement('canvas')
      image.width=px*3*scale
      image.height=Math.ceil((c.stock?rows:formulaRows)*scale)
      let b=image.getContext('2d')
      const m=c.stock?stockShape(c,d):deformation(d)
      b.lineJoin='round'
      for(const part of c.stock?stockPanels:panels){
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

  // When the floor projects edge-on, the side elevation still occupies
  // the full height of the survival cell, intake and halo.
  function formulaFlank(g,c,m,x,y,side){
    g.save()
    g.transform(0,1,x,y,side*.37,0)
    const nose=m.noNose?-.77:-2.52+m.dy,tail=m.noTail?.58:2.31-m.ty
    shape(g,edge,nose,.1,nose,.24,-.64,.41,-.29,.48,.24,.53,tail,.29,tail,.04,-.55,.04)
    shape(g,c.color,nose,.17,nose,.23,-.62,.38,.24,.46,tail,.26,tail,.15,-.55,.12)
    if(!m.noTail)shape(g,c.color,.23,.4,.38,.83,.55,.81,tail,.22,tail,.17)
    line(g,edge,.1,-.68,.34,-.53,.68,-.17,.78,.21,.77,.37,.54)
    line(g,c.color,.047,-.64,.32,-.53,.68,-.17,.78,.21,.77,.37,.54)
    if(occupant(c)!=='empty')disc(g,c.helmetThrown?'#edf1ee':helmets[c.number==='42'?5:c.id%6]||'#f57d3b',-.07,.585,.157)
    if(!missingPod(m,side)){
      shape(g,edge,-.31,.11,-.34,.39,.4,.5,tail,.18,tail,.09)
      shape(g,c.color,-.02,.39,.41,.47,tail,.17,.44,.21)
      line(g,c.accent||'#fff',.047,-.05,.38,.41,.43,tail,.16)
    }
    if(!m.noNose&&c.d.front<1)shape(g,edge,nose-.26,.07,nose-.23,.36,nose+.24,.25,nose+.26,.09)
    if(!m.noTail&&c.d.rear<1){
      line(g,edge,.074,tail-.21,.19,tail,.66)
      rect(g,c.color,tail-.22,.48,.51,.24)
    }
    g.restore()
  }

  // Use the same lifted wing, tire and cockpit planes in a roll. The
  // ground shadow stays under the frame, even as the skid plank faces up.
  function formulaRoll(g,c,d,time,view,x,y,atlas,roll){
    const m=atlas?.m||deformation(d)
    const half=m.noNose&&m.noTail?.58:1.28
    const pose=rollPose(roll,{half,crown:.92},x,y,.42)
    g.save()
    g.globalAlpha*=1/(1+.6*roll.lift)
    g.scale(abs(cos(roll.angle))+.39*abs(sin(roll.angle)),1)
    brokenPlan(g,m,'#05090c78',true)
    g.restore()
    g.save()
    g.transform(pose.scale,pose.b,0,1,pose.x,pose.y)
    paintCar(g,c,d,time,view,true,pose.riseX,pose.riseY,atlas,pose)
    if(pose.scale<0){
      brokenPlan(g,m,'#18212a',false)
      const top=m.noNose?-.79:-2.28+m.dy,bottom=m.noTail?.6:2.2-m.ty
      const nose=m.noNose?0:m.dx,tail=m.noTail?0:m.tx
      line(g,'#997657',.26,nose,top,0,-.46,0,.44,tail,bottom)
      line(g,'#d3ac72',.11,nose,top,0,-.46,0,.44,tail,bottom)
      for(const side of [-1,1]){
        line(g,'#4b5a66',.06,nose+side*.18,top,side*.32,-.5,side*.32,.49,tail+side*.24,bottom)
        if(!m.noFloor)line(g,'#4b5a66',.11,side*.77,-.21,side*.69,m.noTail?.42:.91)
      }
      for(const v of [-.58,0,.51])disc(g,'#28323c',0,v,.079)
      if(d.floor>.25)line(g,'#cbcbc0',.052,-.29,-.39,-.11,.15,-.32,.21,.03,.52)
    }
    g.restore()
  }

  // A short tube frame, live rear axle and a little air-cooled motor.
  // The raised planes share the car's projection but the driver remains
  // visible above the side pods, even in a low chase camera.
  function kart(g,c,d,time,view,x,y,roll){
    const m=deformation(d),paint=c.color,accent=c.accent||'#ebf5fc'
    const turn=c.steer||0,small=view&&view.center.k<11
    const pose=roll&&rollPose(roll,{half:.76,crown:c.occupied?1.04:.51},x,y,.26)
    const inverted=pose&&pose.scale<0
    const front=m.noNose?-.4:-1.12+.32*m.f,back=m.noTail?.44:1.1-.3*m.b
    const near=pose?pose.riseX*pose.scale:x
    const sideView=pose&&abs(pose.scale)<.64
    g.save()
    g.lineJoin=g.lineCap='round'
    // Anchor shadows on the road in a roll. Detached corners lose their
    // own contact patches rather than leaving a full rectangular shadow.
    const sun=view?view.cam.rot-view.rotation:0
    g.save()
    g.translate(.135*cos(sun)-.09*sin(sun),.135*sin(sun)+.09*cos(sun))
    if(roll){
      g.globalAlpha*=1/(1+.62*roll.lift)
      g.scale(abs(cos(roll.angle))+.39*abs(sin(roll.angle)),1)
    }
    shape(g,'#03081489',-.38,front,.38,front,.56,-.15,.56,.3,.35,back,-.35,back,-.56,.3,-.56,-.15)
    g.restore()
    if(pose){
      g.transform(pose.scale,pose.b,0,1,pose.x,pose.y)
      x=pose.riseX;y=pose.riseY
    }
    const pt=(u,v,z)=>[u+x*z,v+y*z]
    function wheel(i){
      const side=i%2?1:-1,rear=i>1
      if(rear?m.noTail:m.noNose)return
      const damage=max(d.suspension?.[i]||0,d.crush?.[i<2?i:i+2]||0)
      const wear=max(d.tires[i],(c.wear?.[i]||0)-.42)
      const axle=(rear?.65:-.63)+(rear?-1:1)*(.21*damage+.08*(rear?m.b:m.f))
      const hub=side*(.59-.137*damage),z=wear>=.75?.125:rear?.21:.18
      const target=pt(hub,axle,z)
      line(g,edge,.089,...pt(.18*side,rear?.68:-.62,.14),...target)
      line(g,'#a9b3b6',.03,...pt(.18*side,rear?.68:-.62,.16),...target)
      if(!rear)line(g,carbon,.049,...pt(.18*side,-.39,.16),...target)
      if(wear>=1){
        disc(g,'#933b20',...target,.112)
        disc(g,'#fe953b',...target,.066)
        return
      }
      const angle=(rear?0:.46*turn)+side*damage*(.93+.12*sin(time*18))
      if(!pose)rect(g,'#020a1190',hub-.147,axle-.17,.32,.41)
      g.save()
      g.translate(...target)
      g.rotate(angle)
      if(wear>=.75){
        g.scale(.49,.35)
        tire(g,wear,time*min(31,c.v||0),rear,'#eac536')
      }else{
        g.scale(.51,.51)
        slick(g,x*cos(angle)+y*sin(angle),y*cos(angle)-x*sin(angle),rear,z/.51,'#fdd354',wear)
      }
      g.restore()
    }
    function bumper(rear){
      if(rear?m.noTail||d.rear>=1:m.noNose||d.front>=1)return
      const v=rear?back:front,s=rear?1:-1
      const twist=(rear?m.tx:m.dx)*.41
      g.save()
      g.translate(twist,v)
      g.transform(1,-s*twist,0,s,0,0)
      const low=[x*.064,s*y*.064],high=[x*.245,s*y*.245]
      shape(g,edge,low[0]-.61,low[1],low[0]+.61,low[1],high[0]+.61,high[1],high[0]-.61,high[1])
      g.translate(...high)
      shape(g,edge,-.69,-.19,-.66,-.05,-.57,.03,.57,.03,.66,-.05,.69,-.19,.27,-.24,-.27,-.24)
      shape(g,paint,-.62,-.16,-.53,-.02,.53,-.02,.62,-.16,.28,-.21,-.28,-.21)
      line(g,'#fff9',.027,-.57,-.137,-.3,-.184,.29,-.184)
      for(const j of [-1,1]){
        line(g,accent,.08,.44*j,-.16,.36*j,-.03)
        if(rear){
          const braking=c.pedal<-.12&&!d.fire&&!d.cut
          line(g,braking?'#ff382f':'#a42626',.087,.24*j,-.066,.36*j,-.066)
          if(braking)line(g,'#ffe19a',.038,.24*j,-.066,.36*j,-.066)
        }
      }
      if(abs(twist)>.08)line(g,edge,.046,-.36,-.18,-.24,-.06,-.31,-.04,-.23,.02)
      if(rear&&y<-.49&&!inverted){
        // The driver hides the nose plate in chase view. A second one
        // sits upright between the lights on the back of the bumper.
        g.transform(1,0,-x,-y,-x*.04,-y*.04)
        if(!small){
          rect(g,edge,-.227,-.148,.454,.296)
          rect(g,'#ffdf65',-.195,-.116,.39,.232)
          g.save()
          g.scale(.003,.003)
          g.font='900 98px Arial, sans-serif'
          g.textAlign='center'
          g.textBaseline='middle'
          g.fillStyle=edge;g.fillText(String(c.number??'42'),0,5,120)
          g.restore()
        }
        if(c.pedal<-.12&&!d.fire&&!d.cut)for(const j of [-1,1]){
          disc(g,'#f22b2759',j*.391,0,.177)
          rect(g,'#f43626',j*.391-.115,-.058,.23,.116)
          rect(g,'#ffefac',j*.391-.09,-.023,.18,.046)
        }
      }
      g.restore()
    }
    function pod(side){
      const wear=side<0?m.l:m.r
      g.save()
      g.scale(side,1)
      const w=.71-.19*wear
      if(missingPod(m,side)){
        line(g,'#a7a59d',.044,.32+x*side*.14,-.13+y*.14,.54+x*side*.17,-.2+y*.17,.48+x*side*.21,.03+y*.21)
      }else{
        const uv=(a,b,z)=>[a+side*x*z,b+y*z]
        shape(g,edge,...uv(.36,-.31,.06),...uv(w,-.28,.06),...uv(w,.35,.06),...uv(.32,.32,.06))
        shape(g,'#1d2830',...uv(w,-.28,.06),...uv(w,.35,.06),...uv(w,.35,.31),...uv(w,-.28,.31))
        g.translate(side*x*.31,y*.31)
        shape(g,edge,.32,-.31,w-.08,-.34,w,-.23,w,.34,.27,.35)
        shape(g,paint,.35,-.27,w-.07,-.29,w-.04,-.19,w-.04,.3,.31,.31)
        shape(g,accent,.35,-.15,w-.04,.03,w-.04,.16,.33,-.04)
        line(g,'#fff9',.03,.414,-.25,w-.09,-.25,w-.074,-.19)
        if(wear>.15)line(g,'#2b2523',.045,w,-.12,.41,-.05,w,.05,.4,.18)
      }
      g.restore()
    }
    function motor(){
      if(m.noTail)return
      g.save()
      g.translate(0,.63-m.b*.2)
      shape(g,edge,...pt(-.37,.18,.13),...pt(.39,.18,.13),...pt(.39,.18,.45),...pt(-.37,.18,.45))
      g.translate(x*.45,y*.45)
      rect(g,edge,-.38,-.19,.78,.4)
      rect(g,d.fire?'#393233':'#ab3331',-.34,-.16,.32,.34)
      disc(g,'#171c21',-.183,0,.124)
      disc(g,'#d2d7cb',-.183,0,.052)
      if(!small){
        for(let j=0;j<4;j++)rect(g,d.fire?'#70554c':'#99a8ae',.05,.115-j*.082,.296,.04)
        line(g,'#d98746',.038,-.07,-.025,.08,-.19,.29,-.16)
      }
      line(g,edge,.102,-.3,.081,-.38,.232,-.24,.26,-.03,.26)
      line(g,'#6f7e85',.055,-.3,.081,-.38,.232,-.24,.26,-.03,.26)
      g.restore()
    }
    function driver(){
      const lean=turn*.083,head=pt(lean,.11,.79)
      // Chunky racing overalls, bent elbows and fists that follow the wheel.
      for(const side of [-1,1]){
        const foot=pt(.146*side,-.55,.175),knee=pt(.19*side,-.255,.36)
        line(g,edge,.21,...pt(.108*side,.01,.17),...knee,...foot)
        line(g,paint,.124,...pt(.108*side,.01,.17),...knee,...foot)
      }
      line(g,edge,.43,...pt(0,.19,.24),...pt(lean,.125,.57))
      line(g,paint,.36,...pt(0,.19,.24),...pt(lean,.125,.57))
      disc(g,edge,...pt(0,-.23,.46),.211)
      disc(g,'#39414e',...pt(0,-.23,.46),.143)
      for(const side of [-1,1]){
        const hand=pt(side*.172,-.23,.46-.061*side*turn)
        const elbow=pt(side*.284+lean,.023,.415),shoulder=pt(side*.155+lean,.12,.534)
        line(g,edge,.183,...shoulder,...elbow,...hand)
        line(g,paint,.115,...shoulder,...elbow,...hand)
        disc(g,accent,...hand,.077)
      }
      if(sideView){
        g.save()
        g.transform(0,1,x,y,(near<0?1:-1)*.176,0)
        const shoulder=[.14,.51],elbow=[.02,.38],hand=[-.23,.46]
        line(g,edge,.336,.21,.21,...shoulder)
        line(g,paint,.25,.21,.21,...shoulder)
        line(g,edge,.152,...shoulder,...elbow,...hand)
        line(g,accent,.086,...shoulder,...elbow,...hand)
        disc(g,edge,...hand,.075)
        g.restore()
      }
      g.save()
      g.translate(...head)
      // Undo roll foreshortening for the spherical helmet, including
      // the instant the axle is exactly edge-on to the camera.
      if(pose)g.transform(1/pose.scale,-pose.b/pose.scale,0,1,0,0)
      const rot=view?.rotation||0
      g.rotate(-rot)
      g.scale(1,1/(view?.cam.cr||1))
      g.rotate(rot)
      if(c.helmetThrown){
        disc(g,edge,0,0,.184)
        disc(g,'#edf1ee',0,0,.148)
        line(g,'#72808b',.018,0,.136,0,-.137)
      }else{
        const color=helmets[c.number==='42'?5:(c.ownerId??c.id)%helmets.length]||'#ff7b44'
        disc(g,edge,0,0,.247)
        disc(g,color,0,0,.211)
        disc(g,'#07152b66',0,.057,.159)
        disc(g,color,-.019,-.027,.171)
        line(g,edge,.096,0,-.167,0,.191)
        line(g,accent,.056,0,-.17,0,.175)
        const facing=-cos(rot)*(view?.cam.sr||0)
        if(facing>-.75){
          const visor=-.119*(1-max(0,facing))
          line(g,'#041524',.11,-.127,visor+.023,0,visor-.019,.127,visor+.023)
          line(g,'#8aebfb',.035,-.109,visor+.023,0,visor-.012,.092,visor+.018)
        }
        disc(g,'#fffc',-.101,-.083,.045)
      }
      g.restore()
    }
    const nearSide=abs(near)>.54?(near<0?1:0):-1
    if(y<=0)bumper(false)
    else bumper(true)
    for(let i=0;i<4;i++)if(i%2!==nearSide)wheel(i)
    const nose=m.noNose?front:front+.13,tail=m.noTail?back:back-.18
    shape(g,edge,-.265,nose,.265,nose,.45,-.22,.45,.39,.265,tail,-.265,tail,-.45,.39,-.45,-.22)
    for(const side of [-1,1]){
      line(g,'#929da5',.059,...pt(side*.2,nose,.12),...pt(side*.35,-.02,.12),...pt(side*.21,tail,.12))
      pod(side)
    }
    // Black bucket, raised back and a steering column remain after parking.
    shape(g,'#1d2530',...pt(-.31,.27,.12),...pt(.31,.27,.12),...pt(.27,.34,.5),...pt(-.27,.34,.5))
    line(g,'#637382',.05,...pt(-.252,.33,.5),...pt(.252,.33,.5))
    line(g,'#9ca6ab',.06,...pt(0,-.5,.13),...pt(0,-.23,.46))
    if(!m.noNose){
      g.save()
      g.translate(.27*m.dx+x*.32,-.65+.26*m.f+y*.32)
      shape(g,edge,-.3,-.27,.3,-.27,.219,.229,-.219,.229)
      shape(g,paint,-.249,-.216,.249,-.216,.179,.181,-.179,.181)
      if(!small)raceNumber(g,c,0,-.031,.296)
      g.restore()
    }
    if(sideView){
      g.save()
      g.transform(0,1,x,y,(near<0?1:-1)*.26,0)
      rect(g,carbon,front,.04,back-front,.14)
      line(g,'#bac3c8',.03,front,.09,back,.09)
      if(!m.noNose&&d.front<1)shape(g,paint,front,.07,front,.22,-.33,.41,-.34,.25)
      if(!m.noTail)rect(g,d.fire?'#393233':'#ab3331',.44,.16,.35,.244)
      g.restore()
    }
    if(y>0)motor()
    if(c.occupied)driver()
    else{
      disc(g,edge,...pt(0,-.23,.46),.178)
      disc(g,'#434c55',...pt(0,-.23,.46),.09)
      line(g,'#435568',.06,...pt(-.18,.3,.49),...pt(0,.02,.17),...pt(.18,.3,.49))
    }
    if(y<=0)motor()
    if(y<=0)bumper(true)
    else bumper(false)
    if(inverted){
      if(!m.noFloor)rect(g,'#212a31',-.3,nose,.6,tail-nose)
      else rect(g,'#2b3137',-.22,-.36,.44,.69)
      for(const side of [-1,1])line(g,'#a4a9a9',.051,side*.21,nose,side*.3,-.15,side*.27,tail)
      line(g,'#974323',.061,-.19,nose,.24,.18,-.17,tail)
      line(g,'#617483',.07,.19,nose,-.24,.18,.17,tail)
    }
    if(nearSide>=0){wheel(nearSide);wheel(nearSide+2)}
    if(c.horn>0&&!d.out){
      for(const side of [-1,1])for(let i=-1;i<=1;i++){
        const a=pt(.83*side,-.31+.11*i,.4)
        const b=pt((1.12+.11*sin(18*c.horn))*side,-.31+.26*i,.4)
        line(g,edge,.111,...a,...b)
        line(g,'#ffdd52',.059,...a,...b)
      }
    }
    g.restore()
  }

  // Basis vectors in the camera's road plane. The nose is -Y, so the
  // horizontal spin axis for a diagonal dodge is (forward, right, 0).
  // Turn once about that axis, then apply the normal bank and pitch.
  // Independent Euler spins would cancel at the midpoint of a diagonal.
  function flightAxes(c,x,y,roll,progress=c.flip){
    const bank=(c.bank||0)+(roll?.angle||0),pitch=c.pitch||0
    const cb=cos(bank),sb=sin(bank),cp=cos(pitch),sp=sin(pitch)
    const ax=cb-x*cp*sb,ay=-(sp+y*cp)*sb
    const bx=-x*sp,by=cp-y*sp
    const zx=sb+x*cp*cb,zy=(sp+y*cp)*cb
    if(!progress||progress>=1)return {ax,ay,bx,by,zx,zy}
    const u=c.flipY||0,v=c.flipX||0
    const norm=Math.hypot(u,v)||1
    const a=(u||v?u:1)/norm,b=v/norm
    const t=2*PI*progress,cc=cos(t),ss=sin(t)
    const A=cc+a*a*(1-cc),B=cc+b*b*(1-cc),C=a*b*(1-cc)
    return {
      ax:A*ax+C*bx-b*ss*zx,ay:A*ay+C*by-b*ss*zy,
      bx:C*ax+B*bx+a*ss*zx,by:C*ay+B*by+a*ss*zy,
      zx:(b*ax-a*bx)*ss+cc*zx,zy:(b*ay-a*by)*ss+cc*zy
    }
  }
  function cometShadow(g,c,time){
    const z=(c.z||0)+(c.breaks?.[0]?.roll?Damage.roll(c)?.lift||0:0)
    g.save()
    if(c.pilot){
      const {x,y,z}=c.pilot
      disc(g,z>2?'#05091c42':'#05091c88',x,-y,.48)
    }
    if(c.burst){g.restore();return}
    g.globalAlpha*=1/(1+.36*z)
    if(c.flip){
      // The outline of a projected box has three pairs of parallel edges.
      const {ax,ay,bx,by,zx,zy}=flightAxes(c,0,0)
      const axes=[[.83*ax,.83*ay],[1.55*bx,1.55*by],[.52*zx,.52*zy]]
      let x=0,y=0
      for(const a of axes){
        if(a[1]<0){a[0]*=-1;a[1]*=-1}
        x-=a[0];y-=a[1]
      }
      axes.sort(([a,b],[d,e])=>b*d-a*e)
      g.beginPath();g.moveTo(x,y)
      for(const sign of [2,-2])for(const [u,v] of axes)g.lineTo(x+=u*sign,y+=v*sign)
      g.closePath();g.fillStyle='#020815a1';g.fill()
    }else shape(g,'#020815a1',-.55,-1.57,.55,-1.57,.84,-1.19,.84,1.23,.53,1.54,-.53,1.54,-.84,1.23,-.84,-1.19)
    // A pair of low dust fans widens as the jets lift off.
    if(c.boosting&&z<1.8){
      for(const side of [-1,1])for(let i=0;i<6;i++){
        const t=(time*2.5+i/6)%1
        g.globalAlpha=.42*(1-z/1.8)*(1-t)
        disc(g,c.gravel?'#eab37b':'#d1e2ee',side*(.41+t*(1.3+.3*sin(i))),1.1+t*2.6,.13+t*.53)
      }
    }
    g.restore()
  }

  // Height follows the beach ball's perspective division, even when the
  // car is directly over its own shadow in the flat camera.
  function liftAircraft(g,view,x,y,z){
    if(!z)return
    const scale=view?1/max(.35,1-z*view.center.k*view.cam.cr/view.cam.f):1
    g.translate(x*z*scale,y*z*scale)
    g.scale(scale,scale)
  }
  function comet(g,c,d,time,view,x,y,roll){
    if(c.burst)return
    const m=deformation(d),paint=c.color,accent=c.accent||'#eee'
    const hot=c.boosting&&!d.out,small=view&&view.center.k<10
    // Rotate the chassis about its centre of mass. X is the axle, Y
    // points aft, Z points up. Each projected plane survives an edge-on
    // turn without dividing by a vanishing width.
    const {ax,ay,bx,by,zx,zy}=flightAxes(c,x,y,roll)
    const side=bx*zy-by*zx,aft=zx*ay-zy*ax,roof=ax*by-ay*bx
    const nose=m.noNose?-.63:-1.58+.52*m.f,tail=m.noTail?.57:1.54-.48*m.b
    const lamp=c.occupied&&!d.out?(c.pedal<-.15?'#ffec8f':'#ff313d'):'#77192b'
    const at=(u,v,h)=>[ax*u+bx*v+zx*h,ay*u+by*v+zy*h]
    const panel=(color,...coords)=>{
      g.fillStyle=color
      g.beginPath()
      for(let i=0;i<coords.length;i+=3){
        const u=coords[i],v=coords[i+1],h=coords[i+2]
        const a=ax*u+bx*v+zx*h,b=ay*u+by*v+zy*h
        if(i)g.lineTo(a,b)
        else g.moveTo(a,b)
      }
      g.closePath();g.fill()
    }
    g.save()
    liftAircraft(g,view,x,y,(c.z||0)+(roll?.lift||0))
    if(c.flip){
      // Trace the rear wing tips through their actual arc for a brief
      // afterglow. The streaks fade before the next wheel contact.
      const alpha=g.globalAlpha
      g.lineCap='round'
      for(let i=0;i<6;i++){
        const f=c.flip-i*.026
        if(f<=0)break
        const previous=flightAxes(c,x,y,roll,max(0,f-.026)),now=flightAxes(c,x,y,roll,f)
        for(const s of [-1,1]){
          const tip=r=>[.8*s*r.ax+1.48*r.bx+.5*r.zx+.48*x,.8*s*r.ay+1.48*r.by+.5*r.zy+.48*y]
          const a=tip(previous),b=tip(now)
          g.globalAlpha=alpha*(1-i/6)*min(1,(1-c.flip)*7)
          line(g,'#28cfff88',.21,...a,...b)
          line(g,'#d0ffff',.071,...a,...b)
        }
      }
      g.globalAlpha=alpha
    }
    g.translate(.48*(x-zx),.48*(y-zy))
    g.lineJoin='round'
    function wheel(i){
      const rear=i>1,s=i%2?1:-1
      if(rear?m.noTail:m.noNose)return
      const damage=d.suspension?.[i]||0
      const angle=(rear?0:.42*(c.steer||0))+damage*s*.67,co=cos(angle),si=sin(angle)
      const radius=d.tires[i]===1?.14:d.tires[i]>.74?.2:.3
      const v=rear?min(.96,tail-.24):max(-.97,nose+.24)
      const [ox,oy]=at(s*(.71-.15*damage),v,radius)
      const hx=ax*co+bx*si,hy=ay*co+by*si,tx=bx*co-ax*si,ty=by*co-ay*si
      const eye=side*co+aft*si,depth=aft*co-side*si,len=Math.hypot(depth,roof)||1
      const dx=radius*(roof*tx-depth*zx)/len,dy=radius*(roof*ty-depth*zy)/len
      const half=.145
      g.save();g.translate(ox,oy)
      g.transform(hx,hy,dx,dy,0,0)
      rect(g,edge,-half,-1,2*half,2)
      rect(g,'#313b48',-half+.03,-.76,.22,.66)
      rect(g,'#151b22',-.023,-.93,.046,1.86)
      g.restore()
      if(abs(eye)<.04)return
      for(const face of [-1,1]){
        const offset=(eye>0?1:-1)*face*half
        g.save()
        g.transform(tx,ty,zx,zy,ox+hx*offset,oy+hy*offset)
        disc(g,edge,0,0,radius)
        if(face>0){
          disc(g,d.tires[i]===1?'#dfa047':accent,0,0,radius*.74)
          disc(g,'#222837',0,0,radius*.6)
          if(!small)disc(g,hot?'#7dffff':'#bfccd0',0,0,.069)
        }
        g.restore()
      }
    }
    function thrusters(){
      if(m.noTail)return
      for(const s of [-1,1]){
        const a=.34*s
        // Stepped exhaust bells have an illuminated ceramic liner.
        panel('#637486',a-.21,tail-.44,.54,a+.21,tail-.44,.54,a+.19,tail+.05,.51,a-.19,tail+.05,.51)
        if(aft>.01){
          g.save()
          g.transform(ax,ay,zx,zy,...at(a,tail+.05,.34))
          disc(g,edge,0,0,.212)
          disc(g,hot?'#59f5ff':'#a2b2c4',0,0,.171)
          disc(g,hot?'#efffff':'#131e31',0,0,.135)
          if(c.occupied&&!d.out)disc(g,'#5defef',0,0,.066)
          g.restore()
        }
        if(!hot)continue
        const length=(c.jet?2.2+min(1,c.v/58)*1.7:1.73)+.25*sin(time*29+s)+.19*sin(time*57)
        if(c.jet&&c.v>44&&!c.flip){
          const reach=(c.v-44)*.43
          line(g,'#54dfff66',.09,...at(.79*s,tail,.97),...at(.87*s,tail+reach,.86))
        }
        for(const [color,f] of [['#4975ff9c',1.35],['#26deff',1],['#f3ffff',.6]]){
          const r=.18*f
          panel(color,a-r,tail,.35,a+r,tail,.35,a+.74*r,tail+.47,.18,
            a,tail+length*f,c.jet?.31:-.38*f,a-.74*r,tail+.47,.18)
        }
      }
    }
    // The wing passes behind the cabin in the second half of a somersault.
    function wing(){
      if(m.noTail||d.rear>=1)return
      for(const s of [-1,1]){
        const u=s*.58
        panel(carbon,u,tail-.49,.55,u,tail-.18,.55,u,tail-.14,.96,u,tail-.32,.96)
        panel(paint,.79*s,tail-.52,.7,.79*s,tail-.38,1.12,.79*s,tail,1.12,.79*s,tail,.73)
      }
      panel(edge,-.81,tail-.42,.94,.81,tail-.42,.94,.81,tail,.97,-.81,tail,.97)
      panel(paint,-.75,tail-.35,.96,.75,tail-.35,.96,.75,tail-.07,1,-.75,tail-.07,1)
      line(g,accent,.053,...at(-.77,tail-.04,1),...at(.77,tail-.04,1))
    }
    const wingBehind=aft+.5*roof<0
    if(wingBehind)wing()
    if(aft<=0)thrusters()
    const near=abs(side)>.28?(side>0?1:0):-1
    for(let i=0;i<4;i++)if(i%2!==near)wheel(i)
    panel(edge,-.58,nose,.13,.58,nose,.13,.71,nose+.27,.13,.71,tail,.13,-.71,tail,.13,-.71,nose+.27,.13)
    for(const s of [-1,1]){
      const w=s*.707
      panel(carbon,w,nose+.22,.1,w,nose+.22,.4,w,-.58,.58,w,tail-.25,.61,w,tail,.11)
      if(side*s>0){
        panel(paint,w,-.67,.54,w,.66,.57,w,.48,.26,w,-.46,.17)
        panel(accent,w,-.53,.17,w,.46,.26,w,.62,.43,w,-.05,.26)
        panel(edge,w,.09,.41,w,.57,.53,w,.4,.29)
      }
    }
    if(aft>=0){
      panel(carbon,-.71,tail,.1,.71,tail,.1,.71,tail,.59,-.71,tail,.59)
      panel(paint,-.72,tail,.52,.72,tail,.52,.64,tail,.68,-.64,tail,.68)
      if(!m.noTail)line(g,lamp,c.pedal<-.15?.11:.062,...at(-.62,tail,.59),...at(.62,tail,.59))
    }else{
      panel(edge,-.6,nose,.1,.6,nose,.1,.6,nose,.39,-.6,nose,.39)
      if(!m.noNose)line(g,'#c7f9ff',.056,...at(-.55,nose,.31),...at(.55,nose,.31))
    }
    if(roof>0){
      panel(paint,-.6,nose,.38,.6,nose,.38,.71,-.58,.59,.71,tail,.61,-.71,tail,.61,-.71,-.58,.59)
      if(!m.noNose){
        panel(accent,-.15,nose,.38,.15,nose,.38,.34,-.61,.59,-.34,-.61,.59)
        panel(edge,-.4,nose+.19,.45,0,nose+.34,.5,.4,nose+.19,.45,0,nose+.5,.54)
      }
      for(const s of [-1,1]){
        panel(s>0?'#0b1b3e6e':'#ffffff70',.56*s,nose,.39,.71*s,nose+.27,.42,.73*s,tail,.57,.6*s,tail,.63)
        if(!m.noNose)line(g,'#d4ffff',.063,...at(.32*s,nose+.07,.4),...at(.61*s,nose+.15,.44))
        panel(accent,.52*s,.43,.6,.64*s,.09,.6,.62*s,tail,.61,.43*s,tail,.61)
      }
    }
    // Faceted blue glass runs from the hood through the raised canopy.
    for(const s of [-1,1]){
      const end=s<0?max(nose,-.86):min(tail,.85),cap=.31*s
      if(s*aft+.93*roof>0){
        panel(edge,-.57,end,.57,.57,end,.57,.39,cap,1.06,-.39,cap,1.06)
        panel('#214067',-.5,end,.6,.5,end,.6,.334,cap,1.04,-.334,cap,1.04)
        panel('#5a99b9',-.45,end,.6,-.15,end,.6,.14,cap,1.04,-.16,cap,1.04)
        line(g,'#c2f7fd',.033,...at(-.06,end,.61),...at(.24,cap,1.04))
      }
      if(s*side+.36*roof>0){
        panel(edge,.58*s,-.85,.57,.58*s,.85,.57,.39*s,.31,1.06,.39*s,-.31,1.06)
        panel('#307594',.56*s,-.67,.64,.56*s,.57,.64,.4*s,.22,1.02,.4*s,-.26,1.02)
        line(g,paint,.062,...at(.57*s,.43,.61),...at(.39*s,.06,1.05))
      }
    }
    if(roof>.02){
      g.save()
      g.transform(ax,ay,bx,by,...at(0,0,1.065))
      rect(g,edge,-.405,-.336,.81,.672)
      rect(g,paint,-.37,-.31,.74,.62)
      if(!small)raceNumber(g,c,0,0,.61)
      g.restore()
    }
    if(aft>0)thrusters()
    if(!wingBehind)wing()
    if(roof<0){
      panel('#202936',-.61,nose,.09,.61,nose,.09,.61,tail,.09,-.61,tail,.09)
      // Battery tray, protective rails and twin cooling vanes are visible
      // through the bottom half of the flip, including a flat camera.
      if(roof<-.14){
        g.save()
        g.transform(ax,ay,bx,by,...at(0,0,.07))
        rect(g,edge,-.42,-.52,.84,1.04)
        for(let i=0;i<5;i++)rect(g,'#47576a',-.35,-.45+i*.19,.7,.12)
        for(const s of [-1,1]){
          line(g,'#8397a5',.087,s*.49,nose,s*.4,0,s*.52,tail)
          line(g,'#ff8832',.05,s*.33,-.45,s*.33,.36,s*.21,.51)
          if(!m.noTail){
            rect(g,edge,s*.29-.13,.73,.26,.57)
            rect(g,hot||c.flip?'#41e3fc':'#8397a5',s*.29-.08,.84,.16,.39)
          }
        }
        g.restore()
      }
    }
    if(near>=0){wheel(near);wheel(near+2)}
    g.restore()
  }

  const motorArt=typeof createMotorArt==='function'&&createMotorArt({
    rect,shape,line,disc,occupant,raceNumber,flightAxes,liftAircraft
  })
  function draw(g,c,time=0,view) {
    const d=c.d || clean
    const raised=view && view.cam.sr>0
    const {x,y}=raised?rise(view):{x:0,y:0}
    const roll=view&&c.breaks?.[0]?.roll&&typeof Damage!=='undefined'&&Damage.roll(c)
    if(c.fleet==='helicopter'){
      g.save()
      const axes=flightAxes(c,x,y,roll)
      liftAircraft(g,view,x,y,(c.z||0)+(roll?.lift||0))
      // Rotate around the centre of the cabin, above the landing skids.
      g.translate(1.21*(x-axes.zx),1.21*(y-axes.zy))
      FleetArt.helicopter(g,c,time,view,axes)
      g.restore()
      return
    }
    if(c.fleet)return FleetArt.draw(g,c,d,time,view,x,y,roll)
    if(c.comet)return comet(g,c,d,time,view,x,y,roll)
    if(c.isKart)return kart(g,c,d,time,view,x,y,roll)
    if(motorArt&&(c.kind==='atv'||c.kind==='prototype'||c.kind==='rally'||c.kind==='tuner'))
      return motorArt(g,c,d,time,view,x,y,roll)
    const atlas=skin(c,d,view)
    // Bypass the distant, upright stamp while the wreck rotates. The
    // unprojected pause illustration always shows the surviving shell.
    if(roll){
      if(c.stock)return stockCar(g,c,d,time,view,x,y,atlas,roll)
      return formulaRoll(g,c,d,time,view,x,y,atlas,roll)
    }
    if(c.jumpZ&&view){
      // Leave the shadow on the road, then pitch the chassis around its
      // centre. Convert the local lift vector into the pitched frame so
      // the body, driver and wheels all follow the same airborne arc.
      g.save()
      g.globalAlpha*=1/(1+.48*c.jumpZ)
      if(c.stock)shape(g,'#05090c78',...(atlas?.m||stockShape(c,d)).plan)
      else brokenPlan(g,atlas?.m||deformation(d),'#05090c78',true)
      g.restore()
      const {bx,by,zx,zy}=flightAxes({pitch:c.jumpPitch||0},x,y)
      const h=c.stock?.68:.42,depth=abs(by)<.09?(by<0?-.09:.09):by
      g.save()
      liftAircraft(g,view,x,y,c.jumpZ)
      g.transform(1,0,bx,depth,(x-zx)*h,(y-zy)*h)
      paintCar(g,c,d,time,view,raised,zx-bx*zy/depth,zy/depth,atlas)
      g.restore()
      return
    }
    // Distant cars in a full grid can share their last rendered pose across
    // frames. Keep dynamic smoke and debris out of this cache. Near cars
    // always get continuous steering, perspective and suspension movement.
    const distant=view&&(c.stock?view.center.k<11||view.center.z>1.05&&view.center.k<=22:
      view.center.z>1.10&&view.center.k<=17)
    if(atlas && distant && abs(x)<(c.stock?1.65:2.1) && abs(y)<(c.stock?3.9:4)){
      const stamp=atlas.stamp
      // Enclosed tires need no steer-angle redraw in distant stock cars.
      const pose=c.stock?[c.pedal<-.12,d.suspension,d.cut].join('|'):
        [c.compound,Math.round((c.steer||0)*3),d.tires,d.suspension,d.floor,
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
  function paintCar(g,c,d,time,view,raised,x,y,atlas,rolling=null){
    if(c.stock)return stockCar(g,c,d,time,view,x,y,atlas)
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
    if(raised&&!rolling&&!c.jumpZ){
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
    const nearSide=abs(x)>.7?(x*(rolling?.scale||1)<0?1:0):-1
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
    if(rolling&&abs(rolling.scale)<.68)formulaFlank(g,c,m,x,y,nearSide===1?1:-1)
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

  // Paint a ground pressure ring, then lift separate ember arcs and
  // expanding lobes of flame. Everything is a function of retirement
  // age so a late snapshot can start halfway through the flash.
  function burst(g,t,view){
    if(t<0||t>=1.24)return
    g.save()
    const alpha=g.globalAlpha
    if(t<.48){
      const u=t/.48,r=.52+5.7*Math.sqrt(u)
      g.globalAlpha=alpha*(1-u)**2*.77
      g.beginPath();g.arc(0,0,r,0,2*PI)
      g.strokeStyle='#ffe6b3';g.lineWidth=.26-.21*u;g.stroke()
      disc(g,'#ff962934',0,0,r)
    }
    // Circular sparks and fire billow toward screen up, independent
    // of the direction the car points after it hits the barrier.
    const cr=view?.cam.cr||1,sr=view?.cam.sr||0
    g.rotate(-(view?.rotation||0))
    g.scale(1,1/cr)
    for(let i=0;i<24;i++){
      const a=i*2.4,d=2+i%7
      const u=t/(.35+(i%9)*.107)
      if(u>=1)continue
      const x=cos(a)*d,y=sin(a)*d*cr,z=sr*(4+i%5)
      const v=min(1,u+.092*(1-u))
      const arc=s=>[s*x,s*y-z*s*(1-s)]
      g.globalAlpha=alpha*(1-u)
      line(g,'#f4581d',.1,...arc(u),...arc(v))
      line(g,'#fffad3',.038,...arc(u),...arc(v))
    }
    for(let i=0;i<11;i++){
      const u=t/(.64+.06*(i%7))
      if(u>=1)continue
      const a=i*2.4,R=.31+(1.85+.14*(i%4))*Math.sqrt(u)
      const r=R*(.48+.16*(i%3)),x=R*cos(a),y=R*sin(a)*cr-sr*u*(1.65+i%4)
      g.globalAlpha=alpha*min(.85,2*(1-u))
      disc(g,u>.41?'#332d2e':'#eb3613',x,y,r)
      g.globalAlpha=alpha*(1-u)
      disc(g,u>.63?'#83402d':'#ff6211',x*.9,y+.17,r*.93)
      if(u<.69)disc(g,'#ffc033',x*.76,y+.22,r*.66)
    }
    if(t<.65){
      const u=t/.65,r=.58+2.75*Math.sqrt(u)
      g.globalAlpha=alpha*(1-u)**2
      disc(g,'#ff5d14',0,-sr*t,r)
      disc(g,'#ffc538',0,-sr*t,r*.81)
      disc(g,'#fff6d6',0,-sr*t,r*.65)
    }
    g.restore()
  }

  // Cosmetic only. Each listener reconstructs the same break-up from
  // the age and pose of the burst, without adding collidable car parts.
  const cometParts=['wheel','hood','fender','wheel','block','wing',
    'wheel','fender','panel','wheel','deck','axle','splinter','splinter','splinter','splinter']
  function cometBurst(g,c,view,up){
    const t=c.burst,z=c.z||0
    if(t<1.24){
      g.save()
      liftAircraft(g,view,up.x,up.y,z+.46)
      burst(g,t,view)
      g.restore()
    }
    // Split the shell radially. Compute the first ground contact, then
    // give tyres more rebound and carry than heavy powertrain parts.
    const alpha=g.globalAlpha
    for(let i=0;i<cometParts.length;i++){
      const type=cometParts[i],wheel=type==='wheel'
      const life=1.17+.11*(i%5)
      if(t>=life)continue
      const a=i*2.4+.73,dx=cos(a),dy=sin(a)
      const speed=type==='block'?2.2:wheel?8:4+(i*3)%7
      const h=z+.5,v=1.2+((i*7)%11)*.51
      const fall=Math.sqrt(v*v+19.62*h),end=(v+fall)/9.81
      const bounce=max(0,t-end)
      const height=max(0,bounce?bounce*((wheel?.38:.21)*fall-4.905*bounce):h+t*(v-4.905*t))
      const range=.38+speed*(min(t,end)+bounce*(wheel?.69:.31))
      const x=dx*range,y=dy*range
      const spin=(i%2?-1:1)*(6+i%5)*(t-.37*bounce)
      g.save()
      g.globalAlpha=alpha*min(1,(life-t)*4)
      disc(g,'#0407154d',x,y,.35)
      liftAircraft(g,view,up.x,up.y,height)
      g.translate(x,y)
      if(i<12&&t<.57){
        const len=(.57-t)*speed*.42
        line(g,'#f75d16a0',.18,0,0,-dx*len,-dy*len)
        line(g,'#ffdf8d',.066,0,0,-dx*len*.62,-dy*len*.62)
      }
      // Spinning sheets turn edge-on. Hubs and the motor stay solid.
      if(!wheel&&type!=='block'){
        const turn=spin*.73
        g.transform(cos(turn)+up.x*sin(turn),up.y*sin(turn),0,1,0,0)
      }
      g.rotate(spin)
      const scale=wheel?.65:.83
      g.scale(scale,scale)
      debris(g,{type,index:i,side:dx,color:c.color,accent:c.accent})
      g.restore()
    }
  }

  // The pilot leaves the chassis in world space. Project an articulated
  // suit in screen-aligned metres so the helmet stays round at any pitch.
  function cometPilot(g,c,view){
    const p=c.pilot,t=p.age,rot=view?.rotation||0
    const cr=view?.cam.cr||1,sr=view?.cam.sr||0
    g.save()
    // The driver can trail the hull by several metres. Recover the
    // screen basis from the ground transform and use their own depth.
    const u=view?(view.center.x-view.cam.x)/view.cam.f:0
    const v=view?(view.center.y-view.cam.y)/view.cam.f:0
    const slope=cr/(view?.center.z||1)
    const x=p.x*cos(rot)+p.y*sin(rot),y=p.x*sin(rot)-p.y*cos(rot)
    const z=p.z+(p.landed?.14:0),depth=y*sr+z*cr
    const scale=view?1/max(.35,1-depth*view.center.k/view.cam.f):1
    g.rotate(-rot)
    g.transform(scale,0,-u*sr*scale/slope,scale/slope,0,0)
    g.translate(x+depth*u,y*cr-z*sr+depth*v)
    if(p.landed)g.globalAlpha*=min(1,max(0,(c.reboot??1)*2.8))
    g.lineCap=g.lineJoin='round'
    const yaw=rot+t*3.8,co=cos(yaw),si=sin(yaw)
    const pitch=p.landed?PI/2:.4+6.24*t,cp=cos(pitch),sp=sin(pitch)
    function joint(right,forward,h){
      const reach=forward*cp+h*sp
      const rise=p.landed?0:max(.08-p.z,h*cp-forward*sp)
      return [right*co+reach*si,(right*si-reach*co)*cr-rise*sr]
    }
    const suit=c.color,accent=c.accent||'#fff'
    for(const s of [-1,1]){
      const knee=.55+.47*sin(8*t+s),boot=knee-.81-.33*sin(11*t+s)
      const hip=joint(.13*s,0,-.13),foot=.39*sin(knee),low=-.13-.39*cos(knee)
      const k=joint(.21*s,foot,low)
      const shoe=joint(.31*s,foot+.39*sin(boot),low-.39*cos(boot))
      line(g,edge,.236,...hip,...k,...shoe)
      line(g,suit,.155,...hip,...k)
      line(g,accent,.077,...k,...shoe)
      disc(g,edge,...shoe,.12)
      disc(g,'#d1e7f3',...shoe,.074)
    }
    const chest=joint(0,0,.32),waist=joint(0,0,-.12)
    line(g,edge,.48,...waist,...chest)
    line(g,suit,.384,...waist,...chest)
    line(g,accent,.095,...joint(-.175,0,.08),...joint(.175,0,.08))
    for(const s of [-1,1]){
      const reach=.57*sin(13*t+1.5*s)
      const shoulder=joint(.178*s,0,.3),elbow=joint(.44*s,.05,.3+.24*sin(reach))
      const glove=joint((.44+.26*cos(reach+.69))*s,.16,.3+.24*sin(reach)+.26*sin(reach+.69))
      line(g,edge,.204,...shoulder,...elbow,...glove)
      line(g,suit,.126,...shoulder,...elbow,...glove)
      disc(g,edge,...glove,.122)
      disc(g,accent,...glove,.083)
    }
    const head=joint(0,.06,.651)
    const color=helmets[c.number==='42'?5:(c.ownerId??c.id)%helmets.length]||'#ff7b44'
    g.translate(...head)
    disc(g,edge,0,0,.264)
    disc(g,color,0,0,.22)
    g.rotate(Math.atan2(si*cp,co*cp*cr-sp*sr))
    line(g,edge,.119,0,-.17,0,.17)
    line(g,accent,.069,0,-.17,0,.17)
    const face=-co*cp*sr-sp*cr
    if(face>-.74){
      const y=-.116*(1-max(0,face))
      line(g,'#041524',.139,-.117,y+.02,0,y-.022,.117,y+.02)
      line(g,'#93f6ff',.043,-.105,y+.013,0,y-.036,.078,y+.006)
    }
    disc(g,'#fff9',-.112,-.103,.045)
    g.restore()
  }

  function effects(g,c,time=0,view) {
    if(c.comet&&(c.burst||c.pilot)){
      const up=view?.cam.sr?rise(view):{x:0,y:0}
      if(c.burst)cometBurst(g,c,view,up)
      if(c.pilot)cometPilot(g,c,view)
      if(c.burst||!c.blaze)return
    }
    const d=c.d || clean
    g.save()
    const alpha=g.globalAlpha
    const flow=min(1,(c.v||0)/39)
    const age=c.retired||0
    const lost=d.broken||0,noTail=lost&8
    const burning=d.fire||c.comet&&c.blaze>0
    const flame=burning?max(0,min(1,(16-age)/11)):0
    const stock=(c.stock||c.kind==='rally'||c.kind==='tuner')&&!c.isKart
    const missingMotor=stock?lost&1:noTail
    const motor=stock?(missingMotor?-.68:-1.67+.36*max(d.crush?.[0]||0,d.crush?.[1]||0)):(noTail?.71:1.4)
    const roll=view&&c.breaks?.[0]?.roll&&typeof Damage!=='undefined'&&Damage.roll(c)
    const plume=burning||d.engine>=.4
    const helicopter=c.fleet==='helicopter'
    const up=(roll||plume||c.jumpZ||(c.comet||helicopter)&&c.z)&&view?.cam.sr?rise(view):{x:0,y:0}
    if(c.comet||helicopter)liftAircraft(g,view,up.x,up.y,c.z)
    else if(c.jumpZ)liftAircraft(g,view,up.x,up.y,c.jumpZ)
    if(roll)g.translate(up.x*roll.lift,up.y*roll.lift)
    if(helicopter)g.translate(up.x*1.68,up.y*1.68)
    else if(c.comet)g.scale(.68,.83)
    else if(c.isKart)g.scale(.5,.47)
    else if(c.kind==='atv')g.scale(.6,.42)
    else if(c.kind==='rally'||c.kind==='tuner')g.scale(.95,.86)
    else if(c.kind==='prototype')g.scale(.98,.93)
    // The kart carries its motor off-center behind the driver's right elbow.
    const motorX=c.isKart&&!c.comet&&!helicopter&&!noTail?.44*(roll?cos(roll.angle):1):0
    const drain=missingMotor?max(0,1-age/6):1
    const steam=min(1,.75*(d.leak||0)+max(0,(d.heat||0)-.56)*1.55)*drain
    if(steam>0&&!burning){
      const side=d.bodySide||1
      const offset=(lost&(side<0?2:4))?.42:.76
      for(let i=0;i<9;i++){
        const k=(time*(.86+flow)+i/9)%1
        const x=side*(offset+k*(.84-.48*flow)+k*.41*sin(i*3.7+time*4))
        const y=(stock?motor:.07)+k*(flow*4.6-.95)+.21*sin(i*5)
        g.globalAlpha=alpha*(1-k)*(.25+.52*steam)
        disc(g,i%2?'#d5f6ff':'#fff',x,y,(.13+.61*k)*(.57+steam*.54))
      }
      g.globalAlpha=alpha
    }
    // Emitter offsets and phases are stable across frames, including a pause.
    if(plume){
      g.save()
      g.translate(motorX,0)
    }
    if((d.engine>=.4&&drain>0)||burning){
      const intensity=burning ? .38+.62*flame : d.engine*drain
      const n=burning?7+Math.round(12*flame):11
      for(let i=n-1;i>=0;i--){
        const k=(time*(.55+flow*.7)+i/n)%1
        const z=k*(2.3-1.69*flow)
        const x=k*(1.78*(1-flow)+sin(i*2.17+k*4)*1.02)+z*up.x
        const y=motor+k*(1.24+flow*5)+.22*cos(i*4)+z*up.y
        g.globalAlpha=alpha*(.82-k*.82)*intensity
        disc(g,burning ? (i%2?'#302c30':'#171a20') : (i%2?'#cdd0d2':'#a4a6aa'),x,y,(.38+k*.96)*intensity)
      }
      g.globalAlpha=alpha
    }
    if(flame>0){
      // Overlapping amber falloff casts light onto the remaining body.
      for(let i=3;i>0;i--){
        g.globalAlpha=alpha*flame*(.18-.022*i)
        disc(g,'#ff6a11',0,motor+.2,(.46+.29*i)*(.92+.08*sin(31*time)))
      }
      for(let i=0;i<7;i++){
        const k=(time*2+i/7)%1,x=sin(i*8.9)*.46
        const y=stock?motor+.75*k:noTail?.54+.38*k:1.11+1.27*k
        const height=(.87+.38*sin(time*19+i*5))*(1-.56*flow)*flame
        const tip=x+.35*sin(i+time*14)+.5*(1-flow)+height*up.x
        const length=height*up.y+(.48+flow*(c.comet?2.15:.89))*flame
        g.globalAlpha=alpha*(1-.55*k)*flame
        disc(g,'#ff4713',x,y,.35)
        shape(g,'#ff4915',x-.35,y,x+.38,y,tip,y+length)
        shape(g,'#ffb116',x-.24,y-.1,x+.24,y-.1,tip,y+length*.7)
        disc(g,'#fff2a0',x,y,.14)
      }
      g.globalAlpha=alpha*flame
      sparks(g,0,stock?motor+.32:noTail?.82:2.18,time,6,'#ff792d')
      g.globalAlpha=alpha
    }
    if(d.blast&&age<1.24){
      g.save()
      g.translate(0,motor)
      burst(g,age,view)
      g.restore()
    }
    if(plume)g.restore()
    if(d.electric>.14 && (d.cut || sin(time*9)>.76)){
      sparks(g,.32,.6,time,4,'#8addea')
      line(g,'#c8faff',.076,.13,.52,.51,.66,.35,.77,.74,.92)
    }
    if(!helicopter&&!c.jumpZ&&c.v>2&&(!roll||roll.lift<.15)&&!(c.comet&&c.z>.15)){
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
    if(p.isKart)g.scale(.48,.43)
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
    } else if(p.type==='bumper'){
      shape(g,edge,-1.07,-.18,.48,-.18,.72,-.04,1.03,-.13,.92,.31,.52,.16,-.61,.19,-1,.28)
      shape(g,p.color,-1,-.14,.46,-.14,.7,.01,.94,-.07,.91,.2,.55,.11,-.72,.15,-.94,.19)
      shape(g,carbon,-.59,.13,-.44,-.08,.43,-.08,.56,.13)
      line(g,'#fffce4',.057,-.91,-.06,-.58,-.08)
      line(g,'#aebbcc',.043,.31,-.15,.45,.02,.64,.01,.81,.18)
    } else if(p.type==='lip'){
      shape(g,edge,-1.03,-.15,.5,-.14,.69,.04,.97,-.05,1.03,.12,.61,.25,.32,.1,-1,.09)
      line(g,p.accent||p.color,.071,-.98,-.08,.46,-.08,.69,.09,.96,.03)
      rect(g,'#626873',-.6,.09,.08,.11)
    } else if(p.type==='fender'){
      g.scale(p.side<0?-1:1,p.index?-1:1)
      shape(g,edge,-.24,-.55,.12,-.63,.24,-.29,.07,-.16,.04,.14,.26,.31,.18,.59,
        -.19,.45,-.29,.26,-.17,-.02)
      shape(g,p.color,-.22,-.49,.09,-.54,.18,-.31,-.01,-.18,-.02,.19,.19,.35,.16,.52,
        -.11,.39,-.21,.27,-.12,.06)
      line(g,p.index?'#f33633':'#fff6c6',.074,-.18,-.45,.08,-.49,.14,-.4)
      line(g,'#ece8e1',.038,.2,-.3,.04,-.17,.01,.15,.21,.32)
      shape(g,'#0e142799',-.21,-.28,.05,-.24,-.18,.28,-.24,.05)
      line(g,p.accent||'#d7dfed',.053,-.19,.26,.18,.41)
    } else if(p.type==='radiator'){
      shape(g,edge,-.64,-.34,.15,-.24,.54,-.39,.64,.2,.11,.36,-.56,.32)
      for(let i=0;i<11;i++){
        const x=-.53+.095*i,y=(i<7?i:14-i*1.2)*.012
        line(g,'#859099',.064,x,y-.25,x+.03,y-.08,x+.06,y+.22)
      }
      line(g,'#d3d6c6',.048,-.61,-.29,.15,-.2,.55,-.32)
      line(g,'#32373e',.081,-.61,-.14,-.12,.07,.21,-.12,.38,.03,.59,-.11)
      line(g,'#b4824b',.056,-.65,.17,-.41,.31,-.38,.09,-.31,.01)
    } else if(p.type==='block'){
      rect(g,edge,-.4,-.44,.8,.89)
      rect(g,'#38444b',-.31,-.39,.62,.8)
      rect(g,'#11151c',-.15,-.41,.3,.85)
      for(const s of [-1,1]){
        g.save();g.scale(s,1)
        rect(g,'#85929c',.11,-.36,.2,.71)
        rect(g,'#272e39',.14,-.31,.14,.62)
        for(let i=0;i<4;i++){
          const y=-.25+.16*i
          line(g,i%2?'#b48552':'#d0b290',.053,.28,y,.45,y+.06,.45,.33,.36,.5)
        }
        g.restore()
      }
      disc(g,'#555f63',0,-.17,.18)
      disc(g,edge,0,-.17,.11)
    } else if(p.type==='axle'){
      line(g,edge,.17,-.68,-.14,-.17,.02,.45,.13,.7,.05)
      line(g,'#6b717a',.078,-.68,-.16,-.17,0,.45,.11,.7,.03)
      disc(g,edge,0,.04,.23)
      disc(g,'#444f57',0,.04,.16)
      for(const s of [-1,1]){
        line(g,'#15191d',.11,s*.55,-.31,s*.49,.31)
        line(g,'#a97e4c',.052,s*.48,-.29,s*.15,-.07)
      }
    } else if(p.type==='splinter'){
      const hue=[p.color,'#c4d3d6',p.accent||p.color,'#79777a','#273141'][p.index%5]
      shape(g,edge,-.22,-.12,.17,-.19,.03,.04,.21,.23,-.14,.09)
      shape(g,hue,-.19,-.1,.17,-.18,-.04,.03,.12,.18,-.14,.07)
    } else if(p.type==='hood'){
      shape(g,edge,-.88,-.56,.51,-.61,.91,-.24,.75,.53,.21,.39,-.16,.61,-.75,.36)
      shape(g,p.color,-.81,-.52,.44,-.55,.87,-.22,.7,.41,.28,.32,-.13,.52,-.71,.29)
      shape(g,'#fff6',-.79,-.48,-.62,-.5,-.5,.28,-.7,.24)
      const spec=historicSpec(p)
      if(spec){
        g.save();g.translate(0,-.46);g.scale(.56,.76);historic.bonnet(g,spec);g.restore()
      }else shape(g,p.accent||'#fff',-.31,-.53,.05,-.53,.44,.31,.17,.36)
      shape(g,'#081223a8',-.8,-.16,.04,.07,.83,-.14,.63,.41,.3,.31,-.12,.53,-.72,.31)
      line(g,'#ffffffb0',.048,-.79,-.15,.01,.09,.81,-.14)
      for(const s of [-1,1])for(let i=0;i<3;i++)
        line(g,edge,.05,s*.24,.14+i*.087,s*.52,.08+i*.085)
    } else if(p.type==='door'){
      shape(g,edge,-.92,-.32,-.6,-.67,.45,-.69,.91,-.26,.83,.19,.46,.35,-.71,.31)
      shape(g,p.color,-.87,-.27,.86,-.22,.76,.17,.32,.32,-.68,.28)
      line(g,p.accent||'#fff',.068,-.8,-.24,-.57,-.63,.43,-.65,.8,-.22)
      line(g,carbon,.038,-.28,-.25,-.38,-.64)
      shape(g,'#0812236a',-.71,.08,.32,-.08,.76,.15,.3,.29,-.67,.27)
      raceNumber(g,p,.06,-.01,.58,historicSpec(p))
    } else if(p.type==='deck'){
      shape(g,edge,-.87,-.43,.35,-.5,.64,-.31,.97,-.38,.95,.48,-.67,.41,-.94,.53)
      shape(g,p.color,-.81,-.37,.37,-.44,.61,-.21,.9,-.3,.89,.33,-.68,.37,-.88,.46)
      shape(g,p.accent||'#fff',-.75,-.25,-.36,-.29,.08,.16,-.31,.13)
      line(g,carbon,.21,-.83,.27,.89,.22)
      for(const side of [-1,1])line(g,'#ea4747',.085,side*.41,.26,side*.74,.25)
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
  // Same body, wheels and glazing as the circuit renderer. The fixed
  // front three-quarter view uses the road transform with no perspective.
  function tunerPreview(g,id,width=g.canvas.width,height=g.canvas.height){
    const m=Roster.tuner(id)
    const k=min(width/5.23,height/3.23),cr=.425,rotation=-2.195
    const cam={x:0,y:0,cr,sr:Math.sqrt(1-cr*cr),f:60*k,rot:0}
    const car={kind:'tuner',tunerModel:m.id,color:m.color,accent:m.accent,preview:true}
    g.save()
    g.clearRect(0,0,width,height)
    g.translate(width*.5,height*.681)
    g.scale(k,k*cr)
    g.rotate(rotation)
    draw(g,car,0,{cam,center:{x:0,y:0,z:1,k},rotation})
    g.restore()
  }
  function stockPreview(g,car,rotation=-2.17){
    const tall=historicSpec(car)?.body==='superbird'
    const {width,height}=g.canvas,k=min(width/5.96,height/(tall?3.82:3.48)),cr=.45
    const cam={x:0,y:0,cr,sr:Math.sqrt(1-cr*cr),f:60*k,rot:0}
    g.save();g.clearRect(0,0,width,height)
    g.translate(width*.5,height*(tall?.726:.66));g.scale(k,k*cr);g.rotate(rotation)
    draw(g,car,0,{cam,center:{x:0,y:0,z:1,k},rotation})
    g.restore()
  }
  return {draw,effects,debris,cometShadow,tunerPreview,stockPreview,stockBonnet:historic&&historic.bonnet}
})()
