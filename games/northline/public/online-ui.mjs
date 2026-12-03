// Online lobby presentation. The app owns the transport and driving session.
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cleanName = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,18) || 'Driver';
const cleanCode = value => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
const safeColor = value => /^#[0-9a-f]{6}$/i.test(String(value)) ? value : '#e9d6a8';
const trackNames = {harbor:'Harbor Ring',ridge:'Pine Ridge',airfield:'Westfield Airfield'};
const formatTime = t => t == null || !Number.isFinite(Number(t)) ? '—' : `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}.${String(Math.floor(t*100)%100).padStart(2,'0')}`;
const statusLabel = {connecting:'CONNECTING',reconnecting:'RECONNECTING',connected:'CONNECTED',error:'CONNECTION ISSUE',disconnected:'OFFLINE'};

export class OnlineUI {
  constructor({cars = [], onAction = () => {}, name = '', car = '', joinCode = '', root = null, documentRef = globalThis.document} = {}) {
    this.document = documentRef;
    this.root = root || this.document?.getElementById('online');
    this.cars = cars;
    this.onAction = onAction;
    this.data = {room:null,playerId:null,status:{state:'disconnected',message:''},ping:null,canResume:false};
    this.draft = {name:name || 'Driver',car:cars.some(c => c.id === car) ? car : cars[0]?.id || 'metro',code:cleanCode(joinCode),options:{mode:'race',track:'harbor',laps:3}};
    this.lastRequest = null;
    this.signature = '';
    this.root?.addEventListener('click', event => this.handleClick(event));
    this.root?.addEventListener('change', event => this.handleChange(event));
    this.root?.addEventListener('input', event => this.handleInput(event));
    this.root?.addEventListener('submit', event => this.handleSubmit(event));
    this.render({});
  }

  prefillCode(code) {
    this.captureDraft();
    this.draft.code = cleanCode(code);
    const input = this.root?.querySelector('#onlineJoinCode');
    if (input) input.value = this.draft.code;
  }

  setJoinCode(code) { this.prefillCode(code); }

  setStatus(status) { this.render({status}); }

  render(next = {}) {
    this.captureDraft();
    this.data = {...this.data,...next};
    if (typeof this.data.status === 'string') this.data.status = {state:this.data.status,message:''};
    const {room,playerId,status,canResume} = this.data;
    const signature = JSON.stringify({room,playerId,status:status?.state,canResume});
    if (this.root && signature !== this.signature) {
      const focused = this.document?.activeElement;
      const focusId = this.root.contains?.(focused) ? focused.id : null;
      const selection = focused && typeof focused.selectionStart === 'number' ? [focused.selectionStart,focused.selectionEnd] : null;
      this.signature = signature;
      this.root.innerHTML = this.heading(room) + '<div id="onlineConnection" class="online-connection" aria-live="polite" aria-atomic="true"></div>' + (room ? this.lobby(room,playerId) : this.entry());
      if (focusId) {
        const replacement = this.document?.getElementById(focusId);
        if (replacement && !replacement.disabled) {
          replacement.focus({preventScroll:true});
          if (selection && replacement.setSelectionRange) replacement.setSelectionRange(...selection);
        }
      }
    }
    this.renderStatus();
  }

  heading(room) {
    return `<div class="section-heading online-heading"><div><p class="eyebrow"><span class="online-signal" aria-hidden="true"><i></i><i></i><i></i></span> ONLINE / UP TO 6 DRIVERS</p><h2>${room?'Your starting grid':'Bring your rivals'}<span>.</span></h2></div><p>Same streets. Real drivers.<br>Share a code. Take the wheel.</p></div>`;
  }

