import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {duelNames,magnet,piggyback,parachute,kickAt,landAt,mountAt} from './duels'

export const skills = [
  '맥주병 로켓', '출근길 미사일', '산타의 무임승차', '총알택시',
  '특급 연어초밥', '외계인 픽업', '바나나 슬라이드', '불꽃 스케이트보드',
  '오리배 터보', '무지개 양탄자', '퇴근용 사무의자', '컵라면 급행',
  ...duelNames,
]
const PI = Math.PI, H = PI / 2, TAU = PI * 2
const sides = [-1, 1]
const ink = 0x201936, snow = 0xfff9eb, gold = 0xffc51d, red = 0xf3273d
const blue = 0x2766df, teal = 0x19eee1, metal = 0x98aac4, pink = 0xff5599
const spectrum = [red, 0xff9122, gold, 0x58ed99, 0x2ecfff, 0x9b6aff]
type Point = [number, number, number]
type Target = { x: number; distance: number }
const up = new T.Vector3(0, 1, 0)
const smooth = (t: number) => T.MathUtils.smoothstep(t, 0, 1)

// Bake an articulated part's primitives into one vertex-colored mesh.
class Model {
  private parts: T.BufferGeometry[] = []
  add(g: T.BufferGeometry, color: number, x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0) {
    const geo = g.index ? g.toNonIndexed() : g
    geo.deleteAttribute('uv')
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const c = new T.Color(color)
    const colors = new Float32Array(geo.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    this.parts.push(geo)
  }
  ball(c: number, x: number, y: number, z: number, a: number, b = a, d = a, rx = 0, rz = 0) {
    this.add(new T.SphereGeometry(1, 16, 10).scale(a, b, d), c, x, y, z, rx, 0, rz)
  }
  box(c: number, x: number, y: number, z: number, a: number, b: number, d: number,
    bevel = 0, rx = 0, ry = 0, rz = 0) {
    this.add(bevel ? new RoundedBoxGeometry(a, b, d, 1, bevel) : new T.BoxGeometry(a, b, d),
      c, x, y, z, rx, ry, rz)
  }
  cyl(c: number, x: number, y: number, z: number, top: number, bottom: number, length: number, rx = 0, rz = 0) {
    this.add(new T.CylinderGeometry(top, bottom, length, 24), c, x, y, z, rx, 0, rz)
  }
  ring(c: number, x: number, y: number, z: number, radius: number, thickness: number, rx = 0, ry = 0) {
    this.add(new T.TorusGeometry(radius, thickness, 7, 28), c, x, y, z, rx, ry)
  }
  rod(c: number, start: Point, end: Point, r: number, r2 = r) {
    const a = new T.Vector3(...start), b = new T.Vector3(...end)
    const mid = a.clone().lerp(b, .5)
    const g = new T.CylinderGeometry(r2, r, a.distanceTo(b), 9)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, b.sub(a).normalize()))
    this.add(g, c, mid.x, mid.y, mid.z)
  }
  finish(material: T.Material) {
    const mesh = new T.Mesh(mergeGeometries(this.parts), material)
    this.parts = []
    return mesh
  }
}

function sleigh(m: Model) {
  const cocoa = 0x884230, fur = 0xc16b36
  m.box(red, 0, -.31, .25, 1.43, .65, 2.1, .23)
  m.box(red, 0, .09, 1.12, 1.4, 1.25, .29, .14, .2)
  m.box(gold, 0, .08, .25, 1.51, .13, 2.15, .06)
  for (const s of sides) {
    m.box(gold, s*.59, -.85, .23, .15, .13, 2.47, .06)
    m.ring(gold, s*.59, -.57, -1, .28, .067, 0, H)
    m.rod(gold, [s*.59,-.86,.8], [s*.59,-.46,.82], .08)
    m.rod(cocoa, [s*.63,.02,-.72], [s*.24,-.06,-1.95], .036)
    m.rod(cocoa, [s*.16,-.25,-1.62], [s*.2,-.54,-1.26], .085)
    m.rod(cocoa, [s*.16,-.25,-2.14], [s*.2,-.53,-2.58], .085)
    m.rod(cocoa, [s*.21,.48,-2.27], [s*.51,1.04,-2.22], .065)
    m.rod(cocoa, [s*.41,.87,-2.22], [s*.36,1.09,-2.22], .052)
    m.ball(fur, s*.33,.5,-2.27,.21,.1,.1,0,s*.5)
    m.ball(ink, s*.22,.38,-2.54,.052,.067,.05)
  }
  m.ball(fur, 0,-.16,-1.89,.32,.34,.59)
  m.ball(fur, 0,.32,-2.29,.4,.38,.36)
  m.ball(snow, 0,.21,-2.55,.23,.16,.16)
  m.ball(red, 0,.25,-2.72,.126)
  m.cyl(red, 0,.035,-2.23,.308,.301,.11)
  m.ball(gold, 0,-.025,-2.53,.09)
  // Miniature Santa riding shotgun.
  m.ball(red, .44,.65,1.08,.4,.39,.38)
  m.ball(snow, .44,.94,.99,.355,.34,.36)
  m.ball(0xffb58d, .44,1.02,.94,.36,.215,.353)
  m.cyl(red, .44,1.41,.95,.025,.37,.53)
  m.ring(snow, .44,1.18,.95,.33,.081,H)
  m.ball(snow, .44,1.68,.95,.11)
  for(const s of sides) m.ball(ink,.44+s*.15,1.04,.62,.044)
  m.ball(0xf26950,.44,.97,.59,.084)
}

function taxi(m: Model) {
  m.box(gold, 0,-.9,0,1.59,.65,3.23,.19)
  m.box(ink, 0,-.39,0,1.39,.64,1.92,.23)
  m.box(0x32739a, 0,-.37,0,1.4,.49,1.93,.19)
  m.box(gold, 0,-.105,0,1.38,.23,1.82,.1)
  m.box(ink, 0,-.91,-1.62,.7,.22,.055,.025)
  for (const s of sides) {
    m.box(gold,s*.69,-.35,0,.054,.57,.094)
    m.box(snow,s*.53,-.86,-1.61,.33,.2,.074,.032)
    m.box(red,s*.53,-.86,1.61,.33,.2,.074,.032)
    m.box(ink,0,-1.14,s*1.59,1.5,.15,.1,.04)
    for(const d of sides) {
      m.cyl(ink, s*.74,-1.12,d*1.06,.32,.32,.22,0,H)
      m.cyl(metal, s*.852,-1.12,d*1.06,.17,.17,.04,0,H)
    }
    for(let i=0;i<10;i++) {
      m.box(ink,s*.794,-.74-(i%2)*.14,(i-4.5)*.26,.018,.14,.26)
    }
  }
  m.box(snow,0,.18,-.76,.95,.36,.32,.06)
  // TAXI sign in raised lettering on both sides.
  for(const s of sides) {
    const stroke = (x:number,y:number,w:number,h:number,a=0) =>
      m.box(ink,s*x,y,-.76+s*.16,w,h,.012,0,0,0,s*a)
    stroke(-.307,.266,.168,.044); stroke(-.307,.18,.042,.2)
    stroke(-.15,.18,.042,.22,-.31); stroke(-.082,.18,.042,.22,.31)
    stroke(-.116,.15,.097,.035)
    stroke(.119,.18,.045,.25,.57); stroke(.119,.18,.045,.25,-.57)
    stroke(.314,.18,.05,.216)
  }
}

