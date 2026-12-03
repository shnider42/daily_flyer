// Exercise the real application state transitions with its actual physics,
// traffic, pursuit, ordered gates, and career settlement. The DOM is a stub:
// these tests deliberately make no claim about rendered layout or browser QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import * as physics from '../public/physics.mjs';
import * as world from '../public/world.mjs';
import * as career from '../public/career.mjs';
import * as rules from '../public/race-rules.mjs';
import * as pursuit from '../public/pursuit.mjs';
import {DrivingInput} from '../public/controls.mjs';
import {EngineAudio} from '../public/audio.mjs';
import {OnlineClient} from '../public/online-client.mjs';
import {OnlineUI} from '../public/online-ui.mjs';
import {OnlineDriving,PARKED_INPUT} from '../public/online-driving.mjs';
import {onlineServerURL} from '../public/online-config.mjs';

class Element {
  constructor(id = '', classes = '') {
    this.id = id; this.dataset = {}; this.children = []; this.listeners = new Map();
    this.textContent = ''; this.innerHTML = '';
    this.style = {setProperty(key, value) { this[key] = value; }};
    const names = new Set(classes.split(' '));
    this.classList = {contains:key => names.has(key), add:key => names.add(key),
      remove:key => names.delete(key), toggle:(key, on) => on ? names.add(key) : names.delete(key)};
  }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(fn); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  setAttribute() {} appendChild(element) { this.children.push(element); }
  getContext() { return {}; }
  getBoundingClientRect() {
    return {left:parseFloat(this.style.left) || 0, top:parseFloat(this.style.top) || 0,
      width:parseFloat(this.style.width) || 104, height:parseFloat(this.style.height) || 104};
  }
  querySelector() { return null; } querySelectorAll() { return []; }
  focus() {} blur() {} remove() {} setPointerCapture() {} releasePointerCapture() {}
}

function appHarness() {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const elements = new Map();
  for (const match of html.matchAll(/<[^>]*id="([^"]+)"[^>]*>/g)) {
    elements.set(match[1], new Element(match[1], match[0].match(/class="([^"]*)"/)?.[1] || ''));
  }
  const document = new Element(); document.hidden = false;
  document.body = new Element(); document.documentElement = new Element(); document.activeElement = new Element();
  document.getElementById = id => { if (!elements.has(id)) elements.set(id, new Element(id)); return elements.get(id); };
  document.createElement = () => new Element();
  document.getElementById('modalLayer').children = ['pausePanel','settingsPanel','resultPanel'].map(id => document.getElementById(id));
  const window = new Element();
  Object.assign(window, {innerWidth:1366,innerHeight:768,matchMedia:() => ({matches:false}),getComputedStyle:() => ({}),navigator:{maxTouchPoints:0}});
  const saved = new Map(), storageAdapter = {getItem:key => saved.get(key),setItem:(key,value) => saved.set(key,value)};
  const sandbox = {
    ...physics,...world,...career,...rules,...pursuit,
    planCityPursuit:pursuit.cityPathTo, hasClearSight:pursuit.lineClear,
    DrivingInput:class extends DrivingInput { constructor(options) {super({...options,documentRef:document,windowRef:window});} },
    OnlineClient:class extends OnlineClient {constructor(options){super({...options,storage:null});}},
    OnlineUI:class extends OnlineUI {constructor(options){super({...options,documentRef:document});}},
    OnlineDriving,PARKED_INPUT,onlineServerURL,
    EngineAudio, document, window, innerWidth:1366, innerHeight:768, devicePixelRatio:1,
    loadProfile:() => career.loadProfile(storageAdapter), saveProfile:profile => career.saveProfile(profile,storageAdapter),
    crypto:{randomUUID}, requestAnimationFrame() {}, addEventListener() {}, queueMicrotask() {},
    setTimeout() {return 0;}, clearTimeout() {}, console, Blob, URL, Math, Date, performance,
  };
  const context = vm.createContext(sandbox);
  const source = readFileSync(new URL('../public/app.mjs', import.meta.url), 'utf8');
  // Dependencies above are the real exported modules. Removing only static
  // imports lets Node run the unmodified application body in a DOM-free VM.
  vm.runInContext(source.replace(/^import .*;\r?\n/gm, ''), context);
  vm.runInContext(`
    function testOnlineStart() {
      onlineClient.id='driver-one';onlineClient.connected=true;
      onlineClient.room={code:'ABC123',hostId:'driver-one',phase:'racing',roundId:'round-one',options:{mode:'race',track:'harbor',laps:1},players:[{id:'driver-one',name:'One',car:'metro',ready:true,connected:true},{id:'driver-two',name:'Two',car:'metro',ready:true,connected:true}]};
      onlineStatus={state:'connected',message:'Connected',attempt:1};
      const gp=pointBehind(worlds.harbor.racePath,70),base=createCar('metro',gp.x,gp.y,gp.heading);
      const cars=['driver-one','driver-two'].map((id,i)=>({id,car:'metro',color:'#e9d6a8',name:i?'Two':'One',connected:true,ack:0,state:{...base,x:base.x+i*50},progress:makeProgress(worlds.harbor.racePath),position:i+1,finishedAt:null,penalty:0}));
      receiveSnapshot({type:'snapshot',roundId:'round-one',serverTime:Date.now(),elapsed:5,countdown:0,phase:'racing',mode:'race',track:'harbor',laps:1,cars,traffic:[],finishRemaining:null});
    }
    function testAdvance(seconds) {
      for (let frame = 0; frame < seconds * 60 && state === 'driving'; frame++) {
        time += 1 / 60;
        advanceRun(1 / 60);
      }
    }
    function testAutopilot() {
      input.read = () => drivePath(player, run.route, {targetSpeed:player.stats.topSpeed * .85,loop:run.event.kind !== 'delivery'});
    }
    function testSnapshot() {
      return JSON.stringify({state, event:run?.event.id, elapsed:run?.elapsed, credits:storage.credits,
        record:run ? storage.records[run.event.id] : null, licenses:storage.licenses, stats:storage.stats,
        progress:run?.progress, damage:player?.damage, position:run?.position,
        heading:$('resultHeading').innerHTML, result:$('resultContent').innerHTML});
    }
    function testAtDeliveryFinish() {
      const path=run.route, last=path.at(-1), prior=path.at(-2);
      const heading=Math.atan2(last.y-prior.y,last.x-prior.x), ux=Math.cos(heading), uy=Math.sin(heading);
      player.x=last.x-ux*3;player.y=last.y-uy*3;player.heading=heading;player.vx=ux*60;player.vy=uy*60;player.speed=60;
      run.progress.lastGate=path.length-2;run.progress.target=path.length-1;run.progress.passed=path.length-2;
      run.progress._lastX=player.x;run.progress._lastY=player.y;
      input.read=()=>({throttle:0,brake:0,steer:0});
    }
  `, context);
  return {
    run:code => vm.runInContext(code, context, {timeout:30000}),
    snapshot:() => JSON.parse(vm.runInContext('testSnapshot()', context)),
    saved,
  };
}

