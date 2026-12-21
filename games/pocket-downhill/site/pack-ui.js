import {$,put} from './icons.js';
import {settings as p,time,length} from './setup.js';
import {standings} from './race.js';

const skills={easy:'Rookie',sport:'Sport',pro:'Pro'};
export const raceKey=()=>p.skill+'-'+p.rivals;
export const raceTitle=()=>skills[p.skill]+' · '+p.rivals+' rivals';
export const place=state=>standings(state,state.pack).indexOf(state)+1;

export function raceChoices(changed){
  const wrap=document.createElement('div');
  wrap.className='fieldSetup';
  for(const [key,label,values] of [
    ['rivals','Rivals',[[2,'2'],[4,'4'],[6,'6']]],
    ['skill','Pace',Object.entries(skills)]
  ]){
    const row=document.createElement('div');
    row.innerHTML='<span>'+label+'</span>';
    for(const [value,title] of values){
      const b=document.createElement('button');
      b.setAttribute('aria-pressed',String(p[key]===value));
      b.setAttribute('aria-label',key==='rivals'?title+' AI rivals':title);
      b.textContent=title;
      b.onclick=()=>{
        p[key]=value;p.mode='race';
        for(const btn of row.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn===b));
        const options=$('content').querySelectorAll('.option');
        for(const btn of options){
          btn.classList.toggle('on',btn===options[0]);
          btn.setAttribute('aria-pressed',String(btn===options[0]));
        }
        changed();
      };
      row.append(b);
    }
    wrap.append(row);
  }
  $('content').append(wrap);
}

export function board(r,final){
  const field=standings(r,r.pack);
  const gap=b=>b.finished?time(b.time):final?length(Math.max(0,r.s-b.s))+' left':
    b===r?time(b.time):b.crashed?'Down':(b.s>=r.s?'+':'−')+length(Math.abs(b.s-r.s));
  return '<section class="raceBoard"><h3>'+(final?'Order at your finish':'Live order')+'</h3>'+
    field.map((b,i)=>'<div class="'+(b===r?'you':'')+'"><i>'+(i+1)+'</i><em style="background:'+
    (b===r?p.suit:b.suit)+'"></em><b>'+(b===r?'You':b.name)+'</b><span>'+gap(b)+'</span></div>').join('')+'</section>';
}

export function raceMeter(r,course){
  const pos=place(r);
  put('clock','<b>'+pos+'</b><span> / '+(r.pack.length+1)+'</span>');
  put('delta',time(r.time));
  put('draft',r.crashed?'':r.contact>.35?'Contact':r.draft>.12?'Draft':'');
  if(!p.nav)return;
  for(let i=0;i<r.pack.length;i++){
    const bot=r.pack[i];
    const dot=$('progress').children[i+1];
    const pct=Math.max(0,Math.min(99,Math.round(100*bot.s/course.length)));
    if(dot._pos!==pct){dot.style.left=pct+'%';dot._pos=pct}
  }
}

export function markers(pack){
  const bar=$('progress');
  while(bar.children.length>1)bar.lastChild.remove();
  for(const bot of pack){
    const node=document.createElement('b');
    node.style.background=bot.suit;
    bar.append(node);
  }
}
