"""Build Pocket Hockey's offline catalogue and full roster module from NHL data."""
import argparse
import json
import subprocess
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / 'daily_flyer/themes/pocket_sports_assets/data'
API = 'https://api-web.nhle.com/v1'
REPORT = 'https://api.nhle.com/stats/rest/en/skater/realtime'
SLOTS = ['C', 'L', 'R'] * 4 + ['D'] * 6 + ['G'] * 2
STARTERS = [(0, 'C'), (1, 'LW'), (2, 'RW'), (12, 'D'), (13, 'D'), (18, 'G')]
TWO_WORD = {'CBJ', 'TOR', 'DET', 'VGK'}


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(',', ':'))


def fetch(url, key, cache):
    # The cache is scoped to one season and retrieval day.
    if cache and (cache / key).exists():
        return read(cache / key)
    response = subprocess.check_output([
        'curl', '-fsSL', '--retry', '2', '--max-time', '25', url
    ])
    data = json.loads(response)
    if not data or 'message' in data:
        raise ValueError(f'Missing NHL results in {key}')
    if cache:
        (cache / key).write_bytes(response)
    time.sleep(.35)
    return data


def realtime(season, cache):
    sort = quote(compact([dict(property='hits', direction='DESC'),
                          dict(property='playerId', direction='ASC')]))
    results = {}
    while True:
        start = len(results)
        url = (f'{REPORT}?isAggregate=false&isGame=false&sort={sort}&start={start}'
               '&limit=100&factCayenneExp=gamesPlayed%3E=1&cayenneExp=gameTypeId=2'
               f'%20and%20seasonId%3C={season}%20and%20seasonId%3E={season}')
        page = fetch(url, f'realtime{start}.json', cache)
        for row in page['data']:
            if row['playerId'] in results or int(row['seasonId']) != season:
                raise ValueError('Repeating or stale NHL report page. Retry after games end.')
            results[row['playerId']] = row
        if len(results) == page['total']:
            return results
        if not page['data'] or len(results) > page['total']:
            raise ValueError('Incomplete NHL report')


def totals(rows, goalie):
    # A trade creates one stat row per club. Recombine counting stats and
    # weight ice time and save percentage by the correct denominators.
    gp = sum(r['gamesPlayed'] for r in rows)
    attempts = sum(r.get('shotsAgainst', 0) for r in rows)
    ice = sum(r['timeOnIce'] if goalie else r['avgTimeOnIcePerGame'] * r['gamesPlayed']
              for r in rows)
    return dict(gp=gp, g=sum(r['goals'] for r in rows), a=sum(r['assists'] for r in rows),
                sv=round(sum(r['saves'] for r in rows) / attempts, 6) if attempts else None,
                shots=None if goalie else sum(r['shots'] for r in rows),
                toi=round(ice / gp) if gp else 0, sa=attempts if goalie else None,
                wins=sum(r['wins'] for r in rows) if goalie else None,
                gaa=round(3600 * sum(r['goalsAgainst'] for r in rows) / ice, 2)
                if goalie and ice else None)


def rating(x):
    return min(99, max(50, round(x)))


def skills(p, report, edge):
    """Gameplay estimates. Regress small samples toward neutral levels."""
    gp = p['gp']
    if p['pos'] == 'G':
        save = p['sv'] if p['sv'] is not None else .9
        goalie = rating(80 + (save - .9) * 375 * gp / (gp + 10) + min(4, gp / 8))
        return dict(speed=rating(78 + (goalie - 80) * .6), shot=52, defense=goalie,
                    physical=rating(80 + (p['weight'] - 200) * .28), overall=goalie,
                    **{'pass': rating(73 + (goalie - 80) * .3)})
    defenseman = p['pos'] == 'D'
    minutes = (p['toi'] / 60 * gp + 16 * 8) / (gp + 8)

    def rate(total, baseline):
        return (total + 10 * baseline) / (gp + 10)

    def percentile(metric):
        value = (metric or {}).get('percentile')
        return value if value is not None else .5

    skate = edge.get('skatingSpeed') or {}
    top = percentile(skate.get('speedMax'))
    burst = percentile(skate.get('burstsOver20'))
    power = percentile(edge.get('topShotSpeed'))
    speed = rating(80 + (18 * (top - .5) + 13 * (burst - .5)) * gp / (gp + 4))
    shot = rating(57 + 46 * rate(p['g'], .16) + 5 * rate(p['shots'], 1.5) + 10 * power)
    passing = rating(61 + 37 * rate(p['a'], .25) + .7 * (minutes - 11))
    defense = rating(57 + 1.05 * (minutes - 10) + 9 * rate(report.get('blockedShots', 0), .8)
                     + 16 * rate(report.get('takeaways', 0), .2) + 4 * defenseman)
    physical = rating(72 + .32 * (p['weight'] - 195) + 5 * rate(report.get('hits', 0), 1))
    if defenseman:
        overall = .16 * speed + .13 * shot + .2 * passing + .37 * defense + .14 * physical
    else:
        overall = .22 * speed + .31 * shot + .27 * passing + .1 * defense + .1 * physical
    return dict(speed=speed, shot=shot, defense=defense, physical=physical,
                overall=rating(overall + .5 * (minutes - 14)), **{'pass': passing})


