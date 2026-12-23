"""Append complete, shared Pubmarks closing sessions, preserving published history."""
import csv
import io
import json
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from decimal import Decimal
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
PATH = ROOT / 'public' / 'closes.json'
FEED = 'https://pubmarks.github.io/datasets/stocks/{}/ohlcv.csv'


def sessions(first):
    """Share exchange closures, DST and early closes with the forecast publisher."""
    script = """
        require('./public/calendar.js');
        const {offset,latestClose} = MarketCalendar;
        const last = latestClose(), dates = [process.argv[1]];
        while (dates.at(-1) < last) dates.push(offset(dates.at(-1), 1));
        if (dates.at(-1) !== last) throw Error('History extends beyond the last close');
        console.log(JSON.stringify(dates));
    """
    return json.loads(subprocess.check_output(
        ['node', '-e', script, first], cwd=ROOT, text=True))


def download(symbol):
    """Retry transient transport failures. A partially fetched batch never replaces the file."""
    for attempt in range(3):
        try:
            with urlopen(FEED.format(symbol), timeout=25) as response:
                return response.read().decode('utf-8-sig')
        except (HTTPError, URLError, TimeoutError, ConnectionError) as exc:
            retry = not isinstance(exc, HTTPError) or exc.code in (408, 429, 500, 502, 503, 504)
            if attempt == 2 or not retry:
                raise
            time.sleep(2 ** (attempt + 1))


def parse(symbol, text, first, last):
    """Discard unfinished sessions and reject malformed rows within the active range."""
    rows = csv.DictReader(io.StringIO(text))
    if not {'date', 'close', 'high', 'low', 'volume'}.issubset(rows.fieldnames or []):
        raise ValueError(f'{symbol}: incomplete OHLCV header')
    values = {}
    for row in rows:
        day = row['date']
        if not day or date.fromisoformat(day).isoformat() != day:
            raise ValueError(f'{symbol}: invalid date')
        if not first <= day <= last:
            continue
        if day in values:
            raise ValueError(f'{symbol}: duplicate observation on {day}')
        close, high, low, volume = (Decimal(row[k]) for k in ('close', 'high', 'low', 'volume'))
        if not (0 < low <= close <= high < 1_000_000 and volume > 0):
            raise ValueError(f'{symbol}: invalid daily bar for {day}')
        # Match the original snapshot's cent rounding on three-decimal split
        # histories (including NFLX). Changing tie handling revises old fills.
        values[day] = round(float(close), 2)
        if not values[day]:
            raise ValueError(f'{symbol}: close below supported precision on {day}')
    if not values:
        raise ValueError(f'{symbol}: no overlapping closes')
    return values


def append(snapshot, calendar, feeds):
    """Extend only the contiguous prefix across all symbols on the same price basis."""
    dates, stocks = snapshot['dates'], snapshot['stocks']
    if dates != calendar[:len(dates)]:
        raise ValueError('Saved history contains a missing or unclosed NYSE session')
    labels = [s['symbol'] for s in stocks]
    if not stocks or len(labels) != len(set(labels)) or set(labels) != set(feeds):
        raise ValueError('Missing or duplicate ticker')
    end = min(max(series) for series in feeds.values())
    new = [d for d in calendar[len(dates):] if d <= end]
    for stock in stocks:
        symbol = stock['symbol']
        series = feeds[symbol]
        if len(stock['prices']) != len(dates):
            raise ValueError(f'{symbol}: incomplete stored prices')
        latest = max(series)
        expected = [d for d in calendar if d <= latest]
        if sorted(series) != expected:
            bad = min(set(series).symmetric_difference(expected))
            raise ValueError(f'{symbol}: unexpected or missing NYSE session at {bad}')
        for day, price in zip(dates, stock['prices']):
            if day in series and series[day] != price:
                raise ValueError(f'{symbol}: revised close on {day}. Check source and split basis before publishing.')
    for stock in stocks:
        series = feeds[stock['symbol']]
        stock['prices'].extend(series[day] for day in new)
    dates.extend(new)
    return new


def build():
    snapshot = json.loads(PATH.read_text())
    calendar = sessions(snapshot['dates'][0])
    first, last = calendar[0], calendar[-1]
    if snapshot['dates'] == calendar:
        print('Already current through', last)
        return
    symbols = [s['symbol'] for s in snapshot['stocks']]
    with ThreadPoolExecutor(max_workers=5) as pool:
        feeds = {s: parse(s, text, first, last)
                 for s, text in zip(symbols, pool.map(download, symbols))}
    new = append(snapshot, calendar, feeds)
    if new:
        pending = PATH.with_suffix('.json.next')
        pending.write_text(json.dumps(snapshot, separators=(',', ':')) + '\n')
        pending.replace(PATH)
    latest = snapshot['dates'][-1]
    print(f'Added {len(new)} shared sessions. Saved through {latest}. Last NYSE close {last}.')
    if latest < last:
        print('Awaiting complete daily closes for', ', '.join(s for s in symbols if last not in feeds[s]))


if __name__ == '__main__':
    build()
