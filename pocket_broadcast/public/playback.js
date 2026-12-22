// Only FOLLOW is allowed to replace the selected snap when data arrives.
export const FOLLOW='follow', REPLAY='replay', CATCHUP='catchup';

export function playback({mode,game,behind=0,stale=false,settled=false}){
 const done=game?.state==='post', live=game?.state==='in';
 const count=game?.plays.length||0;
 const lag=behind===0?'Latest play':behind===1?'1 play behind':behind+' plays behind';
 const back=done?'Back to final':stale?'Latest saved':'Go live';
 if(mode!==FOLLOW){
  const auto=mode===CATCHUP;
  const detail=auto?(behind?'Catching up · '+(behind+1)+' left':'Last play'):lag;
  return {label:'Replay',tone:'review',detail,back};
 }
 if(stale)return {label:game?'Saved':'Offline',tone:'delay',detail:'Feed unavailable · retrying'};
 if(done)return {label:'Final',tone:'done',detail:'Game over · '+count+' plays'};
 if(live)return {label:'Live',tone:'live',detail:!count?'Waiting for first play':settled?'Waiting for next play':'Following latest play'};
 return {label:game?'Pregame':'Connecting',tone:'pending',detail:game?'Waiting for kickoff':'Checking the feed'};
}

export function reconcile(plays,selectedId,mode){
 const last=plays.at(-1);
 if(mode===FOLLOW)return {play:last,mode};
 const selected=plays.find(p=>p.id===selectedId);
 // A withdrawn snap can't be played. Stop on the latest with an explicit replay label.
 return selected?{play:selected,mode}:{play:last,mode:REPLAY,withdrawn:true};
}

export function recap(index,count){
 if(count<2)return null;
 return index<count-1?index+1:Math.max(0,count-6);
}
