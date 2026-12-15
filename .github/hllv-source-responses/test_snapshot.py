"""Check the published monitoring snapshot without replacing it with a new crawl."""
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re

from collector import REGISTRY, targets
from content_review import apply

root = Path('hllv_tracker')
feed = json.loads((root / 'official-feed.json').read_text())
ledger = json.loads((root / 'data/issues.json').read_text())
monitor = feed['response_monitor']
discovery = monitor['discovery']
accounts = json.loads(REGISTRY.read_text())['accounts']
registry = {a['steam_id']: a for a in accounts}
assert len(registry) == len(accounts)
for key, account in registry.items():
    assert re.fullmatch(r'\d{17}', key) and account['basis'].strip()
    assert datetime.fromisoformat(account['verified_at'].replace('Z', '+00:00')) < datetime.fromisoformat(account['review_due_at'].replace('Z', '+00:00'))

expected = {t['url']: set(t['tracked_issue_ids']) for t in targets(ledger['issues'])}
assert {t['url']: set(t['tracked_issue_ids']) for t in monitor['threads']} == expected
assert not expected.keys() & {t['url'] for t in discovery['threads']}
assert monitor['threads_total'] == len(expected) == len(monitor['threads'])
assert monitor['threads_complete'] == sum(t['state'] == 'complete' for t in monitor['threads'])
assert monitor['verified_responses_retained'] == sum(len(t['replies']) for t in monitor['threads'])
for section in (monitor, discovery):
    saved = json.dumps(section, sort_keys=True)
    apply(section)
    assert saved == json.dumps(section, sort_keys=True), 'Review holds differ from the published feed'
    for thread in section['threads']:
        for reply in thread['replies']:
            assert '_text' not in reply
            if reply.get('observed_this_run'):
                assert reply['steam_id'] in registry, reply['id']
            if reply.get('content_review'):
                assert 'excerpt' not in reply, reply['id']

# The one-time installer used an earlier response UI without discovery.
script = Path('.github/hllv-source-discovery/responses.js').read_bytes()
name = 'assets/source-responses-' + hashlib.sha256(script).hexdigest()[:16] + '.js'
assert (root / name).read_bytes() == script
assert name in (root / 'index.html').read_text()
print('Verified saved staff coverage, review holds, attribution and published response module.')