def order(players, projection):
    by_id = {p['id']: p for p in players}
    projected = [pid for pid in projection if pid is not None]
    if (len(by_id) != len(players) or len(projection) != len(SLOTS)
            or len(set(projected)) != len(projected)):
        raise ValueError('Invalid roster or line card')
    groups = {'D': 'D', 'G': 'G', 'L': 'CLR', 'C': 'CLR', 'R': 'CLR'}
    # Reserve matching projected slots before filling gaps from the bench.
    lineup = []
    for role, pid in zip(SLOTS, projection):
        p = by_id.get(pid)
        lineup.append(by_id.pop(pid) if p and p['pos'] in groups[role] else None)
    for i, role in enumerate(SLOTS):
        if lineup[i]:
            continue
        eligible = [p for p in by_id.values() if p['pos'] in groups[role]]
        if not eligible:
            raise ValueError(f'Incomplete NHL roster for slot {i}')
        player = max(eligible, key=lambda p: (p['overall'] + 3 * (p['pos'] == role)
                                              + min(p['gp'], 20) * .25, p['toi']))
        lineup[i] = by_id.pop(player['id'])
    return lineup + list(by_id.values())


def module(clubs, season):
    # Store each athlete once as a compact row. Expand at module initialization.
    fields = list(next(iter(clubs.values()))['players'][0])
    js = ['// Generated by scripts/refresh_hockey_rosters.py. See docs/hockey-rosters.md.',
          f'const fields = {compact(fields)};',
          'function player(values) {',
          f'  const result = {{ season: {season} }};',
          '  fields.forEach((key, i) => { result[key] = values[i]; });',
          '  return result;', '}', 'export const HockeyClubs = {']
    for code, club in clubs.items():
        head = {k: v for k, v in club.items() if k != 'players'}
        js.append(f'  {code}: {compact(head)[:-1]},"players":[')
        js += ['    ' + compact([p[key] for key in fields]) + ',' for p in club['players']]
        js.append('  ].map(player)},')
    return '\n'.join(js + ['};', ''])


