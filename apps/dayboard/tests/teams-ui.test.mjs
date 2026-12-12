import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamsUI, preparePersonalCopy, prepareAccountMigration, preserveAccountMigrationBackup} from '../public/teams-ui.mjs';
import {BoardStore, makeTask, normalizeWorkspace} from '../public/model.mjs';

const NOW = '2026-11-16T12:00:00.000Z';
const project = (id, area, fields = {}) => ({id, area, name: id, url: '', description: '', starter: false, archived: false, ...fields});

function fixture() {
  return normalizeWorkspace({
    schemaVersion: 2, revision: 29, updatedAt: NOW,
    areas: [
      {id: 'career', name: 'Career', color: 'blue'},
      {id: 'dfe', name: 'DailyFlyer', color: 'green'},
      {id: 'life', name: 'Life', color: 'amber'},
    ],
    projects: [
      project('private-project', 'career', {description: 'PRIVATE project context'}),
      project('release-project', 'dfe', {description: 'Reviewed release context', starter: true}),
      project('archived-project', 'dfe', {archived: true}),
    ],
    tasks: [
      makeTask({id: 'private-task', title: 'PRIVATE career task', area: 'career', projectId: 'private-project', notes: 'PRIVATE notes', today: true}, NOW),
      makeTask({id: 'release', title: 'Review release', area: 'dfe', projectId: 'release-project', notes: 'Reviewed notes', url: 'https://example.test/release', checklist: [{id: 'step', text: 'Reviewed checklist', done: true}], today: true, starter: true, repeat: 'weekly', repeatNextId: 'next-release'}, NOW),
      makeTask({id: 'next-release', title: 'Next release', area: 'dfe', repeat: 'weekly', repeatNextId: 'private-task'}, NOW),
      makeTask({id: 'archived-release', title: 'Archived release', area: 'dfe', projectId: 'archived-project', status: 'done', completedAt: NOW, archived: true}, NOW),
      makeTask({id: 'private-archived', title: 'PRIVATE archived task', area: 'life', archived: true}, NOW),
    ],
    settings: {theme: 'light', density: 'compact', welcomeDismissed: true, lastBackupAt: NOW, lastReviewAt: NOW},
  });
}

test('reviewed copy contains only selected Areas, with their explicitly disclosed completed and archived work', () => {
  const result = preparePersonalCopy(fixture(), ['dfe']);
  assert.deepEqual(result.areas.map(area => [area.id, area.name]), [['dfe', 'DailyFlyer']]);
  assert.deepEqual(result.projects.map(item => item.id), ['release-project', 'archived-project']);
  assert.deepEqual(result.tasks.map(item => item.id), ['release', 'next-release', 'archived-release']);
  assert.equal(result.tasks.find(item => item.id === 'archived-release').archived, true);
  assert.equal(result.tasks.find(item => item.id === 'archived-release').status, 'done');
  assert.equal(result.projects.find(item => item.id === 'archived-project').archived, true);
  const release = result.tasks[0];
  assert.equal(release.notes, 'Reviewed notes');
  assert.equal(release.url, 'https://example.test/release');
  assert.deepEqual(release.checklist, [{id: 'step', text: 'Reviewed checklist', done: true}]);
  assert.equal(result.projects[0].description, 'Reviewed release context');
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|private-task|private-project|private-archived/);
});

test('personal Today, display choices, review history, and starter flags do not cross into the team copy', () => {
  const result = preparePersonalCopy(fixture(), ['dfe']);
  assert.ok(result.tasks.every(task => task.today === false && task.starter === false));
  assert.ok(result.projects.every(item => item.starter === false));
  assert.deepEqual(result.settings, {
    theme: 'dark', density: 'comfortable', welcomeDismissed: false, lastBackupAt: null, lastReviewAt: null,
  });
  assert.equal(result.revision, 0);
});

