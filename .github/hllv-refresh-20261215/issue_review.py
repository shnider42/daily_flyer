"""Apply the December 15 editorial review once to the December 11 ledger.

Pass the saved publisher article HTML and Steam GetNewsForApp JSON. The two
posts announce the same release with different text. Verify both full inputs
before changing evidence. This migration does not publish static files.
"""
import argparse
import copy
from datetime import datetime, timezone
import importlib.util
import json
from pathlib import Path

ROOT = Path('hllv_tracker')
DAY = '2026-12-15'
REVIEW = DAY + '-hotfix-issue-review'
URL = 'https://hellletloose.com/blog/hllv-hotfix-2-0-2'


def sources(article_html, steam_json, now):
    spec = importlib.util.spec_from_file_location(
        'official_website', Path(__file__).parents[1] / 'hllv-ux-20261012/official_website.py')
    website = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(website)
    articles = website.article_records(article_html.read_bytes(), now)
    [post] = [item for item in articles if item['url'] == URL]
    web = website.normalize_article(post, [], [])
    posts = website.normalizer().normalize(steam_json.read_bytes(), now, [])
    [steam] = [item for item in posts if item['id'] == '1851729137133045']
    if (web['id'] != 'publisher:539328748730'
            or web['published_at'] != '2026-12-15T09:57:30Z'
            or web['content_sha256'] != '25f7c64a59404845d9ae492ae28a026e9be320c7cc88e0ef747c1ab785e93955'
            or steam['published_at'] != '2026-12-15T11:00:42Z'
            or steam['content_sha256'] != '374ab44fc0b06ae57a18c8d5794c0b5a808234dcad6945a11fde5b17f8716f47'):
        raise ValueError('Publisher text or identity changed. Review both versions before applying.')

    def source(post, **metadata):
        return dict(type='patch notes', publisher='Hell Let Loose / Team17',
                    title=post['title'], url=post['url'], date=DAY,
                    source_published_at=post['published_at'], source_reviewed_at=DAY,
                    source_reviewed_via=post['url'], feed_id=post['id'],
                    content_sha256=post['content_sha256'],
                    content_hash_method='SHA-256 of collector-normalized title, newline and full body',
                    **metadata)

    return (source(web, source_type=web['source_type'], publisher_article_id=web['publisher_article_id']),
            source(steam, source_type='steam_community_announcements', announcement_id=steam['id']))


