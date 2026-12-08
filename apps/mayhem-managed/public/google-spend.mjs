import { editRecord } from './account.mjs';

const providerMessages = {
  setup: 'Google Ads needs operator setup for this workspace. The operator must link a read-only Google Ads account in Supabase.',
  signin: 'Sign in again to read your Google Ads account.',
  campaign: 'Enter the numeric ID from Google Ads.',
  missing: 'Google Ads could not find that campaign in the linked customer account.',
  currency: 'This campaign is billed in another currency. The ledger currently accepts USD.',
  quota: 'Google Ads reached its request limit. Try again later.',
  provider_access: 'Google declined the reporting credentials. Check the developer token and the service account’s access.',
  unavailable: 'The reporting service could not complete this request. Try again.'
};

export async function readGoogleSpend(client, campaignId) {
  const {data, error} = await client.functions.invoke('mm-google-ads', {body:{campaignId}});
  if (error) {
    let code;
    try { code = (await error.context.json()).code; } catch {}
    throw Error(providerMessages[code] || (error.context?.status === 401 ? providerMessages.signin : providerMessages.unavailable));
  }
  return data;
}

export function spendPreview(account, localId, report) {
  const campaign = account.records.find(r=>r.kind==='campaign' && r.id===localId);
  if (!campaign || campaign.channel !== 'Google Ads') throw Error('Choose a local Google Ads campaign.');
  const key = report.customerId + '/' + report.campaignId;
  if (!/^\d{10}\/[1-9]\d{0,18}$/.test(key)) throw Error('The report is missing its Google Ads identifiers.');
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
