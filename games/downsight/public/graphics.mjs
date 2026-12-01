const budgets={low:650000,auto:1550000,high:3000000};
export function bufferSize(width,height,dpr=1,quality='auto',adaptive=1){
  const pixelBudget=budgets[quality]||budgets.auto;
  const scale=Math.min(dpr,Math.sqrt(pixelBudget/(Math.max(1,width)*Math.max(1,height))))*adaptive;
  return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale)),scale};
}
export class GraphicsPolicy{
  constructor(renderer,settings){this.renderer=renderer;this.settings=settings;this.frames=[];this.adaptive=1;this.lastChange=0;this.samples=0;this.sum=0;this.max=0;this.info={};this.measurement=null;this.lastMeasurement=null;}
  resize(){
    const size=bufferSize(innerWidth,innerHeight,devicePixelRatio,this.renderer.isCompatibilityRenderer?'low':this.settings.quality,this.adaptive);
    if(this.renderer.isCompatibilityRenderer){const scale=Math.min(1,Math.sqrt(440000/(size.width*size.height)));size.width=Math.floor(size.width*scale);size.height=Math.floor(size.height*scale);}
    this.renderer.setPixelRatio(1);this.renderer.setSize(size.width,size.height,false);size.width=this.renderer.domElement.width;size.height=this.renderer.domElement.height;
    const shadows=this.settings.quality!=='low';this.renderer.shadowMap.enabled=shadows;
    this.info={...this.info,viewport:`${innerWidth}×${innerHeight}`,buffer:`${size.width}×${size.height}`,dpr:devicePixelRatio,quality:this.settings.quality,scale:size.scale};
  }
  sample(ms,active){
    if(!active||ms<=0||!Number.isFinite(ms))return;
    this.frames.push(ms);if(this.frames.length>1800)this.frames.shift();this.samples++;this.sum+=ms;this.max=Math.max(this.max,ms);
    if(this.measurement){const m=this.measurement;m.frames.push(ms);m.elapsed+=ms;if(m.elapsed>=30000){const sorted=[...m.frames].sort((a,b)=>a-b);this.lastMeasurement={...m.context,seconds:m.elapsed/1000,frames:sorted.length,fps:1000*sorted.length/m.elapsed,p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)],max:sorted.at(-1),endBuffer:this.info.buffer};this.measurement=null;}}
    if(this.settings.quality!=='auto'||this.frames.length<120||performance.now()-this.lastChange<6000)return;
    const recent=this.frames.slice(-120).sort((a,b)=>a-b),median=recent[60];
    const before=this.adaptive;if(median>25&&this.adaptive>.55)this.adaptive=Math.max(.55,this.adaptive*.85);else if(median<17&&this.adaptive<1)this.adaptive=Math.min(1,this.adaptive+.05);
    if(before!==this.adaptive){this.lastChange=performance.now();this.resize();}
  }
  startMeasurement(){this.measurement={elapsed:0,frames:[],context:{...this.info}};this.lastMeasurement=null;}
  report(){
    const frames=[...this.frames].sort((a,b)=>a-b),n=frames.length;
    const compat=this.renderer.isCompatibilityRenderer,gl=compat?null:this.renderer.getContext(),ext=gl?.getExtension('WEBGL_debug_renderer_info');
    return {...this.info,backend:compat?'Canvas compatibility':`WebGL ${this.renderer.capabilities.isWebGL2?'2':'1'}`,gpu:compat?'CPU rasterization':ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),frames:n,fps:n?1000/(frames.reduce((a,b)=>a+b,0)/n):0,p50:n?frames[Math.floor(n*.5)]:0,p95:n?frames[Math.floor(n*.95)]:0,max:n?frames[n-1]:0,drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,userAgent:navigator.userAgent,measurement:this.lastMeasurement};
  }
}
