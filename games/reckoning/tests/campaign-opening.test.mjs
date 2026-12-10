import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, SOURCES } from '../public/campaign.mjs';

test('the opening earns squad command while preserving saved chapter positions', () => {
  assert.equal(CHAPTERS.length, 22);
  assert.deepEqual(CHAPTERS.slice(0, 4).map(c => c.id), [
    'last-offensive', 'through-mist', 'until-eleven', 'terms',
  ]);
  assert.equal(CHAPTERS[11].id, 'across-border');
  assert.deepEqual(CHAPTERS.slice(0, 3).map(c => c.mission.operation), [
    'trench-defense', 'trench-assault', 'village-command',
  ]);
  assert.deepEqual(CHAPTERS.slice(0, 3).map(c => c.mission.squadSize), [0, 0, 2]);
  for (const chapter of CHAPTERS.slice(0, 3)) {
    assert.ok(chapter.mission.boltCycle >= 1.2, 'WWI rifles need a deliberate cycling interval');
    assert.equal(chapter.mission.npcCommander, 'Feldwebel Weber');
  }
  assert.deepEqual(CHAPTERS[2].mission.companionNames, ['Jakob Stein', 'Ernst']);
});

test('the September American encounter and November Armistice remain separate events', () => {
  const chapter = CHAPTERS[2];
  assert.equal(chapter.date, '26 September 1918');
  assert.equal(chapter.mission.ceasefireAt, undefined,
    'the old November combat timer must not silence a September battle');
  assert.match(chapter.facts.map(f => f.text).join(' '), /6 April 1917/);
  assert.match(chapter.facts.map(f => f.text).join(' '), /first personal encounter/);
  const silence = chapter.aftermath.find(scene => scene.cue === 'silence');
  assert.ok(silence, 'the end of the war needs an explicit staged pause');
  assert.equal(silence.date, '11 November 1918 · 11:00');
  assert.equal(silence.ambience, 'quiet');
});

test('early scenes have complete staging and retain valid historical evidence links', () => {
  const sourceIds = new Set(SOURCES.map(source => source.id));
  for (const chapter of CHAPTERS.slice(0, 11)) {
    assert.ok(chapter.presentation.setting && chapter.presentation.kicker, chapter.id);
    assert.ok(chapter.scenes.length >= 3 && chapter.scenes.length <= 5, chapter.id);
    for (const scene of chapter.scenes) {
      assert.ok(scene.heading && scene.stage && scene.speaker && scene.text, chapter.id);
      assert.ok(scene.text.split(/\s+/).length <= 65, `${chapter.id}: keep each beat readable`);
    }
    for (const id of [...chapter.sourceIds, ...chapter.facts.flatMap(fact => fact.sourceIds)]) {
      assert.ok(sourceIds.has(id), `${chapter.id}: missing evidence ${id}`);
    }
  }
});
