/** Temporarily serve this harness beside public/index.html, or use the runner.
 * It uses the production graph, with only context suspend/resume virtualized
 * for OfflineAudioContext. Tests render silently; real-context QA uses mute. */
import {RangeAudio,RecordedSampleBank,createOutputStage,createNoiseBuffer,scheduleAudioPlan} from './audio.mjs';
import {createShotPlan} from './audio-profiles.mjs';
import {RANGE_ACOUSTICS} from './audio-environments.mjs';
import {WEAPONS,getWeapon} from './content.mjs';
import {resolveTargetImpact,createTargetDamage} from './target-response.mjs';

const RATE=24000,results=[];
let busy=false;
const assert=(value,message)=>{if(!value)throw Error(message);};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const summary=()=>({busy,checks:results.map(row=>({...row})),passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass).length});
function metrics(buffer,from=0,to=buffer.duration){
  let peak=0,sum=0,count=0,finite=true;
  for(let c=0;c<buffer.numberOfChannels;c++){
    const data=buffer.getChannelData(c),start=Math.floor(from*buffer.sampleRate),end=Math.min(data.length,Math.ceil(to*buffer.sampleRate));
    for(let i=start;i<end;i++){const v=data[i];if(!Number.isFinite(v))finite=false;peak=Math.max(peak,Math.abs(v));sum+=v*v;count++;}
  }
  return {peak,rms:Math.sqrt(sum/Math.max(1,count)),finite};
}
function difference(a,b,from=0,to=a.duration){
  let sum=0,count=0;
  for(let c=0;c<a.numberOfChannels;c++){const x=a.getChannelData(c),y=b.getChannelData(c);for(let i=Math.floor(from*a.sampleRate);i<Math.min(x.length,y.length,Math.ceil(to*a.sampleRate));i++){sum+=(x[i]-y[i])**2;count++;}}
  return Math.sqrt(sum/Math.max(1,count));
}
async function render(settings,schedule,{seconds=2.7,listener={x:0,y:1.65,z:3.5,yaw:0},atTime,timeline=[],sampleBank}={}){
  const native=new OfflineAudioContext(2,Math.ceil(seconds*RATE),RATE);let state='suspended';
  const context=new Proxy(native,{get(target,key){if(key==='state')return state;if(key==='resume')return async()=>{state='running';};if(key==='suspend')return async()=>{state='suspended';};if(key==='close')return async()=>{state='closed';};const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;}});
  const bank=sampleBank?{get snapshot(){return sampleBank.snapshot;},getLayer:(...args)=>sampleBank.getLayer(...args),load:()=>Promise.resolve(sampleBank.snapshot),dispose(){}}:null;
  const audio=new RangeAudio({volume:1,ambienceVolume:0,ambientVolume:0,reverbVolume:.35,...settings},{contextFactory:()=>context,sampleBank:bank});
  try{
    assert(await audio.unlock(),'offline audio graph did not initialize');
    audio.setListener?.(listener);
    await schedule(audio,context);
    const errors=[],changes=[...(atTime?[atTime]:[]),...timeline].map(step=>native.suspend(step.at).then(async()=>{try{await step.change(audio);}catch(error){errors.push(error);}finally{await native.resume();}}).catch(error=>errors.push(error)));
    const buffer=await native.startRendering();await Promise.all(changes);if(errors.length)throw errors[0];
    return {buffer,metrics:metrics(buffer),snapshot:audio.snapshot};
  }finally{audio.dispose();}
}
async function check(name,work){
  const row={name,pass:false};
  try{row.evidence=await work();row.pass=true;}catch(error){row.error=error?.stack||String(error);}
  results.push(row);
  const li=document.createElement('li');li.dataset.pass=String(row.pass);const strong=document.createElement('strong');strong.textContent=`${row.pass?'PASS':'FAIL'} · ${name}`;const detail=document.createElement('small');detail.textContent=row.pass?JSON.stringify(row.evidence,null,2):row.error;li.append(strong,detail);document.getElementById('results')?.append(li);
  document.getElementById('summary').textContent=`${summary().passed} passed; ${summary().failed} failed.`;
}