def build(season, today, cache, output):
    catalog = read(DATA / 'teams-hockey.json')
    cards = read(HERE / 'hockey_lines.json')
    teams = catalog['teams']
    if len(teams) != 32 or len(set(t['short'] for t in teams)) != 32:
        raise ValueError('Expected 32 distinct clubs')
    rosters, stats, games = {}, defaultdict(list), {}
    seen = set()

    def club_data(t):
        k = t['short']
        roster = fetch(f'{API}/roster/{k}/{season}', f'roster_{k}_{season}.json', cache)
        stat = fetch(f'{API}/club-stats/{k}/{season}/2', f'club-stats_{k}_{season}_2.json', cache)
        if (int(stat['season']) != season or stat['gameType'] != 2
                or not stat['skaters'] or not stat['goalies']):
            raise ValueError(f'Bad regular season stats for {k}')
        return k, roster['forwards'] + roster['defensemen'] + roster['goalies'], stat

    with ThreadPoolExecutor(4) as pool:
        for k, roster, stat in pool.map(club_data, teams):
            rosters[k] = roster
            games[k] = sum(p['gamesStarted'] for p in stat['goalies'])
            if not 1 <= games[k] <= 84 or len({p['sweaterNumber'] for p in roster}) != len(roster):
                raise ValueError(f'Invalid game count or duplicate sweater number for {k}')
            for row in stat['skaters'] + stat['goalies']:
                stats[row['playerId']].append(row)
            for p in roster:
                if (p['id'] in seen or p['shootsCatches'] not in ('L', 'R') or not p['sweaterNumber']
                        or p['positionCode'] not in SLOTS):
                    raise ValueError(f'Invalid or duplicate athlete on {k}')
                seen.add(p['id'])
        report = realtime(season, cache)

        def tracking(pid):
            item = fetch(f'{API}/edge/skater-detail/{pid}/{season}/2', f'edge_{pid}.json', cache)
            if item['player']['id'] != pid or item['player']['gamesPlayed'] != report[pid]['gamesPlayed']:
                raise ValueError(f'EDGE player mismatch for {pid}')
            return pid, item

        tracks = dict(pool.map(tracking, sorted(seen & report.keys())))
    clubs = {}
    for t in teams:
        k = t['short']
        players = []
        for raw in rosters[k]:
            pid = raw['id']
            p = dict(id=pid, first=raw['firstName']['default'], last=raw['lastName']['default'],
                     number=raw['sweaterNumber'], pos=raw['positionCode'], hand=raw['shootsCatches'],
                     weight=raw['weightInPounds'], **totals(stats[pid], raw['positionCode'] == 'G'))
            rt, edge = report.get(pid, {}), tracks.get(pid, {})
            if p['pos'] != 'G' and p['gp'] != rt.get('gamesPlayed', 0):
                raise ValueError(f'Inconsistent NHL reports for {pid}. Retry after games end.')
            speed = (edge.get('skatingSpeed') or {}).get('speedMax') or {}
            p.update(hits=rt.get('hits'), blocks=rt.get('blockedShots'), takeaways=rt.get('takeaways'),
                     mph=speed.get('imperial'), shotMph=(edge.get('topShotSpeed') or {}).get('imperial'))
            p.update(skills(p, rt, edge))
            players.append(p)
        card = cards.get(k)
        if card:
            published = date.fromisoformat(card['date'])
            base_year = season // 10000
            if (not 0 <= (today - published).days <= 14
                    or not date(base_year, 7, 1) <= published < date(base_year + 1, 7, 1)):
                card = None
        lineup = order(players, card['players'] if card else [None] * 20)
        market = t['name'].rsplit(' ', 2 if k in TWO_WORD else 1)[0]
        nickname = t['name'][len(market)+1:]
        clubs[k] = dict(abbr=k, name=nickname, city=market, primary=t['colors'][0],
                        secondary=t['colors'][1], trim='#FFFFFF', asOf=today.isoformat(),
                        games=games[k], projected=card['date'] if card else None, players=lineup)
        t['players'] = []
        for i, role in STARTERS:
            r = lineup[i]
            ratings = dict(passing=r['pass'], shooting=r['shot'], crossing=r['pass'],
                           lofting=int(.72 * r['pass'] + .28 * r['shot'] + .5))
            t['players'].append(dict(name=f"{r['first']} {r['last']}", number=r['number'],
                                     position=role, ratings=ratings))
        t['sourceUrls'] = [f'{API}/roster/{k}/{season}', f'{API}/club-stats/{k}/{season}/2']
        if card:
            t['sourceUrls'].append(card['source'])
    catalog.update(season=f'{season // 10000}/{season % 100:02d} NHL',
                   asOf=today.isoformat(), researchedAt=today.isoformat(),
                   notes='Six starters per club. Full lines, pairs, goalies and reserves in clubs.js. '
                         'Assignments use recent NHL.com projections where available, with ratings-based '
                         'substitutions. Statistics cover the regular season through the snapshot date. '
                         'Ratings are Pocket Hockey estimates. Injured players may appear on rosters.')
    files = {'clubs.js': module(clubs, season),
             'teams-hockey.json': json.dumps(catalog, ensure_ascii=False, indent=2) + '\n'}
    output.mkdir(parents=True, exist_ok=True)
    for filename, content in files.items():
        tmp = (output / filename).with_suffix('.tmp')
        tmp.write_text(content, encoding='utf-8')
        tmp.replace(output / filename)
    print(f'{len(clubs)} clubs, {len(seen)} players, {len(tracks)} tracking reports, '
          f'{min(games.values())}–{max(games.values())} games per club.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--season', type=int, default=20262027)
    parser.add_argument('--cache', type=Path, help='Optional scratch directory for resumable downloads')
    parser.add_argument('--output', type=Path, default=DATA)
    args = parser.parse_args()
    today = datetime.now(timezone.utc).date()
    cache = args.cache and args.cache / f'{args.season}-{today}'
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
    build(args.season, today, cache, args.output)
