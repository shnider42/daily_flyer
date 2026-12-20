'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')

const nodes=new Map()
let rows=[],pivot,matrix
let slots=[],garages=[]
const noop=()=>{}
function node(id){
  if(nodes.has(id))return nodes.get(id)
  const el={style:{},hidden:false,classList:{toggle:noop}}
  const stack=[]
  let origin
  const ctx=new Proxy({
    canvas:el,
    save(){stack.push(origin)},
    restore(){origin=stack.pop()},
    translate(x,y){origin={x,y}},
    fillRect(x,y,w,h){if(id==='track'&&this.fillStyle==='#eee'&&h===4)slots.push(origin)},
    fillText(label){
      if(id==='track'&&Number(label)<=12)garages.push({label,origin:stack.at(-1)})
    },
    setTransform(...args){if(id==='scene'){pivot=args.slice(-2);matrix=args}},
    drawImage(...args){if(id==='scene')rows.push(args)}
  },{get:(target,key)=>target[key]??noop})
  el.getContext=()=>ctx
  nodes.set(id,el)
  return el
}
const ui={document:{getElementById:node,createElement:()=>node('buffer')},
  Path2D:class {lineTo(){} closePath(){}},devicePixelRatio:1,innerWidth:926,innerHeight:428,
  mixedSeries:false,me:{s:195,t:0,v:0,yaw:0,d:{out:''}},state:'run',angled:true,quality:'Low',cars:[],particles:[],
  time:()=>'',position:()=>1,Damage:{status:()=>''},count:-1,clock:0,retireTime:0,smoothing:35,colors:['red','blue','cyan','white','yellow','lime'],Garage:{hud:noop},Online:{ended:false}}
