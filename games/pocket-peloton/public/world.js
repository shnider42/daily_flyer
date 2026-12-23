import * as T from './three.module.js';
import {createScenery} from './scenery.js';
import {createRiders} from './riders.js';
import {createImpacts} from './impact.js';
import {Compat} from './compat.js';
const {cos,sin,PI,abs}=Math;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const v=(x,y,z)=>new T.Vector3(x,y,z);

// Opaque, vertex-coloured triangle batches. No shadow passes or full-screen post FX.
function batch(parent,fog=true){
  const positions=[],colors=[],cache=new Map();
  function vertex(p,color){
    const c=cache.get(color)||new T.Color(color); cache.set(color,c);
    positions.push(p.x,p.y,p.z); colors.push(c.r,c.g,c.b);
  }
  const tri=(a,b,c,col,col2=col,col3=col)=>{vertex(a,col);vertex(b,col2);vertex(c,col3)};
  function quad(a,b,c,d,col,col2=col){tri(a,b,c,col,col,col2);tri(c,d,a,col2,col2,col)}
  function build(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog}));
    parent.add(mesh);return mesh;
  }
  return {tri,quad,build};
}
function rng(seed){return ()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296}
function horizon(parent,stage){
  const root=new T.Group();
  parent.add(root);
  const sky=new T.Mesh(new T.SphereGeometry(540,40,26),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 ray; void main(){ ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`varying vec3 ray;
    void main(){
      vec3 d=normalize(ray);
      vec3 color=mix(vec3(.87,.939,.94), vec3(.09,.605,.858),smoothstep(-.04,.45,d.y));
      color=mix(color,vec3(.035,.32,.68),smoothstep(.43,.9,d.y));
      float sun=distance(d,normalize(vec3(-.53,.3,-1.)));
      color+=vec3(.7,.42,.15)*(.12/max(sun,.05))*(1.-smoothstep(0.,.65,sun));
      color=mix(color,vec3(1.,.982,.868),1.-smoothstep(.064,.066,sun));
      gl_FragColor=vec4(color,1.);
    }`
  }));
  sky.renderOrder=-10;root.add(sky);
  const rand=rng(stage.seed), B=batch(root,false);
  const mountain=['summit','alpine'].includes(stage.theme);
  const coast=stage.theme==='coast';
  const pt=(a,r,y)=>v(sin(a)*r,y,-cos(a)*r);
  for(let k=0;k<3;k++){
    const R=385-65*k,n=90;
    let first,last;
    for(let i=0;i<=n;i++){
      const a=i/n*2*PI;
      let h=(mountain?148:coast?63:45)*(1-.28*k)*(.58+.26*sin(7*a+k)+.14*sin(a*15+4)+rand()*.26);
      if(coast)h*=clamp(1+1.5*sin(a),.055,1);
      const p=i===n?first:pt(a,R,h);
      if(i===0)first=p;
      if(i){
        const floor=pt(a-.04,R-25,-68);
        const base=[0xe4eff0,0xc1e0e9,0xa5cfdc][k];
        const shade=[0xa6cadc,0x88b2c6,0x6595a8][k];
        const sunny=[0xd2e0e4,0xabced0,0x8ebcbe][k];
        B.tri(last,p,floor,shade,shade,p.y>last.y?sunny:base);
        B.tri(last,pt(a-PI*2/n,R,-68),floor,shade,base,base);
        B.tri(p,pt(a,R,-68),floor,shade,base,base);
        B.tri(pt(a-PI*2/n,R,-68),pt(a,R,-68),floor,base);
        if(mountain&&k<2&&p.y>66){
          const q=p.clone().lerp(last,.68),f=p.clone().lerp(floor,.11);
          q.multiplyScalar(.996);f.multiplyScalar(.996);
          B.tri(q,p.clone().multiplyScalar(.996),f,0xf2fbff);
        }
      }
      last=p;
    }
  }
  for(let i=0;i<33;i++){
    const a=2*PI*rand(),y=70+rand()*160,w=24+rand()*73,r=420;
    const x=pt(a,r,y),q=v(cos(a),0,sin(a));
    const point=(s,h)=>x.clone().addScaledVector(q,w*s).add(v(0,w*h,0));
    let prev=point(-1,0);
    for(let j=0;j<10;j++){
      const to=point(-.8+.2*j,(.055+rand()*.19)*sin((j+1)*PI/10));
      B.tri(point(.1,-.015),prev,to,0xe5f4f5,0xfffdf2,0xfffdf2);prev=to;
    }
  }
  B.build();return root;
}

