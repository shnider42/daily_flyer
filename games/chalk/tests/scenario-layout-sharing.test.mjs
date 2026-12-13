import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeScenario,decodeScenario} from '../public/scenario-builder.mjs';
import {SCENARIO_MAP_LAYOUTS,generateScenario,normalizeScenarioConfig} from '../public/scenario-generator.mjs';
import {CoopStateHydrator} from '../public/coop-client.mjs';
import {createScenarioGame,scenarioView} from '../public/scenario-combat.mjs';

test('share links preserve all six explicit layouts and independent terrain choices',()=>{
  for(const layout of SCENARIO_MAP_LAYOUTS){
    const config=normalizeScenarioConfig({mapLayout:layout.id,mapType:'rural',mapSeed:190347,seed:17,mapSize:2600});
    const restored=decodeScenario(encodeScenario(config));assert.deepEqual(restored,config);
    assert.equal(generateScenario(restored).world.layout.id,layout.id);
  }
  const legacy=btoa(JSON.stringify({version:1,config:{mapType:'industrial',mapSeed:23}}));
  assert.equal(decodeScenario(legacy).mapLayout,'auto');
  assert.equal(generateScenario(decodeScenario(legacy)).world.layout.id,'compounds');
});

test('co-op reconstructs the same curved roads and polygon banks without retaining hidden actors',()=>{
  const config=normalizeScenarioConfig({mapLayout:'braided-river',mapType:'rural',mapSeed:2718,seed:3141,playMode:'coop',fogOfWar:true});
  const authority=createScenarioGame({config}),actor=authority.squad[0],view=scenarioView(authority,actor.faction,actor.id);
  const {world,grid,gridCols,gridRows,stages,...state}=view;
  const packet={type:'snapshot',actorId:actor.id,init:{seed:config.seed,epoch:1,scenario:config,team:actor.faction},
    state,worldProps:world.props,room:{code:'ABCDEF',epoch:1,players:[{id:'peer',actorId:actor.id,role:'leader'}]}};
  const client=new CoopStateHydrator().apply(packet,'peer').game;
  assert.deepEqual(client.world.roads,authority.world.roads);
  assert.deepEqual(client.world.navigationSolids,authority.world.navigationSolids);
  assert.equal(client.world.layout.id,'braided-river');
  assert.equal('fieldSquads' in client,false);assert.equal('armorControl' in client,false);
  assert.deepEqual(client.enemies,state.enemies);
});
