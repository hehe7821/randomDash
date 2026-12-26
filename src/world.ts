import * as T from 'three'
import type {Track} from './race'
import {landscape,paintCourse,paintSky,regions} from './landscapes'

// Scenery is described in course coordinates: lateral, elevation, metres from start.
type Point = [number, number, number]
const tau = Math.PI * 2
const blue = 0x194bee, navy = 0x142854, ice = 0xfffce8, orange = 0xff662c
const aqua = 0x0fcae5, gold = 0xffca33, steel = 0xc5e4ed
const mix = (a: Point, b: Point, f: number): Point =>
  [a[0] + (b[0]-a[0])*f, a[1] + (b[1]-a[1])*f, a[2] + (b[2]-a[2])*f]

function generator(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')!
}

function texture(ctx: CanvasRenderingContext2D) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

function summerSky(scene: T.Scene) {
  const r = generator(480)
  const w = 3072, h = 896
  const c = surface(w,h)
  const sky = c.createLinearGradient(0,0,0,782)
  sky.addColorStop(0,'#1732ab')
  sky.addColorStop(.45,'#0c62ed')
  sky.addColorStop(.75,'#28aeff')
  sky.addColorStop(.95,'#8fe6ff')
  sky.addColorStop(1,'#d0f5ff')
  c.fillStyle = sky
  c.fillRect(0,0,w,h)
  for (let n=0; n<54; n++) {
    const cx = w*r(), cy = 405 + r()*355
    const size = 13 + r() * (785 - cy) * .18
    // Paint the same cluster on both sides of the panorama seam.
    const puffs = Array.from({length:15}, (_,i) => {
      const x = i/7 - 1
      return {x: x*size*2.7, y: -size*(1-x*x)*r(), rad: size*(.15+r()*.32+(1-x*x)*.54)}
    })
    for (const x of [cx, cx<w/2 ? cx+w : cx-w]) {
      if (x < -300 || x > w+300) continue
      const tint = c.createLinearGradient(0,cy-size*1.1,0,cy+size*.7)
      tint.addColorStop(0,'#ffffff')
      tint.addColorStop(.58,'#effaff')
      tint.addColorStop(.63,'#d5edff')
      tint.addColorStop(1,'#a7d9ff')
      c.fillStyle = tint
      c.globalAlpha = .58 + size*.006
      c.beginPath()
      for (const p of puffs) {
        c.moveTo(x+p.x+p.rad, cy+p.y)
        c.ellipse(x+p.x,cy+p.y,p.rad,p.rad*.88,0,0,tau)
      }
      c.fill()
    }
  }
  c.globalAlpha = 1
  const haze = c.createLinearGradient(0,690,0,768)
  haze.addColorStop(0,'#caf0ff00')
  haze.addColorStop(1,'#caf0ff')
  c.fillStyle = haze
  c.fillRect(0,690,w,h)
  const dome = new T.Mesh(
    new T.SphereGeometry(80,48,24,0,tau,0,Math.PI*h/1536),
    new T.MeshBasicMaterial({map:texture(c), fog:false, depthTest:false,depthWrite:false,side:T.BackSide,toneMapped:false})
  )
  dome.frustumCulled = false
  dome.renderOrder = -1000
  dome.onBeforeRender = (_renderer,_scene,camera) => {
    dome.matrixWorld.copyPosition(camera.matrixWorld)
  }
  scene.background = new T.Color(0xcaf0ff)
  scene.add(dome)
  return dome
}

function asphalt() {
  const c = surface(768,768)
  const r = generator(629)
  const pixels = c.createImageData(768,768)
  for(let x=0; x<768; x++) {
    const wear = 2*Math.cos(tau*x/192) - 3*Math.cos(tau*x/96) + r()*2
    for (let y=0; y<768; y++) {
      const n = (r()+r()-1)*13 + wear
      const i = (y*768+x)*4
      pixels.data[i]=76+n
      pixels.data[i+1]=88+n
      pixels.data[i+2]=114+n
      pixels.data[i+3]=255
    }
  }
  c.putImageData(pixels,0,0)
  const shade = c.createLinearGradient(0,0,768,0)
  shade.addColorStop(0,'#081b4680')
  shade.addColorStop(.1,'#081b4600')
  shade.addColorStop(.93,'#081b4600')
  shade.addColorStop(1,'#081b4660')
  c.fillStyle=shade
  c.fillRect(0,0,768,768)
  for (let i=0;i<480;i++) {
    c.fillStyle = i%2 ? '#ffffff12' : '#121c3420'
    c.fillRect(r()*768,r()*740,1+r()*2,4+r()*24)
  }
  return texture(c)
}

