import { hockeyIcons } from "./hockey-moves.js";
import { PAD_KEYS, padActions, padDefaults, hockeyKeyRows, hockeyKeyDefaults } from "./hockey-bindings.js";

export { hockeyKeyRows };
const attacks = { a: "reverse", b: "legs", x: "toe", y: "lacrosse" };
const defence = { a: "lift", b: "hit", x: "hip", y: "pin" };
const face = ["a", "b", "x", "y"];
const $ = id => document.getElementById(id);
const keyText = code => code.replace(/^Key|^Digit/, "").replace("ShiftLeft", "L Shift").replace("ShiftRight", "R Shift");
const escape = text => String(text).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const padName = (settings, key) => PAD_KEYS[settings.hockeyPad?.[key] ?? padDefaults[key]];
const pressed = b => !!b?.pressed || b?.value > .5;

export function hockeyHelp(settings) {
  const key = action => escape(keyText(settings.hockeyKeys?.[action] ?? hockeyKeyDefaults[action]));
  const pad = action => padName(settings, action);
  return `<div class="help-grid hockey-guide">
    <div class="help-card"><b>SKATE &amp; SHOOT</b><p>Left stick to skate. Click ${pad("hustle")} for a burst. Flick the right stick up for a wrist shot. Pull down for half a second, then push up to release a slap shot. Flick sideways to deke. Aim with the left stick.</p></div>
    <div class="help-card"><b>PASS &amp; DEFEND</b><p>${pad("pass")} passes, switches or calls for the puck. Hold it and press a teammate’s icon to pick a receiver. ${pad("saucer")} sauces or pokes. ${pad("modifier")} dekes or blocks. ${pad("vision")} faces the play. Hold ${pad("dump")} to dump or challenge.</p></div>
    <div class="help-card"><b>SKILL MOVES</b><p>${pad("a")} reverse hit / stick lift<br>${pad("b")} between legs / shoulder check<br>${pad("x")} toe drag / moving hip check<br>${pad("y")} close-range scoop / pin at boards</p><p>Protect the puck just before contact. Special shots need possession. A late check or a move with tired legs may miss.</p></div>
    <div class="help-card"><b>LINE CHANGES</b><p>${pad("forwards")} changes forwards, ${pad("defence")} changes defense. In player lock either calls your relief or requests your return. Release the puck first. ${pad("forecheck")} cycles forecheck, ${pad("breakout")} cycles breakout.</p></div>
    <div class="help-card"><b>TOUCH</b><p>Push the stick to the edge to hustle. Use D LINE or F LINE to change. Tap SKILL for the controller’s face moves, extra actions and tactics. Tap BACK to return. Use ICON and pick a sweater number to pass.</p></div>
    <div class="help-card"><b>GOALIE</b><p>Track with the left stick. Hold ${pad("pass")} for butterfly or tap it to pass with the puck. ${pad("saucer")} or right stick up pokes. On touch use B to block, X to poke and A for the outlet.</p></div>
  </div><p class="settings-tip"><b>KEYBOARD</b> · ${key("forwards")} forwards, ${key("defence")} defense, ${key("modifier")} deke / block, ${key("vision")} vision. ${face.map(key).join(" / ")} perform the four face moves in order. Hold ${key("icons")} with one to pass. ${key("forecheck")} and ${key("breakout")} adjust tactics. All bindings are in Settings.</p>`;
}

export function padSettingsMarkup(settings) {
  return `<section class="settings-group hockey-pad-settings"><h3>CONTROLLER</h3>
    <p class="settings-tip">Use a standard gamepad. In menus, press ↑ / ↓ to focus, ← / → to adjust, A to select and B to close. The right stick shoots, the left stick skates. Picking an occupied button swaps its actions.</p>
    <details><summary>Customize buttons</summary>
    ${padActions.map(([key, label]) => `<label class="setting"><span>${label}</span><select data-pad="${key}">${PAD_KEYS.map((name, i) =>
      `<option value="${i}" ${i === settings.hockeyPad[key] ? "selected" : ""}>${name}</option>`).join("")}</select></label>`).join("")}
    <button class="secondary" id="reset-hockey-pad" type="button">RESET GAMEPAD</button></details></section>`;
}
export function bindPadSettings(settings, onChange) {
  const selects = [...document.querySelectorAll("[data-pad]")];
  const refresh = () => {
    for (const el of selects) el.value = settings.hockeyPad[el.dataset.pad];
    onChange();
  };
  for (const el of selects) el.onchange = () => {
    const map = settings.hockeyPad;
    const index = Number(el.value), key = el.dataset.pad;
    const other = Object.keys(map).find(name => map[name] === index);
    if (!other) return;
    [map[other], map[key]] = [map[key], map[other]];
    refresh();
  };
  $("reset-hockey-pad").onclick = () => { settings.hockeyPad = { ...padDefaults }; refresh(); };
}

