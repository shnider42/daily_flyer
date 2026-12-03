import {
  LOCATIONS, METHODS, RODS, BAITS, SPECIES, COMPETITIONS,
  LOCATION_BY_ID, METHOD_BY_ID, ROD_BY_ID, BAIT_BY_ID, SPECIES_BY_ID, COMPETITION_BY_ID,
} from './data.mjs';
import {getTerrain, getSpawn, WORLD_WIDTH, WORLD_HEIGHT} from './world.mjs';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const finite = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const round = (v, digits = 2) => Number(v.toFixed(digits));
const normalPhases = new Set(['ready', 'landed']);
const validCatch = item => item && typeof item === 'object' && SPECIES_BY_ID[item.speciesId]
  && Number.isFinite(item.weight) && item.weight > 0 && item.weight <= 100
  && Number.isFinite(item.length) && item.length > 0 && item.length <= 400;

function cleanCatch(item) {
  return {
    id: String(item.id || ''), speciesId: item.speciesId, name: SPECIES_BY_ID[item.speciesId].name,
    weight: round(item.weight), length: Math.round(item.length), locationId: LOCATION_BY_ID[item.locationId] ? item.locationId : 'lake',
    methodId: METHOD_BY_ID[item.methodId] ? item.methodId : 'spin', rodId: ROD_BY_ID[item.rodId] ? item.rodId : 'creek-spin',
    baitId: BAIT_BY_ID[item.baitId] ? item.baitId : 'spinner', value: Math.max(0, Math.round(finite(item.value))),
    caughtAt: typeof item.caughtAt === 'string' ? item.caughtAt.slice(0, 40) : '',
  };
}

export function normalizeSave(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const journal = Array.isArray(source.journal) ? source.journal.filter(validCatch).slice(-300).map(cleanCatch) : [];
  const starterIds = RODS.filter(r => r.starter).map(r => r.id);
  const ownedRods = [...new Set([...starterIds, ...(Array.isArray(source.ownedRods) ? source.ownedRods.filter(id => ROD_BY_ID[id]) : [])])];
  const records = {};
  for (const fish of SPECIES) {
    const old = source.records?.[fish.id];
    if (old && typeof old === 'object') {
      records[fish.id] = {
        count: Math.max(0, Math.floor(finite(old.count))),
        weight: clamp(finite(old.weight), 0, 100), length: clamp(finite(old.length), 0, 400),
      };
    }
  }
  // Rebuild missing records from a recoverable journal without double-counting old saves.
  for (const entry of journal) {
    if (!source.records?.[entry.speciesId]) {
      const rec = records[entry.speciesId] ||= {count:0,weight:0,length:0};
      rec.count++;
      rec.weight = Math.max(rec.weight, entry.weight);
      rec.length = Math.max(rec.length, entry.length);
    }
  }
  const setups = {};
  for (const loc of LOCATIONS) {
    const requested = source.setups?.[loc.id];
    const rod = ROD_BY_ID[requested?.rodId];
    const rodId = rod && ownedRods.includes(rod.id) && loc.methods.includes(rod.methodId) ? rod.id : loc.starterRod;
    const bait = BAIT_BY_ID[requested?.baitId];
    setups[loc.id] = {rodId, baitId: bait?.methods.includes(ROD_BY_ID[rodId].methodId) ? bait.id : METHOD_BY_ID[ROD_BY_ID[rodId].methodId].defaultBait};
  }
  const competitionBests = {};
  for (const comp of COMPETITIONS) {
    const old = source.competitionBests?.[comp.id];
    if (old && typeof old === 'object') competitionBests[comp.id] = {
      score: clamp(finite(old.score), 0, 1e6), rank: clamp(Math.floor(finite(old.rank, 4)), 1, 4),
      wins: Math.max(0, Math.floor(finite(old.wins))), completed: Math.max(0, Math.floor(finite(old.completed))),
    };
  }
  return {
    version:1, credits:clamp(Math.floor(finite(source.credits, 150)), 0, 1e9),
    totalCaught:Math.max(journal.length, Math.floor(finite(source.totalCaught)), Object.values(records).reduce((n, r) => n+r.count, 0)),
    totalReleased:Math.max(0, Math.floor(finite(source.totalReleased))),
    totalWeight:Math.max(0, finite(source.totalWeight, journal.reduce((sum, f) => sum+f.weight, 0))),
    locationId:LOCATION_BY_ID[source.locationId] ? source.locationId : 'lake',
    journal, records, competitionBests, ownedRods, setups,
    settings:source.settings && typeof source.settings === 'object' && !Array.isArray(source.settings) ? {...source.settings} : {},
  };
}

