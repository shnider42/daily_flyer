// Riftburn spacecraft. All of the plates of a hull share one draw call.
// The lights, thrust cones, and camera-facing lens glow each take one more.
import * as T from './vendor/three.module.js';

const library = new Map();
const both = [-1,1], tau=Math.PI*2;
const black=0x121724, steel=0x64758c, dark=0x334154, white=0xe5e9e6, silver=0xb2beca,
  verm=0xfa3c19, ox=0xa81a16, acid=0x70fbff, ice=0xdeffff, pink=0xff1748,
  plum=0x42314e, violet=0x746188, night=0x211b2d, blood=0x981434;
let seed=725;
function rand(){seed=seed*16807%2147483647; return seed/2147483647}

function skin(){
  const data=new Uint8Array(128*128*4);
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const k=(x+y*128)*4;
    let l=225+30*rand();
    if((y%64===0||((x+32*(y>>6))%64)===0)) l*=.59;
    if((x%32===4&&y%8===2)||(x%32===5&&y%8===2)) l*=.58;
    if(y%64===1||x%64===1) l=255;
    if(rand()<.01)l*=.52;
    data.set([l,l,l,255],k);
  }
  const m=new T.DataTexture(data,128,128);
  m.wrapS=m.wrapT=T.RepeatWrapping;
  m.minFilter=T.LinearMipmapLinearFilter;
  m.magFilter=T.NearestFilter;
  m.generateMipmaps=m.needsUpdate=true;
  return m;
}
const plates=new T.MeshPhongMaterial({vertexColors:true, map:skin(), specular:0x474248,shininess:22,side:T.DoubleSide});
const light=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
const burn=new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide,transparent:true,depthWrite:false,
  blending:T.AdditiveBlending,opacity:.83,forceSinglePass:true});
const glow=new T.ShaderMaterial({
  transparent:true, depthWrite:false, blending:T.AdditiveBlending, fog:true,
  uniforms:T.UniformsUtils.clone(T.UniformsLib.fog),
  vertexShader:`
    attribute vec3 tint;
    attribute float size;
    varying vec3 lightTint;
    varying vec2 disc;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    #include <fog_pars_vertex>
    void main(){
      disc=uv;
      lightTint=tint;
      vec4 mvPosition=modelViewMatrix*vec4(position,1.);
      mvPosition.xy+=disc*size*length(modelMatrix[0].xyz);
      gl_Position=projectionMatrix*mvPosition;
      #include <logdepthbuf_vertex>
      #include <fog_vertex>
    }`,
  fragmentShader:`
    varying vec3 lightTint;
    varying vec2 disc;
    #include <logdepthbuf_pars_fragment>
    #include <fog_pars_fragment>
    void main(){
      #include <logdepthbuf_fragment>
      float r=dot(disc,disc);
      float v=max(0.,1.-r);
      float a=v*v*.27+exp(-8.0*r)*.6+exp(-45.0*r)*.46;
      #ifdef USE_FOG
        #ifdef FOG_EXP2
          a*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
        #else
          a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
        #endif
      #endif
      gl_FragColor=vec4(lightTint,a);
      #include <colorspace_fragment>
    }`
});

