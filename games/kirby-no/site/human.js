// The other resident of the apartment. All poses share a single articulated rig.
(() => {
  'use strict';
  const ink = '#201934', skin = '#ffb483', light = '#ffe3af', shade = '#d97868',
        hair = '#38243b', trim = '#acf2d8', cloth = '#407db1', dark = '#305889';
  const {sin, cos, max, PI} = Math;
  const paths = new Map();
  const ease = v => v*v*(3-2*v);

  window.drawHuman = function drawHuman(c, pose) {
    const {state, phase=0, time=0, progress=0} = pose;
    const sleep = state==='sleep', rising = state==='rise', inBed = sleep || rising;
    const caught = state==='caught', tired = state==='return', checking = state==='search', doubt = state==='doubt';
    const walking = state==='walk' || tired;
    const rise = rising ? ease(Math.min(1,max(0,progress))) : 0;
    const breath = sin(time*2.4), sway = sin(time*3.7);
    const blink = time%3.8<.105 && !caught && !rising;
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
    function leg(far, hip) {
      const step = (far?-1:1)*(tired ? .72 : 1), stride = sin(phase)*step;
      const x = walking ? stride*27 : (far?9:-10);
      const lift = walking ? max(0,cos(phase)*step) : 0;
      const y = -12-15*lift;
      const fx = walking ? (far?4:-4) : (far?8:-9);
      const kneeX = (x+fx)/2+3+12*lift;
      const kneeY = (hip+y)/2+stride*3;
      // A loose trouser leg with a front crease and a piped cuff.
      const leg = new Path2D();
      leg.moveTo(fx,hip); leg.lineTo(kneeX,kneeY); leg.lineTo(x,y-1);
      draw(leg,null,ink,25); draw(leg,null,far?'#24466f':dark,20);
      line(fx-5,hip,kneeX-5,kneeY,far?'#41638c':cloth,4);
      line(kneeX-5,kneeY,x-5,y,far?'#41638c':cloth,4);
      group(x,y,Math.atan2(kneeX-x,y-kneeY),()=>{
        p('M-10 -8 L10 -8 L10 -1 L-10 -1 Z',far?dark:cloth,ink,1.8);
        line(-8,-5,8,-5,far?'#6087a5':trim,1.7);
      });
      group(x,y,lift*.31,()=>{
        // Threadbare rabbit slippers.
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
      for(let x=-23;x<36;x+=10) line(x,-65,x-2,10,'#8de5e957',3);
      p('M-30 -3 Q-8 2 31 -2',null,trim,2);
      c.restore();
      p('M-10 -80 L-10 -61 L9 -47 L16 -61 L14 -80Z',shade);
      p('M10 -46 Q14 -28 12 5',null,ink,2);
      p('M7 -45 Q11 -27 9 -1',null,'#94dfd8',1.8);
      for(let y=-35;y<-8;y+=12) oval(6,y,2.3,2.3,'#ffd885',ink,1);
      p('M-15 -66 L-25 -54 L-13 -51 L-15 -46 L10 -42 L-7 -64Z M20 -63 L27 -51 L21 -50 L23 -45 L10 -42 L14 -62Z','#4b97be',ink,2);
      p('M-17 -61 L-9 -50 L-11 -48 L8 -43 M18 -55 L11 -43',null,trim,1.9);
      p('M-12 -33 L2 -33 L2 -21 Q-2 -16 -12 -19Z','#33648e',ink,1.5);
      line(-11,-30,1,-30,trim,2);
    }
    function arm(far,ex,ey,hx,hy,point=false) {
      const x=far?19:-20, y=-49;
      const sleeve = new Path2D();
      sleeve.moveTo(x,y); sleeve.lineTo(ex,ey); sleeve.lineTo(hx,hy);
      draw(sleeve,null,ink,24);
      draw(sleeve,null,far?dark:cloth,19);
      draw(sleeve,null,far?'#48749d':'#69b9ce',3.4);
      group(hx,hy,Math.atan2(ex-hx,hy-ey),()=>{
        p('M-10 -6 L10 -6 L10 3 L-10 3Z',far?dark:cloth,ink,2);
        line(-9,-2,9,-2,far?'#86b2bb':trim,2.1);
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
    function face() {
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
            const wide = (caught || rising || checking), squint = doubt && !small;
            const h = wide ? 11 : squint ? 5 : 8.3;
            oval(0,0,10,h,'#fff7d7',ink);
            const look = (checking ? 5*sin(time*4.8) : doubt ? 4 : 5);
            oval(look,wide?0:1.4,caught?2.4:3.5,wide?5:3.6,ink);
            if(!wide) {
              p('M-10 -1 Q-9 -11 0 -10 Q11 -10 10 -1Z','#e99574',ink,1.9);
              line(-10,-1,10,-1,ink,2.4);
            } else oval(look-1,-2,1.2,1.4,'#fff');
          }
          p('M-9 9 Q-2 14 4 10',null,'#b85d62',1.8);
        });
      }
      eye(27,-2,true); eye(5,0,false);
      if(caught) {
        p('M-6 -18 L13 -10 M24 -11 L34 -19',null,hair,5);
      } else if(rising || checking || doubt) {
        p('M-6 -17 Q3 -24 12 -16 M24 -13 L31 -12',null,hair,4.5);
      } else {
        p('M-5 -11 Q5 -10 12 -14 M23 -14 L31 -12',null,hair,4);
      }
      p('M21 0 Q25 5 32 5 Q43 6 37 13 Q32 16 23 12','#fa9072',ink,2.1);
      oval(32,8,3,1.6,light);
      if(asleep || caught || rising) {
        const open = asleep ? 4+2*breath : caught ? 10 : 7;
        oval(19,22,asleep?6:8,open,'#692e42',ink,2.2);
        oval(18,22+open*.5,asleep?3:4,open*.3,'#fa836c');
      } else if(doubt) {
        p('M10 19 L19 22 L27 19',null,ink,2.5);
      } else {
        p('M9 22 Q15 17 25 21',null,ink,2.6);
      }
      p('M-4 22 L-5 24 M1 24 L0 27 M6 27 L5 29 M31 22 L31 24',null,'#a16162',1.7);
    }
    function quilt() {
      p('M-84 -37 Q-75 -60 -43 -59 Q-14 -58 3 -49 Q27 -44 53 -45 Q90 -47 102 -33 Q132 -43 144 -23 L147 -10 Q151 0 143 0 L-85 0Z','#384d95',ink,3);
      p('M-61 -50 C-28 -62 -9 -42 20 -42 Q56 -43 78 -39 C64 -36 73 -21 37 -19 Q-18 -12 -63 -23Z','#4c6ac0',null);
      p('M-65 -16 Q-4 -6 53 -12 L61 -6 Q86 -19 102 -17 L115 -22 L138 -17 L115 -17 L96 -7 L129 -5 L140 -10 L145 -1 L-64 -2Z','#283673',null);
      p('M-89 -5 Q-94 -48 -78 -58 Q-73 -65 -55 -60 Q-67 -36 -59 -1 L-84 -1Z','#ffc988',ink,2.6);
      p('M-75 -54 Q-87 -30 -79 -5 M-68 -53 Q-78 -38 -73 -18',null,'#fff2c4',3.1);
      for(const [x,y] of [[-40,-39],[16,-22],[41,-32],[88,-23],[126,-17]]) {
        group(x,y,.24,()=>p('M0 -6 Q1 -1 5 0 Q1 1 0 6 Q-1 1 -5 0 Q-1 -1 0 -6Z','#ffc880',null));
      }
      for(const [x,y] of [[-15,-33],[64,-25]]) {
        group(x,y,-.6,()=>p('M4 -9 C-2 -5 0 7 8 6 C-7 17 -14 -7 4 -9Z','#ffdf92',null));
      }
    }
    c.save(); c.lineJoin='round'; c.lineCap='round';
    if(inBed) {
      p('M-175 -4 Q-181 -8 -174 -16 Q-182 -34 -166 -35 Q-129 -42 -89 -33 Q-75 -30 -82 -16 Q-75 -6 -81 -1Z','#ffe3cb',ink,3);
      p('M-172 -19 Q-148 -3 -87 -13 L-83 -4 L-169 -5Z','#c796ad',null);
      const bodyAngle = -PI/2*(1-rise)-.10*rise;
      group(-27,-47+9*rise+breath*1.2,bodyAngle,()=>{
        arm(true,21,-27,18,-10);
        shirt();
        arm(false,-25,-25,-15,-3);
        group(1,-97,.13+rise*.13,face);
      });
      group(-2+rise*33,0,0,()=> {
        c.scale(1-rise*.23,1.58-rise*.41+breath*.022); quilt();
      });
    } else {
      const hip = -73 + (walking?2*cos(phase*2):breath);
      const angle = tired ? .32 : caught ? .21 : doubt ? .25 : checking ? .13+.06*sway : .16;
      const swing = walking ? -sin(phase)*(tired?13:22) : 2*sway;
      leg(true,hip); leg(false,hip);
      group(0,hip,angle,()=>{
        if(caught) arm(true,46,-65,73,-77,true);
        else arm(true,23-swing*.6,-23,33-swing,-8-Math.abs(swing)*.4);
        shirt();
        if(caught) arm(false,9,-52,32,-64);
        else if(checking) arm(false,-44,-62,-36,-86);
        else if(doubt) arm(false,-3,-26,15,-49);
        else arm(false,-19+swing*.73,-19,-10+swing,3-Math.abs(swing)*.54);
        const nod = walking ? .045*cos(phase*2) : checking ? .10*sin(time*3.5) : doubt ? -.23 : .04*breath;
        group(1,-97+breath*.7,nod,face);
      });
    }
    c.restore();
  };
})();