  renderStatus() {
    const box = this.root?.querySelector('#onlineConnection');
    if (!box) return;
    const {status,room,ping} = this.data;
    const state = status?.state || 'disconnected';
    const busy = state === 'connecting' || state === 'reconnecting';
    const error = state === 'error';
    const text = status?.message || (room ? 'Your room is connected.' : 'Create a room or enter a friend’s code to connect.');
    box.className = `online-connection ${busy?'is-connecting':error?'is-error':room&&state==='connected'?'is-connected':''}`;
    box.innerHTML = `<div class="online-connection-copy"><span class="online-dot" aria-hidden="true"></span><div><strong>${escapeHTML(statusLabel[state] || 'ONLINE')}</strong><span>${escapeHTML(text)}</span></div></div><div class="online-connection-actions">${room&&state==='connected'&&Number.isFinite(ping)?`<span class="online-ping" aria-label="Round trip latency">${Math.max(0,Math.round(ping))} ms</span>`:''}${busy?'<button type="button" class="button quiet" data-online-action="leave">Cancel</button>':error||room&&state==='disconnected'?'<button type="button" class="button secondary" data-online-action="retry">Retry connection</button>':''}</div>`;
  }

  carOptions(selected) {
    return this.cars.map(c => `<option value="${escapeHTML(c.id)}" ${c.id===selected?'selected':''}>${escapeHTML(c.name)} · ${escapeHTML(c.drive)}</option>`).join('');
  }

  carDetail(carId) {
    const car = this.cars.find(c => c.id === carId) || this.cars[0];
    if (!car) return '';
    return `<span class="online-car-mark" style="--car-color:${safeColor(car.color)}" aria-hidden="true"><i></i></span><div><strong>${escapeHTML(car.name)}</strong><span>${escapeHTML(car.year)} · ${escapeHTML(car.drive)} · ${escapeHTML(car.power)} hp · STOCK</span></div>`;
  }

  entry() {
    const busy = ['connecting','reconnecting'].includes(this.data.status?.state);
    const disabled = busy ? 'disabled' : '';
    return `<div class="online-entry">
      <section class="online-driver-card" aria-labelledby="onlineDriverHeading"><div class="online-card-kicker"><span>01 / YOUR DRIVER</span><span>ALL SIX CARS AVAILABLE</span></div><h3 id="onlineDriverHeading">Choose your keys.</h3><div class="online-driver-fields"><div class="online-field"><label for="onlineName">Driver name</label><input id="onlineName" name="driverName" type="text" autocomplete="nickname" maxlength="18" value="${escapeHTML(this.draft.name)}" ${disabled}></div><div class="online-field"><label for="onlineCar">Stock loaner</label><select id="onlineCar" ${disabled}>${this.carOptions(this.draft.car)}</select></div></div><div id="onlineCarDetail" class="online-car-detail">${this.carDetail(this.draft.car)}</div></section>
      <div class="online-entry-grid"><form id="onlineCreateForm" class="online-card"><div class="online-card-kicker"><span>02 / HOST A ROOM</span><span class="online-tag">2–6 DRIVERS</span></div><h3>Set the pace.</h3><p>Choose a circuit or take everyone out into the city. Share the room code when you’re in.</p>${this.optionsFields(this.draft.options,disabled,'create')}<button type="submit" class="button primary online-full" data-online-action="create" ${disabled}>Create a room</button></form>
      <form id="onlineJoinForm" class="online-card online-join-card"><div class="online-card-kicker"><span>02 / JOIN A FRIEND</span><span class="online-tag">ROOM CODE</span></div><h3>Meet on the grid.</h3><p>Enter the six-character code from your host. Everyone chooses a car before the lights go out.</p><div class="online-field"><label for="onlineJoinCode">Room code</label><input id="onlineJoinCode" class="online-code-input" name="room" type="text" inputmode="text" autocapitalize="characters" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="ABC123" minlength="6" maxlength="6" required value="${escapeHTML(this.draft.code)}" aria-describedby="onlineJoinHelp" ${disabled}></div><p id="onlineJoinHelp" class="online-small">Anyone with the code can join. A circuit race closes its grid once it starts.</p><button type="submit" class="button secondary online-full" data-online-action="join" ${disabled}>Join a room</button>${this.data.canResume?'<button type="button" class="button quiet online-full" data-online-action="resume">Reconnect to previous room</button>':''}</form></div>
      <div class="online-footnote"><span class="online-note-mark" aria-hidden="true">N</span><p><strong>Stock cars. Shared roads.</strong> Online driving uses stock loaners and keeps your solo garage, credits, and licenses separate. Menus don’t pause an online drive. The server may take a moment to wake up on the first connection.</p></div>
    </div>`;
  }

