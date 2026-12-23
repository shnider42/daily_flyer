"""Daily U.S. airport observations from NWS climate reports via Iowa State.

https://mesonet.agron.iastate.edu/json/cli.py?help
https://mesonet.agron.iastate.edu/nws/clitable.php

Use one consistent reference for scoring. An hourly sample can miss the daily
extremes, and substituting modeled history would bias a model comparison.
"""

import json
import logging
import time
from datetime import date, datetime, timedelta, timezone
from http.client import HTTPException
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

LOG = logging.getLogger(__name__)
DAY = timedelta(days=1)


def _read_year(station, year):
    query = urlencode({"station": station, "year": year})
    request = Request(
        f"https://mesonet.agron.iastate.edu/json/cli.py?{query}",
        headers={
            "User-Agent": "DFE Weather Lab (github.com/shnider42/daily_flyer)",
            "Accept": "application/json",
        },
    )
    for attempt in range(2):
        try:
            with urlopen(request, timeout=30) as response:
                payload = json.load(response)
            if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
                raise ValueError("missing results array")
            return payload["results"]
        except (OSError, HTTPException, ValueError) as exc:
            LOG.warning("NWS CLI %s %s, attempt %s failed: %s", station, year, attempt + 1, exc)
            if attempt == 0:
                time.sleep(2)
    return []


def _day_end(day, zone):
    # CLI days are measured in local *standard* time. Midnight standard
    # corresponds to 01:00 on a summer clock even on the DST changeover.
    next_midnight = datetime.combine(day + DAY, datetime.min.time(), zone)
    return next_midnight.astimezone(timezone.utc) + next_midnight.dst()


def _number(value, floor, ceiling):
    if type(value) in (int, float) and floor <= value <= ceiling:
        return value
    return None


def _parse(row, station, zone, start, end, now):
    if not isinstance(row, dict) or row.get("station") != station:
        return None
    try:
        day = date.fromisoformat(row["valid"])
        if not start <= day <= end:
            return None
        # The same climate product can be issued during and after the day.
        # The IEM product identifier begins with the UTC issue minute.
        stamp, _, _, product = row["product"].split("-", 3)
        if len(stamp) != 12 or not stamp.isdigit() or not product.startswith("CLI"):
            return None
        issued = datetime.strptime(stamp, "%Y%m%d%H%M").replace(tzinfo=timezone.utc)
    except (KeyError, ValueError, TypeError, AttributeError):
        return None
    if not _day_end(day, zone) <= issued <= now:
        return None

    high = _number(row.get("high"), -100, 145)
    low = _number(row.get("low"), -100, 145)
    if high is None or low is None or high < low:
        return None
    # A trace is below the 0.01-inch measurement threshold. A missing
    # precipitation reading, unlike a trace, cannot establish a dry day.
    raw = row.get("precip")
    precip = 0 if raw == "T" else _number(raw, 0, 60)
    return day.isoformat(), issued, {"hi": high, "lo": low, "precip": precip}


def history(city, start, end, *, now=None):
    """Return completed reports for inclusive ISO dates, in °F and inches.

    An unavailable day stays absent so a later update can retry it.
    """
    now = now or datetime.now(timezone.utc)
    station, zone = city["station"], ZoneInfo(city["tz"])
    first = date.fromisoformat(start)
    last = min(date.fromisoformat(end), now.astimezone(zone).date() - DAY)
    if last >= first and _day_end(last, zone) > now:
        last -= DAY
    if last < first:
        return {}

    results, issued_at = {}, {}
    for year in range(first.year, last.year + 1):
        for row in _read_year(station, year):
            parsed = _parse(row, station, zone, first, last, now)
            if parsed is None:
                continue
            day, issued, values = parsed
            if day not in issued_at or issued > issued_at[day]:
                results[day], issued_at[day] = values, issued

    expected = (last - first).days + 1
    if len(results) != expected:
        LOG.warning("NWS CLI %s: %d/%d complete days, %s through %s",
                    station, len(results), expected, first, last)
    return dict(sorted(results.items()))
