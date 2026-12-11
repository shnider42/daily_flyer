#!/usr/bin/env node
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {resolve, dirname, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), check = args.includes('--check');
const targets = args.filter(value => !value.startsWith('--'));
if (!targets.length) { console.error('Usage: node scripts/sync-game-ui.mjs [--check] games/hollow-reach'); process.exit(1); }
let failures = 0;
for (const target of targets) {
  const game = resolve(root, target);
  if (relative(root, game).startsWith('..') || game === root) throw new Error('Target must be a game within this checkout.');
  const destination = resolve(game, 'public/dfe-ui');
  if (!check) await mkdir(destination, {recursive:true});
  for (const name of ['preferences.mjs','game-ui.css']) {
    const source = await readFile(resolve(root, 'shared/game-ui', name));
    const output = resolve(destination, name);
    if (check) {
      const current = await readFile(output).catch(() => null);
      if (!current || !current.equals(source)) { console.error(`Out of sync: ${relative(root, output)}`); failures++; }
    } else await writeFile(output, source);
  }
}
if (failures) process.exitCode = 1;
else console.log(`DFE game interface ${check ? 'verified' : 'synced'} for ${targets.join(', ')}`);
