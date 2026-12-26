import type {Section} from './world'

export const regions={
  glacier:{sky:['#101747','#264f98','#61ceb9','#b9eaff'],fog:0xb9eaff,sun:0xdafaff,shadow:0x203e91,ground:0x4999cc,road:'#91cee9',line:0xffffff,edge:0x2164aa,accent:0x65faff},
  volcano:{sky:['#190e31','#3c193e','#a33732','#ff915b'],fog:0xff915b,sun:0xffc59c,shadow:0x260d27,ground:0xff481c,road:'#493b50',line:0xffba45,edge:0x201a32,accent:0xff5800},
  jungle:{sky:['#014675','#1cbbbb','#9ee5c5','#efefb0'],fog:0xc8eac2,sun:0xfff4be,shadow:0x0e3531,ground:0x0e837d,road:'#9e6542',line:0xffdf8f,edge:0x284c34,accent:0xb7eb43}
}
export type Region=keyof typeof regions
type Point=[number,number,number]
type Random=()=>number
const tau=Math.PI*2

export function paintSky(c:CanvasRenderingContext2D,key:Region,r:Random){
  const {width:w,height:h}=c.canvas
  const g=c.createLinearGradient(0,0,0,h*.86)
  regions[key].sky.forEach((color,i)=>g.addColorStop([0,.56,.84,1][i],color))
  c.fillStyle=g;c.fillRect(0,0,w,h)
  if(key==='glacier'){
    for(let i=0;i<900;i++){
      c.fillStyle='#dffbffad';c.fillRect(r()*w,r()*h*.69,2,2)
    }
    for(let x=0;x<w;x++){
      const a=tau*x/w,y=535+50*Math.sin(6*a)+25*Math.cos(11*a)
      const glow=c.createLinearGradient(0,y-130-r()*40,0,y+20)
      glow.addColorStop(0,'#5ffff200');glow.addColorStop(.83,'#56ffb996');glow.addColorStop(1,'#67ffef00')
      c.fillStyle=glow;c.fillRect(x,y-175,1,200)
    }
  }
  c.fillStyle=key==='volcano'?'#ffcd5e':'#fffdeb'
  c.beginPath();c.arc(1160,584,key==='volcano'?89:43,0,tau);c.fill()
  for(let i=0;i<95;i++){
    c.fillStyle=key==='volcano'?'#38172a49':'#ffffff36'
    c.beginPath();c.ellipse(r()*w,410+r()*310,20+150*r(),1+r()*10,0,0,tau);c.fill()
  }
}

export function paintCourse(c:CanvasRenderingContext2D,key:Region,r:Random){
  const w=c.canvas.width
  c.fillStyle=regions[key].road;c.fillRect(0,0,w,w)
  for(let j=0;j<4800;j++){
    c.fillStyle=j%2?'#fffada19':'#17223e23'
    c.fillRect(r()*w,r()*w,2+r()*5,2+r()*10)
  }
  if(key==='jungle'){
    for(let y=0;y<w;y+=24){
      c.fillStyle='#44241d';c.fillRect(0,y,w,2)
      c.fillStyle='#fec47680';c.fillRect(0,y+2,w,2)
      for(let i=0;i<5;i++){
        const x=i*160+r()*37
        c.fillStyle='#28191655';c.fillRect(x,y,2,24);c.fillRect(x+12,y+12,72*r(),2)
        c.fillStyle='#ffd9752a';c.fillRect(x,y,160,24*r())
      }
    }
  }else{
    const cold=key==='glacier'
    for(let j=0;j<65;j++){
      let x=cold?w*r():(j%2?1:-1)*r()*83+(j%2?0:w),y=r()*w
      c.beginPath();c.moveTo(x,y)
      for(let i=0;i<6;i++)c.lineTo(x+=(r()-.5)*49,y+=r()*21)
      c.strokeStyle=cold?'#e6feff96':'#d2391e';c.lineWidth=cold?2:6;c.stroke()
      if(!cold){c.strokeStyle='#ffbd3a';c.lineWidth=2;c.stroke()}
    }
    if(cold)for(let j=0;j<18;j++){
      c.fillStyle='#efffff1a'
      const y=r()*w
      c.beginPath();c.moveTo(0,y);c.lineTo(w,y-125);c.lineTo(w,y-110);c.lineTo(0,y+55*r());c.fill()
    }
  }
}

