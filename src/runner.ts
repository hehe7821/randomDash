import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { stepTempo } from './steps'

const tau = Math.PI * 2
const ink = '#20223e'
const cream = '#fff9e9'

function square(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c
}

/** Circular portraits for both the starting grid and the helmet. */
export function faceCanvas(index: number): HTMLCanvasElement {
  const c = square(384)
  const ctx = c.getContext('2d')!
  ctx.scale(1.5, 1.5)
  ctx.lineCap = ctx.lineJoin = 'round'
  const mood = index % 12
  function oval(x: number, y: number, w: number, h: number, color = ink, turn = 0) {
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, turn, 0, tau)
    ctx.fillStyle = color
    ctx.fill()
  }
  function stroke(path: string, width = 8, color = ink) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke(new Path2D(path))
  }

  oval(128, 128, 128, 128, ['#ffefcf', '#f9f5e6', '#ffdc86', '#f1e9d7'][mood % 4])
  ctx.clip()
  ctx.translate(128, 126)
  ctx.rotate([-.05, 0, .11, -.16][mood % 4])
  if (mood === 2) {
    // Sunglasses, tilted completely independently of the grin.
    stroke('M-130 -31 L129 -31', 14)
    ctx.fillStyle = ink
    ctx.fill(new Path2D('M-103 -31 H-8 Q-10 29 -52 23 Q-101 26 -103 -31 M8 -31 H103 Q99 24 53 23 Q12 24 8 -31'))
    stroke('M-76 -6 l12 -13 M-59 -6 l12 -13 M41 -6 l12 -13 M58 -6 l12 -13', 6, cream)
  } else {
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.scale(s, 1)
      if (mood === 4 || (mood === 10 && s > 0)) {
        stroke('M81 -49 L32 -15 L85 4', 14)
      } else if (mood === 7) {
        stroke('M28 -41 L79 9 M28 9 L79 -41', 13)
      } else if (mood === 5 || mood === 11) {
        stroke('M25 -18 L77 -18', 11)
        oval(54, -7, 10, 14)
        stroke('M39 14 Q56 20 75 12', 4)
      } else if (mood === 0) {
        oval(56, -14, 10, 13)
      } else {
        ctx.rotate(mood === 1 ? .22 : -.04)
        const w = mood === 3 && s > 0 ? 19 : 32
        oval(51, -17, w, w + 3)
        oval(51, -17, w - 6, w - 4, '#fff')
        oval(51 + (mood === 9 ? 8 : -6) * s, -12, 8, 10)
      }
      if (mood === 1 || mood === 6) stroke('M17 -49 L87 -69', 12)
      if (mood === 0 || mood === 5 || mood === 10) {
        stroke(s > 0 ? 'M32 -42 L75 -54' : 'M37 -52 L78 -47', 7)
      }
      if (mood === 8 || mood === 11) stroke('M36 -69 L81 -51', 9)
      ctx.restore()
    }
  }

  switch (mood) {
    case 0: stroke('M-29 44 L27 44', 10); break
    case 1: case 10:
      ctx.fillStyle = ink
      ctx.fill(new Path2D('M-65 26 Q-4 48 66 22 Q43 88 -19 75 Q-54 70 -65 26'))
      stroke('M-45 43 Q-2 54 44 41', 12, '#fff')
      break
    case 2: case 6: stroke('M-33 43 Q24 69 64 29 M54 25 L72 37', 9); break
    case 3: case 8: oval(0, 56, 21, 28); break
    case 4:
      oval(0, 50, 42, 37)
      oval(0, 68, 29, 14, '#ff5b4b')
      break
    case 5: stroke('M-45 55 Q-3 30 44 53'); break
    case 7: stroke('M-56 44 l25 -8 19 17 19 -17 19 17 26 -11'); break
    case 9: stroke('M-65 15 Q0 116 64 14', 11); break
    case 11: stroke('M-35 54 Q-8 48 33 53', 10); break
  }
  if (mood === 11 || mood === 8 || mood === 3) {
    ctx.fillStyle = '#49a0f8'
    ctx.fill(new Path2D('M87 -64 Q119 -14 88 -12 Q65 -11 87 -64'))
  }
  return c
}

