// Original flight score and sound design. All timing uses the audio sample clock.
let ctx, master, fx, music, wind, scoreEcho, air, strings, glass
let soundOn = true, musicOn = true, hidden = false, resting = false, flying = false
let lastMix = -1, beatTime = -1, count = 0, strike = 0
const last = Object.create(null)
const bound = x => Math.min(1, Math.max(0, x))
const hz = key => 440 * 2 ** ((key - 69) / 12)

function gain(out, level) {
  const node = ctx.createGain()
  node.gain.value = level
  node.connect(out)
  return node
}
function pan(out, x) {
  if (!ctx.createStereoPanner) return out
  const node = ctx.createStereoPanner()
  node.pan.value = x
  node.connect(out)
  return node
}
function ease(param, value, duration = .045) {
  const t = ctx.currentTime
  param.cancelScheduledValues(t)
  param.setTargetAtTime(value, t, duration)
}
function filter(out, type, freq, q) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = freq
  node.Q.value = q
  node.connect(out)
  return node
}
function noise(out, start, duration = 0) {
  const s = ctx.createBufferSource()
  s.buffer = air
  s.loop = true
  s.connect(out)
  s.start(start, Math.random() * air.duration)
  if (duration) s.stop(start + duration)
  return s
}
function breathe(param, rate, amount) {
  const o = ctx.createOscillator()
  o.frequency.value = rate
  o.connect(gain(param, amount))
  o.start()
  return o
}
function layer(out, kind, center, q, x = 0) {
  const stereo = pan(out, x)
  const amp = gain(stereo, 0)
  const f = filter(amp, kind, center, q)
  noise(f, ctx.currentTime)
  return {amp:amp.gain, freq:f.frequency, pan:stereo.pan}
}
function makeWind() {
  const group = gain(fx, 0)
  // Independent noise offsets, band motion and panning keep the layers decorrelated.
  const bass = layer(group, 'lowpass', 140, .35)
  const left = layer(group, 'bandpass', 640, .46, -.82)
  const right = layer(group, 'bandpass', 680, .46, .82)
  const wash = layer(group, 'bandpass', 700, .6)
  const wire = layer(group, 'bandpass', 760, 9)
  const flaps = gain(group, .58)
  const cloth = layer(flaps, 'bandpass', 240, .8)
  const flutter = breathe(flaps.gain, 14, .38)
  breathe(flaps.gain, 9.3, .14)
  breathe(flutter.frequency, 2.7, 3.1)
  breathe(left.freq, .42, 57)
  breathe(right.freq, .63, 68)
  breathe(wire.freq, .21, 39)
  breathe(bass.freq, .7, 15)
  return {group:group.gain, bass, left, right, wash, wire, cloth, rate:flutter.frequency}
}
function build() {
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -13
  limiter.ratio.value = 6
  limiter.knee.value = 12
  limiter.attack.value = .003
  limiter.release.value = .18
  limiter.connect(ctx.destination)
  master = gain(limiter, .83)
  fx = gain(master, +soundOn)
  music = gain(master, 0)
  const delay = ctx.createDelay()
  delay.delayTime.value = .375
  scoreEcho = gain(delay, .24)
  delay.connect(filter(music, 'lowpass', 1950, .3))
  delay.connect(gain(delay, .25))
  const wave = parts => ctx.createPeriodicWave(new Float32Array(parts.length), new Float32Array(parts))
  strings = wave([0, 1, .51, .24, .11, .16, .07, .075, .055, .014, .01])
  glass = wave([0, 1, .09, .34, .02, .06, .04])
  air = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 4.13), ctx.sampleRate)
  const samples = air.getChannelData(0)
  for (let i=0; i<samples.length; i++) samples[i] = Math.random()*2 - 1
  wind = makeWind()
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden
    if (!ctx) return
    ease(master.gain, hidden ? 0 : .83, .018)
    if (hidden) { beatTime = -1; ease(wind.group, 0, .015) }
  })
}

export function unlock() {
  if (typeof window === 'undefined') return
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return
      ctx = new AC()
      build()
    }
    if (ctx.state !== 'running') ctx.resume()?.catch(() => {})
  } catch {
    ctx?.close?.()?.catch(() => {})
    ctx = null
  }
}
export function levels(soundBool, musicBool) {
  soundOn = !!soundBool
  musicOn = !!musicBool
  if (!ctx) return
  ease(fx.gain, soundOn ? 1 : 0, .012)
  if (!musicOn) ease(music.gain, 0, .04)
  lastMix = -1
}

