import {parseDelimited, detectColumns, parseImportTable, parseImportText} from './dayboard/importers.mjs';
import {safeUrl} from './dayboard/model.mjs';

const providers = ['clickup','csv','smartread','slack','teams'];
const messageProviders = ['slack','teams'];
const labels = {clickup:'ClickUp',csv:'task CSV',smartread:'SmartRead',slack:'Slack',teams:'Microsoft Teams'};
const teamsHosts = new Set(['teams.microsoft.com','teams.live.com','teams.cloud.microsoft']);

function messageLink(value, provider) {
  if (typeof value !== 'string') throw Error('Paste the original message link as text, or leave it blank.');
  if (!value.trim()) return '';
  if (!messageProviders.includes(provider)) throw Error('For a CSV, put each task link in a URL column. The original-message link is for Slack and Teams messages.');
  const parsed = safeUrl(value);
  if (!parsed || value.length > 4096 || value.includes('\\')) throw Error('Use a complete https:// message link without a username or password, or leave it blank.');
  const url = new URL(parsed);
  const allowed = provider === 'slack' ? url.hostname === 'slack.com' || url.hostname.endsWith('.slack.com') : teamsHosts.has(url.hostname);
  if (url.protocol !== 'https:' || url.port || !allowed) {
    throw Error(provider === 'slack'
      ? 'Use Copy link on the Slack message and paste its https://…slack.com link, or leave this optional field blank.'
      : 'Use Copy link on the Teams message. Supported links start with https://teams.microsoft.com, https://teams.cloud.microsoft or https://teams.live.com.');
  }
  return url.href;
}

function sourceDate(value) {
  if (typeof value !== 'string') throw Error('Use the original message date in YYYY-MM-DD format, or leave it blank.');
  const date = value.trim();
  if (!date) return '';
  if (!/^(?:19|[2-9]\d)\d{2}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date+'T00:00:00Z')) ||
      new Date(date+'T00:00:00Z').toISOString().slice(0,10) !== date) {
    throw Error('Use a real original message date in YYYY-MM-DD format. Leave it blank if you do not know it; relative deadlines will need review.');
  }
  return date;
}

function onlyLinks(text) {
  const unwrapped = text
    .replace(/\[[^\]\n]*\]\((https?:\/\/[^\s)]+)\)/gi, '$1')
    .replace(/<(https?:\/\/[^\s>|]+)(?:\|[^>]+)?>/gi, '$1').trim();
  return unwrapped.split(/\s+/).every(token=>/^(?:https?:\/\/|slack:\/\/|msteams:)/i.test(token));
}

function looksLikeTable(text) {
  const first = text.split('\n').find(line=>line.trim()) || '';
  if (!/[,;\t]/.test(first)) return false;
  try {
    const table = parseDelimited(text);
    const columns = detectColumns(table.headers);
    const messageColumns = table.headers.filter(header=>['message','text','author','user','timestamp','channel'].includes(header.trim().toLowerCase())).length;
    return table.headers.length > 1 && table.rows.length > 0 &&
      (columns.title >= 0 || Object.values(columns).filter(index=>index >= 0).length >= 2 || messageColumns >= 2);
  } catch { return false; }
}

// Stable identity for several pasted passages sharing a single message/thread URL.
// This is a deterministic deduplication fingerprint, not a security primitive.
function passageKey(value) {
  const text = JSON.stringify(value);
  let a = 2166136261, b = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i),16777619);
    b = Math.imul(b ^ text.charCodeAt(i),2246822507);
  }
  return 'message-v1-'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}

function notesWithContext(candidate, referenceDate, warnings) {
  const original = candidate.source?.original || {};
  const passage = original.text || '';
  const context = candidate.context || original.context || passage;
  const parts = [];
  if (original.author) parts.push('Source author: '+original.author);
  if (original.heading) parts.push('Source heading: '+original.heading);
  if (referenceDate) parts.push('Original message date: '+referenceDate);
  parts.push(context ? (context === passage ? 'Original passage:\n' : 'Surrounding conversation (includes this passage):\n')+context : candidate.notes);
  const notes = parts.filter(Boolean).join('\n\n');
  if (notes.length <= 18000) return notes;
  warnings.push('The saved conversation context is shortened. Keep the original message link to review the complete conversation.');
  // Keep the selected passage first so truncation cannot discard the actual task.
  const focus = [original.author && 'Source author: '+original.author, referenceDate && 'Original message date: '+referenceDate,
    'Original passage:\n'+passage, context !== passage && 'Surrounding conversation:\n'+context].filter(Boolean).join('\n\n');
  return focus.slice(0,17850)+'\n\n[Conversation context shortened. Check the original messages.]';
}

