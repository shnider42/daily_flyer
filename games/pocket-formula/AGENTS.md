# Pocket Racing

For every new or changed Total Chaos action, implement the AI decision and reaction alongside the player interaction. Include who tries it, when to decline or stop, how others notice and respond, and how the field avoids repeating it in unison. Handle any player-only exception explicitly in the tests and README. A private practice area, menu or room setting can stay player-controlled.

- Keep behavior in the shared simulation loaded by `public/index.html` and the room server. AI should use normal inputs, reach, damage, timers and eligibility. Keep each driver's inputs separate from local and network players.
- Prefer shared fixes for Formula, Stock and Total Chaos. Use the common harness, team art and audio for behavior that fits both chariot venues. Keep guns, traps, vehicle theft and police in Total Chaos. Preserve existing race and arena rules.
- Exercise the action and the reason to abstain. Test solo, shared rooms and the relevant non-Chaos games. Include a crowded field and a players-only room when changing traffic or spawning. Keep the tool and action checks in `test/chaos-tactics.cjs` and `server/combat.test.cjs` current.
- Run `node --test test/*.cjs server/*.test.cjs` here. Refresh the script versions on every page that loads a changed module.
