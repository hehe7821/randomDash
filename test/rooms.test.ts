import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { io, type Socket } from 'socket.io-client'
import { simulate, isTrack, type Profile, type Room } from '../src/race.ts'
import { applyPatch, type RoomPatch } from '../src/room.ts'
import { openingSeconds } from '../src/opening.ts'
import { setTimeout as sleep } from 'node:timers/promises'

async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const address = probe.address()
  await new Promise<void>(resolve => probe.close(() => resolve()))
  assert.ok(address && typeof address !== 'string')
  return address.port
}

test('room lifecycle, ephemeral profiles and synchronized race', {timeout: 20_000}, async t => {
  const port = await freePort()
  const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts', '--production'], {
    env: {...process.env, HOST: '127.0.0.1', PORT: String(port)},
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  })
  const sockets: Socket[] = []
  t.after(async () => {
    for (const socket of sockets) socket.disconnect()
    if (server.exitCode === null && server.signalCode === null) {
      const stopped = once(server, 'exit')
      server.kill()
      await stopped
    }
  })
  await new Promise<void>((resolve, reject) => {
    server.stdout.once('data', () => resolve())
    server.once('error', reject)
    server.once('exit', code => reject(new Error('Server exited with code ' + code)))
  })

  async function connect() {
    const socket = io('http://127.0.0.1:' + port, {
      transports: ['websocket'], forceNew: true, reconnection: false,
    })
    sockets.push(socket)
    const profiles: [string, number, Profile][] = []
    const syncRequests: string[] = []
    const notices: string[] = []
    let room: Room | undefined
    const patches:RoomPatch[]=[]
    let snapshots=0
    socket.on('room', value => { room = value; snapshots++ })
    socket.on('patch',(code,patch:RoomPatch)=>{
      assert.ok(room)
      assert.equal(code,room.code)
      patches.push(patch)
      room=applyPatch(room,patch)
    })
    socket.on('profile', (id, rev, value) => profiles.push([id, rev, value]))
    socket.on('sync', id => syncRequests.push(id))
    socket.on('notice', msg => notices.push(msg))
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve)
      socket.once('connect_error', reject)
    })
    const clock = () => socket.timeout(2500).emitWithAck('clock') as Promise<number>
    return {
      socket, id: socket.id!, notices, profiles, syncRequests, clock, patches,
      get snapshots(){return snapshots},
      get room() { assert.ok(room); return room },
      // A clock reply is ordered after events sent earlier to this socket.
      // A second reply from each peer flushes its copy of those broadcasts.
      async send(event: string, ...args: unknown[]) {
        socket.emit(event, ...args)
        await clock()
        if(args[0]==='vote')await sleep(45)
        await Promise.all(sockets.filter(s => s !== socket && s.connected)
          .map(s => s.timeout(2500).emitWithAck('clock')))
      },
    }
  }

  const host = await connect(), guest = await connect(), outsider = await connect()
  await host.send('enter', '', '  번개  ')
  const {code, players} = host.room
  assert.match(code, /^[A-Z0-9]{6}$/)
  assert.equal(host.room.host, host.id)
  assert.equal(host.room.creator,'번개')
  assert.deepEqual(host.room.people, [{id:host.id,nickname:'번개'}])
  assert.equal(host.room.allowEdits,false)
  assert.equal(host.room.heartLimit,1)
  assert.equal(new Set(players.map(p => p.color)).size, players.length)
  await outsider.send('enter', 'invalid')
  assert.equal(outsider.notices.length, 1)
  await guest.send('enter', code, '번개')
  assert.deepEqual(host.room.people, [{id:host.id,nickname:'번개'},{id:guest.id,nickname:'번개 #2'}])
  assert.deepEqual(host.room, guest.room)
  assert.equal(host.snapshots,1)
  assert.deepEqual(host.patches,[{joined:{id:guest.id,nickname:'번개 #2'}}])
  assert.deepEqual(host.syncRequests, [guest.id])
  const [first, second, third] = players
  const before = host.room
  for (const op of ['remove', 'toggle', 'top', 'start']) {
    await guest.send('change', op, first.id, 0)
    assert.deepEqual(host.room, before)
  }
  await guest.send('change','allowEdits','',true)
  await guest.send('change','heartLimit','',3)
  await guest.send('change','profile',first.id,{name:'변경'},0)
  await guest.send('change','profile','',{name:'추가'},0)
  assert.deepEqual(host.room,before)
  assert.deepEqual(host.profiles,[])
  // Three fast toggles use the pending ballot, but send only the final selection.
  const count=host.patches.length
  const received=new Promise<void>(resolve=>host.socket.once('patch',()=>resolve()))
  guest.socket.emit('change','vote',first.id)
  guest.socket.emit('change','vote',first.id)
  guest.socket.emit('change','vote',first.id)
  await received
  await guest.clock()
  assert.deepEqual(host.patches.slice(count),[{votes:{[guest.id]:[first.id]}}])
  assert.equal(host.snapshots,1)
  assert.deepEqual(host.room.votes[guest.id], [first.id])
  await guest.send('change', 'vote', second.id)
  assert.deepEqual(host.room.votes, {[guest.id]: [second.id]})
  await guest.send('change', 'vote', second.id)
  assert.deepEqual(host.room.votes, {})
  await guest.send('change', 'vote', first.id)
  await host.send('change', 'toggle', first.id)
  assert.deepEqual(guest.room.votes, {})
  await guest.send('change', 'vote', first.id)
  assert.deepEqual(guest.room.votes, {})
  await host.send('change', 'toggle', first.id)
  await host.send('change', 'top', '', 2)
  assert.equal(guest.room.top, 2)
  for(const invalid of [0,5,1.5,'2']){
    await host.send('change','heartLimit','',invalid)
    assert.equal(guest.room.heartLimit,1)
  }
  await host.send('change','heartLimit','',2)
  assert.equal(guest.room.heartLimit,2)
  await guest.send('change','vote',first.id)
  await guest.send('change','vote',second.id)
  await guest.send('change','vote',third.id)
  assert.match(guest.notices.pop()!,/하트/)
  assert.deepEqual(host.room.votes[guest.id],[first.id,second.id])
  await guest.send('change','vote',first.id)
  await guest.send('change','vote',third.id)
  await host.send('change','heartLimit','',1)
  assert.deepEqual(guest.room.votes[guest.id],[third.id])
  await guest.send('change','vote',third.id)
  await host.send('change','allowEdits','',true)
  assert.equal(guest.room.allowEdits,true)
  await guest.send('change','heartLimit','',4)
  await guest.send('change','start')
  assert.equal(host.room.heartLimit,1)
  assert.equal(host.room.race,null)

  const photo = {name:'초고속 토끼', photo:'data:image/jpeg;base64,/9j/2Q=='}
  await guest.send('change', 'profile', first.id, photo, 0)
  assert.deepEqual(host.profiles, [[first.id, 1, photo]])
  assert.deepEqual(guest.profiles, host.profiles)
  assert.equal(host.room.players[0].rev, 1)
  assert.equal(JSON.stringify(host.room).includes(photo.name), false)
  assert.equal(JSON.stringify(host.room).includes(photo.photo), false)
  assert.deepEqual(outsider.profiles, [])
  await guest.send('change', 'profile', first.id, {name:'stale'}, 0)
  assert.equal(guest.notices.length, 1)
  assert.equal(host.profiles.length, 1)
  await guest.send('change', 'profile', '', {name:'다람쥐'}, 0)
  const proposed = host.room.players.at(-1)!
  assert.equal(proposed.active, true)
  await guest.send('change', 'toggle', proposed.id)
  assert.equal(host.room.players.at(-1)!.active,false)
  await guest.send('change', 'remove', proposed.id)
  assert.equal(guest.room.players.length, players.length)
  await host.send('change','allowEdits','',false)
  await guest.send('change','profile',first.id,{name:'잠김'},1)
  assert.equal(host.room.players[0].rev,1)
  await guest.send('change', 'vote', second.id)
  await host.send('change', 'vote', first.id)
  const migrated = new Promise<void>(resolve => guest.socket.once('patch', () => resolve()))
  host.socket.disconnect()
  await migrated
  assert.equal(guest.room.host, guest.id)
  assert.equal(guest.room.creator,'번개')
  assert.deepEqual(guest.room.people, [{id:guest.id,nickname:'번개 #2'}])
  assert.deepEqual(guest.room.votes, {[guest.id]: [second.id]})

  for (const p of players.slice(1)) await guest.send('change', 'toggle', p.id)
  await guest.send('change', 'start')
  assert.equal(guest.room.race, null)
  assert.equal(guest.notices.length, 2)
  await guest.send('change', 'toggle', second.id)
  await guest.send('change', 'top', '', 0)
  await guest.send('change', 'vote', first.id)
  await spectatorCancelCheck()
  async function spectatorCancelCheck(){
    const other=await connect()
    await other.send('enter',code,'임시 참가자')
    await other.send('change','vote',second.id)
    // A vote immediately before start must be in the frozen results.
    guest.socket.emit('change','vote',second.id)
    await guest.send('change','start')
    const race=guest.room.race!
    assert.deepEqual(race.voters.map(v=>v.id),[guest.id,other.id])
    assert.deepEqual(guest.room.votes[guest.id],[second.id])
    assert.deepEqual(guest.room,other.room)
    await other.send('change','cancel','',race.start)
    await other.send('change','finish','',race.start)
    await guest.send('change','cancel','',race.start-1)
    assert.deepEqual(guest.room.race,race)
    await other.send('leave')
    await guest.send('change','cancel','',race.start)
    assert.equal(guest.room.race,null)
    assert.equal(guest.room.players[0].rev,1)
    assert.deepEqual(guest.room.votes,{[guest.id]:[second.id]})
    await guest.send('change','vote',first.id)
  }
  const now = await guest.clock()
  await guest.send('change', 'start')
  const started: Room = guest.room
  assert.equal(started.top, 0)
  assert.ok(started.race)
  assert.deepEqual(started.race.voters,[{id:guest.id,nickname:'번개 #2'}])
  const {start, end, seed} = started.race
  assert.ok(start >= now+openingSeconds(2)*1000)
  const race = simulate(seed, 2)
  assert.ok(end >= start + race.duration * 1000)
  assert.ok(end < start + race.duration * 1000 + 5000)
  await guest.send('change', 'reset')
  await guest.send('change', 'toggle', first.id)
  await guest.send('change', 'vote', second.id)
  await guest.send('change', 'profile', first.id, {name:'late change'}, 1)
  assert.deepEqual(guest.room, started)

  const spectator = await connect()
  await spectator.send('enter', code)
  assert.match(spectator.room.people[1].nickname,/^게스트\d{4}$/)
  assert.deepEqual(spectator.room.race, started.race)
  assert.equal(spectator.room.creator,'번개')
  assert.deepEqual(spectator.room, guest.room)
  assert.equal(guest.syncRequests.at(-1),spectator.id)
  assert.deepEqual(spectator.profiles, [])
  await spectator.send('sync', guest.id, first.id, 1, photo)
  assert.equal(guest.profiles.length, 2)
  await guest.send('sync', spectator.id, first.id, 0, photo)
  assert.deepEqual(spectator.profiles, [])
  await guest.send('sync', outsider.id, first.id, 1, photo)
  assert.deepEqual(outsider.profiles, [])
  await guest.send('sync', spectator.id, first.id, 1, photo)
  assert.deepEqual(spectator.profiles, [[first.id, 1, photo]])
  await guest.send('leave')
  assert.equal(spectator.room.host, spectator.id)
  assert.deepEqual(spectator.room.race, started.race)
  assert.deepEqual(spectator.room.votes[guest.id],[first.id])
  assert.ok(!spectator.room.people.some(m=>m.id===guest.id))
  await spectator.send('change','finish','',start)
  assert.ok(spectator.room.race!.end<=await spectator.clock())
  assert.equal(spectator.room.race!.seed,seed)
  assert.deepEqual(spectator.room.race!.voters,started.race.voters)
  await spectator.send('leave')
  await outsider.send('enter', code)
  assert.equal(outsider.notices.length, 2)

  await outsider.send('enter', '')
  assert.equal(outsider.room.creator,outsider.room.people[0].nickname)
  await outsider.send('change', 'profile', '', {name:'invalid revision'}, 3)
  await outsider.send('change', 'top', '', 0)
  assert.equal(outsider.room.players.length, players.length)

  // Return together with the same roster and rules, then start a fresh round.
  await spectator.send('enter',outsider.room.code,'재경기 참가자')
  assert.equal(spectator.room.track,'coast')
  await spectator.send('change','track','','desert')
  await outsider.send('change','track','','unknown')
  assert.equal(outsider.room.track,'coast')
  for(const track of ['glacier','volcano','jungle'] as const){
    await outsider.send('change','track','',track)
    assert.equal(spectator.room.track,track)
    await outsider.send('change','track','','toString')
    assert.equal(outsider.room.track,track)
    await outsider.send('change','start')
    const round:NonNullable<Room['race']>=spectator.room.race!
    assert.equal(round.track,track)
    assert.equal(round.end-round.start,Math.ceil(simulate(round.seed,4,track).duration*1000)+1500)
    await outsider.send('change','cancel','',round.start)
    assert.equal(spectator.room.track,track)
  }
  await outsider.send('change','track','','desert')
  assert.equal(spectator.room.track,'desert')
  const runner=outsider.room.players[0]
  await outsider.send('change','allowEdits','',true)
  await outsider.send('change','heartLimit','',2)
  await spectator.send('change','profile',runner.id,photo,0)
  await spectator.send('change','toggle',outsider.room.players[3].id)
  const lobby=outsider.room
  await spectator.send('change','vote',runner.id)
  await outsider.send('change','start')
  const round=outsider.room.race!
  assert.equal(round.end-round.start,Math.ceil(simulate(round.seed,3,'desert').duration*1000)+1500)
  await outsider.send('change','track','','coast')
  assert.equal(spectator.room.track,'desert')
  await outsider.send('change','rematch','',round.start)
  assert.deepEqual(outsider.room.race,round)
  await outsider.send('change','finish','',round.start)
  await spectator.send('change','rematch','',round.start)
  await outsider.send('change','rematch','',round.start-1)
  assert.ok(outsider.room.race)
  await outsider.send('change','rematch','',round.start)
  assert.deepEqual(outsider.room,lobby)
  assert.equal(outsider.snapshots,1)
  assert.equal(spectator.snapshots,2)
  assert.deepEqual(spectator.room,lobby)
  assert.equal(lobby.track,'desert')
  await outsider.send('change','track','','coast')
  assert.equal(spectator.room.track,'coast')
  await spectator.send('change','vote',runner.id)
  await outsider.send('change','start')
  assert.deepEqual(spectator.room.race?.voters,[{id:spectator.id,nickname:'재경기 참가자'}])
  assert.deepEqual(spectator.room.players,lobby.players)
  await outsider.send('change','finish','',outsider.room.race!.start)
  await outsider.send('change','reset')
  assert.equal(spectator.room.race,null)
  assert.ok(!spectator.room.players.some(p=>p.id===runner.id))

  await spectator.send('change','track','','random')
  assert.equal(outsider.room.track,'coast')
  await outsider.send('change','track','','random')
  for(let i=0;i<2;i++){
    await outsider.send('change','start')
    const draw:NonNullable<Room['race']>=outsider.room.race!
    assert.ok(isTrack(draw.track))
    assert.deepEqual(spectator.room.race,draw)
    assert.equal(draw.end-draw.start,Math.ceil(simulate(draw.seed,4,draw.track).duration*1000)+1500)
    const late=await connect()
    await late.send('enter',outsider.room.code)
    assert.deepEqual(late.room.race,draw)
    await late.send('leave')
    await outsider.send('change','finish','',draw.start)
    await outsider.send('change','rematch','',draw.start)
    assert.equal(spectator.room.track,'random')
    assert.equal(spectator.room.race,null)
  }
})