  optionsFields(options,disabled='',kind='lobby') {
    const cruise = options.mode === 'cruise';
    const prefix = kind === 'create' ? 'onlineCreate' : 'onlineRoom';
    return `<div class="online-options" data-online-options="${kind}"><div class="online-field online-mode-field"><label for="${prefix}Mode">Session</label><select id="${prefix}Mode" data-online-option="mode" ${disabled}><option value="race" ${!cruise?'selected':''}>Circuit race</option><option value="cruise" ${cruise?'selected':''}>City cruise</option></select></div><div class="online-field"><label for="${prefix}Track">${cruise?'Location':'Circuit'}</label><select id="${prefix}Track" data-online-option="track" ${disabled||cruise?'disabled':''}>${Object.entries(trackNames).map(([key,label])=>`<option value="${key}" ${options.track===key?'selected':''}>${cruise&&options.track===key?'Northline Harbor':label}</option>`).join('')}</select></div><div class="online-field online-laps-field"><label for="${prefix}Laps">Laps</label><select id="${prefix}Laps" data-online-option="laps" ${disabled||cruise?'disabled':''}>${[1,3,5].map(n=>`<option value="${n}" ${Number(options.laps)===n?'selected':''}>${n}</option>`).join('')}</select></div></div>${cruise?'<p class="online-small online-mode-note">Open roads and shared traffic. Start solo; friends can join your cruise later.</p>':''}`;
  }

  lobby(room,playerId) {
    const isHost = room.hostId === playerId;
    const players = Array.isArray(room.players) ? room.players : [];
    const self = players.find(p => p.id === playerId);
    const host = players.find(p => p.id === room.hostId);
    const connected = players.filter(p => p.connected);
    const connectedState = this.data.status?.state === 'connected';
    const inLobby = room.phase === 'lobby';
    const cruise = room.options?.mode === 'cruise';
    const allReady = connected.every(p => p.id === room.hostId || p.ready);
    const enoughPlayers = connected.length >= (cruise?1:2);
    const canStart = connectedState && inLobby && enoughPlayers && allReady;
    const disabled = connectedState && inLobby ? '' : 'disabled';
    const reason = !connectedState?'Waiting for connection…':!inLobby?'The drive is in progress.':!enoughPlayers?'Share your code to bring another driver onto the grid.':!allReady?'Waiting for every driver to ready up.':isHost?'Everyone is ready. The road is yours.':'Ready for the host to start.';
    const options = room.options || this.draft.options;
    return `<div class="online-lobby">
      <div class="online-room-banner"><div><span class="online-card-kicker">SHARE YOUR ROOM CODE</span><strong class="online-room-code">${escapeHTML(room.code)}</strong></div><div class="online-room-share"><button type="button" class="button secondary" data-online-action="copy">Copy invite link</button><span>Send the link or code to your friends.</span></div></div>
      <div class="online-lobby-grid"><section class="online-card online-roster-card" aria-labelledby="onlineRosterHeading"><div class="online-roster-heading"><h3 id="onlineRosterHeading">The drivers<span>.</span></h3><span>${connected.length}<small> / 6 ONLINE</small></span></div><div class="online-roster">${players.map(p=>this.playerCard(p,room,playerId)).join('')}${Array.from({length:Math.max(0,6-players.length)},(_,i)=>`<div class="online-player is-empty"><span class="online-player-number">${String(players.length+i+1).padStart(2,'0')}</span><span>Open seat<small>Share the room code</small></span><span class="online-open-mark" aria-hidden="true">+</span></div>`).join('')}</div><div class="online-lobby-driver"><div class="online-field"><label for="onlineLobbyCar">Your stock loaner</label><select id="onlineLobbyCar" ${disabled}>${this.carOptions(self?.car || this.draft.car)}</select></div><p class="online-small">Changing cars or session settings clears guest readiness.</p></div></section>
      <section class="online-card online-session-card" aria-labelledby="onlineSessionHeading"><div class="online-card-kicker"><span>${isHost?'YOU’RE THE HOST':'THE SESSION'}</span><span class="online-tag">${escapeHTML(room.phase==='lobby'?'LOBBY':room.phase==='results'?'FINISHED':'ON THE ROAD')}</span></div><h3 id="onlineSessionHeading">${cruise?'The city is open.':'A place on the grid.'}</h3><p>${isHost?'Set the drive. When everyone is ready, start the session.':`Hosted by ${escapeHTML(host?.name || 'a driver')}. Choose a car and ready up when you’re set.`}</p>${isHost?this.optionsFields(options,disabled):`<dl class="online-session-summary"><div><dt>Session</dt><dd>${cruise?'City cruise':'Circuit race'}</dd></div><div><dt>${cruise?'Location':'Circuit'}</dt><dd>${cruise?'Northline Harbor':escapeHTML(trackNames[options.track] || options.track)}</dd></div><div><dt>${cruise?'Pace':'Distance'}</dt><dd>${cruise?'Your own':`${Number(options.laps)||3} ${Number(options.laps)===1?'lap':'laps'}`}</dd></div></dl>`}
      <div class="online-start-area"><p class="online-ready-message" aria-live="polite">${escapeHTML(reason)}</p>${inLobby?isHost?`<button type="button" class="button primary online-full" data-online-action="start" ${canStart?'':'disabled'}>${cruise?'Start the cruise':'Start the race'}</button>`:`<button type="button" class="button ${self?.ready?'secondary':'primary'} online-full" data-online-action="ready" ${connectedState?'':'disabled'}>${self?.ready?'Ready · click to unready':'Ready to drive'}</button>`:isHost?`<button type="button" class="button primary online-full" data-online-action="lobby" ${connectedState?'':'disabled'}>Return everyone to lobby</button>`:'<p class="online-small">The host can bring everyone back to the lobby for the next drive.</p>'}<button type="button" class="button quiet online-full" data-online-action="leave">Leave this room</button></div></section></div>
      <div class="online-footnote"><span class="online-note-mark" aria-hidden="true">N</span><p><strong>Everyone drives the same world.</strong> Menus don’t pause the session. If a connection drops, we’ll try to rejoin; a driver’s seat is held briefly. Online results stay separate from your solo career.</p></div>
    </div>`;
  }

