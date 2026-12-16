"""Reviewed December 10 roadmap and December 11 hotfix feature/Catch Up propagation.

Input files are exact primary-source snapshots; this is a deliberate migration,
not an automatic status classifier. Historical events and unrelated locks survive.
"""
import copy
import hashlib
import importlib.util
import json
from datetime import datetime, timezone
from pathlib import Path
import sys

DAY = '2026-12-11'
ROOT = Path('hllv_tracker')
HERE = Path('.github/hllv-catch-up')
spec = importlib.util.spec_from_file_location('source_normalizer', '.github/hllv-ux-20261012/nightly.py')
n = importlib.util.module_from_spec(spec); spec.loader.exec_module(n)

def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()

def main(research):
    research = Path(research)
    article = json.loads((research/'hotfix-2-0-1.json').read_text())
    post = json.loads((research/'roadmap-20261210-steam.json').read_text())
    assert article['id'] == '536585131244' and article['currentState'] == 'PUBLISHED'
    assert article['slug'] == 'hllv-hotfix-2-0-1'
    assert 'now live on all platforms' in n.plain(article['rssBody']).lower()
    assert post['gid'] == '1851729137115339' and post['feedname'] == 'steam_community_announcements'
    f = json.loads((ROOT/'data/features.json').read_text())
    t = json.loads((HERE/'topics.json').read_text())
    lock = json.loads((HERE/'review-lock.json').read_text())
    assert not any(x['id'] == 'hotfix201' for x in f['sources']), 'Review already applied'
    before = copy.deepcopy(f); before_topics=copy.deepcopy(t); old_lock=copy.deepcopy(lock)
    hotfix = dict(id='hotfix201', source_type='official_publisher_article', publisher_article_id=article['id'],
        feed_id='publisher:'+article['id'], title=article['name'], publisher='Hell Let Loose / Team17',
        authority='official_publisher', url=article['url'], reviewed_via=article['url'],
        published_at=article['publishDate'], reviewed_at=DAY,
        content_sha256=hashlib.sha256((n.plain(article['name'])+'\n'+n.plain(article['rssBody'])).encode()).hexdigest(),
        source_locator='Published official article, exact hllv-hotfix-2-0-1 slug; complete embedded rssBody',
        hash_basis='nightly.plain(title) + newline + nightly.plain(rssBody), UTF-8 SHA-256',
        review_scope='Full official hotfix text reviewed. The publisher says 2.0.1 is live on all platforms; the separate 2.0.2 section is a future target. No independent gameplay test.')
    roadmap = dict(id='roadmap_20261210', announcement_id=post['gid'], title=post['title'],
        publisher='Hell Let Loose / Team17', authority='official_publisher',
        url='https://hellletloose.com/blog/hllv-roadmap-u2', reviewed_via=post['url'],
        published_at=datetime.fromtimestamp(post['date'],timezone.utc).isoformat().replace('+00:00','Z'),
        content_sha256=hashlib.sha256((n.plain(post['title'])+'\n'+n.plain(post['contents'])).encode()).hexdigest(),
        reviewed_at=DAY, review_scope='Full publisher text reviewed for revised 3.0 plans and the dated 2.0.1 preview. Roadmap targets are not releases. Linked video and image details are not inferred from the text.')
    f['sources'].extend([roadmap,hotfix]); by={x['id']:x for x in f['features']};changed=[];added=[]
    def update(fid,sid,change,status=None,target=None,current=None,related=()):
        x=by[fid]
        x.setdefault('editorial_history',[]).append(dict(date=DAY,reason='December 10 roadmap and December 11 Hotfix 2.0.1 review; prior statements retained.',previous={k:copy.deepcopy(x[k]) for k in ('current','change','status','target','latest_source_id')}))
        x.update(change=change,status=status or x['status'],target=target or x['target'],latest_source_id=sid)
        if current is not None:
            x['current']={'availability':'live','summary':current,'source_ids':list(dict.fromkeys(x['current']['source_ids']+[sid]))}
        x['history'].append(dict(source_id=sid,status=x['status'],summary=change))
        x['related_issue_ids']=list(dict.fromkeys(x['related_issue_ids']+list(related)))
        if fid not in changed:changed.append(fid)
    def add(fid,title,category,kind,change,sid,status,target,terms,current=None,related=()):
        x=dict(id=fid,title=title,category=category,kind=kind,
               current=dict(availability='live' if current else 'not_confirmed_live',summary=current or 'This addition is not confirmed live by the reviewed sources.',source_ids=[sid] if current else []),
               status=status,change=change,target=target,latest_source_id=sid,
               history=[dict(source_id=sid,status=status,summary=change)],related_issue_ids=list(related),related_suggestions=[],monitor_terms=terms)
        f['features'].append(x);by[fid]=x;added.append(fid)
    early='Update 3.0 · early 2027 target; exact date unconfirmed'
    update('HLLV-F050','roadmap_20261210','The December 10 roadmap describes Rung Sat as a swamp-and-jungle battlefield planned for Update 3.0. Its layout and final release date remain to be announced.',target=early)
    update('HLLV-F051','roadmap_20261210','The US & Allies M113A1 and NVA BTR-60 are now named as the planned APCs. The text still does not specify passenger capacity, spawning, costs or armament rules.',target=early)
    update('HLLV-F075','roadmap_20261210','The M3A1 Grease Gun and PPSh-41 are reconfirmed as planned Update 3.0 weapons. The historical design descriptions do not establish in-game damage, recoil or role access.',target=early)
    update('HLLV-F037','roadmap_20261210','Commendations are reconfirmed in the Update 3.0 community-feature plan. Detailed rules and rewards remain unspecified.',target=early)
    update('HLLV-F055','roadmap_20261210','Xbox AMD FSR 4.1 now has an explicit Update 3.0 target. This is a future Xbox plan, separate from released PC support and existing Series S graphics modes.',target=early)
    update('HLLV-F041','roadmap_20261210','Rung Sat is described as swamps and jungles for Update 3.0. A separate urban-combat map and its release date remain unconfirmed.',target='Rung Sat in early 2027 · separate urban-map timing unconfirmed')
    update('HLLV-F052','roadmap_20261210','The December 10 text lists Service Tags and Discord Social SDK integration, but does not explicitly restate the earlier Battalions beta. It does not establish that those features are equivalent or that Battalions is cancelled.',target='Earlier 3.0 beta target · latest delivery details unconfirmed')
    update('HLLV-F015','roadmap_20261210','The earlier Clan Tags link to Battalions remains historical. The new roadmap names Service Tags without describing whether they implement Clan Tags; equivalence and delivery remain unconfirmed.',target='Earlier 3.0 target · Clan Tag implementation unconfirmed')
    update('HLLV-F076','roadmap_20261210','The December 7 statement targets Twitch drops for Update 3.0. The December 10 roadmap does not explicitly restate or cancel that plan; no release is established.',target='Earlier Update 3.0 target · delivery unconfirmed')
    add('HLLV-F077','Service Tags','Community tools','new_option','Service Tags are named in the December 10 Update 3.0 plan. The text does not define their format, permissions or relationship to Clan Tags.','roadmap_20261210','planned',early,['service tags'])
    add('HLLV-F078','Discord Social SDK integration','Community tools','new_option','Discord integration through its Social SDK is planned for Update 3.0. Specific account linking, chat and invitation behavior is not described.','roadmap_20261210','planned',early,['discord','social sdk'])
    add('HLLV-F079','Update 3.0 Trophies & Achievements','Progression','new_content','Additional Trophies and Achievements are planned for Update 3.0. Counts, objectives and reward details are not yet specified.','roadmap_20261210','planned',early,['new trophies','achievements'])
    add('HLLV-F080','APC vehicle skins','Vehicles','new_content','The roadmap includes skins for the planned APC class. Availability, unlock requirements and pricing are not specified.','roadmap_20261210','planned',early,['apc skins','apc vehicles'])
    update('HLLV-F056','hotfix201','Hotfix 2.0.1 reduces rain droplets around the centre of the view and adds missing rain sounds on several Khe Sanh objects. The monsoon remains part of the map.',target='Released in Hotfix 2.0.1',current='Khe Sanh transitions from daylight into a monsoon that reduces visibility and adds rain and thunder. Its elephant grass slows movement and produces an audible movement cue. Hotfix 2.0.1 makes central rain droplets less intrusive and restores missing object rain sounds.',related=['HLLV-148'])
    update('HLLV-F009','hotfix201','Hotfix 2.0.1 corrects the layout and restores missing vegetation in a small Khe Sanh area; it does not replace the map or introduce another layout.',target='Khe Sanh released in 2.0 · local corrections in 2.0.1',current=by['HLLV-F009']['current']['summary']+' Hotfix 2.0.1 corrects a small area and restores its missing vegetation.')
    update('HLLV-F032','hotfix201','Attacking Commanders in Offensive no longer see the enemy reinforcement order, and low-settings Tactical Map order previews improve. Existing vehicle-limit and Encourage indicators remain separately documented.',target='Additional interface corrections in Hotfix 2.0.1',current=by['HLLV-F032']['current']['summary']+' Hotfix 2.0.1 hides the enemy reinforcement order from attacking Offensive Commanders and improves order previews on low graphics settings.',related=['HLLV-150','HLLV-151'])
    update('HLLV-F064','hotfix201','Emergency Garrison drops no longer expose their white blueprint to enemies or trap players beneath the landing Garrison. The notes do not change its cost, lifetime or cooldown.',target='Released in 2.0 · scoped fixes in 2.0.1',current=by['HLLV-F064']['current']['summary']+' Hotfix 2.0.1 hides the dropping blueprint from enemies and fixes players becoming trapped when it lands on them.',related=['HLLV-154','HLLV-155'])
    update('HLLV-F065','hotfix201','Hotfix 2.0.1 fixes Vehicle Removal path indicators remaining on screen. The existing 50 Fuel cost, one-minute cooldown and unoccupied-friendly-vehicle requirement are unchanged in these notes.',target='Released in 2.0 · indicator fix in 2.0.1',current=by['HLLV-F065']['current']['summary']+' Hotfix 2.0.1 prevents its path indicators from remaining stuck on screen.',related=['HLLV-149'])
    update('HLLV-F073','hotfix201','Hotfix 2.0.1 fixes placing a Tactical Map marker blocking D-pad navigation of the deployment spawn list.',target='Released in Hotfix 2.0.1',current=by['HLLV-F073']['current']['summary']+' Hotfix 2.0.1 fixes the case where placing a marker blocked D-pad navigation of the deployment spawn list.',related=['HLLV-153'])
    update('HLLV-F070','hotfix201','Hotfix 2.0.1 repairs existing Trophies and Achievements failing to progress or unlock while playing Khe Sanh. This is a progression correction, not another new set of achievements.',target='New content in 2.0 · Khe Sanh progress fix in 2.0.1',current=by['HLLV-F070']['current']['summary']+' Hotfix 2.0.1 corrects existing achievements and trophies failing to progress or unlock on Khe Sanh.',related=['HLLV-152'])
    update('HLLV-F036','hotfix201','Hotfix 2.0.1 corrects ANZAC Character 2 Poncho clipping and distance rendering, plus the fallen NVA Straw Boonie physics. These asset corrections do not confirm delivery of every separately planned cosmetic pack.',target='2.0 unlockables · asset fixes in 2.0.1',current=by['HLLV-F036']['current']['summary']+' Hotfix 2.0.1 corrects the specified Poncho rendering and fallen Straw Boonie physics.')
    update('HLLV-F054','hotfix201','Hotfix 2.0.1 corrects the Ticket Home tank skin barrel design orientation. The future APC skins remain a separate 3.0 plan.',target='Vehicle skins in 2.0 · Ticket Home fix in 2.0.1',current=by['HLLV-F054']['current']['summary']+' Hotfix 2.0.1 corrects the Ticket Home barrel design orientation.')
    update('HLLV-F066','hotfix201','Quick Deploy is already live, but Community Server support is explicitly a future Hotfix 2.0.2 target. The December 11 notes do not establish that expansion as delivered.',status='planned',target='Community Servers in 2.0.2 · early next week target')
    update('HLLV-F059','hotfix201','PS5 crashes associated with memory usage and audio remain on the Hotfix 2.0.2 work list. The 2.0.1 release does not close those failures or the distinct Series S regression.',status='in_development',target='PS5 stability in 2.0.2 · early next week target',related=['HLLV-157'])
    add('HLLV-F081','Quick Deploy for Community Servers','Servers','functionality_change','Community Server support for Quick Deploy is targeted for Hotfix 2.0.2, early in the week following December 11. No exact release date is confirmed.','hotfix201','planned','Hotfix 2.0.2 · early next week target',['quick deploy','community servers'])
    add('HLLV-F082','DLSS startup & rendering refinements','Graphics','functionality_change','Hotfix 2.0.1 fixes another DLSS startup edge case, improves lighting consistency across settings/platforms and updates the M14 Scoped muzzle flash. Missing DLSS options and NVIDIA Frame Generation remain separate cases.','hotfix201','released','Released in Hotfix 2.0.1',['dlss','lighting consistency','m14 scoped'],current='Hotfix 2.0.1 documents a DLSS initialisation edge-case fix, lighting consistency improvements and an updated M14 Scoped muzzle flash. The release does not establish universal DLSS-menu or Frame Generation recovery.',related=['HLLV-125','HLLV-076','HLLV-060'])
    add('HLLV-F083','Map object bullet-collision corrections','Gameplay','functionality_change','Hotfix 2.0.1 corrects bullet collision extending beyond several visible objects on the launch maps. This is scoped geometry work, separate from the wider planned material/calibre penetration system.','hotfix201','released','Released in Hotfix 2.0.1',['bullet collision','visible models','launch maps'],current='Several launch-map objects have corrected bullet-collision boundaries in Hotfix 2.0.1. The publisher does not identify every old obstruction report as fixed or announce a new penetration system.',related=['HLLV-004'])
    f.update(reviewed_at=DAY,coverage_note='Selected functionality and plans reviewed December 11 against the full Hotfix 2.0.1 release and December 10 roadmap. Publisher-reported 2.0.1 changes are live; PS5 memory/audio stability, Quick Deploy Community Servers and missing Hard Caps remain 2.0.2 targets. Update 3.0 remains planned for early 2027, now naming APC models, Service Tags, Discord integration and Xbox FSR 4.1. No independent gameplay verification.')
    topics={x['id']:x for x in t['topics']};changed_topics=[]
    def topic_change(tid,summary,before,after,**updates):
        x=topics[tid];x.update(updates);x['changes'].append(dict(source_id='hotfix201',summary=summary,before=before,after=after));changed_topics.append(tid)
    topic_change('khe-sanh','The rain overlay is less intrusive and a small map area receives corrections.','Central rain droplets could obstruct the aiming view; several objects lacked rain sounds and a small area had layout or vegetation errors.','Hotfix 2.0.1 reduces central droplets, adds the missing object rain sounds and repairs the named small-area layout/vegetation.',overview='Khe Sanh has monsoon weather and interactive grass; 2.0.1 reduces rain obstruction around your aiming view.',caution='The storm still affects visibility. These scoped corrections do not establish that every map or rendering report is resolved.',issue_ids=['HLLV-148'])
    topic_change('commander-indicators','Order previews and reinforcement visibility receive scoped fixes.','Low graphics settings could impair order previews, and attacking Offensive Commanders could see enemy reinforcement information.','Order previews improve on low settings and that enemy information is hidden from attacking Commanders.',overview='Commander indicators now include clearer low-settings previews and corrected enemy reinforcement visibility.',issue_ids=['HLLV-096','HLLV-150','HLLV-151'])
    topic_change('commander-orders','Emergency Garrison interactions and Vehicle Removal indicators are corrected.','Dropping Garrisons exposed a white blueprint to enemies and could trap a player; Vehicle Removal could leave path indicators behind.','The blueprint is hidden from enemies, landing traps are fixed and Vehicle Removal indicators clear.',overview='Emergency Garrison and Vehicle Removal retain their costs and timers, with scoped 2.0.1 fixes.',issue_ids=['HLLV-149','HLLV-154','HLLV-155'])
    topic_change('map-marker-controls','Deployment spawn-list navigation recovers after marker placement.','Placing a Tactical Map marker could prevent D-pad navigation through the deployment spawn list.','Hotfix 2.0.1 corrects that specific navigation failure.',context='Update 2.0 released the gamepad Tactical Map control redesign and deployment marker placement. Hotfix 2.0.1 corrects an interaction between those controls and the spawn list.',issue_ids=['HLLV-105','HLLV-153'])
    topic_change('cosmetics-achievements','Khe Sanh achievement progress and several new cosmetics receive fixes.','Existing achievements could fail to progress on Khe Sanh; Poncho rendering, a tank-skin orientation and fallen hat physics had specific defects.','Hotfix 2.0.1 corrects those progress and asset cases without adding another achievement set.',overview='Update 2.0 rewards remain available; 2.0.1 fixes Khe Sanh achievement progress and several cosmetic defects.',issue_ids=['HLLV-152'])
    topics['server-browser']['caution']='Quick Deploy Community Server support is still a Hotfix 2.0.2 target, early next week from the December 11 announcement. The EOS 200-result workaround also remains unconfirmed; neither is established by 2.0.1.'
    changed_topics.append('server-browser')
    topics['console-stability-vegetation']['caution']='The 2.0 and 2.0.1 notes do not explicitly close the earlier Series S regression. PS5 memory/audio crashes remain targeted for 2.0.2. Graphics-mode targets are not independent measurements.'
    topics['console-stability-vegetation']['issue_ids']=list(dict.fromkeys(topics['console-stability-vegetation']['issue_ids']+['HLLV-157']))
    changed_topics.append('console-stability-vegetation')
    topics['combat-audio']['caution']='Weapon and spawn-audio changes do not close the PS5 audio-cutout/memory-crash case. The December 11 announcement still targets that stability work for 2.0.2.'
    topics['combat-audio']['issue_ids']=list(dict.fromkeys(topics['combat-audio']['issue_ids']+['HLLV-157']))
    changed_topics.append('combat-audio')
    t['topics'].append(dict(id='hotfix-rendering',title='DLSS startup, lighting & object collision',area='Graphics & collision',roles=['all'],feature_ids=['HLLV-F082','HLLV-F083'],overview='Hotfix 2.0.1 corrects a DLSS startup edge case and several rendering/collision details.',takeaway='The notes cover DLSS initialisation, lighting consistency, the M14 Scoped muzzle flash and oversized bullet collision on several launch-map objects.',context='These are specific release-documented corrections. They do not introduce a new material penetration system.',caution='Missing DLSS menu options, NVIDIA Frame Generation and every historical obstruction report are not universally closed by these notes.',issue_ids=['HLLV-125','HLLV-076','HLLV-060','HLLV-004'],changes=[dict(source_id='hotfix201',summary='Scoped startup, rendering and object-collision fixes are released.',before='An edge case could prevent DLSS starting; lighting and muzzle-flash details needed correction, and some objects blocked bullets outside their visible shape.',after='Hotfix 2.0.1 documents corrections to those cases, without claiming universal graphics or obstruction recovery.')],overview_order=36))
    t.update(reviewed_at=DAY,coverage_through=DAY,release='Hotfix 2.0.1')
    t['reviewed_source_ids'].append('roadmap_20261210')
    for fid in {fid for x in t['topics'] for fid in x['feature_ids']}:
        new=fingerprint(by[fid]['current'])
        if fid not in lock['features'] or new!=lock['features'][fid]:
            assert fid in changed+added, 'Unreviewed baseline changed'
            lock['features'][fid]=new
    for s in (hotfix,roadmap):lock['sources'][s['id']]=s['content_sha256']
    for p,value in [(ROOT/'data/features.json',f),(HERE/'topics.json',t),(HERE/'review-lock.json',lock)]:p.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
    review=dict(review_release='2026-12-11-features-review',reviewed_at=DAY,sources=[roadmap,hotfix],features_changed=changed,features_added=added,feature_count=len(f['features']),topics_before=len(before_topics['topics']),topics_after=len(t['topics']),topics_changed=changed_topics,topics_added=['hotfix-rendering'],baseline_locks_before=old_lock['features'],baseline_locks_after=lock['features'],source_locks_before=old_lock['sources'],source_locks_after=lock['sources'],limitations=['No independent gameplay verification.','No inferred video/image content or tactical advice.','No equivalence inferred between Service Tags, Clan Tags and Battalions.','Hotfix 2.0.2 and Update 3.0 remain future targets.','Previous sources, release comparisons, unrelated baselines and historical wording are retained.'])
    (ROOT/'reviews/2026-12-11-features-review.json').write_text(json.dumps(review,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(dict(features_changed=changed,features_added=added,feature_count=len(f['features']),topic_count=len(t['topics']),source_hashes={s['id']:s['content_sha256'] for s in [roadmap,hotfix]},changed_locks=[k for k,v in lock['features'].items() if old_lock['features'].get(k)!=v]),indent=2))

if __name__=='__main__':main(sys.argv[1])
