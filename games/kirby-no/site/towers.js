// Artwork for the museum, planetarium and clock tower. One painting per room.
(() => {
  let paper;
  window.paintTower = (c, level, room) => {
    const w=1040, top=-2250, height=3110, {PI:pi,cos,sin}=Math, turn=2*pi;
    const ink='#261935', dark='#191835', brass='#be7950', trim='#f2be79', light='#ffe8ab';
    let seed=31415*level+19897*room;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const pick=a=>a[Math.floor(random()*a.length)];
    function local(x,y,fn,s=1,a=0,sy=s){
      c.save();c.translate(x,y);c.rotate(a);c.scale(s,sy);fn();c.restore()
    }
    function stops(g,cs){cs.forEach((s,i)=>g.addColorStop(i/(cs.length-1),s));return g}
    const V=(a,b,...cs)=>stops(c.createLinearGradient(0,a,0,b),cs);
    const H=(a,b,...cs)=>stops(c.createLinearGradient(a,0,b,0),cs);
    const R=(x,y,r,...cs)=>stops(c.createRadialGradient(x,y,0,x,y,r),cs);
    function draw(q,f,s,b){if(f){c.fillStyle=f;c.fill(q)}if(s){c.strokeStyle=s;c.lineWidth=b||2;c.stroke(q)}}
    const path=(d,...opt)=>draw(new Path2D(d),...opt);
    const line=(d,s,b)=>path(d,null,s,b);
    function rect(x,y,a,b,f,r=0,s,t){
      if(!s&&!r){c.fillStyle=f;c.fillRect(x,y,a,b);return}
      const q=new Path2D();q.roundRect(x,y,a,b,r);draw(q,f,s,t)
    }
    function oval(x,y,a,b,f,s,t,ang=0){
      const q=new Path2D();q.ellipse(x,y,a,b,ang,0,turn);draw(q,f,s,t)
    }
    const circle=(x,y,r,...o)=>oval(x,y,r,r,...o);
    const glow=(x,y,a,b,color)=>local(x,y,()=>rect(-1,-1,2,2,R(0,0,1,color,color.slice(0,7)+'00')),a,0,b);
    const star=(x,y,s,col=light)=>local(x,y,()=>path('M0 -10Q1 -1 7 0Q1 1 0 10 Q-1 1 -7 0 Q-1 -1 0 -10Z',col),s);
    function studs(x,y,s=1){
      local(x,y,()=>{
        circle(1,2,6,ink);circle(0,0,5,V(-5,5,trim,brass,'#683c46'));circle(-1,-2,1.5,light)
      },s)
    }
    function stars(n,y,b,colors){
      for(let i=0;i<n;i++){
        const x=random()*w, yy=y+random()*b, co=pick(colors);
        if(i%17===0){star(x,yy,.4+random()*.8,co);glow(x,yy,16,16,co.slice(0,7)+'50')}
        else circle(x,yy,.45+random()*1.4,co)
      }
    }
    function flooring(){
      const onSky=level===6;
      rect(0,548,w,22,onSky?'#201b44':'#41223b');
      rect(0,548,w,4,onSky?'#755a91':'#a8685b');
      rect(0,565,w,5,ink);
      rect(0,570,w,290,onSky?V(570,830,'#695693','#362f60',dark):V(570,830,'#aa6360','#59354a',dark));
      for(let x=-520;x<=1600;x+=104){
        const u=(x-520)*.55+520;
        path('M'+u+' 570L'+x+' 860H'+(x+104)+'L'+(u+57.2)+' 570Z',x%208?'#fff4cc09':'#0d08251f','#25193579',1.4)
      }
      for(let y of [586,613,650,711,803]){
        rect(0,y,w,3,'#27193894');rect(0,y+3,w,1.5,'#ffefbd32')
      }
      rect(0,570,w,4,onSky?'#d9c9fd':'#ffcc90');
      if(level===5){
        rect(0,590,w,27,'#943341');rect(0,593,w,2,'#db965d');rect(0,611,w,2,'#d2985e');
        for(let x=0;x<w;x+=26)local(x,603,()=>path('M-7 0L0 -5L7 0L0 5Z','#b75849'))
      }
      rect(0,570,w,290,V(570,810,'#21193800','#160f2ae5'));
    }
    function displayBase(x,y,s){
      local(x,y,()=>{
        rect(-81,-6,162,105,H(-81,81,'#7d5157','#d69774','#644152'),4,ink,3);
        rect(-96,-14,192,18,V(-14,4,'#f1bc87','#92565e'),4,ink,3);
        rect(-63,19,126,60,'#764152',3,'#e4a572',2);rect(-49,30,98,36,H(-48,48,'#cb8f65','#e8b580','#ad694d'),2,ink);
        for(let i=0;i<3;i++)rect(-31+i*4,40+i*7,62-i*8,2,'#814a41');
        oval(0,-16,70,6,'#2d18356a')
      },s)
    }
    function relic(kind){
      if(kind===0){
        for(const d of [-1,1])local(0,0,()=>{
          line('M48 -256C143 -300 145 -166 71 -167',ink,24);
          line('M48 -256C143 -300 145 -166 71 -167','#b7674d',14);
          line('M48 -260Q116 -291 119 -223','#f2ae6e',4)
        },d,0,1);
        const shape='M-55 -270H55Q30 -217 72 -204C148 -170 42 -45 43 -33Q41 -19 60 -8L58 0H-58L-60 -8Q-41 -19 -43 -33C-42 -45 -148 -170 -72 -204Q-30 -217 -55 -270Z';
        path(shape,H(-98,98,'#6c3643','#dd895c','#ad523d','#5d3146'),ink,4);
        c.save();c.clip(new Path2D(shape));
        for(let y of [-237,-194,-76,-41]){rect(-100,y,200,11,'#482134');rect(-100,y+4,200,2,'#f0b679')}
        for(let x=-90;x<100;x+=30)local(x,-179,()=>path('M0 0L15 15L30 0Z',ink));
        path('M-39 -90C-70 -108 -51 -153 -62 -156C-79 -157 -74 -127 -66 -142C-58 -156 -54 -105 -34 -120Q-16 -141 12 -124L24 -160L34 -146L52 -158L50 -134Q50 -124 36 -118L41 -87H32L23 -106L10 -88H0L10 -107Q-18 -113 -16 -95L-4 -89Z','#342037');
        circle(32,-135,3,trim);circle(42,-136,3,trim);
        path('M-59 -217L-69 -118L-31 -210ZM-62 -89L-17 -207H-8Z','#ffe5ae2b');c.restore();
        rect(-66,-279,132,15,H(-66,66,'#863e44',trim,'#9f4940'),6,ink,3)
      }else if(kind===1){
        const stone=H(-83,90,'#29263a','#514053','#232339','#171b34');
        path('M-88 -6Q-96 -110 -44 -157 L-39 -218H43Q45 -143 64 -108L67 -23Q89 -12 87 -2Z',stone,ink,4);
        line('M-63 -57Q-46 -139 -17 -136M-20 -87Q-23 -32 -35 -14M25 -94L31 -11','#c2956b',3);
        for(let i=0;i<4;i++)line('M-57 '+(-181+i*14)+'Q0 '+(-94+i*14)+' 55 '+(-181+i*14),i%2?'#598991':trim,7);
        path('M0 -122L14 -103L0 -86L-14 -103Z','#24869a',trim,4);
        path('M-68 -234L-76 -329L-29 -277Q0 -284 34 -276L76 -329L62 -211Q43 -177 0 -173Q-54 -184 -68 -234Z',stone,ink,4);
        for(const d of [-1,1])local(0,0,()=>{
          path('M43 -268L68 -309L57 -247Z','#bc7957');
          path('M11 -226Q18 -249 56 -240Q46 -219 11 -226Z',trim);
          oval(31,-234,4,9,'#3b2136');
          line('M6 -255Q22 -269 58 -248 M10 -219L45 -214 M44 -218L62 -227',trim,3);
          oval(65,-211,8,15,null,'#e4a75a',4);
          for(let x=0;x<3;x++)oval(29+x*10,-8,6,6,'#795857',ink)
        },d,0,1);
        path('M-11 -207H11L0 -198Z',trim);line('M-18 -192Q-7 -188 0 -198Q5 -188 16 -192',trim,2);
        circle(0,-302,26,V(-321,-280,'#ffe689','#da734a'),ink,3);
        path('M-8 -271L0 -287L8 -271L0 -251Z','#378f91',trim,2)
      }else{
        const marble=H(-80,65,'#9b7886','#f2c4a4','#a7787a');
        path('M-88 -15Q-119 -75 -56 -89Q-22 -110 -44 -153L27 -185Q9 -97 66 -96Q114 -94 89 -30L56 -16V0H-65V-17Z',marble,'#54354b',4);
        path('M-56 -100Q-24 -60 64 -94Q3 -86 -32 -47Q-57 -19 -89 -37Z','#876677');
        line('M-49 -82Q-9 -52 58 -91 M-68 -64Q-33 -36 24 -53 M-19 -13Q12 -18 65 -70','#ffe2bc',5);
        path('M-62 -200Q-67 -255 2 -257Q47 -253 53 -211L69 -177L53 -174Q55 -129 34 -127L-9 -136Q-50 -157 -62 -200Z',marble,'#5b354a',3);
        path('M3 -181Q18 -188 39 -181L26 -169Z','#946377');
        line('M7 -194Q26 -203 47 -192 M27 -150L46 -152 M31 -144L41 -144','#724b60',3);
        for(const [x,y,r] of [[-54,-164,21],[-61,-195,30],[-66,-226,27],[-43,-252,34],[-13,-263,32],[15,-259,32],[38,-240,25]]){
          circle(x,y,r,R(x-7,y-7,r*1.4,'#f1cea9','#946d7d'),'#81576b',2);
          local(x,y,()=>line('M-12 11Q-28 -12 1 -17Q24 -16 14 4Q10 17 -2 8Q-11 0 2 -6','#81576b',3),r/30)
        }
        oval(-30,-182,12,19,'#daad97','#8c6170',2);
        for(let i=0;i<7;i++)oval(-65+i*14,-192-i*11,8,19,'#bc814e','#edc485',2,i%2?.1:.86)
      }
    }
    function canvas(x,y,s,id){
      local(x,y,()=>{
        rect(-116,-138,248,287,'#260f2877',5);
        rect(-126,-146,252,284,V(-140,142,'#f2b472','#925250','#622f3c'),4,ink,4);
        rect(-116,-136,232,264,null,5,'#5a3041',5);rect(-107,-127,214,245,null,3,trim,3);
        for(const a of [-112,112])for(const b of [-132,124])studs(a,b,1.2);
        c.save();c.beginPath();c.rect(-100,-120,200,230);c.clip();
        rect(-100,-120,200,230,V(-120,110,...(id%2?['#152958','#8170a5','#edab6b']:['#3b4c60','#c97469','#ffc57b'])));
        circle(id%2?40:-39,-44,32,'#ffdb9a');
        path('M-108 16L-33 -27L36 27L76 1L105 7V121H-121Z','#a15a63');
        path('M-111 57Q-52 1 7 40L90 -10L115 1L115 125H-111Z','#573755');
        path('M-100 80Q-45 37 35 70L104 29V119H-102Z','#28283f');
        if(id%3===0){
          path('M-61 119C-47 64 -25 85 -39 10L-29 -40L-9 -15L18 -20L46 -35L48 8C51 44 70 75 63 116Z','#242039');
          for(const j of [-1,1]){oval(j*18,1,11,8,trim);oval(j*18,1,3,7,ink)}
          path('M-46 38Q0 56 51 30L54 47Q3 67 -46 51Z','#bf5540');circle(6,54,8,trim)
        }else if(id%3===1){
          // A little moonlit fleet.
          rect(-100,31,200,79,V(31,110,'#a58ba1','#364b73'));
          for(let i=0;i<22;i++)rect(random()*200-100,36+random()*74,14+random()*20,2,'#ffdf9f75');
          path('M-68 48H59L39 65H-48Z','#341e39');
          line('M-7 -68V48','#41233d',5);
          path('M-3 32V-59L61 32Z M-17 31H-65L-17 -37Z','#f5c89b','#b06f64',2);
          path('M-7 -56V-70L-41 -61Z','#ca4850')
        }else{
          for(let i=0;i<12;i++){
            const u=random()*172-87, b=13+random()*57;
            rect(u,b-46,5,54,'#372642');oval(u,b-34,7,37,'#2a283c')
          }
        }
        path('M-124 62L-11 -132H24L-125 99ZM-93 121L57 -132H73L-83 126Z','#ffe7d00f');
        c.restore();
        rect(-28,149,56,13,brass,2,ink,1.5);rect(-16,154,32,2,ink)
      },s)
    }
    function gallery(){
      rect(0,top,w,height,H(0,w,'#581f3d','#963841','#711f39','#923543','#541c38'));
      for(let x=0;x<w;x+=26)rect(x,top,7,height,'#f49e7710');
      for(let row=0;row<5;row++)local(520,563-row*581,()=>{
        const arch='M-277 -34V-273A277 246 0 0 1 277 -273V-34Z';
        path(arch,V(-515,0,'#4b1a37','#801d31','#4c1632'),ink,24);
        line(arch,brass,15);line(arch,'#f8b471',2);
        const window='M-243 -304 A246 193 0 0 1 243 -304Z';
        path(window,V(-500,-303,'#25356b','#9a8098','#f6b791'),ink,10);
        c.save();c.clip(new Path2D(window));
        for(let i=0;i<57;i++)circle(-244+random()*488,-490+random()*170,.9+random(),light);
        circle(-85+room*75,-424,28,'#ffdfab');
        for(let i=1;i<10;i++)local(0,-304,()=>rect(-4,-280,8,280,'#42253e'),1,pi*i/10-pi/2);
        oval(0,-305,198,154,null,'#522644',7);oval(0,-305,85,72,'#b57564','#462438',8);
        star(0,-327,3);c.restore();
        for(const d of [-1,1]){
          rect(342*d-112,-474,224,420,null,91,'#d17355',3);
          rect(d*474-14,-530,28,502,H(d*474-14,d*474+14,'#734252','#ffbf84','#93424a'),2,ink,3);
          for(const yy of [-535,-40])rect(d*474-29,yy,58,32,brass,5,ink,2);
          canvas(374*d,-252,.65+(row%2)*.07,room*4+row+(d===1?1:0));
          for(let x of [d*310,d*418]){line('M'+x+' -16v-81',trim,6);circle(x,-96,8,brass,ink)}
          line('M'+(d*304)+' -86q'+(d*60)+' 64 '+(d*114)+' 0','#4a1433',11);
          line('M'+(d*304)+' -88q'+(d*60)+' 64 '+(d*114)+' 0','#db514a',5);
        }
        glow(0,-186,345,323,'#ffb562a1');
        if(row%2===0){
          displayBase(0,-86,.92);
          local(0,-102,()=>relic((room+row)%3),.79)
        }else canvas(0,-179,.95,room+row+1);
        if(row===3)rect(-520,-581,1040,581,V(-581,0,'#653a716c','#6116381f'));
        path('M-243 -305H242L390 -7H-112Z',V(-307,0,'#ffe7ad37','#ffda9110'));
        for(let x of [-395,395]){
          rect(x-4,-578,8,103,ink);
          glow(x,-462,146,164,'#ffcb6778');circle(x,-451,16,'#ffdf99');
          local(x,-460,()=>path('M-33 9Q-25 -36 0 -28Q25 -36 33 9Z',H(-33,33,brass,trim,'#89454b'),ink,3));
          path('M'+(x-29)+' -450l-85 311h243l-100 -311Z',V(-451,-140,'#ffe28b55','#ffdd8000'))
        }
        rect(-520,-577,1040,23,V(-577,-554,'#b65952','#4c1c39'),0,ink,2);
        rect(-520,-571,1040,3,trim);
        for(let x=-510;x<520;x+=26)rect(x,-563,14,6,'#ca7b5e');
      });
      stars(344,top,height,['#ffc18b55','#ffdba367']);
    }
    function sphere(x,y,r,palette,ring=false){
      const [d,m,l]=palette;
      local(x,y,()=>{
        glow(0,0,177,177,l+'68');
        if(ring){oval(0,0,177,34,null,m,25);oval(0,0,192,39,null,l,3)}
        circle(0,0,100,R(-42,-57,168,l,m,d),d,3);
        c.save();c.beginPath();c.arc(0,0,100,0,turn);c.clip();
        for(let i=0;i<12;i++){
          let q=-97+i*17+random()*4;
          line('M-118 '+q+' Q-31 '+(q+27)+' 127 '+(q-7),i%3?d+'3f':l+'66',2+random()*14)
        }
        if(!ring){
          for(let i=0;i<10;i++){
            const a=random()*2*pi,s=random()*80,b=3+random()*14;
            oval(cos(a)*s,sin(a)*s,b*.87,b,d+'29',l+'43',1)
          }
        } else oval(18,44,22,10,m,l+'75',3);
        circle(0,0,101,R(-40,-56,149,l+'10',m+'04',dark+'88'));
        circle(0,0,99,null,l+'7c',3);c.restore();
        if(ring){
          for(const [a,b,col,s] of [[177,34,m,25],[192,39,l,3],[177,35,l,8],[164,31,l,2]]){
            c.beginPath();c.ellipse(0,0,a,b,0,0,pi);c.strokeStyle=col;c.lineWidth=s;c.stroke()
          }
        }
      },r/100,-.28)
    }
    const blues=['#24296a','#427fd4','#90f8ee'], mauves=['#421c61','#ae53a3','#ffd0a1'], golds=['#872f75','#e5744c','#ffe189'];
    function orrery(x,y,s){
      local(x,y,()=>{
        rect(-20,4,40,163,H(-20,20,'#7c4263',trim,'#9e4f53'),3,ink,4);
        for(let i=0;i<4;i++)rect(-44-i*10,127+i*8,88+i*20,12,brass,4,ink);
        circle(0,0,129,null,'#d69b68',8);
        for(let i=0;i<48;i++)local(0,0,()=>rect(-1.5,-126,3,i%4?6:13,trim),1,i*pi/24);
        glow(0,0,111,111,'#ffad58ba');
        sphere(0,0,45,golds);circle(0,0,43,R(-10,-15,70,'#fff3b7','#ffac57d9','#e66b6a'));
        for(let i=0;i<3;i++){
          const a=96+i*44, angle=-.45+i*.41;
          oval(0,0,a,41+i*5,null,brass,6,angle);oval(0,-2,a,41+i*5,null,trim,1.7,angle);
          const u=[-1,1,-1][i];sphere(u*a*cos(angle),u*a*sin(angle),[16,29,23][i],[mauves,blues,golds][i])
        }
      },s)
    }
    function scope(){
      for(const d of [-1,0,1]){
        const p='M0 -121L'+(d*121)+' 53';
        line(p,dark,21);line(p,'#94678c',14);line(p,'#dfaa76',4);
        rect(d*121-13,45,26,12,ink,3)
      }
      circle(0,-131,47,'#564070',dark,5);studs(0,-125,4);
      local(0,-163,()=>{
        rect(-210,-13,226,26,'#98667e',4,ink,3);
        rect(-172,-27,137,54,V(-27,27,'#c29272','#463269','#252050'),6,dark,5);
        rect(-87,-48,287,96,V(-48,48,'#9376b7','#4c3d80','#211e55'),8,dark,4);
        for(let x of [-210,-167,-90,117,174]){
          let h=x===-210?22:x<-90?32:55;
          rect(x,-h,19,h*2,V(-h,h,trim,brass,'#573457'),6,ink,3)
        }
        rect(-58,-36,170,4,'#d3c1fe78',2);
        oval(198,0,17,55,'#7b4c68',ink,3);oval(198,0,12,46,V(-43,43,'#aff6ff','#4295de','#482078'));
        oval(194,-13,3,18,'#e7fdff');
        rect(-64,-70,125,13,'#a87583',3,ink,3);rect(-57,-57,5,10,brass);rect(40,-57,5,10,brass);
      },1,-.5)
    }
    function observatory(){
      rect(0,top,w,height,V(top,570,'#1d1c54','#492275','#101444','#442666','#171547'));
      for(let i=0;i<27;i++)glow(random()*w,top+random()*2750,220+random()*461,110+random()*225,pick(['#d04bce46','#6d9fef4f','#502fd578']));
      stars(1110,top,2830,['#f0e7ffa9','#96e7ffd8','#feddb9cc']);
      for(let i=0;i<57;i++){
        let x=random()*w,y=top+random()*2700;
        for(let j=0;j<5;j++){
          const X=x+random()*125-20,Y=y+random()*133-45;
          circle(x,y,3,'#bad7f393');line('M'+x+' '+y+'L'+X+' '+Y,'#96e7ff51',1.2);x=X;y=Y
        }
        star(x,y,.78)
      }
      for(let row=0;row<4;row++)local(520,500-row*745,()=>{
        const arch='M-495 71V-232C-495 -820 495 -820 495 -232V71';
        line(arch,'#1d143e',38);line(arch,'#523464',30);line(arch,'#c87972',4);
        local(0,-185,()=>{
          for(let k=-10;k<=10;k++)local(0,0,()=>rect(-2,-483,4,k%4?16:29,'#f6b88399'),1,k*pi/20);
          circle(0,0,347,null,'#b687bb54',2);
          for(let k=0;k<5;k++)oval(0,0,337+k*17,123+k*30,null,'#c38ad051',1.6,k*1.04);
        });
        const id=(room+row)%3;
        if(row===3){
          // Looking up through the glass cupola into a spiral galaxy.
          local(-58,-239,()=>{
            glow(0,0,420,420,'#bb79f9a8');
            for(let j=0;j<540;j++){
              let angle=6*random(),r=angle*65+random()*42-21;
              angle+=j%2*pi+random()*.29;
              circle(r*cos(angle),r*sin(angle),random()*7,pick(['#ebc8fa99','#79bbfc77','#fff6c899']))
            }
            glow(0,0,173,173,'#fff4c3ee');glow(0,0,75,75,'#fff4df');
          },1,-.42,.43);
          sphere(263,-62,54,blues)
        }else if(!id){
          orrery(-112,-119,1.07);sphere(283,-359,78,blues,true);sphere(-338,-436,45,mauves)
        }else if(id===1){
          sphere(-82,-214,155,mauves,true);sphere(238,-465,51,golds);sphere(314,-103,63,blues)
        }else{
          sphere(-234,-359,138,blues);sphere(17,-399,37,mauves);
          local(145,-5,scope,1.15)
        }
        for(let x of [-427,427]){
          line('M'+x+' -408v247','#a88592',2.6);circle(x,-152,13,'#985d79',ink,2);
          star(x,-136,2.8);glow(x,-137,51,51,'#ffbd707f')
        }
        rect(-520,48,w,26,H(-520,520,'#412862','#6d5080','#392758'),2,dark,4);
        rect(-520,53,w,3,'#d99c75');
        for(let i=-470;i<500;i+=94)studs(i,64,.7)
      });
    }
    function cog(x,y,r,count,angle){
      local(x,y,()=>{
        const metal=V(-99,99,'#eab16b','#ae5a36','#733b48');
        let outline='';
        for(let i=0;i<count;i++)for(let j=0;j<4;j++){
          const a=turn*(i+[0,.11,.53,.68][j])/count,m=j===1||j===2?100:84;
          outline+=(outline?'L':'M')+(m*cos(a))+' '+(m*sin(a))
        }
        const teeth=new Path2D(outline+'Z');
        teeth.moveTo(67,0);teeth.arc(0,0,67,0,turn,true);
        local(1,9,()=>draw(teeth,'#482237',ink,2));
        for(let i=0;i<8;i++)local(0,0,()=>{
          path('M-9 -8L-6 -78H6L9 -8Z',metal,ink,2);rect(-5,-71,2,48,'#ffcd8573')
        },1,i*pi/4);
        draw(teeth,metal,ink,2.5);
        circle(0,0,74,null,'#fbc37773',2.5);
        for(let i=0;i<count;i++)local(0,0,()=>line('M97 4L97 '+(255/count),'#f9cd8c9c',1.8),1,i*turn/count);
        circle(0,0,25,metal,ink,2);circle(0,0,18,null,trim,1.4);studs(0,-2,2.1)
      },r/100,angle)
    }
    function bell(x,y,s){
      line('M'+(x-17*s)+' -630V'+(y-135*s),ink,12);
      local(x,y,()=>{
        circle(0,-130,20,null,brass,9);
        path('M-103 58C-102 14 -74 40 -68 -50C-61 -150 61 -150 68 -50C74 40 102 14 103 58Z',H(-103,103,'#783b37','#d2823b','#ffe09a','#b16939','#833c42','#e5824f'),ink,4);
        for(const y of [-81,-73,11,21])line('M-59 '+y+'q61 -24 118 0','#7c3543',5);
        oval(0,57,104,29,'#713441',ink,5);oval(0,58,101,26,null,trim,6);
        oval(0,67,22,26,V(52,94,'#65283a','#f4a559'),ink,4);
        star(-4,-31,2.5,'#ffe19b')
      },s,-.115)
    }
    function dial(x,y,r){
      local(x,y,()=>{
        glow(0,0,387,387,'#ff995a99');
        circle(0,0,229,ink,ink,5);circle(0,0,225,V(-222,220,'#ef9952','#753a3c','#4a2436'));
        circle(0,0,216,null,trim,2);
        circle(0,0,198,R(-55,-75,307,'#ffe1a5','#f5b36e','#d07655'),ink,10);
        for(let n=0;n<12;n++)local(0,0,()=>{line('M0 0V-197','#9d4e41',3);studs(0,-210,1.1)},1,(n+.5)*pi/6);
        for(let n=0;n<60;n++)local(0,0,()=>{
          rect(-1.8,-190,3.6,n%5?9:16,'#54273b');
          if(n%5===0){
            c.save();c.scale(-1,1);c.font='bold 32px Georgia,serif';c.textAlign='center';c.fillStyle='#52253b';
            c.fillText(['XII','XI','X','IX','VIII','VII','VI','V','IV','III','II','I'][n/5],0,-139);c.restore()
          }
        },1,n*pi/30);
        for(const r of [119,128,171])circle(0,0,r,null,'#66303d',r===128?7:2);
        for(let i=0;i<16;i++)local(0,0,()=>path('M0 -110L9 -65L0 -25L-9 -65Z','#cf7859','#b46853',1.5),1,i*pi/8);
        for(const a of [-1.6,-.17])local(0,0,()=>{
          path('M0 -173L-14 -130L-6 -116L-8 49H8L6 -116L14 -130Z',ink);
          circle(0,49,15,ink);circle(0,49,7,'#eeb172')
        },a<-1?.72:1,a);
        circle(0,0,21,ink);studs(0,-1,2.6)
      },r/230)
    }
    function clockTower(){
      rect(0,top,w,height,H(0,w,'#46213a','#884745','#552944','#76343d','#42203b'));
      for(let row=0;row<57;row++)for(let x=row%2?-70:0;x<w;x+=140){
        rect(x,top+row*50,140,50,pick(['#54253938','#ffaf7b09','#210f2c2b']),4,'#28122954',3);
        rect(x+4,top+row*50+3,131,2,'#ffc08924')
      }
      for(let row=0;row<4;row++)local(520,550-row*701,()=>{
        const id=(room+row)%3;
        for(let x of [-313,0,313])local(x,0,()=>{
          const arch='M-116 -12V-376Q-112 -522 0 -582Q112 -522 116 -376V-12Z';
          path(arch,V(-585,-12,'#814478','#f99773','#ffd89c','#cd7073'),ink,33);
          line(arch,'#ba795f',14);line(arch,'#74384a',7);
          c.save();c.clip(new Path2D(arch));
          if((room+row)%2===0&&x<0){
            circle(37,-283,66,'#ffeab5');glow(37,-283,101,101,'#fff6ab93')
          }
          for(let i=0;i<14;i++){
            const h=100+random()*95;
            rect(i*21-130,-h,27,h,'#915074');
            rect(i*21-128,-h-9,13,12,'#915074')
          }
          for(let i=0;i<6;i++)local(random()*143-88,-210-random()*253,()=>path('M-182 2Q-104 0 -55 -10Q-21 -51 24 -24Q51 -27 65 -12L180 2Z','#ffebbc6f'),random()*.8+.37);
          line('M0 -590V0M-120 -390H125M-120 -167H125','#7d4053',9);c.restore()
        });
        for(let x of [-485,485]){
          rect(x-25,-700,50,710,H(x-25,x+25,'#412132','#a55642','#512039'),3,ink,4);
          for(let i=0;i<3;i++){
            rect(x-28,-583+i*250,56,42,'#814145',3,ink,3);
            studs(x-13,-570+i*250);studs(x+14,-557+i*250)
          }
        }
        for(const x of [-211,191]){
          const y=x>0?-87:-194;
          rect(x-4,-701,8,701+y,ink);
          for(let j=-690;j<y;j+=24)oval(x,j,7,10,ink,brass,2);
          rect(x-19,y,38,86,H(x-19,x+19,'#783446',trim,'#9c594b'),12,ink,4);
          for(let j=0;j<2;j++)rect(x-21,y+7+j*58,42,8,brass,2,ink)
        }
        if(row===3){
          // The top trusses open onto the dawn skyline.
          const girders='M-492 -617L-32 4M492 -617L32 4M-453 -637L458 -637';
          line(girders,ink,42);line(girders,'#693549',34);line(girders,'#bf7159',5);
          for(let j=0;j<5;j++){
            let xx=j*73,yy=-38-j*100;
            studs(60+xx,yy,1.6);studs(-60-xx,yy,1.6)
          }
          bell(0,-367,1.36);
          cog(-280,-77,105,13,.1);cog(318,-155,163,18,.2)
        }else if(id===0){
          cog(-149,-209,216,22,.072);cog(108,-399,144,15,.014);cog(150,-125,118,13,.41);cog(334,-237,115,13,.1)
        }else if(id===1){
          dial(-17,-306,267);cog(-381,-84,154,17,.34);cog(375,-55,113,15,.11)
        }else{
          bell(-273,-336,.93);bell(71,-324,1.66);bell(340,-407,.7);cog(-65,-23,121,14,.24);cog(153,-20,113,14,.05)
        }
        rect(-520,-685,w,57,V(-685,-630,'#df945a','#813b3d','#593246'),0,ink,4);
        rect(-520,-653,w,5,'#522235');
        if(row>0)rect(-520,-700,w,701,V(-700,1,'#f8846633','#311e4311'));
        for(let x=-462;x<520;x+=102)studs(x,-667,1.3)
      });
      stars(346,top,height,['#fbd2967a','#ffc78880'])
    }
    c.save();c.beginPath();c.rect(0,top,w,height);c.clip();c.lineCap='round';c.lineJoin='round';
    if(level===5)gallery();
    else if(level===6)observatory();
    else clockTower();
    rect(0,top,w,height,H(0,w,'#19133491','#21133225','#20133720','#19133491'));
    for(let x of [0,w]){
      rect(x-13,top,26,height,ink);
      rect(x-7,top,14,height,level===6?'#443561':'#70374a');
      rect(x-4,top,3,height,level===6?'#815897':'#bb6650')
    }
    flooring();
    if(!paper){
      paper=document.createElement('canvas');paper.width=199;paper.height=211;
      const pc=paper.getContext('2d');
      for(let i=0;i<1260;i++){
        pc.fillStyle=i%2?'#ffecd810':'#190e2e19';
        pc.fillRect(random()*199,random()*211,random()*2.6+.7,random()+.7)
      }
    }
    rect(0,top,w,height,c.createPattern(paper,'repeat'));
    c.restore()
  };
})();
