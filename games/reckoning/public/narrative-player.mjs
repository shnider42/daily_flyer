/** Manual scene pacing shared by the opening campaign and its aftermaths. */
import { StoryStage } from './story-stage.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const clampSceneIndex=(value,count)=>Math.max(0,Math.min(Math.max(0,count-1),Number.isInteger(value)?value:0));

export function narrativeMarkup(chapter,{mode='intro',continueLabel='Continue',continuation='',preview=''}={}){
  const p=chapter.presentation||{};
  return `${preview}<article class="story-experience" data-setting="${escape(p.setting||'trench')}" data-mode="${mode}">
    <header class="story-heading"><p class="story-kicker">${escape(mode==='aftermath'?'AFTER THE ACTION':p.kicker||'A FICTIONAL LIFE · A DOCUMENTED HISTORY')}</p><p class="story-date" id="story-date">${escape(chapter.date)}</p><h2 class="story-title">${escape(chapter.title)}</h2><p class="story-location" id="story-location">${escape(chapter.location)}</p></header>
    <div class="story-theatre"><canvas class="story-art" id="story-art" aria-hidden="true"></canvas><div class="story-scene-caption"><span id="story-caption"></span><span class="story-art-label">ILLUSTRATED FICTION</span></div></div>
    <section class="story-reading" aria-label="Story scene" tabindex="0">
      <div class="story-scene-number"><span id="story-scene-count"></span><span>FICTIONAL SCENE</span></div>
      <p class="story-speaker" id="story-speaker"></p><h3 class="story-beat-title" id="story-beat-title"></h3>
      <div class="story-dialogue" id="story-dialogue" aria-live="polite" aria-atomic="true"></div>
      <nav class="story-nav" aria-label="Scene navigation"><button class="story-prev" id="story-prev" aria-label="Previous scene">← Back</button><span class="story-progress" id="story-progress" aria-hidden="true"></span><button class="story-next" id="story-next">Next →</button></nav>
      <p class="story-reading-hint">Read at your pace. Use the buttons or ← →.</p>
    </section>
    <nav class="story-tools" aria-label="Story tools"><button id="story-history">Historical record & sources</button><button id="story-transcript">Read full scene transcript</button><button id="story-skip">${escape(continueLabel)} ↓</button></nav>
    <section class="story-continuation" id="story-continuation" hidden>${continuation}</section>
  </article>`;
}

export class NarrativePlayer {
  constructor(root,{chapter,scenes=chapter.scenes||[],index=0,continueLabel='Continue',settings={},onIndex=()=>{},onCue=()=>{},onContinue=()=>{},onHistory=()=>{},onTranscript=()=>{}}){
    this.root=root;this.chapter=chapter;this.scenes=scenes.length?scenes:[{speaker:'Narrator',text:chapter.summary||''}];
    this.index=clampSceneIndex(index,this.scenes.length);this.settings=settings;this.onIndex=onIndex;this.onCue=onCue;this.onContinue=onContinue;this.continueLabel=continueLabel;this.destroyed=false;
    this.elements=Object.fromEntries(['date','location','caption','scene-count','speaker','beat-title','dialogue','prev','next','progress','history','transcript','skip','continuation'].map(name=>[name,root.querySelector('#story-'+name)]));
    this.reading=root.querySelector('.story-reading');this.experience=root.querySelector('.story-experience');
    this.stage=new StoryStage(root.querySelector('#story-art'),{reducedMotion:settings.reducedMotion});this.stage.setChapter(chapter);this.stage.setActive(true);
    this.elements.prev.onclick=()=>this.show(this.index-1);
    this.elements.next.onclick=()=>this.index===this.scenes.length-1?this.continue():this.show(this.index+1);
    this.elements.skip.onclick=()=>this.continue();this.elements.history.onclick=onHistory;this.elements.transcript.onclick=()=>onTranscript(this.scenes);
    this.keyHandler=event=>{
      if(event.ctrlKey||event.metaKey||event.altKey||event.target.closest('input,textarea,select'))return;
      if(event.key==='ArrowRight'){event.preventDefault();this.elements.next.click();}
      else if(event.key==='ArrowLeft'){event.preventDefault();this.elements.prev.click();}
    };
    this.reading.addEventListener('keydown',this.keyHandler);
    this.show(this.index,false);
  }
  show(index,animate=true){
    if(this.destroyed)return;
    this.index=clampSceneIndex(index,this.scenes.length);const scene=this.scenes[this.index],e=this.elements;
    e.date.textContent=scene.date||this.chapter.date;e.location.textContent=scene.location||this.chapter.location;
    e.caption.textContent=scene.heading||this.chapter.presentation?.motif||this.chapter.title;
    e['scene-count'].textContent=String(this.index+1).padStart(2,'0')+' / '+String(this.scenes.length).padStart(2,'0');
    e.speaker.textContent=scene.speaker||'Narrator';e['beat-title'].textContent=scene.heading||'';e['beat-title'].hidden=!scene.heading;
    e.dialogue.replaceChildren(...String(scene.text||'').split('\n').filter(Boolean).map(text=>{const p=document.createElement('p');p.textContent=text;return p;}));
    e.prev.disabled=this.index===0;e.next.textContent=this.index===this.scenes.length-1?this.continueLabel+' ↓':'Next →';
    e.progress.textContent=this.scenes.map((_,i)=>i===this.index?'━':'·').join(' ');
    this.experience.dataset.setting=scene.setting||this.chapter.presentation?.setting||'trench';this.experience.dataset.stage=scene.stage||'';
    this.reading.classList.remove('is-entering');
    if(animate&&!this.settings.reducedMotion){void this.reading.offsetWidth;this.reading.classList.add('is-entering');}
    this.stage.setScene(scene,this.index);this.stage.resize();this.onIndex(this.index);this.onCue(scene,this.chapter);
  }
  continue(){
    const section=this.elements.continuation;section.hidden=false;this.experience.classList.add('has-continuation');
    this.onContinue();const heading=section.querySelector('h2,h3,button');if(heading){if(!heading.matches('button'))heading.tabIndex=-1;heading.focus({preventScroll:true});}
    section.scrollIntoView({behavior:this.settings.reducedMotion?'instant':'smooth',block:'start'});
  }
  setActive(value){this.stage.setActive(value);}
  setReducedMotion(value){this.settings={...this.settings,reducedMotion:!!value};this.stage.setReducedMotion(value);}
  resize(){this.stage.resize();}
  render(now){this.stage.render(now);}
  destroy(){this.destroyed=true;this.reading.removeEventListener('keydown',this.keyHandler);this.stage.destroy();}
}
