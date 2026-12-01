import {UI_DEFAULTS, uiPreferences, uiStyleProperties} from './ui-settings.js?v=36';

const percent = value => `${Math.round(value * 100)}%`;
const controls = [
  ['controlOpacity', percent], ['hudOpacity', percent],
  ['joystickScale', percent], ['buttonScale', percent],
  ['edgeInset', value => `${value}px`], ['bottomLift', value => `${value}px`],
  ['deadZone', percent],
];

// Native range inputs live in their own dialog, outside protected game surfaces.
// Never rebuild a slider during a drag or cancel its native touch events.
export function bindInterfacePanel(initial, onChange) {
  let settings = uiPreferences(initial);
  const byId = id => document.getElementById(id);
  function sync() {
    for (const [name, format] of controls) {
      const input = byId(`ui-${name}`), text = format(settings[name]);
      input.value = settings[name];
      input.setAttribute('aria-valuetext', text);
      byId(`ui-${name}-value`).textContent = text;
    }
    byId('ui-compactHud').checked = settings.compactHud;
    for (const [name, value] of Object.entries(uiStyleProperties(settings)))
      document.documentElement.style.setProperty(name, value);
    document.body.classList.toggle('compact-hud', settings.compactHud);
    for (const button of document.querySelectorAll('[data-ui-preset]')) {
      const [controlOpacity, hudOpacity] = presets[button.dataset.uiPreset];
      button.setAttribute('aria-pressed', String(settings.controlOpacity === controlOpacity && settings.hudOpacity === hudOpacity));
    }
  }
  function update(next) {
    settings = uiPreferences(next);
    sync();
    onChange(settings);
  }
  const presets = {clear: [.12, .55], balanced: [UI_DEFAULTS.controlOpacity, UI_DEFAULTS.hudOpacity], solid: [1, 1]};
  for (const [name] of controls) {
    const input = byId(`ui-${name}`);
    const change = () => update({...settings, [name]: Number(input.value)});
    input.addEventListener('input', change);
    input.addEventListener('change', change);
  }
  byId('ui-compactHud').addEventListener('change', event => update({...settings, compactHud: event.target.checked}));
  for (const button of document.querySelectorAll('[data-ui-preset]'))
    button.addEventListener('click', () => {
      const [controlOpacity, hudOpacity] = presets[button.dataset.uiPreset];
      update({...settings, controlOpacity, hudOpacity});
    });
  byId('ui-reset').addEventListener('click', () => {
    update(UI_DEFAULTS);
  });
  sync();
  return {get settings() { return settings; }};
}