def review(data, web, steam, at):
    if data['review_release'] != '2026-12-11-hotfix-issue-review' or data['patch_notes'][0]['id'] != 'hotfix-2-0-1':
        raise ValueError('This review requires the December 11 baseline.')
    issues = {i['id']: i for i in data['issues']}
    changed = []

    def update(key, section, claim, **fields):
        issue = issues[key]
        fields.update(last_reviewed=DAY, last_updated=DAY)
        previous = {k: copy.deepcopy(issue.get(k)) for k in fields}
        issue.setdefault('editorial_history', []).append(dict(
            date=DAY, reason='Hotfix 2.0.2 release review', previous=previous))
        issue.update(fields)
        issue['known'].append('December 15 — ' + claim)
        issue['sources'].append(dict(web, source_locator=section, claim=claim))
        issue['timeline'].append(dict(date=DAY, event='Hotfix 2.0.2 released', detail=claim, source_url=URL))
        changed.append(key)

    update('HLLV-003', 'PS5 Stability',
           'Hotfix 2.0.2 fixes a PS5 audio fault that could lead to a freeze or crash.',
           bottom_line='Hotfix 2.0.2 fixes a PS5 crash that could follow audio breakup. Other crash reports on PS5, Xbox and PC remain under separate review.',
           status_label='PS5 audio fix released · monitoring',
           official_position='The publisher identifies one PS5 audio fault. The release notes leave the extent of recovery for memory-related crashes open.',
           fix_short='PS5 audio fix in 2.0.2',
           known=issues['HLLV-003']['known'][:-1] + ['On December 11 the publisher targeted PS5 audio and memory crashes for the next hotfix.'])
    update('HLLV-059', 'Quick Deploy & Community Servers',
           'Quick Deploy temporarily includes Community Servers. Its new warning explains that players can be kicked if they fail to meet server requirements.',
           bottom_line='Quick Deploy now includes Community Servers. The publisher has yet to confirm a fix for the separate 200-result limit in the server browser.',
           official_position='The publisher is working with server owners on a longer-term solution for Quick Deploy. The notes do not mention a change to the EOS browser limit.',
           known=issues['HLLV-059']['known'][:-1] + ['On December 11 the publisher announced plans to include Community Servers in Quick Deploy.'],
           unknown=['How many previously missing servers players can now discover.', 'Whether the planned workaround for the EOS search limit has shipped.'])
    update('HLLV-144', 'Helicopter Visual Effects',
           'Hotfix 2.0.2 adjusts how quickly helicopter explosion effects play and when they appear.',
           bottom_line='Update 2.0 restored missing helicopter explosion effects for players who missed the crash. Hotfix 2.0.2 adjusts the timing and speed of those effects.',
           status_label='Visual fixes through 2.0.2',
           official_position='The December 15 notes describe a visual change only. They give no indication of changes to damage or wreck behavior.',
           fix_short='2.0 visibility · 2.0.2 timing')
    update('HLLV-157', 'PS5 Stability',
           'Hotfix 2.0.2 fixes an audio fault on PS5 that could cause sound to break up before the game froze or closed.',
           title='PS5 audio breakup and memory-related crashes',
           kind='partially addressed stability issue', status_key='partial',
           status_label='Audio fix released · memory scope open',
           bottom_line='Hotfix 2.0.2 fixes a PS5 freeze or crash that followed audio breakup. The notes do not confirm a fix for all memory-related crashes.',
           symptom='On PS5 the sound could break up before the game froze or closed unexpectedly.',
           official_position='The December 11 plan covered audio and memory. The December 15 release confirms the specific audio-system fix without establishing which memory-related reports it resolves.',
           known=['On December 11 the publisher announced work on PS5 audio and memory crashes.'],
           unknown=['Which earlier memory-related incidents share this audio fault.', 'How often players still encounter the sequence after installing 2.0.2.'],
           official_short='PS5 audio fault confirmed', fix_short='Audio fix in 2.0.2',
           cause_short='Audio system in this case')
    update('HLLV-158', 'Hard Capture Points',
           'Hotfix 2.0.2 fixes Hard Capture Points that could disappear from the Tactical Map or behave incorrectly on the six original maps.',
           title='Hard Capture Points missing or behaving incorrectly',
           kind='release-documented defect', status_key='shipped',
           status_label='Fix released in Hotfix 2.0.2',
           bottom_line='Hotfix 2.0.2 fixes missing or malfunctioning Hard Capture Points on the six original maps.',
           scope=['Six original maps', 'Hard Caps', 'Tactical Map'],
           symptom='Hard Capture Points could be absent from the Tactical Map or behave incorrectly during a match.',
           official_position='The publisher confirms the fix across the original six maps. Its announcement makes no claim about Khe Sanh.',
           known=['On December 11 the publisher acknowledged missing Hard Caps on the original maps.'],
           unknown=['The trigger and technical cause of the defect.', 'Independent gameplay verification on each map.'],
           official_short='Release documented', fix_short='Hotfix 2.0.2')

    prior = data['patch_notes'][0]
    prior['editorial_clarification'] = dict(
        date=DAY, reason='The December 15 release supersedes the December 11 preview of 2.0.2.',
        source_url=URL, previous_caution=prior['caution'], previous_review_basis=prior['review_basis'])
    prior['caution'] = ('The PS5 audio fix, Quick Deploy change and Hard Cap repairs previewed here shipped separately in Hotfix 2.0.2. '
                        'Broader Frame Generation, missing DLSS menu, EOS search and crash reports remain open.')
    prior['review_basis'] = 'The December 11 publisher article confirms all-platform availability and lists the next hotfix separately.'
    roadmap = next(row for row in data['developer_updates'] if row['id'] == 'roadmap-u2-20261210')
    roadmap['editorial_clarification'] = dict(
        date=DAY, source_url=URL, reason='Both follow-up announcements are now available.',
        previous_highlight=roadmap['highlights'][-1])
    roadmap['highlights'][-1] = ('The two hotfixes discussed here have since shipped. See Hotfix 2.0.1 (December 11) and Hotfix 2.0.2 (December 15) for the confirmed changes.')
    data['patch_notes'].insert(0, dict(
        id='hotfix-2-0-2', title='Hotfix 2.0.2', date=DAY, date_label='Live announcement',
        scope='All platforms · audio crash fix specific to PS5',
        headline='Quick Deploy adds Community Servers alongside fixes for Hard Caps and a PS5 audio crash.',
        highlights=[
            'Quick Deploy can now place you on a Community Server. A new warning explains that the server can kick you if you do not meet its requirements.',
            'The six original maps have a fix for Hard Capture Points that disappeared from the Tactical Map or behaved incorrectly.',
            'On PS5 the publisher fixed an audio fault that could cause a freeze or crash after the sound broke up.',
            'Helicopter explosion effects have revised timing and playback speed.'],
        caution='Community Server matching is temporary while the team works with server owners. The notes leave the browser search limit and broader PS5 memory issues open.',
        source_url=URL, source_title=web['title'], source_reviewed_via=steam['url'],
        source_published_at=web['source_published_at'], source_type=web['source_type'],
        publisher_article_id=web['publisher_article_id'], feed_id=web['feed_id'],
        content_sha256=web['content_sha256'], steam_announcement_id=steam['announcement_id'],
        steam_content_sha256=steam['content_sha256'],
        related_issues=['HLLV-157', 'HLLV-158', 'HLLV-059', 'HLLV-144', 'HLLV-003'],
        review_basis='The publisher’s blog and Steam announcement agree on all four changes and confirm the release on all platforms.',
        reviewed_at=DAY))
    data.update(generated_at=DAY, page_updated_at=at, review_release=REVIEW,
                latest_change=dict(date=DAY, label='Hotfix 2.0.2 is live on all platforms', url=URL,
                    summary='Quick Deploy now includes Community Servers. The update corrects missing Hard Caps on the original six maps, fixes a PS5 audio crash and adjusts helicopter explosion effects.'),
                review_notes='The December 15 publisher and Steam posts agree on all four changes. The five related issue records retain earlier evidence. No independent gameplay testing was performed.',
                patch_notes_reviewed_at=DAY,
                patch_notes_review_scope='Hotfix 2.0.2 went live on December 15. Update 3.0 remains on the roadmap for early 2027, with no exact date confirmed.')
    report = dict(review_release=REVIEW, reviewed_at=DAY, page_updated_at=at,
        base_commit='689ac7f1f8dd363499839663972d29a4efaa6df5',
        latest_verified_release=dict(title='Hotfix 2.0.2', date=DAY, source_url=URL),
        sources=[web, steam], updated_issues=changed, new_issues=[],
        issue_count_before=len(issues), issue_count=len(issues), release_count=len(data['patch_notes']),
        archive_clarifications=[prior['id'], roadmap['id']],
        comparison='The two publisher posts differ in title, introduction and references to 2.0.1. The four changes agree. This is one release.',
        independent_gameplay_testing=False,
        release_scope='All platforms. The audio fault relates to PS5 and the Hard Capture Point fix covers the six launch maps.',
        limitations=['Broader PS5 memory issues remain unconfirmed.', 'Quick Deploy is temporary and the EOS search cap remains separate.', 'Helicopter changes cover visual timing only.'])
    data['review_history'].append(dict(date=DAY, **report))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('article_html', type=Path)
    parser.add_argument('steam_json', type=Path)
    args = parser.parse_args()
    now = datetime.now(timezone.utc)
    path = ROOT / 'data/issues.json'
    raw = path.read_bytes()
    data = json.loads(raw)
    web, steam = sources(args.article_html, args.steam_json, now)
    report = review(data, web, steam, now.isoformat(timespec='seconds').replace('+00:00', 'Z'))
    if path.read_bytes() != raw:
        raise ValueError('Issue ledger changed during review.')
    for target, document in [(path, data), (ROOT / 'reviews' / (REVIEW + '.json'), report)]:
        target.write_text(json.dumps(document, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
