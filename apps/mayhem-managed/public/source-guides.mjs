import { esc, icon } from './ui.mjs';

const sourceName = (placeholder) => ({
  label: 'Source name', placeholder,
  help: 'You choose this label so you can recognize the project or conversation later. Use the same name when importing that project again.'
});

const guides = [
  {
    id:'github', name:'GitHub', destination:'Project board',
    what:'GitHub is a home for software projects. An issue is one work item inside a project, such as a bug report or a requested improvement.',
    visible:'A task with the issue title, description and original link. Open issues go to Inbox; closed issues go to Done.',
    provide:['The link to one public issue. Its address contains /issues/ followed by a number.'],
    input:{label:'Public issue link',placeholder:'https://github.com/owner/repository/issues/123',help:'Open the individual issue and copy its full browser address.'},
    sourceName:sourceName('Website launch · GitHub'),
    steps:[
      'Open the project’s repository on github.com. A repository is the project’s home page.',
      'Open its Issues tab, then select one issue to see its full title and description.',
      'Copy the browser address. Check that it ends with an issue path such as /issues/123.',
      'Paste that link here, preview the task and choose whether to add it to your project board.'
    ],
    terms:[
      ['Repository','The project that contains code, files and issues. A repository home page is broader than the single issue needed here.'],
      ['Issue','One work item, bug report or discussion. The current import reads a public issue.'],
      ['Pull request (PR)','Proposed code changes for review. Its address contains /pull/; that is a different item from an issue.']
    ],
    note:'The current lookup reads one public issue. A repository home page, an issue-list page or a pull request will not supply the required issue link. Private issues need a future authorized connection.',
    docs:'https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/about-issues'
  },
  {
    id:'slack', name:'Slack', destination:'Project board',
    what:'Slack is a messaging app for teams. You can bring selected messages into Mayhem as proposed tasks.',
    visible:'A preview of suggested tasks from the text you paste. You choose which tasks to add; the original message link can stay with the task.',
    provide:['The text of the messages you want to use.','Optional: the original message link and date. The date helps interpret words such as “tomorrow.”'],
    input:{label:'Selected Slack messages',placeholder:'Avery: Please send the revised brief tomorrow.\nMorgan: I will review the landing page on Friday.',help:'Copy the message text and paste it here. Review any suggested task titles and dates before saving.'},
    sourceName:sourceName('Website launch · Slack'),
    steps:[
      'Open the Slack channel or conversation containing the work you want to capture.',
      'Select and copy the message text, then paste it here. You can start with one message.',
      'To include a link, hover over the original message, open the three-dot menu and choose Copy link. On mobile, touch and hold the message and use Copy Link to Message.',
      'Give the source a recognizable name. Add the original message date if useful, then preview and select the tasks to save.'
    ],
    note:'Pasted text is the input for this flow. A Slack link alone does not fetch the message, and this does not connect or monitor your Slack workspace.',
    docs:'https://slack.com/help/articles/203274767-Forward-messages-in-Slack'
  },
  {
    id:'teams', name:'Microsoft Teams', destination:'Project board',
    what:'Teams is a messaging and meeting app. You can use messages you can already read, including your own conversations.',
    visible:'A preview of suggested tasks from the text you paste. Selected tasks appear on the project board with their context and any supplied message link.',
    provide:['The text of the messages you want to use.','Optional: a link to the original message and its date. A date helps with relative phrases such as “tomorrow.”'],
    input:{label:'Selected Teams messages',placeholder:'Jordan: Please review the client proposal tomorrow.\nCasey: Send the approved version after the review.',help:'Select the text in Teams and copy it with Ctrl+C or Cmd+C, then paste it here.'},
    sourceName:sourceName('Client review · Teams'),
    steps:[
      'Open the Teams chat or channel with the message you want to capture.',
      'Select and copy the message text with Ctrl+C on Windows or Cmd+C on Mac, then paste it here.',
      'If available, hover over the original message, open More options and choose Copy link. You can leave the link blank when that option is unavailable.',
      'Choose a source name you will recognize, add the message date if useful, and review the proposed tasks before saving.'
    ],
    note:'This paste flow needs no Microsoft tenant setup. Mayhem uses the supplied text; a message link does not fetch the conversation or grant access to Teams.',
    docs:'https://support.microsoft.com/en-us/teams/chat/share-a-link-to-a-specific-message'
  },
  {
    id:'holidays', name:'Public holidays', destination:'Calendar',
    what:'A public holiday calendar helps you plan launches, deadlines and client activity around dates in a chosen market.',
    visible:'The holidays you select become dated events in Mayhem’s calendar.',
    provide:['A supported market and a year. No holiday-service account is needed.'],
    input:{label:'Market and year',placeholder:'United States · 2027',help:'Choose the market where the work or audience is based.'},
    sourceName:sourceName('United States holiday planning'),
    steps:[
      'Choose a market: United States, Canada, United Kingdom, Ireland, Brazil or Poland.',
      'Choose the year you want to plan for and select Find dates.',
      'Check the dates and any regional coverage, select the holidays you want, then add them to the calendar.'
    ],
    note:'Holiday dates are read from Nager Holidays when you request them. Existing saved events are recognized during repeat imports; they do not update in the background.',
    docs:'https://nagerholidays.com/api'
  },
  {
    id:'google-ads', name:'Google Ads', destination:'Campaign ledger',
    what:'Google Ads is Google’s paid advertising platform. This pilot reads campaign spend from a configured advertising account.',
    visible:'A seven-day preview of daily spend. Amounts you accept update the chosen campaign in Mayhem and its reporting charts.',
    provide:['For real data: an operator-configured Google Ads account and the numeric ID of one campaign.','A destination Google Ads campaign in Mayhem. You can try an example without an advertising account.'],
    input:{label:'Google Ads campaign ID',placeholder:'123456789',help:'The numeric identifier of the advertising campaign you want to report on. The account operator can provide it.'},
    sourceName:sourceName('Search campaign · December'),
    steps:[
      'For a demonstration, choose Try an example. A real advertising account is unnecessary for sample data.',
      'For a real report, ask the workspace operator to finish the Google Ads reporting setup for the intended customer.',
      'Ask the account operator for the numeric Google Ads campaign ID you want to report on.',
      'Choose the matching campaign in Mayhem, enter the ID and review the daily spend before saving selected amounts.'
    ],
    note:'The live pilot supports one configured operator and customer, seven completed days, spend only and USD. It currently has no client self-service Google authorization.',
    docs:'https://developers.google.com/google-ads/api/docs/oauth/service-accounts'
  },
  {
    id:'meta-ads', name:'Meta Ads', destination:'Campaign ledger',
    what:'Meta Ads covers paid advertising on services such as Facebook and Instagram. The current Mayhem workflow reads an exported report.',
    visible:'Daily spend and any lead, sale or revenue columns you map appear as campaign results and feed the reporting charts.',
    provide:['A CSV export for one campaign, with one row per reporting date.','The matching Meta Ads campaign in Mayhem. Examples work without a Meta advertising account.'],
    input:{label:'Daily campaign report',placeholder:'Date,Spend,Leads,Sales,Revenue',help:'Use a CSV file or paste its table. Include dates and the metrics you know; leave unavailable metrics unmapped.'},
    sourceName:sourceName('Spring campaign · Meta Ads'),
    steps:[
      'Choose Try an example to inspect the reporting flow with sample data.',
      'For real results, get a daily campaign report from Meta Ads Manager or ask the account owner for a CSV export.',
      'Use one campaign per file, with dates and the metrics you want to keep. Monetary amounts currently need to be in USD.',
      'Choose the destination campaign in Mayhem, upload or paste the report, map its columns and review the rows before importing.'
    ],
    note:'This workflow imports the report you provide. The Meta API adapter and account authorization are not implemented yet.',
    docs:'https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights'
  },
  {
    id:'linkedin-ads', name:'LinkedIn Ads', destination:'Campaign ledger',
    what:'LinkedIn Ads is LinkedIn’s paid advertising platform. The current workflow brings an exported campaign report into Mayhem.',
    visible:'Accepted daily results appear in the campaign ledger and its reporting charts.',
    provide:['A CSV export for one campaign, broken out by date.','The matching LinkedIn Ads campaign in Mayhem. An example needs no advertising account.'],
    input:{label:'Daily campaign report',placeholder:'Date,Spend,Leads,Sales,Revenue',help:'Upload a CSV or paste its table, then choose which columns mean spend, leads, sales and revenue.'},
    sourceName:sourceName('Hiring campaign · LinkedIn Ads'),
    steps:[
      'Start with Try an example when you want to see the flow without an advertising account.',
      'For real results, obtain a daily campaign report from LinkedIn Campaign Manager or ask its account owner for a CSV export.',
      'Keep the export to one campaign and use reporting dates and known metrics. The current ledger uses USD.',
      'Choose the destination campaign, upload or paste the report and review the column mapping and rows before saving.'
    ],
    note:'A file import does not authorize LinkedIn access. Live advertising reporting still needs a separate adapter and approved account access.',
    docs:'https://learn.microsoft.com/en-us/linkedin/marketing/integrations/ads-reporting/getting-started'
  },
  {
    id:'clickup', name:'ClickUp', destination:'Project board',
    what:'ClickUp organizes project tasks in lists. Mayhem can read a task list exported as a CSV table.',
    visible:'Selected rows become tasks on the project board. Supplied dates, statuses and source links can stay with the tasks.',
    provide:['A task CSV with a title column such as Task Name or Title.','A recognizable name for the project or list you are importing.'],
    input:{label:'Task CSV or pasted table',placeholder:'Task Name,Status,Due Date,Task ID',help:'Upload an exported task file or paste the table, including its column headings.'},
    sourceName:sourceName('Website launch · ClickUp list'),
    steps:[
      'Open the ClickUp list containing the tasks you want, and use its export option to obtain a CSV. The list owner can provide one if you cannot export it.',
      'Give the import the project or list name you will recognize later.',
      'Upload the file or paste its table with the header row.',
      'Review the proposed tasks, statuses and due dates, then select the rows to add to Mayhem.'
    ],
    note:'This imports a snapshot of the supplied tasks. It does not connect your ClickUp account or synchronize later edits.',
    docs:'https://developer.clickup.com/docs/authentication'
  },
  {
    id:'drive', name:'Google Drive', destination:'Saved references',
    what:'Google Drive holds files such as briefs, spreadsheets and shared documents. A source reference keeps one of those files close to the related work.',
    visible:'A named reference with the document link, your context and an optional persona association.',
    provide:['The document’s URL, a recognizable title and any context you want to retain.'],
    input:{label:'Document link',placeholder:'https://docs.google.com/document/d/…',help:'Open the document and copy its browser address or use its sharing dialog to copy the link.'},
    sourceName:sourceName('Website launch · Creative brief'),
    steps:[
      'Open the file in Google Drive or the relevant Google editor.',
      'Copy its browser address, or use the file’s sharing dialog to copy its link.',
      'Add that link in Mayhem with a title you recognize and a short note about why the document matters.',
      'Save the reference. Opening it follows Google’s existing access permissions.'
    ],
    note:'Saving the reference preserves its link. Mayhem does not read the document contents or change who can access it.',
    docs:'https://developers.google.com/workspace/drive/api/guides/api-specific-auth'
  },
  {
    id:'smartread', name:'SmartRead', destination:'Project board / saved references',
    what:'SmartRead is a source name already used in this workspace. Its exact product and available API still need confirmation.',
    visible:'A saved project reference, or selected tasks from a compatible CSV export.',
    provide:['A project link, or a CSV containing task titles.','The source or project name you want to recognize later.'],
    input:{label:'Task CSV or project link',placeholder:'Title,Status,Due Date',help:'Use the supplied task CSV for an import. To keep a project URL instead, add a saved reference.'},
    sourceName:sourceName('Client onboarding · SmartRead'),
    steps:[
      'Open the SmartRead product you use and identify the project or document you want to reference.',
      'Copy its URL for a saved reference, or obtain an available task export as CSV.',
      'For a CSV import, include a title column, choose a source name and preview the proposed tasks.',
      'Select the tasks to save, or save the original project link and its context as a reference.'
    ],
    note:'An exact vendor URL and product edition are needed before a live SmartRead API connection can be assessed. Links and compatible task CSVs remain usable now.'
  },
  {
    id:'built-in', name:'Built-in campaigns', destination:'Campaign ledger',
    what:'Built-in campaigns track work you manage yourself, such as an event, a newsletter or another owned channel.',
    visible:'Campaign results by date, plus totals and charts based on the figures you record.',
    provide:['A campaign name, reporting dates and the spend, lead, sale or revenue figures you know.','Enter a result directly, or use a daily CSV table.'],
    input:{label:'Daily results',placeholder:'Date,Spend,Leads,Sales,Revenue',help:'Use actual results for each reporting day. Unknown figures can stay blank.'},
    sourceName:sourceName('December newsletter'),
    steps:[
      'Create a campaign in Mayhem and choose Built-in as its channel.',
      'Use Log result to enter figures directly, or open Import results for a CSV or pasted table.',
      'Choose the campaign and reporting date, or map the columns from the report.',
      'Review and save the results. The ledger and charts update from those accepted records.'
    ],
    note:'This uses information you enter or import. No external service account is required.'
  }
];