// Rings share vertices along the slope so snow, basalt and lava follow the same silhouette.
function mountain(s:Section,x:number,z:number,h:number,r:Random,cold:boolean){
  const n=11,phase=r()*tau,shape=Array.from({length:n},()=>.76+r()*.4)
  const ring=(radius:number,y:number):Point[]=>shape.map((k,i)=>{
    const a=i*tau/n+phase
    return [x+radius*k*Math.sin(a),y,z+radius*k*Math.cos(a)]
  })
  const foot=ring(51,-5),lip=ring(cold?2:11,h),snow=ring(20,h*.58)
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    const tone=.65+.37*Math.cos(phase+i*tau/n)
    s.tri(lip[i],lip[j],[x,h+1,z],cold?0xe8ffff:0xffdc38)
    if(cold){
      snow[i][1]+=(r()-.5)*14
    }else{
      s.face(foot[i],foot[j],lip[j],lip[i],0x50263c,tone)
      const a=lip[i],b=foot[i]
      const p:Point=[(a[0]+b[0])*.5,h*.52,(a[2]+b[2])*.5]
      s.beam(a,p,1.55,0xff4511,5,.87)
      s.beam(p,b,.87,0xff8b15,5,1.6)
      for(let k=0;k<3;k++){
        const u=(k+r())/3
        s.beam([a[0],h,a[2]],[a[0]*1.12-.12*x,h+2+r()*7,a[2]],.66,0xffb000,4,0)
        s.box(a[0]+(r()-.5)*20,h+6+u*17,a[2]+r()*8,1,1.6,1,0xff7722)
      }
    }
  }
  if(cold)for(let i=0;i<n;i++){
    const j=(i+1)%n,tone=.78+.27*Math.cos(phase+i*tau/n)
    s.face(foot[i],foot[j],snow[j],snow[i],0x7099cb,tone)
    s.face(snow[i],snow[j],lip[j],lip[i],0xe4fbff,tone)
  }
}

function glacier(s:Section,side:number,d:number,r:Random){
  mountain(s,side*(83+r()*28),d+40,38+r()*49,r,true)
  for(let i=0;i<12;i++){
    const z=d+i*8.5,x=side*(21+r()*9),h=4+r()*17
    s.beam([x,-4,z],[x-side*3,h,z+r()*4],6.7,0x54acd9,6,4)
    s.beam([x-side*3,h-1,z],[x-side*3,h+.42,z],4.8,0xe9fdff,6,4.2)
    const p=side*(14+r()*3)
    s.beam([p,-2,z],[p,.56,z],3,0xd4f4ff,7,1.6)
    for(let j=0;j<3;j++){
      const a=p+side*r()*1.8,b=z+j*1.55,top=1.8+r()*4
      s.beam([a,0,b],[a+side*.8,top,b+.65],1.12,j%2?0x6efaff:0x3f83ce,5,.15)
    }
    if(i%3===0){
      s.beam([p,0,z+4],[p,6,z+4],.22,0x343853)
      for(let j=0;j<3;j++) {
        s.beam([p,1+j*1.45,z+4],[p,5.4+j*1.45,z+4],2.3-j*.37,0x105071,7,0)
        s.beam([p,1.55+j*1.45,z+4],[p,5.55+j*1.45,z+4],2.12-j*.37,0xfaffff,7,0)
      }
    }
  }
}

function caldera(s:Section,side:number,d:number,r:Random){
  mountain(s,side*92,d+38,32+r()*27,r,false)
  for(let i=0;i<22;i++){
    const z=d+i*4.6,x=side*(23+10*r()),h=(2+18*r())*(.18+.82*Math.min(1,Math.abs(i-8)/7))
    for(let j=0;j<3;j++){
      const p=x+side*j*4,y=h*(.4+j*.43),a=z+r()*4
      s.beam([p,-3,a],[p,y,a],3.65,0x352238,6,3.37)
      s.beam([p,y,a],[p,y+.24,a],3.38,0xfe5c22,6)
      s.beam([p,y+.24,a],[p,y+1.3,a],3.38,0x493043,6,2.84)
    }
    const p=side*(13+r()*2.6)
    s.beam([p,-1.7,z],[p+side*r(),r()*4,z],1.9,0x241d30,5,.7)
    for(let j=0;j<7;j++)s.floor(side*(13+r()*19),-.48,z+r()*4,.2+r(),.5+r()*4,0xffcf30)
    if(i%5===0){
      s.beam([side*18,-1,z],[side*18,6,z],1.65,0xff411e,7,.32)
      s.beam([side*18,-1,z],[side*17,4,z],1.22,0xffd429,7,.1)
    }
  }
}

