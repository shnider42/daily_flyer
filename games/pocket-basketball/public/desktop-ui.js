import { KEY_ACTIONS, KEY_PRESETS, normalizeBindings, assignBinding, bindingLabel,
  eventCode, isBindableCode, keyLabel } from './desktop-bindings.js?v=11';

const $ = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function normalizeDesktopSettings(settings) {
  if (!['auto', 'desktop', 'touch'].includes(settings.inputMode)) settings.inputMode = 'auto';
  if (!['desktop', 'classic', 'custom'].includes(settings.keyboardPreset)) settings.keyboardPreset = 'desktop';
  settings.keyBindings = normalizeBindings(settings.keyBindings, settings.keyboardPreset === 'classic' ? 'classic' : 'desktop');
  settings.mouseControls = settings.mouseControls !== false;
  settings.showDesktopHints = settings.showDesktopHints !== false;
  return settings;
}

/** Device presentation and keyboard customization; never owns game simulation. */
export class DesktopUI {
  constructor({settings, persist, showDialog, onChange = () => {}, onModeChange = () => {}}) {
    Object.assign(this, {settings, persist, showDialog, onChange, onModeChange});
    this.captureAction = null;
    this.finePointer = matchMedia('(hover: hover) and (pointer: fine)');
    this.lastDevice = this.finePointer.matches ? 'desktop' : 'touch';
    this.finePointer.addEventListener?.('change', event => {
      this.lastDevice = event.matches ? 'desktop' : 'touch'; this.applyMode();
    });
    document.addEventListener('pointerdown', event => {
      if (this.captureAction && !event.target.closest?.('[data-bind]')) this.cancelCapture();
      if (event.pointerType === 'touch' || event.pointerType === 'pen') this.useDevice('touch');
      else if (event.pointerType === 'mouse') this.useDevice('desktop');
    }, true);
    document.addEventListener('keydown', event => {
      if (this.captureAction) { this.capture(event); return; }
      if (!event.ctrlKey && !event.metaKey && !event.altKey && isBindableCode(eventCode(event))) this.useDevice('desktop');
    }, true);
    for (const id of ['showDesktopControls', 'pauseDesktopControls', 'helpDesktopControls', 'gameDesktopControls']) {
      $(id).addEventListener('click', () => this.open());
    }
    $('inputMode').addEventListener('change', () => {
      settings.inputMode = $('inputMode').value; this.changed('Control display updated.');
    });
    $('keyboardPreset').addEventListener('change', () => {
      const preset = $('keyboardPreset').value;
      if (!KEY_PRESETS[preset]) return;
      settings.keyboardPreset = preset;
      settings.keyBindings = normalizeBindings(KEY_PRESETS[preset], preset);
      this.cancelCapture(); this.renderBindings(); this.changed('Keyboard preset applied.');
    });
    for (const id of ['mouseControls', 'showDesktopHints']) $(id).addEventListener('change', () => {
      settings[id] = $(id).checked; this.changed('Preference updated.');
    });
    $('resetDesktopMapping').addEventListener('click', () => {
      settings.keyboardPreset = 'desktop'; settings.keyBindings = normalizeBindings();
      this.cancelCapture(); this.renderBindings(); this.changed('Desktop keys restored.');
    });
    $('desktopControlsDialog').addEventListener('close', () => this.cancelCapture());
    window.addEventListener('blur', () => this.cancelCapture());
    $('desktopControlsDialog').addEventListener('cancel', event => {
      if (this.captureAction) { event.preventDefault(); this.cancelCapture(); }
    });
    this.renderBindings(); this.sync();
  }

