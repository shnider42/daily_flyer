import { clubFor, localSeat, roleFor, unitFor, tactics } from "./hockey-lines.js";

const el = id => document.getElementById(id);
const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const unitNames = ["Forwards 1","Forwards 2","Forwards 3","Forwards 4","Defense 1","Defense 2","Defense 3","Goalies","Extra players"];
const unit = i => i < 12 ? unitFor(i) : i < 18 ? 4 + unitFor(i) : i < 20 ? 7 : 8;
const groupLabel = i => i < 12 ? "F" + (unitFor(i)+1) : i < 18 ? "D" + (unitFor(i)+1) : "G";
export function buildPlayerChoices(team, stored) {
  const select = el("hockey-player"), list = clubFor(team)?.players;
  if (!list) return;
  const index = select.value === "" ? stored : Number(select.value);
  select.replaceChildren();
  let section;
  list.slice(0,20).forEach((r,i) => {
    if (!i || unit(i-1) !== unit(i)) {
      section = document.createElement("optgroup");
      section.label = unitNames[unit(i)];
      select.append(section);
    }
    section.append(new Option(`${roleFor(i)} · ${r.first} ${r.last} #${r.number}`, String(i)));
  });
  select.value = String(Number.isInteger(index) && index >= 0 && index < 20 ? index : 0);
}
export function updateLockNote() {
  const locked = el("hockey-control-mode").value === "skater", index = Number(el("hockey-player").value);
  el("hockey-player").disabled = !locked;
  set(el("shift-note"), !locked ? "Change forwards and defense separately. Pass or dump before heading off."
    : index >= 18 ? "Guard the crease. Drop into butterfly, poke or pass after a save."
    : "Call for a pass and manage your shift. Change to rest, then return as the same skater.");
}
export function hockeyRoster(team, allowLock, modal, close, esc) {
  const club = clubFor(team);
  if (!club) return false;
  const lines = club.players.map((r,i) => {
    const header = !i || unit(i-1) !== unit(i) ? `<tr class="unit-title"><th colspan="6">${unitNames[unit(i)]}</th></tr>` : "";
    const name = `<span>${i < 20 ? roleFor(i) : esc(r.pos)} · #${r.number ?? "–"} · ${esc(r.hand)}</span> ${esc(r.first)} ${esc(r.last)}`;
    const label = allowLock && i < 20 ? `<button class="lock-choice" data-lock="${i}">${name}</button>` : name;
    const sv = Number.isFinite(r.sv) ? (r.sv * 100).toFixed(1) + "%" : "–";
    const stats = r.pos === "G" ? `<td colspan="3">SV ${sv}</td>` : `<td>${r.g ?? "–"}</td><td>${r.a ?? "–"}</td><td>${(r.a ?? 0)+(r.g ?? 0)}</td>`;
    const skills = r.pos === "G" ? `${r.wins ?? "–"} wins · ${r.gaa?.toFixed(2) ?? "–"} GAA · Pass ${r.pass}`
      : `Skate ${r.speed} · Shot ${r.shot} · Pass ${r.pass} · Def ${r.defense} · Physical ${r.physical}`;
    const peaks = [r.mph && `${r.mph.toFixed(1)} mph skating`, r.shotMph && `${r.shotMph.toFixed(1)} mph shot`].filter(Boolean).join(" · ");
    return `${header}<tr><th scope="row">${label}</th><td>${r.gp ?? "–"}</td>${stats}<td><b>${r.overall}</b></td></tr>
      <tr class="attributes"><td colspan="6">${skills}${peaks ? "<br>EDGE · "+peaks : ""}</td></tr>`;
  }).join("");
  modal(esc(team.name),`2026–27 · ${esc(club.asOf)} · 4 lines · 3 pairs · 2 goalies`,
    `<p class="settings-tip">${allowLock ? "Tap a dressed player to start in Player Lock. " : ""}GP, goals, assists, points and save percentages come from NHL statistics. Overall and skill scores are Pocket Hockey estimates out of 99.</p>
    <table class="hockey-roster"><thead><tr><th>Player</th><th>GP</th><th>G</th><th>A</th><th>P</th><th>OVR</th></tr></thead><tbody>${lines}</tbody></table>
    <p class="settings-tip">Line assignments reflect a recent projected lineup. Positions can differ from a player’s natural position. Extras are outside the game lineup.</p>
    ${team.sourceUrls.map((url,i) => `<a class="dialog-link" href="${esc(url)}" target="_blank" rel="noopener">${["NHL roster","Club statistics","Projected lineup"][i] || "Source"} ↗</a>`).join("")}`);
  for (const node of document.querySelectorAll("[data-lock]")) node.onclick = () => {
    el("hockey-player").value = node.dataset.lock;
    el("hockey-control-mode").value = "skater";
    el("hockey-control-mode").onchange();
    el("hockey-player").onchange();
    close();
    el("start").focus({preventScroll:true});
  };
  return true;
}