const code=['track','roster','pit','terrain','skid','flags','helmet','foot','cockpit','view'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n')
const view=runInNewContext(code+'\n;({Terrain,camera,setCameraZoom,project,ground,point,sizeScreen,drawWorld,drawHud,drawMap,setTrack,length:()=>L,Roster,Pit})',ui)
ui.startGrid=view.Roster.grid([],6)
ui.colors=ui.startGrid.map(car=>car.color)
const near=(actual,wanted)=>assert.ok(Math.abs(actual-wanted)<1e-7,actual+' vs '+wanted)
function ahead(cam){return cam.y/(cam.k*(cam.cr-cam.y*cam.sr/cam.f))}
test('chase view follows driver heading through a bend without turning early',()=>{
  view.sizeScreen()
  const fixedHeading=.73
  for(const s of [180,210,230,240,250,280,305]){
    const p=view.point(s,-5)
    Object.assign(ui.me,{s,t:-5,v:40,yaw:fixedHeading-p.a})
    const cam=view.camera()
    near(cam.rot,-fixedHeading-Math.PI/2)
    assert.ok(view.project(cam,p,fixedHeading+Math.PI/2))
    near(pivot[0],ui.innerWidth/2)
    near(pivot[1],cam.y)
  }
  const last=view.camera().rot
  ui.me.d.out='Wheel lost';ui.me.yaw+=1.3
  near(view.camera().rot,last)
  ui.me.d.out=''
})
test('smoothing lags the car without changing its heading or moving the pivot',()=>{
  ui.me={...ui.me,yaw:0}
  const start=view.camera()
  ui.me.yaw=.3
  ui.clock+=.1
  const turning=view.camera()
  assert.ok(start.rot-turning.rot>.1 && start.rot-turning.rot<.2)
  near(ui.me.yaw,.3)
  near(start.x,turning.x);near(start.y,turning.y)
  near(view.camera().rot,turning.rot) // paused
  ui.clock+=1.5
  assert.ok(Math.abs(start.rot-view.camera().rot-.3)<.0001)
  ui.smoothing=0
  ui.me.yaw=-.4
  near(view.camera().rot,start.rot+.4)
  ui.smoothing=35
})
test('heading smoothing crosses ±π without a full rotation and resets for a new car',()=>{
  ui.me={...ui.me,yaw:Math.PI-.06-view.point(ui.me.s).a}
  const start=view.camera()
  ui.me.yaw-=Math.PI*2-.12
  ui.clock+=.05
  const crossing=view.camera()
  assert.ok(start.rot>crossing.rot && start.rot-crossing.rot<.12)
  ui.me.yaw+=1.7
  ui.clock+=.02
  assert.ok(Math.abs(view.camera().rot-crossing.rot)<.08)
  ui.me={...ui.me,yaw:0}
  near(view.camera().rot,-view.point(ui.me.s).a-Math.PI/2)
})
test('sliding either way keeps the chase view near the velocity and the cockpit near the nose',()=>{
  const original=ui.me
  for(const dir of [-1,1]){
    ui.me={...original,v:24,yaw:.5*dir,slipAngle:.5*dir}
    ui.cameraMode='chase'
    const cam=view.camera()
    near(cam.slip,.4*dir)
    near(cam.rot,-cam.p.a-.1*dir-Math.PI/2)
    ui.cameraMode='onboard'
    near(view.camera().slip,.064*dir)
    near(ui.me.yaw,.5*dir)
  }
  delete ui.cameraMode
  ui.me=original
})
test('steeper pitch expands road visibility and flat view remains available',()=>{
  ui.me.v=90;ui.angled=true
  const cam=view.camera()
  near(cam.pitch*180/Math.PI,60)
  assert.ok(ahead(cam)>145)
  ui.angled=false
  const flat=view.camera()
  near(flat.pitch,0)
  assert.ok(ahead(flat)<ahead(cam))
  near(flat.rot,cam.rot)
  ui.angled=true
})
test('projected sprites match the road scale even at the edge of the frame',()=>{
  ui.angled=true
  for(const speed of [0,90]){
    ui.me.v=speed
    const cam=view.camera()
    for(const [u,v] of [[0,0],[-7,-11],[5,5]]){
      const p={x:cam.p.x+cam.co*u+cam.si*v,y:cam.p.y-cam.si*u+cam.co*v}
      assert.ok(view.project(cam,p,-cam.rot))
      const diff=(dx,dy)=>view.ground(cam,{x:p.x+(cam.co*dx+cam.si*dy)*.001,y:p.y+(cam.co*dy-cam.si*dx)*.001})
      const l=diff(-1,0),r=diff(1,0),t=diff(0,-1),b=diff(0,1)
      near(matrix[0],(r.x-l.x)*500);near(matrix[1],(r.y-l.y)*500)
      near(matrix[2],(b.x-t.x)*500);near(matrix[3],(b.y-t.y)*500)
    }
  }
})
test('both projections cover the viewport at speed with no clipped buffer samples',()=>{
  Object.assign(ui.me,{v:91,s:240,t:20,yaw:Math.PI})
  for(const [width,height] of [[926,428],[428,926],[320,810],[1280,720],[2560,1440],[3440,1080]]){
    ui.innerWidth=width;ui.innerHeight=height;ui.quality='Low'
    view.sizeScreen()
    for(const angled of [true,false]){
      ui.angled=angled
      const cam=view.camera()
      assert.ok(cam.radius<=200.000001)
      rows=[]
      view.drawWorld(0)
      assert.ok(node('track').hidden)
      let sum=0
      for(const [src,x,y,w,h,dx,dy,dw,dh] of rows){
        assert.ok(x>=0&&y>=0&&w>0&&h>0)
        assert.ok(x+w<=src.width&&y+h<=src.height)
        assert.equal(dx,0);assert.equal(dy,sum);assert.equal(dw,node('scene').width)
        sum+=dh
      }
      assert.equal(sum,node('scene').height)
    }
    ui.angled=true;ui.quality='High';view.sizeScreen()
    rows=[]
    view.drawWorld(0)
    assert.ok(node('track').hidden)
    assert.equal(rows.reduce((n,row)=>n+row[8],0),node('scene').height)
    ui.angled=false
    view.drawWorld(0)
    assert.ok(!node('track').hidden)
    assert.match(node('track').style.transform,/perspective\(.*rotateX\(/)
  }
})
test('graded terrain stays aligned through crests, full lock and the lap seam',()=>{
  for(const track of ['laguna','spa']){
    view.setTrack(track)
    ui.angled=true;ui.quality='Auto';ui.smoothing=0
    for(const [w,h] of [[428,926],[926,428],[2560,1440]]){
      ui.innerWidth=w;ui.innerHeight=h;view.sizeScreen()
      for(const s of [-10,0,210,920,1060,2010,2085,2170,2257,2480,view.length()-.5]){
        for(const yaw of [0,Math.PI/3,Math.PI]){
          ui.me={s,v:81,t:-3,yaw,d:{out:''}}
          const cam=view.camera(),curve=cam.hill
          const top=-cam.y/(cam.cr-cam.y*cam.sr/cam.f)
          const bottom=(h-cam.y)/(cam.cr+(h-cam.y)*cam.sr/cam.f)
          const zero=curve.projectRow(0)
          near(zero,0)
          let last=top-1
          for(let j=0;j<=180;j++){
            const y=top+(bottom-top)*j/180,projected=curve.projectRow(y)
            assert.ok(projected>last)
            near(curve.inverse(projected),y)
            last=projected
          }
          if(yaw===0&&track==='laguna'&&s===2257)assert.ok(curve.projectRow(-5)>-4)
          if(yaw===0&&track==='spa'&&s===1060)assert.ok(curve.projectRow(-5)<-6)
        }
      }
    }
  }
  view.setTrack('spa')
  ui.smoothing=35
})
test('wrong-way cue tracks real heading and yields to retirement',()=>{
  ui.me.yaw=Math.PI
  view.drawHud();assert.equal(node('warning').textContent,'Wrong way')
  ui.me.d.out='Fire'
  view.drawHud();assert.equal(node('warning').textContent,'Retired')
  ui.me.d.out='';ui.me.yaw=0
  view.drawHud();assert.notEqual(node('warning').textContent,'Wrong way')
})
test('reverse stays visible in the gear box with or without a special ability meter',()=>{
  const previous=ui.me
  ui.touch=true
  for(const kind of [undefined,'formula','stock','bike','pod','chariot']){
    ui.me={...previous,kind,v:1,reverse:true,energy:.7}
    view.drawHud()
    assert.equal(node('gear').textContent,'R')
    ui.me.reverse=false
    view.drawHud()
    assert.notEqual(node('gear').textContent,'R')
  }
  ui.me=previous
  delete ui.touch
})
test('each field paints its grid and shared service bays in the same place on every lap',()=>{
  ui.quality='High'
  for(const track of ['spa','laguna','indy'])for(const size of [6,12,22]){
    view.setTrack(track)
    ui.startGrid=view.Roster.grid([],size)
    ui.colors=ui.startGrid.map(car=>car.color)
    const {bays}=view.Pit.layout(ui.startGrid)
    const checkPoint=(drawn,p)=>{near(drawn.x,p.x);near(drawn.y,p.y)}
    for(const lap of [0,3]){
      slots=[];garages=[]
      const s=lap*view.length()
      ui.me.s=s-7-8*(size-1)
      view.drawWorld(0)
      assert.equal(slots.length,size)
      slots.forEach((p,id)=>checkPoint(p,view.point(s-7-8*id,id%2?3:-3)))
      assert.equal(garages.length,bays.length)
      garages.forEach(({label,origin},i)=>{
        assert.equal(Number(label),i+1)
        checkPoint(origin,view.point(s+bays[i].stop,view.Pit.stall))
      })
      // Returning to the same canonical tile reuses the previous lap.
      ui.me.s+=view.length()
      view.drawWorld(0)
      assert.equal(slots.length,size)
      ui.me.s=s+400
      view.drawWorld(0)
    }
  }
})

test('oval banking lifts the outer wall with the car still at the pivot, and local flags clear',()=>{
  view.setTrack('indy')
  ui.angled=true;ui.smoothing=0;ui.clock=13
  ui.me={id:0,s:700,t:0,v:72,yaw:0,d:{out:''}}
  const cam=view.camera(),outer=view.ground(cam,view.point(700,8)),inner=view.ground(cam,view.point(700,-8))
  assert.ok(outer.y<inner.y)
  near(view.ground(cam,cam.p).y,cam.y)
  ui.cars=[ui.me,{id:1,s:850,t:0,hazard:2,d:{out:'Crash'}}]
  view.drawHud()
  assert.equal(node('grade').textContent,'T1 · 9.2°')
  assert.equal(node('cautionText').textContent,'Double yellow · 150 m')
  ui.me.s=875;ui.clock+=.15;view.drawHud()
  assert.equal(node('cautionText').textContent,'Green · Clear')
  ui.clock+=2;view.drawHud()
  assert.ok(node('caution').hidden)
  ui.angled=false;ui.me.s=700
  const flat=view.camera()
  near(view.ground(flat,view.point(700,8)).y,flat.y)
})

test('online chase rotation advances between packets while the race clock stands still',()=>{
  let ms=100
  ui.performance={now:()=>ms}
  ui.Online.active=true
  ui.smoothing=35
  ui.me={...ui.me,walk:null,s:82,t:0,v:50,yaw:0,d:{out:''}}
  ui.state='run'
  const start=view.camera().rot
  ui.me.yaw=.5
  ms+=16
  const next=view.camera().rot
  ms+=16
  const third=view.camera().rot
  assert.ok(start>next&&next>third&&start-third<.15)
  ui.Online.active=false
})

test('touch road covers every row without pattern transforms when riding, rotating and changing cameras',()=>{
  const ctx=node('scene').getContext()
  ctx.createPattern=()=>assert.fail('touch requested a CanvasPattern')
  ui.touch=true
  ui.devicePixelRatio=3
  ui.smoothing=0
  const kart={s:700,t:5,v:0,yaw:.2,isKart:true,d:{}}
  ui.me={...kart,isKart:false,walk:{kart:true},kart}
  for(const [w,h] of [[428,746],[926,350],[393,852]]){
    ui.innerWidth=w;ui.innerHeight=h
    node('gameRoot').getBoundingClientRect=()=>({left:0,top:0,width:w,height:h})
    node('footButtons').getBoundingClientRect=()=>({left:w-280,top:h-280,width:260,height:260})
    for(const id of ['crewInfo','getKart','goFun','runPad'])node(id).getBoundingClientRect=()=>({width:0,height:0})
    for(const quality of ['Low','Auto','High']){
      ui.quality=quality
      view.sizeScreen()
      for(const mode of ['angled','chase','flat']){
        ui.tracksideMode=()=>mode
        // A saved flat racing view must not suppress the chosen kart tilt.
        ui.angled=false
        let last
        for(const comet of [false,true]){
          kart.comet=comet
          const cam=view.camera()
          if(last){near(cam.pitch,last.pitch);near(cam.k,last.k);near(cam.y,last.y)}
          last=cam
          assert.equal(cam.chase>0,mode==='chase')
          assert.equal(cam.pitch>0,mode!=='flat')
          if(mode==='angled')assert.ok(w/cam.k>=17.99)
          assert.ok(cam.radius<=116.001)
          rows=[]
          view.Terrain.move(cam,ctx,quality==='Low')
          assert.ok(node('track').hidden)
          if(mode==='flat'){
            assert.equal(rows.length,1)
            assert.equal(rows[0][0],node('track'))
            continue
          }
          let bottom=0
          for(const [src,x,y,sw,sh,dx,dy,dw,dh] of rows){
            assert.ok(src.width<=3845&&src.height<=3845)
            assert.ok(x>=0&&y>=0&&sw>0&&sh>0&&x+sw<=src.width&&y+sh<=src.height)
            assert.equal(dx,0);assert.equal(dy,bottom);assert.equal(dw,ctx.canvas.width)
            bottom+=dh
          }
          assert.equal(bottom,ctx.canvas.height)
        }
      }
    }
  }
})

test('scaled and offset touch controls leave the walking driver in the clear on either side of the road',()=>{
  ui.me={walk:{s:0,t:0}}
  ui.tracksideMode=()=>'angled'
  view.setTrack('spa')
  for(const [w,h] of [[375,622],[667,320]]){
    ui.innerWidth=w;ui.innerHeight=h
    view.sizeScreen()
    const box=(id,x,y,width,height)=>node(id).getBoundingClientRect=()=>({
      left:20+x/2,right:20+(x+width)/2,top:16+y/2,bottom:16+(y+height)/2,width:width/2,height:height/2})
    box('gameRoot',0,0,w,h)
    box('crewInfo',w/2-66,80,132,55)
    for(const layout of ['standard','mirror']){
      ui.document.documentElement={dataset:{layout}}
      const mirrored=layout==='mirror'
      box('footButtons',mirrored?16:w-316,h-300,300,284)
      box('goFun',mirrored?w-234:128,h-164,106,44)
      for(const t of [-10,10]){
        ui.me.walk.t=t
        const p=view.ground(view.camera(),view.point(0,t))
        if(h>w)assert.ok(p.y>160&&p.y<h-315)
        else if(mirrored)assert.ok(p.x>329&&p.x<w-245)
        else assert.ok(p.x>245&&p.x<w-329)
      }
    }
  }
})

test('zoom scales every racing lens around the wider default while keeping the road and subjects in view',()=>{
  const car={s:2170,t:-3,v:90,yaw:0,d:{out:''}}
  ui.state='run';ui.quality='Auto';ui.smoothing=0
  view.setTrack('laguna')
  for(const [w,h] of [[320,568],[428,926],[926,428],[1280,720],[2560,1440]]){
    ui.innerWidth=w;ui.innerHeight=h;view.sizeScreen()
    node('gameRoot').getBoundingClientRect=()=>({left:0,top:0,width:w,height:h})
    for(const id of ['footButtons','crewInfo','getKart','goFun','runPad'])node(id).getBoundingClientRect=()=>({width:0,height:0})
    for(const subject of ['formula','stock','bike','pod','chariot','foot','kart','comet']){
      const walking=['foot','kart','comet'].includes(subject)
      const kart=walking&&subject!=='foot'
      ui.me={...car,stock:subject==='stock',kind:subject,
        walk:walking?{s:2180,t:12,kart}:null,kart:kart?{...car,isKart:true,comet:subject==='comet',z:0}:null}
      ui.cars=[ui.me]
      for(const mode of ['flat','angled','chase','onboard']){
        if(walking&&mode==='onboard')continue
        ui.cameraMode=mode;ui.angled=mode!=='flat'
        ui.tracksideMode=()=>walking&&mode
        view.setCameraZoom(100)
        const base=view.camera()
        for(const zoom of [75,95,140,190,100]){
          view.setCameraZoom(zoom)
          const cam=view.camera()
          assert.ok(cam.radius<=(kart?116.001:200.001))
          // Flat lenses cannot change perspective to bring distant
          // corners back into the road cache. At speed they hit its edge.
          const floor=mode==='flat'&&!walking?Math.hypot(w/2,cam.y)/200:0
          near(cam.k,Math.max(floor,base.k*zoom/100))
          near(cam.rot,base.rot)
          const self=ui.me.kart||ui.me.walk||ui.me
          const anchor=view.ground(cam,view.point(self.s,self.t))
          assert.ok(anchor.x>0&&anchor.x<w&&anchor.y>0&&anchor.y<h)
          if(cam.hill)near(cam.hill.inverse(cam.hill.projectRow(-14)),-14)
        }
        view.setCameraZoom('bad')
        near(view.camera().k,base.k)
      }
    }
  }
})

test('minimap follows the driver, keeps the parked vehicle and uses park coordinates for the Comet',()=>{
  const ctx=node('map').getContext(),dots=[],rings=[]
  let marker,heading
  ctx.translate=(x,y)=>{marker={x,y}}
  ctx.rotate=yaw=>{heading=yaw}
  ctx.arc=(x,y,r)=>{dots.push([x,y]);rings.push(r)}
  ui.me={s:33,t:2,v:0,yaw:.1,human:true,d:{out:''},color:'#df0'}
  ui.cars=[ui.me]
  ui.count=3;ui.litPairs=()=>0;node('gantry').dataset={stage:'0'}
  view.setTrack('spa')
  const verify=driver=>{
    const p=view.point(driver.s,driver.t)
    near(marker.x,p.x);near(marker.y,p.y);near(heading,p.a+driver.yaw)
  }
  view.drawHud()
  verify(ui.me)
  ui.me.walk={s:831,t:-14,safe:true,yaw:.52}
  dots.length=0
  view.drawMap()
  verify(ui.me.walk)
  assert.equal(dots.length,1)
  near(dots[0][0],view.point(ui.me.s).x)
  ui.me.walk.kart=true
  ui.me.kart={s:1501,t:1,yaw:-.27}
  view.drawMap()
  verify(ui.me.kart)
  Object.assign(ui.me.kart,{park:true,s:-190,t:-6,nextRing:1})
  ui.Kart={parkS:240,parkT:165,rings:[{s:20,t:0},{s:80,t:51}]}
  rings.length=0
  view.drawMap()
  near(marker.x,-6*130/240);near(marker.y,190*130/240)
  near(heading,ui.me.kart.yaw-Math.PI/2)
  assert.ok(rings[1]>rings[0])
  delete ui.Kart
})

test('Bikes and Pods show their race move while only the mixed grid offers kicks and theft tips',()=>{
  ui.count=-1;ui.touch=true
  for(const mixed of [true,false])for(const kind of ['bike','pod']){
    ui.mixedSeries=mixed
    ui.me={s:0,t:0,v:0,yaw:0,d:{out:''},kind,engineOff:true,energy:1}
    ui.cars=[ui.me]
    view.drawHud()
    assert.equal(node('chaosBoost').hidden,false)
    assert.equal(node('chaosBoost').textContent,kind==='pod'?'Boost':mixed?'Wheelie / Kick':'Wheelie')
    assert.equal(!!node('leaveTip').hidden,!mixed)
  }
})
