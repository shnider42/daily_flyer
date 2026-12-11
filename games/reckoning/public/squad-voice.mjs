/** CHALK's restrained speech scheduling, adapted to nearby shouted orders.
 * Human CC0 performances, played at natural speed; no fabricated archival audio
 * and no portable-radio effect on a 1918 infantryman's voice.
 */
import { VOICE_LINES } from './squad-voice-lines.mjs';
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
export const SQUAD_VOICE_ASSET = new URL('./audio/squad-voice-bank.wav', import.meta.url).href;
export const SQUAD_VOICE_LIMIT = 2; // One field performance and one isolated settings preview.
const categories = Object.freeze({ move: 'move', follow: 'move', regroup: 'move', hold: 'hold', assist: 'help', help: 'help', warning: 'warning', reload: 'reload', cover: 'cover' });
const policies = Object.freeze({
  move: { group: 'orders', cooldown: 30, priority: 1 }, hold: { group: 'orders', cooldown: 30, priority: 1 },
  cover: { group: 'orders', cooldown: 30, priority: 1 }, help: { group: 'help', cooldown: 20, priority: 3 },
  warning: { group: 'warning', cooldown: 12, priority: 3 }, reload: { group: 'reload', cooldown: 25, priority: 1 },
});
export function createVoiceDirector() { return { groups: new Map(), lines: new Map(), turns: new Map(), lastSpokeAt: -Infinity, lastLineId: null }; }
export function chooseSquadLine(director, command, now) {
  const category = categories[command], policy = policies[category];
  if (!policy || !Number.isFinite(now) || now - director.lastSpokeAt < (policy.priority === 3 ? 1.8 : 5)) return null;
  if (now - (director.groups.get(policy.group) ?? -Infinity) < policy.cooldown) return null;
  const candidates = VOICE_LINES.filter(line => line.categories.includes(category) && now - (director.lines.get(line.id) ?? -Infinity) >= (policy.priority === 3 ? 22 : 90));
  const varied = candidates.filter(line => line.id !== director.lastLineId), pool = varied.length ? varied : candidates;
  if (!pool.length) return null;
  const turn = director.turns.get(category) || 0, line = pool[turn % pool.length];
  director.turns.set(category, turn + 1); director.groups.set(policy.group, now); director.lines.set(line.id, now);
  director.lastSpokeAt = now; director.lastLineId = line.id;
  return { line, ...policy };
}

export class SquadVoice {
  constructor(context, output, { fetcher = globalThis.fetch, voiceAsset = SQUAD_VOICE_ASSET } = {}) {
    this.context = context; this.output = output;
    this.fetcher = typeof fetcher==='function'&&fetcher===globalThis.fetch?fetcher.bind(globalThis):fetcher;
    this.asset = voiceAsset;
    this.buffer = null; this.loading = null; this.request = null; this.destroyed = false;
    this.active = new Set(); this.director = createVoiceDirector();
  }
  load() {
    if (this.destroyed) return Promise.resolve(false);
    if (this.loading) return this.loading;
    if (typeof this.fetcher !== 'function') return Promise.resolve(false);
    const controller = new AbortController(); this.request = controller;
    const timeout = setTimeout(() => controller.abort(), 8000); timeout.unref?.();
    this.loading = (async () => {
      try {
        const response = await this.fetcher(this.asset, { signal: controller.signal, cache: 'force-cache' });
        if (!response.ok || this.destroyed) return false;
        const encoded = await response.arrayBuffer(); if (this.destroyed) return false;
        const decoded = await this.context.decodeAudioData(encoded);
        const end = Math.max(...VOICE_LINES.map(line => line.offset + line.duration));
        if (this.destroyed || decoded.duration < end - .002) return false;
        this.buffer = decoded; return true;
      } catch { return false; }
      finally { clearTimeout(timeout); if (this.request === controller) this.request = null; }
    })();
    const pending=this.loading;
    pending.then(loaded=>{if(!loaded&&this.loading===pending)this.loading=null;});
    return pending;
  }
  play(command, volume = 1, detail = {}, { output = this.output, preview = false } = {}) {
    if (!this.buffer || this.destroyed || !output || volume <= 0) return false;
    const now = this.context.currentTime;
    const distance = Math.max(0, finite(detail.distanceMeters, finite(detail.distance, 0)));
    if (!preview && distance > 85) return false;
    const policy = policies[categories[command]];
    if (!policy) return false;
    const playing = [...this.active].filter(entry => entry.preview === preview);
    if (!preview && playing.some(entry => entry.endsAt > now && entry.priority >= policy.priority)) return false;
    const selected = preview ? { line: VOICE_LINES.find(line => line.id === 'hold'), priority: 1 } : chooseSquadLine(this.director, command, now);
    if (!selected) return false;
    for (const entry of playing) this.stopEntry(entry);
    while (this.active.size >= SQUAD_VOICE_LIMIT) this.stopEntry(this.active.values().next().value);
    const { line, priority } = selected, ctx = this.context, source = ctx.createBufferSource();
    source.buffer = this.buffer;
    const high = ctx.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 100; high.Q.value = .5;
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.Q.value = .5;
    low.frequency.value = detail.occluded ? 1800 : clamp(8200 / (1 + distance / 40), 2200, 8200);
    const envelope = ctx.createGain(), gain = .43 * clamp(volume, 0, 1.2) / Math.pow(1 + distance / 18, .8) * (detail.occluded ? .45 : 1);
    envelope.gain.setValueAtTime(0, now); envelope.gain.linearRampToValueAtTime(gain, now + .008);
    envelope.gain.setValueAtTime(gain, now + Math.max(.01, line.duration - .02)); envelope.gain.linearRampToValueAtTime(0, now + line.duration);
    source.connect(high); high.connect(low); low.connect(envelope);
    const nodes = [high, low, envelope];
    if (ctx.createStereoPanner) { const panner = ctx.createStereoPanner(); panner.pan.value = clamp(finite(detail.pan), -.85, .85); envelope.connect(panner); panner.connect(output); nodes.push(panner); }
    else envelope.connect(output);
    const entry = { source, nodes, preview, priority, lineId: line.id, endsAt: now + line.duration };
    this.active.add(entry);
    source.onended = () => this.stopEntry(entry, false);
    source.start(now, line.offset, line.duration); source.stop(now + line.duration + .01);
    return true;
  }
  stopEntry(entry, stop = true) {
    if (!entry || !this.active.has(entry)) return;
    entry.source.onended = null;
    if (stop) try { entry.source.stop(); } catch { /* The clip may already have ended. */ }
    try { entry.source.disconnect(); } catch { /* Already disconnected. */ }
    for (const node of entry.nodes) try { node.disconnect(); } catch { /* Already disconnected. */ }
    this.active.delete(entry);
  }
  stopPreview() { for (const entry of [...this.active]) if (entry.preview) this.stopEntry(entry); }
  stopAll() { for (const entry of [...this.active]) this.stopEntry(entry); }
  resetDirector() { this.director = createVoiceDirector(); }
  destroy() { this.destroyed = true; this.stopAll(); this.request?.abort(); this.request = null; this.buffer = null; }
}
