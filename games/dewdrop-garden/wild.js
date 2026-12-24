import * as T from 'three';

const {PI,cos,sin,abs,max,min}=Math;
const sides=[-1,1],snow=0xfffffa,milk=0xfff1c8,ink=0x302036,rose=0xff7e83,tangerine=0xff7919,gold=0xffc12b;
const coats={
  fox:[0xff7624,0x623329],squirrel:[0xc27334,0x7f3c20],bear:[0xe9a044,0x995327],
  bunny:[0xfff7ff,0xff98bf],otter:[0xad6040,0x693522],panda:[0xfffdf0,0x312b48],
  bird:[0x53bdff,0x175dcc],frog:[0x88e332,0x2fae55],turtle:[0x83eb70,0x00976a],
  fish:[0xff8326,0xff4825],moth:[0xe2b3ff,0x8c52d6],crab:[0xff6639,0xd62925]
};

function group(parent,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
}

// Store one indexed mesh per moving limb. Small details use fewer parallels
// and meridians than the round faces they are painted on.
function modeler(){
  const small=new T.SphereGeometry(1,8,5),large=new T.SphereGeometry(1,16,10);
  const point=new T.ConeGeometry(1,2,10),material=new T.MeshLambertMaterial({vertexColors:true});
  const v=new T.Vector3(),n=new T.Vector3(),pose=new T.Object3D(),nm=new T.Matrix3();
  const buffers=new Map();
  function shape(root,geometry,color,x,y,z,w,h,d,roll,pitch,yaw){
    if(!buffers.has(root))buffers.set(root,{xyz:[],normals:[],rgb:[],indices:[]});
    const {xyz,normals,rgb,indices}=buffers.get(root),base=xyz.length/3;
    const tint=new T.Color(color),a=geometry.attributes;
    pose.position.set(x,y,z);pose.rotation.set(pitch,yaw,roll,'YXZ');
    pose.scale.set(w,h,d);pose.updateMatrix();nm.getNormalMatrix(pose.matrix);
    for(let i=0;i<a.position.count;i++){
      v.fromBufferAttribute(a.position,i).applyMatrix4(pose.matrix);
      n.fromBufferAttribute(a.normal,i).applyNormalMatrix(nm);
      const light=.949+.085*n.y;
      xyz.push(v.x,v.y,v.z);normals.push(n.x,n.y,n.z);rgb.push(tint.r*light,tint.g*light,tint.b*light);
    }
    for(const i of geometry.index.array)indices.push(base+i);
  }
  function puff(root,c,x,y,z,w,h=w,d=w,roll=0,pitch=0,yaw=0){
    shape(root,max(w,h,d)>.29?large:small,c,x,y,z,w,h,d,roll,pitch,yaw);
  }
  function cone(root,c,x,y,z,w,h,d,roll=0,pitch=0){
    shape(root,point,c,x,y,z,w,h,d,roll,pitch,0);
  }
  function line(root,c,r,...pts){
    const path=new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q)));
    const tube=new T.TubeGeometry(path,pts.length*3,r,5);
    shape(root,tube,c,0,0,0,1,1,1,0,0,0);tube.dispose();
  }
  function finish(){
    for(const [root,{xyz,normals,rgb,indices}] of buffers){
      const mesh=new T.BufferGeometry();
      mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
      mesh.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      mesh.setIndex(indices);
      root.add(new T.Mesh(mesh,material));
    }
    buffers.clear();small.dispose();large.dispose();point.dispose();
  }
  return {puff,cone,line,finish};
}

