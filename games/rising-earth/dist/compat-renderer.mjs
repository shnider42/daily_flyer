import * as THREE from './vendor/three.module.js';

// A lower-detail renderer for devices that cannot create a WebGL context.
// It projects the real scene and animated actor meshes. Gameplay, positions,
// hit detection, and terrain height sampling remain owned by the main game.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const srgb=n=>n<=.0031308?n*12.92:1.055*Math.pow(Math.max(0,n),1/2.4)-.055;
const css=(r,g,b,a=1)=>`rgba(${Math.round(clamp(r,0,1)*31)*8},${Math.round(clamp(g,0,1)*31)*8},${Math.round(clamp(b,0,1)*31)*8},${clamp(a,0,1)})`;
const rgb=c=>[srgb(c?.r??.6),srgb(c?.g??.7),srgb(c?.b??.7)];

export class CompatibilityRenderer {
  constructor({canvas}={}) {
    this.domElement=canvas||document.createElement('canvas');
    this.context=this.domElement.getContext('2d',{alpha:false});
    if(!this.context)throw new Error('Canvas 2D is unavailable in this browser.');
    this.isCompatibilityRenderer=true;
    this.shadowMap={enabled:false,type:null};
    this.capabilities={isWebGL2:false};
    this.outputColorSpace=THREE.SRGBColorSpace;this.toneMappingExposure=1;this.autoClear=true;
    this.info={autoReset:true,render:{calls:0,triangles:0},reset(){this.render.calls=0;this.render.triangles=0;}};
    this.maxTriangles=10500;this.maxPixels=460800;
    this._pixelRatio=1;this._width=1;this._height=1;
    this._geometry=new WeakMap();this._textures=new WeakMap();this._triangles=[];this._objects=[];this._sprites=[];
    this._modelView=new THREE.Matrix4();this._instance=new THREE.Matrix4();this._world=new THREE.Matrix4();
    this._projectionView=new THREE.Matrix4();this._frustum=new THREE.Frustum();this._sphere=new THREE.Sphere();
    this._point=new THREE.Vector3();this._direction=new THREE.Vector3();this._scale=new THREE.Vector3();this._quat=new THREE.Quaternion();
    this._light=new THREE.Vector3(-.45,.82,.35).normalize();this._lightView=new THREE.Vector3();this._instanceColor=new THREE.Color();
    this._positions=new Float32Array(0);this._overlay=false;
    this._pseudoContext={RENDERER:0x1f01,getExtension:()=>null,getParameter:()=> 'Canvas 2D compatibility renderer'};
  }
  setPixelRatio(value){this._pixelRatio=clamp(Number(value)||1,.25,2);}
  getPixelRatio(){return this._pixelRatio;}
  setSize(width,height,updateStyle=true){
    this._width=width;this._height=height;
    const w=Math.max(1,Math.round(width*this._pixelRatio)),h=Math.max(1,Math.round(height*this._pixelRatio));
    const scale=Math.min(1,Math.sqrt(this.maxPixels/(w*h)),960/w);
    const bw=Math.max(1,Math.round(w*scale)),bh=Math.max(1,Math.round(h*scale));
    if(this.domElement.width!==bw)this.domElement.width=bw;
    if(this.domElement.height!==bh)this.domElement.height=bh;
    if(updateStyle){this.domElement.style.width=`${width}px`;this.domElement.style.height=`${height}px`;}
    this.context.imageSmoothingEnabled=true;
  }
  getSize(target){return target.set(this._width,this._height);}
  getDrawingBufferSize(target){return target.set(this.domElement.width,this.domElement.height);}
  getContext(){return this._pseudoContext;}
  compile(){}
  compileAsync(){return Promise.resolve();}
  setClearColor(){}
  clear(){this._overlay=false;this.context.setTransform(1,0,0,1,0,0);this.context.clearRect(0,0,this.domElement.width,this.domElement.height);}
  clearDepth(){this._overlay=true;}
  dispose(){this._geometry=new WeakMap();this._textures=new WeakMap();this._triangles.length=this._sprites.length=this._objects.length=0;}

