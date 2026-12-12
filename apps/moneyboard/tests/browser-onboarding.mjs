// Optional browser regression check. Run after building, with Playwright
// installed in the environment: node apps/moneyboard/tests/browser-onboarding.mjs
// It serves dist locally; BUDGETBOARD_TEST_URL can select an existing test server.
// Account behavior is simulated in this browser only; no real account is used.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir, readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {extname, resolve, sep} from 'node:path';
import {example} from '../public/model.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const distRoot = fileURLToPath(new URL('../dist/', import.meta.url));
const mime = {'.html':'text/html', '.mjs':'text/javascript', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.webp':'image/webp', '.woff2':'font/woff2'};
const server = process.env.BUDGETBOARD_TEST_URL ? null : createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const path = resolve(distRoot, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!path.startsWith(resolve(distRoot) + sep)) throw Error('Outside static root');
    response.writeHead(200, {'Content-Type': mime[extname(path)] || 'application/octet-stream'});
    response.end(await readFile(path));
  } catch {response.writeHead(404);response.end('Not found');}
});
if (server) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const baseURL = process.env.BUDGETBOARD_TEST_URL || `http://127.0.0.1:${server.address().port}`;
const artifactDir = process.env.BUDGETBOARD_BROWSER_ARTIFACTS || '/tmp/budgetboard-browser-checks';
const DEMO = 'dfe.moneyboard.example.v1';
const PREF = 'dfe.moneyboard.preferences.v1';
const WELCOME = 'dfe.moneyboard.welcome.v1';
const welcome = 'dialog.onboarding-welcome[open]';
const tour = 'dialog.onboarding-tour[open]';
const privateDocument = example();
privateDocument.profile.name = 'QA private account';
privateDocument.checking = 987654;

await mkdir(artifactDir, {recursive: true});
const executablePath = process.env.BUDGETBOARD_BROWSER_EXECUTABLE || (existsSync('/usr/lib/chromium/chromium') ? '/usr/bin/chromium' : undefined);
const args = process.env.BUDGETBOARD_BROWSER_ARGS ? JSON.parse(process.env.BUDGETBOARD_BROWSER_ARGS) : undefined;
const browser = await chromium.launch({headless: true, executablePath, args});
const completed = [];
const errors = [];
const failures = [];
const checkFilter = process.env.BUDGETBOARD_BROWSER_CHECK ? new RegExp(process.env.BUDGETBOARD_BROWSER_CHECK) : null;

async function fixture({width = 1440, height = 1000, initial = null, delay = 0, seed, emailReady = false, blockedStorage = false} = {}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: 'reduce'});
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/config.mjs*', route => route.fulfill({contentType: 'text/javascript', body: `export const config = {url:'https://budgetboard-qa.supabase.co',key:'sb_publishable_qa',emailCallbacksReady:${emailReady}};`}));
  const mock = `(() => {
    const owner = {id:'00000000-0000-4000-8000-000000000042', email:'budgetboard-qa@example.invalid',email_confirmed_at:'2026-12-11T00:00:00Z',is_anonymous:false};
    let notify = () => {};
    window.__qaWrites = 0;
    window.__qaSignIn = () => notify('SIGNED_IN', {user:owner});
    window.supabase = {createClient() { return {
      auth: {
        onAuthStateChange(callback) {notify=callback;return {data:{subscription:{unsubscribe(){notify=()=>{};}}}};},
        async initialize() {await new Promise(r=>setTimeout(r,${delay}));notify('INITIAL_SESSION',${initial === 'signed-in' ? '{user:owner}' : 'null'});return {error:null};},
        async stopAutoRefresh() {}, async signOut() {notify('SIGNED_OUT',null);return {error:null};},
        async signInWithPassword() {notify('SIGNED_IN',{user:owner});return {error:null};}
      },
      from() { return {select(){return this;},eq(){return this;},async maybeSingle(){return {data:{document:${JSON.stringify(privateDocument)},revision:1,updated_at:'2026-12-12T10:00:00Z'},error:null};},update(){window.__qaWrites++;throw Error('Unexpected account write');},insert(){window.__qaWrites++;throw Error('Unexpected account write');},delete(){window.__qaWrites++;throw Error('Unexpected account write');}};}
    };}};
  })();`;
  await page.route('**/supabase.js*', route => route.fulfill({contentType: 'text/javascript', body: mock}));
  if (seed) await page.addInitScript(({seed, DEMO, PREF}) => {
    if (!localStorage.getItem('budgetboard.qa.seeded')) {
      localStorage.setItem('budgetboard.qa.seeded', '1');
      if (seed.budget) localStorage.setItem(DEMO, JSON.stringify(seed.budget));
      if (seed.preference) localStorage.setItem(PREF, JSON.stringify(seed.preference));
    }
  }, {seed, DEMO, PREF});
  if (blockedStorage) await page.addInitScript(() => {
    const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
    Storage.prototype.getItem = function(key) {if (key === 'dfe.moneyboard.welcome.v1') throw new DOMException('Blocked', 'SecurityError');return get.call(this,key);};
    Storage.prototype.setItem = function(key,value) {if (key === 'dfe.moneyboard.welcome.v1') throw new DOMException('Blocked', 'SecurityError');return set.call(this,key,value);};
  });
  await page.goto(baseURL, {waitUntil: 'networkidle'});
  return {page, context};
}