export function scoreCatches(format, catches) {
  switch (format) {
    case 'biggest': return round(Math.max(0, ...catches.map(f => f.weight)));
    case 'best-three': return round(catches.map(f => f.weight).sort((a,b) => b-a).slice(0,3).reduce((a,b) => a+b,0));
    case 'species': return new Set(catches.map(f => f.speciesId)).size;
    case 'length': return Math.round(catches.reduce((a,f) => a+f.length,0));
    case 'total': return round(catches.reduce((a,f) => a+f.weight,0));
    default: return 0;
  }
}

export class FishingGame {
  constructor({save = null, rng = Math.random} = {}) {
    this.rng = typeof rng === 'function' ? rng : Math.random;
    this.save = normalizeSave(save);
    this._events = [];
    this._move = {x:0,y:0};
    this._primaryContext = null;
    this._techniqueCooldown = 0;
    this._landedReleased = false;
    this.state = {
      locationId:this.save.locationId, player:{x:0,y:0,angle:0,boat:false},
      phase:'ready', castPower:.55, castTarget:{x:0,y:0}, castValid:false,
      bobber:null, fish:null, tension:0, reelHeld:false, elapsed:0,
      message:'Find your water. Hold to cast, release to send it.',
      weather:null, competition:null, lastCatch:null,
      rodId:'creek-spin', baitId:'spinner', methodId:'spin', methodStatus:'Ready to cast',
      depth:0, targetDepth:3, fishDepth:3, drag:.55, driftQuality:1, attraction:0,
      fightProgress:0, fishRunning:false, lineLength:0, trollSpeed:2.4,
      techniqueFlash:0, biteRemaining:0, castFlight:0,
    };
    this._enterLocation(this.state.locationId);
    this._events.length = 0;
  }

  random() { return clamp(finite(this.rng(), .5), 0, .9999999); }
  get location() { return LOCATION_BY_ID[this.state.locationId]; }
  get rod() { return ROD_BY_ID[this.state.rodId]; }
  get bait() { return BAIT_BY_ID[this.state.baitId]; }
  get method() { return METHOD_BY_ID[this.state.methodId]; }
  get activeCompetition() { return this.state.competition?.status === 'active'; }

  _event(type, message, extra = {}) {
    if (message) this.state.message = message;
    this._events.push({type, message:message || '', ...extra});
  }
  drainEvents() { return this._events.splice(0); }
  serialize() { return JSON.parse(JSON.stringify(this.save)); }

  setMove(x, y) {
    const length = Math.hypot(finite(x), finite(y));
    this._move = length > 1 ? {x:x/length,y:y/length} : {x:finite(x),y:finite(y)};
  }

  aimAt(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const dx = x-this.state.player.x, dy = y-this.state.player.y;
    if (Math.hypot(dx,dy) > 4) this.state.player.angle = Math.atan2(dy,dx);
    this._updateCastTarget();
  }

  aimDirection(x, y) {
    if (Math.hypot(finite(x),finite(y)) > .12) {
      this.state.player.angle = Math.atan2(y,x);
      this._updateCastTarget();
    }
  }

  _updateCastTarget() {
    const s = this.state;
    if (s.phase !== 'ready' && s.phase !== 'casting') return;
    const range = this.rod.range*clamp(s.castPower,.35,1);
    s.castTarget = {
      x:clamp(s.player.x+Math.cos(s.player.angle)*range, 16,WORLD_WIDTH-16),
      y:clamp(s.player.y+Math.sin(s.player.angle)*range, 16,WORLD_HEIGHT-16),
    };
    s.castValid = getTerrain(s.locationId,s.castTarget.x,s.castTarget.y).water;
  }

  beginPrimary() {
    const s = this.state;
    if (this._primaryContext) return;
    if (s.phase === 'landed') { this.releaseCatch(); return; }
    if (s.phase === 'ready') {
      this._primaryContext = 'casting';
      s.phase = 'casting'; s.castPower = .55; this._chargeTime = 0;
      s.methodStatus = 'Hold for distance · release to cast';
      this._event('charge', 'Choose your distance. Release to cast.');
    } else if (s.phase === 'bite') {
      this._primaryContext = 'fighting';
      this._hookFish();
      s.reelHeld = true;
    } else if (s.phase === 'waiting' || s.phase === 'fighting') {
      this._primaryContext = s.phase;
      s.reelHeld = true;
    }
  }

  endPrimary(cancelled = false) {
    const previous = this._primaryContext;
    this._primaryContext = null;
    this.state.reelHeld = false;
    if (previous === 'casting' && this.state.phase === 'casting') {
      if (cancelled) {
        this.state.phase = 'ready'; this.state.castPower = .55; this._updateCastTarget();
        this.state.methodStatus = 'Ready to cast';
        this._event('cancel', 'Cast cancelled.');
      } else this._cast();
    }
  }

