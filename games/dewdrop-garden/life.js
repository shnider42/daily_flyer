export const skills=['run','swim','fly','power','stamina'];
export const traits=['Ankle streamers','Cheek fins','Feathered wings','Wrist cuffs','A chest flower'];
export const habitats=['Bramble Wood','Shell Beach','Cloud Peaks'];
export const courses=['Meadow Dash','Lagoon Splash','Summit Relay'];
export const animals=[
 ['fox','run','ears','Fox ears'],['squirrel','stamina','tail','Bushy tail'],['bear','power','ears','Round ears'],['moth','fly','back','Moth wings'],
 ['otter','swim','tail','Otter tail'],['crab','power','hands','Pincers'],['turtle','stamina','back','Shell'],['fish','swim','tail','Fish tail'],
 ['bird','fly','back','Bird wings'],['bunny','run','ears','Bunny ears'],['panda','power','hands','Panda paws'],['frog','swim','hands','Webbed hands']
].map(([id,skill,slot,label],i)=>({id,skill,slot,label,i,area:i>>2}));
export const prizes=['flower','cap','scarf','bow','crown'];
export const ranks=['1st','2nd','3rd','4th'];
export const upper=s=>s[0].toUpperCase()+s.slice(1);
export const clamp=(n,min=0,max=100)=>Math.min(max,Math.max(min,n));
const pigment=['#65dbea','#ffab59','#f993b5','#90e98a','#b49bfd','#ffe250'];
const trim=['#27b0d7','#ff7143','#e5497b','#0cbd91','#786cef','#ffac2d'];
const names=['Pip','Momo','Nori','Coco','Kiko','Bean','Sprig','Taffy','Plum','Taro','Peach','Lulu'];
function blend(a,b){return '#'+[1,3,5].map(i=>Math.round((parseInt(a.slice(i,i+2),16)+parseInt(b.slice(i,i+2),16))/2).toString(16).padStart(2,'0')).join('')}
export function createPet(uid,colors,marks,talent,parents=[],born=false){
 const combo=[...new Set(marks)].sort().join('+');
 const pattern=({'spots+stripes':'stars','spots+stars':'heart','heart+stripes':'stars'})[combo]||marks.find(v=>v!=='plain')||'plain';
 const color=blend(pigment[colors[0]],pigment[colors[1]]);
 const p={uid,name:names[uid%names.length]+(uid>=names.length?Math.floor(uid/names.length):''),colors,marks,color,accent:trim[colors[1]],pattern,talent,parents,born,
   stats:Object.fromEntries(skills.map(s=>[s,s===talent?12:5])),last:talent,parts:{},hat:null,
   food:64,bond:born?20:10,temper:0,lessons:0,races:0,wins:0,best:[null,null,null]};
 return evolve(p)
}
export function fresh(){
 return {v:1,seconds:0,stars:0,fruit:7,uid:2,current:0,team:[0,1],
   pets:[createPet(0,[0,0],['plain','spots'],'run',[],true),createPet(1,[1,1],['stripes','stripes'],'swim')],
   friends:{},won:[],hats:[],seen:[],music:true,quality:1,receipts:[],picked:[]}
}
export function evolve(p){
 let leader=p.last;
 for(let k of skills)if(p.stats[k]>p.stats[leader])leader=k;
 p.dominant=leader;p.stage=+(p.stats[leader]>=24)+ +(p.stats[leader]>=55);
 p.alignment=p.temper>=4?'sun':p.temper<=-4?'moon':'neutral';
 return p
}
export function read(raw){
 if(!raw)return fresh();
 const s=JSON.parse(raw);
 if(s.v!==1||!s.team.includes(s.current)||!s.team.every(i=>s.pets.some(p=>p.uid===i))||s.pets.some(p=>!skills.every(k=>Number.isFinite(p.stats[k]))||!/^#[0-9a-f]{6}$/i.test(p.color)||!/^#[0-9a-f]{6}$/i.test(p.accent)))throw Error('Unreadable save');
 for(const p of s.pets)evolve(p);return s;
}
export const pet=(s,id=s.current)=>s.pets.find(p=>p.uid===id);
export const day=s=>1+Math.floor(s.seconds/480);
export function tick(s,dt){
 const before=s.seconds;s.seconds+=dt;
 if(Math.floor(before/50)<Math.floor(s.seconds/50))s.fruit=Math.min(99,s.fruit+1);
 for(let i of s.team){const p=pet(s,i);if(p.born)p.food=clamp(p.food-dt*.061)}
}
function gain(p,skill,n,bond,temper){
 const prev=p.stats[skill];
 p.stats[skill]=clamp(prev+n,0,99);p.last=skill;
 p.bond=clamp(p.bond+bond);p.temper=clamp(p.temper+temper,-10,10);
 evolve(p);return p.stats[skill]-prev
}
export function care(s,p,action){
 if(action==='hatch'&&!p.born){p.born=true;return 'Welcome, '+p.name+'!'}
 if(!p.born)return;
 switch(action){
 case 'pet':p.bond=clamp(p.bond+(p.alignment==='sun'?9:6));p.temper=clamp(p.temper+1,-10,10);evolve(p);return p.name+' feels loved';
 case 'feed':
   if(s.fruit<1||p.food>=99.5)return;
   s.fruit--;p.food=clamp(p.food+32);return 'Stamina +'+gain(p,'stamina',4,4,1);
 case 'swim':p.food=clamp(p.food-3);return 'Swim +'+gain(p,'swim',6,2,-1);
 case 'fetch':p.food=clamp(p.food-4);return 'Run +'+gain(p,'run',6,3,-1);
 }
}
export function discover(s,i){
 const a=animals[i];if(!a)return;
 const isNew=!(a.id in s.friends);
 s.friends[a.id]=(s.friends[a.id]||0)+1;
 return isNew
}
export function teach(s,p,i){
 const a=animals[i];if(!a||!p.born||!(a.id in s.friends))return;
 if(s.friends[a.id])s.friends[a.id]--;else if(s.fruit>0)s.fruit--;else return;
 p.parts[a.slot]=a.id;p.food=clamp(p.food-3);p.lessons++;
 const amount=gain(p,a.skill,(p.talent===a.skill?15:12),3,-1);
 return upper(a.skill)+' +'+amount+'  ·  '+a.label;
}
export function award(s,p,id,rank,time){
 if(rank<1||rank>4||!p.born||!(time>0))return;
 const stars=[0,6,4,3,2][rank]+id;
 s.stars+=stars;p.races++;p.wins+=+(rank===1);
 p.food=clamp(p.food-8);p.best[id]=Math.min(p.best[id]||Infinity,time);
 gain(p,['run','swim','fly'][id],3,4,-2);
 if(rank===1&&!s.won.includes(id))s.won.push(id);
 const items=[prizes[id],rank<=3&&'bow',rank===1&&'crown'].filter(k=>k&&!s.hats.includes(k));
 s.hats.push(...items);
 return {stars,items};
}
export const ready=p=>p.born&&p.bond>=20&&p.stage>0;
export function relatives(a,b){return a.uid===b.uid||a.parents.includes(b.uid)||b.parents.includes(a.uid)||a.parents.some(i=>b.parents.includes(i))}
export function breed(s,a,b,rng=Math.random){
 if(!ready(a)||!ready(b)||relatives(a,b)||s.stars<2||s.pets.length>=32)return;
 const pick=arr=>arr[Math.floor(rng()*arr.length)];
 let colors=[pick(a.colors),pick(b.colors)],marks=[pick(a.marks),pick(b.marks)];
 if(rng()<.13)colors[1]=Math.floor(rng()*6);
 if(rng()<.1)marks[1]=pick(['stars','heart']);
 const child=createPet(s.uid++,colors,marks,pick([a.talent,b.talent]),[a.uid,b.uid]);
 for(const skill of skills)child.stats[skill]+=Math.floor((a.stats[skill]+b.stats[skill])/20);
 s.stars-=2;s.pets.push(child);invite(s,child);return child
}
export function invite(s,p){
 if(!s.team.includes(p.uid)){
   if(s.team.length===5)s.team.splice(s.team.indexOf(s.current),1,p.uid);
   else s.team.push(p.uid);
 }
 s.current=p.uid;
}
export function adopt(s){
 if(s.stars<5||s.pets.length>=32)return;
 const c=2+(s.uid-2)%4;
 const p=createPet(s.uid++,[c,c],['stars','plain'],skills[c%5]);
 s.pets.push(p);invite(s,p);s.stars-=5;return p;
}