// Each 8:1 panel has its own gutter to avoid color bleed when viewed obliquely.
function sponsorAtlas() {
  const c = surface(1024, 2048)
  const r = generator(822)
  const rows = ['DASH', '', 'START', 'FINISH', 'DASH', '', '', 'GO!', ...Array.from({length:8},(_,i)=>(i+1)*100+' M')]
  for (let i=0; i<rows.length; i++) {
    c.save()
    c.translate(0,i*128)
    const white = '#fffaeb', yellow='#ffca24'
    const bg = i===4 || i===2 ? '#ff6026' : i>=8 ? '#0c2552' : '#144aff'
    c.fillStyle = bg
    c.fillRect(0,0,1024,128)
    if (i===5 || i===6) {
      c.fillStyle = i===6 ? '#081f54' : '#ff591c'
      c.fillRect(0,0,1024,128)
      for(let j=0;j<6;j++) {
        c.fillStyle = i===6 ? '#42d9ff' : '#fff2db'
        c.fillRect(0,j*20+7,1024,2)
        for(let k=0;k<59;k++) {
          const x = k*17+12+r()*2, y=j*20+12+r()*3
          if(r()<.07) continue
          c.fillStyle = ['#2258ff','#ffce13','#f75b3a','#2dfaff','#fff5ee'][Math.floor(r()*5)]
          c.fillRect(x-6,y,12,11)
          c.fillStyle = ['#381e5d','#824636','#f7c38b','#fabf87'][Math.floor(r()*4)]
          c.fillRect(x-4,y-6,8,8)
          c.fillStyle = r()<.4 ? white : '#50355c'
          c.fillRect(x-5,y-8,10,4)
        }
      }
    } else if (i===1) {
      for(let j=0;j<10;j++) {
        c.fillStyle = j%2 ? yellow : white
        c.beginPath()
        const x=j*102+8
        c.moveTo(x,12)
        c.lineTo(x+44,12)
        c.lineTo(x+88,64)
        c.lineTo(x+44,116)
        c.lineTo(x,116)
        c.lineTo(x+44,64)
        c.fill()
      }
    } else {
      for (const start of [0,768]) {
        for(let j=0; j<8; j++) for(let k=0;k<4;k++) {
          c.fillStyle = (j+k)%2 ? white : '#10244b'
          c.fillRect(start+j*32,k*32,32,32)
        }
      }
      c.translate(512,64)
      c.transform(1,0,-.2,1,0,0)
      c.textAlign='center'
      c.font='1000 124px Arial Black, Arial, sans-serif'
      c.fillStyle = '#101d47'
      c.fillText(rows[i], 5,51,460)
      c.fillStyle = i===3 || i===7 ? yellow : white
      c.fillText(rows[i], 0,45,460)
    }
    c.restore()
  }
  return texture(c)
}

