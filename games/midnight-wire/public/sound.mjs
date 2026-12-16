// A narrow-band phone ring, relay clicks and a short three-note interval for the desk.
const levels={click:.04, call:.043, line:.026, win:.052, loss:.057, alert:.045};
const cues={
  click:[1050], call:[480,620,935], line:[438,478,438,478], win:[349,523,698], loss:[294,247,147], alert:[740,740]
};
let ac, enabled=true;
try{enabled=localStorage.getItem('mw-sound')!=='off'}catch{}
export function active(){return enabled}
export function toggle(){
  enabled=!enabled;
  try{localStorage.setItem('mw-sound',enabled?'on':'off')}catch{}
  if(enabled){unlock();play('call')}
}
export function unlock(){
  try{
    if(!enabled||!window.AudioContext)return;
    ac??=new AudioContext();
    if(ac.state==='suspended')ac.resume().catch(()=>{});
  }catch{}
}
export function play(cue){
  if(!ac||!enabled||ac.state!=='running')return;
  const len=cue==='click'?.028:cue==='call'||cue==='alert'?.09:cue==='line'?.16:.34;
  cues[cue].forEach((hz,i)=>{
    const osc=ac.createOscillator(),gain=ac.createGain(),t=ac.currentTime+i*len*.68;
    osc.type=cue==='click'?'square':cue==='line'?'sine':'triangle';
    osc.frequency.value=hz;
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(levels[cue],t+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,t+len);
    osc.connect(gain).connect(ac.destination);osc.start(t);osc.stop(t+len+.01);
  });
}
