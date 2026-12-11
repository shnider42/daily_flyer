"""Nightly public-source collection. Never change the reviewed issue ledger or Auth.
Only official publisher announcements are auto-published; existing source links are checked
separately. Text, network destinations and payload sizes are treated as untrusted.
"""
from __future__ import annotations
import concurrent.futures, hashlib, html, json, re, time
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
ROOT=Path('hllv_tracker');OUTPUT=ROOT/'official-feed.json'
API='https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3079210&count=100&maxlength=0&feeds=steam_community_announcements'
HOSTS={'api.steampowered.com','steamcommunity.com','store.steampowered.com','steamstore-a.akamaihd.net','www.hellletloose.com','hellletloose.com','www.reddit.com','reddit.com'}
LINK_CHECK_ONLY_PATHS={'blog.playstation.com':{'/2026/11/13/qssr-arrives-in-marvels-spider-man-2-control-resonant-the-finals-arc-raiders-and-hell-let-loose-vietnam'}}

def allowed(url):
    if not isinstance(url,str):return False
    try:
        u=urlsplit(url)
        port=u.port
    except ValueError:return False
    if u.scheme!='https' or u.hostname not in HOSTS|LINK_CHECK_ONLY_PATHS.keys() or u.username or u.password or port not in (None,443):return False
    if u.hostname in LINK_CHECK_ONLY_PATHS:return u.path.rstrip('/') in LINK_CHECK_ONLY_PATHS[u.hostname]
    if u.hostname=='api.steampowered.com':return u.path.startswith('/ISteamNews/GetNewsForApp/')
    if u.hostname=='steamstore-a.akamaihd.net':return u.path.startswith('/news/externalpost/steam_community_announcements/')
    return True

class Redirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if not allowed(newurl):raise ValueError('Redirect outside source allowlist')
        return super().redirect_request(req,fp,code,msg,headers,newurl)

def fetch(url,maxbytes=4_000_000):
    if not allowed(url):raise ValueError('URL outside source allowlist')
    request=Request(url,headers={'User-Agent':'Mozilla/5.0 HLLV-Source-Collection/1.0','Accept-Language':'en'})
    with build_opener(Redirect()).open(request,timeout=18) as r:
        raw=r.read(maxbytes+1)
        if len(raw)>maxbytes:raise ValueError('Source exceeds size limit')
        return r.status,r.url,raw

class Plain(HTMLParser):
    def __init__(self):super().__init__();self.parts=[];self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style'):self.skip+=1
        if tag in ('p','br','li','div','h1','h2','h3'):self.parts.append(' ')
    def handle_endtag(self,tag):
        if tag in ('script','style'):self.skip=max(0,self.skip-1)
        self.parts.append(' ')
    def handle_data(self,text):
        if not self.skip:self.parts.append(text)

def plain(text):
    text=re.sub(r'\[img[^]]*\].*?\[/img\]|\[previewyoutube[^]]*\].*?\[/previewyoutube\]',' ',str(text),flags=re.S|re.I)
    text=re.sub(r'\[/?[a-zA-Z*][^]]*\]',' ',text)
    parser=Plain();parser.feed(text)
    return re.sub(r'\s+',' ',html.unescape(''.join(parser.parts))).strip()

def match_features(text,features):
    # Routing hints only: no automatic editorial status or publication decisions.
    folded=text.casefold()
    return [f['id'] for f in features if any(re.search(r'(?<!\w)'+re.escape(t.casefold())+r'(?!\w)',folded) for t in f.get('monitor_terms',[]))]

