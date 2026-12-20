import * as T from 'three'

// Bake gravel, compacted earth and small angular stones into one repeatable
// texture. A linear grayscale map modulates the painted surface on all maps.
export function gravel(rand) {
  const el=document.createElement('canvas');el.width=el.height=512
  const c=el.getContext('2d')
  c.fillStyle='#fcfcfc';c.fillRect(0,0,512,512)
  const grains=c.getImageData(0,0,512,512)
  for(let i=0;i<grains.data.length;i+=4){
    const k=255-rand()**5*69
    grains.data[i]=grains.data[i+1]=grains.data[i+2]=k
  }
  c.putImageData(grains,0,0)
  for(let i=0;i<550;i++){
    const x=rand()*512,y=rand()*512
    c.fillStyle=i%4?'#2222220e':'#33333318'
    c.beginPath();c.ellipse(x,y,3+rand()*17,1+rand()*7,rand()*Math.PI,0,Math.PI*2);c.fill()
  }
  // Tiny shadow, shaded face and bright lip. The mip chain softens distant grit.
  for(let i=0;i<6800;i++){
    const x=rand()*512,y=rand()*512
    if(i%8){
      c.fillStyle=i%3?'#1c1c1c43':'#2424248f'
      c.fillRect(x,y,.7+rand()*2.4,.5+rand()*1.9)
      continue
    }
    const w=rand()*4.9+2,h=w*(.44+rand()*.45)
    c.fillStyle='#14141488'
    c.beginPath();c.moveTo(x-w*.2,y);c.lineTo(x+w*.26,y-h)
    c.lineTo(x+w,y-h*.72);c.lineTo(x+w*.74,y+h*.21);c.fill()
    c.fillStyle=rand()<.6?'#999999':'#b8b8b8'
    c.beginPath();c.moveTo(x+w*.22,y);c.lineTo(x+w*.44,y-h)
    c.lineTo(x+w,y-h*.72);c.lineTo(x+w*.87,y);c.fill()
    c.fillStyle='#ffffff';c.fillRect(x+w*.22,y,w*.78,h*.39)
  }
  const map=new T.CanvasTexture(el)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=2
  return map
}