// One vertex-coloured mesh and one sign mesh per course section. Static faces
// use baked directional tints instead of per-object transforms and shadow maps.
export class Section {
  private points:number[]=[]
  private shades:number[]=[]
  private panels:number[]=[]
  private uvs:number[]=[]
  private tint=new T.Color()
  tri(a:Point,b:Point,c:Point,color:number,light=1) {
    this.points.push(a[0],a[1],-a[2],b[0],b[1],-b[2],c[0],c[1],-c[2])
    const {r,g,b:blue} = this.tint.setHex(color).multiplyScalar(light)
    for(let i=0;i<3;i++) this.shades.push(r,g,blue)
  }
  face(a:Point,b:Point,c:Point,d:Point,color:number,light=1) {
    this.tri(a,b,c,color,light)
    this.tri(c,d,a,color,light)
  }
  stripedFlag(base:Point,tip:Point,topTip:Point,top:Point,color:number,low:number,high:number) {
    // Shared edges keep the stripe flush without overlapping the fabric.
    const leftLow=mix(base,top,low), rightLow=mix(tip,topTip,low)
    const leftHigh=mix(base,top,high), rightHigh=mix(tip,topTip,high)
    this.face(base,tip,rightLow,leftLow,color)
    this.face(leftLow,rightLow,rightHigh,leftHigh,ice)
    this.face(leftHigh,rightHigh,topTip,top,color)
  }
  sign(a:Point,b:Point,c:Point,d:Point,row:number,flip=false) {
    for(const v of [a,b,c,c,d,a]) this.panels.push(v[0],v[1],-v[2])
    const l=flip?.992:.008, h=1-l, bottom=1-(row+.956)/16, top=1-(row+.044)/16
    this.uvs.push(l,bottom,h,bottom,h,top,h,top,l,top,l,bottom)
  }
  floor(x:number,y:number,z:number,w:number,l:number,color:number) {
    this.face([x-w/2,y,z-l/2],[x+w/2,y,z-l/2],[x+w/2,y,z+l/2],[x-w/2,y,z+l/2],color)
  }
  box(x:number,y:number,z:number,w:number,h:number,l:number,color:number) {
    const x0=x-w/2,x1=x+w/2,y0=y-h/2,y1=y+h/2,z0=z-l/2,z1=z+l/2
    this.floor(x,y1,z,w,l,color)
    this.floor(x,y0,z,w,l,this.tint.setHex(color).multiplyScalar(.44).getHex())
    this.face([x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],color,.88)
    this.face([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],color,.65)
    this.face([x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1],color,.97)
    this.face([x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1],color,.61)
  }
  beam(from:Point,to:Point,radius:number,color:number,sides=5,tip=radius) {
    const dir = new T.Vector3(...to).sub(new T.Vector3(...from)).normalize()
    const u = new T.Vector3(...(Math.abs(dir.y)>.8 ? [1,0,0] : [0,1,0])).cross(dir).normalize()
    const v = new T.Vector3().crossVectors(dir,u)
    const ring = (p: Point, radius: number, a:number): Point =>
      new T.Vector3(...p).addScaledVector(u,Math.cos(a)*radius).addScaledVector(v,Math.sin(a)*radius).toArray()
    for(let i=0; i<sides; i++) {
      const a=i*tau/sides, b=(i+1)*tau/sides
      const p=ring(from,radius,a), q=ring(from,radius,b), m=ring(to,tip,b), n=ring(to,tip,a)
      this.face(p,q,m,n,color,.8+Math.cos(a+.6)*.23)
      if (tip) this.tri(m,n,to,color)
    }
  }
  attach(root:T.Object3D,paint:T.Material,print:T.Material) {
    if (this.points.length) {
      const shape = new T.BufferGeometry()
      shape.setAttribute('position',new T.Float32BufferAttribute(this.points,3))
      shape.setAttribute('color',new T.Float32BufferAttribute(this.shades,3))
      const mesh=new T.Mesh(shape,paint)
      mesh.castShadow=true
      root.add(mesh)
    }
    if (this.panels.length) {
      const shape = new T.BufferGeometry()
      shape.setAttribute('position',new T.Float32BufferAttribute(this.panels,3))
      shape.setAttribute('uv',new T.Float32BufferAttribute(this.uvs,2))
      root.add(new T.Mesh(shape,print))
    }
  }
}

function floodlights(s:Section,x:number,z:number) {
  const side = Math.sign(x)
  s.beam([x,0,z],[x,25,z],.44,steel,6,.24)
  s.box(x,25,z,.55,3.8,7.2,navy)
  for (let j=-3;j<=3;j++) for(let k=-1;k<=1;k++)
    s.box(x-.3*side,25+k*1.17,z+j,.28,.97,.78,0xffffff)
}

function stands(s:Section,side:number,z:number) {
  const p=(x:number,y:number,t:number):Point=>[side*x,y,z+t]
  const tier=(x:number,y:number,w:number,h:number,row:number) => {
    s.sign(p(x,y,-10),p(x,y,10),p(x+w,y+h,10),p(x+w,y+h,-10),row,side>0)
  }
  s.box(25*side,3.4,z,6,7,20,navy)
  s.box(16.5*side,.71,z,3,1.5,20,steel)
  tier(14.98,.25,0,1.15,1)
  tier(16,1.46,6,4,5)
  s.box(20.7*side,5.68,z,3.3,.56,20,ice)
  s.box(20.6*side,6.43,z,3,1.2,20,0x101f42)
  tier(19.06,5.94,0,1.04,z%40===0 ? 4 : 0)
  tier(19.2,7.04,6,3.9,6)
  s.box(26*side,11,z,2,2.2,20,navy)
  s.box(25*side,11.55,z,.17,.5,20,orange)
  s.box(23*side,12.18,z,3.9,.32,20,steel)
  s.box(23.1*side,13.4,z,3.7,2.1,20,0x276195)
  for (let j=-10;j<10;j+=4) {
    s.box(21.25*side,13.4,z+j,.12,2.1,.18,ice)
    s.box(21.2*side,14.25,z+j+2,.1,.09,3.95,aqua)
  }
  for (const t of [-10,0]) {
    s.beam(p(16,1.5,t),p(22,5.56,t),.27,steel,4)
    s.beam(p(19.2,7.16,t),p(25.2,11.02,t),.26,steel,4)
    s.beam(p(21,6,t),p(26,18,t),.22,ice)
    s.beam(p(26,18,t),p(15,16,t),.07,steel)
    s.beam(p(26,18,t),p(29,13.8,t),.07,steel)
    s.beam(p(21.4,11,t),p(15,15.7,t),.16,steel)
    const color = t === 0 ? orange : blue
    s.beam(p(26,18,t),p(26,21,t),.075,ice)
    s.stripedFlag(p(26,19,t),p(25.3,18.72,t+3),p(25.3,20.72,t+3),p(26,21,t),color,.19,.35)
  }
  s.face(p(14,16,-10),p(14,16,10),p(30,14,10),p(30,14,-10),0x97b8d2)
  s.box(14*side,15.93,z,.44,.64,20,ice)
  s.box(13.77*side,15.85,z,.08,.32,20,blue)
  for(let j=-10;j<10;j+=2.5) {
    s.beam(p(14,15.5,j),p(29,13.68,j),.15,steel,4)
    s.box(14.8*side,15.18,z+j+1.25,.35,.13,1.9,0xffffff)
  }
}