def normalize(raw,now,issues,features=()):
    obj=json.loads(raw)
    if obj.get('appnews',{}).get('appid')!=3079210:raise ValueError('Wrong app ID')
    news=obj['appnews'].get('newsitems')
    if not isinstance(news,list) or not news:raise ValueError('Empty or malformed official feed')
    seen=set();items=[]
    stop={'the','and','can','could','while','after','when','with','from','into','not','are','was','were','for','but','all','some','only','more','than','have','has','their','does','did','now','without','over','get','one','new'}
    for post in news:
        if post.get('feedname')!='steam_community_announcements':continue
        gid=str(post.get('gid',''));title=plain(post.get('title',''));url=post.get('url','');timestamp=post.get('date')
        if not gid.isdigit() or gid in seen or not title or len(title)>300 or not allowed(url):raise ValueError('Invalid official entry')
        if urlsplit(url).hostname in {'api.steampowered.com','www.reddit.com','reddit.com'}|LINK_CHECK_ONLY_PATHS.keys():raise ValueError('Not an official announcement destination')
        if type(timestamp) is not int or timestamp>now.timestamp()+300 or timestamp<1609459200:raise ValueError('Invalid announcement date')
        seen.add(gid);body=plain(post.get('contents',''))
        if not body:raise ValueError('Official post has no text')
        matches=[];words=set(re.findall(r'[a-z]{4,}',body.lower()))
        for issue in issues:
            tokens=set(re.findall(r'[a-z]{4,}',issue['title'].lower()))-stop
            if len(tokens&words)>=max(2,min(4,len(tokens))):matches.append(issue['id'])
        feature_matches=match_features(title+' '+body,features)
        limit=max(0,24-len(title.split()))
        items.append({'id':gid,'title':title,'url':url,'published_at':datetime.fromtimestamp(timestamp,timezone.utc).isoformat().replace('+00:00','Z'),'category':'Patch / update announcement' if re.search(r'\b(patch|hotfix|update \d)',title,re.I) else 'Developer / community announcement','excerpt':' '.join(body.split()[:min(18,limit)]),'content_sha256':hashlib.sha256((title+'\n'+body).encode()).hexdigest(),'body_sha256':hashlib.sha256(body.encode()).hexdigest(),'candidate_issue_ids':matches,'candidate_feature_ids':feature_matches,'review_state':'automatically_collected'})
    if not items:raise ValueError('No official announcements returned')
    return sorted(items,key=lambda p:p['published_at'],reverse=True)[:40]

def check(url,at):
    out={'checked_at':at,'scope':'accessibility_only'}
    try:
        code,final,raw=fetch(url);body=raw.decode('utf-8','replace');m=re.search(r'<title[^>]*>(.*?)</title>',body,re.S|re.I)
        out.update(http_status=code,final_url=final,title=plain(m[1])[:300] if m else '',source_available=code==200)
        cited=re.fullmatch(r'/app/3079210/discussions/[01]/([0-9]+)/',urlsplit(url).path) if urlsplit(url).hostname=='steamcommunity.com' else None
        reached=re.fullmatch(r'/app/3079210/discussions/[01]/([0-9]+)/',urlsplit(final).path) if urlsplit(final).hostname=='steamcommunity.com' else None
        if cited and (not reached or reached[1]!=cited[1]):
            out.update(source_available=False,destination_state='redirected_away_from_cited_thread',error='The cited discussion redirected to a different destination')
    except HTTPError as e:out.update(http_status=e.code,source_available=False,error='HTTP '+str(e.code))
    except Exception:out.update(http_status=None,source_available=False,error='Source could not be checked')
    return url,out

