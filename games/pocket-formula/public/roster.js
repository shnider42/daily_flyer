'use strict'
// 2026 opening line-up. Original team-inspired colors, equal performance.
const Roster=(()=>{
  const teams=[
    ['Ferrari','#fa3635','#ffe783',16,'Charles Leclerc',44,'Lewis Hamilton'],
    ['Mercedes','#28e6ca','#d6eeef',63,'George Russell',12,'Kimi Antonelli'],
    ['McLaren','#ff9117','#151a26',1,'Lando Norris',81,'Oscar Piastri'],
    ['Red Bull Racing','#455ac2','#ffdf29',3,'Max Verstappen',6,'Isack Hadjar'],
    ['Aston Martin','#009b75','#d2f444',14,'Fernando Alonso',18,'Lance Stroll'],
    ['Williams','#35a2ff','#fafcff',23,'Alex Albon',55,'Carlos Sainz'],
    ['Alpine','#ff98cc','#297fe7',10,'Pierre Gasly',43,'Franco Colapinto'],
    ['Haas','#f5f5f6','#ff3545',31,'Esteban Ocon',87,'Oliver Bearman'],
    ['Racing Bulls','#7289ff','#fafbfc',30,'Liam Lawson',41,'Arvid Lindblad'],
    ['Audi','#b8c1cc','#ff422d',27,'Nico Hülkenberg',5,'Gabriel Bortoleto'],
    ['Cadillac','#3b414f','#f8fbff',11,'Sergio Pérez',77,'Valtteri Bottas']
  ]
  const entries=teams.flatMap(([team,color,accent,...pair])=>[0,2].map(i=>({
    team,color,accent,number:String(pair[i]),name:pair[i+1]
  })))
  const home={name:'Car 42',team:'DFE',number:'42',color:'#d7ff20',accent:'#ffffff'}
  const valid=id=>Number.isInteger(id)&&!!entries[id]
  const sizes=[6,12,22]
  const size=n=>sizes.includes(n)?n:22
  // The previous garage saved array offsets. Migrate by driver, so a team
  // change or reassigned racing number never silently selects a stranger.
  const oldGrid=[0,11,1,2,4,5,6,20,8,9,10,null,12,14,18,null,null,null,21,null]
  function saved(key,legacy){
    if(key){const id=entries.findIndex(c=>c.number===key);return valid(id)?id:null}
    return oldGrid[legacy]??null
  }
  function grid(drivers=[],gridSize){
    const host=valid(drivers[0])?drivers[0]:null
    let guest=valid(drivers[1])?drivers[1]:null
    if(guest===host&&guest!==null)guest^=1
    const seats=[entries[host]||home]
    if(drivers.length>1 && (guest!==null||host!==null))seats.unshift(entries[guest]||home)
    // Mix team colors through the pack and spread small grids across teams.
    // If both players choose #42, the guest takes the last available car.
    const field=[],seen=new Set(seats.map(c=>c.team))
    for(let pass=0;pass<2;pass++){
      teams.forEach((_,i)=>{
        for(const side of [i%2,1-i%2]){
          const car=entries[i*2+side]
          if(seen.has(car.team)!==!!pass||seats.includes(car)||field.includes(car))continue
          field.push(car)
          seen.add(car.team)
        }
      })
    }
    return field.slice(0,size(gridSize)-seats.length).concat(seats)
  }
  return {home,entries,valid,grid,size,saved}
})()
