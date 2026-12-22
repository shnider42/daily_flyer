import * as THREE from './three.module.js';

const CHUNK = 48;
const {sin, cos, PI, floor, abs} = Math;
const paprika = 0xef432e, ivory = 0xfff6d7, ink = 0x182b43, yellow = 0xffd730;
const cloud = 0xf5fbff, blue = 0x156aba, olive = 0x94ae48;
const shirts = [0xe0392e, 0xffd02d, 0x226eb6, 0x15957e, cloud, 0xf67b36, 0xef6294, 0x644da1];
const skins = [0xeb9864, 0xffbd85, 0xf7ad77, 0x8f543c, 0x59342c, 0xc67b4f];

// Shared with the audio mixer. Place the busy sections near race decisions.
export function crowdAt(stage, s) {
  if (s < -4 || s > stage.length + 24) return 0;
  if (s < 72 || s > stage.length - 100 || abs(s - .4 * stage.length) < 32 ||
      (stage.kom && abs(s - stage.kom) < 32)) return 1;
  if (stage.theme === 'paris' || (s + stage.seed % 97) % 256 < 32 ||
      (stage.theme === 'summit' && (s + 16) % 140 < 36)) return .5;
  return 0;
}

// Canvas atlas entries are label, backing color and ink. Only the lettering
// goes into the texture; the board itself receives the stage lighting.
const placards = [
  ['ARRIVÉE', yellow, ink], ['SPRINT', 0x067c60, cloud], ['SOMMET', ivory, paprika],
  ['ALLEZ !', paprika, ivory], ['DFE', ink, yellow], ['PELOTON', yellow, ink],
  ['1 KM', paprika, ivory], ['500 m', ink, cloud], ['200 m', ink, cloud],
  ['100 m', ink, cloud], ['LA COURSE', blue, cloud], ['PARIS', ink, ivory],
  ['‹', yellow, ink], ['›', yellow, ink]
];

function signs() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const css = n => '#' + n.toString(16).padStart(6, '0');
  placards.forEach(([label, , fg], i) => {
    const x = i % 2 * 512, y = floor(i / 2) * 128;
    ctx.fillStyle = css(fg);
    ctx.font = 'italic 1000 96px "Barlow Condensed", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.translate(x + 256, y + 68);
    ctx.scale(442 / ctx.measureText(label).width, 1);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });
  const atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  return atlas;
}

