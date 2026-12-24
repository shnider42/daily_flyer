import { SoftCamera, easeValue, clampCameraCenter } from "./camera.js";
import { followHockey, hockeyBounds, hockeyMotion } from "../sports/hockey-camera.js";

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Landscape controls can extend into the playing-area rectangle at custom
// sizes. Place the map against their measured bounds, preferring its bottom
// edge before trying a higher row; leave the game and control layout untouched.
export function placeSportsMinimap(stage, size, controls, gap = 8) {
  const right = stage.left + stage.width, bottom = stage.top + stage.height;
  const minX = stage.left + 8, maxX = Math.max(minX, right - 8 - size.width);
  const minY = stage.top + 8, maxY = Math.max(minY, bottom - 10 - size.height);
  const obstacles = controls.filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ left: r.left, right: r.left + r.width,
      top: r.top, bottom: r.top + r.height }));
  const xs = [maxX, minX, ...obstacles.map((r) => r.left - gap - size.width)]
    .filter((x) => x >= minX && x <= maxX).sort((a, b) => b - a);
  const ys = [maxY, minY, ...obstacles.map((r) => r.top - gap - size.height)]
    .filter((y) => y >= minY && y <= maxY).sort((a, b) => b - a);
  let fallback = { x: maxX, y: minY, overlap: Infinity };
  for (const y of ys) for (const x of xs) {
    const overlap = obstacles.reduce((sum, r) => sum +
      Math.max(0, Math.min(x + size.width, r.right + gap) - Math.max(x, r.left - gap)) *
      Math.max(0, Math.min(y + size.height, r.bottom + gap) - Math.max(y, r.top - gap)), 0);
    if (overlap < fallback.overlap) fallback = { x, y, overlap };
    if (overlap === 0) return { right: right - x - size.width, bottom: bottom - y - size.height };
  }
  return { right: right - fallback.x - size.width, bottom: bottom - fallback.y - size.height };
}

