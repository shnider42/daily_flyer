// These materials belong to the person, including after their actor is removed
// from a snapshot. They are cosmetic: builds never alter hitboxes or statistics.
const cache = new Map();
const CACHE_LIMIT = 192;
const skins = ['#c39472', '#976c4d', '#d2aa86', '#71513c', '#aa7857', '#805b43', '#bd8d6d', '#614835'];
const hair = ['#2e2a23', '#46392a', '#65503a', '#262825', '#776c57', '#3e3027'];
const military = ['#999878', '#939b7f', '#a49b7d', '#879276', '#aaa284'];
const irregular = ['#a58f70', '#888b76', '#ab957a', '#7d8874', '#9f8069', '#7d8986'];
const clothes = ['#a18f9f', '#7e9a9b', '#b5a586', '#ac8877', '#a1ab8c', '#858ba0', '#a9986f', '#8f7977'];
const civilianTrousers = ['#64645d', '#575f65', '#746c57', '#596554', '#666073', '#756859'];
function identityHash(value) {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function shade(hex, amount) {
  const value = parseInt(hex.slice(1), 16), target = amount > 0 ? 255 : 0, mix = Math.abs(amount);
  const channel = shift => Math.round(((value >> shift) & 255) * (1 - mix) + target * mix).toString(16).padStart(2, '0');
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

/** A corpse carries the source key because its fallback kind can differ from
 * the live actor's missing kind. Old saves still recover identity via actorId. */
export function personAppearanceKey(actor = {}) {
  const saved = typeof actor.appearanceKey === 'string' && actor.appearanceKey.length > 0 && actor.appearanceKey.length <= 256 ? actor.appearanceKey : null;
  if (saved && /^look:[0-9a-f]{8}$/.test(saved)) return saved;
  const identity = saved || `${actor.team}:${actor.actorId ?? actor.id}:${actor.role || actor.kind || ''}`;
  return `look:${identityHash(identity).toString(16).padStart(8, '0')}`;
}

export function personAppearance(actor = {}) {
  const key = personAppearanceKey(actor), seed = identityHash(key), militaryKit = actor.team === 'squad' || actor.team === 'allied';
  const civilian = actor.team === 'civilian' || actor.team === 'survivor';
  // Recipient-relative team presentation may change when following another
  // side. Its material layer must not reuse the old side's cached kit.
  const materialKey = `${key}:${militaryKit ? 'military' : civilian ? 'civilian' : 'irregular'}:${actor.role || ''}`;
  if (cache.has(materialKey)) {
    const appearance = cache.get(materialKey); cache.delete(materialKey); cache.set(materialKey, appearance); return appearance;
  }
  const palette = militaryKit ? military : civilian ? clothes : irregular;
  const uniform = palette[seed % palette.length];
  const trousers = civilian ? civilianTrousers[(seed >>> 9) % civilianTrousers.length] : shade(uniform, -.12 - (seed % 3) * .035);
  const skin = skins[(seed >>> 4) % skins.length];
  const gear = militaryKit ? ['#555f46', '#696b50', '#61654b'][(seed >>> 12) % 3] : ['#615c47', '#6e6650', '#555e4b'][(seed >>> 12) % 3];
  const boots = militaryKit ? ['#454739', '#625c45', '#393f34'][(seed >>> 17) % 3] : '#403e33';
  const appearance = Object.freeze({
    key, materialKey, seed, military: militaryKit, civilian,
    uniform, clothLight: shade(uniform, .22), clothDark: shade(uniform, -.24),
    trousers, trouserLight: shade(trousers, .18), trouserDark: shade(trousers, -.25),
    skin, skinLight: shade(skin, .17), skinDark: shade(skin, -.22),
    hair: hair[(seed >>> 8) % hair.length],
    gear, gearLight: shade(gear, .25), gearDark: shade(gear, -.27),
    boots, bootLight: shade(boots, .2), outline: '#2c322a',
    scarf: ['#afa58a', '#9b927a', '#b5aa90', '#8b8c77'][(seed >>> 21) % 4],
    headwear: militaryKit ? 'helmet' : civilian ? ((seed >>> 14) % 4 === 0 ? 'wrap' : 'bare') : ['bare', 'cap', 'wrap'][(seed >>> 14) % 3],
    width: .91 + ((seed >>> 18) % 6) * .042,
    length: .94 + ((seed >>> 25) % 5) * .035,
    headScale: .96 + ((seed >>> 15) % 3) * .035,
    phase: ((seed >>> 22) % 32) * Math.PI / 16,
    pattern: militaryKit ? (seed >>> 6) % 3 : 0,
    sleeves: !militaryKit && (seed >>> 20) % 3 === 0 ? 'rolled' : 'long',
    civilianStyle: ['shirt', 'jacket', 'tunic'][(seed >>> 23) % 3],
    pack: militaryKit && (actor.role === 'medic' || actor.role === 'grenadier' || actor.role === 'anti_tank' || (seed >>> 11) % 3 === 0),
  });
  // Evict one old identity, rather than making every visible person rebuild
  // their materials at once during a crowded, long-running operation.
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(materialKey, appearance);
  return appearance;
}
