// Whole-pixel indexed sprites, cached together with their ground shadow.
// The first ramp is chosen by species. Indices 15–20 are shared bark.
const colors = {
  sakura:
    '662953 943c6e ba517f d8698e ea80a1 ff93ad ff9eb9 ffb9ce ffcfda ffe2e1 ffefec fff9f4 fffff6 ffd972',
  maple:
    '4a2039 762036 992132 b72d2c d33c25 dd3823 ef471f ff5c21 ff7727 ff9735 ffaf47 ffcd73 fff1a1 e6bf45',
  green:
    '103537 174637 215f3a 2e763c 41893b 579f39 77b03c 91c03f add351 c3df67 d6e878 e6ee97 fef8b5 d96442',
  cedar:
    '0b2632 0d3233 103d36 154a3b 19593e 276c45 377b4d 488b50 5a9c59 7fb463 99ca72 aed889 c2de80 efc349',
  pine: '0c2936 123839 16473b 1e5b3d 266f42 308247 4c9251 69a34c 83b344 9bc645 b8d552 d1e98a e2f4a3 f1bf56',
  bush: '133535 14423a 1f593b 2e723b 3b803f 4b953f 65a741 83b344 92c743 a7cf54 c4dd6e dbe792 e2f4a3 f7875e',
  rock: '29293b 37374b 414352 535460 666774 767780 86868a 999695 aaa8a2 bcb9aa cfccbe dcd6ca f0e7ca 83994d',
}
const bark = '332434 472b34 61363b 834b3d a96b47 d3915b'
const ramps = Object.fromEntries(
  Object.entries(colors).map(([kind, ramp]) => [
    kind,
    ('000000 ' + ramp + ' ' + bark).split(' ').map((c) => parseInt(c, 16)),
  ]),
)
const tau = Math.PI * 2
const shade = (c) => Math.max(2, Math.min(Math.round(c), 13))
function randomSource(seed) {
  let state = (seed + 37) * 66103
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
}

class Sprite {
  constructor(diameter, rise) {
    this.size = diameter
    this.r = diameter / 2 + 8
    this.h = this.r + Math.max(this.r, rise + 7)
    this.w = this.r * 2
    this.rise = rise
    this.ink = new Uint8Array(this.w * this.h)
  }
  dot(x, y, c) {
    this.ink[(Math.round(y) + this.r) * this.w + Math.round(x) + this.r] = c
  }
  line(x, y, ex, ey, c) {
    const dx = ex - x,
      dy = ey - y
    const n = Math.ceil(Math.max(1, Math.abs(dx), Math.abs(dy)))
    for (let i = 0; i <= n; i++) this.dot(x + (dx * i) / n, y + (dy * i) / n, c)
  }
  oval(x, y, rx, ry, c) {
    for (let j = Math.ceil(-ry); j <= ry; j++) {
      const u = Math.round(rx * Math.sqrt(1 - (j / ry) ** 2))
      for (let i = -u; i <= u; i++) this.dot(x + i, y + j, c)
    }
  }
  edge() {
    const { ink, w } = this,
      src = ink.slice()
    for (let j = w; j < ink.length - w; j++) {
      if (src[j]) continue
      const c = src[j - 1] || src[j + 1] || src[j - w] || src[j + w]
      if (c) ink[j] = c >= 15 ? 15 : 1
    }
  }
}

// Forks have lit ridges on the left and a dark seam on the underside.
function branches(p, rand, straight) {
  const y = p.rise,
    lean = straight ? 0 : Math.round(rand() * 8 - 4)
  function limb(x0, y0, x1, y1, w) {
    for (let i = w; i >= 0; i--) {
      p.line(x0 + i, y0, x1 + i * 0.6, y1, i === w ? 15 : i === 0 ? 18 : 16)
      p.line(x0 - i, y0, x1 - i * 0.6, y1, i === w ? 15 : i === w - 1 ? 19 : 17)
    }
  }
  if (!straight) {
    for (const side of [-1, 1]) {
      const x = lean + side * (10 + rand() * 2)
      limb(lean, y - 6, x, y - 12, 2)
      limb(x, y - 12, side * 24, 6, 1)
      limb(x, y - 12, side * 13, 2, 1)
    }
  }
  limb(lean, y - 8, 0, 0, 3)
  limb(0, y, lean, y - 8, 3)
  p.oval(0, y, 3, 1, 16)
  p.line(-4, y, -6, y + 1, 16)
  p.line(-3, y - 2, -5, y, 17)
  p.line(3, y - 1, 5, y, 16)
  p.line(-1, y - 3, 0, y, 18)
  p.line(-2, y - 5, -3, y, 18)
  p.dot(-2, y - 4, 20)
  p.dot(-1, y - 2, 16)
  p.line(1, y - 6, 0, y - 2, 16)
}

