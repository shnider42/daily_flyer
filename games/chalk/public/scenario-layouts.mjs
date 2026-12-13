// Seeded route-first map families. Roads share their actual centerlines with
// rendering, reserved clearance and the vehicle route graph.
import { segmentSolidEntry } from './terrain-geometry.mjs';
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const point = (x,y) => ({x:Math.round(x*10)/10,y:Math.round(y*10)/10});
export const SCENARIO_MAP_LAYOUTS = Object.freeze([
  {id:'settlements',label:'Scattered villages',description:'Uneven settlements, field boundaries and winding farm lanes.'},
  {id:'old-town',label:'Organic old town',description:'Crooked streets, courtyard clusters and narrower connecting passages.'},
  {id:'radial',label:'Spokes & broken rings',description:'An off-center hub, curved perimeter routes and several approaches.'},
  {id:'valley',label:'Valley & side passes',description:'A winding main route with connected bypasses and rocky shoulders.'},
  {id:'braided-river',label:'Braided river',description:'Meandering channels, islands and three usable vehicle crossings.'},
  {id:'compounds',label:'Compounds & yards',description:'Separate enclosed sites linked by service roads and broad gates.'},
].map(Object.freeze));
export function resolveScenarioLayout(config) {
  return SCENARIO_MAP_LAYOUTS.some(item=>item.id===config.mapLayout)?config.mapLayout:
    ({urban:'old-town',rural:'settlements',industrial:'compounds',river:'braided-river'}[config.mapType]||'old-town');
}
export function shapeBounds(points,pad=0) {
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const x=Math.min(...xs)-pad,y=Math.min(...ys)-pad;
  return {x,y,w:Math.max(...xs)+pad-x,h:Math.max(...ys)+pad-y};
}
export function pointSegmentDistance(p,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
  const t=l?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/l,0,1):0;
  return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);
}
export function projectPointToRoad(p,road) {
  if(!road.points?.length) {
    return {x:clamp(p.x,road.x,road.x+road.w),y:clamp(p.y,road.y,road.y+road.h)};
  }
  let nearest=road.points[0],distance=dist(p,nearest);
  for(let i=1;i<road.points.length;i++) {
    const a=road.points[i-1],b=road.points[i],dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;
    const t=length?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/length,0,1):0;
    const projected={x:a.x+dx*t,y:a.y+dy*t},d=dist(p,projected);
    if(d<distance){nearest=projected;distance=d;}
  }
  return {...nearest};
}
export function distanceToRoad(p,road) {
  return dist(p,projectPointToRoad(p,road));
}
export function roadOverlapsRect(road,rect,pad=0) {
  if(road.points?.length) {
    const radius=(road.roadWidth||180)/2+pad;
    // Polygon padding is a true swept circle. Legacy movement rectangles use
    // conservative square padding, which would falsely consume corner plots.
    const shape=rect.points?rect:{...rect,points:[{x:rect.x,y:rect.y},{x:rect.x+rect.w,y:rect.y},{x:rect.x+rect.w,y:rect.y+rect.h},{x:rect.x,y:rect.y+rect.h}]};
    return road.points.some((p,i)=>i>0&&Number.isFinite(segmentSolidEntry(road.points[i-1],p,shape,radius)));
  }
  return rect.x<road.x+road.w+pad&&rect.x+rect.w>road.x-pad&&rect.y<road.y+road.h+pad&&rect.y+rect.h>road.y-pad;
}
function smooth(points,width,height) {
  // Interpolating splines pass through each named junction. This keeps the
  // visible road and graph connected at shared sites, including intermediate
  // junctions on a longer avenue.
  const sampled=[];
  for(let i=0;i<points.length-1;i++) {
    const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
    const n=Math.max(4,Math.ceil(dist(b,c)/85));
    for(let j=0;j<n;j++) {
      const t=j/n,t2=t*t,t3=t2*t;
      const axis=k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3);
      sampled.push(point(clamp(axis('x'),110,width-110),clamp(axis('y'),110,height-110)));
    }
  }
  sampled.push(point(points.at(-1).x,points.at(-1).y));
  return sampled.filter((p,i)=>!i||dist(p,sampled[i-1])>1);
}

