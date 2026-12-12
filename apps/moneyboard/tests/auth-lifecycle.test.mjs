import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import * as model from '../public/model.mjs';
import * as ui from '../public/ui.mjs';
import * as learning from '../public/learn.mjs';
import {createMotion} from '../public/motion.mjs';
import {containDialogFocus} from '../public/onboarding.mjs';
import * as experience from '../public/experience.mjs';
import * as experienceUi from '../public/experience-ui.mjs';
import {accessView, authRequestError, canSendAccountEmail} from '../dist/access.mjs';

function deferred() { let resolve, reject; const promise = new Promise((r, j) => {resolve = r; reject = j;}); return {promise, resolve, reject}; }
function storage() { const values = new Map(); return {getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,String(v)), removeItem: k => values.delete(k)}; }
const pause = () => new Promise(resolve => setTimeout(resolve, 10));

async function harness({initialSignedIn=false,initializeWait=null,search=''}={}) {
  class Element {
    constructor() {this._html = ''; this._text = ''; this.handlers = {}; this.open = false; this.value = ''; this.dataset = {}; this.isConnected = true; this.classList = {add(){},remove(){},toggle(){},contains(){return false;}};}
    set innerHTML(value) {this._html = value; this._text = value.replace(/<[^>]+>/g,'');}
    get innerHTML() {return this._html;}
    set textContent(value) {this._text = value; this._html = value;}
    get textContent() {return this._text;}
    querySelector() {return new Element();}
    addEventListener(name, listener) {this.handlers[name] = listener;}
    setAttribute() {}
    focus() {}
    click() {}
    showModal() {this.open = true;}
    close() {this.open = false;}
    scrollIntoView() {}
  }
  const nodes = new Map(), handlers = {}, authCallbacks = new Set(), allAuthCallbacks = [];
  const node = selector => {if (!nodes.has(selector)) nodes.set(selector, new Element()); return nodes.get(selector);};
  const owner = {id: '00000000-0000-4000-8000-000000000001', email: 'private@example.com', email_confirmed_at: '2026-12-11T00:00:00Z', is_anonymous: false};
  const doc = model.blank('PRIVATE BUDGET OWNER'); doc.checking = 987654; doc.monthlyIncome = 222222;
  let session = initialSignedIn ? {user:owner} : null;
  const controls = {save: null, remove: null, signOut: null, savedDocument: null, emailReady: false, signIns: 0, signUps: 0, recoveries: 0, lastSubmit: null, welcomeEligible: [], onboardingCancels: 0};
  const emit = (event, next) => {session = next; for (const cb of authCallbacks) cb(event,next);};
  const client = {auth: {
    onAuthStateChange(cb) {authCallbacks.add(cb); allAuthCallbacks.push(cb);return {data:{subscription:{unsubscribe(){authCallbacks.delete(cb);}}}};},
    async initialize() {if(initializeWait)await initializeWait.promise;emit('INITIAL_SESSION',session);return {error:null};},
    async stopAutoRefresh() {},
    async signInWithPassword() {controls.signIns++;emit('SIGNED_IN',{user:owner});return {error:null};},
    async signUp() {controls.signUps++;return {data:{session:null},error:null};},
    async resetPasswordForEmail() {controls.recoveries++;return {error:null};},
    async signOut() {if(controls.signOut)await controls.signOut.promise;emit('SIGNED_OUT',null);return {error:null};}
  }};
  const remote = {
    async load() {return {document: structuredClone(doc), revision: 1, updated_at: '2026-12-11T12:00:00Z'};},
    async save(owner, revision, next) {controls.savedDocument = next;if(controls.save)await controls.save.promise;return {document: next,revision:revision+1};},
    async remove() {if(controls.remove)await controls.remove.promise;return true;}
  };
  const local = storage(), tab = storage();
  const context = {
    ...model,...ui,...learning,...experience,...experienceUi,createMotion,containDialogFocus,createOnboarding:()=>({maybeWelcome(options){controls.welcomeEligible.push(options.eligible);},cancel(){controls.onboardingCancels++;},afterRender(){},startTour(){},openWelcome(){}}),accessView,authRequestError,canSendAccountEmail:()=>controls.emailReady,
    accountClient: () => client, workspaceStore: () => remote,
    document: {querySelector: node, addEventListener(name,listener){handlers[name]=listener;}, documentElement:{dataset:{}},body:new Element(),createElement:()=>new Element()},
    window: {addEventListener(){},scrollTo(){}}, location: {hash:'',search,origin:'https://moneyboard.test',pathname:'/'},
    localStorage: local,sessionStorage: tab,crypto:webcrypto,structuredClone,Blob,URL,
    FormData: class {constructor(form){this.entries=Object.entries(form.fields);} [Symbol.iterator](){return this.entries[Symbol.iterator]();}},
    setTimeout(fn,ms){const timer=setTimeout(fn,ms);timer.unref();return timer;},clearTimeout,console
  };
  const source = (await readFile(new URL('../public/app.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
  runInNewContext(source + '\nglobalThis.checkState=()=>({mode,access,budget,identity,setupDraft,pendingImport,writing});globalThis.saveForTest=persist;',context);
  await pause();
  const click = (action, extra={}) => handlers.click({target:{closest:()=>({dataset:{action,...extra}})}});
  const submit = (id, fields={}) => {const submitButton=new Element();controls.lastSubmit=submitButton;return handlers.submit({preventDefault(){},target:{id,fields,dataset:{},reportValidity:()=>true,querySelector:()=>submitButton}});};
  const login = async () => {emit('SIGNED_IN',{user:owner});await pause();};
  return {context,node,local,tab,controls,owner,doc,emit,click,submit,login,allAuthCallbacks,authCallbacks};
}

test('signout immediately erases private markup and drafts, and ignores late old-session events', async () => {
  const h=await harness();await h.login();await h.click('setup');
  assert.equal(h.context.checkState().mode,'cloud');
  assert.ok(h.context.checkState().setupDraft);
  assert.match(h.node('#eyebrow').textContent,/PRIVATE BUDGET OWNER/);
  const oldCallback=h.allAuthCallbacks.at(-1);h.tab.setItem('moneyboard.recovery.user',h.owner.id);
  h.controls.signOut=deferred();const logout=h.click('sign-out');
  assert.equal(h.context.checkState().setupDraft,null);
  assert.equal(h.context.checkState().budget,undefined);
  assert.equal(h.context.checkState().identity,null);
  for(const selector of ['#content','#eyebrow','#main-nav','#level-card','#context-banner','#dialog-content'])assert.equal(h.node(selector).innerHTML,'',selector);
  assert.equal(h.tab.getItem('moneyboard.recovery.user'),null);
  oldCallback('TOKEN_REFRESHED',{user:h.owner});await pause();
  assert.equal(h.context.checkState().identity,null);
  h.controls.signOut.resolve();await logout;await pause();
  oldCallback('SIGNED_IN',{user:h.owner});await pause();
  assert.equal(h.context.checkState().mode,'access');
  assert.equal(h.context.checkState().identity,null);
  assert.equal(h.authCallbacks.size,1,'one subscription remains after recreating the signed-out client');
});

test('a personal save completing after switching to the example cannot restore or persist private data there', async () => {
  const h=await harness();await h.login();h.controls.save=deferred();
  const saving=h.context.saveForTest(d=>({...d,checking:12345}));
  await h.click('example');h.controls.save.resolve();
  await assert.rejects(saving,/active budget changed/);
  assert.equal(h.context.checkState().mode,'example');
  assert.equal(h.context.checkState().budget.profile.name,'Alex · fictional example');
  assert.equal(h.local.getItem('dfe.moneyboard.example.v1'),null);
  assert.doesNotMatch(h.node('#content').innerHTML,/PRIVATE BUDGET OWNER/);
});

test('late budget deletion and file-import results cannot replace a newer workspace or show private previews', async () => {
  const h=await harness();await h.login();h.controls.remove=deferred();
  const deleting=h.submit('delete-form',{confirmation:'DELETE'});
  await h.click('example');h.controls.remove.resolve();await deleting;
  assert.equal(h.context.checkState().mode,'example');
  await h.click('import');const read=deferred();
  const importing=h.node('#import-file').handlers.change({target:{files:[{size:2000,text:()=>read.promise}]}});
  await h.click('personal');await pause();
  read.resolve(JSON.stringify(h.doc));await importing;
  assert.equal(h.context.checkState().mode,'cloud');
  assert.equal(h.context.checkState().pendingImport,null);
  assert.equal(h.node('#dialog').open,false);
  assert.equal(h.node('#dialog-content').innerHTML,'');
});

test('expired sessions clear the recovery marker and save failures stop displaying a pending save', async () => {
  const h=await harness();await h.login();h.controls.save=deferred();
  const saving=h.context.saveForTest(d=>({...d,checking:12345}));
  h.controls.save.reject(Error('Network unavailable'));
  await assert.rejects(saving,/Network unavailable/);
  assert.match(h.node('#save-status').textContent,/Not saved/);
  assert.equal(h.context.checkState().writing,false);
  h.tab.setItem('moneyboard.recovery.user',h.owner.id);h.emit('SIGNED_OUT',null);await pause();
  assert.equal(h.tab.getItem('moneyboard.recovery.user'),null);
  assert.equal(h.node('#content').innerHTML,'');
});

test('pending email setup blocks provider requests even on programmatic submission while password sign-in stays available', async () => {
  assert.equal(typeof canSendAccountEmail(),'boolean');
  const h=await harness();await h.click('sign-up');
  await h.submit('authSignup',{email:'new@example.com',password:'a-long-test-password'});
  assert.equal(h.controls.signUps,0);
  assert.equal(h.controls.lastSubmit.disabled,true);
  assert.match(h.node('#accessNotice').textContent,/pending operator setup/);
  await h.click('forgot');await h.submit('authForgot',{email:'new@example.com'});
  assert.equal(h.controls.recoveries,0);
  assert.equal(h.controls.lastSubmit.disabled,true);
  await h.click('sign-in');await h.submit('authSignin',{email:'private@example.com',password:'a-long-test-password'});await pause();
  assert.equal(h.controls.signIns,1);
  assert.equal(h.context.checkState().mode,'cloud');
  h.controls.emailReady=true;
  await h.click('forgot');await h.submit('authForgot',{email:'private@example.com'});
  assert.equal(h.controls.recoveries,1);
  await h.click('sign-up');await h.submit('authSignup',{email:'new@example.com',password:'a-long-test-password'});
  assert.equal(h.controls.signUps,1);
});


test('welcome eligibility waits for resolved authentication and never becomes true for an existing signed-in session', async () => {
  const wait=deferred();const h=await harness({initialSignedIn:true,initializeWait:wait});
  assert.equal(h.controls.welcomeEligible.includes(true),false);
  wait.resolve();await pause();await pause();
  assert.equal(h.context.checkState().mode,'cloud');
  assert.equal(h.controls.welcomeEligible.includes(true),false);
  assert.ok(h.controls.onboardingCancels>0,'private workspace transition cancels first-visit UI');
});

test('welcome is eligible only after a signed-out initial session and is suppressed on email callbacks', async () => {
  const wait=deferred();const h=await harness({initializeWait:wait});
  assert.equal(h.controls.welcomeEligible.includes(true),false);
  wait.resolve();await pause();
  assert.equal(h.controls.welcomeEligible.at(-1),true);
  const callback=await harness({search:'?code=confirmation-test-code'});
  assert.equal(callback.controls.welcomeEligible.includes(true),false);
});
