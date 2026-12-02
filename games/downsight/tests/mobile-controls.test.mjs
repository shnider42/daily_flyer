// The deployed game's build runs the shared interaction contract as well as
// checking the exact files it will publish. No DOM source-string assertions.
import '../../../shared/mobile-controls/input.test.mjs';
import '../../../shared/mobile-controls/layout.test.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('DownSight publishes the verified shared control source without drift', async () => {
  for (const name of ['input.mjs', 'layout.mjs', 'controls.css']) {
    const [source, published] = await Promise.all([
      readFile(new URL(`../../../shared/mobile-controls/${name}`, import.meta.url), 'utf8'),
      readFile(new URL(`../public/dfe-controls/${name}`, import.meta.url), 'utf8'),
    ]);
    assert.equal(published, source, `${name}: run node scripts/sync-mobile-controls.mjs games/downsight`);
  }
});
