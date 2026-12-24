// Pocket Golf • All distances are in yards. d increases down the hole, towards -Z.
import * as T from 'three';

const tau = Math.PI * 2, sin = Math.sin, cos = Math.cos, clamp = T.MathUtils.clamp;
function seedRand(seed) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
}
function canvas(w,h) {
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  return c.getContext('2d');
}
function add(parent,obj){ parent.add(obj); return obj; }
function attr(array,size){ return new T.Float32BufferAttribute(array,size); }

// Repeating grain at four different scales supplies both the sky and the world.
function grainMap(){
  const rng=seedRand(290), data=new Uint8Array(256*256*4);
  for(let i=0;i<data.length;i++) data[i]=rng()*256;
  const t=new T.DataTexture(data,256,256,T.RGBAFormat);
  t.minFilter=T.LinearMipmapLinearFilter; t.magFilter=T.LinearFilter;
  t.wrapS=t.wrapT=T.RepeatWrapping; t.generateMipmaps=true; t.needsUpdate=true;
  return t;
}
function sky(world,grain,time,alpine) {
  const m=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false, uniforms:{grain,time,blue:{value:alpine?.92:1}},
    vertexShader:`varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
    }`,
    fragmentShader:`uniform sampler2D grain; uniform float time,blue; varying vec3 ray;
    float clouds(vec2 uv){
      return .51*texture2D(grain,uv).r+.28*texture2D(grain,uv*2.22).b+
        .14*texture2D(grain,uv*4.41).g+.07*texture2D(grain,uv*9.02).a;
    }
    void main(){
      vec3 r=normalize(ray);
      vec3 col=mix(vec3(.92,.96,.97),vec3(.26,.63,.91),smoothstep(-.075,.36,r.y));
      col=mix(col,vec3(.08,.32,.68),smoothstep(.19,.99,r.y))*blue;
      float sun=max(dot(normalize(vec3(-.7,.98,.44)),r),0.);
      col+=vec3(.24,.18,.1)*pow(sun,4.);
      vec2 p=(r.xz/(.16+max(0.,r.y)))*.017;
      p.x+=time*.00009;
      float f=clouds(p);
      vec3 puff=mix(vec3(.77,.85,.92),vec3(1.,.995,.98),smoothstep(.44,.67,f+r.y*.25));
      col=mix(col,puff,smoothstep(.45,.62,f)*smoothstep(.005,.12,r.y)*.93);
      col+=vec3(.9,.83,.55)*(pow(sun,50.)*.4+smoothstep(.9996,.9999,sun));
      gl_FragColor=vec4(col,1.);
    }`
  });
  const obj=add(world,new T.Mesh(new T.SphereGeometry(1,24,16),m));
  obj.frustumCulled=false; obj.renderOrder=100;
}

// Batches for rigid structures. Every triangle of a clubhouse, gallery, tree
// trunk and tee marker shares a single draw call and one vertex color buffer.
class Geometry {
  positions=[]; colors=[];
  tri(a,b,c,color) {
    this.positions.push(...a,...b,...c);
    const k=color.isColor?color:new T.Color(color);
    for(let i=0;i<3;i++)this.colors.push(k.r,k.g,k.b);
  }
  quad(a,b,c,d,color){this.tri(a,b,c,color);this.tri(a,c,d,color);}
  box(x,y,z,w,h,l,col) {
    const p=(i,j,k)=>[x+i*w*.5,y+j*h*.5,z+k*l*.5];
    for(let s of [-1,1]){
      this.quad(p(s,-1,-1),p(s,1,-1),p(s,1,1),p(s,-1,1),col);
      this.quad(p(-1,s,-1),p(-1,s,1),p(1,s,1),p(1,s,-1),col);
      this.quad(p(-1,-1,s),p(-1,1,s),p(1,1,s),p(1,-1,s),col);
    }
  }
  // Tapered strut for trunks, branches, poles and columns.
  pole(x,y,z,x2,y2,z2,w,w2,color,n=5) {
    const p=(i,k)=>{const a=i*tau/n;
      return k?[x2+cos(a)*w2,y2,z2+sin(a)*w2]:[x+cos(a)*w,y,z+sin(a)*w];};
    for(let i=0;i<n;i++)this.quad(p(i,0),p(i+1,0),p(i+1,1),p(i,1),color);
  }
  display(parent,unlit=false) {
    if(!this.positions.length) return;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',attr(this.positions,3));
    geo.setAttribute('color',attr(this.colors,3));
    if(!unlit)geo.computeVertexNormals();
    const Material=unlit?T.MeshBasicMaterial:T.MeshLambertMaterial;
    return add(parent,new T.Mesh(geo,new Material({vertexColors:true,side:T.DoubleSide,fog:!unlit})));
  }
}

function skyline(world,hole,rng){
  const g=new Geometry(), {pin,style,ocean}=hole;
  const openWater=ocean&&hole.lie(pin.x,pin.d+62)==='water';
  const alpine=style==='alpine',low=['links','heath','coast','tropical'].includes(style);
  for(let j=0;j<3;j++){
    const r=[910,720,565][j],n=316, base=[.138,.091,.052][j]*(alpine?2.62:low?.51:1);
    const palette=style==='desert'?['#c7b0a6','#b09c93','#a38f82']:['#bfd5e4','#98bbd0','#75a1b3'];
    const points=[];
    for(let i=0;i<n;i++){
      const a=i*tau/n;
      let y=r*base*(1+.26*sin(9*a+3*j)+.16*cos(16*a+2*j)+.08*sin(31*a+j)+(alpine?.17:.031)*rng());
      if(ocean){
        const tide=Math.max(sin(a)*ocean.side,openWater?-cos(a):0);
        const fade=clamp(1.4-4*tide,0,1);
        y=fade*y+(1-fade)*(ocean.y-3);
      }
      points.push([r*sin(a),y,-pin.d*.5+r*cos(a)]);
    }
    for(let i=0;i<n;i++){
      const a=points[i],b=points[(i+1)%n], c=[a[0]*.9,-60,-pin.d*.5+(a[2]+pin.d*.5)*.9];
      const d=[b[0]*.9,-60,-pin.d*.5+(b[2]+pin.d*.5)*.9];
      const baseColor=new T.Color(palette[j]).multiplyScalar(.982+rng()*.021);
      g.quad(a,b,d,c,baseColor);
      if(alpine && j===0 && a[1]+b[1]>base*r*1.6){
        const lower=(p,q,s)=>p.map((v,k)=>v+(q[k]-v)*s);
        g.tri(a,b,lower(a,c,.05+.35*rng()),0xe2f1fc);
      }
    }
  }
  const mesh=g.display(world,true);
  const position=mesh.geometry.attributes.position,color=mesh.geometry.attributes.color;
  const haze=new T.Color(0xdaedf5), tint=new T.Color();
  for(let i=0;i<position.count;i++){
    const f=clamp(.6-position.getY(i)*.004,0,.8);
    tint.fromBufferAttribute(color,i).lerp(haze,f);
    color.setXYZ(i,tint.r,tint.g,tint.b);
  }
  color.needsUpdate=true;
}