export async function runAcousticChecks(){
  if(busy)return summary();busy=true;results.length=0;document.getElementById('results')?.replaceChildren();controlsDisabled(true);
  // Resume the real context while the Run click still has user activation.
  const runtime=new RangeAudio({volume:.001,ambienceVolume:0,ambientVolume:1}),runtimeUnlocked=runtime.unlock();
  let recordedBank;
  try{
    await check(`All ${WEAPONS.length} authored reports render through the full graph with finite output and headroom`,async()=>{
      const rows=[];
      for(const weapon of WEAPONS){
        const r=await render({},audio=>assert(audio.shot(weapon),`no event for ${weapon.id}`),{seconds:4.3});
        assert(r.metrics.finite&&r.metrics.rms>1e-6,`${weapon.id}: silent or non-finite output`);
        assert(r.metrics.peak<.951,`${weapon.id}: output ceiling ${r.metrics.peak}`);
        assert(metrics(r.buffer,4).peak<.0001,`${weapon.id}: tail exceeded the authored source plus 2.65s landscape response`);
        rows.push({weapon:weapon.id,...r.metrics});
      }
      return rows;
    });
    await check('Every bundled recording decodes and mapped firearms produce recorded output',async()=>{
      const {AUDIO_SAMPLE_MANIFEST,WEAPON_SAMPLE_MAP}=await import('./audio-samples.mjs');
      const bank=recordedBank=new RecordedSampleBank(AUDIO_SAMPLE_MANIFEST,WEAPON_SAMPLE_MAP);
      {
        const loaded=await bank.load(new OfflineAudioContext(2,RATE*3,RATE));
        assert(loaded.total>0&&loaded.loaded===loaded.total&&loaded.failed===0,`asset load failed: ${JSON.stringify(loaded)}`);
        const rows=[];
        for(const weapon of WEAPONS){
          const r=await render({},audio=>audio.shot(weapon),{sampleBank:bank,seconds:3.5});
          const mapped=Boolean(WEAPON_SAMPLE_MAP[weapon.id]?.shot);
          assert(r.metrics.finite&&r.metrics.rms>1e-6&&r.metrics.peak<.951,`${weapon.id}: invalid hybrid output`);
          assert(r.snapshot.playedRecorded===(mapped?1:0),`${weapon.id}: wrong recorded/fallback route`);
          rows.push({weapon:weapon.id,mapped,...r.metrics});
        }
        // Compare the live recorded/authored routes at one identical mix. Broad
        // relative floors catch a firearm collapsing toward the BB report while
        // leaving room to tune envelopes without pinning exact PCM samples.
        const bb=rows.find(row=>row.weapon==='red-ryder'),presence=[];
        for(const [id,minPeakRatio,minRmsRatio]of [['akm',6,9],['mp5',4,5]]){
          const row=rows.find(row=>row.weapon===id),peakRatio=row.peak/bb.peak,rmsRatio=row.rms/bb.rms;
          assert(peakRatio>minPeakRatio&&rmsRatio>minRmsRatio,`${id}: report lacks separation from BB ${JSON.stringify({peakRatio,rmsRatio})}`);
          presence.push({weapon:id,peakRatio,rmsRatio});
        }
        return {loaded,rows,presence};
      }
    });
    await check('Unprotected rimfire cracks are substantial and heavy reports carry greater sustained energy',async()=>{
      assert(recordedBank?.snapshot.loaded===recordedBank?.snapshot.total,'recordings must decode before strength comparisons');
      const rows=[];
      for(const id of ['red-ryder','ruger-1022','cz457','glock17','barrett','boys','brown-bess']){
        const r=await render({dynamicRange:'wide'},audio=>audio.shot(getWeapon(id)),{sampleBank:recordedBank,seconds:3.5});
        rows.push({weapon:id,...r.metrics,bodyRms:metrics(r.buffer,.08,.7).rms});
      }
      const byId=Object.fromEntries(rows.map(row=>[row.weapon,row])),bb=byId['red-ryder'];
      for(const id of ['ruger-1022','cz457']){
        assert(byId[id].peak>bb.peak*6&&byId[id].rms>bb.rms*4,`${id}: rimfire collapsed toward BB loudness`);
        assert(byId[id].peak>.14,`${id}: unprotected crack lacks level ${byId[id].peak}`);
      }
      for(const id of ['barrett','boys','brown-bess']){
        assert(byId[id].rms>byId['ruger-1022'].rms*3,`${id}: heavy report lacks sustained weight`);
        assert(byId[id].bodyRms>byId['ruger-1022'].bodyRms*3,`${id}: low body is too short or weak`);
      }
      assert(rows.every(row=>row.finite&&row.peak<.951),'strength mix exceeds bounded output');
      return {conditions:'Full master, Wide mode, same covered listener, recorded reports when available; relative PCM levels are not real-world SPL.',rows};
    });
    await check('Default covered-line rifle mix has audible canopy reflections and distinct late landscape returns',async()=>{
      assert(recordedBank?.snapshot.loaded===recordedBank?.snapshot.total,'recordings must decode before default-mix comparisons');
      const rows=[],lateBuffers=[];
      for(const id of ['boys','barrett','trg42','mosin','fal']){
        const fire=audio=>assert(audio.shot(getWeapon(id)),`missing ${id}`),options={sampleBank:recordedBank,seconds:4.3};
        const dry=await render({volume:.65,dynamicRange:'standard',reverbVolume:0},fire,options),wet=await render({volume:.65,dynamicRange:'standard',reverbVolume:.35},fire,options);
        const canopyDifference=difference(dry.buffer,wet.buffer,.015,.12),dryLate=metrics(dry.buffer,.85,2.3),late=metrics(wet.buffer,.85,2.3);
        assert(wet.snapshot.environment.kind==='covered-line'&&wet.snapshot.lastShotReflections.landscapeMix>=.7,'default roof suppresses the outdoor return');
        assert(canopyDifference>1e-5,`${id}: early canopy response is inaudible in the default mix`);
        assert(late.rms>Math.max(1e-5,dryLate.rms*3),`${id}: default distant return lacks energy ${JSON.stringify({late,dryLate})}`);
        assert(wet.metrics.finite&&wet.metrics.peak<.951&&metrics(wet.buffer,4).peak<1e-5,`${id}: return exceeded headroom or tail budget`);
        rows.push({weapon:id,canopyDifference,dryLateRms:dryLate.rms,lateRms:late.rms,returns:[metrics(wet.buffer,.18,.4).rms,metrics(wet.buffer,.45,.85).rms,metrics(wet.buffer,.9,1.5).rms,metrics(wet.buffer,1.5,2.3).rms],sends:wet.snapshot.lastShotReflections,...wet.metrics});lateBuffers.push(wet.buffer);
      }
      for(let i=0;i<lateBuffers.length;i++)for(let j=i+1;j<lateBuffers.length;j++)assert(difference(lateBuffers[i],lateBuffers[j],.4,2.3)>1e-5,`${rows[i].weapon}/${rows[j].weapon}: identical rolling return`);
      return {conditions:'Saved-default .35 reverb, Standard dynamics, .65 master, covered spawn; credited recordings where mapped, authored otherwise.',rows};
    });
    await check('Long rifle returns remain inside hearing protection, mute and pause controls',async()=>{
      const schedule=worn=>audio=>{audio.setHearingProtection(worn,{immediate:true});assert(audio.shot(getWeapon('barrett')),'missing report');};
      const settings={volume:.65,dynamicRange:'standard',reverbVolume:.35},options={sampleBank:recordedBank,seconds:4.3};
      const open=await render(settings,schedule(false),options),protectedMix=await render(settings,schedule(true),options),tail=metrics(open.buffer,.8,2.4).rms,protectedTail=metrics(protectedMix.buffer,.8,2.4).rms;
      assert(tail>1e-5&&protectedTail>0&&protectedTail<tail*.35,`long outdoor return bypasses hearing protection ${JSON.stringify({tail,protectedTail})}`);
      const silenced=[];
      for(const [name,change]of [['master',audio=>audio.updateSettings({volume:0})],['shot bus',audio=>audio.updateSettings({shotVolume:0})],['pause/resume',async audio=>{audio.setActive(false);audio.setActive(true);await audio.unlock();}]]){
        const r=await render(settings,schedule(false),{...options,atTime:{at:.4,change}}),after=metrics(r.buffer,.7,4.3);
        assert(after.peak<1e-7,`${name} retained future landscape returns ${after.peak}`);assert(r.snapshot.playedShots===1,`${name} replayed the report`);silenced.push({name,...after});
      }
      return {openTailRms:tail,protectedTailRms:protectedTail,ratio:protectedTail/tail,silenced};
    });
    await check('AKM and MP5 cadence remains bounded while their shared outdoor tails outlast each burst',async()=>{
      const rows=[];
      for(const id of ['akm','mp5']){
        const weapon=getWeapon(id),count=24,lastAt=.1+(count-1)*weapon.interval;let maximumSources=0,maximumVoices=0;
        const timeline=Array.from({length:count},(_,index)=>({at:.1+index*weapon.interval,change:audio=>{assert(audio.shot(weapon),`${id}: dropped local shot`);maximumSources=Math.max(maximumSources,audio.snapshot.sources);maximumVoices=Math.max(maximumVoices,audio.snapshot.voices);assert(audio.snapshot.sources<=64&&audio.snapshot.voices<=16,'automatic audio exceeded source budgets');}}));
        const r=await render({volume:.65,dynamicRange:'standard',reverbVolume:.35},()=>{}, {seconds:6,sampleBank:recordedBank,timeline});
        const returnRms=metrics(r.buffer,lastAt+.35,lastAt+1.6).rms;
        assert(r.snapshot.playedShots===count&&r.snapshot.playedRecorded===0,`${id}: authored cadence invented or replayed recorded shots`);
        assert(r.metrics.finite&&r.metrics.peak<.951&&returnRms>1e-5,`${id}: burst is non-finite, excessive or has no outdoor return`);
        assert(metrics(r.buffer,5.6).peak<1e-5,`${id}: burst did not settle`);rows.push({weapon:id,shots:count,interval:weapon.interval,maximumSources,maximumVoices,returnRms,...r.metrics});
      }
      return rows;
    });
    await check('Steel suspension rattles stay distinct from impacts and obey their spatial hearing and mute route',async()=>{
      const cue=worn=>audio=>{audio.setHearingProtection(worn,{immediate:true});audio.targetRattle(.7,{distance:25});};
      const open=await render({reverbVolume:.35},cue(false)),protectedCue=await render({reverbVolume:.35},cue(true));
      assert(open.metrics.finite&&open.metrics.rms>1e-6&&open.metrics.peak<.08,'suspension cue is silent or overwhelms a target strike');
      assert(open.snapshot.playedRattles===1&&open.snapshot.playedImpacts===0&&open.snapshot.playedShots===0,'suspension motion invented a new hit or report');
      assert(protectedCue.metrics.rms<open.metrics.rms*.4,'suspension cue bypasses hearing protection');
      const muted=await render({impactVolume:0},cue(false)),zero=await render({},audio=>audio.targetRattle(0));assert(muted.metrics.peak===0&&zero.metrics.peak===0,'zero-strength or muted suspension is audible');
      return {unprotected:open.metrics,protected:protectedCue.metrics,rattle:open.snapshot.lastRattle,mutedPeak:muted.metrics.peak,zeroPeak:zero.metrics.peak};
    });
    await check('Worn hearing protection attenuates the actual world mix while preserving close handling and master level',async()=>{
      assert(recordedBank?.snapshot.loaded===recordedBank?.snapshot.total,'recordings must decode before equipment comparisons');
      const rows=[];
      for(const id of ['ruger-1022','barrett','brown-bess']){
        const schedule=worn=>audio=>{audio.setHearingProtection(worn,{immediate:true});audio.shot(getWeapon(id));};
        const open=await render({volume:.65,dynamicRange:'wide',reverbVolume:1},schedule(false),{sampleBank:recordedBank,seconds:3.5});
        const protectedMix=await render({volume:.65,dynamicRange:'wide',reverbVolume:1},schedule(true),{sampleBank:recordedBank,seconds:3.5});
        const ratio=protectedMix.metrics.rms/open.metrics.rms;
        assert(ratio<.4&&ratio>.01,`${id}: equipment ratio ${ratio} is not a clear attenuation`);
        assert(protectedMix.metrics.finite&&protectedMix.metrics.peak<open.metrics.peak,`${id}: equipment increases report peak`);
        rows.push({weapon:id,unprotected:open.metrics,protected:protectedMix.metrics,rmsRatio:ratio});
      }
      const action=worn=>audio=>{audio.setHearingProtection(worn,{immediate:true});audio.mechanical('open',getWeapon('mosin'));};
      const openHandling=await render({},action(false),{sampleBank:recordedBank}),protectedHandling=await render({},action(true),{sampleBank:recordedBank});
      const handlingRatio=protectedHandling.metrics.rms/openHandling.metrics.rms;
      assert(handlingRatio>.65&&handlingRatio<=1.02,`close handling became inaudible or louder ${handlingRatio}`);
      const muted=await render({volume:0},audio=>{audio.setHearingProtection(true);audio.setHearingProtection(false);audio.shot(getWeapon('barrett'));});
      assert(muted.metrics.peak===0,'equipment transition bypassed zero master');
      return {rows,handlingRatio,mutedPeak:muted.metrics.peak};
    });
    await check('Equipment transitions affect existing reflections without replaying the shot',async()=>{
      const shot=audio=>audio.shot(getWeapon('boys'));
      const open=await render({dynamicRange:'wide',reverbVolume:1},shot,{seconds:3.5});
      const changing=await render({dynamicRange:'wide',reverbVolume:1},shot,{seconds:3.5,atTime:{at:.12,change:audio=>audio.setHearingProtection(true,{transitionSeconds:.12})}});
      const ratio=metrics(changing.buffer,.45,1.6).rms/metrics(open.buffer,.45,1.6).rms;
      assert(changing.snapshot.playedShots===1,'wearing equipment replayed a report');
      assert(ratio<.4,'existing report and reflective tail bypassed the protector');
      assert(changing.metrics.finite&&changing.metrics.peak<.951,'transition generated invalid output');
      return {remainingTailRmsRatio:ratio,playedShots:changing.snapshot.playedShots,hearing:changing.snapshot.hearingProtection};
    });
    await check('Breathing, equipment, binoculars and staged handling contacts render as bounded distinct sounds',async()=>{
      const rows=[];
      for(const[type,event]of [['breath',{phase:'hold'}],['breath',{phase:'release'}],['breath',{phase:'exhausted'}],['hearing',{worn:true}],['hearing',{worn:false}],['binoculars',{raising:true}],['binoculars',{raising:false}],['binocular-zoom',{}]]){
        const r=await render({},audio=>assert(audio.foley(type,getWeapon('remington700'),event),`missing ${type}`));
        assert(r.metrics.finite&&r.metrics.rms>1e-6&&r.metrics.peak<.15,`invalid close foley ${type}/${JSON.stringify(event)}`);
        rows.push({type,event,...r.metrics});
      }
      const cues=await render({},(audio,context)=>{
        for(const cue of ['grip','reach','align','withdraw'])assert(audio.handling({action:'load',cue},getWeapon('m1911')),`missing ${cue}`);
      });
      assert(cues.snapshot.playedHandlingCues===4&&cues.snapshot.playedMechanical===0,'phase cues invented a committed full action');
      assert(cues.metrics.finite&&cues.metrics.rms>1e-6&&cues.metrics.peak<.3,'staged contacts invalid');
      return {rows,handlingCues:cues.snapshot.playedHandlingCues};
    });
    await check('Steel BB plinks, dents and perforations render different levels and damaged plate tails',async()=>{
      const responses=[
        {material:'steel',outcome:'plink',strength:.035,impulse:.015,ring:.82,debris:.01,remainingIntegrity:.99,thicknessMm:8,grade:'mild'},
        {material:'steel',outcome:'dent',strength:.55,impulse:.45,ring:.86,debris:.08,remainingIntegrity:.82,thicknessMm:8,grade:'mild'},
        {material:'steel',outcome:'perforate',strength:.95,impulse:.9,ring:.14,debris:.75,remainingIntegrity:.38,thicknessMm:8,grade:'mild',perforated:true},
      ];
      const rows=[];
      for(const response of responses){
        const r=await render({dynamicRange:'wide',reverbVolume:0},audio=>assert(audio.impact('steel',0,10,{response}),`missing ${response.outcome}`),{seconds:1.3});
        assert(r.metrics.finite&&r.metrics.rms>1e-6&&r.metrics.peak<.951,`invalid ${response.outcome} output`);
        assert(r.snapshot.lastImpact?.outcome===response.outcome,'resolved outcome did not reach the audio route');
        rows.push({outcome:response.outcome,...r.metrics,lateRms:metrics(r.buffer,.3,.85).rms});
      }
      const [plink,dent,perforation]=rows;
      assert(dent.peak>plink.peak*2&&perforation.peak>plink.peak*2,'BB contact is not clearly quieter than deforming or punching through steel');
      assert(dent.lateRms>Math.max(1e-6,perforation.lateRms*5),'punctured plate retains the intact dent ring');
      return {conditions:'Authored responses at equal distance; dry Wide mix. Relative PCM levels are not calibrated impact SPL.',rows};
    });
    await check('Paper, card, tin, glass, clay, timber, concrete and water render distinct impact textures',async()=>{
      const rows=[],buffers=[];
      for(const [material,outcome] of [['paper','tear'],['cardboard','tear'],['tin','split'],['glass','shatter'],['ceramic','shatter'],['wood','split'],['concrete','crack'],['water','burst']]){
        const response={material,outcome,strength:.7,impulse:.65,ring:.2,debris:.7,remainingIntegrity:.35};
        const r=await render({dynamicRange:'wide',reverbVolume:0},audio=>assert(audio.impact(material,0,0,{response}),`missing ${material}`),{seconds:1.3});
        assert(r.metrics.finite&&r.metrics.rms>1e-6&&r.metrics.peak<.951,`${material}: silent, non-finite or excessive output`);
        assert(metrics(r.buffer,1).peak<1e-5,`${material}: unbounded debris or fluid tail`);
        rows.push({material,outcome,...r.metrics});buffers.push(r.buffer);
      }
      let minimumNormalizedDifference=Infinity;
      for(let i=0;i<buffers.length;i++)for(let j=i+1;j<buffers.length;j++){
        let sum=0,count=0;
        for(let channel=0;channel<2;channel++){
          const a=buffers[i].getChannelData(channel),b=buffers[j].getChannelData(channel);
          for(let n=0;n<a.length;n++){sum+=(a[n]/rows[i].peak-b[n]/rows[j].peak)**2;count++;}
        }
        const normalized=Math.sqrt(sum/count);minimumNormalizedDifference=Math.min(minimumNormalizedDifference,normalized);
        assert(normalized>.003,`${rows[i].material}/${rows[j].material}: texture is only a gain change`);
      }
      return {rows,minimumNormalizedDifference};
    });
    await check('Resolved impacts preserve protection, category mute, propagation and silent passage through holes',async()=>{
      const response={material:'steel',outcome:'perforate',strength:.9,impulse:.85,ring:.12,debris:.8,remainingIntegrity:.3,perforated:true};
      const event=(worn=false,position)=>audio=>{audio.setHearingProtection(worn,{immediate:true});audio.impact('steel',0,10,{response,position});};
      const open=await render({dynamicRange:'wide',reverbVolume:1},event()),protectedImpact=await render({dynamicRange:'wide',reverbVolume:1},event(true));
      const protectionRatio=protectedImpact.metrics.rms/open.metrics.rms;
      assert(protectionRatio>.01&&protectionRatio<.4&&protectedImpact.metrics.peak<open.metrics.peak,'damaged-target sound bypasses hearing protection');
      const muted=[];
      for(const settings of [{volume:0},{impactVolume:0}]){
        const r=await render({...settings,reverbVolume:1},event());assert(r.metrics.peak===0,'resolved contact or debris bypasses mute');muted.push(r.metrics.peak);
      }
      // Compare the same dry mix after graph startup. A 5ms wet contact is not
      // an attenuation control for a dry contact that arrives about 297ms in.
      const dryNear=await render({dynamicRange:'wide',reverbVolume:0},()=>{}, {atTime:{at:.29,change:audio=>event()(audio)}});
      const distant=await render({dynamicRange:'wide',reverbVolume:0},event(false,{x:0,y:1.65,z:-96.5}));
      const distanceEvidence={near:dryNear.metrics,distant:distant.metrics,spatial:distant.snapshot.lastSpatial,playedImpacts:distant.snapshot.playedImpacts};
      assert(metrics(distant.buffer,0,.28).peak===0,'100m contact arrived before sound propagation');
      assert(distant.snapshot.playedImpacts===1&&Math.abs(distant.snapshot.lastSpatial?.distance-100)<1e-6,`100m contact was not scheduled correctly: ${JSON.stringify(distanceEvidence)}`);
      assert(dryNear.metrics.finite&&dryNear.metrics.rms>1e-6&&distant.metrics.finite&&distant.metrics.rms>1e-6,`distance comparison is silent or non-finite: ${JSON.stringify(distanceEvidence)}`);
      assert(distant.metrics.peak<dryNear.metrics.peak&&distant.metrics.rms<dryNear.metrics.rms,`distant contact lost its distance response: ${JSON.stringify(distanceEvidence)}`);
      const passage=await render({},audio=>assert(!audio.impact('steel',0,10,{response:{...response,outcome:'pass-through'}}),'existing hole invented contact'));
      assert(passage.metrics.peak===0&&passage.snapshot.playedImpacts===0,'passage generated target audio');
      return {protectionRatio,mutedPeaks:muted,...distanceEvidence,passagePeak:passage.metrics.peak};
    });
    await check('Missing audio assets retain immediate authored sound without late replay',async()=>{
      const {AUDIO_SAMPLE_MANIFEST,WEAPON_SAMPLE_MAP}=await import('./audio-samples.mjs');
      const bank=new RecordedSampleBank(AUDIO_SAMPLE_MANIFEST,WEAPON_SAMPLE_MAP,{fetcher:async()=>({ok:false})});
      try{
        const loaded=await bank.load(new OfflineAudioContext(2,RATE,RATE));
        assert(loaded.failed===loaded.total&&loaded.loaded===0,'failure state not reported');
        const r=await render({},audio=>audio.shot(getWeapon('glock17')),{sampleBank:bank});
        assert(r.snapshot.playedRecorded===0&&r.snapshot.playedShots===1,'fallback scheduled extra/recorded event');assert(r.metrics.finite&&r.metrics.rms>1e-6,'fallback is silent');
        return {loaded,...r.metrics};
      }finally{bank.dispose();}
    });
    await check('Covered line, open apron and dry mix produce different responses',async()=>{
      const shot=audio=>audio.shot(getWeapon('remington700'));
      const dry=await render({reverbVolume:0},shot),covered=await render({reverbVolume:1},shot),open=await render({reverbVolume:1},shot,{listener:{x:0,y:1.65,z:7.7,yaw:0}});
      const dryWet=difference(dry.buffer,covered.buffer),spaces=difference(covered.buffer,open.buffer);
      assert(dryWet>1e-6,'reflections do not alter actual output');assert(spaces>1e-6,'covered/open responses are identical');
      assert(covered.snapshot.environment?.kind==='covered-line','covered listener classification wrong');
      assert(open.snapshot.environment?.kind==='open-apron','open listener classification wrong');
      return {dryWetRms:dryWet,spaceDifferenceRms:spaces,covered:covered.metrics,open:open.metrics};
    });
    await check('Zero master and each zero bus silence direct sound and reflections',async()=>{
      const rows=[];
      const cases=[
        ['master',{volume:0},audio=>audio.shot(getWeapon('barrett'))],
        ['shot',{shotVolume:0},audio=>audio.shot(getWeapon('barrett'))],
        ['handling',{handlingVolume:0},audio=>audio.mechanical('cycle',getWeapon('mosin'))],
        ['impact',{impactVolume:0},audio=>audio.impact('steel',50,10)],
        ['neighbors',{ambientVolume:0},audio=>audio.shot(getWeapon('m249'),{npc:true,position:{x:5,y:1.65,z:3.5}})],
      ];
      for(const [name,settings,event] of cases){const r=await render({...settings,reverbVolume:1},event);assert(r.metrics.peak<1e-9,`${name} leaks ${r.metrics.peak}`);rows.push({name,...r.metrics});}return rows;
    });
    await check('Muting an active shot bus clears its current reflection tail',async()=>{
      const r=await render({reverbVolume:1},audio=>audio.shot(getWeapon('barrett')),{atTime:{at:.12,change:audio=>audio.updateSettings({shotVolume:0})}});
      const after=metrics(r.buffer,.5);assert(metrics(r.buffer,0,.1).rms>1e-6,'test had no initial sound');assert(after.peak<1e-7,`muted bus reflection tail remains ${after.peak}`);return after;
    });
    await check('Pausing clears pending distant sounds and reverb before a resume',async()=>{
      const r=await render({reverbVolume:1,ambientVolume:1},audio=>audio.shot(getWeapon('mosin'),{npc:true,position:{x:0,y:1.65,z:-200}}),{atTime:{at:.1,change:async audio=>{audio.setActive(false);audio.setActive(true);await audio.unlock();}}});
      assert(r.metrics.peak<1e-7,`queued event replayed after pause ${r.metrics.peak}`);return r.metrics;
    });
    await check('Dynamic-range modes remain finite and bounded with real rendered output',async()=>{
      const rows=[];
      for(const dynamicRange of ['wide','standard','night']){const r=await render({dynamicRange},audio=>audio.shot(getWeapon('barrett')));assert(r.metrics.finite&&r.metrics.rms>1e-6&&r.metrics.peak<.951,`invalid ${dynamicRange} mix`);rows.push({dynamicRange,...r.metrics});}
      assert(new Set(rows.map(r=>r.rms.toFixed(6))).size>1,'mix modes have no output effect');return rows;
    });
    await check('A 96-shot authored burst has finite samples and settles to silence',async()=>{
      const native=new OfflineAudioContext(2,RATE*12,RATE),output=createOutputStage(native,native.destination,{volume:1}),noise=createNoiseBuffer(native);
      for(let i=0;i<96;i++)scheduleAudioPlan(native,output.input,createShotPlan('m249',{variation:i%4}),{at:.04+i*getWeapon('m249').interval,noiseBuffer:noise});
      const buffer=await native.startRendering(),m=metrics(buffer);output.disconnect();assert(m.finite&&m.rms>1e-5&&m.peak<.951,'burst invalid or clips');assert(metrics(buffer,11.5).peak<1e-7,'burst did not settle');return m;
    });
    await check('Real context keeps bounded voices, completes long rack previews and cancels pause, preview and dispose',async()=>{
      const audio=runtime;
      try{
        assert(await Promise.race([runtimeUnlocked,delay(3000).then(()=>false)]),'context unlock failed');let maximumSources=0,maximumVoices=0;
        for(let i=0;i<180;i++){audio.shot(getWeapon(i%3?'m249':'barrett'),{npc:i%4===0,distance:i%4===0?50:0});const s=audio.snapshot;maximumSources=Math.max(maximumSources,s.sources);maximumVoices=Math.max(maximumVoices,s.voices);assert(s.sources<=s.maxSources&&s.voices<=s.maxVoices,'voice budget exceeded');}
        audio.setActive(false);await delay(20);assert(audio.snapshot.sources===0&&audio.snapshot.voices===0,'pause leaked sources');
        assert(await audio.preview(getWeapon('glock17')),'preview failed');audio.stopPreview();await delay(20);assert(!audio.snapshot.previewing&&audio.snapshot.sources===0,'preview cancellation leaked');
        const sourceDuration=createShotPlan('boys').duration,oldCutoff=sourceDuration+1.05,expectedDuration=sourceDuration+RANGE_ACOUSTICS.openDuration+.12;
        assert(await audio.preview(getWeapon('boys')),'long rack preview failed');
        const previewStarted=performance.now(),contextStarted=audio.context.currentTime;
        await delay((oldCutoff+.16)*1000);
        const held=audio.snapshot,afterOldCutoff={elapsedSeconds:audio.context.currentTime-contextStarted,previewing:held.previewing,state:held.state,sources:held.sources,voices:held.voices};
        assert(held.previewing&&held.state==='running','long rack preview stopped at the former short-tail cutoff');
        assert(held.sources===0&&held.voices===0,'long preview must retain reflection banks after its authored sources end');
        await delay(Math.max(0,expectedDuration*1000-(performance.now()-previewStarted))+100);
        const finishDeadline=performance.now()+2000;
        while((audio.snapshot.previewing||audio.snapshot.state!=='suspended')&&performance.now()<finishDeadline)await delay(25);
        const finished=audio.snapshot,finishedAfterSeconds=audio.context.currentTime-contextStarted;
        assert(!finished.previewing&&finished.state==='suspended'&&finished.sources===0&&finished.voices===0,'long rack preview did not finish and suspend automatically');
        assert(finishedAfterSeconds>=expectedDuration-.08,'long rack preview suspended before its complete landscape drain');
        const preview={sourceDuration,oldCutoff,expectedDuration,afterOldCutoff,finishedAfterSeconds,wallSeconds:(performance.now()-previewStarted)/1000};
        audio.dispose();assert(!audio.snapshot.active&&audio.snapshot.sources===0,'dispose leaked');return {maximumSources,maximumVoices,preview};
      }finally{audio.dispose();}
    });
  }finally{recordedBank?.dispose();runtime.dispose();busy=false;controlsDisabled(false);const s=summary();document.getElementById('summary').textContent=`${s.passed} passed; ${s.failed} failed.\n${navigator.userAgent}\nTechnical output checks only. Final mix balance and physical Safari/phone playback need hardware listening.`;}
  return summary();
}
document.getElementById('run')?.addEventListener('click',runAcousticChecks);
Object.defineProperty(window,'acousticsQA',{get:summary});

