import {worldRadius} from './routes.js';

// Persist the discoveries and walking position of each outing. Old gardens start at the trailhead.
export function validTrips(records) {
  return Array.isArray(records) && records.length===3 && records.every((entry,i)=>{
    if(entry===null)return true;
    const {x,z,found}=entry;
    return Object.keys(entry).length===3 && Number.isFinite(x)&&Number.isFinite(z)&&
      Math.hypot(x,z)<=worldRadius(i)+.01 && Array.isArray(found) && found.length<=30 &&
      found.every(n=>Number.isInteger(n)&&n>=0&&n<30) && new Set(found).size===found.length;
  });
}
export function resumeTrip(save,area,things) {
  if(!validTrips(save.trips))save.trips=[null,null,null];
  let trip=save.trips[area];
  if(!trip || trip.found.length===things.length){
    trip=save.trips[area]={x:.66,z:5.8,found:[]};
  }
  things.forEach((item,i)=>{item.found=trip.found.includes(i);item.index=i});
  return trip;
}
export function collect(save,area,item) {
  if(item.found)return false;
  item.found=true;
  save.trips[area].found.push(item.index);
  return true;
}