test('courier timeout wins a same-frame final-gate crossing and pays nothing', () => {
  const app = appHarness();
  app.run("startEvent('harbor-courier');run.countdown=0;testAtDeliveryFinish();run.elapsed=run.event.timeLimit-1/120;testAdvance(1/60);");
  const result = app.snapshot();
  assert.equal(result.state,'results');
  assert.equal(result.progress.finished,false);
  assert.equal(result.record.finishes,0);
  assert.equal(result.credits,5000);
  assert.equal(result.record.earned,0);
  assert.match(result.result,/Time ran out/);
});

test('a courier final gate before the deadline completes and persists its payout', () => {
  const app = appHarness();
  app.run("startEvent('harbor-courier');run.countdown=0;testAtDeliveryFinish();run.elapsed=run.event.timeLimit-.5;testAdvance(1/60);");
  const result = app.snapshot();
  assert.equal(result.state,'results');
  assert.equal(result.progress.finished,true);
  assert.equal(result.record.finishes,1);
  assert.ok(result.record.earned>0);
  assert.equal(result.credits,5000+result.record.earned);
  const persisted = JSON.parse(app.saved.get(career.STORAGE_KEY));
  assert.equal(persisted.credits,result.credits);
  assert.equal(persisted.records['harbor-courier'].finishes,1);
});

test('parked getaway driver is caught by the live pursuit flow without a payout', () => {
  const app = appHarness();
  app.run("startEvent('dockside-escape');input.read=()=>({throttle:0,brake:0,steer:0});testAdvance(85);");
  const result = app.snapshot();
  assert.equal(result.state,'results');
  assert.equal(result.record.finishes,0);
  assert.equal(result.credits,5000);
  assert.ok(result.elapsed<75,'patrols catch the stopped driver before the generic time limit');
  assert.match(result.result,/boxed|caught|patrol/i);
});

