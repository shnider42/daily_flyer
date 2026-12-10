import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coverage,
  auditCell,
  verify,
  editRecord,
  validateBackup,
  totals,
  remove,
  blank,
  maturity,
  savePersona
} from '../dist/account.mjs';
import {
  example
} from '../dist/seed.mjs';
import {
  parseDelimited,
  parseImportTable,
  parseImportText
} from '../dist/dayboard/importers.mjs';

test('example breadth, reviewed evidence, and portable backup', () => {
  const a = example(),
    c = coverage(a);
  assert.deepEqual([c.covered, c.total, c.reviewed], [11, 15, 6]);
  const b = validateBackup(JSON.parse(JSON.stringify(a)));
  assert.equal(coverage(b).reviewed, c.reviewed);
  assert.deepEqual(totals(b.records.filter(r => r.kind === 'result')), totals(a.records.filter(r => r.kind === 'result')));
});
test('a follow-up alone cannot fill a gap and an evidence edit requires another review', () => {
  const a = example();
  editRecord(a, {
    kind: 'task',
    persona: 'leaders',
    gap: 'task',
    title: 'Find group pricing evidence',
    status: 'next'
  });
  assert.equal(auditCell(a, 'leaders', 'task'), 'gap');
  const note = a.records.find(r => r.id === 'guides');
  verify(a, 'leaders', 'note', note.id, 'Checked interview transcript');
  assert.equal(auditCell(a, 'leaders', 'note'), 'reviewed');
  editRecord(a, {
    ...note,
    body: 'Updated interview evidence'
  });
  assert.equal(auditCell(a, 'leaders', 'note'), 'linked');
  remove(a, 'note', note.id);
  assert.equal(auditCell(a, 'leaders', 'note'), 'gap');
});
test('attribution, incremental entries, unknowns and measured zero', () => {
  const a = blank('New client');
  savePersona(a, {
    id: 'p',
    title: 'Buyer'
  });
  editRecord(a, {
    id: 'c',
    kind: 'campaign',
    title: 'Launch',
    channel: 'Built-in',
    persona: 'p'
  });
  const r = editRecord(a, {
    id: 'r',
    kind: 'result',
    campaign: 'c',
    date: '2026-12-08',
    title: 'Report',
    leads: '0'
  });
  assert.equal(r.persona, 'p');
  assert.deepEqual(totals([r]).leads, {
    value: 0,
    count: 1
  });
  assert.deepEqual(totals([r]).spend, {
    value: null,
    count: 0
  });
  assert.throws(() => editRecord(a, {
    ...r,
    id: 'other'
  }), /double counting/);
  assert.throws(() => editRecord(a, {
    ...a.records[0],
    persona: ''
  }), /attributed/);
  assert.throws(() => remove(a, 'campaign', 'c'));
  assert.equal(maturity(a).find(r => r[0] === 'Sales measurement')[1], false);
  assert.equal(totals([{
    spend: 50,
    revenue: null
  }, {
    spend: 20,
    revenue: 100
  }]).roas, 5);
});
test('Dayboard import readers identify table and message task candidates', () => {
  const table = parseImportTable(parseDelimited('Task ID,Task Name,Status\n42,Approve copy,Open'), {
    provider: 'clickup',
    scope: 'Launch'
  });
  assert.equal(table.candidates[0].source.itemId, '42');
  assert.equal(parseImportText('- [ ] Send brief', {
    provider: 'teams',
    scope: 'Launch'
  }).candidates[0].selected, true);
});
test('invalid data cannot become saved evidence', () => {
  const a = example();
  assert.throws(() => editRecord(a, {
    kind: 'note',
    title: 'x',
    url: 'file:///test'
  }));
  assert.throws(() => editRecord(a, {
    kind: 'event',
    title: 'x',
    date: '2026-02-31'
  }));
  const bad = structuredClone(a);
  bad.records.push(bad.records[0]);
  assert.throws(() => validateBackup(bad));
});
import {
  readReport,
  reviewReport
} from '../dist/report-import.mjs';
test('daily ad report import maps columns, rejects overlaps and keeps unknown revenue missing', () => {
  const a = example(),
    c = a.records.find(r => r.id === 'search');
  const t = readReport('Campaign performance\nDay,Cost,Conversions\n2030-01-01,12.20,0\n2030-01-02,9,3');
  const rows = reviewReport(a, c, t, {
    ...t.mapping,
    leads: 2
  });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].result.leads, 0);
  assert.equal(rows[0].result.revenue, null);
  editRecord(a, rows[0].result);
  assert.equal(reviewReport(a, c, t, {
    ...t.mapping,
    leads: 2
  })[0].reason, 'Already recorded');
  const double = readReport('Date,Spend\n2030-01-01,10\n2030-01-01,12');
  assert.ok(reviewReport(a, c, double, double.mapping).every(r => r.reason.includes('Repeated date')));
  const mixed = readReport('Campaign name,Date,Spend\nABC,2030-01-01,1\nDEF,2030-01-02,2');
  assert.throws(() => reviewReport(a, c, mixed, mixed.mapping), /multiple campaigns/);
});

