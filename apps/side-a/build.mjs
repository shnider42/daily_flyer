import { readFile, access } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = dirname(fileURLToPath(import.meta.url));
const required = ['public/index.html', 'public/style.css', 'public/app.mjs', 'public/player.mjs', 'public/storage.mjs', 'public/trivia.mjs', 'public/catalog.json', 'server.mjs', 'invite.html', 'invite.mjs'];
for (const file of required) {
  await access(resolve(root, file));
  if (file.endsWith('.mjs')) {
    const result = spawnSync(process.execPath, ['--check', resolve(root, file)], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${file}: ${result.stderr}`);
  }
}
const tracks = JSON.parse(await readFile(resolve(root, 'public/catalog.json'), 'utf8'));
assert.ok(Array.isArray(tracks) && tracks.length >= 20, 'Include at least twenty complete records.');
assert.equal(new Set(tracks.map(track => track.id)).size, tracks.length, 'Record IDs must be unique.');
for (const track of tracks) {
  assert.match(track.id, /^[A-Za-z0-9_-]{1,120}$/);
  for (const key of ['title', 'artist', 'question', 'explanation', 'memoryPrompt', 'genre']) assert.ok(typeof track[key] === 'string' && track[key].trim(), `${track.id}: ${key} is required.`);
  assert.ok(Number.isInteger(track.year) && track.year >= 1964 && track.year <= 1984, `${track.id}: release year must be 1964–1984.`);
  assert.ok(Array.isArray(track.options) && track.options.length === 4 && new Set(track.options).size === 4, `${track.id}: four distinct answers required.`);
  assert.ok(track.options.every(option => typeof option === 'string' && option.trim()));
  assert.ok(Number.isInteger(track.answerIndex) && track.answerIndex >= 0 && track.answerIndex < 4, `${track.id}: invalid answer index.`);
  assert.ok(Array.isArray(track.sources) && track.sources.length > 0, `${track.id}: provide factual sources.`);
  for (const source of track.sources) assert.equal(new URL(source.url).protocol, 'https:', `${track.id}: source must use HTTPS.`);
  assert.equal(new URL(track.listenUrl).protocol, 'https:', `${track.id}: listening link required.`);
  if (track.youtubeId) assert.match(track.youtubeId, /^[A-Za-z0-9_-]{11}$/, `${track.id}: malformed video ID.`);
}
console.log(`Side A ready: ${tracks.length} records, ${new Set(tracks.map(t => t.artist)).size} artists, ${tracks.filter(t => t.youtubeId).length} embedded recordings. Server-side invitation required for production.`);