// Inputs are sampled once per display frame, never from vector(), which can
// also be called from the trajectory preview and from inside action handlers.
export class HockeyPad {
  constructor(input) {
    this.input = input;
    this.last = new Set();
    this.pulses = new Map();
    this.move = { x: 0, y: 0, sprint: false };
    this.connected = false;
    this.clear();
  }
  get actor() { return this.input.hockeyGame()?.user; }
  get goalie() { return !!this.actor?.keeper; }
  get token() { return this.input.hockeyActor() + "/" + (this.actor?.rosterIndex ?? ""); }
  get iconReady() { return !!this.pass || !!this.icons; }
  clear() {
    this.pass = this.icons = null;
    this.layer = false;
    this.move = { x: 0, y: 0, sprint: false };
    this.pulses.clear();
    this.disarm = true;
    this.windup = this.dekeContext = null;
    this.stick = "neutral";
    this.input.cancelShot("pad:stick");
    this.input.cancelThrough("pad:dump");
  }
  pulse(key, command) {
    const i = this.input;
    this.pulses.set(key, { command, token: this.token, time: performance.now(), playable: i.canChargeShot() });
    i.command("hockey-" + command);
  }
  sync() {
    const i = this.input, now = performance.now();
    const game = i.hockeyGame();
    const seat = game?.controllers?.find(s => s.id === game.localControllerId);
    if (seat?.benched || game?.user?.changing) {
      this.layer = false;
      this.icons = this.pass = null;
      this.pulses.clear();
      i.sprinting = false;
    }
    if (this.pass && this.pass !== i.shotContext()) this.pass = null;
    if (this.icons && this.icons !== i.shotContext()) this.icons = null;
    for (const [key, pulse] of this.pulses) {
      if (this.token !== pulse.token || !i.active() || i.hockeyActor() == null ||
          (pulse.command !== "vision" && i.canChargeShot() !== pulse.playable)) {
        this.pulses.delete(key);
      } else if (now - pulse.time >= 300) {
        pulse.time = now;
        i.command("hockey-" + pulse.command);
      }
    }
  }
  action(key, source) {
    const i = this.input;
    if (!i.active() || !i.hockeyControls()) return;
    const play = i.canChargeShot();
    const send = name => i.command("hockey-" + name);
    if (key === "forwards" || key === "defence") return send(key === "forwards" ? "lines-f" : "lines-d");
    if (key === "forecheck" || key === "breakout") return send(key);
    if (key === "pass") {
      if (this.goalie) return i.hockeyGame()?.owner === this.actor ? send("pass") : this.pulse(source, "block");
      if (play) this.pass = i.shotContext();
      else i.command("switch");
      return;
    }
    if (key === "saucer") return this.goalie && play ? undefined : send(play ? "saucer" : "poke");
    if (key === "switch") return i.command("switch");
    if (key === "dump" && !this.goalie) return i.startThrough(source);
    if (key === "modifier") return play ? (this.goalie ? send("block") : send("deke")) : this.pulse(source, "block");
    if (key === "vision") return this.pulse(source, "vision");
    if (this.goalie) {
      if (key === "a") send("pass");
      if (key === "x" && i.hockeyGame()?.owner !== this.actor) send("poke");
      if (key === "b" && i.hockeyGame()?.owner !== this.actor) this.pulse(source, "block");
      if (key === "y" && i.hockeyGame()?.owner === this.actor) send("block");
      return;
    }
    if (key === "icons") {
      this.icons = play ? i.shotContext() : null;
      return;
    }
    if (face.includes(key)) {
      if (this.iconReady) {
        const valid = play && [this.pass, this.icons].includes(i.shotContext());
        this.icons = this.pass = null;
        if (valid) send("icon-" + key);
      } else send((play ? attacks : defence)[key]);
    }
  }
  release(key, source, cancel = false) {
    this.pulses.delete(source);
    const i = this.input;
    if (key === "pass" && this.pass) {
      const valid = this.pass === i.shotContext();
      this.pass = null;
      if (valid && !cancel) i.command("hockey-pass");
    }
    if (key === "icons") this.icons = null;
    if (key === "dump") cancel ? i.cancelThrough(source) : i.releaseThrough(source);
  }
  rightStick(x, y) {
    const i = this.input;
    // Hysteresis prevents drift from retriggering a held stick. A windup is
    // disarmed if it returns to center without the deliberate upward sweep.
    const now = performance.now();
    if (Math.hypot(x, y) < .35) {
      this.stick = "neutral";
      if (this.windup && now - this.windup.last > 165) {
        this.windup = null;
        i.cancelShot("pad:stick");
      }
      return;
    }
    const direction = y <= -.64 ? "up" : y >= .64 ? "down" : Math.abs(x) > .74 ? "side" : null;
    if (!direction) return;
    if (direction === "down" && this.windup) this.windup.last = now;
    if (this.stick === direction || this.stick === "up" || (this.windup && direction === "side")) return;
    if (this.stick === "side" && (direction !== "up" || !this.dekeContext || this.dekeContext !== i.shotContext())) return;
    this.stick = direction;
    if (this.goalie) {
      if (direction === "up" && this.actor !== i.hockeyGame()?.owner) i.command("hockey-poke");
      return;
    }
    if (direction === "down") {
      const play = i.canChargeShot();
      if (this.windup) return;
      this.windup = { play, token: this.token, last: now };
      if (play) i.startCharge("pad:stick");
    } else if (direction === "up") {
      const wind = this.windup;
      this.windup = null;
      if (wind) {
        if (wind.play) i.releaseCharge("pad:stick");
        else if (this.token === wind.token && !i.canChargeShot()) i.command("hockey-hit");
      } else if (i.canChargeShot()) {
        if (!i.chargeSource) i.command("hockey-shot", .22, { heldSeconds: 0 });
      } else i.command("hockey-hit");
    } else if (!this.windup) {
      this.dekeContext = i.shotContext();
      if (!this.dekeContext) return;
      // A wrist-roll stays lateral on the rink even when the camera rotates.
      // Only the sign of the cross-ice component is used by this skill.
      const side = Math.sign(x) * Math.SQRT1_2;
      i.onAction("hockey-deke", { ...i.vector(), x: side, y: side });
    }
  }
  navigateMenu(pressed) {
    const dialog = $("dialog");
    if (!dialog?.open && this.input.hockeyGame()) return;
    const root = dialog?.open ? dialog : document.body;
    if (pressed(1)) return dialog?.open && dialog.querySelector(".close")?.click();
    const buttons = [...root.querySelectorAll('button, select, input, summary')]
      .filter(el => !el.disabled && el.getClientRects().length && el.type !== "hidden");
    const current = document.activeElement;
    const focus = el => { el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "nearest" }); };
    const idx = buttons.indexOf(current);
    const step = pressed(12) ? -1 : pressed(13) ? 1 : 0;
    if (step && buttons.length) {
      const index = idx < 0 ? (step < 0 ? buttons.length - 1 : 0) : (idx + step + buttons.length) % buttons.length;
      return focus(buttons[index]);
    }
    const change = pressed(14) ? -1 : pressed(15) ? 1 : 0;
    if (idx >= 0 && change && current.tagName === "SELECT") {
      let next = current.selectedIndex;
      do { next += change; } while (current.options[next]?.disabled);
      if (current.options[next]) {
        current.selectedIndex = next;
        current.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } else if (idx >= 0 && change && current.type === "range") {
      current.stepUp(change);
      current.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (pressed(0) || pressed(9)) {
      const action = dialog?.open ? $("help-done") || $("resume") || $("settings-done") : $("start");
      const target = pressed(9) || idx < 0 || (current?.classList.contains("close") && action) ? action : current;
      if (target && (target.tagName !== "SELECT" && target.type !== "range")) target.click();
    }
  }
  poll(pad) {
    const i = this.input;
    if (!pad || pad.connected === false || document.hidden) {
      if (this.connected) { this.clear(); this.last.clear(); }
      this.connected = false;
      return;
    }
    const map = i.settings.hockeyPad || padDefaults;
    const held = new Set(Object.keys(map).filter(key => pressed(pad.buttons[map[key]])));
    const down = key => held.has(key) && !this.last.has(key);
    const axis = n => Number.isFinite(pad.axes[n]) ? pad.axes[n] : 0;
    const x = axis(0), y = axis(1);
    const r = Math.hypot(x, y), strength = Math.max(0, Math.min(1, (r - .15) / .85));
    const neutral = !held.size && !strength && Math.hypot(axis(2), axis(3)) < .35;
    if (!this.connected || this.padIndex !== pad.index) {
      this.clear();
      this.connected = true;
      this.padIndex = pad.index;
      this.last = held;
    }
    if (this.disarm) {
      if (neutral) this.disarm = false;
      this.last = held;
      return;
    }
    if (!i.active()) {
      if (down("pause") && i.hockeyGame() && i.hockeyGame()?.phase !== "finished") i.onPause();
      else if (document.body && [...held].some(down)) this.navigateMenu(key => {
        const action = Object.keys(map).find(k => map[k] === key);
        return down(action);
      });
      this.last = held;
      return;
    }
    if (down("pause")) {
      this.last = held;
      i.onPause();
      return;
    }
    this.move = { x: r ? x / r * strength : 0, y: r ? y / r * strength : 0, sprint: held.has("hustle") };
    if (!neutral) i.setControlMode("keyboard");
    this.sync();
    if (down("pass")) this.action("pass", "pad:pass");
    for (const key of held) {
      if (!["pause", "pass", "hustle"].includes(key) && down(key)) this.action(key, "pad:" + key);
    }
    for (const key of this.last) if (!held.has(key)) this.release(key, "pad:" + key);
    this.last = held;
    this.rightStick(axis(2), axis(3));
  }
}

