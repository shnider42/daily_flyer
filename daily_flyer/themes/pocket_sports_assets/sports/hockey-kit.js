// Skate uniforms are revolved sections in local (right, forward, height)
// coordinates. Only the visible half of each section reaches the atlas.
// Each kit lazily fills one sheet as players turn. The animated limbs,
// number, stick, lean and footwork stay independent of these cached parts.
const TAU = 2 * Math.PI;
const INK = "#07192c", WHITE = "#f5faff", STEEL = "#9fbed1";
const ANGLES = 40, COLUMNS = 8, ROWS = ANGLES / COLUMNS;
const CELL_W = 62, CELL_H = 42, DENSITY = 3, HELMET_X = 48;
// Four uniforms bound memory to under 15 MiB of RGBA backing stores,
// even after scrolling through every pairing in the matchup preview.
const kits = new Map();
const SHIELD = ["#102230","#12334c","#28485f","#34617c","#5d91ad","#a4deec","#cff9ff","#f9ffff","#edffff"];
const N=16;
const directions = Array.from({length:N},(_,i)=>{
  const a=(i+.5)*TAU/N;
  return [Math.sin(a),Math.cos(a)];
});

function dye(color) {
  const value = parseInt(color.slice(1),16);
  function shade(amount) {
    return "#" + [16,8,0].map((shift,i)=>{
      const n = value >> shift & 255;
      const light = amount < 0 ? [1,8,17] : [212,235,255];
      return Math.round(n+(light[i]-n)*Math.abs(amount)).toString(16).padStart(2,"0");
    }).join("");
  }
  return {
    deep:shade(-.56), shade:shade(-.25), base:color, rim:shade(.36),
    light:shade(.17), faces:[-.54,-.38,-.26,-.1,0,.09,.18,.32,.57].map(shade)
  };
}

export function kitFor(team, side) {
  const [club, accent] = team.colors;
  const key = `${team.id}/${club}/${accent}/${side}`;
  if (kits.has(key)) return kits.get(key);
  if (kits.size===4) {
    const oldest=kits.keys().next().value;
    const old=kits.get(oldest);
    if (old.atlas) old.atlas.canvas.width=0;
    kits.delete(oldest);
  }
  const shirt = dye(side ? WHITE : club);
  const stripe = dye(side ? club : accent);
  const piping = dye(side ? accent : WHITE);
  const dark = dye(INK);
  const lightHome = ["#FFB81C","#F47A38","#6CACE4","#B4975A"].includes(club);
  const kit = {
    shirt, stripe, piping, dark, steel:dye(STEEL), visor:dye("#18354b"),
    pants:dye(["bos","ana","chi","phi","car","njd","ott","pit","sjs"].includes(team.id) ? "#151e2a" : lightHome ? accent : club),
    helmet: side ? shirt : dye(lightHome ? accent : club),
    numbers: side || lightHome ? INK : WHITE,
    contrast: side || lightHome ? WHITE : INK,
    atlas:null, populated:new Uint8Array(ANGLES),
  };
  kits.set(key,kit);
  return kit;
}

function face(c, vertices, color, seam=.48) {
  c.beginPath(); c.moveTo(...vertices[0]);
  for (let i=1; i<vertices.length; i++) c.lineTo(...vertices[i]);
  c.closePath();
  // Half-pixel overlap closes the antialiasing seams between touching panels.
  c.fillStyle=color; c.fill();
  if (seam) { c.lineWidth=seam; c.strokeStyle=color; c.stroke(); }
}

