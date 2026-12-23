// Only the field buffer scales. Camera geometry, the clock, touch areas and
// the DOM scoreboard continue to use CSS dimensions and the original cadence.
const AUTO = 1750000, LOW = 720000, HIGH = 4200000;
export class IceResolution {
  constructor() { this.reset(); }
  reset() {
    this.budget = AUTO;
    this.age = this.frames = this.stable = 0;
  }
  sample(dt, active) {
    if (!active || !(dt > 0) || dt > .25) {
      this.age = this.frames = this.stable = 0;
      return;
    }
    this.age += dt;
    this.frames++;
    if (this.age < 2) return;
    const rate = this.frames / this.age;
    this.stable = rate >= 54 ? this.stable + 1 : 0;
    if (rate < 42) this.budget = Math.max(LOW,Math.round(this.budget*.74));
    if (this.stable >= 2) {
      this.budget = Math.min(AUTO,Math.round(this.budget*1.12));
      this.stable = 0;
    }
    this.frames = this.age = 0;
  }
  scale(width,height,dpr,quality) {
    const budget = quality === "low" ? LOW : quality === "high" ? HIGH : this.budget;
    return Math.min(dpr, 2, Math.sqrt(budget / Math.max(1,width*height)));
  }
}

// Static soft reflections and cut marks in ice space cost nothing per frame.
export function iceLights(c) {
  c.save();
  for (const y of [205,540,875]) {
    for (const x of [145,535]) {
      const glow = c.createRadialGradient(x,y,0,x,y,245);
      glow.addColorStop(0,"#ffffff86");
      glow.addColorStop(.55,"#f6fcff40");
      glow.addColorStop(1,"#d5efff00");
      c.fillStyle = glow;
      c.fillRect(x-245,y-245,490,490);
    }
  }
  c.lineWidth = .85;
  for (let i=0;i<570;i++) {
    const x = (i*137)%688, y = (i*i*7 + i*47)%1080;
    const angle = (i*127)%37;
    c.strokeStyle = i%3 ? "#ffffff5c" : "#41769b16";
    c.beginPath(); c.arc(x,y,18+i%148,angle,angle+.25+(i%13)*.02); c.stroke();
  }
  c.restore();
}

export function puckDepth(c, radius) {
  // A dark rubber side wall and a narrow reflection keep the silhouette
  // legible when the puck crosses a black sweater or the goal mesh.
  c.save();
  c.scale(radius,radius);
  c.fillStyle="#07121b"; c.strokeStyle= "#f9fdff"; c.lineWidth=.24;
  c.beginPath(); c.ellipse(0,.12,1,.77,0,0,Math.PI*2); c.fill(); c.stroke();
  c.fillStyle="#253749";
  c.beginPath(); c.ellipse(0,-.12,.91,.55,0,0,Math.PI*2); c.fill();
  c.strokeStyle="#91b7cd"; c.lineWidth=.12;
  c.beginPath(); c.ellipse(0,-.12,.82,.49,0,3.5,5.05); c.stroke();
  c.restore();
}
