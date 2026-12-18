// Pocket Skate. All instruments, board sounds and continuous textures are drawn
// into small mono buffers here. Only the playback graph runs on the audio thread.
const RATE = 24000, TAU = Math.PI * 2
const {sin, exp, tanh} = Math
const clamp = (x, a=0, b=1) => Math.max(a, Math.min(b, x))
const pitch = semitones => 2 ** (semitones / 12)
const rand = () => Math.random()*2 - 1

// A high-passed attack, a hollow deck and the smaller resonances of the hardware.
const hits = {
  tap: [.134, (t,l,h) => .52*l*exp(-115*t) + .36*h*exp(-305*t)
    + (.74*sin(2260*t)+.32*sin(5870*t))*exp(-67*t) + .13*sin(11450*t)*exp(-32*t)],
  snap: [.208, (t,l,h) => (.68*l + .48*h)*exp(-106*t)
    + (.79*sin(1600*t) + .48*sin(3550*t) + .25*sin(9770*t))*exp(-49*t)
    + .20*sin(13800*t)*exp(-26*t)],
  truck: [.24, (t,l,h) => (l*.48 + h*.32)*exp(-177*t)
    + (sin(6180*t) + .46*sin(18400*t) + .26*sin(25400*t))*exp(-26*t)
    + .25*sin(12800*t)*exp(-20*t)],
  thud: [.236, (t,l) => .8*sin(490*t + 7*(1-exp(-86*t)))*exp(-26*t)
    + (.5*l + .24*sin(1010*t))*exp(-43*t)],
  scuff: [.29, (t,l,h) => (l + h*.17)*(1-exp(-210*t))*exp(-18*t)*(1 + .19*sin(296*t))],
  skid: [.62, (t,l,h) => (l*.66 + h*.29 + .19*sin(3100*t + 9*sin(62*t)))*(1-exp(-63*t))
    * exp(-6.3*t) * (.74 + .23*sin(72*t + sin(14*t)))],
  swish: [.283, (t,l,h) => (l + h*.14)*t*54*exp(-22*t)],
  tick: [.095, (t,l,h) => (sin(5700*t) + .35*sin(7600*t) + h*.2)*exp(-78*t)],
  chime: [.54, t => (1-exp(-940*t))*(sin(2764.6*t)*exp(-10*t)
    + .30*sin(5529.2*t)*exp(-22*t) + .13*sin(8301*t)*exp(-33*t))],
  bell: [1.22, t => (1-exp(-2800*t))*(sin(5530*t)*exp(-4.1*t)
    + .63*sin(7848*t)*exp(-8*t) + .29*sin(13180*t)*exp(-5.6*t))],
  kick: [.407, (t,l,h) => tanh(1.7*sin(326*t + 14*(1-exp(-65*t)))*exp(-13*t)
    + (1.4*l + .41*h)*exp(-245*t))],
  snare: [.28, (t,l,h) => tanh((sin(1124*t + 2*(1-exp(-167*t))) + .6*sin(1740*t))*exp(-28*t)
    + (.81*l + .69*h)*exp(-18*t) + .66*h*exp(-132*t))],
  clap: [.32, (t,l,h) => (l + .33*h)*exp(-15*t)*(t < .035 ? (1 + .83*sin(556*t)) : 1)],
  hat: [.10, (t,l,h) => (h + .18*sin(28600*t) + .15*sin(37400*t))*exp(-68*t)],
  open: [.37, (t,l,h) => (h + .22*l + .18*sin(35200*t))*exp(-15*t)],
  cym: [1.1, (t,l,h) => (h + .43*l + .26*sin(22400*t)*sin(11293*t))*exp(-4.4*t)],
  tom: [.29, (t,l) => sin(815*t + 3.2*(1-exp(-70*t)))*exp(-18*t) + l*.6*exp(-85*t)],
}

