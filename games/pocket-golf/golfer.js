import * as T from 'three';

// Fictional tour. Ratings affect the shot model, while tempo, build and preferred hand
// distinguish players at address and through the follow-through.
const field = [
  // name, country, hand, specialty, power, accuracy, spin, putting, polo, complexion, build, tempo
  ['Marcus Reed','USA',0,'All-rounder',94,94,95,93,'#df2128',3,2,1.0],
  ['Saoirse Quinn','IRL',0,'High draw',92,95,93,91,'#fd7f99',0,1,.92],
  ['Luca Deveraux','CAN',1,'Flop artist',90,84,99,94,'#232835',1,3,1.12],
  ['Seon Park','KOR',0,'Pin seeker',84,99,96,92,'#2c65cf',1,0,1.08],
  ['Matías Vega','ESP',0,'Power fade',97,90,87,83,'#f8f6e7',2,4,.86],
  ['Cam Ward','AUS',0,'Green reader',89,91,87,99,'#298483',1,3,1.06],
  ['Aaliyah Bell','USA',1,'Long drive',98,82,91,82,'#7c49bf',4,1,.93],
  ['Niall Curran','NIR',0,'Power draw',99,88,90,81,'#334664',0,2,.91],
  ['Rei Takamori','JPN',0,'Tempo master',87,97,94,95,'#ee5169',1,0,1.17],
  ['Milo Brooks','USA',0,'Long drive',99,79,91,86,'#3b5995',1,4,1.01],
  ['Tomás Nunes','BRA',1,'Shot maker',96,82,97,80,'#ec9927',3,3,.92],
  ['Inès Martel','FRA',0,'Scrambler',86,92,98,95,'#243855',2,1,1.08],
  ['Zane Daniels','RSA',0,'Low stinger',95,92,82,89,'#25935c',4,2,1.1],
  ['Nora Falk','SWE',0,'Fairway finder',87,99,90,90,'#6dc4ed',0,1,.97],
  ['Theo Chambers','ENG',1,'Links specialist',91,94,83,96,'#744650',1,2,1.13],
  ['Aiko Ogata','JPN',1,'Short game',81,95,98,98,'#f1ede1',1,0,.96],
  ['Adrián Silva','CHI',0,'Iron specialist',92,97,93,78,'#1e7b97',2,3,.88],
  ['Thanya Chai','THA',0,'High launch',90,92,91,94,'#d32f72',2,0,1.14],
  ['Calum Reid','SCO',0,'Wind player',88,96,88,96,'#364c40',0,4,1.1],
  ['Riley Flynn','NZL',1,'Flat fade',93,93,89,90,'#293140',1,1,.98],
  ['Dae Han','KOR',0,'Wedge master',84,94,99,92,'#4d9984',1,2,1.12],
  ['Rosa Fuentes','MEX',0,'Precision draw',88,96,96,88,'#fa744c',2,0,.94],
  ['Cody Hudson','USA',0,'High bomber',98,83,85,91,'#91b6e7',1,4,.85],
  ['Maya Ford','ENG',1,'Putting ace',80,95,91,99,'#e2d4fb',3,1,1.08],
  ['Oskar Lind','DEN',0,'Power fade',96,87,89,88,'#bb3248',0,3,.9],
  ['Elena Schulz','GER',0,'Bunker artist',87,89,99,90,'#7292bf',1,1,.96],
  ['Dominic Chase','USA',1,'Big hitter',98,81,88,89,'#e9f4fa',4,2,1.13],
  ['Wei Lin','CHN',0,'Pure striker',90,98,91,86,'#a52b36',1,0,1.05],
  ['Arjun Mehta','IND',0,'High spin',92,87,98,88,'#18738a',3,2,.96],
  ['Tessa Young','CAN',0,'Smooth tempo',91,93,92,94,'#faf7f1',0,1,1.15],
  ['Pablo Ortiz','ARG',0,'Escape artist',85,90,99,97,'#5979b9',2,4,1.09],
  ['Hana Blake','AUS',1,'All-rounder',93,93,92,93,'#1b7148',3,0,.99],
];
export const pros=field.map(([name,country,hand,style,power,accuracy,spin,putting,color,skin,build,tempo],id)=>
  ({name,country,left:!!hand,style,power,accuracy,spin,putting,color,skin,build,tempo,id}));
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), down=V(0,-1), up=V(0,1);
const mix=T.MathUtils.lerp, sat=n=>Math.min(1,Math.max(0,n)), rad=Math.PI/180;
const scaled=(color,s)=>new T.Color(color).multiplyScalar(s);
const chalk=0xf8f8f5, black=0x171d28, trim=0xc5d0db;

