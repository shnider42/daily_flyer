import { MISSIONS, createGame, step as campaignStep, issueOrder as campaignIssueOrder, placePing as campaignPlacePing, requestFieldSupport, getFieldSupportStatus, requestArmorOrder as campaignArmorOrder, requestVehicleAction as campaignVehicleAction, selectSquadMember as campaignSelectMember, getObjective, hasLineOfSight, chooseStoryOption, getStoryInteraction, getStoryLeaderId, getMissionInteraction, getNextCampaignMission, campaignOutcome, normalizeCampaignCarry } from './sim.mjs';
import { ScenarioBuilder, decodeScenario } from './scenario-builder.mjs';
import { createScenarioGame, stepScenario, scenarioView, scenarioCommand, setScenarioHumans, getScenarioInteraction } from './scenario-combat.mjs';
import { createScenarioSpectator, scenarioSpectatorView } from './scenario-spectator.mjs';
import { ScenarioObserver, syncNetworkSpectatorWatch } from './scenario-observer-ui.mjs';
import { initializeScenarioCivilianObserver, setScenarioCivilianInput, scenarioCivilianObserverView } from './scenario-civilian-observer.mjs';
import { battlefieldFilter } from './combat-presentation.mjs';
import { canUseDownedSidearm } from './casualties.mjs';
import { getVehicleCrewStatus } from './vehicle-crew.mjs';
import { tankCapabilities } from './tank-damage.mjs';
import { mountedVehicleControls, vehicleConsoleModel, vehicleStationLabel, vehicleDriveInput, VEHICLE_DIFFICULTY_HELP, AMMO_LABELS, AMMO_HELP } from './vehicle-console.mjs';
import { Renderer } from './renderer.mjs?v=1.35.1';
import { GameAudio } from './audio.mjs';
import { stickVector, touchIntent, touchFireThresholds, TOUCH_AIM_DEAD_ZONE, GroundOrderTap, ThrowableDrag, touchGroundAction, thumbOrigin, thumbDisplayOrigin } from './touch-input.mjs?v=1.35.1';
import { touchControlLayout } from './touch-layout.mjs?v=1.35.1';
import { CoopClient } from './coop-client.mjs';
import { coopServerURL } from './network-config.mjs';
import { clientToCanvasPoint, DesktopWheelZoom } from './desktop-input.mjs?v=1.35.1';
import { equipmentFor, normalizeEquipment, EquipmentSelection, EquipmentWheelSteps } from './equipment.mjs?v=1.35.1';
import { createDefaults, normalizePreferences, renderDensity } from './settings.mjs?v=1.35.1';
import { FramePacer, FrameMeter } from './performance.mjs';
import { buildingAt } from './building-geometry.mjs';
import { roleProfile, SQUAD_ROLES, DEFAULT_SQUAD_ROLES, normalizeSquadRoles, canObserve, canUseNightVision, observationBlocksFire, isSquadCommander } from './squad-roles.mjs';
import { normalizeScopeZoom, scopeStatus } from './specialist-optics.mjs';
import { HAND_GRENADES, flashIntensity } from './hand-grenades.mjs';
import { eventToken, bindingLabel, actionLabel, actionsForToken, actionHeld } from './control-bindings.mjs?v=1.35.1';
import { ControlsEditor } from './controls-editor.mjs?v=1.35.1';
import { GuidanceSession, guidanceDescription, explainObjective, contextualGuidance, tankConditionGuidance } from './guidance.mjs';

const $ = (id) => document.getElementById(id);
const canvas = $('world');
const renderer = new Renderer(canvas);
const audio = new GameAudio();
const STORAGE = 'dfe-chalk-v1';
const OPERATION_STORAGE = 'dfe-chalk-operation-v1';
const GUIDANCE_STORAGE = 'dfe-chalk-guidance-v1';
const defaults = createDefaults({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
let preferences = normalizePreferences({}, defaults);
try { preferences = normalizePreferences(JSON.parse(localStorage.getItem(STORAGE) || '{}'), defaults); } catch { /* Gameplay works when storage is unavailable. */ }
let savedGuidance = {};
try { savedGuidance = JSON.parse(localStorage.getItem(GUIDANCE_STORAGE) || '{}'); } catch {}
const guidanceSession = new GuidanceSession(savedGuidance);
let savedGuidanceKey = JSON.stringify(guidanceSession.snapshot());
let tutorialRequested = false;
let tutorialManual = false;
let controlsEditor;
const framePacer = new FramePacer();
const frameMeter = new FrameMeter();

const touchQuery = matchMedia('(pointer: coarse)');
let touch = preferences.touchControls ?? (touchQuery.matches || navigator.maxTouchPoints > 0);
const squadRosterHome = $('squadRoster').parentElement;
const vehicleCrewHome = $('vehicleCrew').parentElement;
const desktopHudPanels = [...document.querySelectorAll('.topbar, .objective-panel, .story-radio, .squad-status-stack, .orders, .weapon-panel, .context-hint, .performance-stats')];
let desktopHudBounds = [];
let desktopHudPointer = null;
let desktopHudActive = false;
let selectedMission = 0;
let operationPlan = null;
let missionCarry = null;
try {
  const saved = JSON.parse(localStorage.getItem(OPERATION_STORAGE) || 'null');
  if (saved && Number.isInteger(saved.nextMission) && saved.nextMission > 0 && saved.nextMission < MISSIONS.length && saved.carry && typeof saved.carry === 'object') {
    const carry = normalizeCampaignCarry(saved.carry);
    if (carry && getNextCampaignMission(carry.fromMission) === saved.nextMission) { operationPlan = { nextMission: saved.nextMission, carry }; selectedMission = saved.nextMission; }
  }
} catch { /* A fresh mission remains available without saved operation data. */ }
let game = null;
let soloScenario = null;
let spectatorWatch = null;
let spectatorUI = null;
let spectatorClean = false;
let civilianRunPointer = null;
let scenarioBuilder = null;
let pendingScenario = null;
let pendingCallin = null;
let menuScene = createGame({ mission: 1, role: 'leader', difficulty: 'story', seed: 19931003 });
let mode = 'menu';
let paused = false;
let showMap = false;
let placingOrder = false;
let placingPing = false;
let supportRequest = null;
let accumulator = 0;
let hudTimer = 0;
let lastRadio = '';
let toastTimer;
let previousDialogFocus = null;
let safeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
let desktopObstacles = [];
let desktopObstacleKey = '';
let viewportSize = '';
let canvasRect = null;
let statsAt = 0;
let statsMode = '';
let squadRowsKey = '';
let squadRows = [];
let interiorNotice = { scene: '', id: '', at: 0 };
let touchAim = null;
let interactionPointer = null;
let gearOpen = false;
let crewPanelOpen = true;
let crewRegroupMode = false;
let vehicleActionPending = false;
let vehicleTransition = null;
let vehicleTransitionCheck = null;
let vehicleWeaponState = null;
let vehicleSystemPending = false;
let objectiveExpanded = false;
let observing = false;
let scopeZoom = 2;
let scopeInputEpoch = 0;
let nightVision = false;
let touchRocketLatched = false;
let quickOrder = null;
let storyDecisionId = '';
let storyCardOpen = false;
let storyRenderKey = '';
const groundOrderTap = new GroundOrderTap();
const throwableDrag = new ThrowableDrag();
const throwableTypes = ['frag', 'flashbang', 'smoke'];
const throwableLabels = { frag: 'Frag', flashbang: 'Flash', smoke: 'Smoke' };
let selectedThrowable = 'frag';
let dragThrowable = 'frag';
let throwAim = null;
let coop = null;
let onlineEpoch = null;
let onlineRole = null;
let lastOnlineCivilian = null;
let onlineConnection = 'idle';
let coopDialogMode = 'create';
let coopBusy = false;
let coopCommandEpoch = null;
let soldierSelectionPending = false;
let soldierSelectionCheck = null;
let lastRoomRoster = '';
const neutralInput = () => ({ vehicleThrottle:0,vehicleSteer:0,moveX:0,moveY:0,aimX:null,aimY:null,fire:false,interact:false,reload:false,smoke:false,grenade:false,rocket:false,frag:false,flashbang:false,observe:false,scopeZoom:2,nightVision:false,sprint:false });
const online = () => !!coop?.active || !!game?.coop;
const keys = new Set();
const pointer = { x: 0, y: 0, valid: false, fire: false };
const desktopWheelZoom = new DesktopWheelZoom();
const equipmentSelection = new EquipmentSelection();
const equipmentWheelSteps = new EquipmentWheelSteps();
const scopeWheelSteps = new EquipmentWheelSteps();
let equippedItem = 'primary';
let equipmentOwnerKey = '';
let equipmentFireBlocked = false;
const equipmentBlockedFireTokens = new Set();
let equipmentWasObserving = false;
let equipmentUiKey = '';
let equipmentPanelSize = { width: 432, height: 244 };
let cameraZoomSaveTimer = null;
let desktopPointerId = null;
const touchInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, aimStrength: 0, wasFiring: false, interact: false };
const actions = { reload: false, smoke: false, grenade: false, rocket: false, frag: false, flashbang: false };
const activeSticks = new Map();
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const player = () => game?.civilianObserverView ? null : game?.squad.find(s => s.id === game.playerId);
const held = action => actionHeld(action, keys, preferences.keyBindings);
const bind = action => { const token = preferences.keyBindings[action]?.find(Boolean); return token ? bindingLabel(token) : action === 'pause' ? 'Esc' : 'Unbound'; };
const orderConfirmButton = () => [0, 2, 1].find(button => !actionsForToken(`Mouse${button}`, preferences.keyBindings).includes('ping'));
const clock = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const scenarioSettings = () => game?.scenarioConfig || game?.scenario?.config || soloScenario?.config || null;
const isSpectating = () => !!game?.scenario && (game.networkObserver === true && (game.participantRole === 'civilian' && game.civilianObserverView === true || game.participantRole === 'spectator' && game.spectatorView === true && game.spectatorOmniscient === true) || !game.coop && scenarioSettings()?.playMode === 'spectate');
const isCivilianObserving = () => isSpectating() && game?.civilianObserverView === true;
const isFreeSpectating = () => isSpectating() && !isCivilianObserving();
const scenarioTacticLabels = Object.freeze({advance:'Advancing',cover:'Taking cover',pinned:'Pinned down',overwatch:'Covering',flank:'Flanking',search:'Checking contact',reload:'Reloading in cover',recover:'Helping wounded',drag:'Dragging casualty',withdraw:'Falling back',hold:'Holding position',regroup:'Regrouping'});
const scenarioRouteLabels = Object.freeze({direct:'Direct',cautious:'Cautious',wide:'Wide'});
function refreshScenarioView(actorId = game?.playerId) {
  if (!soloScenario) return;
  const config = soloScenario.config || soloScenario.scenarioConfig;
  let view = config.playMode === 'spectate' && spectatorWatch
    ? scenarioSpectatorView(soloScenario, spectatorWatch)
    : scenarioView(soloScenario, config.team, actorId);
  if (!view) return;
  const previousCivilian = game?.civilianObserver;
  if (config.playMode === 'spectate' && config.observerMode === 'civilian') {
    view = scenarioCivilianObserverView(soloScenario, view) || view;
  }
  view.coop=false;
  // Observer projections deliberately remove information. Replacing the view
  // prevents a previous omniscient roster/contact from surviving a filter.
  if (config.playMode === 'spectate' || !game?.scenario) game = view;
  else Object.assign(game, view);
  if (previousCivilian && !game.civilianObserverView) {
    clearInput(); showMap = false;
    spectatorWatch.speed = 1; spectatorWatch.battlePaused = false;
    spectatorWatch.notice = 'The civilian has died. The battle continues in free-camera mode.';
    if (spectatorUI) spectatorUI.camera = { mode: 'free', x: previousCivilian.x, y: previousCivilian.y, zoom: .85, targetId: null };
    syncCombatPresentation(); syncControlHints(); measureSafeInsets();
  }
}
function dispatchScenarioAction(command, actorId = game?.playerId) {
  if (!soloScenario || isSpectating()) return {ok:false,reason:'This battle is being observed.'};
  const result = scenarioCommand(soloScenario, actorId, command);
  refreshScenarioView(actorId);
  return result;
}
function step(state, input, dt) {
  if (!state?.scenario || !soloScenario) return campaignStep(state,input,dt);
  const actorId=state.playerId;
  if (isCivilianObserving()) setScenarioCivilianInput(soloScenario,input);
  stepScenario(soloScenario,isSpectating()?{}:{[actorId]:input},dt);
  refreshScenarioView(actorId);
}
function issueOrder(state,type,point) {
  if(!state?.scenario)return campaignIssueOrder(state,type,point);
  return dispatchScenarioAction({type:'order',order:type,point}).ok;
}
function placePing(state,point) {
  if(!state?.scenario)return campaignPlacePing(state,point);
  return dispatchScenarioAction({type:'tactical_ping',point}).ok;
}
function requestArmorOrder(state,order,actorId=state.playerId) {
  if(!state?.scenario)return campaignArmorOrder(state,order,actorId);
  return dispatchScenarioAction({type:'armor_order',order},actorId).ok;
}
function requestVehicleAction(state,actorId,payload) {
  if(!state?.scenario)return campaignVehicleAction(state,actorId,payload);
  return dispatchScenarioAction({type:'vehicle_action',...payload},actorId);
}
function selectSquadMember(state,actorId) {
  if(!state?.scenario)return campaignSelectMember(state,actorId);
  const actor=state.squad.find(a=>a.id===actorId);
  if(!actor?.alive||actor.downed||!soloScenario)return false;
  setScenarioHumans(soloScenario,isSpectating()?[]:[actorId]);
  refreshScenarioView(actorId);return true;
}

function save() { try { localStorage.setItem(STORAGE, JSON.stringify(preferences)); } catch { /* Gameplay works without persistent storage. */ } }
function flushCameraZoomSave() {
  if (cameraZoomSaveTimer === null) return;
  clearTimeout(cameraZoomSaveTimer); cameraZoomSaveTimer = null;
  save();
}
function setDesktopCameraZoom(value) {
  preferences.cameraZoom = value;
  $('cameraZoom').value = String(value);
  text('cameraZoomValue', `${Math.round(value * 100)}%`);
  // A wheel burst only changes the camera. Avoid rebuilding settings, audio,
  // loadouts and HUD geometry, or writing storage on every trackpad event.
  clearTimeout(cameraZoomSaveTimer);
  cameraZoomSaveTimer = setTimeout(flushCameraZoomSave, 250);
}
function saveOperation() { try { if (operationPlan) localStorage.setItem(OPERATION_STORAGE, JSON.stringify(operationPlan)); else localStorage.removeItem(OPERATION_STORAGE); } catch { /* Continue works for this session even without storage. */ } }
function text(id, value) { const node = typeof id === 'string' ? $(id) : id, content = String(value ?? ''); if (node && node.textContent !== content) node.textContent = content; }
function attr(node, name, value) { value = String(value); if (node.getAttribute(name) !== value) node.setAttribute(name, value); }
function style(node, name, value) { if (node.style[name] !== value) node.style[name] = value; }
function flag(node, name, enabled) { if (node.classList.contains(name) !== !!enabled) node.classList.toggle(name, !!enabled); }
function updateDesktopHudHover() {
  for (const panel of desktopHudPanels) {
    const r = desktopHudBounds.find(entry => entry.panel === panel)?.rect;
    const over = desktopHudActive && desktopHudPointer && r &&
      desktopHudPointer.x >= r.left && desktopHudPointer.x <= r.right &&
      desktopHudPointer.y >= r.top && desktopHudPointer.y <= r.bottom;
    flag(panel, 'hud-hover', over);
  }
}
function syncDesktopHud() {
  const active = !touch && mode === 'playing' && !paused && !showMap &&
    !$('hud').hidden && $('coopOverlay').hidden && !document.querySelector('dialog[open]');
  if (active === desktopHudActive) return;
  desktopHudActive = active;
  flag(document.body, 'field-hud', active);
  updateDesktopHudHover();
}
// Passive HUD space still belongs to the battlefield. Detect hover from the
// measured rectangles instead of adding invisible input-blocking surfaces.
document.addEventListener('pointermove', event => {
  desktopHudPointer = event.pointerType === 'touch' ? null : { x: event.clientX, y: event.clientY };
  updateDesktopHudHover();
}, { passive: true });
function clearDesktopHudPointer() { desktopHudPointer = null; updateDesktopHudHover(); }
document.documentElement.addEventListener('pointerleave', clearDesktopHudPointer);
window.addEventListener('blur', clearDesktopHudPointer);
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 3400); }
function syncTouchLayout(rect) {
  if (!touch) return 'desktop';
  const padding = getComputedStyle($('touchControls'));
  const landscape = rect.width > rect.height && rect.height <= 600;
  const layout = touchControlLayout({ width: rect.width, height: rect.height,
    moveScale: preferences.touchMoveSize, aimScale: preferences.touchAimSize, landscape,
    aimStatusHeight: document.querySelector('.weapon-panel')?.getBoundingClientRect().height || 70,
    left: parseFloat(padding.paddingLeft) || 8, right: parseFloat(padding.paddingRight) || 8,
    bottom: parseFloat(padding.paddingBottom) || 14 });
  const values = {
    '--move-stick-size': layout.move.size, '--aim-stick-size': layout.aim.size,
    '--move-knob-size': layout.move.knob, '--aim-knob-size': layout.aim.knob,
    '--move-pad-width': layout.move.padWidth, '--move-pad-height': layout.move.padHeight,
    '--aim-pad-width': layout.aim.padWidth, '--aim-pad-height': layout.aim.padHeight,
    '--move-pad-left': layout.move.left, '--aim-pad-right': layout.aim.right, '--stick-bottom': layout.move.bottom,
    '--dock-left': layout.dock.left, '--dock-bottom': layout.dock.bottom, '--dock-width': layout.dock.width,
    '--move-actions-left': layout.moveActions.left, '--move-actions-bottom': layout.moveActions.bottom,
    '--aim-status-right': layout.aimStatus.right, '--aim-status-bottom': layout.aimStatus.bottom,
    '--assist-left': layout.assist.left, '--assist-bottom': layout.assist.bottom, '--assist-width': layout.assist.width,
    '--tray-left': layout.tray.left, '--tray-width': layout.tray.width, '--tray-bottom': layout.tray.bottom,
    '--tray-max-height': layout.tray.maxHeight, '--resolved-control-height': layout.controlHeight,
    '--mobile-stick-height': Math.max(layout.move.padHeight, layout.aim.padHeight), '--touch-height': layout.controlHeight,
  };
  for (const [key, value] of Object.entries(values)) {
    const px = `${value}px`;
    if (document.body.style.getPropertyValue(key) !== px) document.body.style.setProperty(key, px);
  }
  return JSON.stringify(values);
}
function syncSquadRoster() {
  const host = touch ? $('touchSquadRosterHost') : squadRosterHome;
  if ($('squadRoster').parentElement !== host) host.appendChild($('squadRoster'));
}
function fit() {
  document.body.classList.toggle('touch', touch && mode !== 'menu');
  syncSquadRoster();
  const rect = $('battlefield').getBoundingClientRect();
  const size = `${Math.round(rect.width)}:${Math.round(rect.height)}:${touch}:${syncTouchLayout(rect)}`;
  if (viewportSize && size !== viewportSize) clearInput();
  viewportSize = size;
  renderer.resize(rect.width, rect.height, renderDensity(rect.width, rect.height, devicePixelRatio || 1, preferences.renderScale, preferences.graphicsQuality));
  const bounds = canvas.getBoundingClientRect();
  canvasRect = { left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height };
  text('renderInfo', `Canvas 2D · ${canvas.width} × ${canvas.height} render pixels · ${renderer.width} × ${renderer.height} viewport`);
  measureSafeInsets();
}
function measureSafeInsets() {
  desktopHudBounds = [];
  if (isSpectating() && mode === 'playing' && (spectatorClean || isCivilianObserving())) {
    const bounds = canvas.getBoundingClientRect();
    const controls = isCivilianObserving() && touch && !spectatorClean
      ? [$('civilianMoveStick'), $('civilianRun')].map(el => el.getBoundingClientRect()).filter(rect => rect.width && rect.height) : [];
    safeInsets = { top: 0, right: 0, left: 0, bottom: controls.length ? Math.max(...controls.map(rect => bounds.bottom - rect.top + 10)) : 0 };
    desktopObstacles = []; desktopObstacleKey = ''; updateDesktopHudHover();
    return;
  }
  if (isSpectating() && mode === 'playing') {
    const bounds = canvas.getBoundingClientRect();
    const top = document.querySelector('.topbar').getBoundingClientRect();
    const dock = $('scenarioSpectator')?.getBoundingClientRect();
    safeInsets = { top: Math.max(0, top.bottom - bounds.top + 10), right: 12, left: 12,
      bottom: dock?.height ? Math.max(0, bounds.bottom - dock.top + 12) : 24 };
    desktopObstacles = []; desktopObstacleKey = ''; updateDesktopHudHover();
    return;
  }
  if (!touch && mode === 'playing' && !$('hud').hidden && renderer.width > 700 && !showMap) {
    const stack = document.querySelector('.squad-status-stack');
    const orders = document.querySelector('.orders');
    const weapon = document.querySelector('.weapon-panel');
    const objective = document.querySelector('.objective-panel');
    // Keep the saved size, but fit enlarged panels to this viewport. The two
    // lower corners and the left column need separate horizontal/vertical room.
    const horizontalFit = (renderer.width - 60) / Math.max(1, Math.max(stack.offsetWidth, orders.offsetWidth) + weapon.offsetWidth);
    const verticalFit = (renderer.height - 150) / Math.max(1, objective.offsetHeight + stack.offsetHeight + orders.offsetHeight);
    const fittedScale = Math.max(.65, Math.min(preferences.hudScale, horizontalFit, verticalFit));
    const scaleValue=String(Math.round(fittedScale * 1000) / 1000);
    if(document.documentElement.style.getPropertyValue('--hud-scale')!==scaleValue)document.documentElement.style.setProperty('--hud-scale',scaleValue);
  } else if (touch && mode === 'playing') {
    // Scope power, flash status and larger text change the weapon panel's real
    // height. Reserve that space without resetting either held thumb.
    syncTouchLayout(canvas.getBoundingClientRect());
  }
  const objectiveBounds = document.querySelector('.objective-panel').getBoundingClientRect();
  const topbarBounds = document.querySelector('.topbar').getBoundingClientRect();
  const nextStoryTop = `${Math.round((touch ? objectiveBounds.bottom : topbarBounds.bottom) - (canvasRect?.top || 0) + 16)}px`;
  if ($('hud').style.getPropertyValue('--story-top') !== nextStoryTop) $('hud').style.setProperty('--story-top', nextStoryTop);
  if (!touch || mode === 'menu') {
    safeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
    const next = [];
    if (!touch && mode === 'playing' && !$('hud').hidden) {
      const origin = canvasRect || { left: 0, top: 0 };
      const orderBounds = document.querySelector('.orders').getBoundingClientRect();
      const weaponBounds = document.querySelector('.weapon-panel').getBoundingClientRect();
      style($('storyCard'), 'maxHeight', `${Math.max(120, Math.min(380, weaponBounds.top - topbarBounds.bottom - 80))}px`);
      const stack = document.querySelector('.squad-status-stack');
      // Text can grow with guidance, bindings and the size slider. Anchor these
      // panels to their actual edges instead of assuming a fixed line count.
      if (orderBounds.height && !showMap) style(stack, 'bottom', `${Math.max(0, renderer.height - (orderBounds.top - origin.top) + 12)}px`);
      const stackBounds = stack.getBoundingClientRect();
      const gapLeft = Math.max(orderBounds.right, stackBounds.right) + 16;
      const gapRight = weaponBounds.left - 16;
      const hint = $('contextHint');
      if (gapRight - gapLeft >= 190) {
        style(hint, 'left', `${(gapLeft + gapRight) / 2 - origin.left}px`);
        style(hint, 'maxWidth', `${Math.min(450, gapRight-gapLeft)}px`);
      } else { style(hint, 'left', '50%'); style(hint, 'maxWidth', '280px'); }
      for (const el of [...desktopHudPanels, $('guidanceCoach')]) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height) {
          if (desktopHudPanels.includes(el)) desktopHudBounds.push({ panel: el, rect: r });
          if (el !== $('performanceStats')) next.push({ left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top });
        }
      }
    }
    const key = JSON.stringify(next);
    if (key !== desktopObstacleKey) { desktopObstacleKey = key; desktopObstacles = next; }
    updateDesktopHudHover();
    return;
  }
  desktopObstacles = []; desktopObstacleKey = '';
  updateDesktopHudHover();
  // Desktop's measured inline position must not override the touch stylesheet
  // after switching controls on a convertible device or in Settings.
  style($('contextHint'), 'left', ''); style($('contextHint'), 'maxWidth', '');
  const rect = canvas.getBoundingClientRect();
  const controlsRect = $('touchControls').getBoundingClientRect();
  // Only persistent controls determine the follow center. Short radio updates
  // and hints are local obstacles, so their expiry cannot shift the whole map.
  const topElements = showMap ? [document.querySelector('.topbar'), ...(placingOrder || placingPing ? [$('orderHint'), $('cancelOrder')] : [])] : [document.querySelector('.topbar'), document.querySelector('.objective-panel'), $('storyRadio')];
  const top = Math.max(...topElements.map(el => el?.getBoundingClientRect().bottom || rect.top)) - rect.top + 10;
  const lowerControls = [document.querySelector('.weapon-panel'), $('touchReload'), $('touchRegroup')]
    .map(el => el?.getBoundingClientRect()).filter(bounds => bounds?.width && bounds.height);
  const controlsTop = Math.min(controlsRect.top, ...lowerControls.map(bounds => bounds.top));
  const obstacles = showMap ? [] : [$('radio'), $('contextHint'), $('touchInteract')].filter(el => el && getComputedStyle(el).visibility !== 'hidden')
    .map(el => el.getBoundingClientRect()).filter(bounds => bounds.width && bounds.height)
    .map(bounds => ({ left: bounds.left - rect.left, top: bounds.top - rect.top, right: bounds.right - rect.left, bottom: bounds.bottom - rect.top }));
  safeInsets = { top: Math.min(rect.height * .43, top), right: 20, bottom: showMap ? 58 : Math.min(rect.height * .43, rect.bottom - controlsTop + 10), left: 20, obstacles };
}
new ResizeObserver(fit).observe($('battlefield'));
window.addEventListener('resize', fit);
touchQuery.addEventListener('change', () => { clearInput(); touch = preferences.touchControls ?? (touchQuery.matches || navigator.maxTouchPoints > 0); $('touchControls').hidden = !touch || mode === 'menu'; fit(); soundUI(); });

function menuSoundLabel() {
  text('menuSound', !preferences.sound ? 'Sound off' : audio.context?.state === 'running' ? 'Sound on' : 'Enable sound');
}
function soundUI() {
  menuSoundLabel();
  $('soundToggle').checked = preferences.sound;
  $('motionToggle').checked = preferences.reducedMotion;
  $('touchToggle').checked = touch;
  audio.setEnabled(preferences.sound);
  audio.setLevels({ master: preferences.masterVolume, effects: preferences.effectsVolume, nearGunfire: preferences.nearGunfireVolume, armor: preferences.armorVolume, ambience: preferences.ambienceVolume, distress: preferences.distressVolume, reflections: preferences.reflectionsVolume, squad: preferences.squadVoiceVolume, ringing: preferences.flashRingingVolume });
}
function wakeAudio(event) {
  if (!preferences.sound || event?.target?.closest?.('#menuSound') || audio.context?.state === 'running') return;
  void audio.unlock().then(menuSoundLabel);
}
document.addEventListener('pointerdown', wakeAudio, { passive: true });
document.addEventListener('keydown', wakeAudio);