/** The expanded arsenal uses exactly the production response resolver and
 * audio graph. Rendering is silent: this button never sends PCM to speakers. */
export async function runArsenalAudioChecks(){
  if(busy)return summary();busy=true;results.length=0;document.getElementById('results')?.replaceChildren();controlsDisabled(true);
  const responseFor=(weapon,material)=>resolveTargetImpact(weapon,{material,width:1,height:1,thicknessMm:material==='wood'?25:material==='concrete'?100:8,grade:'mild'},{velocity:{x:0,y:0,z:-weapon.velocity},normal:{x:0,y:0,z:1},localX:0,localY:0},createTargetDamage());
  try{
    await check('All 25 expanded reports render with headroom, sustained detail and distinct output',async()=>{
      assert(WEAPONS.length===25,'expanded roster must have exactly 25 entries');
      const rows=[],buffers=[];
      for(const weapon of WEAPONS){
        const r=await render({dynamicRange:'wide',reverbVolume:.35},audio=>assert(audio.shot(weapon),`no report ${weapon.id}`),{seconds:4.5});
        assert(r.metrics.finite&&r.metrics.rms>1e-6&&r.metrics.peak<.951,`${weapon.id}: invalid output ${JSON.stringify(r.metrics)}`);
        assert(metrics(r.buffer,4.3).peak<1e-5,`${weapon.id}: tail failed to settle`);
        rows.push({weapon:weapon.id,...r.metrics,bodyRms:metrics(r.buffer,.025,.45).rms});buffers.push(r.buffer);
      }
      let minimumNormalizedDifference=Infinity;
      for(let i=0;i<buffers.length;i++)for(let j=i+1;j<buffers.length;j++){
        const a=buffers[i].getChannelData(0),b=buffers[j].getChannelData(0);let sum=0;
        for(let n=0;n<RATE;n++)sum+=(a[n]/rows[i].peak-b[n]/rows[j].peak)**2;
        const delta=Math.sqrt(sum/RATE);minimumNormalizedDifference=Math.min(delta,minimumNormalizedDifference);
        assert(delta>.008,`${rows[i].weapon}/${rows[j].weapon}: reports collapse after normalizing volume`);
      }
      return {reports:rows.length,minimumNormalizedDifference,rows};
    });
    for(const material of ['paper','cardboard','steel','tin','glass','ceramic','wood','concrete','water','earth']){
      await check(`All 25 weapons produce finite, bounded ${material} contacts from the actual target resolver`,async()=>{
        const rows=[];
        for(const weapon of WEAPONS){
          const response=responseFor(weapon,material);
          assert(response.contact&&response.weaponId===weapon.id,`${weapon.id}/${material}: missing resolved identity/contact`);
          const r=await render({dynamicRange:'wide',reverbVolume:0},audio=>assert(audio.impact(material,0,0,{response}),`silent contact ${weapon.id}/${material}`),{seconds:2});
          assert(r.metrics.finite&&r.metrics.rms>1e-8&&r.metrics.peak<.951,`${weapon.id}/${material}: invalid PCM`);
          assert(r.snapshot.lastImpact?.sourceWeaponId===weapon.id&&r.snapshot.lastImpact.layers<=10,`${weapon.id}/${material}: wrong source or unbounded layers`);
          assert(r.snapshot.lastImpact.outcome===response.outcome,`${weapon.id}/${material}: discarded resolved ${response.outcome} in audio`);
          assert(metrics(r.buffer,1.75).peak<1e-5,`${weapon.id}/${material}: unbounded impact tail`);
          rows.push({weapon:weapon.id,outcome:response.outcome,kind:r.snapshot.lastImpact.effectKind,layers:r.snapshot.lastImpact.layers,...r.metrics});
        }
        return {contacts:rows.length,maximumPeak:Math.max(...rows.map(r=>r.peak)),maximumSources:Math.max(...rows.map(r=>r.layers)),rows};
      });
    }
    await check('Fictional material responses keep their energy texture, obey protection and mute, and never sound through a hole',async()=>{
      const rows=[];
      for(const id of ['kestrel-coil','helios-plasma','vesper-sonic'])for(const material of ['steel','wood','water']){
        const response=responseFor(getWeapon(id),material),fire=worn=>audio=>{audio.setHearingProtection(worn,{immediate:true});audio.impact(material,25,0,{response});};
        const open=await render({reverbVolume:.35},fire(false),{seconds:3}),protectedMix=await render({reverbVolume:.35},fire(true),{seconds:3});
        assert(open.metrics.rms>1e-8&&protectedMix.metrics.rms<open.metrics.rms*.5,'energy layer bypasses hearing protection');
        const muted=await render({impactVolume:0},fire(false)),hole=await render({},audio=>audio.impact(material,0,0,{response:{...response,outcome:'pass-through',contact:false}}));
        assert(muted.metrics.peak===0&&hole.metrics.peak===0,'muted or absent contact generated energy sound');
        rows.push({weapon:id,material,kind:open.snapshot.lastImpact.effectKind,protectedRmsRatio:protectedMix.metrics.rms/open.metrics.rms,mutedPeak:muted.metrics.peak,holePeak:hole.metrics.peak});
      }
      return rows;
    });
    await check('Heavy and fictional shots plus all material contacts keep the existing 64-source budget and pause cleanup',async()=>{
      let maxSources=0,maxVoices=0,shots=0,impacts=0;
      const r=await render({reverbVolume:1},audio=>{
        for(let i=0;i<80;i++){
          const weapon=getWeapon(['lahti-l39','xm109','kestrel-coil','helios-plasma','vesper-sonic'][i%5]);
          if(audio.shot(weapon))shots++;
          const material=['steel','glass','wood','water'][i%4];if(audio.impact(material,10,0,{response:responseFor(weapon,material)}))impacts++;
          maxSources=Math.max(maxSources,audio.snapshot.sources);maxVoices=Math.max(maxVoices,audio.snapshot.voices);
          assert(audio.snapshot.sources<=64&&audio.snapshot.voices<=16,'expanded audio exceeded the existing budget');
        }
        audio.setActive(false);assert(audio.snapshot.sources===0&&audio.snapshot.voices===0,'pause leaked expanded audio');
      },{seconds:.25});
      assert(r.metrics.peak===0,'cancelled queued source became audible');return {shots,impacts,maxSources,maxVoices,pausePeak:r.metrics.peak};
    });
  }finally{busy=false;controlsDisabled(false);const s=summary();document.getElementById('summary').textContent=`${s.passed} expanded arsenal checks passed; ${s.failed} failed. 25 reports and 250 material contacts rendered through the production graph.\n${navigator.userAgent}\nSilent PCM evidence only; physical iPhone speaker/headphone balance remains unverified.`;}
  return summary();
}
document.getElementById('run-arsenal')?.addEventListener('click',runArsenalAudioChecks);

