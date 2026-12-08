const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, apikey, x-client-info, content-type',
  'cache-control': 'no-store',
  'content-type': 'application/json'
};
const reply = (code, status) => Response.json({code}, {status, headers});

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
    if (!auth.ok) return auth.status >= 500 ? reply('unavailable',503) : reply('signin',401);
    const user = await auth.json();
    if (!user.id || user.is_anonymous || !user.email_confirmed_at) return reply('signin',401);
    if (!env('MM_ADS_OWNER_ID') || env('MM_ADS_OWNER_ID') !== user.id) return reply('setup',403);

    let body;
    try { body = await req.json(); } catch { return reply('campaign',400); }
    const campaignId = body?.campaignId;
    if (typeof campaignId !== 'string' || !/^[1-9]\d{0,18}$/.test(campaignId)) return reply('campaign',400);
    const customerId = env('MM_ADS_CUSTOMER_ID'), developerToken = env('MM_ADS_DEVELOPER_TOKEN');
    const loginId = env('MM_ADS_LOGIN_CUSTOMER_ID');
    if (!/^\d{10}$/.test(customerId || '') || !developerToken || (loginId && !/^\d{10}$/.test(loginId))) return reply('setup',503);
    let credentials;
    try { credentials = JSON.parse(env('MM_ADS_SERVICE_ACCOUNT') || '{}'); } catch { return reply('setup',503); }
    if (!credentials.client_email || !credentials.private_key) return reply('setup',503);
    let token;
    try { token = await accessToken(credentials); } catch { return reply('provider_access',502); }

    const adsHeaders = {'content-type':'application/json', authorization:'Bearer '+token, 'developer-token':developerToken};
    if (loginId) adsHeaders['login-customer-id'] = loginId;
    const search = query => network('https://googleads.googleapis.com/v26/customers/'+customerId+'/googleAds:search', {
      method:'POST', headers:adsHeaders, body:JSON.stringify({query})
    });
    const providerError = status => status === 429 ? reply('quota',429)
      : [401,403].includes(status) ? reply('provider_access',502) : reply('unavailable',502);
    const where = ' FROM campaign WHERE campaign.id = '+campaignId;
    const details = await search('SELECT customer.id, customer.currency_code, customer.time_zone, campaign.id, campaign.name'+where);
    if (!details.ok) return providerError(details.status);
    const info = (await details.json()).results?.[0];
    if (!info) return reply('missing',404);
    if (info.customer?.currencyCode !== 'USD') return reply('currency',422);
    if (info.customer.id !== customerId || info.campaign?.id !== campaignId || !info.campaign.name || !info.customer.timeZone) return reply('unavailable',502);
    const response = await search('SELECT segments.date, metrics.cost_micros'+where+' AND segments.date DURING LAST_7_DAYS ORDER BY segments.date');
    if (!response.ok) return providerError(response.status);
    const page = await response.json();
    const results = page.results ?? [];
    if (!Array.isArray(results) || results.length > 7 || page.nextPageToken) return reply('unavailable',502);
    const days = new Set();
    const rows = [];
    for (const row of results) {
      const date = row.segments?.date, micros = row.metrics?.costMicros;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || days.has(date) || micros == null ||
          !/^\d+$/.test(String(micros)) || !Number.isSafeInteger(Number(micros))) return reply('unavailable',502);
      days.add(date);rows.push({date, spend:Number(micros)/1000000});
    }
    return Response.json({customerId, campaignId, name:info.campaign.name, timezone:info.customer.timeZone, rows}, {headers});
  } catch { return reply('unavailable',503); }
}