function syncSettings() {
  for (const field of document.querySelectorAll('[data-setting]')) {
    const value = field.dataset.setting === 'touchControls' ? touch : preferences[field.dataset.setting];
    if (field.type === 'checkbox') field.checked = !!value;
    else field.value = String(value);
    if (field.type === 'range') {
      const label = field.dataset.setting === 'scopeSmoothing' ? Number(value) === 0 ? 'Off' : `${Math.round(Number(value) * 1000)} ms`
        : field.dataset.setting === 'scopeDistance' ? `${Math.round(Number(value) / 8)} m`
        : field.id === 'cameraLookahead' && !Number(value) ? 'Off'
        : `${Math.round(Number(value) * 100)}%${field.id === 'fogDensity' && Number(value) === .25 ? ' · Original' : ''}`;
      text(`${field.id}Value`, label);
    }
  }
  $('guidance').value = preferences.guidance;
  controlsEditor?.sync();
}
function applySettings(key) {
  if (!key || key === 'touchControls') {
    const next = preferences.touchControls ?? (touchQuery.matches || navigator.maxTouchPoints > 0);
    if (next !== touch) { clearInput(); closeOrders(); touch = next; }
    $('touchControls').hidden = !touch || mode === 'menu';
  }
  document.body.dataset.hudDetail = preferences.hudDetail;
  document.body.dataset.mobileHudDetail = preferences.mobileHudDetail;
  document.body.dataset.guidance = preferences.guidance;
  document.body.dataset.reducedMotion = String(preferences.reducedMotion);
  text('guidanceSummary', guidanceDescription(preferences.guidance));
  text('hudGuidance', `${preferences.guidance[0].toUpperCase() + preferences.guidance.slice(1)} help`);
  syncControlHints();
  document.documentElement.style.setProperty('--hud-scale', String(preferences.hudScale));
  document.documentElement.style.setProperty('--mobile-hud-scale', String(preferences.mobileHudScale));
  document.documentElement.style.setProperty('--combat-hud-opacity', String(preferences.combatHudOpacity));
  style(canvas, 'filter', battlefieldFilter(preferences, game, { menu: mode === 'menu' }));
  const { start: fireThreshold } = touchFireThresholds(preferences.touchFireThreshold);
  $('aimStick').style.setProperty('--fire-threshold', String(fireThreshold));
  $('aimStick').style.setProperty('--fire-boundary-size', `${68 * (fireThreshold - TOUCH_AIM_DEAD_ZONE) / (1 - TOUCH_AIM_DEAD_ZONE)}%`);
  $('performanceStats').hidden = !preferences.showFPS;
  soundUI(); syncSettings(); renderLoadouts('solo', preferences.squadRoles, true);
  if (!key || ['graphicsQuality','renderScale','hudScale','hudDetail','mobileHudScale','mobileHudDetail','touchControls','touchMoveSize','touchAimSize','guidance'].includes(key)) fit();
  if (!key || ['graphicsQuality','renderScale','frameLimit'].includes(key)) { framePacer.reset(); frameMeter.reset(); }
  if (game) {
    if (['guidance','touchControls'].includes(key) && preferences.guidance === 'simple' && !touch && !guidanceSession.active) guidanceSession.start({ role: game.role });
    if (!key || ['guidance','keyBindings','touchControls'].includes(key)) updateOrders();
    updateHUD();
  }
}
function changeSetting(key, value) {
  if (['keyBindings','touchFireThreshold','touchMoveSize','touchAimSize'].includes(key)) { clearInput(); storyRenderKey = ''; }
  if (key === 'guidance') tutorialManual = false;
  preferences = normalizePreferences({ ...preferences, [key]: value }, defaults);
  applySettings(key); save();
}
function desktopControlHint(p = player()) {
  const movement = ['moveUp','moveLeft','moveDown','moveRight'].map(bind).join(' ');
  const stations = `${bind('crewDriver')} driver · ${bind('crewGunner')} gunner · ${bind('crewInteract')} dismount · ${bind('crewPanel')} crew`;
  const mountedWeapon = game?.vehicles.find(vehicle => vehicle.id === p?.vehicleId)?.kind === 'tank' ? 'cannon' : 'mounted MG';
  const operation = p?.vehicleId && mountedVehicleControls(game, p);
  if (operation?.vehicle?.operation) {
    const manual = operation.vehicle.operation.difficulty === 'hardcore';
    const drive = operation.canDrive ? `${bind('moveUp')} throttle · ${bind('moveDown')} brake / reverse · ${bind('moveLeft')}/${bind('moveRight')} hull turn${manual ? ` · ${bind('vehicleEngine')} engine · ${bind('vehicleGearDown')}/${bind('vehicleGearUp')} gears` : ''}` : '';
    const fire = operation.canFire ? `Mouse aim · ${bind('fire')} fire · ${bind('reload')} load · ${bind('vehicleAmmo')} shell` : operation.canSpot ? `Mouse: look · ${bind('ping')} ping bearing` : 'Passenger · wait for a safe stop';
    return [drive, fire, `${bind('crewPanel')} crew · ${bind('crewInteract')} dismount`].filter(Boolean).join(' · ');
  }
  if (p?.vehicleId) return p.vehicleSeat === 'driver'
    ? `${movement} steer · Release movement: brake · Pull behind hull: reverse · ${stations} · ${bind('pause')} menu`
    : `Mouse aim · ${bind('fire')} ${mountedWeapon} · ${stations} · ${bind('crewHold')} AI driver hold / resume · ${bind('pause')} menu`;
  return `${movement} move · ${bind('fire')} fire / use · Hold ${bind('equipmentSelect')} + wheel: equipment · Wheel: zoom / scope power · ${bind('interact')} help · ${bind('map')} map · ${bind('pause')} menu`;
}
function syncControlHints() {
  for (const node of document.querySelectorAll('[data-control]')) text(node, bind(node.dataset.control));
  const movement = ['moveUp','moveLeft','moveDown','moveRight'].map(bind).join(' ');
  text('desktopHint', desktopControlHint());
  attr(canvas, 'aria-label', isSpectating() ? `Battle observer. Drag or use ${movement} to pan. Pinch or scroll to zoom. Select Units to follow a soldier or vehicle on either team. ${bind('map')} opens the map. ${game?.coop ? 'The online battle continues while you view it or open menus.' : 'Pause battle freezes the battle while keeping the camera available.'} Escape closes the list or map, then opens the menu.` : `Battlefield. Move with ${movement}. Aim with the mouse. Scroll up to zoom in on your soldier; scroll down to zoom out. Hold ${bind('equipmentSelect')} and scroll to select carried equipment; release to equip it. ${bind('fire')} fires or uses the equipped item; ${bind('interact')} helps. ${bind('ping')} places a marker without moving the squad. Escape cancels equipment selection or opens the mission menu.`);
  attr($('mapToggle'), 'title', `Map (${actionLabel('map', preferences.keyBindings)})`);
  attr($('pauseButton'), 'title', `Mission menu (${actionLabel('pause', preferences.keyBindings)})`);
  syncMapControlHints();
  text('soloSwitchHint', touch ? 'Tap an available soldier below, or open Squad / Radio during play to switch.' : `${bind('soldier1')} Hale · ${bind('soldier2')} Mercer · ${bind('soldier3')} Ames · ${bind('soldier4')} Webb. Switch on foot or while mounted; AI takes over the soldier you leave.`);
  controlsEditor?.sync();
  if (isCivilianObserving()) attr(canvas, 'aria-label', `Civilian observer. Move with ${movement} or the left thumbstick. Hold ${bind('sprint')} or Run to run. You have no weapon or orders. Sight and sound come from this civilian. Escape or Menu opens settings. Hide UI removes the controls; Show UI restores them. If you die, the battle continues in free-camera mode.`);
}
function persistGuidance() {
  const value = JSON.stringify(guidanceSession.snapshot());
  if (value === savedGuidanceKey) return;
  savedGuidanceKey = value;
  try { localStorage.setItem(GUIDANCE_STORAGE, value); } catch {}
}
function startGuidance() {
  if (!game || touch) return;
  if (tutorialRequested) { guidanceSession.replay({ role: game.role }); tutorialManual = true; tutorialRequested = false; }
  else if (preferences.guidance === 'simple') guidanceSession.start({ role: game.role });
  updateGuidance(); measureSafeInsets();
}
function updateGuidance() {
  const visible = mode === 'playing' && !paused && !touch && !isSpectating() && !document.querySelector('dialog[open]') &&
    !game?.story?.activeDecision && preferences.guidance !== 'expert' && (preferences.guidance === 'simple' || tutorialManual);
  if (visible) guidanceSession.observe({ player: player(), showMap, canAct: canAct() });
  const card = visible ? guidanceSession.view({ bind, objective: game && getObjective(game), guidance: preferences.guidance }) : null;
  $('guidanceCoach').hidden = !card;
  flag(document.body, 'coaching', !!card);
  document.body.dataset.coachFocus = card?.focus || '';
  if (card) {
    attr($('guidanceCoach'), 'data-step', card.id);
    text('coachProgress', `GETTING STARTED · ${card.index} / ${card.total}`);
    text('coachTitle', card.title); text('coachBody', card.body); text('coachTask', card.task);
    $('coachBack').disabled = !card.canBack;
    text('coachNext', card.final ? 'Ready to go' : 'Skip step');
  }
  persistGuidance();
}
function recordGuidance(action, evidence) {
  if (mode !== 'playing' || touch || paused || $('guidanceCoach').hidden || preferences.guidance === 'expert' || preferences.guidance !== 'simple' && !tutorialManual) return;
  if (guidanceSession.record(action, evidence)) { updateGuidance(); measureSafeInsets(); }
}
function replayGuidance() {
  if (touch) { toast('The desktop introduction is available with touch controls switched off.'); return; }
  if (preferences.guidance === 'expert') changeSetting('guidance', 'simple');
  tutorialManual = true;
  if (game && mode === 'playing') {
    guidanceSession.replay({ role: game.role });
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    pause(false); updateGuidance(); measureSafeInsets();
  } else {
    tutorialRequested = true;
    toast('Introduction ready. Deploy to a mission to begin.');
  }
}
$('coachBack').addEventListener('click', () => { clearInput(); guidanceSession.back(); updateGuidance(); canvas.focus({preventScroll:true}); });
$('coachNext').addEventListener('click', () => { clearInput(); if (guidanceSession.step === 'objective') guidanceSession.complete(); else guidanceSession.skip(); updateGuidance(); measureSafeInsets(); canvas.focus({preventScroll:true}); });
$('coachDismiss').addEventListener('click', () => { clearInput(); guidanceSession.dismiss(); updateGuidance(); measureSafeInsets(); canvas.focus({preventScroll:true}); });
for (const id of ['helpReplayTutorial','settingsReplayTutorial']) $(id).addEventListener('click', replayGuidance);
$('hudGuidance').addEventListener('click', () => { openInfo('settingsDialog'); selectSettingsTab('interface'); });
function selectSettingsTab(name, focus = false) {
  for (const button of document.querySelectorAll('[data-settings-tab]')) {
    const selected = button.dataset.settingsTab === name;
    button.setAttribute('aria-selected', String(selected)); button.tabIndex = selected ? 0 : -1;
    if (selected && focus) button.focus();
  }
  for (const panel of document.querySelectorAll('[data-settings-panel]')) panel.hidden = panel.dataset.settingsPanel !== name;
}
for (const field of document.querySelectorAll('[data-setting]')) {
  field.addEventListener(field.type === 'range' ? 'input' : 'change', () => {
    const value = field.type === 'checkbox' ? field.checked : field.type === 'range' || field.dataset.setting === 'frameLimit' ? Number(field.value) : field.value;
    changeSetting(field.dataset.setting, value);
  });
}
for (const button of document.querySelectorAll('[data-settings-tab]')) {
  button.addEventListener('click', () => selectSettingsTab(button.dataset.settingsTab));
  button.addEventListener('keydown', event => {
    const tabs = ['video','controls','audio','interface'];
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const index = tabs.indexOf(button.dataset.settingsTab);
    selectSettingsTab(tabs[event.key === 'Home' ? 0 : event.key === 'End' ? 3 : (index + (event.key === 'ArrowRight' ? 1 : 3)) % 4], true);
  });
}
$('settingsReset').addEventListener('click', () => {
  const { role, difficulty, completed, callsign } = preferences;
  preferences = normalizePreferences({ ...defaults, role, difficulty, completed, callsign }, defaults);
  applySettings(); save(); toast('Settings reset. Mission progress kept.');
});
function chooseRole(role) {
  preferences.role = role;
  document.querySelectorAll('[data-role]').forEach(button => { const chosen = button.dataset.role === role; button.classList.toggle('selected', chosen); button.setAttribute('aria-pressed', String(chosen)); });
  $('roleExplanation').textContent = role === 'leader' ? 'Control Hale. Move your squad, call a hold, and send help to the wounded.' : 'Control Mercer. Hale sets the pace, calls the objectives, and waits when you fall behind.';
  save();
}

function renderLoadouts(kind, values, editable) {
  const root = $(`${kind}Loadouts`), roles = normalizeSquadRoles(values);
  if (!root.children.length) {
    root.innerHTML = ['Hale', 'Mercer', 'Ames', 'Webb'].map((name, i) => `<label class="loadout-row" for="${kind}Loadout${i}"><span>${name}${i === 0 ? '<small>Squad commander</small>' : ''}</span><select id="${kind}Loadout${i}" data-loadout="${i}" aria-describedby="${kind}LoadoutHelp${i}">${Object.entries(SQUAD_ROLES).map(([id, profile]) => `<option value="${id}">${escape(profile.label)}</option>`).join('')}</select><small id="${kind}LoadoutHelp${i}" class="loadout-help"></small></label>`).join('');
  }
  roles.forEach((role, i) => {
    const profile = roleProfile(role), select = $(`${kind}Loadout${i}`);
    select.value = role; select.disabled = !editable;
    text(`${kind}LoadoutHelp${i}`, `${profile.advantage} ${profile.tradeoff}`);
  });
  if (kind === 'solo') text('loadoutSummary', roles.every((role, i) => role === DEFAULT_SQUAD_ROLES[i]) ? 'Balanced squad' : 'Custom squad');
}
$('soloLoadouts').addEventListener('change', event => {
  const slot = Number(event.target.dataset.loadout);
  if (!Number.isInteger(slot) || slot < 0 || slot > 3) return;
  const roles = [...preferences.squadRoles]; roles[slot] = event.target.value;
  preferences = normalizePreferences({ ...preferences, squadRoles: roles }, defaults);
  renderLoadouts('solo', preferences.squadRoles, true); save();
});
$('coopLoadouts').addEventListener('change', event => {
  const slot = Number(event.target.dataset.loadout);
  if (!coop?.isHost || coop.room?.status !== 'lobby' || !Number.isInteger(slot) || slot < 0 || slot > 3) return;
  const squadRoles = normalizeSquadRoles(coop.room.squadRoles); squadRoles[slot] = event.target.value;
  runCoopAction(() => coop.configure({ squadRoles }));
});
function missionMenu() {
  $('campaignCount').textContent = `${MISSIONS.filter(mission => preferences.completed[mission.id]).length} / ${MISSIONS.length} COMPLETE`;
  $('missionList').innerHTML = MISSIONS.map((mission, i) => `${mission.battlefield && !MISSIONS[i-1]?.battlefield ? '<p class="mission-group-label">COMBINED-ARMS BATTLEFIELDS</p>' : mission.category === 'side' && MISSIONS[i-1]?.category !== 'side' ? '<p class="mission-group-label">STANDALONE FIELD OPERATIONS</p>' : ''}<button type="button" class="mission-choice ${i === selectedMission ? 'selected' : ''}" data-mission="${i}" aria-pressed="${i === selectedMission}" aria-label="${escape(mission.title)}${mission.category === 'side' ? ', standalone operation' : ', campaign chapter '+(i+1)}${preferences.completed[mission.id] ? ', completed' : ''}"><span class="mission-number">${String(i + 1).padStart(2,'0')}</span><span class="mission-name">${escape(mission.title)}</span>${preferences.completed[mission.id] ? '<span class="mission-completed" aria-label="Completed">✓</span>' : ''}</button>`).join('');
  const mission = MISSIONS[selectedMission];
  $('briefTime').textContent = mission.time || mission.subtitle;
  $('briefTitle').textContent = mission.title;
  $('briefDescription').textContent = mission.description;
  $('briefGoal').textContent = mission.goals?.[0] || mission.briefing?.[0] || '';
  text('briefCategory', mission.battlefield ? `${mission.mapSizeLabel || 'Large battlefield'} · ${mission.terrainLabel || mission.subtitle} · Tank crew` : mission.category === 'side' ? 'Standalone operation · Fictional scenario' : `Campaign chapter ${selectedMission + 1} of 4`);
  $('deploy').textContent = `DEPLOY TO ${mission.title.toUpperCase()}`;
  const continuing = operationPlan?.nextMission === selectedMission;
  $('operationStatus').hidden = !operationPlan;
  text('operationDetail', continuing ? 'Continuing your operation. Earlier supply costs, fatigue, and civilian consequences carry into this mission.' : operationPlan ? `Operation saved at ${MISSIONS[operationPlan.nextMission].title}. This selection starts independently.` : '');
  $('operationResume').hidden = !operationPlan || continuing;
  $('operationFresh').hidden = !continuing;
  if (continuing) text('deploy', `CONTINUE TO ${mission.title.toUpperCase()}`);
}
function clearInput() {
  spectatorUI?.cancelGestures();
  if (civilianRunPointer !== null) { try { $('civilianRun').releasePointerCapture(civilianRunPointer); } catch {} civilianRunPointer = null; }
  attr($('civilianRun'), 'aria-pressed', false);
  scopeInputEpoch = (scopeInputEpoch + 1) >>> 0;
  desktopWheelZoom.reset(); scopeWheelSteps.reset();
  equipmentSelection.cancel(); equipmentWheelSteps.reset(); equipmentUiKey = '';
  $('equipmentSelector').hidden = true;
  blockEquipmentFire();
  keys.clear(); pointer.fire = false; pointer.valid = false;
  const capturedDesktop = desktopPointerId;
  desktopPointerId = null;
  if (capturedDesktop !== null) { try { canvas.releasePointerCapture(capturedDesktop); } catch {} }
  document.body.classList.remove('desktop-aim');
  touchInput.moveX = 0; touchInput.moveY = 0; touchInput.aimX = 0; touchInput.aimY = 0; touchInput.aimStrength = 0; touchInput.wasFiring = false; touchInput.interact = false; touchAim = null;
  actions.reload = false; actions.smoke = false; actions.grenade = false; actions.rocket = false; actions.frag = false; actions.flashbang = false; throwAim = null; observing = false; touchRocketLatched = false;
  const throwPointer = throwableDrag.pending?.id;
  throwableDrag.cancel();
  if (throwPointer !== undefined) { try { $('touchThrow').releasePointerCapture(throwPointer); } catch {} }
  $('touchThrow').classList.remove('working'); document.body.classList.remove('throwing');
  const tapId = groundOrderTap.pending?.id;
  groundOrderTap.cancel();
  if (tapId !== undefined) { try { canvas.releasePointerCapture(tapId); } catch {} }
  for (const [id, record] of [...activeSticks]) { try { record.element.releasePointerCapture(id); } catch {} }
  activeSticks.clear();
  if (interactionPointer !== null) { try { $('touchInteract').releasePointerCapture(interactionPointer); } catch {} interactionPointer = null; }
  document.querySelectorAll('.stick-knob').forEach(knob => knob.style.transform = 'translate(0, 0)');
  document.querySelectorAll('.joystick').forEach(el => { el.classList.remove('active', 'aiming', 'firing', 'sprinting'); el.style.removeProperty('--stick-origin-x'); el.style.removeProperty('--stick-origin-y'); });
  text('aimStickLabel', 'AIM / FIRE');
  $('touchInteract').classList.remove('working');
  if (online()) coop.clearInput();
}
function startMission(index = selectedMission, { restart = false, fresh = false } = {}) {
  if (restart && game?.scenario && soloScenario) { startScenario(scenarioSettings()); return; }
  cancelVehicleTransition();
  if (online()) coop.leave();
  soloScenario = null; pendingScenario = null; pendingCallin = null; spectatorWatch = null; spectatorUI?.reset();
  document.body.classList.remove('scenario-spectating');
  onlineEpoch = null; onlineRole = null; document.body.classList.remove('online'); $('coopBadge').hidden = true;
  selectedMission = clamp(index, 0, MISSIONS.length - 1);
  missionCarry = restart ? missionCarry : !fresh && operationPlan?.nextMission === selectedMission ? normalizeCampaignCarry(operationPlan.carry) : null;
  game = createGame({ mission: selectedMission, role: preferences.role, squadRoles: preferences.squadRoles, difficulty: preferences.difficulty, seed: Date.now() >>> 0, campaign: missionCarry });
  resetStoryUI();
  mode = 'playing'; paused = false; accumulator = 0; showMap = false; placingOrder = false; placingPing = false; lastRadio = ''; hudTimer = 0;
  clearInput();
  document.body.classList.remove('in-menu', 'orders-open', 'gear-open', 'map-open', 'placing-order', 'placing-ping', 'objective-expanded');
  objectiveExpanded = false; syncObjectiveDetails();
  $('menu').hidden = true; $('hud').hidden = false; $('pauseOverlay').hidden = true; $('resultOverlay').hidden = true; $('touchControls').hidden = !touch;
  $('mapLegend').hidden = true; $('orderHint').hidden = true;
  $('missionName').textContent = game.mission.title.toUpperCase();
  updateOrders(); audio.setScene('mission'); audio.unlock(); audio.setEnabled(preferences.sound); fit(); updateHUD();
  canvas.focus({ preventScroll: true });
  syncMapUI(); closeOrders();
  clearTimeout(toastTimer); $('toast').hidden = true;
  startGuidance();
  if (touch && preferences.guidance === 'simple') toast(`${game.role === 'leader' ? 'Tap ground to move the squad.' : 'Stay near Hale.'} Light drag: aim. Outer ring: fire.`);
}
function startScenario(config) {
  cancelVehicleTransition();
  if (online()) coop.leave();
  onlineEpoch=null; onlineRole=null; pendingCallin=null; pendingScenario=null;
  soloScenario=createScenarioGame({config,seed:config.seed});
  spectatorWatch=config.playMode==='spectate'?createScenarioSpectator():null;
  spectatorClean=false;
  spectatorUI?.reset();
  game=scenarioView(soloScenario,config.team,null,{spectator:config.playMode==='spectate'});
  game.coop=false;
  const actorId=game.squad.find(actor=>actor.alive&&!actor.downed)?.id;
  setScenarioHumans(soloScenario,config.playMode==='spectate'?[]:[actorId]);
  if (config.playMode === 'spectate' && config.observerMode === 'civilian') initializeScenarioCivilianObserver(soloScenario);
  refreshScenarioView(actorId);
  resetStoryUI();
  mode='playing';paused=false;accumulator=0;showMap=false;placingOrder=false;placingPing=false;lastRadio='';hudTimer=0;
  clearInput();
  document.body.classList.remove('in-menu','online','orders-open','gear-open','map-open','placing-order','placing-ping','objective-expanded');
  document.body.classList.toggle('scenario-spectating',config.playMode==='spectate');
  syncControlHints();
  objectiveExpanded=false;syncObjectiveDetails();
  $('menu').hidden=true;$('hud').hidden=false;$('pauseOverlay').hidden=true;$('resultOverlay').hidden=true;$('coopOverlay').hidden=true;$('coopBadge').hidden=true;
  $('touchControls').hidden=!touch||config.playMode==='spectate';$('mapLegend').hidden=true;$('orderHint').hidden=true;
  text('missionName',game.mission.title.toUpperCase());
  updateOrders();audio.setScene('mission');audio.unlock();audio.setEnabled(preferences.sound);fit();updateHUD();
  canvas.focus({preventScroll:true});syncMapUI();closeOrders();
  clearTimeout(toastTimer);$('toast').hidden=true;
  if(config.playMode!=='spectate')startGuidance();
  else { updateGuidance(); if (!isCivilianObserving()) toast('Watching the battle · Units: follow either team. Drag to look around.'); }
}
function initializeScenarios() {
  scenarioBuilder=new ScenarioBuilder({onDeploy:startScenario,onHost:(config,choice)=>openCoop('create','',config,choice),onJoin:config=>openCoop('join','',config),onOpen:()=>{clearInput();audio.unlock();},onClose:()=>{if(mode==='menu')$('randomOperations').focus({preventScroll:true});}});
  $('randomOperations').addEventListener('click',()=>scenarioBuilder.open());
  const support=document.createElement('section');support.id='scenarioCommands';support.className='scenario-command-panel';support.hidden=true;
  support.innerHTML='<h3>OFF-MAP SUPPORT</h3><div class="scenario-callins"><button type="button" data-callin="artillery">Artillery</button><button type="button" data-callin="airstrike">Airstrike</button><button type="button" data-callin="smoke">Smoke screen</button><button type="button" data-callin="supply">Supply drop</button><button type="button" data-callin="reinforcement">Reinforcements</button></div><p id="scenarioSupportState"></p>';
  $('armorSupport').before(support);
  support.addEventListener('click',event=>{const button=event.target.closest('[data-callin]');if(button&&!button.disabled)beginScenarioCallin(button.dataset.callin);});
  spectatorUI = new ScenarioObserver({ host: $('hud'), canvas, renderer,
    getState: () => game, getScenario: () => soloScenario || game, getWatch: () => spectatorWatch,
    getStatus: () => ({ active: isFreeSpectating() && mode === 'playing', paused, overview: showMap, touch, online: !!game?.coop }),
    onSelection: () => { if (game?.coop) syncNetworkSpectatorWatch(game, spectatorWatch); else refreshScenarioView(); updateHUD(); },
    onOverview: value => { showMap = value; placingOrder = false; placingPing = false; syncMapUI(); spectatorUI.update(); },
    onPlayback: () => { accumulator = 0; refreshScenarioView(); updateHUD(); },
    onCamera: () => { if (game) renderer.updateCamera(game, renderView(performance.now())); },
  });
  const connectTeam=document.createElement('label');connectTeam.id='coopTeamLabel';connectTeam.innerHTML='Join as<select id="coopTeam"></select><small id="coopParticipationHelp" class="scenario-participation-help"></small>';
  $('coopName').closest('label').after(connectTeam);connectTeam.hidden=true;
  const teamPicker=document.createElement('div');teamPicker.id='scenarioTeamPicker';teamPicker.className='scenario-team-picker';teamPicker.hidden=true;
  teamPicker.innerHTML='<label for="scenarioLobbyTeam">Your place in this room<select id="scenarioLobbyTeam"></select></label><p id="scenarioTeamCount" aria-live="polite"></p><p id="scenarioParticipationHelp" class="scenario-participation-help"></p>';
  $('coopRoster').before(teamPicker);
  const rules=document.createElement('p');rules.id='scenarioRoomRules';rules.className='scenario-room-rules';rules.hidden=true;teamPicker.before(rules);
  const participants=document.createElement('section');participants.id='scenarioParticipants';participants.className='scenario-participants';participants.hidden=true;participants.setAttribute('aria-label','People in this room');$('coopRoster').before(participants);
  const enableComputers=document.createElement('button');enableComputers.id='scenarioEnableComputers';enableComputers.className='secondary-button';enableComputers.type='button';enableComputers.textContent='Enable computer soldiers';enableComputers.hidden=true;$('coopStart').before(enableComputers);
  enableComputers.addEventListener('click',()=>{if(coop?.isHost&&coop.room?.scenario&&coop.room.status==='lobby')runCoopAction(()=>coop.configure({scenario:{...coop.room.scenario,aiFill:true}}));});
  $('coopTeam').addEventListener('change',()=>text('coopParticipationHelp',participationHelp($('coopTeam').value)));
  $('scenarioLobbyTeam').addEventListener('change',event=>{
    if(event.target.value===participationChoice(coop?.localPlayer))return;
    const request=participationRequest(event.target.value);
    runCoopAction(()=>coop.chooseParticipation(request.participantRole,request.team));
  });
  const code=new URLSearchParams(location.search).get('scenario');
  if(code){try{scenarioBuilder.open(decodeScenario(code));}catch(error){toast(error.message);}}
}
function beginScenarioCallin(kind) {
  if(!game?.scenario||mode!=='playing'||paused||isSpectating()||supportRequest||soldierSelectionPending||vehicleActionPending||!player()?.alive||player()?.downed||online()&&!coop.connected)return;
  pendingCallin=kind;clearInput();closeOrders();placingPing=false;placingOrder='callin';showMap=true;
  syncMapUI();canvas.focus({preventScroll:true});
}
async function requestScenarioCallin(point) {
  if(!game?.scenario||!pendingCallin||!point||supportRequest||soldierSelectionPending||vehicleActionPending||mode!=='playing'||paused)return;
  const kind=pendingCallin,actor=game.playerId,request={kind,actor,scene:game,epoch:onlineEpoch,online:online()};supportRequest=request;
  const current=()=>mode==='playing'&&game?.scenario&&game.playerId===actor&&(request.online?online()&&onlineEpoch===request.epoch:game===request.scene);
  try{
    const result=request.online?await coop.callin(kind,point):dispatchScenarioAction({type:'callin',kind,point},actor);
    if(result?.ok===false)throw new Error(result.reason||'Support is unavailable.');
    if(!current())return;
    clearInput();pendingCallin=null;placingOrder=false;showMap=false;syncMapUI();audio.click();updateHUD();toast('Support acknowledged. Watch the radio for arrival.');
  }catch(error){if(current())toast(error.message||'Support could not be requested.');}
  finally{if(supportRequest===request)supportRequest=null;}
}
function updateScenarioHUD() {
  spectatorUI?.update();
  const panel=$('scenarioCommands');if(!panel)return;
  panel.hidden=!game?.scenario||isSpectating();
  if(!game?.scenario)return;
  const config=scenarioSettings(),support=game.scenarioSupport||game.scenarioState?.support||{};
  const cooldown=Math.max(0,Math.ceil((support.readyAt||0)-game.time));
  for(const button of panel.querySelectorAll('[data-callin]')){
    const kind=button.dataset.callin,count=Number(support[kind]??0);
    const allowed=kind==='artillery'?config.artillery:kind==='airstrike'?config.airSupport:kind==='reinforcement'?config.reinforcements:true;
    button.hidden=!allowed;
    button.disabled=!count||cooldown>0||!player()?.alive||player()?.downed||paused||online()&&!coop.connected;
    const name={artillery:'Artillery',airstrike:'Airstrike',smoke:'Smoke screen',supply:'Supply drop',reinforcement:'Reinforcements'}[kind];
    button.textContent=`${name} · ${count}`;
  }
  text('scenarioSupportState',cooldown?`Radio busy · ready in ${cooldown}s`:'Select support, then choose its destination on the map.');
}
function returnToMenu() {
  spectatorUI?.reset(); spectatorWatch = null;
  cancelVehicleTransition();
  if (online()) coop.leave();
  coopCommandEpoch = null;
  onlineEpoch = null; onlineRole = null; $('coopOverlay').hidden = true; $('coopBadge').hidden = true;
  mode = 'menu'; paused = false; game = null; soloScenario = null; pendingScenario = null; pendingCallin = null; showMap = false; placingOrder = false; placingPing = false; clearInput(); audio.setScene('menu');
  document.body.classList.remove('scenario-spectating');
  resetStoryUI();
  document.body.classList.add('in-menu'); document.body.classList.remove('orders-open', 'touch', 'map-open', 'placing-order', 'placing-ping', 'gear-open', 'objective-expanded', 'online');
  $('menu').hidden = false; $('hud').hidden = true; $('pauseOverlay').hidden = true; $('resultOverlay').hidden = true; $('touchControls').hidden = true;
  updateGuidance(); missionMenu(); fit(); $('deploy').focus({ preventScroll: true });
}
function pause(value = true) {
  if (mode !== 'playing') return;
  paused = value; accumulator = 0; clearInput(); closeOrders();
  $('pauseOverlay').hidden = !value;
  updatePauseUI(); updateGuidance(); spectatorUI?.update();
  audio.setScene(value || !game?.coop && isSpectating() && spectatorWatch?.battlePaused ? 'paused' : 'mission');
  if (value) { $('resume').focus(); } else { audio.unlock(); audio.setEnabled(preferences.sound); canvas.focus({ preventScroll: true }); }
}
function canRegroupCrew() {
  const p = player(), phase = game?.stages?.[game.stageIndex];
  if (!p?.alive || p.downed || p.vehicleId != null || !phase || phase.crewTask) return false;
  const peers = online() ? coop.room?.players || [] : [];
  const humanIds = new Set(online() ? game.humanIds || peers.filter(peer => peer.connected).map(peer => peer.actorId) : [p.id]);
  const reserved = new Set(peers.filter(peer => !peer.connected).map(peer => peer.actorId));
  if (game.role !== 'leader' && humanIds.has(getStoryLeaderId(game))) return false;
  if (game.squad.some(actor => humanIds.has(actor.id) && actor.alive && !actor.downed && actor.vehicleId != null)) return false;
  // Read every crewed vehicle: a distant tank may be exactly why regroup is
  // needed. Nearby boarding status must not hide this existing squad command.
  return game.vehicles.some(vehicle => {
    if (!vehicle.crewEnabled || vehicle.team === 'enemy' || vehicle.wreck) return false;
    const occupants = game.squad.filter(actor => actor.alive && actor.vehicleId === vehicle.id && Object.values(vehicle.crew || {}).includes(actor.id));
    return occupants.some(actor => !actor.downed) && !occupants.some(actor => humanIds.has(actor.id) || reserved.has(actor.id));
  });
}
function syncCrewRegroupHint() {
  if (crewRegroupMode !== canRegroupCrew()) updateOrders();
}
function updateOrders() {
  const leader = game.role === 'leader';
  crewRegroupMode = canRegroupCrew();
  const leaderPeer = online() ? coop.room?.players.find(p => p.role === 'leader' && p.connected) : null;
  $('orderLabel').textContent = isSpectating() ? 'FOLLOW SQUAD' : leader ? 'SQUAD ORDERS' : leaderPeer ? `REQUESTS TO ${leaderPeer.name.toUpperCase()}` : game.scenario ? 'SQUAD REQUESTS' : 'REQUESTS TO HALE';
  text('touchRosterHint',isSpectating()?'Tap a soldier to follow. The computer keeps control.':'Tap a soldier to take control.');
  const regroupLabel = crewRegroupMode ? 'Regroup crew' : leader ? 'Regroup' : 'Ready';
  const regroupDetail = crewRegroupMode ? 'Call AI crew out to regroup with you on foot' : leader ? 'Bring the squad back to you' : 'Tell Hale you can move';
  const items = leader ? [['move', 'moveOrder', 'Move', 'Send the squad to a point'], ['follow', 'regroup', regroupLabel, regroupDetail], ['hold', 'hold', 'Hold', 'Keep the squad here'], ['assist', 'assist', 'Assist', 'Help the wounded']] : [['ready', 'regroup', regroupLabel, regroupDetail], ['wait', 'hold', 'Wait', 'Ask Hale to wait'], ['help', 'assist', 'Need help', 'Ask for help']];
  $('orderButtons').innerHTML = items.map(([type, action, label, detail]) => `<button data-order="${type}" title="${escape(detail)} (${escape(actionLabel(action, preferences.keyBindings))})"><span><kbd>${escape(bind(action))}</kbd>${label}</span><small class="order-explanation">${detail}</small></button>`).join('');
  ($('touchOrderLabel') || $('touchOrder')).textContent = leader ? 'Squad' : 'Radio';
  $('touchOrder').setAttribute('aria-label', leader ? 'Squad: soldiers, orders, support, and ping' : 'Radio: soldiers, requests, support, and ping');
  $('touchOrder').setAttribute('aria-controls', 'squadOrders');
  text('touchRegroupLabel', regroupLabel);
  attr($('touchRegroup'), 'aria-label', `${regroupLabel}: ${regroupDetail}`);
  syncControlHints();
}
function doOrder(type, point) {
  if (mode !== 'playing' || paused || soldierSelectionPending || !player()?.alive || player()?.downed || online() && !coop.connected) return;
  if (type === 'move' && !point) {
    if (game.role !== 'leader') return;
    clearInput(); closeOrders(); placingOrder = true; placingPing = false;
    syncMapUI();
    return;
  }
  const scene = game, epoch = onlineEpoch, actor = game.playerId, wasOnline = online();
  const accepted = () => {
    if (mode !== 'playing' || game?.playerId !== actor || (wasOnline ? !online() || onlineEpoch !== epoch : game !== scene)) return;
    recordGuidance('order', { accepted: true, order: type });
    if (placingOrder || showMap) clearInput();
    placingOrder = false; placingPing = false; closeOrders();
    if (touch && type === 'move') showMap = false;
    if (type === 'move' && point) quickOrder = { point: { ...point }, until: performance.now()+1050 };
    syncMapUI(); audio.click(); updateHUD();
  };
  if (wasOnline) coop.order(type, point).then(accepted).catch(() => {});
  else if (issueOrder(game, type, point)) accepted();
}
function closeGear() {
  gearOpen = false; document.body.classList.remove('gear-open', 'throwing'); $('touchGearTray').hidden = true;
  attr($('touchGear'), 'aria-expanded', false);
}
function closeOrders() { document.body.classList.remove('orders-open'); $('touchOrder').setAttribute('aria-expanded', 'false'); closeGear(); }
function syncObjectiveDetails() {
  flag(document.body, 'objective-expanded', objectiveExpanded);
  attr($('objectiveToggle'), 'aria-expanded', objectiveExpanded);
  attr($('objectiveToggle'), 'aria-label', objectiveExpanded ? 'Hide objective details' : 'Show objective details');
}
function beginTouchPing() {
  if (mode !== 'playing' || paused || !player()?.alive || player()?.downed || soldierSelectionPending || online() && !coop.connected) return;
  clearInput(); closeOrders(); placingOrder = false; placingPing = true; syncMapUI();
}
function fieldSupportState() { return game?.scenario ? {enabled:false} : online() ? game?.support : getFieldSupportStatus(game); }
function beginFieldSupport() {
  if (mode !== 'playing' || paused || supportRequest || !player()?.alive || player()?.downed || soldierSelectionPending || online() && !coop.connected) return;
  const support = fieldSupportState();
  if (!support?.available) { toast(support?.text || 'No relief team is available in this mission.'); return; }
  clearInput(); closeOrders(); placingPing = false; placingOrder = 'support'; showMap = true;
  syncMapUI(); canvas.focus({ preventScroll: true });
}
function requestSupportLocation(point) {
  if (mode !== 'playing' || paused || supportRequest || soldierSelectionPending || document.querySelector('dialog[open]') || !player()?.alive || player()?.downed || online() && !coop.connected || !point) return;
  const request = { scene: game, epoch: onlineEpoch, actor: game.playerId, online: online() };
  const current = () => mode === 'playing' && game?.playerId === request.actor && (request.online ? online() && onlineEpoch === request.epoch : game === request.scene);
  const accepted = () => {
    if (!current()) return;
    clearInput(); placingOrder = false; placingPing = false; closeOrders(); showMap = false;
    syncMapUI(); audio.click(); updateHUD(); toast('Support request accepted. Watch the radio for the relief report.');
  };
  if (request.online) {
    supportRequest = request;
    coop.requestSupport(point).then(accepted).catch(error => { if (current()) toast(error.message || 'Support could not reach that location.'); })
      .finally(() => { if (supportRequest === request) supportRequest = null; });
  } else if (requestFieldSupport(game, point, request.actor)) accepted();
  else toast(fieldSupportState()?.text || 'Support could not reach that location.');
}
function syncMapControlHints() {
  if (isSpectating()) {
    text('mapInstructions', 'Select a unit to follow, or an empty place to move the camera.');
    text('orderHint', ''); return;
  }
  if (placingOrder === 'callin') {
    text('orderHint', `${touch ? 'Tap' : bindingLabel(`Mouse${orderConfirmButton()}`)}: choose a ${pendingCallin || 'support'} location. ${touch ? 'Cancel' : 'Escape'} cancels.`);
    text('mapInstructions', 'Support is delayed. Keep friendly soldiers and civilians clear.');
    return;
  }
  const support = placingOrder === 'support';
  text('orderHint', support ? (touch ? 'Tap a place for the relief team to cover.' : `${bindingLabel(`Mouse${orderConfirmButton()}`)}: choose a support location. Escape cancels.`) : touch ? (placingPing ? 'Tap a place to ping. Orders stay the same.' : 'Tap a destination for the squad.') : `${bindingLabel(`Mouse${orderConfirmButton()}`)}: choose a destination for the squad. ${bind('ping')} only pings. Escape cancels.`);
  text('mapInstructions', support ? (touch ? 'Tap to request support · Cancel: keep reserve' : 'Choose a support location · Escape: cancel') : touch ? (placingOrder ? 'Tap a destination · Map: close' : 'Tap to ping · Map: close') : `${bind('ping')}: ping · ${bind('map')}: close map`);
}
function syncMapUI() {
  document.body.classList.toggle('map-open', showMap);
  document.body.classList.toggle('placing-order', placingOrder);
  document.body.classList.toggle('placing-ping', placingPing);
  $('mapLegend').hidden = !showMap;
  $('orderHint').hidden = !placingOrder && !placingPing;
  syncMapControlHints();
  ($('mapToggleLabel') || $('mapToggle')).textContent = showMap ? 'Close' : 'Map';
  $('mapToggle').setAttribute('aria-pressed', String(showMap));
  $('mapToggle').setAttribute('aria-label', showMap ? 'Close battlefield map' : 'Toggle battlefield map');
  measureSafeInsets();
}
function toggleMap() {
  if (mode !== 'playing' || paused || isCivilianObserving()) return;
  clearInput(); closeOrders(); spectatorUI?.closeRoster(); showMap = !showMap; placingOrder = false; placingPing = false; syncMapUI(); updateGuidance(); spectatorUI?.update();
}
function cancelOrder() { clearInput(); placingOrder = false; placingPing = false; if (touch) showMap = false; syncMapUI(); }
function canAct() { return mode === 'playing' && !isSpectating() && !paused && !soldierSelectionPending && !vehicleActionPending && !document.querySelector('dialog[open]') && (!online() || coop.connected) && !showMap && !placingOrder && !placingPing && !document.body.classList.contains('orders-open') && player()?.alive && !player()?.downed; }
function canFireSidearm() { return mode === 'playing' && !isSpectating() && !paused && !soldierSelectionPending && !vehicleActionPending && !document.querySelector('dialog[open]') && (!online() || coop.connected) && !showMap && !placingOrder && !placingPing && !document.body.classList.contains('orders-open') && canUseDownedSidearm(player()); }