// End-to-end checks use controls and read-only diagnostics. They never mutate
// the simulator through a debug API, and restore the saved preference string.
const gameResults=[],performanceResults=[];
const frame=document.getElementById('game-frame'),shell=document.getElementById('frame-shell');
const gameWindow=()=>frame.contentWindow,gameDocument=()=>frame.contentDocument;
const gameState=()=>gameWindow()?.downsight?.state;
const element=id=>{const e=gameDocument()?.getElementById(id);assert(e,`Missing game #${id}`);return e;};
const tab=name=>{const e=gameDocument()?.querySelector(`[data-tab="${name}"]`);assert(e,`Missing ${name} tab`);e.click();if(name==='armory'){const preview=gameDocument().querySelector('.armory-audio');if(preview&&!preview.open)preview.querySelector('summary').click();}};
function field(id,value){const e=element(id),win=gameWindow();if(e.type==='checkbox')e.checked=Boolean(value);else e.value=String(value);e.dispatchEvent(new win.Event(e.type==='range'||e.type==='search'?'input':'change',{bubbles:true}));}
function gameFingerprint(){const s=gameState();return JSON.stringify({weapon:s.weapon,firearm:s.firearm,session:s.session,playing:s.playing});}
async function until(predicate,description,timeout=6000){const start=performance.now();while(performance.now()-start<timeout){try{if(predicate())return;}catch{}await delay(35);}throw Error(`Timed out: ${description}. State ${JSON.stringify({weapon:gameState()?.weapon,playing:gameState()?.playing,audio:gameState()?.audio,firearm:gameState()?.firearm})}`);}
function resizeFrame(width,height){frame.width=width;frame.height=height;frame.style.width=`${width}px`;frame.style.height=`${height}px`;}
function foregroundFrame(){shell.scrollIntoView({block:'center',behavior:'instant'});shell.scrollTop=0;shell.scrollLeft=0;}
function pointer(id,type,pointerId=903){const e=element(id),r=e.getBoundingClientRect(),win=gameWindow();e.dispatchEvent(new win.PointerEvent(type,{bubbles:true,cancelable:true,pointerId,pointerType:'touch',isPrimary:true,button:0,buttons:type==='pointerdown'?1:0,clientX:r.left+r.width/2,clientY:r.top+r.height/2}));}
function tap(id){pointer(id,'pointerdown');pointer(id,'pointerup');}
function chooseWeapon(id){
  tab('armory');if(element('weapon-search').value)field('weapon-search','');
  const weapon=getWeapon(id),button=[...gameDocument().querySelectorAll('.weapon-option')].find(e=>e.querySelector('strong')?.textContent===weapon.name);
  assert(button,`Missing rack firearm ${id}`);button.click();assert(gameState().weapon===id,`Failed to equip ${id}`);
}
async function reloadGame(){
  const loaded=new Promise(resolve=>frame.addEventListener('load',resolve,{once:true}));frame.src=`./index.html?acousticsQA=${Date.now()}`;await loaded;
  await until(()=>gameState()?.audio,'game startup',20000);
}
function controlsDisabled(value){for(const id of ['run','run-arsenal','run-game','run-performance']){const button=document.getElementById(id);if(button)button.disabled=value;}}
function addResult(target,listId,name,pass,detail){target.push({name,pass,...detail});const li=document.createElement('li');li.dataset.pass=String(pass);const strong=document.createElement('strong');strong.textContent=`${pass?'PASS':'FAIL'} · ${name}`;const small=document.createElement('small');small.textContent=pass?JSON.stringify(detail.evidence,null,2):[detail.error,detail.evidence?JSON.stringify(detail.evidence,null,2):''].filter(Boolean).join('\n');li.append(strong,small);document.getElementById(listId).append(li);}
async function gameCheck(name,work){try{const evidence=await work();addResult(gameResults,'game-results',name,true,{evidence});}catch(error){addResult(gameResults,'game-results',name,false,{error:error.stack||String(error)});}const failed=gameResults.filter(r=>!r.pass).length;document.getElementById('game-summary').textContent=`${gameResults.length-failed} game checks passed; ${failed} failed.`;}
async function preview(action){
  const before=gameState(),fingerprint=gameFingerprint();
  if(action!=='shot')field('preview-action-select',action);
  element(action==='shot'?'preview-shot':'preview-action').click();
  await until(()=>gameState().audio.previewCount===before.audio.previewCount+1,`${before.weapon} ${action} preview`,8000);
  const after=gameState();assert(after.audio.previewing&&!after.audio.active&&!after.playing,'preview activated gameplay');assert(after.audio.lastWeaponId===before.weapon&&after.audio.lastAction===action,'wrong weapon/action preview');assert(gameFingerprint()===fingerprint,'preview changed ammunition or scorecard');
  return {recorded:after.audio.playedRecorded>before.audio.playedRecorded,sources:after.audio.sources,action};
}

