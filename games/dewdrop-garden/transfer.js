import {validTrips} from './trips.js';
import {animals,createPet,evolve,fresh,prizes,skills} from './life.js';

export const maxBytes=128*1024;
export const saveKey='dfe.dewdrop.v1',backupKey=saveKey+'.previous';
const check=ok=>{if(!ok)throw Error('Invalid garden save')};
const number=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isFinite(n)&&n>=0&&n<=max;
const count=(n,max)=>Number.isSafeInteger(n)&&number(n,max);
const list=(a,max,valid)=>Array.isArray(a)&&a.length<=max&&a.every(valid);
const distinct=(a,max,valid)=>list(a,max,valid)&&new Set(a).size===a.length;
const map=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const shape=(o,ref)=>map(o)&&Object.keys(o).length===Object.keys(ref).length&&Object.keys(ref).every(k=>Object.hasOwn(o,k));

// Save files come from outside the site. Check every field before passing them to the game.
export function parseSave(text){
 check(typeof text==='string'&&text.length<=maxBytes);
 const s=JSON.parse(text),base=fresh();
 if(map(s)&&Object.hasOwn(s,'trips')){check(validTrips(s.trips));base.trips=null}
 check(shape(s,base)&&s.v===1&&number(s.seconds)&&count(s.stars)&&count(s.fruit,99));
 check(typeof s.music==='boolean'&&[1,.75].includes(s.quality)&&list(s.receipts,0,()=>true));
 check(list(s.picked,256,t=>t===null||number(t,s.seconds)));
 check(distinct(s.won,3,i=>count(i,2))&&distinct(s.seen,3,i=>count(i,2)));
 check(distinct(s.hats,prizes.length,h=>prizes.includes(h)));
 check(map(s.friends)&&Object.entries(s.friends).every(([id,n])=>animals.some(a=>a.id===id)&&count(n)));
 check(Array.isArray(s.pets)&&s.pets.length>=2&&s.pets.length<=32&&s.uid===s.pets.length);
 check(distinct(s.team,5,id=>count(id,s.uid-1))&&s.team.includes(s.current));
 s.pets.forEach((p,i)=>{
  check(shape(p,base.pets[0])&&p.uid===i&&typeof p.born==='boolean');
  check(typeof p.name==='string'&&p.name.trim()&&p.name.length<=12);
  check(distinct(p.parents,2,id=>count(id,i-1))&&p.parents.length!==1);
  check(list(p.colors,2,c=>count(c,5))&&p.colors.length===2);
  check(list(p.marks,2,m=>['spots','stripes','plain','stars','heart'].includes(m))&&p.marks.length===2);
  check(skills.includes(p.talent)&&skills.includes(p.last));
  check(shape(p.stats,base.pets[0].stats)&&skills.every(k=>count(p.stats[k],99)));
  check(number(p.food,100)&&count(p.bond,100)&&Number.isInteger(p.temper)&&Math.abs(p.temper)<=10);
  check(count(p.lessons)&&count(p.races)&&count(p.wins,p.races));
  check(list(p.best,3,t=>t===null||(number(t)&&t>0))&&p.best.length===3);
  check(p.hat===null||s.hats.includes(p.hat));
  check(map(p.parts)&&Object.entries(p.parts).every(([slot,id])=>animals.some(a=>a.slot===slot&&(id===null||a.id===id&&Object.hasOwn(s.friends,id)))));
  const coat=createPet(i,p.colors,p.marks,p.talent);
  check(p.color===coat.color&&p.accent===coat.accent&&p.pattern===coat.pattern);
  evolve(p); // Recompute alignment, stage and dominant skill from the imported stats.
 });
 return s;
}

export function replaceSave(storage,current,next){
 const json=JSON.stringify(next);
 parseSave(json);
 const previous=storage.getItem(backupKey);
 storage.setItem(backupKey,JSON.stringify(current));
 try{storage.setItem(saveKey,json)}
 catch(error){
  if(previous===null)storage.removeItem(backupKey);
  else storage.setItem(backupKey,previous);
  throw error
 }
}