// Batch all pieces rigidly attached to a single joint into one vertex-coloured mesh.
function bone(parent,mat,build){
  let pos=[],norm=[],rgb=[],indices=[];
  function add(geometry,c,x=0,y=0,z=0,angle=0,roll=0){
    geometry.rotateX(roll);geometry.rotateZ(angle);geometry.translate(x,y,z);
    let offset=pos.length/3, attr=geometry.attributes, colors=attr.color?.array;
    pos.push(...attr.position.array);norm.push(...attr.normal.array);
    if(colors) rgb.push(...colors);
    else {const tint=new T.Color(c);for(let j=0;j<attr.position.count;j++)rgb.push(tint.r,tint.g,tint.b)}
    if(geometry.index) for(let i of geometry.index.array)indices.push(i+offset);
    else for(let i=0;i<attr.position.count;i++)indices.push(i+offset);
    geometry.dispose();
  }
  function sphere(c,x,y,z,rx,ry,rz,angle=0,roll=0){add(new T.SphereGeometry(1,14,10).scale(rx,ry,rz),c,x,y,z,angle,roll)}
  function box(c,x,y,z,w,h,d,angle=0,roll=0){add(new T.BoxGeometry(w,h,d),c,x,y,z,angle,roll)}
  // Rows are ordered bottom to top: y, x and z radii, optional x and z offset, tint and shade.
  function shape(c,rows,sides=16){
    let p=[],colors=[],ix=[];
    const g=new T.BufferGeometry();
    rows.forEach(([y,rx,rz,ox=0,oz=0,tint=c,shade=1],j)=>{
      for(let i=0;i<sides;i++){
        let a=Math.PI*2*i/sides,k=j*sides+i,l=j*sides+(i+1)%sides;
        p.push(ox+rx*Math.cos(a),y,oz+rz*Math.sin(a));
        let hue=scaled(tint,shade);colors.push(hue.r,hue.g,hue.b);
        if(j)ix.push(k-sides,k,l,l,l-sides,k-sides);
        if(i>1&&!j)ix.push(0,i-1,i);
        if(i>1&&j===rows.length-1)ix.push(j*sides,k,k-1);
      }
    });
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(ix);g.computeVertexNormals();add(g,c);
  }
  build({sphere,box,shape});
  const geo=new T.BufferGeometry();
  for(let [key,data] of [['position',pos],['normal',norm],['color',rgb]]) geo.setAttribute(key,new T.Float32BufferAttribute(data,3));
  geo.setIndex(indices);
  const mesh=new T.Mesh(geo,mat);parent.add(mesh);
  return mesh;
}

