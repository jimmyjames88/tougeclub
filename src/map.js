import { roads, places, houses, lots, trees, rand, clamp, TAU } from './city.js'

const ink = '#091322',
  route = '#ffd63c',
  cream = '#fff6dd'
const colors = {
  duel: '#ff886b',
  race: '#ffd24d',
  meet: '#70cdfc',
  style: '#ff8daa',
  garage: '#69e5ae',
  tofu: '#ffe190',
  dealer: '#54e5ec',
  home: '#d4a4ff',
  loop: '#c6a4ff',
}
function line(c, points, close = false) {
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  if (close) c.closePath()
}
function disk(c, x, y, r, color) {
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = color
  c.fill()
}
function stroke(c, color, width) {
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}
function box(c, x, y, w, h, r, color) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = color
  c.fill()
}

const atlas = { x: -8200, y: -8530, w: 17920, h: 16500, scale: 0.1 }
function terrain(c) {
  const random = rand(18378)
  c.fillStyle = '#193842'
  c.fillRect(atlas.x, atlas.y, atlas.w, atlas.h)
  // Draw nested contour lines around the mountain pass.
  for (const [x, y, w, h] of [
    [-3790, -4400, 3850, 3470],
    [-630, -2990, 1760, 2080],
    [4000, -4910, 3660, 2710],
    [-5660, 530, 3060, 4320],
    [1750, -6690, 1680, 1910],
  ]) {
    const phase = random() * TAU
    for (let j = 15; j >= 1; j--) {
      const f = j / 15
      c.beginPath()
      for (let i = 0; i < 118; i++) {
        const a = (i * TAU) / 118
        const r =
          f *
          (1 +
            0.085 * Math.sin(a * 3 + phase + f * 2) +
            0.041 * Math.cos(a * 7 - f) +
            0.034 * Math.sin(a * 10 + phase))
        c.lineTo(x + w * r * Math.cos(a), y + h * r * Math.sin(a))
      }
      c.closePath()
      c.fillStyle = j > 11 ? '#183c3d' : j > 8 ? '#17433f' : j > 4 ? '#194946' : '#205047'
      c.fill()
      stroke(c, '#80d49b23', 15)
    }
  }
  // Coastal development and agricultural plots.
  line(
    c,
    [
      [-2080, -960],
      [860, -940],
      [1780, -2310],
      [3520, -3340],
      [6550, -3470],
      [7360, -950],
      [6040, 2510],
      [4740, 4350],
      [-2130, 4260],
    ],
    true,
  )
  c.fillStyle = '#202c41'
  c.fill()
  for (const [x, y, cols, rows, farm] of [
    [-4030, -430, 6, 13, true],
    [2110, -3190, 13, 6, false],
    [4420, -830, 6, 3, false],
  ]) {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        if (random() < 0.14) continue
        const a = x + i * 356,
          b = y + j * 313
        const swatch = farm ? ['#2f5542', '#255346', '#315845'] : ['#273850', '#304058', '#24364d']
        const palette = swatch[Math.floor(random() * 3)]
        box(c, a, b, 290 + random() * 36, 226 + random() * 32, 26, palette)
        if (farm || random() < 0.5) {
          c.fillStyle = farm ? '#82947b25' : '#8bafd91b'
          for (let k = 1; k <= 4; k++) c.fillRect(a + k * 55, b + 8, 13, 202)
        }
      }
  }
  // Piers leave open water beneath the expressway and the southern causeway.
  line(
    c,
    [
      [7790, -8800],
      [7650, -5110],
      [7420, -4190],
      [7700, -2950],
      [7450, -2130],
      [7550, -470],
      [7050, 120],
      [6270, 120],
      [6270, -60],
      [5680, -60],
      [5680, 220],
      [4990, 220],
      [4990, 750],
      [5390, 750],
      [5390, 990],
      [4950, 990],
      [4950, 1960],
      [5120, 1960],
      [5120, 2380],
      [4680, 2380],
      [4680, 2780],
      [5140, 2780],
      [5140, 3500],
      [4720, 3500],
      [4720, 3970],
      [3490, 3970],
      [3490, 4230],
      [3120, 4230],
      [3120, 3970],
      [1850, 3970],
      [1850, 4430],
      [1510, 4430],
      [1510, 3970],
      [-420, 3970],
      [-420, 4230],
      [-950, 4230],
      [-950, 3970],
      [-2630, 3970],
      [-3360, 3800],
      [-4780, 4800],
      [-6040, 5100],
      [-7350, 6790],
      [-8500, 7050],
      [-8500, 8200],
      [10100, 8200],
      [10100, -8800],
    ],
    true,
  )
  const water = c.createLinearGradient(0, 1000, 0, 5900)
  water.addColorStop(0, '#17485f')
  water.addColorStop(1, '#10334c')
  c.fillStyle = water
  c.fill()
  c.save()
  c.clip()
  stroke(c, '#4dbbc127', 172)
  stroke(c, '#5cc6be66', 45)
  c.fillStyle = '#62c6d32d'
  for (let i = 0; i < 1900; i++) {
    c.fillRect(random() * 16600 - 7000, random() * 14000 - 6700, random() * 133 + 33, 13)
  }
  c.restore()
  for (const b of lots) box(c, b.x, b.y, b.w, b.h, 72, '#47566b')
  for (const b of houses) {
    const col = b.kind === 'high' ? '#40526c' : '#36465e'
    box(c, b.x, b.y, b.w, b.h, 24, col)
    box(c, b.x + 27, b.y + 24, b.w - 54, 27, 11, '#91bbd828')
  }
  for (const tree of trees)
    disk(c, tree.x, tree.y, tree.size * 0.44, tree.kind === 'sakura' ? '#966281' : '#337466')
  c.fillStyle = '#aad3f20c'
  for (let i = -5; i <= 6; i++) {
    c.fillRect(i * 1800, -8800, 13, 17000)
    c.fillRect(-8400, i * 1800, 18500, 13)
  }
}

function bakeAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = atlas.w * atlas.scale
  canvas.height = atlas.h * atlas.scale
  const c = canvas.getContext('2d')
  c.scale(atlas.scale, atlas.scale)
  c.translate(-atlas.x, -atlas.y)
  c.lineCap = c.lineJoin = 'round'
  terrain(c)
  for (const road of roads) {
    if (!['south', 'bayshore', 'canal'].includes(road.id)) continue
    for (let i = 0; i < road.segments.length; i += 12) {
      const { p, dx, dy } = road.segments[i]
      if (p.y < 3000 && p.x < 4900) continue
      const half = road.kind === 'express' ? 175 : 110
      line(c, [
        [p.x - half * dy, p.y + half * dx],
        [p.x + half * dy, p.y - half * dx],
      ])
      stroke(c, '#718792', 61)
    }
  }
  const lanes = { pass: 98, coast: 114, town: 142, urban: 150, express: 218, link: 112 }
  // Outline all roads before filling to keep connected junctions open.
  for (const outline of [true, false]) {
    for (const road of roads) {
      c.beginPath()
      for (const p of road.points) c.lineTo(p.x, p.y)
      stroke(c, outline ? '#111d30' : cream, lanes[road.kind] + (outline ? 69 : 0))
    }
  }
  for (const road of roads) {
    if (road.kind !== 'express') continue
    c.beginPath()
    for (const p of road.points) c.lineTo(p.x, p.y)
    stroke(c, '#4b5763', 39)
  }
  atlas.canvas = canvas
}

function position(view, p) {
  return { x: (p.x - view.x) * view.scale + view.w / 2, y: (p.y - view.y) * view.scale + view.h / 2 }
}
function unit(view) {
  return view.mini ? 1 : clamp(view.scale / 0.047, 0.65, 1.2)
}
// A few landmarks share a parking lot or a junction. Offset their symbols
// slightly at display scale and use the exact same centers for pointer hits.
const offsets = {
  apartment: [-10, 4],
  dealer: [-6, -6],
  port: [5, 5],
  tea: [-7, -1],
  garage: [6, 3],
  summit: [-7, -5],
  ridge: [5, -1],
  drift: [-2, 4],
}
function iconCenter(view, p) {
  const point = position(view, p)
  const shift = offsets[p.id]
  if (shift) {
    const s = unit(view)
    point.x += shift[0] * s
    point.y += shift[1] * s
  }
  return point
}
export function hitPlace(view, x, y) {
  let nearest = null,
    d = 16 * unit(view)
  for (const p of places) {
    const at = iconCenter(view, p)
    const n = Math.hypot(x - at.x, y - at.y)
    if (n < d) {
      d = n
      nearest = p
    }
  }
  return nearest
}

// Shared silhouettes for map pins and the matching markers in the street.
export function propertyIcon(c, kind, cutout) {
  if (kind === 'tofu') {
    line(
      c,
      [
        [-7, -3],
        [0, -6],
        [7, -3],
        [7, 3],
        [0, 6],
        [-7, 3],
      ],
      true,
    )
    c.fill()
    line(c, [
      [-7, -3],
      [0, 0],
      [7, -3],
    ])
    stroke(c, cutout, 1.3)
    line(c, [
      [0, 0],
      [0, 6],
    ])
    stroke(c, cutout, 1.3)
  } else if (kind === 'home') {
    line(
      c,
      [
        [-7, 0],
        [0, -6.6],
        [7, 0],
        [5.3, 0],
        [5.3, 5.5],
        [1.6, 5.5],
        [1.6, 1],
        [-1.6, 1],
        [-1.6, 5.5],
        [-5.3, 5.5],
        [-5.3, 0],
      ],
      true,
    )
    c.fill()
  } else {
    c.rotate(0.75)
    disk(c, 0, -3.1, 4.2, c.fillStyle)
    c.fillRect(-1.4, -1, 2.8, 8)
    c.fillRect(0, 2.1, 3.6, 1.8)
    c.fillRect(0, 5, 3.3, 2)
    disk(c, 0, -3.1, 1.8, cutout)
  }
}

