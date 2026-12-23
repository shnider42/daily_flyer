// Sample in rink space so camera motion cannot leave tracks. The short history
// is per slot and discarded when a different skater takes the shift.
const SAMPLE = 1 / 20, LIFE = .52, SPRAY = .26;
const INK = ["#34638210", "#34638220", "#34638236"];

export class SkateIce {
  constructor() {
    this.tracks = new Map();
    this.spray = [];
    this.reset();
  }

  reset() {
    this.tracks.clear();
    this.spray.length = 0;
    this.elapsed = 0;
    this.lastTime = undefined;
  }

  sample(p, dt) {
    const speed = Math.hypot(p.vx, p.vy);
    let track = this.tracks.get(p.id);
    // Reject warps at restarts and large multiplayer corrections.
    if (!track || track.index !== p.rosterIndex ||
        Math.hypot(p.x - track.x, p.y - track.y) > 12 + dt * 440) {
      track = { index: p.rosterIndex, points: [], cooldown: 0 };
      this.tracks.set(p.id, track);
    }
    const points = track.points;
    track.cooldown -= dt;
    if (track.speed > 165 && track.cooldown <= 0 && this.spray.length < 8) {
      // Shavings fly outward from a carve or ahead of a braking edge.
      const dx = track.vx - p.vx, dy = track.vy - p.vy;
      const force = Math.hypot(dx, dy) / dt;
      const burst = track.speed <= 260 && speed > 260;
      if (burst || force > 680 || track.speed - speed > dt * 360) {
        this.spray.push({ x: p.x, y: p.y, angle: Math.atan2(dy, dx),
          power: burst ? .44 : Math.min(1, force / 1100), age: 0 });
        track.cooldown = .25;
      }
    }
    if (speed > 100 && (!points.length || Math.hypot(p.x - track.x, p.y - track.y) > 2)) {
      // A burst widens the stride. Offset each blade perpendicular to travel.
      const spread = (speed > 255 ? 12 : 10) / speed;
      points.push({ x: p.x, y: p.y, dx: -p.vy * spread, dy: p.vx * spread, age: 0 });
    }
    track.x = p.x; track.y = p.y;
    track.vx = p.vx; track.vy = p.vy; track.speed = speed;
  }

  draw(ctx, state, dt) {
    if (state.time < this.lastTime || dt > .2) this.reset();
    this.lastTime = state.time;
    this.elapsed += dt;
    for (const [id, track] of this.tracks) {
      const p = state.players[id];
      if (!p || p.offIce || p.retired || p.rosterIndex !== track.index) {
        this.tracks.delete(id);
        continue;
      }
      for (const point of track.points) point.age += dt;
      while (track.points[0]?.age >= LIFE) track.points.shift();
    }
    for (const cloud of this.spray) cloud.age += dt;
    while (this.spray[0]?.age >= SPRAY) this.spray.shift();
    if (this.elapsed >= SAMPLE - 1e-6) {
      for (const p of state.players)
        if (!p.keeper && !p.offIce && !p.retired) this.sample(p, this.elapsed);
      this.elapsed = 0;
    }

    ctx.save();
    // Batch all blades into three fading paths, independent of roster size.
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    for (let layer = 0; layer < INK.length; layer++) {
      ctx.strokeStyle = INK[layer];
      ctx.beginPath();
      for (const { points } of this.tracks.values()) {
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1], b = points[i];
          if (Math.floor(a.age / LIFE * 3) !== 2 - layer || b.age + .14 < a.age) continue;
          ctx.moveTo(a.x + a.dx, a.y + a.dy);
          ctx.lineTo(b.x + b.dx, b.y + b.dy);
          ctx.moveTo(a.x - a.dx, a.y - a.dy);
          ctx.lineTo(b.x - b.dx, b.y - b.dy);
        }
      }
      ctx.stroke();
    }
    ctx.strokeStyle = "#fff";
    for (const cloud of this.spray) {
      const t = cloud.age / SPRAY;
      ctx.globalAlpha = (1 - t) * .93;
      ctx.lineWidth = 3 - t;
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) {
        const angle = cloud.angle + i * .23;
        const x = Math.cos(angle), y = Math.sin(angle);
        const r = 14 + ((i + 3) * 5 % 9) + (26 + cloud.power * 30) * t * (1.4 - .5 * t);
        const length = (i % 2 ? 6 : 3) * (1 - t);
        ctx.moveTo(cloud.x + x * r, cloud.y + y * r);
        ctx.lineTo(cloud.x + x * (r + length), cloud.y + y * (r + length));
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