function broadleaf(p, kind, rand, variant) {
  const small = kind === 'bush',
    blossom = kind === 'sakura',
    maple = kind === 'maple'
  const r = p.size * 0.5,
    aspect = small ? 0.83 : blossom ? 0.6 : maple ? 0.64 : 0.75
  const angle = rand() * tau,
    offset = small ? 0 : rand() * 6 - 3
  if (!small) branches(p, rand, false)
  p.oval(offset, 1, r * 0.71, r * aspect * 0.74, 2)
  // Overlapping leaf clouds, each made up of smaller sunlit sprays.
  function cloud(x, y, radius, tone) {
    const count = small ? 9 : 16
    p.oval(x, y, radius * 0.82, radius * 0.64, shade(tone - 4))
    for (let j = 0; j < count; j++) {
      const a = angle + j * 2.4 + rand() * 0.6
      const d = (0.83 - (j / count) * 0.76) * radius
      const dx = Math.cos(a) * d,
        dy = Math.sin(a) * d * 0.83
      const u = x + dx,
        v = y + dy
      const k = small ? 1.4 + rand() * 0.5 : radius * (0.22 + rand() * 0.2)
      const c = tone - ((dx + dy) * 2.9) / radius + rand() * 1.45 - 0.95
      p.oval(u, v, k, k * 0.93, shade(c - 3))
      p.oval(u - 0.5, v - 0.8, k * 0.91, k * 0.63, shade(c))
      const n = small ? 2 : 4
      for (let i = 0; i < n; i++) {
        const bx = u + (rand() - 0.5) * k * 1.8,
          by = v + (rand() - 0.5) * k * 1.4
        const high = shade(c + 1.4 + rand() - (by - v) * 0.65)
        if (blossom) {
          p.line(bx - 1, by, bx, by - 1, high)
          p.dot(bx + 1, by, shade(c + 0.65))
          if (rand() < 0.18) {
            p.dot(bx, by, shade(c - 2))
            p.dot(bx, by + 1, high)
            p.dot(bx + 1, by, high)
          }
        } else if (maple) {
          p.line(bx - 1, by - 1, bx + 1, by + 1, shade(c - 0.5))
          p.line(bx - 2, by + 1, bx + 1, by - 1, high)
          p.dot(bx, by - 2, high)
        } else {
          p.line(bx - 1, by, bx, by - 1, high)
          p.dot(bx + 1, by + 1, shade(c - 1))
        }
      }
    }
  }
  for (let ring = 2; ring >= 0; ring--) {
    const count = ring === 2 ? 10 : ring === 1 ? 5 : 2
    for (let i = 0; i < count; i++) {
      const a = angle + ((i + 0.34 * ring + rand() * 0.21) * tau) / count
      const d = (ring * 0.285 + rand() * 0.17) * r
      const x = Math.cos(a) * d,
        y = Math.sin(a) * d * aspect
      const light =
        8.6 - ring * 1.35 - ((x + 0.95 * y) * 2.1) / r + rand() * 1.65 - 1.35 + ((variant % 3) - 1) * 0.6
      cloud(
        offset + x,
        y - 1 - (y > 0 && !small ? Math.max(0, 4 - Math.abs(x) * 0.35) : 0),
        r * (0.255 + rand() * 0.125),
        light,
      )
    }
  }
  if (blossom || maple) {
    // Loose petals and small highlights just past the edge of the crown.
    p.edge()
    for (let i = 0; i < 41; i++) {
      const a = rand() * tau,
        d = r * (0.86 + rand() * 0.24)
      const x = Math.cos(a) * d,
        y = Math.sin(a) * d * aspect + 2 + rand() * 4
      p.dot(x, y, 6)
      if (rand() < 0.6) p.dot(x + 1, y - 1, 9)
    }
  } else p.edge()
}

function conifer(p, kind, rand) {
  branches(p, rand, true)
  const count = kind === 'pine' ? 4 : 5
  const phase = rand() * tau
  for (let layer = 0; layer < count; layer++) {
    const t = layer / count
    const y = 12 - t * 50
    const r = 30 * (1 - t * 0.91)
    const n = 11 - layer
    p.oval(0, y, r * 0.68, r * 0.4, 2)
    for (let i = 0; i < n; i++) {
      const a = phase + layer * 0.55 + ((i + rand() * 0.26) * tau) / n
      const dx = Math.cos(a) * r * (0.83 + rand() * 0.22)
      const dy = Math.sin(a) * r * 0.46 + r * 0.11
      const tone = 4.8 + t * 4 - ((dx + dy) * 1.5) / r + rand()
      for (let j = 10; j >= 0; j--) {
        const f = j / 10,
          x = dx * f,
          v = y + dy * f + r * 0.125 * f * f
        const w = r * 0.3 * Math.sin(Math.PI * f) ** 0.7
        for (const side of [-1, 1]) {
          const u = x - (dy / r) * w * side,
            h = v + (dx / r) * w * side
          const c = tone + (side === 1 ? 0 : 1) - f * f * 2.4
          p.line(x, v, u, h + 2, shade(c - 2))
          p.line(x, v - 1, u, h + 1, shade(c))
          p.line(x, v - 2, u, h, shade(c + 1))
          p.line(u, h, u + (dx / r) * 3, h + 2, shade(c + rand() * 1.5))
        }
      }
    }
  }
  for (let i = 5; i >= 0; i--) {
    const y = -35 + i * 2
    const n = Math.round(i * (0.9 + rand() * 0.4))
    p.line(0, y - 2, -n, y + 2, 6)
    p.line(0, y - 3, n + 1, y + 1, 4)
    p.line(0, y - 3, -n, y, 9)
    p.line(0, y - 2, n, y, 7)
  }
  p.line(0, -30, 0, -36, 8)
  p.dot(0, -37, 10)
  p.edge()
}

