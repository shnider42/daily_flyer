'use strict';
// Each column is a route from the floor to a fish. Coordinates are room-local
// platform centres. Offset, span, height and platform type are authored per route.
const Nights=(()=>{
  const stages=[
    ['Duck & Cover',['Kitchen','Living room','Bedroom'],'#ffd260','Climb the couch to the living room window.','Swat the duck, then nap on the bed','duck','glass','lamp','duck'],
    ['Moon Garden',['Moon Garden','Palm Court','Orchid House'],'#67d8a2','Land on striped cushions for a big bounce.','Break the rare orchid','orchid','sunflower','bonsai','orchid'],
    ['Midnight Records',['Neon Alley','Vinyl Vault','Sound Booth'],'#fd86b0','Ride the moving shelves between stacks.','Smash the signed guitar','guitar','vinyl','amp','guitar'],
    ['The Aquarium',['Ray Bay','Jellyfish Reef','Whale Hall'],'#59daf8','Ride the bubble lifts to the reef above.','Pull off two pranks','pranks','shell','coral','pearl'],
    ['Cat Museum',['Pottery Hall','Temple of Cats','Marble Court'],'#ffbe6f','Duck the red sensors by playing asleep.','Topple the royal crown','crown','bust','urn','crown'],
    ['Star Theatre',['Solar Hall','Ring Nebula','Observatory'],'#b9a4ff','Low gravity. Time the second jump for lift.','Break three in one chain','chain','rocket','telescope','saturn'],
    ['The Clock Tower',['Gear Works','Clock Face','Belfry'],'#ff9569','Catch the lifts. Avoid the red sensors.','Break the cuckoo clock','cuckoo','watch','bell','cuckoo']
  ].map(([name,rooms,color,hint,mission,goal,...props],i)=>({name,rooms,color,hint,mission,goal,props,id:i+1,limit:[90,95,100,105,110,115,120][i]}));
  const routes=[
    null,
    [[247,585,845,571,300],[192,498,788,556,278],[544,812,552,255,463]],
    [[244,540,795,503,216,431],[750,458,219,505,824,552],[542,269,484,790,489,201]],
    [[234,515,792,515,241,491,768],[225,506,788,567,310,562,830],[550,254,465,757,513,230,462]],
    [[240,510,808,540,252,466,746,502],[754,432,201,476,822,540,282,516],[565,813,509,218,480,759,545,238]],
    [[247,587,799,418,175,533,815,450],[165,551,819,512,229,546,802,459],[564,235,508,835,543,253,633,354]],
    [[241,523,783,534,234,478,787,499,198,443,744],[211,486,773,529,250,487,813,519,228,523,800],[564,814,530,229,483,806,513,211,493,771,521]]
  ];
  const types={
    duck:['Rubber duck',28,53,175,'squeak','#ffcf43',76],
    sunflower:['Sunflower',23,78,65,'plant','#ffcc56'],bonsai:['Bonsai',32,62,120,'plant','#76d779'],orchid:['Rare orchid',29,81,525,'plant','#ff8add'],
    vinyl:['First pressing',29,58,95,'vinyl','#8eb7ec'],amp:['Tube amp',33,56,165,'electronics','#faa976'],guitar:['Signed guitar',28,92,750,'strings','#ff5d73'],
    shell:['Scallop',26,45,80,'splash','#ffb59d'],coral:['Red coral',30,62,190,'splash','#ff696e'],pearl:['Giant pearl',34,63,850,'splash','#bcf6ff'],
    bust:['Marble bust',25,68,150,'ceramic','#fbecd0'],urn:['Ancient urn',29,67,245,'ceramic','#ee8854'],crown:['Royal crown',33,54,1250,'chime','#ffd568'],
    rocket:['Moon rocket',25,78,145,'electronics','#ff876f'],telescope:['Telescope',32,69,255,'glass','#91baf4'],saturn:['Saturn',38,69,990,'ceramic','#eeb574'],
    watch:['Pocket watch',25,63,185,'chime','#f6cb66'],bell:['Temple bell',29,62,305,'chime','#fbac55'],cuckoo:['Cuckoo clock',32,88,1500,'chime','#ed745e']
  };
  function make(level,classic,objects){
    const stage=stages[level-1],platforms=[],items=[],fish=[],lasers=[];
    function add(mid,y,w,kind='shelf',motion=''){
      let x=mid-w/2;
      platforms.push({x,right:x+w,y,w,kind,level,motion,homeX:x,homeY:y,mid,phase:platforms.length*2.2});
      return platforms.length-1
    }
    function token(j,side){
      const base=platforms[j];fish.push({x:base.mid+side*base.w*.21,y:base.y-61,taken:false})
    }
    if(level===1){
      for(const a of classic)add((a.x+a.right)/2,a.y,a.right-a.x,a.kind);
      items.push(...objects);
      for(const [x,y,kind] of [[332,70,'mug'],[1807,104,'duck'],[2688,66,'mug']]){
        const j=add(x,y,226);
        // The top of the window casing is the last landing above the sofa.
        platforms[j].casing=kind==='duck';
        token(j,-1);items.push([j,x+58,kind])
      }
    }else{
      const pitch=[0,0,183,185,182,194,226,190][level];
      routes[level-1].forEach((route,r)=>{
        route.forEach((pos,i)=>{
          const mid=1040*r+pos,last=i===route.length-1,bed=!i&&r===2;
          const y=bed?418:i===0?394:394-i*pitch+(i%2===1?8:-5);
          let motion='';
          if(!last&&i){
            if(level===2&&i===1||level===7&&i===4)motion='spring';
            if(level===3&&i%3===1||level===6&&i===3||level===7&&[1,7].includes(i))motion='slide';
            if(level===4&&[1,4].includes(i)||level===7&&i===8)motion='lift'
          }
          const w=bed?488:!i?388:last?268:motion?212:236+(i%3)*16;
          const j=add(mid,y,w,bed?'bed':!i?(r===1?'console':'table'):'shelf',motion);
          if(bed)return;
          if(last){
            const side=r===1?-1:1;
            token(j,side);items.push([j,mid-side*76,r===1?stage.props[2]:stage.props[1]])
          }else if(!i){
            items.push([j,mid-117,r===0?'glass':'mug'],[j,mid+123,r===0?stage.props[0]:stage.props[1]])
          }else if(!motion){
            const kind=i%4===0?['frame','clock','vase'][r]:stage.props[(r+i)%2];
            items.push([j,mid+((r+i)%2?1:-1)*(w/2-53),kind]);
            if((level===5||level===7)&&i%4===2)lasers.push({x:mid,y,phase:r*2+i,base:platforms[j],cool:0})
          }
        });
        // A second way up and a low landing after dropping down from the rafters.
        const side=route[0]<400?811:191;
        const j=add(1040*r+side,447,213,'nightstand');
        items.push([j,1040*r+side+(r===1?44:-44),r===0?'laptop':stage.props[0]])
      })
    }
    return {platforms,items,fish,lasers,stage}
  }
  return {stages,make,types}
})();
