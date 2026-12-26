// The original twelve vehicle skills use indices 0..11.
export const magnet=12, piggyback=13, parachute=14, parcel=15
export const duelNames=['1등 자석','등짝 환승','강제 착륙','착불 반송']
export const previewSeeds=[150,69,1,7].map(i=>i*78291)
export const duelChance=.5
export const mountAt=2.4, kickAt=9.6, landAt=11.2
export interface RaceSkill {who:number;slot:number;start:number;skill:number;target:number}

// Choose from the people who already won a skill. Never give a runner a
// second skill, or put a passenger on top of another special vehicle.
export function pickDuel(events:RaceSkill[],positions:number[],rand:()=>number){
  if(rand()>=duelChance)return
  const order=positions.map((_,i)=>i).sort((a,b)=>positions[b]-positions[a])
  const leader=order[0]
  const carrier=(who:number)=>order.slice(0,order.indexOf(who)).reverse().find(i=>
    positions[i]-positions[who]<=18&&!events.some(e=>e.who===i))
  const kinds=[parachute,parcel]
  if(events.some(e=>e.who!==leader))kinds.push(magnet)
  if(events.some(e=>carrier(e.who)!==undefined))kinds.push(piggyback)
  const pick=<T>(items:T[])=>items[Math.floor(rand()*items.length)]
  const skill=pick(kinds)
  const actor=pick(events.filter(e=>skill===magnet?e.who!==leader:
    skill===piggyback?carrier(e.who)!==undefined:true))
  const nearest=order.filter(i=>i!==actor.who).sort((a,b)=>
    Math.abs(positions[a]-positions[actor.who])-Math.abs(positions[b]-positions[actor.who]))
  actor.skill=skill
  actor.target=skill===magnet?leader:skill===piggyback?carrier(actor.who)!:
    nearest.find(i=>!events.some(e=>e.who===i))??nearest[0]
  events.splice(events.indexOf(actor),1)
  events.unshift(actor)
}

// Apply both sides to the same simulation tick, before integrating distances.
export function applyDuel(e:RaceSkill,t:number,prev:number[],speeds:number[]){
  const a=e.who,b=e.target,age=Math.round((t-e.start)*1000)/1000
  const gap=prev[b]-prev[a]
  switch(e.skill){
    case magnet:
      if(age>=.8&&age<kickAt){
        speeds[b]*=.84
        speeds[a]+=gap>0?Math.min(3.6,1+gap*.14):.35
      }else if(age>=kickAt&&age<landAt)speeds[a]+=3.8
      break
    case piggyback:
      if(age<mountAt){
        // At contact the passenger's feet are just behind the carrier's shoulders.
        speeds[a]=speeds[b]+(gap-.24)/(mountAt-age)
      }else if(age<kickAt){
        speeds[b]*=.91
        speeds[a]=speeds[b]
      }else if(age<landAt){
        speeds[a]+=8
        if(age<kickAt+.85)speeds[b]*=.48
      }
      break
    case parachute:
      if(age>=1&&age<12)speeds[b]*=.77+.055*Math.sin(age*4)
      break
    case parcel:
      if(age>=1.3&&age<7)speeds[b]*=.84
      if(age>=kickAt&&age<kickAt+.85)speeds[b]=-6
      break
  }
}

export function duelCaption(skill:number,t:number){
  if(skill===magnet)return t<kickAt?'선두 감속 · 자력 견인':'자력 발사!'
  if(skill===piggyback)return t<mountAt?'등에 올라타기':t<kickAt?'무임승차 · 감속':'밟고 도약!'
  if(skill===parachute)return t<1?'낙하산 투척':t<12?'공기 저항 · 감속':'낙하산 분리!'
  return t<kickAt?'반송 준비 · 포장 중':'배송지로 반송!'
}
