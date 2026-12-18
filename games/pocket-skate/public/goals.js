import {rooms,gaps} from './parks.js'
export const newStats=()=>({
 score:0,flip:0,combo:0,clean:0,run:0,maxTricks:0,total:0,flips:0,grabs:0,late:0,spin:0,
 variety:0,manual:0,grind:0,vert:0,height:0,distance:0,hang:0,speed:0,
 perfect:0,bounce:0,switch:0,rails:0,gaps:0,letters:0,tape:0,cones:0,uniqueRails:0,
 flipRail:0,railFlip:0,flipGrab:0,manualFlip:0,flipManual:0,vertGrab:0,
 doubleFlip:0,link:0,quick:0,nose:0,scoop:0,gapSpin:0,master:0,bailDistance:0
})
const courses=[
 [
  ['flip','First flick','Land a kickflip. Flick left as you pop.',1],
  ['manual','Wheelie good','Balance a manual for 8 metres.',8,'m'],
  ['grind','Ride the pier','Slide 7 metres on one rail.',7,'m'],
  ['vert','Above the lip','Ride a curved wall at speed and land the return.',1],
  ['clean','Clean sheet','Land 5 lines without a bail.',5]
 ],[
  ['combo','Punch clock','Bank 1,300 points in one combo.',1300],
  ['spin','Half cab','Land an aerial 180° or more.',180,'°'],
  ['uniqueRails','Steel tour','Ride 3 different rails in one visit.',3],
  ['railFlip','Welded','Flip out of a grind and land it.',1],
  ['distance','Freight train','Travel 11 metres in a single jump.',11,'m']
 ],[
  ['nose','On the nose','Land 3 tricks from the Nose page.',3],
  ['flipGrab','Snatch','Link a flip and a grab in the same jump.',1],
  ['quick','Rush hour','Bank 2,500 in the first 2 minutes. Restart to retry.',2500],
  ['flipManual','Smooth operator','Land a flip straight into a manual.',1],
  ['variety','Mix tape','Land 8 different tricks this visit.',8]
 ],[
  ['height','Tree line','Get 4 metres above the takeoff point.',4,'m'],
  ['vertGrab','High five','Grab the board on a vert air.',1],
  ['late','Better late','Land a late flip. Scoop in the air.',1],
  ['manualFlip','Trail mix','Flip out of a manual.',1],
  ['bailDistance','Yard sale','Wipe out after 8 metres in the air.',8,'m']
 ],[
  ['gapSpin','Twist ending','Spin at least 180° across a named gap.',1],
  ['link','Full feature','Link a grind, a manual and a flip in one combo.',1],
  ['maxTricks','Encore','Bank 6 tricks in a single line.',6],
  ['scoop','Deep cut','Land 4 tricks from the Scoop page.',4],
  ['perfect','Standing ovation','Stick 5 perfect landings. Match your rotation and finish the trick early.',5]
 ]
]
export function goalsFor(id){
 return [
 ['score','Local hero','Score '+((id+1)*2500).toLocaleString('en-US')+' points in a session.',2500*(id+1)],
 ['letters','Spell SHRED','Collect the five floating letters in any order.',5],
 ['cones','Public nuisance','Knock over all three traffic cones.',3],
 ['gaps','Mind the gaps','Clear '+gaps[id].join(' and ')+'.',2],
 ['tape','Secret footage','Find the hidden tape inside '+rooms[id]+'.',1],
 ...courses[id]
 ].map(([key,name,desc,target,unit=''])=>({key,name,desc,target,unit}))
}