function canMoveCivilian() {
  const civilian = game?.civilianObserver;
  return mode === 'playing' && isCivilianObserving() && !paused && !document.querySelector('dialog[open]') &&
    (!online() || coop.connected) && civilian?.alive && !civilian.downed && civilian.draggedById == null;
}
function civilianControls() {
  if (!canMoveCivilian()) return neutralInput();
  return { ...neutralInput(),
    moveX: Number(held('moveRight')) - Number(held('moveLeft')) + touchInput.moveX,
    moveY: Number(held('moveDown')) - Number(held('moveUp')) + touchInput.moveY,
    sprint: held('sprint') || civilianRunPointer !== null };
}
function syncCombatPresentation() {
  const open = !!document.querySelector('dialog[open]');
  const active = mode === 'playing' && !paused && !open;
  const watching = isSpectating() && mode === 'playing';
  const civilian = watching && isCivilianObserving();
  flag(document.body, 'combat-presentation-active', active);
  flag(document.body, 'spectator-clean-view', watching && spectatorClean && active);
  flag(document.body, 'civilian-observing', civilian);
  $('spectatorUiToggle').hidden = !watching || !active;
  $('observerMenu').hidden = !civilian || !active;
  $('civilianControls').hidden = !civilian || !touch || !active;
  if (watching) $('touchControls').hidden = true;
  $('civilianRun').disabled = !canMoveCivilian();
  text('spectatorUiToggle', spectatorClean ? 'Show UI' : 'Hide UI');
  attr($('spectatorUiToggle'), 'aria-label', spectatorClean ? 'Show observer interface' : 'Hide observer interface');
  attr($('spectatorUiToggle'), 'aria-pressed', spectatorClean);
}
$('spectatorUiToggle').addEventListener('click', () => {
  if (!isSpectating() || mode !== 'playing') return;
  clearInput(); spectatorUI?.closeRoster(); spectatorClean = !spectatorClean;
  if (spectatorClean) showMap = false;
  syncCombatPresentation(); syncMapUI(); measureSafeInsets();
  canvas.focus({ preventScroll: true });
});
$('observerMenu').addEventListener('click', () => { if (isSpectating()) pause(true); });
$('civilianRun').addEventListener('pointerdown', event => {
  if (!canMoveCivilian() || event.button > 0 || civilianRunPointer !== null) return;
  event.preventDefault(); civilianRunPointer = event.pointerId;
  $('civilianRun').setPointerCapture(event.pointerId); attr($('civilianRun'), 'aria-pressed', true);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('civilianRun').addEventListener(type, event => {
  if (civilianRunPointer !== event.pointerId) return;
  civilianRunPointer = null; attr($('civilianRun'), 'aria-pressed', false);
});

function blockEquipmentFire() {
  for (const token of preferences.keyBindings.fire || []) if (token && keys.has(token)) equipmentBlockedFireTokens.add(token);
  equipmentFireBlocked = equipmentBlockedFireTokens.size > 0;
}
function clearEquipmentUse() {
  actions.reload = false; actions.smoke = false; actions.grenade = false; actions.rocket = false; actions.frag = false; actions.flashbang = false;
  throwAim = null; pointer.fire = false;
  blockEquipmentFire();
  // A neutral frame alone leaves co-op's queued projectile edges intact.
  if (online()) coop.clearInput();
}
function ensureEquipmentActor() {
  const p = player();
  const owner = p ? `${game.seed}:${game.missionIndex}:${p.id}:${roleProfile(p).id}:${touch}:${p.vehicleId || ''}:${p.vehicleSeat || ''}` : '';
  if (owner !== equipmentOwnerKey) {
    equipmentOwnerKey = owner; equippedItem = 'primary'; observing = false; nightVision = false;
    scopeZoom = normalizeScopeZoom(p?.scopeZoom); touchRocketLatched = false;
    equipmentSelection.cancel(); equipmentWheelSteps.reset(); desktopWheelZoom.reset(); scopeWheelSteps.reset(); equipmentUiKey = '';
    $('equipmentSelector').hidden = true;
    clearEquipmentUse();
  }
  if (equipmentSelection.active && (!equipmentSelection.validFor(p) || !canAct() || touch)) cancelEquipmentSelection();
  equippedItem = normalizeEquipment(p, equippedItem);
}
function equipItem(id) {
  equippedItem = normalizeEquipment(player(), id);
  observing = ['binoculars', 'scope'].includes(equippedItem) && canObserve(player());
  if (throwableTypes.includes(equippedItem)) selectedThrowable = equippedItem;
  touchRocketLatched = false;
}
function beginEquipmentSelection() {
  ensureEquipmentActor();
  if (touch || !canAct() || !equipmentSelection.begin(player(), equippedItem)) return;
  equipmentWasObserving = observing; observing = false;
  clearEquipmentUse(); desktopWheelZoom.reset(); equipmentWheelSteps.reset();
  syncEquipmentUI();
}
function finishEquipmentSelection(commit = true) {
  if (!equipmentSelection.active) return;
  const valid = equipmentSelection.validFor(player()) && canAct() && !touch;
  const id = commit && valid ? equipmentSelection.commit(player()) : null;
  equipmentSelection.cancel(); equipmentWheelSteps.reset(); desktopWheelZoom.reset(); equipmentUiKey = '';
  if (id !== null) equipItem(id);
  else observing = valid && equipmentWasObserving && canObserve(player());
  clearEquipmentUse(); $('equipmentSelector').hidden = true;
  if (id !== null) audio.click();
  updateHUD();
}
function cancelEquipmentSelection() { finishEquipmentSelection(false); }
function releaseEquipmentInput(token) {
  // Physical releases re-arm only their own fire binding. Clearing keys for a
  // menu must not let an unrelated keyup or keyboard repeat resume held fire.
  equipmentBlockedFireTokens.delete(token);
  equipmentFireBlocked = equipmentBlockedFireTokens.size > 0;
  if (equipmentSelection.active && !held('equipmentSelect')) finishEquipmentSelection();
}
function useEquippedItem() {
  if (touch || !canAct() || player()?.vehicleId) return;
  ensureEquipmentActor();
  if (equipmentSelection.active || equipmentFireBlocked) { blockEquipmentFire(); return; }
  const item = equipmentFor(player()).find(item => item.id === equippedItem);
  if (!item?.available) return;
  if (equippedItem === 'launcher') launchGrenade();
  else if (equippedItem === 'rocket') launchRocket();
  else if (equippedItem === 'nightvision') toggleNightVision();
  else if (throwableTypes.includes(equippedItem)) throwSelected(equippedItem);
  else if (equippedItem === 'binoculars') { observing = !observing; audio.click(); updateHUD(); }
  else if (equippedItem === 'scope') observing = true;
  // Primary fire and medical assistance are held actions, resolved by controls().
}
function syncEquipmentUI() {
  const visible = equipmentSelection.active && !touch && canAct();
  $('equipmentSelector').hidden = !visible;
  if (!visible) { equipmentUiKey = ''; return; }
  const items = equipmentFor(player()), selected = items.find(item => item.id === equipmentSelection.highlightedId);
  const key = JSON.stringify([equipmentSelection.highlightedId, bind('equipmentSelect'), bind('fire'), items]);
  if (key === equipmentUiKey) return;
  equipmentUiKey = key;
  text('equipmentSelectorBinding', `Hold ${bind('equipmentSelect')} + scroll`);
  text('equipmentSelectorHint', `Release ${bind('equipmentSelect')} to equip · Esc cancels`);
  $('equipmentChoices').innerHTML = items.map(item => `<div id="equipment-option-${item.id}" role="option" aria-selected="${item.id === equipmentSelection.highlightedId}" aria-disabled="${!item.available}" class="equipment-choice${item.id === equipmentSelection.highlightedId ? ' selected' : ''}${item.available ? '' : ' empty'}"><strong>${escape(item.label)}</strong><small>${escape(item.detail)}</small></div>`).join('');
  attr($('equipmentChoices'), 'aria-activedescendant', `equipment-option-${equipmentSelection.highlightedId}`);
  text('equipmentSelectionName', selected?.label || 'Equipment');
  text('equipmentSelectionDetail', selected?.available ? `${bind('fire')}: ${selected.useHint}` : 'Empty · Scroll to choose another item');
  const rect = $('equipmentSelector').getBoundingClientRect();
  equipmentPanelSize = { width: rect.width || 432, height: rect.height || 244 };
  positionEquipmentSelector();
}
function positionEquipmentSelector() {
  if (!equipmentSelection.active || $('equipmentSelector').hidden || !player()) return;
  const point = renderer.worldToScreen(player().x, player().y), { width, height } = equipmentPanelSize;
  const minimumTop = Math.min(84, renderer.height * .18);
  const above = point.y - height - 46;
  const top = above >= minimumTop ? above : point.y + 46;
  style($('equipmentSelector'), 'left', `${Math.round(clamp(point.x - width / 2, 16, Math.max(16, renderer.width - width - 16)))}px`);
  style($('equipmentSelector'), 'top', `${Math.round(clamp(top, minimumTop, Math.max(minimumTop, renderer.height - height - 16)))}px`);
}

function cancelVehicleTransition(reason = 'The squad changed before the crew action was confirmed.') {
  const transition = vehicleTransition;
  if (!transition) return;
  // Release this transaction synchronously, so a new session can accept input.
  // Its later promise cleanup must not clear a newer boarding operation.
  vehicleTransition = null;
  if (vehicleTransitionCheck === transition.check) vehicleTransitionCheck = null;
  vehicleActionPending = false;
  transition.cancel?.(reason);
}
async function operateVehicle(payload) {
  if (mode !== 'playing' || paused || vehicleActionPending || soldierSelectionPending || !player()?.alive || player()?.downed || online() && !coop.connected) return;
  const actorId = game.playerId, seed = game.seed, mission = game.missionIndex;
  const shared = online(), connection = coop, epoch = connection?.room?.epoch;
  const roomCode = connection?.room?.code, sessionId = connection?.session?.playerId;
  const transition = { check: null, cancel: null };
  let timer;
  const sameSession = () => shared ? online() && coop === connection && coop?.room?.code === roomCode && coop?.session?.playerId === sessionId : !online();
  const sameScene = () => sameSession() && game?.seed === seed && game?.missionIndex === mission && game?.playerId === actorId;
  vehicleTransition = transition;
  vehicleActionPending = true; clearInput(); closeOrders(); updateHUD();
  if (shared && connection.room) renderCoopRoom(connection.room);
  try {
    if (shared) {
      // The acknowledgement can precede the authoritative seat snapshot.
      const confirmed = new Promise((resolve, reject) => {
        transition.cancel = reason => {
          clearTimeout(timer);
          reject(Object.assign(new Error(reason), { vehicleTransitionCancelled: true }));
        };
        transition.check = (state = connection.game) => {
          if (vehicleTransition !== transition) return;
          if (!sameScene() || !connection.connected || state?.seed !== seed || state?.missionIndex !== mission || state?.playerId !== actorId) {
            cancelVehicleTransition(); return;
          }
          const actor = state?.squad?.find(person => person.id === actorId);
          const matches = payload.action === 'exit' ? !actor?.vehicleId : actor?.vehicleId === payload.vehicleId && actor?.vehicleSeat === payload.seat;
          if (actor && connection.room.epoch > epoch && matches) resolve();
        };
        vehicleTransitionCheck = transition.check;
        timer = setTimeout(() => reject(new Error('The crew change is still awaiting confirmation. Check Crew before trying again.')), 6000);
      });
      await Promise.all([connection.vehicleAction(payload), confirmed]);
    } else {
      const result = requestVehicleAction(game, actorId, payload);
      if (!result.ok) { toast(result.reason || 'That station is not available.'); return; }
    }
    if (vehicleTransition === transition && sameScene()) {
      audio.click();
      const vehicle = game.vehicles.find(item => item.id === payload.vehicleId);
      toast(payload.action === 'exit' ? 'Dismounted. Your equipment is ready.' : vehicle?.operation ? `${vehicleStationLabel(payload.seat)} · ${vehicle.operation.difficulty === 'hardcore' && payload.seat === 'driver' ? 'Start the engine, select a gear, then throttle.' : payload.seat === 'spotter' ? 'Look around and ping a bearing for your crew.' : 'Your station controls are in Crew.'}` : payload.seat === 'driver' ? 'Driver · Release movement to brake; pull behind the hull to reverse.' : 'Gunner · Aim, then fire. Crew controls the driver.');
    }
  } catch (error) {
    if (!error.vehicleTransitionCancelled && vehicleTransition === transition && sameScene()) toast(error.message || 'The crew change could not be confirmed.');
  } finally {
    clearTimeout(timer);
    if (vehicleTransition === transition) {
      vehicleTransition = null;
      if (vehicleTransitionCheck === transition.check) vehicleTransitionCheck = null;
      vehicleActionPending = false;
      if (sameScene()) {
        clearInput(); ensureEquipmentActor(); updateHUD();
        if (shared && connection.room) renderCoopRoom(connection.room);
        if (paused) updatePauseUI(); else canvas.focus({ preventScroll: true });
      }
    }
  }
}
function toggleCrewPanel() {
  if (!canAct()) return;
  if (!getVehicleCrewStatus(game, game?.playerId).vehicle) { toast('Move beside a friendly vehicle to open its crew controls.'); return; }
  const next = touch ? !gearOpen : !crewPanelOpen;
  clearInput(); closeOrders();
  if (touch) {
    gearOpen = next; $('touchGearTray').hidden = !next;
    flag(document.body, 'gear-open', next); attr($('touchGear'), 'aria-expanded', next);
  } else crewPanelOpen = next;
  updateHUD(); measureSafeInsets();
  if (!touch) canvas.focus({ preventScroll: true });
}
function interactWithVehicle() {
  if (!canAct()) return;
  const status = getVehicleCrewStatus(game, game?.playerId);
  if (status.mounted) return operateVehicle({ action: 'exit', vehicleId: status.vehicle.id });
  if (!status.vehicle) { toast('Move beside a stopped friendly vehicle to board.'); return; }
  const seat = Object.keys(status.stations).find(key => !status.stations[key]);
  if (seat) return chooseVehicleStation(seat);
  toast(`Crew stations are occupied. Open Crew (${bind('crewPanel')}) to select an available computer crew member.`);
}
function orderVehicleDriver(order) {
  if (!canAct()) return;
  const status = getVehicleCrewStatus(game, game?.playerId);
  const driver = status.stations?.driver;
  if (!status.mounted || status.seat !== 'gunner' || !driver || (game.humanIds || [game.playerId]).includes(driver.id)) {
    toast('Control the gunner station with an AI driver to hold or resume the route.'); return;
  }
  order ||= status.vehicle.holdPosition ? 'advance' : 'hold';
  clearInput(); closeOrders();
  if (online()) runCoopAction(() => coop.armorOrder(order));
  else if (!requestArmorOrder(game, order, game.playerId)) toast('The driver is not available for that order.');
  updateHUD();
}
function chooseVehicleStation(seat) {
  if (!canAct()) return;
  const status = getVehicleCrewStatus(game, game?.playerId);
  if (!status.vehicle) { toast('Move beside a friendly vehicle to choose a station.'); return; }
  const occupant = status.stations[seat];
  if (occupant && game.squad.some(actor => actor.id === occupant.id)) {
    if (occupant.id !== game.playerId) switchSoldier(occupant.id);
    return;
  }
  return operateVehicle({ action: status.mounted ? 'seat' : 'board', vehicleId: status.vehicle.id, seat,
    withCompanion: !status.mounted && !!status.boardingCompanion && (game.humanIds?.length || 1) < 2 && $('crewCompanion').checked });
}
async function operateVehicleSystem(action, extra = {}) {
  if (!canAct() || vehicleSystemPending) return;
  const actor = player(), status = getVehicleCrewStatus(game, actor?.id), vehicle = status.vehicle;
  if (!vehicle?.operation) { toast('Vehicle systems are available on Random Operations armor.'); return; }
  const scene = game.seed, actorId = actor.id;
  vehicleSystemPending = true;
  if (['ammo', 'load', 'reload', 'unload'].includes(action)) {
    blockEquipmentFire(); pointer.fire = false; touchInput.wasFiring = false;
    syncTankWeaponInput(actor);
    if (vehicleWeaponState) vehicleWeaponState.touchBlocked = true;
  }
  updateHUD();
  try {
    const payload = { action, vehicleId: vehicle.id, ...extra };
    if (online()) await coop.vehicleAction(payload);
    else {
      const result = requestVehicleAction(game, actor.id, payload);
      if (!result?.ok) throw new Error(result?.reason || 'That vehicle control is unavailable.');
    }
    if (game?.seed === scene && player()?.id === actorId) audio.click();
  } catch (error) {
    if (game?.seed === scene && player()?.id === actorId) toast(error.message || 'The vehicle command could not be completed.');
  } finally {
    vehicleSystemPending = false;
    if (game?.seed === scene) updateHUD();
  }
}
function cycleVehicleAmmo() {
  const p = player(), status = getVehicleCrewStatus(game, p?.id), model = vehicleConsoleModel(game, p, status.vehicle);
  if (!model?.canFire || !model.ammo.length) return;
  const current = model.ammo.indexOf(model.operation.selectedAmmo);
  const ammoType = model.ammo[(current + 1) % model.ammo.length];
  operateVehicleSystem('ammo', { ammoType });
}
function pingVehicleBearing() {
  if (!canAct()) return;
  const p = player(), permissions = mountedVehicleControls(game, p), v = permissions.vehicle;
  if (!v?.operation) return;
  const angle = permissions.canSpot ? v.operation.spotterAngle : v.turretAngle;
  const range = permissions.canSpot ? 850 : 650;
  pingLocation({ x: v.x + Math.cos(angle || 0) * range, y: v.y + Math.sin(angle || 0) * range });
}
function enhancedCrewHint(model, actor) {
  if (model.transitionRemaining > 0) return `Settling into the ${vehicleStationLabel(actor?.vehicleSeat).toLowerCase()} station · ${model.transitionRemaining.toFixed(1)}s`;
  if (model.canSpot) return `${touch ? 'Right stick' : 'Mouse'}: look around · ${touch ? 'Ping bearing' : bind('ping')}: call a direction · Spotter sees around the hull and farther ahead.`;
  if (actor?.vehicleSeat?.startsWith('passenger')) return model.manual ? 'Enclosed passenger compartment · no outside vision. Use Crew to dismount when stopped.' : 'Passenger · your crew drives and fights. Dismount when stopped at a clear hatch.';
  const drive = model.canDrive ? model.manual
    ? `${model.engine} · Gear ${model.gear}${model.shift} · ${touch ? '− / +: shift; stick up: throttle, down: brake; left/right: hull turn.' : `${bind('vehicleEngine')}: engine · ${bind('vehicleGearDown')}/${bind('vehicleGearUp')}: shift · ${bind('moveUp')}/${bind('moveDown')}: throttle/brake · ${bind('moveLeft')}/${bind('moveRight')}: hull turn.`}`
    : `${touch ? 'Left stick' : 'Movement keys'}: throttle and hull steering · automatic engine and gears.` : '';
  const gun = model.canFire ? `${touch ? 'Right stick' : 'Mouse'}: aim and fire · ${model.loading || `Chamber: ${model.loaded}`}${model.manual ? ` · ${touch ? 'Load' : bind('reload')}: load selected shell` : ' · automatic reload'}` : '';
  return [drive, gun].filter(Boolean).join(' ');
}
function updateVehicleConsole(status, p) {
  const v = status.vehicle, model = vehicleConsoleModel(game, p, v), mounted = !!status.mounted;
  $('crewOperation').hidden = !model;
  $('crewSpotter').hidden = !model?.seats.includes('spotter');
  $('vehicleCompass').hidden = !model?.compass || mode !== 'playing' || paused || showMap;
  flag(document.body, 'vehicle-combined', !!model?.combined);
  flag(document.body, 'vehicle-spotter', mounted && status.seat === 'spotter');
  flag(document.body, 'vehicle-passenger', mounted && status.seat?.startsWith('passenger'));
  const passengerSeats = model?.seats.filter(seat => seat.startsWith('passenger')) || [];
  $('crewPassengers').hidden = !passengerSeats.length;
  if (!model) return null;
  const available = mode === 'playing' && !paused && !vehicleActionPending && !vehicleSystemPending && !soldierSelectionPending && !model.transitionRemaining && p?.alive && !p?.downed && (!online() || coop.connected);
  const peers = online() ? coop.room?.players || [] : [];
  const updateSeat = (seat, button) => {
    const actor = status.stations[seat], mine = actor?.id === p.id;
    const owner = actor && peers.find(peer => peer.actorId === actor.id && actor.id !== p.id);
    const reserved = owner || actor && (game.reservedHumanIds || []).includes(actor.id) && actor.id !== p.id;
    const label = vehicleStationLabel(seat);
    text(button, actor ? `${label}: ${mine ? 'You' : actor.name || 'Crew'}${owner ? ` · ${owner.name}` : mine ? '' : ' · AI'}` : `Take ${label.toLowerCase()} seat`);
    button.disabled = !available || mine || !!reserved || !!actor && (!actor.alive || actor.downed) || !actor && !(mounted ? status.canSwitch : status.canBoard);
    attr(button, 'aria-pressed', mine);
    attr(button, 'title', reserved ? 'This station belongs to another player.' : actor ? `Control ${label.toLowerCase()}` : (mounted ? status.switchReason : status.boardReason) || `Board as ${label.toLowerCase()}`);
  };
  updateSeat('driver', $('crewDriver')); updateSeat('gunner', $('crewGunner'));
  if (model.seats.includes('spotter')) updateSeat('spotter', $('crewSpotter'));
  const passengerKey = passengerSeats.join('|');
  if ($('crewPassengerSeats').dataset.seats !== passengerKey) {
    $('crewPassengerSeats').dataset.seats = passengerKey;
    $('crewPassengerSeats').innerHTML = passengerSeats.map(seat => `<button type="button" data-vehicle-seat="${escape(seat)}"></button>`).join('');
  }
  for (const button of $('crewPassengerSeats').querySelectorAll('[data-vehicle-seat]')) updateSeat(button.dataset.vehicleSeat, button);
  const occupiedPassengers = passengerSeats.filter(seat => status.stations[seat]).length;
  text('crewPassengerSummary', `Passengers · ${occupiedPassengers} / ${passengerSeats.length}`);
  text('crewProfile', `${model.profile.role || model.profile.class} · ${model.profile.caliber} mm · ${model.profile.trait}`);
  text('crewMode', `${model.difficulty} vehicle controls${model.combined ? ' · Driver + gunner' : ''} · ${model.profile.weakness}`);
  attr($('crewMode'), 'title', VEHICLE_DIFFICULTY_HELP[model.operation.difficulty]);
  text('crewStatus', `Hull ${Math.max(0, Math.round(v.hp / v.maxHp * 100))}% · ${model.ammo.reduce((sum, key) => sum + model.total(key), 0)} shells · ${v.wreck ? 'Wrecked' : v.disabled ? 'Immobilized' : status.stopped ? 'Stopped' : status.speed < 0 ? 'Reversing' : 'Moving'}`);
  text('crewDriveStatus', `${model.engine} · Gear ${model.gear}${model.shift} · Speed ${model.speedPercent}% of maximum · Fuel ${model.fuelPercent}%`);
  $('crewDriveControls').hidden = !mounted;
  $('crewEngine').hidden = !model.canDrive;
  text('crewEngine', model.operation.engineStartRemaining > 0 ? 'Cancel start' : v.engineRunning ? 'Stop engine' : 'Start engine');
  $('crewEngine').disabled = !available || !model.canDrive || v.tankDamage?.components?.engine <= 0;
  for (const [id, direction] of [['crewGearDown', -1], ['crewGearUp', 1]]) {
    const button = $(id); button.hidden = !model.canDrive || !model.manual;
    button.disabled = !available || !model.canDrive || !!model.operation.shiftRemaining || (direction < 0 ? model.operation.gear <= -1 : model.operation.gear >= model.profile.gears);
  }
  $('crewWeaponControls').hidden = !mounted || !model.canFire;
  text('crewChamber', `Chamber: ${model.loaded} · Next: ${AMMO_LABELS[model.operation.selectedAmmo] || 'None'}${model.loading ? ` · ${model.loading}` : ''}`);
  const ammoMarkup = model.ammo.map(key => `<button type="button" data-vehicle-ammo="${key}" aria-pressed="${model.operation.selectedAmmo === key}" title="${escape(AMMO_HELP[key])}"${!available || !model.canFire ? ' disabled' : ''}><strong>${AMMO_LABELS[key]}</strong><span>${model.total(key)} left</span></button>`).join('');
  if ($('crewAmmoChoices').innerHTML !== ammoMarkup) $('crewAmmoChoices').innerHTML = ammoMarkup;
  text('crewAmmoHelp', `${AMMO_HELP[model.operation.selectedAmmo] || ''}${model.operation.chamberedAmmo && model.operation.chamberedAmmo !== model.operation.selectedAmmo ? ` ${model.loaded} is still chambered; unload it to switch safely.` : ''}`);
  $('crewLoad').disabled = !available || !model.canLoad; $('crewUnload').disabled = !available || !model.canUnload;
  text('crewLoad', model.loading || (model.manual ? 'Load selected shell' : 'Load / assisted'));
  const componentMarkup = model.components.map(item => `<div><dt>${escape(item.label)}</dt><dd data-damage="${item.percent <= 0 ? 'critical' : item.percent < 60 ? 'worn' : 'sound'}">${item.percent}%</dd></div>`).join('');
  if ($('crewComponents').innerHTML !== componentMarkup) $('crewComponents').innerHTML = componentMarkup;
  const service = model.operation.serviceStatus || 'Stop at your team’s depot and switch the engine off to repair and rearm.';
  text('crewSupply', `Fuel ${model.fuelPercent}% · Field parts ${model.operation.repairParts ?? 0} · Extinguishers ${model.operation.extinguisherCharges ?? 0} · ${service}${model.operation.serviceDepotId ? ` (${Math.round(model.operation.serviceProgress * 100)}%)` : ''}`);
  $('crewService').disabled = !available || !status.stopped || v.engineRunning || v.wreck || !!model.operation.serviceDepotId;
  $('crewExtinguish').hidden = v.tankDamage?.fire !== 'burning';
  text('crewExtinguish', model.operation.extinguishRemaining > 0 ? `Suppressing ${model.operation.extinguishRemaining.toFixed(1)}s` : 'Extinguish fire');
  $('crewExtinguish').disabled = !available || !mounted || !(model.operation.extinguisherCharges > 0) || model.operation.extinguishRemaining > 0;
  if (mounted) {
    flag(document.body, 'vehicle-driver', model.canDrive && !model.canFire);
    flag(document.body, 'vehicle-gunner', model.canFire && !model.canDrive);
    text('moveStickLabel', model.canDrive ? v.disabled ? 'IMMOBILIZED' : model.manual ? 'THROTTLE / TURN' : 'DRIVE' : 'CREW DRIVES');
    attr($('moveStick'), 'aria-disabled', !model.canDrive || v.disabled);
    attr($('moveStick'), 'aria-label', model.canDrive ? 'Vehicle controls. Push up to accelerate, down to brake or reverse, left or right to turn the hull.' : 'This station cannot drive. Choose a driver in Crew.');
    attr($('aimStick'), 'aria-disabled', !model.canFire && !model.canSpot);
    attr($('aimStick'), 'aria-label', model.canSpot ? 'Look around with the right stick. Use Ping bearing to point something out to the crew.' : model.canFire ? 'Aim the turret. Push past the outer ring to fire the chambered shell.' : 'This station cannot aim or fire.');
    text('weaponName', `${model.profile.name} · ${model.combined ? 'Drive + gun' : vehicleStationLabel(status.seat)}`);
    text('ammo', model.canFire ? model.loaded : `${Math.round(Math.max(0, v.hp / v.maxHp) * 100)}%`);
    text('reserve', model.canFire ? `${model.total(model.operation.selectedAmmo)} ${AMMO_LABELS[model.operation.selectedAmmo]} remaining` : 'hull');
    text('reloadLabel', model.canFire ? model.loading || (model.operation.chamberedAmmo ? '' : 'LOAD SHELL') : model.canDrive ? `${model.engine} · ${model.gear}${model.shift}` : '');
    text('equipmentHint', enhancedCrewHint(model, p));
    text('specialtyText', `${model.difficulty} · ${model.engine} · Fuel ${model.fuelPercent}%`);
    text('crewHint', `${enhancedCrewHint(model, p)} ${status.exitReason || 'Dismount when stopped at a clear hatch.'}`);
    if ($('vehicleFault').hidden && model.canDrive && model.manual) {
      if (!v.engineRunning) { text('vehicleFault', model.operation.engineStartRemaining > 0 ? 'ENGINE STARTING · Wait for ignition.' : model.fuelPercent <= 0 ? 'FUEL EMPTY · Service at a team depot.' : 'ENGINE OFF · Start engine, then select a gear.'); $('vehicleFault').hidden = false; }
      else if (!model.operation.gear) { text('vehicleFault', 'NEUTRAL · Select R or 1 to drive.'); $('vehicleFault').hidden = false; }
    }
  }
  const compass = model.compass;
  if (compass) {
    text('vehicleBearing', `${compass.bearing} ${compass.cardinal}`);
    text('vehicleGearReadout', model.canDrive ? `Gear ${model.gear}${model.shift}` : vehicleStationLabel(status.seat));
    const tape = compass.ticks.map(tick => `<span class="${tick.major ? 'major' : ''}" style="left:${tick.position.toFixed(2)}%">${tick.label}</span>`).join('') + compass.markers.map(marker => `<i data-kind="${marker.kind}" style="left:${marker.position.toFixed(2)}%" title="${marker.label} ${marker.bearing}">${marker.outside ? marker.position < 50 ? '‹' : '›' : marker.kind === 'hull' ? '▲' : marker.kind === 'turret' ? '│' : '◆'}</i>`).join('');
    if ($('vehicleBearingTape').innerHTML !== tape) $('vehicleBearingTape').innerHTML = tape;
    text('vehicleBearingDetail', compass.markers.map(marker => `${marker.label} ${marker.bearing}`).join(' · '));
    attr($('vehicleCompass'), 'aria-label', `Vehicle bearing ${compass.bearing} ${compass.cardinal}. ${compass.markers.map(marker => `${marker.label} ${marker.bearing}`).join('. ')}`);
    $('vehicleQuickDrive').hidden = !model.canDrive || !model.manual;
    $('vehicleQuickGun').hidden = !model.canFire;
    $('vehicleQuickPing').hidden = !model.canSpot;
    text('vehicleQuickEngine', v.engineRunning ? 'Stop' : model.operation.engineStartRemaining > 0 ? 'Starting' : 'Start');
    text('vehicleQuickAmmo', `${AMMO_LABELS[model.operation.selectedAmmo]} ↻`);
    text('vehicleQuickLoad', model.loading ? `${model.operation.loadRemaining.toFixed(1)}s` : model.operation.chamberedAmmo ? 'Unload' : 'Load');
    $('vehicleQuickLoad').dataset.vehicleAction = model.operation.chamberedAmmo ? 'unload' : 'reload';
    $('vehicleQuickLoad').disabled = !available || !(model.canLoad || model.canUnload);
    $('vehicleQuickAmmo').disabled = !available || model.ammo.length < 2;
    $('vehicleQuickEngine').disabled = !available || v.tankDamage?.components?.engine <= 0;
    for (const button of $('vehicleQuickDrive').querySelectorAll('[data-vehicle-action^="gear_"]')) button.disabled = !available || !!model.operation.shiftRemaining || (button.dataset.vehicleAction === 'gear_down' ? model.operation.gear <= -1 : model.operation.gear >= model.profile.gears);
  }
  return model;
}

function updateVehicleUI() {
  const p = player(), status = getVehicleCrewStatus(game, p?.id), v = status.vehicle;
  const mounted = !!status.mounted, driver = mounted && status.seat === 'driver';
  const tank = v?.kind === 'tank', vehicleLabel = tank ? 'Tank' : 'APC';
  const condition = tankConditionGuidance(v, { bind, touch, seat: status.seat });
  const host = touch ? $('touchVehicleCrewHost') : vehicleCrewHome;
  if ($('vehicleCrew').parentElement !== host) host.appendChild($('vehicleCrew'));
  $('vehicleCrew').hidden = !v;
  attr($('vehicleCrew'), 'aria-label', `${vehicleLabel} crew`);
  $('crewControls').hidden = !touch && !crewPanelOpen;
  $('crewToggle').hidden = touch;
  text('crewToggle', `${crewPanelOpen ? 'Hide crew' : 'Show crew'} · ${bind('crewPanel')}`);
  attr($('crewToggle'), 'aria-expanded', touch || crewPanelOpen);
  attr($('crewToggle'), 'aria-label', `${crewPanelOpen ? 'Hide' : 'Show'} ${vehicleLabel} crew controls (${bind('crewPanel')})`);
  flag(document.body, 'mounted', mounted); flag(document.body, 'vehicle-driver', driver); flag(document.body, 'vehicle-gunner', mounted && !driver);
  text('desktopHint', desktopControlHint(p));
  text('touchGearLabel', mounted ? 'Crew' : v ? 'Board' : 'Gear');
  text('touchGearTitle', mounted ? `${vehicleLabel} crew` : v ? `Board ${vehicleLabel} / equipment` : 'Equipment');
  attr($('touchGear'), 'aria-label', mounted ? `Open ${vehicleLabel} crew and dismount controls` : v ? `Board a nearby ${vehicleLabel} or use equipment` : 'Open equipment');
  text('moveStickLabel', mounted ? driver ? condition && !condition.capabilities.canMove ? 'IMMOBILIZED' : 'DRIVE' : 'CREW DRIVES' : 'MOVE');
  attr($('moveStick'), 'aria-label', mounted ? driver ? condition?.driverHint || 'Drive thumbstick. Release to brake. Pull behind the hull to reverse.' : 'Movement unavailable from gunner station. Open Crew to control the driver.' : 'Movement thumbstick');
  attr($('moveStick'), 'aria-disabled', mounted && (!driver || condition && !condition.capabilities.canMove));
  attr($('aimStick'), 'aria-disabled', driver);
  $('vehicleFault').hidden = !mounted || !condition?.compact;
  text('vehicleFault', mounted ? condition?.compact || '' : '');
  attr($('vehicleFault'), 'data-tone', condition?.tone || 'info');
  text('crewSystems', condition?.summary || '');
  $('crewSystems').hidden = !condition?.summary;
  attr($('crewSystems'), 'data-tone', condition?.tone || 'info');
  text('crewRepair', condition?.repairText || '');
  $('crewRepair').hidden = !condition?.repairText;
  for (const [key, value] of Object.entries({ vehicle: mounted ? v?.id || '' : '', station: status.seat || '', 'vehicle-hp': mounted ? Math.ceil(v?.hp || 0) : '', 'vehicle-ammo': mounted ? tank ? v?.ammo?.cannon ?? 0 : v?.ammo?.mg ?? v?.mgAmmo ?? 0 : '' })) attr($('hud'), `data-${key}`, value);
  if (!v) { $('vehicleCompass').hidden = true; $('crewOperation').hidden = true; $('crewSpotter').hidden = true; $('crewPassengers').hidden = true; flag(document.body, 'vehicle-combined', false); flag(document.body, 'vehicle-spotter', false); flag(document.body, 'vehicle-passenger', false); return status; }
  const peers = online() ? coop.room?.players || [] : [];
  const available = mode === 'playing' && !paused && !vehicleActionPending && !soldierSelectionPending && p?.alive && !p?.downed && (!online() || coop.connected);
  $('crewToggle').disabled = !available;
  const owner = actor => {
    if (!actor) return '';
    if (actor.id === p.id) return 'you';
    const peer = peers.find(peer => peer.actorId === actor.id);
    return peer ? peer.connected ? peer.name : `${peer.name} · AI while reconnecting` : 'AI';
  };
  const ammo = tank ? v.ammo?.cannon ?? 0 : v.ammo?.mg ?? v.mgAmmo ?? 0, health = Math.max(0, Math.round(v.hp / v.maxHp * 100));
  text('crewTitle', v.name || `${vehicleLabel} crew`);
  text('crewStatus', `Hull ${health}% · ${tank ? 'Shells' : 'MG'} ${ammo}${tank && v.cannonReload > 0 ? ` · Reload ${v.cannonReload.toFixed(1)}s` : ''} · ${v.wreck ? 'Wrecked' : v.disabled ? tank ? 'Immobilized' : 'Needs repair' : status.stopped ? 'Stopped' : (status.speed < 0 ? 'Reversing' : 'Moving')}`);
  for (const seat of ['driver', 'gunner']) {
    const actor = status.stations[seat], button = $(seat === 'driver' ? 'crewDriver' : 'crewGunner'), label = seat === 'driver' ? 'Driver' : 'Gunner';
    const mine = actor?.id === p.id, taken = actor && peers.some(peer => peer.actorId === actor.id && actor.id !== p.id);
    const shortcut = touch ? '' : `${bind(seat === 'driver' ? 'crewDriver' : 'crewGunner')} · `;
    text(button, shortcut + (actor ? `${label}: ${actor.name} · ${owner(actor)}` : `Take ${seat} seat`));
    button.disabled = !available || mine || !!taken || !!actor && (!actor.alive || actor.downed) || !actor && !(mounted ? status.canSwitch : status.canBoard);
    attr(button, 'aria-pressed', mine);
    attr(button, 'aria-label', shortcut + (actor ? mine ? `You are the ${seat}` : taken ? `${label} controlled by ${owner(actor)}` : `Control ${actor.name}, the ${vehicleLabel} ${seat}` : `Board as ${seat}`));
    attr(button, 'title', !actor ? (mounted ? status.switchReason : status.boardReason) || `Take the ${seat} station` : taken ? `Assigned to ${owner(actor)}` : `Control the ${seat}`);
  }
  $('crewCompanionOption').hidden = mounted || !status.boardingCompanion || (game.humanIds?.length || 1) > 1;
  text('crewCompanionLabel', status.boardingCompanion && !status.nearbyCompanion
    ? `Bring ${status.boardingCompanion.name} · walks to the vehicle`
    : `Bring ${status.boardingCompanion?.name || 'a squadmate'} into the other seat`);
  $('crewExit').hidden = !mounted;
  text('crewExit', touch ? 'Dismount' : `${bind('crewInteract')} · Dismount`);
  $('crewExit').disabled = !available || !status.canExit;
  attr($('crewExit'), 'title', status.exitReason || `Leave the ${vehicleLabel} at a clear hatch`);
  const aiDriver = mounted && !driver && status.stations.driver && !(game.humanIds || [game.playerId]).includes(status.stations.driver.id);
  $('crewHold').hidden = !aiDriver; $('crewResume').hidden = !aiDriver;
  text('crewHold', touch ? 'Hold here' : `${bind('crewHold')} · Hold here`);
  text('crewResume', touch ? 'Follow route' : `${bind('crewHold')} · Follow route`);
  $('crewHold').disabled = !available || v.holdPosition;
  $('crewResume').disabled = !available || v.disabled || v.repairLocked || !v.holdPosition;
  const ordinaryHint = driver ? `${touch ? 'Left stick' : 'Movement keys'} steers. Release to brake; pull behind the hull to reverse. Gunner fires independently.` : `${touch ? 'Right stick: aim; outer ring: fire.' : `Mouse: aim; ${bind('fire')}: shoot.`} ${aiDriver ? touch ? 'Your AI driver follows the mission route; Hold here stops it.' : `${bind('crewHold')}: AI driver hold / resume route.` : status.stations.driver ? 'Your partner controls movement.' : `Driver seat empty: the ${vehicleLabel} stays still.`}`;
  const controlsHint = [condition?.warning || (driver ? condition?.driverHint : condition?.gunnerHint) || ordinaryHint, condition?.sightHint].filter(Boolean).join(' ');
  const soldierKeys = ['soldier1','soldier2','soldier3','soldier4'].map(bind).join(' / ');
  const crewHint = mounted
    ? `${!status.canExit && status.exitReason ? status.exitReason : touch ? 'Dismount when stopped.' : `${bind('crewInteract')}: dismount when stopped.`} ${touch ? 'Select an AI crew member to control them.' : `${bind('crewDriver')}: driver · ${bind('crewGunner')}: gunner. ${soldierKeys}: switch soldiers; AI takes over.`}`
    : `${status.boardReason || (touch ? 'Choose a station; your health and equipment stay with your soldier.' : `${bind('crewInteract')}: board · ${bind('crewDriver')}: driver · ${bind('crewGunner')}: gunner. Your equipment stays with your soldier.`)}`;
  text('crewHint', [condition?.warning, mounted && !condition?.warning ? (driver ? condition?.driverHint : condition?.gunnerHint) : '', condition?.sightHint, crewHint].filter(Boolean).join(' '));
  if (mounted) {
    const stationBlocked = condition && (condition.urgent || v.wreck || (driver ? !condition.capabilities.canMove : !condition.capabilities.canFireCannon));
    text('weaponName', `${vehicleLabel} · ${driver ? 'Driver' : 'Gunner'}`);
    text('ammo', driver ? `${health}%` : ammo);
    text('reserve', driver ? 'hull' : tank ? 'cannon shells' : 'MG rounds');
    text('reloadLabel', stationBlocked ? condition.status : v.wreck ? 'WRECKED' : !tank && v.disabled ? 'REPAIR' : !driver && !ammo ? 'EMPTY' : !driver && tank && v.cannonReload > 0 ? `RELOAD ${v.cannonReload.toFixed(1)}s` : condition?.status || '');
    text('ammoExplanation', driver ? 'Vehicle hull integrity. Soldier health remains above.' : tank ? 'Cannon shells. The gun reloads between shots; side and rear hits do more damage.' : 'Mounted machine-gun ammunition. Your carried ammunition is preserved.');
    text('equipmentHint', `${controlsHint}${tank && !condition?.warning && condition?.capabilities.canFireCannon !== false ? ' Cannon fire takes six seconds to reload. Keep the front armor toward threats.' : ''}`);
    text('specialtyText', `${status.stopped ? 'STOPPED' : status.speed < 0 ? 'REVERSING' : 'MOVING'} · ${driver ? status.stations.gunner ? `${status.stations.gunner.name} on gun` : 'GUNNER EMPTY' : status.stations.driver ? `${status.stations.driver.name} driving` : 'DRIVER EMPTY'}`);
    $('touchScopeZoom').hidden = true;
    attr($('aimStick'), 'aria-label', driver ? 'The gunner controls aiming. Open Crew to control that station.' : condition?.gunnerHint || condition?.sightHint || 'Mounted gun aim thumbstick. Drag lightly to aim; cross the outer ring to fire.');
  }
  const consoleModel = updateVehicleConsole(status, p);
  return { ...status, condition, console: consoleModel };
}

async function selectCoopSoldier(id) {
  if (!coop?.connected || soldierSelectionPending || vehicleActionPending) return;
  const soldier = coop.room?.soldiers?.find(item => String(item.id) === String(id));
  if (!soldier || soldier.claimedBy === coop.session?.playerId) return;
  if (soldier.claimedBy) { toast('That soldier is already assigned to your squad mate. Choose a free soldier.'); return; }
  if (!soldier.alive || soldier.downed) { toast('Choose a soldier who can still move and fight.'); return; }
  if (!coop.game) { toast('Waiting for the squad state. Try again in a moment.'); return; }
  const origin = { code: coop.room.code, playerId: coop.session.playerId, epoch: coop.room.epoch,
    mission: coop.room.mission, status: coop.room.status, difficulty: coop.room.difficulty, seed: coop.game.seed };
  const sameContext = () => coop?.session?.playerId === origin.playerId && coop.room?.code === origin.code &&
    coop.room.mission === origin.mission && coop.room.status === origin.status && coop.room.difficulty === origin.difficulty;
  const sameState = state => state?.seed === origin.seed && state.missionIndex === origin.mission;
  let timer, check;
  const confirmed = new Promise((resolve, reject) => {
    check = (state = coop?.game) => {
      if (!sameContext() || !coop.connected || !sameState(state)) { reject(new Error('The squad changed before selection was confirmed.')); return; }
      if (coop.room.epoch > origin.epoch && coop.localPlayer?.actorId === soldier.id && state.playerId === soldier.id) resolve();
    };
    timer = setTimeout(() => reject(Object.assign(new Error('Soldier selection is taking too long. Check the squad cards or try again.'), { selectionNotice: true })), 6000);
    soldierSelectionCheck = check;
  });
  soldierSelectionPending = true; clearInput(); closeOrders();
  if (game) updateHUD();
  if (coop.room) renderCoopRoom(coop.room);
  try {
    // The command result precedes its snapshot. Both must arrive before controls
    // or the success message can refer to the newly selected soldier.
    await Promise.all([coop.selectSoldier(soldier.id), confirmed]);
    if (!sameContext() || !sameState(coop.game) || coop.localPlayer?.actorId !== soldier.id || coop.game.playerId !== soldier.id) return;
    if (mode === 'playing') { if (paused) pause(false); canvas.focus({ preventScroll: true }); }
    toast(`You control ${soldier.name}.`);
  } catch (error) {
    // Server and connection errors are already shown by the client's onError.
    if (error.selectionNotice && sameContext()) toast(error.message);
  }
  finally {
    clearTimeout(timer);
    if (soldierSelectionCheck === check) soldierSelectionCheck = null;
    if (sameContext()) clearInput();
    soldierSelectionPending = false;
    if (coop.room) renderCoopRoom(coop.room);
    if (game) updateHUD();
    if (paused) updatePauseUI();
  }
}
function switchSoldier(id) {
  if (isSpectating()) { spectatorUI?.select(id); return; }
  if (mode !== 'playing' || !game || vehicleActionPending || soldierSelectionPending) return;
  if (online()) { selectCoopSoldier(id); return; }
  const next = game.squad.find(soldier => String(soldier.id) === String(id));
  if (!next || next.id === game.playerId || !selectSquadMember(game, next.id)) return;
  clearInput(); closeOrders(); placingOrder = false; placingPing = false; showMap = false; quickOrder = null;
  chooseRole(game.role); syncMapUI(); updateOrders(); updateHUD(); updatePauseUI();
  if (paused) pause(false); else canvas.focus({ preventScroll: true });
  // The selected card, equipment and radio line already identify the new soldier.
}
function toggleObservation() {
  if (player()?.vehicleId) return;
  if (canUseNightVision(player())) { toggleNightVision(); return; }
  if (!canAct() || equipmentSelection.active || !canObserve(player())) return;
  observing = !observing; pointer.fire = false;
  if (!touch) {
    equippedItem = observing ? roleProfile(player()).observationMode : 'primary';
    clearEquipmentUse();
  }
  if (observing) { actions.grenade = false; actions.rocket = false; }
  scopeWheelSteps.reset(); desktopWheelZoom.reset();
  touchInput.wasFiring = false; updateTouchIntent();
  audio.click(); updateHUD();
}
function changeScopeZoom(steps = 1, wrap = false) {
  if (!canAct() || equipmentSelection.active || !observing || roleProfile(player()).observationMode !== 'scope' || !Number.isFinite(steps)) return;
  const levels = [2, 4, 6], index = levels.indexOf(normalizeScopeZoom(scopeZoom));
  const next = wrap ? (index + Math.trunc(steps) % levels.length + levels.length) % levels.length : clamp(index + Math.trunc(steps), 0, levels.length - 1);
  scopeZoom = levels[next];
  // Changing magnification never counts as a trigger press or modifies the
  // saved ordinary camera zoom. It is a separate optic on this soldier.
  updateHUD();
}
function toggleNightVision() {
  if (!canAct() || player()?.vehicleId || equipmentSelection.active || !canUseNightVision(player())) return;
  if (game.mission.lighting !== 'night') { toast('Night vision is for night operations.'); return; }
  nightVision = !nightVision; clearEquipmentUse();
  audio.click(); updateHUD();
}
function launchRocket() {
  const p = player();
  if (canAct() && !p?.vehicleId && roleProfile(p).rockets > 0 && p.rockets > 0 && !(p.rocketCooldown > 0) && !(p.reloadTimer > 0) && !observing) actions.rocket = true;
}
function selectTouchRocket() {
  if (!canAct() || !(roleProfile(player()).rockets > 0)) return;
  // Equipping never fires. The next deliberate outer-ring gesture launches
  // one rocket and remains on the empty launcher until the player switches.
  equipItem(equippedItem === 'rocket' ? 'primary' : 'rocket');
  clearEquipmentUse(); touchInput.wasFiring = false;
  touchRocketLatched = Math.hypot(touchInput.aimX, touchInput.aimY) > 0;
  closeGear(); updateHUD();
}
function launchGrenade() {
  const p = player();
  if (canAct() && !p?.vehicleId && roleProfile(p).grenades > 0 && p.grenades > 0 && !(p.grenadeCooldown > 0) && !(p.reloadTimer > 0) && !observing) actions.grenade = true;
}

function throwableCount(p, type = selectedThrowable) { return p?.[type === 'smoke' ? 'smokes' : HAND_GRENADES[type]?.inventory] || 0; }
function canThrow(type = selectedThrowable) {
  const p = player();
  return canAct() && !p?.vehicleId && !observing && !touchInput.interact && !held('interact') && !(p?.reloadTimer > 0) &&
    (type === 'smoke' || !(p?.handThrowCooldown > 0)) && throwableCount(p, type) > 0;
}
function selectThrowable(type) {
  if (!canAct() || equipmentSelection.active || throwableDrag.pending) return;
  selectedThrowable = throwableTypes.includes(type) ? type : throwableTypes[(throwableTypes.indexOf(selectedThrowable) + 1) % throwableTypes.length];
  if (!touch) { equipItem(selectedThrowable); clearEquipmentUse(); }
  audio.click(); updateHUD();
}
function targetForThrow(vector, type = selectedThrowable) {
  const p = player(); if (!p || !vector) return null;
  const profile = HAND_GRENADES[type], range = profile ? profile.minimumRange + (profile.range - profile.minimumRange) * vector.strength : 145;
  return { x: p.x + vector.x * range, y: p.y + vector.y * range };
}
function throwSelected(type = selectedThrowable, aim = null) {
  if (!canThrow(type)) return;
  actions[type] = true; throwAim = aim; pointer.fire = false;
}

function assistAction() {
  const p = player(); if (!p || !p.alive || p.downed || p.vehicleId || !game) return null;
  if (game.scenario) return isSpectating() ? null : game.scenarioInteraction || getScenarioInteraction(soloScenario || game, p.id);
  const down = [...game.squad, ...(game.survivors || []).filter(s => s.stabilized), ...(game.allies || []).filter(s => s.visible && p.medkits > 0)].filter(s => s.alive && s.downed && s.id !== p.id && Math.hypot(s.x - p.x, s.y - p.y) < 70 && hasLineOfSight(game, p, s)).sort((a,b) => Math.hypot(a.x-p.x,a.y-p.y) - Math.hypot(b.x-p.x,b.y-p.y))[0];
  if (down) return { label: down.team === 'allied' ? 'Aid ally' : 'Revive', detail: `Hold to help ${down.name}`, progress: (down.reviveProgress || 0) / 4 };
  const objective = getObjective(game), distance = objective ? Math.hypot(p.x-objective.x,p.y-objective.y) : Infinity;
  if (objective?.kind === 'rescue' && distance < objective.radius && hasLineOfSight(game, p, objective)) return { label: 'Rescue', detail: 'Hold to stabilize the wounded', progress: objective.progress || 0 };
  if (objective?.kind === 'barricade' && distance < 85 && hasLineOfSight(game, p, objective)) return { label: 'Clear', detail: 'Hold to clear the route', progress: objective.progress || 0 };
  const missionAction = getMissionInteraction(game, p.id);
  if (missionAction && missionAction.available !== false) return missionAction;
  const fieldAction = getStoryInteraction(game, p.id);
  if (fieldAction) return { ...fieldAction, detail: `Hold to aid resident · ${fieldAction.detail.replace(/^Hold to use /, 'uses ')}` };
  if (p.hp < p.maxHp && p.medkits > 0 && !['rescue','barricade','repair'].includes(objective?.kind)) return { label: 'Bandage', detail: 'Hold to bandage yourself', progress: (p.bandageProgress || 0) / 3 };
  return null;
}
function resetStoryUI() {
  supportRequest = null;
  storyDecisionId = ''; storyCardOpen = false; storyRenderKey = '';
  $('storyRadio').hidden = true; $('storyCard').hidden = true;
  attr($('storyToggle'), 'aria-expanded', false);
  document.body.classList.remove('story-open');
}
function updateStoryUI() {
  const decision = game?.story?.activeDecision;
  const available = mode === 'playing' && !paused && !showMap && !placingOrder && !!decision;
  $('storyRadio').hidden = !available;
  flag(document.body, 'story-open', available && storyCardOpen);
  if (!decision) { if (storyDecisionId) resetStoryUI(); return; }
  if (storyDecisionId !== decision.id) { storyDecisionId = decision.id; storyCardOpen = false; storyRenderKey = ''; }
  const leader = getStoryLeaderId(game) === game.playerId;
  text('storyTeaser', `Radio · ${decision.title}`);
  text('storyToggleHint', storyCardOpen ? 'CLOSE' : touch ? 'OPEN' : bind('radio'));
  attr($('storyToggle'), 'aria-expanded', storyCardOpen);
  attr($('storyToggle'), 'aria-label', `${storyCardOpen ? 'Close' : 'Open'} radio decision: ${decision.title}`);
  $('storyCard').hidden = !storyCardOpen;
  flag(document.body, 'story-open', available && storyCardOpen);
  const key = `${game.seed}:${decision.id}:${leader}:${touch}:${JSON.stringify(decision.options)}`;
  if (key !== storyRenderKey) {
    text('storyAuthority', leader ? 'YOUR CALL · MISSION CONTINUES' : 'YOUR RECOMMENDATION · THE LEADER DECIDES');
    text('storyTitle', decision.title); text('storyDetail', decision.detail);
    $('storyOptions').innerHTML = decision.options.map((option, i) => `<button type="button" data-story-option="${escape(option.id)}"><strong>${!touch ? `<kbd>${escape(bind(i === 0 ? 'reply1' : 'reply2'))}</kbd>` : ''}${escape(option.label)}</strong><span>${escape(option.available === false ? option.disabledReason || option.detail : option.detail)}</span></button>`).join('');
    storyRenderKey = key;
  }
  for (const button of $('storyOptions').querySelectorAll('button')) button.disabled = !canAct() || decision.options.find(option => option.id === button.dataset.storyOption)?.available === false;
  const recommendation = decision.recommendation;
  const suggested = recommendation && decision.options.find(option => option.id === recommendation.optionId);
  $('storyRecommendation').hidden = !suggested;
  text('storyRecommendation', suggested ? `${recommendation.speaker || 'Squad mate'} recommends: ${suggested.label.toLowerCase()}.` : '');
  const fallback = decision.options.find(option => option.id === decision.defaultOption);
  const remaining = Math.max(0, Math.ceil(decision.deadline - game.time));
  text('storyTiming', Number.isFinite(remaining) && fallback ? `No reply: ${fallback.label.toLowerCase()} · ${remaining}s` : 'The mission continues while you read.');
  attr($('storyRadio'), 'data-decision', decision.id);
}
async function selectStoryOption(optionId) {
  const decision = game?.story?.activeDecision;
  if (!decision || !canAct() || !decision.options.some(option => option.id === optionId && option.available !== false)) return;
  const leader = getStoryLeaderId(game) === game.playerId;
  try {
    const accepted = online() ? await coop.storyChoice(decision.id, optionId) : chooseStoryOption(game, decision.id, optionId, game.playerId);
    if (accepted === false) { toast('That decision is no longer available.'); return; }
    storyCardOpen = false; updateStoryUI(); updateHUD();
    if (!leader) toast('Recommendation sent to the squad leader.');
    if (!touch) canvas.focus({ preventScroll: true });
  } catch (error) { toast(error.message || 'The radio choice could not be sent.'); }
}
function continueOperation() {
  if (!game) return;
  if (game.scenario) {
    if (online()) { runCoopAction(()=>coop.returnToLobby()); return; }
    const config=scenarioSettings();returnToMenu();scenarioBuilder.open(config);return;
  }
  const nextMission = getNextCampaignMission(game.missionIndex);
  if (online()) {
    runCoopAction(() => game.status === 'won' && nextMission !== null ? coop.continueOperation() : coop.returnToLobby());
    return;
  }
  if (game.status === 'won' && nextMission !== null) {
    const carry = campaignOutcome(game);
    if (carry) { operationPlan = { nextMission, carry }; saveOperation(); }
    selectedMission = nextMission;
  } else if (game.status === 'won' && operationPlan?.nextMission === game.missionIndex) { operationPlan = null; saveOperation(); }
  returnToMenu();
}
function openInfo(id) {
  previousDialogFocus = document.activeElement;
  if (mode === 'playing' && !paused) pause(true);
  if (id === 'settingsDialog') syncSettings();
  if (id === 'helpDialog') syncControlHints();
  $(id).showModal();
}
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('close', () => {
  controlsEditor?.cancel(false);
  const target = paused && !$('pauseOverlay').contains(previousDialogFocus) ? $('resume') : previousDialogFocus;
  target?.focus?.();
}));
document.addEventListener('click', event => {
  const button = event.target.closest('button'); if (!button) return;
  if (button.dataset.role) chooseRole(button.dataset.role);
  if (button.dataset.mission !== undefined) { selectedMission = Number(button.dataset.mission); missionMenu(); }
  if (button.dataset.dialog) openInfo(button.dataset.dialog);
  if (button.dataset.order) doOrder(button.dataset.order);
  if (button.dataset.soldier) switchSoldier(button.dataset.soldier);
  if (button.dataset.coopSoldier) selectCoopSoldier(button.dataset.coopSoldier);
  if (button.dataset.storyOption) selectStoryOption(button.dataset.storyOption);
});
$('difficulty').value = preferences.difficulty;
$('guidance').value = preferences.guidance;
$('difficulty').addEventListener('change', event => { preferences.difficulty = event.target.value; save(); });
$('guidance').addEventListener('change', event => changeSetting('guidance', event.target.value));
$('deploy').addEventListener('click', () => startMission());
$('menuSound').addEventListener('click', () => {
  preferences.sound = !preferences.sound || audio.context?.state !== 'running';
  soundUI(); if (preferences.sound) void audio.unlock().then(menuSoundLabel); save();
});
$('soundToggle').addEventListener('change', event => { preferences.sound = event.target.checked; soundUI(); if (preferences.sound) void audio.unlock().then(menuSoundLabel); save(); });
$('motionToggle').addEventListener('change', event => changeSetting('reducedMotion', event.target.checked));
$('touchToggle').addEventListener('change', event => changeSetting('touchControls', event.target.checked));
$('pauseButton').addEventListener('click', () => pause());
$('resume').addEventListener('click', () => pause(false));
$('switchRole').addEventListener('click', () => {
  if (vehicleActionPending || soldierSelectionPending) return;
  if (online()) { clearInput(); runCoopAction(() => coop.swapRoles()); return; }
  const next = game.squad.find(s => s.alive && !s.downed && s.id !== game.playerId); if (next) switchSoldier(next.id);
});
$('restart').addEventListener('click', () => online() ? runCoopAction(() => coop.restart()) : startMission(selectedMission, { restart: true }));
$('returnMenu').addEventListener('click', returnToMenu);
$('resultMenu').addEventListener('click', returnToMenu);
$('replay').addEventListener('click', () => online() ? runCoopAction(() => coop.restart()) : startMission(selectedMission, { restart: true }));
$('nextMission').addEventListener('click', continueOperation);
$('newBattlefields').addEventListener('click', () => {
  const next = MISSIONS.findIndex(mission => mission.battlefield);
  if (next < 0) return;
  selectedMission = next; missionMenu();
  document.querySelector(`[data-mission="${next}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
});
$('operationResume').addEventListener('click', () => { if (operationPlan) { selectedMission = operationPlan.nextMission; missionMenu(); } });
$('operationFresh').addEventListener('click', () => { operationPlan = null; saveOperation(); missionMenu(); toast('Fresh mission selected. Earlier operation carryover cleared.'); });
$('storyToggle').addEventListener('click', () => { if (touch) { clearInput(); closeOrders(); } storyCardOpen = !storyCardOpen; updateStoryUI(); measureSafeInsets(); });
$('storyClose').addEventListener('click', () => { storyCardOpen = false; updateStoryUI(); if (!touch) canvas.focus({ preventScroll: true }); });
$('mapToggle').addEventListener('click', toggleMap);
$('touchOrder').addEventListener('click', () => {
  if (mode !== 'playing' || paused || showMap || placingOrder || placingPing) return;
  clearInput(); closeGear(); if (storyCardOpen) { storyCardOpen = false; updateStoryUI(); } const open = document.body.classList.toggle('orders-open'); $('touchOrder').setAttribute('aria-expanded', String(open));
  updateHUD();
});
$('touchRegroup').addEventListener('click', () => {
  if (mode !== 'playing' || paused || showMap || placingOrder || placingPing || document.querySelector('dialog[open]')) return;
  clearInput(); closeOrders(); doOrder(game.role === 'leader' ? 'follow' : 'ready');
});
$('orderClose')?.addEventListener('click', closeOrders);
$('touchGear').addEventListener('click', () => {
  if (mode !== 'playing' || paused || showMap || placingOrder || placingPing || !player()?.alive || player()?.downed) return;
  const next = !gearOpen, wasObserving = observing, hadNightVision = nightVision; if (storyCardOpen) { storyCardOpen = false; updateStoryUI(); } clearInput(); observing = wasObserving; nightVision = hadNightVision; closeOrders(); gearOpen = next;
  $('touchGearTray').hidden = !next; flag(document.body, 'gear-open', next); attr($('touchGear'), 'aria-expanded', next);
  if (next) $('touchGearTray').scrollTop = 0;
  updateHUD();
});
$('touchGearClose').addEventListener('click', () => { clearInput(); closeGear(); updateHUD(); });
$('crewToggle').addEventListener('click', toggleCrewPanel);
$('crewDriver').addEventListener('click', () => chooseVehicleStation('driver'));
$('crewGunner').addEventListener('click', () => chooseVehicleStation('gunner'));
$('crewSpotter').addEventListener('click', () => chooseVehicleStation('spotter'));
$('crewPassengerSeats').addEventListener('click', event => { const seat = event.target.closest('[data-vehicle-seat]')?.dataset.vehicleSeat; if (seat) chooseVehicleStation(seat); });
for (const button of document.querySelectorAll('[data-vehicle-action]')) button.addEventListener('click', () => operateVehicleSystem(button.dataset.vehicleAction));
$('crewAmmoChoices').addEventListener('click', event => { const ammoType = event.target.closest('[data-vehicle-ammo]')?.dataset.vehicleAmmo; if (ammoType) operateVehicleSystem('ammo', { ammoType }); });
$('vehicleQuickAmmo').addEventListener('click', cycleVehicleAmmo);
$('vehicleQuickPing').addEventListener('click', pingVehicleBearing);
$('crewExit').addEventListener('click', () => operateVehicle({ action: 'exit', vehicleId: player()?.vehicleId }));
for (const [id, order] of [['crewHold', 'hold'], ['crewResume', 'advance']]) $(id).addEventListener('click', () => orderVehicleDriver(order));
$('touchPing').addEventListener('click', beginTouchPing);
$('fieldSupportButton').addEventListener('click', beginFieldSupport);
for (const [id, order] of [['armorHold', 'hold'], ['armorAdvance', 'advance']]) $(id).addEventListener('click', () => {
  if (mode !== 'playing' || paused || !player()?.alive || player()?.downed || online() && !coop.connected) return;
  clearInput(); closeOrders();
  if (online()) runCoopAction(() => coop.armorOrder(order));
  else if (!requestArmorOrder(game, order)) toast('Only the acting commander can order available armor.');
  updateHUD();
});
$('objectiveToggle').addEventListener('click', () => { objectiveExpanded = !objectiveExpanded; syncObjectiveDetails(); measureSafeInsets(); });
$('cancelOrder')?.addEventListener('click', cancelOrder);
$('touchReload').addEventListener('click', () => { if (canAct()) { if (mountedVehicleControls(game, player()).vehicle?.operation) operateVehicleSystem('reload'); else actions.reload = true; } });
$('touchSmoke').addEventListener('click', () => selectThrowable());
document.querySelectorAll('button[data-throwable]').forEach(button => button.addEventListener('click', () => selectThrowable(button.dataset.throwable)));
$('touchThrow').addEventListener('pointerdown', event => {
  if (event.button > 0 || !canThrow() || !throwableDrag.begin(event.pointerId, event.clientX, event.clientY)) return;
  event.preventDefault(); event.stopPropagation(); dragThrowable = selectedThrowable; pointer.fire = false; groundOrderTap.cancel();
  $('touchThrow').setPointerCapture(event.pointerId); $('touchThrow').classList.add('working'); document.body.classList.add('throwing'); audio.unlock();
  text('touchThrowLabel', 'Drag');
});
$('touchThrow').addEventListener('pointermove', event => {
  if (throwableDrag.pending?.id !== event.pointerId) return;
  event.preventDefault(); throwableDrag.move(event.pointerId, event.clientX, event.clientY);
  text('touchThrowLabel', throwableDrag.vector() ? 'Release' : 'Drag');
});
$('touchThrow').addEventListener('pointerup', event => {
  if (throwableDrag.pending?.id !== event.pointerId) return;
  event.preventDefault(); event.stopPropagation();
  const vector = throwableDrag.end(event.pointerId, event.clientX, event.clientY);
  if (vector) { throwSelected(dragThrowable, targetForThrow(vector, dragThrowable)); closeGear(); }
  document.body.classList.remove('throwing'); $('touchThrow').classList.remove('working'); text('touchThrowLabel', 'Drag throw');
});
for (const type of ['pointercancel', 'lostpointercapture']) $('touchThrow').addEventListener(type, event => {
  if (throwableDrag.pending?.id !== event.pointerId) return;
  throwableDrag.cancel(event.pointerId); document.body.classList.remove('throwing'); $('touchThrow').classList.remove('working'); text('touchThrowLabel', 'Drag throw');
});
// Keyboard and assistive button activation uses the soldier's current aim.
$('touchThrow').addEventListener('click', event => { if (event.detail === 0) throwSelected(); });
$('touchObserve').addEventListener('click', () => { toggleObservation(); closeGear(); measureSafeInsets(); });
$('touchScopeZoom').addEventListener('click', () => { changeScopeZoom(1, true); });
$('touchNightVision').addEventListener('click', () => { toggleNightVision(); closeGear(); measureSafeInsets(); });
$('touchRocket').addEventListener('click', selectTouchRocket);
$('touchGrenade').addEventListener('click', () => { launchGrenade(); closeGear(); measureSafeInsets(); });
$('touchInteract').addEventListener('pointerdown', event => {
  if (!canAct() || !assistAction() || interactionPointer !== null) return;
  event.preventDefault(); interactionPointer = event.pointerId; touchInput.interact = true;
  $('touchInteract').setPointerCapture(event.pointerId); $('touchInteract').classList.add('working'); audio.unlock();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('touchInteract').addEventListener(type, event => {
  if (interactionPointer !== event.pointerId) return;
  event.preventDefault(); interactionPointer = null; touchInput.interact = false; $('touchInteract').classList.remove('working');
});

function updateTouchIntent() {
  const intent = touchIntent({ ...touchInput, fireThreshold: preferences.touchFireThreshold, blocked: !canAct() && !canFireSidearm() });
  if (player()?.downed) { intent.moveX = 0; intent.moveY = 0; intent.sprint = false; }
  const p = player(), mounted = !!p?.vehicleId, permissions = mountedVehicleControls(game, p), driving = mounted && permissions.canDrive && !permissions.canFire;
  if (permissions.transitioning) { blockEquipmentFire(); pointer.fire = false; }
  const tankInput = syncTankWeaponInput(p);
  const scanning = observing && observationBlocksFire(player());
  const suppressFire = mounted && !permissions.canFire || driving || tankInput?.canFire === false || scanning || !!throwableDrag.pending || actions.frag || actions.flashbang || actions.smoke || touchInput.interact || held('interact');
  if (suppressFire) intent.firing = false;
  touchInput.wasFiring = intent.firing;
  flag($('aimStick'), 'aiming', intent.aiming && !intent.firing);
  flag($('aimStick'), 'firing', intent.firing);
  flag($('moveStick'), 'sprinting', intent.sprint && !suppressFire && !mounted);
  text('aimStickLabel', mounted && permissions.canSpot ? 'LOOK / PING' : mounted && !permissions.canFire ? driving ? 'GUNNER AIMS' : 'PASSENGER' : driving ? 'GUNNER AIMS' : tankInput?.canFire === false ? tankInput.requiresRelease ? 'RELEASE TO REARM' : 'CANNON OUT' : scanning ? 'SCAN' : touch && equippedItem === 'rocket' ? intent.firing ? 'LAUNCH' : 'AIM ROCKET' : intent.firing ? 'FIRE' : intent.aiming ? 'AIM' : 'AIM / FIRE');
  if (p?.downed) text('aimStickLabel', canUseDownedSidearm(p) ? intent.firing ? 'PISTOL' : 'AIM / PISTOL' : 'AWAITING AID');
  return intent;
}
function bindStick(element, kind, civilian = false) {
  const update = event => {
    const record = activeSticks.get(event.pointerId); if (!record || record.element !== element) return;
    if (Math.hypot(event.clientX-record.startX,event.clientY-record.startY) > 4) record.dragged = true;
    const vector = stickVector(event.clientX-record.x,event.clientY-record.y,record.radius);
    // A tap on the aim pad never fires; an intentional drag controls aim strength.
    const strength = kind === 'aim' && !record.dragged ? 0 : vector.magnitude;
    const x = strength ? vector.x : 0, y = strength ? vector.y : 0;
    element.querySelector('.stick-knob').style.transform = `translate(${x*record.radius}px,${y*record.radius}px)`;
    touchInput[`${kind}X`] = x; touchInput[`${kind}Y`] = y;
    if (kind === 'aim') touchInput.aimStrength = strength;
    if (!civilian) updateTouchIntent();
  };
  element.addEventListener('pointerdown', event => {
    if (!(civilian ? canMoveCivilian() : canAct() || kind === 'aim' && canFireSidearm()) || event.button > 0 || [...activeSticks.values()].some(record => record.kind === kind)) return;
    const p = player();
    const permissions = mountedVehicleControls(game, p);
    if (p?.vehicleId && (kind === 'aim' && !permissions.canFire && !permissions.canSpot || kind === 'move' && !permissions.canDrive)) return;
    event.preventDefault(); pointer.fire = false; pointer.valid = false;
    const rect = element.getBoundingClientRect(), base = element.querySelector('.stick-base')?.getBoundingClientRect() || rect;
    const knob = element.querySelector('.stick-knob').getBoundingClientRect();
    const radius = Math.min(base.width, base.height) * .34;
    const cx = rect.left+rect.width/2, cy = rect.top+rect.height/2;
    const origin = thumbOrigin(kind, event.clientX, event.clientY, cx, cy);
    // Account for the knob at full deflection as well as the resting circle.
    const footprint = { width: Math.max(base.width, radius * 2 + knob.width), height: Math.max(base.height, radius * 2 + knob.height) };
    const display = thumbDisplayOrigin(event.clientX, event.clientY, rect, footprint, canvasRect);
    if (!origin || !display) return;
    const { x, y } = origin;
    element.style.setProperty('--stick-origin-x',`${display.x-cx}px`); element.style.setProperty('--stick-origin-y',`${display.y-cy}px`);
    element.setPointerCapture(event.pointerId); element.classList.add('active');
    activeSticks.set(event.pointerId,{element,kind,x,y,radius,startX:event.clientX,startY:event.clientY,dragged:false});
    update(event); audio.unlock();
  });
  element.addEventListener('pointermove', event => { if (!activeSticks.has(event.pointerId)) return; event.preventDefault(); update(event); });
  const release = event => {
    const record = activeSticks.get(event.pointerId); if (!record || record.element !== element) return;
    activeSticks.delete(event.pointerId); touchInput[`${kind}X`] = 0; touchInput[`${kind}Y`] = 0;
    if (kind === 'aim') { touchInput.aimStrength = 0; touchInput.wasFiring = false; touchAim = null; }
    element.querySelector('.stick-knob').style.transform = 'translate(0,0)'; element.classList.remove('active','aiming','firing','sprinting');
    element.style.removeProperty('--stick-origin-x'); element.style.removeProperty('--stick-origin-y');
    if (!civilian) updateTouchIntent();
  };
  element.addEventListener('pointerup', release); element.addEventListener('pointercancel', release); element.addEventListener('lostpointercapture', release);
}
bindStick($('moveStick'), 'move'); bindStick($('aimStick'), 'aim');
bindStick($('civilianMoveStick'), 'move', true);

function screenPoint(event) { return clientToCanvasPoint(event.clientX, event.clientY, canvasRect, { width: renderer.width, height: renderer.height }); }
canvas.addEventListener('wheel', event => {
  if (isSpectating()) { spectatorUI?.wheel(event, screenPoint(event)); return; }
  if (touch || mode !== 'playing' || paused || showMap || placingOrder || placingPing ||
      soldierSelectionPending || !player() || document.querySelector('dialog[open]') ||
      !$('coopOverlay').hidden || online() && !coop.connected) {
    desktopWheelZoom.reset(); equipmentWheelSteps.reset(); scopeWheelSteps.reset(); return;
  }
  if (equipmentSelection.active || held('equipmentSelect')) {
    desktopWheelZoom.reset(); scopeWheelSteps.reset();
    if (!equipmentSelection.active) return;
    const steps = equipmentWheelSteps.apply(event);
    if (steps === null) return;
    event.preventDefault();
    if (steps) equipmentSelection.cycle(player(), steps);
    syncEquipmentUI();
    return;
  }
  if (observing && roleProfile(player()).observationMode === 'scope' && canAct()) {
    desktopWheelZoom.reset();
    const steps = scopeWheelSteps.apply(event);
    if (steps === null) return;
    event.preventDefault();
    if (steps) changeScopeZoom(-steps);
    return;
  }
  scopeWheelSteps.reset();
  const next = desktopWheelZoom.apply(event, preferences.cameraZoom);
  if (next === null) return;
  event.preventDefault();
  if (next !== preferences.cameraZoom) setDesktopCameraZoom(next);
}, { passive: false });
canvas.addEventListener('pointermove', event => {
  if (isSpectating()) { spectatorUI?.pointerMove(event, screenPoint(event)); return; }
  groundOrderTap.move(event.pointerId,event.clientX,event.clientY);
  const point = screenPoint(event); if (!point) return;
  pointer.x = point.x; pointer.y = point.y; pointer.valid = !touch && event.pointerType !== 'touch' && (point.inside || held('fire'));
  if (pointer.valid) recordGuidance('aim', { x: point.x, y: point.y, canAct: canAct() });
});
canvas.addEventListener('pointerleave', () => { if (!held('fire')) pointer.valid = false; });
function pingLocation(point) {
  if (mode !== 'playing' || paused || soldierSelectionPending || document.querySelector('dialog[open]') || !player()?.alive || player()?.downed || online() && !coop.connected || !point) return;
  const scene = game, epoch = onlineEpoch;
  const accepted = () => {
    if (game !== scene && (!online() || onlineEpoch !== epoch)) return;
    recordGuidance('ping', { accepted: true });
    toast(preferences.guidance === 'simple' ? 'Ping placed. Your squad keeps its current orders.' : 'Location pinged.');
    updateHUD();
  };
  if (online()) coop.ping(point).then(accepted).catch(error => toast(error.message || 'Ping could not be placed.'));
  else if (placePing(game, point)) accepted();
}
function dispatchControl(action) {
  if (action === 'fps') { changeSetting('showFPS', !preferences.showFPS); return; }
  if (mode !== 'playing') return;
  if (action === 'pause') {
    if (paused) { pause(false); return; }
    if (isSpectating() && spectatorUI?.closeRoster(true)) return;
    if (equipmentSelection.active) { cancelEquipmentSelection(); return; }
    if (placingOrder || placingPing) { cancelOrder(); return; }
    if (showMap) { toggleMap(); return; }
    if (document.body.classList.contains('orders-open') || gearOpen) { clearInput(); closeOrders(); return; }
    if (storyCardOpen) { storyCardOpen = false; updateStoryUI(); canvas.focus({ preventScroll: true }); return; }
    pause(true); return;
  }
  if (paused) return;
  if (isCivilianObserving()) return;
  if (isSpectating()) {
    if (action === 'map') toggleMap();
    else if (/^soldier[1-4]$/.test(action)) spectatorUI?.followSlot(Number(action.slice(-1)) - 1);
    return;
  }
  if (action === 'ping') {
    const frame = renderer.scopeFrame;
    const scoped = observing && roleProfile(player()).observationMode === 'scope' && frame?.actorId === player()?.id && Number.isFinite(frame.x) && Number.isFinite(frame.y);
    if (scoped) pingLocation({ x: frame.x, y: frame.y });
    else if (pointer.valid) pingLocation(renderer.screenToWorld(pointer.x, pointer.y));
    else toast('Point at a location, then ping.');
    return;
  }
  if (action === 'map') { toggleMap(); return; }
  if (action === 'radio' && game?.story?.activeDecision && !showMap && !placingOrder) { storyCardOpen = !storyCardOpen; updateStoryUI(); measureSafeInsets(); return; }
  if (['reply1', 'reply2'].includes(action) && storyCardOpen && game?.story?.activeDecision) { const option = game.story.activeDecision.options[action === 'reply1' ? 0 : 1]; if (option) selectStoryOption(option.id); return; }
  if (/^soldier[1-4]$/.test(action)) { const soldier = game.squad[Number(action.slice(-1))-1]; if (soldier) switchSoldier(soldier.id); return; }
  if (action === 'crewPanel') { toggleCrewPanel(); return; }
  if (action === 'crewInteract') { interactWithVehicle(); return; }
  if (action === 'crewDriver' || action === 'crewGunner') { chooseVehicleStation(action === 'crewDriver' ? 'driver' : 'gunner'); return; }
  if (action === 'crewHold') { orderVehicleDriver(); return; }
  if (action === 'crewSpotter') { chooseVehicleStation('spotter'); return; }
  const operationActions = { vehicleEngine: 'engine', vehicleGearUp: 'gear_up', vehicleGearDown: 'gear_down', vehicleUnload: 'unload', vehicleService: 'service', vehicleExtinguish: 'extinguish' };
  if (operationActions[action]) { operateVehicleSystem(operationActions[action]); return; }
  if (action === 'vehicleAmmo') { cycleVehicleAmmo(); return; }
  if (action === 'reload' && mountedVehicleControls(game, player()).vehicle?.operation) { operateVehicleSystem('reload'); return; }
  if (action === 'moveOrder' && game.role === 'leader') { doOrder('move', pointer.valid ? renderer.screenToWorld(pointer.x, pointer.y) : undefined); return; }
  if (action === 'regroup') { doOrder(game.role === 'leader' ? 'follow' : 'ready'); return; }
  if (action === 'hold') { doOrder(game.role === 'leader' ? 'hold' : 'wait'); return; }
  if (action === 'assist') { doOrder(game.role === 'leader' ? 'assist' : 'help'); return; }
  if (!canAct()) return;
  if (action === 'equipmentSelect') { beginEquipmentSelection(); return; }
  if (equipmentSelection.active) { if (action === 'fire') blockEquipmentFire(); return; }
  if (action === 'fire') useEquippedItem();
  if (action === 'reload') actions.reload = true;
  if (action === 'smoke') actions.smoke = true;
  if (action === 'cycleThrowable') selectThrowable();
  if (action === 'throwThrowable') throwSelected();
  if (action === 'observe') toggleObservation();
}
canvas.addEventListener('pointerdown', event => {
  if (isSpectating()) { spectatorUI?.pointerDown(event, screenPoint(event)); return; }
  const point = screenPoint(event); if (!point?.inside || mode !== 'playing' || paused || document.querySelector('dialog[open]')) return;
  pointer.x = point.x; pointer.y = point.y; pointer.valid = true;
  if (event.pointerType === 'touch') {
    // Ground taps are handled here; do not generate a second mouse action.
    event.preventDefault();
    pointer.valid = false;
    if (gearOpen) { clearInput(); closeGear(); return; }
    const action = touchGroundAction({ role: game.role, map: showMap, order: placingOrder, ping: placingPing, active: canAct() || showMap || placingOrder || placingPing });
    if (action && event.button <= 0 && groundOrderTap.begin(event.pointerId,event.clientX,event.clientY,event.timeStamp)) canvas.setPointerCapture(event.pointerId);
    return;
  }
  desktopPointerId = event.pointerId;
  // Keep position tracking when a held button leaves the canvas. Do not cancel
  // this pointerdown: desktop button changes are handled by mousedown below.
  if (canAct()) canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('mousedown', event => {
  if (isSpectating()) { event.preventDefault(); return; }
  if (event.sourceCapabilities?.firesTouchEvents) return;
  const point = screenPoint(event); if (!point?.inside || mode !== 'playing' || paused || document.querySelector('dialog[open]')) return;
  pointer.x = point.x; pointer.y = point.y; pointer.valid = true;
  event.preventDefault(); canvas.focus({ preventScroll: true });
  const token = eventToken(event), mapped = actionsForToken(token, preferences.keyBindings);
  // A ping always wins over destination placement; it never becomes a move order.
  if (mapped.includes('ping')) { dispatchControl('ping'); return; }
  if (placingOrder && event.button === orderConfirmButton()) {
    const target = renderer.screenToWorld(point.x, point.y);
    if (placingOrder === 'callin') requestScenarioCallin(target); else if (placingOrder === 'support') requestSupportLocation(target); else doOrder('move', target);
    return;
  }
  if (!token) return;
  keys.add(token);
  pointer.fire = held('fire');
  for (const action of mapped) dispatchControl(action);
});
canvas.addEventListener('pointerup', event => {
  if (isSpectating()) { spectatorUI?.pointerUp(event, screenPoint(event)); return; }
  if (event.pointerType !== 'touch') return;
  if (!groundOrderTap.end(event.pointerId,event.clientX,event.clientY,event.timeStamp) || paused) return;
  const action = touchGroundAction({ role: game?.role, map: showMap, order: placingOrder, ping: placingPing, active: canAct() || showMap || placingOrder || placingPing });
  const point = screenPoint(event);
  if (!point?.inside || !action) return;
  const target = renderer.screenToWorld(point.x, point.y);
  if (placingOrder === 'callin') { requestScenarioCallin(target); return; }
  if (action === 'ping') { placingPing = false; syncMapUI(); pingLocation(target); }
  else if (action === 'support') requestSupportLocation(target);
  else doOrder('move', target);
});
// Mouse events describe every button transition. Pointer events only describe
// the first press and last release, which would miss a ping while firing.
window.addEventListener('mouseup', event => { const token = `Mouse${event.button}`; keys.delete(token); pointer.fire = held('fire'); releaseEquipmentInput(token); });
window.addEventListener('pointerup', event => {
  if (event.pointerId === desktopPointerId) {
    desktopPointerId = null;
    // A normal final pointer release can lose capture before mouseup arrives.
    // Resolve that physical release now so a mouse-bound selector commits once.
    const token = `Mouse${event.button}`; keys.delete(token); pointer.fire = held('fire'); releaseEquipmentInput(token);
  }
});
for (const type of ['pointercancel','lostpointercapture']) canvas.addEventListener(type,event => {
  if (isSpectating()) { spectatorUI?.cancelGestures(event.pointerId); return; }
  if (event.pointerType !== 'touch') {
    for (const key of [...keys]) if (key.startsWith('Mouse')) keys.delete(key);
    for (const key of [...equipmentBlockedFireTokens]) if (key.startsWith('Mouse')) equipmentBlockedFireTokens.delete(key);
    desktopPointerId = null; pointer.fire = held('fire');
    if (equipmentSelection.active && (type === 'pointercancel' || !held('equipmentSelect'))) cancelEquipmentSelection();
    equipmentFireBlocked = equipmentBlockedFireTokens.size > 0;
  }
  groundOrderTap.cancel(event.pointerId);
});
for (const type of ['contextmenu', 'auxclick']) canvas.addEventListener(type, event => event.preventDefault());
window.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]')) return;
  const overlay = !$('coopOverlay').hidden ? $('coopOverlay') : !$('pauseOverlay').hidden ? $('pauseOverlay') : !$('resultOverlay').hidden ? $('resultOverlay') : null;
  if (overlay && event.code === 'Tab') {
    const focusable = [...overlay.querySelectorAll('button, input, select')].filter(el => !el.disabled && !el.hidden && el.offsetParent !== null);
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    return;
  }
  if (overlay === $('coopOverlay') && event.code === 'Escape') { event.preventDefault(); returnToMenu(); return; }
  if (mode === 'playing' && event.code === 'Escape') { event.preventDefault(); if (!event.repeat) dispatchControl('pause'); return; }
  const field = event.target.closest?.('input, select, textarea, [contenteditable="true"]');
  // The in-mission companion checkbox has no typing mode. Keep squad/crew
  // shortcuts available after changing it, while preserving native activation.
  const companionField = field === $('crewCompanion');
  if (field && !companionField) return;
  if ((companionField || event.target.closest?.('button')) && ['Space','Enter'].includes(event.code)) return;
  const token = eventToken(event), mapped = actionsForToken(token, preferences.keyBindings);
  if (!mapped.length) return;
  if (mode !== 'playing' && !mapped.includes('fps')) return;
  event.preventDefault();
  if (!paused && mode === 'playing') keys.add(token);
  if (!event.repeat) for (const action of mapped) dispatchControl(action);
});
// Clear physical tokens even if a modifier changed while they were held.
window.addEventListener('keyup', event => { keys.delete(event.code); releaseEquipmentInput(event.code); });
window.addEventListener('blur', () => { clearInput(); if (mode === 'playing' && !paused) pause(); });
document.addEventListener('visibilitychange', () => { framePacer.reset(); frameMeter.reset(); if (document.hidden) flushCameraZoomSave(); if (document.hidden && mode === 'playing' && !paused) pause(); });
window.addEventListener('pagehide', flushCameraZoomSave);

function syncTankWeaponInput(p) {
  const permissions = mountedVehicleControls(game, p);
  const vehicle = permissions.canFire && (permissions.vehicle?.kind === 'tank' || permissions.vehicle?.operation) ? permissions.vehicle : null;
  if (!vehicle) { vehicleWeaponState = null; return null; }
  const owner = `${game.seed}:${game.missionIndex}:${p.id}:${vehicle.id}`;
  const revision = vehicle.tankDamage?.weaponRevision || 0;
  const physicalStrength = Number.isFinite(touchInput.aimStrength) ? touchInput.aimStrength : 0;
  const thresholds = touchFireThresholds(preferences.touchFireThreshold);
  if (vehicleWeaponState?.owner !== owner) vehicleWeaponState = { owner, revision, touchBlocked: false };
  else if (vehicleWeaponState.revision !== revision) {
    vehicleWeaponState.revision = revision;
    // Repair restores a component, not permission to fire a held trigger.
    // A monotonic revision also catches damage + repair between snapshots.
    blockEquipmentFire(); pointer.fire = false; touchInput.wasFiring = false;
    vehicleWeaponState.touchBlocked = physicalStrength >= thresholds.release && Math.hypot(touchInput.aimX, touchInput.aimY) > 0;
  }
  if (physicalStrength < thresholds.release || !Math.hypot(touchInput.aimX, touchInput.aimY)) vehicleWeaponState.touchBlocked = false;
  const functional = tankCapabilities(vehicle).canFireCannon;
  return { canFire: functional && !vehicleWeaponState.touchBlocked, requiresRelease: functional && vehicleWeaponState.touchBlocked };
}

function controls() {
  ensureEquipmentActor();
  const p = player();
  if (p?.downed) {
    observing = false; nightVision = false; equippedItem = 'primary';
    const intent = updateTouchIntent();
    if (!canFireSidearm()) return neutralInput();
    const length = Math.hypot(touchInput.aimX, touchInput.aimY);
    const aim = touch && intent.aiming && length > 0
      ? { x: p.x + touchInput.aimX / length * 285, y: p.y + touchInput.aimY / length * 285 }
      : pointer.valid ? renderer.screenToWorld(pointer.x, pointer.y) : null;
    return { ...neutralInput(), aimX: aim?.x ?? null, aimY: aim?.y ?? null,
      fire: !!aim && (touch ? intent.firing : held('fire') && !equipmentFireBlocked) };
  }
  const tankInput = syncTankWeaponInput(p);
  if (!canAct() && (activeSticks.size || touchInput.wasFiring || touchInput.interact)) clearInput();
  const intent = updateTouchIntent();
  if (!canAct()) { touchAim = null; return neutralInput(); }
  const selecting = !touch && equipmentSelection.active;
  const observe = !p?.vehicleId && !selecting && observing && canObserve(p);
  let moveX = (held('moveRight') ? 1 : 0) - (held('moveLeft') ? 1 : 0) + intent.moveX;
  let moveY = (held('moveDown') ? 1 : 0) - (held('moveUp') ? 1 : 0) + intent.moveY;
  let aim = pointer.valid && !showMap ? renderer.screenToWorld(pointer.x, pointer.y) : null;
  const useHeld = held('fire') && !equipmentFireBlocked && !selecting;
  let fire = useHeld && (touch || ['primary', 'scope'].includes(equippedItem)) && !showMap && !placingOrder;
  if (p && intent.aiming) {
    const stickLength = Math.hypot(touchInput.aimX,touchInput.aimY);
    aim = { x: p.x + touchInput.aimX/stickLength * 600, y: p.y + touchInput.aimY/stickLength * 600 }; fire = intent.firing;
    if (preferences.guidance === 'simple' && !observe && equippedItem !== 'rocket') {
      const direction = Math.atan2(touchInput.aimY, touchInput.aimX);
      let closest = null, score = Infinity;
      for (const enemy of game.enemies) {
        if (!enemy.alive || enemy.downed || !enemy.visible) continue;
        const distance = Math.hypot(enemy.x - p.x, enemy.y - p.y);
        const angle = Math.atan2(enemy.y - p.y, enemy.x - p.x);
        const difference = Math.abs(Math.atan2(Math.sin(angle - direction), Math.cos(angle - direction)));
        if (distance < 480 && difference < .22 && distance * difference < score && hasLineOfSight(game, p, enemy)) { closest = enemy; score = distance * difference; }
      }
      if (closest) aim = { x: closest.x, y: closest.y };
    }
  }
  // Scope camera, reticle and shot direction share the same smoothed target.
  // Never fire toward the raw stick/cursor while showing a different sight.
  const scopeAim = renderer.scopeFrame;
  if (observe && roleProfile(p).observationMode === 'scope' && scopeAim?.actorId === p?.id &&
      Number.isFinite(scopeAim.x) && Number.isFinite(scopeAim.y)) aim = { x: scopeAim.x, y: scopeAim.y };
  if (touch && equippedItem === 'rocket') {
    const thresholds = touchFireThresholds(preferences.touchFireThreshold);
    const physicalStrength = Number.isFinite(touchInput.aimStrength) ? touchInput.aimStrength : 0;
    // Aid/throwing can suppress firing without moving the thumb. Only an
    // actual inward gesture or release rearms the launcher; a blocked outward
    // gesture is also consumed so ending Aid cannot launch into the casualty.
    if (physicalStrength < thresholds.release || !Math.hypot(touchInput.aimX, touchInput.aimY)) touchRocketLatched = false;
    else if (physicalStrength >= thresholds.start && !touchRocketLatched) {
      touchRocketLatched = true;
      if (intent.firing) launchRocket();
    }
    fire = false;
  } else touchRocketLatched = false;
  const throwing = !selecting && (actions.frag || actions.flashbang || actions.smoke || actions.grenade || actions.rocket);
  if (throwAim && throwing) aim = throwAim;
  if (observe && observationBlocksFire(p) || throwableDrag.pending || throwing) fire = false;
  touchAim = intent.aiming && aim ? { ...aim, firing: fire } : null;
  if (p.vehicleId) {
    const permissions = mountedVehicleControls(game, p);
    // The authority enforces these same station permissions. Basic can combine
    // movement and fire; other stations never activate carried infantry gear.
    return { ...neutralInput(), moveX: permissions.canDrive ? moveX : 0, moveY: permissions.canDrive ? moveY : 0,
      ...(permissions.vehicle?.operation && permissions.canDrive ? vehicleDriveInput(moveX, moveY) : {}),
      aimX: aim?.x ?? null, aimY: aim?.y ?? null, fire: permissions.canFire && fire && !selecting && tankInput?.canFire !== false };
  }
  if (touchInput.interact && !assistAction()) { touchInput.interact = false; $('touchInteract').classList.remove('working'); }
  const medicalUse = !touch && equippedItem === 'medkit' && p.medkits > 0 && useHeld;
  const interact = !selecting && (held('interact') || touchInput.interact || medicalUse);
  const sprint = !interact && !observe && !throwing && !throwableDrag.pending && (held('sprint') || intent.sprint);
  if (touch) flag($('moveStick'), 'sprinting', !!intent.sprint && !interact && !observe);
  const autoReload = preferences.autoReload && (touch ? equippedItem !== 'rocket' : ['primary', 'scope'].includes(equippedItem)) && p?.ammo === 0 && p.reserve > 0 && p.reloadTimer <= 0;
  return { moveX, moveY, aimX: aim?.x ?? null, aimY: aim?.y ?? null, fire: fire && !interact && !selecting, interact,
    reload: !selecting && !throwing && (actions.reload || autoReload), smoke: !selecting && actions.smoke,
    grenade: !selecting && actions.grenade && !interact, rocket: !selecting && actions.rocket && !interact,
    frag: !selecting && actions.frag && !interact, flashbang: !selecting && actions.flashbang && !interact,
    observe, scopeZoom: normalizeScopeZoom(scopeZoom), nightVision: nightVision && canUseNightVision(p), sprint };
}

function updateHUD() {
  if (!game) return;
  syncCombatPresentation();
  updateScenarioHUD();
  if (isCivilianObserving()) { measureSafeInsets(); return; }
  syncCrewRegroupHint();
  ensureEquipmentActor();
  syncEquipmentUI();
  const p = player(), objective = getObjective(game), shared = online();
  const support = fieldSupportState();
  $('fieldSupport').hidden = !support?.enabled;
  $('fieldSupportButton').disabled = !support?.available || !!supportRequest || !p?.alive || p?.downed || shared && !coop.connected;
  text('fieldSupportStatus', support?.text || 'Relief reserve ready.');
  const armor = (game.vehicles || []).filter(v => v.team !== 'enemy' && v.armored && !v.wreck);
  $('armorSupport').hidden = !armor.length || !!p?.vehicleId;
  const commandsArmor = mode === 'playing' && !paused && p?.alive && !p?.downed && !soldierSelectionPending && (!shared || coop.connected) && (getStoryLeaderId(game) === p?.id || p?.vehicleSeat === 'gunner');
  $('armorHold').disabled = !commandsArmor || armor.every(v => v.holdPosition);
  $('armorAdvance').disabled = !commandsArmor || armor.every(v => v.repairLocked || v.disabled);
  text('armorSupportStatus', armor.map(v => `${v.name}: ${v.repairLocked ? 'awaiting objective' : v.disabled ? 'needs repair' : v.holdPosition ? 'holding' : v.moving ? 'moving' : 'covering'} · ${Math.round(v.hp / v.maxHp * 100)}%`).join(' / '));
  attr($('fieldSupportButton'), 'aria-label', `Request support here. ${support?.text || ''}`);
  text('objectiveTitle', objective?.title || 'Stay with the squad');
  const objectiveDetail = objective?.detail || objective?.description || '';
  text('objectiveDetail', preferences.guidance === 'simple' ? objectiveDetail.replace(/the chalk/gi, 'the squad').replace(/Account for the squad/gi, 'Bring the squad together') : objectiveDetail);
  const carriedItems = (game.operation?.items || []).filter(item => item.status === 'carried');
  text('missionCargo', carriedItems.map(item => `${item.carrierId === game.playerId ? 'Carrying' : game.squad.find(soldier => soldier.id === item.carrierId)?.name || 'Squad'}: ${item.label}`).join(' · '));
  style($('objectiveProgress'), 'width', `${Math.round(clamp(Number(objective?.progress) || 0, 0, 1) * 100)}%`);
  text('stageNumber', `${preferences.guidance === 'expert' ? '' : 'Step '}${Math.min(game.stageIndex + 1, game.stageCount)}/${game.stageCount}`);
  text('missionClock', clock(game.time));
  if(game.scenario){
    const match=game.scenarioState||{},config=scenarioSettings(),scores=match.scores||{};
    text('stageNumber',config.gameType==='sectors'?`${Math.round(scores.blue||0)} : ${Math.round(scores.red||0)}`:isSpectating()?'OBSERVING':`${(match.team||config.team).toUpperCase()} TEAM`);
    text('missionClock',config.timeLimit?clock(Math.max(0,config.timeLimit-game.time)):clock(game.time));
  }
  text('leaderIntent', isSpectating()?`FOLLOWING ${p?.name?.toUpperCase()||'SQUAD'}${scenarioTacticLabels[p?.tactic]?' · '+scenarioTacticLabels[p.tactic]:' · Computer control'}`:game.role === 'member' ? `${game.scenario?'COMMAND':'HALE'} / ${game.leaderOrder || 'Stay together.'}` : game.order?.label || '');
  const rowKey = game.squad.map(s => s.id).join('|');
  if (rowKey !== squadRowsKey) {
    $('squad').innerHTML = game.squad.map(() => '<button type="button" class="squad-member"><strong></strong><small></small><em class="squad-owner"></em><span class="squad-tactic" hidden></span><span class="squad-health"><span></span></span></button>').join('');
    squadRows = [...$('squad').children].map(root => ({ root, name: root.querySelector('strong'), role: root.querySelector('small'), owner: root.querySelector('.squad-owner'), tactic:root.querySelector('.squad-tactic'), health: root.querySelector('.squad-health span') }));
    squadRowsKey = rowKey;
  }
  const peers = shared ? coop.room?.players || [] : [];
  game.squad.forEach((soldier, i) => {
    const row = squadRows[i], peer = peers.find(peer => peer.actorId === soldier.id), mine = soldier.id === game.playerId;
    const profile = roleProfile(soldier);
    flag(row.root, 'active', mine); flag(row.root, 'downed', soldier.downed || !soldier.alive);
    row.root.disabled = !soldier.alive || soldier.downed || vehicleActionPending || soldierSelectionPending || shared && (!coop.connected || !!peer && !mine);
    attr(row.root, 'data-soldier', soldier.id); attr(row.root, 'aria-pressed', mine);
    const ownership = mine ? isSpectating()?'Following':'You' : peer ? `${peer.name}${peer.connected ? ' · Taken' : ' · Reconnecting'}` : touch ? isSpectating()?'Tap to follow':'Tap to switch' : `Select (${bind('soldier'+(i+1))})`;
    const tactic=game.scenario&&!soldier.human&&soldier.alive&&!soldier.downed&&!soldier.vehicleId?scenarioTacticLabels[soldier.tactic]||'':'';
    const routeApproach=game.scenario&&!soldier.human&&!soldier.vehicleId?scenarioRouteLabels[soldier.routeApproach]||'':'';
    text(row.tactic,tactic);row.tactic.hidden=!tactic;attr(row.root,'data-tactic',tactic?soldier.tactic:'');
    attr(row.root,'data-route-approach',routeApproach?soldier.routeApproach:'');
    attr(row.root, 'data-human', !!peer?.connected); attr(row.root, 'title', `${soldier.name} · ${profile.label} · ${ownership}${tactic?' · '+tactic:''}${routeApproach?' · '+routeApproach+' route preference':''}`);
    attr(row.root, 'aria-label', `${soldier.name}, ${profile.label}, ${ownership}${!soldier.alive ? ', lost' : soldier.downed ? ', down' : tactic?', '+tactic:''}${routeApproach?', '+routeApproach+' route preference':''}`);
    text(row.name, soldier.name); text(row.owner, !soldier.alive ? 'Lost' : soldier.downed ? 'Needs help' : ownership);
    text(row.role, !soldier.alive ? 'LOST' : soldier.downed ? 'DOWN' : soldier.vehicleId ? `${game.vehicles.find(v => v.id === soldier.vehicleId)?.kind === 'tank' ? 'TANK' : 'APC'} ${vehicleStationLabel(soldier.vehicleSeat).toUpperCase()}` : (preferences.guidance === 'simple' ? ({leader:'Leader',grenadier:'Grenades',medic:'Medic',support:'Machine gun'}[soldier.role] || profile.label) : profile.shortLabel) + (shared && !peer && preferences.guidance !== 'simple' ? ' · AI' : ''));
    style(row.health, 'width', `${Math.round(clamp(soldier.hp / soldier.maxHp, 0, 1) * 100)}%`);
  });
  if (p) {
    const profile = roleProfile(p), launcher = profile.grenades > 0, antiTank = profile.rockets > 0, nightKit = canUseNightVision(p);
    const selectedEquipment = equipmentFor(p).find(item => item.id === equippedItem);
    const firearmEquipped = touch ? equippedItem !== 'rocket' : ['primary', 'scope'].includes(equippedItem);
    const usingOptics = canObserve(p) && observing, usingBinos = usingOptics && observationBlocksFire(p), scoped = profile.observationMode === 'scope';
    const health = clamp(Math.round(p.hp / p.maxHp * 100), 0, 100), reloading = p.reloadTimer > 0;
    text('playerName', p.name.toUpperCase()); text('healthText', `${preferences.guidance === 'simple' ? 'Health ' : ''}${health}%`); style($('healthBar'), 'width', `${health}%`);
    style($('healthBar'), 'background', health < 35 ? 'var(--danger)' : '');
    text('ammo', firearmEquipped ? p.ammo ?? 0 : selectedEquipment?.quantity ?? '—');
    text('reserve', firearmEquipped ? preferences.guidance === 'expert' ? `/ ${p.reserve ?? 0}` : `${p.reserve ?? 0} spare` : equippedItem === 'binoculars' ? observing ? 'raised' : 'lowered' : 'remaining');
    text('ammoExplanation', firearmEquipped ? preferences.guidance === 'simple' ? 'Large number: bullets ready to fire. Spare: bullets for the next reload.' : 'Loaded / spare ammunition' : selectedEquipment?.detail || '');
    text('reloadLabel', firearmEquipped ? reloading ? 'RELOADING' : p.ammo === 0 ? 'RELOAD' : '' : equippedItem === 'launcher' && p.grenadeCooldown > 0 || equippedItem === 'rocket' && p.rocketCooldown > 0 ? 'LOADING' : selectedEquipment?.available === false ? 'EMPTY' : '');
    const useHint = equippedItem === 'medkit' && assistAction() ? assistAction().detail : selectedEquipment?.useHint;
    text('equipmentHint', `Hold ${bind('equipmentSelect')} + scroll to choose · ${bind('fire')}: ${useHint || 'Use equipped item'}`);
    text('smokeCount', `${touch ? '' : bind('smoke') + ' · '}SMOKE × ${p.smokes ?? 0}`);
    const throwableHelp = { frag: 'Explodes and can hurt anyone nearby.', flashbang: 'Briefly blinds people who can see the burst, including your squad.', smoke: 'Hides movement for a short time. It does not stop bullets.' };
    text('throwableExplanation', throwableHelp[selectedThrowable]);
    text('touchSmokeQty', throwableCount(p)); text('touchSmokeLabel', throwableLabels[selectedThrowable]);
    text('touchGearHint', `${throwableHelp[selectedThrowable]} Drag Throw to aim; release to throw. Drag back to cancel.`);
    attr($('touchSmoke'), 'aria-label', `${throwableLabels[selectedThrowable]}, ${throwableCount(p)} remaining. Tap to select another grenade type.`);
    attr($('touchThrow'), 'aria-label', `Throw ${throwableLabels[selectedThrowable].toLowerCase()}. Drag to aim, release to throw. Return to the button to cancel.`);
    $('touchThrow').disabled = !canThrow();
    if (!throwableDrag.pending) text('touchThrowLabel', p.handThrowCooldown > 0 && selectedThrowable !== 'smoke' ? 'Ready soon' : 'Drag throw');
    for (const button of document.querySelectorAll('button[data-throwable]')) {
      const type = button.dataset.throwable, count = throwableCount(p, type);
      text(button.querySelector('span'), count); attr(button, 'aria-pressed', selectedThrowable === type);
      attr(button, 'aria-label', `Select ${throwableLabels[type].toLowerCase()}, ${count} remaining`);
      button.disabled = !p.alive || p.downed; flag(button, 'empty', !count);
    }
    const flashed = flashIntensity(p, game.time);
    text('flashStatus', flashed > .05 ? 'VISION RECOVERING' : '');
    attr($('flashStatus'), 'data-strength', flashed.toFixed(2));
    text('weaponName', touch ? equippedItem === 'rocket' ? 'Rocket launcher' : `${profile.weaponLabel}${nightVision && nightKit ? ' · NVG' : ''}` : equippedItem === 'scope' ? `${profile.weaponLabel} · ${scopeZoom}×` : selectedEquipment?.label || profile.weaponLabel);
    let specialty = launcher ? `${usingBinos ? 'BINOCULARS · ' : ''}40 mm × ${p.grenades ?? 0}${p.grenadeCooldown > 0 ? ' · Loading' : touch ? '' : ` · ${bind('observe')} scan / hold ${bind('equipmentSelect')} to equip`}` : p.role === 'medic' ? `MEDIC · AID × ${p.medkits ?? 0}` : scoped ? `${usingOptics ? 'SCOPED' : touch ? 'GEAR → SCOPE' : `${bind('observe')} SCOPE`} · STEADY TO FIRE` : p.role === 'heavy' ? 'ARMORED ASSAULT · SLOW & PROTECTED' : p.role === 'support' ? 'SAW · SUSTAINED FIRE' : isSquadCommander(p) ? touch ? 'LEAD · TAP GROUND TO COMMAND' : `LEAD · ${bind('moveOrder')} TO COMMAND` : 'RIFLEMAN · FLEXIBLE SUPPORT';
    if (preferences.guidance === 'simple' && !touch) {
      specialty = launcher ? `${bind('observe')}: binoculars · Hold ${bind('equipmentSelect')} + scroll: launcher (${p.grenades ?? 0} rounds)` : p.role === 'medic' ? `Aid kits: ${p.medkits ?? 0}. Hold ${bind('interact')} to help.` : scoped ? `${bind('observe')}: scope. Stand still for accurate shots; firing stays available.` : p.role === 'heavy' ? 'Extra bullet protection. Slow movement and reload; blasts bypass armor.' : p.role === 'support' ? `Machine gun: ${p.magSize}-round belt; slower reload.` : isSquadCommander(p) ? `${bind('moveOrder')} sends the squad to a point.` : 'Balanced carbine with extra ammunition and smoke.';
    }
    if (scoped) specialty = usingOptics ? `${scopeZoom}× SCOPE · ${scopeStatus(p)}${touch ? '' : ' · Wheel: magnification'}` : touch ? 'GEAR → SCOPE · 2× / 4× / 6×' : `${bind('observe')}: scope · Wheel adjusts magnification while scoped`;
    if (antiTank) specialty = `ROCKETS × ${p.rockets ?? 0}${p.rocketCooldown > 0 ? ' · LOADING' : ''} · ${touch ? 'Gear selects launcher; outer ring launches once' : `Hold ${bind('equipmentSelect')} + scroll to equip`}`;
    if (nightKit) specialty = `${nightVision ? 'NIGHT VISION ON' : 'NIGHT VISION OFF'} · ${game.mission.lighting === 'night' ? touch ? 'Gear toggles goggles' : `${bind('observe')} toggles goggles` : 'For night operations'}`;
    text('specialtyText', specialty);
    $('touchSpecialty').hidden = !canObserve(p) && !launcher && !antiTank && !nightKit;
    attr($('touchSpecialty'), 'aria-label', scoped ? 'Sniper scope' : 'Specialist equipment');
    $('touchGrenade').hidden = !launcher;
    text('touchGrenadeQty', p.grenades ?? 0); $('touchGrenade').disabled = !p.grenades || p.grenadeCooldown > 0 || reloading || usingBinos || !p.alive || p.downed;
    attr($('touchGrenade'), 'aria-label', `Launch 40 mm grenade toward your aim, ${p.grenades ?? 0} remaining${p.grenadeCooldown > 0 ? ', reloading' : ''}`);
    $('touchObserve').hidden = !canObserve(p); $('touchObserve').disabled = !p.alive || p.downed;
    attr($('touchObserve'), 'aria-pressed', usingOptics); attr($('touchObserve'), 'aria-label', `${usingOptics ? 'Lower' : 'Use'} ${scoped ? 'sniper scope' : 'binoculars'}`); text('touchObserveLabel', usingOptics ? 'Lower' : scoped ? 'Scope' : 'Binos');
    $('touchScopeZoom').hidden = !touch || !scoped || !usingOptics || !canAct();
    text('touchScopeZoomValue', `${scopeZoom}×`);
    attr($('touchScopeZoom'), 'aria-label', `Scope magnification ${scopeZoom} times. Tap to cycle 2, 4 and 6 times.`);
    $('touchRocket').hidden = !antiTank;
    $('touchRocket').disabled = !p.alive || p.downed;
    text('touchRocketLabel', equippedItem === 'rocket' ? 'Carbine' : 'Rocket'); text('touchRocketQty', p.rockets ?? 0);
    attr($('touchRocket'), 'aria-pressed', equippedItem === 'rocket');
    attr($('touchRocket'), 'aria-label', equippedItem === 'rocket' ? 'Switch back to carbine' : `Equip rocket launcher, ${p.rockets ?? 0} remaining. Aim and cross the right stick outer ring to launch once.`);
    $('touchNightVision').hidden = !nightKit;
    $('touchNightVision').disabled = !p.alive || p.downed || game.mission.lighting !== 'night';
    attr($('touchNightVision'), 'aria-pressed', nightVision && nightKit);
    text('touchNightVisionLabel', game.mission.lighting !== 'night' ? 'Night only' : nightVision ? 'NVG off' : 'NVG on');
    updateTouchIntent();
    attr($('aimStick'), 'aria-label', usingBinos ? 'Scan with binoculars thumbstick' : equippedItem === 'rocket' ? 'Aim rocket thumbstick. Cross the outer ring to launch once. Return inward before another launch.' : 'Aim thumbstick. Drag lightly to aim; cross the outer ring to fire.');
    flag(document.body, 'observing', usingOptics);
    for (const id of ['touchGear','touchPing','touchRegroup']) $(id).disabled = !p.alive || p.downed || soldierSelectionPending || shared && !coop.connected;
    // Soldier selection remains reachable when the current soldier is wounded.
    $('touchOrder').disabled = false;
    for (const button of $('orderButtons').querySelectorAll('button')) button.disabled = !p.alive || p.downed || soldierSelectionPending || shared && !coop.connected;
    text('touchReloadLabel', reloading ? 'Loading' : 'Reload');
    attr($('touchReload'), 'aria-label', reloading ? 'Reloading' : 'Reload weapon'); flag($('touchReload'), 'reloading', reloading);
    $('downedBanner').hidden = !p.downed && p.alive;
    text('downedTitle', p.alive ? 'YOU ARE DOWN' : 'SOLDIER LOST');
    const freeStandingSoldier = game.squad.some(s => s.id !== p.id && s.alive && !s.downed && (!shared || !peers.some(peer => peer.actorId === s.id)));
    text('downedDetail', freeStandingSoldier ? touch ? `Open ${game.role === 'leader' ? 'Squad' : 'Radio'} to choose a standing soldier.` : 'Click a free standing soldier above to take control.' : p.alive ? 'Your squad is coming to help. Stay with them.' : shared ? 'Your partner is still in the mission. Stay with the squad.' : 'Your squad could not recover you.');
    if (p.alive && p.downed) {
      const sidearm = canUseDownedSidearm(p);
      text('weaponName', 'Emergency sidearm'); text('ammo', p.sidearmAmmo ?? 0); text('reserve', 'No spare magazine');
      text('reloadLabel', sidearm ? '' : p.sidearmAmmo <= 0 ? 'EMPTY' : 'UNABLE TO FIRE');
      text('ammoExplanation', 'A few pistol rounds while conscious. You cannot move or reload.');
      text('downedTitle', p.injury?.stabilized ? 'STABILIZED · NEEDS EVACUATION' : 'WOUNDED · BLEEDING');
      text('downedDetail', `${sidearm ? touch ? 'Aim stick: limited pistol fire. ' : `${bind('fire')}: limited pistol fire. ` : ''}${freeStandingSoldier ? touch ? 'Open Squad / Radio to switch soldiers.' : 'Select a standing soldier to switch.' : 'Wait for aid.'}`);
    }
    $('touchReload').disabled = !p.alive || p.downed || reloading || !p.reserve || p.ammo === p.magSize; $('touchSmoke').disabled = !p.alive || p.downed || !!throwableDrag.pending;
  }
  const crew = updateVehicleUI();
  const assist = assistAction();
  $('touchInteract').disabled = !assist; flag($('touchInteract'), 'available', !!assist);
  const assistProgress = `${Math.round(clamp(assist?.progress || 0, 0, 1) * 100)}%`;
  if ($('touchInteract').style.getPropertyValue('--assist-progress') !== assistProgress) $('touchInteract').style.setProperty('--assist-progress', assistProgress);
  text('touchInteractLabel', assist?.label || 'Assist');
  attr($('touchInteract'), 'aria-label', assist?.detail || 'Assist — move near someone who needs help');
  const minimalGuidance = preferences.guidance === 'expert';
  const messages = game.radio.filter(m => game.time - m.time < (minimalGuidance ? 5 : touch ? 8 : 14)).slice(touch || minimalGuidance || preferences.hudDetail === 'compact' ? -1 : -2);
  const radioKey = messages.map(m => `${m.id}:${m.text}`).join('|');
  if (lastRadio !== radioKey) { $('radio').innerHTML = messages.map(m => `<div class="radio-line"><strong>${escape(m.speaker)}</strong>${escape(m.text)}</div>`).join(''); lastRadio = radioKey; }
  const interactionControl = touch ? `Hold ${(assist?.label || 'Assist').toUpperCase()}` : `Hold ${bind('interact')}`;
  const assistHint = assist ? `${interactionControl} to ${assist.detail.replace(/^Hold to /,'').replace(/[.]$/,'')}.` : '';
  const interactText = shared ? assistHint : typeof game.interactionPrompt === 'string' ? game.interactionPrompt : '';
  let hint = interactText || assistHint;
  if (!hint && p && objective?.interaction && Math.hypot(p.x - objective.x, p.y - objective.y) < (objective.radius || 60) + 20 && hasLineOfSight(game, p, objective)) hint = touch ? 'Hold ASSIST to work on the objective.' : `Hold ${bind('interact')} to work on the objective.`;
  if (!hint && !touch && preferences.guidance === 'simple' && game.time < 13) hint = game.role === 'leader' ? `Follow the amber marker. ${bind('moveOrder')} sends the squad there.` : 'Stay near Hale. He will lead you to the objective.';
  if (touch) hint = minimalGuidance ? '' : assist ? assist.detail : preferences.guidance === 'simple' && game.role === 'leader' && game.time < 8 ? 'Tap ground to move the squad · Regroup brings them back' : '';
  if (!hint && observing && !(touch && minimalGuidance)) hint = roleProfile(p).observationMode === 'scope' ? touch ? 'Scope · Tap magnification to change zoom · Outer ring fires' : `Scope · Wheel: magnification · Settle for accuracy · ${bind('observe')} to lower` : touch ? 'Binoculars · Aim stick scans · Tap Lower to fight' : `Binoculars · Mouse to scan · ${bind('observe')} to lower`;
  const house = p ? buildingAt(game.world, p) : null;
  const scene = `${game.seed}:${game.missionIndex}:${game.playerId}`;
  if (interiorNotice.scene !== scene || interiorNotice.id !== (house?.id || '')) interiorNotice = { scene, id: house?.id || '', at: game.time };
  if (!hint && p?.alive && !p.downed && preferences.guidance !== 'expert' && !showMap && !placingOrder) {
    if (house && game.time - interiorNotice.at < 4) hint = 'Inside · Doorways stay exposed';
    else if (!house && game.world.buildings.some(b => b.enterable && b.doors?.some(d => Math.hypot(p.x - d.x, p.y - d.y) < 65))) hint = 'Open doorway · Walk inside';
  }
  attr($('hud'), 'data-building', house?.id || '');
  const coaching = p?.vehicleId ? null : contextualGuidance({ game, player: p, assist, objective, guidance: preferences.guidance, bind, observing, inside: !!house, touch });
  if (!touch && !showMap && !placingOrder && coaching) hint = `${coaching.title}. ${coaching.body}`;
  if (crew.vehicle && !crew.mounted && !assist && preferences.guidance !== 'expert') hint = `${crew.vehicle.kind === 'tank' ? 'Tank' : 'APC'} nearby · ${touch ? 'Tap Board to choose driver or gunner.' : `${bind('crewInteract')}: board · ${bind('crewDriver')}: driver · ${bind('crewGunner')}: gunner · ${bind('crewPanel')}: crew`}`;
  if (crew.mounted && preferences.guidance !== 'expert') hint = crew.seat === 'driver' ? `${touch ? 'Left stick' : 'Movement keys'}: steer · Release: brake · ${touch ? 'Pull behind hull: reverse' : `${bind('crewGunner')}: gunner · ${bind('crewInteract')}: dismount`}` : `${touch ? 'Right stick: aim and fire · Crew: driver / dismount' : `Mouse: aim · ${bind('fire')}: fire · ${bind('crewDriver')}: driver · ${bind('crewHold')}: AI hold / resume · ${bind('crewInteract')}: dismount`}`;
  if (crew.console && crew.mounted) hint = enhancedCrewHint(crew.console, p);
  if (crew.mounted && crew.condition?.warning) hint = crew.condition.warning;
  else if (crew.mounted && !crew.console && crew.condition && preferences.guidance !== 'expert') {
    const faultHint = crew.seat === 'driver' ? crew.condition.driverHint : crew.condition.gunnerHint;
    if (faultHint || crew.condition.sightHint) hint = [faultHint, crew.condition.sightHint].filter(Boolean).join(' ');
  }
  if (isSpectating() || showMap || placingOrder || placingPing || gearOpen || document.body.classList.contains('orders-open')) hint = '';
  attr($('contextHint'), 'data-tone', crew.mounted && crew.condition?.compact ? crew.condition.tone : coaching?.tone || 'info');
  text('objectiveExplanation', preferences.guidance === 'expert' ? '' : isSpectating() ? objective?.description || '' : explainObjective(objective, { guidance: preferences.guidance, bind, role: game.role, touch, crewMission: game.vehicles.some(vehicle => vehicle.crewEnabled) }));
  const squadRoute=game.scenario?scenarioRouteLabels[game.squad.find(a=>!a.human&&a.alive&&!a.vehicleId&&scenarioRouteLabels[a.routeApproach])?.routeApproach]:'';
  const squadHelp=isSpectating() ? 'Select a soldier to follow. The computer keeps control.' : touch ? (shared ? 'Tap a free soldier to switch. Your partner’s soldier shows their name.' : 'Highlighted soldier: you. Tap another standing soldier to switch.') : shared ? 'Click any free soldier to take control. Your partner’s soldier is labelled with their name.' : 'Highlighted name: you. Click another standing soldier to control them.';
  text('squadApproach',squadRoute?'AI approach preference · '+squadRoute:'');$('squadApproach').hidden=!squadRoute;
  text('squadExplanation',squadHelp);
  updateGuidance();
  text('contextHint', hint); style($('desktopHint'), 'visibility', preferences.guidance === 'expert' ? 'hidden' : 'visible');
  updateStoryUI();
  for (const [key,value] of Object.entries({ stage: game.stageIndex, status: game.status, role: game.role, online: shared, room: shared ? coop.room?.code || '' : '', humans: shared ? game.humanIds?.length || 0 : 1, player: game.playerId, specialty: p?.role || '', observing: observing && canObserve(p), 'scope-zoom': scopeZoom, 'night-vision': nightVision && canUseNightVision(p), rockets: p?.rockets ?? 0, equipment: equippedItem, grenades: p?.grenades ?? 0, frags: p?.frags ?? 0, flashbangs: p?.flashbangs ?? 0, throwable: selectedThrowable, flash: flashIntensity(p, game.time).toFixed(2), seed: game.seed, order: game.order?.type || '', 'order-x': Math.round(game.order?.x || 0), 'order-y': Math.round(game.order?.y || 0) })) attr($('hud'), `data-${key}`, value);
  measureSafeInsets();
}

function finishMission() {
  mode = 'result'; paused = false; $('pauseOverlay').hidden = true; clearInput(); closeOrders();
  if (!audio.finishTankDestruction(game)) audio.setScene('paused');
  updateGuidance();
  const won = game.status === 'won';
  const fitSquad = game.squad.filter(s => s.alive && !s.downed).length;
  const harmed = game.stats.civilianHarm || 0;
  if (won && !game.scenario) {
    preferences.completed[game.mission.id] = { time: Math.round(game.time), squad: fitSquad, civilianHarm: harmed, role: game.role };
    save();
  }
  $('resultEyebrow').textContent = won ? 'MISSION COMPLETE' : 'MISSION ENDED';
  $('resultTitle').textContent = won ? (harmed ? 'Extraction complete.' : 'Accounted for.') : 'The line went quiet.';
  $('resultDescription').textContent = game.endReason || (won ? 'The squad reached the end of its orders.' : 'Your squad could not complete the mission. Regroup and try again.');
  const stats = [[`${fitSquad} / ${game.squad.length}`, 'Squad standing'], [String(game.stats.rescued || 0), 'People rescued'], [String(harmed), 'Civilians harmed'], [clock(game.time), 'Time in the field']];
  $('resultStats').innerHTML = stats.map(([value,label]) => `<div class="result-stat"><strong>${escape(value)}</strong><span>${escape(label)}</span></div>`).join('');
  resetStoryUI();
  const summary = (game.story?.summary || []).filter(item => typeof item === 'string').slice(-8);
  const log = (game.story?.log || []).filter(item => item && typeof item.text === 'string').slice(-10);
  $('storyDebrief').hidden = !summary.length && !log.length;
  $('storySummary').innerHTML = summary.map(item => `<li>${escape(item)}</li>`).join('');
  $('storyLog').innerHTML = log.map(item => `<li><time>${clock(Number(item.time) || 0)}</time><span><strong>${escape(item.speaker || 'FIELD')}</strong> ${escape(item.text)}</span></li>`).join('');
  const nextChapter = getNextCampaignMission(game.missionIndex);
  text('operationCarryHint', won && nextChapter !== null ? 'Continue operation to carry supply costs, fatigue, and civilian consequences into the next mission. Each chapter assembles a new squad state.' : game.mission.category === 'side' ? 'This standalone operation does not change the four-chapter campaign. Replay to try another approach.' : 'These decisions belong to this playthrough. Replay to take a different approach.');
  $('nextMission').hidden = !won;
  $('nextMission').textContent = nextChapter !== null ? 'CONTINUE OPERATION' : 'RETURN TO FIELD ORDERS';
  $('replay').disabled = false; $('nextMission').disabled = false; $('coopResultWait').hidden = true; $('resultMenu').textContent = 'Back to field orders';
  if (online()) {
    $('nextMission').hidden = !coop.isHost; $('nextMission').textContent = won && nextChapter !== null ? 'CONTINUE WITH SQUAD' : 'SQUAD BRIEFING';
    $('replay').disabled = !coop.isHost; $('replay').textContent = 'Replay with squad';
    $('coopResultWait').hidden = coop.isHost; $('resultMenu').textContent = 'Leave squad';
  } else $('replay').textContent = 'Replay mission';
  $('resultOverlay').hidden = false;
  if (game.scenario) {
    const draw=game.status==='draw';
    text('resultEyebrow',isSpectating()?'BATTLE COMPLETE':draw?'DRAW':won?'OPERATION COMPLETE':'OPERATION ENDED');
    text('resultTitle',isSpectating()?'The battle is over.':draw?'No decisive result.':won?'Objective secured.':'Operation lost.');
    text('operationCarryHint',`Map seed ${scenarioSettings()?.mapSeed} · Scenario seed ${game.seed}. Replay uses the same setup.`);
    $('nextMission').hidden=online()&&!coop.isHost;
    text('nextMission',online()?'ROOM BRIEFING':'EDIT THIS SETUP');
    text('replay',online()?'Replay with room':'Replay this setup');
  }
  (online() && !coop.isHost ? $('resultMenu') : won ? $('nextMission') : $('replay')).focus();
}

function updatePauseUI() {
  const shared = online();
  $('pauseTitle').textContent = shared ? 'Field menu.' : 'Paused.';
  $('pauseDescription').textContent = shared ? (coop.connected ? 'The online battle continues while this menu is open.' : onlineConnection === 'error' ? 'The connection ended. Leave this room to create or join another.' : isSpectating() ? 'Reconnecting to your room. Your place stays reserved for a short time.' : 'Reconnecting to your squad. Your soldier is covered by AI while disconnected.') : isSpectating() ? 'The battle is paused. Resume to use the viewing controls.' : 'The squad is waiting.';
  $('switchRole').textContent = shared ? 'Swap our soldiers (host)' : game?.role === 'leader' ? 'Switch to squad member' : 'Take command of the squad';
  $('switchRole').disabled = vehicleActionPending || soldierSelectionPending || shared && (!coop.isHost || !coop.connected || coopCommandEpoch !== null);
  $('switchRole').hidden = !shared || !!game?.scenario;
  $('soloSquadPicker').hidden = !game || isSpectating(); $('soloSwitchHint').hidden = !game || isSpectating();
  text('soloSwitchHint', shared ? 'Choose any free soldier. Your partner’s soldier stays assigned to them.' : 'Take control of any standing soldier. Your saved shortcuts work here too.');
  if (game) $('soloSquadPicker').innerHTML = game.squad.map((soldier,i) => {
    const peer = shared && coop.room?.players.find(item => item.actorId === soldier.id), mine = soldier.id === game.playerId;
    const disabled = !soldier.alive || soldier.downed || vehicleActionPending || soldierSelectionPending || shared && (!coop.connected || peer && !mine);
    const owner = mine ? 'You' : peer ? peer.name + (peer.connected ? ' · Taken' : ' · Reconnecting') : 'Select';
    return `<button type="button" data-soldier="${escape(soldier.id)}" aria-pressed="${mine}" ${disabled ? 'disabled' : ''}><strong>${escape(soldier.name)} · ${escape(owner)}</strong><small>${escape(roleProfile(soldier).label)}${!soldier.alive ? ' · Lost' : soldier.downed ? ' · Down' : !touch ? ' · '+escape(bind('soldier'+(i+1))) : ''}</small></button>`;
  }).join('');
  $('restart').textContent = shared ? game?.scenario ? 'Restart operation' : 'Restart for squad' : isSpectating() ? 'Restart battle' : 'Restart mission';
  $('restart').disabled = shared && (!coop.isHost || !coop.connected || coopCommandEpoch !== null);
  $('returnMenu').textContent = shared ? game?.scenario ? 'Leave room' : 'Leave squad' : 'Field orders';
  text('coopLobbyButton',game?.scenario?'Room briefing':'Squad briefing');
  $('coopLobbyButton').hidden = !shared || !coop.isHost;
  $('coopLobbyButton').disabled = shared && (!coop.connected || coopCommandEpoch !== null);
  $('coopPauseInfo').hidden = !shared;
  if (shared) {
    const room = coop.room;
    const humans = room?.players.filter(p => p.connected).length || 0;
    $('coopPauseSummary').textContent = `Room ${room?.code || '—'} · ${humans} human${humans === 1 ? '' : 's'} + ${4-humans} AI · You ${game?.role === 'leader' ? 'lead' : 'follow'}.${coop.isHost ? ' You host this room.' : ' Choose any free soldier above.'}`;
    if(room?.scenario){const local=coop.localPlayer;text('coopPauseSummary',`Room ${room.code} · ${humans}/${room.capacity||8} connected · ${participationLabel(local)}.${coop.isHost?' You host this room.':''} Change roles in the room briefing.`);}
  }
}

function coopMessage(text, error = false) {
  $('coopMessage').textContent = text || '';
  $('coopMessage').classList.toggle('error', error);
}
function coopError(error) {
  const message = error?.message || String(error || 'Could not connect to the squad.');
  coopBusy = false; $('coopConnect').disabled = false;
  if (!$('coopOverlay').hidden) coopMessage(message, true); else toast(message);
  if (game?.coop && !coop?.active) pause(true);
}
async function runCoopAction(action) {
  if (coopCommandEpoch !== null) return;
  const epoch = coop.room?.epoch ?? -1;
  coopCommandEpoch = epoch; coopMessage('');
  if (coop.room) renderCoopRoom(coop.room);
  try { await action(); }
  catch { coopCommandEpoch = null; /* The client's onError keeps the failure visible. */ }
  finally {
    // A command acknowledgement can arrive before its new state. Keep host
    // controls locked until that state carries the current epoch.
    if (coop.room?.epoch !== epoch) coopCommandEpoch = null;
    if (coop.room) renderCoopRoom(coop.room);
    if (paused) updatePauseUI();
  }
}
function updateCoopStatus(status) {
  onlineConnection = status.state;
  if (status.state !== 'connected') cancelVehicleTransition('The connection changed before the crew action was confirmed.');
  if (status.state !== 'connected') coopCommandEpoch = null;
  $('coopBadge').classList.toggle('reconnecting', status.state !== 'connected');
  if (status.state === 'connecting') coopMessage('Connecting to the squad service… The first connection can take a moment.');
  if (status.state === 'reconnecting') { clearInput(); coopMessage('Connection interrupted. Rejoining your squad…'); }
  if (status.state === 'connected') {
    coopBusy = false; $('coopConnect').disabled = false; coopMessage('');
    const current = new URL(location.href);
    if (current.searchParams.has('room')) { current.searchParams.delete('room'); history.replaceState(null,'',current.href); }
  }
  if (status.state === 'error') {
    coopBusy = false; $('coopConnect').disabled = false; $('coopBadge').textContent = 'OFFLINE';
    coopMessage(status.reason || 'The connection ended. Try creating or joining a squad again.', true);
    for (const id of ['coopStart','coopSwapLobby','coopMission','coopDifficulty']) $(id).disabled = true;
  }
  if (coop?.room) renderCoopRoom(coop.room);
  if (paused) updatePauseUI();
}
function participationRequest(choice) {
  if (choice === 'civilian' || choice === 'spectator') return { participantRole: choice };
  return { participantRole: 'combatant', ...(['blue','red'].includes(choice) ? { team: choice } : {}) };
}
function participationChoice(peer) {
  return peer?.participantRole === 'civilian' || peer?.participantRole === 'spectator' ? peer.participantRole : peer?.team || 'auto';
}
function participationLabel(peer) {
  if (peer?.participantRole === 'civilian') return peer.role === 'spectator' || peer.civilianLost ? 'Civilian · now spectating' : 'Civilian';
  if (peer?.participantRole === 'spectator') return 'Spectator';
  return `${peer?.team === 'red' ? 'Red' : 'Blue'} team`;
}
function participationHelp(choice) {
  if (choice === 'civilian') return 'Your own unarmed civilian. Move and run with personal sight and hearing. If you die, you become a spectator while the battle continues.';
  if (choice === 'spectator') return 'Watch both teams with a free camera or follow a unit. The online battle keeps running while you open menus.';
  return 'Control a soldier on your chosen side. Civilians and spectators can share the room. Everyone chooses their own role before deployment.';
}
function setParticipationOptions(element, config, auto = false) {
  const choices = auto ? [['auto', 'Soldier · choose an available team']] : [];
  for (const team of ['blue','red']) if (!config || config.playMode !== 'coop' || team === config.team) choices.push([team, `${team === 'blue' ? 'Blue' : 'Red'} team · soldier`]);
  choices.push(['civilian', 'Civilian · move and survive'], ['spectator', 'Spectator · free camera']);
  const options = choices.map(([value,label]) => `<option value="${value}">${label}</option>`).join('');
  if (element.innerHTML !== options) element.innerHTML = options;
}
function openCoop(kind, code = '', scenario = null, choice = null) {
  if (!coopServerURL()) { toast('The co-op service is not available in this build.'); return; }
  if (online()) returnToMenu();
  pendingScenario=scenario;
  coopDialogMode = kind; coopBusy = false;
  $('coopOverlay').hidden = false; $('coopConnectForm').hidden = false; $('coopLobby').hidden = true;
  text('coopEyebrow', scenario ? 'PRIVATE ROOM · UP TO 8 PEOPLE' : kind === 'join' ? 'JOIN A PRIVATE ROOM' : 'PRIVATE CO-OP · TWO PLAYERS');
  $('coopTitle').textContent = kind === 'join' ? 'Join a room.' : scenario ? 'Build your room.' : 'Stay together.';
  $('coopDescription').textContent = 'Two people. Four soldiers. AI fills the open positions.';
  if (scenario || kind === 'join') text('coopDescription', 'Random Operations rooms hold up to 8 people. Join a combat side, enter as your own civilian, or watch as a spectator.');
  if($('coopTeamLabel')){
    $('coopTeamLabel').hidden=!scenario&&kind!=='join';
    setParticipationOptions($('coopTeam'),kind==='join'?null:scenario,kind==='join');
    $('coopTeam').value=choice || (kind==='join'?'auto':scenario?.team||'blue');
    text('coopParticipationHelp',participationHelp($('coopTeam').value));
  }
  $('coopCodeLabel').hidden = kind !== 'join'; $('coopCode').required = kind === 'join'; $('coopCode').value = code.toUpperCase();
  $('coopName').value = preferences.callsign || 'Player';
  $('coopConnect').textContent = kind === 'join' ? 'JOIN ROOM' : scenario ? 'CREATE ROOM' : 'CREATE SQUAD'; $('coopConnect').disabled = false;
  $('coopConnectBrief').textContent = kind === 'join' ? 'Enter the shared room code. Civilian and spectator roles are available in Random Operations; campaign squads use soldier seats.' : `${MISSIONS[selectedMission].title} · ${preferences.difficulty} · You ${preferences.role === 'leader' ? 'lead as Hale' : 'play as Mercer; your friend can lead'}.`;
  if(scenario&&kind!=='join')text('coopConnectBrief',`${scenario.gameType} · ${scenario.mapType} · ${scenario.timeOfDay} · map seed ${scenario.mapSeed}`);
  coopMessage(''); $('coopName').focus();
}
function renderCoopRoom(room) {
  soldierSelectionCheck?.();
  vehicleTransitionCheck?.();
  if (!room) return;
  if (room.scenario) { renderScenarioRoom(room); return; }
  for(const id of ['scenarioTeamPicker','scenarioRoomRules','scenarioParticipants','scenarioEnableComputers'])if($(id))$(id).hidden=true;
  $('coopRoster').hidden=false;
  $('coopPickHint').hidden=false;
  text('coopEyebrow','PRIVATE CO-OP · TWO PLAYERS');
  text('coopLeave','Leave squad');
  $('coopMission').closest('label').hidden=false;$('coopDifficulty').closest('label').hidden=false;
  $('coopLoadouts').parentElement.hidden=false;$('coopSwapLobby').hidden=false;
  text('coopStart','DEPLOY SQUAD');
  if (coopCommandEpoch !== null && room.epoch !== coopCommandEpoch) coopCommandEpoch = null;
  const connected = room.players.filter(p => p.connected);
  $('coopBadge').hidden = false;
  $('coopBadge').textContent = onlineConnection === 'connected' ? `${connected.length}/2 CO-OP` : onlineConnection === 'error' ? 'OFFLINE' : 'REJOINING';
  $('coopBadge').setAttribute('aria-label', `Online squad ${room.code}, ${connected.length} player${connected.length === 1 ? '' : 's'}. Open squad details`);
  $('coopRoomCode').textContent = room.code;
  const rosterKey = JSON.stringify([room.players,room.soldiers,coop.session?.playerId,coop.connected,soldierSelectionPending,vehicleActionPending]);
  if (lastRoomRoster !== rosterKey) {
    $('coopRoster').innerHTML = (room.soldiers || []).map(soldier => {
      const peer = room.players.find(p => p.id === soldier.claimedBy), mine = peer?.id === coop.session?.playerId;
      const available = coop.connected && !soldierSelectionPending && !vehicleActionPending && (!peer || mine) && soldier.alive && !soldier.downed;
      const role = `${roleProfile(soldier).label}${isSquadCommander(soldier) ? ' · Commander' : ''}`;
      const occupant = mine ? 'You control this soldier' : peer ? `${peer.name}${peer.connected ? ' is controlling' : ' · Reconnecting'}` : 'Free · computer controlled until selected';
      const badge = mine ? 'YOU' : peer ? peer.connected ? 'TAKEN' : 'RESERVED' : !soldier.alive ? 'LOST' : soldier.downed ? 'DOWN' : 'SELECT';
      return `<button type="button" data-coop-soldier="${escape(soldier.id)}" aria-pressed="${mine}" ${!available ? 'disabled' : ''} class="coop-roster-row ${mine?'mine':''}"><span><strong>${escape(soldier.name)}</strong><small>${escape(role)} · ${escape(occupant)}</small></span><span class="coop-seat ${peer?.connected?'human':peer?'offline':''}">${badge}</span></button>`;
    }).join(''); lastRoomRoster = rosterKey;
    if (game?.coop) updateOrders();
  }
  $('coopMission').value = room.mission; $('coopDifficulty').value = room.difficulty;
  const canManage = coop.connected && coop.isHost && coopCommandEpoch === null;
  renderLoadouts('coop', room.squadRoles, canManage && room.status === 'lobby');
  $('coopMission').disabled = !canManage; $('coopDifficulty').disabled = !canManage;
  $('coopSwapLobby').disabled = !canManage || vehicleActionPending || soldierSelectionPending; $('coopStart').disabled = !canManage;
  $('coopLobbyHint').textContent = coop.isHost ? `You host the room. ${connected.length === 1 ? 'Choose any free soldier. Your friend can join now or during play.' : 'Choose any free soldier above. Hale gives orders; other soldiers keep their own jobs.'}` : 'Choose any free soldier above. The host chooses the mission and deploys the squad.';
  if (room.status === 'lobby') {
    const entering = $('coopLobby').hidden || mode !== 'menu';
    mode = 'menu'; paused = false; game = null; showMap = false; placingOrder = false; placingPing = false; onlineEpoch = null; onlineRole = null;
    clearInput(); closeOrders(); audio.setScene('menu');
    document.body.classList.add('in-menu','online'); document.body.classList.remove('touch','map-open','placing-order');
    $('menu').hidden = false; $('hud').hidden = true; $('touchControls').hidden = true; $('pauseOverlay').hidden = true; $('resultOverlay').hidden = true;
    $('coopOverlay').hidden = false; $('coopConnectForm').hidden = true; $('coopLobby').hidden = false;
    $('coopTitle').textContent = 'Squad briefing.'; $('coopDescription').textContent = 'Choose Hale, Mercer, Ames, or Webb. Click any free soldier; the computer controls the rest.';
    fit(); if (entering) $('coopStart').disabled ? $('coopCopyLink').focus() : $('coopStart').focus();
  }
  if (paused) updatePauseUI();
  if (mode === 'result') { $('replay').disabled = !canManage; $('nextMission').disabled = !canManage; $('nextMission').hidden = !coop.isHost; $('coopResultWait').hidden = coop.isHost; }
}
function renderScenarioRoom(room) {
  if(coopCommandEpoch!==null&&room.epoch!==coopCommandEpoch)coopCommandEpoch=null;
  const config=room.scenario,peers=room.players||[],connected=peers.filter(p=>p.connected);
  const local=peers.find(p=>p.id===coop.session?.playerId),choice=participationChoice(local);
  const team=local?.participantRole==='combatant'||!local?.participantRole?local?.team||config.team:null;
  const canManage=coop.connected&&coop.isHost&&coopCommandEpoch===null;
  const capacity=room.capacity||8, count=key=>peers.filter(p=>key==='blue'||key==='red'?p.team===key:p.participantRole===key).length;
  text('coopBadge',onlineConnection==='connected'?`${connected.length}/${capacity} · ${participationLabel(local).toUpperCase()}`:onlineConnection==='error'?'OFFLINE':'REJOINING');
  $('coopBadge').hidden=false;$('coopBadge').setAttribute('aria-label',`Room ${room.code}, ${participationLabel(local)}. Open room details`);
  text('coopRoomCode',room.code);
  text('coopEyebrow','PRIVATE ROOM · UP TO 8 PEOPLE');
  text('coopLeave','Leave room');
  $('coopPickHint').hidden=!team;
  const setup=$('scenarioTeamPicker');
  if(setup){
    setup.hidden=false;setParticipationOptions($('scenarioLobbyTeam'),config);$('scenarioLobbyTeam').value=choice;
    $('scenarioLobbyTeam').disabled=!coop.connected||room.status!=='lobby'||coopCommandEpoch!==null;
    text('scenarioTeamCount',`${peers.length}/${capacity} places · Blue ${count('blue')}/${config.playMode==='coop'&&config.team!=='blue'?0:config.humansPerTeam} · Red ${count('red')}/${config.playMode==='coop'&&config.team!=='red'?0:config.humansPerTeam} · ${count('civilian')} civilian${count('civilian')===1?'':'s'} · ${count('spectator')} spectator${count('spectator')===1?'':'s'}`);
    text('scenarioParticipationHelp',`${participationHelp(choice)}${room.status==='lobby'?'':' Return to the room briefing to change roles.'}`);
    $('scenarioRoomRules').hidden=false;
    text('scenarioRoomRules',`${config.gameType.toUpperCase()} · ${config.mapType} · ${config.timeOfDay} · ${config.timeLimit?Math.round(config.timeLimit/60)+' min':'no time limit'} · ${config.aiFill?'Computer soldiers fill open positions':'Unclaimed soldiers stay out'} · Map ${config.mapSeed} / orders ${config.seed}`);
  }
  $('scenarioParticipants').hidden=false;
  const people=peers.map(peer=>{
    const mine=peer.id===coop.session?.playerId;
    return `<div class="scenario-person ${mine?'mine':''}" data-participation="${escape(peer.participantRole||'combatant')}"><div><strong>${escape(peer.name)}${mine?' · You':''}${peer.id===room.hostId?' · Host':''}</strong><span>${escape(participationLabel(peer))}</span></div><small>${peer.connected?'Connected':'Reconnecting · place reserved'}</small></div>`;
  }).join('');
  if($('scenarioParticipants').innerHTML!==people)$('scenarioParticipants').innerHTML=people;
  const soldiers=team?(room.soldiers||[]).filter(soldier=>soldier.team===team):[];
  const roster=soldiers.map(soldier=>{
    const peer=peers.find(p=>p.id===soldier.claimedBy),mine=peer?.id===coop.session?.playerId;
    const available=coop.connected&&!soldierSelectionPending&&!vehicleActionPending&&(!peer||mine)&&soldier.alive!==false&&!soldier.downed;
    const occupant=mine?'You':peer?`${peer.name}${peer.connected?'':' · Reconnecting'}`:config.aiFill?'Computer':'Empty';
    const badge=mine?'YOU':peer?'TAKEN':soldier.alive===false?'LOST':soldier.downed?'DOWN':'SELECT';
    return `<button type="button" data-coop-soldier="${escape(soldier.id)}" aria-pressed="${mine}" ${available?'':'disabled'} class="coop-roster-row ${mine?'mine':''}"><span><strong>${escape(soldier.name)} · ${escape(soldier.team.toUpperCase())}</strong><small>${escape(roleProfile(soldier).label)} · ${escape(occupant)}</small></span><span class="coop-seat ${peer?.connected?'human':''}">${badge}</span></button>`;
  }).join('');
  if($('coopRoster').innerHTML!==roster)$('coopRoster').innerHTML=roster;
  $('coopRoster').hidden=!team;
  $('coopMission').closest('label').hidden=true;$('coopDifficulty').closest('label').hidden=true;
  $('coopLoadouts').parentElement.hidden=true;$('coopSwapLobby').hidden=true;
  const requiredTeams=config.playMode==='versus'?['blue','red']:[config.team];
  const needsComputers=!config.aiFill&&requiredTeams.some(side=>!count(side));
  $('coopStart').disabled=!canManage||needsComputers;
  text('coopStart','DEPLOY OPERATION');
  $('scenarioEnableComputers').hidden=!needsComputers||!coop.isHost||room.status!=='lobby';
  $('scenarioEnableComputers').disabled=!canManage;
  text('coopLobbyHint',needsComputers?'Add a soldier to each playable side, or enable computer soldiers so civilian-only rooms have a battle to observe.':coop.isHost?'Share the room link. Each person chooses their own role within the room and team limits above. Deploy when everyone is ready.':'Choose your own role above. The host starts the operation. Roles stay fixed during play; new people can still join.');
  if(room.status==='lobby'){
    const entering=$('coopLobby').hidden||mode!=='menu';
    mode='menu';paused=false;game=null;soloScenario=null;showMap=false;placingOrder=false;placingPing=false;onlineEpoch=null;onlineRole=null;lastOnlineCivilian=null;
    spectatorWatch=null;spectatorUI?.reset();
    clearInput();closeOrders();audio.setScene('menu');
    document.body.classList.add('in-menu','online');document.body.classList.remove('touch','map-open','placing-order','scenario-spectating','civilian-observing');
    $('menu').hidden=false;$('hud').hidden=true;$('touchControls').hidden=true;$('pauseOverlay').hidden=true;$('resultOverlay').hidden=true;
    $('civilianControls').hidden=true;$('spectatorUiToggle').hidden=true;$('observerMenu').hidden=true;
    $('coopOverlay').hidden=false;$('coopConnectForm').hidden=true;$('coopLobby').hidden=false;
    text('coopTitle','Operation briefing.');text('coopDescription','One room, up to 8 people. Choose your role below: soldier, civilian, or spectator. Every civilian has their own character.');
    fit();if(entering)(canManage?$('scenarioLobbyTeam'):$('coopCopyLink')).focus();
  }
  if(paused)updatePauseUI();
  if(mode==='result'){$('replay').disabled=!canManage;$('nextMission').disabled=!canManage;$('nextMission').hidden=!coop.isHost;$('coopResultWait').hidden=coop.isHost;}
}
function receiveCoopState(state) {
  soldierSelectionCheck?.(state);
  vehicleTransitionCheck?.(state);
  const room = coop?.room; if (!room || room.status === 'lobby' || !state) return;
  const fresh = onlineEpoch !== room.epoch || !game?.coop;
  const viewRole = ['civilian','spectator'].includes(state.participantRole) ? state.participantRole : state.role;
  const changedRole = onlineRole !== null && onlineRole !== viewRole;
  const lostCivilian = onlineRole === 'civilian' && viewRole === 'spectator';
  const previousCivilian = lastOnlineCivilian;
  const sameMission = game?.coop && game.seed === state.seed && game.missionIndex === state.missionIndex;
  const keepMenu = paused && sameMission;
  game = state;
  soloScenario=null;
  if (fresh) {
    spectatorWatch = null; spectatorUI?.reset();spectatorClean=false;
    resetStoryUI();
    onlineEpoch = room.epoch; if(!state.scenario)selectedMission = state.missionIndex;
    mode = 'playing'; paused = !!keepMenu; accumulator = 0; showMap = false; placingOrder = false; placingPing = false; lastRadio = ''; hudTimer = 0;
    clearInput(); closeOrders(); audio.setScene(paused ? 'paused' : 'mission');
    document.body.classList.remove('in-menu','orders-open','map-open','placing-order'); document.body.classList.add('online');
    $('menu').hidden = true; $('coopOverlay').hidden = true; $('hud').hidden = false; $('pauseOverlay').hidden = !paused; $('resultOverlay').hidden = true;
    $('missionName').textContent = game.mission.title.toUpperCase();
    syncMapUI(); if (!paused) { audio.unlock(); audio.setEnabled(preferences.sound); } fit();
    if (!document.querySelector('dialog[open]')) (paused ? $('resume') : canvas).focus({preventScroll:true});
  }
  if (isFreeSpectating()) {
    spectatorWatch ||= createScenarioSpectator();
    syncNetworkSpectatorWatch(game,spectatorWatch);
    if (lostCivilian) {
      spectatorWatch.notice='Your civilian has died. The battle continues in free-camera mode.';
      if(previousCivilian&&spectatorUI)spectatorUI.camera={mode:'free',x:previousCivilian.x,y:previousCivilian.y,zoom:.85,targetId:null};
    }
  }
  document.body.classList.toggle('scenario-spectating',isSpectating());
  $('touchControls').hidden=!touch||isSpectating();
  if (fresh || changedRole) {
    clearInput(); closeOrders(); placingOrder = false; placingPing = false; showMap = false; syncMapUI(); updateOrders();
    syncCombatPresentation();syncControlHints();measureSafeInsets();
    if (changedRole) toast(lostCivilian?'Your civilian has died. You can keep watching the battle.':viewRole==='civilian'?'You control your own civilian. Move and run to shelter.':viewRole==='spectator'?'You are watching the battle.':state.role === 'leader' ? 'You now lead the squad.' : `You now control ${player()?.name || 'a squad member'}.`);
  }
  onlineRole = viewRole;
  lastOnlineCivilian = state.civilianObserverView && state.civilianObserver ? {x:state.civilianObserver.x,y:state.civilianObserver.y} : null;
  if (paused) updatePauseUI();
  if (fresh || changedRole) { if(isSpectating())updateGuidance();else if(fresh)startGuidance();updateHUD(); }
  if (state.status !== 'playing' && mode !== 'result') finishMission();
}
async function copyCoopInvite() {
  if (!coop?.room) return;
  const invite = new URL(location.href); invite.search = ''; invite.hash = ''; invite.searchParams.set('room',coop.room.code);
  try { await navigator.clipboard.writeText(invite.href); toast('Invite link copied.'); }
  catch { toast(`Share room code ${coop.room.code} with your friend.`); }
}
function initializeCoop() {
  const url = coopServerURL();
  coop = new CoopClient({url:url || undefined,onRoom:renderCoopRoom,onState:receiveCoopState,onStatus:updateCoopStatus,onError:coopError});
  $('coopMission').innerHTML = MISSIONS.map((mission,i)=>`<option value="${i}">${escape(mission.title)}</option>`).join('');
  $('coopCreate').addEventListener('click',()=>openCoop('create'));
  $('coopJoinOpen').addEventListener('click',()=>openCoop('join'));
  $('coopConnectForm').addEventListener('submit',async event=>{
    event.preventDefault(); if(coopBusy)return;
    audio.unlock(); audio.setEnabled(preferences.sound);
    coopBusy=true; $('coopConnect').disabled=true;
    preferences.callsign=$('coopName').value.trim().slice(0,20)||'Player'; save();
    try {
      if(coopDialogMode==='join') await coop.join({code:$('coopCode').value.trim().toUpperCase(),name:preferences.callsign,...participationRequest($('coopTeam')?.value)});
      else await coop.create({name:preferences.callsign,role:preferences.role,squadRoles:preferences.squadRoles,mission:selectedMission,difficulty:preferences.difficulty,...(pendingScenario?{scenario:pendingScenario,...participationRequest($('coopTeam')?.value||pendingScenario.team)}:{})});
    } catch { /* onError owns the visible message. */ }
    finally { coopBusy=false; $('coopConnect').disabled=false; }
  });
  for(const id of ['coopClose','coopCancelConnect','coopLeave']) $(id).addEventListener('click',returnToMenu);
  for(const id of ['coopCopyLink','coopCopyPause']) $(id).addEventListener('click',copyCoopInvite);
  $('coopBadge').addEventListener('click',()=>pause(true));
  $('coopStart').addEventListener('click',()=>{ audio.unlock(); audio.setEnabled(preferences.sound); runCoopAction(()=>coop.start()); });
  $('coopSwapLobby').addEventListener('click',()=>{ if (!vehicleActionPending && !soldierSelectionPending) runCoopAction(()=>coop.swapRoles()); });
  $('coopLobbyButton').addEventListener('click',()=>runCoopAction(()=>coop.returnToLobby()));
  $('coopMission').addEventListener('change',event=>{ const mission=Number(event.target.value); runCoopAction(()=>coop.configure({mission})); });
  $('coopDifficulty').addEventListener('change',event=>{ const difficulty=event.target.value; runCoopAction(()=>coop.configure({difficulty})); });
  const invite = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  const hasInvite = /^[A-Z0-9]{6}$/.test(invite);
  if (url && coop.session && !new URLSearchParams(location.search).has('scenario') && (!hasInvite || coop.session.code === invite)) {
    $('coopOverlay').hidden=false; $('coopConnectForm').hidden=true; $('coopLobby').hidden=true;
    $('coopTitle').textContent='Rejoining your squad.'; $('coopDescription').textContent='Recovering your room and player position.';
    coop.resume().catch(()=>{
      if ($('coopOverlay').hidden) return;
      coopDialogMode='create'; $('coopConnectForm').hidden=false; $('coopConnect').textContent='CREATE SQUAD'; $('coopName').value=preferences.callsign||'Player';
      $('coopTitle').textContent='Start a fresh squad.'; $('coopDescription').textContent='The previous room could not be recovered. You can create another squad here.';
      $('coopCodeLabel').hidden=true; $('coopCode').required=false;
      $('coopConnectBrief').textContent=`${MISSIONS[selectedMission].title} · ${preferences.difficulty}`;
    });
  } else if (hasInvite) openCoop('join',invite);
}

function renderView(now) {
  syncCombatPresentation();
  syncDesktopHud();
  const followActorId = game?.coop && player()?.alive === false ? game.squad.find(s => s.alive && !s.downed)?.id : null;
  const aimActive = !touch && pointer.valid && (canAct() || canFireSidearm()) && !document.querySelector('dialog[open]');
  flag(document.body, 'desktop-aim', aimActive);
  return { time: now / 1000, menu: mode === 'menu', cleanView: isCivilianObserving() || isSpectating() && spectatorClean, paused: paused || !game?.coop && isFreeSpectating() && !!spectatorWatch?.battlePaused, spectatorCamera: isFreeSpectating() ? spectatorUI?.cameraView() : null, pointer: aimActive ? pointer : null, showMap: !isCivilianObserving() && showMap, placingOrder,
    throwableAim: canAct() && throwableDrag.pending ? { ...targetForThrow(throwableDrag.vector(), dragThrowable), type: dragThrowable } : null,
    effectEpoch: online() ? `${coop.room?.code || ''}:${coop.room?.epoch ?? ''}` : null,
    observing: !player()?.vehicleId && observing && canObserve(player()) && canAct(), scopeZoom, scopeInputEpoch,
    scopeSensitivity: preferences.scopeSensitivity, scopeSmoothing: preferences.scopeSmoothing, scopeDistance: preferences.scopeDistance,
    scopeDirection: touch && touchInput.aimStrength > 0 ? { x: touchInput.aimX, y: touchInput.aimY } : null,
    nightVision: !player()?.vehicleId && nightVision && canUseNightVision(player()) && canAct(), quickOrder: quickOrder?.until > now ? { point: quickOrder.point, active: true } : null,
    // The accessible map legend already presents the current bindings and action.
    mapHint: false,
    mapLegend: isSpectating() ? 'Both teams visible · Select a unit to follow' : 'Bright: visible now · Dim: explored · Dark: unseen · Blue: ping',
    guidance: preferences.guidance, reducedMotion: preferences.reducedMotion, bloodEffects: preferences.bloodEffects, touch: touch && mode !== 'menu', safeInsets, desktopObstacles, aim: touchAim, followActorId,
    quality: preferences.graphicsQuality, fogDensity: preferences.fogDensity, blastEffects: preferences.blastEffects, zoom: touch ? preferences.mobileCameraZoom : preferences.cameraZoom, lookahead: preferences.cameraLookahead,
    crosshair: preferences.crosshairStyle, crosshairScale: preferences.crosshairScale, aimColor: preferences.aimColor, aimLine: preferences.aimLine };
}
function updatePerformance(now) {
  if (now - statsAt < 500) return;
  statsAt = now;
  if (!preferences.showFPS) return;
  const stats = frameMeter.sample();
  const label = stats.samples > 2 ? `${stats.fps < 10 ? stats.fps.toFixed(1) : Math.round(stats.fps)} FPS · ${stats.frameMS.toFixed(1)} ms · p95 ${stats.p95.toFixed(1)} ms` : 'Measuring frame rate…';
  const network=online()?coop.latency:null;
  const connection=network?`\nPing ${Math.round(network.rtt)} ms · Update age ${Math.round(network.snapshotAgeMs)} ms${network.server?.samples?` · Server p95 ${network.server.tickP95Ms.toFixed(1)} ms`:''}`:'';
  text('performanceStats', `${label}\nCanvas 2D · ${canvas.width} × ${canvas.height}${connection}`);
  $('performanceStats').dataset.report = JSON.stringify({ ...stats, backend: 'Canvas 2D', width: renderer.width, height: renderer.height, bufferWidth: canvas.width, bufferHeight: canvas.height, quality: preferences.graphicsQuality, mode, paused, mission: game?.missionIndex ?? null, network });
}
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  ensureEquipmentActor();
  const blocked = paused || !!document.querySelector('dialog[open]');
  const watching = isSpectating() && mode === 'playing';
  const battlePaused = watching && !game?.coop && isFreeSpectating() && spectatorWatch?.battlePaused;
  const audioScene = mode === 'menu' ? 'menu' : !battlePaused && (mode === 'playing' || mode === 'result' && audio.tankAftermath) && !blocked && (!online() || coop.connected) ? 'mission' : 'paused';
  if (audio.scene !== audioScene) audio.setScene(audioScene);
  const cap = mode === 'playing' && !blocked ? preferences.frameLimit : 30;
  const dt = framePacer.next(now, cap);
  if (dt === null) return;
  const began = performance.now();
  const timingMode = `${mode}:${blocked}:${game?.missionIndex}:${preferences.graphicsQuality}:${canvas.width}:${canvas.height}`;
  if (statsMode !== timingMode) { frameMeter.reset(); statsMode = timingMode; statsAt = -Infinity; }
  if (watching && isFreeSpectating() && !blocked) spectatorUI?.tick(dt, Number(held('moveRight')) - Number(held('moveLeft')), Number(held('moveDown')) - Number(held('moveUp')));
  const view = renderView(now);
  // Input and drawing share exactly one camera transform for this frame.
  renderer.updateCamera(game || menuScene, view);
  positionEquipmentSelector();
  if (game?.coop && mode === 'playing') {
    coop.input(blocked ? neutralInput() : isCivilianObserving() ? civilianControls() : watching ? neutralInput() : controls());
    game = coop.getState(dt) || game;
    if (isFreeSpectating()) syncNetworkSpectatorWatch(game,spectatorWatch);
    actions.reload = false; actions.smoke = false; actions.grenade = false; actions.rocket = false; actions.frag = false; actions.flashbang = false; throwAim = null;
    if (!blocked && coop.connected) {
      const latency = coop.latency;
      audio.tick(game, dt, {
        presentationTime: game.time + clamp(((latency.snapshotAgeMs || 0) + (latency.rtt || 0) / 2) / 1000, 0, .25),
        epoch: `${coop.room?.code || ''}:${coop.room?.epoch ?? ''}`,
        ...(isFreeSpectating()?{observerListener:spectatorUI?.audioListener?.()}:{}),
      });
    }
    hudTimer += dt;
    if (hudTimer >= .1) { updateHUD(); hudTimer %= .1; }
    if (game.status !== 'playing') finishMission();
  } else if (game && mode === 'playing' && !blocked) {
    if (!battlePaused) accumulator += dt * (watching && isFreeSpectating() ? spectatorWatch.speed : 1);
    else accumulator = 0;
    const input = isCivilianObserving() ? civilianControls() : watching ? neutralInput() : controls();
    let count = 0;
    const maxSteps = watching ? 12 : 6;
    // Speed changes the number of fixed steps, never collision/AI step size.
    if (watching) accumulator = Math.min(accumulator, maxSteps / 60);
    while (accumulator >= 1 / 60 && count++ < maxSteps) {
      const controlledBefore = game.playerId;
      step(game, input, 1 / 60);
      if (!watching && game.playerId !== controlledBefore) {
        clearInput(); Object.assign(input, neutralInput()); closeOrders(); placingOrder = false; placingPing = false; showMap = false; quickOrder = null;
        syncMapUI(); updateOrders(); updateHUD();
        toast(`${player().name} selected · ${roleProfile(player()).label}`);
      }
      input.reload = false; input.smoke = false; input.grenade = false; input.rocket = false; input.frag = false; input.flashbang = false;
      actions.reload = false; actions.smoke = false; actions.grenade = false; actions.rocket = false; actions.frag = false; actions.flashbang = false; throwAim = null;
      accumulator -= 1 / 60;
      if (game.status !== 'playing') { finishMission(); break; }
    }
    if (mode === 'playing' && !battlePaused) audio.tick(game, dt, isFreeSpectating() ? { observerListener: spectatorUI?.audioListener?.() } : undefined);
    hudTimer += dt;
    if (hudTimer >= .1) { updateHUD(); hudTimer %= .1; }
  }
  if (game && mode === 'result' && !blocked) audio.tickTankAftermath(game, dt);
  style(canvas, 'filter', battlefieldFilter(preferences, game, view));
  renderer.render(game || menuScene, { ...view, aim: touchAim, cameraPrepared: true });
  frameMeter.record(now, performance.now() - began);
  updatePerformance(now);
}

controlsEditor = new ControlsEditor({ getBindings: () => preferences.keyBindings, onChange: bindings => changeSetting('keyBindings', bindings), onCapture: clearInput });
chooseRole(preferences.role); applySettings(); missionMenu(); audio.setScene('menu');
initializeScenarios();
initializeCoop();
for (const id of ['deploy','coopCreate','coopJoinOpen']) $(id).disabled = false;
requestAnimationFrame(frame);