function unitLabel(game,side,defense) {
  const active = game.players.filter(p => p.side === side && !p.keeper && !p.offIce && (p.slot < 3) === defense);
  const prefix = defense ? "D" : "F";
  if (!active.length) return prefix + " –";
  if (active.some(p => p.changing || p.nextIndex != null)) return prefix + " ↻";
  const level = Math.round(100*active.reduce((n,p)=>n+p.stamina,0)/active.length);
  return prefix + (active.every(p=>p.line === active[0].line) ? active[0].line+1 : "·") + " " + level + "%";
}
export function shiftHUD(game) {
  const seat = localSeat(game), p = game.user;
  if (!p) return;
  const side = p.side;
  const locked = seat?.mode === "skater";
  const resting = seat?.benched;
  const energy = Math.round(100*(resting ? seat.energy : p.stamina));
  const status = resting ? "BENCH" : p.offIce ? "BOX" : p.changing ? "OFF" : p.nextIndex != null ? "QUEUED" :
    p.keeper ? game.owner === p ? "OUTLET" : p.butterfly > 0 ? "PADS" : "NET" :
    energy < 26 ? "CHANGE" : groupLabel(p.rosterIndex);
  const surname = clubFor(game.teams[side])?.players[resting ? seat.lockIndex : p.rosterIndex]?.last || p.name;
  set(el("shift-who"),surname);
  set(el("shift-energy"),status + " · " + energy + "%");
  set(el("shift-lines"),resting ? p.changing ? "Coming back" : "Recovering" :
    p.changing ? "To bench" : p.nextIndex != null && game.owner === p ? "Release puck" :
    locked ? p.keeper ? game.owner === p ? "Pass now" : "Goalie" : roleFor(p.rosterIndex) + " · " + Math.floor(p.shift || 0)+"s" :
    unitLabel(game,side,false)+"   "+unitLabel(game,side,true));
  const bar = el("shift-meter");
  bar.style.setProperty("--energy",energy+"%");
  bar.dataset.level = resting ? "rest" : energy < 26 ? "low" : energy < 48 ? "mid" : "full";
  if (resting) {
    set(el("possession"),"ON THE BENCH");
    set(el("player-name"),"Cover · "+p.name);
  }
}
export function shiftNotice(game,e,toast) {
  if (e.side !== game.user?.side) return;
  if (e.type === "tactic") toast((e.key === "forecheck" ? "Forecheck · " : "Breakout · ")+tactics[e.key][e.value]);
  if (e.type === "change-called" && (e.unit !== "shift" || e.player === game.controlled)) {
    toast(e.unit === "shift" ? localSeat(game)?.benched ? "Return requested" : "Shift change requested" :
      e.unit === "F" ? "Forward change" : "Defense change");
  }
  if (e.type === "line-change" && e.player === game.controlled && localSeat(game)?.mode === "skater") {
    toast(e.benched ? "Resting · Your replacement has the shift" : "Back on the ice");
  }
}

export function scoreSheet(game,esc) {
  if (!game.scorecard) return "";
  const seat = localSeat(game), own = seat?.side ?? 0;
  const clock = seconds => Math.floor(seconds/60)+":"+String(Math.floor(seconds)%60).padStart(2,"0");
  const line = r => `${clock(r.seconds)} TOI · ${r.shifts} ${r.shifts === 1 ? "shift" : "shifts"} · ${r.goals} G · ${r.assists} A · ${r.attempts} shots · ${r.hits} hits · ${r.saves} saves`;
  const rows = game.scorecard.rows, index = seat?.lockIndex;
  const you = index != null ? clubFor(game.teams[own])?.players[index] : null;
  const personal = you ? `<h3>${esc(you.first)} ${esc(you.last)}</h3><p class="settings-tip">${line(rows[own][index])}</p>` : "";
  const timeline = game.scorecard.goals.map(goal=>{
    const club = game.teams[goal.side];
    const assists = goal.helpers.map(i=>esc(clubFor(club).players[i].last));
    return `<p>P${goal.period} · ${clock(goal.clock)} · ${esc(club.short)} <b>${esc(goal.name)}</b>${assists.length ? " ("+assists.join(", ")+")" : ""}</p>`;
  }).join("");
  return `<section class="settings-group ice-sheet">${personal}<details><summary>Goals &amp; shifts</summary>${timeline}
    ${[own,1-own].map(side=>`<h3>${esc(game.teams[side].name)}</h3>${rows[side].map((r,i)=>{
      if (!r.seconds) return "";
      const p = clubFor(game.teams[side]).players[i];
      return `<p><strong>#${p.number} ${esc(p.first)} ${esc(p.last)}</strong><br>${line(r)}</p>`;
    }).join("")}`).join("")}</details></section>`;
}