  _cast() {
    const s = this.state;
    this._updateCastTarget();
    if (!s.castValid) {
      s.phase='ready'; s.castPower=.55; this._updateCastTarget();
      this._event('invalid', 'That cast lands on the bank. Aim farther into the water.');
      return;
    }
    s.phase='waiting';
    s.bobber={...s.castTarget};
    s.castFlight=.42;
    s.attraction=0;
    s.driftQuality=1;
    s.depth=s.methodId==='fly' && s.baitId==='dry-fly' ? .15 : 0;
    s.fishDepth=s.methodId==='jig' ? Math.min(this.location.targetDepth,Math.max(3,getTerrain(s.locationId,s.bobber.x,s.bobber.y).depth*.75)) : this.location.targetDepth;
    s.targetDepth=s.fishDepth;
    s.lineLength=Math.hypot(s.bobber.x-s.player.x,s.bobber.y-s.player.y);
    s.reelHeld=false;
    s.fish=null; s.tension=0; s.fightProgress=0;
    s.methodStatus=this.method.instruction;
    this._waitTime=0; this._idleTime=0; this._mendTime=0;
    this._techniqueCooldown=0; this._techniqueBoost=0;
    this._biteThreshold=.82+this.random()*.24;
    this._pendingFish=null;
    this._event('cast', this.method.instruction, {x:s.bobber.x,y:s.bobber.y});
  }

  technique() {
    const s=this.state;
    if (s.phase==='ready') {
      this._event('hint', this.method.instruction);
      return false;
    }
    if (s.phase==='fighting') {
      // A lift of the rod trades a controlled burst of tension for a little progress.
      if (this._techniqueCooldown>0) return false;
      this._techniqueCooldown=2;
      if (s.tension<.68) {
        s.fish.energy=Math.max(0,s.fish.energy-4*this.rod.power);
        s.tension=clamp(s.tension+.1,0,1.15);
        s.techniqueFlash=.4;
        this._event('technique','Rod lift. Keep the line in the green.');
      } else this._event('hint','Too much tension for a lift. Let the fish run.');
      return true;
    }
    if (s.phase!=='waiting' || this._techniqueCooldown>0) return false;
    this._techniqueCooldown=s.methodId==='jig' ? .85 : 1.25;
    s.techniqueFlash=.5;
    switch (s.methodId) {
      case 'fly':
        s.driftQuality=1; this._mendTime=0; this._techniqueBoost=1.5;
        this._event('technique','Mended. The fly is drifting cleanly.'); break;
      case 'spin':
        this._techniqueBoost=1.8; s.attraction+=.07;
        this._event('technique','A quick dart of the lure.'); break;
      case 'surf':
        s.depth=Math.min(getTerrain(s.locationId,s.bobber.x,s.bobber.y).depth,s.depth+2);
        this._techniqueBoost=1.4;
        this._event('technique','Fed a little line. Let the bait settle.'); break;
      case 'float':
        this._techniqueBoost=1.5; s.attraction+=.05;
        this._event('technique','A gentle twitch brings the bait to life.'); break;
      case 'jig': {
        const match=Math.max(.1,1-Math.abs(s.depth-s.fishDepth)/12);
        s.attraction+=.09*match; this._techniqueBoost=1.8*match;
        s.depth=Math.max(0,s.depth-1.8);
        this._event('technique',match>.6 ? 'A clean lift at the mark.' : 'Let the jig sink closer to the marked depth.'); break;
      }
      case 'troll':
        s.trollSpeed=s.trollSpeed<2 ? 2.4 : s.trollSpeed<3 ? 3.4 : 1.6;
        this._techniqueBoost=1;
        this._event('technique',`Trolling pace: ${s.trollSpeed.toFixed(1)} knots.`); break;
    }
    return true;
  }

  setDrag(value) {
    this.state.drag=clamp(finite(value,.55),.2,.9);
  }

  adjustDepth(delta) {
    if (this.state.methodId!=='jig') return false;
    const s=this.state;
    const max=s.bobber ? getTerrain(s.locationId,s.bobber.x,s.bobber.y).depth : 100;
    s.targetDepth=clamp(s.targetDepth+finite(delta),3,Math.min(90,Math.max(3,max)));
    return true;
  }

  setTargetDepth(depth) {
    return this.adjustDepth(finite(depth,this.state.targetDepth)-this.state.targetDepth);
  }

  cancelCast() {
    const s=this.state;
    this._primaryContext=null; s.reelHeld=false;
    if (s.phase==='landed') return this.releaseCatch();
    if (s.phase==='ready') return false;
    const lost=s.phase==='fighting' || s.phase==='bite';
    this._clearLine();
    this._event(lost?'lost':'retrieve',lost?'The fish is free. Ready for another cast.':'Line retrieved. Choose your next cast.');
    return true;
  }

