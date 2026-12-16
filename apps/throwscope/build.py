"""Install ThrowScope's pinned browser runtime under site/vendor for static hosting."""

import hashlib
import io
from pathlib import Path
import tarfile
import time
from urllib.request import urlopen

SITE = Path(__file__).resolve().parent / 'site'
VERSION = '0.10.22-rc.20250304'
VISION = (
    f'https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-{VERSION}.tgz',
    '22394f64b4ad92d1e97a586ea08002d73735a390b726af40beac9bb3b0cc6563',
)
POSE = (
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/'
    'pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a',
)
MEMBERS = (
    'vision_bundle.mjs',
    'wasm/vision_wasm_internal.js',
    'wasm/vision_wasm_internal.wasm',
    'wasm/vision_wasm_nosimd_internal.js',
    'wasm/vision_wasm_nosimd_internal.wasm',
)


def download(url, sha256):
    print(f'Fetching {url}', flush=True)
    for attempt in range(3):
        try:
            with urlopen(url, timeout=60) as response:
                data = response.read(8 * 1024 * 1024)
            break
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)
    if hashlib.sha256(data).hexdigest() != sha256:
        raise ValueError(f'SHA-256 mismatch for {url}')
    return data


def build():
    # Verify both downloads before unpacking or publishing any bytes. Copy only
    # the known runtime files, preserving upstream names for the WASM loader.
    package = download(*VISION)
    model = download(*POSE)
    vendor = SITE / 'vendor'
    (vendor / 'wasm').mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(package), mode='r:gz') as archive:
        for name in MEMBERS:
            with archive.extractfile('package/' + name) as member:
                (vendor / name).write_bytes(member.read())
    (vendor / 'pose.task').write_bytes(model)
    print('ThrowScope runtime ready. Serve the site directory.')


if __name__ == '__main__':
    build()