function anatomy(root,pro,mat){
  const {id,build,color:polo}=pro,slim=build<2;
  const skin=[0xf3b98d,0xd99a70,0xbc7952,0x985638,0x633829][pro.skin];
  const hair=pro.skin>1?0x231818:[0x4c2c22,0x9b552f,0x3a2520,0x19151b,0xb68b56][id%5];
  const pants=[black,0x202b42,0xa69983,0xe5e4df,0x27364a,0x292f38][id%6], belt=0x312626;
  const cap=id%5===0?black:id%3===0?polo:chalk;
  const visor=slim&&(id%3===1||id%4===0),accent=id%4===3?chalk:id%4===1?scaled(polo,.52):polo;
  const edge=cap===chalk?polo:chalk;
  const wide=[.85,.9,1,.95,1.13][build],thick=slim?.91:build===4?1.12:1;
  const sew=(fn)=>bone(root,mat,fn);
  let pelvis=sew(({shape,box})=>{
    shape(pants,[[-.151,.061,.121,-.02],[-.098,.121,.171,-.026],[-.04,.15,.18,-.019],[.036,.142,.171,-.01],[.074,.129,.16]]);
    shape(belt,[[.029,.147,.174,-.01],[.066,.14,.168,-.006]]);
    box(trim,.137,.048,0,.018,.035,.054);
    for(let k of [-1,1]) {
      box(pants,-.012,.05,.174*k,.021,.05,.011);
      box(scaled(pants,.68),-.145,-.014,.086*k,.015,.011,.053);
    }
  });
  pelvis.scale.set(thick,1,slim?1:wide);
  let torso=sew(({shape,sphere,box})=>{
    // Waist tuck, placket and folded polo collar.
    shape(polo,[[.014,.088,.113], [.064,.124,.154,0,0,polo,.72],[.101,.152,.176,-.004,0,polo,.94],
      [.124,.142,.168],[.139,.148,.167],[.166,.135,slim?.14:.16],[.252,.143,slim?.15:.176,.005],
      [.366,.156,.205,.008],[.442,.16,.218,.012],[.521,.14,.239],[.566,.123,.223],
      [.593,.111,.172],[.622,.095,.105]]);
    shape(skin,[[.555,.077,.079],[.711,.083,.083,.019]]);
    shape(scaled(polo,.65),[[.587,.127,.139],[.644,.101,.114],[.657,.1,.114]]);
    sphere(scaled(polo,1.08),.104,.58,-.07,.038,.069,.05,-.21,.43);
    sphere(scaled(polo,1.08),.104,.58,.07,.038,.069,.05,-.21,-.43);
    box(scaled(polo,.78),.156,.51,0,.009,.108,.025,.27);
    for(let y of [.49,.527])sphere(chalk,.159-(y-.5)*.27,y,0,.005,.005,.005);
    box(chalk,.158,.456,-.079,.011,.009,.036,.07,.12);
    box(scaled(polo,.73),-.122,.553,0,.006,.023,.034,.34);
    // Fine hem on the back of the collar.
    shape(scaled(polo,1.15),[[.637,.107,.12],[.643,.105,.118]]);
  });
  torso.scale.set(thick,1,wide);
  let head=sew(({shape,sphere,box})=>{
    shape(skin,[[-.136,.055,.062,.039],[-.114,.099,.092,.012],[-.062,.122,.117,.006],
      [-.009,.129,.119,.001],[.063,.127,.116],[.117,.098,.098]]);
    sphere(hair,-.041,.025,0,.114,.137,.131);
    if(slim){
      sphere(hair,-.167,.033,0,.055,.055,.049);
      sphere(hair,-.242,-.062,0,.052,.129,.059,-.58);
      if(id%2===1)sphere(hair,-.296,-.141,0,.039,.101,.041,-.32);
      sphere(polo,-.184,.016,0,.05,.029,.056,-.7);
    }else if(id%4===2){
      shape(hair,[[-.146,.076,.077,.035],[-.119,.1,.095,.014],[-.08,.12,.11,.012]]);
    }
    sphere(skin,.127,-.042,0,.031,.031,.023,-.2);
    sphere(0x884839,.125,-.087,0,.007,.005,.028);
    for(let k of [-1,1]){
      sphere(skin,-.018,-.033,k*.119,.029,.046,.021,.08);
      sphere(scaled(skin,.71),-.015,-.032,k*.13,.017,.029,.011,.08);
      sphere(hair,.011,.004,k*.115,.023,.047,.012);
      if(id%5===2){
        sphere(0x162a38,.118,-.01,k*.056,.027,.039,.064,.06);
        box(black,.068,.004,k*.116,.13,.016,.011,.08);
      }else{
        sphere(0x1f1918,.119,-.017,k*.052,.008,.016,.011);
        sphere(hair,.116,.007,k*.05,.009,.008,.03,0,.12*k);
      }
    }
    shape(visor?hair:cap,[[.02,.16,.147,-.004,0,cap,.71],[.041,.163,.147,-.004,0,cap],[.092,.153,.144,-.005,0,cap],[.097,.147,.139,-.005],
      [.144,.119,.116,-.014],[.172,.065,.069,-.021],[.179,.021,.018,-.021]]);
    if(!visor)sphere(cap,-.023,.177,0,.016,.01,.016);
    sphere(scaled(cap,.52),.152,.023,0,.122,.015,.147,-.106);
    sphere(cap,.152,.031,0,.122,.017,.148,-.106);
    box(edge,.155,.073,-.008,.012,.035,.012,.2,.55);
    box(edge,.155,.073,.009,.012,.035,.012,.2,-.55);
    box(edge,-.006,.074,.145,.041,.012,.006);
    box(scaled(hair,.7),-.156,.033,0,.012,.019,.076,.07);
  });
  head.scale.setScalar(slim?.95:1);
  let legs=[],arms=[];
  for(let side of [-1,1]){
    const width=slim?.85:thick;
    let thigh=sew(({sphere,shape})=>{
      shape(pants,[[-1.149,.032,.034],[-1.12,.062,.062],[-1.062,.08,.081],[-.99,.085,.084],[-.91,.085,.085],[-.78,.082,.086],
        [-.48,.105,.094],[-.24,.117,.103],[-.10,.115,.1],[0,.098,.093]]);

    });
    let shin=sew(({shape})=>{
      shape(pants,[[-1.067,.077,.081],[-1.036,.078,.081],[-1,.078,.08],[-.92,.09,.084],[-.86,.077,.081],
        [-.73,.08,.081],[-.39,.089,.085,-.014],[-.21,.082,.081],[-.15,.081,.08],[-.08,.084,.083],[.02,.077,.078],[.08,.064,.064]]);
    });
    let foot=sew(({shape,sphere,box})=>{
      shape(chalk,[[.006,.157,.065,.068,0,0x45505b],[.018,.17,.075,.071,0,trim],
        [.041,.176,.079,.073],[.068,.175,.082,.071],[.091,.162,.076,.066],[.111,.103,.073,.015],[.15,.078,.066]]);
      sphere(trim,.015,.074,.075*side,.062,.014,.006,-.27);
      box(black,-.09,.086,0,.018,.04,.064);
      for(let i=0;i<3;i++)box(trim,.075+i*.023,.13-i*.008,0,.009,.01,.073,-.25);
    });
    shin.scale.x=shin.scale.z=thigh.scale.x=thigh.scale.z=width;
    legs.push({side,thigh,shin,foot});
    let upper=sew(({sphere,shape})=>{
      shape(skin,[[-1.15,.021,.021],[-1.1,.047,.047],[-1,.054,.054],[-.84,.057,.059],[-.64,.069,.069],[-.6,.066,.064]]);
      shape(polo,[[-.681,.082,.084,0,0,polo,.72],[-.661,.084,.085,0,0,accent],[-.616,.085,.086,0,0,accent],[-.6,.084,.086],
        [-.433,.085,.086],[-.193,.09,.093],[0,.09,.092],[.097,.085,.086],[.17,.068,.07],[.217,.043,.044],[.242,.021,.021]]);
      shape(scaled(polo,.69),[[-.637,.086,.087],[-.625,.086,.087]]);
    });
    let fore=sew(({shape})=>{
      shape(skin,[[-1,.038,.037],[-.76,.035,.035],[-.51,.045,.044],[-.23,.056,.054],[-.14,.056,.055],[0,.053,.053],[.067,.049,.049]]);
      if(side<0){
        shape(chalk,[[-1,.043,.042],[-.764,.04,.04],[-.745,.043,.043]]);
        shape(black,[[-.887,.043,.043],[-.86,.043,.043]]);
      }
    });
    let hand=sew(({sphere,shape})=>{
      let tint=side<0?chalk:skin;
      sphere(tint,0,0,0,.051,.058,.047);
      for(let j=0;j<4;j++) sphere(scaled(tint,.93),.034,j*.022-.037,-.007,.023,.015,.035);
      sphere(tint,.02,-.008,.038,.021,.048,.019,-.31);
      if(side<0)shape(trim,[[-.04,.026,.035],[-.031,.047,.047]]);
    });
    upper.scale.x=upper.scale.z=fore.scale.x=fore.scale.z=width;
    arms.push({side,upper,fore,hand});
  }
  return {torso,pelvis,head,legs,arms};
}

