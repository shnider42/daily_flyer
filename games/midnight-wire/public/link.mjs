// Seat secrets stay out of invite URLs, server logs and permanent browser storage.
async function request(path,data,signal){
  const response=await fetch('/api/'+path,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(data),signal:signal||AbortSignal.timeout(30000)
  });
  const result=await response.json();
  if(!response.ok) throw Object.assign(new Error(result.error),{status:response.status});
  return result;
}
const key='mw-seat-v1';
function store(data){
  try {
    if(data)sessionStorage.setItem(key,JSON.stringify(data));
    else sessionStorage.removeItem(key);
  }catch{}
}
export function savedSeat(){
  try {return JSON.parse(sessionStorage.getItem(key))} catch {return null}
}
export function openRoom(start, onState, onError, onLink){
  let seat=null, revision=-1, version, closed=false, pending=false, controller;
  function update(view){
    if(closed||view.revision<=revision)return;
    const first=revision<0;
    revision=view.revision;
    version=view.version;
    onState(view,first);
  }
  function expired(err){
    if(closed)return true;
    if([403,404].includes(err.status)){
      close(false);
      onError('This room closed or expired. Start another game to reconnect.',true);
      return true;
    }
    return false;
  }
  async function poll(){
    let delay=600;
    while(!closed){
      try{
        controller=new AbortController();
        const since=revision;
        const signal=AbortSignal.any ? AbortSignal.any([controller.signal,AbortSignal.timeout(27000)]) : controller.signal;
        const state=await request('view',{...seat,revision:since},signal);
        if(closed)return;
        onLink(true);
        // Duplicated tabs can inherit a seat and displace its open poll.
        if(state.revision===since) await new Promise(resolve=>setTimeout(resolve,900));
        update(state);
        delay=600;
      }catch(err){
        if(expired(err))return;
        if(err.name==='AbortError')continue;
        onLink(false);
        await new Promise(resolve=>setTimeout(resolve,delay));
        delay=Math.min(5000,delay*2);
      }
    }
  }
  async function send(type,value){
    if(closed||pending||!seat)return;
    pending=true;
    try{update(await request('act',{...seat,action:{type,value,version}}))}
    catch(err){
      if(!expired(err)){
        onError(err.status ? err.message : 'Transmission interrupted. Checking the last move.');
        controller?.abort();
      }
    }finally{pending=false}
  }
  function close(leave=true){
    closed=true;
    controller?.abort();
    store(null);
    if(seat&&leave)request('leave',seat).catch(()=>{});
  }
  async function ready(){
    try{
      const {code,token,state}=start.token ? {...start,state:await request('view',start)} :
        await request(start.mode?'create':'join',start);
      if(closed){request('leave',{code,token}).catch(()=>{});return}
      seat={code,token};
      store(seat);
      update(state);
      poll();
    }catch(err){
      if(closed)return;
      if(start.token && [403,404].includes(err.status)) store(null);
      onError(err.status ? err.message : 'Couldn’t reach the switchboard. Try again.',true);
    }
  }
  ready();
  return {send,close,refresh(){controller?.abort()}};
}
