"""Protect factual comparisons, reviewed evidence, and the exclusion of advice."""
import copy
import json
import runpy
import unittest
from pathlib import Path

module = runpy.run_path('.github/hllv-catch-up/build.py')
features = json.loads(Path('hllv_tracker/data/features.json').read_text())

class GuideEvidenceTests(unittest.TestCase):
    def test_released_role_baseline_keeps_prior_changes(self):
        data = module['build']()
        medic = next(t for t in data['topics'] if t['id'] == 'squad-roles')
        self.assertEqual([c['date'] for c in medic['changes']], ['2026-10-07', '2026-12-07'])
        self.assertIn('two Medic', medic['baselines'][0]['summary'])
        self.assertIn('two Specialist slots', medic['baselines'][0]['summary'])
        self.assertIn('HLLV-F028', {f for t in data['topics'] for f in t['feature_ids']})

    def test_changed_rule_requires_guide_review(self):
        changed = copy.deepcopy(features)
        changed['features'][0]['current']['summary'] = 'Changed placement limits'
        with self.assertRaisesRegex(AssertionError, 'live behavior changed'):
            module['build'](features=changed)

    def test_changed_official_source_requires_review(self):
        changed = copy.deepcopy(features)
        changed['sources'][0]['content_sha256'] = '0' * 64
        with self.assertRaisesRegex(AssertionError, 'source changed'):
            module['build'](features=changed)

    def test_unreleased_mechanics_cannot_be_presented_as_live(self):
        changed = copy.deepcopy(features)
        changed['features'][0]['current']['availability'] = 'not_confirmed_live'
        with self.assertRaisesRegex(AssertionError, 'unreleased content'):
            module['build'](features=changed)

    def test_advice_field_cannot_return_to_the_factual_guide(self):
        topics = json.loads(Path('.github/hllv-catch-up/topics.json').read_text())
        topics['topics'][0]['guidance'] = 'Use this tactic'
        with self.assertRaisesRegex(AssertionError, 'not tactical advice'):
            module['build'](topics=topics)

    def test_incomplete_before_after_is_rejected(self):
        topics = json.loads(Path('.github/hllv-catch-up/topics.json').read_text())
        topics['topics'][0]['changes'][0].pop('before')
        with self.assertRaisesRegex(AssertionError, 'before and after'):
            module['build'](topics=topics)

    def test_reviewed_announcement_does_not_become_a_release(self):
        data = module['build']()
        self.assertIn('cf9', {s['id'] for s in data['sources']})
        self.assertEqual(data['coverage_through'], '2026-12-15')
        self.assertEqual(data['reviewed_at'], '2026-12-15')
        self.assertNotIn('cf9', {c['source_id'] for t in data['topics'] for c in t['changes']})
        # The current frontend compares announcement IDs/hashes and uses the
        # newest reviewed source as its review boundary. Its data now includes
        # the checked post without treating it as a released change.
        source = next(s for s in data['sources'] if s['id'] == 'cf9')
        self.assertEqual(source['announcement_id'], '1848664643345363')
        self.assertEqual(source['content_sha256'], 'b59bbce41a03e7d1da32b151a3ae1b7ead4f266a4698860535a7aa69ff8f7c02')

    def test_edited_reviewed_announcement_requires_another_review(self):
        changed = copy.deepcopy(features)
        next(s for s in changed['sources'] if s['id'] == 'cf9')['content_sha256'] = '0' * 64
        with self.assertRaisesRegex(AssertionError, 'source changed'):
            module['build'](features=changed)

    def test_delay_notice_and_map_preview_remain_unreleased(self):
        data = module['build']()
        expected = {
            'release_dates_20261112': ('1849192144183671', '5ba8287d6c31db900b2a056c54362044b6bbf926fc1b8db24263344e80fcf1db'),
            'khe_sanh_preview_20261113': ('1849192144188312', 'b69919ad7760c05eeea6952960e9cc239aca97aea3d69680949d28433be83df0'),
        }
        by_source = {s['id']: s for s in data['sources']}
        for sid, (announcement_id, content_hash) in expected.items():
            self.assertIn(sid, data['reviewed_source_ids'])
            self.assertEqual(by_source[sid]['announcement_id'], announcement_id)
            self.assertEqual(by_source[sid]['content_sha256'], content_hash)
        self.assertFalse(set(expected) & {c['source_id'] for t in data['topics'] for c in t['changes']})
        # The old preview is still not a release; a later actual release now
        # establishes the live Khe Sanh baseline.
        khe_sanh = next(t for t in data['topics'] if t['id'] == 'khe-sanh')
        self.assertEqual({c['source_id'] for c in khe_sanh['changes']}, {'update2', 'hotfix201'})
        self.assertEqual(max(c['date'] for t in data['topics'] for c in t['changes']), '2026-12-15')
        for sid in expected:
            with self.subTest(source=sid):
                changed = copy.deepcopy(features)
                next(s for s in changed['sources'] if s['id'] == sid)['content_sha256'] = '0' * 64
                with self.assertRaisesRegex(AssertionError, 'source changed'):
                    module['build'](features=changed)

    def test_unknown_reviewed_announcement_is_rejected(self):
        topics = json.loads(Path('.github/hllv-catch-up/topics.json').read_text())
        topics['reviewed_source_ids'] = ['unreviewed-post']
        with self.assertRaisesRegex(AssertionError, 'missing from the source ledger'):
            module['build'](topics=topics)

    def test_hotfix_advances_only_the_released_comparisons(self):
        data = module['build']()
        self.assertEqual(data['release'], 'Hotfix 2.0.2')
        source = next(s for s in data['sources'] if s['id'] == 'hotfix171')
        self.assertEqual(source['announcement_id'], '1849827110428418')
        self.assertEqual(source['content_sha256'], '365d239d0a36e6d4ce7a8d687c4f9f10d573cdb735203b228afb3c87aafb96a8')
        hotfix_changes = [c for t in data['topics'] for c in t['changes'] if c['source_id'] == 'hotfix171']
        self.assertTrue(hotfix_changes)
        self.assertEqual({c['date'] for c in hotfix_changes}, {'2026-11-19'})
        self.assertIn('HLLV-F038', {f for t in data['topics'] for f in t['feature_ids']})
        self.assertNotIn('HLLV-F046', {f for t in data['topics'] for f in t['feature_ids']})

    def test_qssr_is_live_without_promoting_xbox_or_roadmap_content(self):
        data = module['build']()
        graphics = next(t for t in data['topics'] if t['id'] == 'graphics-options')
        qssr = next(f for f in graphics['baselines'] if f['id'] == 'HLLV-F029')
        self.assertIn('enabled by default', qssr['summary'])
        self.assertIn('base PS5', qssr['summary'])
        by_feature = {f['id']: f for f in features['features']}
        for fid in ['HLLV-F004', 'HLLV-F050', 'HLLV-F053', 'HLLV-F055', 'HLLV-F075', 'HLLV-F076']:
            self.assertEqual(by_feature[fid]['current']['availability'], 'not_confirmed_live')

    def test_series_s_target_does_not_close_the_regression(self):
        data = module['build']()
        performance = next(t for t in data['topics'] if t['id'] == 'console-stability-vegetation')
        issue = next(i for i in performance['issues'] if i['id'] == 'HLLV-124')
        self.assertNotEqual(issue['status_key'], 'shipped')
        self.assertIn('do not explicitly', performance['caution'])
        self.assertIn('no independent measurements', performance['caution'])

    def test_review_does_not_relock_unrelated_rules(self):
        review = json.loads(Path('hllv_tracker/reviews/2026-12-15-features-review.json').read_text())
        old_lock = {
            'features': review['baseline_locks_before'],
            'sources': review['source_locks_before'],
        }
        new_lock = json.loads(Path('.github/hllv-catch-up/review-lock.json').read_text())
        changed = {key for key, value in old_lock['features'].items() if new_lock['features'][key] != value}
        self.assertEqual(changed, {'HLLV-F059', 'HLLV-F066'})
        self.assertEqual(new_lock['features'].keys() - old_lock['features'].keys(),
                         {'HLLV-F081', 'HLLV-F084', 'HLLV-F085'})
        self.assertEqual(new_lock['sources'].keys() - old_lock['sources'].keys(),
                         {'hotfix202', 'hotfix202_steam'})
        for key, value in old_lock['sources'].items():
            self.assertEqual(new_lock['sources'][key], value)

    def test_new_previews_are_reviewed_without_becoming_releases(self):
        data = module['build']()
        preview_ids = {'u2_overview_20261127', 'u2_release_date_20261203'}
        self.assertTrue(preview_ids <= set(data['reviewed_source_ids']))
        self.assertFalse(preview_ids & {c['source_id'] for t in data['topics'] for c in t['changes']})
        source = next(s for s in data['sources'] if s['id'] == 'update2')
        self.assertEqual(source['announcement_id'], '1851095567586974')
        self.assertEqual(source['content_sha256'], '15ee53777e25fb4dd07fcf224963d16a4f25152136dc1ab938ffc29b8c3256cf')

    def test_update2_facts_keep_delivery_and_scope_boundaries(self):
        data = module['build']()
        by_feature = {f['id']: f for f in features['features']}
        for fid in ['HLLV-F009', 'HLLV-F028', 'HLLV-F034', 'HLLV-F038', 'HLLV-F042', 'HLLV-F045']:
            self.assertEqual(by_feature[fid]['current']['availability'], 'live')
            self.assertTrue(any(e['source_id']=='update2' and e['status']=='released' for e in by_feature[fid]['history']))
        self.assertIn('either endpoint', by_feature['HLLV-F063']['current']['summary'])
        self.assertIn('do not receive', by_feature['HLLV-F067']['current']['summary'])
        self.assertEqual(len(data['topics']), 38)

    def test_201_preview_and_3_roadmap_are_preserved_as_plans(self):
        data=module['build']()
        source=next(s for s in data['sources'] if s['id']=='hotfix201')
        self.assertEqual(source['feed_id'],'publisher:536585131244')
        self.assertNotIn('announcement_id',source)
        self.assertEqual(source['content_sha256'],'201e9a6f70eb714251cc2d382318da26b656eccb92de8f302af282141fad73c1')
        self.assertIn('roadmap_20261210',data['reviewed_source_ids'])
        self.assertNotIn('roadmap_20261210',{c['source_id'] for t in data['topics'] for c in t['changes']})
        by_feature={f['id']:f for f in features['features']}
        for fid in ['HLLV-F050','HLLV-F051','HLLV-F055','HLLV-F077','HLLV-F078','HLLV-F079','HLLV-F080']:
            self.assertEqual(by_feature[fid]['current']['availability'],'not_confirmed_live')
        for fid in ('HLLV-F066', 'HLLV-F081'):
            history = by_feature[fid]['history']
            self.assertIn(('hotfix201', 'planned'), {(e['source_id'], e['status']) for e in history})
            self.assertIn(('hotfix202', 'released'), {(e['source_id'], e['status']) for e in history})

    def test_202_uses_both_publications_for_one_release(self):
        data = module['build']()
        sources = {s['id']: s for s in data['sources']}
        self.assertEqual(sources['hotfix202']['feed_id'], 'publisher:539328748730')
        self.assertEqual(sources['hotfix202_steam']['announcement_id'], '1851729137133045')
        self.assertNotEqual(sources['hotfix202']['content_sha256'], sources['hotfix202_steam']['content_sha256'])
        changes = {t['id']: [c['source_id'] for c in t['changes'] if c['date'] == '2026-12-15']
                   for t in data['topics']}
        expected = {'server-browser', 'console-stability-vegetation', 'hard-capture-points', 'helicopter-effects'}
        self.assertEqual({k: v for k, v in changes.items() if v}, {k: ['hotfix202'] for k in expected})
        for t in data['topics']:
            if t['id'] in expected:
                self.assertTrue({'hotfix202', 'hotfix202_steam'} <= set(t['source_ids']))

    def test_202_scope_and_evidence(self):
        topics = {t['id']: t for t in module['build']()['topics']}
        server = topics['server-browser']
        self.assertIn('temporary', server['caution'])
        self.assertIn('200-result', server['caution'])
        self.assertIn('kick', server['takeaway'])
        self.assertIn('HLLV-F081', server['feature_ids'])
        console = topics['console-stability-vegetation']
        self.assertIn('freeze', console['changes'][-1]['before'])
        self.assertIn('memory', console['caution'])
        self.assertIn('HLLV-157', console['issue_ids'])
        caps = topics['hard-capture-points']
        self.assertIn('original six maps', caps['caution'])
        self.assertIn('HLLV-158', caps['issue_ids'])
        effects = topics['helicopter-effects']
        self.assertEqual([c['source_id'] for c in effects['changes']], ['update2', 'hotfix202'])
        self.assertIn('timing and speed', effects['changes'][-1]['after'])
        self.assertIn('HLLV-144', effects['issue_ids'])

if __name__ == '__main__':
    unittest.main()
