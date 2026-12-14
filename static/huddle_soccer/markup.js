(()=>{
 const t = window.HuddleSoccerEdition.t;
 const localMarkup = html => { if(window.HuddleSoccerEdition.locale==='pt-BR')return html; const template=document.createElement('template');template.innerHTML=html; const walk=node=>{if(node.nodeType===3){const v=node.nodeValue.trim();if(v)node.nodeValue=node.nodeValue.replace(v,t(v));return;}if(node.nodeType!==1&&node.nodeType!==11)return;if(node.nodeType===1){if(node.matches('textarea,.answer-prose,.research-sources'))return;for(const a of ['title','aria-label','placeholder'])if(node.hasAttribute(a))node.setAttribute(a,t(node.getAttribute(a)));}for(const c of node.childNodes)walk(c);};walk(template.content);return template.innerHTML;};
 window.HuddleSoccerEdition.markup=localMarkup;
})();