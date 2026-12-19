import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { refreshSeed } from '../scripts/refresh-seed.mjs';

const now = Date.parse('2026-12-10T20:00:00Z');
const teams = 'ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LAC LAR LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WSH'.split(' ');
function fixtureFetcher({ fail, partialSchedule = false } = {}) {
  return async url => {
    if (fail && url.includes(fail)) throw Error('Provider unavailable');
    if (url.includes('/state/')) return { season: '2026', week: 14, season_type: 'regular' };
    if (url.includes('/trending/')) return [{ player_id: '1', count: 100 }];
    if (url.endsWith('/players/nfl')) return Object.fromEntries(Array.from({ length: 100 }, (_, i) => [String(i), { player_id: String(i), full_name: `Player ${i}`, position: 'QB', active: true, team: 'BUF' }]));
    if (url.includes('/news?')) return { articles: [{ id: '1', headline: 'Player 1 returns to practice', published: '2026-12-10T19:00:00Z', links: { web: { href: 'https://www.espn.com/nfl/story/_/id/1' } } }] };
    if (url.includes('/scoreboard?')) return {
      season: { year: 2026, type: 2 }, week: { number: 14, teamsOnBye: teams.slice(30).map(abbreviation => ({ abbreviation })) },
      events: Array.from({ length: partialSchedule ? 14 : 15 }, (_, i) => ({
        id: String(i), date: '2026-12-13T18:00:00Z', competitions: [{ competitors: [
          { homeAway: 'home', team: { abbreviation: teams[i * 2] } },
          { homeAway: 'away', team: { abbreviation: teams[i * 2 + 1] } },
        ] }], status: { type: { completed: false } },
      })),
    };
    throw Error(`Unexpected fixture request: ${url}`);
  };
}

async function withSeed(run) {
  const directory = await mkdtemp(join(tmpdir(), 'rr-seed-test-'));
  const outputPath = join(directory, 'seed.json'), original = '{"existing":"fallback"}\n';
  await writeFile(outputPath, original);
  try { await run({ directory, outputPath, original }); }
  finally { await rm(directory, { recursive: true, force: true }); }
}

test('seed refresh preserves the fallback byte-for-byte after any source failure', async () => {
  await withSeed(async ({ directory, outputPath, original }) => {
    await assert.rejects(refreshSeed({ outputPath, clock: () => now, fetcher: fixtureFetcher({ fail: '/news?' }) }), /source refresh failed/);
    assert.equal(await readFile(outputPath, 'utf8'), original);
    assert.deepEqual(await readdir(directory), ['seed.json']);
  });
});

test('seed refresh rejects an incomplete current-week schedule before writing', async () => {
  await withSeed(async ({ outputPath, original }) => {
    await assert.rejects(refreshSeed({ outputPath, clock: () => now, fetcher: fixtureFetcher({ partialSchedule: true }) }), /schedule.*incomplete/);
    assert.equal(await readFile(outputPath, 'utf8'), original);
  });
});

test('seed refresh atomically replaces the fallback after all sources succeed', async () => {
  await withSeed(async ({ directory, outputPath }) => {
    const summary = await refreshSeed({ outputPath, clock: () => now, fetcher: fixtureFetcher() });
    const saved = JSON.parse(await readFile(outputPath, 'utf8'));
    assert.equal(saved.schema, 1);
    assert.equal(summary.week, 14);
    assert.equal(summary.players, 100);
    assert.equal(summary.games, 15);
    assert.equal(saved.sources.schedule.data.complete, true);
    assert.ok(Object.values(saved.sources).every(source => !source.error && source.checkedAt === new Date(now).toISOString()));
    assert.deepEqual(await readdir(directory), ['seed.json']);
  });
});

function withTeamFeeds(ids, articlesForTeam) {
  const base = fixtureFetcher();
  return async url => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith('/teams')) {
      const teams = ids.map(id => ({ team: { id } }));
      return { sports: [{ leagues: [{ abbreviation: 'NFL', teams }] }] };
    }
    if (searchParams.has('team')) return { articles: articlesForTeam(searchParams.get('team')) };
    return base(url);
  };
}

test('team backfill merges duplicate reports, keeps newer revisions and respects seven-day retention', async () => {
  await withSeed(async ({ outputPath }) => {
    const article = (id, published, headline) => ({
      id, published, headline, links: { web: { href: `https://www.espn.com/nfl/story/_/id/${id}` } },
    });
    const seen = new Set();
    const fetcher = withTeamFeeds(teams.map((_, i) => i + 1), id => {
      seen.add(id);
      return [
        article('1', '2026-12-10T18:00:00Z', 'Earlier version'),
        article('2', '2026-12-06T15:00:00Z', 'Player 2 misses practice'),
        article('3', '2026-12-01T15:00:00Z', 'Expired report'),
      ];
    });
    const summary = await refreshSeed({ outputPath, teamNews: true, clock: () => now, fetcher });
    const news = JSON.parse(await readFile(outputPath, 'utf8')).sources.news.data;
    assert.equal(seen.size, 32);
    assert.equal(summary.reports, 2);
    assert.deepEqual(news.map(n => n.id), ['1', '2']);
    assert.equal(news[0].title, 'Player 1 returns to practice');
    assert.deepEqual(news[1].players, ['2']);
  });
});

test('incomplete team directories and failed team feeds preserve the existing fallback', async () => {
  await withSeed(async ({ outputPath, original }) => {
    const options = { outputPath, clock: () => now, teamNews: true };
    await assert.rejects(refreshSeed({ ...options, fetcher: withTeamFeeds(Array(32).fill('1')) }), /team directory/);
    const fetcher = withTeamFeeds(teams.map((_, i) => i + 1), () => []);
    await assert.rejects(refreshSeed({ ...options, fetcher }), /team news/);
    assert.equal(await readFile(outputPath, 'utf8'), original);
  });
});