function envelope(out, t, length, amplitude, attack, sustain = false) {
  const node = gain(out, 0)
  const v = node.gain
  v.setValueAtTime(0, t)
  v.linearRampToValueAtTime(amplitude, t + attack)
  if (sustain) v.linearRampToValueAtTime(.8 * amplitude, t + length * .73)
  v.exponentialRampToValueAtTime(.00005, t + length)
  v.linearRampToValueAtTime(0, t + length + .012)
  if (out === music) node.connect(scoreEcho)
  return node
}
function tone(t, f, end, length, amplitude, shape = 'sine', out = fx, attack = .008, sustain = false) {
  const s = ctx.createOscillator()
  if (typeof shape === 'string') s.type = shape
  else s.setPeriodicWave(shape)
  s.frequency.setValueAtTime(f, t)
  if (end !== f) s.frequency.exponentialRampToValueAtTime(end, t + length * .83)
  s.connect(envelope(out, t, length, amplitude, attack, sustain))
  s.start(t)
  s.stop(t + length + .016)
}
function gust(t, from, to, length, amplitude, out = fx, attack = .012, q = .5) {
  const f = filter(envelope(out, t, length, amplitude, attack), 'bandpass', from, q)
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + length)
  noise(f, t, length + .015)
}
function passBy(t) {
  const mover = pan(fx, -.92)
  if (mover.pan) {
    mover.pan.setValueAtTime(-.92, t)
    mover.pan.linearRampToValueAtTime(-.73, t + .74)
    mover.pan.linearRampToValueAtTime(.94, t + 1.21)
  }
  const swell = gain(mover, 0)
  swell.gain.setValueAtTime(0, t)
  swell.gain.linearRampToValueAtTime(.23, t + .56)
  swell.gain.linearRampToValueAtTime(1, t + .91)
  swell.gain.exponentialRampToValueAtTime(.001, t + 3.44)
  for (const f of [101, 269, 1732]) {
    const o = ctx.createOscillator()
    o.type = f < 200 ? 'triangle' : 'sine'
    o.frequency.setValueAtTime(f, t)
    o.frequency.linearRampToValueAtTime(f * 1.035, t + .74)
    o.frequency.exponentialRampToValueAtTime(f * .57, t + 1.22)
    o.frequency.linearRampToValueAtTime(f * .45, t + 3.2)
    o.connect(gain(swell, f < 200 ? .23 : f < 1000 ? .07 : .029))
    o.start(t); o.stop(t + 3.45)
  }
  gust(t, 3700, 310, 3.47, .77, swell, .9)
  gust(t + .35, 240, 82, 3, 1.26, swell, .56)
}

// Eight two-second bars. The upper line enters only on the second phrase.
const changes = [
  [38,57,62,65,76],[38,57,60,65,74],[34,53,60,62,69],[34,53,57,62,72],
  [31,53,58,62,70],[36,55,60,64,67],[41,57,60,65,69],[33,52,55,62,76]
]
function musicBeat(t, i, intensity) {
  const step = i % 8
  const bar = Math.floor(i / 8) % 8
  const notes = changes[bar]
  const root = hz(notes[0])
  const lead = Math.floor(i / 64) % 2
  if (!step) {
    for (let j=1; j<4; j++) {
      const f = hz(notes[j])
      tone(t, f*.997, f*1.003, 2.73, .048, strings, music, .42, true)
      tone(t, f*2.002, f*1.994, 2.46, .018, 'sine', music, .53, true)
    }
    if (lead || !flying) {
      const f = hz(notes[4])
      tone(t+.02, f, f, 1.88, .037, glass, music, .28, true)
    }
    if (!bar || bar===4) gust(t, 6300, 800, 2.35, .12, music, .035)
  }
  if (!flying) return
  if (!step || step===4 || (step===6 && (bar%2 || intensity>.76))) {
    tone(t, 141, 42, .29, .31, 'sine', music, .005)
    gust(t, 1800, 260, .091, .15, music)
  }
  if (step===4) {
    gust(t, 2000, 610, .29, .12, music)
    tone(t, 195, 122, .22, .091, 'triangle', music)
  }
  if (step%2 && intensity>.25) gust(t, 7000, 4800, .075, .068, music, .004, 1)
  if (step!==2 && step!==5) {
    const pitch = step===3 ? 2 : step===7 ? 1.5 : 1
    tone(t, root*pitch, root*pitch, .31, step%2 ? .105 : .169, strings, music, .024)
  }
  if (intensity>.51 && (step===2||step===5||step===7)) {
    const f = hz(notes[step===2 ? 1 : step===5 ? 2 : 3])
    tone(t, f, f, .38, .068, glass, music, .026)
  }
}

