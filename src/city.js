// World units are pixels at the reference zoom. 18 units = 1 metre.
export const U = 18,
  TAU = Math.PI * 2
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export function rand(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const at = (x, y) => ({ x, y })
export const roads = [],
  links = {},
  nodes = [],
  plans = {},
  places = [],
  houses = [],
  lots = [],
  decor = [],
  cars = [],
  friends = [],
  trees = []
export const start = { x: -60, y: 165, a: 0 }
export const bounds = { l: -6500, t: -7230, r: 8410, b: 6420 }
const grid = new Map()
const register = (p) => {
  nodes.push(p)
  links[p.id] = []
  return p
}
const join = (a, b) => {
  const d = dist(a, b)
  links[a.id].push([b, d])
  links[b.id].push([a, d])
}
const endpoints = new Map()
function point(p, index, last) {
  const key = p.x + ',' + p.y
  if ((index === 0 || index === last) && endpoints.has(key)) return endpoints.get(key)
  const n = register({ ...p, id: nodes.length })
  if (index === 0 || index === last) endpoints.set(key, n)
  return n
}
const coord = (a, b, c, d, t) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
function road(id, kind, ...pairs) {
  const samples = []
  for (let i = 0; i < pairs.length - 1; i++) {
    const a = pairs[i - 1] || pairs[i],
      b = pairs[i],
      c = pairs[i + 1],
      d = pairs[i + 2] || c
    const n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 32)
    for (let j = 0; j < n; j++)
      samples.push(at(...[0, 1].map((k) => coord(a[k], b[k], c[k], d[k], j / n))))
  }
  samples.push(at(...pairs.at(-1)))
  const points = samples.map((v, i) => point(v, i, samples.length - 1))
  const w = { town: 125, pass: 111, urban: 134, express: 197, coast: 120, link: 108 }[kind]
  const r = { id, kind, points, w, len: 0, segments: [], path: null }
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1],
      q = points[i],
      len = dist(p, q),
      dx = (q.x - p.x) / len,
      dy = (q.y - p.y) / len
    const s = { p, q, len, dx, dy, road: r, a: Math.atan2(dx, -dy), along: r.len }
    r.segments.push(s)
    join(p, q)
    r.len += len
    for (let x = Math.floor((p.x - 410) / 320); x <= Math.floor((p.x + 410) / 320); x++)
      for (let y = Math.floor((p.y - 410) / 320); y <= Math.floor((p.y + 410) / 320); y++) {
        const k = x * 1000 + y
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(s)
      }
  }
  r.l = Math.min(...points.map((p) => p.x)) - w - 60
  r.r = Math.max(...points.map((p) => p.x)) + w + 60
  r.t = Math.min(...points.map((p) => p.y)) - w - 60
  r.b = Math.max(...points.map((p) => p.y)) + w + 60
  plans[id] = r
  roads.push(r)
}
export function sample(r, s, offset = 0) {
  let lo = 0,
    hi = r.segments.length - 1
  while (lo < hi) {
    let m = Math.ceil((lo + hi) / 2)
    if (r.segments[m].along <= s) lo = m
    else hi = m - 1
  }
  const seg = r.segments[lo],
    f = clamp(s - seg.along, 0, seg.len)
  return {
    x: seg.p.x + f * seg.dx + seg.dy * offset,
    y: seg.p.y + f * seg.dy - seg.dx * offset,
    a: seg.a,
  }
}
function segmentsAt(x, y) {
  return grid.get(Math.floor(x / 320) * 1000 + Math.floor(y / 320)) || []
}
// A wide and narrow street may share a junction. Check the footprint against
// each nearby segment, including end caps, instead of just the nearest lane.
export function clearOfRoads(x, y, radius, except = null) {
  for (const { road, p, dx, dy, len } of segmentsAt(x, y)) {
    if (road === except) continue
    const u = clamp((x - p.x) * dx + (y - p.y) * dy, 0, len)
    if ((p.x + dx * u - x) ** 2 + (p.y + dy * u - y) ** 2 < (road.w + radius) ** 2) return false
  }
  return true
}
export function nearest(x, y, all = false) {
  let score = Infinity,
    best = null
  for (const s of segmentsAt(x, y)) {
    const { p, dx, dy, len, road } = s
    const u = clamp((x - p.x) * dx + (y - p.y) * dy, 0, len)
    const xx = p.x + dx * u,
      yy = p.y + dy * u
    const d = (xx - x) ** 2 + (yy - y) ** 2
    const rel = d / (road.w * road.w)
    if (rel < score) {
      score = rel
      best = {
        s,
        x: xx,
        y: yy,
        d2: d,
        along: s.along + u,
        side: (x - xx) * dy - (y - yy) * dx,
        road,
        w: road.w,
        a: s.a,
        node: u < len / 2 ? p : s.q,
      }
    }
  }
  if (best) {
    best.d = Math.sqrt(best.d2)
    return best
  }
  if (!all) return null
  let node = null
  for (const p of nodes) {
    let d = (x - p.x) ** 2 + (y - p.y) ** 2
    if (d < score) {
      node = p
      score = d
    }
  }
  return nearest(node.x, node.y)
}
export function route(from, to) {
  if (!to) return []
  const a = nearest(from.x, from.y, true).node,
    b = nearest(to.x, to.y, true).node
  const scores = new Map([[a, 0]]),
    prev = new Map(),
    open = new Set([a])
  while (open.size) {
    let best = Infinity,
      curr
    for (const p of open) {
      const sc = scores.get(p) + dist(p, b)
      if (sc < best) {
        best = sc
        curr = p
      }
    }
    if (curr === b) break
    open.delete(curr)
    for (const [q, d] of links[curr.id]) {
      const cost = scores.get(curr) + d
      if (cost < (scores.get(q) ?? Infinity)) {
        scores.set(q, cost)
        prev.set(q, curr)
        open.add(q)
      }
    }
  }
  const path = [to]
  // Enter between the parking bays rather than crossing parked cars.
  if (to.id === 'summit') path.push(at(-4942, -6110))
  if (to.id === 'port') path.push(at(4280, 3103))
  for (let p = b; p; p = prev.get(p)) path.push(p)
  return [...path.reverse()]
}
const A = [0, -620],
  B = [0, 1260],
  C = [-1780, -620],
  D = [-1780, 1260],
  E = [1960, -620],
  F = [1960, 1260]
