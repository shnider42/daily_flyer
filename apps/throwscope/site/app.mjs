import { analyze, Tracker } from './detector.mjs'
import { scan, waitFor } from './vision.mjs'
import { compareEvents, parseLabels } from './benchmark.mjs'

const $ = (id) => document.getElementById(id)
const video = $('film'),
  overlay = $('overlay')
const clips = {
  infield: {
    title: 'Infield throw',
    mode: 'single',
    start: 3.185,
    note: 'One off-mound throw · Keen Eye Sports',
    labels: '3.23,P1',
  },
  bullpen: {
    title: 'Bullpen warmup',
    mode: 'group',
    start: 19.7,
    note: 'One minute of warmups · Cタケちゃんねる',
    labels: '19.86,P1\n34.90,P1\n51.46,P1',
  },
  four: {
    title: 'Four views',
    mode: 'wide',
    start: 3.53,
    note: 'Edited grid of separate pitches · D. Benjamin Miller',
    labels: '1.46,P3\n3.64,P1\n4.39,P4\n5.46,P2',
  },
}
const colors = ['#00745e', '#276bad', '#c34b18', '#8257a6', '#96670f', '#ad4474']
const bright = ['#beff72', '#65deff', '#ffbd69', '#e4b7ff', '#ffe070', '#ff94bc']
const tint = (id, palette = colors) => palette[(Number(id.slice(1)) - 1) % palette.length]
const icon = (id) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'
const clock = (seconds, precision = 1) => {
  const s = Number.isFinite(seconds) ? Math.max(0, +seconds.toFixed(precision)) : 0
  return (
    String(Math.floor(s / 60)).padStart(2, '0') +
    ':' +
    (s % 60).toFixed(precision).padStart(precision ? 3 + precision : 2, '0')
  )
}
const options = (ids) => ids.map((id) => '<option>' + id + '</option>').join('')
const byTime = (a, b) => a.time - b.time
let session = null,
  log = [],
  history = [],
  focusId = 0,
  stopAt = null,
  busy = false,
  controller,
  nextId = 1,
  playerFilter = ''
let url = '',
  dirty = false,
  tracks = [],
  original = null,
  labels = null,
  labelName = '',
  poseOn = true
