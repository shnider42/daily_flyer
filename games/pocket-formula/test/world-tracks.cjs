'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const track=new Function(readFileSync(join(__dirname,'../public/track.js'),'utf8')+`
  return {setTrack,at,barrier,gravel,mapTransform,angle,
    get road(){return road},get length(){return L}}
`)()
const {setTrack,at,barrier,gravel,angle,mapTransform}=track

for(const [name,length,winding,rise] of [
  ['suzuka',5807,0,40],['imola',4909,-1,35],['monaco',3337,1,43]
]){
  test(name+' is a smooth, metre-spaced lap with a clear pit straight and readable minimap',()=>{
    setTrack(name)
    const road=track.road
    assert.equal(track.length,length)
    assert.equal(road.length,length)
    let rotation=0,scale=1,x=0,y=0,turn=0,peak=0
    const correction=mapTransform({
      rotate(v){rotation=v},scale(v){scale=v},translate(dx,dy){x=dx;y=dy}
    })
    const markerRadius=130*correction*scale
    for(const [i,p] of road.entries()){
      const next=at(i+1)
      assert.ok(Math.abs(Math.hypot(next.x-p.x,next.y-p.y)-1)<.0001)
      assert.ok(p.section&&p.safe>0&&p.safe<=p.limit)
      assert.ok(Math.abs(p.grade)<.11&&Math.abs(p.vertical)<.0015)
      assert.ok(Math.abs(next.vertical-p.vertical)<.0001)
      peak=Math.max(p.height,peak)
      turn+=angle(next.a-p.a)
      const dx=(p.x+x)*scale,dy=(p.y+y)*scale
      assert.ok(Math.abs(dx*Math.cos(rotation)-dy*Math.sin(rotation))+markerRadius<130)
      assert.ok(Math.abs(dx*Math.sin(rotation)+dy*Math.cos(rotation))+markerRadius<150)
    }
    assert.ok(Math.abs(turn-2*Math.PI*winding)<1e-6)
    assert.ok(Math.abs(peak-rise)<.05)
    for(let i=-245;i<=165;i++){
      assert.ok(Math.abs(at(i).k)<1e-8)
      assert.ok(!gravel(i,14)&&!gravel(i,-14))
    }
    setTrack('spa')
    setTrack(name)
    assert.equal(track.road,road)
  })
}

test('Suzuka climbs through the Esses, crosses under and over, then brakes after 130R',()=>{
  setTrack('suzuka')
  assert.deepEqual([1082,1213,1375,1544,1722].map(i=>Math.sign(at(i).k)),[-1,1,-1,1,-1])
  assert.ok(at(1800).height>at(805).height+26)
  const a=at(2580),b=at(4790)
  assert.ok(a.underpass&&!a.bridge&&b.bridge&&!b.underpass)
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.05)
  assert.ok(b.height-a.height>10&&Math.abs(Math.sin(a.a-b.a))>.99)
  assert.ok(at(2900).k<-.03&&gravel(2900,11))
  assert.ok(at(3790).k<0&&at(3972).k<0)
  assert.equal(at(4988).section,'130R')
  assert.ok(at(4988).limit>2*at(5295).limit&&at(5295).k>0&&at(5360).k<0)
})

test('Imola links the chicanes, hill at Piratella, dip at Acque Minerali and downhill double left',()=>{
  setTrack('imola')
  assert.deepEqual([704,776,897,1275,1367,1600].map(i=>Math.sign(at(i).k)),[-1,1,-1,-1,1,-1])
  assert.ok(at(1860).grade>.06&&at(2193).height>34)
  assert.ok(at(2675).height<13&&at(2785).grade>.06)
  assert.ok(at(3140).k>.015&&at(3208).k<-.02)
  assert.ok(at(3810).grade<-.07)
  for(const s of [3940,4115]){
    assert.equal(at(s).section,'Rivazza')
    assert.ok(at(s).k<0&&gravel(s,12)&&!gravel(s,-12))
  }
})

test('Monaco narrows before Sainte Dévote and the tunnel opens onto the harbour',()=>{
  setTrack('monaco')
  for(let i=0;i<track.length;i++){
    const p=at(i)
    assert.equal(p.tunnel,i>=1520&&i<=1910)
    assert.ok(!gravel(i,10)&&!gravel(i,-10))
    for(const side of [-1,1]){
      assert.ok(barrier(i,side)>=p.halfWidth+1)
      assert.ok(Math.abs(barrier(i+1,side)-barrier(i,side))<.23)
    }
  }
  assert.equal(barrier(0,1),12.6)
  assert.equal(barrier(1262,-1),7.75)
  assert.ok(at(855).height>42&&at(1262).grade<0)
  assert.ok(at(1262).k<-.04&&at(1262).limit<20)
  assert.equal(at(1911).section,'Port Hercule')
  assert.ok(at(1720).limit>60&&at(2190).limit<25)
  assert.deepEqual([2140,2190,2254,2424,2620,2677,2760,2815].map(i=>Math.sign(at(i).k)),[-1,1,-1,-1,-1,1,1,-1])
})
