/** Realm-owned physical custody for the four authored Earth rescue survivors. */
import { earthSurvivorDefinitions, earthSurvivorDefinition, earthSurvivorReception, sharedEarthSurvivor, sharedEarthSurvivorBerths, normalizeSharedEarthSurvivors, earthRecoveryLocation } from '../dist/earth-survivors.mjs';

export const EarthSurvivorAuthority = {
  _initializeEarthSurvivors(raw) {
    this.earthSurvivors = normalizeSharedEarthSurvivors(raw);
    for (const captain of this.captains.values()) captain.game._earthSurvivors = this.earthSurvivors;
    // Existing personal receipts remain earned. Reconcile old duplicate carrier
    // records deterministically without completing anybody else's current step.
    for (const { definition, pickup } of earthSurvivorDefinitions()) {
      const id = pickup.passenger.id;
      const records = [...this.captains.values()].map(captain => ({ captain, record: captain.game.state.narrative?.quests?.[definition.id] })).filter(item => item.record?.earth);
      const delivered = records.filter(({ record }) => record.earth.delivered.includes(id)).sort((a, b) => (a.record.finishedAt || a.record.startedAt || 0) - (b.record.finishedAt || b.record.startedAt || 0) || a.captain.id.localeCompare(b.captain.id));
      const carried = records.filter(({ record }) => record.earth.passenger?.id === id).sort((a, b) => (a.record.startedAt || 0) - (b.record.startedAt || 0) || a.captain.id.localeCompare(b.captain.id));
      let person = this.earthSurvivors.people[id];
      if (person?.status !== 'delivered' && delivered.length) person = this.earthSurvivors.people[id] = { status: 'delivered', shipId: null, captainId: null, deliveredBy: delivered[0].captain.id, recovery: null };
      if (!person && carried.length) {
        const selected = carried.find(({ record }) => { const vessel = this.vessels.get(record.earth.passenger.shipId); return vessel && !vessel.destroyed; }) || carried[0];
        person = this.earthSurvivors.people[id] = { status: 'aboard', shipId: selected.record.earth.passenger.shipId, captainId: selected.captain.id, deliveredBy: null, recovery: null };
      }
      if (!person) {
        const recovering = records.find(({ record }) => record.earth.recovery?.survivorId === id);
        if (recovering) person = this.earthSurvivors.people[id] = { status: 'waiting', shipId: null, captainId: null, deliveredBy: null, recovery: structuredClone(recovering.record.earth.recovery) };
      }
      if (!person) continue;
      const vessel = person.shipId && this.vessels.get(person.shipId);
      if (person.status === 'aboard' && (!vessel || vessel.destroyed || vessel.ship.destroyed)) {
        const source = carried.find(({ captain }) => captain.id === person.captainId) || carried[0];
        if (source) {
          const view = Object.create(source.captain.game);
          view._earthFlightContext = () => ({ ship: vessel?.ship || source.captain.game.state.ship, systemId: vessel?.systemId || source.captain.game.state.systemId });
          const recovery = earthRecoveryLocation(view, person.shipId, id, source.record.stage);
          Object.assign(person, { status: 'waiting', shipId: null, captainId: null, recovery });
          for (const { record } of carried) {
            record.earth.recovery = { ...recovery, resumeStage: record.stage };
            record.stage = definition.stages.indexOf(pickup);
            record.earth.passenger = null;
            record.earth.operation = null;
          }
        }
      }
      for (const { captain, record } of carried) {
        if (record.earth.passenger && (person.status !== 'aboard' || record.earth.passenger.shipId !== person.shipId || person.captainId && captain.id !== person.captainId)) {
          record.earth.passenger = null;
          record.earth.verified ||= [];
          if (!record.earth.verified.includes(id)) record.earth.verified.push(id);
        }
      }
    }
  },

  _earthSurvivorBerths(vessel) { return sharedEarthSurvivorBerths(this.earthSurvivors, vessel.id); },

  /** Null means the ordinary helm/carrying-hull command path still applies. */
  _earthSurvivorThreadAction(captain, definition, record, step, args) {
    if (!definition?.earthOperations || !['earth-rescue', 'earth-deliver'].includes(step?.kind)) return null;
    const game = captain.game, person = sharedEarthSurvivor(game, step), reception = earthSurvivorReception(game, step, record);
    if (!reception) return null;
    // A later captain with permission may finish the actual transport. Without
    // that physical hull they can verify custody, but cannot claim its stipend.
    if (step.kind === 'earth-deliver' && person.status === 'aboard') {
      const carrier = this.vessels.get(person.shipId), target = earthSurvivorDefinition(step)?.delivery?.at;
      if (carrier && !carrier.destroyed && carrier.systemId === target.systemId && carrier.dockedAt === target.bodyId && game.state.systemId === target.systemId && game.state.locationId === target.bodyId && !game.state.interior && this._canBoard(captain, carrier))
        return this._withShip(captain, carrier, () => game.threadAction(args));
    }
    return game.threadAction(args);
  }
};
