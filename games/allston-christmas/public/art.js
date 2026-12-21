// Local, resolution-independent illustrations. Coordinates are relative to the deck.
const ink = '#192e38', rubber = '#243744', steel = '#79959a', chrome = '#c8d9cd',
      paper = '#fff1cc', white = '#fffce4', sun = '#ffbf39', coral = '#f35239'
const paths = new Map()
function pens(c) {
  c.lineJoin = 'round'
  c.lineCap = 'round'
  function paint(fill, width, color, path) {
    if (fill) { c.fillStyle = fill; path ? c.fill(path) : c.fill() }
    if (width) {
      c.strokeStyle = color; c.lineWidth = width
      path ? c.stroke(path) : c.stroke()
    }
  }
  function p(d, fill, width = 0, color = ink) {
    let path = paths.get(d)
    if (!path) { path = new Path2D(d); paths.set(d, path) }
    paint(fill, width, color, path)
  }
  function r(x,y,w,h,rad,fill,width = 0,color = ink) {
    c.beginPath()
    if (rad) c.roundRect(x,y,w,h,rad)
    else c.rect(x,y,w,h)
    paint(fill,width,color)
  }
  function e(x,y,rx,ry,fill,width = 0,color = ink) {
    c.beginPath(); c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
    paint(fill,width,color)
  }
  function l(x,y,u,v,width = 2,color = ink) {
    c.beginPath(); c.moveTo(x,y); c.lineTo(u,v)
    paint(null,width,color)
  }
  function type(text,x,y,size,fill,angle=0) {
    c.save(); c.translate(x,y); c.rotate(angle)
    c.textAlign='center'; c.textBaseline='middle'
    c.font = '1000 '+size+'px Impact, "Arial Black", sans-serif'
    c.fillStyle=fill; c.fillText(text,0,0); c.restore()
  }
  return {p,r,e,l,type}
}

function wheel(c,x,angle) {
  const {r,e,l} = pens(c)
  c.save(); c.translate(x,36); c.rotate(angle)
  e(0,0,26.5,26.5,rubber,3)
  for(let i=0;i<16;i++) {
    l(1,-25,-2,-22,2.4,'#42505b')
    c.rotate(Math.PI/8)
  }
  e(0,0,20,20,null,1.7,'#111f2b')
  e(0,0,15,15,chrome,2.5)
  e(0,0,11.5,11.5,steel,1.3)
  for(let i=0;i<6;i++) {
    e(0,-8.8,1.85,1.85,ink)
    c.rotate(Math.PI/3)
  }
  r(-5.5,-5.5,11,11,4,white,2)
  e(0,0,3,3,chrome)
  c.restore()
}

