/**
 * Authored tableaux for the opening war and the years between wars.
 * All places and objects are illustrations of the fictional scenes. This is
 * deliberately composed artwork, not an archival image or a generated map.
 * Static material detail is drawn once; only weather, steam and lamp light move.
 */
const W=960,H=640,FRAME=1000/25;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const SETTINGS=new Set(['trench','assault','village','station','kitchen','workshop','street','radio','bookshop']);
const FOCUS={
  trench:{orders:[290,430],parapet:[490,260],map:[220,530],whistle:[290,400],letter:[740,430],silence:[490,260]},
  assault:{orders:[180,470],parapet:[510,350],map:[190,540],whistle:[180,420],street:[500,310],silence:[500,280]},
  village:{orders:[250,490],map:[730,510],window:[750,220],street:[480,330],silence:[490,310]},
  station:{letter:[630,510],window:[270,240],table:[630,500],street:[520,360],silence:[540,310]},
  kitchen:{window:[210,230],table:[570,470],letter:[600,450],ledger:[660,480],silence:[480,320]},
  workshop:{window:[680,230],radio:[610,470],table:[590,480],letter:[380,460],ledger:[380,460]},
  street:{shop:[260,310],window:[290,250],street:[590,380],orders:[600,400],letter:[250,380],silence:[570,350]},
  radio:{radio:[610,340],letter:[340,480],window:[210,240],table:[570,460],silence:[480,300]},
  bookshop:{shop:[340,280],letter:[630,470],table:[650,490],window:[780,250],street:[830,340],silence:[510,340]},
};

