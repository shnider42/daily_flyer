// Pair earliest compatible times. An event earlier than the opposite queue's
// first possible match can never match a later event. Taking the two earliest
// compatible entries leaves a maximum number of pairs, even in crowded windows.
function pairByTime(a, b, tolerance) {
  const byTime = (x, y) => x.time - y.time
  a.sort(byTime)
  b.sort(byTime)
  const left = [],
    right = []
  let i = 0,
    j = 0,
    pairs = 0
  while (i < a.length && j < b.length) {
    const delta = a[i].time - b[j].time
    // Allow for rounding when subtracting two decimal video timestamps.
    const epsilon = Number.EPSILON * Math.max(1, a[i].time, b[j].time)
    if (Math.abs(delta) <= tolerance + epsilon) {
      i++
      j++
      pairs++
    } else if (delta < 0) left.push(a[i++])
    else right.push(b[j++])
  }
  return { pairs, left: left.concat(a.slice(i)), right: right.concat(b.slice(j)) }
}

// Optimize correct player matches first, with chronological ties, not nearest
// time. Only then pair leftover events by time. These possible identity errors
// count as both a false positive and a miss. Simultaneous throws can make the
// actual identity ambiguous. Scores are fractions, zero for empty denominators.
export function compareEvents(predictions, truth, tolerance = 0.5) {
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error('Invalid match tolerance')
  const players = new Map()
  function add(event, side) {
    if (!players.has(event.player)) players.set(event.player, [[], []])
    players.get(event.player)[side].push(event)
  }
  for (const event of predictions) add(event, 0)
  for (const event of truth) add(event, 1)
  let tp = 0
  const extras = [],
    missed = []
  for (const [detected, actual] of players.values()) {
    const { pairs, left, right } = pairByTime(detected, actual, tolerance)
    tp += pairs
    for (const event of left) extras.push(event)
    for (const event of right) missed.push(event)
  }
  const identityErrors = pairByTime(extras, missed, tolerance).pairs
  return {
    tp,
    fp: predictions.length - tp,
    fn: truth.length - tp,
    precision: predictions.length ? tp / predictions.length : 0,
    recall: truth.length ? tp / truth.length : 0,
    identityErrors,
    matched: tp + identityErrors,
  }
}

function* csvRows(text) {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n'
  // A quoted field (including escaped quotes or line breaks) or a plain field,
  // followed by a comma or newline. The sticky flag rejects malformed quoting.
  const field = /(?:[ \t]*"((?:[^"]|"")*)"[ \t]*|([^",\n]*))([,\n])/y
  let line = 1,
    rowStart = 1,
    row = []
  while (field.lastIndex < source.length) {
    const match = field.exec(source)
    if (!match) throw new Error(`Line ${line} has invalid CSV quoting.`)
    row.push((match[1] ?? match[2]).replace(/""/g, '"').trim())
    line += match[0].split('\n').length - 1
    if (match[3] === '\n') {
      if (row.length > 1 || row[0]) yield { line: rowStart, row }
      row = []
      rowStart = line
    }
  }
}

export function parseLabels(text) {
  const rows = csvRows(text)
  const header = rows.next().value?.row.map((name) => name.toLowerCase()) ?? []
  for (const name of ['time', 'player']) {
    if (header.filter((value) => value === name).length !== 1) {
      throw new Error('Include one time column and one player column in the CSV header.')
    }
  }
  const timeIndex = header.indexOf('time'),
    playerIndex = header.indexOf('player')
  const results = [],
    seen = new Set()
  for (const { line, row } of rows) {
    if (row.length !== header.length) throw new Error(`Line ${line} needs ${header.length} columns.`)
    const value = row[timeIndex]
    const clock = /^(\d+):([0-5]\d(?:\.\d+)?)$/.exec(value)
    const time = clock
      ? Number(clock[1]) * 60 + Number(clock[2])
      : /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)
        ? Number(value)
        : NaN
    if (!Number.isFinite(time) || time > Number.MAX_SAFE_INTEGER) {
      throw new Error(`Line ${line} needs a time in seconds or mm:ss.xxx.`)
    }
    const id = Number(/^(?:p(?:layer)?\s*)?(\d+)$/i.exec(row[playerIndex])?.[1])
    if (!Number.isSafeInteger(id) || id < 1) throw new Error(`Line ${line} needs a player ID like P1.`)
    const player = 'P' + id
    const key = player + '/' + time
    if (seen.has(key)) throw new Error(`Line ${line} duplicates a throw by ${player} at ${time}s.`)
    seen.add(key)
    results.push({ time, player })
  }
  if (!results.length) throw new Error('Include at least one throw below the CSV header.')
  return results
}
