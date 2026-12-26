import {test} from 'node:test'
import assert from 'node:assert/strict'
import {simulate,skillTime,jumpHeight,dodgeChance,bossImpact} from '../src/race.ts'
import {magnet,piggyback,parachute,parcel,kickAt,applyDuel,duelChance,previewSeeds} from '../src/duels.ts'
test('desert wind and antlion events are shared, with independent avoidance rolls',()=>{
 let seconds=0
 const orders=new Set<string>()
 const dodges={antlion:0,storm:0}
 let runners=0
 for(let seed=1;seed<=300;seed++){
   const n=2+seed%11
   const race=simulate(seed*78291,n,'desert')
   const peer=simulate(seed*78291,n,'desert')
   assert.deepEqual(race.hazards,peer.hazards)
   assert.deepEqual(race.finished,peer.finished)
   assert.equal(race.track,'desert')
   assert.ok(Number.isFinite(race.duration))
   seconds+=race.duration
   runners+=n
   const kinds=[...new Set(race.hazards.map(h=>h.kind))]
   orders.add(kinds.join())
   assert.deepEqual(kinds.sort(),['antlion','pad','storm'])
   for(const kind of ['antlion','storm'] as const){
     const lanes=race.hazards.filter(h=>h.kind===kind)
     assert.equal(new Set(lanes.map(h=>h.who)).size,n)
     assert.equal(new Set(lanes.map(h=>h.distance)).size,1)
     for(const h of lanes){
       assert.ok(Number.isFinite(h.at))
       const f=race.frame(h.at+.15)
       if(h.dodged)dodges[kind]++
       if(kind==='antlion'&&h.dodged)assert.ok(f.jumps[h.who]>.7)
       else assert.equal(f.jumps[h.who],0)
       if(!h.dodged)assert.ok(f.speeds[h.who]<(kind==='storm'?15.4:4.6))
     }
   }
 }
 assert.equal(orders.size,6)
 for(const count of Object.values(dodges))assert.ok(Math.abs(count/runners-.5)<.04)
 console.log({desertSeconds:seconds/300,runners,dodges})
 assert.ok(seconds/300>=55&&seconds/300<=65)
})
test('each preview reproduces a full interaction with both runners on the track',()=>{
  for(const [i,seed] of previewSeeds.entries()){
    const race=simulate(seed,4)
    const event=race.events[0]
    assert.equal(event.skill,i+magnet)
    assert.equal(race.frame(event.start+skillTime-.01).interaction,event)
  }
})
test('reproducible races, one boss, 15 second skill vs unassisted section gains',()=>{
 let normal=0,total=0,time=0,min=100,max=0,extra=0,rolls=0,first=0
 const counts=Array.from({length:13},()=>new Set<number>())
 const bosses=new Set(),skills=new Set()
 let attempts=0,dodges=0,duels=0
 for(let seed=1;seed<=600;seed++){
   const n=2+seed%11
   const r=simulate(seed*78291,n)
   if(seed<10)assert.deepEqual(r.finished,simulate(seed*78291,n).finished)
   assert.equal(new Set(r.order).size,n)
   assert.ok(Number.isFinite(r.duration))
   time+=r.duration;max=Math.max(max,r.duration);min=Math.min(min,r.duration)
   bosses.add(r.attack)
   const hit=r.frame(bossImpact+.2)
   assert.equal(r.frame(bossImpact-.2).goal,900)
   assert.equal(hit.goal,r.attack===0?980:900)
   assert.equal(hit.gate,900)
   const sliding=r.frame(bossImpact+2)
   assert.equal(sliding.gateShot,r.attack===0)
   if(r.attack===0){
     assert.ok(sliding.gate>900&&sliding.gate<980)
     assert.ok(r.frame(bossImpact+2.5).gate>sliding.gate)
   }else assert.equal(sliding.gate,900)
   assert.equal(r.frame(bossImpact+4).gate,r.goal)
   assert.equal(r.frame(bossImpact+4).gateShot,false)
   assert.ok(hit.boss)
   for(const victim of r.targets){
     if(r.attack===2)assert.ok(hit.speeds[victim]<0)
     else assert.ok(hit.speeds[victim]>0&&hit.speeds[victim]<(r.attack===1?5.5:10))
   }
   assert.ok(r.events.length>=1&&r.events.length<=n)
   rolls+=n-1
   extra+=r.events.length-1
   counts[n].add(r.events.length)
   assert.equal(new Set(r.events.map(e=>e.who)).size,r.events.length)
   assert.equal(new Set(r.events.map(e=>e.skill)).size,r.events.length)
   const startTime=r.events[0].start
   const progress=Math.max(...r.frame(startTime).distances)/r.goal
   first+=progress
   assert.ok(progress>=.677&&progress<.71)
   assert.equal(r.frame(startTime+4.6).active.length,r.events.length)
   const targeted=r.events.filter(e=>e.target>=0)
   assert.ok(targeted.length<=1)
   const duel=targeted[0]
   if(duel){
     duels++
     const {who:a,target:b,skill}=duel
     const start=r.frame(startTime),contact=r.frame(startTime+4),kick=r.frame(startTime+kickAt+.1)
     assert.notEqual(a,b)
     assert.equal(start.spotlight,duel)
     assert.equal(kick.spotlight,duel)
     assert.equal(r.frame(startTime+15).interaction,undefined)
     assert.deepEqual(simulate(seed*78291,n).events,r.events)
     if(skill===magnet)assert.equal(b,start.ranks[0])
     if(skill===piggyback){
       assert.ok(!r.events.some(e=>e.who===b))
       assert.ok(start.distances[b]>start.distances[a])
       assert.ok(Math.abs(contact.distances[b]-contact.distances[a]-.24)<.01)
       assert.ok(Math.abs(contact.speeds[b]-contact.speeds[a])<.01)
       assert.ok(r.frame(startTime+11.2).distances[a]>r.frame(startTime+11.2).distances[b])
     }
     if(skill===parcel)assert.ok(kick.speeds[b]<0)
     const speeds=Array(n).fill(15)
     applyDuel(duel,startTime+4,start.distances,speeds)
     assert.ok(speeds[b]<15)
     if(skill===parachute||skill===parcel)assert.equal(speeds[a],15)
   }
   for(const [i,event] of r.events.entries()){
     assert.ok(event.start<r.finished[event.who])
     if(!duel)assert.equal(r.frame(startTime+i*Math.min(4.15,skillTime/r.events.length)+.01).spotlight?.who,event.who)
   }
   assert.equal(new Set(r.hazards.map(h=>h.kind)).size,3)
   if(seed<10)assert.deepEqual(r.hazards,simulate(seed*78291,n).hazards)
   for(const kind of ['mine','swamp']){
     const row=r.hazards.filter(h=>h.kind===kind)
     assert.equal(row.length,n)
     assert.equal(new Set(row.map(h=>h.who)).size,n)
     assert.equal(new Set(row.map(h=>h.distance)).size,1)
   }
   for(const h of r.hazards){
     assert.ok(Number.isFinite(h.at))
     const before=r.frame(h.at-.1),after=r.frame(h.at+.15)
     assert.ok(before.distances[h.who]<h.distance)
     assert.ok(Math.abs(r.frame(h.at).distances[h.who]-h.distance)<1.5)
     if(h.kind!=='pad')attempts++
     if(h.dodged){
       dodges++
       assert.notEqual(h.kind,'pad')
       assert.ok(r.frame(h.at).jumps[h.who]>.8)
       assert.ok(after.speeds[h.who]>7)
       assert.equal(jumpHeight(h,h.distance-6),0)
       assert.equal(jumpHeight(h,h.distance+16),0)
       if(h.kind==='swamp')assert.ok(jumpHeight(h,h.distance+12)>.8)
       continue
     }
     assert.equal(after.jumps[h.who],0)
     if(h.kind==='mine')assert.ok(after.speeds[h.who]<0)
     if(h.kind==='swamp')assert.ok(after.speeds[h.who]<12)
     if(h.kind==='pad')assert.ok(after.speeds[h.who]>13)
   }
   for(const ev of r.events){
     skills.add(ev.skill)
     // Compare straight-line boosts only against unaffected runners.
     if(ev.target>=0||ev.who===duel?.target)continue
     const start=ev.start,end=start+skillTime
     const a=r.frame(start).distances,b=r.frame(end).distances
     const blocked=(i:number)=>r.finished[i]<end||(start<31&&end>28&&r.attack>0&&r.targets.includes(i))
     if(blocked(ev.who)) continue
     for(let j=0;j<n;j++){
       if(j===duel?.target||blocked(j)||r.events.some(e=>e.who===j&&e.start<end&&e.start+skillTime>start))continue
       total++
       if(b[j]-a[j]>b[ev.who]-a[ev.who])normal++
     }
   }
 }
 console.log({normal,total,ratio:normal/total,seconds:time/600,min,max,avgFirst:first/600,extraRate:extra/rolls,attempts,dodges})
 assert.ok(Math.abs(dodges/attempts-dodgeChance)<.025)
 assert.ok(Math.abs(extra/rolls-.25)<.025)
 assert.deepEqual(counts[2],new Set([1,2]))
 assert.ok(counts[3].has(1))
 assert.ok(Math.max(...counts[12])>3)
 for(let n=2;n<=12;n++)assert.ok(counts[n].size>1)
 assert.equal(bosses.size,3)
 assert.equal(skills.size,16)
 assert.ok(Math.abs(duels/600-duelChance)<.05)
 assert.ok(normal/total>.17&&normal/total<.23)
 assert.ok(time/600>=55&&time/600<=65)
})