function percussion(ctx, name) {
  const [len, wave] = hits[name]
  const b = ctx.createBuffer(1, Math.round(RATE*len), RATE), data = b.getChannelData(0)
  let lo=0
  for (let i=0;i<data.length;i++) {
    const n=rand()
    lo += .26*(n-lo)
    data[i]=wave(i/RATE, lo, n-lo)
  }
  return normalize(b)
}

function normalize(b) {
  const data=b.getChannelData(0)
  let high=.01
  for (let i=0;i<data.length;i++) high=Math.max(high, Math.abs(data[i]))
  for (let i=0;i<data.length;i++) data[i] *= .95*clamp((data.length-i)/120)/high
  return b
}

// Loops include an overlap to keep the seam out of the noise. Intentionally
// irregular pulses give each wheel its own buzz, with scattered gravel strikes.
function texture(ctx, kind) {
  const n=2*RATE, fade=1600
  const b=ctx.createBuffer(1,n,RATE), data=b.getChannelData(0)
  let bass=0, mid=0, avg=0, grit=0, wobble=0
  for (let i=0;i<n+fade;i++) {
    const t=i/RATE, white=rand()
    mid += .39*(white-mid)
    bass += .086*(white-bass)
    avg += .015*(white-avg)
    wobble += .00085*(white-wobble)
    grit = Math.random() < .0033 ? Math.random() : grit*.973
    let x
    if (kind === 'wheels') {
      const tread=.70 + .10*sin(245*t) + .11*sin(261*t) + .19*grit
      x=tread*(1.54*(bass-avg) + .24*mid + .08*sin(932*t + 22*wobble)
        + .032*sin(2242*t) + (.08+.42*grit)*(white-mid))
    } else if (kind === 'steel') {
      x=(.52-.13*sin(147*t) + .23*grit)*(.5*mid + .37*white + .16*sin(4834*t + 40*wobble)
        + .12*sin(7510*t + 170*wobble) + .09*sin(14840*t + .9*sin(136*t)))
    } else {
      x=(bass*1.4 + .18*mid)*(.70 + 4*wobble)
    }
    if (i<n) data[i]=x
    else {
      const a=(i-n)/fade
      data[i-n] = data[i-n]*a + x*(1-a)
    }
  }
  return b
}

// Fractional delay string with a pick impulse and a lossy reflection at the bridge.
function pluck(out, freq, start, amount, damp) {
  const period=RATE/freq - .5, len=Math.floor(period), frac=period-len
  const samples=new Float32Array(len+2)
  let last=0, edge=0
  for (let k=0;k<samples.length;k++) {
    const angle=TAU*k/period
    samples[k]=.56*rand() + .38*sin(angle) + .18*sin(2*angle) + .095*sin(3*angle)
  }
  for (let i=Math.floor(start*RATE), k=0;i<out.length;i++) {
    const next=(k+1)%samples.length
    const v=samples[(next+1)%samples.length]*(1-frac) + samples[next]*frac
    samples[k]=.5*(v+last)*damp
    last=v
    edge += .023*(v-edge)
    out[i] += amount*(v-edge)
    k=next
  }
}

