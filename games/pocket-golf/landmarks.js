// Architecture lives in the same static triangle batch as tee markers and
// tree trunks. Buildings and spectators are scenery, never collision objects.
function station(hole,g){
  const {pin}=hole,wall=0xd7c8aa,roof=0x555a58,glass=0x374952
  // The hotel and the lower former railway sheds right of the 17th drive.
  for(let i=0;i<9;i++){
    const d=118+i*16,x=hole.center(d)+53,y=hole.height(x,d)
    const h=i===0||i===8?15:12
    g.box(x,y+h/2-4,-d,16,h+8,16.2,wall)
    const top=y+h
    for(const sign of [-1,1]){
      const edge=x+sign*8.2
      g.quad([edge,top,-d-8.1],[edge,top,-d+8.1],[x,top+3.8,-d+6],[x,top+3.8,-d-6],roof)
      const z=-d+sign*8.1
      g.tri([x-8.2,top,z],[x+8.2,top,z],[x,top+3.8,-d+sign*6],roof)
    }
    for(const dx of [-5,-2,1,4])for(let j=0;j<3;j++)
      g.box(x+dx,y+3+j*3.5,-d+8.14,1.8,2,.18,glass)
    for(let j=0;j<3;j++){
      g.box(x-8.02,y+3+j*3.5,-d,.2,2,15,glass)
      for(let k=-6;k<=6;k+=3)g.box(x-8.19,y+3+j*3.5,-d+k,.21,2.1,.4,wall)
    }
  }
  for(let i=0;i<3;i++){
    const d=109+9*i,x=hole.center(d)+42,y=hole.height(x,d)
    g.box(x,y,-d,12,8,8.94,0x433829)
    const end=s=>[x+6.1*s,y+6.4,-d]
    for(const sign of [-1,1]){
      const edge=s=>[x+6.1*s,y+4,-d+sign*4.5]
      g.quad(edge(-1),edge(1),end(1),end(-1),0x272b28)
      g.tri(edge(sign),end(sign),[x+6.1*sign,y+4,-d-sign*4.5],0x433829)
    }
  }
  // Stone dyke behind the green. Its outline stays outside the playable line.
  for(let i=0;i<23;i++){
    const x=pin.x+i*3-33,d=pin.d+24-i*.29
    g.box(x,hole.height(x,d)-.28,-d,3.1,3.1,1,0xa29680)
  }
}

export const railX=d=>37-d*.021
export const railY=d=>2.2-d*.004

function railway(hole,g){
  // Two parallel tracks and a low boundary fence on Troon's eleventh.
  // The ground here is irregular, so sink the bed and grade the rail tops.
  const height=d=>railY(d)+.14
  for(let d=25;d<hole.pin.d+33;d+=3){
    const strip=(x,w,h,c)=>{
      const point=(D,U,Y)=>[railX(D)-32.5+x+U,height(D)+Y,-D]
      const a=point(d,0,h),b=point(d+3,0,h)
      g.quad(a,b,point(d+3,w,h),point(d,w,h),c)
      g.quad(a,b,point(d+3,0,-2),point(d,0,-2),c)
    }
    strip(29,7,0,0x736960)
    for(const x of [30,31.7,33.7,35.4])strip(x,.13,.14,0xacaca6)
    const x=hole.center(d)+27,y=hole.height(x,d)
    g.box(x,y+.53,-d,.12,1.6,.14,0x655d4d)
    g.box(x,y+.98,-d-1.5,.11,.13,3.4,0x87765e)
  }
}

function stands(hole,g,rng,shadow){
  // Three tiers of skyboxes rise along the sides of the stadium hole.
  // Thin colored strips stand in for the distant crowd in the upper tiers.
  const colors=[0xe3cfab,0x6a8677,0x5388ad,0xd7d5c5,0xcd856c]
  for(const sign of [-1,1]){
    for(let i=0;i<10;i++){
      const d=9+18*i,x=sign*42,y=1.4-d*.011
      g.box(x,y+3,-d,12,16,17.98,0x1d493f)
      for(let tier=0;tier<3;tier++){
        const level=y+tier*3.55
        g.box(x-sign*6.05,level+2.54,-d,.2,2,17.9,0x152e32)
        g.box(x,level+3.55,-d,14,.34,18,0xfbf8ef)
        g.box(x-sign*6.32,level+1.14,-d,.78,1.6,17.9,0x225646)
        for(let j=0;j<25;j++){
          const h=.33+rng()*.48
          const X=x-sign*6.45,Z=8.52-d-.709*j
          g.quad([X,level+1.9,Z-.22],[X,level+1.9,Z+.22],
            [X,level+1.9+h,Z+.19],[X,level+1.9+h,Z-.19],colors[Math.floor(rng()*colors.length)])
          g.tri([X,level+1.9+h,Z-.17],[X,level+1.9+h,Z+.17],[X,level+2.21+h,Z],0xe4c69f)
        }
      }
      g.box(x,y+11.4,-d,15,.64,18,0xfffdfa)
      for(const dz of [-8.88,0,8.88])g.box(x-sign*6.53,y+5.6,dz-d,.23,11.2,.22,0xd8d5c6)
      shadow(x+3,d+2,9,11,.64)
    }
  }
}
export function courseStructures(hole,g,rng,shadow){
  switch(hole.ci*100+hole.hi+1){
    case 617: station(hole,g); break
    case 2611: railway(hole,g); break
    case 1416: stands(hole,g,rng,shadow); break
  }
}