test('schema-v3 copying preserves selected source evidence without exposing unselected imported content', () => {
  const source = fixture();
  source.schemaVersion = 3;
  source.tasks[1].source = {
    provider: 'clickup', scope: 'Release', itemId: 'release-123', url: '', fingerprint: 'release-v1',
    original: {Description: 'Reviewed imported context'}, importedAt: NOW, baseline: {title: 'title-v1'},
  };
  source.tasks[0].source = {
    provider: 'teams', scope: 'PRIVATE conversation', itemId: '', url: '', fingerprint: 'private-v1',
    original: {Text: 'PRIVATE imported conversation'}, importedAt: NOW, baseline: {},
  };
  const before = JSON.stringify(source);
  const result = preparePersonalCopy(source, ['dfe']);
  assert.equal(result.schemaVersion, 3);
  assert.deepEqual(result.tasks[0].source, source.tasks[1].source);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/);
  assert.equal(preparePersonalCopy(source, ['life']).schemaVersion, 2, 'unrelated source metadata does not enter this selection');
  result.tasks[0].source.original.Description = 'Changed copied evidence';
  assert.equal(JSON.stringify(source), before);
});

test('selected recurrence links are retained while unselected, missing, and self references are removed', () => {
  const source = fixture();
  source.tasks.push(makeTask({id: 'missing-successor', title: 'Old recurrence', area: 'dfe', repeat: 'weekly', repeatNextId: 'deleted-task'}, NOW));
  source.tasks.push(makeTask({id: 'self-successor', title: 'Old self reference', area: 'dfe', repeat: 'weekly', repeatNextId: 'self-successor'}, NOW));
  const result = preparePersonalCopy(source, ['dfe']);
  const byId = new Map(result.tasks.map(task => [task.id, task]));
  assert.equal(byId.get('release').repeatNextId, 'next-release');
  for (const id of ['next-release', 'missing-successor', 'self-successor']) assert.equal(byId.get(id).repeatNextId, '');
  assert.ok(result.tasks.every(task => !task.repeatNextId || byId.has(task.repeatNextId)));
});

test('cross-Area project references never expand permission to include unselected project context', () => {
  const source = fixture();
  source.tasks[1].projectId = 'private-project';
  for (const selected of [['dfe'], ['career', 'dfe']]) {
    const result = preparePersonalCopy(source, selected);
    assert.equal(result.tasks.find(task => task.id === 'release').projectId, '');
    assert.ok(result.tasks.every(task => !task.projectId || result.projects.some(item => item.id === task.projectId && item.area === task.area)));
    assert.equal(result.projects.some(item => item.id === 'private-project'), selected.includes('career'));
  }
  assert.equal(source.tasks[1].projectId, 'private-project', 'repair affects only the prepared copy');
});

test('preparation and later edits to its result leave every personal source byte unchanged', () => {
  const source = fixture(), before = JSON.stringify(source);
  const freeze = value => {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  };
  freeze(source);
  const result = preparePersonalCopy(source, ['dfe']);
  result.tasks[0].notes = 'Changed copy';
  result.tasks[0].checklist[0].text = 'Changed copied checklist';
  result.projects[0].description = 'Changed copied context';
  result.areas[0].name = 'Changed copied Area';
  result.settings.theme = 'light';
  assert.equal(JSON.stringify(source), before);
});

test('copy requires explicit existing Area IDs and does not infer a selection from names', () => {
  const source = fixture();
  for (const selected of [[], ['missing'], ['dfe', 'missing'], ['DailyFlyer']]) {
    assert.throws(() => preparePersonalCopy(source, selected), /Choose at least one existing Area/);
  }
  assert.deepEqual(preparePersonalCopy(source, ['dfe', 'dfe']).areas.map(area => area.id), ['dfe']);
});

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
}