// This adapter keeps camera coordinates in pitch/rink space. Only projection
// rotates, so the existing directional input and simulation stay unchanged.
export class SportsCamera {
  constructor() {
    this.follow = new SoftCamera();
    this.width = 0;
    this.height = 0;
    this.scale = 0;
    this.center = { x: 0, y: 0 };
    this.manualCenters = { live: null, replay: null };
    this.manualZoom = {};
  }
  resize(width, height, rules, wide) {
    if (this.rules && this.rules !== rules) this.clearManualViews();
    this.width = Math.max(0, width);
    this.height = Math.max(0, height);
    this.rules = rules;
    this.framed = typeof wide === "boolean";
    this.rotated = this.framed ? wide : width / Math.max(1, height) > 1.25;
    this.scale = 0;
    this.follow.reset();
  }
  update({ game, state = game, settings = {}, dt = 1 / 60, preview = false,
    reduced = false, replay = false }) {
    const r = this.rules;
    const across = this.rotated ? this.height : this.width;
    const along = this.rotated ? this.width : this.height;
    this.fullScale = Math.max(0.01, Math.min(
      (across - 30) / (r.width + 80),
      (along - 30) / (r.height + 110),
    ));
    const dynamic = !preview && game.sport === "hockey" && settings.mode === "dynamic";
    let mode = settings.mode || "full";
    if (preview || (mode === "dynamic" && !dynamic)) mode = "full";
    else if (dynamic && reduced) mode = "follow";
    const newMatch = this.game !== game;
    const cut = newMatch || this.replay !== replay || !this.scale || this.mode !== mode;
    if (newMatch) this.clearManualViews();
    else if (replay && !this.replay) this.manualCenters.replay = null;
    if (cut) this.follow.reset();
    this.mode = mode;
    this.game = game;
    this.replay = replay;
    const ball = state.ball || { x: r.width / 2, y: r.height / 2 };
    const candidate = state.players?.[state.controlled];
    const selected = candidate?.offIce ? null : candidate;
    const lock = game.sport === "hockey" && game.controllers?.find(s => s.id === game.localControllerId && s.mode === "skater");
    const followLock = lock && selected && !lock.benched && !replay && !this.manual && settings.focus !== "ball";
    const zoom = clamp(Number(settings.zoom) || 1, 1, 2.2);
    const motion = mode === "dynamic" ? hockeyMotion({
      state, selected, lock: followLock, focus: settings.focus, zoom, fullScale: this.fullScale, across, along,
    }) : null;
    this.tilt = motion ? (this.rotated ? .125 : .17) : 0;
    let magnification = mode === "follow" ? zoom : 1;
    if (motion) magnification = this.manual ? this.manualZoom[replay ? "replay" : "live"] : motion.zoom;
    else if (dynamic) magnification = Math.min(1.45, zoom);
    const targetScale = mode === "fit"
      ? Math.max(this.fullScale, (across - 24) / (r.width + 44))
      : this.fullScale * magnification;
    const smoothing = motion ? (this.scale < targetScale ? .52 : .29) : .22;
    this.scale = cut || reduced || (motion && this.manual)
      ? targetScale
      : easeValue(this.scale, targetScale, dt, smoothing);
    this.viewWidth = across / this.scale;
    this.viewHeight = along / this.scale;
    let target = { x: ball.x, y: ball.y };
    if (settings.focus === "player" && selected) {
      target = { x: selected.x, y: selected.y };
    } else if (settings.focus !== "ball" && selected) {
      // Keep the play near the ball while allowing a little space toward the
      // controlled defender. A distant selected player cannot drag play away.
      target.x += clamp(selected.x - ball.x, -this.viewWidth * 0.35, this.viewWidth * 0.35) * 0.24;
      target.y += clamp(selected.y - ball.y, -this.viewHeight * 0.35, this.viewHeight * 0.35) * 0.24;
    }
    if (followLock && settings.focus !== "player") {
      target.x = selected.x + clamp(ball.x-selected.x,-this.viewWidth*.25,this.viewWidth*.25)*.56;
      target.y = selected.y + clamp(ball.y-selected.y,-this.viewHeight*.25,this.viewHeight*.25)*.56;
    }
    if (mode === "full") {
      this.center = { x: r.width / 2, y: r.height / 2 };
      this.follow.reset();
    } else if (this.manualCenter) {
      // A minimap gesture owns the view until Follow play is chosen. Keep the
      // requested world position across layout changes; clamp only its visible
      // framing so turning the phone cannot move the view beyond the field.
      this.center = this.clampCenter(this.manualCenter);
    } else if (motion) {
      this.center = followHockey(cut ? null : this.center, target, this, motion, dt);
    } else {
      if (mode === "fit") target.x = r.width / 2;
      const center = this.follow.update({
        x: target.x + 22,
        y: target.y + 36,
        dt,
        viewWidth: this.viewWidth,
        viewHeight: this.viewHeight,
        worldWidth: r.width + 44,
        worldHeight: r.height + 72,
        steady: reduced,
      });
      this.center = { x: center.x - 22, y: center.y - 36 };
    }
    if (followLock && selected.keeper && mode !== "full") {
      // Reserve room behind the crease for the controls on a handheld screen.
      const depth = this.viewHeight * (this.rotated ? .22 : .19);
      const crease = { x: selected.x, y: selected.side ? 0 : r.height };
      this.center.y = motion ? hockeyBounds(crease, this).y : selected.side ? depth : r.height - depth;
    }
    // A fast puck can outrun smoothing. Correct only the excess at the
    // edge, leaving the natural dead zone and lead intact everywhere else.
    if (this.framed && !this.manual && mode !== "full") {
      const actor = selected && (followLock || settings.focus === "player");
      // Fit the other end of a pass when nearby. Ease this secondary
      // correction so changing control never whips the camera sideways.
      if (selected && settings.focus === "play" && !(followLock && selected.keeper)) {
        const separation = Math.max(Math.abs(ball.x-selected.x)/this.viewWidth,
          Math.abs(ball.y-selected.y)/this.viewHeight);
        const blend = clamp((.86-separation)/.19,0,1);
        if (blend) this.keepVisible(actor ? ball : selected, !actor, blend * (cut || reduced ? 1 : Math.min(1,dt*10)));
      }
      this.keepVisible(actor ? selected : ball, actor || ball.owner === selected?.id);
    }
    const near = (1 - this.tilt) / (1 + this.tilt);
    this.zoomed = this.viewWidth * (this.rotated ? 1 : near) < r.width - 4 ||
      this.viewHeight * (this.rotated ? near : 1) < r.height - 4;
    this.x = this.rotated
      ? this.width / 2 + this.center.y * this.scale
      : this.width / 2 - this.center.x * this.scale;
    this.y = this.rotated
      ? this.height / 2 - this.center.x * this.scale
      : this.height / 2 - this.center.y * this.scale;
    return this;
  }
  keepVisible(point, player, blend = 1) {
    const w = this.width, h = this.height, s = this.scale;
    const u = w / 2 + (this.rotated ? this.center.y - point.y : point.x - this.center.x) * s;
    const v = h / 2 + (this.rotated ? point.x - this.center.x : point.y - this.center.y) * s;
    const lift = player ? 0 : Math.max(0,point.z || 0) * s;
    const head = Math.min(h*.34, Math.max(42, s*76 + 12, lift+20));
    const foot = Math.min(h*.24, Math.max(34, s*45 + 14));
    // Solve in the untilted canvas. Lateral space changes with depth.
    const y = clamp(v, this.screen({x:w/2,y:head},true).y, this.screen({x:w/2,y:h-foot},true).y);
    const margin = Math.min(w*.23,Math.max(30, s*40));
    const pad = this.screen({x:margin,y:this.screen({x:w/2,y}).y},true).x;
    const dx = blend*(u-clamp(u,pad,w-pad))/s, dy = blend*(v-y)/s;
    if (!dx && !dy) return;
    this.center = { x:this.center.x+(this.rotated?dy:dx), y:this.center.y+(this.rotated?-dx:dy) };
  }
  get manualCenter() {
    return this.manualCenters[this.replay ? "replay" : "live"];
  }
  get manual() {
    return this.mode !== "full" && !!this.manualCenter;
  }
  clampCenter(point) {
    if (this.mode === "dynamic") return hockeyBounds(point, this);
    return {
      x: clampCameraCenter(point.x + 22, this.viewWidth, this.rules.width + 44) - 22,
      y: clampCameraCenter(point.y + 36, this.viewHeight, this.rules.height + 72) - 36,
    };
  }
  setManualCenter(point) {
    if (!this.game || this.mode === "full" || !this.zoomed ||
      !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    const center = this.clampCenter(point);
    const key = this.replay ? "replay" : "live";
    this.manualCenters[key] = center;
    this.manualZoom[key] = this.scale / this.fullScale;
    this.center = { ...center };
    return true;
  }
  followPlay() {
    this.manualCenters[this.replay ? "replay" : "live"] = null;
    // Begin following from the current view rather than teleporting on release.
    if (this.rules && this.viewWidth && this.viewHeight) {
      this.follow.update({
        x: this.center.x + 22, y: this.center.y + 36,
        viewWidth: this.viewWidth, viewHeight: this.viewHeight,
        worldWidth: this.rules.width + 44, worldHeight: this.rules.height + 72,
        snap: true,
      });
    }
  }
  clearManualViews() {
    this.manualCenters = { live: null, replay: null };
  }
  minimapLayout(width, height) {
    const r = this.rules;
    const scale = Math.max(0.001, Math.min(
      (width - 12) / (this.rotated ? r.height : r.width),
      (height - 12) / (this.rotated ? r.width : r.height),
    ));
    const pitchWidth = (this.rotated ? r.height : r.width) * scale;
    const pitchHeight = (this.rotated ? r.width : r.height) * scale;
    return { width, height, scale, pitchWidth, pitchHeight,
      x: (width - pitchWidth) / 2, y: (height - pitchHeight) / 2 };
  }
  minimapProject(point, layout) {
    return this.rotated
      ? { x: layout.x + (this.rules.height - point.y) * layout.scale,
        y: layout.y + point.x * layout.scale }
      : { x: layout.x + point.x * layout.scale, y: layout.y + point.y * layout.scale };
  }
  minimapUnproject(point, layout) {
    const across = (point.x - layout.x) / layout.scale;
    const down = (point.y - layout.y) / layout.scale;
    return this.rotated
      ? { x: clamp(down, 0, this.rules.width), y: clamp(this.rules.height - across, 0, this.rules.height) }
      : { x: clamp(across, 0, this.rules.width), y: clamp(down, 0, this.rules.height) };
  }
  minimapViewRect(layout) {
    const a = this.minimapProject({ x: this.center.x - this.viewWidth / 2,
      y: this.center.y - this.viewHeight / 2 }, layout);
    const b = this.minimapProject({ x: this.center.x + this.viewWidth / 2,
      y: this.center.y + this.viewHeight / 2 }, layout);
    return { x: Math.min(a.x, b.x) / layout.width,
      y: Math.min(a.y, b.y) / layout.height,
      width: Math.abs(b.x - a.x) / layout.width,
      height: Math.abs(b.y - a.y) / layout.height };
  }
  project(point) {
    return this.rotated
      ? { x: this.x - point.y * this.scale, y: this.y + point.x * this.scale }
      : { x: this.x + point.x * this.scale, y: this.y + point.y * this.scale };
  }
  // The compositor tilts only the ice surface. Keep both end scanlines
  // fixed and the far edge full width so no empty corners can appear.
  get surfaceTransform() {
    const d = this.tilt, half = this.height / 2;
    return d && half ? `matrix3d(${1+d},0,0,0,0,1,0,${-d/half},0,0,1,0,0,${-d*half},0,1)` : "";
  }
  screen(point, inverse = false) {
    if (!this.tilt || !this.height) return point;
    const d = inverse ? -this.tilt : this.tilt;
    const w = this.width / 2, h = this.height / 2, y = point.y - h;
    const factor = 1 / (1 - d * y / h);
    return { x: w + (point.x - w) * (1 + d) * factor, y: h + (y - d*h) * factor };
  }
  edge(point) {
    const p = this.screen(this.project(point)),
      w = this.width,
      h = this.height;
    if (p.x >= 14 && p.x <= w - 14 && p.y >= 24 && p.y <= h - 24) return null;
    const dx = p.x - w / 2,
      dy = p.y - h / 2,
      t = Math.min(
        Math.max(1, w / 2 - 28) / Math.max(0.01, Math.abs(dx)),
        Math.max(1, h / 2 - 42) / Math.max(0.01, Math.abs(dy)),
      );
    const anchor = this.screen({ x: w / 2 + dx * t, y: h / 2 + dy * t }, true);
    return { ...anchor, angle: Math.atan2(dy, dx) };
  }
}