function rainforest(s:Section,side:number,d:number,r:Random){
  for(let i=0;i<18;i++){
    const x=side*(19+r()*27),z=d+i*5.6,h=10+20*r(),top=x+side*(r()-.6)*9
    s.beam([x,-2,z],[top,h,z],2.5,0x492e28,7,1.1)
    for(let k=0;k<6;k++){
      const a=tau*k/6,b=top+Math.cos(a)*7,t=z+Math.sin(a)*7,y=h+r()*6
      s.beam([top,h*.74,z],[b,y,t],.9,0x412620,5,.42)
      s.beam([b,y-4,t],[b,y,t],3,0x064d38,7,8)
      s.beam([b,y,t],[b,y+4,t],8,k%2?0x45a43f:0x1c8052,7,2)
    }
    const p=side*(13+r()*3),a=z+2
    s.beam([p,-1,a],[p,.4,a],3.8,0x244f34,6,3)
    for(let k=0;k<13;k++){
      const ang=k*2.4,h=1+r()*3,b=p+Math.sin(ang)*2,t=a+Math.cos(ang)*2
      const tip:Point=[b,h,t]
      s.tri([p,.3,a],tip,[b+.7,h*.6,t+.48],k%2?0x6ec836:0x00a56e)
      s.tri([p,.3,a],tip,[b-.7,h*.6,t-.48],0x137541)
      if(k%5===0)s.beam([b,h-.7,t],tip,.31,k%2?0xff4525:0xffbd21,4,.01)
    }
  }
  const x=side*20,z=d+46
  for(let i=0;i<7;i++){
    s.box(x,1.38*i,z,13-i,1.39,21-i*1.9,i%2?0x496058:0x657460)
    s.box(x,1.38*i+.62,z,13.43-i,.28,21.4-i*1.9,0x9ca248)
  }
  s.box(x,10.2,z,6,3.6,8,0x545446)
  s.box(x-side*3,10,z,.16,2.6,2.8,0x122b31)
  for(const t of [-2,2])s.box(x-side*3.25,10,z+t,.52,3.7,.6,0xffb42a)
  s.box(x,12.3,z,7,1,9,0x68863f)
  // Cascades fall from the cliff into a pool beside the track.
  const q=d+74
  s.box(side*28,8,q,13,21,17,0x245645)
  for(let j=0;j<9;j++){
    const p=side*(21+r()),t=q+j-4
    s.beam([p,18.6,t],[p-side*4,0,t],.78,j%3?0x67dce5:0xd8ffff,5,1.12)
    s.beam([p-side*4,-1,t],[p-side*4,.74+r(),t],2,0xe1faff,6,.5)
  }
}

export function landscape(s:Section,key:Region,d:number,r:Random){
  const {edge,line,accent}=regions[key]
  for(const side of [-1,1]){
    if(key==='glacier')glacier(s,side,d,r)
    if(key==='volcano')caldera(s,side,d,r)
    if(key==='jungle')rainforest(s,side,d,r)
    for(let t=d;t<d+100;t+=5){
      s.box(side*11.74,-.24,t+2.5,1.25,.75,5,edge)
      s.floor(side*11.64,.143,t+2.5,.38,4.81,accent)
      s.floor(side*10.85,.015,t+2.5,.16,5,line)
      if(t%15===0){
        s.box(side*12.2,1,t,.21,2,.21,edge)
        s.box(side*12.2,1.82,t,.32,.39,.32,accent)
      }
    }
  }
  for(let t=d;t<d+100;t+=5)for(let x=-8;x<=8;x+=4)s.floor(x,.012,t+2,.09,1.45,line)
  if(d%300===100){
    for(let side of [-1,1]){
      const p=13*side
      s.beam([p,0,d],[p,14,d],1.22,edge,6,.84)
      for(const h of [4,5,12])s.beam([p,h,d],[p,h+.3,d],1.34,accent,6)
    }
    s.box(0,13,d,27,1.42,1.6,edge)
    s.box(0,13.8,d,27,.2,1.7,accent)
    for(let j=-11;j<=11;j+=2){
      const h=1+r()*3
      if(key==='jungle'){
        s.beam([j-1,12.6,d],[j,12-h,d],.09,0x457c1e)
        s.beam([j,12-h,d],[j+1,12.6,d],.09,0x457c1e)
      }else s.beam([j,12.4,d],[j,12-h,d],.77,accent,5,0)
    }
  }
}
