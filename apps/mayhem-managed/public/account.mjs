import {
  makeTask,
  safeUrl
} from './dayboard/model.mjs';
import { projectBoardState, retainTaskDetails } from './project-board.mjs';

export const areas = [{
    key: 'campaign',
    label: 'Campaigns',
    icon: 'megaphone',
    prompt: 'Is there a campaign with an offer for this audience?'
  },
  {
    key: 'task',
    label: 'Projects',
    icon: 'board',
    prompt: 'Is there delivery work with a clear next action for this audience?'
  },
  {
    key: 'event',
    label: 'Calendar',
    icon: 'calendar',
    prompt: 'Is there a scheduled touchpoint or review for this audience?'
  },
  {
    key: 'note',
    label: 'Notes',
    icon: 'note',
    prompt: 'Have you captured what this audience needs or what you learned?'
  },
  {
    key: 'result',
    label: 'Reporting',
    icon: 'chart',
    prompt: 'Is there a measured campaign outcome for this audience?'
  }
];
export const channels = ['Google Ads', 'Meta Ads', 'LinkedIn Ads', 'Built-in'];
export const providers = ['SmartRead', 'ClickUp', 'Slack', 'Microsoft Teams', 'Google Drive', 'GitHub', 'Built-in', 'Other'];
export const stages = {
  inbox: 'Inbox',
  next: 'Next',
  doing: 'In progress',
  waiting: 'Waiting',
  done: 'Done',
  someday: 'Someday'
};
export const labels = {
  persona: 'Persona',
  campaign: 'Campaign',
  task: 'Task',
  event: 'Event',
  note: 'Note',
  result: 'Result',
  source: 'Source'
};
export const metrics = ['spend', 'leads', 'sales', 'revenue'];
export const moneyFields = ['spend', 'revenue'];
export const uid = () => crypto.randomUUID();
export const today = (offset = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
};
export function blank(name, objective = '') {
  return {
    version: 1,
    name,
    objective,
    personas: [],
    records: [],
    reviews: []
  };
}
export function evidence(account, personaId, kind) {
  return account.records.filter(r => r.persona === personaId && r.kind === kind && !(r.gap && r.status !== 'done'));
}
export function signature(record) {
  return JSON.stringify(Object.entries(record).filter(([key]) => key !== 'id').sort(([a], [b]) => a.localeCompare(b)));
}
export function auditCell(account, personaId, kind) {
  const records = evidence(account, personaId, kind);
  if (!records.length) return 'gap';
  const review = account.reviews.find(r => r.persona === personaId && r.kind === kind);
  const item = review && records.find(r => r.id === review.record);
  return item && review.signature === signature(item) ? 'reviewed' : 'linked';
}
export function coverage(account) {
  const cells = account.personas.flatMap(p => areas.map(a => ({
    persona: p,
    area: a,
    state: auditCell(account, p.id, a.key)
  })));
  return {
    cells,
    total: cells.length,
    covered: cells.filter(c => c.state !== 'gap').length,
    reviewed: cells.filter(c => c.state === 'reviewed').length
  };
}
export function totals(rows) {
  const result = {};
  for (const metric of metrics) {
    const values = rows.map(r => r[metric]).filter(v => typeof v === 'number');
    result[metric] = {
      value: values.length ? values.reduce((sum, v) => sum + v, 0) : null,
      count: values.length
    };
  }
  // Only comparable, paired observations contribute to return on ad spend.
  const paired = rows.filter(r => typeof r.spend === 'number' && typeof r.revenue === 'number');
  const spend = paired.reduce((sum, r) => sum + r.spend, 0);
  result.roas = spend ? paired.reduce((sum, r) => sum + r.revenue, 0) / spend : null;
  return result;
}
export function editRecord(account, raw, { checkBoard = true } = {}) {
  const {
    kind
  } = raw;
  if (!areas.some(a => a.key === kind) && kind !== 'source') throw Error('Choose a supported record type.');
  const trim = (v, max = 500) => String(v ?? '').trim().slice(0, max);
  const title = trim(raw.title);
  if (!title) throw Error('Give this record a name.');
  let item = {
    id: raw.id || uid(),
    kind,
    title,
    persona: trim(raw.persona),
    body: trim(raw.body, 20000),
    url: trim(raw.url, 4096)
  };
  const previous = account.records.find(record => record.id === item.id);
  if (previous && previous.kind !== kind) throw Error('This identifier belongs to a different record type.');
  if (kind === 'task' && raw.dayboard && raw.body === raw.dayboard.notes) {
    // Canonical task notes can intentionally contain leading/trailing newlines.
    // Preserve unchanged rich notes when a cloud response or backup is checked.
    if (typeof raw.body !== 'string' || raw.body.length > 20000) throw Error('Task notes can contain at most 20,000 characters in this workspace.');
    item.body = raw.body;
  }
  if (item.persona && !account.personas.some(p => p.id === item.persona)) throw Error('Choose a persona in this account.');
  if (item.url && !safeUrl(item.url)) throw Error('Use an http or https source link.');
  if (raw.date || kind === 'event' || kind === 'result') {
    item.date = trim(raw.date, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !Number.isFinite(Date.parse(item.date + 'T12:00Z')) || new Date(item.date + 'T12:00Z').toISOString().slice(0, 10) !== item.date) throw Error('Choose a valid date.');
  }
  if (kind === 'task') {
    const task = makeTask({
      id: item.id,
      title,
      notes: item.body,
      status: raw.status || 'inbox',
      due: item.date || '',
      url: item.url
    });
    item.status = task.status;
    item.provider = providers.includes(raw.provider) ? raw.provider : 'Built-in';
    if (raw.gap) item.gap = trim(raw.gap);
  }
  if (['task', 'event'].includes(kind) && raw.importKey) item.importKey = trim(raw.importKey, 3000);
  if (kind === 'task') {
    const defaultArea = account.projectAreas?.find(area => area.id === 'work')?.id || account.projectAreas?.[0]?.id || 'work';
    item = retainTaskDetails(item, raw, previous, defaultArea);
  }
  if (kind === 'campaign') {
    if (!channels.includes(raw.channel)) throw Error('Choose a marketing channel.');
    item.channel = raw.channel;
    if (raw.googleCampaign) {
      if (item.channel !== 'Google Ads' || !/^\d{10}\/[1-9]\d{0,18}$/.test(raw.googleCampaign) ||
          account.records.some(r => r.kind === 'campaign' && r.id !== item.id && r.googleCampaign === raw.googleCampaign)) {
        throw Error('Keep the Google Ads channel and its unique external campaign mapping.');
      }
      item.googleCampaign = raw.googleCampaign;
    }
    item.status = ['Planned', 'Running', 'Complete'].includes(raw.status) ? raw.status : 'Planned';
    if (account.records.some(r => r.campaign === item.id && r.persona !== item.persona)) throw Error('This campaign already has results. Keep its persona so those results stay attributed.');
  }
  if (kind === 'note') item.category = ['Observation', 'Learning', 'Decision'].includes(raw.category) ? raw.category : 'Observation';
  if (kind === 'source') item.provider = providers.includes(raw.provider) ? raw.provider : 'Other';
  if (kind === 'result') {
    const campaign = account.records.find(r => r.id === raw.campaign && r.kind === 'campaign');
    if (!campaign) throw Error('Add a campaign before recording its results.');
    item.persona = campaign.persona;
    item.campaign = campaign.id;
    for (const key of metrics) {
      const value = raw[key];
      item[key] = value == null || String(value).trim() === '' ? null : Number(value);
      if (item[key] !== null && (!Number.isFinite(item[key]) || item[key] < 0 || (!moneyFields.includes(key) && !Number.isSafeInteger(item[key])))) throw Error('Enter nonnegative amounts and whole lead and sale counts.');
    }
    if (raw.googleSpend && raw.googleSpend.source === campaign.googleCampaign && typeof raw.googleSpend.source === 'string' &&
        raw.googleSpend.amount === item.spend && typeof item.spend === 'number') {
      item.googleSpend = {source: campaign.googleCampaign, amount: item.spend};
    }
    if (metrics.every(k => item[k] === null)) throw Error('Enter at least one reported metric. Leave unknowns blank.');
    if (account.records.some(r => r.kind === 'result' && r.id !== item.id && r.campaign === item.campaign && r.date === item.date)) throw Error('There is already a result for this campaign and date. Edit that entry to avoid double counting.');
  }
  const index = account.records.findIndex(r => r.id === item.id);
  if (kind === 'task' && checkBoard) {
    const records = index < 0 ? [...account.records, item] : account.records.map((record, i) => i === index ? item : record);
    const board = projectBoardState({ ...account, records });
    if (item.dayboard) item.dayboard = board.tasks.find(task => task.id === item.id);
  }
  if (index < 0) account.records.push(item);
  else account.records[index] = item;
  return item;
}
export function savePersona(account, fields) {
  const name = String(fields.title || fields.name || '').trim().slice(0, 80);
  if (!name) throw Error('Give this persona a name.');
  if (account.personas.some(p => p.id !== fields.id && p.name.toLowerCase() === name.toLowerCase())) throw Error('A persona already has that name.');
  const p = {
    id: fields.id || uid(),
    name,
    body: String(fields.body || '').trim().slice(0, 20000)
  };
  const i = account.personas.findIndex(x => x.id === p.id);
  if (i < 0) account.personas.push(p);
  else account.personas[i] = p;
  return p;
}
export function remove(account, kind, id) {
  if (kind === 'persona') {
    if (account.records.some(r => r.persona === id)) throw Error('Reassign this persona’s records before deleting it.');
    account.personas = account.personas.filter(p => p.id !== id);
    account.reviews = account.reviews.filter(r => r.persona !== id);
  } else {
    if (account.records.some(r => r.campaign === id)) throw Error('Remove the campaign’s result entries first.');
    account.records = account.records.filter(r => r.id !== id);
    account.reviews = account.reviews.filter(r => r.record !== id);
  }
}
export function verify(account, persona, kind, id, note, date = today()) {
  const record = evidence(account, persona, kind).find(r => r.id === id);
  if (!record || !note?.trim()) throw Error('Choose evidence and record what you checked.');
  account.reviews = account.reviews.filter(r => !(r.persona === persona && r.kind === kind));
  account.reviews.push({
    persona,
    kind,
    record: id,
    note: note.trim().slice(0, 2000),
    date,
    signature: signature(record)
  });
}
export function validateBackup(raw) {
  const text = (v, max) => typeof v === 'string' && v.length <= max;
  if (!raw || raw.version !== 1 || !text(raw.name, 100) || !raw.name.trim() || !text(raw.objective, 500) || !Array.isArray(raw.personas) || !Array.isArray(raw.records) || !Array.isArray(raw.reviews)) throw Error('Choose a MayhemManaged v1 account backup.');
  const result = blank(raw.name, raw.objective);
  const all = [...raw.personas, ...raw.records];
  if (all.length > 20000 || all.some(x => !x || !text(x.id, 200) || !x.id) || new Set(all.map(x => x.id)).size !== all.length) throw Error('The backup contains invalid or duplicate records.');
  const board = projectBoardState(raw);
  if (Object.hasOwn(raw, 'projects')) result.projects = board.projects;
  if (Object.hasOwn(raw, 'projectAreas')) result.projectAreas = board.areas;
  const boardTasks = new Map(board.tasks.map(task => [task.id, task]));
  raw.personas.forEach(p => savePersona(result, p));
  for (const record of [...raw.records.filter(r => r.kind !== 'result'), ...raw.records.filter(r => r.kind === 'result')]) {
    editRecord(result, record.kind === 'task' && Object.hasOwn(record, 'dayboard')
      ? { ...record, dayboard: boardTasks.get(record.id) } : record, { checkBoard: false });
  }
  // Campaigns must validate before their results, but loading a backup should
  // preserve the client's original record order after those checks complete.
  const normalizedRecords = new Map(result.records.map(record => [record.id, record]));
  result.records = raw.records.map(record => normalizedRecords.get(record.id));
  for (const review of raw.reviews) {
    if (!review || !result.personas.some(p => p.id === review.persona) || !areas.some(a => a.key === review.kind) || !text(review.signature, 2500000) || !text(review.note, 2000) || !text(review.date, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(review.date) || !Number.isFinite(Date.parse(review.date + 'T12:00Z'))) throw Error('Invalid audit review in backup.');
    result.reviews.push({
      ...review
    });
  }
  return result;
}
export function maturity(account) {
  const records = account.records;
  return [
    ['Account objective', !!account.objective.trim(), 'settings'],
    ['Customer personas', account.personas.length > 0, 'audit'],
    ['Lead measurement', records.some(r => r.kind === 'result' && typeof r.leads === 'number'), 'campaigns'],
    ['Sales measurement', records.some(r => r.kind === 'result' && typeof r.sales === 'number'), 'campaigns'],
    ['Documented learning', records.some(r => r.kind === 'note' && r.category === 'Learning' && r.body.trim()), 'notes']
  ];
}
