import test from 'node:test';
import assert from 'node:assert/strict';
import { PARKS, fieldRadius } from '../public/parks.mjs';
import { getExteriorProps } from '../public/home-run.mjs';
import { getParkScenery, yankeeSpectator } from '../public/park-scenery.mjs';
import { SHEA_BOWL } from '../public/stadium-bowl.mjs';

const qualities=['low','auto','high'];
const landmarks={
  fenway:['monster-ladder-left','rooftop-sign-frame','lansdowne-cornice-0'],
  wrigley:['red-marquee','manual-board-crown','rooftop-cornice--1-0'],
  harbor:['harbor-water','harbor-bridge-deck','ferry-cabin','crane-tower--1'],
  maple:['treehouse-floor','tire-swing-rope','family-picnic--1-table'],
  sandlot:['water-tower-tank','rail-bridge-deck','boxcar-door-0'],
  schoolyard:['campus-clock','court-midline','playground-mural-panel'],
  shea:['horseshoe-deck-0-3','apple-leaf','queens-airplane-wings','scoreboard-orange-crown'],
  yankee:['frieze-0','frieze-arch-0-0','monument-0','center-crown','subway-car-0','short-porch-rail'],
  pnc:['allegheny-river','clemente-bridge-top-rail','downtown-pyramid-crown','clemente-wall-number'],
  oracle:['mccovey-cove','arcade-brick-face-5','glove-web-top','bay-bridge-deck'],
  cascade:['rail-viaduct-deck','cascade-ridge-2','evergreen-grove-0-crown-0-0','open-canopy-roof-1-0'],
  mesa:['sunburst-disc','copper-canopy-roof-0','sandstone-terrace-cap','garden-cactus-0-trunk'],
  tidewater:['marina-water','wave-crest-0','deco-tower-0','promenade-palm-0-crown'],
};

test('Shea forms one continuous broad circular bowl with deep tiers and an open outfield',()=>{
  const items=getParkScenery('shea','low').items;
  for(const [level,d] of SHEA_BOWL.levels.entries()){
    const decks=items.filter(item=>item.id.startsWith('shea-horseshoe-deck-')&&item.id.endsWith(`-${level}`));
    assert(decks.length>=24,'the visible bowl must remain smoothly rounded');
    let lowZ=Infinity;
    for(const [i,deck] of decks.entries()){
      const [a,b,c,e]=deck.points;
      const radii=deck.points.map(p=>Math.hypot(p.x,p.z-SHEA_BOWL.centerZ));
      assert(Math.abs(radii[0]-radii[1])<1e-8&&Math.abs(radii[2]-radii[3])<1e-8,'tiers must share a circular center rather than pinch behind home');
      assert(radii[2]-radii[0]>=17-1e-8,'each tier must have substantial seating depth');
      assert(c.y-a.y>=7,'the decks must rise clearly above the field');
      if(i){assert.deepEqual(decks[i-1].points[1],a);assert.deepEqual(decks[i-1].points[2],e);}
      lowZ=Math.min(lowZ,...deck.points.map(p=>p.z));
    }
    assert(lowZ<-24,'the bowl must wrap around behind the plate');
    assert(decks[0].points[0].x>65&&decks.at(-1).points[1].x<-65,'the outfield opening must stay broad');
  }
  assert(items.some(item=>item.id==='shea-bowl-outer-shell-0'));
  assert(items.some(item=>item.id==='shea-bowl-foul-apron-0'));
  assert(!getExteriorProps('shea').some(item=>item.id.startsWith('shea-pavilion-')),'generic rooftop pavilions must not replace the Shea bowl');
});

test('each park retains its distinct identity landmarks at every graphics quality',()=>{
  const themes=new Set();
  for(const id of Object.keys(PARKS))for(const quality of qualities){
    const scene=getParkScenery(id,quality),ids=new Set(scene.items.map(item=>item.id));
    assert.equal(scene.id,id);themes.add(scene.theme);
    for(const name of landmarks[id])assert(ids.has(`${id}-${name}`),`${id} ${quality} lost ${name}`);
    assert.equal(ids.size,scene.items.length,`${id} has ambiguous descriptor IDs`);
  }
  assert.equal(themes.size,Object.keys(PARKS).length);
});

test('graphics tiers reduce optional detail within a bounded reusable scenery budget',()=>{
  for(const id of Object.keys(PARKS)){
    const [low,balanced,high]=qualities.map(q=>getParkScenery(id,q));
    assert(low.items.length<balanced.items.length&&balanced.items.length<high.items.length);
    assert(balanced.items.length<600&&high.items.length<1000);
    assert(high.items.filter(item=>item.kind==='label').length<=8,'bounded sign texture budget');
    for(const [q,scene] of qualities.map((q,i)=>[q,[low,balanced,high][i]]))assert.equal(getParkScenery(id,q),scene);
    for(const item of low.items)assert.equal(high.items.find(candidate=>candidate.id===item.id),item);
    for(const item of balanced.items)assert(item.detail<=1);
    assert(Object.isFrozen(high)&&Object.isFrozen(high.items));
  }
  assert.equal(getParkScenery('unknown','sharp'),getParkScenery('harbor','auto'));
});