const M = [-4780, -6050],
  N = [640, -5350],
  J = [4130, -620],
  K = [4130, 1260],
  L = [4130, 3380],
  P = [1960, 3380],
  Q = [0, 3380],
  O = [-1780, 3380]
const X = [6610, -620],
  Y = [4130, 5560],
  Z = [640, -5350],
  V = [-3600, 3380],
  T = [-1780, -2480]
road('sakura', 'town', B, A)
road('market', 'town', C, A)
road('east', 'town', A, E)
road('river', 'town', D, B)
road('docks', 'town', B, F)
road('old', 'town', D, C)
road('station', 'urban', F, E)
road('gridW', 'urban', E, J)
road('gridE', 'urban', F, K)
road('tower', 'urban', K, J)
road('pier', 'urban', L, K)
road('pier2', 'urban', P, F)
road('lane', 'town', Q, B)
road('slope', 'town', O, D)
road('outlet', 'town', O, Q)
road('shopping', 'town', Q, P)
road('shops', 'urban', P, L)
road('access', 'link', J, [5100, -620], [5810, -820], X)
road('canal', 'link', L, [4130, 4280], [3950, 4910], Y)
road('coastal', 'coast', V, [-2850, 3270], O)
road('approach', 'pass', A, [0, -1350], [-320, -1800], [-850, -2330], T)
road('shrine', 'pass', C, [-1790, -1190], [-1480, -1860], T)
// Switchbacks have different radii, cambers and lengths.
road(
  'akane',
  'pass',
  T,
  [-2570, -2450],
  [-3100, -2690],
  [-3890, -2650],
  [-4410, -2910],
  [-4310, -3180],
  [-3310, -3360],
  [-2450, -3310],
  [-2070, -3550],
  [-2330, -3850],
  [-3260, -3830],
  [-4400, -3900],
  [-4930, -4080],
  [-4850, -4390],
  [-4040, -4500],
  [-3160, -4420],
  [-2540, -4710],
  [-2750, -5010],
  [-3470, -5130],
  [-4360, -5070],
  [-4920, -5420],
  M,
)
road(
  'ridge',
  'pass',
  M,
  [-3930, -6280],
  [-2920, -5950],
  [-1810, -6270],
  [-940, -5930],
  [-840, -5230],
  [-1480, -4420],
  [-980, -3950],
  [-190, -4180],
  [410, -4690],
  N,
)
road(
  'bamboo',
  'pass',
  C,
  [-2640, -620],
  [-3310, -1280],
  [-4010, -1210],
  [-4560, -1850],
  [-5330, -1870],
  [-5670, -2600],
  [-5340, -3420],
  [-5700, -4810],
  M,
)
road('farm', 'coast', V, [-4160, 2530], [-4110, 1760], [-3600, 1300], [-3570, 230], [-2980, -310], C)
road('tunnel', 'link', E, [1820, -1600], [790, -2440], [510, -3480], N)
road(
  'north',
  'express',
  N,
  [2070, -5440],
  [3480, -5170],
  [5210, -5300],
  [6640, -5050],
  [7080, -4220],
  [6980, -2670],
  X,
)
road('bayshore', 'express', X, [6630, 670], [6940, 2280], [6910, 4030], [6160, 5160], [5260, 5500], Y)
road('south', 'express', Y, [1900, 5530], [-80, 5200], [-1680, 5060], [-2960, 4580], V)
export function district(x, y) {
  const road = nearest(x, y)?.road
  if (road?.kind === 'express')
    return road.id === 'north'
      ? 'Kita Expressway'
      : road.id === 'south'
        ? 'Harbor Line'
        : 'Bayshore Route'
  if (y < -5300) return 'Akane Summit'
  if (y < -1650 || (x < -2460 && y < 0)) return 'Akane Pass'
  if (x < -2350) return 'Aoi Valley'
  if (y > 3430) return 'Minato Bay'
  if (x > 1750) return 'Hikari City'
  if (y > 1440) return 'Shimizu'
  return 'Sakura Town'
}
export const events = [
  {
    id: 'climb',
    name: 'Akane Hillclimb',
    tag: 'Time attack',
    roads: ['approach', 'akane'],
    par: 72,
    pay: 94000,
    desc: 'Climb the shrine road and five hairpins. Aim for a clean line.',
  },
  {
    id: 'drift',
    name: 'Red Leaf Drift',
    tag: 'Downhill race',
    roads: ['-akane', '-shrine'],
    rivals: [1, 4],
    lanes: [-50, 50],
    pay: 125000,
    desc: 'Race Yui and Nao down Akane Pass. Carry speed out of the hairpins for the sprint to the shrine.',
  },
  {
    id: 'bay',
    name: 'Bayshore Sprint',
    tag: 'Expressway',
    roads: ['bayshore', 'south'],
    par: 34,
    pay: 110000,
    desc: 'Thread the traffic on the long coastal straights. Watch the fast bend after the port.',
  },
  {
    id: 'north',
    name: 'Kita Midnight',
    tag: 'Speed trap',
    roads: ['north'],
    par: 155,
    pay: 86000,
    desc: 'Set a peak speed on the northern expressway and hold it together to the finish.',
  },
  {
    id: 'loop',
    name: 'Lantern Run',
    tag: 'City circuit',
    roads: ['east', 'gridW', '-tower', '-pier', '-shops', '-shopping', 'lane', 'sakura'],
    par: 62,
    pay: 78000,
    desc: 'A lap of the shopping streets from Sakura to Hikari and back.',
  },
  {
    id: 'ridge',
    name: 'Summit Traverse',
    tag: 'Time attack',
    roads: ['ridge'],
    par: 41,
    pay: 90000,
    desc: 'Follow the ridgeline through the mountain forest to the expressway.',
  },
  {
    id: 'cedar',
    name: 'Cedar Chase',
    tag: 'Mountain race',
    roads: ['bamboo'],
    rivals: [0, 3],
    pay: 132000,
    desc: 'Beat Ren and Kei up the forest road. Slow down for the tight lefts.',
  },
  {
    id: 'harbor',
    name: 'Harbor Rush',
    tag: 'Coastal race',
    roads: ['-south'],
    rivals: [5, 6],
    pay: 139000,
    desc: 'Race Mika and Haru along the bay. Save room to open up on the final straight.',
  },
  {
    id: 'skyline',
    name: 'Kita Showdown',
    tag: 'Expressway race',
    roads: ['-north'],
    rivals: [1, 2, 4],
    pay: 154000,
    desc: 'Take on Yui, Sora and Nao on the reverse Kita Expressway.',
  },
]
for (const e of events) {
  let total = 0
  e.sections = e.roads.map((n) => {
    const rev = n.startsWith('-'),
      r = plans[rev ? n.slice(1) : n]
    const o = { r, rev, at: total }
    total += r.len
    return o
  })
  e.len = total
  e.sample = (s, offset = 0) => {
    const b = e.sections.find((b) => s <= b.at + b.r.len) || e.sections.at(-1)
    const q = sample(b.r, b.rev ? b.r.len - (s - b.at) : s - b.at, b.rev ? -offset : offset)
    if (b.rev) q.a += Math.PI
    return q
  }
  e.grid = e.id === 'climb' ? 530 : e.id === 'loop' ? 580 : 320
  e.start = e.sample(e.grid, 52)
  e.finish = e.sample(total - 155)
  places.push({ ...e.start, id: e.id, kind: 'race', name: e.name, rivals: e.rivals })
}
function place(id, name, x, y, kind) {
  places.push({ id, name, x, y, kind })
}
place('garage', 'Kaze Motors', 306, 337, 'garage')
place('tea', 'Sakura Meet', -413, 94, 'meet')
place('summit', 'Summit Lookout', -4957, -6270, 'meet')
place('port', 'Minato Parking', 4520, 3103, 'meet')
place('tofu', 'Fujiwara Tofu', -1340, 993, 'tofu')
place('style', 'Streetwear', 2270, 105, 'style')
place('dealer', 'Hikari Auto', 4390, 2710, 'dealer')
place('apartment', 'Sakura Flats', -286, 843, 'home')
place('house', 'Shimizu House', 275, 1888, 'home')
// The active car uses the curb. Other cars stay visible on the property.
export const homes = {
  apartment: {
    price: 0,
    name: 'Small apartment',
    district: 'Sakura Town',
    slots: [{ label: 'Street', x: -169, y: 722, a: 0 }],
  },
  house: {
    price: 650_000,
    name: 'Small house',
    district: 'Shimizu',
    slots: [
      { label: 'Street', x: 169, y: 1815, a: Math.PI },
      { label: 'Driveway', x: 422, y: 1866, a: Math.PI },
      { label: 'Garage', x: 594, y: 1818, a: Math.PI },
    ],
  },
}
function lot(x, y, w, h, kind = 'asphalt') {
  lots.push({ x, y, w, h, r: x + w, b: y + h, kind })
}
function house(x, y, w, h, kind, name) {
  houses.push({ x, y, w, h, r: x + w, b: y + h, kind, name })
}
function prop(kind, x, y, a = 0) {
  decor.push({ kind, x, y, a })
}
function tree(x, y, size, kind = 'sakura') {
  trees.push({ x, y, size, kind, seed: Math.abs(Math.floor(x + 73 * y)) })
}
function parked(x, y, a, type, color, wing = false) {
  cars.push({ x, y, a, type, color, wing })
}
lot(-790, -392, 675, 835)
lot(105, -480, 735, 1090)
house(-735, -325, 493, 286, 'tea', '峠茶屋')
house(212, -190, 416, 405, 'garage', 'KAZE')
prop('vendor', -211, -72)
prop('vendor', 607, 267)
prop('park', -320, 177)
prop('park', -425, 177)
prop('park', -530, 177)
prop('park', -635, 177)
prop('park', -737, 177)
prop('sign', -197, -316)
prop('blue', 214, -58)
prop('pole', -169, 328)
prop('pole', -169, -347)
prop('pole', 181, 458)
prop('bench', -528, 366)
prop('bench', -414, 366)
prop('cone', 267, 247)
prop('cone', 476, 247)
prop('cone', 510, 247)
parked(-320, 177, 0.11, 'silvia', '#66c5bb', true)
parked(-425, 177, -0.08, 'rx7', '#ffb327', true)
parked(-635, 177, 0.02, 'skyline', '#456de6', true)
parked(395, 302, Math.PI, 'evo', '#ed4048')
tree(-224, 260, 153)
tree(-665, 372, 181)
tree(-214, -155, 129)
tree(-760, -144, 140)
tree(211, 126, 125)
tree(451, -282, 164)
tree(727, -303, 154, 'green')
tree(232, 550, 174)
tree(-274, 415, 123, 'green')
tree(-556, -350, 130, 'green')
for (let y = 540; y < 1070; y += 245) {
  if (y + 236 < 1130) tree(218, y + 236, 139)
}
lot(-1690, 492, 760, 707)
house(-1538, 527, 422, 350, 'tofu', '藤原豆腐店')
prop('pole', -1028, 909)
prop('park', -1518, 999)
prop('park', -1160, 999)
lot(-815, 472, 697, 506)
house(-795, 498, 472, 289, 'apartment', 'Sakura Flats')
tree(-370, 933, 136)
tree(-790, 850, 126, 'green')
prop('vendor', -494, 841)
prop('bench', -584, 849)
lot(117, 1460, 619, 489)
house(242, 1507, 460, 242, 'cottage')
tree(705, 1895, 91, 'green')
for (const property of Object.values(homes)) {
  for (const spot of property.slots) prop('park', spot.x, spot.y)
}
house(402, 725, 695, 272, 'tile')
function court(x, y, summit = false) {
  lot(x - 395, y - 276, 790, 555)
  // The ridge crosses the southeast corner of the summit lot.
  const eastX = x + (summit ? 190 : 95),
    eastY = y + (summit ? -50 : 110)
  for (let i = -3; i <= (summit ? -1 : 0); i++) prop('park', x + i * 95, y + 110)
  for (let i = 0; i <= (summit ? 1 : 2); i++) prop('park', eastX + i * 95, eastY)
  parked(x - 190, y + 110, 0, 's2000', '#f63e58')
  parked(eastX, eastY, 0.15, 'gc8', '#3564e5', true)
  parked(eastX + 95, eastY, 0, 'integra', '#dfdfde')
  prop('vendor', x + 248, y - 163)
  prop('bench', x - 210, y - 143)
}
court(-4910, -6300, true)
court(4610, 3140)
lot(2050, -180, 637, 725)
house(2200, -286, 432, 315, 'fashion', 'ストリート')
prop('vendor', 2654, 54)
tree(2196, 351, 144)
const r = rand(23016)
for (const [i, j, k, l] of [
  [-1780, -620, 0, 1260],
  [0, -620, 1960, 1260],
  [1960, -620, 4130, 1260],
  [-1780, 1260, 0, 3380],
  [0, 1260, 1960, 3380],
  [1960, 1260, 4130, 3380],
]) {
  const urban = i >= 1960
  for (let x = i + 242; x < k - 465; x += 510) {
    for (let y = j + 247; y < l - 389; y += 453) {
      if (i < 1960 && j < 0 && (i < 0 ? x > -1330 : x < 1110)) continue
      if (i === 1960 && j < 0 && x < 2760 && y < 750) continue
      const w = Math.min(415 + r() * 65, k - 216 - x),
        h = 250 + r() * 80
      if (x === -1538 && y === 533) continue // Fujiwara Tofu forecourt
      if (w < 180 || r() < 0.12) {
        tree(x + 98, y + 90, 155)
        tree(x + 64, y + 202, 142, 'green')
        continue
      }
      const kind = urban ? (r() < 0.57 ? 'high' : 'shop') : r() < 0.4 ? 'shop' : 'tile'
      const name = ['自動車', 'らーめん', '喫茶店', '酒屋', '本屋', 'コンビニ'][Math.floor(r() * 6)]
      const leafy = r() > 0.5,
        vendor = r() < 0.44
      // Reserve the house plot without changing the seeded blocks that follow.
      if (x === 242 && y === 1507) continue
      house(x, y, w, h, kind, name)
      tree(x + 60, Math.min(y + h + 60, l - 167), 92, leafy ? 'sakura' : 'green')
      if (vendor) prop('vendor', x + w - 26, Math.min(y + h + 40, l - 190))
    }
  }
}
// Sign-lined commercial blocks on both sides of Hikari Boulevard.
for (let i = 0; i < 5; i++) {
  const names = ['喫茶店', 'コンビニ', '自動車', 'らーめん', '本屋']
  house(2210 + 502 * i, -1190, 450, 307, 'high', names[i])
  house(4375, -361 + 461 * i, 461, 316, 'high', names[4 - i])
}
house(2202, 696, 443, 304, 'high', 'コンビニ')
house(4365, 2010, 410, 307, 'shop', '酒屋')
lot(4258, 2334, 636, 519)
house(4376, 2350, 478, 268, 'dealer', 'Hikari Auto')
for (const [i, type] of ['supra', 'gc8', 'civic'].entries()) {
  const x = 4540 + 116 * i
  prop('park', x, 2710)
  parked(x, 2710, Math.PI - 0.1, type, ['#ff792a', '#396cec', '#fff9ec'][i], i !== 2)
}
prop('cone', 4464, 2646)
prop('cone', 4464, 2772)
prop('pole', 4324, 2516)
for (const x of [-1780, 0, 1960, 4130])
  for (const y of [-620, 1260, 3380]) {
    prop('cross', x, y)
    if (y < 3300) prop('pole', x + 184, y + 292)
  }