export const hockeyExtras = ["skills", "modifier", "vision", "icons"];
export function addHockeyTouchButtons(input) {
  const group = document.querySelector?.(".action-controls");
  if (!group) return;
  for (const key of hockeyExtras) {
    const button = document.createElement("button");
    button.id = "hockey-" + key;
    button.type = "button";
    button.className = "hockey-pad-action hockey-only dfe-touch-button";
    button.textContent = key.toUpperCase();
    group.append(button);
    input.bind(button, source => {
      if (!input.hockeyControls()) return;
      const pad = input.hockeyPad;
      if (key === "skills") {
        input.cancelShot();
        input.cancelThrough();
        pad.icons = null;
        pad.pulses.clear();
        pad.layer = !pad.layer;
      } else if (key === "icons" && pad.icons) pad.icons = null;
      else if (pad.layer) pad.action(key, source);
    }, source => input.hockeyPad.pulses.delete(source), source => input.hockeyPad.release(key, source, true));
  }
}
function publish(element, text, description) {
  const label = element.querySelector(".action-label") || element;
  if (label.textContent !== text) label.textContent = text;
  if (element.getAttribute("aria-label") !== description) element.setAttribute("aria-label", description);
}
const quickFaces = ["pass", "shoot", "lob", "through"];
const skillLabels = ["BRACE", "LEGS", "TOE", "SCOOP"];
const checkLabels = ["LIFT", "HIT", "HIP", "PIN"];
const goalieLabels = ["PASS", "BLOCK", "POKE", "COVER"];
const descriptions = {
  BRACE: "Reverse hit", LEGS: "Between the legs shot", TOE: "Toe drag", SCOOP: "Lacrosse shot from close range",
  LIFT: "Stick lift", HIT: "Shoulder check", HIP: "Moving hip check", PIN: "Board pin",
  PASS: "Pass the puck", BLOCK: "Hold for butterfly", POKE: "Poke check", COVER: "Cover the puck",
  CALL: "Call for a pass", SWITCH: "Switch skater", DUMP: "Hold and release for a dump",
  SHOOT: "Hold and release to shoot", SLAP: "Release for slap shot", SAUCER: "Saucer pass",
  FIGHT: "Hold three seconds to fight",
};
export function hockeyHUD(input, game) {
  const pad = input.hockeyPad, p = game.user;
  const seat = game.controllers?.find(s => s.id === game.localControllerId);
  if ($("switch").dataset.label === "CONTAIN") delete $("switch").dataset.label;
  const lock = seat?.mode === "skater" && !p?.keeper;
  const playable = game.canPlayPuck();
  const skills = pad.layer && !p?.keeper && !seat?.benched;
  const icons = pad.iconReady && playable && !p?.keeper ? hockeyIcons(game, p) : null;
  const lockedLabel = seat?.benched ? "RETURN" : "CHANGE";
  $("controls").classList.toggle("show-skills", skills);
  $("controls").classList.toggle("hide-skills", !!p?.keeper || !!seat?.benched);
  $("controls").classList.toggle("on-bench", !!seat?.benched);
  publish($("switch"), skills || p?.keeper ? "PRESS" : lock ? "BURST" : "D LINE",
    skills || p?.keeper ? "Cycle forecheck" : lock ? "Hold to hustle" : "Change defensive pair");
  publish($("sprint"), skills || p?.keeper ? "BREAK" : lock ? lockedLabel : "F LINE",
    skills || p?.keeper ? "Cycle breakout" : lock ? "Change shift" : "Change forward line");
  publish($("hockey-skills"), skills ? "BACK" : "SKILL", skills ? "Return to basic controls" : "Show skill controls");
  publish($("hockey-modifier"), playable ? "DEKE" : "BLOCK", playable ? "Deke" : "Hold to block a shot");
  publish($("hockey-vision"), "VISION", "Face the play");
  if ($("hockey-icons").hidden === playable) $("hockey-icons").hidden = !playable;
  publish($("hockey-icons"), icons ? "CANCEL" : "ICON", icons ? "Cancel icon passing" : "Pick a teammate by number");
  const slap = input.chargeKind === "hockey-shot" && input.chargeStart != null &&
    (game.network ? (p?.shotHold || 0) >= .45 : performance.now() - input.chargeStart >= 450);
  const labels = p?.keeper ? goalieLabels : skills ? (playable ? skillLabels : checkLabels) :
    playable ? ["PASS", slap ? "SLAP" : "SHOOT", "SAUCER", "DUMP"] :
    [lock ? "CALL" : "SWITCH", "HIT", "POKE", "FIGHT"];
  for (let i = 0; i < quickFaces.length; i++) {
    const button = $(quickFaces[i]);
    const letter = face[i].toUpperCase();
    const receiver = icons ? [...icons].find(([, icon]) => icon === letter) : null;
    const label = icons ? receiver ? "#" + game.players[receiver[0]].number : "–" : labels[i];
    publish(button, label, letter + " · " + (icons ? "Pass to " + label : descriptions[label] || label));
    const disabled = !p || p.offIce || seat?.benched || game.phase !== "play" ||
      (p.keeper && (playable ? i === 1 || i === 2 : i === 3)) || (icons && !receiver);
    if (p?.keeper || icons || button.dataset.skillDisabled) {
      button.classList.toggle("unavailable", !!disabled);
      button.setAttribute("aria-disabled", String(!!disabled));
      if (p?.keeper || icons) {
        if (!button.dataset.skillDisabled) button.dataset.skillDisabled = "true";
      } else delete button.dataset.skillDisabled;
    }
  }
  const hint = document.querySelector(".desktop-hint");
  const bind = key => padName(input.settings, key);
  const hints = pad.connected
    ? `${bind("hustle")} hustle · RS ↑ shoot · ${bind("pass")} pass / switch · ${bind("saucer")} sauce / poke · ${bind("defence")} D line · ${bind("forwards")} F line · ${bind("pause")} pause`
    : `WASD skate · ${keyText(input.settings.keys.shoot)} shoot / hit · ${keyText(input.settings.keys.pass)} pass / switch · ${keyText(input.settings.hockeyKeys.defence)} defense · ${keyText(input.settings.hockeyKeys.forwards)} forwards · P pause`;
  const live = p?.keeper
    ? pad.connected ? `${bind("pass")} butterfly / outlet · ${bind("saucer")} poke · ${bind("y")} cover · ${bind("pause")} pause`
      : `${keyText(input.settings.keys.shoot)} butterfly · ${keyText(input.settings.keys.pass)} outlet · ${keyText(input.settings.keys.lob)} poke · P pause`
    : hints;
  if (hint.textContent !== live) hint.textContent = live;
}
