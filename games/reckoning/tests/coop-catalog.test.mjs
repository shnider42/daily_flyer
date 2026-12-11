import test from 'node:test';
import assert from 'node:assert/strict';
import {CHAPTERS} from '../public/campaign.mjs';
import {OPERATIONS} from '../public/operation-catalog.mjs';
import {FIELD_TESTS} from '../public/field-tests.mjs';
import {COOP_BATTLES,COOP_DIFFICULTIES,DEFAULT_COOP_BATTLE,getCoopBattle} from '../public/coop-battles.mjs';

test('co-op allowlist includes every base battle, optional operation and isolated test',()=>{
  const campaigns=CHAPTERS.filter(chapter=>chapter.mission);
  assert.equal(COOP_BATTLES.length,campaigns.length+OPERATIONS.length+FIELD_TESTS.length);
  assert.equal(new Set(COOP_BATTLES.map(item=>item.id)).size,COOP_BATTLES.length);
  assert.equal(DEFAULT_COOP_BATTLE,campaigns[0].mission.id);
  for(const entry of COOP_BATTLES) {
    const spec=getCoopBattle(entry.id);
    assert.ok(spec.mission?.id);assert.ok(Number.isFinite(spec.year));
    assert.ok(spec.date&&spec.location&&spec.objective&&spec.group);
  }
  assert.deepEqual(COOP_DIFFICULTIES,['story','standard','veteran']);
});

test('co-op specifications are independent clones and reject unknown mission payloads',()=>{
  for(const id of [null,undefined,{},'../campaign.mjs','__proto__','not-a-battle'])assert.equal(getCoopBattle(id),null);
  const first=getCoopBattle('wire-1918');first.mission.enemyCount=9000;
  assert.notEqual(getCoopBattle('wire-1918').mission.enemyCount,9000);
  const range=getCoopBattle('field:squad-spacing');
  assert.equal(range.options.noObjectiveCompletion,true);
  assert.equal(range.mission.fieldTestId,'squad-spacing');
  assert.equal(getCoopBattle('berlin-1945').viewpoint.name,'Paul Voss');
});
