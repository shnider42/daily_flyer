// Fictional set pieces use existing pilot aircraft and the shared mission rules.
const field = (label, x = 0, z = -9000, y = 80) => ({ x, z, y, heading: 0, length: 2800, width: 150, label, carrier: false });
const operation = (id, title, type, regionId, extras = {}) => ({
  id, title, aircraft: 'f18', kind: 'operation', regionId, biome: regionId === 'coastal' ? 'pacific' : regionId === 'desert' ? 'desert' : 'countryside',
  year: 'Near future', era: 'Theater operations', location: regionId === 'desert' ? 'Kestrel frontier' : regionId === 'arctic' ? 'Northglass fjords' : 'Breakwater coast',
  duration: '8–15 min', weatherPreset: 'authored', operation: { id, category: 'Boss encounters', medals: { gold: { time: 720, health: 75 }, silver: { time: 1050, health: 40 } } },
  weather: { wind: { x: 4, z: 0 }, cloudBase: 3600, cloudTop: 4400, fog: .000018, timeOfDay: 'dusk' },
  start: { x: 0, y: 2900, z: -4200, heading: 0, speed: 230, airborne: true },
  runways: [field('Forward recovery field')], waypoints: [], enemies: [], targets: [],
  goal: { type: 'operation', task: 'boss', destinationRunway: 0, stopSpeed: 3 },
  bossEncounter: { type, x: 0, y: 3100, z: 5000, heading: Math.PI, defenseName: 'allied base' },
  historicalNote: 'A fictional SKYWARD aircraft and encounter. All weapons, defenses and flight behavior are game abstractions.', sources: [],
  ...extras,
});

export const BOSS_OPERATIONS = [
  operation('op-iron-anvil', 'Iron Anvil', 'fortress', 'desert', {
    description: 'Dismantle a flying fortress before it can strike the forward base. Each disabled system opens a new approach.',
    briefing: ['A heavy attack platform is approaching the forward base. Its radar and two defensive batteries protect several independently targetable components.', 'Disable the payload assembly to stop its attack, or take out both engine groups to force a withdrawal. Radar and turrets are optional tactical targets; their loss changes the fight.', 'The platform signals its attack before firing. Stop it, then return to the forward field. Guns can damage every component if missiles run out.'],
    lesson: 'Choose a component · open an approach · prevent the strike · recover',
  }),
  operation('op-undertow', 'Undertow', 'carrier', 'coastal', {
    description: 'Protect the evacuation fleet from an airborne carrier, shut down its launch bays, and control its final descent.',
    briefing: ['An airborne carrier is approaching the evacuation route. Its two bays contain a finite reserve of escorts. Destroying a bay stops further launches from it.', 'Disable both engine groups to force it down. Once descent begins, disable the flight-control assembly to divert the wreck to open water. Silencing both launch bays also creates an evacuation corridor.', 'Keep the fleet alive. A rough victory can save the evacuation with damage to the harbor. Return to the shore field after the descent.'],
    lesson: 'Silence launch bays · disable propulsion · protect the evacuation',
    runways: [field('Breakwater shore field', 0, -8500, 55)],
    bossEncounter: { type: 'carrier', x: 0, y: 2900, z: 7200, heading: Math.PI, defenseName: 'evacuation fleet' },
  }),
  operation('op-dead-air', 'Dead Air', 'jammer', 'arctic', {
    description: 'Find an electronic warfare command aircraft among the fjords and remove the systems coordinating its escorts.',
    briefing: ['The command aircraft is disrupting long-range targeting. Local visual contacts and basic flight instruments remain available.', 'Its left and right antenna arrays serve separate networks. Each disabled array weakens interference. Destroy both to end the disruption and force the aircraft to withdraw.', 'Escorts have a finite reserve. The arrays remain vulnerable to guns, so loss of a radar or an empty missile rack never locks the mission. Return to Northglass after the command aircraft withdraws.'],
    lesson: 'Keep visual contact · attack the arrays · restore the tactical picture',
    weather: { wind: { x: 7, z: -2 }, cloudBase: 1800, cloudTop: 2600, fog: .000026, timeOfDay: 'dawn' },
    runways: [field('Northglass recovery field', 2000, -8500, 1110)],
    bossEncounter: { type: 'jammer', x: 0, y: 3200, z: 5500, heading: Math.PI, defenseName: 'relay station' },
  }),
];

export const getBossOperation = id => BOSS_OPERATIONS.find(mission => mission.id === id) || null;
