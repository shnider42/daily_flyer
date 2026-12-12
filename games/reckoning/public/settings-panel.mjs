/** Field preferences. The host owns persistence and applies the returned values.
 *
 * mountSettingsPanel(container, {
 *   getSettings: () => settings,
 *   onChange: (next, { key, changedKeys, source }) => { settings = next; applySettings(); },
 *   onClose: () => closeDialog(), onTestAudio: bus => previewAudio(bus), initialTab: 'display'
 * }) returns { refresh, selectTab, destroy, activeTab }.
 * Destroy it before the host removes/replaces the dialog. No game objects or
 * browser storage are owned here; each visible preference has an explicit key.
 */
import { DEFAULT_SETTINGS, normalizeSettings } from './state.mjs';
import { CONTROL_ACTIONS, bindingLabel, eventToken, rebindControl, createDefaultBindings } from './control-bindings.mjs';

const select = (key, label, note, options) => ({ key, label, note, type: 'select', options });
const range = (key, label, note, min, max, step = .01) => ({ key, label, note, type: 'range', min, max, step });
const toggle = (key, label, note) => ({ key, label, note, type: 'checkbox' });
const group = (title, fields) => ({ title, fields });
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Keep these fields aligned with state.normalizeSettings. The exported schema
// also lets the host audit that every preference is applied to a real system.
export const SETTINGS_TABS = Object.freeze([
  { id: 'display', number: '01', label: 'Display', title: 'The view from the field', description: 'Set the picture, visibility and camera movement.', groups: [
    group('Picture', [
      select('graphicsQuality', 'Effects detail', 'Atmosphere and debris detail. Combat rules stay the same.', [['performance', 'Performance'], ['balanced', 'Balanced'], ['high', 'High']]),
      select('renderScale', 'Render resolution', 'Automatic fits the pixel budget to your screen. Interface text remains sharp.', [['auto', 'Automatic'], [.75, '75%'], [1, '100%']]),
      select('frameLimit', 'Frame rate limit', 'Choose a limit that suits your display and battery.', [[60, '60 FPS'], [120, '120 FPS'], [0, 'Uncapped']]),
      toggle('showFPS', 'Performance display', 'Show frame rate and the actual render resolution during combat.'),
    ]),
    group('Camera & visibility', [
      range('cameraZoom', 'Desktop camera zoom', 'Farther out ← → Closer to your soldier.', .8, 1.4),
      range('mobileCameraZoom', 'Touch camera zoom', 'A separate view for phones and touchscreens.', .6, 1.25),
      range('cameraLookahead', 'Look toward aim', 'At zero the view stays on your soldier. Raise it to look farther toward your aim.', 0, 1),
      range('fogDensity', 'Unseen ground darkness', 'Adjust the shading outside your view. Enemies behind cover remain hidden.', .35, 1),
    ]),
    group('Motion & flashes', [
      toggle('reducedMotion', 'Reduce motion', 'Quiet camera shake and moving presentation effects.'),
      toggle('reducedFlashes', 'Reduce flashes', 'Soften hit and blast flashes while keeping their sound and battlefield effects.'),
    ]),
  ] },
  { id: 'controls', number: '02', label: 'Controls', title: 'Movement, aim & orders', description: 'Tune your hands-on controls. Squad commands become available when the mission gives you a squad.', groups: [
    group('Aim & handling', [
      select('crouchMode', 'Crouch behavior', 'Toggle stays crouched until you press again or deliberately sprint. Hold stays crouched while pressed. Applies to keys, mouse bindings and the touch button.', [['toggle', 'Toggle · press once'], ['hold', 'Hold · keep pressed']]),
      toggle('aimAssist', 'Touch aim assistance', 'Gently favor a visible nearby target when aiming with the thumbstick.'),
      range('aimSensitivity', 'Aim response', 'Lower values make changes of touch aim more gradual.', .2, 1.5),
      toggle('autoReload', 'Reload when empty', 'Begin reloading an empty weapon automatically. Reload is still available manually.'),
      range('touchFireThreshold', 'Touch trigger threshold', 'How far you push the aim stick to fire. Below this point you can aim without shooting.', .72, .96, .02),
    ]),
    group('Touch controls', [
      range('touchScale', 'Joystick size', 'Floating sticks begin wherever your thumb lands inside the control area.', .7, 1.35),
      range('touchOpacity', 'Control visibility', 'Keep controls legible without obscuring the ground beneath them.', .12, .9, .02),
      toggle('leftHanded', 'Swap joystick sides', 'Movement on the right; aiming and firing on the left.'),
      toggle('showTouch', 'Always show touch controls', 'Show the controls on touchscreen laptops and desktop displays too.'),
    ]),
  ] },
  { id: 'audio', number: '03', label: 'Audio', title: 'Listen to the battlefield', description: 'Balance close action, distant fighting and spoken orders.', groups: [
    group('Overall level', [
      range('volume', 'Master volume', 'The overall sound level, including the menu and story.', 0, 1),
      toggle('muted', 'Mute all sound', 'Objectives, orders and important warnings remain available as text.'),
    ]),
    group('Sound mix', [
      { ...range('weaponVolume', 'Weapons & actions', 'Gun reports, bolts and reloads.', 0, 1), bus: 'weapons' },
      { ...range('explosionVolume', 'Explosions & artillery', 'Nearby blasts, incoming shells and rolling bombardments.', 0, 1), bus: 'explosions' },
      { ...range('ambienceVolume', 'Field ambience', 'Weather, engines and the life around the battlefield.', 0, 1), bus: 'ambience' },
      { ...range('voiceVolume', 'Commands & voices', 'Spoken field cues and nearby calls. Commands still work at zero volume.', 0, 1), bus: 'voices' },
      { ...range('uiVolume', 'Interface & story cues', 'Menu feedback and the sounds that accompany story presentation.', 0, 1), bus: 'ui' },
    ]),
  ] },
  { id: 'hud', number: '04', label: 'Interface', title: 'Keep the field readable', description: 'Adjust the information around the action separately from touch controls.', groups: [
    group('Panels & reading', [
      range('textSize', 'Reading text size', 'The story, historical notes and menus.', .9, 1.25),
      range('hudScale', 'Desktop panel size', 'The battlefield information and command panels.', .85, 1.3),
      select('hudDetail', 'Desktop HUD detail', 'Compact keeps the essential field information and trims secondary text.', [['standard', 'Standard'], ['compact', 'Compact']]),
      range('mobileHudScale', 'Touch panel size', 'Scale information panels without shrinking the thumbsticks.', .75, 1.15),
      select('mobileHudDetail', 'Touch HUD detail', 'Compact leaves more of a small screen for the battlefield.', [['compact', 'Compact'], ['standard', 'Standard']]),
    ]),
    group('Aim marker', [
      select('crosshairStyle', 'Crosshair', 'Choose the mark that is easiest to find on the ground.', [['cross', 'Cross'], ['ring', 'Ring'], ['dot', 'Dot']]),
      range('crosshairScale', 'Crosshair size', 'Change the aiming mark without changing weapon accuracy.', .75, 1.5),
      select('aimColor', 'Aim color', 'Used by the aiming mark and optional aim line.', [['amber', 'Amber'], ['white', 'White'], ['teal', 'Teal']]),
      toggle('aimLine', 'Show aim line', 'Draw the direction of your shot up to solid cover.'),
    ]),
  ] },
  { id: 'play', number: '05', label: 'Play', title: 'Choose your pace', description: 'Keep the campaign’s decisions while choosing how much presentation sits between actions.', groups: [
    group('Campaign', [
      select('storyMode', 'Story presentation', 'Full presents each scene. Brief gives a short account and moves to the next action or choice. Your decisions and historical record remain available.', [['full', 'Full story'], ['brief', 'Brief · more gameplay']]),
      select('difficulty', 'Combat difficulty', 'Applies when a field action starts. Story gives more room for mistakes; Veteran demands more care.', [['story', 'Story'], ['standard', 'Standard'], ['veteran', 'Veteran']]),
    ]),
    group('Casualties', [
      select('casualtyDetail', 'Injury detail', 'Full includes blood and occasional severe blast injuries. Reduced retains complete clothed bodies and wounded soldiers.', [['full', 'Full'], ['reduced', 'Reduced']]),
    ]),
  ] },
].map(tab => Object.freeze({ ...tab, groups: Object.freeze(tab.groups.map(section => Object.freeze({ ...section, fields: Object.freeze(section.fields.map(Object.freeze)) }))) })));