function build(kind){
  const out=new T.Group();
  out.name=kind;
  const hero=kind==='player', jumbo=kind==='boss';
  const unit=jumbo?4.8:kind==='heavy'?1.7:1;
  const buckets=[0,1,2,3].map(()=>({pos:[],rgb:[],uv:[],size:[]}));
  let layer=0, plumeLength=1;
  const rgba=new T.Color();
  function tri(a,b,c,col){
    const {pos,rgb,uv}=buckets[layer];
    pos.push(...a,...b,...c);
    rgba.set(col);
    if(layer===0)rgba.multiplyScalar(.92+.16*rand());
    for(const p of [a,b,c]){
      rgb.push(rgba.r,rgba.g,rgba.b);
      if(layer===2)rgb.push(.72*Math.max(0,1-p[2]/plumeLength));
      uv.push((p[0]+.37*p[1])/(2.5*unit),(p[2]-.77*p[1])/(2.5*unit));
    }
  }
  function quad(a,b,c,d,col){
    tri(a,b,c,col); tri(c,d,a,col);
  }
  function halo(x,y,z,r,color){
    const {pos,rgb,uv,size}=buckets[3];
    rgba.set(color);
    for(const p of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      pos.push(x,y,z); rgb.push(rgba.r,rgba.g,rgba.b); uv.push(...p);
      size.push(r);
    }
  }
  // Each cross-section is [z, half width, half height, rise, material to next ring].
  function body(x,y,sections,n=8,phase=.5){
    let prev,mat,tip;
    for(const [z,w,h,lift,col] of sections){
      const row=[];
      for(let i=0;i<n;i++){
        const a=(i+phase)*tau/n;
        row.push([x+w*Math.sin(a),y+lift+h*Math.cos(a),z]);
      }
      if(prev){
        for(let i=0;i<n;i++){
          const j=(i+1)%n;
          const c=Array.isArray(mat)?mat[i%mat.length]:mat;
          if(!tip)tri(prev[i],prev[j],row[j],c);
          if(w||h)tri(row[j],row[i],prev[i],c);
        }
      }
      prev=row; mat=col; tip=!w&&!h;
    }
  }
  function box(x,y,z,w,h,d,col){
    const left=x-w/2, right=x+w/2, top=y+h/2, front=z-d/2, back=z+d/2;
    plate(1,[[left,front,top],[right,front,top],[right,back,top],[left,back,top]],h,col,col);
  }
  // Convex armor plate in plan view. The upper edge may be canted.
  function plate(s,points,h,top,edge,bottom=edge){
    const a=points.map(([x,z,y])=>[x*s,y,z]), b=a.map(([x,y,z])=>[x,y-h,z]);
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      quad(a[i],a[j],b[j],b[i],edge);
      if(i>=2){
        tri(a[0],a[i-1],a[i],top); tri(b[0],b[i],b[i-1],bottom);
      }
    }
  }
  function blade(s,pts,w,col,edge){
    const a=pts.map(([x,y,z])=>[s*x,y,z]),b=a.map(([x,y,z])=>[x-s*w,y,z]);
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      quad(a[i],a[j],b[j],b[i],edge);
      if(i>=2){
        tri(a[0],a[i-1],a[i],col);tri(b[0],b[i],b[i-1],col);
      }
    }
  }
  function engine(x,y,z,r,human=false){
    const c=human?acid:pink, rim=human?steel:plum, hot=human?ice:0xffc0a2;
    body(x,y,[[z-r*.75,r*1.1,r*1.1,0,black],[z-r*.5,r*1.12,r*1.12,0,[rim,black]],[z,r,r,0,rim],[z,.83*r,.83*r,0,black],[z-.24*r,.71*r,.71*r,0,dark]],12);
    layer=1;
    body(x,y,[[z+.01,.84*r,.84*r,0,c],[z+.01,.67*r,.67*r,0,black],[z-.07*r,.53*r,.53*r,0,hot],[z+.02*r,0,0,0]],12);
    halo(x,y,z+.3*r,r*2.4,c);
    layer=2;
    plumeLength=4.7*r;
    body(x,y,[[0,.67*r,.67*r,0,c],[1.18*r,.47*r,.47*r,0,human?0x0c66c8:0x810013],[plumeLength,0,0,0]],9);
    plumeLength=1.7*r;
    body(x,y,[[0,.42*r,.42*r,0,hot],[plumeLength,0,0,0]],8);
    layer=0;
    out.userData.exhaust=z;
  }
  function iris(x,y,z,r,s){
    const n=jumbo?18:10;
    body(x,y,[[z-s*r*.49,r*1.32,r*1.32,0,[plum,night]],[z,r*1.19,r*1.19,0,violet],[z+s*r*.07,1.06*r,1.06*r,0,black],[z+s*r*.03,r,r,0]],n);
    layer=1;
    body(x,y,[[z+s*r*.03,r,r,0,pink],[z+s*r*.04,.87*r,.87*r,0,0x5a0122],[z+s*r*.12,.76*r,.76*r,0,0xff0528],[z+s*r*.38,.43*r,.43*r,0,0xff866b],[z+s*r*.44,.21*r,.21*r,0,0xffead1],[z+s*r*.46,0,0,0]],n);
    halo(x,y,z+s*r*.52,r*2.85,0xff0924);
    layer=0;
  }
  if(hero){
    body(0,0,[[-6.48,0,0,-.22,black],[-5.73,.23,.18,-.16,verm],[-5.55,.26,.2,-.14,silver],
      [-3.15,.65,.49,-.05,[white,steel,dark,steel]],[-1.12,.94,.72,0,[silver,steel,black,dark]],
      [1.52,1.27,.87,.03,[white,dark,steel,black]],[3.15,1.11,.75,.02,steel],[4.36,.75,.45,0,dark],[4.52,0,0,0]]);
    // Center spine, windscreen, rear heat exchange grille.
    body(0,0,[[-3.65,.17,.19,.28,black],[-2.62,.58,.48,.5,black],[-.61,.77,.65,.66,black],[.65,.69,.64,.56,steel],[1.7,.38,.36,.6,verm],[3.54,.3,.14,.58,black],[4.27,.22,.12,.38,0],[4.28,0,0,.38]]);
    const glass=[0xfc9b18,0xae4008,0x652414,0x8e3005,0x71200c,0xb03b03,0xffad2d,0xffcb51];
    body(0,0,[[-3.37,.15,.22,.39,glass],[-1.61,.7,.61,.63,black],[-1.49,.71,.63,.64,glass],[-.48,.74,.69,.71,glass],[.26,.61,.57,.73,black],[.31,.55,.55,.72,black],[.31,0,0,.72]]);
    for(let i=0;i<6;i++) box(0,1-i*.042,1.57+i*.27,.63-i*.018,.106,.13,dark);
    for(const s of both){
      // Main wing spar and articulated trailing edges.
      plate(s,[[.5,-3.05,.14],[4.98,1.42,-.19],[4.98,3.78,-.2],[3.57,3.57,-.06],[.78,2.72,.27]],.34,silver,dark,steel);
      plate(s,[[1.62,.65,.24],[3.67,2.29,.01],[3.54,3.68,-.02],[2.02,4.38,.17]],.31,steel,black,dark);
      plate(s,[[.67,-2.88,.163],[4.87,1.32,-.134],[4.88,1.58,-.148],[1,-1.88,.211]],.075,white,steel);
      plate(s,[[2.38,-1.02,.172],[2.79,-.61,.122],[3.19,3.72,.111],[2.79,3.97,.175]],.121,verm,ox);
      plate(s,[[2.93,-.47,.119],[3.28,-.12,.081],[3.71,3.49,.025],[3.34,3.63,.082]],.134,verm,ox);
      plate(s,[[3.72,2.61,-.04],[4.85,2.94,-.112],[4.82,3.72,-.14],[3.77,3.54,-.017]],.12,dark,black);
      // Orange tipped wing fences, independent forward cannons.
      blade(s,[[4.98,-.47,1.71],[5.07,.18,2.58],[5.22,.67,3.97],[4.98,-.4,3.84]],.13,verm,ox);
      body(s*4.91,-.22,[[.39,.045,.05,0,black],[1.23,.115,.14,0,steel],[2.25,.18,.18,0,dark],[3.85,.13,.13,0,black],[3.85,0,0,0]],6);
      body(s*2.83,-.26,[[-2.52,.119,.115,0,black],[-2.26,.135,.136,0,steel],[-1.78,.148,.147,0,dark],[-1.46,.225,.225,0,black],[-1.18,.24,.24,0,[silver,dark]],[-.05,.25,.26,0,black],[1,.22,.25,0,steel],[2.75,.14,.11,0,black],[2.77,0,0,0]],7);
      // Engine casing with recessed intake, individual segmented heat shields.
      const e=s*1.4;
      body(e,.08,[[-1.88,0,0,.03,black],[-1.89,.56,.54,.02,steel],[-2,.63,.63,.04,white],[-1.75,.71,.67,.04,steel],
        [-1.31,.77,.7,.03,silver],[.63,.88,.84,.06,[silver,steel,dark,steel]],[1,.92,.91,.07,silver],[1.54,.94,.92,.06,steel],[1.66,.95,.91,.06,silver],
        [3.42,.92,.89,.03,black],[3.62,.93,.88,.03,[steel,dark]],[4.27,.87,.81,0,verm],[4.46,.86,.79,0,black],[4.87,.79,.76,0,black],[4.87,0,0,0]],10);
      for(let i=0;i<4;i++){
        box(e,.87+.027*i,-.58+i*.23,.47,.065,.128,black);
      }
      for(let i=0;i<12;i++){
        const fan=(a,r)=>[e+Math.cos(a)*r,.11+Math.sin(a)*r,-1.913];
        const a=i*tau/12;
        tri(fan(a,.08),fan(a+.23,.51),fan(a+.48,.51),i%2?steel:dark);
      }
      body(e,.113,[[-2.13,0,0,0,steel],[-1.89,.175,.175,0,black]],9);
      blade(s,[[1.46,.63,1.51],[1.58,1.06,1.91],[1.98,2.07,4.1],[1.98,2.07,4.89],[1.47,.66,4.07]],.156,silver,dark);
      blade(s,[[1.88,1.78,3.42],[2.06,2.25,4.14],[2.06,2.25,5.03],[1.88,1.78,4.77]],.19,verm,ox);
      blade(s,[[1.99,2.1,3.89],[2.08,2.31,4.17],[2.08,2.31,5.04],[1.99,2.1,4.93]],.206,silver,steel);
      blade(s,[[1.55,.1,3.17],[1.99,-1.17,4.48],[1.91,-1,3.16]],.14,dark,black);
      engine(e,.08,5.19,.71,true);
      layer=1;
      body(s*2.83,-.26,[[-2.53,.082,.082,0,0xff5b32],[-2.54,0,0,0]],7);
      halo(s*2.83,-.26,-2.58,.26,verm);
      box(s*4.93,-.216,3.866,.17,.155,.068,s===1?0x57ffb0:0xff1942);
      halo(s*4.93,-.22,3.94,.44,s===1?0x28ff88:0xff0922);
      box(s*3.01,-.116,3.985,.57,.052,.069,0xff7d31);
      box(s*.33,.005,4.41,.45,.09,.11,acid);
      layer=0;
    }
  }
  if(kind==='scout'){
    // Scarab. Its folded outer scythes reach forward below the fuselage.
    body(0,0,[[-2,.86,.84,0,plum],[-1.46,1.46,1.29,0,[plum,night,black,night]],
      [.1,1.58,1.19,0,night],[.66,1.46,1.05,0,blood],[.89,1.41,1,0,plum],[2.2,.81,.66,0,black],[2.25,0,0,0]]);
    iris(0,0,-2.07,.86,-1);
    iris(0,0,2.24,.57,1);
    for(const s of both){
      plate(s,[[1,-.46,.58],[3,-.41,1.25],[5.6,2.04,1],[4.6,2.71,.79],[1.25,1.9,.37]],.73,night,black,plum);
      plate(s,[[1.05,-1.29,.78],[3.43,-.67,1.44],[5.72,1.9,1.19],[4.77,1.45,1.25],[1,.32,.86]],.46,plum,night);
      plate(s,[[3.64,-.65,1.38],[5.36,.05,1.13],[6.47,1.58,.91],[5.55,2.35,1.09]],.92,blood,plum);
      blade(s,[[5.45,1.16,1.59],[6.49,.62,.91],[6.35,-.14,-2.29],[5.16,-1.72,-4.29],[5.48,-.13,-.31],[4.78,.19,1.32]],.61,night,plum);
      blade(s,[[6.37,-.13,-2.36],[5.16,-1.72,-4.29],[5.74,-.7,-1.26]],.61,blood,pink);
      body(s*2.03,.11,[[-2.35,0,0,-.5,plum],[-.43,.84,.91,.08,night],[1.47,.93,.85,.1,plum],[2.32,.73,.72,0,black],[2.32,0,0,0]],6);
      layer=1;
      plate(s,[[1,-.76,.91],[3.24,-.33,1.479],[4.66,.89,1.37],[3.12,-.16,1.47]],.09,pink,pink);
      box(3.83*s,.43,2.51,1.6,.16,.23,pink);
      halo(3.82*s,.46,2.68,1.45,pink);
      box(s*5.76,.03,-1,.22,.21,2.53,pink);
      layer=0;
      engine(2.03*s,.16,2.94,.67);
    }
  }
  if(kind==='heavy'){
    // The armored lance has a split prow and a pair of dorsal spines.
    body(0,0,[[-3.35,1.86,1.7,0,plum],[-2.3,2.38,2.17,0,night],[-1.4,2.62,2.24,0,[plum,night,black,night]],[2.66,2.03,1.9,0,blood],[3.1,1.81,1.66,0,plum],[4,1.58,1.42,0,black],[4,0,0,0]],10);
    iris(0,0,-3.5,1.41,-1);
    iris(0,0,4,1.16,1);
    for(const s of both){
      plate(s,[[1.54,-2.53,.93],[7.46,-1.65,1.38],[9.47,1.73,1.06],[6.15,3.95,.49],[1.39,2.79,.62]],2.06,night,black,plum);
      plate(s,[[3.77,-3,1.67],[7.31,-2.41,1.74],[9.42,1.59,1.19],[6.03,2.67,1.12]],.98,plum,night);
      plate(s,[[5.92,-2.74,1.81],[6.56,-2.62,1.86],[8.96,1.76,1.32],[8.41,1.91,1.3]],.23,blood,plum);
      for(let k=0;k<3;k++){
        const i=k*.48;
        box((7.95-i)*s,0,2.13+i*.61,.37,1.37,.78,dark);
        layer=1;
        box((7.95-i)*s,0,2.56+i*.61,.26,.47,.12,pink);
        layer=0;
      }
      const x=3.69*s;
      body(x,.03,[[-7.71,.55,.51,-.62,blood],[-6.81,.83,.8,-.57,night],[-4.11,1.22,1.13,-.24,plum],[-3.32,1.47,1.42,-.13,night],[-1.81,1.78,1.62,-.04,[plum,night,black,night]],[1.86,1.74,1.59,0,blood],[2.36,1.68,1.54,0,night],[4.23,1.4,1.38,0,black],[4.23,0,0,0]]);
      iris(x,-.59,-7.81,.43,-1);
      blade(s,[[3.31,1.23,-3.39],[3.67,2.54,-2.12],[4.55,4.36,4.01],[4.1,1.18,2.81]],.47,plum,violet);
      blade(s,[[3.33,1.28,-3.4],[3.86,2.82,-1.19],[3.86,2.82,-.72],[3.34,1.3,-2.91]],.55,blood,blood);
      blade(s,[[3,-.52,-.46],[2.34,-3.74,-4.82],[3.11,-1.36,-3.97]],.81,night,blood);
      engine(x,.03,5.41,1.33);
      layer=1;
      box(x,.06,-4.23,.19,.28,4.91,pink);
      box(x,1.34,-2.04,.23,.1,2.49,pink);
      box(2.4*s,1.57,.34,.18,.23,4.68,pink);
      halo(s*7.34,0,3.51,2,pink);
      layer=0;
    }
  }
  if(jumbo){
    // Flying citadel. The reactor runs through the hull, exposing both ends.
    body(0,0,[[-9,8,8,0,night],[-6,11,10.25,0,[plum,night,black]],[-1,11.71,10.64,0,blood],[.22,11.79,10.61,0,night],[5,10.51,9.68,0,plum],[7.9,8.61,8.41,0,black],[8.1,0,0,0]],18);
    for(const f of both){
      iris(0,0,f*(f===-1?10:8.82),6.53,f);
      for(let j=0;j<12;j++){
        const a=j*tau/12, x=Math.cos(a)*8.49, y=Math.sin(a)*8.49;
        body(x,y,[[f*5,1.38,1.38,0,night],[f*8.89,1.16,1.16,0,plum],[f*10.21,.67,.67,0,blood],[f*10.38,0,0,0]],5);
        layer=1;
        box(x,y,f*10.32,.54,.54,.31,pink);
        layer=0;
      }
    }
    for(const s of both){
      plate(s,[[6,-6.11,4],[18,-9.14,4.43],[31.71,1.82,2.51],[25.03,9.85,2.13],[9.31,7.62,3.34]],7.2,night,plum,black);
      plate(s,[[6.34,-3.97,5.7],[17.98,-7.53,6.41],[30.11,1.37,3.36],[25.34,7.18,3.74],[12.21,5.39,5.27]],2.74,plum,black,night);
      for(let i=0;i<4;i++){
        const x=20.53+i*2.34;
        const y=6.49-i*.61;
        plate(s,[[x,-5+i*1.63,y],[x+.84,-4.46+i*1.63,y-.13],[x+2.43,7-i*.75,y-1.56],[x+1.47,7-i*.75,y-1.49]],.84,blood,night);
        layer=1;
        box(x*s,-.38,8.86-i*.43,.83,2.3,1.84,pink);
        layer=0;
      }
      // Long arced foreclaws and plate shields.
      blade(s,[[27,3.86,3],[32.5,-.43,1.04],[31.06,-4.1,-9.68],[25.52,-9.68,-20.64],[26.83,-2.42,-6.41],[24.72,.26,3]],3.57,plum,night);
      blade(s,[[31.09,-4.04,-9.68],[25.55,-9.68,-20.64],[28.11,-5.24,-8.11]],3.21,blood,pink);
      blade(s,[[14.73,-2,-3],[11.71,-13.42,-17.23],[16.86,-7.17,-11.72],[17.26,-2.34,-3]],2.3,night,blood);
      blade(s,[[14.32,3.2,-8.12],[16.34,10.52,-2.83],[20.31,15.26,9.62],[17.13,5.37,5.8]],1.86,night,violet);
      blade(s,[[14.22,4.83,-7.51],[14.34,6.16,-6.31],[18.39,10.92,7.23],[17.95,9.53,6.34]],1.1,blood,plum);
      for(let k=0;k<2;k++){
        const x=(14.36+8.41*k)*s,y=1-k*3.3;
        const r=4.43-k*1.48;
        body(x,y,[[-13+k*6,r*.42,r*.42,0,blood],[-11+k*6,r*.81,r*.81,0,night],[-5,r*1.21,r*1.21,0,plum],[3.62,r*1.41,r*1.41,0,night],[6.42,r*1.34,r*1.34,0,blood],[7.65,r*1.33,r*1.33,0,[plum,night]],[12.04,r,r,0,black],[12.04,0,0,0]],10);
        iris(x,y,-13.36+k*6,r*.41,-1);
        engine(x,y,13.78,r);
        for(let j=0;j<3;j++){
          layer=1;
          box(x+r*.35*(j-1),y+r*1.28,3.31,.67,.63,4.86,pink);
          layer=0;
        }
      }
      halo(21.71*s,-.42,10.7,6,pink);
    }
  }
  for(let i=0;i<4;i++){
    const {pos,rgb,uv,size}=buckets[i];
    const g=new T.BufferGeometry();
    const attr=(name,data,n)=>g.setAttribute(name,new T.Float32BufferAttribute(data,n));
    attr('position',pos,3);attr(i===3?'tint':'color',rgb,i===2?4:3);attr('uv',uv,2);
    if(size.length)attr('size',size,1);
    if(i===0)g.computeVertexNormals();
    const mesh=new T.Mesh(g,[plates,light,burn,glow][i]);
    mesh.name=['Armor','Emitters','Plumes','Glare'][i];
    if(i===2)mesh.position.z=out.userData.exhaust;
    if(i===3)mesh.renderOrder=2;
    out.add(mesh);
  }
  return out;
}

export function craft(kind='player'){
  if(!['player','scout','heavy','boss'].includes(kind))throw new Error('Unknown spacecraft '+kind);
  if(!library.has(kind))library.set(kind,build(kind));
  const ship=library.get(kind).clone();
  thrust(ship,.47,0);
  return ship;
}

export function thrust(model,power,time=0){
  const level=T.MathUtils.clamp(power,0,2);
  const pulse=1+.041*Math.sin(53*time)+.066*Math.sin(92*time);
  const plume=model.children[2];
  plume.scale.z=(.23+.93*level)*pulse;
  plume.visible=level>.008;
}
