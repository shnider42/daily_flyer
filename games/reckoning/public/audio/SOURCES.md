# Recorded weapon audio sources

All five game assets derive from actual recordings published under **CC0 1.0 Universal**. The license was checked on every creator page and in the page's license link. [CC0 license](https://creativecommons.org/publicdomain/zero/1.0/). Credits are retained even though attribution is not required.

## Historical scope

The rifle reports are three separate **modern Sauer 404** recordings by moosegravy. They provide recorded attacks and natural outdoor decay for the game's designed firearm sound. They are not exact-model recordings of a Gewehr 98, Kar98k, Gewehr 43, MP40, or another depicted period weapon. The mechanical clips come from AugustSandberg's recording of a WWII Mauser K98 being reloaded indoors. The self-loading and automatic palettes reuse processed excerpts of these sources; no G43 or MP40 recording is included.

## Sources

- **Sauer 404 close shot.wav — moosegravy**. Close report of a modern Sauer 404 rifle, according to the creator. [Creator page](https://freesound.org/people/moosegravy/sounds/431834/); [public HQ preview used](https://cdn.freesound.org/previews/431/431834_6138164-hq.mp3).
- **Sauer 404 close shot 2.wav — moosegravy**. Another close report of a modern Sauer 404 rifle, according to the creator. [Creator page](https://freesound.org/people/moosegravy/sounds/431832/); [public HQ preview used](https://cdn.freesound.org/previews/431/431832_6138164-hq.mp3).
- **Sauer 404 close shot 3.wav — moosegravy**. A third close report of a modern Sauer 404 rifle, according to the creator. [Creator page](https://freesound.org/people/moosegravy/sounds/431831/); [public HQ preview used](https://cdn.freesound.org/previews/431/431831_6138164-hq.mp3).
- **Bolt Action Rifle Reload — AugustSandberg**. Creator's WWII Mauser K98 reload and mechanical action, recorded indoors. [Creator page](https://freesound.org/people/AugustSandberg/sounds/508747/); [public HQ preview used](https://cdn.freesound.org/previews/508/508747_1934171-hq.mp3).

## Shipped clips

| File | Source excerpt (seconds) | Length | Peak | RMS | Bytes |
| --- | --- | ---: | ---: | ---: | ---: |
| rifle-shot-1.wav | 0.535–2.135 | 1.60 s | -3.000 dBFS | -22.85 dBFS | 153,644 |
| rifle-shot-2.wav | 0.432–2.032 | 1.60 s | -3.000 dBFS | -25.02 dBFS | 153,644 |
| rifle-shot-3.wav | 1.261–2.861 | 1.60 s | -3.000 dBFS | -21.53 dBFS | 153,644 |
| bolt-cycle.wav | 2.150–3.280 | 1.13 s | -3.000 dBFS | -32.28 dBFS | 108,524 |
| reload-action.wav | 5.020–6.400 | 1.38 s | -3.000 dBFS | -33.19 dBFS | 132,524 |

Total WAV size: **701,980 bytes**. All files are mono, 48 kHz, signed 16-bit PCM WAV.

Each report preserves roughly 10–12 ms before its sharp onset and 1.6 seconds overall. The crop ends before unrelated later handling. A brief fade acts only at the boundaries, with the report's original attack and natural decay retained.

`bolt-cycle.wav` is a short mechanical-action phrase ending before the next isolated impact in the source. It is an excerpt used for the bolt layer, not a claim that every action in an exact rifle cycle has been identified. `reload-action.wav` is a 1.38-second reload-handling excerpt intended to be sequenced with game timing. It is not the complete 25-second recording compressed into a short reload. These mechanical assets are sourced entirely from the reload recording, not from firing recordings. Mix mechanical layers below the rifle reports.

## Processing and reproducibility

The preparation script averages the two source channels, decodes at 48 kHz, crops the exact intervals above, removes a constant DC offset, applies a 2 ms fade-in and an 80 ms report / 25 ms mechanism fade-out, and uses linear peak normalization to -3 dBFS before PCM16 quantization. There is no baked-in EQ, dynamic compression, hard limiter, denoiser, pitch shift, or time stretching. No output samples reach full scale; the first and last samples are zero. The source's MP3 encoding remains part of the available preview quality.

Run `python games/reckoning/tools/prepare-weapon-audio.py` from the repository root. Python 3 and ffmpeg are required. To rebuild offline, add `--source-dir /path/to/preview-files`. The script verifies SHA-256 hashes of the original preview files before converting them. `SOURCES.json` contains exact crop sample indices, source/download/license URLs, hashes, normalization gains and output measurements.

## Runtime weapon palettes

The shipped WAV files and their preparation remain unchanged. `weapon-audio.mjs` applies the following playback processing to distinguish gameplay actions. These are designed sound palettes, not reconstructions validated against period weapons.

| Gameplay profile | Main report duration | Base playback rate | High-pass / maximum low-pass | Main onset gain |
| --- | ---: | ---: | --- | ---: |
| Gewehr 98 / legacy rifle | Complete 1.60-second source; about 1.62 seconds at nominal rate | 0.985× | 45 Hz / 14,500 Hz | 0.73 |
| Kar98k / generic bolt | 1.35 seconds | 1.000× | 55 Hz / 14,500 Hz | 0.73 |
| Gewehr 43 / generic self-loading | 0.92 seconds | 1.015× | 65 Hz / 11,200 Hz | 0.70 |
| MP40 / generic automatic | 0.19 seconds | 1.110× | 150 Hz / 6,800 Hz | 0.52 |

Each report chooses among the three recorded takes, avoids immediate take repetition where possible, and varies its base rate by ±1.5%. Distance, cover, environment, event volume, and the master bus further shape the levels and filters. The automatic report decays exponentially to 24% of its onset gain over 35 ms, then fades out at the crop boundary. Its environmental reflection excerpts last 130 ms with 55% of the rifle reflection multiplier. Self-loading reflections last 360 ms; bolt-rifle reflections last 480 ms. The legacy `carbine` path retains its prior 1.12-second report and short manual-action sequence for compatibility.

Manual actions retain the separated opening and closure excerpts at near-original pitch, paced to the supplied firing interval. The designed self-loading receiver uses the beginning of `bolt-cycle.wav` and its 0.905-second closure region: 35 ms and 62 ms playback excerpts, starting 18 ms and 66 ms after the report at nominal cadence, at 1.035× rate. The automatic receiver uses those same source regions at 1.12× rate: 22.8 ms and 32 ms playback excerpts starting 14 ms and 61 ms after the report at its 120 ms cadence. Both automatic receiver excerpts finish before the next round. These timings distinguish short receiver motion from a delayed manual bolt; they do not identify the recorded sub-actions as genuine G43 or MP40 mechanisms.

Reload handling still sequences the documented reload recording rather than compressing its full phrase. The final closing excerpt is shortened to 85 ms for self-loading and 65 ms for automatic profiles; manual rifles retain up to 205 ms. Playback sources remain limited to 56 across at most 12 weapon event groups. Pausing, muting, or ending a scene stops pending report, reflection, and action sources.

If an asset cannot load, cached generated buffers provide distinct rifle, self-loading, and automatic fallback reports. The automatic fallback is 240 ms long with a shorter damped body and lighter low-frequency component. These fallback buffers are synthesized, not recordings.

The `casualty-impact` cue is also synthesized: a quiet low-passed brown-noise contact, a brief cloth texture, and a small filtered equipment tick. It adds no wet splatter, voice, or musical accent. Distance reduces its level, it is inaudible beyond 80 game audio meters, and it is capped at 12 live sources. It is independent of the recorded firearm assets.

## Review limits

The creator descriptions and licenses, source and output waveforms, phrase boundaries, decoded durations, headroom and file structure were reviewed. This preparation runtime cannot receive audio for listening, so an auditory review is not claimed. Exact mechanical sub-actions are consequently described as excerpts.
