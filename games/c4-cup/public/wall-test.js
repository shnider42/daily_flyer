// These only select entry conditions. All six runs use Race.barrier.
export const runs=[
 ['nose','Head-on','90°','Straight into the wall, nose first.'],
 ['trip','Wheel catch','20°','Catch the right front and see whether the car rolls.'],
 ['corner','Front quarter','45°','Load the right rail and twist the chassis.'],
 ['side','Broadside','Side','Slide sideways into the passenger door.'],
 ['rear','Rear first','Rear','Back the car into the wall at speed.'],
 ['brush','Paint scrape','3°','Skim the barrier with most of the speed along it.']
];
const $=id=>document.getElementById(id);
export function wallTest(open,launch){
 let mph=140,index=0;
 function sync(){
  $('wallMPH').textContent=mph+' mph';$('runSpeed').value=mph;
  $('wallNote').textContent=runs[index][3];
  $('runWall').textContent='Run at '+mph+' mph';
  Array.from($('wallPresets').children).forEach((b,i)=>b.setAttribute('aria-pressed',index===i))
 }
 function show(){
  open('wall','Wall test',
   '<div class="wallSpeed"><label for="runSpeed">Entry speed <b id="wallMPH"></b></label><input id="runSpeed" type="range" min="10" max="200" step="5"></div>'+
   '<div id="wallPresets">'+runs.map(([,name,tag])=>'<button><span>'+name+'</span><small>'+tag+'</small></button>').join('')+'</div>'+
   '<p id="wallNote"></p><button class="go" id="runWall"></button><p class="wallInfo">A fresh car starts each run. High-speed impacts play in slow motion.</p>');
  Array.from($('wallPresets').children).forEach((b,i)=>b.onclick=()=>{index=i;sync()});
  $('runSpeed').oninput=e=>{mph=+e.target.value;sync()};
  $('runWall').onclick=()=>launch({wall:{mode:runs[index][0],title:runs[index][1],mph}});
  sync()
 }
 function control(a){
  if(a==='accept')return $('runWall').click();
  if(a==='left'||a==='right')index=(index+(a==='left'?-1:1)+runs.length)%runs.length;
  if(a==='up'||a==='down')mph=Math.max(10,Math.min(200,mph+(a==='up'?5:-5)));
  sync()
 }
 return {show,control}
}