// Every mount has its origin at the runner's feet. Positive Z is the exhaust.
function vehicle(id: number, material: T.Material) {
  const m = new Model()
  switch (id) {
    case 0: {
      const amber = 0x863409
      m.cyl(amber,0,-.59,-.46,.565,.565,2.22,H)
      m.cyl(amber,0,-.59,.925,.227,.565,.55,H)
      m.cyl(amber,0,-.59,1.53,.227,.227,.67,H)
      m.cyl(gold,0,-.59,1.82,.282,.282,.13,H)
      m.cyl(gold,0,-.59,-.46,.58,.58,1.42,H)
      m.cyl(snow,0,-.59,-.46,.59,.59,1.23,H)
      for (const s of sides) {
        m.cyl(red,s*.587,-.59,-.46,.36,.36,.036,0,H)
        m.box(gold,s*.613,-.59,-.46,.018,.39,.32,.008)
        m.ring(gold,s*.616,-.59,-.265,.1,.04,0,H)
        for(let n=0;n<3;n++) m.ball(snow,s*.63,-.43,-.587+n*.12,.089)
      }
      for(let n=0;n<8;n++) m.ball(snow,Math.sin(n*2)*.17,-.59+Math.cos(n*2)*.16,2+n*.095,.18+n*.027)
      break
    }
    case 1:
      m.cyl(snow,0,-.56,0,.56,.56,2.42,H)
      m.cyl(red,0,-.56,-1.68,.56,.04,.94,H)
      m.cyl(blue,0,-.56,1.09,.574,.574,.28,H)
      m.cyl(ink,0,-.56,1.37,.48,.35,.41,H)
      m.cyl(gold,0,-.56,1.56,.5,.5,.08,H)
      for(const s of sides) {
        m.cyl(ink,s*.544,-.56,-.54,.29,.29,.058,0,H)
        m.cyl(teal,s*.58,-.56,-.54,.219,.219,.028,0,H)
        m.box(red,s*.76,-.57,1.02,.77,.127,.79,.06,0,-s*.53)
      }
      m.box(red,0,-.06,1.12,.12,.6,.74,.05,.5)
      m.cyl(0xff8226,0,-.56,2.33,.02,.43,1.52,H)
      m.cyl(0xffdf44,0,-.56,2,.04,.45,.88,H)
      break
    case 2: sleigh(m); break
    case 3: taxi(m); break
    case 4:
      m.box(snow,0,-.69,0,1.11,.78,2.52,.33)
      m.box(0xff6d48,0,-.2,0,1.34,.43,3.01,.21)
      for (let n=-3;n<=3;n++) {
        m.box(0xffd3ac,0,-.201,n*.384,1.35,.446,.078,.038,0,.22)
      }
      m.box(0x15362f,0,-.51,0,1.42,1.15,.61,.2)
      for(const s of sides) {
        m.ball(ink,s*.265,-.705,-1.252,.076,.1,.046)
        m.ball(pink,s*.355,-.825,-1.212,.096,.04,.041)
      }
      m.ball(ink,0,-.795,-1.245,.094,.058,.028)
      break
    case 5:
      m.ball(0x8957db,0,-.57,0,1.29,.44,1.29)
      m.cyl(ink,0,-.56,0,1.37,1.37,.17)
      m.ring(teal,0,-.57,0,1.36,.042,H)
      m.cyl(metal,0,-.23,0,.65,1.29,.35)
      for(let i=0;i<12;i++) m.ball(i%2?teal:gold,1.12*Math.sin(i*PI/6),-.27,1.12*Math.cos(i*PI/6),.105)
      m.ball(0x89ff67,0,.16,.83,.38,.38,.333)
      for(const s of sides) {
        m.ball(ink,s*.19,.19,1.108,.072,.122,.04,0,-s*.34)
        m.rod(0x89ff67,[s*.12,.4,.89],[s*.25,.64,.89],.03)
        m.ball(pink,s*.25,.64,.89,.07)
      }
      break
    case 6:
      for(let i=-6;i<=6;i++) {
        const k = i/6
        const r = .41-.23*k*k
        m.ball(i===6 || i===-6 ? 0x6e3810 : 0xffd80a,0,-.39+.92*k*k,1.65*k,r*1.24,r,.42,-.94*k)
      }
      for(const s of sides) {
        m.ball(ink,s*.35,-.03,-1,.052,.092,.094)
        m.ball(0xff7931,s*.39,-.149,-.844,.05,.062,.129)
      }
      break
    case 7:
      m.box(ink,0,-.06,0,1.04,.14,2.86,.07)
      m.box(0xff4c27,0,-.147,0,1.054,.095,2.86,.04)
      for(const s of sides) {
        m.box(red,0,.012,s*1.48,1.02,.2,.48,.1,-s*.42)
        m.rod(metal,[-.56,-.34,s*1.04],[.56,-.34,s*1.04],.074)
        for(const d of sides) {
          m.cyl(blue,d*.49,-.352,s*1.04,.245,.245,.19,0,H)
          m.cyl(gold,d*.589,-.352,s*1.04,.124,.124,.05,0,H)
        }
      }
      break
    case 8:
      m.ball(gold,0,-.48,0,.785,.58,1.25)
      m.ball(gold,0,.045,-1.02,.555,.574,.55)
      m.ball(gold,0,-.225,1.13,.31,.36,.56,-.49)
      m.ball(0xff6b23,0,-.058,-1.56,.38,.129,.289)
      m.cyl(blue,0,.61,-1.02,.27,.23,.207)
      m.cyl(snow,0,.555,-1.02,.328,.328,.067)
      for(const s of sides){
        m.ball(ink,s*.32,.116,-1.457,.08,.106,.076)
        m.ball(snow,s*.338,.153,-1.52,.024)
        m.ball(0xffab11,s*.707,-.45,.19,.155,.283,.659,-.251)
      }
      m.ring(teal,0,-.89,0,1.063,.079,H)
      break
    case 9:
      m.box(0x602dc0,0,-.068,0,1.679,.14,2.823,.065)
      for (const s of sides) {
        m.box(gold,s*.723,0,0,.112,.031,2.8)
        m.cyl(gold,0,0,s*1.41,.149,.149,1.837,0,H)
        for(const d of sides) m.cyl(gold,s*.826,-.236,d*1.402,.021,.123,.397)
      }
      spectrum.forEach((c,i)=>m.box(c,(i-2.5)*.191,.018,0,.184,.026,2.58))
      break
    case 10:
      m.box(ink,0,-.128,0,1.38,.32,1.24,.153)
      m.box(0x734bc0,0,.653,.646,1.364,1.849,.357,.161,.12)
      m.box(ink,0,1.419,.686,1.01,.455,.4,.163)
      m.cyl(metal,0,-.589,0,.125,.127,.785)
      for(let i=0;i<5;i++){
        const x=.729*Math.sin(i*TAU/5),z=.729*Math.cos(i*TAU/5)
        m.rod(ink,[0,-.826,0],[x,-.97,z],.089)
        m.ball(ink,x,-1.053,z,.142)
      }
      for(const s of sides) {
        m.box(ink,s*.671,.193,0,.103,.529,.126)
        m.box(ink,s*.671,.479,0,.182,.127,.834,.062)
        m.cyl(metal,s*.404,.466,1.082,.223,.222,.599,H)
        m.cyl(gold,s*.404,.466,1.749,0,.221,.8,H)
      }
      break
    default:
      m.cyl(red,0,-.678,0,.88,.587,1.266)
      m.cyl(snow,0,-1.289,0,.604,.602,.071)
      m.cyl(snow,0,-.051,0,.923,.922,.122)
      m.cyl(0xf55617,0,.016,0,.831,.83,.037)
      for(let i=1;i<7;i++) m.ring(gold,0,.05,0,i*.124,.06,H)
      m.ball(snow,0,.098,-.623,.354,.068,.199)
      m.ball(0xffa014,0,.147,-.625,.143,.079,.13)
      for(const s of sides) {
        m.rod(0xf0ae63,[.37,0,.478],[.85+s*.158,1.561,.832],.042,.058)
        m.ball(gold,s*.689,-.641,0,.11,.38,.4)
        m.ball(ink,s*.32,-.595,-.712,.063,.113,.05)
      }
      m.ball(ink,0,-.794,-.728,.12,.101,.045)
  }
  return m.finish(material)
}

