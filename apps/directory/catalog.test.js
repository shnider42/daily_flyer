import test from 'node:test';
import {PACKAGES,DEEP_GAMES,PROTOTYPES,validatePackages} from './packages.js';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {migrateFavorites,selectProjects,formatAddedDate,validateCatalog,projectLink,featureWeek,featureEdition,featuredProjects,DEVICE_LABELS,pocketSections,RACING_SERIES} from './catalog.js';
import {ART_KEYS,renderArtwork} from './artwork.js';
const catalog=JSON.parse(await readFile(new URL('./projects.json',import.meta.url),'utf8'));
test('every catalog entry has a launch destination and matching artwork',()=>{
  validateCatalog(catalog);
  for(const p of catalog){assert.ok(ART_KEYS.includes(p.art),p.id);assert.match(renderArtwork(p),/<svg/);assert.equal(new URL(projectLink(p)).protocol,'https:');}
});
test('the two sports routes open the intended sport instead of the same default game',()=>{
  for(const id of ['hockey','soccer'])assert.equal(new URL(catalog.find(p=>p.id===id).url).searchParams.get('sport'),id);
});
test('old names and URLs find the canonical projects',()=>{
  assert.deepEqual(selectProjects(catalog,{query:'PGI'}).map(p=>p.id),['gridiron']);
  assert.deepEqual(selectProjects(catalog,{query:'Dead Air'}).map(p=>p.id),['night-transfer']);
  assert.deepEqual(selectProjects(catalog,{query:'music-master.onrender.com'}).map(p=>p.id),['sleeve-notes']);
  assert.deepEqual(selectProjects(catalog,{query:'billiards'}).map(p=>p.id),['corner-pocket']);
  assert.deepEqual(selectProjects(catalog,{query:'parachute'}).map(p=>p.id),['pocket-wingsuit','skyward']);
});
test('type, search and favorites compose without showing unrelated entries',()=>{
  const selected=selectProjects(catalog,{type:'games',query:'pocket',favoritesOnly:true},new Set(['soccer','dayboard']));
  assert.deepEqual(selected.map(p=>p.id),['soccer']);
  assert.deepEqual(selectProjects(catalog,{favoritesOnly:true},new Set()),[]);
});
test('newest and oldest are true date orders, with missing dates last',()=>{
  const sample=[{...catalog[0],id:'unknown',datePrecision:'unknown',createdAt:null},{...catalog[1],id:'older',createdAt:'2025-12-31'},{...catalog[2],id:'newer',createdAt:'2026-01-01'}];
  assert.deepEqual(selectProjects(sample,{sort:'newest'}).map(p=>p.id),['newer','older','unknown']);
  assert.deepEqual(selectProjects(sample,{sort:'oldest'}).map(p=>p.id),['older','newer','unknown']);
});
test('approximate dates never present a fictional exact day',()=>{
  const irish=catalog.find(p=>p.id==='irish-today');assert.equal(formatAddedDate(irish),'~ Mar 2026');
  assert.equal(formatAddedDate({createdAt:'2026-11-08',datePrecision:'day'}),'Nov 8, 2026');
});
test('recent updates surface older projects without changing their creation order',()=>{
  const {updatedAt: _updated, updateSummary: _summary, updateSource: _source, ...base}=catalog.find(p=>p.id==='dsl');
  const sample=[
    {...base,id:'older-updated',createdAt:'2026-09-01',updatedAt:'2026-11-14'},
    {...base,id:'new-release',createdAt:'2026-11-12'},
    {...base,id:'earlier-update',createdAt:'2026-10-01',updatedAt:'2026-11-10'},
    {...base,id:'unrecorded',createdAt:null,datePrecision:'unknown'}
  ];
  assert.deepEqual(selectProjects(sample,{sort:'updated'}).map(p=>p.id),['older-updated','new-release','earlier-update','unrecorded']);
  assert.deepEqual(selectProjects(sample,{sort:'newest'}).map(p=>p.id),['new-release','earlier-update','older-updated','unrecorded']);
});
test('game subtype filter distinguishes sports from the other games',()=>{
  assert.deepEqual(selectProjects(catalog,{type:'games',kind:'Sports',sort:'name'}).map(p=>p.id),[
    'corner-pocket','pocket-atv','pocket-baseball','pocket-boxing','total-chaos','pocket-basketball',
    'pocket-downhill','pocket-golf','gridiron','hockey','pocket-indoor-football','pocket-peloton','pocket-pow','pocket-racing','pocket-skate','soccer',
    'volleyball','shenanigans-golf','sunday-broadcast'
  ]);
});


function sampleProject(id,type='games',best='both',featureWeight=3) {
  return {id,title:id,type,subtype:'Example',art:'dsl',url:`https://example.com/${id}`,linkKind:'app',createdAt:'2020-01-01',datePrecision:'day',device:{best,note:'A device recommendation.'},featureEligible:true,featureWeight};
}
const sampleTypes=['games','tools','catch-up','stories'];
const variedCatalog=sampleTypes.flatMap(type=>['mobile','desktop','both'].flatMap(best=>[1,2].map(n=>sampleProject(`${type}-${best}-${n}`,type,best))));
const featureIds=entries=>entries.map(p=>p.id);
const sortedFeatureIds=entries=>featureIds(entries).sort();
const weekDate=index=>new Date(Date.UTC(2026,10,23+index*7,17));

test('feature weeks switch at Monday midnight New York, including DST and year boundaries',()=>{
  assert.equal(featureWeek(new Date('2026-11-23T04:59:59Z')),'2026-11-16');
  assert.equal(featureWeek(new Date('2026-11-23T05:00:00Z')),'2026-11-23');
  assert.equal(featureWeek(new Date('2026-03-09T03:59:59Z')),'2026-03-02');
  assert.equal(featureWeek(new Date('2026-03-09T04:00:00Z')),'2026-03-09');
  assert.equal(featureWeek(new Date('2026-11-02T04:59:59Z')),'2026-10-26');
  assert.equal(featureWeek(new Date('2026-11-02T05:00:00Z')),'2026-11-02');
  assert.equal(featureWeek(new Date('2027-01-01T12:00:00Z')),'2026-12-28');
  assert.throws(()=>featureWeek(new Date('invalid')),RangeError);
});

