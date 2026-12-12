import {createHash} from 'node:crypto';
import {cpSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CORE_VERSION, CORE_API_VERSION, SUPPORTED_WORKSPACE_SCHEMAS, CORE_CAPABILITIES} from './release.mjs';

const root = dirname(fileURLToPath(import.meta.url));
export const DAYBOARD_CORE_FILES = Object.freeze([
  'board-view.mjs', 'display.mjs', 'import-model.mjs', 'importers.mjs',
  'model.mjs', 'release.mjs', 'xlsx-reader.mjs',
]);

/** Deterministic metadata identifies the exact core bytes included in each build. */
export function dayboardCoreManifest() {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (pkg.version !== CORE_VERSION) throw new Error('Dayboard Core package and release versions must match.');
  const compatibility = {
    name: pkg.name,
    version: CORE_VERSION,
    apiVersion: CORE_API_VERSION,
    supportedWorkspaceSchemas: [...SUPPORTED_WORKSPACE_SCHEMAS],
    capabilities: [...CORE_CAPABILITIES],
  };
  const hash = createHash('sha256').update(JSON.stringify(compatibility));
  for (const file of DAYBOARD_CORE_FILES) hash.update('\0').update(file).update('\0').update(readFileSync(join(root, file)));
  return {...compatibility, contentHash: hash.digest('hex'), files: [...DAYBOARD_CORE_FILES]};
}

/**
 * Copy the canonical browser modules into a consumer's already-clean build output.
 * Relative imports remain within destination. No runtime fetch or cross-app session
 * is involved. The caller owns output cleanup and its application configuration.
 */
export function copyDayboardCore(destination) {
  if (!destination || resolve(destination) === root) throw new Error('Choose an output directory for Dayboard Core.');
  const manifest = dayboardCoreManifest();
  mkdirSync(destination, {recursive: true});
  for (const file of DAYBOARD_CORE_FILES) cpSync(join(root, file), join(destination, file));
  writeFileSync(join(destination, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