// The face, numerals, racing stripes and flat suit colours occupy one atlas.
// Each runner can change its colour and portrait independently in one draw.
function uniform(color: string, index: number, photo?: string) {
  const c = square(512)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 512, 512)
  ctx.drawImage(faceCanvas(index), 0, 0)
  ctx.fillStyle = cream
  ctx.fillRect(384, 0, 128, 128)
  ctx.font = 'italic 900 77px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = ink
  ctx.fillText(String(index + 1).padStart(2, '0'), 444, 92)
  ctx.fillStyle = cream
  ctx.fillRect(202, 400, 108, 76)
  ctx.fillStyle = color
  ctx.fillRect(213, 400, 86, 76)
  ctx.fillStyle = cream
  ctx.fillRect(221, 400, 70, 76)
  ctx.fillRect(400, 155, 96, 96)
  ctx.fillStyle = ink
  ctx.fillRect(400, 269, 96, 96)
  ctx.fillStyle = '#ff5024'
  ctx.fillRect(400, 403, 96, 92)
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  if (photo?.startsWith('data:image/')) {
    const img = new Image()
    img.onload = () => {
      const s = Math.min(img.width, img.height)
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 384, 384)
      texture.needsUpdate = true
    }
    img.src = photo
  }
  return texture
}

function makeRig() {
  const bones: THREE.Bone[] = []
  function joint(parent: THREE.Bone | null, x: number, y: number, z = 0) {
    const b = new THREE.Bone()
    bones.push(b)
    b.position.set(x, y, z)
    parent?.add(b)
    return b
  }
  const hips = joint(null, 0, .57)
  const chest = joint(hips, 0, .045)
  const tv = joint(chest, 0, .835)
  const limbs = [-1, 1].map(s => {
    const arm = joint(chest, s * .195, .305)
    const elbow = joint(arm, 0, -.211)
    const leg = joint(hips, s * .099, 0)
    const knee = joint(leg, 0, -.244)
    const foot = joint(knee, 0, -.244)
    return { s, arm, elbow, leg, knee, foot }
  })
  hips.updateMatrixWorld(true)
  return { hips, chest, tv, limbs, bones }
}

type Paint = 'team' | 'ink' | 'cream' | 'signal' | 'stripe' | 'face' | 'bib'
type Rig = ReturnType<typeof makeRig>