export function placeIcon(c, p, at, size, active) {
  c.save()
  c.translate(at.x, at.y)
  c.scale(size, size)
  const icon = p.rivals ? 'duel' : p.id === 'loop' ? 'loop' : p.kind
  if (active) {
    disk(c, 0, 0, 15, ink)
    disk(c, 0, 0, 13.5, route)
  }
  disk(c, 0, 0, 11.7, ink)
  disk(c, 0, 0, 9.65, colors[icon])
  c.fillStyle = ink
  if (icon === 'dealer' || icon === 'home' || icon === 'tofu') propertyIcon(c, icon, colors[icon])
  else if (icon === 'garage') {
    c.rotate(0.78)
    disk(c, 0, -3.2, 3.8, ink)
    box(c, -1.8, -7.4, 3.6, 4.9, 1, colors[icon])
    box(c, -1.45, -2, 2.9, 9, 1, ink)
    disk(c, 0, 5, 2.1, ink)
    disk(c, 0, 5, 0.75, colors[icon])
  } else if (icon === 'style') {
    line(
      c,
      [
        [-3, -5.2],
        [-1.5, -3.8],
        [1.5, -3.8],
        [3, -5.2],
        [7, -3],
        [5.6, 0],
        [3.8, -1],
        [3.8, 5.3],
        [-3.8, 5.3],
        [-3.8, -1],
        [-5.6, 0],
        [-7, -3],
      ],
      true,
    )
    c.fill()
  } else if (icon === 'meet') {
    line(
      c,
      [
        [-6, 4],
        [-6, -1],
        [-4, -5],
        [4, -5],
        [6, -1],
        [6, 4],
      ],
      true,
    )
    c.fill()
    c.fillRect(-5, 2, 2.3, 3)
    c.fillRect(2.7, 2, 2.3, 3)
    c.fillStyle = colors[icon]
    line(
      c,
      [
        [-4, -1],
        [-3, -3.4],
        [3, -3.4],
        [4, -1],
      ],
      true,
    )
    c.fill()
    c.fillRect(-4.7, 0.5, 2.6, 1.6)
    c.fillRect(2.1, 0.5, 2.6, 1.6)
  } else if (icon === 'loop') {
    line(
      c,
      [
        [-5, 3],
        [-5, -3],
        [4, -5],
        [5, 0],
        [2, 1],
        [1, 5],
        [-4, 5],
      ],
      true,
    )
    stroke(c, ink, 2.4)
  } else {
    c.fillRect(-5.2, -5.5, 1.7, 12)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        if ((i + j) % 2 === 0) c.fillRect(-3.5 + i * 2.25, -5.5 + j * 2.3, 2.3, 2.4)
      }
    c.strokeStyle = ink
    c.lineWidth = 0.8
    c.strokeRect(-4, -5.5, 9.5, 6.9)
  }
  c.restore()
}

const labels = [
  [-2740, -6930, 'Akane Summit'],
  [-680, -3150, 'Akane Pass'],
  [3640, -6080, 'Kita Expressway'],
  [-2870, 1540, 'Aoi Valley'],
  [-889, 790, 'Sakura Town'],
  [3060, 770, 'Hikari City'],
  [1000, 2330, 'Shimizu'],
  [2840, 4920, 'Minato Bay'],
  [5980, 1780, 'Bayshore Route'],
  [-1660, 5740, 'Harbor Line'],
]
function lettering(c, view, occupied) {
  const s = unit(view)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '800 ' + Math.max(9, 13 * s) + 'px Cond,"Barlow Condensed",sans-serif'
  c.letterSpacing = 0.9 * s + 'px'
  for (const [x, y, name] of labels) {
    const at = position(view, { x, y })
    const text = name.toUpperCase()
    const maxWidth =
      name === 'Aoi Valley' || name === 'Hikari City'
        ? 1800 * view.scale
        : name === 'Sakura Town'
          ? 1530 * view.scale
          : view.w
    const width = Math.min(maxWidth, c.measureText(text).width)
    const vertical = name === 'Bayshore Route'
    const radius = vertical ? 9 * s : width * 0.5 + 3 * s
    const height = vertical ? width * 0.5 + 2 * s : 9 * s
    if (at.x < radius || at.x > view.w - radius || at.y < height || at.y > view.h - height) continue
    if (
      occupied.some(
        (p) => Math.abs(p.x - at.x) < radius + 11 * s && Math.abs(p.y - at.y) < height + 11 * s,
      )
    )
      continue
    c.save()
    c.translate(at.x, at.y)
    if (vertical) c.rotate(-Math.PI * 0.5)
    c.lineWidth = 3.5 * s
    c.strokeStyle = '#081925db'
    c.strokeText(text, 0, 0, maxWidth)
    c.fillStyle = name === 'Minato Bay' ? '#79c5dc' : '#d4e4eb'
    c.fillText(text, 0, 0, maxWidth)
    c.restore()
  }
}

