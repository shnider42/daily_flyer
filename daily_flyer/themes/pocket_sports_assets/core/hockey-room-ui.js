const byId = (id) => document.getElementById(id);

/** The lobby owns presentation; the room authority validates every seat change. */
export class HockeyRoomUI {
  constructor({ network, getOptions, resumeCode = "", sport = "hockey", onNotice = () => {}, onChanged = () => {} }) {
    this.network = network;
    this.sport = sport;
    this.getOptions = getOptions;
    this.onNotice = onNotice;
    this.onChanged = onChanged;
    this.state = null;
    this.seatKey = null;
    this.busy = false;
    const saved = HockeyRoomUI.savedName(sport);
    byId("online-name").value = saved;
    byId("online-code").value = new URLSearchParams(location.search).get("room") || resumeCode || "";
    byId("online-create").onclick = () => this.run(async () => {
      await this.network.create({ ...getOptions(), name: this.name(), side: 0, mode: "team" });
    });
    byId("online-join").onclick = () => this.run(async () => {
      await this.network.join(byId("online-code").value, { name: this.name() });
    });
    byId("online-code").addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); byId("online-join").click(); }
    });
    byId("online-side").onchange = () => this.populateSkaters();
    byId("online-control-mode").onchange = () => this.populateSkaters();
    byId("online-player").onchange = () => this.renderButtons();
    byId("online-seat-save").onclick = () => this.run(() => this.network.configure(this.selection()));
    byId("online-ready").onclick = () => this.run(async () => {
      if (this.pendingSelection()) {
        await this.network.configure(this.selection());
        await this.network.ready(true);
      } else await this.network.ready(!this.me()?.ready);
    });
    byId("online-start").onclick = () => this.run(() => this.network.start());
    byId("online-leave").onclick = () => this.run(() => this.network.leave());
    byId("online-copy").onclick = async () => {
      if (!this.state?.room) return;
      const url = new URL(location.href);
      url.searchParams.set("sport", this.sport);
      url.searchParams.set("room", this.state.room.code);
      try {
        await navigator.clipboard.writeText(url.href);
        this.onNotice("Invite link copied. Open it on another device to join.");
      } catch {
        byId("online-status").textContent = `Invite: ${url.href}`;
      }
    };
  }
  setSport(sport, network, resumeCode = "") {
    this.sport = sport;
    this.network = network;
    this.state = null;
    this.seatKey = null;
    this.renderKey = null;
    this.error = "";
    byId("online-name").value = HockeyRoomUI.savedName(sport);
    byId("online-name").placeholder = sport === "soccer" ? "Player" : "Skater";
    byId("online-code").value = new URLSearchParams(location.search).get("room") || resumeCode || "";
    const soccer = sport === "soccer";
    byId("hockey-online").setAttribute("aria-label", soccer ? "Private soccer 1v1 match" : "Private hockey match");
    document.querySelector(".online-heading h2").textContent = soccer ? "Your team. Their team." : "Bring your line.";
    document.querySelector(".online-heading > p").textContent = soccer
      ? "Online 1v1. Pick two clubs, create a match, then send your friend the invite. You each control a team, with the CPU handling your other players."
      : "Play 1v1, team up against the CPU, or fill all 12 positions. Each side has five skaters and a goalie.";
    document.querySelector(".online-seat-options").hidden = soccer;
    byId("online-control-mode").options[1].textContent = "Lock one player";
    document.querySelector(".online-player-choice").firstChild.textContent = "YOUR PLAYER";
    byId("online-seat-save").hidden = soccer;
    document.querySelector(".online-help").textContent = soccer
      ? "You control the team shown beside your name. Both players mark ready before the host kicks off. No account needed."
      : "Play your shifts, stay in goal, or switch among open skaters. In groups of three or more, the CPU covers disconnects.";
    byId("online-start").querySelector("span").textContent = soccer ? "KICK OFF" : "DROP THE PUCK";
    this.render(network.state());
  }
  static savedName(sport = "hockey") {
    try { return localStorage.getItem(`dfe.${sport}.name`) || ""; } catch { return ""; }
  }
  name() {
    const name = byId("online-name").value.trim().slice(0, 18) || (this.sport === "soccer" ? "Player" : "Skater");
    try { localStorage.setItem(`dfe.${this.sport}.name`, name); } catch {}
    return name;
  }
  me() { return this.state?.room?.players.find((seat) => seat.id === this.state.seatId); }
  async run(action) {
    if (this.busy) return;
    this.busy = true;
    this.renderKey = null;
    this.error = "";
    byId("online-status").textContent = "Connecting…";
    this.renderButtons();
    try { await action(); }
    catch (error) { this.error = error.message || "Could not reach this match. Try again."; byId("online-status").textContent = this.error; }
    finally { this.busy = false; this.renderButtons(); this.onChanged(); }
  }
  selection() {
    const mode = byId("online-control-mode").value;
    return { side: Number(byId("online-side").value), mode,
      ...(mode === "skater" ? { playerId: Number(byId("online-player").value) } : {}) };
  }
  pendingSelection() {
    const me = this.me();
    if (this.sport !== "hockey" || !me || this.state.room.status !== "lobby") return false;
    const { side, mode, playerId } = this.selection();
    return side !== me.side || mode !== me.mode || (mode === "skater" && playerId !== me.playerId);
  }
  populateSkaters(preferred) {
    const room = this.state?.room;
    if (!room || this.sport === "soccer") return;
    const side = Number(byId("online-side").value);
    const modes = byId("online-control-mode");
    const select = byId("online-player");
    const previous = preferred ?? (select.value === "" ? null : Number(select.value));
    const others = room.players.filter(seat => seat.id !== this.state.seatId && seat.side === side);
    const switching = others.find(seat => seat.mode === "team");
    const reserved = new Set(others.map(seat => seat.playerId));
    const open = room.lineups.filter(p => p.side === side && !reserved.has(p.id));
    const canSwitch = open.some(p => !p.keeper);
    modes.options[0].disabled = !!switching || !canSwitch;
    if (modes.options[0].disabled) modes.value = "skater";
    const players = room.lineups.filter(p => p.side === side &&
      (!reserved.has(p.id) || (p.id === switching?.playerId && canSwitch)));
    select.replaceChildren(...players.reverse().map(p => {
      const option = document.createElement("option");
      option.value = p.id;
      option.textContent = `${p.role} · #${p.number} ${p.name}`;
      return option;
    }));
    if (players.some(p => p.id === previous)) select.value = previous;
    if (!players.length) select.add(new Option("Side full", ""));
    this.renderButtons();
  }
  render(state) {
    this.state = state;
    const room = state.room;
    const renderKey = JSON.stringify([this.sport, room?.code, room?.status, room?.reason, room?.players, state.connected]);
    if (renderKey === this.renderKey) return;
    this.renderKey = renderKey;
    const connected = !!room && room.status !== "closed";
    byId("online-room").hidden = !connected;
    byId("hockey-online").classList.toggle("hockey-room-open", connected && this.sport === "hockey");
    document.querySelector(".online-connect").hidden = connected;
    if (!connected) {
      this.seatKey = null;
      byId("online-status").textContent = this.error || room?.reason || (this.sport === "soccer" ? "Choose your clubs below before creating a match, or enter your friend’s code to join." : "Choose the matchup before creating a room, or enter a friend’s code to join.");
      this.renderButtons();
      this.onChanged();
      return;
    }
    byId("online-room-code").textContent = room.code;
    const invite = new URL(location.href);
    invite.searchParams.set("sport", this.sport);
    invite.searchParams.set("room", room.code);
    byId("online-invite").value = invite.href;
    const me = this.me();
    const key = `${room.code}:${me?.id}:${me?.side}:${me?.mode}:${me?.playerId}`;
    const occupiedKey = room.players.map((seat) => `${seat.id}:${seat.playerId}`).join("|");
    if (key !== this.seatKey) {
      byId("online-side").value = me?.side ?? 0;
      byId("online-control-mode").value = me?.mode || "team";
      this.seatKey = key;
      this.populateSkaters(me?.playerId);
    } else if (occupiedKey !== this.occupiedKey) this.populateSkaters();
    this.occupiedKey = occupiedKey;
    for (const option of byId("online-side").options) {
      const team = room.teams[Number(option.value)];
      option.textContent = `${Number(option.value) ? "Away" : "Home"} · ${team.short || team.name}`;
    }
    const rows = [...room.players].sort((a, b) => a.side - b.side).map((seat) => {
      const row = document.createElement("li");
      row.className = "online-seat";
      row.dataset.side = seat.side;
      const description = document.createElement("span");
      const player = room.lineups.find((p) => p.id === seat.playerId);
      const control = seat.mode === "skater" && player ? `${player.role} · ${player.name}`
        : this.sport === "soccer" ? "Full team" : "Switch skaters";
      const name = document.createElement("strong");
      name.textContent = `${seat.name}${seat.id === state.seatId ? " (you)" : ""}${seat.id === room.hostId ? " · host" : ""}`;
      const detail = document.createElement("small");
      detail.textContent = `${room.teams[seat.side].short} · ${control}`;
      description.append(name, detail);
      const status = document.createElement("span");
      status.className = `seat-status${seat.ready ? " ready" : ""}`;
      status.textContent = !seat.connected ? "Reconnecting" : seat.ready ? "Ready" : "Choosing";
      row.append(description, status);
      return row;
    });
    const open = (this.sport === "soccer" ? 2 : 12) - rows.length;
    if (open) {
      const row = document.createElement("li");
      row.className = "online-seat";
      row.textContent = this.sport === "soccer" ? "Open spot · invite a friend"
        : `${open} open • CPU fills at puck drop`;
      rows.push(row);
    }
    byId("online-seats").replaceChildren(...rows);
    byId("online-status").textContent = this.error || (!state.connected
      ? "Reconnecting to the match… Your spot is held briefly."
      : room.status === "paused" ? room.reason || "Match paused."
      : room.status === "lobby" ? (this.sport === "soccer" ? room.players.length < 2 ? "Share the invite with a friend. You can mark ready while they join." : "Both players mark ready. The host starts the match." : `${room.players.length}/12 joined · ${room.players.filter(s => s.ready).length} ready. ${room.players.length < 2 ? "Share the link with at least one friend." : "Everyone marks ready, then the host starts."}`)
      : room.status === "finished" ? (this.sport === "soccer" ? "Full time. Both players mark ready for a rematch; the host kicks off again." : "Match complete. Create a new room for the next game.")
      : "Match in progress.");
    this.renderButtons();
    this.onChanged();
  }
  renderButtons() {
    const room = this.state?.room, me = this.me();
    const lobby = room?.status === "lobby" || (this.sport === "soccer" && room?.status === "finished");
    byId("online-create").disabled = this.busy;
    byId("online-join").disabled = this.busy;
    for (const id of ["online-side", "online-control-mode", "online-seat-save", "online-ready"])
      byId(id).disabled = this.busy || !lobby;
    const full = this.sport === "hockey" && byId("online-player").value === "";
    byId("online-player").disabled = this.busy || !lobby || full || byId("online-control-mode").value !== "skater";
    if (full) byId("online-seat-save").disabled = byId("online-ready").disabled = true;
    const pending = this.pendingSelection();
    byId("online-ready").textContent = pending ? "SAVE & READY" : me?.ready ? "NOT READY" : "I’M READY";
    byId("online-ready").setAttribute("aria-pressed", String(!pending && !!me?.ready));
    byId("online-start").hidden = !!room && room.hostId !== this.state.seatId;
    if (this.sport === "soccer") byId("online-start").querySelector("span").textContent = room?.status === "finished" ? "START REMATCH" : "KICK OFF";
    byId("online-start").disabled = this.busy || !lobby || pending || room.players.length < 2 || !room.players.every((seat) => seat.ready && seat.connected);
    byId("online-leave").disabled = this.busy;
  }
}