  _geometryData(geometry,lod=0){
    let entries=this._geometry.get(geometry);
    if(!entries)this._geometry.set(geometry,entries=new Map());
    const attr=geometry.attributes.position,cattr=geometry.attributes.color,uvattr=geometry.attributes.uv;
    const existing=entries.get(lod);
    if(existing&&existing.version===attr.version&&existing.count===attr.count)return existing;
    const positions=[],colors=[],uv=[],indices=[];
    const sourceIndex=geometry.index?.array;
    const grid=geometry.type==='PlaneGeometry'&&geometry.parameters?.widthSegments>16&&geometry.parameters?.heightSegments>16;
    const add=(i)=>{positions.push(attr.getX(i),attr.getY(i),attr.getZ(i));if(cattr)colors.push(cattr.getX(i),cattr.getY(i),cattr.getZ(i));if(uvattr)uv.push(uvattr.getX(i),uvattr.getY(i));};
    if(grid){
      // Rebuild shared edges on a smaller regular grid. Never discard arbitrary
      // triangles: every retained cell has both faces and adjacent cells share
      // exact vertices, so the terrain cannot develop holes between samples.
      const nx=geometry.parameters.widthSegments,ny=geometry.parameters.heightSegments;
      const step=Math.max(1,Math.ceil(Math.max(nx,ny)/44)),xs=[],ys=[];
      for(let x=0;x<nx;x+=step)xs.push(x);xs.push(nx);
      for(let y=0;y<ny;y+=step)ys.push(y);ys.push(ny);
      const used=sourceIndex&&sourceIndex.length<nx*ny*6?new Set(sourceIndex):null;
      for(const y of ys)for(const x of xs)add(y*(nx+1)+x);
      for(let y=0;y<ys.length-1;y++)for(let x=0;x<xs.length-1;x++){
        const a=y*xs.length+x,b=(y+1)*xs.length+x,c=b+1,d=a+1;
        const sa=ys[y]*(nx+1)+xs[x],sb=ys[y+1]*(nx+1)+xs[x],sc=ys[y+1]*(nx+1)+xs[x+1],sd=ys[y]*(nx+1)+xs[x+1];
        if(!used||(used.has(sa)&&used.has(sb)&&used.has(sc)&&used.has(sd)))indices.push(a,b,d,b,c,d);
      }
    }else{
      if(!geometry.boundingBox)geometry.computeBoundingBox();
      const b=geometry.boundingBox,span=Math.max(b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z);
      const total=sourceIndex?.length||attr.count;
      const simplify=total>240&&!geometry.userData?.keepCompatibilityDetail;
      if(simplify){
        // Position clustering collapses whole geometric edges rather than
        // dropping faces; it is cached per geometry and distance tier.
        const cell=span>15?(lod===0?.16:lod===1?.32:.55):Math.max(.018,span/(lod===0?18:lod===1?11:7));
        const map=new Map(),remap=new Uint32Array(attr.count),samples=[];
        for(let i=0;i<attr.count;i++){
          const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i),key=`${Math.round(x/cell)},${Math.round(y/cell)},${Math.round(z/cell)}`;
          let index=map.get(key);
          if(index===undefined){index=samples.length;map.set(key,index);samples.push({x:0,y:0,z:0,r:0,g:0,b:0,u:0,v:0,n:0});}
          remap[i]=index;const s=samples[index];s.x+=x;s.y+=y;s.z+=z;s.n++;
          if(cattr){s.r+=cattr.getX(i);s.g+=cattr.getY(i);s.b+=cattr.getZ(i);}
          if(uvattr){s.u+=uvattr.getX(i);s.v+=uvattr.getY(i);}
        }
        for(const s of samples){positions.push(s.x/s.n,s.y/s.n,s.z/s.n);if(cattr)colors.push(s.r/s.n,s.g/s.n,s.b/s.n);if(uvattr)uv.push(s.u/s.n,s.v/s.n);}
        const faces=new Set();
        for(let i=0;i+2<total;i+=3){
          const a=remap[sourceIndex?sourceIndex[i]:i],b=remap[sourceIndex?sourceIndex[i+1]:i+1],c=remap[sourceIndex?sourceIndex[i+2]:i+2];
          if(a===b||b===c||a===c)continue;
          const key=a<b&&a<c?`${a},${b},${c}`:b<c?`${b},${c},${a}`:`${c},${a},${b}`;
          if(!faces.has(key)){faces.add(key);indices.push(a,b,c);}
        }
      }else{
        for(let i=0;i<attr.count;i++)add(i);
        if(sourceIndex)for(const i of sourceIndex)indices.push(i);else for(let i=0;i<attr.count;i++)indices.push(i);
      }
    }
    const data={position:new Float32Array(positions),color:cattr?new Float32Array(colors):null,uv:uvattr?new Float32Array(uv):null,indices:new Uint32Array(indices),version:attr.version,count:attr.count,grid};
    entries.set(lod,data);return data;
  }

  _textureData(texture){
    if(!texture)return null;let cached=this._textures.get(texture);if(cached)return cached;
    let image=texture.image;if(!image)return null;
    if(image.data){
      if(!image.width||!image.height)return null;
      const source=image,c=document.createElement('canvas');c.width=source.width;c.height=source.height;
      const ctx=c.getContext('2d'),pixels=ctx.createImageData(c.width,c.height),channels=source.data.length/(c.width*c.height);
      for(let i=0;i<c.width*c.height;i++){pixels.data[i*4]=source.data[i*channels];pixels.data[i*4+1]=source.data[i*channels+1]??source.data[i*channels];pixels.data[i*4+2]=source.data[i*channels+2]??source.data[i*channels];pixels.data[i*4+3]=channels===4?source.data[i*channels+3]:255;}
      ctx.putImageData(pixels,0,0);image=c;
    }
    if(!image.width||!image.height)return null;
    cached={image,flipY:texture.flipY!==false};this._textures.set(texture,cached);return cached;
  }

  _background(scene,camera){
    const ctx=this.context,w=this.domElement.width,h=this.domElement.height,top=this._skyTop||rgb(scene.background),bottom=this._skyBottom||rgb(scene.fog?.color||scene.background);
    const gradient=ctx.createLinearGradient(0,0,0,h);gradient.addColorStop(0,css(...top));gradient.addColorStop(.75,css(...bottom));gradient.addColorStop(1,css(...bottom));
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    if(!this._water)return;
    camera.getWorldDirection(this._direction);this._direction.y=0;
    if(this._direction.lengthSq()<.001)this._direction.set(0,0,-1);else this._direction.normalize();
    this._direction.transformDirection(camera.matrixWorldInverse);
    const horizon=clamp(h*.5-this._direction.y/Math.max(.02,-this._direction.z)*camera.projectionMatrix.elements[5]*h*.5,-h,h*2);
    if(horizon<h){const ocean=ctx.createLinearGradient(0,Math.max(0,horizon),0,h);ocean.addColorStop(0,css(...this._water.far));ocean.addColorStop(1,css(...this._water.color));ctx.fillStyle=ocean;ctx.fillRect(0,Math.max(0,horizon),w,h-Math.max(0,horizon));}
  }

  _clipNear(vertices,near){
    const output=[];
    for(let i=0;i<vertices.length;i++){
      const a=vertices[i],b=vertices[(i+1)%vertices.length],ai=a.z<=-near,bi=b.z<=-near;
      if(ai)output.push(a);
      if(ai!==bi){const t=(-near-a.z)/(b.z-a.z);output.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:-near,u:a.u+(b.u-a.u)*t,v:a.v+(b.v-a.v)*t});}
    }
    return output;
  }

  _ellipse(object,world,camera,color=null,cloud=false){
    world.decompose(this._point,this._quat,this._scale);this._point.applyMatrix4(camera.matrixWorldInverse);
    const depth=-this._point.z;if(depth<=camera.near||depth>=camera.far)return;
    const w=this.domElement.width,h=this.domElement.height,f=camera.projectionMatrix.elements[5]*h*.5/depth;
    const radius=object.geometry.boundingSphere?.radius||1;
    const rx=Math.max(Math.abs(this._scale.x),Math.abs(this._scale.z))*radius*f,ry=Math.abs(this._scale.y)*radius*f;
    const x=w*.5+this._point.x/depth*camera.projectionMatrix.elements[0]*w*.5,y=h*.5-this._point.y*f;
    if(rx<.6||ry<.6||x+rx<0||x-rx>w||y+ry<0||y-ry>h)return;
    const mat=object.material,c=color||mat.color||new THREE.Color(0xffffff),col=rgb(c),fog=cloud?Math.min(.16,this._fogFactor(depth)):this._fogFactor(depth);
    const fill=this._fogColor(col,fog),stroke=this._fogColor(col.map(v=>v*.82),fog);
    this._sprites.push({type:'ellipse',x,y,rx,ry,depth,fill,stroke,cloud,opacity:mat.opacity??1});
  }
  _fogFactor(depth){return this._fog?clamp((depth-this._fog.near)/(this._fog.far-this._fog.near),0,.96):0;}
  _fogColor(c,fog,opacity=1){const f=this._fogRGB;return css(c[0]*(1-fog)+f[0]*fog,c[1]*(1-fog)+f[1]*fog,c[2]*(1-fog)+f[2]*fog,opacity);}

  _collectMesh(object,world,camera,instanceColor=null,priority=2){
    const geometry=object.geometry,material=Array.isArray(object.material)?object.material[0]:object.material;
    if(!geometry?.attributes.position||!material||material.visible===false||material.opacity<=.005||material.isShaderMaterial||material.wireframe)return;
    // Inverted-hull outlines double work and occlude poorly under a painter.
    if(material.side===THREE.BackSide)return;
    if(!geometry.boundingSphere)geometry.computeBoundingSphere();
    this._sphere.copy(geometry.boundingSphere).applyMatrix4(world);
    if(!this._frustum.intersectsSphere(this._sphere))return;
    const distance=camera.position.distanceTo(this._sphere.center),lod=distance<14?0:distance<65?1:2;
    const terrain=geometry.type==='PlaneGeometry'&&geometry.parameters?.widthSegments>16&&!!geometry.attributes.color;
    if(priority>1&&this._triangles.length>=this.maxTriangles)return;
    const data=this._geometryData(geometry,lod),count=data.position.length/3,p=data.position;
    if(this._positions.length<p.length)this._positions=new Float32Array(p.length);
    const transformed=this._positions;
    this._modelView.multiplyMatrices(camera.matrixWorldInverse,world);const m=this._modelView.elements;
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=terrain&&this._water?Math.max(p[i+1],this._water.level):p[i+1],z=p[i+2];
      transformed[i]=m[0]*x+m[4]*y+m[8]*z+m[12];transformed[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13];transformed[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
    }
    const c=material.color||new THREE.Color(0xffffff),ic=instanceColor||{r:1,g:1,b:1};
    const base=[c.r*ic.r,c.g*ic.g,c.b*ic.b],colors=data.color,idx=data.indices,uv=data.uv;
    const source=material.map?.image,texture=(geometry.type==='PlaneGeometry'||geometry.type==='CircleGeometry')&&source&&(typeof source.getContext==='function'||source.data?.length===source.width*source.height*4)?this._textureData(material.map):null;
    const w=this.domElement.width,h=this.domElement.height,px=camera.projectionMatrix.elements[0]*w*.5,py=camera.projectionMatrix.elements[5]*h*.5,near=camera.near,far=camera.far;
    for(let j=0;j+2<idx.length;j+=3){
      const ai=idx[j],bi=idx[j+1],ci=idx[j+2],a3=ai*3,b3=bi*3,c3=ci*3;
      const ax=transformed[a3],ay=transformed[a3+1],az=transformed[a3+2],bx=transformed[b3],by=transformed[b3+1],bz=transformed[b3+2],cx=transformed[c3],cy=transformed[c3+1],cz=transformed[c3+2];
      if(az>-near&&bz>-near&&cz>-near||az<-far&&bz<-far&&cz<-far)continue;
      const abx=bx-ax,aby=by-ay,abz=bz-az,acx=cx-ax,acy=cy-ay,acz=cz-az;
      let nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx;
      const len=Math.hypot(nx,ny,nz);if(len<1e-9)continue;nx/=len;ny/=len;nz/=len;
      const facing=nx*ax+ny*ay+nz*az;if(material.side===THREE.FrontSide&&facing>=0)continue;if(facing>0){nx=-nx;ny=-ny;nz=-nz;}
      let light=material.isMeshBasicMaterial?1:clamp(.69+Math.max(0,nx*this._lightView.x+ny*this._lightView.y+nz*this._lightView.z)*.31,.54,1);
      let r=base[0],g=base[1],b=base[2];
      if(colors&&material.vertexColors){r*=(colors[a3]+colors[b3]+colors[c3])/3;g*=(colors[a3+1]+colors[b3+1]+colors[c3+1])/3;b*=(colors[a3+2]+colors[b3+2]+colors[c3+2])/3;}
      let fillRGB=[srgb(r)*light,srgb(g)*light,srgb(b)*light];
      if(terrain&&this._water&&(p[a3+1]+p[b3+1]+p[c3+1])/3<this._water.level+.05){fillRGB=this._water.color;light=1;}
      const a={x:ax,y:ay,z:az,u:uv?.[ai*2]||0,v:uv?.[ai*2+1]||0},bb={x:bx,y:by,z:bz,u:uv?.[bi*2]||0,v:uv?.[bi*2+1]||0},c0={x:cx,y:cy,z:cz,u:uv?.[ci*2]||0,v:uv?.[ci*2+1]||0};
      const vertices=az>-near||bz>-near||cz>-near?this._clipNear([a,bb,c0],near):[a,bb,c0];
      for(let k=1;k<vertices.length-1;k++){
        const v0=vertices[0],v1=vertices[k],v2=vertices[k+1];
        const x0=w*.5+v0.x/-v0.z*px,y0=h*.5-v0.y/-v0.z*py,x1=w*.5+v1.x/-v1.z*px,y1=h*.5-v1.y/-v1.z*py,x2=w*.5+v2.x/-v2.z*px,y2=h*.5-v2.y/-v2.z*py;
        if(Math.max(x0,x1,x2)<0||Math.min(x0,x1,x2)>w||Math.max(y0,y1,y2)<0||Math.min(y0,y1,y2)>h)continue;
        const area=Math.abs((x1-x0)*(y2-y0)-(y1-y0)*(x2-x0));if(area<(priority===1?.22:.7))continue;
        const depth=-(v0.z+v1.z+v2.z)/3,fog=material.fog===false?0:this._fogFactor(depth);
        // A coarse ground cell can span both sides of the player. Sorting its
        // average depth against individual shin/boot faces incorrectly paints
        // the ground over an upright actor. Draw nearby ground as the base
        // surface, then depth-sort actors and solid props normally above it.
        // Distant hills keep their regular depth order and occlusion.
        const surfacePass=terrain&&Math.min(-v0.z,-v1.z,-v2.z)<40;
        this._triangles.push({type:'triangle',surfacePass,x0,y0,x1,y1,x2,y2,depth,fill:this._fogColor(fillRGB,fog,material.opacity??1),opacity:material.opacity??1,texture:texture&&area>5?texture:null,u0:v0.u,v0:v0.v,u1:v1.u,v1:v1.v,u2:v2.u,v2:v2.v});
      }
    }
  }

  _textureTriangle(t){
    const ctx=this.context,img=t.texture.image,w=img.width,h=img.height;
    const u0=t.u0*w,u1=t.u1*w,u2=t.u2*w,v0=(t.texture.flipY?1-t.v0:t.v0)*h,v1=(t.texture.flipY?1-t.v1:t.v1)*h,v2=(t.texture.flipY?1-t.v2:t.v2)*h;
    const den=u0*(v1-v2)+u1*(v2-v0)+u2*(v0-v1);if(Math.abs(den)<1e-7)return;
    const a=(t.x0*(v1-v2)+t.x1*(v2-v0)+t.x2*(v0-v1))/den,b=(t.y0*(v1-v2)+t.y1*(v2-v0)+t.y2*(v0-v1))/den;
    const c=(t.x0*(u2-u1)+t.x1*(u0-u2)+t.x2*(u1-u0))/den,d=(t.y0*(u2-u1)+t.y1*(u0-u2)+t.y2*(u1-u0))/den;
    const e=(t.x0*(u1*v2-u2*v1)+t.x1*(u2*v0-u0*v2)+t.x2*(u0*v1-u1*v0))/den,f=(t.y0*(u1*v2-u2*v1)+t.y1*(u2*v0-u0*v2)+t.y2*(u0*v1-u1*v0))/den;
    ctx.save();ctx.clip();ctx.globalAlpha=t.opacity;ctx.transform(a,b,c,d,e,f);ctx.drawImage(img,0,0);ctx.restore();
  }

  render(scene,camera){
    if(this.info.autoReset)this.info.reset();
    scene.updateMatrixWorld();if(!camera.parent)camera.updateMatrixWorld();camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this._projectionView.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this._frustum.setFromProjectionMatrix(this._projectionView);
    this._lightView.copy(this._light).transformDirection(camera.matrixWorldInverse);
    this._fog=scene.fog?.isFog?scene.fog:null;this._fogRGB=rgb(scene.fog?.color||scene.background);
    this._triangles.length=this._sprites.length=this._objects.length=0;this._skyTop=this._skyBottom=this._water=null;
    const visit=(object,actor=false,effect=false)=>{
      if(!object.visible)return;
      actor=actor||object.name?.startsWith('actor:');effect=effect||object.name==='combat-effects'||object.name==='ki-aura';
      if(object.isMesh){
        const m=Array.isArray(object.material)?object.material[0]:object.material;
        if(m?.isShaderMaterial){
          if(m.uniforms.top&&m.uniforms.bottom){this._skyTop=rgb(m.uniforms.top.value);this._skyBottom=rgb(m.uniforms.bottom.value);}
          else if(m.uniforms.uDeep&&m.uniforms.uShallow){const c=m.uniforms.uDeep.value.clone().lerp(m.uniforms.uShallow.value,.40);this._water={color:rgb(c),far:rgb(c.clone().lerp(scene.fog.color,.35)),level:object.position.y};}
          // The animated aura still has its real torus/particle children.
        }else{
          const terrain=object.geometry.type==='PlaneGeometry'&&object.geometry.parameters?.widthSegments>16&&!!object.geometry.attributes.color;
          this._point.setFromMatrixPosition(object.matrixWorld);const distance=this._point.distanceToSquared(camera.position);
          this._objects.push({object,priority:terrain?0:actor||effect?1:object.isInstancedMesh?3:2,distance});
        }
      }else if(object.isSprite){
        this._point.setFromMatrixPosition(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse);const depth=-this._point.z;
        if(depth>camera.near&&depth<camera.far){const w=this.domElement.width,h=this.domElement.height,s=object.getWorldScale(this._scale),f=camera.projectionMatrix.elements[5]*h*.5/depth;this._sprites.push({type:'sprite',x:w*.5+this._point.x/depth*camera.projectionMatrix.elements[0]*w*.5,y:h*.5-this._point.y*f,rx:s.x*f*.5,ry:s.y*f*.5,depth,material:object.material});}
      }else if(object.isPoints&&effect){
        const p=object.geometry.attributes.position,mat=object.material;
        for(let i=0;i<Math.min(48,p.count);i++){this._point.fromBufferAttribute(p,i).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse);const depth=-this._point.z;if(depth<=camera.near)continue;const f=camera.projectionMatrix.elements[5]*this.domElement.height*.5/depth;this._sprites.push({type:'ellipse',x:this.domElement.width*.5+this._point.x*f,y:this.domElement.height*.5-this._point.y*f,rx:Math.max(1,mat.size*f),ry:Math.max(1,mat.size*f),depth,fill:mat.color.getStyle(),opacity:mat.opacity,cloud:true});}
      }
      for(const child of object.children)visit(child,actor,effect);
    };
    visit(scene);this._background(scene,camera);
    this._objects.sort((a,b)=>a.priority-b.priority||a.distance-b.distance);
    for(const entry of this._objects){
      const {object,priority}=entry;
      if(object.isInstancedMesh){
        const geo=object.geometry;if(!geo.boundingSphere)geo.computeBoundingSphere();
        const tris=(geo.index?.count||geo.attributes.position.count)/3,cloud=geo.type==='SphereGeometry'&&object.material.transparent&&object.material.isMeshBasicMaterial;
        const foliage=geo.type==='IcosahedronGeometry'&&object.count>130;
        const grass=tris<=4&&object.count>200;
        const limit=cloud?140:foliage?150:grass?130:80,stride=Math.max(1,Math.ceil(object.count/limit));
        for(let i=0;i<object.count;i+=stride){
          object.getMatrixAt(i,this._instance);const e=this._instance.elements;if(Math.abs(e[0])+Math.abs(e[1])+Math.abs(e[2])<1e-7)continue;
          this._world.multiplyMatrices(object.matrixWorld,this._instance);this._point.setFromMatrixPosition(this._world);
          const d=this._point.distanceTo(camera.position);if(!cloud&&d>(grass?32:foliage?155:190))continue;
          let color=null;if(object.instanceColor){object.getColorAt(i,this._instanceColor);color=this._instanceColor;}
          if(cloud||foliage)this._ellipse(object,this._world,camera,color,cloud);else this._collectMesh(object,this._world,camera,color,priority);
        }
      }else this._collectMesh(object,object.matrixWorld,camera,null,priority);
    }
    const commands=this._triangles.concat(this._sprites);
    commands.sort((a,b)=>Number(!!b.surfacePass)-Number(!!a.surfacePass)||b.depth-a.depth);
    const ctx=this.context;ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    for(const t of commands){
      if(t.type==='triangle'){
        const cx=(t.x0+t.x1+t.x2)/3,cy=(t.y0+t.y1+t.y2)/3,pad=t.opacity>.98&&!t.texture?.28:0;
        const a=pad/(Math.hypot(t.x0-cx,t.y0-cy)||1),b=pad/(Math.hypot(t.x1-cx,t.y1-cy)||1),c=pad/(Math.hypot(t.x2-cx,t.y2-cy)||1);
        ctx.beginPath();ctx.moveTo(t.x0+(t.x0-cx)*a,t.y0+(t.y0-cy)*a);ctx.lineTo(t.x1+(t.x1-cx)*b,t.y1+(t.y1-cy)*b);ctx.lineTo(t.x2+(t.x2-cx)*c,t.y2+(t.y2-cy)*c);ctx.closePath();
        if(!t.texture){ctx.fillStyle=t.fill;ctx.fill();}else this._textureTriangle(t);
      }else if(t.type==='ellipse'){
        ctx.globalAlpha=t.opacity;ctx.fillStyle=t.stroke||t.fill;ctx.beginPath();ctx.ellipse(t.x,t.y,t.rx,t.ry,0,0,Math.PI*2);ctx.fill();
        if(!t.cloud){ctx.fillStyle=t.fill;ctx.beginPath();ctx.ellipse(t.x-t.rx*.09,t.y-t.ry*.12,t.rx*.9,t.ry*.86,0,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
      }else{
        const texture=this._textureData(t.material.map);ctx.globalAlpha=t.material.opacity??1;
        if(texture)ctx.drawImage(texture.image,t.x-t.rx,t.y-t.ry,t.rx*2,t.ry*2);else{ctx.fillStyle=t.material.color?.getStyle()||'#ffffff';ctx.beginPath();ctx.ellipse(t.x,t.y,t.rx,t.ry,0,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
      }
    }
    this.info.render.calls=commands.length;this.info.render.triangles=this._triangles.length;
  }
}
