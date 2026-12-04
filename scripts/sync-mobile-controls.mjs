#!/usr/bin/env node
// Static game services publish their own public directory. Keep a verified copy
// there, with this shared source as the only editing location.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {resolve, dirname, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), check = args.includes('--check');
const assetsRoot = args.includes('--assets-root');
const targets = args.filter(x => !x.startsWith('--'));
if (!targets.length) {
  console.error('Usage: node scripts/sync-mobile-controls.mjs [--check] [--assets-root] <game-or-served-assets-directory>');
  process.exit(1);
}
const names = ['input.mjs', 'layout.mjs', 'controls.css'];
let failures = 0;
for (const target of targets) {
  const game = resolve(root, target);
  if (relative(root, game).startsWith('..') || game === root) throw new Error('Target must be a game within this checkout.');
  const destination = resolve(game, assetsRoot ? 'dfe-controls' : 'public/dfe-controls');
  if (!check) await mkdir(destination, {recursive:true});
  for (const name of names) {
    const source = await readFile(resolve(root, 'shared/mobile-controls', name));
    const output = resolve(destination, name);
    if (check) {
      const current = await readFile(output).catch(() => null);
      if (!current || !current.equals(source)) { console.error(`Out of sync: ${relative(root, output)}`); failures++; }
    } else await writeFile(output, source);
  }
}
if (failures) process.exitCode = 1;
else console.log(`DFE mobile controls ${check ? 'verified' : 'synced'} for ${targets.join(', ')}`);
