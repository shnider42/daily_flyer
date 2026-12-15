'use strict'
// Small hand-painted travel posters. Render just the selected circuit.
const Paddock=(()=>{
  let last
  function paint(g,name){
    const {box,poly,line,disc,ellipse}=Landmark.brush(g)
    let seed=14
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    const japan=name==='suzuka',italy=name==='imola',harbor=name==='monaco'
    const oval=name==='talladega'||name==='indy',dry=name==='laguna',forest=name==='nord'
    const sky=g.createLinearGradient(0,0,0,246)
    const [top,base]=japan?['#56a5cf','#ffd1c8']:italy?['#f5905e','#ffe6a6']:harbor?['#4298d0','#fff1cc']:
      dry?['#77b0d0','#ffe3ad']:forest?['#4d758b','#ebd4a8']:oval?['#46549c','#f49e7e']:['#5492b2','#e6f2e4']
    sky.addColorStop(0,top);sky.addColorStop(1,base)
    box(0,0,960,318,sky)
    const sunX=japan?557:italy?590:oval?775:harbor?819:612
    disc(sunX,90,49,japan?'#ec5352':'#fff1bd')
    for(let i=0;i<22;i++){
      const x=rand()*985,y=rand()*95+8,w=rand()*185+24
      poly('#fff5e578',x-w,y,x-.4*w,y-3,x+w*.5,y-6,x+w,y-5,x+w*.6,y-1)
    }
    // A broken silhouette of distant hills behind the buildings.
    for(let j=0;j<3;j++){
      const y=110+40*j,points=[]
      for(let x=0;x<=980;x+=10){
        const wave=Math.sin(x*.009+1+j*5)*.68+Math.sin(x*.018+j*4)*.27+Math.sin(x*.035+j)*.12
        points.push(x,y+(oval?64:0)+(harbor?x*.09-38:14)-wave*(oval?8:50)+rand()*7)
      }
      poly(italy||dry?['#d48c58','#a56a45','#8c773d'][j]:['#6284a3','#47657e','#275b68'][j],0,318,...points,980,318)
    }
    function place(x,y,q,paint,angle=0){
      g.save();g.translate(x,y);g.rotate(angle);g.scale(q,q);paint(g);g.restore()
    }
    function hill(ink,x,y,r){ellipse(x,y,r,r*.22,ink,-.08)}
    function pine(x,y,h,ink){
      for(let k=0;k<3;k++){
        const w=h*(.11+.05*k)
        poly(ink,x-w,y-h*(.48-.24*k),x,y-h*(1-.2*k),x+w,y-h*(.48-.24*k))
      }
    }
    function poplar(x,y,h){
      box(x-1,y-h*.36,4,h*.36,'#47312b')
      ellipse(x,y-h*.55,h*.095,h*.49,'#133635')
      ellipse(x+2,y-h*.6,h*.055,h*.38,'#355432')
    }
    if(harbor){
      for(let layer=0;layer<2;layer++)for(let x=-10;x<960;){
        const w=13+Math.floor(rand()*44),h=18+rand()*(x<450?85:66)
        const y=layer?201:135+x*.042
        box(x,y-h,w,h,['#e1b089','#ffefd7','#ccc8b8','#f6e2c5'][Math.floor(rand()*4)])
        box(x+w*.74,y-h,w*.26,h,'#97695d88')
        box(x-2,y-h-2,w+3,3,'#bb6a51')
        for(let a=4;a<w*.74-2;a+=8)for(let b=5;b<h;b+=9)box(x+a,y-b,4,5,'#456070')
        for(let b=1;b<h;b+=14)box(x-1,y-b,w+2,2,'#fff2d8aa')
        x+=w+1
      }
      box(0,199,960,119,'#006d91');box(0,235,960,83,'#0397ac')
      for(let i=0;i<360;i++)box(rand()*960,200+rand()*119,2+rand()*44,1+rand()*2,i%3?'#9bf4df77':'#fff9cfad')
      for(let j=0;j<17;j++){
        const x=rand()*900,h=30+rand()*70
        line('#eeeadc',1.7,x,210,x,210-h)
        poly('#fff8e9',x-16,210,x+17,210,x+10,216,x-13,216)
      }
      place(511,243,.51,Landmark.yacht);place(734,284,1.48,Landmark.yacht)
      place(928,328,2.7,g=>Landmark.palm(g,1.7));place(153,288,2.9,g=>Landmark.palm(g,4))
    }else if(italy){
      hill('#9ca04c',490,252,583)
      for(let i=0;i<90;i++)line('#78683765',3,i*13,286,i*7+180,168)
      for(let i=0;i<22;i++){
        const x=rand()*960,y=162+rand()*67
        box(x,y,48,22,'#ffcb8b')
        box(x+34,y,14,22,'#b26244')
        poly('#9c4634',x-4,y,x+4,y-10,x+37,y-10,x+51,y)
        for(let a=0;a<3;a++)box(x+5+11*a,y+4,5,9,'#5e4440')
      }
      for(let i=0;i<29;i++)poplar(rand()*960,255,38+rand()*58)
      box(365,217,595,68,'#4f4642')
      for(let i=0;i<26;i++)box(380+i*23,222,19,30,'#252c33')
      poly('#ece4c8',348,215,941,204,960,216,365,226)
      place(759,268,1.13,Landmark.tower)
      hill('#2a4634',505,333,553)
      for(const x of [58,216,550,591,885,926])poplar(x,293,76+rand()*89)
      for(let j=0;j<3;j++)line(['#138455','#fff2cc','#e94029'][j],9,452,334+j*8,960,239+j*8)
    }else if(oval){
      for(let i=0;i<80;i++)pine(i*13,230,25+rand()*57,'#30354a')
      box(0,226,960,92,'#495064')
      for(let i=0;i<3;i++)line(['#fbeace','#fff1d1','#daa34d'][i],4,390,246+19*i,940,235+15*i)
      if(name==='indy')for(let i=0;i<8;i++){
        const w=63-i*4
        box(715-w,205-20*i,w*2,23,'#2b3243');box(717-w,205-20*i,w*2,9,'#56719a')
        box(695-w,200-20*i,w*2+40,5,'#fff3e2')
        line('#fff3e2',2,715,57,715,15)
      }
      for(let i=0;i<6;i++){
        const x=180+150*i
        line('#1e3144',4,x,209,x,105)
        for(let j=-2;j<=2;j++)for(let k=0;k<2;k++)disc(x+8*j,105+8*k,3.6,'#fffdbb')
      }
      poly('#1e2636',478,318,960,164,960,318)
      for(let j=0;j<1400;j++){
        const x=500+rand()*460,y=323-(x-490)*.3+rand()*148
        box(x,y,6,5,['#f77747','#9db1cd','#faf3cd','#4365af'][j%4])
      }
    }else{
      if(japan)place(730,268,1.08,g=>Landmark.wheel(g,5))
      if(forest){
        for(let j=0;j<8;j++){
          const h=j===5?124:31+rand()*62,x=570+j*25
          box(x,185-h,27,h,'#3b4045')
          poly('#282e30',x-3,188-h,x+14,165-h,x+30,188-h)
          box(x+8,201-h,5,12,'#e3bf83')
        }
      }
      if(dry){
        for(let j=0;j<5;j++)hill(j%2?'#d5a153':'#c99244',j*176+55,255,390)
        for(let j=0;j<11;j++){
          const x=rand()*960,h=rand()*68+30
          line('#383426',7,x,262,x+4,261-h,x-11,263-h*.75)
          ellipse(x,260-h,h*.86,h*.2,'#484d2d',-.038)
          ellipse(x+15,252-h,h*.5,h*.16,'#7c7433')
        }
      }else for(let i=0;i<140;i++){
        const x=rand()*960,h=rand()*(japan?47:106)
        pine(x,242+rand()*56,28+h,i%2?'#143d42':'#225452')
      }
      hill('#133037',501,365,700)
      for(let k=0;k<3;k++){
        g.beginPath();g.moveTo(100,322+k*9);g.bezierCurveTo(678,350+k*9,631,274+k*9,960,261+k*9)
        g.strokeStyle=['#ede8d9','#d54c4c','#384452'][k];g.lineWidth=k===2?19:8;g.stroke()
      }
      if(japan){
        for(const side of [1,-1])for(let i=0;i<110;i++){
          const x=side>0?rand()*286:1022-rand()*170,y=rand()*114+(side>0?2:143)
          disc(x,y,rand()*22+5,['#b86e7f','#f797aa','#ffd0d3','#fff1ec'][i%4])
        }
        for(let i=0;i<62;i++)ellipse(rand()*960,rand()*270,5,2,'#ffe4dd',rand()*5)
      }else for(let i=0;i<12;i++)pine(768+rand()*201,327,65+rand()*118,'#0c3038')
    }
    // Sparse print grain, seeded so changing an option never shuffles the scene.
    for(let i=0;i<4400;i++)box(rand()*960,rand()*318,1.6,1.4,i%2?'#fff9e81f':'#18223712')
  }
  function show(track){
    const key=track+me.stock
    if(key===last)return
    last=key
    paint($('landscape').getContext('2d'),track)
    for(const b of $('trackChoice').querySelectorAll('button')){
      const name=b.dataset.track,ctx=b.querySelector('canvas').getContext('2d')
      const path=shapes[name]
      if(!path)continue
      ctx.clearRect(0,0,132,90)
      ctx.lineJoin='round'
      ctx.strokeStyle='#0a121d';ctx.lineWidth=9;ctx.stroke(path)
      ctx.strokeStyle=track===name?(me.stock?'#ffbd3d':'#dcff39'):'#dbe8eb'
      ctx.lineWidth=5;ctx.stroke(path)
    }
  }
  const shapes={
    suzuka:new Path2D('M93,37 122,49 125,53 124,58 123,59 121,60 109,56 102,58 97,54 95,53 87,54 85,52 84,47 82,45 80,44 74,43 70,44 67,46 59,57 53,58 51,55 49,42 50,36 49,34 47,35 43,45 37,48 29,49 25,48 21,46 15,41 13,40 9,42 7,47 8,49 10,50 22,52 55,50 59,49 62,46 68,34 72,34 75,31 78,31Z'),
    imola:new Path2D('M79,30 63,24 38,22 35,25 30,27 27,30 17,45 16,53 8,59 7,60 7,62 10,64 26,65 37,68 41,68 44,66 47,61 49,48 52,45 54,44 61,47 78,51 80,52 81,55 83,56 97,56 112,52 122,52 125,50 125,43 122,40 101,37Z'),
    monaco:new Path2D('M18,50 24,28 27,25 48,27 76,27 79,26 81,23 82,19 82,13 84,10 87,9 103,7 105,7 106,9 104,17 105,20 108,19 111,14 113,12 118,14 121,16 120,20 112,32 105,37 98,39 64,40 57,43 51,39 39,34 37,33 35,34 33,36 26,49 26,52 27,58 26,63 24,65 21,67 19,69 19,80 17,82 14,83 12,82 11,79Z'),
    spa:new Path2D('M23,74 14,83 12,83 14,74 16,68 28,51 30,46 33,44 38,42 52,28 89,8 94,10 100,7 103,7 116,19 116,22 113,23 107,18 104,17 95,23 80,29 79,31 78,34 79,39 82,43 85,44 104,47 106,50 105,55 106,58 119,63 120,66 117,73 115,75 110,75 102,73 94,68 82,55 77,53 67,52 64,52 53,60 46,62 39,65 37,62 36,62Z'),
    laguna:new Path2D('M42,28 33,45 34,60 36,61 40,60 44,47 47,45 50,46 55,50 56,53 55,57 43,72 43,74 44,77 64,83 68,83 72,81 90,68 99,64 99,63 95,59 96,51 94,46 89,43 67,33 64,30 62,28 57,10 56,7 54,7 52,8Z'),
    indy:new Path2D('M66,17 25,17 19,19 14,22 9,29 7,37 7,56 9,62 12,66 19,71 27,73 106,73 114,71 120,66 123,62 125,56 125,37 123,29 118,22 113,19 107,17Z'),
    nord:new Path2D('M69,73 65,72 65,76 64,79 59,82 48,83 42,82 37,69 32,66 37,62 40,58 42,53 41,52 43,47 42,44 37,43 37,42 39,40 40,36 42,36 46,37 47,35 51,32 49,29 51,24 52,19 58,21 64,21 72,18 76,12 79,11 80,12 78,16 79,17 80,14 82,11 84,7 93,9 95,10 96,12 99,13 100,16 98,17 97,21 98,27 98,29 96,31 94,36 92,39 89,40 86,40 85,42 85,43 90,44 91,46 91,47 78,66 76,72 73,74Z'),
    talladega:new Path2D('M41,26 20,29 15,32 11,36 7,43 7,51 10,58 15,63 20,66 25,67 108,67 113,65 118,62 122,58 124,53 125,46 123,39 118,33 112,29 70,24 59,24Z')
  }
  return {show}
})()
