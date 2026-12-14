const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../nfl_catchup/soccer/edition.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const packs = JSON.parse(script.slice(script.indexOf('const packs = ') + 14, script.indexOf('\nconst params =')).replace(/;\s*$/, ''));
function productionFunction(name) {
  const match = script.match(new RegExp('^function ' + name + '\\([^\\n]*\\) \\{[\\s\\S]*?^\\}', 'm'));
  assert.ok(match, `Missing edition function: ${name}`);
  return match[0];
}
function productionConstant(name) {
  const match = script.match(new RegExp('^const ' + name + ' = .*;$', 'm'));
  assert.ok(match, `Missing edition constant: ${name}`);
  return match[0];
}

function setup(locale = 'en-US') {
  const english = {title:'Arsenal win 4–1', safe_title:'Arsenal league update', summary:'The result was 4–1.', context:'A league win earns three points.', detail:'Detailed match analysis.'};
  const polish = {title:'Arsenal wygrywa 4–1', safe_title:'Aktualności ligowe Arsenalu', summary:'Wynik to 4–1.', context:'Za zwycięstwo przyznaje się trzy punkty.', detail:'Szczegółowa analiza meczu.'};
  const story = {id:'ars-current', date:'2026-12-13', teams:['ARS'], spoiler:true, publisher:'Club', source:'https://example.com/report', translations:{'en-US':english, 'pl-PL':polish}};
  const data = {
    as_of:'2026-12-14', season_start:'2026-08-01',
    stories:[story, {...story, id:'old-story', date:'2026-11-01'}, {...story, id:'other-club', teams:['MCI']},
      {...story, id:'untranslated', title:'Portuguese-only headline', translations:undefined}]
  };
  const context = {
    D:data, locale, zone:'Europe/Warsaw', packs, URL, Intl,
    state:{team:'ARS', tab:'brief', period:'7', depth:'basics', theme:'light', spoilers:false},
    revealedStories:new Set(), icon:() => '', date:value => value
  };
  context.t = key => packs[context.locale][key] || packs['en-US'][key] || 'Content unavailable';
  vm.createContext(context);
  vm.runInContext(
    ['isDate','esc','url','link'].map(productionConstant).join('\n') + '\n' +
    ['empty','presetStart','periodStart','periodLabel','navigationState','localStory','storyCard','catchup'].map(productionFunction).join('\n'),
    context
  );
  return {context, story, english, polish};
}

test('edition protects story outcomes until that story is revealed', () => {
  const {context:C, story, english} = setup();
  C.state.spoilers = true;
  let card = C.storyCard(story);
  assert.ok(card.includes(english.safe_title));
  for (const value of [english.title, english.summary, english.context, english.detail]) assert.ok(!card.includes(value));
  assert.ok(card.includes('data-reveal-story="ars-current"'));
  C.revealedStories.add(story.id);
  assert.ok(C.storyCard(story).includes(english.title));
  assert.ok(C.storyCard(story).includes(english.summary));
  assert.ok(!C.storyCard({...story, id:'another-protected-story'}).includes(english.title));
  C.revealedStories.clear();
  assert.ok(!C.storyCard(story).includes(english.summary));
});

test('edition requires the requested editorial translation, with no Portuguese fallback', () => {
  const {context:C, story, english, polish} = setup('pl-PL');
  assert.ok(C.storyCard(story).includes(polish.title));
  assert.ok(!C.storyCard(story).includes(english.title));
  assert.equal(C.localStory({title:'Portuguese-only headline', summary:'Portuguese-only summary'}), null);
  assert.equal(C.localStory({...story, translations:{'en-US':english}}), null);
  assert.ok(!C.catchup().includes('Portuguese-only headline'));
});

test('edition catch-up intersects club, date range and available translation', () => {
  const {context:C} = setup();
  const ids = () => [...C.catchup().matchAll(/data-story-id="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids(), ['ars-current']);
  C.state.team = 'ALL';
  assert.deepEqual(ids(), ['ars-current','other-club']);
  C.state.team = 'ARS';
  C.state.period = 'season';
  assert.deepEqual(ids(), ['ars-current','old-story']);
  C.state.period = 'custom';
  C.state.since = '2026-12-14';
  assert.deepEqual(ids(), []);
  assert.equal(C.periodLabel(), 'Since 2026-12-14');
});

test('edition knowledge setting changes the amount and presentation of context', () => {
  const {context:C, story, english} = setup();
  C.state.depth = 'little';
  let card = C.storyCard(story);
  assert.ok(card.includes(english.context));
  assert.ok(!card.includes(english.detail));
  C.state.depth = 'basics';
  card = C.storyCard(story);
  assert.ok(card.includes('<details class="story-detail">'));
  assert.ok(card.includes(english.detail));
  C.state.depth = 'well';
  card = C.storyCard(story);
  assert.ok(card.includes('<p class="story-detail">' + english.detail));
  assert.ok(card.includes('<details class="story-background">'));
});

test('edition locale navigation retains custom range and display choices', () => {
  const {context:C} = setup();
  Object.assign(C.state, {team:'MCI', tab:'games', period:'custom', since:'2026-12-02', depth:'well'});
  const next = C.navigationState('pt-BR');
  assert.deepEqual(JSON.parse(JSON.stringify(next)), {
    locale:'pt-BR', team:'MCI', teamFocus:'MCI', tab:'games', depth:'well', theme:'light',
    spoilers:false, period:'custom', since:'2026-12-02'
  });
  C.state.period = '14';
  assert.equal(C.navigationState('pl-PL').since, '2026-11-30');
  C.state.period = 'custom';
  C.state.since = '2027-01-01';
  assert.equal(C.navigationState('en-US').since, '2026-12-14');
  C.D = undefined;
  C.state.since = '2026-12-02';
  assert.equal(C.navigationState('pt-BR').since, '2026-12-02');
});

test('edition escapes editorial content and rejects executable source URLs', () => {
  const {context:C, story, english} = setup();
  const card = C.storyCard({...story, source:'javascript:alert(1)', translations:{'en-US':{...english, title:'<script>alert(1)</script>'}}});
  assert.ok(card.includes('&lt;script&gt;'));
  assert.ok(!card.includes('<script>'));
  assert.ok(!card.includes('javascript:'));
});
