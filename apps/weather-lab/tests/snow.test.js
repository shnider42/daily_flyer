'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../public/snow.js');
const start=Date.UTC(2026,11,23,19);
const ids=['ecmwf_ifs','ncep_gfs_global','icon_global'];
function fixture(){
  const time=Array.from({length:52},(_,i)=>start/1000+3600*(i-1));
  const d={latitude:42.36,longitude:-71,hourly_units:{time:'unixtime'},hourly:{time}};
  for(const [k,id] of ids.entries()){
    const name='snowfall_'+id;
    d.hourly_units[name]='cm';
    d.hourly[name]=time.map((_,i)=>i<2||i>=50?100:k+1);
  }
  return d;
}
test('snowfall includes only whole forecast intervals ending after the requested start',()=>{
  const d=fixture();
  assert.deepEqual(S.totals(d,start,12),{values:[12,24,36],median:24});
  assert.equal(S.totals(d,start,24).median,48);
  assert.equal(S.totals(d,start,48).median,96);
  d.hourly.time[13]+=1;
  assert.equal(S.totals(d,start,12).median,null);
});
test('partial model hours and wrong units cannot be filled in as zero snowfall',()=>{
  const d=fixture();
  d.hourly.snowfall_ecmwf_ifs[17]=null;
  assert.equal(S.totals(d,start,12).median,24);
  assert.deepEqual(S.totals(d,start,24),{values:[null,48,72],median:60});
  d.hourly_units.snowfall_icon_global='inch';
  assert.equal(S.totals(d,start,24).median,null);
  assert.throws(()=>S.parse([d],[{lat:42,lon:2}],start));
  for(const id of ids)d.hourly['snowfall_'+id].fill(0);
  assert.equal(S.totals(d,start,24).median,0);
});
test('model totals are computed before the median',()=>{
  const d=fixture();
  ids.forEach((id,i)=>{
    d.hourly['snowfall_'+id].fill(0);
    d.hourly['snowfall_'+id][i+2]=2.54;
  });
  const result=S.parse([d],[{lat:42.36,lon:-71}],start);
  assert.equal(result[0][12].median,2.54);
  assert.equal(S.amount(2.54,'F'),'1');
  assert.equal(S.amount(2.54,'C'),'2.5');
  assert.equal(S.amount(.01,'C'),'&lt;0.1');
  assert.equal(S.amount(null,'F'),'—');
  assert.equal(S.amount(0,'F'),'0');
});
test('map sample request stays bounded and spans the visible region',()=>{
  const map={getSize:()=>({x:900,y:450}),containerPointToLatLng:([x,y])=>({lat:60-y/100,lng:178+x/100})};
  const points=S.grid(map);
  assert.equal(points.length,15);
  assert.ok(points.every(p=>p.lon>=-180&&p.lon<=180));
  const params=new URL(S.query(points)).searchParams;
  assert.equal(params.get('latitude').split(',').length,15);
  assert.equal(params.get('hourly'),'snowfall');
  assert.equal(params.get('models').split(',').length,3);
  map.getSize=()=>({x:350,y:380});
  assert.equal(S.grid(map).length,9);
  map.getSize=()=>({x:270,y:305});
  map.containerPointToLatLng=([x,y])=>({lat:y/100,lng:x/100});
  assert.deepEqual(S.grid(map).slice(0,3).map(p=>p.lng),[.78,1.35,1.92]);
});
