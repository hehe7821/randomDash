// Local only. Run the game in its own process so client work isn't counted as server CPU/RSS.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { Worker, parentPort, workerData } from 'node:worker_threads'
import { io } from 'socket.io-client'
import { applyPatch } from '../src/room.ts'

const totalRooms = 25, capacity = 40
const workerCount = Number(process.env.LOAD_WORKERS ?? 5)
const host = '127.0.0.1'
const now = () => performance.now()
const round = n => Math.round(n * 10) / 10

if (process.argv.includes('--production')) {
  process.on('disconnect', () => process.exit())
  process.on('message', () => {
    const cpu = process.cpuUsage()
    process.send({
      time: now(), cpu: (cpu.user + cpu.system) / 1000,
      rss: process.memoryUsage().rss / 2 ** 20, peak: process.resourceUsage().maxRSS / 1024
    })
  })
  await import('../server.ts')
} else if (parentPort) {
  await runClients(workerData.port, totalRooms / workerCount, workerData.index)
} else {
  await run()
}

async function run() {
  assert.ok([1, 5].includes(workerCount), 'LOAD_WORKERS must be 1 or 5')
  const probe = createServer().listen(0, host)
  await once(probe, 'listening')
  const port = probe.address().port
  probe.close()
  await once(probe, 'close')
  const server = fork(new URL(import.meta.url), ['--production'], {
    execArgv: ['--import', 'tsx'], silent: true, windowsHide: true,
    env: { ...process.env, PORT: String(port), HOST: host }
  })
  server.stderr.pipe(process.stderr)
  const workers = []
  let previous
  async function report(phase, measurements = [], bytes = 0) {
    const reply = once(server, 'message', { signal: AbortSignal.timeout(5000) })
    server.send('stats')
    const [stat] = await reply
    const seconds = previous ? (stat.time - previous.time) / 1000 : 0
    const cpu = previous ? (stat.cpu - previous.cpu) / seconds / 10 : 0
    previous = stat
    measurements.sort((a,b) => a-b)
    const latency = measurements.length ? [0.5, 0.95, 0.99, 1].map(q =>
      round(measurements[Math.ceil(q * measurements.length) - 1])) : []
    console.log(phase, JSON.stringify({
      seconds: round(seconds), cpuPercentOfOneCore: round(cpu), rssMiB: round(stat.rss),
      peakMiB: round(stat.peak), receivedMB: round(bytes / 1e6),
      ...(measurements.length && { samples: measurements.length, p50_p95_p99_max_ms: latency })
    }))
  }
  try {
    await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) })
    await report('baseline')
    for (let index = 0; index < workerCount; index++) {
      workers.push(new Worker(new URL(import.meta.url), { workerData: { port, index } }))
    }
    // Release each phase together, especially the simultaneous vote and race start.
    for (;;) {
      const messages = await Promise.all(workers.map(async w => {
        const [data] = await once(w, 'message', { signal: AbortSignal.timeout(125000) })
        return data
      }))
      const phase = messages[0].phase
      assert.ok(messages.every(m => m.phase === phase && m.connected === totalRooms * capacity / workerCount))
      await report(phase, messages.flatMap(m => m.measurements), messages.reduce((sum,m) => sum + m.bytes, 0))
      if(phase.startsWith('vote'))console.log('Vote packets received:',messages.reduce((sum,m)=>sum+m.votePackets,0))
      if (phase === 'start') console.log('Minimum time to start (ms)', Math.min(...messages.map(m => m.margin)))
      if (phase === 'rematch') {
        console.log('Connected through rematch:', messages.reduce((sum,m) => sum + m.connected, 0), 'errors: 0')
        break
      }
      for (const worker of workers) worker.postMessage('continue')
    }
  } finally {
    server.kill()
    await Promise.all(workers.map(w => w.terminate()))
  }
}