test('the same week has the same weighted picks regardless of time or catalog order',()=>{
  const expected=featureEdition(variedCatalog,new Date('2026-11-23T05:00:00Z'));
  assert.deepEqual(featureEdition([...variedCatalog].reverse(),new Date('2026-11-30T04:59:59Z')),expected);
  assert.deepEqual(featureIds(featuredProjects(variedCatalog,weekDate(0))),featureIds(expected.projects));
  assert.equal(expected.week,'2026-11-23');
  assert.equal(expected.projects.length,3);
  assert.equal(new Set(featureIds(expected.projects)).size,3);
});

test('weekly picks mix types, rotate all categories and avoid repeating the same trio',()=>{
  let previous=[];
  const seen=new Set();
  for(let index=0;index<104;index++) {
    const entries=featureEdition(variedCatalog,weekDate(index)).projects;
    assert.equal(entries.length,3);
    assert.equal(new Set(entries.map(p=>p.type)).size,3);
    assert.notDeepEqual(sortedFeatureIds(entries),previous);
    previous=sortedFeatureIds(entries);
    entries.forEach(p=>seen.add(p.type));
  }
  assert.deepEqual([...seen].sort(),sampleTypes.slice().sort());
});

test('device editions recur occasionally, remain global, and only contain suitable recommendations',()=>{
  assert.deepEqual([0,1,2,3].map(index=>featureEdition(variedCatalog,weekDate(index)).focus),['all','mobile','all','desktop']);
  for(let index=0;index<12;index++) {
    const edition=featureEdition(variedCatalog,weekDate(index));
    if(edition.focus==='all') continue;
    assert.ok(edition.projects.every(p=>p.device.best===edition.focus||p.device.best==='both'));
    assert.equal(new Set(edition.projects.map(p=>p.type)).size,3);
  }
  const noMobile=variedCatalog.map(p=>({...p,device:{...p.device,best:'desktop'}}));
  assert.equal(featureEdition(noMobile,weekDate(1)).focus,'all');
  const mobileGamesOnly=variedCatalog.map(p=>({...p,device:{...p.device,best:p.type==='games'?'mobile':'desktop'}}));
  assert.equal(featureEdition(mobileGamesOnly,weekDate(1)).focus,'all');
});

test('weights increase exposure while leaving lighter themes a real chance',()=>{
  const pool=sampleTypes.flatMap(type=>[sampleProject(`${type}-strong`,type,'both',5),sampleProject(`${type}-light-a`,type,'both',1),sampleProject(`${type}-light-b`,type,'both',1)]);
  const counts=new Map(pool.map(p=>[p.id,0]));
  for(let index=0;index<520;index++) for(const p of featuredProjects(pool,weekDate(index))) counts.set(p.id,counts.get(p.id)+1);
  for(const type of sampleTypes) {
    const strong=counts.get(`${type}-strong`),lightA=counts.get(`${type}-light-a`),lightB=counts.get(`${type}-light-b`);
    assert.ok(strong>2*lightA&&strong>2*lightB,`${type}: ${strong}, ${lightA}, ${lightB}`);
    assert.ok(lightA>0&&lightB>0);
  }
});

test('features handle small catalogs, disabled entries and source-only destinations',()=>{
  const one=sampleProject('one'),two=sampleProject('two','tools');
  assert.deepEqual(featuredProjects([],weekDate(0)),[]);
  assert.equal(featuredProjects([one],weekDate(0)).length,1);
  assert.equal(featuredProjects([one,two],weekDate(0)).length,2);
  const pool=[one,two,sampleProject('three'),sampleProject('four'),sampleProject('disabled','stories','both',0),{...sampleProject('source','stories'),linkKind:'source'}];
  for(let index=0;index<8;index++) {
    const selected=featuredProjects(pool,weekDate(index));
    assert.equal(selected.length,3);
    assert.equal(new Set(selected.map(p=>p.type)).size,2);
    assert.ok(selected.every(p=>!['disabled','source'].includes(p.id)));
  }
});

test('device filters compose with category, search and favorites and include both-device themes',()=>{
  const pool=[sampleProject('touch','tools','mobile'),sampleProject('keys','tools','desktop'),sampleProject('flexible','tools','both'),sampleProject('game','games','both')];
  assert.deepEqual(featureIds(selectProjects(pool,{device:'mobile',sort:'name'})),['flexible','game','touch']);
  assert.deepEqual(featureIds(selectProjects(pool,{device:'desktop',sort:'name'})),['flexible','game','keys']);
  assert.deepEqual(featureIds(selectProjects(pool,{device:'both',sort:'name'})),['flexible','game']);
  assert.deepEqual(featureIds(selectProjects(pool,{type:'tools',device:'mobile',query:'flex',favoritesOnly:true},new Set(['flexible','keys','game']))),['flexible']);
  assert.deepEqual(selectProjects(pool,{device:'unsupported'}),[]);
  assert.deepEqual(Object.keys(DEVICE_LABELS),['mobile','desktop','both']);
});

test('every theme has actionable device metadata and an explicit valid feature weight',()=>{
  const valid=sampleProject('valid');
  assert.deepEqual(validateCatalog([valid]),[valid]);
  for(const device of [undefined,{best:'unsupported',note:'Reason'},{best:'toString',note:'Reason'},{best:'mobile',note:''},{best:'desktop',note:1}]) assert.throws(()=>validateCatalog([{...valid,device}]),/device recommendation/);
  for(const featureWeight of [undefined,-1,6,Infinity,NaN,2.5,'3']) assert.throws(()=>validateCatalog([{...valid,featureWeight}]),/feature weight/);
  assert.doesNotThrow(()=>validateCatalog([{...valid,featureWeight:0}]));
  assert.doesNotThrow(()=>validateCatalog([{...valid,featuredRank:99}]));
});


