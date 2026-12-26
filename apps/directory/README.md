# Daily Flyer Directory

A static, accessible launch directory for the Daily Flyer collection. Catalog metadata is separate from presentation and artwork. No server, account, framework, external fonts, or runtime dependencies are required.

The phone landing screen fits search, filters, every main category, four illustrated package shortcuts, three weekly picks and a link to the catalog. Short landscape screens use a two-column layout. The page can grow for enlarged text. The desktop sidebar includes quick links to packages and project scope. The cover grid and list both show URLs, including paths and query parameters for shared hosts. Expand **Details & packages** for release notes, dates and related packages.

Production builds fingerprint styles, scripts, artwork, and fetched catalog data. The HTML and module imports point at that exact asset set to prevent browsers mixing designs across deployments. Source preview remains buildless.

## Run and build

- Validation: `node --test apps/directory/catalog.test.js`
- Build: `node apps/directory/build.mjs`
- Render service type: **Static Site**
- Render publish directory: `apps/directory/dist`
- Render build command: `node apps/directory/build.mjs`
- Environment: `SKIP_INSTALL_DEPS=true` (the monorepo contains unrelated dependency manifests).

Run the optional mobile layout and navigation checks after the build with `node --test apps/directory/layout.test.mjs`. These checks use a local installation of Playwright and Chromium. Set `CHROMIUM_PATH` to use another installed Chromium executable. The production build has no browser dependencies.

## Updating the collection

### Version 2.20.0 · December 26, 2026

