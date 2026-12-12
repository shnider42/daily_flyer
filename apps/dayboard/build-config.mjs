import {authOptions} from './public/team-auth.mjs';

/** Release attestations record observed setup; database authorization remains independent. */
export function resolveTeamConfig(source = {}, env = {}) {
  const sharedEnabled = env.DAYBOARD_TEAMS_ENABLED === undefined ? source.enabled === true && source.sharedEnabled !== false : env.DAYBOARD_TEAMS_ENABLED === 'true';
  const personalEnabled = env.DAYBOARD_PERSONAL_ENABLED === undefined ? source.personalEnabled === true : env.DAYBOARD_PERSONAL_ENABLED === 'true';
  const enabled = sharedEnabled || personalEnabled;
  if (!enabled) return {enabled: false, url: '', publishableKey: '', emailProvider: ''};
  const config = {
    enabled: true,
    sharedEnabled,
    personalEnabled,
    url: env.DAYBOARD_SUPABASE_URL || source.url,
    publishableKey: env.DAYBOARD_SUPABASE_PUBLISHABLE_KEY || source.publishableKey,
    hostingMode: env.DAYBOARD_HOSTING_MODE || source.hostingMode || 'dedicated',
    authMode: env.DAYBOARD_AUTH_MODE || source.authMode || 'email-link',
    emailProvider: '',
  };
  const methods = authOptions(config);
  const backend = new URL(config.url);
  if (backend.protocol !== 'https:' || backend.username || backend.password || backend.pathname !== '/' || backend.search || backend.hash) throw new Error('Team backend must be an HTTPS origin.');
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey)) throw new Error('Team mode requires a publishable API key. Secret and service-role keys are not accepted.');
  if (methods.sharedAccounts) {
    if (env.DAYBOARD_SHARED_PROJECT_APPROVED !== 'true') throw new Error('Record approval to share the existing account system, capacity, and availability before setting DAYBOARD_SHARED_PROJECT_APPROVED=true.');
    if (sharedEnabled && env.DAYBOARD_WORKSPACE_ACCESS_VERIFIED !== 'true') throw new Error('Verify existing accounts cannot access or create shared Dayboard workspaces without membership or organizer approval, then set DAYBOARD_WORKSPACE_ACCESS_VERIFIED=true.');
    const accountAppUrl = env.DAYBOARD_ACCOUNT_APP_URL || source.accountAppUrl || '';
    if (accountAppUrl) {
      const accountApp = new URL(accountAppUrl);
      if (accountApp.protocol !== 'https:' || accountApp.username || accountApp.password || accountApp.pathname !== '/' || accountApp.search || accountApp.hash) throw new Error('The account application link must be an HTTPS origin.');
      config.accountAppUrl = accountApp.origin;
    }
  } else if (env.DAYBOARD_AUTH_ADMISSION_VERIFIED !== 'true') {
    throw new Error('Verify the registered Before User Created hook rejects uninvited accounts, then set DAYBOARD_AUTH_ADMISSION_VERIFIED=true.');
  }
  if (personalEnabled && env.DAYBOARD_PERSONAL_ACCESS_VERIFIED !== 'true') throw new Error('Verify private board ownership, migration preservation, two-browser loading and conflict protection, then set DAYBOARD_PERSONAL_ACCESS_VERIFIED=true.');
  if (methods.password && env.DAYBOARD_PASSWORD_AUTH_VERIFIED !== 'true') throw new Error('Verify password sign-in for an existing verified account, then set DAYBOARD_PASSWORD_AUTH_VERIFIED=true.');
  if (methods.emailLink) {
    config.emailProvider = (env.DAYBOARD_EMAIL_PROVIDER || source.emailProvider || '').trim();
    if (!config.emailProvider || config.emailProvider.length > 80 || /[\x00-\x1f\x7f]/.test(config.emailProvider)) throw new Error('Identify the configured sign-in email provider with DAYBOARD_EMAIL_PROVIDER before enabling email links.');
    if (env.DAYBOARD_SMTP_VERIFIED !== 'true') throw new Error('Verify sign-in delivery to an invited non-organization account, then set DAYBOARD_SMTP_VERIFIED=true.');
    if (env.DAYBOARD_AUTH_CALLBACK_VERIFIED !== 'true') throw new Error('Verify the exact Dayboard sign-in callback and invitation return, then set DAYBOARD_AUTH_CALLBACK_VERIFIED=true.');
  }
  config.url = backend.origin;
  return config;
}
