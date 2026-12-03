// Fictional, authored sorties. Each theater uses the same rules in solo and
// private mission squadrons; the host owns all moving units and phase changes.
const field = (x, z, label, extra = {}) => ({ x, z, y: 24, heading: 0, length: 2300, width: 130, label, carrier: false, ...extra });
const weather = extra => ({ wind: { x: 3, z: 1 }, cloudBase: 1900, cloudTop: 3000, fog: .000035, timeOfDay: 'day', ...extra });
const unit = (id, role, faction, x, z, label, extra = {}) => ({
  id, role, battlefield: true, faction, friendly: faction === 'allied',
  type: role === 'sam' ? 'sam' : role === 'artillery' ? 'flak' : role === 'armor' ? 'tank'
    : role === 'carrier' ? 'ship' : role === 'radar' || role === 'base' ? 'depot' : 'truck',
  x, y: 5, z, heading: 0, health: role === 'armor' ? 180 : 125, label,
  order: 'hold', ...extra,
});
const fighter = (id, x, y, z, extra = {}) => ({ id, type: 'fighter', aircraft: 'mig21', x, y, z, heading: Math.PI, speed: 230, health: 85, missiles: true, label: 'Hostile interceptor', ...extra });
const theater = (id, regionId, aircraft, title, category, extra) => ({
  id, regionId, theaterId: regionId, title, aircraft,
  operation: { id, category, medals: { gold: { time: 840, health: 75 }, silver: { time: 1200, health: 45 } } },
  era: 'Theater operations', year: 'Fictional conflict', kind: 'operation', weatherPreset: 'authored',
  duration: '10–15 min', sources: [], waypoints: [], enemies: [], targets: [],
  historicalNote: 'An original SKYWARD operation. Unit capabilities, geography and equipment behavior are fictional game systems.',
  goal: { type: 'operation', task: 'theater', destinationRunway: 0, stopSpeed: 3 },
  ...extra,
});

const breakwaterRoute = [
  { x: -1500, z: -2200 }, { x: -1450, z: -400 }, { x: -1100, z: 1800 },
  { x: -1800, z: 4100 }, { x: -1600, z: 6000 },
];

