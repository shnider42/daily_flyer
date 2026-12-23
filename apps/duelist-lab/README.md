# Duelist Lab

Independent DFE Visual companion for [Thronior's Rogue Duelist](https://thronior.itch.io/ygo-rogue). The public site serves static files only. Each visitor keeps their own journal in localStorage. Import reads local JSON, discards unrelated save fields and never writes to the game.

## Develop

Run `node test.cjs`, then `python3 -m http.server 8000 -d public`. The Linux CI build uses `sh check.sh` to add a temporary Playwright/Chromium check outside the publish path. On Render the smoke check also opens the existing public listing and the currently live tracker in a clean browser. Set `CHECK_PUBLIC=1` to run it locally. The application itself has no npm dependencies, external scripts, trackers or web requests for data. Deploy the `public` directory from `apps/duelist-lab`. Page anchors include #duelists, #history, #cards and #sources.

## Data

Game reference at [1ecf159](https://github.com/Thronior/ygo-rogue-duelist/tree/1ecf159c6d043ffa2db6999712dcfbf52fc9a439). Thronior has released the game's own code and data under CC0. Third-party names and game materials remain with their respective owners. Only reference fields are included. The app uses original SVG symbols.

- Read playable IDs in content.py and main and alternative loadouts in data/loadout-names.json, data/character-signatures.json, data/character-variants.json and character_variants.py. Preserve 25–27 as retired slots. Apply Pegasus and Marik overrides. Both kits are shown for reference regardless of unlock status. Use data/character-progression.json for unlock criteria and starting relics, resolving names through data/tuning.json and relic definitions.
- Card ID, name, type and stats come from data/era-cards.json and data/custom-cards.json. Alternate printings in data/card-aliases.json share the card name. Missing IDs keep a numeric label. Only named game opponents are mapped. No player saves or collector accounts are bundled.
- Read the browser's exported file map, wrapped backup or individual profile using the run_history schema in storage.py. Import only archived results. Rows without valid times, unsupported characters and duplicate secret challenge wins are excluded. A repeated ID is ignored, so importing a newer journal never overwrites an existing entry. For the same manually recorded and imported run, the merge preview offers unique nearby matches by mode and character. Review before accepting. Manual picks and the final deck are separate data.
- The first loop of each run counts as a pick, including an open run. Later loops remain in history. Forecasts pool challenge levels and loadouts per character and mode. Use (clears + 1) / (finished first loops + 2), with no projection before one prior result. Pre-play entries freeze the forecast on save. Historical replays use earlier completions only. Compare them separately with mean squared probability error. After five starts in a mode, project the next ten starts from the most recent 20 (or all available). The survival chart is limited to standard-length first loops. User-entered timestamps and imported data are self-reported.
- No global stats service or server-side scheduled job is involved. Update the bundled reference intentionally after reviewing future changes to IDs, save shape and loadout overrides.
