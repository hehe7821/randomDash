import '@fontsource-variable/noto-sans-kr'
import '@fontsource/racing-sans-one'
import './style.css'
import './demo.css'
import {stage} from './stage'
import {simulate,palette,skillTime} from './race'
import {duelNames,duelCaption,previewSeeds} from './duels'

const engine=stage(document.querySelector('#stage')!)
const time=document.querySelector('input')!
const pause=document.querySelector<HTMLButtonElement>('#pause')!
const status=document.querySelector('output')!
const nav=document.querySelector('nav')!
const runners=palette.slice(0,4).map((color,i)=>({id:String(i),name:'선수 '+(i+1),color,active:true,rev:0}))
let demo:ReturnType<typeof simulate>,age=0,playing=true,last=performance.now()
function setPlaying(run:boolean){
  playing=run
  pause.textContent=run?'일시정지':'재생'
}
function choose(index:number){
  // Replay actual races so the preview and the room use identical physics.
  demo=simulate(previewSeeds[index],runners.length)
  engine.begin(demo,runners)
  engine.watch(demo.events[0].who)
  Array.from(nav.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)))
  age=0
  last=performance.now()
  setPlaying(true)
}
duelNames.forEach((label,i)=>{
  const b=document.createElement('button')
  b.textContent=label
  b.onclick=()=>choose(i)
  nav.append(b)
})
pause.onclick=()=>setPlaying(!playing)
time.oninput=()=>{age=time.valueAsNumber;setPlaying(false)}
function draw(now:number){
  if(playing)age=(age+Math.max(0,now-last)/1000)%skillTime
  last=now
  const e=demo.events[0],t=e.start+age
  engine.render(now/1000,t,demo.frame(t))
  const caption=duelCaption(e.skill,age)
  if(status.textContent!==caption)status.textContent=caption
  if(playing)time.value=String(age)
  requestAnimationFrame(draw)
}
choose(0)
requestAnimationFrame(draw)
