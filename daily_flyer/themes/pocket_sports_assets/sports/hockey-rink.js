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

// All rings share the same segment boundaries, including the curved glass.
// Taper the near boards away from the ice to leave the playing area uncovered.
function boards(c, rotated) {
  const corners = [[W - R, R], [W - R, H - R], [R, H - R], [R, R]];
  const panels = [];
  for (let i = 0; i < 4; i++) {
    const [x,y] = corners[i], [u,v] = corners[(i+1)%4];
    for (let j = 0; j < 8; j++) {
      const angle = (i - 1 + j / 8) * Math.PI / 2;
      panels.push([x, y, Math.cos(angle), Math.sin(angle), j % 2 === 0]);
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
  const floor = ring(0,0), rail = ring(11,7), top = ring(19,18);
  const closed = points => points.concat([points[0]]);
  line(c, closed(floor), "#173c5324", 13);
  line(c, closed(floor), "#22425935", 6);
  for (let i = 0; i < panels.length; i++) {
    const j = (i + 1) % panels.length;
    const [,,nx,ny,post] = panels[i];
    const far = -(rotated ? nx : ny);
    const wall = [floor[i], floor[j], rail[j], rail[i]];
    face(c, wall, far < -.4 ? "#8ea6b7" : far > .4 ? "#f3f7fa" : "#cddee7");
    if (post) line(c, [floor[i], rail[i]], "#67859c80", 1);
    // There is no glass in front of either bench.
    if (nx < -.99 && floor[i][1] > 340 && floor[i][1] < 755) continue;
    face(c, [rail[i], rail[j], top[j], top[i]], "#77d4ff39");
    if (post) {
      line(c, [rail[i], top[i]], "#132838b0", 3);
      line(c, [rail[i], top[i]], "#cae9f2bf", 1);
      face(c, [mix(rail[i],rail[j],.07), mix(rail[i],rail[j],.23),
        mix(top[i],top[j],.47), mix(top[i],top[j],.31)], "#defbff33");
    }
  }
  line(c, closed(top), "#cceffd80", 1.3);
  line(c, closed(floor), "#efb53d", 3.5);
  line(c, closed(rail), "#7b263a", 4);
  line(c, closed(rail), "#e25462", 2);

  // Place the rink lettering on the rim so the glass never cuts the text.
  c.save();
  c.translate(W + (rotated ? 18 : 22), H/2);
  c.rotate(-Math.PI/2);
  c.fillStyle = "#142c40";
  c.fillRect(-169,-8,338,16);
  c.font = "800 11px system-ui";
  c.textAlign = "center";
  c.fillStyle = "#a0becf";
  c.fillText("D A I L Y   F L Y E R    /    P O C K E T   H O C K E Y",0,4);
  c.restore();
}

// Project a cross-hatched mesh onto each face of the tapering goal cage.
function mesh(c, a, b, d, e, color) {
  face(c, [a,b,d,e], color);
  c.beginPath();
  for (let k = 0; k <= 1; k++) {
    const count = Math.max(3, Math.round(Math.hypot(a[0]-b[0],a[1]-b[1]) / 6));
    for (let j = 1; j < count; j++) {
      c.moveTo(...mix(a,b,j/count));
      c.lineTo(...mix(e,d,j/count));
    }
    [a,b,d,e] = [b,d,e,a];
  }
  c.lineWidth = 1.15;
  c.strokeStyle = "#effaffd9";
  c.stroke();
}

function net(c, y, width, rotated) {
  const dir = y ? 1 : -1;
  const p = (side, depth, height) => [
    W/2 + width * side / 2 - (rotated ? height : 0),
    y + dir * depth - (rotated ? 0 : height),
  ];
  const left = p(-1,0,0), right = p(1,0,0);
  const a = p(-1,0,23), b = p(1,0,23);
  const backL = p(-.79,32,0), backR = p(.79,32,0);
  const roofL = p(-.83,23,20), roofR = p(.83,23,20);
  const base = [left, p(-.97,20,0), backL, backR, p(.97,20,0), right];
  c.save();
  c.translate(3,6);
  line(c, [a,b,right], "#10233432", 7);
  face(c, base, "#09223160");
  c.restore();

  const inside = c.createLinearGradient(...p(0,0,0), ...p(0,32,0));
  inside.addColorStop(0, "#a9c7d6");
  inside.addColorStop(.65, "#496578");
  inside.addColorStop(1, "#263c51");
  face(c, base, inside);
  line(c, base, "#d9e4eb", 5);
  line(c, [backL,backR], "#bd3e51", 3);
  mesh(c, backL, backR, roofR, roofL, "#688fa0ad");
  mesh(c, left, backL, roofL, a, "#abcad982");
  mesh(c, right, backR, roofR, b, "#abcad982");
  line(c, [a,roofL,roofR,b], "#f5ffff", 4);
  mesh(c, a,b,roofR,roofL, "#bcd8e180");
  line(c, [p(0,0,23),p(0,23,20),p(0,32,0)], "#e0ecf3", 2);
  if (!rotated && !y) {
    // A soft grid shadow shows the depth of the far goal's open mouth.
    for (let i=-7; i<=7; i++) {
      line(c, [p(i/8,4,0),p(i/8*.87,23,0)], "#0e324635", 1.4);
    }
    line(c, [p(-1,18,0),p(1,18,0)], "#0e324650", 2.4);
  }
  // The mouth stays open. Only the top bar is raised, and both post feet
  // remain exactly on the simulation's goal line.
  const frame = [left,a,b,right];
  line(c, [left,right], "#a83340", 1.7);
  line(c, frame, "#6c192a", 6.8);
  line(c, frame, "#dd3145", 4.7);
  c.save();
  c.translate(rotated ? -1 : 0, rotated ? 0 : -1);
  line(c, frame, "#ff9387", 1.3);
  c.restore();
}

function bench(c, side, team, rotated) {
  const center = H * (side ? .395 : .605);
  const [primary, accent] = team.colors;
  const jersey = side ? "#e7f2f9" : primary;
  const trim = side ? primary : accent;
  c.fillStyle = "#112334";
  c.fillRect(-41, center-85, 32, 170);
  c.fillStyle = "#476179";
  c.fillRect(-39, center-82, 11, 164);
  c.fillStyle = trim;
  c.fillRect(-43,center-85,4,170);
  for (let i = 0; i < 8; i++) {
    const x = -24 + (i%3) * 2, y = center - 70 + 20*i;
    const hx = rotated ? x - 3 : x + 1, hy = rotated ? y : y - 4;
    line(c, [[x,y-6],[x,y+6]], "#061626", 13);
    line(c, [[x,y-6],[x,y+6]], jersey, 11);
    line(c, [[x+4,y-6],[x+4,y+6]], trim, 2);
    line(c, [[x+6,y+6],[x+10,y-12],[x+8,y-16]], "#07141c", 2);
    c.beginPath(); c.arc(hx,hy,5.7,0,Math.PI*2);
    c.fillStyle = jersey; c.fill();
    c.strokeStyle = "#102233"; c.lineWidth = 1.4; c.stroke();
    c.fillStyle = "#c4ecffb0";
    c.fillRect(hx-2,hy-3,5,1.5);
  }
}

export function drawRinkDepth(c, { rotated, goalWidth, teams }) {
  c.save();
  c.lineJoin = c.lineCap = "round";
  boards(c, rotated);
  for (const side of [0,1]) {
    bench(c, side, teams[side], rotated);
    net(c, side * H, goalWidth, rotated);
  }
  c.restore();
}
