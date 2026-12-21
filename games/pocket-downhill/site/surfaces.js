// A single repeatable pavement tile per course. Road markings, kerbs and
// route guidance live in ribbon.js so their widths stay fixed at splits.
export const surfaces={
  dam:{base:[137,154,168],line:0xffda4f,rail:0xe74339,edge:0x657687,cap:0xfff5e3,shell:0x384755},
  bazaar:{base:[149,98,105],line:0xffcf88,rail:0xae624f,edge:0xcc8c6c,cap:0x42e1c7,shell:0x653841},
  glow:{base:[9,72,101],line:0x63fafc,rail:0x154971,edge:0x0c2a50,cap:0x42fbfa,shell:0x071d39},
  orchard:{base:[117,102,102],line:0xffefd5,rail:0xa56545,edge:0xdba774,cap:0xe9ba7e,shell:0x684438},
  storm:{base:[55,57,78],line:0xffda57,rail:0x637292,edge:0x535874,cap:0xb9d6f6,shell:0x21283c}
};

export function paint(id,c,rand){
  const tau=Math.PI*2;
  function poly(x,y,r,steps,squash=1,inner=1){
    c.beginPath();
    for(let i=0;i<steps;i++){
      const a=i*tau/steps,d=r*(i%2?inner:1);
      c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d*squash);
    }
    c.closePath();
  }
  function tracks(tone){
    for(const x of [107,176,336,405]){
      const fill=c.createLinearGradient(x-29,0,x+29,0);
      fill.addColorStop(0,'transparent');
      fill.addColorStop(.5,tone);
      fill.addColorStop(1,'transparent');
      c.fillStyle=fill;c.fillRect(x-29,0,58,512);
    }
  }
  if(id==='dam'){
    tracks('#23364d28');
    // Brushed concrete, sawn expansion joints and drainage slots.
    for(let i=0;i<780;i++){
      c.fillStyle=i%2?'#ebfffe14':'#20213110';
      c.fillRect(rand()*512,rand()*512,rand()*80,1);
    }
    for(const x of [161,349]){
      c.fillStyle='#0d2a453f';c.fillRect(x,0,1.75,512);
      c.fillStyle='#dfeaff55';c.fillRect(x+1.75,0,1.5,512);
    }
    for(const y of [38,294]){
      c.fillStyle='#374755';c.fillRect(0,y,512,3);
      c.fillStyle='#c1cdd6';c.fillRect(0,y+3,512,2);
      for(const x of [49,463]){
        c.fillStyle='#768898';c.fillRect(x-10,y-17,20,34);
        c.fillStyle='#324253';
        for(let j=-14;j<=14;j+=4)c.fillRect(x-8,y+j,16,2);
      }
    }
  }
  if(id==='bazaar'){
    // Staggered stone pavers with inlaid, eight-point zellige rosettes.
    for(let j=0;j<24;j++)for(let i=-1;i<12;i++){
      const x=(i+j%2*.5)*512/12,y=j*512/24;
      c.fillStyle=['#f7c39213','#ff8e6921','#4b344829','#ffc89b25'][rand()*4|0];
      c.fillRect(x,y,42.67,21.33);
      c.fillStyle='#4a243c46';c.fillRect(x,y,1.2,21.33);c.fillRect(x,y,42.67,1.1);
      c.fillStyle='#ffcc8c3b';c.fillRect(x+1,y+1,41,1);
    }
    c.lineWidth=1.3;
    for(const x of [37,475]){
      c.fillStyle='#413357';c.fillRect(x-13,0,26,512);
      c.fillStyle='#ffc36e';c.fillRect(x+13,0,2,512);c.fillRect(x-15,0,2,512);
      for(let j=0;j<16;j++){
        poly(x,j*32+16,12.7,4,1.18);
        c.fillStyle='#26a49e';c.fill();c.strokeStyle='#85efcc';c.stroke();
        poly(x,j*32+16,7,16,1,.56);
        c.fillStyle='#ffe5a3';c.fill();
      }
    }
    for(const [r,color] of [[57,'#59334a'],[54,'#ddb681'],[51,'#54415a'],[44,'#a86868'],[36,'#5f4059'],[24,'#328780'],[14,'#f8b57e'],[8,'#553249']]){
      poly(256,256,r,16,.85,.64);c.fillStyle=color;c.fill();
    }
    // Warm reflected pools of lantern light.
    for(const [x,y] of [[0,145],[512,367]]){
      const pool=c.createRadialGradient(x,y,0,x,y,140);
      pool.addColorStop(0,'#ffa43f77');pool.addColorStop(1,'#ffa43f00');
      c.fillStyle=pool;c.fillRect(0,0,512,512);
    }
  }
  if(id==='glow'){
    const bands=c.createLinearGradient(0,0,512,0);
    for(const [at,color] of [[0,'#54ffffb0'],[.13,'#1484b129'],[.48,'#0e224955'],[.86,'#2cbdd02c'],[1,'#6efaffad']])bands.addColorStop(at,color);
    c.fillStyle=bands;c.fillRect(0,0,512,512);
    c.lineWidth=1.5;
    // Depth seen through the honeycomb glass varies across the deck.
    for(let i=0;i<13;i++)for(let j=-1;j<=10;j++){
      const x=i*43.5,y=(j+i%2*.5)*51.2;
      poly(x,y,29.4,6);
      c.fillStyle=['#0a143335','#52d5ff18','#189bbc17','#08417422'][(i*7+j*j)%4];
      c.fill();c.strokeStyle='#4dfaff28';c.stroke();
    }
    for(const x of [45,467]){
      c.fillStyle='#8fffff90';c.fillRect(x,0,1.5,512);
      for(let y=0;y<512;y+=16)c.fillRect(x<256?x:x-8,y,8,2);
    }
    for(let i=0;i<190;i++){
      const x=rand()*512,y=rand()*512;
      poly(x,y,rand()*2.5+.7,8);
      c.lineWidth=.65;c.strokeStyle='#aaffff7d';c.stroke();
    }
  }
  if(id==='orchard'){
    tracks('#492d2827');
    // Gravel gathering along the shoulder and a few fallen petals.
    for(let i=0;i<840;i++){
      const x=rand()**2*43,y=rand()*512;
      c.fillStyle=i%4?'#e5b18361':'#37192777';c.fillRect(i%2?x:512-x,y,1+rand()*2,2);
    }
    for(let i=0;i<50;i++){
      const x=rand()**2*180,y=rand()*512;
      poly(i%2?x:512-x,y,1+rand()*2,4,.55);
      c.fillStyle=i%3?'#f3975d':'#ffc689';c.fill();
    }
  }
  if(id==='storm'){
    tracks('#19173277');
    // Broken reflections of open sky with ripples on the broadest slicks.
    for(let i=0;i<18;i++){
      const x=35+rand()*442,y=rand()*512,w=10+rand()*26,r=8+rand()*27;
      for(const dy of [-512,0,512]){
        c.beginPath();
        for(let j=0;j<28;j++){
          const a=tau*j/28,f=.85+.19*Math.sin(a*5+i)+.1*Math.cos(a*9);
          c.lineTo(x+Math.cos(a)*w*f,y+dy+Math.sin(a)*r*f);
        }
        c.closePath();c.fillStyle='#a8c8fd29';c.fill();
        c.lineWidth=.9;c.strokeStyle='#d1d9ff60';
        for(let j=1;j<=2;j++){
          c.beginPath();c.ellipse(x,y+dy,j*4,j*2.7,0,0,tau);c.stroke();
        }
      }
    }
    for(let i=0;i<1600;i++){
      c.fillStyle=i%8?'#accbff12':'#afcffc77';
      c.fillRect(rand()*512,rand()*512,2+rand()*12,.8);
    }
  }
}
