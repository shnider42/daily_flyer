import { screenToWorld } from "./math.js";
import { SPORTS } from "../sports/rules.js";
import { SportsCamera } from "./sports-camera.js";
import { SkateIce } from "../sports/hockey-ice.js";
import { drawSkaters } from "../sports/hockey-skaters.js";
import { drawRinkDepth, drawBowl, BOWL_PAD, netOverlay } from "../sports/hockey-rink.js";
import { GOAL_INSET, NET_DEPTH, goalY, CAGE_DEPTH } from "../sports/hockey-geometry.js";
import { IceResolution, iceLights, puckDepth } from "../sports/hockey-detail.js";
const TAU = Math.PI * 2;
export class Arena {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.width = 0;
    this.height = 0;
    this.scale = 1;
    this.x = 0;
    this.y = 0;
    this.rules = SPORTS.hockey;
    this.trail = [];
    this.skateIce = new SkateIce();
    this.camera = new SportsCamera();
    this.resolution = new IceResolution();
    this.quality = "auto";
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
  }
  resize() {
    // CSS perspective changes the projected bounds, never the layout size.
    const r = (this.canvas.id === "field" ? this.canvas.parentElement : this.canvas).getBoundingClientRect();
    this.width = r.width;
    this.height = r.height;
    this.resolution.reset();
    this.sizeBuffer();
    const o = this.rules.id === "hockey" && this.opening;
    this.offsetX = o?.left || 0;
    this.offsetY = o?.top || 0;
    this.camera.resize(Math.max(1,r.width-this.offsetX-(o?.right||0)),
      Math.max(1,r.height-this.offsetY-(o?.bottom||0)),this.rules,o?.wide);
    this.canvas.style.transformOrigin = o
      ? (this.offsetX + this.camera.width/2) + "px " + (this.offsetY + this.camera.height/2) + "px"
      : "";
    this.rotated = this.camera.rotated;
  }
  sizeBuffer() {
    const {canvas,width,height} = this;
    const dpr = this.rules.id === "hockey" ?
      this.resolution.scale(width,height,devicePixelRatio || 1,this.quality) : Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(width*dpr)), h = Math.max(1, Math.round(height*dpr));
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    this.ctx.setTransform(w/(width||1),0,0,h/(height||1),0,0);
  }
  toWorld(input) {
    return screenToWorld(input, this.rotated);
  }
  draw(
    game,
    { guide = true, aim = [], preview = false, replay = null, reduced = false,
      camera = {}, dt = 1 / 60, icons = null, hybrid = true, quality = "auto",
      frameInterval = dt, active = true } = {},
  ) {
    if (this.rules !== game.rules) {
      this.rules = game.rules;
      this.trail = [];
      this.resize();
    }
    const ctx = this.ctx,
      w = this.width,
      h = this.height;
    if (!w || !h) return;
    const hockey = game.sport === "hockey",
      r = SPORTS[game.sport],
      state = replay || game;
    const depth = hockey && hybrid;
    if (hockey) {
      if (this.renderGame !== game || this.quality !== quality) this.resolution.reset();
      this.quality = quality;
      this.resolution.sample(frameInterval, active && !preview && quality === "auto");
      this.sizeBuffer();
    }
    this.camera.update({ game, state, settings: camera, dt, preview, reduced, replay: !!replay });
    if (this.tilt !== this.camera.tilt || this.tiltHeight !== this.camera.height) {
      this.tilt = this.camera.tilt;
      this.tiltHeight = this.camera.height;
      this.canvas.style.transform = this.camera.surfaceTransform;
    }
    this.scale = this.camera.scale;
    this.x = this.camera.x;
    this.y = this.camera.y;
    if (depth) {
      ctx.fillStyle = "#0d1d2b";
      ctx.fillRect(0,0,w,h);
    } else {
      this.backdrop(ctx,w,h,hockey);
    }
    // The ice and stands bleed to the physical edges. The camera and all
    // action indicators use the clear area between (or above) the thumbs.
    ctx.save();
    ctx.translate(this.offsetX, this.offsetY);
    ctx.save();
    ctx.translate(this.x, this.y);
    if (this.rotated) ctx.rotate(Math.PI / 2);
    ctx.scale(this.scale, this.scale);
    if (hockey) {
      ctx.save();
      ctx.scale(r.width / 680, r.height / 1080);
      this.rink(ctx,game.teams,depth,preview);
      ctx.restore();
    }
    else {
      ctx.save();
      ctx.scale(r.width / 680, r.height / 1080);
      this.pitch(ctx);
      ctx.restore();
    }
    if (!hockey && game.restartData && !replay) {
      const spot = game.restartData;
      ctx.strokeStyle = "#e3fa85";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 28, 0, TAU);
      ctx.stroke();
    }
    if (hockey && !preview && !reduced) {
      if (this.renderGame !== game || this.lastReplay !== !!replay) this.skateIce.reset();
      this.skateIce.draw(ctx, state, dt);
    } else if (this.skateIce.tracks.size) this.skateIce.reset();
    // Ball path is short and disappears on possession changes.
    if (this.renderGame !== game || this.lastOwner !== state.ball.owner || this.lastReplay !== !!replay || state.time < this.lastTime)
      this.trail = [];
    this.renderGame = game;
    this.lastOwner = state.ball.owner;
    this.lastReplay = !!replay;
    this.lastTime = state.time;
    if (!reduced) {
      this.trail.push({ x: state.ball.x, y: state.ball.y });
      if (this.trail.length > 7) this.trail.shift();
    }
    if (state.ball.owner === null && !reduced) {
      ctx.strokeStyle = hockey ? "#3f697855" : "#ffffff44";
      ctx.lineWidth = hockey ? 5 : 4;
      ctx.beginPath();
      this.trail.forEach((p, i) =>
        i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y),
      );
      ctx.stroke();
    }
    if (guide && !preview && !replay)
      aim.forEach((plan) => this.aimGuide(ctx, plan, state));
    const b = state.ball;
    if (guide && !preview && b.z > 8 && b.airTarget) {
      ctx.save();
      ctx.strokeStyle = "#f8edb79c";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.ellipse(b.airTarget.x, b.airTarget.y, 21, 15, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    const benchView = hockey && state.controllers?.some(seat => seat.id === game.localControllerId && seat.benched);
    if (depth) {
      drawSkaters(ctx, state, game.teams, {rotated:this.rotated,scale:this.scale,preview,reduced,benchView});
      this.nearNet(ctx,state);
    } else state.players.filter((p) => !p.offIce).forEach((p) =>
      this.player(
        ctx,
        p,
        game.teams[p.side],
        !benchView && p.id === state.controlled,
        hockey,
        state.time ?? game.time,
        preview,
        hockey && state.fight?.players?.includes(p.id),
      ),
    );
    if (hockey && !preview) {
      for (const p of state.players) {
        if (p.offIce) continue;
        const icon = icons?.get(p.id);
        const label = icon || (p.changing ? "↻" : p.callFlash > 0 ? "PASS" : p.moveTime > 0 ? p.skillName : "");
        if (!label) continue;
        ctx.save();
        ctx.translate(p.x,p.y);
        if (this.rotated) ctx.rotate(-Math.PI/2);
        ctx.scale(1/this.scale,1/this.scale);
        if (depth) ctx.translate(0, -Math.max(17, 60*this.scale-10));
        ctx.font = "800 " + (icon ? 14 : 10) + "px system-ui";
        const half = Math.max(10,ctx.measureText(label).width/2+5);
        ctx.fillStyle = icon ? "#0c2536" : "#13435c";
        this.round(ctx,-half,-34,2*half,20,6);
        ctx.fill();
        ctx.fillStyle = ({A:"#a3ef89",B:"#ff9286",X:"#92ccff",Y:"#ffda70"})[icon] || "#fff";
        ctx.textAlign = "center";
        ctx.fillText(label,0,-20);
        ctx.restore();
      }
    }
    const height = Math.max(0, b.z || 0);
    ctx.save();
    ctx.translate(b.x, b.y);
    if (depth && this.rotated) ctx.rotate(-Math.PI/2);
    ctx.fillStyle = height > 8 ? "#06101860" : "#06101844";
    ctx.beginPath();
    ctx.ellipse(2, 4, (hockey ? 8 : 10) + height * 0.035, 5, 0, 0, TAU);
    ctx.fill();
    // Height always lifts the ball toward the top of the screen, including
    // the rotated landscape pitch. The shadow marks its actual ground path.
    const sideways = this.rotated && !depth;
    ctx.translate(sideways ? -height : 0, sideways ? 0 : -height);
    if (height) {
      const airScale = 1 + Math.min(0.3, height / 300);
      ctx.scale(airScale, airScale);
    }
    if (hockey && !preview) {
      // A constant screen-space halo makes the puck identifiable at any zoom;
      // neither its simulation size nor the shot/possession rules change.
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(13, 9 / this.scale), 0, TAU);
      ctx.fillStyle = "#ffad292e";
      ctx.fill();
      ctx.strokeStyle = "#673509";
      ctx.lineWidth = 2.65 / this.scale;
      ctx.stroke();
      ctx.strokeStyle = "#ffbe43";
      ctx.lineWidth = 1.4 / this.scale;
      ctx.stroke();
    }
    const ballRadius = preview ? (hockey ? 7 : 8) : Math.max(hockey ? 7 : 8, (hockey ? 4.8 : 4) / this.scale);
    if (depth) {
      puckDepth(ctx,ballRadius);
    } else {
      ctx.fillStyle = hockey ? "#071521" : "#fffdf0";
      ctx.strokeStyle = hockey ? "#ffffff" : "#163a25";
      ctx.lineWidth = Math.max(2, (hockey ? 1.3 : 1) / this.scale);
      ctx.beginPath();
      ctx.ellipse(0, 0, ballRadius, hockey ? ballRadius * 0.72 : ballRadius, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    if (!hockey) {
      ctx.fillStyle = "#183d2a";
      ctx.beginPath();
      ctx.arc(1, -1, 3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    if (guide && !preview && !replay)
      aim.forEach((plan) => this.aimBadge(ctx, plan, state));
    if (!preview) {
      if (this.camera.zoomed) {
        this.edgeIndicator(ctx, state.ball, hockey ? "PUCK" : "BALL", "#ffd279");
        const selected = state.players[state.controlled];
        if (!benchView && selected && !selected.offIce) this.edgeIndicator(ctx, selected, "YOU", hockey ? "#83e6ff" : "#e0ff8a");
      }
    }
    if (!preview && !this.opening) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#0a1d26db";
      this.round(ctx, w / 2 - 43, 2, 86, 18, 5);
      ctx.fill();
      ctx.fillStyle = hockey ? "#c9e4f1" : "#e0eccb";
      ctx.font = "600 10px system-ui";
      const away = game.localSide === 1;
      ctx.fillText(this.rotated ? (away ? "ATTACK ←" : "ATTACK →") : (away ? "ATTACK ↓" : "ATTACK ↑"), w / 2, 13);
    }
    ctx.restore();
  }
  aimGuide(ctx, plan, state) {
    const target = plan?.intendedTarget, origin = plan?.origin;
    if (!target || !origin || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return;
    const color = state.sport === "hockey"
      ? plan.label === "B" ? "#875320" : plan.label === "X" || plan.label === "Y" ? "#245b90" : "#23633b"
      : plan.label === "B" ? "#ffe0a0" : plan.label === "X" || plan.label === "Y" ? "#acd8ff" : "#e2f7bb";
    const unit = 1 / this.scale;
    ctx.save();
    ctx.lineWidth = 1.2 * unit;
    ctx.strokeStyle = color + "70";
    ctx.setLineDash([3 * unit, 7 * unit]);
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const receiver = state.players.find((p) => p.id === plan.receiverId);
    if (receiver) {
      ctx.beginPath();
      ctx.arc(receiver.x, receiver.y, Math.max(24, 9 * unit), 0, TAU);
      ctx.stroke();
    }
    // This area shows execution uncertainty, not a promised landing spot.
    // Both axes use the very same launch envelope as the simulation.
    ctx.translate(target.x, target.y);
    ctx.save();
    const shooting = plan.action === "shooting";
    ctx.rotate(shooting ? 0 : Math.atan2(target.y - origin.y, target.x - origin.x));
    ctx.fillStyle = color + "1c";
    ctx.strokeStyle = color + "85";
    ctx.setLineDash([3 * unit, 3 * unit]);
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(0.5, (shooting ? plan.lateralRadius : plan.depthRadius) || 0), Math.max(0.5, shooting ? 0 : plan.lateralRadius || 0), 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (this.rotated) ctx.rotate(-Math.PI / 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4 * unit;
    ctx.beginPath();
    ctx.moveTo(-4 * unit, 0); ctx.lineTo(4 * unit, 0);
    ctx.moveTo(0, -4 * unit); ctx.lineTo(0, 4 * unit);
    ctx.stroke();
    ctx.restore();
  }
  aimBadge(ctx, plan, state) {
    const target = plan?.intendedTarget;
    if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return;
    const point = this.camera.project(target);
    const screen = this.camera.screen(point);
    if (screen.x < 0 || screen.x > this.camera.width || screen.y < 0 || screen.y > this.camera.height) return;
    const receiver = state.players.find((p) => p.id === plan.receiverId);
    const receiverPoint = receiver ? this.camera.project(receiver) : null;
    const above = receiverPoint && Math.abs(receiverPoint.x - point.x) < 32 && receiverPoint.y >= point.y;
    const x = Math.max(18, Math.min(this.camera.width - 18, point.x));
    const y = Math.max(24, Math.min(this.camera.height - 10, point.y + (above ? -16 : 18)));
    ctx.save();
    ctx.fillStyle = "#0b1c23ed";
    this.round(ctx, x - 16, y - 8, 32, 15, 3);
    ctx.fill();
    ctx.fillStyle = plan.label === "B" ? "#ffe0a0" : plan.label === "X" || plan.label === "Y" ? "#acd8ff" : "#e2f7bb";
    ctx.font = "700 9px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(`${plan.label} ${plan.rating}`, x, y + 3);
    ctx.restore();
  }
  edgeIndicator(ctx, point, label, color) {
    const edge = this.camera.edge(point);
    if (!edge) return;
    ctx.save();
    ctx.translate(edge.x, edge.y);
    ctx.rotate(edge.angle);
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-4, -6);
    ctx.lineTo(-4, 6);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.strokeStyle = "#081b27";
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    const lx = Math.max(24, Math.min(this.camera.width - 24, edge.x - Math.cos(edge.angle) * 25));
    const ly = Math.max(32, Math.min(this.camera.height - 28, edge.y - Math.sin(edge.angle) * 20));
    ctx.fillStyle = "#081b27e8";
    this.round(ctx, lx - 20, ly - 8, 40, 16, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.font = "800 8px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(label, lx, ly + 3);
  }
  overview(canvas, state, hockey) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const pixelWidth = Math.max(1, Math.round(box.width * dpr));
    const pixelHeight = Math.max(1, Math.round(box.height * dpr));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const layout = this.camera.minimapLayout(box.width, box.height);
    const { x: mx, y: my, pitchWidth: mw, pitchHeight: mh } = layout;
    const project = (point) => this.camera.minimapProject(point, layout);
    ctx.save();
    ctx.fillStyle = "#0b202b";
    ctx.fillRect(0, 0, box.width, box.height);
    ctx.strokeStyle = "#c0d2db99";
    ctx.lineWidth = 1;
    ctx.strokeRect(mx, my, mw, mh);
    ctx.beginPath();
    if (this.rotated) { ctx.moveTo(mx + mw / 2, my); ctx.lineTo(mx + mw / 2, my + mh); }
    else { ctx.moveTo(mx, my + mh / 2); ctx.lineTo(mx + mw, my + mh / 2); }
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(mx, my, mw, mh);
    ctx.clip();
    const viewport = this.camera.minimapViewRect(layout);
    ctx.fillStyle = this.camera.manual ? "#ffd27925" : "#d9f8ff18";
    ctx.strokeStyle = this.camera.manual ? "#ffd279" : "#b9e9f5";
    ctx.lineWidth = 2;
    // The near edge shows a narrower strip of ice in the angled view.
    const left = viewport.x * box.width, right = left + viewport.width * box.width;
    const top = viewport.y * box.height, bottom = top + viewport.height * box.height;
    const inset = (right - left) * this.tilt / (1 + this.tilt);
    ctx.beginPath();
    ctx.moveTo(left, top); ctx.lineTo(right, top);
    ctx.lineTo(right - inset, bottom); ctx.lineTo(left + inset, bottom);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    for (const player of state.players) {
      if (player.offIce) continue;
      const p = project(player);
      ctx.fillStyle = player.id === state.controlled ? (hockey ? "#83e6ff" : "#e0ff8a")
        : player.side === 0 ? "#759fa9" : "#f3d1c6";
      ctx.beginPath();
      ctx.arc(p.x, p.y, player.id === state.controlled ? 2.6 : 1.5, 0, TAU);
      ctx.fill();
    }
    const puck = project(state.ball);
    ctx.fillStyle = "#ffd279";
    ctx.strokeStyle = "#152b35";
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, 2.5, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  backdrop(ctx,w,h,hockey) {
    ctx.fillStyle = hockey ? "#111f2c" : "#102922";
    ctx.fillRect(0, 0, w, h);
    // Stadium seating stays quiet around the playing surface.
    const glow = ctx.createRadialGradient(
      w / 2,
      h / 2,
      0,
      w / 2,
      h / 2,
      w * 0.72,
    );
    glow.addColorStop(0, hockey ? "#254355" : "#174839");
    glow.addColorStop(1, hockey ? "#0b1521" : "#091b19");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = hockey ? "#49657b44" : "#67877133";
    if (!this.tilt) for (let row = 0; row < 4; row++)
      for (let j = 0; j < Math.ceil(h / 13); j++) {
        ctx.fillRect(5 + row * 8, j * 13 + (row % 2) * 6, 4, 5);
        ctx.fillRect(w - 9 - row * 8, j * 13 + (row % 2) * 6, 4, 5);
      }
  }
  rink(c,teams,depth,preview) {
    // Hold one stationary rink per surface. Pan/zoom and Auto changes only
    // resample it, keeping mesh, glass, ice scratches and blur off the hot path.
    const factor = preview ? 1 : this.quality === "high" ? 2.5 : this.quality === "low" ? 1.25 : 2;
    const key = [teams[0].id, teams[1].id, this.rotated, !!this.tilt, depth, factor].join("/");
    if (this.rinkKey !== key) {
      const layer = this.rinkLayer ||= document.createElement("canvas");
      layer.width = 808*factor;
      layer.height = 1208*factor;
      const cache = layer.getContext("2d");
      if (!cache) { this.ice(c,teams,false); return; }
      cache.setTransform(factor,0,0,factor,64*factor,64*factor);
      this.ice(cache,teams,depth);
      if (depth) drawRinkDepth(cache, {rotated:this.rotated, goalWidth:this.rules.goal*680/this.rules.width, teams});
      this.rinkKey = key;
    }
    if (this.tilt || depth) this.stands(c,teams[0]);
    c.drawImage(this.rinkLayer,-64,-64,808,1208);
  }
  stands(c,home) {
    const pad = BOWL_PAD;
    const w = 680 + pad*2, h = 1080 + pad*2;
    const key = home.id + "/" + this.rotated;
    if (!this.bowl || this.bowlKey !== key) {
      const bowl = this.bowl ||= document.createElement("canvas");
      const factor = this.canvas.id === "field" ? .875 : .5;
      bowl.width = w*factor;
      bowl.height = h*factor;
      const cache = bowl.getContext("2d");
      if (!cache) return;
      cache.setTransform(factor,0,0,factor,pad*factor,pad*factor);
      drawBowl(cache,home,this.rotated);
      this.bowlKey = key;
    }
    // Skip the centre of the stand texture. It is entirely under the ice.
    const k = this.bowl.width/w;
    const strip = (x,y,width,height) => c.drawImage(this.bowl,
      (x+pad)*k,(y+pad)*k,width*k,height*k,x,y,width,height);
    strip(-pad,-pad,w,pad);
    strip(-pad,1080,w,pad);
    strip(-pad,-1,pad+86,1082);
    strip(594,-1,pad+86,1082);
  }
  nearNet(c,state) {
    // Only reproject mesh over skaters whose feet are beyond the posts
    // from this angle. The puck and its halo are always drawn on top.
    const {width,height,goal} = this.rules;
    for (const side of [0,1]) {
      const y = goalY(side), dir = side ? -1 : 1;
      let behind = false, obstructed = false;
      for (const p of state.players) {
        if (p.offIce) continue;
        const x = p.x-width/2, z = (p.y-y)*dir;
        if (this.rotated) {
          if (z < -34 || z > CAGE_DEPTH+34) continue;
          if (x > goal/2 && x < goal/2+90) obstructed = true;
          if (x < -goal/2 && x > -goal/2-70) behind = true;
        } else {
          if (Math.abs(x) > goal/2+25) continue;
          if (side ? z < 0 && z > -90 : z > CAGE_DEPTH && z < CAGE_DEPTH+90) obstructed = true;
          if (side ? z > CAGE_DEPTH && z < CAGE_DEPTH+54 : z < 0 && z > -55) behind = true;
        }
        // The controlled skater's tag sits just below their feet.
        if (p.id === state.controlled && Math.abs(x) < goal/2+85 && z > -95 && z < CAGE_DEPTH+95)
          obstructed = true;
      }
      if (!behind || obstructed) continue;
      c.save();
      c.scale(width/680,height/1080);
      netOverlay(c,side ? GOAL_INSET : 1080-GOAL_INSET,goal*680/width,this.rotated);
      c.restore();
    }
  }
  ice(c,teams,depth) {
    c.shadowColor = "#0009";
    // Hybrid boards already include contact shadows along the ice edge.
    c.shadowBlur = depth ? 0 : 35;
    c.fillStyle = "#0d111b";
    this.round(c, -29, -28, 738, 1136, 110);
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = "#e5f0f1";
    c.strokeStyle = "#adc3ce";
    c.lineWidth = 10;
    this.round(c, -7, -7, 694, 1094, 92);
    c.fill();
    c.stroke();
    c.save();
    this.round(c, 0, 0, 680, 1080, 85);
    c.clip();
    const ice = c.createLinearGradient(0, 0, 680, 1080);
    ice.addColorStop(0, "#deedf7");
    ice.addColorStop(0.5, "#e1effa");
    ice.addColorStop(1, "#d1e3ef");
    c.fillStyle = ice;
    c.fillRect(0, 0, 680, 1080);
    if (this.tilt && !depth) {
      c.lineWidth = 10;
      c.strokeStyle = "#47688855";
      c.shadowColor = "#2f526888"; c.shadowBlur = 16;
      this.round(c,0,0,680,1080,85); c.stroke();
      c.shadowBlur = 0;
    }
    const red = "#b62d48", blue = "#255eaa";
    for (const y of [359,721]) {
      c.fillStyle = blue;
      c.fillRect(0,y-5,680,10);
      c.fillStyle = "#c3e6ff52";
      c.fillRect(0,y-2,680,4);
    }
    c.fillStyle = red;
    c.fillRect(0,535,680,10);
    c.fillStyle = "#e9f1f6";
    for (let x=2;x<680;x+=13) c.fillRect(x,538,7,4);
    c.fillStyle = red;
    for (const y of [393,687]) for (const x of [165,515]) {
      c.beginPath(); c.arc(x,y,7,0,TAU); c.fill();
    }
    // Each crease opens toward centre ice. The red trapezoid leaves a
    // clearly marked lane for skating behind the back of each goal.
    for (const end of [0,1]) {
      c.save();
      c.translate(340,end ? 1080-GOAL_INSET : GOAL_INSET);
      c.scale(1,end ? -1 : 1);
      c.strokeStyle = red;
      c.lineWidth = 2.6;
      c.beginPath();
      for (const side of [-1,1]) {
        c.moveTo(side*95,0);
        c.lineTo(side*143,-GOAL_INSET);
      }
      c.stroke();
      c.fillStyle = "#73b8e1a6";
      c.beginPath();
      c.moveTo(-76,0);
      c.lineTo(-76,35);
      c.ellipse(0,35,76,41,0,Math.PI,0,true);
      c.lineTo(76,0);
      c.fill();
      c.stroke();
      c.fillStyle = red;
      c.fillRect(-340,-1.5,680,3);
      for (const side of [-1,1]) c.fillRect(side*70-6,34,12,2);
      for (const x of [-180,180]) {
        const y = 228-GOAL_INSET;
        c.beginPath(); c.arc(x,y,78,0,TAU); c.stroke();
        c.beginPath(); c.arc(x,y,9,0,TAU); c.fill();
        for (const sign of [-1,1]) for (const d of [-1,1]) {
          c.beginPath();
          c.moveTo(x+sign*10,y+d*35);
          c.lineTo(x+sign*10,y+d*12);
          c.lineTo(x+sign*30,y+d*12);
          c.moveTo(x+sign*77,y+d*14);
          c.lineTo(x+sign*94,y+d*14);
          c.stroke();
        }
      }
      c.restore();
    }
    c.save();
    c.translate(340,540);
    if (this.rotated) c.rotate(-Math.PI/2);
    const club = teams[0];
    c.globalAlpha = .85;
    c.strokeStyle = blue;
    c.lineWidth = 3;
    c.beginPath(); c.arc(0,0,91,0,TAU); c.stroke();
    c.globalAlpha = .78;
    c.fillStyle = "#ebf9ff";
    c.beginPath(); c.arc(0,0,78,0,TAU); c.fill();
    c.globalAlpha = .56;
    for (const [r,width,color] of [[78,5,club.colors[0]],[72,3,club.colors[1]],[48,2,club.colors[0]]]) {
      c.beginPath(); c.arc(0,0,r,0,TAU);
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
    const color = parseInt(club.colors[0].slice(1),16);
    const light = (color >> 16)*.3 + (color >> 8 & 255)*.59 + (color & 255)*.11 > 143;
    c.fillStyle = light ? "#071d32" : club.colors[0];
    c.textAlign = "center";
    for (const [label,side] of [[(club.name || club.short).toUpperCase(),-1],["POCKET HOCKEY",1]]) {
      const spacing = Math.min(.158,2.08/label.length);
      c.font = label.length > 16 ? "900 10px sans-serif" : "900 12px sans-serif";
      for (let i=0;i<label.length;i++) {
        const a = (i-(label.length-1)/2)*spacing;
        c.save(); c.rotate(-side*a);
        c.fillText(label[i],0,side*59+4,spacing*54);
        c.restore();
      }
    }
    c.transform(1,0,-.18,1,0,0);
    c.fillStyle = club.colors[1]; c.fillRect(-64,-25,128,50);
    c.fillStyle = club.colors[0]; c.fillRect(-68,-20,136,40);
    c.fillStyle = light ? "#071d32" : "#f7fcff";
    c.font = "900 39px sans-serif";
    c.fillText(club.short,0,14,116);
    c.restore();
    if (depth) iceLights(c);
    c.restore();
    if (depth) return;
    this.net(c, this.rules.goal * 680 / this.rules.width, true);
    c.save();
    // Visitors and home bench openings align with the simulation gates.
    for (const side of [0,1]) {
      const y = 1080 * (side ? .395 : .605);
      const [team,trim] = teams[side].colors;
      c.fillStyle = "#173344";
      this.round(c,-35,y-86,33,172,5); c.fill();
      c.fillStyle = trim; c.fillRect(-6,y-84,4,168);
      for (let i=0;i<8;i++) {
        c.fillStyle = side ? "#f5fcff" : team;
        c.strokeStyle = side ? team : trim;
        c.lineWidth = 2;
        c.beginPath(); c.arc(-20,y-70+20*i,7,0,TAU); c.fill(); c.stroke();
      }
    }
    c.fillStyle = "#567992";
    c.font = "800 13px system-ui";
    c.textAlign = "center";
    c.translate(697,540);
    c.rotate(-Math.PI / 2);
    c.fillText("D A I L Y   F L Y E R    /    P O C K E T   H O C K E Y",0,0);
    c.restore();
  }
  pitch(c) {
    c.shadowColor = "#0008";
    c.shadowBlur = 35;
    c.fillStyle = "#153b2d";
    c.fillRect(-24, -32, 728, 1144);
    c.shadowBlur = 0;
    c.fillStyle = "#286243";
    c.fillRect(0, 0, 680, 1080);
    for (let j = 0; j < 12; j++) {
      c.fillStyle = j % 2 ? "#2b6948" : "#2f704c";
      c.fillRect(0, j * 90, 680, 90);
    }
    c.strokeStyle = "#e5f5d1a8";
    c.lineWidth = 3;
    c.strokeRect(3, 3, 674, 1074);
    c.beginPath();
    c.moveTo(0, 540);
    c.lineTo(680, 540);
    c.stroke();
    c.beginPath();
    c.arc(340, 540, 92, 0, TAU);
    c.stroke();
    for (const y of [0, 1080]) {
      const d = y ? -1 : 1;
      c.strokeRect(143, y, 394, d * 170);
      c.strokeRect(245, y, 190, d * 65);
      c.beginPath();
      c.arc(340, y + d * 118, 4, 0, TAU);
      c.fillStyle = "#e5f5d1";
      c.fill();
      c.beginPath();
      c.arc(
        340,
        y + d * 118,
        90,
        y ? Math.PI * 1.19 : Math.PI * 0.19,
        y ? Math.PI * 1.81 : Math.PI * 0.81,
      );
      c.stroke();
    }
    c.fillStyle = "#e5f5d1";
    c.beginPath();
    c.arc(340, 540, 4, 0, TAU);
    c.fill();
    this.net(c, (this.rules.goal * 680) / this.rules.width, false);
    c.fillStyle = "#09281c28";
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(680, 0);
    c.lineTo(680, 200);
    c.lineTo(0, 40);
    c.fill();
  }
  net(c, width, hockey) {
    const depth = hockey ? NET_DEPTH : 29;
    const inset = hockey ? GOAL_INSET : 0;
    for (const y of [inset, 1080-inset]) {
      const d = y > 540 ? 1 : -1;
      c.fillStyle = hockey ? "#d7e6e6" : "#d8e5d622";
      c.fillRect(340 - width / 2, y, width, d * depth);
      if (hockey && this.tilt) {
        c.strokeStyle = "#6a869677"; c.lineWidth = 1;
        for (let row = 1; row < 4; row++) {
          c.beginPath(); c.moveTo(340-width/2,y+d*row*depth/4); c.lineTo(340+width/2,y+d*row*depth/4); c.stroke();
        }
      }
      c.strokeStyle = hockey ? "#a4424f" : "#f5f6dc";
      c.lineWidth = 5;
      c.strokeRect(340 - width / 2, y, width, d * depth);
      c.strokeStyle = hockey ? "#8c9ba577" : "#e6efc866";
      c.lineWidth = 1;
      for (let x = 340 - width / 2 + 8; x < 340 + width / 2; x += 9) {
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, y + d * depth);
        c.stroke();
      }
    }
  }
  player(c, p, team, selected, hockey, time, preview, fighting = false) {
    const [primary, secondary] = team.colors;
    const jersey = p.side ? "#f0eee5" : primary;
    const trim = p.side ? primary : secondary;
    const run =
      Math.sin(time * 13 + p.id) * Math.min(7, Math.hypot(p.vx, p.vy) / 27);
    const apparentScale = this.scale * (hockey ? 1 : 1.12);
    c.save();
    c.translate(p.x, p.y);
    if (!hockey) c.scale(1.12, 1.12);
    c.fillStyle = "#00121a30";
    c.beginPath();
    c.ellipse(3, 8, 17, 9, 0, 0, TAU);
    c.fill();
    if (selected && !preview) {
      const ring = Math.max(25, 14 / apparentScale);
      c.strokeStyle = "#082738";
      c.lineWidth = Math.max(6, 4 / apparentScale);
      c.beginPath();
      c.ellipse(0, 2, ring, ring * 0.96, 0, 0, TAU);
      c.stroke();
      c.strokeStyle = hockey ? "#69d4f0" : "#e0ff8a";
      c.lineWidth = Math.max(3, 2 / apparentScale);
      c.stroke();
      c.fillStyle = hockey ? "#126487" : "#e3fa85";
      const pointer = Math.max(6, 4 / apparentScale);
      c.beginPath();
      c.moveTo(-pointer, -ring - pointer * 1.7);
      c.lineTo(pointer, -ring - pointer * 1.7);
      c.lineTo(0, -ring - 2);
      c.fill();
    }
    if (!hockey && (p.containing || p.keeperRushing) && !preview) {
      c.strokeStyle = p.keeperRushing ? "#f5c76a" : "#9de5d7";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 2, 29, Math.PI * 0.12, Math.PI * 0.88);
      c.stroke();
    }
    const sliding = !hockey && p.slideTimer > 0;
    if (hockey) {
      this.skater(c,p,jersey,trim,run,preview);
    } else if (sliding) {
      const direction = p.slideDir || { x: p.fx, y: p.fy };
      c.save();
      c.rotate(Math.atan2(direction.y, direction.x));
      c.fillStyle = "#00121a38";
      c.beginPath();
      c.ellipse(0, 4, 31, 11, 0, 0, TAU);
      c.fill();
      c.strokeStyle = p.side ? primary : "#eee8d9";
      c.lineWidth = 8;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, -4);
      c.lineTo(23, -8);
      c.moveTo(0, 5);
      c.lineTo(12, 13);
      c.lineTo(26, 12);
      c.stroke();
      c.fillStyle = "#14261f";
      c.fillRect(22, -12, 8, 6);
      c.fillRect(24, 9, 8, 6);
      c.fillStyle = jersey;
      c.strokeStyle = p.side ? primary : "#081622";
      c.lineWidth = 2;
      this.round(c, -21, -11, 25, 23, 6);
      c.fill();
      c.stroke();
      c.fillStyle = trim;
      c.fillRect(-18, -10, 4, 21);
      c.fillStyle = "#c79b78";
      c.beginPath();
      c.arc(-26, 0, 7, 0, TAU);
      c.fill();
      if (p.sliding) {
        c.strokeStyle = "#d3ddaf70";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-37, -7);
        c.lineTo(-49, -9);
        c.moveTo(-38, 7);
        c.lineTo(-53, 11);
        c.stroke();
      }
      c.restore();
    } else {
      {
        c.fillStyle = p.side ? primary : "#eee8d9";
        c.fillRect(-10, -2, 8, 18 + run);
        c.fillRect(2, -2, 8, 18 - run);
        c.fillStyle = "#14261f";
        c.fillRect(-11, 14 + run, 9, 5);
        c.fillRect(2, 14 - run, 9, 5);
      }
      c.fillStyle = p.keeper ? (hockey ? jersey : "#e4ab56") : jersey;
      c.strokeStyle = p.side ? primary : "#081622";
      c.lineWidth = 2;
      this.round(c, -14, -12, 28, 28, hockey ? 7 : 5);
      c.fill();
      c.stroke();
      c.fillStyle = trim;
      c.fillRect(-13, 5, 26, hockey ? 5 : 3);
      if (hockey && p.keeper) {
        c.fillStyle = "#f1f2e6";
        c.fillRect(-16, 9, 12, 17);
        c.fillRect(4, 9, 12, 17);
      }
      c.fillStyle = hockey ? (p.side ? "#f6f3e7" : primary) : "#c79b78";
      c.strokeStyle = "#192b30";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, -15, hockey ? 9 : 7, 0, TAU);
      c.fill();
      c.stroke();
      c.fillStyle = p.side ? primary : "#ffffff";
      c.font = "bold 12px system-ui";
      c.textAlign = "center";
      c.save();
      if (this.rotated) c.rotate(-Math.PI / 2);
      c.fillText(String(p.number), 0, 3);
      c.restore();
    }
    if (hockey && fighting) {
      const swing = Math.sin(time * 18 + p.id) * 5;
      c.fillStyle = "#a73236";
      c.strokeStyle = "#ffe4b4";
      c.lineWidth = 2;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.arc(side * (17 + swing), -5, 7, 0, TAU);
        c.fill();
        c.stroke();
      }
    }
    if (selected && !preview) {
      if (this.rotated) c.rotate(-Math.PI / 2);
      c.textAlign = "center";
      const surname = p.name.split(" ").slice(-1)[0];
      const fontSize = Math.max(16, 10 / apparentScale);
      c.font = `bold ${fontSize}px system-ui`;
      const width = c.measureText(surname).width + fontSize;
      const labelY = Math.max(31, 18 / apparentScale);
      c.fillStyle = hockey ? "#082334e8" : "#0a281fe8";
      this.round(c, -width / 2, labelY, width, fontSize * 1.5, 5);
      c.fill();
      c.fillStyle = "#f1f8ed";
      c.fillText(surname, 0, labelY + fontSize * 1.12);
    }
    c.restore();
  }
  skater(c,p,jersey,trim,run,preview) {
    c.save();
    const scaled = Math.max(1,Math.min(1.55,(preview ? .41 : .51)/this.scale));
    c.scale(scaled,scaled);
    const hand = p.hand === "L" ? -1 : 1;
    const angle = Math.atan2(p.fy,p.fx) + Math.PI/2;
    c.rotate(angle);
    const wind = Math.min(1,(p.shotHold || 0)/.45);
    const reach = p.pokeTime > 0 ? 55 : p.shotPoseTime > 0 ? 46 : 29;
    const hit = p.hitTime > 0 ? 5 : 0;
    const stance = p.butterfly > 0 ? 19 : p.blockTime > 0 ? 15 : p.keeper ? 10 : 8;
    c.lineCap = "round";
    for (const s of [-1,1]) {
      const stride = p.keeper ? 0 : run*s;
      const x = s*(stance+Math.abs(stride)*.8);
      const y = 17+stride;
      c.strokeStyle = "#172635"; c.lineWidth = p.keeper ? 9 : 7;
      c.beginPath(); c.moveTo(s*6,4); c.lineTo(x,y); c.stroke();
      c.lineWidth = 3; c.strokeStyle = "#708393";
      c.beginPath(); c.moveTo(x-2*s,y-4); c.lineTo(x+3*s,y+6); c.stroke();
      if (p.keeper || p.blockTime > 0) {
        c.fillStyle = "#f5f8fa"; c.strokeStyle = "#263649"; c.lineWidth = 1.8;
        this.round(c,x-6,3,12,23,3); c.fill(); c.stroke();
        c.fillStyle = trim; c.fillRect(x-5,15,10,4);
      }
    }
    // Stick, blade and gloves rotate with facing and handedness.
    c.save();
    c.scale(hand,1);
    c.strokeStyle = "#232632"; c.lineWidth = 3.8;
    c.beginPath(); c.moveTo(-9,-3); c.lineTo(17+wind*14,-reach+wind*45);
    c.lineTo(5+wind*15,-reach-4+wind*44); c.stroke();
    c.strokeStyle = "#fff9"; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(15+wind*14,-reach+wind*45); c.lineTo(8+wind*15,-reach-3+wind*44); c.stroke();
    c.restore();
    c.fillStyle = jersey; c.strokeStyle = "#112436"; c.lineWidth=2.5;
    this.round(c,-16,-10-hit,32,24+hit,8); c.fill(); c.stroke();
    c.fillStyle = trim;
    c.fillRect(-13,7,26,4);
    for (const s of [-1,1]) {
      c.fillStyle = trim; c.fillRect(s*15-3,-7,6,8);
      c.fillStyle = p.keeper ? "#ffffff" : "#142130";
      this.round(c,s*15-4,-14-hit+(s===hand ? wind*14 : 0),9,10,3); c.fill(); c.stroke();
    }
    c.fillStyle = p.side || p.keeper ? "#f7fbff" : jersey;
    c.beginPath(); c.arc(0,-13-hit,9,0,TAU); c.fill(); c.stroke();
    c.fillStyle = "#b5e4fc"; c.fillRect(-5,-19-hit,10,3);
    c.rotate(-angle);
    if (this.rotated) c.rotate(-Math.PI/2);
    c.font = "900 13px system-ui";
    c.textAlign = "center";
    c.lineWidth = 3;
    c.strokeStyle = p.side ? "#fff" : "#111d26";
    c.fillStyle = p.side ? "#0d2033" : "#fff";
    c.strokeText(String(p.number),0,5); c.fillText(String(p.number),0,5);
    c.restore();
  }
  round(c, x, y, w, h, r) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
  }
}
