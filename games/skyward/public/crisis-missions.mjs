// Original, deliberately compressed arcade scenarios. Timings, flight paths,
// artillery and weapon sizes are play rules, never real-world weapon models.
const field = (x, z, label) => ({ x, z, y: 30, heading: 0, length: 2500, width: 130, label, carrier: false });
const weather = extra => ({ wind: { x: 7, z: 2 }, cloudBase: 2400, cloudTop: 3600, fog: .00003, timeOfDay: 'day', ...extra });
const ground = (id, x, z, label, extra = {}) => ({ id, type: 'depot', x, y: 5, z, health: 120, label, crisisTarget: true, hitRadius: 65, ...extra });
const fighter = (id, x, y, z, extra = {}) => ({ id, type: 'fighter', aircraft: 'mig21', x, y, z, heading: Math.PI, speed: 225, health: 85, missiles: true, label: 'Hostile interceptor', ...extra });
const controlled = (id, aircraft, x, y, z, label, extra = {}) => ({ id, aircraft, type: aircraft === 'c47' ? 'transport' : 'bomber', x, y, z, heading: Math.PI, pitch: 0, roll: 0, speed: aircraft === 'c47' ? 95 : 145, health: 140, label, theaterControlled: true, crisisControlled: true, ...extra });
const exit = (x = -7000, z = -7000, y = 1900) => ({ x, y, z, radius: 2100, altitudeTolerance: 2200, label: 'SAFE CORRIDOR · exit gate' });
const array = (prefix, x, z) => [
  ground(`${prefix}-gun-a`, x - 850, z, 'Crown Array · west gun', { health: 240, hitRadius: 120, crisisRole: 'array-gun', powerId: `${prefix}-power-a`, radarId: `${prefix}-radar` }),
  ground(`${prefix}-gun-b`, x + 850, z + 450, 'Crown Array · east gun', { health: 240, hitRadius: 120, crisisRole: 'array-gun', powerId: `${prefix}-power-b`, radarId: `${prefix}-radar` }),
  ground(`${prefix}-power-a`, x - 1400, z - 900, 'West gun · power feed', { health: 110, hitRadius: 80, crisisRole: 'array-power' }),
  ground(`${prefix}-power-b`, x + 1400, z - 600, 'East gun · power feed', { health: 110, hitRadius: 80, crisisRole: 'array-power' }),
  ground(`${prefix}-radar`, x, z - 1600, 'Crown Array · fire-control radar', { health: 110, hitRadius: 80, crisisRole: 'array-radar' }),
];
const missile = (id, launcherId, label, launchAt, x, z, extra = {}) => ({
  id, launcherId, label, launchAt, flightSeconds: 100, arcHeight: 2400, health: 80,
  payload: 'atomic', burst: 'surface', impact: { x, y: 0, z }, knownAt: 0, ...extra,
});
const chapter = (order, id, title, regionId, aircraft, extra) => ({
  id, title, regionId, theaterId: regionId, aircraft, biome: regionId === 'desert' ? 'desert' : 'coast',
  operation: { id, category: 'Crisis campaign', chapter: order, campaign: 'quiet-horizon', medals: { gold: { time: 650, health: 70 }, silver: { time: 950, health: 35 } } },
  era: 'Crisis campaign', year: 'Fictional conflict', kind: 'operation', weatherPreset: 'authored',
  duration: '5–10 min', sources: [], waypoints: [], enemies: [], targets: [], loadout: 'balanced',
  historicalNote: 'An original SKYWARD campaign. Conventional superweapons, strategic missiles and escape distances use fictional arcade rules.',
  goal: { type: 'operation', task: 'crisis', destinationRunway: 0 },
  weather: weather({}), runways: [field(-7000, -7000, 'Horizon recovery field')],
  start: { x: -2400, y: 1800, z: -6500, heading: .18, speed: 225, airborne: true },
  ...extra,
});