test('focus and category rotation stay independent, while mixed editions serve both devices',()=>{
  for(const focus of ['all','mobile','desktop']) {
    const seen=new Set();
    for(let index=0;index<32;index++) {
      const edition=featureEdition(variedCatalog,weekDate(index));
      if(edition.focus!==focus) continue;
      edition.projects.forEach(p=>seen.add(p.type));
      if(focus==='all') {
        assert.ok(edition.projects.some(p=>['mobile','both'].includes(p.device.best)));
        assert.ok(edition.projects.some(p=>['desktop','both'].includes(p.device.best)));
      }
    }
    assert.deepEqual([...seen].sort(),sampleTypes.slice().sort(),focus);
  }
});

test('the published catalog keeps three distinct categories and changes its weekly trio',()=>{
  let previous=[];
  for(let index=0;index<104;index++) {
    const edition=featureEdition(catalog,weekDate(index));
    assert.equal(edition.projects.length,3);
    assert.equal(new Set(edition.projects.map(p=>p.type)).size,3);
    assert.notDeepEqual(sortedFeatureIds(edition.projects),previous);
    previous=sortedFeatureIds(edition.projects);
    if(edition.focus==='all') {
      assert.ok(edition.projects.some(p=>['mobile','both'].includes(p.device.best)));
      assert.ok(edition.projects.some(p=>['desktop','both'].includes(p.device.best)));
    }
  }
});


test('OverDem0 retains RLCS historical search and one canonical card',()=>{
  const entry=catalog.find(p=>p.id==='rlcs');
  assert.equal(entry.title,'OverDem0');
  assert.match(entry.description,/Polish/);
  assert.equal(catalog.filter(p=>p.id==='rlcs').length,1);
  assert.deepEqual(selectProjects(catalog,{query:'RLCS Catch Up'}).map(p=>p.id),['rlcs']);
  assert.deepEqual(selectProjects(catalog,{query:'OverDem0'}).map(p=>p.id),['rlcs']);
});

 test('default sort is recently updated and Pocket titles are mobile-first',()=>{
  assert.deepEqual(selectProjects(catalog).map(p=>p.id),selectProjects(catalog,{sort:'updated'}).map(p=>p.id));
  for(const p of catalog.filter(p=>/pocket/i.test(p.title))) assert.equal(p.device.best,'mobile',p.title);
});

test('each Pocket Racing favorite and copied launch URL selects the intended series',()=>{
  const series=[
    ['pocket-formula','formula','F1 Racing'],
    ['pocket-stock','stock','NASCAR'],
    ['pocket-chariots','chariot','chariot.html'],
    ['pocket-bikes','bike','MotoGP'],
    ['pocket-pods','pod','Shard Canyon'],
    ['pocket-atvs','atv','Circuit ATVs'],
    ['pocket-prototypes','prototype','Port Lumiere'],
    ['pocket-tuners','tuner','Supra Mk4'],
    ['pocket-rally','rally','Spruce Run'],
    ['total-chaos','chaos','The Great Escape']
  ];
  const results=selectProjects(catalog,{query:'Pocket Racing',type:'games',kind:'Sports',device:'mobile'});
  assert.deepEqual(featureIds(results),['pocket-racing']);
  assert.equal(results[0].starts.length,9);
  assert.match(renderArtwork(results[0]),/NINE SERIES/);
  const favorites=migrateFavorites(catalog,new Set(series.map(([id])=>id)));
  assert.deepEqual([...favorites].sort(),['pocket-racing','total-chaos']);
  for(const [legacy,slug,alias] of series){
    const link='https://dfe-pocket-formula.onrender.com/?series='+slug;
    const id=slug==='chaos'?'total-chaos':'pocket-racing';
    for(const filter of [{series:slug},{query:link},{query:alias},{query:legacy}]){
      const matches=selectProjects(catalog,{type:'pocket',group:'racing',...filter,favoritesOnly:true},favorites);
      assert.deepEqual(featureIds(matches),[id],JSON.stringify(filter));
      assert.equal(projectLink(matches[0]),link,JSON.stringify(filter));
    }
  }
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Nordschleife'})),['pocket-racing']);
  assert.equal(catalog.filter(p=>p.url.includes('dfe-pocket-formula-race')).length,0);
});
test('Tuners uses the shared racing card while Pocket Chaos keeps its own mixed-grid start',()=>{
  const base='https://dfe-pocket-formula.onrender.com/?series=';
  const saved=migrateFavorites(catalog,new Set(['pocket-tuners']));
  assert.deepEqual([...saved],['pocket-racing']);
  for(const query of ['Pocket Tuners','Pocket Racing Tuners','Toyota Supra Mk4','Viper GTS',
    'WRX STi','Evo IX','RX-7 FD','300ZX','S2000','Integra Type R','Tuners Laguna Seca']){
    const matches=selectProjects(catalog,{query});
    assert.deepEqual(featureIds(matches),['pocket-racing'],query);
    assert.equal(projectLink(matches[0]),base+'tuner',query);
    assert.match(matches[0].description,/eight road cars/);
    assert.deepEqual(matches[0].starts.map(s=>s.url),['tuner','tuner&track=suzuka','tuner&track=laguna'].map(path=>base+path));
  }
  const mixed=selectProjects(catalog,{query:'Pocket Chaos Tuners'});
  assert.deepEqual(featureIds(mixed),['total-chaos']);
  assert.equal(projectLink(mixed[0]),base+'chaos');
  assert.ok(mixed[0].starts.some(s=>s.url===base+'chaos&vehicle=tuner'));
  assert.deepEqual(selectProjects(catalog,{query:'Pocket Chaos',favoritesOnly:true},saved),[]);
});
test('the catalog refresh preserves the approved Featured pool and cites each release',()=>{
  assert.deepEqual(sortedFeatureIds(catalog.filter(p=>p.featureEligible===true)),[
    'ball-knowledge','breach','chalk','dayboard','dsl','farwake','further-in','gridiron',
    'huddle','infierno','northline','pocket-baseball','saltbound','skyward','soccer'
  ]);
  for(const p of catalog){
    assert.ok(p.updatedAt && p.updatedAt>=p.createdAt,p.id);
    assert.ok(p.updateSummary?.trim(),p.id);
    assert.match(p.updateSource,/^https:\/\/github\.com\/shnider42\/daily_flyer\/commit\/[0-9a-f]{40}$/,p.id);
  }
  for(const id of ['moneyboard','chalk','pocket-basketball','hollow-reach','the-long-reckoning','huddle-soccer']){
    assert.ok(catalog.find(p=>p.id===id).updatedAt>='2026-12-11',id);
  }
  const [baseball]=selectProjects(catalog,{query:'Yankee Stadium'});
  assert.equal(baseball.id,'pocket-baseball');
  assert.equal(baseball.createdAt,'2026-11-12');
  assert.ok(baseball.updatedAt>='2026-12-18');
  assert.ok(catalog.find(p=>p.id==='gridiron').updatedAt>='2026-12-14');
});

