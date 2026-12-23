"""Local adaptive guidance using only outcomes known before this issue."""
from datetime import date, datetime, timedelta
from itertools import combinations
from math import ceil, isfinite
from zoneinfo import ZoneInfo

MIN_DAYS = 14
WINDOW = 90
PRIOR_DAYS = 28
# Absolute-error offsets in the archive's native units, °F and inches.
OFFSETS = {'hi': 1.0, 'lo': 1.0, 'precip': 0.02}


def _valid(value):
    return type(value) in (int, float) and isfinite(value)


def _time(text):
    if isinstance(text, str):
        try:
            stamp = datetime.fromisoformat(text.replace('Z', '+00:00'))
            if stamp.tzinfo is not None:
                return stamp
        except ValueError:
            pass
    return None


def _history(archive, today, stamp, zone):
    """Never reconstruct outcomes from replay data or from an undated report."""
    prior = []
    for origin, batch in archive['issued'].items():
        issued = _time(batch.get('at'))
        if issued is None or issued >= stamp:
            continue
        local = issued.astimezone(zone).date()
        if local.isoformat() != origin or not 0 < (today - local).days <= WINDOW:
            continue
        for target, predictions in batch['targets'].items():
            obs = archive['observed'].get(target)
            if not obs:
                continue
            checked = _time(obs.get('recordedAt'))
            if checked is None or not issued < checked < stamp:
                continue
            try:
                day = date.fromisoformat(target)
            except ValueError:
                continue
            # A complete local-day outcome must have been recorded after it ended.
            if not local < day < checked.astimezone(zone).date() or day >= today:
                continue
            prior.append(((day - local).days, target, predictions, obs))
    return prior


def _common(errors):
    # Compare the same days for every member. A newly introduced or
    # intermittent source shouldn't block more established ones from learning.
    ids = sorted(errors)
    best = max((len(errors[a].keys() & errors[b].keys())
                for a,b in combinations(ids, 2)), default=0)
    if best < MIN_DAYS:
        return (), (), best
    minimum = max(MIN_DAYS, ceil(0.8 * best))
    eligible = [m for m in ids if len(errors[m]) >= minimum]
    # At most nine raw products, so an exact coverage-only search is small.
    for size in range(len(eligible), 1, -1):
        group, shared = (), set()
        for subset in combinations(eligible, size):
            dates = set.intersection(*(set(errors[m]) for m in subset))
            if len(dates) >= minimum and len(dates) > len(shared):
                group, shared = subset, dates
        if group:
            return group, sorted(shared), len(shared)
    return (), (), 0


def _estimate(models, prior, lead, key):
    errors = {m: {} for m, row in models.items()
              if m not in ('median', 'adaptive') and _valid(row.get(key))}
    for lag, day, forecasts, obs in prior:
        if lag != lead or not _valid(obs.get(key)):
            continue
        for m, results in errors.items():
            v = forecasts.get(m, {}).get(key)
            if _valid(v):
                results[day] = abs(v - obs[key])
    group, dates, n = _common(errors)
    stats = {'days': n}
    if not group:
        return None, stats
    mae = {m:sum(errors[m][d] for d in dates) / n for m in group}
    inv = {m:1 / (mae[m] + OFFSETS[key]) for m in group}
    denominator, strength = sum(inv.values()), n / (n + PRIOR_DAYS)
    weights = {m:(1-strength)/len(group) + strength*inv[m]/denominator for m in group}
    estimate = sum(weights[m]*models[m][key] for m in group)
    stats.update(through=dates[-1],
                 weights={m:round(w, 7) for m,w in weights.items()},
                 mae={m:round(e, 5) for m,e in mae.items()})
    return round(estimate, 4), stats


def attach(archive, days, today, stamp, tz):
    """Enrich current days only. Keep published history and raw sources immutable."""
    zone = ZoneInfo(tz)
    if stamp.tzinfo is None or stamp.astimezone(zone).date() != today:
        raise ValueError('Adaptive issue must match the station calendar')
    prior = _history(archive, today, stamp, zone)
    for lead in range(1, 7):
        entry = days.get((today + timedelta(days=lead)).isoformat())
        if not entry:
            continue
        predictions = {}
        stats = {'minimum': MIN_DAYS, 'lead': lead}
        for key in OFFSETS:
            value, stats[key] = _estimate(entry['models'], prior, lead, key)
            if value is not None:
                predictions[key] = value
        # Independent high/low weights must never invert the temperature range.
        pair = {**entry['median'], **predictions}
        if _valid(pair.get('hi')) and _valid(pair.get('lo')) and pair['hi'] < pair['lo']:
            for key in ('hi','lo'):
                predictions.pop(key, None)
                stats[key] = {'days': stats[key]['days'], 'conflict': True}
        entry['blend'] = stats
        entry['adaptive'] = predictions
