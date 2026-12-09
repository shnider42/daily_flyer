"""Publish resource review dates and collection coverage without renewing evidence.

The four reviewed rows are rendered from the canonical ledgers. Collection rows
are filled from official-feed.json by the feed module at runtime, so nightly
collection does not require rebuilding or changing editorial review dates.
"""
from datetime import date
import hashlib
import html
import json
from pathlib import Path
import re

ROOT = Path('hllv_tracker')
TOPICS = Path('.github/hllv-catch-up/topics.json')
START = '<!-- RESOURCE FRESHNESS START -->'
END = '<!-- RESOURCE FRESHNESS END -->'
STYLE = '''.source-freshness{margin:20px 0 28px}.source-freshness h2{font-size:1.05rem;margin:0 0 10px}.source-freshness>p{font-size:.84rem;color:var(--muted);line-height:1.6}.source-freshness table{width:100%;border-collapse:collapse;font-size:.875rem;line-height:1.55;table-layout:fixed}.source-freshness th,.source-freshness td{text-align:left;vertical-align:top;padding:12px 12px 12px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.source-freshness th{font-weight:650;color:var(--ink)}.source-freshness thead th{font-size:.78rem;color:var(--muted)}.source-freshness th:first-child{width:25%}.source-freshness th:nth-child(2){width:28%}.source-freshness td:last-child{color:var(--muted);padding-right:0}.source-freshness time{font-variant-numeric:tabular-nums}.source-freshness [data-coverage=partial] td:last-child,.source-freshness [data-coverage=unavailable] td:last-child,.source-freshness [data-coverage=overdue] td:last-child{color:var(--amber,var(--ink))}@media(max-width:620px){.source-freshness table,.source-freshness tbody{display:block}.source-freshness thead{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.source-freshness tr{display:block;padding:13px 0;border-bottom:1px solid var(--line)}.source-freshness th,.source-freshness td{display:block;width:auto!important;border:0;padding:2px 0}.source-freshness td[data-label]::before{content:attr(data-label) ": ";font-weight:600;color:var(--ink)}}'''


def esc(value):
    return html.escape(str(value), quote=True)


