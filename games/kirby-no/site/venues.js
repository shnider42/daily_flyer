// The greenhouse, record shop and aquarium. Paint each bay once, behind the playfield.
(() => {
  'use strict';
  window.paintVenue = (ctx, level, room) => {
    const {sin, cos, PI}=Math, tau=PI*2;
    let seed=127871+level*361+room*91;
    const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const pick=arr=>arr[Math.floor(roll()*arr.length)];
    const ink='#181935', cream='#ffeabd';
    function gradient(g,colors){
      colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
      return g
    }
    const v=(top,bottom,...c)=>gradient(ctx.createLinearGradient(0,top,0,bottom),c);
    const h=(left,right,...c)=>gradient(ctx.createLinearGradient(left,0,right,0),c);
    function draw(obj,fill,stroke,w){
      if(fill){ctx.fillStyle=fill;ctx.fill(obj)}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w||2;ctx.stroke(obj)}
    }
    const path=(d,c,k,w)=>draw(new Path2D(d),c,k,w);
    const line=(d,k,w)=>path(d,null,k,w);
    function box(x,y,w,h,c,r=0,k,sw){
      if(!r&&!k){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);return}
      let p=new Path2D();p.roundRect(x,y,w,h,r);draw(p,c,k,sw)
    }
    function oval(x,y,w,h,c,k,sw,a=0){
      let p=new Path2D();p.ellipse(x,y,w,h,a,0,tau);draw(p,c,k,sw)
    }
    function at(x,y,scale,fn,angle=0,stretch=scale){
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,stretch);fn();ctx.restore()
    }
    function glow(x,y,w,h,c){
      at(x,y,w,()=>box(-1,-1,2,2,gradient(ctx.createRadialGradient(0,0,0,0,0,1),[c,c.slice(0,7)+'00'])),0,h)
    }
    function stars(y1,y2,n,c){
      for(let i=0;i<n;i++){
        let x=roll()*1040,y=y1+roll()*(y2-y1),r=.45+roll()*1.3;
        oval(x,y,r,r,c);
        if(i%11===0){
          at(x,y,r,()=>path('M0 -5Q0 0 -3 0Q0 0 0 5Q0 0 3 0Q0 0 0 -5',c));
          glow(x,y,13,13,'#bcf0ff4f')
        }
      }
    }
    function foot(c,trim,glint){
      box(0,522,1040,48,ink);box(0,525,1040,22,trim);box(0,526,1040,4,glint);
      box(0,550,1040,16,trim);
      box(0,570,1040,290,v(570,772,c,trim,'#19172f'));
      for(let i=0;i<8;i++){
        const y=570+20*i+i*i*2;
        box(0,y,1040,1.6,'#d3e8ff59');box(0,y+2,1040,2,'#130f2a67');
        for(let j=-1;j<8;j++){
          const x=j*155+i%2*77;
          box(x,y+3,153,16+4*i,pick(['#25214a18','#0c162318','#c2daf511']));
          for(let k=0;k<5;k++)box(x+roll()*75,y+4+roll()*(14+i*4),roll()*72,1+roll(),'#daeaff14',1)
        }
      }
      box(0,584,1040,276,v(584,788,'#18142b00','#141433b8','#14142d'))
    }
    function moon(x,y,s){
      glow(x,y,4*s,4*s,'#8edff2a8');
      oval(x,y,s*1.25,s*1.25,'#e8f8ff11');oval(x,y,s*1.1,s*1.1,'#ddffff22');
      oval(x,y,s,s,v(y-s,y+s,'#fff2b9','#dfddd8'));
      for(let [u,z,r] of [[.25,-.49,.15],[.53,-.27,.08],[-.54,.2,.21],[-.32,.44,.13],[.56,.4,.15]]){
        oval(x+s*u,y+s*z,s*r,s*r,'#c2abba67')
      }
    }

    // Botanical conservatory
    function petal(x,y,s,a,c){
      at(x,y,s,()=>{
        path('M0 2C-13 -17 -14 -35 0 -36C15 -33 13 -15 0 2Z',v(-32,0,c,'#b9518b'),'#603958',1);
        line('M0 -7Q-1 -14 1 -26','#ffd1916a',2)
      },a)
    }
    function flower(x,y,s,c){
      for(let i=0;i<5;i++)petal(x,y,s,i*tau/5+.24,c);
      oval(x,y,6*s,6*s,'#ffc578','#8c515a',s*2)
    }
    function moth(x,y,s,a,c){
      at(x,y,s,()=>{
        for(let d of [-1,1])at(0,0,d,()=>{
          path('M2 0Q12 -42 44 -37Q47 -19 26 -3Q42 31 20 30Q5 20 2 0Z',c,ink,4);
          line('M2 3L25 -3M6 1Q21 -24 40 -33M5 5Q21 9 24 26M3 -4Q6 -18 14 -19',ink,2.5);
          oval(20,11,4,4,ink);oval(35,-28,3,3,cream)
        },0,1);
        oval(0,1,4.8,16,ink)
      },a)
    }
    function leaf(x,y,s,a,bright){
      at(x,y,s,()=>{
        const dark=bright?'#145253':'#103643',light=bright?'#5caa84':'#307767';
        path('M0 0C-25 -18 -23 -49 5 -77C30 -41 26 -19 0 0Z',v(-74,3,light,dark),'#153746',1.6);
        path('M0 0Q-24 -24 5 -77Q8 -33 0 0','#89d2a72a');
        line('M0 0 Q8 -29 5 -69M4 -25L-9 -41M5 -39L14 -52',bright?'#a3dea579':'#6db28f85',1.7)
      },a)
    }
    function vine(x,y,length,s,bloom){
      at(x,y,s,()=>{
        let d='M0 0';
        for(let i=0;i<length;i++)d+=' L'+(sin(i*.72)*14)+' '+(i*21);
        line(d,'#143747',5);line(d,'#57a08b',2);
        for(let i=0;i<length;i++){
          const u=sin(i*.72)*14,z=i*21;
          leaf(u,z,(.48+roll()*.23)*(1-i/length*.55),(i%2?2.33:-2.33)+roll()*.26,i%3!==0);
          if(bloom&&i%5===2)flower(u-7,z+9,.46,pick(['#e198be','#ffd5a0','#efa994']))
        }
      })
    }
    function palm(x,y,s){
      at(x,y,s,()=>{
        line('M-42 297Q43 155 0 0','#142339',33);
        line('M-42 297Q43 155 0 0','#704964',25);
        line('M-50 297Q33 155 -8 0','#bd886f',5);
        for(let i=0;i<12;i++)line('M'+(sin(i/4)*29-i*3-6)+' '+(i*20+22)+'l15 4','#462e4d',5);
        for(let a of [-1.36,1.33,-.94,1,-.4,.52,.1]){
          at(0,0,1,()=>{
            for(let i=1;i<=13;i++){
              const u=i*14,t=u*u*.0026;
              for(let d of [-1,1])leaf(t,-u,.44+.5*sin(i/15*PI),d*.83+.25,i%3!==0)
            }
            line('M0 0Q0 -90 98 -196','#1e4f4d',7);line('M0 0Q0 -90 98 -196','#84b985',2)
          },a)
        }
      })
    }
    function greenhouse(){
      box(0,-1730,1040,2300,v(-1680,530,'#15204c','#454398','#254881','#467a98','#86a599','#355876'));
      stars(-1700,348,340,'#cff4e7b8');
      if(room===0)moon(376,157,59);
      if(room===1)moon(682,-1264,97);
      if(room===2)moon(629,-593,65);
      for(let i=0;i<24;i++){
        at(roll()*1040,-1620+roll()*2030,.62+roll()*.96,()=>{
          path('M-100 0Q-84 -8 -43 -7Q-12 -33 11 -26Q43 -48 61 -9Q128 -13 131 0Z','#b4f4ff20');
          box(-57,5,124,3,'#b4f4ff22',2)
        })
      }
      // Distant tree canopy, behind the iron and glass.
      for(let i=0;i<2;i++)for(let x=-5;x<1090;x+=37){
        const y=270+104*i+sin(x*.019)*49+roll()*87, color=i?'#224b68':'#496d83';
        oval(x,y,76,51,color);box(x-42,y,97,540-y,color);
      }
      for(let x=0;x<=1040;x+=260){
        box(x-4,-1730,9,2260,'#1b3656');box(x,-1730,2,2260,'#77afaf')
      }
      for(let y=-1675;y<510;y+=292){
        box(0,y,1040,8,'#284862');box(0,y+7,1040,2,'#bbc998');
        for(let x=0;x<1040;x+=260){
          at(x+6,y+10,1,()=>path('M0 71L48 0H71L0 105Z M0 115L79 0H87L0 127Z','#d8f8ff14'))
        }
      }
      for(let y of [-1720,-1136,-552,32]){
        at(0,y,1,()=>{
          const d='M0 504V360C0 -51 1040 -51 1040 360V504';
          line(d,'#142943',23);line(d,'#326067',16);line(d,'#a9ac84',3);
          line('M0 271Q80 38 329 58M1040 271Q960 38 711 58M520 51V173','#183950',7);
          box(0,0,1040,27,'#182743');box(0,2,1040,14,'#336067');box(0,13,1040,3,'#bc9a68');
          // Railing with little gold quatrefoils at the junctions.
          for(let x of [0,1040]){
            box(x-35,-36,70,644,'#172944',8);box(x-28,-33,56,632,'#366565',5);
            box(x-22,-20,44,598,'#274454',6);box(x-15,-1,30,545,'#38636d');
            for(let k of [-30,10,350,533])box(x-45,k,90,16,'#887164',3,ink,4)
          }
          oval(520,194,36,36,'#244a5a','#21344e',5);
          for(let i=0;i<4;i++){
            const a=i*PI/2;
            oval(520+sin(a)*13,194+cos(a)*13,7,13,'#549d90','#ddbc80',1.8,a)
          }
          glow(520,194,97,102,'#ffda774e');oval(520,194,6,6,cream);
          for(let i=0;i<8;i++)vine(31+124*i+roll()*77,19,3+Math.floor(roll()*8),.83+roll()*.36,room===2)
        })
      }
      if(room===1){palm(208,314,.9);palm(933,284,1.18)}
      // Garden canopy and butterflies mark the break between the two galleries.
      for(let i=0;i<3;i++){
        const y=-131-i*584;
        for(let side of [-1,1]){
          const x=520+505*side;
          at(x,y,-side,()=>{
            const d='M-24 177Q48 0 186 -26Q274 -36 324 -94';
            line(d,'#29334d',18);line(d,'#7c5c63',11);line(d,'#ad8870',2);
            for(let j=0;j<11;j++){
              const x=20+j*25,y=110*Math.exp(-j*.38)-j*5-8;
              leaf(x,y,1.06+roll()*.58,j%2?.5:-.68,!!(j%3));
              if(j%4===2)vine(x,y,3+Math.floor(roll()*4),.68,room===2)
            }
          },0,1)
        }
        for(let k=0;k<4;k++)moth(267+k*146+roll()*53,y-147+sin(k*2.5+i+room)*58,.24+roll()*.29,roll()*1.89-.9,pick(['#f0a174','#f2c488','#e299b6']))
      }
      for(let i=0;i<7;i++){
        const x=i===2?86:i%2?887:149,y=459-i*292;
        // Baskets hung on brass wires.
        at(x,y,.83+roll()*.43,()=>{
          line('M-64 -36L0 -435L64 -36','#263145',4);line('M-63 -36L0 -435L63 -36','#cbac77',1.3);
          path('M-71 -48H71Q62 8 0 7Q-63 10 -71 -48Z',h(-71,71,'#854563','#df9367','#ae5d58','#603d52'),ink,4);
          box(-79,-52,158,14,'#dc996d',5,ink,3);
          vine(-33,-52,6,.92,false);
          for(let j=-4;j<5;j++)leaf(j*12,-48,.6+roll()*.69,j*.38,true);
          if(room!==1)for(let i=-1;i<=2;i++)flower(i*24-4,-65+sin(i*7)*19,.64,['#ffb783','#db9fbe','#ee9bd3'][room])
        })
      }
      for(let x=-2;x<1090;x+=39){
        leaf(x,536, .86+roll()*1.59,roll()*2.32-1.16,roll()>.5);
        leaf(x+15,534,.69+roll()*.82,roll()*2-1,false);
        if(room===2&&roll()>.52)flower(x,450+roll()*56,.56+roll()*.56,pick(['#ffd291','#ee9394','#ef9ac5']))
      }
      for(let i=0;i<38;i++){
        let x=30+roll()*980,y=-1510+roll()*2013;
        glow(x,y,37,37,'#f2d46683');oval(x,y,2.2,2.2,'#f8ec9c')
      }
      box(0,-1730,1040,2260,'#0c1f3b29');
      foot('#9b907d','#355164','#c2c396')
    }

    // Record store
    function disc(x,y,s,c){
      at(x,y,s,()=>{
        oval(3,7,50,50,'#130b2a83');oval(0,0,50,50,h(-43,43,'#322143','#110f27','#282249'),ink,2);
        for(let i=21;i<50;i+=4)oval(0,0,i,i,null,'#7d64a759',.9);
        path('M0 0L-46 -16Q-43 -25 -32 -36Z M0 0L38 30Q30 41 15 46Z','#aaa7d33b');
        oval(0,0,17,17,c,'#ffe5c17d',1);
        oval(0,0,11,11,null,'#3b285b60',1);
        oval(0,0,4,4,ink)
      },.24)
    }
    function cityWindow(x,y,s){
      at(x,y,s,()=>{
        glow(0,5,365,302,'#704fdb79');
        const d='M-211 174V-64C-211 -227 211 -227 211 -64V174Z';
        path(d,v(-192,172,'#21235b','#694694','#ea83ab','#673576'),ink,26);
        line(d,'#894f74',16);line(d,'#ffae816e',3);
        ctx.save();ctx.clip(new Path2D(d));
        for(let i=0;i<65;i++)oval(roll()*403-201,roll()*172-166,1.1,1.1,'#f9d5f49c');
        for(let t=0;t<2;t++)for(let x=-217;x<211;x+=43){
          const y=-33+t*95+roll()*92,base=t?'#262047':'#4a4080';
          box(x,y,47,205,base);box(x+9,y-9,25,17,base);
          box(x+16,y-35,2,34,base);oval(x+17,y-35,2,2,'#ff967e');
          for(let j=0;j<5;j++)for(let k=0;k<4;k++)box(x+4+k*10,y+7+j*15,6,8,pick([base,base,'#f4b490','#b98bb7','#918fc4']))
        }
        path('M-212 50L-93 -210H-40L-212 167ZM-194 170L-15 -212H5L-184 176Z','#b6ecff19');
        for(let x of [-106,106]){box(x-6,-184,12,359,ink);box(x-4,-184,3,359,'#874f7e')}
        box(-218,-52,433,10,ink);box(-218,-51,433,2,'#b07982');
        ctx.restore();
        box(-237,183,474,18,'#7d4b6a',5,ink,4);box(-235,186,470,4,'#e09686');
        path('M-205 204L-356 518H331L201 204Z',v(197,514,'#e994be22','#ff998800'))
      })
    }
    function neon(d,c){
      for(let [a,w] of [['11',39],['28',22],['55',13],['ff',7]])line(d,c+a,w);
      line(d,'#fff0e6',2.1)
    }
    function guitar(x,y,s,a,c){
      at(x,y,s,()=>{
        line('M-3 -182V100','#170e2c92',29);
        box(-12,-174,24,194,'#824361',3,ink,3);box(-7,-173,14,184,'#452a4e');
        for(let i=0;i<17;i++)box(-9,-158+i*9,18,1.7,'#bb8984');
        path('M-13 -163L-18 -211Q-12 -226 14 -219L13 -161Z',c,ink,3);
        for(let k=-1;k<=1;k++)box(-23,-192+13*k,44,5,'#dfad7b',3);
        path('M0 -18C27 -12 55 -44 43 -13C30 20 94 100 11 101C-64 104 -72 59 -49 30Q-27 10 -59 -45Q-31 -37 -24 -24Q-20 -14 0 -18Z',c,ink,4);
        path('M-13 -13L16 -10C15 17 37 32 30 51Q24 73 -14 66Z','#efc999',ink,2);
        box(-20,20,39,12,'#272345',2);box(-19,49,38,12,'#44263a',2);
        for(let k=-6;k<=6;k+=4)line('M'+k+' 53V-179','#fff2c79a',1.5);
        oval(-34,61,6,6,'#ebae6f',ink,1.6);
        line('M-40 75Q-31 93 -12 93','#fff9cb81',3)
      },a)
    }
    function cassette(x,y){
      at(x,y,1,()=>{
        box(-150,-85,300,170,'#392044',17,'#dc4e83',8);
        neon('M-83 84L-61 46H61L83 84M-118 83H118M-117 -57H116','#ff7898');
        for(let x of [-60,60]){
          oval(x,-5,29,29,null,'#4fa1d4',12);
          oval(x,-5,29,29,null,'#9ee7fa',4);
          for(let i=0;i<6;i++)oval(x+sin(i*PI/3)*21,-5+cos(i*PI/3)*21,3.7,3.7,'#8ddbff')
        }
        box(-22,-12,44,14,'#6dacce',6);
        for(let x of [-132,132])for(let y of [-66,66])oval(x,y,4,4,'#e4a673')
      },-.086)
    }
    function album(x,y,s,i){
      at(x,y,s,()=>{
        const colors=['#e09773','#7659a7','#548593','#d97091'];
        box(-62,-63,135,137,'#1b15388c',2);
        box(-66,-66,132,132,colors[i%4],1,'#372042',4);
        const c=i%2?'#efbe98':'#4a315f';
        box(-55,-55,110,5,c);
        for(let k=0;k<3;k++)box(-55,-45+k*5,20+roll()*35,2,c);
        if(i%3===0){
          oval(12,1,34,34,'#f9bc84');for(let j=0;j<4;j++)box(-25,j*9,75,3+j,'#745178');
          path('M-54 17L-22 -2L5 25L32 11L55 32V45H-54Z','#4b345e')
        }else if(i%3===1){
          for(let j=0;j<9;j++)oval(sin(j*.45)*11,7,42-4*j,38-4*j,null,c,2.3)
        }else{
          path('M-49 36L-42 -26L-20 -9Q-2 -20 10 -13L38 -27L46 37Z','#2b224d');
          oval(-20,9,7,10,cream);oval(19,9,7,10,cream);
          line('M-18 6V11M21 6V11',ink,4)
        }
        box(-54,50,77,5,c);box(32,50,20,5,c)
      },roll()*.1-.05)
    }
    function shop(){
      box(0,-1730,1040,2300,v(-1730,548,'#232042','#713951','#463163','#8b485e','#45375e','#6b375a'));
      for(let i=0;i<52;i++){
        const y=i*44-1730;
        for(let x=-68*(i%2);x<1040;x+=136){
          box(x,y,133,41,pick(['#f4ab8421','#c472851a','#f8868126','#150c353a']),4);
          box(x+4,y+38,125,2,'#18102e42',1);
          if(roll()>.56)box(x+10,y+4,94*roll(),2,'#ffcaaa1f')
        }
      }
      for(let i=0;i<4;i++){
        const y=255-558*i;
        let left=(i+room)%2===0;
        let ax=left?256:780,bx=left?796:237;
        box(0,y-278,1040,14,'#241d3e');box(0,y-277,1040,4,'#b87874');
        for(let x of [14,1026])box(x-21,y-260,42,554,h(x-16,x+16,'#532c4f','#97505f','#492b50'),3,ink,3);
        if(room!==1||i%2===1)cityWindow(ax,y-11,1);
        else{
          for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)album(ax+j*135,y+k*135,.95,3*k+4+j+i)
        }
        if((room===2&&i%2===0)||(room===0&&i===1)){
          guitar(bx-74,y+45,1.13,-.24,'#d76c62');guitar(bx+94,y+57,1.04,.13,'#4f9f9f');
          glow(bx,y-60,193,240,'#fba27343')
        }else{
          glow(bx,y-57,243,219,['#ea5495a5','#6ebffd8a','#ff78748c'][room]);
          if((room===1&&i===1)||(room===0&&i===2)||(room===2&&i===3)){
            cassette(bx,y-55)
          }else if((room+i)%3===0){
            // Neon headphones on a cat.
            at(bx,y-35,1,()=>{
              neon('M-102 30V-7A102 102 0 0 1 102 -7V30M-102 19Q-126 19 -118 52Q-114 68 -99 68ZM102 19Q126 19 118 52Q114 68 99 68Z','#70d4ff');
              neon('M-74 9L-78 -57L-39 -31Q0 -42 39 -31L78 -57L74 9C91 111 -91 111 -74 9ZM-42 15Q-29 25 -22 15M42 15Q29 25 22 15M-6 33L0 38L6 33','#ff6796')
            })
          }else{
            disc(bx,y-61,2.18,['#ef885e','#f0a259','#97d7a9'][room]);
            at(bx,y-61,1,()=>{
              neon('M-105 15A106 106 0 1 1 61 87M-69 78Q-27 120 11 104','#ff749c');
              neon('M-10 4V-40L38 -49V-8M-10 4a15 11 0 1 1 0 -1M38 -8a15 11 0 1 1 0 -1','#64d9ec')
            })
          }
          for(let j=-1;j<=1;j++){
            const xx=bx+j*129;
            if((j+room+i)%3===0)disc(xx,y+139,1.09,'#ae6fac');
            else album(xx,y+139,.9,j+room+i+4)
          }
        }
        // Sagging festoon cable with alternating colored bulbs.
        at(0,y-260,1,()=>{
          line('M0 0Q520 130 1040 0',ink,4);
          for(let j=1;j<16;j++){
            const t=j/16,x=t*1040,Y=260*t*(1-t),c=['#ff9872','#ffd099','#86d9df'][j%3];
            glow(x,Y,42,42,c+'7a');box(x-4,Y-1,8,12,ink,3);
            oval(x,Y+14,5,7,c);oval(x-1,Y+13,2,4,cream)
          }
        })
      }
      // Rows of LP spines along the baseboard.
      for(let x=0;x<1040;x+=8){
        let y=477+roll()*12;
        box(x,y,7,539-y,pick(['#a56a79','#532851','#48416c','#cd7967','#467284','#cd926a']),1);
        box(x+1,y+5,5,3,'#ffdab396')
      }
      box(0,-1730,1040,2260,'#1b103834');
      foot('#a47183','#512e51','#cb806d')
    }

    // Moonlit aquarium
    function fishSchool(x,y,s,facing,n){
      at(x,y,s*facing,()=>{
        for(let i=0;i<n;i++){
          const x=roll()*376,y=(roll()-.5)*(.34*x+39)+29*sin(x/94);
          const c=pick(['#75c4cc','#72aeca','#31699b','#286290','#63baca']);
          at(x,y,.49+roll()*.99,()=>{
            path('M-22 0Q-6 -15 13 -3L24 -12L22 0L24 10L13 3Q-7 13 -22 0Z',c);
            line('M-10 -3Q-3 -6 8 -3','#baf8dd8a',1.6);
            oval(-12,0,1.8,1.8,'#28416a')
          },(roll()-.5)*.53)
        }
      },0,s)
    }
    function ray(x,y,s,a){
      at(x,y,s,()=>{
        line('M-8 12Q87 106 157 92T331 147','#173456',4);
        path('M-85 25Q-213 95 -231 13Q-151 40 -89 -34Q-130 -49 -127 -80Q-107 -61 -53 -69Q-35 -98 -39 -119Q-1 -103 -15 -59Q102 -49 142 -188Q161 -41 87 9Q37 28 17 57Q-51 23 -85 25Z',v(-111,72,'#497eb1','#275886','#1a395a'),'#17315e',4);
        path('M-225 23Q-174 38 -136 10Q-91 -20 -58 -14Q-74 18 -108 36Q-202 72 -225 23M141 -159Q128 -70 63 -28Q131 -47 141 -159','#83bfcc');
        line('M-200 23Q-145 36 -94 -22M-4 -53Q75 -55 103 -105','#7ed1d2',3);
        for(let x of [-82,-33]){
          oval(x,-48,9,9,'#a4dfd7');oval(x-2,-48,6,6,ink);oval(x-3,-51,2.3,2.3,'#ecf7bf')
        }
        for(let k=0;k<18;k++)oval(roll()*74-47,-32+roll()*48,2.5,2.2,'#88b7d593')
      },a)
    }
    function jelly(x,y,s,hue){
      at(x,y,s,()=>{
        glow(0,1,128,133,hue+'6e');
        for(let i=-3;i<=3;i++){
          let d='M'+i*13+' 0';
          for(let j=0;j<4;j++)d+='q'+(19*sin(i+1.9))+' 10 3 '+(14+roll()*19)+'t0 27';
          line(d,'#aa70c576',i%2?6:3);line(d,hue+'b7',i%2?3:1.4)
        }
        oval(0,4,61,15,'#8d8dd2',hue,1.5);
        path('M-63 6C-61 -86 52 -101 64 -1Q60 14 43 6Q34 20 15 7Q0 19 -17 6Q-36 21 -46 4Q-59 14 -63 6Z',v(-61,16,hue,'#c18dd9c7','#a975bc77'),hue,2);
        line('M-45 -28Q-31 -58 -3 -58M-29 4Q-28 -46 -5 -55M22 2Q25 -34 10 -52','#fde1ee91',3.2);
        for(let i=0;i<9;i++)oval(roll()*70-35,-12-roll()*25,2.2,2.2,'#fff6ddac')
      },-.3+roll()*.59)
    }
    function whale(x,y,s,a){
      at(x,y,s,()=>{
        path('M-285 7C-298 -81 -178 -95 -68 -83Q11 -133 66 -137Q22 -98 58 -63Q189 -30 245 -25Q287 -37 328 -130Q342 -53 306 -9Q335 18 339 58Q300 21 247 12Q182 12 112 38Q68 86 54 80L61 44Q-228 115 -285 7Z',v(-92,80,'#4988ac','#244977','#658d9c'),'#19355c',4);
        path('M-277 9C-195 103 139 16 230 3Q133 7 51 15Q-179 63 -277 9Z','#9bcbcb');
        path('M-132 1Q-72 2 -15 130Q-107 110 -132 1Z',v(17,127,'#244678','#478ba1'),'#214267',2);
        line('M-279 1Q-247 17 -207 8M-194 -19Q-180 -2 -191 15M-182 -19Q-172 0 -180 16M-171 -19Q-162 0 -169 15','#193a60',3);
        line('M-265 -48Q-218 -95 -89 -80M-14 -72Q84 -63 187 -29','#80c5cf',4);
        oval(-220,-7,10,10,'#badaab');oval(-220,-7,7,7,ink);oval(-222,-10,2.5,2.5,cream);
        for(let i=0;i<27;i++){
          const x=-234+i*17;const y=-54+Math.max(0,x+60)*.14;
          for(let k=0;k<(x<87?3:2);k++)oval(x+roll()*8,y+(k*15+roll()*6)*(x>80?.52:1),2.9,2.6,'#abdbd7b3')
        }
      },a)
    }
    function turtle(x,y,s,a){
      at(x,y,s,()=>{
        path('M72 17Q125 51 143 42Q116 16 97 9Q163 -24 145 -38Q112 -38 77 -17ZM-86 -8Q-100 -63 -51 -98Q-36 -79 -45 -47L-54 10Z','#489991','#173653',3);
        path('M-86 11Q-170 16 -161 -10Q-152 -40 -111 -26Q-68 -10 -72 -21Z','#5db2a3','#183e52',3);
        oval(-138,-10,8,8,'#e3dec6');oval(-139,-10,5,5,'#173653');oval(-141,-11,2,2,cream);
        line('M-156 1Q-139 5 -132 1','#1e425a',2.5);
        path('M-100 -4C-42 -76 43 -54 110 -2Q44 65 -83 29Z',v(-59,32,'#438793','#24576c'),'#80c1b4',4);
        line('M-68 26Q0 0 101 -2M-80 -3L-51 -29L-13 -29L5 -2L43 -13L52 -5M-13 -29L6 -41L43 -35L43 -13M-32 11L5 -2M-51 -29L-32 11L-6 33M43 0L52 24','#86b3a6',3);
        path('M-84 14Q-65 106 30 122Q23 75 -45 25Z',v(21,108,'#60aa9e','#378788'),'#133653',3);
        for(let k=1;k<=6;k++)oval(-68+13*k,32+12*k,4,5,'#277377')
      },a)
    }
    function kelp(x,y,s){
      at(x,y,s,()=>{
        for(let j=0;j<4;j++)at(0,0,.41+roll()*.86,()=>{
          path('M-10 0C-39 -39 23 -70 -1 -94Q-30 -121 13 -155C-4 -115 51 -102 17 -63Q-4 -40 10 0Z',v(-142,0,'#459898','#103754'),'#1d4666',2);
          line('M0 -12C-18 -53 28 -68 10 -94','#6ad2ae63',2)
        },roll()*1.4-.7)
      })
    }
    function aquarium(){
      box(0,-1730,1040,2300,v(-1730,540,'#41b7be','#256794','#233e80','#2d78a3','#356e95','#173055'));
      for(let y of [-1750,-1020,-334]){
        for(let i=0;i<15;i++){
          let x=roll()*1252-136,w=roll()*84+5;
          at(x,y,1,()=>path('M0 0l-293 956h'+(w+45)+'L'+w+' 0Z',v(0,911,'#81e3e623','#bdeedf00')))
        }
      }
      for(let i=0;i<5;i++){
        at(0,-1671+i*405,1,()=>{
          for(let k=0;k<4;k++)line('M0 '+roll()*24+'Q95 -19 173 0T343 0T516 0T692 0T870 0T1041 0','#98ebeb20',1.5+roll()*4)
        })
      }
      stars(-1640,498,340,'#c1f8f887');
      for(let i=0;i<7;i++){
        let x=45+roll()*350,y=352-304*i;
        fishSchool(i%2?x+480:x,y,.52+roll()*.52,i%2?-1:1,17+Math.floor(roll()*9))
      }
      for(let i=0;i<4;i++){
        const y=188-543*i;
        if(room===0&&i%2===0){
          ray(567,y,1.14,.25);ray(206,y+97,.52,.13)
        }else if(room===0){
          turtle(367,y-27,1.03,.37);turtle(771,y+95,.68,.11);
          turtle(590,y+102,.48,.26)
        }
        if(room===1)for(let j=0;j<5;j++){
          jelly(155+j*191,y+sin(j*2+i)*92,.46+roll()*.74,pick(['#df99d7','#84f2f1','#efbfa8']))
        }
        if(room===2&&i%2===0)whale(510,y,1.15,.1*sin(i+1));
        else if(room===2){
          at(1040,0,-1,()=>{
            whale(655,y-30,.84,-.12);whale(241,y+81,.5,-.3);
            fishSchool(664,y+84,.59,-1,15)
          },0,1)
        }
      }
      for(let i=0;i<25;i++){
        let x=roll()*1040,y=541-roll()*1860;
        for(let j=0;j<9;j++){
          let r=2+roll()*8;
          oval(x,y,r,r,'#ade5ff0d','#b4f6fa63',1.7);
          oval(x-r*.28,y-r*.52,r*.32,r*.18,'#b4f6fa8e',null,0,-.5);
          x+=roll()*21-10;y-=roll()*39+12
        }
      }
      for(let x=0;x<1060;x+=33){
        let y=461+sin(x*.015)*24+roll()*55;
        oval(x,y,53,61,pick(['#102d59','#173361','#164569']));
        if(roll()>.54)kelp(x,y,.5+roll()*.88)
      }
      // Rounded cast metal ribs of a walk-through tunnel.
      for(let i=0;i<4;i++){
        at(0,522-i*543,1,()=>{
          const d='M0 0V-135C0 -650 1040 -650 1040 -135V0';
          line(d,'#17305d',16);line(d,'#436b88',10);line(d,'#6eacb9',2);
          for(let x of [0,1040]){
            box(x-34,-550,68,570,ink);
            box(x-24,-552,48,560,'#324f71');
            box(x-18,-533,36,511,'#173854',7,ink,3);
            box(x-7,-453,14,321,'#74c9cc',5,ink,3);
            for(let k=0;k<4;k++){
              let y=-40-k*153;
              box(x-41,y,82,25,'#385c78',5,ink,3);
              for(let off of [-23,23])oval(x+off,y+12,4,4,'#9aa9b8',ink,1.5)
            }
          }
          path('M53 -54L200 -371L218 -381L54 -32Z M70 -26L247 -395L273 -407L81 -24Z','#bdedff0d')
        })
      }
      box(0,-1730,1040,2260,'#06214b26');
      foot('#6389ac','#264268','#54afc4');
      for(let x=65;x<1040;x+=130){
        box(x-23,550,46,12,'#8cffff',6,ink,3);
        glow(x,550,68,59,'#46deff6f');glow(x,572,76,23,'#6be3fa5e')
      }
    }
    ctx.save();
    ctx.lineCap=ctx.lineJoin='round';
    if(level===2)greenhouse();
    if(level===3)shop();
    if(level===4)aquarium();
    ctx.restore()
  };
})();
