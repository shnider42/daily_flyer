'use strict';
// Keep the album out of the render loop. Photos load only on the first level,
// and a missing image never blocks movement or one of the escape buttons.
const Album=(()=>{
  const $=id=>document.getElementById(id);
  const book=$('album'),cover=$('firstLook'),print=$('snapshot'),picture=print.querySelector('img');
  const photos=[
    ['sectional','The climb','A yellow duck is perched above the blinds behind the brown sectional.',
      'Look above the couch. Jump onto the window trim and swat the little yellow duck.'],
    ['window','Back to bed','Kirby sits on the blankets, tail straight up against the bedroom window.',
      'When the duck squeaks, jump right and land on the bed by the window.'],
    ['snuggle','Busted!','Kirby stares over a pair of arms with one paw dangling.',
      'Caught on the way? Wiggle left and right to get free. You can still finish the job.'],
    ['asleep','The alibi','Kirby lies on one cheek with sleepy eyes and the tip of his tongue sticking out.',
      'Play asleep on the bed for a second. You’ve been here all night, obviously.']
  ].map(([id,title,alt,clue])=>({id,title,alt,clue,src:'photos/'+id+(id==='window'?'.webp':'.jpg')}));
  let current=0,prepared=false;
  function select(level){
    cover.hidden=level!==1;
    if(cover.hidden||prepared)return;
    prepared=true;
    const thumb=cover.querySelector('img');
    thumb.onerror=()=>cover.hidden=true;
    thumb.src=photos[3].src;
    const a=cover.querySelector('canvas').getContext('2d');
    a.translate(82,143);a.scale(2.58,2.58);drawProp(a,'duck');
    for(const photo of photos.slice(0,3)){
      const image=new Image();image.fetchPriority='low';image.src=photo.src
    }
  }
  function show(i){
    current=(i+photos.length)%photos.length;
    const p=photos[current];
    $('photo').src=p.src;$('photo').alt=p.alt;
    $('photoCount').textContent=(current+1)+' / '+photos.length;
    $('photoTitle').textContent=p.title;$('clue').textContent=p.clue
  }
  function open(g){
    show(!g?0:g.capture?2:g.goals?3:g.duck.broken?1:0);
    book.showModal()
  }
  function navigate(action){
    if(!book.open)return false;
    if(action==='left')show(current-1);
    if(action==='right')show(current+1);
    if(['nap','pause','jump'].includes(action))book.close();
    return true
  }
  cover.onclick=()=>open();
  $('prevPhoto').onclick=()=>show(current-1);
  $('nextPhoto').onclick=()=>show(current+1);
  $('closeAlbum').onclick=()=>book.close();
  let down=null;
  $('photo').onpointerdown=e=>{down=e.clientX};
  $('photo').onpointercancel=()=>{down=null};
  $('photo').onpointerup=e=>{
    if(down!==null&&Math.abs(e.clientX-down)>40)show(current+Math.sign(down-e.clientX));
    down=null
  };
  function key(e){
    if(!book.open)return false;
    if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
      e.preventDefault();navigate(e.code==='ArrowRight'?'right':'left')
    }
    return true
  }
  function snapshot(g){
    const {duck,capture,p}=g;
    let i=-1;
    if(duck){
      if(capture){
        if(['carry','settle','snuggle'].includes(capture.stage))i=2
      }else if(p.nap&&p.napTime>1&&p.on===g.bed)i=3;
      else if(duck.broken&&!g.goals&&(g.t-duck.landed<3||p.on===g.bed))i=1;
      else if(!duck.broken&&(g.elapsed<4||p.on?.kind==='sofa'))i=0
    }
    const photo=photos[i];
    if(!photo){if(!print.hidden)print.hidden=true;return}
    if(print.dataset.photo===photo.id&&!print.hidden)return;
    print.dataset.photo=photo.id;
    print.classList.remove('print');
    picture.src=photo.src;
    print.querySelector('figcaption').textContent=photo.title;
    print.hidden=false;print.classList.add('print')
  }
  picture.onerror=()=>{picture.style.visibility='hidden'};
  picture.onload=()=>{picture.style.visibility='visible'};
  return {select,open,navigate,key,snapshot}
})();
