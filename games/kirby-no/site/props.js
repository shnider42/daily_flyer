// Kirby, NO. — apartment furniture and the things that used to be on it.
(() => {
  'use strict';
  const ink = '#171635', plum = '#392246', cream = '#fff1c9', brass = '#ffc96c';
  const curves = new Map();
  let c;
  function pen(s, fill, stroke = ink, w = 2.5) {
    if (fill) { c.fillStyle = fill; c.fill(s); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(s); }
  }
  function art(d, ...style) {
    if (!curves.has(d)) curves.set(d, new Path2D(d));
    pen(curves.get(d), ...style);
  }
  const line = (d, color = ink, w = 2) => art(d, null, color, w);
  function box(x, y, w, h, r, ...style) {
    const s = new Path2D();
    s.roundRect(x, y, w, h, r);
    pen(s, ...style);
  }
  function oval(x, y, rx, ry, fill, stroke = null, w = 2) {
    const s = new Path2D();
    s.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    pen(s, fill, stroke, w);
  }
  function fade(y, b, ...colors) {
    const g = c.createLinearGradient(0, y, 0, b);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function at(x, y, fn, tilt = 0, sx = 1, sy = 1) {
    c.save(); c.translate(x, y); c.rotate(tilt); c.scale(sx, sy); fn(); c.restore();
  }
  function glint(x, y, r, tint = cream) {
    at(x,y,()=>art('M0 -1 Q.11 -.12 .8 0 Q.11 .12 0 1 Q-.11 .12 -.8 0 Q-.11 -.12 0 -1',tint,null),0,r,r);
  }
  function sheen(x, w, y, length) {
    box(x, y, w, length, 2, '#fffce4a3', null);
    box(x, y + length + 3, w, w, 2, '#fffce4a3', null);
  }
  function gold(x, y, r = 4.8) {
    oval(x, y + 2.5, r+1, r, '#32132d75');
    oval(x, y, r, r, '#bc6448', ink, 1.8);
    oval(x, y - 1.3, r - .8, r - 1.2, brass);
    oval(x - .7, y - 2, 1.5, 1, cream);
  }
  function sprig() {
    for (let i = -2; i <= 2; i++) {
      at(0, 0, () => oval(0, -4, 2.8, 4.4, cream), i * 1.257);
    }
    oval(0, 0, 3.1, 3.1, '#efa13e');
  }
  function glass() {
    art('M-16 -43 Q-17 -47 0 -47 Q17 -47 16 -43 L12 -5 Q11 1 0 -1 Q-11 0 -12 -5 Z', '#c8ffff65');
    art('M-13 -28 Q-6 -31 0 -28 T13 -28 L10 -7 Q0 -4 -10 -7 Z',
      fade(-28,-5,'#a8f9ff','#55cdff','#517de0'),null);
    art('M-12 -28 Q-6 -31 0 -28 T12 -28 Q1 -23 -12 -28','#d5ffff',null);
    line('M-14 -41 L-11 -6 Q-10 -1 0 -2 Q10 -1 11 -6 L14 -41','#c5f6ff',2);
    oval(0,-43.7,14.5,3,'#5c8eba88','#ecffff',2.4);
    line('M-10 -37 L-9 -23 M-8.5 -18 L-8 -15','#faffff',3);
    oval(4,-18,1.8,1.8,'#caffff');
    oval(6,-22,1,1,'#dcffff');
    glint(12,-41,5,'white');
  }
  function mug() {
    art('M8 -28 C26 -34 23 -10 8 -10 L8 -15 C16 -15 19 -26 8 -22Z','#f07c60',ink,2);
    art('M-19 -32 Q-18 -37 -4 -37 Q11 -37 11 -32 L10 -12 Q10 -1 -4 -1 Q-18 -1 -18 -12Z',
      fade(-33,-2,'#ffb36a','#fc7150','#c04251'));
    oval(-4,-32,13.6,3.5,'#60344a',cream,2.5);
    at(-4,-16,sprig,.23,.88,.88);
    sheen(-16,2.3,-26,8);
    line('M0 -34 Q5 -34 6 -32','#bd745b',1.5);
  }
  function vase() {
    const d='M-10 -68 H10 Q3 -48 17 -41 C33 -32 22 -12 14 -5 L14 -2 H-14 L-14 -5 C-22 -12 -33 -32 -17 -41 Q-3 -48 -10 -68Z';
    art(d,fade(-70,-1,'#a3f4ec','#fff3db','#ffca96'));
    art('M-8 -62 Q-7 -58 -9 -53 Q-1 -51 9 -53 L8 -62Z M-21 -19 Q0 -14 21 -19 L17 -11 Q0 -7 -17 -11Z','#277da1',null);
    oval(0,-67.5,12,3.2,brass,ink,2.2);
    oval(0,-68,8.6,1.5,plum);
    line('M-18 -38 Q-10 -28 0 -41 Q9 -28 18 -38 M-22 -25 Q0 -20 22 -25','#2379a3',2.8);
    for(let i=-1;i<=1;i++) glint(i*12,i===0?-31:-29,4.6,'#24749c');
    art('M11 -43 Q33 -34 13 -6 L10 -5 Q22 -26 11 -43','#43357c42',null);
    line('M-11 -41 Q-19 -35 -18 -31 M-18 -27 l.7 2','white',3);
    line('M-11 -6 Q0 -4 11 -6','#dd8d51');
  }
  function plant() {
    line('M-6 -23 Q-19 -46 -12 -57 M3 -21 Q0 -46 17 -54 M0 -25 L0 -54','#213c43',4);
    function leaf(a,b,s,rot) {
      at(a,b,()=>{
        art('M0 1 Q-17 -13 0 -26 Q16 -12 0 1',fade(-26,0,'#c9ed77','#74c878','#269384'),ink,2.3);
        line('M0 0 Q1 -8 0 -17 M0 -10 L-4 -14','#2e796b',1.6);
      },rot,s,s);
    }
    leaf(-4,-32,.88,-1.32); leaf(-9,-39,.88,-.53);
    leaf(4,-35,1,.64); leaf(-1,-44,.98,.08); leaf(9,-34,.82,1.49);
    art('M-19 -27 H19 L14 -4 Q14 -1 0 -1 Q-14 -1 -14 -4Z',fade(-26,0,'#a5434d','#f68859','#ca5447'));
    box(-21,-32,42,8,3,'#ffa16d',ink,2.1);
    line('M-17 -29 H5','#ffe69b');
    line('M-15 -17 l5 5 5 -5 5 5 5 -5 5 5 5 -5',cream,2.2);
  }
  function laptop() {
    box(-33,-54,66,47,4,fade(-54,-6,'#9cbeeb','#424c88'),ink,3);
    box(-29,-50,58,38,2,fade(-50,-11,'#3e409c','#b198f3','#ffae93'),ink,2);
    oval(12,-33,8,8,'#fff4a9');
    art('M-27 -28 L-16 -35 L3 -23 L11 -27 L27 -21 V-13 H-27', '#6f4eaf',null);
    art('M-27 -14 L-9 -25 L5 -21 L19 -30 L27 -26 V-13 H-27','#393377',null);
    art('M-26 -48 H-9 L-27 -25Z M2 -48 H7 L-21 -14 H-26Z','#fff4ff38',null);
    glint(-9,-40,3); glint(22,-45,2);
    art('M-38 -8 H38 L36 -3 Q36 -1 31 -1 H-31 Q-36 -1 -36 -3Z','#8ea7d8');
    line('M-28 -6 H27','#ddf6ff');
    line('M-6 -6 H6','#4d5d96');
  }
  function frame() {
    box(-21,-55,42,54,3,'#f6ad57',ink,3);
    box(-17,-51,34,46,1,cream,plum,1.6);
    box(-14,-48,28,38,0,fade(-48,-10,'#ffb487','#ef6b75'),null);
    art('M-13 -11 V-32 L-7 -26 Q0 -28 6 -26 L12 -33 V-11Z',ink,null);
    oval(-6,-21,3.4,3.8,'#e5ed68'); oval(5,-21,3.4,3.8,'#e5ed68');
    oval(-6,-21,1,2.7,ink); oval(5,-21,1,2.7,ink);
    art('M-3 -17 H2 L0 -15Z','#ffbabb',null);
    glint(-4,-38,4.5); glint(4,-35,2);
    line('M-18 -52 H10','#ffed93');
    line('M-19 -4 H17','#a85145');
  }
  function bowl() {
    art('M-25 -23 Q-21 -9 -10 -5 V-2 H10 V-5 Q21 -9 25 -23Z',fade(-23,0,'#adf3ff','#66c6d6','#3487af'));
    oval(0,-23,25,5,'#ffb463',ink,2.5);
    oval(0,-22.8,21,3.1,'#785062');
    line('M-18 -22 Q-13 -27 0 -22 T18 -22',cream,2);
    for(let i=-2;i<=2;i++) oval(i*7,-13.5-i*i*.6,2,2,cream);
    line('M-9 -6 H9','#24659b');
  }
  function clock() {
    line('M-15 -10 L-18 -2 M15 -10 L18 -2 M0 -41 V-46 M-5 -46 H5',ink,4);
    for(const side of [-1,1]) at(0,0,()=>{
      art('M-23 -37 C-25 -46 -14 -52 -8 -46Z','#ff6855');
      line('M-19 -43 L-16 -45','#ffdb9e',2.4);
    },0,side);
    oval(0,-22,21,21,'#f2594a',ink,2.5);
    oval(0,-22,17,17,cream,plum);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      oval(Math.cos(a)*13.6,-22+Math.sin(a)*13.6,i%3?1:1.6,i%3?1:1.6,plum);
    }
    line('M0 -32 V-22 H8',ink,3);
    line('M-6 -15 L2 -24','#fa5d58',1.5);
    oval(0,-22,2.5,2.5,ink);
  }
  function lamp() {
    const halo=c.createRadialGradient(0,-46,8,0,-46,83);
    halo.addColorStop(0,'#ffd98380'); halo.addColorStop(1,'#fe854900');
    oval(0,-46,83,83,halo);
    line('M0 -14 L0 -48',ink,8); line('M0 -14 L0 -48',brass,4);
    line('M15 -44 V-21',plum,1.8); gold(15,-21,3.5);
    art('M-17 -2 Q-19 -7 -12 -9 Q-4 -10 -5 -18 Q-11 -24 -1 -27 Q10 -25 5 -18 Q4 -10 12 -9 Q19 -7 17 -2Z',fade(-29,-1,brass,'#bd5e46'));
    line('M-12 -6 H10',brass);
    gold(0,-73,4.4);
    art('M-15 -71 Q0 -74 15 -71 L26 -40 Q0 -34 -26 -40Z',fade(-71,-35,'#ff9662','#ffdb7b','#fff1b4'));
    for(let i=-2;i<=2;i++) line('M'+i*6+' -69 L'+i*10+' -41','#ed774b77',2.5);
    line('M-21 -44 Q0 -40 21 -44','#fff9dd',3.4);
  }
  function fish() {
    art('M-15 -52 C-42 -38 -24 -5 -15 -2 H15 C24 -5 42 -38 15 -52Z','#c9fffa94');
    art('M-25 -35 Q-13 -39 0 -35 T25 -35 Q27 -16 13 -5 H-13 Q-27 -16 -25 -35',fade(-37,-4,'#74e8fa','#387ad6'),null);
    line('M-23 -35 Q-13 -39 0 -35 T23 -35','#c9ffff',2.4);
    art('M-17 -12 Q-8 -16 2 -13 Q9 -11 17 -13 L13 -6 H-13Z','#ffc771',null);
    for(let i=0;i<4;i++) oval(-11+6*i,-9+i%2,2,1.6,'#e68761');
    art('M-14 -24 Q-6 -37 7 -26 L14 -31 Q12 -23 15 -19 L7 -23 Q-6 -12 -14 -24Z','#ff8c30',plum,1.9);
    line('M-2 -29 Q1 -25 -2 -20',cream,3.4);
    oval(-8,-25,2,2,ink); oval(-14,-32,1.6,1.6,cream);
    oval(-9,-40,2.3,2.3,'#d4fcff');
    line('M-18 -44 Q-28 -36 -21 -23 M-20 -19 L-19 -17','#eeffff',3.2);
    oval(0,-52,19,4,'#82cce5',ink,2.3);
    oval(0,-52,16,2,'#608aca','#cffcff',2);
    glint(18,-46,5,'white');
  }
  function stereo() {
    box(-21,-44,42,20,5,null,ink,5); line('M-18 -44 H17','#8b91b8',2);
    box(-34,-39,68,38,5,fade(-39,0,'#ff9356','#eb5b4d','#aa3b54'),ink,3);
    line('M-29 -36 H27','#ffc772');
    for(const side of [-1,1]) at(19*side,-18,()=>{
      oval(0,0,11.4,11.4,'#394266',ink,2);
      oval(0,0,7.7,7.7,'#20213c','#656989',1.7);
      oval(0,0,3.5,3.5,'#a3a6c0',ink,1.2);
    });
    box(-7,-29,14,10,1,'#84ddcf',ink,1.8);
    line('M-4 -25 H4 M-1 -24 V-22',ink,1.3);
    gold(0,-11);
  }
  const items = {glass,mug,vase,plant,laptop,frame,bowl,clock,lamp,fish,stereo};
  window.drawProp = (ctx, kind) => {
    c=ctx;
    c.save(); c.lineCap=c.lineJoin='round';
    items[kind]?.();
    c.restore();
  };

  function woodgrain(x, y, width, strokes, spacing = 4) {
    for(let i=0;i<strokes;i++) {
      const length=width * (.08+(i*1.7134%1)*.23), dx=x+(i*.31267+.1)%1*(width-length);
      line('M'+dx+' '+(y+i*spacing)+' q'+length/2+' '+(i%2===0?2:-2)+' '+length+' 0',
        i%3===1?'#fbb37155':'#53264655',1.5);
    }
  }
  function top(w, marble = false) {
    box(1,0,w-2,17,4,marble?fade(0,17,'#fff0c6','#e8d0b6','#ad8d9b'):fade(0,17,'#ffbd71','#df895e','#934656'),ink,3.5);
    if (!marble) woodgrain(5,6,w-10,5,2);
    else for(let i=32;i<w-30;i+=65) line('M'+i+' 4 l-10 3 -3 5 m18 -8 l-4 3','#aa829254',1.9);
    box(5,2,w-10,3,1.5,marble?'#fffceb':'#ffdc96',null);
  }
  function bracket(w) {
    box(2,4,w-4,24,3,'#19153350',null);
    for(const x of [w*.17,w*.83]) at(x,15,()=>{
      art('M-15 0 H15 V7 Q6 9 4 21 H-4 Q-6 9 -15 7Z',fade(0,21,'#60334c','#a45c56'));
      gold(0,12,3.5);
    });
    top(w);
  }
  function legs(w, h, topY = 12) {
    for(const x of [30,w-30]) at(x,0,()=>{
      const length = h-topY;
      at(0,topY,()=>{
        art('M-12 0 H12 L7 '+length+' H-7Z',fade(0,length,'#743b52','#bc7259','#623450'),ink,3.4);
        line('M-6 9 L-3 '+(length-6),'#e6a66a77',2.4);
        box(-7.5,length-8,15,8,1,'#bd7951',ink,1.9);
      });
    });
  }
  function kitchenCounter(w, h) {
    box(19,h-26,w-38,26,3,'#243552',ink,3);
    box(10,10,w-20,h-23,4,fade(12,h,'#20707f','#43898e','#235678'),ink,3.5);
    const f=(w-36)/3;
    for(let i=0;i<3;i++) {
      const x=18+f*i;
      for (const [y,height] of [[24,35],[62,h-82]]) {
        box(x+1,y+1,f-4,height,4,'#17394e',ink,2);
        box(x+2,y,f-6,height-2,3,fade(y,y+height,'#4b9d98','#3f828c','#31677e'),null);
        if(y===24) {
          line('M'+(x+7)+' 28 h'+(f-18),'#90d4bd',1.4);
          box(x+f*.5-20,36,40,9,4,'#ae674f',ink,2);
          box(x+f*.5-19,36,38,5,2,brass,null);
        } else {
          box(x+10,y+10,f-23,height-20,3,'#266478','#1d405e',2);
          box(x+12,y+14,f-27,height-26,3,fade(y,y+height,'#306d80','#38848a','#285573'),null);
          line('M'+(x+10)+' '+(y+height-8)+' h'+(f-24),'#5bb2ac',1.5);
          gold(x+(i===2?19:f-22),81,6);
        }
      }
    }
    box(10,12,w-20,12,1,'#17284d77',null);
    at(w-78,36,()=>{
      art('M-21 0 H21 L24 80 Q2 78 -24 81Z',fade(0,79,'#c17a7d','#f0c5b9','#d59594'),ink,2);
      line('M-13 2 L-14 78 M-8 2 L-9 78 M10 2 L12 78 M16 2 L18 78 M-22 72 L21 70 M-22 67 L21 65','#ce5860',2.7);
      line('M-18 1 H16','#fff3ce',2.5);
    });
    top(w,true);
  }
  function dining(w,h) {
    legs(w,h);
    box(13,10,w-26,29,4,fade(10,40,'#762d4f','#b36154'),ink,3);
    woodgrain(50,22,w-100,4,3);
    line('M18 34 H'+(w-18),'#da835d');
    top(w);
    at(w*.6,1,()=>{
      art('M-34 0 H34 V63 L.5 88 L-34 63Z',fade(0,86,'#fff0c9','#d99b93','#c07783'),plum,2.5);
      line('M-26 1 V58 L0 77 L26 58 V1 M-31 61 L0 83 L31 61','#955275',2.8);
      at(0,40,sprig,.4,1.5,1.5);
      line('M-31 2 H30',cream,2.4);
      line('M0 86 V95','#f3ac6c',4);
    });
  }
  function cabinet(w,h,kind) {
    legs(w,h,h-39);
    const body=h-40;
    box(8,7,w-16,body,7,fade(10,body,'#833e52','#b35954','#803751'),ink,3.5);
    box(16,19,w-32,body-21,3,fade(19,body,'#261636','#59304b'),ink,2);
    if (kind==='cabinet') {
      const len = (w-36)*.5;
      for(let i=0;i<2;i++) at(18+len*i,21,()=>{
        box(0,0,len-2,body-25,3,fade(0,body-25,'#c56e57','#8c4358'),plum,2);
        woodgrain(4,4,len-10,13,4.4);
        for(let j=0;j<3;j++) {
          line('M'+(5+j*16)+' 8 l20 21 -20 21 M'+(42+j*16)+' 8 l20 21 -20 21','#e9946266',2.1);
        }
        gold(i?14:len-16,30,6);
      });
    } else if(kind==='console') {
      const colors=['#99405c','#d0825e','#679d9c','#ca914e','#555487','#eee0a9','#564775'];
      for(let i=0;i<14;i++){
        const x=23+i*6, height=55+(i*5)%7;
        at(x,body-5,()=>{
          box(0,-height,6,height,1,colors[i%7],ink,1.4);
          box(1,-height+7,4,3,1,'#ffe6a882',null);
        },i>10?.18:0);
      }
      box(w-104,20,87,body-23,2,fade(20,body,'#ce7854','#984a50'),plum);
      for(let i=0;i<9;i++)
        box(w-93+i*8,30,4,body-42,2,'#59324b',null);
      gold(w-90,body*.56);
    } else {
      for(let i=0;i<3;i++) at(41-i*5,body-16-i*12,()=>{
        box(0,0,77-7*i,12,3,['#407890','#d48263','#a44561'][i],ink,1.8);
        line('M8 4 h'+(55-i*6)+' M8 8 h'+(55-i*6),'#f7cda6',2.3);
      });
      box(w-63,body-53,32,49,3,'#4a8890',ink,2);
      line('M'+(w-57)+' '+(body-45)+' h21 M'+(w-57)+' '+(body-18)+' h21','#88babb');
      box(17,19,w-34,39,3,fade(19,58,'#d7845a','#a45455'),plum,2.8);
      woodgrain(24,24,w-48,7,4);
      gold(w*.5,39,6);
    }
    box(11,14,w-22,10,2,'#2e163a7a',null);
    top(w);
  }
  function bedframe(w,h) {
    box(8,52,w-16,41,6,fade(52,92,'#703951','#b96657','#7f3b53'),ink,3.3);
    line('M12 83 H'+(w-14),'#dd8d62',3);
    woodgrain(15,68,w-30,7,2);
    box(5,0,w-10,69,17,fade(0,68,'#fff0d6','#cfc2d4','#867eae'),ink,3.4);
    box(9,7,w-18,54,14,null,'#ab95b3',1.9);
    for(let i=0;i<10;i++) {
      oval(28+46*i,34,4,4,'#a693b5');
      oval(29+46*i,35,2,2,'#f5dacf');
    }
    // The quilt hangs over the side, continuing the human's blanket when asleep.
    at(w*.5,0,()=>{
      art('M-96 1 H156 L162 91 Q106 108 27 95 Q-48 85 -104 95Z',fade(0,98,'#4c6ac0','#384d95','#283a78'),ink,2.8);
      art('M-96 1 H-71 Q-80 22 -80 65 L-81 91 L-104 95Z',fade(1,95,'#fff0d6','#ce9f9d'),plum,1.8);
      line('M-98 89 Q-44 79 27 89 Q103 101 157 86','#bd95a0',3);
      for(let j=0;j<2;j++) for(let i=0;i<5;i++) {
        at(-47+i*43+j*11,24+j*38,()=>{
          if((i+j)%3===0) art('M-1 -9 Q-8 2 7 5 C-2 14 -15 -3 -1 -9','#ffc988',null);
          else glint(0,0,7,'#ffc988');
          glint(14,-9,3,'#b7d4f7');
        });
      }
      art('M-56 1 Q-63 30 -52 83 L-50 1 M83 1 Q70 31 73 92 L90 1 M121 1 Q119 35 138 92 L130 1','#22174936',null);
    });
    for(const side of [-1,1]) at(side>0?18:w-18,0,()=>{
      box(-13,2,26,h-2,5,fade(2,h,'#f5a965','#b96550','#843e4f','#4a2a46'),ink,3.7);
      box(-10,5,5,h-26,2,'#f9bd7566',null);
      box(-16,7,32,9,4,'#c26e51',ink,2.2);
      gold(0,46,6);
    });
  }
  window.drawPlatform = (ctx, p) => {
    c=ctx;
    const {x,right,y,kind}=p, w=right-x, h=570-y;
    c.save(); c.translate(x,y); c.lineCap=c.lineJoin='round';
    if(kind!=='shelf') oval(w/2,h+1,w*.56,9,'#150f376d');
    switch(kind){
      case 'shelf': bracket(w); break;
      case 'counter': kitchenCounter(w,h); break;
      case 'table': dining(w,h); break;
      case 'bed': bedframe(w,h); break;
      default: cabinet(w,h,kind);
    }
    c.restore();
  };
})();
