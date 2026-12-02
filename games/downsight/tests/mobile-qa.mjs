// QA-only files: temporarily copy this module and mobile-qa.html beside the
// served index.html. Do not add the copied harness to the published public tree.
const $ = id => document.getElementById(id);
const frame = $('qa-app');
const SETTINGS_KEY = 'downsight.settings.v1';
const CONTROL_IDS = ['move-pad', 'look-pad', 'touch-fire', 'touch-aim', 'touch-cycle', 'touch-tools'];
const VIEWPORTS = [...document.querySelectorAll('[data-width]')].map(el => [Number(el.dataset.width), Number(el.dataset.height)]);
const pointers = new Map();
const results = [];
let width = 390, height = 844, busy = false, originalSettings, capturedOriginal = false, layoutModule;

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const appWindow = () => frame.contentWindow;
const appDocument = () => frame.contentDocument;
const element = id => {
  const el = appDocument()?.getElementById(id);
  if (!el) throw new Error(`Missing game control #${id}; verify that the revised application and shared assets are served.`);
  return el;
};
const state = () => {
  const value = appWindow()?.downsight?.state;
  if (!value) throw new Error('DownSight state snapshot is not ready.');
  return value;
};
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const near = (a, b, tolerance = .0001) => Math.abs(a - b) <= tolerance;
const center = el => { const r = el.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
const visible = el => Boolean(el && el.getClientRects().length && !el.hidden && appWindow().getComputedStyle(el).visibility !== 'hidden');

function log(kind, title, detail = '') {
  const result = {kind, title, detail: String(detail), viewport: `${width}×${height}`, at: new Date().toISOString()};
  results.push(result);
  const row = document.createElement('li'); row.className = kind;
  const heading = document.createElement('strong'); heading.textContent = `${kind.toUpperCase()} · ${title}`;
  row.append(heading);
  if (detail) { const text = document.createElement('small'); text.textContent = detail; row.append(text); }
  $('results').append(row);
  row.scrollIntoView({block: 'nearest'});
  return result;
}

async function until(predicate, description, timeout = 20000) {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    try { if (predicate()) return; } catch { /* The iframe may be navigating. */ }
    await delay(60);
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

async function ready() {
  await until(() => appWindow()?.downsight?.state && appDocument()?.getElementById('start-button'), 'the game to initialize');
  if (!capturedOriginal) {
    originalSettings = appWindow().localStorage.getItem(SETTINGS_KEY);
    capturedOriginal = true;
  }
  layoutModule ??= await import('./dfe-controls/layout.mjs');
}

function fitPreview() {
  const shell = $('preview-shell'), scale = Math.min(1, (shell.clientWidth - 4) / width, (shell.clientHeight - 4) / height);
  frame.style.width = `${width}px`; frame.style.height = `${height}px`;
  frame.style.transform = `scale(${scale})`;
  $('viewport-stage').style.width = `${width * scale}px`; $('viewport-stage').style.height = `${height * scale}px`;
  $('viewport-info').textContent = `${width} × ${height} CSS pixels · preview ${Math.round(scale * 100)}%`;
  document.querySelectorAll('[data-width]').forEach(el => el.setAttribute('aria-pressed', String(Number(el.dataset.width) === width && Number(el.dataset.height) === height)));
}

async function resize(w, h) {
  width = w; height = h; fitPreview();
  await until(() => appWindow().innerWidth === w && appWindow().innerHeight === h, 'the requested iframe viewport', 5000);
  // Exercise the application's resize lifecycle even in a throttled iframe.
  const win = appWindow();
  win.dispatchEvent(new win.Event('resize'));
  await delay(140);
}

function pointer(el, type, id, x, y) {
  const ending = ['pointerup', 'pointercancel', 'lostpointercapture'].includes(type);
  const win = appWindow();
  const event = new win.PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch',
    isPrimary: id === 101, clientX: x, clientY: y, button: 0,
    buttons: ending ? 0 : 1, pressure: ending ? 0 : .5,
  });
  el.dispatchEvent(event);
  if (type === 'pointerdown') pointers.set(id, {el, x, y});
  else if (type === 'pointermove' && pointers.has(id)) pointers.set(id, {el, x, y});
  else if (ending) pointers.delete(id);
}