export function truck(ctx,x,y,wheelAngle=0,t=0,variant=0) {
  const c = ctx
  c.save(); c.translate(x,y)
  const {p,r,e,l,type} = pens(c)
  const red = variant ? '#118e8e' : '#f34e2b',
        shade = variant ? '#126371' : '#b33228',
        light = variant ? '#4cc8ae' : '#ff8941',
        trim = variant ? coral : '#087d81'
  e(247,60,247,11,'rgba(27,28,39,.32)')
  e(247,61,212,6,'rgba(27,28,39,.24)')
  // Chassis, spring leaves, fuel tank and exposed running boards
  r(5,6,472,17,4,ink)
  r(12,16,451,4,1,'#4b6267')
  for(const dx of [74,436]) {
    c.save(); c.translate(dx,0)
    p('M-58 18Q0 46 55 18L50 28Q0 52 -50 28Z',steel,2.5)
    for(const s of [-1,1]) {
      l(s*33,16,s*24,31,5,ink)
      l(s*33,16,s*24,31,2,chrome)
    }
    c.restore()
  }
  r(137,18,79,26,4,rubber,2.5)
  r(142,22,69,18,2,'#42606a',1.7)
  r(168,25,15,6,1,chrome,1.7)
  r(250,17,91,32,10,steel,2.7)
  r(254,21,82,17,6,chrome)
  l(261,24,327,24,2,white)
  for(const k of [267,317]) r(k,17,8,32,2,steel,1.8)
  e(297,31,6,6,steel,1.8); l(294,32,300,30,1.8)
  r(0,7,14,38,2,steel,2.5)
  r(-2,36,23,10,3,chrome,2.4)
  r(34,15,8,38,1,rubber,2.3)
  r(119,7,9,40,2,rubber,2)
  // Left side is open. Warm plywood and painted aluminum tie rails.
  r(0,-192,360,192,0,'#ffedc4')
  p('M0 -192H360V0H348V-163H24L0-150Z','#ebcd9f')
  p('M0 -192H360V0H353V-180H10L0-173Z','#d9b288')
  p('M0 -64L136-177H224L13 0H0Z M40 0L255-177H278L65 0Z','#fff5da')
  for(const k of [-144,-85,-26]) {
    r(0,k,353,11,0,'#e6c69c')
    r(0,k+2,353,6,0,'#eed8ad')
    for(let j=13;j<352;j+=26) r(j,k+3,7,3,1,'#c9ad88')
  }
  r(0,-8,359,8,0,'#c99d6e')
  r(0,-5,359,4,0,'#e9be81')
  r(358,-199,9,204,2,red,3)
  r(-2,-202.5,370,10,3,red,3)
  l(2,-200,361,-200,2,light)
  for(const k of [5,175,348]) r(k,-201,13,7,3,sun,1.8)
  r(-2,0,369,14,2,red,3)
  l(5,3,360,3,2,light)
  for(let k=9;k<347;k+=42) {
    r(k,5,21,5,1,paper)
    e(k+30,7.5,1.5,1.5,shade)
  }
  r(-3,0,12,23,3,rubber,2.2)
  r(0,3,6,9,2,'#ff4534'); r(0,14,6,5,1.5,sun)
  // Cab silhouette, sloped windscreen and hood
  p('M365 -127Q365-137 376-137H420Q433-137 438-125L458-72L481-66Q491-64 491-53V17H365Z',red,3.5)
  p('M367-126Q367-135 377-135H418Q430-135 434-127L435-123H367Z',light)
  r(371,-142,15,7,3,sun,2.4); r(410,-142,15,7,3,sun,2.4)
  l(374,-139,381,-139,1.5,white)
  l(413,-139,420,-139,1.5,white)
  p('M368 -123H436L442-118H367Z',shade,2.3)
  p('M373-75V-109Q373-116 379-116H421Q428-116 430-109L444-72H376Q373-72 373-75Z','#78b5ba',3.1)
  p('M375-108H428L425-113H379Z','#59969d')
  p('M424-113L400-74H412L429-106Z M436-75L442-75L436-93Z','#c6e2cf')
  p('M374-86Q383-95 392-77V-73H374Z',rubber,2)
  // Driver and moving arm
  c.save(); c.translate(0,Math.sin(t*5)*.85)
  p('M390-89L392-83Q381-81 380-72H416Q414-81 404-83V-89Z','#ffb278',2.5)
  p('M380-72Q383-83 392-85L401-80L405-83L414-73Z',sun,2)
  p('M390-98Q390-108 400-108Q413-109 414-100L415-97Q422-92 414-91Q414-82 405-82Q391-83 390-98Z','#ffc18b',2.15)
  p('M389-103H400Q402-97 398-96L397-92Q392-90 389-96Z','#65372b',1.5)
  e(393,-93,3.6,4,'#ffb17a',1.6)
  e(409,-97,1.6,t%3.7<.15?.32:2.5,ink)
  p('M404-100Q408-103 410-101M407-87Q410-86 413-88',null,1.75)
  p('M387-101Q387-113 399-113Q409-113 412-104L420-105Q424-104 421-102L389-99Z',trim,2.3)
  l(393,-108,397,-109,2,chrome)
  c.restore()
  l(436,-72,426,-83,4)
  l(420,-77,432,-89,4)
  p('M406-75L416-74L423-82Q428-86 430-80L425-72H407Z','#ffbf86',2)
  p('M455-73L438-118L432-117L450-72Z','#99d1ce',2)
  l(442,-91,452,-91,3)
  r(444,-99,9,20,3,steel,2.4)
  l(450,-96,450,-86,1.5,white)
  // Sign painting, trim, lights
  p('M367-67H454L486-60V-54H456L367-57Z',light)
  p('M368-31H490V-19H368Z',paper)
  p('M368-19H490V-14H368Z',sun)
  p('M368 4H411V16H368Z',shade)
  p('M371 2V-62H444V-7M449-64V-26',null,1.7,shade)
  r(376,-60,15,5,2,chrome,1.8)
  e(403,-31,20,20,paper,2.4)
  e(403,-31,16.5,16.5,trim)
  p('M399-40L402-41L403-44L405-41L408-41L405-39L405-36L403-38L400-37L401-40Z',paper)
  type('617',403,-29,14,paper,-.1)
  for(let i=0;i<3;i++) l(458+i*6,-49,456+i*6,-40,2.2,shade)
  r(479,-52,13,18,4,paper,2.5)
  r(484,-48,6,11,2,'#ffe689')
  r(482,-29,10,7,2,sun,2)
  r(486,-14,6,21,2,rubber,2)
  for(let j=0;j<3;j++) l(487,-10+j*6,491,-10+j*6,1,steel)
  r(469,8,25,17,3,steel,3)
  l(473,12,490,12,3,white)
  r(354,15,54,14,3,steel,2.5)
  r(346,29,52,9,2,chrome,2.5)
  l(359,19,398,19,2,paper)
  for(let j=353;j<396;j+=8) l(j,32,j+3,32,2,steel)
  // Wheel wells and turning tires
  p('M38 24Q40 7 54 6H97Q108 7 110 24L107 35H42Z',rubber,2.2)
  p('M399 31C399-19 474-21 474 31L467 35H406Z',rubber,3)
  p('M399 28C404-17 469-16 474 28L468 28C461-8 412-8 406 28Z',red,2)
  p('M406 16Q419-9 450 3',null,2.3,light)
  wheel(c,74,wheelAngle)
  wheel(c,436,wheelAngle)
  c.restore()
}