function grid(s:Section,d:number,finish:boolean) {
  const main = finish ? orange : blue
  s.floor(0,.026,d,24,2.58,main)
  for(let col=0; col<40; col++) for(let row=0;row<3;row++) {
    s.floor(col*.6-11.7,.03,d+(row-1)*.6,.6,.6,(col+row)%2 ? ice : 0x111c33)
  }
  const gate = finish ? d : -4
  for (const side of [-1,1]) {
    const x=side*12.8
    s.box(x,4.4,gate,1.44,8.8,1.8,navy)
    s.box(x,1.1,gate,1.84,2.2,2.4,main)
    s.box(x,5,gate,.76,6.8,2.04,ice)
    for(let j=0;j<5;j++) s.box(x,3+j*.7,gate,1.54,.25,2.12,j%2 ? main : navy)
    s.beam([x,5,gate],[side*9,7.22,gate],.25,steel)
    s.box(x,8.69,gate,1.84,.54,2.18,gold)
    s.beam([x,8.6,gate],[x,13.4,gate],.075,steel)
    s.face([x,11,gate],[x,13.4,gate],[x+side*3.7,12.7,gate+1],[x+side*3.7,10.3,gate+1],main)
  }
  s.box(0,7.55,gate,25,2.85,1.5,navy)
  s.box(0,9,gate,26.8,.18,1.95,ice)
  s.box(0,6.06,gate,25,.2,1.74,main)
  for (const sign of [-1,1]) {
    const z=gate+.775*sign
    s.sign([-11.92,6.29,z],[11.92,6.29,z],[11.92,8.85,z],[-11.92,8.85,z],finish ? 3 : 2,sign>0)
  }
  if (!finish) {
    s.box(0,5.53,gate,6.3,1.12,1.05,navy)
    for (let j=-2;j<=2;j++)
      s.beam([j*1.19,5.53,gate-.6],[j*1.19,5.53,gate+.6],.36,0x2ffdb9,12)
  }
}

function stadium(s:Section) {
  for (const side of [-1,1]) {
    for(let z=-60;z<100;z+=20) stands(s,side,z)
    for(let z=-50;z<=100;z+=60) floodlights(s,side*16.8,z)
  }
  // The rear façade frames the pack in the front-facing tracking shot.
  s.box(0,5.6,-52,34,13,5,navy)
  s.box(0,12,-52,37,1,6,ice)
  s.box(0,7,-52,36,.56,6,orange)
  s.sign([-16,7.45,-49.47],[16,7.45,-49.47],[16,11.47,-49.47],[-16,11.47,-49.47],0,true)
  for (let x=-15;x<=15;x+=3) {
    s.box(x,3,-49,2.8,5.8,.44,0x325086)
    s.box(x,5.52,-48.75,2.8,.15,.1,aqua)
    s.box(x,3,-48.74,2.8,.15,.1,0x5379c1)
  }
  grid(s,0,false)
}

function palm(s:Section,x:number,d:number,h:number,r:()=>number) {
  const lean = r()*2-1
  const top:Point = [x+lean,h,d+.7]
  s.beam([x,0,d],top,.32,0xa46745,6,.15)
  for(let n=0;n<9;n++) {
    const a=n*2.4, u=Math.cos(a), v=Math.sin(a)
    const l=2.7+r(), y=1.7-r()*1.4, w=.46+r()*.32
    const mid:Point = [x+lean+l*u*.48,h+y,d+.7+l*v*.48]
    const end:Point = [x+lean+l*u,h+y-1.36,d+.7+l*v]
    const color=[0x12b772,0x7bdb4f,0x20a85d][n%3]
    for(const sign of [-1,1]) {
      const edge:Point = [mid[0]-w*v*sign,mid[1]-.44,mid[2]+w*u*sign]
      s.tri(top,edge,mid,color,sign>0 ? .66 : .91)
      s.tri(mid,edge,end,color,sign>0 ? .85 : 1.3)
    }
  }
}

