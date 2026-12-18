// Build a stand-in out/scans/Carla.glb for local runs when the Renderpeople
// models are not on hand. The game re-cuts almost the whole figure in code
// (src/player/): it reads only the scan's face, hands and legs, plus the
// skeleton's joint names and bind positions. This script writes a GLB with
// the same joint names at human proportions, a smooth head, hands and legs,
// one skin texture, and a minimal "Walk" clip, so the game builds and plays
// with a placeholder Rook. Replace out/scans/Carla.glb with the real model
// (see "Get the character model" in README.md) for the finished character.
import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const MM = .001
const BONES = []
const bone = (name, parent, x, y, z) => { BONES.push({ name, parent, p: [x*MM, y*MM, z*MM] }) }
// --- skeleton, millimetres, +Y up, +Z forward, +X her left -----------------
const A = .70710678
const arm = { d: [A, -A, 0], n: [A, A, 0] }
bone('root', null, 0, 0, 0)
bone('hip', 'root', 0, 952, 0)
bone('spine_01', 'hip', 0, 1030, 0)
bone('spine_02', 'spine_01', 0, 1120, 0)
bone('spine_03', 'spine_02', 0, 1280, 0)
bone('neck', 'spine_03', 0, 1436, -4)
bone('head', 'neck', 0, 1512, 6)
bone('head_end', 'head', 0, 1730, 6)

const DIGITS = [
  ['index', 32, 40, 26, 21, 160],
  ['middle', 11, 44, 29, 23, 215],
  ['ring', -10, 41, 27, 21, 270],
  ['pinky', -30, 33, 21, 18, 325],
]
for (const [suffix, sg] of [['_l', 1], ['_r', -1]]) {
  const d = [arm.d[0]*sg, arm.d[1], 0]
  bone('shoulder'+suffix, 'spine_03', 58*sg, 1408, -4)
  bone('upperarm'+suffix, 'shoulder'+suffix, 185*sg, 1380, 0)
  bone('lowerarm'+suffix, 'upperarm'+suffix, 185*sg + d[0]*285, 1380 + d[1]*285, 0)
  const wrist = [185*sg + d[0]*285 + d[0]*245, 1380 + d[1]*285 + d[1]*245, 0]
  bone('hand'+suffix, 'lowerarm'+suffix, wrist[0], wrist[1], wrist[2])
  for (const [digit, z, l1, l2, l3, spread] of DIGITS) {
    const splay = (Math.round(spread) - 210)/1000
    const base = [wrist[0] + d[0]*92 + splay*d[0], wrist[1] + d[1]*92 + splay*d[1], z]
    const p2 = [base[0] + d[0]*l1, base[1] + d[1]*l1, z]
    const p3 = [p2[0] + d[0]*l2, p2[1] + d[1]*l2, z]
    bone(digit+'_01'+suffix, 'hand'+suffix, base[0], base[1], base[2])
    bone(digit+'_02'+suffix, digit+'_01'+suffix, p2[0], p2[1], p2[2])
    bone(digit+'_03'+suffix, digit+'_02'+suffix, p3[0], p3[1], p3[2])
  }
  const td = [d[0]*.52 + .0, d[1]*.52, .854]
  const tl = Math.hypot(td[0], td[1], td[2])
  const tdir = [td[0]/tl, td[1]/tl, td[2]/tl]
  const tb = [wrist[0] + d[0]*20, wrist[1] + d[1]*20, 34]
  const t2 = [tb[0] + tdir[0]*34, tb[1] + tdir[1]*34, tb[2] + tdir[2]*34]
  const t3 = [t2[0] + tdir[0]*28, t2[1] + tdir[1]*28, t2[2] + tdir[2]*28]
  bone('thumb_01'+suffix, 'hand'+suffix, tb[0], tb[1], tb[2])
  bone('thumb_02'+suffix, 'thumb_01'+suffix, t2[0], t2[1], t2[2])
  bone('thumb_03'+suffix, 'thumb_02'+suffix, t3[0], t3[1], t3[2])

  bone('upperleg'+suffix, 'hip', 90*sg, 952, 0)
  bone('lowerleg'+suffix, 'upperleg'+suffix, 90*sg, 500, 4)
  bone('lowerleg_twist'+suffix, 'lowerleg'+suffix, 90*sg, 500, 4)
  bone('foot'+suffix, 'lowerleg'+suffix, 90*sg, 96, 0)
  bone('ball'+suffix, 'foot'+suffix, 90*sg, 96, 20)
  bone('foot_end'+suffix, 'ball'+suffix, 90*sg, 30, 205)
}
const BONE = Object.fromEntries(BONES.map((b, i) => [b.name, i]))
const WRIST = name => {
  const sg = name.endsWith('_l') ? 1 : -1
  const d = [arm.d[0]*sg, arm.d[1], 0]
  return { sg, d, n: [arm.n[0]*sg, arm.n[1], 0], w: [185*sg + d[0]*530, 1380 + d[1]*530, 0] }
}

