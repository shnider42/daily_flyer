import test from 'node:test';
import assert from 'node:assert/strict';
import {connectorCatalog} from '../public/connections.mjs';
import {getSourceGuide, renderSourceGuide, renderSourceStart} from '../public/source-guides.mjs';

test('every supported source explains the input, visible result and destination', () => {
  for (const {id} of connectorCatalog) {
    const guide = getSourceGuide(id);
    assert.ok(guide?.what && guide.visible && guide.destination,id);
    assert.ok(guide.provide.length > 0 && guide.steps.length > 0,id);
    assert.ok(guide.input.label && guide.input.placeholder && guide.sourceName.help,id);
    const html = renderSourceGuide(id);
    assert.match(html,/What you will see/);
    assert.match(html,/What to provide/);
    assert.match(html,/Where do I find this/);
    assert.match(html,new RegExp('data-action="source-example" data-provider="'+id+'"'));
  }
});

test('GitHub guide distinguishes the accepted issue link from repositories and PRs', () => {
  const guide = getSourceGuide('github');
  assert.match(guide.input.placeholder,/\/issues\/123$/);
  assert.deepEqual(guide.terms.map(([label])=>label),['Repository','Issue','Pull request (PR)']);
  const html = renderSourceGuide('github');
  assert.match(html,/Issues tab/);
  assert.match(html,/\/pull\//);
  assert.match(html,/Private issues need a future authorized connection/);
  assert.match(html,/Open issues go to Inbox; closed issues go to Done/);
});

test('Slack and Teams guides require supplied text and keep links and dates optional', () => {
  for (const id of ['slack','teams']) {
    const guide = getSourceGuide(id);
    assert.match(guide.provide.join(' '),/text/);
    assert.match(guide.provide.join(' '),/Optional/);
    assert.match(guide.provide.join(' '),/tomorrow/);
    assert.match(guide.note,/does not fetch/);
    assert.doesNotMatch(renderSourceGuide(id),/Connect your account|Authorize Slack|Authorize Microsoft/);
  }
  assert.match(getSourceGuide('teams').note,/no Microsoft tenant setup/);
  assert.match(getSourceGuide('teams').steps.join(' '),/leave the link blank/);
});

test('quick starts distinguish sample actions from user inputs and escape client names', () => {
  const html = renderSourceStart({accountName:'<img src=x onerror="alert(1)"> & Client'});
  assert.match(html,/Start with something you know/);
  assert.match(html,/No advertising account is needed/);
  assert.match(html,/Examples use sample data and do not connect an external account/);
  for (const id of ['github','slack','teams']) {
    assert.match(html,new RegExp('data-action="source-example" data-provider="'+id+'"'));
    assert.match(html,new RegExp('data-action="source-connect" data-provider="'+id+'"'));
  }
  assert.match(html,/&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt; &amp; Client/);
  assert.doesNotMatch(html,/<img src=x/);
});

test('unknown source identifiers are safe and help stays behind a disclosure', () => {
  for (const id of ['unknown','__proto__','<script>']) {
    assert.equal(getSourceGuide(id),null);
    assert.match(renderSourceGuide(id),/Choose a listed source/);
    assert.doesNotMatch(renderSourceGuide(id),/<script>/);
  }
  const compact = renderSourceGuide('slack',{compact:true});
  assert.match(compact,/source-guide--compact/);
  assert.match(compact,/<details class="source-guide-more"><summary>/);
  assert.doesNotMatch(compact,/<details[^>]* open/);
  const practice = renderSourceGuide('slack',{compact:true,showExample:false});
  assert.match(practice,/What to provide/);
  assert.doesNotMatch(practice,/data-action="source-example"/);
});