const message = (text = '') => {
  $('status').textContent = text
  $('status').hidden = !text
}
function setBusy(value) {
  busy = value
  for (const id of [
    'sample',
    'open',
    'compare',
    'scan',
    'mode',
    'play',
    'back',
    'next',
    'seek',
    'rate',
    'addThrow',
    'full',
  ])
    $(id).disabled = value || (!session && !['sample', 'open'].includes(id))
  for (const id of ['events', 'tracks', 'exports', 'filters'])
    (document.getElementById(id) || document.querySelector('.' + id)).inert = value
}
async function mayReplace() {
  if (busy) return false
  if (!dirty) return true
  const d = $('confirm')
  video.pause()
  d.returnValue = 'cancel'
  d.showModal()
  await new Promise((r) => d.addEventListener('close', r, { once: true }))
  return d.returnValue === 'ok'
}
function setResult(result, kind) {
  original = result?.events ?? null
  tracks = result?.tracks ?? []
  session.kind = kind
  nextId = 1
  log = (original || []).map((e) => ({ ...e, id: nextId++, status: 'pending' }))
  history = []
  dirty = false
  focusId = 0
  playerFilter = ''
  $('state').value = ''
  $('flag').textContent = kind
  $('scan').querySelector('span').textContent = original ? 'Rescan' : 'Scan video'
  render()
}
async function load(source) {
  const previous = session?.key || 'infield'
  if (!(await mayReplace())) {
    $('sample').value = previous
    return
  }
  const sample = typeof source === 'string',
    key = sample ? source : 'local'
  const info = sample
    ? clips[key]
    : {
        mode: 'group',
        title: source.name,
        start: 0,
        note: 'On this device · Choose a mode and scan, or mark throws by hand.',
      }
  setBusy(true)
  message()
  video.pause()
  stopAt = null
  $('flag').textContent = 'Opening video…'
  let next = ''
  try {
    let result = null
    if (sample) {
      const prefix = 'examples/' + key
      const [movie, poses] = await Promise.all([fetch(prefix + '.mp4'), fetch(prefix + '.json')])
      if (!movie.ok || !poses.ok)
        throw Error('Could not load this example. Try another sample or a local file.')
      next = URL.createObjectURL(await movie.blob())
      result = analyze(await poses.json())
    } else next = URL.createObjectURL(source)
    // Verify a new selection before discarding the existing review.
    const test = document.createElement('video')
    test.muted = true
    const ready = waitFor(test, 'loadeddata')
    test.src = next
    await ready
    if (!Number.isFinite(test.duration) || test.duration <= 0 || !test.videoWidth)
      throw Error('Choose a playable video with a known duration.')
    test.removeAttribute('src')
    test.load()
    const loaded = waitFor(video, 'loadeddata')
    video.src = next
    await loaded
    if (url) URL.revokeObjectURL(url)
    url = next
    session = { key, title: info.title, mode: info.mode }
    $('sample').value = key
    $('source').textContent = info.title
    $('source').title = info.title
    $('explain').textContent = info.note
    $('mode').value = info.mode
    $('seek').max = video.duration
    $('length').textContent = clock(video.duration, 0)
    video.playbackRate = +$('rate').value
    labels = sample ? parseLabels('time,player\n' + info.labels) : null
    labelName = sample ? 'Hand-marked sample' : ''
    setResult(result, sample ? 'Saved sample scan' : 'Local video')
    video.currentTime = info.start
    updateTime()
  } catch (e) {
    if (next && next !== url) URL.revokeObjectURL(next)
    $('sample').value = previous
    $('flag').textContent = session?.kind || 'Open a video'
    message(e.message)
  } finally {
    setBusy(false)
  }
}
async function run() {
  if (!session || busy) return
  // Keep a hand-only first pass as a blind comparison. Never recycle model
  // output as ground truth, even after someone edits it.
  const firstPass =
    original === null && !labels
      ? log.filter((e) => e.status !== 'removed').map(({ time, player }) => ({ time, player }))
      : []
  if (!firstPass.length && !(await mayReplace())) return
  const position = video.currentTime,
    mode = $('mode').value
  const job = new AbortController()
  controller = job
  const tracker = new Tracker()
  video.pause()
  stopAt = null
  setBusy(true)
  message()
  $('loading').hidden = false
  $('progress').removeAttribute('value')
  $('progressText').textContent = 'Loading pose model…'
  $('flag').textContent = 'Scanning locally'
  overlay.hidden = true
  let completed = false
  try {
    await scan(video, {
      signal: job.signal,
      maxPlayers: mode === 'single' ? 1 : 4,
      wide: mode === 'wide',
      onFrame(time, poses, progress) {
        tracker.push(time, poses)
        $('progress').value = progress
        $('progressText').textContent = 'Scanning ' + clock(time) + ' · ' + Math.floor(progress * 100) + '%'
      },
    })
    job.signal.throwIfAborted()
    if (firstPass.length) {
      labels = firstPass
      labelName = 'Manual first pass'
    }
    session.mode = mode
    setResult(tracker.finish(), 'Scanned on device')
    if (firstPass.length) dirty = true
    completed = true
    if (!tracks.length)
      message(
        'No stable player tracks. Try Wide field for smaller people, a closer view, or mark throws manually.',
      )
    else if (original.length === 0)
      message('No throws detected. Check the video for misses and use Add throw to mark them.')
  } catch (e) {
    if (e.name === 'AbortError') message('Scan canceled. Your previous review is intact.')
    else
      message(
        'Scan stopped. Check WebGL and your connection for the first model download. You can still mark throws by hand. ' +
          e.message,
      )
  } finally {
    controller = null
    $('loading').hidden = true
    $('flag').textContent = session.kind
    overlay.hidden = false
    setBusy(false)
    seekTo(completed ? Math.max(0, (original[0]?.time ?? 0) - 0.14) : position)
    draw()
  }
}
function playerIds() {
  return [...new Set([...tracks.map((t) => t.player), ...log.map((e) => e.player)])].sort(
    (a, b) => +a.slice(1) - +b.slice(1),
  )
}
function plusPlayer(ids) {
  return 'P' + (Math.max(0, ...ids.map((id) => +id.slice(1))) + 1)
}
function edit(action) {
  history.push(log.map((e) => ({ ...e })))
  if (history.length > 60) history.shift()
  action()
  dirty = true
  log.sort(byTime)
  render()
}
function render() {
  const ids = playerIds()
  const kept = log.filter((e) => e.status !== 'removed')
  $('count').textContent = kept.length
  $('players').textContent = ids.length
  $('pending').textContent = log.filter((e) => e.status === 'pending').length
  $('undo').disabled = !history.length
  $('export').disabled = !kept.length
  $('json').disabled = !original && !log.length
  if (!ids.includes(playerFilter)) playerFilter = ''
  $('filter').innerHTML = '<option value="">All players</option>' + options(ids)
  $('filter').value = playerFilter
  $('total').textContent = clock(video.duration, 1) + ' · ' + kept.length + ' retained'
  $('tracks').innerHTML =
    ids
      .map((id) => {
        const entries = kept.filter((e) => e.player === id)
        const marks = entries
          .map(
            (e) =>
              '<button aria-label="Replay ' +
              id +
              ' at ' +
              clock(e.time, 2) +
              '" data-id="' +
              e.id +
              '" class="marker" style="left:' +
              (100 * e.time) / video.duration +
              '%"></button>',
          )
          .join('')
        return (
          '<div class="track" style="--color:' +
          tint(id) +
          '"><span class="id">' +
          id +
          '</span><div class="lane">' +
          marks +
          '<i class="cursor"></i></div><span class="statnum">' +
          entries.length +
          '</span></div>'
        )
      })
      .join('') || '<span class="subtle">Timeline markers appear as throws are logged.</span>'
  $('axis').innerHTML = ids.length
    ? Array.from(
        { length: 5 },
        (_, i) => '<span>' + clock((video.duration * i) / 4, video.duration < 10 ? 1 : 0) + '</span>',
      ).join('')
    : ''
  renderLog()
  renderScore()
  updateTime()
}
function renderLog() {
  const state = $('state').value,
    ids = playerIds()
  const newId = plusPlayer(ids)
  const rows = log.filter(
    (e) => (!playerFilter || playerFilter === e.player) && (!state || e.status === state),
  )
  $('events').innerHTML =
    rows
      .map((e) => {
        const label = { accepted: 'Confirmed', pending: 'Review', removed: 'Removed' }[e.status]
        const description =
          e.score == null ? 'Manual' : (e.uncertain ? 'Check · ' : 'Score ') + e.score + '/100'
        return (
          '<div data-row="' +
          e.id +
          '" class="entry' +
          (e.id === focusId ? ' selected' : '') +
          '">' +
          '<div class="row"><button class="stamp" data-action="play" aria-label="Replay ' +
          clock(e.time, 2) +
          '">' +
          icon('go') +
          clock(e.time, 2) +
          '</button>' +
          '<span class="signal" title="Motion score, not a probability">' +
          description +
          '</span><span class="verdict ' +
          e.status +
          '">' +
          label +
          '</span></div>' +
          '<div class="edit"><select aria-label="Player at ' +
          clock(e.time, 2) +
          '" style="--color:' +
          tint(e.player) +
          '" ' +
          (e.status === 'removed' ? 'disabled' : '') +
          '>' +
          ids
            .map((id) => '<option ' + (id === e.player ? 'selected' : '') + '>' + id + '</option>')
            .join('') +
          '<option value="' +
          newId +
          '">+ ' +
          newId +
          '</option></select>' +
          (e.status === 'pending'
            ? '<button class="approve" data-action="accepted">' + icon('tick') + 'Confirm</button>'
            : '') +
          (e.status === 'removed'
            ? '<button data-action="pending">' + icon('loop') + 'Restore</button>'
            : '<button data-action="removed">' + icon('x') + 'Remove</button>') +
          '</div></div>'
        )
      })
      .join('') ||
    '<div class="empty">' +
      (log.length
        ? 'No calls match these filters.'
        : '<b>' +
          (original ? 'No throws found' : 'Ready for review') +
          '</b>Scan the video to find throwing motions, or pause at release and add a throw.') +
      '</div>'
}
function renderScore() {
  const out = $('result')
  if (!original && log.some((e) => e.status !== 'removed') && !labels) {
    out.innerHTML =
      '<p>These hand-marked throws will become the reference labels when you scan this video. Export CSV to keep a copy.</p>'
    return
  }
  if (!labels || !original) {
    out.innerHTML =
      '<p>' +
      (labels
        ? labels.length + ' labels loaded. Run a scan to check them.'
        : 'Compare raw detections with a hand-labeled CSV. Use columns <b>time,player</b> in seconds, for example <b>3.25,P1</b>.') +
      '</p>'
    return
  }
  const r = compareEvents(original, labels)
  const metric = (title, value) =>
    '<div class="metric"><span>' + title + '</span><b>' + value + '</b></div>'
  out.innerHTML =
    '<div class="metrics">' +
    metric('Matched', r.tp + ' / ' + labels.length) +
    metric('Precision', original.length ? Math.round(r.precision * 100) + '%' : '—') +
    metric('Recall', Math.round(r.recall * 100) + '%') +
    '</div>' +
    '<p>' +
    r.fp +
    ' extra · ' +
    r.fn +
    ' missed · ' +
    r.identityErrors +
    ' possible ID errors</p>' +
    '<p>' +
    labelName +
    ' · ±0.5 s · Raw calls only.' +
    (labelName === 'Hand-marked sample' ? ' This clip was used in development.' : '') +
    '</p>'
}
function seekTo(t) {
  if (!session || busy) return
  stopAt = null
  video.pause()
  video.currentTime = Math.max(0, Math.min(video.duration, t))
}
function play() {
  video.play().catch((e) => {
    if (e.name !== 'AbortError') message('Playback unavailable. Try an H.264 MP4 or WebM.')
  })
}
function togglePlay() {
  if (!session || busy) return
  stopAt = null
  if (video.paused) play()
  else video.pause()
}
function replay(id) {
  const event = log.find((e) => e.id === id)
  if (!event || busy) return
  focusId = id
  if (window.innerWidth < 941) $('player').scrollIntoView({ block: 'nearest' })
  seekTo(event.time - 1.1)
  stopAt = event.time + 0.85
  for (const row of document.querySelectorAll('.entry'))
    row.classList.toggle('selected', +row.dataset.row === id)
  play()
}
function draw() {
  const ctx = overlay.getContext('2d')
  ctx.clearRect(0, 0, overlay.width, overlay.height)
  if (!poseOn || !video.videoWidth || controller) return
  const ratio = window.devicePixelRatio || 1
  const w = overlay.width / ratio,
    h = overlay.height / ratio
  const scale = Math.min(h, (w * video.videoHeight) / video.videoWidth)
  const x0 = (w - (scale * video.videoWidth) / video.videoHeight) / 2,
    y0 = (h - scale) / 2
  ctx.save()
  ctx.scale(ratio, ratio)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.font = 'bold 13px monospace'
  for (const track of tracks) {
    const frames = track.frames
    let i = 0,
      j = frames.length
    while (i < j) {
      const m = (i + j) >> 1
      if (frames[m].time < video.currentTime) i = m + 1
      else j = m
    }
    const frame =
      i === 0
        ? frames[0]
        : i === frames.length || video.currentTime - frames[i - 1].time < frames[i].time - video.currentTime
          ? frames[i - 1]
          : frames[i]
    if (Math.abs(frame.time - video.currentTime) > 0.085) continue
    const p = frame.p.map(([x, y, c]) => [x0 + x * scale, y0 + y * scale, c])
    const color = tint(track.player, bright)
    ctx.strokeStyle = '#102b24aa'
    ctx.lineWidth = 4
    ctx.beginPath()
    for (const [a, b] of [
      [1, 2],
      [1, 3],
      [3, 5],
      [2, 4],
      [4, 6],
      [1, 7],
      [2, 8],
      [7, 8],
      [7, 9],
      [9, 11],
      [8, 10],
      [10, 12],
    ]) {
      if (Math.min(p[a][2], p[b][2]) < 0.32) continue
      ctx.moveTo(p[a][0], p[a][1])
      ctx.lineTo(p[b][0], p[b][1])
    }
    ctx.stroke()
    ctx.strokeStyle = color
    ctx.lineWidth = 1.9
    ctx.stroke()
    for (const [x, y, c] of p.slice(1)) {
      if (c < 0.32) continue
      ctx.beginPath()
      ctx.arc(x, y, 2.9, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    }
    const textWidth = ctx.measureText(track.player).width + 14
    const head = Math.min(p[0][1], p[1][1], p[2][1])
    const x = Math.min(w - textWidth - 2, Math.max(2, p[0][0] - textWidth / 2))
    const y = Math.max(4, head - Math.max(13, scale * frame.scale * 0.65) - 23)
    ctx.fillStyle = color
    ctx.fillRect(x, y, textWidth, 21)
    ctx.fillStyle = '#102b24'
    ctx.fillText(track.player, x + 7, y + 15)
  }
  ctx.restore()
}
new ResizeObserver(() => {
  const r = window.devicePixelRatio || 1
  overlay.width = overlay.clientWidth * r
  overlay.height = overlay.clientHeight * r
  draw()
}).observe($('stage'))
function updateTime() {
  const time = video.currentTime
  $('clock').textContent = clock(time)
  $('seek').value = time
  for (const c of document.querySelectorAll('.cursor')) c.style.left = (100 * time) / video.duration + '%'
  draw()
}
function follow() {
  if (stopAt !== null && video.currentTime >= stopAt) {
    video.pause()
    stopAt = null
  }
  updateTime()
  if (!video.paused) animation = requestAnimationFrame(follow)
}
let animation
video.onplay = () => {
  $('play').innerHTML = icon('pause')
  $('play').setAttribute('aria-label', 'Pause')
  cancelAnimationFrame(animation)
  follow()
}
video.onpause = () => {
  $('play').innerHTML = icon('go')
  $('play').setAttribute('aria-label', 'Play')
  updateTime()
}
video.onseeked = updateTime
video.onclick = $('play').onclick = togglePlay
$('seek').oninput = () => {
  stopAt = null
  video.currentTime = +$('seek').value
}
$('back').onclick = () => seekTo(video.currentTime - 0.1)
$('next').onclick = () => seekTo(video.currentTime + 0.1)
$('rate').onchange = () => (video.playbackRate = +$('rate').value)
$('full').onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen()
  if ($('player').requestFullscreen)
    try {
      await $('player').requestFullscreen()
      return
    } catch {}
  if (video.webkitEnterFullscreen) video.webkitEnterFullscreen()
  else message('Full screen is unavailable in this browser.')
}
$('pose').onclick = () => {
  poseOn = !poseOn
  $('pose').setAttribute('aria-pressed', poseOn)
  draw()
}
$('sample').onchange = () => load($('sample').value)
$('open').onclick = () => $('videoFile').click()
$('videoFile').onchange = (e) => {
  if (e.target.files[0]) load(e.target.files[0])
  e.target.value = ''
}
$('scan').onclick = run
$('stop').onclick = () => controller?.abort()
$('filter').onchange = () => {
  playerFilter = $('filter').value
  renderLog()
}
$('state').onchange = renderLog
$('tracks').onclick = (e) => {
  const marker = e.target.closest('button')
  if (marker) return replay(+marker.dataset.id)
  const lane = e.target.closest('.lane')
  if (lane) seekTo(((e.clientX - lane.getBoundingClientRect().left) / lane.clientWidth) * video.duration)
}
$('events').onclick = (e) => {
  const btn = e.target.closest('button')
  if (!btn || busy) return
  const event = log.find((o) => o.id === +btn.closest('.entry').dataset.row)
  if (btn.dataset.action === 'play') return replay(event.id)
  edit(() => (event.status = btn.dataset.action))
}
$('events').onchange = (e) => {
  const event = log.find((o) => o.id === +e.target.closest('.entry').dataset.row)
  edit(() => {
    event.player = e.target.value
    event.status = 'pending'
  })
}
$('undo').onclick = () => {
  if (history.length) {
    log = history.pop()
    dirty = true
    render()
  }
}
$('addThrow').onclick = () => {
  if (busy || !session) return
  video.pause()
  const ids = playerIds()
  $('addTime').textContent = clock(video.currentTime, 2)
  $('addPlayer').innerHTML = options([...ids, plusPlayer(ids)])
  $('addPlayer').value = playerFilter || ids[0] || 'P1'
  $('addDialog').showModal()
}
$('addForm').onsubmit = (e) => {
  e.preventDefault()
  const player = $('addPlayer').value,
    time = +video.currentTime.toFixed(3)
  $('addDialog').close()
  if (log.some((e) => e.status !== 'removed' && Math.abs(e.time - time) < 0.15 && e.player === player))
    return message('This player already has a throw at that time.')
  message()
  $('state').value = ''
  playerFilter = ''
  edit(() => {
    focusId = nextId++
    log.push({ time, player, id: focusId, status: 'accepted', score: null })
  })
  const row = $('events').querySelector('.selected')
  if (row) $('events').scrollTop = row.offsetTop - $('events').firstChild.offsetTop
}
$('compare').onclick = () => $('labels').click()
$('labels').onchange = async (e) => {
  const file = e.target.files[0],
    old = session
  e.target.value = ''
  if (!file) return
  try {
    if (file.size > 2000000) throw Error('Choose a labels CSV smaller than 2 MB.')
    const parsed = parseLabels(await file.text())
    if (old !== session) return
    if (parsed.some((e) => e.time > video.duration + 0.01))
      throw Error('A label extends past the end of this video.')
    labels = parsed
    labelName = 'Imported labels'
    message()
    renderScore()
  } catch (err) {
    message(err.message)
  }
}
function download(content, type, suffix) {
  const href = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = href
  a.download = 'throwscope-' + session.title.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) + '.' + suffix
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 10000)
}
$('export').onclick = () =>
  download(
    'time,player,status,score,origin\r\n' +
      log
        .filter((e) => e.status !== 'removed')
        .map((e) =>
          [
            e.time.toFixed(3),
            e.player,
            e.status,
            e.score ?? '',
            e.score == null ? 'manual' : 'automatic',
          ].join(','),
        )
        .join('\r\n') +
      '\r\n',
    'text/csv',
    'csv',
  )
