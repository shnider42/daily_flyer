// Game-only wall resistance. Tracks carry real momentum; touching a wall does
// not destroy it. All changes go through the existing replicated geometry.
import { getSolidWalls } from './building-geometry.mjs';
import { applyEnvironmentBlast, buildingMaterial, structuralOptions } from './destruction.mjs';
import { getVehicleProfile } from './vehicle-profiles.mjs';

const wallDamage = new WeakMap();
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
// Generated perimeter solids inherit their material from the owning building;
// the compact wall records themselves intentionally carry geometry only.
function material(world, wall) {
  const raw = String(wall?.material || '').toLowerCase();
  if (raw === 'metal') return 'reinforced';
  return buildingMaterial(raw ? { material: raw } : (world.buildings || []).find(building => building.id === wall?.buildingId));
}
const strength = (world, wall) => ({ timber: 95, masonry: 180, reinforced: 300 })[material(world, wall)];

export function vehicleImpactEnvironment(state, impact) {
  const options = structuralOptions(state.world.destructionOptions || {
    enabled: state.scenarioConfig?.destruction, durability: state.scenarioConfig?.buildingDurability,
  });
  const wall = impact.wallId && getSolidWalls(state.world).find(w => w.id === impact.wallId);
  let breachAllowed = false;
  if (options.enabled && wall && Number.isFinite(impact.structuralDamage) && impact.structuralDamage > 0) {
    let damage = wallDamage.get(state.world);
    if (!damage) { damage = new Map(); wallDamage.set(state.world, damage); }
    const total = (damage.get(wall.id) || 0) + impact.structuralDamage;
    damage.set(wall.id, Math.min(1000,total));
    breachAllowed = total >= strength(state.world, wall) * options.durability;
    if (breachAllowed) damage.delete(wall.id);
  }
  return applyEnvironmentBlast(state.world,state.destruction,{...impact,breachAllowed,
    powerScale:clamp((impact.structuralDamage || 0)/188,0,3)},options);
}

export function ramVehicleWall(state, vehicle, pose) {
  const profile = getVehicleProfile(vehicle), speed = Math.abs(vehicle.speed || 0);
  if (!profile || !(profile.crush > 0) || speed < 22 || state.scenarioConfig?.destruction === false ||
    state.world.destructionOptions?.enabled === false || !vehicle.operation || state.time < (vehicle.operation.ramReadyAt || 0)) return false;
  const direction = (vehicle.angle || 0) + ((vehicle.speed || 0) < 0 ? Math.PI : 0);
  const nose = {x:pose.x+Math.cos(direction)*(vehicle.hullLength/2+5),y:pose.y+Math.sin(direction)*(vehicle.hullLength/2+5)};
  const candidates = getSolidWalls(state.world).map(wall => ({wall,
    x:clamp(nose.x,wall.x,wall.x+wall.w),y:clamp(nose.y,wall.y,wall.y+wall.h)}))
    .filter(p=>Math.hypot(p.x-nose.x,p.y-nose.y)<12 && material(state.world,p.wall) !== 'reinforced');
  const contact = candidates.sort((a,b)=>Math.hypot(a.x-nose.x,a.y-nose.y)-Math.hypot(b.x-nose.x,b.y-nose.y))[0];
  if (!contact) return false;
  const timber = material(state.world,contact.wall) === 'timber', required = timber ? .32 : .9;
  if (profile.crush * speed / 35 < required) return false;
  vehicle.operation.ramReadyAt = state.time + 1;
  const result = vehicleImpactEnvironment(state,{x:contact.x,y:contact.y,wallId:contact.wall.id,
    radius:90,weapon:'tank-cannon',structuralDamage:strength(state.world,contact.wall)*1.05,
    time:state.time,sourceId:vehicle.id,sourceTeam:vehicle.faction});
  // Breaching absorbs speed. No person or vehicle is shoved through collision.
  vehicle.speed *= .38;
  return result.changed;
}
