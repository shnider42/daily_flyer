'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const Meeting=require('../public/meeting.js')
test('race format rules protect timing, support all circuits and leave the casual default open',()=>{
  for(const track of ['spa','laguna','mugello','suzuka','lemans','canyon','foundry','isleman']){
    const calendar=Meeting.calendar(track)
    assert.equal(calendar[0],track)
    assert.equal(calendar.length,3)
    assert.equal(new Set(calendar).size,3)
  }
  const race={series:'stock',track:'spa',laps:1,level:'hardcore',footStart:true}
  assert.deepEqual(Meeting.rules(race),{rules:'casual',event:'standard',laps:1,level:'hardcore',activities:true,footStart:true})
  for(const event of ['standard','endurance','championship']){
    const o=Meeting.rules({...race,rules:'competitive',event,activities:true})
    assert.equal(o.level,'medium')
    assert.equal(o.footStart,false)
    assert.equal(o.activities,false)
    assert.equal(o.event,event)
  }
  assert.equal(Meeting.rules({...race,event:'escape'}).event,'standard')
  assert.equal(Meeting.rules({...race,rules:'competitive',event:'junkyard'}).event,'standard')
  assert.equal(Meeting.rules({...race,activities:false}).footStart,false)
  const chaos={...race,series:'chaos',activities:false,rules:'competitive',laps:10}
  assert.equal(Meeting.rules({...chaos,event:'championship'}).event,'standard')
  assert.deepEqual(Meeting.rules({...chaos,event:'escape'}),{event:'escape',rules:'chaos',laps:1,level:'hardcore',activities:true,footStart:false})
  assert.equal(Meeting.rules({...chaos,event:'endurance'}).laps,10)
  assert.equal(Meeting.rules({event:'endurance'}).laps,3)
})
test('cup standings only award the top ten classified results',()=>{
  assert.deepEqual(Array.from({length:12},(_,i)=>Meeting.points(i+1,true)),[25,18,15,12,10,8,6,4,2,1,0,0])
  assert.equal(Meeting.points(1,false),0)
})
