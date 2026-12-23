import copy
import unittest
import snapshot

DAY = '2026-12-22'
TODAY = '2026-12-23'
TOMORROW = '2026-12-24'


class TestUpdate(unittest.TestCase):
    def setUp(self):
        self.saved = {'dates': [DAY], 'stocks': [
            {'symbol': 'AAA', 'prices': [10.01]}, {'symbol': 'BBB', 'prices': [20.00]}]}
        self.calendar = [DAY, TODAY, TOMORROW]
        self.series = {'AAA': {DAY: 10.01, TODAY: 11.25, TOMORROW: 12.50}, 'BBB': {DAY: 20, TODAY: 21.99}}

    def test_shared_dates_only_and_idempotent(self):
        self.assertEqual(snapshot.append(self.saved, self.calendar, self.series), [TODAY])
        self.assertEqual(self.saved['stocks'][0]['prices'], [10.01, 11.25])
        self.assertEqual(snapshot.append(self.saved, self.calendar, self.series), [])
        self.assertEqual(self.saved['dates'], [DAY, TODAY])

    def test_missing_days_and_revisions_cannot_partially_write(self):
        for bad in [{DAY: 20, TOMORROW: 22}, {DAY: 10, TODAY: 11}]:
            original = copy.deepcopy(self.saved)
            self.series['BBB'] = bad
            with self.assertRaises(ValueError):
                snapshot.append(self.saved, self.calendar, self.series)
            self.assertEqual(self.saved, original)

    def test_reject_bad_bars_and_discard_unfinished_session(self):
        header = 'date,high,low,close,volume\n'
        start = f'{DAY},12,9,10.005,200\n'
        data = header + start + f'{TODAY},20,9,11.00,300\n'
        self.assertEqual(snapshot.parse('AAA', data, DAY, DAY), {DAY: 10.01})
        for body in [start+start, start.replace('12,9', '9,8'), start.replace('200','0')]:
            with self.assertRaises(ValueError):
                snapshot.parse('AAA', header + body, DAY, TODAY)


if __name__ == '__main__':
    unittest.main()
