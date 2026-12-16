"""Collect the publisher's newest Vietnam posts when its Steam feed is delayed.

The publisher renders its article body from a JSON Nuxt data table. Parse that
table as data, select the exact published article identity, and hash its full
body with the same text normalizer as the Steam collector. No source text is
executed, no full articles are republished, and no reviewed status is changed.

``collect(now, issues, features, existing_items, previous=None)`` returns
``items`` (merged announcements), ``monitor`` (separate website freshness and
per-URL results), and ``warnings``. Previously collected items survive errors.
Only the newest six relevant English posts are checked, not the whole archive.
"""
from __future__ import annotations

import concurrent.futures
import copy
import hashlib
import importlib.util
import json
import re
from datetime import datetime, timezone
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


INDEX_URL = 'https://hellletloose.com/blog'
HOSTS = {'hellletloose.com', 'www.hellletloose.com'}
MAX_BYTES = 4_000_000
MAX_POSTS = 6
TIMEOUT_SECONDS = 18
MAX_DATA_ENTRIES = 200_000
STOP_WORDS = {'the', 'and', 'can', 'could', 'while', 'after', 'when', 'with',
              'from', 'into', 'not', 'are', 'was', 'were', 'for', 'but', 'all',
              'some', 'only', 'more', 'than', 'have', 'has', 'their', 'does',
              'did', 'now', 'without', 'over', 'get', 'one', 'new'}


def allowed(url):
    if not isinstance(url, str):
        return False
    try:
        parsed = urlsplit(url)
        port = parsed.port
    except ValueError:
        return False
    return (parsed.scheme == 'https' and parsed.hostname in HOSTS
            and not parsed.username and not parsed.password
            and port in (None, 443) and not parsed.query and not parsed.fragment
            and re.fullmatch(r'/blog(?:/[a-z0-9-]{1,160})?/?', parsed.path) is not None)


class Redirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed(newurl):
            raise ValueError('Publisher redirect outside the blog allowlist')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url):
    if not allowed(url):
        raise ValueError('Publisher URL outside the blog allowlist')
    request = Request(url, headers={
        'User-Agent': 'Mozilla/5.0 HLLV-Source-Collection/1.1',
        'Accept-Language': 'en', 'Accept': 'text/html',
    })
    with build_opener(Redirect()).open(request, timeout=TIMEOUT_SECONDS) as response:
        if not allowed(response.url):
            raise ValueError('Publisher final URL outside the blog allowlist')
        raw = response.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise ValueError('Publisher page exceeds size limit')
        if response.status != 200:
            raise ValueError('Publisher page is not available')
        return response.status, response.url, raw