/** Only the dialog/event surface needed to test account and draft boundaries. */
function viewHarness({guard = () => true, hash = ''} = {}) {
  const oldDocument = globalThis.document, oldWindow = globalThis.window;
  const documentListeners = new Map(), dialogListeners = new Map(), sessions = new Map();
  const add = (map, name, listener) => { if (!map.has(name)) map.set(name, new Set()); map.get(name).add(listener); };
  const remove = (map, name, listener) => map.get(name)?.delete(listener);
  const node = () => ({innerHTML: '', textContent: '', hidden: false, children: [], dataset: {}, focus() {}, append(child) {this.children.push(child);}});
  let html = '', nodes = new Map();
  const dialog = {
    open: false,
    get innerHTML() { return html; },
    set innerHTML(value) { html = value; nodes = new Map(['#team-error', '#team-status', '#team-workspace-list', '#team-create-controls', '#team-creation-note', '#personal-workspace-list'].map(id => [id, node()])); },
    querySelector(selector) { return selector === '[data-teams-content]' ? (html.includes('data-teams-content') ? {} : null) : (html.includes('data-teams-content') ? nodes.get(selector) || null : null); },
    querySelectorAll() { return []; },
    classList: {add() {}}, setAttribute() {}, removeAttribute() {},
    close() { this.open = false; for (const listener of dialogListeners.get('close') || []) listener(); },
    addEventListener(name, listener) { add(dialogListeners, name, listener); },
    removeEventListener(name, listener) { remove(dialogListeners, name, listener); },
  };
  globalThis.document = {
    createElement() { return node(); },
    body: {classList: {remove() {}}},
    querySelector(selector) { return selector === '#utility-dialog' ? dialog : null; },
    addEventListener(name, listener) { add(documentListeners, name, listener); },
    removeEventListener(name, listener) { remove(documentListeners, name, listener); },
  };
  globalThis.window = {
    location: {origin: 'https://example.test', pathname: '/dayboard', search: '', hash},
    history: {replaceState(_state, _title, url) { globalThis.window.location.hash = new URL(url, 'https://example.test').hash; }},
    sessionStorage: {getItem: key => sessions.get(key), setItem: (key, value) => sessions.set(key, value), removeItem: key => sessions.delete(key)},
    addEventListener() {}, removeEventListener() {},
  };
  const saved = new Map();
  const storage = {getItem: key => saved.get(key) ?? null, setItem: (key,value) => saved.set(key,value), removeItem: key => saved.delete(key)};
  const localStore = new BoardStore({storage, initialState: fixture()});
  let authListener, store = localStore, activated = 0;
  const calls = {preview: 0}, notifications = [];
  const service = {
    storage, configured: true, user: {id: 'account-a', email: 'a@example.test'},
    init: async () => null,
    onAuthChange(listener) { authListener = listener; return () => {}; },
    listWorkspaces: async () => [],
    capabilities: async () => ({mayCreateWorkspace: false, workspaceLimit: 0, ownedWorkspaceCount: 0}),
    previewInvite: async () => { calls.preview++; return {}; },
  };
  const ui = createTeamsUI({
    service, localStore, getStore: () => store,
    onBeforeSwitch: guard,
    onWorkspaceChange: async next => { activated++; store = next; },
    openUtility(_title, body) { dialog.innerHTML = body; dialog.open = true; },
    notify: message => notifications.push(message), esc: value => String(value), icon: () => '',
  });
  return {
    ui, dialog, service, calls, sessions, notifications, saved, localStore,
    get store() { return store; },
    get activated() { return activated; },
    changeAccount() {
      const previousUserId = service.user.id;
      service.user = {id: 'account-b', email: 'b@example.test'};
      authListener({event: 'SIGNED_IN', user: service.user, previousUserId});
    },
    signIn(user) {
      const previousUserId = service.user?.id || null;
      service.user = user;
      authListener({event: 'SIGNED_IN', user, previousUserId});
    },
    async submit(form) {
      for (const listener of documentListeners.get('submit') || []) await listener({target: form, preventDefault() {}});
    },
    async click(name, extra = {}) {
      const button = {dataset: {teamAction: name, ...extra}};
      const event = {target: {closest: selector => selector === '[data-team-action]' ? button : null}, preventDefault() {}};
      for (const listener of documentListeners.get('click') || []) await listener(event);
    },
    dispose() {
      ui.dispose();
      if (oldDocument === undefined) delete globalThis.document; else globalThis.document = oldDocument;
      if (oldWindow === undefined) delete globalThis.window; else globalThis.window = oldWindow;
    },
  };
}

