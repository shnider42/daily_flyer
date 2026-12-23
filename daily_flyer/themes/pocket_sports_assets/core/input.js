import { stickInput, protectGameSurface } from "./pgi-controls.js";
import { clamp } from "./math.js";
import { HockeyPad, addHockeyTouchButtons } from "../sports/hockey-controls.js";
import { TouchController } from "../dfe-controls/input.mjs";
// Automatic match stoppages keep input tracking alive; only menus, hiding and
// the end of the match should release held controls.
export function matchControlsActive(game, paused = false, dialogOpen = false) {
  return !!game && !paused && !dialogOpen && game.phase !== "finished";
}
export class Input {
  constructor({
    stick,
    knob,
    shoot,
    pass,
    lob,
    through,
    sprint,
    switcher,
    onAction,
    onPause,
    active,
    settings,
    controlMode = "keyboard",
    onControlMode = () => {},
    autoSprint = () => false,
    canChargeShot = () => true,
    shotContext = () => null,
    footballControls = () => false,
    defending = () => false,
    hockeyControls = () => false,
    hockeyActor = () => null,
    hockeyGame = () => null,
  }) {
    this.stick = stick;
    this.knob = knob;
    this.settings = settings;
    this.keys = new Set();
    this.move = { x: 0, y: 0 };
    this.pointer = null;
    this.stickPointerType = null;
    this.stickTravel = 0;
    this.controlMode = controlMode === "touch" ? "touch" : "keyboard";
    this.onControlMode = onControlMode;
    this.autoSprint = autoSprint;
    this.canChargeShot = canChargeShot;
    this.shotContext = shotContext;
    this.footballControls = footballControls;
    this.defending = defending;
    this.hockeyControls = hockeyControls;
    this.hockeyActor = hockeyActor;
    this.hockeyGame = hockeyGame;
    this.hockeyHold = null;
    this.chargeKind = null;
    this.defensiveHolds = { contain: new Set(), keeperRush: new Set() };
    this.chargeContext = null;
    this.sprinting = false;
    this.chargeStart = null;
    this.chargeToken = null;
    this.chargeSource = null;
    this.bindings = [];
    this.active = active;
    this.onAction = onAction;
    this.onPause = onPause;
    this.touch = new TouchController({
      enabled: () => this.active() && !document.hidden,
    });
    this.hockeyPad = new HockeyPad(this);
    addHockeyTouchButtons(this);
    protectGameSurface(stick);
    [shoot, pass, lob, through, sprint, switcher]
      .filter(Boolean)
      .forEach(protectGameSurface);
    const resetStick = () => {
      this.pointer = null;
      this.stickPointerType = null;
      this.stickTravel = 0;
      this.move = { x: 0, y: 0 };
      stick.classList.remove("held");
      knob.style.transform = "translate(0px,0px)";
    };
    const stickGesture = this.touch.bindGesture(stick, {
      action: "move",
      onStart: (e) => {
        this.pointer = e.pointerId;
        this.stickPointerType = e.pointerType;
        stick.classList.add("held");
        this.moveStick(e);
      },
      onMove: (e) => this.moveStick(e),
      onRelease: resetStick,
      onCancel: resetStick,
    });
    this.bindings.push(stickGesture.cancel);
    this.bind(
      shoot,
      (source) => this.touchFace("b", source, () => this.startCharge(source)),
      (source) => this.releaseCharge(source),
      (source) => this.cancelShot(source),
    );
    this.bind(pass, (source) => this.touchFace("a", source, () => this.faceButton("pass", source)));
    this.bind(lob, (source) => this.touchFace("x", source, () => this.faceButton("lob", source)));
    this.bind(
      through,
      (source) => this.touchFace("y", source, () => this.faceButton("through", source)),
      (source) => this.releaseThrough(source),
      (source) => this.cancelThrough(source),
    );
    this.bind(
      switcher,
      (source) => this.lineButton(false, source),
      (source) => {
        if (this.hockeyControls()) this.sprinting = false;
        this.releaseDefence("contain", source);
      },
    );
    this.bind(
      sprint,
      (source) => this.lineButton(true, source),
      () => { if (!this.hockeyControls() || !this.hockeyGame()) this.sprinting = false; },
    );
    window.addEventListener("keydown", (e) => {
      if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
      if (e.code === "Escape" || e.code === "KeyP") {
        if (!e.repeat) onPause();
        return;
      }
      if (!active()) return;
      const hockeyKey = this.hockeyControls() && Object.keys(settings.hockeyKeys || {}).find(key => settings.hockeyKeys[key] === e.code);
      if (hockeyKey) {
        e.preventDefault();
        if (!e.repeat) {
          this.setControlMode("keyboard");
          this.hockeyPad.action(hockeyKey, "key:" + e.code);
        }
        return;
      }
      const moves = [
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
      ];
      if (
        !moves.includes(e.code) &&
        !Object.values(settings.keys).includes(e.code)
      )
        return;
      e.preventDefault();
      this.setControlMode("keyboard");
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === settings.keys.shoot) this.startCharge("keyboard");
      else if (e.code === settings.keys.pass)
        this.faceButton("pass", "keyboard:pass");
      else if (e.code === settings.keys.lob)
        this.faceButton("lob", "keyboard:lob");
      else if (e.code === settings.keys.through)
        this.faceButton("through", "keyboard:through");
      else if (e.code === settings.keys.switch)
        this.switchButton("keyboard:switch");
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (this.hockeyControls()) {
        const key = Object.keys(settings.hockeyKeys || {}).find(key => settings.hockeyKeys[key] === e.code);
        if (key) this.hockeyPad.release(key, "key:" + e.code);
        if (e.code === settings.keys.shoot) this.hockeyPad.pulses.delete("keyboard");
        if (e.code === settings.keys.through) this.hockeyPad.pulses.delete("keyboard:through");
        this.hockeyPad.pulses.delete("key:" + e.code);
      }
      if (e.code === settings.keys.shoot) this.releaseCharge("keyboard");
      if (e.code === settings.keys.switch)
        this.releaseDefence("contain", "keyboard:switch");
      if (e.code === settings.keys.through)
        this.releaseThrough("keyboard:through");
    });
    window.addEventListener("blur", () => this.clear());
    window.addEventListener("pagehide", () => this.clear());
    window.addEventListener("resize", () => this.clear());
    window.addEventListener("orientationchange", () => this.clear());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.clear();
    });
  }
  pollHockeyPad() {
    if (!this.hockeyControls() && document.body?.dataset.sport !== "hockey") {
      if (this.hockeyPad.connected) this.hockeyPad.poll(null);
      return;
    }
    let pad = null;
    // Browser permissions policy can disable Gamepad in embedded views.
    try { pad = Array.from(navigator.getGamepads?.() || []).find(p => p?.connected !== false && p?.buttons?.length >= 16); } catch {}
    this.hockeyPad.sync();
    this.hockeyPad.poll(pad);
  }
  touchFace(key, source, quick) {
    if (this.hockeyControls() && (this.hockeyPad.layer || this.hockeyPad.goalie || this.hockeyPad.iconReady))
      this.hockeyPad.action(key, source);
    else quick();
  }
  lineButton(forward, source) {
    if (this.hockeyControls() && this.hockeyGame()) {
      const game = this.hockeyGame();
      const seat = game.controllers?.find(s => s.id === game.localControllerId);
      const tactics = this.hockeyPad.layer || this.hockeyPad.goalie;
      if (!forward && !tactics && seat?.mode === "skater") {
        this.sprinting = !seat.benched;
        return;
      }
      this.hockeyPad.action(tactics ? forward ? "breakout" : "forecheck" : forward ? "forwards" : "defence", source);
    } else if (forward) this.sprinting = true;
    else this.switchButton(source);
  }
  bind(el, down, up = () => {}, cancel = up) {
    if (!el) return;
    // The shared owner handles capture and cancellation. Sport-specific charge
    // and possession rules remain attached to the original press source.
    const gesture = this.touch.bindGesture(el, {
      getContext: (e) => Number.isFinite(e.pointerId) && e.type !== "click"
        ? `pointer:${e.pointerId}` : "activation",
      onStart: (e, source) => {
        el.classList.add("held");
        this.notePointer(e);
        down(source);
      },
      onRelease: (_e, source) => {
        this.hockeyPad.pulses.delete(source);
        el.classList.remove("held");
        up(source);
      },
      onCancel: (_e, source) => {
        this.hockeyPad.pulses.delete(source);
        el.classList.remove("held");
        cancel(source);
      },
      assistiveClick: true,
    });
    this.bindings.push(gesture.cancel);
  }
  setControlMode(mode) {
    const next = mode === "touch" ? "touch" : "keyboard";
    if (next === this.controlMode) return;
    this.controlMode = next;
    this.onControlMode(next);
  }
  notePointer(e) {
    if (e.pointerType)
      this.setControlMode(e.pointerType === "touch" ? "touch" : "keyboard");
  }
  moveStick(e) {
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    this.notePointer(e);
    const r = this.stick.getBoundingClientRect(),
      radius = Math.max(1, r.width * 0.34),
      dx = e.clientX - r.left - r.width / 2,
      dy = e.clientY - r.top - r.height / 2;
    // Sprint follows deliberate physical travel, independent of sensitivity.
    this.stickTravel = Math.min(1, Math.hypot(dx, dy) / radius);
    const soccer = this.footballControls();
    const preference = soccer ? this.settings.soccerTouch : this.hockeyControls() ? this.settings.hockeyTouch : null;
    const sensitivity = preference?.sensitivity ?? this.settings.sensitivity;
    const v = stickInput(dx * sensitivity, dy * sensitivity, radius);
    if (soccer || preference) {
      const raw = Number(preference?.moveDeadZone ?? .12);
      const deadZone = Number.isFinite(raw) ? clamp(raw, 0, .4) : .12;
      const length = Math.hypot(dx, dy);
      const travel = Math.min(1, length * sensitivity / radius);
      const amount = Math.max(0, (travel - deadZone) / (1 - deadZone));
      // The physical knob follows the thumb even inside the dead zone. Both
      // sports use their own stored sensitivity and movement dead zone.
      v.x = length ? dx / length * amount : 0;
      v.y = length ? -dy / length * amount : 0;
    }
    this.move = { x: v.x, y: -v.y };
    this.knob.style.transform = `translate(${v.px}px,${v.py}px)`;
  }
  vector() {
    this.syncDefensiveHolds();
    this.syncHockeyHold();
    const pad = this.hockeyPad.move;
    let x =
        this.move.x + pad.x +
        (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) -
        (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0),
      y =
        this.move.y + pad.y +
        (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) -
        (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0);
    const n = Math.max(1, Math.hypot(x, y));
    const vector = {
      x: x / n,
      y: y / n,
      sprint:
        this.sprinting || pad.sprint ||
        this.keys.has(this.settings.keys.sprint) ||
        (this.controlMode === "touch" &&
          this.stickPointerType === "touch" &&
          this.stickTravel >= 0.94 &&
          (this.autoSprint() || (this.hockeyControls() && !!this.hockeyGame() && this.stickTravel >= .99))),
    };
    if (this.footballControls()) {
      vector.contain = this.defensiveHolds.contain.size > 0;
      vector.keeperRush = this.defensiveHolds.keeperRush.size > 0;
      vector.shotHeld = this.chargeSource !== null && this.chargeKind === "shoot";
    }
    if (this.hockeyControls()) {
      vector.shotHeld = this.chargeSource !== null && this.chargeKind === "hockey-shot";
      vector.dumpHeld = this.hockeyHold?.kind === "dump";
      vector.fightHeld = this.hockeyHold?.kind === "fight";
    }
    return vector;
  }
  faceButton(button, source) {
    if (!this.active()) return;
    if (this.hockeyControls()) {
      if (this.hockeyPad.goalie) {
        this.hockeyPad.action({ pass: "a", lob: "x", through: "y" }[button], source);
        return;
      }
      if (button === "pass") this.command("hockey-pass");
      else if (button === "lob")
        this.command(this.canChargeShot() ? "hockey-saucer" : "hockey-poke");
      else if (button === "through") this.startThrough(source);
      return;
    }
    if (!this.footballControls()) {
      if (button === "pass") this.command("pass");
      return;
    }
    // The match resolves A as a pass or a player switch, including restarts.
    if (button === "pass") {
      this.command("pass");
      return;
    }
    if (this.defending()) {
      if (button === "through")
        this.defensiveHolds.keeperRush.add(source);
      else if (button === "lob") this.command("slide");
      return;
    }
    this.command(button);
  }
  switchButton(source) {
    if (!this.active()) return;
    if (this.footballControls()) {
      if (this.defending()) this.defensiveHolds.contain.add(source);
      return;
    }
    this.command("switch");
  }
  releaseDefence(action, source) {
    this.defensiveHolds[action].delete(source);
  }
  startThrough(source) {
    if (this.hockeyHold || !this.active()) return;
    const actor = this.hockeyActor();
    if (actor === null || actor === undefined) return;
    const playable = this.canChargeShot();
    this.hockeyHold = {
      source,
      kind: playable ? "dump" : "fight",
      actor,
      token: this.hockeyPad.token,
      context: playable ? this.shotContext() : null,
      started: performance.now(),
    };
  }
  syncHockeyHold() {
    const hold = this.hockeyHold;
    if (!hold) return;
    if (!this.active() || !this.hockeyControls() || this.hockeyActor() !== hold.actor || this.hockeyPad.token !== hold.token ||
        (hold.kind === "dump"
          ? !this.canChargeShot() || this.shotContext() !== hold.context
          : this.canChargeShot())) this.hockeyHold = null;
  }
  releaseThrough(source) {
    this.releaseDefence("keeperRush", source);
    this.syncHockeyHold();
    const hold = this.hockeyHold;
    if (!hold || hold.source !== source) return;
    this.hockeyHold = null;
    if (hold.kind === "dump") {
      const seconds = Math.max(0, (performance.now() - hold.started) / 1000);
      this.command("hockey-dump", clamp(seconds / 1.4, 0.08, 1), { heldSeconds: seconds });
    }
    // Fights are attempted by the simulation only after three uninterrupted
    // seconds of fightHeld input. A client cannot turn a tap into a fight.
  }
  cancelThrough(source = null) {
    if (source !== null) this.releaseDefence("keeperRush", source);
    if (source === null || this.hockeyHold?.source === source) this.hockeyHold = null;
  }
  hockeyProgress() {
    this.syncHockeyHold();
    const hold = this.hockeyHold;
    if (!hold) return { kind: null, seconds: 0, power: 0 };
    const seconds = Math.max(0, (performance.now() - hold.started) / 1000);
    return { kind: hold.kind, seconds, power: clamp(seconds / (hold.kind === "fight" ? 3 : 1.4), 0, 1) };
  }
  syncDefensiveHolds() {
    // A press belongs to the defensive phase in which it began. A turnover,
    // stoppage or menu cancels it; releasing later must never fire a pass.
    if (!this.active() || !this.footballControls() || !this.defending()) {
      this.defensiveHolds.contain.clear();
      this.defensiveHolds.keeperRush.clear();
    }
  }
  command(name, power, details) {
    if (this.active()) this.onAction(name, this.vector(), power, details);
  }
  startCharge(source = "activation") {
    if (this.hockeyControls() && this.hockeyPad.goalie) return this.hockeyPad.action("b", source);
    if (this.active() && this.chargeSource === null) {
      if (!this.canChargeShot()) {
        this.command(this.hockeyControls() ? "hockey-hit" : "shoot");
        return;
      }
      this.chargeSource = source;
      this.chargeKind = this.hockeyControls() ? "hockey-shot" : "shoot";
      this.chargeContext = this.shotContext();
      if (this.hockeyControls()) this.chargeToken = this.hockeyPad.token;
      this.chargeStart = performance.now();
    }
  }
  syncShotContext() {
    this.syncDefensiveHolds();
    this.syncHockeyHold();
    if (
      this.chargeSource !== null &&
      (!this.canChargeShot() || this.shotContext() !== this.chargeContext ||
        (this.chargeKind === "hockey-shot" && this.chargeToken !== this.hockeyPad.token))
    )
      this.cancelShot();
  }
  releaseCharge(source = "activation") {
    if (this.chargeStart === null || source !== this.chargeSource) return;
    this.syncShotContext();
    if (this.chargeStart === null) return;
    const power = this.power();
    const kind = this.chargeKind;
    const heldSeconds = Math.max(0, (performance.now() - this.chargeStart) / 1000);
    this.cancelShot(source);
    this.command(kind || "shoot", power, kind === "hockey-shot" ? { heldSeconds } : undefined);
  }
  cancelShot(source = null) {
    if (source !== null && source !== this.chargeSource) return;
    this.chargeStart = null;
    this.chargeToken = null;
    this.chargeSource = null;
    this.chargeContext = null;
    this.chargeKind = null;
  }
  power() {
    return this.chargeStart === null
      ? 0
      : clamp((performance.now() - this.chargeStart) / 850, 0.22, 1);
  }
  clear() {
    this.hockeyPad.clear();
    for (const cancel of this.bindings) cancel();
    const stickPointer = this.pointer;
    this.pointer = null;
    if (stickPointer !== null && this.stick.hasPointerCapture?.(stickPointer))
      this.stick.releasePointerCapture(stickPointer);
    this.keys.clear();
    this.move = { x: 0, y: 0 };
    this.stickPointerType = null;
    this.stickTravel = 0;
    this.sprinting = false;
    this.defensiveHolds.contain.clear();
    this.defensiveHolds.keeperRush.clear();
    this.cancelShot();
    this.cancelThrough();
    this.pointer = null;
    this.knob.style.transform = "translate(0px,0px)";
  }
}