function peak(s:Section,x:number,z:number,h:number,w:number,r:()=>number) {
  const n = 11
  const foot:Point[]=[], cliff:Point[]=[], tip:Point[]=[]
  for(let i=0;i<n;i++) {
    const a = i*tau/n, u=Math.cos(a)*w, v=Math.sin(a)*w*1.34
    foot.push([x+u,-5,z+v])
    cliff.push([x+u*.73,h*(.41+r()*.29),z+v*.73])
    tip.push([x+u*.36+2,h*(.82+r()*.15),z+v*.29])
  }
  for(let i=0;i<n;i++) {
    const j=(i+1)%n, k=.68+r()*.4
    s.face(foot[i],foot[j],cliff[j],cliff[i],0x6089a2,k)
    s.tri(cliff[i],cliff[j],tip[j],0x399d84,k)
    s.tri(tip[j],tip[i],cliff[i],0x4cb586,k)
    s.tri(tip[i],tip[j],[x,h,z],0x91ce63,k)
  }
}

function bridge(s:Section) {
  for(const side of [-1,1]) {
    const x=side*14.4
    for(const d of [340,460,580]) {
      s.box(x,12,d,1.7,36,2.55,0x0770bb)
      s.box(x-side*.9,17,d,.14,28,1.42,aqua)
      s.box(x,29,d,1.9,.45,2.7,ice)
      s.box(x,30.5,d,2.1,1.06,2.98,orange)
      s.box(x,31.3,d,.44,.66,.44,gold)
      s.beam([x,14,d],[x*.55,21,d],.65,0x1bbdd7,6)
      if(side===1) {
        s.box(0,21,d,28,1.24,2,0x0999d4)
        s.box(0,21.65,d,28,.12,2.2,ice)
      }
    }
    const curve = (d:number):Point=>[x, 6+23*Math.pow(((d+20)%120-60)/60,2),d]
    for(let d=280;d<640;d+=6) {
      s.beam(curve(d),curve(d+6),.19,ice,5)
      s.beam([x,0,d],curve(d),.074,steel,4)
    }
    s.box(x,-1.15,460,2.9,2.25,360,steel)
    s.box(side*15.95,-.68,460,.18,.48,360,blue)
  }
}

function roadSection(s:Section,start:number,r:()=>number) {
  for (let d=start;d<start+100;d+=10) {
    const span=d>=280 && d<640, arena=d<90 || d>=830
    for(const side of [-1,1]) {
      if (!span) {
        s.floor(side*23,-.12,d+5,22,10,arena ? 0x48936c : 0x8bcc4a)
        s.box(side*33.7,-2.21,d+5,.8,4.2,10,0xc19973)
      }
      const x=side*12.6
      s.box(x,.12,d+5,.92,1.68,10,steel)
      s.box(x,.95,d+5,.96,.13,10,ice)
      const sx=side*12.11
      const row=d%50===0 ? 1 : d%30===0 ? 4 : 0
      s.sign([sx,.12,d],[sx,.12,d+10],[sx,.88,d+10],[sx,.88,d],row,side>0 && row!==1)
      // Narrow kerbs, a white shoulder and a coloured apron on either side.
      s.floor(side*11.47,.012,d+5,1.26,10,blue)
      s.floor(side*10.83,.018,d+5,.13,10,ice)
      for (let j=0; j<10; j+=2.5)
        s.floor(side*11.9,.02,d+j+1.25,.48,2.5,j%5 ? orange : ice)
      for(const j of [0,1.6,3.2]) {
        s.face([side*9.62,.012,d+j],[side*10.52,.012,d+j+.52],
          [side*10.52,.012,d+j+1.3],[side*9.62,.012,d+j+.78],0x91b1d5)
      }
      if(!span && !arena) {
        palm(s,side*(19+r()*9),d+6,5+r()*5,r)
        s.beam([side*29,0,d+2],[side*29,1+r()*2,d+3],4,0x24a86b,6,1.9)
      }
      if (d%30===0 && !span) {
        const pole=side*14
        s.beam([pole,0,d],[pole,5.36,d],.066,steel,5)
        const a:Point=[pole,2.24,d], b:Point=[pole+.62*side,2.7,d+1.5]
        const c:Point=[b[0],5.06,b[2]], e:Point=[pole,5.36,d]
        s.stripedFlag(a,b,c,e,d%60===0 ? orange : blue,.54,.68)
      }
      if (d>0 && d<=800 && d%100===0) {
        const x=side*14
        s.box(x,2.5,d,.18,5,.18,steel)
        s.box(x,4.58,d,5.14,1.47,.32,orange)
        s.sign([x-2.52,3.97,d-.17],[x+2.52,3.97,d-.17],[x+2.52,5.2,d-.17],[x-2.52,5.2,d-.17],d/100+7)
      }
      if (d>=830 && d<1010 && (d-830)%20===0) stands(s,side,d+10)
      if (d>=830 && d%60===0) floodlights(s,side*16.8,d)
    }
    for (let x=-8;x<=8;x+=4) {
      s.floor(x,.009,d+2,.115,1.95,0xd8e3ec)
      s.floor(x,.009,d+7,.115,1.95,0xd8e3ec)
    }
  }
}