export const SETTING_FIELDS = Object.freeze(SETTINGS_TABS.flatMap(tab => tab.groups.flatMap(section => section.fields.map(field => Object.freeze({ ...field, tab: tab.id })))));
export const SETTINGS_KEYS = Object.freeze([...SETTING_FIELDS.map(field => field.key), 'keyBindings']);
const tabFor = id => SETTINGS_TABS.find(tab => tab.id === id) || SETTINGS_TABS[0];
const fieldFor = key => SETTING_FIELDS.find(field => field.key === key);
const percent = value => `${Math.round(Number(value) * 100)}%`;

function fieldMarkup(field, settings, audioPreview) {
  const id = `preference-${field.key}`, noteId = `${id}-note`, value = settings[field.key];
  const label = `<label for="${id}">${esc(field.label)}</label><p id="${noteId}">${esc(field.note)}</p>`;
  let control;
  if (field.type === 'checkbox') control = `<input id="${id}" data-preference="${field.key}" type="checkbox" aria-describedby="${noteId}" ${value ? 'checked' : ''}>`;
  else if (field.type === 'select') control = `<select id="${id}" data-preference="${field.key}" aria-describedby="${noteId}">${field.options.map(([key, title]) => `<option value="${esc(key)}" ${String(value) === String(key) ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select>`;
  else control = `<div class="preference-slider"><input id="${id}" data-preference="${field.key}" type="range" min="${field.min}" max="${field.max}" step="${field.step}" value="${value}" aria-describedby="${noteId}"><output for="${id}" data-preference-output="${field.key}">${percent(value)}</output></div>`;
  if (field.bus && audioPreview) control += `<button type="button" class="preference-listen" data-settings-audio="${field.bus}" aria-label="Preview ${esc(field.label.toLowerCase())}">Listen <span class="preference-chevron" aria-hidden="true"></span></button>`;
  return `<div class="preference-field preference-${field.type}"><div class="preference-label">${label}</div><div class="preference-control">${control}</div></div>`;
}

function bindingsMarkup(settings) {
  const groups = [...new Set(CONTROL_ACTIONS.map(action => action.group))];
  return `<section class="preference-binding-section"><div class="preference-section-heading"><h4>Keyboard & mouse</h4><button type="button" class="preference-link" data-settings-action="reset-bindings">Reset controls</button></div><p class="preference-section-note">Select a slot, then press a key or mouse button. Backspace clears it; Escape cancels. Two slots let you keep an alternate control.</p><div class="preference-binding-head" aria-hidden="true"><span>Action</span><span>Primary</span><span>Alternate</span></div>${groups.map(groupName => `<fieldset class="preference-binding-group"><legend>${esc(groupName)}</legend>${CONTROL_ACTIONS.filter(action => action.group === groupName).map(action => `<div class="preference-binding-row"><span title="${esc(action.description)}">${esc(action.label)}</span>${[0, 1].map(slot => `<button type="button" data-bind-action="${action.id}" data-bind-slot="${slot}" aria-label="${esc(action.label)}: ${slot ? 'alternate' : 'primary'} binding, ${esc(bindingLabel(settings.keyBindings[action.id][slot]))}">${esc(bindingLabel(settings.keyBindings[action.id][slot]))}</button>`).join('')}</div>`).join('')}</fieldset>`).join('')}<div class="preference-binding-prompt" data-binding-prompt hidden><p role="status" aria-live="polite" data-binding-message></p><div><button type="button" class="preference-confirm" data-settings-action="replace-binding" hidden>Replace existing binding</button><button type="button" class="preference-link" data-settings-action="cancel-binding">Cancel</button></div></div><p class="preference-section-note">Escape always remains available for the mission menu. Browser shortcuts and Tab navigation stay reserved.</p></section>`;
}

export function renderSettingsPanel(rawSettings, { initialTab = 'display', audioPreview = false } = {}) {
  const settings = normalizeSettings(rawSettings), active = tabFor(initialTab).id;
  return `<section class="field-preferences" data-settings-panel-root><header class="preferences-heading"><div><p class="preferences-kicker">THE LONG RECKONING / FIELD PREFERENCES</p><h2 id="dialog-title">Settle into the field.</h2></div><p class="preferences-saved" role="status" data-settings-saved>Changes save as you go.</p></header><div class="preferences-layout"><nav class="preferences-tabs" role="tablist" aria-label="Settings categories">${SETTINGS_TABS.map(tab => `<button type="button" id="preference-tab-${tab.id}" data-preference-tab="${tab.id}" role="tab" aria-controls="preference-panel-${tab.id}" aria-selected="${active === tab.id}" tabindex="${active === tab.id ? 0 : -1}"><span class="preferences-tab-number" aria-hidden="true">${tab.number}</span><span>${tab.label}</span><span class="preferences-tab-arrow preference-chevron" aria-hidden="true"></span></button>`).join('')}</nav><div class="preferences-panels">${SETTINGS_TABS.map(tab => `<section id="preference-panel-${tab.id}" class="preference-panel" role="tabpanel" aria-labelledby="preference-tab-${tab.id}" data-preference-panel="${tab.id}" ${active === tab.id ? '' : 'hidden'}><header class="preference-panel-heading"><h3>${esc(tab.title)}</h3><p>${esc(tab.description)}</p></header>${tab.groups.map(section => `<section class="preference-group"><h4>${esc(section.title)}</h4>${section.fields.map(field => fieldMarkup(field, settings, audioPreview)).join('')}</section>`).join('')}${tab.id === 'controls' ? bindingsMarkup(settings) : ''}</section>`).join('')}</div></div><footer class="preferences-footer"><div class="preferences-reset"><button type="button" class="preference-link" data-settings-action="reset-tab">Reset this tab</button><button type="button" class="preference-link" data-settings-action="reset-all">Reset all settings</button></div><button type="button" class="button primary preferences-done" data-settings-action="done">Done <span class="preference-chevron" aria-hidden="true"></span></button></footer></section>`;
}

export function settingsResetPatch(rawSettings, tabId = null) {
  const current = normalizeSettings(rawSettings);
  if (tabId === null) return normalizeSettings(DEFAULT_SETTINGS);
  const tab = tabFor(tabId), next = { ...current };
  for (const field of tab.groups.flatMap(section => section.fields)) next[field.key] = DEFAULT_SETTINGS[field.key];
  if (tab.id === 'controls') next.keyBindings = createDefaultBindings();
  return normalizeSettings(next);
}

export function mountSettingsPanel(container, { getSettings, onChange, onClose, onTestAudio, initialTab = 'display' } = {}) {
  if (!container?.addEventListener || typeof getSettings !== 'function') throw new TypeError('A settings container and getSettings callback are required.');
  let active = tabFor(initialTab).id, pending = null, conflictToken = undefined, disposed = false;
  const document = container.ownerDocument || globalThis.document;
  const dialog = container.closest?.('dialog');
  dialog?.classList.add('field-settings-dialog');
  container.innerHTML = renderSettingsPanel(getSettings(), { initialTab: active, audioPreview: typeof onTestAudio === 'function' });
  const removers = [];
  function listen(target, type, handler, options) { target?.addEventListener(type, handler, options); removers.push(() => target?.removeEventListener(type, handler, options)); }
  const one = selector => container.querySelector(selector);
  const all = selector => [...container.querySelectorAll(selector)];

  function saved(message = 'Saved on this device.') { const status = one('[data-settings-saved]'); if (status) status.textContent = message; }
  function emit(next, source, key = null) {
    const previous = normalizeSettings(getSettings()), normalized = normalizeSettings(next);
    const changedKeys = SETTINGS_KEYS.filter(name => JSON.stringify(previous[name]) !== JSON.stringify(normalized[name]));
    onChange?.(normalized, { key, changedKeys, source });
    refresh(normalized); saved(source.startsWith('reset') ? 'Preferences reset. Campaign progress kept.' : 'Saved on this device.');
    return normalized;
  }
  function refresh(raw = getSettings()) {
    if (disposed) return;
    const settings = normalizeSettings(raw);
    for (const field of all('[data-preference]')) {
      const value = settings[field.dataset.preference];
      if (field.type === 'checkbox') field.checked = value;
      else field.value = String(value);
    }
    for (const output of all('[data-preference-output]')) output.textContent = percent(settings[output.dataset.preferenceOutput]);
    for (const button of all('[data-bind-action]')) {
      const action = CONTROL_ACTIONS.find(item => item.id === button.dataset.bindAction), slot = Number(button.dataset.bindSlot);
      const waiting = pending?.action === action.id && pending?.slot === slot;
      button.textContent = waiting ? 'Press a key…' : bindingLabel(settings.keyBindings[action.id][slot]);
      button.classList.toggle('is-listening', waiting);
      button.setAttribute('aria-label', `${action.label}: ${slot ? 'alternate' : 'primary'} binding, ${waiting ? 'waiting for input' : button.textContent}`);
    }
  }
  function cancelBinding(message = '') {
    pending = null; conflictToken = undefined;
    const prompt = one('[data-binding-prompt]'); if (prompt) prompt.hidden = !message;
    const status = one('[data-binding-message]'); if (status) status.textContent = message;
    const replace = one('[data-settings-action="replace-binding"]'); if (replace) replace.hidden = true;
    refresh();
  }
  function selectTab(id, focus = false) {
    active = tabFor(id).id; cancelBinding();
    for (const button of all('[data-preference-tab]')) {
      const selected = button.dataset.preferenceTab === active;
      button.setAttribute('aria-selected', String(selected)); button.tabIndex = selected ? 0 : -1;
      if (selected && focus) button.focus();
    }
    for (const panel of all('[data-preference-panel]')) panel.hidden = panel.dataset.preferencePanel !== active;
  }
  function attemptBinding(token, replace = false) {
    if (!pending) return;
    const result = rebindControl(normalizeSettings(getSettings()).keyBindings, pending.action, pending.slot, token, { resolveConflict: replace });
    const message = one('[data-binding-message]'), replaceButton = one('[data-settings-action="replace-binding"]');
    if (!result.ok) {
      conflictToken = result.conflicts.length ? token : undefined;
      message.textContent = result.conflicts.length ? `${bindingLabel(token)} is used for ${result.conflicts.map(item => item.label.toLowerCase()).join(', ')}. Replace that assignment or press another key.` : result.reason;
      replaceButton.hidden = !result.conflicts.length;
      return;
    }
    const label = CONTROL_ACTIONS.find(action => action.id === pending.action).label;
    emit({ ...getSettings(), keyBindings: result.bindings }, 'binding', 'keyBindings');
    cancelBinding(`${label}: ${bindingLabel(token)} saved.`);
  }
  function capture(event) {
    if (!pending || disposed) return;
    if (event.type === 'keydown' && event.code === 'Tab') { cancelBinding(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.type === 'pointerdown') {
      if (event.pointerType === 'touch') return;
      if (event.target.closest?.('[data-bind-action], [data-settings-action], [data-preference-tab], input, select, a, #close-dialog')) return;
    }
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.code === 'Escape') { cancelBinding('Binding change cancelled.'); return; }
    const token = event.code === 'Backspace' ? null : eventToken(event);
    if (token === null && event.code !== 'Backspace') { one('[data-binding-message]').textContent = 'Use a letter, number, arrow, supported key, or mouse button.'; return; }
    attemptBinding(token);
  }
  function change(event) {
    const target = event.target, key = target?.dataset?.preference;
    if (!key || !fieldFor(key)) return;
    // Text/select controls send change; sliders send input without rebuilding
    // the DOM, so a pointer or keyboard drag never loses its current control.
    if (target.type === 'range' && event.type !== 'input' || target.type !== 'range' && event.type !== 'change') return;
    const value = target.type === 'checkbox' ? target.checked : target.type === 'range' || ['renderScale', 'frameLimit'].includes(key) && target.value !== 'auto' ? Number(target.value) : target.value;
    emit({ ...getSettings(), [key]: value }, 'setting', key);
  }
  function click(event) {
    const button = event.target.closest?.('button'); if (!button || !container.contains(button)) return;
    if (button.dataset.preferenceTab) { selectTab(button.dataset.preferenceTab); return; }
    if (button.dataset.bindAction) {
      pending = { action: button.dataset.bindAction, slot: Number(button.dataset.bindSlot) }; conflictToken = undefined;
      one('[data-binding-prompt]').hidden = false;
      one('[data-binding-message]').textContent = `Choose a key or mouse button for ${CONTROL_ACTIONS.find(action => action.id === pending.action).label.toLowerCase()}.`;
      one('[data-settings-action="replace-binding"]').hidden = true;
      refresh(); return;
    }
    if (button.dataset.settingsAudio) {
      const preview = onTestAudio?.(button.dataset.settingsAudio); saved('Playing a short sound check.');
      if (preview?.then) preview.then(played => { if (!disposed && played === false) saved('No preview played. Check the sound level or try again.'); }).catch(() => { if (!disposed) saved('Sound preview is unavailable.'); });
      return;
    }
    const action = button.dataset.settingsAction;
    if (action === 'done') { cancelBinding(); onClose?.(); }
    else if (action === 'reset-tab') { cancelBinding(); emit(settingsResetPatch(getSettings(), active), 'reset-tab'); }
    else if (action === 'reset-all') { cancelBinding(); emit(settingsResetPatch(getSettings()), 'reset-all'); }
    else if (action === 'reset-bindings') { cancelBinding(); emit({ ...getSettings(), keyBindings: createDefaultBindings() }, 'reset-bindings', 'keyBindings'); }
    else if (action === 'cancel-binding') cancelBinding();
    else if (action === 'replace-binding' && conflictToken !== undefined) attemptBinding(conflictToken, true);
  }
  function tabKeys(event) {
    const button = event.target.closest?.('[data-preference-tab]');
    if (!button || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = SETTINGS_TABS.findIndex(tab => tab.id === button.dataset.preferenceTab), last = SETTINGS_TABS.length - 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? last : (index + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : last)) % SETTINGS_TABS.length;
    selectTab(SETTINGS_TABS[next].id, true);
  }
  listen(container, 'input', change); listen(container, 'change', change); listen(container, 'click', click); listen(container, 'keydown', tabKeys);
  listen(document, 'keydown', capture, true); listen(document, 'pointerdown', capture, true);
  return {
    refresh, selectTab,
    get activeTab() { return active; },
    destroy() { if (disposed) return; disposed = true; pending = null; removers.splice(0).forEach(remove => remove()); dialog?.classList.remove('field-settings-dialog'); },
  };
}