function down(id, target, dx = 0, dy = 0) {
  const el = typeof target === 'string' ? element(target) : target, p = center(el);
  pointer(el, 'pointerdown', id, p.x + dx, p.y + dy);
  return {el, x: p.x + dx, y: p.y + dy};
}

function drag(id, dx, dy) {
  const p = pointers.get(id); assert(p, `No active QA pointer ${id}.`);
  pointer(p.el, 'pointermove', id, p.x + dx, p.y + dy);
}

function up(id, type = 'pointerup') {
  const p = pointers.get(id); if (p) pointer(p.el, type, id, p.x, p.y);
}

function cancelPointers() { for (const id of [...pointers.keys()]) up(id, 'pointercancel'); }
function tapPointer(id, target) { down(id, target); up(id); }

async function closeSheet() {
  const sheet = appDocument().getElementById('touch-sheet');
  if (!visible(sheet)) return;
  element('touch-sheet-close').click();
  await until(() => !visible(sheet), 'Actions to close', 3000);
}

async function openSheet() {
  if (visible(element('touch-sheet'))) return;
  // Tools is owned by TouchController.bindAction, not a click listener.
  tapPointer(991, 'touch-tools');
  await until(() => visible(element('touch-sheet')), 'Actions to open', 3000);
}

async function desk(tab = 'settings') {
  await closeSheet();
  if (state().playing) element('pause-button').click();
  assert(!state().playing, 'Range desk did not pause gameplay.');
  appDocument().querySelector(`[data-tab="${tab}"]`)?.click();
}

function setField(id, value) {
  const input = element(id);
  const win = appWindow();
  if (input.type === 'checkbox') input.checked = Boolean(value);
  else input.value = String(value);
  input.dispatchEvent(new win.Event(input.type === 'range' ? 'input' : 'change', {bubbles: true}));
}

async function prepare() {
  await ready(); await desk('settings');
  setField('touchMode', true);
  setField('showFps', false);
  await desk('range');
  if (!element('prepared').checked) setField('prepared', true);
  element('start-button').click();
  await until(() => state().playing && visible(element('touch-controls')), 'touch gameplay', 5000);
  assert(state().input && state().camera, 'This build does not expose the revised input/camera QA snapshot.');
  await delay(120);
}

async function applyPreset(name, resume = true) {
  await ready(); await desk('settings');
  const {TOUCH_DEFAULTS, TOUCH_LIMITS} = layoutModule;
  assert(TOUCH_DEFAULTS && TOUCH_LIMITS, 'Shared touch settings exports are unavailable.');
  for (const [key, fallback] of Object.entries(TOUCH_DEFAULTS)) {
    const value = name === 'default' ? fallback : TOUCH_LIMITS[key][name === 'max' ? 1 : 0];
    setField(key, value);
  }
  setField('touchMode', true);
  if (resume) { await desk('range'); element('start-button').click(); await delay(120); }
}

function assertNeutral(message = 'Held input did not clear') {
  const input = state().input;
  assert(input && input.movePointer == null && input.lookPointer == null, `${message}: pointer owners remain.`);
  assert(!input.fireHeld && !input.firing, `${message}: firing remains held.`);
  assert(near(input.move?.x ?? 0, 0) && near(input.move?.y ?? 0, 0), `${message}: movement remains active.`);
  assert(near(input.look?.x ?? 0, 0) && near(input.look?.y ?? 0, 0), `${message}: look vector remains active.`);
  assert(!(input.actions?.length), `${message}: action owners remain.`);
}

