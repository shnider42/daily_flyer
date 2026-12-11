const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const volume = (value, fallback) => Number.isFinite(Number(value)) && value !== null && value !== ''
  ? clamp(Number(value), 0, 1) : fallback;

/** Original, synthesized ring sounds; no downloads, autoplay, or speech. */
export function createAudio(initial = {}) {
  let settings = {};
  let context = null;
  let master = null;
  let effects = null;
  let crowdGain = null;
  let crowdSource = null;
  let roomSend = null;
  let noise = null;
  let crowdActive = false;
  let destroyed = false;
  let lastBell = -100;
  const playing = new Set();
  const nodes = new Set();
  const own = node => { nodes.add(node); return node; };

  function setSettings(next = {}) {
    settings = {
      soundVolume: volume(next.soundVolume, .65),
      crowdVolume: volume(next.crowdVolume, .25),
      muted: next.muted === true,
    };
    if (!context) return;
    const now = context.currentTime;
    master.gain.setTargetAtTime(settings.muted ? 0 : .72, now, .025);
    effects.gain.setTargetAtTime(settings.soundVolume, now, .025);
    crowdGain.gain.cancelScheduledValues(now);
    crowdGain.gain.setTargetAtTime(crowdActive ? settings.crowdVolume * .14 : 0, now, .25);
  }

  function makeNoise(seconds, pink = false) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
    const samples = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < samples.length; i++) {
      const white = Math.random() * 2 - 1;
      low = low * .985 + white * .015;
      samples[i] = pink ? (low * 5 + white * .12) : white;
    }
    return buffer;
  }

  function buildGraph() {
    master = own(context.createGain());
    effects = own(context.createGain());
    const limiter = own(context.createDynamicsCompressor());
    limiter.threshold.value = -14;
    limiter.knee.value = 12;
    limiter.ratio.value = 6;
    limiter.attack.value = .003;
    limiter.release.value = .15;
    effects.connect(master);
    master.connect(limiter);
    limiter.connect(context.destination);
    noise = makeNoise(1.6);

    // A quiet, short room tail gives gloves and the bell a shared arena space.
    const room = own(context.createConvolver());
    const impulse = context.createBuffer(2, Math.ceil(context.sampleRate * .48), context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < data.length; i++) {
        const t = i / context.sampleRate;
        data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 13) * .2;
      }
    }
    room.buffer = impulse;
    roomSend = own(context.createGain());
    roomSend.gain.value = .16;
    roomSend.connect(room);
    room.connect(effects);

    const crowdFilter = own(context.createBiquadFilter());
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 680;
    crowdFilter.Q.value = .35;
    crowdGain = own(context.createGain());
    crowdGain.gain.value = 0;
    crowdSource = own(context.createBufferSource());
    crowdSource.buffer = makeNoise(5, true);
    crowdSource.loop = true;
    crowdSource.connect(crowdFilter);
    crowdFilter.connect(crowdGain);
    crowdGain.connect(master);
    crowdSource.start();
    setSettings(settings);
  }

  async function unlock() {
    if (destroyed) return false;
    try {
      if (!context) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Context) return false;
        context = new Context({ latencyHint: 'interactive' });
        buildGraph();
      }
      if (context.state === 'suspended') await context.resume();
      return context.state === 'running';
    } catch {
      // Browsers can refuse audio until another deliberate interaction.
      return false;
    }
  }

  function route(source, chain, duration, when = context.currentTime) {
    const children = [source, ...chain];
    for (let i = 0; i < children.length - 1; i++) children[i].connect(children[i + 1]);
    children.at(-1).connect(effects);
    children.at(-1).connect(roomSend);
    playing.add(source);
    source.onended = () => {
      playing.delete(source);
      for (const node of children) { try { node.disconnect(); } catch { /* Already disposed. */ } }
    };
    source.start(when);
    source.stop(when + duration + .015);
  }

  function tone({ frequency = 90, end = 45, length = .13, gain = .25, when = context.currentTime, type = 'sine' } = {}) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, when);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, end), when + length);
    envelope.gain.setValueAtTime(.0001, when);
    envelope.gain.exponentialRampToValueAtTime(Math.max(.0001, gain), when + .004);
    envelope.gain.exponentialRampToValueAtTime(.0001, when + length);
    route(oscillator, [envelope], length, when);
  }

  function texture({ frequency = 1100, length = .09, gain = .15, when = context.currentTime, filter = 'bandpass', q = .65 } = {}) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const band = context.createBiquadFilter();
    band.type = filter;
    band.frequency.value = frequency;
    band.Q.value = q;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, when);
    envelope.gain.exponentialRampToValueAtTime(Math.max(.0001, gain), when + .008);
    envelope.gain.exponentialRampToValueAtTime(.0001, when + length);
    route(source, [band, envelope], length, when);
  }

  function swell(strength = 1, seconds = 1.2) {
    if (!crowdActive || !context || !crowdGain) return;
    const now = context.currentTime;
    const baseline = settings.crowdVolume * .14;
    crowdGain.gain.cancelScheduledValues(now);
    crowdGain.gain.setTargetAtTime(baseline * (1 + strength * 2), now, .12);
    crowdGain.gain.setTargetAtTime(baseline, now + seconds, .6);
  }

  function bell() {
    const now = context.currentTime;
    if (now - lastBell < .35) return;
    lastBell = now;
    const partials = [[690, 1], [1127, .55], [1541, .36], [2097, .2], [2774, .14], [3569, .09]];
    partials.forEach(([frequency, level], index) => tone({
      frequency, end: frequency * .997, length: 1.7 - index * .14,
      gain: level * .14, when: now,
    }));
    texture({ frequency: 3400, length: .045, gain: .1, when: now });
  }

  function event(value = {}) {
    if (destroyed || !context || context.state !== 'running' || settings.muted) return;
    const type = typeof value === 'string' ? value : value.type;
    const punch = value.punchType || value.punch || value.attack?.type || value.attack || 'jab';
    const body = punch === 'body' || value.body === true;
    const heavy = punch === 'hook' || punch === 'cross' || value.counter;
    const variance = .9 + Math.random() * .2;
    if (type === 'punch' || type === 'whiff') {
      texture({ frequency: heavy ? 950 : 1400, length: heavy ? .13 : .09, gain: .05 * variance, q: .45 });
    } else if (type === 'hit' || type === 'counter') {
      if (value.blocked) return; // The engine emits the distinct block sound too.
      const power = clamp(Number(value.damage) / 12 || 1, .65, 1.6);
      tone({ frequency: body ? 84 : 125, end: body ? 36 : 53, length: body ? .18 : .13, gain: .34 * power * variance });
      texture({ frequency: body ? 480 : 1450, length: body ? .12 : .075, gain: .26 * power * variance, q: .5 });
      if (!body) texture({ frequency: 3200, length: .035, gain: .065 * power });
      if (value.counter || type === 'counter') swell(.65, .7);
    } else if (type === 'block') {
      tone({ frequency: 156, end: 93, length: .075, gain: .16 * variance });
      texture({ frequency: 700, length: .075, gain: .2 * variance, q: .55 });
    } else if (type === 'slip') {
      texture({ frequency: 2100, length: .1, gain: .055, q: .35 });
    } else if (type === 'knockdown') {
      const now = context.currentTime;
      tone({ frequency: 83, end: 28, length: .32, gain: .48 });
      texture({ frequency: 420, length: .24, gain: .32, q: .4 });
      texture({ frequency: 1300, length: .14, gain: .1, when: now + .08 });
      swell(2, 2.2);
    } else if (type === 'bell') {
      bell();
    } else if (type === 'finish') {
      bell();
      swell(2, 3);
    }
  }

  function setCrowd(active) {
    crowdActive = Boolean(active);
    if (!context) return;
    const now = context.currentTime;
    crowdGain.gain.cancelScheduledValues(now);
    crowdGain.gain.setTargetAtTime(crowdActive ? settings.crowdVolume * .14 : 0, now, .25);
  }

  setSettings(initial);
  return {
    unlock, event, setSettings, setCrowd,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const source of playing) { try { source.stop(); } catch { /* Source already ended. */ } }
      try { crowdSource?.stop(); } catch { /* Source already ended. */ }
      for (const node of nodes) { try { node.disconnect(); } catch { /* Already disposed. */ } }
      playing.clear();
      nodes.clear();
      context?.close?.().catch?.(() => {});
    },
    get ready() { return context?.state === 'running'; },
  };
}
