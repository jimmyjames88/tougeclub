import { rand } from './city.js'
import { drawTree } from './nature.js'

const ink = '#252136',
  shadow = '#24193669',
  sun = '#fff6ce',
  steel = '#a6b8ba'
const palettes = {
  らーめん: ['#712332', '#cd3936', '#fe8262', '#ffdda4'],
  さくら酒店: ['#58253e', '#bc435e', '#ff997d', '#ffe4b5'],
  酒屋: ['#243048', '#354773', '#6484a7', '#ffe6b9'],
  喫茶店: ['#184343', '#187466', '#58ae8e', '#ffdb9f'],
  本屋: ['#5b373e', '#b26340', '#eaa063', '#ffe2ac'],
  自動車: ['#2c3251', '#346879', '#71b6ba', '#ffebc0'],
  コンビニ: ['#17525b', '#248985', '#59c4a1', '#ffffd9'],
  ストリート: ['#271930', '#342845', '#a76c9d', '#5afbd9'],
}

// Draw in local pixel coordinates. Seed only from the building position so
// detail across a tile boundary matches even when the tiles load separately.
export function building(c, b) {
  const w = Math.round(b.w),
    h = Math.round(b.h),
    cx = Math.round(w / 2)
  const seed = Math.floor(b.x + 197 * b.y),
    random = rand(seed)
  const tower = b.kind === 'high',
    tile = b.kind === 'tile' || b.kind === 'cottage',
    fashion = b.kind === 'fashion'
  const eave = Math.round(h * (tower ? 0.58 : tile ? 0.62 : 0.64))
  const [dark, color, light, paper] = palettes[b.name] || palettes['酒屋']
  c.save()
  c.translate(Math.round(b.x), Math.round(b.y))
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  function rect(x, y, width, height, col) {
    c.fillStyle = col
    c.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height))
  }
  function path(col, ...pts) {
    c.beginPath()
    c.moveTo(pts[0], pts[1])
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
    c.closePath()
    c.fillStyle = col
    c.fill()
  }
  function disk(x, y, r, col) {
    c.fillStyle = col
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    c.fill()
  }
  function text(s, x, y, font, col, width) {
    c.font = font
    c.fillStyle = col
    c.fillText(s, x, y, width)
  }
  function rim(x, y, width, height, edge, lit, fill) {
    rect(x, y, width, height, edge)
    rect(x + 2, y + 2, width - 4, height - 5, lit)
    rect(x + 4, y + 4, width - 6, height - 7, fill)
  }
  function flecks(x, y, width, height, n) {
    for (let i = 0; i < n; i++)
      rect(
        x + random() * width,
        y + random() * height,
        1 + random() * 4,
        1 + random() * 2,
        random() < 0.55 ? '#ffeda229' : '#211b3c24',
      )
  }
  function bush(x, y, size) {
    const kind = random() > 0.83 ? 'rock' : 'bush'
    for (let layer = 0; layer < 2; layer++)
      drawTree(c, x, y, size, seed + Math.floor(x + y), layer, kind)
  }
  function fan(x, y) {
    rect(x + 10, y + 12, 53, 52, shadow)
    rect(x, y + 11, 53, 44, ink)
    rect(x + 2, y + 10, 48, 43, '#56606b')
    for (let j = 7; j < 46; j += 5) rect(x + j, y + 46, 3, 6, '#303b50')
    rim(x, y, 53, 48, '#4d586b', '#faf1cf', '#acbbba')
    for (const i of [6, 45]) for (const j of [6, 40]) rect(x + i, y + j, 2, 2, '#667784')
    disk(x + 26, y + 23, 18, '#cfddd0')
    disk(x + 26, y + 24, 17, '#3b445b')
    disk(x + 26, y + 24, 14, '#6c7b86')
    for (let j = -12; j <= 12; j += 4) {
      const len = Math.floor(Math.sqrt(200 - j * j))
      rect(x + 26 - len, y + 24 + j, len * 2, 2, '#30384d')
    }
    disk(x + 26, y + 24, 5, '#283549')
    disk(x + 26, y + 23, 4, '#b8c5bc')
    rect(x + 24, y + 21, 4, 2, sun)
  }
  function duct(x, y, length, vertical) {
    c.save()
    c.translate(x, y)
    if (vertical) c.transform(0, 1, 1, 0, 0, 0)
    rect(6, 7, length, 13, shadow)
    rect(0, 0, length, 13, '#424358')
    rect(0, 2, length, 8, '#8a9baa')
    rect(0, 2, length, 3, '#eedbc0')
    for (let j = 4; j < length - 4; j += 31) {
      rect(j, -1, 5, 15, '#4d586d')
      rect(j + 1, 0, 3, 10, '#bfc9c6')
      rect(j + 1, 1, 3, 3, sun)
    }
    c.restore()
  }
  function panel(x, y, width, height) {
    rect(x + 7, y + 7, width, height, shadow)
    rim(x, y, width, height, '#2b3345', '#dae2da', '#253554')
    for (let j = 6; j < height - 7; j += 14) {
      rect(x + 6, y + j, width - 12, 12, '#3e6483')
      rect(x + 6, y + j, width - 12, 2, '#6d9aaf')
      for (let i = 22; i < width - 9; i += 21) rect(x + i, y + j, 2, 12, '#88afbe')
    }
    path(
      '#fdffdf33',
      x + 9,
      y + height - 6,
      x + height - 5,
      y + 5,
      x + height + 19,
      y + 5,
      x + 34,
      y + height - 6,
    )
  }
  function flatRoof() {
    const base = fashion ? '#57536a' : random() > 0.45 ? '#97a5af' : '#b1a69e'
    rim(0, 0, w, eave, ink, '#fde4ba', base)
    rect(9, 8, w - 16, 10, shadow)
    rect(8, 10, 12, eave - 17, shadow)
    for (let x = 31; x < w - 15; x += 44) {
      rect(x, 12, 2, eave - 20, '#2e2c462e')
      rect(x + 2, 13, 1, eave - 21, '#ffefcf44')
    }
    for (let y = 32; y < eave - 10; y += 42) rect(9, y, w - 17, 2, '#2e2c462e')
    flecks(11, 12, w - 27, eave - 24, w * 0.85)
    const y = eave - 44
    duct(52, 59, eave - 88, true)
    duct(52, y, w - 102, false)
    if (w > 248) {
      duct(64, 48, 64, false)
      fan(98, 27)
    }
    fan(31, 27)
    if (w > 350) {
      duct(w - 70, 98, eave - 129, true)
      if (random() < 0.63 || fashion) panel(w - 157, 27, 118, 68)
      else {
        rect(w - 137, 34, 114, 76, shadow)
        rim(w - 150, 28, 114, 76, '#49485d', '#cbcebf', '#6a7886')
        for (let x = w - 143; x < w - 50; x += 15) {
          rect(x, 73, 11, 23, '#33394b')
          rect(x, 73, 3, 23, steel)
        }
        rim(w - 151, 17, 116, 56, '#424152', '#e5e3d1', '#98a6b2')
        for (let j = 0; j < 5; j++) {
          rect(w - 115, 29 + 6 * j, 60, 4, '#495565')
          rect(w - 115, 29 + 6 * j, 60, 1, '#d0d6cc')
        }
        rect(w - 144, 26, 8, 4, '#e25653')
      }
    }
    if (!fashion && w > 325) {
      rect(159, 31, 31, 9, shadow)
      rect(155, 25, 32, 9, '#7b7982')
      rect(155, 26, 32, 3, sun)
      rect(181, 32, 4, 77, shadow)
      rect(169, 27, 4, 78, '#4c5167')
      rect(169, 27, 2, 78, '#c5cac2')
      for (let j = 0; j < 4; j++) {
        rect(159, 40 + j * 14, 24, 3, '#525970')
        rect(159, 40 + j * 14, 24, 1, sun)
      }
    }
    for (let x = 12; x < w - 10; x += 33) {
      rect(x, eave - 15, 3, 11, ink)
      rect(x + 1, eave - 15, 1, 11, sun)
    }
    rect(8, eave - 16, w - 15, 3, '#394157')
    rect(8, eave - 17, w - 15, 1, sun)
    rect(2, eave - 8, w - 4, 5, '#d3cbb9')
    rect(2, eave - 8, w - 4, 2, sun)
    if (fashion) {
      path('#f94881', cx - 77, 89, cx - 54, 89, cx - 77, 122, cx - 100, 122)
      path('#43f4cd', cx - 50, 89, cx - 27, 89, cx - 50, 122, cx - 73, 122)
      text('STREET', cx + 39, 109, '35px Racing', ink, 130)
      text('STREET', cx + 36, 106, '35px Racing', sun, 130)
    }
  }
  function glass(x, y, width, height, warm) {
    rect(x, y, width, height, ink)
    rect(x + 3, y + 4, width - 6, height - 8, warm ? '#f1a458' : '#325069')
    rect(x + 3, y + 6, width - 6, height * 0.48, warm ? '#ffe285' : '#507794')
    const l = x + 3,
      r = x + width - 3,
      m = Math.min(width - 6, height) * 0.6
    path(warm ? '#fffdd376' : '#aed6de66', l, y + 5, l + m, y + 5, l, y + m + 5)
    rect(l, y + height - 5, r - l, 2, warm ? '#ffa476' : '#90adbd')
    rect(l, y + 4, r - l, 3, '#231b3840')
    rect(x, y + height - 1, width, 2, '#b1b4b0')
  }
  function towerFace() {
    const step = 36,
      rows = Math.max(1, Math.floor((h - eave - 37) / step)),
      n = Math.floor((w - 14) / 36)
    const slot = (w - 16) / n
    rect(4, eave, w - 8, h - eave, ink)
    rect(7, eave, w - 14, h - eave - 6, '#5b6475')
    for (let j = 0; j < rows; j++) {
      const y = eave + 4 + j * step
      for (let i = 0; i < n; i++) {
        const x = 8 + i * slot
        glass(x, y, slot - 2, step - 7, random() < 0.23)
        rect(x, y + 1, 2, step - 1, '#c0c5c4')
        rect(x + slot / 2, y + 3, 2, step - 11, '#27364c')
      }
      rect(6, y + step - 7, w - 12, 4, '#87909a')
      rect(6, y + step - 7, w - 12, 1, '#ebe5c8')
    }
    const y = eave + rows * step + 5
    for (let i = 0; i < n; i++) glass(8 + i * slot, y + 2, slot - 3, h - y - 6, false)
    rim(cx - 39, y, 78, h - y, ink, '#9aa1a5', '#5f6a78')
    for (let j = 0; j < 2; j++) glass(cx - 29 + j * 29, y + 3, 28, h - y - 6, true)
    rect(cx - 45, y - 2, 90, 9, '#252536')
    rect(cx - 45, y - 4, 90, 5, '#fdedc3')
    rect(6, eave, w - 12, 10, shadow)
    const x = w - 74,
      t = b.name.length * 23 + 14,
      top = eave + 30 - t
    rect(x + 6, top + 11, 41, t, shadow)
    rim(x, top, 41, t, ink, paper, color)
    for (let i = 0; i < b.name.length; i++) {
      if (b.name[i] === 'ー') {
        rect(x + 20, top + 13 + i * 23, 4, 16, dark)
        rect(x + 18, top + 11 + i * 23, 3, 15, paper)
        continue
      }
      text(b.name[i], x + 22, top + 21 + i * 23, '800 21px Japan', dark, 30)
      text(b.name[i], x + 20, top + 19 + i * 23, '800 21px Japan', paper, 30)
    }
    rect(x + 10, top - 4, 21, 4, '#a4b0ad')
    rect(x + 10, top - 4, 8, 3, '#fb4b4e')
  }

  function tileRoof() {
    const sets = [
      ['#21263c', '#39435d', '#536583', '#849cb0', '#b1c3c0'],
      ['#263044', '#34485a', '#416379', '#6a98a0', '#9fc1bc'],
      ['#412c3f', '#634052', '#855765', '#b87a72', '#f9b28c'],
    ]
    const [deep, low, base, hi, glint] = sets[Math.floor(random() * sets.length)]
    const ridge = Math.round(eave * 0.45)
    rect(0, 0, w, eave, ink)
    rect(3, 3, w - 6, eave - 7, low)
    for (let x = 6; x < w - 12; x += 12) {
      rect(x, 4, 8, eave - 9, base)
      rect(x, 5, 2, eave - 10, hi)
      rect(x + 8, 5, 2, eave - 10, deep)
      for (let y = 7; y < eave - 12; y += 15) {
        if (random() < 0.4) rect(x + 2, y + 2, 5, 13, random() < 0.5 ? hi : low)
        rect(x, y + 1, 3, 3, glint)
        rect(x + 2, y + 1, 8, 2, low)
      }
      rect(x, eave - 9, 10, 7, deep)
      rect(x + 1, eave - 8, 7, 5, base)
      rect(x + 1, eave - 8, 5, 2, hi)
    }
    path('#efffcd25', 4, 4, w - 4, 4, w - ridge, ridge, ridge, ridge)
    path('#14163540', w - 4, 4, w - 4, eave - 4, w - ridge, ridge)
    path('#fbe6c526', 4, 4, ridge, ridge, 4, eave - 4)
    // Built-up hip and ridge caps.
    for (const side of [1, -1]) {
      const x0 = side === 1 ? 3 : w - 4
      for (const y0 of [3, eave - 5]) {
        for (let layer = 0; layer < 3; layer++)
          for (let i = 0; i < ridge; i++) {
            const x = x0 + side * i,
              y = y0 + ((ridge - y0) * i) / ridge
            if (!layer) rect(x - 4, y - 3, 9, 11, deep)
            if (layer === 1) rect(x - 3, y - 3, 7, 7, hi)
            if (layer === 2) rect(x - 2, y - 2, 4, 3, i % 13 > 2 ? glint : low)
          }
      }
    }
    rect(ridge - 7, ridge - 5, w - 2 * ridge + 14, 16, deep)
    rect(ridge - 7, ridge - 4, w - 2 * ridge + 14, 9, base)
    rect(ridge - 7, ridge - 4, w - 2 * ridge + 14, 4, hi)
    for (let i = ridge - 8; i < w - ridge + 8; i += 17) {
      rect(i, ridge - 5, 4, 12, deep)
      rect(i, ridge - 5, 3, 8, hi)
      rect(i, ridge - 5, 2, 3, glint)
    }
  }
  function houseFace() {
    const bottom = h - 28,
      y = eave + 4,
      height = bottom - y
    rect(8, eave, w - 16, h - eave - 3, '#9b9d69')
    rect(9, y, w - 18, height, ink)
    rect(13, y, w - 26, height - 3, '#74483b')
    for (let x = 15; x < w - 34; x += 29) {
      rect(x, y, 28, height - 12, '#48293a')
      rect(x + 3, y + 4, 21, height - 21, random() < 0.4 ? '#ffcb7e' : '#dcc29b')
      for (let i = 9; i <= 20; i += 8) rect(x + i, y + 4, 2, height - 21, '#a77955')
      for (let i = 9; i < height - 17; i += 10) rect(x + 3, y + i, 21, 2, '#90573c')
      rect(x + 3, bottom - 11, 21, 2, '#ca925f')
    }
    rect(cx - 29, y, 58, height, '#3f2834')
    for (let x = cx - 26; x < cx + 23; x += 5) {
      rect(x, y + 4, 3, height - 8, '#b7774d')
      rect(x, y + 4, 1, height - 8, '#f0b579')
    }
    rect(6, eave, w - 12, 15, shadow)
    rect(3, eave, w - 6, 5, '#3d2733')
    rect(18, bottom, w - 36, 9, '#6d4237')
    rect(19, bottom, w - 38, 3, '#db955d')
    for (let i = 0; i < 3; i++)
      rim(cx - 37 - i * 3, bottom + i * 8, 74 + i * 6, 10, '#62504c', '#f3d795', '#ae8e78')
    for (let x = 24; x < w - 15; x += 30)
      if (Math.abs(cx - x) > 59) bush(x, bottom + 11, 31 + random() * 28)
  }

  function shopRoof() {
    const top = Math.round(eave * 0.45)
    rim(0, 0, w, eave, ink, light, color)
    for (let x = 7; x < w - 9; x += 14) {
      const fade = random() < 0.55 ? '#12172c21' : '#ffdcad20'
      rect(x, 4, 11, eave - 11, fade)
      rect(x, 4, 3, eave - 10, '#19132f66')
      rect(x + 3, 4, 2, eave - 10, '#fff3c751')
      for (let y = 13; y < eave - 14; y += 40) {
        rect(x + 1, y, 2, 2, sun)
        if (random() < 0.3) rect(x + 5, y, 4, random() * 19, '#68333a33')
      }
    }
    rect(3, 4, w - 6, top, '#fff0cd41')
    rect(0, top, w, 14, dark)
    rect(0, top, w, 8, light)
    rect(0, top, w, 2, sun)
    for (let x = 16; x < w - 4; x += 42) {
      rect(x, top, 4, 10, dark)
      rect(x, top, 2, 8, light)
    }
    flecks(6, 7, w - 12, eave - 21, w)
    if (w >= 338) {
      if (random() < 0.6) panel(30, 20, 110, 54)
      else {
        duct(49, 35, w - 114, false)
        fan(w - 101, 17)
      }
    }
    rect(2, eave - 10, w - 4, 8, dark)
    rect(2, eave - 9, w - 4, 2, light)
  }
  function lantern(x, y) {
    rect(x - 2, y - 9, 4, 22, ink)
    rect(x - 9, y, 18, 37, ink)
    rect(x - 12, y + 4, 24, 30, '#802631')
    rect(x - 10, y + 5, 19, 26, '#e44739')
    for (let i = 7; i <= 30; i += 5) {
      rect(x - 11, y + i, 21, 2, '#ff8551')
      rect(x - 8, y + i, 5, 2, '#ffce75')
    }
    rect(x - 4, y + 37, 8, 4, '#7c2839')
  }
  function shirt(x, y, col) {
    path(
      ink,
      x - 20,
      y + 7,
      x - 7,
      y,
      x + 7,
      y,
      x + 20,
      y + 7,
      x + 16,
      y + 16,
      x + 12,
      y + 14,
      x + 12,
      y + 34,
      x - 12,
      y + 34,
      x - 12,
      y + 14,
      x - 16,
      y + 16,
    )
    path(
      col,
      x - 18,
      y + 8,
      x - 7,
      y + 2,
      x + 7,
      y + 2,
      x + 18,
      y + 8,
      x + 15,
      y + 13,
      x + 10,
      y + 11,
      x + 10,
      y + 32,
      x - 10,
      y + 32,
      x - 10,
      y + 11,
      x - 15,
      y + 13,
    )
    rect(x - 4, y + 1, 8, 4, ink)
    rect(x - 2, y + 12, 9, 3, ink)
    rect(x - 6, y + 16, 8, 3, ink)
    rect(x - 9, y + 9, 3, 21, '#43174444')
  }
  function shopFace() {
    const y = eave + 19,
      height = h - y - 8,
      n = Math.max(1, Math.floor((cx - 44) / 54)),
      width = (cx - 46) / n
    const auto = b.name === '自動車',
      cafe = b.name === '喫茶店' || b.name === 'らーめん'
    const books = b.name === '本屋'
    rect(5, eave, w - 10, h - eave, ink)
    rect(8, eave, w - 16, h - eave - 4, dark)
    for (let i = 0; i < n; i++)
      for (const x of [12 + i * width, w - 12 - (i + 1) * width]) {
        glass(x, y, width - 3, height, !fashion && !auto)
        if (fashion) {
          shirt(x + width / 2, y + 11, random() < 0.4 ? '#fd648d' : random() < 0.5 ? paper : sun)
          rect(x + 3, y + height - 14, width - 9, 3, paper)
        } else if (auto) {
          const u = Math.round(x + width / 2) - 2,
            v = y + height - 22
          disk(u, v, 16, ink)
          disk(u, v, 11, steel)
          disk(u, v, 9, '#323448')
          for (let k = 0; k < 7; k++) {
            const a = (k * 2 * Math.PI) / 7
            path(sun, u - 2, v, u + 2, v, u + 11 * Math.cos(a), v + 11 * Math.sin(a))
          }
          disk(u, v, 3, light)
          rect(x + 4, y + height - 6, width - 12, 2, '#e44536')
        } else if (cafe) {
          const u = x + width / 2,
            v = y + height - 40
          rect(u - 2, v - 15, 3, 22, ink)
          path('#ac4c36', u - 5, v, u + 5, v, u + 12, v + 10, u - 12, v + 10)
          rect(u - 9, v + 10, 18, 3, sun)
          rect(x + 3, v + 20, width - 9, 4, dark)
          rect(u - 2, v + 23, 4, 13, '#573148')
          rect(u - 8, v + 35, 16, 2, dark)
          rect(u - 6, v + 15, 10, 5, '#faf6d5')
        } else {
          for (let j = 0; j < 2; j++) {
            const shelf = y + height - 13 - j * 19
            rect(x + 3, shelf, width - 9, 4, '#673f3b')
            for (let k = 6; k < width - 10; k += 8) {
              const size = (books ? 9 : 5) + random() * 7
              rect(
                x + k,
                shelf - size,
                6,
                size,
                ['#c54935', '#387577', '#eee3b2', '#764439'][Math.floor(random() * 4)],
              )
              rect(x + k, shelf - size + 2, 5, 2, '#f8d68c')
            }
          }
          rect(x + width / 2 - 3, y, 4, height, '#562e34')
        }
        rect(x + 1, y - 2, width - 6, 3, sun)
      }
    rect(cx - 33, y, 66, height + 7, ink)
    for (let i = -1; i <= 0; i++) glass(cx + 28 * i, y + 3, 28, height, false)
    rect(cx - 7, y + height - 28, 3, 16, sun)
    rect(cx + 4, y + height - 28, 3, 16, sun)
    rect(7, eave + 9, w - 14, 27, shadow)
    if (auto || b.name === 'コンビニ') {
      rect(cx - 37, y + 6, 74, 6, paper)
      rect(cx - 37, y + 12, 74, 3, light)
    } else if (!fashion) {
      for (let i = 0; i < 4; i++) {
        rect(cx - 35 + i * 18, y, 16, 26, color)
        rect(cx - 34 + i * 18, y, 3, 24, light)
        disk(cx - 27 + i * 18, y + 13, 4, paper)
      }
      for (const x of [cx - 52, cx + 52]) lantern(x, y + 2)
    }
    // Signboard and backlit fascia.
    const sw = Math.min(w - 32, Math.max(155, b.name.length * 37 + 62))
    const edge = fashion ? '#ff4581' : paper
    rect(0, eave - 5, w, 24, ink)
    rect(2, eave - 4, w - 4, 18, edge)
    rect(2, eave, w - 4, 10, color)
    if (!fashion) for (let x = 11; x < w - 13; x += 24) rect(x, eave, 7, 10, paper)
    rect(cx - sw / 2 + 8, eave - 14, sw, 45, shadow)
    rim(cx - sw / 2, eave - 24, sw, 50, ink, edge, color)
    rect(cx - sw / 2 + 6, eave - 17, sw - 12, 35, fashion ? '#171832' : dark)
    for (const sign of [-1, 1]) {
      disk(cx + sign * (sw / 2 - 18), eave, 6, light)
      disk(cx + sign * (sw / 2 - 18), eave, 3, sun)
    }
    text(b.name, cx + 2, eave + 3, '800 25px Japan', fashion ? '#e73d88' : ink, sw - 57)
    text(b.name, cx, eave + 1, '800 25px Japan', paper, sw - 57)
  }

  function apartment() {
    flatRoof()
    rim(1, eave, w - 2, h - eave, ink, '#eedbc5', '#d0997c')
    for (let i = 0; i < 5; i++) {
      const x = 14 + i * 90
      rim(x, eave + 9, 80, 78, '#704451', '#f8d5b2', '#986261')
      glass(x + 6, eave + 13, 32, 58, i % 2 === 0)
      glass(x + 40, eave + 13, 32, 58, i % 2 === 0)
      rect(x, h - 14, 80, 9, ink)
      rect(x, h - 14, 80, 4, '#efd0a7')
      for (let j = 0; j < 78; j += 8) rect(x + j, h - 39, 3, 25, '#3f4052')
      rect(x - 1, h - 41, 80, 5, ink)
      rect(x - 1, h - 41, 80, 2, steel)
      if (i % 2) {
        rect(x + 38, h - 25, 36, 10, '#b45a43')
        bush(x + 55, h - 30, 34)
      }
    }
    rim(99, eave - 25, 274, 46, ink, '#ffd3bc', '#8b4256')
    text('SAKURA FLATS', cx, eave - 1, '28px Racing', '#ffedc5', 230)
    for (const x of [117, w - 117]) {
      disk(x, eave - 2, 7, '#ff98a9')
      disk(x, eave - 2, 3, sun)
    }
  }
  function tofuShop() {
    // Boxy parapet, shuttered upper window and a split canvas awning.
    const grout = '#b79575',
      cream = '#ffe5b8',
      red = '#812d36',
      frame = '#483840'
    rim(0, 0, w, h, ink, cream, grout)
    for (let y = 4; y < h - 8; y += 17) {
      rect(5, y, w - 10, 15, cream)
      rect(5, y, w - 10, 3, sun)
      rect(w - 43, y, 37, 15, '#d4b28c')
    }
    for (const x of [17, 346]) {
      rect(x, 13, 9, h - 20, grout)
      rect(x, 13, 4, h - 20, '#fff0bf')
    }
    // Cream cornice with a narrow oxblood trim.
    rect(-5, 6, w + 10, 66, shadow)
    rim(-8, 0, w + 12, 62, ink, sun, '#ffefc9')
    for (const y of [19, 38]) {
      rect(-5, y, w + 6, 3, '#ab866c')
      rect(-5, y + 3, w + 6, 2, '#d6bea2')
    }
    rect(-6, 55, w + 8, 6, red)
    rect(-9, 0, w + 16, 8, '#605564')
    rect(-9, 0, w + 16, 3, steel)
    rect(1, 62, w - 1, 8, shadow)
    for (const x of [99, 192, 364]) {
      const ww = x === 364 ? 40 : 94
      rim(x, 79, ww, 89, frame, steel, '#374354')
      for (let y = 86; y < 112; y += 5) rect(x + 5, y, ww - 10, 2, '#646371')
      glass(x + 4, 114, ww - 8, 49, false)
      rect(x - 3, 110, ww + 6, 7, '#736368')
      rect(x, 111, ww, 2, steel)
    }
    for (let x = 94; x < 292; x += 12) {
      rect(x, 133, 5, 39, frame)
      rect(x, 133, 2, 39, steel)
    }
    rect(87, 129, 213, 7, frame)
    rect(87, 129, 213, 2, steel)
    rim(290, 76, 54, 93, grout, sun, '#bc9270')
    // Glazed counter, brick base, entrance and stacked delivery trays.
    rect(5, 242, 350, 101, grout)
    for (let y = 295; y < 341; y += 11)
      for (let x = 13 - (y % 2) * 12; x < 184; x += 36) {
        rect(x, y, 34, 10, red)
        rect(x, y, 34, 2, '#b84540')
      }
    rim(14, 238, 176, 65, frame, sun, ink)
    for (const x of [20, 101]) glass(x, 242, 82, 53, true)
    rect(12, 299, 180, 7, sun)
    rim(111, 251, 55, 36, red, cream, '#ad3633')
    text('営業中', 138, 269, '14px Japan', sun, 50)
    rim(207, 241, 53, 52, frame, sun, '#d8c8a0')
    for (let i = 0; i < 4; i++) rect(213, 255 + i * 7, i === 0 ? 20 : 37, 3, '#8c694c')
    rim(270, 237, 84, 110, frame, red, '#564352')
    glass(277, 245, 70, 94, false)
    rect(280, 277, 65, 6, frame)
    disk(287, 293, 7, ink)
    disk(287, 291, 5, sun)
    rect(262, 342, 100, 7, '#907975')
    rim(365, 246, 46, 86, frame, cream, '#914738')
    for (let j = 371; j < 409; j += 9) rect(j, 253, 3, 70, '#522932')
    for (const [x, y] of [
      [15, 331],
      [63, 331],
      [367, 333],
      [367, 311],
    ]) {
      rim(x, y, 46, 23, '#5c3031', '#db895a', '#964733')
      rect(x - 1, y - 3, 46, 6, sun)
      rect(x + 16, y + 6, 14, 4, frame)
      rect(x, y + 20, 49, 5, shadow)
    }
    // Curved striped awning rendered in narrow pixel steps.
    rect(-4, 180, w - 18, 71, shadow)
    for (let j = 0; j <= 60; j++) {
      const shift = Math.round(Math.sqrt(j / 60) * 12)
      rect(-shift - 3, 165 + j, w - 13, 1, frame)
      rect(-shift, 165 + j, 85, 1, j < 8 ? '#ffe89b' : j > 53 ? '#e8a62b' : '#ffcd44')
      rect(85 - shift, 165 + j, w - 104, 1, j < 8 ? '#fffdf6' : j > 53 ? '#d8d9d5' : '#fff9e9')
      for (let x = 30; x < w - 27; x += 37) rect(x - shift, j + 165, 2, 1, '#8e765633')
    }
    rect(-15, 226, w - 13, 9, frame)
    rect(-13, 226, w - 17, 5, '#cebaaa')
    text('とうふ', 33, 183, '18px Japan', ink, 63)
    text('油あげ', 33, 207, '18px Japan', ink, 63)
    text('手づくりの店', 227, 179, '15px Japan', ink, 200)
    text('藤 原 豆 腐 店', 227, 206, '33px Japan', ink, 275)
    for (const x of [8, 360]) {
      rect(x, 236, 4, 17, ink)
      disk(x, 252, 10, frame)
      disk(x, 252, 6, '#ffdc8f')
      disk(x - 1, 250, 4, '#fff7ce')
    }
    flecks(3, 4, w - 6, 153, 130)
  }

  function dealer() {
    flatRoof()
    rim(0, eave, w, h - eave, ink, steel, '#264059')
    for (let i = 0; i < 10; i++) {
      const x = 10 + i * 46
      glass(x, eave + 18, 44, 70, false)
      rect(x + 4, eave + 23, 36, 4, '#adffff')
      rect(x + 4, h - 31, 36, 3, '#41bace')
    }
    rect(cx - 50, h - 78, 100, 78, ink)
    for (const x of [cx - 46, cx + 2]) {
      glass(x, h - 76, 44, 73, false)
      rect(x + 17, h - 39, 10, 4, sun)
    }
    rim(-4, eave - 46, w + 8, 66, ink, '#ccffff', '#182c50')
    rect(1, eave + 12, w - 2, 5, '#36e4ea')
    for (let x of [19, 39, 59, 401, 421, 441])
      path(
        x < 120 ? '#ff674e' : '#4cdeea',
        x,
        eave + 3,
        x + 18,
        eave - 33,
        x + 32,
        eave - 33,
        x + 14,
        eave + 3,
      )
    text('HIKARI', cx - 59, eave - 12, '44px Racing', sun, 164)
    text('AUTO', cx + 89, eave - 12, '44px Racing', '#6bfbfb', 117)
  }
  function attachedGarage() {
    // The cutaway bay opens onto the paved driveway.
    const x = 286
    rim(x, eave - 13, 134, 112, ink, '#fde2b5', '#84645e')
    rect(x + 7, eave, 120, 98, '#272235')
    for (let y = eave; y < eave + 41; y += 7) {
      rect(x + 7, y, 120, 5, '#747584')
      rect(x + 9, y, 116, 2, '#a9abba')
    }
    rect(x + 10, eave + 42, 114, 5, sun)
    rect(x + 12, eave + 54, 110, 44, '#433749')
    for (const u of [x + 3, x + 121]) {
      rect(u, h - 11, 10, 137, ink)
      rect(u + 1, h - 9, 5, 131, '#b39079')
      rect(u + 1, h + 55, 5, 21, sun)
    }
    rect(x + 13, h, 108, 122, shadow)
  }

  const dx = tower ? 47 : 31,
    dy = tower ? 51 : 35
  path(shadow, w - 4, 3, w + dx, dy, w + dx, h + dy, dx, h + dy, 4, h - 4, w - 4, h - 4)
  if (tile) {
    houseFace()
    tileRoof()
    if (b.kind === 'cottage') attachedGarage()
  } else if (b.kind === 'apartment') apartment()
  else if (b.kind === 'dealer') dealer()
  else if (b.kind === 'tofu') tofuShop()
  else if (tower) {
    flatRoof()
    towerFace()
  } else {
    if (fashion) flatRoof()
    else shopRoof()
    shopFace()
  }
  c.restore()
}