// Each rigid piece attaches to a single joint. This keeps the sharp outline of
// the old portable TV and avoids submitting a draw per accessory or limb.
function geometryFor({ hips, chest, tv, limbs, bones }: Rig) {
  const pieces: THREE.BufferGeometry[] = []
  function add(parent: THREE.Bone, geo: THREE.BufferGeometry, paint: Paint, x: number, y: number, z: number, ry = 0, rx = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo
    const uv = g.getAttribute('uv')
    const n = uv.count
    const indices = new Uint16Array(n * 4)
    const weights = new Float32Array(n * 4)
    const joint = bones.indexOf(parent)
    for (let i = 0; i < n; i++) {
      indices[i * 4] = joint
      weights[i * 4] = 1
      const u = uv.getX(i), v = uv.getY(i)
      switch (paint) {
        case 'team': uv.setXY(i, .16, .13); break
        case 'cream': uv.setXY(i, .875, .6); break
        case 'ink': uv.setXY(i, .875, .39); break
        case 'signal': uv.setXY(i, .875, .13); break
        case 'face': uv.setXY(i, .004 + .742 * u, .254 + .742 * v); break
        case 'stripe': uv.setXY(i, .5 + g.getAttribute('position').getX(i) * .54, .14); break
        case 'bib': uv.setXY(i, .76 + .23 * u, .76 + .23 * v); break
      }
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
    g.rotateX(rx).rotateY(ry).translate(x, y, z).applyMatrix4(parent.matrixWorld)
    pieces.push(g)
  }
  function box(b: THREE.Bone, p: Paint, x: number, y: number, z: number, w: number, h: number, d: number, radius = 0) {
    const g = radius ? new RoundedBoxGeometry(w, h, d, w > .7 ? 3 : 1, radius) : new THREE.BoxGeometry(w, h, d)
    add(b, g, p, x, y, z)
  }
  function ball(b: THREE.Bone, p: Paint, x: number, y: number, z: number, w: number, h = w, d = w) {
    add(b, new THREE.SphereGeometry(1, 10, 7).scale(w, h, d), p, x, y, z)
  }
  function bib(b: THREE.Bone, x: number, y: number, z: number, size: number, angle = 0) {
    add(b, new THREE.PlaneGeometry(size, size), 'bib', x, y, z, angle)
  }

  // Stripe wraps around the housing. Leave the side and rear panels legible
  // when the broadcast cuts from face-on to tracking the field from behind.
  box(tv, 'stripe', 0, 0, 0, .98, .8, .675, .085)
  box(tv, 'ink', 0, 0, -.323, .907, .722, .084, .041)
  add(tv, new THREE.CircleGeometry(.337, 48), 'face', .065, 0, -.369, Math.PI)
  for (const y of [.209, .057]) {
    add(tv, new THREE.CylinderGeometry(.055, .055, .035, 16), 'cream', -.353, y, -.371, 0, -Math.PI / 2)
    box(tv, 'ink', -.353, y, -.39, .017, .076, .006)
  }
  for (let i = 0; i < 4; i++) box(tv, 'team', -.353, -.069 - i * .033, -.368, .099, .011, .005)
  ball(tv, 'signal', -.354, -.266, -.366, .025)
  box(tv, 'ink', 0, .009, .34, .428, .427, .03, .015)
  bib(tv, 0, .009, .357, .39)
  for (const { s } of limbs) {
    box(tv, 'ink', s * .489, .043, -.024, .027, .364, .363, .013)
    bib(tv, s * .504, .043, -.024, .336, s * Math.PI / 2)
    for (let i = 0; i < 4; i++) {
      box(tv, 'ink', s * (.286 + i * .036), .011, .338, .017, .278, .006)
      box(tv, 'ink', s * .491, -.214, -.12 + i * .072, .007, .081, .029)
    }
  }

  box(chest, 'team', 0, .193, 0, .367, .473, .264, .093)
  box(chest, 'ink', 0, .024, 0, .381, .068, .274, .033)
  box(chest, 'cream', 0, .024, -.14, .104, .055, .025, .012)
  bib(chest, 0, .197, -.134, .202, Math.PI)
  ball(hips, 'ink', 0, .003, 0, .187, .114, .132)
  for (const { s, arm, elbow, leg, knee, foot } of limbs) {
    ball(arm, 'team', 0, -.074, 0, .084, .152, .084)
    add(arm, new THREE.CylinderGeometry(.089, .08, .055, 12), 'cream', 0, -.129, 0)
    ball(elbow, 'team', 0, -.067, 0, .069, .132, .069)
    add(elbow, new THREE.CylinderGeometry(.072, .076, .062, 10), 'ink', 0, -.145, 0)
    box(elbow, 'cream', 0, -.234, 0, .165, .172, .178, .066)
    ball(elbow, 'cream', -s * .057, -.21, -.064, .043, .058, .042)
    ball(leg, 'ink', 0, -.089, 0, .089, .19, .091)
    ball(knee, 'team', 0, -.096, 0, .071, .163, .069)
    add(knee, new THREE.CylinderGeometry(.077, .07, .077, 12), 'cream', 0, -.163, 0)
    box(foot, 'team', 0, .003, -.048, .175, .129, .285, .057)
    box(foot, 'cream', 0, -.052, -.053, .19, .06, .316, .029)
    box(foot, 'ink', 0, .048, -.101, .16, .028, .051, .012)
  }
  return mergeGeometries(pieces)!
}

let model: THREE.BufferGeometry | undefined
let shade: THREE.CanvasTexture | undefined
function groundShadow() {
  if (!shade) {
    const c = square(64)
    const ctx = c.getContext('2d')!
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, '#0b1636')
    gradient.addColorStop(.55, '#0b1636bc')
    gradient.addColorStop(1, '#0b163600')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 64, 64)
    shade = new THREE.CanvasTexture(c)
  }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.12),
    new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(.07, .018, -.05)
  return shadow
}

