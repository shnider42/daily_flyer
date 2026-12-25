// Distant relief, in the same yard coordinates as the playable hole. Three
// irregular ridgelines and any snow share a single, unlit vertex-color batch.
import { Color } from 'three'

const { sin, cos, max, min, PI } = Math
const tau=2*PI
function smooth(t){
  const u=max(0,min(1,t))
  return u*u*(3-2*u)
}

// Approximate relief as a fraction of viewing distance, from the most distant
// skyline down to the nearest foothills. Low links stay open to the sky.
function relief({ci,style}){
  switch(ci){
    case 5: case 17: case 18: case 25: case 30: return [.015,.011,.007]
    case 2: case 3: case 19: case 22: case 23: return [.029,.019,.012]
    case 4: case 9: case 15: case 34: return [.082,.048,.026]
    case 8: return [.174,.104,.053]
    case 13: return [.165,.090,.048]
    case 14: return [.099,.047,.018]
    case 16: case 21: case 29: return [.115,.076,.044]
    case 20: return [.074,.047,.029]
    case 27: return [.118,.054,.026]
    case 32: return [.119,.067,.033]
    case 35: return [.152,.105,.065]
    default: return style==='links'?[.047,.025,.014]:[.059,.039,.022]
  }
}

// Joining adjacent profiles with per-vertex tints keeps the light continuous
// across the folds and gives a soft atmospheric gradient down each face.
function ribbon(g,columns,facets=0){
  for(let i=0;i<columns.length;i++){
    const a=columns[i],b=columns[(i+1)%columns.length]
    if(a[0].underwater&&b[0].underwater)continue
    const t=tau*i/columns.length
    // West-facing planes pick up light from the same side as the turf.
    const ridge=b[0].y-a[0].y
    const gain=facets*(.81*cos(t)-.43*sin(t))*ridge/Math.hypot(ridge,14)
    for(let j=0;j<a.length-1;j++){
      if(a[j]===a[j+1]&&b[j]===b[j+1])continue
      const vertices=[a[j],b[j],a[j+1],b[j],b[j+1],a[j+1]]
      for(let k=0;k<6;k++){
        const v=vertices[k]
        g.positions.push(v.x,v.y,v.z)
        const sun=1+gain*(v.contrast??1)*(k<3?1:.38)
        g.colors.push(v.c.r*sun,v.c.g*sun,v.c.b*sun)
      }
    }
  }
}

// Bearings relative to the tee, estimated from the summit icons on the club's
// individual diagrams (https://www.fuji-gc.com/course/). The returning holes
// often see the cone behind the golfer. Use a truncated summit and snow-filled
// gullies radiating down its flanks, separate from the lower surrounding hills.
const fujiBearing=[-.13,-.61,-.93,1.1,-.54,.69,.92,1.5,2.08,-.36,-.56,-.31,2.61,-.12,1.1,1.96,-1.43,2.97]
function fuji(g,hole,rng,haze){
  const a=fujiBearing[hole.hi],x=1190*sin(a),z=-hole.pin.d*.5-1190*cos(a)
  const columns=[]
  for(let i=0;i<120;i++){
    const t=tau*i/120,u=sin(t),v=cos(t)
    const light=.87-.20*u+.09*v+.09*sin(17*t)+.12*rng()
    const snow=new Color(0xeaf5ff).multiplyScalar(light).lerp(haze,.16)
    const stone=new Color(0x556e95).multiplyScalar(light*light).lerp(haze,.22)
    const hem=71+111*rng()+16*sin(13*t)
    function slope(r,c){
      const y=23+201*(1-(r-20)/560)**2+rng()*3
      return {x:x+r*u,y,z:z+r*v,c}
    }
    columns.push([slope(20,snow),slope(hem,snow),slope(hem+8,stone),
      slope(292,stone.clone().lerp(haze,.16)),slope(580,stone.clone().lerp(haze,.55))])
  }
  ribbon(g,columns)
}

