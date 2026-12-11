// DFE game interface v1: structure and behavior stay shared; a game supplies
// its field schema, colors, typography, and world-specific labels.
export const escapePreferenceText = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const own = (object, key) => object && Object.hasOwn(object, key) ? object[key] : undefined;
export const readPreference = (record, key) => key.split('.').reduce((value, part) => own(value, part), record);
export function setPreference(record, key, value) {
  const parts = key.split('.');
  if (parts.some(part => ['__proto__','prototype','constructor'].includes(part))) return;
  let target = record;
  for (const part of parts.slice(0, -1)) target = target[part] ??= {};
  target[parts.at(-1)] = value;
}
export const preferenceFields = tabs => tabs.flatMap(tab => tab.groups.flatMap(group => group.fields));
export function normalizePreference(field, value) {
  if (field.type === 'toggle') return typeof value === 'boolean' ? value : field.default;
  if (field.type === 'select') return field.options.some(([key]) => key === value) ? value : field.default;
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.min(field.max, Math.max(field.min, number)) : field.default;
}
export function normalizePreferences(tabs, raw = {}) {
  const output = {};
  for (const field of preferenceFields(tabs)) setPreference(output, field.key, normalizePreference(field, readPreference(raw, field.key)));
  return output;
}
export function preferenceValueLabel(field, value) {
  if (field.format === 'integer') return `${Math.round(value)}${field.unit || ''}`;
  return `${Math.round(value * 100)}%`;
}
export function renderPreferenceField(field, value) {
  const esc = escapePreferenceText, id = `setting-${field.key}`, note = `${id}-note`;
  let input;
  if (field.type === 'toggle') input = `<input id="${id}" data-setting="${field.key}" type="checkbox" aria-describedby="${note}" ${value ? 'checked' : ''}>`;
  else if (field.type === 'select') input = `<select id="${id}" data-setting="${field.key}" aria-describedby="${note}">${field.options.map(([key, label]) => `<option value="${esc(key)}" ${key === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
  else input = `<div class="dfe-preference-slider"><input id="${id}" data-setting="${field.key}" type="range" min="${field.min}" max="${field.max}" step="${field.step || .01}" value="${value}" aria-describedby="${note}"><output for="${id}">${preferenceValueLabel(field, value)}</output></div>`;
  return `<div class="dfe-preference dfe-preference-${field.type}"><div class="dfe-preference-label"><label for="${id}">${esc(field.label)}</label><p id="${note}">${esc(field.note || '')}</p></div><div class="dfe-preference-control">${input}</div></div>`;
}
export function renderPreferences({tabs, active = tabs[0].id, settings, before = {}, after = {}}) {
  const esc = escapePreferenceText;
  if (!tabs.some(tab => tab.id === active)) active = tabs[0].id;
  return `<div class="dfe-preferences" data-preferences><div class="dfe-preferences-layout"><nav class="dfe-preferences-tabs" role="tablist" aria-label="Settings sections" aria-orientation="vertical">${tabs.map((tab, index) => `<button type="button" id="settings-tab-${tab.id}" data-tab="${tab.id}" role="tab" aria-controls="settings-panel-${tab.id}" aria-selected="${active === tab.id}" tabindex="${active === tab.id ? 0 : -1}"><span aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>${esc(tab.label)}</button>`).join('')}</nav><div class="dfe-preferences-panels">${tabs.map(tab => `<section id="settings-panel-${tab.id}" data-settings-panel="${tab.id}" role="tabpanel" aria-labelledby="settings-tab-${tab.id}" ${active === tab.id ? '' : 'hidden'}><header class="dfe-preferences-heading"><h3>${esc(tab.title)}</h3><p>${esc(tab.note)}</p></header>${before[tab.id] || ''}${tab.groups.map(group => `<section class="dfe-preference-group"><h4>${esc(group.label)}</h4>${group.fields.map(field => renderPreferenceField(field, readPreference(settings, field.key))).join('')}</section>`).join('')}${after[tab.id] || ''}</section>`).join('')}</div></div><footer class="dfe-preferences-footer"><div><button class="dfe-preferences-reset" type="button" data-settings-reset>Reset this section</button><span role="status" data-settings-saved>Changes save on this device.</span></div><button type="button" class="outline" data-settings-done>DONE</button></footer></div>`;
}
// Tab changes only hide panels. Native sliders and their owning elements remain
// mounted throughout a drag; games can update a passive preview in onChange.
export function mountPreferenceNavigation(root, onChange) {
  const tabs = [...root.querySelectorAll('[data-tab]')], nav = root.querySelector('[role="tablist"]');
  const activate = button => {
    for (const tab of tabs) { const active = tab === button; tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1; }
    for (const panel of root.querySelectorAll('[data-settings-panel]')) panel.hidden = panel.dataset.settingsPanel !== button.dataset.tab;
    onChange?.(button.dataset.tab);
  };
  for (const button of tabs) button.addEventListener('click', () => activate(button));
  nav?.addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target); if (index < 0) return;
    let next;
    if (['ArrowDown','ArrowRight'].includes(event.key)) next = (index + 1) % tabs.length;
    if (['ArrowUp','ArrowLeft'].includes(event.key)) next = (index + tabs.length - 1) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === undefined) return;
    event.preventDefault(); activate(tabs[next]); tabs[next].focus();
  });
}
