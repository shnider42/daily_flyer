'use strict'
// A board key always includes class and start format. Only the ten quickest
// clean efforts per board live here. The server keeps one best per browser.
const LapRecords=(()=>{
  const format=ms=>ms==null?'—':Math.floor(ms/60000)+':'+(ms%60000/1000).toFixed(3).padStart(6,'0')
  const delta=ms=>(ms<0?'−':'+')+(Math.abs(ms)/1000).toFixed(3)
  const key=b=>[b.series,b.track,b.mode].join('.')
  const validAlias=s=>typeof s==='string'&&/^[a-zA-Z0-9 _-]{2,12}$/.test(s)&&s===s.trim()
  const aliasFor=token=>'Racer '+token.slice(-4).toUpperCase()
  function create(storage,random,send,changed){
    let durable=true
    const memory=new Map(),cache=new Map()
    function get(k){
      try{return memory.get(k)??storage.getItem('pf.records.'+k)}
      catch{durable=false;return memory.get(k)}
    }
    function set(k,value){
      try{storage.setItem('pf.records.'+k,value);memory.delete(k)}
      catch{memory.set(k,value);durable=false}
    }
    let token=get('token')
    if(!/^[a-f0-9]{32}$/.test(token)){
      token=random()
      set('token',token)
    }
    function alias(){const name=get('alias');return validAlias(name)?name:aliasFor(token)}
    function shared(){return get('share')!=='off'}
    function history(b){
      try{
        const rows=JSON.parse(get(key(b))||'[]')
        return rows.filter(r=>r?.ms>0&&Number.isSafeInteger(r.ms)&&Array.isArray(r.splits)).slice(0,10)
      }catch{return []}
    }
    function status(b){
      const id=key(b)
      if(!cache.has(id))cache.set(id,{rows:[],personal:null,loading:false,loaded:false,error:false,seq:0})
      return cache.get(id)
    }
    function readPending(b){
      try{return JSON.parse(get('pending.'+key(b))||'null')}catch{return null}
    }
    async function refresh(b){
      const view=status(b),entry=shared()?readPending(b):null
      // Never let a slow read undo a newer write or a changed filter.
      if(view.loading&&(!entry||view.posting===entry.ms))return
      const seq=++view.seq
      view.loading=true;view.posting=entry?.ms;view.error=false
      changed(b)
      try{
        const data=await send(b,token,entry)
        if(view.seq!==seq)return
        if(!Array.isArray(data.rows))throw Error('Bad response')
        if(entry){
          view.warning=''
          if(readPending(b)?.ms===entry.ms)set('pending.'+key(b),'null')
        }
        view.rows=data.rows;view.personal=data.personal;view.loaded=true
      }catch(error){
        if(view.seq===seq){
          if(entry&&error?.rejected){
            if(readPending(b)?.ms===entry.ms)set('pending.'+key(b),'null')
            view.warning='Local only · replay did not verify'
          }else view.error=true
        }
      }
      finally{
        if(view.seq===seq){view.loading=false;changed(b)}
      }
    }
    function finish(b,result,makeProof,tuner){
      if(!result.valid)return false
      const runs=history(b),best=!runs.length||result.ms<runs[0].ms
      // A private result stays private even if sharing is enabled later.
      const pending=readPending(b),view=status(b)
      // An old or unverified local PB must never block a verified attempt.
      // Keep input logs only with pending submissions, never in run history.
      const beaten=makeProof?view.personal?.ms<=result.ms:runs.some(r=>r.shared&&r.ms<=result.ms)
      let submit=shared()&&!beaten&&(!pending||result.ms<pending.ms||makeProof&&!pending.proof)
      let proof
      if(submit&&makeProof){
        proof=makeProof()
        if(!proof){submit=false;view.warning='Local only · restart to record a new replay'}
      }
      const row={ms:result.ms,splits:result.splits,at:Date.now(),alias:alias(),shared:shared()}
      if(b.series==='tuner'&&tuner)row.tuner=tuner
      if(submit)set('pending.'+key(b),JSON.stringify({...row,proof}))
      runs.push(row)
      runs.sort((a,b)=>a.ms-b.ms)
      set(key(b),JSON.stringify(runs.slice(0,10)))
      if(submit||pending&&shared())refresh(b)
      return best
    }
    function share(enabled){
      set('share',enabled?'on':'off')
    }
    return {history,finish,refresh,status,alias,shared,share,get durable(){return durable},
      rename(name){if(!validAlias(name))return false;set('alias',name);return true}}
  }
  return {create,key,format,delta,validAlias}
})()
if(typeof module!=='undefined')module.exports=LapRecords
