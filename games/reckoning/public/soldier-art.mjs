/** Shared material palette and proportion language for living and fallen people. */
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function uniformPalette(side,nation){
  if(nation==='french')return{cloth:'#586c72',light:'#718087',dark:'#3e5157',leather:'#493f31',helmet:'#54686d',skin:'#9b8870'};
  if(nation==='american')return{cloth:'#65694e',light:'#7d8060',dark:'#454b39',leather:'#403a2d',helmet:'#626a51',skin:'#a08b72'};
  if(nation==='british')return{cloth:'#73694f',light:'#8b7e5c',dark:'#514b38',leather:'#493d2c',helmet:'#6e7055',skin:'#9f8870'};
  if(nation==='soviet')return{cloth:'#7a7254',light:'#918567',dark:'#534f3b',leather:'#47392c',helmet:'#62684e',skin:'#9c876e'};
  if(side==='civilian'||side==='evacuee')return{cloth:'#7e7568',light:'#978a77',dark:'#514d47',leather:'#43392f',helmet:'#665e51',skin:'#a38d75'};
  if(nation==='german'||side!=='enemy')return{cloth:'#626c59',light:'#79836a',dark:'#424f40',leather:'#3f3b2e',helmet:'#606d53',skin:'#a18b70'};
  return{cloth:'#706851',light:'#887d61',dark:'#4a4939',leather:'#40392e',helmet:'#646650',skin:'#99846d'};
}
function limb(g,points,width,base,light){
  g.strokeStyle='#30372d';g.lineWidth=width+.85;g.lineCap='round';g.lineJoin='round';g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
  g.strokeStyle=base;g.lineWidth=width;g.stroke();
  if(light){g.strokeStyle=light;g.lineWidth=1.15;g.beginPath();g.moveTo(points[0][0],points[0][1]-1);g.lineTo(points[1][0],points[1][1]-1);g.stroke();}
}
export function drawLivingSoldier(g,a,{profile,time=0,year=1944,player=false,civilian=false,reducedMotion=false,reducedFlashes=false}={}){
  const c=uniformPalette(civilian?'civilian':a.side,a.nation),walking=a.moving||a.following||a.step>0;
  const stride=walking?Math.sin(a.step||0)*(a.crouch?2.6:4.5):0;
  const cycle=profile?.action==='bolt'&&Number.isFinite(a.lastShot)?clamp((time-a.lastShot)/profile.interval,0,1):1;
  const bolt=cycle>.16&&cycle<.82?Math.sin((cycle-.16)/.66*Math.PI)*7:0;
  const reload=a.reload>0?Math.sin(time*8)*2:0;
  const kick=a.flash>0?1.7:0;
  g.save();g.translate(a.x,a.y);
  g.fillStyle='rgba(12,18,16,.3)';g.beginPath();g.ellipse(3,5,a.crouch?14:15,10,0,0,TAU);g.fill();g.rotate(a.angle||0);
  if(a.crouch)g.scale(.9,.96);
  // Knees, trouser folds, gaiters and small boot soles remain readable at play scale.
  for(const side of[-1,1]){
    const foot=-13+stride*side,knee=-6+stride*side*.4;
    limb(g,[[-5,side*4.8],[knee,side*7],[foot,side*8]],5.4,c.cloth,c.light);
    g.fillStyle=c.dark;g.fillRect(foot-2,side*8-2.7,5,5.4);
    g.fillStyle='#302e25';g.beginPath();g.ellipse(foot-2.5,side*8,4.6,2.9,-side*.12,0,TAU);g.fill();
    g.strokeStyle='#514b3c';g.lineWidth=.8;g.beginPath();g.moveTo(foot-4,side*8-1);g.lineTo(foot+1,side*8-1);g.stroke();
  }
  // Shoulder/tunic silhouette, asymmetric folds, pack and webbing.
  g.fillStyle=c.dark;g.beginPath();g.moveTo(-10,-6);g.lineTo(-3,-9);g.lineTo(6,-8);g.lineTo(9,-3);g.lineTo(8,5);g.lineTo(1,9);g.lineTo(-10,7);g.closePath();g.fill();
  g.fillStyle=c.cloth;g.beginPath();g.moveTo(-8,-5);g.lineTo(-2,-8);g.lineTo(5,-7);g.lineTo(7,0);g.lineTo(4,7);g.lineTo(-8,6);g.closePath();g.fill();
  g.strokeStyle=c.light;g.lineWidth=1;g.beginPath();g.moveTo(-6,-5);g.lineTo(2,-6);g.moveTo(-6,4);g.lineTo(1,5);g.stroke();
  g.fillStyle=c.leather;g.fillRect(-7,-7,2,14);g.fillRect(-5,4,7,2);
  if(!civilian){
    g.fillStyle='#4b5140';g.beginPath();g.roundRect(-12,-4,6,9,1.8);g.fill();g.strokeStyle='#99927a';g.lineWidth=.7;g.strokeRect(-11,-3,4,7);
    g.fillStyle=c.leather;g.fillRect(-4,-8,4,4);g.fillRect(-2,5,4,4);g.fillStyle='#a49b79';g.fillRect(-3,-7,2,.8);
    g.strokeStyle='#b0a68a';g.lineWidth=1;g.beginPath();g.moveTo(-7,-5);g.lineTo(4,5);g.stroke();
    g.fillStyle='#5d6551';g.beginPath();g.ellipse(-9,7,3,2.5,.5,0,TAU);g.fill();
  }
  const support=profile?.support?3:0;
  if(civilian){limb(g,[[3,-7],[0+stride*.3,-11],[-5+stride*.6,-12]],4.4,c.cloth,c.light);limb(g,[[3,7],[-2-stride*.3,11],[-6-stride*.6,10]],4.5,c.cloth,c.light);g.fillStyle=c.skin;g.beginPath();g.ellipse(-5+stride*.6,-12,2.3,1.8,0,0,TAU);g.ellipse(-6-stride*.6,10,2.3,1.8,0,0,TAU);g.fill();}
  else{limb(g,[[3,-7],[9,-9],[14-kick,-5]],4.4,c.cloth,c.light);limb(g,[[3,7],[9,8+reload],[15-bolt-kick,1+reload]],4.5,c.cloth,c.light);g.fillStyle=c.skin;g.beginPath();g.ellipse(14-kick,-5,2.5,1.8,0,0,TAU);g.ellipse(15-bolt-kick,1+reload,2.4,1.9,0,0,TAU);g.fill();}
  if(!civilian&&profile){
    const barrel=profile.barrel||28;
    g.strokeStyle='#252b28';g.lineWidth=profile.support?4:2.4;g.beginPath();g.moveTo(9-kick,-3.5);g.lineTo(barrel-kick,-3.5);g.stroke();
    g.strokeStyle=profile.action==='bolt'||profile.action==='self-loading'?'#705841':'#3d423b';g.lineWidth=4;g.beginPath();g.moveTo(5-kick,-3.5);g.lineTo(17-kick,-3.5);g.stroke();
    g.strokeStyle='#9a9b85';g.lineWidth=.75;g.beginPath();g.moveTo(14-kick,-5);g.lineTo(barrel-1-kick,-5);g.stroke();
    if(profile.action!=='bolt'){g.fillStyle='#2f342e';g.fillRect(12-kick,-2.5,4,profile.support?6:8);}
    if(profile.support){g.strokeStyle='#4b5045';g.lineWidth=1.2;g.beginPath();g.moveTo(barrel-7,-4);g.lineTo(barrel-3,-10);g.moveTo(barrel-7,-3);g.lineTo(barrel-3,3);g.stroke();}
    if(bolt>0){g.fillStyle='#a3a18c';g.fillRect(11-bolt,-5,4,1.6);}
    if(a.flash>0&&!reducedMotion&&!reducedFlashes){g.fillStyle='#e5c58a';g.beginPath();g.moveTo(barrel,-4);g.lineTo(barrel+9,-7);g.lineTo(barrel+6,-3);g.lineTo(barrel+11,-1);g.lineTo(barrel,0);g.closePath();g.fill();}
  }
  // Neck and face remain beneath the helmet instead of a round head on a token.
  g.fillStyle=c.skin;g.beginPath();g.ellipse(6,0,4.4,4.1,0,0,TAU);g.fill();
  g.fillStyle=c.dark;g.beginPath();g.ellipse(3,-.5,7.8,6.7,0,0,TAU);g.fill();
  const broad=a.nation==='british'||(a.nation==='american'&&year<1941);
  if(broad){g.fillStyle=c.helmet;g.beginPath();g.ellipse(2,-.5,9,7.8,0,0,TAU);g.fill();}
  g.fillStyle=c.helmet;g.beginPath();g.ellipse(3,-.8,civilian?6.5:7,5.9,0,0,TAU);g.fill();
  g.fillStyle=c.light;g.globalAlpha=.35;g.beginPath();g.ellipse(2,-2,4.8,2.3,-.18,0,TAU);g.fill();g.globalAlpha=1;
  g.strokeStyle=c.dark;g.lineWidth=1.4;g.beginPath();g.arc(3,-.5,6.4,-.2,2.4);g.stroke();
  if(a.nation==='french'){g.strokeStyle='#879497';g.lineWidth=1.3;g.beginPath();g.moveTo(-3,-1);g.lineTo(9,-1);g.stroke();}
  if(civilian){g.fillStyle='#4c463d';g.fillRect(6,-5,4,9);}
  g.restore();
  if(player){g.strokeStyle='#d4c18a';g.lineWidth=1.4;g.beginPath();g.arc(a.x,a.y,21,-.65,Math.PI+.65);g.stroke();}
  else if(a.role==='officer'){g.fillStyle='#d7bb78';g.beginPath();g.moveTo(a.x,a.y-25);g.lineTo(a.x+4,a.y-20);g.lineTo(a.x,a.y-15);g.lineTo(a.x-4,a.y-20);g.closePath();g.fill();}
  else if(a.side==='ally'){g.fillStyle='#9fb5a0';g.beginPath();g.arc(a.x,a.y-20,2,0,TAU);g.fill();}
}
