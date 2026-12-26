import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import type {Obstacle} from './race'
type Hazard = Obstacle & {x:number}
const tau = Math.PI*2
const ink = 0x181529, cyan = 0x00faff, mud = 0x744328
const fract = (t:number) => t - Math.floor(t)

// Pre-bake the casing, diagonal hazard collar and bolts into a single mesh.
function casing() {
  const pieces:T.BufferGeometry[]=[]
  function add(g:T.BufferGeometry, tint:number) {
    const geo=g.index ? g.toNonIndexed() : g
    const c=new T.Color(tint)
    const rgb=new Float32Array(geo.getAttribute('position').count*3)
    for(let i=0;i<rgb.length;i+=3) c.toArray(rgb,i)
    geo.setAttribute('color',new T.BufferAttribute(rgb,3))
    pieces.push(geo)
  }
  const disk=(top:number,bottom:number,h:number,y:number,c:number) =>
    add(new T.CylinderGeometry(top,bottom,h,32).translate(0,y,0),c)
  disk(.741,.791,.147,.105,ink)
  disk(.557,.753,.287,.294,0x373750)
  disk(.332,.43,.116,.465,ink)
  disk(.301,.316,.085,.543,0xf5382a)
  for(let i=0;i<12;i++) {
    const theta=tau*i/12
    const stripe=new T.CylinderGeometry(.563,.741,.247,4,1,true,theta,.254)
    const p=stripe.getAttribute('position')
    for(let v=0;v<5;v++){
      const angle=theta+.254*v/4+.168
      p.setXYZ(v,.563*Math.sin(angle),p.getY(v),.563*Math.cos(angle))
    }
    stripe.computeVertexNormals()
    add(stripe.translate(0,.305,0),0xffd800)
    add(new T.CylinderGeometry(.041,.041,.062,6)
      .translate(.489*Math.sin(theta),.456,.489*Math.cos(theta)),0xc7c6d1)
  }
  return mergeGeometries(pieces)
}