export function update({speed=0, clearance=300, bank=0, open=0, active=false, paused=false} = {}) {
  if (!ctx || hidden || ctx.state !== 'running') return
  const t = ctx.currentTime
  if (resting===paused && flying===active && t-lastMix < .03) return
  lastMix = t
  resting = paused
  if (active && !flying) { beatTime=-1; count=0 }
  flying = active
  const v = bound(speed / 86)
  const near = bound(1 - clearance / 78) ** 2 * v
  const turn = Math.min(1, Math.abs(bank))
  const w = wind
  ease(w.group, active && !paused && soundOn ? 1 : 0, .05)
  if (active && !paused && soundOn) {
    ease(w.bass.freq, 105 + 162*v)
    ease(w.bass.amp, .13 + .79*v + .44*near)
    ease(w.left.freq, 280 + 650*v)
    ease(w.right.freq, 320 + 617*v)
    ease(w.left.amp, (.033 + .226*v) * (1 + .24*bank))
    ease(w.right.amp, (.033 + .226*v) * (1 - .24*bank))
    ease(w.wash.freq, 740 + 2350*near)
    ease(w.wash.amp, near*.29)
    if (w.wash.pan) ease(w.wash.pan, Math.max(-1,Math.min(1,bank)))
    ease(w.wire.freq, 390 + 925*v)
    ease(w.wire.amp, .09*v*v + turn*.052)
    ease(w.cloth.amp, .12 + .28*turn + .23*open)
    ease(w.rate, 8 + v*13 - open*2)
  }
  ease(music.gain, !musicOn || paused ? 0 : active ? .47 : .36, .18)
  if (!musicOn || paused) { beatTime=-1; return }
  if (beatTime < t - .06) beatTime = t + .016
  while (beatTime < t + .165) {
    musicBeat(beatTime, count++, v + near*.41)
    beatTime += .25
  }
}

export function cue(name) {
  if (!ctx || !soundOn || hidden) return
  const t = ctx.currentTime + .004
  const gap = name==='terrain'||name==='stall' ? 1.12 : name==='flyby' ? 2.4 : .075
  if (t-last[name] < gap) return
  last[name] = t
  switch (name) {
    case 'tap':
      tone(t, 840, 620, .072, .115, glass, fx, .003)
      break
    case 'launch':
      strike = 0
      tone(t, 107, 35, 1.05, .37, 'triangle')
      gust(t, 1150, 100, .45, .59)
      gust(t+.12, 270, 1800, 1.87, .39, fx, .58)
      break
    case 'flyby': passBy(t); break
    case 'gate': {
      const f = hz([74,77,81,84,86][Math.min(4,strike++)])
      tone(t, f, f, .48, .13, glass)
      tone(t+.076, f*1.5, f*1.5, .44, .079)
      gust(t, 2560, 270, .42, .35, fx, .06)
      break
    }
    case 'miss':
      strike = 0
      tone(t, 383, 177, .38, .15, strings)
      break
    case 'radio':
      gust(t, 1850, 1300, .19, .25, fx, .005, 1.55)
      tone(t+.07, 985, 975, .102, .084, 'sine', fx, .005, true)
      break
    case 'terrain':
    case 'stall':
      for (let i=0; i<3; i++) {
        const f = name==='stall' ? 490 : i===1 ? 778 : 1046
        tone(t+i*.135, f, f, .099, .098, strings, fx, .006, true)
      }
      break
    case 'pull':
      gust(t, 2800, 1800, .31, .29)
      for (let i=0; i<6; i++) gust(t+.13+i*.052, 890, 530, .1, .39)
      tone(t+.44, 138, 44, .59, .37, 'triangle')
      gust(t+.42, 445, 92, 1.33, 1.19, fx, .07)
      break
    case 'impact':
      tone(t, 159, 32, .84, .54, strings, fx, .002)
      gust(t, 2000, 310, .39, .78)
      gust(t, 230, 68, 1.62, 1.31)
      for (let i=0; i<5; i++) gust(t+.065+i*.078, 2600-i*310, 205, .165, .43-i*.056)
      break
    case 'land':
      tone(t, 100, 48, .36, .25, 'triangle')
      gust(t, 600, 90, .61, .56)
      gust(t+.12, 885, 245, .39, .3)
      break
    case 'win':
      for (const [i,key] of [62,69,74,78,81].entries()) {
        const f=hz(key)
        tone(t+i*.123, f, f, 1.51, .122, glass, fx, .046)
      }
      break
  }
}
