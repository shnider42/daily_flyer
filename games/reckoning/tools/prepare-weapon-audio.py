#!/usr/bin/env python3
"""Rebuild Reckoning's recorded weapon clips from verified CC0 previews.

Requires Python 3 and ffmpeg. Run from any directory:
    python games/reckoning/tools/prepare-weapon-audio.py
or use previously downloaded previews without network access:
    python games/reckoning/tools/prepare-weapon-audio.py --source-dir /path/to/sources

The original MP3 files are temporary inputs, not shipped game assets. Their hashes
are checked before conversion. All trim times refer to the decoded preview, not
the creator's original uncompressed download.
"""

from __future__ import annotations

import argparse
from array import array
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile
import urllib.request
import wave


RATE = 48000
TARGET_PEAK_DBFS = -3.0
LICENSE_URL = "https://creativecommons.org/publicdomain/zero/1.0/"

SOURCES = {
    "sauer-1": {
        "filename": "sauer404-shot-1-431834.mp3",
        "title": "Sauer 404 close shot.wav",
        "creator": "moosegravy",
        "page_url": "https://freesound.org/people/moosegravy/sounds/431834/",
        "preview_url": "https://cdn.freesound.org/previews/431/431834_6138164-hq.mp3",
        "sha256": "07aba153b0b7905c35551decbc5b850ef558895e240f0b90c0ec5861e5d4a707",
        "recording": "Close report of a modern Sauer 404 rifle, according to the creator.",
    },
    "sauer-2": {
        "filename": "sauer404-shot-2-431832.mp3",
        "title": "Sauer 404 close shot 2.wav",
        "creator": "moosegravy",
        "page_url": "https://freesound.org/people/moosegravy/sounds/431832/",
        "preview_url": "https://cdn.freesound.org/previews/431/431832_6138164-hq.mp3",
        "sha256": "b2a6292b01b0b0bcc11f97c1afbf8fec1f9c633c6b1d3605652878cce51872fd",
        "recording": "Another close report of a modern Sauer 404 rifle, according to the creator.",
    },
    "sauer-3": {
        "filename": "sauer404-shot-3-431831.mp3",
        "title": "Sauer 404 close shot 3.wav",
        "creator": "moosegravy",
        "page_url": "https://freesound.org/people/moosegravy/sounds/431831/",
        "preview_url": "https://cdn.freesound.org/previews/431/431831_6138164-hq.mp3",
        "sha256": "f95a35c18c1520b700532f2c2d980849910e0383d9fb728b5a21b7c605b57fd0",
        "recording": "A third close report of a modern Sauer 404 rifle, according to the creator.",
    },
    "mauser": {
        "filename": "mauser-k98-reload-508747.mp3",
        "title": "Bolt Action Rifle Reload",
        "creator": "AugustSandberg",
        "page_url": "https://freesound.org/people/AugustSandberg/sounds/508747/",
        "preview_url": "https://cdn.freesound.org/previews/508/508747_1934171-hq.mp3",
        "sha256": "ac695311f800a63c255d456c2cd052dffbb6c0016e8ea061f183c10602298af9",
        "recording": "Creator's WWII Mauser K98 reload and mechanical action, recorded indoors.",
    },
}

CLIPS = [
    {"filename": "rifle-shot-1.wav", "source": "sauer-1", "start": 0.535,
     "end": 2.135, "fade_out": 0.080, "role": "One recorded rifle report and its natural decay."},
    {"filename": "rifle-shot-2.wav", "source": "sauer-2", "start": 0.432,
     "end": 2.032, "fade_out": 0.080, "role": "A different recorded rifle report and natural decay."},
    {"filename": "rifle-shot-3.wav", "source": "sauer-3", "start": 1.261,
     "end": 2.861, "fade_out": 0.080, "role": "A third recorded rifle report and natural decay."},
    {"filename": "bolt-cycle.wav", "source": "mauser", "start": 2.150,
     "end": 3.280, "fade_out": 0.025,
     "role": "A short mechanical-action phrase for bolt cycling; an excerpt, not a certified complete cycle."},
    {"filename": "reload-action.wav", "source": "mauser", "start": 5.020,
     "end": 6.400, "fade_out": 0.025,
     "role": "A reload-handling excerpt for sequencing with game timing; not the full 25-second source reload."},
]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_source(source: dict, directory: Path, allow_download: bool) -> list[float]:
    path = directory / source["filename"]
    if not path.exists():
        if not allow_download:
            raise FileNotFoundError(f"Missing source preview: {path}")
        request = urllib.request.Request(source["preview_url"], headers={"User-Agent": "Reckoning audio preparation"})
        with urllib.request.urlopen(request, timeout=45) as response:
            path.write_bytes(response.read())
    if sha256(path) != source["sha256"]:
        raise ValueError(f"Source checksum changed; review the source before rebuilding: {path}")
    decoded = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:a:0",
         "-af", "pan=mono|c0=0.5*c0+0.5*c1", "-ar", str(RATE), "-f", "f32le", "-"],
        check=True, capture_output=True,
    ).stdout
    samples = array("f")
    samples.frombytes(decoded)
    if sys.byteorder != "little":
        samples.byteswap()
    return list(samples)


