import { esc, icon } from './ui.mjs';

// This registry describes shipped workflows. A provider having an API does not
// make it an installed connection, and a saved link is never connection health.
export const connectorCatalog = Object.freeze([
  {
    id: 'holidays', name: 'Public holidays', provider: 'Nager Holidays', icon: 'calendar', kind: 'public',
    summary: 'Choose a market and preview public holidays for your calendar.',
    destination: 'Calendar', method: 'Public API lookup', action: 'Find dates',
    access: 'No provider account required. Choose one of the six supported markets and a year.',
    scope: 'Selected holidays become calendar events. Existing imports are recognized when you look them up again.',
    limit: 'Runs when you request it. Saved events do not update automatically.',
    docs: 'https://nagerholidays.com/api'
  },
  {
    id: 'github', name: 'GitHub', provider: 'GitHub', icon: 'board', kind: 'public',
    summary: 'Preview one public issue and bring it into the project board.',
    destination: 'Project board', method: 'Public API lookup', action: 'Preview an issue',
    access: 'Paste a public github.com issue URL. No GitHub sign-in is required.',
    scope: 'Review the title, issue text and open or closed status before saving a task. Repeat imports open the existing task.',
    limit: 'Public issues only. Private repositories, bulk imports and ongoing synchronization are not available yet.',
    docs: 'https://docs.github.com/en/rest/issues/issues#get-an-issue'
  },
  {
    id: 'google-ads', name: 'Google Ads', provider: 'Google Ads', icon: 'chart', kind: 'pilot',
    summary: 'Preview seven completed days of spend before updating a campaign.',
    destination: 'Campaign ledger', method: 'Private reporting pilot', action: 'Check setup',
    access: 'Sign in to the configured operator workspace. The operator sets up a Google service account with read-only access to one Ads customer.',
    scope: 'Choose a local Google Ads campaign and its external campaign ID. Review each day and explicitly select changed spend amounts.',
    limit: 'USD spend only, one configured operator and customer, on demand. Self-service Google sign-in, conversions and scheduled sync are not built yet.',
    docs: 'https://developers.google.com/google-ads/api/docs/oauth/service-accounts'
  },
  {
    id: 'meta-ads', name: 'Meta Ads', provider: 'Meta Ads', icon: 'megaphone', kind: 'import',
    summary: 'Import daily results from a campaign export.',
    destination: 'Campaign ledger', method: 'CSV import', action: 'Import results',
    access: 'Create a Meta Ads campaign in this workspace, then select its CSV export.',
    scope: 'Map the export columns, preview daily amounts and choose the rows to save.',
    limit: 'One campaign per report. New imports do not silently overwrite an existing result for the same campaign and day.',
    api: 'Meta offers an Insights API. Its live adapter and account authorization are not built here yet.',
    docs: 'https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights'
  },
  {
    id: 'linkedin-ads', name: 'LinkedIn Ads', provider: 'LinkedIn Ads', icon: 'megaphone', kind: 'import',
    summary: 'Import daily results from a campaign export.',
    destination: 'Campaign ledger', method: 'CSV import', action: 'Import results',
    access: 'Create a LinkedIn Ads campaign in this workspace, then select its CSV export.',
    scope: 'Map the export columns, preview daily amounts and choose the rows to save.',
    limit: 'One campaign per report. New imports do not silently overwrite an existing result for the same campaign and day.',
    api: 'LinkedIn offers advertising reporting APIs. Its live adapter and approved advertising access are not set up here yet.',
    docs: 'https://learn.microsoft.com/en-us/linkedin/marketing/integrations/ads-reporting/getting-started'
  },
  {
    id: 'clickup', name: 'ClickUp', provider: 'ClickUp', icon: 'board', kind: 'import',
    summary: 'Preview a task export or keep a link to the original work.',
    destination: 'Project board', method: 'CSV import · saved links', action: 'Import tasks',
    access: 'Upload or paste a ClickUp task CSV. No ClickUp credentials are stored.',
    scope: 'Choose which suggested tasks to add and assign a persona. Keep the source task ID or link when supplied.',
    limit: 'Changes in ClickUp do not automatically update the imported tasks.',
    api: 'ClickUp offers a task API and OAuth. Choosing and synchronizing a live list is a future adapter.',
    docs: 'https://developer.clickup.com/docs/authentication'
  },
  {
    id: 'slack', name: 'Slack', provider: 'Slack', icon: 'note', kind: 'import',
    summary: 'Turn selected messages into proposed tasks or save a thread link.',
    destination: 'Project board / references', method: 'Pasted messages · saved links', action: 'Preview messages',
    access: 'Paste the messages you choose to share. No Slack workspace connection is made.',
    scope: 'Review the suggested actions and select the tasks you want to keep.',
    limit: 'No channel monitoring or background message history import.',
    api: 'Slack offers message shortcuts and APIs. A selected-message integration is a future adapter.',
    docs: 'https://docs.slack.dev/interactivity/implementing-shortcuts/'
  },
  {
    id: 'teams', name: 'Microsoft Teams', provider: 'Microsoft Teams', icon: 'note', kind: 'import',
    summary: 'Turn selected messages into proposed tasks or keep a source link.',
    destination: 'Project board / references', method: 'Pasted messages · saved links', action: 'Preview messages',
    access: 'Paste the messages you choose to share. No Microsoft tenant connection is made.',
    scope: 'Review the suggested actions and select the tasks you want to keep.',
    limit: 'No chat or channel monitoring. Tenant consent and message permissions need a separate integration.',
    api: 'Microsoft Graph provides Teams message APIs. Its live adapter and consent flow are not built here yet.',
    docs: 'https://learn.microsoft.com/en-us/graph/api/channel-list-messages'
  },
  {
    id: 'drive', name: 'Google Drive', provider: 'Google Drive', icon: 'source', kind: 'reference',
    summary: 'Keep a brief or document link beside the work it supports.',
    destination: 'Saved references', method: 'Saved links', action: 'Add a reference',
    access: 'Paste a document URL and the context you want to keep.',
    scope: 'Save the original link and attach it to a persona or the whole account.',
    limit: 'Mayhem Managed does not read or synchronize the document contents.',
    api: 'Google provides Drive APIs and a file picker. A file-selection and authorization flow is a future adapter.',
    docs: 'https://developers.google.com/workspace/drive/api/guides/api-specific-auth'
  },
  {
    id: 'smartread', name: 'SmartRead', provider: 'SmartRead', icon: 'source', kind: 'import',
    summary: 'Keep project links or preview an available task CSV.',
    destination: 'References / project board', method: 'Saved links · task CSV', action: 'Import a task CSV',
    access: 'Use a project link or a CSV with task titles. The exact SmartRead product and API access still need confirmation.',
    scope: 'Review and select imported tasks before saving, or retain the original project as a reference.',
    limit: 'A SmartRead live connection cannot be promised until the vendor, product edition and access are confirmed.',
    api: 'API availability is unconfirmed for the SmartRead product in use.'
  },
  {
    id: 'built-in', name: 'Built-in campaigns', provider: 'Built-in', icon: 'edit', kind: 'native',
    summary: 'Record owned-channel results directly or import a daily report.',
    destination: 'Campaign ledger', method: 'Manual entry · CSV', action: 'Import results',
    access: 'Create a Built-in campaign for an owned channel, such as a newsletter or an event.',
    scope: 'Log spend, leads, sales and revenue by reporting date. Unknown metrics can remain blank.',
    limit: 'These records are entered or imported by an operator. No external account is connected.'
  }
].map(item => Object.freeze(item)));