const sizes = {
  sofa:[147,76], fridge:[70,149], tv:[78,64], chair:[78,80], plant:[55,92],
  lamp:[44,118], dresser:[108,82], guitar:[48,112], box:[64,60],
  arcade:[82,145], desk:[131,76], fish:[90,57], mattress:[155,51]
}
export function furniture(ctx,id,x,y,w,h,t=0) {
  const size=sizes[id]
  if (!size) return
  const [W,H] = size
  const c=ctx
  c.save(); c.translate(x,y); c.scale(w/W,h/H)
  const {p,r,e,l,type}=pens(c)
  const oak='#cf7341', wood='#99402d', dark='#562c2b', mint='#8ed7b9', pine='#146765'
  function foot(X,Y) {
    c.save(); c.translate(X,Y)
    p('M0 0H11L8 10H2Z',wood,2.6)
    l(3,3,3.7,7,1.6,oak)
    c.restore()
  }
  switch(id) {
    case 'sofa':
    case 'chair': {
      const sofa=id==='sofa', base = sofa?'#1e9b90':coral,
            high=sofa?'#74d8b1':'#ff9756', deep=sofa?'#11606b':'#ac3730'
      foot(10,H-11.5); foot(W-21,H-11.5)
      r(7,2,W-14,H-18,15,deep,3)
      r(10,2,W-20,H-33,13,base,2.4)
      if(sofa) l(73.5,3,73.5,41,2,pine)
      for(const i of sofa?[31,56,90,115]:[29,50]) {
        e(i,23,4,3,deep)
        e(i+.5,21,2.3,2.3,high)
      }
      l(23,6,W-23,6,3,high)
      r(6,H-29,W-12,21,6,deep,2.6)
      l(13,H-12,W-13,H-12,2,base)
      r(14,H-37,W-28,16,6,base,2.6)
      l(20,H-33,W-20,H-33,2.4,high)
      if (sofa) {
        l(73.5,40,73.5,54,2.3)
        p('M19 20Q23 19 28 23L52 16Q48 31 55 39Q34 37 25 44L24 36Z',sun,2.3)
        p('M25 27L33 33L42 23L48 29',null,3,paper)
      }
      for(const i of [1.5,W-23.5]) {
        r(i,H-45,22,37,10,base,3)
        e(i+11,H-34,8,7,high)
        e(i+11,H-33,5.5,4.5,base)
        l(i+6,H-25,i+6,H-16,2.5,high)
      }
      break
    }
    case 'fridge':
      foot(7,137); foot(50,137)
      r(2,2,66,141,10,pine,3.3)
      r(2,2,62,48,9,mint,3)
      r(2,51,62,89,7,mint,3)
      p('M7 44V12Q7 7 13 7H49M7 58V132',null,3.5,'#d2f4cf')
      p('M54 6Q63 18 59 43H54Z M59 57V134H54V57Z','#4eb6a2')
      r(11,23,7,20,3,white,2.1)
      r(11,58,7,37,3.5,white,2.1)
      l(15,63,15,83,1.5,steel)
      p('M27 67L49 71L45 99L23 95Z',white,1.6)
      for(let k=0;k<3;k++)l(30-k,78+k*5,43-k*2,80+k*5,1.2,steel)
      e(38,71,4,4,coral,1.5)
      e(38,20,7,7,coral,1.8)
      l(35,20,41,20,2,white); l(38,17,38,23,2,white)
      e(29,39,4.5,4.5,sun,1.6)
      r(42,34,11,7,1,'#3084a4',1.4)
      for(let i=21;i<47;i+=6)l(i,130,i+3,125,1.5,pine)
      break
    case 'tv':
      l(30,18,16,3,2.4); l(35,17,51,3,2.4)
      e(16,3,2.7,2.7,ink); e(51,3,2.7,2.7,ink)
      e(33,16,9,5,steel,2.4)
      foot(9,52.5); foot(57,52.5)
      r(1.6,15,74.8,43,7,wood,3)
      r(2,15,70,40,5,oak,2.5)
      r(6,19,47,32,8,rubber,2.2)
      r(9,22,41,26,7,'#7ed9cb')
      c.save(); c.clip()
      ;[paper,sun,'#4acfc4','#46ad66','#de6280',coral,'#43548d'].forEach((f,i)=>r(9+i*6,22,6,26,0,f))
      for(let j=23;j<49;j+=3)r(9,j,41,1,0,'#131b3630')
      p('M5 37L18 20H25L5 46Z','#ffffff60'); c.restore()
      e(62,26,5.7,5.7,chrome,2)
      l(60,28,64,24,2)
      e(62,39,4.5,4.5,steel,1.8)
      for(let i=0;i<3;i++)l(57+i*4,47,57+i*4,51,1.6)
      break
    case 'plant':
      p('M27 67Q21 28 34 12M27 66Q31 39 45 35M27 66Q26 52 9 44M24 55Q27 40 11 26',null,3.4,pine)
      for(const [a,b,s,rot,f] of [[26,32,1,.15,'#3fa868'],[24,46,1,-.71,'#97bf49'],[31,51,.88,.74,'#41ac74'],[22,62,.74,-.94,'#248568'],[30,63,.8,.86,'#94c34a']]) {
        c.save(); c.translate(a,b); c.rotate(rot); c.scale(s,s)
        p('M0 0C-16-6-11-24 2-30Q11-26 11-16L5-13L12-14Q12-4 0 0Z',f,2.6)
        p('M0 0L1-22M0-9L-6-16M0-6L5-10',null,1.7,pine)
        c.restore()
      }
      p('M9 63H46L40 87Q39 91 36 90H18Q14 90 14 87Z',oak,3)
      p('M10 68H43L41 76H12Z',wood)
      r(6,59,43,10,3,'#f99558',2.8)
      l(11,62,24,62,2,paper)
      p('M14 81L19 77L24 82L30 77L35 82L40 77',null,2.6,paper)
      break
    case 'lamp':
      r(19,37,6,73,2,sun,2.6)
      e(22,108,9,6,oak,2.5)
      r(3,109,38,7.5,3.7,sun,2.8)
      l(9,112,24,112,1.6,white)
      e(22,53,6,6,'#ffd068',2)
      l(34,34,34,62,1.6)
      e(34,62,2.5,3,sun,1.6)
      e(22,7,4,6,oak,2)
      p('M11 6H33L42 45H2Z','#ffc943',3)
      p('M16 8L10 43H6L13 8Z M20 8H23L22 43H17Z',paper)
      p('M29 8H32L40 43H33Z','#ef802b')
      l(6,36,38,36,2.5,wood)
      for(let i=5;i<41;i+=6)l(i,46,i,49,3,wood)
      break
    case 'dresser':
    case 'desk': {
      const desk=id==='desk'
      for(const a of [6,W-16]) {
        r(a,8,10,H-9.5,2,wood,2.6)
        l(a+3,16,a+3,H-6,1.5,oak)
      }
      r(5,7,W-10,desk?23:66,2,wood,2.6)
      if (desk)r(80,22,46,38,1,wood,2.5)
      r(1.6,1.5,W-3.2,9,2.5,'#e0924c',3)
      l(6,5,W-8,5,1.5,'#ffcb76')
      function drawer(a,b,z) {
        r(a,b,z,16,1.8,oak,2,dark)
        l(a+3,b+3,a+z-4,b+3,1.6,'#ef9957')
        r(a+z/2-6,b+5,12,5,2,sun,1.4)
      }
      if (desk) {
        drawer(10,12,68); drawer(82,12,39); drawer(82,34,39)
        l(83,55,119,55,2,dark)
      } else {
        for(let i=0;i<3;i++)for(const a of [10,56])drawer(a,13+i*19,42)
      }
      break
    }
    case 'guitar':
      p('M18 66L19 22H17L18 9L31 2L34 8L29 23L29 66Z',oak,2.6)
      p('M20 21L27 21L29 72H18Z',dark,1.7)
      for(let i=27;i<66;i+=5)l(20,i,27,i,1,chrome)
      for(let i=0;i<4;i++)e(16+i*4,10-i*2,2.3,2.3,ink)
      p('M19 60Q19 70 11 61Q2 58 8 73C15 86 0 83 2 98C4 115 42 115 46 98C48 84 33 84 40 69Q47 45 36 53L29 63Z',coral,3)
      p('M19 65L29 65L35 61Q30 74 35 84L40 96Q33 102 28 94L18 88L14 78Q19 78 19 65Z',paper,2)
      l(20,75,28,75,3); l(20,84,28,84,3)
      r(17,89,14,5,1,steel,1.5)
      for(const a of [22,25])l(a,17,a,91,.8,chrome)
      e(37,95,2,2,ink); e(34,88,2,2,ink)
      p('M7 94Q5 102 16 105',null,2,'#ff9d57')
      break
    case 'box':
      r(6,14,52,39,1,wood,2.6)
      p('M6 32L4 6L45 2L49 32Z','#4cb5b3',2.5)
      p('M15 31L20 3L60 8L55 35Z','#ed7051',2.5)
      e(33,30,22,22,rubber,2.7)
      e(33,30,17,17,null,1.6,'#465562')
      p('M13 27L16 19L34 30L47 15L51 21L33 31Z','#616875')
      e(33,30,9,9,sun,1.6); e(33,30,2,2,ink)
      r(2,29,60,29,2,'#d88b4d',3)
      r(2,29,60,7,1,'#ffbf75',1.7)
      r(14,39,36,14,.5,paper,1.3,wood)
      type('VINYL',32,47,10,ink,-.03)
      break
    case 'arcade':
      p('M3 2H79V21L73 25V71L80 78V92L74 97V143H8V96L2 90V78L9 71V25L3 19Z','#64396e',3.3)
      r(6,5,70,16,1,'#f66866',2.2)
      type('Z A P !',42,14,15,paper,-.05)
      r(10,24,62,49,3,'#23233d',2.8)
      r(15,28,52,40,6,'#175267',2.2)
      for(let j=0;j<5;j++) {
        r(19+j*9,32,5,3,0,'#fd8d71')
        r(19+j*9,39,5,3,0,sun)
        r(19+j*9,46,5,3,0,'#39d9bb')
      }
      r(31,61,18,3,0,paper)
      e(50,55+3*Math.sin(t*5),2.3,2.3,white)
      p('M10 72H72L80 80H2Z','#9f66aa',2)
      r(3,81,76,10,1,'#218a97',2)
      l(9,85,70,85,2,mint)
      l(22,77,22,67,3); e(22,67,5,5,coral,1.8)
      e(55,76,4,2.4,sun,1.4); e(65,76,4,2.4,coral,1.4)
      r(13,96,56,42,2,'#302a50',2)
      p('M27 100H42L32 112H42L19 133L25 117H18Z',sun,1.5)
      r(46,102,17,26,3,steel,1.7)
      r(51,106,7,10,1,ink)
      e(55,122,3,3,coral,1.6)
      break
    case 'fish':
      r(4,4,82,48,1,'#b9edd9',3)
      r(6,11,78,37,0,'#4cbdc9')
      p('M6 36Q8 27 25 32T57 39T84 37V49H6Z','#2995a3')
      p('M10 47Q16 39 11 32Q20 36 20 43Q24 31 27 33L22 47Z M68 46Q61 36 66 29L71 36Q69 21 79 19L74 42L81 37L77 48Z','#60bf5b',1.5,pine)
      p('M6 45Q20 39 36 44Q64 49 84 41V50H6Z',sun)
      c.save(); c.translate(41+Math.sin(t*1.4)*7,27+Math.sin(t*3)*2)
      p('M-7 0L-18-7Q-15 0-18 7L-7 2Z','#f97931',1.7)
      e(1,0,13,8,'#ff982e',2)
      p('M-3-7Q0 0-3 7',null,3,paper)
      e(7,-1,2,2,ink); c.restore()
      for (let i=0;i<3;i++)e(56+i*4,23-i*4,1.7,1.7,null,1.3,white)
      p('M7 26L15 8H21L7 39Z M25 19L30 8H33L25 29Z','#fffdeb75')
      r(1.5,1.5,87,6,1,steel,2.8)
      r(1.5,48,87,7.5,1,wood,2.7)
      break
    case 'mattress':
      r(1.6,1.6,151.8,47.8,10,'#adc9c7',3)
      r(2,5,151,38,9,'#fff4d3',2)
      c.save(); c.clip()
      for(let i=-12;i<173;i+=24) {
        l(i,43,i+32,5,2.3,'#bfddd4')
        l(i,5,i+32,43,2.3,'#bfddd4')
        e(i+16,24,2.7,2.7,steel)
      }
      c.restore()
      l(12,7,142,7,2,pine); l(12,42,142,42,2,pine)
      r(113,14,30,20,2,paper,1.5,steel)
      l(118,19,136,19,2,steel)
      l(118,24,133,24,1.4,steel)
      l(118,28,129,28,1.4,steel)
      break
  }
  c.restore()
}