test('Pocket ATV keeps its own 3D entry when the circuit ATVs are available',()=>{
  for(const query of ['Pocket ATV','Train Yard','Red Mesa','Timberline','quad racing','offroad','ATV multiplayer']){
    const matches=selectProjects(catalog,{query,type:'pocket',group:'3d',device:'mobile'});
    assert.deepEqual(featureIds(matches),['pocket-atv'],query);
  }
  for(const query of ['ATV','Red Mesa','ATV multiplayer']){
    assert.deepEqual(sortedFeatureIds(selectProjects(catalog,{query})),['pocket-atv','pocket-racing']);
  }
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Pocket ATV'})),['pocket-atv']);
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Pocket ATVs'})),['pocket-racing']);
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Train Yard'})),['pocket-atv']);
  const game=catalog.find(p=>p.id==='pocket-atv');
  assert.equal(projectLink(game),'https://dfe-pocket-atv.onrender.com/');
  assert.equal(game.art,game.id);
  assert.equal(game.createdAt,'2026-12-19');
  assert.equal(game.featureEligible,false);
  assert.equal(catalog.filter(p=>p.url===game.url).length,1);
  assert.ok(selectProjects(catalog,{query:'racing'}).includes(game));
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'POCKET   racing 5v5'})),['total-chaos']);
});

test('all Pocket titles appear once in their own group, including Total Chaos, Corner Pocket and Riftburn',()=>{
  const pocket=selectProjects(catalog,{type:'pocket'});
  assert.deepEqual(sortedFeatureIds(pocket),sortedFeatureIds(catalog.filter(p=>/pocket/i.test(p.title)||['c4-cup','total-chaos','riftburn','dewdrop-garden'].includes(p.id))));
  assert.deepEqual(featureIds(pocket.filter(p=>p.type!=='games')),['pocket-broadcast']);
  const shelves=pocketSections(pocket);
  assert.deepEqual(shelves.map(s=>[s.group,s.count]),[['racing',2],['3d',13],['2d',8]]);
  assert.deepEqual(sortedFeatureIds(shelves.flatMap(s=>s.sections.flatMap(part=>part.games))),sortedFeatureIds(pocket));
  assert.deepEqual(sortedFeatureIds(shelves[0].sections[0].games),['pocket-racing','total-chaos']);
  for(const group of ['3d','2d']){
    const games=selectProjects(catalog,{type:'pocket',group});
    assert.deepEqual(sortedFeatureIds(games),sortedFeatureIds(selectProjects(catalog,{query:'Pocket '+group})));
  }
  assert.deepEqual(sortedFeatureIds(selectProjects(catalog,{type:'pocket',group:'3d'})),
    ['c4-cup','corner-pocket','dewdrop-garden','pocket-atv','pocket-baseball','pocket-downhill','pocket-golf','pocket-grove','pocket-peloton','pocket-pow','pocket-skate','pocket-wingsuit','riftburn']);
  const favs=new Set(['pocket-atv','pocket-rally','pocket-baseball','northline']);
  assert.deepEqual(featureIds(selectProjects(catalog,{type:'pocket',group:'racing',favoritesOnly:true},migrateFavorites(catalog,favs))),['pocket-racing']);
});

test('racing series and alternate starts resolve to the correct game',()=>{
  const rally=catalog.find(p=>p.id==='pocket-racing');
  assert.equal(new Set(RACING_SERIES).size,10);
  for(const query of ['Pocket Rally','Pocket Racing Rally','Copper Wash','North Sound']){
    assert.deepEqual(featureIds(selectProjects(catalog,{query})),['pocket-racing']);
  }
  for(const p of catalog.filter(p=>p.starts)){
    for(const start of p.starts){
      const url=new URL(start.url);
      assert.equal(url.origin,new URL(p.url).origin);
      if(p.pocket==='racing'&&url.searchParams.has('series'))assert.equal(url.searchParams.get('series'),start.series??p.series);
      assert.deepEqual(featureIds(selectProjects(catalog,{query:start.url})),[p.id]);
    }
  }
  assert.throws(()=>validateCatalog([{...rally,series:'bike'}]),/series/);
  assert.throws(()=>validateCatalog([{...rally,pocket:'sports'}]),/Pocket group/);
  assert.throws(()=>validateCatalog([{...rally,starts:[{...rally.starts[0],url:'https://example.com/'},...rally.starts.slice(1)]}]),/alternate start/);
});