@lru_cache(maxsize=1)
def normalizer():
    # The path is fixed local code. Importing it never invokes its main routine.
    spec = importlib.util.spec_from_file_location(
        'hllv_website_shared_normalizer', Path(__file__).with_name('nightly.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class NuxtData(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.active = False
        self.blocks = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == 'script' and attributes.get('id') == '__NUXT_DATA__':
            if attributes.get('type', 'application/json') != 'application/json':
                raise ValueError('Publisher data script is not JSON')
            self.blocks.append([])
            self.active = True

    def handle_data(self, data):
        if self.active:
            self.blocks[-1].append(data)

    def handle_endtag(self, tag):
        if tag == 'script':
            self.active = False


def data_table(raw):
    if not isinstance(raw, bytes) or len(raw) > MAX_BYTES:
        raise ValueError('Publisher page exceeds size limit or has invalid bytes')
    parser = NuxtData()
    parser.feed(raw.decode('utf-8', 'strict'))
    if len(parser.blocks) != 1:
        raise ValueError('Missing or ambiguous publisher JSON data')
    table = json.loads(''.join(parser.blocks[0]))
    if not isinstance(table, list) or not table or len(table) > MAX_DATA_ENTRIES:
        raise ValueError('Malformed publisher data table')
    return table


def resolve(table, reference):
    # Deliberately dereference one level only. Nuxt may contain cyclic objects;
    # we need a handful of scalar fields, never its executable application state.
    if type(reference) is not int or not 0 <= reference < len(table):
        raise ValueError('Invalid publisher data reference')
    return table[reference]


def article_records(raw, now):
    table = data_table(raw)
    posts = {}
    required = {'id', 'slug', 'urlPath', 'name', 'publishDate', 'currentState', 'language'}
    for record in table:
        if not isinstance(record, dict) or not required.issubset(record):
            continue
        fields = {key: resolve(table, record[key]) for key in required}
        if fields['currentState'] != 'PUBLISHED' or fields['language'] != 'en':
            continue
        article_id, slug, title = fields['id'], fields['slug'], fields['name']
        if not isinstance(article_id, str) or not article_id.isdigit():
            raise ValueError('Invalid publisher article ID')
        if not isinstance(slug, str) or not re.fullmatch(r'[a-z0-9-]{1,160}', slug):
            raise ValueError('Invalid publisher article slug')
        if fields['urlPath'] != '/blog/' + slug:
            raise ValueError('Publisher slug and path disagree')
        if not isinstance(title, str) or not title.strip() or len(title) > 300:
            raise ValueError('Invalid publisher article title')
        tags = []
        if 'tagIds' in record:
            for tag_ref in resolve(table, record['tagIds']):
                tag = resolve(table, tag_ref)
                if isinstance(tag, dict) and 'name' in tag:
                    tags.append(resolve(table, tag['name']))
        if not ('Vietnam' in tags or 'vietnam' in title.casefold() or slug.startswith('hllv-')):
            continue
        published = datetime.fromisoformat(fields['publishDate'].replace('Z', '+00:00'))
        if published.tzinfo is None or not 1609459200 <= published.timestamp() <= now.timestamp() + 300:
            raise ValueError('Invalid publisher publication date')
        post = {
            'id': article_id, 'slug': slug, 'title': title,
            'url': 'https://hellletloose.com/blog/' + slug,
            'published_at': published.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z'),
        }
        if 'rssBody' in record:
            body = resolve(table, record['rssBody'])
            if not isinstance(body, str):
                raise ValueError('Invalid publisher article body')
            post['body'] = body
        if article_id in posts and any(posts[article_id][k] != post[k] for k in ('slug', 'title', 'published_at')):
            raise ValueError('Conflicting publisher article identities')
        if article_id not in posts or 'body' in post:
            posts[article_id] = post
    return sorted(posts.values(), key=lambda row: row['published_at'], reverse=True)


def normalize_article(post, issues, features):
    shared = normalizer()
    title = shared.plain(post['title'])
    body = shared.plain(post.get('body', ''))
    if len(body) < 80 or len(body.split()) < 12:
        raise ValueError('Publisher article body is missing or incomplete')
    words = set(re.findall(r'[a-z]{4,}', body.casefold()))
    matches = []
    for issue in issues:
        tokens = set(re.findall(r'[a-z]{4,}', issue['title'].casefold())) - STOP_WORDS
        if len(tokens & words) >= max(2, min(4, len(tokens))):
            matches.append(issue['id'])
    limit = max(0, 24 - len(title.split()))
    return {
        'id': 'publisher:' + post['id'],
        'publisher_article_id': post['id'],
        'source_type': 'official_publisher_article',
        'publisher': 'Hell Let Loose / Team17',
        'title': title, 'url': post['url'], 'canonical_url': post['url'],
        'published_at': post['published_at'],
        'category': ('Patch / update announcement' if re.search(r'\b(patch|hotfix|update \d)', title, re.I)
                     else 'Developer / community announcement'),
        'excerpt': ' '.join(body.split()[:min(18, limit)]),
        'body_sha256': hashlib.sha256(body.encode()).hexdigest(),
        'content_sha256': hashlib.sha256((title + '\n' + body).encode()).hexdigest(),
        'candidate_issue_ids': matches,
        'candidate_feature_ids': shared.match_features(title + ' ' + body, features),
        'review_state': 'automatically_collected',
        'source_extraction': 'Published article rssBody from official page JSON; exact ID and slug matched',
    }


def canonical(url):
    if not isinstance(url, str):
        return None
    try:
        parsed = urlsplit(url)
    except ValueError:
        return None
    if parsed.hostname not in HOSTS:
        return None
    return parsed.path.rstrip('/')


def same_article(existing, candidate):
    source_urls = [existing.get('canonical_url'), existing.get('url')]
    website = existing.get('official_website', {})
    source_urls.append(website.get('url'))
    if any(canonical(url) == canonical(candidate['url']) for url in source_urls if canonical(url)):
        return True
    same_day = str(existing.get('published_at', ''))[:10] == candidate['published_at'][:10]
    if same_day and existing.get('body_sha256') and existing['body_sha256'] == candidate.get('body_sha256'):
        return True
    # An identical title and publication day is a strong mirror identity. Do not
    # collapse similar patch numbers or loosely matching titles into one source.
    title = ' '.join(str(existing.get('title', '')).casefold().split())
    expected = ' '.join(candidate['title'].casefold().split())
    return title == expected and same_day


def merge_article(items, candidate, at):
    """Merge proven identical bodies; preserve differing text as a review lead."""
    website_id = candidate['id']
    prior_website = items.get(website_id)
    mirrors = [row for row in items.values()
               if row['id'] != website_id and same_article(row, candidate)]
    proven_mirrors = [row for row in mirrors
                      if row.get('body_sha256') == candidate['body_sha256']]
    differing_mirrors = [row for row in mirrors if row not in proven_mirrors]
    if prior_website is None and proven_mirrors:
        # Identity alone cannot prove identical wording. Only merge when full
        # normalized body hashes match; retain each publisher title/hash.
        target = items[proven_mirrors[0]['id']]
        previous = target.get('official_website', {})
        target['official_website'] = {
            'id': website_id, 'publisher_article_id': candidate['publisher_article_id'],
            'title': candidate['title'], 'url': candidate['url'], 'published_at': candidate['published_at'],
            'content_sha256': candidate['content_sha256'], 'last_checked_at': at,
            'body_sha256': candidate['body_sha256'],
            'first_seen_at': previous.get('first_seen_at', at),
            'last_changed_at': (previous.get('last_changed_at', at)
                                if previous.get('content_sha256') == candidate['content_sha256'] else at),
        }
        return target['id'], True
    old = prior_website or next((row.get('official_website', {}) for row in mirrors
                                if row.get('official_website', {}).get('id') == website_id), {})
    candidate['first_seen_at'] = old.get('first_seen_at', at)
    candidate['last_changed_at'] = (old.get('last_changed_at', at)
                                    if old.get('content_sha256') == candidate['content_sha256'] else at)
    candidate['last_checked_at'] = at
    if differing_mirrors:
        candidate['mirror_of'] = differing_mirrors[0]['id']
        candidate['related_announcement_ids'] = [row['id'] for row in differing_mirrors]
        candidate['possible_text_difference'] = True
        candidate['comparison_state'] = ('body_hash_differs' if any(row.get('body_sha256') for row in differing_mirrors)
                                         else 'body_comparison_unavailable')
    # A previously published website record keeps its ID when Steam catches up.
    # Preserve every mirror's own hash so citations can still be traced.
    alternate = {row['id']: row for row in old.get('alternate_sources', [])
                 if row.get('body_sha256') == candidate['body_sha256']}
    historical = {row['id']: row for row in old.get('historical_mirrors', [])}
    for row in old.get('alternate_sources', []):
        if row.get('body_sha256') != candidate['body_sha256']:
            historical[row['id']] = {**row, 'comparison_state': 'previously_identical_body'}
    for mirror in proven_mirrors:
        alternate[mirror['id']] = {key: mirror[key] for key in
                                  ('id', 'title', 'url', 'published_at', 'content_sha256', 'body_sha256') if key in mirror}
        historical.pop(mirror['id'], None)
        items.pop(mirror['id'], None)
    if alternate:
        candidate['alternate_sources'] = list(alternate.values())
    if historical:
        candidate['historical_mirrors'] = list(historical.values())
    items[website_id] = candidate
    return website_id, bool(proven_mirrors)


def collect(now, issues, features, existing_items, previous=None):
    at = now.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z')
    prior = previous or {}
    items = {row['id']: copy.deepcopy(row) for row in existing_items}
    checks = copy.deepcopy(prior.get('checks', {}))
    monitor = {
        **prior, 'state': 'unavailable', 'last_attempt_at': at,
        'last_success_at': prior.get('last_success_at'),
        'source': 'Hell Let Loose official website', 'index_url': INDEX_URL,
        'scope': 'Newest six published English Vietnam blog articles; full article text collection, not editorial review',
        'max_articles': MAX_POSTS, 'checks': checks,
        'discovered_articles': 0, 'attempted_articles': 0,
        'collected_articles': 0, 'merged_mirrors': 0,
    }
    warnings = []
    index_check = {'checked_at': at, 'scope': 'article_discovery', 'source_available': False}
    try:
        code, final, raw = fetch(INDEX_URL)
        if urlsplit(final).path.rstrip('/') != '/blog':
            raise ValueError('Publisher index redirected to a different page')
        posts = article_records(raw, now)
        if not posts:
            raise ValueError('Publisher index has no relevant published articles')
        index_check.update(http_status=code, final_url=final, source_available=True,
                           relevant_article_count=len(posts))
        monitor['discovered_articles'] = len(posts)
    except Exception as exc:
        index_check.update(http_status=exc.code if isinstance(exc, HTTPError) else None,
                           error='Official website index unavailable or failed validation')
        checks[INDEX_URL] = index_check
        warnings.append('Official website discovery failed; previously collected announcements were retained.')
        return {'items': sorted(items.values(), key=lambda row: row['published_at'], reverse=True),
                'monitor': monitor, 'warnings': warnings}
    checks[INDEX_URL] = index_check
    selected = posts[:MAX_POSTS]
    monitor['attempted_articles'] = len(selected)

    def read_article(post):
        check = {'checked_at': at, 'scope': 'full_publisher_article', 'source_available': False,
                 'publisher_article_id': post['id'], 'published_at': post['published_at']}
        try:
            code, final, raw = fetch(post['url'])
            if canonical(final) != canonical(post['url']):
                raise ValueError('Publisher article redirected to a different article')
            candidates = article_records(raw, now)
            current = next((row for row in candidates if row['id'] == post['id'] and row['slug'] == post['slug']), None)
            if current is None:
                raise ValueError('Publisher page does not contain the requested article')
            item = normalize_article(current, issues, features)
            check.update(http_status=code, final_url=final, source_available=True,
                         content_sha256=item['content_sha256'], title=item['title'],
                         source_extraction=item['source_extraction'])
            return post['url'], check, item
        except Exception as exc:
            check.update(http_status=exc.code if isinstance(exc, HTTPError) else None,
                         error='Full publisher article unavailable or failed identity/text validation')
            return post['url'], check, None

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for url, check, item in pool.map(read_article, selected):
            checks[url] = check
            if item is None:
                continue
            _, merged = merge_article(items, item, at)
            monitor['collected_articles'] += 1
            monitor['merged_mirrors'] += int(merged)
    successes = monitor['collected_articles']
    if successes:
        monitor['last_success_at'] = at
        monitor['newest_published_at'] = max(
            check['published_at'] for url, check in checks.items()
            if url != INDEX_URL and check.get('source_available') and check.get('checked_at') == at)
    if successes == len(selected):
        monitor['state'] = 'ok'
        monitor['last_complete_at'] = at
    else:
        monitor['state'] = 'partial' if successes else 'unavailable'
        warnings.append('Some official website articles could not be read in full; previously collected announcements were retained.')
    return {'items': sorted(items.values(), key=lambda row: row['published_at'], reverse=True),
            'monitor': monitor, 'warnings': warnings}
