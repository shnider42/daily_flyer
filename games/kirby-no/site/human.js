// Tom and Krista share an articulated skeleton. The picker draws the same heads and clothes.
(() => {
  'use strict';
  const ink = '#201934', light = '#ffe3af';
  const tom = { skin:'#ffb483', shade:'#d97868', hair:'#38243b', trim:'#acf2d8',
    cloth:'#407db1', dark:'#305889', shadow:'#24466f', crease:'#41638c', cuff:'#6087a5',
    piping:'#94dfd8', lapel:'#4b97be', pocket:'#33648e', sleeve:'#69b9ce', fold:'#48749d' };
  const krista = { skin:'#ffc197', shade:'#dd8068', hair:'#10101f', trim:'#ffe394',
    cloth:'#c54c77', dark:'#8c3668', shadow:'#672855', crease:'#94406b', cuff:'#ec946f',
    piping:'#ffaf88', lapel:'#e96b80', pocket:'#a43561', sleeve:'#ff928e', fold:'#c55776' };
  const {sin, cos, max, PI} = Math;
  const paths = new Map();
  const ease = v => v*v*(3-2*v);

  window.humanPortrait = (ctx,name,time=0) => drawHuman(ctx,{state:'portrait',name,time});
  function drawHuman(c, pose) {
    const {state, phase=0, time=0, progress=0, name='Tom', lookUp=false} = pose;
    const isKrista = name==='Krista', portrait = state==='portrait';
    const palette = isKrista ? krista : tom;
    const {skin,shade,hair,trim,cloth,dark} = palette;
    const sleep = state==='sleep', rising = state==='rise', inBed = sleep || rising;
    const caught = state==='caught', tired = state==='return', checking = state==='search', doubt = state==='doubt';
    const jolt=pose.stun>0 ? sin(PI*ease(pose.stun/(inBed?.2:.72))) : 0;
    const kick=pose.reaction==='ankle'?jolt:0, bonk=pose.reaction==='pounce'?jolt:0;
    const holding=!!pose.scene;
    const smiling=holding&&!['spray','fall'].includes(state);
    const cozy=state==='snuggle'||state==='escape'||(state==='settle'&&progress>.65);
    const walking = (state==='walk' || state==='carry' || tired)&&!pose.stun;
    const rise = rising ? ease(Math.min(1,max(0,progress))) : 0;
    const pull=pose.reaction==='blanket'&&rising?Math.min(1,(.2-(pose.stun||0))*6)*(1-rise):0;
    const breath = sin(time*2.4), sway = sin(time*3.7);
    const upward = lookUp && !inBed && !portrait;
    const blink = cozy || time%3.8<.105 && !caught && !rising && !portrait;
    const asleep = sleep || (rising && rise<.14);

    function group(x, y, r, fn) {
      c.save(); c.translate(x,y); if (r) c.rotate(r); fn(); c.restore();
    }
    function draw(path, fill, stroke=ink, width=2.5) {
      if (fill) { c.fillStyle=fill; c.fill(path); }
      if (stroke) { c.lineWidth=width; c.strokeStyle=stroke; c.stroke(path); }
    }
    function p(d, ...style) {
      if (!paths.has(d)) paths.set(d,new Path2D(d));
      draw(paths.get(d), ...style);
    }
    function oval(x,y,rx,ry,fill,stroke=null,width=2,r=0) {
      const d = new Path2D();
      d.ellipse(x,y,rx,ry,r,0,PI*2);
      draw(d,fill,stroke,width);
    }
    function line(x,y,u,v,color,w) {
      c.lineWidth=w; c.strokeStyle=color;
      c.beginPath(); c.moveTo(x,y); c.lineTo(u,v); c.stroke();
    }
    function leg(far, hip, crouch=0) {
      const step = (far?-1:1)*(tired ? .72 : 1), stride = sin(phase)*step;
      const x = walking ? stride*27 : (far?9:-10)+(far?0:35*kick);
      const lift = walking ? max(0,cos(phase)*step) : 0;
      const y = -12-15*lift-(far?0:32*kick);
      const fx = walking ? (far?4:-4) : (far?8:-9);
      const kneeX = (x+fx)/2+3+12*lift+22*bonk+crouch*.82;
      const kneeY = (hip+y)/2+stride*3;
      // A loose trouser leg with a front crease and a piped cuff.
      const leg = new Path2D();
      leg.moveTo(fx,hip); leg.lineTo(kneeX,kneeY); leg.lineTo(x,y-1);
      draw(leg,null,ink,25); draw(leg,null,far?palette.shadow:dark,20);
      line(fx-5,hip,kneeX-5,kneeY,far?palette.crease:cloth,4);
      line(kneeX-5,kneeY,x-5,y,far?palette.crease:cloth,4);
      group(x,y,Math.atan2(kneeX-x,y-kneeY),()=>{
        p('M-10 -8 L10 -8 L10 -1 L-10 -1 Z',far?dark:cloth,ink,1.8);
        line(-8,-5,8,-5,far?palette.cuff:trim,1.7);
      });
      group(x,y,lift*.31,()=>{
        // Krista wears cat slippers, Tom the old rabbit pair.
        if(isKrista) {
          p('M-11 -3 Q-4 0 2 -4 L3 -14 L11 -9 Q15 -11 19 -8 L24 -13 L25 -4 Q30 10 20 11 H-7 Q-16 11 -11 -3Z',far?'#554677':'#25223e',ink,2);
          line(-9,7,23,7,far?'#79578b':'#7967a3',2.8);
          oval(10,-3,1.5,2,trim);oval(21,-3,1.5,2,trim);
          oval(16,1,4,2.5,'#ffe1ce');oval(16,0,1.4,1,'#fe7486');
          return
        }
        p('M9 -3 Q5 -18 10 -17 Q13 -17 15 -9 Q18 -20 22 -16 Q25 -14 20 -6Z',far?'#b65761':'#ff917b',ink,2);
        p('M-11 -4 Q-3 0 4 -5 Q13 -12 21 -6 Q27 -2 26 7 Q25 11 19 11 L-9 11 Q-15 11 -11 -4Z',far?'#bf5d64':'#ff846e',ink,2.5);
        line(-9,7,23,7,far?'#71395b':'#b55161',2.8);
        oval(19,1,5,3,light);
        oval(14,-2,1.4,1.7,ink); oval(22,-2,1.4,1.7,ink);
        oval(19,0,1.5,1.1,ink);
      });
    }
    function shirt() {
      const panel = 'M-11 -67 C-30 -64 -25 -32 -30 -6 Q-33 2 -27 4 Q-2 10 25 5 Q32 4 30 -2 C26 -20 35 -49 17 -64Z';
      p(panel,cloth);
      c.save();
      c.clip(paths.get(panel));
      p('M-26 -64 Q-9 -57 -12 -23 L-16 13 L-54 5Z',dark,null);
      p('M-29 -51 L1 -38 Q16 -35 27 -46 L28 -66 L1 -82Z',dark,null);
      if(isKrista) {
        for(const [x,y] of [[-16,-41],[15,-32],[-15,-13],[23,-15],[3,-9]]) {
          group(x,y,.25,()=>p('M0 -5 Q1 -1 5 0 Q1 1 0 5 Q-1 1 -4 0 Q-1 -1 0 -5Z',trim,null));
        }
        p('M21 -29 Q17 -21 25 -23 C19 -16 12 -28 21 -29Z M1 -22 Q-2 -14 5 -16 C1 -9 -9 -19 1 -22Z',trim,null);
      } else {
        for(let x=-23;x<36;x+=10) line(x,-65,x-2,10,'#8de5e957',3);
      }
      p('M-30 -3 Q-8 2 31 -2',null,trim,2);
      c.restore();
      p('M-10 -80 L-10 -61 L9 -47 L16 -61 L14 -80Z',shade);
      p('M10 -46 Q14 -28 12 5',null,ink,2);
      p('M7 -45 Q11 -27 9 -1',null,palette.piping,1.8);
      for(let y=-35;y<-8;y+=12) oval(6,y,2.3,2.3,'#ffd885',ink,1);
      p('M-15 -66 L-25 -54 L-13 -51 L-15 -46 L10 -42 L-7 -64Z M20 -63 L27 -51 L21 -50 L23 -45 L10 -42 L14 -62Z',palette.lapel,ink,2);
      p('M-17 -61 L-9 -50 L-11 -48 L8 -43 M18 -55 L11 -43',null,trim,1.9);
      p('M-12 -33 L2 -33 L2 -21 Q-2 -16 -12 -19Z',palette.pocket,ink,1.5);
      line(-11,-30,1,-30,trim,2);
    }
    function arm(far,ex,ey,hx,hy,point=false) {
      const x=far?19:-20, y=-49;
      const sleeve = new Path2D();
      sleeve.moveTo(x,y); sleeve.lineTo(ex,ey); sleeve.lineTo(hx,hy);
      draw(sleeve,null,ink,24);
      draw(sleeve,null,far?dark:cloth,19);
      draw(sleeve,null,far?palette.fold:palette.sleeve,3.4);
      group(hx,hy,Math.atan2(ex-hx,hy-ey),()=>{
        p('M-10 -6 L10 -6 L10 3 L-10 3Z',far?dark:cloth,ink,2);
        line(-9,-2,9,-2,far?palette.cuff:trim,2.1);
        if(point) {
          p('M-7 4 Q-13 13 -8 16 Q-7 23 -1 20 Q3 23 5 17 Q13 15 7 8 L7 4 Z',skin,ink,2);
          p('M-7 6 Q-10 10 -9 18 L-8 29 Q-6 34 -3 29 L-2 16',skin,ink,2);
          p('M2 15 L1 18 M6 12 L5 15',null,shade,1.5);
        } else {
          p('M-7 4 Q-14 11 -9 15 Q-8 21 -3 20 Q1 24 4 20 Q10 20 8 13 Q16 12 7 4Z',far?'#e59679':skin,ink,2);
          p('M-8 16 L-7 13 M-3 20 L-3 15 M4 19 L3 15',null,'#ab4f50',1.45);
        }
      });
    }
    function kristaFace() {
      // Bobbed hair, tucked behind one ear. The ends lag the head on each step.
      group(0,0,walking?.055*sin(phase):.02*breath,()=>{
        p('M-40 -7 C-41 -56 28 -55 35 -21 C41 -3 34 15 44 30 Q40 32 35 28 Q37 37 42 39 Q23 46 15 32 Q16 39 20 42 Q-2 40 -13 32 Q-12 39 -9 42 C-26 44 -45 33 -46 20 L-39 24 Q-44 18 -40 -7Z',hair,'#0b081f',2.7);
        p('M-39 -3 C-44 21 -32 34 -21 36 Q-34 22 -34 -4Z M34 -8 Q36 19 39 24 Q31 18 30 -7Z','#393554',null);
        p('M-32 18 Q-31 29 -25 31 M30 26 L33 34',null,'#575577',2);
      });
      // Chin, cheek, ear and a gold stud.
      p('M-24 7 C-35 -28 -1 -44 20 -31 Q34 -23 33 -3 Q32 8 34 12 C35 22 25 33 14 34 C2 34 -13 26 -19 15Z',skin);
      p('M-17 -7 Q-4 -7 7 -13 Q17 -18 18 -22 Q21 -15 33 -11 L31 -28 L0 -40 L-25 -20Z',shade,null);
      p('M-19 6 Q-12 25 13 31 Q22 32 30 23 Q25 32 14 33 Q-9 29 -19 14Z','#ed8c76',null);
      oval(-21,8,8.3,9.8,skin,ink,2.5,-.28);
      p('M-26 9 Q-24 1 -19 9 Q-24 10 -22 13',null,'#b55853',2);
      oval(-21,17,3.2,3.2,'#ffcd6e',ink,1.4); oval(-22,16,1.2,1.2,'#fff8d4');
      oval(-7,12,8,4.2,'#f78777'); oval(31,11,2.4,3.5,'#f78777');
      // Parted fringe catches the blue glow from the windows.
      p('M-39 9 C-45 -8 -41 -33 -25 -39 Q-12 -47 4 -43 Q11 -42 15 -38 Q24 -42 34 -28 Q41 -19 36 -5 Q31 -9 30 -19 L30 -12 Q22 -14 18 -26 Q15 -16 3 -14 L8 -20 C0 -11 -13 -14 -15 3 L-14 13 Q-20 10 -20 3 Q-29 -6 -30 10 Q-33 5 -33 1 L-36 13Z',hair,'#0b081f',2.6);
      p('M-38 -5 C-37 -31 -9 -45 9 -37 Q-9 -38 -18 -29 L-10 -31 Q-32 -23 -38 -5 M17 -36 Q32 -34 35 -17 Q25 -30 17 -36Z','#403f64',null);
      p('M-34 -20 Q-27 -30 -15 -33 M-7 -35 L-2 -36 M23 -31 L27 -28',null,'#706f95',2.2);
      p('M-13 -8 Q-10 -14 -2 -16 M29 -30 Q34 -24 33 -19',null,'#333155',2);
      // Gold shooting-star hair slide.
      line(-31,-9,-20,-16,'#ce814a',3.6);line(-30,-10,-20,-16,trim,2);
      p('M-27 -24 L-23 -21 L-18 -23 L-18 -18 L-13 -14 L-20 -13 L-23 -8 L-25 -14 L-31 -16 L-26 -19Z','#ffcf63',ink,1.6);
      p('M-24 -20 L-21 -16 L-26 -17Z','#fffad1',null);
      function eye(x,y,far){
        const shut=asleep||blink,wide=caught||rising||checking;
        const half=doubt||tired, h=wide?10.7:half?6.2:8.5;
        const dx = portrait ? -2 : upward ? 3 : checking ? 4.4*sin(4.8*time) : 4;
        const dy = upward ? -3 : smiling ? 3 : doubt ? 2 : 0;
        group(x,y,0,()=>{
          if(far)c.scale(.62,.9);
          if(shut) {
            p('M-10 0 Q-2 8 8 1',null,ink,2.9);
            if(!far)p('M-7 2 L-12 3',null,ink,2.2);
            return;
          }
          c.save();c.scale(1,h/9);
          oval(0,0,9.5,9,'#fff6da',ink,2.1);
          oval(dx,dy,4.9,6,'#703451',ink,1.5);
          oval(dx,dy,3.2,4.6,'#19142d');
          oval(dx-1.4,dy-2,1.7,1.9,'#fff');
          oval(dx+1.6,dy+2,.85,.85,'#ffdaa0');
          p(far?'M-9 -2 Q-4 -13 7 -7 L12 -8 L9 -4':'M-14 -7 L-9 -5 Q1 -15 9 -4',null,ink,2.7);
          if(!far)p('M-12 -7 L-13 -10 L-6 -7 L-10 -2Z',ink,null);
          c.restore();
        });
      }
      eye(27,1,true);eye(3,2,false);
      if(caught){
        p('M-6 -13 L13 -8 M23 -8 L31 -14',null,hair,3.7);
      }else if(rising || checking || upward){
        p('M-7 -10 Q1 -19 10 -12 M23 -12 Q28 -16 31 -12',null,hair,3.1);
      }else if(doubt || portrait){
        p('M-7 -11 Q-1 -16 8 -13 M22 -8 L30 -10',null,hair,3.1);
      }else{
        p('M-7 -8 Q-1 -11 8 -9 M23 -10 L30 -9',null,hair,3);
      }
      p('M17 4 Q18 8 23 9 Q27 12 22 14 L17 13','#ff9977','#963f4a',1.7);
      oval(21,10.5,1.8,1,light);
      if(asleep||caught||rising||jolt>.15){
        const open=asleep ? 3+1.4*breath : caught ? 8.5 : 6;
        oval(15,22,asleep?4:7,open,'#692e42',ink,2);
        oval(14,22+open*.52,asleep?2:4,open*.3,'#fb7c85');
      }else if(portrait||doubt||smiling){
        p('M5 20 Q12 26 23 20',null,'#6f3044',2.6);
        p('M14 25 Q17 26 20 24',null,'#d7656c',1.5);
      }else {
        p('M8 23 Q15 19 23 22',null,'#662e44',2.6);
      }
    }
    function face() {
      if(isKrista){kristaFace();return}
      // Back of the hair and nape.
      p('M-31 10 Q-36 20 -29 26 L-28 21 Q-26 29 -14 30 L0 13 L-4 -15 L-33 -15Z',hair);
      p('M-25 10 C-42 -31 -5 -46 19 -31 Q34 -25 32 -7 L34 9 C42 31 25 36 6 34 Q-10 33 -19 20Z',skin);
      p('M-22 -12 Q-1 -6 3 -15 Q19 -8 31 -16 L28 -28 L-10 -38 L-26 -20Z',shade,null);
      p('M-20 0 C-18 27 15 37 34 22 Q29 34 9 33 Q-13 33 -20 16Z','#e88a72',null);
      oval(-23,9,9,10,skin,ink,2.4,-.4);
      p('M-28 9 Q-25 2 -21 10 Q-25 10 -24 14',null,'#b55853',2);
      oval(-6,12,8,4,'#ef8067');
      // An unruly cowlick that moves with the head.
      p('M-35 -9 Q-44 -17 -41 -26 L-35 -22 Q-42 -36 -29 -40 Q-31 -34 -23 -34 Q-21 -46 -8 -46 L-11 -40 Q1 -48 12 -40 Q28 -39 30 -32 L27 -31 Q40 -31 36 -17 Q33 -21 28 -21 Q22 -15 13 -18 L15 -24 Q6 -14 -5 -15 L-2 -23 Q-14 -22 -15 -12 Q-17 -6 -15 6 L-21 5 Q-23 -6 -33 1 L-39 6 Q-37 0 -41 -3 L-36 -3 Q-43 -9 -43 -14Z',hair);
      p('M-33 -24 Q-26 -38 -13 -32 Q-8 -40 4 -38 L0 -34 Q13 -37 20 -29 Q9 -30 2 -27 L5 -31 Q-7 -25 -19 -27 L-15 -31 Q-23 -31 -33 -24Z','#76445a',null);
      p('M-30 -16 Q-25 -22 -21 -20 M29 -26 L32 -24',null,'#945368',2.2);
      group(-12,-39,(walking?cos(phase*2)*.16:breath*.07),()=>{
        p('M-1 1 Q-2 -10 -15 -9 Q-4 -17 4 -7 L10 -12 L6 1',hair,ink,2.2);
      });
      function eye(x,y,small) {
        group(x,y,0,()=>{
          if(small) c.scale(.7,.92);
          if(asleep || blink) {
            p('M-9 1 Q-2 9 8 1',null,ink,3.1);
          } else {
            const wide = caught || rising || checking || upward || portrait || smiling, squint = doubt && !small;
            const h = wide ? 11 : squint ? 5 : 8.3;
            oval(0,0,10,h,'#fff7d7',ink);
            const look = portrait ? -1.5 : checking ? 5*sin(time*4.8) : doubt ? 4 : 5;
            oval(look,upward?-3:smiling?3:wide?0:1.4,caught?2.4:3.5,wide?5:3.6,ink);
            if(!wide) {
              p('M-10 -1 Q-9 -11 0 -10 Q11 -10 10 -1Z','#e99574',ink,1.9);
              line(-10,-1,10,-1,ink,2.4);
            } else oval(look-1,upward?-5:-2,1.2,1.4,'#fff');
          }
          p('M-9 9 Q-2 14 4 10',null,'#b85d62',1.8);
        });
      }
      eye(27,-2,true); eye(5,0,false);
      if(caught) {
        p('M-6 -18 L13 -10 M24 -11 L34 -19',null,hair,5);
      } else if(rising || checking || doubt || portrait || upward) {
        p('M-6 -17 Q3 -24 12 -16 M24 -13 L31 -12',null,hair,4.5);
      } else {
        p('M-5 -11 Q5 -10 12 -14 M23 -14 L31 -12',null,hair,4);
      }
      p('M21 0 Q25 5 32 5 Q43 6 37 13 Q32 16 23 12','#fa9072',ink,2.1);
      oval(32,8,3,1.6,light);
      if(asleep || caught || rising || jolt>.15) {
        const open = asleep ? 4+2*breath : caught ? 10 : 7;
        oval(19,22,asleep?6:8,open,'#692e42',ink,2.2);
        oval(18,22+open*.5,asleep?3:4,open*.3,'#fa836c');
      } else if(portrait||smiling) {
        p('M9 21 Q16 26 25 20',null,ink,2.6);
      } else if(doubt) {
        p('M10 19 L19 22 L27 19',null,ink,2.5);
      } else {
        p('M9 22 Q15 17 25 21',null,ink,2.6);
      }
      p('M-4 22 L-5 24 M1 24 L0 27 M6 27 L5 29 M31 22 L31 24',null,'#a16162',1.7);
    }
    function quilt() {
      p('M-84 -37 Q-75 -60 -43 -59 Q-14 -58 3 -49 Q27 -44 53 -45 Q90 -47 102 -33 Q132 -43 144 -23 L147 -10 Q151 0 143 0 L-85 0Z',isKrista?'#8c3566':'#384d95',ink,3);
      p('M-61 -50 C-28 -62 -9 -42 20 -42 Q56 -43 78 -39 C64 -36 73 -21 37 -19 Q-18 -12 -63 -23Z',isKrista?'#b45180':'#4c6ac0',null);
      p('M-65 -16 Q-4 -6 53 -12 L61 -6 Q86 -19 102 -17 L115 -22 L138 -17 L115 -17 L96 -7 L129 -5 L140 -10 L145 -1 L-64 -2Z',isKrista?'#5f2858':'#283673',null);
      p('M-89 -5 Q-94 -48 -78 -58 Q-73 -65 -55 -60 Q-67 -36 -59 -1 L-84 -1Z','#ffc988',ink,2.6);
      p('M-75 -54 Q-87 -30 -79 -5 M-68 -53 Q-78 -38 -73 -18',null,'#fff2c4',3.1);
      for(const [x,y] of [[-40,-39],[16,-22],[41,-32],[88,-23],[126,-17]]) {
        group(x,y,.24,()=>p('M0 -6 Q1 -1 5 0 Q1 1 0 6 Q-1 1 -5 0 Q-1 -1 0 -6Z','#ffc880',null));
      }
      for(const [x,y] of [[-15,-33],[64,-25]]) {
        group(x,y,-.6,()=>p('M4 -9 C-2 -5 0 7 8 6 C-7 17 -14 -7 4 -9Z','#ffdf92',null));
      }
    }
    function cushion() {
      p('M-175 -4 Q-181 -8 -174 -16 Q-182 -34 -166 -35 Q-129 -42 -89 -33 Q-75 -30 -82 -16 Q-75 -6 -81 -1Z','#ffe3cb',ink,3);
      p('M-172 -19 Q-148 -3 -87 -13 L-83 -4 L-169 -5Z','#c796ad',null);
    }
    // A shared world-space grip lets the near sleeve wrap over the cat, while
    // the far hand and pajamas remain behind it. The hips can turn independently.
    function gathering() {
      const {catX,catY,paintCat,paintSprayer,beat,last,high} = pose.scene;
      const mix=(a,b,u)=>a+(b-a)*u, smooth=u=>ease(Math.min(1,max(0,u)));
      const up=state==='spray', falling=state==='fall', lifting=state==='scoop';
      const sitting=state==='settle', cuddling=state==='snuggle', free=state==='escape';
      const rest=sitting?smooth(progress):cuddling||free?1:0;
      const release=free?smooth(progress):0;
      const wiggle=cuddling?last*beat:0;
      const bob=state==='carry'?3*cos(phase*2):0;
      const bend=lifting&&!high?max(0,(catY+78)/78):0;
      const reach=lifting&&!high?smooth((-78-catY)/98):0;
      const recoil=up?max(0,sin((progress-.23)*PI*2.2)):0;
      const stretch=falling?sin(progress*PI):0;
      const crouch=30*bend+(lifting?9*sin(progress*PI):0);
      const tuck=sitting?sin(PI*progress):0;
      const hipX=-26*rest-8*bend;
      const hipY=mix(-73+bob+crouch,-195-4*release+breath*1.3,rest)-24*tuck;
      const lean=mix((up?-.1-recoil*.08:falling?-.13:-.055)+.61*bend-.17*reach,-1.32-.25*release,rest)+.04*wiggle;
      const pillow=sitting?smooth(progress*2.5):rest;
      if(pillow>0) group(0,-152,0,()=>{
        c.globalAlpha*=pillow;
        cushion();
      });
      if(rest<1) {
        // Swing into a sitting position, tucking both feet under the quilt.
        group(hipX,hipY,0,()=>{
          c.globalAlpha*=1-smooth((rest-.47)*5);
          c.rotate(-1.62*rest);
          c.translate(0,-(-73+crouch+bob));
          leg(true,-73+crouch+bob,crouch);
          leg(false,-73+crouch+bob,crouch);
        });
      }
      const local=(x,y)=>{
        const dx=x-hipX,dy=y-hipY;
        return [dx*cos(lean)+dy*sin(lean),dy*cos(lean)-dx*sin(lean)]
      };
      const gripX=up?68:falling?56:free?-47:catX;
      const gripY=up?-136:falling?-78-stretch*26:free?-158:catY;
      const tuckArm=(far,elbowX,elbowY,wristX,wristY)=>{
        group(hipX,hipY,lean,()=>arm(far,...local(elbowX,elbowY),...local(wristX,wristY)));
      };
      if(up){
        tuckArm(true,52,-89,66,-124-recoil*4);
        paintSprayer(66,-139-recoil*4);
      }else{
        const reachX=gripX+24-8*rest,reachY=gripY-15-20*rest;
        tuckArm(true,mix(gripX-2-23*reach,-48,rest),mix(gripY-7+43*reach,-222,rest),reachX,reachY);
      }
      group(hipX,hipY,lean,()=>{
        shirt();
        const nod=mix(up||falling?-.67+.71*(falling?smooth(progress):0):.33+.035*sway-.63*reach,.83-.70*release,rest);
        group(1,-97+breath*.8,nod,face);
      });
      // Pull the covers up from the feet, clear of the face until the head settles.
      const covers=smooth((rest-.30)/.70);
      if(covers>0) group(97*(1-covers)+25*covers*(1-release),-152,0,()=>{
        c.globalAlpha*=smooth(covers*3);
        c.scale(.32+.51*covers+.17*release,1.18+.4*release+.025*breath+.04*beat);
        quilt();
      });
      paintCat();
      if(up){
        tuckArm(false,2,-81,36,-84);
      }else{
        const wristX=gripX-19+15*rest+wiggle*2;
        const wristY=gripY-4-1*rest-3*beat;
        const elbowX=mix(-9+23*reach,-88,rest);
        const elbowY=mix(mix(-68,-19,bend)-56*reach,-169,rest)-27*tuck-10*stretch+4*beat;
        c.globalAlpha*=1-smooth(release*1.7);
        tuckArm(false,elbowX,elbowY,wristX,wristY);
      }
    }
    c.save(); c.lineJoin='round'; c.lineCap='round';
    if(holding) {
      gathering();
    } else if(portrait) {
      // A rounded silhouette, usable on a light or dark picker background.
      const bust = new Path2D('M0 0 H128 V93 Q121 122 64 122 Q7 122 0 93Z');
      c.clip(bust);
      group(65,163,0,()=>{
        c.scale(1.31,1.11);
        arm(true,27,-26,24,-10);
        arm(false,-28,-25,-26,-10);
        shirt();
      });
      group(65,(isKrista?58:64)+breath*.55,isKrista?-.055:.035,()=>{
        c.scale(1.1,1.1);face();
      });
    } else if(inBed) {
      cushion();
      const bodyAngle = -PI/2*(1-rise)-.10*rise;
      group(-27,-47+9*rise+breath*1.2,bodyAngle,()=>{
        arm(true,21,-27,18,-10);
        shirt();
        arm(false,-25,-25,-15,-3);
        group(1,-97,.13+rise*.13,face);
      });
      group(-2+rise*33+66*pull,0,-.08*pull,()=> {
        c.scale(1-rise*.23,1.58-rise*.41+breath*.022); quilt();
      });
    } else {
      const hip = -73 + (walking?2*cos(phase*2):breath)+18*bonk-5*kick;
      const angle = upward ? -.02 : tired ? .32 : caught ? .21 : doubt ? .25 : checking ? .13+.06*sway : .16;
      const swing = walking ? -sin(phase)*(tired?13:22) : 2*sway;
      leg(true,hip); leg(false,hip);
      group(0,hip,angle+.32*bonk-.5*kick,()=>{
        if(jolt>.1) arm(true,43,-33-37*jolt,43+23*kick,-23-85*jolt,true);
        else if(caught && upward) arm(true,47,-65,64,-95,true);
        else if(caught) arm(true,46,-65,73,-77,true);
        else arm(true,23-swing*.6,-23,33-swing,-8-Math.abs(swing)*.4);
        shirt();
        if(jolt>.1) arm(false,-40,-35-26*jolt,-45-20*kick,-16-70*jolt);
        else if(caught) arm(false,9,-52,32,upward?-75:-64);
        else if(checking) arm(false,-44,-62,-36,-86);
        else if(doubt) arm(false,-3,-26,15,-49);
        else arm(false,-19+swing*.73,-19,-10+swing,3-Math.abs(swing)*.54);
        const nod = upward ? -.52+.045*sway : walking ? .045*cos(phase*2) : checking ? .10*sin(time*3.5) : doubt ? -.23 : .04*breath;
        group(upward?-6:1,-97+breath*.7,nod,face);
      });
    }
    c.restore();
  }
  window.drawHuman = drawHuman;
})();
