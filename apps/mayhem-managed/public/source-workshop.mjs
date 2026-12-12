import { connectorCatalog } from './connections.mjs';
import { getSourceGuide, renderSourceGuide } from './source-guides.mjs';
import { createPracticeAccount, practiceExample, practiceDestination, previewPractice, applyPractice, publicIssueExample } from './source-practice.mjs';
import { renderSourceReview, renderSourceWarnings, reviewSourceEdits } from './source-review.mjs';
import { holidayMarkets } from './holidays.mjs';
import { esc, money } from './ui.mjs';
import { stages } from './account.mjs';

const button=(action,label,primary=false,extra='')=>`<button type="button" class="btn${primary?' primary':''}" data-practice="${action}" ${extra}>${esc(label)}</button>`;
const field=(label,name,value='',type='text',help='',attrs='')=>`<label class="field"><span>${esc(label)}</span>${type==='textarea'?`<textarea name="${name}" ${attrs}>${esc(value)}</textarea>`:`<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}>`}${help?`<small class="source-field-help">${esc(help)}</small>`:''}</label>`;
const campaigns=new Set(['google-ads','meta-ads','linkedin-ads','built-in']);

export function mountSourceWorkshop(root, {provider='github',mode='sample',onUseWorkspace}={}) {
  const entry=connectorCatalog.find(s=>s.id===provider);
  if(!entry)throw Error('Choose a source to try.');
  const guide=getSourceGuide(provider);
  const account=createPracticeAccount();
  let input=mode==='sample'?practiceExample(provider):emptyInput(), stage='input', result, saved=[], error='', busy=false, disposed=false;
  function emptyInput(){return {...practiceExample(provider),text:'',scope:'',sourceUrl:'',referenceDate:'',url:'',title:''};}
  const destination=practiceDestination(provider);
  const isMessages=provider==='slack'||provider==='teams';
  function inputFields(){
    if(provider==='github')return mode==='sample'
      ? `<p class="hint">This invented issue demonstrates what an issue becomes. You can edit its example text.</p>${field('Example issue title','title',input.title,'text','','required maxlength="500"')}${field('Example issue description','text',input.text,'textarea')}`
      : `${field('Public GitHub issue address','url',input.url,'url','Open one issue, then copy its browser address. The address includes /issues/ and a number.','required placeholder="https://github.com/owner/repository/issues/123"')}${button('public-example','Fill a real public example')}<p class="hint">Preview makes a read-only request to GitHub. Private issues need a future authorization flow.</p>`;
    if(provider==='holidays')return `<div class="fieldgrid"><label class="field"><span>Country</span><select name="country"${mode==='sample'?' disabled':''}>${holidayMarkets.map(([v,l])=>`<option value="${v}"${v===input.country?' selected':''}>${esc(l)}</option>`).join('')}</select></label>${field('Year','year',input.year,'number',mode==='sample'?'The sample uses two 2026 US holidays.':'','min="1900" max="2100" required'+(mode==='sample'?' readonly':''))}</div>`;
    if(provider==='drive')return `${field('Name for this reference','title',input.title,'text','Use a name you will recognize later, such as Website launch brief.','required maxlength="500"')}${field('Document address','url',input.url,'url','This keeps a link. It does not download the document.','required placeholder="https://docs.google.com/document/d/…"')}${field('Why is this useful? (optional)','text',input.text,'textarea')}`;
    const scopeLabel=campaigns.has(provider)?'Campaign name for this practice report':'Project label';
    const textLabel=isMessages?'Message text':campaigns.has(provider)?'Daily results table':'Task table';
    const fileHelp=isMessages?'Paste only the messages and nearby replies you want to review.':'Paste a CSV table, or choose a file below. CSV is a spreadsheet saved as rows of text.';
    const context=isMessages?`<details class="source-input-extras"${input.referenceDate?' open':''}><summary>Original link or message date (optional)</summary>${field('Original message link','sourceUrl',input.sourceUrl,'url','Keeps a way back to the message. Mayhem does not read the conversation from this link.')}${field('Original message date','referenceDate',input.referenceDate,'date','Use the date the message was written so words such as tomorrow can be interpreted.')}</details>`:'';
    return `${provider==='google-ads'?'<p class="hint">This practice route uses a report table to show how daily spend appears. The live Google Ads pilot instead reads an operator-configured account using a campaign ID.</p>':''}${field(scopeLabel,'scope',input.scope,'text','You choose this label. It is not an account ID or a value you need to find elsewhere.','required maxlength="150" placeholder="Website launch"')}${field(textLabel,'text',input.text,'textarea',fileHelp,'rows="7" maxlength="100000"')}${!isMessages?'<label class="field"><span>Or choose a CSV file</span><input type="file" name="file" accept=".csv,.tsv,text/csv,text/tab-separated-values"></label>':''}${context}${campaigns.has(provider)?'<p class="hint">Use one campaign, one row per date, and USD amounts. Blank means unknown; 0 means a measured zero. This tests a report import, without signing into an advertising account.</p>':''}`;
  }
  function outputCards(){
    return `<div class="practice-output-grid">${saved.map(r=>`<article class="practice-output-card"><small>${esc(r.kind==='task'?stages[r.status]:r.kind==='result'?'Daily result':r.kind==='event'?'Calendar event':'Reference')}</small><h3>${esc(r.title)}</h3>${r.date?`<p>${r.kind==='task'?'Due ':''}${esc(r.date)}</p>`:''}${r.kind==='result'?`<dl class="source-result-values">${['spend','leads','sales','revenue'].map(k=>`<div><dt>${esc(k[0].toUpperCase()+k.slice(1))}</dt><dd>${r[k]===null?'Unknown':['spend','revenue'].includes(k)?esc(money(r[k])):esc(r[k])}</dd></div>`).join('')}</dl>`:''}${r.body?`<p class="practice-output-body">${esc(r.body.slice(0,280))}${r.body.length>280?'…':''}</p>`:''}${r.url?mode==='own'?`<a class="practice-origin" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Original source: ${esc(r.url)}</a>`:`<span class="practice-origin">Example source address: ${esc(r.url)}</span>`:''}</article>`).join('')}</div>`;
  }
  function render(focus=false){
    if(disposed||!root.isConnected)return;
    const index=['input','review','result'].indexOf(stage);
    const help=`<p class="practice-intro">${esc(guide.what)}</p><details class="source-input-extras"><summary>How to use ${esc(entry.name)} with real information</summary>${renderSourceGuide(provider,{compact:true,showExample:false})}</details>`;
    root.innerHTML=`<div class="source-workshop"><div class="practice-banner"><strong>Practice workspace</strong><span>${mode==='sample'?'Example data':'Your test input'} · no client account changes · clears on close, source change or reload</span></div><ol class="source-flow" aria-label="Practice steps">${['Provide input','Review what it becomes','See the result'].map((l,i)=>`<li${index===i?' aria-current="step"':''}><small>${i+1}</small>${l}</li>`).join('')}</ol><div class="practice-heading"><div><h2 tabindex="-1">${esc(stage==='result'?'Here is what appears in '+destination:stage==='review'?'Review the proposed '+(destination==='Project board'?'tasks':'items'):entry.name+' → '+destination)}</h2><p>Destination: <b>Practice client → ${esc(destination)}</b></p></div>${stage==='input'?`<div class="practice-modes" aria-label="Input type">${button('sample','Use example data',mode==='sample','aria-pressed="'+(mode==='sample')+'"')}${button('own',provider==='github'?'Try a public issue':provider==='holidays'?'Find real dates':isMessages?'Try my message text':provider==='drive'?'Try my link':'Try my CSV',mode==='own','aria-pressed="'+(mode==='own')+'"')}</div>`:''}</div>${stage==='input'?`${help}<form data-practice-form="input">${inputFields()}<p class="practice-error" role="alert"${error?'':' hidden'}>${esc(error)}</p><div class="formfoot"><button type="submit" class="btn primary"${busy?' disabled':''}>${busy?'Preparing preview…':'Preview what appears in Mayhem'}</button></div></form>`:stage==='review'?`<p class="hint">Select the items you want to keep. Suggestions that need your judgment start unchecked. A task does not assign a person automatically.</p>${renderSourceWarnings(result.warnings)}<form data-practice-form="review">${renderSourceReview(result.rows,{editable:true})}<p class="practice-error" role="alert"${error?'':' hidden'}>${esc(error)}</p><div class="formfoot">${button('back','Back to input')}<button type="submit" class="btn primary"${result.rows.some(r=>r.record&&!r.reason&&!r.duplicate)?'':' disabled'}>Add selected to practice workspace</button></div></form>`:`<p class="practice-success" role="status">${saved.length} ${saved.length===1?'item':'items'} added here for this test. Your client workspace and the original source are unchanged.</p>${outputCards()}<div class="practice-next"><p>Try the same input again to see duplicate protection, or reset this practice workspace.</p><div class="tools">${button('repeat','Preview the same input again')}${button('reset','Reset this example')}${onUseWorkspace?button('workspace','Use this source in my workspace',true):''}</div></div>`}</div>`;
    if(focus)root.querySelector('h2')?.focus();
  }
  async function doPreview(){
    if(busy)return;
    busy=true;error='';render();
    try{const next=await previewPractice(provider,input,{sample:mode==='sample',account});if(!root.isConnected||disposed)return;result=next;stage='review';}
    catch(e){error=e.message||'The input could not be read. Check it and try again.';}
    finally{busy=false;render(true);}
  }
  root.addEventListener('click',async event=>{
    const control=event.target.closest('[data-practice]');if(!control||!root.contains(control)||busy)return;
    event.preventDefault();
    const action=control.dataset.practice;
    error='';
    if(action==='sample'||action==='own'){mode=action;input=mode==='sample'?practiceExample(provider):emptyInput();stage='input';render(true);}
    if(action==='public-example'){input.url=publicIssueExample;render();root.querySelector('[name="url"]')?.focus();}
    if(action==='back'){stage='input';render(true);}
    if(action==='reset'){account.records=[];saved=[];stage='input';input=mode==='sample'?practiceExample(provider):emptyInput();render(true);}
    if(action==='repeat')await doPreview();
    if(action==='workspace'&&onUseWorkspace){disposed=true;onUseWorkspace(provider);}
  });
  root.addEventListener('submit',async event=>{
    const form=event.target;if(!form.matches('[data-practice-form]'))return;
    event.preventDefault();event.stopPropagation();
    if(busy)return;
    const data=new FormData(form);
    if(form.dataset.practiceForm==='input'){
      const file=data.get('file');input={...input,...Object.fromEntries(data)};
      if(file?.size){
        busy=true;const submit=form.querySelector('[type="submit"]');submit.disabled=true;
        try{
          if(file.size>1024*1024)throw Error('Choose a file under 1 MB for this practice preview.');
          const text=await file.text();if(!root.isConnected||!form.isConnected||disposed)return;input.text=text;
        }catch(e){error=e.message||'The file could not be read. Try another CSV or paste the table.';busy=false;render();return;}
        finally{busy=false;submit.disabled=false;}
      }
      await doPreview();
    }else{
      try{const selected=new Set(data.getAll('row').map(Number));result.rows=reviewSourceEdits(result.rows,data).map((row,i)=>({...row,selected:selected.has(i)}));saved=applyPractice(account,result.rows,[...selected]);stage='result';error='';}
      catch(e){error=e.message;}
      render(true);
    }
  });
  render();
  return {dispose(){disposed=true;account.records=[];input={};saved=[];result=undefined;root.innerHTML='';},reset(){account.records=[];stage='input';saved=[];render();}};
}