// Faceted primitives are baked into one mesh per strip. No scene nodes per tree,
// window or fan. All geometry shares one transform from the current road station.
// Scratch storage is reused for the whole stage; each finished chunk owns
// only the occupied slices. Avoid tens of thousands of growing arrays per bend.
function scratch(size=32768) {
  return {
    position:new Float32Array(3*size), color:new Uint8Array(3*size),
    motion:new Float32Array(size), index:new (size>65536?Uint32Array:Uint16Array)(2*size)
  };
}
function batch(road, buffer) {
  const printed = [], uv = [], shade = [];
  const {colors} = buffer;
  let {position,color,motion,index} = buffer;
  let vertices=0,indices=0;
  let p, c, b, sway = 0;

  function at(s, x, angle = 0, elevation) {
    p = road.at(s, x);
    if(elevation !== undefined) p = {...p, y:elevation};
    c = cos(angle - p.heading);
    b = sin(angle - p.heading);
    return p;
  }
  function point(x,y,z) {
    return [p.x + c*x + b*z, p.y + y, p.z - b*x + c*z];
  }
  function vertex(v,rgb) {
    const i=vertices*3;
    position[i]=v[0]; position[i+1]=v[1]; position[i+2]=v[2];
    color[i]=rgb[0]; color[i+1]=rgb[1]; color[i+2]=rgb[2];
    motion[vertices++]=sway;
  }
  function face(a,b,c,d,tint) {
    if(vertices+4>motion.length) {
      const next=scratch(motion.length*2);
      for(const k in next) next[k].set(buffer[k]);
      ({position,color,motion,index}=Object.assign(buffer,next));
    }
    const start = vertices;
    let rgb = colors.get(tint);
    if (!rgb) {
      rgb = new THREE.Color(tint).toArray().map(c=>Math.round(c*255));
      colors.set(tint, rgb);
    }
    index[indices++]=start; index[indices++]=start+1; index[indices++]=start+2;
    vertex(a,rgb); vertex(b,rgb); vertex(c,rgb);
    if (d) {
      index[indices++]=start; index[indices++]=start+2; index[indices++]=start+3;
      vertex(d,rgb);
    }
  }
  function block(x,y,z,w,h,d,tint,tilt = 0, taper = 1) {
    const l = w/2, n = d/2, u = h/2, cc = cos(tilt), ss = sin(tilt);
    function corner(i,j,k) {
      return point(x + cc*i - ss*j, y + ss*i + cc*j, z + k);
    }
    const a = corner(-l,-u,n), f = corner(l,-u,n), g = corner(l,-u,-n), e = corner(-l,-u,-n);
    const r = l*taper, m = n*taper;
    const A = corner(-r,u,m), F = corner(r,u,m), G = corner(r,u,-m), E = corner(-r,u,-m);
    face(a,f,F,A,tint);
    face(f,g,G,F,tint);
    face(g,e,E,G,tint);
    face(e,a,A,E,tint);
    face(A,F,G,E,tint);
    face(e,g,f,a,tint);
  }
  function drum(x,y,z,r,top,h,tint,sides=7,depth=1) {
    let last, high;
    const middle = point(x,y+h,z);
    for (let i=0; i<=sides; ++i) {
      const theta = 2 * PI * i/sides;
      const fx=sin(theta), fz=cos(theta)*depth;
      const lo=point(x + fx*r, y, z + fz*r);
      const hi=top ? point(x + fx*top,y+h,z + fz*top) : middle;
      if (i) {
        face(last,lo,hi,top ? high : null,tint);
        if (top) face(high,hi,middle,null,tint);
      }
      last=lo;
      high=hi;
    }
  }
  // An ellipse on the local tangent plane, skewed away from the sun.
  function shadow(rx,rz,offset = 0) {
    const cx = p.x + offset, cz = p.z + offset*.44;
    function vertex(dx,dz) {
      return [cx + dx,p.y + .035 + p.grade * ((dx+offset)*sin(p.heading)-(dz+offset*.44)*cos(p.heading)),cz + dz];
    }
    const mid=vertex(0,0);
    let prior=vertex(rx,0);
    for (let i=1;i<=9;i++) {
      const t = 2*PI*i/9, v=vertex(rx*cos(t),rz*sin(t));
      shade.push(...mid,...v,...prior);
      prior=v;
    }
  }
  function label(id,a,f,g,e) {
    const u=(id%2)*.5+.008, v=1-floor(id/2)/8-.005;
    printed.push(...a,...e,...g,...a,...g,...f);
    uv.push(u,v, u,v-.115, u+.484,v-.115, u,v, u+.484,v-.115, u+.484,v);
  }
  function sign(id,x,y,z,w,h,tilt=0) {
    const c=cos(tilt), b=sin(tilt);
    const v=(i,j)=>point(x+c*i-b*j,y+b*i+c*j,z);
    label(id,v(-w/2,h/2),v(w/2,h/2),v(w/2,-h/2),v(-w/2,-h/2));
  }
  function paint(s,side) {
    const v=(dx,ds)=>{
      const q=road.at(s+ds,3.03*side+dx);
      return [q.x,q.y+.041,q.z];
    };
    label(3,v(-1.52,1.14),v(1.52,1.14),v(1.52,-1.14),v(-1.52,-1.14));
  }
  function finish(materials) {
    const group = new THREE.Group();
    function mesh(pos, mat) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
      geometry.computeBoundingSphere();
      group.add(new THREE.Mesh(geometry,mat));
      return geometry;
    }
    if (vertices) {
      const geo=mesh(position.subarray(0,vertices*3),materials.main);
      geo.setIndex(new THREE.BufferAttribute(index.slice(0,indices),1));
      geo.setAttribute('color',new THREE.BufferAttribute(color.slice(0,vertices*3),3,true));
      geo.setAttribute('sway',new THREE.BufferAttribute(motion.slice(0,vertices),1));
      geo.computeVertexNormals();
    }
    if (printed.length) mesh(printed,materials.signs).setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    if (shade.length) mesh(shade,materials.shadow);
    return group;
  }
  function cloth(a,b,c,d,tint,i) {
    face(a,b,c,d,tint);
    const start=vertices-4;
    motion[start]=motion[start+3]=i*.037;
    motion[start+1]=motion[start+2]=(i+1)*.037;
  }
  return {at,block,drum,shadow,sign,paint,face,point,finish,cloth,move(n){sway=n;}};
}