function targetCheck(el, {minimum = true, within = true} = {}) {
  assert(visible(el), `${el.id || el.textContent.trim()} is not visible.`);
  const r = el.getBoundingClientRect(), label = el.id || el.textContent.trim();
  if (minimum) assert(r.width >= 43.9 && r.height >= 43.9, `${label}: target ${r.width.toFixed(1)}×${r.height.toFixed(1)} is below 44px.`);
  if (within) assert(r.left >= -.5 && r.top >= -.5 && r.right <= width + .5 && r.bottom <= height + .5, `${label}: target leaves viewport (${[r.left, r.top, r.right, r.bottom].map(n => n.toFixed(1)).join(', ')}).`);
  const p = center(el), hit = appDocument().elementFromPoint(p.x, p.y);
  assert(hit && (el === hit || el.contains(hit)), `${label}: center intercepted by ${hit?.id || hit?.tagName || 'nothing'}.`);
  return {id: label, left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height};
}

function checkLayout() {
  const rects = CONTROL_IDS.map(id => targetCheck(element(id)));
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    assert(overlapX <= .5 || overlapY <= .5, `${a.id} overlaps ${b.id} by ${overlapX.toFixed(1)}×${overlapY.toFixed(1)}px.`);
  }
  const left = rects.find(r => r.id === 'move-pad'), right = rects.find(r => r.id === 'look-pad');
  assert(left.left + left.width / 2 < width / 2 && right.left + right.width / 2 > width / 2, 'Movement and look anchors are not in their respective halves.');
  return rects.map(r => `${r.id}: ${r.width.toFixed(0)}×${r.height.toFixed(0)}`).join('; ');
}

async function checkCase(title, task) {
  try { const detail = await task(); log('pass', title, detail || 'Verified through the actual application.'); return true; }
  catch (error) { log('fail', title, error.message); return false; }
  finally { cancelPointers(); }
}

async function reload(raw) {
  cancelPointers();
  if (raw !== undefined) {
    if (raw === null) appWindow().localStorage.removeItem(SETTINGS_KEY);
    else appWindow().localStorage.setItem(SETTINGS_KEY, raw);
  }
  const loaded = new Promise((resolve, reject) => {
    const timer = setTimeout(() => { frame.removeEventListener('load', done); reject(new Error('Preview reload timed out.')); }, 20000);
    function done() { clearTimeout(timer); resolve(); }
    frame.addEventListener('load', done, {once: true});
  });
  frame.src = `./index.html?mobileQA=${Date.now()}`;
  await loaded; await ready();
}

async function exclusive(label, task) {
  if (busy) return;
  busy = true; document.querySelectorAll('header button').forEach(el => el.disabled = true);
  $('summary').textContent = label;
  try { await task(); }
  catch (error) { log('fail', label, error.stack || error.message); }
  finally {
    busy = false; document.querySelectorAll('header button').forEach(el => el.disabled = false);
    const passes = results.filter(r => r.kind === 'pass').length, failures = results.filter(r => r.kind === 'fail').length;
    $('summary').textContent = `${passes} passed · ${failures} failed · ${width} × ${height} CSS pixels`;
  }
}