  _clearLine() {
    const s=this.state;
    s.phase='ready'; s.bobber=null; s.fish=null; s.reelHeld=false;
    s.attraction=0; s.tension=0; s.castPower=.55; s.fightProgress=0;
    s.fishRunning=false; s.biteRemaining=0; s.depth=0;
    s.methodStatus='Ready to cast'; this._primaryContext=null;
    this._updateCastTarget();
  }

  travel(locationId) {
    if (!LOCATION_BY_ID[locationId]) return false;
    if (this.activeCompetition) {
      this._event('blocked','Finish or leave the competition before traveling.'); return false;
    }
    if (!normalPhases.has(this.state.phase)) {
      this._event('blocked','Retrieve your line before traveling.'); return false;
    }
    if (this.state.phase==='landed') this.releaseCatch();
    this._enterLocation(locationId);
    this._event('travel',`Welcome to ${this.location.name}. ${this.method.instruction}`);
    return true;
  }

  _enterLocation(locationId) {
    const s=this.state,loc=LOCATION_BY_ID[locationId],spawn=getSpawn(locationId);
    this._clearLine();
    s.locationId=locationId;
    s.player={...spawn};
    s.weather={label:loc.weather,wind:loc.wind,current:loc.current};
    const setup=this.save.setups[locationId];
    s.rodId=setup.rodId; s.baitId=setup.baitId;
    s.methodId=ROD_BY_ID[s.rodId].methodId;
    s.targetDepth=loc.targetDepth;s.fishDepth=loc.targetDepth;
    s.trollSpeed=2.4;
    this._move={x:0,y:0};
    this.save.locationId=locationId;
    this._updateCastTarget();
  }

  _canChangeGear() {
    if (!normalPhases.has(this.state.phase)) {
      this._event('blocked','Retrieve your line before changing tackle.'); return false;
    }
    if (this.state.phase==='landed') this.releaseCatch();
    return true;
  }

  buyRod(id) {
    const rod=ROD_BY_ID[id];
    if (!rod) return false;
    if (this.save.ownedRods.includes(id)) return true;
    if (this.save.credits<rod.cost) {
      this._event('blocked',`You need ${rod.cost-this.save.credits} more credits for that rod.`); return false;
    }
    this.save.credits-=rod.cost; this.save.ownedRods.push(id);
    this._event('purchase',`${rod.name} is now in your tackle bag.`);
    return true;
  }

  equipRod(id) {
    const rod=ROD_BY_ID[id];
    if (!rod) return false;
    if (!this.save.ownedRods.includes(id)) {
      this._event('blocked','Buy this upgrade before equipping it.'); return false;
    }
    if (!this.location.methods.includes(rod.methodId)) {
      this._event('blocked',`That method is not suited to ${this.location.name}. Try another water.`); return false;
    }
    const required=this.activeCompetition ? COMPETITION_BY_ID[this.state.competition.id].methodId : null;
    if (required && required!==rod.methodId) {
      this._event('blocked',`This event requires ${METHOD_BY_ID[required].shortName.toLowerCase()} tackle.`); return false;
    }
    if (!this._canChangeGear()) return false;
    this.state.rodId=id; this.state.methodId=rod.methodId;
    if (!this.bait.methods.includes(rod.methodId)) this.state.baitId=METHOD_BY_ID[rod.methodId].defaultBait;
    this.save.setups[this.state.locationId]={rodId:id,baitId:this.state.baitId};
    this._updateCastTarget();
    this._event('equip',`${rod.name} equipped. ${this.method.instruction}`);
    return true;
  }

  equipBait(id) {
    const bait=BAIT_BY_ID[id];
    if (!bait) return false;
    if (!bait.methods.includes(this.state.methodId)) {
      this._event('blocked','Choose a bait that matches your fishing method.'); return false;
    }
    if (!this._canChangeGear()) return false;
    this.state.baitId=id;
    this.save.setups[this.state.locationId]={rodId:this.state.rodId,baitId:id};
    this._event('equip',`${bait.name} selected.`);
    return true;
  }

  startCompetition(id) {
    const event=COMPETITION_BY_ID[id];
    if (!event) return false;
    if (this.activeCompetition) {
      this._event('blocked','Finish or leave your current competition first.'); return false;
    }
    if (!normalPhases.has(this.state.phase)) {
      this._event('blocked','Retrieve your line before entering an event.'); return false;
    }
    if (this.state.phase==='landed') this.releaseCatch();
    this._enterLocation(event.locationId);
    if (event.methodId && this.state.methodId!==event.methodId) {
      const rod=RODS.find(r=>r.starter && r.methodId===event.methodId);
      this.state.rodId=rod.id; this.state.methodId=rod.methodId;
      this.state.baitId=METHOD_BY_ID[rod.methodId].defaultBait;
      this.save.setups[event.locationId]={rodId:rod.id,baitId:this.state.baitId};
    }
    this.state.competition={
      id,status:'active',timeRemaining:event.duration,elapsed:0,duration:event.duration,
      score:0,catches:[],rank:1,prize:0,paid:false,simulated:true,
      rivals:event.rivals.map((r,i)=>({...r,score:0,target:r.target*(.88+this.random()*.24),progressOffset:i*.12})),
    };
    this._updateCastTarget();
    this._event('competition-start',`${event.name} has started. ${event.rule}. Opponents are simulated.`);
    return true;
  }