function desertSky(){
  const c=surface(3072,896),g=c.createLinearGradient(0,0,0,775)
  g.addColorStop(0,'#285a9d');g.addColorStop(.54,'#488bc1')
  g.addColorStop(.79,'#efb392');g.addColorStop(.935,'#ffce81');g.addColorStop(1,'#ffd99c')
  c.fillStyle=g;c.fillRect(0,0,3072,896)
  const glow=c.createRadialGradient(935,636,45,935,636,290)
  glow.addColorStop(0,'#fff9ae');glow.addColorStop(.27,'#ffcf6f8c');glow.addColorStop(1,'#ffb55700')
  c.fillStyle=glow;c.fillRect(0,0,3072,896)
  c.fillStyle='#fffbd7';c.beginPath();c.arc(935,636,49,0,tau);c.fill()
  const rand=generator(990)
  for(let j=0;j<65;j++){
    c.fillStyle=j%3?'#ffebba4d':'#f6865f30'
    c.beginPath();c.ellipse(3072*rand(),460+rand()*280,22+rand()*150,1+rand()*5,-.03,0,tau);c.fill()
  }
  return texture(c)
}

function sandTrack(){
  const c=surface(768,768),r=generator(210)
  const pixels=c.createImageData(768,768)
  for(let y=0;y<768;y++)for(let x=0;x<768;x++){
    const i=(y*768+x)*4
    const ripple=Math.sin(y*tau/24+x*.17+Math.sin(x*.04+y*tau/128)*2.8)
    const groove=Math.cos(x*.196+Math.sin(y*tau/384)*.38)
    const grain=(r()+r()-1)*19+6*ripple+4*groove-Math.pow((x-384)/384,6)*32
    pixels.data.set([225+grain,151+grain,80+grain,255],i)
  }
  c.putImageData(pixels,0,0)
  for(let j=0;j<1450;j++){
    c.fillStyle=j%2?'#ffe6a645':'#7d372d24'
    c.fillRect(r()*768,r()*768,1+r()*4,1+r()*6)
  }
  for(const x of [59,74,694,709])for(let y=0;y<768;y+=8){
    c.fillStyle='#6b2f1830';c.fillRect(x-4,y,8,4)
  }
  return texture(c)
}

function pyramid(s:Section,x:number,d:number,w:number){
  const corners:Point[]=[[x-w,-1,d-w],[x+w,-1,d-w],[x+w,-1,d+w],[x-w,-1,d+w]]
  const tip:Point=[x,w*1.42,d]
  for(let i=0;i<4;i++){
    const a=corners[i],b=corners[(i+1)%4],light=[.93,1.22,.69,.48][i]
    for(let j=0;j<17;j++){
      const u=j/19,v=(j+1)/19
      s.face(mix(a,tip,u),mix(b,tip,u),mix(b,tip,v),mix(a,tip,v),j%3?0xf4b656:0xeaaa53,light)
    }
    s.tri(mix(a,tip,17/19),mix(b,tip,17/19),tip,0xffeb90,light)
  }
}