function landscape(parent,stage,road){
  const rand=rng(stage.seed+8),{theme}=stage, coast=theme==='coast', alps=theme==='alpine'||theme==='summit';
  const chunks=[];
  if(coast){
    const b=batch(parent);
    b.quad(v(-2000,0,-3000),v(-2000,0,600),v(900,0,600),v(900,0,-3000),0x139ac1,0x75e8ce);
    for(let s=-80;s<stage.length+240;s+=3){
      const p=road.at(s),x=p.x-20-rand()*210,z=p.z,y=.05+rand()*.18,w=rand()*5;
      b.tri(v(x-w,y,z),v(x+w,y,z-.25),v(x,y,z+.5),rand()<.5?0x9ae9df:0x4fcdd2);
      if(rand()<.065){
        const h=5+rand()*6;
        b.tri(v(x,0,z),v(x,.15,z+h*.39),v(x,h,z),0xfff8de);
        b.tri(v(x-.5,.2,z-.35),v(x-.3,h*.8,z-.35),v(x-.3,.6,z-h*.34),rand()<.4?0xef523d:0xffffff);
        b.quad(v(x,.63,z-3.2),v(x,.63,z+3.2),v(x,0,z+2),v(x,0,z-2),0x193d63);
      }
    }
    b.build();
  }
  for(let from=-120;from<stage.length+190;from+=100){
    const b=batch(parent);
    for(let s=from;s<from+100;s+=2){
      function point(t,l,dy){
        const p=road.at(t,clamp(l,-27,27));
        return v(p.x+(l-clamp(l,-27,27)),p.y+dy,p.z);
      }
      const strip=(l,r,c,h=0,endH=h,other=c)=>b.quad(point(s,l,h),point(s+2,l,h),point(s+2,r,endH),point(s,r,endH),c,other);
      const snow=theme==='summit'&&s>stage.length*.6+sin(s*.13)*6;
      let grass=snow?0xe4eef6:({coast:0xb0c963,vineyard:0x9eba55,alpine:0x8db94e,lavender:0xcebe70,summit:0x95a66d,paris:0xa7bc73})[theme];
      strip(-5.4,5.4,0x626979);
      for(const sign of [-1,1]){
        strip(sign*4.5,sign*5.4,0x626979,.001,.001,0x535b68);
        strip(sign*5.4,sign*6.4,snow?0xc2cedc:theme==='paris'?0xc8c8bb:0xdcc39c);
        strip(sign*5.08,sign*5.21,0xfff6d7,.014);
        strip(sign*6.4,sign*14,grass,0,0,grass+0x030204);
        if(sign===-1&&(coast||alps)){
          strip(-14,-24,coast?0xcaa978:0x84935f,0,-21,coast?0xa39379:0x637f76);
          if(alps)strip(-24,-215,0x637f76,-21,-67,0x76a4ab);
        }else{
          const slope=t=>alps?10+sin(t*.08)*4:1.3+sin(t*.05)*1.1;
          const col=alps?(snow?0xc6dce6:0x96917e):grass;
          const u=point(s,14*sign,0),w=point(s+2,14*sign,0),m=point(s,28*sign,slope(s)),n=point(s+2,28*sign,slope(s+2));
          b.quad(u,w,n,m,grass,col);
          b.quad(m,n,point(s+2,225*sign,alps?55:10),point(s,225*sign,alps?55:10),col,0x91a886);
        }
      }
      if(s%10===0||s%10===2)strip(-.075,.075,0xf6edd2,.015);
      // Fine aggregate and short streaks provide speed cues on the plain tarmac.
      for(let j=0;j<11;j++){
        const x=rand()*10-5,a=s+rand()*1.8;
        b.tri(point(a,x,.01),point(a+.05,x+.02+rand()*.042,.01),point(a+.04+rand()*.21,x-.01,.01),j%2?0x767b89:0x545c6f);
      }
      if(s===stage.length-2)for(let i=0;i<24;i++)for(let j=0;j<2;j++){
        let left=(i-12)*.45,t=s+1.1+j*.45;
        b.quad(point(t,left,.025),point(t+.45,left,.025),point(t+.45,left+.45,.025),point(t,left+.45,.025),(i+j)%2?0x1c2434:0xffffff);
      }
    }
    chunks.push([from,b.build()]);
  }
  return s=>{for(let [from,mesh] of chunks)mesh.visible=from<s+280&&from+100>s-150};
}

