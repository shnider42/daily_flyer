"""Publisher fallback: source identity, hashes, mirror retention and failures."""
import copy
import hashlib
import importlib.util
import json
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location('official_website', Path(__file__).with_name('official_website.py'))
website = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(website)
NOW = datetime(2026, 12, 11, 14, 0, tzinfo=timezone.utc)
ARTICLE = {
    'id': '536585131244', 'slug': 'hllv-hotfix-2-0-1',
    'urlPath': '/blog/hllv-hotfix-2-0-1',
    'name': 'Hotfix 2.0.1 | Changelog | Hell Let Loose: Vietnam',
    'publishDate': '2026-12-11T10:17:25Z', 'currentState': 'PUBLISHED', 'language': 'en',
    'rssBody': '<h2>Hotfix 2.0.1</h2><p>The publisher has released corrections for rain visibility and map markers. '
               'The separate console audio investigation remains open for a future update.</p>',
}


def page(*articles, bodies=True):
    table = []
    for article in articles:
        record = {}
        table.append(record)
        for key, value in article.items():
            if key == 'rssBody' and not bodies:
                continue
            record[key] = len(table)
            table.append(value)
    return ('<script type="application/json" id="__NUXT_DATA__">' + json.dumps(table)
            + '</script>').encode()


def item(article=ARTICLE):
    return website.normalize_article(website.article_records(page(article), NOW)[0], [], [])