test('football on the racetrack and fantasy football open their own destinations',()=>{
  for(const query of ['5v5 football','paramedics','manual snap','football scoreboard']){
    const results=selectProjects(catalog,{type:'games',query});
    assert.deepEqual(featureIds(results),['total-chaos'],query);
    assert.equal(new URL(projectLink(results[0])).searchParams.get('series'),'chaos');
  }
  const [fantasy]=selectProjects(catalog,{type:'catch-up',query:'Fantasy Catch Up'});
  assert.equal(fantasy.id,'roster-radar');
  assert.ok(fantasy.updatedAt>='2026-12-19');
});

test('Pocket Pow is one mobile sports game for both skiing and snowboarding',()=>{
  for(const query of ['Pocket Pow','downhill skiing','snowboarding','Pocket Pow Chaos','ski patrol','snow rockets']){
    const results=selectProjects(catalog,{query,type:'games',kind:'Sports',device:'mobile'});
    assert.deepEqual(featureIds(results),['pocket-pow']);
    assert.equal(projectLink(results[0]),'https://dfe-pocket-pow.onrender.com/');
    assert.equal(results[0].art,'pocket-pow');
    assert.equal(results[0].createdAt,'2026-12-19');
  }
});

test('ThrowScope and Midnight Wire have distinct launch pages and New York release dates',()=>{
  for(const [id,query,type,day] of [
    ['throwscope','Throw Scope','tools','2026-12-16'],
    ['midnight-wire','treaty','games','2026-12-15']
  ]){
    const results=selectProjects(catalog,{query,type});
    assert.deepEqual(featureIds(results),[id]);
    assert.equal(projectLink(results[0]),'https://dfe-'+id+'.onrender.com/');
    assert.equal(results[0].createdAt,day);
    assert.equal(results[0].art,id);
  }
});

test('Pocket Skate opens the public game from mobile sports searches',()=>{
  const results=selectProjects(catalog,{query:'skateboarding',type:'games',kind:'Sports',device:'mobile'});
  assert.deepEqual(results.map(p=>p.id),['pocket-skate']);
  assert.equal(projectLink(results[0]),'https://dfe-pocket-skate.onrender.com/');
  assert.equal(results[0].art,'pocket-skate');
  assert.equal(results[0].featureEligible,false);
  assert.equal(catalog.filter(p=>p.url===results[0].url).length,1);
});

test('new standalone games launch from the Games library on mobile and desktop',()=>{
  for(const [id,query] of [['kirby-no','Kirby No'],['you-are-traffic','Charles Circle'],['allston-christmas','moving day']]){
    const game=catalog.find(p=>p.id===id);
    assert.equal(game.art,id);
    assert.ok(!game.pocket);
    assert.equal(projectLink(game),'https://dfe-'+id+'.onrender.com/');
    assert.equal(catalog.filter(p=>p.url===game.url).length,1);
    for(const device of ['mobile','desktop']){
      const found=selectProjects(catalog,{query,type:'games',device});
      assert.deepEqual(featureIds(found),[id]);
    }
    assert.deepEqual(featureIds(selectProjects(catalog,{favoritesOnly:true},new Set([id]))),[id]);
  }
  assert.deepEqual(sortedFeatureIds(selectProjects(catalog,{query:'Allston'})),['allston-christmas','you-are-traffic']);
});
test('release time breaks same-day ties in Recently updated without changing title sort',()=>{
  const sample=['kirby-no','you-are-traffic','allston-christmas'].map(id=>catalog.find(p=>p.id===id));
  assert.deepEqual(featureIds(selectProjects([...sample].reverse())),featureIds(sample));
  assert.deepEqual(featureIds(selectProjects(sample,{sort:'name'})),['allston-christmas','kirby-no','you-are-traffic']);
  assert.throws(()=>validateCatalog([{...sample[0],updatedTime:'25:34:12'}]),/release time/);
});
test('standalone ATV jumps and controller layouts are searchable in the right groups',()=>{
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Coyote Keep'})),['pocket-atv']);
  assert.deepEqual(sortedFeatureIds(selectProjects(catalog,{query:'controller layout',type:'pocket',group:'racing'})),sortedFeatureIds(catalog.filter(p=>p.pocket==='racing')));
});

test('Pocket Broadcast opens the same Patriots viewer from Catch up and 2D, outside Games',()=>{
  const [viewer]=selectProjects(catalog,{type:'catch-up',query:'Patriots'});
  assert.equal(viewer.id,'pocket-broadcast');
  assert.equal(projectLink(viewer),'https://dfe-pocket-broadcast.onrender.com/');
  const saved=new Set([viewer.id,'gridiron']);
  assert.deepEqual(selectProjects(catalog,{type:'pocket',group:'2d',query:'gamecast',favoritesOnly:true},saved),[viewer]);
  assert.deepEqual(selectProjects(catalog,{type:'games',query:'Pocket Broadcast'}),[]);
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Pocket Gridiron'})),['gridiron']);
  for(const invalid of [{pocket:'3d'},{pocket:'racing'},{type:'tools'}]){
    assert.throws(()=>validateCatalog([{...viewer,...invalid}]),/Pocket group/);
  }
});

test('Plant Plot has one launch and favorite for field work and desktop planning',()=>{
  const [plot]=selectProjects(catalog,{type:'tools',device:'mobile',query:'landscaping catch up'});
  assert.equal(plot.id,'plant-plot');
  assert.equal(plot.art,plot.id);
  assert.equal(projectLink(plot),'https://dfe-plant-plot.onrender.com/');
  assert.equal(catalog.filter(p=>p.url===plot.url).length,1);
  assert.deepEqual(selectProjects(catalog,{device:'desktop',query:'PlantPlot',favoritesOnly:true},new Set([plot.id])),[plot]);
});

