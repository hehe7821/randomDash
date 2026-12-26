import express from 'express'
import {createServer} from 'node:http'
import {randomInt,randomUUID} from 'node:crypto'
import {Server} from 'socket.io'
import {simulate,palette,nicknameLimit,type Room,type Profile} from './src/race.ts'

const app=express(),server=createServer(app)
const io=new Server(server,{maxHttpBufferSize:120000})
const rooms=new Map<string,Room>()
const alphabet='ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const newCode=()=>Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
function memberName(room:Room,requested:string){
  const base=requested||'게스트'+randomInt(1000,10000)
  let name=base
  const taken=new Set([...room.people,...room.race?.voters??[]].map(p=>p.nickname))
  for(let i=2;taken.has(name);i++)name=base+' #'+i
  return name
}
function racer(r:Room,active=true){
  const colors=palette.filter(c=>!r.players.some(p=>c===p.color))
  return {id:randomUUID(),color:colors[randomInt(colors.length)],active,rev:0}
}
function broadcast(r:Room){
  const active=r.players.filter(p=>p.active)
  r.top=Math.min(r.top,Math.max(1,active.length-1))
  r.heartLimit=Math.max(1,Math.min(r.heartLimit,active.length))
  for(const [id,votes] of Object.entries(r.votes)){
    const keep=votes.filter(v=>active.some(p=>p.id===v)).slice(-r.heartLimit)
    if(keep.length)r.votes[id]=keep
    else delete r.votes[id]
  }
  io.to(r.code).emit('room',r)
}
function reset(r:Room){
  r.players=[]
  for(let i=0;i<4;i++)r.players.push(racer(r))
  r.votes={}; r.race=null; r.top=1
}
function scheduleReset(r:Room){
  const round=r.race!
  const timeout=setTimeout(()=>{
    if(rooms.get(r.code)===r&&r.race===round){reset(r);broadcast(r)}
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
    r.people=r.people.filter(x=>x.id!==s.id)
    if(!r.race)delete r.votes[s.id]
    if(!r.people.length){rooms.delete(r.code);return}
    if(s.id===r.host)r.host=r.people[0].id
    broadcast(r)
  }
  s.on('leave',leave)
  s.on('disconnect',leave)
  s.on('clock',cb=>{if(typeof cb==='function')cb(Date.now())})
  s.on('enter',(code:unknown,nickname:unknown='')=>{
    if(current||typeof code!=='string')return
    if(typeof nickname!=='string'||nickname.length>nicknameLimit)return error('닉네임은 '+nicknameLimit+'자까지 입력해 주세요.')
    const requested=nickname.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').replace(/\s+/g,' ').trim()
    let r=rooms.get(code)
    if(!code){
      do{code=newCode()}while(rooms.has(code as string))
      r={code:code as string,people:[],allowEdits:false,track:'coast',host:s.id,players:[],top:1,votes:{},heartLimit:1,race:null}
      reset(r);rooms.set(r.code,r)
    }
    if(!r)return error('방 코드를 다시 확인해 주세요.')
    if(r.people.length>=40)return error('방이 가득 찼어요.')
    if(r.race&&Date.now()>r.race.end)return error('이미 끝난 경기예요.')
    current=r
    r.people.push({id:s.id,nickname:memberName(r,requested)});s.join(r.code)
    broadcast(r)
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
          r.race={...r.race,end:Date.now()}
          scheduleReset(r)
          broadcast(r)
        }else if(op==='cancel'){
          r.race=null
          for(const id of Object.keys(r.votes))if(!r.people.some(m=>m.id===id))delete r.votes[id]
          broadcast(r)
        }
        return
      }
      if(host&&Date.now()>=r.race.end){
        if(op==='rematch'&&value===r.race.start){
          // Preserve runner IDs and revisions so peers can reuse their local profiles.
          r.race=null
          r.votes={}
        }else if(op==='reset')reset(r)
        else return
        broadcast(r)
      }
      return
    }
    const canEdit=host||r.allowEdits
    let p=r.players.find(v=>v.id===id)
    if(op==='vote'&&p?.active){
      const picks=r.votes[s.id]??[]
      if(picks.includes(id))r.votes[s.id]=picks.filter(v=>v!==id)
      else if(r.heartLimit===1)r.votes[s.id]=[id]
      else if(picks.length<r.heartLimit)r.votes[s.id]=[...picks,id]
      else return error('하트를 모두 썼어요. 다른 하트를 취소하고 다시 눌러 주세요.')
    }else if(canEdit&&op==='profile'&&valid(value as Profile)){
      if(!id){
        if(rev!==0)return error('새 선수 정보를 다시 확인해 주세요.')
        if(r.players.length>=12)return error('선수는 12명까지 등록할 수 있어요.')
        p=racer(r);r.players.push(p)
      }
      if(!p||rev!==p.rev)return error('다른 사람이 먼저 수정했어요. 다시 확인해 주세요.')
      p.rev++
      io.to(r.code).emit('profile',p.id,p.rev,value)
    }else if(canEdit&&op==='remove'&&p)r.players=r.players.filter(v=>v!==p)
    else if(canEdit&&op==='toggle'&&p)p.active=!p.active
    else if(host){
      if(op==='allowEdits'&&typeof value==='boolean')r.allowEdits=value
      else if(op==='track'&&(value==='coast'||value==='desert'))r.track=value
      else if(op==='heartLimit'&&typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=r.players.filter(p=>p.active).length)r.heartLimit=value
      else if(op==='top'&&typeof value==='number'&&Number.isInteger(value)&&value>=0)r.top=value
      else if(op==='start'){
        const n=r.players.filter(p=>p.active).length
        if(n<2)return error('출전 선수를 2명 이상 골라 주세요.')
        const seed=randomInt(2**32),start=Date.now()+4500
        const voters=r.people.filter(m=>r.votes[m.id]?.length)
        r.race={seed,start,end:start+Math.ceil(simulate(seed,n,r.track).duration*1000)+1500,voters}
        scheduleReset(r)
      }else return
    }else return
    broadcast(r)
  })
})
if(process.argv.includes('--production'))app.use(express.static('dist'))
else {
 const {createServer:createVite}=await import('vite')
 const vite=await createVite({server:{middlewareMode:true,hmr:{server}},appType:'spa'})
 app.use(vite.middlewares)
}
const port=Number(process.env.PORT||5173)
server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('Random Dash http://localhost:'+port))
