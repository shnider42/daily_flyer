import { GOAL_INSET, NET_DEPTH } from "./hockey-geometry.js";

// Static geometry for the cached 680 × 1080 ice plate. The arena turns 90° in
// landscape, so height then projects along -x. Skaters and the puck are drawn
// after this plate and stay visible all the way to the kick plate.
const W = 680, H = 1080, R = 85;
const mix = (a, b, t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];

function path(c, points) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
}
function face(c, points, color) {
  path(c, points);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function line(c, points, color, width) {
  path(c, points);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

// Seat rows follow the same corner centres as the kick plate. The bowl gets
// its own lower-resolution cache so zooming doesn't rebuild thousands of fans.
export const BOWL_PAD = 300;
export function drawBowl(c, home, rotated) {
  const [primary, accent] = home.colors;
  const ring = (gap, color, width) => {
    c.beginPath();
    c.roundRect(-gap,-gap,W+2*gap,H+2*gap,R+gap);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  };
  c.fillStyle = "#0d1d2b";
  c.fillRect(-BOWL_PAD,-BOWL_PAD,W+2*BOWL_PAD,H+2*BOWL_PAD);
  ring(140,"#081628",222);
  const palette = [primary, primary, primary, accent, "#7593ad", "#b7d1df",
    "#e2edf2","#384958","#20486b","#1d5a72","#0e2431"];
  const skin = ["#d1a67d","#ebc294","#8c5132","#b27853"];
  let seed = 1911;
  const random = n => {
    seed = (seed * 16807) % 2147483647;
    return seed % n;
  };
  const corners = [[W-R,R], [W-R,H-R], [R,H-R], [R,R]];
  const fan = (x,y,nx,ny,rise) => {
    const front = rotated ? -nx : -ny;
    const headX = x - (rotated ? rise : 0) - nx*2;
    const headY = y - (rotated ? 0 : rise) - ny*2;
    const jersey = palette[random(palette.length)], hair = random(4);
    // Shoulder and cap silhouettes overlap the seat in the next row.
    c.fillStyle = "#020b19";
    c.beginPath(); c.arc(x,y,8,0,Math.PI*2); c.fill();
    if (!random(14)) return;
    c.fillStyle = jersey;
    c.beginPath(); c.arc(x,y,7,0,Math.PI*2); c.fill();
    c.fillStyle = random(4) ? "#b0def34f" : accent;
    c.fillRect(x-5,y-3,10,2);
    c.fillStyle = skin[random(4)];
    c.beginPath(); c.arc(headX,headY,4.5,0,Math.PI*2); c.fill();
    c.fillStyle = hair === 0 ? jersey : hair === 1 ? "#584336" : "#121828";
    c.beginPath();
    c.arc(headX+nx*1.7,headY+ny*1.7,front > .2 ? 3.9 : 4.6,0,Math.PI*2);
    c.fill();
    if (hair === 0) {
      c.fillStyle = "#e7f5ff";
      c.fillRect(headX-3,headY-2,6,1);
    }
    if (!random(43)) {
      c.fillStyle = "#e0f6ff";
      c.fillRect(x+5,y+2,3,3);
    }
  };
  for (let row = 11; row >= 0; row--) {
    const gap = 64 + row*17 + (row >= 4 ? 28 : 0);
    const radius = R + gap;
    c.globalAlpha = (row < 4 ? .8 : .57) * Math.min(1,(12-row)/4);
    ring(gap,"#1e3c52",14);
    ring(gap+7,"#42627b",1);
    for (let i = 0; i < 4; i++) {
      const [x,y] = corners[i], [u,v] = corners[(i+1)%4];
      const facing = i * Math.PI / 2;
      for (const arc of [true,false]) {
        const length = arc ? radius * Math.PI/2 : Math.hypot(u-x,v-y);
        const count = Math.round(length/16);
        for (let seat=0;seat<count;seat++) {
          const t = (seat + .3 + row%2*.4)/count;
          const angle = arc ? facing - (1-t)*Math.PI/2 : facing;
          const nx = Math.cos(angle), ny = Math.sin(angle);
          const dx = x + (arc ? 0 : (u-x)*t) + nx*radius;
          const dy = y + (arc ? 0 : (v-y)*t) + ny*radius;
          // Divide sections with stepped aisles and footlights.
          if (!arc && Math.abs(t * (i%2 ? 2 : 3) % 1 - .5) < .068) {
            c.fillStyle = random(4) ? "#3d5468" : "#9eacb5";
            c.fillRect(dx-7,dy-7,14,14);
            continue;
          }
          fan(dx+random(3)-1,dy+random(3)-1,nx,ny,3+random(5));
        }
      }
    }
  }
  c.globalAlpha = 1;
  for (const [gap,color,width] of [
    [46,"#091a2a",20],[50,"#47607a",3],[54,"#8298a8",1],
    [137,"#030e19",28],[137,"#273f53",23],[137,primary,18],
    [128,accent,2],[145,accent,2],[126,"#9ec7e1",1]
  ]) ring(gap,color,width);
  // Team-coloured LED ribbon. Labels turn with the nearest sideline.
  for (const side of [-1,1]) for (const long of [false,true]) {
    c.save();
    c.translate(W/2 + (long ? side*(W/2+137) : 0), H/2 + (long ? 0 : side*(H/2+137)));
    c.rotate(long ? -Math.PI/2 : 0);
    if (!rotated && long && side < 0 || rotated && !long && side > 0) c.rotate(Math.PI);
    c.textAlign = "center";
    c.font = "italic 900 12px sans-serif";
    for (let i=long?-2:-1; i <= (long?2:1); i++) {
      const x = i*180;
      c.fillStyle = "#ffffffcc";
      c.fillText(i%2 ? "POCKET HOCKEY" : (home.name || home.short).toUpperCase(),x,4,132);
      for (let j=0; j<3; j++)
        face(c,[[x-99+j*7,6],[x-94+j*7,6],[x-87+j*7,-6],[x-92+j*7,-6]],accent);
    }
    c.restore();
  }
  ring(224,"#0d1d2b38",150);
  ring(258,"#0d1d2b72",82);
  ring(279,"#0d1d2bb0",40);
}

// Extrude a run of boards and glass from a shared set of curved panel edges.
// Taper the near wall outward to show the full ice surface at the kick plate.
function boards(c, rotated, home) {
  const corners = [[W - R,R],[W - R,H - R],[R,H - R],[R,R]];
  const panels = [];
  for (let i = 0; i < 4; i++) {
    const [x,y] = corners[i], [u,v] = corners[(i+1)%4];
    for (let j = 0; j < 16; j++) {
      const angle = (i - 1 + j / 16) * Math.PI / 2;
      panels.push([x, y, Math.cos(angle), Math.sin(angle), j % 4 === 0]);
    }
    const count = i % 2 ? 10 : 18;
    const nx = Math.cos(i * Math.PI / 2), ny = Math.sin(i * Math.PI / 2);
    for (let j = 0; j < count; j++) {
      const [cx, cy] = mix([x,y], [u,v], j / count);
      panels.push([cx, cy, nx, ny, true]);
    }
  }
  const ring = (gap, rise) => panels.map(([x,y,nx,ny]) => [
    x + nx * (R + gap) - (rotated ? rise : 0),
    y + ny * (R + gap) - (rotated ? 0 : rise),
  ]);
  const floor = ring(0,0), rail = ring(15,10), top = ring(37,20);
  const closed = points => points.concat([points[0]]);
  for (const [width,color] of [[49,"#16477412"],[26,"#1647741a"],[12,"#153b5728"],[6,"#153b5744"]])
    line(c,closed(floor),color,width);
  for (let i = 0; i < panels.length; i++) {
    const j = (i + 1) % panels.length;
    const [,,nx,ny,post] = panels[i];
    const far = -(rotated ? nx : ny);
    const wall = [floor[i], floor[j], rail[j], rail[i]];
    const paint = c.createLinearGradient(...floor[i],...rail[i]);
    paint.addColorStop(0,"#98b5c5");
    paint.addColorStop(.38,far < -.4 ? "#a2b8c8" : far > .4 ? "#faffff" : "#d4e2e9");
    paint.addColorStop(1,far < -.4 ? "#c9d7dd" : "#eaf6fa");
    face(c,wall,paint);
    if (post) line(c,[floor[i],rail[i]],"#8198a7",1);
    // The benches have open access to the ice, with no panes across them.
    if (nx < -.99 && floor[i][1] > 340 && floor[i][1] < 755) continue;
    const glass = c.createLinearGradient(...rail[i],...top[i]);
    glass.addColorStop(0,"#1d4a65da");
    glass.addColorStop(.55,"#699fba80");
    glass.addColorStop(1,"#8dd9f743");
    face(c,[rail[i],rail[j],top[j],top[i]],glass);
    if (post) {
      line(c,[rail[i],top[i]],"#061928",4);
      line(c,[rail[i],top[i]],far < -.6 ? "#819ca8" : "#bcdde7",1.4);
      for (const [offset,width] of [[.08,.12],[.24,.04]]) {
        face(c,[mix(rail[i],rail[j],offset), mix(rail[i],rail[j],offset+width),
          mix(top[i],top[j],offset+width+.27), mix(top[i],top[j],offset+.27)], "#defbff42");
      }
      line(c,[mix(rail[i],top[i],.22),mix(rail[i],top[i],.4)],"#41596c",3);
    }
  }
  line(c,closed(top),"#07192d9c",4);
  line(c,closed(top),"#cbf4ffcb",1.6);
  line(c,closed(floor),"#d69429",4);
  line(c,closed(floor),"#ffcd47",2.3);
  line(c,closed(rail),"#68283a",5.5);
  line(c,closed(rail),"#ff5360",2.8);
  // Logos live on the far white panels. The near-side glass stays clear.
  c.save();
  if (rotated) { c.translate(-12,H/2); c.rotate(-Math.PI/2); }
  else c.translate(W/2,-12);
  c.textAlign = "center";
  c.font = "italic 900 13px sans-serif";
  for (const sign of [-1,1]) {
    const x = sign * (rotated ? 331 : 142);
    c.fillStyle = "#123760";
    c.fillText(sign>0 ? "POCKET  HOCKEY" : "DAILY  FLYER",x,4,120);
    for (let j=0; j<3; j++) {
      const offset = x-81+5*j;
      face(c,[[offset,5],[offset+4,5],[offset+10,-5],[offset+6,-5]],j===1 ? home.colors[1] : home.colors[0]);
    }
  }
  c.restore();
}

// Threads run diagonally across all four projected mesh panels.
function mesh(c, a, b, d, e, color) {
  face(c,[a,b,d,e],color);
  const cols = Math.max(2,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/5.5));
  const rows = Math.max(2,Math.round(Math.hypot(e[0]-a[0],e[1]-a[1])/5.5));
  const point = (x,y) => mix(mix(a,b,x/cols),mix(e,d,x/cols),y/rows);
  c.beginPath();
  for (let k=1; k<rows+cols; k++) {
    const x0 = Math.max(0,k-rows), x1 = Math.min(k,cols);
    for (const flip of [true,false]) {
      c.moveTo(...point(flip?cols-x0:x0,k-x0));
      c.lineTo(...point(flip?cols-x1:x1,k-x1));
    }
  }
  c.lineWidth = 1.1;
  c.strokeStyle = "#f4fcffda";
  c.stroke();
}

function net(c, y, width, rotated, foreground = false) {
  const dir = y < H/2 ? -1 : 1;
  // In landscape both goals sit to the sides of the camera. The tops
  // project a little farther from centre so the raised bar doesn't collapse
  // onto the goal line. Feet and the back rail keep their exact positions.
  const p = (side, depth, height) => [
    W/2 + width * side / 2 - (rotated ? height : 0),
    y + dir * depth + (rotated ? dir * .38 * height : -height),
  ];
  const left = p(-1,0,0), right = p(1,0,0);
  const a = p(-1,0,30), b = p(1,0,30);
  const backL = p(-.83,NET_DEPTH,0), backR = p(.83,NET_DEPTH,0);
  const roofL = p(-.89,24,26), roofR = p(.89,24,26);
  const base = [left,p(-.99,26,0),backL,backR,p(.99,26,0),right];
  if (!foreground) {
    c.save();
    c.translate(rotated ? 8 : 4,rotated ? -4 : 8);
    line(c,[left,right],"#05283f28",6);
    face(c,base,"#0d405546");
    line(c,base,"#051e3144",6);
    c.restore();
    const inside = c.createLinearGradient(...p(0,0,0),...p(0,NET_DEPTH,0));
    inside.addColorStop(0,"#cae4ed");
    inside.addColorStop(.52,"#7597ae");
    inside.addColorStop(1,"#2b4a5e");
    face(c,base,inside);
    line(c,base,"#25425a",6);
    line(c,base,"#dfeef5",3.5);
    line(c,[left,right],"#ba2844",2.6);
    if (!rotated && dir < 0) {
      // Netting casts a faint diagonal hatch onto the ice in the far goal.
      for (let i=-6; i<=6; i++) {
        line(c,[p((i-1)/8,0,0),p((i+1)/8,27,0)],"#1a3c5c44",1.5);
        line(c,[p((i+1)/8,0,0),p((i-1)/8,27,0)],"#e8ffff6b",1.2);
      }
    }
    // Crossbar shadow indicates the open edge, including when viewed head-on.
    line(c,[p(-.95,8,0),p(.95,8,0)],"#1e3a5433",4);
  }
  const frame = [left,a,b,right];
  const mouth = () => {
    line(c,frame,"#64162b",7.2);
    line(c,frame,"#e32843",5.3);
    c.save();
    c.translate(rotated ? -1.4 : 0,rotated ? 0 : -1.4);
    line(c,frame,"#ff9884",1.7);
    c.restore();
  };
  // At the near end, the mesh is in front of the red crossbar.
  const rearView = !rotated && dir > 0;
  if (rearView) mouth();
  const back = () => {
    mesh(c,backL,backR,roofR,roofL,"#466e86a2");
    line(c,[backL,backR],"#b4c9d0",4);
    line(c,[backL,roofL,roofR,backR],"#eaf9ff",3);
  };
  if (!rearView) back();
  mesh(c,left,backL,roofL,a,"#7697aa6b");
  mesh(c,right,backR,roofR,b,"#87a8b683");
  mesh(c,a,b,roofR,roofL,"#98baca88");
  line(c,[a,roofL,roofR,b],"#faffff",3.5);
  if (rearView) back();
  line(c,[p(0,0,30),p(0,24,26),p(0,NET_DEPTH,0)],"#e0eff8",2.4);
  if (!rearView) mouth();
}

export function netOverlay(c, y, width, rotated) {
  c.save();
  c.globalAlpha = .62;
  c.lineJoin = c.lineCap = "round";
  net(c,y,width,rotated,true);
  c.restore();
}

function bench(c, side, team, rotated) {
  const center = H * (side ? .395 : .605);
  const [primary, accent] = team.colors;
  const jersey = side ? "#e7f2f9" : primary;
  const trim = side ? primary : accent;
  const lip = rotated ? -25 : -15;
  c.fillStyle = "#122638";
  c.fillRect(-55, center-91, 55+lip, 182);
  c.fillStyle = "#536779";
  c.fillRect(-52, center-88, 11, 176);
  c.fillStyle = trim;
  c.fillRect(-56,center-90,4,180);
  for (let i = 0; i < 8; i++) {
    const x = lip-11-(i%3)*2, y = center-71+20*i;
    const hx = rotated ? x-6 : x+2, hy = rotated ? y : y-5;
    line(c,[[x,y-6],[x,y+6]],"#020b1a",14);
    line(c,[[x,y-6],[x,y+6]],jersey,12);
    line(c,[[x+4,y-7],[x+4,y+7]],trim,3);
    line(c,[[x+7,y+6],[x+10,y-12],[x+8,y-16]],"#07141c",2.6);
    line(c,[[x+7,y+6],[x+10,y-12]],"#a0bbc8",1);
    c.beginPath(); c.arc(hx,hy,6.5,0,Math.PI*2);
    c.fillStyle = jersey; c.fill();
    c.strokeStyle = "#102233"; c.lineWidth = 1.4; c.stroke();
    c.fillStyle = "#c4ecffb0";
    c.fillRect(hx-3,hy-4,5,1.6);
    c.fillStyle = trim;
    c.fillRect(hx-3,hy-1,8,1.6);
  }
  // The clear gate in the rail marks where a changing skater meets the bench.
  for (const sign of [-1,1]) {
    const y = center+sign*21;
    line(c,[[lip,y],[lip,center+sign*91],[-54,center+sign*91]],"#742539",5);
    line(c,[[lip,y],[lip,center+sign*91],[-54,center+sign*91]],"#ee5260",2.6);
  }
  line(c,[[lip,center-20],[lip,center+20]],trim,4.5);
  line(c,[[lip,center-20],[lip,center+20]],"#d1ffff",1.2);
}

export function drawRinkDepth(c, { rotated, goalWidth, teams }) {
  c.save();
  c.lineJoin = c.lineCap = "round";
  boards(c, rotated, teams[0]);
  for (const side of [0,1]) {
    bench(c, side, teams[side], rotated);
    net(c, side ? GOAL_INSET : H - GOAL_INSET, goalWidth, rotated);
  }
  c.restore();
}
