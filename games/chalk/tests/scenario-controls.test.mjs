import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Exercise the actual app handler against asynchronous acknowledgements. Online
// interpolation replaces the projected game object while a command is in flight.
const app=readFileSync(new URL('../public/app.mjs',import.meta.url),'utf8');
const start=app.indexOf('async function requestScenarioCallin(');
const end=app.indexOf('\nfunction updateScenarioHUD(',start);
assert.ok(start>=0&&end>start,'production call-in handler is present');
const source=app.slice(start,end);
function fixture({connected=true}={}){
  let resolve,reject;
  const ack=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const messages=[],calls=[];
  const context={game:{scenario:true,playerId:101},pendingCallin:'smoke',supportRequest:null,
    soldierSelectionPending:false,vehicleActionPending:false,mode:'playing',paused:false,
    onlineEpoch:7,placingOrder:'callin',showMap:true,online:()=>connected,
    coop:{callin:(kind,point)=>{calls.push({kind,point});return ack;}},
    dispatchScenarioAction:()=>({ok:true}),clearInput:()=>{},syncMapUI:()=>{},
    audio:{click:()=>{}},updateHUD:()=>{},toast:message=>messages.push(message)};
  vm.createContext(context);vm.runInContext(source,context);
  return{context,resolve,reject,messages,calls,request:()=>context.requestScenarioCallin({x:200,y:300})};
}

test('online call-in acknowledgement closes targeting after interpolation replaces the game view',async()=>{
  const f=fixture(),pending=f.request();
  f.context.game={scenario:true,playerId:101,time:1.2};
  f.resolve({ok:true});await pending;
  assert.equal(f.calls.length,1);assert.equal(f.context.pendingCallin,null);
  assert.equal(f.context.showMap,false);assert.equal(f.context.placingOrder,false);
  assert.equal(f.context.supportRequest,null);assert.match(f.messages[0],/acknowledged/);
});

test('a call-in acknowledgement cannot dismiss a different actor or room epoch target',async()=>{
  for(const change of ['actor','epoch']){
    const f=fixture(),pending=f.request();
    if(change==='actor')f.context.game={scenario:true,playerId:102};else f.context.onlineEpoch++;
    f.resolve({ok:true});await pending;
    assert.equal(f.context.showMap,true);assert.equal(f.context.placingOrder,'callin');
    assert.equal(f.messages.length,0);assert.equal(f.context.supportRequest,null);
  }
});

test('support errors are scoped to the current match and allow a fresh request',async()=>{
  const current=fixture(),pending=current.request();
  current.reject(new Error('No support commitments remain.'));await pending;
  assert.equal(current.messages[0],'No support commitments remain.');assert.equal(current.context.supportRequest,null);
  const stale=fixture(),stalePending=stale.request();stale.context.mode='menu';stale.context.game=null;
  stale.reject(new Error('Old room closed.'));await stalePending;
  assert.equal(stale.messages.length,0);assert.equal(stale.context.supportRequest,null);
});

test('solo targeting accepts immediate support and selection transitions block duplicate commands',async()=>{
  const local=fixture({connected:false});await local.request();assert.equal(local.context.showMap,false);
  for(const key of ['soldierSelectionPending','vehicleActionPending','supportRequest']){
    const f=fixture();f.context[key]={pending:true};await f.request();assert.equal(f.calls.length,0);
  }
});
