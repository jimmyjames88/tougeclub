// Pixel art is baked once for each body and paint combination. The two
// projections share their paint and installed body parts.
const ink = '#10121e',
  rubber = '#202132',
  chrome = '#bec9d9',
  white = '#fffced'
const glass = '#18243b',
  tint = '#294761',
  sky = '#51849e',
  reflection = '#a5dcdf'
const red = '#fa2740',
  amber = '#ff9131',
  carbon = '#303347'
const paints = new Map(),
  profiles = new Map(),
  overhead = new Map()

function palette(hex) {
  if (paints.has(hex)) return paints.get(hex)
  const rgb = parseInt(hex.slice(1), 16)
  const base = [rgb >> 16, (rgb >> 8) & 255, rgb & 255]
  const mix = (t, light = [255, 255, 255]) => {
    const color = base.map((v, i) => Math.round(v * (1 - t) + light[i] * t))
    return 'rgb(' + color.join(',') + ')'
  }
  const p = {
    deep: mix(0.69, [15, 11, 33]),
    low: mix(0.49, [27, 25, 58]),
    shade: mix(0.29, [49, 52, 88]),
    base: mix(0.12, [59, 69, 108]),
    mid: hex,
    light: mix(0.27),
    shine: mix(0.62),
    glint: mix(0.9),
  }
  paints.set(hex, p)
  return p
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function key(car) {
  return [
    car.type,
    car.color,
    car.wheel,
    car.rim,
    car.wheelSize,
    car.duck,
    car.gtwing,
    car.wide,
    car.lip,
    !!car.hood,
    !!car.wing,
    !!car.kit,
    !!car.livery,
    !!car.tofu,
  ].join('/')
}

function brushes(ctx) {
  function box(color, x, y, w = 1, h = 1) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function pair(color, x, y, w = 1, h = 1) {
    box(color, x, y, w, h)
    box(color, -x - w, y, w, h)
  }
  function band(color, w, y, h = 1) {
    box(color, -w, y, w * 2, h)
  }
  function line(color, x, y, u, v) {
    const n = Math.max(Math.abs(u - x), Math.abs(v - y), 1)
    for (let i = 0; i <= n; i++) {
      box(color, Math.round(x + ((u - x) * i) / n), Math.round(y + ((v - y) * i) / n))
    }
  }
  return { box, pair, band, line }
}

// Side silhouettes, window lines and axle placements on a 132 × 46 grid.
// Coordinates are authored from the front bumper back.
const profilesByModel = {
  civic: {
    axles: [24, 106],
    pillar: 82,
    door: 83,
    windshield: 36,
    body: [
      1, 26, 5, 23, 16, 20, 36, 17, 57, 4, 65, 2, 79, 1, 100, 2, 110, 3, 116, 10, 124, 19, 126, 21, 127,
      28, 130, 30, 130, 36,
    ],
    window: [40, 19, 59, 6, 66, 4, 98, 4, 108, 6, 117, 17],
    rim: '#fdf8eb',
    spokes: 7,
  },
  integra: {
    axles: [25, 104],
    pillar: 80,
    door: 81,
    windshield: 38,
    body: [1, 26, 8, 23, 19, 21, 38, 19, 57, 7, 68, 5, 80, 5, 91, 7, 117, 18, 128, 19, 130, 23, 130, 36],
    window: [43, 20, 60, 9, 68, 7, 81, 7, 91, 9, 106, 17],
    rim: '#ede8dd',
    spokes: 8,
  },
  s2000: {
    axles: [23, 105],
    door: 86,
    windshield: 52,
    body: [1, 27, 5, 24, 20, 21, 51, 19, 63, 20, 78, 20, 91, 18, 107, 17, 124, 18, 129, 20, 130, 32],
    rim: '#d4dbe4',
    spokes: 5,
  },
  rx7: {
    axles: [25, 103],
    pillar: 83,
    door: 84,
    windshield: 43,
    body: [
      1, 30, 4, 27, 13, 24, 24, 22, 40, 22, 57, 12, 66, 8, 75, 7, 84, 8, 92, 10, 111, 20, 122, 20, 128,
      22, 130, 27, 130, 34,
    ],
    window: [47, 22, 62, 12, 69, 10, 80, 9, 87, 11, 99, 20],
    rim: '#e1c899',
    spokes: 5,
  },
  skyline: {
    axles: [25, 103],
    pillar: 78,
    door: 80,
    windshield: 40,
    body: [1, 26, 3, 23, 11, 21, 39, 19, 55, 8, 62, 6, 83, 6, 91, 8, 109, 17, 127, 17, 130, 19, 130, 34],
    window: [43, 20, 58, 10, 64, 8, 84, 8, 93, 11, 102, 18],
    rim: '#bfc6da',
    spokes: 6,
  },
  silvia: {
    axles: [25, 104],
    pillar: 80,
    door: 83,
    windshield: 40,
    body: [1, 28, 4, 24, 17, 21, 40, 19, 59, 9, 67, 7, 80, 6, 90, 8, 112, 18, 125, 18, 129, 20, 130, 32],
    window: [44, 21, 61, 11, 70, 9, 81, 8, 90, 10, 102, 18],
    rim: '#e2e9e8',
    spokes: 9,
  },
  hachi: {
    axles: [26, 103],
    pillar: 78,
    door: 81,
    windshield: 40,
    body: [
      1, 26, 4, 23, 13, 21, 40, 16, 59, 5, 64, 4, 83, 4, 89, 5, 114, 16, 126, 17, 128, 21, 128, 29, 130,
      30, 130, 34,
    ],
    window: [44, 18, 61, 6, 84, 6, 90, 8, 109, 17],
    rim: '#b69a7c',
    spokes: 8,
  },
  gc8: {
    axles: [26, 103],
    pillar: 68,
    door: 68,
    windshield: 35,
    body: [1, 26, 2, 22, 18, 19, 37, 18, 55, 5, 62, 4, 87, 4, 92, 5, 111, 17, 127, 17, 130, 19, 130, 35],
    window: [39, 20, 56, 7, 63, 6, 86, 6, 94, 9, 103, 18],
    rim: '#ffd070',
    spokes: 6,
  },
  evo: {
    axles: [25, 104],
    pillar: 67,
    door: 67,
    windshield: 37,
    body: [1, 23, 3, 21, 18, 19, 36, 18, 54, 5, 61, 4, 86, 4, 91, 5, 106, 16, 127, 16, 130, 18, 130, 35],
    window: [39, 19, 57, 7, 63, 6, 86, 6, 91, 8, 99, 18],
    rim: '#e4e1d8',
    spokes: 9,
  },
  supra: {
    axles: [26, 102],
    pillar: 80,
    door: 80,
    windshield: 41,
    body: [
      1, 28, 4, 26, 15, 22, 29, 20, 41, 20, 57, 10, 64, 7, 74, 6, 86, 7, 97, 11, 113, 18, 123, 18, 129,
      21, 131, 26, 131, 34,
    ],
    window: [46, 21, 59, 12, 66, 9, 74, 8, 84, 9, 93, 13, 98, 18],
    rim: '#cec6bc',
    spokes: 5,
  },
}

// Integer piecewise-linear contour at the given column.
function height(points, x) {
  for (let i = 2; i < points.length; i += 2) {
    const l = points[i - 2],
      r = points[i]
    if (x <= r) return Math.round(points[i - 1] + ((points[i + 1] - points[i - 1]) * (x - l)) / (r - l))
  }
  return points[points.length - 1]
}

export function drawRim(ctx, car, id) {
  ctx.save()
  ctx.translate(24, 24)
  ctx.scale(2, 2)
  ctx.translate(-0.5, -34.5)
  wheel(ctx, 0, profilesByModel[car.type], { ...car, wheel: id })
  ctx.restore()
}
function wheel(ctx, cx, spec, car) {
  const { box } = brushes(ctx)
  const design = car.wheel || 0
  const p = palette(design ? car.rim : spec.rim)
  const radius = design ? car.wheelSize * 0.455 : 7.7
  // Cast alloy spokes, machined lip and recessed disc brake.
  for (let y = -10; y <= 10; y++)
    for (let x = -10; x <= 10; x++) {
      const d = Math.hypot(x, y),
        a = Math.atan2(y, x)
      if (d > 10.35) continue
      let col = ink
      if (d < 9.7) col = y < 0 ? rubber : '#171826'
      if (d < 8.6) col = '#121320'
      const r = d / radius
      if (r < 1) col = y < 0 ? chrome : '#777786'
      if (r < 0.91) col = p.shine
      if (r < 0.83) col = x < -2 && Math.abs(y) < 3 ? '#cc3030' : '#252736'
      const angle = a + Math.PI / 2
      const ray = Math.cos(angle * (design ? [0, 5, 6, 8, 10, 5, 12][design] : spec.spokes))
      let spoke = ray > (design === 1 ? -0.23 : 0.28)
      if (design === 4)
        spoke = Math.max(Math.cos(angle * 10 + r * 7), Math.cos(angle * 10 - r * 7)) > 0.52
      if (design === 5) spoke = ray > 0.06 && ray < 0.95
      if (design === 6) spoke = r < 0.62 || ray < 0.05
      if (r < 0.86 && spoke) col = ray > 0.66 || y < 0 ? p.mid : p.base
      if (r < 0.34) col = p.shade
      if (r < 0.24) col = p.light
      if (r < 0.15) col = ink
      if (!d) col = red
      box(col, cx + x, 34 + y)
    }
  box(white, cx - 3, 35 - Math.round(radius), 2)
  box(p.glint, cx + 3, 33 + Math.round(radius), 2)
  box('#4b4959', cx - 5, 26, 3)
  box('#514c5c', cx + 5, 27, 2)
}

function profileWing(ctx, car, p) {
  const y = car.type === 'civic' ? 5 : 18
  if (car.duck) {
    const { box, line } = brushes(ctx)
    const x = car.type === 'civic' ? 111 : 123
    for (let i = 0; i < 5; i++) box(ink, x - 6 + i * 2, y - i, 8 - i, 2)
    line(p.light, x - 6, y - 1, x + 5, y - 5)
    box(p.base, x, y - 2, 4, 2)
    return
  }
  if (car.gtwing) {
    const { box, line } = brushes(ctx)
    const base = car.type === 'civic' ? 12 : 19
    for (const x of [115, 120]) {
      line(ink, x, base, x + 4, 4)
      line(chrome, x + 1, base, x + 5, 4)
    }
    box(ink, 109, 2, 22, 3)
    box('#706e8e', 110, 2, 19)
    box(ink, 112, 7, 18, 2)
    box(carbon, 112, 7, 14)
    box(ink, 124, 0, 7, 10)
    box(p.mid, 125, 1, 5, 2)
    box(red, 129, 7, 2)
    return
  }
  const { box, line } = brushes(ctx)
  if (car.type === 'civic') {
    line(ink, 106, 2, 117, 5)
    line(ink, 108, 4, 114, 7)
    box(ink, 113, 4, 5, 2)
    box(car.wing ? carbon : p.shine, 110, 4, 6)
    box(red, 116, 5, 2)
    if (car.wing) {
      box(ink, 111, 1, 10, 3)
      box('#55546a', 112, 1, 9)
      box(ink, 118, 0, 5, 5)
      box(car.color, 119, 1, 3)
    }
    return
  }
  if (car.wing) {
    line(ink, 115, 19, 120, 9)
    line(ink, 116, 19, 121, 9)
    line('#707784', 117, 18, 121, 10)
    box(ink, 114, 7, 16, 3)
    box('#706d7d', 114, 7, 15)
    box(ink, 123, 6, 8, 6)
    box('#393c51', 124, 7, 6, 4)
    box(p.mid, 125, 8, 5)
    box(p.shine, 127, 8, 2)
    return
  }
  const type = car.type
  if (type === 'supra') {
    for (let y = 7; y <= 18; y++) {
      const x = 123 - Math.round((y - 8) ** 2 / 12)
      box(ink, x - 1, y, 7)
      box(p.mid, x, y, 5)
      box(p.light, x, y, 2)
    }
    box(ink, 118, 6, 10, 3)
    box(p.light, 119, 7, 8)
  } else if (type === 'gc8' || type === 'evo') {
    const top = type === 'gc8' ? 8 : 6
    box(ink, 111, top, 19, 3)
    box(p.light, 112, top + 1, 17)
    line(ink, 116, 16, 120, top + 3)
    box(ink, 123, top, 6, 17 - top)
    box(p.base, 124, top + 1, 4, 16 - top)
    box(p.shine, 124, top + 1, 1, 16 - top)
    box(red, 127, top + 5, 2)
  } else if (type === 'hachi' || type === 'silvia') {
    box(ink, 121, 17, 8, 3)
    box(type === 'hachi' ? rubber : p.shine, 122, 18, 6)
  } else if (type === 'integra' || type === 'skyline' || type === 'rx7') {
    const y = type === 'rx7' ? 13 : type === 'integra' ? 12 : 10
    for (let i = 0; i < 8; i++) {
      const x = 125 - Math.round(i * 0.65)
      box(ink, x - 1, y + i, 5)
      box(p.base, x, y + i, 3)
      box(p.light, x, y + i)
    }
    box(ink, 116, y, 13, 3)
    box(p.mid, 117, y + 1, 11)
    box(p.light, 117, y + 1, 5)
    box(red, 128, y + 1)
  }
}

// No. 27 is shared by the door card and roof. Warm paints get cool vinyl.
function vinyl(p) {
  const rgb = parseInt(p.mid.slice(1), 16)
  return (rgb >> 16) - ((rgb >> 8) & 255) > 50 ? ['#076ea4', '#37ffdf'] : ['#ef2844', '#ffbd37']
}
function raceCard(box, x, y) {
  box(white, x - 6, y, 12, 7)
  box(ink, x - 5, y, 10, 7)
  const stencil = ['1110111', '0010001', '1110010', '1000010', '1110010']
  stencil.forEach((row, j) => {
    for (let i = 0; i < 7; i++) if (row[i] === '1') box(white, x - 3 + i, y + j + 1)
  })
}

function profileGraphics(ctx, p) {
  const { box, line } = brushes(ctx)
  const [primary, accent] = vinyl(p)
  // Rising two-tone slashes with a thin keyline along the door crease.
  for (let j = 0; j < 13; j++) {
    const x = 78 - j * 2
    box(ink, x - 3, 24 + j, 22)
    box(primary, x - 2, 24 + j, 12)
    box(white, x + 10, 24 + j, 2)
    box(accent, x + 12, 24 + j, 5)
  }
  line(accent, 39, 36, 68, 36)
  line(white, 42, 34, 62, 34)
  line(primary, 43, 33, 60, 33)
  box(primary, 48, 24, 12, 2)
  raceCard(box, 54, 26)
}

function profileKit(ctx, axles, p) {
  const { box, line } = brushes(ctx)
  // Deep chin spoiler, stepped side skirts and rear diffuser.
  box(ink, 0, 38, 15, 5)
  box(p.mid, 1, 38, 14, 2)
  box(p.shine, 1, 38, 9)
  box(carbon, 1, 41, 12)
  line(chrome, 1, 41, 5, 41)
  box(ink, 34, 38, 60, 5)
  box(p.base, 35, 38, 58, 3)
  box(p.light, 35, 38, 56)
  box(p.shade, 37, 40, 51)
  box(carbon, 35, 41, 58)
  line(ink, 77, 39, 90, 36)
  line(p.shine, 77, 40, 90, 37)
  box(ink, 114, 38, 15, 4)
  box(p.mid, 115, 38, 8, 2)
  for (const x of [121, 124, 127]) box(chrome, x, 40, 1, 2)
  // Riveted, body-colour overfenders follow each model's axle positions.
  for (const cx of axles) {
    for (let i = -15; i <= 15; i++) {
      const y = 35 - Math.round(Math.sqrt(225 - i * i))
      box(p.deep, cx + i, y, 1, 40 - y)
      box(i < 0 ? p.light : p.shade, cx + i, y + 1, 1, 38 - y)
      box(p.glint, cx + i, y + 1)
      if (i % 7 === 0) box(carbon, cx + i, y + 2)
    }
  }
}

function profileArt(car) {
  const id = key(car)
  if (profiles.has(id)) return profiles.get(id)
  const spec = profilesByModel[car.type] || profilesByModel.civic
  const { axles, body, windshield, door, window, pillar } = spec
  const canvas = makeCanvas(132, 46),
    ctx = canvas.getContext('2d')
  const { box, line } = brushes(ctx)
  const p = palette(car.color || '#fff8e9')
  const civic = car.type === 'civic',
    hachi = car.type === 'hachi',
    rx = car.type === 'rx7'
  const skycar = car.type === 'skyline',
    roadster = car.type === 's2000'
  const subaru = car.type === 'gc8',
    evo = car.type === 'evo',
    supra = car.type === 'supra'
  const nose = rx ? 3 : 1
  const belt = (x) => Math.round((rx ? 23 : 21) - x * 0.025)
  const rear = body[body.length - 2]

  // Body silhouette, waist crease, lower door reflection and bumper.
  for (let x = nose; x <= rear; x++) {
    const y = height(body, x)
    const sill = x < 10 ? 40 : x > 119 ? Math.round(40 - (x - 119) * 0.45) : 41
    const z = belt(x)
    box(ink, x, y, 1, sill - y + 1)
    if (x === nose || x === rear) continue
    box(p.mid, x, y + 1, 1, sill - y - 2)
    box(p.shine, x, y + 1)
    if (y < z + 1) {
      box(p.light, x, z, 1, 2)
      box(p.glint, x, z + 1)
      box(p.base, x, z + 2)
    }
    for (let j = Math.max(y + 2, z + 5); j < sill - 1; j++) {
      let shade = j < 29 ? p.mid : j < 31 ? p.base : j < 35 ? p.shade : j < 37 ? p.low : p.deep
      if (hachi && j >= 27)
        shade = j === 27 ? ink : j < 30 ? rubber : j === 30 ? p.mid : j < 33 ? ink : carbon
      if (!hachi && x > 39 && x < 92 && j === 31 - Math.floor((x - 39) / 20)) shade = p.shade
      if (!hachi && x > 40 && x < 88 && j === 26 - Math.floor((x - 40) / 23)) shade = p.base
      box(shade, x, j)
    }
    if (x > 3 && x < windshield) {
      const hood = car.hood ? carbon : p.light
      box(hood, x, y + 1, 1, 2)
      box(car.hood ? '#555869' : p.shine, x, y + 1)
      box(car.hood ? ink : p.base, x, y + 3)
    }
    if (x > windshield && x < windshield + 20 && y > 6 && !roadster) {
      box(glass, x, y + 1)
      box(x % 5 === 0 ? reflection : sky, x, y + 2)
    }
    if (x > 90 && !civic && y > 9 && x < rear - 17 && !roadster) box(glass, x, y + 1)
    if (x > 34 && x < 96) {
      box(hachi ? rubber : p.mid, x, 38, 1, 2)
      box(hachi ? carbon : p.light, x, 38)
      box(hachi ? ink : p.low, x, 40)
    }
  }

  // Glazing including the B pillar or the two open bucket seats.
  if (roadster) {
    line(ink, 50, 20, 66, 7)
    line(ink, 51, 20, 67, 7)
    line(tint, 53, 20, 67, 8)
    line(reflection, 56, 17, 65, 10)
    box(ink, 65, 7, 4, 2)
    box(ink, 64, 17, 27, 3)
    for (let x = 73; x <= 81; x += 8) {
      box(ink, x, 11, 5, 8)
      box('#783343', x + 1, 12, 2, 5)
      box('#c73742', x, 13, 1, 4)
      line(ink, x + 3, 11, x + 7, 17)
    }
    line(p.shade, 88, 17, 98, 17)
  } else {
    for (let x = window[0]; x <= window[window.length - 2]; x++) {
      const y = height(window, x),
        z = belt(x)
      box(ink, x, y, 1, z - y + 1)
      if (x >= pillar - 1 && x <= pillar + 1) continue
      for (let j = y + 1; j < z - 1; j++) {
        const u = x + j
        let color = j < y + 3 ? glass : j < z - 3 ? tint : glass
        if ((u > 71 && u < 83) || (u > 106 && u < 112)) color = j < z - 3 ? sky : tint
        if (u === 73 || u === 77 || u === 106) color = sky
        if (j === y + 1 && x < pillar) color = '#39617c'
        box(color, x, j)
      }
    }
    line(ink, pillar, height(window, pillar), pillar, 19)
    if (hachi) {
      for (let i = 0; i < 3; i++) line(p.mid, 78 + i, 6, 80 + i, 18)
      line(p.glint, 79, 6, 81, 18)
      line(ink, 83, 7, 85, 18)
      line(p.shine, 91, 7, 113, 17)
    }
  }
  const front = windshield + 2
  line(p.low, front, 22, front - 2, 31)
  line(p.low, front - 2, 31, front, 37)
  line(p.low, door, 19, door, 30)
  line(p.low, door, 30, door - 3, 37)
  box(p.deep, door - 8, 22, 6, 2)
  box(p.light, door - 7, 22, 4)
  box(ink, front + 4, 18, 4, 3)
  box(ink, front + 1, 15, 6, 4)
  box(hachi ? carbon : p.shade, front + 2, 16, 4, 2)
  box(hachi ? chrome : p.shine, front + 2, 16, 3)
  box(p.low, 33, 26, 4, 2)
  box(amber, 34, 26, 2)
  if (subaru || evo) {
    // Compact saloon rear door and C pillar.
    line(p.low, 93, 19, 93, 28)
    line(p.low, 93, 28, 87, 36)
    box(p.deep, 85, 21, 6, 2)
    box(p.light, 86, 21, 4)
    line(ink, 90, 8, 93, 18)
    if (subaru) {
      box(ink, 22, 16, 13, 3)
      box(car.hood ? carbon : p.mid, 25, 17, 10)
      box(car.hood ? chrome : p.light, 24, 16, 7)
      box(p.shade, 8, 34, 5, 3)
    } else {
      box(ink, 16, 19, 10)
      box(ink, 33, 28, 5, 6)
    }
    line(p.low, 40, 35, 86, 35)
    box(p.glint, 42, 36, 30)
  }
  if (supra) {
    for (let i = 0; i < 8; i++) {
      box(ink, 81 + i, 34 - i, 10 - i)
      box(p.light, 81 + i, 35 - i, 3)
    }
    box(p.mid, 58, 37, 19)
  }
  if (civic) {
    box(red, 39, 35, 10)
    box(p.deep, 49, 35, 4)
    box(red, 53, 34, 3, 2)
    box(red, 1, 38, 15)
  }
  if (rx || roadster || skycar) {
    const x = rx ? 36 : skycar ? 37 : 34
    for (let j = 0; j < 7; j++) box(j < 2 ? ink : p.deep, x + Math.floor(j / 3), 28 + j, rx ? 5 : 3)
    line(p.light, x + 4, 35, x + 12, 36)
  }

  // Lamps and lower valances.
  const lampY = height(body, nose + 5) + 2
  if (rx || hachi) {
    box(ink, nose + 1, lampY, 8, 2)
    box(amber, nose + 2, lampY, 5)
    box(white, nose + 6, lampY, 2)
    line(p.low, nose + 10, lampY - 2, nose + 14, lampY - 3)
  } else {
    for (let i = 0; i < 11; i++) {
      const x = i + nose + 1,
        y = height(body, Math.max(3, x)) + 2
      box(ink, x, y, 1, i < 8 ? 4 : 3)
      box(i < 8 ? white : amber, x, y + 1)
      if (i < 7) box(chrome, x, y + 2)
    }
  }
  box(ink, nose, 32, 10, 4)
  box(car.type === 'integra' ? amber : chrome, nose + 3, 33, 4)
  if (evo || subaru) {
    box(ink, 2, 30, 6, 7)
    box('#ab8654', 3, 31, 4, 5)
    box('#ffe19a', 3, 32, 4, 3)
    box(white, 3, 32, 2)
  }
  box(p.shade, nose, 36, 11)
  box(ink, 0, 39, 14, 2)
  box(hachi ? rubber : p.mid, nose, 38, 13)
  const tail = civic ? 119 : 121,
    ty = rx ? 23 : 21
  box(ink, tail, ty, 8, 5)
  box('#9f1633', tail + 1, ty + 1, 7, 3)
  box(red, tail + 2, ty + 1, 6, 2)
  box(civic ? white : amber, tail + 1, ty + 2, 4)
  if (civic) box(red, 125, ty - 1, 2, 4)
  box(ink, 124, 32, 6, 2)
  box('#de2639', 125, 32, 4)
  box(ink, 119, 37, 9, 2)
  box(chrome, 124, 37, 5)
  if (hachi) {
    // Trueno pop-ups, amber corner lamp, black rub strip and two-tone sill.
    box(ink, 4, 17, 7, 6)
    line(ink, 10, 17, 14, 21)
    box(carbon, 7, 18, 3, 4)
    box(white, 4, 18, 2, 4)
    box(chrome, 5, 21, 2)
    box(p.light, 4, 16, 7)
    box(ink, 2, 24, 10, 3)
    box(amber, 3, 24, 7, 2)
    box(ink, 1, 27, 128, 2)
    box(p.mid, 2, 29, 126, 2)
    box(ink, 0, 31, 13, 7)
    box(white, 2, 32, 5, 2)
    box(amber, 7, 32, 3, 2)
    box(rubber, 39, 31, 51, 7)
    box(ink, 39, 37, 51, 2)
    box('#494a55', 40, 37, 48)
    box(ink, 73, 21, 6, 2)
    box(chrome, 77, 24)
    box(ink, 119, 17, 10, 2)
    box(red, 124, 21, 4, 5)
    box(amber, 124, 21, 4, 2)
    box(p.deep, 68, 28, 8)
    box(white, 70, 28, 4)
    line(p.low, 81, 19, 83, 30)
  }
  profileWing(ctx, car, p)
  if (car.livery) profileGraphics(ctx, p)
  if (car.lip) {
    for (const [x, w] of [
      [0, 16],
      [34, 60],
      [112, 17],
    ]) {
      box(ink, x, 38, w, 4)
      box(p.base, x, 38, w)
      box(chrome, x, 40, w - 2)
    }
    line(ink, 79, 40, 90, 33)
  }
  if (car.wide) {
    box(ink, 0, 38, 128, 6)
    box(p.mid, 1, 38, 126, 4)
    box(p.light, 2, 38, 125)
    for (const x of axles) {
      for (let j = -17; j < 17; j++) {
        const y = 19 + Math.max(0, Math.abs(j) - 10)
        box(p.deep, x + j, y, 1, 41 - y)
        box(p.mid, x + j, y + 1, 1, 39 - y)
        box(p.shine, x + j, y + 1)
      }
      for (let j = 0; j < 3; j++) box(ink, x + 13, 27 + j * 3, 4, 2)
    }
  }
  if (car.kit) profileKit(ctx, axles, p)
  for (const cx of axles) {
    for (let x = -12; x <= 12; x++) {
      const y = 34 - Math.round(Math.sqrt(144 - x * x))
      box(car.kit ? p.deep : hachi ? rubber : p.light, cx + x, y - 1, 1, 2)
      box(ink, cx + x, y + 1, 1, Math.min(41, 34 + Math.round(Math.sqrt(144 - x * x))) - y)
    }
    wheel(ctx, cx, spec, car)
  }
  profiles.set(id, canvas)
  return canvas
}

export function drawProfile(ctx, car) {
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#080815ac'
  ctx.beginPath()
  ctx.ellipse(0, 29, 97, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  if (car.glow) {
    ctx.save()
    ctx.scale(1, 0.13)
    glow(ctx, car.neon || '#26f9da', 0, 219, 104)
    ctx.restore()
  }
  ctx.drawImage(profileArt(car), -99, -34.5, 198, 69)
  if (car.tofu) {
    ctx.fillStyle = '#fffdf3'
    ctx.fillRect(-42, -3, 69, 11)
    ctx.fillStyle = '#161624'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.font = '8px Japan'
    ctx.fillText('藤原とうふ店（自家用）', -7.5, 2.5, 66)
  }
  ctx.restore()
}

function glow(ctx, color, x, y, radius) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius)
  g.addColorStop(0, color + 'f0')
  g.addColorStop(0.45, color + '83')
  g.addColorStop(1, color + '00')
  ctx.fillStyle = g
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

// Hood, windshield, roof and rear glass dimensions. Half-widths form
// the rounded front bumper and the rear haunch on each model.
const shapes = {
  hachi: { glass: [17, 27, 38, 52], nose: [12, 13, 14, 15], tail: [12, 13, 14, 15], w: 15, h: 62 },
  civic: { glass: [14, 25, 44, 55], nose: [8, 11, 13, 14, 15], tail: [10, 13, 15], w: 15, h: 60 },
  integra: { glass: [17, 28, 38, 53], nose: [9, 11, 13, 14, 15], tail: [11, 13, 14, 15], w: 15, h: 64 },
  s2000: {
    glass: [22, 31, 46, 48],
    nose: [8, 11, 13, 14, 15, 16],
    tail: [10, 12, 14, 15, 16],
    w: 16,
    h: 61,
  },
  rx7: {
    glass: [20, 31, 39, 54],
    nose: [6, 8, 10, 11, 12, 13, 14, 15, 16],
    tail: [7, 10, 12, 14, 15, 16],
    w: 16,
    h: 62,
  },
  skyline: { glass: [19, 28, 39, 49], nose: [12, 14, 15, 16], tail: [11, 13, 15, 16], w: 16, h: 66 },
  silvia: {
    glass: [17, 28, 38, 50],
    nose: [7, 10, 12, 14, 15, 16],
    tail: [10, 13, 14, 15, 16],
    w: 16,
    h: 63,
  },
  gc8: { glass: [16, 25, 40, 49], nose: [10, 12, 14, 15], tail: [9, 12, 14, 15], w: 15, h: 62 },
  evo: { glass: [16, 25, 40, 49], nose: [11, 13, 14, 15, 16], tail: [12, 14, 15, 16], w: 16, h: 62 },
  supra: {
    glass: [19, 30, 40, 52],
    nose: [7, 10, 11, 12, 13, 14, 15, 16],
    tail: [7, 10, 12, 14, 15, 16],
    w: 16,
    h: 64,
  },
  van: { glass: [6, 15, 54, 58], nose: [13, 15, 16], tail: [14, 15, 16], w: 16, h: 66 },
  sedan: { glass: [15, 24, 41, 50], nose: [10, 13, 14, 15], tail: [11, 13, 14, 15], w: 15, h: 64 },
}

function shell(ctx, type, spec, p) {
  const { box, band, pair } = brushes(ctx)
  const { nose, tail, w } = spec
  const van = type === 'van',
    panda = type === 'hachi'
  for (let y = 0; y < 64; y++) {
    const waist = !van && y >= 21 && y < 42 ? 1 : 0
    const width = nose[y] || tail[63 - y] || w - waist
    band(ink, width, y)
    if (y === 0 || y === 63) continue
    band(p.deep, width - 1, y)
    band(p.mid, width - 2, y)
    if (panda) {
      if (y <= 2 || y >= 61) {
        band(carbon, width - 2, y)
        continue
      }
      pair(rubber, width - 2, y, 1)
    }
    box(p.low, width - 3, y)
    box(p.shade, width - 4, y)
    box(p.light, 2 - width, y, 2)
    box(p.base, 1 - width, y, 1)
    if (y < 17 || y > 43) {
      box(p.shine, 2 - width, y)
      box(p.base, width - 3, y)
    }
    if (y === 2 || y === 62) band(p.shade, width - 2, y)
    if (y === 3) band(p.light, width - 2, y)
  }
  for (const y of [9, 45]) {
    pair(ink, w - 1, y, 1, 9)
    box('#363445', -w, y + 1, 1, 6)
  }
  // Bright line along one shoulder catching the street light.
  box(p.glint, 2 - w, 9, 1, 6)
  box(p.shine, 2 - w, 44, 1, 4)
  pair(p.deep, w - 3, 21, 1, 20)
  if (!panda) pair(p.shade, w - 3, 24, 1, 13)
}

function hoodArt(ctx, car, spec, p) {
  const { box, pair, band } = brushes(ctx)
  const { type } = car,
    front = spec.glass[0]
  const pop = type === 'rx7' || type === 'hachi'
  const blue = type === 'skyline',
    rally = type === 'evo' || type === 'gc8'
  const hood = car.hood ? palette(carbon) : p
  if (type === 'van') {
    band(ink, 12, 2, 3)
    pair(white, 7, 2, 6, 2)
    band(chrome, 6, 3)
    return
  }
  const start = pop ? 5 : 4
  for (let y = start; y < front; y++) {
    const width = Math.min(10, 7 + Math.floor((y - start) / 3))
    band(hood.shade, width, y)
    band(hood.mid, width - 1, y)
    box(hood.light, 1 - width, y, 2)
    box(hood.shine, 1 - width, y)
    box(hood.base, width - 2, y)
    if (car.hood && y % 2 === 0) {
      for (let x = 3 - width; x < width - 1; x += 2) box('#414459', x, y)
    }
  }
  band(hood.low, 9, front - 1)
  band(hood.glint, 5, start)
  if (car.livery) {
    // Apply the graphic before lamps, vents and scoops so they remain visible.
    const [primary, accent] = vinyl(p)
    for (let y = 5; y < front - 1; y++) {
      const x = 2 - Math.floor((y - 5) * 0.56)
      box(ink, x - 1, y, 7)
      box(primary, x, y, 3)
      box(white, x + 3, y)
      box(accent, x + 4, y, 2)
    }
    if (type === 's2000') raceCard(box, 0, 12)
  }
  if (pop) {
    // Recessed pop-up housings. The raised lights are a separate overlay.
    const offset = type === 'rx7' ? 8 : 5
    pair(hood.low, 6, offset, 6, 5)
    pair(hood.light, 6, offset, 5, 4)
    pair(hood.mid, 7, offset + 1, 4, 3)
    pair(hood.glint, 7, offset, 4)
    if (type === 'hachi') {
      band(ink, 12, 3, 2)
      band(chrome, 4, 3)
      pair(amber, 8, 3, 4)
      pair(white, 6, 3, 3)
      box('#df2037', -5, 4, 2)
      pair(hood.shade, 6, 10, 1, 5)
      box(hood.shine, -7, 10, 1, 5)
      band(ink, 2, 1)
      pair(hood.deep, 11, 5, 1, 5)
      pair(hood.low, 6, 9, 6)
      pair(hood.low, 6, 5, 1, 4)
      pair(hood.low, 1, 14, 3)
      pair(hood.light, 1, 15, 3)
      box(hood.base, -4, 6, 2, 7)
    } else {
      band(ink, 7, 3, 2)
      pair(white, 6, 4, 3)
      pair(amber, 9, 5, 2)
      pair(hood.shade, 1, 14, 3, 1)
      pair(hood.light, 1, 15, 3, 1)
    }
  } else {
    const lensY = type === 'supra' ? 5 : 3
    if (type !== 'supra' && type !== 's2000') {
      band(ink, 7, lensY - 1, 3)
      band('#414250', 5, lensY)
      band(type === 'civic' || type === 'integra' || blue ? red : chrome, 1, lensY, 2)
    }
    for (let i = 0; i < 8; i++) {
      const y = lensY + Math.floor(i / (blue || rally ? 4 : 3))
      const x = 5 + i
      pair(hood.deep, x, y - 1, 1, 4)
      pair(i < 7 ? white : amber, x, y, 1, 1)
      pair(i < 6 ? chrome : amber, x, y + 1, 1, 1)
      if (type === 'supra' || type === 's2000') pair(sky, x, y + 2, 1, 1)
    }
    if (type === 'gc8') {
      band(hood.deep, 6, 9, 5)
      band(ink, 5, 9, 3)
      band(hood.light, 5, 12, 2)
      band(hood.glint, 4, 12)
      pair(ink, 7, 10, 1, 3)
    } else if (type === 'evo') {
      for (let j = 0; j < 3; j++) {
        pair(ink, 1 + j, 8 + j * 2, 5)
        pair(hood.light, 1 + j, 9 + j * 2, 5)
      }
    } else if (blue) {
      pair(hood.deep, 2, 11, 5, 2)
      pair(hood.light, 2, 13, 5)
    } else if (type === 'silvia' || car.hood) {
      pair(hood.low, 4, 8, 1, 5)
      pair(hood.glint, 5, 8, 1, 4)
    }
  }
}

// Reflection stripes cross the windscreen diagonally, clipped to each
// model's own A- and C-pillars.
function windscreen(ctx, start, end, half, rear = false) {
  const { box, band } = brushes(ctx)
  const rows = end - start
  for (let i = 0; i < rows; i++) {
    const y = start + i,
      step = rear ? rows - i - 1 : i
    const edge = step === 0 ? 4 : step === 1 ? 2 : step < rows / 2 ? 0 : 1
    const w = half - edge
    band(ink, w, y)
    if (i === 0 || i === rows - 1) continue
    for (let x = 1 - w; x < w - 1; x++) {
      const ray = x + i
      let col = rear ? glass : tint
      if (ray < 4) col = rear ? tint : sky
      if (ray < 0 && ray > -4) col = rear ? sky : reflection
      if (ray === 2) col = sky
      if (ray > 10 && ray < 14) col = rear ? tint : sky
      if (i === 1 || i === rows - 2) col = glass
      box(col, x, y)
    }
  }
}

function cabinArt(ctx, car, spec, p) {
  const { box, pair, band } = brushes(ctx)
  const { type } = car
  const [front, top, bottom, rear] = spec.glass
  const van = type === 'van',
    roadster = type === 's2000'
  const fourDoors = type === 'gc8' || type === 'evo' || type === 'sedan'
  const width = van ? 13 : 12
  const pillar = fourDoors ? 31 : van ? 20 : type === 'civic' ? 33 : 34
  const end = van ? 24 : Math.min(47, bottom + 4)
  pair(ink, 9, front + 4, 3, end - front - 4)
  pair(glass, 10, front + 6, 2, end - front - 9)
  pair(tint, 11, front + 7, 1, 6)
  box(sky, -12, front + 8, 1, 4)
  pair(p.mid, 12, front + 5, 1, end - front - 5)
  box(p.shine, -13, front + 5, 1, end - front - 6)
  pair(ink, 12, front + 3, 5, 4)
  pair(ink, 17, front + 4, 1, 3)
  pair(type === 'hachi' ? carbon : p.mid, 13, front + 3, 4, 2)
  box(type === 'hachi' ? chrome : p.shine, -17, front + 3, 3)
  if (!roadster) {
    pair(ink, 9, pillar, 3, 2)
    pair(tint, 10, pillar + 2, 1, Math.max(0, end - pillar - 5))
    pair(p.shine, 12, pillar - 3, 1, 2)
  }
  if (fourDoors) {
    pair(p.low, 13, pillar, 1)
    pair(p.shine, 12, end - 5, 1, 2)
  }
  windscreen(ctx, front, top, width)
  if (roadster) {
    band(ink, 10, top - 1, 18)
    band(rubber, 9, top + 1, 15)
    // Open cockpit with a right-hand steering wheel, bolsters and roll hoops.
    box(ink, 2, top, 6, 5)
    box(chrome, 3, top + 1, 4, 2)
    box(rubber, 3, top + 1, 3)
    pair('#711c34', 2, top + 5, 6, 8)
    pair('#da303f', 2, top + 6, 1, 7)
    pair('#e94b52', 7, top + 6, 1, 6)
    pair(ink, 3, top + 10, 4, 5)
    pair('#b5283c', 3, top + 10, 4, 2)
    pair(chrome, 3, top + 15, 4)
    pair('#60606c', 2, top + 13, 1, 3)
    band(p.shade, 10, 48)
    return
  }
  const w = van ? 12 : 10
  band(p.low, w, top, bottom - top)
  band(p.mid, w - 1, top, bottom - top - 1)
  box(p.light, 1 - w, top, 2, bottom - top - 1)
  box(p.glint, 1 - w, top, 1, bottom - top - 1)
  box(p.shade, w - 2, top, 1, bottom - top - 1)
  band(p.light, w - 1, top)
  box(p.shine, 1 - w, top, w - 2)
  box(p.light, 3 - w, top + 1, 4)
  box(p.base, 1 - w, bottom - 2, 2 * w - 2)
  if (car.livery) raceCard(box, 0, Math.floor((top + bottom - 7) / 2))
  if (van) {
    for (let x = -9; x <= 9; x += 3) {
      box(p.shade, x, 23, 1, 27)
      box(p.light, x + 1, 23, 1, 27)
    }
    band(ink, 13, bottom, 5)
    pair(tint, 1, bottom + 1, 11, 2)
  } else {
    const wrap = type === 'supra' || type === 'rx7'
    windscreen(ctx, bottom, rear, wrap ? 12 : 11, true)
    if (type === 'hachi' || type === 'integra' || type === 'civic') {
      // Hatch wiper.
      box(ink, -5, rear - 3, 8)
      box(ink, 2, rear - 2, 3)
    }
    if (type === 'civic') {
      pair(p.deep, 9, top + 1, 1, bottom - top - 1)
      box(ink, -8, top, 1, 6)
      box(chrome, -8, top, 1, 2)
    } else if (type === 'hachi') {
      pair(ink, 8, bottom - 1, 2, 10)
      pair(p.light, 11, bottom + 1, 1, 12)
      pair(p.shade, 7, top, 1, bottom - top)
      box(p.shine, -7, top, 1, bottom - top)
    }
  }
}

function rearArt(ctx, car, spec, p) {
  const { box, pair, band } = brushes(ctx)
  const { type } = car
  const civic = type === 'civic',
    panda = type === 'hachi',
    van = type === 'van'
  const skyline = type === 'skyline',
    round = skyline || type === 'supra' || type === 'rx7'
  const y = spec.glass[3]
  if (!van) {
    band(p.shade, 10, y)
    band(p.light, 9, y + 1)
    box(p.shine, -9, y + 1, 5)
  }
  band(ink, 12, 58, 4)
  if (round) {
    for (const x of [5, 10]) {
      pair('#981535', x - 2, 58, 4, 4)
      pair(red, x - 2, 59, 4, 2)
      pair(red, x - 1, 58, 2, 4)
      pair('#ff9e78', x - 1, 59, 2)
    }
  } else if (civic) {
    band(p.mid, 6, 58, 4)
    pair('#a41935', 7, 55, 6, 6)
    pair(red, 8, 55, 5, 5)
    pair(white, 9, 57, 4, 2)
    pair('#ff5048', 8, 55, 4)
    band(red, 1, 57, 2)
    box(red, 4, 57, 2)
  } else {
    pair('#ad1835', 4, 58, 8, 3)
    pair(red, 4, 58, 7, 2)
    pair(amber, 10, 58, 2, 2)
    pair(white, 4, 60, 2)
    if (panda) {
      band('#69233a', 3, 58, 2)
      pair(ink, 8, 58, 1, 3)
    }
  }
  band(white, 3, 60, 2)
  box('#376254', -2, 61, 3)
  if (!van) {
    box(ink, -10, 62, 4, 2)
    box(chrome, -9, 62, 2)
    if (type === 's2000' || type === 'supra') box(chrome, 7, 62, 2)
  }
  if (panda || type === 'silvia') {
    band(ink, 12, 55, 2)
    band('#383345', 11, 55)
  }
  if (car.duck) {
    const y = civic ? 44 : 55
    band(ink, 14, y, 4)
    band(p.mid, 13, y, 3)
    band(p.shine, 12, y + 2)
    return
  }
  if (car.gtwing) {
    const y = civic ? 41 : 49
    pair(ink, 8, y, 2, 9)
    for (const i of [y, y + 5]) {
      band(ink, 18, i, 4)
      band(carbon, 17, i + 1, 2)
      band(chrome, 15, i + 1)
    }
    pair(ink, 15, y - 1, 3, 11)
    pair(p.mid, 16, y, 1, 7)
    return
  }
  if (
    civic ||
    skyline ||
    type === 'integra' ||
    type === 'gc8' ||
    type === 'evo' ||
    type === 'rx7' ||
    type === 'supra' ||
    car.wing
  ) {
    const wingY = civic ? 43 : 54
    const width = car.wing ? 16 : 13
    pair(ink, 9, wingY - 1, 2, 5)
    band(ink, width, wingY, 4)
    band(car.wing ? carbon : p.shade, width - 1, wingY + 1, 2)
    band(car.wing ? '#65627a' : p.light, width - 1, wingY + 1)
    box(car.wing ? chrome : p.glint, 1 - width, wingY + 1, 6)
    if (civic) band(red, 5, wingY + 3)
    if (car.wing) {
      pair(ink, 14, wingY - 2, 2, 7)
      pair(p.mid, 14, wingY - 1, 1, 3)
    }
  }
}

function planKit(ctx, spec, p) {
  const { pair, box, band } = brushes(ctx)
  const w = spec.w
  band(ink, w - 2, 0, 2)
  band(carbon, w - 3, 1)
  band(chrome, 7, 1)
  pair(ink, w - 2, 20, 3, 23)
  pair(p.shade, w - 2, 20, 2, 23)
  box(p.light, -w, 20, 1, 23)
  for (const start of [5, 41]) {
    for (let j = 0; j < 18; j++) {
      const y = start + j,
        outer = w + Math.min(3, Math.ceil(j / 2), Math.ceil((17 - j) / 2))
      pair(ink, w - 2, y, outer - w + 2)
      pair(p.mid, w - 2, y, outer - w + 1)
      box(p.shine, 1 - outer, y)
      box(p.shade, outer - 2, y)
      if (j === 6 || j === 12) pair(p.deep, w, y)
      if (start === 5 && (j === 8 || j === 10)) pair(ink, w - 2, y, 3)
    }
  }
}

const track = (car, spec) => (car.wide ? 17 : car.kit ? 16 : spec.w)
const tires = new Map()

// The front axle pivots independently of the cached body. Keep the strip
// along the outside of each tire readable even at driving zoom.
function frontTire(car) {
  const rim = car.wheel ? car.rim : '#9099af'
  const size = car.wheel ? car.wheelSize : 16
  const id = rim + size
  if (tires.has(id)) return tires.get(id)
  const img = makeCanvas(5, 14)
  const { box } = brushes(img.getContext('2d'))
  box(ink, 1, 0, 3, 14)
  box(ink, 0, 1, 5, 12)
  box(rubber, 1, 1, 3, 12)
  box(carbon, 1, 2, 1, 10)
  box(rim, 3, 7 - Math.floor((size - 7) / 2), 1, size - 7)
  box(chrome, 3, 5, 1, 2)
  tires.set(id, img)
  return img
}

function planArt(car, spec) {
  const id = key(car)
  if (overhead.has(id)) return overhead.get(id)
  const canvas = makeCanvas(38, 64),
    ctx = canvas.getContext('2d')
  ctx.translate(19, 0)
  const p = palette(car.color || '#fff8e9')
  shell(ctx, car.type, spec, p)
  if (car.kit) planKit(ctx, spec, p)
  hoodArt(ctx, car, spec, p)
  cabinArt(ctx, car, spec, p)
  rearArt(ctx, car, spec, p)
  const { pair, band } = brushes(ctx)
  if (car.type === 'hachi') {
    band(ink, 13, 1, 3)
    pair(amber, 8, 2, 4, 1)
    pair(ink, 6, 4, 7, 6)
    pair('#ffedba', 7, 4, 5, 3)
    pair(white, 7, 4, 4)
    pair(carbon, 7, 7, 5, 2)
    pair(ink, 13, 19, 2, 24)
    pair(chrome, 12, 23, 1, 16)
    pair(ink, 11, 18, 5, 2)
    band(ink, 11, 56, 2)
    pair(amber, 10, 59, 3)
  }
  if (car.lip) {
    band(carbon, spec.w, 0, 2)
    band(chrome, 10, 0)
    pair(ink, spec.w, 19, 1, 24)
    pair(p.base, spec.w - 1, 21, 1, 21)
  }
  if (car.wide) {
    pair(ink, 14, 9, 4, 45)
    pair(p.mid, 14, 11, 3, 41)
    for (const y of [6, 41]) {
      pair(ink, 13, y, 6, 16)
      pair(p.base, 13, y + 1, 5, 14)
      pair(p.shine, 17, y + 2, 1, 11)
      for (let i = 0; i < 3; i++) pair(ink, 14, y + 3 + i * 3, 3)
    }
  }
  if (car.wheel) {
    const x = track(car, spec)
    const h = car.wheelSize - 7
    pair(ink, x - 1, 43, 3, 14)
    pair(car.rim, x, 50 - Math.floor(h / 2), 1, h)
    pair(chrome, x, 48, 1, 2)
  }
  if (car.tofu) {
    const { box, pair } = brushes(ctx)
    pair(ink, 13, 21, 2, 24)
    pair('#fffdf3', 12, 25, 2, 16)
    for (let i = 26; i < 40; i += 3) pair(ink, 12, i, 1, 2)
    // A compact hand-pixelled 豆 stamp visible from overhead.
    box('#fffdf3', -6, 27, 12, 11)
    box('#aa3028', -5, 28, 10, 9)
    for (const [i, row] of [
      '1111111',
      '0000000',
      '0111110',
      '0100010',
      '0111110',
      '0100010',
      '1111111',
    ].entries())
      for (let j = 0; j < 7; j++) if (row[j] === '1') box('#fff6d9', j - 4, 29 + i)
  }
  overhead.set(id, canvas)
  return canvas
}

const beams = new Map()
function cone(color) {
  if (beams.has(color)) return beams.get(color)
  const canvas = makeCanvas(156, 224),
    ctx = canvas.getContext('2d')
  // The edges of the light fan soften with distance.
  for (let i = 0; i < 224; i++) {
    const w = 7 + i * 0.31,
      y = 223 - i
    const g = ctx.createLinearGradient(78 - w, y, 78 + w, y)
    g.addColorStop(0, color + '00')
    g.addColorStop(0.35, color)
    g.addColorStop(0.65, color)
    g.addColorStop(1, color + '00')
    ctx.fillStyle = g
    ctx.globalAlpha = 0.74 * (1 - i / 224) ** 1.55
    ctx.fillRect(0, y, 156, 1)
  }
  beams.set(color, canvas)
  return canvas
}

function lighting(ctx, car, night) {
  const { pair, band } = brushes(ctx)
  const on = car.lights ?? night > 0.3
  const panda = car.type === 'hachi'
  if (on) {
    const pop = panda || car.type === 'rx7'
    const x = pop ? 9 : 8
    const y = pop ? (panda ? 5 : 8) : car.type === 'supra' ? 5 : 3
    if (pop) {
      pair(ink, 6, y - 1, 6, 6)
      pair(panda ? '#fff2a9' : '#e9faff', 7, y, 4, 3)
      pair(white, 7, y, 4)
      pair(chrome, 7, y + 3, 4)
    }
    const color = panda ? '#ffefa2' : '#daffff'
    ctx.save()
    ctx.globalAlpha *= 0.38 + 0.62 * night
    ctx.imageSmoothingEnabled = true
    for (const offset of [-x, x]) {
      ctx.drawImage(cone(color), offset - 39, y - 112, 78, 112)
      glow(ctx, color, offset, y, 11)
    }
    ctx.restore()
  }
  if (on || car.brake) {
    const y = car.type === 'civic' ? 56 : 59
    if (car.brake) {
      pair('#ffb6a1', 6, y, 5, 1)
      if (car.type === 'civic') band('#ff573f', 5, 46)
    }
    for (const x of [-9, 9]) glow(ctx, '#ff193d', x, y, (car.brake ? 11 : 5) + night * 3)
  }
}

export function drawCar(ctx, car, t, night = 0, player = false) {
  const spec = shapes[car.type] || shapes.sedan
  const img = planArt(car, spec)
  const w = spec.w * 1.52,
    h = spec.h * 1.5
  ctx.save()
  ctx.imageSmoothingEnabled = false
  for (const shift of [1, 0.25]) {
    ctx.save()
    ctx.translate(car.x + shift * 6, car.y + shift * 9)
    ctx.rotate(car.a)
    ctx.fillStyle = shift === 1 ? '#1c142766' : '#100d1f98'
    ctx.beginPath()
    ctx.roundRect(-w, -h / 2, 2 * w, h, 9)
    ctx.fill()
    ctx.restore()
  }
  ctx.translate(car.x, car.y)
  ctx.rotate(car.a)
  ctx.save()
  ctx.scale(1.52, h / 64)
  ctx.translate(0, -32)
  if (car.glow) {
    ctx.save()
    ctx.scale(1, 1.9)
    glow(ctx, car.neon || '#1defcb', 0, 17, 30 + Math.sin(t * 3))
    glow(ctx, car.neon || '#1defcb', 0, 17, 22)
    ctx.restore()
  }
  ctx.drawImage(img, -19, 0)
  lighting(ctx, car, night)
  ctx.restore()
  if (car.steering != null || car.wheel) {
    const tire = frontTire(car)
    const halfTrack = (track(car, spec) - 0.5) * 1.52
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(side * halfTrack, (-19 * h) / 64)
      ctx.rotate(car.steering || 0)
      ctx.scale(side * 1.52, h / 64)
      ctx.drawImage(tire, -2.5, -7)
      if (player && car.steering) {
        ctx.globalAlpha *= Math.min(1, Math.abs(car.steering) * 9)
        ctx.fillStyle = '#8affd7'
        ctx.fillRect(-1.5, -6, 3, 2)
        ctx.fillRect(-0.75, -4, 1.5, 8)
      }
      ctx.restore()
    }
  }
  ctx.restore()
}