$('json').onclick = () =>
  download(
    JSON.stringify(
      {
        version: 1,
        session,
        duration: video.duration,
        original,
        review: log,
        labels,
        metrics: labels && original ? compareEvents(original, labels) : null,
      },
      null,
      2,
    ),
    'application/json',
    'json',
  )
$('guide').onclick = () => {
  video.pause()
  $('help').showModal()
}
$('credits').onclick = () => {
  video.pause()
  $('about').showModal()
}
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close()
document.addEventListener('keydown', (e) => {
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    busy ||
    !session ||
    document.querySelector('dialog[open]') ||
    e.target.matches('select,input') ||
    (e.key === ' ' && e.target.matches('button'))
  )
    return
  if (e.key === ' ') {
    e.preventDefault()
    togglePlay()
  }
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    seekTo(video.currentTime - 0.1)
  }
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    seekTo(video.currentTime + 0.1)
  }
  if (e.key.toLowerCase() === 'a') $('addThrow').click()
})
document.addEventListener('dragover', (e) => {
  e.preventDefault()
  if (!busy) $('drop').hidden = false
})
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) $('drop').hidden = true
})
document.addEventListener('drop', (e) => {
  e.preventDefault()
  $('drop').hidden = true
  if (!busy && e.dataTransfer.files[0] && !document.querySelector('dialog[open]'))
    load(e.dataTransfer.files[0])
})
window.addEventListener('beforeunload', (e) => {
  if (dirty || controller) {
    e.preventDefault()
    e.returnValue = ''
  }
})
load('infield')