// An irregular pool with a raised mud crust and a low green surface.
function bog() {
  const points:number[]=[], colors:number[]=[], faces:number[]=[]
  const segments=88
  const bands=[
    [1,.038,0x423329],[.962,.105,0x875230],[.879,.126,0x97613c],
    [.848,.072,0x6a661e],[.77,.072,0x929a29],[.55,.071,0x7d871f],[0,.069,0x919e27],
  ]
  bands.forEach(([r,h,tint],j)=>{
    const c=new T.Color(tint)
    for(let i=0;i<segments;i++){
      const angle=i*tau/segments
      const x=Math.sin(angle), z=Math.cos(angle)
      const jitter=.921+.048*Math.sin(19*angle)+.031*Math.sin(27*angle)
      const rim=j===1||j===2 ? .046*Math.sin(13*angle):0
      points.push(.85*Math.sign(x)*Math.abs(x)**.361*jitter*r,
        h+rim,-6+5.98*Math.sign(z)*Math.abs(z)**.499*(.99+.01*Math.cos(14*angle))*r)
      colors.push(c.r,c.g,c.b)
      const a=j*segments+i,b=j*segments+(i+1)%segments
      if(j>0) faces.push(a-segments,b-segments,a,b-segments,b,a)
    }
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

// Local XY becomes XZ. The point of each arrow faces the finish line (-Z).
function chevron() {
  const shape=new T.Shape()
  shape.moveTo(0,.52)
  shape.lineTo(.686,-.092)
  shape.lineTo(.686,-.497)
  shape.lineTo(0,.067)
  shape.lineTo(-.686,-.497)
  shape.lineTo(-.686,-.092)
  shape.closePath()
  return new T.ShapeGeometry(shape).rotateX(-Math.PI/2)
}

export function createHazards(scene:T.Scene) {
  const group=new T.Group()
  scene.add(group)
  const matte=new T.MeshPhongMaterial({vertexColors:true,shininess:10})
  const glossy=new T.MeshPhongMaterial({shininess:54,specular:0x555549})
  const light=new T.MeshBasicMaterial({toneMapped:false})
  const transparent=new T.MeshBasicMaterial({transparent:true,opacity:.31,depthWrite:false})
  const pose=new T.Object3D(), color=new T.Color()
  const pools:T.InstancedMesh[]=[]
  let x0=0,z0=0
  let list:Hazard[]=[]

  // Shared buffers bound the draw count regardless of how many lanes are active.
  function pool(g:T.BufferGeometry,m:T.Material,capacity:number) {
    const mesh=new T.InstancedMesh(g,m,capacity)
    mesh.count=0
    mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    pools.push(mesh)
    group.add(mesh)
    return (tint:number,x:number,y:number,z:number,w=1,h=w,d=w,rx=0,ry=0,rz=0) => {
      if(mesh.count>=capacity) return
      pose.position.set(x0+x,y,z0+z)
      pose.rotation.set(rx,ry,rz)
      pose.scale.set(w,h,d)
      pose.updateMatrix()
      mesh.setColorAt(mesh.count,color.setHex(tint))
      mesh.setMatrixAt(mesh.count++,pose.matrix)
    }
  }
  const disk=pool(new T.CircleGeometry(1,24).rotateX(-Math.PI/2),transparent,96)
  const mine=pool(casing(),matte,12)
  const pond=pool(bog(),matte,12)
  const ball=pool(new T.SphereGeometry(1,10,7),glossy,480)
  const flare=pool(new T.IcosahedronGeometry(1,1),light,240)
  const halo=pool(new T.TorusGeometry(1,.038,5,32).rotateX(-Math.PI/2),light,160)
  const block=pool(new T.BoxGeometry(),light,320)
  const arrow=pool(chevron(),light,64)

  function landMine(age:number,dodged:boolean) {
    disk(ink,.035,.041,.092,.852,1,.835)
    if(age<0||dodged) {
      mine(0xffffff,0,0,0)
      const pulse=.5+.5*Math.sin(age*(age<-.91?11:26))
      flare(pulse>.55?0xff5022:0xe3061e,0,.591,0,.261,.11+pulse*.084,.261)
      flare(0xffe7aa,-.08,.684+pulse*.088,.069,.046)
      halo(0xff4325,0,.044,0,.79+.052*pulse,.76,.79+.052*pulse)
      return
    }
    // Expanding orange rim, white-hot core, then billowing smoke.
    if(age<.51) {
      const r=.62+age*7.6
      halo(0xffcb19,0,.09,0,r,1.8,r)
      halo(0xfff4b0,0,.219,0,r*.8,1.7,r*.8)
    }
    if(age<1.34) {
      for(let i=0;i<14;i++){
        const u=age/1.34, angle=i*2.399
        const dist=(.42+.081*(i%4))*(.5+Math.sqrt(u)*2.3)
        const size=(.398+.079*(i%5))*(1-u)
        const y=.425+age*(1.41+i%4*.56)
        const x=dist*Math.cos(angle), z=dist*Math.sin(angle)
        if(age<.26+i%3*.046){
          flare(i%3===0?0xff4914:0xffbf04,x,y,z,size,size*1.27,size)
        } else {
          ball(i%2?0x514354:0x392c42,x,y,z,size)
        }
      }
      if(age<.34) flare(0xfffcd0,0,.681,0,1.18-age*3)
      for(let i=0;i<21;i++){
        const u=age/(.64+.123*(i%5))
        if(u>=1) continue
        const a=i*2.399,r=.513+u*(1.73+i%4*.514)
        const y=.213+4*u*(1-u)*(1.05+(i%7)*.423)
        const w=(1-u)*.136
        block([ink,0xffba00,0xff5723][i%3],r*Math.cos(a),y,r*Math.sin(a),
          w,w*2.47,w,age*9,a,age*12)
      }
    }
    for(let i=0;i<7;i++){
      disk(ink,Math.cos(i*2.4)*.819,.039,Math.sin(i*2.4)*.77,.21+i*.024,1,.25)
    }
  }

  function swamp(age:number,dodged:boolean) {
    pond(0xffffff,0,0,0)
    disk(ink,.025,.033,-5.985,.839,1,6.01)
    for(let i=0;i<15;i++) {
      const u=fract(age*.834+i*.618)
      const r=.054+.098*Math.sin(Math.PI*u)
      const x=Math.cos(i*5.31)*.492,z=-.65-.761*i
      if(u<.86) {
        ball(i%2?0xbac331:0x666d12,x,.069,z,r,r*.961,r)
        flare(0xeaf667,x+r*.35,.074+r*.762,z+r*.21,r*.22,r*.19,r*.2)
      } else {
        halo(0xccd93c,x,.086,z,r*1.91,.116,r*2.33)
      }
    }
    if(dodged||age<0||age>1.971) return
    for(let i=0;i<23;i++) {
      const u=fract(age*2.21+i*.618)
      const start=age-u/2.21
      if(start<0 || start>1.5) continue
      const x=(i%2?1:-1)*(.113+u*(.51+i%3*.208))
      const z=-8*start+u*1.421
      const y=.098+4*u*(1-u)*(.352+i%5*.168)
      const r=(1-u)*.124+.037
      ball(i%3?mud:0xb3b739,x,y,z,r,r*1.671,r,-u*3.79,i)
    }
  }

  function boost(age:number) {
    block(ink,0,.044,-2,1.681,.071,4.064)
    block(0x0553b5,0,.083,-2,1.48,.019,3.981)
    for(const s of [-1,1]){
      block(cyan,s*.771,.104,-2,.089,.062,3.931)
      block(0x277de8,0,.109,-2+s*1.94,1.596,.04,.071)
      disk(0x008bff,s*.739,.041,-2,.192,1,2.145)
    }
    for(let i=0;i<3;i++){
      const z=-.834-i*1.156
      const pulse=.5+.5*Math.sin(age*11-i*2.3)
      arrow(0x002281,0,.11,z+.079)
      arrow(pulse>.6?0xfaffff:cyan,0,.129,z)
      if(age<0 && age> -2.7){
        const r=.032+.062*pulse
        block(cyan,(i%2?1:-1)*.648,.279+pulse*.23,z,r*.47,r*2,r*.56)
      }
    }
    if(age<0||age>1.451) return
    for(let i=0;i<21;i++){
      const u=fract(age*1.77+i*.617)
      const d=Math.max(0,age*20-u*6.44)
      const r=(1-u)*.056*(1-age/1.451)
      block(i%3?cyan:0xffffff,(i%2?1:-1)*(.486+u*.544),
        .13+.134*(i%9),-d,r,r*1.5,r*68)
    }
  }

  function update(time:number){
    for(const mesh of pools) mesh.count=0
    for(const h of list){
      const age=time-h.at
      if(age< -14 || age>3.4) continue
      x0=h.x
      z0=-h.distance
      if(h.kind==='mine') landMine(age,h.dodged)
      else if(h.kind==='swamp') swamp(age,h.dodged)
      else boost(age)
    }
    for(const mesh of pools) {
      mesh.visible=mesh.count>0
      if(!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
    }
  }
  function clear() {
    group.visible=false
    list=[]
    for(const mesh of pools) mesh.count=0
  }
  function set(items:Hazard[]) {
    clear()
    list=items
    group.visible=true
  }
  function dispose(){
    clear()
    scene.remove(group)
    for(const mesh of pools){
      mesh.dispose()
      mesh.geometry.dispose()
    }
    for(const material of [matte,glossy,light,transparent]) material.dispose()
  }
  return {set,update,clear,dispose}
}
