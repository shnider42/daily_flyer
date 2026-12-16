"""Render the reviewed release archive without editing the evidence ledger.

Input: hllv_tracker/data/issues.json (patch_notes and developer_updates).
Only the existing PATCH NOTES section of index.html is replaced. Publication of
content-addressed snapshots is a separate step, normally hllv-homepage/publish.py.
Import render_archive(data) / replace_archive(markup, data) for a pure operation,
or pass --dry-run to validate the current ledger without writing any files.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
import html
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path('hllv_tracker')
START = '<!-- PATCH NOTES START -->'
END = '<!-- PATCH NOTES END -->'
OFFICIAL_BLOGS = {'www.hellletloose.com', 'hellletloose.com'}
STEAM_GROUP = '103582791475269461'
ALLOWED = OFFICIAL_BLOGS | {
    'steamcommunity.com', 'store.steampowered.com', 'steamstore-a.akamaihd.net',
    'blog.playstation.com',
}


def require(condition, message):
    """Keep input validation active even if Python runs with optimization."""
    if not condition:
        raise ValueError(message)


def iso_day(value, label):
    require(isinstance(value, str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', value),
            f'{label}: expected an ISO calendar date')
    try:
        return date.fromisoformat(value)
    except ValueError as error:
        raise ValueError(f'{label}: invalid calendar date') from error


def source_url(value, *, release=False, reference=False):
    """Allow exact public publisher hosts and known source-path families only."""
    require(isinstance(value, str) and value and not re.search(r'[\x00-\x20\x7f\\]', value),
            'Source URL contains whitespace, control characters or a backslash')
    try:
        parsed = urlsplit(value)
        valid_origin = (parsed.scheme == 'https' and parsed.hostname in ALLOWED
                        and not parsed.username and not parsed.password
                        and parsed.port in (None, 443))
    except ValueError as error:
        raise ValueError('Invalid source URL') from error
    require(valid_origin, 'Source URL must use an approved HTTPS publisher host')
    host, path = parsed.hostname, parsed.path
    if host in OFFICIAL_BLOGS:
        valid_path = bool(re.fullmatch(r'/blog/[a-z0-9]+(?:-[a-z0-9]+)*/?', path))
        if release:
            valid_path = valid_path and path.startswith('/blog/hllv-')
    elif host == 'steamcommunity.com':
        valid_path = bool(re.fullmatch(
            rf'/(?:games/3079210|gid/{STEAM_GROUP})/announcements/detail/\d+/?', path))
        if reference:
            valid_path = valid_path or path in {'/app/3079210/allnews/', '/app/3079210/allnews'}
    elif host == 'store.steampowered.com':
        valid_path = bool(re.fullmatch(r'/news/app/3079210/view/\d+/?', path))
    elif host == 'steamstore-a.akamaihd.net':
        valid_path = bool(re.fullmatch(r'/news/externalpost/steam_community_announcements/\d+/?', path))
    else:  # Reviewed developer statements hosted by PlayStation, never releases.
        valid_path = not release and bool(re.fullmatch(r'/\d{4}/\d{2}/\d{2}/[a-z0-9]+(?:-[a-z0-9]+)*/?', path))
    require(valid_path, 'Source URL is outside the supported publisher source paths')
    return value


def nonempty_text(record, keys):
    for key in keys:
        require(isinstance(record.get(key), str) and record[key].strip(),
                f'{record.get("id", "Record")}: missing {key}')


def validate(notes, data):
    """Validate current records, without assuming a release count or review era."""
    require(isinstance(data, dict), 'Expected a tracker ledger')
    require(isinstance(notes, list) and notes, 'No curated release notes')
    reviewed = iso_day(data.get('patch_notes_reviewed_at'), 'Archive review')
    require(isinstance(data.get('issues'), list), 'Missing issue ledger')
    issues = {item['id'] for item in data['issues']}
    ids = {'patch-notes', 'patchNotesHeading', 'patchDateOrder', 'developer-updates'}
    for note in notes:
        require(isinstance(note, dict), 'Release record must be an object')
        require(isinstance(note.get('id'), str) and re.fullmatch(
            r'(patch|update|hotfix)-[0-9]+(?:-[0-9]+)+', note['id']), 'Invalid release ID')
        require(note['id'] not in ids, 'Duplicate archive ID: ' + note['id'])
        ids.add(note['id'])
        published = iso_day(note.get('date'), note['id'] + ' date')
        note_reviewed = iso_day(note.get('reviewed_at'), note['id'] + ' review')
        require(published <= note_reviewed <= reviewed,
                note['id'] + ': release, summary review and archive review dates are inconsistent')
        nonempty_text(note, ['title', 'headline', 'date_label', 'scope', 'source_title', 'review_basis', 'caution'])
        require(isinstance(note.get('highlights'), list) and note['highlights']
                and all(isinstance(x, str) and x.strip() for x in note['highlights']),
                note['id'] + ': missing release highlights')
        source_url(note.get('source_url'), release=True)
        related = note.get('related_issues')
        require(isinstance(related, list) and all(isinstance(x, str) for x in related)
                and len(set(related)) == len(related) and set(related) <= issues,
                note['id'] + ': related issues must exist and be unique')
        for key in ['source_reviewed_via', 'followup_source_url']:
            if note.get(key):
                source_url(note[key], reference=True)
        clarification = note.get('editorial_clarification')
        if clarification:
            nonempty_text(clarification, ['reason'])
            require(published <= iso_day(clarification.get('date'), 'Clarification date') <= reviewed,
                    note['id'] + ': invalid clarification date')
            if clarification.get('source_url'):
                source_url(clarification['source_url'], reference=True)
    updates = data.get('developer_updates', [])
    require(isinstance(updates, list), 'Developer updates must be a list')
    for update in updates:
        require(isinstance(update, dict), 'Developer update must be an object')
        require(isinstance(update.get('id'), str) and re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', update['id']),
                'Invalid developer update ID')
        require(update['id'] not in ids, 'Duplicate archive ID: ' + update['id'])
        ids.add(update['id'])
        published = iso_day(update.get('date'), update['id'] + ' date')
        update_reviewed = iso_day(update.get('reviewed_at'), update['id'] + ' review')
        require(published <= update_reviewed, update['id'] + ': review predates source')
        nonempty_text(update, ['title', 'type', 'headline', 'caution'])
        require(isinstance(update.get('highlights'), list) and update['highlights']
                and all(isinstance(x, str) and x.strip() for x in update['highlights']),
                update['id'] + ': missing developer highlights')
        source_url(update.get('source_url'))
        if update.get('source_reviewed_via'):
            source_url(update['source_reviewed_via'], reference=True)
    if 'patch_notes_review_scope' in data:
        nonempty_text(data, ['patch_notes_review_scope'])


def esc(value):
    return html.escape(str(value), quote=True)


def readable_day(value, *, abbreviated=True):
    day = iso_day(value, 'Display date')
    month = day.strftime('%b' if abbreviated else '%B')
    return f'{month} {day.day}, {day.year}'


def date_span(first, last):
    start, end = iso_day(first, 'First release'), iso_day(last, 'Latest release')
    if start == end:
        return readable_day(first, abbreviated=False)
    if start.year == end.year:
        return f'{start:%B} {start.day}–{end:%B} {end.day}, {end.year}'
    return f'{readable_day(first, abbreviated=False)}–{readable_day(last, abbreviated=False)}'


def external_link(url, label, css=''):
    klass = f' class="{css}"' if css else ''
    return f'<a{klass} href="{esc(url)}" target="_blank" rel="noopener noreferrer">{esc(label)}</a>'


def render_developer_updates(updates):
    if not updates:
        return ''
    rows = []
    for update in sorted(updates, key=lambda item: (item['date'], item['id']), reverse=True):
        highlights = ''.join('<li>' + esc(item) + '</li>' for item in update['highlights'])
        locator = f'<p>{esc(update["source_locator"])}</p>' if update.get('source_locator') else ''
        via = ''
        if update.get('source_reviewed_via') and update['source_reviewed_via'] != update['source_url']:
            via = ' · ' + external_link(update['source_reviewed_via'], 'Reviewed publisher text ↗')
        rows.append(
            f'<details class="patch-provenance developer-update" id="{esc(update["id"])}">'
            f'<summary>{esc(update["title"])} · <time datetime="{esc(update["date"])}">'
            f'{esc(readable_day(update["date"]))}</time></summary>'
            f'<div class="patch-body"><p class="patch-scope">{esc(update["type"])} · Historical source</p>'
            f'<p>{esc(update["headline"])}</p><ul class="patch-highlights">{highlights}</ul>'
            f'<p class="patch-caution">{esc(update["caution"])}</p>'
            f'<p>{external_link(update["source_url"], "Read original source ↗")}{via}</p>{locator}'
            f'<p>Summary reviewed {esc(update["reviewed_at"])}. Plans and previews describe what was '
            'reported at the time; later releases may supersede them.</p></div></details>'
        )
    return (
        '<details class="patch-provenance" id="developer-updates">'
        f'<summary>Developer updates and previews · {len(updates)} reviewed sources</summary>'
        '<p>Historical announcements retain their original dates and review context. '
        'Use the released updates above for confirmed release chronology.</p>'
        + ''.join(rows) + '</details>'
    )


def render(notes, data):
    """Return one complete archive section. No input objects or files are changed."""
    validate(notes, data)
    issues = {item['id']: item for item in data['issues']}
    ordered = sorted(notes, key=lambda item: (item['date'], item['id']), reverse=True)
    rows = []
    for number, note in enumerate(ordered):
        latest = '<span class="patch-latest">Latest reviewed</span>' if number == 0 else ''
        highlights = ''.join('<li>' + esc(item) + '</li>' for item in note['highlights'])
        related = ''.join(
            f'<a href="#{esc(i)}" data-patch-issue="{esc(i)}">{esc(issues[i]["title"])} →</a>'
            for i in note['related_issues'])
        related_block = ('<span class="patch-related-label">Related tracked issues — check their individual status</span>'
                         f'<div class="patch-related">{related}</div>') if related else ''
        provenance = f'<p>Official publisher: Hell Let Loose / Team17. {esc(note["source_title"])}.</p>'
        provenance += f'<p>{esc(note["review_basis"])}</p>'
        if note.get('date_note'):
            provenance += f'<p>{esc(note["date_note"])}</p>'
        if note.get('followup_source_url'):
            provenance += '<p>' + external_link(note['followup_source_url'], 'Dated publisher follow-up ↗') + '</p>'
        clarification = note.get('editorial_clarification')
        if clarification:
            provenance += f'<p>Editorial clarification {esc(clarification["date"])}: {esc(clarification["reason"])}'
            if clarification.get('source_url'):
                provenance += ' ' + external_link(clarification['source_url'], 'Clarification source ↗')
            provenance += '</p>'
        provenance += (f'<p>Summary reviewed {esc(note["reviewed_at"])}. Selected changes, not a complete '
                       'changelog or independent gameplay verification.</p>')
        rows.append(
            f'<details class="patch-entry" id="{esc(note["id"])}">\n'
            '<summary><span class="patch-summary-copy"><span class="patch-titleline">'
            f'<span class="patch-title">{esc(note["title"])}</span>{latest}</span>'
            f'<span class="patch-date">{esc(note["date_label"])} <time datetime="{esc(note["date"])}">'
            f'{esc(readable_day(note["date"]))}</time></span>'
            f'<span class="patch-headline">{esc(note["headline"])}</span></span></summary>\n'
            f'<div class="patch-body"><p class="patch-scope">{esc(note["scope"])}</p>'
            f'<ul class="patch-highlights">{highlights}</ul><p class="patch-caution"><strong>Keep in mind:</strong> '
            f'{esc(note["caution"])}</p><div class="patch-links">'
            f'{external_link(note["source_url"], "Read official notes ↗", "patch-official")}'
            f'<a href="#{esc(note["id"])}" class="patch-permalink">Link to this update</a></div>{related_block}'
            '<details class="patch-provenance"><summary>Source &amp; summary details</summary>'
            f'{provenance}</details></div>\n</details>'
        )
    scope = ''
    if data.get('patch_notes_review_scope'):
        scope = '<p class="patch-caution">' + esc(data['patch_notes_review_scope']) + '</p>'
    return (
        START + '\n<section class="patch-archive" id="patch-notes" aria-labelledby="patchNotesHeading">'
        '<span class="section-kicker">Released updates</span>'
        '<h2 id="patchNotesHeading" tabindex="-1">Patch notes, at a glance</h2>'
        '<p class="patch-intro">Tap an update for the highlights and official notes. '
        'A released change is not a guarantee that every related bug is gone.</p>'
        f'<p class="patch-coverage">{len(ordered)} reviewed releases · '
        f'{esc(date_span(ordered[-1]["date"], ordered[0]["date"]))} · Newest first by default · '
        f'Chronology reviewed {esc(data["patch_notes_reviewed_at"])}</p>{scope}'
        '<div id="patchDateOrder"></div><div class="patch-entries">' + ''.join(rows) + '</div>'
        + render_developer_updates(data.get('developer_updates', [])) + '</section>\n' + END
    )


def render_archive(data):
    return render(data.get('patch_notes'), data)


def replace_archive(markup, data):
    """Replace only the established integration boundary; never reinstall the UI."""
    require(markup.count(START) == markup.count(END) == 1, 'Expected exactly one archive boundary')
    start, end = markup.index(START), markup.index(END)
    require(start < end, 'Archive boundaries are reversed')
    return markup[:start] + render_archive(data) + markup[end + len(END):]


class PublisherRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        source_url(newurl, reference=True)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def check_source(record):
    """Optional accessibility check, reported separately from saved review dates."""
    source_url(record['source_url'])
    request = Request(record['source_url'], headers={
        'User-Agent': 'Mozilla/5.0 HLLV-Patch-Summary-Check', 'Accept-Language': 'en',
    })
    with build_opener(PublisherRedirects()).open(request, timeout=20) as response:
        source_url(response.url, reference=True)
        require(response.status == 200, 'Source check did not return HTTP 200')
        raw = response.read(4_000_001)
        require(len(raw) <= 4_000_000, 'Source response exceeded the size limit')
        body = raw.decode('utf-8', errors='replace')
        title = re.search(r'<title[^>]*>(.*?)</title>', body, re.S | re.I)
        require(title is not None, 'Source response has no document title')
        title = html.unescape(re.sub('<[^>]+>', ' ', title.group(1))).strip()
    return {
        'id': record['id'], 'url': record['source_url'], 'http_status': 200, 'title': title,
        'checked_at': datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z'),
        'scope': 'Accessibility only; does not establish claim validity or renew any editorial review date.',
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT, help='Tracker directory (default: hllv_tracker)')
    parser.add_argument('--dry-run', action='store_true', help='Validate and report changes without writing files')
    parser.add_argument('--verify-links', action='store_true', help='Check source accessibility without changing review dates')
    args = parser.parse_args(argv)
    data_path, page_path = args.root / 'data/issues.json', args.root / 'index.html'
    raw = data_path.read_bytes()
    data = json.loads(raw)
    original = page_path.read_text(encoding='utf-8')
    rendered = replace_archive(original, data)
    checks = []
    if args.verify_links:
        records = data['patch_notes'] + data.get('developer_updates', [])
        with ThreadPoolExecutor(max_workers=4) as pool:
            checks = list(pool.map(check_source, records))
    # A concurrent review cannot be overwritten or published with an older render.
    require(data_path.read_bytes() == raw, 'The ledger changed during rendering; rerun against its current contents')
    require(page_path.read_text(encoding='utf-8') == original, 'The homepage changed during rendering; rerun')
    changed = rendered != original
    if not args.dry_run and changed:
        page_path.write_text(rendered, encoding='utf-8')
    print('PATCH_ARCHIVE_READY', json.dumps({
        'dry_run': args.dry_run, 'html_changed': changed, 'archive_reviewed_at': data['patch_notes_reviewed_at'],
        'releases': len(data['patch_notes']), 'developer_updates': len(data.get('developer_updates', [])),
        'newest_release': max(data['patch_notes'], key=lambda item: (item['date'], item['id']))['title'],
        'evidence_ledger_unchanged': True, 'source_access_checks': checks,
        'publication': 'Run .github/hllv-homepage/publish.py after all reviewed data and HTML edits.',
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