// --- geometry --------------------------------------------------------------
const positions = [], normals = [], uvs = [], joints = [], weights = [], tris = []
function part(verts, indices) {
  // verts: [{ p:[mm], uv:[u,v], w:[[bone,weight],...] }]
  const base = positions.length/3
  const norm = new Float64Array(verts.length*3)
  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k], b = indices[k+1], c = indices[k+2]
    const pa = verts[a].p, pb = verts[b].p, pc = verts[c].p
    const ux = pb[0]-pa[0], uy = pb[1]-pa[1], uz = pb[2]-pa[2]
    const vx = pc[0]-pa[0], vy = pc[1]-pa[1], vz = pc[2]-pa[2]
    const nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx
    for (const i of [a, b, c]) { norm[i*3] += nx; norm[i*3+1] += ny; norm[i*3+2] += nz }
  }
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i]
    positions.push(v.p[0]*MM, v.p[1]*MM, v.p[2]*MM)
    let l = Math.hypot(norm[i*3], norm[i*3+1], norm[i*3+2]) || 1
    normals.push(norm[i*3]/l, norm[i*3+1]/l, norm[i*3+2]/l)
    uvs.push(v.uv[0], v.uv[1])
    const pairs = v.w.slice().sort((x, y) => y[1]-x[1]).slice(0, 4)
    const total = pairs.reduce((s, [, x]) => s + x, 0)
    for (let k = 0; k < 4; k++) {
      const [name, weight] = pairs[k] ?? ['root', 0]
      joints.push(BONE[name] ?? 0)
      weights.push(k < pairs.length ? weight/total : 0)
    }
  }
  for (const i of indices) tris.push(base + i)
}

// +wind: ring of n points starting at +U, turning toward +V, around axis
function ring(center, U, V, n) {
  const pts = []
  for (let i = 0; i < n; i++) {
    const a = i/n*Math.PI*2, c = Math.cos(a), s = Math.sin(a)
    pts.push([center[0] + U[0]*c + V[0]*s, center[1] + U[1]*c + V[1]*s, center[2] + U[2]*c + V[2]*s])
  }
  return pts
}
// Loft a list of rings (same point count, in order along the limb) into a
// part. Winding: (k,i), (k,i+1), (k+1,i) is outward when V x along = U.
function loft(rings, weightOf, uvOf, { capStart = true, capEnd = true } = {}) {
  const n = rings[0].length, verts = [], indices = []
  const row = (k, i) => k*n + i
  rings.forEach((pts, k) => pts.forEach((p, i) => verts.push({
    p, uv: uvOf(k/(rings.length-1), i/n), w: weightOf(p, k/(rings.length-1))
  })))
  for (let k = 0; k < rings.length-1; k++) for (let i = 0; i < n; i++) {
    const a = row(k, i), b = row(k, (i+1)%n), c = row(k+1, i), d = row(k+1, (i+1)%n)
    indices.push(a, b, c, b, d, c)
  }
  if (capStart) {
    const center = rings[0].reduce((s, p) => [s[0]+p[0]/n, s[1]+p[1]/n, s[2]+p[2]/n], [0,0,0])
    const ci = verts.length
    verts.push({ p: center, uv: [.5, .5], w: weightOf(center, 0) })
    for (let i = 0; i < n; i++) indices.push(ci, row(0, (i+1)%n), row(0, i))
  }
  if (capEnd) {
    const last = rings.length-1
    const center = rings[last].reduce((s, p) => [s[0]+p[0]/n, s[1]+p[1]/n, s[2]+p[2]/n], [0,0,0])
    const ci = verts.length
    verts.push({ p: center, uv: [.5, .5], w: weightOf(center, 1) })
    for (let i = 0; i < n; i++) indices.push(ci, row(last, i), row(last, (i+1)%n))
  }
  part(verts, indices)
}

