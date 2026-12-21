// Hand-painted canvas sets for the three adjacent rooms. Paint once per backdrop.
(() => {
  let grain;
  window.paintRoom = (g, room) => {
    const W=1040, pi=Math.PI, ink='#211e42', trim='#c79c81', pale='#ffe9ae';
    let seed=92713+room*8887;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const pick=a=>a[Math.floor(rand()*a.length)];
    const grad=(v,cs)=>{cs.forEach((c,i)=>v.addColorStop(i/(cs.length-1),c));return v};
    const v=(y,b,...cs)=>grad(g.createLinearGradient(0,y,0,b),cs);
    const h=(x,r,...cs)=>grad(g.createLinearGradient(x,0,r,0),cs);
    const shade=(x,y,r,...cs)=>grad(g.createRadialGradient(x,y,0,x,y,r),cs);
    function paint(obj,c,k,w){
      if(c){g.fillStyle=c;g.fill(obj)}
      if(k){g.strokeStyle=k;g.lineWidth=w||2;g.stroke(obj)}
    }
    function p(d,c,k,w){paint(new Path2D(d),c,k,w)}
    function l(d,c=ink,w=2){p(d,null,c,w)}
    function r(x,y,w,b,c,rad,k,sw){
      if(!rad&&!k){g.fillStyle=c;g.fillRect(x,y,w,b);return}
      const q=new Path2D(); q.roundRect(x,y,w,b,rad||0);paint(q,c,k,sw);
    }
    function e(x,y,a,b,c,k,w,ang=0){
      const q=new Path2D();q.ellipse(x,y,a,b,ang,0,2*pi);paint(q,c,k,w)
    }
    function local(x,y,fn,scale=1,angle=0,yscale=scale){
      g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,yscale);fn();g.restore()
    }
    function glow(x,y,a,b,c){local(x,y,()=>e(0,0,1,1,shade(0,0,1,c,c.slice(0,7)+'00')),a,0,b)}
    function star(x,y,s,c=pale){
      local(x,y,()=>p('M0 -6 Q.7 -1.2 4.1 0 Q.7 .8 0 6 Q-.7 1 -4.1 0 Q-.7 -1 0 -6',c),s);
    }
    function knob(x,y,a=4){
      e(x,y+3,a+1,a+1,'#15133383');
      e(x,y,a,a,v(y-a,y+a,'#edc79c','#a26469'),ink,1.5);
      e(x-1,y-1,a*.44,a*.31,pale)
    }
    // Boston roofs, triple-deckers, office lights and the two towers across the river.
    function skyline(w,b,moonX,moonY,moonR){
      r(0,0,w,b,v(0,b,'#182251','#33459a','#7488e5','#faada6'));
      glow(moonX,moonY,moonR*3.3,moonR*3.3,'#8ee2ff74');
      e(moonX,moonY,moonR*1.24,moonR*1.24,'#dcfff415');
      e(moonX,moonY,moonR*1.11,moonR*1.11,'#dcfff41c');
      e(moonX,moonY,moonR,moonR,v(moonY-moonR,moonY+moonR,'#ffefbc','#fff8e1'));
      for(const [u,t,z] of [[-.6,.35,.17],[-.4,.62,.08],[.42,-.5,.14],[.6,-.32,.058]]){
        e(moonX+u*moonR,moonY+t*moonR,z*moonR,z*moonR,'#efb48557')
      }
      for(let i=0;i<w*.33;i++){
        let x=rand()*w,y=rand()*b*.7;
        if(Math.hypot(x-moonX,y-moonY)<moonR+4)continue;
        if(i%11===0)star(x,y,.4+rand()*.52,'#ffeec4')
        else e(x,y,.4+rand(),.4+rand(),'#d6ecffd6')
      }
      for(let i=0;i<7;i++){
        const y=b*(.31+rand()*.33);
        local(rand()*w,y,()=>{
          p('M-87 0 Q-71 -3 -43 -4 Q-26 -13 -5 -9 Q24 -28 43 -6 Q80 -6 96 0 Z','#d6ccf55a');
          r(-31,3,137,1.8,'#eae5ff5c',1)
        },.37+rand()*.55)
      }
      for(let x=-10;x<w;x+=15+rand()*9){
        let y=b*(.66+rand()*.15);
        r(x,y,24,b-y,'#525baf');
        r(x+4,y-6,13,7,'#525baf');
      }
      let X=w*.66,Y=b*.45;
      r(X+11,Y-29,2,46,'#282f6c');e(X+12,Y-29,1.8,1.8,'#ff998a');
      r(X+6,Y-9,13,10,'#2b377d');
      r(X-2,Y,29,b-Y,'#313b85');
      r(X-1,Y+2,27,3,'#eebca5');
      r(X+18,Y+7,9,b-Y,'#263067');
      for(let j=0;j<3;j++)r(X+1+6*j,Y+9,2,b-Y,'#53649c');
      for(let j=0;j<12;j++) r(X-1,Y+10+7*j,18,1.7,pick(['#ffd7a1','#9098cc','#394782']));
      X=w*.22;Y=b*.56;
      p('M'+X+' '+Y+' l27 -14 v140 h-27Z','#3d4998');
      r(X+20,Y-9,5,134,'#2a3977');
      for(let j=0;j<3;j++) r(X+1+6*j,Y+3-j*3,3,112,'#607bbc');
      for(let x=-11;x<w;x+=29+rand()*8){
        let y=b*(.73+rand()*.12),color=pick(['#313975','#262e66','#242f66']);
        r(x,y,39,b-y,color);r(x+7,y-12,5,14,color);
        if(rand()>.4)p('M'+(x-2)+' '+y+'l20 -15 22 15Z',color);
        r(x-2,y,42,3,'#252a5b');
        for(let j=0;j<3;j++)for(let i=0;i<3;i++){
          let a=x+4+i*10,f=y+8+j*14;
          r(a,f,5,7,pick(['#e5a78d','#ffdfa4','#1e2758','#21285a','#191f51']),.8)
        }
      }
      for(let x=-32;x<w;x+=52){
        let y=b*(.88+rand()*.1);
        r(x,y,59,b-y,'#191f4b');r(x+8,y-16,9,17,'#191f4b');
        r(x+6,y-18,13,4,'#191f4b');
        r(x,y-2,58,2,'#545277')
      }
      p('M0 115L90 0H120L0 152Z M0 162L128 0H136L0 175Z','#d4f5ff12')
    }
    function windowPane(x,y,w,b,arch){
      local(x,y,()=>{
        const path=arch?'M0 '+b+'V114 C0 -45 '+w+' -45 '+w+' 114V'+b+'Z':'M0 '+b+'V0H'+w+'V'+b+'Z';
        glow(w*.5,b*.6,w,1.17*b,'#abc6ff70');
        local(4,10,()=>p(path,null,'#17183750',33));
        p(path,ink,ink,29);
        p(path,ink,'#635882',24);
        p(path,ink,'#b8aad3',14);
        p(path,ink,'#37365f',9);
        g.save();g.clip(new Path2D(path));
        if(arch)skyline(w,b,w*.4,b*.34,42);
        else skyline(w,b,w*.29,b*.29,30);
        for(const X of arch?[w*.225,w*.775]:[w*.5]){
          r(X-5,0,10,b,'#2f3059');r(X-2,0,4,b,'#847fa7');r(X+2,0,1.8,b,'#cac2df')
        }
        const bar=arch?b*.53:b*.48;
        r(0,bar-4,w,11,'#292955');r(0,bar-3,w,6,'#746d96');r(0,bar-3,w,1.5,'#b8b6df');
        g.restore();
        r(-21,b+9,w+42,13,'#312e57',4,ink,2);
        r(-24,b+3,w+48,10,'#897994',3,ink,2);
        r(-23,b+4,w+46,3,'#cabfd3',1.6);
        p('M0 '+(b+5)+'l-107 274h'+(w+230)+'L'+w+' '+(b+5)+'Z',v(b,b+275,'#abcaff26','#99c7ff05'))
      })
    }

    function wall(){
      r(0,-360,W,1080,v(-115,590,...[
        ['#162045','#375175','#667c93','#365470','#2e345d'],
        ['#231e47','#593c6c','#966082','#794e72','#402e57'],
        ['#171b44','#333568','#53568b','#615585','#322956']
      ][room]));
      if(room===0){
        for(let j=0;j<9;j++)for(let x=-(j%2)*60;x<W;x+=120){
          let y=143+j*46;
          r(x,y,120,46,'#23365c4d');
          r(x+1.5,y+1.5,117,43,pick(['#5597ab51','#5498a882','#78adbd4d','#408ca35b']),4);
          r(x+4,y+2,112,2,'#c0f2f62c',1);
          if(rand()>.75)r(x+7,y+6,12+rand()*32,2,'#c0f2f62c',1)
        }
        r(0,138,W,5,'#28385d');r(0,138,W,2,'#96a8bb')
      } else {
        for(let j=-4;j<13;j++)for(let i=0;i<18;i++){
          const x=i*64+(j%2)*32,y=15+j*47;
          if(room===1) {
            l('M'+x+' '+(y-24)+'l32 24 -32 23 -32 -23Z','#ffc68a16',1.3);
            p('M'+x+' '+(y-6)+'l4 6 -4 6 -4 -6Z','#fdc8b422')
          } else {
            star(x,y,1.11,'#e9bcac41');e(x+27,y+7,1,1,'#ffddb951')
          }
        }
        let top=room===1?364:387;
        r(0,top,W,200,room===1?'#54385a':'#373363');
        for(let x=15;x<W;x+=73){
          r(x,top,5,192,'#1e1a3d7d');r(x+5,top,2,192,'#cfa1a42e')
        }
        r(0,top,W,12,'#292043');r(0,top,W,7,'#745278');r(0,top,W,2,'#c1888a')
      }
      r(0,-360,W,315,v(-270,-45,'#15142f','#252342'));
      r(0,-56,W,24,'#211d3d');r(0,-53,W,13,'#544461');r(0,-40,W,3,'#957088');
      r(0,541,W,31,'#1f1e3c');
      r(0,544,W,20,'#503656');r(0,544,W,4,'#8f6572');
      r(0,553,W,8,'#322643')
    }
    function floor(){
      r(0,569,W,151,v(569,720,'#ab6d71','#593957','#241c3e'));
      let y=570;
      for(let j=0;j<5;j++){
        let step=20+j*6;
        for(let x=-175*(j%2);x<W;x+=335){
          let end=x+333;
          r(x,y,333,step-2,pick(['#be607311','#eb976320','#391d401c','#1e1a3a21']));
          r(x,y,333,1.5,'#ffd6a838');
          l('M'+end+' '+y+'v'+(step-2),'#20183676');
          for(let i=0;i<9;i++){
            let z=x+rand()*227;
            r(z,y+3+rand()*(step-8),14+rand()*86,.75+rand(),pick(['#f9c3962b','#1c163738']),1)
          }
        }
        y+=step;r(0,y-2,W,2,'#19142b9e')
      }
      r(0,566,W,4,'#19162d');
      if(room===1){
        p('M193 574H806L877 633H108Z','#301e41',ink,4);
        p('M194 572H804L870 628H116Z','#b24e63','#e49b75',3);
        p('M214 577H788L835 618H153Z','#453762','#fdc47f',2);
        for(let i=0;i<9;i++){
          const x=226+67*i;
          p('M'+x+' 583l28 14 -28 14 -28 -14Z','#9d556d','#e79c74',2);
          p('M'+x+' 592l10 5 -10 5 -10 -5Z','#ffc486')
        }
      }
      r(0,610,W,110,v(610,720,'#1b163200','#18142d9c'))
    }
    function pendant(x,y){
      local(x,y,()=>{
        r(-3,-376,6,355,ink);r(-1,-362,1.2,305,'#aa7e74');
        p('M-52 0L-179 391H260L52 0Z',v(0,390,'#ffcf829a','#ffb66043','#ffcc9000'));
        glow(0,27,190,208,'#ffba5a9d');
        glow(0,180,220,235,'#f8ad6971');
        r(-11,-57,22,27,trim,5,ink,3);
        r(-6,-56,4,25,pale,2);
        p('M-54 0Q-42 -42 -9 -43H9Q42 -42 54 0Z',h(-47,55,'#6c3450','#e86b4d','#ff9358','#97485b'),ink,3);
        l('M-34 -18 Q-25 -32 -10 -34','#ffc17d',4);
        e(0,0,57,9,'#ffbe6a',ink,3);e(0,3,50,5,'#ffe998');
        e(0,6,16,14,'#fff4c0');glow(0,11,76,74,'#ffe997ba')
      })
    }
    function kitchen(){
      glow(313,390,352,412,'#9acbdb72');
      windowPane(193,45,228,253,false);
      // Rolled linen shade and little brass pull.
      r(168,26,278,24,'#342d52',4,ink,3);
      r(171,28,272,9,'#ae686d',4);
      for(let i=0;i<3;i++)r(176,36+i*10,263,11,'#a25666',4,'#522e53',1.5);
      r(176,65,263,4,'#d18a76',2);
      l('M429 52v82','#ffda9c',1.8);knob(429,138,4);
      for(let i=0;i<2;i++){
        let X=749+i*149;
        r(X+4,-20,150,221,'#18183180',8);
        r(X,-30,149,218,'#3f4d73',6,ink,3);
        r(X+4,-26,141,207,'#56648a',5);
        r(X+15,-11,119,178,'#34486b',3,ink,2);
        r(X+21,-6,108,168,v(-7,168,'#364669','#516287'),3);
        r(X+19,161,110,3,'#7d82a2',2);
        knob(X+(i?15:134),145,6)
      }
      r(758,190,270,5,'#e69462',2);
      r(769,192,248,4,pale,2);
      glow(895,240,210,220,'#ffcd868c');
      r(777,223,220,9,'#675775',4,ink,2);
      r(779,224,216,2,'#cd9980',1);
      knob(788,227);knob(985,227);
      // A skillet, spoon and spatula.
      local(834,237,()=>{
        r(-6,-11,12,71,'#623c59',5,ink,3);
        e(0,-2,2.4,4,'#f3bd85');
        e(0,75,40,40,'#394266',ink,4);
        e(0,73,33,32,'#303150','#8987a1',2);
        l('M-21 51Q-33 62 -26 79','#d3abb3',3)
      },1,.09);
      for(let i=0;i<2;i++){
        local(907+i*42,236,()=>{
          r(-5,-10,10,83,i?'#b87d72':'#8d8398',4,ink,2);
          e(0,-3,2.4,4,'#f5c68a');
          if(i)e(0,80,13,19,'#c5876e',ink,2.4);
          else {
            r(-14,58,28,37,'#9a94ae',5,ink,2.4);
            for(let j=-1;j<=1;j++)r(j*6-1.5,65,3,23,ink,2)
          }
        },1,i?-.08:.07)
      }
      // Kirby's marker portrait, right down to the crooked tail.
      local(491,307,()=>{
        e(103,262,119,4,'#1c15336e');
        for (const x of [12,172])r(x,239,21,22,'#34314d',4,ink,3);
        r(4,9,209,253,'#1916308c',13);
        r(0,0,205,248,h(0,209,'#7498b2','#b0c4cf','#88a2bc'),15,ink,4);
        l('M6 48V16Q6 6 17 6H172','#d1e7ea',3);
        r(0,85,205,8,'#29314e');r(3,93,199,3,'#d2d3e3');
        for(let y of [25,115]){
          r(17,y+3,12,47,'#3e4765',5);
          r(13,y,13,45,'#6e687d',5,ink,2);
          r(14,y,7,44,'#edb68b',4)
        }
        local(115,167,()=>{
          r(-59,-45,126,100,'#48456358');
          r(-63,-50,126,100,'#f6e1c0');
          local(-58,-45,()=>{
            const pen='#393055';
            l('M165 260 Q144 224 111 249 C110 202 75 222 27 224 M173 327L76 433 M216 330L221 471 M396 312L429 439 M462 291Q473 357 556 387',pen,19);
            p('M121 311Q195 149 429 190Q479 219 496 276Q382 379 148 349Z',pen,pen,15);
            l('M150 307Q275 181 423 205 M221 337Q358 318 443 253','#514070',20);
            p('M439 167Q435 133 469 93L469 52L500 85L538 96L576 54L552 135Q567 198 500 210Q453 193 439 167Z',pen,pen,14);
            e(507,150,39,47,'#f6e1c0');
            l('M503 123L510 121 M526 124L531 127 M475 168L442 172 M473 183L446 191 M547 163L581 134 M546 168L599 174 M539 182L563 207',pen,16);
            p('M497 151L522 157L506 171Z',pen,pen,10)
          },.182);
          e(-9,-47,8,8,'#d9515a','#87344f',1.5);e(-11,-50,3,2,'#ffc28e')
        },1,.065);
        star(64,48,2.5,'#ffd879');e(158,32,10,10,'#d96764','#7c405a',2);
        e(155,29,3,2,'#f7bd9c');
      });
      pendant(102,164)
    }
    function catPicture(x,y){
      local(x,y,()=>{
        r(-80,-90,181,204,'#1b173f7a',5);
        r(-90,-100,180,204,'#954859',5,ink,4);
        r(-85,-95,170,194,trim,3);
        r(-79,-89,158,182,'#ad6462',3,ink,2.5);
        r(-73,-83,146,170,'#f7d5a7',0,ink,2.5);
        r(-65,-75,130,154,v(-75,78,'#9b514f','#f5a660'));
        e(0,-11,46,52,'#ffc780');
        p('M-42 79 Q-48 56 -29 33 Q-52 21 -44 -13 L-46 -53 Q-27 -48 -19 -29 Q0 -34 18 -29 Q28 -44 46 -52 L44 -13 Q52 21 26 33 Q45 58 41 79Z','#24203e');
        for(let i of [-1,1]){
          e(i*19,0,12,13,'#fae991');e(i*18,1,5,10,'#201c36');e(i*18-3,-4,2.5,2.5,'#fff9e6');
          l('M'+(i*27)+' 12l'+(i*29)+' -6M'+(i*27)+' 17l'+(i*28)+' 5','#ffe8b7',1.7);
          star(i*46,-14*i-34,.83);
        }
        p('M-5 11Q0 9 5 11L0 16Z','#0a0b17','#79718b',1.1);
        p('M0 47Q-14 37 -19 40 Q-26 56 -18 63L0 55L17 63 Q23 59 20 39Q16 36 0 47Z','#e8534e',ink,2);
        knob(0,51,6)
      },.88,-.045)
    }
    function lamp(x){
      local(x,0,()=>{
        r(-5,197,10,365,'#93626b',3,ink,3);
        r(-3,201,3,350,'#d6aa89',1.5);
        e(0,558,45,10,'#704259',ink,3);
        e(0,552,30,4,'#b8786d');
        l('M35 190v69','#e2aa80',2);knob(35,263);
        glow(0,182,260,285,'#ffc05eae');
        p('M-66 211L-188 542H215L66 211Z',v(211,542,'#ffc76472','#ffcb8000'));
        p('M-75 211L-47 109 Q0 99 47 109 L75 211Z',h(-72,72,'#de795a','#ffdd86','#fff0a8','#efa762'),ink,3);
        for(let i=-3;i<=3;i++)l('M'+(i*13)+' 109L'+(i*21)+' 211','#ffcd747d',2.3);
        l('M-45 114Q0 106 46 114','#ffeaa9',2);
        e(0,211,75,6,'#ffdb87','#824754',2);e(0,211,65,4,'#fff7cd');
        glow(0,214,105,87,'#ffd07997')
      })
    }
    function living(){
      glow(492,313,325,280,'#fdad886e');
      // Four tiny brass pins hold up the string lights.
      for(let j=0;j<4;j++){
        const x1=j*260;
        l('M'+x1+' 0q130 154 260 0','#2f213e',3.4);
        for(let i=0;i<7;i++){
          const t=(i+.5)/7,x=x1+260*t,y=308*t*(1-t);
          r(x-3,y-1,6,10,ink,2);e(x,y+12,4,6,'#ffec9a');
          glow(x,y+12,27,29,'#ffcf668a');e(x,y+11,2.8,4.8,pale)
        }
      }
      catPicture(221,208);
      // Shelves tucked into a walnut bookcase.
      local(750,109,()=>{
        r(6,9,258,440,'#16132c73',5);
        r(0,0,257,426,'#7e485e',6,ink,4);
        r(11,13,234,413,'#362447',4,ink,3);
        for(let shelf=0;shelf<2;shelf++){
          let y=104+shelf*104;
          r(7,y,243,13,'#9d5963',3,ink,2);r(9,y,240,3,'#e49a7e',1.5);
          for(let x=17;x<222;){
            let w=11+rand()*12,b=42+rand()*35;
            let color=pick(['#5d5286','#6a5681','#b36772','#447481','#855070','#a97b77']);
            r(x,y-b-1,w,b,color,2,ink,1.5);r(x+2,y-b+2,2,b-5,'#ffdf9529');r(x+1,y-b+7,w-2,2,'#ffd48a88');r(x+1,y-11,w-2,2,'#ffd48a7f');
            if(rand()>.5)r(x+3,y-b+16,w-6,b*.28,'#ffc7954d',1);
            x+=w+1
          }
        }
        for(let x of [12,128]){
          r(x,226,116,190,'#5f3958',5,ink,2.6);
          r(x+9,235,98,171,'#472848',3,'#815066',2);
          knob(x===12?110:145,312);
        }
        r(0,-6,265,13,'#935869',2,ink,2);r(0,-5,265,2,'#eca384')
      });
      // A climbing vine.
      for(let j=0;j<3;j++){
        local(986-j*27,102,()=>{
          let n=[13,8,5][j];
          l('M0 0q-20 28 -3 '+(n*12),'#193141',3);
          for(let i=n-1;i>=0;i--){
            const y=i*12,s=i%2===0?-1:1;
            local(-10,y,()=>{
              p('M0 0Q-16 -4 -20 16L-21 23Q1 21 0 0Z',pick(['#3c8980','#4a777a','#49957d']),ink,1.8);
              l('M-3 3l-12 13','#a3d0947f',1.5)
            },s*(.9+i*.015),0,1)
          }
        })
      }
      // Plump settee.
      local(511,380,()=>{
        for(let i of [-1,1])r(i*153-11,137,22,51,'#512d49',5,ink,3);
        r(-177,-30,354,157,v(-30,125,'#bd6171','#773d64'),39,ink,4);
        for(let i of [-1,1]){
          local(i*78,34,()=>{
            r(-76,-56,153,112,v(-56,55,'#df806e','#a74e65'),24,'#743656',3);
            l('M-68 -22Q-69 -50 -50 -50H47','#f8a77d',2);
            e(0,-9,6,6,'#904358');e(1,-11,4.5,4,'#b15860')
          },1,.026*i);
          local(i*117,42,()=>{
            p('M-42 -45 Q0 -36 43 -43 Q35 -4 41 40 Q0 31 -40 40Q-31 0 -42 -45Z',i<0?'#f7b664':'#5497a2','#653653',2.5);
            star(0,-5,3.6,i<0?'#f78856':'#a8dad1')
          },.92,.26*i)
        }
        r(-169,91,338,75,v(91,167,'#a34965','#6f3858'),15,ink,3);
        r(-165,68,330,48,v(68,116,'#e47d74','#ae4c65'),17,'#713452',3);
        l('M-149 76H149','#f99b7e',3);l('M0 69V116','#7d3856',3);
        for(let i of [-1,1]){
          r(i*165-29,36,58,130,v(36,160,'#c85e66','#8f405e'),22,ink,3);
          e(i*165,47,32,30,'#dc746e','#743354',3);
          e(i*165,48,22,20,'#bc5867','#f39d7a',1.5)
        }
      });
      lamp(81)
    }
    function bedroom(){
      glow(518,313,426,411,'#b7bbff80');
      windowPane(311,15,418,313,true);
      for(let s of [-1,1]){
        local(519,0,()=>{
          p('M112 -18 Q110 115 198 201 Q182 233 148 377Q204 405 262 380Q221 278 236 211 Q268 128 252 -18Z',h(123,258,'#9d6590','#5f477b','#9d628a','#683663'),ink,3);
          l('M137 -15Q131 112 204 196 M178 -14Q160 105 213 197M228 -18Q218 54 221 140 M210 241Q191 310 188 362','#d69cb35e',4);
          l('M155 3 Q170 138 204 179M207 2Q213 135 221 199M228 242Q218 297 237 355','#462f637d',5);
          p('M192 199Q207 205 241 199L240 220Q215 227 189 216Z','#d19b70',ink,2);
          l('M198 205Q218 210 239 205','#ffdf98',3)
        },s,0,1)
      }
      // Tufted bedhead.
      local(563,351,()=>{
        p('M-229 110V17Q-225 -18 -168 -7Q-129 -54 0 -53Q129 -54 168 -7Q225 -18 229 17V110Z','#834861',ink,4);
        p('M-217 106V20Q-209 -8 -160 5 Q-104 -44 0 -41 Q104 -44 160 5Q209 -8 217 20V106Z',v(-40,85,'#b97687','#845673'),'#e29988',3);
        for(let x=-144;x<145;x+=48){
          const y=x%96===0?5:37;
          e(x,y,7,7,'#613b5e55');
          e(x,y+1,4,4,'#e49382');e(x,y-1,4,4,'#7a3e5c')
        }
      });
      // Warm reading light.
      local(147,209,()=>{
        glow(0,38,235,230,'#f9aa668e');
        r(-36,-11,72,76,'#624366',18,ink,3);
        r(-6,-18,12,102,'#b18073',5,ink,3);knob(0,83,8);
        p('M-43 20L-164 231H175L43 20Z',v(20,237,'#ffdf8d87','#ffbb6800'));
        e(0,19,19,18,'#fff4b9');
        p('M-49 23L-28 -40H28L49 23Z',h(-49,49,'#de8060','#ffdd89','#e98d61'),ink,3);
        r(-49,18,98,6,pale,3);glow(0,33,73,68,'#ffc36b98')
      });
      // A wall clock at three.
      local(901,115,()=>{
        e(4,8,57,57,'#1a143a66');
        e(0,0,57,57,'#af5869',ink,4);e(0,0,51,51,'#7d435e');
        e(0,0,46,46,'#f6d5a2',ink,2.8);
        for(let i=0;i<12;i++)local(0,0,()=>r(-1.4,-41,2.8,i%3===0?8:4,ink,1),1,i*pi/6);
        l('M0 -30V0H23',ink,4.5);knob(0,0,5)
      });
      // Crescent and dangling stars on the wall.
      local(847,313,()=>{
        l('M0 0h113M16 0v61M66 0v37M102 0v91','#edc08c',2);
        star(16,63,2.5,'#e7af81');star(102,95,2.8,'#fee195');
        p('M71 33C39 33 34 87 72 87Q90 87 94 68Q64 81 63 54Q62 42 71 33Z','#ffdc94');
        glow(71,69,85,93,'#eea06545')
      })
    }
    g.save();
    g.beginPath();g.rect(0,-360,W,1080);g.clip();
    g.lineCap='round';g.lineJoin='round';
    wall();
    [kitchen,living,bedroom][room]();
    r(0,-100,W,680,h(0,W,'#21183767','#22193103','#22193103','#23173554'));
    for(let x of [0,W]){
      r(x-14,-70,28,638,'#272040');
      r(x-9,-60,18,620,'#523855');
      r(x-9,-60,4,620,'#926576');
      r(x-17,527,34,39,'#3a2849',3,ink,2.5);
      r(x-18,523,36,8,'#77475e',2,ink,2)
    }
    floor();
    // Repeat a small grain tile so the first paint stays inexpensive on phones.
    if(!grain){
      grain=document.createElement('canvas');grain.width=227;grain.height=223;
      const cg=grain.getContext('2d');
      for(let i=0;i<1070;i++){
        cg.fillStyle=i%2?'#fff8d90d':'#1c0e2e10';
        cg.fillRect(rand()*227,rand()*223,rand()*2.5+.5,rand()+.55)
      }
    }
    r(0,-360,W,1080,g.createPattern(grain,'repeat'));
    g.restore()
  };
})();
