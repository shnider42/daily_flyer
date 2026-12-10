const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, apikey, x-client-info, content-type',
  'access-control-expose-headers': 'retry-after',
  'cache-control': 'no-store',
  'content-type': 'application/json'
};
const reply = (code, status, retryAfter) => Response.json({code, ...(retryAfter ? {retryAfter} : {})}, {
  status, headers: {...headers, ...(retryAfter ? {'retry-after':String(retryAfter)} : {})}
});

function configuration(env) {
  const customerId = env('MM_ADS_CUSTOMER_ID'), loginId = env('MM_ADS_LOGIN_CUSTOMER_ID');
  const rawCredentials = env('MM_ADS_SERVICE_ACCOUNT');
  let credentials;
  try { credentials = JSON.parse(rawCredentials || '{}'); } catch {}
  const credentialShape = typeof credentials?.client_email === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credentials.client_email) &&
    typeof credentials?.private_key === 'string' && credentials.private_key.trim().length > 0;
  const checks = [
    {key:'MM_ADS_CUSTOMER_ID', label:'Google Ads customer', state:!customerId ? 'missing' : /^\d{10}$/.test(customerId) ? 'configured' : 'invalid'},
    {key:'MM_ADS_SERVICE_ACCOUNT', label:'Service account credentials', state:!rawCredentials ? 'missing' : credentialShape ? 'configured' : 'invalid'},
    {key:'MM_ADS_LOGIN_CUSTOMER_ID', label:'Manager account (optional)', state:!loginId ? 'not_required' : /^\d{10}$/.test(loginId) ? 'configured' : 'invalid'}
  ];
  return {customerId, loginId, credentials, checks, missing:checks.filter(c=>['missing','invalid'].includes(c.state)).map(c=>c.key)};
}

function retryDelay(response) {
  const value = response.headers.get('retry-after');
  if (!value) return undefined;
  const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1000);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 86400) : undefined;
}

async function providerError(response) {
  if (response.status === 429) return reply('quota',429,retryDelay(response));
  // Provider messages may contain identifiers. Expose only known error codes.
  let errors = [];
  try {
    const data = await response.json();
    errors = (Array.isArray(data?.error?.details) ? data.error.details : [])
      .flatMap(detail=>Array.isArray(detail.errors) ? detail.errors : []);
  } catch {}
  if (errors.some(error=>error?.errorCode?.authorizationError === 'CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION')) {
    return reply('project_access',502);
  }
  return [401,403].includes(response.status) ? reply('provider_access',502) : reply('unavailable',502);
}

export async function handleReport(req, {env, request, accessToken}) {
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers});
  if (req.method !== 'POST') return reply('method', 405);
  const authorization = req.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return reply('signin', 401);
  const network = (url, init) => request(url, {...init, redirect:'error', signal:AbortSignal.timeout(12000)});
  try {
    const auth = await network(env('SUPABASE_URL') + '/auth/v1/user', {
      headers: {authorization, apikey: env('SUPABASE_ANON_KEY')}
    });
    if (!auth.ok) return auth.status >= 500 || auth.status === 429 ? reply('unavailable',503) : reply('signin',401);
    const user = await auth.json();
    if (!user.id || user.is_anonymous || !user.email_confirmed_at) return reply('signin',401);
    if (!env('MM_ADS_OWNER_ID')) return reply('setup',503);
    if (env('MM_ADS_OWNER_ID') !== user.id) return reply('operator',403);

    let body;
    try { body = await req.json(); } catch { return reply('campaign',400); }
    if (body?.action && !['status','spend'].includes(body.action)) return reply('request',400);
    const config = configuration(env);
    if (body?.action === 'status') {
      // Structural readiness only: no OAuth token or provider API call.
      return Response.json({
        provider:'google_ads', status:config.missing.length ? 'setup_required' : 'configured', accessVerified:false,
        ...(config.checks[0].state === 'configured' ? {customerId:config.customerId} : {}),
        missing:config.missing, checks:config.checks
      }, {headers});
    }
    const campaignId = body?.campaignId;
    if (typeof campaignId !== 'string' || !/^[1-9]\d{0,18}$/.test(campaignId)) return reply('campaign',400);
    if (config.missing.length) return reply('setup',503);
    let token;
    try { token = await accessToken(config.credentials); } catch { return reply('provider_access',502); }
    if (typeof token !== 'string' || !token) return reply('provider_access',502);

    // Google Cloud project access replaced developer tokens on September 9, 2026.
    const adsHeaders = {'content-type':'application/json', authorization:'Bearer '+token};
    if (config.loginId) adsHeaders['login-customer-id'] = config.loginId;
    const search = query => network('https://googleads.googleapis.com/v26/customers/'+config.customerId+'/googleAds:search', {
      method:'POST', headers:adsHeaders, body:JSON.stringify({query})
    });
    const where = ' FROM campaign WHERE campaign.id = '+campaignId;
    const details = await search('SELECT customer.id, customer.currency_code, customer.time_zone, campaign.id, campaign.name'+where);
    if (!details.ok) return providerError(details);
    const metadata = await details.json();
    if (metadata.nextPageToken || (metadata.results !== undefined && (!Array.isArray(metadata.results) || metadata.results.length > 1))) return reply('unavailable',502);
    const info = metadata.results?.[0];
    if (!info) return reply('missing',404);
    if (info.customer?.currencyCode !== 'USD') return reply('currency',422);
    if (info.customer.id !== config.customerId || info.campaign?.id !== campaignId ||
        typeof info.campaign.name !== 'string' || !info.campaign.name.trim() ||
        typeof info.customer.timeZone !== 'string' || !info.customer.timeZone) return reply('unavailable',502);
    const response = await search('SELECT segments.date, metrics.cost_micros'+where+' AND segments.date DURING LAST_7_DAYS ORDER BY segments.date');
    if (!response.ok) return providerError(response);
    const page = await response.json();
    const results = page.results ?? [];
    if (!Array.isArray(results) || results.length > 7 || page.nextPageToken) return reply('unavailable',502);
    const days = new Set();
    const rows = [];
    for (const row of results) {
      const date = row?.segments?.date, micros = row?.metrics?.costMicros;
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !Number.isFinite(Date.parse(date+'T00:00:00Z')) || new Date(date+'T00:00:00Z').toISOString().slice(0,10) !== date ||
          days.has(date) || micros == null ||
          !/^\d+$/.test(String(micros)) || !Number.isSafeInteger(Number(micros))) return reply('unavailable',502);
      days.add(date);rows.push({date, spend:Number(micros)/1000000});
    }
    return Response.json({customerId:config.customerId, campaignId, name:info.campaign.name, timezone:info.customer.timeZone, rows}, {headers});
  } catch { return reply('unavailable',503); }
}
