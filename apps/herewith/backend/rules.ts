import { daily, wall, type Family, type Role } from "../src/family.ts";

const minute = 60_000;
const day = 1440;
const retryWindow = 120 * minute;

// The family clock stores calendar minutes as if New York local time were UTC.
// At a fall-back fold the first occurrence is the one that triggers the alert.
// At a spring-forward gap use the first real minute after the jump.
function easternInstant(local: number) {
  const guess = (local + (local - wall(local * minute))) * minute;
  const difference = wall(guess) - local;
  if (!difference) return guess;
  const adjusted = guess - difference * minute;
  if (wall(adjusted) === local) return adjusted;
  let low = adjusted, high = guess;
  while (high - low > minute) {
    const middle = low + Math.floor((high - low) / (2 * minute)) * minute;
    if (wall(middle) < local) low = middle;
    else high = middle;
  }
  return high;
}

// The dispatcher deduplicates these keys per destination and channel. Evaluate
// against current state on each attempt so changes supersede obsolete reminders.
export function candidates(
  s: Family, role: Role, now: number, since: number, channel: "push" | "email", hasPush: boolean,
): string[] {
  if (!Number.isFinite(now) || !Number.isFinite(since) || since > now || s.start > now) return [];
  const primary = channel === "push" || !hasPush;
  const caregiver = role === "caregiver";
  const earliest = Math.max(s.start, since, now - retryWindow);
  const eligible = (at: number) => at >= earliest && at <= now;
  const keys = new Set<string>();
  const add = (key: string) => keys.add(role + ":" + key);
  const seen = (topic: string, at: number) =>
    s.logs.some(l => l.from !== role && l.topic === topic && l.at === at && l.seq <= s.read[role]);

  for (const request of s.requests) {
    const {id, kind, stage, updated, due, seenAt} = request;
    const key = `request:${id}:${stage}:${updated}`;
    if (now >= due) {
      // Reading an alert does not fulfill a commitment. An overdue confirmation
      // prompts the client to confirm and the caregiver to follow up directly.
      if ((caregiver || stage === "confirm") && eligible(due)) add(key + ":due");
      continue;
    }
    if (!primary) continue;
    if (stage === "waiting" || stage === "again") {
      if (caregiver && !seenAt && eligible(updated)) add(key + ":new");
      if (!caregiver && seenAt && eligible(seenAt) && !seen(kind, seenAt)) add(key + ":seen");
    } else if (!caregiver && eligible(updated) && !seen(kind, updated)) {
      add(key + ":new");
    }
  }

  // Tasks and daily reminders share Eastern calendar time with the app. Avoid
  // walking old history after an outage or creating a new alert at midnight.
  if (primary || caregiver) {
    const localNow = wall(now);
    const delay = caregiver ? 30 : 0;
    const scheduled = (target: number, key: string) => {
      const due = target + delay;
      if (due <= localNow && localNow - due <= 180 && eligible(easternInstant(due))) add(key);
    };
    const check = daily(s, now);
    const latest = Math.floor((localNow - s.checkTime - delay) / day) * day + s.checkTime;
    if (!check.has && latest >= check.due) scheduled(latest, "daily:" + latest);
    for (const task of s.tasks) {
      if (!task.done) scheduled(task.due, "task:" + task.id);
    }
  }

  if (primary) {
    for (const log of s.logs) {
      if (log.from === role || log.seq <= s.read[role] || !eligible(log.at)) continue;
      // Avoid a stale check-in request after Rose replies, or an old check-in
      // after Anna acknowledges it. No names, notes or task titles enter keys.
      if ((log.topic === "ask" && s.asked === log.at) ||
          (log.topic === "ok" && s.checked === log.at && !s.acknowledged) ||
          (log.topic === "ack" && s.acknowledged === log.at) ||
          log.topic === "note" || log.topic === "heart") {
        add("update:" + log.seq);
      }
    }
  }
  return [...keys];
}
