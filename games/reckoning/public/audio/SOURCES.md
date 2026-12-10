# Recorded weapon audio sources

All five game assets derive from actual recordings published under **CC0 1.0 Universal**. The license was checked on every creator page and in the page's license link. [CC0 license](https://creativecommons.org/publicdomain/zero/1.0/). Credits are retained even though attribution is not required.

## Historical scope

The rifle reports are three separate **modern Sauer 404** recordings by moosegravy. They provide recorded attacks and natural outdoor decay for the game's designed rifle sound. They are not exact-model recordings of a Gewehr 98, Kar98k, or another depicted period rifle. The mechanical clips come from AugustSandberg's recording of a WWII Mauser K98 being reloaded indoors.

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

## Review limits

The creator descriptions and licenses, source and output waveforms, phrase boundaries, decoded durations, headroom and file structure were reviewed. This preparation runtime cannot receive audio for listening, so an auditory review is not claimed. Exact mechanical sub-actions are consequently described as excerpts.