function duelProp(id:number,material:T.Material){
  const m=new Model()
  if(id===magnet){
    // Ferrite horseshoe with enamel poles and two chrome contact pads.
    m.add(new T.TorusGeometry(.54,.21,12,32,PI),red,0,0,.26,H)
    for(const s of sides){
      m.box(s===1?blue:red,s*.54,0,-.22,.42,.42,1.05,.085)
      m.box(ink,s*.54,0,-.7,.435,.435,.1,.022)
      m.box(snow,s*.54,0,-.91,.44,.44,.34,.052)
      m.box(gold,s*.54,.208,-.47,.28,.03,.086)
    }
    m.box(ink,0,.13,.31,1.08,.17,.52,.07)
  }else if(id===piggyback){
    // A tiny red saddle strapped across the carrier's back.
    m.box(0x802239,0,-.07,0,.68,.18,.53,.075)
    m.box(red,0,0,0,.72,.12,.55,.05)
    for(const s of sides){
      m.box(gold,.323*s,-.05,0,.063,.14,.56,.025)
      m.ring(gold,.36*s,-.18,0,.105,.024,0,H)
    }
  }else if(id===parachute){
    // The canopy trails downwind (+Z). Each seam has a suspension line.
    for(let i=0;i<12;i++){
      const a=i*TAU/12
      const panel=new T.SphereGeometry(1.54,6,10,a,TAU/12,0,H)
      panel.scale(1,.79,1).rotateX(H-.36)
      m.add(panel,i%2?snow:0xff4a19,0,1.24,3.15)
      const x=-1.54*Math.cos(a),y=1.54*Math.sin(a)
      m.rod(snow,[x*.09,0,0],[x,1.24-y*Math.cos(.36),3.15+y*Math.sin(.36)],.017)
    }
    m.ball(gold,0,1.68,4.29,.17)
  }else{
    const kraft=0xcd8640,tape=0xf8cb78
    m.box(kraft,0,0,0,1.56,1.08,1.43,.035)
    for(const s of sides){
      m.box(tape,0,0,.722*s,.24,1.08,.021)
      m.box(tape,.784*s,0,0,.018,1.08,.19)
      m.box(kraft,.917*s,.64,0,.49,.045,1.43,.01,0,0,s*.48)
      m.box(snow,.47*s,.07,-.725,.47,.42,.02)
      for(let j=0;j<7;j++)m.box(ink,.47*s-.157+j*.05,.07,-.742,j%2?.019:.034,.25,.012)
      // Red return arrow on each side of the box.
      m.box(red,.804*s,0,-.1,.024,.15,.89)
      for(const dir of sides)m.box(red,.806*s,.133*dir,.33,.03,.135,.51,0,dir*.70)
    }
  }
  if(id===parachute){
    material=material.clone()
    material.side=T.DoubleSide
  }
  return m.finish(material)
}

function octopus(material:T.Material) {
  const m = new Model(), skin = 0xf82470, blush = 0xff8c84
  m.ball(skin,0,0,0,3.14,2.74,2.58)
  // Angry stare, clenched mouth, furrowed forehead.
  for(const s of sides) {
    m.ball(ink,s*1.04,.21,2.18,1.114,.83,.386,0,s*.33)
    m.ball(snow,s*1.04,.21,2.255,1.058,.748,.409,0,s*.33)
    m.ball(ink,s*.689,.094,2.652,.323,.39,.109)
    m.ball(red,s*.64,.074,2.755,.145,.149,.055)
    m.ball(snow,s*.73,.238,2.769,.076)
    m.box(ink,s*1.142,.882,2.55,2.523,.394,.361,.168,0,s*.107,s*.427)
    m.ball(blush,s*2.038,-.568,1.867,.411,.22,.184)
    m.ball(0xe2184b,s*2.514,.98,1.161,.25,.259,.299)
    m.ball(0xe2184b,s*2.712,1.34,.581,.189)
  }
  m.ball(0x991454,0,-1.143,2.201,1.429,.735,.412)
  m.box(ink,0,-1.128,2.493,2.395,.931,.253,.179)
  for(let i=-2;i<=2;i++) {
    m.box(snow,i*.432,-.931,2.615,.417,.343,.18,.064)
    m.box(snow,i*.432,-1.338,2.615,.417,.32,.18,.064)
  }
  m.ring(gold,0,2.24,0,1.56,.166,H)
  m.cyl(0xf08b04,0,2.458,0,1.679,1.484,.537)
  for(let i=0;i<8;i++) {
    const a=TAU*i/8, x=Math.sin(a), z=Math.cos(a)
    m.rod(gold,[x*1.433,2.531,z*1.433],[x*1.85,3.689,z*1.85],.645,.088)
    m.ball(gold,x*1.85,3.689,z*1.85,.192)
    m.ball(i%2?teal:red,x*1.778,2.696,z*1.778,.177)
  }
  const king = m.finish(material)
  // Each curling arm pivots independently, with the suckers facing down.
  const p:Point[]=[[0,0,0],[0,-.744,1.078],[0,-1.128,2.125],[0,-.91,3.231],
    [0,0,3.941],[0,.712,3.788],[0,.868,3.239]]
  p.forEach((pt,j)=>{
    const r=.811-j*.108
    m.ball(skin,...pt,r)
    if(j>0) m.rod(skin,p[j-1],pt,r+.108,r)
    if(j<5) {
      m.ball(blush,0,pt[1]-r*.94,pt[2],r*.58,.14,r*.553)
      m.ball(0x991454,0,pt[1]-r*.94-.097,pt[2],r*.328,.06,r*.321)
    }
  })
  const template=m.finish(material)
  const arms = Array.from({length:8}, (_,i) => {
    const a = (i+.5)*TAU/8, joint = new T.Group()
    joint.position.set(Math.sin(a)*1.504,-1.461,Math.cos(a)*1.504)
    joint.rotation.y = a
    const arm=template.clone()
    joint.add(arm)
    king.add(joint)
    return arm
  })
  return {king,arms}
}