export function wild(id){
  const root=new T.Group(),base=group(root);
  const [coat,tip]=coats[id];
  const {puff,cone,line,finish}=modeler();
  const head=group(base),eyes=group(head);
  const motion=[];
  const phase=(Object.keys(coats).indexOf(id)+1)*1.779;
  const flying=id==='bird'||id==='moth';
  function face(dx,dy,dz,size=.057,blush=true){
    eyes.position.y=dy;
    for(const s of sides){
      const x=dx*s;
      puff(eyes,ink,x,0,dz,size,size*1.35,size*.64,0,0,.28*s);
      puff(eyes,snow,x-.016,size*.53,dz+size*.561,size*.321);
      if(blush)puff(head,rose,x*1.42,dy-.083,dz-.035,.056,.033,.027,0,0,.45*s);
    }
  }
  function smile(h,z,w=.051){
    line(head,ink,.011,[-w,h,z],[0,h-.03,z+.007],[w,h,z]);
  }
  function fluff(g,x,y,z,c=milk){
    for(let k=-1;k<=1;k++)puff(g,c,x+k*.059,y+.039*(1-abs(k)),z,.049,.091,.051,-k*.53);
  }
  function arms(y=.34,z=.177,col=tip){
    for(const s of sides)puff(base,col,s*.18,y,z,.093,.135,.091,-s*.66,.43);
  }
  function legs(c=tip){
    for(const s of sides)puff(base,c,s*.143,.094,.063,.132,.097,.169,0,0,s*.28);
  }
  function trunk(c=coat){
    puff(base,c,0,.336,-.061,.293,.317,.27);
    puff(base,milk,0,.307,.133,.214,.229,.1);
  }
  if(['fox','squirrel','bear','otter','panda','bunny'].includes(id)){
    const white=id==='bunny'||id==='panda';
    const bunny=id==='bunny',fox=id==='fox';
    head.position.set(0,.694,.047);
    legs(bunny?coat:tip);trunk();
    arms(.33,.183,white&&!bunny?tip:coat);
    puff(head,coat,0,0,0,.4,.344,.32);
    puff(head,white?snow:milk,0,-.123,.243,.23,.133,.109);
    for(const s of sides){
      if(bunny){
        const ear=group(head,s*.151,.184,-.056);
        puff(ear,coat,0,.223,0,.119,.301,.102);
        puff(ear,tip,0,.239,.068,.075,.209,.048);
        motion.push(t=>ear.rotation.z=-s*(.219+.129*sin(3.32*t+s)));
        puff(base,snow,0,.244,-.317,.155);
      }else if(fox){
        cone(head,tip,s*.266,.323,-.036,.186,.233,.126,-s*.424);
        cone(head,coat,s*.239,.259,-.016,.196,.199,.122,-s*.38);
        cone(head,milk,s*.256,.257,.068,.12,.145,.073,-s*.439);
        puff(head,milk,s*.226,-.121,.189,.165,.104,.074,s*.39,0,s*.65);
        cone(head,milk,s*.359,-.116,.132,.097,.12,.108,-s*1.24);
      }else{
        const panda=id==='panda',otter=id==='otter',squirrel=id==='squirrel';
        const x=s*(otter?.352:.275),y=otter?.122:.266;
        puff(head,panda?tip:coat,x,y,-.046,.144,squirrel?.192:.149,.103,-s*.22);
        if(!panda)puff(head,tip,x,y,.028,.094,squirrel?.137:.093,.054,-s*.24);
        if(panda)puff(head,tip,s*.159,-.011,.279,.104,.129,.065,s*.493,0,s*.293);
        if(otter)for(let k=0;k<2;k++){
          line(head,milk,.009,[.174*s,-.114-k*.033,.306],[.429*s,-.065-k*.107,.307]);
        }
      }
      if(!white)puff(head,milk,s*.15,.137,.264,.046,.022,.021,-s*.27,0,s*.26);
    }
    face(.153,.013,id==='panda'?.335:.291,.056,id!=='panda');
    puff(head,bunny?rose:ink,0,-.066,.353,.048,.034,.032);
    smile(-.123,.357);
    if(fox||id==='otter'||id==='squirrel'){
      const tail=group(base,.076,.218,-.183);
      if(fox){
        puff(tail,coat,.238,.115,-.143,.316,.135,.149,.466);
        puff(tail,coat,.482,.317,-.151,.176,.291,.173,-.494);
        cone(tail,milk,.603,.561,-.163,.158,.173,.157,-.386);
      }else if(id==='squirrel'){
        puff(tail,tip,.324,.267,-.174,.22,.389,.221,-.42);
        puff(tail,coat,.383,.615,-.162,.277,.313,.274);
        puff(tail,milk,.34,.675,.007,.152,.169,.094);
        puff(tail,tip,.387,.653,.091,.081,.092,.049);
        puff(base,0x9d4517,0,.29,.304,.114,.148,.11);
        puff(base,0x68311f,0,.371,.308,.139,.077,.127);
        puff(base,0x75c730,.063,.43,.32,.077,.035,.04,.423);
      }else puff(tail,tip,.237,-.071,-.196,.329,.113,.145,.035,0,.585);
      motion.push(t=>{tail.rotation.y=.149+.28*sin(3.21*t);tail.rotation.z=.082*cos(t*3.21)});
    }
    if(id==='panda'){
      line(base,0x7abe2a,.026,[.21,.122,.316],[-.121,.43,.317]);
      for(const s of sides)puff(base,0x48b736,-.117+s*.059,.403,.335,.08,.036,.029,s*.57);
    }
    if(id==='bear'){
      puff(base,0xe7483b,0,.431,.024,.303,.091,.297);
      puff(base,0xe7483b,.175,.331,.257,.068,.173,.055,.419);
      puff(base,0xffc343,.104,.417,.311,.054);
    }
    if(id==='bunny'){
      cone(base,tangerine,0,.244,.29,.107,.139,.101,PI);
      fluff(base,0,.383,.295,0x5bb940);
    }
    base.scale.setScalar(bunny?.841:fox?.916:1);
  } else if(flying){
    const moth=id==='moth';
    head.position.set(0,.579,.045);
    puff(head,coat,0,0,0,.357,.315,.313);
    puff(base,coat,0,.301,-.07,.269,.268,.238);
    puff(base,milk,0,.28,.117,.206,.197,.107);
    face(.142,.022,.286);
    if(moth){
      smile(-.065,.316);
      for(const s of sides){
        line(head,tip,.019,[s*.07,.259,0],[s*.137,.411,0],[s*.22,.443,0]);
        puff(head,gold,s*.22,.443,0,.046);
        puff(base,milk,s*.108,.345,.213,.064,.075,.056);
        puff(base,tip,s*.099,.093,-.014,.079,.106,.073);
      }
    }else{
      puff(head,gold,0,-.067,.311,.107,.065,.092);
      puff(head,tangerine,0,-.109,.31,.076,.047,.069);
      fluff(head,0,.318,0,tip);
      for(const s of sides)puff(base,gold,s*.099,.087,.053,.101,.073,.112);
    }
    for(const s of sides){
      const wing=group(base,.213*s,.394,-.063);
      if(moth){
        puff(wing,tip,s*.282,.165,0,.237,.374,.074,-s*.669);
        puff(wing,0xf998db,s*.292,.181,.019,.192,.296,.068,-s*.669);
        puff(wing,tip,s*.259,-.128,0,.221,.193,.086,s*.49);
        puff(wing,0xf598ce,s*.259,-.128,.034,.163,.131,.063,s*.49);
        puff(wing,gold,s*.385,.283,.084,.086,.11,.029,-s*.634);
        puff(wing,milk,s*.244,-.119,.099,.061);
        motion.push(t=>wing.rotation.y=s*(.437+.529*sin(t*11)));
      }else{
        for(let k=0;k<3;k++)puff(wing,k?tip:coat,s*(.172-k*.025),-.047*k,0,.268-k*.033,.11,.112,s*(.336-.193*k));
        motion.push(t=>wing.rotation.z=s*(.079+.714*sin(t*14)));
      }
    }
  }else if(id==='fish'){
    head.position.set(0,.568,0);
    puff(head,coat,0,0,0,.318,.337,.394);
    puff(head,milk,0,-.126,.078,.284,.194,.297);
    puff(head,tangerine,0,.277,-.072,.068,.13,.205,0,.39);
    face(.152,.036,.337,.065);
    puff(head,tip,0,-.077,.391,.078,.043,.041);
    puff(head,tip,0,-.12,.386,.061,.03,.039);
    const tail=group(head,0,0,-.231);
    for(const s of sides){
      puff(head,tip,s*.312,-.043,0,.164,.064,.084,-s*.353);
      puff(head,milk,s*.284,.079,.027,.036,.14,.052,0,.243,-s*.339);
      puff(tail,gold,0,.099*s,-.144,.045,.157,.097,0,-s*.539);
    }
    motion.push(t=>{tail.rotation.y=.92*sin(6*t);head.rotation.y=.43*sin(3*t)});
    const bubble=new T.Mesh(new T.SphereGeometry(.55,24,18),
      new T.MeshBasicMaterial({color:0x50efff,opacity:.22,transparent:true,depthWrite:false}));
    head.add(bubble);
    puff(head,snow,-.284,.271,.38,.041,.097,.021,-.603,-.243,-.583);
    puff(head,snow,-.209,.37,.349,.032);
    for(const s of sides)puff(head,0x92f7ff,s*.333,-.29,.245,.062);
  }else if(id==='crab'){
    head.position.set(0,.451,0);
    puff(head,coat,0,0,0,.409,.276,.272);
    puff(head,0xffbd69,0,-.108,.059,.326,.174,.245);
    for(const s of sides){
      for(let j=-1;j<=1;j++){
        const x=s*(.353+(j===0?.083:0)),z=j*.178;
        line(head,tip,.047,[s*.224,-.082,z*.55],[x,-.161,z],[x+s*.085,-.356,z]);
        puff(head,tip,x+s*.085,-.354,z,.062,.079,.062);
      }
      const claw=group(head,s*.286,.033,0);
      puff(claw,tip,s*.136,.09,0,.092,.202,.081,-s*.921);
      puff(claw,coat,s*.271,.221,0,.197,.159,.146);
      puff(claw,coat,s*.368,.327,0,.101,.159,.112,-s*.205);
      puff(claw,coat,s*.165,.32,0,.072,.132,.094,s*.284);
      motion.push(t=>claw.rotation.z=s*.26*sin(3.59*t+s));
      puff(head,coat,s*.139,.238,.061,.079,.173,.072);
      puff(head,snow,s*.139,.353,.059,.114,.13,.113);
      puff(head,rose,s*.245,.032,.216,.056,.036,.031);
    }
    face(.14,.359,.16,.061,false);smile(-.042,.305,.076);
    base.scale.setScalar(1.09);
  }else if(id==='turtle'){
    head.position.set(0,.508,.254);
    puff(base,tip,0,.447,-.143,.467,.431,.464);
    puff(base,0xffce48,0,.318,-.127,.475,.092,.477);
    puff(base,milk,0,.216,-.127,.42,.169,.428);
    puff(base,0x54c653,0,.789,-.143,.242,.114,.232);
    for(let k=0;k<7;k++){
      const a=2*PI*k/7;
      puff(base,0x4ac451,cos(a)*.338,.566,-.143+sin(a)*.34,.128,.185,.155,0,0,-a);
    }
    for(const s of sides){
      for(const z of [-.302,.146])puff(base,coat,.29*s,.131,z,.163,.137,.158);
    }
    puff(head,coat,0,0,0,.328,.303,.283);
    puff(head,milk,0,-.135,.097,.264,.158,.19);
    face(.131,.035,.255);
    smile(-.056,.281,.065);
    for(let i=-1;i<=1;i++)puff(head,tip,.063*i,.208,.193-abs(i)*.021,.031,.048,.031,-i*.47);
    base.scale.setScalar(1.17);
  }else if(id==='frog'){
    head.position.set(0,.586,.04);
    for(const s of sides){
      puff(base,tip,s*.3,.203,-.073,.173,.207,.169,-s*.35);
      puff(base,coat,s*.293,.082,.06,.21,.073,.137);
      puff(base,coat,s*.171,.229,.159,.079,.209,.086);
      for(let k=-1;k<=1;k++)puff(base,coat,s*.174+k*.052,.059,.258,.042,.041,.072,0,0,k*.242);
      puff(head,coat,s*.215,.205,.042,.171,.201,.168);
      puff(head,snow,s*.215,.204,.124,.134,.149,.119);
      puff(head,rose,s*.269,-.028,.243,.073,.039,.036,0,0,s*.579);
    }
    puff(base,coat,0,.273,-.078,.291,.266,.26);
    puff(base,milk,0,.26,.097,.209,.192,.117);
    puff(head,coat,0,0,0,.419,.266,.309);
    puff(head,milk,0,-.11,.064,.362,.174,.253);
    face(.216,.222,.234,.073,false);smile(-.027,.304,.098);
    base.scale.setScalar(1.091);
  }
  finish();
  const scale=base.scale.x;
  function update(t,dt){
    t+=phase;
    const breathe=.026*sin(3.57*t);
    base.scale.set(scale*(1-.32*breathe),scale*(1+breathe),scale);
    const hop=abs(sin(t*1.51));
    base.position.y=flying?.302+.094*sin(t*3.19):id==='fish'?.089+.082*cos(t*2.63):id==='frog'||id==='bunny'?.119*hop**6:0;
    head.rotation.z=.092*sin(t*2.31);
    head.rotation.x=.073*cos(t*2.67);
    if(id!=='fish')head.rotation.y=.169*sin(t*1.73);
    eyes.scale.y=max(.042,min(1,abs((t+1.51)%3.34-1.68)*13));
    for(const move of motion)move(t);
  }
  function dispose(){
    root.removeFromParent();
    const mats=new Set();
    root.traverse(m=>{if(m.isMesh){m.geometry.dispose();mats.add(m.material)}});
    mats.forEach(m=>m.dispose());
  }
  update(0,0);
  return {root,update,dispose};
}