async function check(name, fn) {
  if (checkFilter && !checkFilter.test(name)) return;
  try {await fn();completed.push(name);console.log('PASS ' + name);}
  catch (error) {failures.push({name, message: error.message});console.error('FAIL ' + name + '\n' + error.stack);}
}

async function clickBackdrop(page) {
  const rect = await page.locator(welcome).boundingBox();
  assert.ok(rect, 'welcome is open');
  const viewport = page.viewportSize();
  const point = rect.x > 5 ? {x: 2, y: Math.max(2, Math.min(viewport.height - 2, rect.y + 12))} : {x: viewport.width - 2, y: 2};
  await page.mouse.click(point.x, point.y);
}

async function noHorizontalOverflow(page, label) {
  const size = await page.evaluate(() => ({width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth}));
  assert.ok(size.scroll <= size.width + 1, `${label}: page ${size.scroll}px is wider than viewport ${size.width}px`);
}

async function chooseExperience(page, level) {
  if (page.viewportSize().width <= 800) {
    if (!(await page.locator('body').evaluate(el => el.classList.contains('menu-open')))) await page.locator('[data-action="menu"]').click();
  }
  await page.locator(`#experience-switch [data-level="${level}"]`).click();
  await page.waitForFunction(level => document.documentElement.dataset.experience === level, level);
  if (page.viewportSize().width <= 800 && await page.locator('body').evaluate(el => el.classList.contains('menu-open'))) await page.locator('[data-action="close-menu"]').click({position: {x: page.viewportSize().width - 5, y: 20}});
}

async function navigate(page, route) {
  await page.evaluate(route => {location.hash = route;}, route);
  await page.waitForFunction(route => location.hash === '#' + route && document.querySelector('#content')?.textContent?.length > 0, route);
  await page.waitForTimeout(40);
}

async function startReplay(page) {
  await page.locator('[data-action="getting-started"]').first().click();
  await page.locator('#dialog [data-action="tutorial"]').click();
  await page.locator(`${tour}[data-step="1"]`).waitFor();
}

async function completeTour(page) {
  for (let step = 1; step <= 5; step++) {
    await page.locator(`${tour}[data-step="${step}"]`).waitFor();
    await page.waitForTimeout(80);
    const coach = await page.locator('.onboarding-coach').boundingBox();
    const viewport = page.viewportSize();
    assert.ok(coach && coach.x >= -1 && coach.y >= -1 && coach.x + coach.width <= viewport.width + 1 && coach.y + coach.height <= viewport.height + 1, `tour step ${step} coach fits viewport`);
    assert.equal(await page.locator('.onboarding-spotlight').isVisible(), true, `tour step ${step} highlights a real target`);
    await noHorizontalOverflow(page, 'tour step ' + step);
    await page.locator(`${tour} [data-onboarding-action="next"]`).click();
  }
  await page.locator(tour).waitFor({state: 'hidden'});
}

