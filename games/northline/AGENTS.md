# Northline

Keep this game independently deployable. Do not merge or change another DailyFlyer game as part of Northline work.

Use the existing DFE mobile pointer primitives under `shared/mobile-controls/`, and keep the served files under `public/dfe-controls/` synchronized. Preserve saved preferences and garage data. Maintain Y top / X left / B right / A bottom, with at least 44px rendered touch targets. Verify simultaneous steering and throttle, third-pointer ownership, and lifecycle cancellation.

Keep player and opponent scoring on the same ordered route logic. Test any route/physics edits against actual authored circuits; passing a synthetic circle alone is not sufficient. Verify police replanning with stationary and moving targets.

Source modules are plain ES modules and Canvas 2D. Avoid introducing a build tool or runtime dependency unless it resolves a concrete need. Be candid about what was tested in a harness versus a browser or physical phone.