// A projected silhouette follows the ball lie. No scene shadow pass is needed.
function shadowCaster(root){
  if(typeof document==='undefined')return null;
  const c=document.createElement('canvas');
  c.width=c.height=192;
  const ctx=c.getContext('2d');
  const tex=new T.CanvasTexture(c);
  const shadow=new T.Mesh(new T.PlaneGeometry(7,7,28,28).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:tex,color:0x142328,transparent:true,opacity:.34,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  root.add(shadow);
  shadow.renderOrder=2;
  let dir=V(.7,-1,-.47),last=-1;
  return {
    fit(ground){
      const attr=shadow.geometry.attributes.position;
      for(let i=0;i<attr.count;i++)attr.setY(i,ground(attr.getX(i),attr.getZ(i))+.013);
      attr.needsUpdate=true;
      dir.copy(V(.706,-1,-.47)).applyQuaternion(root.parent.quaternion.clone().invert());
      dir.x*=Math.sign(root.scale.x);
      last=-1;
    },
    draw(progress,parts){
      if(last===progress)return;
      last=progress;
      ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,192,192);
      ctx.setTransform(192/7,0,0,192/7,96,96);
      ctx.lineCap='round';ctx.strokeStyle='#ffffff';
      for(const [a,b,width] of parts){
        ctx.lineWidth=width;ctx.beginPath();
        ctx.moveTo(a.x+a.y*dir.x,a.z+a.y*dir.z);
        ctx.lineTo(b.x+b.y*dir.x,b.z+b.y*dir.z);ctx.stroke();
      }
      tex.needsUpdate=true;
    },
    dispose(){tex.dispose();shadow.material.dispose()}
  }
}
function link(part,a,b){
  const offset=b.clone().sub(a);
  part.position.copy(a);
  part.scale.y=offset.length();
  part.quaternion.setFromUnitVectors(down,offset.normalize());
}
function joint(a,b,hint,length){
  const axis=b.clone().sub(a),span=axis.length();axis.normalize();
  const perp=hint.addScaledVector(axis,-axis.dot(hint)).normalize();
  return a.clone().lerp(b,.5).addScaledVector(perp,Math.sqrt(Math.max(0,length*length-span*span/4)));
}
// Smooth local swing tracks for hip turn, weight transfer, shoulder turn, spine tilt,
// hand path, wrist hinge and release. Joint endpoints are solved after interpolation.
function spline(keys,t){
  const f=sat(t)*(keys.length-1), i=Math.min(Math.floor(f),keys.length-2),u=f-i;
  let a=keys[Math.max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[Math.min(i+2,keys.length-1)];
  return b.map((n,k)=>n+.5*u*(c[k]-a[k]+u*(2*a[k]-5*n+4*c[k]-d[k]+u*(-a[k]+3*n-3*c[k]+d[k]))));
}
export function createGolfer(pro=pros[0],left=pro.left,club='DR',mode='Full'){
  const group=new T.Group(),root=new T.Group();
  group.add(root);
  const scale=[.917,.959,1,1.042,1.016][pro.build];
  root.scale.set(left?-scale:scale,scale,scale);
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  const {torso,pelvis,head,arms,legs}=anatomy(root,pro,mat);
  const index=['DR','3W','5W','4I','5I','6I','7I','8I','9I','PW','GW','SW','LW','PT'].indexOf(club);
  const wood=index<3,putt=index===13, short=Math.min(1,index/10);
  const gripLength=[1.09,1.045,1.004,.96,.947,.932,.919,.905,.89,.87,.86,.85,.845,.832][index];
  const shaftAngle=putt?71:56.5+short*7.6;
  const shaft=bone(root,mat,({shape})=>{
    shape(wood?0x46515d:0xd1d8dd,[[-gripLength,.011,.011],[-gripLength+.028,.011,.011],[-gripLength+.033,.007,.007],[-.155,.011,.011]]);
    shape(black,[[-.16,.016,.016],[.116,.019,.019],[.129,.021,.021],[.136,.021,.021,0,0,trim]]);
    for(let y of [-.143,.11])shape(pro.color,[[y,.02,.02],[y+.007,.02,.02]]);
  });
  const clubhead=bone(root,mat,({sphere,box})=>{
    if(wood){
      sphere(black,.042,-.014,.029,.076,.039,.068);
      sphere(0x3e4b57,.045,-.002,.018,.071,.03,.061);
      box(trim,.041,-.015,-.029,.111,.046,.011,0,.19);
      box(chalk,.043,.027,.011,.007,.003,.026);
    }else if(putt){
      box(0x283541,.044,-.013,.018,.15,.036,.068);
      box(trim,.044,-.013,-.016,.153,.038,.01);
      box(chalk,.044,.006,.019,.006,.003,.05);
    }else{
      box(0xc0c9cf,.041,-.004,.003,.112,.053,.018,-.02,.22+short*.42);
      box(0x8695a3,.041,-.008,.012,.107,.03,.019,0,.3);
      box(black,.043,-.005,.024,.063,.012,.005,0,.23);
    }
  });
  const shadow=shadowCaster(root);
  const lean=putt?.025:.086,lie=shaftAngle*rad;
  const start=V(-.042,wood?.057:.041,wood?.056:.043);
  const grip=start.clone().addScaledVector(V(Math.cos(lie),-Math.sin(lie),lean).normalize(),-gripLength);
  const hipX=grip.x-(putt?.481:mix(.565,.493,short));
  const hipY=putt?1.003:mix(1.011,.992,short);
  const hipZ=putt?0:mix(.052,-.033,short);
  const width=mode==='Chip'?.78:mode==='Flop'?1.2:1+(pro.build-2)*.034;
  const stance=putt?.2:mix(.323,.222,short)*width,tilt=putt?-34:mix(-25,-34,short);
  const address=[0,0,0,putt?3:8,tilt,putt?1:6,grip.x-hipX,grip.y,grip.z-hipZ,0,shaftAngle,0];
  const back=[address,[-10,.002,.014,-17,tilt,6,.515,1.024,.19,36,54,3],
    [-23,-.004,.038,-41,-26,3,.435,1.19,.425,92,51,9],
    [-36,.005,.053,-67,-24,-3,.264,1.496,.535,178,53,21],
    [-43,.019,.046,-90,-22,-3,.081,1.801,.445,258+(1-pro.tempo)*62,58,33]];
  const through=[address,[18,.003,-.075,32,tilt,5,.53,1.01,-.331,-41,53,-10],
    [39,.01,-.124,64,-23,6,.424,1.254,-.521,-105,50,-22],
    [62,.023,-.163,87,-15,6,.173,1.694,-.564,-177,55,-35],
    [77,.037,-.184,107,-5,7,-.163,1.935,-.456,-261,42,-58],
    [87,.054,-.193,127,6,4,-.345,1.825,-.208,-305,34,-78]];
  let footing;
  function setGround(fn){
    const ground=(x,z)=>fn(x*root.scale.x,z*scale)/scale;
    // Sample the toe and heel separately on banked lies and bunker lips.
    footing=[-1,1].map(side=>{
      const yaw=side<0?.27:-.076, c=Math.cos(yaw),s=Math.sin(yaw);
      const x=hipX+.106+.07*c,z=hipZ+side*stance-.07*s;
      const toe=ground(x+.124*c,z-.124*s),heel=ground(x-.124*c,z+.124*s);
      const slope=(ground(x+.07*s,z+.07*c)-ground(x-.07*s,z-.07*c))/.14;
      return {yaw,y:T.MathUtils.clamp((toe+heel)*.5,-.36,.36),
        pitch:Math.atan((toe-heel)/.248),roll:-Math.atan(slope)};
    });
    shadow?.fit(ground);
  }
  function pose(progress=0,power=1,time=0){
    progress=sat(progress); power=sat(power);
    const past=progress>.65, idle=progress===0;
    const breath=idle?.004*Math.sin(2.047*time):0;
    const length=mode==='Chip'?.305:mode==='Pitch'?.625:mode==='Punch'?(past?.484:.672):mode==='Flop'?.871:1;
    const amplitude=length*(.06+.94*Math.pow(power,.68));
    const u=(progress<.45?Math.sin(progress/.45*Math.PI*.5):
      past?1-Math.pow(1-(progress-.65)/.35,3):1-Math.pow((progress-.45)/.2,2))*amplitude;
    const weight=(footing[0].y+footing[1].y)*.5;
    const [hipYaw,lift,zShift,turn,spine,roll,gx,gy,gz,arc,elevation,face]=putt?address:spline(past?through:back,u);
    const pendulum=putt?(past?-1:1)*u*.196:0;
    pelvis.position.set(hipX,hipY+lift+Math.min(weight,.67*weight),hipZ+zShift);
    pelvis.rotation.set(0,hipYaw*rad,-.064,'YZX');
    torso.position.copy(pelvis.position);torso.position.y+=breath;
    torso.rotation.set(roll*rad-pendulum,turn*rad,spine*rad-weight*.5,'ZYX');
    const glance=.71*sat(1-progress*12)*Math.pow(sat(Math.sin(time*.77-2.29)),9);
    const watch=past?sat((progress-.716)*6)*(putt?.29:sat(amplitude*1.56)):glance;
    const neck=V(.019,.689,0).applyQuaternion(torso.quaternion).add(torso.position);
    head.position.copy(neck).add(V(.052*(1-watch),.09,-.045*watch));
    head.rotation.set(0,mix(-.066,1.71,watch),mix(-.69,.19,watch),'YZX');
    const pivot=V(hipX+gx,gy+breath*.6+weight*Math.min(1,u*3),hipZ+zShift+gz);
    const rest=progress<.2?1-progress/.2:0;
    const angle=arc*rad+rest*(.048+.009*Math.sin(time*2));
    pivot.z+=rest*(wood?.107:.052);
    pivot.x-=rest*(wood?.051:.02);
    const clubDir=V(Math.cos(elevation*rad)*Math.cos(angle),-Math.sin(elevation*rad)*Math.cos(angle),
      Math.sin(angle)+lean*Math.cos(angle)).normalize();
    if(putt){
      const p=V(hipX+.28,1.46,hipZ);
      pivot.sub(p).applyAxisAngle(V(1),-pendulum).add(p);
      clubDir.applyAxisAngle(V(1),-pendulum);
    }
    shaft.position.copy(pivot);
    shaft.quaternion.setFromUnitVectors(down,clubDir);
    const impact=pivot.clone().addScaledVector(clubDir,gripLength);

    clubhead.position.copy(impact);
    clubhead.rotation.set(-angle-pendulum,face*rad,0,'YXZ');
    const parts=[[head.position,neck,.297],[neck,pelvis.position,.36],[pivot,impact,.018],[impact,impact.clone().add(V(.113)),.064]];
    for(let i=0;i<2;i++){
      const {side,thigh,shin,foot}=legs[i];
      const heel=side===1&&past&&!putt?sat((u-.16)*1.2):0;
      const hip=V(0,-.019,side*.093).applyQuaternion(pelvis.quaternion).add(pelvis.position);
      const fit=footing[i],yaw=fit.yaw+heel*.81,contact=.07+.146*heel;
      foot.rotation.set(fit.roll,yaw,fit.pitch-.99*heel,'YZX');
      const toe=V(contact,.006,0);
      foot.position.set(hipX+.106+contact*Math.cos(yaw),fit.y+.002+.146*heel*Math.sin(fit.pitch),
        hipZ+side*stance-contact*Math.sin(yaw)).sub(toe.applyQuaternion(foot.quaternion));
      const ankle=V(.004,.126,0).applyQuaternion(foot.quaternion).add(foot.position);
      const knee=joint(hip,ankle,V(1,0,side*.18-heel*.94),.461);
      link(thigh,hip,knee);link(shin,knee,ankle);
      const {upper,fore,hand}=arms[i];
      const shoulder=V(.004,.548,side*.21*torso.scale.z).applyQuaternion(torso.quaternion).add(torso.position);
      const wrist=pivot.clone().addScaledVector(clubDir,side*.049);
      const fold=(side===1?1:past?u:0);
      const pole=V(-.58,-.39,side*(.12+.37*fold)).applyAxisAngle(up,turn*rad*.61);
      const elbow=joint(shoulder,wrist,pole,.34);
      link(upper,shoulder,elbow);link(fore,elbow,wrist);
      hand.position.copy(wrist);hand.quaternion.copy(shaft.quaternion);
      parts.push([hip,knee,.193],[knee,ankle,.164],[ankle,V(.168,.061,0).applyQuaternion(foot.quaternion).add(foot.position),.17],
        [shoulder,elbow,.152],[elbow,wrist,.103]);
    }
    shadow?.draw(progress,parts);
  }
  function dispose(){
    root.traverse(obj=>obj.geometry?.dispose());
    mat.dispose();shadow?.dispose();group.removeFromParent();
  }
  setGround(()=>0);pose();
  return {group,pose,dispose,setGround};
}
