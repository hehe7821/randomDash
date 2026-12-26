import {test} from 'node:test'
import assert from 'node:assert/strict'
import {simulate,bonus,terrain,courseEvents,rideHeight,avoidAction} from '../src/race.ts'

for(const track of ['glacier','volcano','jungle'] as const)test(track+' events, timing and spectator sync',()=>{
  let seconds=0,attempts=0,dodges=0
  const orders=new Set<string>()
  for(let j=1;j<=200;j++){
    const n=2+j%11,seed=j*67259,race=simulate(seed,n,track)
    const other=simulate(seed,n,track)
    assert.deepEqual(race.hazards,other.hazards)
    assert.deepEqual(race.finished,other.finished)
    assert.ok(Number.isFinite(race.duration))
    seconds+=race.duration
    const kinds=[...new Set(race.hazards.map(h=>h.kind))]
    orders.add(kinds.join())
    assert.deepEqual(kinds.sort(),[...courseEvents[track]].sort())
    for(const kind of kinds){
      const row=race.hazards.filter(h=>h.kind===kind)
      assert.equal(new Set(row.map(h=>h.distance)).size,1)
      assert.equal(new Set(row.map(h=>h.who)).size,row.length)
      if(bonus(kind))assert.ok(row.length>0&&row.length<n)
      else assert.equal(row.length,n)
      for(const h of row){
        const mid=terrain[kind].seconds/2
        assert.ok(Number.isFinite(h.at))
        const frame=race.frame(h.at+.1)
        if(bonus(kind)){
          assert.equal(h.dodged,false)
          assert.ok(rideHeight(kind,mid)>3)
          assert.equal(rideHeight(kind,2*mid),0)
          assert.ok(frame.speeds[h.who]>12)
        }else{
          attempts++
          if(h.dodged)dodges++
          assert.equal(frame.jumps[h.who]>0,h.dodged&&avoidAction(kind)==='점프')
          if(!h.dodged){
            if(kind==='penguin'||kind==='meteor')assert.ok(frame.speeds[h.who]<0)
            else if(kind==='gorilla')assert.ok(race.frame(h.at+1.4).speeds[h.who]<8)
            else assert.ok(frame.speeds[h.who]<14)
          }
        }
      }
    }
  }
  console.log({track,mean:seconds/200,dodgeRate:dodges/attempts,orders:orders.size})
  assert.ok(Math.abs(dodges/attempts-.5)<.045)
  assert.ok(seconds/200>=55&&seconds/200<=65)
  assert.equal(orders.size,track==='volcano'?6:24)
})