// A backlit cutout with hooked flame tips. The two layers spin in opposite
// directions behind the face, so the sunglasses never rotate with the flames.
function corona(count:number, radius:number, tint:number) {
  const outline=new T.Shape()
  const at=(n:number,r:number):[number,number]=>[r*Math.cos(n*TAU/count),r*Math.sin(n*TAU/count)]
  outline.moveTo(...at(0,3.26))
  for(let n=0;n<count;n++) {
    const length=radius+(n%2?.41:0)
    outline.bezierCurveTo(...at(n+.22,3.84),...at(n+.1,length-.78),...at(n+.64,length))
    outline.bezierCurveTo(...at(n+.41,length-.74),...at(n+.88,3.89),...at(n+1,3.26))
  }
  return new T.Mesh(new T.ShapeGeometry(outline,8),new T.MeshBasicMaterial({color:tint}))
}

function sunBoss(material:T.Material) {
  const root=new T.Group()
  const fire=corona(13,5.57,0xff5513), flame=corona(13,4.93,0xffad00)
  fire.position.z=-.26
  root.add(fire,flame)
  const glow=new T.RingGeometry(2.7,9.7,64,18)
  const v=glow.getAttribute('position')
  const rgba=new Float32Array(v.count*4)
  for(let i=0;i<v.count;i++) {
    const u=(9.7-Math.hypot(v.getX(i),v.getY(i)))/7
    rgba.set([1,.53,.053,.94*u*u],i*4)
  }
  glow.setAttribute('color',new T.BufferAttribute(rgba,4))
  const aura=new T.Mesh(glow,new T.MeshBasicMaterial({
    transparent:true,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending,
  }))
  aura.position.z=-.56
  root.add(aura)

  const globe=new T.SphereGeometry(3.52,48,32)
  const pos=globe.getAttribute('position')
  const tones=new Float32Array(pos.count*3)
  for(let i=0;i<pos.count;i++) {
    const c=new T.Color(0xff6300).lerp(new T.Color(0xffed33),smooth(.55+pos.getY(i)/6))
    c.toArray(tones,i*3)
  }
  globe.setAttribute('color',new T.BufferAttribute(tones,3))
  root.add(new T.Mesh(globe,new T.MeshBasicMaterial({vertexColors:true})))
  const m=new Model()
  m.ring(0xff8010,0,0,.02,3.52,.115)
  for(const s of sides) {
    m.ball(0xff7016,s*2.1,-.736,2.73,.417,.219,.142)
    m.box(ink,s*1.396,.348,3.18,2.628,1.584,.595,.291,0,s*.303,s*.093)
    m.box(0x332850,s*1.43,.391,3.39,2.306,1.182,.374,.186,0,s*.303,s*.093)
    m.box(ink,s*1.475,1.099,3.32,3.031,.334,.453,.145,0,s*.303,s*.062)
    m.rod(ink,[s*2.932,1.223,2.84],[s*3.393,.574,.693],.215)
    for(let i=0;i<2;i++){
      m.box(i===0?snow:0x7a8ac7,s*1.297+i*.4,.407,3.761-s*i*.161,
        i===0?.167:.071,.915,.043,0,0,s*.303,-.626)
    }
  }
  m.box(ink,0,.659,3.619,.791,.323,.323,.114)
  const grin=new T.Shape()
  grin.moveTo(-1.572,-1.176)
  grin.bezierCurveTo(-.4,-1.474,.674,-1.317,1.728,-.689)
  grin.bezierCurveTo(.946,-2.421,-.654,-2.756,-1.572,-1.176)
  const mouth=new T.Mesh(new T.ShapeGeometry(grin,30),new T.MeshBasicMaterial({color:ink}))
  mouth.position.z=3.371
  root.add(mouth)
  for(let i=-2;i<=2;i++){
    const x=i*.404
    m.box(i===1?gold:snow,x,-1.544+x*.144+x*x*.107,3.409,.392,.31,.06,.029,0,0,.147+x*.213)
  }
  root.add(m.finish(material))
  return {root,fire,flame,aura}
}