export function skyline(world,hole,rng,Geometry,haze){
  const {ci,hi,pin,ocean}=hole,g=new Geometry()
  const openEnd=ocean&&hole.lie(pin.x,pin.d+62)==='water'
  const rockies=ci===13,desert=ci===14||ci===35
  const colors=desert?[0x9b7582,0xb07b69,0xc29067]
    :rockies?[0x516a85,0x3e5c71,0x274d50]:[0x547996,0x496f79,0x476b56]
  const levels=relief(hole)
  for(let j=0;j<3;j++){
    const r=[1160,891,653][j],n=rockies||desert?[334,180,122][j]:164
    const phase=rng()*tau,offset=rng()*tau
    const columns=[]
    for(let i=0;i<n;i++){
      const a=tau*i/n,u=sin(a),v=cos(a)
      const crest=sin(5*a+phase)+.6*cos(11*a+offset)+.28*sin(27*a+phase)
      const detail=cos(43*a+offset)*.5+sin(19*a+phase)+rng()-.5
      const jagged=rockies||desert
      let slope=1+.22*crest+(jagged?.085:.033)*detail
      if(rockies){
        slope+=.09*sin(31*a+phase)+.05*cos(75*a+offset)+.05*(rng()-.5)
      }else if(ci===27){
        // Rounded Mournes above the homeward holes at Royal County Down.
        slope*=.28+.79*smooth((cos(a+(hi<5?PI:.21))+.12)/.85)
      }else if(ci===32){
        // Rounded granite massifs behind Rio's coastal plain.
        slope*=.18+1.04*smooth((crest+.68)*.77)
      }else if(ci===14){
        slope*=.42+.72*smooth(.5+cos(a+phase)*.81)
      }else if(ci===35&&j>0){
        // Eroded tablelands flanking the canyon, with intervening dry washes.
        slope=.46+.75*smooth(1.8*crest+.95)+.035*detail
      }
      let y=r*levels[j]*slope
      if(ocean){
        // Roll the mainland down to sea level, including the open ends of
        // promontories at Pebble Beach and Cabot Cliffs.
        const exposure=max(u*ocean.side,openEnd?v:-1)
        const coast=smooth((.24-exposure)*3.3)
        y=(ocean.y-5)*(1-coast)+y*coast
        if(ci===8&&j===0){
          // The silhouettes of Molokaʻi and Lānaʻi across the channels.
          const island=(t,w)=>smooth(1-(1-cos(a-t))/w)
          y=max(y,ocean.y-4+(104*island(-.61,.16)+58*island(-1.81,.105))*(1+.09*crest+.02*detail))
        }
      }

      const light=1+(.07*sin(7*a+offset)+.11*detail)*(jagged?1.5:.56)
      // The terrain shader approaches the scene fog at the edge of its grid.
      // Low foothills inherit that haze, while tall crags keep their contrast.
      const sea=ocean?.y??0
      const low=1-smooth((y-sea)/52)
      const tint=new Color(colors[j]).multiplyScalar(light)
        .lerp(haze,jagged?[.32,.23,.19][j]:[.44,.28,.21][j]).lerp(haze,.53*low)
      const foot=tint.clone().lerp(haze,j===2?.94:.58)
      const point=(radius,y,c,contrast=1,bend=0)=>({
        x:u*radius+v*bend,y,z:-pin.d*.5-v*radius+u*bend,c,contrast
      })
      const column=[]
      if(rockies&&j===0){
        const edge=min(y,max(y-8-43*rng(),149+rng()*79))
        const snow=new Color(0xe6f1fa).multiplyScalar(.95+.1*detail).lerp(haze,.25)
        const peak=point(r,y,y>edge?snow:tint,.54)
        const shift=-(y-edge)*.35
        if(y>edge)column.push(peak,point(r+shift,edge,snow,.48,shift),point(r+shift-3,edge-7,tint,1,shift))
        else column.push(peak,peak,peak)
      }else column.push(point(r,y,tint))
      if(y<sea)column[0].underwater=true
      const crease=.49+.11*detail
      const veil=j===2?.67+.1*low:.19+.27*low
      const shift=r*tau/n*(sin(a*9+phase)*.91+rng()*.56)
      column.push(point(r*(.94-.019*detail),sea+(y-sea)*crease,tint.clone().lerp(haze,veil),j===2?.11:.41,shift),
        point(r*.90,-75,foot,0,shift*1.4))
      columns.push(column)
    }
    ribbon(g,columns,rockies?.31:desert?.22:.15)
  }
  if(ci===20)fuji(g,hole,rng,haze)
  g.display(world,true)
}
