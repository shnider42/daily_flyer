import test from 'node:test';
import assert from 'node:assert/strict';
import {webglResolution,softwareResolution,resolutionScale} from '../dist/graphics-policy.mjs';
import {Renderer} from '../dist/renderer.mjs';
import {SoftwareRenderer} from '../dist/software.mjs';

test('large desktop and high-DPI windows stay within the selected GPU pixel budget',()=>{
  const budgets={low:960*540,medium:1920*1080,high:2560*1440};
  const caps={low:.8,medium:1.25,high:2};
  for(const [quality,budget] of Object.entries(budgets)){
    for(const [w,h,dpr] of [[1920,1080,1],[2560,1440,1.5],[3840,2160,2],[5120,1440,1.25],[1080,1920,2],[390,844,3]]){
      const size=webglResolution(w,h,dpr,quality);
      assert.ok(size.width*size.height<=budget,`${quality} ${w}×${h}`);
      assert.ok(size.pixelRatio<=Math.min(dpr,caps[quality]));
      assert.ok(Math.abs(size.width/size.height-w/h)<.01,'Viewport aspect is preserved within whole-pixel rounding');
    }
  }
  for(const [quality,expected] of Object.entries({low:[960,540],medium:[1920,1080],high:[2560,1440]})){
    const size=webglResolution(3840,2160,2,quality);
    assert.deepEqual([size.width,size.height],expected);
  }
});

test('adaptive resolution reduces pixel work without changing viewport shape or quality',()=>{
  const base=webglResolution(3840,2160,2,'medium');
  const reduced=webglResolution(3840,2160,2,'medium',.5);
  assert.equal(reduced.width*reduced.height,base.width*base.height/4);
  assert.equal(reduced.width/reduced.height,base.width/base.height);
  assert.equal(reduced.quality,'medium');
  assert.equal(reduced.scale,.5);
  for(const [value,wanted] of [[0,.5],[.6,.6],[2,1],[NaN,1],[Infinity,1]])assert.equal(resolutionScale(value),wanted);
});

test('software raster work is bounded on landscape and portrait displays',()=>{
  for(const [quality,width] of [['low',320],['medium',440],['high',640]]){
    const large=softwareResolution(3840,2160,quality);
    assert.equal(large.width,width);
    assert.ok(large.height<=440);
    const portrait=softwareResolution(1080,1920,quality);
    assert.equal(portrait.height,440);
    assert.ok(portrait.width<=width);
    const reduced=softwareResolution(3840,2160,quality,.5);
    assert.equal(reduced.width,width/2);
    assert.ok(reduced.width*reduced.height<=large.width*large.height/4);
  }
});

test('a temporarily empty viewport never creates invalid drawing-buffer dimensions',()=>{
  for(const [w,h] of [[0,0],[NaN,Infinity],[-1,-10]]){
    for(const size of [webglResolution(w,h,NaN,'unknown'),softwareResolution(w,h,'unknown')]){
      assert.ok(Number.isInteger(size.width)&&size.width>=1);
      assert.ok(Number.isInteger(size.height)&&size.height>=1);
      assert.equal(size.quality,'medium');
    }
  }
});

function viewport(run){
  const before=Object.fromEntries(['innerWidth','innerHeight','devicePixelRatio'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  Object.assign(globalThis,{innerWidth:3840,innerHeight:2160,devicePixelRatio:2});
  try{run();}finally{
    for(const [key,descriptor] of Object.entries(before)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
    }
  }
}

test('unchanged GPU dimensions do not reallocate its drawing buffer on quality or resize events',()=>viewport(()=>{
  const view=Object.create(Renderer.prototype);
  let resizeCount=0,projectionCount=0;
  Object.assign(view,{q:'medium',resolutionScale:1,canvas:{width:300,height:150},camera:{aspect:1,updateProjectionMatrix(){projectionCount++;}}});
  view.renderer={setSize(width,height){resizeCount++;Object.assign(view.canvas,{width,height});}};
  view.resize();view.resize();view.quality('medium');
  assert.equal(resizeCount,1);
  assert.equal(projectionCount,1);
  assert.equal(view.setResolutionScale(.5),true);
  assert.equal(view.setResolutionScale(.5),false);
  assert.equal(resizeCount,2);
  assert.deepEqual([view.getResolution().width,view.getResolution().height],[960,540]);
  view.quality('high');
  assert.equal(view.getResolution().scale,1,'An explicit quality choice starts with its full pixel budget');
  assert.deepEqual([view.canvas.width,view.canvas.height],[2560,1440]);
}));

test('software resize reuses pixel/depth buffers until internal dimensions actually change',()=>viewport(()=>{
  const view=Object.create(SoftwareRenderer.prototype);
  let allocations=0,surfaceWrites=0;
  const surface={};
  let width=0,height=0;
  Object.defineProperties(surface,{
    width:{get:()=>width,set:value=>{width=value;surfaceWrites++;}},
    height:{get:()=>height,set:value=>{height=value;surfaceWrites++;}}
  });
  Object.assign(view,{q:'medium',resolutionScale:1,surface,buf:{width:420,height:240},b:{createImageData(w,h){allocations++;return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)};}}});
  view.resize();
  const data=view.data,depth=view.depth;
  view.resize();view.quality('medium');
  assert.equal(allocations,1);assert.equal(surfaceWrites,2);
  assert.equal(view.data,data);assert.equal(view.depth,depth);
  assert.equal(view.setResolutionScale(.5),true);
  assert.equal(allocations,2);
  assert.equal(view.depth.length,220);
  assert.equal(view.getResolution().scale,.5);
  assert.equal(view.setResolutionScale(.5),false);
  assert.equal(allocations,2);
}));

test('device diagnostics tolerate blocked adapter information and query each GPU only once',()=>{
  for(const mode of ['available','private','error']){
    const view=Object.create(Renderer.prototype);
    let calls=0;
    view.renderer={getContext(){
      calls++;
      if(mode==='error')throw Error('Context not available');
      return {RENDERER:1,getExtension:()=>mode==='available'?{UNMASKED_RENDERER_WEBGL:2}:null,
        getParameter:key=>key===2?'ANGLE (Test adapter)':'WebGL renderer'};
    }};
    const info=view.getDeviceInfo();
    assert.equal(info.type,'webgl');
    assert.equal(info.label,mode==='available'?'ANGLE (Test adapter)':mode==='private'?'WebGL renderer':'WebGL');
    info.label='Changed externally';
    assert.notEqual(view.getDeviceInfo().label,info.label);
    assert.equal(calls,1);
  }
  assert.deepEqual(SoftwareRenderer.prototype.getDeviceInfo(),{type:'software',label:'Canvas compatibility'});
});
