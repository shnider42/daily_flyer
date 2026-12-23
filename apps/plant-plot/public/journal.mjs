import {addDays,latestVisit,plan} from './plan.mjs';
export const tasks={Mowing:7,Watering:3,Pruning:30,Planting:14,Cleanup:14,Weeding:10,Other:7};
export function day(timeZone){
  return new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
export const id=()=>crypto.randomUUID();
export const blank=()=>({version:1,plots:[],caught:null});
export function samples(){
  const today=day('America/New_York');
  const plots=[
    ['Riverside garden','Cambridge',42.3667,-71.1155,'Pruning',-2,'Trimmed the hedge along the footpath. Check the new shoots on the next visit.'],
    ['Fenway beds','Fenway',42.3421,-71.0965,'Cleanup',0,'Cleared the path. Bring a second bag for the lower beds.'],
    ['Commonwealth lawn','Back Bay',42.3504,-71.0806,'Mowing',1,'Cut the upper lawn. Check whether the low corner is still wet.'],
    ['Oak courtyard','Brookline',42.3428,-71.126,'Watering',2,'Checked the containers under the covered entry.'],
    ['Harbor planters','Waterfront',42.3615,-71.0504,'Planting',4,'Replaced mulch in the planters along the walk.'],
    ['Beacon Hill terrace','Beacon Hill',42.3596,-71.0683,'Weeding',6,'Cleared the raised beds near the steps.'],
    ['Kendall green','Kendall Square',42.366,-71.0866,'Cleanup',9,'Swept the paved area and picked up branches.']
  ].map(([name,area,lat,lon,task,offset,notes],i)=>{
    const interval=tasks[task],anchor=addDays(today,offset);
    const visits=[0,1].map(j=>({id:id(),task,date:addDays(anchor,-interval*(1+j)),notes:j?'Routine maintenance.':notes,logged:Date.now()-(i+1+j*14)*864e5}));
    return {id:id(),name,area,task,lat,lon,interval,anchor,visits,zone:'America/New_York'};
  });
  return {...blank(),plots};
}
export function evaluate(plot,weather,today=day(weather?.timezone||plot.zone||undefined)){
  const info=plan(plot,weather,today);
  const target=plot.override||info.due;
  const state=target<today?'late':target===today||info.suggested===today?'now':'soon';
  return {...plot,...info,today,target,state,last:latestVisit(plot,today)};
}
export function ordered(rows){
  return [...rows].sort((a,b)=>a.target.localeCompare(b.target)||a.suggested.localeCompare(b.suggested)||a.name.localeCompare(b.name));
}
export function logVisit(plot,visit,caught){
  const last=latestVisit(plot);
  const newest=visit.task===plot.task&&(!last||visit.date>=last.date);
  const reference=caught?.plans.find(r=>r.id===plot.id&&r.task===visit.task);
  // Freeze the estimate seen at check-in exactly once for the next matching visit.
  if(newest&&reference&&reference.asOf<=visit.date&&reference.basis==='Weather'
      &&!plot.visits.some(v=>v.task===visit.task&&v.logged>caught.at&&v.date>=reference.asOf)){
    visit={...visit,expected:reference.date};
  }
  return {...plot,visits:[visit,...plot.visits],override:newest?undefined:plot.override};
}
export function compared(v){
  const diff=(Date.parse(v.date)-Date.parse(v.expected))/864e5;
  if(!diff)return 'Completed on the suggested date';
  return Math.abs(diff)+' day'+(Math.abs(diff)===1?'':'s')+(diff<0?' before':' after')+' the check-in estimate';
}
export function snapshot(rows,at=Date.now()){
  return {at,plans:rows.map(r=>({id:r.id,target:r.target,date:r.suggested,state:r.state,asOf:r.today,task:r.task,basis:r.basis}))};
}
export function changes(rows,caught){
  return rows.flatMap(row=>{
    const past=caught?.plans.find(p=>p.id===row.id);
    if(!past)return [{row,type:caught?'Added plot':'First review'}];
    if(row.target!==past.target||row.suggested!==past.date)return [{row,type:'Return changed',past}];
    if(row.state!==past.state)return [{row,type:row.state==='late'?'Now overdue':'Due today',past}];
    return [];
  });
}
export function checkBackup(data){
  const text=(s,n)=>typeof s==='string'&&s.length<=n;
  const date=s=>text(s,10)&&/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&addDays(s,0)===s;
  const known=s=>Object.keys(tasks).includes(s);
  const ids=new Set();
  const validID=s=>text(s,64)&&/^[a-zA-Z0-9-]+$/.test(s);
  function unique(s){if(!validID(s)||ids.has(s))return false;ids.add(s);return true}
  const numeric=(x,limit)=>Number.isFinite(x)&&Math.abs(x)<=limit;
  function valid(p){
    if(p.zone){if(!text(p.zone,100))return false;day(p.zone)}
    return unique(p.id)&&text(p.name,80)&&p.name.trim()&&text(p.area,140)&&numeric(p.lat,85)&&numeric(p.lon,180)
      &&known(p.task)&&Number.isInteger(p.interval)&&p.interval>=1&&p.interval<=365&&date(p.anchor)
      &&(!p.override||date(p.override))&&Array.isArray(p.visits)
      &&p.visits.every(v=>unique(v.id)&&date(v.date)&&known(v.task)&&text(v.notes,1500)&&(v.expected==null||date(v.expected))&&numeric(v.logged,9e15));
  }
  const c=data?.caught;
  if(data?.version!==1||!Array.isArray(data.plots)||!data.plots.every(valid)
      ||c!=null&&(!numeric(c.at,9e15)||!Array.isArray(c.plans)||!c.plans.every(p=>validID(p.id)&&date(p.date)&&date(p.target)&&date(p.asOf)&&known(p.task)&&['Manual','Weather','Schedule','Review'].includes(p.basis)&&['late','now','soon'].includes(p.state))))throw Error('Invalid backup');
  return data;
}