  getCompetitionStandings() {
    const c=this.state.competition;
    if (!c) return [];
    return [{name:'You',score:c.score,player:true},...c.rivals.map(r=>({name:r.name,score:r.score,player:false}))]
      .sort((a,b)=>b.score-a.score || Number(b.player)-Number(a.player))
      .map((r,i)=>({...r,rank:i+1}));
  }

  endCompetition() {
    const c=this.state.competition;
    if (!c) return false;
    if (c.status==='active') {
      this._clearLine(); c.status='abandoned'; c.prize=0;
      this._event('competition-left','Event left. Free fishing is open; unfinished events have no prize.');
    }
    this.state.competition=null;
    return true;
  }

  _finishCompetition() {
    const c=this.state.competition;
    if (!c || c.status!=='active') return;
    const event=COMPETITION_BY_ID[c.id];
    c.timeRemaining=0; c.status='finished';
    for (const rival of c.rivals) rival.score=event.format==='species' ? Math.max(1,Math.round(rival.target)) : event.format==='length' ? Math.round(rival.target) : round(rival.target);
    const standings=this.getCompetitionStandings();
    // Ties share a placing; no invisible tie breaker penalizes the player.
    c.rank=1+c.rivals.filter(r=>r.score>c.score).length;
    c.prize=c.catches.length ? (event.prizes[c.rank-1] || 25) : 0;
    if (!c.paid) {
      this.save.credits+=c.prize; c.paid=true;
      const old=this.save.competitionBests[c.id] || {score:0,rank:4,wins:0,completed:0};
      this.save.competitionBests[c.id]={score:Math.max(old.score,c.score),rank:Math.min(old.rank,c.rank),wins:old.wins+Number(c.rank===1 && c.catches.length>0),completed:old.completed+1};
    }
    // A fish already hooked can still be landed for the journal after the horn, but does not count for the event.
    this._event('competition-end',`Time! You placed ${c.rank} of 4 with ${c.score} ${event.unit}. ${c.prize ? `Earned ${c.prize} credits.` : 'Land a fish next time to earn a prize.'}`,{competition:{...c},standings});
  }

  releaseCatch() {
    if (this.state.phase!=='landed') return false;
    if (!this._landedReleased) { this.save.totalReleased++; this._landedReleased=true; }
    this._clearLine();
    this._event('release','Released. The catch stays in your journal and event score.');
    return true;
  }

  _chooseFish() {
    const s=this.state;
    const weighted=this.location.species.map(id=>{
      const fish=SPECIES_BY_ID[id];
      let weight=fish.rarity==='Common' ? 3.2 : fish.rarity==='Uncommon' ? 1.7 : .65;
      if (this.bait.targets.includes(id)) weight*=2.6;
      const depth=s.methodId==='fly' ? Math.max(.8,s.depth) : s.depth;
      if (depth>=fish.depth[0] && depth<=fish.depth[1]) weight*=1.5;
      return {fish,weight};
    });
    const total=weighted.reduce((sum,entry)=>sum+entry.weight,0);
    let pick=this.random()*total;
    let species=weighted[weighted.length-1].fish;
    for (const entry of weighted) { pick-=entry.weight; if(pick<=0){species=entry.fish;break;} }
    const size=.12+Math.pow(this.random(),1.45)*.88;
    const weight=round(species.minWeight+(species.maxWeight-species.minWeight)*size);
    const length=Math.round(species.minLength+(species.maxLength-species.minLength)*Math.pow(size,.65));
    return {
      speciesId:species.id,id:species.id,name:species.name,color:species.color,rarity:species.rarity,
      weight,length,size,energy:100,power:species.power,x:s.bobber.x,y:s.bobber.y,
      angle:this.random()*Math.PI*2,phase:this.random()*Math.PI*2,
    };
  }

  _bite() {
    const s=this.state;
    s.phase='bite'; s.biteRemaining=2.8+(this.rod.control-1)*.8;
    this._pendingFish=this._chooseFish();
    s.reelHeld=false;
    this._primaryContext=null;
    s.methodStatus='BITE! Press to set the hook';
    this._event('bite','Bite! Press now to set the hook.',{x:s.bobber.x,y:s.bobber.y});
  }