const guideMap = new Map(guides.map(guide => [guide.id,Object.freeze({
  ...guide,
  provide:Object.freeze(guide.provide),
  steps:Object.freeze(guide.steps),
  input:Object.freeze(guide.input),
  sourceName:Object.freeze(guide.sourceName),
  terms:guide.terms ? Object.freeze(guide.terms.map(term=>Object.freeze(term))) : undefined
})]));

export function getSourceGuide(id) {
  return guideMap.get(id) || null;
}

const sourceButton = (action,id,label,primary=false) =>
  `<button type="button" class="btn${primary?' primary':''}" data-action="${action}" data-provider="${esc(id)}">${esc(label)}</button>`;

export function renderSourceGuide(id,{compact=false,showExample=true}={}) {
  const guide = getSourceGuide(id);
  if (!guide) return '<p class="hint">Choose a listed source to see its setup guide.</p>';
  const terms = guide.terms ? `<dl class="source-guide-terms">${guide.terms.map(([term,definition])=>`<dt>${esc(term)}</dt><dd>${esc(definition)}</dd>`).join('')}</dl>` : '';
  return `<section class="source-guide${compact?' source-guide--compact':''}" aria-label="${esc(guide.name)} guide">
    ${compact?'':`<h3>Using ${esc(guide.name)}</h3>`}
    <p class="source-guide-what">${esc(guide.what)}</p>
    <dl class="source-guide-essentials"><dt>What you will see</dt><dd>${esc(guide.visible)}<span class="source-guide-destination">${icon('arrow',14)} ${esc(guide.destination)}</span></dd><dt>What to provide</dt><dd><ul>${guide.provide.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></dd></dl>
    <details class="source-guide-more"><summary>Where do I find this?</summary><ol class="source-guide-steps">${guide.steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol><div class="source-guide-input"><strong>${esc(guide.input.label)}</strong><code>${esc(guide.input.placeholder)}</code><p>${esc(guide.input.help)}</p></div>${terms}<p class="source-guide-note">${esc(guide.note)}</p>${guide.docs?`<a href="${esc(guide.docs)}" class="textbtn source-guide-docs" target="_blank" rel="noopener noreferrer">${esc(guide.name)} help ${icon('external',14)}</a>`:''}</details>
    ${showExample?`<div class="source-guide-sample"><p>Examples use sample data. No provider account is needed.</p>${sourceButton('source-example',guide.id,'Try an example')}</div>`:''}
  </section>`;
}