/** Local proposals only. URLs are validated and retained as references, never fetched. */
export function parseTaskSource(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw Error('Choose a source and provide its task rows or message text.');
  const {provider,scope,text,sourceUrl='',referenceDate='',existingKeys=[]} = options;
  if (!providers.includes(provider)) throw Error('Choose ClickUp CSV, SmartRead CSV, Other CSV, Slack messages or Microsoft Teams messages.');
  if (typeof scope !== 'string' || !scope.trim()) throw Error('Name the project or conversation so imported tasks keep their source, for example “December launch — client channel”.');
  const name = scope.trim();
  if (name.length > 150 || /[\u0000-\u001f\u007f]/.test(name)) throw Error('Use a project or conversation name on one line, up to 150 characters.');
  const messages = messageProviders.includes(provider);
  if (typeof text !== 'string' || !text.trim()) throw Error(messages
    ? 'Paste the '+labels[provider]+' message text you want to review. You can add its original link separately.'
    : 'Upload a task CSV or paste its rows, including a heading such as Task Name or Title.');
  if (text.length > (messages ? 100000 : 5*1024*1024)) throw Error(messages
    ? 'Paste a shorter conversation, up to 100,000 characters, so you can review each proposed task.'
    : 'Choose a task CSV under 5 MB, or split it into smaller selections.');
  if ((!Array.isArray(existingKeys) && !(existingKeys instanceof Set)) || [...existingKeys].some(key=>typeof key !== 'string')) throw Error('Existing task references could not be checked. Reload the workspace and try again.');
  const originalUrl = messageLink(sourceUrl,provider), date = sourceDate(referenceDate);
  const input = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
  if (messages && onlyLinks(input)) throw Error('A link cannot supply the message text. Paste the '+labels[provider]+' messages here, then put the original message link in the optional link field.');
  if (messages && looksLikeTable(input)) throw Error('This looks like a task table. Choose ClickUp CSV, SmartRead CSV or Other CSV for exported rows, or paste the actual '+labels[provider]+' conversation text.');
  const parsed = messages
    ? parseImportText(input,{provider,scope:name,sourceUrl:originalUrl,referenceDate:date})
    : parseImportTable(parseDelimited(input),{provider:provider==='smartread'?'csv':provider,scope:name});
  const warnings = [...parsed.warnings];
  const used = new Set(existingKeys);
  const candidates = parsed.candidates.map(candidate=>{
    const rowWarnings = [...candidate.warnings];
    // Compute the legacy identity before adding context, dates or optional links.
    const fallback = [candidate.title,candidate.source.original?.line||'',candidate.notes].join('|');
    const sharedMessageLink = messages && originalUrl && !candidate.source.itemId && (!candidate.url || candidate.url === originalUrl);
    const sourceId = sharedMessageLink ? passageKey([originalUrl,candidate.source.original?.text || fallback])
      : candidate.source.itemId || candidate.url || fallback;
    const importKey = JSON.stringify([provider==='smartread'?'csv':provider,name,sourceId]).slice(0,3000);
    const duplicate = used.has(importKey); used.add(importKey);
    const url = candidate.url || originalUrl;
    const notes = messages ? notesWithContext(candidate,date,rowWarnings) : candidate.notes;
    return {...candidate,notes,url,source:{...candidate.source,url:candidate.source.url || url},warnings:rowWarnings,importKey,duplicate};
  });
  const needsReview = candidates.filter(candidate=>candidate.warnings.length).length;
  if (needsReview) warnings.push(needsReview+' proposed '+(needsReview===1?'item has':'items have')+' details to review. Read the notes beside each item before selecting it.');
  if (originalUrl) warnings.push('The original link is saved for reference. This import uses only the message text you pasted and does not open the conversation.');
  return {candidates,warnings:[...new Set(warnings)]};
}
