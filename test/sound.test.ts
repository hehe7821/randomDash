import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {setImmediate as tick} from 'node:timers/promises'
import {mixSteps,makeSteps,stepRate} from '../src/steps.ts'

test('group steps stay distinct, with a bounded mix and a clear gap between strikes',()=>{
  const group=Array.from({length:12},(_,id)=>({id,speed:15,distance:id*1.8,pan:0}))
  const {volumes,tempo}=mixSteps(group)
  assert.equal(tempo,1)
  assert.ok(volumes.every((v,i)=>v>0&&(!i||v<volumes[i-1])))
  assert.ok(Math.hypot(...volumes)<=.291)
  const taps=group.map(r=>makeSteps(r.id))
  assert.equal(new Set(taps.map(t=>t.findIndex(v=>v!==0))).size,12)
  for(const t of taps){
    assert.equal(t.length/stepRate,4/7.5)
    assert.ok(t.slice(-300).every(v=>v===0))
  }
})

test('local OGG clips, no competing loops, mute and race transitions',async()=>{
  const live=new Set<string>()
  const fetched=new Set<string>()
  const gains:{value:number}[]=[]
  class AudioMock {
    state='running'
    currentTime=0
    createBuffer(){return {copyToChannel(){}}}
    createStereoPanner(){return {pan:{setTargetAtTime(){}},connect(){}}}
    createBufferSource(){
      return {
        buffer:'',loop:false,playbackRate:{value:1,setTargetAtTime(){}},
        connect(dest:unknown){return dest},start(){if(this.loop)live.add(this.buffer)},
        stop(){live.delete(this.buffer)}
      }
    }
    createGain(){
      const gain={value:0,setTargetAtTime(v:number){this.value=v}}
      gains.push(gain)
      return {gain,connect(dest:unknown){return dest}}
    }
    decodeAudioData(file:string){return file}
  }
  Object.assign(globalThis,{
    AudioContext:AudioMock,
    document:{addEventListener(){}},
    fetch:async (file:string)=>{
      fetched.add(file)
      return {ok:true,arrayBuffer:async()=>file}
    }
  })
  const sound=await import('../src/sound.ts')
  sound.setVolume('music',0)
  assert.deepEqual(gains.map(g=>g.value),[0,1])
  sound.setVolume('effects',25)
  sound.setVolume('music',75)
  assert.deepEqual(gains.map(g=>g.value),[1.5,.5])
  assert.equal(sound.getVolume('effects'),25)
  const verify=async (name?:string)=>{
    await tick()
    assert.deepEqual([...live],name?['/audio/'+name+'.ogg']:[])
  }
  sound.audioScreen('home')
  await verify('TechnoByte_1')
  sound.audioScreen('lobby')
  await verify('TechnoByte_1')
  sound.audioScreen('racing')
  await verify()
  const pair=[{id:0,speed:14,distance:0,pan:0},{id:1,speed:16,distance:2,pan:.2}]
  sound.running(2,pair)
  assert.equal(live.size,2)
  assert.ok(![...live].some(v=>typeof v==='string'))
  sound.running(2,pair.slice(0,1))
  assert.equal(gains.at(-1)!.value,0)
  sound.toggleSound()
  await verify()
  sound.toggleSound()
  sound.running(2,pair)
  assert.equal(live.size,2)
  sound.running(2,[])
  await verify()
  sound.audioScreen('results')
  await verify('TechnoByte_3')
  sound.audioScreen('lobby')
  sound.audioScreen('racing')
  await verify()
  for(const file of fetched){
    const contents=await readFile('public'+file)
    assert.equal(contents.subarray(0,4).toString(),'OggS',file)
  }
})
