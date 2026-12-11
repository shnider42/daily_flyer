import importlib.util,json,unittest,tempfile
from unittest.mock import patch
from datetime import datetime,timezone
from pathlib import Path
spec=importlib.util.spec_from_file_location('nightly',Path(__file__).with_name('nightly.py'));n=importlib.util.module_from_spec(spec);spec.loader.exec_module(n)
class FeedTests(unittest.TestCase):
 def fixture(self,**extra):return json.dumps({'appnews':{'appid':3079210,'newsitems':[{'gid':'12345','date':1791367263,'title':'Patch 1.6 announcement','url':'https://steamcommunity.com/games/3079210/announcements/detail/12345','feedname':'steam_community_announcements','contents':'<p>Publisher text with crashes and stability corrections.</p><script>never run me</script>',**extra}]}}).encode()
 def test_safe_preview_and_matches(self):
  a=n.normalize(self.fixture(),datetime(2026,10,12,tzinfo=timezone.utc),[{'id':'HLLV-003','title':'Crashes and stability'}])[0]
  self.assertLessEqual(len(a['title'].split())+len(a['excerpt'].split()),24);self.assertNotIn('never run',a['excerpt']);self.assertEqual(a['candidate_issue_ids'],['HLLV-003']);self.assertEqual(a['review_state'],'automatically_collected')
 def test_untrusted_urls(self):
  for url in ['http://steamcommunity.com/x','https://steamcommunity.com.evil.invalid/x','https://user:pass@steamcommunity.com/x','https://127.0.0.1/x','https://steamcommunity.com:8443/x']:
   self.assertFalse(n.allowed(url))
   with self.assertRaises(ValueError):n.normalize(self.fixture(url=url),datetime.now(timezone.utc),[])
 def test_reviewed_sony_article_is_link_check_only(self):
  article='https://blog.playstation.com/2026/11/13/qssr-arrives-in-marvels-spider-man-2-control-resonant-the-finals-arc-raiders-and-hell-let-loose-vietnam'
  self.assertTrue(n.allowed(article));self.assertTrue(n.allowed(article+'/'))
  for url in ['https://blog.playstation.com/unreviewed-article',article.replace('blog.playstation.com','blog.playstation.com.evil.invalid'),article.replace('https:','http:'),article.replace('https://','https://user@'),article.replace('blog.playstation.com','blog.playstation.com:444')]:
   self.assertFalse(n.allowed(url))
  # A forged feed name does not turn this external statement into Steam news.
  with self.assertRaisesRegex(ValueError,'Not an official announcement destination'):
   n.normalize(self.fixture(url=article,feedname='steam_community_announcements'),datetime.now(timezone.utc),[])
 def test_discussion_redirect_is_not_a_successful_evidence_check(self):
  source='https://steamcommunity.com/app/3079210/discussions/1/590691913363920015/?ctp=1#c12345'
  with patch.object(n,'fetch',return_value=(200,'https://steamcommunity.com/app/3079210/discussions/1/',b'<title>Forum index</title>')):
   url,result=n.check(source,'2026-12-09T02:00:00Z')
  self.assertEqual(url,source);self.assertEqual(result['http_status'],200)
  self.assertFalse(result['source_available']);self.assertEqual(result['destination_state'],'redirected_away_from_cited_thread')
  # A different page or forum section for the same topic preserves source identity.
  with patch.object(n,'fetch',return_value=(200,source.replace('/discussions/1/','/discussions/0/'),b'<title>Same thread</title>')):
   _,result=n.check(source,'2026-12-09T02:00:00Z')
  self.assertTrue(result['source_available'])
 def test_resource_sources_are_deduplicated_and_all_resource_groups_are_checked(self):
  shared='https://www.hellletloose.com/blog/shared'
  direct='https://steamcommunity.com/games/3079210/announcements/detail/12345'
  mirror='https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/67890'
  followup='https://www.hellletloose.com/blog/followup'
  data={'issues':[{'sources':[{'url':shared,'source_reviewed_via':direct,'reviewed_via':'Previously reviewed through public indexed text.','original_url':'https://www.hellletloose.com/blog/replaced'}]}],
   'patch_notes':[{'source_url':shared,'followup_source_url':followup}],
   'developer_updates':[{'source_url':shared,'source_reviewed_via':mirror}],
   'latest_change':{'url':shared},'source_access_history':[{'url':'https://www.hellletloose.com/blog/historical'}]}
  features={'sources':[{'url':shared,'reviewed_via':mirror}]}
  targets,excluded=n.source_link_targets(data,features)
  self.assertEqual(set(targets),{shared,direct,mirror,followup})
  self.assertEqual(targets[shared],['bug_evidence','developer_updates','feature_evidence','latest_change','patch_notes'])
  self.assertEqual(targets[mirror],['developer_updates','feature_evidence'])
  self.assertEqual(excluded,{})
 def test_resource_sources_do_not_widen_allowlist_or_trust_malformed_urls(self):
  blocked='https://unreviewed.invalid/article'
  article='https://blog.playstation.com/2026/11/13/qssr-arrives-in-marvels-spider-man-2-control-resonant-the-finals-arc-raiders-and-hell-let-loose-vietnam'
  targets,excluded=n.source_link_targets({'issues':[]},{'sources':[{'url':article},{'url':blocked}]})
  self.assertEqual(targets,{article:['feature_evidence']})
  self.assertEqual(excluded,{blocked:['feature_evidence']})
  for url in [None,{},'https://steamcommunity.com:invalid/x','https://[invalid/x']:
   self.assertFalse(n.allowed(url))
 def test_run_records_feature_and_patch_link_coverage_without_mutating_evidence(self):
  with tempfile.TemporaryDirectory() as folder:
   root=Path(folder);(root/'data').mkdir()
   release='https://www.hellletloose.com/blog/release';feature='https://www.hellletloose.com/blog/feature'
   raw=json.dumps({'issues':[],'patch_notes':[{'source_url':release}]}).encode()
   feature_raw=json.dumps({'features':[],'sources':[{'url':feature}]}).encode()
   (root/'data/issues.json').write_bytes(raw);(root/'data/features.json').write_bytes(feature_raw)
   def fake_check(url,at):return url,{'checked_at':at,'scope':'accessibility_only','http_status':200}
   with patch.object(n,'ROOT',root),patch.object(n,'OUTPUT',root/'official-feed.json'),patch.object(n,'fetch',return_value=(200,n.API,self.fixture())),patch.object(n,'collect_website',side_effect=lambda now,issues,features,items,previous: {'items':items,'monitor':{'state':'ok','last_success_at':now.isoformat()},'warnings':[]}),patch.object(n,'check',side_effect=fake_check),patch.object(n,'collect_responses',return_value={'schema_version':1,'state':'no_monitored_threads','threads':[],'discovery':{'state':'window_checked'}}):n.main()
   saved=json.loads((root/'official-feed.json').read_text())
   self.assertEqual(set(saved['link_checks']),{release,feature})
   self.assertEqual(saved['link_check_coverage']['checked_urls'],2)
   self.assertEqual(saved['link_checks'][feature]['resource_groups'],['feature_evidence'])
   self.assertEqual((root/'data/issues.json').read_bytes(),raw)
   self.assertEqual((root/'data/features.json').read_bytes(),feature_raw)
 def test_empty_wrong_and_future(self):
  for raw in [b'{}',b'{"appnews":{"appid":3079210,"newsitems":[]}}',self.fixture(date=9999999999)]:
   with self.assertRaises(ValueError):n.normalize(raw,datetime.now(timezone.utc),[])
 def test_filter_nonofficial(self):
  with self.assertRaises(ValueError):n.normalize(self.fixture(feedname='gaming_news'),datetime.now(timezone.utc),[])
 def test_content_changes_detectable(self):
  a=n.normalize(self.fixture(),datetime.now(timezone.utc),[])[0];b=n.normalize(self.fixture(contents='Changed official text'),datetime.now(timezone.utc),[])[0]
  self.assertNotEqual(a['content_sha256'],b['content_sha256'])
 def test_website_post_is_retained_when_steam_is_unavailable(self):
  now=datetime(2026,12,11,14,tzinfo=timezone.utc)
  old={'schema_version':1,'items':[],'last_success_at':'2026-12-10T13:00:00Z'}
  post={'id':'publisher:536585131244','title':'Hotfix 2.0.1','published_at':'2026-12-11T10:17:25Z'}
  website={'items':[post],'monitor':{'state':'ok','last_success_at':'2026-12-11T14:00:00Z'},'warnings':[]}
  with patch.object(n,'fetch',side_effect=RuntimeError('Steam offline')),patch.object(n,'collect_website',return_value=website):
   result=n.collect_announcements({'issues':[]},{'features':[]},old,now)
  self.assertEqual(result['items'],[post])
  self.assertEqual(result['last_success_at'],old['last_success_at'])
  self.assertEqual(result['source_monitors']['website']['state'],'ok')
  self.assertEqual(result['source_monitors']['steam']['state'],'unavailable')
  self.assertEqual(result['state'],'feed_unavailable')
  self.assertEqual(old['items'],[])
 def test_steam_post_survives_website_failure(self):
  now=datetime(2026,12,11,14,tzinfo=timezone.utc)
  old={'schema_version':1,'items':[],'last_success_at':'2026-12-10T13:00:00Z'}
  with patch.object(n,'fetch',return_value=(200,n.API,self.fixture())),patch.object(n,'collect_website',side_effect=ValueError('Website changed')):
   result=n.collect_announcements({'issues':[]},{'features':[]},old,now)
  self.assertEqual(result['items'][0]['id'],'12345')
  self.assertEqual(result['source_monitors']['steam']['state'],'ok')
  self.assertEqual(result['source_monitors']['website']['state'],'unavailable')
  self.assertEqual(result['last_success_at'],old['last_success_at'])
  self.assertTrue(any('website' in x for x in result['warnings']))
 def test_complete_collection_advances_collection_time_only(self):
  now=datetime(2026,12,11,14,tzinfo=timezone.utc)
  data={'generated_at':'2026-12-08','issues':[]}
  old={'schema_version':1,'items':[],'last_success_at':None}
  with patch.object(n,'fetch',return_value=(200,n.API,self.fixture())),patch.object(n,'collect_website',side_effect=lambda now,issues,features,items,previous: {'items':items,'monitor':{'state':'ok'},'warnings':[]}):
   result=n.collect_announcements(data,{'features':[]},old,now)
  self.assertEqual(result['last_success_at'],'2026-12-11T14:00:00Z')
  self.assertEqual(result['state'],'ok')
  self.assertEqual(data,{'generated_at':'2026-12-08','issues':[]})
 def test_failed_feed_preserves_previous_success_and_ledger(self):
  with tempfile.TemporaryDirectory() as folder:
   root=Path(folder);(root/'data').mkdir();raw=b'{"issues":[]}';(root/'data/issues.json').write_bytes(raw)
   old={'schema_version':1,'items':[{'id':'12345','title':'Previous announcement','published_at':'2026-10-07T12:00:00Z'}],'last_success_at':'2026-10-07T13:00:00Z','link_checks':{}}
   (root/'official-feed.json').write_text(json.dumps(old))
   with patch.object(n,'ROOT',root),patch.object(n,'OUTPUT',root/'official-feed.json'),patch.object(n,'fetch',side_effect=RuntimeError('offline')),patch.object(n,'collect_website',side_effect=RuntimeError('offline')), patch.object(n,'collect_responses',return_value={'schema_version':1,'state':'unavailable','threads':[]}):n.main()
   saved=json.loads((root/'official-feed.json').read_text());self.assertEqual(saved['last_success_at'],old['last_success_at']);self.assertEqual(saved['items'],old['items']);self.assertEqual(saved['state'],'feed_unavailable');self.assertEqual((root/'data/issues.json').read_bytes(),raw)
if __name__=='__main__':unittest.main(verbosity=2)
