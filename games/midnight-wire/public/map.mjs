// An engraved base chart, then a lightweight animated overlay for the three wire desks.
import {COAST} from './coast.mjs';
import {desks} from './engine.mjs';

const tau = 2 * Math.PI;
const clamp = (a, x, b) => Math.max(a, Math.min(x, b));

function line(ctx, color, weight, path) {
  ctx.lineWidth = weight;
  ctx.strokeStyle = color;
  if (path) ctx.stroke(path);
  else ctx.stroke();
}

function circle(ctx, x, y, radius, color, stroke = 0) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, tau);
  if (stroke) line(ctx, color, stroke);
  else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function glow(ctx, x, y, radius, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// Gently taper the meridians and crop the empty Pacific and Antarctic margins.
function projection(w, h) {
  const span = clamp(158, 194 - 18 * w/h, 185);
  return (lon, lat) => [
    w * (.5 + lon * Math.cos(lat * .011) / 331),
    h * (.5 + (12 - lat) / span)
  ];
}

function drawChart(ctx, w, h, project) {
  const unit = clamp(.72, w/680, 1.55);
  ctx.fillStyle = '#071619';
  ctx.fillRect(0, 0, w, h);
  glow(ctx, w*.55, h*.45, w*.49, '#14615a61');

  const land = new Path2D();
  for (const ring of COAST) {
    if (ring[0][1] < -60) continue;
    land.moveTo(...project(...ring[0]));
    for (let i = 1; i < ring.length; i++) land.lineTo(...project(...ring[i]));
    land.closePath();
  }
  ctx.lineJoin = 'round';
  // Offset shoreline echoes in the sea, dark green land, and screen-printed dots.
  for (const width of [32, 16, 8]) line(ctx, '#5acdc310', width*unit, land);
  ctx.fillStyle = '#104441';
  ctx.fill(land);
  ctx.save();
  ctx.clip(land);
  let seed = 149;
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pitch = clamp(2.3, w/210, 4.6);
  ctx.fillStyle = '#82e6c6';
  for (let y = 0; y <= h; y += pitch) {
    for (let x = 0; x <= w; x += pitch) {
      const size = pitch * (.23 + .25 * noise());
      ctx.globalAlpha = .33 + noise()*.45;
      ctx.fillRect(x - size/2, y - size/2, size, size);
    }
  }
  ctx.restore();
  line(ctx, '#6acdb598', .75*unit, land);

  ctx.beginPath();
  for (let lon = -180; lon <= 180; lon += 15) {
    ctx.moveTo(...project(lon, -95));
    for (let lat = -90; lat <= 95; lat += 5) ctx.lineTo(...project(lon, lat));
  }
  for (let lat = -90; lat <= 90; lat += 15) {
    const y = project(0, lat)[1];
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  line(ctx, '#76c1ad45', .65);
  ctx.beginPath();
  const equator = project(0,0)[1];
  ctx.moveTo(0, equator); ctx.lineTo(w, equator);
  for (let lon = -165; lon < 166; lon += 5) {
    const x = project(lon,0)[0];
    const len = lon%15 === 0 ? 3 : 1.4;
    ctx.moveTo(x, equator-len); ctx.lineTo(x, equator+len);
  }
  line(ctx, '#9ce5d26e', .8);
  ctx.beginPath();
  for (let lat = -60; lat <= 75; lat += 30) {
    for (let lon = -150; lon <= 150; lon += 30) {
      const [x,y] = project(lon,lat);
      ctx.moveTo(x-2,y); ctx.lineTo(x+2,y);
      ctx.moveTo(x,y-2); ctx.lineTo(x,y+2);
    }
  }
  line(ctx, '#9cdbc18c', .8);

  // Faint feeder lines sit below the three active international circuits.
  for (const [lon,lat,desk,bend] of [
    [-122,38,0,-.15], [-74,41,1,-.19], [-74,41,0,-.03], [-59,-35,0,.06],
    [140,36,2,.03], [140,36,1,-.18], [37,-1,2,.05], [37,-1,0,-.09]
  ]) {
    const [x,y] = project(lon,lat);
    const [a,b] = project(...desks[desk].loc);
    ctx.beginPath(); ctx.moveTo(x,y);
    ctx.quadraticCurveTo((x+a)/2, (y+b)/2+bend*h, a,b);
    line(ctx,'#8cd2c16d',.8);
    circle(ctx,x,y,1.7*unit,'#85c9b7');
  }

  // Edge falloff and calibrated side ticks.
  ctx.save();
  ctx.scale(w,h);
  const edge = ctx.createRadialGradient(.5,.5,.23,.5,.5,.64);
  edge.addColorStop(0,'#02101200');
  edge.addColorStop(1,'#030d11bf');
  ctx.fillStyle = edge;
  ctx.fillRect(0,0,1,1);
  ctx.restore();
  if (w < 500) glow(ctx, 75, 0, 88, '#030d11d4');
  ctx.beginPath();
  for (let lat=-75; lat<=90; lat+=3) {
    const y=project(0,lat)[1];
    const len = lat%15 === 0 ? 8 : 3;
    ctx.moveTo(0,y); ctx.lineTo(len,y);
    ctx.moveTo(w,y); ctx.lineTo(w-len,y);
  }
  line(ctx,'#88c5b680',.7);
  if (w > 600) {
    ctx.fillStyle = '#87c1b0ae';
    ctx.font = '10px Terminal, monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (let lat=-30; lat<=60; lat+=30) {
      ctx.fillText(lat ? Math.abs(lat)+'°'+(lat>0?'N':'S') : '0°', w-13,project(0,lat)[1]);
    }
  }
}

function drawCircuit(ctx, [x,y], [a,b], [u,v], phase, color, lit, size) {
  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.quadraticCurveTo(u,v,a,b);
  line(ctx, color+(lit?'77':'44'), 1);
  ctx.setLineDash([1.5*size, 4*size]);
  line(ctx, color+(lit?'ff':'bc'), 1.6*size);
  ctx.setLineDash([]);
  const point = t => [
    (1-t)**2*x + 2*(1-t)*t*u + t*t*a,
    (1-t)**2*y + 2*(1-t)*t*v + t*t*b
  ];
  const [px,py] = point(phase);
  const [tx,ty] = point(Math.max(0,phase-.14));
  const flare = ctx.createLinearGradient(tx,ty,px,py);
  flare.addColorStop(0, color+'00');
  flare.addColorStop(1, color);
  ctx.beginPath(); ctx.moveTo(tx,ty);
  for (let i=1; i<=6; i++) ctx.lineTo(...point(Math.max(0,phase-.14*(1-i/6))));
  line(ctx, flare, 2*size);
  glow(ctx,px,py,11*size,color+'ad');
  circle(ctx,px,py,2.1*size,'#fff2cf');
}

function drawDesk(ctx, w, h, [x,y], i, phase, color, heard, focus, size) {
  const sign = i===2 || (i===1 && w<500) ? 1 : -1;
  const down = i===1 ? -1 : 1;
  const font = clamp(11, w*.017, 17);
  ctx.font = font+'px Terminal, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = desks[i].name.toUpperCase();
  const width = Math.ceil(ctx.measureText(text).width + 12*size);
  const height = Math.ceil(font+7*size);
  const tx = clamp(7, x + sign*20*size - (sign<0 ? width : 0), w-width-7);
  const ty = clamp(5, y + down*19*size - height/2, h-height-5);
  ctx.beginPath(); ctx.moveTo(x,y);
  ctx.lineTo(x+sign*12*size,ty+height/2);
  ctx.lineTo(tx+width/2,ty+height/2);
  line(ctx,color,1);
  ctx.fillStyle = heard ? color : '#061315f2';
  ctx.fillRect(tx,ty,width,height);
  ctx.fillStyle = heard ? '#041411' : '#fff1d4';
  ctx.fillText(text,tx+width/2,ty+height/2+.5);
  const r = focus ? 1.25*size : size;
  glow(ctx,x,y,26*r,color+'ae');
  circle(ctx,x,y,(10+phase*17)*r,color+Math.round((1-phase)*140).toString(16).padStart(2,'0'),.9);
  circle(ctx,x,y,8*r,color,1.2);
  circle(ctx,x,y,4.7*r,'#091619');
  circle(ctx,x,y,3.7*r,color);
  circle(ctx,x,y,1.6*r,'#fff8de');
}

export function createMap(canvas) {
  const ctx = canvas.getContext('2d', {alpha:false});
  const base = document.createElement('canvas');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let state = {home:true,heard:[],focus:-1,tension:52};
  let w, h, stations, visible = true, frame = 0, last = 0, dead = false, t = .14;

  function draw(ms) {
    if (!w || !h || dead) return;
    const {tension, heard, focus, home} = state;
    if (!motion.matches) t += clamp(0, ms-last, 100) * (.00017 + tension*.0000017);
    last = ms;
    const scale = clamp(.75, w/670, 1.45);
    const signal = tension >= 70 ? '#efb670' : '#ff6146';
    ctx.drawImage(base,0,0,w,h);
    const bends = [[.36,.25],[.808,.215],[.564,.93]];
    stations.forEach((start,i) => {
      const lit = heard.includes(i) || heard.includes((i+1)%3);
      const bend = [w*bends[i][0],h*bends[i][1]];
      drawCircuit(ctx,start,stations[(i+1)%3],bend,(t+i*.31+.18)%1,
        lit?'#92f9d3':signal,lit || home,scale);
    });
    stations.forEach((pos,i) => {
      const on = heard.includes(i);
      drawDesk(ctx,w,h,pos,i,(t*1.9+.33*i)%1,on?'#92f9d3':signal,on,focus===i,scale);
    });
  }

  function animate(ms) {
    if (ms-last >= 32) draw(ms);
    frame = requestAnimationFrame(animate);
  }

  function sync() {
    cancelAnimationFrame(frame);
    if (dead || !w || !h) return;
    draw(performance.now());
    if (visible && !motion.matches) frame = requestAnimationFrame(animate);
  }

  function layout() {
    if (dead) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (w && h) {
      const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2000000/(w*h)));
      canvas.width = base.width = Math.round(w*ratio);
      canvas.height = base.height = Math.round(h*ratio);
      const ink = base.getContext('2d', {alpha:false});
      for (const g of [ctx,ink]) g.setTransform(base.width/w,0,0,base.height/h,0,0);
      const project = projection(w,h);
      stations = desks.map(d => project(...d.loc));
      drawChart(ink,w,h,project);
    }
    sync();
  }

  const resize = new ResizeObserver(layout);
  resize.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  visibility.observe(canvas);
  motion.addEventListener('change',sync);
  document.fonts.ready.then(layout);
  function update(values) {
    state = {...state,...values};
    sync();
  }
  update.destroy = () => {
    dead = true;
    resize.disconnect();
    visibility.disconnect();
    motion.removeEventListener('change',sync);
    cancelAnimationFrame(frame);
  };
  return update;
}