function strip(road, stage, start, materials, buffer) {
  const {at,block,drum,shadow,sign,paint,face,point,finish,cloth,move} = batch(road,buffer);
  const end = start + CHUNK;
  const coast = stage.theme==='coast', summit = stage.theme==='summit';
  const mountain = stage.theme==='alpine'||summit, paris = stage.theme==='paris';
  const purple = stage.theme==='lavender';
  let rand = ((stage.seed | 0) + (start + 384)*747796405) >>> 0;
  function random() {
    rand = (Math.imul(1664525,rand)+1013904223)>>>0;
    return rand/4294967296;
  }
  const pick = list => list[floor(random()*list.length)];
  const own = s => s>=start && s<end;
  const sides = [-1,1];

  function flag(s, side, big = false) {
    at(s,side * (big?7.9:7.3),side*.52);
    const h = big ? 5 : 3.1 + random()*.8, w = big ? 2.35 : 1.34;
    block(0,h/2-.1,0,.052,h+.3,.052,ink);
    const colors = random()<.7 || big ? [0x123f9e,cloud,paprika] :
      pick([[0x0c9966,cloud,paprika],[ink,yellow,paprika],[paprika,yellow,paprika]]);
    const offset=random()*PI;
    function corner(i,y) {
      return point(side * w*i/6, h + y - .04*i, sin(i*.91 + offset)*.12);
    }
    for (let i=0;i<6;++i) {
      cloth(corner(i,0),corner(i+1,0),corner(i+1,-w*.61),corner(i,-w*.61),colors[i>>1],i);
    }
    move(0);
  }
  function fan(s,side) {
    at(s,side*(6.65+random()*.48),-side*1.09+random()*.6-.3);
    const shirt=pick(shirts), skin=pick(skins), h=.88+random()*.22;
    shadow(.32,.24,.2);
    for (const dir of sides) block(.11*dir,.42*h,0,.14,.88*h,.178,ink,-dir*.055);
    block(0,1.015*h,0,.36,.63*h,.24,shirt,0,1.23);
    block(0,1.491*h,.019,.265,.32*h,.26,skin);
    if(s%5<3) block(0,1.543*h,.147,.28,.067,.035,ink);
    else for(const d of sides) block(.059*d,1.537*h,.152,.028,.04,.028,ink);
    block(0,1.415*h,.155,.086,.041,.018,ivory);
    const hat = random()<.5;
    block(0,1.64*h,hat?.054:-.035,.293,.11,hat?.38:.25,hat?pick(shirts):0x3b2a2b);
    const both = random() < .6;
    for(const dir of sides) {
      const raise = both || dir===1, tilt= -dir*(.22+random()*.64);
      block(dir*.22,1.24*h,0,.157,.19,.214,shirt,tilt);
      if (raise) move(.068);
      block(dir*(.24+abs(sin(tilt))*.29),(1.24+(raise?1:-1)*.28*cos(tilt))*h,.024,
        .111,.657*h,.123,skin,raise?tilt:-tilt);
      move(0);
    }
  }
  function rail(s,side,busy) {
    const {grade,curve}=at(s,side*6.04,-side*PI/2);
    const width = 4*(1-side*6.04*curve)+.08;
    const tilt = -side*Math.atan(grade);
    if (busy) {
      const ad = pick([3,4,5,10]);
      block(0,.61,0,width,.865,.106,placards[ad][1],tilt);
      if(abs(grade)<.057 || ad!==4) sign(ad,0,.61,.062,ad===4 ? 1.33 : 2.3,.71,tilt);
      else for(let i=-2;i<=2;i++) block(i*.57,.61+tilt*i*.57,.062,.25,.53,.02,ivory,-.45);
      block(0,1.071,0,width,.076,.113,ivory,tilt);
    } else if (mountain) {
      block(0,.71,0,width,.21,.154,0x9fadb7,tilt);
      block(0,.835,0,width,.045,.167,cloud,tilt);
    } else {
      block(0,.23,0,width,.65,.39,0xd5bc8e,tilt);
      block(0,.596,0,width,.1,.453,ivory,tilt);
    }
    block(-width*.47,.41-width*.47*tilt,0,.139,1.07,.17,busy || mountain ? 0x53616a:ivory);
  }

  function gate(s,id) {
    if(!own(s)) return;
    const [,tint,trim] = placards[id];
    at(s,0);
    for (const side of sides) {
      const x = side*6;
      block(x,2.95,0,1.08,6.1,1.18,tint);
      block(x,.44,0,1.17,.92,1.36,trim);
      block(x*.94,4.7,0,1.01,1.95,1.03,tint,side*.79);
      for(let i=0; i<4; ++i) block(x,1.46+i*.52,.604,.77,.25,.047,trim,-.3);
      for(let i=0;i<3;++i) {
        block(side*(4.36+i*.65),5.46,.66,.37,1.08,.055,trim,-.28);
      }
    }
    block(0,5.46,0,13.123,1.59,1.26,tint);
    sign(id,0,5.46,.655,6.52,1.33);
    if(id!==0) block(0,.035,0,10.7,.015,.3,tint);
  }
  gate(stage.length,0);
  gate(.4*stage.length,1);
  if(stage.kom) gate(stage.kom,2);

  for (const [i,d] of [1000,500,200,100].entries()) {
    const s=stage.length-d;
    if (!own(s)||s<40) continue;
    for(const side of sides) {
      at(s,side*6.26);
      block(0,1.59,0,.079,3.3,.092,ink);
      block(0,2.97,0,1.54,.8,.11,placards[6+i][1]);
      sign(6+i,0,2.97,.059,1.4,.67);
    }
  }

  function bunting(s) {
    at(s,0);
    for(const d of sides) block(6.56*d,3.49,0,.091,7.31,.091,ink);
    const cable=x=>point(x,6.17+.022*x*x,0);
    for(let i=0;i<24;i++) {
      const x=-6.56 + i*.547;
      face(cable(x),cable(x+.547),point(x+.547,6.13+.022*(x+.547)**2,0),
        point(x,6.13+.022*x*x,0),ink);
      const tip=point(x+.273,5.48+.022*(x+.273)**2,.11);
      face(cable(x+.015),cable(x+.532),tip,null,[blue,cloud,paprika][i%3]);
    }
  }

  function tree(s,x,kind,scale=1) {
    at(s,x);
    const k=scale*(.83+random()*.33);
    const leaf = pick([0x527b34,0x739737,0x98ad3e,0x477645,0x91a633]);
    const cypress = kind==='cypress', pine=kind==='pine', palm=kind==='palm';
    shadow(k*(cypress?.76:1.83),k*(cypress?.76:1.67),1.1*k);
    drum(0,-.8,0,.29*k,.144*k,.8+k*(palm?6:3.8),0x845232,5);
    if(pine) {
      for(let i=0;i<3;++i) {
        drum(0,k*(1.3+i*1.43),0,k*(2.04-i*.38),0,3.75*k,[0x18544a,0x1f6a53,0x357858][i],7);
      }
    } else if(cypress) {
      drum(0,.48*k,0,.52*k,.91*k,3.1*k,0x185344);
      drum(0,3.58*k,0,.91*k,.12*k,4.1*k,0x26694c);
    } else if(palm) {
      for(let i=0;i<10;i++) {
        const t = i*2.4, l = (i%2?2.2:3.35)*k, dy = (i%2?.65:-1.05)*k;
        const mid=point(cos(t)*l*.58,6.75*k+dy*.4,sin(t)*l*.58);
        const base=point(0,5.92*k,0), tip=point(cos(t)*l,5.75*k+dy,sin(t)*l);
        for(const side of sides) {
          const wing=point(cos(t)*l*.53+side*sin(t)*.45*k,6.46*k+dy*.4,sin(t)*l*.53-side*cos(t)*.45*k);
          face(base,mid,wing,null,leaf);
          face(mid,tip,wing,null,i%2?0x589345:0x3a7d42);
        }
      }
    } else {
      drum(0,2.45*k,0,.53*k,2.28*k,1.56*k,0x466d34);
      drum(0,4.01*k,0,2.28*k,1.67*k,2*k,leaf);
      drum(0,6.01*k,0,1.67*k,0,1.11*k,olive);
    }
  }
  function crop(s,side) {
    for (let row=0;row<5;++row) {
      const x=side*(8.89+row*1.42), {grade,curve}=at(s,x,-side*PI/2);
      const width = 4*(1-x*curve);
      const tilt = -side*Math.atan(grade);
      if (purple) {
        block(0,.19,0,width+.07,.68,1.13,0x5c8141,tilt,.95);
        block(0,.598,0,width+.04,.37,1.04,pick([0x8861c6,0x9b76d5,0xa683d9]),tilt,.91);
      } else {
        block(0,.64,0,.11,1.56,.115,0x8c6540);
        block(0,.998,0,width+.08,.86,.76,pick([olive,0x83a437,0x66932e]),tilt,.97);
        if(row===0) for(const dir of sides) drum(dir,.63+dir*tilt,.35,.045,.118,.25,0x594260,5);
      }
    }
  }
  function rock(s,x,snow) {
    at(s,x,random()*.2);
    const k=.55+random()*1.84;
    drum(0,-1,0,1.54*k,.91*k,1+k,pick([0x878984,0x939186,0x7e7f7c]),6);
    drum(0,k,0,.93*k,.36*k,.49*k,snow?cloud:0xacaaa1,6);
    if(snow) drum(-.72,.01,.14,1.57*k,.87*k,.54*k,0xe3f2fa,5);
  }

  function house(s,side,city) {
    at(s,side*(city?14.24:12.72),-side*PI/2);
    const levels = city ? 4+floor(random()*3) : random()<.3?3:2;
    const h=levels*3.08, w=city?11.95:8.36;
    const plaster = city ? pick([0xf6e5c6,0xffedd1,0xe9d2ac,0xe4d7b9]) :
      pick([ivory,0xffc486,0xf7deab,0xf3a376,0xf2cccc]);
    const shutters = city ? 0x3e4c57 : pick([0x287c74,0x23608a,0x994435,0x438b9a]);
    const tile = city ? 0x536177 : pick([0xaf4832,0xc55532,0xb3452c]);
    block(0,h/2-.62,0,w,h+1.24,7.18,plaster);
    block(0,h,0,w+.57,.3,7.84,city?ivory:tile);
    block(0,h+1.04,0,w+.36,2.02,7.79,tile,0,city?.77:.37);
    block(-w*.29,h+1.65,.18,.81,2.47,.96,plaster);
    block(-w*.29,h+2.96,.18,1,.19,1.14,tile);
    const count=city?5:3;
    for(let col=0;col<count;col++) {
      const x = (col-(count-1)*.5)*w/count;
      for(let level=0;level<levels;level++) {
        const y=1.61+level*3.08, door = level===0 && col===(count>>1);
        block(x,y-(door?.61:0),3.603,door?1.65:1.17,door?2.93:1.83,.12,door?shutters:0x354c5d);
        if(!city && !door) {
          for(const d of sides) block(x+d*.89,y,3.611,.46,1.94,.14,shutters);
          block(x,y-.974,3.68,1.45,.17,.375,ivory);
        } else if(city && level===levels-1) {
          block(x,h+.87,3.58,1.28,1.32,1.11,ivory);
          block(x,h+.87,4.167,.85,1.06,.095,ink);
        }
      }
    }
    if(city) {
      for (const level of [1,levels-1]) {
        const y=level*3.08;
        block(0,y+.23,4,w,.28,1.21,ivory);
        block(0,y+1.12,4.51,w,.105,.097,ink);
        for (let i=-5;i<=5;i++) block(i,y+.71,4.51,.059,.85,.09,ink);
      }
      const store=pick([paprika,0x177d6d,blue,ink]);
      block(0,2.87,4.18,w,.29,1.29,store);
      block(0,2.61,4.73,w,.39,.16,store);
      sign(pick([3,4,10,11]),0,2.72,4.836,2.5,.49);
    } else if(mountain) {
      block(0,3.05,4.04,w,.3,1.27,0x713527);
      block(0,3.67,4.6,w,.72,.14,0x9f512d);
      for(const d of sides) block(d*3.78,1.5,4.4,.21,4.39,.21,0x77482d);
    }
  }

  function lighthouse(s) {
    at(s,-24,0,9);
    drum(0,-9.5,0,8.1,3.5,9.5,0xa89576,9);
    drum(0,-.7,0,3.04,2.83,2.34,0xa88c69,12);
    for(let i=0;i<5;i++) drum(0,1.64+i*2.84,0,2.24-i*.162,2.24-(i+1)*.162,2.84,i%2?paprika:ivory,12);
    for(let i=0;i<4;i++) block(0,3.14+i*3.34,1.98-i*.19,.55,1.3,.48,ink);
    drum(0,15.84,0,1.47,2.13,.63,ink,12);
    drum(0,16.47,0,1.31,1.31,1.93,0xffeb95,10);
    for(let i=0;i<8;i++) block(sin(i*PI/4)*1.31,17.44,cos(i*PI/4)*1.31,.143,2,.143,ink);
    drum(0,18.4,0,1.75,0,1.58,paprika,12);
    block(0,20.27,0,.1,1.24,.1,ink);
  }
  function chateau(s,side) {
    at(s,side*13.4,-side*PI/2);
    block(0,3.72,0,15.56,9.7,6.1,0xe8d8aa);
    block(0,9.78,0,16.01,2.7,6.4,0x475474,0,.25);
    for(const d of sides) {
      drum(d*6.8,-1,1.23,2.53,2.31,12.32,ivory,10);
      drum(d*6.8,11.32,1.23,2.69,0,5.47,ink,10);
      for(let j=0;j<3;j++) block(d*6.8,3.14+j*3,3.48,.74,1.53,.34,ink);
    }
    for (let i=-1;i<=1;i++) for(let j=0;j<2;j++) block(i*2.28,2.86+j*3.7,3.08,1.38,2.33,.15,ink);
    block(0,1,3.22,2.59,4.77,.23,0x7f3c23);
  }
  function windmill(s,side) {
    at(s,side*13.56,-side*PI*.35);
    drum(0,-1,0,3.16,2.45,11.05,ivory,10);
    drum(0,10.05,0,2.86,0,3.44,paprika,10);
    block(0,8.1,2.73,1.06,1.06,.8,ink);
    for(let i=0;i<4;i++) {
      const t = .61+i*PI/2;
      block(-sin(t)*3.14,8.1+cos(t)*3.14,3.05,.23,6.46,.25,ink,t);
      block(-sin(t)*4.32,8.1+cos(t)*4.32,3.19,.94,4.36,.13,0xdfb169,t);
    }
  }
  function lamp(s,side) {
    at(s,side*8.25);
    block(0,2.71,0,.135,5.51,.135,ink);
    drum(0,0,0,.292,.189,.88,ink);
    drum(0,5.45,0,.235,.457,.83,0xffe395,5);
    drum(0,6.28,0,.54,0,.48,ink,5);
  }
  function bellTower(s) {
    at(s,-10.87);
    shadow(3.17,3.44,2);
    block(0,5.2,0,5.17,11.4,4.74,0xf6bd76);
    for(const d of sides) {
      block(2.42*d,5.2,2.41,.32,11.4,.34,ivory);
      block(1.07*d,5.07,2.41,.74,2.27,.12,0x44382e);
      block(2.59,5.07,1.07*d,.12,2.27,.74,0x44382e);
    }
    for(const y of [1,7.09,11.04]) block(0,y,0,5.57,.43,5.11,ivory);
    block(0,13,0,4.37,3.92,4,paprika);
    block(0,13,2.09,2.02,2.56,.21,ink);
    block(2.2,13,0,.21,2.56,2.02,ink);
    drum(0,12.33,2.24,.64,.33,1.04,yellow);
    block(0,15.01,0,4.96,.32,4.59,ivory);
    block(0,16.56,0,4.96,2.86,4.59,0xa83623,0,.07);
    block(0,18.3,0,.12,1.43,.12,ink);
  }

  // A compressed silhouette so the iron lattice fits above the boulevard
  // from a rider's low camera position.
  function eiffel(s) {
    at(s,-23);
    const bronze=0x6f4a38;
    function beam(x0,y0,x1,y1,z,w) {
      const tilt=-Math.atan2(x1-x0,y1-y0);
      block((x0+x1)/2,(y0+y1)/2,z,w,Math.hypot(x1-x0,y1-y0),w,bronze,tilt);
    }
    for (const layer of [-3,3]) {
      for(const side of sides) {
        beam(6.5*side,-.55,2.65*side,8.06,layer,1.26);
        beam(2.65*side,8.06,1.45*side,15.01,layer,.88);
        beam(1.45*side,15.01,.32*side,31,layer,.53);
        for(let i=0;i<7;i++) {
          const x = i<3?2.45-i*.43:1.23-(i-3)*.2;
          beam(x*side,8.03+i*2.4,-x*side,10.43+i*2.4,layer,.24);
        }
      }
      block(0,7.81,layer,7.42,1.27,1.55,bronze);
      block(0,15.13,layer,4.99,1.17,1.17,bronze);
      block(0,28.04,layer,1.36,6.22,1.27,bronze,0,.57);
    }
    for(const y of [7.81,15.13,31.21]) block(0,y,0,y<9?7.62:y<20?4.99:2.1,1.1,7.48,bronze);
    block(0,33.27,0,.34,3.5,.47,bronze);
  }

  function triumph(s) {
    at(s,0);
    const stone=0xe8d3ad;
    for(const d of sides) {
      const x=d*8.47;
      block(x,6,0,5.04,13.18,6,stone);
      block(x,.77,0,5.47,1.89,6.23,ivory);
      for(const k of sides) block(x+k*1.9,6.41,3.15,.37,10.61,.49,ivory);
      block(x,5.21,3.13,2.83,6.08,.49,0xc9b597);
      block(x,5.21,3.46,1.24,3.71,.41,stone);
    }
    for(let i=0;i<16;i++) {
      const a=PI*i/16,b=PI*(i+1)/16;
      const arch=(t,z)=>point(5.96*cos(t),6.58+5.96*sin(t),z);
      face(arch(a,3),arch(b,3),point(5.96*cos(b),12.73,3),point(5.96*cos(a),12.73,3),stone);
      face(arch(a,-3),arch(b,-3),arch(b,3),arch(a,3),0x96876d);
    }
    block(0,13.11,0,22.17,1.24,6.03,stone);
    block(0,13.81,0,22.71,.56,6.43,ivory);
    block(0,14.75,0,21.75,1.41,5.91,stone);
    block(0,15.58,0,22.04,.31,6.34,ivory);
    for(let i=-8;i<=8;i++) block(i*1.21,14.81,2.99,.67,.86,.13,0xc9b597);
    for(let i=0;i<3;i++) block(1.08*(i-1),9.94,2.7,1.08,4.77,.05,[blue,cloud,paprika][i]);
  }

  const beacon = 29;
  const tower = 728;
  if(coast && own(beacon)) lighthouse(beacon);
  if(coast && own(119)) bellTower(119);
  if(paris && own(stage.length+39)) triumph(stage.length+39);
  if(paris && own(tower)) eiffel(tower);
  const landmark = (start % 432 === 144) && !coast && !mountain && !paris;
  const specialSide = floor(start/432)%2 ? -1 : 1;
  if (landmark) (purple?windmill:chateau)(start+24,specialSide);
  const village = (start>=0 && (start+CHUNK*2)%(CHUNK*6)<CHUNK) || start+24>stage.length;
  const snow = summit && start>=stage.length*.6;

  const cross=start+24;
  if((village || (paris && start%336===240)) && cross<stage.length-115 && cross>100 &&
     abs(cross-stage.length*.4)>54 && abs(cross-stage.kom)>50 && !snow) bunting(cross);
  for(const gate of [stage.length,stage.length*.4,stage.kom]) {
    if(!gate || (gate===stage.kom && stage.length-stage.kom<40)) continue;
    if(own(gate-47)) paint(gate-47,-1);
    if(own(gate-41)) paint(gate-41,1);
  }

  for(const side of sides) {
    const edge = side===-1 && (coast || mountain);
    const isTower = paris && side===-1 && start>=tower-180 && start<=tower+20;
    const shops = !edge && (paris || (village && !snow && !landmark));
    for (let dt=2;dt<CHUNK;dt+=4) {
      const s=start+dt;
      const crowd=crowdAt(stage,s), busy=crowd>0;
      const nearGate = abs(s-stage.length)<5 || (stage.kom && abs(s-stage.kom)<5) ||
        abs(s-.4*stage.length)<5;
      if(edge || busy || paris) rail(s,side,busy || paris);
      if (busy && !nearGate) {
        const n=crowd===1?3:1;
        for(let i=0;i<n;i++) fan(s-1.4+(i+random()*.33)*3.4/n,side);
        if((s+side*4-2)%16===0 && !(coast && side<0 && s>44 && s<64)) flag(s,side,s<68 || s>stage.length-60);
      }
      const curve=road.at(s).curve;
      if (!busy && !nearGate && !paris && dt%12===2) {
        if (abs(curve)>.011 && curve*side<0) {
          at(s,side*6.49);
          block(0,.94,0,.103,1.96,.103,ink);
          block(0,1.61,0,1.18,1.18,.124,yellow);
          sign(curve>0?13:12,0,1.61,.075,.96,1.03);
        } else if(!coast || !edge) {
          at(s,side*6.47);
          block(0,.495,0,.18,1.16,.199,ivory);
          block(0,.875,0,.19,.24,.212,mountain?paprika:ink);
        }
      }
      if(paris) {
        if (dt%24===2) lamp(s,side);
        if (dt%12===6 && !isTower) tree(s,side*8.4,'elm',1.21);
        if (isTower && dt%12===6) {
          tree(s,side*12.44,'elm',.53);
          at(s,side*10.23);
          drum(0,-.16,0,1.58,.74,1.03,0x387642);
          drum(0,.87,0,.84,.57,.27,pick([paprika,yellow,ivory]));
        }
      }
      if(shops) {
        if(!isTower && dt%12===6) house(s,side,paris);
        continue;
      }
      if(landmark && side===specialSide && dt>=12 && dt<=36) continue;
      if(edge && coast && abs(s-119)<6) continue;
      if(mountain) {
        if(!edge && random()<.68) rock(s,side*(10+random()*3),snow);
        if(!snow && random()<(edge?.17:.73)) tree(s,side*(9.06+random()*4.32),'pine',.71+random()*.66);
        if(snow && edge && random()<.32) rock(s,side*11.13,true);
      } else if(coast) {
        if((edge && dt===26) || (!edge && (dt%12===2 || random()<.35))) {
          tree(s,side*(9.6+random()*2.73), edge || s<104 ? 'palm' : pick(['cypress','elm','palm']),1.03);
        } else if(!edge) {
          at(s,side*10.4);
          drum(0,-.43,0,1.86,.88,1.75,olive);
          drum(.94,-.33,.71,1.41,.52,1.17,pick([olive,0x528238]));
        }
      } else {
        crop(s,side);
        if(dt%24===6) tree(s,side*8.25,purple?'cypress':'elm',1.04);
        if(dt%12===2) tree(s,side*(18+random()*5),purple?'cypress':'elm',1.04);
      }
    }
  }
  return finish(materials);
}

