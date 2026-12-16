'use strict'

// Two seamless strips, painted once in elevation. The arena projects the
// 32 m grandstand and 16 m low wall independently of the race simulation.
globalThis.CircusStands = (() => {
  const gold='#ffbc59', light='#ffe298', ink='#421f22', rust='#a64724'
  function build(){
    let seed=41, g, width
    const rnd=()=> (seed=seed*16807%2147483647)/2147483647
    const pick=colors=>colors[Math.floor(rnd()*colors.length)]
    function sheet(w,h){
      const c=document.createElement('canvas')
      width=c.width=w
      c.height=h
      g=c.getContext('2d')
      return c
    }
    function box(color,x,y,w,h){
      g.fillStyle=color
      g.fillRect(x,y,w,h)
    }
    function poly(color,...xy){
      g.fillStyle=color
      g.beginPath()
      for(let i=0;i<xy.length;i+=2)g.lineTo(xy[i],xy[i+1])
      g.fill()
    }
    function oval(color,x,y,r,h=r,a=0){
      g.fillStyle=color
      g.beginPath()
      g.ellipse(x,y,r,h,a,0,Math.PI*2)
      g.fill()
    }
    function shade(y,h,...colors){
      const paint=g.createLinearGradient(0,y,0,y+h)
      colors.forEach((c,i)=>paint.addColorStop(i/(colors.length-1),c))
      return paint
    }
    function course(y,h){
      box(shade(y,h,'#af5026','#ed9950','#c06a34'),0,y,width,h)
      for(let x=0;x<width;x+=128){
        box(pick(['#ffda7d24','#ffeeac42','#6e1e221a']),x,y,128,h)
        box('#8c4028',x,y,2,h)
        box('#ffc169',x+2,y+2,1,h-2)
        for(let i=0;i<14;i++){
          const u=x+3+rnd()*119, v=y+rnd()*h
          poly('#76222630',u,v,u+2+rnd()*8,v-2,u,v+1+rnd()*5)
        }
      }
      box('#8d3626',0,y,width,2)
      box('#ffe28f',0,y+2,width,1)
    }
    function cornice(y,h){
      box(ink,0,y,width,h)
      box(shade(y,h,light,gold,'#b7612f','#632821'),0,y,width,h*.82)
      box('#ffefab',0,y,width,2)
      box('#f38a36',0,y+h*.76,width,1)
    }
    // The wreath and stylised eagle recur on the tympanum and standards.
    function eagle(x,y,scale){
      g.save()
      g.translate(x,y)
      g.scale(scale,scale)
      for(const side of [-1,1]){
        g.scale(side,1)
        for(let n=0;n<9;n++){
          const a=n*.28
          oval(gold,24*Math.sin(a),22*Math.cos(a),5,1.65,-a+.48)
        }
        poly(gold,0,-6,10,-10,18,-15,14,-5,0,4)
        for(let n=0;n<4;n++)poly(light,4,-7+n*3,16-n,-13+n*5,6,-2+n*3)
        g.scale(side,1)
      }
      poly(light,-6,12,-2,1,-4,-6,-2,-13,1,-14,6,-10,2,-10,4,-6,2,1,6,12)
      g.restore()
    }
    function flag(x,y){
      box(ink,x-3,y,6,204)
      box(gold,x-3,y,2,204)
      poly(ink,x-7,y-4,x,y-22,x+7,y-4,x,y+4)
      poly(light,x-7,y-4,x,y-22,x,y+4)
      oval('#924023',x,y+3,6)
      oval(gold,x-1,y,3)
      g.save()
      g.translate(x,y+10)
      const cloth=new Path2D('M0 0 C71 -18 65 26 119 11 Q153 4 187 29 Q140 13 103 40 Q64 56 0 47Z')
      g.fillStyle='#bb251a'
      g.fill(cloth)
      g.clip(cloth)
      g.fillStyle='#731d1c'
      g.fill(new Path2D('M52 -8 Q95 72 129 -6 L119 50 L71 61 Z'))
      g.fillStyle='#f0451c'
      g.fill(new Path2D('M0 1 Q52 -14 86 26 Q56 1 0 17Z M116 12 Q138 -3 190 31 L135 17 L116 36Z'))
      g.strokeStyle='#ff9541'
      g.lineWidth=4
      g.stroke(cloth)
      eagle(32,22,.78)
      g.restore()
    }
    function arches(){
      for(const x of [48,816,1200])flag(x,29+rnd()*46)
      box(shade(175,246,'#ffc166','#e29244','#9e4327'),0,170,width,g.canvas.height-170)
      for(let row=0;row<4;row++){
        const y=228+row*34
        box('#99512b36',0,y,width,1)
        for(let j=0;j<16;j++)box('#99512b36',j*96+row%2*48,y,1,33)
      }
      for(let i=0;i<8;i++){
        const x=96+192*i
        for(let j=0;j<15;j++){
          const a=Math.PI*(j/15+1), b=a+.202
          poly(pick(['#ffd579','#f6ac54','#ec9748']),x+89*Math.cos(a),301+89*Math.sin(a),
            x+89*Math.cos(b),301+89*Math.sin(b),x+70*Math.cos(b),301+70*Math.sin(b),
            x+70*Math.cos(a),301+70*Math.sin(a))
        }
        oval(ink,x,301,72)
        box(ink,x-72,301,144,120)
        oval('#723026',x+8,310,64)
        box(shade(310,102,'#723026','#bc552c'),x-56,310,128,113)
        poly('#321d22',x+38,255,x+72,293,x+72,419,x+12,419)
        poly('#712d23',x-16,210,x+19,210,x+12,242,x-6,244)
        poly(light,x-20,207,x+19,207,x+9,239,x-10,239)
        for(const u of [x-86,x+86]){
          box('#ffcb77',u-7,280,14,142)
          box('#b46637',u,280,6,142)
          box('#993d27',u-11,281,22,11)
          box(light,u-11,278,22,5)
        }
      }
      cornice(163,28)
      for(let x=0;x<width;x+=12){
        box(rust,x,191,8,7);box('#ffe997',x,191,6,4)
      }
      const x=480
      poly(ink,x-217,165,x,57,x+217,165,x+204,183,x-204,183)
      poly(light,x-216,159,x,56,x+215,159,x+211,163,x,67,x-211,163)
      poly('#a44828',x-168,156,x,83,x+168,156)
      poly('#702a21',x-168,156,x,83,x+168,156,x,92)
      for(let i=-18;i<=18;i++)box(gold,x+11*i-3,70+5.3*Math.abs(i),6,5)
      eagle(x,125,1.25)
      for(let s=1;s<4;s++)for(const side of [-1,1]){
        const r=16-s*3
        oval(gold,x+side*s*33,149-r,r,r*.85)
        oval('#9e4228',x+side*s*33+2,150-r,r*.8,r*.72)
      }
    }
    // Center a stair aisle on the tile seam to avoid cropping spectators.
    function crowd(top,rows,step,spacing){
      const robes=['#8d2820','#662524','#e3491e','#cd8640','#463432','#fecc7e','#214045','#efb26b','#e3a65d','#872120']
      const faces=['#d67932','#ef9f57','#b6532c','#fecc82']
      const k=spacing/22
      for(let row=0;row<rows;row++){
        const y=top+row*step
        box('#8e4329',0,y+step,width,step)
        box('#f5b458',0,y+step,width,2)
        for(let n=0;n<width/spacing;n++){
          const x=(n+.3+rnd()*.38)*spacing
          if(Math.abs((x+192)%384-192)<.91*spacing)continue
          const v=y+k*(rnd()*20-7), face=pick(faces), robe=pick(robes)
          for(let side=-1;side<=1;side+=2){
            if(rnd()>.25)continue
            const u=x+side*(5+rnd()*14)*k,h=v-k*(7+rnd()*18)
            if(rnd()<.07 && x>56 && x<width-56){
              box(ink,u-1,h-27,2,33)
              poly(pick(['#ed461d',light,'#2e5953']),u,h-27,u+34,h-22,u,h-13)
            }
            poly(ink,x,v+14*k,u-k*2,h,u+k*3,h,x+12*k*side,v+15*k)
            poly(face,x+side*8*k,v+9*k,u-k*2,h,u+k,h,x+side*5*k,v+9*k)
            oval(face,u,h,2.5*k,k*4)
          }
          oval(ink,x,v+22*k,12*k,17*k)
          oval(robe,x-2*k,v+21*k,9*k,14*k)
          poly('#ffce7288',x-10*k,v+12*k,x,v+6*k,x-6*k,v+25*k)
          const lean=(rnd()-.5)*7*k,u=x+lean
          oval(ink,u,v,6.7*k,(8+rnd()*2)*k)
          oval(face,u-k,v+k,4.8*k,6*k)
          oval(light,u-4*k,v,1.6*k,3*k)
          oval(rnd()<.18?gold:ink,u+k,v-4*k,6.1*k,3.8*k,lean*.12)
          if(spacing>16){
            box('#6a2622',u-4,v,2,1)
            box('#6a2622',u,v,1.8,1)
            oval(ink,u-2*k,v+5*k,2.5*k,rnd()*1.8+.35)
          }
        }
      }
    }
    function canopy(x,w,y){
      g.save()
      g.translate(x,y)
      g.scale(w/384,1)
      const cloth=new Path2D('M0 0 Q192 63 384 0 L384 51 Q192 163 0 51 Z')
      g.fillStyle='#651922'
      g.fill(cloth)
      for(let j=0;j<5;j++){
        g.fillStyle=['#af211c','#dc3d1c','#b82c1c','#ec4923','#bd251c'][j]
        g.beginPath()
        g.moveTo(0,9*j)
        g.quadraticCurveTo(192,65+j*19,384,9*j)
        g.quadraticCurveTo(192,66+j*19,0,9*j+13)
        g.fill()
      }
      g.strokeStyle='#ffaf45'
      g.lineWidth=3
      g.stroke(cloth)
      for(let j=1;j<16;j++){
        const u=j/16,y=51+224*u*(1-u)
        poly(gold,j*24-3,y,j*24+3,y,j*24+2,y+4,j*24+4,y+12,j*24-4,y+12,j*24-2,y+4)
      }
      g.restore()
      for(const u of [x,x+w]){
        box(ink,u-4,y-10,8,125)
        box(gold,u-4,y-10,2,125)
        oval(ink,u,y-10,9)
        oval(gold,u-2,y-12,6)
      }
    }
    function standard(x,y,w,h){
      for(const [off,color] of [[6,'#42182377'],[0,'#921823']]){
        poly(color,x-w/2+off,y,x+w/2+off,y,x+w/2+off,y+h*.82,x+off,y+h,x-w/2+off,y+h*.82)
      }
      box('#da351d',x-w*.41,y,w*.54,h*.81)
      box('#fb6928',x-w*.32,y,w*.075,h*.84)
      for(const u of [x-w*.45,x+w*.41])box(gold,u,y,w*.04,h*.8)
      poly(gold,x-w*.5,y+h*.75,x,y+h*.93,x+w*.5,y+h*.75,x+w*.5,y+h*.79,x,y+h*.97,x-w*.5,y+h*.79)
      eagle(x,y+h*.44,w*.014)
      box(ink,x-w*.55,y,w*1.1,6)
      box(light,x-w*.55,y-2,w*1.1,4)
      for(const u of [x-w*.56,x+w*.56])oval(gold,u,y,5)
    }
    const outer=sheet(1536,864)
    arches()
    crowd(375,10,14,16)
    box(shade(352,170,'#2b102594','#93352333'),0,352,width,176)
    canopy(36,312,297)
    canopy(707,384,265)
    canopy(1091,408,265)
    course(524,42)
    cornice(514,14)
    for(let x=96;x<width;x+=192)standard(x,523,50,69)
    crowd(571,9,18,24)
    // Shafts of light between the projecting shade sails.
    for(const x of [1195-width,40,811,1195]){
      poly('#440a2328',x,400,x+303,400,x+458,732,x+192,732)
      poly('#ffb44221',x+313,400,x+365,400,x+542,732,x+468,732)
    }
    course(742,51)
    course(793,54)
    cornice(732,20)
    cornice(842,22)
    for(let x=96;x<width;x+=192){
      if(x%384===96)standard(x,741,88,112)
      else{
        box('#ab4e25',x-24,752,55,90)
        box('#ffa854',x-24,753,45,89)
        for(let i=-17;i<20;i+=8)box('#8d362583',x+i,757,4,80)
        oval('#703422',x,785,22)
        oval('#bc592a',x,782,20)
        eagle(x,782,.72)
      }
    }

    const inner=sheet(1024,109)
    course(0,109)
    cornice(0,13)
    cornice(96,13)
    box('#7c2818',0,24,width,45)
    box('#d63919',0,28,width,41)
    box('#ffbe4b',0,30,width,2)
    box('#ffc355',0,64,width,3)
    for(let x=0;x<width;x+=32){
      box('#9e2516',x,31,27,34)
      for(const [a,b,w,h] of [[0,0,26,4],[22,0,4,22],[10,18,12,4],[10,9,4,12],
          [0,0,4,31],[0,27,32,4]])box('#ffcf6b',x+a,33+b,w,h)
    }
    box('#7a281c',0,70,width,2)
    box('#ffc25d',0,72,width,3)
    for(let i=0;i<1800;i++){
      box(i%3?'#571c2139':'#fff0a438',rnd()*width,rnd()*109,rnd()*4,1+rnd()*2)
    }
    return {outer,inner}
  }
  return {build}
})()