for (const [x, y] of [
  [-3070, -550],
  [-1777, -1830],
  [-3960, -2920],
  [-1650, -5910],
  [-5671, -3210],
  [211, -3510],
])
  prop('torii', x, y)
for (const [x, y, home] of [
  [-386, 75, 'tea'],
  [-567, 122, 'tea'],
  [-452, 295, 'tea'],
  [-4970, -6250, 'summit'],
  [-4780, -6332, 'summit'],
  [4585, 3150, 'port'],
  [4790, 3158, 'port'],
]) {
  const i = friends.length
  friends.push({
    car: Object.assign(cars[[0, 1, 2, 4, 5, 7, 9][i]], { owner: i }),
    home,
    x,
    y,
    a: i % 2 ? 1.7 : -2.2,
    walk: 0,
    name: ['Ren', 'Yui', 'Sora', 'Kei', 'Nao', 'Mika', 'Haru'][i],
    look: {
      skin: i % 3,
      hair: (i + 2) % 6,
      dye: (i + 2) % 5,
      top: (i + 1) % 8,
      head: [1, 0, 0, 4, 0, 2, 0][i],
      face: i % 3,
      bag: i % 3,
      pants: i % 5,
      shoes: i % 5,
    },
    event: ['climb', 'drift', 'loop', 'ridge', 'north', 'bay', 'loop'][i],
    text: [
      'The old shrine road starts just north of here. Brake early for the first left.',
      'Load up the front tires, kick the rear out, then steer into the slide.',
      'I take the long way home through Hikari. Come see the signs light up.',
      'Watch the tightening bends after the lookout. They’ve caught me twice.',
      'The northern line is quiet at night. I’m trying to break 155 km/h.',
      'I like a clean run down the bay. Time your passes before the bend.',
      'My favorite part of this lap is getting back in time for tea.',
    ][i],
  })
}
export const inBox = (p, x, y, d = 0) => x >= p.x - d && x <= p.r + d && y >= p.y - d && y <= p.b + d
export function surface(x, y) {
  const n = nearest(x, y)
  if (n && n.d < n.w) return { n, grip: 1 }
  if (lots.some((l) => inBox(l, x, y))) return { n, grip: 0.94 }
  if (!n) return { n: null, grip: 0.45 }
  const town = ['town', 'urban'].includes(n.road.kind)
  return { n, grip: town ? 0.72 : 0.49 }
}
export function blocked(x, y, size = 16) {
  const n = nearest(x, y)
  if (n && n.d < n.w - size) return false
  if (houses.some((b) => inBox(b, x, y, size))) return true
  if (lots.some((l) => inBox(l, x, y, -size * 0.25))) return false
  return !n || n.d > n.w + (['town', 'urban'].includes(n.road.kind) ? 125 : 20) - size
}
export const marks = places.filter((p) => p.kind !== 'race')
