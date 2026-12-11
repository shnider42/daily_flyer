/** Authored battlefield plans. Local actions and named places on these plans are
 * fictional: they represent the terrain of a theatre, not surveyed battle maps.
 * Gameplay geometry is authored; the seed varies only surface dressing.
 */
import { selectActorWeapon } from './weapons.mjs';
const TAU=Math.PI*2;
const copy=p=>({x:p.x,y:p.y});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const THEATER_KEYS=Object.freeze(['dunkirk-1940','tobruk-1941','stalingrad-1942','kursk-1943','ortona-1943','carentan-1944','ardennes-1944','berlin-1945']);
const MISSION_PLANS={
  'poland-bridge':'polish-river','france-relay':'dunkirk-1940','barbarossa-relay':'eastern-forest',
  'winter-withdrawal':'frozen-river','rear-road-rescue':'industrial-ruins','deserter-road':'forest-escape',
  'normandy-withdrawal':'normandy-bocage','eastern-courier':'forest-courier','continued-retreat':'french-town',
  'eastern-surrender':'forest-surrender','western-surrender':'western-escape',
};
const PALETTES={
  desert:{ground:'#9d8c65',light:'#bcb18b',dark:'#635d43',mud:'#847654',green:'#777756',roof:'#777967',wall:'#c7b996',sky:'#e4d4ac'},
  industrial:{ground:'#63635b',light:'#929184',dark:'#383d39',mud:'#595649',green:'#5e6453',roof:'#615a52',wall:'#aca18b',sky:'#b8b9aa'},
  italian:{ground:'#827c64',light:'#aca184',dark:'#494c3f',mud:'#706853',green:'#67734d',roof:'#967358',wall:'#c1b18e',sky:'#d6ccad'},
  steppe:{ground:'#808254',light:'#b1a275',dark:'#4f593b',mud:'#73654b',green:'#687c46',roof:'#686052',wall:'#b9aa82',sky:'#d3cfab'},
};
const TASKS={
  advance:[['interact','Restore the field telephone',2.2],['interact','Recover the dispatch case',1.8],['extract','Reach the withdrawal route',1.4]],
  rescue:[['rescue','Bring the first wounded soldier out',2.3],['rescue','Find the second wounded soldier',2.3],['extract','Escort the wounded to the aid post',1.7]],
  withdraw:[['rescue','Gather the stranded soldiers',2],['interact','Send the fallback signal',2.2],['extract','Reach the rear assembly point',1.6]],
  sabotage:[['interact','Recover the junction orders',2],['interact','Disable the field radio',3],['extract','Leave through the service lane',1.6]],
  escape:[['reach','Cross the orchard break',.3],['rescue','Help a wounded conscript cross',2.3],['extract','Leave this sector',2]],
};
function obstacle(w,x,y,width,height,type='wall',extra={}){
  const o={id:`structure-${w.obstacles.length}`,x,y,w:width,h:height,type,opaque:['house','ruin','tree','hedge','wall','rock'].includes(type),height:type==='house'?3:type==='tree'?2:1,low:['sandbag','fence','timber'].includes(type),seed:w.rng(),...extra};w.obstacles.push(o);return o;
}
function road(w,points,width=100,surface='earth'){w.roads.push({points:points.map(copy),width,surface});}
function landmark(w,x,y,label,type='sign'){w.landmarks.push({x,y,label,type});}
function building(w,x,y,width,height,{ruined=false,kind='house',door='south'}={}){
  w.floors.push({x,y,w:width,h:height,kind,ruined});
  if(!ruined)return obstacle(w,x,y,width,height,'house',{buildingKind:kind,height:kind==='church'?4:3});
  // Broken rooms have real entrances and open interiors rather than an opaque
  // rectangle painted to look like a ruin. A sixty-pixel gap admits a section.
  const gap=Math.min(90,width*.42),left=(width-gap)/2;
  obstacle(w,x,y,width,14,'wall',{height:2,broken:true});
  obstacle(w,x,y,14,height,'wall',{height:2,broken:true});
  obstacle(w,x+width-14,y,14,height*.68,'wall',{height:2,broken:true});
  obstacle(w,x,y+height-14,left,14,'wall',{height:1,broken:true});
  obstacle(w,x+left+gap,y+height-14,width-left-gap,14,'wall',{height:1,broken:true});
  if(height>190)obstacle(w,x+width*.53,y+20,12,height*.35,'wall',{height:1,broken:true});
  return null;
}
function field(w,x,y,width,height,kind='crop',angle=0){w.fields.push({x,y,w:width,h:height,kind,angle});}
function hedge(w,x,y,width,height=35){return obstacle(w,x,y,width,height,'hedge',{height:1,low:false});}
function tree(w,x,y,size=44){return obstacle(w,x,y,size,size,'tree',{height:2});}
function cover(w,x,y,width=95,angle=0){return obstacle(w,x,y,angle?25:width,angle?width:25,'sandbag',{opaque:false,height:1,low:true});}
function civil(w,id,x,y,shelter,extra={}){w.civilians.push({id,x,y,home:{x,y},shelter:copy(shelter),health:65,side:'civilian',role:'civilian',r:11,angle:0,step:0,path:[],pathAge:0,status:'waiting',clothing:id.length%3,...extra});}
function vehicle(w,id,x,y,type='halftrack',angle=0,extra={}){w.vehicles.push({id,x,y,type,angle,health:type==='tank'?460:220,maxHealth:type==='tank'?460:220,side:'ally',state:'parked',...extra});}
function air(w,id,at,y,kind='flyover',extra={}){w.airEvents.push({id,at,y,kind,duration:11,direction:1,...extra});}
function river(w,{x=1290,width=180,bridges=[{y:740,label:'STONE BRIDGE'},{y:1450,label:'LOW FORD',ford:true}]}={}){
  w.water.push({x,y:20,w:width,h:w.height-40,flow:1});
  const gaps=bridges.map((b,i)=>({id:i===0?'main-bridge':`alternate-${i}`,x:x-28,y:b.y-65,w:width+56,h:130,waterX:x,waterW:width,label:b.label,ford:!!b.ford,health:b.ford?Infinity:360,maxHealth:b.ford?Infinity:360,state:'intact'})).sort((a,b)=>a.y-b.y);
  let top=20;
  for(const b of gaps){if(b.y>top)obstacle(w,x,top,width,b.y-top,'water',{opaque:false,height:0,blocksShots:false,indestructible:true});top=b.y+b.h;w.bridges.push(b);landmark(w,b.x+b.w/2,b.y+b.h+38,b.label,b.ford?'ford':'bridge');}
  if(top<w.height-20)obstacle(w,x,top,width,w.height-20-top,'water',{opaque:false,height:0,blocksShots:false,indestructible:true});
  return gaps;
}
function church(w,x,y,{ruined=false}={}){
  building(w,x,y,164,276,{kind:'church',ruined});
  building(w,x-57,y+85,278,105,{kind:'church',ruined});
  // The stair landing is at ground coordinates so the action remains top down;
  // its raised observation platform is an explicit gameplay abstraction.
  const zone={id:'church-observation',x:x+238,y:y+178,radius:49,elevation:2,sightBonus:280,label:'Church observation steps'};
  w.vantageZones.push(zone);w.props.push({x:zone.x,y:zone.y,type:'stairs',angle:0});
  landmark(w,x+82,y-35,'CHURCH', 'church');
  return zone;
}
function urban(w,{italian=false,berlin=false,industrial=false}={}){
  w.width=2720;w.height=1840;
  w.spawn={x:260,y:1610};w.route=[copy(w.spawn),{x:900,y:1420},{x:1370,y:920},{x:2400,y:440}];
  for(const y of[440,920,1420])road(w,[{x:20,y},{x:2700,y}],italian?98:132,'cobbles');
  for(const x of[420,1180,2040])road(w,[{x,y:20},{x,y:1820}],italian?98:132,'cobbles');
  const sites=[[130,140,180,180],[525,145,205,185],[800,135,230,210],[1335,145,245,200],[1680,140,210,180],[2180,145,270,185],
    [120,585,185,200],[535,570,205,240],[830,590,200,210],[1325,570,225,225],[2180,570,240,245],
    [135,1080,190,215],[560,1070,200,215],[840,1080,195,200],[1330,1065,240,225],[1690,1070,205,230],[2180,1080,225,210],
    [540,1540,210,175],[1390,1550,210,165],[1700,1540,190,185],[2190,1545,230,180]];
  sites.forEach(([x,y,bw,bh],i)=>building(w,x,y,bw,bh,{ruined:berlin||industrial||i%4===1,kind:industrial&&i%3===0?'factory':'house'}));
  church(w,1690,550,{ruined:berlin||industrial});
  for(const[x,y]of[[580,875],[1430,1005],[1900,1370],[2230,385],[1080,1270]])cover(w,x,y,105);
  for(const[x,y]of[[780,1030],[1630,1080],[2470,1180],[1070,210]])w.props.push({x,y,type:industrial?'machinery':'cart',angle:.2});
  w.props.push({x:1180,y:920,type:berlin?'tram':'fountain',angle:Math.PI/2},{x:1810,y:1430,type:'barricade',angle:0});
  landmark(w,1180,850,berlin?'TRAM JUNCTION':industrial?'FACTORY CROSSING':'MARKET CROSSING');
  landmark(w,2450,370,industrial?'RAIL SIDING':'EASTERN ROAD');
  if(industrial){for(let i=0;i<3;i++)road(w,[{x:2460+i*39,y:60},{x:2460+i*39,y:1760}],8,'rail');vehicle(w,'industrial-wreck',2320,1030,'truck',Math.PI/2,{health:0,state:'destroyed'});}
  if(italian){w.props.push({x:1090,y:690,type:'washing',angle:0},{x:790,y:1290,type:'washing',angle:0});field(w,2330,1490,250,200,'courtyard');}
  civil(w,'resident-courtyard',1010,1510,{x:1000,y:1670});civil(w,'resident-shop',1620,1040,{x:1640,y:1270});civil(w,'resident-church',1980,760,{x:1960,y:560});
  vehicle(w,'street-halftrack',1510,1425,'halftrack',Math.PI,{nationality:'german'});vehicle(w,'road-wreck',430,800,'truck',Math.PI/2,{health:0,state:'destroyed'});
  air(w,'distant-aircraft',24,240,'flyover',{direction:-1});
}
function riverVillage(w,{winter=false,coastal=false,carentan=false}={}){
  w.width=2800;w.height=1880;w.spawn={x:250,y:1580};
  w.route=[copy(w.spawn),{x:890,y:1430},{x:1510,y:740},{x:2480,y:410}];
  river(w,{x:1280,width:190,bridges:[{y:740,label:coastal?'CANAL BRIDGE':'ROAD BRIDGE'},{y:1480,label:'SOUTHERN FORD',ford:true}]});
  road(w,[{x:130,y:1580},{x:890,y:1430},{x:1375,y:1480},{x:1700,y:1460},{x:2510,y:1490}],105);
  road(w,[{x:20,y:740},{x:1540,y:740},{x:1580,y:870},{x:1980,y:870},{x:2040,y:740},{x:2780,y:740}],110,'cobbles');
  road(w,[{x:510,y:20},{x:510,y:1860}],110,'cobbles');road(w,[{x:2040,y:20},{x:2040,y:1860}],110,'cobbles');
  road(w,[{x:1980,y:870},{x:2040,y:740},{x:2040,y:410},{x:2780,y:410}],96);
  for(const[x,y,bw,bh]of[[180,230,190,230],[665,230,230,210],[980,440,180,180],[180,950,200,230],[660,930,205,230],[970,1040,170,230],[1700,210,200,215],[2190,210,230,145],[2250,490,190,180],[1690,960,205,230],[2220,1010,250,220]])building(w,x,y,bw,bh,{ruined:coastal&&x>1500});
  for(const[x,y]of[[180,520],[660,1230],[1630,1240],[2260,1310]])field(w,x,y,280,140,winter?'snowfield':carentan?'pasture':'crop');
  for(const[x,y,bw]of[[210,1320,180],[760,860,200],[2140,1370,190]])hedge(w,x,y,bw);
  for(const[x,y]of[[1040,670],[1530,680],[1660,1530],[2340,480]])cover(w,x,y,110);
  church(w,1720,510,{ruined:coastal});
  landmark(w,860,1350,'ORCHARD LANE');landmark(w,2480,330,coastal?'HARBOUR ROAD':'REAR ASSEMBLY');
  for(const[x,y]of[[180,1750],[670,1740],[1000,240],[2470,1350],[2480,920],[1650,1750]])tree(w,x,y,52);
  civil(w,'family-by-road',750,1370,{x:910,y:1260});civil(w,'resident-at-ford',1680,1390,{x:1800,y:1630});
  vehicle(w,'bridge-halftrack',1020,810,'halftrack',0);vehicle(w,'abandoned-lorry',2330,1510,'truck',.1,{health:0,state:'destroyed'});
  if(coastal){field(w,80,60,1120,110,'beach');w.props.push({x:380,y:150,type:'boat',angle:.12},{x:800,y:130,type:'boat',angle:-.2});air(w,'coastal-flight',18,180,'flyover');}
  if(carentan){for(const[x,y]of[[1600,180],[2380,820],[1550,1660]])field(w,x,y,240,150,'marsh');air(w,'carentan-flight',32,160,'flyover');}
}
function forest(w,{winter=false,escape=false}={}){
  w.width=2640;w.height=1840;w.spawn={x:250,y:1580};w.route=[copy(w.spawn),{x:820,y:1290},{x:1570,y:930},{x:2400,y:320}];
  road(w,[{x:150,y:1640},{x:820,y:1290},{x:1240,y:1150},{x:1570,y:930},{x:1640,y:780},{x:1640,y:500},{x:2050,y:500},{x:2500,y:270}],94);
  road(w,[{x:320,y:450},{x:1040,y:510},{x:1570,y:930},{x:2360,y:1320}],74);
  const groves=[[120,180,650,590],[820,150,400,540],[1550,100,850,350],[160,940,420,400],[850,1500,530,180],[1830,1090,650,520]];
  for(const[x,y,gw,gh]of groves){field(w,x,y,gw,gh,winter?'snowfield':'forest');for(let row=0;row<Math.floor(gh/125);row++)for(let col=0;col<Math.floor(gw/130);col++){const tx=x+col*130+(row%2)*44,ty=y+row*125+24;if(!nearRoute(w,{x:tx+24,y:ty+24},100))tree(w,tx,ty,40+(row+col)%3*6);}}
  building(w,1010,750,235,200,{ruined:true});building(w,1750,560,190,205,{ruined:false});building(w,2210,1450,195,170,{ruined:true});
  for(const[x,y]of[[660,1230],[1390,1030],[1920,850],[2100,410]])cover(w,x,y,95);
  for(const[x,y]of[[550,620],[1280,420],[1610,1340],[2330,1000]])obstacle(w,x,y,90,68,'rock',{indestructible:true});
  landmark(w,800,1190,'FORESTER’S TRACK');landmark(w,1570,850,'BROKEN SIGNAL POST');landmark(w,2400,250,escape?'CONTACT ROUTE':'FORWARD RELAY');
  w.props.push({x:1090,y:1070,type:'timber-stack',angle:.2},{x:1530,y:1450,type:'cart',angle:.1});
  if(!escape){vehicle(w,'forest-halftrack',1500,1160,'halftrack',-.7);air(w,'front-aircraft',37,350,'flyover');}
  civil(w,'forest-resident',1390,1270,{x:1430,y:1470},{status:escape?'waiting':'alert'});
}
function bocage(w,{escape=false}={}){
  w.width=2800;w.height=1920;w.spawn={x:240,y:1630};w.route=[copy(w.spawn),{x:850,y:1430},{x:1640,y:990},{x:2480,y:340}];
  road(w,[{x:120,y:1630},{x:850,y:1430},{x:1260,y:1460},{x:1640,y:990},{x:2050,y:980},{x:2520,y:980},{x:2520,y:340},{x:2480,y:340}],92);
  road(w,[{x:350,y:160},{x:880,y:700},{x:880,y:910},{x:1370,y:940},{x:1640,y:990},{x:2620,y:1330}],85);
  const plots=[[180,210,500,340],[870,150,600,360],[1710,160,670,320],[120,760,500,450],[930,850,460,380],[1830,1190,580,380],[810,1620,650,200]];
  for(const[x,y,pw,ph]of plots){field(w,x,y,pw,ph,'crop');const seg= Math.max(130,pw*.36);hedge(w,x,y,seg);hedge(w,x+seg+100,y,pw-seg-100);hedge(w,x,y+ph,pw*.44);hedge(w,x+pw*.44+105,y+ph,pw*.56-105);hedge(w,x,y+75,35,ph-145);hedge(w,x+pw-35,y+75,35,ph-145);}
  building(w,1450,560,190,180);building(w,1700,635,210,200,{ruined:true});building(w,2270,640,195,170);building(w,400,1230,210,160,{ruined:true});
  church(w,1050,590,{ruined:false});
  for(const[x,y]of[[730,1330],[1480,1100],[2170,900],[2420,460]])cover(w,x,y,95);
  landmark(w,850,1350,'SUNken LANE'.toUpperCase());landmark(w,1640,920,'FARM CROSSROADS');landmark(w,2480,265,escape?'PATROL BREAK':'WITHDRAWAL ROAD');
  civil(w,'farm-worker',1390,650,{x:1380,y:500});civil(w,'farm-family',2180,1440,{x:2530,y:1550});
  vehicle(w,'bocage-halftrack',1850,980,'halftrack',Math.PI);vehicle(w,'bocage-wreck',2140,1180,'tank',.6,{health:0,state:'destroyed'});
  if(!escape){air(w,'normandy-transport',26,500,'paratroopers',{direction:1,landingX:2250,landingY:500,nation:'american',count:3});air(w,'normandy-fighter',62,210,'flyover',{direction:-1});}
}
function desert(w){
  w.width=3040;w.height=2040;w.palette=PALETTES.desert;w.spawn={x:260,y:1770};w.route=[copy(w.spawn),{x:1010,y:1500},{x:1840,y:1000},{x:2770,y:380}];
  road(w,[{x:150,y:1820},{x:1010,y:1500},{x:1840,y:1000},{x:2770,y:380}],120);road(w,[{x:300,y:900},{x:1840,y:1000},{x:2800,y:1290}],88);
  for(const[x,y,width,height]of[[140,210,730,380],[1050,180,610,430],[2090,1430,700,320],[330,1140,410,230]])field(w,x,y,width,height,'dunes');
  for(const[x,y,width,height]of[[720,1390,170,32],[1270,1290,220,32],[1710,890,190,30],[2150,680,200,34],[2510,490,170,30]]){cover(w,x,y,width);w.props.push({x:x+width/2,y:y+85,type:'gun-pit',angle:-.5});}
  for(const[x,y]of[[500,580],[1100,650],[1510,1680],[2310,1100]])obstacle(w,x,y,150,95,'rock',{height:1,indestructible:true});
  building(w,1690,470,230,220,{ruined:true});building(w,2300,1620,220,190);building(w,2640,650,180,200,{ruined:true});
  for(let i=0;i<6;i++)obstacle(w,1380+i*140,730,80,15,'wire',{opaque:false,height:0,low:true});
  landmark(w,1010,1410,'FORWARD DRESSING POST');landmark(w,1840,920,'WIRE GAP');landmark(w,2770,300,'RELAY WADI');
  vehicle(w,'desert-panzer',1320,1100,'tank',-.45,{model:'Panzer III',modelId:'panzer-iii',nation:'german'});vehicle(w,'desert-halftrack',2260,1280,'halftrack',-.2,{model:'Sd.Kfz. 251',modelId:'sdkfz251',nation:'german'});vehicle(w,'desert-wreck',640,1000,'truck',.4,{health:0,state:'destroyed'});
  w.props.push({x:950,y:1720,type:'fuel',angle:0},{x:2590,y:1730,type:'tent',angle:0});air(w,'desert-flight',20,300,'flyover');
}
function steppe(w){
  w.width=3040;w.height=2080;w.palette=PALETTES.steppe;w.spawn={x:240,y:1820};w.route=[copy(w.spawn),{x:1050,y:1540},{x:1940,y:1020},{x:2770,y:330}];
  road(w,[{x:120,y:1810},{x:1050,y:1540},{x:1940,y:1020},{x:2770,y:330}],110);
  for(const[x,y,width,height]of[[190,160,620,530],[980,170,760,430],[2050,200,760,420],[150,890,540,470],[1220,1230,520,570],[2120,1290,690,500]])field(w,x,y,width,height,'crop');
  for(const[x,y]of[[800,1380],[1340,1190],[1770,820],[2210,660]]){cover(w,x,y,185);w.props.push({x:x+80,y:y+83,type:'gun-pit',angle:-.6});}
  building(w,780,760,210,210,{ruined:true});building(w,2220,930,230,215,{ruined:true});
  for(const[x,y]of[[500,740],[1730,1590],[2600,880]])hedge(w,x,y,220,45);
  vehicle(w,'steppe-panzer',1440,1450,'tank',-.6,{model:'Panzer IV',modelId:'panzer-iv',nation:'german',side:'ally'});vehicle(w,'steppe-t34',2010,1240,'tank',2.5,{model:'T-34',modelId:'t34',nation:'soviet',side:'enemy'});vehicle(w,'steppe-wreck',2450,680,'assault-gun',.3,{model:'StuG III',modelId:'stug-iii',nation:'german',health:0,state:'destroyed'});
  landmark(w,1050,1450,'ANTI-TANK DITCH');landmark(w,1940,940,'FORWARD TELEPHONE');landmark(w,2770,260,'RIDGE TRACK');
  w.vantageZones.push({id:'ridge',x:2520,y:470,radius:70,elevation:1,sightBonus:220,label:'Low ridge'});air(w,'steppe-flight',15,180,'flyover');
}
function nearRoute(w,p,pad){return w.route.some((b,i)=>{if(!i)return distance(p,b)<pad;const a=w.route[i-1],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t)<pad;});}
function free(w,p,r=18){return p.x>r+22&&p.y>r+22&&p.x<w.width-r-22&&p.y<w.height-r-22&&!w.obstacles.some(o=>p.x>o.x-r&&p.x<o.x+o.w+r&&p.y>o.y-r&&p.y<o.y+o.h+r);}
function nearestFree(w,p,r=20){if(free(w,p,r))return copy(p);for(let ring=1;ring<18;ring++)for(let i=0;i<16;i++){const a=i*TAU/16,q={x:p.x+Math.cos(a)*ring*30,y:p.y+Math.sin(a)*ring*30};if(free(w,q,r))return q;}return copy(w.spawn);}
function enemyNation(m,key){
  if(m.enemyNation)return m.enemyNation;
  if(m.mode==='escape')return'german';
  if(m.id==='france-relay')return'french';
  const label=String(m.enemyLabel||'').toLowerCase();
  for(const [word,nation]of[['german','german'],['polish','polish'],['soviet','soviet'],['french','french'],['canadian','canadian'],['australian','australian'],['british','british'],['american','american']])if(label.includes(word))return nation;
  if(key==='tobruk-1941')return'australian';if(key==='ortona-1943')return'canadian';if(['stalingrad-1942','kursk-1943','berlin-1945','industrial-ruins','eastern-forest','frozen-river'].includes(key))return'soviet';if(key==='polish-river')return'polish';if(key==='dunkirk-1940')return'british';return'american';
}
function taskStages(world,key,count){
  const plans={
    'dunkirk-1940':[{x:1060,y:740},{x:1510,y:740},{x:1840,y:790},{x:2480,y:410}],
    'tobruk-1941':[{x:1010,y:1500},{x:1840,y:1000},{x:590,y:1660}],
    'stalingrad-1942':[{x:900,y:1420},{x:1180,y:920},{x:1900,y:920},{x:2400,y:440}],
    'kursk-1943':[{x:1050,y:1540},{x:1940,y:1020},{x:2210,y:870},{x:1540,y:1810}],
    'ortona-1943':[{x:900,y:1420},{x:1370,y:920},{x:1050,y:1540}],
    'carentan-1944':[{x:1975,y:730},{x:1510,y:740},{x:900,y:1410}],
    'ardennes-1944':[{x:1100,y:740},{x:1530,y:740},{x:1510,y:850},{x:950,y:1510}],
  };
  const authored=plans[key];
  if(authored&&authored.length===count)return authored;
  if(count===world.route.length-1)return world.route.slice(1).map(copy);
  const points=world.route,lengths=points.slice(1).map((p,i)=>distance(points[i],p)),total=lengths.reduce((a,b)=>a+b,0);
  return Array.from({length:count},(_,i)=>{let target=total*(i+1)/count;for(let n=0;n<lengths.length;n++){if(target<=lengths[n]){const t=target/lengths[n];return{x:points[n].x+(points[n+1].x-points[n].x)*t,y:points[n].y+(points[n+1].y-points[n].y)*t};}target-=lengths[n];}return copy(points.at(-1));});
}
function dressApproach(w,key){
  const s=w.spawn,desert=key==='tobruk-1941';
  field(w,s.x-160,s.y-175,380,320,desert?'camp':'yard');
  // A small assembly position frames the first view and provides usable cover,
  // without fencing the player into a starting pen or hiding a long empty walk.
  obstacle(w,s.x-130,s.y-125,16,112,'wall',{height:1,opaque:false,low:true});
  obstacle(w,s.x+108,s.y-82,105,18,desert?'sandbag':'wall',{height:1,opaque:false,low:true});
  w.props.push({x:s.x-77,y:s.y+63,type:'cart',angle:-.35},{x:s.x+64,y:s.y+83,type:'crates',angle:.12},{x:s.x-111,y:s.y-157,type:desert?'fuel':'timber-stack',angle:.25});
  road(w,[{x:s.x-65,y:s.y+97},{x:s.x+5,y:s.y+19},{x:s.x+173,y:s.y-112}],29,'earth');
}
/** Unknown non-WWI missions receive an authored terrain plan too. The original
 * campaign IDs are preserved so existing saves and story choices still resolve.
 */
