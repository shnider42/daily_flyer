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
  // Fictional racecraft profiles, anchored to a driver number so changing
  // seats or grid size never transfers one opponent's habits to another.
  // Scores from 1 to 5: initiative, late braking, apex, tire care, defense.
  function style(attack,brake,apex,care,defend,note){
    return {attack:(attack-1)/4,brake:(brake-1)/4,apex:(apex-1)/4,
      care:(care-1)/4,defend:(defend-1)/4,note}
  }
  const styles={
    16:style(5,5,4,2,3,'Attacks small gaps and brakes late into the apex.'),
    44:style(3,4,3,5,4,'Protects the tires and covers the inside under pressure.'),
    63:style(4,4,5,3,4,'Turns in tight and defends the inside early.'),
    12:style(5,3,4,1,2,'Goes for the first opening and pushes on worn tires.'),
     1:style(4,3,2,4,2,'Takes a wider arc and saves tires for the finish.'),
    81:style(3,4,5,4,3,'Waits for a clear run and clips the apex.'),
     3:style(5,5,5,2,5,'Brakes deep, hugs the inside and defends it firmly.'),
     6:style(4,5,2,2,2,'Brakes late on a wide line and commits early to passes.'),
    14:style(2,4,4,4,5,'Picks passing chances carefully and guards the inside.'),
    18:style(3,2,2,3,4,'Brakes early and holds a wide arc in clean air.'),
    23:style(2,2,3,5,4,'Leaves room under braking and runs long on tires.'),
    55:style(3,3,4,5,3,'Holds a tight line and stretches the stint.'),
    10:style(4,4,3,2,3,'Looks for early openings and carries speed into bends.'),
    43:style(5,4,2,1,3,'Attacks on a wide line and spends tire grip freely.'),
    31:style(3,5,4,3,5,'Defends the inside and brakes at the last moment.'),
    87:style(4,3,5,2,2,'Cuts a tight apex and moves quickly into open space.'),
    30:style(5,4,3,2,5,'Challenges small gaps and fights to hold the inside.'),
    41:style(4,2,4,2,1,'Moves out early to pass and leaves room in defense.'),
    27:style(2,5,2,3,3,'Waits for a speed advantage and brakes deep on a wide line.'),
     5:style(2,2,5,4,2,'Slows early to hold a tight line and preserve grip.'),
    11:style(1,3,2,5,3,'Waits for a big opening and saves tires for long runs.'),
    77:style(2,3,1,4,1,'Uses the widest arc and leaves space for a faster car.')
  }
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
  return {home,entries,valid,grid,size,saved,styles}
})()
