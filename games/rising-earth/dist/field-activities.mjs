import * as THREE from './vendor/three.module.js';
import {SIDE_OBJECTS} from './side-stories.mjs';
import {segmentSphereHit} from './physics.mjs';

/** Authored, bounded field equipment. Progress always belongs to progression.mjs. */
export function createFieldActivities(scene,world,state){
  const root=new THREE.Group();root.name='field-activities';scene.add(root);
  const geometries=new Set(),materials=new Map();
  const material=(color,glow=false)=>{const key=color+':'+glow;if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({color,roughness:.72,metalness:.12,emissive:glow?color:0,emissiveIntensity:glow?.42:0}));return materials.get(key);};
  const geometry=(g)=>{geometries.add(g);return g;};
  const box=geometry(new THREE.BoxGeometry(1,1,1)),cylinder=geometry(new THREE.CylinderGeometry(1,1,1,12)),sphere=geometry(new THREE.SphereGeometry(1,12,8)),torus=geometry(new THREE.TorusGeometry(1,.06,6,28));
  function mesh(parent,g,color,x,y,z,sx=1,sy=sx,sz=sx,glow=false){const m=new THREE.Mesh(g,material(color,glow));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
  const objects=SIDE_OBJECTS.filter(o=>o.world===world.id).map(def=>{
    const group=new THREE.Group();group.name='field:'+def.id;group.position.set(def.x,world.getHeight(def.x,def.z),def.z);root.add(group);
    const accent=def.kind==='precision'?0xf3b84f:def.kind==='checkpoint'?0xeaa55d:0x64dbd0;
    const marker=mesh(group,torus,accent,0,.055,0,def.kind==='checkpoint'?1.25:.7,def.kind==='checkpoint'?1.25:.7,1,true);marker.rotation.x=-Math.PI/2;
    let spinner=null;
    if(def.kind==='component'||def.kind==='supply'){
      mesh(group,box,0xe2e5d6,0,.31,0,.82,.55,.58);mesh(group,box,0x405c62,0,.6,0,.84,.08,.6);
      for(const x of [-.30,.30])mesh(group,box,accent,x,.32,.302,.065,.39,.025);
      mesh(group,box,0x293e47,0,.67,0,.32,.1,.16);
      if(def.kind==='supply'){mesh(group,box,0x68a585,0,.33,.315,.27,.07,.025);mesh(group,box,0x68a585,0,.33,.32,.07,.27,.025);}
      else{spinner=mesh(group,torus,0xd5ae6b,0,.93,0,.19,.19,.19);spinner.rotation.x=.5;}
    }else if(def.kind==='scan'){
      for(let i=0;i<3;i++){const a=i/3*Math.PI*2,m=mesh(group,cylinder,0x687b7a,Math.sin(a)*.22,.36,Math.cos(a)*.22,.035,.7,.035);m.rotation.z=Math.cos(a)*.35;m.rotation.x=Math.sin(a)*.35;}
      mesh(group,cylinder,0xc8d6c8,0,.73,0,.22,.17,.22);mesh(group,box,0x263e45,0,.86,.04,.40,.16,.30);
      mesh(group,box,accent,0,.90,.195,.29,.08,.014,true);
      spinner=mesh(group,torus,accent,0,1.15,0,.23,.23,.23,true);spinner.rotation.x=-Math.PI/2;
    }else if(def.kind==='precision'){
      mesh(group,cylinder,0x897452,0,.74,0,.07,1.48,.07);
      for(const x of [-.35,.35])mesh(group,box,0x77694f,x,.05,0,.15,.1,.8);
      spinner=new THREE.Group();spinner.position.y=1.65;group.add(spinner);
      const disc=mesh(spinner,cylinder,0xcbbf94,0,0,0,.67,.10,.67);disc.rotation.x=Math.PI/2;
      const rim=mesh(spinner,torus,0xc46e4e,0,0,.065,.56,.56,.56);rim.userData.targetRing=true;
      mesh(spinner,sphere,accent,0,0,.095,.13,.13,.035,true);
    }else if(def.kind==='checkpoint'){
      for(const x of [-1.15,1.15]){mesh(group,cylinder,0x947052,x,.73,0,.065,1.46,.065);const banner=mesh(group,box,0xe7b86e,x+.23,1.24,0,.47,.42,.035);banner.rotation.y=.08;mesh(group,box,0x405d5c,x+.23,1.24,.025,.06,.25,.02);}
    }
    return{...def,group,marker,spinner,pos:group.position,center:group.position.clone().add(new THREE.Vector3(0,def.kind==='precision'?1.65:.8,0)),done:false,flash:0};
  });
  function sync(s){
    const progress=s.sideStories||{};
    for(const o of objects){
      const list=o.kind==='scan'?progress.scanned:o.kind==='precision'?progress.precision:o.kind==='checkpoint'?progress.checkpoints:progress.collected;
      o.done=Array.isArray(list)&&list.includes(o.id);
      o.group.visible=!(o.done&&['component','supply'].includes(o.kind));
      o.marker.visible=!o.done;
    }
  }
  sync(state);
  return{
    root,objects,sync,
    update(dt,time,viewer){for(const o of objects){o.group.visible=!(o.done&&['component','supply'].includes(o.kind))&&(!viewer||Math.hypot(viewer.x-o.x,viewer.z-o.z)<75);if(!o.group.visible)continue;o.flash=Math.max(0,o.flash-dt);if(o.spinner&&o.kind==='component')o.spinner.rotation.y=time*.8;if(o.spinner&&o.kind==='scan')o.spinner.rotation.y=time*.7;if(o.spinner&&o.kind==='precision')o.spinner.rotation.y=o.flash>0?Math.sin(o.flash*18)*o.flash*.35:0;o.marker.scale.setScalar((o.kind==='checkpoint'?1.25:.7)*(1+Math.sin(time*2+o.x)*.035));}},
    contacts(a,b,shot){
      if(shot.enemy)return[];
      return objects.filter(o=>o.kind==='precision'&&!shot.hitEquipment?.has(o.id)).map(o=>({kind:'equipment',object:o,t:segmentSphereHit(a,b,o.center,shot.kind==='disc'?.95:.65)})).filter(hit=>hit.t<1);
    },
    hit(object){object.flash=.6;},
    dispose(){root.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials.values())m.dispose();},
  };
}
