// Fictional, deliberately asymmetric game vehicles. Armor/caliber are readable
// game values, not a model of a real vehicle or weapon system.
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };

export const VEHICLE_CLASSES = freeze(['recon', 'light', 'medium', 'heavy', 'apc']);
export const VEHICLE_DIFFICULTIES = freeze(['basic', 'medium', 'hardcore']);
export const VEHICLE_AMMO_TYPES = freeze(['AP', 'HE', 'SMOKE', 'FLARE']);

function profile(id, name, faction, role, data) {
  return { id, name, faction, class: role, role, kind: role === 'apc' ? 'apc' : 'tank',
    passengerCount: 0, hullLength: 94, hullWidth: 56, fuel: 100,
    startSeconds: 1.8, unloadSeconds: 1.2, range: 1500,
    ammo: { AP: 16, HE: 12, SMOKE: 5, FLARE: 0 }, mgAmmo: 240,
    ...data };
}

export const VEHICLE_PROFILES = freeze(Object.fromEntries([
  profile('blue-recon', 'Kestrel', 'blue', 'recon', {
    trait: 'Longest flare coverage and fast reverse.', weakness: 'Thin armor; light cannon struggles against armor.',
    mass: 12, caliber: 40, armor: { front: 30, side: 18, rear: 12 }, maxHp: 225,
    forwardSpeed: 128, reverseSpeed: 70, acceleration: 67, brake: 105, turnRate: 1.55, turretRate: 1.7,
    gears: 5, shiftSeconds: .65, reloadSeconds: 3.1, hullLength: 76, hullWidth: 42,
    apDamage: 62, penetration: 82, heDamage: 105, blastRadius: 79, structuralDamage: 70,
    flareRadius: 560, flareSeconds: 18, crush: 0, ammo: { AP: 16, HE: 18, SMOKE: 6, FLARE: 5 },
  }),
  profile('red-recon', 'Viper', 'red', 'recon', {
    trait: 'Fastest road speed and a quick loading cannon.', weakness: 'Shorter flare coverage and poor reverse.',
    mass: 10, caliber: 37, armor: { front: 25, side: 16, rear: 10 }, maxHp: 210,
    forwardSpeed: 140, reverseSpeed: 48, acceleration: 74, brake: 112, turnRate: 1.6, turretRate: 1.8,
    gears: 6, shiftSeconds: .55, reloadSeconds: 2.6, hullLength: 73, hullWidth: 40,
    apDamage: 54, penetration: 74, heDamage: 94, blastRadius: 75, structuralDamage: 60,
    flareRadius: 470, flareSeconds: 15, crush: 0, ammo: { AP: 20, HE: 20, SMOKE: 4, FLARE: 6 },
  }),
  profile('blue-light', 'Jackal', 'blue', 'light', {
    trait: 'Quick flanking, traverse and follow-up shots.', weakness: 'Cannot penetrate heavy frontal armor.',
    mass: 21, caliber: 57, armor: { front: 65, side: 38, rear: 25 }, maxHp: 300,
    forwardSpeed: 110, reverseSpeed: 52, acceleration: 54, brake: 88, turnRate: 1.28, turretRate: 1.5,
    gears: 5, shiftSeconds: .72, reloadSeconds: 3.8, hullLength: 85, hullWidth: 48,
    apDamage: 88, penetration: 143, heDamage: 140, blastRadius: 100, structuralDamage: 106, crush: .38,
  }),
  profile('red-light', 'Marten', 'red', 'light', {
    trait: 'Heavier light cannon and stronger frontal plating.', weakness: 'Slower traverse, reload and reverse than Jackal.',
    mass: 25, caliber: 65, armor: { front: 80, side: 42, rear: 24 }, maxHp: 325,
    forwardSpeed: 101, reverseSpeed: 39, acceleration: 47, brake: 80, turnRate: 1.12, turretRate: 1.2,
    gears: 4, shiftSeconds: .86, reloadSeconds: 4.5, hullLength: 88, hullWidth: 49,
    apDamage: 102, penetration: 151, heDamage: 151, blastRadius: 105, structuralDamage: 118, crush: .44,
  }),
  profile('blue-medium', 'Warden', 'blue', 'medium', {
    trait: 'Balanced armor, responsive turret and reliable reverse.', weakness: 'Less frontal armor and punch than Bastion.',
    mass: 39, caliber: 90, armor: { front: 116, side: 76, rear: 45 }, maxHp: 430,
    forwardSpeed: 87, reverseSpeed: 42, acceleration: 33, brake: 61, turnRate: .91, turretRate: 1.17,
    gears: 5, shiftSeconds: .95, reloadSeconds: 5.4,
    apDamage: 153, penetration: 213, heDamage: 191, blastRadius: 119, structuralDamage: 188, crush: .76,
  }),
  profile('red-medium', 'Bastion', 'red', 'medium', {
    trait: 'Strong frontal armor and a harder-hitting main gun.', weakness: 'Weak rear armor, slower traverse and reload.',
    mass: 44, caliber: 100, armor: { front: 132, side: 72, rear: 38 }, maxHp: 455,
    forwardSpeed: 80, reverseSpeed: 30, acceleration: 29, brake: 55, turnRate: .83, turretRate: .94,
    gears: 4, shiftSeconds: 1.1, reloadSeconds: 6.3, hullLength: 98, hullWidth: 58,
    apDamage: 177, penetration: 228, heDamage: 208, blastRadius: 124, structuralDamage: 207, crush: .83,
  }),
  profile('blue-heavy', 'Bulwark', 'blue', 'heavy', {
    trait: 'Strong side protection and a controllable heavy turret.', weakness: 'Slow acceleration; expensive and fuel hungry.',
    mass: 65, caliber: 120, armor: { front: 235, side: 157, rear: 83 }, maxHp: 620,
    forwardSpeed: 62, reverseSpeed: 26, acceleration: 19, brake: 39, turnRate: .62, turretRate: .82,
    gears: 6, shiftSeconds: 1.3, reloadSeconds: 7.6, startSeconds: 2.6, hullLength: 108, hullWidth: 65,
    apDamage: 230, penetration: 294, heDamage: 240, blastRadius: 139, structuralDamage: 285, crush: 1.15,
    ammo: { AP: 14, HE: 10, SMOKE: 6, FLARE: 0 },
  }),
  profile('red-heavy', 'Hammer', 'red', 'heavy', {
    trait: 'Best frontal protection and devastating single shells.', weakness: 'Longest reload, sluggish turret and exposed rear.',
    mass: 73, caliber: 130, armor: { front: 258, side: 135, rear: 70 }, maxHp: 650,
    forwardSpeed: 57, reverseSpeed: 20, acceleration: 16, brake: 34, turnRate: .53, turretRate: .65,
    gears: 3, shiftSeconds: 1.45, reloadSeconds: 8.7, startSeconds: 3, hullLength: 114, hullWidth: 67,
    apDamage: 260, penetration: 314, heDamage: 257, blastRadius: 145, structuralDamage: 315, crush: 1.3,
    ammo: { AP: 12, HE: 10, SMOKE: 4, FLARE: 0 },
  }),
  profile('blue-apc', 'Wayfarer', 'blue', 'apc', {
    trait: 'Six protected passenger places; fast loading support gun.', weakness: 'Light armor and limited anti-armor capability.',
    mass: 23, caliber: 30, armor: { front: 49, side: 30, rear: 18 }, maxHp: 295,
    forwardSpeed: 101, reverseSpeed: 43, acceleration: 42, brake: 76, turnRate: 1.08, turretRate: 1.6,
    gears: 6, shiftSeconds: .8, reloadSeconds: 1.9, hullLength: 90, hullWidth: 48,
    apDamage: 45, penetration: 65, heDamage: 77, blastRadius: 63, structuralDamage: 52, crush: .3,
    passengerCount: 6, ammo: { AP: 30, HE: 32, SMOKE: 8, FLARE: 0 }, mgAmmo: 400,
  }),
  profile('red-apc', 'Bison', 'red', 'apc', {
    trait: 'Eight passenger places and stronger support shells.', weakness: 'More weight, slower acceleration and reverse.',
    mass: 29, caliber: 35, armor: { front: 61, side: 36, rear: 20 }, maxHp: 335,
    forwardSpeed: 90, reverseSpeed: 31, acceleration: 35, brake: 65, turnRate: .94, turretRate: 1.35,
    gears: 4, shiftSeconds: .98, reloadSeconds: 2.3, hullLength: 98, hullWidth: 51,
    apDamage: 55, penetration: 78, heDamage: 88, blastRadius: 71, structuralDamage: 64, crush: .4,
    passengerCount: 8, ammo: { AP: 26, HE: 30, SMOKE: 6, FLARE: 0 }, mgAmmo: 360,
  }),
].map(value => [value.id, value])));

