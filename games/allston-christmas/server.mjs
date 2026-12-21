import { createServer } from 'node:http'
import { randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { WebSocketServer, WebSocket } from 'ws'

const vendor = new Map([
  ['/vendor/matter.js', 'matter-js/build/matter.min.js'],
  ['/vendor/display.woff2', '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2'],
  ['/vendor/body.woff2', '@fontsource/barlow/files/barlow-latin-700-normal.woff2']
])
const mime = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2'
}
async function serve(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-cache')
  if (!['GET','HEAD'].includes(req.method)) {
    res.writeHead(405, {Allow:'GET, HEAD'}).end()
    return
  }
  const route = req.url.split('?')[0]
  if (route === '/healthz') {
    res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify({ok:true,version:'1.0.0'}))
    return
  }
  const path = route === '/' ? '/index.html' : route
  // Resolve only known dependencies and public resources, never arbitrary filesystem paths.
  const asset = vendor.has(path) ? 'node_modules/' + vendor.get(path)
    : /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(html|css|js|svg)$/.test(path) ? 'public' + path : null
  if (!asset) return res.writeHead(404).end()
  try {
    const data = await readFile(new URL(asset, import.meta.url))
    res.writeHead(200, {'Content-Type':mime[path.split('.').at(-1)], 'Content-Length':data.length})
    res.end(req.method === 'HEAD' ? undefined : data)
  } catch (err) {
    res.writeHead(err.code === 'ENOENT' ? 404 : 500).end()
  }
}

const finds = new Set('sofa fridge tv chair plant lamp dresser guitar box arcade desk fish mattress'.split(' '))
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const valid = (n, min, max) => Number.isFinite(n) && n >= min && n <= max
const send = (socket, msg) => {
  if (socket.readyState !== WebSocket.OPEN) return
  if (socket.bufferedAmount > 65536) return socket.terminate()
  socket.send(JSON.stringify(msg))
}

export function makeServer() {
  const server = createServer(serve)
  const sockets = new WebSocketServer({noServer:true, maxPayload:1024})
  const rooms = new Map()
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/ws' || sockets.clients.size >= 300) return socket.destroy()
    if (req.headers.origin) {
      let host
      try { host = new URL(req.headers.origin).host } catch { return socket.destroy() }
      if (host !== req.headers.host && host !== process.env.RENDER_EXTERNAL_HOSTNAME) return socket.destroy()
    }
    sockets.handleUpgrade(req, socket, head, ws => sockets.emit('connection', ws))
  })
  const pulse = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive || Date.now() - ws.lastAction > 30 * 60_000) ws.terminate()
      else if (ws.readyState === WebSocket.OPEN) {
        ws.alive = false
        ws.ping()
      }
    }
  }, 25000)
  pulse.unref()
  server.on('close', () => {
    clearInterval(pulse)
    sockets.close()
  })
  sockets.on('connection', ws => {
    ws.alive = true
    ws.lastAction = Date.now()
    ws.on('pong', () => { ws.alive = true })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      const room = ws.room
      if (!room) return
      rooms.delete(room.code)
      for (const player of room.players) {
        player.room = null
        if (player !== ws) send(player, {type:'left'})
      }
    })
    let tokens = 40
    let last = Date.now()
    const error = message => send(ws, {type:'error', message})
    ws.on('message', (data, binary) => {
      const now = Date.now()
      tokens = Math.min(40, tokens + (now - last) * .02)
      last = now
      if (binary || --tokens < 0) return ws.close(1008, 'Invalid input or message rate')
      let m
      try { m = JSON.parse(data) } catch { return error('Invalid message.') }
      if (!m || typeof m.type !== 'string') return error('Invalid message.')
      ws.lastAction = now
      if (m.type === 'create' || m.type === 'join') {
        if (ws.room) return error('You are already in a room.')
        let code = typeof m.code === 'string' ? m.code.trim().toUpperCase() : ''
        if (m.type === 'create') {
          if (rooms.size >= 128) return error('All rooms are busy. Try again soon.')
          do {
            code = Array.from({length:5}, () => alphabet[randomInt(alphabet.length)]).join('')
          } while (rooms.has(code))
          rooms.set(code, {code, players:[], ready:new Set(), playing:false})
        }
        const room = rooms.get(code)
        if (!room) return error('Room not found. Check the code.')
        if (room.players.length === 2) return error('Both trucks in this room are taken.')
        ws.room = room
        room.players.push(ws)
        room.players.forEach((p, seat) => send(p, {type:'room',code,seat,count:room.players.length}))
        if (room.ready.size) send(ws, {type:'ready',count:room.ready.size})
        return
      }
      const room = ws.room
      if (!room) return
      const other = room.players.find(p => p !== ws)
      if (m.type === 'ready') {
        if (room.playing && !ws.done) return
        room.ready.add(ws)
        room.players.forEach(p => send(p, {type:'ready',count:room.ready.size}))
        if (room.ready.size === 2) {
          room.ready.clear()
          room.playing = true
          const seed = randomInt(1, 0x80000000)
          for (const p of room.players) {
            p.done = false
            p.lastState = 0
            p.drops = 0
            send(p, {type:'start',seed})
          }
        }
        return
      }
      // Trust each player's local physics in these unranked rooms. Relay only small,
      // bounded fields, and freeze every result until both players agree to a rematch.
      if (!room.playing || ws.done || !other) return
      if (m.type === 'state') {
        const {leg,progress,value,speed} = m
        if (!Number.isInteger(leg) || !valid(leg,0,2) || !valid(progress,0,1) ||
          !valid(value,0,99999) || !valid(speed,0,99) || now-ws.lastState < 150) return
        ws.lastState = now
        send(other, {type:'state',leg,progress,value,speed})
      } else if (m.type === 'drop' && finds.has(m.id) && ws.drops < 48) {
        ws.drops++
        send(other, {type:'drop',id:m.id})
      } else if (m.type === 'finish' && Number.isInteger(m.score) && valid(m.score,-9999999,9999999)) {
        ws.done = true
        send(other, {type:'finish',score:m.score})
        if (other.done) room.playing = false
      }
    })
  })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  makeServer().listen(Number(process.env.PORT || 8080))
}