// Eight poses from heel strike, through toe-off and recovery, to full reach.
// Absolute angles (thigh, shin, shoe), in degrees relative to vertical.
const stride = [
  [48, 29, 14], [34, -34, 0], [-18, -37, -43], [-57, -103, -83],
  [-24, -136, -71], [49, -91, -36], [84, -16, -4], [73, 31, 15],
]
function sample(phase: number, column: number) {
  const k = Math.floor(phase), u = phase - k
  const a = stride[(k + 7) % 8][column], b = stride[k % 8][column]
  const c = stride[(k + 1) % 8][column], d = stride[(k + 2) % 8][column]
  return THREE.MathUtils.degToRad(b + .5 * u * (c - a +
    u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))))
}

type Mode = 'idle' | 'run' | 'ride' | 'hit' | 'win' | 'jump' | 'passenger' | 'swing'
export function createRunner(color: string, index: number, photo?: string) {
  const root = new THREE.Group()
  const rig = makeRig()
  const { hips, chest, tv, limbs } = rig
  const map = uniform(color, index, photo)
  model ??= geometryFor(rig)
  const mesh = new THREE.SkinnedMesh(model, new THREE.MeshPhongMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .19,
    specular: 0x242424, shininess: 34,
  }))
  mesh.add(hips)
  mesh.bind(new THREE.Skeleton(rig.bones))
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.62)
  const shadow = groundShadow()
  root.add(mesh, shadow)

  let previous = 0
  let phase = (index * .618) % 1
  let lean = 0
  function animate(time: number, speed: number, mode: Mode, crouch=0, greeting=0) {
    const delta = time - previous
    previous = time
    const reset = delta < 0 || delta > .5
    if (reset) phase = (time * 3.75 + 1000 + index * .618) % 1
    else phase = (phase + delta * 3.75 * stepTempo(speed)) % 1
    const t = time * 4.2 + index * 2.4
    const twist = Math.cos(tau * phase)
    const bounce = Math.sin(tau * phase * 2)
    const run = mode === 'run', hit = mode === 'hit', ride = mode === 'ride', win = mode === 'win'
    const jump = win ? Math.max(0, Math.sin(t * 2)) * .31 : hit ? .42 + .13 * Math.sin(t * 3) : greeting*.058*Math.max(0,Math.sin(t*2))
    const target = run ? THREE.MathUtils.smoothstep(speed, 3, 20) : 0
    lean = reset ? target : THREE.MathUtils.damp(lean,target,12,delta)
    const passenger=mode==='passenger'
    const pitch = passenger ? -.17-crouch*.33 : mode==='jump' ? -.32 : run ? -.61 - .31 * lean - .18 * crouch + .023 * bounce : ride ? -.26 : hit ? .39 : -.04 + .035 * Math.sin(t)
    const yaw = run ? -.093 * twist : .086 * Math.sin(t * .83)
    hips.position.x = run ? -.037 * twist : .014 * Math.sin(t)
    const squat=.95+.38*crouch
    hips.position.y = passenger ? .084+.488*Math.cos(squat) : run ? .515 - .023 * bounce : (ride ? .464 : .567) + jump
    chest.rotation.set(pitch, yaw, run ? .056 * twist : hit ? .41 * Math.sin(t * 3) : .025 * Math.cos(t))
    // Keep the portrait readable and clear of the shoulders at full lean.
    tv.position.y = run ? .89 : .835
    tv.rotation.set(-pitch * (run ? .91 : .84) + .041 * Math.cos(t * 2),
      -yaw * .71 + (run ? .11 : .25) * Math.sin(t * .62), .04 * Math.sin(t * 1.3))
    tv.rotation.y*=1-greeting*.87
    tv.rotation.z+=greeting*(index%2?-.1:.1)
    for (const { s, arm, elbow, leg, knee, foot } of limbs) {
      if(passenger){
        leg.rotation.set(squat,0,s*.34)
        knee.rotation.x=-squat*2
        foot.rotation.x=squat
        arm.rotation.set(.58-crouch*1.5,0,s*(.77+.08*Math.sin(t*3)))
        elbow.rotation.x=.57
      }else if(mode==='swing'){
        leg.rotation.set(.32+s*.36,0,s*.19)
        knee.rotation.x=-1.14
        foot.rotation.x=.43
        arm.rotation.set(.12,0,s===1?2.54:-1.39)
        elbow.rotation.x=.45
      }else if(mode==='jump'){
        leg.rotation.set(s===1?1.31:-.28,0,s*.15)
        knee.rotation.x=s===1?-1.16:-1.43
        foot.rotation.x=.55
        arm.rotation.set(-s*1.15,0,s*.66)
        elbow.rotation.x=.82
      } else if (run) {
        const k = phase * 8 + (s === 1 ? 0 : 4)
        const thigh = sample(k, 0), shin = sample(k, 1), shoe = sample(k, 2)
        leg.rotation.set(thigh, 0, s * .06)
        knee.rotation.x = shin - thigh
        foot.rotation.x = shoe - shin
        // During stance, align the heel or the toe with the asphalt.
        const sole = .029 + .053 * Math.cos(shoe) + (shoe < 0 ? -.182 : .076) * Math.sin(shoe)
        const contact = .244 * (Math.cos(thigh) + Math.cos(shin)) + sole
        if (k % 4 < 2.5) hips.position.y = Math.max(hips.position.y, contact)
        // Sweep both arms behind the shoulders, with a small trailing flutter.
        arm.rotation.set(-1.52 - .22 * lean - pitch + s * .074 * twist, 0, s * .39)
        elbow.rotation.x = .09 + .055 * s * Math.sin(tau * phase)
      } else {
        const bend = ride ? .684 : hit ? .87 + s * .65 * Math.cos(4 * t) : .16 + jump
        leg.rotation.set(bend, 0, s * (hit ? .46 : .1))
        knee.rotation.x = -bend * 2
        foot.rotation.x = bend
        const wave = win || hit
        arm.rotation.set(ride ? .35 : -.28, 0, s * (wave ? 1.95 + .16 * Math.sin(3 * t)
          : ride ? 1.26 + s * .19 * Math.cos(t) : .28 + .075 * Math.cos(t)))
        elbow.rotation.x = wave ? .27 : ride ? .1 : .6 + .14 * Math.sin(t)
        if(greeting&&s===(index%2?1:-1)){
          arm.rotation.z+=s*greeting*(1.69+.27*Math.sin(t*3))
          arm.rotation.x+=greeting*.6
          elbow.rotation.x+=greeting*.45
        }
      }
    }
    shadow.visible = !ride && !passenger && root.rotation.x===0
    shadow.position.y=.018-root.position.y
    shadow.material.opacity = Math.max(.08,.62 - root.position.y*.23 - Math.max(0, hips.position.y - .5) * .6)
  }
  animate(0, 0, 'idle')
  return { root, animate, head: tv }
}