export function createScenery(scene, road, stage) {
  const atlas = signs();
  const buffer = {...scratch(), colors:new Map()};
  const materials = {
    main: new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),
    signs: new THREE.MeshBasicMaterial({map:atlas,alphaTest:.33}),
    shadow: new THREE.MeshBasicMaterial({color:0x0e1e36,transparent:true,opacity:.21,depthWrite:false,side:THREE.DoubleSide})
  };
  const clock = {value:0};
  materials.main.onBeforeCompile = shader => {
    shader.uniforms.tourTime = clock;
    shader.vertexShader = 'uniform float tourTime; attribute float sway;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      if(sway>0.0){
        float beat = tourTime*4.3 + .83*position.x + 1.3*position.z;
        transformed.y += sway*.52*sin(beat);
        transformed.z += sway*cos(beat);
        transformed.x += sway*.44*sin(beat*.72);
      }`
    );
  };

  const visible = new Map();
  function drop(start) {
    const group=visible.get(start);
    scene.remove(group);
    for(const child of group.children) child.geometry.dispose();
    visible.delete(start);
  }
  let last = null;
  function update(s,time) {
    clock.value = time;
    const station=floor(s/CHUNK)*CHUNK;
    if(last===station) return;
    last=station;
    // Keep the recent strips for the rear camera. Three culls offscreen groups.
    const lo=Math.max(-CHUNK,station-4*CHUNK);
    const hi=Math.min(stage.length+CHUNK,station+6*CHUNK);
    for(const key of visible.keys()) if(key<lo || key>hi) drop(key);
    for(let start=lo;start<=hi;start+=CHUNK) {
      if(visible.has(start)) continue;
      const group=strip(road,stage,start,materials,buffer);
      visible.set(start,group);
      scene.add(group);
    }
  }
  function dispose() {
    for(const key of visible.keys()) drop(key);
    for(const material of Object.values(materials)) material.dispose();
    atlas.dispose();
  }
  return {update,dispose};
}
