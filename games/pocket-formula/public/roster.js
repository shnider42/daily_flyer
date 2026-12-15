'use strict'
// Racing numbers, teams and driver names from the 2024 Belgian GP entry list.
// The DFE paint schemes use the team's principal colors without logos.
const Roster=(()=>{
  const teams=[
    ['Ferrari','#fa3635','#ffe783',16,'Charles Leclerc',55,'Carlos Sainz'],
    ['Mercedes','#28e6ca','#d6eeef',44,'Lewis Hamilton',63,'George Russell'],
    ['McLaren','#ff9117','#151a26',4,'Lando Norris',81,'Oscar Piastri'],
    ['Red Bull Racing','#455ac2','#ffdf29',1,'Max Verstappen',11,'Sergio Pérez'],
    ['Aston Martin','#009b75','#d2f444',14,'Fernando Alonso',18,'Lance Stroll'],
    ['Williams','#35a2ff','#fafcff',23,'Alex Albon',2,'Logan Sargeant'],
    ['Alpine','#ff98cc','#297fe7',10,'Pierre Gasly',31,'Esteban Ocon'],
    ['Haas','#f5f5f6','#ff3545',27,'Nico Hülkenberg',20,'Kevin Magnussen'],
    ['RB','#7289ff','#fafbfc',22,'Yuki Tsunoda',3,'Daniel Ricciardo'],
    ['Kick Sauber','#62ed3c','#071310',77,'Valtteri Bottas',24,'Zhou Guanyu']
  ]
  const entries=teams.flatMap(([team,color,accent,...pair])=>[0,2].map(i=>({
    team,color,accent,number:String(pair[i]),name:pair[i+1]
  })))
  const home={name:'Car 42',team:'DFE',number:'42',color:'#d7ff20',accent:'#ffffff'}
  const valid=id=>Number.isInteger(id)&&!!entries[id]
  function grid(drivers=[]){
    const host=valid(drivers[0])?drivers[0]:null
    let guest=valid(drivers[1])?drivers[1]:null
    if(guest===host&&guest!==null)guest=guest^1
    const reserved=[host,guest].filter(valid).map(i=>i>>1)
    const lineup=teams.map((t,i)=>i*2+(i%2)).filter(i=>!reserved.includes(i>>1))
    return [...lineup.slice(0,4).map(i=>entries[i]),entries[guest]||entries[lineup[4]],entries[host]||home]
  }
  return {home,entries,valid,grid}
})()