function desertSection(s:Section,d:number,r:()=>number){
  const lapis=0x155470,brick=0xb5512d,sand=0xffcb73
  for(const side of sidesOfTrack){
    // Wind-carved sandstone mesas, with irregular shelves at each stratum.
    const x=side*(80+55*r()),z=d+100*r(),h=25+50*r(),width=19+30*r()
    let base:Point[]=[]
    const edges=Array.from({length:12},()=>.83+r()*.28)
    for(const [level,size,tint] of [[-.3,1.5,0xd76e40],[.42,.83,0xd87840],[.48,.81,0xffab59],[.55,.72,0xad4835],[.91,.58,0xc05637],[.95,.62,0xff9856],[1,.61,0xec7444]]){
      const ring:Point[]=edges.map((k,i)=>[x+Math.sin(tau*i/12)*size*k*width,level*h,z+Math.cos(tau*i/12)*size*k*width])
      if(base.length)for(let i=0;i<12;i++){
        const j=(i+1)%12
        s.face(base[i],base[j],ring[j],ring[i],tint,.8+.28*Math.sin(i*.524))
        if(level===1)s.tri(ring[i],ring[j],[x,h,z],sand)
      }
      base=ring
    }
    if((d/100+(side===1?1:0))%2===0)pyramid(s,side*(51+r()*8),d+48,24+r()*10)
    for(let j=0;j<7;j++){
      const offset=d+15*j,crest=side*(22+16*r()),height=2+r()*6
      // Transverse ridges with a sharp lip and a long sunlit slope.
      const tip:Point=[crest,height,offset]
      const left:Point=[side*12.5,-.24,offset-26],right:Point=[side*12.5,-.24,offset+19]
      const back:Point=[side*74,0,offset]
      s.tri(left,right,tip,side===1?0xfbc063:0xf6b356)
      s.tri(tip,back,left,0xffd17c);s.tri(tip,right,back,0xd97f40)
    }
    for(let j=0;j<10;j++){
      const t=d+j*10,edge=side*11.7
      s.floor(side*10.87,.018,t+5,.14,10,ice)
      s.floor(edge,.014,t+5,1.4,10,lapis)
      for(let k=0;k<4;k++)s.floor(side*11.85,.02,t+1.25+k*2.5,.78,2.5,k%2?brick:sand)
      for(const p of [0,1.2,2.4])s.face([side*9.94,.02,t+p],[side*10.56,.02,t+p+.48],
        [side*10.56,.02,t+p+.92],[side*9.94,.02,t+p+.44],0xffe5a3)
      if(j%2===0){
        const bx=side*13
        s.box(bx,1.42,t,.16,3.2,.16,0x6b3733)
        s.stripedFlag([bx,1.45,t],[bx+side*.42,1.2,t+2.4],[bx+side*.42,2.62,t+2.4],[bx,2.87,t],j%4?brick:lapis,.23,.39)
      }
      if(j===1||j===7)palm(s,side*(16+r()*2),t,6+r()*4,r)
      for(let k=0;k<4;k++){
        const size=.2+r()*.95
        s.beam([side*(13.4+r()*4),-.45,t+k*2],[side*(14+r()*3),size*.68,t+k*2],size,0xa94827,6,size*.52)
      }
    }
    for(const t of [d+4,d+92]){
      const p=side*15.5
      s.box(p,1,t,4.2,2.4,4.2,brick)
      s.box(p,2.25,t,3.8,.49,3.8,sand)
      s.beam([p,2.5,t],[p,15,t],2.22,0xe19649,4,1.2)
      for(const y of [3,4,11.5,13.8])s.beam([p,y,t],[p,y+.57,t],2.56-y*.085,lapis,4)
      s.beam([p,15,t],[p,18,t],1.32,gold,4,0)
    }
  }
  if(d===200||d===500||d===800){
    // Monumental gates frame the circuit without obscuring the runners.
    for(const side of sidesOfTrack){
      const x=side*16
      s.box(x,8,d,6,16,5,0xcb7134)
      s.box(x,15.6,d,7,1.7,6,lapis)
      s.box(x,16.7,d,7.3,.56,6.25,sand)
      s.box(side*12.96,9,d,.2,10,1.75,brick)
    }
    s.box(0,15,d,28,2.8,4,0xc4652e)
    s.box(0,16.6,d,28,.55,4.4,gold)
    s.box(0,13.63,d,28,.4,4.4,lapis)
    for(const sign of sidesOfTrack){
      s.beam([0,15,d+sign*2],[0,15,d+sign*2.32],1.64,0xffce46,24)
      for(const side of sidesOfTrack)for(let j=0;j<7;j++)
        s.box(side*(2.55+j*1.42),15+j*.085,d+sign*2.12,1.29,1.93-j*.21,.21,j%2?0x37c6bc:lapis)
    }
  }
  for(let t=d;t<d+100;t+=5)for(let x=-8;x<=8;x+=4)s.floor(x,.011,t+2,.1,1.66,0xffdaa0)
}
const sidesOfTrack=[-1,1]