  _hookFish() {
    const s=this.state;
    s.phase='fighting'; s.fish=this._pendingFish || this._chooseFish();
    s.tension=.3; s.fightProgress=0; s.fishRunning=false;
    this._fightTime=0; this._snapTime=0; this._slackTime=0;
    this._fishDistance=Math.max(75,Math.hypot(s.bobber.x-s.player.x,s.bobber.y-s.player.y));
    this._initialDistance=this._fishDistance;
    s.fish.distance=this._fishDistance;
    s.methodStatus='Hold to reel · release during runs';
    this._event('hook','Fish on! Hold to reel; release when tension climbs.');
  }

  _landFish() {
    const s=this.state,fish=s.fish;
    if (!fish || s.phase!=='fighting') return;
    const species=SPECIES_BY_ID[fish.speciesId];
    const value=Math.round(species.value*(.75+fish.size*.8));
    const entry={
      id:`catch-${this.save.totalCaught+1}-${Math.floor(s.elapsed*1000)}`,
      speciesId:fish.speciesId,name:fish.name,weight:fish.weight,length:fish.length,
      locationId:s.locationId,methodId:s.methodId,rodId:s.rodId,baitId:s.baitId,value,
      caughtAt:new Date().toISOString(),
    };
    const old=this.save.records[fish.speciesId] || {count:0,weight:0,length:0};
    entry.personalBest=entry.weight>old.weight;
    entry.newSpecies=old.count===0;
    this.save.records[fish.speciesId]={count:old.count+1,weight:Math.max(old.weight,entry.weight),length:Math.max(old.length,entry.length)};
    this.save.journal.push(entry);
    if(this.save.journal.length>300)this.save.journal.shift();
    this.save.credits+=value; this.save.totalCaught++; this.save.totalWeight=round(this.save.totalWeight+entry.weight);
    if(this.activeCompetition) {
      const c=s.competition,event=COMPETITION_BY_ID[c.id];
      if(event.locationId===s.locationId && (!event.methodId || event.methodId===s.methodId)) {
        c.catches.push(entry); c.score=scoreCatches(event.format,c.catches);
        c.rank=1+c.rivals.filter(r=>r.score>c.score).length;
      }
    }
    s.phase='landed'; s.lastCatch=entry; s.reelHeld=false; s.fightProgress=1;
    s.tension=0; s.fishRunning=false;
    this._primaryContext=null; this._landedReleased=false;
    s.methodStatus='Catch recorded · release to fish again';
    this._event('catch',`${fish.name}! ${fish.weight.toFixed(2)} kg · ${fish.length} cm. +${value} credits.`,{catch:entry});
  }

  _movePlayer(dt) {
    const s=this.state;
    if(s.phase==='landed') return;
    // Movement remains available while fishing; fighting movement is deliberately slower.
    let mx=this._move.x,my=this._move.y;
    let speed=s.player.boat ? 100 : 115;
    if(s.phase==='fighting')speed*=.25;
    if(s.phase==='casting')speed*=.5;
    if(s.methodId==='troll' && s.phase==='waiting' && Math.hypot(mx,my)<.1) {
      mx=Math.cos(s.player.angle);my=Math.sin(s.player.angle);speed=s.trollSpeed*7;
    } else if(s.player.boat && Math.hypot(mx,my)>.1) s.player.angle=Math.atan2(my,mx);
    const canEnter=(x,y)=>{
      if(x<20 || y<20 || x>WORLD_WIDTH-20 || y>WORLD_HEIGHT-20)return false;
      const terrain=getTerrain(s.locationId,x,y);
      return s.player.boat ? terrain.water : terrain.walkable;
    };
    const nx=s.player.x+mx*speed*dt,ny=s.player.y+my*speed*dt;
    if(canEnter(nx,s.player.y))s.player.x=nx;
    if(canEnter(s.player.x,ny))s.player.y=ny;
    if(s.bobber && !['ready','casting','landed'].includes(s.phase)) {
      const distance=Math.hypot(s.bobber.x-s.player.x,s.bobber.y-s.player.y);
      if(distance>this.rod.range*1.8) {
        this._clearLine();this._event('lost','You moved too far from the line. Cast again from here.');
      }
    }
  }