def source_link_targets(data,feature_data):
    """Collect current citations across the site without widening network permissions.

    Old replacement URLs and historical audit metadata are intentionally excluded.
    Feature and Catch Up citations resolve through the shared feature source list.
    Every URL retains its resource groups so coverage can be inspected separately
    from announcement freshness or factual review.
    """
    targets={};excluded={}
    def add(url,group,annotation=False):
        if not isinstance(url,str) or not url:return
        # Older reviewed_via fields sometimes hold review notes, not destinations.
        if annotation and not re.match(r'^[a-zA-Z][a-zA-Z0-9+.-]*://',url):return
        bucket=targets if allowed(url) else excluded
        bucket.setdefault(url,set()).add(group)
    for issue in data.get('issues',[]):
        for source in issue.get('sources',[]):
            for key in ('url','source_reviewed_via','reviewed_via'):
                add(source.get(key),'bug_evidence',annotation=key.endswith('via'))
    for source in feature_data.get('sources',[]):
        for key in ('url','source_reviewed_via','reviewed_via'):
            add(source.get(key),'feature_evidence',annotation=key.endswith('via'))
    for key,group in (('patch_notes','patch_notes'),('developer_updates','developer_updates')):
        for source in data.get(key,[]):
            for field in ('source_url','source_reviewed_via','reviewed_via','followup_source_url'):
                add(source.get(field),group,annotation=field.endswith('via'))
    add(data.get('latest_change',{}).get('url'),'latest_change')
    return ({url:sorted(groups) for url,groups in sorted(targets.items())},
            {url:sorted(groups) for url,groups in sorted(excluded.items())})

def collect_responses(issues,previous,now):
    import importlib.util
    module_path=Path(__file__).parent.parent/'hllv-source-discovery/enrich.py'
    spec=importlib.util.spec_from_file_location('hllv_source_responses',module_path)
    response_module=importlib.util.module_from_spec(spec);spec.loader.exec_module(response_module)
    return response_module.collect(issues,previous,now)

def collect_website(now,issues,features,items,previous):
    import importlib.util
    path=Path(__file__).with_name('official_website.py')
    spec=importlib.util.spec_from_file_location('hllv_official_website',path)
    website=importlib.util.module_from_spec(spec);spec.loader.exec_module(website)
    return website.collect(now,issues,features,items,previous)

def collect_announcements(data,feature_data,previous,now):
    """Check Steam and the publisher website independently; retain good history.

    A publisher website post can precede its Steam copy. Source collection does
    not promote a bug status or replace an editorial review in either case.
    """
    at=now.replace(microsecond=0).isoformat().replace('+00:00','Z')
    out={**previous,'last_attempt_at':at,
         'source':'Official Hell Let Loose: Vietnam website and Steam publisher announcements for app 3079210',
         'state':'ok','warnings':[]}
    monitors=previous.get('source_monitors',{})
    steam={**monitors.get('steam',{}),'last_attempt_at':at,'state':'unavailable','url':API}
    try:
        _,_,raw=fetch(API,8_000_000)
        items=normalize(raw,now,data['issues'],feature_data.get('features',[]))
        old={x['id']:x for x in previous.get('items',[])}
        for item in items:
            past=old.get(item['id'],{})
            item.update(source_type='steam_publisher_announcement',first_seen_at=past.get('first_seen_at',at),
                        last_changed_at=past.get('last_changed_at',at) if past.get('content_sha256')==item['content_sha256'] else at)
        combined={x['id']:x for x in previous.get('items',[])}
        combined.update({x['id']:x for x in items})
        out['items']=sorted(combined.values(),key=lambda p:p['published_at'],reverse=True)[:60]
        steam.update(state='ok',last_success_at=at,posts_returned=len(items),newest_published_at=items[0]['published_at'])
    except Exception as error:
        out['warnings'].append('Steam publisher feed could not be checked; previously collected posts retained. The official website is checked separately.')
        print('STEAM_FEED_UNAVAILABLE',type(error).__name__)
    try:
        result=collect_website(now,data['issues'],feature_data.get('features',[]),out.get('items',[]),monitors.get('website',{}))
    except Exception as error:
        # A website parser or network failure must not erase valid Steam posts.
        result={'items':out.get('items',[]),'monitor':{**monitors.get('website',{}),'last_attempt_at':at,'state':'unavailable'},
                'warnings':['Official website could not be checked; previously collected posts retained.']}
        print('WEBSITE_FEED_UNAVAILABLE',type(error).__name__)
    out['items']=result['items'][:60]
    out['warnings'].extend(result.get('warnings',[]))
    out['source_monitors']={'steam':steam,'website':result['monitor']}
    if steam['state']=='ok' and result['monitor']['state']=='ok':
        out['last_success_at']=at
    else:
        out['state']='feed_unavailable'
    return out

