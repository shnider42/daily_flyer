import {loadState, saveState, backupText, parseBackup} from './storage.mjs';
import {ERAS, forEra, newSession, answerSession, advanceSession, validSession, playableQuestion} from './trivia.mjs';
import {mountPlayer, safeLink} from './player.mjs';

// A returning visitor may already have the invitation cookie. Keep the key out of the address bar.
if (window.location.hash.startsWith('#invite=')) window.history.replaceState(null, '', window.location.pathname + window.location.search);

const main = document.querySelector('#main');
const dialog = document.querySelector('#utility-dialog');
const status = document.querySelector('#status');
const initial = loadState();
let state = initial.state;
let catalog = [];
let catalogMap = new Map();
let config = {};
let route = 'home';
let detailId = null;
let detailSelection;
let returnRoute = 'collection';
let activePlayer = null;
let filters = {search: '', era: 'all', genre: 'all'};
let toastTimer;
let storageWarningShown = false;

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const icon = (type) => ({
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7Z"/></svg>',
}[type] || '');

function notify(message, persistent = false) {
  clearTimeout(toastTimer);
  status.textContent = message;
  status.hidden = false;
  if (!persistent) toastTimer = setTimeout(() => { status.hidden = true; }, 5000);
}

function persist() {
  const result = saveState(state);
  if (!result.ok && !storageWarningShown) { storageWarningShown = true; notify(result.error, true); }
  return result.ok;
}

function favoriteButton(track, {small = false} = {}) {
  const selected = state.favorites.includes(track.id);
  return `<button type="button" class="favorite-button ${small ? 'favorite-small' : ''} ${selected ? 'is-favorite' : ''}" data-favorite="${esc(track.id)}" aria-pressed="${selected}" aria-label="${selected ? 'Remove' : 'Add'} ${esc(track.title)} ${selected ? 'from' : 'to'} favorites">${icon('heart')}<span>${selected ? 'A favorite' : 'Save favorite'}</span></button>`;
}

function updateNav() {
  document.querySelector('#favorite-count').textContent = state.favorites.filter(id => catalogMap.has(id)).length;
  for (const nav of document.querySelectorAll('.nav-link')) {
    const current = nav.dataset.route === route || route === 'detail' && nav.dataset.route === returnRoute || route === 'session' && nav.dataset.route === 'home';
    if (current) nav.setAttribute('aria-current', 'page');
    else nav.removeAttribute('aria-current');
  }
}

function focusMain() {
  main.focus({preventScroll: true});
  window.scrollTo({top: 0, behavior: 'instant'});
}

function navigate(next, {focus = true} = {}) {
  activePlayer?.destroy();
  activePlayer = null;
  route = next;
  updateNav();
  if (route === 'home') renderHome();
  else if (route === 'collection' || route === 'favorites') renderCollection();
  else if (route === 'memories') renderMemories();
  else if (route === 'session') renderSession();
  else if (route === 'detail') renderDetail();
  if (focus) focusMain();
}