test('the built interface routes navigation and source actions to the correct workflows', async () => {
  const elements = new Map();
  const storage = new Map();
  const handlers = {};
  globalThis.document = {
    documentElement: {dataset: {theme: 'dark'}},
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, {
        innerHTML: '',hidden:true,open:false,
        classList:{toggle(){},add(){},remove(){}},setAttribute(){},focus(){},scrollIntoView(){},
        showModal(){this.open=true;},close(){this.open=false;},
        querySelector(){return {focus(){}};}
      });
      return elements.get(selector);
    },
    addEventListener(name, listener) {handlers[name]=listener;},
    body: {classList: {remove() {},toggle() {}}}
  };
  globalThis.location = {hash: ''};
  globalThis.localStorage = {getItem: key => storage.get(key) ?? null};
  globalThis.window = {
    scrollTo() {},
    addEventListener(name, listener) { handlers[name] = listener; }
  };
  await import('../dist/app.mjs');
  const view = () => elements.get('#main').innerHTML;
  assert.doesNotMatch(view(), /Review hydration vest creative/);
  assert.match(view(), /Explore the example/);
  await handlers.click({target:{closest:()=>({dataset:{action:'example'}})}});
  assert.match(view(), /<strong>\$2,460<\/strong>/);
  assert.match(view(), /data-persona="runners" data-kind="note"/);
  for (const [route, expected] of [
    ['audit', 'Outcomes by persona'], ['campaigns', 'Channel performance'],
    ['projects', 'Review hydration vest creative'], ['calendar', 'data-action="day"'],
    ['notes', 'A simpler kit earns the first click'], ['sources', 'Trail kit creative brief'],
    ['settings', 'Backup &amp; restore']
  ]) {
    location.hash = '#'+route;
    handlers.hashchange();
    assert.ok(view().includes(expected), route);
    assert.doesNotMatch(view(), /< div|< \/|\$ \{/);
  }
  const dialog=()=>elements.get('#dialogContent').innerHTML;
  const openSource=async provider=>handlers.click({target:{closest:()=>({dataset:{action:'source-connect',provider}})}});
  await openSource('github');
  assert.match(dialog(),/Project board in/);
  assert.match(dialog(),/id="githubLookup"/);
  await openSource('holidays');
  assert.match(dialog(),/id="holidayLookup"/);
  assert.match(dialog(),/Calendar in/);
  await openSource('google-ads');
  assert.match(dialog(),/Open your private workspace/);
  assert.doesNotMatch(dialog(),/id="googleLookup"/);
  await openSource('slack');
  assert.match(dialog(),/value="slack" selected/);
  await openSource('smartread');
  assert.match(dialog(),/value="smartread" selected/);
  await openSource('meta-ads');
  assert.match(dialog(),/Meta Ads/);
  assert.doesNotMatch(dialog(),/<option[^>]*>Google Ads/);
  await openSource('drive');
  assert.match(dialog(),/value="Google Drive" selected/);
  await handlers.click({target:{closest:()=>({dataset:{action:'source-details',provider:'teams'}})}});
  assert.match(dialog(),/<h2>Microsoft Teams<\/h2>/);
  assert.match(dialog(),/not built here yet/);
  assert.notEqual(elements.get('#formError')?.hidden,false);
});

