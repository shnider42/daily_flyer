import { CREW_AIRCRAFT, getCrewAircraft, getCrewSeat } from './crew-aircraft.mjs';
import {CREW_DIFFICULTIES,CREW_PILOT_STYLES,normalizeCrewOptions} from './crew-config.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const options=(choices,selected)=>Object.values(choices).map(choice=>`<option value="${escape(choice.id)}"${choice.id===selected?' selected':''}>${escape(choice.label)}</option>`).join('');
export const crewDifficultyOptions=selected=>options(CREW_DIFFICULTIES,selected);
export const crewPilotStyleOptions=selected=>options(CREW_PILOT_STYLES,selected);
export function crewPilotStyleMarkup(value){
  const style=CREW_PILOT_STYLES[normalizeCrewOptions({pilotStyle:value}).pilotStyle];
  return `<p>${escape(style.description)}</p><dl><div><dt>Benefit</dt><dd>${escape(style.benefit)}</dd></div><div><dt>Tradeoff</dt><dd>${escape(style.drawback)}</dd></div></dl>`;
}
export function crewPlanMarkup(mission){
  const stages=mission.crewPlan?.stages||[];
  const orders=stages.length?stages.map(stage=>`<li><strong>${escape(stage.label)}</strong><span>${escape(stage.description)}</span></li>`):(mission.briefing||[]).map(line=>`<li>${escape(line)}</li>`);
  return `<p class="crew-plan-duration">${escape(mission.duration||'Extended sortie')} <span>Tasks adapt to the occupied stations. Empty stations stay unmanned.</span></p><ol class="crew-plan-orders">${orders.join('')}</ol><p class="crew-option-note">You can order an early withdrawal from the flight menu. Reach the return gate to record your completed work.</p>`;
}
export function crewSortieStatusMarkup(crew){
  const sortie=crew?.sortie;if(!sortie)return '';
  const current=sortie.stageTitle||sortie.stage||'Crew mission';
  const task=sortie.taskLabel?`${sortie.taskCount||0} / ${sortie.taskGoal||0} ${sortie.taskLabel}`:'';
  const optional=sortie.optionalLabel&&sortie.optionalGoal?`${sortie.optionalCount||0} / ${sortie.optionalGoal} ${sortie.optionalLabel}`:'';
  const instruction=!sortie.outcome&&sortie.dutyText?`<p class="crew-duty-instruction">${escape(sortie.dutyText)}</p>`:'';
  return `<strong>${escape(current)}</strong>${task?`<p>${escape(task)}</p>`:''}${instruction}${optional?`<p class="crew-optional">Bonus: ${escape(optional)}</p>`:''}`;
}
export function crewDebriefMarkup(crew){
  const sortie=crew?.sortie;if(!sortie)return '';
  const difficulty=CREW_DIFFICULTIES[crew.difficulty]?.label||'Standard',style=CREW_PILOT_STYLES[crew.pilotStyle]?.label||'Balanced';
  const summaries=Array.isArray(sortie.summary)?sortie.summary:sortie.summary?[sortie.summary]:[];
  return `<section class="crew-sortie-report"><h2>Crew report</h2><p>${escape(difficulty)} difficulty · ${escape(style)} AI pilot${crew.pilotMode==='human'?' when holding for the pilot':''}</p>${crewSortieStatusMarkup(crew)}${summaries.map(line=>`<p>${escape(typeof line==='string'?line:line.label||line.text||'')}</p>`).join('')}<p>${escape(crew.marks||0)} contacts marked for the crew.</p></section>`;
}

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
