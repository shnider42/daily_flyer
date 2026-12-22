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
        ['#1e2248','#4f5476','#8b8593','#6c6985','#393452'],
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
      } else if(room===1){
        glow(192,196,416,367,'#ffd1995c');
        r(0,292,W,262,'#392d4e5e');
        r(0,286,W,21,'#2c264e7d');
        r(0,285,W,14,v(285,299,'#f5d5ba','#99869a','#e1c2ab','#8f7b92'));
        r(609,-32,431,575,h(609,W,'#21204169','#56649515','#25214c75'));
      } else {
        for(let j=-4;j<13;j++)for(let i=0;i<18;i++){
          const x=i*64+(j%2)*32,y=15+j*47;
          star(x,y,1.11,'#e9bcac41');e(x+27,y+7,1,1,'#ffddb951')
        }
        const top=387;
        r(0,top,W,200,'#373363');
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
        // The red kilim, with stepped navy medallions and a cream hooked border.
        const navy='#272340',red='#b52d47',flax='#f1bf95';
        p('M166 574H868L992 666H43Z',navy,ink,5);
        p('M166 573H868L988 662H47Z',navy,flax,2);
        p('M174 586H860L942 648H91Z',red,flax,2);
        for(const y of [579,655]){
          const start=y===579?178:78;
          for(let x=start;x<1040-start;x+=28){
            p('M'+x+' '+y+'l8 -4h7l-3 3l5 2l-7 3Z',flax);
            e(x+22,y,2.5,1.7,'#f76059')
          }
        }
        for(let i=0;i<5;i++){
          local(214+152*i,616,()=>{
            p('M-84 0L-65 -9H-56V-14H-36V-20H-24L0 -29L24 -20H36V-14H56V-9H65L84 0L65 9H56V14H36V20H24L0 29L-24 20H-36V14H-56V9H-65Z',navy,'#ec9873',1.5);
            p('M-40 0L0 -19L40 0L0 19Z',flax,'#df464f',2);
            p('M-24 0L0 -12L24 0L0 12Z',red,navy,2);
            for(const k of [-1,1]){
              l('M'+(k*11)+' -4l'+(-k*22)+' 8',flax,2.5);
              star(k*52,0,1.2,flax)
            }
          })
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
    function living(){
      // Two matted pictures on the warm side of the room.
      local(232,155,()=>catPicture(0,0),.69);
      local(87,139,()=>{
        r(-50,-42,110,102,'#26204166');
        r(-55,-48,110,102,'#d7b99f',0,ink,2);
        r(-45,-37,90,72,v(-37,35,'#343966','#f29d74'),0,'#847688',2);
        e(-16,-9,18,18,'#ffd78e');
        p('M-45 10L-16 1L-5 7L17 -7L45 9V35H-45Z','#5b4970');
        p('M-45 25L-7 10L19 21L45 12V35H-45Z','#323052');
        p('M-45 -36H-21L-45 -6Z M45 -6V6L19 34H6Z','#fcf4ef45')
      },.94,.025);
      // The crown of the first window is a landing exactly 226 units wide.
      for(const x of [654,934])local(x,104,()=>{
        glow(113,169,260,315,'#a1cdff83');
        r(6,11,214,281,'#1a153a66',4);
        r(13,10,200,272,h(13,213,'#c8c4da','#9798be','#dfdcee'),2,ink,3);
        r(23,22,180,258,'#555b8c',0,'#75769f',3);
        g.save();g.translate(28,28);g.beginPath();g.rect(0,0,170,243);g.clip();
        skyline(170,243,59,88,25);
        r(0,145,170,10,'#686d98');r(0,145,170,3,'#bec4de');
        for(let j=0;j<(x===654?5:13);j++){
          const y=j*10;
          r(0,y,170,10,v(y,y+10,'#e3e0e3','#abb4d5','#878fbd'),1,'#7578a0',1)
        }
        l('M18 0V121','#e6cfb6',1.5);knob(18,123,3.5);
        g.restore();
        r(8,7,210,15,v(7,22,'#817ea4','#e2d8d7','#aca8c0'),2,ink,1.5);
        r(0,0,226,10,'#e4c6b6',3,ink,3);
        r(2,0,222,3,pale,1);
        r(5,264,216,13,'#c5c1d1',3,ink,2);
        r(5,264,216,4,'#e4dcd6',2)
      });
      // A chocolate sectional. The top seam is the actual playable surface.
      const seam='#382034',thread='#d59979';
      e(509,561,473,14,'#17102787');
      for(const x of [90,550,695,903])r(x,528,25,38,seam,4,ink,3);
      r(78,331,874,209,v(331,541,'#925951','#563548','#3f273b'),26,ink,4);
      for(let i=0;i<5;i++)local(175+i*169,379,()=>{
        r(-86,-67,173,136,v(-67,67,'#9b6758','#784647','#523043'),23,seam,3);
        l('M-81 12V-40Q-81 -63 -62 -62H54Q79 -62 80 -45',thread,2);
        l('M-78 -42L-58 -36 M-75 32L-64 24 M72 33L44 27 M76 -47L58 -35','#4e283555',3)
      },1,.028*Math.sin(i));
      // A folded camp blanket over the inside corner.
      local(556,298,()=>{
        p('M-78 20Q-62 -13 8 -10Q43 -19 63 4L70 82Q39 79 7 95L-58 76Q-58 21 -78 20Z',v(-10,95,'#65867b','#244559'),seam,3);
        for(let i=0;i<3;i++)local(-42+34*i,-1,()=>{
          p('M0 0L25 21L0 39L26 57L4 77L14 44L-11 33L15 20Z',['#ca9767','#a6444d','#5479ad'][i],'#ddb18a',1.6)
        });
        l('M-67 15Q-53 25 -53 60 M41 -3L48 50','#ecdca94d',4)
      },1,-.15);
      // Red, ivory and dark fleece, bunched over the right backrest.
      local(790,317,()=>{
        p('M-146 0Q-87 -22 -24 -4Q40 -15 95 0L128 -5L110 50Q28 35 -19 53L-116 41Z','#bf314e',seam,3);
        p('M-129 5Q-82 -4 -40 6T67 6L62 41Q36 35 -5 43L-102 34Z','#f1d3bf',seam,2);
        for(let i=0;i<6;i++)l('M'+(-96+i*26)+' 15l12 15 8 -16',i%2?ink:'#ab2644',5);
        l('M-101 35L-82 43 M-57 2L-37 41 M64 0L58 38 M95 3L85 33','#571c3d66',5)
      },1,.067);
      function pillow(x,y,angle,color,pattern,scale=1){
        local(x,y,()=>{
          const path='M-56 -43Q0 -34 56 -43Q49 0 56 42Q0 35 -56 42Q-49 0 -56 -43Z';
          local(4,5,()=>p(path,'#21122660'));
          p(path,color,seam,3);
          g.save();g.clip(new Path2D(path));
          if(pattern)pattern();
          r(-58,-44,116,88,v(-44,44,'#ffdfab3e','#fcceb000','#32183255'));
          g.restore();
          l('M-49 -34L-32 -22 M-49 36L-38 27 M49 34L34 28 M49 -36L33 -19','#3b20334d',3);
          l('M-46 -38Q-6 -30 40 -37','#ffedc755',2)
        },scale,angle)
      }
      pillow(193,381,-.12,'#e4c9a5',()=>{
        for(let k=0;k<3;k++)local(0,0,()=>{
          p('M-48 0L-28 -31H28L48 0L28 31H-28Z',k%2?'#d4ab89':ink,ink,3)
        },1-k*.27);
        p('M-16 0L0 -11L16 0L0 11Z','#ebb487');
        for(const i of [-1,1])for(const j of [-1,1])local(40*i,27*j,()=>{
          l('M-6 3V-6H5V5H1V0',ink,2.8)
        },i,0,j)
      });
      pillow(336,391,.058,'#c3424a',()=>{
        for(let y=-36;y<40;y+=13)l('M-58 '+y+'q29 -4 58 0t58 0','#f3d0a5',6.5);
        r(-56,-44,55,47,'#273153');
        for(let j=0;j<4;j++)for(let i=0;i<5;i++)star(-47+i*10+(j%2)*3,-32+j*9,.69,'#f4dbaf')
      },.89);
      pillow(448,390,-.21,'#ae7961',null,.8);
      pillow(598,391,.19,'#b4866c',null,.86);
      pillow(845,391,-.22,'#a27060',null,.91);
      // Cable draped between the middle cushions.
      l('M480 437Q480 402 514 397Q541 390 524 415Q516 425 507 410Q488 390 492 436','#e6c6be',2.5);
      r(503,395,19,13,'#f0dcca',3,seam,1.5);
      for(const x of [48,919]){
        r(x,404,69,142,v(404,546,'#956452','#5d3844'),22,seam,4);
        r(x-3,397,75,52,v(397,449,'#b17b65','#67404b'),17,seam,3);
        r(x,402,68,40,'#7d4e4b',15,thread,1.5)
      }
      for(let i=0;i<3;i++)local(80+175*i,438,()=>{
        r(0,0,175,51,v(0,50,'#c08b72','#88554e','#583445'),15,seam,3);
        l('M4 23Q4 5 16 5H155Q169 5 170 16','#ffc198',2.5);
        l('M6 36Q6 45 25 45H157','#b17262',1.5)
      });
      p('M606 471L616 542Q618 560 634 560H926Q945 560 945 541V470Z',v(471,560,'#83504a','#47293d'),ink,4);
      p('M604 452Q606 438 624 438H921Q942 438 944 453L958 497Q962 522 939 523H604Q580 522 585 497Z',v(438,523,'#c28e76','#a06a5b','#72454c','#603748'),seam,3);
      l('M589 502Q589 514 604 514H934Q953 514 952 502 M607 454Q609 443 625 443H921Q936 443 940 454','#ffc198',2.5);
      l('M589 492Q594 487 612 487H939Q952 487 956 494','#623341',2);
      l('M622 449L608 473 M926 479L919 459','#64334a66',3)
    }
    function bedroom(){
      // A moonlit clapboard house through the bedroom's half-drawn blinds.
      glow(395,268,443,420,'#adcdff89');
      local(221,-12,()=>{
        r(-28,-6,380,371,'#14112c78',7);
        r(-28,-11,369,369,h(-28,341,'#c2bfd4','#8384a8','#b1adc6','#efdcda'),4,ink,4);
        r(-16,-7,345,351,'#62648a',3,ink,3);
        g.save();g.beginPath();g.rect(0,0,313,335);g.clip();
        skyline(313,335,63,151,33);
        r(139,146,193,201,v(146,335,'#b7c2e1','#6975ab'));
        for(let y=146;y<335;y+=9)r(139,y,193,2,'#434f855e');
        p('M128 139L213 115L328 135V147L212 129L128 152Z','#bebedf','#424777',3);
        p('M138 152L213 131V340H138Z','#cdd8ff56');
        for(let y of [161,251])for(let x of [158,232,278]){
          r(x-4,y-4,34,60,'#dddfee',0,'#6e7093',2);
          r(x,y,26,52,x===232&&y===161?'#ffe0a0':'#424b83');
          r(x,y+23,26,3,'#999bbb');r(x+12,y,2,52,'#9098bd')
        }
        // Forking branches with a few autumn leaves still catching the light.
        for(const [x,y,scale,angle] of [[90,338,1,-.2],[248,360,1.15,.12],[2,311,.86,.28]]){
          local(x,y,()=>{
            p('M-11 5L-1 -68L-49 -151L3 -80L8 -146L-26 -216L13 -154L48 -228L14 -134L10 -60L65 -165L8 -43L6 5Z','#363054');
            l('M-28 -120L-27 -178M22 -157L21 -193M44 -119L73 -139','#393054',2.4);
            for(const [u,z] of [[-35,-157],[62,-152],[-7,-196],[39,-208],[5,-89]]){
              for(let k=0;k<40;k++){
                const a=rand()*2*pi,d=rand()*36;
                e(u+Math.cos(a)*d,z+Math.sin(a)*d,2+rand()*5,2+rand()*2,
                  pick(['#d1888de0','#b67388','#694573','#804975','#9f5c76','#62436a']),null,0,a)
              }
            }
          },scale,angle)
        }
        r(0,0,313,335,v(0,335,'#e2ebff22','#a1cafa22','#5b66bb66'));
        p('M-8 172L160 0H202L0 217Z M0 227L222 0H235L0 244Z','#f8fff314');
        r(0,98,313,19,'#45486d');r(0,94,313,12,'#adaec8');r(0,95,313,3,'#efecdc');
        for(let j=0;j<8;j++)r(0,j*11,313,11,v(j*11,j*11+11,'#ffeace','#b3b5ce','#8685a6'),1);
        for(let x of [38,263])l('M'+x+' 0V89','#625b7659',2);
        l('M290 0V162','#d7cace',1.5);knob(290,165,3);
        g.restore();
        r(-38,333,390,16,'#8a84a6',3,ink,3);r(-39,332,392,5,'#e6d7d1',2);
        p('M0 340L-99 610H476L309 340Z',v(340,610,'#bfcfff36','#bbcaff00'))
      });
      // Soft pillows, set behind the cat so the raised tail reads against the window.
      for(const [x,y,angle] of [[669,367,.09],[456,383,-.06]]){
        local(x,y,()=>{
          p('M-119 39Q-133 6 -102 -23Q-42 -38 35 -24Q87 -29 111 -16Q127 5 118 37Z',v(-33,39,'#c69bb1','#9c738f','#5d4869'),ink,3);
          l('M-114 12Q-99 -19 -78 -21Q-59 -27 18 -20M107 24Q86 12 90 0','#e7b2b978',3)
        },1,angle)
      }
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
