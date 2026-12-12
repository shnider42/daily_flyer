import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveTeamConfig} from '../build-config.mjs';

const ready = {
  DAYBOARD_TEAMS_ENABLED: 'true',
  DAYBOARD_SUPABASE_URL: 'https://example.supabase.co/',
  DAYBOARD_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic_test_only',
  DAYBOARD_EMAIL_PROVIDER: 'Test email provider',
  DAYBOARD_AUTH_ADMISSION_VERIFIED: 'true',
  DAYBOARD_SMTP_VERIFIED: 'true',
  DAYBOARD_AUTH_CALLBACK_VERIFIED: 'true',
};

test('disabled releases expose no backend or email-provider configuration', () => {
  assert.deepEqual(resolveTeamConfig({}, {...ready, DAYBOARD_TEAMS_ENABLED: 'false'}), {enabled: false, url: '', publishableKey: '', emailProvider: ''});
  assert.deepEqual(resolveTeamConfig(), {enabled: false, url: '', publishableKey: '', emailProvider: ''});
});

test('enabled releases require the named email provider and recorded admission/delivery checks', () => {
  for (const key of ['DAYBOARD_EMAIL_PROVIDER', 'DAYBOARD_AUTH_ADMISSION_VERIFIED', 'DAYBOARD_SMTP_VERIFIED', 'DAYBOARD_AUTH_CALLBACK_VERIFIED']) {
    const env = {...ready}; delete env[key];
    assert.throws(() => resolveTeamConfig({}, env), new RegExp(key));
  }
  assert.deepEqual(resolveTeamConfig({}, ready), {enabled: true, sharedEnabled: true, personalEnabled: false, url: 'https://example.supabase.co', publishableKey: ready.DAYBOARD_SUPABASE_PUBLISHABLE_KEY, hostingMode: 'dedicated', authMode: 'email-link', emailProvider: 'Test email provider'});
});

const sharedPassword = {
  DAYBOARD_TEAMS_ENABLED: 'true',
  DAYBOARD_SUPABASE_URL: 'https://existing.supabase.co',
  DAYBOARD_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic_test_only',
  DAYBOARD_HOSTING_MODE: 'shared-project', DAYBOARD_AUTH_MODE: 'password',
  DAYBOARD_SHARED_PROJECT_APPROVED: 'true', DAYBOARD_WORKSPACE_ACCESS_VERIFIED: 'true', DAYBOARD_PASSWORD_AUTH_VERIFIED: 'true',
};

test('shared-account password release requires consent, workspace isolation and working password authentication without declaring email delivery', () => {
  for (const key of ['DAYBOARD_SHARED_PROJECT_APPROVED', 'DAYBOARD_WORKSPACE_ACCESS_VERIFIED', 'DAYBOARD_PASSWORD_AUTH_VERIFIED']) {
    const env = {...sharedPassword}; delete env[key];
    assert.throws(() => resolveTeamConfig({}, env), new RegExp(key));
  }
  const config = resolveTeamConfig({}, {...sharedPassword, DAYBOARD_EMAIL_PROVIDER: 'Unused sender'});
  assert.equal(config.hostingMode, 'shared-project');
  assert.equal(config.authMode, 'password');
  assert.equal(config.emailProvider, '', 'password-only deployments do not imply tested email delivery');
  assert.throws(() => resolveTeamConfig({}, {...sharedPassword, DAYBOARD_HOSTING_MODE: 'dedicated'}), /DAYBOARD_AUTH_ADMISSION_VERIFIED/);
});

test('adding email links to shared accounts requires independently verified delivery and callback', () => {
  const env = {...sharedPassword, DAYBOARD_AUTH_MODE: 'password-and-email-link', DAYBOARD_EMAIL_PROVIDER: 'Verified sender', DAYBOARD_SMTP_VERIFIED: 'true', DAYBOARD_AUTH_CALLBACK_VERIFIED: 'true'};
  for (const key of ['DAYBOARD_EMAIL_PROVIDER', 'DAYBOARD_SMTP_VERIFIED', 'DAYBOARD_AUTH_CALLBACK_VERIFIED']) {
    const incomplete = {...env}; delete incomplete[key];
    assert.throws(() => resolveTeamConfig({}, incomplete), new RegExp(key));
  }
  assert.equal(resolveTeamConfig({}, env).emailProvider, 'Verified sender');
});

test('unknown auth/hosting modes and unsafe account-management links fail closed', () => {
  assert.throws(() => resolveTeamConfig({}, {...sharedPassword, DAYBOARD_AUTH_MODE: 'anonymous'}), /authentication mode/);
  assert.throws(() => resolveTeamConfig({}, {...sharedPassword, DAYBOARD_HOSTING_MODE: 'auto'}), /hosting mode/);
  for (const url of ['http://account.example.test', 'https://user:password@account.example.test', 'https://account.example.test?token=private']) {
    assert.throws(() => resolveTeamConfig({}, {...sharedPassword, DAYBOARD_ACCOUNT_APP_URL: url}), /HTTPS origin/);
  }
  assert.equal(resolveTeamConfig({}, {...sharedPassword, DAYBOARD_ACCOUNT_APP_URL: 'https://account.example.test/'}).accountAppUrl, 'https://account.example.test');
});

test('release configuration rejects privileged keys and non-origin backend URLs', () => {
  for (const key of ['sb_secret_do_not_publish', 'eyJserviceRoleExample', 'sb_publishable_test\nsecret']) {
    assert.throws(() => resolveTeamConfig({}, {...ready, DAYBOARD_SUPABASE_PUBLISHABLE_KEY: key}), /publishable API key/);
  }
  for (const url of ['http://example.supabase.co', 'https://user:password@example.supabase.co', 'https://example.supabase.co/path', 'https://example.supabase.co?secret=value']) {
    assert.throws(() => resolveTeamConfig({}, {...ready, DAYBOARD_SUPABASE_URL: url}), /HTTPS origin/);
  }
});

test('private account boards can be released without activating shared workspaces', () => {
  const env = {...sharedPassword, DAYBOARD_TEAMS_ENABLED: 'false', DAYBOARD_PERSONAL_ENABLED: 'true', DAYBOARD_PERSONAL_ACCESS_VERIFIED: 'true'};
  delete env.DAYBOARD_WORKSPACE_ACCESS_VERIFIED;
  const config = resolveTeamConfig({}, env);
  assert.equal(config.enabled, true);
  assert.equal(config.personalEnabled, true);
  assert.equal(config.sharedEnabled, false);
  for (const key of ['DAYBOARD_SHARED_PROJECT_APPROVED', 'DAYBOARD_PERSONAL_ACCESS_VERIFIED', 'DAYBOARD_PASSWORD_AUTH_VERIFIED']) {
    const incomplete = {...env}; delete incomplete[key];
    assert.throws(() => resolveTeamConfig({}, incomplete), new RegExp(key));
  }
  assert.throws(() => resolveTeamConfig({}, {...env, DAYBOARD_TEAMS_ENABLED: 'true'}), /DAYBOARD_WORKSPACE_ACCESS_VERIFIED/);
  assert.deepEqual(resolveTeamConfig({}, {...env, DAYBOARD_PERSONAL_ENABLED: 'false'}), {enabled: false, url: '', publishableKey: '', emailProvider: ''});
});
