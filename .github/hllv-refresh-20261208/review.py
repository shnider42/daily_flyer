"""Apply the reviewed December 8 release/source assessment, never classify a feed.

Inputs are the full public Steam publisher JSON and the separately checked public
Support replies. Their identities and hashes are verified before any write.
"""
from pathlib import Path
from datetime import datetime, timezone
import copy
import hashlib
import importlib.util
import json
import subprocess
import sys

ROOT = Path('hllv_tracker')
DAY = '2026-12-08'
RELEASE_DAY = '2026-12-07'
REVIEW = '2026-12-08-update-2-review'
BASE = 'ee168ac617fcf58df5c2b63470742f0526764229'
GID = '1851095567586974'
URL = 'https://hellletloose.com/blog/hllv-update-2'
EXPECTED_HASH = '15ee53777e25fb4dd07fcf224963d16a4f25152136dc1ab938ffc29b8c3256cf'


def refine_current_coverage(data):
    """Retire obsolete present-tense summaries while retaining dated history."""
    rows = {i['id']: i for i in data['issues']}
    changes = {
        'HLLV-003': dict(unknown=[
            'Remaining crash causes are not fully enumerated.',
            'A fix for one crash does not establish the cause of another report.',
            'Independent post-hotfix verification is not recorded.',
            'Independent gameplay verification of the Patch 1.6 outcome is not recorded.',
            'Whether the tank-fire reports share a cause with each other or with an earlier released correction.',
            'Whether the newly reported freezes share the November 6 memory diagnosis; a similar symptom is not a confirmed common cause.',
            'Whether the reported PC crash signatures share a root cause with each other or with the scoped PS5 memory issue.',
            'The impact of the released 2.0 memory work on each reported crash, and delivery/results of further work planned into 2027.']),
        'HLLV-006': dict(official_short='QSSR live; further 2.0 improvements'),
        'HLLV-010': dict(unknown=[
            'It is not clear whether every described flicker is the same defect.',
            'Specific rendering fixes shipped in 2.0; their correspondence to each historical report is not established.',
            'Support still acknowledges persistent flickering on December 8; a universal cause or recovery is not established.',
            'The November player workaround lacks hardware, build and observation-duration details.']),
        'HLLV-035': dict(official_position='Patches 1.2 and 1.3 improved knife consistency. Update 2.0 fixes later knife damage failing after swimming, without declaring every melee edge case resolved.',
            known=['Knife inconsistencies are acknowledged in official notes.', 'Specific corrections shipped in 1.2, 1.3 and 2.0.', 'The latest defined fix addresses knife use after swimming.'],
            unknown=['Remaining trigger angles or states are not fully enumerated.', 'Independent post-2.0 outcome verification is not recorded.', 'The technical cause is not published.']),
        'HLLV-038': dict(unknown=['Independent post-release voice testing is not recorded.', 'The original lobby defects and new in-match channel are distinct from all-channel outages.']),
        'HLLV-049': dict(official_position='Hotfix 1.7.1 addresses mounted-weapon and Tank Gunner aiming stutter. Update 2.0 separately stabilises the Huey gunner camera relative to aircraft motion; its physical aiming limits remain. No universal cause or recovery is inferred.'),
        'HLLV-056': dict(official_position='The 2.0 notes explicitly correct nearby trees remaining at their lowest detail and release additional vegetation work. Wider foliage complaints remain separately tracked.'),
        'HLLV-059': dict(unknown=['Independent discovery coverage after the server-allocation change.', 'Whether and when the EOS result-limit workaround shipped; the 2.0 notes do not confirm it.']),
        'HLLV-067': dict(status_label='Scoped fixes; exact Huey ADS outcome unconfirmed',
            official_position='The earlier mounted-gun ADS claim and Huey-specific target remain unreconciled. Update 2.0 stabilises the Huey gun camera and revises frame-time input sensitivity, without explicitly identifying the earlier ADS scaling case.'),
        'HLLV-084': dict(official_position='The October 19 Support response and historical unsaved-options warning remain recorded. Update 2.0 fixes reconstruction startup and the options-dialog Back action; neither is a general video-setting persistence guarantee.'),
        'HLLV-105': dict(status_label='Scoped marker fixes through 2.0',
            official_position='The 1.7.1 marker-overlap correction is followed by 2.0 D-pad-only gamepad marker controls and a Marker Menu occlusion fix. These released changes do not prove every earlier 1.6-attributed placement report has the same cause.',
            unknown=['Whether the earlier 1.6-attributed report is the same defect.', 'Independent post-2.0 results for the original report; unlisted controller-map requests are not inferred released.']),
        'HLLV-124': dict(known=['November 19: the publisher acknowledged the 1.7.1 Series S regression and described a fix in testing.', 'December 7: 2.0 releases graphics modes and memory improvements, but does not explicitly identify that regression as resolved.'],
            unknown=['The exact affected scenarios and measured performance impact.', 'Whether the old regression is resolved in 2.0 and independent post-fix performance results.']),
    }
    for key, fields in changes.items():
        issue = rows[key]
        if all(issue.get(k) == v for k, v in fields.items()):
            continue
        issue.setdefault('editorial_history', []).append(dict(date=DAY,
            reason='Reconcile all current summary fields with the reviewed release; historical assessments retained.',
            previous={k:copy.deepcopy(issue.get(k)) for k in fields}))
        issue.update(fields)
    for issue in data['issues']:
        citations = [s for s in issue['sources'] if s.get('announcement_id') == GID]
        if citations and issue['id'] <= 'HLLV-124':
            fact = 'December 7: '+citations[-1]['claim']
            if fact not in issue['known']:
                issue['known'].append(fact)
    issue = rows['HLLV-059']
    issue['known'] = ['Before October 7: fuller-server ordering was planned for Patch 1.6.' if x == 'Higher-population ordering is planned for 1.6.' else x for x in issue['known']]


