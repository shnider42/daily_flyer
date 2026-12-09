import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, signSession, validSession } from '../server.mjs';

const secret = 'test-only-invitation-key-with-ample-length-0123456789';

async function fixture(t, options = {}) {
  const publicDir = await mkdtemp(join(tmpdir(), 'side-a-access-'));
  await writeFile(join(publicDir, 'index.html'), '<h1>PRIVATE_COLLECTION_MARKER</h1>');
  await writeFile(join(publicDir, 'catalog.json'), '["PRIVATE_TRACK_MARKER"]');
  await writeFile(join(publicDir, 'app.mjs'), '/* PRIVATE_SCRIPT_MARKER */');
  const server = createApp({ secret, publicDir, ...options });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await rm(publicDir, { recursive: true, force: true }); });
  return `http://127.0.0.1:${server.address().port}`;
}

test('requires a strong invitation and refuses development mode in production', () => {
  assert.throws(() => createApp({ secret: '', devMode: false }), /SIDE_A_INVITE_KEY/);
  assert.throws(() => createApp({ secret: 'short', devMode: false }), /SIDE_A_INVITE_KEY/);
  assert.throws(() => createApp({ secret, devMode: true, production: true }), /production/);
});

test('unauthenticated visitors cannot read HTML, catalog, scripts or personalization', async t => {
  const base = await fixture(t);
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /A private invitation/);
  for (const path of ['/index.html', '/catalog.json', '/app.mjs', '/api/config', '/%63atalog.json', '/foo/../catalog.json']) {
    const response = await fetch(base + path);
    assert.doesNotMatch(await response.text(), /PRIVATE_|For Mom/);
    if (path !== '/index.html') assert.equal(response.status, 401);
  }
  assert.equal((await fetch(base + '/healthz')).status, 200);
});

test('valid invitation grants a secure session; invalid values never echo', async t => {
  const base = await fixture(t, { production: true });
  const wrong = await fetch(base + '/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'wrong-secret-marker' }) });
  assert.equal(wrong.status, 401);
  assert.doesNotMatch(await wrong.text(), /wrong-secret-marker/);
  const response = await fetch(base + '/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: secret }) });
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie');
  for (const flag of ['HttpOnly', 'SameSite=Lax', 'Secure', 'Max-Age=2592000']) assert.ok(cookie.includes(flag));
  assert.ok(!cookie.includes(secret));
  const headers = { Cookie: cookie.split(';')[0] };
  assert.match(await (await fetch(base, { headers })).text(), /PRIVATE_COLLECTION_MARKER/);
  assert.match(await (await fetch(base + '/catalog.json', { headers })).text(), /PRIVATE_TRACK_MARKER/);
  assert.equal((await fetch(base + '/api/config', { headers })).status, 200);
  const logout = await fetch(base + '/api/logout', { method: 'POST', headers });
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
});

test('session validation rejects tampering, expiration, and secret rotation', () => {
  const now = Date.now();
  const token = signSession(secret, now);
  assert.equal(validSession(token, secret, now), true);
  assert.equal(validSession(token + 'x', secret, now), false);
  assert.equal(validSession(token.replace('v1.', 'v2.'), secret, now), false);
  assert.equal(validSession(token, secret + 'rotated', now), false);
  assert.equal(validSession(token, secret, now + 31 * 86400000), false);
  assert.equal(validSession('v1.Infinity.x', secret, now), false);
});

test('rejects cross-origin login and oversized body; keeps restrictive headers', async t => {
  const base = await fixture(t);
  const crossOrigin = await fetch(base + '/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://unrelated.invalid' }, body: JSON.stringify({ key: secret }) });
  assert.equal(crossOrigin.status, 403);
  const oversized = await fetch(base + '/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'x'.repeat(4000) }) });
  assert.equal(oversized.status, 413);
  const response = await fetch(base + '/healthz');
  assert.match(response.headers.get('x-robots-tag'), /noindex/);
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('authorized static serving cannot traverse into server source', async t => {
  const base = await fixture(t);
  const headers = { Cookie: `side_a_session=${signSession(secret)}` };
  for (const path of ['/server.mjs', '/..%2fserver.mjs', '/%2e%2e%2fserver.mjs', '/.env', '/.git/config', '/catalog.json%00']) {
    const response = await fetch(base + path, { headers });
    assert.ok([400, 404].includes(response.status), `${path}: ${response.status}`);
    assert.doesNotMatch(await response.text(), /SIDE_A_INVITE_KEY/);
  }
});
