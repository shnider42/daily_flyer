"""Build static Pocket Broadcast replays from the nflverse play-by-play releases.

Usage: python3 import_classics.py /path/to/cache
Downloads missing YEAR.csv.gz once. Only the curated games and original
play summaries go in public/. Source and license are in each export.
"""
import csv
import gzip
import json
import re
import sys
import urllib.request
from pathlib import Path

SOURCE = 'https://github.com/nflverse/nflverse-data/releases/tag/pbp'
CREDIT = 'Play data adapted from nflverse, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).'
OUT = Path(__file__).parent / 'public' / 'classics'
GAMES = {
    'sb36': ('2001_21_STL_NE', 'Super Bowl XXXVI', 'Louisiana Superdome', 'New Orleans',
             {1160:'Ty Law in coverage', 1786:'Patten in the corner', 3018:'A flag at the goal line',
              3664:'Proehl over the middle', 3727:'Brady with 1:21 left', 3902:'Vinatieri from 48'}),
    'tuck': ('2001_19_OAK_NE', 'Tuck Rule Game', 'Foxboro Stadium', 'Foxborough',
             {3107:'Brady on the move', 3670:'The review', 3818:'Into the snow', 4267:'From the five'}),
    'sb38': ('2003_21_CAR_NE', 'Super Bowl XXXVIII', 'Reliant Stadium', 'Houston',
             {3668:'Deep to Muhammad', 3993:'Goal-line package', 4015:'The direct snap',
              4278:'Kasay’s kickoff', 4506:'Vinatieri from 41'}),
    'sb39': ('2004_21_NE_PHI', 'Super Bowl XXXIX', 'Alltel Stadium', 'Jacksonville',
             {2192:'Vrabel checks in', 2967:'Dillon at the two', 3822:'The onside kick', 4038:'Harrison in coverage'}),
    'sb49': ('2014_21_NE_SEA', 'Super Bowl XLIX', 'University of Phoenix Stadium', 'Glendale',
             {2107:'Six seconds to halftime', 3913:'Edelman on the left', 4138:'Kearse on the sideline', 4205:'Butler at the one'}),
    'sb51': ('2016_21_NE_ATL', 'Super Bowl LI', 'NRG Stadium', 'Houston',
             {1587:'Alford in coverage', 2523:'New England takes over', 3386:'Hightower off the edge',
              3901:'Edelman in traffic', 4041:'The two-point try', 4504:'White at the goal line'}),
    'sb53': ('2018_21_NE_LA', 'Super Bowl LIII', 'Mercedes-Benz Stadium', 'Atlanta',
             {2889:'Zuerlein from 53', 3556:'Gronkowski down the seam', 3581:'Michel at the two',
              3784:'Gilmore in coverage', 4264:'Zuerlein from 48'}),
}
TEAMS = {
    'NE': ('Patriots', 'New England', '#112e52', '#ef4257'),
    'STL': ('Rams', 'St. Louis', '#203757', '#dec07c'),
    'OAK': ('Raiders', 'Oakland', '#141a21', '#c3cfdb'),
    'CAR': ('Panthers', 'Carolina', '#005880', '#48c6fa'),
    'PHI': ('Eagles', 'Philadelphia', '#004952', '#bcced2'),
    'SEA': ('Seahawks', 'Seattle', '#173149', '#91d34a'),
    'ATL': ('Falcons', 'Atlanta', '#991936', '#ff596f'),
    'LAR': ('Rams', 'Los Angeles', '#2146a3', '#ffc515'),
}

