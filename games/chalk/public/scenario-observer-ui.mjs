import { selectScenarioSpectator, cycleScenarioSpectator, setScenarioSpectatorTeam, setScenarioSpectatorSpeed, setScenarioSpectatorPaused } from './scenario-spectator.mjs';
import { createSpectatorCamera, panSpectatorCamera, zoomSpectatorCamera, pickSpectatorTarget, spectatorCameraFocus } from './spectator-camera.mjs';

const clock = seconds => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')}`;
const teamName = team => team === 'red' ? 'Red' : 'Blue';
const tactics = { advance: 'Advancing', cover: 'Taking cover', pinned: 'Pinned down', overwatch: 'Covering', flank: 'Flanking', search: 'Checking contact', reload: 'Reloading', recover: 'Helping wounded', drag: 'Dragging casualty', withdraw: 'Falling back', hold: 'Holding', regroup: 'Regrouping' };
const status = target => target.status === 'active' ? tactics[target.tactic] || 'Active' : ({ downed: 'Downed · awaiting aid', lost: 'Lost', disabled: 'Disabled', burning: 'Burning', wreck: 'Destroyed' }[target.status] || target.status);

/** A local viewer: every callback changes presentation or playback, never orders
 * or actor ownership. The simulation remains authoritative for the roster. */
export class ScenarioObserver {
  constructor({ host, canvas, renderer, getState, getScenario, getWatch, getStatus, onSelection, onOverview, onPlayback, onCamera }) {
    Object.assign(this, { canvas, renderer, getState, getScenario, getWatch, getStatus, onSelection, onOverview, onPlayback, onCamera });
    this.camera = null; this.pointers = new Map(); this.rows = new Map(); this.rosterKey = ''; this.open = false;
    this.root = document.createElement('section');
    this.root.id = 'scenarioSpectator'; this.root.className = 'scenario-spectator'; this.root.hidden = true;
    this.root.setAttribute('aria-label', 'Computer battle viewer');
    this.root.innerHTML = `<div class="spectator-scoreboard"><div data-team="blue"><strong id="spectatorBlueScore"></strong><span id="spectatorBlueUnits"></span></div><div class="spectator-clock"><span>WATCHING</span><strong id="spectatorClock"></strong></div><div data-team="red"><strong id="spectatorRedScore"></strong><span id="spectatorRedUnits"></span></div></div>
      <div class="spectator-target"><div><strong id="spectatorTargetName"></strong><span id="spectatorTargetStatus"></span></div><span id="spectatorCameraMode"></span></div>
      <div class="spectator-actions"><button id="spectatorPrevious" type="button" aria-label="Follow previous unit">‹</button><button id="scenarioWatchSquad" type="button" aria-controls="spectatorRoster" aria-expanded="false">Units</button><button id="spectatorNext" type="button" aria-label="Follow next unit">›</button><button id="spectatorFollow" type="button">Follow</button><button id="spectatorPause" type="button" aria-pressed="false">Pause battle</button><label class="spectator-speed"><span class="sr-only">Battle speed</span><select id="spectatorSpeed" aria-label="Battle speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label><button id="spectatorZoomOut" type="button" aria-label="Zoom out">−</button><button id="spectatorZoomIn" type="button" aria-label="Zoom in">+</button></div>
      <p id="spectatorHint" class="spectator-hint"></p><p id="spectatorNotice" class="spectator-notice" role="status" aria-live="polite"></p>`;
    this.roster = document.createElement('section'); this.roster.id = 'spectatorRoster'; this.roster.className = 'spectator-roster'; this.roster.hidden = true;
    this.roster.setAttribute('aria-label', 'Units to follow');
    this.roster.innerHTML = `<header><h2>Follow a unit</h2><button id="spectatorRosterClose" type="button" aria-label="Close unit list">×</button></header><label class="spectator-filter">Show<select id="spectatorTeamFilter" aria-label="Filter units by team"><option value="all">Both teams</option><option value="blue">Blue team</option><option value="red">Red team</option></select></label><p id="spectatorGoal"></p><div id="spectatorUnitList" class="spectator-unit-list"></div><p class="spectator-roster-note">The whole battlefield is visible to you. Soldiers still use their own sight and reports.</p>`;
    host.append(this.root, this.roster);
    this.elements = Object.fromEntries([...this.root.querySelectorAll('[id]'), ...this.roster.querySelectorAll('[id]')].map(el => [el.id, el]));
    this.elements.spectatorPrevious.addEventListener('click', () => this.cycle(-1));
    this.elements.spectatorNext.addEventListener('click', () => this.cycle(1));
    this.elements.scenarioWatchSquad.addEventListener('click', () => this.toggleRoster());
    this.elements.spectatorRosterClose.addEventListener('click', () => this.closeRoster(true));
    this.elements.spectatorFollow.addEventListener('click', () => this.follow());
    this.elements.spectatorPause.addEventListener('click', () => {
      if (!this.available()) return;
      const watch = this.getWatch(); setScenarioSpectatorPaused(watch, !watch.battlePaused);
      this.onPlayback(); this.update();
    });
    this.elements.spectatorSpeed.addEventListener('change', event => {
      if (!this.available()) return;
      setScenarioSpectatorSpeed(this.getWatch(), event.target.value); this.onPlayback(); this.update();
    });
    this.elements.spectatorTeamFilter.addEventListener('change', event => {
      if (!this.available()) return;
      setScenarioSpectatorTeam(this.getScenario(), this.getWatch(), event.target.value); this.update();
    });
    this.elements.spectatorZoomIn.addEventListener('click', () => this.zoom(1.2));
    this.elements.spectatorZoomOut.addEventListener('click', () => this.zoom(1 / 1.2));
    this.roster.addEventListener('click', event => {
      const row = event.target.closest('[data-spectator-id]'); if (row && !row.disabled) this.select(row.dataset.spectatorId);
    });
  }

