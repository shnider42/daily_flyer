const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smooth = value => value * value * (3 - 2 * value);

/** Player equipment has its own hands-busy interval; ammunition stays in Firearm. */
export class RangeEquipment {
  constructor({hearingDuration = .85, binocularDuration = .55} = {}) {
    this.hearingDuration = hearingDuration;
    this.binocularDuration = binocularDuration;
    this._events = [];
    this.reset();
  }
  reset() {
    this.hearingProtection = false;
    this.hearingOperation = null;
    this.binoculars = false;
    this.binocularBlend = 0;
    this.binocularTransition = null;
    this.binocularZoom = 8;
    this._events.length = 0;
  }
  get snapshot() {
    const operation = this.hearingOperation;
    return {
      hearingProtection: this.hearingProtection,
      hearingOperation: operation ? {...operation, progress: clamp(operation.elapsed / operation.duration, 0, 1)} : null,
      binoculars: this.binoculars,
      binocularBlend: this.binocularBlend,
      binocularZoom: this.binocularZoom,
      opticsPhase: this.binocularTransition ? (this.binoculars ? 'raising' : 'lowering') : this.binoculars ? 'raised' : 'lowered',
      firearmBlocked: Boolean(operation || this.binoculars || this.binocularBlend > .001),
    };
  }
  toggleHearingProtection() {
    if (this.hearingOperation) return {ok: false, message: 'Your hands are still adjusting the hearing protection.'};
    if (this.binoculars || this.binocularBlend > .001) return {ok: false, message: 'Lower the binoculars before adjusting hearing protection.'};
    const worn = !this.hearingProtection;
    this.hearingOperation = {action: 'hearing', worn, elapsed: 0, duration: this.hearingDuration, contact: .65, committed: false,
      label: worn ? 'Putting on hearing protection' : 'Removing hearing protection'};
    this._events.push({type: 'hearing-start', worn, duration: this.hearingDuration});
    return {ok: true, message: this.hearingOperation.label};
  }
  setBinoculars(raised) {
    if (this.hearingOperation) return {ok: false, message: 'Finish adjusting hearing protection first.'};
    raised = Boolean(raised);
    if (raised === this.binoculars) return {ok: true, message: raised ? 'Binoculars already raised.' : 'Binoculars already lowered.'};
    this.binoculars = raised;
    const target = raised ? 1 : 0;
    this.binocularTransition = {from: this.binocularBlend, target, elapsed: 0, duration: Math.max(.05, this.binocularDuration * Math.abs(target - this.binocularBlend))};
    this._events.push({type: 'binoculars', raising: raised});
    return {ok: true, message: raised ? 'Raising binoculars' : 'Lowering binoculars'};
  }
  changeZoom(amount) {
    if (!Number.isFinite(amount)) return false;
    const next = clamp(this.binocularZoom + amount, 6, 24);
    if (next === this.binocularZoom) return false;
    this.binocularZoom = next;
    this._events.push({type: 'binocular-zoom', zoom: next});
    return true;
  }
  tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const operation = this.hearingOperation;
    if (operation) {
      operation.elapsed = Math.min(operation.duration, operation.elapsed + dt);
      if (!operation.committed && operation.elapsed + 1e-8 >= operation.duration * operation.contact) {
        operation.committed = true;
        this.hearingProtection = operation.worn;
        this._events.push({type: 'hearing-contact', worn: operation.worn});
      }
      if (operation.elapsed + 1e-8 >= operation.duration) {
        this.hearingOperation = null;
        this._events.push({type: 'hearing-end', worn: this.hearingProtection});
      }
    }
    const transition = this.binocularTransition;
    if (transition) {
      transition.elapsed = Math.min(transition.duration, transition.elapsed + dt);
      const progress = smooth(clamp(transition.elapsed / transition.duration, 0, 1));
      this.binocularBlend = transition.from + (transition.target - transition.from) * progress;
      if (transition.elapsed + 1e-8 >= transition.duration) {
        this.binocularBlend = transition.target;
        this.binocularTransition = null;
      }
    }
  }
  pause() {
    // Keep equipment that has reached the ears; cancel an unfinished reach.
    this.hearingOperation = null;
    this.binoculars = false;
    this.binocularBlend = 0;
    this.binocularTransition = null;
    this._events.length = 0;
  }
  drainEvents() { return this._events.splice(0); }
}

export function opticalFov(baseDegrees, magnification) {
  return 2 * Math.atan(Math.tan(clamp(baseDegrees, 30, 120) * Math.PI / 360) / Math.max(1, magnification)) * 180 / Math.PI;
}
