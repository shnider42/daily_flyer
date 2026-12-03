import test from 'node:test';
import assert from 'node:assert/strict';
import {flightInstrumentState,FlightInstruments} from '../public/flight-instruments.mjs';
import {orientationFromEuler,integrateBodyRotation} from '../public/orientation.mjs';

const rad=degrees=>degrees*Math.PI/180;
const close=(actual,expected,epsilon=1e-7)=>assert.ok(Math.abs(actual-expected)<epsilon,`${actual} should be ${expected}`);

test('attitude is derived from the aircraft quaternion rather than stale Euler fields or the viewing angle',()=>{
  const state=flightInstrumentState({orientation:orientationFromEuler(rad(131),rad(15),rad(-30)),heading:0,pitch:0,roll:0,y:1500,verticalSpeed:8},{camera:'cockpit',lookX:2,lookY:1});
  close(state.pitchDegrees,15);close(state.bankDegrees,30);
  assert.equal(state.pitchText,'+15°');assert.equal(state.bankText,'R 30°');
  assert.ok(state.pitchOffset>0,'nose up moves the horizon below the fixed aircraft symbol');
  close(state.horizonRotation,-30);
  assert.equal(state.altitudeText,'1,500');
});

test('a named right-roll input lowers the right wing and sends the horizon counterclockwise',()=>{
  const orientation=integrateBodyRotation(orientationFromEuler(0,0,0),{roll:1},rad(45));
  const state=flightInstrumentState({orientation});
  close(state.pitchDegrees,0);close(state.bankDegrees,45);close(state.horizonRotation,-45);
  assert.equal(state.bankText,'R 45°');
  const left=flightInstrumentState({orientation:orientationFromEuler(0,0,rad(45))});
  assert.equal(left.bankText,'L 45°');close(left.horizonRotation,45);
});

test('inverted flight flips the horizon and keeps nose-up attitude separate from descent',()=>{
  const state=flightInstrumentState({orientation:orientationFromEuler(rad(-60),rad(20),Math.PI),verticalSpeed:-12.5,y:90});
  close(Math.abs(state.bankDegrees),180);close(state.pitchDegrees,20);
  assert.equal(state.bankText,'180°');assert.equal(state.pitchText,'+20°');
  assert.equal(state.verticalText,'−12.5');assert.equal(state.direction,'DESCENT');
  assert.equal(state.verticalSpeed,-12.5);
});

test('vertical flight does not falsely report level bank and never yields NaN',()=>{
  for(const pitch of[-90,90])for(const roll of[-80,0,120]){
    const state=flightInstrumentState({orientation:orientationFromEuler(rad(33),rad(pitch),rad(roll))});
    close(state.pitchDegrees,pitch,1e-5);assert.equal(state.bankDefined,false);assert.equal(state.bankText,'—');
    for(const key of['pitchDegrees','bankDegrees','horizonRotation','pitchOffset'])assert.ok(Number.isFinite(state[key]));
    assert.ok(Math.abs(state.pitchOffset)>160,'the visible horizon is off the dial at a vertical attitude');
  }
});

test('vertical speed uses measured climb/descent, including hover, stalls and ground contact',()=>{
  assert.equal(flightInstrumentState({pitch:rad(30),speed:300,verticalSpeed:-4.2,vy:99}).verticalText,'−4.2');
  assert.equal(flightInstrumentState({pitch:0,speed:0,verticalSpeed:7.1,hover:true}).verticalText,'+7.1');
  assert.equal(flightInstrumentState({vy:-2.7}).verticalText,'−2.7');
  assert.equal(flightInstrumentState({verticalSpeed:5,onGround:true}).verticalText,'0.0');
});

test('aviation and metric units convert independently of ground clearance',()=>{
  const state=flightInstrumentState({y:1000,verticalSpeed:5},{units:'aviation'});
  assert.equal(state.altitudeText,'3,281');assert.equal(state.altitudeUnit,'FT');
  assert.equal(state.verticalText,'+980');assert.equal(state.verticalUnit,'FT/MIN');
  const metric=flightInstrumentState({y:1000,verticalSpeed:5},{units:'metric'});
  assert.equal(metric.altitudeText,'1,000');assert.equal(metric.verticalText,'+5.0');
  assert.match(metric.description,/above mean sea level/);
});

test('legacy snapshots, malformed preferences and unusable numbers produce finite readouts',()=>{
  const legacy=flightInstrumentState({pitch:rad(-8),roll:rad(17),y:-25,verticalSpeed:-.04});
  close(legacy.pitchDegrees,-8);assert.equal(legacy.bankText,'L 17°');assert.equal(legacy.altitudeText,'-25');
  assert.equal(legacy.verticalText,'0.0');assert.equal(legacy.direction,'LEVEL');
  for(const pose of[null,{}, {orientation:{x:NaN,y:Infinity,z:0,w:1},pitch:NaN,roll:Infinity,y:Infinity,verticalSpeed:NaN,vy:Infinity}]){
    const state=flightInstrumentState(pose);
    for(const key of['pitchDegrees','bankDegrees','verticalSpeed','altitude','horizonRotation','pitchOffset'])assert.ok(Number.isFinite(state[key]));
    assert.doesNotMatch(state.description,/NaN|Infinity/);
  }
});

function instrumentElement(){
  const nodes=new Map(),attributes=new Map();
  return {hidden:true,textContent:'',style:{setProperty(name,value){this[name]=value;}},classList:{add(){}},
    getAttribute:name=>attributes.get(name)??null,setAttribute:(name,value)=>attributes.set(name,value),
    querySelector(selector){if(!nodes.has(selector))nodes.set(selector,instrumentElement());return nodes.get(selector);}};
}

test('display respects independent attitude/VSI visibility, units and preference changes without replacing SVG',()=>{
  const container=instrumentElement(),display=new FlightInstruments(container),markup=container.innerHTML;
  display.update({pitch:rad(12),roll:rad(-23),verticalSpeed:4,y:700},{showAttitude:true,showVerticalSpeed:true},{camera:'chase'});
  assert.equal(container.hidden,false);
  assert.equal(container.querySelector('[data-attitude="pitch-value"]').textContent,'+12°');
  assert.equal(container.querySelector('[data-attitude="bank-value"]').textContent,'R 23°');
  display.update({y:700,verticalSpeed:-3},{showAttitude:false,showVerticalSpeed:true,units:'aviation',instrumentScale:300,instrumentOpacity:0});
  assert.equal(container.hidden,false);assert.equal(container.getAttribute('data-attitude-visible'),'false');
  assert.equal(container.querySelector('[data-attitude="vertical-value-unit"]').textContent,'FT/MIN');
  assert.equal(container.style['--attitude-scale'],1.4);assert.equal(container.style['--attitude-opacity'],.4);
  display.update({}, {showAttitude:true,showVerticalSpeed:false,showPitchLadder:false});
  assert.equal(container.getAttribute('data-vertical-visible'),'false');
  assert.equal(container.querySelector('[data-attitude="ladder"]').getAttribute('visibility'),'hidden');
  display.update({}, {showAttitude:false,showVerticalSpeed:false});assert.equal(container.hidden,true);
  display.update({}, {},{visible:false});assert.equal(container.hidden,true);
  display.update({}, {},{camera:'gunner'});assert.equal(container.hidden,true);
  assert.equal(container.innerHTML,markup,'frame updates must not reconstruct the SVG');
});