def main(news_path, replies_path):
    path = ROOT/'data/issues.json'
    data = json.loads(path.read_text())
    if data.get('review_release') == REVIEW:
        print('Review already applied; evidence and publication dates retained.')
        return
    original = subprocess.check_output(['git', 'show', BASE+':'+str(path)])
    assert path.read_bytes() == original, 'Issue ledger changed; re-review before applying'
    before = copy.deepcopy(data)
    spec = importlib.util.spec_from_file_location('normalizer', '.github/hllv-ux-20261012/nightly.py')
    normalizer = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(normalizer)
    payload = json.loads(Path(news_path).read_text())
    assert payload['appnews']['appid'] == 3079210
    post = next(p for p in payload['appnews']['newsitems'] if str(p['gid']) == GID)
    assert post['feedname'] == 'steam_community_announcements'
    digest = hashlib.sha256((normalizer.plain(post['title'])+'\n'+normalizer.plain(post['contents'])).encode()).hexdigest()
    assert digest == EXPECTED_HASH, 'Publisher text changed; re-review required'
    published = datetime.fromtimestamp(post['date'], timezone.utc).isoformat().replace('+00:00', 'Z')
    assert published[:10] == RELEASE_DAY
    source = dict(type='patch notes', publisher='Hell Let Loose / Team17', title=post['title'],
                  url=URL, date=RELEASE_DAY, source_published_at=published,
                  source_reviewed_at=DAY, source_reviewed_via=post['url'],
                  announcement_id=GID, content_sha256=digest)
    issues = {i['id']: i for i in data['issues']}
    changed, added = [], []

    def update(key, section, claim, **fields):
        issue = issues[key]
        previous = {k: copy.deepcopy(issue.get(k)) for k in fields}
        previous.update(last_reviewed=issue.get('last_reviewed'), last_updated=issue['last_updated'])
        issue.setdefault('editorial_history', []).append(dict(date=DAY,
            reason='Update 2.0 source review; earlier assessment and evidence retained.', previous=previous))
        issue.update(fields, last_reviewed=DAY, last_updated=RELEASE_DAY)
        issue['sources'].append(dict(source, source_locator=section, claim=claim))
        issue['timeline'].append(dict(date=RELEASE_DAY, event='Update 2.0 release review', detail=claim, source_url=URL))
        if key not in changed:
            changed.append(key)

    update('HLLV-003', 'Console Memory & Stability Improvements; Stability & Performance',
        'Further memory reductions and three console settings/controller crash fixes ship; these do not identify every older PC or console crash.',
        bottom_line='Update 2.0 adds memory optimisations and specific console crash fixes. The diverse older crash reports are not all explained or independently verified as resolved.',
        fix_short='Scoped fixes through Update 2.0',
        official_position='Memory work continues into 2027. The listed Series S Motion Blur, PS5 adaptive-trigger and Xbox controller-reconnection failures are specific cases, separate from EAC messages, GeForce Now and other PC crashes.')
    update('HLLV-004', 'Maps & Environments',
        'The publisher lists map-centre object/collision corrections, decorative vehicle collision fixes and specific map geometry repairs.',
        bottom_line='Update 2.0 adds specific collision repairs across the maps, including incorrect map-centre objects. It does not map every historical fence, net or invisible-obstruction report to a fix.',
        fix_short='Selected map corrections through 2.0')
    update('HLLV-006', 'Console Image Quality & Performance',
        'Memory use, image stability, LOD transitions and pop-in receive improvements; Series S gains separate Quality and Performance modes.',
        bottom_line='Update 2.0 improves console image stability and transitions and adds Series S graphics modes. Earlier base-PS5 QSSR and PS5 Pro PSSR remain separate features; universal visual recovery is not established.',
        fix_short='Console improvements through 2.0',
        official_position='Series S Quality targets 30 FPS with dynamic 1440p output; Performance targets 60 FPS with dynamic 1080p output. Targets are not measured guarantees, and the notes do not confirm Xbox FSR 4.1.')
    update('HLLV-007', 'UI, HUD & Settings; Vehicles & Helicopters',
        'Fixes invalid duplicate-key conflicts between categories, mouse Equipment Wheel bindings, right-button structure placement and a Helicopter Layout C radio conflict.',
        bottom_line='Update 2.0 fixes several defined binding conflicts and display errors. General binding persistence and every earlier mouse/keyboard report remain unconfirmed.',
        fix_short='Specific rebinding fixes through 2.0',
        official_position='The released cases include cross-category duplicate assignments, Equipment Wheel mouse inputs, the remapped Gunner Load label, RMB construction and Layout C Yaw Left/radio overlap. These are not blanket save-data or persistence fixes.')
    update('HLLV-010', 'Visuals & Rendering',
        'The release lists solid-colour flashes and angle-dependent destroyed-vehicle flicker fixes, without identifying all earlier white-flash reports.',
        status_key='partial', status_label='Scoped fixes; reports remain',
        bottom_line='Update 2.0 fixes specific rendering flashes and flicker. A December 8 Support reply still acknowledges persistent flickering, so the wider report cluster remains open.',
        fix_short='Specific 2.0 fixes; wider issue open',
        official_position='Released rendering fixes are narrower than every reported white flash. Support continues investigating after release; no single root cause or universal workaround is established.')
    update('HLLV-011', 'Other Notable Updates / Shader Compilation',
        'PC shader compilation is added after game or graphics-driver updates to reduce shader-related stutter; the first-hit combat report is not explicitly diagnosed.',
        bottom_line='Update 2.0 introduces a PC shader-compilation step. It may address shader-related stutter, but the earlier first-shot stall has no confirmed matching cause or fix.',
        fix_short='Related shader work; case unconfirmed')
    update('HLLV-014', 'Vehicles & Helicopters',
        'Auto-level now continues after pilot death; a separate pilot-disconnect takeover case is also corrected.',
        bottom_line='The original pilot-death control correction is followed by Update 2.0 auto-level continuity and pilot-disconnect takeover fixes.',
        fix_short='Related corrections through 2.0')
    update('HLLV-021', 'Commander, Squads & Communications',
        'The release again lists loss of Proximity Chat after a kick until controller headphones are disconnected.',
        bottom_line='Update 2.0 lists another correction for Proximity Chat loss after a kick. Historical Patch 1.3 evidence is retained; repeat release wording does not prove all voice failures are fixed.',
        fix_short='Release evidence through 2.0')
    update('HLLV-029', 'Commander, Squads & Communications',
        'The publisher reports improved radio reliability across channels; no complete recovery of all voice outages is established.',
        bottom_line='Update 2.0 adds radio reliability work across channels, following the 1.7.1 transition fix. Complete recovery from all-channel outages remains unverified.',
        fix_short='Radio corrections through 2.0')
    update('HLLV-031', 'Vehicles & Helicopters',
        'Alternating the PBR bow guns during single-tap fire is corrected; the note does not say both guns now reload correctly.',
        bottom_line='Update 2.0 fixes PBR bow-gun alternation when tapping fire. That is distinct from the report that only one gun reloads; a matching reload fix remains unconfirmed.',
        official_position='The new firing-sequence correction and earlier ammunition top-ups do not establish equal rearming of both bow guns.')
    update('HLLV-033', 'Tutorials & Practice Range',
        'Tutorial XP presentation and a Specialist/Engineer Satchel sequence are corrected; saved completion persistence is not explicitly fixed.',
        bottom_line='Update 2.0 fixes tutorial presentation and a specific Satchel sequence. Persistent completion/role unlock recovery remains unconfirmed.',
        official_position='Completion display, sequence progression and saved tutorial completion are separate cases. The full 2.0 notes do not establish a general persistence fix.')
    update('HLLV-034', 'Key Fixes / Gamepad Aim Assist',
        'Aim assist now checks visibility through vegetation and only engages for a clearly visible player.',
        status_key='shipped', status_label='Foliage visibility fix released in 2.0',
        bottom_line='Update 2.0 explicitly changes aim assist to respect player visibility through vegetation. This is release evidence; independent gameplay verification remains unrecorded.',
        official_short='Release documented', fix_short='Update 2.0',
        official_position='The earlier conditional 2.0 target is superseded by the December 7 release statement.',
        unknown=['Independent post-update gameplay outcomes have not been verified.', 'This does not establish resolution of unrelated controller-aiming reports.'])
    update('HLLV-035', 'Weapons, Equipment & Deployables',
        'A case where using the knife while swimming prevented later knife damage is fixed.',
        bottom_line='Update 2.0 fixes knife damage failing after swimming. This supplements earlier hit-consistency fixes without closing every melee edge case.',
        fix_short='Specific knife fixes through 2.0')
    update('HLLV-038', 'Party Chat',
        'Parties formed in the Social Menu can retain their voice channel across Units during a match on PC and consoles.',
        bottom_line='The historical lobby-voice fix remains recorded, and Update 2.0 now releases cross-Unit in-match Party Chat on PC and consoles.',
        official_position='The in-match expansion is live. It adds a separate volume control, a gamepad Radio Wheel selection and default keyboard N; this does not resolve all unrelated VOIP outages.')
    update('HLLV-049', 'Helicopter Mounted Gun Stability',
        'The Huey gunner camera now moves independently of normal helicopter movement, within physical aiming limits.',
        bottom_line='Update 2.0 stabilises the Huey gunner camera relative to helicopter motion. The earlier mounted-aiming stutter fixes remain recorded; these changes do not prove every mounted-weapon issue resolved.',
        fix_short='Mounted-camera work through 2.0')
    update('HLLV-056', 'Maps & Environments',
        'The publisher explicitly fixes trees remaining in their lowest-detail form when players are nearby.',
        bottom_line='Update 2.0 lists further nearby-tree LOD corrections, following the earlier 1.5.2 fix and 1.7.1 transition improvements.',
        fix_short='LOD corrections through 2.0')
    update('HLLV-057', 'Console Image Quality & Performance; Maps & Environments',
        'The announced 2.0 LOD/HLOD and pop-in improvements are released, alongside map rendering corrections.',
        bottom_line='The wider visual work targeted for 2.0 has now shipped, including LOD transitions and reduced pop-in. Complete resolution of all foliage blur or disappearing cover remains unverified.',
        fix_short='Visual improvements through 2.0',
        official_position='Released visual work replaces the older upcoming-2.0 wording. The notes still do not establish a one-to-one fix for every earlier player report.')
    update('HLLV-059', 'Other Notable Updates / Server Favorites; Quick Deploy (scope comparison)',
        'Favourites capacity and Quick Deploy are released; the 2.0 notes do not explicitly confirm removal of the EOS 200-result search limit.',
        bottom_line='Update 2.0 is live, but its notes do not confirm the previously targeted EOS search-limit workaround. Missing-server coverage remains partial; Quick Deploy and larger favourites are separate changes.',
        official_position='The earlier 2.0 search-limit target is now historical. Neither Quick Deploy nor increasing favourites to 50 establishes that every server is searchable.',
        fix_short='EOS search-limit fix unconfirmed')
    update('HLLV-060', 'Key Fixes / Image Reconstruction',
        'DLSS/FSR image reconstruction failing to engage at boot is corrected; NVIDIA Frame Generation is not explicitly identified in that release statement.',
        bottom_line='Update 2.0 fixes a DLSS/FSR reconstruction startup case. It does not explicitly confirm the separately tracked NVIDIA Frame Generation reactivation defect is resolved.',
        official_position='Reconstruction/upscaling and Frame Generation must not be treated as interchangeable. The November 6 development statement remains the latest specific Frame Generation commitment.',
        fix_short='Related reconstruction fix; FG unconfirmed')
    update('HLLV-064', 'Weapons, Equipment & Deployables; Helicopter Mounted Gun Stability',
        'MG roof mounting inside US pits is blocked and the Huey camera is stabilised; broad infantry MG placement and forced-aim complaints are not closed.',
        bottom_line='Update 2.0 adds a specific MG-pit mounting restriction and Huey camera changes. Wider infantry MG deployment, elevation and forced-aim reports have no explicit general fix.')
    update('HLLV-066', 'Maps & Environments / Quang Ngai and Hue Outskirts',
        'Players spawning inside rocks and falling outside the world are corrected on two named maps.',
        bottom_line='Update 2.0 fixes rock-spawn and falling-outside-map cases on Quang Ngai and Hue Outskirts. Correspondence to the older building/pier reports remains unverified.',
        fix_short='Specific geometry fixes through 2.0')
    update('HLLV-067', 'Helicopter Mounted Gun Stability; UI, HUD & Settings',
        'The Huey gun camera is stabilised and frame-time-linked input sensitivity is revised; the older ADS sensitivity report is not explicitly identified.',
        bottom_line='Update 2.0 changes Huey camera stability and frame-time-linked input sensitivity. The older specific M60 ADS-sensitivity target still lacks an explicit matching release statement.',
        fix_short='Related controls work; exact case unconfirmed')
    update('HLLV-070', 'Admin Camera',
        'Corrects boat camera placement, sniper-scope retention after spectating/death and the exit-button label.',
        bottom_line='Update 2.0 adds boat-position, retained-scope and exit-label corrections to the existing Admin Camera fix history.',
        fix_short='Corrections through Update 2.0')
    update('HLLV-076', 'Key Fixes / Image Reconstruction (scope comparison)',
        'The startup reconstruction correction is distinct from all missing-menu-option configurations.',
        bottom_line='A December 7 Support reply confirms missing DLSS options remain under investigation after Update 2.0. The reconstruction startup fix does not close every missing-menu case.',
        official_position='Support still describes a definitive solution as work in progress. File verification and checking NVIDIA App overrides are suggested troubleshooting, not a confirmed general fix.',
        fix_short='Missing options still investigated')
    update('HLLV-081', 'Progression & Rewards',
        'Destroying Garrisons using flames or explosives now awards XP correctly.',
        status_key='shipped', status_label='Garrison XP fix released in 2.0',
        bottom_line='Update 2.0 explicitly fixes missing XP for Garrison destruction with flames or explosives. Independent outcome testing is not recorded.',
        official_short='Release documented', fix_short='Update 2.0',
        official_position='The December 7 release supersedes the earlier investigation-only assessment for the named destruction methods.',
        unknown=['Independent post-release verification is not recorded.', 'Unrelated score and progression reports remain separate.'])
    update('HLLV-084', 'Key Fixes / Image Reconstruction; UI, HUD & Settings',
        'Startup reconstruction reapplication and an options-dialog Back action are fixed; general saved video-setting persistence is not confirmed.',
        bottom_line='Update 2.0 fixes a startup reconstruction case and an options-dialog action. General video settings failing to persist after restart remain unconfirmed as resolved.')
    update('HLLV-092', 'Vehicles & Helicopters',
        'Touching the front of a boat no longer launches a player a long distance; further boat collision fixes are also listed.',
        bottom_line='The prior moving-boat exit corrections are followed by Update 2.0 fixes for front-of-boat contact launches and boat clipping.',
        fix_short='Boat collision fixes through 2.0')
    update('HLLV-105', 'Tactical Map',
        'Gamepad markers move exclusively to the D-pad and existing icons no longer partially cover the Marker Menu.',
        bottom_line='Update 2.0 changes gamepad marker controls and fixes menu occlusion by existing markers. The older differently dated placement report is not automatically proven resolved.',
        fix_short='Scoped marker fixes through 2.0')
    update('HLLV-108', 'Visual Effects; Weapons, Equipment & Deployables',
        'Rocket-water splash positioning and grenade-launcher damage values are corrected; the older RPG report remains insufficiently specified.',
        bottom_line='Update 2.0 corrects specific projectile effects and grenade-launcher damage. The older RPG report still does not establish which effect, hit or damage case failed.')
    update('HLLV-124', 'Console Image Quality & Performance; Stability & Performance',
        'Series S gains Quality/Performance modes and memory improvements; the old intense-play regression is not explicitly identified as resolved.',
        bottom_line='Update 2.0 brings Series S graphics modes and memory improvements. The 1.7.1 intense-play performance regression is not explicitly confirmed fixed, and the older next-week hotfix target is historical.',
        status_label='2.0 improvements; specific outcome unverified',
        official_position='Quality targets 30 FPS/dynamic 1440p and Performance 60 FPS/dynamic 1080p. A separate Motion Blur settings crash is fixed. None is a measured guarantee or explicit closure of the earlier intense-play regression.',
        fix_short='2.0 improvements; regression unconfirmed')

    # Separately identifiable gameplay defects; minor cosmetic notes remain in
    # the linked full changelog rather than pretending this ledger is exhaustive.
    new_rows = [
        ('DLSS or FSR reconstruction fails to engage at startup', 'graphics', 'Key Fixes / Image Reconstruction', 'DLSS / FSR image reconstruction', 'Update 2.0 fixes image reconstruction failing to engage at boot and requiring reapplication. Missing DLSS menus and NVIDIA Frame Generation remain separately tracked.'),
        ('PBR bow guns fail to alternate during single-tap fire', 'vehicles', 'Vehicles & Helicopters', 'PBR / front M2 Browning guns', 'Update 2.0 restores alternating bow-gun fire when tapping the trigger; this is separate from unequal reloading.'),
        ('Rapid tank gear changes select the wrong gear', 'vehicles', 'Vehicles & Helicopters', 'Tank / gear selection', 'Update 2.0 corrects incorrect gears during repeated changes. The old throttle requirement and truck hill-climbing report remain separate.'),
        ('Firing a zoomed tank gun can stall the game', 'stability', 'Vehicles & Helicopters', 'Tank Gunner / zoomed firing', 'Update 2.0 fixes a stall when firing from the zoomed Gunner view; it does not explain every tank-related crash.'),
        ('Tank firing and shell unloading conflict', 'vehicles', 'Vehicles & Helicopters', 'Tank / shell unloading', 'Update 2.0 corrects firing while unloading and stops empty ammunition selections from triggering unloading.'),
        ('Co-pilot cannot take over after pilot disconnects', 'vehicles', 'Vehicles & Helicopters', 'Helicopter / pilot disconnect', 'Update 2.0 gives the Co-Pilot control if the Pilot disconnects during flight; pilot death remains a separately documented case.'),
        ('Trucks and tanks accelerate when re-entered', 'vehicles', 'Vehicles & Helicopters', 'Truck and tank / driver re-entry', 'Update 2.0 prevents automatic acceleration when a driver re-enters a truck or tank.'),
        ('Trucks survive Anti-Tank Mine encounters incorrectly', 'vehicles', 'Vehicles & Helicopters', 'Truck / Anti-Tank Mine', 'Update 2.0 corrects truck destruction when driving over Anti-Tank Mines.'),
        ('Role changes or rejoining bypass cooldowns', 'gameplay', 'Key Fixes / Cooldown Exploits', 'Roles / ability and equipment cooldowns', 'Update 2.0 imposes cooldowns after role changes or rejoining to prevent bypasses.'),
        ('Locked objectives retain incorrect capture progress', 'gameplay', 'Gameplay', 'Capture Point / locking', 'Update 2.0 resets capture progress correctly when another capture locks a point.'),
        ('Bayonet victims become stuck and immune to melee', 'gameplay', 'Gameplay', 'Bayonet / downed state', 'Update 2.0 fixes bayonet victims becoming stuck at the death position and immune to melee attacks.'),
        ('Prone Barricade upgrades trap the builder', 'gameplay', 'Gameplay', 'Barricade / prone upgrade', 'Update 2.0 fixes players becoming stuck inside a Barricade while upgrading it prone.'),
        ('Sprinting while repairing can stop the Blowtorch working', 'gameplay', 'Weapons, Equipment & Deployables', 'Vehicle repair / Blowtorch', 'Update 2.0 fixes the Blowtorch becoming unusable after sprinting while repairing a vehicle.'),
        ('Progression screens disagree about earned XP', 'progression', 'Progression & Rewards', 'Post-match / Career and Role XP', 'Update 2.0 corrects mismatched XP across post-match, Career and Role displays, including role-switch cases. This does not establish recovery of every lost profile.'),
        ('Tactical markers disappear while seated in a Mortar', 'ui', 'UI, HUD & Settings; Tutorials & Practice Range', 'Mortar seat / tactical markers', 'Update 2.0 restores marker visibility in Mortar seats, including the tutorial Aimer seat. General HUD-refresh reports remain separate.'),
        ('Series S Motion Blur changes can crash the game', 'stability', 'Stability & Performance', 'Xbox Series S / Motion Blur Apply', 'Update 2.0 fixes a crash while changing Motion Blur and rapidly applying the setting.'),
        ('PS5 adaptive-trigger changes can freeze the game', 'stability', 'Stability & Performance', 'PS5 / adaptive-trigger settings', 'Update 2.0 fixes a freeze after changing adaptive-trigger settings; trigger-remapping latency is a different report.'),
        ('Xbox controller reconnection inputs can crash the game', 'stability', 'Stability & Performance', 'Xbox / controller reconnection', 'Update 2.0 fixes a crash involving rapid inputs during controller reconnection.'),
        ('Satchel tutorial sequence blocks progression', 'gameplay', 'Tutorials & Practice Range', 'Specialist & Engineer tutorial / Satchel', 'Update 2.0 fixes progression blocking when the Satchel is defused out of sequence. General tutorial launch or saved-completion issues are separate.'),
        ('Destroyed helicopter explosion effects are absent', 'graphics', 'Visual Effects', 'Helicopter explosion / late observer', 'Update 2.0 fixes explosion effects missing for players who did not witness the helicopter crash.')
    ]
    for number, (title, category, section, scope, claim) in enumerate(new_rows, 125):
        key = f'HLLV-{number:03d}'
        issue = dict(id=key, title=title, category=category, kind='release-documented defect',
            status_key='shipped', status_label='Fix released in Update 2.0', bottom_line=claim,
            scope=[scope], symptom=title, official_position=claim,
            known=[claim], unknown=['Independent gameplay verification is not recorded.', 'Similar symptoms outside the stated scope require their own evidence.'],
            official_short='Release documented', fix_short='Update 2.0', cause_short='Mechanism not established by the notes',
            last_updated=RELEASE_DAY, last_reviewed=DAY, workaround=None,
            timeline=[dict(date=RELEASE_DAY, event='Update 2.0 release', detail=claim, source_url=URL)],
            sources=[dict(source, source_locator=section, claim=claim)])
        assert key not in issues
        issues[key] = issue
        data['issues'].append(issue)
        added.append(key)

    reply_rows = json.loads(Path(replies_path).read_text())
    replies = {p['id']: (p, row) for row in reply_rows for p in row['replies']}

    def support_citation(cid, claim):
        p, row = replies[cid]
        assert hashlib.sha256(p['_text'].encode()).hexdigest() == p['content_sha256']
        assert p['source_category'] == 'Team17 Support'
        return dict(type='support thread', publisher='Team17 Support', title=row['title'],
            url=p['response_url'], date=p['published_at'][:10], source_published_at=p['published_at'],
            source_reviewed_at=DAY, source_locator='Reply '+cid+'; original report and reply context reviewed',
            content_sha256=p['content_sha256'], source_author_id=p['steam_id'], source_author_label=p['author_label'],
            authority_checked_at=p['authority_checked_at'], source_category='Team17 Support', claim=claim)

    def support_update(key, cid, claim, **fields):
        issue = issues[key]
        citation = support_citation(cid, claim)
        if fields:
            issue.setdefault('editorial_history', []).append(dict(date=DAY,
                reason='Reviewed public Support reply; diagnosis and player outcomes remain qualified.',
                previous={k: copy.deepcopy(issue.get(k)) for k in fields}))
            issue.update(fields)
        issue.update(last_reviewed=DAY, last_updated=max(issue['last_updated'], citation['date']))
        issue['sources'].append(citation)
        issue['timeline'].append(dict(date=citation['date'], event='Team17 Support follow-up', detail=claim, source_url=citation['url']))
        issue['timeline'].sort(key=lambda x: x['date'])
        if key not in changed:
            changed.append(key)

    support_update('HLLV-010', '572681713624506818', 'November 27 Support says the rendering issue has been escalated and a solution is being worked on; no release outcome is supplied.')
    support_update('HLLV-010', '572682671197791330', 'On December 8, after the 2.0 release, Support acknowledges persistent flickering and continued investigation without an estimated resolution date.')
    support_update('HLLV-076', '572682671197715905', 'December 7 Support confirms further missing-DLSS reports and escalation, with a definitive solution still in progress; file verification and checking NVIDIA App overrides are troubleshooting suggestions.',
        workaround='Support suggests verifying game files and checking NVIDIA App DLSS overrides are set to use the application setting. These are case-specific troubleshooting steps with no verified general outcome. Earlier hybrid-laptop GPU-selection evidence remains in history.')
    support_update('HLLV-003', '572681713624422160', 'For a GeForce Now crash report, Support directs the player to NVIDIA because it cannot inspect the cloud hardware; this does not establish a game or NVIDIA root cause.')
    support_update('HLLV-123', '572681980955665543', 'Support says it cannot offer AutoHotkey V2 compatibility in the reported EAC context. This is a scoped compatibility statement, not proof that all EAC-message crashes have that cause.')
    support_update('HLLV-123', '572682348339003455', 'December 3 Support has no confirmed resolution in the individual case and discusses drivers and possible hardware. These are hypotheses; a hardware or EAC fault is not independently established.',
        bottom_line='Recent Support follow-ups discuss one AutoHotkey V2 compatibility case, drivers and possible hardware. The recorded EAC-message crashes still have no verified common cause or general fix.',
        official_position='The November 28 compatibility statement is specific to the reported setup. December 1 and 3 follow-ups do not establish a confirmed driver, storage or hardware diagnosis.',
        last_updated='2026-12-03')
    support_update('HLLV-007', '572681713624422056', 'Support offered clock/time-zone checks in a save-load/keybinding-conflict thread before 2.0. No confirmed recovery or exact match to the released duplicate-key fix is established.')
    support_update('HLLV-033', '572682671197607174', 'December 6: a player reports repeatedly completing the tutorial while Squad Leader remains locked; Support escalates the completion/unlock issue again. This is distinct from the original thread author being unable to enter a tutorial.')

    support_rows = [
        (145, 'PS5 trigger remapping is reported to delay firing', 'controls', '572682671197609063',
         'A player reports delayed firing after swapping triggers and bumpers through PS5 accessibility settings. Support requested more testing; no cause or released fix is confirmed.',
         ['PS5', 'System accessibility trigger remapping']),
        (146, 'Windows Smart App Control is reported to block launch after 2.0', 'stability', '572682671197793650',
         'A Windows 11 player reports a Smart App Control launch block after 2.0 and questions executable signing. Support suggests troubleshooting, but signing failure, general impact and a fix are not confirmed.',
         ['PC', 'Reported Windows 11 26H2 / Smart App Control']),
        (147, 'Linux or Proton server search returns no compatible servers', 'servers', '572681713624422664',
         'A Linux/Proton user reports an empty server list from November 23. Support states that only Windows is supported and offers limited troubleshooting; no connection to the EOS result cap is established.',
         ['Linux / Proton', 'Unsupported configuration in the cited Support reply'])
    ]
    for number, title, category, cid, claim, scope in support_rows:
        key = f'HLLV-{number:03d}'
        citation = support_citation(cid, claim)
        issue = dict(id=key, title=title, category=category, kind='public Support-level report',
            status_key='reported', status_label='Reported; outcome unverified', bottom_line=claim,
            scope=scope, symptom=title, official_position=claim, known=[claim],
            unknown=['Developer reproduction, root cause and a matching released fix are not established.', 'The report does not establish the same outcome for other hardware or configurations.'],
            official_short='Support replied', fix_short='No matching fix confirmed', cause_short='Unknown',
            last_updated=citation['date'], last_reviewed=DAY, workaround=None,
            timeline=[dict(date=citation['date'], event='Public Support reply reviewed', detail=claim, source_url=citation['url'])], sources=[citation])
        assert key not in issues
        issues[key] = issue
        data['issues'].append(issue)
        added.append(key)

    refine_current_coverage(data)

    for note in data['patch_notes']:
        if note['id'] in ('hotfix-1-7-1', 'patch-1-7'):
            old_caution = note['caution']
            note.setdefault('editorial_history', []).append(dict(date=DAY, previous={'caution': old_caution, 'reviewed_at': note.get('reviewed_at')}))
            note['caution'] = ('Later Update 2.0 is now released. Its console, control and rendering changes do not establish universal recovery. '
                               'The original 1.7.1 Series S follow-up target and earlier 2.0 delivery targets are historical; specific unresolved cases remain in the bug tracker.')
            note['reviewed_at'] = DAY
    data['patch_notes'].insert(0, dict(id='update-2-0', title='Update 2.0', date=RELEASE_DAY, date_label='Live announcement',
        scope='PC and consoles; platform-specific graphics settings apply',
        headline='Khe Sanh, ANZAC forces, seven weapons and substantial gameplay changes.',
        highlights=[
            'Khe Sanh introduces the Assault layout, changing monsoon weather and interactive elephant grass. ANZAC joins the expanded US & Allies faction.',
            'Seven weapons, a larger Bunker, Tunnel upgrades, two Commander Orders and mobile healing broaden the released gameplay options.',
            'Cross-Unit Party Chat, Quick Deploy, 50 favourites, earlier XP awards and free vehicle cosmetics are live.',
            'Scoped fixes include vegetation-aware aim assist, Garrison XP, selected input conflicts, rendering and console crashes. Series S gains Quality and Performance modes.'
        ],
        caution='The broad flicker report and missing DLSS options still have post-release Support follow-ups. Frame Generation, the EOS search-result cap and the exact earlier Series S regression are not universally closed. Update 3.0 remains planned for early 2027.',
        source_url=URL, source_title=post['title'], related_issues=['HLLV-034','HLLV-081','HLLV-010','HLLV-076','HLLV-124','HLLV-125'],
        review_basis='Complete official Steam publisher text matched by announcement ID and normalized SHA-256; recent Support replies reviewed separately. No independent gameplay test.',
        reviewed_at=DAY, announcement_id=GID, content_sha256=digest))
    data['patch_notes_reviewed_at'] = DAY
    data['patch_notes_review_scope'] = 'Reviewed December 8: Update 2.0, released December 7, is the latest verified release. Update 3.0 remains an early-2027 target; Xbox FSR 4.1 and the EOS search-limit workaround have no explicit release confirmation here. Older release summaries retain their original dates and evidence limits.'
    data.update(generated_at=DAY, page_updated_at=datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace('+00:00','Z'), review_release=REVIEW)
    data['latest_change'] = dict(date=DAY, label='Update 2.0 reviewed; post-release reports retained', url=URL,
        summary='The December 7 release is incorporated across bugs, features and Catch Up. Foliage aim assist and Garrison XP have explicit fixes; flickering and missing DLSS options still have recent Support reports.')
    data['review_notes'] = 'December 8: Update 2.0 and recent public Support replies reviewed. Released functionality and specific fixes are propagated; historical evidence dates and unresolved adjacent reports are retained. The ledger is selected coverage, not a complete bug catalogue or an independent gameplay test. Earlier review records remain in review_history and reviews/.'
    record = dict(review_release=REVIEW, reviewed_at=DAY, base_commit=BASE, page_updated_at=data['page_updated_at'],
        source=source, latest_verified_release={'title':'Update 2.0','date':RELEASE_DAY},
        previous={'issue_count':len(before['issues']), 'issue_review':before['generated_at'], 'page_updated_at':before['page_updated_at'], 'patch_count':len(before['patch_notes'])},
        issue_count=len(data['issues']), patch_count=len(data['patch_notes']), updated_issues=changed, new_issues=added,
        support_reply_ids_reviewed=sorted(replies), support_replies_incorporated=sorted({s['source_locator'].split(';')[0].removeprefix('Reply ') for i in data['issues'] for s in i['sources'] if s.get('source_reviewed_at')==DAY and s.get('source_category')=='Team17 Support'}),
        preserved={'previous_issue_sources':True,'previous_timeline_events':True,'unrelated_issue_evidence_dates':True,'private_accounts_submissions_votes':True},
        limitations=['No independent gameplay testing.', 'No complete reread of every historical community post or video.', 'Unavailable sources and bounded discovery retain visible coverage gaps.', 'A release note is not universal post-fix verification.'],
        excluded_claims=['DLSS/FSR reconstruction is not NVIDIA Frame Generation.', 'PBR alternating fire is not dual-gun reload recovery.', 'Series S graphics modes do not prove the old intense-play regression resolved.', 'No EOS 200-result workaround release inferred from Quick Deploy.', 'Support troubleshooting is not a verified driver, hardware, executable-signing or EAC diagnosis.'])
    data.setdefault('review_history', []).append(dict(date=DAY, scope='Update 2.0 release and recent public Support follow-ups', source_url=URL,
        updated_issues=changed, new_issues=added, independent_gameplay_testing=False, limitations=record['limitations']))
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    (ROOT/'reviews'/f'{REVIEW}.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'issues':len(data['issues']),'updated':len(changed),'new':len(added),'patches':len(data['patch_notes'])}))


if __name__ == '__main__':
    main(*sys.argv[1:])
