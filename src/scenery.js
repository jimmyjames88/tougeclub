import {
  roads,
  decor,
  houses,
  plans,
  trees,
  lots,
  nearest,
  inBox,
  rand,
  clearOfRoads,
  sample,
} from './city.js'
import { drawTree, treeCrown } from './nature.js'
import { building } from './blocks.js'
const ink = '#252335',
  cream = '#ffefcc',
  shadow = '#21193565',
  ochre = '#ffc476',
  stripe = '#fff3dcdb'
const tileSize = 768,
  cache = new Map(),
  patterns = {}
let c
function rect(x, y, w, h, color) {
  c.fillStyle = color
  c.fillRect(Math.floor(x), Math.floor(y), Math.round(w), Math.round(h))
}
function round(x, y, w, h, r, color) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = color
  c.fill()
}
function poly(color, ...p) {
  c.beginPath()
  c.moveTo(p[0], p[1])
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
  c.closePath()
  c.fillStyle = color
  c.fill()
}
function line(color, w, ...p) {
  c.lineWidth = w
  c.strokeStyle = color
  c.beginPath()
  c.moveTo(p[0], p[1])
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
  c.stroke()
}
function dot(x, y, r, col) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = col
  c.fill()
}
function text(txt, x, y, size, col, font = 'Japan', w = 999) {
  c.font = size + 'px ' + font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = col
  c.fillText(txt, x, y, w)
}
function grassTile(name, color, colors) {
  const tmp = document.createElement('canvas')
  tmp.width = tmp.height = 256
  const old = c
  c = tmp.getContext('2d')
  const r = rand(317)
  rect(0, 0, 256, 256, color)
  for (let j = 0; j < 4750; j++)
    rect(r() * 256, r() * 256, r() * 3 + 1, r() * 2 + 1, colors[Math.floor(r() * colors.length)])
  if (name === 'road') for (let i = 0; i < 90; i++) rect(r() * 256, r() * 256, r() * 32, 4, '#9991a30a')
  if (name === 'water')
    for (let i = 0; i < 58; i++) {
      let x = r() * 253,
        y = r() * 255
      rect(x, y, 8 + r() * 30, 2, '#d3f7f341')
      rect(x + 10, y + 4, 13, 2, '#a9f3ed44')
    }
  c = old
  patterns[name] = c.createPattern(tmp, 'repeat')
}
// Keep rails and markers near their own road's edge, including on tight bends.
// At junctions the largest reflector also needs room for its 8 x 19 corner.
export function onShoulder(r, x, y) {
  const n = nearest(x, y)
  return n?.road === r && n.d >= r.w - 22 && clearOfRoads(x, y, 21, r)
}
function textures() {
  grassTile('grass', '#69904a', ['#303b2070', '#dae06856', '#8cad4243'])
  grassTile('water', '#258695', ['#1d586930', '#feecdd11'])
  grassTile('road', '#504f5d', ['#14112424', '#d5c9b81e', '#fff8cc11', '#13082316'])
  grassTile('lot', '#90888a', ['#fff3e526', '#50465740', '#d8a59b1a'])
  grassTile('walk', '#d5bca4', ['#89665240', '#ffeedf38', '#b28f731c'])
  for (const r of roads) {
    const p = new Path2D(),
      rails = [new Path2D(), new Path2D()],
      drawing = [false, false]
    for (let i = 0; i < r.points.length; i++) {
      const q = r.points[i],
        s = r.segments[Math.min(i, r.segments.length - 1)]
      p.lineTo(q.x, q.y)
      for (let j = 0; j < 2; j++) {
        const o = (j * 2 - 1) * (r.w - 12)
        const x = q.x + o * s.dy,
          y = q.y - o * s.dx
        const free = onShoulder(r, x, y)
        if (free && drawing[j]) rails[j].lineTo(x, y)
        else if (free) rails[j].moveTo(x, y)
        drawing[j] = free
      }
    }
    r.path = p
    r.rails = rails
  }
}
export function halo(x, y, r, color, opacity = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  c.save()
  c.globalAlpha = opacity
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
  c.restore()
}
function buildingShadow(x, y, w, h) {
  poly(
    shadow,
    x,
    y + h,
    x + w,
    y + h,
    x + w,
    y,
    x + w + 52,
    y + 43,
    x + w + 52,
    y + h + 43,
    x + 52,
    y + h + 43,
  )
}
function lantern(x, y) {
  rect(x - 8, y - 22, 16, 43, ink)
  round(x - 12, y - 17, 24, 34, 9, '#ab3026')
  round(x - 10, y - 16, 18, 31, 7, '#ff5636')
  rect(x - 7, y - 14, 5, 28, '#ffb856')
  for (let i = -12; i <= 12; i += 5) rect(x - 10, y + i, 20, 2, '#861f273e')
  halo(x, y, 42, '#ff71305c')
}
function tea({ x, y, w, h }) {
  buildingShadow(x, y, w, h)
  c.save()
  c.translate(x, y)
  rect(0, 0, w, h, ink)
  rect(2, 180, w - 4, 103, '#704338')
  rect(5, 187, w - 10, 79, '#b2764c')
  for (let j = 10; j < w - 26; j += 24) {
    rect(j, 196, 16, 76, '#7d4434')
    rect(j, 200, 3, 71, '#edb16c')
  }
  for (let a of [35, 200, 333]) {
    rect(a, 182, 121, 101, '#48262b')
    rect(a + 5, 192, 111, 76, '#f59b42')
    for (let i = 0; i < 7; i++) rect(a + 7 + i * 16, 198, 9, 62, '#ffcf70')
    for (let i = 0; i < 5; i++) rect(a + 1, 200 + i * 17, 117, 4, '#724032')
    rect(a + 59, 186, 5, 95, '#50303a')
    rect(a, 261, 119, 9, '#563133')
  }
  rect(-10, 0, w + 20, 170, '#261d30')
  rect(-7, 5, w + 14, 145, '#534e60')
  for (let k = 0; k < 14; k++) {
    const d = k * 11
    rect(-8, d, w + 17, 4, '#2c2738')
    rect(-8, d + 4, w + 17, 2, '#928899')
    for (let j = 0; j < w; j += 16) rect(j, d + 2, 4, 9, '#30283a')
  }
  rect(-10, 147, w + 20, 7, '#a78c7b')
  rect(-12, 156, w + 24, 7, ink)
  rect(-22, 0, w + 44, 12, ink)
  rect(-19, 1, w + 38, 4, '#afa3a0')
  for (let k = 0; k < 7; k++) {
    const a = 180 + k * 23
    rect(a, 191, 21, 38, '#822537')
    rect(a, 196, 20, 28, '#cd393e')
    rect(a + 3, 193, 4, 26, '#eb5a41')
    if (k % 2) dot(a + 10, 210, 6, '#f9d892')
  }
  rect(-14, 169, w + 28, 24, '#322233')
  rect(-10, 171, w + 20, 5, '#bb7956')
  for (let x = 0; x < w; x += 25) rect(x, 181, 7, 13, '#784633')
  c.save()
  c.translate(109, 4)
  rect(157, 112, 205, 68, '#291d29')
  rect(161, 115, 197, 59, '#a5623f')
  rect(166, 119, 187, 50, '#47232a')
  rect(171, 122, 177, 44, '#63302c')
  text('峠 茶 屋', 260, 143, 36, '#ffe3a7')
  c.restore()
  for (const a of [18, 141, 377, 475]) lantern(a, 215)
  rect(184, 276, 151, 8, '#a19186')
  rect(180, 284, 160, 7, '#d5b79a')
  for (const a of [24, 128, 357, 444]) {
    rect(a, 277, 26, 12, '#443035')
    rect(a, 276, 26, 6, '#a95742')
    drawTree(c, a + 13, 277, 38, a, 1, 'bush')
  }
  c.restore()
}
function garage({ x, y, w, h }) {
  buildingShadow(x, y, w, h)
  c.save()
  c.translate(x, y)
  c.scale(w / 544, 1)
  w = 544
  rect(0, 0, w, h, ink)
  rect(4, 4, w - 8, h - 8, '#aaadb2')
  rect(9, 7, w - 18, 211, '#798394')
  for (let i = 14; i < w - 22; i += 13) {
    rect(i, 10, 5, 211, '#9ba3ab')
    rect(i + 4, 11, 4, 210, '#57536a')
  }
  for (const j of [0, 105, 214]) {
    rect(1, j, w - 2, 10, ink)
    rect(2, j, w - 4, 5, '#d1c8bf')
  }
  for (const i of [75, 175, 368]) {
    rect(i + 12, 56, 76, 90, shadow)
    rect(i, 43, 77, 85, '#3c384f')
    rect(i + 3, 45, 70, 74, '#ced2c8')
    rect(i + 6, 49, 64, 65, '#b4afaf')
    dot(i + 38, 81, 28, '#4b4b62')
    dot(i + 38, 81, 19, '#686778')
    for (let j = -18; j <= 18; j += 6) rect(i + 38 + j, 61, 3, 40, '#a69693')
    dot(i + 38, 81, 6, '#514855')
  }
  rect(4, 232, w - 8, 164, '#676578')
  rect(4, 258, w - 8, 21, '#cf4844')
  rect(0, 226, w, 56, '#302d43')
  for (const x of [24, 213]) {
    rect(x, h - 122, 164, 120, ink)
    rect(x + 6, h - 115, 152, 108, '#393851')
    for (let j = 1; j <= 10; j++) {
      rect(x + 9, h - 112 + j * 9, 146, 6, '#737382')
      rect(x + 11, h - 109 + j * 9, 142, 3, '#8d8f97')
    }
    rect(x + 5, h - 112, 154, 6, '#ffdd89')
    for (let j = 0; j < 3; j++) {
      rect(x + 18 + j * 46, h - 85, 36, 20, ink)
      rect(x + 21 + j * 46, h - 82, 30, 14, '#63566a')
      rect(x + 22 + j * 46, h - 82, 26, 3, '#ffbd78')
    }
    for (const side of [0, 170]) {
      rect(x - 9 + side, h - 58, 10, 56, ink)
      for (let j = 0; j < 4; j++)
        poly(
          '#ffb935',
          x - 9 + side,
          h - 47 + j * 13,
          x + 1 + side,
          h - 54 + j * 13,
          x + 1 + side,
          h - 46 + j * 13,
          x - 9 + side,
          h - 39 + j * 13,
        )
    }
  }
  rect(410, 290, 106, 110, ink)
  rect(418, 298, 91, 53, '#5fb1b9')
  for (let x = 421; x < 508; x += 22) rect(x, 301, 16, 43, '#2f435f')
  rect(421, 304, 86, 6, '#a7e9eb')
  rect(454, 296, 9, 96, ink)
  rect(-9, 205, w + 18, 77, '#1f2033')
  rect(-5, 209, w + 10, 69, '#e9dbc6')
  rect(0, 214, w, 59, '#2d2d43')
  for (const x of [22, 40, 58, 76])
    poly(x < 58 ? '#ff4b4e' : '#fdaa43', x, 265, x + 18, 222, x + 29, 222, x + 12, 265)
  text('KAZE', 186, 241, 50, cream, 'Racing')
  text('MOTORS', 356, 243, 37, '#ff6749', 'Racing')
  text('整備', 483, 242, 26, '#ede2d5')
  for (let a = 0; a < 4; a++) {
    rect(25 + a * 153, 194, 35, 14, ink)
    rect(26 + a * 153, 202, 33, 5, '#fffaa0')
  }
  c.restore()
}
function prop({ x, y, kind }) {
  c.save()
  c.translate(x, y)
  if (kind === 'cross') {
    for (let i = 0; i < 4; i++) {
      for (let j = -111; j < 115; j += 22) rect(j, 135, 13, 49, stripe)
      rect(-110, 197, 109, 6, stripe)
      c.rotate(Math.PI / 2)
    }
  } else if (kind === 'expressSign') {
    rect(-10, -24, 21, 76, ink)
    rect(-6, -24, 12, 72, '#b1bac2')
    rect(-106, -77, 212, 98, ink)
    rect(-102, -73, 204, 90, '#f1f7e5')
    rect(-99, -70, 198, 84, '#107457')
    rect(-94, -64, 45, 27, '#ecffff')
    text('E1', -71, -50, 22, '#156548', 'Cond')
    text('首都高速', 20, -51, 22, '#fff')
    text('EXPRESSWAY', -7, -13, 23, '#fff', 'Cond')
    line('#fffffa', 5, 76, -6, 76, -30, 69, -23)
    line('#fffffa', 5, 76, -30, 83, -23)
  } else if (kind === 'park') {
    rect(-43, -66, 4, 135, '#eee3cbcb')
    rect(39, -66, 4, 135, '#eee3cbcb')
    rect(-43, 67, 86, 4, '#eee3cbcb')
    rect(-26, 49, 52, 11, '#4c4251')
    rect(-26, 48, 52, 6, cream)
  } else if (kind === 'cone') {
    rect(-11, 1, 23, 13, ink)
    rect(-9, 3, 19, 8, '#fe5d30')
    poly('#e94229', -7, 6, -3, -17, 3, -17, 7, 6)
    rect(-5, -5, 10, 5, cream)
  } else if (kind === 'vendor') {
    buildingShadow(-22, -38, 45, 72)
    rect(-23, -39, 46, 78, ink)
    rect(-20, -37, 40, 72, '#d32f41')
    rect(-18, -35, 4, 64, '#ff5340')
    rect(-17, -32, 34, 31, cream)
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 2; j++)
        rect(-14 + i * 6, -29 + 14 * j, 4, 10, ['#ea5259', '#477faa', '#f1aa44'][(i + j) % 3])
    rect(7, 5, 10, 9, ink)
    rect(-14, 20, 27, 9, ink)
    rect(-11, 21, 20, 3, '#67657d')
  } else if (kind === 'sign') {
    rect(-6, -90, 12, 100, ink)
    rect(-3, -90, 5, 91, '#878087')
    rect(-21, -123, 42, 108, ink)
    rect(-18, -120, 36, 101, '#cb393a')
    ;[...'営業中'].forEach((s, i) => text(s, 0, -103 + i * 30, 24, cream))
  } else if (kind === 'blue') {
    c.scale(0.9, 0.9)
    rect(-6, -55, 12, 65, ink)
    rect(-3, -55, 4, 63, '#af9fa4')
    rect(-88, -125, 178, 87, ink)
    rect(-86, -122, 173, 79, cream)
    rect(-83, -119, 167, 73, '#285da6')
    text('↑　赤根峠', 0, -101, 19, '#fff')
    text('AKANE PASS', 15, -84, 12, '#ffeac7', 'Cond')
    text('光市　→', 0, -62, 17, '#fff')
  } else if (kind === 'bench') {
    rect(-39, -10, 84, 38, shadow)
    rect(-45, -13, 83, 31, ink)
    for (let i = 0; i < 3; i++) rect(-43, -11 + i * 9, 79, 7, '#ca8359')
  } else if (kind === 'pole') {
    line(shadow, 6, 0, 0, 95, 52)
    rect(-6, -137, 13, 144, ink)
    rect(-4, -136, 6, 137, '#92878c')
    for (let j = 0; j < 2; j++) {
      rect(-34, -122 + j * 25, 68, 7, ink)
      for (let k = -27; k <= 27; k += 18) rect(k - 4, -128 + j * 25, 7, 9, '#d4cbc2')
    }
    for (let i = 0; i < 3; i++) rect(-4, -20 + i * 8, 9, 4, '#ffcf4a')
  } else if (kind === 'torii') {
    for (const a of [-110, 110]) {
      rect(a - 9, -97, 18, 110, ink)
      rect(a - 7, -95, 14, 86, '#dc3836')
    }
    rect(-154, -110, 308, 15, ink)
    rect(-148, -98, 296, 12, '#fa4f32')
    rect(-135, -74, 270, 10, '#e6442c')
    rect(-14, -91, 28, 30, ink)
    text('山', 0, -78, 18, ochre)
  }
  c.restore()
}