function buildGraph(roads) {
  const nodes=[],edges=[],byPoint=new Map();
  const add=p=>{
    const key=p.x.toFixed(1)+':'+p.y.toFixed(1);
    if(byPoint.has(key))return byPoint.get(key);
    const id=nodes.length;nodes.push({...p,id});byPoint.set(key,id);return id;
  };
  for(const road of roads) {
    let a=add(road.points[0]);
    for(let i=1;i<road.points.length;i++){
      const b=add(road.points[i]);
      if(a!==b)edges.push({a,b,width:road.roadWidth,roadId:road.id,footOnly:!!road.footOnly,length:dist(nodes[a],nodes[b])});
      a=b;
    }
  }
  return {nodes,edges};
}

function addValleyRidges(roads,terrain,navigationSolids,width,height,rng) {
  const highway=roads.find(road=>road.id==='valley-highway'),spine=highway.points;
  const normal=spine.map((p,i)=>{const a=spine[Math.max(0,i-1)],b=spine[Math.min(spine.length-1,i+1)],d=dist(a,b)||1;return{x:-(b.y-a.y)/d,y:(b.x-a.x)/d};});
  const outer=spine.map(()=>135+rng()*70),inner=highway.roadWidth/2+38;
  for(const side of [-1,1])for(let i=0;i<spine.length-2;i+=2) {
    const indices=[i,i+1,i+2],offset=(index,r)=>point(spine[index].x+normal[index].x*r*side,spine[index].y+normal[index].y*r*side);
    const points=[...indices.map(index=>offset(index,inner)),...indices.slice().reverse().map(index=>offset(index,inner+outer[index]))];
    const shape={points,...shapeBounds(points)};
    if(shape.x<55||shape.y<55||shape.x+shape.w>width-55||shape.y+shape.h>height-55||roads.some(road=>roadOverlapsRect(road,shape,23)))continue;
    const id=`valley-ridge-${side}-${i}`;
    terrain.push({id,kind:'rock',...shape});
    navigationSolids.push({id,kind:'impassable-ground',...shape,points:points.map(p=>({...p}))});
  }
}

function addCompoundPerimeters(sites,roads,terrain,structuralSolids,enclosures,width,height) {
  const thickness=18,radius=clamp(width*.09,220,330),aspect={maintenance:[.98,1.08],freight:[1.10,.90],storage:[1.12,.96],workshop:[.94,1.04]};
  for(const site of sites.filter(site=>site.kind==='compound')) {
    const [ax,ay]=aspect[site.id]||[1,1],w=radius*2*ax,h=radius*2*ay;
    const cx=clamp(site.x+(site.x<width/2?-1:1)*radius*.65,w/2+44,width-w/2-44);
    const cy=clamp(site.y+(site.y<height/2?-1:1)*radius*.65,h/2+44,height-h/2-44);
    const enclosure={id:'compound-'+site.id,siteId:site.id,x:cx-w/2,y:cy-h/2,w,h,gates:[],wallIds:[]};
    const sides=[['north',true,enclosure.x,enclosure.y,w],['south',true,enclosure.x,enclosure.y+h-thickness,w],
      ['west',false,enclosure.x,enclosure.y+thickness,h-thickness*2],['east',false,enclosure.x+w-thickness,enclosure.y+thickness,h-thickness*2]];
    for(const [side,horizontal,x,y,length] of sides) {
      const count=Math.ceil(length/4),step=length/count,cells=[];
      for(let i=0;i<count;i++) {
        const p=horizontal?{x:x+(i+.5)*step,y:y+thickness/2}:{x:x+thickness/2,y:y+(i+.5)*step};
        cells.push(roads.filter(road=>distanceToRoad(p,road)<=(road.footOnly?22:road.roadWidth/2+25)+thickness/2+step));
      }
      let begin=0;
      for(let i=1;i<=count;i++) {
        if(i<count&&!!cells[i].length===!!cells[begin].length)continue;
        const offset=begin*step,extent=(i-begin)*step;
        const rect=horizontal?{x:x+offset,y,w:extent,h:thickness}:{x,y:y+offset,w:thickness,h:extent};
        if(cells[begin].length) {
          const touched=[...new Set(cells.slice(begin,i).flatMap(cell=>cell.map(road=>road.id)))];
          enclosure.gates.push({side,...rect,vehicle:touched.some(id=>!roads.find(road=>road.id===id).footOnly),roadIds:touched});
        } else if(extent>2) {
          const id=`${enclosure.id}:${side}:${begin}`;
          const solid={id,kind:'wall',material:'concrete',compoundId:enclosure.id,...rect};
          structuralSolids.push(solid);terrain.push({...solid});enclosure.wallIds.push(id);
        }
        begin=i;
      }
    }
    enclosures.push(enclosure);
  }
}