// Head: ellipsoid around the face, weighted to the head bone.
{
  const R = 40, C = 26, verts = [], indices = []
  const cy = 1588, ry = 112, rx = 80, rz = 104, cz = 4
  for (let j = 0; j <= C; j++) {
    const theta = Math.PI*(.02 + .96*j/C)
    for (let i = 0; i <= R; i++) {
      const phi = i/R*Math.PI*2
      verts.push({
        p: [rx*Math.sin(theta)*Math.sin(phi), cy + ry*Math.cos(theta), cz + rz*Math.sin(theta)*Math.cos(phi)],
        uv: [i/R, 1 - j/C], w: [['head', 1]]
      })
    }
  }
  for (let j = 0; j < C; j++) for (let i = 0; i < R; i++) {
    const a = j*(R+1) + i, b = a + 1, c = a + R + 1, d = c + 1
    indices.push(a, c, b, b, c, d)
  }
  part(verts, indices)
}

// Hands: a palm and five fingers along the A-pose arm, weighted to hand.
for (const suffix of ['_l', '_r']) {
  const { d, n, w } = WRIST(suffix)
  const z = [0, 0, 1], sg = suffix.endsWith('_l') ? 1 : -1
  const weight = [['hand'+suffix, 1]]
  const palmProfile = [
    [-16, 20, 26], [0, 19, 30], [25, 17, 37], [55, 15, 42], [85, 14, 44], [98, 12, 42]
  ]
  const palm = palmProfile.map(([s, h, wd]) => ring(
    [w[0] + d[0]*s, w[1] + d[1]*s, w[2]],
    [n[0]*h, n[1]*h, 0], [0, 0, wd], 12))
  loft(palm, () => weight, (t, u) => [u, t], { capStart: true, capEnd: true })
  for (const [digit, zo, l1, l2, l3] of DIGITS) {
    const L = l1 + l2 + l3 - 6
    const rings = []
    for (let k = 0; k <= 5; k++) {
      const s = k/5, r = 9.6 - 3.2*s
      rings.push(ring([w[0] + d[0]*(92 + L*s), w[1] + d[1]*(92 + L*s), zo],
        [n[0]*r, n[1]*r, 0], [0, 0, r*1.05], 6))
    }
    loft(rings, () => weight, (t, u) => [u, t], { capStart: true, capEnd: true })
  }
  // Thumb
  const td = [d[0]*.52, d[1]*.52, .854], tl = Math.hypot(...td), tdir = td.map(v => v/tl)
  const tb = [w[0] + d[0]*20, w[1] + d[1]*20, 34]
  const trings = []
  for (let k = 0; k <= 4; k++) {
    const s = k/4, r = 11 - 4*s
    trings.push(ring([tb[0] + tdir[0]*66*s, tb[1] + tdir[1]*66*s, tb[2] + tdir[2]*66*s],
      [0, 0, r], [sg*r, -r*sg, 0], 6))
  }
  loft(trings, () => weight, (t, u) => [u, t], { capStart: true, capEnd: true })
}

