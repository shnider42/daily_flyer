"""Refresh the public outlook and append one dated forecast per station per day."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import json
import logging
from pathlib import Path
from statistics import median
from zoneinfo import ZoneInfo

import adaptive
import feeds
import observations
import replay
from cities import CITIES

ROOT = Path(__file__).parent / "public" / "data"
WINDOW = 90


def read(path, default):
    if not path.exists():
        return default
    return json.loads(path.read_text())


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',',':'))+'\n')


def iso(day, offset=0):
    return (day+timedelta(days=offset)).isoformat()


def compact(rows):
    result = {}
    for k in ('hi','lo','precip','wind','pop'):
        vals = [v[k] for v in rows.values() if v.get(k) is not None]
        if vals:
            result[k] = round(median(vals), 4)
    return result


def outlook(fc, today):
    days = {}
    for n in range(7):
        target = iso(today,n)
        rows = {name:v[target] for name,v in fc.items() if target in v}
        if len(rows) >= 2:
            days[target] = {'median':compact(rows),'models':rows}
    return days


def freeze(archive, days, today, stamp):
    """Only issue in a daytime window across the contiguous US. Never reconstruct missing forecasts."""
    if not 14 <= stamp.hour < 23 or iso(today) in archive["issued"]:
        return
    targets = {}
    for n in range(1,7):
        key = iso(today,n)
        if key not in days:
            continue
        entry = days[key]
        # Store values exactly as issued. Later display and scoring do not recompute the median.
        targets[key] = {name:{k:v[k] for k in ('hi','lo','precip') if v.get(k) is not None}
                        for name,v in dict(**entry["models"],median=entry["median"]).items()}
        if entry.get("adaptive"):
            targets[key]["adaptive"] = entry["adaptive"].copy()
    if targets:
        archive["issued"][iso(today)] = {"at": stamp.isoformat(), "targets":targets}


def next_outlook(previous, days, stamp):
    """Keep one prior snapshot for the change display, outside of the score archive."""
    current = {'at':stamp.isoformat(), 'days':days}
    overlap = {date:{**entry['median'], 'count':len(entry['models'])}
               for date,entry in previous.get('days',{}).items() if date in days}
    if overlap and previous.get('at') and datetime.fromisoformat(previous['at']) < stamp:
        current['previous'] = {'at':previous['at'], 'days':overlap}
    return current


def update(city, old):
    site = city['id']
    path = ROOT / (site+'.json')
    a = read(path, {'issued':{},'observed':{},'replay':{}})
    f = feeds.forecast(city)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    today = now.astimezone(ZoneInfo(city['tz'])).date()
    days = outlook(f,today)
    previous = old.get(site, {})
    fresh = len(days) >= 2 and iso(today,1) in days
    if fresh:
        # Estimate before fetching new observations so only previously recorded
        # outcomes can influence this issuance.
        adaptive.attach(a, days, today, now, city['tz'])
        current = next_outlook(previous, days, now)
        freeze(a, days, today, now)
    else:
        current = {k:previous[k] for k in ('at','days','previous') if k in previous}
        logging.warning('%s insufficient guidance, keeping last dated outlook',site)
    yesterday = iso(today,-1)
    first = min(a['issued'],default=iso(today))
    # Retry missing reports. Do not silently overwrite published outcomes.
    start = max(iso(today,-WINDOW),min(first,iso(today,-21)))
    if yesterday not in a['observed'] or now.hour in (14,15,20,21):
        try:
            records = observations.history(city,start,yesterday)
            for day, record in records.items():
                if start <= day <= yesterday and record.get('hi') is not None and record.get('lo') is not None:
                    a["observed"].setdefault(day,{**record,"recordedAt":datetime.now(timezone.utc).isoformat()})
        except Exception as exc:
            logging.warning("%s station history unavailable: %s",site,exc)
    if yesterday not in a['replay']:
        try:
            start = iso(today,-14)
            for day, values in replay.previous(city,start,yesterday).items():
                if start <= day <= yesterday:
                    a['replay'].setdefault(day,dict(**values, median=compact(values)))
        except Exception as exc:
            logging.warning("%s replay unavailable: %s",site,exc)
    for key, size in (("replay",14),("issued",WINDOW),("observed",WINDOW)):
        a[key] = {d:v for d,v in sorted(a[key].items()) if d >= iso(today,-size)}
    save(path,a)
    count = len(f)
    print(f"{site}: {count} sources, {len(days)} days, {len(a['observed'])} station days, "
          f"{len(a['replay'])} replay days, {len(a['issued'])} issues",flush=True)
    return ({**city, **current},fresh)


def main():
    ROOT.mkdir(exist_ok=True,parents=True)
    path = ROOT/'index.json'
    old = {c['id']:c for c in read(path,{'cities':[]})['cities']}
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(lambda c:update(c,old), CITIES))
    if not any(fresh for _,fresh in results):
        raise RuntimeError("No fresh data, retaining last deployment")
    save(path,{'models':feeds.MODELS,'cities':[city for city,_ in results]})
    if not all(fresh for _,fresh in results):
        print("::warning::Some sites did not refresh, see station log")


if __name__ == '__main__':
    main()
