from copy import deepcopy
from datetime import datetime, timedelta, timezone
import unittest

import adaptive
from publish import freeze


NOW = datetime(2027, 1, 19, 15, tzinfo=timezone.utc)
ZONE = 'America/Chicago'
TODAY = NOW.date()
TARGET = (TODAY + timedelta(days=1)).isoformat()


def forecast_days():
    def row():
        return {'models': {'a':{'hi':40,'lo':30,'precip':0},
                           'b':{'hi':50,'lo':35,'precip':1}},
                'median':{'hi':45,'lo':32.5,'precip':0.5}}
    return {str(TODAY + timedelta(days=i)):row() for i in (0,1,2)}


def history(n=14, lead=1):
    a = {'issued':{}, 'observed':{}, 'replay':{}}
    for i in range(1, n+1):
        day = NOW - timedelta(days=i)
        origin = day - timedelta(days=lead)
        target = str(day.date())
        sample = forecast_days()[TARGET]
        rows = {**sample['models'], 'median':sample['median'], 'adaptive':{'hi':40}}
        a['issued'][str(origin.date())] = {'at':origin.isoformat(),'targets':{target:rows}}
        a['observed'][target] = {'hi':40,'lo':35,'precip':0,
                                'recordedAt':(day+timedelta(hours=18)).isoformat()}
        a['replay'][target] = rows
    return a


def compute(archive,days=None):
    if days is None:
        days = forecast_days()
    adaptive.attach(archive, days, TODAY, NOW, ZONE)
    return days[TARGET]


class Adaptive(unittest.TestCase):
    def test_progress_is_real_and_ledger_is_immutable(self):
        a=history(13)
        original=deepcopy(a)
        d=forecast_days()
        output=compute(a,d)
        self.assertEqual(output['blend']['hi']['days'],13)
        self.assertEqual(output['adaptive'],{})
        self.assertEqual(output['median'],forecast_days()[TARGET]['median'])
        self.assertNotIn('blend',d[TODAY.isoformat()])
        self.assertEqual(a,original)
        self.assertEqual(d[str(TODAY+timedelta(days=2))]['blend']['hi']['days'],0)

    def test_uses_no_replays_or_unverified_results(self):
        for field, bad in [('recordedAt',None),('recordedAt',NOW.isoformat()),
                           ('recordedAt',(NOW+timedelta(hours=1)).isoformat()),
                           ('recordedAt',(NOW-timedelta(days=1)).isoformat()),
                           ('recordedAt','malformed'), ('recordedAt','2027-01-19T03:20:10')]:
            a=history()
            next(iter(a['observed'].values()))[field]=bad
            self.assertFalse(compute(a)['adaptive'])
        a=history()
        a['issued']={}
        self.assertEqual(compute(a)['blend']['hi']['days'],0)

    def test_invalid_issue_and_expired_forecasts(self):
        a=history()
        next(iter(a['issued'].values()))['at']=NOW.isoformat()
        self.assertFalse(compute(a)['adaptive'])
        a=history(105)
        self.assertEqual(compute(a)['blend']['hi']['days'],89)
        with self.assertRaises(ValueError):
            adaptive.attach(a,forecast_days(),TODAY,NOW.replace(tzinfo=None),ZONE)

    def test_eligible_models_are_weighted_per_metric_and_shrunk(self):
        output=compute(history())
        w=output['blend']['hi']['weights']
        self.assertAlmostEqual(sum(w.values()),1)
        self.assertGreater(w['a'],.5)
        self.assertLess(w['a'],2/3)
        self.assertEqual(output['blend']['hi']['mae'],{'a':0,'b':10})
        self.assertLess(output['adaptive']['hi'],45)
        self.assertGreater(output['adaptive']['lo'],32.5)
        self.assertLess(output['adaptive']['precip'],.5)
        self.assertEqual(output['blend']['hi']['through'],'2027-01-18')
        self.assertGreater(compute(history(40))['blend']['hi']['weights']['a'],w['a'])

    def test_partial_precipitation_and_different_leads(self):
        a=history()
        next(iter(a['observed'].values()))['precip']=None
        out=compute(a)
        self.assertNotIn('precip',out['adaptive'])
        self.assertIn('hi',out['adaptive'])
        d=forecast_days()
        self.assertEqual(compute(history(14,2),d)['adaptive'],{})
        self.assertIn('hi',d[str(TODAY+timedelta(days=2))]['adaptive'])

    def test_never_give_sparse_or_aggregate_sources_an_unfair_advantage(self):
        a=history(22)
        d=forecast_days()
        d[TARGET]['models'].update(rare={'hi':95},median={'hi':80},adaptive={'hi':65})
        for batch in list(a['issued'].values())[:14]:
            next(iter(batch['targets'].values()))['rare']={'hi':40}
        stats=compute(a,d)['blend']['hi']
        self.assertEqual(stats['days'],22)
        self.assertEqual(set(stats['weights']),{'a','b'})
        for batch in list(a['issued'].values())[14:19]:
            next(iter(batch['targets'].values()))['rare']={'hi':40}
        stats=compute(a,d)['blend']['hi']
        self.assertEqual(stats['days'],19)
        self.assertEqual(set(stats['weights']),{'a','b','rare'})

    def test_inverted_temperature_estimates_revert_to_median(self):
        d=forecast_days()
        d[TARGET]['models']={'a':{'hi':10,'lo':9},'b':{'hi':90,'lo':89}}
        d[TARGET]['median']={'hi':50,'lo':49}
        result=compute(history(),d)
        self.assertEqual(result['adaptive'],{})
        self.assertTrue(result['blend']['hi']['conflict'])

    def test_freeze_emits_only_ready_fields_and_never_overwrites(self):
        a = history()
        next(iter(a['observed'].values()))['precip'] = None
        days = forecast_days()
        estimate = compute(a,days)['adaptive']
        expected = estimate.copy()
        freeze(a,days,TODAY,NOW)
        targets = a['issued'][str(TODAY)]['targets']
        self.assertEqual(targets[TARGET]['adaptive'], expected)
        self.assertEqual(set(expected), {'hi','lo'})
        self.assertNotIn('adaptive',targets[str(TODAY+timedelta(days=2))])
        estimate['hi'] = 99
        freeze(a,days,TODAY,NOW.replace(hour=20))
        self.assertEqual(targets[TARGET]['adaptive'], expected)