  _stepWaiting(dt) {
    const s=this.state;
    this._waitTime+=dt;
    if(s.castFlight>0){s.castFlight=Math.max(0,s.castFlight-dt);return;}
    const terrain=getTerrain(s.locationId,s.bobber.x,s.bobber.y);
    if(!terrain.water) {
      this._clearLine();this._event('retrieve','Your line reached the bank. Find a new drift.');return;
    }
    let attraction=.105;
    this._techniqueBoost=Math.max(0,this._techniqueBoost-dt*.65);
    const boosted=1+this._techniqueBoost*.45;
    switch(s.methodId) {
      case 'spin': {
        s.depth=Math.min(terrain.depth*.7,2.5);
        attraction*=s.reelHeld ? 1.7 : .65;
        if(s.reelHeld) this._retrieveBobber(dt,12);
        s.methodStatus=s.reelHeld ? 'Retrieving · twitch the lure for extra interest' : 'Hold Reel or twitch to work the lure';
        break;
      }
      case 'fly': {
        this._mendTime+=dt;
        s.driftQuality=clamp(1-this._mendTime*.035,.25,1);
        attraction*=.6+s.driftQuality*.9;
        const current=s.locationId==='river' ? 8 : 2.5;
        s.bobber.y+=current*dt;
        s.bobber.x+=Math.sin(this._waitTime*.4)*dt*1.8;
        s.depth=s.baitId==='dry-fly' ? .15 : Math.min(terrain.depth*.65,2);
        s.methodStatus=`Drift ${Math.round(s.driftQuality*100)}% · mend to reduce drag`;
        if(s.reelHeld)this._retrieveBobber(dt,15);
        break;
      }
      case 'surf': {
        s.depth=Math.min(terrain.depth,s.depth+dt*1.3);
        attraction*=s.depth>terrain.depth*.8 ? 1.3 : .25;
        s.methodStatus=s.depth<terrain.depth*.8 ? `Bait sinking · ${s.depth.toFixed(1)} m` : `Bait settled · ${s.depth.toFixed(1)} m`;
        if(s.reelHeld)this._retrieveBobber(dt,18);
        break;
      }
      case 'float': {
        s.depth=Math.min(1.5,terrain.depth*.75);
        attraction*=1.08;
        s.methodStatus=s.attraction>.55 ? 'Small taps… wait for the full bite' : 'Watch the float · twitch gently';
        if(s.reelHeld)this._retrieveBobber(dt,10);
        break;
      }
      case 'jig': {
        s.depth=Math.min(terrain.depth, s.depth+dt*4.8);
        if(s.depth>s.targetDepth+.8)s.depth=Math.max(s.targetDepth,s.depth-dt*8);
        const match=Math.max(.12,1-Math.abs(s.depth-s.fishDepth)/15);
        attraction*=.3+match*.85;
        if(s.reelHeld)s.depth=Math.max(0,s.depth-dt*5.8);
        s.methodStatus=`Jig ${s.depth.toFixed(0)} m · fish at ${s.fishDepth.toFixed(0)} m`;
        break;
      }
      case 'troll': {
        s.depth=s.baitId==='diving-plug' ? 9 : 3;
        const ideal=1-Math.abs(s.trollSpeed-2.4)*.3;
        attraction*=.85+ideal*.55;
        const trailing=120;
        const targetX=s.player.x-Math.cos(s.player.angle)*trailing;
        const targetY=s.player.y-Math.sin(s.player.angle)*trailing;
        if(getTerrain(s.locationId,targetX,targetY).water) {
          s.bobber.x+=(targetX-s.bobber.x)*Math.min(1,dt*.7);
          s.bobber.y+=(targetY-s.bobber.y)*Math.min(1,dt*.7);
        }
        s.methodStatus=`Trolling at ${s.trollSpeed.toFixed(1)} kt · change pace to search`;
        if(s.reelHeld)attraction*=.6;
        break;
      }
    }
    if(s.phase!=='waiting')return;
    // Consistent, time-based interest rather than per-frame random bite rolls.
    s.attraction=clamp(s.attraction+dt*attraction*boosted*this.bait.attraction,0,1.5);
    s.lineLength=Math.hypot(s.bobber.x-s.player.x,s.bobber.y-s.player.y);
    if(s.attraction>=this._biteThreshold && this._waitTime>2.4)this._bite();
  }

  _retrieveBobber(dt,speed) {
    const s=this.state;
    if(!s.bobber)return;
    const dx=s.player.x-s.bobber.x,dy=s.player.y-s.bobber.y,d=Math.hypot(dx,dy);
    if(d<42) {
      this._clearLine();this._event('retrieve','Lure retrieved. Cast to another patch of water.');return;
    }
    s.bobber.x+=dx/d*speed*dt;s.bobber.y+=dy/d*speed*dt;
  }