export async function runGameChecks(){
  if(busy)return;busy=true;controlsDisabled(true);gameResults.length=0;document.getElementById('game-results').replaceChildren();
  let originalRaw;
  try{
    assert(gameState()?.audio,'Game is still loading; wait and retry.');resizeFrame(390,844);foregroundFrame();
    originalRaw=gameWindow().localStorage.getItem('downsight.settings.v1');
    if(gameState().playing)element('pause-button').click();
    tab('settings');field('volume',.04);field('ambientVolume',0);field('ambienceVolume',0);field('jams',false);field('touchMode',true);
    chooseWeapon('glock17');element('preview-shot').click();
    await gameCheck('All bundled recordings load in the actual game',async()=>{
      await until(()=>{const s=gameState().audio.samples;return s.total>0&&s.loaded+s.failed===s.total;},'bundled recording loads',25000);
      const s=gameState().audio.samples;assert(s.failed===0&&s.loaded===s.total,`recording load failures ${JSON.stringify(s)}`);element('preview-stop').click();return s;
    });
    for(const weapon of WEAPONS){
      await gameCheck(`${weapon.name}: report and selected handling preview preserve state`,async()=>{
        chooseWeapon(weapon.id);assert(!gameState().audio.previewing&&gameState().audio.sources===0,'weapon selection left previous audio running');
        const shot=await preview('shot');
        const expected=weapon.action==='muzzle'?'prime':weapon.id==='garand'?'clip':'cycle';
        const action=await preview(expected);assert(element('preview-action-select').value===expected,'selector did not retain selected action');element('preview-stop').click();
        assert(!gameState().audio.previewing&&gameState().audio.sources===0,'Stop left preview nodes active');
        return {shot,action,source:element('sound-source').textContent};
      });
    }
    await gameCheck('390px rack preview controls fit and have 44px touch targets',async()=>{
      chooseWeapon('garand');element('preview-shot').scrollIntoView({block:'center'});await delay(70);
      const ids=['preview-shot','preview-action','preview-stop','preview-action-select'],boxes=ids.map(id=>({id,...JSON.parse(JSON.stringify(element(id).getBoundingClientRect()))}));
      assert(gameWindow().innerWidth===390&&gameWindow().innerHeight===844,'iframe viewport wrong');
      for(const b of boxes)assert(b.width>=44&&b.height>=44&&b.left>=0&&b.right<=390,`${b.id} does not fit: ${JSON.stringify(b)}`);
      for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert(a.right<=b.left+.5||b.right<=a.left+.5||a.bottom<=b.top+.5||b.bottom<=a.top+.5,`${a.id} overlaps ${b.id}`);}
      return boxes.map(({id,width,height})=>({id,width,height}));
    });
    await gameCheck('Changing action, tab and returning to the line cancel previews',async()=>{
      chooseWeapon('glock17');await preview('shot');field('preview-action-select','load');assert(!gameState().audio.previewing&&gameState().audio.sources===0,'action change left sound active');
      await preview('load');tab('settings');assert(!gameState().audio.previewing&&gameState().audio.sources===0,'tab change left sound active');
      tab('range');element('start-button').click();await until(()=>gameState().playing,'range starts');element('pause-button').click();
      tab('armory');await preview('shot');element('close-desk').click();await until(()=>gameState().playing,'range resumes');assert(!gameState().audio.previewing,'range kept rack preview');element('pause-button').click();return 'Action, tab and gameplay transitions clear the preview.';
    });
    await gameCheck('Master, shot and handling sliders block their real preview controls at zero',async()=>{
      for(const [id,action] of [['volume','shot'],['shotVolume','shot'],['handlingVolume','cycle']]){
        tab('settings');const old=gameState().settings[id];field(id,0);tab('armory');if(action!=='shot')field('preview-action-select',action);const before=gameState().audio.previewCount;
        element(action==='shot'?'preview-shot':'preview-action').click();await delay(100);
        assert(gameState().audio.previewCount===before&&!gameState().audio.previewing&&gameState().audio.sources===0,`${id} leaked preview`);assert(/muted/.test(element('toast').textContent),`${id} missing mute explanation`);
        tab('settings');field(id,old);
      }
      return 'All three preview paths respect zero before scheduling sound.';
    });
    await gameCheck('All sound channels and dynamic range persist through reload',async()=>{
      const expected={volume:.13,shotVolume:.42,handlingVolume:.57,impactVolume:.23,ambientVolume:.18,ambienceVolume:.31,reverbVolume:.77,dynamicRange:'night'};
      tab('settings');for(const [id,value] of Object.entries(expected))field(id,value);
      await reloadGame();tab('settings');for(const [id,value] of Object.entries(expected)){assert(gameState().settings[id]===value,`${id} did not persist`);assert(String(element(id).value)===String(value),`${id} control did not restore`);}
      field('volume',.04);field('shotVolume',1);field('handlingVolume',1);field('ambientVolume',0);field('ambienceVolume',0);field('jams',false);field('touchMode',true);return expected;
    });
    await gameCheck('Real fire, spent-case cycle, aim and pause reach their audio routes',async()=>{
      foregroundFrame();chooseWeapon('remington700');tab('range');field('prepared',true);element('start-button').click();await until(()=>gameState().playing&&gameState().audio.state==='running','range audio running',8000);
      tap('touch-tools');assert(gameState().toolsOpen,'Actions panel did not open');
      const action=name=>{const b=gameDocument().querySelector(`#touch-action-list [data-action="${name}"]`);assert(b,`Missing action ${name}`);b.click();};
      const before=gameState();action('fire');await until(()=>gameState().session.shots===before.session.shots+1,'one real shot');
      assert(gameState().audio.playedShots===before.audio.playedShots+1,'report route missing');assert(gameState().audio.playedFoley===before.audio.playedFoley,'manual report prematurely dropped a casing');
      await until(()=>gameState().firearm.cooldown<=0,'shot cooldown',8000);const mechanical=gameState().audio.playedMechanical,foley=gameState().audio.playedFoley;action('cycle');
      await until(()=>gameState().audio.playedMechanical===mechanical+1,'cycle route');assert(gameState().audio.playedFoley===foley+1&&gameState().audio.lastFoley==='casing','spent-case landing route missing');
      const next=gameState().audio.playedFoley;action('aim');assert(gameState().audio.playedFoley===next+1&&gameState().audio.lastFoley==='aim','aim route missing');
      element('touch-sheet-close').click();element('pause-button').click();assert(!gameState().audio.active&&gameState().audio.sources===0&&gameState().audio.voices===0,'pause left audio voices');
      return 'Manual shot waits for the actual cycle to eject; aim has its own cue; pause clears voices.';
    });
  }catch(error){addResult(gameResults,'game-results','Game setup',false,{error:error.stack||String(error)});}
  finally{
    try{if(originalRaw===null)gameWindow().localStorage.removeItem('downsight.settings.v1');else if(originalRaw!==undefined)gameWindow().localStorage.setItem('downsight.settings.v1',originalRaw);if(gameState()?.playing)element('pause-button').click();}catch{}
    busy=false;controlsDisabled(false);const failed=gameResults.filter(r=>!r.pass).length;document.getElementById('game-summary').textContent=`${gameResults.length-failed} game checks passed; ${failed} failed. Saved preferences restored. 390 × 844 CSS iframe.\n${gameResults.map(r=>`${r.pass?'PASS':'FAIL'}: ${r.name}`).join('\n')}`;
  }
  return gameResults;
}

