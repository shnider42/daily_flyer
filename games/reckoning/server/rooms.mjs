// Invitation rooms adapted from CHALK @ bd9645a and its Farwake transport.
// One process owns every battle; credentials and private rooms are temporary.
import {createCoopSimulation} from '../public/coop-simulation.mjs';
import {getCoopBattle,DEFAULT_COOP_BATTLE,COOP_DIFFICULTIES} from '../public/coop-battles.mjs';
import {SnapshotDeltaEncoder} from '../public/snapshot-delta.mjs';
import {PROTOCOL,MAX_HUMANS,ACTOR_IDS,SIMULATION_HZ,SNAPSHOT_HZ,INPUT_TIMEOUT_MS,
  DISCONNECT_GRACE_MS,HOST_PROMOTION_MS,ONE_SHOT_ACTIONS,normalizeRoomCode,validRoomCode,
  cleanInput,EMPTY_INPUT,newRoomCode,newPlayerId,newSecret,secretHash,verifySecret,cleanName} from './protocol.mjs';

const emptyActions=()=>({reload:false,smoke:false});
const alive=actor=>!!actor&&actor.health>0&&!actor.down;
const validDifficulty=value=>COOP_DIFFICULTIES.includes(value);
const aliases={returnLobby:'return_lobby',selectSoldier:'select_soldier'};
const clone=value=>structuredClone(value);

