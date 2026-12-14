"""Export the reviewed soccer snapshot without rebuilding the NFL edition.

The Portuguese page embeds its data; the English and Polish edition reads the
same snapshot from data.json. Always publish these outputs together.
"""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from daily_flyer_v2 import build_flyer_html


def artifacts():
    data = json.loads((ROOT / 'daily_flyer_v2/data/huddle_soccer.json').read_text(encoding='utf-8'))
    return {
        ROOT / 'nfl_catchup/soccer/index.html': build_flyer_html('huddle_soccer'),
        ROOT / 'nfl_catchup/soccer/data.json': json.dumps(data, ensure_ascii=False, indent=2) + '\n',
    }


def build(check=False):
    outputs = artifacts()
    if check:
        stale = [str(path.relative_to(ROOT)) for path, content in outputs.items()
                 if not path.exists() or path.read_text(encoding='utf-8') != content]
        if stale:
            raise SystemExit('Soccer exports need rebuilding: ' + ', '.join(stale))
        print('Soccer HTML and shared JSON match their sources.')
        return
    for path, content in outputs.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding='utf-8')
        print(f'Built {path.relative_to(ROOT)} ({path.stat().st_size:,} bytes)')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Check exports without writing files.')
    build(check=parser.parse_args().check)
