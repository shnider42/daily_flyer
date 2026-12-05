import test from 'node:test';
import assert from 'node:assert/strict';
import {createImpactPlan} from '../public/impact-audio.mjs';

const response = (material,outcome,extra={}) => ({material,outcome,strength:.6,ring:.65,debris:.6,impulse:.5,remainingIntegrity:.8,...extra});
const ringEnergy = plan => plan.layers.filter(l=>l.role==='ring').reduce((sum,l)=>sum+l.gain*l.gain*l.duration,0);
const maximumGain = plan => Math.max(...plan.layers.map(l=>l.gain));

test('a steel plink, dent and perforation have different contacts and damaged resonance',()=>{
  const plink=createImpactPlan('steel',{response:response('steel','plink',{strength:.03,ring:1})});
  const dent=createImpactPlan('steel',{response:response('steel','dent',{strength:.5,ring:.9})});
  const punched=createImpactPlan('steel',{response:response('steel','perforate',{strength:.95,ring:.15,perforated:true})});
  assert.ok(maximumGain(plink)<maximumGain(dent)&&maximumGain(dent)<maximumGain(punched));
  assert.ok(!plink.layers.some(l=>l.role==='rupture'));
  assert.ok(punched.layers.some(l=>l.role==='rupture')&&punched.layers.some(l=>l.role==='debris'));
  assert.ok(ringEnergy(punched)<ringEnergy(dent)*.02,'punched plate must not keep a pristine long bell');
  assert.ok(punched.duration<dent.duration*.5);
});

test('plate thickness, grade and surviving resonance affect modes without inventing a contact',()=>{
  const thin=createImpactPlan('steel',{response:response('steel','dent',{thicknessMm:3,grade:'mild'})});
  const thick=createImpactPlan('steel',{response:response('steel','dent',{thicknessMm:16,grade:'hardened'})});
  assert.ok(thick.layers.find(l=>l.role==='ring').frequency>thin.layers.find(l=>l.role==='ring').frequency);
  const damaged=createImpactPlan('steel',{response:response('steel','dent',{ring:.1})});
  assert.ok(ringEnergy(damaged)<ringEnergy(thin)*.05);
  const unexcited=createImpactPlan('steel',{response:response('steel','dent',{ring:0})});
  assert.equal(unexcited.layers.filter(l=>l.role==='ring').length,0);
  assert.ok(unexcited.layers.some(l=>l.role==='contact'));
});

test('new target materials use different temporal and spectral structures beyond their gain',()=>{
  const cases=[['paper','tear'],['cardboard','tear'],['tin','split'],['glass','shatter'],['ceramic','shatter'],['wood','split'],['concrete','shatter'],['water','burst']];
  const identities=cases.map(([material,outcome])=>{
    const plan=createImpactPlan(material,{response:response(material,outcome)});
    return JSON.stringify(plan.layers.map(({gain,...layer})=>layer));
  });
  assert.equal(new Set(identities).size,cases.length);
  const leak=createImpactPlan('water',{response:response('water','leak',{strength:.15,debris:.1})});
  const burst=createImpactPlan('water',{response:response('water','burst',{strength:.9,debris:.9})});
  assert.ok(maximumGain(burst)>maximumGain(leak)*2);
  assert.ok(burst.layers.some(l=>l.role==='splash')&&!leak.layers.some(l=>l.role==='splash'));
  const crack=createImpactPlan('glass',{response:response('glass','crack')});
  assert.ok(!crack.layers.some(l=>l.role==='debris'),'a crack cannot imply a whole bottle shattering');
});

test('passage through an existing hole and exhausted motion have no impact sound',()=>{
  assert.equal(createImpactPlan('steel',{response:response('steel','pass-through')}),null);
  assert.equal(createImpactPlan('steel',{response:response('steel','thud',{strength:0})}),null);
  assert.equal(createImpactPlan('water',{response:response('water','burst',{strength:0})}),null);
  assert.ok(createImpactPlan('steel').layers.length>0,'legacy impact calls remain audible');
  assert.equal(createImpactPlan('metal').material,'steel');
  assert.equal(createImpactPlan('bottles').material,'glass');
});

test('all material outcomes remain bounded under extremes and malformed controls',()=>{
  const cases={paper:['puncture','tear'],cardboard:['puncture','tear'],steel:['plink','dent','perforate'],tin:['plink','dent','perforate','split'],glass:['crack','shatter'],ceramic:['chip','crack','shatter'],wood:['thud','chip','perforate','split'],concrete:['thud','chip','crack','shatter'],water:['thud','leak','burst'],earth:['thud']};
  for(const [material,list] of Object.entries(cases))for(const outcome of list)for(const strength of [.0001,.2,1,100,NaN]){
    const p=createImpactPlan(material,{response:response(material,outcome,{strength,ring:100,debris:100,thicknessMm:Infinity,impulse:100}),variation:-123});
    assert.ok(p.layers.length>=1&&p.layers.length<=10,`${material}/${outcome}: voice budget`);
    assert.ok(Number.isFinite(p.duration)&&p.duration>0&&p.duration<1.1);
    for(const layer of p.layers){
      for(const name of ['at','duration','gain','frequency'])assert.ok(Number.isFinite(layer[name]),`${material}/${outcome}: ${name}`);
      assert.ok(layer.gain>0&&layer.gain<=.48&&layer.at>=0&&layer.duration>=.006);
      assert.ok(layer.frequency>=20&&layer.frequency<10000);
    }
  }
});

test('variations are deterministic and never mutate the resolved damage response',()=>{
  const contact=Object.freeze(response('steel','perforate',{perforated:true,grade:'mild',thicknessMm:3}));
  const before=JSON.stringify(contact),a=createImpactPlan('steel',{response:contact,variation:2}),b=createImpactPlan('steel',{response:contact,variation:2});
  assert.deepEqual(a,b);assert.equal(JSON.stringify(contact),before);
  assert.notDeepEqual(a.layers,createImpactPlan('steel',{response:contact,variation:3}).layers);
  assert.equal(a.outcome,'perforate');assert.equal(a.perforated,true);
});
