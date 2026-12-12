import test from 'node:test';
import assert from 'node:assert/strict';
import {blank, editRecord, savePersona} from '../dist/account.mjs';
import {projectBoardState, saveProject, updateTask, setTaskArchived} from '../dist/project-board.mjs';
import {newProjectView, renderProjectBoard, parseTaskDetails} from '../dist/project-ui.mjs';

test('client board filters share canonical cards while retaining the correct customer context',()=>{
  const account=blank('Client');
  savePersona(account,{id:'persona',name:'Readers <script>'});
  const project=saveProject(account,{name:'Website launch'});
  editRecord(account,{id:'task',kind:'task',title:'Brief <img onerror=evil()>',persona:'persona',provider:'GitHub',status:'waiting'});
  updateTask(account,'task',{priority:'high',projectId:project.id,followUp:'2026-12-10',today:true});
  const view={...newProjectView(),project:project.id,priority:'high',query:'brief'};
  const html=renderProjectBoard(account,view,{persona:'persona',today:'2026-12-12'});
  assert.match(html,/data-task-id="task"/);
  assert.match(html,/Follow-up overdue/);
  assert.match(html,/Website launch/);
  assert.match(html,/Readers &lt;script&gt; · GitHub/);
  assert.match(html,/Brief &lt;img onerror=evil\(\)&gt;/);
  assert.doesNotMatch(html,/<script>|<img onerror/);
  assert.doesNotMatch(renderProjectBoard(account,{...view,priority:'low'},{today:'2026-12-12'}),/data-task-id="task"/);
  assert.doesNotMatch(renderProjectBoard(account,view,{persona:'another-client-persona',today:'2026-12-12'}),/data-task-id="task"/);
});

test('archive and Today views separate tasks without deleting saved work',()=>{
  const account=blank('Client');
  editRecord(account,{id:'open',kind:'task',title:'Open item'});
  editRecord(account,{id:'old',kind:'task',title:'Old item'});
  updateTask(account,'open',{today:true});
  setTaskArchived(account,'old',true);
  const active=renderProjectBoard(account,newProjectView());
  assert.match(active,/data-task-id="open"/);assert.doesNotMatch(active,/data-task-id="old"/);
  const archive=renderProjectBoard(account,{...newProjectView(),view:'archive'});
  assert.match(archive,/data-action="project-restore"/);assert.match(archive,/data-task-id="old"/);
  const today=renderProjectBoard(account,{...newProjectView(),view:'today'});
  assert.match(today,/data-task-id="open"/);assert.doesNotMatch(today,/data-task-id="old"/);
  assert.equal(projectBoardState(account).tasks.length,2);
});

test('editing checklist text retains item identities and validates completion markers',()=>{
  const existing={checklist:[{id:'first',text:'Review brief',done:false},{id:'second',text:'Ship',done:true}]};
  const details=parseTaskDetails({checklist:'[x] Review brief\n[ ] Ship\nNew step',today:'true',effort:'30',priority:'high'},existing);
  assert.equal(details.checklist[0].id,'first');assert.equal(details.checklist[0].done,true);
  assert.equal(details.checklist[1].id,'second');assert.equal(details.checklist[1].done,false);
  assert.ok(details.checklist[2].id);assert.equal(details.effort,30);assert.equal(details.today,true);
  assert.throws(()=>parseTaskDetails({checklist:'[x]  '}),/some text/);
});