export function getVehicleProfile(vehicleOrId) {
  const id = typeof vehicleOrId === 'string' ? vehicleOrId : vehicleOrId?.profileId;
  return Object.hasOwn(VEHICLE_PROFILES, id) ? VEHICLE_PROFILES[id] : null;
}
export function profileForTeam(team, role = 'medium') {
  return VEHICLE_PROFILES[`${['red', 'enemy'].includes(team) ? 'red' : 'blue'}-${VEHICLE_CLASSES.includes(role) ? role : 'medium'}`];
}
export function vehicleSeats(vehicle) {
  const p = getVehicleProfile(vehicle);
  return p ? ['driver', 'gunner', 'spotter', ...Array.from({ length: p.passengerCount }, (_, i) => `passenger${i + 1}`)] : ['driver', 'gunner'];
}
export function applyVehicleProfile(vehicle, profileId = vehicle?.profileId) {
  const p = getVehicleProfile(profileId);
  if (!vehicle || !p) return null;
  vehicle.profileId = p.id; vehicle.kind = p.kind; vehicle.name = p.name;
  vehicle.hullLength = p.hullLength; vehicle.hullWidth = p.hullWidth; vehicle.w = p.hullLength; vehicle.h = p.hullWidth;
  vehicle.maxHp = p.maxHp; vehicle.hp = p.maxHp; vehicle.maxMobility = 100; vehicle.mobility = 100;
  vehicle.armored = true; vehicle.directionalArmor = true;
  return p;
}