test('Pocket Peloton, Stock Lab and Weather Lab retain separate launches, shortcuts and favorites',()=>{
  for(const [id,type,query,paths] of [
    ['pocket-peloton','games','Tour de France',['coast','vineyard','summit','alpine','lavender','paris'].map(stage=>'?stage='+stage)],
    ['weather-lab','tools','weather prediction',['#scores','#backtest','#sources']],
    ['stock-lab','tools','paper trading',['#backtest','#portfolio']]
  ]){
    const found=selectProjects(catalog,{type,query,device:'mobile'});
    assert.deepEqual(featureIds(found),[id]);
    const [p]=found;
    assert.equal(p.art,id);
    assert.equal(projectLink(p),'https://dfe-'+id+'.onrender.com/');
    assert.deepEqual(p.starts.map(s=>s.url),paths.map(path=>p.url+path));
    assert.deepEqual(selectProjects(catalog,{favoritesOnly:true},new Set([id])),[p]);
  }
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Pocket Stock'})),['pocket-racing']);
});

test('new releases and revised routes are searchable by name',()=>{
  for(const [query,id] of [
    ['Panda','kirby-no'],['Spillway 9','pocket-downhill'],['Don Ritmo','total-chaos'],
    ['Total Chaos','total-chaos'],['ATV Total Chaos','pocket-atv'],['Champs Elysees','pocket-peloton'],
    ['https://dfe-pocket-downhill.onrender.com/?series=beyond','pocket-downhill'],
    ['https://dfe-pocket-atv.onrender.com/?map=breaker-dunes&mode=mayhem','pocket-atv']
  ])assert.deepEqual(featureIds(selectProjects(catalog,{query})),[id],query);
  const ids=['pocket-broadcast','total-chaos','stock-lab','pocket-peloton','c4-cup','iron-cathedral','kirby-no','pocket-downhill','pocket-atv'];
  const recent=selectProjects(catalog.filter(p=>ids.includes(p.id)));
  assert.deepEqual(featureIds(recent),ids);
  assert.ok(recent.every(p=>p.updatedTime));
});

test('Riftburn launches from 3D games and Flight with the same saved card',()=>{
  const saved=new Set(['riftburn']);
  for(const device of ['mobile','desktop']){
    const [game]=selectProjects(catalog,{type:'pocket',group:'3d',query:'Riftburn',device});
    assert.equal(projectLink(game),'https://dfe-riftburn.onrender.com/');
    assert.equal(game.art,game.id);
    assert.deepEqual(selectProjects(catalog,{type:'games',kind:'Flight',query:'heavy metal',device,favoritesOnly:true},saved),[game]);
    assert.deepEqual(selectProjects(catalog,{type:'games',query:'Glass Narrows',device}),[game]);
    assert.deepEqual(selectProjects(catalog,{type:'pocket',group:'2d',query:'Riftburn',device}),[]);
    assert.equal(catalog.filter(p=>p.url===game.url).length,1);
  }
});

test('Pocket Grove shares one mobile-first favorite across Simulation and Pocket 3D',()=>{
  const saved=new Set(['pocket-grove']);
  for(const device of ['mobile','all']){
    const games=selectProjects(catalog,{type:'pocket',group:'3d',query:'virtual pet',device});
    assert.deepEqual(sortedFeatureIds(games),['dewdrop-garden','pocket-grove']);
    const grove=games.find(g=>g.id==='pocket-grove');
    assert.equal(projectLink(grove),'https://dfe-pocket-grove.onrender.com/');
    assert.equal(catalog.filter(p=>p.url===grove.url).length,1);
    assert.equal(grove.art,grove.id);
    assert.match(renderArtwork(grove),/GROVE/);
    assert.deepEqual(selectProjects(catalog,{type:'games',kind:'Simulation',device,favoritesOnly:true},saved),[grove]);
    assert.deepEqual(selectProjects(catalog,{type:'pocket',group:'2d',query:'Pocket Grove',device}),[]);
    assert.deepEqual(selectProjects(catalog,{query:'PocketGrove',device}),[grove]);
  }
});

test('Pocket Wingsuit shares a single launch link and favorite across Flight and Pocket 3D',()=>{
  const saved=new Set(['pocket-wingsuit']);
  for(const device of ['mobile','all']){
    const games=selectProjects(catalog,{type:'pocket',group:'3d',query:'Pocket Wingsuit',device});
    assert.equal(games.length,1);
    const [game]=games;
    assert.equal(projectLink(game),'https://dfe-pocket-wingsuit.onrender.com/');
    assert.equal(game.art,game.id);
    assert.equal(catalog.filter(p=>p.url===game.url).length,1);
    assert.deepEqual(selectProjects(catalog,{type:'games',kind:'Flight',device,favoritesOnly:true},saved),[game]);
    assert.deepEqual(selectProjects(catalog,{type:'pocket',group:'2d',query:'Wingsuit',device}),[]);
    for(const query of ['White Divide','Red Meridian','Neon Sound','Wing suit']){
      assert.deepEqual(selectProjects(catalog,{type:'games',query,device}),[game]);
    }
  }
});

test('Pocket Chaos has its own cover and favorite under both names',()=>{
  const saved=new Set(['total-chaos']);
  for(const query of ['Total Chaos','Pocket Chaos']){
    const matches=selectProjects(catalog,{query,favoritesOnly:true},saved);
    assert.deepEqual(featureIds(matches),['total-chaos']);
    assert.equal(matches[0].title,'Pocket Chaos');
    assert.match(renderArtwork(matches[0]),/POCKET/);
  }
  assert.deepEqual(selectProjects(catalog,{query:'Pocket Racing',favoritesOnly:true},saved),[]);
});

