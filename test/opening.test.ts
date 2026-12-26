import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openingAt,openingSeconds} from '../src/opening.ts'
import {simulate} from '../src/race.ts'

test('race opening visits every active lane before countdown, including on a late seek',()=>{
  for(let count=2;count<=12;count++){
    const sim=simulate(19513,count)
    const duration=openingSeconds(count)
    const shots=new Set<string>(),lanes=new Set<number>()
    assert.ok(duration>=17&&duration<=23)
    for(let i=0;i<duration*30;i++){
      const t=i/30-duration
      const f=sim.frame(t)
      assert.ok(f.distances.every(d=>d===0))
      assert.deepEqual(openingAt(t,count),f.opening)
      if(t>=-4){assert.equal(f.opening,null);continue}
      const intro=f.opening
      assert.ok(intro)
      assert.ok(intro.u>=0&&intro.u<=1)
      shots.add(intro.shot)
      if(intro.shot==='parade'&&Math.abs(intro.cursor-intro.index)<.1)lanes.add(intro.index)
    }
    assert.deepEqual([...shots],['title','parade','straight','grid'])
    assert.deepEqual([...lanes],Array.from({length:count},(_,i)=>i))
    assert.equal(sim.frame(0).opening,null)
    assert.ok(sim.frame(.1).distances.every(d=>d>0))
  }
})
