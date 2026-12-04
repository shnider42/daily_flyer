import { SPORTS_TOUCH_DEFAULTS, normalizeSportsSettings, fitSportsLayout } from "../dfe-controls/layout.mjs";

const $ = (id) => document.getElementById(id);
const targets = { move: "stick", pass: "pass", shoot: "shoot", lob: "lob", through: "through", sprint: "sprint", contain: "switch" };
const geometryKeys = ["left", "top", "width", "height", "right", "bottom"];
const sliders = [
  ["opacity", "Control opacity", 10, 100, 1, "%", 100],
  ["moveSize", "Movement stick size", 72, 160, 2, "px", 1],
  ["buttonSize", "Action button size", 44, 80, 2, "px", 1],
  ["inset", "Distance from edges", 0, 64, 2, "px", 1],
  ["lift", "Height from bottom", 8, 120, 2, "px", 1],
  ["moveDeadZone", "Movement dead zone", 4, 40, 1, "%", 100],
  ["sensitivity", "Stick sensitivity", .6, 1.6, .1, "×", 1],
];

function position(element, rect) {
  for (const name of ["left", "top", "width", "height"]) element.style[name] = `${rect[name]}px`;
  element.style.right = "auto";
  element.style.bottom = "auto";
}

function safeArea() {
  let probe = $("touch-safe-area");
  if (!probe) {
    probe = document.createElement("div");
    probe.id = "touch-safe-area";
    probe.setAttribute("aria-hidden", "true");
    document.body.append(probe);
  }
  const style = getComputedStyle(probe);
  return Object.fromEntries(["top", "right", "bottom", "left"].map(side => [side, parseFloat(style.getPropertyValue(`padding-${side}`)) || 0]));
}

export function applySoccerTouchLayout(settings, enabled) {
  document.body.classList.toggle("soccer-touch", enabled);
  for (const [name, id] of Object.entries(targets)) {
    const element = $(id);
    element.classList.toggle(name === "move" ? "dfe-touch-stick" : "dfe-touch-button", enabled);
    if (!enabled) for (const property of geometryKeys) element.style.removeProperty(property);
  }
  $("knob").classList.toggle("dfe-touch-knob", enabled);
  if (!enabled) {
    for (const element of [$("move-caption"), document.querySelector(".center-control .stamina")]) {
      for (const property of geometryKeys) element.style.removeProperty(property);
    }
    return null;
  }
  const touch = settings.soccerTouch;
  const width = document.documentElement.clientWidth;
  const height = $("game").getBoundingClientRect().height || window.innerHeight;
  const layout = fitSportsLayout({ width, height, safe: safeArea(), settings: touch });
  const root = document.documentElement.style;
  root.setProperty("--dfe-touch-opacity", touch.opacity);
  root.setProperty("--stick", `${layout.controls.move.width}px`);
  root.setProperty("--button", `${layout.controls.pass.width}px`);
  root.setProperty("--touch-dead-zone", `${touch.moveDeadZone * 68 / touch.sensitivity}%`);
  for (const [name, id] of Object.entries(targets)) position($(id), layout.controls[name]);
  const move = layout.controls.move;
  position($("move-caption"), { left: move.left, top: move.top + move.height - 20, width: move.width, height: 16 });
  position(document.querySelector(".center-control .stamina"), {
    left: move.left + 12, top: move.top + move.height - 5, width: move.width - 24, height: 3,
  });
  $("controls").dataset.fitted = String(layout.fitted);
  updateTouchPreview(settings);
  return layout;
}

