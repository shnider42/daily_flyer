import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS,
  loadSettings,
} from "../../daily_flyer/themes/pocket_sports_assets/core/storage.js";

function loadSaved(settings) {
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem(key) {
      assert.equal(key, "dfe.sports.v1.settings");
      return settings === undefined ? null : JSON.stringify(settings);
    },
  };
  try {
    return loadSettings();
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

const reserved = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown",
  "ArrowLeft", "ArrowRight", "Escape", "KeyP", "Tab",
]);

test("a fresh install keeps the documented keyboard defaults", () => {
  const settings = loadSaved();
  assert.deepEqual(settings, DEFAULT_SETTINGS);
  assert.equal(settings.keys.lob, "KeyL");
  assert.equal(settings.keys.through, "KeyI");
});

test("Soccer touch adoption carries over legacy preferences without changing other settings", () => {
  const saved = {
    stick: 120, buttons: 70, sensitivity: 1.4, leftHanded: true,
    sound: false, customPreference: "keep",
    keys: { ...DEFAULT_SETTINGS.keys, pass: "KeyU" },
    camera: { soccer: { mode: "follow", zoom: 1.8, focus: "player", minimap: false } },
  };
  const settings = loadSaved(saved);
  assert.equal(settings.soccerTouch.moveSize, 120);
  assert.equal(settings.soccerTouch.buttonSize, 70);
  assert.equal(settings.soccerTouch.sensitivity, 1.4);
  assert.equal(settings.soccerTouch.leftHanded, true);
  assert.equal(settings.soccerTouch.opacity, .45);
  assert.deepEqual(settings.keys, saved.keys);
  assert.deepEqual(settings.camera.soccer, saved.camera.soccer);
  assert.equal(settings.sound, false);
  assert.equal(settings.customPreference, "keep");
  assert.equal(settings.stick, 120);
});

test("saved Soccer controls take precedence on reload and invalid keys recover independently", () => {
  const settings = loadSaved({
    stick: 120, buttons: 70, leftHanded: true,
    soccerTouch: { moveSize: 80, buttonSize: 52, opacity: .25, leftHanded: false, lift: "broken", moveDeadZone: .24 },
  });
  assert.equal(settings.soccerTouch.moveSize, 80);
  assert.equal(settings.soccerTouch.buttonSize, 52);
  assert.equal(settings.soccerTouch.opacity, .25);
  assert.equal(settings.soccerTouch.leftHanded, false);
  assert.equal(settings.soccerTouch.lift, 20);
  assert.equal(settings.soccerTouch.moveDeadZone, .24);
  assert.deepEqual(loadSaved(settings).soccerTouch, settings.soccerTouch);
  assert.equal(settings.leftHanded, true);
});

for (const pass of ["KeyL", "KeyI"]) {
  test(`legacy pass on ${pass} survives without hiding a new face action`, () => {
    const saved = {
      buttons: 70,
      sound: false,
      keys: { shoot: "Space", pass, sprint: "KeyK", switch: "KeyQ" },
    };
    const settings = loadSaved(saved);
    assert.equal(settings.buttons, 70);
    assert.equal(settings.sound, false);
    for (const [name, code] of Object.entries(saved.keys))
      assert.equal(settings.keys[name], code);
    assert.equal(new Set(Object.values(settings.keys)).size, 6);
    for (const name of ["lob", "through"]) {
      assert.equal(typeof settings.keys[name], "string");
      assert.equal(reserved.has(settings.keys[name]), false);
    }
  });
}

test("both missing face actions get usable keys when I and L were remapped", () => {
  const saved = {
    keys: { shoot: "KeyI", pass: "KeyL", sprint: "KeyU", switch: "KeyO" },
  };
  const settings = loadSaved(saved);
  for (const [name, code] of Object.entries(saved.keys))
    assert.equal(settings.keys[name], code);
  assert.equal(new Set(Object.values(settings.keys)).size, 6);
  for (const name of ["lob", "through"]) {
    assert.equal(typeof settings.keys[name], "string");
    assert.equal(reserved.has(settings.keys[name]), false);
  }
});

test("saved explicit face-button mappings remain unchanged", () => {
  const keys = {
    shoot: "Space", pass: "KeyL", lob: "KeyX", through: "KeyY",
    sprint: "ShiftRight", switch: "Enter",
  };
  assert.deepEqual(loadSaved({ keys }).keys, keys);
});

test("an explicit new mapping takes priority over another missing action's default", () => {
  const settings = loadSaved({ keys: { through: "KeyL" } });
  assert.equal(settings.keys.through, "KeyL");
  assert.notEqual(settings.keys.lob, "KeyL");
  assert.equal(new Set(Object.values(settings.keys)).size, 6);
  assert.equal(reserved.has(settings.keys.lob), false);
});
