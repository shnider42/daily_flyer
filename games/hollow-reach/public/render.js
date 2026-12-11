import { getLimbPoints, MAP_BOUNDS } from './world.js?v=0.3.0';
import { SIGHT, getSightOccluders, buildVisibilityPolygon, sightRayDistance, canSeePoint } from './visibility.js?v=0.3.0';
import { renderBudget, AutoResolution, FrameTelemetry } from './render-budget.js?v=0.3.0';
import { drawRemains, drawDebris, drawWoundOverlay } from './remains.js?v=0.3.0';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (x, y = 0) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123; return n - Math.floor(n); };
const rect = (c, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
const path = (c, pts, fill, stroke, width = 1) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); } };
const line = (c, pts, color, width = 1) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = color; c.lineWidth = width; c.stroke(); };
const ellipse = (c, x, y, rx, ry, fill, stroke = null, width = 1) => { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); } };
const panel = (c, x, y, w, h, fill, edge = '#4e5d63', cut = 7) => path(c, [[x + cut, y], [x + w - cut, y], [x + w, y + cut], [x + w, y + h - cut], [x + w - cut, y + h], [x + cut, y + h], [x, y + h - cut], [x, y + cut]], fill, edge);
const text = (c, s, x, y, size = 12, color = '#8a9d9e', align = 'left', weight = 500) => { c.font = `${weight} ${size}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y); };
const bolts = (c, x, y, w, h) => { for (const [px, py] of [[x + 6, y + 6], [x + w - 6, y + 6], [x + 6, y + h - 6], [x + w - 6, y + h - 6]]) { ellipse(c, px, py, 2, 2, '#10171a'); line(c, [[px - 1, py - 1], [px + 1, py]], '#778386', .8); } };
// Soft light is a reusable texture. Creating/rasterizing dozens of gradients
// per frame at desktop resolution was a substantial Canvas submission cost.
const glowSprites = new Map();
const glow = (c, x, y, r, color, alpha = 1) => {
  if (r <= 0 || alpha <= 0) return;
  let sprite = glowSprites.get(color);
  if (!sprite) {
    sprite = document.createElement('canvas'); sprite.width = sprite.height = 192;
    const sc = sprite.getContext('2d'), gradient = sc.createRadialGradient(96, 96, 0, 96, 96, 96);
    if (color === 'flashlight') { gradient.addColorStop(0, 'rgba(0,0,0,.85)'); gradient.addColorStop(.45, 'rgba(0,0,0,.72)'); }
    else if (color === 'volumetric') { gradient.addColorStop(0, '#bfdcca09'); gradient.addColorStop(.4, '#b4c9b107'); }
    else gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    sc.fillStyle = gradient; sc.fillRect(0, 0, 192, 192);
    if (glowSprites.size >= 48) glowSprites.delete(glowSprites.keys().next().value);
    glowSprites.set(color, sprite);
  }
  c.save(); c.globalAlpha *= alpha; c.drawImage(sprite, x - r, y - r, r * 2, r * 2); c.restore();
};

/** Canvas-only presentation. Simulation retains all hitboxes, collision and damage. */
export class Renderer {
  constructor(canvas, game, settings = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.settings = settings;
    this.camera = { x: game.player?.x || 360, y: game.player?.y || 1660, zoom: 1 };
    this.width = 1; this.height = 1; this.dpr = 1;
    this.clock = 0; this.shake = 0; this.lastGame = game; this.cacheKey = null;
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d');
    this.mapCanvas = document.createElement('canvas');
    this.staticCanvas = document.createElement('canvas');
    this.grainCanvas = document.createElement('canvas');
    this.backdropCanvas = document.createElement('canvas');
    this.atmosphereCanvas = document.createElement('canvas');
    this.memoryCanvas = document.createElement('canvas');
    this.memoryCtx = this.memoryCanvas.getContext('2d');
    this.menuCanvas = document.createElement('canvas');
    this.damageCanvas = document.createElement('canvas');
    this.propSprites = new WeakMap(); this.remainsSprites = new WeakMap(); this.decalSprites = new WeakMap();
    this.autoResolution = new AutoResolution(); this.telemetry = new FrameTelemetry();
    this.stats = {frameMs:0,avgFrameMs:0,frameIntervalMs:0,fps:0,cacheMs:0,visibilityMs:0,backgroundMs:0,worldMs:0,lightingMs:0,overlayMs:0,frames:0};
    this.makeGrain();
    this.stars = Array.from({length: 180}, (_, i) => ({x: hash(i + 9) * 2400, y: hash(i + 31, 2) * 1600, s: hash(i, 4) > .97 ? 1.8 : .5 + hash(i, 8), a: .15 + hash(i, 5) * .5}));
    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, window.devicePixelRatio || 1);
  }

  resize(width, height, dpr = 1) {
    this.width = Math.max(1, width); this.height = Math.max(1, height);
    this.deviceDpr = dpr;
    const quality = this.settings.quality || 'auto';
    if (this._quality && this._quality !== quality) { this.autoResolution.tier = 0; this.autoResolution.reset(performance.now()); }
    this._quality = quality;
    const budget = renderBudget(this.width, this.height, dpr, this.settings.quality, this.autoResolution.tier);
    this.dpr = budget.scale;
    this.canvas.width = budget.width; this.canvas.height = budget.height;
    this.canvas.style.width = `${this.width}px`; this.canvas.style.height = `${this.height}px`;
    // Lighting is deliberately lower resolution; its soft gradients do not need retina detail.
    this.lightScale = budget.lightScale;
    this.lightCanvas.width = budget.lightWidth;
    this.lightCanvas.height = budget.lightHeight;
    this.buildScreenCache();
    this.stats.backingWidth = this.canvas.width; this.stats.backingHeight = this.canvas.height;
    this.stats.lightWidth = this.lightCanvas.width; this.stats.lightHeight = this.lightCanvas.height;
    this.stats.dpr = this.dpr;
    this.stats.quality = budget.quality; this.stats.qualityScale = this.dpr;
    this.stats.autoTier = this.autoResolution.tier;
    this.stats.backend = 'Canvas 2D';
  }

  buildScreenCache() {
    // Gradients and grain have no time-dependent content. Rasterize once on
    // resize instead of rebuilding two full-screen gradients every frame.
    for (const canvas of [this.backdropCanvas,this.atmosphereCanvas,this.menuCanvas,this.damageCanvas]) { canvas.width=this.canvas.width;canvas.height=this.canvas.height; }
    const c=this.backdropCanvas.getContext('2d',{alpha:false});
    c.setTransform(this.dpr,0,0,this.dpr,0,0);
    const g=c.createRadialGradient(this.width*.79,this.height*.18,1,this.width*.79,this.height*.18,this.width*.7);
    g.addColorStop(0,'#102730');g.addColorStop(.5,'#07131d');g.addColorStop(1,'#02050b');
    c.fillStyle=g;c.fillRect(0,0,this.width,this.height);
    const a=this.atmosphereCanvas.getContext('2d');
    a.setTransform(this.dpr,0,0,this.dpr,0,0);
    const v=a.createRadialGradient(this.width*.5,this.height*.5,Math.min(this.width,this.height)*.17,this.width*.5,this.height*.5,Math.max(this.width,this.height)*.68);
    v.addColorStop(0,'#00000000');v.addColorStop(.65,'#00040925');v.addColorStop(1,'#00030bce');
    a.fillStyle=v;a.fillRect(0,0,this.width,this.height);
    a.globalAlpha=.24;a.fillStyle=a.createPattern(this.grainCanvas,'repeat');a.fillRect(0,0,this.width,this.height);a.globalAlpha=1;
    const menu=this.menuCanvas.getContext('2d');menu.setTransform(this.dpr,0,0,this.dpr,0,0);
    const shade=menu.createLinearGradient(0,0,this.width,0);shade.addColorStop(0,'#03080ce8');shade.addColorStop(.36,'#040a0fd9');shade.addColorStop(.65,'#06101852');shade.addColorStop(1,'#02070b05');menu.fillStyle=shade;menu.fillRect(0,0,this.width,this.height);
    const damage=this.damageCanvas.getContext('2d');damage.setTransform(this.dpr,0,0,this.dpr,0,0);
    const hit=damage.createRadialGradient(this.width/2,this.height/2,this.height*.2,this.width/2,this.height/2,this.width*.7);hit.addColorStop(0,'#9c301600');hit.addColorStop(1,'#9d2c17');damage.fillStyle=hit;damage.fillRect(0,0,this.width,this.height);
  }

  screenToWorld(x, y) { return { x: (x - this.width / 2) / this.camera.zoom + this.camera.x, y: (y - this.height / 2) / this.camera.zoom + this.camera.y }; }
  worldToScreen(x, y) { return { x: (x - this.camera.x) * this.camera.zoom + this.width / 2, y: (y - this.camera.y) * this.camera.zoom + this.height / 2 }; }
  visible(x, y, r = 100) { const s = this.worldToScreen(x, y); return s.x > -r * this.camera.zoom && s.y > -r * this.camera.zoom && s.x < this.width + r * this.camera.zoom && s.y < this.height + r * this.camera.zoom; }

  makeGrain() {
    this.grainCanvas.width = 128; this.grainCanvas.height = 128;
    const c = this.grainCanvas.getContext('2d'); const data = c.createImageData(128, 128);
    for (let i = 0; i < data.data.length; i += 4) { const v = hash(i, 3) > .5 ? 230 : 0; data.data[i] = v; data.data[i + 1] = v; data.data[i + 2] = v; data.data[i + 3] = 7 + Math.floor(hash(i, 1) * 13); }
    c.putImageData(data, 0, 0);
  }

  buildCache(game) {
    const floors = game.floors || game.rooms || [];
    const b = MAP_BOUNDS || { x: 0, y: 0, w: 3520, h: 2240 };
    this.bounds = b; this.staticScale = Math.min(1, 4200 / Math.max(b.w, b.h));
    this.staticCanvas.width = Math.ceil((b.w + 120) * this.staticScale);
    this.staticCanvas.height = Math.ceil((b.h + 120) * this.staticScale);
    const c = this.staticCanvas.getContext('2d'); c.scale(this.staticScale, this.staticScale); c.translate(60 - (b.x || 0), 60 - (b.y || 0));
    // Deep structural shadows are painted before floors; seams never obscure collision boundaries.
    for (const f of floors) { c.shadowBlur = 20; c.shadowOffsetY = 12; c.shadowColor = '#000'; rect(c, f.x - 12, f.y - 12, f.w + 24, f.h + 24, '#080c10'); }
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    for (let fi = 0; fi < floors.length; fi++) {
      const f = floors[fi];
      const room = (game.rooms || []).find(r => f.x >= r.x - 1 && f.y >= r.y - 1 && f.x + f.w <= r.x + r.w + 1 && f.y + f.h <= r.y + r.h + 1);
      const kind = `${room?.kind || ''} ${room?.name || ''}`.toLowerCase();
      const warm = /react|engine|power/.test(kind), clean = /med|clinic|triage|decon/.test(kind);
      c.save(); c.beginPath(); c.rect(f.x, f.y, f.w, f.h); c.clip();
      rect(c, f.x, f.y, f.w, f.h, warm ? '#2f2c29' : clean ? '#2c383d' : '#262e33');
      const tile = room ? 80 : 56;
      for (let x = Math.floor(f.x / tile) * tile; x < f.x + f.w; x += tile) for (let y = Math.floor(f.y / tile) * tile; y < f.y + f.h; y += tile) {
        const n = hash(x, y); const shade = warm ? Math.floor(40 + n * 9) : Math.floor(39 + n * 10);
        rect(c, x + 2, y + 2, tile - 4, tile - 4, warm ? `rgb(${shade + 5},${shade + 1},${shade - 2})` : `rgb(${shade},${shade + 8},${shade + 12})`);
        line(c, [[x + 3, y + tile - 2], [x + 3, y + 3], [x + tile - 3, y + 3]], '#ffffff0c');
        line(c, [[x + tile - 2, y + 3], [x + tile - 2, y + tile - 2], [x + 3, y + tile - 2]], '#00000080', 2);
        if (n > .73) { line(c, [[x + 14, y + 22], [x + 29, y + 23]], '#a7b2af10', 1); line(c, [[x + 38, y + 56], [x + 49, y + 52]], '#05080975', 1); }
        if (n < .32) { rect(c, x + 12, y + 12, 3, 3, '#0b1114'); rect(c, x + tile - 15, y + tile - 15, 3, 3, '#0b1114'); }
      }
      // Recessed service channels and rubberized inset walking surfaces.
      if (!room || f.w < 210 || f.h < 210) {
        const horizontal = f.w > f.h;
        const gx = horizontal ? f.x : f.x + f.w * .27, gy = horizontal ? f.y + f.h * .27 : f.y;
        const gw = horizontal ? f.w : f.w * .46, gh = horizontal ? f.h * .46 : f.h;
        rect(c, gx, gy, gw, gh, '#0f171c');
        if (horizontal) for (let x = gx; x < gx + gw; x += 10) line(c, [[x, gy], [x, gy + gh]], '#39464c', 3);
        else for (let y = gy; y < gy + gh; y += 10) line(c, [[gx, y], [gx + gw, y]], '#39464c', 3);
        c.setLineDash([35, 27]); line(c, horizontal ? [[f.x, f.y + 15], [f.x + f.w, f.y + 15]] : [[f.x + 15, f.y], [f.x + 15, f.y + f.h]], '#bca36944', 3); c.setLineDash([]);
      } else {
        c.strokeStyle = warm ? '#a7773b55' : '#859b9d24'; c.lineWidth = 2; c.strokeRect(f.x + 25, f.y + 25, f.w - 50, f.h - 50);
        c.strokeStyle = '#070e144f'; c.lineWidth = 8; c.strokeRect(f.x + 14, f.y + 14, f.w - 28, f.h - 28);
        // Large worn environmental stencil. It remains part of the world instead of the HUD.
        c.save(); c.globalAlpha = .24;
        text(c, (room.name || 'LACUNA').toUpperCase(), f.x + 40, f.y + f.h - 54, Math.min(30, f.w / 17), '#a9b7b6', 'left', 700);
        text(c, `LACUNA  /  DECK C  /  ${String((game.rooms || []).indexOf(room) + 1).padStart(2, '0')}`, f.x + 42, f.y + f.h - 34, 11, '#a9b7b6');
        c.restore();
        for (let i = 0; i < 20; i++) {
          const x = f.x + 30 + hash(fi * 43 + i) * (f.w - 60), y = f.y + 30 + hash(fi * 23 + i, 3) * (f.h - 60);
          c.save(); c.translate(x, y); c.rotate(hash(i, fi) * TAU); rect(c, -3, -1, 4 + hash(i, 6) * 14, 2, '#b2bab616'); c.restore();
        }
      }
      c.restore();
    }
    // Exterior windows: dark wells with reflected starlight and reinforced mullions.
    for (let i = 0; i < (game.rooms || []).length; i++) {
      const r = game.rooms[i]; if (r.w < 300 || r.h < 250) continue;
      if (/transit|tram|obser|record|archive/i.test(`${r.name} ${r.kind}`)) {
        const x = r.x + 65, y = r.y + 12, w = r.w - 130, h = 42;
        panel(c, x - 6, y - 7, w + 12, h + 14, '#0c151b', '#52636a', 8);
        const g = c.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#02050e'); g.addColorStop(1, '#163d4d'); rect(c, x, y, w, h, g);
        for (let j = 0; j < 30; j++) { const sx = x + hash(j + i) * w, sy = y + hash(j + i, 4) * h; rect(c, sx, sy, 1, 1, '#9db6bd77'); }
        for (let p = x + 70; p < x + w; p += 85) { rect(c, p, y, 7, h, '#1e2a32'); line(c, [[p + 6, y], [p + 6, y + h]], '#6f858b'); }
        line(c, [[x, y + h], [x + w, y + h]], '#83d9df88', 2);
      }
    }
    this.drawWalls(c, game.walls || []);
    this.cacheKey = `${(game.walls || []).length}-${floors.length}-${(game.rooms || []).length}`;
    this.lastGame = game;
    this.propSprites = new WeakMap(); this.remainsSprites = new WeakMap(); this.decalSprites = new WeakMap();
    this._sightPose = null; this._seenPose = null; this._geometrySnapshot = null;
    this.resetExploration(game);
  }

  resetExploration(game) {
    this.memoryScale = .34;
    this.memoryCanvas.width = Math.ceil((this.bounds.w + 120) * this.memoryScale);
    this.memoryCanvas.height = Math.ceil((this.bounds.h + 120) * this.memoryScale);
    this._memoryGame = game; this._memoryVisited = game.mapVisited; this._memoryTime = game.time || 0;
    this._memoryPose = null;
    // Saved exploration only reconstructs fixed architecture. No enemy, corpse,
    // loot, door state, or effect is ever copied into the remembered layer.
    const visited = id => game.mapVisited?.has?.(id) || Array.isArray(game.mapVisited) && game.mapVisited.includes(id);
    const c = this.memoryCtx, b = this.bounds;
    c.setTransform(this.memoryScale, 0, 0, this.memoryScale, (60 - (b.x || 0)) * this.memoryScale, (60 - (b.y || 0)) * this.memoryScale);
    c.save(); c.beginPath();
    for (const room of game.rooms || []) if (visited(room.id)) c.rect(room.x - 9, room.y - 9, room.w + 18, room.h + 18);
    c.clip();
    c.drawImage(this.staticCanvas, (b.x || 0) - 60, (b.y || 0) - 60, this.staticCanvas.width / this.staticScale, this.staticCanvas.height / this.staticScale);
    c.restore();
  }

  prepareVisibility(game) {
    const p = game.player;
    this.nearOccluders = getSightOccluders(game, p, SIGHT.range + 80);
    const previous = this._geometrySnapshot, objects = this.nearOccluders;
    let geometryChanged = !previous || previous.length !== objects.length * 4;
    for (let i = 0; !geometryChanged && i < objects.length; i++) {
      const r = objects[i], offset = i * 4;
      geometryChanged = previous[offset] !== r.x || previous[offset + 1] !== r.y || previous[offset + 2] !== r.w || previous[offset + 3] !== r.h || this._geometryOwners[i] !== (r.source || r);
    }
    if (geometryChanged) {
      this._geometrySnapshot = new Float64Array(objects.length * 4);
      this._geometryOwners = objects.map(r => r.source || r);
      for (let i = 0; i < objects.length; i++) { const r = objects[i], offset = i * 4; this._geometrySnapshot.set([r.x, r.y, r.w, r.h], offset); }
      this._geometryRevision = (this._geometryRevision || 0) + 1;
    }
    const old = this._sightPose;
    const rebuild = !old || old.game !== game || p.x !== old.x || p.y !== old.y || geometryChanged;
    if (rebuild) {
      this.sightPolygon = buildVisibilityPolygon(p, objects);
      this._sightPose = {game, x: p.x, y: p.y};
    }
    this.stats.visibilityRebuilt = rebuild;

    const polygonPath = screen => {
      const result = new Path2D();
      for (let i = 0; i < this.sightPolygon.length; i++) {
        const point = this.sightPolygon[i], s = screen ? this.worldToScreen(point.x, point.y) : point;
        const x = s.x + (screen ? this.shakeX : 0), y = s.y + (screen ? this.shakeY : 0);
        if (i) result.lineTo(x, y); else result.moveTo(x, y);
      }
      result.closePath(); return result;
    };
    const fieldPath = screen => {
      const result = new Path2D(), s = screen ? this.worldToScreen(p.x, p.y) : p, z = screen ? this.camera.zoom : 1;
      const x = s.x + (screen ? this.shakeX : 0), y = s.y + (screen ? this.shakeY : 0), a = p.a || 0;
      result.moveTo(x + SIGHT.near * z, y); result.arc(x, y, SIGHT.near * z, 0, TAU); result.closePath();
      result.moveTo(x, y); result.arc(x, y, SIGHT.range * z, a - SIGHT.halfAngle, a + SIGHT.halfAngle); result.closePath();
      return result;
    };
    if (rebuild) this.sightPath = polygonPath(false);
    this.screenSightPath = polygonPath(true);
    this.fieldPath = fieldPath(false); this.screenFieldPath = fieldPath(true);
    this.terrainSightPath = new Path2D(this.sightPath);
    // Reveal the top of an encountered obstruction itself, while retaining the
    // strict front-face polygon for creatures and all other live information.
    if (rebuild || this._seenPose !== p.a) this.seenOccluders = this.nearOccluders.filter(r => {
      const points = [[clamp(p.x, r.x, r.x + r.w), clamp(p.y, r.y, r.y + r.h)], [r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]];
      return points.some(([x, y]) => canSeePoint(game, x, y, {occluders: this.nearOccluders}));
    });
    this._seenPose = p.a;
    for (const r of this.seenOccluders) this.terrainSightPath.rect(r.x - .1, r.y - .1, r.w + .2, r.h + .2);
    if (this._memoryGame !== game || this._memoryVisited !== game.mapVisited || (game.time || 0) < this._memoryTime) this.resetExploration(game);
    this._memoryTime = game.time || 0;
    this.rememberArchitecture(game);
  }

  clipSight(c, screen = false, terrain = false) {
    c.clip(screen ? this.screenSightPath : terrain ? this.terrainSightPath : this.sightPath);
    c.clip(screen ? this.screenFieldPath : this.fieldPath);
  }

  pointVisible(game, x, y) {
    return canSeePoint(game, x, y, {occluders: this.nearOccluders});
  }

  rememberArchitecture(game) {
    const p = game.player, key = this._geometryRevision;
    const old = this._memoryPose;
    if (old && Math.hypot(p.x - old.x, p.y - old.y) < 8 && Math.abs(p.a - old.a) < .035 && key === old.key) return;
    this._memoryPose = {x: p.x, y: p.y, a: p.a, key};
    const c = this.memoryCtx, b = this.bounds, ax = (b.x || 0) - 60, ay = (b.y || 0) - 60;
    const left = clamp(p.x - SIGHT.range - 80 - ax, 0, this.staticCanvas.width / this.staticScale);
    const top = clamp(p.y - SIGHT.range - 80 - ay, 0, this.staticCanvas.height / this.staticScale);
    const right = clamp(p.x + SIGHT.range + 80 - ax, 0, this.staticCanvas.width / this.staticScale);
    const bottom = clamp(p.y + SIGHT.range + 80 - ay, 0, this.staticCanvas.height / this.staticScale);
    c.save(); this.clipSight(c, false, true);
    if (right > left && bottom > top) c.drawImage(this.staticCanvas, left * this.staticScale, top * this.staticScale, (right - left) * this.staticScale, (bottom - top) * this.staticScale, ax + left, ay + top, right - left, bottom - top);
    c.restore();
  }

  drawWalls(c, walls) {
    for (const w of walls) {
      if (!w.w || !w.h) continue;
      rect(c, w.x - 4, w.y + 8, w.w + 8, w.h + 10, '#000000b0');
      rect(c, w.x - 2, w.y - 2, w.w + 4, w.h + 4, '#070c10');
      const g = c.createLinearGradient(w.x, w.y, w.x, w.y + w.h); g.addColorStop(0, '#3e4a51'); g.addColorStop(.3, '#29343b'); g.addColorStop(1, '#141c23');
      rect(c, w.x, w.y, w.w, w.h, g);
      rect(c, w.x, w.y, w.w, 3, '#69747a88'); rect(c, w.x, w.y + w.h - 5, w.w, 5, '#0b1218');
      if (w.w > w.h && w.w > 70) {
        rect(c, w.x + 9, w.y + 6, w.w - 18, Math.max(2, w.h - 15), '#1a252b');
        for (let x = w.x + 50; x < w.x + w.w; x += 90) { rect(c, x, w.y, 8, w.h, '#35424a'); line(c, [[x + 1, w.y], [x + 1, w.y + w.h]], '#69757a55'); }
        line(c, [[w.x + 5, w.y + w.h - 9], [w.x + w.w - 5, w.y + w.h - 9]], '#0a1014', 3);
      } else if (w.h > 70) {
        rect(c, w.x + 6, w.y + 9, Math.max(2, w.w - 15), w.h - 18, '#19252c');
        for (let y = w.y + 50; y < w.y + w.h; y += 90) { rect(c, w.x, y, w.w, 8, '#35424a'); line(c, [[w.x, y + 1], [w.x + w.w, y + 1]], '#69757a55'); }
      }
    }
  }

  backdrop(c) {
    c.drawImage(this.backdropCanvas, 0, 0, this.width, this.height);
    for (const star of this.stars) {
      const x = ((star.x - this.camera.x * .04) % this.width + this.width) % this.width;
      const y = ((star.y - this.camera.y * .04) % this.height + this.height) % this.height;
      c.globalAlpha = star.a; rect(c, x, y, star.s, star.s, '#b2c5d2');
    }
    c.globalAlpha = 1;
  }

  worldTransform(c) {
    c.translate(this.width / 2 + this.shakeX, this.height / 2 + this.shakeY);
    c.scale(this.camera.zoom, this.camera.zoom); c.translate(-this.camera.x, -this.camera.y);
  }

  render(game, dt = .016, options = {}) {
    if (!game?.player || !this.ctx) return;
    const started = performance.now();
    const active = !options.menu && !options.paused && !options.map && !document.hidden;
    if (active && (!this._activeTelemetry || this._telemetryGame !== game)) {
      this.telemetry = new FrameTelemetry(); this.autoResolution.reset(started);
      this.stats.fps = 0; this.stats.frameP95Ms = 0; this.stats.longFrames = 0;
      this.stats.avgFrameMs = 0; this._drawFrames = 0; this._lastRenderAt = 0;
    }
    this.stats.frameIntervalMs = active && this._lastRenderAt ? started - this._lastRenderAt : 0;
    if (active) this.telemetry.record(this.stats.frameIntervalMs,this.stats);
    this._lastRenderAt = active ? started : 0; this._activeTelemetry = active; this._telemetryGame = game;
    this.stats.passive = !active;
    dt = Math.min(Math.max(dt || .016, .001), .08); if (!options.paused && !options.map) this.clock += dt;
    this.options = options; this.game = game;
    if (!this.cacheKey || this.lastGame !== game) this.buildCache(game);
    const cached = performance.now();this.stats.cacheMs=cached-started;
    const p = game.player;
    const compact = this.width < 820;
    const displayScale = compact ? .78 : clamp(Math.min(this.width / 1360, this.height / 900), .9, 1.6);
    const targetZoom = clamp((this.settings.zoom || 1) * displayScale, .52, 2.4);
    this.camera.zoom += (targetZoom - this.camera.zoom) * Math.min(1, dt * 8);
    const lookAhead = options.menu ? -this.width * .13 / this.camera.zoom : 65;
    const tx = options.menu ? p.x + lookAhead : p.x + Math.cos(p.a || 0) * lookAhead;
    const ty = p.y + (options.menu ? -25 : Math.sin(p.a || 0) * lookAhead * .6);
    const ease = this.settings.reducedMotion ? 1 : Math.min(1, dt * 6.5);
    this.camera.x += (tx - this.camera.x) * ease; this.camera.y += (ty - this.camera.y) * ease;
    if ((p.flash || 0) > 0) this.shake = Math.max(this.shake, (p.weapon === 1 ? 3.8 : 2.2) * (this.settings.shake ?? .45));
    if ((p.hit || 0) > 0) this.shake = Math.max(this.shake, 4 * (this.settings.shake ?? .45));
    this.shake = Math.max(0, this.shake - dt * 22);
    this.shakeX = this.settings.reducedMotion ? 0 : Math.sin(this.clock * 125) * this.shake;
    this.shakeY = this.settings.reducedMotion ? 0 : Math.cos(this.clock * 159) * this.shake * .7;
    this.prepareVisibility(game);
    const visibilityDone = performance.now(); this.stats.visibilityMs = visibilityDone - cached;
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    this.backdrop(c);
    const backgroundDone=performance.now();this.stats.backgroundMs=backgroundDone-visibilityDone;
    c.save(); this.worldTransform(c);
    const b = this.bounds;
    // Submit only the visible source rectangle. In software renderers drawing
    // the entire 8.6M-pixel atlas can resample far more than the viewport uses.
    const atlasX=(b.x||0)-60,atlasY=(b.y||0)-60,z=this.camera.zoom;
    const left=clamp(this.camera.x-this.width/(2*z)-16-atlasX,0,this.staticCanvas.width/this.staticScale);
    const top=clamp(this.camera.y-this.height/(2*z)-16-atlasY,0,this.staticCanvas.height/this.staticScale);
    const right=clamp(this.camera.x+this.width/(2*z)+16-atlasX,0,this.staticCanvas.width/this.staticScale);
    const bottom=clamp(this.camera.y+this.height/(2*z)+16-atlasY,0,this.staticCanvas.height/this.staticScale);
    if(right>left&&bottom>top) {
      c.save(); c.globalAlpha = .22;
      c.drawImage(this.memoryCanvas,left*this.memoryScale,top*this.memoryScale,(right-left)*this.memoryScale,(bottom-top)*this.memoryScale,atlasX+left,atlasY+top,right-left,bottom-top);
      c.restore();
      c.save(); this.clipSight(c, false, true);
      c.drawImage(this.staticCanvas,left*this.staticScale,top*this.staticScale,(right-left)*this.staticScale,(bottom-top)*this.staticScale,atlasX+left,atlasY+top,right-left,bottom-top);
      c.restore();
    }
    // This is a hard geometry clip, not an opacity effect. Raising scene
    // brightness cannot reveal any live information outside actual sight.
    c.save(); this.clipSight(c);
    this.drawDecals(c, game);
    for (const d of game.doors || []) if (this.visible(d.x + d.w / 2, d.y + d.h / 2, Math.max(d.w, d.h))) this.drawDoor(c, d, game);
    for (const prop of game.props || []) if (!prop.removed && this.visible(prop.x, prop.y, Math.max(prop.w || 40, prop.h || 40) + 100)) this.drawProp(c, prop, game);
    for (const terminal of game.terminals || []) if (this.visible(terminal.x, terminal.y, 100)) this.drawTerminal(c, terminal, game);
    for (const pickup of game.pickups || []) if (!pickup.collected && this.visible(pickup.x, pickup.y, 50)) this.drawPickup(c, pickup, game);
    for (const e of game.enemies || []) {
      if (!this.visible(e.x, e.y, 120)) continue;
      c.save();
      if (e.emerging > 0) c.globalAlpha = clamp(1 - e.emerging / .95, .12, 1);
      this.drawEnemy(c, e, game);
      c.restore();
    }
    this.drawPlayer(c, p, game);
    this.drawProjectiles(c, game);
    this.drawEffects(c, game);
    c.restore();
    c.save(); this.clipSight(c, false, true);
    for (const obstruction of this.seenOccluders) {
      if (obstruction.source) this.drawProp(c, obstruction.source, game);
      else if ((game.doors || []).includes(obstruction)) this.drawDoor(c, obstruction, game);
    }
    c.restore();
    c.restore();
    const worldDone=performance.now();this.stats.worldMs=worldDone-backgroundDone;
    this.lighting(c, game);
    const lightingDone=performance.now();this.stats.lightingMs=lightingDone-worldDone;
    c.save(); this.worldTransform(c); this.clipSight(c); this.drawEmissive(c, game); if(options.locator&&!options.menu)this.drawLocator(c,game); c.restore();
    this.atmosphere(c, game, options);
    if (!options.menu) {
      this.objectiveIndicator(c, game);
      if (options.map) this.drawMap(c, game);
      else if (options.minimap !== false && this.width > 950 && this.height > 550) this.drawMiniMap(c, game);
      this.drawReticle(c, game, options);
    }
    const done=performance.now();this.stats.overlayMs=done-lightingDone;this.stats.frameMs=done-started;
    this.stats.avgFrameMs=this._drawFrames?this.stats.avgFrameMs*.94+this.stats.frameMs*.06:this.stats.frameMs;this._drawFrames=(this._drawFrames||0)+1;this.stats.frames++;
    if ((this.settings.quality || 'auto') === 'auto' && active && this._drawFrames > 30 && this.autoResolution.observe(this.stats.frameMs, this.stats.frameIntervalMs, done)) {
      // Resize backing layers only. CSS geometry, camera and pointer coordinates
      // remain unchanged, and no rendering preference is written to storage.
      this.resize(this.width, this.height, this.deviceDpr);
    }

  }

  drawDecals(c, game) {
    for (const d of game.decals || []) {
      if (!this.visible(d.x, d.y, 140)) continue;
      if (this.settings.gore === 'off' && !/scorch|burn|limb|sever/i.test(d.kind || '')) continue;
      const growing = d.growFor > 0 && (d.age || 0) < d.growFor;
      if (growing || d.settled === false) { this.drawDecalArt(c, d); continue; }
      const key = `${this.settings.gore}|${this.settings.corpseDetail}|${d.kind}|${d.part}|${d.scale}|${d.angle}`;
      let cached = this.decalSprites.get(d);
      if (!cached || cached.key !== key) {
        const size = Math.min(512, Math.ceil(130 * (d.scale || 1) + 24));
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
        const sc = canvas.getContext('2d'); sc.translate(size / 2 - d.x, size / 2 - d.y); this.drawDecalArt(sc, d);
        cached = {key, canvas, size}; this.decalSprites.set(d, cached);
      }
      c.drawImage(cached.canvas, d.x - cached.size / 2, d.y - cached.size / 2);
    }
  }

  drawDecalArt(c, d) {
    if (drawDebris(c, d, this.settings)) return;
    c.save(); c.translate(d.x, d.y); c.rotate(d.angle || 0);
    const growth = d.growFor ? .5 + .5 * clamp((d.age || 0) / d.growFor, 0, 1) : 1;
    const s = (d.scale || 1) * growth; c.scale(s, s);
    if (/limb|sever/i.test(d.kind || '')) {
      ellipse(c, 0, 3, 19, 9, this.settings.gore === 'off' ? '#111c21a0' : '#200c0bd0'); line(c, [[-12, 0], [-2, -3], [11, 3]], '#5d3c33', 8); line(c, [[-10, -2], [0, -4], [12, 1]], '#ab9c82', 4); line(c, [[11, 1], [24, -5]], '#bcbaa0', 2);
    } else if (/scorch|burn/i.test(d.kind || '')) {
      glow(c, 0, 0, 52, '#000000d0');
      for (let i = 0; i < 9; i++) line(c, [[0, 0], [Math.cos(i * 2.4) * (20 + hash(i) * 24), Math.sin(i * 2.4) * 32]], '#00000060', 2);
    } else {
      if (this.settings.gore === 'reduced') c.globalAlpha *= .35;
      ellipse(c, 0, 0, 25, 16, '#46161799'); ellipse(c, -5, 3, 17, 11, '#160c0b88');
      if (this.settings.gore !== 'reduced') for (let i = 0; i < 7; i++) ellipse(c, (hash(i + d.x) - .5) * 80, (hash(i + d.y) - .5) * 55, 1 + hash(i, 3) * 4, 1 + hash(i, 2) * 2, '#592123a0');
    }
    c.restore();
  }

  drawCorpse(c, body) {
    if (body.remains?.settled === false) { drawRemains(c, body, this.settings); return; }
    const state = body.remains || {}, limbs = body.limbs || {};
    const key = `${this.settings.gore}|${this.settings.corpseDetail}|${state.pose ?? body.pose}|${state.crush}|${body.wounds}|${body.type}|${body.suit}|${body.a ?? body.angle}|${limbs.armL}|${limbs.armR}|${limbs.legL}|${limbs.legR}`;
    let cached = this.remainsSprites.get(body);
    if (!cached || cached.key !== key) {
      const size = 240, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
      const sc = canvas.getContext('2d'); sc.translate(size / 2 - body.x, size / 2 - body.y); drawRemains(sc, body, this.settings);
      cached = {key, canvas, size}; this.remainsSprites.set(body, cached);
    }
    c.drawImage(cached.canvas, body.x - cached.size / 2, body.y - cached.size / 2);
  }

  drawDoor(c, d, game) {
    const vertical = d.h > d.w; const color = d.locked ? '#db8a4e' : '#7ed3d2';
    c.save(); c.translate(d.x + d.w / 2, d.y + d.h / 2); if (!vertical) c.rotate(Math.PI / 2);
    const thickness = vertical ? d.w : d.h, length = vertical ? d.h : d.w;
    rect(c, -thickness / 2 - 6, -length / 2 - 7, thickness + 12, length + 14, '#0a1016');
    rect(c, -thickness / 2 - 5, -length / 2 - 4, thickness + 10, 10, '#50606b'); rect(c, -thickness / 2 - 5, length / 2 - 6, thickness + 10, 10, '#50606b');
    if (!d.open) {
      const g = c.createLinearGradient(-thickness / 2, 0, thickness / 2, 0); g.addColorStop(0, '#34434d'); g.addColorStop(.5, '#52626b'); g.addColorStop(1, '#1e2a32');
      rect(c, -thickness / 2, -length / 2 + 5, thickness, length - 10, g);
      line(c, [[-thickness / 2, 0], [thickness / 2, 0]], '#081014', 3);
      for (let y = -length / 2 + 13; y < length / 2; y += 26) line(c, [[-thickness / 2 + 3, y], [thickness / 2 - 3, y]], '#111c2460', 2);
      rect(c, -2, -length / 2 + 8, 4, length / 2 - 16, color); rect(c, -2, 8, 4, length / 2 - 16, color);
      panel(c, -thickness / 2 - 7, -12, thickness + 14, 24, '#15232c', '#7b8a8f', 4);
      text(c, d.locked ? '×' : 'II', 0, 5, 15, color, 'center', 700);
    } else {
      rect(c, -thickness / 2, -length / 2 + 6, thickness, 10, '#455660'); rect(c, -thickness / 2, length / 2 - 16, thickness, 10, '#455660');
      for (let y = -length / 2 + 22; y < length / 2 - 12; y += 18) { rect(c, -thickness / 2 + 1, y, 2, 9, '#8dd8cf66'); rect(c, thickness / 2 - 3, y, 2, 9, '#8dd8cf66'); }
    }
    c.restore();
  }

  drawProp(c, p, game) {
    if (p.kind === 'body') { this.drawCorpse(c, p); return; }
    if (p.held || p.warning > 0 || p.explosive && p.hp < 10) { this.drawPropArt(c, p, game); return; }
    const key = `${game.power}|${p.kind}|${p.w}|${p.h}|${p.angle}|${p.breached}`;
    let cached = this.propSprites.get(p);
    if (!cached || cached.key !== key) {
      const size = Math.min(640, Math.ceil(Math.hypot(p.w || 44, p.h || 40) + 90));
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
      const sc = canvas.getContext('2d'); sc.translate(size / 2 - p.x, size / 2 - p.y); this.drawPropArt(sc, p, game);
      cached = {key, canvas, size}; this.propSprites.set(p, cached);
    }
    c.drawImage(cached.canvas, p.x - cached.size / 2, p.y - cached.size / 2);
  }

  drawPropArt(c, p, game) {
    const w = p.w || 44, h = p.h || 40, kind = (p.kind || '').toLowerCase();
    c.save(); c.translate(p.x, p.y); c.rotate(p.angle || 0);
    ellipse(c, 3, 9, w * .6, h * .54, '#0000006b');
    if (/canister|barrel/.test(kind) || p.explosive) {
      const r = Math.min(w, h) * .44;
      ellipse(c, 0, 0, r, r, '#381c1a', '#101316', 4);
      const g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#aa5b3f'); g.addColorStop(.5, '#763526'); g.addColorStop(1, '#3b1c1b');
      ellipse(c, 0, 0, r - 3, r - 3, g, '#ae735653', 2);
      rect(c, -r + 2, -5, r * 2 - 4, 10, '#a5a091'); rect(c, -r + 2, -2, r * 2 - 4, 4, '#272c2a');
      ellipse(c, 0, 0, 5, 5, '#22272a', '#c7b69a', 2);
      line(c, [[-4, -r + 6], [4, -r + 6]], '#edb66c', 2);
      if (p.hp < 10) glow(c, 0, 0, 37, '#f9793255', .7 + Math.sin(this.clock * 12) * .2);
    } else if (/bed|gurney/.test(kind)) {
      panel(c, -w / 2 - 4, -h / 2 - 4, w + 8, h + 8, '#161f25', '#617176');
      panel(c, -w / 2 + 3, -h / 2 + 3, w - 6, h - 6, '#6c7875', '#9caaa0');
      rect(c, -w / 2 + 8, -h / 2 + 9, w - 16, h * .18, '#87988e');
      rect(c, -w / 2 + 5, h * .1, w - 10, 7, '#293c40'); rect(c, -w / 2 + 5, h * .33, w - 10, 5, '#3a4f51');
      line(c, [[-w / 2 - 5, -h / 2 + 15], [-w / 2 - 5, h / 2 - 10]], '#81908e', 4); line(c, [[w / 2 + 5, -h / 2 + 15], [w / 2 + 5, h / 2 - 10]], '#81908e', 4);
      if (hash(p.x, p.y) > .3) { c.globalAlpha = .75; path(c, [[-w * .24, -h * .25], [w * .19, -h * .21], [w * .29, h * .3], [w * .12, h * .43], [-w * .21, h * .34]], '#374847', '#91a29a44'); c.globalAlpha = 1; ellipse(c, 2, -h * .29, 10, 8, '#484539'); }
      bolts(c, -w / 2 - 4, -h / 2 - 4, w + 8, h + 8);
    } else if (/bench/.test(kind)) {
      const horizontal = w > h;
      const bw = horizontal ? w : h, bh = horizontal ? h : w;
      if (!horizontal) c.rotate(Math.PI / 2);
      panel(c, -bw / 2, -bh / 2, bw, bh, '#26353b', '#84928c', 4);
      rect(c, -bw / 2 + 4, -bh / 2 + 3, bw - 8, 7, '#5b6a67');
      const seats = Math.max(2, Math.round(bw / 45));
      for (let i = 0; i < seats; i++) {
        const sx = -bw / 2 + 4 + i * (bw - 8) / seats, sw = (bw - 8) / seats - 3;
        panel(c, sx, -bh / 2 + 13, sw, bh - 18, '#515f59', '#809081', 3);
        line(c, [[sx + 4, -bh / 2 + 16], [sx + sw - 4, -bh / 2 + 16]], '#acb19a55');
      }
      for (const sx of [-bw / 2 + 4, bw / 2 - 4]) { rect(c, sx - 2, -bh / 2 - 3, 4, bh + 6, '#9aa597'); }
    } else if (/vent/.test(kind)) {
      panel(c, -w / 2, -h / 2, w, h, '#1a2529', '#6a7475', 4);
      rect(c, -w / 2 + 6, -h / 2 + 7, w - 12, h - 14, '#090f13');
      const trembling = p.warning > 0 && !this.settings.reducedMotion ? Math.sin(this.clock * 29) * 1.25 : 0;
      if (p.breached) {
        path(c, [[-w * .4, -h * .35], [-w * .15, -h * .43], [w * .08, -h * .29], [w * .39, -h * .4], [w * .33, h * .36], [w * .12, h * .3], [-w * .32, h * .4]], '#04080c', '#65716d', 2);
        for (const [x, y, angle] of [[-w * .35, h * .22, -.5], [w * .31, -h * .25, .6]]) {
          c.save(); c.translate(x, y); c.rotate(angle); line(c, [[0, 0], [w * .31, 0]], '#737f7e', 3); c.restore();
        }
      } else for (let y = -h / 2 + 11; y < h / 2 - 5; y += 8) { line(c, [[-w / 2 + 6, y + trembling], [w / 2 - 6, y - trembling]], '#4b595e', 3); line(c, [[-w / 2 + 6, y + 2 + trembling], [w / 2 - 6, y + 2 - trembling]], '#1e2a31', 2); }
      if (p.warning > 0) { line(c, [[-w / 2 + 7, -h / 2 + 3], [w / 2 - 7, -h / 2 + 3]], '#b89b6e', 2); }
      bolts(c, -w / 2, -h / 2, w, h);
    } else if (/machin|reactor|generator/.test(kind)) {
      panel(c, -w / 2, -h / 2, w, h, '#1c272e', '#6e7774');
      const horizontal = w > h;
      for (let j = -2; j <= 2; j++) {
        const x = horizontal ? j * w * .15 : 0, y = horizontal ? 0 : j * h * .15;
        const rw = horizontal ? w * .11 : w * .7, rh = horizontal ? h * .7 : h * .11;
        panel(c, x - rw / 2, y - rh / 2, rw, rh, '#465257', '#74817e', 4);
        rect(c, x - rw * .25, y - rh * .4, rw * .5, rh * .8, '#131f24');
        if (game.power) rect(c, x - 2, y - rh * .25, 4, rh * .5, '#a6d7cf');
      }
      bolts(c, -w / 2, -h / 2, w, h); line(c, [[-w / 2 - 4, -h * .3], [-w / 2 - 18, -h * .3], [-w / 2 - 18, h * .5]], '#6e5140', 8);
      line(c, [[-w / 2 - 4, -h * .3 - 2], [-w / 2 - 18, -h * .3 - 2], [-w / 2 - 18, h * .5]], '#ab78524a', 2);
    } else if (/console|cabinet/.test(kind)) {
      panel(c, -w / 2, -h / 2, w, h, '#293841', '#63747a');
      rect(c, -w / 2 + 7, -h / 2 + 6, w - 14, h * .54, '#081b22');
      for (let i = 0; i < 4; i++) rect(c, -w / 2 + 11, -h / 2 + 11 + i * 5, Math.max(4, (w - 25) * hash(p.x + i)), 2, '#6cb8ba88');
      for (let x = -w / 2 + 10; x < w / 2 - 8; x += 8) rect(c, x, h * .2, 4, 4, x > 0 ? '#ac7250' : '#8fa5a0');
      bolts(c, -w / 2, -h / 2, w, h);
    } else if (/body/.test(kind)) {
      ellipse(c, 0, 5, w * .6, h * .45, '#451b1d77');
      line(c, [[-17, 5], [-33, 12], [-44, 9]], '#5e5c50', 11); line(c, [[-17, -5], [-34, -8], [-44, -17]], '#575748', 11);
      path(c, [[-22, -12], [6, -16], [16, -7], [9, 17], [-20, 14]], '#3b4645', '#79786a');
      line(c, [[3, -13], [20, -24], [33, -16]], '#5b5a4f', 7); line(c, [[4, 13], [18, 22], [29, 13]], '#5b5a4f', 7); ellipse(c, 23, 0, 10, 8, '#958b72');
      rect(c, -13, -7, 6, 14, '#774740');
    } else if (/pipe/.test(kind)) {
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#1b272c'); g.addColorStop(.3, '#6b6b5e'); g.addColorStop(.55, '#4a4b41'); g.addColorStop(1, '#1a252a');
      rect(c, -w / 2, -h / 2, w, h, g);
      for (let x = -w / 2 + 10; x < w / 2; x += 45) { rect(c, x, -h / 2 - 3, 7, h + 6, '#27383d'); line(c, [[x + 2, -h / 2 - 3], [x + 2, h / 2 + 3]], '#7e8273', 2); }
    } else {
      const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, '#566063'); g.addColorStop(1, '#2a343c');
      panel(c, -w / 2, -h / 2, w, h, g, '#74817d');
      panel(c, -w / 2 + 7, -h / 2 + 7, w - 14, h - 14, '#2e3d44', '#19272d', 4);
      line(c, [[-w / 2 + 10, -h / 2 + 9], [w / 2 - 10, h / 2 - 9]], '#66716b', 5); line(c, [[w / 2 - 10, -h / 2 + 9], [-w / 2 + 10, h / 2 - 9]], '#66716b', 5);
      panel(c, -7, -8, 14, 16, '#293235', '#8e8f79', 2);
      rect(c, -w / 2 + 6, -h / 2 + 3, w - 12, 4, '#b29762'); bolts(c, -w / 2, -h / 2, w, h);
    }
    c.restore();
  }

  drawTerminal(c, t, game) {
    const active = !t.used, color = t.kind === 'power' ? '#d2a571' : '#8bd8d1';
    c.save(); c.translate(t.x, t.y);
    ellipse(c, 0, 10, 38, 25, '#00000088');
    panel(c, -30, -23, 60, 49, '#283c47', '#849c9e', 8);
    panel(c, -25, -19, 50, 30, '#071a22', '#44606a', 3);
    rect(c, -20, -13, 31, 2, active ? color : '#506a70'); rect(c, -20, -7, 18, 2, '#3e7b84'); rect(c, -20, -1, 25, 2, '#3e7b84');
    rect(c, 15, -12, 5, 11, active ? color : '#2e4c52');
    for (let i = 0; i < 6; i++) rect(c, -19 + i * 7, 17, 4, 3, i === 5 ? '#ce8555' : '#718a8d');
    if (active) {
      c.globalAlpha = .6 + Math.sin(this.clock * 2) * .15; line(c, [[-36, -32], [-36, -37], [-30, -37]], color); line(c, [[36, -32], [36, -37], [30, -37]], color); c.globalAlpha = 1;
      text(c, t.label || 'TERMINAL', 0, -43, 10, '#a4c1bf', 'center', 600);
    }
    c.restore();
  }

  drawPickup(c, p) {
    c.save(); c.translate(p.x, p.y); const bob = Math.sin(this.clock * 2 + p.x) * 1.5;
    ellipse(c, 0, 6, 12, 6, '#0008'); c.translate(0, bob);
    const kind = p.kind || ''; const color = /med|health/i.test(kind) ? '#c6d7b0' : /stasis/i.test(kind) ? '#a3bae6' : /key/i.test(kind) ? '#d7c38d' : '#91c8c4';
    panel(c, -11, -8, 22, 16, '#354c50', '#8baba9', 3);
    if (/med|health/i.test(kind)) { rect(c, -2, -5, 4, 10, color); rect(c, -5, -2, 10, 4, color); }
    else if (/key|card/i.test(kind)) { rect(c, -6, -4, 12, 3, color); rect(c, 2, 1, 5, 2, color); }
    else { for (let i = -1; i < 2; i++) rect(c, i * 5 - 1, -4, 3, 8, color); }
    line(c, [[-15, -11], [-15, -14], [-11, -14]], `${color}aa`); line(c, [[15, 11], [15, 14], [11, 14]], `${color}aa`);
    c.restore();
  }

  drawPlayer(c, p) {
    c.save(); c.translate(p.x, p.y); c.rotate(p.a || 0);
    const move = p.move || 0, stride = Math.sin(this.clock * (move > .8 ? 12 : 8)) * 5 * move;
    ellipse(c, -1, 6, 29, 22, '#000000aa');
    // Two distinct boots, knee plates and articulated upper legs.
    for (const side of [-1, 1]) {
      const x = -14 + stride * side;
      line(c, [[-4, side * 8], [x, side * 12], [x - 9, side * 12]], '#111b21', 11);
      line(c, [[-6, side * 8], [x, side * 11]], '#536167', 7);
      panel(c, x - 9, side * 12 - 5, 12, 10, '#293e48', '#718183', 3);
    }
    const body = c.createLinearGradient(-16, -16, 14, 17); body.addColorStop(0, '#8d9a96'); body.addColorStop(.45, '#4e626b'); body.addColorStop(1, '#233841');
    path(c, [[-16, -11], [-10, -17], [7, -16], [16, -8], [14, 11], [7, 17], [-11, 15], [-17, 7]], body, '#a6b3aa', 1);
    // Ribbed engineer suit and the unmistakable cyan spinal meter.
    for (let i = 0; i < 4; i++) line(c, [[-8 + i * 5, -12], [-5 + i * 5, 0], [-8 + i * 5, 12]], '#0e2530', 2.5);
    panel(c, -19, -9, 10, 18, '#11232d', '#6e807f', 3);
    const hp = clamp(p.hp / (p.maxHp || 100), 0, 1);
    for (let i = 0; i < 5; i++) { const col = i < hp * 5 ? (hp < .3 ? '#e77b62' : '#97eee2') : '#26434b'; rect(c, -16, -6 + i * 3, 5, 2, col); }
    panel(c, -5, -23, 18, 11, '#a08b6c', '#d0b58c', 4); line(c, [[0, -20], [9, -20]], '#4d4439', 2);
    panel(c, -5, 13, 18, 11, '#766f5c', '#b7a98b', 4); line(c, [[0, 20], [9, 20]], '#443e36', 2);
    const reload = p.reloading > 0 ? Math.sin(this.clock * 10) * 4 : 0;
    line(c, [[8, -17], [20, -9], [25, 3]], '#2a414c', 7); line(c, [[8, 18], [20, 18], [29, 11 + reload]], '#2a414c', 8);
    line(c, [[9, -18], [19, -10]], '#9da799', 3); line(c, [[8, 18], [20, 17]], '#9c9d87', 3);
    // Helmet with slotted visor and a pressure hose along the neck.
    panel(c, 4, -10, 21, 21, '#455b63', '#adbbb2', 6);
    path(c, [[15, -8], [23, -5], [23, 6], [15, 8]], '#0c252e', '#769b9d');
    for (let i = -1; i <= 1; i++) line(c, [[18 + i * 2, -5], [18 + i * 2, 5]], '#9de7dc', 1);
    line(c, [[5, -9], [1, -12], [-6, -9]], '#283b42', 3);
    // Gun geometry changes visibly between the cutter and scatter weapon.
    c.save(); c.translate(27, 10 + reload); c.rotate(p.reloading > 0 ? -.25 : 0);
    if (p.weapon === 1) {
      panel(c, -7, -5, 30, 11, '#766e5f', '#baa889', 3); rect(c, 17, -8, 10, 17, '#243942'); rect(c, 24, -5, 6, 11, '#a2ac9e'); rect(c, -3, -2, 14, 4, '#152a32');
    } else {
      panel(c, -8, -6, 28, 13, '#8f9d91', '#c8c9ad', 3); rect(c, -2, -3, 13, 6, '#223f48'); rect(c, 2, -2, 5, 4, '#84d5d0');
      const length = p.rotate ? 8 : 17; rect(c, 17, -length / 2, 6, length, '#667e80');
      for (let i = -1; i <= 1; i++) rect(c, 20 + (p.rotate ? i * 3 : 0), i * (p.rotate ? 2 : 6) - 1, 6, 2, '#b7eee4');
    }
    c.restore();
    if (p.hit > 0) { c.globalAlpha = Math.min(.55, p.hit); ellipse(c, 0, 0, 22, 22, '#e7846355'); }
    c.restore();
    if (p.heldProp) {
      const held = p.heldProp;
      const hx = typeof held === 'object' && Number.isFinite(held.x) ? held.x : p.x + Math.cos(p.a) * 70;
      const hy = typeof held === 'object' && Number.isFinite(held.y) ? held.y : p.y + Math.sin(p.a) * 70;
      c.save(); c.globalAlpha = .45; c.setLineDash([3, 7]); line(c, [[p.x, p.y], [hx, hy]], '#a1c9eb', 1.5); c.setLineDash([]); ellipse(c, hx, hy, 28, 28, null, '#9bd8e9', 1); c.restore();
    }
  }

  drawEnemy(c, e, game) {
    const dead = e.dead || e.hp <= 0;
    const type = String(e.type || '').toLowerCase();
    const bulk = /brute|bulk|warden/.test(type), small = /skitter|crawler|swarm/.test(type), spitter = /spit|spore/.test(type);
    const size = bulk ? 1.45 : small ? .8 : 1;
    let points = [];
    try { points = getLimbPoints(e) || []; } catch (_) { /* Art is allowed to survive partially loaded enemy data. */ }
    if (dead) { this.drawCorpse(c, e); return; }
    const stasis = e.stasis > 0; const gait = stasis ? Math.sin(this.clock * .8 + (e.seed || 0)) : Math.sin(this.clock * (small ? 16 : 8) + (e.seed || 0));
    const bone = stasis ? '#a7c7cd' : bulk ? '#c1b18e' : '#c1b99d'; const flesh = stasis ? '#426978' : '#73554a';
    c.save();
    ellipse(c, e.x + 3, e.y + 8, 34 * size, 23 * size, '#0009');
    // The rendered extremities share the simulation's real limb positions.
    for (const limb of points) {
      if (limb.hp <= 0) continue;
      const isArm = /arm/i.test(limb.id), left = /L|left/.test(limb.id);
      const a = e.a || 0, localX = isArm ? 2 : -10, localY = (left ? -1 : 1) * (isArm ? 12 : 8) * size;
      const sx = e.x + Math.cos(a) * localX - Math.sin(a) * localY, sy = e.y + Math.sin(a) * localX + Math.cos(a) * localY;
      const mx = (sx + limb.x) * .5 - Math.cos(a) * (isArm ? 11 : 3) * size, my = (sy + limb.y) * .5 - Math.sin(a) * (isArm ? 11 : 3) * size;
      line(c, [[sx, sy], [mx, my], [limb.x, limb.y]], '#172124', isArm ? 13 * size : 11 * size);
      line(c, [[sx - 1, sy - 2], [mx, my - 2], [limb.x, limb.y - 2]], flesh, isArm ? 8 * size : 7 * size);
      line(c, [[mx, my - 3], [limb.x, limb.y - 3]], bone, 3 * size);
      if (isArm) {
        const bladeAngle = a + (left ? -.3 : .3);
        path(c, [[limb.x - Math.cos(a) * 6, limb.y - Math.sin(a) * 6], [limb.x + Math.cos(bladeAngle) * 26 * size, limb.y + Math.sin(bladeAngle) * 26 * size], [limb.x + Math.cos(a + Math.PI / 2) * (left ? -5 : 5), limb.y + Math.sin(a + Math.PI / 2) * (left ? -5 : 5)]], bone, '#e0d5ac55');
      } else { line(c, [[limb.x - Math.cos(a) * 4, limb.y - Math.sin(a) * 4], [limb.x + Math.cos(a) * 8, limb.y + Math.sin(a) * 8]], bone, 4); }
    }
    c.translate(e.x, e.y); c.rotate(e.a || 0); c.scale(size, size);
    const crawl = (e.limbs?.legL || 0) <= 0 || (e.limbs?.legR || 0) <= 0;
    c.translate(gait * (crawl ? 1 : .7), 0);
    path(c, [[-20, -11], [-11, -18], [5, -16], [17, -9], [19, 8], [5, 17], [-13, 14]], flesh, '#b0947355', 2);
    // Open rib cage, raised vertebrae and broken work-suit remnants.
    ellipse(c, 2, 0, 11, 10, '#29191a');
    for (let i = 0; i < 4; i++) {
      const x = -10 + i * 6;
      line(c, [[x - 3, -14], [x + 2, -8], [x + 3, -3]], bone, 2.3);
      line(c, [[x - 3, 14], [x + 2, 8], [x + 3, 3]], bone, 2.3);
    }
    line(c, [[-19, 0], [13, 0]], '#a69c7e', 3);
    panel(c, -21, -9, 10, 19, '#343c38', '#686e59', 2);
    path(c, [[12, -8], [27, -7], [32, -1], [26, 9], [13, 9]], bone, '#e4d5b344');
    path(c, [[25, -4], [31, -2], [27, 5], [21, 6]], '#321d1c');
    line(c, [[22, -5], [25, -5]], '#e8d7a6', 1.5); line(c, [[20, 5], [25, 5]], '#e8d7a6', 1.5);
    if (bulk) { panel(c, -11, -24, 23, 10, '#6e7566', '#c7b798', 3); panel(c, -11, 15, 23, 10, '#6e7566', '#c7b798', 3); line(c, [[-2, -21], [8, -19]], '#4c312d', 3); }
    if (spitter) { ellipse(c, -4, 0, 12, 10, '#688267'); ellipse(c, -4, 0, 7, 6, '#c0b77e'); line(c, [[-11, -4], [2, 4]], '#ddd1aa66', 2); }
    if (e.hit > 0) { c.globalAlpha = Math.min(.5, e.hit * 2); path(c, [[-18, -14], [17, -12], [27, 5], [1, 16], [-20, 7]], '#e0ba9b'); }
    c.restore();
    drawWoundOverlay(c, e, this.settings);
    if (stasis) { c.save(); c.globalAlpha = .5 + Math.sin(this.clock * 7) * .1; ellipse(c, e.x, e.y, 43 * size, 34 * size, null, '#83c6e1', 1); c.setLineDash([5, 12]); ellipse(c, e.x, e.y, 47 * size, 38 * size, null, '#a6d8ef', 1); c.setLineDash([]); c.restore(); }
  }

  drawProjectiles(c, game) {
    for (const p of game.projectiles || []) {
      if (!this.visible(p.x, p.y, 200) && !this.visible(p.px ?? p.x, p.py ?? p.y, 200)) continue;
      const kind = p.kind || 'beam';
      if (/spit/.test(kind)) { glow(c, p.x, p.y, 20, '#b3ba554a'); ellipse(c, p.x, p.y, 5, 4, '#c7c879'); line(c, [[p.px ?? p.x, p.py ?? p.y], [p.x, p.y]], '#babe7355', 3); }
      else {
        c.save(); c.globalAlpha = clamp((p.life || .08) * 10, .15, 1);
        line(c, [[p.px ?? p.x, p.py ?? p.y], [p.x, p.y]], p.color || '#80e9ed55', kind === 'bullet' ? 4 : 7);
        line(c, [[p.px ?? p.x, p.py ?? p.y], [p.x, p.y]], p.color || '#c6fffb', 1.5); c.restore();
      }
    }
  }

  drawEffects(c, game) {
    const budget = this.settings.particles === 0 ? 20 : 100;
    const effects = game.effects || [];
    for (let index = Math.max(0, effects.length - budget); index < effects.length; index++) {
      const fx = effects[index];
      if (!this.visible(fx.x, fx.y, (fx.radius || 60) + 100)) continue;
      if (!this.pointVisible(game, fx.x, fx.y)) continue;
      const bloodEffect = fx.gore !== false && /hit|sever|spray|blood/.test(fx.type);
      if (this.settings.gore === 'off' && bloodEffect) continue;
      const t = clamp(1 - fx.life / (fx.maxLife || .4), 0, 1), alpha = 1 - t;
      const radius = fx.radius || 45; c.save(); c.translate(fx.x, fx.y);
      if (/explosion/.test(fx.type)) {
        glow(c, 0, 0, radius * (.5 + t), '#e89c4566', alpha);
        ellipse(c, 0, 0, radius * t, radius * t, null, `rgba(224,145,74,${alpha * .7})`, 3 + alpha * 8);
        for (let i = 0; i < 14; i++) { const a = i * 2.399; const rr = radius * t * (.4 + hash(i, 4) * .7); glow(c, Math.cos(a) * rr, Math.sin(a) * rr, 15 + t * 25, t < .4 ? '#c97036aa' : '#35322d99', alpha); }
      } else if (/stasis|stomp|kinetic|heal/.test(fx.type)) {
        const color = /stomp/.test(fx.type) ? '#c7ae85' : /heal/.test(fx.type) ? '#b8d7a5' : '#91cde2';
        c.globalAlpha = alpha * .7; ellipse(c, 0, 0, 8 + radius * t, 8 + radius * t, null, color, 1 + alpha * 3);
        if (/stasis|kinetic/.test(fx.type)) { c.setLineDash([10, 8]); ellipse(c, 0, 0, 5 + radius * t * .8, 5 + radius * t * .8, null, color, 1); c.setLineDash([]); }
      } else if (/muzzle/.test(fx.type)) {
        c.rotate(fx.a || 0); c.globalAlpha = alpha;
        path(c, [[0, -5], [14, -3], [32 * alpha, 0], [15, 4], [0, 5]], '#dbfff0');
        glow(c, 5, 0, 50 * alpha, '#70d9e577');
      } else {
        const blood = bloodEffect, fluid = blood || fx.material === 'acid';
        c.globalAlpha = alpha;
        const n = this.settings.particles === 0 || blood && this.settings.gore === 'reduced' ? 3 : blood ? 10 : 7;
        for (let i = 0; i < n; i++) {
          const a = (fx.a || 0) + (hash(i + fx.x, fx.y) - .5) * (blood ? 4 : 6);
          const speed = 20 + hash(i, fx.x) * (blood ? 65 : 90), x = Math.cos(a) * speed * t, y = Math.sin(a) * speed * t + 18 * t * t;
          if (fluid) ellipse(c, x, y, (1 - t) * 4 + 1, 2, fx.color || '#97473a');
          else line(c, [[x, y], [x - Math.cos(a) * 7 * alpha, y - Math.sin(a) * 7 * alpha]], '#f0d6a0', 1.5);
        }
      }
      c.restore();
    }
  }

  rayDistance(x, y, a, distance, game) {
    return sightRayDistance(this.nearOccluders || getSightOccluders(game), x, y, a, distance);
  }

  visibilityPath(c, x, y, angle, spread, range, count, game, screen = true) {
    const start = screen ? this.worldToScreen(x, y) : {x, y};
    c.beginPath(); c.moveTo(start.x, start.y);
    for (let i = 0; i <= count; i++) {
      const a = angle - spread / 2 + spread * i / count; const d = this.rayDistance(x, y, a, range, game);
      const pt = screen ? this.worldToScreen(x + Math.cos(a) * d, y + Math.sin(a) * d) : { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
      c.lineTo(pt.x, pt.y);
    }
    c.closePath();
  }

  lighting(c, game) {
    const lc = this.lightCtx, p = game.player, brightness = clamp(this.settings.brightness ?? 1, .65, 1.75);
    lc.setTransform(this.lightScale, 0, 0, this.lightScale, 0, 0); lc.globalCompositeOperation = 'source-over'; lc.clearRect(0, 0, this.width, this.height);
    lc.save(); this.clipSight(lc, true);
    const fixtures = game.blackout > 0 ? .035 : 1;
    rect(lc, 0, 0, this.width, this.height, `rgba(0,6,12,${clamp(.79 - (brightness - 1) * .28 - (game.power && !game.blackout ? .07 : 0), .48, .87)})`);
    lc.globalCompositeOperation = 'destination-out';
    for (const r of game.rooms || []) {
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      if (!this.visible(cx, cy, Math.max(r.w, r.h))) continue;
      for (const [x, y] of [[r.x + 60, r.y + 70], [r.x + r.w - 60, r.y + r.h - 70]]) {
        if (!this.pointVisible(game, x, y)) continue;
        const s = this.worldToScreen(x, y); glow(lc, s.x + this.shakeX, s.y + this.shakeY, 220 * this.camera.zoom, 'rgba(0,0,0,.26)', fixtures);
      }
    }
    const ps = this.worldToScreen(p.x, p.y), z = this.camera.zoom, x = ps.x + this.shakeX, y = ps.y + this.shakeY;
    // All lights are already clipped by the exact endpoint-aware sight polygon.
    // Recasting another 208 rays for these same-origin circles/sectors added
    // CPU work without changing occlusion. Plain sectors retain the hard clip.
    glow(lc, x, y, 205 * z, 'rgba(0,0,0,.88)');
    lc.save(); lc.beginPath(); lc.moveTo(x, y); lc.arc(x, y, 600 * z, (p.a || 0) - .65, (p.a || 0) + .65); lc.closePath(); lc.clip();
    glow(lc, x, y, 620 * z, 'flashlight'); lc.restore();
    let flashes = 0;
    const effects = game.effects || [];
    for (let i = effects.length - 1; i >= 0 && flashes < 12; i--) {
      const e = effects[i];
      if (!/explosion|muzzle/.test(e.type) || !this.pointVisible(game, e.x, e.y)) continue;
      const s = this.worldToScreen(e.x, e.y); glow(lc, s.x + this.shakeX, s.y + this.shakeY, (e.type === 'explosion' ? 260 : 135) * z, 'rgba(0,0,0,.85)', clamp(e.life / (e.maxLife || .2), 0, 1)); flashes++;
    }
    lc.restore(); lc.globalCompositeOperation = 'source-over';
    c.drawImage(this.lightCanvas, 0, 0, this.width, this.height);
    c.save(); this.clipSight(c, true); c.beginPath(); c.moveTo(x, y); c.arc(x, y, 590 * z, (p.a || 0) - .625, (p.a || 0) + .625); c.closePath(); c.clip();
    glow(c, x, y, 580 * z, 'volumetric'); c.restore();
  }

  drawEmissive(c, game) {
    const p = game.player;
    for (let ri = 0; ri < (game.rooms || []).length; ri++) {
      const r = game.rooms[ri]; const amber = /power|react|engine/i.test(`${r.kind} ${r.name}`), red = !game.power && ri % 3 === 1;
      const col = game.blackout > 0 ? '#344449' : red ? '#a33d32' : amber ? '#ad854d' : '#6cb9bc';
      const x = r.x + 52, y = r.y + 23;
      if (this.visible(x, y, 220) && this.pointVisible(game, x, y)) {
        const flicker = this.settings.reducedMotion ? .8 : ri % 3 === 0 ? .8 + Math.sin(this.clock * 7.1 + ri) * Math.sin(this.clock * 3.7) * .15 : .9;
        glow(c, x + 33, y + 10, 130, `${col}24`, flicker);
        rect(c, x - 5, y - 5, 75, 11, '#09161c'); rect(c, x, y - 2, 65, 4, col); rect(c, x + 4, y - 1, 55, 2, red ? '#e39375' : '#bfded5');
        rect(c, x + 28, y - 4, 5, 8, '#1b2c34');
      }
      const bx = r.x + r.w - 28, by = r.y + r.h - 74;
      if (this.visible(bx, by, 100) && this.pointVisible(game, bx, by)) { glow(c, bx, by, 70, `${col}22`); rect(c, bx - 2, by - 16, 4, 32, col); }
    }
    for (const t of game.terminals || []) if (this.visible(t.x, t.y, 100) && this.pointVisible(game, t.x, t.y)) {
      glow(c, t.x, t.y, 70, t.used ? '#638e9c11' : '#65c5ca22'); rect(c, t.x - 19, t.y - 13, 30, 2, t.used ? '#48717b' : '#91d8d1');
    }
    for (const d of game.doors || []) if (this.visible(d.x + d.w / 2, d.y + d.h / 2, 150) && this.pointVisible(game, d.x + d.w / 2, d.y + d.h / 2)) {
      const color = d.locked ? '#b7794d' : '#82cbc5';
      if (d.h > d.w) { glow(c, d.x + d.w / 2, d.y + d.h / 2, 75, `${color}18`); rect(c, d.x + d.w / 2 - 1, d.y + 8, 2, 17, color); rect(c, d.x + d.w / 2 - 1, d.y + d.h - 25, 2, 17, color); }
      else { rect(c, d.x + 8, d.y + d.h / 2 - 1, 17, 2, color); rect(c, d.x + d.w - 25, d.y + d.h / 2 - 1, 17, 2, color); }
    }
    // Three aim guides stop exactly at opaque geometry.
    if (!(p.reloading > 0) && !this.options.menu) {
      c.save(); c.globalAlpha = .22; const a = p.a || 0;
      const startX = p.x + Math.cos(a) * 39 - Math.sin(a) * 10, startY = p.y + Math.sin(a) * 39 + Math.cos(a) * 10;
      const offsets = p.weapon === 1 ? [-.08, 0, .08] : p.rotate ? [0] : [-.026, 0, .026];
      for (const da of offsets) {
        const ray = a + da; const d = this.rayDistance(startX, startY, ray, 440, game); const ex = startX + Math.cos(ray) * d, ey = startY + Math.sin(ray) * d;
        const g = c.createLinearGradient(startX, startY, ex, ey); g.addColorStop(0, '#92e5db'); g.addColorStop(1, '#92e5db11'); line(c, [[startX, startY], [ex, ey]], g, .8);
        ellipse(c, ex, ey, 1.5, 1.5, '#c3f3e9');
      }
      c.restore();
    }
    const spineX = p.x - Math.cos(p.a || 0) * 14, spineY = p.y - Math.sin(p.a || 0) * 14;
    glow(c, spineX, spineY, 32, p.hp / (p.maxHp || 100) < .3 ? '#d55c433a' : '#69ddcd2a');
    // Small, honest player locator: visible at low brightness, never a giant player circle.
    if (this.settings.highContrast) { c.save(); c.setLineDash([4, 10]); ellipse(c, p.x, p.y, 32, 32, null, '#b7eee0aa', 2); c.restore(); }
  }

  atmosphere(c, game, options) {
    const p = game.player;
    if (this.settings.particles !== 0 && !this.settings.reducedMotion) {
      c.save(); c.globalAlpha = .25;
      for (let i = 0; i < 26; i++) {
        const x = ((hash(i) * this.width + this.clock * (3 + hash(i, 2) * 5) - this.camera.x * .22) % this.width + this.width) % this.width;
        const y = ((hash(i, 1) * this.height - this.clock * 3 - this.camera.y * .2) % this.height + this.height) % this.height;
        rect(c, x, y, hash(i, 2) > .9 ? 2 : 1, 1, '#c8d9c2');
      }
      c.restore();
    }
    c.drawImage(this.atmosphereCanvas,0,0,this.width,this.height);
    if ((p.hit || 0) > 0 || p.hp < (p.maxHp || 100) * .25) {
      const hit = clamp((p.hit || 0), 0, .5); const low = p.hp < (p.maxHp || 100) * .25 ? .08 + (this.settings.reducedMotion ? 0 : Math.sin(this.clock * 4) * .025) : 0;
      c.save(); c.globalAlpha = hit + low; c.drawImage(this.damageCanvas, 0, 0, this.width, this.height); c.restore();
    }
    if (options.menu) {
      c.drawImage(this.menuCanvas, 0, 0, this.width, this.height);
    }
  }

  objectiveIndicator(c, game) {
    const o = game.objective; if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return;
    const s = this.worldToScreen(o.x, o.y); const p = game.player;
    if (Math.hypot(p.x - o.x, p.y - o.y) < 100) return;
    const insetX = 48, top = this.width < 750 ? 150 : 125, bottom = this.width < 750 ? 250 : 118;
    const inside = s.x > insetX && s.x < this.width - insetX && s.y > top && s.y < this.height - bottom;
    const x = clamp(s.x, insetX, this.width - insetX), y = clamp(s.y, top, Math.max(top, this.height - bottom));
    c.save(); c.globalAlpha = inside ? .8 : .6;
    path(c, [[x, y - 7], [x + 7, y], [x, y + 7], [x - 7, y]], inside ? '#bbd7c319' : null, '#c6d8b9', 1);
    if (!inside) { const a = Math.atan2(s.y - y, s.x - x); c.translate(x, y); c.rotate(a); line(c, [[11, -3], [15, 0], [11, 3]], '#d0dcc0', 1); c.translate(-x, -y); }
    c.restore();
    if (inside) text(c, 'OBJECTIVE', x, y + 23, 10, '#bbd1b4', 'center', 600);
  }

  drawLocator(c,game) {
    if(typeof game.navigationPath!=='function')return;
    const p=game.player,key=`${Math.floor(p.x/40)},${Math.floor(p.y/40)},${game.progress},${game.tramTimer>0}`;
    const now=performance.now();
    if(this._routeGame!==game||!this._route||this._routeKey!==key&&now-(this._routeAt||0)>500){
      this._route=game.navigationPath();this._routeAt=now;this._routeKey=key;this._routeGame=game;
    }
    if(!this._route?.length)return;
    c.save();c.beginPath();for(const f of game.floors||game.rooms||[])c.rect(f.x,f.y,f.w,f.h);c.clip();
    c.beginPath();c.moveTo(p.x,p.y);for(const point of this._route)c.lineTo(point.x,point.y);
    c.strokeStyle='#8be4e32b';c.lineWidth=9;c.stroke();
    c.strokeStyle='#9eddd5aa';c.lineWidth=1.5;c.setLineDash([14,10]);c.lineDashOffset=-this.clock*26;c.stroke();c.setLineDash([]);
    const mark=this._route[Math.min(5,this._route.length-1)];
    ellipse(c,mark.x,mark.y,4,4,'#d0eee1');c.restore();
  }

  mapFloor(c, game, x, y, w, h, compact) {
    const b = this.bounds, padding = compact ? 8 : 28; const scale = Math.min((w - padding * 2) / b.w, (h - padding * 2) / b.h);
    const ox = x + (w - b.w * scale) / 2 - (b.x || 0) * scale, oy = y + (h - b.h * scale) / 2 - (b.y || 0) * scale;
    c.save(); c.translate(ox, oy); c.scale(scale, scale);
    const visited = r => game.mapVisited?.has ? game.mapVisited.has(r.id) : Array.isArray(game.mapVisited) ? game.mapVisited.includes(r.id) : true;
    for (const f of game.floors || game.rooms || []) { const seen = !f.id || visited(f); rect(c, f.x, f.y, f.w, f.h, seen ? '#1b353e' : '#102128'); c.strokeStyle = seen ? '#42626c' : '#273c47'; c.lineWidth = 1 / scale; c.strokeRect(f.x, f.y, f.w, f.h); }
    const p = game.player;
    for (const r of game.rooms || []) {
      const current = p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
      if (current) rect(c, r.x + 3 / scale, r.y + 3 / scale, Math.max(0, r.w - 6 / scale), Math.max(0, r.h - 6 / scale), '#42767d66');
      if (!compact) {
        const short = {medbay:'DECON',triage:'MEDICAL',service:'WORKSHOP',junction:'OBSERVATION',reactor:'REACTOR',records:'ARCHIVE',cargo:'CARGO',transit:'TRANSIT',tram:'TRAM',relay:'RELAY',coolant:'COOLANT'};
        const label = r.w * scale < 110 ? short[r.id] || (r.name || '').split(' ')[0] : (r.name || '').toUpperCase();
        text(c, label, r.x + r.w / 2, r.y + r.h / 2, (r.w * scale < 80 ? 8 : 10) / scale, current ? '#d4e7e0' : visited(r) ? '#819fa6' : '#4f6975', 'center', 600);
      }
    }
    for (const d of game.doors || []) rect(c, d.x, d.y, Math.max(d.w, 2 / scale), Math.max(d.h, 2 / scale), d.locked ? '#d79460' : d.open ? '#77bbb6' : '#597983');
    const o = game.objective;
    if (o && Number.isFinite(o.x)) { const r = (compact ? 4 : 7) / scale; path(c, [[o.x, o.y - r], [o.x + r, o.y], [o.x, o.y + r], [o.x - r, o.y]], '#d7ddb7', '#dde9c9', 1 / scale); }
    c.translate(p.x, p.y); c.rotate(p.a || 0); const pr = (compact ? 4 : 7) / scale;
    path(c, [[pr * 1.5, 0], [-pr, -pr], [-pr * .5, 0], [-pr, pr]], '#b4eee1', '#c7f7e9', .5 / scale);
    c.restore();
  }

  drawMiniMap(c, game) {
    const w = 182, h = 125, x = this.width - w - 28, y = 90;
    c.save(); c.globalAlpha = .76; panel(c, x, y, w, h, '#07141bb5', '#4a62684d', 5); this.mapFloor(c, game, x, y + 12, w, h - 17, true); text(c, 'DECK C', x + 10, y + 15, 10, '#7f9da4', 'left', 600); c.restore();
  }

  drawMap(c, game) {
    c.save(); rect(c, 0, 0, this.width, this.height, '#020911df');
    const w = Math.min(1050, this.width - 40), h = Math.min(690, this.height - 80), x = (this.width - w) / 2, y = (this.height - h) / 2;
    panel(c, x, y, w, h, '#0a1922f0', '#4d6b77', 12);
    if (this.options.mapChrome !== false) {
      text(c, 'LACUNA STATION', x + 28, y + 35, 18, '#d3e4dd', 'left', 600);
      text(c, 'DECK C  /  LOCAL ROUTE', x + 28, y + 56, 11, '#77989d', 'left', 600);
    }
    this.mapFloor(c, game, x + 14, y + 72, w - 28, h - 150, false);
    const o = game.objective;
    if (o) {
      const title = o.title || 'CURRENT OBJECTIVE', detail = o.detail || '';
      text(c, title, x + 28, y + h - 48, this.width < 600 ? 12 : 16, '#d1dcb8', 'left', 500);
      const maxChars = Math.floor((w - 56) / 6.2);
      text(c, detail.length > maxChars ? detail.slice(0, maxChars - 1) + '…' : detail, x + 28, y + h - 25, 12, '#8da6a9');
    }
    c.restore();
  }

  drawReticle(c, game, options) {
    if (!options.aim || options.map || this.width < 600 && !options.pointerLocked) return;
    const x = options.aim.x, y = options.aim.y; if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const p = game.player, world = this.screenToWorld(x, y);
    const enemy = this.pointVisible(game, world.x, world.y) && (game.enemies || []).find(e => !e.dead && e.hp > 0 && Math.hypot(e.x - world.x, e.y - world.y) < 50 && this.pointVisible(game, e.x, e.y));
    const color = enemy ? '#e0a78c' : ({teal:'#b9dcd6', amber:'#edc486', white:'#eff5ef'}[this.settings.aimColor] || '#b9dcd6');
    const style = this.settings.crosshairStyle || 'weapon', scale = clamp(this.settings.crosshairScale || 1, .75, 1.5);
    c.save(); c.globalAlpha = .9; c.translate(x, y); c.scale(scale, scale); c.translate(-x, -y);
    if (style === 'dot') { ellipse(c, x, y, 3.2, 3.2, color, '#071017', 1.5); }
    else if (style === 'ring') { ellipse(c, x, y, 11, 11, null, '#071017', 4); ellipse(c, x, y, 11, 11, null, color, 1.6); rect(c, x - 1, y - 1, 2, 2, color); }
    else if (style === 'cross') {
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const points = [[x + dx * 6, y + dy * 6], [x + dx * 16, y + dy * 16]]; line(c, points, '#071017', 4); line(c, points, color, 1.6); }
    }
    else if (p.weapon === 1) {
      ellipse(c, x, y, 13, 13, null, color, 1); line(c, [[x - 19, y], [x - 13, y]], color); line(c, [[x + 13, y], [x + 19, y]], color); line(c, [[x, y - 19], [x, y - 13]], color); line(c, [[x, y + 13], [x, y + 19]], color);
    } else {
      c.translate(x, y); c.rotate(p.rotate ? Math.PI / 2 : 0);
      line(c, [[-18, -6], [-18, 6]], color, 1); line(c, [[18, -6], [18, 6]], color, 1);
      for (const i of [-1, 0, 1]) rect(c, i * 9 - 1, -1, 2, 2, color);
    }
    c.restore();
  }
}