export function createScenarioLayout(config,rng) {
  const width=config.mapSize,height=Math.round(width*.8/40)*40,id=resolveScenarioLayout(config);
  const roads=[],sites=[],terrain=[],navigationSolids=[],structuralSolids=[],landmarks=[],crossings=[],enclosures=[];
  const margin=180,blue=point(margin,height*.53),red=point(width-margin,height*.47);
  const nodes={blue,red};
  const addSite=(key,u,v,label,{jitter=.06,kind='settlement'}={})=>{
    const p=point(clamp(u*width+(rng()-.5)*width*jitter,280,width-280),clamp(v*height+(rng()-.5)*height*jitter,230,height-230));
    nodes[key]=p;sites.push({id:key,...p,name:label,kind});landmarks.push({name:label,...p});return p;
  };
  const route=(name,keys,{roadWidth=166,kind='road',footOnly=false,bend=0,surface='dust'}={})=>{
    bend*=.65+rng()*.7;
    const knots=keys.map(k=>typeof k==='string'?nodes[k]:k);
    const expanded=[];
    for(let i=0;i<knots.length;i++){
      if(i&&bend){const a=knots[i-1],b=knots[i],d=dist(a,b)||1;expanded.push(point((a.x+b.x)/2-(b.y-a.y)/d*bend,(a.y+b.y)/2+(b.x-a.x)/d*bend));}
      expanded.push(knots[i]);
    }
    const points=smooth(expanded,width,height),bounds=shapeBounds(points,roadWidth/2);
    roads.push({id:name,points,roadWidth,kind,surface,footOnly,...bounds});
  };
  let objectiveIds=[];
  if(id==='settlements') {
    addSite('west-farm',.24,.56,'West farm');
    addSite('orchard',.40,.25,'Orchard hamlet');
    addSite('village',.53,.50,'Village workshop');
    addSite('estate',.64,.76,'South estate');
    addSite('east-farm',.78,.42,'East farm');
    addSite('upland',.71,.20,'Hill farm');
    addSite('pasture',.27,.80,'West pasture');
    route('farm-spine',['blue','west-farm','village','east-farm','red'],{bend:-30});
    route('orchard-lane',['west-farm','orchard','village'],{roadWidth:152,bend:24});
    route('upland-lane',['orchard','upland','east-farm'],{roadWidth:152,bend:-30});
    route('estate-lane',['village','estate','east-farm'],{roadWidth:156,bend:30});
    route('pasture-road',['west-farm','pasture','estate'],{roadWidth:152,bend:22});
    route('field-path',['orchard',{x:width*.37,y:height*.57},'pasture'],{roadWidth:48,footOnly:true,bend:-12,kind:'track'});
    objectiveIds=['orchard','village','estate'];
  } else if(id==='old-town') {
    addSite('west-gate',.22,.52,'West gate');
    addSite('north-court',.47,.22,'North courtyard');
    addSite('market',.51,.49,'Old market');
    addSite('south-court',.53,.78,'South courtyard');
    addSite('east-gate',.80,.46,'East gate');
    addSite('north-west',.28,.29,'Upper west district');
    addSite('north-east',.72,.28,'Upper east district');
    addSite('south-west',.29,.75,'Lower west district');
    addSite('south-east',.75,.68,'Lower east district');
    route('market-street',['blue','west-gate',{x:width*.35,y:height*.46},'market',{x:width*.67,y:height*.53},'east-gate','red'],{roadWidth:166});
    route('upper-street',['west-gate','north-west','north-court','north-east','east-gate'],{roadWidth:152});
    route('lower-street',['west-gate','south-west','south-court','south-east','east-gate'],{roadWidth:152});
    route('court-passages',['north-court','market','south-court'],{roadWidth:48,footOnly:true,bend:18,kind:'track'});
    route('west-alley',['north-west',{x:width*.35,y:height*.38},'west-gate'],{roadWidth:42,footOnly:true,kind:'track'});
    route('east-alley',['market',{x:width*.64,y:height*.65},'south-east'],{roadWidth:44,footOnly:true,kind:'track'});
    objectiveIds=['north-court','market','south-court'];
  } else if(id==='radial') {
    addSite('hub',.54,.48,'Civic square');
    const ring=[];
    for(let i=0;i<8;i++){
      const a=-Math.PI/2+i*Math.PI/4;
      const key='district-'+i;addSite(key,.52+Math.cos(a)*.27,.5+Math.sin(a)*.32,['North station','East quarter','East works','South works','South depot','South quarter','West works','West quarter'][i],{jitter:.05});ring.push(key);
    }
    route('west-approach',['blue',ring[6]],{bend:38});
    route('east-approach',[ring[2],'red'],{bend:-38});
    for(let i=0;i<ring.length;i++)if(i!==3)route('outer-arc-'+i,[ring[i],ring[(i+1)%ring.length]],{roadWidth:156,bend:-36});
    for(const i of [0,2,4,6,7])route('spoke-'+i,[ring[i],'hub'],{roadWidth:166,bend:(i%2?1:-1)*40});
    route('broken-ring-passage',[ring[3],ring[4]],{roadWidth:48,footOnly:true,kind:'track'});
    objectiveIds=[ring[0],'hub',ring[4]];
  } else if(id==='valley') {
    addSite('west-village',.24,.65,'Valley village');
    addSite('quarry',.37,.36,'Quarry pass');
    addSite('junction',.50,.54,'Valley junction');
    addSite('north-camp',.25,.27,'North camp');
    addSite('logging',.61,.78,'Logging camp');
    addSite('east-depot',.72,.43,'East depot');
    route('valley-highway',['blue',{x:width*.15,y:height*.55},'west-village','quarry','junction','east-depot',{x:width*.83,y:height*.50},'red'],{roadWidth:170});
    route('quarry-bypass',['west-village','north-camp','quarry'],{roadWidth:150,bend:-18});
    route('logging-bypass',['junction','logging','east-depot'],{roadWidth:154,bend:28});
    route('saddle-trail',['quarry',{x:width*.46,y:height*.72},'logging'],{roadWidth:48,footOnly:true,kind:'track'});
    route('east-scree-trail',['quarry',{x:width*.61,y:height*.24},'east-depot'],{roadWidth:44,footOnly:true,kind:'track'});
    objectiveIds=['west-village','junction','east-depot'];
  } else if(id==='braided-river') {
    const bankFraction=.27+(rng()-.5)*.04,bankLeft=bankFraction*width,bankRight=(1-bankFraction)*width;
    for(const [key,u,v,name] of [['west-bank',bankFraction,.52,'West bank'],['east-bank',1-bankFraction,.48,'East bank']])addSite(key,u,v,name,{jitter:0});
    route('west-bank-entry',['blue','west-bank'],{roadWidth:166,bend:-35});
    route('east-bank-entry',['east-bank','red'],{roadWidth:166,bend:35});
    const bridgeYs=[.22,.5,.78].map(v=>Math.round(height*(v+(rng()-.5)*.045)/40)*40);
    bridgeYs.forEach((y,i)=>{
      const left='left-crossing-'+i,right='right-crossing-'+i,mid='crossing-'+i,spanWidth=i===1?196:180;
      nodes[left]=point(bankLeft,y);nodes[right]=point(bankRight,y);
      nodes[mid]=point(width*.5,y);sites.push({id:mid,...nodes[mid],name:['North bridge','Island causeway','South bridge'][i],kind:'crossing'});
      landmarks.push({name:sites.at(-1).name,...nodes[mid]});
      route('bridge-'+i,[left,mid,right],{roadWidth:spanWidth,kind:'bridge',surface:'stone'});
      terrain.push({id:'bridge-deck-'+i,kind:'bridge',x:bankLeft,y:y-spanWidth/2,w:bankRight-bankLeft,h:spanWidth,roadId:'bridge-'+i});
      // Bank routes are explicit connections to every crossing.
      route('west-bank-route-'+i,['west-bank',left],{roadWidth:156,bend:-28});
      route('east-bank-route-'+i,['east-bank',right],{roadWidth:156,bend:28});
      crossings.push({id:'bridge-'+i,y,width:spanWidth,vehicle:true});
    });
    route('west-bank-trail',['left-crossing-0',{x:width*.19,y:height*.35},'left-crossing-1'],{roadWidth:48,kind:'track',footOnly:true,bend:-24});
    route('east-bank-trail',['right-crossing-1',{x:width*.81,y:height*.65},'right-crossing-2'],{roadWidth:48,kind:'track',footOnly:true,bend:24});
    const phase=rng()*Math.PI*2,channelWidth=clamp(width*.055,100,175);
    const centerAt=y=>width*.5+Math.sin(y/height*Math.PI*2+phase)*width*.045;
    const forkAt=y=>Math.max(0,Math.sin(clamp((y/height-.24)/.52,0,1)*Math.PI))*width*.105;
    const cuts=new Set([0,height]);
    for(let y=40;y<height;y+=40)cuts.add(y);
    for(const crossing of crossings){cuts.add(clamp(crossing.y-crossing.width/2-8,0,height));cuts.add(clamp(crossing.y+crossing.width/2+8,0,height));}
    const ys=[...cuts].sort((a,b)=>a-b);
    let serial=0;
    for(let i=1;i<ys.length;i++) {
      const y0=ys[i-1],y1=ys[i],middle=(y0+y1)/2;
      if(crossings.some(c=>Math.abs(middle-c.y)<c.width/2+8))continue;
      for(const side of [-1,1]) {
        const c0=centerAt(y0)+side*forkAt(y0),c1=centerAt(y1)+side*forkAt(y1);
        const points=[point(c0-channelWidth/2,y0),point(c0+channelWidth/2,y0),point(c1+channelWidth/2,y1),point(c1-channelWidth/2,y1)];
        const bounds=shapeBounds(points),name='river-channel-'+serial++;
        terrain.push({id:name,kind:'river',points,bankEdges:[[points[0],points[3]],[points[1],points[2]]],...bounds});
        navigationSolids.push({id:name,kind:'impassable-ground',points:points.map(p=>({...p})),...bounds});
      }
    }
    objectiveIds=['crossing-0','crossing-1','crossing-2'];
  } else {
    addSite('maintenance',.24,.33,'Maintenance compound',{kind:'compound'});
    addSite('freight',.69,.27,'Freight compound',{kind:'compound'});
    addSite('terminal',.51,.51,'Transfer terminal',{kind:'yard'});
    addSite('storage',.33,.73,'Storage compound',{kind:'compound'});
    addSite('workshop',.78,.66,'Workshop compound',{kind:'compound'});
    route('service-spine',['blue','terminal','red'],{roadWidth:170,bend:25,surface:'concrete'});
    route('west-service',['blue','maintenance','terminal'],{roadWidth:156,bend:-20,surface:'concrete'});
    route('north-haul',['maintenance','freight'],{roadWidth:154,bend:-35,surface:'concrete'});
    route('freight-access',['freight','terminal'],{roadWidth:156,bend:20,surface:'concrete'});
    route('storage-access',['terminal','storage'],{roadWidth:156,bend:20,surface:'concrete'});
    route('south-haul',['storage','workshop'],{roadWidth:156,bend:25,surface:'concrete'});
    route('east-service',['terminal','workshop','red'],{roadWidth:156,bend:-15,surface:'concrete'});
    route('west-personnel',['maintenance','storage'],{roadWidth:44,kind:'track',footOnly:true});
    route('east-personnel',['freight','workshop'],{roadWidth:44,kind:'track',footOnly:true});
    objectiveIds=['freight','terminal','storage'];
  }
  if(id==='valley')addValleyRidges(roads,terrain,navigationSolids,width,height,rng);
  if(id==='compounds')addCompoundPerimeters(sites,roads,terrain,structuralSolids,enclosures,width,height);
  const center=nodes[objectiveIds[1]];
  return {id,width,height,roads,roadGraph:buildGraph(roads),sites,terrain,navigationSolids,structuralSolids,crossings,enclosures,landmarks,
    anchors:{blue,red,center},objectiveSites:objectiveIds.map(key=>sites.find(site=>site.id===key)||{id:key,...nodes[key],name:key})};
}
