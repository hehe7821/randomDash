// Four soft, dry arcade taps. Each lane gets its own timing and shoe tone,
// but every loop has the same length, leaving space between group impacts.
export const stepRate=24000
const stride=3200
export function makeSteps(lane:number){
 const samples=new Float32Array(stride*4)
 let state=lane+11
 const offset=((lane*7)%12)*.0045
 for(let beat=0;beat<4;beat++){
   const start=beat*stride+Math.round(stepRate*(.003+offset+.002*Math.sin(lane*3+beat*4)))
   const pitch=1+.06*Math.sin(lane*4.9)+(beat%2)*.045
   let smooth=0
   for(let j=0;j<stepRate*.065;j++){
     const t=j/stepRate
     state=(Math.imul(state,1664525)+1013904223)>>>0
     const noise=state/2147483648-1
     smooth+=(noise-smooth)*.49
     const phase=2*Math.PI*pitch*(387*t+.38*(1-Math.exp(-t*260)))
     const body=(Math.sin(phase)+.57*Math.sin(phase*1.81)+.36*Math.sin(phase*3.52))*Math.exp(-t*118)
     const tip=smooth*Math.exp(-t*97)
     samples[start+j]=(.31*body+.87*tip)*(1-Math.exp(-t*3100))*(beat%2?.84:1)*Math.min(1,(.065-t)*500)
   }
 }
 return samples
}

export interface Footfall {id:number;speed:number;distance:number;pan:number}
export function stepTempo(speed:number){
 return Math.max(.65,Math.min(1.13,1+(speed-15)*.026))
}
export function mixSteps(runners:Footfall[]){
 // distance is measured from the camera's subject, not the leading runner.
 const closest=runners.reduce((a,b)=>a.distance<=b.distance?a:b)
 const weights=runners.map(r=>{
   const volume=r===closest?1:.48
   return volume*Math.max(0,1-r.distance/26)**2
 })
 const level=.29/Math.max(1,Math.sqrt(weights.reduce((sum,v)=>sum+v*v,0)))
 const tempo=stepTempo(closest.speed)
 return {tempo,volumes:weights.map(w=>w*level)}
}

export function createSteps(ctx:AudioContext,output:GainNode){
 const tracks: {node:AudioBufferSourceNode;gain:GainNode;pan:StereoPannerNode}[]=[]
 const cache:AudioBuffer[]=[]
 function stop(){
   for(const {node} of tracks)node.stop()
   tracks.length=0
 }
 function update(count:number,runners:Footfall[]){
   if(!runners.length){stop();return}
   if(tracks.length!==count){
     stop()
     const start=ctx.currentTime+.012
     for(let i=0;i<count;i++){
       if(!cache[i]){
         const samples=makeSteps(i)
         cache[i]=ctx.createBuffer(1,samples.length,stepRate)
         cache[i].copyToChannel(samples,0)
       }
       const node=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner()
       node.buffer=cache[i]
       node.loop=true
       gain.gain.value=0
       node.connect(gain).connect(pan).connect(output)
       node.onended=()=>{node.disconnect();gain.disconnect();pan.disconnect()}
       tracks.push({node,gain,pan})
       node.start(start)
     }
   }
   const {tempo,volumes}=mixSteps(runners)
   const now=ctx.currentTime
   tracks.forEach(({node,gain,pan},id)=>{
     const idx=runners.findIndex(r=>r.id===id)
     gain.gain.setTargetAtTime(volumes[idx]??0,now,.034)
     pan.pan.setTargetAtTime(runners[idx]?.pan??0,now,.075)
     node.playbackRate.setTargetAtTime(tempo,now,.18)
   })
 }
 return {update,stop}
}
