import { editRecord } from './account.mjs';

const providerMessages = {
  setup: 'Google Ads needs operator setup for this workspace. Ask the operator to configure the reporting account and read-only access.',
  operator: 'This Google Ads pilot is assigned to another operator. Ask the workspace operator to check the account assignment.',
  signin: 'Sign in again to read your Google Ads account.',
  campaign: 'Enter the numeric ID from Google Ads.',
  missing: 'Google Ads could not find that campaign in the linked customer account.',
  currency: 'This campaign is billed in another currency. The ledger currently accepts USD.',
  quota: 'Google Ads reached its request limit. Try again later.',
  provider_access: 'Google declined reporting access. Check the service account credentials and its read-only access to the selected Ads customer.',
  project_access: 'The Google Cloud project is not approved for production Ads accounts. The operator must request production access in Google Cloud.',
  request: 'This reporting request is not supported. Reopen the Google Ads connection and try again.',
  status_unavailable: 'The reporting service needs an update before setup can be checked. Ask the workspace operator to update the connector.',
  unavailable: 'The reporting service could not complete this request. Try again.'
};

function connectionError(code, retryAfter) {
  if (!Object.hasOwn(providerMessages,code)) code = 'unavailable';
  const seconds = Number(retryAfter);
  const error = Error(providerMessages[code]);
  error.code = code;
  error.state = ({setup:'setup_required',operator:'not_authorized',signin:'signin_required',quota:'rate_limited'})[code] || 'error';
  if (Number.isFinite(seconds) && seconds > 0 && seconds <= 86400) error.retryAfter = Math.ceil(seconds);
  return error;
}

async function invokeGoogle(client, body) {
  let result;
  try { result = await client.functions.invoke('mm-google-ads', {body}); }
  catch { throw connectionError('unavailable'); }
  const {data,error} = result || {};
  if (error) {
    let detail;
    try { detail = await error.context.json(); } catch {}
    throw connectionError(detail?.code || (error.context?.status === 401 ? 'signin' : 'unavailable'), detail?.retryAfter);
  }
  if (!data || data.code) throw connectionError(data?.code);
  return data;
}

export function readGoogleSpend(client, campaignId) {
  return invokeGoogle(client,{campaignId});
}

export async function readGoogleConnection(client) {
  let data;
  try { data = await invokeGoogle(client,{action:'status'}); }
  catch (error) {
    // The first deployed pilot understood only campaign reads. Keep a useful
    // fallback if the frontend and function are updated at different times.
    if (['campaign','request'].includes(error.code)) throw connectionError('status_unavailable');
    throw error;
  }
  const fields = ['MM_ADS_CUSTOMER_ID','MM_ADS_SERVICE_ACCOUNT','MM_ADS_LOGIN_CUSTOMER_ID'];
  const validCheck = check => check && typeof check === 'object' && fields.includes(check.key) &&
    typeof check.label === 'string' && check.label.trim() && check.label.length <= 120 &&
    ['configured','missing','invalid','not_required'].includes(check.state) &&
    (check.state !== 'not_required' || check.key === 'MM_ADS_LOGIN_CUSTOMER_ID');
  if (data.provider !== 'google_ads' || !['configured','setup_required'].includes(data.status) ||
      data.accessVerified !== false || !Array.isArray(data.checks) || data.checks.length !== fields.length ||
      !data.checks.every(validCheck) || new Set(data.checks.map(c=>c.key)).size !== fields.length ||
      !Array.isArray(data.missing) || data.missing.some(key=>!fields.includes(key)) ||
      new Set(data.missing).size !== data.missing.length) {
    throw connectionError('unavailable');
  }
  const required = data.checks.filter(c=>['missing','invalid'].includes(c.state)).map(c=>c.key);
  const hasCustomer = data.checks.find(c=>c.key==='MM_ADS_CUSTOMER_ID').state === 'configured';
  if (required.length !== data.missing.length || required.some(key=>!data.missing.includes(key)) ||
      (data.status === 'configured') !== (required.length === 0) ||
      (hasCustomer ? typeof data.customerId !== 'string' || !/^\d{10}$/.test(data.customerId) : data.customerId !== undefined)) {
    throw connectionError('unavailable');
  }
  // Return only the public contract; unexpected server fields never enter UI state.
  return {provider:'google_ads',status:data.status,accessVerified:false,
    ...(hasCustomer ? {customerId:data.customerId} : {}), missing:[...data.missing],
    checks:data.checks.map(({key,label,state})=>({key,label,state}))};
}

export function spendPreview(account, localId, report) {
  const campaign = account.records.find(r=>r.kind==='campaign' && r.id===localId);
  if (!campaign || campaign.channel !== 'Google Ads') throw Error('Choose a local Google Ads campaign.');
  const key = report?.customerId + '/' + report?.campaignId;
  if (!/^\d{10}\/[1-9]\d{0,18}$/.test(key)) throw Error('The report is missing its Google Ads identifiers.');
  if (!Array.isArray(report.rows) || report.rows.length > 7) throw Error('Google returned an unreadable spend report. Reopen the preview.');
  const days = new Set();
  for (const row of report.rows) {
    if (typeof row?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
        !Number.isFinite(Date.parse(row.date+'T00:00:00Z')) || new Date(row.date+'T00:00:00Z').toISOString().slice(0,10) !== row.date ||
        days.has(row.date) || typeof row.spend !== 'number' || !Number.isFinite(row.spend) || row.spend < 0 || row.spend > Number.MAX_SAFE_INTEGER / 1000000) {
      throw Error('Google returned an unreadable spend report. Reopen the preview.');
    }
    days.add(row.date);
  }
  if ((campaign.googleCampaign && campaign.googleCampaign !== key) ||
      account.records.some(r=>r.kind==='campaign' && r.googleCampaign===key && r.id!==localId)) {
    throw Error('This mapping conflicts with a previously linked campaign.');
  }
  return report.rows.map(({date,spend})=>{
    const saved = account.records.find(r=>r.kind==='result' && r.campaign===localId && r.date===date);
    const status = !saved || saved.spend===null ? 'new' : saved.spend===spend ? 'same' : 'changed';
    return {date,spend,before:saved?.spend ?? null,status};
  });
}

export function applySpend(account, localId, report, selectedDates) {
  const proposed = spendPreview(account,localId,report).filter(row=>selectedDates.has(row.date) && row.status!=='same');
  if (!proposed.length) throw Error('Select a new or changed spend amount.');
  const campaign = account.records.find(r=>r.kind==='campaign' && r.id===localId);
  const key = report.customerId + '/' + report.campaignId;
  editRecord(account,{...campaign,googleCampaign:key});
  for (const row of proposed) {
    const saved = account.records.find(r=>r.kind==='result' && r.campaign===localId && r.date===row.date);
    editRecord(account,{
      title:campaign.title+' · '+row.date, ...saved, kind:'result', date:row.date, campaign:localId,
      spend:row.spend, googleSpend:{source:key,amount:row.spend}
    });
  }
}