// Legs: denim tubes from just above the sneaker cuffs to the hip.
for (const suffix of ['_l', '_r']) {
  const sg = suffix.endsWith('_l') ? 1 : -1
  const rows = [225, 400, 440, 480, 520, 560, 600, 650, 700, 750, 800, 850, 900, 935, 960]
  const profile = [[225, 46, 50], [400, 58, 62], [500, 68, 74], [650, 84, 90], [800, 94, 96], [900, 100, 96], [960, 102, 92]]
  const radius = y => {
    let i = 1
    while (i < profile.length-1 && profile[i][0] < y) i++
    const a = profile[i-1], b = profile[i], t = (y-a[0])/(b[0]-a[0])
    return [a[1] + (b[1]-a[1])*t, a[2] + (b[2]-a[2])*t]
  }
  const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x-a)/(b-a))); return t*t*(3-2*t) }
  const weightOf = p => {
    const y = p[1]
    const hip = smoothstep(880, 955, y)
    const thigh = smoothstep(450, 550, y)
    const w = [['hip', hip], ['upperleg'+suffix, (1-hip)*thigh], ['lowerleg'+suffix, (1-hip)*(1-thigh)]]
    return w.filter(([, x]) => x > .0001)
  }
  const rings = rows.map(y => {
    const [rx, rz] = radius(y)
    return ring([90*sg, y, 0], [0, 0, rz], [rx*sg, 0, 0], 24)
  })
  loft(rings, weightOf, (t, u) => [u, t], { capStart: true, capEnd: true })
}

// --- skin texture ----------------------------------------------------------
// A skin-tone map with soft brush-like mottling (a flat fill would be pruned).
const skin = Buffer.alloc(256*256*3)
for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
  const wave = Math.sin(x*.07)*6 + Math.cos(y*.05)*5 + Math.sin((x+y)*.031)*4
  const grain = ((x*73 + y*151) % 17)/17*6 - 3
  const i = (y*256 + x)*3
  skin[i] = 185 + wave + grain
  skin[i+1] = 88 + wave*.55 + grain*.5
  skin[i+2] = 65 + wave*.4 + grain*.4
}
const image = await sharp(skin, { raw: { width: 256, height: 256, channels: 3 } })
  .jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer()

// --- GLB -------------------------------------------------------------------
const chunks = []
const bufferViews = [], accessors = []
function view(buf, target) {
  while (Buffer.concat(chunks).length % 4) chunks.push(Buffer.alloc(1))
  const offset = Buffer.concat(chunks).length
  chunks.push(buf)
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, ...(target ? { target } : {}) })
  return bufferViews.length - 1
}
const TYPES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const COMP = { f32: 5126, u16: 5123, u32: 5125 }
function accessor(values, type, comp = 'f32', { bounds = false, target = 0 } = {}) {
  const size = TYPES[type], typed = comp === 'f32' ? new Float32Array(values)
    : comp === 'u16' ? new Uint16Array(values) : new Uint32Array(values)
  const pad = comp === 'u16' ? 2 : 4
  if (typed.byteLength % pad) throw Error('Accessor size')
  const acc = { bufferView: view(Buffer.from(typed.buffer), target), componentType: COMP[comp],
    count: typed.length/size, type }
  if (bounds) {
    const out = []
    for (let k = 0; k < size; k++) {
      let lo = Infinity, hi = -Infinity
      for (let i = k; i < typed.length; i += size) { lo = Math.min(lo, typed[i]); hi = Math.max(hi, typed[i]) }
      out.push([lo, hi])
    }
    acc.min = out.map(x => x[0]); acc.max = out.map(x => x[1])
  }
  accessors.push(acc)
  return accessors.length - 1
}

