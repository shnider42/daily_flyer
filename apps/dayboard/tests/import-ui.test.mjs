import test from 'node:test';
import assert from 'node:assert/strict';
import {BoardStore} from '../public/model.mjs';
import {createImportController} from '../public/import-ui.mjs';

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => {resolve=yes;reject=no;});
  return {promise,resolve,reject};
}

/** Minimal dialog surface for exercising asynchronous import completion. */
function harness({commit, retry, undo} = {}) {
  const previousDocument = globalThis.document;
  const nodes = new Map(), actions = new Map(), listeners = new Map(), saved = new Map();
  const node = () => ({value:'',textContent:'',innerHTML:'',disabled:false,hidden:false,dataset:{},classList:{toggle(){}},focus(){},scrollIntoView(){},querySelector(){return null;},insertAdjacentHTML(_where,html){this.innerHTML+=html;}});
  let html='';
  const dialog = {
    open:false,scrollTop:0,
    get innerHTML(){return html;},
    set innerHTML(value){
      html=value;nodes.clear();actions.clear();
      for(const match of value.matchAll(/<(input|textarea|select|div|span|h3|p|button)\b[^>]*\bid="([^"]+)"[^>]*>/g)) {
        const element=node();element.value=match[0].match(/\bvalue="([^"]*)"/)?.[1]||'';
        if(match[1]==='select') {
          const rest=value.slice(match.index+match[0].length).split('</select>')[0];
          element.value=rest.match(/<option value="([^"]*)"[^>]* selected/)?.[1]||rest.match(/<option value="([^"]*)"/)?.[1]||'';
        }
        nodes.set('#'+match[2],element);
      }
      for(const match of value.matchAll(/data-import-action="([^"]+)"/g)) actions.set(match[1],node());
    },
    querySelector(selector){
      if(selector.startsWith('#'))return nodes.get(selector)||null;
      return actions.get(selector.match(/data-import-action="?([^"\]]+)/)?.[1])||null;
    },
    querySelectorAll(){return [...nodes.values(),...actions.values()];},
    setAttribute(){},showModal(){this.open=true;},close(){this.open=false;},
    addEventListener(name,listener){listeners.set(name,listener);},
  };
  globalThis.document={activeElement:node(),querySelector:()=>dialog};
  const base=new BoardStore({storage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)}});
  let current,rendered=0,imports=0;
  const store={
    kind:'shared',userId:'account-a',workspace:{id:'private-a',kind:'personal'},hasPending:false,
    get state(){return base.state;},
    commit:mutator=>commit?commit(mutator,base,store):base.commit(mutator),
    retryPending:()=>retry?.(base,store),undo:()=>undo?undo(base,store):base.undo(),
  };
  current=store;
  const controller=createImportController({getStore:()=>current,render:()=>{rendered++;},onImported:()=>{imports++;}});
  const click=async action=>listeners.get('click')({preventDefault(){},target:{closest:()=>({dataset:{importAction:action}})}});
  return {
    controller,dialog,store,base,
    get rendered(){return rendered;},get imports(){return imports;},
    get errorText(){return nodes.get('#external-import-error')?.textContent||'';},
    setCurrent(value){current=value;},click,
    async preview(){
      controller.open({area:'career'});
      await click('text-mode');
      nodes.get('#import-text').value='- [ ] Prepare the release notes';
      nodes.get('#import-scope').value='Import QA';
      nodes.get('#import-provider').value='text';
      await click('preview');
      assert.match(dialog.innerHTML,/Review before adding/);
    },
    restore(){if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;},
  };
}

test('account import waits for confirmation before displaying success or navigating the board', async()=>{
  const reply=deferred(),started=deferred();
  const view=harness({commit:(mutator,base)=>{
    const candidate=structuredClone(base.state);mutator(candidate);started.resolve();
    return reply.promise.then(()=>base.commit(draft=>Object.assign(draft,candidate)));
  }});
  try{
    await view.preview();const saving=view.click('save');await started.promise;
    assert.equal(view.imports,0);assert.equal(view.rendered,0);
    assert.doesNotMatch(view.dialog.innerHTML,/Import saved/);
    reply.resolve();await saving;
    assert.equal(view.base.state.tasks.length,1);assert.equal(view.imports,1);
    assert.match(view.dialog.innerHTML,/Import saved/);
    assert.match(view.dialog.innerHTML,/My Dayboard · private account/);
  }finally{view.restore();}
});