export function createTheaterWorld(mission={},rng=Math.random,palette){
  if(mission.fieldTestId||mission.operation?.startsWith('trench')||mission.operation==='village-command')return null;
  const year=Number(mission.year)||Number(String(mission.seed||'').slice(0,4))||1944;
  if(year<1939)return null;
  const key=mission.theater||MISSION_PLANS[mission.id]||(mission.terrain==='winter'?'frozen-river':mission.terrain==='forest'?'eastern-forest':mission.terrain==='bocage'?'normandy-bocage':'french-town');
  const w={width:2720,height:1840,terrain:mission.terrain||'village',palette:palette||PALETTES.industrial,rng,theater:key,year,authored:true,obstacles:[],decor:[],smokes:[],enemies:[],friendlies:[],tasks:[],roads:[],water:[],bridges:[],fields:[],floors:[],props:[],landmarks:[],rubble:[],civilians:[],vehicles:[],airEvents:[],vantageZones:[],spawn:{x:250,y:1600},route:[]};
  if(key==='tobruk-1941')desert(w);
  else if(key==='kursk-1943')steppe(w);
  else if(key==='ortona-1943'){w.palette=PALETTES.italian;urban(w,{italian:true});}
  else if(['stalingrad-1942','industrial-ruins'].includes(key)){w.palette=PALETTES.industrial;urban(w,{industrial:true});}
  else if(key==='berlin-1945'){w.palette=PALETTES.industrial;urban(w,{berlin:true});}
  else if(key==='dunkirk-1940')riverVillage(w,{coastal:true});
  else if(key==='carentan-1944')riverVillage(w,{carentan:true});
  else if(['polish-river','frozen-river','ardennes-1944'].includes(key))riverVillage(w,{winter:key!=='polish-river'});
  else if(['normandy-bocage','western-escape'].includes(key))bocage(w,{escape:key==='western-escape'});
  else if(key.startsWith('forest-')||key==='eastern-forest')forest(w,{escape:key.startsWith('forest-')});
  else urban(w);
  dressApproach(w,key);
  w.spawn=nearestFree(w,w.spawn);w.route[0]=copy(w.spawn);
  const defs=Array.isArray(mission.tasks)&&mission.tasks.length?mission.tasks:TASKS[mission.mode]||TASKS.advance;
  const stages=taskStages(w,key,defs.length);
  w.tasks=defs.map((def,i)=>{const data=Array.isArray(def)?{kind:def[0],label:def[1],duration:def[2]}:{...def};let authored=stages[i];if(data.bridgeAction==='demolish'){const b=w.bridges.find(b=>b.id===(data.bridgeId||'main-bridge'));if(b)authored={x:b.x+b.w+40,y:b.y+b.h+45};}const p=nearestFree(w,{x:Number.isFinite(data.x)?data.x:authored.x,y:Number.isFinite(data.y)?data.y:authored.y});return{...data,...p,kind:data.kind||'interact',label:data.label||data.title||'Complete the field task',duration:data.duration??2,progress:0,done:false};});
  w.route=[copy(w.spawn),...w.tasks.map(copy)];
  // Meaningful long sight lines coexist with side routes and actual interiors.
  // Keep the number of active infantry bounded even on the larger plans.
  const count=Math.max(0,Math.min(30,Number.isFinite(Number(mission.enemyCount))?Number(mission.enemyCount):12)),nation=enemyNation(mission,key);
  for(let i=0;i<count;i++){
    let anchor=w.tasks[Math.min(Math.floor(i/Math.max(1,Math.ceil(count/w.tasks.length))),w.tasks.length-1)]||w.route[1];
    if(i===0){const d=Math.max(1,distance(w.spawn,w.route[1]));anchor={x:w.spawn.x+(w.route[1].x-w.spawn.x)/d*450,y:w.spawn.y+(w.route[1].y-w.spawn.y)/d*450};}
    const angle=(i%4)*Math.PI/2+.42;let p=nearestFree(w,{x:anchor.x+Math.cos(angle)*(i===0?25:160+(i%3)*65),y:anchor.y+Math.sin(angle)*(i===0?25:155+(i%2)*70)});
    if(distance(p,w.spawn)<430){const heading=Math.atan2(p.y-w.spawn.y,p.x-w.spawn.x);for(let n=0;n<16;n++){const a=heading+(n%2?1:-1)*Math.ceil(n/2)*.18,q=nearestFree(w,{x:w.spawn.x+Math.cos(a)*485,y:w.spawn.y+Math.sin(a)*485});if(distance(q,w.spawn)>=430){p=q;break;}}}
    if(distance(p,w.spawn)<430)continue;
    const profile=selectActorWeapon({}, {year,nation,index:i}),weapon=profile.id,support=profile.support===true||i%8===0;
    w.enemies.push({id:`${key}-enemy-${i}`,...p,home:copy(p),r:12,health:90,angle:Math.PI,cooldown:.7+rng()*1.8,ammo:profile.capacity,reload:0,alert:0,seen:false,path:[],pathAge:0,suppression:0,side:'enemy',nation,year,weapon,weaponId:weapon,role:support?'machine-gunner':'rifleman',stationary:support,step:rng()*10,down:false});
  }
  for(let i=0;i<500;i++)w.decor.push({x:rng()*w.width,y:rng()*w.height,r:3+rng()*21,type:rng(),a:rng()*TAU});
  for(const c of w.civilians){Object.assign(c,nearestFree(w,c,13));c.home=copy(c);c.shelter=nearestFree(w,c.shelter,13);}
  // Short names, not omniscient enemy markers. The map's labels describe places.
  w.mapTitle=mission.title||key.replaceAll('-',' ');w.designNotes={alternateCrossing:w.bridges.some(b=>b.ford),realRuinInteriors:true,authoredGeometry:true};
  return w;
}
