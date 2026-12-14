# People and aftermath

Version 1.35.0 replaces Chalk’s simple oval/line figures with original articulated Canvas artwork. The Long Reckoning served as a reference for readable anatomy and consistent materials; none of its sprite shapes or assets are imported.

## What the player sees

Soldiers have distinct shoulders, elbows, hands, hips, knees and boots. Shaped helmets leave a small face and neck visible. Cloth panels, seams, restrained camouflage, webbing and pouches provide depth at normal zoom. Medics, leaders, support gunners, grenadiers, snipers, armored assault, anti-tank and night specialists retain recognizable equipment. Rifles, belt-fed weapons, scoped rifles, compact carbines and underbarrel launchers have separate silhouettes.

Civilians have separate shirt, jacket and tunic styles, trousers, hair or wraps, and varied skin and builds. Their hands remain empty. Standing, walking, running, bracing, reloading, observing and cowering use the same material and anatomy helpers. Reduced motion freezes gait, breathing and recoil offsets.

Recoverable casualties use a guarded posture with bent knees and arms close to the torso. Only the existing authoritative sidearm rules permit a raised pistol. Permanent bodies use six different resting poses with asymmetric joints and dropped equipment. A missing leg removes its lower limb and boot while retaining a clothed upper stump. Wounds and treatment wraps are positioned from the same joint geometry. Blood-off hides blood, while physical people and treatment wraps remain visible.

## Rendering and identity

- `person-appearance.mjs` supplies stable, immutable materials and proportions. An opaque cosmetic key preserves the source identity when a body gains fallback role fields or loses its original actor.
- `human-art.mjs` draws the shared head, torso, limbs and equipment, and poses living figures. Static upper bodies, arms, heads and leg bones use bounded caches at three-times raster resolution. Continuous knee and foot articulation keeps the boot size stable, while recoil, reloads and civilian gestures retain separate movement.
- `fallen-person-art.mjs` supplies six frozen poses, the recoverable pose, shared wound anchors and permanent body artwork. It does not consume simulation randomness or change health, position or visibility.
- `casualty-rendering.mjs` adds the current authoritative wound or treatment wrap separately from the cached body.
- `Renderer.bodySprite` caches at most 192 people, with an 80 × 64 native texture and an optional 160 × 128 detail texture for magnification. Both draw at the same 80 × 64 world footprint. Keeping both levels covers all 180 Random Operations bodies without zoom-related cache thrash, and limits pixel storage to 18.75 MiB. Body-cache eviction does not clear unrelated smoke, blood or terrain textures.

The campaign and Random Operations both record the original cosmetic key at death. Random Operations also supplies it in visible actor projections, because “squad” and “enemy” are relative to the viewing participant. Material cache keys include that projected palette family. Keys do not contain a literal source actor ID, and they do not add visibility or authority. Protocol 20 remains compatible; older snapshots derive a fallback from their actor identity.

## Verification

Regression coverage checks source appearance after death and JSON snapshot replacement, the same transition through both faction views, deterministic poses, absent lower limbs and boots, aligned wound anchors, blood-off and treatment behavior, downed sidearm eligibility, reduced motion, bounded texture caching, clean observer presentation and existing visibility rules.

Browser checks use the real renderer for soldiers, irregulars, civilians, wounded people and fallen poses at normal scale and enlarged inspection scale. Desktop and touch-emulated layouts are checked separately. Headless rendering measurements describe that test environment; they are not a hardware frame-rate guarantee or a physical iPhone/Safari test.
