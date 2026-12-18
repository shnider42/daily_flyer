// Directions are clockwise from twelve o'clock on the board stick.
export const arrows = ['↑','↗','→','↘','↓','↙','←','↖']
export const pages = [
 ['Flatground','Tap for an ollie, or flick the board pad. Hold first for a higher pop.','Space or arrow keys','A or right stick'],
 ['Scoop','Drag down first, then sweep through to the final direction and let go.','E + arrows','RT + right stick'],
 ['Nose','Drag up first, sweep to the final direction and release.','Q + arrows','LT + right stick'],
 ['Grabs','Flick the board pad in the air once the board comes back to your feet.','Arrows in air','Right stick in air'],
 ['Late flips','In the air, scoop down then flick. Get big air first.','E + arrows in air','RT + stick in air'],
 ['Grinds','Tap Rail to lock onto a nearby rail, or flick Rail for a variation. Jump to exit.','R + arrows','RB + right stick'],
 ['Manuals','Tap Manual or flick it in a direction. Steer gently to balance. Tap again to finish.','F + arrows','LB + right stick'],
 ['Spins','Steer in the air, then release near a half or full turn. Land facing either direction.','A / D in air','Left stick in air']
]
// [name, roll turns, board yaw turns, pitch turns, duration in seconds, base score]
const moves=[
 [['Ollie',0,0,0,.27,50],['Varial heelflip',-1,.5,0,.51,250],['Heelflip',-1,0,0,.39,160],['Frontside pop shove-it',0,.5,0,.36,130],['Nollie',0,0,0,.31,90],['Pop shove-it',0,-.5,0,.36,130],['Kickflip',1,0,0,.39,160],['Varial kickflip',1,-.5,0,.51,250]],
 [['Impossible',0,-.08,-1,.61,380],['Laser flip',-1,1,0,.63,440],['Double heelflip',-2,0,0,.59,340],['Hardflip',1,.5,0,.54,320],['360 shove-it',0,-1,0,.48,260],['Inward heelflip',-1,-.5,0,.54,320],['Double kickflip',2,0,0,.59,340],['Tre flip',1,-1,0,.61,420]],
 [['Nollie impossible',0,.08,1,.62,420],['Nollie laser flip',-1,1,0,.66,480],['Nollie heel',-1,0,0,.44,210],['Nollie front shove',0,.5,0,.4,170],['Nollie 360 shove',0,1,0,.54,320],['Nollie shove-it',0,-.5,0,.4,170],['Nollie flip',1,0,0,.44,210],['Nollie tre flip',1,-1,0,.65,470]],
 ['Nosegrab','Japan air','Indy','Stalefish','Tailgrab','Method','Melon','Mute'].map((n,i)=>[n,0,0,0,[.32,.47,.31,.38,.32,.48,.34,.36][i],230+i*12]),
 [['Late impossible',0,0,-1,.52,490],['Late varial heel',-1,.5,0,.46,420],['Late heelflip',-1,0,0,.35,330],['Late front shove',0,.5,0,.32,280],['Late 360 shove',0,1,0,.44,390],['Late shove-it',0,-.5,0,.32,280],['Late kickflip',1,0,0,.35,330],['Late varial flip',1,-.5,0,.46,420]],
 ['50-50','Crooked grind','Boardslide','Smith grind','5-0','Feeble grind','Lipslide','Noseslide'].map((n,i)=>[n,0,0,0,0,100+15*i]),
 ['Manual','One-foot nose manual','Casper','Hang ten','Nose manual','Spacewalk','Anti-Casper','One-foot manual'].map((n,i)=>[n,0,0,0,0,80+18*i]),
 [180,360,540,720].map((n,i)=>[n+'°',0,0,0,0,[180,420,780,1250][i]])
]
export const tricks=moves.flatMap((m,group)=>m.map(([name,roll,shove,pitch,duration,points],pose)=>({
 id:group*8+pose,name,group,pose,roll,shove,pitch,duration,points,
 kind:group===0 && (pose===0 || pose===4)?'pop':['flip','flip','flip','grab','flip','grind','manual','special'][group]
})))