async function runTouchChecks() {
  await ready();
  const saved = appWindow().localStorage.getItem(SETTINGS_KEY), viewport = [width, height];
  results.length = 0; $('results').replaceChildren();
  try {
    await applyPreset('default'); await prepare();
    await checkCase('Default layout: targets, hit tests, and separation', checkLayout);
    await checkCase('Two thumbs: move and fire while dragging aim', async () => {
      const initial = state().camera;
      const move = down(101, 'move-pad'); drag(101, 26, -15);
      down(102, 'touch-fire'); drag(102, 28, -12);
      const s = state();
      assert(s.input.movePointer === 101 && s.input.lookPointer === 102, 'Movement and firing do not retain distinct owners.');
      assert(Math.hypot(s.input.move.x, s.input.move.y) > .1, 'Movement vector is neutral while moving.');
      assert(s.input.fireHeld && s.input.firing, 'The deliberate FIRE pointer is not held.');
      await until(() => !near(state().camera.yaw, initial.yaw) || !near(state().camera.pitch, initial.pitch), 'camera movement during FIRE drag', 2500);
      up(102); assert(!state().input.fireHeld, 'FIRE remained held after its release.');
      assert(state().input.movePointer === 101, 'Releasing FIRE also released movement.');
      up(101); assertNeutral();
      return `Independent owners 101/102; camera responded; movement origin ${move.x.toFixed(0)},${move.y.toFixed(0)}.`;
    });
    await checkCase('Ordinary look stick never fires or accepts a second owner', async () => {
      const initial = state().camera, shots = state().session.shots;
      down(201, 'look-pad'); drag(201, 32, -10);
      assert(Math.hypot(state().input.look.x, state().input.look.y) > .1, 'Look stick produced no vector.');
      await until(() => !near(state().camera.yaw, initial.yaw) || !near(state().camera.pitch, initial.pitch), 'continuous look-stick camera motion', 2500);
      down(202, 'touch-fire');
      assert(state().input.lookPointer === 201, 'Another finger stole the look owner.');
      assert(!state().input.fireHeld && !state().input.firing, 'Ordinary look or an ignored second pointer began firing.');
      if (shots !== undefined) assert(state().session.shots === shots, 'Ordinary look changed the shot count.');
      up(202); assert(state().input.lookPointer === 201, 'Unrelated release stopped look.');
      up(201); assertNeutral();
    });
    await checkCase('Unrelated pointer release and cancellation cannot stop input', () => {
      down(301, 'move-pad'); drag(301, 27, 0); down(302, 'touch-fire');
      for (const id of ['move-pad', 'touch-fire']) {
        const el = element(id), p = center(el);
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pointer(el, type, 399, p.x, p.y);
      }
      assert(state().input.movePointer === 301 && state().input.lookPointer === 302 && state().input.fireHeld, 'An unrelated pointer ended an active owner.');
      up(302, 'pointercancel'); up(301, 'lostpointercapture'); assertNeutral();
    });
    await checkCase('Pause clears owners, vectors, and firing', async () => {
      down(401, 'move-pad'); drag(401, 25, 0); down(402, 'touch-fire');
      element('pause-button').click();
      assert(!state().playing, 'Range desk did not pause.'); assertNeutral('Pause cleanup');
      cancelPointers(); await prepare(); assertNeutral('Resume without a fresh press');
    });
    await checkCase('Actions sheet clears input and exposes reachable action targets', async () => {
      down(501, 'move-pad'); drag(501, 25, 0); down(502, 'touch-fire');
      await openSheet(); assertNeutral('Actions cleanup'); cancelPointers();
      targetCheck(element('touch-sheet-close'));
      const buttons = [...element('touch-action-list').querySelectorAll('button')];
      assert(buttons.length >= 6, `Only ${buttons.length} independent firearm actions are available.`);
      for (const button of buttons) {
        button.scrollIntoView({block: 'center', inline: 'nearest'}); await delay(20); targetCheck(button);
      }
      await closeSheet(); assertNeutral('Actions close');
      return `${buttons.length} independent action buttons checked using their rendered centers.`;
    });
    await checkCase('Freelook and steady toggles survive closing Actions', async () => {
      for (const [id, field] of [['touch-free', 'freeTouch'], ['touch-steady', 'steadyTouch']]) {
        await openSheet();
        const before = Boolean(state().input[field]), button = element(id);
        button.scrollIntoView({block: 'center'}); targetCheck(button); button.click();
        assert(Boolean(state().input[field]) !== before, `${id} did not toggle its state.`);
        await closeSheet(); assert(Boolean(state().input[field]) !== before, `Closing Actions immediately undid ${id}.`);
        await openSheet(); button.click(); await closeSheet();
        assert(Boolean(state().input[field]) === before, `${id} did not return to its prior state.`);
      }
    });
    for (const preset of ['max', 'min']) await checkCase(`${preset === 'max' ? 'Maximum' : 'Minimum'} controls: rendered bounds and hit targets`, async () => {
      await applyPreset(preset); return checkLayout();
    });
    await checkCase('Orientation change clears held input and fits controls', async () => {
      await applyPreset('max'); down(601, 'move-pad'); drag(601, 28, 0); down(602, 'touch-fire');
      await resize(viewport[1], viewport[0]); assertNeutral('Resize cleanup'); cancelPointers();
      const detail = checkLayout(); await resize(...viewport); checkLayout(); return detail;
    });
    await checkCase('Control opacity applies and settings survive reload', async () => {
      await applyPreset('default'); await desk('settings');
      setField('opacity', .37); setField('rightInset', 24);
      const savedNow = JSON.parse(appWindow().localStorage.getItem(SETTINGS_KEY));
      assert(near(savedNow.opacity, .37) && near(savedNow.rightInset, 24), 'DOM setting changes were not saved.');
      await reload(); await prepare();
      assert(near(state().settings.opacity, .37) && near(state().settings.rightInset, 24), 'Settings did not survive reload.');
      const opacity = Number(appWindow().getComputedStyle(element('touch-fire')).opacity);
      assert(near(opacity, .37, .01), `Fire control's rendered opacity is ${opacity}; expected .37.`);
      return 'Native input events persisted 37% whole-control opacity and 24px edge inset through reload.';
    });
  } finally {
    cancelPointers(); await resize(...viewport); await reload(saved);
    log('info', 'Settings restored', 'Restored the settings saved immediately before this suite. The preview is at the range desk.');
  }
}