The 96 themes now appear in 24 overlapping packages. **See all** opens the full index. Selecting a package opens its complete set and keeps the current sort. Use **Filters** to combine a package with the current search, category, device, favorites or scope. For example, [Race & Garage tools](https://dfe-directory.onrender.com/?pack=motors&type=tools) opens the vehicle workshop. [Game Day coverage](https://dfe-directory.onrender.com/?pack=sports&type=catch-up) includes the Patriots viewer. Searching for an exact package name also matches the complete package.

- In `packages.js`, add each canonical project ID to one or more relevant packages. Keep `packSections` in sync with the gallery. The first four packages correspond to the four scenes in `packages.webp`. The build checks for duplicates, unknown IDs and missing coverage.
- The optional `also` field in `projects.json` lists secondary types. The optional `kinds` field lists extra game genres. Primary type still determines weekly selection. For example, Roster Radar appears under both Tools and Catch up. Pocket Broadcast is labeled Watch and remains outside Games.
- `?depth=deep` lists games with substantial campaigns, progression or a broad set of simulation modes. `?depth=early` lists documented early builds and pilots. Maintain both selections separately from feature weights. Unmarked entries have no scope designation.
- Every overlapping listing shares one favorite and destination. The unfiltered catalog still opens in recently updated order and groups Pocket themes. Narrowed results show matching titles individually, including Pocket Racing and Pocket Chaos.

### Version 2.19.0 · December 26, 2026

[Herewith](https://dfe-herewith.onrender.com/) joins Tools with a family check-in demo. Try both roles with sample requests or pair two verified DFE accounts. The directory now lists 96 themes across 59 games, 25 tools, 8 catch-ups and 4 stories.

Search by driver to find [Stock](https://dfe-directory.onrender.com/?type=pocket&group=racing&series=stock) on the Pocket Racing card. Jarrett, Gordon, Earnhardt and Petty have direct starts. Pocket Chaos keeps its own favorite and adds a Stock start.

[Pocket Broadcast](https://dfe-pocket-broadcast.onrender.com/classics.html) links to all seven Patriots Classics, with shortcuts to Super Bowl XXXVI and the Tuck Rule Game. The football listings describe how passes spin in each game. FARWAKE now covers changes on return visits to Hearth, Nacre and Crosswind, along with crew responses to boarding.

### Version 2.18.1 · December 25, 2026

[Pocket Indoor Football](https://dfe-pocket-indoor-football.onrender.com/) now supports online matches for two. Send a room code or invite link to a friend. You can reconnect after a brief interruption and play a rematch in the same room. Solo and same-device games are still available.

### Version 2.18.0 · December 25, 2026

[Pocket Indoor Football](https://dfe-pocket-indoor-football.onrender.com/) joins [Pocket 2D](https://dfe-directory.onrender.com/?type=pocket&group=2d) and [Sports](https://dfe-directory.onrender.com/?type=games&kind=Sports) with one shared favorite. Play every position in a basement where the poles are in bounds and the parents can hear every crash. The directory now lists 95 themes.

### Version 2.17.3 · December 24, 2026

[Tuners](https://dfe-directory.onrender.com/?type=pocket&group=racing&series=tuner) joins Circuit cars as the ninth series on the Pocket Racing card. Search for a model such as the Supra Mk4 or Viper GTS to open the series with shortcuts to Suzuka and Laguna Seca. [Pocket Chaos](https://dfe-pocket-formula.onrender.com/?series=chaos&vehicle=tuner) keeps its own favorite and offers a tuner start on the mixed grid.

### Version 2.17.2 · December 24, 2026

[Dewdrop Garden](https://dfe-dewdrop-garden.onrender.com/) expands all four maps. Use the round map to walk to a landmark or tap a spot along a trail. Each island saves your position and discoveries.

### Version 2.17.1 · December 23, 2026

[Dewdrop Garden on Render](https://dfe-dewdrop-garden.onrender.com/) keeps its existing favorite. To move a garden, open the [original site](https://dewdrop-garden-dfe.holtsnider-c.chatgpt.site/) in the browser used to play. In the Garden menu, select **Export save**. On Render select **Import save**, choose the file, check the preview and confirm **Replace garden**. The two sites save independently.

### Version 2.17.0 · December 23, 2026

[Dewdrop Garden](https://dewdrop-garden-dfe.holtsnider-c.chatgpt.site/) joins [Pocket 3D](https://dfe-directory.onrender.com/?type=pocket&group=3d) and [Simulation](https://dfe-directory.onrender.com/?type=games&kind=Simulation) as its own game. Meet twelve animals and raise a family of creatures. The catalog now includes 93 themes.

### Version 2.16.1 · December 23, 2026

[Pocket Grove](https://dfe-pocket-grove.onrender.com/) has a new cover featuring Pip and Dew in the Brook Dash stadium. The game now uses low-poly models and a closer garden camera. Existing saves carry over in the same browser.

### Version 2.16.0 · December 23, 2026

[Pocket Grove](https://dfe-pocket-grove.onrender.com/) joins [Pocket 3D](https://dfe-directory.onrender.com/?type=pocket&group=3d) and [Simulation](https://dfe-directory.onrender.com/?type=games&kind=Simulation). Hatch two pets, play fetch and train for an obstacle race. Your garden stays in the browser where you raised them. The directory now has 92 themes across 56 games, 24 tools, 8 catch-ups and 4 stories.

### Version 2.15.0 · December 23, 2026

[Duelist Lab](https://dfe-duelist-lab.onrender.com/) joins [DFE Visual](https://dfe-directory.onrender.com/?type=tools&q=DFE+Visual) in Tools. Track Yu-Gi-Oh! Rogue Duelist character picks and card choices. Import a game backup to review runs and first-loop clear projections. There are 91 themes across 55 games, 24 tools, 8 catch-ups and 4 stories.

### Version 2.14.0 · December 23, 2026

[Plant Plot](https://dfe-plant-plot.onrender.com/) joins [Tools](https://dfe-directory.onrender.com/?type=tools&q=landscaping). Map landscaping work, record visits and check how local weather affects the next suggested visit. The directory now includes 90 themes across 55 games, 23 tools, 8 catch-ups and 4 stories.

### Version 2.13.0 · December 23, 2026

[Weather Lab](https://dfe-weather-lab.onrender.com/) joins Stock Lab in [DFE Visual](https://dfe-directory.onrender.com/?type=tools&q=DFE+Visual). Open the forecast, scores, backtest or sources from one listing. The directory now includes 89 themes across 55 games, 22 tools, 8 catch-ups and 4 stories.

### Version 2.12.0 · December 23, 2026

The directory lists 88 themes across 55 games, 21 tools, 8 catch-ups and 4 stories. C4 Cup joins Pocket 3D and Iron Cathedral joins Squad action. Pocket Broadcast, Pocket Peloton and Kirby, NO. reflect the latest public releases.

Keep circuit series as starts on pocket-racing. Include the series key, legacy ID, search keywords and track shortcuts. Pocket Chaos retains the total-chaos ID for existing favorites. The standalone Pocket ATV remains in 3D.

### Version 2.11.0 · December 22, 2026

[Pocket Wingsuit](https://dfe-pocket-wingsuit.onrender.com/) joins [3D games](https://dfe-directory.onrender.com/?type=pocket&group=3d) and [Flight](https://dfe-directory.onrender.com/?type=games&kind=Flight) with one shared favorite. Search for White Divide, Red Meridian or Neon Sound to find the game. Choose a route on the launch screen.

The directory now lists **93 themes** across **60 games, 21 tools, 8 catch-ups and 4 stories**.

### Version 2.10.0 · December 22, 2026

[Riftburn](https://dfe-riftburn.onrender.com/) joins [3D games](https://dfe-directory.onrender.com/?type=pocket&group=3d) and [Flight](https://dfe-directory.onrender.com/?type=games&kind=Flight) with a shared favorite. Its three missions support touch, keyboard, mouse and gamepad. The title screen includes a player for all four original metal tracks.

The directory now lists **92 themes** across **59 games, 21 tools, 8 catch-ups and 4 stories**.

### Version 2.9.0 · December 21, 2026

The directory lists **91 themes** across **58 games, 21 tools, 8 catch-ups and 4 stories**. [Pocket Peloton](https://dfe-pocket-peloton.onrender.com/) joins 3D games with direct starts for all six stages. [Stock Lab](https://dfe-stock-lab.onrender.com/) joins Tools with shortcuts to the historical backtest and paper portfolio. [Pocket Broadcast](https://dfe-pocket-broadcast.onrender.com/) follows the Patriots with illustrated play-by-play and replays.

The [Pocket collection](https://dfe-directory.onrender.com/?type=pocket) contains 22 games and one viewer. Pocket Broadcast uses `type: "catch-up"` and `pocket: "2d"` so it appears in both Catch up and [2D games & replays](https://dfe-directory.onrender.com/?type=pocket&group=2d) with a single favorite. Games still contains only playable titles. The 3D and 2D previews show recent releases. Pocket Racing continues to represent all three of its sections.

Updated the listings for Kirby, NO., Pocket Downhill, Pocket ATV and Total Chaos. The new [Downhill course picker](https://dfe-pocket-downhill.onrender.com/?series=beyond) and [Breaker Dunes free-for-all](https://dfe-pocket-atv.onrender.com/?map=breaker-dunes&mode=mayhem) bring the directory to 28 shortcuts. The shared mobile zoom fix leaves feature release dates unchanged.

### Version 2.8.0 · December 20, 2026

The directory lists **88 themes** across **57 games, 20 tools, 7 catch-ups and 4 stories**. [Kirby, NO.](https://dfe-kirby-no.onrender.com/), [You Are Traffic](https://dfe-you-are-traffic.onrender.com/) and [Allston Christmas](https://dfe-allston-christmas.onrender.com/) join Games. Pocket ATV now describes Classic controls, preload and freight car jumps. All nine Pocket Racing series reflect the new controller layouts.

For releases on the same day, Recently updated sorts by the optional `updatedTime` in New York local time (24-hour HH:MM:SS) and then by title. Entries with only a date follow timed releases that day. Use the verified live deployment time and refresh or remove it when changing the release date.

### Version 2.7.0 · December 20, 2026

The directory has **85 themes** across **54 games, 20 tools, 7 catch-ups and 4 stories**. [Pocket](https://dfe-directory.onrender.com/?type=pocket) brings together 21 of those games. All themes and Games show three Pocket shortcuts in the default grid at the most recently updated Pocket game's position. Use **Show individually** for the full grid. List view, title searches, favorites and other sort orders keep individual results. The Pocket collection and its groups have shareable links, and Back returns to the previous group.

| Group | Games |
| --- | --- |
| [Pocket Racing](https://dfe-directory.onrender.com/?type=pocket&group=racing) | Circuit cars (Formula, Stock, Prototypes), bikes and off-road (Bikes, circuit ATVs, Rally), Chariots, Pods and Total Chaos |
| [3D](https://dfe-directory.onrender.com/?type=pocket&group=3d) | Baseball, Downhill, ATV, Pow, Skate and Corner Pocket |
| [2D](https://dfe-directory.onrender.com/?type=pocket&group=2d) | Gridiron, College Hoops, Boxing, Hockey, Soccer and Volleyball |

Tap a cover to play. The information button opens controls, release notes, favorites, link copying and alternate starts where available. The 18 shortcuts include Rally stages, the chariot arena, Train Yard and the three Extreme courses in [Pocket Downhill](https://dfe-pocket-downhill.onrender.com/). Searching **ATV** finds both the standalone 3D game and the circuit series. Each has its own cover, favorite and URL. The standalone game now includes controller mapping and terrain and sound improvements.

For new Pocket listings, keep `type: "games"` and set `pocket` to `2d`, `3d` or `racing`. Racing has a dedicated group for all nine projected-view series. Each needs a unique `series` value matching the launch URL and a place in `RACING_SECTIONS` in catalog.js. The three newest series are [Prototypes](https://dfe-pocket-formula.onrender.com/?series=prototype), [ATVs](https://dfe-pocket-formula.onrender.com/?series=atv) and [Rally](https://dfe-pocket-formula.onrender.com/?series=rally). A link such as [Rally](https://dfe-directory.onrender.com/?type=pocket&group=racing&series=rally) opens that game's full listing. The optional `starts` array holds labels and same-site HTTPS URLs. Check those routes in a browser before publishing.

### Version 2.6.0 · December 20, 2026

The directory now lists **81 themes** across **50 games, 20 tools, 7 catch-ups and 4 stories**. [Pocket ATV](https://dfe-pocket-atv.onrender.com/) joins Sports with solo riding and rooms for up to six. Search for **Train Yard** to find the game, or [open the freight train map directly](https://dfe-pocket-atv.onrender.com/?map=train-yard).

Search for **Pocket Racing** to see the six games on the shared host, each with its own direct launch link. A broader **racing** search also finds independent games such as Pocket ATV and Northline. The December 19 notes cover shared circuit changes to towing, revives and the Comet. The December 20 [Total Chaos](https://dfe-pocket-formula.onrender.com/?series=chaos) card explains how to start 5v5 football while the race continues. [Roster Radar](https://dfe-fantasy-catch-up.onrender.com/) now reflects the December 19 Week 15 snapshot. The 15 Featured choices, existing favorites and Recently updated default are unchanged.

### Version 2.5.1 · December 19, 2026

The [Pocket Pow Chaos shortcut](https://dfe-pocket-pow.onrender.com/?mode=chaos) opens the game with Chaos selected. The original Pocket Pow card keeps its ID and standard launch link so returning players can resume their preferred mode. The updated card covers the five-star patrol chase, stolen snowmobiles, helicopter flight and avalanche escapes.

### Version 2.5.0 · December 19, 2026

The directory has **80 themes**, including **49 games, 20 tools, 7 catch-ups and 4 stories**. [Pocket Pow](https://dfe-pocket-pow.onrender.com/) joins Games under Sports with downhill skiing and snowboarding on three trails. [Midnight Wire](https://dfe-midnight-wire.onrender.com/) joins Strategy, and [ThrowScope](https://dfe-throwscope.onrender.com/) joins Tools for local throwing video review.

Search for **Pocket Racing** to see six games. Each has its own cover, favorite and direct launch link. Keep the `series` parameter on links to this shared host so a saved selection opens the requested game.

| Game | Direct launch |
| --- | --- |
| Pocket Formula | [Open-wheel racing](https://dfe-pocket-formula.onrender.com/?series=formula) |
| Pocket Stock | [Stock cars](https://dfe-pocket-formula.onrender.com/?series=stock) |
| Pocket Chariots | [Chariot racing](https://dfe-pocket-formula.onrender.com/?series=chariot) |
| Pocket Bikes | [Motorcycles](https://dfe-pocket-formula.onrender.com/?series=bike) |
| Pocket Pods | [Hover pods](https://dfe-pocket-formula.onrender.com/?series=pod) |
| Total Chaos | [Mixed grid](https://dfe-pocket-formula.onrender.com/?series=chaos) |

All 80 entries now have dated release notes linked to source commits. Highlights include Pocket Baseball 0.16.0 with Yankee Stadium, Pocket Gridiron's adjustable camera and Saltbound's crew campaign. The refresh keeps the original creation dates, the 15 approved Featured choices and the default All themes view sorted by latest update.

### Earlier releases

On December 17, 2026, [Pocket Skate](https://dfe-pocket-skate.onrender.com/) joined Games under Sports. That brought the directory to 72 themes, including 42 games. The mobile-first entry links to the public Render game and includes an original Harbor Lights cover. The weekly Featured pool stayed at 15.

The December 15 Infierno Liberado editorial release covers Hotfix 2.0.2, with 160 issue dossiers, 85 content topics, 38 Catch Up briefings and 13 release summaries. Last patch opens the four changes from the latest release. Twelve Team17 replies and the new reports about server counts and fog are recorded separately from the patch notes.

The December 15, 2026 audit brings the directory to **71 themes: 41 games, 19 tools, 7 catch-ups and 4 stories**. Pocket Formula is a new mobile-first open-wheel racing entry with a distinct original cover and a verified public Render deployment, covering four circuits, up to 22 cars, private two-driver races, tire strategy and configurable damage. Its creation date is December 14 in New York; its latest checked release is December 15. The multiplayer server is not a second listing. Explicitly private Side A, the separate private Halo project, previews, personal projects and match infrastructure remain outside the catalog.

Refreshed live release metadata for Budgetboard, Pocket College Hoops, Pocket Baseball, CHALK, Hollow Reach, The Long Reckoning and Huddle Soccer, plus missed earlier releases for DSL, BREACH, Night Transfer, Last Exit, Claim Denied, MyPassages, The Sleeve Notes, Soph(more) Slump(?) and Battlezone. Each date refers to the deployed feature release rather than the directory edit. Huddle NFL retains its last verified NFL release date; Infierno Liberado's automated source collections do not reset its editorial release date. Existing catalog IDs, favorites, default sorting, URL routes and the 15 approved Featured themes are unchanged.


The December 11, 2026 coverage audit brings the directory to **70 themes: 40 games, 19 tools, 7 catch-ups and 4 stories**. Compared the current catalog with 110 Render services (90 active and 20 suspended), 127 repository branches, and distinct routes on shared hosts. Added **MayhemManaged, Instrument Journey, Huddle Soccer, Scrum Daily, Arcade Classics and Nissan Z Daily**, each with a verified live destination, original creation date, device guidance, searchable aliases and a matching original cover. The older Scrum and Arcade releases remain clearly labeled early builds; discovering them today does not reset their release dates. These six additions remain outside the approved Featured pool.

Shared-host coverage now distinguishes Garage Journey's vehicle workshop from Instrument Journey's guitar workbenches, and Huddle's NFL edition from Huddle Soccer. The NFL card explicitly selects `?sport=nfl` so a saved soccer preference cannot divert it. The main Daily Flyer host still serves the distinct Scrum Daily, Arcade Classics and Nissan Z Daily routes even though some older dedicated services are suspended. Existing public-catalog exclusions, private experiences, staging copies and multiplayer/research backends remain outside the listing.

Updated verified release notes for The Long Reckoning's three-player battle co-op, DownSight's 25 weapons and mobile rack, Skyward's eight-operation crisis campaign, Pocket Baseball's mobile close plays and replays, Pocket Soccer's touch controls, Roster Radar's dated Week 14 snapshot, and Hollow Reach's eleven spaces and improved visibility. Corrected the older Hockey note's source and assigned the November 29 soccer release to its own Huddle Soccer card. Huddle's NFL note now cites its actual November 26 edition. Original creation dates and the 15-entry Featured pool are preserved.

The December 12, 2026 Dayboard and MayhemManaged refresh reflects the published `4bae8aa3c70ed690456045c84c2a56812ce647b5` release. Dayboard 1.7.0 supports browser-local boards and optional private-account synchronization across devices; the deployed build reports personal accounts configured and shared team boards disabled. Both apps now build from Dayboard Core 1.0 for shared task rules and board presentation. MayhemManaged exposes the client project board with project filters, priorities, checklists, recurrence, Today pinning and archive/restore alongside its account workspace and guided source imports. Sharing those modules does not synchronize personal Dayboard boards with MayhemManaged client records, enable shared team boards, or promise automatic provider synchronization. Original creation dates, public-catalog exclusions and the Directory Featured pool remain unchanged.

The December 11, 2026 visual refresh renames Moneyboard to **Budgetboard**, with a forest-and-paper field-guide identity and matching directory cover. The stable catalog ID and artwork key preserve existing favorites and cover associations. Its budget, account data, and Simple / Moderate / Expert experiences continue unchanged.

Budgetboard launches at **https://dfe-budgetboard.onrender.com/**, verified live on December 11, 2026. The former `https://dfe-moneyboard.onrender.com/` URL and Moneyboard names remain search aliases. The old address stays accessible so visitors can export their browser-saved example; the new address uses the same account backend.

The December 11, 2026 Moneyboard addition brings the directory to **64 projects (39 games)**. This first money-learning release combines a fictional 23-year-old’s example, private account budgets, monthly planning, bill timing, savings goals, decision practice and habit XP. Simple, Moderate and Expert experiences reveal different levels of guidance around the same budget. Its original cover uses the app’s dark palette and clearly labeled fictional cash-flow example. It remains outside the approved Featured pool with early-release readiness weight 2.

The December 11, 2026 Pocket Boxing addition brings the directory to **63 projects (39 games)**. Its first playable build combines four fictional opponents, three difficulty settings, quick bouts, a saved four-fight ladder, unlimited training and local two-player keyboard bouts. Touch play uses the shared DFE sports diamond with a tap guard and saved opacity, size, position, dead-zone and handedness settings; desktop keys can be remapped. Arcade knockdowns, round scorecards, original Canvas 2D fighters and synthesized ring audio complete the first release. The mobile-first entry remains outside the approved Featured pool with prototype readiness weight 1.

The December 11, 2026 Infierno Liberado refresh incorporates Hotfix 2.0.1 across 158 issue dossiers, 83 content topics, 36 Catch Up briefings and 12 release summaries. Released changes remain distinct from the planned Hotfix 2.0.2 work. Its directory entry records the tracker publication date and source commit; collection checks retain their separate timestamps inside the tracker.

The December 9, 2026 addition brings the directory to **62 projects (38 games)**. The Long Reckoning is listed as a first playable historical fiction campaign spanning 1918–1945, with top-down squad combat, personal choices, sourced history, desktop controls and adjustable twin-stick touch controls. Its original cover uses the game's field-map and letter imagery. It remains outside the approved Featured pool and carries prototype readiness weight 1.

The December 8, 2026 Infierno Liberado refresh incorporates Update 2.0, released December 7, across 147 issue dossiers, 76 content topics, 35 Catch Up briefings and 11 released-update summaries. Its directory entry uses the reviewed publication date; automatic source collection retains its separate timestamps inside the tracker. Original creation date, device guidance and Featured eligibility are preserved.

The December 3, 2026 refresh brings the directory to **61 projects (37 games)**. Added Rising Earth, an early single-player Dragon Ball action RPG, and Hollow Reach, an original single-player survival horror chapter, with original covers, verified public launch destinations and device guidance. Updated CHALK's 19 missions and tank damage systems, Skyward's four extended Crew Flights, and DownSight's 20 firearms, reactive targets and rifle echoes. Also corrected SUNCOAST's two-to-four-player co-op listing and recorded Loudsource's explicit, expiring Spotify control sessions. Every update keeps its actual published date and source commit; automated content refreshes do not become new feature-release dates.

Earlier December 3 additions were Northline, Tight Lines, the Rift City exploration prototype and Riftline's 3v3 battleground. Northline is the only new member of the approved Featured pool; the other additions remain ordinary catalog entries. Multiplayer servers are represented through their parent games. That refresh also updated twelve existing release summaries from live deployed commits, preserved original creation dates, and corrected OverDem0's launch URL to `https://dfe-overdem0.onrender.com/` while retaining its old RLCS hostname as a search alias. Nightglass's anthology description reflects its three illustrated chapters; Huddle includes all three soccer languages, and recent game and Dayboard improvements appear under Recently updated.

Edit `projects.json`; one object is one distinct theme. Every theme needs `device: {best, note}` and `featureWeight`. Set `best` to `mobile`, `desktop`, or `both` based on the main task and actual controls. Write a short, visible note explaining the recommendation and any role split (for example, phone guests and desktop organizers). These are editorial recommendations, not a claim that every device has been certified. Featured eligibility requires an explicit `featureEligible: true`; omitted or false values keep a theme out of the Featured pool without affecting its normal directory listing. New entries are not eligible unless approved for the pool. Set `featureWeight` from 1–5: 1 for a prototype, 2 for a pilot or early release, 3 for an ordinary entry, and 4 for a more developed experience; use 5 only with a clear reason. A positive weight alone does not enable eligibility, and zero still opts an approved theme out of features. Source-only links are also excluded. A concise optional `featuredSummary` can replace the usual description in the weekly details. Weekly highlights do not affect catalog sorting, counts, or copied links. Keep aliases in `aliases` rather than adding duplicate cards. Set `url` to the actual launch URL, including a required route or query parameter. The metadata includes `sourceUrl` for maintenance, but the normal card opens the app.

The `createdAt` field records the earliest documented theme addition/build or first deployment where that is the only evidence. Dates are calendar dates in America/New_York. Use `datePrecision: "month"` for month-only evidence and a day-01 sorting anchor; the UI displays an approximate month only. Use `datePrecision: "unknown"` and `createdAt: null` if there is no reliable date. Keep `dateSource` honest. This migration to the directory is not a new creation date for every old theme.

Types are `games`, `catch-up`, `tools`, and `stories`. Subtypes support filtering the games further. Search includes names, former names, descriptions, update notes, genres, tags, and launch URLs. Sorting supports newest, recently updated, oldest, name, and type. Favorites and view choices are local to the visitor's browser. Filter/search state can be shared through the URL.

Use `updatedAt`, `updateSummary`, and `updateSource` together for a verified published change. The date is the America/New_York date of the actual project change, not the day its directory entry was reviewed. Keep the source commit URL for the evidence behind each note. `?type=all&sort=updated` opens recent work across the collection; projects without an update date fall back to their creation date. Creation sorting and approximate-date labels remain independent.

The November 23, 2026 full collection audit brings the directory to **51 projects (27 games)**. The audit compared all 65 DFE Render services and 96 repository branches with the catalog. Added LMW Connections, SUNCOAST, First Riff, Galaxy Granite Journal, Hell Let Loose Field Brief, Commander Opening Plan, BirthDay Today, and Passages Daily. Each has a verified launch URL, original date evidence, search aliases, and a matching cover. LMW is listed as an independent alumni networking pilot and uses its navy/orange palette. Passages Daily is a distinct daily practice companion; its “Tim Today” alias now resolves to that app instead of the MyPassages coaching site. The prior Gravebloom and Dayboard pins were replaced by the weekly rotation described below.

When reviewing the collection, compare active user-facing Render services and distinct theme routes against `projects.json`, not only recent branches. Shared-host themes need separate entries when they are distinct experiences; staging copies and multiplayer/research backends do not. Source-only precursors and suspended duplicate services are not advertised as active apps. Keep the existing public-catalog exclusions below. New themes are still added explicitly to this catalog; creating another service or branch does not synchronize it automatically.

The November 22, 2026 addition brings the collection to 42 projects (25 games). Pocket Volleyball adds 2-on-2 beach doubles, solo play, same-screen versus and co-op, and private online versus or co-op for two devices. Matches are best of three with sets to 11 or 21, and controls support touch, keyboard and gamepads. Its court cover uses the game's sand, navy, blue and coral palette. Gravebloom and Dayboard retain their featured positions.

The November 19, 2026 review contains 41 projects (24 games). Added Gravebloom, a Diablo-style co-op action RPG with three classes, three areas and bosses, randomized loot, and a claim-or-cleanse boss-heart choice. Gravebloom and Dayboard are featured together above the default Games collection and All projects view. The highlights stay in place when sorting; search, favorites, game-kind filters and other categories show only their matching collection. Featured entries also have a small badge in normal cards and list view. Refreshed Farwake with the corridor opening, perks, guidance and music changes; Pocket Baseball with its phone HUD; and Infierno Liberado with its November 18 evidence review. Dayboard retains its actual November 16 release date.

The November 16 review added Skybreak, Trailmark and Loudsource with matching cover art after verifying their source and live deployments. Refreshed Farwake, Pocket Baseball, Sunday Broadcast, Skyward, Huddle, Dayboard and Infierno Liberado with dated, source-backed notes. Huddle includes the Brazilian Portuguese Manchester City edition and the November 16 NFL/soccer snapshot. Dayboard describes its live personal board; team mode is not advertised while activation remains incomplete. Trailmark is labeled a pilot with foreground-only monitoring and routes awaiting field checks. Loudsource keeps its original service date, with the party redesign recorded as a November update.

The wedding notebook and Roast Machine remain excluded from this public catalog. Next Chapter retains its existing listing; the earlier exclusion was for a separate copyable list. Match servers are infrastructure for their parent games, not duplicate catalog entries.

The root URL opens **All themes**, sorted recently updated first, including for returning visitors. All themes is the first navigation option. Explicit shared URL filters still take precedence: `?type=games` opens Games and `?type=tools` opens Tools. Search from the landing page covers every theme. Explicit category, device, game-kind, and favorites filters keep their scope. When a scoped search has matches outside those filters, “Search all projects” retains the query and clears the restrictions. Favorites and display style persist in the browser; category and device choices are shared through the URL and do not silently change a later visit to the root.

## Device discovery and weekly features

The approved Featured pool is **Farwake, Dayboard, Skyward, Infierno Liberado, Ball Knowledge, Further In, BREACH, DSL, Saltbound, Huddle, CHALK, Pocket Gridiron, Pocket Soccer, Pocket Baseball, and Northline**. Only these 15 themes have `featureEligible: true`. Northline is eligible for the regular weighted rotation; it is not pinned to the current week. Other themes remain in the full directory. With the existing three-distinct-types rule, Dayboard appears every week as the pool's only tool; game and catch-up picks rotate. Mobile-focused weeks currently fall back to mixed picks because the pool has no mobile-friendly tool.

Titles containing Pocket are recommended mobile-first, including Corner Pocket. Desktop controls may still be available. Cards and list rows show **Best on mobile**, **Best on desktop**, or **Mobile & desktop** with an explanatory note. Weekly picks have a device icon and a **Details** button for the full notes. The device selector offers Any device, Mobile-friendly, Desktop-friendly, and Good on both. Mobile and desktop filters include both-device themes; Good on both shows only those themes. Shared filters use `?device=mobile`, `?device=desktop`, or `?device=both`. Device filters compose with the existing search, categories, favorites and sorting.

A one-click suggestion uses the browser's coarse-pointer and viewport media query to offer phone/tablet browsing or keyboard-and-mouse browsing. It is a hint, not an automatic filter. Every visitor starts with all themes unless their link explicitly requests a filter. Open **Filters** from the header to choose a device. Taller phone screens also include a one-tap device shortcut.

`featureEdition(projects, now)` selects three weekly themes with three distinct types whenever the catalog supports that. The seeded selection is the same for everyone viewing the same catalog version. Weeks start **Monday at 00:00 in America/New_York**, including daylight-saving transitions. The four-week cycle, anchored to November 23, 2026, is mixed → mobile-friendly → mixed → desktop-friendly. Focused weeks use only recommendations suited to that device; they fall back to a mixed edition if fewer than three types are eligible. Category rotation advances independently, so every type can appear in every focus. Mixed weeks include a suitable recommendation for each device when possible.

Readiness weights drive the random draw, with a modest 20% boost for verified additions or updates within the preceding eight weeks. Dates are evaluated at the week's start so weights do not drift during the week. Consecutive weeks avoid the same trio whenever another combination is possible. The rotation requires no scheduled deployment, task, database, or service: opening the directory computes the current week, and an already-open page updates within a minute or when its tab becomes visible. Changing catalog metadata or eligibility can recalculate the current edition, so routine editorial changes should keep that in mind.

Weekly features appear on the unfiltered All themes view. Scoped browsing shows its matching collection; the current weekly picks retain a “This week” badge in cards and list view. Old `featuredRank` pins are retired. Keep device notes and weights current when maintaining a theme.

`artwork.js` contains original lightweight SVG cover scenes with no network dependencies. Add a matching artwork key when adding a theme, or intentionally reuse an existing relevant scene. The build validates catalog data and artwork mappings before publishing.

Empires is a separate game within the DSL site, which has no reliable direct-selection URL; the card explains that choice. Pocket Hockey and Pocket Soccer share hosting but use different `sport` query values. The Sleeve Notes, Magic Duel, and WHEN ANTS STARE use their verified Render service hosts rather than old source-only or private-preview links.

The directory does not make live uptime claims and does not contain personal board or career-journal data. Source changes in this branch auto-deploy the directory only; the other projects are linked destinations.