test('a moving getaway driver can break contact, finish, and earn the contract reward', () => {
  const app = appHarness();
  app.run("startEvent('dockside-escape');testAutopilot();testAdvance(85);");
  const result = app.snapshot();
  assert.equal(result.state,'results');
  assert.equal(result.record.finishes,1);
  assert.ok(result.elapsed>=45&&result.elapsed<75);
  assert.ok(result.credits>5000);
  assert.match(result.result,/broke contact/);
});

test('a complete license run settles once and unlocks the next racing tier', () => {
  const app = appHarness();
  app.run("startEvent('license-b');testAutopilot();testAdvance(100);");
  const result = app.snapshot();
  assert.equal(result.state,'results');
  assert.equal(result.progress.laps,1);
  assert.equal(result.record.finishes,1);
  assert.ok(['bronze','silver','gold'].includes(result.licenses['license-b']));
  assert.ok(result.credits>5000);
  app.run('finish(true);');
  assert.equal(app.snapshot().credits,result.credits,'a second finish cannot award money again');
  app.run("startEvent('ridge-sport');");
  assert.equal(app.snapshot().state,'driving');
  assert.equal(app.snapshot().event,'ridge-sport');
});

test('a complete six-car race reaches three laps, records standing, and pays once', () => {
  const app = appHarness();
  app.run("startEvent('harbor-club');testAutopilot();testAdvance(180);");
  const result = app.snapshot();
  assert.equal(result.state,'results');
  assert.equal(result.progress.laps,3);
  assert.equal(result.record.finishes,1);
  assert.ok(result.position>=1&&result.position<=6);
  assert.equal(result.record.bestPosition,result.position);
  assert.equal(result.stats.races,1);
  assert.ok(result.record.earned>0);
  assert.equal(result.credits,5000+result.record.earned);
  app.run('finish(true);');
  assert.equal(app.snapshot().credits,result.credits);
});

test('online round uses server progress and stock loaners independently of solo upgrades', () => {
  const app=appHarness();
  app.run("storage.upgrades.metro.engine=3;testOnlineStart();");
  assert.equal(app.snapshot().state,'driving');
  assert.equal(app.run('player.stats.power'),112);
  assert.equal(app.run('run.playerCount'),2);
  app.run("run.latest.cars[0].progress={...run.progress,target:12,passed:11,laps:0,finished:false};receiveSnapshot({...run.latest,elapsed:6});");
  assert.equal(app.run('run.progress.target'),12);
  assert.equal(app.run('run.elapsed'),6);
});

test('online pause parks locally while the session continues and does not mutate career', () => {
  const app=appHarness();app.run('testOnlineStart();');
  app.run('var sent=[];onlineClient.sendInput=value=>{sent.push(value);return 1;};pause();advanceOnline(1/60);');
  assert.equal(app.snapshot().state,'paused');
  assert.ok(app.run('run.elapsed')>5);
  assert.equal(app.run('sent[0].throttle'),0);
  assert.equal(app.run('sent[0].handbrake'),true);
  assert.match(app.run("$('pauseContext').textContent"),/keeps running/);
  assert.equal(app.snapshot().credits,5000);
  assert.equal(app.snapshot().stats.races,0);
});

test('online authoritative results and leaving never award solo credits or distance', () => {
  const app=appHarness();app.run('testOnlineStart();run.distance=100;');
  app.run("receiveOnlineResults({roundId:'round-one',results:[{id:'driver-one',name:'<img onerror=bad>',car:'metro',position:1,finished:true,time:42,penalty:0},{id:'driver-two',name:'Two',car:'metro',position:2,finished:false,time:null,penalty:0,reason:'DNF'}]});");
  const result=app.snapshot();assert.equal(result.state,'results');assert.equal(result.credits,5000);
  assert.match(result.result,/&lt;img onerror=bad&gt;/);assert.doesNotMatch(result.result,/<img/);
  app.run('leaveOnline();');
  assert.equal(app.snapshot().state,'menu');assert.equal(app.snapshot().stats.distance,0);
  assert.equal(app.snapshot().stats.races,0);assert.equal(app.snapshot().credits,5000);
});

test('host returning an online round to its lobby restores a usable solo event flow', () => {
  const app=appHarness();app.run('testOnlineStart();receiveRoom({...onlineClient.room,phase:"lobby"});');
  assert.equal(app.snapshot().state,'menu');assert.equal(app.run('screen'),'online');
  app.run("startEvent('free-drive');");
  assert.equal(app.snapshot().state,'driving');assert.equal(app.snapshot().event,'free-drive');
  assert.equal(app.run('onlineClient.connected'),false);
});