function saucerBoss(material:T.Material) {
  const root=new T.Group()
  const m=new Model(),violet=0x7250e7,steel=0xa0a6d7,lime=0xa6ed47
  const lit=new T.MeshBasicMaterial({vertexColors:true})
  m.cyl(ink,0,-.478,0,5.945,5.895,.624)
  m.cyl(violet,0,.039,0,3.072,6.056,.714)
  m.cyl(0x2d2458,0,-1.121,0,5.892,3.134,.889)
  m.cyl(ink,0,-1.643,0,3.113,2.774,.239)
  m.cyl(steel,0,.501,0,3.057,3.225,.356)
  m.ring(ink,0,.646,0,2.852,.215,H)
  m.ring(steel,0,-.827,0,5.782,.189,H)
  for(const s of sides) {
    m.rod(steel,[s*3.994,.19,0],[s*4.569,1.273,0],.14,.079)
    m.ball(ink,s*4.569,1.273,0,.269)
    m.ball(gold,s*4.569,1.368,0,.206)
    for(let i=0;i<3;i++) {
      m.box(ink,s*(3.327+i*.42),-.083,2.283,.204,.344,.8,.075,.071,s*.96)
    }
  }
  // Underbelly projector.
  m.ball(ink,0,-1.452,2.953,1.213,1.034,1.006)
  m.cyl(steel,0,-1.723,3.617,.862,1.056,.734,1.944)
  root.add(m.finish(material))
  m.ring(teal,0,.722,0,2.838,.092,H)
  m.ring(0x875bff,0,-1.653,0,2.899,.137,H)
  m.ring(0x5ffaff,0,-.192,0,5.993,.123,H)
  m.ball(0xadffff,0,-1.942,4.013,.79,.722,.437,.342)
  root.add(m.finish(lit))
  for(let i=0;i<26;i++){
    const a=i*TAU/26
    m.box(i%3?teal:pink,5.935*Math.sin(a),-.539,5.935*Math.cos(a),.911,.213,.117,.054,0,a)
    m.ball(i%2?0xffdf4c:0xafffff,4.591*Math.sin(a),.119,4.591*Math.cos(a),.193,.141,.193)
  }
  const lights=m.finish(lit)
  root.add(lights)

  // A three-eyed driver gleefully pressing the oversized launch button.
  m.ball(0x59be3d,0,-.965,0,.944,.599,.648)
  m.ball(lime,0,0,0,1.664,1.134,1.001)
  for(const s of sides) {
    m.rod(0x6cc540,[s*1.135,.132,.031],[s*2.136,.637,.041],.367,.049)
    m.rod(0x6cc540,[s*.741,.729,.044],[s*1.041,1.398,.051],.082)
    m.ball(0xff5632,s*1.041,1.398,.051,.191)
    m.rod(0x6cc540,[s*.732,-.794,.44],[s*1.12,-.644,1.17],.142)
    m.ball(lime,s*1.12,-.644,1.17,.268)
  }
  for(let i=-1;i<=1;i++){
    const y=i===0?.328:.147,z=i===0?.955:.831
    m.ball(ink,i*.744,y,z,.413,.489,.216,0,-i*.287)
    m.ball(snow,i*.744,y,z+.057,.371,.429,.23,0,-i*.287)
    m.ball(ink,i*.684,y-.081,z+.259,.181,.228,.107)
    m.ball(snow,i*.684-.06,y+.016,z+.353,.051)
  }
  m.ball(ink,0,-.472,.92,.439,.232,.163)
  m.box(snow,0,-.4,1.084,.229,.181,.055,.022)
  m.ball(pink,0,-.594,1.09,.147,.086,.049)
  const pilot=m.finish(material)
  root.add(pilot)
  m.cyl(ink,0,.911,1.697,.612,.678,.34)
  m.ball(red,0,1.134,1.697,.477,.275,.477)
  m.ball(0xffecce,-.129,1.289,2.012,.117,.072,.07)
  root.add(m.finish(material))
  const dome=new T.Mesh(new T.SphereGeometry(2.82,40,20,0,TAU,0,H),
    new T.MeshPhongMaterial({color:0x62dffa,transparent:true,opacity:.192,
      depthWrite:false,shininess:77,specular:0xffffff}))
  dome.position.y=.66
  root.add(dome)
  return {root,lights,pilot}
}

// Pooled transparent and bright instances, also reused for the boss's ray attacks.
function pool(parent:T.Group, geometry:T.BufferGeometry, capacity:number, opacity=1) {
  const mesh = new T.InstancedMesh(geometry,new T.MeshBasicMaterial({
    transparent:opacity<1, opacity, depthWrite:opacity===1, toneMapped:false,
  }),capacity)
  parent.add(mesh)
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const pose=new T.Object3D(), color=new T.Color()
  function put(c:number,x:number,y:number,z:number,a:number,b:number,d:number,rx=0,ry=0,rz=0) {
    const i=mesh.count
    if(i>=capacity) return
    pose.position.set(x,y,z)
    pose.rotation.set(rx,ry,rz)
    pose.scale.set(a,b,d)
    pose.updateMatrix()
    mesh.setColorAt(i,color.setHex(c))
    mesh.setMatrixAt(i,pose.matrix)
    mesh.count++
  }
  function begin() { mesh.count=0 }
  function end() {
    mesh.visible=mesh.count>0
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
  }
  return {put,begin,end}
}

const rides = [
  // Base height, extra lift, exhaust color.
  [1.26,.62,gold],[1.22,.85,0xff5325],[1.12,.914,teal],[1.45,0,gold],
  [1.2,.22,0xff8054],[1.11,.827,0x8eff31],[.949,.19,gold],[.606,.194,0xff411b],
  [1.163,.246,0x38ecfc],[.656,1.294,0xb055ed],[1.209,.255,0x7389ff],[1.38,.375,red],
]

const quips = [
  ['거품 반인데요?', '트림도 추진력!'],
  ['뒤에 불났잖아!', '지각은 면했다'],
  ['선물은 접니다', '오늘도 야근이네'],
  ['기사님 급해요!', '아니 그 길 말고'],
  ['회전초밥입니다', '간장은 셀프'],
  ['납치 맞죠?', '집 앞에 세워줘요'],
  ['껍질이 본체', '제가 밟았는데요'],
  ['브레이크 어딨지?', '착지만 살려줘'],
  ['발은 바쁩니다', '이게 꽥이득'],
  ['세탁 금지', '먼지 좀 털고!'],
  ['칼퇴합니다!', '팀장님 전화다'],
  ['딱 3분만', '면 불겠다!'],
  ['1등님 잠시만요','견인비는 자동이체'],
  ['다음 역에서 내려요','하차합니다!'],
  ['안전 제일!','이륙 취소요'],
  ['문 앞에 둘게요','수취 거부!'],
]

function bubble() {
  if(typeof document==='undefined') return
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=144
  const ctx=canvas.getContext('2d')!
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const sprite=new T.Sprite(new T.SpriteMaterial({map,toneMapped:false,depthWrite:false}))
  sprite.renderOrder=3
  let last=''
  function show(text:string,scale:number,y:number,tilt:number) {
    sprite.visible=scale>.001
    if(!sprite.visible) return
    if(text!==last) {
      last=text
      ctx.clearRect(0,0,512,144)
      ctx.font='900 47px "Noto Sans KR Variable", "Malgun Gothic", sans-serif'
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      ctx.lineJoin='round'
      ctx.lineWidth=9
      ctx.strokeStyle='#1d1837'
      ctx.fillStyle='#fffbed'
      const half=Math.min(245,ctx.measureText(text).width*.5+32)
      ctx.beginPath()
      ctx.roundRect(256-half,7,half*2,96,33)
      ctx.moveTo(204,99)
      ctx.lineTo(162,136)
      ctx.lineTo(178,99)
      ctx.stroke()
      ctx.fill()
      ctx.fillStyle='#181734'
      ctx.fillText(text,256,58,430)
      map.needsUpdate=true
    }
    sprite.material.rotation=tilt
    sprite.scale.set(2.47*scale,.695*scale,1)
    sprite.position.set(.11,y,.67)
  }
  return {sprite,show}
}

