import test from 'node:test';
import assert from 'node:assert/strict';
import {connectorCatalog, connectorState, renderConnections, connectorDetails} from '../public/connections.mjs';

test('saved references never turn import-only sources into live connections', () => {
  const options = {mode:'cloud', account:{records:[{kind:'source',provider:'Google Drive',url:'https://drive.google.com/example'}]}};
  for (const id of ['meta-ads','linkedin-ads','clickup','slack','teams','drive']) {
    assert.equal(connectorState(id,options).key,'manual');
  }
  assert.equal(connectorState('smartread',options).key,'unconfirmed');
  const html = renderConnections(options);
  assert.match(html,/A saved reference does not connect the provider account/);
  assert.doesNotMatch(html,/>Connected</);
});

test('Google pilot separates sign-in, setup, configuration and real read evidence', () => {
  assert.equal(connectorState('google-ads',{googleStatus:{status:'configured'}}).key,'signin');
  assert.equal(connectorState('google-ads',{mode:'cloud'}).key,'unchecked');
  assert.equal(connectorState('google-ads',{mode:'cloud',googleStatus:{status:'setup_required'}}).key,'setup_required');
  assert.equal(connectorState('google-ads',{mode:'cloud',googleStatus:{status:'not_authorized'}}).key,'not_authorized');
  const configured = connectorState('google-ads',{mode:'cloud',googleStatus:{status:'configured',accessVerified:false}});
  assert.equal(configured.key,'configured');
  assert.match(configured.label,/unverified/);
  assert.equal(connectorState('google-ads',{mode:'cloud',activity:{'google-ads':{status:'success'}}}).key,'read_success');
  const failed = connectorState('google-ads',{mode:'cloud',googleStatus:{status:'configured'},activity:{'google-ads':{status:'error'}}});
  assert.equal(failed.key,'read_error');
  assert.match(failed.description,/unchanged/);
});

test('filtering exposes usable source actions without inventing OAuth or hiding failures', () => {
  assert.equal(new Set(connectorCatalog.map(item=>item.id)).size,connectorCatalog.length);
  const api = renderConnections({filter:'api',activity:{github:{status:'error',message:'A public issue could not be read.'}}});
  assert.match(api,/Last lookup failed/);
  assert.match(api,/data-action="source-connect" data-provider="github"/);
  assert.match(api,/data-action="source-connect" data-provider="holidays"/);
  assert.doesNotMatch(api,/id="source-meta-ads"/);
  const manual = renderConnections({filter:'imports'});
  assert.match(manual,/id="source-clickup"/);
  assert.doesNotMatch(manual,/id="source-holidays"/);
  assert.doesNotMatch(manual,/Connect with Google|Connect with Slack/);
});

test('CSV imports and local saves cannot verify Google API access', () => {
  const options = {mode:'cloud',googleStatus:{status:'configured',accessVerified:false}};
  for (const kind of ['file','save']) {
    const activity = {'google-ads':{kind,status:'success',message:'Selected rows saved.'}};
    const state = connectorState('google-ads',{...options,activity});
    assert.equal(state.key,'configured');
    assert.match(state.label,/unverified/);
    assert.match(renderConnections({...options,activity}),/Last activity this visit/);
  }
  const activity = {'google-ads':{kind:'file',status:'success',lastRead:{status:'error',message:'Google access was declined.'}}};
  assert.equal(connectorState('google-ads',{...options,activity}).key,'read_error');
  activity['google-ads'].lastRead.status='success';
  assert.equal(connectorState('google-ads',{...options,activity}).key,'read_success');
});

test('request history is explicitly temporary and escapes messages', () => {
  const activity = {github:{status:'error',at:'2026-12-10T18:00:00Z',message:'<img src=x onerror="alert(1)"> & retry'}};
  const html = renderConnections({activity});
  assert.match(html,/Last request this visit/);
  assert.match(html,/&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt; &amp; retry/);
  assert.doesNotMatch(html,/<img src=x/);
  const details = connectorDetails('github',{activity});
  assert.match(details,/Public issues only/);
  assert.match(details,/rel="noopener noreferrer"/);
  assert.equal(connectorState('unlisted'),null);
  assert.match(connectorDetails('<script>'),/not in the catalog/);
});