test('a lost account import reply retains an explicit retry that confirms the original save without duplicating tasks', async()=>{
  let submissions=0,retries=0;
  const view=harness({commit:(mutator,base,store)=>{
    submissions++;base.commit(mutator);store.hasPending=true;
    throw new Error('Lost reply');
  },retry:(_base,store)=>{retries++;store.hasPending=false;}});
  try{
    await view.preview();await view.click('save');
    assert.equal(view.imports,0);assert.equal(view.base.state.tasks.length,1);
    assert.doesNotMatch(view.dialog.innerHTML,/Import saved/);
    await view.click('retry');
    assert.equal(submissions,1);assert.equal(retries,1);assert.equal(view.base.state.tasks.length,1);
    assert.equal(view.imports,1);assert.match(view.dialog.innerHTML,/Import saved/);
  }finally{view.restore();}
});

test('an import review cannot save into a different active account or board', async()=>{
  let submissions=0;const view=harness({commit:()=>{submissions++;}});
  try{
    await view.preview();view.setCurrent({kind:'shared',userId:'account-b',workspace:{id:'private-b',kind:'personal'}});
    await view.click('save');assert.equal(submissions,0);assert.equal(view.imports,0);
    assert.equal(view.base.state.tasks.length,0);
  }finally{view.restore();}
});

test('the importer does not confirm an unrelated pending board action as an import', async()=>{
  let retries=0;const view=harness({retry:()=>{retries++;}});
  try{
    await view.preview();view.store.hasPending=true;
    await view.click('retry');
    assert.equal(retries,0);assert.equal(view.imports,0);
    assert.match(view.errorText,/another board action/);
    assert.doesNotMatch(view.dialog.innerHTML,/Import saved/);
  }finally{view.restore();}
});

test('an import interrupted by account loss keeps its retry usable without changing another board panel', async()=>{
  const reply=deferred(),started=deferred();let retries=0;
  const view=harness({commit:(mutator,base,store)=>{
    base.commit(mutator);store.hasPending=true;started.resolve();return reply.promise;
  },retry:(_base,store)=>{retries++;store.hasPending=false;}});
  try{
    await view.preview();const saving=view.click('save');await started.promise;
    view.controller.suspend();view.setCurrent(view.base);view.controller.open({area:'career'});
    const localPanel=view.dialog.innerHTML;
    reply.reject(new Error('The original account session ended.'));await saving;
    assert.equal(view.dialog.innerHTML,localPanel);assert.equal(view.imports,0);
    view.controller.suspend();view.setCurrent(view.store);view.controller.open({area:'career'});
    await view.click('retry');
    assert.equal(retries,1);assert.equal(view.base.state.tasks.length,1);
    assert.match(view.dialog.innerHTML,/Import saved/);
  }finally{view.restore();}
});

test('an old account undo cannot repaint the import panel opened for another board', async()=>{
  const reply=deferred(),started=deferred();
  const view=harness({undo:base=>{started.resolve();return reply.promise.then(()=>base.undo());}});
  try{
    await view.preview();await view.click('save');
    const undoing=view.click('undo');await started.promise;
    view.controller.suspend();view.setCurrent(view.base);view.controller.open({area:'career'});
    const localPanel=view.dialog.innerHTML,rendered=view.rendered;
    reply.resolve();await undoing;
    assert.equal(view.dialog.innerHTML,localPanel);assert.equal(view.rendered,rendered);
    assert.equal(view.base.state.tasks.length,0);
    assert.doesNotMatch(view.dialog.innerHTML,/Import undone/);
  }finally{view.restore();}
});

test('an uncertain undo can be reopened and confirmed without importing the rows again', async()=>{
  let retries=0;
  const view=harness({undo:(base,store)=>{base.undo();store.hasPending=true;throw new Error('Lost undo reply');},retry:(_base,store)=>{retries++;store.hasPending=false;}});
  try{
    await view.preview();await view.click('save');await view.click('undo');
    view.controller.suspend();view.setCurrent(view.base);view.controller.open({area:'career'});
    view.controller.suspend();view.setCurrent(view.store);view.controller.open({area:'career'});
    await view.click('retry');
    assert.equal(retries,1);assert.equal(view.base.state.tasks.length,0);
    assert.match(view.dialog.innerHTML,/Import undone/);assert.equal(view.imports,1);
  }finally{view.restore();}
});
