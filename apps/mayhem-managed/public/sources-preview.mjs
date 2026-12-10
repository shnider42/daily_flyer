import { connectorCatalog } from './connections.mjs';
import { mountSourceWorkshop } from './source-workshop.mjs';
import { practiceDestination } from './source-practice.mjs';
import { esc } from './ui.mjs';

const nav=document.querySelector('#previewSources'), content=document.querySelector('#practice');
let workshop,currentProvider;
const groups=[['Start with familiar tools',['github','slack','teams']],['Explore other work and reports',['clickup','google-ads','meta-ads','linkedin-ads','smartread','built-in']],['Dates and documents',['holidays','drive']]];
function show(provider='github',focus=false){
  if(!connectorCatalog.some(s=>s.id===provider))provider='github';
  if(workshop&&currentProvider===provider)return;
  workshop?.dispose();
  currentProvider=provider;
  const picker=`<label class="field preview-source-picker"><span>Choose a source</span><select id="previewSourceSelect">${groups.map(([label,ids])=>`<optgroup label="${esc(label)}">${ids.map(id=>`<option value="${id}"${id===provider?' selected':''}>${esc(connectorCatalog.find(s=>s.id===id).name)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  nav.innerHTML=picker+groups.map(([label,ids])=>`<p>${esc(label)}</p>${ids.map(id=>{const source=connectorCatalog.find(s=>s.id===id);return `<button type="button" data-source="${id}" aria-pressed="${id===provider}"><strong>${esc(source.name)}</strong><small>Becomes: ${esc(practiceDestination(id))}</small></button>`;}).join('')}`).join('');
  content.innerHTML='<div id="practiceMount"></div>';
  workshop=mountSourceWorkshop(document.querySelector('#practiceMount'),{provider});
  history.replaceState(null,'','#'+provider);
  if(focus){content.focus();content.scrollIntoView({block:'start',behavior:'smooth'});}
}
nav.addEventListener('click',e=>{const button=e.target.closest('[data-source]');if(button)show(button.dataset.source,true);});
nav.addEventListener('change',e=>{if(e.target.id==='previewSourceSelect')show(e.target.value,true);});
document.querySelector('#previewTheme').addEventListener('click',e=>{
  const light=document.documentElement.dataset.theme!=='light';document.documentElement.dataset.theme=light?'light':'dark';
  e.target.textContent=light?'Use night mode':'Use light mode';
});
show(location.hash.slice(1)||'github');