def main():
    ledger=ROOT/'data/issues.json';before=ledger.read_bytes();data=json.loads(before);now=datetime.now(timezone.utc);at=now.replace(microsecond=0).isoformat().replace('+00:00','Z')
    feature_path=ROOT/'data/features.json';feature_before=feature_path.read_bytes() if feature_path.exists() else None
    feature_data=json.loads(feature_before) if feature_before else {}
    features=feature_data.get('features',[])
    previous=json.loads(OUTPUT.read_text()) if OUTPUT.exists() else {'schema_version':1,'items':[],'last_success_at':None,'link_checks':{}}
    out=collect_announcements(data,feature_data,previous,now)
    out['schedule']='Nightly around 03:23 America/New_York'
    targets,excluded=source_link_targets(data,feature_data)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:checks=dict(pool.map(lambda u:check(u,at),targets))
    for url,result in checks.items():result['resource_groups']=targets[url]
    out['link_checks']={**previous.get('link_checks',{}),**checks}
    out['unreachable_links']=sum(not c.get('source_available',c['http_status']==200) for c in checks.values())
    out['link_check_coverage']={'checked_at':at,'scope':'Current bug, feature, patch, developer-update and latest-change citations; accessibility only',
        'referenced_urls':len(targets)+len(excluded),'checked_urls':len(checks),'failed_urls':out['unreachable_links'],
        'resource_groups':sorted({group for groups in targets.values() for group in groups}),
        'excluded_urls':[{'url':url,'resource_groups':groups,'reason':'outside_source_allowlist'} for url,groups in excluded.items()],
        'historical_checks_retained':len(set(previous.get('link_checks',{}))-set(targets))}
    if excluded:out['warnings'].append('Some current citations are outside the source-check allowlist and were not fetched; inspect link_check_coverage.')
    if out['unreachable_links']:out['warnings'].append('Some link checks failed. This does not establish deletion or invalidate older evidence.')
    # Reply-level monitoring is independent of announcement collection.
    import importlib.util
    out['response_monitor']=collect_responses(data['issues'],previous.get('response_monitor',{}),now)
    quality_path=Path(__file__).parent.parent/'hllv-source-responses/content_review.py'
    quality_spec=importlib.util.spec_from_file_location('hllv_response_content_review',quality_path)
    quality=importlib.util.module_from_spec(quality_spec);quality_spec.loader.exec_module(quality)
    quality.apply(out['response_monitor'])
    coverage=out['response_monitor']
    print('RESPONSE_COVERAGE',json.dumps({k:v for k,v in coverage.items() if k not in ('threads','discovery','affiliate_monitor')}))
    if coverage['state'] not in ('complete','no_monitored_threads'):
        out['warnings'].append('Discussion reply coverage is incomplete; inspect response_monitor for per-thread results. Announcement freshness does not establish discussion coverage.')
    # Bounded discovery is separate from existing-source coverage.
    discovery=coverage.get('discovery',{})
    if discovery.get('state') not in ('window_checked',):
        out['warnings'].append('Discovery is partial or has a backlog; this does not invalidate the separate existing-source check.')
    if feature_before is not None:assert feature_path.read_bytes()==feature_before,'Reviewed feature evidence changed during collection; retry from the current ledger'
    assert ledger.read_bytes()==before,'Reviewed bug evidence changed during collection; retry from the current ledger'
    tmp=OUTPUT.with_suffix('.tmp');tmp.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');tmp.replace(OUTPUT)
    print('SOURCE_COLLECTION',json.dumps({'state':out['state'],'posts':len(out['items']),'links_checked':len(checks),'unreachable_links':out['unreachable_links'],'last_success_at':out['last_success_at'],'reviewed_issue_records_unchanged':True}))
    Path('/tmp/hllv-source-result').write_text(out['state'])
if __name__=='__main__':main()