test('an invitation arriving during a dirty personal utility stays pending without replacing the draft', async () => {
  const token = 'a'.repeat(64);
  const view = viewHarness({guard: () => false, hash: `#invite=${token}`});
  try {
    view.dialog.innerHTML = '<form id="project-form">Personal project draft</form>';
    view.dialog.open = true;
    await view.ui.init();
    await view.ui.open();
    assert.equal(view.dialog.innerHTML, '<form id="project-form">Personal project draft</form>');
    assert.equal(view.calls.preview, 0, 'blocked review never reads invitation metadata');
    assert.equal(view.sessions.get('dfe.dayboard.pending-invite.v1'), token, 'the invitation remains available after finishing the draft');
  } finally { view.dispose(); }
});

test('a workspace opening under a previous account cannot activate after an identity change', async () => {
  const view = viewHarness(), response = deferred(), requested = deferred();
  let disposed = false;
  view.service.openWorkspace = () => { requested.resolve(); return response.promise; };
  try {
    await view.ui.init();
    await view.ui.open();
    const opening = view.click('select', {workspaceId: 'workspace-a'});
    await requested.promise;
    view.changeAccount();
    response.resolve({kind: 'shared', workspace: {id: 'workspace-a', name: 'Old account workspace'}, dispose() { disposed = true; }});
    await opening;
    assert.equal(view.activated, 0);
    assert.equal(disposed, true, 'the unused store must stop polling and subscribing');
    assert.doesNotMatch(view.dialog.innerHTML, /Old account workspace|a@example\.test/);
  } finally { view.dispose(); }
});

test('the workspace click handler opens the chooser when shared configuration is disabled', async () => {
  const view = viewHarness();
  view.service.configured = false;
  view.service.user = null;
  try {
    await view.ui.init();
    await view.click('workspaces');
    assert.equal(view.dialog.open, true);
    assert.match(view.dialog.innerHTML, /Account sync and shared workspaces are not available on this build yet/);
    assert.equal(view.notifications.length, 0);
  } finally { view.dispose(); }
});

test('an invited member can see their workspaces without being offered organizer controls', async () => {
  const view = viewHarness();
  view.service.listWorkspaces = async () => [{id: 'joined', name: 'Invited team', role: 'member', memberCount: 2}];
  try {
    await view.ui.init();
    await view.ui.open();
    assert.match(view.dialog.querySelector('#team-workspace-list').innerHTML, /Invited team/);
    assert.equal(view.dialog.querySelector('#team-create-controls').innerHTML, '');
    assert.match(view.dialog.querySelector('#team-creation-note').textContent, /organizer approval/);
    await view.click('create');
    assert.doesNotMatch(view.dialog.innerHTML, /team-create-form/);
    assert.match(view.dialog.querySelector('#team-error').textContent, /organizer approval/);
  } finally { view.dispose(); }
});

test('organizer creation follows the current account allowance and fails closed on a permissions error', async () => {
  const view = viewHarness();
  view.service.capabilities = async () => ({mayCreateWorkspace: true, workspaceLimit: 3, ownedWorkspaceCount: 1});
  try {
    await view.ui.init();
    await view.ui.open();
    assert.match(view.dialog.querySelector('#team-create-controls').innerHTML, /Create workspace/);
    assert.match(view.dialog.querySelector('#team-creation-note').textContent, /1 of 3/);
    view.service.capabilities = async () => { throw new Error('Permission lookup failed'); };
    await view.ui.open();
    assert.equal(view.dialog.querySelector('#team-create-controls').innerHTML, '');
    await view.click('create');
    assert.doesNotMatch(view.dialog.innerHTML, /team-create-form/);
  } finally { view.dispose(); }
});

