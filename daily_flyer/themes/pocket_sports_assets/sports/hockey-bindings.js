// Gamepad API standard order. Assignments are a permutation of physical
// buttons so two live actions can never own the same trigger.
export const PAD_KEYS = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "LS", "RS", "↑", "↓", "←", "→"];
export const padActions = [
  ["a", "Reverse hit / stick lift"], ["b", "Between legs / shoulder"],
  ["x", "Toe drag / hip check"], ["y", "Lacrosse / board pin"],
  ["modifier", "Deke / block"], ["saucer", "Saucer / poke"],
  ["vision", "Vision control"], ["pass", "Pass / switch / call"],
  ["switch", "Switch / call"], ["pause", "Pause"],
  ["hustle", "Hustle"], ["dump", "Dump / fight"],
  ["forecheck", "Forecheck"], ["breakout", "Breakout"],
  ["defence", "Defensive pair"], ["forwards", "Forward line"],
];
export const padDefaults = Object.fromEntries(padActions.map(([action], i) => [action, i]));
export function normalizeHockeyPad(saved) {
  const result = {}, used = new Set();
  for (const [name] of padActions) {
    const value = saved?.[name];
    if (!Number.isInteger(value) || !PAD_KEYS[value] || used.has(value)) continue;
    result[name] = value;
    used.add(value);
  }
  for (const [name, value] of Object.entries(padDefaults)) {
    if (result[name] !== undefined) continue;
    const index = used.has(value) ? PAD_KEYS.findIndex((_, i) => !used.has(i)) : value;
    result[name] = index;
    used.add(index);
  }
  return result;
}

export const hockeyKeyRows = [
  ["forwards", "Forward line"], ["defence", "Defensive pair"],
  ["modifier", "Deke / block"], ["vision", "Vision control"],
  ["a", "Reverse hit / stick lift"], ["b", "Between legs / shoulder"],
  ["x", "Toe drag / hip check"], ["y", "Lacrosse / pin"],
  ["forecheck", "Forecheck"], ["breakout", "Breakout"],
  ["icons", "Hold + skill keys to pass"],
];
export const hockeyKeyDefaults = {
  forwards: "KeyF", defence: "KeyG", modifier: "KeyE", vision: "ShiftLeft",
  a: "KeyZ", b: "KeyX", x: "KeyC", y: "KeyV",
  forecheck: "Digit1", breakout: "Digit2", icons: "KeyR",
};
export function normalizeHockeyKeys(saved, baseKeys) {
  const result = {};
  const used = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
    "Tab", "Escape", "KeyP", ...Object.values(baseKeys)]);
  for (const [name] of hockeyKeyRows) {
    const key = saved?.[name];
    if (typeof key !== "string" || !/^[a-zA-Z0-9]+$/.test(key) || used.has(key)) continue;
    result[name] = key;
    used.add(key);
  }
  const alternatives = [..."TNMYOBHUQFGREVXZCJKLM"].map(c => "Key" + c)
    .concat([..."1234567890"].map(d => "Digit" + d));
  for (const [name, key] of Object.entries(hockeyKeyDefaults)) {
    if (result[name]) continue;
    result[name] = used.has(key) ? alternatives.find(candidate => !used.has(candidate)) : key;
    used.add(result[name]);
  }
  return result;
}
