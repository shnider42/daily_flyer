import test from 'node:test';
import assert from 'node:assert/strict';
import {compatibilityBuildEnvironment} from './dayboard-build-env.mjs';
import {resolveTeamConfig} from '../apps/dayboard/build-config.mjs';

test('compatibility builds disable both connections even when inherited and source configuration enable them', () => {
  const source = {
    enabled: true, sharedEnabled: true, personalEnabled: true,
    url: 'https://example.supabase.co', publishableKey: 'sb_publishable_fixture',
    hostingMode: 'shared-project', authMode: 'password',
  };
  const inherited = {
    PATH: '/fixture/bin', NODE_ENV: 'test',
    DAYBOARD_TEAMS_ENABLED: 'true', DAYBOARD_PERSONAL_ENABLED: 'true',
    DAYBOARD_SUPABASE_URL: source.url,
    DAYBOARD_SUPABASE_PUBLISHABLE_KEY: source.publishableKey,
    DAYBOARD_SHARED_PROJECT_APPROVED: 'true',
    DAYBOARD_WORKSPACE_ACCESS_VERIFIED: 'true',
    DAYBOARD_PERSONAL_ACCESS_VERIFIED: 'true',
    DAYBOARD_PASSWORD_AUTH_VERIFIED: 'true',
    MAYHEM_SUPABASE_URL: source.url,
    MAYHEM_SUPABASE_PUBLISHABLE_KEY: source.publishableKey,
    RENDER: 'true', RENDER_SERVICE_ID: 'fixture',
  };
  const original = structuredClone(inherited);
  const env = compatibilityBuildEnvironment(inherited);
  assert.deepEqual(inherited, original, 'Production configuration must not be mutated.');
  assert.equal(env.PATH, inherited.PATH);
  assert.equal(env.NODE_ENV, inherited.NODE_ENV);
  assert.deepEqual(resolveTeamConfig(source, env), {
    enabled: false, url: '', publishableKey: '', emailProvider: '',
  });
  assert.deepEqual(Object.keys(env).filter(key => /^(?:DAYBOARD_|MAYHEM_SUPABASE_|RENDER)/.test(key)).sort(), [
    'DAYBOARD_PERSONAL_ENABLED', 'DAYBOARD_TEAMS_ENABLED',
  ]);
});
