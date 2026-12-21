"""Rebuild the public fallback snapshot from daily, split-adjusted closes."""
import csv
from concurrent.futures import ThreadPoolExecutor
import io
import json
from pathlib import Path
from urllib.request import urlopen

STOCKS = {
    'AAPL': 'Apple', 'NVDA': 'NVIDIA', 'MSFT': 'Microsoft', 'TSLA': 'Tesla',
    'GOOG': 'Alphabet', 'META': 'Meta', 'NFLX': 'Netflix', 'UBER': 'Uber',
    'ACN': 'Accenture', 'ADBE': 'Adobe', 'CRM': 'Salesforce', 'DELL': 'Dell',
    'INTU': 'Intuit', 'LRCX': 'Lam Research', 'ORCL': 'Oracle', 'QCOM': 'Qualcomm',
    'RMD': 'ResMed', 'SAP': 'SAP', 'TSM': 'Taiwan Semiconductor',
}

def load(symbol):
    with urlopen(f'https://pubmarks.github.io/datasets/stocks/{symbol}/ohlcv.csv', timeout=25) as res:
        rows = list(csv.DictReader(io.StringIO(res.read().decode('utf-8-sig'))))
    values = {row['date']:round(float(row['close']),2) for row in rows[-520:]}
    assert len(values) == 520 and all(0 < p < 1000000 for p in values.values()), symbol
    return values

def build():
    with ThreadPoolExecutor(max_workers=6) as pool:
        data = dict(zip(STOCKS, pool.map(load, STOCKS)))
    dates = sorted(set.intersection(*(set(v) for v in data.values())))[-504:]
    assert len(dates) == 504
    assert all([d for d in series if dates[0] <= d <= dates[-1]] == dates for series in data.values())
    print('Shared sessions', len(dates), dates[0], dates[-1])
    stocks = [dict(symbol=s, name=name, prices=[data[s][d] for d in dates]) for s,name in STOCKS.items()]
    base = Path(__file__).parent / 'public' / 'closes.json'
    base.write_text(json.dumps(dict(dates=dates, stocks=stocks), separators=(',',':'))+'\n')

if __name__ == '__main__':
    build()