// Five beats over 15 seconds. All movement is derived from elapsed time so
// participants jumping into the middle of the race see the same comic timing.
function stunt(id:number, p:number, body:T.Mesh) {
  const [base,lift]=rides[id]
  const t=p*15
  const scale=smooth(t/.58)*smooth((15-t)/.76)
  const beat=Math.max(0,Math.min(4,Math.floor((t-.8)/2.8)))
  const u=Math.max(0,Math.min(1,(t-.8)/2.8-beat))
  const hop=Math.sin(PI*smooth(u/.61))
  const jump=hop*hop
  const spin=smooth((u-.09)/.42)
  const side=beat%2?-1:1
  const lean=Math.sin(t*4.5)
  const wobble=Math.sin(t*7.3)
  let h=base+lift*(.73+.149*wobble)
  let pitch=lift*(.1+.071*wobble), yaw=0, roll=lift*.087*lean, gap=0
  switch(id) {
    case 0: // hiccup
      h+=.59*jump
      pitch+=jump*(.23+.12*Math.cos(u*26))
      yaw=.26*lean*jump
      break
    case 1:
      roll+=jump*side*.59
      yaw=.292*lean
      pitch+=.223*jump
      h+=.428*jump
      break
    case 2:
      h+=.581*jump
      pitch+=.239*Math.sin(spin*TAU)
      yaw=.139*side*jump
      break
    case 3: // panic drift
      yaw=side*jump*(beat===3?1.11:.668)
      h+=.198*jump
      roll=side*jump*.21
      break
    case 4: // literally conveyor-belt sushi
      yaw=TAU*(beat===3?2:1)*spin
      h+=.17*jump
      break
    case 5:
      yaw=t*4+spin*TAU
      roll=.184*lean
      gap=jump*.561
      break
    case 6:
      h+=.61*jump
      roll=.28*lean
      yaw=side*spin*TAU
      break
    case 7: // skater pops the board, then briefly leaves it during the flip
      h+=.99*hop
      gap=.635*hop
      if(beat%2) yaw=spin*TAU
      else roll=spin*TAU
      break
    case 8:
      h+=Math.abs(wobble)*.197+jump*.358
      pitch+=.206*Math.cos(t*7.3)
      yaw=.281*lean
      break
    case 9:
      roll+=.331*side*jump
      h+=.369*jump
      yaw=.256*lean
      break
    case 10:
      yaw=side*TAU*spin*(1+beat%2)+.246*lean
      h+=jump*.497
      pitch+=.244*jump
      break
    case 11:
      h+=.241+.292*jump
      roll=side*.35*jump
      yaw=.331*lean
      break
  }
  body.position.set(0,h*scale,0)
  body.scale.setScalar(scale)
  body.rotation.set(pitch,yaw,roll)
  return {y:(h+gap)*scale,scale,jump,t}
}