  _stepFight(dt) {
    const s=this.state,fish=s.fish;
    this._fightTime+=dt;
    const strain=clamp(fish.weight/this.rod.line,.15,1.8);
    const runWave=Math.sin(this._fightTime*1.15+fish.phase);
    s.fishRunning=runWave>.35 && fish.energy>15;
    const runStrength=s.fishRunning ? .28+.12*strain : .025;
    const dragImpact=.45+s.drag;
    let tensionRate=runStrength*dragImpact;
    if(s.reelHeld)tensionRate+=.13+.10*strain;
    else tensionRate-=.33+.1*(1-s.drag);
    if(!s.fishRunning)tensionRate-=.11*this.rod.control;
    s.tension=clamp(s.tension+tensionRate*dt,.04,1.12);
    if(s.tension>.96)this._snapTime+=dt;else this._snapTime=Math.max(0,this._snapTime-dt*2);
    if(s.tension<.1 && !s.reelHeld)this._slackTime+=dt;else this._slackTime=0;
    if(this._snapTime>.65) {
      this._clearLine();this._event('lost','The line broke. Release the reel sooner when tension turns red.');return;
    }
    if(this._slackTime>5.5) {
      this._clearLine();this._event('lost','The hook slipped on slack line. Keep some pressure on the fish.');return;
    }
    if(s.reelHeld) {
      const pressure=clamp(.65+s.drag,.7,1.5);
      const fatigue=10.8*this.rod.power*pressure/(.8+fish.power*.35+strain*.12);
      fish.energy=Math.max(0,fish.energy-fatigue*dt*(s.fishRunning?.65:1));
      const gain=18*this.rod.power*(.7+s.drag*.6)/(s.fishRunning?2.5:1);
      this._fishDistance=Math.max(24,this._fishDistance-gain*dt);
    } else {
      fish.energy=Math.max(0,fish.energy-dt*.8);
      if(s.fishRunning)this._fishDistance=Math.min(this._initialDistance*1.4,this._fishDistance+8*dt);
    }
    if(fish.energy<=8 && s.reelHeld)this._fishDistance=Math.max(24,this._fishDistance-dt*28*this.rod.power);
    const facing=Math.atan2(s.bobber.y-s.player.y,s.bobber.x-s.player.x);
    const sway=Math.sin(this._fightTime*2.5+fish.phase)*(.06+fish.energy*.001);
    const fx=s.player.x+Math.cos(facing+sway)*this._fishDistance;
    const fy=s.player.y+Math.sin(facing+sway)*this._fishDistance;
    // The visible fish stays in water even as the angler draws it to the net.
    if(getTerrain(s.locationId,fx,fy).water) {fish.x=fx;fish.y=fy;s.bobber.x=fx;s.bobber.y=fy;}
    fish.angle=facing+sway;fish.distance=this._fishDistance;
    s.lineLength=this._fishDistance;
    s.fightProgress=clamp((1-fish.energy/100)*.65+(1-this._fishDistance/this._initialDistance)*.35,0,.99);
    s.methodStatus=s.tension>.78 ? 'High tension · release the reel!' : s.fishRunning ? 'Fish running · give a little line' : 'Steady pressure · hold to reel';
    if(fish.energy<=5 && this._fishDistance<46)this._landFish();
  }

  step(rawDt) {
    const duration=clamp(finite(rawDt),0,.25);
    if(!duration)return;
    // Substepping keeps long browser frames from changing bite windows or collision behavior.
    const count=Math.ceil(duration/.05),dt=duration/count;
    for(let i=0;i<count;i++)this._step(dt);
  }

  _step(dt) {
    const s=this.state;
    s.elapsed+=dt;
    this._techniqueCooldown=Math.max(0,this._techniqueCooldown-dt);
    s.techniqueFlash=Math.max(0,s.techniqueFlash-dt);
    if(this.activeCompetition) {
      const c=s.competition,event=COMPETITION_BY_ID[c.id];
      c.elapsed+=dt;c.timeRemaining=Math.max(0,c.duration-c.elapsed);
      const progress=clamp(c.elapsed/c.duration,0,1);
      for(const rival of c.rivals) {
        // Discrete simulated catches, plainly labeled in the UI.
        const increments=event.format==='species' ? Math.max(1,Math.round(rival.target)) : 5;
        const step=Math.floor(clamp(progress-rival.progressOffset*.2,0,1)*increments)/increments;
        rival.score=event.format==='species' ? Math.round(rival.target*step) : event.format==='length' ? Math.round(rival.target*step) : round(rival.target*step);
      }
      c.rank=1+c.rivals.filter(r=>r.score>c.score).length;
      if(c.timeRemaining<=0)this._finishCompetition();
    }
    this._movePlayer(dt);
    if(s.phase==='casting') {
      this._chargeTime+=dt;
      s.castPower=.55+.45*Math.sin(Math.min(Math.PI,this._chargeTime*1.3));
      this._updateCastTarget();
    } else if(s.phase==='ready')this._updateCastTarget();
    else if(s.phase==='waiting')this._stepWaiting(dt);
    else if(s.phase==='bite') {
      s.biteRemaining-=dt;
      if(s.biteRemaining<=0) {
        s.phase='waiting';s.attraction=.16;this._waitTime=0;this._pendingFish=null;
        this._biteThreshold=.82+this.random()*.24;
        this._event('miss','Missed the bite. The bait is still out; watch for the next one.');
      }
    } else if(s.phase==='fighting')this._stepFight(dt);
  }
}
