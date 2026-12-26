import type {Member, Room, Runner} from './race.ts'

type Round = NonNullable<Room['race']>
export type RoomPatch = Partial<Pick<Room,'track'|'allowEdits'|'heartLimit'|'top'|'players'>> & {
  joined?:Member
  left?:string
  player?:Runner
  removed?:string
  votes?:Room['votes'] // Only changed voters. An empty list retracts a ballot.
  clearVotes?:boolean
  race?:Omit<Round,'voters'> | null
  finish?:number
}

// Socket.IO delivers patches in order. Run the same rules on both ends so
// changes such as lowering the heart limit don't need a new copy of every vote.
export function applyPatch(room:Room,patch:RoomPatch):Room {
  const {joined,left,player,removed,votes,clearVotes,race,finish,...settings}=patch
  const next={...room,...settings}
  if(joined)next.people=[...room.people,joined]
  if(left){
    next.people=room.people.filter(m=>m.id!==left)
    if(left===room.host)next.host=next.people[0].id
  }
  if(player){
    const existing=room.players.some(p=>p.id===player.id)
    next.players=existing?room.players.map(p=>p.id===player.id?player:p):[...room.players,player]
  }
  if(removed)next.players=room.players.filter(p=>p.id!==removed)
  if(clearVotes)next.votes={}
  else if(votes){
    next.votes={...room.votes}
    for(const [id,picks] of Object.entries(votes)){
      if(picks.length)next.votes[id]=picks
      else delete next.votes[id]
    }
  }
  if(next.players!==room.players || next.heartLimit!==room.heartLimit ||
     (left&&!room.race) || race===null){
    const active=new Set(next.players.filter(p=>p.active).map(p=>p.id))
    next.heartLimit=Math.min(next.heartLimit,Math.max(1,active.size))
    const present=new Set(next.people.map(m=>m.id))
    const ballots:Room['votes']={}
    for(const [id,picks] of Object.entries(next.votes)){
      if(!present.has(id))continue
      const keep=picks.filter(id=>active.has(id)).slice(-next.heartLimit)
      if(keep.length)ballots[id]=keep
    }
    next.votes=ballots
  }
  if(next.players!==room.players || patch.top!==undefined){
    next.top=Math.min(next.top,Math.max(1,next.players.filter(p=>p.active).length-1))
  }
  // Freeze nicknames before anyone leaves. Late joiners get this in the snapshot.
  if(race!==undefined)next.race=race && {...race,voters:next.people.filter(m=>next.votes[m.id]?.length)}
  if(finish!==undefined && room.race)next.race={...room.race,end:finish}
  return next
}