function recordArt(track, className = '') {
  const n = [...track.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 6;
  const initials = track.artist.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('');
  return `<span class="sleeve sleeve-${n} ${className}" aria-hidden="true"><span class="sleeve-lines"></span><span class="sleeve-initials">${esc(initials)}</span><span class="sleeve-year">${track.year}</span></span>`;
}

function recordRow(track) {
  return `<article class="record-row"><button class="record-open" data-track="${esc(track.id)}">${recordArt(track)}<span class="record-info"><strong>${esc(track.title)}</strong><span>${esc(track.artist)}</span><small>${track.year} <span aria-hidden="true">·</span> ${esc(track.genre || 'On the record')}</small></span><span class="record-arrow" aria-hidden="true">↗</span></button>${favoriteButton(track, {small: true})}</article>`;
}

function renderHome() {
  const hasRound = state.session && state.session.at < state.session.queue.length;
  const pool = forEra(catalog, state.preferences.era).filter(playableQuestion);
  const count = Math.min(state.preferences.roundLength, pool.length);
  const picks = ['thin-lizzy', 'bread', 'rolling', 'elton'];
  const shelf = [];
  for (const find of picks) {
    const found = catalog.find(t => `${t.id} ${t.artist}`.toLowerCase().includes(find));
    if (found && !shelf.includes(found)) shelf.push(found);
  }
  for (const track of catalog) { if (shelf.length >= 4) break; if (!shelf.includes(track)) shelf.push(track); }
  main.innerHTML = `
    <section class="home-hero" aria-labelledby="home-title">
      <div class="hero-copy">
        <p class="eyebrow dedication">${esc(config.dedication || 'For Mom')}</p>
        <h1 id="home-title">The songs you<br><em>know by heart.</em></h1>
        <p class="hero-intro">Put a record on. Try a few questions.<br>See where the music takes you.</p>
        <p class="gift-note">${esc(config.message || 'Your kind of music. Take your time.')}</p>
        <div class="hero-actions"><button class="button button-primary" data-action="start" ${count ? '' : 'disabled'}>${icon('play')} Play ${count} records</button><button class="text-button" data-route="collection">Browse the collection ${icon('arrow')}</button></div>
        ${hasRound ? `<button class="resume-round" data-action="resume">Your last side is still here. <strong>Continue at record ${state.session.at + 1} ↗</strong></button>` : ''}
      </div>
      <div class="record-scene" aria-hidden="true">
        <div class="scene-shadow"></div><div class="hero-vinyl"><div class="vinyl-label"><span>SIDE A</span><strong>33⅓</strong><small>GOOD COMPANY</small></div></div>
        <div class="record-jacket"><div class="jacket-top"><span>AN EVERYDAY<br>GREATEST HITS</span><span>STEREO<br>SA—001</span></div><span class="jacket-title">Good<br>company.</span><div class="jacket-disc"></div><div class="jacket-bottom"><span>1964<br>1984</span><span>LET IT<br>PLAY.</span></div></div>
        <span class="record-sticker">No hurry.<br>Just play.</span>
      </div>
    </section>
    <section class="round-settings" aria-label="Choose your round">
      <div class="settings-caption"><span class="eyebrow">Set the mood</span><p>Which years today?</p></div>
      <div class="era-buttons">${ERAS.map(era => `<button type="button" class="era-choice ${state.preferences.era === era.id ? 'selected' : ''}" data-era="${era.id}" aria-pressed="${state.preferences.era === era.id}"><strong>${era.label}</strong><span>${era.range}</span></button>`).join('')}</div>
      <label class="round-length">Records per side<select id="round-length"><option value="5" ${state.preferences.roundLength === 5 ? 'selected' : ''}>5 records</option><option value="10" ${state.preferences.roundLength === 10 ? 'selected' : ''}>10 records</option></select></label>
    </section>
    <section class="shelf-section" aria-labelledby="shelf-title"><div class="section-heading"><div><p class="eyebrow">A few familiar faces</p><h2 id="shelf-title">On the shelf.</h2></div><button class="text-button" data-route="collection">All ${catalog.length} records ${icon('arrow')}</button></div><div class="record-list home-records">${shelf.map(recordRow).join('')}</div></section>
    <div class="home-footnote"><span class="roundel" aria-hidden="true">A</span><p>No clock to beat. No rush to answer.<br>And every song has room for a memory.</p></div>`;
}

function filteredRecords() {
  const q = filters.search.trim().toLocaleLowerCase();
  return forEra(catalog, filters.era).filter(track => (route !== 'favorites' || state.favorites.includes(track.id)) && (filters.genre === 'all' || track.genre === filters.genre) && (!q || `${track.title} ${track.artist} ${track.year}`.toLocaleLowerCase().includes(q)));
}

function renderCollection() {
  const favoritesOnly = route === 'favorites';
  const genres = [...new Set(catalog.map(t => t.genre).filter(Boolean))].sort();
  main.innerHTML = `<section class="collection-page"><div class="page-heading"><p class="eyebrow">${favoritesOnly ? 'The ones you come back to' : '1964 — 1984'}</p><h1>${favoritesOnly ? 'Your favorites.' : 'The records.'}</h1><p>${favoritesOnly ? 'A little shelf of your own. Saved on this device.' : 'Pick a familiar one. Or find something you haven’t heard in a while.'}</p></div><div class="collection-controls"><label class="search-field"><span>Find a record</span><input id="record-search" type="search" placeholder="Artist or song title" value="${esc(filters.search)}" autocomplete="off"></label><label><span>Years</span><select id="collection-era">${ERAS.map(e => `<option value="${e.id}" ${e.id === filters.era ? 'selected' : ''}>${e.label} · ${e.range}</option>`).join('')}</select></label><label><span>Sound</span><select id="collection-genre"><option value="all">Every sound</option>${genres.map(g => `<option ${filters.genre === g ? 'selected' : ''} value="${esc(g)}">${esc(g)}</option>`).join('')}</select></label></div><div class="collection-results-header"><p id="result-count" aria-live="polite"></p><button class="text-button" data-action="play-filtered">Play this selection ${icon('play')}</button></div><div class="record-list" id="record-results"></div></section>`;
  paintRecords();
}

function paintRecords() {
  const items = filteredRecords();
  document.querySelector('#result-count').textContent = `${items.length} ${items.length === 1 ? 'record' : 'records'}`;
  document.querySelector('[data-action="play-filtered"]').disabled = !items.some(playableQuestion);
  document.querySelector('#record-results').innerHTML = items.length ? items.map(recordRow).join('') : `<div class="empty-state"><span class="empty-record" aria-hidden="true">A</span><h2>${route === 'favorites' && !state.favorites.length ? 'Keep the good ones close.' : 'Nothing on this shelf yet.'}</h2><p>${route === 'favorites' && !state.favorites.length ? 'Tap the heart beside a song to save it here.' : 'Try another artist, year, or sound.'}</p><button class="button button-secondary" data-action="reset-filters">${route === 'favorites' && !state.favorites.length ? 'Browse the records' : 'Show all records'}</button></div>`;
}

function startRound(records = forEra(catalog, state.preferences.era)) {
  const available = records.filter(playableQuestion);
  if (!available.length) { notify('There are no questions in this selection yet. Try a different year.'); return; }
  const previous = new Set(state.session?.queue || []);
  const fresh = available.filter(t => !previous.has(t.id));
  state.session = newSession(fresh.length >= Math.min(state.preferences.roundLength, available.length) ? fresh : available, state.preferences.roundLength);
  persist();
  navigate('session');
}

function renderSession() {
  const session = state.session;
  if (!session || !validSession(session, catalog)) { state.session = null; persist(); navigate('home'); return; }
  if (session.at >= session.queue.length) { renderSummary(); return; }
  const track = catalogMap.get(session.queue[session.at]);
  main.innerHTML = `<section class="session-page"><div class="session-toolbar"><button class="text-button" data-route="home">← Save my place</button><p>Record <strong>${session.at + 1}</strong> of ${session.queue.length}</p><div class="side-progress" aria-label="${session.at} records completed">${session.queue.map((_, i) => `<span class="${i < session.at ? 'complete' : i === session.at ? 'current' : ''}"></span>`).join('')}</div></div><div class="listening-layout"><div class="song-side"><p class="eyebrow">Now on the turntable</p><h1 class="song-title">${esc(track.title)}</h1><p class="song-artist">${esc(track.artist)}</p><div class="song-rule"></div><div id="question-panel"></div></div><aside class="player-side" aria-label="Listen to the record"><div class="deck-label"><span>SIDE A <span aria-hidden="true">/</span> STEREO</span><span>33⅓ RPM</span></div><div id="music-player"></div><div class="under-player">${favoriteButton(track)}<span>Take your time.</span></div></aside></div></section>`;
  paintQuestion(track);
  activePlayer = mountPlayer(document.querySelector('#music-player'), track);
}

function sourceLinks(track) {
  const links = (track.sources || []).filter(source => safeLink(source.url));
  if (!links.length) return '';
  return `<details class="sources"><summary>Behind this question</summary><p>Release dates refer to this recording. A single and its album can have different release dates.</p><ul>${links.map(s => `<li><a href="${esc(safeLink(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.label || 'Read the source')} ↗</a></li>`).join('')}</ul></details>`;
}

function memoryEditor(track) {
  const note = state.memories[track.id];
  return `<div class="memory-editor"><label for="memory-${esc(track.id)}">Does this one take you somewhere?</label><p>${esc(track.memoryPrompt || 'A place, a person, a summer. Anything this song brings back.')}</p><textarea id="memory-${esc(track.id)}" data-memory="${esc(track.id)}" maxlength="4000" rows="3" placeholder="Keep a little memory here…">${esc(note?.text || '')}</textarea><span class="memory-save" id="save-${esc(track.id)}">${note ? 'Saved on this device.' : 'Your words stay on this device. Back them up anytime.'}</span></div>`;
}

function paintQuestion(track, isDetail = false) {
  const panel = document.querySelector('#question-panel');
  const answer = isDetail ? (detailSelection === undefined ? null : {selected: detailSelection, correct: detailSelection === track.answerIndex, skipped: detailSelection === null}) : state.session.answers.find(a => a.id === track.id);
  const order = isDetail ? track.options.map((_, i) => i) : state.session.orders[track.id];
  panel.innerHTML = `<p class="question-label">One question while you listen</p><h2 class="question-title">${esc(track.question)}</h2><div class="answer-options" role="group" aria-label="Choose an answer">${order.map((optionIndex, i) => {
    const correct = answer && optionIndex === track.answerIndex;
    const incorrect = answer && answer.selected === optionIndex && !answer.correct;
    return `<button type="button" class="answer-option ${correct ? 'answer-correct' : ''} ${incorrect ? 'answer-incorrect' : ''}" ${answer ? 'disabled' : ''} data-answer="${optionIndex}" data-detail="${isDetail}"><span class="option-letter">${correct ? '✓' : incorrect ? '×' : String.fromCharCode(65 + i)}</span><span>${esc(track.options[optionIndex])}${correct ? '<small>Correct answer</small>' : incorrect ? '<small>Your answer</small>' : ''}</span></button>`;
  }).join('')}</div>${answer ? `<div class="answer-story" role="region" aria-label="The story behind the answer"><h3 tabindex="-1" id="answer-heading">${answer.correct ? 'That’s the one.' : answer.skipped ? 'Here’s the story.' : 'A good one to remember.'}</h3><p>${esc(track.explanation)}</p><p class="record-date">On the record <span aria-hidden="true">·</span> ${track.year}${track.yearNote ? `<br>${esc(track.yearNote)}` : ''}</p>${sourceLinks(track)}</div>${isDetail ? '' : `<button class="button button-primary next-record" data-action="next">${state.session.at === state.session.queue.length - 1 ? 'Finish this side' : 'Next record'} ${icon('arrow')}</button>`}${memoryEditor(track)}` : `<button class="reveal-button" type="button" data-action="reveal" data-detail="${isDetail}">Just tell me the story</button><p class="question-footnote">No timer. Listen for as long as you like.</p>`}`;
}

function renderDetail() {
  const track = catalogMap.get(detailId);
  if (!track) { navigate('collection'); return; }
  main.innerHTML = `<section class="session-page detail-page"><div class="session-toolbar"><button class="text-button" data-route="${returnRoute}">← Back to ${returnRoute === 'favorites' ? 'favorites' : returnRoute === 'memories' ? 'your memories' : 'the records'}</button><p>${track.year} <span aria-hidden="true">·</span> ${esc(track.genre || 'On the record')}</p></div><div class="listening-layout"><div class="song-side"><p class="eyebrow">Off the shelf</p><h1 class="song-title">${esc(track.title)}</h1><p class="song-artist">${esc(track.artist)}</p>${track.yearNote ? `<p class="song-year-note">${esc(track.yearNote)}</p>` : ''}<div class="song-rule"></div><div id="question-panel"></div></div><aside class="player-side" aria-label="Listen to the record"><div class="deck-label"><span>SIDE A <span aria-hidden="true">/</span> STEREO</span><span>33⅓ RPM</span></div><div id="music-player"></div><div class="under-player">${favoriteButton(track)}<span>Your own pace.</span></div><p class="browse-note">Just listening? Enjoy the song. The question can wait.</p></aside></div></section>`;
  if (playableQuestion(track)) paintQuestion(track, true);
  else document.querySelector('#question-panel').innerHTML = `<p>${esc(track.explanation || '')}</p>${sourceLinks(track)}${memoryEditor(track)}`;
  activePlayer = mountPlayer(document.querySelector('#music-player'), track);
}

function renderSummary() {
  const session = state.session;
  const correct = session.answers.filter(a => a.correct).length;
  const chosen = session.answers.filter(a => !a.skipped).length;
  main.innerHTML = `<section class="summary-page"><div class="summary-intro"><span class="summary-disc" aria-hidden="true"><span>A</span></span><p class="eyebrow">End of side A</p><h1>A good time<br><em>with good records.</em></h1><p>${chosen ? `<strong>${correct} of ${session.queue.length}</strong> questions right.` : 'A side full of stories.'} ${session.queue.length} records explored.</p><div class="summary-actions"><button class="button button-primary" data-action="start">Play another side ${icon('play')}</button><button class="text-button" data-route="home">Back to the listening room ${icon('arrow')}</button></div></div><div class="summary-tracklist"><div class="section-heading"><h2>What was on.</h2><span class="eyebrow">${session.queue.length} records</span></div>${session.queue.map((id, i) => { const t = catalogMap.get(id); const a = session.answers.find(answer => answer.id === id); return `<article class="summary-row"><span class="track-number">${String(i + 1).padStart(2, '0')}</span><button data-track="${esc(id)}"><strong>${esc(t.title)}</strong><span>${esc(t.artist)} · ${t.year}</span></button><span class="result-pill ${a?.correct ? 'right' : ''}">${a?.correct ? 'Got it' : a?.skipped ? 'Story revealed' : 'Something new'}</span>${favoriteButton(t, {small: true})}</article>`; }).join('')}</div><p class="summary-note">Found a favorite? Tap its heart. Or open a record to leave a memory beside it.</p></section>`;
}

function renderMemories() {
  const entries = Object.entries(state.memories).filter(([id, note]) => catalogMap.has(id) && note.text.trim()).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  main.innerHTML = `<section class="memories-page"><div class="page-heading"><p class="eyebrow">Your own liner notes</p><h1>The music brings<br><em>it back.</em></h1><p>A few words beside a favorite song. Saved on this device, just for you.</p><button class="text-button" data-action="backup">Back up or restore your memories ${icon('arrow')}</button></div>${entries.length ? `<div class="memory-list">${entries.map(([id, note]) => { const t = catalogMap.get(id); return `<article class="memory-card"><div class="memory-card-heading">${recordArt(t)}<div><p>${esc(t.artist)} · ${t.year}</p><h2>${esc(t.title)}</h2></div></div><p class="memory-text">${esc(note.text)}</p><button class="text-button" data-edit-memory="${esc(id)}">Listen &amp; edit this memory ${icon('arrow')}</button></article>`; }).join('')}</div>` : `<div class="empty-state"><span class="empty-record" aria-hidden="true">A</span><h2>A song can bring back<br>a whole afternoon.</h2><p>Open a record, reveal its story, and leave a few words about what it brings back.</p><button class="button button-primary" data-route="collection">Find a record ${icon('arrow')}</button></div>`}</section>`;
}

function toggleFavorite(id) {
  const track = catalogMap.get(id);
  if (!track) return;
  const already = state.favorites.includes(id);
  state.favorites = already ? state.favorites.filter(v => v !== id) : [...state.favorites, id];
  persist();
  updateNav();
  for (const button of document.querySelectorAll('[data-favorite]')) {
    if (button.dataset.favorite !== id) continue;
    button.classList.toggle('is-favorite', !already);
    button.setAttribute('aria-pressed', String(!already));
    button.setAttribute('aria-label', `${already ? 'Add' : 'Remove'} ${track.title} ${already ? 'to' : 'from'} favorites`);
    button.querySelector('span').textContent = already ? 'Save favorite' : 'A favorite';
  }
  notify(already ? 'Removed from your favorites.' : 'Saved to your favorites on this device.');
  if (route === 'favorites') paintRecords();
}

function openDetail(id, editMemory = false) {
  if (!catalogMap.has(id)) return;
  returnRoute = ['collection', 'favorites', 'memories'].includes(route) ? route : 'collection';
  detailId = id;
  detailSelection = editMemory ? null : undefined;
  navigate('detail');
  if (editMemory) document.querySelector('[data-memory]')?.focus();
}

function showDialog(type) {
  const content = document.querySelector('#dialog-content');
  if (type === 'backup') {
    content.innerHTML = `<p class="eyebrow">Keep your liner notes</p><h2 id="dialog-title">Your memories,<br>to take with you.</h2><p>Favorites and memories are saved in this browser. They don’t automatically appear on another device, and clearing browser data can remove them.</p><div class="backup-block"><h3>Keep a copy</h3><p>Download a small file with your favorites, memories, and listening preferences.</p><button class="button button-primary" data-action="export">Download my backup ↓</button></div><div class="backup-block"><h3>Bring a copy back</h3><p>Choose a Side A backup. Favorites are combined; the newer version of each memory is kept.</p><label class="file-label">Choose a backup<input id="backup-file" type="file" accept="application/json,.json"></label><p id="backup-result" class="backup-result" role="status"></p></div>`;
  } else {
    content.innerHTML = `<p class="eyebrow">Side A · 1964—1984</p><h2 id="dialog-title">A collection<br>to come back to.</h2><p>${catalog.length} records, a question for each, and a place for your memories. The selection starts with the artists chosen for this gift.</p><h3>Press play when you’re ready</h3><p>Music plays through a visible YouTube player where available, or an artist’s listening page. Availability and ads are handled by the music provider. No music is downloaded or copied to this site.</p><h3>Every question has a story</h3><p>You’ll find source links after each answer. Release years refer to the selected recording; a song’s album and single release can have different dates.</p><h3>A little shelf of your own</h3><p>Your favorites and memories stay in this browser. Use “Back up your memories” to keep a copy or take them to another device.</p><p class="dialog-small">A personal DailyFlyer experience.${config.release ? ` Version ${esc(config.release)}.` : ''}</p>`;
  }
  dialog.showModal();
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.classList.contains('dialog-close')) { dialog.close(); return; }
  if (button.dataset.route) { navigate(button.dataset.route); return; }
  if (button.dataset.favorite) { toggleFavorite(button.dataset.favorite); return; }
  if (button.dataset.track) { openDetail(button.dataset.track); return; }
  if (button.dataset.editMemory) { openDetail(button.dataset.editMemory, true); return; }
  if (button.dataset.era) {
    state.preferences.era = button.dataset.era;
    persist();
    renderHome();
    document.querySelector(`[data-era="${button.dataset.era}"]`)?.focus({preventScroll: true});
    return;
  }
  if (button.dataset.answer !== undefined) {
    const selected = Number(button.dataset.answer);
    if (route === 'detail') {
      if (detailSelection !== undefined) return;
      detailSelection = selected;
      paintQuestion(catalogMap.get(detailId), true);
    } else if (route === 'session' && state.session) {
      const track = catalogMap.get(state.session.queue[state.session.at]);
      state.session = answerSession(state.session, track, selected);
      persist();
      paintQuestion(track);
    }
    document.querySelector('#answer-heading')?.focus({preventScroll: true});
    return;
  }
  switch (button.dataset.action) {
    case 'start': startRound(); break;
    case 'resume': navigate('session'); break;
    case 'play-filtered': startRound(filteredRecords()); break;
    case 'next':
      state.session = advanceSession(state.session);
      persist();
      navigate('session');
      break;
    case 'reveal':
      if (route === 'detail') { detailSelection = null; paintQuestion(catalogMap.get(detailId), true); }
      else if (route === 'session') { const t = catalogMap.get(state.session.queue[state.session.at]); state.session = answerSession(state.session, t, null); persist(); paintQuestion(t); }
      document.querySelector('#answer-heading')?.focus({preventScroll: true});
      break;
    case 'reset-filters': filters = {search: '', era: 'all', genre: 'all'}; navigate('collection'); break;
    case 'backup': showDialog('backup'); break;
    case 'about': showDialog('about'); break;
    case 'export': {
      const url = URL.createObjectURL(new Blob([backupText(state)], {type: 'application/json'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = `Side-A-memories-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      document.querySelector('#backup-result').textContent = 'Your backup is ready in your downloads.';
      break;
    }
  }
});

document.addEventListener('input', (event) => {
  const input = event.target;
  if (input.id === 'record-search') { filters.search = input.value; paintRecords(); }
  if (input.dataset.memory) {
    const id = input.dataset.memory;
    if (!catalogMap.has(id)) return;
    if (input.value.trim()) state.memories[id] = {text: input.value.slice(0, 4000), updatedAt: Date.now()};
    else delete state.memories[id];
    const saved = persist();
    document.getElementById(`save-${id}`).textContent = saved ? (input.value.trim() ? 'Saved on this device.' : 'Memory cleared on this device.') : 'Not saved to this browser. Download a backup to keep it.';
  }
});

document.addEventListener('change', async (event) => {
  const input = event.target;
  if (input.id === 'round-length') { state.preferences.roundLength = Number(input.value); persist(); renderHome(); document.querySelector('#round-length')?.focus({preventScroll: true}); }
  if (input.id === 'collection-era') { filters.era = input.value; paintRecords(); }
  if (input.id === 'collection-genre') { filters.genre = input.value; paintRecords(); }
  if (input.id === 'backup-file' && input.files?.[0]) {
    const result = document.querySelector('#backup-result');
    try {
      const file = input.files[0];
      if (file.size > 2_000_000) throw new Error('Please choose a Side A backup smaller than 2 MB.');
      state = parseBackup(await file.text(), state);
      const saved = persist();
      result.textContent = saved ? 'Your backup is restored. Your existing memories have been kept where they were newer.' : 'Your backup is open, but this browser cannot save it. Keep a downloaded copy.';
      updateNav();
      if (route === 'memories') renderMemories();
      else if (route === 'collection' || route === 'favorites') paintRecords();
    } catch (error) { result.textContent = error.message || 'This backup could not be opened.'; }
    input.value = '';
  }
});

dialog.addEventListener('click', event => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } });

async function boot() {
  try {
    const [recordsResponse, configResponse] = await Promise.all([fetch('/catalog.json', {cache: 'no-store'}), fetch('/api/config', {cache: 'no-store'})]);
    if (recordsResponse.status === 401 || configResponse.status === 401) { window.location.reload(); return; }
    if (!recordsResponse.ok) throw new Error('The record collection could not be loaded.');
    const records = await recordsResponse.json();
    config = configResponse.ok ? await configResponse.json() : {};
    if (!Array.isArray(records)) throw new Error('The record collection is not ready yet.');
    catalog = records.filter(t => t && typeof t.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(t.id) && typeof t.title === 'string' && typeof t.artist === 'string' && Number.isInteger(t.year) && t.year >= 1964 && t.year <= 1984);
    catalog = [...new Map(catalog.map(t => [t.id, t])).values()].sort((a, b) => a.year - b.year || a.artist.localeCompare(b.artist));
    if (!catalog.length) throw new Error('The first records are still being put on the shelf.');
    catalogMap = new Map(catalog.map(t => [t.id, t]));
    if (!validSession(state.session, catalog)) state.session = null;
    else state.session.answers = state.session.answers.map(a => ({...a, correct: a.selected === catalogMap.get(a.id).answerIndex, skipped: a.selected === null}));
    navigate('home', {focus: false});
    if (initial.error) notify(initial.error, true);
  } catch (error) {
    main.innerHTML = `<section class="error-page"><span class="eyebrow">Side A</span><h1>One moment.<br>The records aren’t ready.</h1><p>${esc(error.message || 'Please check your connection and try again.')}</p><button id="retry-load" class="button button-primary">Try again</button></section>`;
    document.querySelector('#retry-load').addEventListener('click', boot, {once: true});
  }
}

boot();