// The cached torso is upright. Its waist is sheared onto the moving hips
// at draw time. The fixed overhead key light follows the rink, not the body.
function mesh(c, kit, heading, headOnly=null) {
  // Each cross section gives height, lateral and forward radii, material,
  // and optional forward offset. Height projects upward in rink space.
  const dx=Math.cos(heading), dy=Math.sin(heading);
  const vertex = (right,forward,height) => [
    -dy*right+dx*forward, .53*(dx*right+dy*forward)-height
  ];
  function section(rows, visor=false) {
    let last;
    for (const [h,w,d,cloth,offset=0] of rows) {
      const next = directions.map(([u,v])=>vertex(w*u,offset+d*v,h));
      if (last) {
        const [oldH,oldW,oldD]=last.row;
        const slope=((oldW-w)+(oldD-d))*.5/(h-oldH);
        const k=1/Math.hypot(1,slope);
        for (let i=0;i<N;i++) {
          const j=(i+1)%N;
          const [u,v]=directions[i], [u1,v1]=directions[j];
          const x=(-dy*(u+u1)+dx*(v+v1))*.5;
          const y=(dx*(u+u1)+dy*(v+v1))*.5;
          if (.53*slope+y<-.015) continue;
          const intensity = Math.max(0, Math.min(8, Math.round(3.3+(-x*3.2+y*.65+slope*3.1)*k)));
          const shield = visor && cloth===kit.visor && v+v1>1;
          const color = shield ? SHIELD[intensity] : cloth.faces[intensity];
          face(c,[last.points[i],last.points[j],next[j],next[i]],color);
        }
      }
      last={points:next,row:[h,w,d]};
    }
    face(c,last.points,last.row[0]>7?kit.helmet.rim:kit.shirt.light);
  }

  const {shirt,stripe,piping,dark,helmet,visor}=kit;
  if (headOnly!==true) {
    c.save();
    c.translate(17,12);
    section([
      [-21,11,6],[-19.5,11.7,6.7,dark],[-18,11.8,6.8,shirt],
      [-16.5,11.7,6.7,piping],[-13.4,11,6.5,stripe],[-12.6,10.8,6.4,piping],
      [-9,10.6,6.6,shirt],[-2,13.3,8.3,shirt],[1.5,13.4,8.5,shirt],
      [4.7,10.4,7.2,shirt],[5.5,6.3,5.5,stripe],[6,5.3,4.6,dark]
    ]);
    c.restore();
    if (headOnly===false) return;
  }

  c.save();
  c.translate(HELMET_X,17);
  // A narrow silhouette keeps away helmets distinct on white ice.
  c.fillStyle="#132e48";
  c.beginPath(); c.ellipse(0,.2,8.8,10.1,0,0,TAU); c.fill();
  // Under-shell, swept visor and moulded crown are complete on the rear.
  section([
    [-8.5,3.5,3.8,null,1],[-7.4,5.2,6.4,dark,1.35],
    [-5,6.1,7.4,dark,1.25],[-4.2,7.6,9,helmet,.3],
    [-.2,7.8,9.4,visor,.4],[.15,8.25,9.6,dark,.45],
    [1.4,8.15,9.6,helmet,.45],[4.1,7.6,8.5,helmet],
    [6.7,5.6,6.7,helmet],[7.8,3,3.4,helmet]
  ],true);
  // Crown vents, contrast stripe, chin guard and visor reflections.
  const plate=(x1,x2,v1,v2,h,color)=>face(c,[vertex(x1,v1,h),vertex(x2,v1,h),
    vertex(x2,v2,h),vertex(x1,v2,h)],color,.2);
  plate(-1.3,1.3,-6.6,6.9,7.1,stripe.light);
  for(const s of [-1,1]) {
    plate(3*s,4.3*s,-3.8,2.9,6.9,helmet.deep);
    plate(4.3*s,5.1*s,-2.7,1.9,6.5,helmet.rim);
    if (dx*s>.3) {
      plate(s*5.6,s*7.5,-1.8,2.2,-2.9,helmet.shade);
      plate(s*6,s*7.6,-1,1.4,-2.2,stripe.base);
    }
  }
  if (dy>.25) {
    face(c,[vertex(-3,7,-6),vertex(3,7,-6),vertex(2.4,6.8,-8.3),vertex(-2.4,6.8,-8.3)],"#b78261");
    face(c,[vertex(-4,8.4,-5),vertex(5.1,8.1,-5),vertex(2,8.1,-4.1)],"#c5f3ff");
  }
  c.restore();
}

function image(c, kit, pose, head) {
  const index = (Math.round(Math.atan2(pose.dy,pose.dx)*ANGLES/TAU)+ANGLES)%ANGLES;
  const x = (index%COLUMNS)*CELL_W, y = Math.floor(index/COLUMNS)*CELL_H;
  if (c.drawImage && typeof document !== "undefined" && kit.atlas!==false) {
    if (!kit.atlas) {
      const sheet=document.createElement("canvas");
      sheet.width=CELL_W*COLUMNS*DENSITY;
      sheet.height=CELL_H*ROWS*DENSITY;
      kit.atlas=sheet.getContext("2d") || false;
    }
    const layer=kit.atlas;
    if (layer) {
      if (!kit.populated[index]) {
        layer.setTransform(DENSITY,0,0,DENSITY,x*DENSITY,y*DENSITY);
        layer.lineJoin="round";
        mesh(layer,kit,index*TAU/ANGLES);
        kit.populated[index]=1;
      }
      const offset=head?34:0, width=head?28:34;
      c.drawImage(layer.canvas,(x+offset)*DENSITY,y*DENSITY,width*DENSITY,CELL_H*DENSITY,
        head?-14:-17,head?-17:-12,width,CELL_H);
      return;
    }
  }
  // Draw the same geometry directly if no backing store is available.
  c.save();
  if (head) c.translate(-HELMET_X,-17);
  else c.translate(-17,-12);
  mesh(c,kit,index*TAU/ANGLES,head);
  c.restore();
}

export function jersey(c, pose, kit, number, keeper) {
  const {chest:[x,y], hips:[u,v],dy}=pose;
  c.save();
  c.translate(x,y);
  if(c.transform) c.transform(keeper?1.12:1,0,(u-x)/18,(v-y)/18,0,0);
  image(c,kit,pose,false);
  c.restore();

  // A side-facing player wears the number on the near shoulder instead.
  if (Math.abs(dy)<.55) return;
  const printY=y+(v-y)*.48+1.75;
  const printX=x+(u-x)*.45;
  numeral(c,kit,number,printX,printY,.8+.2*Math.abs(dy),Math.max(.72,Math.min(1.13,(v-y)/18)));
}

export function numeral(c,kit,number,x,y,width,height) {
  c.save();
  c.translate(x,y);
  c.scale(width,height);
  c.textAlign="center"; c.font="1000 13px system-ui,sans-serif";
  c.lineWidth=2; c.strokeStyle=kit.contrast;
  c.strokeText(number,0,4);
  c.fillStyle=kit.numbers; c.fillText(number,0,4);
  c.restore();
}

export function helmet(c,pose,kit,keeper) {
  c.save();
  c.translate(...pose.head);
  if (keeper) c.scale(1.12,1.12);
  image(c,kit,pose,true);
  if (keeper && pose.dy>-.35) {
    const ox=pose.dx*4, oy=5+pose.dy*2;
    c.beginPath();
    for (let i=-4;i<=4;i+=2.7) {
      c.moveTo(ox+i,oy-3); c.lineTo(ox+i*.78,oy+4);
    }
    c.moveTo(ox-5,oy+1); c.lineTo(ox+5,oy+1);
    c.strokeStyle=STEEL; c.lineWidth=.92; c.stroke();
  }
  c.restore();
}
