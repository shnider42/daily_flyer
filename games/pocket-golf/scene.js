// Pocket Golf • All distances are in yards. d increases down the hole, towards -Z.
import * as T from 'three';
import { environment } from './environments.js';
import { skyline } from './horizons.js';
import { planting } from './planting.js';
import { courseStructures, railX, railY } from './landmarks.js';

// The custom shaders write display RGB directly. Three's lights, batches
// and fog, in contrast, accept linear RGB inputs.
const rgb=hex=>new T.Color(hex).convertLinearToSRGB();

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
function sky(world,grain,time,site,seed) {
  const m=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false, uniforms:{
      grain,time,blue:{value:rgb(site.blue)},mist:{value:rgb(site.haze)},
      cover:{value:site.clouds},offset:{value:(seed%173)/173}
    },
    vertexShader:`varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
    }`,
    fragmentShader:`uniform sampler2D grain; uniform float time,cover,offset; uniform vec3 blue,mist; varying vec3 ray;
    float clouds(vec2 uv){
      return .51*texture2D(grain,uv).r+.28*texture2D(grain,uv*2.22).b+
        .14*texture2D(grain,uv*4.41).g+.07*texture2D(grain,uv*9.02).a;
    }
    void main(){
      vec3 r=normalize(ray);
      vec3 air=mix(mist,vec3(1.,.99,.96),.47);
      vec3 col=mix(air,blue,smoothstep(-.047,.34,r.y));
      col=mix(col,blue*vec3(.56,.69,.85),smoothstep(.22,.97,r.y));
      float sun=max(dot(normalize(vec3(-.7,.98,.44)),r),0.);
      col+=vec3(.24,.18,.1)*pow(sun,4.);
      vec2 p=(r.xz/(.11+max(0.,r.y)))*.012;
      p.x+=offset+time*.00009;
      float f=clouds(p)+.41*(cover-.46);
      vec3 puff=mix(mist*.90,vec3(1.,.996,.98),smoothstep(.44,.65,f+r.y*.23));
      col=mix(col,puff,smoothstep(.46,.68,f)*smoothstep(.008,.11,r.y)*.94);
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
  // A small two-pass distance field lets the native rough follow the
  // actual curves of the hole, including greens and landing areas. Only
  // a vertex sample is needed, so no extra texture reaches the GPU.
  const edge=new Float32Array(w*h).fill(64);
  for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
    const k=j*w+i;
    if(data[4*k]||data[4*k+1])edge[k]=0;
    else edge[k]=Math.min(edge[k-1]+.5,edge[k-w]+.5,edge[k-w-1]+.707,edge[k-w+1]+.707);
  }
  for(let j=h-2;j>0;j--)for(let i=w-2;i>0;i--){
    const k=j*w+i;
    edge[k]=Math.min(edge[k],edge[k+1]+.5,edge[k+w]+.5,edge[k+w+1]+.707,edge[k+w-1]+.707);
  }
  function margin(x,d){
    if(x<=left||x>=right||d<=near||d>=far)return 64;
    return edge[Math.floor((d-near)*h/(far-near))*w+Math.floor((x-left)*w/(right-left))];
  }
  return {texture,margin};
}
function landscape(world,hole,b,grain,time,shadowMap,site) {
  const {left,right,near,far}=b;
  // Curve the dense center strip down each dogleg. Beyond the rough,
  // spacing grows progressively coarser toward the horizon.
  const side=[],ds=[],pos=[],idx=[],land=[];
  const {texture,margin}=paintLand(hole,b);
  const ocean=hole.ocean,railway=hole.ci===26&&hole.hi===10;
  const stadium=hole.ci===14&&hole.hi===15;
  const openPark=[6,10,23].includes(hole.ci);
  const wood=['azalea','parkland','alpine','forest','tropical'].includes(hole.style);
  const tended=wood||stadium||hole.ci===4||hole.ci===6||hole.ci===9||hole.ci===10||hole.ci===22;
  const ridgeHeight=[5,6,23,17].includes(hole.ci)?.18:
    [3,12,28].includes(hole.ci)?1.6:hole.ci===35?2.4:.69;
  for(let x=0;x<590;) {
    side.push(x);
    x+=x<28?1.18:x<46?1.56:x<77?2.65:x<110?7:32;
  }
  // Carry the water past the grid to meet the offshore headlands.
  if(ocean)side.push(960,1530);
  const xs=side.slice(1).reverse().map(x=>-x).concat(side);
  for(let d=near-480;d<near;d+=32)ds.push(d);
  for(let d=near;d<far;) {
    ds.push(d);d+=Math.abs(d)<10||Math.abs(d-hole.pin.d)<23?.74:1.52;
  }
  for(let d=far;d<=far+480;d+=32)ds.push(d);
  if(ocean){ds.unshift(near-1530,near-960);ds.push(far+960,far+1530);}
  for(let j=0;j<ds.length;j++){
    const d=ds[j],center=hole.center(d);
    for(let i=0;i<xs.length;i++){
      const x=xs[i]+center,n=pos.length/3;
      const rim=Math.max(0,left-x,x-right,near-d,d-far);
      const X=clamp(x,left,right),D=clamp(d,near,far);
      let y=hole.height(X,D);
      const sea=ocean&&hole.lie(x,d)==='water'&&Math.abs((rim>0?hole.height(x,d):y)-ocean.y)<.01;
      if(rim>0){
        if(sea)y=ocean.y;
        else {
          const undulation=sin(x*.096+d*.03)*3+cos(d*.056)*2+Math.min(8,rim*.09);
          const blend=Math.min(1,rim/62);
          y+=(hole.height(center,D)-y)*blend*.84+blend*undulation*ridgeHeight;
        }
      }
      if(railway&&xs[i]>27){
        const bed=1-T.MathUtils.smoothstep(Math.abs(x-railX(d)),4,8);
        y+=(railY(d)-y)*bed*T.MathUtils.smoothstep(xs[i],27,30);
      }
      // The carry between the tee and cut fairway stays grass on managed
      // parkland. Exposed dunes, scrub and sand can cross this gap elsewhere.
      let edge=margin(x,d);
      if(tended&&d>=-12&&d<hole.pin.d+(stadium?28:0)){
        const lane=stadium?34:hole.ci===6?25:hole.ci===11?8:15;
        edge=Math.min(edge,Math.max(0,Math.abs(xs[i])-lane));
      }
      // Hints of adjoining mown corridors beyond the boundary on open,
      // contiguous ground. Fade to native grass far from the course.
      if(openPark&&Math.abs(xs[i])>72){
        const adjacent=Math.abs(xs[i])-112+sin(d*.023)*11;
        edge=Math.min(edge,Math.max(0,Math.abs(adjacent)-13-5*cos(d*.072)));
      }
      land.push(xs[i],edge,sea?1:0);
      pos.push(x,y,-d);
      if(i&&j){const a=n-xs.length;idx.push(a-1,a,n-1,n-1,a,n);}
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',attr(pos,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  geo.setAttribute('land',attr(land,3));
  const tex=new T.CanvasTexture(shadowMap.canvas);tex.flipY=false;
  tex.minFilter=T.LinearMipmapLinearFilter;
  const material=new T.ShaderMaterial({
    uniforms:{
      time,grain,terrain:{value:texture},shadows:{value:tex},
      extent:{value:[left,near,right-left,far-near]},
      grasses:{value:hole.style==='links'||hole.style==='heath'||hole.style==='coast'?1:0},
      wooded:{value:wood?1:0},roughColor:{value:rgb(site.rough)},nativeColor:{value:rgb(site.native)},margin:{value:site.margin},
      fairColor:{value:rgb(site.fair)},greenColor:{value:rgb(site.green)},sandColor:{value:rgb(site.sand)},
      waterColor:{value:rgb(site.water)},mist:{value:rgb(site.haze)},mower:{value:site.mowing},
      canyon:{value:hole.ci===35?1:0},pot:{value:hole.style==='links'||hole.ci===25?1:0},
      ocean:{value:hole.ocean?.side||0},range:{value:hole.ci===-1?1:0},
    },
    vertexShader:`attribute vec3 land;varying vec3 P,N,L;
    void main(){
      P=position;N=normal;L=land;
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
    fragmentShader:`varying vec3 P,N,L;
      uniform sampler2D terrain,grain,shadows;
      uniform vec4 extent,mower;
      uniform vec3 roughColor,nativeColor,fairColor,greenColor,sandColor,waterColor,mist;
      uniform float time,ocean,range,margin,canyon,pot,wooded,grasses;
      float stripe(float x){
        return smoothstep(-.31,.31,sin(x))*2.-1.;
      }
      void main(){
        float dist=distance(P,cameraPosition);
        vec2 p=vec2(P.x,-P.z),uv=(p-extent.xy)/extent.zw;
        vec4 s=texture2D(terrain,uv);
        float shade=texture2D(shadows,uv).r;
        float edge=max(abs(uv.x-.5),abs(uv.y-.5));
        if(edge>.50){
          s=vec4(0.,0.,0.,L.z);
          shade=1.;
        }
        // The same four grain samples cover large drought patches down
        // to the individual blades visible from the address camera.
        vec3 a=texture2D(grain,p*.00043).rgb-.5;
        vec3 b=texture2D(grain,p*.0057).rgb-.5;
        vec3 c=texture2D(grain,p*.056).rgb-.5;
        vec3 e=texture2D(grain,p*vec2(.18,.31)).rgb-.5;
        vec3 norm=normalize(N);
        float light=dot(norm,normalize(vec3(-.74,1.,.47)))-.735;
        float cut=smoothstep(.4,.6,s.r),green=smoothstep(.53,.68,s.g);
        float tee=cut*smoothstep(.25,.39,s.g);
        float mown=max(cut,green);
        float detail=dot(e,vec3(.16,.105,.084))+dot(c,vec3(.10,.054,.04));
        float dry=smoothstep(.22,1.37,L.y/margin+a.r*1.2+b.r*.8+c.b*.51);
        dry*=1.-grasses*(.19+.46*smoothstep(.01,.43,a.b+b.g*.45));
        float forest=wooded*smoothstep(24.,56.,L.y+a.b*14.);
        vec3 nativeCover=mix(nativeColor,roughColor*vec3(.81,.74,.89),forest);
        vec3 col=mix(roughColor,nativeCover,dry)*(1.+a.x*.24+b.r*.21+c.r*.135+detail);
        // Low mottling breaks up stretches of dry grass and pine litter.
        col*=1.-dry*.13*smoothstep(.21,.46,b.g+.4*a.b+c.r*.45);
        // Long runs veer with the dogleg. Tees and greens are cut separately.
        float path=mower.x*L.x;
        float band=mower.z*stripe(path+mower.y*p.y)+mower.w*stripe(path-mower.y*p.y);
        float check=(stripe(1.94*p.x)+stripe(1.94*p.y))*(1.-smoothstep(30.,145.,dist));
        vec3 fair=fairColor*(1.+band);
        fair=mix(fair,fairColor*vec3(.96,.985,.97)*(1.+check*.017),tee);
        col=mix(col,fair,cut);
        col=mix(col,greenColor*(1.+check*.012),green);
        col*=1.+mown*(detail*.67+a.y*.073+b.r*.061);
        col*=1.-.07*smoothstep(.15,.4,s.r)*(1.-smoothstep(.46,.73,s.r));
        col*=1.-.065*smoothstep(.14,.43,s.g)*(1.-smoothstep(.47,.68,s.g))*(1.-tee);
        float sand=smoothstep(.45,.58,s.b);
        vec3 bunker=sandColor*(1.+detail*.57+b.b*.075);
        col=mix(col,bunker,sand);
        float lip=smoothstep(.10,.41,s.b)*(1.-smoothstep(.4,.9,s.b));
        col*=1.-(.24+pot*.29)*lip;
        if(ocean!=0.||canyon>.5){
          float ledge=smoothstep(.09,.42,1.-norm.y+.085*b.z+.12*canyon);
          float tier=sin(1.54*P.y+b.r*.38+a.r*2.+.056*p.y);
          vec3 rock=mix(vec3(.45,.39,.335),vec3(.74,.51,.35),canyon);
          rock*=1.+detail*.74+.20*b.z+.084*tier+.036*stripe(5.35*P.y+2.*a.r);
          col=mix(col,rock,ledge*(1.-mown+ocean*ocean*mown*smoothstep(.15,.58,1.-norm.y))*(1.-sand));
        }
        col*=max(.48,1.+light*(.78+sand*.28));
        if(s.a>.04){
          vec2 st=p*vec2(.0018,.024);
          float wave=texture2D(grain,st+vec2(time*.0006,time*.002)).b+
                       texture2D(grain,st*1.7-vec2(0.,time*.002)).r-1.;
          float grazing=abs(normalize(cameraPosition-P).y);
          float sky=.43-.38*smoothstep(0.,.45,grazing);
          vec3 water=mix(waterColor,mist,sky);
          water+=wave*.106+smoothstep(.64,.81,wave)*.4+vec3(.042,.073,.068)*a.x;
          float bank=1.-smoothstep(.37,.94,s.a);
          water*=1.-bank*.44;
          // Surf only at the open shore, never inside a pond or a creek.
          float foam=1.-smoothstep(.42,.995,L.z+wave*.16);
          water=mix(water,vec3(.90,.97,.97),foam*smoothstep(.08,.48,L.z)*.88);
          col=mix(col,water,smoothstep(.36,.59,s.a));
        }
        if(range>.5 && p.y>30. && p.y<370.){
          float r=length(vec2(p.x,mod(p.y+25.,50.)-25.));
          col=mix(col,vec3(.97,.94,.76),1.-smoothstep(.11,.34,min(abs(r-5.),abs(r-10.))));
          col=mix(col,vec3(.94,.32,.18),1.-smoothstep(1.55,1.77,r));
        }
        float penumbra=clamp(shade+(b.g+c.g)*shade*(1.-shade)*.66,0.,1.);
        col*=mix(vec3(.53,.63,.76),vec3(1.),penumbra);
        float fog=1.-exp(-.00000445*dist*dist);
        col=mix(col,mist,fog*(1.-.55*L.z));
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
  // The town is a feature of the homeward holes, not every dune.
  if(id===617||id===618||id===2318||ci===18){
    const city=ci===18;
    for(let i=0;i<42;i++){
      const x=pin.x+(i-21)*(city?10.6:8.1), z=-pin.d-(city?145:86)-rng()*18;
      if(!city&&(i===6||i===26||i===34))continue;
      const y=hole.height(pin.x,pin.d)+.36;
      const h=city?(19+Math.pow(rng(),4)*68):6+rng()*9;
      const shade=city?[0x6195ac,0xa5c5cb,0x8b9aa3]:[0xe0d6b8,0xd7c7b3,0xc4aa90];
      const wall=shade[Math.floor(rng()*3)];
      g.box(x,y+(h-10)*.5,z,city?9:8.1,h+10,7,wall);
      if(city){
        for(let dy=3;dy<h-2;dy+=4)g.box(x,y+dy,z+3.56,8.2,1.32,.14,0x46768c);
        if(i%3!==0)g.box(x,y+h,z,6,6,5,wall);
        if(h>44)g.box(x,y+h+4,z,.6,12,.6,wall);
      } else {
        const roof=i%4===0?0x975344:0x535152;
        for(const side of [-1,1]){
          const edge=z+side*3.74;
          g.quad([x-4.1,y+h,edge],[x+4.1,y+h,edge],[x+4.1,y+h+3,z],[x-4.1,y+h+3,z],roof);
          const end=x+side*4;
          g.tri([end,y+h,z-3.7],[end,y+h,z+3.7],[end,y+h+3,z],wall);
        }
        g.box(x+3,y+h+2,z,.86,3.85,.79,wall);
        for(let row=h-2;row>0;row-=3.25){
          for(const dx of [-2.31,0,2.31])g.box(x+dx,y+row,z+3.56,1.16,1.76,.2,0x3e5255);
        }
      }
    }
  }
  if(!ocean)return;
  // Offshore rock outcrops at the foot of coastal cliffs.
  if(![8,17,25,33].includes(ci))for(let k=0;k<125;k++){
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
  for(let i=0;i<(ci===8?2:1);i++){
    const d=pin.d*.45+i*(pin.d*.14+24);
    const x=hole.center(d)+ocean.side*(132+rng()*124);
    if(hole.lie(x,d)!=='water')continue;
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
  if(hi===17||(hi===8&&[0,1,2,7,11,24].includes(ci))){
    const x=pin.x+side*8,d=pin.d+42;
    if(!['water','sand'].includes(hole.lie(x,d))){
      clubhouse(g,x,hole.height(x,d),-d,style,ci);
      shadow(x+4,d+2,24,9,.61);
    }
  }
  if((ci<4&&ci!==0)||stadium||hi===17||(ci===0&&![11,12].includes(hi))){
    const rows=stadium?9:hi===17||ci!==0&&hi%3===1?4:1;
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

// Version 1.3 used one random stream for the horizon and the trees.
// Advance past the old ridge samples (including the irregular snow line)
// to keep the same tree collisions in saved rounds and replays.
export function plantingStream(hole){
  const rng=seedRand((hole.ci+2)*1009+(hole.hi+1)*983);
  const n=316;
  if(hole.style!=='alpine'){
    for(let i=0;i<6*n;i++)rng();
  }else{
    const crest=[];
    for(let i=0;i<n;i++){
      const a=i*tau/n;
      crest.push(1+.26*sin(9*a)+.16*cos(16*a)+.08*sin(31*a)+.17*rng());
    }
    for(let i=0;i<n;i++){
      rng();
      if(crest[i]+crest[(i+1)%n]>1.6)rng();
    }
    for(let i=0;i<4*n;i++)rng();
  }
  return rng;
}

export function buildScene(scene,hole,course) {
  const seed=(hole.ci+2)*1009+(hole.hi+1)*983;
  const site=environment(hole.ci),haze=new T.Color(site.haze);
  const rng=plantingStream(hole);
  const world=add(scene,new T.Group()), time={value:0}, grain={value:grainMap()};
  scene.background=new T.Color(0xc9e5f3);
  scene.fog=new T.FogExp2(haze,.00211);
  add(world,new T.HemisphereLight(0xe4f4ff,0xb8c885,1.83));
  const sun=add(world,new T.DirectionalLight(0xffedca,2.08));
  sun.position.set(-120,170,80);
  sky(world,grain,time,site,seed);
  skyline(world,hole,seedRand(seed),Geometry,haze);
  const g=new Geometry(),b=hole.bounds;
  const shadowMap=canvas(512,Math.min(2048,Math.ceil((b.far-b.near)*3)));
  const sw=shadowMap.canvas.width, sh=shadowMap.canvas.height;
  shadowMap.fillStyle='white';shadowMap.fillRect(0,0,sw,sh);
  shadowMap.scale(sw/(b.right-b.left),sh/(b.far-b.near));shadowMap.translate(-b.left,-b.near);
  const shadow=(x,d,w,h,alpha)=>{
    shadowMap.fillStyle='rgba(0,0,0,'+alpha+')';shadowMap.beginPath();
    if(w>2.8&&h>1.8){
      // Break up the silhouette of a canopy without a real-time shadow pass.
      for(let j=0;j<6;j++){
        const a=j*tau/6,u=.46*w*cos(a),v=.46*h*sin(a);
        const X=x+u*.878-v*.479,D=d+u*.479+v*.878;
        shadowMap.moveTo(X+.62*w*.878,D+.62*w*.479);
        shadowMap.ellipse(X,D,w*(.60+.06*sin(x+a*2)),h*.6,.5,0,tau);
      }
    }else shadowMap.ellipse(x,d,w,h,.5,0,tau);
    shadowMap.fill();
  };
  const trees=planting(world,hole,g,rng,shadow,haze);
  architecture(hole,g,rng,shadow);
  landmarks(hole,g,rng);
  courseStructures(hole,g,rng,shadow);
  const {flag,animate}=markers(world,hole,g,shadow);
  g.display(world);
  const surface=landscape(world,hole,b,grain,time,shadowMap,site);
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