  playerCard(player,room,playerId) {
    const car = this.cars.find(c => c.id === player.car);
    const host = player.id === room.hostId;
    const self = player.id === playerId;
    const state = !player.connected?'Reconnecting':host?'Host':player.ready?'Ready':'Getting ready';
    return `<div class="online-player ${self?'is-you':''} ${!player.connected?'is-away':''}"><span class="online-player-car" style="--car-color:${safeColor(player.color||car?.color)}" aria-hidden="true"><i></i></span><span class="online-player-name">${escapeHTML(player.name)}${self?'<em>YOU</em>':''}<small>${escapeHTML(car?.name || player.car)}</small></span><span class="online-player-state ${player.connected&&(host||player.ready)?'is-ready':''}">${escapeHTML(state)}</span></div>`;
  }

  showResults(results = [], playerId = null) {
    return `<div class="online-results" role="table" aria-label="Online race results"><div class="online-result-row online-result-labels" role="row"><span role="columnheader">POS</span><span role="columnheader">DRIVER</span><span role="columnheader">TOTAL TIME</span></div>${results.map((r,index)=>`<div class="online-result-row ${r.id===playerId?'is-you':''}" role="row"><strong role="cell">${Number(r.position)||index+1}</strong><span role="cell">${escapeHTML(r.name)}${r.id===playerId?'<em>YOU</em>':''}<small>${escapeHTML(this.cars.find(c=>c.id===r.car)?.name || r.car)}${Number(r.penalty)>0?` · +${Number(r.penalty)}s recovery`:''}</small></span><span role="cell">${r.finished?formatTime(r.time):'DNF'}${!r.finished&&r.reason?`<small>${escapeHTML(r.reason)}</small>`:''}</span></div>`).join('')}</div><p class="result-detail">Results are scored by the server. Online races don’t change your solo credits or licenses.</p>`;
  }

