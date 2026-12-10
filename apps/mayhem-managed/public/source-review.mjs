import { esc, money } from './ui.mjs';
import { stages } from './account.mjs';

export function renderSourceWarnings(warnings=[]) {
  return warnings.length ? `<aside class="source-review-notes"><strong>Check before adding</strong><ul>${[...new Set(warnings)].map(w=>`<li>${esc(w)}</li>`).join('')}</ul></aside>` : '';
}
export function renderSourceReview(rows, {editable=false}={}) {
  if(!rows.length)return '<p class="hint">No suggested items were found. Go back and paste a request, a task, or a report with data rows.</p>';
  return `<div class="source-review-list">${rows.map((row,i)=>{
    const r=row.record;
    if(!r)return `<article class="source-review-row"><strong>Row ${Number(row.line)||i+1}</strong><p>${esc(row.reason||'This row could not be read.')}</p></article>`;
    const blocked=Boolean(row.reason||row.duplicate);
    const detail=r.kind==='task' ? `${stages[r.status]||'Inbox'} · ${r.date?'Due '+r.date:'No due date'}` : r.kind==='result' ? r.date : r.kind==='event' ? r.date : 'Saved reference';
    const fields=r.kind==='result'?`<dl class="source-result-values">${['spend','leads','sales','revenue'].map(k=>`<div><dt>${k[0].toUpperCase()+k.slice(1)}</dt><dd>${r[k]===null||r[k]===undefined?'Unknown':['spend','revenue'].includes(k)?esc(money(r[k])):esc(r[k])}</dd></div>`).join('')}</dl>`:'';
    const edits=editable&&r.kind==='task'&&!blocked?`<details class="source-adjust"><summary>Adjust task wording, date or status</summary><label class="field"><span>Task title</span><input name="title-${i}" value="${esc(r.title)}" maxlength="500"></label><div class="fieldgrid"><label class="field"><span>Due date (optional)</span><input name="date-${i}" type="date" value="${esc(r.date||'')}"></label><label class="field"><span>Status</span><select name="status-${i}">${Object.entries(stages).map(([k,l])=>`<option value="${k}"${r.status===k?' selected':''}>${esc(l)}</option>`).join('')}</select></label></div></details>`:'';
    return `<article class="source-review-row${blocked?' is-skipped':''}"><label class="source-review-pick"><input type="checkbox" name="row" value="${i}"${row.selected&&!blocked?' checked':''}${blocked?' disabled':''}><span><b>${esc(r.title)}</b><small>${esc(detail)}${blocked?' · '+esc(row.reason||'Already included'):''}</small></span></label>${fields}${(row.warnings||[]).length?`<ul class="source-row-warnings">${row.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}${row.context?`<p class="source-context">${esc(row.context)}</p>`:''}${r.url?`<p class="source-original-link">Original: ${esc(r.url)}</p>`:''}${r.body?`<details class="source-original"><summary>Original text and context</summary><pre>${esc(r.body)}</pre></details>`:''}${edits}</article>`;
  }).join('')}</div>`;
}
export function reviewSourceEdits(rows, formData) {
  return rows.map((row,i)=>row.record?.kind==='task'&&!row.reason&&!row.duplicate ? {...row,record:{...row.record,
    title:formData.has('title-'+i)?String(formData.get('title-'+i)).trim():row.record.title,
    date:formData.has('date-'+i)?String(formData.get('date-'+i)):row.record.date,
    status:formData.has('status-'+i)?String(formData.get('status-'+i)):row.record.status}} : row);
}
export function candidateRecord(r, {provider,scope='',persona=''}={}) {
  return {kind:'task',title:r.title,body:[r.notes,scope?'Imported from '+scope:''].filter(Boolean).join('\n\n'),date:r.due,
    status:r.status,provider,persona,url:r.url,importKey:r.importKey};
}