// The lie texture uses independent masks, keeping narrow bunker lips crisp
// without tessellating every fairway stripe or baking an entire color map.
function paintLand(hole,b){
  const {left,right,near,far}=b;
  const w=Math.ceil((right-left)*2),h=Math.ceil((far-near)*2);
  const data=new Uint8Array(w*h*4);
  for(let j=0;j<h;j++){
    const d=near+(j+.5)*(far-near)/h, cx=hole.center(d);
    for(let i=0;i<w;i++){
      const x=left+(i+.5)*(right-left)/w, k=(j*w+i)*4;
      if(Math.abs(x-cx)>79&&!hole.ocean)continue;
      switch(hole.lie(x,d)){
        case 'tee': data[k]=255; data[k+1]=108;break;
        case 'fairway': data[k]=255;break;
        case 'fringe': data[k]=144;data[k+1]=60;break;
        case 'green': data[k+1]=255;break;
        case 'sand': data[k+2]=255;break;
        case 'water': data[k+3]=255;break;
      }
    }
  }
  // Only boundary texels need supersampling. A fractional coverage mask
  // keeps curves smooth in overhead views without a large texture or mip chain.
  const pixels=new Uint32Array(data.buffer), coverage=data.slice();
  for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
    const k=j*w+i, v=pixels[k];
    if(v===pixels[k+1]&&v===pixels[k-1]&&v===pixels[k-w]&&v===pixels[k+w])continue;
    let fair=0,green=0,sand=0,water=0;
    for(let u=-1;u<=1;u++)for(let m=-1;m<=1;m++){
      const x=left+(i+.5+.4*u)*(right-left)/w;
      const d=near+(j+.5+.4*m)*(far-near)/h;
      switch(hole.lie(x,d)){
        case 'tee': fair+=255;green+=108;break;
        case 'fairway': fair+=255;break;
        case 'green': green+=255;break;
        case 'fringe': fair+=144;green+=60;break;
        case 'sand': sand+=255;break;
        case 'water': water+=255;break;
      }
    }
    coverage.set([fair/9,green/9,sand/9,water/9],4*k);
  }
  const texture=new T.DataTexture(coverage,w,h);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return {value:texture};
}
function landscape(world,hole,b,grain,time,shadowMap) {
  const {left,right,near,far}=b;
  // Curve the dense center strip down each dogleg. Beyond the rough,
  // spacing grows progressively coarser toward the horizon.
  const side=[],ds=[],pos=[],idx=[];
  for(let x=0;x<590;) {
    side.push(x);
    x+=x<28?1.18:x<46?1.56:x<77?2.65:x<110?7:32;
  }
  const xs=side.slice(1).reverse().map(x=>-x).concat(side);
  for(let d=near-480;d<near;d+=32)ds.push(d);
  for(let d=near;d<far;) {
    ds.push(d);d+=Math.abs(d)<10||Math.abs(d-hole.pin.d)<23?.74:1.52;
  }
  for(let d=far;d<=far+480;d+=32)ds.push(d);
  for(let j=0;j<ds.length;j++){
    const d=ds[j],center=hole.center(d);
    for(let i=0;i<xs.length;i++){
      const x=xs[i]+center,n=pos.length/3;
      const rim=Math.max(0,left-x,x-right,near-d,d-far);
      const X=clamp(x,left,right),D=clamp(d,near,far);
      let y=hole.height(X,D);
      if(rim>0 && !(hole.ocean&&hole.lie(X,D)==='water')) {
        y+=Math.min(1,rim/30)*(sin(x*.096+d*.03)*3+cos(d*.056)*2+Math.min(8,rim*.09));
      }
      pos.push(x,y,-d);
      if(i&&j){const a=n-xs.length;idx.push(a-1,a,n-1,n-1,a,n);}
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',attr(pos,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const palette={
    links:[.62,.64,.29],heath:[.54,.63,.28], coast:[.44,.61,.26], desert:[.84,.69,.47],
    tropical:[.22,.58,.25],azalea:[.24,.51,.19],alpine:[.28,.54,.27]
  };
  const tex=new T.CanvasTexture(shadowMap.canvas);tex.flipY=false;
  const material=new T.ShaderMaterial({
    uniforms:{
      time,grain,terrain:paintLand(hole,b),shadows:{value:tex},
      extent:{value:[left,near,right-left,far-near]},
      roughColor:{value:palette[hole.style]||[.29,.56,.215]},
      ocean:{value:hole.ocean?.side||0},range:{value:hole.ci===-1?1:0},
    },
    vertexShader:`varying vec3 P,N;
    void main(){
      P=position;N=normal;
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
    fragmentShader:`varying vec3 P,N;
      uniform sampler2D terrain,grain,shadows;
      uniform vec4 extent; uniform vec3 roughColor;
      uniform float time,ocean,range;
      void main(){
        float dist=distance(P,cameraPosition);
        vec2 p=vec2(P.x,-P.z),uv=(p-extent.xy)/extent.zw;
        vec4 s=texture2D(terrain,uv);
        float shade=texture2D(shadows,uv).r;
        float edge=max(abs(uv.x-.5),abs(uv.y-.5));
        if(edge>.50){
          s=vec4(0.,0.,0.,ocean==0.?0.:s.a);
          shade=1.;
        }
        vec3 a=texture2D(grain,p*.00072).rgb-.5;
        vec3 b=texture2D(grain,p*.007).rgb-.5;
        vec3 c=texture2D(grain,p*.063).rgb-.5;
        vec3 e=texture2D(grain,p*.17).rgb-.5;
        vec3 norm=normalize(N);
        float light=dot(norm,normalize(vec3(-.74,1.,.47)))-.75;
        float cut=smoothstep(.40,.60,s.r);
        float green=smoothstep(.53,.68,s.g);
        float tee=cut*smoothstep(.25,.39,s.g);
        float mown=max(cut,green);
        float band=.46*tanh(3.*sin(.48*p.y+.42*p.x))+.27*tanh(3.*sin(.46*p.y-.50*p.x));
        float check=.45*tanh(3.*sin(1.95*p.x))+.45*tanh(3.*sin(1.95*p.y));
        float detail=dot(e,vec3(.14,.09,.055))+dot(c,vec3(.1,.047,.022));
        vec3 col=roughColor*(1.+a.x*.24+b.r*.18+c.r*.11+detail);
        vec3 fair=vec3(.422,.697,.305)*(1.+band*.095);
        fair=mix(fair,vec3(.435,.683,.283)*(1.+check*.055),tee);
        col=mix(col,fair,cut);
        col=mix(col,vec3(.571,.775,.365)*(1.+check*.026),green);
        col*=1.+mown*(detail*.62+a.y*.058+b.r*.056);
        // Two cuts of collar at the fairway and green boundaries.
        col*=1.-.054*smoothstep(.15,.4,s.r)*(1.-smoothstep(.46,.73,s.r));
        col*=1.-.05*smoothstep(.14,.43,s.g)*(1.-smoothstep(.47,.68,s.g))*(1.-tee);
        float sand=smoothstep(.45,.58,s.b);
        vec3 bunker=vec3(.975,.895,.713)*(1.+detail*.57+b.b*.075);
        col=mix(col,bunker,sand);
        col*=1.-.29*smoothstep(.1,.41,s.b)*(1.-smoothstep(.40,.9,s.b));
        if(ocean!=0.)col=mix(col,vec3(.55,.466,.347)*(1.+detail+.21*b.z),smoothstep(.16,.56,1.-norm.y));
        col*=1.+light*(.58+sand*.41);
        if(s.a>.04){
          vec2 st=p*vec2(.0018,.024);
          float wave=texture2D(grain,st+vec2(time*.0006,time*.002)).b+
                       texture2D(grain,st*1.7-vec2(0.,time*.002)).r-1.;
          float grazing=abs(normalize(cameraPosition-P).y);
          vec3 water=mix(vec3(.29,.615,.76),vec3(.055,.438,.524),smoothstep(.01,.46,grazing));
          water+=wave*.115+smoothstep(.66,.79,wave)*.42+vec3(.05,.068,.056)*a.x;
          water*=.56+.44*smoothstep(.37,.94,s.a);
          if(ocean!=0.)water+=.35*smoothstep(.0,.7,s.a)*(1.-smoothstep(.65,.97,s.a));
          col=mix(col,water,smoothstep(.36,.59,s.a));
        }
        if(range>.5 && p.y>30. && p.y<370.){
          float r=length(vec2(p.x,mod(p.y+25.,50.)-25.));
          col=mix(col,vec3(.97,.94,.76),1.-smoothstep(.11,.34,min(abs(r-5.),abs(r-10.))));
          col=mix(col,vec3(.94,.32,.18),1.-smoothstep(1.55,1.77,r));
        }
        col*=mix(vec3(.64,.72,.81),vec3(1.),shade);
        col=mix(col,vec3(.75,.862,.933),1.-exp(-.00000445*dist*dist));
        gl_FragColor=vec4(col,1.);
      }`
  });
  add(world,new T.Mesh(geo,material));
  // Match address, foot placement and ball shadows to the actual rendered
  // triangle, including shots from the steeper edges of bunkers and creeks.
  const positions=geo.attributes.position, stride=xs.length;
  function interval(A,value){
    let i=0,j=A.length-1;
    while(j-i>1){
      const m=(i+j)>>1;
      if(A[m]<=value)i=m;
      else j=m;
    }
    return i;
  }
  return function surface(x,d){
    if(d<ds[0]||d>ds[ds.length-1])return hole.height(x,d);
    const j=interval(ds,d), v=(d-ds[j])/(ds[j+1]-ds[j]);
    const c0=hole.center(ds[j]),c1=hole.center(ds[j+1]);
    const local=x-c0-v*(c1-c0);
    if(Math.abs(local)>xs[stride-1])return hole.height(x,d);
    const i=interval(xs,local),u=(local-xs[i])/(xs[i+1]-xs[i]);
    const k=j*stride+i;
    const y1=positions.getY(k+1),y2=positions.getY(k+stride);
    return u+v<=1?positions.getY(k)*(1-u-v)+y1*u+y2*v:
      positions.getY(k+stride+1)*(u+v-1)+y1*(1-v)+y2*(1-u);
  };
}

// Procedural leaf clusters with a sunlit northwest edge. Each billboard is one
// tuft in a three-dimensional crown, not a silhouette of an entire tree.
let atlas;
function foliageAtlas(){
  if(atlas)return atlas;
  const c=canvas(1024,1024),rng=seedRand(19);
  const dab=(x,y,r,color)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
  };
  const gray=b=>'rgb('+b+','+b+','+b+')';
  for(let tile=0;tile<4;tile++){
    c.save(); c.translate(512*(tile%2),512*Math.floor(tile/2));
    c.beginPath(); c.rect(0,0,512,512); c.clip();
    if(tile===3){
      for(let i=0;i<365;i++){
        const x=42+rng()*428,y=57+Math.abs(256-x)*.95+rng()*213;
        const base=256+(x-256)*.56, r=2+rng()*7;
        c.fillStyle=gray(142+rng()*113|0);c.beginPath();
        c.moveTo(base-r,510);c.quadraticCurveTo(x*.86+base*.14-9,y+70,x-33,y);
        c.quadraticCurveTo(x*.86+base*.14,y+70,base+r,510);c.fill();
      }
      c.restore();continue;
    }
    const many=tile===1?260:170;
    for(let i=0;i<many;i++){
      let x,y,r,b;
      if(tile===1){
        const k=(i%40)/40;
        y=40+425*k; x=256+(rng()-.5)*400*k; r=7+rng()*25+22*k;
        b=146+54*cos(k*6.4*tau)+55*(.6-x/512)+35*rng();
      } else {
        const a=tau*rng(),d=Math.sqrt(rng())*174;
        x=256+cos(a)*d;y=256+sin(a)*d;
        r=22+rng()*45;
        b=193-(x+y-512)*.236+rng()*56-27;
      }
      dab(x,y,r*.82,gray(b*.81|0));
      for(let k=0;k<56;k++){
        const a=tau*rng(),s=Math.sqrt(rng())*r;
        dab(x+cos(a)*s,y+sin(a)*s,(.035+rng()*.16)*r,gray(b+46*rng()-24-28*sin(a)|0));
      }
    }
    c.restore();
  }
  atlas=c.canvas;
  return atlas;
}
class Foliage {
  pos=[]; dims=[]; colors=[]; uvs=[]; idx=[];
  tuft(x,y,d,w,h,color,tile=0,lum=1) {
    const size=this.pos.length/3;
    this.idx.push(size,size+1,size+2,size+1,size+3,size+2);
    for(let i=0;i<4;i++){
      const u=i%2, v=i>>1;
      this.pos.push(x,y,-d); this.dims.push((u-.5)*w,(v-.5)*h);
      this.uvs.push((tile%2+.005+.99*u)*.5,((tile>>1)+.995-.99*v)*.5);
      this.colors.push((color>>16)/255*lum,((color>>8)&255)/255*lum,(color&255)/255*lum);
    }
  }
  show(world){
    if(!this.idx.length)return;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',attr(this.pos,3));
    geo.setAttribute('color',attr(this.colors,3));
    geo.setAttribute('dims',attr(this.dims,2));
    geo.setAttribute('uv',attr(this.uvs,2));
    geo.setIndex(this.idx);
    const map=new T.CanvasTexture(foliageAtlas());map.flipY=false;map.premultiplyAlpha=true;
    const mat=new T.ShaderMaterial({
      uniforms:{leaves:{value:map}},
      vertexShader:`attribute vec2 dims;attribute vec3 color;
        varying vec2 U;varying vec3 C;
        void main(){
          U=uv;
          vec4 view=viewMatrix*vec4(position,1.);
          if(view.z> -4.7) {gl_Position=vec4(2.,2.,2.,1.);return;}
          view.xy+=dims;
          C=mix(color,vec3(.75,.862,.933),1.-exp(-.00000445*view.z*view.z));
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`uniform sampler2D leaves;varying vec2 U;varying vec3 C;
        void main(){
          vec4 p=texture2D(leaves,U);
          if(p.a<.45)discard;
          gl_FragColor=vec4(C*(.17+p.r/p.a*.99),1.);
        }`
    });
    add(world,new T.Mesh(geo,mat));
  }
}
function palms(g,x,y,d,h,rng){
  const lean=(rng()-.5)*h*.25;
  g.pole(x,y,-d,x+lean,y+h,-d,h*.021,h*.009,0x99795b,6);
  x+=lean;y+=h;
  for(let i=0;i<13;i++){
    const a=i*2.4, len=h*(.23+rng()*.16), high=rng()*.7+.02;
    const shape=(s,w)=>[x+len*(sin(a)*s+cos(a)*w),y+len*(high*s-.71*s*s),-d+len*(cos(a)*s-sin(a)*w)];
    const shade=i%2?0x4f8c37:0x75a54c;
    for(let k=0;k<4;k++){
      const s=k/4,t=(k+1)/4,w=.092*sin(s*Math.PI),u=.092*sin(t*Math.PI);
      g.quad(shape(s,-w),shape(s,w),shape(t,u),shape(t,-u),shade);
    }
  }
}

function planting(world,hole,g,rng,shadow){
  const {style,pin,bounds}=hole;
  const crowns=new Foliage(),trees=[];
  const shrub=style==='desert'||style==='links'||style==='heath',links=style==='links';
  const sparse=shrub||style==='coast';
  const palette=[0x397235,0x4f862f,0x599030,0x54874c,0x36643c,0x4d7e38,0x618d39];
  const pine=style==='alpine'||style==='forest',palmy=style==='tropical';
  const pick=arr=>arr[rng()*arr.length|0];
  function tree(x,d,H) {
    const y=hole.height(x,d);
    if(Math.abs(x-pin.x)<34&&d>pin.d+23&&d<pin.d+58)return;
    if(!Number.isFinite(y)||['water','sand','green','fairway','fringe'].includes(hole.lie(x,d)))return;
    const slender=(pine?rng()<.89:style==='azalea'?rng()<.47:rng()<.17);
    const palm=palmy && rng()<.8;
    const r=H*(palm?.19:slender?.215:.37);
    trees.push({x,d,r,h:H});
    shadow(x+H*.55,d+H*.35,r*(slender?1.7:1.3),r,slender?.58:.73);
    shadow(x+.22*H,d+.133*H,.297*H,.026*H,.58);
    shadow(x,d,.06*H,.056*H,.69);
    if(palm){palms(g,x,y-.35,d,H,rng);return;}
    const wood=pick([0x645544,0x544637,0x624b34]);
    g.pole(x,y-.6,-d,x,y+H*.73,-d,H*.018,H*.008,wood);
    if(slender){
      const col=pick([0x244e34,0x336443,0x376b30,0x264c36,0x295734]);
      const tall=!pine;
      crowns.tuft(x,y+H*(tall?.72:.585),d,r*2.5,H*(tall?.66:.92),col,1);
      crowns.tuft(x+.22*r,y+H*(tall?.63:.53),d-r*.3,r*1.9,H*(tall?.47:.69),col,1,.88);
      return;
    }
    const col=pick(palette);
    const gy=y+H*.657;
    for(let i=0,n=6;i<n;i++){
      const a=tau*i/n,xx=x+sin(a)*r*.62,dd=d+cos(a)*r*.62;
      const yy=gy+r*.45*(rng()-.5);
      if(!(i%2))g.pole(x,y+H*.34,-d,xx,yy,-dd,H*.012,H*.007,wood,4);
      crowns.tuft(xx,yy,dd,r*1.53,r*1.32,col,0,.87-.1*sin(a)+.11*rng());
    }
    crowns.tuft(x,y+H*.808,d,r*1.82,r*1.64,col,0,1.13);
  }
  // Woodland follows the actual routing, preserving open sight lines through doglegs.
  for(const sign of [-1,1]){
    const depth=sparse?1:3;
    for(let row=0;row<depth;row++){
      for(let d=-13+rng()*9;d<(hole.ci<0?410:pin.d+38);d+=5+rng()*(sparse?22:6)){
        const center=hole.center(clamp(d,0,pin.d));
        const offset=(hole.ci===-1?74:28)+row*14+rng()*11+sin(d/32)*4;
        const x=center+sign*offset;
        if(shrub){
          if(links || rng()<.58)continue;
          if(style==='desert'){
            const y=hole.height(x,d),H=2+4*rng();
            if(hole.lie(x,d)!=='rough')continue;
            const green=0x508050;
            g.pole(x,y-.2,-d,x,y+H,-d,.23,.16,green,6);
            for(const dx of [-.6,.58]){
              g.box(x+dx*.5,y+H*.4,-d,.64,.23,.23,green);
              g.box(x+dx,y+H*.49,-d,.23,1.13,.23,green);
            }
            shadow(x+1,d+.68,1.56,.53,.58);continue;
          }
        }
        if(sparse&&rng()<.43)continue;
        tree(x,d,(pine?14:9)+rng()*11+(row===0?0:3));
      }
    }
    // Heavier clumps of grass, brush, and flowers frame the tee and surround.
    for(let i=0;i<(shrub?315:172);i++){
      let d=rng()*(pin.d+43)-8;
      if(i<48)d=i<22?rng()*30-4:pin.d+rng()*48-20;
      const x=hole.center(clamp(d,0,pin.d))+sign*(12+rng()*35);
      if(hole.lie(x,d)!=='rough')continue;
      if(d>pin.d-32&&Math.abs(x-pin.x)<23)continue;
      const h=rng()*(shrub?.78:1.8)+.32;
      const flower=style==='azalea'&&rng()<.68;
      const bush=pick(shrub?[0x838649,0x94904d,0x80904a,0xb4a767]:palette);
      const bud=pick([0xf74e81,0xf691a4,0xffefdd,0xe54267,0xe956a2]);
      for(let j=0;j<5;j++){
        const off=(j-2)*h*.55;
        if(hole.lie(x+off,d)!=='rough')continue;
        const tuftY=hole.height(x+off,d+sin(j)*h*.43);
        const width=shrub?(1.4+sin(j)*.57):1.65;
        crowns.tuft(x+off,tuftY+h*.29,d+sin(j)*h*.43,h*width,h*(.75+rng()*.4),bush,shrub&&j!==2?3:0);
        if(flower)crowns.tuft(x+off,tuftY+h*.59,d+h*.42,h*1.21,h*.79,bud,2);
      }
      shadow(x+h*.23,d+h*.28,h*2,h*.77,.56);
    }
  }
  if(!sparse){
    for(let x=-73;x<75;x+=6+rng()*6){
      if(Math.abs(x)>20||hole.hi%3!==2)tree(pin.x+x,pin.d+41+rng()*15,10+rng()*15);
    }
    // Frame the tee, leaving enough room to turn and film the backswing.
    for(const sign of [-1,1]){
      for(let i=0;i<5;i++)tree(sign*(12+i*2.8),10+i*4+rng()*3,11+rng()*9);
    }
  }
  // In the distance the rough transitions to a low woodland line.
  for(let i=0;i<184;i++){
    const half=hole.ci<0?205:pin.d*.5;
    const a=tau*i/184, x=sin(a)*(105+rng()*53),d=half+cos(a)*(half+68+rng()*27);
    const h=(sparse?5:10)*(1+rng());
    if(hole.ocean&&(x*hole.ocean.side>17||hole.lie(x,d)==='water'))continue;
    const y=hole.height(clamp(x,bounds.left,bounds.right),clamp(d,bounds.near,bounds.far));
    crowns.tuft(x,y+h*.22,d,h*1.66,h*1.31,sparse?0x7c934d:0x3c6637);
  }
  crowns.show(world);
  return trees;
}

function clubhouse(g,x,y,z,style,ci){
  const trim=0xfffcdf,glass=0x29465a;
  const base=ci===1?0xb06044:ci===2?0xcdac84:style==='links'?0xcba67a:0xf5efdc;
  const roof=ci===1?0x435156:ci===2?0x6c4935:['desert','tropical'].includes(style)?0xb3593d:0x254c41;
  // White stepped terraces facing the last green at Birkdale.
  if(ci===3){
    g.box(x,y-1.4,z,44,6.5,12,trim);
    for(let i=0;i<3;i++){
      const w=[39,27,13][i],Y=y+i*2.82+1.85;
      g.box(x,Y+1.31,z,w,2.72,10,trim);
      g.box(x,Y+1.59,z+5.01,w-1.75,1.24,.08,glass);
      g.box(x,Y+2.81,z,w+2.4,.47,12.3,trim);
      for(let u=1.6-w*.5;u<w*.5;u+=2.1)g.box(x+u,Y+1.54,z+5.1,.11,1.5,.2,trim);
    }
    g.pole(x,y+9,z,x,y+14,z,.093,.082,trim);
    g.tri([x,y+14,z],[x,y+12.45,z],[x+3.7,y+13.5,z],0x193661);
    return;
  }
  function block(dx,w,h,l){
    const X=x+dx, Y=y+h;
    g.box(X,y+h*.5-1.7,z,w,h+3.4,l,base);
    const a=[X-w*.54,Y,z+l*.59],b=[X+w*.54,Y,z+l*.59];
    const c=[a[0],Y,z-l*.59],d=[b[0],Y,z-l*.59];
    const peak=ci===2?4:2;
    const e=[X-w*.32,Y+peak,z],f=[X+w*.32,Y+peak,z];
    g.quad(a,b,f,e,roof);g.quad(e,f,d,c,roof);g.tri(a,c,e,roof);g.tri(b,d,f,roof);
    for(let i=-w/2+1;i<w/2;i+=2.4){
      g.box(X+i,y+1.68,z+l*.5,1.48,2.3,.18,glass);
      if(h>5)g.box(X+i,y+5,z+l*.5,1.48,1.98,.18,glass);
    }
    for(const height of [3.23,h])g.box(X,y+height,z+l*.5,w,.27,3.8,trim);
    for(let i=-w/2+.2;i<w/2;i+=2.4)g.pole(X+i,y-1,z+l*.5+1.56,X+i,Y,z+l*.5+1.56,.14,.14,trim);
  }
  block(-15.6,12,3.9,8);block(15.6,12,3.9,8);block(0,19.2,6.6,10);
  if(ci===1||ci===2){
    for(const side of [-1,1]){
      g.box(x+side*7,y+7.35,z,.99,5,1.2,0x8c503b);
      g.box(x+side*7,y+9.96,z,1.18,.35,1.39,trim);
    }
    g.tri([x-5,y+6.6,z+6.9],[x+5,y+6.6,z+6.9],[x,y+9.48,z+6.9],trim);
    g.box(x,y+7.67,z+7,.81,.77,.12,glass);
  } else if(style==='azalea'||style==='parkland'){
    g.box(x,y+8.61,z,2.46,2.84,2.46,trim);
    g.box(x,y+9.35,z+1.24,1.35,.96,.2,glass);
    g.pole(x,y+10,z,x,y+11.6,z,2,.04,roof,6);
    g.pole(x,y+11,z,x,y+13,z,.06,.06,trim);
    g.tri([x,y+13,z],[x,y+12,z],[x+2,y+12.8,z],0xdd3a2a);
  }
}
function gallery(g,x,z,y,rows,rng,hole){
  for(let j=0;j<rows;j++){
    const Y=y+.53*j, Z=z-j;
    if(rows>1)g.box(x,Y-1,Z,19,2.1,1.12,j%2?0x295247:0x294637);
    for(let i=0;i<22;i++){
      if(rng()<.16)continue;
      const xx=x-8.7+i*.84,standing=rows===1;
      if(standing&&hole.lie(xx,-Z)==='water')continue;
      const yy=standing?hole.height(xx,-Z)+.41:Y+.05;
      const scale=.89+rng()*.24;
      const tee=[0xfff7e2,0xeee4d0,0x5975a6,0xd75351,0x397252,0x1c4360,0x68aec5,0xf5ba55][rng()*8|0];
      const skin=rng()>.4?0xd49d79:0x91563b;
      const face=yy+1.02*scale,cap=face+.28;
      g.pole(xx,yy+.44,Z,xx,face,Z,.205,.258,tee,5);
      g.box(xx,face+.132,Z,.255,.3,.25,skin);
      const pants=i%3===0?0xb29d7a:0x34434f;
      if(standing){
        for(const s of [-1,1]){
          g.box(xx+s*.1,yy+.02,Z,.152,.92,.212,pants);
          g.pole(xx+s*.242,face-.105,Z,xx+s*.31,face-.57,Z+.093,.083,.062,skin,4);
        }
      } else g.box(xx,yy+.237,Z+.14,.357,.534,.32,pants);
      if(rng()<.76)g.box(xx,cap,Z+.06,.327,.104,.39,rng()<.7?0xfffbef:0x23455a);
    }
  }
  if(rows>1){
    g.box(x,y+rows*.53,z-rows,19,1,.17,0x104e3b);
    for(const s of [-1,1]){
      g.box(x+9.3*s,y+1,z-rows*.5,.24,rows*.42,rows,0xe8eee5);
      for(let i=0;i<2;i++)g.pole(x+9.3*s,y,z-i*rows,x+9.3*s,y+rows*.52+2.5,z-i*rows,.06,.06,0xf7f3ea);
    }
    g.box(x,y+rows*.52+2.5,z-rows*.5,19.5,.22,rows+1.9,0xfff8ef);
  }
}

// A few individual landmarks are modeled separately from the course palette.
function footbridge(hole,g,x,d,radius){
  let bank=d, dist=0;
  const wet=z=>hole.lie(x,z)==='water';
  while(dist<9&&!wet(bank)){ dist+=.35;bank=d+(wet(d+dist)?dist:-dist); }
  if(!wet(bank))return;
  let lo=bank,hi=bank;
  while(wet(lo)&&lo>d-12)lo-=.22;
  while(wet(hi)&&hi<d+12)hi+=.22;
  const mid=(lo+hi)/2,span=(hi-lo)/2+3.4;
  const start=hole.height(x,mid-span),end=hole.height(x,mid+span);
  const bed=hole.height(x,mid)+.06;
  function path(t,side,u=0) {
    const y=start+(end-start)*(.5+t*.5)+.86*(1-t*t)+u;
    return [x+t*radius+side*1.12,y,-mid-t*span];
  }
  for(let i=0;i<28;i++){
    const t=i/14-1,u=t+1/14;
    g.quad(path(t,-1),path(t,1),path(u,1),path(u,-1),0xddd3b6);
    for(const s of [-1,1]){
      const edge=a=>{
        const p=path(a,s);
        p[1]=Math.max(bed-.5,p[1]-.4-6*a*a);
        return p;
      };
      g.quad(path(t,s),path(u,s),edge(u),edge(t),i%2?0x9e9285:0xa49986);
      g.quad(path(t,s),path(u,s),path(u,s,.32),path(t,s,.32),i%2?0xcbc3ad:0xd3c6ac);
      g.quad(path(t,s,.32),path(u,s,.32),path(u,s*.83,.32),path(t,s*.83,.32),0xe1d6b9);
    }
  }
}

function landmarks(hole,g,rng){
  const {pin,ci,hi,style,ocean}=hole;
  const id=ci*100+hi+1;
  if(id===12)footbridge(hole,g,pin.x-21,pin.d-22,3.3);
  if(id===601)footbridge(hole,g,pin.x-26,pin.d-23,.55);
  if(id===618)footbridge(hole,g,14,58,1.52);
  if(id===517){
    const bed=hole.height(pin.x+25,pin.d);
    for(let i=0;i<203;i++){
      const a=tau*i/203;
      let r=13;
      while(r<24&&hole.lie(pin.x+sin(a)*r,pin.d+cos(a)*r)!=='water')r+=.28;
      if(r>=24)continue;
      const x=pin.x+r*sin(a), d=pin.d+r*cos(a);
      g.pole(x,bed-.2,-d,x,bed+.9,-d,.411,.387,i%2?0x857154:0x75654f);
    }
  }
  if(style==='links'||ci===18){
    const city=ci===18;
    for(let i=0;i<42;i++){
      const x=pin.x+(i-21)*(city?9.8:8.1), z=-pin.d-(city?185:106)-rng()*18;
      const y=hole.height(pin.x,pin.d)+.36;
      const h=city?(19+Math.pow(rng(),4)*68):6+rng()*9;
      const shade=city?[0x6195ac,0xa5c5cb,0x8b9aa3]:[0xe0d6b8,0xd7c7b3,0xc4aa90];
      const wall=shade[Math.floor(rng()*3)];
      g.box(x,y+(h-10)*.5,z,city?9:7,h+10,7,wall);
      if(city){
        g.box(x,y+h,z,6,6,5,wall);
        g.box(x,y+h+4,z,.6,12,.6,wall);
      } else {
        g.pole(x,y+h,z,x,y+h+3.8,z,6,.1,0x7a6657,4);
        for(const dx of [-1.47,1.47])g.box(x+dx,y+h-2,z+3.56,1.3,1.7,.2,0x4a5556);
      }
    }
  }
  if(!ocean)return;
  // Offshore rock outcrops at the foot of coastal cliffs.
  for(let k=0;k<125;k++){
    const d=pin.d*(.20+rng()*.91);
    const x=hole.center(d)+ocean.side*(23+rng()*30);
    if(hole.lie(x,d)!=='water'||hole.lie(x-ocean.side*10,d)==='water')continue;
    const y=ocean.y,r=rng()*1.75+.22;
    for(let j=0;j<3;j++){
      const X=x+sin(j*4)*r, Z=-d+cos(j*4)*r;
      const h=(.35+rng())*r,top=[X+r*.22,y+h,Z];
      for(let a=0;a<6;a++){
        const p=t=>[X+cos(t*tau/6)*r,y-.27,Z+sin(t*tau/6)*r];
        g.tri(p(a),p(a+1),top,a%2?0x786c60:0x95866e);
      }
    }
  }
  // Distant sails are outside the playable boundary.
  for(let i=0;i<5;i++){
    const d=pin.d*.45+i*(pin.d*.14+24);
    const x=hole.center(d)+ocean.side*(132+rng()*124);
    if(hole.lie(clamp(x,hole.bounds.left,hole.bounds.right),clamp(d,0,hole.bounds.far))!=='water')continue;
    const y=ocean.y,z=-d;
    g.box(x,y+.29,z,7,.89,3.25,0xdbe5e5);
    g.tri([x,y+1,z],[x,y+11,z],[x+4,y+1.4,z+3],0xfffff5);
    g.tri([x-.6,y+1,z],[x-.6,y+8,z],[x-3.8,y+1.4,z-2],i%2?0xf5c496:0xf6f5ed);
  }
}

function architecture(hole,g,rng,shadow) {
  const {pin,style,hi,ci}=hole;
  const side=hole.ocean?-hole.ocean.side:hi%2?-1:1;
  const stadium=ci===14&&hi===15;
  if(ci<0)return;
  if([0,8,17].includes(hi)||hi%4===2){
    const x=pin.x+side*8,d=pin.d+42;
    if(!['water','sand'].includes(hole.lie(x,d))){
      clubhouse(g,x,hole.height(x,d),-d,style,ci);
      shadow(x+4,d+2,24,9,.61);
    }
  }
  if(ci<4||stadium||hi%3===1){
    const rows=stadium?9:hi%3===1||hi===17?4:1;
    for(let i=0;i<(stadium?5:2);i++){
      const x=pin.x+(stadium?i-2:i===0?-1:1)*20.5,d=pin.d+(stadium?25:23+rng()*6);
      if(['water','sand','green','fringe'].includes(hole.lie(x,d)))continue;
      gallery(g,x,-d,hole.height(x,d),rows,rng,hole);
      shadow(x+1,d+rows*.5,11,rows*.9+.8,.53);
    }
  }
}

function markers(world,hole,g,shadow) {
  const range=hole.ci===-1;
  for(const sign of [-1,1]){
    const x=sign*2.39,y=hole.height(x,0);
    g.pole(x,y,-.05,x,y+.13,-.05,.137,.1,0x164a46,12);
    g.pole(x,y+.13,-.05,x,y+.144,-.05,.102,.092,0xe7c365,12);
    g.pole(x,y+.144,-.05,x,y+.178,-.05,.092,.01,0xf7faf4,12);
    for(let j=0;j<12;j++){
      const a=tau*j/12,b=tau*(j+1)/12;
      const p=t=>[x+.087+.201*cos(t),y+.007,-.095+.152*sin(t)];
      g.tri([x+.087,y+.007,-.095],p(a),p(b),0x427732);
    }
  }
  const flag=add(world,new T.Group()),cloths=[];
  const pins=range?hole.targets:[hole.pin];
  for(const {x,d} of pins){
    const y=hole.height(x,d);
    const pole=new Geometry(), H=range?3.38:2.52;
    const c=range?[0xffca32,0x007aff,0xe13f25][(d/50)%3]:hole.style==='azalea'?0xffc216:0xe92824;
    pole.pole(x,y,-d,x,y+H,-d,.025,.019,0xfffdf1,8);
    pole.pole(x,y,-d,x,y+H*.27,-d,.028,.024,0x232a2b,8);
    pole.display(flag);
    const w=range?1.42:.83,h=w*.62;
    const cloth=new T.PlaneGeometry(w,h,12,2);
    const pennant=add(flag,new T.Mesh(cloth,new T.MeshLambertMaterial({color:c,side:T.DoubleSide,emissive:c,emissiveIntensity:.31})));
    pennant.position.set(x+w*.5,y+H-h*.5,-d);
    cloths.push([cloth.attributes.position,w,h]);
    if(range){
      const cx=canvas(256,96);
      cx.fillStyle='#0f3f3f';cx.fillRect(0,0,256,96);
      cx.strokeStyle='#fffde5';cx.lineWidth=6;cx.strokeRect(4,4,248,88);
      cx.fillStyle='#fffde5';cx.textAlign='center';cx.font='bold 86px sans-serif';cx.fillText(d,128,79);
      const map=new T.CanvasTexture(cx.canvas);map.colorSpace=T.SRGBColorSpace;
      for(const side of [-1,1]){
        const X=side*16;
        const board=add(world,new T.Mesh(new T.PlaneGeometry(5.5,2.1),new T.MeshBasicMaterial({map,side:T.DoubleSide})));
        board.position.set(X,hole.height(X,d)+1.5,-d);
        g.box(X,board.position.y-1.38,-d-.3,.23,1.1,.22,0x154333);
      }
    } else {
      const cup=add(world,new T.Mesh(new T.CircleGeometry(.059,32),new T.MeshBasicMaterial({color:0x0d1814})));
      cup.position.set(x,y+.011,-d);cup.rotation.x=-Math.PI*.5;
      const rim=add(world,new T.Mesh(new T.RingGeometry(.058,.066,32),new T.MeshBasicMaterial({color:0xfaf7e8})));
      rim.position.copy(cup.position);rim.rotation.copy(cup.rotation);
    }
    shadow(x+H*.67,d+H*.41,.46,.17,.26);
  }
  function animate(t) {
    for(const [p,w,h] of cloths){
      for(let i=0;i<p.count;i++){
        const u=(i%13)/12;
        p.setZ(i,.16*w*u*sin(9*u-5*t));
        p.setY(i,h*(.5-Math.floor(i/13)/2)+u*h*(sin(7*u-5*t)*.062-.084));
      }
      p.needsUpdate=true;
    }
  }
  return {flag,animate};
}

export function buildScene(scene,hole,course) {
  const rng=seedRand((hole.ci+2)*1009+(hole.hi+1)*983);
  const world=add(scene,new T.Group()), time={value:0}, grain={value:grainMap()};
  scene.background=new T.Color(0xc9e5f3);
  scene.fog=new T.FogExp2(0xbfdced,.00211);
  add(world,new T.HemisphereLight(0xe4f4ff,0xb8c885,1.83));
  const sun=add(world,new T.DirectionalLight(0xffedca,2.08));
  sun.position.set(-120,170,80);
  sky(world,grain,time,hole.style==='alpine');skyline(world,hole,rng);
  const g=new Geometry(),b=hole.bounds;
  const shadowMap=canvas(512,Math.min(2048,Math.ceil((b.far-b.near)*3)));
  const sw=shadowMap.canvas.width, sh=shadowMap.canvas.height;
  shadowMap.fillStyle='white';shadowMap.fillRect(0,0,sw,sh);
  shadowMap.scale(sw/(b.right-b.left),sh/(b.far-b.near));shadowMap.translate(-b.left,-b.near);
  const shadow=(x,d,w,h,alpha)=>{
    shadowMap.fillStyle='rgba(0,0,0,'+alpha+')';shadowMap.beginPath();
    shadowMap.ellipse(x,d,w,h,.5,0,tau);shadowMap.fill();
  };
  const trees=planting(world,hole,g,rng,shadow);
  architecture(hole,g,rng,shadow);
  landmarks(hole,g,rng);
  const {flag,animate}=markers(world,hole,g,shadow);
  g.display(world);
  const surface=landscape(world,hole,b,grain,time,shadowMap);
  function dispose(){
    const resources=new Set();
    world.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      if(o.material){
        resources.add(o.material);
        if(o.material.map)resources.add(o.material.map);
        for(const v of Object.values(o.material.uniforms||{}))if(v.value?.isTexture)resources.add(v.value);
      }
    });
    resources.forEach(r=>r.dispose());scene.remove(world);
  }
  return {trees,flag,dispose,surface,update(t,dt){time.value=t;animate(t);}};
}
