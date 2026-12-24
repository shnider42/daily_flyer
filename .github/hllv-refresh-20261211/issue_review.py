"""Reviewed Hotfix 2.0.1 issue claims. Run once with verified primary-source files.

This is a deliberate editorial migration, not an automatic status classifier.
It does not publish assets, modify the archive, or touch community account data.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import importlib.util
import json
from datetime import datetime, timezone
from pathlib import Path

DAY = '2026-12-11'
RELEASE = '2026-12-11-hotfix-issue-review'
HOTFIX_URL = 'https://hellletloose.com/blog/hllv-hotfix-2-0-1'
ROADMAP_URL = 'https://hellletloose.com/blog/hllv-roadmap-u2'
EXPECTED_HOTFIX_HASH = '201e9a6f70eb714251cc2d382318da26b656eccb92de8f302af282141fad73c1'
ROOT = Path('hllv_tracker')


def run(source_dir):
    path = ROOT / 'data/issues.json'
    data = json.loads(path.read_text())
    if data.get('review_release') == RELEASE:
        raise SystemExit('This review is already applied; no data changed.')
    assert data['review_release'] == '2026-12-08-update-2-review'
    before = copy.deepcopy(data)
    spec = importlib.util.spec_from_file_location('collector', '.github/hllv-ux-20261012/nightly.py')
    normalizer = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(normalizer)
    hotfix = json.loads((source_dir / 'hotfix-2-0-1.json').read_text())
    roadmap = json.loads((source_dir / 'roadmap-20261210-steam.json').read_text())
    digest = hashlib.sha256((normalizer.plain(hotfix['name']) + '\n' + normalizer.plain(hotfix['rssBody'])).encode()).hexdigest()
    assert hotfix['slug'] == 'hllv-hotfix-2-0-1'
    assert hotfix['currentState'] == 'PUBLISHED'
    assert hotfix['publishDate'] == '2026-12-11T10:17:25Z'
    assert digest == EXPECTED_HOTFIX_HASH, 'Official article changed; re-review before applying.'
    assert 'now live on all platforms' in normalizer.plain(hotfix['rssBody']).lower()
    assert str(roadmap['gid']) == '1851729137115339'
    assert roadmap['feedname'] == 'steam_community_announcements'
    roadmap_hash = hashlib.sha256((normalizer.plain(roadmap['title']) + '\n' + normalizer.plain(roadmap['contents'])).encode()).hexdigest()
    at = datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')
    source = dict(type='patch notes', publisher='Hell Let Loose / Team17',
                  title=hotfix['name'], url=HOTFIX_URL, date=DAY,
                  source_published_at=hotfix['publishDate'], source_reviewed_at=DAY,
                  source_reviewed_via=HOTFIX_URL,
                  source_locator='Exact article rssBody from publisher page embedded data',
                  publisher_article_id=str(hotfix['id']), feed_id='publisher:' + str(hotfix['id']), source_type='official_publisher_article',
                  content_sha256=digest,
                  content_hash_method='SHA-256 of collector-normalized title, newline, and full article body')
    roadmap_source = dict(type='plan', publisher='Hell Let Loose / Team17',
                          title=roadmap['title'], url=ROADMAP_URL, date='2026-12-10',
                          source_published_at=datetime.fromtimestamp(roadmap['date'], timezone.utc).isoformat().replace('+00:00', 'Z'),
                          source_reviewed_at=DAY, source_reviewed_via=roadmap['url'],
                          announcement_id=str(roadmap['gid']), content_sha256=roadmap_hash)
    issues = {i['id']: i for i in data['issues']}
    changed, added = [], []

    def update(key, section, claim, plan=False, **fields):
        issue = issues[key]
        previous = {k: copy.deepcopy(issue.get(k)) for k in fields}
        previous.update(last_reviewed=issue.get('last_reviewed'), last_updated=issue['last_updated'])
        issue.setdefault('editorial_history', []).append(dict(date=DAY,
            reason='Hotfix 2.0.1 review; earlier evidence and assessments retained.', previous=previous))
        issue.update(fields, last_reviewed=DAY, last_updated=max(issue['last_updated'], DAY))
        issue['sources'].append(dict(source, type='plan' if plan else 'patch notes', source_locator=section, claim=claim))
        issue['timeline'].append(dict(date=DAY, event='Hotfix 2.0.2 target reviewed' if plan else 'Hotfix 2.0.1 release reviewed', detail=claim, source_url=HOTFIX_URL))
        issue.setdefault('known', []).append('December 11: ' + claim)
        changed.append(key)

    update('HLLV-003', 'Next Up: Hotfix 2.0.2 / PS5 Stability',
        'The publisher targets PS5 crashes associated with memory and audio for Hotfix 2.0.2 early next week. This is a future target, not a 2.0.1 fix or an explanation for every crash.', plan=True,
        bottom_line='Earlier scoped crash fixes remain recorded. PS5 audio/memory crashes are still targeted for Hotfix 2.0.2 early in the week of December 14; a release and independent recovery are not yet established.',
        status_label='Earlier improvements; PS5 follow-up planned',
        official_position='The December 10 roadmap and December 11 release post explicitly leave PS5 audio/memory stability work for the next hotfix. Other PC, console, EAC and tank-related reports retain their separate evidence.',
        fix_short='PS5 follow-up targets 2.0.2')
    issues['HLLV-003']['sources'].append(dict(roadmap_source, source_locator='Hotfix 2.0.1 | Coming 11 December',
        claim='The December 10 publisher update leaves the PS5 audio-cutout/memory-crash issue in continuing work and aims for a further hotfix early the following week.'))

    update('HLLV-004', 'Other Fixes & Improvements / bullet collision',
        'Hotfix 2.0.1 corrects bullet collision extending beyond several object models on the launch maps. The objects are not enumerated; wider penetration behavior and all older reports are not closed.',
        bottom_line='Hotfix 2.0.1 adds launch-map fixes for bullet collision outside visible object models. Exact correspondence to every older fence, furniture or penetration report remains unverified.',
        fix_short='Selected collision fixes through 2.0.1',
        official_position='This release documents asset-specific collision repairs. It does not announce completion of the broader calibre-and-material penetration investigation discussed previously.')
    update('HLLV-006', 'Other Fixes & Improvements / lighting',
        'The release improves lighting consistency between graphics settings and platforms; it provides no universal performance result or new Xbox FSR release.',
        bottom_line='Hotfix 2.0.1 improves lighting consistency across platforms and settings. Earlier console reconstruction features and Series S graphics modes remain distinct; universal visual or performance recovery is not established.',
        fix_short='Scoped visual work through 2.0.1')
    update('HLLV-057', 'Other Fixes & Improvements / Khe Sanh layout and vegetation',
        'The hotfix restores missing vegetation in one small Khe Sanh area and corrects its layout. This local repair does not establish that every distance, blur or disappearing-cover report is resolved.',
        bottom_line='Hotfix 2.0.1 repairs a small Khe Sanh area with missing vegetation, following the broader 2.0 visual improvements. General foliage blur, LOD and disappearing-cover recovery remains unverified.',
        fix_short='Local vegetation repair in 2.0.1')
    update('HLLV-059', 'Next Up: Hotfix 2.0.2 / Quick Deploy',
        'Community Server support for Quick Deploy is planned for Hotfix 2.0.2. This does not confirm removal of the separately documented EOS search-result limit.', plan=True,
        bottom_line='Quick Deploy support for Community Servers is now targeted for Hotfix 2.0.2. The older EOS search-result-cap workaround still has no explicit release confirmation in these notes.',
        official_position='Quick Deploy matching and the server browser result cap are distinct. The early-next-week 2.0.2 target is a plan; missing-server reports are not closed by it.',
        fix_short='EOS cap fix still unconfirmed')
    update('HLLV-060', 'Other Fixes & Improvements / DLSS startup edge case',
        'Hotfix 2.0.1 fixes a DLSS initialisation edge case at game startup. The release does not identify NVIDIA Frame Generation reactivation as the fixed behavior.',
        bottom_line='Hotfix 2.0.1 adds a DLSS startup correction. The separately tracked Frame Generation reapplication defect still has no explicit matching release confirmation.',
        official_position='The new startup edge case and 2.0 reconstruction fix must remain separate from Frame Generation reactivation. No independent outcome test or universal NVIDIA settings recovery is recorded.',
        fix_short='DLSS startup fix; FG scope unconfirmed')
    update('HLLV-076', 'Other Fixes & Improvements / DLSS startup edge case',
        'The hotfix fixes an edge case preventing DLSS initialisation at startup. It does not specify all missing-menu configurations or establish recovery for the December 7 Support report.',
        bottom_line='Hotfix 2.0.1 fixes a DLSS startup edge case. Its correspondence to every missing-options or hybrid-laptop report is not established; the earlier Support evidence remains available.',
        status_label='Startup fix documented; menu scope unverified',
        official_position='A new release statement supersedes an investigation-only view of DLSS startup generally, but does not identify all missing-menu cases. Independent testing and a universal workaround remain unrecorded.',
        fix_short='2.0.1 startup fix; menu cases unverified')
    update('HLLV-084', 'Other Fixes & Improvements / DLSS startup edge case (scope comparison)',
        'The DLSS initialisation fix is not a stated general video-settings persistence fix.',
        bottom_line='Hotfix 2.0.1 adds a DLSS startup correction. General video settings failing to persist across restarts remain unconfirmed as resolved.',
        official_position='Startup activation and saved settings are separate behaviors. Neither the 2.0 nor 2.0.1 text establishes that this broad persistence report has a matching released fix.')
    update('HLLV-105', 'Other Fixes & Improvements / Tactical Map marker and D-pad spawn navigation',
        'The release fixes marker placement disabling D-pad navigation of the deployment spawn list, recorded separately as HLLV-153. This is not proof that every earlier overlapping-icon placement report is resolved.',
        bottom_line='Hotfix 2.0.1 fixes a separate marker-triggered spawn-list navigation failure. Earlier marker placement and occlusion corrections remain recorded; this report is not universally closed.',
        fix_short='Related navigation fix in 2.0.1')
    update('HLLV-125', 'Other Fixes & Improvements / DLSS startup edge case',
        'An additional edge case that prevents DLSS initialisation at game startup is fixed in 2.0.1, following the 2.0 reconstruction correction.',
        bottom_line='Update 2.0 fixed reconstruction activation at boot; Hotfix 2.0.1 adds a DLSS initialisation edge-case correction. Missing-menu reports and Frame Generation remain separately scoped.',
        official_position='The publisher explicitly documents both released startup changes. This establishes release evidence, not independent recovery for every DLSS/FSR configuration.',
        status_label='Startup fixes through Hotfix 2.0.1', fix_short='Update 2.0 and Hotfix 2.0.1')
    update('HLLV-146', 'Other Fixes & Improvements / Epic Games Store executable (scope comparison)',
        'The hotfix mentions an Epic Games Store client-executable correction without describing the mechanism. It does not identify the Windows Smart App Control report or confirm a signing cause.',
        bottom_line='Hotfix 2.0.1 includes an unspecified Epic Games Store executable correction. No source connects it to this Windows Smart App Control report; a matching fix and signing diagnosis remain unconfirmed.',
        official_position='The original Support report and its uncertainty remain intact. Storefront, executable signing and Windows security behavior must not be treated as equivalent without explicit evidence.')

    def add(number, title, category, scope, section, claim, *, plan=False, extra_sources=(), unknown=None, kind=None):
        key = f'HLLV-{number:03}'
        assert key not in issues
        record = dict(id=key, title=title, category=category,
            kind=kind or ('officially acknowledged issue with future fix target' if plan else 'release-documented defect'),
            status_key='investigating' if plan else 'shipped',
            status_label='Hotfix 2.0.2 planned; not released' if plan else 'Change released in Hotfix 2.0.1',
            bottom_line=claim, scope=scope, symptom=title, official_position=claim,
            known=[claim], unknown=unknown or ['Independent gameplay verification is not recorded.', 'Similar symptoms outside the stated scope require their own evidence.'],
            official_short='Developer target announced' if plan else 'Release documented',
            fix_short='2.0.2 target: early week of Dec 14' if plan else 'Hotfix 2.0.1',
            cause_short='Mechanism not established by the notes', last_updated=DAY,
            last_reviewed=DAY, workaround=None,
            timeline=[dict(date=DAY, event='Future hotfix target reviewed' if plan else 'Released correction reviewed', detail=claim, source_url=HOTFIX_URL)],
            sources=[dict(source, type='plan' if plan else 'patch notes', source_locator=section, claim=claim), *extra_sources])
        data['issues'].append(record)
        issues[key] = record
        added.append(key)

    add(148, 'Khe Sanh rain droplets obstruct the central aiming view', 'graphics',
        ['Khe Sanh', 'Heavy rain / central screen overlay'], 'Khe Sanh Rain',
        'Hotfix 2.0.1 reduces central-screen rain-droplet obstruction to improve aiming visibility during heavy rain. The notes describe a visual adjustment, not a change to the map weather system.',
        kind='release-documented visibility adjustment')
    add(149, 'Vehicle Removal leaves path indicators on screen', 'ui',
        ['Commander', 'Vehicle Removal Order'], 'Commander Orders',
        'Hotfix 2.0.1 removes path indicators that remained on screen after Vehicle Removal. Other Commander marker or order failures remain separately tracked.')
    add(150, 'Offensive attackers can see the enemy Reinforce order', 'gameplay',
        ['Offensive mode', 'Attacking Commander'], 'Commander Orders',
        'Hotfix 2.0.1 prevents the attacking Commander in Offensive from seeing the enemy reinforcement order. The correction is specific to that information leak.')
    add(151, 'Commander Order previews are unclear at low graphics settings', 'graphics',
        ['Commander Orders', 'Tactical Map / low graphics settings'], 'Commander Orders',
        'Hotfix 2.0.1 improves Tactical Map previews for Commander Orders at low graphics settings. The publisher does not enumerate every affected preview or setting.',
        kind='release-documented preview improvement')
    add(152, 'Existing achievements fail to progress on Khe Sanh', 'progression',
        ['Khe Sanh', 'Existing Trophies and Achievements'], 'Other Fixes & Improvements',
        'Hotfix 2.0.1 corrects existing trophies and achievements failing to progress or unlock on Khe Sanh. General XP, tutorial completion and all progression reports are not covered by this claim.')
    add(153, 'Map marker placement blocks D-pad spawn-list navigation', 'controls',
        ['Tactical Map', 'Deployment / gamepad D-pad'], 'Other Fixes & Improvements',
        'Hotfix 2.0.1 fixes a case where placing a Tactical Map marker disabled D-pad navigation through the deployment spawn list. This is distinct from marker placement being blocked by overlapping icons.')
    add(154, 'Emergency Garrison drop exposes its blueprint to enemies', 'gameplay',
        ['Emergency Garrison', 'Enemy visibility during drop'], 'Other Fixes & Improvements',
        'Hotfix 2.0.1 hides the white Emergency Garrison deployment blueprint from enemy players. It does not claim that all information about the drop becomes hidden.')
    add(155, 'Emergency Garrison landing traps a player', 'map-collision',
        ['Emergency Garrison', 'Player beneath landing structure'], 'Other Fixes & Improvements',
        'Hotfix 2.0.1 prevents players becoming stuck when an Emergency Garrison lands on them. Unrelated spawn-inside-geometry reports remain separate.')
    add(156, 'Epic Games Store client executable has an unspecified defect', 'stability',
        ['PC', 'Epic Games Store client executable'], 'Other Fixes & Improvements',
        'Hotfix 2.0.1 lists a correction to the Epic Games Store client executable without describing symptoms or mechanism. No connection to Smart App Control, executable signing or EAC is established.',
        unknown=['The publisher does not identify the executable defect or affected launch behavior.', 'Correspondence to any particular player report and independent recovery remain unverified.'])
    add(157, 'PS5 audio loss and memory-related crashes remain under investigation', 'stability',
        ['PS5', 'Memory usage / audio-related crashes'], 'Next Up: Hotfix 2.0.2 / PS5 Stability',
        'PS5 memory/audio crash work is planned for Hotfix 2.0.2 early in the week of December 14. The December 11 notes explicitly leave it outside the released 2.0.1 fixes.', plan=True,
        extra_sources=[dict(roadmap_source, source_locator='Hotfix 2.0.1 | Coming 11 December',
            claim='The December 10 roadmap leaves PS5 audio cutouts and memory crashes in ongoing work for a further hotfix early the following week.')],
        unknown=['The exact release date and a completed 2.0.2 rollout are not confirmed.', 'Independent recovery and correspondence to every PS5 audio or crash report remain unverified.'])
    add(158, 'Hard Caps do not always appear on original maps', 'gameplay',
        ['Original launch maps', 'Hard Caps'], 'Next Up: Hotfix 2.0.2 / Hard Caps',
        'The publisher acknowledges Hard Caps sometimes missing on the original maps and targets Hotfix 2.0.2 early in the week of December 14. This correction has not been announced as released.', plan=True,
        unknown=['The exact affected maps, conditions and cause are not enumerated.', 'A released correction and independent gameplay verification are not recorded.'])

    data['generated_at'] = DAY
    data['page_updated_at'] = at
    data['review_release'] = RELEASE
    data['latest_change'] = dict(date=DAY, label='Hotfix 2.0.1 released; 2.0.2 remains planned', url=HOTFIX_URL,
        summary='The December 11 hotfix is reviewed across the tracker. Specific rain, Commander, progression, deployment, DLSS and collision changes are released; PS5 memory/audio stability, Quick Deploy Community Servers and missing Hard Caps remain 2.0.2 targets.')
    data['review_notes'] = 'December 11: the complete official Hotfix 2.0.1 article and December 10 roadmap were reviewed. Specific released changes and the future 2.0.2 section remain separate; previous sources, timeline entries and unrelated evidence dates are retained. Selected issue coverage, not independent gameplay testing or a complete reread of all historical reports.'
    report = dict(review_release=RELEASE, reviewed_at=DAY, page_updated_at=at,
        base_commit='213c688eeae69f8e7e5bc0ec701bec30b4ddc87a',
        latest_verified_release=dict(title='Hotfix 2.0.1', date=DAY),
        sources=[source, roadmap_source], updated_issues=changed, new_issues=added,
        issue_count_before=len(before['issues']), issue_count=len(data['issues']),
        independent_gameplay_testing=False,
        release_scope='Official article says 2.0.1 is live on all platforms. Its final section describes 2.0.2 as future work, not released fixes.',
        limitations=['The official Steam feed had not yet listed 2.0.1 when the website article was reviewed; the published full website article supplies release evidence.',
                     'No complete reread of every historical forum post, video or player report.',
                     'No blanket closure of DLSS missing-menu cases, Frame Generation, EOS search limits, crashes, Smart App Control, foliage or collision reports.',
                     'Cosmetic and smaller audio details remain in the release archive; this issue ledger is selected coverage.',
                     'The early week of December 14 is a translation of the December 11 publisher target of early next week, not a promised calendar date.'],
        preserved=dict(previous_issue_sources=True, previous_timeline_events=True, unrelated_issue_records=True,
                       patch_archive_by_this_migration=True, private_accounts_submissions_votes=True))
    data.setdefault('review_history', []).append(dict(date=DAY, **report))
    for old in before['issues']:
        new = issues[old['id']]
        if old['id'] not in changed:
            assert new == old, old['id']
        for field in ('sources', 'timeline', 'known', 'unknown'):
            assert new.get(field, [])[:len(old.get(field, []))] == old.get(field, []), (old['id'], field)
    assert data['patch_notes'] == before['patch_notes']
    assert data['developer_updates'] == before['developer_updates']
    assert len(data['issues']) == len(issues) == 158
    assert issues['HLLV-157']['status_key'] != 'shipped' and issues['HLLV-158']['status_key'] != 'shipped'
    for key in ('HLLV-060', 'HLLV-076', 'HLLV-084', 'HLLV-146', 'HLLV-059'):
        assert issues[key]['status_key'] != 'shipped', key
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    report_path = ROOT / 'reviews' / (RELEASE + '.json')
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(dict(updated=len(changed), added=len(added), total=len(issues), report=str(report_path), page_updated_at=at)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-dir', type=Path, required=True)
    run(parser.parse_args().source_dir)