try {
  await check('two backdrop clicks dismiss; an inside click resets; dismissal survives reload', async () => {
    const {page, context} = await fixture();
    await page.locator(welcome).waitFor();
    assert.equal(await page.locator(`${welcome} [data-onboarding-action="signin"]`).innerText(), 'Sign in\nOpen your budget with an existing account.');
    await clickBackdrop(page);
    assert.equal(await page.locator(welcome).count(), 1);
    assert.match(await page.locator('#onboarding-dismiss-hint').textContent(), /once more/);
    await page.locator('#onboarding-title').click();
    await clickBackdrop(page);
    assert.equal(await page.locator(welcome).count(), 1);
    await clickBackdrop(page);
    assert.equal(await page.locator(welcome).count(), 0);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), WELCOME), '1');
    assert.equal(await page.evaluate(key => localStorage.getItem(key), DEMO), null);
    await page.reload({waitUntil: 'networkidle'});
    assert.equal(await page.locator(welcome).count(), 0);
    await context.close();
  });

  await check('welcome retains keyboard focus, supports Escape and the visible close button', async () => {
    for (const action of ['escape', 'close']) {
      const {page, context} = await fixture();
      await page.locator(welcome).waitFor();
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.onboardingAction), 'example', 'reverse from heading reaches the last choice');
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Tab');
        const focus = await page.evaluate(() => ({inside: !!document.activeElement?.closest('dialog[open]'), tag: document.activeElement?.tagName, text: document.activeElement?.textContent?.slice(0,90)}));
        assert.equal(focus.inside, true, `Tab ${i+1} stayed inside welcome: ${JSON.stringify(focus)}`);
      }
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Shift+Tab');
        assert.equal(await page.evaluate(() => !!document.activeElement?.closest('dialog[open]')), true, 'reverse Tab stays in welcome');
      }
      if (action === 'escape') await page.keyboard.press('Escape');
      else await page.locator(`${welcome} [data-onboarding-action="close"]`).click();
      assert.equal(await page.locator(welcome).count(), 0);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), WELCOME), '1');
      await context.close();
    }
  });

  await check('keyboard focus stays within tour, Help and Experience in both directions', async () => {
    const {page, context} = await fixture();
    await page.locator(`${welcome} [data-onboarding-action="tutorial"]`).click();
    for (const kind of ['tour', 'help', 'experience']) {
      if (kind === 'help') await page.locator('[data-action="getting-started"]').first().click();
      if (kind === 'experience') await page.locator('#experience-help').click();
      const selector = kind === 'tour' ? tour : '#dialog[open]';
      await page.locator(selector).waitFor();
      for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < 9; i++) {
        await page.keyboard.press(key);
        assert.equal(await page.evaluate(() => !!document.activeElement?.closest('dialog[open]')), true, `${key} remains in active dialog`);
      }
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('dialog[open]').count(), 0);
    }
    await context.close();
  });

  await check('all three welcome choices connect to the app without writing a budget', async () => {
    for (const choice of ['signin', 'example', 'tutorial']) {
      const {page, context} = await fixture();
      await page.locator(`${welcome} [data-onboarding-action="${choice}"]`).click();
      assert.equal(await page.locator(welcome).count(), 0);
      if (choice === 'signin') await page.locator('#authSignin').waitFor();
      if (choice === 'example') assert.equal(await page.locator('.cash-statement').isVisible(), true);
      if (choice === 'tutorial') await completeTour(page);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), DEMO), null);
      assert.equal(await page.evaluate(() => window.__qaWrites), 0);
      await context.close();
    }
  });

  await check('tour supports Back, Skip and Help replay on desktop and phone', async () => {
    for (const width of [1440, 414]) {
      const {page, context} = await fixture({width, height: width < 800 ? 896 : 1000});
      await page.locator(`${welcome} [data-onboarding-action="tutorial"]`).click();
      await page.locator(`${tour} [data-onboarding-action="next"]`).click();
      await page.locator(`${tour}[data-step="2"]`).waitFor();
      await page.locator(`${tour} [data-onboarding-action="back"]`).click();
      await page.locator(`${tour}[data-step="1"]`).waitFor();
      await page.locator(`${tour} [data-onboarding-action="skip"]`).click();
      await startReplay(page);
      await completeTour(page);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), DEMO), null);
      await context.close();
    }
  });

  await check('onboarding waits for auth and never overlays a returning private session', async () => {
    for (const initial of [null, 'signed-in']) {
      const {page, context} = await fixture({initial, delay: 1500});
      assert.equal(await page.locator(welcome).count(), 0, 'no welcome during initial auth');
      if (initial) {
        await page.waitForFunction(() => document.querySelector('#eyebrow')?.textContent?.includes('QA PRIVATE ACCOUNT'));
        assert.equal(await page.locator(welcome).count(), 0);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), WELCOME), null);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), DEMO), null);
        await startReplay(page);
        await completeTour(page);
        assert.match(await page.locator('#eyebrow').textContent(), /QA PRIVATE ACCOUNT/);
        assert.equal(await page.evaluate(() => window.__qaWrites), 0);
      } else await page.locator(welcome).waitFor();
      await context.close();
    }
  });

  await check('auth callbacks are unobscured and a session arriving during welcome closes it', async () => {
    const {page, context} = await fixture();
    await page.locator(welcome).waitFor();
    await page.evaluate(() => window.__qaSignIn());
    await page.waitForFunction(() => document.querySelector('#eyebrow')?.textContent?.includes('QA PRIVATE ACCOUNT'));
    assert.equal(await page.locator(welcome).count(), 0);
    await context.close();
    const second = await fixture();
    await second.page.goto(baseURL + '?code=qa-only-code', {waitUntil: 'networkidle'});
    assert.equal(await second.page.locator(welcome).count(), 0);
    await second.context.close();
  });

  await check('stored preferences and budget survive welcome, tour, and experience switches', async () => {
    const doc = example();doc.plan[0].name = 'QA custom housing';doc.checking = 55000;
    const {page, context} = await fixture({seed: {budget: doc, preference: {experience: 'expert', theme: 'light'}}});
    await page.locator(welcome).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.experience), 'expert');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
    await page.locator(`${welcome} [data-onboarding-action="tutorial"]`).click();
    await completeTour(page);
    const figures = {};
    for (const level of ['simple', 'moderate', 'expert']) {
      await chooseExperience(page, level);
      await navigate(page, 'overview');
      figures[level] = await page.locator('.money-summary .stat-value').allTextContents();
      assert.deepEqual(JSON.parse(await page.evaluate(key => localStorage.getItem(key), DEMO)), doc);
      assert.equal(JSON.parse(await page.evaluate(key => localStorage.getItem(key), PREF)).experience, level);
    }
    assert.deepEqual(figures.simple, figures.moderate);
    assert.deepEqual(figures.simple, figures.expert);
    await page.reload({waitUntil: 'networkidle'});
    assert.equal(await page.evaluate(() => document.documentElement.dataset.experience), 'expert');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
    assert.equal(await page.locator(welcome).count(), 0);
    await context.close();
  });

  await check('320/414/1440/2560 layouts fit and preserve shared 20px card spacing', async () => {
    for (const width of [320, 414, 1440, 2560]) {
      const {page, context} = await fixture({width, height: width < 800 ? 896 : 1440});
      await page.locator(welcome).waitFor();
      await noHorizontalOverflow(page, 'welcome at ' + width);
      await page.screenshot({path: `${artifactDir}/welcome-${width}.png`});
      await page.locator(`${welcome} [data-onboarding-action="example"]`).click();
      const count = {};
      for (const level of ['simple', 'moderate', 'expert']) {
        await chooseExperience(page, level);
        await navigate(page, 'overview');
        count[level] = await page.locator('#content .panel:visible').count();
        await noHorizontalOverflow(page, level + ' overview at ' + width);
        await page.screenshot({path: `${artifactDir}/${level}-${width}.png`, fullPage: true});
        const padding = await page.locator('#content .card:visible').evaluateAll(nodes => nodes.map(node => {
          const style = getComputedStyle(node);return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft];
        }));
        for (const value of padding) assert.deepEqual(value, ['20px','20px','20px','20px'], `shared card spacing ${level} ${width}`);
        for (const route of ['budget', 'cashflow', 'goals', 'settings', 'lab']) {
          await navigate(page, route);
          await noHorizontalOverflow(page, `${level} ${route} at ${width}`);
        }
      }
      assert.ok(count.simple < count.moderate, 'Simple initially expands fewer panels than Moderate');
      await context.close();
    }
  });

  await check('blocked welcome storage still dismisses for this page session', async () => {
    const {page, context} = await fixture({blockedStorage: true});
    await page.locator(`${welcome} [data-onboarding-action="example"]`).click();
    await chooseExperience(page, 'moderate');
    await navigate(page, 'budget');
    await navigate(page, 'overview');
    assert.equal(await page.locator(welcome).count(), 0);
    await context.close();
  });

  assert.deepEqual(errors, [], 'no uncaught browser errors');
  assert.deepEqual(failures, [], 'all browser scenarios pass');
  console.log(JSON.stringify({passed: completed.length, scenarios: completed, artifacts: artifactDir}, null, 2));
} finally { await browser.close();if (server) await new Promise(resolve => server.close(resolve)); }