const lookup = id => connectorCatalog.find(item => item.id === id);
const isApi = item => item.kind === 'public' || item.kind === 'pilot';
const button = (action, id, label, primary = false, disabled = false) =>
  `<button type="button" class="btn${primary ? ' primary' : ''}" data-action="${action}" data-provider="${esc(id)}"${disabled ? ' disabled' : ''}>${esc(label)}</button>`;

export function connectorState(id, {mode = 'example', googleStatus, activity = {}} = {}) {
  const item = lookup(id);
  if (!item) return null;
  const latest = activity[id];
  // A successful CSV import or local save proves nothing about API access.
  const recent = latest?.lastRead || (!latest?.kind || latest.kind === 'api' ? latest : undefined);
  if (item.kind === 'pilot') {
    if (mode !== 'cloud') return {key:'signin', label:'Sign in required', tone:'muted', actionLabel:'View setup', description:'Private reporting needs the configured operator account.'};
    if (googleStatus?.status === 'checking') return {key:'checking', label:'Checking setup…', tone:'info', actionLabel:'Checking…', disabled:true, description:'Checking the workspace configuration.'};
    if (googleStatus?.status === 'not_authorized') return {key:'not_authorized', label:'Operator access required', tone:'warn', actionLabel:'View setup', description:'The pilot is assigned to a different operator account.'};
    if (googleStatus?.status === 'setup_required') return {key:'setup_required', label:'Setup required', tone:'warn', actionLabel:'Review setup', description:'The operator still needs to finish the account configuration.'};
    if (googleStatus?.status === 'error') return {key:'error', label:'Setup check failed', tone:'warn', actionLabel:'Retry setup check', description:'Configuration could not be checked. Existing ledger results are unchanged.'};
    if (recent?.status === 'loading') return {key:'loading', label:'Reading spend…', tone:'info', actionLabel:'View setup', description:'A requested report is being read.'};
    if (recent?.status === 'error') return {key:'read_error', label:'Last read failed', tone:'warn', actionLabel:'Review connection', description:'The last request failed. Existing ledger results are unchanged.'};
    if (recent?.status === 'success') return {key:'read_success', label:'Last read succeeded', tone:'ready', actionLabel:'Preview spend', description:'A report was read during this visit. Previewing does not save it.'};
    if (googleStatus?.status === 'configured') return {key:'configured', label:'Configured · access unverified', tone:'info', actionLabel:'Preview spend', description:'Setup values are present. A report read still needs to verify Google access.'};
    return {key:'unchecked', label:'Setup not checked', tone:'muted', actionLabel:'Check setup', description:'Check the signed-in operator’s setup before reading spend.'};
  }
  if (item.kind === 'public') {
    if (recent?.status === 'loading') return {key:'loading', label:'Reading…', tone:'info', actionLabel:item.action, disabled:true, description:'A public lookup is in progress.'};
    if (recent?.status === 'error') return {key:'read_error', label:'Last lookup failed', tone:'warn', actionLabel:'Try lookup again', description:'You can retry. Saved records are unchanged.'};
    if (recent?.status === 'success') return {key:'read_success', label:'Last lookup succeeded', tone:'ready', actionLabel:item.action, description:'Read on demand. Saved records do not refresh automatically.'};
    return {key:'available', label:'Available on demand', tone:'ready', actionLabel:item.action, description:'No account authorization required. Choose what to save after previewing.'};
  }
  if (id === 'smartread') return {key:'unconfirmed', label:'API unconfirmed', tone:'muted', actionLabel:item.action, description:'Links and task CSVs work today; the exact provider API needs confirmation.'};
  if (item.kind === 'native') return {key:'native', label:'Built in', tone:'muted', actionLabel:item.action, description:'Operator-entered or imported records.'};
  return {key:'manual', label:item.kind === 'reference' ? 'Links only' : 'Import / link only', tone:'muted', actionLabel:item.action, description:'No live provider connection has been implemented for this source.'};
}