test('shared-account password UI discloses the shared identity and offers only enabled authentication methods', async () => {
  const view = viewHarness();
  view.service.user = null;
  view.service.config = {hostingMode: 'shared-project', authMode: 'password', accountAppUrl: 'https://account.example.test/'};
  try {
    await view.ui.init(); await view.ui.open();
    assert.match(view.dialog.innerHTML, /type="password"/);
    assert.match(view.dialog.innerHTML, /autocomplete="current-password"/);
    assert.match(view.dialog.innerHTML, /same account and password as MayhemManaged/);
    assert.match(view.dialog.innerHTML, /boards and permissions stay separate/);
    assert.match(view.dialog.innerHTML, /Signing in does not upload your personal board/);
    assert.doesNotMatch(view.dialog.innerHTML, /Email me a sign-in link|team-email-link-form/);
    view.service.config.authMode = 'password-and-email-link';
    await view.ui.open();
    assert.match(view.dialog.innerHTML, /team-email-link-form/);
    assert.match(view.dialog.innerHTML, /existing account email/);
  } finally { view.dispose(); }
});

test('password submission clears the field before the request and opens the authorized workspace chooser after sign-in', async () => {
  const view = viewHarness(), savedFormData = globalThis.FormData;
  view.service.user = null;
  view.service.config = {hostingMode: 'shared-project', authMode: 'password'};
  const passwordInput = {value: '  temporary test password  '};
  const form = {id: 'team-signin-form', dataset: {signinMethod: 'password'}, reportValidity: () => true,
    values: {email: 'a@example.test', password: passwordInput.value}, querySelector: selector => selector === 'input[name="password"]' ? passwordInput : null};
  globalThis.FormData = class {
    constructor(element) { this.values = new Map(Object.entries(element.values)); }
    get(key) { return this.values.get(key); }
    delete(key) { this.values.delete(key); }
  };
  let requests = 0;
  view.service.requestSignIn = () => { throw new Error('Password sign-in must not request email'); };
  view.service.signInWithPassword = async (email, password) => {
    requests++;
    assert.equal(passwordInput.value, '');
    assert.equal(password, form.values.password);
    assert.equal(email, 'a@example.test');
    view.signIn({id: 'account-a', email});
    return {email};
  };
  try {
    await view.ui.init(); await view.ui.open(); await view.submit(form);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests, 1);
    assert.match(view.dialog.innerHTML, /Signed in as/);
    assert.match(view.dialog.querySelector('#team-workspace-list').innerHTML, /no shared workspaces yet/);
    assert.doesNotMatch(view.dialog.innerHTML, /temporary test password|type="password"/);
    assert.equal(view.activated, 0, 'sign-in does not create or automatically open any board');
    assert.equal(view.sessions.size, 0);
  } finally { globalThis.FormData = savedFormData; view.dispose(); }
});


function privateStore(userId = 'account-a', id = 'private-a') {
  return {kind: 'shared', userId, workspace: {id, name: 'My Dayboard', kind: 'personal', ownerId: userId, role: 'owner'}, state: fixture(), disposed: false, dispose() { this.disposed = true; }};
}
function enablePrivate(view) {
  view.service.config = {personalEnabled: true, sharedEnabled: false, hostingMode: 'shared-project', authMode: 'password'};
  view.service.getPersonalWorkspace = async () => null;
  view.service.createPersonalWorkspace = async () => { throw new Error('Unexpected upload'); };
}

test('private migration preparation preserves Today, identities, history and imported source evidence', () => {
  const source = fixture();
  source.schemaVersion = 3;
  source.tasks[0].source = {provider:'teams',scope:'Private',itemId:'',url:'',fingerprint:'source-1',original:{Message:'Saved reference'},importedAt:NOW,baseline:{}};
  const before = JSON.stringify(source), migration = prepareAccountMigration(source);
  assert.deepEqual(migration.board, source);
  assert.equal(migration.tasks, source.tasks.length);
  assert.equal(migration.archived, 2);
  assert.equal(migration.sources, 1);
  migration.board.tasks[0].notes = 'Different copy';
  assert.equal(JSON.stringify(source), before);
});

