/** Locally bundled, credited field recordings. Sources, exact edit intervals,
 * hashes and reconstruction instructions live in audio/provenance.json and
 * audio/CREDITS.txt. A model/caliber substitution is always named below.
 * These are edited game sounds, not measured acoustic replicas of every gun. */
const freeze = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
};
export const AUDIO_SAMPLE_MANIFEST = freeze({
  "shot-1911-1": {
    "url": "./audio/shot-1911-1.wav",
    "duration": 0.36,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "1911, handgun, pistol, semi automatic, .45, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-1911-2": {
    "url": "./audio/shot-1911-2.wav",
    "duration": 0.36,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "1911, handgun, pistol, semi automatic, .45, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-1022-1": {
    "url": "./audio/shot-1022-1.wav",
    "duration": 0.25,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger 10/22, rifle, carbine, semi automatic, .22, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-1022-2": {
    "url": "./audio/shot-1022-2.wav",
    "duration": 0.25,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger 10/22, rifle, carbine, semi automatic, .22, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-1022-b-1": {
    "url": "./audio/shot-1022-b-1.wav",
    "duration": 0.25,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger 10/22, rifle, carbine, semi automatic, .22, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-rimfire-1": {
    "url": "./audio/shot-rimfire-1.wav",
    "duration": 0.27,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger Single Six, handgun, pistol, revolver, single action, .22, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-rimfire-2": {
    "url": "./audio/shot-rimfire-2.wav",
    "duration": 0.27,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger Single Six, handgun, pistol, revolver, single action, .22, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-glock17-1": {
    "url": "./audio/shot-glock17-1.wav",
    "duration": 0.34,
    "gain": 1,
    "kind": "shot",
    "source": "https://freesound.org/people/gezortenplotz/sounds/34982/",
    "license": "CC-BY-3.0",
    "recordedAs": "Glock 17 9mm fired at an outdoor range."
  },
  "shot-glock17-2": {
    "url": "./audio/shot-glock17-2.wav",
    "duration": 0.34,
    "gain": 1,
    "kind": "shot",
    "source": "https://freesound.org/people/gezortenplotz/sounds/34982/",
    "license": "CC-BY-3.0",
    "recordedAs": "Glock 17 9mm fired at an outdoor range."
  },
  "shot-glock17-3": {
    "url": "./audio/shot-glock17-3.wav",
    "duration": 0.34,
    "gain": 1,
    "kind": "shot",
    "source": "https://freesound.org/people/gezortenplotz/sounds/34982/",
    "license": "CC-BY-3.0",
    "recordedAs": "Glock 17 9mm fired at an outdoor range."
  },
  "shot-ppq-1": {
    "url": "./audio/shot-ppq-1.wav",
    "duration": 0.34,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Walther PPQ, handgun, pistol, semi automatic, striker, 9mm, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-ppq-2": {
    "url": "./audio/shot-ppq-2.wav",
    "duration": 0.34,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Walther PPQ, handgun, pistol, semi automatic, striker, 9mm, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-ppq-3": {
    "url": "./audio/shot-ppq-3.wav",
    "duration": 0.34,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Walther PPQ, handgun, pistol, semi automatic, striker, 9mm, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-tikka-1": {
    "url": "./audio/shot-tikka-1.wav",
    "duration": 0.48,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Tikka Model T3, rifle, bolt action, .30-06, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-tikka-2": {
    "url": "./audio/shot-tikka-2.wav",
    "duration": 0.48,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Tikka Model T3, rifle, bolt action, .30-06, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-marlin-1": {
    "url": "./audio/shot-marlin-1.wav",
    "duration": 0.42,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Marlin 336, rifle, carbine, lever action, .30-30, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-marlin-2": {
    "url": "./audio/shot-marlin-2.wav",
    "duration": 0.42,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Marlin 336, rifle, carbine, lever action, .30-30, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-1917-1": {
    "url": "./audio/shot-1917-1.wav",
    "duration": 0.48,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Springfield 1917, rifle, bolt action, .30-06, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-1917-2": {
    "url": "./audio/shot-1917-2.wav",
    "duration": 0.48,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Springfield 1917, rifle, bolt action, .30-06, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-mosin-1": {
    "url": "./audio/shot-mosin-1.wav",
    "duration": 0.52,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Mosin Nagant, rifle, bolt action, 7.62x54, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-mosin-2": {
    "url": "./audio/shot-mosin-2.wav",
    "duration": 0.52,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Mosin Nagant, rifle, bolt action, 7.62x54, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-mosin-3": {
    "url": "./audio/shot-mosin-3.wav",
    "duration": 0.52,
    "gain": 1,
    "kind": "shot",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Mosin Nagant, rifle, bolt action, 7.62x54, gunshot, near distance, front of shooter, left, right, stereo"
  },
  "shot-barrett-1": {
    "url": "./audio/shot-barrett-1.wav",
    "duration": 0.48,
    "gain": 1,
    "kind": "shot",
    "source": "https://freesound.org/people/qubodup/sounds/855596/",
    "license": "CC0-1.0",
    "recordedAs": "Barrett M82A1 single shot on a suspended wooden platform; extracted from 2019 US government video."
  },
  "shot-m249-1": {
    "url": "./audio/shot-m249-1.wav",
    "duration": 0.28,
    "gain": 1,
    "kind": "shot",
    "source": "https://freesound.org/people/Baelphazoar/sounds/568007/",
    "license": "CC-BY-4.0",
    "recordedAs": "Three single shots from an M249 machine gun on a range, around 2009."
  },
  "shot-m249-2": {
    "url": "./audio/shot-m249-2.wav",
    "duration": 0.28,
    "gain": 1,
    "kind": "shot",
    "source": "https://freesound.org/people/Baelphazoar/sounds/568007/",
    "license": "CC-BY-4.0",
    "recordedAs": "Three single shots from an M249 machine gun on a range, around 2009."
  },
  "shot-m249-3": {
    "url": "./audio/shot-m249-3.wav",
    "duration": 0.28,
    "gain": 1,
    "kind": "shot",
    "source": "https://freesound.org/people/Baelphazoar/sounds/568007/",
    "license": "CC-BY-4.0",
    "recordedAs": "Three single shots from an M249 machine gun on a range, around 2009."
  },
  "shot-870-1": {
    "url": "./audio/shot-870-1.wav",
    "duration": 0.34,
    "gain": 1,
    "kind": "shot",
    "source": "https://freesound.org/people/areniporgen/sounds/702672/",
    "license": "CC0-1.0",
    "recordedAs": "Remington 870 shooting outdoors, close, 12x70mm."
  },
  "1911-load": {
    "url": "./audio/1911-load.wav",
    "duration": 0.29056689,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "1911, handgun, pistol, semi automatic, .45, insert loaded mag"
  },
  "1911-unload": {
    "url": "./audio/1911-unload.wav",
    "duration": 0.29090703,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "1911, handgun, pistol, semi automatic, .45, detach loaded mag"
  },
  "1911-open": {
    "url": "./audio/1911-open.wav",
    "duration": 0.21927438,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "1911, handgun, pistol, semi automatic, .45, pull back slide"
  },
  "1911-close": {
    "url": "./audio/1911-close.wav",
    "duration": 0.13768707,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "1911, handgun, pistol, semi automatic, .45, release slide"
  },
  "1911-cycle": {
    "url": "./audio/1911-cycle.wav",
    "duration": 0.28324263,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "1911, handgun, pistol, semi automatic, .45, full rack"
  },
  "1911-dry": {
    "url": "./audio/1911-dry.wav",
    "duration": 0.10886621,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "1911, handgun, pistol, semi automatic, .45, dry fire"
  },
  "1911-safety": {
    "url": "./audio/1911-safety.wav",
    "duration": 0.07337868,
    "gain": 0.1,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "1911, handgun, pistol, semi automatic, .45, safety on"
  },
  "1022-load": {
    "url": "./audio/1022-load.wav",
    "duration": 0.30399093,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger 10/22, rifle, carbine, semi automatic, .22, insert empty mag"
  },
  "1022-unload": {
    "url": "./audio/1022-unload.wav",
    "duration": 0.20909297,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger 10/22, rifle, carbine, semi automatic, .22, detach empty mag"
  },
  "1022-open": {
    "url": "./audio/1022-open.wav",
    "duration": 0.15,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger 10/22, rifle, carbine, semi automatic, .22, pull back bolt no mag"
  },
  "1022-close": {
    "url": "./audio/1022-close.wav",
    "duration": 0.13,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger 10/22, rifle, carbine, semi automatic, .22, release bolt no mag"
  },
  "1022-cycle": {
    "url": "./audio/1022-cycle.wav",
    "duration": 0.30138322,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger 10/22, rifle, carbine, semi automatic, .22, full cycle no mag"
  },
  "1022-dry": {
    "url": "./audio/1022-dry.wav",
    "duration": 0.10965986,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Ruger 10/22, rifle, carbine, semi automatic, .22, dry fire"
  },
  "mosin-dry": {
    "url": "./audio/mosin-dry.wav",
    "duration": 0.11451247,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Mosin Nagant, rifle, bolt action, 7.62x54, dry fire"
  },
  "mosin-cycle": {
    "url": "./audio/mosin-cycle.wav",
    "duration": 0.57133787,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Mosin Nagant, rifle, bolt action, 7.62x54, full cycle empty mag"
  },
  "mosin-single": {
    "url": "./audio/mosin-single.wav",
    "duration": 0.24501134,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Mosin Nagant, rifle, bolt action, 7.62x54, insert round into chamber"
  },
  "1894-open": {
    "url": "./audio/1894-open.wav",
    "duration": 0.23133787,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Winchester, Model 1894, rifle, lever action, .32 Winchester Special, lever down empty mag"
  },
  "1894-close": {
    "url": "./audio/1894-close.wav",
    "duration": 0.20893424,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Winchester, Model 1894, rifle, lever action, .32 Winchester Special, lever up empty mag"
  },
  "1894-cycle": {
    "url": "./audio/1894-cycle.wav",
    "duration": 0.42408163,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Winchester, Model 1894, rifle, lever action, .32 Winchester Special, full cycle empty mag"
  },
  "1894-load": {
    "url": "./audio/1894-load.wav",
    "duration": 0.25786848,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Winchester, Model 1894, rifle, lever action, .32 Winchester Special, load mag"
  },
  "1894-dry": {
    "url": "./audio/1894-dry.wav",
    "duration": 0.09954649,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Winchester, Model 1894, rifle, lever action, .32 Winchester Special, dry fire"
  },
  "870-open": {
    "url": "./audio/870-open.wav",
    "duration": 0.22714286,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://freesound.org/people/shelbyshark/sounds/508245/",
    "license": "CC0-1.0",
    "recordedAs": "Remington 870 ejecting one round then chambering another."
  },
  "870-close": {
    "url": "./audio/870-close.wav",
    "duration": 0.21668934,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://freesound.org/people/shelbyshark/sounds/508245/",
    "license": "CC0-1.0",
    "recordedAs": "Remington 870 ejecting one round then chambering another."
  },
  "870-cycle": {
    "url": "./audio/870-cycle.wav",
    "duration": 0.45394558,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://freesound.org/people/shelbyshark/sounds/508245/",
    "license": "CC0-1.0",
    "recordedAs": "Remington 870 ejecting one round then chambering another."
  },
  "nova-load": {
    "url": "./audio/nova-load.wav",
    "duration": 0.27721088,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Benelli, Nova, shotgun, pump action, 12 gauge,  load mag"
  },
  "nova-dry": {
    "url": "./audio/nova-dry.wav",
    "duration": 0.12628118,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Benelli, Nova, shotgun, pump action, 12 gauge,  dry fire"
  },
  "ppq-load": {
    "url": "./audio/ppq-load.wav",
    "duration": 0.27446712,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Walther PPQ, handgun, pistol, semi automatic, striker, 9mm,  Insert loaded mag"
  },
  "ppq-unload": {
    "url": "./audio/ppq-unload.wav",
    "duration": 0.2853288,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Walther PPQ, handgun, pistol, semi automatic, striker, 9mm,  Detach loaded mag"
  },
  "ppq-open": {
    "url": "./audio/ppq-open.wav",
    "duration": 0.21911565,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Walther PPQ, handgun, pistol, semi automatic, striker, 9mm,  Pull back slide"
  },
  "ppq-close": {
    "url": "./audio/ppq-close.wav",
    "duration": 0.17,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Walther PPQ, handgun, pistol, semi automatic, striker, 9mm,  Release slide"
  },
  "ppq-cycle": {
    "url": "./audio/ppq-cycle.wav",
    "duration": 0.30587302,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Walther PPQ, handgun, pistol, semi automatic, striker, 9mm,  Full cycle"
  },
  "ppq-dry": {
    "url": "./audio/ppq-dry.wav",
    "duration": 0.11952381,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Walther PPQ, handgun, pistol, semi automatic, striker, 9mm,  Dry fire from full trigger position"
  },
  "tikka-load": {
    "url": "./audio/tikka-load.wav",
    "duration": 0.27151927,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Tikka Model T3, rifle, bolt action, .30-06, insert loaded mag"
  },
  "tikka-unload": {
    "url": "./audio/tikka-unload.wav",
    "duration": 0.13238095,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Tikka Model T3, rifle, bolt action, .30-06, detach loaded mag"
  },
  "tikka-close": {
    "url": "./audio/tikka-close.wav",
    "duration": 0.21072562,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Tikka Model T3, rifle, bolt action, .30-06, full cycle no mag"
  },
  "tikka-cycle": {
    "url": "./audio/tikka-cycle.wav",
    "duration": 0.58049887,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Tikka Model T3, rifle, bolt action, .30-06, full cycle no mag"
  },
  "tikka-dry": {
    "url": "./audio/tikka-dry.wav",
    "duration": 0.11485261,
    "gain": 0.15,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Tikka Model T3, rifle, bolt action, .30-06, dry fire"
  },
  "barrett-cycle": {
    "url": "./audio/barrett-cycle.wav",
    "duration": 0.321678,
    "gain": 0.23,
    "kind": "mechanical",
    "source": "https://freesound.org/people/qubodup/sounds/855599/",
    "license": "CC0-1.0",
    "recordedAs": "Pulling and releasing a Barrett M82A1 charging handle; extracted from 2019 US government video."
  },
  "garand-clip": {
    "url": "./audio/garand-clip.wav",
    "duration": 0.56027211,
    "gain": 0.34,
    "kind": "mechanical",
    "source": "https://freesound.org/people/shelbyshark/sounds/505200/",
    "license": "CC0-1.0",
    "recordedAs": "Empty clip being ejected from an M1 Garand rifle."
  },
  "mosin-open": {
    "url": "./audio/mosin-open.wav",
    "duration": 0.21285714,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Mosin Nagant, rifle, bolt action, 7.62x54, bolt up"
  },
  "mosin-close": {
    "url": "./audio/mosin-close.wav",
    "duration": 0.20893424,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Mosin Nagant, rifle, bolt action, 7.62x54, bolt forward empty mag"
  },
  "tikka-open": {
    "url": "./audio/tikka-open.wav",
    "duration": 0.22,
    "gain": 0.24,
    "kind": "mechanical",
    "source": "https://opengameart.org/content/the-free-firearm-sound-library",
    "license": "CC0-1.0",
    "recordedAs": "Tikka Model T3, rifle, bolt action, .30-06, bolt up"
  }
});

const recordedAction = (id, gain = 1, playbackRate = 1) => ({samples:[id], gain, playbackRate, proceduralGain:0});
const actions = (prefix, {load=true,unload=true,open=true,close=true,cycle=true,dry=true} = {}) => ({
  ...(load ? {load:recordedAction(`${prefix}-load`)} : {}),
  ...(unload ? {unload:recordedAction(`${prefix}-unload`)} : {}),
  ...(open ? {open:recordedAction(`${prefix}-open`)} : {}),
  ...(close ? {close:recordedAction(`${prefix}-close`)} : {}),
  ...(cycle ? {cycle:recordedAction(`${prefix}-cycle`)} : {}),
  ...(dry ? {dryfire:recordedAction(`${prefix}-dry`)} : {}),
});
export const WEAPON_SAMPLE_MAP = freeze({
  'ruger-1022': {
    shot:{samples:['shot-1022-1','shot-1022-2','shot-1022-b-1'],gain:1.25,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'model recording',note:'Recorded Ruger 10/22 reports and action sounds; trimmed and mixed for the range.',
    mechanical:actions('1022'),
  },
  cz457: {
    shot:{samples:['shot-rimfire-1','shot-rimfire-2'],gain:1.10,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'recorded stand-in',note:'Recorded .22 report from a Ruger Single Six; smaller Tikka bolt gestures stand in for the CZ 457. No exact CZ recording is claimed.',
    mechanical:Object.fromEntries(Object.entries(actions('tikka')).map(([action,entry]) => [action,{...entry,gain:.72,playbackRate:1.06}])),
  },
  glock17: {
    shot:{samples:['shot-glock17-1','shot-glock17-2','shot-glock17-3'],gain:.84,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'model report; handling stand-in',note:'Recorded Glock 17 reports. Recorded Walther PPQ magazine and slide gestures provide the handling stand-in.',
    mechanical:actions('ppq'),
  },
  m1911: {
    shot:{samples:['shot-1911-1','shot-1911-2'],gain:1.35,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'model recording',note:'Recorded .45 1911 reports, magazine movements, slide actions, dry trigger and safety.',
    mechanical:{...actions('1911'),safety:recordedAction('1911-safety')},
  },
  glock22: {
    shot:{samples:['shot-ppq-1','shot-ppq-2','shot-ppq-3'],gain:1.38,playbackRate:.95},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'recorded stand-in',note:'Walther PPQ 9mm recordings with a modest lower pitch stand in for this .40 pistol; not a recording of a Glock 22.',
    mechanical:actions('ppq'),
  },
  remington700: {
    shot:{samples:['shot-tikka-1','shot-tikka-2'],gain:1.52,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'recorded stand-in',note:'Recorded Tikka T3 .30-06 report and bolt gestures stand in for the Remington 700 .308.',
    mechanical:actions('tikka'),
  },
  winchester94: {
    shot:{samples:['shot-marlin-1','shot-marlin-2'],gain:1.42,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'caliber report; model handling',note:'Marlin 336 .30-30 report; Winchester Model 1894 mechanics recorded from a .32 Winchester Special variant.',
    mechanical:actions('1894',{unload:false}),
  },
  garand: {
    shot:{samples:['shot-1917-1','shot-1917-2'],gain:1.52,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:1,
    category:'caliber stand-in; recorded clip',note:'Springfield 1917 .30-06 report stands in for the Garand; the empty-clip ejection is an actual M1 Garand recording.',
    mechanical:{clip:recordedAction('garand-clip')},
  },
  mosin: {
    shot:{samples:['shot-mosin-1','shot-mosin-2','shot-mosin-3'],gain:1.62,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'model recording',note:'Recorded Mosin-Nagant 7.62×54R reports and bolt, trigger and single-cartridge gestures.',
    mechanical:{...actions('mosin',{load:false,unload:false}),single:recordedAction('mosin-single')},
  },
  barrett: {
    shot:{samples:['shot-barrett-1'],gain:1.48,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'model recording',note:'Recorded Barrett M82A1 report and charging handle, extracted from credited range footage.',
    mechanical:{cycle:recordedAction('barrett-cycle')},
  },
  m249: {
    shot:{samples:['shot-m249-1','shot-m249-2','shot-m249-3'],gain:1.58,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'model report',note:'Three recorded M249 single shots; feed and handling details remain authored.',
  },
  remington870: {
    shot:{samples:['shot-870-1'],gain:1.34,playbackRate:1},gain:1,playbackRate:1,proceduralGain:0,mechanismGain:0,
    category:'model report and cycle; some stand-ins',note:'Recorded Remington 870 report and pump cycle. Benelli Nova shell-loading and trigger gestures supply the remaining recorded handling.',
    mechanical:{...actions('870',{load:false,unload:false,dry:false}),load:recordedAction('nova-load'),dryfire:recordedAction('nova-dry')},
  },
  akm:{category:'authored',note:'Original authored AKM report, carrier and magazine sounds with outdoor reflections. No AKM field recording is bundled.'},
  mp5:{category:'authored',note:'Original authored MP5 report, internal bolt chatter and separate manual charging-handle sounds. No MP5 field recording is bundled.'},
  fal:{category:'authored',note:'Original authored FAL report, low body, carrier and charging-handle sounds. No FAL field recording is bundled.'},
  trg42:{category:'authored',note:'Original authored TRG 42 .338 Lapua report and magnum bolt sounds with distant rolling returns. No TRG 42 field recording is bundled.'},
  marlin1895:{category:'authored',note:'Original authored Marlin 1895 .45-70 report, lever and loading-gate sounds. The bundled .30-30 Marlin 336 recording is not presented as this firearm.'},
  'lahti-l39':{category:'authored',note:'Original authored 20 mm report, muzzle-gas detail and heavy charging-action sounds. No Lahti field recording is bundled.'},
  xm109:{category:'authored',note:'Original authored 25 mm prototype report, receiver movement and long pressure decay. This sound does not claim to be a recording or measured reproduction of the XM109.'},
  'kestrel-coil':{category:'authored',note:'Original fictional induction report: rail snap, inharmonic charge decay, low impulse and deliberate charging-sled contacts.'},
  'helios-plasma':{category:'authored',note:'Original fictional plasma report: ignition clap, textured thermal roar, cooling hiss and insulated cartridge contacts.'},
  'vesper-sonic':{category:'authored',note:'Original fictional resonance report: pressure slap, detuned chamber body, granular pressure release and shroud-reset contacts.'},
});

export function getSampleDescription(weaponOrId) {
  const id = typeof weaponOrId === 'string' ? weaponOrId : weaponOrId?.id;
  return WEAPON_SAMPLE_MAP[id]?.note || 'Original authored sound design; no matching field recording is bundled for this firearm.';
}
