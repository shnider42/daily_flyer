import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from urllib.error import HTTPError
from zoneinfo import ZoneInfo

import feeds


CITY = {"id": "BOS", "lat": 42.36, "lon": -71.0, "tz": "America/New_York"}
TZ = ZoneInfo(CITY["tz"])
DATES = ["2026-12-24", "2026-12-25"]
MODELS = ("jma_gsm", "ecmwf_ifs")


def daily(models):
    result = {"daily": {"time": DATES}, "daily_units": {}}
    for model in models:
        suffix = "_" + model if len(models) > 1 else ""
        for field, unit, values in [
            ("temperature_2m_max", "°F", [51.1, 57]),
            ("temperature_2m_min", "°F", [32, 33]),
            ("precipitation_sum", "inch", [0, 0.2]),
            ("wind_speed_10m_max", "mp/h", [10, 14]),
            ("precipitation_probability_max", "%", [None, 0]),
            ("weather_code", "wmo code", [3, 63]),
        ]:
            result["daily"][field + suffix] = values
            result["daily_units"][field + suffix] = unit
    return result


def hourly(day, count):
    start = datetime.fromisoformat(day).replace(tzinfo=TZ).astimezone(timezone.utc)
    now = (start - timedelta(hours=5)).astimezone(TZ)
    data = {"properties": {"updateTime": now.isoformat(), "periods": []}}
    for index in range(count):
        dt = start + timedelta(hours=index)
        data["properties"]["periods"].append({
            "startTime": dt.astimezone(TZ).isoformat(),
            "endTime": (dt + timedelta(hours=1)).astimezone(TZ).isoformat(),
            "temperature": 42 + index, "temperatureUnit": "F",
            "windSpeed": "7 to 9 mph", "probabilityOfPrecipitation": {
                "unitCode": "wmoUnit:percent", "value": index,
            },
        })
    return data, now


class GlobalTests(unittest.TestCase):
    def test_keeps_zero_skips_missing_and_invalid_days(self):
        payload = daily(MODELS)
        payload["daily"]["temperature_2m_min_jma_gsm"][1] = None
        payload["daily"]["temperature_2m_min_ecmwf_ifs"][0] = 80
        payload["daily"]["precipitation_sum_ecmwf_ifs"][1] = -0.1
        payload["daily_units"]["wind_speed_10m_max_ecmwf_ifs"] = "km/h"
        results = feeds._read_global(payload, MODELS, DATES)
        self.assertEqual(results["jma_gsm"], {DATES[0]: {
            "hi": 51.1, "lo": 32, "precip": 0, "code": 3, "wind": 10, "pop": None,
        }})
        self.assertEqual(results["ecmwf_ifs"], {DATES[1]: {
            "hi": 57, "lo": 33, "precip": None, "code": 63, "wind": None, "pop": 0,
        }})

    def test_calendar_rejected_when_stale_or_duplicated(self):
        for dates in [["2026-12-23"], DATES * 2]:
            payload = daily(MODELS)
            payload["daily"]["time"] = dates
            with self.assertRaises(ValueError):
                feeds._read_global(payload, MODELS, DATES)

    def test_rejected_model_does_not_block_the_rest(self):
        reject = HTTPError("https://api.open-meteo.com/", 400, "unknown model", {}, None)
        with patch("feeds._get", side_effect=[reject, reject, daily(MODELS[1:])]), self.assertLogs("feeds"):
            data = feeds._global_forecast(CITY, DATES, MODELS)
            self.assertEqual(list(data), ["ecmwf_ifs"])

    def test_global_outage_still_fetches_nws(self):
        fallback = {"2026-12-24": {"hi": 53, "lo": 41}}
        with patch("feeds._get", side_effect=TimeoutError()), self.assertLogs("feeds"), \
                patch("feeds._nws_forecast", return_value=fallback):
            self.assertEqual(feeds.forecast(CITY), {"nws": fallback})


class NwsTests(unittest.TestCase):
    def test_requires_full_day_including_dst_changes(self):
        for day, length in [("2026-03-08", 23), ("2026-11-01", 25), ("2026-12-25", 24)]:
            data, now = hourly(day, length)
            self.assertEqual(feeds._read_nws(data, now, [day]), {day: {
                "hi": 41 + length, "lo": 42, "wind": 9, "precip": None,
                "pop": length - 1, "code": None,
            }})
            del data["properties"]["periods"][2]
            self.assertEqual(feeds._read_nws(data, now, [day]), {})

    def test_incomplete_probability_is_missing(self):
        data, now = hourly(DATES[0], 24)
        data["properties"]["periods"][0]["probabilityOfPrecipitation"]["value"] = None
        self.assertIsNone(feeds._read_nws(data, now, DATES)[DATES[0]]["pop"])

    def test_stale_and_duplicate_hours_rejected(self):
        data, now = hourly(DATES[0], 24)
        with self.assertRaises(ValueError):
            feeds._read_nws(data, now + timedelta(hours=30), DATES)
        data["properties"]["periods"].append(data["properties"]["periods"][0])
        with self.assertRaises(ValueError):
            feeds._read_nws(data, now, DATES)


if __name__ == "__main__":
    unittest.main()
