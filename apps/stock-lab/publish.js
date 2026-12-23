'use strict';
const fs=require('node:fs');
const path=require('node:path');
require('./public/calendar.js');
require('./public/model.js');
require('./public/forward.js');
const file=path.join(__dirname,'public','forecasts.json');
const prior=JSON.parse(fs.readFileSync(file,'utf8'));
const snapshot=require('./public/closes.json');
const now=new Date();
const next=Forward.advance(prior,snapshot,now,process.argv.includes('--late-feed'));
const latest=snapshot.dates.at(-1);
if(latest!==MarketCalendar.latestClose(now))console.warn('Provider is behind the latest regular close. Check the published input date.');
if(next.batches.length>prior.batches.length){
  const cutoff=MarketCalendar.openTime(MarketCalendar.offset(next.batches.at(-1).origin,1));
  if(cutoff-now<60000)throw Error('Too close to next opening bell to publish a new forecast');
}
const data=JSON.stringify(next)+'\n';
if(data!==fs.readFileSync(file,'utf8')){
  fs.writeFileSync(file+'.next',data);
  fs.renameSync(file+'.next',file);
}
console.log('Last observation',latest,'· issued dates',next.batches.length,Forward.summarize(Forward.rows(next)));
