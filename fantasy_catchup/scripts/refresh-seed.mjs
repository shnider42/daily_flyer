#!/usr/bin/env node
import { writeFile, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { SourceStore, TTL, scheduleMatches } from '../lib/providers.mjs';

const defaultOutput = fileURLToPath(new URL('../seed.json', import.meta.url));

// Fetch into an empty store so cached data can never pass as a successful refresh.
// Nothing is written until every source and the matching schedule are validated.
export async function refreshSeed({ outputPath = defaultOutput, fetcher, clock = () => Date.now() } = {}) {
  const store = new SourceStore({ fetcher, clock });
  store.save = async () => {};
  await store.refresh();

  const failures = Object.keys(TTL).filter(key => {
    const source = store.sources[key], checked = Date.parse(source?.checkedAt);
    return !source || source.error || !Number.isFinite(checked) || checked > clock() + 300000 || clock() - checked > TTL[key] * 1000;
  });
  if (failures.length) throw Error(`Seed unchanged: source refresh failed or incomplete (${failures.join(', ')}).`);

  const data = store.publicData();
  if (!['pre', 'regular', 'post'].includes(data.state?.season_type) || !(data.state?.week > 0)) {
    throw Error('Seed unchanged: no supported active NFL week.');
  }
  if (data.players.length < 100 || data.news.length === 0 || data.trends.length === 0) {
    throw Error('Seed unchanged: player, reporting, or add-activity feed is incomplete.');
  }
  if (!scheduleMatches(data.schedule, data.state) || !data.schedule.games.length || (data.state.season_type === 'regular' && !data.schedule.complete)) {
    throw Error('Seed unchanged: the current-week schedule and confirmed byes are incomplete.');
  }

  const destination = resolve(outputPath), temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify({ schema: 1, sources: store.sources }) + '\n', { flag: 'wx' });
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
  return {
    season: data.state.season, week: data.state.week, seasonType: data.state.season_type,
    players: data.players.length, reports: data.news.length, trendingAdds: data.trends.length,
    games: data.schedule.games.length, byeTeams: data.schedule.byeTeams,
    checkedAt: Object.fromEntries(Object.entries(data.sources).map(([key, source]) => [key, source.checkedAt])),
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length > 3) throw Error('Usage: node fantasy_catchup/scripts/refresh-seed.mjs [output-path]');
    console.log(JSON.stringify(await refreshSeed({ outputPath: process.argv[2] || defaultOutput }), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
