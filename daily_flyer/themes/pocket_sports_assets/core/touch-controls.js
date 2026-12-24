import { ICE_TOUCH, fitIceControls, iceOpening } from "../sports/hockey-viewport.js";
import { bindPadSettings, padSettingsMarkup } from "../sports/hockey-controls.js";
import { SPORTS_TOUCH_DEFAULTS, normalizeSportsSettings, fitSportsLayout } from "../dfe-controls/layout.mjs";

const $ = (id) => document.getElementById(id);
const targets = { move: "stick", pass: "pass", shoot: "shoot", lob: "lob", through: "through", sprint: "sprint", contain: "switch" };
// The middle and corner cells are always contained in the same fitted
// diamond. No second toolbar, no overlap with any face or scoreboard.
function skillRects(controls) {
  const { pass, shoot, lob, through } = controls;
  const square = (x, y) => {
    const size = Math.max(44, Math.round(pass.width * .8));
    const offset = (pass.width - size) / 2;
    return { left: x + offset, top: y + offset, width: size, height: size };
  };
  return {
    skills: square(pass.left, shoot.top), modifier: square(lob.left, through.top),
    vision: square(shoot.left, through.top), icons: square(lob.left, pass.top),
  };
}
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

export function applySoccerTouchLayout(settings, soccer) {
  document.body.classList.toggle("soccer-touch", soccer);
  document.body.classList.toggle("hockey-touch", !soccer);
  for (const [name, id] of Object.entries(targets))
    $(id).classList.add(name === "move" ? "dfe-touch-stick" : "dfe-touch-button");
  $("knob").classList.add("dfe-touch-knob");
  const touch = soccer ? settings.soccerTouch : settings.hockeyTouch;
  if (soccer) {
    document.querySelector(".desktop-hint").textContent = "WASD / ARROWS · MOVE    ·    HOLD SHOT TO CHARGE    ·    P / ESC · PAUSE";
  }
  const width = document.documentElement.clientWidth;
  const height = $("game").getBoundingClientRect().height || window.innerHeight;
  const screen = !soccer && matchMedia("(any-pointer: coarse), (max-width: 760px), (max-height:520px)").matches;
  const safe = safeArea();
  const layout = (soccer ? fitSportsLayout : fitIceControls)({width, height, safe, settings:touch});
  const game = $("game");
  game.classList.toggle("ice-phone",screen);
  game.classList.toggle("ice-wide",screen && layout.wide);
  if (screen) {
    const stage=$("field").parentElement.getBoundingClientRect();
    layout.view = iceOpening(layout,width,stage.height,stage.top-game.getBoundingClientRect().top);
    for(const side of ["top","right","bottom","left"])
      game.style.setProperty("--ice-"+side,layout.view[side]+"px");
  }
  const root = document.documentElement.style;
  root.setProperty("--dfe-touch-opacity", touch.opacity);
  root.setProperty("--stick", `${layout.controls.move.width}px`);
  root.setProperty("--button", `${layout.controls.pass.width}px`);
  root.setProperty("--touch-dead-zone", `${touch.moveDeadZone * 68 / touch.sensitivity}%`);
  for (const [name, id] of Object.entries(targets)) position($(id), layout.controls[name]);
  if (!soccer) {
    const extra = skillRects(layout.controls);
    for (const [name, rect] of Object.entries(extra)) position($("hockey-" + name), rect);
    position($("hockey-hold-status"), extra.skills);
  }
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
export function touchSettingsMarkup(settings, sport = "soccer") {
  const hockey = sport === "hockey";
  const touch = hockey ? settings.hockeyTouch : settings.soccerTouch;
  const preview = [
    ["pass", "A", "PASS", "a"], ["shoot", "B", "SHOOT", "b"],
    ["lob", "X", hockey ? "SAUCER" : "LOFT", "x"], ["through", "Y", hockey ? "DUMP" : "LEAD", "y"],
  ].map(([name, letter, label, face]) => `<span data-preview-control="${name}" class="dfe-touch-button touch-preview-face face-${face}"><b class="button-letter">${letter}</b><span class="action-label">${label}</span></span>`).join("");
  return `<section class="settings-group touch-settings" aria-labelledby="touch-settings-title">
    <h3 id="touch-settings-title">TOUCH CONTROLS</h3>
    <div id="touch-preview" class="touch-preview" data-sport="${sport}" role="img" aria-label="Preview of your touch controls">
      <span class="touch-preview-note">PREVIEW · CONTROLS AT REST</span>
      <span class="touch-preview-line"></span><span class="touch-preview-circle"></span>
      <span data-preview-control="move" class="dfe-touch-stick"><span class="touch-dead-zone"></span><span class="dfe-touch-knob"></span></span>
      ${preview}
      ${hockey ? '<span data-preview-control="skills" class="dfe-touch-button hockey-pad-action">SKILL</span>' : ""}
      <span data-preview-control="sprint" class="dfe-touch-button touch-preview-utility">${hockey ? "F LINE" : "SPRINT"}</span>
      <span data-preview-control="contain" class="dfe-touch-button touch-preview-utility">${hockey ? "D LINE" : "CONTAIN"}</span>
    </div>
    <p class="settings-tip">The whole control fades; a held control brightens. The ring inside the stick shows its neutral area.</p>
    ${sliders.map(row => {
      const [key, label, min, max, step, unit] = row, value = valueFor(touch, row);
      return `<label class="setting"><span>${label}<output id="touch-${key}-out">${value}${unit}</output></span><input type="range" id="touch-${key}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}"></label>`;
    }).join("")}
    <label class="setting"><span>Swap control sides</span><input id="touch-leftHanded" type="checkbox" ${touch.leftHanded ? "checked" : ""}></label>
    <p id="touch-fit-note" class="settings-tip"></p>
    <button id="reset-touch-controls" class="secondary" type="button">RESET TOUCH CONTROLS</button>
  </section>${hockey ? padSettingsMarkup(settings) : ""}`;
}

export function updateTouchPreview(settings) {
  const preview = $("touch-preview");
  if (!preview) return;
  const hockey = preview.dataset.sport === "hockey";
  const touch = hockey ? settings.hockeyTouch : settings.soccerTouch;
  const layout = (hockey ? fitIceControls : fitSportsLayout)({ width: preview.clientWidth, height: preview.clientHeight, settings: touch });
  preview.style.setProperty("--dfe-touch-opacity", touch.opacity);
  preview.style.setProperty("--button", `${layout.controls.pass.width}px`);
  preview.style.setProperty("--touch-dead-zone", `${touch.moveDeadZone * 68 / touch.sensitivity}%`);
  for (const [name, rect] of Object.entries(layout.controls)) position(preview.querySelector(`[data-preview-control="${name}"]`), rect);
  if (hockey) position(preview.querySelector('[data-preview-control="skills"]'), skillRects(layout.controls).skills);
  const fitted = $("controls").dataset.fitted === "true";
  $("touch-fit-note").textContent = fitted
    ? "Fitted to this screen to keep every button reachable. Your preferred sizes return when there is more room."
    : "Sizes and positions fit this screen. Your preferences save automatically.";
}

export function bindTouchSettings(settings, onChange) {
  if (!$("touch-preview")) return;
  const field = $("touch-preview").dataset.sport === "hockey" ? "hockeyTouch" : "soccerTouch";
  if (field === "hockeyTouch") bindPadSettings(settings, onChange);
  const refreshValues = () => {
    for (const row of sliders) {
      const [key, , , , , unit] = row, value = valueFor(settings[field], row);
      $("touch-" + key).value = value;
      $("touch-" + key + "-out").textContent = `${value}${unit}`;
    }
    $("touch-leftHanded").checked = settings[field].leftHanded;
  };
  for (const row of sliders) {
    const [key, , , , , unit, multiplier] = row;
    $("touch-" + key).addEventListener("input", event => {
      settings[field] = normalizeSportsSettings({ ...settings[field], [key]: Number(event.target.value) / multiplier });
      $("touch-" + key + "-out").textContent = `${valueFor(settings[field], row)}${unit}`;
      // Keep native range elements mounted throughout the gesture (iOS Safari).
      onChange();
    });
  }
  $("touch-leftHanded").addEventListener("change", event => {
    settings[field].leftHanded = event.target.checked;
    onChange();
  });
  $("reset-touch-controls").addEventListener("click", () => {
    settings[field] = { ...(field === "hockeyTouch" ? ICE_TOUCH : SPORTS_TOUCH_DEFAULTS) };
    refreshValues();
    onChange();
  });
  updateTouchPreview(settings);
}
