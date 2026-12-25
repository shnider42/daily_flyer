// Logical pixels. Furniture footprints are shared by the renderer and collision system.
const Cellar=(()=>{
const W=560,H=280,navy='#201929',dark='#352338',brown='#603539',lit='#ffce84',white='#fff1c7'
const objects=[
 [18,46,68,44,'TV'],[101,53,38,38,'swivel chair'],[161,55,46,41,'orange chair'],
 [228,40,55,37,'laundry'],[288,33,16,79,'partition'],[306,34,56,27,'bathroom'],
 [362,35,16,88,'tool room wall'],[377,36,170,65,'tool bench'],
 [282,206,100,70,'stairs'],[249,225,34,45,'bookcase'],[68,218,130,49,'pull-out couch'],
 [411,207,103,55,'pool table'],[16,245,36,24,'toy chest'],
 [119,130,12,12,'support pole'],[220,128,12,12,'support pole']
].map(([x,y,w,h,name])=>({x,y,w,h,name,pole:name==='support pole',tall:['partition','tool room wall','support pole','bathroom','stairs','tool bench','bookcase'].includes(name)}))
let c,s=77
const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296),ri=n=>Math.floor(rand()*n)
function b(x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function box(x,y,w,h,color,edge=navy,d=1){b(x,y,w,h,edge);b(x+d,y+d,w-d*2,h-d*2,color)}
function inset(x,y,w,h,color){b(x+2,y,w-4,h,color);b(x,y+2,w,h-4,color);b(x+1,y+1,w-2,h-2,color)}
function oval(x,y,rx,ry,col){for(let i=-ry;i<=ry;i++){const w=Math.round(rx*Math.sqrt(1-i*i/(ry*ry+.25)));b(x-w,y+i,w*2+1,1,col)}}
function shadow(x,y,w,h){inset(x+4,y+5,w,h,'#29122d3d');inset(x+1,y+3,w,h,'#2c17284d')}
function line(x,y,x2,y2,color,size=1){let l=Math.max(Math.abs(x2-x),Math.abs(y2));for(let i=0;i<=l;i++)b(x+i*(x2-x)/l,y+i*(y2-y)/l,size,size,color)}
function label(str,x,y,n,color,rot=0){c.save();c.translate(x,y);c.rotate(rot);c.fillStyle=color;c.font=n+'px Cellar,monospace';c.textBaseline='middle';c.textAlign='center';c.fillText(str,0,0);c.restore()}
function glow(x,y,r,col){let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'#ff914700');b(x-r,y-r,r*2,r*2,g)}
function floor(){
 b(0,0,W,H,'#100f21')
 for(let y=39;y<277;y+=10){
   b(8,y,544,10,'#734139')
   for(let x=ri(68)-70;x<552;x+=70){
     b(x+1,y+1,69,9,['#b76d46','#c07b4a','#b86d40','#c48151','#ad6340','#c07848'][ri(6)])
     b(x+2,y+1,67,1,'#db9256')
     for(let k=0;k<14;k++)b(x+1+ri(54),y+2+ri(8),2+ri(13),1,ri(2)?'#ffe59a20':'#591d2b21')
     b(x+3,y+5,1,1,'#854639');b(x+66,y+5,1,1,'#954a33')
   }
 }
 for(let d=0;d<8;d++)b(8,44+d*3,544,3,'rgba(35,12,29,'+(.4-d*.05)+')')
 // Faded green carpet with hand-taped sidelines, markers and end zones.
 shadow(11,91,538,152);box(11,91,538,152,'#686443','#4e3233',2)
 box(14,94,532,146,'#62784d','#bba866')
 for(let i=0;i<10;i++)b(65+i*43,97,43,140,i%2?'#688355':'#628051')
 for(let i=0;i<2;i++){
   let x=i?495:17
   b(x,97,48,140,i?'#ac4e43':'#36699a')
   for(let k=0;k<14;k++)for(let j=0;j<10;j++)b(x+j*5,97+10*k,5,5,((k+j)%2)?'#fdebd60e':'#1e0d2110')
   label('END ZONE',x+25,167,19,'#2c183878',i?Math.PI/2:-Math.PI/2)
   label('END ZONE',x+23,165,19,i?'#ffd7aa':'#d0eeef',i?Math.PI/2:-Math.PI/2)
 }
 for(let x=65;x<=495;x+=43){
   for(let y of [101,227])b(x-1,y,2,6,'#e8dfaaad')
   if((x-65)%86===0||x===280)for(let y=111;y<227;y+=9)b(x,y,1,4,'#e7e8ad4f')
   for(let j=0;j<5&&x<495;j++)for(let y of [142,192])b(x+Math.round(j*8.6),y,1,j===0?5:3,'#e7e8ad8c')
 }
 for(let x of [151,237,323,409]){
   let n=x<=280?(x-65)/4.3:(495-x)/4.3
   label(String(n),x,217,11,'#ede9b98c');label(String(n),x,117,11,'#ede9b98c',Math.PI)
 }
 b(279,98,2,139,'#f6eab673')
 for(let i of [0,1]){let y=i?234:97;b(16,y,528,2,'#e7dba6');b(16,y+2,528,1,'#c3bf89')}
 for(let x of [17,64,494,541])b(x,97,3,140,'#ede1ae')
 for(let i=0;i<13000;i++)b(15+ri(530),94+ri(143),ri(2)+1,1,ri(2)?'#ffffab0e':'#20082312')
 for(let i=0;i<3;i++){b(12+i,95,1,144,'#20103128');b(547-i,95,1,144,'#20103128')}
 for(let x of [63,493])for(let y of [95,232]){
   box(x-2,y-2,7,7,'#cc4824',brown);b(x-1,y-3,5,4,'#ff8542');b(x,y-3,3,1,white)
 }
}
function walls(){
 b(0,0,560,10,navy);box(4,4,552,7,'#b77b55',dark);b(7,5,546,1,'#efac63')
 b(9,10,542,36,'#653237')
 for(let x=9;x<549;x+=9){b(x,12,8,31,['#914835','#874639','#995238'][ri(3)]);b(x,12,1,30,'#b05c3d');for(let j=0;j<3;j++)b(x+ri(6),18+ri(17),1,ri(8),'#61263949')}
 b(10,10,540,5,'#36102d69');b(11,40,540,6,dark);b(11,41,540,3,'#603339');b(11,41,540,1,'#d5814c')
 for(let x of [0,547]){
   box(x,2,13,276,'#573144',navy,2);b(x+2,4,8,266,'#9e5745');b(x+3,5,2,266,'#bf7455')
   for(let y=9;y<272;y+=32){b(x+2,y,8,2,dark);b(x+2,y+2,8,1,'#e69357');b(x+6,y+6,2,2,brown)}
 }
 for(let x of [17,202,465]){
  box(x,14,48,22,'#d38d56',navy,2);box(x+3,17,42,16,'#242e60',brown)
  for(let i=0;i<12;i++)b(x+4,18+i,40,1,'hsl('+(236-i*2)+' 38% '+(28+i*2)+'%)')
  for(let i=1;i<40;i++){let h=ri(4);b(x+3+i,32-h,1,h,'#222144')}
  for(let k=0;k<10;k++)b(x+4+ri(38),18+ri(9),1,1,white)
  b(x+23,17,2,16,brown);b(x+2,31,44,2,dark);box(x-1,35,50,4,'#d48949',dark)
 }
 // Pennants and a framed jersey.
 for(let [x,y,i] of [[99,16,0],[156,16,1],[315,15,0]]){
   b(x-1,y-1,2,19,'#ebbd81')
   for(let j=0;j<26;j++){let t=Math.floor(j*.32);b(x+j,y+t,1,17-2*t,navy);b(x+j,y+t+1,1,15-2*t,i?'#cd4737':'#326dad')}
   b(x+2,y+2,2,13,'#ffe69b');label(i?'80':'12',x+10,y+9,7,white)
 }
 box(129,13,23,26,lit,navy,2);box(132,16,17,20,'#384870',brown);b(134,20,13,5,'#fbe7c5');b(136,19,9,14,'#fbe7c5');b(139,19,3,2,'#394477');label('7',141,27,8,'#a63529')
 for(let x of [80,191,355,530]){
  box(x-3,19,7,15,'#7e4942');b(x-6,21,13,6,'#eeac3c');b(x-5,26,11,3,white);b(x-4,20,9,4,'#ffdf5d')
  glow(x,30,44,'#ffad3777');glow(x,28,18,'#ffdf7099')
 }
 box(392,13,58,27,'#392c43',navy,2)
 for(let x=395;x<448;x+=3)for(let y=16;y<38;y+=3)b(x,y,1,1,'#725360')
 for(let x of [397,406,417,427,440]){
   b(x+2,22,2,12,'#ce7d41');b(x+2,20,1,11,lit);b(x,19,7,4,'#a9b2bd');b(x,19,7,1,white);if(x%2)b(x+2,29,3,6,'#cf382f')
 }
}
function tv(){
 shadow(18,48,66,40);box(18,49,67,41,'#7c4438',navy,2);box(20,75,63,12,'#422339',brown)
 for(let i=0;i<2;i++){box(21+i*31,77,29,9,i?'#482c31':'#3a3647');b(24+i*31,79,18,1,'#120f25');b(44+i*31,81,2,1,i?'#ff4653':'#81f3a2')}
 b(18,73,67,2,'#e18d54');inset(20,36,62,39,navy);box(22,38,58,34,'#434054',dark)
 box(24,40,46,30,'#122543',navy,2);inset(26,42,42,26,'#5dabc4')
 for(let y=0;y<14;y+=2)b(27,43+y,40,2,'hsl(204 50% '+(46+y*2)+'%)')
 for(let x=27;x<=66;x++)b(x,54-ri(5),1,6,'#33507a')
 b(27,55,40,11,'#57ac60');b(27,62,40,1,'#b7ec98');b(46,55,1,11,white)
 for(let x of [34,38,40,49,53,57]){let y=56+ri(6);b(x,y,2,3,x>45?'#e23737':'#263c97');b(x,y-1,2,1,white)}
 b(28,44,12,3,'#16376a');b(29,45,9,1,white)
 for(let y=44;y<=66;y+=2)b(27,y,40,1,'#182b5024')
 for(let y of [45,52]){oval(75,y,3,3,navy);b(74,y-2,2,4,'#b3b0a2')}
 for(let y=59;y<66;y+=2)b(72,y,6,1,navy)
 line(48,36,37,25,navy);line(49,36,61,23,navy);glow(44,55,43,'#74cfff40')
}
function chair(x,y,w,h,co){
 let [edge,base,top,hilite]=co
 shadow(x,y,w,h)
 const pad=(a,z,u,v,fill)=>{inset(a,z,u,v,navy);inset(a+2,z+2,u-4,v-4,edge);inset(a+2,z+2,u-4,v-7,fill);b(a+4,z+2,u-8,1,hilite)}
 pad(x+1,y+2,w-2,h-2,base);pad(x+3,y-5,w-6,21,top)
 b(x+8,y+8,w-16,2,base);b(x+9,y+1,w-18,2,hilite)
 for(let i=0;i<3;i++)b(x+11+i*8,y+5,2,2,edge)
 pad(x+7,y+13,w-14,h-16,top);b(x+13,y+20,w-26,2,base)
 for(let a of [x,x+w-10])pad(a,y+7,10,h-12,top)
}
function utility(){
 for(let x of [228,256]){
   shadow(x,41,27,36);box(x,40,27,37,'#a9a5a1',navy,2);b(x+2,42,23,30,'#eee0bc');b(x+2,44,23,5,'#717a86');b(x+3,45,9,2,white);b(x+20,45,2,2,'#db6943')
   oval(x+13,61,10,10,'#9c9589');oval(x+13,60,9,9,'#536178');oval(x+13,60,7,7,'#24344f');b(x+8,57,4,2,'#829ead');b(x+10,55,6,1,'#b2c9ce')
 }
 for(let i=0;i<3;i++){let x=248+ri(4);box(x,36-i*4,19,5,['#e36d6d','#97cfea',white][i],brown)}
 box(307,31,54,30,'#90879b',dark,2)
 for(let x=309;x<358;x+=6)for(let y=33;y<58;y+=6)b(x,y,5,5,'#c1b4a4')
 box(323,20,23,32,'#964f31',navy,2);box(326,23,17,23,'#b76f43',brown);b(338,37,3,3,'#ffde64');b(319,54,31,6,'#416a75')
 // Cabinet workbench with vice, drawers, a toolbox and paint tins
 shadow(380,45,166,56);box(378,42,168,57,'#744439',navy,2)
 for(let i=0;i<4;i++){
   let x=381+i*41;box(x,66,39,31,i===1?'#944533':'#a95d36',dark)
   for(let y=68;y<96;y+=9){box(x+2,y,35,9,i===1?'#ca4931':'#b97144',brown);b(x+11,y+2,16,3,dark);b(x+12,y+2,14,1,lit)}
 }
 box(377,44,170,23,'#bf7545',navy,2);b(379,45,166,2,'#f4a95b');b(379,61,166,2,'#f6ad62')
 box(389,41,33,19,'#ca3b31',navy,2);b(391,43,29,3,'#e5623c');b(390,49,31,2,brown);b(403,48,4,5,white);box(398,37,14,5,brown,navy)
 for(let [x,col] of [[433,'#4f86a2'],[445,'#d88349'],[517,'#497664']]){box(x,46,11,12,col);box(x-1,43,13,5,'#e3c9a2');b(x+2,50,7,5,'#fae8d3')}
 line(470,55,489,47,navy,3);line(470,54,489,46,'#e1a668',2);line(487,43,492,51,'#5e6d81',4)
 for(let [x,h] of [[288,76],[362,87]]){
   shadow(x,36,16,h);box(x,36,16,h,'#723d35',navy,2);for(let y=38;y<h+30;y+=12){b(x+1,y,14,2,'#432738');b(x+3,y+2,9,1,'#a9603b')}
   b(x+3,36,3,h-2,'#c98b50');b(x+7,36,2,h-4,'#e3a058');box(x,30+h,16,7,'#693136',navy,2)
 }
}
function couch(){
 shadow(69,215,130,52)
 const pillow=(x,y,w,h,k,t,l)=>{inset(x,y,w,h,navy);inset(x+2,y+2,w-4,h-4,k);inset(x+2,y+2,w-4,h-7,t);b(x+4,y+2,w-8,2,l);b(x+2,y+4,2,h-11,l)}
 const wine=['#69253d','#a13944','#d86653'],pink=['#81313d','#bc4546','#ea765a']
 pillow(68,215,130,52,...wine)
 for(let j=0;j<3;j++){let x=78+j*36;pillow(x,219,38,27,...pink);pillow(x,238,38,25,...wine);b(x+17,246,3,3,'#74263e');b(x+18,249,3,1,'#de5454')}
 pillow(68,215,15,42,...wine);pillow(183,215,15,42,...wine)
 pillow(88,226,22,22,'#b57643','#e6b363','#ffe3a1')
 for(let i=0;i<3;i++)b(94+i*4,230,2,10,'#b85f3f')
 pillow(155,225,21,21,'#34405c','#385574','#8aa5aa')
 b(127,234,22,32,'#414367');b(128,233,19,30,'#5884a8')
 for(let i=0;i<5;i++){b(128+i*4,239,2,24,'#375480');b(128+4*i,262,2,3,white)}
 b(128,247,19,3,'#e6c487');b(128,254,19,2,'#efa274')
 box(16,245,36,22,'#486486',navy,2);box(16,243,36,12,'#739eae',navy,2);b(29,253,9,4,lit)
 for(let [x,y] of [[23,238],[38,235]]){box(x,y,10,10,x===23?'#d6583b':'#e6b455');b(x+2,y+2,5,1,white)}
 oval(55,254,8,8,navy);oval(55,253,7,7,'#db652d');b(55,246,1,14,dark);b(48,253,14,1,dark);b(51,249,3,2,lit)
}
function stairs(){
 shadow(248,223,35,46);box(249,219,34,49,'#996042',navy,2)
 for(let y of [222,243]){
  box(251,y,30,19,dark,brown);for(let x=253;x<278;x+=4){let h=10+ri(6);let k=['#e1953b','#bb4740','#6699a0','#c87343','#5772a1','#dabe91'][ri(6)]
   b(x,y+17-h,3,h,k);b(x,y+20-h,3,1,white)}
 }
 box(280,205,101,73,'#241728',navy,2)
 for(let i=0;i<10;i++){
   let x=287+i*9;b(x,210,9,57,'hsl(12 40% '+(20+2*i)+'%)');b(x+2,210,5,57,'hsl(24 54% '+(30+i*3)+'%)');b(x+2,210,1,57,'hsl(29 60% '+(40+i*3)+'%)')
   b(x,211,9,5,'#2816296e');b(x,215,9,6,'#2816293c');b(x,259,9,6,'#28162933')
 }
 for(let y of [204,263]){
   box(281,y,100,9,'#80463b',navy,2);b(282,y+2,97,2,'#e29c57')
   for(let x of [279,371]){box(x,y-4,12,13,brown,navy,2);box(x,y-5,12,9,'#bf7843');b(x+2,y-4,8,1,lit)}
 }
}
function pool(){
 shadow(412,208,102,55);box(411,205,103,57,'#63323b',navy,2)
 for(let x of [414,503])box(x,253,9,10,brown,navy)
 box(411,201,103,54,'#9f4c2d',navy,2);box(413,203,99,49,'#be713d','#ed9a55')
 box(417,207,91,41,'#1a755a','#553039',2);box(420,210,85,35,'#249671','#114a47',2)
 b(436,212,1,31,'#d6ca873f')
 for(let x of [418,462,506])for(let y of [208,247]){oval(x,y,3,3,'#573139');oval(x,y,2,2,'#161324')}
 for(let x=429;x<499;x+=11){b(x,205,2,1,white);b(x,250,2,1,white)}
 function ball(x,y,col){oval(x+1,y+1,2,2,'#114849');oval(x,y,2,2,col);b(x-1,y-1,1,1,white)}
 ball(439,226,white);ball(468,222,'#ffb72f');ball(473,228,'#d93831');ball(478,226,'#161629');ball(478,232,'#5366ca');ball(483,220,'#ffc146');ball(494,238,'#be3535');ball(459,239,'#5f3276')
 line(431,198,487,211,'#372736',2);line(433,198,487,211,'#edd394');line(431,198,446,201,'#983d23',2)
}
function pole(x,y){
 oval(x+4,y+2,10,5,'#271e2866');oval(x,y,8,5,navy);oval(x,y-2,7,4,'#647083');oval(x,y-2,5,3,'#3a3142')
 box(x-5,y-26,11,25,'#a0432c',navy,2);b(x-3,y-25,4,22,'#e2592b');b(x-2,y-23,2,19,'#f48c42')
 for(let z=0;z<2;z++)for(let i=0;i<7;i++)b(x-3+i,y-11+z*(-8)-Math.floor(i/2),1,4,'#ffd65e')
 oval(x,y-27,7,4,navy);oval(x,y-28,5,2,'#828396');b(x-3,y-29,4,1,'#c5ccbb')
}
function build(){
 const a=document.createElement('canvas');a.width=W;a.height=H;c=a.getContext('2d');c.imageSmoothingEnabled=false
 s=77;floor();walls();tv();chair(101,53,38,38,['#29344d','#355674','#517c93','#8fa8aa'])
 chair(161,55,46,41,['#963c2c','#ce5427','#ef7833','#ffb64d']);utility();couch();stairs();pool()
 b(0,270,560,10,navy);b(4,271,552,6,'#834435');b(4,271,552,2,'#e39455')
 for(let x=6;x<556;x+=28){b(x,271,2,6,dark);b(x+4,274,2,2,'#b56245')}
 for(let x of [56,212,399,529]){glow(x,71,90,'#ffbf5320');glow(x,245,65,'#ffaf4b16')}
 return a
}
function post(ctx,o){c=ctx;pole(o.x+6,o.y+6)}
function night(a){
 let sw=innerWidth,sh=innerHeight,w=a.width=Math.round(sw/3),h=a.height=Math.round(sh/3)
 c=a.getContext('2d');s=44
 let g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#0b1025');g.addColorStop(.48,'#202c52');g.addColorStop(.72,'#55436a');g.addColorStop(1,'#0e1429');b(0,0,w,h,g)
 for(let k=0;k<w*h/440;k++){let x=ri(w),y=ri(h*.66);b(x,y,1,1,['#faead4a0','#96c4ff66','#8ca9f563'][ri(3)]);if(ri(20)===0){b(x-1,y,3,1,'#faf1da9c');b(x,y-1,1,3,'#fbe9d1bb')}}
 if(sw>900){let x=Math.round(w*.052),y=Math.round(h*.17);glow(x,y,21,'#e4ba7221');for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++)if(i*i+j*j<64&&(i-4)**2+(j+3)**2>52)b(x+i,y+j,1,1,'#fbe6a6')}
 function tree(x,y,h,col){b(x-1,y-h,2,h,col);for(let i=0;i<4;i++){for(let j=0;j<h*(.27+i*.036);j++){let r=Math.floor(j*.43+ri(2));b(x-r,y-h+i*h*.175+j,r*2+1,1,col)}}}
 for(let x=0;x<w;x+=5+ri(10)){tree(x,h*.82,ri(h*.29)+12,'#263054');b(x,h*.78,20,h,'#263054')}
 for(let x=-20;x<w;x+=38+ri(20)){let y=Math.round(h*.78)-ri(10);b(x,y,46,h,'#141d36');b(x+30,y-13,6,17,'#141d36');for(let i=0;i<=15;i++)b(x-4+i*1.8,y-i,54-i*3.5,1,'#141d36');for(let k=0;k<4;k++){if(ri(4)>0)continue;let xx=x+6+ri(6)*5;b(xx,y+4+ri(3)*8,3,4,'#ffc36d9e')}}
 for(let x=0;x<w;x+=12+ri(27))tree(x,h*.94,ri(h*.43)+20,'#0c132a')
 let fade=c.createLinearGradient(0,h*.68,0,h);fade.addColorStop(0,'#090e2100');fade.addColorStop(.86,'#090e20');b(0,h*.68,w,h*.33,fade)
}
return {objects,build,post,night}
})()
