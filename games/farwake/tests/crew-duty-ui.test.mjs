import test from 'node:test';
import assert from 'node:assert/strict';
import { createCrewDutyUI } from '../dist/crew-duty-ui.mjs';

class Element {
  constructor(tag = 'div') { this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.attributes = {}; this.textContent = ''; }
  append(...nodes) { this.children.push(...nodes); } setAttribute(name, value) { this.attributes[name] = value; }
}
const contents = element => [element.textContent, ...element.children.map(contents)].join(' ');
const find = (element, key) => element.dataset.dialogKey === key ? element : element.children.map(child => find(child, key)).find(Boolean);
function fixture() {
  const prior = globalThis.document; globalThis.document = { createElement: tag => new Element(tag) };
  const view = { vesselId: 'cinder', shipName: 'Cinder', allowed: true, employer: false, orders: { weapons: 'defend', helm: 'engage', engineering: true }, pilot: 'Jules · Holding combat range',
    gunners: [{ name: 'Rook', batteryName: 'Fore battery', status: 'Engaging raider' }], engineering: { availableCount: 1, crew: [{ name: 'Anik', phase: 'traveling', text: 'Moving to the engine compartment' }] } };
  const game = { state: { multiplayer: { captainId: 'one' } }, crewDutyStatus: () => view }, current = { game }, calls = [], accepted = [];
  const dialog = { opened: false, kind: null, body: new Element(), open(title, kind) { this.title = title; this.kind = kind; this.opened = true; this.body = new Element(); this.actions = []; }, choices(values) { this.actions.push(...values); }, close() { this.opened = false; } };
  let respond = async args => { Object.assign(view.orders, args); return { ok: true }; };
  const ui = createCrewDutyUI({ getGame: () => current.game, getNetwork: () => ({}), dialog, openComms() {},
    invoke(name, args) { calls.push({ name, args }); return respond(args); }, acceptResult: result => accepted.push(result) });
  return { ui, dialog, view, current, calls, accepted, setRespond(value) { respond = value; }, cleanup() { if (prior) globalThis.document = prior; else delete globalThis.document; } };
}

test('crew orders show actual duties and send one typed order while awaiting authority', async () => {
  const f = fixture(); try {
    f.ui.open(); const copy = contents(f.dialog.body);
    assert.match(copy, /Jules.*Holding combat range/); assert.match(copy, /Rook.*Fore battery/); assert.match(copy, /Anik.*engine compartment/); assert.match(copy, /shared galaxy keeps moving/);
    let finish; f.setRespond(() => new Promise(resolve => { finish = resolve; }));
    const button = find(f.dialog.body, 'crew-weapons-hold'), request = button.onclick(); button.onclick();
    assert.deepEqual(f.calls, [{ name: 'setCrewOrders', args: { weapons: 'hold' } }]);
    assert.equal(find(f.dialog.body, 'crew-helm-withdraw').disabled, true);
    f.view.orders.weapons = 'hold'; finish({ ok: true }); await request;
    assert.equal(f.accepted.length, 1); assert.equal(find(f.dialog.body, 'crew-weapons-hold').attributes['aria-pressed'], 'true');
    assert.equal(find(f.dialog.body, 'crew-weapons-defend').disabled, false);
  } finally { f.cleanup(); }
});

test('read-only and stale ship views cannot submit standing orders', async () => {
  const f = fixture(); try {
    f.ui.open(); const stale = find(f.dialog.body, 'crew-helm-withdraw');
    f.view.vesselId = 'another-ship'; await stale.onclick(); assert.equal(f.calls.length, 0);
    f.view.allowed = false; f.view.reason = 'The service captain commands this ship.'; f.ui.open();
    assert.match(contents(f.dialog.body), /service captain commands/); assert.equal(find(f.dialog.body, 'crew-weapons-hold').disabled, true);
    await find(f.dialog.body, 'crew-weapons-hold').onclick(); assert.equal(f.calls.length, 0);
  } finally { f.cleanup(); }
});

test('closing the panel or changing captain prevents an old acknowledgement from reopening it', async () => {
  const f = fixture(); try {
    let finish; f.setRespond(() => new Promise(resolve => { finish = resolve; })); f.ui.open();
    const request = find(f.dialog.body, 'crew-engineering-false').onclick(); f.dialog.close();
    f.current.game = { ...f.current.game, state: { multiplayer: { captainId: 'two' } } }; finish({ ok: true }); await request;
    assert.equal(f.dialog.opened, false); assert.equal(f.accepted.length, 0);
  } finally { f.cleanup(); }
});
