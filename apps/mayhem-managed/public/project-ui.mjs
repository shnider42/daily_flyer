import { today as localDay } from './account.mjs';
import { projectBoardState } from './project-board.mjs';
import { renderBoard, renderTaskCard } from './dayboard/board-view.mjs';
import { dueBucket } from './dayboard/model.mjs';
import { esc, icon, dateText } from './ui.mjs';

export const newProjectView = () => ({query:'',project:'',priority:'all',view:'active',mobileStatus:'next'});
const boardIcon = name => icon(({later:'clock',repeat:'review',inbox:'board',focus:'target',list:'board',minus:'gap'})[name] || name, 16);
const options = (rows, selected) => rows.map(([value,label])=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`).join('');

/** The shared renderer owns task cards and lanes; this module supplies client context. */
export function renderProjectBoard(account, view, {persona='',personaSelect='',today=localDay()}={}) {
  const state=projectBoardState(account), records=new Map(account.records.filter(r=>r.kind==='task').map(r=>[r.id,r]));
  const projects=new Map(state.projects.map(p=>[p.id,p]));
  const query=view.query.trim().toLocaleLowerCase();
  const tasks=state.tasks.filter(task=>{
    const record=records.get(task.id);
    return (!persona||record.persona===persona) && (!view.project||task.projectId===view.project) &&
      (view.priority==='all'||task.priority===view.priority) &&
      (!query||[task.title,task.notes,projects.get(task.projectId)?.name,record.provider].join(' ').toLocaleLowerCase().includes(query)) &&
      (view.view==='archive'?task.archived:!task.archived) &&
      (view.view!=='today'||(task.today&&task.status!=='done'&&task.status!=='someday'));
  }).sort((a,b)=>a.order-b.order||a.number-b.number);
  const context={today,icon:boardIcon,dateLabel:dateText,mobileStatus:view.mobileStatus,
    areaById:id=>state.areas.find(area=>area.id===id),projectById:id=>projects.get(id),
    issueKey:task=>`MM-${String(task.number).padStart(3,'0')}`,
    assignmentLine:task=>{const record=records.get(task.id);const person=account.personas.find(p=>p.id===record.persona);return `<div class="task-client">${esc(person?.name||'Account-wide')} · ${esc(record.provider||'Built-in')}</div>`;},
    actions:{edit:'edit',pin:'project-pin',complete:'project-complete',reopen:'project-reopen',newTask:'project-new'},
    columns:['inbox','next','doing','waiting','done',...(tasks.some(t=>t.status==='someday')?['someday']:[])]};
  const due=tasks.filter(t=>dueBucket(t,today)==='overdue').length;
  const tools=`<div class="project-tools">
    <label class="project-search"><span>Find a task</span><input id="project-search" type="search" placeholder="Title, notes or project" value="${esc(view.query)}" maxlength="200"></label>
    <label><span>Project</span><select id="project-filter">${options([['','All projects'],...state.projects.map(p=>[p.id,p.name])],view.project)}</select></label>
    <label><span>Priority</span><select id="project-priority">${options([['all','Any priority'],['high','High'],['normal','Normal'],['low','Low']],view.priority)}</select></label>
    <label><span>Show</span><select id="project-view">${options([['active','Active board'],['today','Pinned to Today'],['archive','Archive']],view.view)}</select></label>
    <div class="project-persona">${personaSelect}</div>
    <button type="button" class="btn" data-action="project-manage">Manage projects</button>
  </div>`;
  let content;
  if(view.view==='archive')content=tasks.length?`<div class="project-archive">${tasks.map(task=>`<div>${renderTaskCard(task,context)}<button type="button" class="btn small" data-action="project-restore" data-id="${esc(task.id)}">Restore to board</button></div>`).join('')}</div>`:'<div class="empty"><strong>No archived tasks in this view</strong><p>Archive finished work from its task details. You can restore it here.</p></div>';
  else if(view.view==='today'&&!tasks.length)content='<div class="empty"><strong>Choose a few tasks for today</strong><p>Use the pin on a task card to add it to your shortlist.</p></div>';
  else content=renderBoard(tasks,context);
  return `<section class="project-board" aria-label="Client project board">${tools}<div class="project-summary"><span>${tasks.length} ${tasks.length===1?'task':'tasks'}${due?` · ${due} overdue`:''}</span><span>Drag between columns or use each task’s status menu</span></div>${content}<p class="project-attribution">Project tools powered by Dayboard</p></section>`;
}

export function taskEditorFields(account, record, {field,selectField}={}) {
  const state=projectBoardState(account);
  const task=state.tasks.find(t=>t.id===record.id)||{priority:'normal',projectId:record.projectId||'',followUp:'',effort:0,repeat:'none',today:false,checklist:[]};
  return '<div class="fieldgrid">'+
    selectField('Project','projectId',[['','No project'],...state.projects.filter(p=>!p.archived||p.id===task.projectId).map(p=>[p.id,p.name])],task.projectId)+
    selectField('Priority','priority',[['normal','Normal'],['high','High'],['low','Low']],task.priority)+
    field('Follow-up date','followUp',task.followUp,'date')+
    selectField('Estimated effort','effort',[['0','No estimate'],['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['90','90 minutes']],String(task.effort))+
    selectField('Repeat after completion','repeat',[['none','Does not repeat'],['daily','Daily'],['weekly','Weekly'],['monthly','Monthly']],task.repeat)+
    selectField('Today shortlist','today',[['false','Not pinned'],['true','Pin to Today']],String(task.today))+
    '</div>'+field('Checklist','checklist',task.checklist.map(item=>`[${item.done?'x':' '}] ${item.text}`).join('\n'),'textarea',false,'maxlength="40000"')+
    '<p class="hint">One checklist item per line. Use [x] for completed items and [ ] for open items. Repeating tasks create their next occurrence when marked done.</p>';
}

export function parseTaskDetails(data, existingTask) {
  const remaining=[...(existingTask?.checklist||[])];
  const checklist=String(data.checklist||'').split(/\r?\n/).filter(line=>line.trim()).map(line=>{
    const match=line.trim().match(/^\[([ xX])\]\s*(.*)$/),text=(match?match[2]:line).trim();
    if(!text)throw Error('Give each checklist item some text.');
    const oldIndex=remaining.findIndex(item=>item.text===text),old=oldIndex<0?null:remaining.splice(oldIndex,1)[0];
    return {id:old?.id||crypto.randomUUID(),text,done:!!match&&match[1].toLowerCase()==='x'};
  });
  return {projectId:data.projectId||'',priority:data.priority||'normal',followUp:data.followUp||'',effort:Number(data.effort||0),repeat:data.repeat||'none',today:data.today==='true',checklist};
}