export const CRISIS_OPERATIONS = [
  chapter(1, 'crisis-opening-skies', 'Opening Skies', 'coastal', 'f18', {
    location: 'Aster coast', description: 'Defend a harbor from a conventional bomber raid. The campaign begins with aircraft, cargo, and a clear job.',
    briefing: ['Intercept the two conventional bombers before they reach the harbor. Fighters are covering their approach.',
      'The harbor can survive one bomber getting through. Save it, then cross the marked safe corridor to finish the sortie.',
      'This is chapter one of A Quiet Horizon. Later chapters build on this conflict; mission select remains available for replay.'],
    lesson: 'Prioritize bombers · protect the harbor · exit through the corridor',
    enemies: [
      controlled('os-bomber-a', 'b17', -1000, 1800, 11000, 'Harbor strike · lead', { destination: { x: 0, y: 900, z: 3000 }, attackTargetId: 'os-harbor', attackDamage: 280 }),
      controlled('os-bomber-b', 'b17', 1600, 2100, 15500, 'Harbor strike · second wave', { destination: { x: 0, y: 900, z: 3000 }, attackTargetId: 'os-harbor', attackDamage: 280 }),
      fighter('os-cover', 3300, 2300, 6500, { missiles: false }),
    ],
    targets: [ground('os-harbor', 0, 3000, 'BLUE · Harbor evacuation', { friendly: true, narrative: true, health: 500 })],
    crisis: { scenario: 'raid', primaryIds: ['os-bomber-a', 'os-bomber-b'], protectIds: ['os-harbor'], escape: exit(), opening: 'Harbor Control: two bomber groups inbound. Keep their conventional payloads away from the quay.' },
  }),
  chapter(2, 'crisis-blind-corridor', 'Blind Corridor', 'coastal', 'f16', {
    location: 'Northern reconnaissance corridor', description: 'Open an air-defense corridor and escort the reconnaissance flight that first discovers the Crown Array.',
    briefing: ['Destroy both marked radar relays to disable their linked SAM batteries.',
      'Protect the reconnaissance aircraft as it crosses the corridor. Its route takes about three minutes; both relay strikes and a surviving recon flight are required.',
      'Strange artillery signatures beyond the coast are the next lead. There is no strategic-weapon countdown in this sortie.'],
    lesson: 'Disable linked defenses · escort reconnaissance · reveal the next threat',
    enemies: [controlled('bc-recon', 'c47', -3400, 1900, -4500, 'BLUE · Survey flight', { friendly: true, health: 330, heading: 0, route: [{ x: -3400, y: 1900, z: -4500 }, { x: -3400, y: 2100, z: 3500 }, { x: -5000, y: 2400, z: 10500 }], routeIndex: 1 }), fighter('bc-interceptor-2', 4500, 2500, 9000, { priorityTargetId: 'bc-recon' })],
    targets: [ground('bc-relay-a', -1200, 1500, 'Southern radar relay'), ground('bc-relay-b', -2200, 6500, 'Northern radar relay'),
      ground('bc-sam-a', -700, 2300, 'Radar-linked SAM · south', { type: 'sam', health: 100, hazard: true, radius: 4100, radarId: 'bc-relay-a', seeker: 'radar' }),
      ground('bc-sam-b', -1700, 7000, 'Radar-linked SAM · north', { type: 'sam', health: 100, hazard: true, radius: 4100, radarId: 'bc-relay-b', seeker: 'radar' })],
    crisis: { scenario: 'escort', strikeIds: ['bc-relay-a', 'bc-relay-b'], escortIds: ['bc-recon'], escape: exit(-6500, 10500, 2400), opening: 'Survey: beginning the corridor pass. Clear the two radar relays and stay close enough to cover us.' },
  }),
  chapter(3, 'crisis-crown-of-iron', 'Crown of Iron', 'desert', 'f18', {
    location: 'Crown Array test range', description: 'Dodge enormous, telegraphed conventional air bursts and shut down a pair of long-range artillery guns.',
    briefing: ['The Crown Array fires conventional air bursts. Amber warning spheres show where a shell will burst; leave them before the countdown ends.',
      'Destroy either a gun or its marked power feed to disable that battery. Destroying the central radar weakens the remaining guns and gives you longer warning.',
      'You can cancel a charging shot by disabling its source. Shut down both batteries, then take the exit corridor. No nuclear weapons are present.'],
    lesson: 'Read the warning · evade the burst · disable physical components',
    targets: array('ci', 0, 5500),
    enemies: [fighter('ci-patrol', 3500, 2800, 9000, { missiles: false })],
    crisis: { scenario: 'array', array: { gunIds: ['ci-gun-a', 'ci-gun-b'], firstFireAt: 14, interval: 17, warningSeconds: 7, radius: 520, damage: 42 }, escape: exit(), opening: 'Crown Array charging. Watch the amber burst volume. A moving aircraft can get clear before the shot arrives.' },
  }),
  chapter(4, 'crisis-dead-channel', 'Dead Channel', 'industrial', 'f16', {
    location: 'Meridian freight corridor', description: 'Investigate unidentified cargo, separate decoys from a real strategic-weapon convoy, and stop its command transport.',
    briefing: ['Two marked cargo sites have uncertain contents. Fly within the scan circle for six seconds at each site. Progress pauses when you leave; no button press is needed.',
      'Identification will distinguish inert training hardware from the real strategic shipment. Disable the marked command transport after identification.',
      'The convoy is moving north. If it escapes, recovering the identification still earns a partial outcome. No missile launches during this reconnaissance sortie.'],
    lesson: 'Investigate before the reveal · identify the real convoy · stop its escape',
    targets: [ground('dc-decoy', -2600, 1500, 'Unknown cargo · site one', { type: 'truck', health: 160, hitRadius: 65 }),
      ground('dc-command', 1200, 4200, 'Unknown cargo · site two', { type: 'truck', health: 160, hitRadius: 65, crisisRole: 'command', speed: 11, route: [{ x: 1200, z: 4200 }, { x: 1800, z: 10500 }], routeIndex: 1 }),
      ground('dc-defense', 2300, 5000, 'Freight corridor SAM', { type: 'sam', health: 95, hazard: true, radius: 2600, seeker: 'heat' })],
    enemies: [fighter('dc-patrol', -4500, 2900, 10000, { missiles: false })],
    crisis: { scenario: 'intel', scanIds: ['dc-decoy', 'dc-command'], scanRadius: 2300, scanSeconds: 6, commandId: 'dc-command', escape: exit(), opening: 'Command: cargo manifests are missing. Make a close pass over both sites; do not assume every large transporter carries a warhead.' },
  }),
  chapter(5, 'crisis-broken-seal', 'Broken Seal', 'coastal', 'f16', {
    location: 'Northern launch district', description: 'Stop three staggered ICBM launches. Any missile that gets away becomes a last-chance interception, not an immediate mission failure.',
    briefing: ['Strike the marked ICBM launchers before their separate launch timers expire. A destroyed launcher prevents its missile from departing.',
      'After launch, the missile is a normal target: select it, build a lock and fire, or use the cannon. Destroying an empty launcher cannot stop its airborne missile.',
      'Intelligence will identify the payloads during the sortie. Missiles that get through create an impact hazard; escape remains possible. Save what you can, then cross the safe corridor.'],
    lesson: 'Prevent launch · intercept survivors · adapt to an impact',
    start: { x: -2500, y: 2200, z: -3500, heading: .15, speed: 245, airborne: true },
    targets: [ground('bs-launch-a', -3000, 4500, 'Launch site A', { health: 120, crisisRole: 'silo', hitRadius: 90 }),
      ground('bs-launch-b', 1500, 7000, 'Launch site B', { health: 120, crisisRole: 'silo', hitRadius: 90 }),
      ground('bs-launch-c', 4500, 10000, 'Launch site C', { health: 120, crisisRole: 'silo', hitRadius: 90 }),
      ground('bs-local-sam', 2300, 6000, 'Launch district air defense', { type: 'sam', health: 100, hazard: true, radius: 3100, seeker: 'heat' })],
    enemies: [fighter('bs-cap', 6000, 2700, 12000, { missiles: false })],
    crisis: { scenario: 'launch', escape: exit(-9500, -9000, 2300), opening: 'Launch crews are active. Site A goes first. Destroy the launch vehicles or be ready to follow a missile into the sky.', launches: [
      missile('bs-alpha', 'bs-launch-a', 'A · coastal strike', 120, -2000, -4000, { flightSeconds: 100, payload: 'conventional', knownAt: 35 }),
      missile('bs-bravo', 'bs-launch-b', 'B · strategic strike', 205, 4000, -1500, { flightSeconds: 105, payload: 'atomic', knownAt: 50 }),
      missile('bs-charlie', 'bs-launch-c', 'C · strategic strike', 290, 7000, 2500, { flightSeconds: 110, payload: 'atomic', knownAt: 65 }),
    ] },
  }),
  chapter(6, 'crisis-whiteout', 'Whiteout', 'industrial', 'f18', {
    location: 'Meridian city approach', description: 'A city patrol becomes an escape from a weapon already beyond interception. Get clear, then keep flying through the aftermath.',
    briefing: ['Begin the city patrol. An incoming weapon launched beyond your sector cannot be intercepted by this flight.',
      'When the warning arrives, survival becomes the objective. Follow the safe-corridor marker immediately. Its countdown allows the selected aircraft time to turn and escape.',
      'Look away from the flash, leave the blast area, and avoid the persistent plume. Reaching the exit before detonation does not end the flight; stay clear until the shockwave has passed.'],
    lesson: 'Recognize an unwinnable interception · escape the city · survive the aftermath',
    start: { x: -1800, y: 1250, z: -6000, heading: .12, speed: 230, airborne: true },
    weather: weather({ timeOfDay: 'dusk', cloudBase: 1800, cloudTop: 3100 }),
    targets: [ground('wo-city', 0, 3000, 'Meridian skyline', { type: 'city', y: 80, health: 10000, narrative: true, friendly: true })],
    enemies: [fighter('wo-raider', 3800, 2300, 8500, { missiles: false })],
    crisis: { scenario: 'escape', warningAt: 18, warningSeconds: 80, detonation: { x: 0, y: 0, z: 3000, payload: 'hydrogen', burst: 'surface' }, escape: exit(-9500, -6500, 2000), opening: 'City Control: maintain the evacuation patrol. Civilian traffic is moving west; keep the approach clear.' },
  }),
  chapter(7, 'crisis-ash-relay', 'Ash Relay', 'industrial', 'f16', {
    location: 'Western relief corridor', description: 'Cover relief transports beside a lingering blast plume. The next challenge is a conventional rescue flight, not another detonation.',
    briefing: ['The earlier strike left a long-lived plume east of the relief route. Listen to the Geiger counter and watch the exposure warning if you cut toward it.',
      'Cover both relief aircraft until they reach friendly airspace. The western route is clear; entering the plume is never required.',
      'Enemy fighters are the immediate threat. At least one relief aircraft must survive. Bring both through for a full outcome.'],
    lesson: 'Read the lingering hazard · protect the relief flight · choose the clear route',
    start: { x: -10500, y: 2200, z: -5000, heading: 0, speed: 225, airborne: true },
    weather: weather({ timeOfDay: 'dawn', fog: .000045 }),
    enemies: [
      controlled('ar-relief-a', 'c47', -11000, 1900, -4200, 'BLUE · Relief flight one', { friendly: true, health: 260, heading: 0, route: [{ x: -11000, y: 1900, z: -4200 }, { x: -11000, y: 2000, z: 2500 }, { x: -12000, y: 2200, z: 8500 }], routeIndex: 1 }),
      controlled('ar-relief-b', 'c47', -11400, 2050, -4800, 'BLUE · Relief flight two', { friendly: true, health: 260, heading: 0, route: [{ x: -11400, y: 2050, z: -4800 }, { x: -11400, y: 2100, z: 2000 }, { x: -12000, y: 2300, z: 8500 }], routeIndex: 1 }),
      fighter('ar-interceptor-2', -6500, 2400, 7000, { priorityTargetId: 'ar-relief-a' }), fighter('ar-interceptor', -15000, 3000, 10000, { missiles: false, priorityTargetId: 'ar-relief-b' }),
    ],
    crisis: { scenario: 'relief', escortIds: ['ar-relief-a', 'ar-relief-b'], minimumEscorts: 1, escape: exit(-12000, 9000, 2300), aftermath: { x: 0, y: 0, z: 3000, payload: 'hydrogen', burst: 'surface', age: 45 }, opening: 'Relief Lead: western corridor is open. Keep us west of the old plume. We need cover from fighters, not another strike on the city.' },
  }),
  chapter(8, 'crisis-last-horizon', 'Last Horizon', 'desert', 'f16', {
    location: 'Crown command district', description: 'Break the remaining artillery network and stop multiple ICBMs. A clean operation can prevent every detonation.',
    briefing: ['Four launchers are preparing staggered strikes. A conventional Crown battery covers their approaches with visible, avoidable air bursts.',
      'Destroy the command relay to add fifty seconds to every launch that has not happened. Disable the Crown power feed to stop its gun, or ignore it and prioritize launchers.',
      'Intercept any missiles that escape. One carries a high-altitude warhead; an airborne detonation is still dangerous. Stop them all for a clean result, or escape with the successes you earned.'],
    lesson: 'Choose priorities · disrupt command · prevent, intercept, or escape',
    start: { x: -4200, y: 2500, z: -3500, heading: .2, speed: 245, airborne: true },
    targets: [
      ground('lh-launch-a', -4200, 4200, 'Launch site A', { health: 120, crisisRole: 'silo', hitRadius: 90 }),
      ground('lh-launch-b', -700, 6500, 'Launch site B', { health: 120, crisisRole: 'silo', hitRadius: 90 }),
      ground('lh-launch-c', 2700, 8500, 'Launch site C', { health: 120, crisisRole: 'silo', hitRadius: 90 }),
      ground('lh-launch-d', 5500, 11000, 'Launch site D', { health: 120, crisisRole: 'silo', hitRadius: 90 }),
      ground('lh-command', -1800, 2500, 'Launch command relay · delay all remaining launches', { health: 120, hitRadius: 90, crisisRole: 'array-radar' }),
      ground('lh-gun', 1500, 4300, 'Crown Array · final gun', { health: 240, hitRadius: 120, crisisRole: 'array-gun', powerId: 'lh-power', radarId: 'lh-command' }),
      ground('lh-power', 2700, 3300, 'Crown Array · power feed', { health: 110, hitRadius: 80, crisisRole: 'array-power' }),
    ],
    enemies: [fighter('lh-cap', 7000, 3200, 13000, { missiles: false })],
    crisis: { scenario: 'launch', commandId: 'lh-command', launchDelay: 50, escape: exit(-12000, -10000, 2400), array: { gunIds: ['lh-gun'], firstFireAt: 18, interval: 22, warningSeconds: 8, radius: 480, damage: 38 },
      opening: 'Horizon: four launches, one command relay. Strike the relay to buy time, or go straight for the launchers. Every prevented launch matters.', launches: [
        missile('lh-alpha', 'lh-launch-a', 'A · conventional strike', 115, -2500, -4000, { payload: 'conventional', flightSeconds: 110 }),
        missile('lh-bravo', 'lh-launch-b', 'B · coastal warhead', 170, 3000, -2500, { payload: 'atomic', flightSeconds: 115 }),
        missile('lh-charlie', 'lh-launch-c', 'C · high-altitude warhead', 235, 1000, 0, { payload: 'hydrogen', burst: 'airburst', impact: { x: 1000, y: 4200, z: 0 }, flightSeconds: 125, arcHeight: 1600 }),
        missile('lh-delta', 'lh-launch-d', 'D · last strategic strike', 290, 6000, 3500, { payload: 'atomic', flightSeconds: 125 }),
      ] },
  }),
];

for (let i = 0; i < CRISIS_OPERATIONS.length; i++) {
  const mission = CRISIS_OPERATIONS[i];
  mission.crisis.chapter = i + 1;
  mission.crisis.campaign = 'A Quiet Horizon';
  mission.operation.previousId = CRISIS_OPERATIONS[i - 1]?.id || null;
  mission.operation.nextId = CRISIS_OPERATIONS[i + 1]?.id || null;
}

export function getCrisisOperation(id) {
  return CRISIS_OPERATIONS.find(operation => operation.id === id) || null;
}
