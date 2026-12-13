import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

// Execute the production mobile measurement block against real-sized HUD
// rectangles. The browser smoke test covers CSS; this catches camera shifts
// caused by the lifetime of messages without duplicating the measurement code.
const app = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
const from = app.indexOf("  const rect = canvas.getBoundingClientRect();\n  const controlsRect = $('touchControls').getBoundingClientRect();", app.indexOf('function measureSafeInsets()'));
const to = app.indexOf('\n}\nnew ResizeObserver', from);
assert.ok(from > 0 && to > from, 'production mobile safe-area measurement exists');
const source = `function measure() {${app.slice(from, to)}\n}`;
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const node = bounds => ({ bounds, getBoundingClientRect() { return this.bounds; } });

function fixture() {
  const elements = {
    '.topbar': node(rect(12, 0, 406, 44)), '.objective-panel': node(rect(12, 48.25, 406, 47)),
    '.weapon-panel': node(rect(294, 660, 128, 58)), touchControls: node(rect(0, 726, 430, 206)),
    radio: node(rect(12, 104, 406, 42)), contextHint: node(rect(49, 614, 333, 30)),
    touchReload: node(rect(8, 746, 78, 44)), touchRegroup: node(rect(95, 746, 68, 44)),
    touchInteract: { ...node(rect(0, 0, 0, 0)), visibility: 'hidden' }, storyRadio: node(rect(0, 0, 0, 0)),
    orderHint: node(rect(0, 0, 0, 0)), cancelOrder: node(rect(0, 0, 0, 0))
  };
  const state = { canvas: node(rect(0, 0, 430, 932)), $: id => elements[id],
    document: { querySelector: selector => elements[selector] },
    getComputedStyle: el => ({ visibility: el.visibility || 'visible' }),
    showMap: false, placingOrder: false, placingPing: false, safeInsets: null };
  vm.runInNewContext(source, state);
  return { state, elements, measure: () => { state.measure(); return JSON.parse(JSON.stringify(state.safeInsets)); } };
}

test('mobile follow reserves persistent controls while radio and hint expiry leave its center unchanged', () => {
  const { elements, measure } = fixture();
  const first = measure();
  assert.equal(first.top, 105.25); assert.equal(first.bottom, 282);
  assert.equal(first.obstacles.length, 2);
  elements.radio.bounds = rect(0, 0, 0, 0); elements.contextHint.bounds = rect(0, 0, 0, 0);
  const expired = measure();
  assert.equal(expired.top, first.top); assert.equal(expired.bottom, first.bottom);
  assert.deepEqual(expired.obstacles, []);
  elements.radio.bounds = rect(12, 104, 406, 60); elements.contextHint.bounds = rect(30, 580, 370, 64);
  const longer = measure();
  assert.equal(longer.top, first.top); assert.equal(longer.bottom, first.bottom);
  assert.equal(longer.obstacles[1].top, 580, 'longer messages still supply real local occlusion');
});

test('larger persistent weapon controls reserve real room and overview retains its independent fit area', () => {
  const { state, elements, measure } = fixture();
  elements['.weapon-panel'].bounds = rect(294, 610, 128, 108);
  assert.equal(measure().bottom, 332, 'the scope button or vehicle faults cannot cover the followed soldier');
  state.showMap = true;
  const map = measure();
  assert.equal(map.top, 54); assert.equal(map.bottom, 58); assert.deepEqual(map.obstacles, []);
});
