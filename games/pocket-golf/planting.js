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

// One shared atlas for hardwood leaves, spruce spires, layered pine branches
// and grass blades. Shading in the atlas is multiplied by per-clump tints.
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
        const k=(i%14)/14,u=2*rng()-1;
        y=29+397*k+Math.abs(u)*(14+54*k);x=256+u*(7+209*k);
        r=6+(9+rng()*25)*(k+.34);
        b=156+45*sin(k*34)+42*rng()-u*22;
      } else if(tile===2){
        const u=2*rng()-1;
        x=256+u*197; y=182+u*u*132+rng()*122;
        r=23+rng()*48;
        b=182-u*26-(y-235)*.44+rng()*38;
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
  show(world,haze){
    if(!this.idx.length)return;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',attr(this.pos,3));
    geo.setAttribute('color',attr(this.colors,3));
    geo.setAttribute('dims',attr(this.dims,2));
    geo.setAttribute('uv',attr(this.uvs,2));
    geo.setIndex(this.idx);
    const map=new T.CanvasTexture(foliageAtlas());map.flipY=false;map.premultiplyAlpha=true;
    const mat=new T.ShaderMaterial({
      uniforms:{leaves:{value:map},haze:{value:haze.clone().convertLinearToSRGB()}},
      vertexShader:`attribute vec2 dims;attribute vec3 color;
        varying vec2 U;varying vec4 C;
        void main(){
          U=uv;
          vec4 view=viewMatrix*vec4(position,1.);
          if(view.z> -4.7) {gl_Position=vec4(2.,2.,2.,1.);return;}
          view.xy+=dims*smoothstep(4.7,7.,-view.z);
          C=vec4(color,exp(-.00211*.00211*view.z*view.z));
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`uniform sampler2D leaves;uniform vec3 haze;varying vec2 U;varying vec4 C;
        void main(){
          vec4 p=texture2D(leaves,U);
          if(p.a<.45)discard;
          gl_FragColor=vec4(mix(haze,C.rgb*(.17+p.r/p.a*.99),C.a),1.);
        }`
    });
    add(world,new T.Mesh(geo,mat));
  }
}
function palms(g,x,y,d,h,rng){
  const lean=(rng()-.5)*h*.14;
  g.pole(x,y,-d,x+lean,y+h*.94,-d,h*.018,h*.009,0x927458,6);
  x+=lean;y+=h*.94;
  for(let i=0;i<13;i++){
    const a=i*2.4, len=h*(.19+rng()*.113), high=rng()*.81+.08;
    const shape=(s,w)=>[x+len*(sin(a)*s+cos(a)*w),y+len*(high*s-.71*s*s),-d+len*(cos(a)*s-sin(a)*w)];
    const shade=i%2?0x48723a:0x769544;
    for(let k=0;k<4;k++){
      const s=k/4,t=(k+1)/4,w=.092*sin(s*Math.PI),u=.092*sin(t*Math.PI);
      g.quad(shape(s,-w),shape(s,w),shape(t,u),shape(t,-u),shade);
    }
  }
}

// Silhouette and understory are independent of the routing book's terrain
// style. A "forest" in Spain, for example, is a stand of cork oaks.
const greens={
  deciduous:[0x416431,0x51783c,0x345e37,0x6c893e,0x4f7141],
  spruce:[0x224e40,0x235141,0x285545,0x34694a],
  pine:[0x295334,0x34663c,0x3e6a36,0x294f34],
  maritime:[0x304f3a,0x3c5c3e,0x3f6647,0x5b773f],
  cork:[0x485e2e,0x5d703b,0x425635,0x66763d],
  gum:[0x57754c,0x608361,0x477059,0x637e54],
  umbrella:[0x637532,0x748343,0x596d36,0x637942],
  evergreen:[0x245b39,0x396532,0x488334,0x296149],
};
function species(ci,slender,palm,u){
  switch(ci){
    case 0:return slender||u<.39?'pine':'deciduous';
    case 4:case 9:return 'maritime';
    case 5:return palm&&u<.14?'palm':u<.55?'pine':'evergreen';
    case 8:return palm&&u<.19?'palm':u<.44?'spruce':'evergreen';
    case 11:return 'pine';
    case 13:case 15:return 'spruce';
    case 16:case 19:return 'gum';
    case 17:return u<.4?'palm':'evergreen';
    case 20:return u<.39?'spruce':u<.8?'pine':'deciduous';
    case 21:return 'cork';
    case 24:return u<.29?'pine':'deciduous';
    case 29:return 'umbrella';
    case 30:return palm?'palm':'evergreen';
    case 32:case 33:return palm&&u<.32?'palm':'evergreen';
    default:return slender?'pine':'deciduous';
  }
}

function canopy(g,crowns,kind,x,y,d,H,r,rand,wind){
  if(kind==='palm'){palms(g,x,y-.25,d,H,rand);return;}
  const tint=greens[kind],col=tint[rand()*tint.length|0];
  const oak=kind==='cork',flat=kind==='maritime'||kind==='umbrella';
  const wood=kind==='gum'?0xad9a80:oak?0x503f31:rand()<.5?0x685342:0x57483d;
  const lean=kind==='maritime'?wind*r*.25:(rand()-.5)*r*.18;
  const fork=y+H*(oak?.3:flat?.43:.53),cx=x+lean;
  const w=H*(oak?.024:.016);
  g.pole(x,y-.6,-d,cx,fork,-d,w,.66*w,wood);
  if(kind==='spruce'){
    crowns.tuft(cx,y+H*.56,d,r*2.44,H*.98,col,1);
    crowns.tuft(cx+r*.11,y+H*.48,d+r*.1,r*2.06,H*.72,col,1,.81);
    return;
  }
  const pine=kind==='pine';
  const n=pine?4:6;
  if(pine)g.pole(cx,fork,-d,cx,y+H*.82,-d,.66*w,.28*w,wood,4);
  const a0=rand()*tau;
  for(let i=0;i<n;i++){
    const a=a0+tau*i/n;
    const reach=r*(.54+rand()*.25),xx=cx+sin(a)*reach,dd=d+cos(a)*reach;
    const level=flat?.74:pine?.66+i*.05:.68;
    const yy=y+H*(level+(rand()-.5)*(flat?.083:.14));
    if(!(i%2))g.pole(cx,fork-.04,-d,xx,yy,-dd,w*.7,w*.23,wood,4);
    crowns.tuft(xx,yy,dd,r*(pine?1.3:1.53),H*(flat?.43:pine?.4:.39),
      col,flat||pine?2:0,.84-.105*sin(a)+.13*rand());
  }
  crowns.tuft(cx,y+H*(flat?.857:.833),d,r*(flat?2.05:1.76),H*(flat?.43:.4),col,flat||pine?2:0,1.12);
}

function saguaro(g,x,y,d,H,rand){
  const skin=0x587c56,w=H*.05;
  g.pole(x,y-.2,-d,x,y+H,-d,w,w*.71,skin,7);
  for(const side of [-1,1]){
    const dx=side*w*(2.4+rand()),base=y+H*(.34+.27*rand());
    g.pole(x,base,-d,x+dx,base+w*1.5,-d,w*.67,w*.67,skin);
    g.pole(x+dx,base+w,-d,x+dx,base+H*(.23+.14*rand()),-d,w*.69,w*.49,skin);
  }
}

function azaleas(hole,crowns,shadow,rand){
  // Flowering bands beyond Rae's Creek. Keep trunks and tall flowers clear
  // of the narrow putting surface, bunkers and bridge.
  const {pin}=hole;
  const flowers=[0xe85a89,0xf19ac1,0xb34576,0xf5e7db,0xd44467];
  for(let layer=0;layer<3;layer++){
    for(let i=-27;i<=27;i++){
      const x=pin.x+i*1.2,d=pin.d+20+layer*2.8-.009*i*i+1.5*sin(i*.28)+rand();
      if(hole.lie(x,d)!=='rough')continue;
      const H=1.31+layer*.64+rand()*.98+.54*sin(i*.31+layer*.25),y=hole.height(x,d);
      const hue=flowers[Math.floor((i+27)/7+layer*1.7)%flowers.length];
      crowns.tuft(x,y+H*.37,d,3.9,H*1.42,0x416232);
      crowns.tuft(x,y+H*.69,d-.85,3,H*.84,hue,0,.93+rand()*.08);
      shadow(x+.71,d+.41,1.82,1.2,.49);
    }
  }
}

// Trees outside the playing boundary form a continuous canopy around
// wooded holes. Follow both sides of the dogleg rather than a single ring
// around the tee. A dark lower layer closes gaps as the camera climbs.
function woodland(hole,crowns,rand){
  const {ci,pin,bounds}=hole;
  const length=ci<0?400:pin.d;
  const stand=(x,d,row)=>{
    if(hole.ocean&&hole.lie(x,d)==='water')return;
    const y=hole.height(clamp(x,bounds.left,bounds.right),clamp(d,bounds.near,bounds.far));
    const kind=species(ci,ci===0||rand()<.25,false,rand());
    const palette=greens[kind],col=palette[rand()*palette.length|0];
    const spire=kind==='spruce',pine=kind==='pine';
    const H=(pine||spire?18:14)+rand()*9+3*sin(.08*x+.042*d)+row*2;
    const w=(spire?.61:.97)*H;
    if(!spire)crowns.tuft(x,y+H*.24,d,w*1.21,H*.9,col,0,.7);
    crowns.tuft(x,y+H*(spire?.46:.69),d,w,H*(spire?1.2:pine?.81:.88),col,spire?1:0,.8+.2*rand());
  };
  for(const side of [-1,1])for(let row=0;row<2;row++){
    for(let d=-32;d<length+59;d+=6+rand()*4+row*3){
      const offset=(ci<0?114:69)+rand()*13+row*(26+rand()*12);
      stand(hole.center(clamp(d,0,length))+side*offset,d,row);
    }
    for(let u=-108;u<=108;u+=5+rand()*5){
      const d=side>0?length+56:-28;
      stand((side>0?pin.x:0)+u,d+side*(rand()*15+row*32),row);
    }
  }
}

export function planting(world,hole,g,rng,shadow,haze){
  const {ci,hi,style,pin,bounds}=hole;
  const crowns=new Foliage(),trees=[];
  const links=style==='links',desert=style==='desert';
  const shrub=desert||links||style==='heath';
  const sparse=shrub||style==='coast';
  const pine=style==='alpine'||style==='forest',palmy=style==='tropical';
  // Preserve the placement stream across visual revisions. It includes
  // samples originally used to generate branches between successive trees.
  // All new art uses an independent sequence and cannot move a collision.
  const rand=seedRand((ci+2)*941+(hi+1)*1291);
  const pick=arr=>arr[rand()*arr.length|0];
  function tree(x,d,H) {
    const y=hole.height(x,d);
    if(Math.abs(x-pin.x)<34&&d>pin.d+23&&d<pin.d+58)return;
    if(!Number.isFinite(y)||['water','sand','green','fairway','fringe'].includes(hole.lie(x,d)))return;
    const slender=rng()<(pine?.89:style==='azalea'?.47:.17);
    const palm=palmy&&rng()<.8;
    const r=H*(palm?.19:slender?.215:.37);
    trees.push({x,d,r,h:H});
    const samples=palm?27:slender?2:14;
    for(let i=0;i<samples;i++)rng();
    shadow(x+H*.55,d+H*.35,r*(slender?1.7:1.3),r,slender?.58:.73);
    shadow(x+.22*H,d+.133*H,.297*H,.026*H,.58);
    shadow(x,d,.06*H,.056*H,.69);
    canopy(g,crowns,species(ci,slender,palm,rand()),x,y,d,H,r,rand,-(hole.ocean?.side||1));
  }
  const exposed=links||[2,10,15,17,22,25,34].includes(ci);
  const tussock=exposed||ci===11||ci===19||ci===32;
  const blades=ci===11?[0x918945,0x7d7c38,0xb59f64]:
    [12,15,27,28].includes(ci)?[0x83934a,0xa2a452,0xbeb666]:
    [0xb7a35d,0xbcb370,0x91934f,0xd1bd77];
  const flowers=[0xe55882,0xed95b3,0xffefdd,0xd13767,0xc44984];
  const brush=desert?[0x797d4e,0x89925e,0x918554]:tussock?[0x5f7135,0x637435,0x7e8341]:
    ci===29?greens.umbrella:ci===21?greens.cork:ci===16?greens.gum:
    palmy||ci===0?greens.evergreen:greens.deciduous;
  // Woodland follows the actual routing, preserving open sight lines through doglegs.
  for(const sign of [-1,1]){
    const depth=sparse?1:3;
    for(let row=0;row<depth;row++){
      for(let d=-13+rng()*9;d<(ci<0?410:pin.d+38);d+=5+rng()*(sparse?22:6)){
        const center=hole.center(clamp(d,0,pin.d));
        const offset=(ci===-1?74:28)+row*14+rng()*11+sin(d/32)*4;
        const x=center+sign*offset;
        if(shrub){
          if(links || rng()<.58)continue;
          if(desert){
            const y=hole.height(x,d),H=2+4*rng();
            if(hole.lie(x,d)!=='rough')continue;
            if(ci===14){
              saguaro(g,x,y,d,H,rand);
              shadow(x+1,d+.68,1.56,.53,.58);
            }else if(ci===18){
              palms(g,x,y-.28,d,H*2,rand);
              shadow(x+H,d+H*.61,H*.61,H*.42,.57);
            }
            continue;
          }
        }
        if(sparse&&rng()<.43)continue;
        tree(x,d,(pine?14:9)+rng()*11+(row===0?0:3));
      }
    }
    // The native rough changes in patches. On open links, leave grass
    // between clumps of whin, and reserve the blooms for exposed banks.
    for(let i=0;i<(shrub?315:172);i++){
      let d=rng()*(pin.d+43)-8;
      if(i<48)d=i<22?rng()*30-4:pin.d+rng()*48-20;
      const cx=hole.center(clamp(d,0,pin.d)),x=cx+sign*(12+rng()*35);
      if(hole.lie(x,d)!=='rough')continue;
      if(d>pin.d-32&&Math.abs(x-pin.x)<23)continue;
      const h=rng()*(shrub?.78:1.8)+.32;
      const bloom=style==='azalea'&&rng()<.68;
      const bush=brush[rng()*brush.length|0],bud=flowers[rng()*flowers.length|0];
      const patch=sin(d*.13+sign*hi)+cos(x*.26);
      const gorse=links&&patch>(ci===27?.42:ci===28?1.67:1.14)&&Math.abs(x-cx)>24;
      const grass=(tussock&&!gorse&&(ci===11||patch<1.23))||(desert&&patch<.8);
      const flower=bloom&&patch>.18;
      const dense=gorse||flower||ci===19||ci===32;
      const size=gorse?h*1.72:grass?Math.min(h,.85)*(ci===11?.59:1):dense?h:h*.72;
      const tint=grass?pick(blades):bush;
      for(let j=0;j<5;j++){
        const off=(j-2)*h*.55;
        if(hole.lie(x+off,d)!=='rough')continue;
        const scale=.75+rng()*.4;
        const X=x+off,D=d+sin(j)*h*.43;
        if((!dense&&j%2===1)||hole.lie(X,D)!=='rough')continue;
        const y=hole.height(X,D);
        const w=grass?1.14+sin(j)*.36:1.68;
        const blade=grass||(!dense&&j!==2&&patch<.45);
        crowns.tuft(X,y+size*.32,D,size*w,size*scale,tint,blade?3:0,.92+rand()*.16);
        if(flower||(gorse&&ci===27&&rand()<.32)){
          crowns.tuft(X,y+size*.55,D-size*.28,size*1.2,size*.72,flower?bud:0xe2b329,2);
        }
      }
      shadow(x+size*.23,d+size*.28,size*1.85,size*.74,grass?.31:.55);
    }
  }
  if(!sparse){
    for(let x=-73;x<75;x+=6+rng()*6){
      if(Math.abs(x)>20||hi%3!==2)tree(pin.x+x,pin.d+41+rng()*15,10+rng()*15);
    }
    for(const sign of [-1,1]){
      for(let i=0;i<5;i++)tree(sign*(12+i*2.8),10+i*4+rng()*3,11+rng()*9);
    }
  }
  if(ci===0&&(hi===11||hi===12)){
    azaleas(hole,crowns,shadow,rand);
    // The pines behind the flowers are beyond the back boundary.
    for(let i=-11;i<=11;i++){
      const x=pin.x+i*3.62+rand()*2,d=pin.d+51+rand()*11,H=17+rand()*12;
      canopy(g,crowns,'pine',x,hole.height(x,d),d,H,H*.24,rand,0);
    }
  }
  // Open dunes need a broken, low horizon. Woodland courses use a denser
  // canopy, retaining the same random samples for downstream landmarks.
  const wooded=!sparse||ci===19;
  if(wooded)woodland(hole,crowns,rand);
  for(let i=0;i<184;i++){
    const half=ci<0?205:pin.d*.5;
    const a=tau*i/184,x=sin(a)*(105+rng()*53),d=half+cos(a)*(half+68+rng()*27);
    const h=(sparse?5:10)*(1+rng());
    if(wooded||(hole.ocean&&(x*hole.ocean.side>17||hole.lie(x,d)==='water')))continue;
    const y=hole.height(clamp(x,bounds.left,bounds.right),clamp(d,bounds.near,bounds.far));
    if(desert||exposed){
      if(sin(a*13+hi)+cos(6*a)<.25||ci===35)continue;
      crowns.tuft(x,y+h*.07,d,h*1.4,h*.44,pick(brush));
    }else{
      const kind=species(ci,pine||ci===0,false,rand());
      const spire=kind==='spruce';
      crowns.tuft(x,y+h*.32,d,h*(spire?.68:1.42),h*1.26,pick(greens[kind]),spire?1:0);
    }
  }
  crowns.show(world,haze);
  return trees;
}