  get desktop() { return this.settings.inputMode === 'desktop' || (this.settings.inputMode === 'auto' && this.lastDevice === 'desktop'); }
  key(action) { return bindingLabel(this.settings.keyBindings, action); }
  primary(action) { return keyLabel(this.settings.keyBindings[action]?.[0]) || 'Unbound'; }
  useDevice(device) {
    if (this.lastDevice === device) return;
    this.lastDevice = device; this.applyMode();
  }
  applyMode() {
    const changed = document.body.classList.contains('desktop-input') !== this.desktop;
    document.body.classList.toggle('desktop-input', this.desktop);
    document.body.classList.toggle('hide-desktop-hints', !this.settings.showDesktopHints);
    if (changed) this.onModeChange();
  }
  sync() {
    this.applyMode();
    $('inputMode').value = this.settings.inputMode;
    $('keyboardPreset').value = this.settings.keyboardPreset;
    $('mouseControls').checked = this.settings.mouseControls;
    $('showDesktopHints').checked = this.settings.showDesktopHints;
    const movement = ['up','left','down','right'].map(action => this.primary(action)).join(' ');
    $('desktopMoveKeys').textContent = movement;
    $('desktopMoveHint').textContent = [['up','ArrowUp'],['down','ArrowDown'],['left','ArrowLeft'],['right','ArrowRight']]
      .every(([action,code]) => this.settings.keyBindings[action].includes(code)) ? 'or arrow keys' : 'screen directions';
    for (const action of ['shoot','pass','through','sprint','switch','contain'])
      $(`desktop${action[0].toUpperCase()+action.slice(1)}Key`).textContent = this.primary(action);
    $('desktopQuickStart').textContent = `${movement} to move · ${this.primary('shoot')} to shoot · ${this.primary('pass')} to pass · ${this.primary('pause')} to pause. Keys can be customized.`;
    $('court').setAttribute('aria-label', `Basketball court. Move: ${movement}. Shoot or steal: ${this.key('shoot')}. Pass or switch: ${this.key('pass')}. Lead pass or block: ${this.key('through')}. Pause: ${this.key('pause')} or Escape.`);
    const tabAction = KEY_ACTIONS.find(({id}) => this.settings.keyBindings[id]?.includes('Tab'));
    const tabHint = tabAction ? `Tab is assigned to ${tabAction.label.toLowerCase()} while the court has focus.` : 'Tab moves keyboard focus between buttons.';
    $('desktopHelp').innerHTML = `<h3>Keyboard &amp; mouse</h3><p><b>${escape(movement)}</b> moves your player. <b>${escape(this.key('shoot'))}</b> shoots on offense or steals on defense. <b>${escape(this.key('pass'))}</b> passes in the direction you move or switches defenders. <b>${escape(this.key('through'))}</b> leads a teammate or blocks on defense. Hold <b>${escape(this.key('sprint'))}</b> to sprint, or <b>${escape(this.key('contain'))}</b> to contain.</p><p>Click a teammate to pass to them; on defense, click a player on your team to control them. Hold the right mouse button and release in green to shoot; on defense, a right click steals. Middle click blocks on defense. The highlighted player is your click target. Mouse actions can be turned off.</p><p><b>${escape(this.key('camera'))}</b> changes the camera, <b>${escape(this.key('fullscreen'))}</b> toggles full screen, <b>${escape(this.key('help'))}</b> opens help, and <b>${escape(this.key('pause'))} / Esc</b> pauses. ${escape(tabHint)} Click the court to return to play. Change any game key in Keyboard &amp; mouse.</p>`;
  }
  open() {
    this.cancelCapture(); this.renderBindings(); this.sync();
    $('desktopControlStatus').textContent = 'Choose a key to change it. Press Escape to cancel a change. Your preferences save on this browser.';
    this.showDialog($('desktopControlsDialog'));
  }
  changed(message) {
    const saved = this.persist(); this.sync(); this.onChange();
    $('desktopControlStatus').textContent = `${message} ${saved ? 'Saved on this browser.' : 'Applied for this session; browser storage is unavailable.'}`;
  }
  renderBindings() {
    $('keyBindings').innerHTML = KEY_ACTIONS.map(({id,label}) => `<div class="key-binding"><span>${escape(label)}</span><button type="button" data-bind="${id}" aria-label="Change ${escape(label)} key"><kbd>${escape(this.key(id))}</kbd></button></div>`).join('');
    $('keyBindings').querySelectorAll('[data-bind]').forEach(button => button.addEventListener('click', () => {
      this.cancelCapture(); this.captureAction = button.dataset.bind;
      const activeButton = $('keyBindings').querySelector(`[data-bind="${this.captureAction}"]`);
      activeButton.classList.add('is-listening'); activeButton.textContent = 'Press a key…'; activeButton.focus();
      $('desktopControlStatus').textContent = `Press a new key for ${KEY_ACTIONS.find(a => a.id === this.captureAction).label}. Escape cancels. A key used elsewhere will move to this action.`;
    }));
  }
  cancelCapture() {
    if (!this.captureAction) return;
    this.captureAction = null; this.renderBindings();
  }
  capture(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      this.cancelCapture();
      $('desktopControlStatus').textContent = 'Key change cancelled. Browser shortcuts stay available.';
      return;
    }
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.repeat) return;
    const code = eventCode(event);
    if (code === 'Escape') { this.cancelCapture(); $('desktopControlStatus').textContent = 'Key change cancelled.'; return; }
    if (!isBindableCode(code)) {
      $('desktopControlStatus').textContent = 'Choose a letter, number, arrow, Space, Shift, or punctuation key. Browser shortcuts and Escape stay available.';
      return;
    }
    const action = this.captureAction;
    const displaced = KEY_ACTIONS.filter(a => a.id !== action && this.settings.keyBindings[a.id]?.includes(code)).map(a => a.label);
    this.settings.keyBindings = assignBinding(this.settings.keyBindings, action, code);
    this.settings.keyboardPreset = 'custom'; this.cancelCapture();
    this.changed(`${KEY_ACTIONS.find(a => a.id === action).label}: ${keyLabel(code)}.${displaced.length ? ` ${displaced.join(', ')} no longer uses ${keyLabel(code)}; check its remaining keys below.` : ''}`);
    $('keyBindings').querySelector(`[data-bind="${action}"]`)?.focus();
  }
}
