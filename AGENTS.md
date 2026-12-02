# Daily Flyer

For a new game or a change to mobile controls, read [DFE mobile game controls](docs/mobile-game-controls.md) before designing or editing the interface. Reuse the shared mobile-control primitives and the appropriate game profile, preserve saved preferences, and verify simultaneous touch input as well as the visible layout. A new game must not invent another right-thumb layout without a concrete gameplay need. When working on an older game branch, bring the current shared controls and this guide forward before adopting the standard; do not assume another branch's changes are already present.

For a new or updated 3D game, read [3D game performance](docs/3d-game-performance.md) before changing rendering or validating a release. Apply it at 2560×1440 as well as in a smaller window. Include the graphics backend and internal buffer size when reporting frame rates.
