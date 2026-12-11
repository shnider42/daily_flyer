import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { VOICE_LINES } from '../public/squad-voice-lines.mjs';

test('the licensed CHALK speech bank is copied intact and its complete phrases fit without overlap', async () => {
  const bytes = await readFile(new URL('../public/audio/squad-voice-bank.wav', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'd342c57adac9715f8e1ed842d4e4cf11e02eaf6715c09a92771179e41206042f');
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF'); assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
  assert.equal(bytes.readUInt16LE(20), 1); assert.equal(bytes.readUInt16LE(22), 1); assert.equal(bytes.readUInt32LE(24), 22050);
  assert.equal(bytes.readUInt16LE(34), 16);
  const duration = bytes.readUInt32LE(40) / 2 / 22050;
  let previousEnd = 0;
  for (const line of VOICE_LINES) {
    assert.ok(line.duration > .2 && line.duration < 2, line.id);
    assert.ok(line.offset >= previousEnd - .001, `${line.id} does not overlap the preceding complete phrase`);
    assert.ok(line.offset + line.duration <= duration);
    const start = 44 + Math.round(line.offset * 22050) * 2, end = 44 + Math.round((line.offset + line.duration) * 22050) * 2;
    let peak = 0;
    for (let offset = start; offset < end; offset += 2) peak = Math.max(peak, Math.abs(bytes.readInt16LE(offset)) / 32768);
    assert.ok(peak > .1 && peak <= .681, `${line.id} has usable signal and retained headroom`);
    previousEnd = line.offset + line.duration + .099;
  }
  const credits = await readFile(new URL('../public/audio/SOURCES.md', import.meta.url), 'utf8');
  assert.match(credits, /Jeffrey M\. Smith/); assert.match(credits, /CC0 1\.0 Universal/);
  assert.match(credits, /English is a translated presentation/); assert.match(credits, /not field recordings/);
});