async function runLayoutMatrix() {
  await ready();
  const saved = appWindow().localStorage.getItem(SETTINGS_KEY), viewport = [width, height];
  results.length = 0; $('results').replaceChildren();
  try {
    for (const [w, h] of VIEWPORTS) {
      await resize(w, h);
      for (const preset of ['default', 'max', 'min']) await checkCase(`${w}×${h} · ${preset}`, async () => {
        await applyPreset(preset); return checkLayout();
      });
    }
  } finally {
    cancelPointers(); await resize(...viewport); await reload(saved);
    log('info', 'Layout matrix finished', 'Actual rendered bounds, minimum target size, center hit testing, and pairwise separation checked. Saved settings restored.');
  }
}

document.querySelectorAll('[data-width]').forEach(button => button.addEventListener('click', () => exclusive('Resizing preview…', async () => {
  await ready(); await resize(Number(button.dataset.width), Number(button.dataset.height));
  log('info', 'Viewport changed', `${width}×${height} CSS pixels; visual scaling does not change game layout dimensions.`);
})));
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => exclusive('Applying touch preset…', async () => {
  await applyPreset(button.dataset.preset); log('info', 'Touch preset applied', button.dataset.preset);
})));
$('prepare').addEventListener('click', () => exclusive('Starting touch preview…', async () => { await prepare(); log('info', 'Touch preview ready', checkLayout()); }));
$('run-touch').addEventListener('click', () => exclusive('Running touch input checks…', runTouchChecks));
$('run-layouts').addEventListener('click', () => exclusive('Checking all viewport/preset combinations…', runLayoutMatrix));
$('restore').addEventListener('click', () => exclusive('Restoring original settings…', async () => { await ready(); await reload(originalSettings); log('info', 'Original settings restored', 'Restored the preferences captured when this QA page first loaded.'); }));
$('reload').addEventListener('click', () => exclusive('Reloading preview…', async () => { await reload(); log('info', 'Preview reloaded'); }));
new ResizeObserver(fitPreview).observe($('preview-shell'));
fitPreview();
ready().then(() => { if (!busy) $('summary').textContent = 'Game ready. Start the touch preview or run a suite.'; }).catch(error => log('fail', 'Initialization', error.message));
window.mobileQA = {get results() { return results.map(r => ({...r})); }, get viewport() { return {width, height}; }, get running() { return busy; }};