def day(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
        raise ValueError('A reviewed resource must retain its saved ISO review date')
    parsed = date.fromisoformat(value)
    return f'{parsed:%b} {parsed.day}, {parsed.year}'


def reviewed_row(key, label, reviewed_at, coverage):
    return (f'<tr data-reviewed-resource="{esc(key)}" role="row"><th scope="row" role="rowheader">{esc(label)}</th>'
            f'<td data-label="Reviewed" role="cell"><time datetime="{esc(reviewed_at)}">{esc(day(reviewed_at))}</time></td>'
            f'<td data-label="Coverage" role="cell">{esc(coverage)}</td></tr>')


def render_table(issues, features, topics):
    """Pure rendering: saved review dates stay separate from release/source dates."""
    releases = issues['patch_notes']
    latest = max(releases, key=lambda item: (item['date'], item['id']))
    rows = [
        reviewed_row('bugs', 'Bug evidence', issues['generated_at'],
                     f"{len(issues['issues'])} dossiers. Latest evidence review; each dossier keeps its own evidence and review dates."),
        reviewed_row('features', 'Features & plans', features['reviewed_at'],
                     f"{len(features['features'])} selected topics. Released changes and future plans are recorded separately."),
        reviewed_row('catch-up', 'Catch Up', topics['reviewed_at'],
                     f"{len(topics['topics'])} briefings. Released-change coverage through {day(topics['coverage_through'])}; selected changes, not a complete game history."),
        reviewed_row('patches', 'Patch summaries', issues['patch_notes_reviewed_at'],
                     f"{len(releases)} releases. Latest: {latest['title']}, published {day(latest['date'])}. Older summaries retain their individual review dates."),
    ]
    dynamic = [('announcements', 'Official announcements'), ('links', 'Source links'),
               ('staff', 'Tracked staff replies'), ('discovery', 'Discussion discovery'),
               ('affiliates', 'Affiliate directory'), ('affiliate-content', 'Affiliate videos & comments')]
    for key, label in dynamic:
        rows.append(f'<tr data-source-resource="{key}" role="row"><th scope="row" role="rowheader">{label}</th>'
                    f'<td id="freshness-{key}-date" data-label="Checked" role="cell">Loading…</td>'
                    f'<td id="freshness-{key}-coverage" data-label="Coverage" role="cell">Checking collection status…</td></tr>')
    return (START + '\n<section id="sourceDetails" class="source-freshness" aria-labelledby="resourceFreshnessHeading">'
            '<h2 id="resourceFreshnessHeading">Resource freshness</h2>'
            '<p id="resourceFreshnessNote">Review dates identify the latest saved editorial pass. '
            'Collection times show when an automated check ran, in Eastern Time. Neither renews the dates of older evidence or establishes a successful in-game retest.</p>'
            '<table role="table" aria-label="Resource review dates and collection coverage" aria-describedby="resourceFreshnessNote">'
            '<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Resource</th>'
            '<th scope="col" role="columnheader">Last review / check</th><th scope="col" role="columnheader">Coverage</th></tr></thead>'
            '<tbody role="rowgroup">' + ''.join(rows) + '</tbody></table></section>\n' + END)


def replace_table(markup, issues, features, topics):
    rendered = render_table(issues, features, topics)
    if START in markup or END in markup:
        if markup.count(START) != 1 or markup.count(END) != 1 or markup.index(START) >= markup.index(END):
            raise ValueError('Resource freshness publication boundary is invalid')
        return markup[:markup.index(START)] + rendered + markup[markup.index(END) + len(END):]
    anchor = '<p id="sourceSyncStatus"'
    if markup.count('id="trackerEvidence"') != 1 or markup.count(anchor) != 1:
        raise ValueError('Expected the established Sources & tracker coverage section')
    at = markup.index(anchor)
    return markup[:at] + rendered + '\n        ' + markup[at:]


def main():
    inputs = {path: path.read_bytes() for path in (ROOT/'data/issues.json', ROOT/'data/features.json', TOPICS)}
    issues, features, topics = (json.loads(raw) for raw in inputs.values())
    page = ROOT/'index.html'
    original = page.read_text(encoding='utf-8')
    markup = replace_table(original, issues, features, topics)
    css = STYLE.encode('utf-8')
    js = Path('.github/hllv-ux-20261012/feed.js').read_bytes()
    css_url = './assets/resource-freshness-' + hashlib.sha256(css).hexdigest()[:16] + '.css'
    js_url = './assets/official-feed-' + hashlib.sha256(js).hexdigest()[:16] + '.js'
    link = f'<link id="hllv-resource-freshness-style" rel="stylesheet" href="{css_url}">'
    if 'id="hllv-resource-freshness-style"' in markup:
        markup, count = re.subn(r'<link id="hllv-resource-freshness-style"[^>]*>', lambda _: link, markup)
        if count != 1: raise ValueError('Duplicate resource freshness stylesheet')
    else:
        if markup.count('</head>') != 1: raise ValueError('Missing document head')
        markup = markup.replace('</head>', link + '\n</head>', 1)
    script = f'<script id="hllv-source-feed" src="{js_url}" defer></script>'
    markup, count = re.subn(r'<script id="hllv-source-feed"[^>]*></script>', lambda _: script, markup)
    if count != 1: raise ValueError('Expected one integrated official-feed script')
    if any(path.read_bytes() != raw for path, raw in inputs.items()) or page.read_text(encoding='utf-8') != original:
        raise ValueError('Reviewed inputs or homepage changed during publication; rerun')
    (ROOT/'assets').mkdir(exist_ok=True)
    (ROOT/css_url[2:]).write_bytes(css)
    (ROOT/js_url[2:]).write_bytes(js)
    page.write_text(markup, encoding='utf-8')
    print('RESOURCE_FRESHNESS_PUBLISHED', json.dumps({'css_url': css_url, 'feed_js_url': js_url,
          'review_dates_unchanged': True, 'dynamic_collection_rows': 6}))


if __name__ == '__main__':
    main()
