import * as T from 'three'
import {createWorld} from './world'
import {createRunner} from './runner'
import {createEffects} from './effects'
import {createHazards} from './hazards'
import type {Footfall} from './steps'
import {magnet,piggyback,parcel,parachute,kickAt,landAt,mountAt} from './duels'
import {simulate,skillTime,bossStart,bossImpact,attackSeconds,laneX,initialGoal,extendedGoal,stormSeconds,trapSeconds,type Runner,type Profile} from './race'
type Race=ReturnType<typeof simulate>
export type Frame=ReturnType<Race['frame']>
export function stage(node:HTMLElement){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})
 node.append(renderer.domElement)
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(48,1,.08,400)
 const world=createWorld(scene)
 const fx:ReturnType<typeof createEffects>[]=[]
 const terrain=createHazards(scene)
 let racers:ReturnType<typeof createRunner>[]=[]
 let race:Race|undefined
 let watch=-1,homeCam=0
 const grounded=new Set<number>()
 const aim=new T.Vector3()
 const v=new T.Vector3()
 let shot=-1,focus=0,last=0,ratio=Math.min(1.6,devicePixelRatio),slow=0
 function resize(){
   cam.aspect=innerWidth/innerHeight
   renderer.setPixelRatio(ratio)
   renderer.setSize(innerWidth,innerHeight)
   cam.updateProjectionMatrix()
 }
 window.addEventListener('resize',resize);resize()
 function clean(){
   for(const {root} of racers){
     scene.remove(root)
     root.traverse(m=>{
       if(m instanceof T.Mesh){
         m.geometry.dispose()
         if(m instanceof T.SkinnedMesh)m.skeleton.dispose()
         for(const mat of [m.material].flat()){
           mat.map?.dispose();mat.dispose()
         }
       }
     })
   }
   racers=[];race=undefined;watch=-1;shot=-1
   fx.forEach(x=>x.clear())
   terrain.clear()
 }
 function begin(sim:Race,players:(Runner&Profile)[]){
   clean();race=sim;world.select(sim.track)
   while(fx.length<sim.events.length)fx.push(createEffects(scene))
   terrain.set(sim.hazards.map(h=>({...h,x:laneX(h.who,players.length)})))
   racers=players.map((p,i)=>{
     const model=createRunner(p.color,i,p.photo)
     model.root.traverse(obj=>{if(obj instanceof T.SkinnedMesh)obj.castShadow=true})
     scene.add(model.root)
     return model
   })
 }
 function camera(x:number,y:number,z:number,tx:number,ty:number,tz:number,fov:number){
   aim.set(tx,0,tz)
   cam.position.set(x,y,z);cam.lookAt(tx,ty,tz)
   cam.fov=fov;cam.updateProjectionMatrix()
 }
 function render(now:number,t:number,frame?:Frame){
   const delta=now-last
   if(!frame&&delta<1/32)return
   last=now
   if(frame&&delta>.032)slow++;else slow=Math.max(0,slow-1)
   if(slow>=45&&ratio>.8&&frame){
      ratio=Math.max(.8,ratio-.25);slow=0;resize()
   }
   if(!frame||!race){
     world.update(now,0,900)
     const phase=now*.126
     const offset=Math.sin(phase),small=cam.aspect<1
     if(homeCam===0)camera(6+offset*2,1.55+Math.sin(phase*.8)*.5,small?-23+offset*2:-15+Math.cos(phase)*1.65,small?0:5,small?1.4:3,0,small?63:52)
     if(homeCam===1)camera(-9,8+offset*3,16,4,1,-20,55)
     if(homeCam===2)camera(-5+offset*3,2.1,-390+offset*12,2,2,-435,58)
   }else{
     const {ranks,distances,speeds,active,boss,goal,incident,spotlight,interaction}=frame
     const lead=distances[ranks[0]], count=racers.length
     const lane=(i:number)=>laneX(i,count)
     terrain.update(t,distances)
     world.update(now,lead,frame.gate)
     const heights=racers.map(()=>0)
     for(let slot=0;slot<fx.length;slot++){
       const ev=active.find(e=>e.slot===slot)
       if(!ev||ev.target>=0)fx[slot].clear()
       else heights[ev.who]=fx[slot].skill(ev.skill,lane(ev.who),distances[ev.who],(t-ev.start)/skillTime,t)
     }
     const age=interaction?t-interaction.start:0
     const lanes=racers.map((_,i)=>lane(i))
     const smooth=T.MathUtils.smoothstep
     const arc=(u:number)=>4*u*(1-u)
     let leaping=-1,stunned=-1
     if(interaction){
       const {who:a,target:b,skill}=interaction
       if(skill===magnet){
         const launch=smooth(age,kickAt,landAt)
         heights[a]=smooth(age,0,.54)*smooth(15-age,0,1.5)*(1.02+.15*Math.sin(age*6)+arc(launch)*2)
       }else if(skill===piggyback){
         const mount=smooth(age,0,mountAt),leap=smooth(age,kickAt,landAt)
         const seated=mount*(1-leap)
         lanes[a]=T.MathUtils.lerp(lanes[a],lanes[b],seated)
         heights[a]=seated*(.88+.033*Math.sin(age*30))+arc(mount)*1.7+arc(leap)*3.5
         if(mount<1||leap>0&&leap<1)leaping=a
         if(age>=kickAt&&age<kickAt+.55)stunned=b
       }else if(skill===parcel&&age>=kickAt&&age<kickAt+.85){
         heights[b]+=1.44*arc((age-kickAt)/.85)
         stunned=b
       }
     }
     if(boss)fx[0].boss(race.attack,lead,(t-bossStart)/5,t,race.targets.map(i=>({x:lane(i),distance:distances[i]})))
     grounded.clear()
     racers.forEach(({root,animate},i)=>{
       root.position.set(lanes[i],heights[i]+frame.jumps[i],-distances[i])
       const wind=frame.row?.kind==='storm'?frame.row.lanes.find(h=>h.who===i&&t>=h.at&&t<h.at+stormSeconds):undefined
       const caught=frame.row?.kind==='antlion'&&frame.row.lanes.some(h=>h.who===i&&!h.dodged&&t>=h.at&&t<h.at+trapSeconds)
       const gust=wind?smooth(t-wind.at,0,.18)*smooth(wind.at+stormSeconds-t,0,.2):0
       root.rotation.z=wind?gust*(wind.dodged?.09:-.22+.045*Math.sin(t*19)):caught?.11*Math.sin(t*21):0
       const mine=race!.hazards.find(h=>h.kind==='mine'&&!h.dodged&&h.who===i&&t>=h.at&&t<h.at+.8)
       if(mine)root.position.y=1.5*Math.sin(Math.PI*(t-mine.at)/.8)
       const elapsed=t-bossImpact
       const struck=boss&&race!.targets.includes(i)&&elapsed>=0&&elapsed<attackSeconds[race!.attack]
       if(struck&&race!.attack===2){
         const u=elapsed/attackSeconds[2]
         root.position.y=3.5*4*u*(1-u)
         root.rotation.x=-Math.PI*2*u
       }else root.rotation.x=0
       const hit=mine||caught||i===stunned||struck&&(race!.attack===2||elapsed<.55)
       const passenger=i===interaction?.who&&interaction.skill===piggyback&&age>=mountAt&&age<kickAt
       const mode=t<0?'idle':t>=race!.finished[i]?'win':hit?'hit':frame.jumps[i]>0||i===leaping?'jump':passenger?'passenger':heights[i]>0?'ride':'run'
       if(mode==='run'&&speeds[i]>0)grounded.add(i)
       const crouch=passenger?smooth(age,kickAt-.7,kickAt):wind?.dodged?gust:0
       animate(t,speeds[i],mode,crouch)
     })
     if(interaction){
       const {slot,skill,who,target}=interaction
       fx[slot].duel(skill,age,racers[who].root.position,racers[target].root.position)
     }
     const narrow=Math.max(1,1.35/cam.aspect)
     const span=Math.max(6,Math.abs(lane(0))*2+3)
     const tick=Math.floor(t/5.3)
     if(shot!==tick){
       shot=tick;focus=ranks[0]
     }
     const sprint=goal-lead<38
     if(t<0){
       const z=Math.max(6,span*.75*narrow)
       camera(3*Math.sin(t*.51),2.2-t*.45,-z+t*.9,0,1.6,0,52)
     }else if(frame.gateShot){
       // Let the gate pull away while the tracking camera crosses the old line.
       const u=(frame.gate-initialGoal)/(extendedGoal-initialGoal)
       const depth=Math.max(19,17/cam.aspect)
       camera(-7+11*u,6.3+7*u,-frame.gate+depth+13*u,0,4-u*2,-frame.gate,56)
     }else if(boss){
       const victim=race.targets.includes(watch)?watch:race.targets[0]
       const since=t-bossImpact
       if(since>.18&&race.attack===2){
         // Follow one airborne runner rather than leaving them behind the camera.
         const x=lane(victim),z=-distances[victim]
         camera(x-Math.sign(x||1)*5.2,3.6,z+7.5*narrow,x,2.3,z-1.5,55)
       }else{
         const back=Math.min(18,lead-Math.min(...race.targets.map(i=>distances[i])))
         const pan=T.MathUtils.smoothstep(since,-1.1,.18)
         camera(1.8*Math.sin(t),5.4,-lead+Math.max(15,11*narrow)+pan*back,0,4.3-pan,-lead-6,55)
       }
     }else if(interaction&&(watch<0?spotlight===interaction:watch===interaction.who||watch===interaction.target)){
       const {who,target,skill}=interaction
       const a=racers[who].root.position,b=racers[target].root.position
       const chase=skill===magnet||skill===piggyback
       // Track the victim for traps and the passenger for a vault. Widen
       // enough to see both runners while they close on one another.
       const primary=chase?a:b,other=chase?b:a
       const d=a.distanceTo(b)
       const pair=chase?.5*(1-smooth(d,8,22)):0
       const x=T.MathUtils.lerp(primary.x,other.x,pair)
       const z=T.MathUtils.lerp(primary.z,other.z,pair)
       const side=lane(chase?who:target)<0?1:-1
       const reach=(skill===parachute?7.6:5.5)+d*pair*1.5
       const y=primary.y*.65+(skill===parachute?1.54:1.04)
       const width=Math.max(1,.88/cam.aspect)
       const angle=skill===magnet?.68*Math.atan2((b.z-a.z)*Math.sign(b.x-a.x),Math.abs(b.x-a.x)):.89*side
       const radius=reach*width
       camera(T.MathUtils.clamp(x+radius*Math.sin(angle),-11.55,11.55),y+reach*.33,z-radius*Math.cos(angle),x,y,z+(skill===parachute?1.1:0),54)
     }else if(watch<0&&sprint){
       const z=Math.max(8,span*.84*narrow)
       camera(-2,3.7,-goal-z,0,1,-Math.min(goal+4,lead),56)
     }else if(watch<0&&incident?.kind==='storm'&&!spotlight){
       const runner=frame.row!.lanes.find(h=>!h.dodged)??incident
       const x=lane(runner.who),z=-distances[runner.who]
       const back=T.MathUtils.smoothstep(incident.at-t,0,1.75)
       camera(x-Math.sign(x||1)*5.1,2.2+back*3,z-(7+back*7)*narrow,x,1.1,z,57)
     }else if(watch<0&&incident?.kind==='antlion'&&t>incident.at-.64&&!spotlight){
       const caught=frame.row!.lanes.find(h=>!h.dodged)??incident
       const x=lane(caught.who),z=-distances[caught.who]
       // Look down the same lane so adjacent jumpers stay out of the foreground.
       const offset=Math.sign(x||1)*(lane(1)-lane(0))*.44
       camera(x+offset,2.95,z-5.6*narrow,x,.86,z-.48,54)
     }else if(watch<0&&incident&&incident.kind!=='pad'&&!spotlight){
       // Keep the entire row in shot instead of cutting to each impact.
       const center=incident.distance+(incident.kind==='swamp'?6:0)
       const reach=Math.max(12,span*.77/cam.aspect)
       const approach=T.MathUtils.smoothstep(incident.at-t,0,1.75)
       camera(3.2,reach*.72,-center-reach,0,.65,-center+approach*12,56)
     }else if(watch<0&&incident&&!spotlight){
       const x=lane(incident.who),z=-distances[incident.who]
       const approaching=T.MathUtils.smoothstep(incident.at-t,0,1.75)
       const reach=1+approaching*.73
       const depth=Math.max(1,.7/cam.aspect)
       camera(x-Math.sign(x||1)*4.6,4.3*reach,z+6.3*depth,x,.85,z-approaching*9,57)
     }else if(watch<0&&!spotlight&&((t>1.8&&t<5.3)||tick%4===2||active.length>0)){
       camera(9,12*narrow,-lead+17*narrow,0,.8,-lead-1,59)
     }else{
       const i=watch>=0?watch:spotlight?.who??focus
       const x=lanes[i],z=-distances[i],h=heights[i]+frame.jumps[i]
       const flying=active.some(e=>e.who===i&&e.target<0)
       const dir=(x>0?1:-1)*(Math.abs(x)>5?-1:1)
       const scale=Math.max(1,.76/cam.aspect)*(flying?1.78:.84)
       const angle=flying?.9+Math.sin(t*.69)*.32:1.03+.34*Math.sin(t*.62)
       const back=!flying&&tick%4===3&&watch<0
       const radius=(4.1+.23*Math.sin(t*1.4))*scale
       const cx=T.MathUtils.clamp(x+dir*Math.sin(angle)*radius,-11.55,11.55)
       const dz=Math.sqrt(Math.max(.25,radius**2-(cx-x)**2))
       if(flying)camera(cx,h*.73+1.36+Math.cos(.92*t)*.72,z-dz,x,1+h*.72,z-.36,50)
       else camera(cx,.88+.31*Math.cos(.92*t)+h*.73,z+(back?dz:-dz)-.47,x,.89+h*.8,z-.47,60)
     }
   }
   renderer.render(scene,cam)
 }
 function point(i:number){
   v.setFromMatrixPosition(racers[i].head.matrixWorld)
   v.y+=.63
   v.project(cam)
   if(Math.abs(v.x)>.9||Math.abs(v.y)>.84||v.z<0||v.z>1)return null
   return {x:(1+v.x)*innerWidth/2,y:(1-v.y)*innerHeight/2}
 }
 function footsteps(frame:Frame):Footfall[]{
   return Array.from(grounded,id=>{
     const pos=racers[id].root.position
     const projected=v.copy(pos).project(cam)
     return {id,speed:frame.speeds[id],distance:pos.distanceTo(aim),
       pan:T.MathUtils.clamp(projected.x,-1,1)*.42}
   })
 }
 return {begin,clean,render,point,footsteps,select:world.select,watch:(id:number)=>watch=id,view:()=>homeCam=(homeCam+1)%3}
}