def dbfs(value: float) -> float:
    return round(20 * math.log10(max(value, 1e-15)), 6)


def render_clip(clip: dict, decoded: list[float], destination: Path) -> dict:
    start, end = round(clip["start"] * RATE), round(clip["end"] * RATE)
    samples = decoded[start:end]
    if len(samples) != end - start or not samples:
        raise ValueError(f"Trim exceeds source duration: {clip['filename']}")

    # Remove only a constant DC offset. No EQ, compression, limiting, denoising,
    # pitch shift or time stretching is baked into these recordings.
    dc_offset = math.fsum(samples) / len(samples)
    samples = [value - dc_offset for value in samples]
    fade_in = round(0.002 * RATE)
    fade_out = round(clip["fade_out"] * RATE)
    for i in range(fade_in):
        samples[i] *= math.sin(i / (fade_in - 1) * math.pi / 2) ** 2
    for i in range(fade_out):
        samples[-fade_out + i] *= math.cos(i / (fade_out - 1) * math.pi / 2) ** 2

    before_peak = max(abs(value) for value in samples)
    gain = 10 ** (TARGET_PEAK_DBFS / 20) / before_peak
    # Peak normalization prevents clipping without flattening the attack.
    integers = [round(value * gain * 32767) for value in samples]
    if any(value <= -32768 or value >= 32767 for value in integers):
        raise ValueError(f"Unexpected full-scale sample: {clip['filename']}")
    pcm = array("h", integers)
    if sys.byteorder != "little":
        pcm.byteswap()
    path = destination / clip["filename"]
    with wave.open(str(path), "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(RATE)
        output.writeframes(pcm.tobytes())

    peak = max(abs(value) for value in integers) / 32768
    rms = math.sqrt(math.fsum(value * value for value in integers) / len(integers)) / 32768
    return {
        "filename": clip["filename"], "source": clip["source"], "role": clip["role"],
        "source_trim_seconds": [clip["start"], clip["end"]],
        "source_trim_samples": [start, end], "duration_seconds": len(integers) / RATE,
        "sample_rate_hz": RATE, "channels": 1, "sample_format": "signed PCM 16-bit little-endian",
        "fade_in_seconds": 0.002, "fade_out_seconds": clip["fade_out"],
        "removed_dc_offset": dc_offset, "normalization_gain_db": dbfs(gain),
        "peak_dbfs": dbfs(peak), "rms_dbfs": dbfs(rms),
        "full_scale_samples": 0, "first_sample": integers[0], "last_sample": integers[-1],
        "bytes": path.stat().st_size, "sha256": sha256(path),
    }


def write_documentation(destination: Path, results: list[dict]) -> None:
    sources = {
        key: {**source, "license": "CC0 1.0 Universal", "license_url": LICENSE_URL}
        for key, source in SOURCES.items()
    }
    manifest = {
        "description": "Recorded rifle-report variations and recorded Mauser mechanical excerpts.",
        "historical_scope": "Reports use a modern Sauer 404 recording as a designed substitute; they are not recordings of the depicted WWI/WWII rifle models.",
        "review": "Creator descriptions, CC0 licenses, source hashes, waveforms, trim boundaries, decoded durations and output levels were checked. Audio audition is unsupported in the preparation runtime; no listening review is claimed.",
        "processing": "Equal stereo-channel average; 48 kHz float decoding; exact crop; constant DC removal; 2 ms boundary fade-in; 80 ms report or 25 ms mechanism boundary fade-out; linear gain to -3 dBFS peak; deterministic PCM16 quantization. No added synthetic report, EQ, compressor, limiter, denoiser, pitch shift or time stretch.",
        "sources": sources, "clips": results,
    }
    (destination / "SOURCES.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    rows = ["| File | Source excerpt (seconds) | Length | Peak | RMS | Bytes |",
            "| --- | --- | ---: | ---: | ---: | ---: |"]
    for item in results:
        start, end = item["source_trim_seconds"]
        rows.append(f"| {item['filename']} | {start:.3f}–{end:.3f} | {item['duration_seconds']:.2f} s | {item['peak_dbfs']:.3f} dBFS | {item['rms_dbfs']:.2f} dBFS | {item['bytes']:,} |")
    descriptions = []
    for source in SOURCES.values():
        descriptions.append(f"- **{source['title']} — {source['creator']}**. {source['recording']} "
                            f"[Creator page]({source['page_url']}); [public HQ preview used]({source['preview_url']}).")
    document = "\n".join([
        "# Recorded weapon audio sources", "",
        "All five game assets derive from actual recordings published under **CC0 1.0 Universal**. "
        "The license was checked on every creator page and in the page's license link. "
        f"[CC0 license]({LICENSE_URL}). Credits are retained even though attribution is not required.", "",
        "## Historical scope", "",
        "The rifle reports are three separate **modern Sauer 404** recordings by moosegravy. "
        "They provide recorded attacks and natural outdoor decay for the game's designed rifle sound. "
        "They are not exact-model recordings of a Gewehr 98, Kar98k, or another depicted period rifle. "
        "The mechanical clips come from AugustSandberg's recording of a WWII Mauser K98 being reloaded indoors.", "",
        "## Sources", "", *descriptions, "",
        "## Shipped clips", "", *rows, "",
        f"Total WAV size: **{sum(item['bytes'] for item in results):,} bytes**. "
        "All files are mono, 48 kHz, signed 16-bit PCM WAV.", "",
        "Each report preserves roughly 10–12 ms before its sharp onset and 1.6 seconds overall. "
        "The crop ends before unrelated later handling. A brief fade acts only at the boundaries, "
        "with the report's original attack and natural decay retained.", "",
        "`bolt-cycle.wav` is a short mechanical-action phrase ending before the next isolated impact in the source. "
        "It is an excerpt used for the bolt layer, not a claim that every action in an exact rifle cycle has been identified. "
        "`reload-action.wav` is a 1.38-second reload-handling excerpt intended to be sequenced with game timing. "
        "It is not the complete 25-second recording compressed into a short reload. "
        "These mechanical assets are sourced entirely from the reload recording, not from firing recordings. "
        "Mix mechanical layers below the rifle reports.", "",
        "## Processing and reproducibility", "",
        "The preparation script averages the two source channels, decodes at 48 kHz, crops the exact intervals above, "
        "removes a constant DC offset, applies a 2 ms fade-in and an 80 ms report / 25 ms mechanism fade-out, "
        "and uses linear peak normalization to -3 dBFS before PCM16 quantization. "
        "There is no baked-in EQ, dynamic compression, hard limiter, denoiser, pitch shift, or time stretching. "
        "No output samples reach full scale; the first and last samples are zero. "
        "The source's MP3 encoding remains part of the available preview quality.", "",
        "Run `python games/reckoning/tools/prepare-weapon-audio.py` from the repository root. "
        "Python 3 and ffmpeg are required. To rebuild offline, add `--source-dir /path/to/preview-files`. "
        "The script verifies SHA-256 hashes of the original preview files before converting them. "
        "`SOURCES.json` contains exact crop sample indices, source/download/license URLs, hashes, normalization gains and output measurements.", "",
        "## Review limits", "",
        "The creator descriptions and licenses, source and output waveforms, phrase boundaries, decoded durations, "
        "headroom and file structure were reviewed. This preparation runtime cannot receive audio for listening, "
        "so an auditory review is not claimed. Exact mechanical sub-actions are consequently described as excerpts.", "",
    ])
    (destination / "SOURCES.md").write_text(document, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Directory of the verified MP3 preview inputs; do not download.")
    parser.add_argument("--output-dir", type=Path, default=Path(__file__).resolve().parents[1] / "public" / "audio")
    args = parser.parse_args()
    args.output_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="reckoning-weapon-audio-") as temporary:
        source_dir = args.source_dir or Path(temporary)
        decoded = {key: load_source(source, source_dir, not bool(args.source_dir)) for key, source in SOURCES.items()}
        results = [render_clip(clip, decoded[clip["source"]], args.output_dir) for clip in CLIPS]
    write_documentation(args.output_dir, results)
    print(json.dumps({"output_dir": str(args.output_dir), "clips": results, "total_wav_bytes": sum(item["bytes"] for item in results)}, indent=2))


if __name__ == "__main__":
    main()
