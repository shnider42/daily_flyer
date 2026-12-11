/** Designed environmental cues; no speech or archival recording is fabricated. */
export const SCENE_BEDS=Object.freeze({
  trench:{noise:'brown',cutoff:720,level:.055,cue:'distant-shell',period:12500},
  assault:{noise:'brown',cutoff:920,level:.06,cue:'distant-shell',period:11000},
  village:{noise:'brown',cutoff:610,level:.044,cue:'distant-shell',period:15000},
  station:{noise:'brown',cutoff:900,level:.027,cue:'train',period:16000},
  kitchen:{noise:'brown',cutoff:260,level:.016,cue:'clock',period:7500},
  workshop:{noise:'brown',cutoff:520,level:.024,cue:'workshop',period:13000},
  street:{noise:'brown',cutoff:820,level:.025,cue:'footfall',period:14500},
  radio:{noise:'white',cutoff:1600,level:.006,cue:null},
  bookshop:{noise:'brown',cutoff:400,level:.012,cue:null},
  quiet:{noise:'brown',cutoff:280,level:.008,cue:null},
});

export function playSceneCue(audio,kind,v,detail={}){
  const pan=Number.isFinite(detail.pan)?Math.max(-1,Math.min(1,detail.pan)):0;
  const noise=options=>audio.noise({...options,pan,gain:options.gain*v});
  const tone=options=>audio.tone({...options,pan,gain:options.gain*v});
  switch(kind){
    case 'civilian-footstep':
      noise({duration:.085,gain:.047,cutoff:detail.surface==='wood'?650:1200,type:'brown',attack:.008});
      if(detail.surface==='wood')tone({duration:.06,from:105,to:67,gain:.018,type:'triangle'});
      return true;
    case 'repair-turn':
      noise({duration:.028,gain:.06,cutoff:2900,filterType:'bandpass'});
      tone({delay:.018,duration:.065,from:680,to:440,gain:.014,type:'triangle'});
      return true;
    case 'lamp-switch':
      noise({duration:.035,gain:.065,cutoff:2100,filterType:'bandpass'});
      noise({delay:.055,duration:.025,gain:.03,cutoff:800,type:'brown'});
      return true;
    case 'courtyard-knock':
      for(const delay of [0,.24]){noise({delay,duration:.065,gain:.07,cutoff:520,type:'brown'});tone({delay,duration:.08,from:165,to:95,gain:.022,type:'triangle'});}
      return true;
    case 'artillery-incoming':
      // A broad rushing whistle signals danger, not a mapped landing point.
      // Keep this cue centered even if a caller supplies positional metadata.
      audio.noise({duration:2.65,gain:.11*v,cutoff:1600,filterType:'bandpass',attack:.75,release:.35,pan:0,group:'artillery-incoming'});
      audio.tone({duration:2.55,from:1050,to:430,gain:.018*v,type:'sine',attack:.55,pan:0,group:'artillery-incoming'});
      audio.noise({delay:1.35,duration:1.55,gain:.07*v,cutoff:2500,filterType:'bandpass',attack:.45,release:.3,pan:0,group:'artillery-incoming'});
      return true;
    case 'explosion':
      // A sharp pressure crack, earth movement and overlapping low reflections.
      // These are post-impact sounds; their position can follow the actual blast.
      noise({duration:.09,gain:.46,cutoff:4300,group:'artillery-near'});
      noise({duration:.72,gain:.48,cutoff:740,type:'brown',attack:.008,group:'artillery-near'});
      tone({duration:.8,from:84,to:27,gain:.36,group:'artillery-near'});
      noise({delay:.04,duration:2.8,gain:.25,cutoff:340,type:'brown',attack:.035,release:.35,group:'artillery-near'});
      noise({delay:.48,duration:2.35,gain:.15,cutoff:520,type:'brown',attack:.11,release:.4,group:'artillery-near'});
      for(const [delay,cutoff,gain] of [[.16,3100,.065],[.43,2300,.045],[.88,1500,.028]])noise({delay,duration:.14,gain,cutoff,filterType:'bandpass',group:'artillery-near'});
      return true;
    case 'distant-artillery':
      noise({duration:.24,gain:.2,cutoff:850,type:'brown',attack:.025,group:'artillery-distant'});
      tone({duration:1.1,from:62,to:28,gain:.11,attack:.04,group:'artillery-distant'});
      noise({delay:.1,duration:2.8,gain:.27,cutoff:280,type:'brown',attack:.18,release:.5,group:'artillery-distant'});
      return true;
    case 'barrage-rumble':
      // Three overlapping swells bridge successive distant reports, then decay.
      for(const [delay,cutoff,gain] of [[0,230,.14],[.85,340,.17],[1.6,260,.12]])audio.noise({delay,duration:2.8,gain:gain*v,cutoff,type:'brown',attack:.55,release:.5,pan:0,group:'artillery-distant'});
      return true;
    case 'whistle':
      // Two breath-shaped blasts and a beating upper partial suggest a field
      // whistle. Modest levels leave gunfire and orders intelligible.
      for(const [delay,duration] of [[0,.19],[.29,.48]]){
        tone({delay,duration,from:2870,to:2820,gain:.07,type:'sine',attack:.025});
        tone({delay:delay+.008,duration:duration-.02,from:3030,to:3010,gain:.025,type:'sine',attack:.02});
        noise({delay,duration,gain:.042,cutoff:2900,filterType:'bandpass',attack:.025,release:.035});
      }return true;
    case 'order':
      noise({duration:.055,gain:.055,cutoff:1500,filterType:'bandpass'});
      noise({delay:.065,duration:.11,gain:.028,cutoff:700,type:'brown'});return true;
    case 'paper':
      for(const [delay,duration,gain] of [[0,.07,.035],[.055,.19,.05],[.19,.12,.022]])noise({delay,duration,gain,cutoff:3100,filterType:'bandpass',attack:.015});return true;
    case 'pencil':
      for(let i=0;i<4;i++)noise({delay:i*.115,duration:.07+(i%2)*.025,gain:.018,cutoff:1800,filterType:'bandpass',attack:.012});return true;
    case 'radio-tune':
      noise({duration:.5,gain:.045,cutoff:1800,filterType:'bandpass',attack:.04});
      tone({delay:.14,duration:.18,from:430,to:720,gain:.012,type:'sine'});
      noise({delay:.35,duration:.3,gain:.02,cutoff:3500,filterType:'highpass',attack:.02});return true;
    case 'distant-shell':
      noise({duration:1.4,gain:.075,cutoff:300,type:'brown',attack:.12,release:.4});
      tone({delay:.02,duration:.55,from:54,to:34,gain:.025,attack:.06});
      noise({delay:.24,duration:.8,gain:.018,cutoff:850,attack:.05});return true;
    case 'door':
      tone({duration:.16,from:92,to:45,gain:.045});noise({duration:.14,gain:.04,cutoff:900,type:'brown'});
      noise({delay:.14,duration:.05,gain:.016,cutoff:2700,filterType:'bandpass'});return true;
    case 'train':
      noise({duration:1.7,gain:.055,cutoff:570,type:'brown',attack:.2,release:.4});
      for(let i=0;i<4;i++)noise({delay:.1+i*.34,duration:.07,gain:.025,cutoff:1400,attack:.005});return true;
    case 'workshop':
      for(const [delay,frequency] of [[0,620],[.25,910],[.67,510]]){tone({delay,duration:.12,from:frequency,to:frequency*.96,gain:.012,type:'triangle'});noise({delay,duration:.025,gain:.025,cutoff:4200});}return true;
    case 'clock':
      noise({duration:.015,gain:.016,cutoff:2200,filterType:'bandpass'});noise({delay:.5,duration:.02,gain:.012,cutoff:1700,filterType:'bandpass'});return true;
    case 'footfall':
      for(let i=0;i<3;i++)noise({delay:i*.42,duration:.09,gain:.022,cutoff:620,type:'brown',attack:.01});return true;
    default:return false;
  }
}