// Each instrumental sample is pitched from its root by the sequencer.
const instruments = {
  low:[36,.89], twang:[62,1.1], drive:[45,1.29],
  major:[51,1.28], minor:[51,1.28], seventh:[51,1.28],
  synth:[62,1.1], keys:[62,1.1],
}
function instrument(ctx, id) {
  const [base, len]=instruments[id], f=440*pitch(base-69)
  const b=ctx.createBuffer(1, Math.round(RATE*len), RATE), data=b.getChannelData(0)
  if (id==='low' || id==='keys' || id==='synth') {
    for (let i=0;i<data.length;i++) {
      const t=i/RATE, phase=TAU*f*t, u=phase+.03*sin(32*t)
      const y = id==='low' ? tanh(1.56*sin(phase) + .55*sin(2*phase) + .18*sin(3*phase) + .25*rand()*exp(-225*t))
        : id==='keys' ? sin(u + (2.2*exp(-13*t)+.09)*sin(2*u)) + .17*sin(3.001*u)
        : (sin(u)+sin(1.005*u)+.33*sin(2*u)+.25*sin(2.992*u))*(.88+.12*sin(26*t))
      data[i]=y*(1-exp(-625*t))*exp((id==='low'?-3.9:-3)*t)
    }
  } else {
    const grit=id==='drive', lead=id==='twang'
    const intervals = grit ? [0,7,12] : lead ? [0,12] :
      id==='major' ? [0,7,11,16] : id==='minor' ? [0,7,10,15] : [0,7,10,16]
    intervals.forEach((note,i) => pluck(data, f*pitch(note), i*.0034, lead && i ? .18 : 1, grit ? .9987 : .993))
    let cone=0
    for (let i=0;i<data.length;i++) {
      const t=i/RATE, input=tanh(data[i]*(grit?5:1.6))
      cone += (grit ? .31 : .63)*(input-cone)
      data[i]=cone*exp((grit?-1.83:-2.65)*t)*clamp(t*770)
    }
  }
  return normalize(b)
}

// Chord roots (MIDI), quality, then two bars of kick, hats, rhythm and bass.
// The lead phrases are (sixteenth, semitones from key, duration in sixteenths).
const songs = [
  { // Harbor Lights, A minor, surf
    bpm:152, swing:0, key:69, lead:'twang',
    chords:[45,45,50,52,45,43,41,40,50,41,45,43,50,41,40,40],
    types:'mmmdmMMdmMmMmMdd',
    kick:['X.....x.X..x....','X..x..x.X.....x.'], hats:['x.x.x.x.x.x.x.o.','x.x.o.x.x.x.o.x.'],
    rhythm:['..x...x...X...x.','..x...x...X..xx.'],
    bass:['R...5.o.R...5.o.','R...5.o.R.5.o.p.'],
    tune:[
      [[0,0,2],[2,0,2],[4,3,3],[7,4,1],[8,7,2],[10,4,3],[14,3,2]],
      [[0,0,5],[6,-3,2],[8,-5,4],[14,-3,2]],
      [[0,5,3],[3,5,1],[4,5,3],[8,3,2],[10,4,2],[12,5,4]],
      [[0,4,6],[8,-1,2],[10,2,2],[12,4,1],[13,4,1],[14,4,2]],
    ],
  },
  { // Brickworks, E, skate punk
    bpm:177, swing:0, key:64, lead:'twang',
    chords:[40,47,49,45,40,47,45,45,49,45,40,47,49,45,47,47],
    types:'MMmMMMMMmMMMmMMM',
    kick:['X..x..x.X.x.....','X.....x.X..x..x.'], hats:['o.x.x.x.o.x.x.x.','x.x.o.x.x.x.o.x.'],
    rhythm:['X.x.x.X...x.X.x.','X.x...X.x.X...x.'],
    bass:['R.r.r.5.R.r.o.5.','R.r.r.r.R.r.5.p.'],
    tune:[
      [[0,7,4],[4,4,4],[8,0,6],[14,2,2]],
      [[0,2,4],[4,-1,4],[8,2,4],[12,7,4]],
      [[0,9,4],[4,7,4],[8,4,8]],
      [[0,5,4],[4,4,2],[6,2,2],[8,0,5]],
    ],
  },
  { // Neon Mile, D minor, synth and half-time drums
    bpm:142, swing:.04, key:62, lead:'synth',
    chords:[50,50,46,48,50,50,46,45,43,45,46,48,43,45,46,45],
    types:'mmMdmmMdmmMdmmMd',
    kick:['X.....x....x....','X..x..x...x..x..'], hats:['x.x.x.xx..x.x.xx','x.x.xx..x..ox.xx'],
    rhythm:['X.........x.....','X.....x......x..'],
    bass:['R.....o....5....','R..5..R...o..p..'],
    tune:[
      [[0,12,5],[6,7,3],[10,5,2],[13,3,3]],
      [[0,0,7],[10,7,3],[13,10,3]],
      [[0,12,6],[8,15,2],[10,12,4]],
      [[2,10,4],[8,7,3],[11,5,3]],
    ],
  },
  { // High Country, E minor, swung breakbeat
    bpm:96, swing:.17, key:64, lead:'keys',
    chords:[40,43,50,45,40,43,50,47,45,47,40,43,45,47,40,47],
    types:'mMMmmMMdmmmMmmmd',
    kick:['X....x.x..X.....','X..x...x..x....x'], hats:['x.x.x..ox.x.x.x.','x..xx.x.x.o.x..x'],
    rhythm:['X......x..X.....','...x..X.......x.'],
    bass:['R......5..o.....','R..5...R..o....p'],
    tune:[
      [[0,7,4],[7,3,3],[10,2,2],[12,0,3]],
      [[2,3,4],[10,7,4]],
      [[0,10,5],[7,7,3],[12,2,3]],
      [[0,5,3],[3,3,4],[10,0,5]],
    ],
  },
  { // Sunset Strip, F sharp minor, funk
    bpm:117, swing:.07, key:66, lead:'keys',
    chords:[42,47,40,49,42,47,40,40,45,44,42,47,45,44,49,49],
    types:'mdMmmdMMMmmdMmdd',
    kick:['X...x..xX...x...','X...x...X..xx...'], hats:['x.o.x.o.x.o.x.o.','x.o.x.oxx.o.x.o.'],
    rhythm:['..X..x.x..X..x..','..X.x..x..X...xx'],
    bass:['R..o...5R..o..5.','R.5..o..R.5..o.p'],
    tune:[
      [[2,3,2],[5,7,2],[7,9,3],[12,12,3]],
      [[0,9,4],[7,4,3],[11,5,3]],
      [[2,7,3],[6,3,2],[8,2,2],[11,0,4]],
      [[0,-2,3],[3,0,2],[7,3,3],[12,7,3]],
    ],
  },
]