function stroke(p, width, color, dash = []) {
  c.setLineDash(dash)
  c.strokeStyle = color
  c.lineWidth = width
  c.lineJoin = 'round'
  c.stroke(p)
  c.setLineDash([])
}
function roadsIn(l, t) {
  const relevant = roads.filter(
    (r) => r.r > l - 230 && r.l < l + tileSize + 230 && r.b > t - 230 && r.t < t + tileSize + 230,
  )
  c.lineCap = 'round'
  for (const r of relevant) {
    const town = ['town', 'urban'].includes(r.kind),
      wide = r.kind === 'express'
    stroke(r.path, r.w * 2 + (wide ? 94 : town ? 140 : 48), wide ? ink : '#5c515c')
    stroke(r.path, r.w * 2 + (wide ? 60 : town ? 133 : 43), town ? patterns.walk : '#908384')
    stroke(r.path, r.w * 2 + 14, cream)
  }
  for (const lot of lots)
    if (inBox(lot, l + 384, t + 384, 405)) {
      rect(lot.x - 6, lot.y - 6, lot.w + 12, lot.h + 12, '#594f59')
      rect(lot.x - 4, lot.y - 4, lot.w + 8, lot.h + 8, '#f5e3ba')
      rect(lot.x, lot.y, lot.w, lot.h, patterns.lot)
      for (let a = lot.x + 36; a < lot.r; a += 74) rect(a, lot.y, 2, lot.h, '#24203818')
      for (let b = lot.y + 27; b < lot.b; b += 78) rect(lot.x, b, lot.w, 2, '#371f3b18')
    }
  for (const r of relevant) {
    stroke(r.path, r.w * 2 + 5, '#342f45')
    stroke(r.path, r.w * 2, patterns.road)
  }
  for (const r of relevant) {
    const wide = r.kind === 'express',
      pass = r.kind === 'pass'
    c.lineCap = 'butt'
    // Soft, worn tire lines either side of the center.
    for (let i = 0; i < 2; i++) {
      const edge = r.rails[i]
      stroke(edge, 18, '#2a293838')
      stroke(edge, 4, '#fff3dccc')
    }
    if (wide) {
      stroke(r.path, 203, '#ddd6bbbd', [34, 48])
      stroke(r.path, 194, patterns.road)
      stroke(r.path, 16, '#282635')
      stroke(r.path, 9, '#b9adb0')
      stroke(r.path, 2, cream)
    } else {
      stroke(r.path, 9, '#473740')
      stroke(r.path, 5, '#f5a738')
    }
    for (let d = 90; d < r.len - 90; d += wide ? 80 : 50) {
      const q = sample(r, d)
      if (q.x < l - 320 || q.y < t - 330 || q.x > l + tileSize + 320 || q.y > t + tileSize + 320)
        continue
      c.save()
      c.translate(q.x, q.y)
      c.rotate(q.a)
      for (const side of [-1, 1]) {
        const x = side * (r.w + 5)
        if (!onShoulder(r, q.x + x * Math.cos(q.a), q.y + x * Math.sin(q.a))) continue
        if (wide || pass || r.kind === 'coast') {
          rect(x - 4, -18, 8, 37, ink)
          rect(x - 2, -17, 4, 35, '#c4c6cd')
          rect(x - 4, -15, 8, 5, '#ff9951')
          if (pass && d % 250 === 90) {
            rect(x - 8, -19, 16, 16, ink)
            rect(x - 6, -17, 12, 12, '#ffc438')
            rect(x - 3, -16, 6, 6, '#ff6335')
          }
        } else {
          if (d % 200 === 90) {
            rect(x - 2, -15, 8, 23, ink)
            for (let h = 0; h < 5; h++) rect(x, -14 + h * 5, 5, 2, '#978989')
          }
        }
      }
      if (!wide) rect(-2, -3, 4, 7, '#ffdf7f')
      if ((d - 90) % (wide ? 960 : 700) === (wide ? 320 : 300) && !pass) {
        for (let i = 0; i < 2; i++) {
          c.rotate(PI)
          poly(
            '#eee4d19c',
            -65,
            24,
            -55,
            24,
            -55,
            -3,
            -46,
            5,
            -46,
            -6,
            -60,
            -26,
            -74,
            -6,
            -74,
            5,
            -65,
            -3,
          )
        }
      }
      c.restore()
    }
  }
  // Uninterrupted junctions over the painted shoulders.
  for (const r of relevant) {
    for (const q of [r.points[0], r.points.at(-1)]) dot(q.x, q.y, r.w + 7, patterns.road)
  }
  for (let a = 0; a < 2; a++) {
    const x = a ? 60 : -60,
      y = a ? 320 : -155
    c.save()
    c.translate(x, y)
    if (a) c.rotate(PI)
    c.scale(1, 1.5)
    text('40', 0, 0, 37, '#f8ae41', 'Cond')
    c.restore()
  }
  for (let x of [-126, 126]) {
    const d = Math.sign(x)
    // Leave the apartment's street space and its approach unobstructed.
    const end = x < 0 ? 585 : 978
    rect(x + d * 31 - 12, -432, 24, end + 432, '#efd3b3')
    for (let i = -424; i < end; i += 32) rect(x + d * 31 - 12, i, 24, 2, '#876e6b64')
    for (let i = -410; i < end - 11; i += 72) {
      if (i > 100 && i < 454) continue
      rect(x + d * 33 - 7, i, 16, 12, '#594357')
      rect(x + d * 33 - 5, i - 8, 11, 13, '#eb8357')
      rect(x + d * 33 - 4, i - 6, 9, 4, cream)
    }
  }
}
const PI = Math.PI
// Lighting runs every frame. Resolve the static lamp positions just once.
const streetlights = roads.flatMap((r) => {
  const list = []
  for (let d = 160; d < r.len; d += 390) {
    const q = sample(r, d, r.w - 4)
    if (onShoulder(r, q.x, q.y))
      list.push({ ...q, color: r.kind === 'express' ? '#ffa26080' : '#ffda8c45' })
  }
  return list
})
export const signs = ['north', 'bayshore', 'south'].flatMap((id) => {
  const r = plans[id],
    list = []
  for (let d = 1090; d < r.len - 400; d += 2290) {
    const p = sample(r, d, r.w + 148)
    if (clearOfRoads(p.x, p.y, 135)) list.push({ ...p, a: 0, kind: 'expressSign' })
  }
  return list
})
export function treeForCell(i, j) {
  const f = rand(Math.imul(i, 631273) + Math.imul(j, 71881))
  const x = i * 99 + f() * 61,
    y = j * 95 + f() * 70
  if ((x > 4910 && y > 55) || (x > -2550 && y > 3985)) return null
  if (houses.some((p) => inBox(p, x, y, 14))) return null
  const n = nearest(x, y)
  if (n && n.d < n.w + (n.road.kind === 'town' ? 85 : 63)) return null
  const pass = x < -2000 || y < -1330
  if (f() < (pass ? 0.075 : 0.31)) return null
  const kinds = pass
    ? ['pine', 'cedar', 'maple', 'green', 'maple', 'rock', 'pine', 'bush']
    : ['green', 'bush', 'sakura', 'green', 'bush']
  const kind = kinds[Math.floor(f() * kinds.length)]
  const size = kind === 'bush' ? 65 : kind === 'rock' ? 78 : 110 + f() * 72
  const tree = { x, y, kind, size, seed: Math.floor(f() * 1000) }
  const crown = treeCrown(tree)
  if (lots.some((p) => inBox(p, crown.x, crown.y, crown.r))) return null
  return clearOfRoads(crown.x, crown.y, crown.r + 2) ? tree : null
}
function tile(l, t) {
  const tag = l + ',' + t
  if (cache.has(tag)) {
    const a = cache.get(tag)
    cache.delete(tag)
    cache.set(tag, a)
    return a
  }
  const cv = document.createElement('canvas')
  cv.height = cv.width = tileSize
  c = cv.getContext('2d')
  if (!patterns.grass) textures()
  c.translate(-l, -t)
  const r = rand(l * 3567 + t * 876 + 517)
  const nearby = (p, pad) =>
    p.x >= l - pad && p.y >= t - pad && p.x <= l + tileSize + pad && p.y <= t + tileSize + pad
  rect(l, t, tileSize, tileSize, patterns.grass)
  if (l + tileSize > 4920 || t + tileSize > 3980) {
    rect(4920, 52, 6000, 9500, patterns.water)
    rect(-2550, 3980, 12700, 6000, patterns.water)
    rect(4919, 52, 15, 3928, '#d2bfaa')
    rect(-2550, 3980, 7485, 15, '#d2bfaa')
  }
  roadsIn(l, t)
  for (const q of houses)
    if (nearby(q, 800)) {
      c.save()
      if (q.kind === 'tea') tea(q)
      else if (q.kind === 'garage') garage(q)
      else building(c, q)
      c.restore()
    }
  for (const p of decor) if (nearby(p, 245)) prop(p)
  for (const p of signs) if (nearby(p, 245)) prop(p)
  const forest = trees.filter((p) => nearby(p, 330))
  // Adjacent tile borders use the same seeds for each patch of vegetation.
  for (let i = Math.floor((l - 252) / 99); i < (l + tileSize + 252) / 99; i++)
    for (let j = Math.floor((t - 252) / 95); j < (t + tileSize + 252) / 95; j++) {
      const tree = treeForCell(i, j)
      if (tree) forest.push(tree)
    }
  forest.sort((a, b) => a.y - b.y)
  for (let phase = 0; phase <= 1; phase++)
    for (const q of forest) {
      drawTree(c, q.x, q.y, q.size, q.seed, phase, q.kind)
    }
  for (let i = 0; i < 1150; i++) {
    const x = l + r() * tileSize,
      y = t + r() * tileSize
    if (x < -860 || x > 870 || y < -435 || y > 850 || houses.some((p) => inBox(p, x, y))) continue
    if (Math.abs(x) < 95 && r() > 0.2) continue
    rect(x, y, r() * 4 + 2, r() * 2 + 1, r() > 0.5 ? '#ffbdc1a6' : '#ffe0d5a5')
  }
  cache.set(tag, cv)
  if (cache.size > 28) cache.delete(cache.keys().next().value)
  return cv
}
export function ground(ctx, x, y, w, h) {
  const a = Math.floor(x / tileSize),
    b = Math.floor(y / tileSize)
  for (let i = a; i * tileSize <= x + w; i++)
    for (let j = b; j * tileSize <= y + h; j++)
      ctx.drawImage(tile(i * tileSize, j * tileSize), i * tileSize, j * tileSize)
}
function neon(b, night) {
  const x = Math.round(b.x),
    y = Math.round(b.y),
    w = Math.round(b.w),
    h = Math.round(b.h)
  const tint = ['#1cf9ff', '#ff3b85', '#fe704b', '#af79ff'][Math.abs(Math.round(x * 13 + y * 47)) % 4]
  const face = y + Math.round(h * 0.58)
  c.save()
  c.globalAlpha = night
  if (b.kind === 'high') {
    const n = Math.floor((w - 14) / 36),
      step = (w - 16) / n
    // Window reflections are aligned with the pixel mullions on each floor.
    for (let j = 0; j < Math.floor((h * 0.42 - 37) / 36); j++) {
      for (let i = 0; i < n; i++) {
        if ((i * 71 + j * 17 + x + y) % 5 < 2) continue
        const sx = x + 11 + i * step,
          sy = face + 8 + j * 36
        const color = (i + j) % 2 ? '#81e4ff80' : '#ffd96c91'
        rect(sx, sy, step * 0.43 - 3, 20, color)
        rect(sx + step * 0.5, sy, step * 0.43 - 3, 20, color)
      }
    }
    const px = x + w - 74,
      ph = b.name.length * 23 + 14,
      py = face + 30 - ph
    rect(x + 5, face, w - 10, 4, tint)
    rect(x + 8, face + 6, w - 16, 1, '#f7eeff')
    rect(px, py, 41, ph, tint + '82')
    rect(px + 4, py, 33, 2, '#fff')
    rect(px, py, 2, ph, tint)
    rect(px + 39, py, 2, ph, tint)
    for (let i = 0; i < b.name.length; i++)
      if (b.name[i] !== 'ー') text(b.name[i], px + 20, py + 19 + i * 23, 21, '#ffffff')
    halo(px + 20, py + ph * 0.54, 102, tint + 'b5', night)
  } else {
    rect(x + 8, y + h - 9, w - 16, 4, tint)
  }
  halo(x + w * 0.49, y + h - 18, 174, tint + '77', night)
  c.restore()
}
export function lighting(ctx, g, x, y, w, h) {
  c = ctx
  if (g.sunset) rect(x, y, w + 2, h + 2, 'rgba(255,119,45,' + g.sunset * 0.106 + ')')
  if (g.night) rect(x, y, w + 2, h + 2, 'rgba(12,16,60,' + g.night * 0.61 + ')')
  const visible = (p, d) => p.x >= x - d && p.y >= y - d && p.x <= x + w + d && p.y <= y + h + d
  const glow = g.night + 0.45 * g.sunset
  if (glow) {
    c.save()
    c.globalCompositeOperation = 'screen'
    for (const b of houses)
      if (visible(b, 900)) {
        for (let i = 40; i < b.w; i += 100)
          halo(
            b.x + i,
            b.b - 40,
            128,
            b.kind === 'garage' || b.kind === 'high' ? '#449efdb0' : '#ff894a95',
            glow,
          )
        if (g.night && (b.x > 1840 || b.kind === 'high')) neon(b, g.night)
        if (b.kind === 'tofu') halo(b.x + 212, b.y + 197, 260, '#ffd583bd', glow)
        if (b.kind === 'dealer') halo(b.x + b.w / 2, b.b - 107, 210, '#45f3ff9e', glow)
        if (b.kind === 'garage') {
          halo(b.x + b.w / 2, b.b - 148, 178, '#ff4a3377', glow)
        }
      }
    for (const p of signs) if (visible(p, 250)) halo(p.x, p.y - 34, 156, '#40ffbc89', glow)
    for (const p of decor)
      if (visible(p, 200)) {
        if (p.kind === 'pole') halo(p.x, p.y - 68, 183, '#ffb06cb4', glow)
        if (p.kind === 'vendor') halo(p.x, p.y, 71, '#82eaffd9', glow)
      }
    for (const q of streetlights)
      if (visible(q, 204)) {
        halo(q.x, q.y, 142, q.color, glow)
        dot(q.x, q.y, 4, ochre)
      }
    c.restore()
  }
}
export function petals(ctx, g, x, y, w, h) {
  if (x > 950 || y > 1150 || x + w < -1150 || y + h < -505) return
  c = ctx
  const f = rand(117)
  for (let i = 0; i < 122; i++) {
    const a = -1120 + ((g.t * (18 + f() * 19) + 2100 * f()) % 2100)
    const b = -520 + ((g.t * (35 + f() * 24) + 1730 * f()) % 1730) + 10 * Math.sin(g.t * 3 + i)
    c.save()
    c.translate(a, b)
    c.rotate(g.t * 2 + i)
    rect(-2, -1, 3 + 3 * absSin(i + g.t), 3, i % 3 === 0 ? '#ff9cae' : '#ffe0e3')
    c.restore()
  }
}
function absSin(t) {
  return Math.abs(Math.sin(t))
}
