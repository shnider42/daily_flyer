# Rising Earth development instructions

## Scope and source

Work on Rising Earth as a standalone DFE game. Its shared-repository home is `games/rising-earth/` on the isolated `feat/rising-earth` branch. Keep changes to the game and directly required supporting files. Do not merge into `master`, change the DFE directory, or alter unrelated games/services unless the user requests that work.

The standalone Sites checkout also has its own repository and `.openai/hosting.json` identity. Preserve that identity when updating the existing Site. The public hosting target is a free Render Static Site publishing `games/rising-earth/dist` from the isolated feature branch. Do not introduce paid compute, a database, or an account backend for features that can remain local.

## Complete controls from the start

Treat full input rebinding as a DFE starting requirement. Every new game action must enter the central action registry with a user-visible label, default bindings, and editable primary and secondary slots. This includes movement, hold actions, pause/resume, interaction, secondary actions, and camera controls. Support keyboard keys, mouse buttons, and mouse-wheel directions wherever the action makes sense.

Do not add hidden aliases or hard-code an extra gameplay shortcut outside the registry. Resolve input, held actions, hints, tutorials, and menus through the same bindings. Preserve settings across reloads, handle binding conflicts explicitly, and clear held input when focus, capture, mode, or control geometry changes. Avoid unsafe default modifier combinations; descent uses X, not Ctrl.

Browser and operating-system shortcuts remain browser-owned. Native Escape always releases pointer capture and cannot be remapped by the game, even when the game's Pause action is assigned elsewhere. Make that distinction visible in settings. Keep ordinary text input, form editing, and menu keyboard access usable.

Continuous captured mouse look is the desktop default, with an explicit optional drag-camera mode. Release capture for menus and interruptions. Clear input on capture loss and pause without navigating away or closing the page. Do not treat a capture denial as a fatal game error.

## Shared touch behavior

Preserve the shared DFE two-stick layout and pointer ownership rules: movement on the left, look on the right, deliberate Strike beside the look stick, and Actions/Ki/Dodge above. Looking across Strike must not attack. A third pointer must not steal either thumb. Strike dragging may look while intentionally attacking.

Control opacity, size, spacing, dead zones, and sensitivity must remain adjustable and persistent. Touch controls must fit the available safe area, retain usable targets, and reset held state on cancellation, lost capture, menus, and geometry changes. New secondary techniques belong in the existing Actions menu unless a new primary control is explicitly justified.

## Core gameplay and persistence

Keep this pass focused on reliable movement, combat, flight, readable reactions, and limited destruction. Avoid expanding the campaign or adding systems without a task reason. Optional lessons must not skip required objectives or create repeatable reward exploits.

Keep progression operations immutable and save normalization tolerant of older data. Destruction is world-scoped, uses authored props, and must remove only the matching collider. Protect quest landmarks and arrival points. Terrain and surviving cover must block attacks before targets behind them receive damage. Cap effects and debris; use shared or instanced geometry where appropriate.

Saves are local to the current browser origin. Preserve export/import when changing hosts and do not imply cloud synchronization. Before persisting player coordinates, verify that the live world matches the state's world. Pause or fault recovery must cancel pending attack releases, and delayed callbacks must verify their expected mode before applying changes.

## Performance and validation

Read the [DFE 3D performance guide](../../docs/3d-game-performance.md) before substantial rendering, animation, world, or effects changes. In a standalone checkout where this relative path is absent, locate the existing shared-repository guide rather than inventing different standards.

Keep scene-buffer resolution independent of CSS layout and input coordinates. Bound per-frame work, dispose owned GPU resources when rebuilding worlds, and preserve a usable compatibility renderer. Test the specific behavior changed, including save migration or collision ordering when relevant. Do not claim hardware performance from deterministic tests or a graphics-disabled browser.

Record actual checks and their limits in `QA.md`. Keep temporary browser harnesses outside deployed assets. Publish only the intended source state; verify the hosting result before reporting a URL as live.
