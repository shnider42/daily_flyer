from datetime import date, datetime, timezone
import unittest
from zoneinfo import ZoneInfo

from publish import freeze, outlook, next_outlook
from replay import parse, VAR, MODELS


class Publishing(unittest.TestCase):
    def setUp(self):
        self.day = date(2026,12,31)
        self.now = datetime(2026,12,31,17,0,tzinfo=timezone.utc)
        self.fc = {a:{'2027-01-01':{'hi':v,'lo':1,'precip':p}} for a,v,p in
                   [('a',25,0), ('b',27,0.42), ('c',99,None)]}
        self.archive = {'issued':{}}

    def test_median_and_first_issuance_persist(self):
        day = '2027-01-01'
        days = outlook(self.fc,self.day)
        freeze(self.archive,days,self.day,self.now)
        self.fc['b'][day]['hi'] = 48
        freeze(self.archive,outlook(self.fc,self.day),self.day,self.now.replace(hour=21))
        saved = self.archive['issued']['2026-12-31']['targets'][day]
        self.assertEqual(saved['b']['hi'],27)
        self.assertEqual(saved['median'],{'hi':27,'lo':1,'precip':0.21})
        self.assertNotIn('precip',saved['c'])

    def test_revisions_keep_one_prior_snapshot_for_overlapping_dates_only(self):
        initial = outlook(self.fc,self.day)
        saved = next_outlook({}, initial, self.now)
        self.assertNotIn('previous',saved)
        saved['days']['2026-12-31'] = initial['2027-01-01']
        self.fc['b']['2027-01-01']['hi'] = 48
        changed = outlook(self.fc,self.day)
        update = next_outlook(saved, changed, self.now.replace(hour=20))
        self.assertEqual(list(update['previous']['days']), ['2027-01-01'])
        self.assertEqual(update['previous']['days']['2027-01-01']['hi'],27)
        self.assertEqual(update['days']['2027-01-01']['median']['hi'],48)
        self.assertNotIn('previous',next_outlook(update,changed,self.now))
        later = next_outlook(update,changed,self.now.replace(hour=21))
        self.assertNotIn('previous',later['previous'])

    def test_adaptive_is_separate_and_frozen_only_when_available(self):
        days = outlook(self.fc, self.day)
        entry = days['2027-01-01']
        entry['adaptive'] = {'hi': 31.25}
        freeze(self.archive, days, self.day, self.now)
        entry['adaptive']['hi'] = 41
        row = self.archive['issued']['2026-12-31']['targets']['2027-01-01']
        self.assertEqual(row['adaptive'], {'hi': 31.25})
        self.assertEqual(row['median']['hi'], 27)
        self.assertNotIn('adaptive', entry['models'])

    def test_no_retroactive_predictions(self):
        self.fc['a']['2026-12-31'] = self.fc['b']['2026-12-31'] = {'hi':1,'lo':0}
        for h in (0,13,23):
            freeze(self.archive,outlook(self.fc,self.day),self.day,self.now.replace(hour=h))
            self.assertFalse(self.archive['issued'])
        freeze(self.archive,outlook(self.fc,self.day),self.day,self.now)
        self.assertEqual(list(self.archive['issued']['2026-12-31']['targets']),['2027-01-01'])
        self.assertFalse(outlook({'a':self.fc['a']},self.day))

    def test_archive_requires_complete_local_hours(self):
        zone = ZoneInfo('America/New_York')
        for day, n in [('2026-03-08',23),('2026-11-01',25),('2026-12-01',24)]:
            stamp = int(datetime.fromisoformat(day).replace(tzinfo=zone).timestamp())
            cols = {VAR+'_'+k:list(range(n)) for k in MODELS[:2]}
            data = {'hourly_units':{k:'°F' for k in cols},
                    'hourly':{'time':[stamp+3600*i for i in range(n)], **cols}}
            self.assertEqual(parse(data,zone,day,day)[day][MODELS[0]],{'hi':n-1,'lo':0})
            cols[VAR+'_'+MODELS[0]][2] = None
            self.assertFalse(parse(data,zone,day,day))
