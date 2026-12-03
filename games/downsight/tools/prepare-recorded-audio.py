#!/usr/bin/env python3
"""Rebuild DownSight's recorded audio from the exact credited source files.

Offline dependency only: ffmpeg, numpy and scipy. The game ships the resulting
small PCM WAVs and does not download sounds from third parties at runtime.
Sources and SHA-256 checksums are in public/audio/provenance.json. Run with a
directory containing the original source filenames, optionally --download to
fetch missing inputs from those pinned URLs. Existing inputs are hash checked.
"""
import argparse
import hashlib
import json
import subprocess
import urllib.request
import wave
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy import signal

RATE = 44100
ROOT = Path(__file__).resolve().parents[1]


@lru_cache(maxsize=80)
def decode(path):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path),
                                   '-ac', '1', '-ar', str(RATE), '-f', 'f32le', 'pipe:1'])
    return np.frombuffer(raw, '<f4').astype(np.float64)


def tempo(data, factor):
    """Fit a performed gesture to the animation without changing its pitch."""
    if factor < 1.03:
        return data
    filters = []
    while factor > 2:
        filters.append('atempo=2')
        factor /= 2
    filters.append(f'atempo={factor:.8f}')
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE),
                                   '-ac', '1', '-i', 'pipe:0', '-af', ','.join(filters),
                                   '-f', 'f32le', 'pipe:1'], input=data.astype('<f4').tobytes())
    return np.frombuffer(raw, '<f4').astype(np.float64)


def render(spec, source_dir):
    if spec['kind'] == 'shot':
        original = decode(source_dir / spec['source'])
        rough = spec['onset']
        lo = max(0, round((rough - .13) * RATE))
        hi = min(len(original), round((rough + .13) * RATE))
        region = np.abs(original[lo:hi])
        strong = np.flatnonzero(region > np.max(region) * .13)
        begin = max(0, lo + int(strong[0]) - round(.0018 * RATE))
        data = original[begin:begin + round(spec['seconds'] * RATE)].copy()
        data = signal.sosfilt(signal.butter(2, 45, btype='highpass', fs=RATE, output='sos'), data)
        data = signal.sosfilt(signal.butter(2, 12500, btype='lowpass', fs=RATE, output='sos'), data)
        time = np.arange(len(data)) / RATE
        # Keep the real attack/body, reduce the source location's later returns.
        # The runtime's selected range acoustics supply the reflected energy.
        data *= np.exp(-np.maximum(0, time - .085) / spec.get('tail', .15))
        data *= 1 + .35 * (1 - np.exp(-time / .006)) * np.exp(-time / .055)
    else:
        pieces = []
        for part in spec['parts']:
            original = decode(source_dir / part['source'])
            segment = original[round(part['start'] * RATE):round(part['end'] * RATE)].copy()
            if not len(segment):
                raise ValueError(f'Empty source interval: {part}')
            edge = min(round(.003 * RATE), len(segment) // 4)
            segment[:edge] *= np.linspace(0, 1, edge)
            segment[-edge:] *= np.linspace(1, 0, edge)
            pieces.append(segment)
        data = np.concatenate(pieces)
        data = signal.sosfilt(signal.butter(2, 95, btype='highpass', fs=RATE, output='sos'), data)
        data = signal.sosfilt(signal.butter(2, 11500, btype='lowpass', fs=RATE, output='sos'), data)
        data = tempo(data, len(data) / RATE / spec['seconds'])
    data -= np.mean(data)
    peak = float(np.max(np.abs(data)))
    if peak < .00001:
        raise ValueError(f'Silent take: {spec["id"]}')
    data *= .82 / peak
    opening = min(round((.0003 if spec['kind'] == 'shot' else .002) * RATE), len(data) // 4)
    ending = min(round((.035 if spec['kind'] == 'shot' else .015) * RATE), len(data) // 4)
    data[:opening] *= np.linspace(0, 1, opening)
    data[-ending:] *= np.linspace(1, 0, ending)
    data[0] = data[-1] = 0
    return data


def build(source_dir, output_dir, download=False):
    provenance = json.loads((ROOT / 'public/audio/provenance.json').read_text())
    source_dir.mkdir(parents=True, exist_ok=True)
    for source in provenance['sources']:
        path = source_dir / source['file']
        if not path.exists() and download:
            with urllib.request.urlopen(source['download'], timeout=60) as response:
                path.write_bytes(response.read())
        if not path.exists():
            raise FileNotFoundError(f'Missing {path}; use --download or provide the credited original')
        if hashlib.sha256(path.read_bytes()).hexdigest() != source['sha256']:
            raise ValueError(f'Source checksum mismatch: {source["file"]}')
    output_dir.mkdir(parents=True, exist_ok=True)
    results = []
    for spec in provenance['edits']:
        data = render(spec, source_dir)
        path = output_dir / (spec['id'] + '.wav')
        with wave.open(str(path), 'wb') as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(RATE)
            output.writeframes(np.round(data * 32767).astype('<i2').tobytes())
        results.append({'id': spec['id'], 'duration': len(data) / RATE,
                        'peak': float(np.max(np.abs(data))),
                        'rms': float(np.sqrt(np.mean(data ** 2))),
                        'bytes': path.stat().st_size,
                        'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
    return results


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source_dir', type=Path)
    parser.add_argument('--output', type=Path, default=ROOT / 'public/audio')
    parser.add_argument('--download', action='store_true')
    args = parser.parse_args()
    print(json.dumps(build(args.source_dir, args.output, args.download), indent=2))
