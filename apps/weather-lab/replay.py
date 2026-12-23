"""Reconstruct daily extremes from forecasts made 24 h before each hour."""
from datetime import date, datetime, timedelta, timezone
from urllib.parse import urlencode
from zoneinfo import ZoneInfo
from feeds import _get, _value
from collections import defaultdict

MODELS = ('ecmwf_ifs','ncep_gfs_global','icon_global','cmc_gem_gdps')
VAR = 'temperature_2m_previous_day1'


def parse(data, zone, start, end):
    hours = data["hourly"]
    groups = defaultdict(dict)
    for i, stamp in enumerate(hours["time"]):
        local = datetime.fromtimestamp(stamp, timezone.utc).astimezone(zone)
        day = local.date().isoformat()
        if start <= day <= end:
            groups[day][stamp] = i
    result = {}
    for day, lookup in groups.items():
        midnight = datetime.fromisoformat(day).replace(tzinfo=zone)
        expected = range(int(midnight.timestamp()), int((midnight + timedelta(days=1)).timestamp()), 3600)
        if any(t not in lookup for t in expected):
            continue
        for name in MODELS:
            key = VAR + '_' + name
            values = hours.get(key, [])
            if data['hourly_units'].get(key) != '°F' or len(values) != len(hours['time']):
                continue
            temperatures = [_value(values[lookup[t]], -150, 150) for t in expected]
            if None not in temperatures:
                result.setdefault(day, {})[name] = {'hi':max(temperatures), 'lo':min(temperatures)}
    return {k:v for k,v in result.items() if len(v) >= 2}


def previous(city, start, end):
    # Include the following UTC date to capture the evening at US stations.
    query = urlencode(dict(latitude=city['lat'],longitude=city['lon'],hourly=VAR,
                    models=','.join(MODELS),temperature_unit='fahrenheit',
                    timeformat='unixtime',start_date=start,
                    end_date=(date.fromisoformat(end)+timedelta(days=1)).isoformat()),safe=',')
    data = _get("https://previous-runs-api.open-meteo.com/v1/forecast?" + query)
    return parse(data, ZoneInfo(city['tz']), start, end)
