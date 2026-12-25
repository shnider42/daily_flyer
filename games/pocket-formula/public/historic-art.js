'use strict'
// Stock panels share the crash mesh, not the silhouette. All coordinates are
// in the car's axes. Paint a panel once into CarArt's existing damage atlas.
function createHistoricArt({rect,shape,line,disc,edge,raceNumber}){
  const white='#fffdf5',black='#11141d',red='#ed2527',chrome='#b7c7d1'
  const rainbow=['#f42628','#ff8811','#ffed25','#35c650','#00aacf','#1151bd']
  // Hood reach, front flat half-width, corner depth, windscreen foot,
  // roof start/end/width/height, rear glass foot, spoiler height.
  const profiles={
    superbird:[2.68,.59,.66,-.91,-.29,.69,.74,1.34,1.66,.91],
    regal:    [2.52,1.05,.08,-.89,-.49,.80,.84,1.46,1.14,.13],
    aero:     [2.57,.99,.15,-1.02,-.38,.76,.79,1.38,1.42,.15],
    underbird:[2.53,.94,.22,-1.09,-.34,.71,.75,1.34,1.52,.17],
    monte:    [2.51,.86,.29,-1.15,-.41,.72,.77,1.33,1.54,.18],
    taurus:   [2.48,.75,.39,-1.23,-.44,.65,.72,1.32,1.67,.20],
    pontiac:  [2.56,.70,.32,-1.20,-.36,.66,.73,1.29,1.61,.23],
    charger:  [2.65,.97,.19,-.84,-.25,.69,.77,1.32,1.48,.11],
    aerocoupe:[2.56,1.02,.12,-.96,-.40,.76,.81,1.39,1.81,.15],
    monte01:  [2.58,.78,.33,-1.19,-.43,.65,.74,1.31,1.66,.21],
    taurus01: [2.51,.82,.31,-1.25,-.46,.67,.72,1.30,1.64,.22]
  }
  function profile(spec){
    const [length,nose,corner,glass,front,rear,roof,height,back,lip]=profiles[spec.body]
    const rake={superbird:.42,regal:0,aero:.04,underbird:.075,monte:.105,taurus:.15,pontiac:.13,charger:.05,aerocoupe:.052,monte01:.15,taurus01:.12}[spec.body]
    return {spec,length,nose,corner,glass,front,rear,roof,height,back,lip,rake}
  }
  // Compact, drawn lettering. Keep outlines on the numbers at small scales.
  function label(g,text,color,x,y,width,size,style='italic 900'){
    g.save();g.translate(x,y);g.scale(size/100,size/100)
    g.fillStyle=color;g.textAlign='center';g.textBaseline='middle'
    g.font=style+' 100px Arial, sans-serif'
    g.fillText(text,0,0,100*width/size)
    g.restore()
  }
  const roofColor=s=>s.id==='waltrip'||s.id==='wrangler'?s.accent:s.id==='stewart'?black:s.color
  function roof(g,s,w,f,b){
    if(s.id==='stp'||s.id==='wrangler'){
      const paint=s.id==='stp'?s.accent:s.color
      for(const side of [-1,1])rect(g,paint,side*w,f+.075,-side*.095,b-f-.132)
    }
    if(s.id==='flames')for(const side of [-1,1]){
      g.save();g.scale(side,1)
      shape(g,red,.25,f,.49,f+.24,.43,f+.07,.66,f+.36,.63,f+.02)
      g.restore()
    }
  }
  const wheelColor=s=>({allison:'#dda43d',elliott:'#b18354',martin:'#ee2434',petty:'#1b4880'}[s.id]||'#333b47')
  function logo(g,s){
    switch(s.id){
      case 'ups':
        shape(g,s.accent,-.35,-.2,.35,-.2,.32,.14,0,.32,-.32,.14)
        shape(g,white,-.31,-.16,.31,-.16,.28,.12,0,.26,-.28,.12)
        label(g,'UPS',s.accent,0,.017,.57,.22,'900')
        rect(g,s.accent,-.19,-.34,.38,.12);rect(g,white,-.019,-.34,.038,.12)
        break
      case 'wrangler':
        label(g,'Wrangler',s.accent,0,0,1.31,.36,'900')
        label(g,'JEANS',s.accent,0,.213,.68,.145,'900')
        break
      case 'stp':
        g.save();g.scale(1,.57)
        disc(g,'#093886',0,0,.53);disc(g,white,0,0,.5);disc(g,'#e9171f',0,0,.46);g.restore()
        label(g,'STP',white,0,.016,.81,.29)
        break
      case 'flames':
      case 'gordon':
        g.save();g.scale(1,.39);disc(g,white,0,0,.69);disc(g,'#101e59',0,0,.64);g.restore()
        label(g,'DUPONT',white,0,.014,1.15,.34,'900')
        break
      case 'earnhardt':
        g.save();g.rotate(-.14)
        label(g,'Plus',white,0,0,1.06,.55,'italic 900')
        label(g,'Plus','#ec3025',.008,.004,1.02,.52)
        g.restore()
        break
      case 'jarrett':
        label(g,'Quality',white,0,-.09,1.22,.33)
        label(g,'Care',white,0,.15,1.06,.32)
        label(g,'FORD CREDIT',white,0,.34,1.05,.113)
        break
      case 'waltrip':
        rect(g,white,-.65,-.26,1.3,.52)
        label(g,'MOUNTAIN','#104738',0,-.085,1.16,.21)
        label(g,'DEW','#d52a21',0,.116,.94,.265)
        break
      case 'allison':
        shape(g,'#c59643',-.59,-.25,0,-.19,.59,-.25,.55,.24,0,.19,-.59,.24)
        shape(g,'#c51425',-.53,-.21,0,-.15,.54,-.21,.51,.20,0,.15,-.53,.20)
        label(g,'Miller',white,0,0,1,.36,'italic 900')
        break
      case 'elliott':
        label(g,'Coors',white,0,0,1.32,.47)
        label(g,'MELLING',white,0,.26,.9,.14,'900')
        break
      case 'kulwicki':
        label(g,'HOOTERS','#ed431d',0,.015,1.34,.29,'900')
        break
      case 'martin':
        shape(g,'#1458bf',-.61,-.29,-.16,-.29,.11,.3,-.28,.3)
        shape(g,'#ed2139',.61,-.29,.16,-.29,-.1,.3,.29,.3)
        label(g,'Valvoline','#103580',0,.38,1.29,.19)
        break
      case 'stewart':
        g.save();g.rotate(-.23)
        for(const [i,word] of ['THE','HOME','DEPOT'].entries())
          label(g,word,white,0,(i-1)*.21,.92,.24,'900')
        g.restore()
        break
    }
  }
  // x spans the fenders. y runs from nose (0) to windscreen (1).
  // Reuse the same art in the hood camera, with the decals facing forward.
  function bonnet(g,s){
    if(s.id==='stp'){
      for(const side of [-1,1])rect(g,s.accent,side*.071,.41,side*.22,.59)
    }else if(s.id==='flames'){
      for(const side of [-1,1]){
        g.save();g.scale(side,1)
        for(const [col,y] of [['#ffdb15',0],['#ff4119',-.048]])
          shape(g,col,0,0,1.12,0,1.12,.68+y,.95,.37+y,.89,.98+y,.71,.48+y,
            .64,.78+y,.51,.55+y,.35,.97+y,.29,.64+y,.12,.79+y,0,.69+y)
        g.restore()
      }
    }else if(s.id==='gordon'){
      rect(g,rainbow[0],-1.12,0,2.24,1)
      for(let i=1;i<6;i++){
        const y=.28+i*.11
        shape(g,rainbow[i],-1.12,y-.11,0,y,1.12,y-.11,1.12,1,-1.12,1)
      }
    }else if(s.id==='martin'||s.id==='waltrip'){
      rect(g,white,-1.12,0,2.24,1)
      if(s.id==='waltrip')rect(g,s.accent,-.69,.075,1.38,.86)
    }else if(s.id==='petty'){
      for(const k of [-1,1]){
        g.save();g.scale(k,1)
        shape(g,'#137abb',.68,.39,.91,.39,.98,.72,.69,.74)
        shape(g,'#62d1ff',.68,.39,.83,.41,.89,.70,.69,.74)
        line(g,'#13518a',.048,.69,.73,.97,.71)
        line(g,'#065f91',.017,.46,.19,.79,.19,.87,.31,.5,.31,.46,.19)
        g.restore()
      }
    }
    g.save();g.translate(0,.49);g.scale(-1,-1)
    logo(g,s)
    g.restore()
  }
  function hood(g,c,d,m){
    const s=m.classic.spec,span=m.glassFront-m.tip
    g.save()
    g.beginPath();g.moveTo(m.plan[0],m.plan[1])
    for(let i=2;i<m.plan.length;i+=2)g.lineTo(m.plan[i],m.plan[i+1])
    g.closePath();g.clip()
    g.transform(1,0,-m.nose,span,m.nose,m.tip)
    bonnet(g,s)
    for(const side of [-1,1]){
      g.save();g.scale(side,1)
      line(g,'#06162b69',.018,.73,.13,.68,.97)
      line(g,'#ffffff66',.015,.75,.13,.7,.96)
      shape(g,'#ffffff32',.82,.14,.99,.23,1.02,.96,.94,.89)
      disc(g,black,.65,.21,.042);disc(g,chrome,.65,.21,.023)
      if(d.front<1&&s.body!=='superbird'&&s.body!=='regal'){
        const y=m.classic.corner/span
        line(g,black,.08,.5,.049,m.w,.08,1.065,y)
        line(g,white,.048,.54,.045,m.w,.075,1.03,y*.91)
        line(g,'#ff991f',.05,1.04,y*.91,1.064,y+.036)
      }
      g.restore()
    }
    if(s.body==='regal')line(g,chrome,.063,-1.05,.03,1.05,.03)
    g.restore()
    if(d.front>.05)line(g,edge,.04,m.nose-m.w,m.tip+.06,.12,m.tip+.16,m.nose+m.w,m.tip+.05)
  }
  function deck(g,c,m){
    const s=m.classic.spec,end=m.end
    g.save();g.translate(m.tail,m.back);g.scale(Math.max(.6,m.h),end-m.back)
    if(s.id==='stp')for(const k of [-1,1])rect(g,s.accent,k*.81,0,k*.23,.92)
    if(s.id==='ups'||s.id==='wrangler')rect(g,s.accent,-1,0,2,1)
    if(s.id==='gordon'){
      for(let i=5;i>=0;i--)rect(g,rainbow[i],-1,(5-i)*.074,2,i?.079:.63)
    }else if(s.id==='elliott')rect(g,white,-1,0,2,1)
    else if(s.id==='waltrip')rect(g,s.accent,-.68,.04,1.36,.82)
    if(s.id==='ups')label(g,'UPS','#ffcc25',0,.39,1.2,.45,'900')
    else if(s.id==='wrangler')label(g,'Wrangler',s.color,0,.42,1.45,.38,'900')
    else if(s.id==='flames')label(g,'DUPONT',white,0,.41,1.54,.35)
    else if(s.id==='stp')label(g,'DODGE',white,0,.4,1.24,.28,'900')
    else if(s.id==='petty')label(g,'Plymouth',white,0,.38,1.33,.31)
    else if(s.id==='jarrett')label(g,'Quality Care',white,0,.37,1.54,.3)
    else if(s.id==='earnhardt')label(g,'Goodwrench',white,0,.36,1.53,.27)
    else if(s.id==='elliott')label(g,'MELLING',red,0,.37,1.41,.28)
    else if(s.id==='stewart')label(g,'THE HOME DEPOT',white,0,.41,1.65,.23)
    else if(s.id==='martin')label(g,'Valvoline',white,0,.4,1.43,.31)
    else{g.translate(0,.43);g.scale(.83,.78);logo(g,s)}
    g.restore()
  }
  function door(g,c,s){
    rect(g,c.color,-1.1,-.35,2.2,.7)
    switch(s.id){
      case 'stp':
        rect(g,s.accent,-1.1,-.31,2.2,.55)
        line(g,chrome,.072,-1.1,.26,1.1,.26)
        break
      case 'ups':
        shape(g,s.accent,-1.1,-.35,.86,-.35,.14,.35,-1.1,.35)
        label(g,'UPS','#ffc42c',-.77,-.119,.53,.22,'900')
        break
      case 'flames':
        for(const [color,offset] of [['#ffd937',0],[s.accent,.06]])
          shape(g,color,1.1,-.35,.5+offset,-.35,.73+offset,-.2,-.14+offset,-.3,.51+offset,.015,
            .13+offset,.17,.77+offset,.085,.58+offset,.31,1.1,.35)
        break
      case 'wrangler':
        rect(g,s.accent,-1.1,-.35,.5,.7)
        rect(g,s.accent,-1.1,.25,2.2,.1)
        break
      case 'jarrett':
        for(let i=0;i<4;i++){
          const y=.22-i*.126
          shape(g,i%2?white:red,-1.1,y,-.32,y,.67,y+.126,-1.1,y+.126)
        }
        break
      case 'gordon':
        for(let j=5;j>=0;j--){
          const x=-1.16+j*.072
          shape(g,rainbow[j],-1.1,-.35,x+.24,-.35,x,.35,-1.1,.35)
        }
        break
      case 'earnhardt':
        rect(g,red,-1.1,.21,2.2,.034)
        rect(g,chrome,-1.1,.244,2.2,.106)
        break
      case 'waltrip':
        rect(g,s.accent,-.65,-.35,1.31,.7)
        label(g,'DEW',red,-.87,-.06,.37,.15)
        break
      case 'allison':
        rect(g,'#b88b38',-1.1,.16,2.2,.055)
        rect(g,'#b91225',-1.1,.25,2.2,.034)
        break
      case 'elliott':
        shape(g,'#dda84b',-1.1,-.06,-.33,.21,1.1,.21,1.1,.35,-1.1,.35)
        rect(g,white,-1.1,.245,2.2,.105)
        break
      case 'kulwicki':rect(g,s.accent,-1.1,-.043,2.2,.394);break
      case 'martin':
        shape(g,red,-1.1,-.33,-.19,-.14,1.1,-.33,1.1,.33,-.4,.18)
        shape(g,white,-.1,-.16,1.1,-.24,1.1,-.35,.8,-.35)
        break
      case 'stewart':
        shape(g,black,-1.1,-.35,-.6,-.35,.69,.35,-.24,.35)
        label(g,'HOME DEPOT',white,-.78,-.235,.59,.106)
        break
    }
    rect(g,'#191e3161',-1.1,.29,2.2,.064)
    line(g,'#ffffff88',.03,-1.1,-.34,1.1,-.34)
    const ink=s.id==='wrangler'||s.id==='ups'?{ink:s.accent,outline:white}:s
    raceNumber(g,c,.012,0,.77,ink)
    for(let j=0;j<3;j++){
      rect(g,[red,'#ffd14a','#2767b0'][j],.65,-.24+j*.124,.25,.097)
      rect(g,white,.67,-.21+j*.124,.17,.028)
    }
  }
  function endColor(s,rear){
    if(s.id==='flames'&&!rear)return s.accent
    if(rear&&(s.id==='ups'||s.id==='wrangler'))return s.accent
    if(s.id==='gordon')return red
    if(s.id==='elliott'&&rear||s.id==='martin'&&!rear)return white
    if(s.id==='kulwicki'&&!rear)return s.accent
    return s.color
  }
  function face(g,s,rear){
    const box=s.body==='regal',bird=s.body==='superbird'
    const paint=endColor(s,rear)
    rect(g,paint,-1.12,-.37,2.24,.74)
    rect(g,'#0419315a',-1.12,-.12,2.24,.49)
    const lip=box||bird?chrome:s.id==='jarrett'?red:s.id==='earnhardt'||s.id==='kulwicki'?s.accent:paint
    rect(g,lip,-1.12,.18,2.24,.159)
    line(g,'#fff9',.025,-1.12,.18,1.12,.18)
    if(rear){
      for(const side of [-1,1]){
        const w=box?.31:.47
        rect(g,edge,side*.58-w/2,-.254,w,.211)
        rect(g,'#b01c31',side*.58-w/2+.026,-.23,w-.052,.16)
        line(g,'#fb6856',.03,side*.5,-.2,side*.68,-.2)
      }
      label(g,s.model.split(' ').slice(1).join(' ').toUpperCase(),paint===white||box?black:white,0,.072,1.26,.119,'900')
      return
    }
    if(bird){
      rect(g,edge,-.48,.029,.96,.108)
      line(g,'#67d0ff',.036,-1,-.11,0,-.17,1,-.11)
      return
    }
    if(s.body==='charger'){
      for(const k of [-1,1]){
        rect(g,chrome,k*.026,-.29,k*1.018,.405)
        rect(g,edge,k*.069,-.248,k*.93,.32)
        for(let i=0;i<3;i++)rect(g,'#7c909e',k*.09,-.205+.099*i,k*.885,.026)
      }
      rect(g,chrome,-1.12,.13,2.24,.092)
      return
    }
    if(box||s.body==='aero'||s.body==='aerocoupe'){
      rect(g,chrome,-.48,-.32,.96,.43)
      rect(g,edge,-.434,-.29,.868,.36)
      for(let j=-4;j<=4;j++)rect(g,'#68798a',j*.086-.014,-.28,.027,.31)
      for(const side of [-1,1])for(let j=0;j<2;j++){
        const x=side*(.664+j*.25)
        rect(g,edge,x-.123,-.277,.246,.23)
        rect(g,white,x-.099,-.247,.198,.17)
      }
      return
    }
    for(const side of [-1,1]){
      g.save();g.scale(side,1)
      shape(g,black,.57,-.26,1.1,-.32,1.1,-.08,.79,-.089)
      line(g,white,.075,.68,-.223,1.06,-.226)
      if(s.body==='pontiac')shape(g,edge,.055,-.235,.53,-.25,.39,-.067,.073,-.083)
      g.restore()
    }
    if(s.body==='taurus'||s.body==='taurus01'){
      g.save();g.scale(1,.3);disc(g,edge,0,-.56,.406);disc(g,chrome,0,-.56,.126);g.restore()
    }else if(s.body!=='pontiac')rect(g,edge,-.44,-.206,.88,.083)
    rect(g,edge,-.68,.007,1.36,.123)
    line(g,'#45525d',.024,-.67,.07,.67,.07)
  }
  // The Superbird's stabilizers rise from the deck. As the rear buckles
  // the crossbar tips down on the hit side. A lost deck takes it with it.
  function wing(g,c,d,m,x,y){
    const end=m.end-.19,base=m.deck
    const height=side=>base+m.classic.lip*(1-.72*m.b)*(side===d.rearSide?1-.68*d.rear:1)
    const at=(side,z)=>[m.tail+side*m.h*.91+x*z,end+.18*(z-base)+y*z]
    const l=at(-1,height(-1)),r=at(1,height(1))
    for(const side of [-1,1]){
      const [a,b]=at(side,base),[u,v]=at(side,height(side))
      shape(g,edge,a,b-.39,a,b+.19,u,v+.07,u,v-.17)
      shape(g,c.color,a,b-.34,a,b+.14,u,v+.04,u,v-.14)
      line(g,'#8be1ff',.035,a,b-.34,u,v-.14)
    }
    line(g,edge,.25,...l,...r)
    line(g,c.color,.173,...l,...r)
    line(g,'#8be1ff',.036,l[0],l[1]-.066,r[0],r[1]-.066)
  }
  return {profile,roof,roofColor,wheelColor,hood,bonnet,deck,door,face,wing,endColor}
}