function playerArrow(c, at, angle, size) {
  c.save()
  c.translate(at.x, at.y)
  c.rotate(angle)
  c.scale(size, size)
  line(
    c,
    [
      [0, -12],
      [-8.4, 8.6],
      [0, 5],
      [8.4, 8.6],
    ],
    true,
  )
  stroke(c, '#080e1a', 6)
  stroke(c, '#fffdf6', 2.6)
  c.fillStyle = '#ff5c3a'
  c.fill()
  c.restore()
}
function compass(c, x, y, mini) {
  c.save()
  c.translate(x, y)
  disk(c, 0, 0, mini ? 10 : 14, ink)
  if (!mini) {
    line(
      c,
      [
        [0, -20],
        [-5, -11],
        [5, -11],
      ],
      true,
    )
    c.fillStyle = '#ff7055'
    c.fill()
  }
  c.fillStyle = '#fff8e4'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '900 ' + (mini ? 12 : 14) + 'px sans-serif'
  c.letterSpacing = '0px'
  c.fillText('N', 0, 0.7)
  c.restore()
}

export function drawMap(c, view, player, target, path = [], rivals = []) {
  const { w, h, scale, mini } = view
  const s = unit(view)
  const radius = Math.min(w, h) * 0.5
  const root = position(view, atlas)
  const here = position(view, player)
  const dest = target ? position(view, target) : null
  if (!atlas.canvas) bakeAtlas()
  c.save()
  c.beginPath()
  c.rect(0, 0, w, h)
  c.clip()
  c.fillStyle = '#162f43'
  c.fillRect(0, 0, w, h)
  c.imageSmoothingEnabled = true
  const factor = atlas.scale / scale
  c.drawImage(atlas.canvas, -root.x * factor, -root.y * factor, w * factor, h * factor, 0, 0, w, h)
  c.lineJoin = c.lineCap = 'round'

  if (path.length > 1) {
    c.beginPath()
    for (const p of path) c.lineTo((p.x - view.x) * scale + w / 2, (p.y - view.y) * scale + h / 2)
    stroke(c, '#ffbd2658', 13 * s)
    stroke(c, '#604128', 7 * s)
    stroke(c, route, 4.75 * s)
  }
  const occupied = [here]
  const icons = []
  for (const p of places) {
    const at = iconCenter(view, p)
    if (mini && Math.hypot(at.x - w / 2, at.y - h / 2) > radius - 6) continue
    const active = dest && Math.hypot(target.x - p.x, target.y - p.y) < 10
    icons.push({ p, at, active })
    occupied.push(at)
  }
  if (dest) occupied.push(dest)
  if (!mini) lettering(c, view, occupied)
  for (const { p, at, active } of icons) placeIcon(c, p, at, (mini ? 0.83 : 1) * s, active)

  if (dest && !icons.some((m) => m.active)) {
    let { x, y } = dest
    if (mini) {
      const k = Math.min(1, (radius - 11) / Math.hypot(x - w / 2, y - h / 2))
      x = w / 2 + (x - w / 2) * k
      y = h / 2 + (y - h / 2) * k
      occupied.push({ x, y })
    }
    c.save()
    c.translate(x, y)
    c.rotate(Math.PI / 4)
    c.scale(s, s)
    box(c, -8, -8, 16, 16, 2, ink)
    box(c, -6, -6, 12, 12, 1, route)
    disk(c, 0, 0, 2.5, ink)
    c.restore()
  }
  for (const car of rivals) {
    const at = position(view, car)
    if (mini && Math.hypot(at.x - w / 2, at.y - h / 2) > radius - 5) continue
    disk(c, at.x, at.y, 5 * s, ink)
    disk(c, at.x, at.y, 3.5 * s, car.ghost ? '#86faff' : '#ff9d80')
  }
  playerArrow(c, here, player.a, s)
  let nx = w - 25,
    ny = 27
  if (mini) {
    for (const angle of [0, 0.31, -0.31, 0.6, -0.6]) {
      nx = w / 2 + Math.sin(angle) * (radius - 13)
      ny = h / 2 - Math.cos(angle) * (radius - 13)
      if (occupied.every((p) => Math.hypot(p.x - nx, p.y - ny) > 20)) break
    }
  }
  compass(c, nx, ny, mini)
  c.restore()
}
