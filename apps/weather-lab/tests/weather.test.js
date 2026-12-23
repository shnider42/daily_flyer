'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const WX = require('../public/weather.js');

test('medians and conversions preserve missing values and distinguish errors from temperatures',()=>{
  assert.equal(WX.median([0,null,2,18,5]),3.5);
  assert.equal(WX.median([null,undefined]),null);
  assert.equal(WX.convert(32,'lo','C'),0);
  assert.equal(WX.convert(9,'hi','C',true),5);
  assert.equal(WX.convert(1,'precip','C'),25.4);
  assert.equal(WX.convert(null,'precip','C'),null);
});
test('score only exact targets and finite observations, separated by lead and by replay',()=>{
  const archive={issued:{
    '2026-12-31':{at:'2026-12-31T15:00Z',targets:{'2027-01-01':{median:{hi:42},x:{hi:50}},'2027-01-02':{median:{hi:32}}}},
    '2027-01-01':{at:'2027-01-01T15:00Z',targets:{'2027-01-02':{median:{hi:39}}}},
    '2027-01-02':{at:'2027-01-02T15:00Z',targets:{'2027-01-03':{median:{hi:44}}}}},
    observed:{'2027-01-01':{hi:40},'2027-01-02':{hi:42},'2027-01-04':{hi:60}},
    replay:{'2027-01-01':{median:{hi:40}}}};
  const daily=WX.rows(archive,false,1);
  assert.equal(daily.length,3);
  assert.deepEqual(WX.scores(daily,'hi'),[
    {model:'median',n:2,mae:2.5,bias:-.5},{model:'x',n:1,mae:10,bias:10}
  ]);
  assert.equal(WX.scores(WX.rows(archive,false,2),'hi')[0].mae,10);
  assert.equal(WX.scores(WX.rows(archive,true,1),'hi')[0].mae,0);
  assert.deepEqual(WX.scores(daily,'precip'),[]);
});
test('international days use only complete temperatures, with per-field coverage',()=>{
  const start='2026-12-24',daily={time:[start]},daily_units={};
  for(const id of ['a','b','c'])for(const [field,value,unit] of [
    ['temperature_2m_max',id==='a'?40:44,'°F'],['temperature_2m_min',id==='b'?null:32,'°F'],
    ['precipitation_sum',id==='a'?0:null,'inch'],['weather_code',3,'wmo code']
  ]) {
    daily[field+'_'+id]=[value];
    daily_units[field+'_'+id]=unit;
  }
  const e=WX.globalDays({daily,daily_units},['a','b','c'],start)[start];
  assert.equal(e.median.hi,42); assert.equal(e.median.precip,0); assert.equal(e.median.pop,null);
  assert.equal(WX.condition(e),'Overcast');
  assert.deepEqual(Object.keys(e.models),['a','c']);
});
test('station metadata and public records agree',()=>{
  const {cities,models}=require('../public/data/index.json');
  assert.ok(cities.length >= 19);
  const kc=cities.find(c=>c.id==='MCI');
  assert.equal(kc.station,'KMCI');
  assert.equal(kc.tz,'America/Chicago');
  assert.equal(new Set(cities.map(c=>c.id)).size,cities.length);
  let complete=0;
  for(const city of cities){
    const a=require('../public/data/'+city.id+'.json');
    if(city.days)complete++;
    for(const [origin, batch] of Object.entries(a.issued)){
      assert.equal(WX.dayAt(city.tz,new Date(batch.at)),origin);
      for(const [target,entries] of Object.entries(batch.targets)){
        assert.ok(target>origin&&target<=WX.offset(origin,6));
        const {median,adaptive,...src}=entries;
        if(adaptive) {
          assert.ok(Object.keys(adaptive).length);
          for(const [k,value] of Object.entries(adaptive)) {
            assert.ok(['hi','lo','precip'].includes(k)&&Number.isFinite(value));
            const values=Object.values(src).map(row=>row[k]).filter(Number.isFinite);
            assert.ok(value>=Math.min(...values)-0.0001 && value<=Math.max(...values)+0.0001);
          }
        }
        assert.ok(Object.keys(src).every(id=>models[id]));
        for(const k of ['hi','lo','precip']){
          const value=WX.median(Object.values(src).map(row=>row[k]));
          if(value!==null) assert.ok(Math.abs(value-median[k])<0.0001);
        }
      }
    }
  }
  assert.ok(complete>0);
});
