import express from 'express'
import {createServer} from 'node:http'
import {existsSync} from 'node:fs'
import {randomInt,randomUUID} from 'node:crypto'
import {Server} from 'socket.io'
import {simulate,palette,nicknameLimit,isTrack,tracks,type Track,type Room,type Profile,type Runner} from './src/race.ts'
import {applyPatch,type RoomPatch} from './src/room.ts'
import {openingSeconds} from './src/opening.ts'

const app=express(),server=createServer(app)
const io=new Server(server,{maxHttpBufferSize:120000})
const rooms=new Map<string,Room>()
const courses=Object.keys(tracks) as Track[]
const alphabet='ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const newCode=()=>Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
function memberName(room:Room,base:string){
  let name=base
  const taken=new Set([...room.people,...room.race?.voters??[]].map(p=>p.nickname))
  for(let i=2;taken.has(name);i++)name=base+' #'+i
  return name
}
function racer(players:Runner[]){
  const colors=palette.filter(c=>!players.some(p=>c===p.color))
  return {id:randomUUID(),color:colors[randomInt(colors.length)],active:true,rev:0}
}
function defaultPlayers(){
  const players:Runner[]=[]
  while(players.length<4)players.push(racer(players))
  return players
}
const pending=new Map<Room,{votes:Room['votes'],timer:NodeJS.Timeout}>()
function queueVote(r:Room,id:string,picks:string[]){
  let batch=pending.get(r)
  if(!batch){
    batch={votes:{},timer:setTimeout(()=>publish(r,{}),20)}
    pending.set(r,batch)
  }
  batch.votes[id]=picks
}
function takeVotes(r:Room){
  const batch=pending.get(r)
  if(!batch)return
  clearTimeout(batch.timer)
  pending.delete(r)
  return batch.votes
}
function publish(r:Room,patch:RoomPatch){
  // A start, edit or new arrival must also see ballots from the current window.
  const votes=takeVotes(r)
  if(votes)patch.votes=votes
  Object.assign(r,applyPatch(r,patch))
  io.to(r.code).emit('patch',r.code,patch)
}
function reset(r:Room){
  publish(r,{players:defaultPlayers(),clearVotes:true,race:null,top:1})
}
function scheduleReset(r:Room){
  const round=r.race!
  const timeout=setTimeout(()=>{
    if(rooms.get(r.code)===r&&r.race===round)reset(r)
  },round.end-Date.now()+180000)
  timeout.unref()
}
function valid(p:Profile){
  return typeof p?.name==='string'&&p.name.trim().length>0&&p.name.length<=16&&
    (p.photo===undefined||typeof p.photo==='string'&&p.photo.length<100000&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(p.photo))
}
io.on('connection',s=>{
  let current:Room|undefined
  const error=(msg:string)=>s.emit('notice',msg)
  function leave(){
    const r=current
    if(!r)return
    current=undefined
    s.leave(r.code)
    if(r.people.length===1){takeVotes(r);rooms.delete(r.code);return}
    publish(r,{left:s.id})
  }
  s.on('leave',leave)
  s.on('disconnect',leave)
  s.on('clock',cb=>{if(typeof cb==='function')cb(Date.now())})
  s.on('enter',(code:unknown,nickname:unknown='')=>{
    if(current||typeof code!=='string')return
    if(typeof nickname!=='string'||nickname.length>nicknameLimit)return error('닉네임은 '+nicknameLimit+'자까지 입력해 주세요.')
    const requested=nickname.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').replace(/\s+/g,' ').trim()||'게스트'+randomInt(1000,10000)
    let r=rooms.get(code)
    if(!code){
      do{code=newCode()}while(rooms.has(code as string))
      r={code:code as string,people:[],allowEdits:false,track:'coast',host:s.id,creator:requested,players:defaultPlayers(),top:1,votes:{},heartLimit:1,race:null}
      rooms.set(r.code,r)
    }
    if(!r)return error('방 코드를 다시 확인해 주세요.')
    if(r.people.length>=40)return error('방이 가득 찼어요.')
    if(r.race&&Date.now()>r.race.end)return error('이미 끝난 경기예요.')
    current=r
    publish(r,{joined:{id:s.id,nickname:memberName(r,requested)}})
    s.join(r.code)
    s.emit('room',r)
    if(s.id!==r.host)io.to(r.host).emit('sync',s.id)
  })
  // Racer names and photos stay on peers. Member nicknames last until they leave.
  s.on('sync',(to:string,id:string,rev:number,data:Profile)=>{
    const r=current
    if(r&&r.host===s.id&&r.people.some(m=>m.id===to)&&r.players.some(p=>p.id===id&&p.rev===rev)&&valid(data))
      io.to(to).emit('profile',id,rev,data)
  })
  s.on('change',(op:string,id:string,value:unknown,rev:number)=>{
    const r=current
    if(!r)return
    const host=r.host===s.id
    if(r.race){
      if(host&&value===r.race.start&&Date.now()<r.race.end){
        if(op==='finish'){
          // Reveal the same seeded finish order to everyone, regardless of live rank.
          publish(r,{finish:Date.now()})
          scheduleReset(r)
        }else if(op==='cancel'){
          publish(r,{race:null})
        }
        return
      }
      if(host&&Date.now()>=r.race.end){
        if(op==='rematch'&&value===r.race.start){
          // Preserve runner IDs and revisions so peers can reuse their local profiles.
          publish(r,{race:null,clearVotes:true})
        }else if(op==='reset')reset(r)
      }
      return
    }
    const canEdit=host||r.allowEdits
    let p=r.players.find(v=>v.id===id)
    if(op==='vote'&&p?.active){
      const picks=pending.get(r)?.votes[s.id]??r.votes[s.id]??[]
      if(picks.includes(id))queueVote(r,s.id,picks.filter(v=>v!==id))
      else if(r.heartLimit===1)queueVote(r,s.id,[id])
      else if(picks.length<r.heartLimit)queueVote(r,s.id,[...picks,id])
      else return error('하트를 모두 썼어요. 다른 하트를 취소하고 다시 눌러 주세요.')
    }else if(canEdit&&op==='profile'&&valid(value as Profile)){
      if(!id){
        if(rev!==0)return error('새 선수 정보를 다시 확인해 주세요.')
        if(r.players.length>=12)return error('선수는 12명까지 등록할 수 있어요.')
        p=racer(r.players)
      }
      if(!p||rev!==p.rev)return error('다른 사람이 먼저 수정했어요. 다시 확인해 주세요.')
      io.to(r.code).emit('profile',p.id,p.rev+1,value)
      publish(r,{player:{...p,rev:p.rev+1}})
    }else if(canEdit&&op==='remove'&&p)publish(r,{removed:p.id})
    else if(canEdit&&op==='toggle'&&p)publish(r,{player:{...p,active:!p.active}})
    else if(host){
      if(op==='allowEdits'&&typeof value==='boolean')publish(r,{allowEdits:value})
      else if(op==='track'&&(value==='random'||isTrack(value)))publish(r,{track:value})
      else if(op==='heartLimit'&&typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=r.players.filter(p=>p.active).length)publish(r,{heartLimit:value})
      else if(op==='top'&&typeof value==='number'&&Number.isInteger(value)&&value>=0)publish(r,{top:value})
      else if(op==='start'){
        const n=r.players.filter(p=>p.active).length
        if(n<2)return error('출전 선수를 2명 이상 골라 주세요.')
        const seed=randomInt(2**32),start=Date.now()+Math.round(openingSeconds(n)*1000)
        const track=r.track==='random'?courses[randomInt(courses.length)]:r.track
        publish(r,{race:{seed,start,track,end:start+Math.ceil(simulate(seed,n,track).duration*1000)+1500}})
        scheduleReset(r)
      }else return
    }else return
  })
})
if(process.argv.includes('--production')){
  const split=existsSync('dist/game/index.html')
  if(!split)app.use('/assets',express.static('dist/assets',{maxAge:'1y',immutable:true}))
  app.use(express.static(split?'dist/game':'dist'))
}
else {
 const {createServer:createVite}=await import('vite')
 const vite=await createVite({server:{middlewareMode:true,hmr:{server}},appType:'spa'})
 app.use(vite.middlewares)
}
const port=Number(process.env.PORT||5173)
server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('Random Dash http://localhost:'+port))