export function makeWorld(canvas,forceCanvas,preferWebGL){
  let gl;
  const opts={alpha:false,antialias:false,powerPreference:'high-performance',stencil:false};
  if(!forceCanvas)try{gl=canvas.getContext('webgl2',opts)||canvas.getContext('webgl',opts)}catch{}
  // Headless browsers and GPU-blocklisted computers may expose WebGL through
  // a CPU renderer. Keep the 3D title, with a faster racing view on these devices.
  const debug=gl?.getExtension('WEBGL_debug_renderer_info');
  const software=debug&&/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
  if(!gl){
    const fallback=new Compat(canvas);
    fallback.backend='Canvas 2D';
    fallback.size=(w,h)=>{canvas.width=w;canvas.height=h};
    return fallback;
  }
  let raceCanvas,light;
  if(software&&!preferWebGL){
    raceCanvas=document.createElement('canvas');
    raceCanvas.id='compat';raceCanvas.hidden=true;
    canvas.after(raceCanvas);
    light=new Compat(raceCanvas);
  }
  const renderer=new T.WebGLRenderer({canvas,context:gl,...opts});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.075,620);
  const sun=new T.DirectionalLight(0xffefd6,2.18);
  sun.position.set(-50,85,-22);scene.add(sun,new T.HemisphereLight(0xf5faff,0xffdec4,1.85));
  const racers=createRiders(scene),impacts=createImpacts(scene);
  let props,ground,dome,land,road,camX=null;
  const target=v(0,0,0),coords=v(0,0,0);
  return {
    backend:light?'Canvas 2D':renderer.capabilities.isWebGL2?'WebGL 2':'WebGL',
    size(w,h){renderer.setSize(w,h,false);if(light){raceCanvas.width=w;raceCanvas.height=h}},
    load(stage,track){
      if(land){
        props.dispose();
        land.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()});
        scene.remove(land);
      }
      light?.load(stage,track);road=track;land=new T.Group();scene.add(land);
      scene.fog=new T.Fog(0xc8e6eb,58,245);
      dome=horizon(land,stage);
      ground=landscape(land,stage,road);
      props=createScenery(scene,road,stage);camX=null;
    },
    render(race,time,view){
      if(light){
        const preview=view==='menu';
        canvas.hidden=!preview;raceCanvas.hidden=preview;
        if(!preview)return light.render(race,time,view);
      }
      const p=race.player,s=p.s,ratio=canvas.clientWidth/canvas.clientHeight,portrait=ratio<.9;
      camera.aspect=ratio;
      camera.clearViewOffset();
      if(view==='menu'){
        const a=road.at(s,p.x),wide=!portrait;
        const angle=.84+.05*sin(time*.32),dist=wide?3.36:4.56;
        coords.set(a.x+sin(angle)*dist,.72+a.y+.08*sin(time*.25),a.z-dist*cos(angle));
        target.set(a.x,a.y+(wide?.78:.64),a.z);
        camera.fov=wide?40:51;
        camera.setViewOffset(ratio*1000,1000,wide?-ratio*190:0,wide?-13:-6,ratio*1000,1000);
        camX=null;
      }else if(view==='crash'&&p.wreck){
        // Rise over the pursuing row and ease in as the rider comes to rest.
        // A loose bicycle can travel much farther than its rider, so cap its pull.
        const {age,body,bike,side,severity}=p.wreck;
        const lift=1-Math.exp(-5*age),settle=clamp((age-1.45)*.72,0,1);
        const ds=bike.s-body.s,dx=bike.x-body.x;
        const spread=Math.min(2.4,.26*abs(ds)+.39*abs(dx));
        const distance=5.5+lift*(1.9+spread)*(1-.77*settle);
        const aimX=p.x+clamp(dx*.24,-1.45,1.45)*lift*(1-.64*settle);
        const aimS=p.s+clamp(ds*.24,-1.6,1.5)*lift*(1-.72*settle);
        const offset=side*lift*(portrait?.78:1.73)*(1+.38*settle);
        const a=road.at(aimS,aimX),c=road.at(aimS-distance,clamp(aimX+offset,-5.3,5.3));
        const pulse=severity*Math.exp(-age*6)+body.impulse*Math.exp(-10*(age-body.lastHit));
        // Hold the launch direction through the initial slide. Let the
        // horizon catch up with the course as the rider slows down.
        const drift=clamp(body.turn,-.34,.34)*lift*(1-.84*settle);
        const dxCam=c.x-a.x,dzCam=c.z-a.z;
        coords.set(a.x+cos(drift)*dxCam+sin(drift)*dzCam,
          c.y+3.02+lift*(2.46+.48*spread-1.95*settle)+.05*pulse*sin(age*43),
          a.z+cos(drift)*dzCam-sin(drift)*dxCam);
        target.set(a.x,a.y+.55+body.y*.55,a.z);
        camera.fov=(portrait?65:53)+4*lift;
        camX=p.x;
      }else{
        const rear=view==='rear',low=view==='low',wide=view==='wide';
        const dist=rear?-5.3:low?3.3:wide?9.2:5.5;
        const height=low?1.91:wide?5.15:3.02;
        // Stay clear of the pack even when the road pitches upward.
        camX=camX==null?p.x:camX+(p.x-camX)*.30;
        const cam=road.at(s-dist,camX*.94),aim=road.at(s+(rear?-5.4:low?3.8:wide?6:3),p.x*.83);
        coords.set(cam.x,cam.y+height,cam.z);
        target.set(aim.x,aim.y+(low?.8:wide?.36:.78),aim.z);
        camera.fov=(portrait?69:53)+clamp((p.v-12)*.42,0,6);
        if(portrait)camera.setViewOffset(ratio*1000,1000,0,64,ratio*1000,1000);
      }
      camera.position.copy(coords);camera.lookAt(target);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      impacts(race,road,camera,view,canvas.clientHeight);
      dome.position.copy(coords);ground(s);props.update(s,time);
      // Riders between the chase camera and our bib may otherwise hide the bike.
      const visible=view==='menu'||view==='crash'?race.riders:race.riders.filter(r=>{
        const behind=(p.s-r.s)*(view==='rear'?-1:1);
        return !r.id||r.wreck||behind<.75||behind<5&&abs(r.x-p.x)>.7;
      });
      racers.update(visible,road,time,0,camera);
      renderer.render(scene,camera);
    }
  };
}