const geom = {
  POSITION: accessor(positions, 'VEC3', 'f32', { bounds: true, target: 34962 }),
  NORMAL: accessor(normals, 'VEC3', 'f32', { target: 34962 }),
  TEXCOORD_0: accessor(uvs, 'VEC2', 'f32', { target: 34962 }),
  JOINTS_0: accessor(joints, 'VEC4', 'u16', { target: 34962 }),
  WEIGHTS_0: accessor(weights, 'VEC4', 'f32', { target: 34962 }),
}
const indexAcc = accessor(tris, 'SCALAR', positions.length/3 < 65536 ? 'u16' : 'u32', { target: 34963 })
const imageView = view(image)
const ibm = []
for (const b of BONES) ibm.push(1,0,0,0, 0,1,0,0, 0,0,1,0, -b.p[0],-b.p[1],-b.p[2],1)
const ibmAcc = accessor(ibm, 'MAT4')

const nodes = [{ name: 'Carla', mesh: 0, skin: 0 }]
const children = BONES.map(() => [])
BONES.forEach((b, i) => {
  const p = b.parent ? BONES[BONE[b.parent]].p : [0, 0, 0]
  const node = { name: b.name, translation: [b.p[0]-p[0], b.p[1]-p[1], b.p[2]-p[2]] }
  nodes.push(node)
  if (b.parent) children[BONE[b.parent]].push(i+1)
})
BONES.forEach((b, i) => { if (children[i].length) nodes[i+1].children = children[i] })

// A short walk-like rock on the left thigh, so the loader reads a Walk clip.
const timeAcc = accessor([0, .5, 1], 'SCALAR', 'f32', { bounds: true })
const t = .07
// glTF quaternions are [x, y, z, w]
const rotFix = accessor([0, 0, 0, 1,  Math.sin(-t/2), 0, 0, Math.cos(-t/2),  0, 0, 0, 1], 'VEC4')

const data = {
  asset: { version: '2.0', generator: 'swingverse placeholder rig' },
  scene: 0,
  scenes: [{ nodes: [0, 1] }],
  nodes,
  meshes: [{ primitives: [{ attributes: geom, indices: indexAcc, material: 0 }] }],
  skins: [{ skeleton: 1, joints: BONES.map((_, i) => i+1), inverseBindMatrices: ibmAcc }],
  materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, roughnessFactor: .71, metallicFactor: 0 } }],
  textures: [{ source: 0 }],
  images: [{ bufferView: imageView, mimeType: 'image/jpeg' }],
  animations: [{
    name: 'Walk',
    channels: [{ sampler: 0, target: { node: 1 + BONE.upperleg_l, path: 'rotation' } }],
    samplers: [{ input: timeAcc, output: rotFix, interpolation: 'LINEAR' }]
  }],
  accessors, bufferViews,
}
const bin = Buffer.concat(chunks)
data.buffers = [{ byteLength: bin.length }]
const text = Buffer.from(JSON.stringify(data))
const textPad = Buffer.alloc((4 - text.length % 4) % 4, 0x20)
const binPad = Buffer.alloc((4 - bin.length % 4) % 4, 0)
const json = Buffer.concat([text, textPad]), blob = Buffer.concat([bin, binPad])
const header = Buffer.alloc(12)
header.write('glTF', 0, 'ascii'); header.writeUInt32LE(2, 4)
header.writeUInt32LE(12 + 8 + json.length + 8 + blob.length, 8)
const jh = Buffer.alloc(8); jh.writeUInt32LE(json.length, 0); jh.write('JSON', 4, 'ascii')
const bh = Buffer.alloc(8); bh.writeUInt32LE(blob.length, 0); bh.write('BIN\0', 4, 'ascii')
await mkdir('out/scans', { recursive: true })
await writeFile('out/scans/Carla.glb', Buffer.concat([header, jh, json, bh, blob]))
console.log('Wrote out/scans/Carla.glb', positions.length/3, 'vertices,', tris.length/3, 'triangles,', BONES.length, 'bones')
