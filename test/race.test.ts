import {test} from 'node:test'
import assert from 'node:assert/strict'
import {simulate,skillTime,jumpHeight,dodgeChance,bossImpact} from '../src/race.ts'
test('reproducible races, one boss, 15 second skill vs unassisted section gains',()=>{
 let normal=0,total=0,time=0,min=100,max=0,extra=0,rolls=0,first=0
 const counts=Array.from({length:13},()=>new Set<number>())
 const bosses=new Set(),skills=new Set()
 let attempts=0,dodges=0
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
   for(const [i,event] of r.events.entries()){
     assert.ok(event.start<r.finished[event.who])
     assert.equal(r.frame(startTime+i*Math.min(4.15,skillTime/r.events.length)+.01).spotlight?.who,event.who)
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
     const start=ev.start,end=start+skillTime
     const a=r.frame(start).distances,b=r.frame(end).distances
     const blocked=(i:number)=>r.finished[i]<end||(start<31&&end>28&&r.attack>0&&r.targets.includes(i))
     if(blocked(ev.who)) continue
     for(let j=0;j<n;j++){
       if(blocked(j)||r.events.some(e=>e.who===j&&e.start<end&&e.start+skillTime>start))continue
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
 assert.equal(skills.size,12)
 assert.ok(normal/total>.17&&normal/total<.23)
 assert.ok(time/600>=55&&time/600<=65)
})
