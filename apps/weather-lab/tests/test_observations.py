import io
import unittest
from datetime import datetime
from unittest.mock import call, patch

import observations

CITY = {"tz": "America/New_York", "station": "KBOS"}
DAY = "2026-12-22"
NOW = datetime.fromisoformat("2026-12-23T08:00+00:00")
REPORT = {
    "station": "KBOS",
    "valid": DAY,
    "product": "202612230526-KBOX-CDUS41-CLIBOS",
    "high": 44,
    "low": 35,
    "precip": 0.0,
}


class ObservationTests(unittest.TestCase):
    def read(self, rows, start=DAY, end=DAY, now=NOW):
        with patch.object(observations, "_read_year", return_value=rows):
            return observations.history(CITY, start, end, now=now)

    def test_valid_read_and_trace(self):
        expected = {DAY: {"hi": 44, "lo": 35, "precip": 0}}
        self.assertEqual(self.read([REPORT]), expected)
        self.assertEqual(self.read([dict(REPORT, precip="T")]), expected)
        self.assertEqual(self.read([dict(REPORT, precip=0.12)])[DAY]["precip"], 0.12)
        for value in ("M", None, -1, float("nan"), True, 999):
            self.assertIsNone(self.read([dict(REPORT, precip=value)])[DAY]["precip"])

    def test_invalid_or_partial_reports(self):
        invalid = [
            None, {}, {"station": "KORH"}, {"valid": "2026-12-21"},
            {"valid": "bad-date"}, {"product": None}, {"product": "incomplete"},
            {"product": "202612230459-KBOX-CDUS41-CLIBOS"},  # before midnight
            {"product": "202612230801-KBOX-CDUS41-CLIBOS"},  # not yet issued
            {"high": "M"}, {"low": False}, {"high": 34}, {"low": -999},
        ]
        rows = [dict(REPORT, **item) if item else item for item in invalid]
        with self.assertLogs(observations.LOG, level="WARNING"):
            self.assertEqual(self.read(rows), {})

    def test_newer_correction_wins_regardless_of_order(self):
        corrected = dict(REPORT, high=45, product="202612230621-KBOX-CDUS41-CLIBOS-CCA")
        self.assertEqual(self.read([corrected, REPORT])[DAY]["hi"], 45)

    def test_summer_day_ends_at_one_am_daylight_time(self):
        day = "2026-07-01"
        early = dict(REPORT, valid=day, product="202607020450-KBOX-CDUS41-CLIBOS")
        final = dict(REPORT, valid=day, product="202607020530-KBOX-CDUS41-CLIBOS")
        with self.assertLogs(observations.LOG, level="WARNING"):
            self.assertEqual(self.read([early], day, day), {})
        self.assertIn(day, self.read([final], day, day))

    def test_no_request_for_incomplete_dates(self):
        with patch.object(observations, "_read_year") as fetch:
            for day, dt in [(DAY, "2026-12-22T23:59-05:00"), ("2026-07-01", "2026-07-02T00:25-04:00")]:
                now = datetime.fromisoformat(dt)
                self.assertEqual(observations.history(CITY, day, day, now=now), {})
            fetch.assert_not_called()

    def test_inclusive_year_boundary(self):
        before = dict(REPORT, valid="2025-12-31", product="202601010530-KBOX-CDUS41-CLIBOS")
        after = dict(REPORT, valid="2026-01-01", product="202601020530-KBOX-CDUS41-CLIBOS")
        with patch.object(observations, "_read_year", side_effect=[[before], [after]]) as fetch:
            results = observations.history(CITY, before["valid"], after["valid"], now=NOW)
            self.assertEqual(list(results), [before["valid"], after["valid"]])
            self.assertEqual(fetch.call_args_list, [call("KBOS", 2025), call("KBOS", 2026)])

    @patch.object(observations.time, "sleep")
    @patch.object(observations, "urlopen")
    def test_recovers_from_bad_payload(self, urlopen, sleep):
        urlopen.side_effect = [io.BytesIO(b"{}"), io.BytesIO(b'{"results":[{"station":"KBOS"}]}')]
        with self.assertLogs(observations.LOG, level="WARNING"):
            self.assertEqual(observations._read_year("KBOS", 2026), [{"station": "KBOS"}])
        sleep.assert_called_once()
        self.assertIn("station=KBOS&year=2026", urlopen.call_args.args[0].full_url)

    @patch.object(observations.time, "sleep")
    @patch.object(observations, "urlopen", side_effect=TimeoutError)
    def test_outage_keeps_missing_observations_pending(self, urlopen, sleep):
        with self.assertLogs(observations.LOG, level="WARNING"):
            self.assertEqual(observations.history(CITY, DAY, DAY, now=NOW), {})
        self.assertEqual(urlopen.call_count, 2)