function boulder(p, rand) {
  const planes = []
  for (let i = 0; i < 10; i++) {
    const a = ((i + rand() * 0.6) * tau) / 10
    const dx = Math.cos(a),
      dy = Math.sin(a)
    const steep = 0.6 + rand() * 0.77
    planes.push({ dx, dy, steep, z: 13 + rand() * 6, tone: 5 - (dx + dy) * 2.3 + rand() })
  }
  planes.push({ dx: 0.2, dy: 0.05, steep: 0.84, z: 10, tone: 10 })
  for (let y = -17; y <= 17; y++)
    for (let x = -20; x <= 20; x++) {
      let top = Infinity,
        c = 0
      for (const plane of planes) {
        const h = (plane.z - plane.dx * x - plane.dy * y * 1.23) * plane.steep
        if (h < top) {
          top = h
          c = plane.tone
        }
      }
      if (top < 0) continue
      p.dot(x, y, shade(c + (rand() > 0.84 ? rand() * 4 - 2 : 0) - (top < 1 ? 1 : 0)))
    }
  p.edge()
}

const dimensions = {
  // Source diameter, crown height, cast shadow offset.
  sakura: [64, 29, 17, 17],
  maple: [64, 28, 17, 17],
  green: [64, 25, 17, 17],
  pine: [64, 39, 19, 21],
  cedar: [64, 39, 19, 21],
  bush: [24, 2, 3, 3],
  rock: [36, 4, 5, 5],
}
// The drawing anchor is at the roots. Project the canopy to the same center
// as the visible sprite, with room for all eight variants of each species.
export function treeCrown({ x, y, size, kind }) {
  const [diameter, rise] = dimensions[kind]
  const radius = kind === 'pine' || kind === 'cedar' || kind === 'bush' ? 0.68 : 0.6
  return { x, y: y - (rise * size) / diameter, r: size * radius }
}
function bake(kind, variant) {
  const [d, rise, dx, dy] = dimensions[kind]
  const p = new Sprite(d, rise)
  const rand = randomSource(variant)
  if (kind === 'rock') boulder(p, rand)
  else if (kind === 'cedar' || kind === 'pine') conifer(p, kind, rand)
  else broadleaf(p, kind, rand, variant)

  // The lower half holds the sprite, the upper half its silhouette. Both
  // are prepared together with a single upload and no canvas readbacks.
  const canvas = document.createElement('canvas')
  const { w, h, r, ink } = p
  canvas.width = w
  canvas.height = h * 2
  const ctx = canvas.getContext('2d')
  const pixels = ctx.createImageData(w, h * 2)
  const data = pixels.data,
    palette = ramps[kind]
  for (let j = 0; j < ink.length; j++) {
    const index = ink[j]
    if (!index) continue
    const k = 4 * (j + ink.length),
      rgb = palette[index]
    data[k] = rgb >> 16
    data[k + 1] = (rgb >> 8) & 255
    data[k + 2] = rgb & 255
    data[k + 3] = 255
    if (index >= 15) continue
    const s = 4 * j
    data[s] = 22
    data[s + 1] = 27
    data[s + 2] = 47
    data[s + 3] = 90
  }
  if (rise > 5) {
    for (let i = 0; i <= dy; i++) {
      const j = r - dx + Math.round((i * dx) / dy) + (r - dy + i) * w
      const n = i < 3 ? 5 : 2
      for (let x = -n; x <= n; x++) {
        const k = 4 * (j + x)
        data[k] = 24
        data[k + 1] = 23
        data[k + 2] = 39
        data[k + 3] = i < 3 ? 136 : 90
      }
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return { canvas, d, w, h, left: [dx - r, -r], top: [dy - r, -rise - r] }
}
const cache = new Map()
export function drawTree(ctx, x, y, size, seed, layer, kind = 'green') {
  let variants = cache.get(kind)
  if (!variants) cache.set(kind, (variants = []))
  const id = seed & 7
  const sprite = variants[id] || (variants[id] = bake(kind, id))
  const { canvas, d, w, h, left, top } = sprite
  const s = size / d
  const smooth = ctx.imageSmoothingEnabled
  if (smooth) ctx.imageSmoothingEnabled = false
  ctx.drawImage(canvas, 0, layer * h, w, h, x + left[layer] * s, y + top[layer] * s, w * s, h * s)
  if (smooth) ctx.imageSmoothingEnabled = true
}
