import test from 'node:test';
import assert from 'node:assert/strict';
import {localCoopSound,coopNetworkInput} from '../public/coop-presentation.mjs';
import {CoopLobby} from '../public/coop-lobby.mjs';

const view=(id,x,y,obstacles=[])=>({player:{id,x,y,r:13},world:{obstacles,smokes:[]}});
test('network controls preserve auto reload and touch aim assistance without pulling through cover',()=>{
  const game=view('leader',100,100);game.world.enemies=[{x:300,y:110,health:100}];
  const controls={aimActive:true,aimAngle:0,fire:true};
  const assisted=coopNetworkInput(controls,game,{autoReload:false,aimAssist:true});
  assert.equal(assisted.autoReload,false);assert.ok(assisted.aimAngle>0);assert.equal(controls.aimAngle,0);
  assert.equal(coopNetworkInput(controls,game,{aimAssist:false}).aimAngle,0);
  game.world.obstacles=[{x:190,y:50,w:20,h:100,opaque:true,blocksShots:true}];
  assert.equal(coopNetworkInput(controls,game,{aimAssist:true}).aimAngle,0);
});
test('each listener hears the same shot from their own position and solid acoustic path',()=>{
  const event={type:'sound',kind:'shot',volume:1,detail:{sourceId:'squad-0',sourceX:100,sourceY:100,weapon:'kar98k',nearMiss:{intensity:1}}};
  const self=localCoopSound(event,view('squad-0',100,100));
  const other=localCoopSound(event,view('leader',300,100,[{x:190,y:50,w:20,h:100,opaque:true}]));
  assert.equal(self.detail.isPlayer,true);assert.equal(self.detail.sourceId,'player');assert.equal(self.detail.distanceMeters,0);
  assert.equal(other.detail.isPlayer,false);assert.equal(other.detail.sourceId,'squad-0');assert.equal(other.detail.distanceMeters,50);assert.ok(other.detail.pan<0);assert.equal(other.detail.occluded,true);
  assert.equal(other.detail.nearMiss,undefined);assert.equal(event.detail.sourceId,'squad-0');assert.ok(event.detail.nearMiss);
});
test('bullet cracks require a real near pass at that listener and never play behind the impact',()=>{
  const event={kind:'enemy-shot',detail:{sourceId:'enemy-1',sourceX:0,sourceY:100,projectileStart:{x:0,y:100},projectileEnd:{x:500,y:100},hitActorId:null}};
  assert.ok(localCoopSound(event,view('squad-1',250,130)).detail.nearMiss);
  assert.equal(localCoopSound(event,view('leader',250,300)).detail.nearMiss,undefined);
  assert.equal(localCoopSound(event,view('leader',700,125)).detail.nearMiss,undefined);
  assert.equal(localCoopSound({...event,detail:{...event.detail,hitActorId:'squad-1'}},view('squad-1',250,130)).detail.nearMiss,undefined);
});
test('explosion volume follows each listener while incoming artillery stays unlocated',()=>{
  const event={kind:'explosion',volume:1,detail:{sourceX:100,sourceY:100}};
  assert.ok(localCoopSound(event,view('leader',100,100)).volume>localCoopSound(event,view('squad-0',1800,1500)).volume*3);
  const incoming={kind:'artillery-incoming',volume:.7,detail:{ambient:true}};
  assert.deepEqual(localCoopSound(incoming,view('leader',100,100)),localCoopSound(incoming,view('squad-0',1800,1500)));
});

function lobbyFixture(){
  const calls={start:0,snapshot:0,finish:0},lobby=Object.create(CoopLobby.prototype);
  lobby.client={room:{code:'ABCDEF',status:'lobby'},actorId:'leader'};lobby.onBattle=()=>calls.start++;lobby.onSnapshot=()=>calls.snapshot++;lobby.onFinished=()=>calls.finish++;
  const packet=(roundId,time=0,epoch=2,result=null)=>({actorId:'leader',init:{battleId:'test-battle',roundId,epoch,spec:{id:'test-battle'},difficulty:'standard'},state:{time,finished:!!result,result}});
  return{calls,lobby,packet};
}
test('lobby snapshots cannot launch battle and ownership epochs do not restart an existing view',()=>{
  const {calls,lobby,packet}=lobbyFixture();lobby.receiveSnapshot(packet(1));assert.equal(calls.start,0);
  lobby.client.room.status='playing';lobby.receiveSnapshot(packet(2));lobby.receiveSnapshot(packet(2,.1,3));lobby.receiveSnapshot(packet(2,.2,4));
  assert.equal(calls.start,1);assert.equal(calls.snapshot,3);
});
test('new rounds reset even inside the first tick and each outcome is presented once',()=>{
  const {calls,lobby,packet}=lobbyFixture();lobby.client.room.status='playing';lobby.receiveSnapshot(packet(2));
  const result={success:false,reason:'All soldiers down'};lobby.receiveSnapshot(packet(2,.033,2,result));lobby.receiveSnapshot(packet(2,.033,3,result));
  assert.equal(calls.finish,1);lobby.receiveSnapshot(packet(3,0,4));assert.equal(calls.start,2);
  lobby.receiveSnapshot(packet(3,.033,4,result));assert.equal(calls.finish,2);
});
