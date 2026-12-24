import { apply, fresh, Invalid, type Role, type Family, type Action } from "./family.ts";

type Input={id?:string; version?:number; role?:Role; action?:Action; invite?:string};
type Pair={id:string; version:number; member_role:Role; state:Family};
export class Conflict extends Error {}
const conflict=()=>{throw new Conflict("Activity changed. Review the latest updates and try again.")};

// Server-side only. The identity comes from a verified DFE session, never from the request body.
export async function sync(sql:any,uid:string,input:Input) {
  const a=input.action;
  return await sql.begin(async(tx:any)=>{
    const now=Date.now();
    if(a){
      // Serialize writes from one account. The pair row lock orders the two participants.
      await tx`select pg_advisory_xact_lock(41712, hashtext(${uid}))`;
    }
    const [current]:Pair[]=await tx`select p.id,p.version,p.state,m.member_role
      from herewith.members m join herewith.pairs p on p.id=m.pair_id where m.account=${uid}
      ${a?tx`for update of p`:tx``}`;
    const view=(p:Pair)=>({mode:p.member_role,version:p.version,data:p.state,id:p.id,now});
    if(current) {
      if(!a)return view(current);
      if(input.id!==current.id||input.version!==current.version) return conflict();
      if(input.role!==current.member_role)throw new Invalid("This action isn’t available to your role.");
      if(a.type==="unlink"){
        await tx`delete from herewith.pairs where id=${current.id}`;
        return {mode:"demo",now};
      }
      const state=apply(current.state,current.member_role,a,now);
      const [saved]=await tx`update herewith.pairs set state=${tx.json(state)},version=version+1
        where id=${current.id} and version=${current.version} returning version`;
      if(!saved)return conflict();
      return view({...current,state,version:saved.version});
    }
    if(a && input.id!=="demo")return conflict();
    if(a?.type==="join"){
      if(typeof a.value!=="string"||!/^[a-f0-9]{32}$/.test(a.value))throw new Invalid("Paste the entire pairing code.");
      const [match]=await tx`delete from herewith.invites where code=${a.value}::uuid and owner_id<>${uid} and expires>now() returning owner_id`;
      if(!match)throw new Invalid("The code is expired, already used or belongs to you.");
      const state=fresh(now,false);
      const [pair]=await tx`insert into herewith.pairs(state) values (${tx.json(state)}) returning id,version`;
      await tx`insert into herewith.members(account,pair_id,member_role) values
        (${match.owner_id},${pair.id},'caregiver'),(${uid},${pair.id},'client')`;
      await tx`delete from herewith.invites where owner_id=${uid}`;
      return view({...pair,member_role:"client",state});
    }
    if(a?.type==="invite"){
      const result=await tx`insert into herewith.invites(owner_id) values(${uid})
        on conflict(owner_id) do update set code=excluded.code,expires=excluded.expires
        where invites.expires<=now() returning owner_id`;
      if(!result.length)return conflict();
    }else if(a?.type==="revoke"){
      if(!input.invite||!/^[a-f0-9]{32}$/.test(input.invite))return conflict();
      const result=await tx`delete from herewith.invites where owner_id=${uid} and code=${input.invite}::uuid returning owner_id`;
      if(!result.length)return conflict();
    }else if(a)throw new Invalid("This pairing is no longer available.");
    const [inv]=await tx`select replace(code::text,'-','') as code,expires from herewith.invites where owner_id=${uid} and expires>now()`;
    return {mode:"demo",now,...(inv?{invite:inv.code,expires:new Date(inv.expires).getTime()}:{})};
  });
}