function random(seed){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function rect(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function poly(c,color,p){c.fillStyle=color;c.beginPath();c.moveTo(...p[0]);for(let i=1;i<p.length;i++)c.lineTo(...p[i]);c.closePath();c.fill();}
function line(c,color,width,p){c.strokeStyle=color;c.lineWidth=width;c.lineCap='butt';c.lineJoin='miter';c.beginPath();c.moveTo(...p[0]);for(let i=1;i<p.length;i++)c.lineTo(...p[i]);c.stroke();}
function oval(c,color,x,y,rx,ry){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
function text(c,words,x,y,size=12,color='#c8c0a2',align='left'){c.fillStyle=color;c.font=`${size}px Georgia,serif`;c.textAlign=align;c.fillText(words,x,y);c.textAlign='left';}
function grain(c,x,y,w,h,seed,palette,count=220){const r=random(seed);for(let i=0;i<count;i++)rect(c,palette[i%palette.length],x+r()*w,y+r()*h,1+r()*5,1+r()*2);}
function wood(c,x,y,w,h,seed,vertical=false){rect(c,'#4b4435',x,y,w,h);const r=random(seed);for(let i=0;i<w*h/120;i++){const px=x+r()*w,py=y+r()*h,l=3+r()*24;rect(c,['#625741','#35372d','#766247','#554833'][i%4],px,py,vertical?1:Math.min(l,x+w-px),vertical?Math.min(l,y+h-py):1);}line(c,'#252d27',2,[[x,y+h],[x+w,y+h]]);}
function bag(c,x,y,w=58,h=25,seed=1){poly(c,'#353b2d',[[x+6,y],[x+w-7,y-2],[x+w,y+6],[x+w-3,y+h-4],[x+w-12,y+h],[x+6,y+h-1],[x-2,y+h-7],[x,y+7]]);poly(c,'#77765a',[[x+7,y+2],[x+w-9,y+1],[x+w-3,y+7],[x+w-5,y+h-7],[x+w-13,y+h-4],[x+7,y+h-4],[x+3,y+h-9],[x+3,y+8]]);line(c,'#989079',1,[[x+9,y+5],[x+w-13,y+4],[x+w-7,y+8]]);line(c,'#414b37',1,[[x+7,y+h-7],[x+w-12,y+h-7]]);const r=random(seed);for(let i=0;i<12;i++)rect(c,'#62654a',x+8+r()*(w-18),y+7+r()*(h-13),2,1);}
function crate(c,x,y,w=100,h=80){wood(c,x,y,w,h,x+y);for(let q=12;q<w;q+=24)line(c,'#2c3128',1,[[x+q,y],[x+q,y+h]]);wood(c,x+5,y+8,w-10,10,x);wood(c,x+5,y+h-19,w-10,10,y);for(const xx of[x+10,x+w-14])for(const yy of[y+12,y+h-15])rect(c,'#181f1b',xx,yy,3,3);}
function paper(c,x,y,w,h,angle=0,{map=false,ink='#4f5043',color='#c5b997'}={}){c.save();c.translate(x,y);c.rotate(angle);poly(c,'#10191555',[[4,4],[w+4,4],[w+4,h+5],[4,h+5]]);poly(c,color,[[0,1],[w-2,0],[w,h-3],[w-4,h],[1,h-2]]);if(map){line(c,'#8d8c72',1,[[6,h*.3],[w*.3,h*.43],[w*.62,h*.3],[w-5,h*.42]]);line(c,'#788a81',2,[[w*.3,3],[w*.42,h*.2],[w*.32,h*.6],[w*.61,h-4]]);line(c,'#7f5948',2,[[8,h*.7],[w*.35,h*.62],[w*.6,h*.73],[w-10,h*.56]]);for(let i=0;i<7;i++){rect(c,ink,13+i*12,8+(i%3)*15,4,3);line(c,'#a99d7f',1,[[5,12+i*7],[w-7,12+i*7]]);}}else{rect(c,ink,9,8,w*.54,2);for(let yy=17;yy<h-9;yy+=7){rect(c,ink,8,yy,w-20-(yy%4)*7,1);}}line(c,'#e1d3ad77',1,[[w*.55,2],[w*.55,h-3]]);c.restore();}
function bottle(c,x,y,s=1){poly(c,'#293b32',[[x,y],[x+6*s,y],[x+6*s,y+8*s],[x+11*s,y+12*s],[x+12*s,y+35*s],[x-6*s,y+35*s],[x-5*s,y+12*s],[x,y+8*s]]);rect(c,'#8c95766b',x-3*s,y+14*s,3*s,17*s);rect(c,'#a8a58a',x-3*s,y+23*s,13*s,7*s);}
function mug(c,x,y,s=1){oval(c,'#222d26',x+13*s,y+13*s,16*s,5*s);rect(c,'#afb29c',x,y,23*s,25*s);oval(c,'#d2ceaf',x+11*s,y,12*s,4*s);oval(c,'#484b39',x+11*s,y,9*s,2*s);line(c,'#9d9f88',4*s,[[x+23*s,y+5*s],[x+31*s,y+5*s],[x+31*s,y+17*s],[x+23*s,y+19*s]]);}
function lantern(c,x,y,s=1){line(c,'#202923',4*s,[[x-9*s,y-19*s],[x-7*s,y-31*s],[x+8*s,y-32*s],[x+11*s,y-18*s]]);rect(c,'#29342c',x-15*s,y-15*s,30*s,5*s);poly(c,'#c9ac67',[[x-11*s,y-9*s],[x+11*s,y-9*s],[x+9*s,y+26*s],[x-9*s,y+26*s]]);rect(c,'#efd39b',x-3*s,y-3*s,6*s,25*s);line(c,'#4f5140',3*s,[[x-12*s,y-12*s],[x-10*s,y+29*s],[x+10*s,y+29*s],[x+12*s,y-12*s]]);rect(c,'#303b30',x-15*s,y+29*s,30*s,7*s);}
function telephone(c,x,y,s=1){wood(c,x,y,68*s,65*s,31);rect(c,'#1d2924',x+9*s,y+10*s,49*s,25*s);line(c,'#1a241f',8*s,[[x-8*s,y+8*s],[x+4*s,y-1*s],[x+54*s,y+1*s],[x+71*s,y+14*s]]);oval(c,'#18251e',x+1*s,y+15*s,12*s,6*s);oval(c,'#18251e',x+65*s,y+17*s,12*s,6*s);for(let i=0;i<15;i++)line(c,'#252d24',2*s,[[x+68*s,y+25*s+i*4*s],[x+75*s,y+28*s+i*4*s],[x+69*s,y+30*s+i*4*s]]);rect(c,'#9c9e81',x+24*s,y+43*s,22*s,11*s);}
function radio(c,x,y,w=250,h=174){wood(c,x,y,w,h,1933);poly(c,'#65503a',[[x,y],[x+13,y-12],[x+w-10,y-12],[x+w,y],[x+w,y+h],[x,y+h]]);rect(c,'#2f352c',x+15,y+13,w-30,h-27);rect(c,'#696448',x+24,y+22,w*.52,h-47);for(let xx=x+28;xx<x+w*.58;xx+=6)line(c,'#3f4935',2,[[xx,y+25],[xx,y+h-29]]);for(let yy=y+28;yy<y+h-24;yy+=5)line(c,'#797052',1,[[x+25,yy],[x+w*.59,yy]]);rect(c,'#c3ae77',x+w*.64,y+29,w*.25,25);for(let i=0;i<8;i++)rect(c,'#6c684b',x+w*.66+i*w*.025,y+35,1,i%2?7:12);line(c,'#a55534',1,[[x+w*.76,y+28],[x+w*.76,y+55]]);for(const xx of[x+w*.7,x+w*.84]){oval(c,'#171f1a',xx,y+h*.66,12,12);oval(c,'#4e5141',xx-1,y+h*.66-2,8,8);line(c,'#b7a77b',1,[[xx,y+h*.66-7],[xx,y+h*.66-2]]);}rect(c,'#302c23',x+16,y+h,24,10);rect(c,'#302c23',x+w-42,y+h,24,10);}
function civilian(c,x,y,s=1,{coat='#3a4039',hat=true,facing=1}={}){c.save();c.translate(x,y);c.scale(s*facing,s);oval(c,'#111d1766',0,7,24,8);poly(c,'#252d28',[[-15,-56],[13,-55],[20,-10],[10,1],[-20,1]]);rect(c,'#1f2823',-14,-2,9,18);rect(c,'#232c26',6,-2,9,19);poly(c,coat,[[-15,-58],[-24,-26],[-18,-21],[-7,-48],[14,-47],[19,-9],[-16,-9]]);oval(c,'#ac9d7e',-1,-72,10,13);poly(c,'#635b44',[[4,-78],[11,-76],[14,-69],[9,-67],[7,-60],[-3,-60],[-8,-73]]);if(hat){rect(c,'#2f3730',-12,-84,24,12);rect(c,'#343c32',-19,-74,35,5);}else poly(c,'#5b4e39',[[-11,-75],[-8,-86],[4,-88],[12,-80],[7,-77],[2,-83],[-5,-81],[-8,-72]]);c.restore();}
function soldier(c,x,y,s=1,{coat='#515b44',helmet='german',rifle=true,pose=0}={}){c.save();c.translate(x,y);c.scale(s,s);oval(c,'#16211a66',0,6,19,5);line(c,'#252e25',7,[[-8,-4],[-11,12]]);line(c,'#293126',7,[[7,-4],[10+pose*3,12]]);poly(c,coat,[[-11,-43],[8,-43],[15,-5],[-14,-5]]);poly(c,'#697054',[[-9,-41],[0,-45],[8,-40],[9,-20],[-9,-21]]);line(c,'#91886a',3,[[-8,-42],[9,-13]]);rect(c,'#373a2c',-14,-18,28,5);for(let i=0;i<3;i++)rect(c,'#786b47',-12+i*10,-20,7,8);oval(c,'#aa9a75',0,-53,9,10);if(helmet==='american'){oval(c,'#4f5944',-1,-61,13,6);rect(c,'#78806a',-17,-59,34,3);}else{poly(c,'#3b493a',[[-13,-59],[-11,-66],[-5,-70],[7,-68],[13,-61],[13,-53],[7,-52],[6,-57],[-8,-55],[-9,-51],[-15,-53]]);line(c,'#78836a',1,[[-11,-62],[-4,-67],[6,-65]]);}if(rifle){line(c,'#302c20',5,[[16,-3],[10,-34],[5,-72]]);line(c,'#182820',2,[[6,-70],[4,-91]]);line(c,'#879285',1,[[5,-80],[4,-96]]);line(c,'#4d5942',8,[[-10,-34],[0,-24],[12,-30]]);oval(c,'#b0a07b',12,-30,4,4);}else{line(c,'#4d5942',7,[[-10,-35],[-18,-20],[-12,-13]]);line(c,'#657151',7,[[10,-35],[20,-42],[15,-54]]);oval(c,'#b0a07b',15,-54,4,4);}c.restore();}
function wall(c,x,y,w,h,{brick=false,light=false}={}){rect(c,light?'#938775':'#635f50',x,y,w,h);grain(c,x,y,w,h,x+y,['#6f6a59','#77715f','#514f45'],Math.floor(w*h/300));if(brick)for(let yy=y+13;yy<y+h;yy+=18){line(c,'#383d33',2,[[x,yy],[x+w,yy]]);for(let xx=x+(yy%36?16:0);xx<x+w;xx+=40)line(c,'#4d5144',1,[[xx,yy],[xx,yy+18]]);}}
function windowFrame(c,x,y,w,h,{dark=false,broken=false}={}){rect(c,'#2b332a',x-10,y-10,w+20,h+20);rect(c,dark?'#43574f':'#a7b2a5',x,y,w,h);poly(c,dark?'#71807955':'#d0d6bb77',[[x+2,y+3],[x+w*.55,y+3],[x+w*.15,y+h],[x+2,y+h]]);rect(c,'#535d48',x+w*.48,y,7,h);rect(c,'#4c5845',x,y+h*.5,w,7);line(c,'#92957a',2,[[x-5,y-5],[x+w+5,y-5],[x+w+5,y+h+5]]);if(broken){poly(c,'#283d35',[[x+w*.53,y+4],[x+w-4,y+4],[x+w-4,y+h-4],[x+w*.53,y+h-4],[x+w*.67,y+h*.72],[x+w*.61,y+h*.53],[x+w*.75,y+h*.37],[x+w*.65,y+h*.15]]);line(c,'#c8d1b9',1,[[x+w*.62,y+5],[x+w*.69,y+h*.2],[x+w*.8,y+h*.3],[x+w*.68,y+h*.54]]);}}
function horizon(c,{warm=false,silent=false}={}){rect(c,silent?'#8c9689':warm?'#acac8f':'#8c9d96',0,0,W,300);poly(c,silent?'#717f70':'#647b70',[[0,173],[100,181],[174,166],[261,181],[354,169],[437,177],[520,162],[608,181],[720,173],[823,186],[960,169],[960,320],[0,320]]);poly(c,'#4a6052',[[0,222],[121,212],[250,229],[368,217],[473,235],[588,219],[731,230],[863,215],[960,231],[960,337],[0,337]]);for(const[x,y,s]of[[75,185,1],[173,210,.8],[759,200,1.1],[840,224,.8]]){line(c,'#3c5145',4*s,[[x,y+70*s],[x+3*s,y+20*s],[x-4*s,y]]);line(c,'#43574a',2*s,[[x+2*s,y+27*s],[x-17*s,y+15*s],[x-20*s,y+1*s]]);line(c,'#43574a',2*s,[[x+3*s,y+32*s],[x+18*s,y+11*s]]);}}
function wire(c,x1,y1,x2,y2){line(c,'#3f5142',1,[[x1,y1],[x2,y2]]);line(c,'#465647',1,[[x1,y1+6],[x2,y2+6]]);for(let x=x1+8;x<x2;x+=23){const y=y1+(x-x1)/(x2-x1)*(y2-y1);line(c,'#354a3c',1,[[x-3,y-4],[x+3,y+5]]);line(c,'#354a3c',1,[[x-4,y+4],[x+4,y-3]]);}}

function trench(c,scene){
  const silent=['silence','armistice'].includes(scene.stage);horizon(c,{silent});
  wire(c,0,234,320,245);wire(c,621,236,960,225);
  poly(c,'#53604a',[[0,262],[368,242],[448,296],[291,640],[0,640]]);
  poly(c,'#4a5943',[[585,246],[960,268],[960,640],[678,640],[522,296]]);
  poly(c,'#59654d',[[447,294],[521,294],[699,640],[270,640]]);
  poly(c,'#384d3f',[[457,306],[502,307],[604,640],[384,640]]);
  for(let y=315;y<H;y+=18){const t=(y-295)/345;const left=448-t*157,right=522+t*156;wood(c,left,y,right-left,11,y);line(c,'#94947a',1,[[left+3,y],[right-4,y]]);}
  for(let y=278;y<630;y+=34){const t=(y-260)/380;line(c,'#303e2e',10,[[0,y+60*t],[388-t*98,y]]);line(c,'#77765b',2,[[0,y+60*t-4],[388-t*98,y-4]]);line(c,'#303e2e',10,[[581+t*94,y],[960,y+64*t]]);line(c,'#848067',2,[[581+t*94,y-4],[960,y+64*t-4]]);}
  for(const[x,y]of[[75,285],[215,282],[340,264],[621,265],[740,284],[885,282]]){line(c,'#303e2f',15,[[x,y],[x+(x<480?-60:70),640]]);line(c,'#7b7658',2,[[x-4,y],[x+(x<480?-60:70)-4,640]]);}
  for(let x=-20;x<375;x+=57){bag(c,x,237+(x%3)*4,60,30,x);bag(c,x+24,214+(x%3)*4,59,27,x+1);}
  for(let x=592;x<W;x+=57){bag(c,x,245+(x%3)*3,61,28,x);bag(c,x+22,222+(x%3)*3,60,28,x+1);}
  // A long occupied line, with separate poses and depths rather than clones.
  for(const[x,y,s,p]of[[446,328,.35,0],[526,342,.4,1],[403,381,.56,1],[560,407,.65,0],[354,446,.83,1],[603,478,.95,0]])soldier(c,x,y,s,{rifle:!silent,pose:p});
  soldier(c,279,530,1.6,{rifle:false});soldier(c,730,613,1.85,{rifle:!silent,pose:1});
  crate(c,58,526,154,110);paper(c,70,530,122,69,-.09,{map:true});bottle(c,222,538,1.25);telephone(c,762,382,1.05);
  line(c,'#202d23',3,[[800,489],[774,537],[792,566],[760,612],[720,640]]);
  grain(c,5,283,265,235,612,['#4f5a41','#7d7d5d','#394730'],220);
  grain(c,727,279,225,285,613,['#4a543e','#6b7153','#3d4d37'],180);
  oval(c,'#7e9282',492,595,42,9);line(c,'#b3b9a2',1,[[462,593],[506,590]]);
}
function assault(c,scene){
  horizon(c,{warm:true,silent:scene.stage==='silence'});rect(c,'#676d50',0,269,W,371);
  poly(c,'#858067',[[260,281],[548,282],[832,640],[50,640]]);
  for(const[x,y,rx,ry]of[[203,336,53,13],[634,357,65,15],[344,422,72,22],[804,431,88,25],[553,526,93,28]]){oval(c,'#485143',x,y,rx,ry);oval(c,'#303e34',x+6,y+3,rx*.7,ry*.65);line(c,'#a19b78',2,[[x-rx*.7,y-ry*.4],[x-rx*.2,y-ry*.7],[x+rx*.5,y-ry*.4]]);}
  grain(c,0,285,W,300,52718,['#6b7052','#8e8666','#454f3e','#a29570'],900);
  for(let x=-20;x<W;x+=54)bag(c,x,253+(x%4)*2,58,21,x);
  for(const[x,y,s]of[[311,313,.42],[445,351,.55],[590,393,.63],[267,416,.78],[713,452,.82],[465,501,1.1]])soldier(c,x,y,s,{pose:x%3?1:0});
  wire(c,8,392,243,365);wire(c,679,363,946,377);wire(c,37,459,274,442);
  for(const[x,y]of[[36,372],[214,354],[709,355],[929,367],[77,443],[260,430]])line(c,'#37483b',5,[[x,y+33],[x-6,y-11]]);
  poly(c,'#374735',[[0,527],[83,519],[157,532],[260,517],[356,535],[468,522],[601,536],[718,524],[827,534],[960,521],[960,640],[0,640]]);
  for(let x=-17;x<W;x+=78)bag(c,x,517+(x%4)*3,82,41,x);
  for(let x=0;x<W;x+=84)bag(c,x,552+(x%3)*3,86,43,x+3);
  for(const x of[82,795]){line(c,'#554b34',13,[[x,640],[x+28,456]]);line(c,'#b09b6e',3,[[x-4,640],[x+24,456]]);line(c,'#554b34',13,[[x+63,640],[x+75,456]]);for(let y=480;y<640;y+=29)line(c,'#8d7b54',9,[[x+26-(y-480)*.12,y],[x+73-(y-480)*.07,y]]);}
  soldier(c,189,623,2.05,{rifle:false});crate(c,341,588,133,68);paper(c,344,579,131,61,.04,{map:true});
}
function village(c,scene){
  rect(c,'#a2aea3',0,0,W,H);poly(c,'#768a7a',[[280,170],[580,160],[700,243],[570,344],[290,328]]);
  // Facades frame a square, rather than another strip of trench scenery.
  wall(c,0,90,276,402,{light:true});poly(c,'#484f43',[[0,92],[113,18],[284,92]]);line(c,'#a29a80',4,[[0,91],[112,25],[277,95]]);
  windowFrame(c,45,150,69,93,{dark:true});windowFrame(c,161,149,70,94,{broken:true});rect(c,'#293a30',87,321,78,166);wood(c,98,333,55,150,1918,true);rect(c,'#b9ac82',146,411,3,6);
  wall(c,707,108,253,390,{brick:true});poly(c,'#4c4d40',[[690,110],[759,42],[877,50],[898,77],[948,66],[960,112]]);windowFrame(c,754,166,69,89,{dark:true,broken:true});windowFrame(c,861,168,69,87,{dark:true});
  rect(c,'#343c31',752,336,181,134);rect(c,'#897d60',744,312,196,26);text(c,'BOULANGERIE',843,330,14,'#c8bc94','center');
  wall(c,376,185,177,142,{light:true});poly(c,'#4c5a4c',[[365,186],[463,109],[563,186]]);windowFrame(c,408,216,39,59,{dark:true});rect(c,'#2a3b31',473,231,47,96);
  rect(c,'#69735b',0,484,W,156);poly(c,'#858670',[[276,319],[706,316],[960,640],[0,640]]);
  for(let y=334;y<H;y+=19){const t=(y-316)/324;line(c,'#666e58',1,[[277-t*277,y],[705+t*255,y]]);for(let x=280-t*260;x<710+t*235;x+=29+t*12)line(c,'#676d57',1,[[x,y],[x+3,y+17]]);}
  for(const[x,y,s]of[[452,350,.46],[542,361,.44],[507,399,.57]])soldier(c,x,y,s,{helmet:'american',coat:'#5e664b'});
  soldier(c,255,591,1.65,{rifle:false});soldier(c,153,535,1.1);soldier(c,822,561,1.38);
  for(const[x,y]of[[29,496],[82,516],[204,487],[705,475],[776,502],[919,493]]){poly(c,'#a3997d',[[x,y],[x+20,y-9],[x+40,y+4],[x+16,y+14]]);rect(c,'#676c56',x+10,y,23,9);}
  crate(c,594,547,192,96);paper(c,610,535,150,82,-.05,{map:true});telephone(c,774,536,.72);bottle(c,579,566,1.1);
  line(c,'#474b3d',8,[[660,307],[660,214]]);line(c,'#474b3d',5,[[638,229],[680,229]]);rect(c,'#b1aa83',649,201,24,29);rect(c,'#414c3e',645,198,31,5);
  if(scene.stage==='silence')rect(c,'#76847733',0,0,W,H);
}
function station(c){
  rect(c,'#aeb6ab',0,0,W,H);poly(c,'#7c8e80',[[0,261],[307,252],[513,297],[960,330],[960,640],[0,640]]);
  wall(c,0,138,354,286,{brick:true,light:true});windowFrame(c,44,206,67,111,{dark:true});windowFrame(c,177,207,71,110,{dark:true});rect(c,'#283b31',267,218,70,205);
  rect(c,'#505c48',28,154,290,36);text(c,'BAHNHOF',173,180,21,'#c6c6aa','center');
  poly(c,'#35483c',[[0,45],[597,65],[952,234],[960,256],[381,161],[0,148]]);line(c,'#899781',5,[[0,148],[381,161],[960,256]]);
  for(const[x,y,s]of[[80,147,1],[350,159,.8],[595,199,.55],[773,229,.35]]){line(c,'#33493b',13*s,[[x,y],[x,y+370*s]]);line(c,'#75816c',2*s,[[x-3*s,y],[x-3*s,y+370*s]]);line(c,'#354b3d',5*s,[[x,y+60*s],[x+66*s,y+7*s]]);}
  poly(c,'#5b6d5a',[[0,430],[439,350],[960,388],[960,640],[0,640]]);poly(c,'#303e33',[[431,367],[583,352],[960,487],[960,640],[879,640]]);
  for(let y=384;y<680;y+=28){const t=(y-370)/270;line(c,'#5e604c',8,[[456+t*285,y],[536+t*424,y+8]]);}
  line(c,'#adb3a0',4,[[474,369],[899,640]]);line(c,'#b1b6a4',4,[[528,361],[1020,590]]);
  rect(c,'#303f35',594,286,366,94);rect(c,'#445b48',600,302,360,62);for(let x=617;x<W;x+=59){rect(c,'#99a69a',x,309,35,28);rect(c,'#596d59',x+4,312,27,20);}line(c,'#71765d',3,[[591,365],[960,365]]);for(let x=622;x<W;x+=94)oval(c,'#26372c',x,383,22,22);
  civilian(c,450,467,1.3,{hat:false,coat:'#625d4e'});soldier(c,367,488,1.35,{rifle:false});civilian(c,542,413,.65,{coat:'#4c5748'});
  crate(c,96,524,119,83);crate(c,218,548,78,62);line(c,'#263d2f',7,[[68,621],[299,621],[310,558]]);oval(c,'#233a2c',104,624,15,15);oval(c,'#233a2c',275,624,15,15);
  paper(c,671,503,181,111,-.06);poly(c,'#746343',[[614,565],[710,548],[751,623],[649,640]]);line(c,'#b8a57a',3,[[626,563],[652,632]]);
}
function room(c,{cold=false}={}){rect(c,cold?'#58695c':'#78775f',0,0,W,H);grain(c,0,0,W,447,302,['#727360','#81816a','#686e5b'],550);rect(c,'#444b3c',0,426,W,214);for(let y=440;y<H;y+=22){wood(c,0,y,W,20,y);line(c,'#333c30',1,[[0,y],[W,y]]);}rect(c,'#4b5542',0,412,W,19);line(c,'#a0a087',3,[[0,411],[W,411]]);}
function kitchen(c){
  room(c);windowFrame(c,91,100,240,252);rect(c,'#798f7e',99,269,104,74);rect(c,'#6d8474',215,242,106,101);for(let x=115;x<315;x+=33)for(let y=276;y<341;y+=25)rect(c,'#a9b5a0',x,y,12,13);rect(c,'#647052',83,349,260,17);
  poly(c,'#b5b29a',[[61,69],[101,73],[94,349],[49,377],[71,228]]);poly(c,'#b2ad92',[[331,73],[366,65],[350,216],[374,369],[334,350]]);for(let x=61;x<91;x+=9)line(c,'#8b947a',1,[[x,80],[x-3,341]]);
  civilian(c,373,432,1.35,{hat:false,coat:'#53594b'});
  wood(c,736,119,183,299,729);for(const y of[137,211,286,362]){rect(c,'#252f26',749,y,157,52);wood(c,745,y+47,164,7,y);}for(const[x,y]of[[769,163],[818,163],[865,163],[776,238],[864,309]]){rect(c,'#9eaa8c',x,y,23,26);oval(c,'#c0c4a7',x+11,y,12,4);}bottle(c,832,289,1.1);
  poly(c,'#3b3b2d',[[283,481],[762,434],[931,555],[372,640]]);poly(c,'#9a8156',[[278,462],[755,414],[936,539],[371,620]]);line(c,'#baa477',3,[[283,465],[755,418],[926,538]]);for(let x=315;x<823;x+=42)line(c,'#675b3e',1,[[x,463-(x-315)*.1],[x+90,605-(x-315)*.13]]);
  paper(c,592,457,175,96,.02);paper(c,470,493,92,55,-.12);paper(c,718,468,113,62,.15);
  oval(c,'#4d4934',409,528,59,23);oval(c,'#a58a55',409,520,52,20);line(c,'#d4b575',4,[[377,510],[383,526]]);line(c,'#d4b575',4,[[397,503],[402,531]]);line(c,'#d4b575',4,[[418,502],[425,529]]);
  mug(c,561,540,1.25);for(const[x,y]of[[665,565],[692,573],[713,554]]){oval(c,'#bbb18a',x,y,9,4);oval(c,'#7e7d5b',x,y-1,6,2);}rect(c,'#5f6150',596,428,66,9);line(c,'#293e30',3,[[673,437],[740,446]]);
  wood(c,66,453,127,19,128);line(c,'#3c4636',9,[[80,470],[61,640]]);line(c,'#3c4636',9,[[178,470],[195,640]]);line(c,'#6b6c50',6,[[73,505],[186,505]]);
}
function workshop(c){
  room(c,{cold:true});windowFrame(c,563,75,306,240);for(const[x,y,w,h]of[[570,195,76,111],[673,169,66,136],[772,213,88,91]]){rect(c,'#768f7e',x,y,w,h);for(let xx=x+8;xx<x+w-7;xx+=19)rect(c,'#a7b7a3',xx,y+14,9,13);}rect(c,'#637b67',700,110,17,115);rect(c,'#78927b',800,161,15,111);
  wood(c,42,92,354,21,44);wood(c,42,215,354,20,45);wood(c,42,325,354,20,46);for(const[x,y,s]of[[70,121,1],[155,124,.8],[239,117,1.1],[323,129,.7]]){oval(c,'#62583a',x,y+44*s,27*s,9*s);rect(c,'#8e7748',x-19*s,y+4*s,38*s,39*s);for(let yy=9;yy<42;yy+=4)line(c,'#c0a76a',1,[[x-17*s,y+yy*s],[x+17*s,y+yy*s]]);oval(c,'#bfaa75',x,y+3*s,26*s,9*s);oval(c,'#53583e',x,y+3*s,10*s,4*s);}
  for(const[x,y]of[[87,264],[162,264],[241,265],[325,263]]){bottle(c,x,y,.85);line(c,'#263f31',3,[[x,y-31],[x+4,y-9]]);}
  civilian(c,458,448,1.45,{coat:'#47594c',hat:false});poly(c,'#aaa07f',[[441,382],[477,386],[532,450],[510,461],[459,424]]);
  poly(c,'#313e30',[[148,498],[758,449],[960,543],[271,640]]);poly(c,'#8a7953',[[141,478],[750,425],[960,518],[272,614]]);for(let x=167;x<833;x+=45)line(c,'#665f43',1,[[x,479-(x-167)*.09],[x+100,609-(x-167)*.13]]);
  radio(c,574,376,230,145);paper(c,306,491,148,76,-.09,{map:false});
  for(const[x,y]of[[471,553],[493,530],[532,568]]){line(c,'#bcc4a9',6,[[x,y],[x+41,y-17]]);oval(c,'#52604c',x+44,y-19,9,7);oval(c,'#8d9e83',x+44,y-19,5,3);}
  line(c,'#cb8d4d',3,[[441,505],[472,488],[517,501],[535,475],[568,487]]);line(c,'#2c3c2e',4,[[797,497],[840,520],[826,560],[901,576],[924,629]]);mug(c,820,502,.9);
  rect(c,'#323d2f',83,366,89,66);line(c,'#c4c9ae',2,[[95,383],[151,383],[151,410],[94,410],[94,383]]);text(c,'WERKSTATT',127,398,9,'#c8cdb4','center');
}
function street(c){
  rect(c,'#9ca89d',0,0,W,H);poly(c,'#6a7b69',[[425,161],[537,158],[591,392],[377,399]]);
  wall(c,0,0,317,500,{brick:true,light:true});poly(c,'#525c4b',[[305,0],[438,131],[438,376],[317,500]]);wall(c,675,0,285,509,{light:true});poly(c,'#66705b',[[675,0],[543,134],[543,381],[675,509]]);
  for(const[x,y,w,h]of[[42,86,84,113],[176,86,86,113],[39,266,94,147],[176,267,87,145],[714,88,87,114],[842,88,87,114],[719,270,77,155],[839,270,84,154]])windowFrame(c,x,y,w,h,{dark:true});
  for(let y=164;y<350;y+=76){rect(c,'#2d4436',355,y,37,50);rect(c,'#2e4537',587,y+2,35,48);}rect(c,'#4a5241',0,223,299,28);text(c,'BUCHHANDLUNG',146,242,15,'#c2bea0','center');rect(c,'#686b54',700,227,245,25);
  poly(c,'#7c8068',[[438,375],[543,378],[960,640],[0,640]]);for(let y=391;y<H;y+=23){const t=(y-380)/260;line(c,'#5a6652',1,[[433-t*410,y],[548+t*412,y]]);for(let x=420-t*400;x<550+t*400;x+=24+t*24)line(c,'#666f59',1,[[x,y],[x+2,y+21]]);}
  line(c,'#384d3d',8,[[610,315],[640,588]]);line(c,'#596d52',3,[[608,315],[638,584]]);poly(c,'#374b3b',[[588,305],[629,302],[625,347],[595,349]]);rect(c,'#c4c5a1',597,313,22,27);line(c,'#374b3b',5,[[591,304],[606,290],[630,302]]);
  for(const[x,y,s]of[[471,411,.7],[503,416,.68],[546,445,.8],[588,486,1],[706,578,1.45]])civilian(c,x,y,s,{coat:x%2?'#3b493c':'#505646'});
  // The silhouettes, long shadows and crowded pavement carry the mood.
  for(const[x,y]of[[716,584],[602,494],[537,447]])poly(c,'#334a3b66',[[x-13,y],[x+15,y],[x+92,y+50],[x+42,y+70]]);
  wood(c,38,452,230,181,34);rect(c,'#b5af8e',48,462,211,31);text(c,'ZEITUNGEN',155,483,19,'#3d4939','center');paper(c,63,508,108,108,-.08);paper(c,164,510,80,101,.07);rect(c,'#5c5c44',87,526,73,9);rect(c,'#3e4d3b',177,530,54,6);
  paper(c,439,558,82,50,.16);paper(c,544,594,100,52,-.17);
  poly(c,'#675846',[[683,54],[710,54],[710,191],[697,179],[683,193]]);poly(c,'#6f5b46',[[249,44],[274,44],[274,179],[261,169],[249,181]]);
}
function radioRoom(c){
  room(c,{cold:true});windowFrame(c,65,86,270,273,{dark:true});rect(c,'#526b5c',74,257,120,92);rect(c,'#4c6455',212,218,113,133);for(const[x,y]of[[98,301],[129,309],[161,306],[228,302],[261,298],[296,310]]){oval(c,'#2b4536',x,y,6,8);rect(c,'#2b4536',x-7,y+7,15,36);}
  poly(c,'#aaa990',[[36,62],[72,68],[73,345],[45,386],[49,237]]);poly(c,'#8d9479',[[329,68],[360,61],[352,236],[378,384],[332,345]]);
  rect(c,'#303c2f',400,80,221,146);rect(c,'#93997b',411,91,200,125);poly(c,'#667b60',[[414,191],[456,141],[499,177],[557,121],[607,179],[607,209],[414,209]]);rect(c,'#374c38',425,105,174,6);
  wood(c,240,484,676,24,263);poly(c,'#83704f',[[227,461],[826,426],[946,519],[275,561]]);line(c,'#bba47b',2,[[231,461],[825,428],[941,518]]);line(c,'#343e30',18,[[285,555],[267,640]]);line(c,'#343e30',18,[[901,526],[922,640]]);
  radio(c,509,279,334,216);paper(c,275,477,173,74,-.08);paper(c,365,491,107,65,.09);mug(c,465,478,1.05);
  civilian(c,163,592,1.9,{hat:false,coat:'#374b3b',facing:-1});lantern(c,879,397,1.2);line(c,'#233b2b',3,[[817,495],[852,528],[823,571],[862,640]]);
  rect(c,'#2e3e2e',895,0,65,409);for(let y=21;y<382;y+=33)rect(c,'#3c4d38',907,y,42,7);
}
function bookshop(c,scene={},chapter={}){
  const damaged=chapter.id==='street-we-knew';
  room(c,{cold:true});rect(c,'#394a3b',0,0,511,466);
  for(let y=96;y<414;y+=83){wood(c,17,y,468,13,y);for(let x=29;x<469;){const r=random(x+y),w=11+Math.floor(r()*17),h=42+Math.floor(r()*28);const palette=['#676341','#695847','#4a6856','#8b805a','#4e5c4a','#846c4a'];rect(c,palette[(x+y)%palette.length],x,y-h,w,h);rect(c,'#b1a578',x+3,y-h+9,w-5,2);rect(c,'#b1a578',x+3,y-11,w-5,1);x+=w+3;}}
  wood(c,10,12,17,440,49,true);wood(c,483,12,16,444,50,true);wood(c,248,16,13,433,51,true);
  wall(c,526,0,434,471);windowFrame(c,612,71,282,280,{dark:true,broken:damaged});rect(c,'#667e6b',620,259,124,81);rect(c,'#4a6453',758,234,126,107);if(damaged)line(c,'#c8cbb0',3,[[752,76],[786,125],[767,183],[815,232],[792,291],[832,344]]);
  rect(c,'#293d2e',536,267,58,200);civilian(c,567,475,1.25,{hat:false,coat:'#5e6451'});
  poly(c,'#57634e',[[496,455],[960,407],[960,640],[0,640],[0,479]]);for(let y=474;y<H;y+=25)line(c,'#374e3c',2,[[0,y],[960,y-61]]);
  if(damaged){
    for(const[x,y,w,h,a]of[[63,513,98,55,.1],[209,546,111,60,-.2],[372,508,86,47,.21],[147,605,127,64,-.08],[764,598,91,47,.19]])paper(c,x,y,w,h,a,{color:'#bdbaa0',ink:'#697159'});
    for(const[x,y]of[[664,409],[741,449],[821,402],[904,464],[643,507],[853,557]]){poly(c,'#c4d2bb88',[[x,y],[x+25,y-10],[x+17,y+22]]);line(c,'#d7e0c9',1,[[x,y],[x+25,y-10]]);}
  }else{
    // The 1935 exclusion scene is an intact working shop. Physical damage
    // belongs only to the explicitly dated November 1938 chapter.
    wood(c,55,469,225,15,1935);line(c,'#334531',10,[[70,480],[64,613]]);line(c,'#334531',10,[[265,480],[274,602]]);
    for(const[x,y,w,color]of[[74,452,76,'#766743'],[77,442,71,'#5f7659'],[72,432,80,'#877d59'],[174,447,72,'#746d4a'],[169,437,77,'#566c56']]){rect(c,color,x,y,w,9);rect(c,'#c0b18a',x+7,y+2,w-9,5);}
  }
  wood(c,589,497,277,19,514);line(c,'#354631',12,[[607,512],[588,640]]);line(c,'#354631',12,[[838,512],[856,640]]);poly(c,'#8c7952',[[584,476],[806,447],[874,496],[595,533]]);
  poly(c,'#baaa82',[[622,451],[743,436],[788,465],[663,488]]);poly(c,'#a08f65',[[622,451],[663,488],[663,515],[623,479]]);poly(c,'#b8a577',[[663,488],[788,465],[788,493],[663,515]]);line(c,'#605e42',2,[[669,446],[710,478],[710,506]]);line(c,'#605e42',2,[[629,467],[750,452],[777,473]]);
  rect(c,'#d5c5a2',689,474,39,17);line(c,'#746e51',1,[[696,480],[721,477]]);
  wood(c,320,414,95,15,78);line(c,'#3c4b36',8,[[332,427],[316,530]]);line(c,'#3c4b36',8,[[404,425],[423,515]]);line(c,'#586044',8,[[328,417],[316,344],[411,344],[403,416]]);
}

const PAINTERS={trench,assault,village,station,kitchen,workshop,street,radio:radioRoom,bookshop};
// Transparent ink washes distinguish the light of each place. Detail is still
// made from material marks and composed objects, not a full-screen gradient.
const INK={trench:'#62877e13',assault:'#b89a5f19',village:'#a68c6515',station:'#678eaa1e',kitchen:'#c98c4e24',workshop:'#477b8c1a',street:'#777f8c15',radio:'#16261e42',bookshop:'#42677b24'};
function finishPlate(c,setting){
  rect(c,INK[setting],0,0,W,H);
  // Occlusion under roofs and room corners gives the frame depth. These are
  // fixed architectural shadows rather than a vignette tied to the screen.
  if(['kitchen','workshop','radio','bookshop'].includes(setting)){
    poly(c,'#15251a1d',[[0,0],[W,0],[W,38],[36,22],[22,416],[0,436]]);
    if(setting==='kitchen')poly(c,'#ecd39410',[[91,350],[331,350],[688,620],[369,640]]);
    if(setting==='workshop')poly(c,'#afc7bc0e',[[563,316],[868,316],[960,595],[717,545]]);
    if(setting==='radio'){
      poly(c,'#ebc37416',[[869,380],[888,380],[938,528],[806,529]]);
      rect(c,'#e6cc891c',723,308,82,25);
    }
    if(setting==='bookshop')poly(c,'#b6c7bb0b',[[612,351],[894,351],[960,599],[706,640]]);
  }
}

export class StoryStage {
  constructor(canvas,{reducedMotion=false}={}){
    this.canvas=canvas;this.context=canvas.getContext('2d',{alpha:false});
    this.reducedMotion=!!reducedMotion;this.active=false;this.destroyed=false;this.dirty=true;
    this.chapter={};this.scene={};this.index=0;this.setting='trench';this.lastFrame=-Infinity;
    this.cache=canvas.ownerDocument?.createElement('canvas')||(typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(W,H):null);
    if(!this.cache)throw Error('StoryStage needs a canvas document or OffscreenCanvas.');
    this.cache.width=W;this.cache.height=H;this.cacheContext=this.cache.getContext('2d',{alpha:false});
    this.viewport={w:640,h:430,dpr:1};this.resize();
  }
  setChapter(chapter={}){this.chapter=chapter;this.scene={};this.index=0;this.rebuild();}
  setScene(scene={},index=0){this.scene=scene;this.index=index;this.rebuild();}
  setActive(value){this.active=!!value;if(this.active){this.dirty=true;this.lastFrame=-Infinity;}}
  setReducedMotion(value){this.reducedMotion=!!value;this.dirty=true;}
  resize(){if(this.destroyed)return;const box=this.canvas.getBoundingClientRect?.()||{};const w=Math.max(1,box.width||this.canvas.clientWidth||640),h=Math.max(1,box.height||this.canvas.clientHeight||430);const dpr=Math.min(typeof devicePixelRatio==='number'?devicePixelRatio:1,1.5);if(this.canvas.width!==Math.round(w*dpr)||this.canvas.height!==Math.round(h*dpr)){this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);}this.viewport={w,h,dpr};this.dirty=true;}
  rebuild(){if(this.destroyed)return;const requested=this.scene.setting||this.chapter.presentation?.setting||'trench';this.setting=SETTINGS.has(requested)?requested:'trench';const c=this.cacheContext;c.setTransform(1,0,0,1,0,0);rect(c,'#1e2d24',0,0,W,H);PAINTERS[this.setting](c,this.scene,this.chapter);finishPlate(c,this.setting);this.dirty=true;this.lastFrame=-Infinity;}
  render(now=0){
    if(this.destroyed||!this.active||(!this.dirty&&(this.reducedMotion||now-this.lastFrame<FRAME)))return;
    this.lastFrame=now;this.dirty=false;
    const c=this.context,{w,h,dpr}=this.viewport,stage=this.scene.stage==='armistice'?'silence':this.scene.stage;
    const focus=FOCUS[this.setting]?.[stage]||[W/2,H/2],zoom=stage&&stage!=='silence'?1.075:1.015;
    const scale=Math.max(w/W,h/H)*zoom,sw=w/scale,sh=h/scale;
    const sx=clamp(W/2+(focus[0]-W/2)*.35-sw/2,0,W-sw),sy=clamp(H/2+(focus[1]-H/2)*.35-sh/2,0,H-sh);
    c.setTransform(dpr,0,0,dpr,0,0);c.imageSmoothingEnabled=false;c.clearRect(0,0,w,h);
    c.save();c.scale(scale,scale);c.translate(-sx,-sy);c.drawImage(this.cache,0,0);
    if(!this.reducedMotion)this.animate(c,now/1000,stage);
    // A narrow print edge keeps the illustration grounded in the reading spread.
    c.restore();c.strokeStyle='#b1b69833';c.lineWidth=1;c.strokeRect(.5,.5,w-1,h-1);
  }
  animate(c,t,stage){
    const quiet=stage==='silence'||this.scene.cue==='silence'||this.scene.ambience==='quiet';
    if(['trench','village','bookshop','street'].includes(this.setting)&&!quiet){
      c.save();c.globalAlpha=this.setting==='bookshop'?.2:.25;
      for(let i=0;i<36;i++){const x=(i*113+t*17)%W,y=(i*71+t*155)%H;line(c,'#c8d5bd',1,[[x,y],[x-3,y+12]]);}c.restore();
    }
    if(this.setting==='station'){
      c.save();for(let i=0;i<6;i++){const phase=(t*.12+i*.16)%1;c.globalAlpha=(1-phase)*.11;oval(c,'#cdd4bf',760-phase*100+i*15,278-phase*172,25+phase*43,13+phase*21);}c.restore();
    }
    if(this.setting==='kitchen'){
      c.save();c.globalAlpha=.1;for(let i=0;i<3;i++){const phase=(t*.22+i*.31)%1;line(c,'#e2dfc4',1,[[573+Math.sin(phase*5+i)*4,535-phase*41],[574+Math.sin(phase*5+i+1)*4,523-phase*41]]);}c.restore();
    }
    if(this.setting==='radio'){
      c.save();c.globalAlpha=.07+Math.sin(t*1.7)*.015;poly(c,'#f0ca75',[[870,380],[890,382],[937,526],[809,528]]);c.globalAlpha=.09+Math.sin(t*2.1)*.025;rect(c,'#ffdb83',723,308,82,25);c.restore();
    }
    if(this.setting==='workshop'){
      c.save();for(let i=0;i<4;i++){const phase=(t*.09+i*.24)%1;c.globalAlpha=(1-phase)*.1;oval(c,'#c1caba',709+phase*39,108-phase*87,8+phase*16,7+phase*9);}c.restore();
    }
    // No flashes, weapons, or celebratory effect in the Armistice aftermath.
    if(['trench','assault'].includes(this.setting)&&!quiet){c.save();for(let i=0;i<3;i++){const phase=(t*.045+i*.31)%1;c.globalAlpha=.06*(1-phase);oval(c,'#b4baa7',160+i*275+phase*25,190-phase*95,20+phase*34,13+phase*23);}c.restore();}
  }
  destroy(){this.active=false;this.destroyed=true;this.cache=null;this.cacheContext=null;this.context=null;}
}
