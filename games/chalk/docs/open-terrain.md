# Open terrain, ballistics and performance

Chalk 1.33.1 / wire protocol 19. Random Operations is the map-generation testbed; the shared combat and collision improvements also apply where used by authored missions.

## Layout selection and reproducibility

The builder separates `mapType` (terrain/building theme) from `mapLayout` (geography and routes). `auto` chooses a suitable layout for the theme. The six explicit choices are:

| Layout | Intended play |
| --- | --- |
| Scattered villages | Dispersed settlements, winding farm lanes and uneven approaches; transports and recon have useful distance to cover. |
| Organic old town | Crooked streets, interior blocks, courts and narrower infantry connections around vehicle routes. |
| Spokes & broken rings | An off-center hub with curved outer routes, multiple spokes and a broken vehicle ring. |
| Valley & side passes | A winding corridor, rocky shoulders and shorter bypasses that reconnect with the main route. |
| Braided river | Two branching channels, islands and three permanent vehicle crossings. |
| Compounds & yards | Separate sites, perimeter walls, deliberate vehicle gates and narrower personnel routes. |

`mapSeed` controls physical geometry. Changing the orders seed, team, time of day or loadout does not move roads or buildings. Layout choice is retained in saved settings, encoded setup links and the room's authoritative configuration. Old version-1 setup links without a layout use `auto`; they generate the new family rather than reproducing the old rectangular street grid. Campaign progress storage is separate.

## Geometry and navigation contract

Roads carry sampled `points` and `roadWidth`. Their bounding rectangles are for conservative culling only. Rendering, previews, tactical maps, reserved road clearances, vehicle routing and service placement use actual centerlines. Rendering must not introduce an additional smoothing pass that moves the pavement away from the route.

The road graph records connected samples, widths and infantry-only edges. Vehicle routes observe width and collision clearance. Destruction retains the existing geometry revision so stale paths and visibility indexes can be discarded after a wall changes.

Polygon river banks use the same points for visible water and movement-only navigation solids. They do not block bullets or line of sight. Infantry, oriented vehicle hulls, local tactical movement and client movement prediction must all agree on those boundaries. Crossing gaps remain navigable. An object's bounding rectangle must not turn a dry polygon corner into water.

Legacy rectangular wall movement retains its conservative square padding. `solidContainsPoint` and `segmentSolidEntry` preserve that contract while applying exact polygon collision. `circleIntersectsSolid` remains available for exact circular overlap where that is the intended physical test.

Buildings retain their actual axis-aligned interiors and doors. Visual rotation without collision/interior rotation is deliberately avoided. Valley rocks are low, impassable ground that shapes movement; they do not block sight or projectiles. This release does not simulate height, hull-down elevation, or shooting over ridges. River bridges remain permanent; destroying and repairing the only usable crossing requires a separate logistics design. Compound perimeter walls use existing structural destruction, while their planned entrances remain open. Infantry-only road-graph edges guide AI route selection without creating invisible vehicle barriers over open ground.

## Projectile travel and damage

All values below are game world units. They are balance settings, not claims about real weapon performance. Physical flight range is independent of AI sight, engagement decisions and safe reserve staging.

| Family | Maximum travel | Full damage through | Damage multiplier at maximum travel |
| --- | ---: | ---: | ---: |
| Rifle, SAW and hostile equivalents | 1,800 | 600 | 0.45 |
| Compact carbine | 1,200 | 360 | 0.28 |
| Heavy assault loadout | 1,500 | 460 | 0.38 |
| Downed sidearm | 780 | 285 | 0.25 |
| Scoped rifle | 2,400 | 1,600 | 0.72 |
| Vehicle machine gun | 1,800 | 850 | 0.50 |

Falloff is continuous smoothstep between the effective and maximum distances. Impact damage uses distance at the actual collision, including the final partial movement segment. Existing projectile speeds and close-range weapon cadence are retained.