export class CoopRooms {
  // The initial free service is capped at three simultaneous private battles.
  // Raise the environment limit only after measuring the deployed instance.
  constructor({now=()=>Date.now(),maxRooms=3,idleMs=15*60*1000,emptyMs=60000,
    graceMs=DISCONNECT_GRACE_MS,hostPromotionMs=HOST_PROMOTION_MS,snapshotHz=SNAPSHOT_HZ,
    createSimulation=createCoopSimulation,onError=()=>{}}={}) {
    this.now=now;this.maxRooms=Math.max(1,Math.min(64,Number(maxRooms)||3));
    this.idleMs=idleMs;this.emptyMs=emptyMs;this.graceMs=graceMs;this.hostPromotionMs=hostPromotionMs;
    this.snapshotEvery=Math.max(1,Math.round(SIMULATION_HZ/snapshotHz));
    this.createSimulation=createSimulation;this.onError=onError;this.rooms=new Map();this.shuttingDown=false;
    this.metrics={snapshots:0,bytes:0,skipped:0,steps:0};
  }
  reject(peer,reason,code='unavailable',fatal=false) {
    peer.send({type:'error',reason,code});if(fatal)peer.close?.(4001,reason.slice(0,100));return false;
  }
  result(peer,message,ok,reason='') {
    const packet={type:'result',id:message.id||null,ok,...(reason?{reason}:{})};
    if(message.id)peer.send(packet);else if(!ok)peer.send({type:'error',reason,code:'command'});
    return packet;
  }
  _newPlayer(slot,name) {
    const token=newSecret();return {player:{id:newPlayerId(),name:cleanName(name,slot===0?'Squad leader':'Squad mate'),
      slot,tokenHash:secretHash(token),peer:null,seq:0,input:{...EMPTY_INPUT},actions:emptyActions(),
      lastInput:this.now(),disconnectedAt:null,ready:false,commands:new Map()},token};
  }
  _event(room,event) {
    room.events.push({...event,id:++room.eventSequence,time:this.now()});
    if(room.events.length>128)room.events.splice(0,room.events.length-128);
  }
  _newGame(room) {
    room.epoch++;room.roundId++;room.tick=0;room.result=null;room.events=[];
    room.spec=getCoopBattle(room.battleId);
    room.sim=this.createSimulation(room.spec,{difficulty:room.difficulty,
      onSound:(name,volume=1,detail={})=>this._event(room,{type:'sound',name,volume,detail}),
      onEvent:text=>this._event(room,{type:'event',text:String(text).slice(0,1200)}),
      onComplete:result=>{
        room.result=clone(result);room.status=result.success?'won':'lost';
        room.reason=result.reason||'Battle complete.';this._event(room,{type:'complete',result:room.result});
      }});
    room.game=room.sim.game;
    for(const player of room.players)this._clearInput(player);
    this._syncHumans(room);
  }
  _clearInput(player) {
    player.input={...EMPTY_INPUT};player.actions=emptyActions();player.lastInput=this.now();
  }
  _refreshAssignments(room) {
    // Physical soldiers survive ownership changes. In-flight controls do not.
    room.epoch++;for(const player of room.players)this._clearInput(player);this._syncHumans(room);
  }
  _syncHumans(room) {room.sim.setHumans(room.players.filter(player=>player.peer).map(player=>ACTOR_IDS[player.slot]));}
  _actor(room,player) {return room.game.roster.find(actor=>actor.id===ACTOR_IDS[player.slot]);}
  _publicRoom(room) {
    return {code:room.code,hostId:room.hostId,leaderId:room.players.find(player=>player.slot===0)?.id||null,
      status:room.status,battleId:room.battleId,difficulty:room.difficulty,epoch:room.epoch,roundId:room.roundId,reason:room.reason,capacity:MAX_HUMANS,
      players:room.players.map(player=>{
        const actor=this._actor(room,player);return {id:player.id,name:player.name,actorId:ACTOR_IDS[player.slot],slot:player.slot,
          role:player.slot===0?'leader':'member',soldierName:actor?.name||'Soldier',connected:!!player.peer,ready:player.ready};
      }),
      soldiers:ACTOR_IDS.map((id,slot)=>{
        const actor=room.game.roster.find(item=>item.id===id),owner=room.players.find(player=>player.slot===slot);
        return {id,slot,name:actor?.name||'Soldier',role:slot===0?'leader':'member',alive:alive(actor),
          downed:!!actor&&(actor.health<=0||actor.down===true),claimedBy:owner?.id||null,connected:!!owner?.peer};
      })};
  }
  _attach(room,player,peer,token) {
    if(player.peer&&player.peer!==peer) {
      const previous=player.peer;previous.roomCode=null;previous.playerId=null;
      previous.send({type:'replaced',reason:'This player connected in another tab.'});previous.close?.(4009,'Session replaced');
    }
    player.peer=peer;player.disconnectedAt=null;player.seq=0;this._clearInput(player);player.commands.clear();
    peer.roomCode=room.code;peer.playerId=player.id;peer.deltaEncoder=new SnapshotDeltaEncoder();peer.lastFullAt=0;peer.eventCursor=room.eventSequence;
    room.lastActivity=this.now();room.emptySince=null;this._refreshAssignments(room);
    peer.send({type:'joined',session:{code:room.code,playerId:player.id,token},room:this._publicRoom(room)});
    this.snapshot(room,{reset:true});
  }
  create(peer,message) {
    if(this.rooms.size>=this.maxRooms)return this.reject(peer,'All battle rooms are busy. Try again shortly.','capacity',true);
    const battleId=message.battleId??DEFAULT_COOP_BATTLE,difficulty=message.difficulty??'standard';
    if(!getCoopBattle(battleId)||!validDifficulty(difficulty))return this.reject(peer,'Choose an available battle and difficulty.','configuration',true);
    let code;do{code=newRoomCode();}while(this.rooms.has(code));
    const {player,token}=this._newPlayer(0,message.name),now=this.now();
    const room={code,hostId:player.id,players:[player],battleId,difficulty,epoch:0,roundId:0,sim:null,game:null,
      tick:0,transportTick:0,status:'lobby',result:null,events:[],eventSequence:0,
      reason:'Share the room code. Each player readies before deployment.',createdAt:now,lastActivity:now,emptySince:null};
    this._newGame(room);this.rooms.set(code,room);this._attach(room,player,peer,token);return true;
  }
  join(peer,message,resume=false) {
    const code=normalizeRoomCode(message.code),room=validRoomCode(code)?this.rooms.get(code):null;
    if(!room)return this.reject(peer,'That battle room ended or does not exist. Ask for a fresh code.','room-not-found',true);
    this._expirePlayers(room);
    if(resume) {
      const player=room.players.find(item=>item.id===message.playerId);
      if(!player||!verifySecret(message.token,player.tokenHash)||
        player.disconnectedAt!==null&&this.now()-player.disconnectedAt>this.graceMs)
        return this.reject(peer,'The reconnect pass expired or is invalid. Join again with the room code.','invalid-session',true);
      this._attach(room,player,peer,message.token);return true;
    }
    if(room.players.length>=MAX_HUMANS)return this.reject(peer,'This room already has three players or reserved reconnect places.','room-full',true);
    const slot=ACTOR_IDS.findIndex((id,index)=>!room.players.some(player=>player.slot===index)&&
      (room.status!=='playing'||alive(room.game.roster.find(actor=>actor.id===id))));
    if(slot<0)return this.reject(peer,'No standing soldier is available. Ask the host to return to the room briefing.','no-soldier',true);
    const {player,token}=this._newPlayer(slot,message.name);player.ready=room.status!=='lobby';room.players.push(player);
    room.reason=room.status==='lobby'?'Choose Ready when you have read the orders.':'A squad mate joined the battle.';
    this._attach(room,player,peer,token);return true;
  }
  handle(peer,message) {
    if(!message||typeof message!=='object'||Array.isArray(message)||typeof message.type!=='string')return;
    const type=aliases[message.type]||message.type;
    if(type==='ping'){peer.send({type:'pong',sentAt:Number.isFinite(message.sentAt)?message.sentAt:0,serverTime:this.now()});return;}
    if(this.shuttingDown)return this.reject(peer,'The battle service is restarting. Rejoin shortly.','restarting',true);
    if(['create','join','resume'].includes(type)) {
      if(peer.roomCode)return this.reject(peer,'Leave your current room before joining another.');
      if(message.protocol!==PROTOCOL)return this.reject(peer,'Refresh all game tabs to use the same version.','protocol',true);
      return type==='create'?this.create(peer,message):this.join(peer,message,type==='resume');
    }
    const room=this.rooms.get(peer.roomCode),player=room?.players.find(item=>item.id===peer.playerId);
    if(!room||player?.peer!==peer)return;
    room.lastActivity=this.now();
    if(type==='resync'){this.snapshot(room,{only:peer,reset:true});return;}
    if(type==='leave'){this.leave(peer);return;}
    if(type==='input') {
      if(!Number.isSafeInteger(message.seq)||message.seq<=player.seq||message.epoch!==room.epoch)return;
      const input=cleanInput(message.input);player.seq=message.seq;player.lastInput=this.now();
      if(room.status!=='playing'){this._clearInput(player);return;}
      if(message.cancelActions===true){
        this._clearInput(player);
        // A menu can keep a soldier below cover, but cannot retain any action.
        player.input.crouch=input.crouch;return;
      }
      for(const action of ONE_SHOT_ACTIONS)player.actions[action] ||= input[action];
      player.input={...input,reload:false,smoke:false};return;
    }
    if(message.id!==undefined&&(typeof message.id!=='string'||message.id.length<1||message.id.length>80))
      return this.reject(peer,'Invalid command identifier.','protocol');
    if(message.id&&player.commands.has(message.id)){peer.send(player.commands.get(message.id));return;}
    const finish=(ok,reason='')=>{
      const result=this.result(peer,message,ok,reason);
      if(message.id){player.commands.set(message.id,result);while(player.commands.size>64)player.commands.delete(player.commands.keys().next().value);}
      return ok;
    };
    if(message.epoch!==room.epoch)return finish(false,'The squad changed. Wait for the current battle state.');
    const host=player.id===room.hostId;
    if(['start','restart','configure','return_lobby'].includes(type)&&!host)return finish(false,'Only the room host can change this setting.');
    if(type==='ready') {
      if(room.status!=='lobby')return finish(false,'Readiness is set in the room briefing.');
      if(typeof message.ready!=='boolean')return finish(false,'Choose Ready or Not ready.');
      player.ready=message.ready;room.reason=room.players.filter(item=>item.peer).every(item=>item.ready)?'Everyone is ready. The host can deploy.':'Waiting for players to ready.';
    } else if(type==='configure') {
      if(room.status!=='lobby')return finish(false,'Return to the briefing before changing the battle.');
      const battleId=message.battleId??room.battleId,difficulty=message.difficulty??room.difficulty;
      if(!getCoopBattle(battleId)||!validDifficulty(difficulty))return finish(false,'Choose an available battle and difficulty.');
      room.battleId=battleId;room.difficulty=difficulty;this._newGame(room);
      for(const member of room.players)member.ready=false;room.reason='Orders updated. Everyone must ready again.';
    } else if(type==='start'||type==='restart') {
      if(type==='start'&&room.status!=='lobby')return finish(false,'The battle has already started.');
      if(type==='start'&&!room.players.filter(member=>member.peer).every(member=>member.ready))return finish(false,'Every connected player must choose Ready.');
      room.status='playing';this._newGame(room);room.reason='Battle underway. Unoccupied soldiers are controlled by AI.';
    } else if(type==='return_lobby') {
      room.status='lobby';this._newGame(room);for(const member of room.players)member.ready=false;
      room.reason='Choose a battle and ready together.';
    } else if(type==='select_soldier') {
      if(!['lobby','playing'].includes(room.status))return finish(false,'Return to the briefing before choosing another soldier.');
      const slot=ACTOR_IDS.indexOf(message.actorId),actor=room.game.roster.find(item=>item.id===message.actorId);
      if(slot<0||!actor)return finish(false,'Choose one of the three squad soldiers.');
      const owner=room.players.find(member=>member.slot===slot&&member!==player);
      if(owner)return finish(false,owner.peer?`${actor.name} is controlled by ${owner.name}.`:`${actor.name} is reserved while ${owner.name} reconnects.`);
      if(room.status==='playing'&&!alive(actor))return finish(false,'Choose a standing soldier.');
      if(player.slot===slot)return finish(true);
      player.slot=slot;this._refreshAssignments(room);room.reason=`${player.name} now controls ${actor.name}. AI takes the previous soldier.`;
    } else if(type==='order') {
      if(room.status!=='playing')return finish(false,'Deploy before giving squad orders.');
      if(player.slot!==0)return finish(false,'The player controlling the squad leader gives AI orders.');
      if(!alive(this._actor(room,player)))return finish(false,'The squad leader is unable to give orders.');
      if(!room.game.commandAvailable)return finish(false,'In this battle you follow the NPC commander’s orders.');
      if(!['move','follow','hold','assist'].includes(message.order))return finish(false,'Unknown squad order.');
      const point=message.point;
      if(message.order==='move'&&(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||
        point.x<0||point.y<0||point.x>room.game.world.width||point.y>room.game.world.height))return finish(false,'Choose a destination inside the battlefield.');
      if(!room.sim.order(ACTOR_IDS[player.slot],message.order,point))return finish(false,'That squad order is unavailable.');
    } else return finish(false,'Unknown room command.');
    finish(true);this.snapshot(room,{reset:type!=='ready'&&type!=='order'});return true;
  }
  snapshotFor(room,player,state=room.sim.snapshot({full:true}),publicRoom=this._publicRoom(room)) {
    return {type:'snapshot',tick:room.tick,serverTime:this.now(),selfId:player.id,actorId:ACTOR_IDS[player.slot],ack:player.seq,
      init:{battleId:room.battleId,difficulty:room.difficulty,epoch:room.epoch,roundId:room.roundId,spec:room.spec},
      room:publicRoom,state,events:room.events.filter(event=>event.id>(player.peer?.eventCursor||0)&&this.now()-event.time<=2500)};
  }
  snapshot(room,{only=null,reset=false}={}) {
    let state,publicRoom;
    for(const player of room.players) {
      const peer=player.peer;if(!peer||only&&peer!==only)continue;
      // A skipped send must not establish a delta baseline.
      if(peer.bufferedAmount>0){this.metrics.skipped++;continue;}
      state ||= room.sim.snapshot({full:true});publicRoom ||= this._publicRoom(room);
      peer.deltaEncoder ||= new SnapshotDeltaEncoder();
      const prepared=peer.deltaEncoder.prepare(this.snapshotFor(room,player,state,publicRoom),
        {reset:reset||this.now()-(peer.lastFullAt||0)>=5000});
      if(peer.sendRaw(prepared.data)!==false) {
        peer.deltaEncoder.commit(prepared);peer.eventCursor=room.eventSequence;if(prepared.full)peer.lastFullAt=this.now();
        this.metrics.snapshots++;this.metrics.bytes+=Buffer.byteLength(prepared.data);
      }
    }
  }
  _promote(room,force=false) {
    const host=room.players.find(player=>player.id===room.hostId);if(host?.peer)return false;
    if(!force&&host&&host.disconnectedAt!==null&&this.now()-host.disconnectedAt<this.hostPromotionMs)return false;
    const next=room.players.find(player=>player.peer);if(!next||next.id===room.hostId)return false;
    room.hostId=next.id;room.reason=`${next.name} is now the room host.`;return true;
  }
  _expirePlayers(room) {
    const retained=room.players.filter(player=>player.peer||player.disconnectedAt===null||this.now()-player.disconnectedAt<=this.graceMs);
    if(retained.length===room.players.length)return false;
    room.players=retained;this._refreshAssignments(room);this._promote(room,true);return true;
  }
  disconnect(peer) {
    const room=this.rooms.get(peer.roomCode),player=room?.players.find(item=>item.id===peer.playerId);
    if(!room||player?.peer!==peer)return;
    player.peer=null;player.disconnectedAt=this.now();player.ready=false;this._clearInput(player);
    peer.roomCode=null;peer.playerId=null;this._refreshAssignments(room);
    room.reason=`${player.name} disconnected. AI has their soldier for the 30-second reconnect window.`;
    if(!room.players.some(member=>member.peer))room.emptySince=this.now();
    this.snapshot(room,{reset:true});
  }
  leave(peer) {
    const room=this.rooms.get(peer.roomCode),player=room?.players.find(item=>item.id===peer.playerId);
    if(!room||player?.peer!==peer)return;
    peer.send({type:'left',reason:'You left the battle room.'});peer.roomCode=null;peer.playerId=null;player.peer=null;
    room.players=room.players.filter(member=>member!==player);this._refreshAssignments(room);this._promote(room,true);
    peer.close?.(1000,'Left battle room');
    if(!room.players.some(member=>member.peer)){this.end(room,'The battle room is empty.');return;}
    room.reason='A squad mate left. AI has taken their place.';this.snapshot(room,{reset:true});
  }
  step(dt=1/SIMULATION_HZ) {
    const now=this.now();
    for(const room of [...this.rooms.values()]) {
      try{this._stepRoom(room,dt,now);}
      catch(error){
        // One broken simulation must not freeze the remaining rooms on every tick.
        try{this.onError(error,room);}catch{}
        this.end(room,'This battle stopped after a server error. Create a fresh room.',1011);
      }
    }
  }
  _stepRoom(room,dt,now) {
    if(now-room.lastActivity>this.idleMs||room.emptySince!==null&&now-room.emptySince>this.emptyMs) {
      this.end(room,'This battle room expired. Create a fresh room.');return;
    }
    let changed=this._expirePlayers(room);changed=this._promote(room)||changed;room.transportTick++;
    if(room.status==='playing'&&room.players.some(player=>player.peer)) {
      const inputs={},humanIds=[];
      for(const player of room.players) {
        if(!player.peer)continue;const actorId=ACTOR_IDS[player.slot];humanIds.push(actorId);
        inputs[actorId]=now-player.lastInput<=INPUT_TIMEOUT_MS?{...player.input,...player.actions}:{...EMPTY_INPUT};
        player.actions=emptyActions();
      }
      const previous=room.status;room.sim.step(dt,inputs,humanIds);room.tick++;this.metrics.steps++;
      if(room.status!==previous)changed=true;
    }
    room.events=room.events.filter(event=>now-event.time<=2500);
    if(changed||room.transportTick%this.snapshotEvery===0)this.snapshot(room,{reset:changed});
  }
  end(room,reason,code=4004) {
    for(const player of room.players) {
      if(!player.peer)continue;const peer=player.peer;peer.send({type:'closed',reason});
      peer.roomCode=null;peer.playerId=null;peer.close?.(code,reason.slice(0,100));player.peer=null;
    }
    this.rooms.delete(room.code);
  }
  shutdown() {this.shuttingDown=true;for(const room of [...this.rooms.values()])this.end(room,'The battle service restarted. Create a fresh room.',1012);}
}