export function renderSourceStart({accountName=''}={}) {
  const options = [
    {id:'github',name:'GitHub',icon:'board',input:'One public issue link',output:'A project task',own:'Use my own issue'},
    {id:'slack',name:'Slack',icon:'note',input:'Selected message text',output:'Tasks to review',own:'Use my own messages'},
    {id:'teams',name:'Microsoft Teams',icon:'note',input:'Selected message text',output:'Tasks to review',own:'Use my own messages'}
  ];
  return `<section class="source-start" aria-labelledby="source-start-heading"><div class="source-start-heading"><h2 id="source-start-heading">Start with something you know</h2><p>Try one example, or bring in a small piece of your own work${accountName?` for <strong>${esc(accountName)}</strong>`:''}. No advertising account is needed.</p></div><div class="source-start-options">${options.map(item=>`<article class="source-start-option" aria-label="Start with ${esc(item.name)}"><h3>${icon(item.icon,18)} ${esc(item.name)}</h3><p>${esc(item.input)} <span aria-hidden="true">→</span> <strong>${esc(item.output)}</strong></p><div class="source-start-actions">${sourceButton('source-example',item.id,'Try an example',true)}${sourceButton('source-connect',item.id,item.own)}</div></article>`).join('')}</div><p class="source-start-note">Examples use sample data and do not connect an external account. Preview the results before saving anything.</p><details class="source-start-glossary"><summary>A few terms, in plain language</summary><dl><dt>Source</dt><dd>Where information comes from: a message, issue, document or report.</dd><dt>API</dt><dd>A way for Mayhem to request information directly from another service. Each service has its own access requirements.</dd><dt>Import</dt><dd>Bring selected information into Mayhem from a file, pasted text or an API response.</dd><dt>Source name</dt><dd>A label you choose, such as “Website launch · Slack.” Keep the same label when importing the same project again.</dd><dt>Destination</dt><dd>Where accepted records appear, such as the project board, calendar or campaign ledger.</dd><dt>GitHub repository / issue / PR</dt><dd>A repository is a project’s home. An issue is one work item inside it. A pull request, or PR, proposes code changes for review. The current GitHub lookup accepts a public issue link.</dd></dl></details></section>`;
}
