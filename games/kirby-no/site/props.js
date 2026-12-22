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
  // Glasshouse
  function leaf(x,y,t,s=1) {
    at(x,y,()=>{
      art('M0 0 Q-12 -9 0 -22 Q14 -12 0 0',fade(-21,0,'#b1ef79','#3ab680'),ink,1.8);
      line('M0 -1 Q-1 -6 1 -14','#1c786c',1.6);
    },t,s,s);
  }
  function sunflower(){
    line('M-2 -16Q8 -35 -3 -55',ink,6);
    line('M-2 -16Q8 -35 -3 -55','#83cb5d',2.5);
    leaf(2,-26,-1.03);leaf(2,-31,1.13);
    at(-2,-57,()=>{
      for (let i=0;i<12;i++) at(0,0,()=>{
        art('M-2 -6 Q-9 -15 0 -20 Q9 -14 2 -6',i%2?'#ffd136':'#ffac26',ink,1.65);
        line('M0 -17V-13','#fff18a',1.8);
      },i*Math.PI/6);
      oval(0,0,10,10,fade(-10,10,'#db7539','#673445'),ink);
      for(let i=0;i<7;i++) oval(6*Math.cos(i*.898),6*Math.sin(i*.898),1.3,1.3,'#ffd97b');
      oval(0,-.5,2.5,2.5,plum);
    });
    art('M-14 -20 H14 L11 -2 H-11Z',fade(-20,0,'#ae525f','#ff805c'));
    box(-16,-23,32,6,2,'#ffa468');
    line('M-11 -20H4 M-10 -8H10',cream,2);
  }
  function bonsai(){
    art('M-10 -12 Q10 -22 -6 -32 Q-15 -43 3 -52 Q-4 -41 4 -37 Q18 -24 6 -12Z',
      fade(-50,-12,'#b76d47','#733948','#cc8052'));
    line('M1 -28L-14 -34 M6 -22L16 -37',ink,5);
    line('M1 -29L-14 -35 M6 -23L16 -37','#cc7a49',2);
    function tuft(x,y,s,ang){
      at(x,y,()=>{
        art('M-18 2 Q-20 -5 -11 -7 Q-3 -18 7 -9 Q16 -10 17 -4 Q25 3 10 4 Q-2 8 -9 5 Q-18 6 -18 2Z',
          fade(-11,6,'#c2f585','#5dcb80','#177968'),ink,2.2);
        line('M-12 -3Q-8 -4 -6 -7T4 -7 M10 -5L12 -4','#d7fe96',2.3);
      },ang,s,s);
    }
    tuft(16,-37,.77,.15);tuft(-14,-35,.88,-.21);tuft(1,-47,1.05,-.05);
    art('M-24 -13H24L20 -4L17 -1H11L9 -4H-9L-11 -1H-17L-20 -4Z','#3888ad');
    box(-25,-17,50,6,2,'#6ed9d0',ink,2);
    line('M-20 -14 H-1M-14 -8 H14',cream,1.7);
  }
  function orchid(){
    line('M-2 -18 Q-18 -77 16 -66 M-4 -33Q4 -54 19 -48',ink,6);
    line('M-2 -18 Q-18 -77 16 -66 M-4 -33Q4 -54 19 -48','#71b767',2.5);
    leaf(2,-17,1.18,1.18);leaf(-1,-20,-1.13,1.11);leaf(1,-19,.37,.8);
    function bloom(x,y,s,a){
      at(x,y,()=>{
        art('M-3 7 C-20 11 -17 -5 -7 -4 Q-5 -17 5 -9 L7 -4 C20 -8 19 9 6 6 Q3 18 -3 7Z',
          fade(-10,10,'#fff0f6','#ff9add','#f64f9e'),ink,2.2);
        line('M-10 -1L-4 3 M11 -1L5 3 M0 -7V-3','#fff9ef',2.5);
        oval(0,4,5,4,'#b6247f');oval(0,1,3.2,3.2,brass);
      },a,s,s);
    }
    bloom(16,-48,.75,-.04);bloom(-11,-46,1,-.4);bloom(10,-67,1.04,.32);
    oval(-10,-68,4,5,'#ff95e2',ink);
    art('M-16 -24H16L12 -4Q0 2 -12 -4Z',fade(-24,0,'#8799ed','#fff9ec','#d1a9dc'));
    box(-18,-25,36,5,2,brass,ink,2);
    line('M-12 -8Q0 -4 12 -8','#854593',2.3);glint(0,-14,5,'#c1598a');
  }
  // Record store
  function vinyl(){
    oval(0,-29,27.5,27.5,'#1f193c',ink,2.5);
    oval(0,-29,26,26,null,'#b187cb',1.5);
    for(const a of [0,Math.PI])at(0,-29,()=>{
      art('M-24 -7 Q-20 -20 -7 -24 L0 0Z',fade(-24,1,'#a5d7ff','#6a67b7','#313166'),null);
      art('M-25 2L-25 -3L0 0Z','#f2c7ff',null);
      for(const r of [14,18,22]) oval(0,0,r,r,null,'#443e76a0',1.35);
    },a);
    oval(0,-29,12,12,'#ff5d92',ink,2);
    art('M-10 -32Q0 -44 10 -32Z','#ffcc6e',null);
    oval(0,-29,3,3,ink);
    line('M-4 -23Q-1 -21 4 -23',cream,1.5);glint(-17,-45,5,'white');
  }
  function amp(){
    box(-13,-53,26,16,5,null,ink,5);line('M-11 -53H11','#e6abb9',2);
    box(-30,-46,60,45,5,fade(-46,0,'#ea7661','#9d3950'),ink,3);
    box(-26,-43,52,11,2,'#ffd88a',ink,2);
    for(let i=-2;i<=2;i++){
      oval(i*10,-37.5,3.5,3.5,i===2?'#d6293b':'#482647');
      oval(i*10-1,-39,1.2,1.2,cream);
    }
    box(-26,-30,52,25,2,fade(-30,-4,'#241e37','#665477'),ink,2);
    for(let i=-21;i<=21;i+=6)line('M'+i+' -27v19','#918598',1.6);
    art('M-7 -27H6L-1 -20H7L-7 -7L-3 -16H-10Z',brass,ink,1.6);
    for(const d of [-1,1])at(0,0,()=>{
      box(24,-47,7,9,2,'#accce1',ink,1.5);
      box(24,-10,7,9,2,'#accce1',ink,1.5);
    },0,d);
  }
  function guitar(){
    at(-3,-19,()=>{
      art('M-3 -28 Q-13 -25 -13 -34 Q-21 -27 -15 -17 Q-10 -11 -19 -6 C-31 4 -15 21 3 17 C20 16 25 2 15 -6 Q8 -11 14 -17 Q20 -24 14 -29 Q10 -22 3 -24Z',
        fade(-32,17,'#ffb069','#ff6554','#b72160'));
      art('M7 -21Q14 -21 10 -15Q3 -10 12 -4Q12 3 6 4L-2 -2V-16Z',cream,plum,1.5);
      box(-4,-58,8,45,1,'#985557',ink,2.5);
      for(let i=0;i<6;i++)line('M-3 '+(-49+i*6)+'h6','#ffd783',1.65);
      for(let i=0;i<3;i++)line('M-8 '+(-68+i*5)+'h16',ink,3.5);
      art('M-4 -54L-6 -71L6 -70L4 -54Z','#ff955b',ink,2);
      line('M-2 -66H2 M-2 -61H2',cream,1.6);
      box(-6,-13,12,5,1,'#55546c',ink,1.6);
      box(-7,0,14,5,1,'#9ebbc6',ink,1.6);
      line('M-1 -54V2 M1 -54V2','#fff7c6',.9);
      line('M-17 -3Q-22 5 -11 10','#ffbe92',2.5);
      line('M-14 -4Q-8 -13 -12 1Q-5 -6 -7 -2T-2 -1 M-14 3L-4 1',ink,1.3);
      gold(11,6,3.1);
    },.31,1,1.05);
  }
  // Aquarium
  function flutedShell(top,shadow,ray){
    art('M-7 -3L-21 -20Q-31 -29 -21 -33Q-19 -41 -11 -39Q-6 -46 0 -41Q7 -46 11 -39Q20 -41 21 -33Q30 -29 21 -20L7 -3Z',
      fade(-42,-3,top,shadow),ink,2.4);
    line('M-20 -31L-5 -7M-11 -37L-3 -7M0 -39V-7 M11 -37L3 -7M20 -31L5 -7',ray,2.8);
    box(-9,-8,18,7,3,top,ink,2);
  }
  function shell(){
    flutedShell('#ffedbe','#ff827f','#c8626e');
    line('M-15 -34L-9 -22M-5 -36L-3 -24 M5 -36L4 -28','#fff9ec',2.6);
  }
  function coral(){
    const stem='M-7 -10Q1 -19 -4 -34T-1 -56M-4 -34 Q-22 -34 -21 -49M-3 -21 Q15 -18 13 -49 M11 -31 Q24 -34 24 -42 M-6 -12Q-24 -14 -25 -27M-11 -36L-14 -55';
    line(stem,ink,10);line(stem,fade(-57,-10,'#ffc987','#ff6770','#dd2b6b'),6);
    line('M-21 -48L-19 -43 M0 -56L-4 -48 M13 -48L13 -42 M24 -42L22 -38 M-25 -27L-23 -23',cream,2.1);
    art('M-21 -2Q-23 -12 -12 -12Q-2 -20 6 -11Q21 -17 20 -2Z',fade(-13,-2,'#a6f6cf','#5993ac'));
    oval(-8,-8,4,2.5,'#defbc4');oval(11,-8,3,2,'#c3f6eb');
    box(-24,-6,48,5,2,'#8feae1',ink,2);
  }
  function pearl(){
    at(0,-10,()=>flutedShell('#d1ccff','#752d99','#9f6acd'),0,1.18,1.19);
    const pearlLight=c.createRadialGradient(-8,-35,3,0,-26,19);
    ['#fffffb','#fff2ca','#ffbee7','#899efc'].forEach((color,i)=>pearlLight.addColorStop(i/3,color));
    oval(0,-26,18,18,pearlLight,'#593781',2);
    oval(-6,-33,6,4.8,'#fff');oval(2,-37,2,2,'#fff');
    art('M-33 -20Q-6 -11 0 -16 Q6 -11 33 -20Q29 -6 21 -7Q15 2 6 -3Q0 2 -6 -3Q-17 1 -21 -7Q-29 -6 -33 -20Z',
      fade(-20,0,'#f9ecff','#6dc8fd','#965ee9'));
    line('M-24 -15L-18 -9 M-12 -13L-9 -6 M0 -13V-5M12 -13L9 -6M24 -15L18 -9','#5264bb',2.4);
    glint(14,-39,7,'#fff');glint(-11,-50,4,'#fff');
  }
  // Museum
  function bust(){
    const marble=fade(-66,-15,'#fffde3','#e0ebff','#9dadd7');
    box(-18,-12,36,10,2,marble);
    art('M-22 -12 Q-24 -23 -15 -26L-5 -33L-9 -44L-12 -55L10 -57L14 -37 Q15 -31 6 -31 V-28L21 -21L22 -12Z',marble);
    art('M-8 -38 Q-1 -30 8 -31L7 -27L-1 -21L-8 -24Z','#92a1ca',null);
    art('M-12 -37 Q-22 -39 -17 -48 Q-23 -56 -13 -59 Q-10 -70 -2 -64 Q5 -70 10 -62 Q20 -60 15 -51 Q6 -47 2 -54 Q3 -47 -5 -47 Q-12 -50 -9 -43Z',marble);
    line('M-13 -51Q-16 -56 -9 -56Q-9 -51 -5 -53 M2 -59Q7 -60 8 -56','#859abd',1.8);
    line('M8 -47H12M9 -44L12 -41L8 -40M7 -36H11','#52628b',1.8);
    art('M-7 -32Q-4 -23 19 -18L17 -12H-11L-16 -25Z','#f8f7ef',ink,1.8);
    line('M-11 -26L5 -15 M-15 -20L-9 -15 M-16 -6H13','#97a9ce',2);
    gold(-8,-26,4);
  }
  function urn(){
    for(const side of [-1,1])at(0,0,()=>{
      art('M10 -57 C30 -65 35 -37 13 -33L11 -40Q27 -50 11 -51Z','#df9763',ink,2);
    },0,side);
    art('M-10 -60H10 Q6 -47 18 -43 Q27 -38 17 -20 L9 -7H-9L-17 -20Q-27 -38 -18 -43 Q-6 -47 -10 -60Z',
      fade(-60,-4,'#a94430','#ffa75c','#f68755','#9d3f46'));
    box(-14,-65,28,6,2,brass);box(-13,-7,26,6,2,brass);
    art('M-18 -40Q0 -36 18 -40Q22 -34 18 -25Q0 -20 -18 -25Q-22 -34 -18 -40',plum,null);
    line('M-9 -53H9M-9 -49H9M-13 -18Q0 -15 13 -18',plum,3);
    for(let i=-1;i<=1;i++)at(i*12,-31-2*Math.abs(i),()=>{
      line('M-4 4V-4H4V1H0',brass,2);
    });
    line('M-12 -62H5 M-16 -40L-18 -35',cream,2.5);
  }
  function crown(){
    art('M-25 -12 Q-30 -43 0 -43 Q30 -43 25 -12Z',fade(-43,-12,'#ff728d','#950958'));
    const metal=fade(-46,-2,'#fff2a9','#ffbd37','#e3722d');
    art('M-22 -10 L-29 -41 Q-9 -13 0 -48 Q9 -13 29 -41 L22 -10Z',metal);
    for(const d of [-1,0,1]) gold(28*d,d?-42:-48,4.4);
    box(-25,-13,50,11,4,metal);
    line('M-21 -10H20M-24 -30L-21 -21M2 -36L7 -29',cream,2.3);
    art('M-8 -24L0 -34L8 -24L0 -14Z','#42f0e3',plum,2);
    art('M0 -31L6 -24L0 -17Z','#2577c4',null);
    for(const side of [-1,1]){
      oval(16*side,-21,3.1,4,'#ff447c',plum,1.6);
      for(let i=1;i<=3;i++)oval(6*side*i,-6,1.6,1.6,plum);
    }
    glint(-3,-29,5,'white');glint(21,-13,6,'white');
  }
  // Observatory
  function rocket(){
    for(const side of [-1,1])at(0,0,()=>{
      art('M10 -35 Q26 -26 23 -2L16 -2L8 -18Z',fade(-32,0,'#ff885e','#b91b41'));
      line('M17 -23L20 -12','#ffae8c',2);
    },0,side);
    box(-9,-14,18,11,2,'#6981ce');
    art('M0 -76 C-18 -63 -18 -28 -11 -13H11 C18 -28 18 -63 0 -76Z',
      fade(-70,-12,'#aecfee','#fff9eb','#b6e2fd'));
    art('M0 -76 Q8 -69 11 -56 Q0 -53 -11 -56 Q-8 -69 0 -76Z','#fc5e57',ink,2);
    line('M-13 -23Q0 -20 13 -23','#ef4751',6);
    oval(0,-41,10,10,brass,ink,2.4);oval(0,-41,6.5,6.5,'#377cb7',ink,1.8);
    oval(-2,-43,2.6,2.2,'#a3feff');
    line('M-3 -69L-6 -62M-10 -35L-9 -26 M-5 -8H2',cream,2.4);
  }
  function telescope(){
    line('M-18 -3L0 -34L18 -3M0 -30V-3',ink,7);
    line('M-18 -3L0 -34L18 -3M0 -30V-3','#e79652',3);
    line('M-9 -18H9','#9161a2',2.8);
    at(0,-41,()=>{
      box(-34,-5,24,10,1,'#9368a2');
      box(-35,-8,6,16,2,brass);
      box(-21,-10,45,20,3,fade(-10,10,'#fff3bf','#ffb953','#aa5d41'));
      box(18,-14,11,28,3,fade(-14,14,'#7998e5','#334b91'));
      oval(29,0,4,13,'#68edfe',ink,2);oval(29,-6,1.7,4,'white');
      line('M-17 -8V8M12 -8V8',plum,2.8);line('M-12 -6H7',cream,2.4);
      glint(0,0,5,'#733979');
    },-.56,.96,1);
    gold(0,-30,6);
  }
  function saturn(){
    box(-4,-23,8,19,2,brass);box(-17,-7,34,6,2,'#fdb45d');
    at(0,-41,()=>{
      oval(0,0,37,10,null,ink,9);oval(0,0,37,10,null,'#ffc978',5);
      oval(0,0,25,25,fade(-25,25,'#fff7ac','#f89491','#9145c8'),ink,2.8);
      line('M-19 -13 Q0 -6 19 -13','#ffd77f',5);
      line('M-22 -5Q0 2 22 -5 M-16 16Q0 22 16 16','#a85991',2.8);
      line('M-17 -15L-10 -20',cream,2.7);
      line('M-37 0C-37 14 37 14 37 0',ink,9);
      line('M-37 0C-37 14 37 14 37 0','#ffce6a',5);
      line('M-33 3Q-22 9 4 9',cream,2.3);
    },-.36,.97,1);
    glint(21,-63,7,'#f8ffff');glint(28,-56,3,cream);
  }
  // Clocktower
  function dial(r){
    oval(0,0,r,r,'#fff4d7',plum,2);
    for(let i=0;i<12;i++){
      const s=i%3?1:1.75;
      oval(Math.sin(i*Math.PI/6)*r*.8,Math.cos(i*Math.PI/6)*r*.8,s,s,plum);
    }
    line('M0 -'+r*.62+' V0 L'+r*.5+' '+r*.14,ink,2.5);
    oval(0,0,2.5,2.5,'#cc5144');
  }
  function watch(){
    oval(0,-53,7,7,null,ink,6);oval(0,-53,7,7,null,brass,2.6);
    box(-5,-52,10,9,2,'#eb8a42',ink,2);
    oval(0,-24,22,22,fade(-46,-2,'#ffe695','#eba23a','#b8563c'),ink,2.5);
    at(0,-24,()=>dial(17));
    line('M-13 -40Q-8 -44 1 -44 M-9 -11L12 -34','#fffcf1a1',2.7);
    glint(-16,-36,6,'white');
  }
  function bell(){
    oval(0,-52,7,7,null,ink,7);oval(0,-52,7,7,null,brass,3);
    oval(0,-8,7,7,'#bd6255',ink);
    art('M-26 -9L-26 -14 C-13 -23 -26 -48 0 -49 C26 -48 13 -23 26 -14L26 -9Z',
      fade(-50,-9,'#ffeca2','#efad3a','#b86427','#ffce54'));
    line('M-14 -39Q0 -35 14 -39M-20 -22Q0 -19 20 -22','#994740',2.8);
    line('M-11 -34L-13 -25 M-10 -43L-4 -46',cream,3.4);
    box(-28,-16,56,8,3,brass,ink,2.3);
    line('M-24 -13H9',cream,2.6);glint(2,-29,6,'#ffe883');
  }
  function cuckoo(){
    line('M-12 -32V-9 M0 -32V-9 M12 -32V-18',ink,3);
    oval(-12,-11,3.4,7,'#b97141',ink);oval(12,-17,3.4,7,'#b97141',ink);
    gold(0,-8,7);
    art('M-22 -23V-58L0 -80L22 -58V-23Z',fade(-70,-25,'#d05d4a','#ffb663','#9a4741'));
    box(-26,-25,52,6,2,'#f79d4a');
    art('M-31 -59L0 -86L31 -59L26 -53L0 -75L-26 -53Z','#ca374f');
    line('M-26 -59L0 -81L25 -59','#ff9671',2);
    art('M-9 -55V-60Q-9 -71 0 -71 Q9 -71 9 -60V-55Z',plum,ink,1.7);
    oval(-1,-60,6,5.3,'#68ded3');
    art('M4 -63L11 -60L4 -58Z',brass,null);oval(1,-62,1.4,1.4,ink);
    at(0,-39,()=>dial(13));
    for(const d of [-1,1]){glint(17*d,-48,5,cream);glint(17*d,-31,3,brass)}
  }
  function duck(){
    // A little bath toy with a raised tail and a two-piece bill.
    art('M-16 -27 C-33 -44 -10 -62 3 -48 Q13 -38 4 -28 Q16 -22 26 -32 C31 -9 18 0 0 -1 C-23 2 -32 -14 -16 -27Z',
      fade(-51,-1,'#fff682','#ffdb27','#ffa622'),ink,3);
    art('M-17 -37 Q-24 -35 -29 -37 Q-31 -31 -22 -30 Q-23 -25 -15 -27 Q-9 -28 -10 -35Z','#ff712d',ink,2);
    line('M-25 -31Q-19 -31 -17 -32','#ac3722',1.6);
    oval(-8,-39,3.8,4.3,ink);oval(-9,-40.5,1.3,1.3,'white');
    oval(-6,-32,3.8,2.1,'#fda04a');
    art('M-8 -16 Q-4 -23 6 -20 Q14 -19 18 -23 Q16 -9 1 -8 Q-9 -8 -8 -16Z',
      fade(-21,-6,'#fff586','#ffbe24'),'#d58022',1.8);
    line('M-13 -45Q-8 -49 -4 -47M-4 -16Q-1 -19 3 -17','#fffacc',2.4);
  }
  function soda(){
    box(-13,-45,26,43,5,fade(-45,-2,'#fdc28e','#da595f','#aa415c'),ink,2.6);
    for(const y of [-45,-3])oval(0,y,12.5,3.1,'#c4d0db',ink,2);
    line('M-10 -45H2','#67566b',2);
    at(0,-25,()=>{
      oval(0,0,11.6,7.5,cream);
      c.fillStyle='#b23247';c.textAlign='center';c.textBaseline='middle';
      c.font='900 italic 9px Nunito, sans-serif';c.fillText('FIZZ',0,1)
    },-.19);
    sheen(-10,2,-40,6);oval(6,-11,2,2,brass);
  }
  const items = {glass,mug,vase,plant,laptop,frame,bowl,clock,lamp,fish,stereo,duck,soda,
    sunflower,bonsai,orchid,vinyl,amp,guitar,shell,coral,pearl,bust,urn,crown,
    rocket,telescope,saturn,watch,bell,cuckoo};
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
  // A bright top edge is the shared landing line across all six venues.
  const trim = {
    2:['#baff99','#4bb986','#155b61'], 3:['#ffbde5','#f14d9d','#3b286f'],
    4:['#baffff','#40bfdc','#135798'], 5:['#fff3ca','#f5bd70','#a05348'],
    6:['#dedaff','#948afa','#3c3878'], 7:['#fff0a9','#f7aa46','#963f33']
  };
  function venueShelf(w,n) {
    const [lit,mid,dark]=trim[n];
    box(4,6,w-8,19,5,'#11103666',null);
    for(const side of [-1,1])at(side<0?28:w-28,15,()=>{
      switch(n){
        case 2:
          line('M-16 -4 Q-21 8 -8 18Q-3 27 -6 34','#225051',4);
          leaf(-9,16,.8,.83);leaf(-11,15,-1.77,.77);
          leaf(-7,22,2.23,.81);leaf(-6,29,-2.83,.58);
          at(-11,14,sprig,.21,.72,.72);
          break;
        case 3:
          art('M-23 0L-15 14H16L24 0Z',dark);
          oval(0,5,11,11,ink,'#9789de',1.8);
          oval(0,5,6,6,plum,mid,2);oval(0,5,2.5,2.5,lit);
          break;
        case 4:
          art('M-19 0Q-16 16 0 17Q16 16 19 0Z',fade(0,18,mid,dark));
          oval(0,3,8.5,8.5,'#ffd687',ink);oval(0,3,5.8,5.8,dark,ink,1.5);
          oval(-1,4,3.4,2.5,mid);oval(1,1,2,2,lit);
          break;
        case 5:
          art('M-13 0H13L7 20H-7Z',fade(0,20,'#b66c53','#ffdfa3'));
          box(-17,0,34,8,2,brass,ink,2);
          line('M-5 9L-4 17 M0 9V17M5 9L4 17',dark,1.8);
          box(-9,18,18,4,1,brass,ink,1.7);break;
        case 6:
          art('M-23 0H23L0 20Z',dark);
          oval(0,3,12,11,'#6654ae',ink);
          glint(0,5,8,cream);glint(9,17,2.8,lit);glint(-13,11,3.4,brass);
          break;
        case 7:
          at(0,6,()=>{
            for(let j=0;j<10;j++)at(0,0,()=>box(-3,9,6,7,.7,mid,ink,1.5),j*Math.PI/5);
            oval(0,0,12,12,mid,ink);oval(0,0,8,8,dark,ink);
            gold(0,0,4);
          });break;
      }
    },0,-side);
    box(1,0,w-2,17,4,fade(0,17,lit,mid,dark),ink,3.5);
    box(4,2,w-8,3,1.5,lit,null);
    box(5,7,w-10,7,2,dark,null);
    if(n===3){
      for(let i=0,x=10;x<w-12;x+=8,i++){
        const h=[4,3,6,2,4,6,5][i%7];box(x,13-h,5,h,1,i%4<2?lit:'#69f6ef',null);
      }
    } else if(n===4){
      for(let x=10;x<w-16;x+=16)at(x,10,()=>line('M0 1Q4 -3 8 0T16 0',mid,2));
    } else if(n===5){
      for(let x=10;x<w-20;x+=16)at(x,8,()=>line('M0 5V0H9V4H5M13 0V5',lit,1.5));
    } else {
      for(let x=14;x<w-8;x+=24){
        if(n===6){glint(x,10.5,4,cream);oval(x+9,10,1.1,1.1,lit)}
        else if(n===7){oval(x,10.5,2.4,2.4,brass,plum,1);oval(x-.6,10,1,1,cream)}
        else at(x,10,()=>line('M-4 0L0 2L4 0 M0 2V-2',mid,2))
      }
    }
  }
  function venueTop(w,n) {
    const [lit,mid,dark]=trim[n];
    box(1,0,w-2,17,4,fade(0,17,lit,mid,dark),ink,3.5);
    box(5,2,w-10,3,1.5,lit,null);
    line('M6 12H'+(w-6),dark,3);
    for(const x of [11,w-11])oval(x,10,2.4,2.4,lit,ink,1.2);
  }
  function displayTable(w,h,n){
    const [lit,mid,dark]=trim[n];
    const metal=fade(17,h-3,dark,mid,dark);
    for(const x of [35,w-35])at(x,0,()=>{
      if(n===5){
        box(-17,22,34,h-30,3,fade(29,h,'#c09377','#fff1cd','#de9b63'),ink,3);
        for(let i=-1;i<2;i++)line('M'+(i*9)+' 52V'+(h-22),'#a96248',3);
        for(const y of [34,h-17])box(-23,y,46,10,2,brass,ink,2.6);
        box(-27,h-9,54,9,2,'#fff1d1',ink,3);
      }else{
        box(-10,16,20,h-16,4,metal,ink,3.4);
        box(-6,44,4,h-51,2,'#fffde259',null);
        for(const y of [34,h-17])box(-12,y,24,8,2,n===3?'#55effd':brass,ink,2.1);
      }
    });
    box(13,12,w-26,24,4,dark,ink,3);
    for(let i=0;i<9;i++)at(43+(w-86)*i/8,25,()=>{
      if(n===2)line('M-10 -3Q-4 7 0 1Q4 7 10 -3',mid,3);
      if(n===3)for(let j=-2;j<=2;j++)box(6*j-1,-4+Math.abs(j),3,9-2*Math.abs(j),1,j%2?lit:'#67f2ec',null);
      if(n===4)line('M-17 0Q-9 -7 0 0T17 0',mid,3.5);
      if(n===5)art('M-8 0L0 -5L8 0L0 5Z',brass,null);
      if(n===6){glint(0,0,6,cream);glint(11,-3,2.6,mid)}
      if(n===7)gold(0,0,4.4);
    });
    if(n===2){
      box(23,h-45,w-46,11,2,'#96615a',ink,2.6);
      for(let i=0;i<4;i++)at(87+i*58,h-45,()=>{
        for(let j=-1;j<=1;j++)leaf(0,-21,.92*j,1.35+(i%2?j:-j)*.34);
        art('M-16 -25H16L11 -1H-11Z',fade(-24,0,'#d5815d','#8e3d42'));
        box(-18,-27,36,6,2,'#ff9a6d',ink,2);
      });
    }else if(n===3){
      box(33,44,w-66,h-68,3,'#341d47',ink,3);
      for(let i=0;i<3;i++)at(87+(w-174)*i/2,h-39,()=>{
        for(let j=-1;j<=1;j++)at(j*16,0,()=>{
          box(-25,-65,50,60,1,['#73568d','#933258','#736b8c','#235578'][(i+j+1)%4],ink,1.7);
          oval(0,-39,18,18,'#342843',ink,1.5);
          oval(0,-39,6,6,['#e4747a','#71c3bc','#fad874'][i]);
        },j*.15);
      });
      box(23,h-61,w-46,44,4,fade(h-61,h-17,'#5b427c','#35215e'),ink,2.5);
      for(let x=36;x<w-38;x+=13)box(x,h-56,7,33,2,'#2a1846',null);
      line('M32 '+(h-59)+'h'+(w-64),mid,2.2);
    }else if(n===4){
      box(28,39,w-56,h-46,9,fade(36,h,'#205991','#1b3670'),ink,3);
      for(const x of [95,w-95])at(x,99,()=>{
        oval(0,0,44,44,'#e5a260',ink,3);
        oval(0,0,34,34,fade(-35,35,'#5bd4d1','#296bb8'),ink,3);
        for(let j=0;j<8;j++)oval(39*Math.sin(j*.785),39*Math.cos(j*.785),2.3,2.3,plum);
        art('M-20 1Q-11 -14 9 -4L19 -12L17 0L19 12L9 5Q-6 16 -20 1Z',dark,null);
        oval(-10,-1,2,2,lit);
        line('M-26 -8L-16 -19 M-14 -10L-9 -15','#ffffff99',4);
      });
    }else if(n===6){
      line('M41 39L101 '+(h-5)+' M'+(w-41)+' 39L'+(w-101)+' '+(h-5),ink,13);
      line('M41 39L101 '+(h-5)+' M'+(w-41)+' 39L'+(w-101)+' '+(h-5),mid,7);
      box(25,h-14,w-50,12,2,dark,ink,3);
      for(const x of [99,w-99])gold(x,h-9,6);
    }else if(n===7){
      for(const x of [93,w-93])at(x,34,()=>{
        line('M0 0V87',ink,9);line('M0 0V87',brass,4);
        oval(0,88,30,30,fade(57,119,'#ffe09d','#c87339'),ink,3);
        oval(0,88,23,23,'#cc7645',dark);gold(0,88,13);
      });
      box(25,h-14,w-50,12,2,dark,ink,3);
    }
    venueTop(w,n);
    at(w*.5,0,()=>{
      art('M-37 1H37V63L0 91L-37 63Z',fade(0,90,mid,dark),ink,2.5);
      line('M-31 3V60L0 83L31 60V3',lit,2);
      line('M-31 9H31',lit,2);
      if(n===2)at(0,42,sprig,.4,2.05,2.05);
      if(n===3){
        line('M-5 49V31L15 26V46 M-5 35L15 30',lit,4);
        oval(-12,50,8,6,lit);oval(8,46,8,6,lit);
      }
      if(n===4)at(0,61,shell,0,.74,.74);
      if(n===5){
        art('M-19 48L-18 25L-8 33Q0 29 8 33L18 25L19 48Q0 67 -19 48Z',ink,null);
        for(const x of [-8,8])oval(x,43,3,4,brass);
      }
      if(n===6){
        art('M3 23A19 19 0 1 0 17 51A17 17 0 0 1 3 23Z',brass,null);
        glint(10,33,8,cream);
      }
      if(n===7)at(0,41,()=>dial(18));
      gold(0,91,4);
    });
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
  function bedframe(w,h,apartment) {
    box(8,52,w-16,41,6,fade(52,92,'#703951','#b96657','#7f3b53'),ink,3.3);
    line('M12 83 H'+(w-14),'#dd8d62',3);
    woodgrain(15,68,w-30,7,2);
    box(5,0,w-10,69,17,fade(0,68,'#fff0d6','#cfc2d4','#867eae'),ink,3.4);
    box(9,7,w-18,54,14,null,'#ab95b3',1.9);
    for(let i=0;i<10;i++) {
      oval(28+46*i,34,4,4,'#a693b5');
      oval(29+46*i,35,2,2,'#f5dacf');
    }
    if(apartment){
      // The cream comforter and the loose striped throw at the foot of the bed.
      art('M6 9Q27 -7 63 0H429Q455 -4 483 8L477 115Q449 106 403 118T310 112T199 118T100 114T9 112Z',
        fade(2,118,'#fff1d0','#e6ccaf','#bc98a6'),ink,3);
      for(let j=0;j<5;j++){
        const y=11+j*21;
        line('M13 '+y+'q52 -9 105 0t105 0t116 0t138 0','#9066795c',3);
        line('M13 '+(y-2)+'q52 -9 105 0t105 0t116 0t138 0','#fff3c856',2);
      }
      for(let x=42;x<470;x+=44)line('M'+x+' 6q-10 25 0 50t0 54','#996d7a55',2.2);
      art('M22 1Q43 -5 81 0H366Q388 25 398 79Q341 64 289 80T163 74T31 81Z',
        fade(0,83,'#295369','#213552','#492040'),ink,3);
      for(const [y,color,width] of [[13,'#44817e',9],[24,'#81aca0',3],[38,'#22203b',10],[51,'#833559',11],[63,'#b3596d',3]]){
        line('M38 '+y+' Q97 '+(y-14)+' 163 '+y+'T287 '+y+'T380 '+y,color,width);
      }
      art('M62 0Q48 26 61 74L78 71L68 0 M174 0L167 76L190 80L179 0M299 0L289 78L312 75L306 0','#110e2c41',null);
      line('M27 3Q41 -3 80 2H366','#ffedbd',3);
    }else at(w*.5,0,()=>{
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
    // Both landing surfaces are painted as part of the room.
    if(p.kind==='sofa'||p.casing)return;
    c=ctx;
    const {x,right,y,kind}=p, w=right-x, h=570-y;
    c.save(); c.translate(x,y); c.lineCap=c.lineJoin='round';
    if(kind!=='shelf') oval(w/2,h+1,w*.56,9,'#150f376d');
    switch(kind){
      case 'shelf':
        if(trim[p.level]) venueShelf(w,p.level); else bracket(w);
        break;
      case 'counter': kitchenCounter(w,h); break;
      case 'table':
        if(trim[p.level]) displayTable(w,h,p.level); else dining(w,h);
        break;
      case 'bed': bedframe(w,h,p.level===1); break;
      default: cabinet(w,h,kind);if(trim[p.level]) venueTop(w,p.level);
    }
    c.restore();
  };
})();
