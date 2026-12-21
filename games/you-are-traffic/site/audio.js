// All audio is synthesized here. The road, city and one-shot effects share a noise buffer.
export class Sound {
  unlock() {
    if (this.disabled || this.muted) return
    try {
      if (!this.ctx) this.init()
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      // A browser with audio disabled should still be able to play the game.
      this.disabled = true
      this.ctx?.close().catch(() => {})
      this.ctx = null
    }
  }

  init() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)()
    this.out = c.createGain()
    this.out.gain.value = .78
    this.out.connect(c.destination)
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

    // An uneven firing pulse carries the engine tone even on small speakers.
    const harmonics = [0, .65, 1, .22, .44, .11, .25, .06, .16, .05, .10, .04, .08]
    this.motor = c.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics))
    this.engine = this.voice('motor')
    this.tires = this.voice('bandpass')
    this.city = this.voice('lowpass')
    this.siren = this.voice('sine')
    this.chain = this.voice('bandpass')
    this.bed = [this.engine, this.tires, this.city, this.siren, this.chain]
    this.next = 0
  }

  voice(type, when = 0) {
    const c = this.ctx
    let src, pitch, last
    if (type === 'bandpass' || type === 'lowpass') {
      src = c.createBufferSource()
      src.buffer = this.noise
      src.loop = true
      last = c.createBiquadFilter()
      last.type = type
      last.Q.value = .8
      pitch = last.frequency
      src.connect(last)
    } else {
      src = last = c.createOscillator()
      if (type === 'motor') src.setPeriodicWave(this.motor)
      else src.type = type
      pitch = src.frequency
    }
    const level = c.createGain()
    level.gain.value = 0
    last.connect(level)
    level.connect(this.out)
    src.start(when)
    return {src, pitch, gain: level.gain}
  }

  setMuted(muted) {
    const unmuting = this.muted && !muted
    this.muted = muted
    if (unmuting) this.unlock()
    if (this.ctx) this.out.gain.setTargetAtTime(muted ? 0 : .78, this.ctx.currentTime, .012)
  }

  update(kind, speed, gas, braking, trafficCount, time) {
    if (!this.ctx || this.muted) return
    const now = this.ctx.currentTime
    if (now < this.next) return
    this.next = now + .024
    this.kind = kind
    const drive = (v, pitch, gain, glide = .045) => {
      v.pitch.setTargetAtTime(pitch, now, glide)
      v.gain.setTargetAtTime(gain, now, glide)
    }
    const bike = kind === 'bike'
    const diesel = ['cab', 'bus', 'ambulance'].includes(kind)
    const v = Math.min(1, Math.abs(speed) / 235)
    const crowd = Math.min(1, trafficCount / 12)
    const gear = v > .82 ? 3 : v > .57 ? 2 : v > .32 ? 1 : 0
    const rev = 33 + 157 * v - 25 * gear + (gas ? 11 : 0) + 1.2 * Math.sin(17 * time)
    drive(this.engine, rev * (diesel ? .76 : kind === 'hatch' ? 1.13 : 1),
      bike ? 0 : .066 + .05 * v + (gas ? .055 : 0), .075)
    drive(this.city, 295 + 80 * Math.sin(time * 1.7), .072 + crowd * .12, .16)
    drive(this.tires, 480 + v * 670 + (braking ? 440 : 0), v * (braking ? .23 : .115))
    const elapsed = Math.min(.08, Math.max(0, time - (this.previousTime ?? time)))
    this.previousTime = time
    this.chainPhase = (this.chainPhase || 0) + elapsed * v * 75
    drive(this.chain, 2800, bike && gas ? .07 * v * (1 + Math.sin(this.chainPhase)) : 0, .013)

    const call = kind === 'police' || kind === 'ambulance'
    const sweep = Math.sin(time * (kind === 'police' ? 8.3 : 3.7))
    drive(this.siren, 748 + sweep * 216, call ? .024 : 0)
  }

  stop() {
    if (!this.ctx) return
    for (const v of this.bed) v.gain.setTargetAtTime(0, this.ctx.currentTime, .025)
    this.next = 0
  }

  cue(event) {
    if (!this.ctx || this.muted) return
    const t = this.ctx.currentTime
    const hit = (type, from, to, volume, duration, delay = 0, attack = .007) => {
      const start = t + delay, end = start + duration
      const {src, pitch, gain} = this.voice(type, start)
      pitch.setValueAtTime(from, start)
      pitch.exponentialRampToValueAtTime(to, end)
      gain.setValueAtTime(0, start)
      gain.linearRampToValueAtTime(volume, start + attack)
      gain.exponentialRampToValueAtTime(.0001, end)
      src.stop(end + .01)
    }
    switch (event) {
      case 'click':
        hit('sine', 580, 265, .06, .07)
        break
      case 'start':
        hit('triangle', 345, 348, .105, .19)
        hit('triangle', 690, 692, .09, .32, .075)
        break
      case 'pass':
      case 'finish': {
        const notes = event === 'pass' ? [523, 784] : [392, 523, 659, 784, 1047]
        notes.forEach((f, i) => hit('triangle', f, f, .115, .55, .086 * i))
        break
      }
      case 'near':
        hit('bandpass', 1180, 215, .31, .53, 0, .125)
        break
      case 'crash':
        hit('sine', 158, 36, .32, .55)
        hit('lowpass', 2450, 105, .48, .73)
        hit('bandpass', 4150, 1290, .14, .36, .062)
        hit('triangle', 270, 82, .12, .23, .118)
        hit('bandpass', 1430, 490, .22, .43, .162)
        break
      case 'horn':
        if (t - this.lastHorn < .25) break
        this.lastHorn = t
        if (this.kind === 'bike') {
          hit('sine', 1460, 1460, .097, .84)
          hit('sine', 2190, 2190, .055, .61, .085)
        } else {
          const low = this.kind === 'cab' || this.kind === 'bus'
          for (const f of low ? [198, 247] : [392, 494])
            hit('motor', f, f * .985, .115, .35, 0, .045)
        }
    }
  }
}