export async function runPerformanceChecks(){
  if(busy)return;busy=true;controlsDisabled(true);performanceResults.length=0;document.getElementById('performance-results').replaceChildren();let originalRaw;
  try{
    assert(gameState()?.audio,'Game is still loading; wait and retry.');originalRaw=gameWindow().localStorage.getItem('downsight.settings.v1');
    for(const [width,height] of [[1280,720],[2560,1440]]){
      const name=`${width} × ${height} · 30-second scene with active automatic fire`;
      try{
        resizeFrame(width,height);foregroundFrame();await reloadGame();
        tab('settings');for(const [id,value] of Object.entries({quality:'auto',jams:false,touchMode:true,volume:.025,shotVolume:1,handlingVolume:1,impactVolume:.85,ambientVolume:.38,ambienceVolume:.25,reverbVolume:.35,dynamicRange:'standard'}))field(id,value);
        chooseWeapon('m249');tab('range');field('mode-select','practice');field('prepared',true);element('start-button').click();
        await until(()=>gameState().playing&&gameState().audio.state==='running','audio context running',8000);await delay(6500);
        element('pause-button').click();tab('settings');element('measure-graphics').click();foregroundFrame();
        const start=performance.now(),before=gameState(),max={sources:0,voices:0};let held=false;
        document.getElementById('performance-summary').textContent=`Measuring ${width} × ${height}. Keep this tab visible. Automatic fire, ejection and reflections are active.`;
        while(!gameState().graphics.measurement&&performance.now()-start<45000){
          assert(!document.hidden,'Tab became hidden during the measurement');const s=gameState();max.sources=Math.max(max.sources,s.audio.sources);max.voices=Math.max(max.voices,s.audio.voices);
          if(s.firearm.rounds>0&&!held){pointer('touch-fire','pointerdown',909);held=true;}
          if(s.firearm.rounds===0){
            if(held){pointer('touch-fire','pointerup',909);held=false;}
            await until(()=>gameState().firearm.cooldown<=0,'empty automatic cooldown',4000);tap('touch-tools');
            for(const action of ['unload','load','cycle']){const b=gameDocument().querySelector(`#touch-action-list [data-action="${action}"]`);assert(b,`Missing ${action}`);b.click();await until(()=>gameState().firearm.cooldown<=0,`${action} cooldown`,4000);}
            element('touch-sheet-close').click();
          }
          await delay(90);
        }
        if(held)pointer('touch-fire','pointerup',909);
        const s=gameState(),m=s.graphics.measurement;assert(m?.seconds>=30,'foreground sample did not complete');
        const shots=s.session.shots-before.session.shots,workloadAttained=shots>150;
        const withinBudget=max.sources<=s.audio.maxSources&&max.voices<=s.audio.maxVoices;
        // Preserve a completed frame sample even when the actual simulation
        // cadence is below the intended stress workload. Its measured load is
        // part of the result; a slow compatibility renderer is not a reason to
        // discard frame evidence or claim the stress target was achieved.
        const evidence={version:gameWindow().downsight.version,conditions:'Actual browser iframe with active gameplay; no physical GPU/speaker claim.',backend:s.graphics.backend,gpu:s.graphics.gpu,viewport:s.graphics.viewport,buffer:s.graphics.buffer,dpr:s.graphics.dpr,quality:s.graphics.quality,...m,shots,recordedEvents:s.audio.playedRecorded-before.audio.playedRecorded,voiceBudget:max,workloadTarget:'More than 150 player shots within the sample',workloadAttained,measuredWorkloadLevel:workloadAttained?'sustained automatic fire':shots>0?'reduced automatic fire':'no player shots',warning:workloadAttained?null:`Only ${shots} player shots occurred; the stress-workload target was not met. Frame timing describes this observed load.`,userAgent:navigator.userAgent};
        const pass=shots>0&&withinBudget;
        addResult(performanceResults,'performance-results',name,pass,{evidence,...(!pass?{error:!withinBudget?'Source budget exceeded. Completed frame metrics retained.':'No player shots occurred. Completed frame metrics retained.'}:{})});element('pause-button').click();
      }catch(error){try{pointer('touch-fire','pointerup',909);if(gameState()?.playing)element('pause-button').click();}catch{}addResult(performanceResults,'performance-results',name,false,{error:error.stack||String(error)});}
    }
  }finally{
    try{if(originalRaw===null)gameWindow().localStorage.removeItem('downsight.settings.v1');else if(originalRaw!==undefined)gameWindow().localStorage.setItem('downsight.settings.v1',originalRaw);}catch{}
    resizeFrame(390,844);busy=false;controlsDisabled(false);const failed=performanceResults.filter(r=>!r.pass).length;
    document.getElementById('performance-summary').textContent=`${performanceResults.filter(r=>r.evidence?.seconds>=30).length} desktop frame samples completed; ${failed} measurement checks failed. Saved preferences restored.\n${performanceResults.map(r=>r.evidence?`${r.evidence.viewport} CSS / ${r.evidence.endBuffer} buffer / ${r.evidence.backend} / ${r.evidence.fps.toFixed(1)} FPS / ${r.evidence.p50.toFixed(1)} ms p50 / ${r.evidence.p95.toFixed(1)} ms p95 / ${r.evidence.max.toFixed(1)} ms largest stall / ${r.evidence.shots} player shots / stress workload ${r.evidence.workloadAttained?'attained':'NOT attained'}${r.pass?'':' / measurement check FAILED'}`:`FAIL: ${r.name}`).join('\n')}`;
  }
  return performanceResults;
}
document.getElementById('run-game')?.addEventListener('click',runGameChecks);
document.getElementById('run-performance')?.addEventListener('click',runPerformanceChecks);
Object.defineProperty(window,'acousticsGameQA',{get:()=>({busy,gameResults,performanceResults})});
until(()=>gameState()?.audio,'initial game load',20000).then(()=>{document.getElementById('game-summary').textContent='Game ready. Check game integration exercises actual controls, saved sound settings and all 20 firearm previews.';}).catch(error=>{document.getElementById('game-summary').textContent=error.message;});