Generated-operation AP and HE shells travel up to 3,000 units. AP penetration falls after its effective range, reaching 72% at maximum travel. HE retains its explosive payload rather than scaling blast strength as if it were a kinetic bullet. Smoke and flare ranges stay at their existing values.

The authority bounds active projectile admission at 2,048. Reaching that limit refuses a new shot before spending ammunition or starting a shot cooldown. It does not delete an older live bullet. Near-pass suppression applies at most once per projectile/person and remains blocked by intervening cover.

Opposing projectile presentation must not reveal a hidden origin through start position, flight age, remaining range, travelled distance or private target IDs. Public tracer presentation uses the current visible segment. Longer travel never expands fog visibility or gives AI a new detection range.

## Performance changes and diagnostics

The static game runs Canvas 2D in the browser. The co-op service runs authoritative simulation and snapshots. A hosting upgrade can relieve server CPU pressure; it cannot provide more rendering CPU/GPU to a player's browser.

A static wall index returns conservative candidates for sight and projectile tests. Exact tests still decide hits and visibility. Index validity includes geometry revision, source-array identity and count. Rotated vehicle hull tests first reject distant objects by their bounding rectangles, then perform exact geometry only for nearby candidates. Building cutaway lookup also reuses an ID map instead of repeatedly scanning the full building array. The desktop HUD avoids rewriting an unchanged scale before measuring panel layout.

**Settings → Video → Performance display** reports browser FPS, frame interval/p95 and render buffer resolution. During co-op it additionally reports network round-trip time, age of the latest received update and aggregate server tick p95. Foreground frame intervals longer than one second remain in the meter instead of resetting it to “Measuring.” Visibility and scene changes still start a fresh sample window; low frame rates retain one decimal place. These numbers answer different questions:

- Low FPS with healthy updates points toward browser rendering or local work.
- Old updates and high ping can indicate connection or scheduling delay.
- Server tick work above its roughly 33.3 ms budget means the authority cannot consistently complete a 30 Hz step on time.

`/health` and heartbeat replies expose bounded aggregate timing, including observed simulation cadence and queued time. Timing contains no player identifiers, room codes, positions or private AI state. Tick work is elapsed process time including simulation and snapshot preparation across rooms; it is not a CPU allocation percentage. An empty server is not a meaningful combat load test.

Chalk's existing co-op service was upgraded on December 13, 2026 to Render's `1c-2g` plan (one instance, 1 CPU, 2 GB RAM), with user approval for $25/month. A vertical upgrade preserves the single-authority room design. Running multiple independent instances would require room-aware routing/shared session architecture first. The static site needs no paid compute tier for this change. Current plan specifications and prices were verified against [Render compute plans](https://render.com/docs/compute-plans) and [Render pricing](https://render.com/pricing).

## Validation scope

Focused regression coverage exercises deterministic layout selection and sharing, server/client terrain reconstruction, road and polygon rendering, traversable crossings, rotated hull clearance, narrow legacy breaches, candidate-index completeness, geometry invalidation, long-range impacts, damage curves, projectile capacity, AI range separation and multiplayer projection.

Controlled Node benchmarks isolate CPU calculations rather than browser FPS:

| Frozen workload | Before | After |
| --- | ---: | ---: |
| 320 projectiles, 600 off-ray walls, eight human-controlled actors: median authoritative tick | 1.848 ms | 0.558 ms |
| Same projectile fixture: p95 authoritative tick | 2.830 ms | 0.924 ms |
| 512 point-visibility checks on a 222-wall map | 0.979 ms | 0.305 ms |
| Four visibility-mask polygons on the same map | 0.497 ms | 0.510 ms |
| 256 varied tank poses against 222 walls and 80 polygon river pieces | 18.079 ms | 0.543 ms |

These calculations exclude Canvas rasterization and network transport. The visibility-mask polygon cost is essentially unchanged. The projectile and hull fixtures deliberately contain many distant obstacles; real gains depend on battlefield composition. Matching collision/visibility checksums and regression tests are required alongside timing comparisons. Final release validation also includes the complete test suite, real WebSocket clients and live browser checks.
