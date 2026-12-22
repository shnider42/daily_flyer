// Six seconds of animation plus time to read the outcome at normal speed.
export const PLAY_MS=7500, REVEAL_MS=5200;
export const SPEEDS=[0.5,1,1.5,2,4,8];

export class Timeline {
 constructor(count){
  if(!Number.isInteger(count)||count<1)throw new RangeError('No plays');
  this.length=count*PLAY_MS;
  this.position=0;
  this.rate=1;
  this.playing=false;
 }
 get ended(){return this.position===this.length}
 get index(){return Math.min(this.length/PLAY_MS-1,Math.floor(this.position/PLAY_MS))}
 get elapsed(){return this.position-this.index*PLAY_MS}
 get revealed(){return this.elapsed>=REVEAL_MS}
 get remaining(){return Math.ceil((this.length-this.position)/this.rate/1000)}
 setSpeed(rate){if(SPEEDS.includes(rate))this.rate=rate}
 seek(ms){
  if(Number.isFinite(ms))this.position=Math.min(this.length,Math.max(0,ms));
  if(this.ended)this.playing=false;
 }
 jump(index){this.seek(Math.trunc(index)*PLAY_MS)}
 advance(ms){if(this.playing&&ms>0)this.seek(this.position+ms*this.rate)}
 scores(plays){
  const p=plays[this.index-(this.revealed?0:1)];
  return {away:p?.awayScore??0,home:p?.homeScore??0};
 }
}
