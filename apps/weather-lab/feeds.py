"""Retrieve seven local calendar days of weather guidance. All units are US."""
from datetime import datetime, time, timedelta, timezone
from http.client import HTTPException
import json
import logging
import math
import re
from time import sleep
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

# Pick a single global product from each center. Never add Open-Meteo's
# best_match as a separate vote because it blends these same inputs.
MODELS = {
    "ecmwf_ifs": "ECMWF IFS",
    "ncep_gfs_global": "NOAA GFS",
    "icon_global": "DWD ICON",
    "cmc_gem_gdps": "Canada GEM",
    "jma_gsm": "JMA GSM",
    "meteofrance_arpege_world": "Météo-France ARPEGE",
    "ukmo_global_deterministic_10km": "UK Met Office",
    "cma_grapes_global": "CMA GRAPES",
    "nws": "US National Weather Service",
}
_GLOBAL = tuple(key for key in MODELS if key != "nws")
_DAILY = {
    "hi": ("temperature_2m_max", "°F"),
    "lo": ("temperature_2m_min", "°F"),
    "precip": ("precipitation_sum", "inch"),
    "wind": ("wind_speed_10m_max", "mp/h"),
    "code": ("weather_code", "wmo code"),
    "pop": ("precipitation_probability_max", "%"),
}
_AGENT = "DFE-Weather-Lab/1.0 (+https://github.com/shnider42/daily_flyer)"
_ERRORS = (OSError, HTTPException, KeyError, ValueError, TypeError, AttributeError)
_log = logging.getLogger(__name__)


def _get(url):
    request = Request(url, headers={"User-Agent": _AGENT})
    for attempt in range(2):
        try:
            with urlopen(request, timeout=7) as response:
                return json.load(response)
        except HTTPError as err:
            if attempt or err.code not in (500, 502, 503, 504):
                raise
        except (OSError, HTTPException):
            if attempt:
                raise
        sleep(0.5)


def _value(x, low, high):
    if type(x) in (int, float) and low <= x <= high and math.isfinite(x):
        return x
    return None


def _row(hi, lo, precip, wind, code, pop):
    # Missing optional measurements stay null, especially a missing probability.
    # Shorter model runs stop contributing once there is no complete high/low.
    if _value(hi, -150, 150) is None or _value(lo, -150, hi) is None:
        return None
    return {
        "hi": hi, "lo": lo, "precip": _value(precip, 0, 100),
        "wind": _value(wind, 0, 300),
        "code": code if type(code) is int and 0 <= code <= 99 else None,
        "pop": _value(pop, 0, 100),
    }


def _read_global(data, models, dates):
    daily, units = data["daily"], data["daily_units"]
    times = daily["time"]
    if not isinstance(times, list) or len(times) != len(set(times)) or times[0:1] != dates[0:1]:
        raise ValueError("unexpected Open-Meteo calendar")
    result = {}
    for model in models:
        series = {}
        for key, (field, unit) in _DAILY.items():
            # Open-Meteo drops suffixes for a one-model query.
            column = field if len(models) == 1 else f"{field}_{model}"
            values = daily.get(column)
            if units.get(column) == unit and isinstance(values, list) and len(values) == len(times):
                series[key] = values
        for i, day in enumerate(times):
            if day in dates:
                row = _row(**{key: series[key][i] if key in series else None for key in _DAILY})
                if row:
                    result.setdefault(model, {})[day] = row
    return result


def _global_forecast(city, dates, models=_GLOBAL):
    query = urlencode({
        "latitude": city["lat"], "longitude": city["lon"], "timezone": city["tz"],
        "daily": ",".join(field for field, _ in _DAILY.values()),
        "models": ",".join(models), "forecast_days": len(dates),
        "temperature_unit": "fahrenheit", "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
    }, safe=",")
    try:
        return _read_global(_get("https://api.open-meteo.com/v1/forecast?" + query), models, dates)
    except HTTPError as err:
        if err.code != 400 or len(models) <= 1:
            raise
        # A retired model ID can cause the entire batch to return 400.
        half = len(models) // 2
        results = {}
        for sub in (models[:half], models[half:]):
            try:
                results.update(_global_forecast(city, dates, sub))
            except _ERRORS as error:
                _log.warning("%s Open-Meteo %s unavailable: %s", city["id"], sub, error)
        return results


def _instant(stamp):
    dt = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        raise ValueError("NWS timestamp without offset")
    return dt.astimezone(timezone.utc)


def _read_nws(data, now, dates):
    props = data["properties"]
    if not timedelta(minutes=-10) <= now - _instant(props["updateTime"]) <= timedelta(hours=24):
        raise ValueError("stale or future NWS update")
    hourly = {}
    hour = timedelta(hours=1)
    for period in props["periods"]:
        start = _instant(period["startTime"])
        if start in hourly or _instant(period["endTime"]) != start + hour:
            raise ValueError("unexpected NWS hourly interval")
        speed = re.fullmatch(r"(?:\d+ to )?(\d+) mph", str(period.get("windSpeed")))
        prob = period.get("probabilityOfPrecipitation") or {}
        hourly[start] = (
            _value(period.get("temperature"), -150, 150) if period.get("temperatureUnit") == "F" else None,
            int(speed[1]) if speed else None,
            _value(prob.get("value"), 0, 100) if prob.get("unitCode") == "wmoUnit:percent" else None,
        )
    result = {}
    for day in dates:
        # Require a full local day, including both repeated fall-back hours.
        midnight = datetime.combine(datetime.fromisoformat(day).date(), time.min, now.tzinfo)
        start = midnight.astimezone(timezone.utc)
        stop = (midnight + timedelta(days=1)).astimezone(timezone.utc)
        rows = [hourly.get(start + i * hour, (None, None, None)) for i in range((stop - start) // hour)]
        temps, winds, pops = zip(*rows)
        if None not in temps:
            result[day] = _row(max(temps), min(temps), None,
                               max(winds) if None not in winds else None, None,
                               max(pops) if None not in pops else None)
    return result


def _nws_forecast(city, now, dates):
    point = _get(f"https://api.weather.gov/points/{city['lat']:.4f},{city['lon']:.4f}")
    url = point["properties"]["forecastHourly"]
    if not re.fullmatch(r"https://api\.weather\.gov/gridpoints/[A-Z]{3}/\d+,\d+/forecast/hourly", url):
        raise ValueError("unexpected NWS grid URL")
    return _read_nws(_get(url), now, dates)


def forecast(city):
    """Map model ID to date to hi/lo (°F), precip (in), wind (mph), WMO code
    and pop (peak hourly precipitation probability in percent). Omit missing days.
    """
    now = datetime.now(ZoneInfo(city["tz"]))
    dates = [(now.date() + timedelta(days=i)).isoformat() for i in range(7)]
    results = {}
    try:
        results = _global_forecast(city, dates)
        missing = set(_GLOBAL) - results.keys()
        if missing:
            _log.warning("%s no complete days for %s", city["id"], sorted(missing))
    except _ERRORS as error:
        _log.warning("%s Open-Meteo unavailable: %s", city["id"], error)
    try:
        nws = _nws_forecast(city, now, dates)
        if nws:
            results["nws"] = nws
        else:
            _log.warning("%s NWS has no full days", city["id"])
    except _ERRORS as error:
        _log.warning("%s NWS unavailable: %s", city["id"], error)
    return results