function sequence(deck, step, at, unit) {
  const map=deck.map, song=songs[map], beat=step%16, bar=Math.floor(step/16)%32
  const pair=bar%2, index=bar%16, root=song.chords[index], type=song.types[index]
  const breakbeat=bar>=16 && bar<20, fill=bar%8===7 && beat>=12, half=map===2
  const t=at + unit*(beat%2 ? song.swing : 0)
  const vel=1 + rand()*.046
  const hit=(key,gain,tune=1,lag=0) => deck._voice(key,gain*vel,tune,t+lag,deck.band)
  const note=(key,midi,gain,len,pan=0,lag=0) =>
    deck._voice(key,gain*vel,pitch(midi-instruments[key][0]),t+lag,deck.strings[pan],unit*len)
  if (song.kick[pair][beat]!=='.' && !fill) hit('kick',.75,half ? .87 : 1)
  const snare = half ? beat===8 : (beat===4 || beat===12)
  if (snare) {
    hit('snare',map===4 ? .53 : .63,map===1?1.15:.96,.004)
    if (map>=2) hit('clap',.49,1.04,.012)
  } else if ((map===3 || bar%4===3) && beat===11) hit('snare',.17,.88)
  if (fill) {
    if (beat>12) hit(map<2?'tom':'snare',.41,1.18-(beat-13)*.155)
  } else {
    const hat=song.hats[pair][beat]
    if (hat!=='.' && (!breakbeat || beat%4===2)) hit(hat==='o'?'open':'hat',beat%4===0 ? .135 : .105,1+rand()*.065)
  }
  if (!beat && bar%8===0) hit('cym',.20,.96)
  const bass=song.bass[pair][beat]
  if (bass!=='.' && !fill) {
    const base=root>45 ? root-12 : root
    const midi=bass==='5' ? base+7 : bass==='o' ? base+12 :
      bass==='p' ? song.chords[(index+1)%16]-1 : base
    note('low',midi,.42,bass==='R' ? [3.5,1.9,5.5,4,2.6][map] : 1.55)
  }
  const chord=song.rhythm[pair][beat]
  if (chord!=='.' && (!breakbeat || beat<4) && !fill) {
    const voice=map===1 ? 'drive' : type==='m' ? 'minor' : type==='d' ? 'seventh' : 'major'
    const noteNum=root + (voice==='drive' || root>=47 ? 0 : 12)
    const len=chord==='X' ? [1.54,2.85,7.75,3,1.1][map] : [.85,1.15,3.5,1.5,.67][map]
    note(voice,noteNum,(map===1 ? .345 : .295)*(chord==='X'?1:.74),len,1)
    if (map===1) note('drive',noteNum+.12,.192,len,2,.016)
  }
  if (bar%16<4) {
    for (const [start,semitones,length] of song.tune[bar%4]) {
      if (beat!==start || (breakbeat && length<3)) continue
      const key=song.key+semitones-(breakbeat ? 12 : 0)
      note(song.lead,key,[.302,.36,.229,.208,.212][map],length,2)
      if (map!==1) note(song.lead,key,.054,length,1,unit*3)
    }
  }
}