# Brief written calls for reviews, unusual plays and selected highlights.
CALLS = {
    'sb36': {
        1160:'Ty Law steps in front of Bruce and takes Warner’s pass 47 yards the other way for a touchdown.',
        1239:'Warner recovers his own fumble and finds Holt for 11 yards.',
        1614:'Proehl loses the ball after the catch. Fumble recovered by Buckley at NE 45 and returned to the STL 40.',
        1786:'Patten gets both feet down in the corner for an eight-yard touchdown. The catch stands on review.',
        3018:'Tebucky Jones runs the fumble back 97 yards, but defensive holding wipes out the touchdown. First down, St. Louis.',
        3727:'No timeouts for New England. Brady checks down to Redmond for five yards.',
        3773:'Brady spikes the ball to stop the clock.',
        3838:'Troy Brown breaks free across the middle and gets out of bounds at the STL 36. A gain of 23.',
        3884:'Brady spikes it with seven seconds left. The field goal unit comes on.',
        3902:'Vinatieri puts the 48-yard kick through as time expires. New England wins its first Super Bowl.',
    },
    'tuck': {
        2383:'Upshaw strips the ball on a seven-yard sack. Brady recovers his own fumble.',
        3670:'Woodson knocks the ball loose. Review overturns the fumble under the tuck rule. Incomplete pass, New England keeps the ball.',
        3818:'Vinatieri drives the 45-yard kick through the snow to tie it.',
        4267:'Vinatieri hits from 23 yards in overtime. The Patriots advance.',
    },
    'sb38': {
        3668:'Delhomme finds Muhammad in stride. He goes 85 yards for a Carolina touchdown.',
        4015:'Kevin Faulk takes the direct snap up the middle for two points.',
        4278:'Kasay kicks out of bounds. New England starts at its own 40.',
    },
    'sb39': {
        101:'The review rules McNabb down before the ball comes loose. Philadelphia keeps it after a 10-yard sack.',
        717:'An illegal contact flag against New England wipes out Samuel’s interception.',
        1380:'Givens is ruled down before the fumble on review. The catch stands for 13 yards.',
        2192:'Linebacker Mike Vrabel lines up on offense and catches a two-yard touchdown pass from Brady.',
        4062:'Brady takes a knee to run out the clock.',
    },
    'sb49': {
        4138:'Kearse keeps the deflected pass off the turf and secures it on his back. Seattle gains 33 yards.',
        4205:'Malcolm Butler cuts in front of Lockette for the interception. After the flag, New England takes over at its own one.',
    },
    'sb51': {
        1587:'Robert Alford intercepts Brady and returns it 82 yards for an Atlanta touchdown.',
        2820:'Gostkowski hits the right upright. The extra point is no good.',
        3386:'Hightower strips Ryan on the sack. Fumble recovered by Branch at ATL 25.',
        3901:'Edelman traps the deflection just above the turf for 23 yards. The catch survives a challenge.',
        4041:'Brady hits Amendola for two points. The conversion stands and the offside penalty carries over to the kickoff.',
        4504:'James White powers across from two yards out. New England wins in overtime.',
    },
    'sb53': {
        893:'Brady loses the ball on the sack. Andrews recovers for New England at the NE 46.',
        3161:'Anderson loses the ball out of bounds. Los Angeles keeps possession.',
        3556:'Brady drops the pass over the coverage to Gronkowski for 29 yards, down to the two.',
    },
}


def read_rows(cache, year):
    path = cache / (year + '.csv.gz')
    if not path.exists():
        url = SOURCE.replace('/tag/', '/download/') + '/play_by_play_' + year + '.csv.gz'
        part = path.with_suffix('.part')
        urllib.request.urlretrieve(url, part)
        part.replace(path)
    # Match game IDs before decoding 370+ columns for the entire season.
    ids = {g[0] for g in GAMES.values() if g[0].startswith(year + '_')}
    rows = {k: [] for k in ids}
    with gzip.open(path, 'rt', encoding='utf-8-sig', newline='') as stream:
        for row in csv.reader(stream):
            if row[0] == 'play_id':
                fields = row
            elif row[1] in ids:
                p = dict(zip(fields, row))
                # Upheld challenges can cost timeouts on otherwise valid plays.
                if p['play_type'] and p['play_type_nfl'] != 'TIMEOUT' and p['play_deleted'] != '1':
                    rows[row[1]].append(p)
    return rows


def number(s):
    return int(s or 0)


def surname(s):
    return s.split('.', 1)[-1].strip()


