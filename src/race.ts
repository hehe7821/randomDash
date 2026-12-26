import {applyDuel,pickDuel,type RaceSkill} from './duels.ts'
import {openingAt} from './opening.ts'

export interface Runner {id:string;color:string;active:boolean;rev:number}
export interface Profile {name:string;photo?:string}
export interface Member {id:string;nickname:string}
export const nicknameLimit=12
export const tracks={coast:'해안 서킷',desert:'황금 사막',glacier:'빙판 대참사',volcano:'화산 대탈출',jungle:'정글 대소동'}
export type Track=keyof typeof tracks
export const isTrack=(value:unknown):value is Track=>typeof value==='string'&&Object.hasOwn(tracks,value)
export const trackOptions={...tracks,random:'랜덤'}
export type TrackOption=keyof typeof trackOptions
export interface Room {
  code:string;host:string;creator:string;people:Member[];allowEdits:boolean;track:TrackOption
  players:Runner[];votes:Record<string,string[]>;heartLimit:number;top:number
  race:null|{seed:number;start:number;end:number;track:Track;voters:Member[]}
}
export const palette=['#ff6029','#2675ff','#b754eb','#57d73f','#f2b211','#00b9ad','#ff467b','#8059ff','#8b9bb3','#a45236','#127ec1','#e32935']
export const bossNames=['태양 대장','문어 대왕','침공 우주선']
export const attacks=['태양권 · 감속 & 결승선 +80m','먹물 슬로우','반중력 광선 · 뒤로 날리기']
export const bossStart=26
export const bossImpact=bossStart+2.15
export const initialGoal=900,extendedGoal=980
const slideStart=bossImpact+.85, slideDuration=2.35
function finishMotion(time:number,goal:number){
  const u=Math.max(0,Math.min(1,(time-slideStart)/slideDuration))
  const ease=u*u*(3-2*u)
  return {
    gate:initialGoal+(goal-initialGoal)*ease,
    gateShot:goal>initialGoal&&time>=slideStart-.32&&time<slideStart+slideDuration+.5
  }
}
export const attackSeconds=[2.35,2.7,1.05]
export const dt=1/20
export const skillTime=15
export const extraSkillChance=.25
export const stormSeconds=2.4,trapSeconds=1.35
export const terrain={
  mine:{name:'지뢰밭',seconds:.78,sound:'mine'},swamp:{name:'진흙 늪',seconds:1.6,sound:'swamp'},
  pad:{name:'가속 발판',seconds:1.8,sound:'pad'},storm:{name:'모래바람',seconds:stormSeconds,sound:'jump'},
  antlion:{name:'개미귀신',seconds:trapSeconds,sound:'blast'},
  slip:{name:'미끄러짐',seconds:1.45,sound:'jump'},avalanche:{name:'눈사태',seconds:1.85,sound:'blast'},
  crack:{name:'얼음 깨짐',seconds:1.15,sound:'mine'},penguin:{name:'펭귄 돌진',seconds:1.05,sound:'blast'},
  meteor:{name:'운석 낙하',seconds:1.05,sound:'mine'},eruption:{name:'화산 폭발',seconds:1.45,sound:'blast'},
  geyser:{name:'간헐천 슈퍼점프',seconds:1.85,sound:'pad'},
  gorilla:{name:'고릴라 추격',seconds:2.3,sound:'blast'},banana:{name:'바나나 껍질',seconds:1.2,sound:'jump'},
  vine:{name:'덩굴 이동',seconds:2.15,sound:'pad'},croc:{name:'악어',seconds:1.35,sound:'mine'}
} as const
export type Terrain=keyof typeof terrain
export const courseEvents:Record<Track,Terrain[]>={
  coast:['mine','swamp','pad'],desert:['antlion','storm','pad'],
  glacier:['slip','avalanche','crack','penguin'],
  volcano:['meteor','eruption','geyser'],jungle:['gorilla','banana','vine','croc']
}
export const bonus=(k:Terrain)=>k==='pad'||k==='geyser'||k==='vine'
export const avoidAction=(k:Terrain)=>k==='storm'?'버티기':k==='gorilla'?'따돌리기':k==='slip'?'균형 잡기':'점프'
export const dodgeChance=.5
export type Obstacle={kind:Terrain;who:number;distance:number;at:number;dodged:boolean}
export function rideHeight(kind:Terrain,age:number){
  const p=age/terrain[kind].seconds
  if(p<=0||p>=1)return 0
  return kind==='geyser'?5.6*4*p*(1-p):kind==='vine'?3.3*Math.sin(Math.PI*p):0
}
// Use course distance so even a runner changing pace lands beyond the far edge.
export function jumpHeight(h:Obstacle,distance:number){
  if(!h.dodged||avoidAction(h.kind)!=='점프')return 0
  const mine=h.kind!=='swamp'&&h.kind!=='croc'&&h.kind!=='crack'
  const p=(distance-h.distance+(mine?5:3))/(mine?10:18)
  return p<=0||p>=1?0:4*p*(1-p)*(mine?1.85:2.35)
}
export const laneX=(i:number,n:number)=>(i-(n-1)/2)*Math.min(3.1,19.8/(n-1))
export function simulate(seed:number,count:number,track:Track='coast'){
  function rand(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
  function draw(list:number[]){return list.splice(Math.floor(rand()*list.length),1)[0]}
  const indices=Array.from({length:count},(_,i)=>i)
  const attack=Math.floor(rand()*3)
  const choices=[...indices]
  const targets=Array.from({length:Math.ceil(count/3)},()=>draw(choices))
  const deck=Array.from({length:12},(_,i)=>i)
  const frames=[indices.map(()=>0)]
  const pace=indices.map(()=>15)
  const next=indices.map(()=>0)
  const finished=indices.map(()=>Infinity)
  const goal=attack===0?extendedGoal:initialGoal
  const impact=bossImpact

  // One guaranteed draw, then an independent roll for each remaining runner.
  const candidates=[...indices]
  const selected=[draw(candidates),...candidates.filter(()=>rand()<extraSkillChance)]
  const trigger=.678+rand()*.027
  const events:RaceSkill[]=selected.map((who,slot)=>({
    start:Infinity,skill:draw(deck),who,slot,target:-1
  }))
  // Keep late draws within the final stretch even in an unusually lucky field.
  const spacing=Math.min(1.95,4.5/Math.max(1,events.length-1))
  const shotTime=Math.min(4.15,skillTime/events.length)
  const hazards:Obstacle[]=[]
  const kinds=[...courseEvents[track]]
  const bases=kinds.length===4?[87,192,301,goal*.569]:[125,275,goal*.578]
  // The shared race seed makes each lane's roll identical for every spectator.
  for(const base of bases){
    const kind=kinds.splice(Math.floor(rand()*kinds.length),1)[0]
    const lanes=[...indices], distance=Math.round(base+rand()*(bases.length===4?19:42))
    const size=bonus(kind)?Math.min(count-1,1+Math.floor(rand()*Math.ceil(count/4))):count
    for(let i=0;i<size;i++)hazards.push({kind,who:draw(lanes),distance,at:Infinity,dodged:!bonus(kind)&&rand()<dodgeChance})
  }
  const byLane=indices.map(i=>hazards.filter(h=>h.who===i))
  let duel:RaceSkill|undefined
  for(let k=1;k<=1800;k++){
    const t=k*dt, prev=frames[k-1], avg=prev.reduce((a,v)=>a+v)/count
    if(events[0].start===Infinity&&Math.max(...prev)>=goal*trigger){
      events.sort((a,b)=>prev[b.who]-prev[a.who])
      pickDuel(events,prev,rand)
      if(events[0].target>=0)duel=events[0]
      events.forEach((e,i)=>{e.start=(k-1)*dt+i*spacing})
    }
    const from=(k-1)*dt
    const current=events.filter(e=>from>=e.start && from<e.start+skillTime)
    const velocities=indices.map(i=>{
      if(finished[i]!==Infinity)return 0
      if(t>=next[i]){
        next[i]=t+1+rand()*2
        pace[i]=10.8+rand()*8.4
      }
      const catchup=Math.max(-3.4,Math.min(3.4,(avg-prev[i])*(t<48?.145:.025)))
      let speed=pace[i]+catchup+(attack===0&&t>impact?1.9:0)
      if(current.some(ev=>i===ev.who&&ev.target<0)) speed+=1.4
      if(targets.includes(i)&&t>=impact&&t<impact+attackSeconds[attack]){
        if(attack===2)speed=-10
        else speed*=attack===0?.38:.24
      }
      for(const h of byLane[i]){
        if(prev[i]>=h.distance&&h.at===Infinity)h.at=t-dt
        const elapsed=t-h.at
        if(elapsed<0)continue
        if(h.kind==='swamp'){
          if(!h.dodged&&prev[i]<h.distance+12)speed*=.48
          continue
        }
        if(elapsed>=terrain[h.kind].seconds)continue
        if(h.dodged){
          if(h.kind==='slip'||h.kind==='gorilla')speed+=3
          continue
        }
        switch(h.kind){
          case 'mine': speed=-3;break
          case 'storm': speed*=.62;break
          case 'antlion': speed*=.18;break
          case 'pad': speed+=6;break
          case 'slip': speed*=.52;break
          case 'avalanche': speed*=.44;break
          case 'crack': speed*=.15;break
          case 'penguin': speed=elapsed<.46?-7:speed*.62;break
          case 'meteor': speed=elapsed<.55?-6:speed*.5;break
          case 'eruption': speed*=.3;break
          case 'geyser': speed+=8;break
          case 'gorilla': speed*=elapsed<1.05?1.12:.27;break
          case 'banana': speed*=.36;break
          case 'vine': speed+=5.8;break
          case 'croc': speed*=.24;break
        }
      }
      return speed
    })
    if(duel&&from>=duel.start&&from<duel.start+skillTime&&
       finished[duel.who]===Infinity&&finished[duel.target]===Infinity)
      applyDuel(duel,from,prev,velocities)
    frames.push(velocities.map((speed,i)=>{
      if(finished[i]!==Infinity)return Math.min(goal+8,prev[i]+dt*6)
      const d=prev[i]+speed*dt
      if(d>=goal) finished[i]=t-dt+(goal-prev[i])/speed
      return d
    }))
    if(finished.every(Number.isFinite))break
  }
  const order=[...indices].sort((a,b)=>finished[a]-finished[b])
  const duration=finished[order[count-1]]
  const rows=([...new Set(hazards.map(h=>h.kind))]).map(kind=>{
    const lanes=hazards.filter(h=>h.kind===kind).sort((a,b)=>a.at-b.at)
    return {kind,lanes,first:lanes[0],last:lanes[lanes.length-1]}
  })
  function frame(time:number){
    const s=Math.max(0,Math.min(frames.length-1.001,time/dt)),k=Math.floor(s)
    const speeds=indices.map(i=>(frames[k+1][i]-frames[k][i])/dt)
    const distances=indices.map(i=>frames[k][i]+speeds[i]*(s-k)*dt)
    const ranks=[...indices].sort((a,b)=>finished[a]<=time||finished[b]<=time?finished[a]-finished[b]:distances[b]-distances[a])
    const row=rows.find(r=>time>r.first.at-1.75&&time<r.last.at+Math.max(1.6,terrain[r.kind].seconds))
    const incident=row?.first
    const jumps=indices.map(i=>byLane[i].reduce((height,h)=>height+jumpHeight(h,distances[i]),0))
    const active=events.filter(e=>time>=e.start&&time<e.start+skillTime&&time<finished[e.who]&&(e.target<0||time<finished[e.target]))
    const age=time-events[0].start
    const interaction=duel&&active.includes(duel)?duel:undefined
    // Return for the payoff. Split the remaining coverage around that shot.
    const cut=duel?Math.min(3.7,10/Math.max(1,events.length-1)):shotTime
    const feature=duel?events[age<3.4||age>=8.7&&age<12.1?0:
      1+Math.floor((age-3.4-(age>=12.1?3.4:0))/cut)]:events[Math.floor(age/shotTime)]
    const spotlight=active.includes(feature)?feature:undefined
    return {opening:openingAt(time,count),speeds,distances,ranks,incident,row,jumps,goal:time<impact?initialGoal:goal,active,spotlight,
      interaction,...finishMotion(time,goal),
      boss:time>=bossStart&&time<bossStart+5}
  }
  return {track,duration,order,finished,attack,targets,frame,goal,events,hazards}
}