function statusBadge(state) {
  return `<span class="connection-status connection-status--${state.tone}">${esc(state.label)}</span>`;
}

function requestNote(id, activity) {
  const recent = activity?.[id];
  if (!recent) return '';
  const date = recent.at && new Date(recent.at);
  const time = date && Number.isFinite(date.getTime())
    ? `<time datetime="${esc(date.toISOString())}">${esc(new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}).format(date))}</time>`
    : '';
  const label = ['file','save'].includes(recent.kind) ? 'Last activity this visit' : 'Last request this visit';
  return `<p class="connection-request" role="status"><span>${label}${time ? ' · '+time : ''}</span>${recent.message ? `<span>${esc(String(recent.message).slice(0,300))}</span>` : ''}</p>`;
}

function sourceCard(item, options) {
  const state = connectorState(item.id, options);
  return `<article class="connection-card" aria-labelledby="source-${item.id}">
    <div class="connection-card-top"><span class="connection-mark">${icon(item.icon,21)}</span><div><h3 id="source-${item.id}">${esc(item.name)}</h3><p>${esc(item.method)}</p></div></div>
    ${statusBadge(state)}<p class="connection-summary">${esc(item.summary)}</p>
    <div class="connection-destination">${icon('arrow',14)} ${esc(item.destination)}</div>
    <p class="connection-state-note">${esc(state.description)}</p>${requestNote(item.id, options.activity)}
    <div class="connection-actions">${button('source-connect',item.id,state.actionLabel,true,state.disabled)}${button('source-example',item.id,'Try an example')}${button('source-details',item.id,'How to use')}</div>
  </article>`;
}

