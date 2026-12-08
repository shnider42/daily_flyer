import {
  parseDelimited
} from './dayboard/importers.mjs';
import {
  metrics
} from './account.mjs';

const names = {
  date: ['date', 'day', 'reporting starts', 'start date', 'report start'],
  spend: ['spend', 'amount spent (usd)', 'amount spent', 'cost', 'total spent', 'total spent (usd)', 'spend (usd)'],
  leads: ['leads', 'lead form completions', 'on-facebook leads', 'qualified leads'],
  sales: ['sales', 'purchases', 'website purchases', 'orders'],
  revenue: ['revenue', 'revenue (usd)', 'purchase conversion value', 'website purchases conversion value', 'sales revenue']
};
const norm = v => v.toLowerCase().trim();
export function readReport(text) {
  const source = text.replace(/^\uFEFF/, '').trim();
  const lines = source.split(/\r?\n/);
  const first = lines.slice(0, 20).findIndex(s => s.split(/[,\t;]/).some(v => names.date.includes(norm(v.replace(/^"|"$/g, '')))));
  const table = parseDelimited(first > 0 ? lines.slice(first).join('\n') : source);
  if (!table.headers.length || !table.rows.length) throw Error('Choose a report with column names and at least one data row.');
  if (table.rows.length > 1000) throw Error('Import at most 1,000 daily rows at once.');
  const headers = table.headers.map(norm);
  return {
    ...table,
    mapping: Object.fromEntries(Object.entries(names).map(([k, aliases]) => [k, headers.findIndex(v => aliases.includes(v))]))
  };
}

function reportDate(value) {
  const v = value.trim();
  let date = v;
  const matched = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  if (matched) date = matched[3] + '-' + matched[1].padStart(2, '0') + '-' + matched[2].padStart(2, '0');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date + 'T12:00Z')) || new Date(date + 'T12:00Z').toISOString().slice(0, 10) !== date) throw Error('Use a daily date in YYYY-MM-DD or M/D/YYYY format.');
  return date;
}

function number(value, key) {
  const v = (value || '').trim();
  if (['', '—', '--', '-', 'N/A'].includes(v)) return null;
  const financial = ['spend', 'revenue'].includes(key);
  const digits = financial ? v.replace(/^\$\s*/, '') : v;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(digits)) throw Error('Invalid ' + key + ' value.');
  const n = Number(digits.replaceAll(',', ''));
  if (!Number.isFinite(n) || (!financial && !Number.isSafeInteger(n))) throw Error('Invalid ' + key + ' value.');
  return n;
}
export function reviewReport(account, campaign, table, mapping) {
  const used = Object.values(mapping).map(Number).filter(i => i >= 0);
  if (Number(mapping.date) < 0 || used.length < 2) throw Error('Map the date and at least one metric.');
  if (new Set(used).size !== used.length) throw Error('Choose a different source column for each mapped field.');
  const headers = table.headers.map(norm);
  const currency = headers.findIndex(h => ['currency', 'currency code', 'account currency'].includes(h));
  const end = headers.findIndex(h => ['reporting ends', 'end date', 'report end'].includes(h));
  const campaignCol = headers.findIndex(h => ['campaign', 'campaign name', 'campaign id'].includes(h));
  const sourceCampaigns = new Set(table.rows.map(row => row[campaignCol]?.trim()).filter(Boolean));
  if (campaignCol >= 0 && sourceCampaigns.size > 1) throw Error('This report contains multiple campaigns. Export one campaign at a time.');
  const saved = new Set(account.records.filter(r => r.kind === 'result' && r.campaign === campaign.id).map(r => r.date));
  const rows = table.rows.map((row, i) => {
    try {
      const date = reportDate(row[Number(mapping.date)] || '');
      if (currency >= 0 && row[currency]?.trim() && row[currency].trim().toUpperCase() !== 'USD') throw Error('This workspace reports in USD.');
      if (end >= 0 && row[end]?.trim() && reportDate(row[end]) !== date) throw Error('Use daily reporting intervals.');
      const result = {
        title: campaign.title + ' · ' + date,
        kind: 'result',
        campaign: campaign.id,
        date
      };
      for (const k of metrics) result[k] = number(row[Number(mapping[k])], k);
      if (metrics.every(k => result[k] === null)) throw Error('No reported metrics in this row.');
      return {
        line: i + 2,
        result,
        reason: saved.has(date) ? 'Already recorded' : ''
      };
    } catch (err) {
      return {
        line: i + 2,
        reason: err.message
      };
    }
  });
  const counts = new Map();
  for (const {
      result
    }
    of rows)
    if (result) counts.set(result.date, (counts.get(result.date) || 0) + 1);
  for (const r of rows)
    if (r.result && counts.get(r.result.date) > 1) r.reason = 'Repeated date. Export one daily total per campaign.';
  return rows;
}