test('Duelist Lab is searchable as a tracker on phone and desktop',()=>{
  for(const device of ['mobile','desktop']){
    const lab=selectProjects(catalog,{device,type:'tools',query:'yugioh rogue duelist'})[0];
    assert.equal(lab.id,'duelist-lab');
    assert.equal(projectLink(lab),'https://dfe-duelist-lab.onrender.com/');
    assert.deepEqual(lab.starts.map(s=>new URL(s.url).hash),['#history','#cards','#sources']);
    assert.match(renderArtwork(lab),/ROGUE DUELIST/);
  }
});

test('Dewdrop Garden has its own Render link, 3D cover, search results and favorite',()=>{
  const [game]=selectProjects(catalog,{type:'pocket',group:'3d',query:'Dewdrop Garden'});
  assert.equal(game.id,'dewdrop-garden');
  assert.equal(projectLink(game),'https://dfe-dewdrop-garden.onrender.com/');
  assert.equal(game.art,game.id);
  assert.match(renderArtwork(game),/DEWDROP/);
  assert.deepEqual(selectProjects(catalog,{query:'Dew Drop Garden'}),[game]);
  assert.deepEqual(selectProjects(catalog,{type:'games',kind:'Simulation',favoritesOnly:true},new Set([game.id])),[game]);
});

test('Pocket Golf has one public 3D card and remains distinct from Shenanigans Golf',()=>{
  const [g]=selectProjects(catalog,{type:'pocket',group:'3d',query:'Pocket Golf',device:'mobile'});
  assert.equal(g.id,'pocket-golf');
  assert.equal(projectLink(g),'https://dfe-pocket-golf.onrender.com/');
  assert.equal(catalog.filter(p=>p.url===g.url).length,1);
  assert.equal(selectProjects(catalog,{type:'pocket',group:'2d',query:'Pocket Golf'}).length,0);
  assert.match(renderArtwork(g),/Golf/);
  for(const query of ['Driving range','Royal Birkdale','Augusta National']){
    assert.deepEqual(featureIds(selectProjects(catalog,{type:'games',query})),[g.id]);
  }
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Minigolf'})),['shenanigans-golf']);
  assert.deepEqual(featureIds(selectProjects(catalog,{favoritesOnly:true},new Set([g.id]))),[g.id]);
});

test('Pocket Indoor Football has one basement game and a shared favorite in Sports and Pocket 2D',()=>{
  const [game]=selectProjects(catalog,{query:'Pocket Indoor Football'});
  assert.equal(game.id,'pocket-indoor-football');
  assert.equal(projectLink(game),'https://dfe-pocket-indoor-football.onrender.com/');
  assert.equal(catalog.filter(p=>p.url===game.url).length,1);
  assert.equal(game.featureEligible,false);
  assert.equal(game.art,game.id);
  assert.match(renderArtwork(game),/crispEdges/);
  const saved=new Set([game.id]);
  assert.equal(game.device.best,'mobile');
  for(const device of ['mobile','all']){
    assert.deepEqual(selectProjects(catalog,{type:'pocket',group:'2d',query:'basement football',device}),[game]);
    assert.deepEqual(selectProjects(catalog,{type:'games',kind:'Sports',device,favoritesOnly:true},saved),[game]);
  }
  assert.deepEqual(selectProjects(catalog,{type:'pocket',group:'3d',query:'Pocket Indoor Football'}),[]);
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Pocket Gridiron'})),['gridiron']);
});

test('Herewith has one public demo in Tools for caregivers on either device',()=>{
  const [demo]=selectProjects(catalog,{type:'tools',query:'family check-in'});
  assert.equal(demo.id,'herewith');
  assert.equal(projectLink(demo),'https://dfe-herewith.onrender.com/');
  assert.equal(catalog.filter(p=>p.url===demo.url).length,1);
  assert.equal(demo.featureEligible,false);
  assert.match(renderArtwork(demo),/Herewith/);
  for(const device of ['desktop','mobile']){
    assert.deepEqual(selectProjects(catalog,{type:'tools',device,query:'caregiver'}),[demo]);
    assert.deepEqual(selectProjects(catalog,{device,favoritesOnly:true},new Set([demo.id])),[demo]);
  }
});

test('historic drivers launch Stock from the shared Racing favorite and keep Chaos separate',()=>{
  const favorites=migrateFavorites(catalog,new Set(['pocket-stock']));
  const base='https://dfe-pocket-formula.onrender.com/?series=stock';
  for(const query of ['Dale Jarrett','Jeff Gordon','Dale Earnhardt','Richard Petty','The King',
    'Darrell Waltrip','Bobby Allison','Bill Elliott','Alan Kulwicki','Mark Martin','Tony Stewart']){
    const results=selectProjects(catalog,{query,favoritesOnly:true},favorites);
    assert.deepEqual(featureIds(results),['pocket-racing'],query);
    assert.equal(projectLink(results[0]),base,query);
  }
  const [stock]=selectProjects(catalog,{type:'pocket',series:'stock'});
  assert.deepEqual(stock.starts.filter(s=>s.url.includes('legend=')).map(s=>s.url),
    ['jarrett','gordon','earnhardt','petty'].map(key=>base+'&legend='+key));
  const [chaos]=selectProjects(catalog,{query:'Pocket Chaos Stock'});
  assert.equal(chaos.id,'total-chaos');
  assert.ok(chaos.starts.some(s=>s.url===chaos.url+'&vehicle=stock'));
});

test('Patriots Classics and both direct replays stay on the same Catch up card',()=>{
  for(const query of ['Super Bowl XXXVI','Superbowl 36','Tuck Rule','Patriots Classics','SB51']){
    const results=selectProjects(catalog,{type:'catch-up',query});
    assert.deepEqual(featureIds(results),['pocket-broadcast'],query);
    assert.deepEqual(results[0].starts.map(s=>s.url),['classics.html','?game=sb36','?game=tuck'].map(path=>results[0].url+path));
  }
  assert.deepEqual(sortedFeatureIds(selectProjects(catalog,{type:'pocket',query:'spirals'})),['pocket-broadcast','pocket-indoor-football']);
  assert.deepEqual(featureIds(selectProjects(catalog,{query:'Hearth Nacre Crosswind'})),['farwake']);
});