async function runClients(port, rooms, index) {
  const clients = [], hosts = [], errors = []
  let bytes = 0, votePackets = 0
  function check() {
    if (errors.length) throw Error(`${errors.length} error(s), first: ${errors[0]}`)
  }
  async function report(phase, measurements = []) {
    check()
    parentPort.postMessage({
      phase, measurements, bytes, votePackets, connected: clients.filter(c => c.socket.connected).length,
      margin: phase === 'start' ? Math.min(...clients.map(c => c.margin)) : undefined
    })
    bytes = 0
    votePackets = 0
    await once(parentPort, 'message')
  }
  async function waitFor(condition, label) {
    const limit = now() + 30000
    while (!condition()) {
      check()
      if (now() > limit) throw Error('Timeout: ' + label)
      await sleep(10)
    }
  }
  async function join(roomIndex, seat) {
    const started = now()
    const socket = io('http://' + host + ':' + port, { forceNew: true, reconnection: false })
    const c = { socket, roomIndex, seat, profiles: new Set() }
    clients.push(c)
    socket.io.engine.on('data', data => { bytes += Buffer.byteLength(data) })
    socket.on('connect_error', err => errors.push(err.message))
    socket.on('disconnect', reason => errors.push(reason))
    socket.on('notice', msg => errors.push(msg))
    socket.on('profile', (id, rev, profile) => {
      if (profile.photo.length !== 20023 || rev !== 1) errors.push('profile mismatch')
      c.profiles.add(id)
    })
    socket.on('room', room => {
      if (c.room) errors.push('duplicate room snapshot')
      c.joinLatency = now() - started
      c.room = room
    })
    socket.on('patch', (code, patch) => {
      if (!c.room || c.room.code !== code) return errors.push('patch outside room')
      if (patch.votes) votePackets++
      const room = c.room = applyPatch(c.room, patch)
      if (c.vote && room.votes[socket.id]?.[0] === c.vote) {
        c.latency = now() - c.sent
        c.vote = null
      }
      if (room.race && !c.startLatency) {
        c.startLatency = now() - hosts[roomIndex].sent
        c.margin = room.race.start - Date.now()
      }
    })
    socket.on('connect', () => {
      socket.emit('clock', () => {})
      socket.emit('enter', seat ? hosts[roomIndex].room.code : '', '참가자' + seat)
    })
    await waitFor(() => c.room, 'join')
    socket.emit('clock', () => {})
    if (!seat) hosts[roomIndex] = c
    return c.joinLatency
  }
  async function vote(burst) {
    for (let i = 0; i < clients.length; i++) {
      if (!burst && i % rooms === 0) await sleep(125)
      const c = clients[i]
      c.vote = c.room.players[(c.seat + Number(burst)) % 4].id
      c.sent = now()
      c.socket.emit('change', 'vote', c.vote)
    }
    await waitFor(() => clients.every(c => c.room.people.every((person, seat) =>
      c.room.votes[person.id]?.[0] === c.room.players[(seat + Number(burst)) % 4].id)), 'votes')
    for (const c of clients) assert.deepEqual(c.room.votes, hosts[c.roomIndex].room.votes)
    await report(burst ? 'vote burst' : 'vote paced', clients.map(c => c.latency))
  }
  async function play() {
    const joins = []
    for (let seat = 0; seat < capacity; seat++) {
      const batch = Array.from({ length: rooms }, (_, i) => join(i, seat))
      joins.push(...await Promise.all(batch))
      await sleep(150)
    }
    await waitFor(() => clients.every(c => c.room.people.length === capacity &&
      c.socket.io.engine.transport.name === 'websocket'), 'full rooms and WebSocket upgrades')
    assert.equal(new Set(hosts.map(h => h.room.code)).size, rooms)
    for (const c of clients) assert.equal(c.room.code, hosts[c.roomIndex].room.code)
    await report('joined', joins)
    const photo = 'data:image/jpeg;base64,' + 'A'.repeat(20000)
    for (const h of hosts) {
      if ((index * rooms + h.roomIndex) % 2) h.socket.emit('change', 'track', '', 'desert')
      for (const p of h.room.players) h.socket.emit('change', 'profile', p.id, { name: '선수', photo }, 0)
    }
    await waitFor(() => clients.every(c => c.room.players.every(p => p.rev === 1 && c.profiles.has(p.id))), 'profiles')
    await report('profiles')
    await vote(false)
    await vote(true)
    for (const h of hosts) {
      h.sent = now()
      h.socket.emit('change', 'start', '')
    }
    await waitFor(() => clients.every(c => c.room.race), 'start')
    for (const c of clients) {
      assert.equal(c.room.race.voters.length, capacity)
      assert.equal(c.room.track, (index * rooms + c.roomIndex) % 2 ? 'desert' : 'coast')
      assert.deepEqual(c.room.race, hosts[c.roomIndex].room.race)
    }
    await report('start', clients.map(c => c.startLatency))
    const end = Math.max(...hosts.map(h => h.room.race.end))
    const probes = []
    while (Date.now() < end) {
      check()
      await sleep(Math.min(10000, end - Date.now()))
      await Promise.all(hosts.map(async h => {
        const sent = now()
        await h.socket.timeout(5000).emitWithAck('clock')
        probes.push(now() - sent)
      }))
    }
    await report('race clock', probes)
    for (const h of hosts) h.socket.emit('change', 'rematch', '', h.room.race.start)
    await waitFor(() => clients.every(c => !c.room.race && !Object.keys(c.room.votes).length), 'rematch')
    await report('rematch')
  }
  await play()
}
