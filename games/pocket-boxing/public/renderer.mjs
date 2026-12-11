import { PUNCHES } from './engine.mjs';
import { fitSportsLayout } from './dfe-controls/layout.mjs';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
function ellipse(ctx, x, y, rx, ry, fill, stroke, width = 1) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
function line(ctx, points, color, width = 1) {
  ctx.beginPath(); ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}
function roundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
}
function seedFloat(i) { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

/** Pure framing calculation, also usable by viewport checks without a canvas. */
export function cameraTarget({ width, height, state, menu = false, touch = false, settings = {}, controlGroups = null }) {
  const sy = .76, portrait = width < height && width < 800, short = height < 540;
  if (menu) return {
    x: width * (width > 700 ? .70 : .66), y: height * (width > 700 ? .49 : .38),
    scale: Math.min(width * (width > 700 ? .69 : 1.3) / 850, height * .79 / 590),
    sy, focusX: 400, focusY: 300, follow: false, viewport: { left: 0, top: 0, right: width, bottom: height },
  };
  const top = short ? 113 : width > 700 ? 178 : 169;
  const bottom = touch ? (portrait ? 205 : 35) : (short ? 35 : 105);
  const room = Math.max(150, height - top - bottom);
  if (!portrait && !(short && touch)) return {
    x: width / 2, y: top + room * .52,
    scale: Math.max(.28, Math.min((width - (short ? 180 : 18)) / 845, room / 478, 1.75)),
    sy, focusX: 400, focusY: 300, follow: false,
    viewport: { left: 9, top, right: width - 9, bottom: height - bottom },
  };
  const viewport = { left: 12, top, right: width - 12, bottom: height - bottom };
  if (touch) {
    const groups = controlGroups || fitSportsLayout({ width, height, settings: settings.touch }).groups;
    if (portrait) {
      viewport.bottom = Math.min(viewport.bottom, groups.move.top - 12, groups.actions.top - 12);
    } else {
      // In short landscape the fight lives between the complete thumb groups.
      const sides = [groups.move, groups.actions].sort((a, b) => a.left - b.left);
      viewport.left = Math.max(viewport.left, sides[0].left + sides[0].width + 12);
      viewport.right = Math.min(viewport.right, sides[1].left - 12);
      viewport.bottom = height - 20;
    }
  }
  // Preserve reserved edges even at extreme control sizes; fit the view down
  // instead of moving the fighters beneath the HUD or expanding into a thumb.
  viewport.right = Math.max(viewport.left + 1, viewport.right);
  viewport.bottom = Math.max(viewport.top + 1, viewport.bottom);
  const fighters = state?.fighters || [{ x: 285, y: 300 }, { x: 515, y: 300 }];
  const minX = Math.min(...fighters.map(f => f.x)), maxX = Math.max(...fighters.map(f => f.x));
  const minY = Math.min(...fighters.map(f => f.y)), maxY = Math.max(...fighters.map(f => f.y));
  const down = fighters.some(f => f.down), padding = down ? 230 : 190;
  const worldWidth = Math.max(500, maxX - minX + padding);
  const worldHeight = Math.max(260, maxY - minY + padding);
  return {
    x: (viewport.left + viewport.right) / 2, y: (viewport.top + viewport.bottom) / 2,
    scale: Math.min(1.15, (viewport.right - viewport.left) / worldWidth, (viewport.bottom - viewport.top) / (worldHeight * sy)),
    sy, focusX: (minX + maxX) / 2, focusY: (minY + maxY) / 2,
    follow: true, viewport, bounds: { minX, maxX, minY, maxY, margin: down ? 110 : 76 },
  };
}

/** Articulated fighters and an original Canvas 2D arena. No external assets. */
export function createRenderer(canvas, initial = {}) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let settings = initial, width = 0, height = 0, dpr = 1, lastTime = 0;
  let particles = [], labels = [], shake = 0;
  const cache = document.createElement('canvas');
  const arenaCache = document.createElement('canvas');
  const arenaBounds = { left: -160, top: -220, width: 1120, height: 1060 };
  let cacheKey = '', arenaResolution = 0, cameraMode = '', layoutKey = '', controlGroups = null;
  let canvasLeft = 0, canvasTop = 0;
  const camera = { x: 0, y: 0, scale: 1, sy: .76, focusX: 400, focusY: 300 };
  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = Math.max(1, bounds.width); height = Math.max(1, bounds.height);
    canvasLeft = bounds.left || 0; canvasTop = bounds.top || 0;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    cacheKey = ''; cameraMode = ''; layoutKey = '';
  }
  function setSettings(next) { settings = next; layoutKey = ''; if (!settings.screenShake) shake = 0; }
  function event(e, state) {
    const fighter = state.fighters[e.defender ?? e.fighter ?? 0];
    const attacker = state.fighters[e.attacker ?? e.fighter ?? 0];
    if (e.type === 'hit' && !e.blocked) {
      const damage = Number(e.damage) || 7;
      shake = Math.min(9, shake + damage * .28);
      const count = settings.extraEffects === false ? 3 : 10;
      const direction = attacker?.angle || 0;
      for (let i = 0; i < count; i++) {
        const spread = direction + (Math.random() - .5) * 2;
        particles.push({ x: fighter.x, y: fighter.y, vx: Math.cos(spread) * (60 + Math.random() * 120), vy: Math.sin(spread) * (60 + Math.random() * 120), life: .18 + Math.random() * .16, max: .34, size: i < 3 ? 2.6 : 1.3, color: e.body ? '#e5bc78' : '#f7edcd' });
      }
      if (e.counter || e.body) addLabel(fighter, e.counter ? 'COUNTER' : 'BODY', e.counter ? '#f5d488' : '#dec38e');
    }
    if (e.type === 'block') { addLabel(fighter, e.broken ? 'GUARD BROKEN' : 'BLOCK', e.broken ? '#ed947e' : '#c5d7d0'); shake = Math.max(shake, 1.3); }
    if (e.type === 'miss' && (e.fighter === 0 || state.mode === 'versus')) addLabel(attacker, 'MISS', '#a9b8ae');
    if (e.type === 'slip' && e.successful) addLabel(fighter, 'SLIP', '#c9e5c0');
    if (e.type === 'knockdown') { shake = 10; addLabel(fighter, 'DOWN', '#f4c57b'); }
    if (particles.length > 140) particles.splice(0, particles.length - 140);
  }
  function addLabel(f, text, color) {
    if (!f || labels.some(label => label.text === text && label.life > .5)) return;
    labels.push({ x: f.x, y: f.y - 50, text, color, life: .95 });
    if (labels.length > 5) labels.shift();
  }
  function readControlGroups() {
    const doc = canvas.ownerDocument || document;
    const shown = doc.querySelector?.('#touch-controls')?.hidden === false;
    const key = `${width}|${height}|${shown}|${JSON.stringify(settings.touch || {})}`;
    if (key === layoutKey) return controlGroups;
    layoutKey = key;
    controlGroups = fitSportsLayout({ width, height, settings: settings.touch }).groups;
    const rectangle = selector => {
      const element = doc.querySelector?.(selector), bounds = element?.getBoundingClientRect?.();
      return bounds?.width > 0 && bounds?.height > 0 ? {
        left: bounds.left - canvasLeft, top: bounds.top - canvasTop, width: bounds.width, height: bounds.height,
      } : null;
    };
    const enclosing = rectangles => {
      if (rectangles.some(rect => !rect)) return null;
      const left = Math.min(...rectangles.map(r => r.left)), top = Math.min(...rectangles.map(r => r.top));
      return { left, top, width: Math.max(...rectangles.map(r => r.left + r.width)) - left, height: Math.max(...rectangles.map(r => r.top + r.height)) - top };
    };
    const move = enclosing(['#move-pad', '#touch-block', '#touch-slip'].map(rectangle));
    const actions = enclosing(['A', 'B', 'X', 'Y'].map(slot => rectangle(`[data-slot="${slot}"]`)));
    if (move && actions) controlGroups = { move, actions };
    return controlGroups;
  }
  function setupCamera(state, menu, touch, dt) {
    const target = cameraTarget({ width, height, state, menu, touch, settings, controlGroups: touch && !menu ? readControlGroups() : null });
    const mode = menu ? 'menu' : target.follow ? 'follow' : 'static';
    const snap = mode !== cameraMode;
    cameraMode = mode;
    camera.x = target.x; camera.y = target.y; camera.sy = target.sy;
    camera.viewport = target.viewport;
    if (snap || !target.follow) {
      camera.scale = target.scale; camera.focusX = target.focusX; camera.focusY = target.focusY;
    } else {
      // Frame-rate-independent damping: steady midpoint follow and slower zoom.
      const follow = 1 - Math.exp(-7 * dt), zoom = 1 - Math.exp(-3.5 * dt);
      camera.focusX = mix(camera.focusX, target.focusX, follow);
      camera.focusY = mix(camera.focusY, target.focusY, follow);
      camera.scale = mix(camera.scale, target.scale, zoom);
    }
    if (target.follow) {
      const { minX, maxX, minY, maxY, margin } = target.bounds;
      const viewWidth = target.viewport.right - target.viewport.left;
      const viewHeight = target.viewport.bottom - target.viewport.top;
      // A visibility envelope overrides smoothing only before a fighter could
      // cross a reserved HUD/control edge, including sudden knockdown poses.
      camera.scale = Math.min(camera.scale, viewWidth / (maxX - minX + margin * 2), viewHeight / ((maxY - minY + margin * 2) * camera.sy));
      const halfW = viewWidth / (2 * camera.scale), halfH = viewHeight / (2 * camera.scale * camera.sy);
      camera.focusX = clamp(camera.focusX, maxX + margin - halfW, minX - margin + halfW);
      camera.focusY = clamp(camera.focusY, maxY + margin - halfH, minY - margin + halfH);
    }
  }
  function applyWorld(target, offsetX = 0, offsetY = 0) {
    target.translate(camera.x + offsetX, camera.y + offsetY);
    target.scale(camera.scale, camera.scale * camera.sy);
    target.translate(-camera.focusX, -camera.focusY);
  }
  function backdrop(menu) {
    const key = `${width}|${height}|${dpr}|${menu}`;
    if (key === cacheKey) { ctx.drawImage(cache, 0, 0, width, height); return; }
    cacheKey = key; cache.width = canvas.width; cache.height = canvas.height;
    const c = cache.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = c.createRadialGradient(width * .58, height * .42, 25, width * .5, height * .5, Math.max(width, height) * .7);
    g.addColorStop(0, '#26332f'); g.addColorStop(.45, '#121c1b'); g.addColorStop(1, '#080e11');
    c.fillStyle = g; c.fillRect(0, 0, width, height);
    // Broad venue light cones, with no expensive per-frame blur.
    c.save(); c.globalAlpha = .045;
    for (const source of [.16, .85]) {
      c.fillStyle = '#eee8b4'; c.beginPath(); c.moveTo(width * source, -30);
      const lightX = width * (menu && width > 700 ? .7 : .5), lightY = height * .64, spread = Math.min(width, height) * .30;
      c.lineTo(lightX + spread, lightY);
      c.lineTo(lightX - spread, lightY); c.fill();
    }
    c.restore();
    ctx.drawImage(cache, 0, 0, width, height);
  }
  function drawArena(c) {
    drawCrowd(c);
    // Dark plinth and apron give the ring weight against the crowd.
    roundRect(c, 27, 42, 746, 566, 7, '#080e10');
    roundRect(c, 22, 26, 756, 556, 8, '#202b2e', '#4a5754', 3);
    c.fillStyle = '#131f21'; c.fillRect(34, 552, 732, 40);
    c.textAlign = 'center'; c.fillStyle = '#8a9885'; c.font = 'bold 13px system-ui'; c.fillText('DAILYFLYER   /   CLUB SERIES', 400, 578);
    roundRect(c, 47, 44, 706, 508, 2, '#7a9986', '#243e32', 4);
    const mat = c.createLinearGradient(80, 40, 680, 530); mat.addColorStop(0, '#a0b49b'); mat.addColorStop(.6, '#8caa96'); mat.addColorStop(1, '#698c80');
    c.fillStyle = mat; c.fillRect(59, 57, 682, 485);
    // Canvas seams and sparring scuffs are intentionally restrained.
    c.save(); c.globalAlpha = .1;
    for (let i = 0; i < 65; i++) {
      const x = 75 + seedFloat(i + 8) * 650, y = 78 + seedFloat(i + 91) * 445;
      line(c, [[x, y], [x + seedFloat(i + 7) * 15 - 7, y + 8]], '#233e31', 1);
    }
    c.strokeStyle = '#324e40'; c.lineWidth = 1; c.strokeRect(80, 80, 640, 440); c.restore();
    c.save(); c.translate(400, 300); c.rotate(-.09); c.textAlign = 'center';
    c.fillStyle = '#3e62514d'; c.font = 'bold 64px Impact, "Arial Narrow", sans-serif'; c.fillText('POCKET', 0, -11); c.font = 'bold 84px Impact, "Arial Narrow", sans-serif'; c.fillText('BOXING', 0, 67);
    line(c, [[-148,-76],[148,-76]], '#3e62514d',2); line(c,[[-148,85],[148,85]],'#3e62514d',2); c.restore();
    c.save(); c.translate(82, 305); c.rotate(-Math.PI / 2); c.font='bold 12px system-ui';c.fillStyle='#4d6b59';c.textAlign='center';c.fillText('RED CORNER',0,0);c.restore();
    c.save(); c.translate(718, 305); c.rotate(Math.PI / 2); c.font='bold 12px system-ui';c.fillStyle='#4d6b59';c.textAlign='center';c.fillText('BLUE CORNER',0,0);c.restore();
  }
  function arena() {
    const resolution = Math.min(2, Math.max(1, dpr));
    if (arenaResolution !== resolution) {
      arenaResolution = resolution;
      arenaCache.width = Math.ceil(arenaBounds.width * resolution);
      arenaCache.height = Math.ceil(arenaBounds.height * resolution);
      const c = arenaCache.getContext('2d');
      c.setTransform(resolution, 0, 0, resolution, -arenaBounds.left * resolution, -arenaBounds.top * resolution);
      drawArena(c);
    }
    ctx.drawImage(arenaCache, arenaBounds.left, arenaBounds.top, arenaBounds.width, arenaBounds.height);
  }
  function drawCrowd(c) {
    const colors = ['#253934', '#304039', '#1c2e32', '#374038', '#313837', '#352f2e'];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 26; col++) {
        for (const side of [0, 1]) {
          const i = row * 90 + col * 2 + side;
          const x = -40 + col * 35 + seedFloat(i) * 10;
          const y = side ? 647 + row * 44 : -38 - row * 44;
          roundRect(c, x - 12, y - 3, 25, 25, 7, colors[i % colors.length]);
          ellipse(c, x, y - 8, 8, 8, ['#765d4d','#a18566','#5e5145','#aa8665'][i % 4]);
          line(c, [[x - 8, y + 3], [x - 14, y + 17]], '#485047', 5);
        }
      }
    }
    for (let i = 0; i < 26; i++) {
      const y = 20 + i * 23;
      for (const x of [-60, -103, 861, 905]) {
        ellipse(c, x, y, 12, 14, colors[i % colors.length]);
        ellipse(c, x + (x < 0 ? 5 : -5), y - 3, 7, 7, '#80674f');
      }
    }
    // Ringside corner stools, water buckets, timekeeper and bell.
    roundRect(c, -3, 262, 22, 70, 3, '#6c3435');
    roundRect(c, 780, 262, 22, 70, 3, '#33546b');
    ellipse(c, 1, 343, 11, 11, '#50605a', '#1b2724', 3);
    ellipse(c, 790, 343, 11, 11, '#50605a', '#1b2724', 3);
    roundRect(c, 321, 612, 157, 35, 3, '#4a4936', '#121d19', 3);
    for (const x of [342, 400, 457]) {ellipse(c,x,659,15,15,'#2c3d3a');ellipse(c,x,650,9,9,'#a18769');}
    roundRect(c, 376, 618, 24, 15, 1, '#b7b6a1'); ellipse(c, 451, 627, 10, 7, '#c2a45f');
  }
  function drawRopes(c, front = false) {
    c.lineCap = 'round';
    const colors = ['#cd6c66','#c4cfbf','#6c9bb0'];
    for (let h = 0; h < 3; h++) {
      const y = h * 8;
      if (front) {
        line(c, [[49,540-y],[751,540-y]], '#192b29b5', 6);
        line(c, [[49,536-y],[751,536-y]], colors[h], 3.4);
      } else {
        line(c, [[49,540-y],[49,51-y],[751,51-y],[751,540-y]], '#233d34b3', 6);
        line(c, [[49,536-y],[49,47-y],[751,47-y],[751,536-y]], colors[h], 3.4);
      }
    }
    if (front) {
      for (const [x,y,col] of [[49,47,'#b4474e'],[751,47,'#4d829f'],[49,536,'#b4474e'],[751,536,'#4d829f']]) {
        roundRect(c, x-8,y-36,16,54,4,'#192e27','#405649',2);
        roundRect(c, x-11,y-39,22,42,5,col,'#e2dcc233',1);
        line(c,[[x-6,y-30],[x+6,y-30]],'#ffffff55',2);
        line(c,[[x-6,y-7],[x+6,y-7]],'#0e1b1b88',2);
      }
    }
  }
  function glove(c, x, y, color, angle = 0, flash = 0) {
    c.save(); c.translate(x,y); c.rotate(angle);
    roundRect(c, -11,-8,11,16,4,'#e3d9b7','#253327',1.4);
    ellipse(c, 1,0,13,11,color,'#263028',2.2);
    ellipse(c, -1,8,6,5,color,'#263028',1.5);
    line(c,[[-5,-5],[4,-7],[8,-5]],'rgba(255,255,255,.28)',2);
    line(c,[[-9,0],[-5,0]],'#c4bca6',2);
    if(flash>0)ellipse(c,1,0,13,11,`rgba(255,247,195,${Math.min(.45,flash*2)})`);
    c.restore();
  }
  function fighter(c, f, time, menu) {
    const speed = Math.min(1, Math.hypot(f.vx||0,f.vy||0)/150);
    const stride = Math.sin(f.walk || time * 2) * speed;
    const breath = Math.sin(time * 4 + f.id) * (menu ? 1.2 : .65);
    const sl = f.slip > 0 ? Math.sin((f.slipTime||0) * 15) * 12 : 0;
    const hurt = Math.min(1,f.hurt||0);
    c.save(); c.translate(f.x,f.y);
    ellipse(c, 2,14,33,24,'#152e2766');
    // A visible corner marker is independent of the opponent's costume color.
    c.beginPath();c.ellipse(0,3,35,31,0,0,TAU);c.strokeStyle=f.id===0?'#dc5d6288':'#5c9dca88';c.lineWidth=2;c.stroke();
    c.rotate(f.angle);
    if(f.down){
      c.rotate(.4);c.scale(1.22,.75);
      line(c,[[-17,-13],[-43,-24],[-65,-17]],'#222a29',14);
      line(c,[[-17,13],[-43,27],[-66,30]],'#222a29',14);
      line(c,[[-66,-17],[-76,-12]],'#e3ddca',10);line(c,[[-66,30],[-77,33]],'#e3ddca',10);
      roundRect(c,-33,-19,31,38,8,f.trunks,'#263128',2);
      ellipse(c,10,0,27,23,f.skin,'#442f29',2);
      line(c,[[12,-19],[39,-33],[57,-21]],f.skin,12);line(c,[[12,19],[29,39],[49,42]],f.skin,12);
      glove(c,59,-20,f.gloves,-.3);glove(c,51,42,f.gloves,.2);
      ellipse(c,31,1,16,15,f.skin,'#443329',2);ellipse(c,29,-3,14,11,f.hair);
      c.restore();return;
    }
    // Feet and knees move independently, planted below a stable upper body.
    for(const side of [-1,1]){
      const step=stride*7*side;
      line(c,[[-10,side*10],[-24+step,side*17],[-36+step,side*18]],'#5a4e3b',12);
      line(c,[[-10,side*10],[-24+step,side*17]],f.skin,11);
      roundRect(c,-43+step,side*18-5,19,12,4,'#242e30','#101e1f',1.5);
      line(c,[[-40+step,side*18],[-30+step,side*18]],'#d5d5bf',2);
      line(c,[[-28+step,side*18-4],[-28+step,side*18+5]],'#ece5c8',3);
    }
    c.translate(-hurt*4,sl);
    roundRect(c,-24,-18,28,36,7,f.trunks,'#27302a',2.3);
    c.fillStyle='#e5debf';c.fillRect(-7,-18,5,36);
    line(c,[[-20,-14],[-20,14]],'#f5e8d04d',2);
    const torso=c.createLinearGradient(-8,-20,12,22);torso.addColorStop(0,f.skin);torso.addColorStop(1,'#754f3c');
    ellipse(c,3,breath,22,24,torso,'#443529',2);
    line(c,[[-6,-9],[-1,-13],[8,-12]],'#f3c19733',2);
    line(c,[[-6,10],[-1,14],[8,13]],'#261d192d',2);
    let left={x:27,y:-23},right={x:23,y:23};
    const attack=f.attack;
    let twist=0;
    if(f.blocking){left={x:33,y:-11};right={x:32,y:11};}
    if(attack){
      const punch=PUNCHES[attack.type];
      const p=attack.time;
      const wind=attack.windup;
      const extension=p<=wind?Math.pow(p/Math.max(.01,wind),2):Math.max(0,1-(p-wind)/Math.max(.01,(attack.duration-wind)*.72));
      const reach=punch.range*(f.reach||1)-28;
      const hand=attack.hand==='left'?left:right;
      hand.x=mix(hand.x,reach,extension);
      hand.y=mix(hand.y,attack.type==='body'?9:attack.hand==='left'?-5:5,extension);
      if(attack.type==='hook')hand.y+=Math.sin(extension*Math.PI)*-29;
      twist=extension*(attack.hand==='left'?.16:-.19);
      if(settings.extraEffects!==false && extension>.55){
        c.save();c.globalAlpha=.17;line(c,[[23,attack.hand==='left'?-23:23],[hand.x-5,hand.y]],'#f6e3ae',8);c.restore();
      }
    }
    c.rotate(twist);
    for(const [hand,side] of [[left,-1],[right,1]]){
      const elbow={x:mix(5,hand.x,.48)-2,y:side*(29-Math.min(12,(hand.x-25)*.15))};
      line(c,[[3,side*20],[elbow.x,elbow.y],[hand.x-7,hand.y]],'#49352b',14);
      line(c,[[3,side*20],[elbow.x,elbow.y],[hand.x-7,hand.y]],f.skin,10);
      line(c,[[3,side*20-2],[elbow.x,elbow.y-2]],'#f9d6a42e',3);
    }
    // Neck, hair cap, ears and nose retain a recognizable direction at phone size.
    ellipse(c,8,breath,14,15,f.skin,'#48382c',2);
    ellipse(c,6,-12+breath,4,3,f.skin);ellipse(c,6,12+breath,4,3,f.skin);
    ellipse(c,5,breath,12,14,f.hair);
    c.beginPath();c.moveTo(12,-10+breath);c.quadraticCurveTo(20,breath,12,10+breath);c.fillStyle=f.skin;c.fill();
    ellipse(c,20,breath,4,3,f.skin,'#5c3b2b',1);
    line(c,[[15,-6+breath],[17,-5+breath]],'#2f2623',2);line(c,[[15,6+breath],[17,5+breath]],'#2f2623',2);
    if(f.hitFlash>0)ellipse(c,7,breath,14,15,`rgba(255,226,158,${Math.min(.55,f.hitFlash*2)})`);
    glove(c,left.x,left.y,f.gloves,Math.atan2(left.y+18,left.x-2)*.2,f.blockFlash||0);
    glove(c,right.x,right.y,f.gloves,Math.atan2(right.y-18,right.x-2)*.2,f.blockFlash||0);
    if(f.counter>0){c.save();c.rotate(-f.angle-twist);c.fillStyle='#fff0a5';c.font='bold 12px system-ui';c.textAlign='center';c.fillText('COUNTER WINDOW',0,-49);c.restore();}
    c.restore();
  }
  function referee(c, state, time) {
    const a=state.fighters[0],b=state.fighters[1];
    let x=400+(a.y+b.y<600?35:-35),y=(a.y+b.y<600?455:135);
    if(state.phase==='knockdown'){const f=state.fighters[state.knockdown?.fighter||0];x=clamp(f.x+105,110,690);y=clamp(f.y-60,100,480);}
    c.save();c.translate(x,y);c.scale(.85,.85);ellipse(c,0,8,20,16,'#1b342d44');
    line(c,[[-7,10],[-10,29]],'#1c2c2b',9);line(c,[[7,10],[11,29]],'#1c2c2b',9);
    ellipse(c,0,0,18,14,'#d3d7bf','#526250',2);
    line(c,[[-15,-2],[-24,11]],'#a17b5d',7);line(c,[[15,-2],[state.phase==='knockdown'?26:23,state.phase==='knockdown'?-18:12]],'#a17b5d',7);
    ellipse(c,0,-5,9,10,'#aa866a','#604c39',1.5);ellipse(c,-1,-8,8,6,'#535547');c.restore();
  }
  function render(state, view = {}) {
    if(!width)resize();
    const now=view.time ?? performance.now()/1000;
    const dt=Math.min(.05,Math.max(0,now-lastTime));lastTime=now;
    setupCamera(state,!!view.menu,!!view.touch,dt);
    ctx.setTransform(dpr,0,0,dpr,0,0);backdrop(!!view.menu);
    shake=Math.max(0,shake-dt*29);
    const shift=settings.screenShake && !view.paused?shake:0;
    ctx.save();applyWorld(ctx,Math.sin(now*91)*shift,Math.cos(now*83)*shift*.6);
    arena();
    drawRopes(ctx,false);
    if(state){
      referee(ctx,state,now);
      for(const f of [...state.fighters].sort((a,b)=>a.y-b.y))fighter(ctx,f,now,view.menu);
    }
    drawRopes(ctx,true);
    if(!view.paused){
      for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=90*dt;}
      for(const label of labels){label.life-=dt;label.y-=20*dt;}
    }
    particles=particles.filter(p=>p.life>0);labels=labels.filter(l=>l.life>0);
    for(const p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ellipse(ctx,p.x,p.y,p.size,p.size,p.color);}
    ctx.globalAlpha=1;
    for(const l of labels){ctx.save();ctx.translate(l.x,l.y);ctx.scale(1,1/camera.sy);ctx.globalAlpha=clamp(l.life*2.5,0,1);ctx.font='800 14px system-ui';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#23352d';ctx.strokeText(l.text,0,0);ctx.fillStyle=l.color;ctx.fillText(l.text,0,0);ctx.restore();}
    ctx.restore();
    const vignette=ctx.createRadialGradient(width*.5,height*.48,Math.min(width,height)*.24,width*.5,height*.48,Math.max(width,height)*.72);
    vignette.addColorStop(0,'#03080a00');vignette.addColorStop(1,'#03080a99');ctx.fillStyle=vignette;ctx.fillRect(0,0,width,height);
  }
  resize();
  return {render,event,resize,setSettings,get camera(){return {...camera}},clear(){particles=[];labels=[];shake=0;cameraMode='';layoutKey='';}};
}
