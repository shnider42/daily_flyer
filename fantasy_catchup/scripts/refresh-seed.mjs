#!/usr/bin/env node
import { writeFile, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { SourceStore, TTL, scheduleMatches, ESPN, cleanNews, mergeNews } from '../lib/providers.mjs';

const defaultOutput = fileURLToPath(new URL('../seed.json', import.meta.url));

// A busy league feed can cover little more than a day. Only the opt-in
// maintenance command reads team feeds, never a visitor's briefing request.
async function fetchTeamNews(fetcher) {
  const directory = await fetcher(`${ESPN}/teams?limit=32`);
  const league = directory?.sports?.[0]?.leagues?.[0];
  const ids = league?.teams?.map(entry => String(entry?.team?.id)) || [];
  if (league?.abbreviation !== 'NFL' || ids.length !== 32 || new Set(ids).size !== 32 || ids.some(id => !/^\d+$/.test(id))) {
    throw Error('Seed unchanged: incomplete ESPN team directory.');
  }
  const articles = [];
  for (let i = 0; i < ids.length; i += 3) {
    const feeds = await Promise.all(ids.slice(i, i + 3).map(id => fetcher(`${ESPN}/news?team=${id}&limit=50`)));
    for (const feed of feeds) {
      if (!Array.isArray(feed?.articles) || !feed.articles.length) throw Error('Seed unchanged: incomplete ESPN team news.');
      articles.push(...feed.articles);
    }
  }
  return { articles };
}

// Fetch into an empty store so cached data can never pass as a successful refresh.
// Nothing is written until every source and the matching schedule are validated.
export async function refreshSeed({ outputPath = defaultOutput, fetcher, clock = () => Date.now(), teamNews = false } = {}) {
  const store = new SourceStore({ fetcher, clock });
  store.save = async () => {};
  const backfill = teamNews ? await fetchTeamNews(store.fetcher) : null;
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

  if (backfill) {
    const now = clock();
    store.sources.news.data = mergeNews(cleanNews(backfill, data.players, now), data.news, now);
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
    players: data.players.length, reports: store.sources.news.data.length, trendingAdds: data.trends.length,
    games: data.schedule.games.length, byeTeams: data.schedule.byeTeams,
    checkedAt: Object.fromEntries(Object.entries(data.sources).map(([key, source]) => [key, source.checkedAt])),
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    const teamNews = args[0] === '--team-news';
    if (teamNews) args.shift();
    if (args.length > 1 || args[0]?.startsWith('--')) throw Error('Usage: node fantasy_catchup/scripts/refresh-seed.mjs [--team-news] [output-path]');
    console.log(JSON.stringify(await refreshSeed({ outputPath: args[0] || defaultOutput, teamNews }), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