export function createWorld(scene:T.Scene) {
  const r = generator(73147)
  const sky = summerSky(scene)
  scene.fog = new T.Fog(0xcaf0ff,45,270)
  const sun = new T.DirectionalLight(0xfff2cd,1.95)
  sun.castShadow=true
  sun.shadow.mapSize.set(1536,1536)
  sun.shadow.bias=-.0004
  Object.assign(sun.shadow.camera,{left:-28,right:28,bottom:-28,top:28,near:.1,far:92})
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun.target)
  const edge = new T.DirectionalLight(0xd2efff,.65)
  edge.position.set(4,7,-9)
  scene.add(new T.HemisphereLight(0xfffaff,0xb9dafc,1.95), sun, edge)
  const paint = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  const print = new T.MeshBasicMaterial({map:sponsorAtlas(),side:T.DoubleSide,toneMapped:false})
  const roadTexture = asphalt()
  const coastSky=sky.material.map
  const coast=new T.Group(),alternate=new T.Group()
  scene.add(coast,alternate)
  alternate.visible=false
  roadTexture.repeat.set(1,50)
  const road = new T.Mesh(new T.PlaneGeometry(24.4,1200),new T.MeshBasicMaterial({map:roadTexture,toneMapped:false}))
  road.rotation.x = -Math.PI/2
  road.position.z = -500
  scene.add(road)
  const shadows = new T.Mesh(road.geometry,new T.ShadowMaterial({color:0x031537,opacity:.46,depthWrite:false}))
  shadows.rotation.x=-Math.PI/2
  shadows.position.set(0,.032,-500)
  shadows.receiveShadow=true
  scene.add(shadows)
  const sea = new Section()
  sea.floor(0,-4,-0+500,680,1800,0x10b9d1)
  for(let i=0;i<980;i++) {
    const x=r()*380-190,z=r()*1340-170
    sea.floor(x,-3.99,z,.25+r()*4,.08+r()*.18,i%3===0 ? 0xaffbf8 : 0x59dfec)
  }
  sea.attach(coast,paint,print)
  const start = new Section()
  stadium(start)
  start.attach(coast,paint,print)
  const span = new Section()
  bridge(span)
  span.attach(coast,paint,print)
  const goal = new T.Group()
  const finish = new Section()
  grid(finish,0,true)
  finish.attach(goal,paint,print)
  goal.position.z=-900
  scene.add(goal)
  for(let d=-100;d<1100;d+=100) {
    const section = new Section()
    roadSection(section,d,r)
    for(const side of [-1,1]) {
      if (side===1 || d%300!==0) peak(section,side*(94+r()*30),d+20,35+r()*62,51+r()*27,r)
      if (side===1 && (d<300 || d>=600)) peak(section,side*64,d+47,17+r()*27,31,r)
    }
    section.attach(coast,paint,print)
  }
  const motes=new Float32Array(520*3),seeds=generator(294)
  for(let i=0;i<motes.length;i++)motes[i]=seeds()
  const air=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(motes.length),3)
  air.setAttribute('position',points)
  const weather=new T.Points(air,new T.PointsMaterial({size:.087,transparent:true,opacity:.78,depthWrite:false}))
  weather.frustumCulled=false;weather.visible=false;scene.add(weather)
  let current:Track='coast',cached:Track|undefined
  let surfaceMap:T.Texture, panorama:T.Texture
  function select(track:Track){
    if(current===track)return
    current=track
    const original=track==='coast'
    const theme=track==='desert'||track==='coast'?null:regions[track]
    if(track!=='coast'&&cached!==track){
      // Keep the home scene and at most one alternate course resident.
      alternate.traverse(m=>{if(m instanceof T.Mesh)m.geometry.dispose()})
      alternate.clear()
      surfaceMap?.dispose();panorama?.dispose()
      if(track==='desert'){
        surfaceMap=sandTrack();panorama=desertSky()
      }else{
        const roadCanvas=surface(768,768),dome=surface(2048,768)
        paintCourse(roadCanvas,track,generator(327))
        paintSky(dome,track,generator(807))
        surfaceMap=texture(roadCanvas);panorama=texture(dome)
      }
      surfaceMap.repeat.set(1,50)
      const random=generator(824),ground=new Section()
      ground.floor(0,theme?-.5:-.2,500,760,1800,theme?.ground??0xeaa052)
      grid(ground,0,false)
      ground.attach(alternate,paint,print)
      for(let d=-100;d<1100;d+=100){
        const section=new Section()
        if(track==='desert')desertSection(section,d,random)
        else landscape(section,track,d,random)
        section.attach(alternate,paint,print)
      }
      cached=track
    }
    alternate.visible=!original;coast.visible=original
    road.material.map=original?roadTexture:surfaceMap
    sky.material.map=original?coastSky:panorama
    const fog=theme?.fog??(original?0xcaf0ff:0xffce91)
    scene.fog=new T.Fog(fog,current==='jungle'?24:43,current==='jungle'?154:254)
    scene.background=new T.Color(fog)
    sun.color.setHex(theme?.sun??(original?0xfff2cd:0xffd197))
    shadows.material.color.setHex(theme?.shadow??(original?0x031537:0x702414))
    weather.visible=!!theme
    weather.material.color.setHex(current==='glacier'?0xffffff:current==='jungle'?0xfaff84:0xffae31)
  }
  return {
    select,
    update(time:number,leadDistance:number,goalDistance:number) {
      const focus=Math.round(leadDistance*24)/24
      sun.target.position.z=-focus
      sun.position.set(-24,41,15-focus)
      sky.rotation.y = time*.0019
      goal.position.z = -goalDistance
      if(weather.visible){
        const rise=current==='volcano'?2.8:current==='glacier'?-2.3:.45
        for(let i=0;i<points.count;i++){
          const z=motes[3*i+2]*94
          const h=motes[3*i+1]*14+time*rise*(.62+.6*motes[3*i])
          points.setXYZ(i,motes[3*i]*38-19+Math.sin(time*1.8+i),h-Math.floor(h/14)*14,
            z-94*Math.floor((leadDistance+z+56)/94))
        }
        points.needsUpdate=true
      }
    }
  }
}
