import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BINDING_ACTIONS, DEFAULT_BINDINGS, normalizeBindings, rebind, actionForInput,
  isActionHeld, inputCode, isBrowserShortcut, bindingIssue, bindingWarning, keyName,
} from '../dist/bindings.mjs';

test('a fresh control scheme covers every action without conflicting inputs', () => {
  const bindings = normalizeBindings();
  assert.equal(BINDING_ACTIONS.length, 25);
  for (const action of BINDING_ACTIONS) {
    assert.ok(bindings[action.id][0], action.id + ' needs a primary input');
    assert.equal(actionForInput(bindings, bindings[action.id][0]), action.id);
  }
  const codes = Object.values(bindings).flat().filter(Boolean);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(actionForInput(bindings, 'Mouse0'), 'attack');
  assert.equal(actionForInput(bindings, 'KeyJ'), 'attack');
  assert.equal(actionForInput(bindings, 'KeyX'), 'descend');
  assert.equal(actionForInput(bindings, 'ControlLeft'), null);
  assert.deepEqual(bindings.pause, ['Escape', 'KeyP']);
});

test('old saved controls gain new actions and move the original Ctrl descent to X', () => {
  const legacy = {keys: {forward:'KeyW', descend:'ControlLeft', attack:'KeyJ', beam:'KeyG'}};
  const bindings = normalizeBindings(legacy);
  assert.deepEqual(bindings.attack, ['Mouse0','KeyJ']);
  assert.deepEqual(bindings.descend, ['KeyX',null]);
  assert.equal(actionForInput(bindings,'KeyG'),'beam');
  assert.equal(bindings.disc[0],null, 'a new default cannot steal a saved custom input');
  assert.deepEqual(bindings.camera,['Backquote',null]);
  assert.deepEqual(legacy.keys, {forward:'KeyW', descend:'ControlLeft', attack:'KeyJ', beam:'KeyG'});
  assert.deepEqual(normalizeBindings(undefined,{descend:'KeyZ'}).descend,['KeyZ','KeyX']);
});

test('clearing either slot survives JSON persistence without resurrecting its old key', () => {
  let bindings = normalizeBindings();
  bindings = rebind(bindings,'attack',0,null).bindings;
  bindings = rebind(bindings,'attack',1,null).bindings;
  bindings = rebind(bindings,'lock',1,null).bindings;
  const restored = normalizeBindings(JSON.parse(JSON.stringify({bindings,keys:{attack:'KeyJ',lock:'KeyR'}})));
  assert.deepEqual(restored.attack,[null,null]);
  assert.deepEqual(restored.lock,['KeyR',null]);
  assert.equal(actionForInput(restored,'Mouse0'),null);
  assert.equal(actionForInput(restored,'KeyJ'),null);
  assert.equal(actionForInput(restored,'Tab'),null);
});

test('rebinding a used key swaps its actual slot without double actions or mutation', () => {
  const before = normalizeBindings();
  const result = rebind(before,'dodge',0,'KeyK');
  assert.equal(result.error,null);
  assert.equal(result.changed,true);
  assert.deepEqual(result.swapped,[{action:'blast',slot:0,from:'KeyK',to:'KeyL'}]);
  assert.equal(actionForInput(result.bindings,'KeyK'),'dodge');
  assert.equal(actionForInput(result.bindings,'KeyL'),'blast');
  assert.equal(actionForInput(before,'KeyK'),'blast');
  assert.equal(actionForInput(before,'KeyL'),'dodge');
  const sameAction = rebind(before,'attack',0,'KeyJ');
  assert.deepEqual(sameAction.bindings.attack,['KeyJ','Mouse0']);
});

test('using an unbound slot transfers a conflicting input and leaves its previous slot clear', () => {
  const result = rebind(normalizeBindings(),'dodge',1,'Mouse0');
  assert.deepEqual(result.bindings.attack,[null,'KeyJ']);
  assert.deepEqual(result.bindings.dodge,['KeyL','Mouse0']);
  const restored = normalizeBindings(JSON.parse(JSON.stringify(result.bindings)));
  assert.equal(actionForInput(restored,'Mouse0'),'dodge');
  assert.equal(actionForInput(restored,'KeyJ'),'attack');
});

test('both inputs keep a held action active until both are released', () => {
  const bindings = normalizeBindings();
  const pressed = new Set(['Mouse0','KeyJ','ShiftRight']);
  assert.equal(isActionHeld(bindings,'attack',pressed),true);
  pressed.delete('Mouse0');
  assert.equal(isActionHeld(bindings,'attack',pressed),true);
  pressed.delete('KeyJ');
  assert.equal(isActionHeld(bindings,'attack',pressed),false);
  assert.equal(isActionHeld(bindings,'sprint',pressed),true);
  assert.equal(isActionHeld(bindings,'charge',pressed),false);
});

test('ordinary sprint movement works while browser and system shortcuts are not game actions', () => {
  assert.equal(isBrowserShortcut({code:'KeyW',shiftKey:true}),false);
  assert.equal(isBrowserShortcut({code:'KeyW',ctrlKey:true}),true);
  assert.equal(isBrowserShortcut({code:'KeyR',ctrlKey:true}),true);
  assert.equal(isBrowserShortcut({code:'ArrowLeft',altKey:true}),true);
  assert.equal(isBrowserShortcut({code:'KeyW',metaKey:true}),true);
  assert.equal(isBrowserShortcut({code:'ControlRight',ctrlKey:true}),false);
  assert.match(bindingIssue({code:'KeyW',ctrlKey:true}),/shortcut/);
  assert.match(bindingIssue('F5'),/reserved/);
  assert.match(bindingIssue('MetaLeft'),/reserved/);
  assert.equal(bindingIssue('ShiftRight'),null);
  assert.match(bindingWarning('Escape'),/always releases/);
  assert.match(bindingWarning('ControlLeft'),/browser shortcut/);
});

test('keyboard, mouse, and wheel events share the same binding resolver', () => {
  const bindings = normalizeBindings();
  assert.equal(actionForInput(bindings,inputCode({code:'Space'})),'jump');
  assert.equal(actionForInput(bindings,inputCode({button:0})),'attack');
  assert.equal(actionForInput(bindings,inputCode({deltaY:-120})),'zoomIn');
  assert.equal(actionForInput(bindings,inputCode({deltaY:120})),'zoomOut');
  assert.equal(inputCode({deltaY:0}),null);
  assert.equal(inputCode({button:7}),null);
  assert.equal(keyName('ShiftLeft'),'Left Shift');
  assert.equal(keyName('ShiftRight'),'Right Shift');
});

test('invalid and duplicate saved bindings are contained without adding unknown actions', () => {
  const bindings = normalizeBindings({bindings:{forward:['KeyZ','Unidentified'],back:['KeyZ','F5'],attack:null,descend:['ControlRight',null],unknown:['KeyU']}});
  assert.deepEqual(bindings.forward,['KeyZ',null]);
  assert.deepEqual(bindings.back,[null,null]);
  assert.deepEqual(bindings.attack,[null,null]);
  assert.deepEqual(bindings.descend,['ControlRight',null]);
  assert.equal(bindings.unknown,undefined);
  assert.equal(rebind(bindings,'unknown',0,'KeyU').changed,false);
  assert.equal(rebind(bindings,'attack',0,'KeyW+ControlLeft').changed,false);
  bindings.forward[0] = 'KeyT';
  assert.equal(DEFAULT_BINDINGS.forward[0],'KeyW');
});