test('shared scene geometry is finite, immutable, and non-degenerate for both renderers',()=>{
  const finitePoint=p=>assert(p&&['x','y','z'].every(key=>Number.isFinite(p[key])));
  for(const id of Object.keys(PARKS))for(const item of getParkScenery(id,'high').items){
    assert(Object.isFrozen(item));assert([0,1,2].includes(item.detail));assert(/^#[0-9a-f]{6}$/i.test(item.color));
    if(item.kind==='line'){
      finitePoint(item.a);finitePoint(item.b);
      assert(Object.isFrozen(item.a)&&Object.isFrozen(item.b));
      assert(Math.hypot(item.a.x-item.b.x,item.a.y-item.b.y,item.a.z-item.b.z)>.001);
      assert(item.radius>0);
    }else if(item.kind==='polygon'){
      assert(Object.isFrozen(item.points)&&item.points.length>=3);item.points.forEach(finitePoint);
      const [a,b,c]=item.points,ab={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},ac={x:c.x-a.x,y:c.y-a.y,z:c.z-a.z};
      assert(Math.hypot(ab.y*ac.z-ab.z*ac.y,ab.z*ac.x-ab.x*ac.z,ab.x*ac.y-ab.y*ac.x)>1e-6,`${item.id} has no surface`);
    }else{
      finitePoint(item);
      for(const key of ['width','height','depth','radius'])if(key in item)assert(item[key]>0);
      if('rotation' in item)assert(Number.isFinite(item.rotation));
      if(item.kind==='label'){assert(item.text.length>0&&item.text.length<40);assert(item.ink&&item.bg);}
    }
  }
});

test('nearby home-run building trim stays on the existing collidable facade',()=>{
  for(const id of Object.keys(PARKS)){
    const props=new Map(getExteriorProps(id).map(prop=>[prop.id,prop]));
    const attached=getParkScenery(id,'high').items.filter(item=>item.surfaceOf);
    assert(attached.length>15);
    for(const item of attached){
      const prop=props.get(item.surfaceOf);assert(prop&&prop.kind==='building');
      assert(item.x-item.width/2>=prop.x-prop.width/2-.02);
      assert(item.x+item.width/2<=prop.x+prop.width/2+.02);
      assert(Math.abs(item.z-(prop.z-prop.depth/2))<.15);
      assert(item.depth<.15,'facade trim must not become a competing collision volume');
    }
  }
});

test('added foreground objects keep the fair infield and basepaths open',()=>{
  for(const id of Object.keys(PARKS))for(const item of getParkScenery(id,'high').items){
    if(!['box','cylinder','sphere'].includes(item.kind)||item.y>20)continue;
    const width=item.width??item.radius*2,depth=item.depth??item.radius*2;
    // Core play rectangle includes home, both corner bases, second, and all
    // infielders. Scenery should never intrude into it even at Sharp quality.
    const overlaps=Math.abs(item.x)<24+width/2&&item.z+depth/2>-2&&item.z-depth/2<48;
    assert(!overlaps,`${item.id} obstructs the fair infield`);
  }
});

test('neighborhood streets and yard ground leave the entire fair playing surface intact',()=>{
  for(const id of Object.keys(PARKS))for(const item of getParkScenery(id,'high').items.filter(item=>item.ground)){
    const points=[...item.points];
    points.push({x:item.points.reduce((n,p)=>n+p.x,0)/item.points.length,z:item.points.reduce((n,p)=>n+p.z,0)/item.points.length});
    for(const p of points){
      if(p.z<=0||Math.abs(p.x)>p.z)continue;
      const boundary=fieldRadius(Math.atan2(p.x,p.z),id);
      assert(Math.hypot(p.x,p.z)>=boundary,`${item.id} repaints fair territory`);
    }
  }
});

test('stadium architecture stays beyond the fair field even above the outfield',()=>{
  for(const id of['yankee','cascade','mesa','tidewater'])for(const item of getParkScenery(id,'low').items){
    if(item.surfaceOf||item.ground||!['box','cylinder','sphere','polygon'].includes(item.kind))continue;
    const samples=item.kind==='polygon'?[...item.points]:[-.5,0,.5].flatMap(a=>[-.5,0,.5].map(c=>({
      x:item.x+a*(item.width??item.radius*2),z:item.z+c*(item.depth??item.radius*2),
    })));
    samples.push({x:samples.reduce((n,p)=>n+p.x,0)/samples.length,z:samples.reduce((n,p)=>n+p.z,0)/samples.length});
    for(const p of samples){
      if(p.z<=0||Math.abs(p.x)>p.z)continue;
      assert(Math.hypot(p.x,p.z)>fieldRadius(Math.atan2(p.x,p.z),id),`${item.id} obstructs fair territory`);
    }
  }
});

test('the Bronx frieze wraps the grandstand, with seated fans clear of the field and center backdrop',()=>{
  const {items}=getParkScenery('yankee','low');
  const panels=items.filter(item=>/^yankee-frieze-\d/.test(item.id));
  assert(panels.length>80);
  for(let i=1;i<panels.length;i++){
    assert.deepEqual(panels[i-1].points[1],panels[i].points[0]);
    assert.deepEqual(panels[i-1].points[2],panels[i].points[3]);
  }
  const levels=new Set();
  for(let i=0;i<770;i++){
    const seat=yankeeSpectator(i);
    assert(Object.values(seat).every(Number.isFinite));
    levels.add(seat.y>20?'upper':'loge');
    if(seat.z>0&&seat.z>=Math.abs(seat.x)){
      assert(Math.abs(seat.x)>40,'no fans floating on the black glass or video board');
      assert(Math.hypot(seat.x,seat.z)>fieldRadius(seat.angle,'yankee'));
    }
  }
  assert.equal(levels.size,2);
});