class OfficialWebsiteTests(unittest.TestCase):
    def test_allowlist_rejects_credentials_ports_queries_and_unrelated_paths(self):
        for url in ('http://hellletloose.com/blog', 'https://evil.example/blog',
                    'https://hellletloose.com@evil.example/blog',
                    'https://hellletloose.com:444/blog', 'https://hellletloose.com/api/x',
                    'https://hellletloose.com/blog?url=https://evil.example',
                    'https://hellletloose.com/blog/../admin'):
            with self.subTest(url=url):
                self.assertFalse(website.allowed(url))
        self.assertTrue(website.allowed(website.INDEX_URL))
        self.assertTrue(website.allowed('https://www.hellletloose.com/blog/hllv-hotfix-2-0-1'))
        with self.assertRaises(ValueError):
            website.Redirect().redirect_request(None, None, 302, None, {}, 'https://evil.example/blog')

    def test_json_table_requires_published_vietnam_article(self):
        draft = {**ARTICLE, 'id': '100', 'currentState': 'DRAFT'}
        foreign = {**ARTICLE, 'id': '101', 'language': 'de'}
        ww2 = {**ARTICLE, 'id': '102', 'slug': 'update-22', 'urlPath': '/blog/update-22', 'name': 'Hell Let Loose Update 22'}
        rows = website.article_records(page(ARTICLE, draft, foreign, ww2), NOW)
        self.assertEqual([ARTICLE['id']], [row['id'] for row in rows])
        self.assertEqual(ARTICLE['rssBody'], rows[0]['body'])

    def test_bad_identity_future_date_and_non_json_are_rejected(self):
        for article in ({**ARTICLE, 'urlPath': '/blog/a-different-article'},
                        {**ARTICLE, 'publishDate': '2027-12-11T10:17:25Z'}):
            with self.assertRaises(ValueError):
                website.article_records(page(article), NOW)
        for raw in (b'<script id="__NUXT_DATA__">alert(1)</script>',
                    b'<script type="text/javascript" id="__NUXT_DATA__">[]</script>',
                    page(ARTICLE) + page(ARTICLE)):
            with self.assertRaises((ValueError, json.JSONDecodeError)):
                website.data_table(raw)

    def test_full_body_hash_matches_steam_normalization(self):
        row = item()
        normalized = website.normalizer()
        expected = hashlib.sha256((normalized.plain(ARTICLE['name']) + '\n'
                                   + normalized.plain(ARTICLE['rssBody'])).encode()).hexdigest()
        self.assertEqual(expected, row['content_sha256'])
        self.assertEqual('publisher:536585131244', row['id'])
        self.assertEqual('official_publisher_article', row['source_type'])
        self.assertLessEqual(len(row['title'].split()) + len(row['excerpt'].split()), 24)
        self.assertNotIn('body', row)
        with self.assertRaises(ValueError):
            website.normalize_article(website.article_records(page(ARTICLE, bodies=False), NOW)[0], [], [])

    def test_exact_mirror_preserves_reviewed_steam_hash(self):
        steam = {**item(), 'id': '1234567', 'url': 'https://steamcommunity.com/x',
                 'content_sha256': 'original-steam-hash'}
        steam.pop('canonical_url')
        rows = {steam['id']: copy.deepcopy(steam)}
        target, merged = website.merge_article(rows, item(), '2026-12-11T14:00:00Z')
        self.assertTrue(merged)
        self.assertEqual(steam['id'], target)
        self.assertEqual(['1234567'], list(rows))
        self.assertEqual('original-steam-hash', rows[target]['content_sha256'])
        self.assertEqual(item()['content_sha256'], rows[target]['official_website']['content_sha256'])
        different = {**steam, 'title': 'Hotfix 2.0.1 | Coming tomorrow', 'body_sha256': 'different-preview-body'}
        self.assertFalse(website.same_article(different, item()))

    def test_existing_website_id_survives_steam_catching_up(self):
        existing = {**item(), 'first_seen_at': '2026-12-11T13:00:00Z',
                    'last_changed_at': '2026-12-11T13:00:00Z'}
        steam = {**item(), 'id': '1234567', 'content_sha256': 'steam-mirror-hash'}
        rows = {existing['id']: existing, steam['id']: steam}
        website.merge_article(rows, item(), '2026-12-11T14:00:00Z')
        self.assertEqual(['publisher:536585131244'], list(rows))
        self.assertEqual('2026-12-11T13:00:00Z', rows[existing['id']]['first_seen_at'])
        self.assertEqual('2026-12-11T13:00:00Z', rows[existing['id']]['last_changed_at'])
        self.assertEqual('steam-mirror-hash', rows[existing['id']]['alternate_sources'][0]['content_sha256'])

    def test_changed_or_unverified_mirror_keeps_independent_review_lead(self):
        steam = {**item(), 'id': '1234567', 'url': 'https://steamcommunity.com/x',
                 'body_sha256': 'older-steam-body', 'content_sha256': 'original-steam-hash'}
        steam.pop('canonical_url')
        for body_hash in ('older-steam-body', None):
            old = {**steam, 'body_sha256': body_hash}
            rows = {old['id']: old}
            target, merged = website.merge_article(rows, item(), '2026-12-11T14:00:00Z')
            self.assertFalse(merged)
            self.assertEqual('publisher:536585131244', target)
            self.assertEqual(2, len(rows))
            self.assertEqual('1234567', rows[target]['mirror_of'])
            self.assertTrue(rows[target]['possible_text_difference'])
            self.assertEqual('original-steam-hash', rows['1234567']['content_sha256'])

    def test_website_edit_is_not_hidden_behind_unchanged_steam_mirror(self):
        original = item()
        steam = {**original, 'id': '1234567', 'url': 'https://steamcommunity.com/x'}
        steam.pop('canonical_url')
        rows = {steam['id']: steam}
        website.merge_article(rows, original, '2026-12-11T13:00:00Z')
        edited = item({**ARTICLE, 'rssBody': ARTICLE['rssBody'] + '<p>A new specific regression has now been acknowledged.</p>'})
        target, merged = website.merge_article(rows, edited, '2026-12-11T14:00:00Z')
        self.assertFalse(merged)
        self.assertEqual(2, len(rows))
        self.assertTrue(rows[target]['possible_text_difference'])
        self.assertEqual('2026-12-11T13:00:00Z', rows[target]['first_seen_at'])
        self.assertEqual('2026-12-11T14:00:00Z', rows[target]['last_changed_at'])

    def test_website_edit_retires_old_equivalence_aliases(self):
        original = item()
        steam = {**original, 'id': '1234567', 'url': 'https://steamcommunity.com/x'}
        steam.pop('canonical_url')
        rows = {original['id']: original, steam['id']: steam}
        website.merge_article(rows, item(), '2026-12-11T13:00:00Z')
        self.assertEqual('1234567', rows[original['id']]['alternate_sources'][0]['id'])
        edited = item({**ARTICLE, 'rssBody': ARTICLE['rssBody'] + '<p>A new specific regression has now been acknowledged.</p>'})
        target, _ = website.merge_article(rows, edited, '2026-12-11T14:00:00Z')
        self.assertNotIn('alternate_sources', rows[target])
        self.assertEqual('1234567', rows[target]['historical_mirrors'][0]['id'])
        self.assertEqual('previously_identical_body', rows[target]['historical_mirrors'][0]['comparison_state'])

    def test_successful_collection_checks_requested_body(self):
        def fetch(url):
            return 200, url, page(ARTICLE, bodies=url != website.INDEX_URL)
        issues = [{'id': 'BUG-1', 'title': 'Rain visibility'}]
        features = [{'id': 'FEATURE-1', 'monitor_terms': ['map markers']}]
        with patch.object(website, 'fetch', fetch):
            result = website.collect(NOW, issues, features, [])
        self.assertEqual('ok', result['monitor']['state'])
        self.assertEqual('2026-12-11T14:00:00Z', result['monitor']['last_success_at'])
        self.assertEqual(['BUG-1'], result['items'][0]['candidate_issue_ids'])
        self.assertEqual(['FEATURE-1'], result['items'][0]['candidate_feature_ids'])

    def test_index_failure_preserves_last_good_items_and_success_time(self):
        old = [item()]
        with patch.object(website, 'fetch', side_effect=OSError('offline')):
            result = website.collect(NOW, [], [], old, {'last_success_at': '2026-12-10T14:00:00Z'})
        self.assertEqual(old, result['items'])
        self.assertEqual('unavailable', result['monitor']['state'])
        self.assertEqual('2026-12-10T14:00:00Z', result['monitor']['last_success_at'])
        self.assertTrue(result['warnings'])

    def test_partial_failure_keeps_last_good_article_and_marks_partial(self):
        second = {**ARTICLE, 'id': '535928951010', 'slug': 'hllv-roadmap-u2',
                  'urlPath': '/blog/hllv-roadmap-u2', 'name': 'Vietnam Roadmap',
                  'publishDate': '2026-12-10T16:40:37Z'}
        previous = item(second)
        def fetch(url):
            if url == website.INDEX_URL:
                return 200, url, page(ARTICLE, second, bodies=False)
            if url.endswith('/hllv-roadmap-u2'):
                raise TimeoutError('offline')
            return 200, url, page(ARTICLE)
        with patch.object(website, 'fetch', fetch):
            result = website.collect(NOW, [], [], [previous])
        self.assertEqual('partial', result['monitor']['state'])
        self.assertEqual(2, len(result['items']))
        self.assertEqual(previous, next(row for row in result['items'] if row['id'] == previous['id']))
        self.assertEqual(1, result['monitor']['collected_articles'])

    def test_redirect_or_metadata_only_response_never_counts_as_full_text(self):
        def fetch(url):
            return 200, url, page(ARTICLE, bodies=False)
        with patch.object(website, 'fetch', fetch):
            result = website.collect(NOW, [], [], [])
        self.assertEqual('unavailable', result['monitor']['state'])
        self.assertEqual([], result['items'])
        def redirect(url):
            if url == website.INDEX_URL:
                return 200, url, page(ARTICLE, bodies=False)
            return 200, website.INDEX_URL, page(ARTICLE)
        with patch.object(website, 'fetch', redirect):
            result = website.collect(NOW, [], [], [])
        self.assertEqual('unavailable', result['monitor']['state'])


if __name__ == '__main__':
    unittest.main()
