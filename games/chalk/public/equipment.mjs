import { roleProfile } from './squad-roles.mjs';

const count = value => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const playable = actor => record(actor) && actor.id != null && actor.alive !== false && !actor.downed && !actor.vehicleId;
const context = actor => playable(actor) ? `${typeof actor.id}:${actor.id}:${roleProfile(actor).id}` : null;

/** The actor's existing loadout and stock, never a second inventory. Availability
 * means the item can be selected, not permission to bypass reloads/cooldowns or
 * simulation rules. An empty primary remains selectable so it can be reloaded.
 */
export function equipmentFor(actor) {
  if (!record(actor) || actor.vehicleId) return [];
  const profile = roleProfile(actor), ammo = count(actor.ammo), reserve = count(actor.reserve);
  const primaryLabel = profile.weapon === 'rifle' ? 'Carbine' : profile.weaponLabel;
  const items = [{
    id: 'primary', label: primaryLabel, kind: 'weapon', action: 'fire',
    quantity: ammo, reserve, available: true,
    detail: `${ammo} loaded · ${reserve} spare`, useHint: 'Hold to fire · Reload when empty',
  }];
  const addSupply = (id, label, kind, action, inventory, noun, useHint) => {
    const quantity = count(actor[inventory]);
    items.push({ id, label, kind, action, inventory, quantity, available: quantity > 0,
      detail: quantity ? `${quantity} ${noun}` : 'Empty', useHint });
  };
  if (profile.grenades > 0) addSupply('launcher', '40 mm launcher', 'launcher', 'grenade', 'grenades', 'rounds', 'Press to launch one round');
  if (profile.rockets > 0) addSupply('rocket', 'Rocket launcher', 'launcher', 'rocket', 'rockets', 'rockets', 'Press to launch once · Keep the blast clear of your squad');
  addSupply('frag', 'Frag grenade', 'throwable', 'frag', 'frags', 'grenades', 'Press to throw one grenade');
  addSupply('flashbang', 'Flashbang', 'throwable', 'flashbang', 'flashbangs', 'grenades', 'Press to throw one flashbang');
  addSupply('smoke', 'Smoke grenade', 'throwable', 'smoke', 'smokes', 'grenades', 'Press to throw one smoke grenade');
  if (profile.observationMode === 'binoculars') items.push({
    id: 'binoculars', label: 'Binoculars', kind: 'optics', action: 'observe',
    observationMode: 'binoculars', quantity: null, available: true,
    detail: 'Directional view', useHint: 'Press to raise or lower',
  });
  if (profile.observationMode === 'scope') items.push({
    id: 'scope', label: 'Rifle scope', kind: 'optics', action: 'fire',
    observationMode: 'scope', quantity: null, available: true,
    detail: '2× / 4× / 6× optic', useHint: 'Hold to fire · Wheel changes magnification · Stop moving to settle',
  });
  if (profile.hasNightVision) items.push({
    id: 'nightvision', label: 'Night vision goggles', kind: 'optics', action: 'nightVision',
    quantity: null, available: true, detail: actor.nightVision ? 'Goggles on' : 'Night operations',
    useHint: 'Press to toggle · Goggles stay on when you return to your carbine',
  });
  addSupply('medkit', profile.id === 'medic' ? 'Aid kit' : 'Medical supplies', 'medical', 'interact', 'medkits', 'supplies', 'Hold to bandage or help nearby wounded');
  return items;
}

/** Retain an owned empty selection. Spending the last grenade must not silently
 * turn a still-held trigger into firearm input or another type of explosive.
 */
export function normalizeEquipment(actor, id) {
  return equipmentFor(actor).some(item => item.id === id) ? id : 'primary';
}

/** A hold/scroll/release gesture previews IDs only; it never spends stock or
 * activates an item. The caller must separately require a fresh use press.
 */
export class EquipmentSelection {
  constructor() { this.cancel(); }
  cancel() {
    this.active = false; this.actorContext = null;
    this.originalId = 'primary'; this.highlightedId = 'primary';
  }
  validFor(actor) { return this.active && context(actor) === this.actorContext; }
  begin(actor, currentId = 'primary') {
    const actorContext = context(actor);
    if (!actorContext) { this.cancel(); return false; }
    if (this.active) {
      if (actorContext !== this.actorContext) this.cancel();
      return false; // Key repeat must not reset the highlighted choice.
    }
    this.active = true; this.actorContext = actorContext;
    this.originalId = normalizeEquipment(actor, currentId);
    this.highlightedId = this.originalId;
    return true;
  }
  cycle(actor, signedSteps) {
    if (!this.validFor(actor)) { this.cancel(); return null; }
    if (!Number.isFinite(signedSteps)) return this.highlightedId;
    const steps = Math.trunc(signedSteps);
    if (!steps) return this.highlightedId;
    const items = equipmentFor(actor), available = items.filter(item => item.available);
    if (!available.length) return this.highlightedId;
    const direction = Math.sign(steps);
    let index = available.findIndex(item => item.id === this.highlightedId), remaining = Math.abs(steps);
    if (index < 0) {
      // An item can run out while the menu is open. Start from its existing
      // position and advance deliberately, skipping unavailable entries.
      const origin = Math.max(0, items.findIndex(item => item.id === this.highlightedId));
      for (let distance = 1; distance <= items.length; distance++) {
        const candidate = items[(origin + direction * distance + items.length) % items.length];
        if (candidate.available) { index = available.findIndex(item => item.id === candidate.id); break; }
      }
      remaining--;
    }
    index = (index + direction * (remaining % available.length) + available.length) % available.length;
    this.highlightedId = available[index].id;
    return this.highlightedId;
  }
  commit(actor) {
    if (!this.validFor(actor)) { this.cancel(); return null; }
    const highlighted = equipmentFor(actor).find(item => item.id === this.highlightedId);
    const id = highlighted?.available ? highlighted.id : normalizeEquipment(actor, this.originalId);
    this.cancel();
    return id;
  }
}

/** Positive wheel steps advance to the next item; negative steps go back.
 * The result is null for unhandled input and 0 for a consumed partial step.
 */
export class EquipmentWheelSteps {
  constructor() { this.reset(); }
  reset() { this.remainder = 0; this.lastTime = null; }
  apply(event) {
    const delta = event?.deltaY, mode = event?.deltaMode ?? 0;
    const unit = Number.isInteger(mode) && mode >= 0 && mode <= 2 ? [100, 3, 1][mode] : 0;
    if (!Number.isFinite(delta) || !delta || !unit || event.defaultPrevented ||
        event.ctrlKey || event.metaKey || event.altKey || Math.abs(event.deltaX || 0) > Math.abs(delta)) {
      this.reset(); return null;
    }
    const amount = Math.max(-6, Math.min(6, delta / unit));
    const now = Number.isFinite(event.timeStamp) ? event.timeStamp : null;
    if ((now !== null && this.lastTime !== null && (now - this.lastTime > 250 || now < this.lastTime)) ||
        (this.remainder && Math.sign(this.remainder) !== Math.sign(amount))) this.remainder = 0;
    this.lastTime = now;
    this.remainder += amount;
    const steps = Math.trunc(this.remainder + Math.sign(this.remainder) * 1e-9);
    this.remainder -= steps;
    if (Math.abs(this.remainder) < 1e-8) this.remainder = 0;
    return steps || 0;
  }
}