  captureDraft() {
    if (!this.root) return;
    const name = this.root.querySelector('#onlineName');
    const car = this.root.querySelector('#onlineCar') || this.root.querySelector('#onlineLobbyCar');
    const code = this.root.querySelector('#onlineJoinCode');
    if (name) this.draft.name = String(name.value ?? '').slice(0,18);
    if (car && this.cars.some(c=>c.id===car.value)) this.draft.car = car.value;
    if (code) this.draft.code = cleanCode(code.value);
    this.draft.options = this.readOptions('create',this.draft.options);
  }

  readOptions(kind, fallback) {
    const prefix = kind === 'create'?'onlineCreate':'onlineRoom';
    const mode = this.root?.querySelector(`#${prefix}Mode`);
    const track = this.root?.querySelector(`#${prefix}Track`);
    const laps = this.root?.querySelector(`#${prefix}Laps`);
    return {mode:mode?.value === 'cruise'?'cruise':mode?.value === 'race'?'race':fallback.mode,track:trackNames[track?.value]?track.value:fallback.track,laps:[1,3,5].includes(Number(laps?.value))?Number(laps.value):fallback.laps};
  }

  identity() {
    this.captureDraft();
    const car = this.cars.find(c => c.id === this.draft.car) || this.cars[0];
    return {name:cleanName(this.draft.name),car:car?.id||'metro',color:safeColor(car?.color)};
  }

  handleInput(event) {
    if (event.target?.id === 'onlineJoinCode') event.target.value = cleanCode(event.target.value);
    this.captureDraft();
  }

  handleChange(event) {
    this.captureDraft();
    if (event.target?.id === 'onlineCar') {
      const detail = this.root.querySelector('#onlineCarDetail');
      if (detail) detail.innerHTML = this.carDetail(this.draft.car);
    }
    if (event.target?.id === 'onlineLobbyCar') {
      const {car,color} = this.identity();
      this.onAction('car',{car,color});
    }
    const area = event.target?.closest?.('[data-online-options]');
    if (area?.dataset.onlineOptions === 'lobby') {
      this.onAction('configure',{options:this.readOptions('lobby',this.data.room?.options||this.draft.options)});
    } else if (area?.dataset.onlineOptions === 'create' && event.target?.dataset.onlineOption === 'mode') {
      this.signature = '';
      this.render({});
    }
  }

  handleSubmit(event) {
    const form = event.target;
    if (form?.id !== 'onlineCreateForm' && form?.id !== 'onlineJoinForm') return;
    event.preventDefault();
    this.request(form.id === 'onlineCreateForm'?'create':'join');
  }

  handleClick(event) {
    const button = event.target?.closest?.('[data-online-action]');
    if (!button || button.disabled) return;
    const action = button.dataset.onlineAction;
    if (action === 'create' || action === 'join') return; // Native form submission also supports Enter.
    event.preventDefault();
    this.captureDraft();
    if (action === 'ready') {
      const self = this.data.room?.players?.find(p=>p.id===this.data.playerId);
      this.onAction('ready',{ready:!self?.ready});
    } else if (action === 'retry') {
      if (this.data.room || this.data.canResume) this.onAction('resume',{});
      else if (this.lastRequest) this.onAction(this.lastRequest.action,this.lastRequest.payload);
      else this.onAction('retry',{});
    } else this.onAction(action,{});
  }

  request(action) {
    if (['connecting','reconnecting'].includes(this.data.status?.state)) return;
    const identity = this.identity();
    if (action === 'join' && this.draft.code.length !== 6) {
      const field = this.root?.querySelector('#onlineJoinCode');
      field?.setCustomValidity?.('Enter the six-character room code.');
      field?.reportValidity?.();
      field?.setCustomValidity?.('');
      field?.focus();
      return;
    }
    const payload = action==='create'?{...identity,options:{...this.draft.options}}:{...identity,code:this.draft.code};
    this.lastRequest = {action,payload};
    this.onAction(action,payload);
  }
}
