import { blank, editRecord } from './account.mjs';
import { parseTaskSource } from './source-inputs.mjs';
import { normalizeGitHubIssue, readPublicIssue } from './github-issue.mjs';
import { loadHolidays } from './holidays.mjs';
import { readReport, reviewReport } from './report-import.mjs';

// Practice uses the real parsers and record validation in an isolated, in-memory
// account. It never calls the workspace store or a provider write endpoint.
const campaignChannels = {'google-ads':'Google Ads','meta-ads':'Meta Ads','linkedin-ads':'LinkedIn Ads','built-in':'Built-in'};
const taskProviders = {slack:'Slack',teams:'Microsoft Teams',clickup:'ClickUp',smartread:'SmartRead'};
export const publicIssueExample = 'https://github.com/jlord/sheetsee.js/issues/26';
const issueExample = {
  id:42, title:'Make the contact form easier to use on a phone',
  body:'The Send button is difficult to tap on a small screen. Increase its size and check the confirmation message.',
  state:'open', html_url:'https://github.com/example-client/website/issues/42'
};
export function practiceExample(provider) {
  const common = {scope:'Website launch',sourceUrl:'',referenceDate:'',text:'',url:'',title:'',country:'US',year:'2026'};
  if (provider === 'github') return {...common,url:issueExample.html_url,title:issueExample.title,text:issueExample.body};
  if (provider === 'slack') return {...common,text:'- [ ] Review the Crola-Coba launch brief by 2026-12-15\nSam: Could you confirm the launch date by 2026-12-16?\nThanks!'};
  if (provider === 'teams') return {...common,referenceDate:'2026-12-10',text:'Alex: I will send the revised proposal tomorrow.\nJordan: We are waiting for the client to approve the budget.'};
  if (provider === 'clickup' || provider === 'smartread') return {...common,text:'Task ID,Task Name,Status,Due Date\n101,Review the launch brief,Open,2026-12-15\n102,Approve the website copy,In progress,2026-12-16'};
  if (provider==='google-ads') return {...common,scope:'Winter launch',text:'Date,Spend\n2026-12-03,40.00\n2026-12-04,43.20\n2026-12-05,41.00\n2026-12-06,38.60\n2026-12-07,45.50\n2026-12-08,52.00\n2026-12-09,48.25'};
  if (campaignChannels[provider]) return {...common,scope:'Winter launch',text:'Date,Spend,Leads,Sales,Revenue\n2026-12-07,45.50,3,1,90\n2026-12-08,52.00,0,,\n2026-12-09,48.25,4,2,180'};
  if (provider === 'drive') return {...common,title:'Website launch brief',url:'https://docs.google.com/document/d/example-brief/edit',text:'The approved audience, key message and launch checklist.'};
  if (provider === 'holidays') return common;
  throw Error('Choose a source to try.');
}
export function createPracticeAccount() { return blank('Practice client'); }
export function practiceDestination(provider) {
  if (campaignChannels[provider]) return 'Campaign ledger';
  return provider === 'drive' ? 'Saved references' : provider === 'holidays' ? 'Calendar' : 'Project board';
}
function proposed(record, account, extra={}) {
  const duplicate = Boolean(record.importKey && account.records.some(r=>r.importKey === record.importKey)) ||
    Boolean(record.kind === 'source' && account.records.some(r=>r.kind === 'source' && r.url === record.url));
  return {record,selected:!duplicate,duplicate,reason:duplicate?'Already in this practice workspace':'',warnings:[],...extra};
}
export async function previewPractice(provider, input, {sample=true,account,request=fetch}={}) {
  if (!account || account.name !== 'Practice client') throw Error('Open a fresh practice workspace.');
  if (provider === 'github') {
    const record = sample ? normalizeGitHubIssue({...issueExample,title:input.title,body:input.text}) : await readPublicIssue(input.url,request);
    return {rows:[proposed(record,account)],warnings:[],read:sample?'sample':'public'};
  }
  if (Object.hasOwn(taskProviders,provider)) {
    const parsed = parseTaskSource({provider,scope:input.scope,text:input.text,sourceUrl:input.sourceUrl,referenceDate:input.referenceDate,
      existingKeys:account.records.filter(r=>r.kind === 'task').map(r=>r.importKey).filter(Boolean)});
    return {rows:parsed.candidates.map(r=>proposed({kind:'task',title:r.title,body:r.notes,date:r.due,status:r.status,
      url:r.url,provider:taskProviders[provider],importKey:r.importKey},account,{selected:Boolean(r.selected)&&!r.duplicate,duplicate:r.duplicate,
      reason:r.duplicate?'Already in this practice workspace':'',warnings:r.warnings||[],context:r.context||''})),warnings:parsed.warnings,read:'text'};
  }
  if (Object.hasOwn(campaignChannels,provider)) {
    const name=typeof input.scope==='string'?input.scope.trim():'';
    if(!name||name.length>150)throw Error('Give this campaign a recognizable name, up to 150 characters.');
    const table=readReport(input.text);
    const campaign=account.records.find(r=>r.kind==='campaign'&&r.channel===campaignChannels[provider]&&r.title===name)||
      {id:'practice-campaign-'+crypto.randomUUID(),kind:'campaign',title:name,channel:campaignChannels[provider]};
    const reviewed=reviewReport(account,campaign,table,table.mapping);
    const warnings=[];
    for (const metric of ['spend','leads','sales','revenue']) if(table.mapping[metric]<0) warnings.push(metric[0].toUpperCase()+metric.slice(1)+' has no matching column and will stay unknown. The workspace importer lets you choose columns.');
    return {rows:reviewed.map(r=>({record:r.result,campaignDraft:campaign,selected:!r.reason,duplicate:r.reason==='Already recorded',reason:r.reason,warnings:[],line:r.line})),warnings,read:'text'};
  }
  if (provider === 'holidays') {
    const events=sample ? [
      {kind:'event',title:"New Year's Day",date:'2026-01-01',body:'Example national holiday in the United States.',importKey:'practice:holiday:US:2026-01-01'},
      {kind:'event',title:'Christmas Day',date:'2026-12-25',body:'Example national holiday in the United States.',importKey:'practice:holiday:US:2026-12-25'}
    ] : await loadHolidays(input.country,input.year,request);
    return {rows:events.map(r=>proposed(r,account,{selected:false})),warnings:[],read:sample?'sample':'public'};
  }
  if (provider === 'drive') {
    let url;try{url=new URL(input.url);}catch{}
    if (!url || url.protocol!=='https:' || url.username || url.password) throw Error('Paste the full https:// document address from your browser.');
    const record={kind:'source',provider:'Google Drive',title:input.title?.trim(),url:url.href,body:input.text||''};
    if(!record.title)throw Error('Give the reference a name, such as Website launch brief.');
    return {rows:[proposed(record,account)],warnings:[],read:'reference'};
  }
  throw Error('Choose a source to try.');
}
export function applyPractice(account, rows, selected) {
  const choices=[...new Set(selected)].map(i=>rows[i]).filter(r=>r?.record&&!r.reason&&!r.duplicate);
  if(!choices.length)throw Error('Select at least one new item to add to the practice workspace.');
  const next=structuredClone(account);
  const records=choices.map(({record,campaignDraft})=>{
    if(record.kind==='result'&&campaignDraft&&!next.records.some(r=>r.id===campaignDraft.id))editRecord(next,campaignDraft);
    if(record.importKey && next.records.some(r=>r.importKey===record.importKey))throw Error('This item is already in the practice workspace. Preview again.');
    if(record.kind==='source'&&next.records.some(r=>r.kind==='source'&&r.url===record.url))throw Error('This reference is already in the practice workspace.');
    return editRecord(next,record);
  });
  account.records=next.records;
  return records;
}