test('appearance defaults to night and remembers a light choice across reloads', async () => {
  const {readFileSync} = await import('node:fs');
  const {runInNewContext} = await import('node:vm');
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('data-theme="dark"') < html.indexOf('rel="stylesheet"'));
  const script = readFileSync(new URL('../dist/appearance.js',import.meta.url),'utf8');
  const store = new Map();
  function open() {
    const root = {dataset:{}}, meta = {}, status = {}, handlers = {};
    const control = {id:'color-theme'};
    const listen = (name, callback) => { handlers[name] = callback; };
    runInNewContext(script, {
      document: {
        documentElement:root, querySelector:() => meta, addEventListener:listen,
        getElementById:id => id === control.id ? control : status
      },
      window:{addEventListener:listen},
      localStorage:{getItem:k => store.get(k), setItem:(k,v) => store.set(k,v)}
    });
    return {root, meta, control, handlers};
  }
  const first = open();
  assert.equal(first.root.dataset.theme, 'dark');
  first.control.value = 'light';
  first.handlers.change({target:first.control});
  assert.equal(first.meta.content, '#f6f7f2');
  const next = open();
  assert.equal(next.root.dataset.theme, 'light');
  next.handlers.storage({key:null, newValue:null});
  assert.equal(next.control.value, 'dark');
  assert.equal(next.meta.content, '#111714');
});

import { preferences, trendBuckets, channelGroups, dashboardCharts } from '../dist/dashboard.mjs';

test('charts group reporting dates across calendar boundaries, without inventing metrics', () => {
  const rows = [
    {date:'2027-01-01', spend:0, revenue:null, leads:2, sales:null},
    {date:'2026-12-28', spend:40, revenue:null, leads:null, sales:0},
    {date:'2027-01-04', spend:null, revenue:100, leads:3, sales:1}
  ];
  const weeks = trendBuckets(rows, 'week');
  assert.deepEqual(weeks.map(b => b.date), ['2026-12-28', '2027-01-04']);
  assert.deepEqual(weeks[0].metrics.spend, {value:40,count:2});
  assert.deepEqual(weeks[0].metrics.leads, {value:2,count:1});
  assert.deepEqual(weeks[0].metrics.sales, {value:0,count:1});
  assert.equal(weeks[0].metrics.revenue.value,null);
  assert.deepEqual(trendBuckets(rows,'month').map(b => b.date), ['2026-12-01','2027-01-01']);
  assert.equal(trendBuckets(rows,'day').length,3);
});

test('channel bars match reported amounts and distinguish missing spend from zero', () => {
  const a=example(), rows=a.records.filter(r=>r.kind==='result');
  const groups=channelGroups(a,rows,'spend');
  assert.deepEqual(groups.map(g=>[g.channel,g.value]),[['Google Ads',1600],['Meta Ads',860]]);
  const extra=[{campaign:'search',spend:null},{campaign:'social',spend:0}];
  assert.deepEqual(channelGroups(a,extra,'spend').map(g=>g.value),[0,null]);
});

test('chart customization retains order, hides every chart if requested, and tolerates old preferences', () => {
  const a=example(), data=a.records.filter(r=>r.kind==='result');
  const prefs=preferences({order:['channels','obsolete','trend','channels'],hidden:['coverage'],channelMetric:'sales',pair:'outcomes',interval:'week',palette:'coast',period:7});
  assert.deepEqual(prefs.order,['channels','trend','coverage']);
  const html=dashboardCharts(a,data,coverage(a),prefs);
  assert.ok(html.indexOf('Sales by channel')<html.indexOf('Performance over time'));
  assert.ok(html.includes('Leads and Sales by reporting week'));
  assert.ok(!html.includes('Evidence by persona'));
  assert.ok(html.includes('palette-coast'));
  assert.equal(dashboardCharts(a,data,coverage(a),preferences({hidden:prefs.order})), '');
  assert.equal(preferences({interval:'year',period:-1}).interval,'day');
  const empty=dashboardCharts(blank('New client'),[],{cells:[]},preferences());
  assert.match(empty,/No campaign results/);
  assert.doesNotMatch(empty,/NaN|Infinity|plot-mark s0/);
});