function sourceRow(item, options) {
  const state = connectorState(item.id, options);
  return `<article class="connection-row" aria-labelledby="source-${item.id}"><span class="connection-mark">${icon(item.icon,20)}</span><div class="connection-row-body"><div class="connection-row-title"><h3 id="source-${item.id}">${esc(item.name)}</h3>${statusBadge(state)}</div><p>${esc(item.summary)}</p><small>${esc(item.method)} <span aria-hidden="true">·</span> ${esc(item.destination)}</small><div class="connection-actions">${button('source-connect',item.id,state.actionLabel)}${button('source-example',item.id,'Try an example')}${button('source-details',item.id,'How to use')}</div></div></article>`;
}

export function renderConnections({account, mode = 'example', googleStatus, activity = {}, filter = 'all'} = {}) {
  const options = {mode,googleStatus,activity};
  const selection = ['all','api','imports'].includes(filter) ? filter : 'all';
  const publicCount = connectorCatalog.filter(item => item.kind === 'public').length;
  const pilotCount = connectorCatalog.filter(item => item.kind === 'pilot').length;
  const importsCount = connectorCatalog.filter(item => !isApi(item)).length;
  return `<section class="connections-hub" aria-label="Source connections">
    <details class="connection-capabilities"><summary>What can read directly, and what uses an import?</summary><div class="connection-overview"><div><strong>${publicCount}</strong><span>Public API lookups<small>Use without provider sign-in</small></span></div><div><strong>${pilotCount}</strong><span>Private reporting pilot<small>Google Ads · operator setup</small></span></div><div><strong>${importsCount}</strong><span>Import & reference options<small>CSV, selected messages and links</small></span></div></div></details>
    <div class="connection-toolbar"><p>Choose a source, preview the data, then save what belongs here.</p><label class="filter" for="sourceFilter">Show <select id="sourceFilter">${[['all','All sources'],['api','API reads'],['imports','Imports & links']].map(([value,label])=>`<option value="${value}"${selection === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label></div>
    ${selection !== 'imports' ? `<section aria-labelledby="api-sources-heading"><div class="connection-section-heading"><h2 id="api-sources-heading">Read from an API</h2><p>Requests run on demand. Each result is reviewed before it is saved.</p></div><div class="connection-live-grid">${connectorCatalog.filter(isApi).map(item=>sourceCard(item,options)).join('')}</div></section>` : ''}
    ${selection !== 'api' ? `<section class="panel connection-import-panel" aria-labelledby="import-sources-heading"><div class="panelhead"><div><h2 id="import-sources-heading">Imports and references</h2><p>These paths work today. A saved reference does not connect the provider account.</p></div></div><div class="connection-import-grid">${connectorCatalog.filter(item=>!isApi(item)).map(item=>sourceRow(item,options)).join('')}</div></section>` : ''}
  </section>`;
}

export function connectorDetails(id, {mode = 'example', googleStatus, activity = {}} = {}) {
  const item = lookup(id);
  if (!item) return '<p class="hint">This source is not in the catalog.</p>';
  const state = connectorState(id, {mode,googleStatus,activity});
  return `<div class="connection-detail">${statusBadge(state)}<p class="connection-detail-intro">${esc(item.summary)}</p><dl><dt>Available now</dt><dd>${esc(item.method)}</dd><dt>Destination</dt><dd>${esc(item.destination)}</dd><dt>Setup</dt><dd>${esc(item.access)}</dd><dt>What happens</dt><dd>${esc(item.scope)}</dd><dt>Current limits</dt><dd>${esc(item.limit)}</dd>${item.api ? `<dt>Provider API</dt><dd>${esc(item.api)}</dd>` : ''}</dl>${requestNote(id,activity)}${item.docs ? `<a class="textbtn connection-docs" href="${esc(item.docs)}" target="_blank" rel="noopener noreferrer">Provider documentation ${icon('external',14)}</a>` : ''}<div class="connection-detail-actions">${button('source-connect',id,state.actionLabel,true,state.disabled)}</div></div>`;
}
