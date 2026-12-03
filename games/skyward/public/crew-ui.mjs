import { CREW_AIRCRAFT, getCrewAircraft, getCrewSeat } from './crew-aircraft.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export function crewAircraftOptions(selected = 'b17') {
  return Object.values(CREW_AIRCRAFT).map(aircraft => `<option value="${escape(aircraft.id)}"${aircraft.id === selected ? ' selected' : ''}>${escape(aircraft.name)}</option>`).join('');
}

export function availableCrewSeats(aircraft, pilotMode = 'human') {
  const profile = typeof aircraft === 'string' ? getCrewAircraft(aircraft) : aircraft;
  return (profile?.seats || []).filter(seat => pilotMode !== 'ai' || seat.role !== 'pilot');
}

export function crewSeatOptions(aircraft, selected, roster = [], selfId = '', pilotMode = 'human') {
  return availableCrewSeats(aircraft, pilotMode).map(seat => {
    const occupant = roster.find(member => member.id !== selfId && member.seat === seat.id);
    const occupied = occupant ? ` — ${occupant.connected === false ? 'reserved for' : 'occupied by'} ${occupant.name || 'crew member'}` : '';
    return `<option value="${escape(seat.id)}"${seat.id === selected ? ' selected' : ''}${occupant ? ' disabled' : ''}>${escape(seat.label + occupied)}</option>`;
  }).join('');
}

export function crewAircraftCards(selected) {
  return Object.values(CREW_AIRCRAFT).map(aircraft => `<button type="button" class="crew-aircraft-card" data-crew-aircraft="${escape(aircraft.id)}" aria-pressed="${aircraft.id === selected}"><strong>${escape(aircraft.name)}</strong><span>${escape(aircraft.description)}</span><small>${aircraft.seats.length} stations · up to ${aircraft.maxPlayers} players</small></button>`).join('');
}

export function crewStationList(aircraft) {
  const profile = typeof aircraft === 'string' ? getCrewAircraft(aircraft) : aircraft;
  return `<ul class="crew-station-list">${(profile?.seats || []).map(seat => `<li><strong>${escape(seat.label)}</strong><span>${escape(seat.description)}</span></li>`).join('')}</ul>`;
}

export function crewSeatDescription(aircraft, seat) {
  return getCrewSeat(aircraft, seat)?.description || 'Choose an available station before launch.';
}

export function crewPrimaryLabel(station) {
  const kind = station?.kind;
  return kind === 'bombardier' ? 'DROP BOMB' : kind === 'loadmaster' ? 'DROP' : kind === 'rio' ? 'MISSILE' : kind === 'observer' || kind === 'radar' ? 'MARK' : 'FIRE';
}

export function crewOccupancyMarkup(aircraft, roster, pilotMode) {
  const profile = getCrewAircraft(aircraft);
  const members = (roster || []).map(member => {
    const seat = getCrewSeat(aircraft, member.seat);
    return `<span${member.connected === false ? ' class="crew-disconnected"' : ''}><b>${escape(seat?.label || member.role || 'Crew')}</b> ${escape(member.name || 'Crew member')}${member.connected === false ? ' · reconnecting' : ''}</span>`;
  });
  if (pilotMode === 'ai') members.unshift('<span class="crew-ai"><b>Pilot</b> AI</span>');
  return `<div class="crew-occupancy" aria-label="${escape(profile?.name || 'Aircraft')} crew">${members.join('')}</div>`;
}