const valueFor = (touch, [key, , , , , , multiplier]) => +(touch[key] * multiplier).toFixed(2);
export function touchSettingsMarkup(settings) {
  const touch = settings.soccerTouch;
  const preview = [
    ["pass", "A", "PASS", "a"], ["shoot", "B", "SHOOT", "b"],
    ["lob", "X", "LOFT", "x"], ["through", "Y", "LEAD", "y"],
  ].map(([name, letter, label, face]) => `<span data-preview-control="${name}" class="dfe-touch-button touch-preview-face face-${face}"><b class="button-letter">${letter}</b><span class="action-label">${label}</span></span>`).join("");
  return `<section class="settings-group touch-settings" aria-labelledby="touch-settings-title">
    <h3 id="touch-settings-title">TOUCH CONTROLS</h3>
    <div id="touch-preview" class="touch-preview" role="img" aria-label="Passive preview of your touch controls over the pitch">
      <span class="touch-preview-note">PREVIEW · CONTROLS AT REST</span>
      <span class="touch-preview-line"></span><span class="touch-preview-circle"></span>
      <span data-preview-control="move" class="dfe-touch-stick"><span class="touch-dead-zone"></span><span class="dfe-touch-knob"></span></span>
      ${preview}
      <span data-preview-control="sprint" class="dfe-touch-button touch-preview-utility">SPRINT</span>
      <span data-preview-control="contain" class="dfe-touch-button touch-preview-utility">CONTAIN</span>
    </div>
    <p class="settings-tip">The whole control fades; a held control brightens. The ring inside the stick shows its neutral area.</p>
    ${sliders.map(row => {
      const [key, label, min, max, step, unit] = row, value = valueFor(touch, row);
      return `<label class="setting"><span>${label}<output id="touch-${key}-out">${value}${unit}</output></span><input type="range" id="touch-${key}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}"></label>`;
    }).join("")}
    <label class="setting"><span>Swap control sides</span><input id="touch-leftHanded" type="checkbox" ${touch.leftHanded ? "checked" : ""}></label>
    <p id="touch-fit-note" class="settings-tip"></p>
    <button id="reset-touch-controls" class="secondary" type="button">RESET TOUCH CONTROLS</button>
  </section>`;
}

export function updateTouchPreview(settings) {
  const preview = $("touch-preview");
  if (!preview) return;
  const touch = settings.soccerTouch;
  const layout = fitSportsLayout({ width: preview.clientWidth, height: preview.clientHeight, settings: touch });
  preview.style.setProperty("--dfe-touch-opacity", touch.opacity);
  preview.style.setProperty("--button", `${layout.controls.pass.width}px`);
  preview.style.setProperty("--touch-dead-zone", `${touch.moveDeadZone * 68 / touch.sensitivity}%`);
  for (const [name, rect] of Object.entries(layout.controls)) position(preview.querySelector(`[data-preview-control="${name}"]`), rect);
  const fitted = $("controls").dataset.fitted === "true";
  $("touch-fit-note").textContent = fitted
    ? "Fitted to this screen to keep every button reachable. Your preferred sizes return when there is more room."
    : "Sizes and positions fit this screen. Your preferences save automatically.";
}

export function bindTouchSettings(settings, onChange) {
  if (!$("touch-preview")) return;
  const refreshValues = () => {
    for (const row of sliders) {
      const [key, , , , , unit] = row, value = valueFor(settings.soccerTouch, row);
      $("touch-" + key).value = value;
      $("touch-" + key + "-out").textContent = `${value}${unit}`;
    }
    $("touch-leftHanded").checked = settings.soccerTouch.leftHanded;
  };
  for (const row of sliders) {
    const [key, , , , , unit, multiplier] = row;
    $("touch-" + key).addEventListener("input", event => {
      settings.soccerTouch = normalizeSportsSettings({ ...settings.soccerTouch, [key]: Number(event.target.value) / multiplier });
      $("touch-" + key + "-out").textContent = `${valueFor(settings.soccerTouch, row)}${unit}`;
      // Keep native range elements mounted throughout the gesture (iOS Safari).
      onChange();
    });
  }
  $("touch-leftHanded").addEventListener("change", event => {
    settings.soccerTouch.leftHanded = event.target.checked;
    onChange();
  });
  $("reset-touch-controls").addEventListener("click", () => {
    settings.soccerTouch = { ...SPORTS_TOUCH_DEFAULTS };
    refreshValues();
    onChange();
  });
  updateTouchPreview(settings);
}