  available() { const state = this.getStatus(); return state.active && !state.paused && !document.querySelector('dialog[open]'); }
  frame() { return { camera: this.renderer.camera, width: this.renderer.width, height: this.renderer.height, safeRect: this.renderer.safeRect, world: this.getState()?.world }; }
  text(id, value) { const el = this.elements[id]; if (el.textContent !== String(value)) el.textContent = value; }
  cameraView() {
    const target = this.getState()?.spectatorTarget;
    if (!this.camera) this.camera = createSpectatorCamera(target, .85);
    this.camera.targetId = this.getWatch()?.targetId ?? null;
    return { ...this.camera, ...(this.getStatus().overview ? { mode: 'overview' } : {}) };
  }
  audioListener() {
    const camera = this.cameraView();
    return { ...spectatorCameraFocus(this.frame()), id: camera.mode === 'follow' ? `follow:${this.getWatch()?.targetId ?? 'none'}` : camera.mode };
  }
  reset() { this.cancelGestures(); this.camera = null; this.closeRoster(); this.root.hidden = true; this.rosterKey = ''; }
  closeRoster(focus = false) {
    const wasOpen = this.open; this.open = false; this.roster.hidden = true;
    this.elements.scenarioWatchSquad.setAttribute('aria-expanded', 'false');
    if (focus && wasOpen) this.elements.scenarioWatchSquad.focus({ preventScroll: true });
    return wasOpen;
  }
  toggleRoster() {
    if (!this.available()) return;
    if (this.open) { this.closeRoster(true); return; }
    this.cancelGestures(); if (this.getStatus().overview) this.onOverview(false);
    this.open = true; this.roster.hidden = false; this.elements.scenarioWatchSquad.setAttribute('aria-expanded', 'true');
    this.update(); this.elements.spectatorTeamFilter.focus({ preventScroll: true });
  }
  selected() { return (this.getState()?.spectatorRoster || []).find(a => a.id === this.getWatch()?.targetId); }
  select(id) {
    if (!this.available() || !selectScenarioSpectator(this.getScenario(), this.getWatch(), id)) return;
    this.onSelection(); this.follow(); this.closeRoster(); this.canvas.focus({ preventScroll: true });
  }
  followSlot(index) {
    const rows = (this.getState()?.spectatorRoster || []).filter(a => a.followable && (this.getWatch().teamFilter === 'all' || a.team === this.getWatch().teamFilter));
    if (rows[index]) this.select(rows[index].id);
  }
  cycle(direction) {
    if (!this.available() || !cycleScenarioSpectator(this.getScenario(), this.getWatch(), direction)) return;
    this.onSelection(); this.follow();
  }
  follow() {
    if (!this.available() || !this.selected()?.followable) return;
    this.cancelGestures(); this.camera = createSpectatorCamera(this.selected(), this.camera?.zoom || .85);
    if (this.getStatus().overview) this.onOverview(false);
    this.onCamera(); this.update();
  }
  zoom(factor, point = null) {
    if (!this.available()) return;
    const wasOverview = this.getStatus().overview;
    this.camera = zoomSpectatorCamera(this.cameraView(), factor, point, this.frame());
    if (wasOverview) this.onOverview(false);
    this.onCamera(); this.update();
  }
  wheel(event, point) {
    if (!this.available() || !point?.inside || !Number.isFinite(event.deltaY) || !event.deltaY || event.defaultPrevented ||
        event.ctrlKey || event.metaKey || event.altKey || Math.abs(event.deltaX || 0) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.renderer.height : 1);
    this.zoom(Math.exp(-Math.max(-180, Math.min(180, pixels)) * .0025), point);
  }
  pointerDown(event, point) {
    if (!this.available() || !point?.inside || event.button > 0) return;
    event.preventDefault(); this.canvas.focus({ preventScroll: true });
    this.closeRoster();
    this.pointers.set(event.pointerId, { ...point, startX: point.x, startY: point.y, dragged: false });
    if (this.pointers.size > 1) for (const p of this.pointers.values()) p.dragged = true;
    try { this.canvas.setPointerCapture(event.pointerId); } catch {}
  }
  pointerMove(event, point) {
    const previous = this.pointers.get(event.pointerId);
    if (!previous || !point || !this.available()) return;
    event.preventDefault();
    const before = [...this.pointers.values()];
    const dragged = previous.dragged || Math.hypot(point.x - previous.startX, point.y - previous.startY) > 7;
    this.pointers.set(event.pointerId, { ...previous, ...point, dragged });
    if (this.pointers.size >= 2) {
      const after = [...this.pointers.values()], mid = list => ({ x: (list[0].x + list[1].x) / 2, y: (list[0].y + list[1].y) / 2 });
      const distance = list => Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      const a = mid(before), b = mid(after), oldDistance = distance(before);
      this.camera = panSpectatorCamera(this.cameraView(), b.x - a.x, b.y - a.y, this.frame());
      if (this.getStatus().overview) this.onOverview(false);
      this.onCamera();
      if (oldDistance > 5) this.zoom(distance(after) / oldDistance, b);
    } else if (dragged) {
      const dx = previous.dragged ? point.x - previous.x : point.x - previous.startX;
      const dy = previous.dragged ? point.y - previous.y : point.y - previous.startY;
      this.camera = panSpectatorCamera(this.cameraView(), dx, dy, this.frame());
      if (this.getStatus().overview) this.onOverview(false);
      this.onCamera(); this.update();
    }
  }
  pointerUp(event, point) {
    const previous = this.pointers.get(event.pointerId); if (!previous) return;
    this.pointers.delete(event.pointerId);
    try { this.canvas.releasePointerCapture(event.pointerId); } catch {}
    if (!this.available() || previous.dragged || !point?.inside) return;
    event.preventDefault();
    const position = this.renderer.screenToWorld(point.x, point.y);
    const target = pickSpectatorTarget((this.getState()?.spectatorRoster || []).filter(a => a.followable), position, this.renderer.camera.zoom, this.getStatus().touch ? 26 : 20);
    if (target) { this.select(target.id); return; }
    if (this.getStatus().overview) {
      this.camera = { ...this.cameraView(), mode: 'free', x: position.x, y: position.y, zoom: Math.max(.65, this.camera?.zoom || .85) };
      this.onOverview(false); this.onCamera(); this.update();
    }
  }
  cancelGestures(id = null) {
    const ids = id == null ? [...this.pointers.keys()] : [id];
    for (const pointerId of ids) { this.pointers.delete(pointerId); try { this.canvas.releasePointerCapture(pointerId); } catch {} }
  }
  tick(dt, x, y) {
    if (!this.available() || this.open || this.getStatus().overview || (!x && !y)) return;
    const scale = Math.hypot(x, y) || 1;
    this.camera = panSpectatorCamera(this.cameraView(), -x / scale * dt * 420, -y / scale * dt * 420, this.frame());
    this.onCamera();
  }
  update() {
    const state = this.getState(), watch = this.getWatch(), ui = this.getStatus(), summary = state?.spectatorSummary;
    this.root.hidden = !ui.active || ui.paused || !watch || !summary;
    if (this.root.hidden) { this.closeRoster(); return; }
    const target = this.selected(), camera = this.cameraView();
    Object.assign(this.root.dataset, { follow: String(watch.targetId ?? ''), mode: camera.mode, speed: String(watch.speed), paused: String(watch.battlePaused), time: String(state.time), humans: String(this.getScenario()?.humanIds?.length || 0), cameraX: String(this.renderer.camera.x), cameraY: String(this.renderer.camera.y), zoom: String(this.renderer.camera.zoom) });
    for (const team of ['blue', 'red']) {
      const prefix = teamName(team), info = summary.teams[team];
      this.text(`spectator${prefix}Score`, `${prefix} · ${info.score}`);
      this.text(`spectator${prefix}Units`, `${info.standing} up · ${info.downed} down`);
      this.elements[`spectator${prefix}Units`].title = `${info.lost} lost · ${info.vehicles} vehicles · ${info.tickets} replacements`;
    }
    this.text('spectatorClock', clock(summary.timeRemaining ?? summary.elapsed));
    this.elements.spectatorClock.title = summary.timeRemaining == null ? 'Elapsed battle time' : 'Time remaining';
    this.text('spectatorTargetName', target ? `${teamName(target.team)} · ${target.label}` : 'No surviving units');
    this.text('spectatorTargetStatus', target ? `${target.roleLabel} · ${status(target)}${target.routeApproach ? ` · ${target.routeApproach} approach` : ''}` : 'Explore the battlefield with the camera.');
    this.text('spectatorCameraMode', camera.mode === 'follow' ? 'FOLLOWING' : camera.mode === 'overview' ? 'MAP' : 'FREE CAMERA');
    this.text('spectatorPause', watch.battlePaused ? 'Resume battle' : 'Pause battle');
    this.elements.spectatorPause.setAttribute('aria-pressed', String(watch.battlePaused));
    this.elements.spectatorSpeed.value = String(watch.speed);
    this.elements.spectatorFollow.disabled = !target?.followable;
    this.elements.spectatorFollow.setAttribute('aria-pressed', String(camera.mode === 'follow'));
    const candidates = (state.spectatorRoster || []).filter(a => a.followable && (watch.teamFilter === 'all' || a.team === watch.teamFilter));
    this.elements.spectatorPrevious.disabled = this.elements.spectatorNext.disabled = !candidates.length;
    this.text('spectatorHint', ui.overview ? 'Tap a unit to follow, or an empty place to jump there.' : ui.touch ? 'Drag to look around · Pinch to zoom · Map for overview' : 'Drag or movement keys to pan · Scroll to zoom · Map for overview');
    this.text('spectatorNotice', watch.notice || '');
    this.elements.spectatorNotice.hidden = !watch.notice;
    if (this.open) this.updateRoster(state.spectatorRoster || [], watch, summary);
    const height = `${Math.ceil(this.root.getBoundingClientRect().height)}px`;
    if (document.body.style.getPropertyValue('--spectator-dock-height') !== height) document.body.style.setProperty('--spectator-dock-height', height);
  }
  updateRoster(roster, watch, summary) {
    this.elements.spectatorTeamFilter.value = watch.teamFilter;
    this.text('spectatorGoal', summary.goal);
    const filtered = roster.filter(a => watch.teamFilter === 'all' || a.team === watch.teamFilter);
    const key = filtered.map(a => `${a.groupId}:${a.id}`).join('|'), list = this.elements.spectatorUnitList;
    if (key !== this.rosterKey) {
      this.rows.clear(); list.replaceChildren(); let group = null;
      for (const a of filtered) {
        if (a.groupId !== group) { group = a.groupId; const heading = document.createElement('h3'); heading.textContent = a.groupLabel; list.append(heading); }
        const row = document.createElement('button'); row.type = 'button'; row.dataset.spectatorId = String(a.id); row.dataset.team = a.team;
        row.innerHTML = '<strong></strong><span></span>'; list.append(row); this.rows.set(a.id, row);
      }
      if (!filtered.length) { const empty = document.createElement('p'); empty.textContent = 'No units on this team.'; list.append(empty); }
      this.rosterKey = key;
    }
    for (const a of filtered) {
      const row = this.rows.get(a.id); row.disabled = !a.followable; row.setAttribute('aria-pressed', String(a.id === watch.targetId));
      row.firstElementChild.textContent = a.label;
      row.lastElementChild.textContent = `${a.roleLabel} · ${status(a)}${a.followable ? ` · ${Math.round(a.hp / a.maxHp * 100)}%` : ''}`;
    }
  }
}
