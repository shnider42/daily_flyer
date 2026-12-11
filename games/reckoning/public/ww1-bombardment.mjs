/** Intermittent WWI artillery. Most reports belong to the wider battlefield. */
export const BOMBARDMENT_LIMITS=Object.freeze({nearShells:2,blastRadius:76,flightTime:3.2,recentSeconds:7,nearSeparation:190});
const TAU=Math.PI*2;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export class WW1Bombardment {
  constructor(game,random){
    this.game=game;this.random=random;this.phase='lull';this.phaseRemaining=this.range(14,22);
    this.distantClock=this.range(3,6);this.nearClock=this.range(10,14);
    this.recent=[];this.bursts=0;this.farImpacts=0;this.nearShells=0;this.cluster=0;
  }
  range(a,b){return a+(b-a)*this.random();}
  stop(){this.phase='silent';this.phaseRemaining=Infinity;this.distantClock=Infinity;this.nearClock=Infinity;this.recent=[];}
  update(dt){
    const game=this.game;
    if(game.paused||game.finished||!game.active)return;
    if(game.ceasefire){this.stop();return;}
    if(this.phase==='silent')return;
    this.recent=this.recent.map(point=>({...point,life:point.life-dt})).filter(point=>point.life>0);
    this.phaseRemaining-=dt;
    if(this.phaseRemaining<=0){
      if(this.phase==='lull'){
        this.phase='rolling';this.phaseRemaining=this.range(9,14);this.bursts++;
        this.distantClock=0;this.nearClock=Math.min(this.nearClock,this.range(.7,1.6));this.cluster=0;
        game.sound('barrage-rumble',.65);
        game.callbacks.onEvent('Artillery barrage — take cover.');
      }else{
        this.phase='lull';this.phaseRemaining=this.range(18,30);
        this.distantClock=this.range(5,10);this.nearClock=this.range(10,18);
      }
    }
    this.distantClock-=dt;
    if(this.distantClock<=0){
      this.distantImpact();this.cluster++;
      this.distantClock=this.phase==='rolling'
        ?(this.cluster%4===0?this.range(1.35,2.2):this.range(.42,.9))
        :this.range(5,10);
    }
    this.nearClock-=dt;
    if(this.nearClock<=0){
      this.nearbyShell();
      this.nearClock=this.phase==='rolling'?this.range(2.9,4.4):this.range(10,18);
    }
  }
  distantImpact(){
    const {player,world}=this.game;
    for(let attempt=0;attempt<16;attempt++){
      const angle=this.random()*TAU,range=this.range(440,1050);
      const point={x:clamp(player.x+Math.cos(angle)*range,50,world.width-50),y:clamp(player.y+Math.sin(angle)*range,50,world.height-50)};
      if(distance(point,player)<380)continue;
      this.game.distantArtilleryImpact({...point,radius:76,distant:true});this.farImpacts++;return;
    }
  }
  nearbyShell(){
    const game=this.game,{player,world}=game;
    if(game.shells.length>=BOMBARDMENT_LIMITS.nearShells)return false;
    for(let attempt=0;attempt<18;attempt++){
      const angle=this.random()*TAU,range=this.range(110,320);
      const point={x:clamp(player.x+Math.cos(angle)*range,70,world.width-70),y:clamp(player.y+Math.sin(angle)*range,70,world.height-70)};
      if(distance(point,player)<BOMBARDMENT_LIMITS.blastRadius+30)continue;
      if([...game.shells,...this.recent].some(other=>distance(other,point)<BOMBARDMENT_LIMITS.nearSeparation))continue;
      game.queueArtillery(point);this.recent.push({...point,life:BOMBARDMENT_LIMITS.recentSeconds});this.nearShells++;return true;
    }
    return false;
  }
  snapshot(){return{phase:this.phase,bursts:this.bursts,farImpacts:this.farImpacts,nearShells:this.nearShells};}
}