test('packages cover the catalog with unique names and canonical project IDs',()=>{
  assert.doesNotThrow(()=>validatePackages(catalog));
  assert.ok(PACKAGES.length>=20);
  assert.equal(new Set(PACKAGES.map(p=>p.id)).size,PACKAGES.length);
  assert.equal(new Set(PACKAGES.map(p=>p.name.toLowerCase())).size,PACKAGES.length);
  assert.deepEqual(new Set(PACKAGES.flatMap(p=>p.ids)),new Set(featureIds(catalog)));
  for(const pack of PACKAGES){
    assert.match(pack.id,/^[a-z0-9-]+$/);
    assert.ok(pack.name.trim()&&pack.description.trim()&&pack.ids.length>1,pack.id);
    assert.equal(new Set(pack.ids).size,pack.ids.length,pack.id);
  }
  assert.throws(()=>validatePackages(catalog.filter(p=>p.id!=='pocket-racing')));
  assert.deepEqual(sortedFeatureIds(selectProjects(catalog)),sortedFeatureIds(catalog));
});

test('package links and exact name searches find the same themes in the requested sort order',()=>{
  for(const {id,name,ids} of PACKAGES){
    for(const sort of ['updated','name']){
      const expected=selectProjects(catalog,{sort}).filter(p=>ids.includes(p.id));
      assert.deepEqual(selectProjects(catalog,{pack:id,sort}),expected,id);
      assert.deepEqual(selectProjects(catalog,{query:name,sort}),expected,name);
    }
  }
});

test('cross-listed projects keep their original type, launch URL and one favorite',()=>{
  for(const [id,primary,other] of [
    ['roster-radar','catch-up','tools'],['infierno','catch-up','tools'],
    ['birthday','tools','stories'],['sleeve-notes','tools','stories'],
  ]){
    const project=catalog.find(p=>p.id===id);
    assert.equal(project.type,primary);
    const favorites=new Set([id]);
    for(const type of ['all',primary,other]){
      assert.deepEqual(selectProjects(catalog,{type,favoritesOnly:true},favorites),[project],id);
    }
    assert.deepEqual(selectProjects(catalog,{type:'games',favoritesOnly:true},favorites),[]);
  }
});

test('the Games filter and exact Games search exclude viewers and guides',()=>{
  const playable=sortedFeatureIds(catalog.filter(p=>p.type==='games'));
  for(const filter of [{type:'games'},{query:'Games'}]){
    assert.deepEqual(sortedFeatureIds(selectProjects(catalog,filter)),playable);
  }
  assert.equal(selectProjects(catalog,{query:'LOW WATER'})[0].id,'low-water');
});

test('one replay viewer spans two packages, Pocket 2D and Catch up without entering Games',()=>{
  const viewer=catalog.find(p=>p.id==='pocket-broadcast');
  const favorites=new Set([viewer.id,'weather-lab']);
  for(const pack of ['sports','coverage']){
    const options={pack,device:'mobile',favoritesOnly:true};
    for(const scope of [{},{type:'pocket',group:'2d'},{type:'catch-up',query:'Tuck Rule'}]){
      assert.deepEqual(selectProjects(catalog,{...options,...scope},favorites),[viewer]);
    }
    assert.deepEqual(selectProjects(catalog,{...options,type:'games'},favorites),[]);
  }
});

test('Racing includes sports crossovers and preserves the Stock shortcut and separate Chaos favorite',()=>{
  const racing=featureIds(selectProjects(catalog,{type:'games',kind:'Racing'}));
  for(const id of ['pocket-racing','total-chaos','pocket-atv','pocket-peloton','northline','c4-cup']){
    assert.ok(racing.includes(id),id);
  }
  assert.equal(new Set(racing).size,racing.length);
  const favorites=migrateFavorites(catalog,new Set(['pocket-stock','total-chaos','pocket-peloton','garage']));
  const options={pack:'motors',type:'games',kind:'Racing',depth:'deep',device:'mobile',favoritesOnly:true};
  assert.deepEqual(sortedFeatureIds(selectProjects(catalog,options,favorites)),['pocket-racing','total-chaos']);
  const stock=selectProjects(catalog,{...options,query:'Dale Jarrett'},favorites);
  assert.deepEqual(featureIds(stock),['pocket-racing']);
  assert.equal(projectLink(stock[0]),'https://dfe-pocket-formula.onrender.com/?series=stock');
  assert.deepEqual(selectProjects(catalog,{...options,device:'desktop'},favorites),[]);
});

test('depth filters separate substantial games from early releases and work within packages',()=>{
  assert.ok(DEEP_GAMES.length&&PROTOTYPES.length);
  assert.equal(new Set([...DEEP_GAMES,...PROTOTYPES]).size,DEEP_GAMES.length+PROTOTYPES.length);
  assert.deepEqual(sortedFeatureIds(selectProjects(catalog,{depth:'deep'})),[...DEEP_GAMES].sort());
  assert.deepEqual(sortedFeatureIds(selectProjects(catalog,{depth:'early'})),[...PROTOTYPES].sort());
  assert.deepEqual(selectProjects(catalog,{depth:'deep',type:'games'}),selectProjects(catalog,{depth:'deep'}));
  assert.deepEqual(featureIds(selectProjects(catalog,{pack:'sports',depth:'early',type:'tools',query:'ThrowScope'})),['throwscope']);
  assert.deepEqual(selectProjects(catalog,{pack:'sports',depth:'early',type:'games',query:'ThrowScope'}),[]);
  assert.deepEqual(featureIds(selectProjects(catalog,{pack:'stories',depth:'deep',query:'Hearth Nacre Crosswind'})),['farwake']);
});
