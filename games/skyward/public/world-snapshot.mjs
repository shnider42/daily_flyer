// Relay worlds share a 64 KiB / 6,000-node envelope. Reserve space for the
// network wrapper and keep mission, pilot, damage and target state intact.
// Only published visual samples are reduced; the host retains every entity.
export const WORLD_SNAPSHOT_BYTES = 60 * 1024;
export const WORLD_SNAPSHOT_NODES = 5600;
const encoder = new TextEncoder();
const bytes = value => encoder.encode(JSON.stringify(value)).length;
function nodes(value) {
  if (!value || typeof value !== 'object') return 1;
  return 1 + Object.values(value).reduce((total, child) => total + nodes(child), 0);
}

export function boundedWorldSnapshot(value, pilots = []) {
  const json = JSON.stringify(value), snapshot = JSON.parse(json);
  let size = encoder.encode(json).length, count = nodes(snapshot);
  const over = () => size > WORLD_SNAPSHOT_BYTES || count > WORLD_SNAPSHOT_NODES;
  const remove = (items, index) => {
    const item = items[index];
    size -= bytes(item) + (items.length > 1 ? 1 : 0); count -= nodes(item);
    items.splice(index, 1);
  };
  // Nuclear effects also carry the blast-wave presentation and stay visible.
  for (let i = 0; over() && i < snapshot.effects.length;) {
    if (snapshot.effects[i].type === 'nuclear') i++;
    else remove(snapshot.effects, i);
  }
  for (let i = 0; over() && i < snapshot.projectiles.length;) {
    if (snapshot.projectiles[i].type === 'bullet') remove(snapshot.projectiles, i);
    else i++;
  }
  // In an extreme missile-heavy world, retain the threats nearest any pilot.
  // Damage and inventory still arrive in authoritative participant state.
  if (over()) {
    const distance = projectile => pilots.length ? Math.min(...pilots.map(p =>
      Math.hypot(p.x - projectile.x, p.y - projectile.y, p.z - projectile.z))) : 0;
    const expendable = snapshot.projectiles.filter(p => !p.payload || p.payload === 'conventional')
      .map(projectile => ({ projectile, distance: distance(projectile) }))
      .sort((a, b) => b.distance - a.distance);
    for (const { projectile } of expendable) {
      if (!over()) break;
      const index = snapshot.projectiles.indexOf(projectile);
      if (index >= 0) remove(snapshot.projectiles, index);
    }
  }
  return snapshot;
}