export const THEATER_OPERATIONS = [
  theater('op-breakwater', 'coastal', 'f18', 'Breakwater', 'Combined arms', {
    biome: 'coast', location: 'Breakwater coast', loadout: 'balanced',
    description: 'Open the road for an allied column, capture the coastal airfield, and answer a counterattack against your carrier.',
    briefing: [
      'Blue vehicles are advancing toward Breakwater airfield. Armor blocks the road and artillery keeps the transports pinned. Clear their way or protect them while the escorts fight.',
      'A radar-guided battery and an independent short-range launcher cover the area. Destroying the radar station blinds the linked battery; the autonomous launcher remains dangerous.',
      'Enemy bombers are being held in reserve. As the ground battle develops, be ready to defend the carrier or finish securing the airfield. Both objectives matter; saving either gives you a recovery route.',
      'Capture the airfield by bringing a surviving transport to the perimeter after its defenders are defeated. Return to an available field and make a safe landing, idle the throttle and brake to a stop.',
    ],
    lesson: 'Support a moving battle · change priorities · bring the aircraft home',
    weather: weather({ timeOfDay: 'dawn', cloudBase: 1700 }),
    runways: [
      field(-1600, 6400, 'Breakwater airfield', { y: 30 }),
      field(6500, -7000, 'Resolute carrier', { y: 28, length: 310, width: 40, carrier: true, launchLaneX: -4.8 }),
    ],
    start: { x: -1900, y: 1200, z: -5000, heading: 0, speed: 210, airborne: true },
    enemies: [fighter('bw-patrol-1', 1700, 1800, 8000, { missiles: false })],
    targets: [
      unit('bw-transport-1', 'convoy', 'allied', -1500, -2200, 'BLUE · Lead transport', { health: 250, speed: 21, route: breakwaterRoute, routeIndex: 1, objective: 'airfield' }),
      unit('bw-transport-2', 'convoy', 'allied', -1460, -2450, 'BLUE · Supply transport', { health: 240, speed: 21, route: breakwaterRoute, routeIndex: 0, objective: 'airfield' }),
      unit('bw-escort-1', 'armor', 'allied', -1490, -1800, 'BLUE · Vanguard armor', { health: 300, speed: 22, route: breakwaterRoute, routeIndex: 1, groundDamage: 8, groundRange: 1450, groundCooldown: 5 }),
      unit('bw-escort-2', 'armor', 'allied', -1550, -2600, 'BLUE · Rear escort', { health: 270, speed: 21, route: breakwaterRoute, routeIndex: 0, groundDamage: 7, groundRange: 1350, groundCooldown: 5 }),
      unit('bw-blocker-1', 'armor', 'hostile', -1120, 1700, 'Road defense · armor', { health: 190, groundDamage: 8, groundRange: 1450, groundCooldown: 5, blocksRoute: true }),
      unit('bw-blocker-2', 'armor', 'hostile', -1780, 4000, 'Airfield defense · armor', { health: 200, groundDamage: 7, groundRange: 1350, groundCooldown: 5, blocksRoute: true }),
      unit('bw-artillery', 'artillery', 'hostile', -2900, 1700, 'Ridge artillery', { health: 150, groundDamage: 8, groundRange: 4800, groundCooldown: 11, indirect: true, blocksRoute: true }),
      unit('bw-radar', 'radar', 'hostile', 400, 3600, 'Coastal radar station', { health: 130 }),
      unit('bw-sam-linked', 'sam', 'hostile', 100, 4700, 'Radar-linked SAM', { health: 135, hazard: true, radius: 5100, radarId: 'bw-radar', seeker: 'radar' }),
      unit('bw-sam-mobile', 'sam', 'hostile', -2100, 5600, 'Independent short-range SAM', { health: 110, hazard: true, radius: 2100, seeker: 'heat', speed: 10, route: [{ x: -2100, z: 5600 }, { x: -1100, z: 5300 }], routeIndex: 1, patrol: true }),
      unit('bw-carrier', 'carrier', 'allied', 6500, -7000, 'BLUE · Resolute carrier', { health: 650, narrative: true, naval: true }),
    ],
    theater: {
      scenario: 'breakwater', mapId: 'coastal',
      convoyIds: ['bw-transport-1', 'bw-transport-2'], carrierId: 'bw-carrier',
      captureIds: ['bw-blocker-2'], captureRunway: 0, carrierRunway: 1,
      warningAt: 110, counterattackAt: 155, deadline: 780,
      roads: [{ points: breakwaterRoute, width: 28 }],
      reinforcements: [
        { id: 'bw-raid-1', type: 'bomber', aircraft: 'b17', x: 6500, y: 1800, z: 18000, heading: Math.PI, speed: 125, health: 170, label: 'Carrier strike bomber · lead', theaterControlled: true, role: 'raider', destination: { x: 6500, y: 600, z: -7000 }, attackTargetId: 'bw-carrier', attackDamage: 390 },
        { id: 'bw-raid-2', type: 'bomber', aircraft: 'b17', x: 7500, y: 2000, z: 20000, heading: Math.PI, speed: 130, health: 170, label: 'Carrier strike bomber · wing', theaterControlled: true, role: 'raider', destination: { x: 6500, y: 600, z: -7000 }, attackTargetId: 'bw-carrier', attackDamage: 390 },
      ],
    },
  }),

  theater('op-broken-signal', 'alpine', 'f16', 'Broken Signal', 'Reconnaissance escort', {
    biome: 'mountains', location: 'Aster border valleys', loadout: 'intercept',
    description: 'Protect a reconnaissance pass, locate the moving command vehicle, and adapt when an enemy jammer interrupts the tactical picture.',
    briefing: [
      'The reconnaissance transport will locate a moving command vehicle. Stay with it, defend its route, or use a close visual pass to help identify the convoy yourself.',
      'An enemy electronic-warfare aircraft may interrupt the shared picture. Local flight instruments remain available. Destroy the jammer, protect the relay, or stay close enough to identify the convoy visually.',
      'After identification, disable the command vehicle before it reaches the northern pass. If it escapes after being identified, the reconnaissance is still useful but the strike is incomplete.',
      'The alternate route remains available if the reconnaissance aircraft is lost. Recover at Aster field after the outcome is known.',
    ],
    lesson: 'Protect reconnaissance · respond to jamming · identify and intercept',
    weather: weather({ wind: { x: 5, z: 1 }, cloudBase: 2400, cloudTop: 3900, timeOfDay: 'day' }),
    runways: [field(-6500, -6000, 'Aster field', { y: 1750, heading: .15, length: 2700 })],
    start: { x: -4200, y: 3100, z: -6000, heading: .12, speed: 230, airborne: true },
    enemies: [
      { id: 'bs-recon', type: 'transport', aircraft: 'c47', x: -2500, y: 3200, z: -5200, heading: 0, speed: 90, health: 300, friendly: true, theaterControlled: true, role: 'recon', label: 'BLUE · Reconnaissance aircraft', route: [{ x: -2500, y: 3200, z: -5200 }, { x: -2500, y: 3200, z: 5800 }, { x: -5200, y: 3300, z: 6200 }, { x: -5200, y: 3300, z: -5200 }], routeIndex: 1, patrol: true },
      fighter('bs-interceptor-2', 2500, 3300, 7000, { health: 90 }),
    ],
    targets: [
      unit('bs-command', 'command', 'hostile', -2500, 700, 'Unidentified command convoy', { health: 180, speed: 8, route: [{ x: -2500, z: 700 }, { x: -2400, z: 3600 }, { x: -2500, z: 7600 }], routeIndex: 1, command: true }),
      unit('bs-escort', 'armor', 'hostile', -2470, 1050, 'Convoy escort', { health: 150, speed: 8, route: [{ x: -2500, z: 700 }, { x: -2400, z: 3600 }, { x: -2500, z: 7600 }], routeIndex: 1, groundRange: 1100, groundDamage: 6, groundCooldown: 5 }),
      unit('bs-radar', 'radar', 'hostile', -600, 3100, 'Mountain radar', { health: 125 }),
      unit('bs-sam', 'sam', 'hostile', -1100, 3200, 'Pass air defense', { health: 120, hazard: true, radius: 4700, radarId: 'bs-radar', seeker: 'radar' }),
      unit('bs-decoy-1', 'convoy', 'hostile', -4100, 2900, 'Unidentified supply vehicle', { health: 120 }),
      unit('bs-decoy-2', 'convoy', 'hostile', -1200, 5400, 'Unidentified supply vehicle', { health: 120 }),
    ],
    theater: {
      scenario: 'broken-signal', mapId: 'alpine', commandId: 'bs-command', reconId: 'bs-recon',
      jammerAt: 45, relayAt: 100, deadline: 900, scanSeconds: 26,
      roads: [{ points: [{ x: -2500, z: 700 }, { x: -2400, z: 3600 }, { x: -2500, z: 7600 }], width: 24 }],
      jammer: { id: 'bs-jammer', type: 'bomber', aircraft: 'b767', x: 1700, y: 3600, z: 12000, heading: Math.PI, speed: 130, health: 250, role: 'jammer', theaterControlled: true, label: 'Electronic warfare aircraft', route: [{ x: 1700, y: 3600, z: 12000 }, { x: -700, y: 3400, z: 2500 }, { x: 3500, y: 3700, z: 1500 }], routeIndex: 1, patrol: true },
      relay: { id: 'bs-relay', type: 'transport', aircraft: 'c47', x: -6500, y: 3500, z: -3000, heading: 0, speed: 95, health: 240, role: 'relay', friendly: true, theaterControlled: true, label: 'BLUE · Relay aircraft', route: [{ x: -6500, y: 3500, z: -3000 }, { x: -5500, y: 3500, z: 3200 }, { x: -7400, y: 3600, z: 4200 }], routeIndex: 1, patrol: true },
    },
  }),

  theater('op-long-way-home', 'industrial', 'f18', 'Long Way Home', 'Strike and recovery', {
    biome: 'coast', location: 'Meridian industrial basin', loadout: 'strike', duration: '8–14 min',
    systemDamage: { engine: .72, controls: .9, radar: 1, gear: .75 },
    description: 'Finish a strike with a worn aircraft, then choose how to recover when enemy raiders threaten the home runway.',
    briefing: [
      'You begin late in a strike sortie with reduced fuel and an already worn airframe. Two marked supply facilities remain. Your loadout still has enough weapons to complete the attack.',
      'An enemy raid is approaching Meridian field. Finishing the strike will coincide with its arrival. Intercept the raiders to reopen your original recovery field, or divert to Westhaven.',
      'Westhaven is available throughout the recovery. Landing at a closed or destroyed runway cannot complete the mission. The diversion remains possible even with no missiles left.',
      'Bring the aircraft to a safe landing and full stop. Saving Meridian earns a better operational outcome, but a safe diversion completes the sortie.',
    ],
    lesson: 'Finish the strike · preserve options · recover a worn aircraft',
    weather: weather({ wind: { x: 8, z: -3 }, cloudBase: 1100, cloudTop: 2200, timeOfDay: 'dusk', fog: .000045 }),
    runways: [field(-1800, -5000, 'Meridian field', { y: 28 }), field(-6500, 2500, 'Westhaven diversion', { y: 32, heading: -.3, length: 2600 })],
    start: { x: -1200, y: 1500, z: 1000, heading: 0, speed: 230, airborne: true },
    enemies: [fighter('lh-patrol', 1800, 2200, 10000, { missiles: false })],
    targets: [
      unit('lh-depot-1', 'depot', 'hostile', 900, 6500, 'East supply facility', { type: 'depot', health: 170 }),
      unit('lh-depot-2', 'depot', 'hostile', -900, 7600, 'Rail transfer facility', { type: 'depot', health: 170 }),
      unit('lh-sam', 'sam', 'hostile', -100, 6100, 'Supply-site air defense', { health: 110, hazard: true, radius: 2600, seeker: 'heat' }),
      unit('lh-home', 'base', 'allied', -1800, -5000, 'BLUE · Meridian field', { health: 500, narrative: true }),
      unit('lh-relief', 'convoy', 'allied', -6200, 1400, 'BLUE · Westhaven ground crew', { health: 180, narrative: true }),
    ],
    theater: {
      scenario: 'long-way-home', mapId: 'industrial', strikeIds: ['lh-depot-1', 'lh-depot-2'], homeId: 'lh-home',
      initialFuel: 22, initialHealthFraction: .84, primaryRunway: 0, alternateRunway: 1,
      roads: [{ points: [{ x: -6500, z: 2500 }, { x: -4600, z: 500 }, { x: -1800, z: -5000 }], width: 30 }],
      reinforcements: [
        { id: 'lh-raid-1', type: 'bomber', aircraft: 'b17', x: 7000, y: 1900, z: 11000, heading: -2.6, speed: 115, health: 140, theaterControlled: true, role: 'raider', label: 'Runway strike bomber · lead', destination: { x: -1800, y: 450, z: -5000 }, attackTargetId: 'lh-home', attackDamage: 280 },
        { id: 'lh-raid-2', type: 'bomber', aircraft: 'b17', x: 8200, y: 2100, z: 12500, heading: -2.6, speed: 118, health: 140, theaterControlled: true, role: 'raider', label: 'Runway strike bomber · wing', destination: { x: -1800, y: 450, z: -5000 }, attackTargetId: 'lh-home', attackDamage: 280 },
      ],
    },
  }),
];

export function getTheaterOperation(id) {
  return THEATER_OPERATIONS.find(operation => operation.id === id) || null;
}
