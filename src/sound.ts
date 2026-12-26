/// <reference types="vite/client" />
import {createSteps,type Footfall} from './steps'
// A race never has a music track, even under the countdown.
const bank={
 menu:['TechnoByte_1',.23], results:['TechnoByte_3',.22],
 click:['soft_click',.43],confirm:['menu_confirm',.45],back:['menu_back',.39],
 count:['notification_pop',.47],go:['whoosh_medium',.52],win:['success_chime',.36],
 vote:['crisp_tick',.5],jump:['jump',.34],mine:['grenade_explosion',.46],
 pad:['power_up',.34],boost:['teleport_in',.4],
 solarCharge:['spell_charge_up',.37],sun:['fire_impact',.56],
 octopus:['low_thud',.5],
 ufo:['energy_weapon_charge',.43],blast:['energy_blast_impact',.53]
} as const
type Clip=keyof typeof bank
type Loop='menu'|'results'
type Screen='home'|'lobby'|'racing'|'results'
const ctx=typeof AudioContext==='undefined'?null:new AudioContext()
export type Channel='music'|'effects'
const levels={music:50,effects:50}
const channels={music:ctx?.createGain(),effects:ctx?.createGain()}
const steps=ctx?createSteps(ctx,channels.effects!):null
for(const channel of ['music','effects'] as const){
 try{
   const saved=localStorage.getItem('dash-volume-'+channel)
   if(saved!==null&&/^\d{1,3}$/.test(saved))levels[channel]=Math.min(100,Number(saved))
 }catch{/* The controls still work when storage is disabled. */}
 const bus=channels[channel]
 if(ctx&&bus){
   bus.gain.value=levels[channel]/50
   bus.connect(ctx.destination)
 }
}
export const getVolume=(channel:Channel)=>levels[channel]
export function setVolume(channel:Channel,value:number){
 const level=Math.round(Math.min(100,Math.max(0,value)))
 levels[channel]=level
 if(ctx)channels[channel]?.gain.setTargetAtTime(level/50,ctx.currentTime,.02)
 try{localStorage.setItem('dash-volume-'+channel,String(level))}catch{}
}
const buffers=new Map<string,Promise<AudioBuffer|null>>()
let screen:Screen='home',desired:Loop|null=null
let loop:AudioBufferSourceNode|undefined
let generation=0
const oneShots=new Set<AudioBufferSourceNode>()
export let muted=false
function load(key:Clip){
 const file=bank[key][0]
 if(!buffers.has(file)){
   const job=fetch((import.meta.env?.BASE_URL??'/')+'audio/'+file+'.ogg').then(res=>{
     if(!res.ok)throw Error(String(res.status))
     return res.arrayBuffer()
   }).then(data=>ctx!.decodeAudioData(data)).catch(error=>{
     console.warn('음원 로드 실패',file,error)
     return null
   })
   buffers.set(file,job)
 }
 return buffers.get(file)!
}
function source(key:Clip,buffer:AudioBuffer){
 const node=ctx!.createBufferSource(),gain=ctx!.createGain()
 node.buffer=buffer
 gain.gain.value=bank[key][1]
 const channel=key==='menu'||key==='results'?'music':'effects'
 node.connect(gain).connect(channels[channel]!)
 node.onended=()=>{oneShots.delete(node);node.disconnect();gain.disconnect()}
 return node
}
async function selectLoop(key:Loop|null){
 if(desired===key)return
 desired=key
 const token=++generation
 loop?.stop()
 loop=undefined
 if(!ctx||!key||muted)return
 const buffer=await load(key)
 if(token!==generation||muted||!buffer)return
 loop=source(key,buffer)
 loop.loop=true
 loop.start()
}
export function audioScreen(view:Screen){
 screen=view
 if(view!=='racing')steps?.stop()
 selectLoop(view==='racing'?null:view==='results'?'results':'menu')
}
export function running(count:number,runners:Footfall[]){
 if(!muted&&screen==='racing')steps?.update(count,runners)
}
export async function play(key:Exclude<Clip,Loop>|'swamp'|'ink'){
 if(!ctx||muted||key==='swamp'||key==='ink')return
 const buffer=await load(key)
 if(!buffer||muted||ctx.state!=='running')return
 const node=source(key,buffer)
 oneShots.add(node)
 node.start()
}
function unlock(){
 if(ctx&&!muted&&ctx.state!=='running')void ctx.resume()
}
export function toggleSound(){
 muted=!muted
 if(muted){
   steps?.stop()
   for(const node of oneShots)node.stop()
   loop?.stop();loop=undefined
 }else{
   unlock()
   const key=desired
   desired=null
   selectLoop(key)
   play('click')
 }
}
if(ctx){
 for(const key of Object.keys(bank) as Clip[])load(key)
 // Browsers may suspend the context until a trusted user gesture.
 for(const event of ['pointerdown','keydown','click'])document.addEventListener(event,unlock,{capture:true})
}
