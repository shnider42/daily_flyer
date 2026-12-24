"""Current archive contracts and browser integration; no gameplay verification."""
from __future__ import annotations

import argparse
import copy
from html.parser import HTMLParser
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import urljoin

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('archive_build', HERE / 'build.py')
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


class ArchiveHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))


def reject(call, label):
    try:
        call()
    except ValueError:
        return
    raise AssertionError(label)


def file_bytes(root):
    return {str(path.relative_to(root)): path.read_bytes() for path in root.rglob('*') if path.is_file()}


def unit_tests(data, markup):
    before = copy.deepcopy(data)
    rendered = build.render_archive(data)
    assert data == before, 'Rendering changed editorial evidence'
    parsed = ArchiveHTML()
    parsed.feed(rendered)
    notes = data['patch_notes']
    ordered = sorted(notes, key=lambda item: (item['date'], item['id']), reverse=True)
    release_nodes = [attrs for tag, attrs in parsed.tags if attrs.get('class') == 'patch-entry']
    assert [attrs['id'] for attrs in release_nodes] == [note['id'] for note in ordered]
    assert all('open' not in attrs for attrs in release_nodes)
    assert rendered.count('class="patch-latest"') == 1
    assert f'{len(notes)} reviewed releases' in rendered
    assert f'id="patchDateOrder"' in rendered, 'Existing date-order enhancement lost its mount point'
    assert build.date_span(ordered[-1]['date'], ordered[0]['date']) in rendered
    for note in notes:
        assert 'Summary reviewed ' + note['reviewed_at'] in rendered
        if note.get('date_note'):
            assert build.esc(note['date_note']) in rendered
    for update in data.get('developer_updates', []):
        assert f'id="{update["id"]}"' in rendered
        assert 'Summary reviewed ' + update['reviewed_at'] in rendered
    assert 'Historical source' in rendered if data.get('developer_updates') else True
    ids = [attrs['id'] for _, attrs in parsed.tags if 'id' in attrs]
    assert len(ids) == len(set(ids)), 'Archive creates duplicate DOM IDs'
    for tag, attrs in parsed.tags:
        if tag == 'a' and attrs.get('href', '').startswith('https:'):
            assert attrs.get('target') == '_blank' and attrs.get('rel') == 'noopener noreferrer'

    # Preserve everything outside the explicit archive boundary, including scripts.
    updated = build.replace_archive(markup, data)
    assert updated.split(build.START)[0] == markup.split(build.START)[0]
    assert updated.split(build.END)[1] == markup.split(build.END)[1]
    assert build.replace_archive(updated, data) == updated, 'Archive rebuild is not idempotent'
    for broken in ['No archive here', build.END + build.START, markup + build.START]:
        reject(lambda broken=broken: build.replace_archive(broken, data), 'Invalid integration boundary accepted')

    # A future release cannot inherit the original October 2026 migration limits.
    expanded = copy.deepcopy(data)
    new_note = copy.deepcopy(notes[0])
    new_note.update(id='update-999-0', title='Update 999.0', date='2099-01-01',
                    reviewed_at='2099-01-02', source_url='https://www.hellletloose.com/blog/hllv-update-999-0')
    new_note.pop('editorial_clarification', None)
    expanded['patch_notes'].append(new_note)
    expanded['patch_notes_reviewed_at'] = '2099-01-02'
    future = build.render_archive(expanded)
    assert f'{len(notes) + 1} reviewed releases' in future
    assert 'January 1, 2099' in future
    assert future.index('id="update-999-0"') < future.index('id="' + ordered[0]['id'] + '"')
    for note in notes:
        assert 'Summary reviewed ' + note['reviewed_at'] in future, 'Historical review date was relabelled'

    # Both release summaries and historical developer records are untrusted text.
    hostile = copy.deepcopy(data)
    payload = '<img src=x onerror="alert(1)"><script>attack()</script> & "quoted"'
    hostile['patch_notes'][0]['title'] = payload
    hostile['patch_notes'][0]['headline'] = payload
    hostile['issues'][0]['title'] = payload
    if hostile.get('developer_updates'):
        hostile['developer_updates'][0]['title'] = payload
        hostile['developer_updates'][0]['headline'] = payload
        hostile['developer_updates'][0]['caution'] = payload
    safe_html = build.render_archive(hostile)
    assert payload not in safe_html and build.esc(payload) in safe_html
    safe_parser = ArchiveHTML()
    safe_parser.feed(safe_html)
    assert not any(tag in {'img', 'script'} for tag, _ in safe_parser.tags)

    bad_urls = [
        'javascript:alert(1)', 'http://www.hellletloose.com/blog/hllv-update-2-0',
        'https://evil.example/patch', 'https://name:password@www.hellletloose.com/blog/hllv-patch-1-6',
        'https://www.hellletloose.com.evil.example/blog/hllv-update-2-0',
        'https://www.hellletloose.com:444/blog/hllv-update-2-0',
        'https://steamcommunity.com/games/999/announcements/detail/123',
        'https://steamcommunity.com/linkfilter/?url=https://evil.example/',
        'https://www.hellletloose.com/blog/../account',
        'https://www.hellletloose.com/blog/hllv-\nupdate-2-0',
        'https://steamcommunity.com\\@evil.example/games/3079210/announcements/detail/1',
    ]
    for url in bad_urls:
        modified = copy.deepcopy(data)
        modified['patch_notes'][0]['source_url'] = url
        reject(lambda modified=modified: build.render_archive(modified), 'Unsafe source accepted: ' + repr(url))
        if data.get('developer_updates'):
            modified = copy.deepcopy(data)
            modified['developer_updates'][0]['source_url'] = url
            reject(lambda modified=modified: build.render_archive(modified), 'Unsafe developer source accepted')
    build.source_url('https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1851095567586974', release=True)
    build.source_url('https://store.steampowered.com/news/app/3079210/view/123', release=True)
    build.source_url('https://blog.playstation.com/2026/11/13/qssr-arrives-in-hell-let-loose-vietnam')
    reject(lambda: build.source_url('https://blog.playstation.com/2026/11/13/qssr-arrives', release=True),
           'A developer statement was accepted as release evidence')
    for field, value in [('date', '2099-01-01'), ('date', '2026-02-30'), ('reviewed_at', '2026-01-01')]:
        invalid = copy.deepcopy(data)
        invalid['patch_notes'][0][field] = value
        reject(lambda invalid=invalid: build.render_archive(invalid), 'Invalid release chronology accepted')
    invalid = copy.deepcopy(data)
    invalid['patch_notes'][0]['related_issues'] = ['HLLV-NONEXISTENT']
    reject(lambda: build.render_archive(invalid), 'Broken issue cross-reference accepted')
    invalid = copy.deepcopy(data)
    invalid['patch_notes'].append(copy.deepcopy(invalid['patch_notes'][0]))
    reject(lambda: build.render_archive(invalid), 'Duplicate release ID accepted')

    # Exercise the real CLI in isolation: it may edit only the established HTML
    # section, never data, historical review reports, docs or immutable snapshots.
    with tempfile.TemporaryDirectory(prefix='hllv-archive-') as directory:
        root = Path(directory)
        (root / 'data').mkdir()
        (root / 'reviews').mkdir()
        ledger = (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode()
        (root / 'data/issues.json').write_bytes(ledger)
        (root / 'data/issues.historical.json').write_bytes(b'unchanged historical snapshot\n')
        (root / 'reviews/original-review.json').write_bytes(b'{"reviewed_at":"2026-10-07"}\n')
        (root / 'PATCH_NOTES.md').write_bytes(b'Historical archive documentation\n')
        (root / 'index.html').write_text('BEFORE\n' + build.START + '\nold archive\n' + build.END + '\nAFTER', encoding='utf-8')
        baseline = file_bytes(root)
        command = [sys.executable, str((HERE / 'build.py').resolve()), '--root', str(root)]
        dry = subprocess.run(command + ['--dry-run'], check=True, capture_output=True, text=True)
        assert '"dry_run": true' in dry.stdout and file_bytes(root) == baseline
        subprocess.run(command, check=True, capture_output=True, text=True)
        after = file_bytes(root)
        assert set(after) == set(baseline)
        assert {key for key in baseline if baseline[key] != after[key]} == {'index.html'}
        assert after['index.html'].decode() == 'BEFORE\n' + rendered + '\nAFTER'
        again = subprocess.run(command, check=True, capture_output=True, text=True)
        assert '"html_changed": false' in again.stdout and file_bytes(root) == after
    assert data == before
    print('ARCHIVE_DATA_PASS:', len(notes), 'current releases;', len(data.get('developer_updates', [])),
          'historical developer updates; source restrictions; escaping; chronological metadata; '
          'cross-references; current/future rendering; idempotence; isolated CLI write boundary')
    return updated


def browser_tests(data, raw, url, engine):
    from playwright.sync_api import sync_playwright, expect
    notes = data['patch_notes']
    newest = max(notes, key=lambda item: (item['date'], item['id']))
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch()
        context = browser.new_context(viewport={'width': 1280, 'height': 900}, reduced_motion='reduce')
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        response = page.goto(url, wait_until='networkidle')
        assert response.status == 200
        archive = page.locator('#patch-notes')
        expect(archive).to_be_visible()
        expect(page.locator('.patch-entry')).to_have_count(len(notes))
        assert page.locator('.patch-entry').evaluate_all('(els)=>els.every(e=>!e.open)')
        assert page.locator('.patch-entry').first.get_attribute('id') == newest['id']
        stamp = page.locator('#pageLastUpdated')
        expect(stamp).to_have_attribute('datetime', data['page_updated_at'])
        # The Sources disclosure is collapsed on first visit. Chromium can
        # return empty innerText there even after the saved label is present.
        expected = stamp.text_content()
        assert expected and expected != 'Loading...'
        page.click('#patchNotesJump')
        assert page.url.endswith('#patch-notes')
        expect(page.locator('#patchNotesHeading')).to_be_focused()
        for note in notes:
            element = page.locator('#' + note['id'])
            summary = element.locator(':scope > summary')
            expect(summary).to_contain_text(note['title'])
            expect(summary).to_contain_text(note['headline'])
            summary.focus()
            page.keyboard.press('Enter')
            expect(element).to_have_attribute('open', '')
            expect(element.locator(':scope > .patch-body')).to_be_visible()
            expect(element.locator('.patch-official')).to_have_attribute('href', note['source_url'])
            assert element.locator('summary a, summary button').count() == 0
            assert element.locator('.patch-highlights li').count() == len(note['highlights'])
            element.locator('.patch-provenance summary').click()
            expect(element.locator('.patch-provenance')).to_contain_text(note['review_basis'])
            expect(element.locator('.patch-provenance')).to_contain_text('Summary reviewed ' + note['reviewed_at'])
        if data.get('developer_updates'):
            page.locator('#developer-updates > summary').click()
            update = data['developer_updates'][0]
            page.locator('#' + update['id'] + ' > summary').click()
            expect(page.locator('#' + update['id'])).to_contain_text(update['headline'])
        for width in [390, 320]:
            page.set_viewport_size({'width': width, 'height': 844})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'), ('archive overflow', width)
        related_note = next(note for note in notes if note['related_issues'])
        first = page.locator('#' + related_note['id'] + ' [data-patch-issue]').first
        title = first.inner_text().removesuffix(' →')
        first.click()
        expect(page.locator('#dossier h1')).to_contain_text(title)
        expect(stamp).to_have_text(expected)
        page.go_back(wait_until='networkidle')
        expect(archive).to_be_visible()
        assert page.url.endswith('#patch-notes')
        page.reload(wait_until='networkidle')
        expect(stamp).to_have_text(expected)
        assert context.request.get(urljoin(url, page.evaluate('TRACKER_DATA_URL'))).body() == raw
        fail = context.new_page()
        fail.route('**/data/issues*.json', lambda route: route.fulfill(status=503, body='unavailable'))
        fail.goto(url, wait_until='networkidle')
        expect(fail.locator('#' + newest['id'])).to_be_visible()
        fail.locator('#' + newest['id'] + ' > summary').click()
        expect(fail.locator('#' + newest['id'] + ' .patch-official')).to_be_visible()
        nojs = browser.new_context(java_script_enabled=False, viewport={'width': 390, 'height': 844})
        plain = nojs.new_page()
        plain.goto(url, wait_until='domcontentloaded')
        plain.locator('#' + newest['id'] + ' > summary').click()
        expect(plain.locator('#' + newest['id'] + ' .patch-official')).to_be_visible()
        assert not errors, errors
        browser.close()
    print('ARCHIVE_BROWSER_PASS', engine, len(notes),
          'native release disclosures; source links; historical updates; keyboard; navigation; '
          '320/390px; unchanged timestamps; no-JS/data-failure fallbacks')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url', default='http://127.0.0.1:8765/')
    parser.add_argument('--engine', choices=['chromium', 'webkit'], default='chromium')
    parser.add_argument('--unit', action='store_true')
    parser.add_argument('--check-published', action='store_true',
                        help='Require committed archive HTML to equal the current reviewed ledger render')
    args = parser.parse_args()
    path = Path('hllv_tracker/data/issues.json')
    raw = path.read_bytes()
    data = json.loads(raw)
    markup = Path('hllv_tracker/index.html').read_text(encoding='utf-8')
    expected = unit_tests(data, markup)
    if args.check_published:
        assert expected == markup, 'Published archive differs from reviewed data; run build.py and the aggregate publisher'
    if not args.unit:
        browser_tests(data, raw, args.url, args.engine)
    assert path.read_bytes() == raw, 'Tests changed the evidence ledger'


if __name__ == '__main__':
    main()
