/** Small, on-demand station reports and standing orders; shared time stays live. */
export function createCrewDutyUI({ getGame, getNetwork = () => null, dialog, invoke, acceptResult, openComms, onChange = () => {} }) {
  let revision = 0, pending = false, signature = '';
  const node = (tag, className = '', text = '') => { const item = document.createElement(tag); item.className = className; item.textContent = String(text); return item; };
  const append = (parent, tag, className, text) => { const item = node(tag, className, text); parent.append(item); return item; };
  const status = () => getGame()?.crewDutyStatus?.();
  const owner = () => ({ game: getGame(), captainId: getGame()?.state?.multiplayer?.captainId, revision });
  const current = value => value.game === getGame() && value.captainId === getGame()?.state?.multiplayer?.captainId && value.revision === revision && dialog.opened && dialog.kind === 'crew-stations';
  const snapshot = () => { const view = status(); return JSON.stringify(view && { vesselId: view.vesselId, allowed: view.allowed, orders: view.orders, pilot: view.pilot, gunners: view.gunners, deck: view.deck,
    engineering: { status: view.engineering?.status, pendingCount: view.engineering?.pendingCount, crew: view.engineering?.crew?.map(member => ({ id: member.id, phase: member.phase, text: member.text })) } }); };
  function card(root, title, detail) { const section = append(root, 'section', 'comms-status'); append(section, 'strong', '', title); append(section, 'p', '', detail); return section; }
  function choices(root, view, title, key, options) {
    append(root, 'h3', 'comms-section-title', title);
    for (const option of options) {
      const selected = view.orders[key] === option.value, button = append(root, 'button', 'comms-row');
      button.type = 'button'; button.disabled = pending || !view.allowed || selected; button.dataset.dialogKey = `crew-${key}-${option.value}`;
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
      const copy = append(button, 'span', 'comms-row-copy'); append(copy, 'strong', '', `${option.label}${selected ? ' · Current' : ''}`); append(copy, 'small', '', option.detail);
      const opened = owner(), vesselId = view.vesselId; button.onclick = () => { if (!button.disabled) return change({ [key]: option.value }, opened, vesselId); };
    }
  }
  function open() {
    revision++; const view = status(); dialog.open('Crew stations & orders', 'crew-stations', { eyebrow: view?.shipName || 'SHIP’S COMPANY' });
    const root = append(dialog.body, 'div', 'crew-comms crew-duty');
    if (!view) { card(root, 'No ship crew', 'Board a ship to view its working crew.'); return root; }
    card(root, 'Helm', view.pilot);
    card(root, 'Weapons', view.gunners.length ? view.gunners.map(member => `${member.name}${member.batteryName ? ' · ' + member.batteryName : ''}: ${member.status}`).join('\n') : view.employer ? 'Your assigned gun station remains available. Training targets are reserved for human practice.' : 'No NPC gunner on watch. Hire a gunner at an inhabited port.');
    const engineering = view.engineering;
    card(root, 'Damage control', engineering?.crew?.length ? engineering.crew.map(member => `${member.name}: ${member.text || member.status || member.phase}`).join('\n')
      : engineering?.availableCount ? 'Engineers standing by. Repairs use the ship’s reactor charge and ore.' : 'No engineer available. Compartment repairs remain available by hand.');
    if (view.deck?.length) card(root, 'Deck watch', view.deck.join('\n'));
    if (!view.allowed) append(root, 'p', 'comms-live-note', view.reason);
    choices(root, view, 'Weapons order', 'weapons', [
      { value: 'defend', label: 'Defend this ship', detail: 'Fire on known attackers. Human gun stations take priority.' },
      { value: 'hold', label: 'Hold fire', detail: 'NPC gunners wait. You can still fire manually.' }
    ]);
    choices(root, view, 'Relief pilot order', 'helm', [
      { value: 'engage', label: 'Maintain combat range', detail: 'A navigator covers the empty helm and positions against known attackers.' },
      { value: 'hold', label: 'Hold position', detail: 'The relief pilot slows the ship and holds its current position.' },
      { value: 'withdraw', label: 'Withdraw', detail: 'The relief pilot turns away from known threats. You still control docking and jumps.' }
    ]);
    choices(root, view, 'Engineering order', 'engineering', [
      { value: true, label: 'Automatic damage control', detail: 'Engineers reach and contain real fires, breaches and compartment damage.' },
      { value: false, label: 'Stand by', detail: 'Pause NPC repairs and preserve repair stores.' }
    ]);
    append(root, 'p', 'comms-live-note', getNetwork() ? 'Your shared galaxy keeps moving while this panel is open.' : 'Return to the world to let the crew carry out these orders.');
    if (pending) append(root, 'p', 'comms-pending', 'Waiting for acknowledgement…').setAttribute('role', 'status');
    dialog.choices([{ label: 'Return to the world', action: () => dialog.close() }, { label: 'Crew & comms', action: openComms }]);
    signature = snapshot(); return root;
  }
  async function change(order, opened, vesselId) {
    if (pending || !current(opened)) return;
    const view = status(); if (!view?.allowed || view.vesselId !== vesselId) { open(); return; }
    pending = true; open(); const waiting = owner();
    try { const answer = await invoke('setCrewOrders', order); if (!current(waiting)) return; acceptResult(answer); if (answer?.ok) onChange(answer); }
    finally { pending = false; if (current(waiting)) open(); }
  }
  function refresh() { if (pending || !dialog.opened || dialog.kind !== 'crew-stations' || snapshot() === signature) return false; open(); return true; }
  return { open, refresh };
}