export class AudioDeck {
  constructor() {
    this.music=false
    this.sfx=true
    this.map=0
    this.playing=false
    this.samples=new Map()
    this.motion=[]
    this.distance=0
    this.nextSeam=2.4
    this.railTime=0
    this.charge=0
    this.step=0
  }
  // Call synchronously from a gesture. iOS may interrupt an already-created context.
  unlock() {
    try {
      if (this.unavailable || this.ctx?.state==='running') return
      if (!this.ctx) this._init()
      if (this.ctx.state!=='running') this.ctx.resume()?.catch(()=>{})
      this._sync()
    } catch {
      // A browser may block audio entirely (e.g. embedded private browsing).
      this.unavailable=true
      clearInterval(this.timer)
      this.ctx?.close()?.catch(()=>{})
      this.ctx=null
    }
  }
  _init() {
    const Audio=globalThis.AudioContext || globalThis.webkitAudioContext
    const ctx=this.ctx=new Audio({latencyHint:'interactive'})
    const master=ctx.createDynamicsCompressor()
    master.threshold.value=-8
    master.knee.value=5
    master.ratio.value=5
    master.attack.value=.002
    master.release.value=.14
    master.connect(ctx.destination)
    this.master=master
    this.fx=this._bus(master,0)
    this.moving=this._bus(this.fx,0)
    this.hidden=!!globalThis.document?.hidden
    globalThis.document?.addEventListener('visibilitychange',()=>{
      this.hidden=document.hidden
      this._sync()
      if (!this.ctx) return
      if (this.hidden) this.ctx.suspend()?.catch(()=>{})
      else this.ctx.resume()?.catch(()=>{})
    })
    ctx.onstatechange=()=>this._sync()
  }
  _bus(output, gain) {
    const bus=this.ctx.createGain()
    bus.gain.value=gain
    bus.connect(output)
    return bus
  }
  set(options={}) {
    const map=Number(options.map)
    if (Number.isInteger(map) && songs[map] && map!==this.map) {
      this.map=map
      this.step=0
      this._stopMusic()
    }
    for (const k of ['music','sfx','playing']) if (options[k]!==undefined) this[k]=!!options[k]
    this._sync()
  }
  _sync() {
    const ctx=this.ctx
    if (!ctx) return
    const enabled=!this.hidden && ctx.state!=='closed'
    this.fx.gain.setTargetAtTime(enabled && this.sfx ? .86 : 0,ctx.currentTime,.008)
    if (!this.playing || !this.sfx || !enabled) {
      this._stopMotion()
      this.distance=this.railTime=this.charge=0
    }
    if (this.music && enabled && ctx.state==='running') {
      if (!this.band) this._startMusic()
      this.band.gain.setTargetAtTime(this.playing ? .405 : .23,ctx.currentTime,.125)
    } else this._stopMusic()
  }
  _startMusic() {
    const ctx=this.ctx
    this.band=this._bus(this.master,0)
    // Dry drums, centered bass, and a little stereo width for the strings.
    this.strings=[this.band,...[-.31,.31].map(pan=>{
      if (!ctx.createStereoPanner) return this.band
      const node=ctx.createStereoPanner()
      node.pan.value=pan
      node.connect(this.band)
      return node
    })]
    const unit=15/songs[this.map].bpm
    let next=ctx.currentTime+.063
    const tick=()=>{
      const t=ctx.currentTime
      if (next<t) next=t+.025 // never replay a queue of missed notes after a stall
      while (next<t+.235) {
        sequence(this,this.step,next,unit)
        this.step=(this.step+1)%512
        next+=unit
      }
    }
    tick()
    this.timer=setInterval(tick,80)
  }
  _stopMusic() {
    if (!this.band) return
    clearInterval(this.timer)
    const band=this.band
    band.gain.setTargetAtTime(0,this.ctx.currentTime,.032)
    setTimeout(()=>band.disconnect(),240)
    this.band=this.strings=null
  }
  _voice(id, gain, rate, time, output, gate=0) {
    const ctx=this.ctx
    let b=this.samples.get(id)
    if (!b) {
      b=hits[id] ? percussion(ctx,id) : instrument(ctx,id)
      this.samples.set(id,b)
    }
    const source=ctx.createBufferSource(), amp=this._bus(output,gain)
    source.buffer=b
    source.playbackRate.value=rate
    source.connect(amp)
    source.start(time)
    if (gate && gate<b.duration/rate) {
      const end=time+gate
      amp.gain.setValueAtTime(gain,end-.024)
      amp.gain.linearRampToValueAtTime(0,end)
      source.stop(end)
    }
  }
  play(name) {
    const ctx=this.ctx
    if (!ctx || !this.sfx || this.hidden || ctx.state==='closed') return
    const t=ctx.currentTime, variation=1+rand()*.066
    const hit=(id,gain,rate=1,delay=0)=>this._voice(id,gain,rate*variation,t+delay,this.fx)
    const riff=(steps,vol=.225,space=.061)=>steps.forEach((k,i)=>
      this._voice('chime',vol,pitch(k),t+i*space,this.fx))
    switch (name) {
      case 'click':
        hit('tick',.218,1.09)
        hit('tap',.106,1.18)
        break
      case 'go':
        hit('snap',.41)
        riff([-5,2,7],.192)
        break
      case 'pop':
        hit('snap',.735)
        hit('thud',.296,1.24)
        hit('truck',.175,1.2,.019)
        hit('scuff',.294,.9,.034)
        break
      case 'flip':
        hit('tap',.362,1.16)
        hit('swish',.419,1.08,.016)
        hit('truck',.113,1.33,.099)
        break
      case 'grab':
        hit('tap',.298,.79)
        hit('scuff',.27,1.4)
        break
      case 'land':
        hit('thud',.649,.93)
        hit('snap',.511,.87)
        hit('tap',.453,1.27,.022)
        hit('truck',.13,1.27,.031)
        hit('scuff',.227,1.4,.047)
        break
      case 'perfect':
        hit('tick',.112)
        riff([7,14],.144,.046)
        break
      case 'grind':
        hit('truck',.584,.81)
        hit('tap',.42,.86)
        hit('skid',.374,1.31,.008)
        break
      case 'manual':
        hit('tap',.342,.84)
        hit('scuff',.216,1.27,.022)
        break
      case 'bail':
        hit('snap',.639,.82)
        hit('skid',.561,.76,.029)
        hit('thud',.869,.76,.072)
        hit('truck',.294,.97,.117)
        hit('thud',.384,1.18,.195)
        hit('tap',.557,.91,.295)
        hit('truck',.209,1.23,.319)
        hit('snap',.29,1.1,.471)
        hit('tap',.19,1.14,.573)
        break
      case 'collect': riff([5,12],.24,.063); break
      case 'goal': riff([0,4,7,12,16],.239,.087); break
      case 'secret':
        hit('bell',.228,.51)
        riff([-5,0,3,7,12,15,19],.23,.091)
        break
      case 'combo': riff([0,7,12],.178,.052); break
      case 'gap': riff([2,9,14],.196,.082); break
      case 'bell':
        hit('bell',.274,1)
        hit('bell',.207,1,.173)
        break
      case 'finish':
        hit('cym',.178)
        riff([-5,0,4,7,4,7,12],.256,.104)
        break
      case 'bonk':
        hit('truck',.498,.51)
        hit('thud',.336,1.38,.031)
        hit('tap',.213,.82,.049)
        break
    }
  }
  _startMotion() {
    const ctx=this.ctx
    this.moving.gain.setTargetAtTime(1,ctx.currentTime,.042)
    this.motion=['wheels','steel','wind'].map(id=>{
      if (!this.samples.has(id)) this.samples.set(id,texture(ctx,id))
      const source=ctx.createBufferSource(), amp=this._bus(this.moving,0)
      source.buffer=this.samples.get(id)
      source.loop=true
      source.connect(amp)
      source.start()
      return {source,amp}
    })
  }
  _stopMotion() {
    if (!this.motion.length) return
    const t=this.ctx.currentTime
    this.moving.gain.setTargetAtTime(0,t,.008)
    for (const {source} of this.motion) source.stop(t+.045)
    this.motion=[]
  }
  update(p,dt) {
    const ctx=this.ctx
    if (!ctx || this.hidden || !this.playing || !this.sfx || ctx.state!=='running') return
    const speed=Math.abs(p.speed||0), moving=!p.bail && speed>.09
    const ground=moving && p.ground && !p.grind, rail=moving && p.grind
    const t=ctx.currentTime, v=clamp(speed/11)
    dt=clamp(dt||0,0,.1)
    if (!this.motion.length) {
      if (!moving) return
      this._startMotion()
    }
    // Update loop parameters at ~30 Hz, independently of display refresh.
    if (this.nextRamp===undefined || t>=this.nextRamp) {
      const mix=(i,volume,rate)=>{
        const {source,amp}=this.motion[i]
        amp.gain.setTargetAtTime(volume,t,.022)
        source.playbackRate.setTargetAtTime(rate,t,.048)
      }
      mix(0,ground ? (.035+.235*Math.sqrt(v))*(p.manual ? .66 : 1) : 0,.48+1.06*v)
      mix(1,rail ? .18+.26*v : 0,.73+.48*v)
      mix(2,moving ? v*v*(ground || rail ? .105:.227) : 0,.66+.49*v)
      this.nextRamp=t+.031
    }
    if (ground) {
      this.distance+=speed*dt
      if (this.distance>=this.nextSeam) {
        this.distance-=this.nextSeam
        this.nextSeam=2.55+rand()*.43
        const gain=(.045+.138*v)*(1+rand()*.24)
        this._voice('tap',gain,.77+.17*rand(),t,this.moving)
        if (!p.manual) this._voice('tap',gain*.73,.96+.12*rand(),t+.39/Math.max(speed,3),this.moving)
      }
      if (p.charge>.25 && this.charge<=.25) this._voice('scuff',.114,.72,t,this.moving)
    }
    this.charge=p.charge||0
    if (rail) {
      this.railTime+=dt
      if (this.railTime>.215) {
        this.railTime=rand()*.085
        this._voice('truck',.094+rand()*.038,.62+rand()*.21,t,this.moving)
      }
    } else this.railTime=0
  }
}