test('migration backup preserves exact saved bytes once and never rewrites the active board', () => {
  const values = new Map(), raw = '\n' + JSON.stringify(fixture(),null,3) + '\n';
  values.set('dfe.dayboard.v1', raw);
  const storage = {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const local = new BoardStore({storage});
  const key = preserveAccountMigrationBackup(local, 'account-a');
  assert.equal(values.get(key), raw);
  assert.equal(values.get(local.key), raw);
  local.commit(state=>{state.tasks[0].title='Later local edit';});
  preserveAccountMigrationBackup(local, 'account-a');
  assert.equal(values.get(key), raw, 'the first preserved copy is never replaced by later local edits');
  assert.throws(()=>preserveAccountMigrationBackup({storage:null},'account-a'),/cannot keep/);
});

test('restoring an account session loads its existing private board without creating or uploading the local copy', async () => {
  const view=viewHarness();enablePrivate(view);
  const account=privateStore();let reads=0,uploads=0;
  view.service.getPersonalWorkspace=async()=>{reads++;return account;};
  view.service.createPersonalWorkspace=async()=>{uploads++;};
  const before=view.localStore.exportJSON();
  try {
    await view.ui.init();
    assert.equal(reads,1);
    assert.equal(uploads,0);
    assert.equal(view.store,account);
    assert.equal(view.localStore.exportJSON(),before);
    assert.equal(view.saved.get('dfe.dayboard.preferred-board.v1.account-a'),'account');
  } finally {view.dispose();}
});

test('private account lookup honors a local draft and never autoloads over it', async () => {
  const view=viewHarness({guard:()=>false});enablePrivate(view);let reads=0;
  view.service.getPersonalWorkspace=async()=>{reads++;return privateStore();};
  try {
    await view.ui.init();
    assert.equal(reads,0);
    assert.equal(view.activated,0);
    assert.equal(view.store,view.localStore);
  } finally {view.dispose();}
});

test('an explicit browser-copy choice is remembered without disabling account sign-in elsewhere', async () => {
  const view=viewHarness();enablePrivate(view);
  view.saved.set('dfe.dayboard.preferred-board.v1.account-a','browser');let reads=0;
  view.service.getPersonalWorkspace=async()=>{reads++;return privateStore();};
  try {
    await view.ui.init();assert.equal(reads,0);
    await view.click('open-personal');
    assert.equal(reads,1);assert.equal(view.store.workspace.kind,'personal');
    await view.click('personal');
    assert.equal(view.store,view.localStore);
    assert.equal(view.saved.get('dfe.dayboard.preferred-board.v1.account-a'),'browser');
  } finally {view.dispose();}
});

test('private-only chooser does not read shared permissions or expose collaboration actions', async () => {
  const view=viewHarness();enablePrivate(view);
  view.service.listWorkspaces=async()=>{throw new Error('Unexpected shared lookup');};
  view.service.capabilities=async()=>{throw new Error('Unexpected shared permissions');};
  try {
    await view.ui.init();await view.ui.open();
    assert.match(view.dialog.innerHTML,/My Dayboard|Shared projects/);
    assert.match(view.dialog.querySelector('#personal-workspace-list').innerHTML,/Save this board to my account/);
    assert.doesNotMatch(view.dialog.innerHTML,/data-team-action="members"|data-team-action="create"/);
    await view.click('create');assert.doesNotMatch(view.dialog.innerHTML,/team-create-form/);
  } finally {view.dispose();}
});

test('first private upload needs review, preserves local source, and opens only the confirmed account board', async () => {
  const view=viewHarness();enablePrivate(view);const before=view.localStore.exportJSON(),rawBefore=view.saved.get(view.localStore.key);
  let uploads=0;const account=privateStore();
  view.service.createPersonalWorkspace=async board=>{uploads++;assert.deepEqual(board,JSON.parse(before));return {store:account,created:true};};
  try {
    await view.ui.init();await view.ui.open();assert.equal(uploads,0);
    await view.click('review-personal-upload');
    assert.match(view.dialog.innerHTML,/Today pins|imported tasks|Only your account/);
    assert.equal(uploads,0);
    await view.click('confirm-personal-upload');
    assert.equal(uploads,1);assert.equal(view.store,account);
    assert.equal(view.localStore.exportJSON(),before);
    assert.equal(view.saved.get('dfe.dayboard.v1.before-account-v1.account-a'),rawBefore);
    assert.match(view.dialog.innerHTML,/original local copy/);
  } finally {view.dispose();}
});

test('changing the browser board after review updates the review without uploading stale content', async () => {
  const view=viewHarness();enablePrivate(view);let uploads=0;
  view.service.createPersonalWorkspace=async()=>{uploads++;return {store:privateStore(),created:true};};
  try {
    await view.ui.init();await view.ui.open();await view.click('review-personal-upload');
    view.localStore.commit(state=>{state.tasks[0].title='Changed after review';});
    await view.click('confirm-personal-upload');
    assert.equal(uploads,0);
    assert.match(view.dialog.querySelector('#team-error').textContent,/changed after the review/);
    await view.click('confirm-personal-upload');assert.equal(uploads,1);
  } finally {view.dispose();}
});

test('a simultaneous account board creation opens the existing board and explains that local content was not overwritten', async () => {
  const view=viewHarness();enablePrivate(view);const account=privateStore();
  view.service.createPersonalWorkspace=async()=>({store:account,created:false});
  try {
    await view.ui.init();await view.ui.open();await view.click('review-personal-upload');await view.click('confirm-personal-upload');
    assert.equal(view.store,account);
    assert.match(view.dialog.innerHTML,/already had a Dayboard|opened it unchanged|was not uploaded over it/);
  } finally {view.dispose();}
});

test('a late private-board lookup from a previous account is disposed without activating', async () => {
  const view=viewHarness();enablePrivate(view);const response=deferred(),requested=deferred();const old=privateStore();
  view.service.getPersonalWorkspace=async()=>{requested.resolve();return response.promise;};
  try {
    const opening=view.ui.init();await requested.promise;
    view.service.config.personalEnabled=false;
    view.changeAccount();response.resolve(old);await opening;
    assert.equal(view.activated,0);assert.equal(old.disposed,true);
  } finally {view.dispose();}
});


test('an unconfirmed first upload exposes an original-request retry and never submits a changed local board', async () => {
  const view=viewHarness();enablePrivate(view);let uploads=0,retries=0;
  const original=view.localStore.exportJSON(),account=privateStore();
  view.service.createPersonalWorkspace=async()=>{uploads++;view.service.hasPendingPersonalCreate=true;throw new Error('The upload reply was lost.');};
  view.service.retryPersonalWorkspace=async()=>{retries++;view.service.hasPendingPersonalCreate=false;return {store:account,created:true};};
  try {
    await view.ui.init();await view.ui.open();await view.click('review-personal-upload');await view.click('confirm-personal-upload');
    assert.equal(view.activated,0);
    assert.equal(view.dialog.querySelector('#team-error').children[0].textContent,'Retry original upload');
    view.localStore.commit(state=>{state.tasks[0].title='A newer local edit';});
    await view.click('retry-personal-upload');
    assert.equal(uploads,1);assert.equal(retries,1);assert.equal(view.store,account);
    assert.notEqual(view.localStore.exportJSON(),original,'local edits remain in their independent copy');
  } finally {view.dispose();}
});

test('a failed account lookup never offers first-upload controls as if no remote board existed', async () => {
  const view=viewHarness();enablePrivate(view);
  view.service.getPersonalWorkspace=async()=>{throw new Error('Account check unavailable');};
  try {
    await view.ui.init();await view.ui.open();
    const panel=view.dialog.querySelector('#personal-workspace-list').innerHTML;
    assert.match(panel,/could not check/);
    assert.doesNotMatch(panel,/review-personal-upload|No account board yet/);
    assert.equal(view.activated,0);
  } finally {view.dispose();}
});