def build(slug, rows):
    gid, title, venue, city, marks = GAMES[slug]
    yr = int(gid[:4])
    def team(abbr):
        # nflverse normalizes historical names to current franchises.
        return {'LA': 'STL' if yr < 2016 else 'LAR', 'LV': 'OAK'}.get(abbr, abbr)

    def club(side):
        abbr = team(rows[0][side + '_team'])
        name, place, color, alt = TEAMS[abbr]
        return dict(abbr=abbr, name=name, city=place, color=color, alt=alt,
                    score=number(rows[-1]['total_' + side + '_score']))

    def spot(s):
        return re.sub(r'^[A-Z]+', lambda m: team(m[0]), s).replace('MID 50', 'midfield')

    plays = []
    for i,r in enumerate(rows):
        pid, typ = int(r['play_id']), r['play_type']
        desc = r['desc'].split('REVERSED.')[-1]
        pos, opp = team(r['posteam']), team(r['defteam'])
        down, dist = number(r['down']), number(r['ydstogo'])
        start = 100 - number(r['yardline_100'])
        yards = number(r['yards_gained'])
        end = start + yards
        next_row = rows[i+1] if i+1 < len(rows) else None
        follows = next_row and next_row['play_type'] != 'kickoff' and next_row['qtr'] == r['qtr']
        # At quarter changes a possession can continue with the same drive.
        if next_row and next_row['fixed_drive'] == r['fixed_drive']:
            follows = True
        next_pos = team(next_row['posteam']) if follows else ''
        next_spot = spot(next_row['yrdln']) if follows else ''
        two = r['two_point_attempt'] == '1'
        td = r['touchdown'] == '1'
        turnover = r['interception'] == '1' or r['fumble_lost'] == '1'
        score = r['sp'] == '1'
        ret = number(r['return_yards'])
        pen = r['penalty_type'] or 'Penalty'
        flagged = r['penalty']=='1'
        flag = f"{pen} on {team(r['penalty_team'])}" if flagged else ''
        receiver = surname(r['receiver_player_name'])
        qb = surname(r['passer_player_name'])
        runner = surname(r['rusher_player_name'])
        kicker = surname(r['kicker_player_name'])
        side = r['pass_location'] or r['run_location'] or 'middle'
        kind = typ
        if typ == 'kickoff':
            # Source lists the receiving team as possession, the renderer wants the kicker.
            pos,opp = opp,pos
            next_pos = opp
            start = number(r['yardline_100'])
            before = 'Kickoff'
        elif two:
            before = 'Two-point try'
        elif not down:
            before = 'Extra point'
        else:
            ordinal = ['','1st','2nd','3rd','4th'][down]
            need = 'goal' if r['goal_to_go']=='1' else str(dist)
            before = f"{ordinal} & {need} at {spot(r['yrdln'])}"
        if typ == 'no_play':
            # Older feeds classify punts with enforcement on the return as no-plays.
            kind = 'punt' if ' punts ' in desc and 'No Play' not in desc else 'penalty'
        elif typ == 'field_goal':
            kind = 'fieldgoal'
        elif typ == 'extra_point':
            kind = 'extra'
        elif r['fumble_lost']=='1':
            kind = 'other'
        elif r['interception']=='1':
            kind = 'interception'
        elif r['sack']=='1':
            kind = 'sack'
        elif typ == 'qb_spike' or r['incomplete_pass']=='1' or (two and not score):
            kind = 'incomplete'
        elif typ == 'qb_kneel':
            kind = 'run'
        if kind in ('punt','kickoff','fieldgoal','extra'):
            kick = re.search(r'(?:punts|kicks)(?: onside)? (\d+) yards', desc)
            yards = int(kick[1]) if kick else number(r['kick_distance'])
            if kind in ('fieldgoal','extra'):
                side = 'left' if 'Left' in desc else 'right' if 'Right' in desc else 'middle'
                end = 100 if score else start
            else:
                end = 100-number(next_row['yardline_100']) if follows and next_pos==pos else (
                    number(next_row['yardline_100']) if follows else start+yards-ret)
        elif td:
            end = 0 if turnover else 100
        elif two:
            end = 100 if score else start
            yards = end-start
        elif (turnover or kind=='penalty') and follows:
            end = number(next_row['yardline_100'])
            if next_pos == pos:
                end = 100-end
        if kind=='interception' and flagged:
            # Stop the return at the tackle, then show the enforced spot in the panel.
            tackle = re.search(r'INTERCEPTED.*?\. .*? to (\w+) (\d+) for (-?\d+) yards', desc)
            if tackle:
                end = int(tackle[2]) if team(tackle[1])==pos else 100-int(tackle[2])
                ret = int(tackle[3])
        if kind=='kickoff' and not follows:
            next_spot = f'{opp} {100-end}'
        assert pos and opp and 0 <= start <= 100 and 0 <= end <= 100, (slug,pid,start,end)
        outcome = '' if td or not next_spot else f' {next_pos} ball at {next_spot}.'
        gain = 'no gain' if not yards else f"{'a loss of ' if yards < 0 else ''}{abs(yards)} yard{'' if abs(yards)==1 else 's'}"
        if kind == 'penalty':
            text = (flag or pen) + '. No play.'
        elif kind == 'other':
            who = surname(r['fumbled_1_player_name']) or runner or qb
            recovered = surname(r['fumble_recovery_1_player_name']) or opp
            at = re.search(r'RECOVERED by \S+ at (\w+ \d+)',desc,re.I)
            where = spot(at[1]) if at else next_spot
            text = f'{who} loses the ball. Fumble recovered by {recovered} at {where}.'
        elif two:
            action = f'{runner} runs' if runner else f'{qb} throws to {receiver}'
            text = action + (' for two points.' if score else '. The two-point try fails.')
        elif kind == 'interception':
            defender = surname(r['interception_player_name']) or opp
            text = f'{defender} intercepts {qb}.' + (f' The return covers {ret} yards.' if ret>0 else '') + outcome
        elif kind in ('punt','kickoff'):
            if kind=='punt':
                player = surname(r['punter_player_name']) or re.search(r'([\w-]+) punts ',desc)[1]
                text = f'{player} punts {yards} yards.'
            else:
                text = kicker + (' tries an onside kick.' if 'onside' in desc else f' kicks off {yards} yards.')
            for phrase,call in [('touchback','Touchback.'),('fair catch','Fair catch.'),('out of bounds','Out of bounds.'),('downed','Downed by the coverage team.')]:
                if phrase in desc.lower():
                    text += ' '+call
                    break
            else:
                returner = surname(r['punt_returner_player_name'] or r['kickoff_returner_player_name'])
                if returner and ret>0:
                    text += f' {returner} returns it {ret} yard' + ('.' if ret==1 else 's.')
            text += outcome
        elif kind in ('fieldgoal','extra'):
            result = 'good' if score else 'blocked' if 'BLOCKED' in desc else 'wide '+side if 'Wide' in desc else 'no good'
            attempt = 'extra point' if kind=='extra' else f'{yards}-yard field goal'
            text = f'{kicker}’s {attempt} is {result}.'
        elif typ=='qb_kneel':
            text = f'{runner} takes a knee.'
        elif typ=='qb_spike':
            text = f'{qb} spikes the ball to stop the clock.'
        elif kind=='incomplete':
            text = f'{qb} throws incomplete' + (f' to {receiver}.' if receiver else '.')
        elif kind=='sack':
            defender = surname(r['sack_player_name'])
            text = (f'{defender} sacks {qb}' if defender else f'{qb} is sacked') + f' for {gain}.'
        elif kind=='run':
            verb = 'scrambles' if r['qb_scramble']=='1' else 'runs'
            text = f"{runner} {verb} {'up the middle' if side=='middle' else side} for {gain}."
        elif kind=='pass':
            text = f'{qb} finds {receiver} for {gain}.'
        else:
            raise ValueError((gid,pid,kind))
        if td:
            text += f' Touchdown, {opp if turnover else pos}.'
        if flagged and kind!='penalty':
            text += ' '+flag+'.'
        if r['fourth_down_failed']=='1':
            text += ' Turnover on downs.'
        text = CALLS.get(slug,{}).get(pid,text)
        p = dict(id=str(pid), drive=r['fixed_drive'], period=int(r['qtr']), clock=r['time'].removeprefix('0'),
                 team=pos, kind=kind, start=start, end=end, down=down, distance=dist, yards=yards,
                 side=side, before=before, text=text, homeScore=int(r['total_home_score']), awayScore=int(r['total_away_score']))
        if next_pos:
            p['nextTeam'] = next_pos
        if r['yards_after_catch'] and kind=='pass':
            p['yac'] = int(r['yards_after_catch'])
        elif kind=='pass' and (match:=re.search(r'Pass -?\d+, Run (-?\d+)',desc)):
            p['yac'] = int(match[1])
        if kind in ('interception','kickoff','punt'):
            p['returnYards'] = ret
        if flagged:
            p['penalty'] = pen
        if kind in ('fieldgoal','extra') or two:
            p['good'] = score
        for k,val in [('scoring',score),('td',td),('turnover',turnover),('twoPoint',two),('onDowns',r['fourth_down_failed']=='1')]:
            if val:
                p[k] = True
        plays.append(p)
    for a,b in zip(plays,plays[1:]):
        if a.get('nextTeam')==b['team'] and b['kind']!='kickoff':
            a['after'] = b['before']
    assert set(marks) <= {int(p['id']) for p in plays}
    return dict(id=slug,classic=True,title=title,venue=venue,city=city,season=yr,
                date=rows[0]['game_date'],source=SOURCE,credit=CREDIT,sourceGame=gid,
                away=club('away'),home=club('home'),state='post',status='Final',period=plays[-1]['period'],clock='0:00',
                moments=[dict(id=str(k),label=v) for k,v in marks.items()],plays=plays)


def main():
    cache = Path(sys.argv[1])
    cache.mkdir(parents=True,exist_ok=True)
    OUT.mkdir(exist_ok=True)
    rows, catalog = {}, []
    for slug,(gid,*_) in GAMES.items():
        if gid not in rows:
            rows.update(read_rows(cache, gid[:4]))
        game = build(slug,rows[gid])
        catalog.append({k:game[k] for k in ['id','title','date','city','venue','season']} |
                       {'opponent':next({k:t[k] for k in ['city','abbr','name','color','alt']} for t in [game['away'],game['home']] if t['abbr']!='NE'),
                        'count':len(game['plays'])})
        data = json.dumps(game,ensure_ascii=False,separators=(',',':')).replace('},{"id":','},\n{"id":')
        (OUT / f'{slug}.json').write_text(data+'\n',encoding='utf-8')
        print(slug,len(game['plays']),len(data))
    (OUT / 'catalog.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


if __name__ == '__main__':
    main()