export function createEffects(scene:T.Scene) {
  const shell = new T.MeshPhongMaterial({vertexColors:true,shininess:24,specular:0x242424})
  const fx = new T.Group()
  scene.add(fx)
  const props:T.Mesh[]=[]
  let current:T.Mesh | undefined
  let monster:ReturnType<typeof octopus> | undefined
  let sun:ReturnType<typeof sunBoss> | undefined
  let ufo:ReturnType<typeof saucerBoss> | undefined
  const source=new T.Vector3()
  const message=bubble()
  if(message) fx.add(message.sprite)
  const flecks=pool(fx,new T.OctahedronGeometry(1),176)
  const streak=pool(fx,new T.BoxGeometry(),64,.673)
  const plumes=pool(fx,new T.IcosahedronGeometry(1,1),64,.776)
  const halo=pool(fx,new T.TorusGeometry(1,.04,6,44),64,.806)
  const beam=pool(fx,new T.CylinderGeometry(1,.24,1,18,1,true).rotateX(H),16,.239)
  const pools=[flecks,streak,plumes,halo,beam]
  const shadow=new T.Mesh(new T.CircleGeometry(1,28),new T.MeshBasicMaterial({
    color:0x141333,transparent:true,opacity:.29,depthWrite:false,
  }))
  shadow.rotation.x=-H
  fx.add(shadow)

  function clear() {
    fx.visible=false
    if(current) current.visible=false
    current=undefined
  }
  clear()
  function start(isBoss:boolean) {
    fx.visible=true
    if(monster) monster.king.visible=false
    if(sun) sun.root.visible=false
    if(ufo) ufo.root.visible=false
    if(message) message.sprite.visible=false
    shadow.visible=!isBoss
    if(current) current.visible=false
    for (const p of pools) p.begin()
  }
  function skill(id:number,x:number,distance:number,p:number,time:number) {
    start(false)
    if (!props[id]) {
      props[id]=vehicle(id,shell)
        props[id].castShadow=true
      fx.add(props[id])
    }
    current=props[id]
    current.visible=true
    const color=rides[id][2]
    const {y,scale,jump,t}=stunt(id,p,current)
    fx.position.set(x,0,-distance)
    shadow.position.set(0,.034,0)
    shadow.scale.set(.84*scale,1.61*scale,1)
    const second=t>7
    const speech=t-(second?9.77:1.49)
    const pop=smooth(speech/.138)*smooth((2.37-speech)/.15)*(1+.12*Math.sin(speech*18)*Math.max(0,1-speech*2))
    message?.show(quips[id][Number(second)],pop,y+2.564+.035*Math.sin(time*8),second?-.055:.066)

    // Push-off and landing shocks. Each stunt has a different exhaust.
    const edge=Math.min(t,15-t)
    if(edge<.807) {
      const radius=3.08*(edge/.807)
      halo.put(color,0,.105,0,radius,radius,1-edge/.807,H)
    }
    for(let i=0;i<16;i++){
      const u=(t*1.69+i*.38196)%1,a=i*2.41
      const r=(1-u)*scale*(.062+.145*jump)
      if(id===0 || id===11){
        const steam=id===11
        plumes.put(snow,Math.cos(a)*(.63+.6*u),y+(steam?u*1.81:u*1.05-.46),
          (steam?.421:2.1)+u*2.4,r,r*1.35,r)
      } else if(id===3 || id===8 || id===7) {
        plumes.put(id===8?teal:snow,(i%2?-1:1)*(.748+u),.15+u*.81,
          1+u*2.8,r,r*(id===8?1.7:1),r)
      } else if(id===2 || id===9) {
        flecks.put(id===2?snow:spectrum[i%6],Math.sin(a)*1.133,y+1.021-u*2.26,
          u*2.18,r*.366,r,r*.387,a,a,a)
      } else if(id===1 || id===10){
        const office=id===10
        plumes.put(i%2?gold:red,(i%2?-1:1)*(office?.424:.105),
          y+(office?.425:-.724),1.53+u*3.65,r,r,r*3.18)
      } else if(id===4 || id===6) {
        flecks.put(i%2?color:snow,Math.sin(a+t*7)*1.19,y+u*.917-.745,
          Math.cos(a+t*7)*1.413,r*.5,r,r*.69,a,a,a)
      }
    }

    // Wake, speed lines and glints animate from the synchronized race clock.
    for (let i=0;i<6;i++) {
      const a = i*2.41, u=(time*2.4+i*.27)%1
      const len = (2.6 + u*2.2)*scale
      const rainbow=id===9
      streak.put(rainbow?spectrum[i]:i%2?color:snow,
        rainbow?(i-2.5)*.241:Math.cos(a)*.839,
        rainbow?y-.069:Math.max(.084,y-.261+.55*Math.sin(a)),1+len/2,
        rainbow?.242:.047*scale,.066*scale,len)
    }
    for(let i=0;i<29;i++) {
      const u=(time*1.72+i*.38196)%1,a=i*12.53+time*3
      const size=(1-u)*scale*(.169+.068*Math.sin(i))
      const h=y*(1-u*.6)+Math.cos(a*3)*.316+u*.625
      plumes.put(i%3?color:snow,Math.sin(a*4)*(.379+u),Math.max(.078,h-.36),1.21+u*5,
        size,size,size*1.282)
      const w=u*1.2+.744, r=size*.414
      flecks.put(i%2?snow:gold,Math.sin(a)*w,Math.max(.06,y+Math.cos(a*2)*1.083+.55),
        u*6-.51,r,r*2.126,r*1.519,0,a,a)
    }
    for(let i=0;i<2;i++) {
      const u=(time*2.133+.5*i)%1,r=scale*(1-u)*1.425
      halo.put(i===0?color:snow,0,y+.254,1.5+u*4.2,r,r,.87*scale)
    }
    if(id===5) {
      for(let i=0;i<3;i++){
        const u=(time*2+i/3)%1,r=(.61+u*.55)*scale
        halo.put(color,0,y*(1-u)*.558,0,r,r,.736,H)
      }
    }
    for (const batch of pools) batch.end()
    return y
  }

  function duel(id:number,t:number,a:T.Vector3,b:T.Vector3){
    start(true)
    fx.position.set(0,0,0)
    if(!props[id]){
      props[id]=duelProp(id,shell)
      fx.add(props[id])
    }
    const prop=current=props[id]
    prop.visible=true
    prop.rotation.set(0,0,0)
    const color=id===magnet?0x47eaff:id===piggyback?gold:0xff6446
    const actor=id===magnet||id===piggyback
    const focus=actor?a:b
    const second=t>=8.6
    const speech=t-(second?8.8:.45)
    const pop=smooth(speech/.16)*smooth((2.3-speech)/.19)
    message?.show(quips[id][Number(second)],pop,focus.y+2.5,second?.04:-.04)
    if(message)message.sprite.position.set(focus.x,focus.y+2.5,focus.z-.25)
    const impact=id===parachute?1:kickAt
    const pulse=t-impact
    if(id===magnet){
      prop.position.copy(a);prop.position.y-=.24
      prop.rotation.y=Math.atan2(a.x-b.x,a.z-b.z)*smooth((kickAt-t)/.5)
      prop.scale.setScalar(smooth(t/.55)*smooth((14.9-t)/1.4))
      if(t<kickAt){
        // Pulses propagate from the trapped leader towards the magnet.
        const length=Math.hypot(a.x-b.x,a.z-b.z)
        for(let j=0;j<28;j++){
          const u=(t*.95+j/28)%1
          const amp=Math.sin(u*PI)*.26
          const x=b.x+(a.x-b.x)*u+amp*Math.cos(u*34+t*18)
          const z=b.z+(a.z-b.z)*u
          const y=b.y+1+(a.y-b.y-1)*u+amp*Math.sin(u*38+t*17)
          streak.put(j%4?snow:color,x,y,z,.064,.064,Math.max(.13,length/27),0,prop.rotation.y)
        }
        for(let j=0;j<3;j++){
          const u=(t*1.2+j/3)%1,r=.68+u*.46
          halo.put(j===1?red:color,b.x,b.y+u*1.9,b.z,r,r,.86,H)
        }
      }else for(let j=0;j<12;j++){
        const u=(t*2+j/12)%1
        streak.put(j%2?blue:red,a.x+(j%2?-.54:.54),a.y-.18,a.z+u*4,.095,.09,.75)
      }
    }else if(id===piggyback){
      prop.position.set(b.x,b.y+.85,b.z+.23)
      prop.scale.setScalar(smooth((t-mountAt+.4)/.38)*smooth((kickAt+.23-t)/.25))
      if(t>kickAt&&t<landAt+.55)for(let i=0;i<18;i++){
        const u=(i/18+t*1.7)%1
        flecks.put(i%2?gold:snow,a.x+.38*Math.cos(i*7),a.y+.3+u*.6,a.z+u*3,.09,.09,.36)
      }
    }else if(id===parachute){
      prop.position.copy(b);prop.position.y+=.78
      prop.rotation.z=.175*Math.sin(t*3.6)
      prop.rotation.x=.094*Math.sin(t*4.6)
      const release=Math.max(0,t-12)
      prop.position.z+=release*5;prop.position.y+=release*1.6
      prop.scale.setScalar(smooth((t-.35)/.7)*smooth((15-t)/1.5))
    }else{
      prop.position.set(b.x,b.y+.72+5*(1-smooth(t/1.3)),b.z-.14)
      prop.rotation.y=.1*Math.sin(10*t)
      prop.rotation.z=.057*Math.cos(12*t)
      prop.scale.setScalar(smooth(t/.48)*smooth((12.1-t)/1.14))
    }
    if(!actor&&t<1){
      const u=smooth(t)
      const x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u
      plumes.put(color,x,1+u+Math.sin(u*PI)*2,z,.32,.32,.32)
    }
    if(pulse>=0&&pulse<.85){
      const r=.3+pulse*3.2
      halo.put(color,b.x,b.y+.14,b.z,r,r,1-pulse,H)
      for(let i=0;i<28;i++){
        const p=i*TAU/28
        flecks.put(i%2?gold:snow,b.x+r*Math.cos(p),b.y+.5+Math.sin(pulse*PI)*1.24,b.z+r*Math.sin(p),.1,.28,.12,p,t,p)
      }
    }
    for(const batch of pools)batch.end()
  }

  function boss(attack:number,leadDistance:number,p:number,time:number,targets:Target[]) {
    start(true)
    fx.position.set(0,0,-leadDistance)
    const phase=smooth(p/.236)*smooth((1-p)/.182)
    const strike=smooth((p-.33)/.1)*smooth((.652-p)/.168)
    const color=[0xffaf14,0x9842ff,0x25ffde][attack]
    const y=6.5+Math.sin(time*5)*.419+(1-phase)*10.54-strike*.758
    const charge = smooth((p-.166)/.242)*smooth((.569-p)/.085)
    if(attack===0) {
      if(!sun) {
        sun=sunBoss(shell)
        fx.add(sun.root)
      }
      const {root,fire,flame,aura}=sun
      const entry=smooth(p/.238),exit=smooth((p-.836)/.164)
      root.visible=true
      root.position.set(-12*(1-entry),7.31+.264*Math.sin(time*3)-.88*strike+exit*14,
        -11.3-43*(1-entry)+1.87*strike)
      root.rotation.set(.116+.207*strike,.095*Math.sin(time*2),-.58*(1-entry)+.093*Math.sin(time*3))
      root.scale.setScalar(.51+.49*entry+.087*strike)
      fire.rotation.z=time*.37+entry*.7
      flame.rotation.z=-time*.55
      aura.scale.setScalar(.964+.155*strike)
      root.updateMatrix()
      for(const s of sides){
        source.set(1.33*s,.411,3.844).applyMatrix4(root.matrix)
        plumes.put(0xfff566,source.x,source.y,source.z,charge*.731,charge*.493,charge*.462)
      }
      // A pair of rippling chequered mirages races away over the asphalt.
      for(let i=0;i<2;i++){
        const u=(p-.43-i*.085)/.304
        if(u<=0 || u>=1) continue
        const fade=smooth(u/.114)*smooth((1-u)/.18)
        for(let j=0;j<16;j++) {
          const x=(j-7.5)*1.315
          const h=.422+.182*Math.sin(j*.931-u*9)
          streak.put((j+i)%2?snow:color,x,h,2-u*51,1.32,.374*fade,1.31)
        }
      }
      for(let i=0;i<36;i++){
        const a=i*2.4+time*.292,u=(time*.561+i*.618)%1,r=4.2+u*3.3
        const w=.17*(1-u)*phase
        flecks.put(i%2?gold:0xff6814,root.position.x+r*Math.sin(a),root.position.y+r*Math.cos(a),
          root.position.z+u*2.44,w,w*3.92,w,0,0,-a)
      }
    } else if(attack===1) {
      if(!monster) {
        monster=octopus(shell)
        fx.add(monster.king)
      }
      const {king,arms}=monster
      king.visible=true
      king.position.set(0,y,-11+strike*1.62)
      king.scale.setScalar(.851+phase*.149+strike*.125)
      king.rotation.set(.196+strike*.145,.148*Math.sin(time*4),.115*Math.cos(time*5))
      arms.forEach((arm,i)=>{
        arm.rotation.x=.356*Math.sin(time*6+i)-strike*.552
        arm.rotation.z=.288*Math.sin(time*5+i*2)
      })
      for(let i=0;i<3;i++){
        const r=(1.113+((time*2+i/3)%1)*2.23)*charge
        halo.put(i%2?snow:color,0,y-1.458,-7.35,r,r,.586,.25)
      }
      plumes.put(color,0,y-1.498,-7.417,charge*.972,charge*.972,charge*.972)
      source.set(0,y-1.463,-7.33)
    } else {
      if(!ufo) {
        ufo=saucerBoss(shell)
        fx.add(ufo.root)
      }
      const {root,lights,pilot}=ufo
      const entry=smooth(p/.208),exit=smooth((p-.788)/.212)
      root.visible=true
      root.position.set(25*(1-entry)-27*exit+Math.sin(time*3)*.694,
        6.869+(1-phase)*4.42+.22*Math.sin(time*5)-.419*strike,-10.542-(1-phase)*8.4)
      root.rotation.set(.039+.023*Math.sin(time*5),.111*Math.sin(time*3),
        .512*(1-entry)-.578*exit+.063*Math.cos(time*4))
      lights.rotation.y=time*1.14
      pilot.position.set(0,1.847+.087*Math.cos(time*7)-.284*strike,.178)
      pilot.rotation.set(.317*strike,.256*Math.sin(time*3),.106*Math.sin(time*6))
      root.updateMatrix()
      source.set(0,-1.94,4.05).applyMatrix4(root.matrix)
      for(let i=0;i<4;i++){
        const u=(time*.907+i*.25)%1,r=(.528+1.871*(1-u))*charge
        halo.put(i%2?color:0xbc73ff,source.x,source.y,source.z,r,r,.968,.479)
      }
      plumes.put(0xdffffa,source.x,source.y,source.z,charge*1.116,charge*1.116,charge*1.116)
    }
    const linger=smooth((p-.387)/.058)*smooth(((attack===2?.68:attack===0?.9:1)-p)/.135)
    if(linger>0 || strike>0) {
      for(const target of targets) {
        const x=target.x,z=leadDistance-target.distance
        if(attack===0 && sun) source.set(x<0?-1.33:1.33,.411,3.844).applyMatrix4(sun.root.matrix)
        const dx=x-source.x,dy=.786-source.y,dz=z-source.z
        const len=Math.hypot(dx,dy,dz)
        // Aim local +Z at the runner in Three's default XYZ Euler order.
        const yaw=Math.asin(dx/len),pitch=Math.atan2(-dy,dz)
        if(attack===1) {
          streak.put(ink,dx*.5,.786-dy*.5,z-dz*.5,.28*strike,.28*strike,len,pitch,yaw)
          plumes.put(ink,x,.082,z,1.36*linger,.145*linger,1.53*linger)
          for(let i=0;i<8;i++){
            const u=(i/8+time*1.78)%1,r=(.321+.12*Math.sin(i))*strike
            plumes.put(i%3?ink:color,x-dx*u,.786-dy*u,z-dz*u,r,r,r*1.53,pitch,yaw)
          }
        } else {
          const reach=smooth((p-.358)/.072)
          const width=(attack===0?1.244:1.654)*strike
          const mx=source.x+dx*.5*reach,my=source.y+dy*.5*reach,mz=source.z+dz*.5*reach
          beam.put(color,mx,my,mz,width,width,len*reach,pitch,yaw)
          streak.put(attack===0?0xfff781:0xcfffef,mx,my,mz,.222*strike,.222*strike,len*reach,pitch,yaw)
          if(attack===2) for(let i=0;i<5;i++) {
            const u=reach*((i/5+time*1.211)%1),r=(.327+u*1.31)*strike
            halo.put(i%2?teal:0xcc87ff,source.x+dx*u,source.y+dy*u,source.z+dz*u,
              r,r,1.123,pitch,yaw)
          }
        }
        for(let i=0;i<3;i++){
          const u=(time*2+i/3)%1
          const r=(attack===1?.88:.86+u*.43)*linger
          halo.put(color,x,.097+u*1.461,z,r,r,1.117,H)
        }
        for(let i=0;i<12;i++) {
          const u=(time*2+i*.167)%1,a=i*2.4+time*2
          const r=(.04+.09*(1-u))*linger
          flecks.put(i%2?color:snow,x+Math.cos(a)*1.083,u*2.048,z+Math.sin(a),
            r,r*2.38,r,pitch,yaw,a)
        }
      }
    }
    for(const batch of pools) batch.end()
  }
  function dispose() {
    scene.remove(fx)
    const geometry=new Set<T.BufferGeometry>()
    const materials=new Set<T.Material>([shell])
    fx.traverse(node=>{
      if(node instanceof T.InstancedMesh) node.dispose()
      if(node instanceof T.Mesh) {
        geometry.add(node.geometry)
        materials.add(node.material)
      }
    })
    geometry.forEach(g=>g.dispose())
    materials.forEach(m=>m.dispose())
    message?.sprite.material.map?.dispose()
    message?.sprite.material.dispose()
  }
  return {skill,duel,boss,clear,dispose}
}
