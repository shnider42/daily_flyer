// Each boy has one jersey, regardless of how many positions he plays.
window.Kids = (() => {
  const ink = '#17152b';
  const common = {
    n:ink,k:'#422137',s:'#ac5150',r:'#ed885d',p:'#ffb976',f:'#ffdc9e',
    w:'#fff9df',i:'#acbfdb',a:'#544467',z:'#312e4e',u:'#676888',m:'#e56550',
    b:'#6e2e29',l:'#bb5027',t:'#e88238',o:'#ffbd5a'
  };
  const palettes = [
    {...common,h:'#351d2a',g:'#693133',y:'#a64a2b',Y:'#ed853e',
      D:'#152f71',B:'#1756b6',C:'#2486f4',L:'#64ccff'},
    {...common,h:'#542136',g:'#a23f2b',y:'#e47a33',Y:'#ffbf59',
      D:'#801e3a',B:'#bd2c39',C:'#f0473c',L:'#ff8a56'}
  ];

  // The portraits look in toward the scoreboard.
  const faces = [[
    '.........nnn....nn........',
    '......nnngggnnnnggn..nn...',
    '....nngYYYYyyggyyggnngn...',
    '...ngYyyyyyyYyyyyyygygn...',
    '..ngyyggggyyyyyggyyyyygn..',
    '.nggyggyygggyyyggyyyygggn.',
    '.nhggyyyyygggyyghggyyggn..',
    '.nhggggggghgggyyghsgghgn..',
    '.nhhggggghrhhggghrfrhhhn..',
    '.nhghhggsrpffhhhhfffffgn..',
    '..nhhghhsppffppffffkkfpn..',
    '..nhhhhhrpkkkkkpffpppppn..',
    '..nrrhhgrppppppfffwnnfpn..',
    '.nrfprhhrppwwnnfffwnnfpn..',
    '.nrssrghrppwwnnffpprffprn.',
    '..nrrpgrrpfwwnnfffffpppsn.',
    '...nsshrppppppffpppppppn..',
    '....nnhsrrmmmpppknwwwpn...',
    '......nsrrrppppppkkkpn....',
    '.....nDnsrrpppppppppn.....',
    '...nnLBDnssrrrrrrrrn......',
    '..nLLCCBwnkssssnnnnBn.....',
    '.nLCCCCCBiwinnwiBCBLCn....',
    'nLwwiCCCCBBwwBBCBCBCBCn...',
    'nCBBCwwiCCCBBCBCBCBBiwn...',
    'niwwBCCCCCBCBCCCCBBwCBn...'
  ],[
    '.......nn....nnn..........',
    '....nnnggnnnnYYynn..nn....',
    '...ngYyyYYYYyyYYyynnyn....',
    '..ngyyyYYyyYyyyyYYyYYyn...',
    '..ngyygyyygYYygyyyyyyyn...',
    '.ngyygygYYyygggyygYyyggn..',
    'ngggyggyygygpgyyyggyyyyn..',
    'nhggggygggyrfpgghrggyygn..',
    '.nhgyyggghrfffrhfffsggn...',
    '.nhgyghghrpfffffffffshn...',
    'nhhggghhspffkkkfffkkkfpn..',
    '.nhghygsrpkkppffffppffpn..',
    '..nrrhggrppfffffffwwnnpn..',
    '.nrfrhhhrpfwwnnfffwwnnpn..',
    '.nrssrghrpfwwnnffpprfprn..',
    '..nrrrghrffwwnnffpppppsn..',
    '...nssgrrppppppffffpsppn..',
    '....nnhsrpspsppkkkwwkpn...',
    '.....nnssrrppppkwwwkpn....',
    '....nDBnssrrpppppkkpn.....',
    '...nCLBDnssrrrrrrrrn......',
    '..nLLCCBwnkssssnnnnBn.....',
    '.nLCCCCCBiwinnwiBCBLCn....',
    'nLwwiCCCCBBwwBBCBCBCBCn...',
    'nCBBCwwiCCCBBCBCBCBBiwn...',
    'niwwBCCCCCBCBCCCCBBwCBn...'
  ]];
  const heads = [[
    '.....nnn..nn...',
    '...nnYYynnygnn.',
    '..nyyyyyyyyygn.',
    '.ngyyggyyggyygn',
    'nhgygggghggyggn',
    'nhggghhprhhghn.',
    'nhhghrpfkkpfkn.',
    'nrrhhrpfppfppn.',
    'npshhrpwnfpwnn.',
    '.nrgrrpwnfpwnn.',
    '..nhsrppppffpn.',
    '....nsrrppkkn..',
    '.....nnssrrn...',
  ],[
    '....nn...nnn...',
    '..nnyynnnYYynn.',
    '.ngYyyyyyyYyyn.',
    'ngygygyyYygyygn',
    'nggygggyygygggn',
    '.ngyggyrghprgn.',
    'nhgggrpfffffpn.',
    '.nrghrpkkfpknn.',
    'npshgrfwnffwnn.',
    '.nrggrfwnffwnn.',
    '..nhrrppppfppn.',
    '...nssrrpkwwn..',
    '.....nnssrrn...',
  ]];
  const back = [
    'nhgggghggggghn.',
    'nhhgggggggghhn.',
    'nrhhhggggghhhn.',
    'npshhhhhghhhrn.',
    '.nrghhhhhhhrrn.',
    '..nhghhhhhhhn..',
    '...nnhhhhghn...',
    '.....nnssrn....'
  ];
  const shirt = [
    '..nnnnnnnnn..',
    '.nLCCnnnnCLn.',
    'nLCCCiwiiCCBn',
    'nCCBBCCBCCCDn',
    'nBCCBCCCBCBDn',
    'nBCCCCCCCBCDn',
    'nBCBCCCCBCBDn',
    'nDBBCBCCBBBDn',
    '.nDDBBBBBBDn.',
    '.nnnnnnnnnnn.'
  ];
  const nums = [
    ['.w..www','ww....w','.w..www','.w..w..','www.www'],
    ['www.www','w.w.w.w','www.w.w','w.w.w.w','www.www']
  ];
  const reversed = nums.map(glyph => glyph.map(row => [...row].reverse().join('')));
  const boot = [
    'nzzzun.',
    'nuuazn.',
    'nzzzzn.',
    '.niwn..',
    '.nBCn..',
    'nCBwwn.',
    'niwwwwn',
    '.nnnnn.'
  ];
  const liftedBoot = [
    '..nzzzn.',
    '.nzuzun.',
    'nnizzzn.',
    'nCBwnn..',
    'nwwnn...',
    '.niwn...',
    '..nnn...'
  ];
  const arm = [
    '.nnnn.',
    'nLLCCn',
    'nCCCBn',
    'nwiwwn',
    'nBBDDn',
    '.nnnn.'
  ];
  const hand = ['.nnn.','nrfpn','nsppn','.nsrn.','..nn.'];
  const tucked = [
    '.....nnnnn',
    '...nntttbn',
    '..nttwoown',
    '.nwtwtllwn',
    'nlwwllbbn.',
    'nbllbbnn..',
    'nnnnnn....'
  ];
  const pigskin = [
    '...nnnnn...',
    '.nnttttlnn.',
    'ntwloooolwn',
    'nlwlwwwlwin',
    'nbwllllbwbn',
    '.nnbbbbbnn.',
    '...nnnnn...'
  ];
  function stamp(c,p,rows,x,y) {
    for(let j=0;j<rows.length;j++) {
      const row=rows[j];
      for(let i=0;i<row.length;) {
        const v=row[i],a=i++;
        while(row[i]===v) i++;
        if(p[v]) {c.fillStyle=p[v];c.fillRect(x+a,y+j,i-a,1)}
      }
    }
  }
  function portrait(c,team,x,y,scale=1) {
    c.save();
    c.translate(Math.round(x)+(team?26*scale:0),Math.round(y));
    c.scale(team?-scale:scale,scale);
    stamp(c,palettes[team],faces[team],0,0);
    c.restore();
  }
  function football(c,x,y,angle=0,scale=1) {
    c.save();c.translate(Math.round(x),Math.round(y));c.scale(scale,scale);
    // Nearest-neighbor rotation keeps the laces crisp on small screens.
    const rx=Math.cos(angle),ry=Math.sin(angle);
    for(let j=-6;j<=6;j++) for(let i=-6;i<=6;i++) {
      const row=pigskin[3+Math.round(j*rx-i*ry)],px=row&&row[5+Math.round(i*rx+j*ry)];
      if(px) {c.fillStyle=common[px];c.fillRect(i,j,1,1)}
    }
    c.restore();
  }
  // Three throws in four have a loose spiral. Use the snap, never frame time,
  // for the wobble, spin rate and starting phase. Leave the flight path alone.
  function passPose(a,seed) {
    const bits=Math.imul(seed,0x9e3779b1)>>>0;
    const sample=bits/2**32,phase=(bits&255)*Math.PI/128;
    const wobble=sample<.75 ? .14+.20*sample : .025;
    const speed=3.2+((bits>>>8)&255)/255;
    const roll=a.elapsed*speed*2*Math.PI;
    const cone=phase+roll*.63;
    const bearing=Math.atan2(a.to.y-a.from.y,a.to.x-a.from.x);
    const pitch=.18*Math.cos(bearing)*Math.cos(Math.PI*a.elapsed/a.flight);
    return {angle:bearing-pitch+wobble*Math.sin(cone),roll:roll+phase+wobble*Math.cos(cone)};
  }
  function pass(c,x,y,a,seed) {
    const {angle,roll}=passPose(a,seed);
    const rx=Math.cos(angle),ry=Math.sin(angle),lace=Math.sin(roll),front=Math.cos(roll);
    const seam=front>0?lace:-lace,other=lace>0?-front:front;
    const cx=Math.round(x),cy=Math.round(y);
    // Sample the curved surface at the basement's native pixel resolution.
    // Only the seams and laces revolve, with the cream stripes fixed at the tips.
    for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++){
      const u=Math.abs(i*rx+j*ry),v=j*rx-i*ry;
      if((u/8.3)**2+(v/5.15)**2>1)continue;
      let color=ink;
      const r=3.85*Math.sqrt(Math.max(0,1-(u/7.1)**2));
      if(Math.abs(v)<r){
        color=j<-1?common.t:j>1?common.b:common.l;
        if(Math.abs(v-r*seam)<.46||Math.abs(v-r*other)<.4)color=common.b;
        if(u>4.25&&u<5.65)color=j>1?common.i:common.w;
        const stitch=Math.abs(u-2)<.58||u<.54;
        if(front>0&&u<3.3&&Math.abs(v-r*lace)<front*(stitch?1.7:.8))color=common.w;
      }
      c.fillStyle=color;c.fillRect(cx+i,cy+j,1,1);
    }
  }
  function draw(c,{team=0,x,y,dx=1,dy=0,run=0,t=0,ball=false,pose='stand'},scale=1) {
    const p=palettes[team];
    const diving=pose==='dive',down=pose==='fall',fling=pose==='throw',jump=pose==='cheer';
    const rear=!jump&&!down&&dy<-.45&&Math.abs(dy)>Math.abs(dx)*.75;
    const stride=Math.sin(t*16)*run;
    const lift=jump?Math.round(Math.abs(Math.sin(t*9))*5):Math.round(Math.abs(stride)*1.55);
    const paint=(rows,x,y)=>stamp(c,p,rows,x,y);
    c.save(); c.translate(Math.round(x),Math.round(y)); c.scale((dx<0?-1:1)*scale,scale);
    c.fillStyle='#190e2a4f';
    const width=diving||down?13:9;
    c.fillRect(-width+3,8,width*2-5,5);c.fillRect(-width,9,width*2+1,3);
    c.fillStyle='#190e2a65';c.fillRect(-width+2,9,width*2-3,3);

    if(diving||down) {
      c.translate(diving?-1:0,down?4:0);
      c.rotate(diving?Math.PI/2:-Math.PI/2);
    } else c.translate(0,-lift);
    const swing = Math.abs(stride);
    const spread = Math.round(swing*3);
    const lean = Math.round(run*1.1);
    if(spread) paint(['nzzzzzzzzzzn','nzauuzzzzazn','nnnnnnnnnnnn'],-6,4);
    for(let i=-1;i<=1;i+=2) {
      const step=i*stride;
      const legX=(i<0?-6:0)+(rear?0:i*spread);
      const legY=5-Math.round(Math.max(0,-step)*2)+(diving?i:0);
      paint(!rear&&i<0&&spread>=2?liftedBoot:boot,legX,legY);
    }
    const handOffsets=[];
    for(let side=-1;side<=1;side+=2) {
      const up=jump||diving||fling&&side<0;
      const sw=Math.round(stride*2);
      const tx=side*(up?9:7+sw);
      const ty=up?-8:side===-1&&ball?1:Math.round(4-swing*2);
      paint(arm, (side<0?-9:4)+(up||sw>0?side:0), up?-6:-2);
      handOffsets.push([tx-2,ty-1]);
    }
    paint(shirt,-6,-4);
    paint((dx<0?reversed:nums)[team],rear?-4:-3,-1);
    for(const [hx,hy] of handOffsets) paint(hand,hx,hy);
    const head=heads[team];
    const hx=fling?-8:-7+(rear?0:lean);
    const hy=-14+(!run&&!diving&&!down&&!jump&&Math.sin(t*3.6)>.65?1:0);
    if(rear) {paint(head.slice(0,5),hx,hy);paint(back,hx,hy+5)}
    else {
      paint(head,hx,hy);
      if(down||jump||(t+team*1.1)%4.5>4.36) paint(['pfppp','nnfnn'],hx+7,hy+8);
      if(jump) paint(['nwn','nmn'],hx+9,hy+10);
      if(down) paint(['nppn'],hx+9,hy+11);
    }
    if(ball) {
      if(diving) {
        paint(['.nnn.','nrppn','nrppn','nsprn','nnnnn'],6,-11);
        football(c,8,-13,Math.PI/2);
      }
      else if(fling) football(c,-9,-8,.7);
      else if(jump) football(c,-8,-10,.4);
      else {
        paint(tucked,-13,-2);
        paint(['nrppn','.nsrn','..nn.'],-11,3)
      }
    }
    c.restore();
  }
  return {draw,portrait,football,pass,passPose};
})();
