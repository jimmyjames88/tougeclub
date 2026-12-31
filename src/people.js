// Wardrobe indices are part of the saved character data.
export const options = {
  skin: ['Peach', 'Apricot', 'Caramel', 'Cocoa', 'Umber'],
  hair: ['Tousled', 'Hime bob', 'Undercut', 'High pony', 'Wolf cut', 'Double buns'],
  dye: ['Midnight', 'Chestnut', 'Golden', 'Sakura', 'Lagoon', 'Silver'],
  top: [
    'Red varsity',
    'Mint hoodie',
    'Rider jacket',
    'Summer yukata',
    'Sailor shirt',
    'Sunset puffer',
    'Graphic tee',
    'Plum bomber',
  ],
  pants: ['Indigo jeans', 'Sand chinos', 'Olive cargos', 'Black denim', 'Pleated skirt'],
  shoes: ['White sneakers', 'Red high tops', 'Black boots', 'Aqua runners', 'Berry trainers'],
  head: ['None', 'Ball cap', 'Beanie', 'Headphones', 'Cat ears', 'Kitsune'],
  face: ['None', 'Ruby frames', 'Shades', 'Round glasses', 'Black mask'],
  bag: ['None', 'Tan satchel', 'Blue backpack', 'Pink sling'],
}

const ink = '#1c162a',
  white = '#fff7eb',
  gold = '#ffcb50',
  red = '#ee354b',
  navy = '#343259'
const tones = [
  ['#a44554', '#e78078', '#ffbb97', '#ffdbb0', '#ffeed0'],
  ['#8e394c', '#ce6157', '#f29a6b', '#ffc28e', '#ffe1b6'],
  ['#773442', '#ad5146', '#d87c52', '#f0a569', '#ffd098'],
  ['#5d283a', '#923d39', '#b56040', '#d58251', '#f7a46d'],
  ['#462335', '#642c35', '#8e443d', '#b36250', '#da8562'],
]
const colors = [
  ['#211c34', '#30294a', '#433e65', '#686891', '#9394bc'],
  ['#4b2232', '#78373a', '#ab5044', '#dc7951', '#ffb56c'],
  ['#943f37', '#ce6c3b', '#f69f43', '#ffce65', '#ffefae'],
  ['#882b58', '#c84972', '#ed6b8b', '#ff95aa', '#ffd3c7'],
  ['#093853', '#115678', '#158d9a', '#42c7bc', '#aeffdd'],
  ['#4a436e', '#77779f', '#a5b0cc', '#e0e3f1', '#fffefa'],
]
const tops = [
  ['#801d3c', '#be233d', '#f13944', '#ff7c5d'],
  ['#14636a', '#269694', '#45d3b4', '#b6ffca'],
  ['#232037', '#35334b', '#4c4b66', '#84829d'],
  ['#342c62', '#55449c', '#8466d7', '#b6a4ff'],
  ['#7b84a7', '#afb9d0', '#ebf2fc', '#ffffff'],
  ['#9c3731', '#dd5d2d', '#ff9537', '#ffdb68'],
  ['#175375', '#237f99', '#3cb2c5', '#9bf6de'],
  ['#5b225d', '#88378a', '#ce57aa', '#ff88c5'],
]
const pants = [
  ['#1d2040', '#30345a', '#4c568a', '#7988af'],
  ['#77504d', '#a57254', '#dca96f', '#ffe1a3'],
  ['#303341', '#55573f', '#7e824e', '#b2a769'],
  ['#201c2c', '#343043', '#454157', '#68647b'],
  ['#342345', '#603259', '#963e65', '#ec6790'],
]
const shoes = [
  ['#aca0b3', white],
  ['#a7233c', red],
  ['#242136', '#474860'],
  ['#137881', '#32efc2'],
  ['#9b325c', '#f66292'],
]
const bags = [
  null,
  ['#673342', '#c47539', '#ffb259'],
  ['#222551', '#3361a3', '#4da2db'],
  ['#722644', '#dd3871', '#ff8a99'],
]
const cream = ['#806277', '#b6abc1', '#e7d6c3', white]
const keys = Object.keys(options)
function style(look = {}) {
  const s = {}
  for (const key of keys) s[key] = look[key] || 0
  s.key = keys.map((k) => s[k]).join('')
  s.skinTone = tones[s.skin]
  s.color = colors[s.dye]
  s.jacket = tops[s.top]
  return s
}

function sheet(w, h = w) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

// Rasterize each shape one row at a time, including diagonal fabric folds.
// All artwork uses integer cells so it stays crisp when enlarged.
function brushes(c) {
  function rect(col, x, y, w = 1, h = 1) {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  function poly(col, ...xy) {
    const ys = xy.filter((_, i) => i % 2)
    const bottom = Math.max(...ys)
    c.fillStyle = col
    for (let y = Math.min(...ys); y < bottom; y++) {
      const cuts = []
      for (let i = 0, j = xy.length - 2; i < xy.length; j = i, i += 2) {
        const y0 = xy[j + 1],
          y1 = xy[i + 1]
        if (y0 <= y === y1 <= y) continue
        cuts.push(Math.round(xy[j] + ((xy[i] - xy[j]) * (y + 0.5 - y0)) / (y1 - y0)))
      }
      cuts.sort((a, b) => a - b)
      for (let i = 0; i < cuts.length; i += 2) c.fillRect(cuts[i], y, cuts[i + 1] - cuts[i], 1)
    }
  }
  function pair(fn) {
    fn(false)
    c.save()
    c.translate(64, 0)
    c.scale(-1, 1)
    fn(true)
    c.restore()
  }
  return { rect, poly, pair }
}

function outlined(canvas, width = 1) {
  const copy = sheet(canvas.width, canvas.height)
  const c = copy.getContext('2d')
  for (let k = 1; k <= width; k++) {
    c.drawImage(canvas, -k, 0)
    c.drawImage(canvas, k, 0)
    c.drawImage(canvas, 0, -k)
    c.drawImage(canvas, 0, k)
  }
  c.globalCompositeOperation = 'source-in'
  c.fillStyle = ink
  c.fillRect(0, 0, copy.width, copy.height)
  c.globalCompositeOperation = 'source-over'
  c.drawImage(canvas, 0, 0)
  return copy
}

function rearHair(c, s, side) {
  const { poly, rect, pair } = brushes(c)
  const [deep, shade, mid, light, shine] = s.color
  poly(deep, 9, 24, 15, 12, 45, 10, 54, 20, 55, 39, 47, 48, 37, 50, 23, 49, 10, 43)
  if (s.hair === 1 || s.hair === 4) {
    pair(() => {
      poly(deep, 11, 17, 23, 28, 22, 54, 16, 55, 15, 51, 12, 55, 5, 52, 8, 41)
      poly(shade, 8, 35, 15, 27, 18, 48, 15, 44, 13, 51, 9, 51)
      poly(mid, 8, 30, 11, 30, 11, 47, 8, 50)
      if (s.hair === 4) poly(deep, 11, 32, 17, 39, 14, 50, 3, 44, 8, 44, 4, 39)
    })
  }
  if (s.hair === 3) {
    c.save()
    poly(deep, 13, 34, 8, 44, 3, 47, 5, 34, 2, 38, 2, 19, 5, 9, 15, 2, 28, 3, 36, 12, 24, 23)
    poly(shade, 4, 34, 3, 19, 6, 10, 15, 3, 26, 4, 20, 12, 10, 19)
    poly(mid, 4, 20, 7, 11, 16, 4, 25, 5, 17, 7, 11, 15)
    rect(light, 8, 10, 4, 3)
    rect(shine, 12, 7, 4, 2)
    poly(red, 9, 13, 19, 4, 24, 8, 13, 18)
    rect(gold, 12, 9, 4, 3)
    c.restore()
  }
  if (s.hair === 5)
    pair(() => {
      poly(deep, 3, 9, 7, 4, 16, 3, 23, 8, 23, 18, 15, 24, 7, 21, 2, 16)
      poly(shade, 3, 10, 9, 4, 15, 4, 21, 10, 13, 20, 5, 17)
      poly(mid, 3, 12, 7, 5, 14, 5, 19, 8, 9, 10, 6, 16)
      rect(light, 5, 9, 4, 3)
      rect(shine, 9, 7, 4, 2)
      poly(red, 7, 20, 20, 9, 23, 13, 12, 24)
      rect(gold, 10, 18, 3, 3)
    })
}

function eye(c, s, x, y, blink) {
  const { rect, poly } = brushes(c)
  const lashes = s.hair % 2 !== 0
  c.save()
  c.translate(x, y)
  poly(s.skinTone[1], -1, -1, 4, -3, 10, -2, 12, 1, 11, 6, 0, 7)
  poly(ink, -1, -4, 3, -6, 11, -4, 12, -2, 5, -4)
  if (blink) {
    poly(ink, -1, 3, 4, 5, 9, 4, 12, 3, 10, 6, 3, 7)
  } else {
    poly(white, 1, 1, 10, 1, 11, 5, 9, 8, 3, 8, 1, 6)
    rect('#d3bfcd', 1, 1, 9, 2)
    rect(ink, 3, 1, 7, 6)
    rect(ink, 4, 7, 5)
    rect('#5c4672', 4, 3, 5, 4)
    rect('#24a4b0', 4, 5, 5, 2)
    rect('#8cfff4', 5, 6, 2)
    rect(ink, 5, 2, 3, 4)
    poly(ink, -1, 0, 3, -1, 9, -1, 12, 2, 4, 1, 1, 4)
    rect('#ffffff', 3, 1, 3, 2)
    rect('#ffffff', 3, 2, 2, 2)
    rect('#ffffff', 8, 5)
    if (lashes) {
      poly(ink, -3, -2, 3, 0, 1, 3)
      rect(ink, -1, 1, 3, 2)
    }
  }
  c.restore()
}

function face(c, s, side, blink) {
  const { rect, poly, pair } = brushes(c)
  const [shade, blush, base, lit, glint] = s.skinTone
  if (side) {
    poly(shade, 23, 21, 51, 18, 56, 28, 55, 36, 58, 40, 55, 42, 54, 48, 47, 51, 37, 51, 25, 44)
    poly(base, 29, 25, 51, 19, 55, 30, 54, 36, 57, 40, 54, 42, 53, 47, 44, 50, 32, 44)
    poly(lit, 33, 34, 45, 25, 53, 29, 54, 36, 57, 39, 53, 42, 52, 47, 45, 49, 36, 44)
    rect(blush, 38, 39, 7, 3)
    eye(c, s, 42, 30, blink)
    rect(shade, 50, 44, 4)
    rect(glint, 47, 46, 4)
    return
  }
  poly(shade, 12, 17, 48, 14, 52, 25, 51, 40, 44, 47, 35, 52, 29, 52, 19, 46, 13, 40)
  poly(blush, 14, 18, 47, 16, 50, 25, 50, 40, 43, 46, 35, 51, 29, 51, 19, 45, 14, 39)
  poly(base, 15, 22, 46, 17, 49, 26, 48, 40, 40, 47, 34, 50, 29, 50, 19, 44, 15, 39)
  poly(lit, 16, 25, 35, 18, 46, 22, 46, 39, 40, 43, 38, 47, 31, 50, 22, 45, 16, 39)
  poly(base, 15, 20, 42, 16, 47, 24, 46, 31, 41, 26, 39, 28, 35, 27, 30, 24, 25, 27, 22, 26, 16, 33)
  pair(() => {
    poly(blush, 8, 32, 11, 30, 15, 33, 17, 42, 12, 41, 9, 38)
    rect(base, 10, 33, 4, 4)
    rect(shade, 12, 35, 2, 4)
    rect(glint, 11, 32, 3, 2)
    rect(blush, 17, 39, 6, 2)
    rect(base, 18, 38, 7)
    rect(glint, 19, 39, 2)
    eye(c, s, 17, 30, blink)
  })
  rect(blush, 31, 39, 2)
  rect(glint, 31, 36, 1, 2)
  rect(shade, 29, 44, 6)
  rect(shade, 35, 43, 2)
  rect(glint, 30, 46, 4)
  rect(gold, 50, 40, 3, 3)
  rect(white, 50, 40, 2)
}

function hair(c, s, side, back) {
  const { poly, rect, pair } = brushes(c)
  const [deep, shade, mid, light, shine] = s.color
  const short = s.hair === 2
  const messy = s.hair === 0 || s.hair === 4
  const bob = s.hair === 1
  // Base silhouette, followed by layered locks and a narrow band of shine.
  if (messy) {
    poly(
      deep,
      9,
      33,
      4,
      35,
      7,
      25,
      2,
      25,
      9,
      16,
      5,
      16,
      17,
      8,
      14,
      5,
      26,
      6,
      34,
      2,
      34,
      5,
      42,
      3,
      40,
      7,
      51,
      8,
      49,
      11,
      59,
      20,
      55,
      20,
      61,
      32,
      54,
      30,
      55,
      37,
      47,
      30,
      12,
      31,
    )
    poly(
      shade,
      6,
      29,
      11,
      22,
      6,
      23,
      15,
      14,
      10,
      15,
      21,
      9,
      18,
      7,
      31,
      7,
      34,
      5,
      32,
      10,
      43,
      6,
      38,
      12,
      50,
      11,
      56,
      18,
      51,
      16,
      58,
      28,
      45,
      21,
      12,
      28,
    )
  }
  poly(deep, 8, 27, 9, 17, 16, 10, 26, 6, 39, 6, 49, 10, 56, 20, 55, 32, 49, 31, 38, 21, 24, 21, 13, 33)
  poly(
    shade,
    9,
    24,
    12,
    15,
    19,
    10,
    29,
    6,
    37,
    6,
    48,
    11,
    53,
    19,
    52,
    26,
    41,
    19,
    31,
    21,
    25,
    20,
    15,
    28,
  )
  poly(mid, 9, 21, 17, 11, 24, 8, 35, 6, 45, 10, 35, 10, 44, 14, 31, 12, 22, 19, 22, 15, 16, 20, 16, 16)
  if (back) {
    poly(
      deep,
      6,
      20,
      25,
      15,
      52,
      19,
      56,
      32,
      52,
      43,
      48,
      46,
      48,
      49,
      42,
      47,
      36,
      51,
      31,
      48,
      26,
      51,
      20,
      46,
      15,
      49,
      14,
      44,
      8,
      38,
    )
    poly(
      shade,
      9,
      18,
      21,
      13,
      43,
      15,
      54,
      23,
      51,
      34,
      47,
      30,
      46,
      41,
      42,
      37,
      36,
      44,
      36,
      37,
      29,
      43,
      30,
      36,
      22,
      41,
      21,
      35,
      15,
      38,
      14,
      30,
      10,
      33,
    )
    poly(
      mid,
      11,
      19,
      26,
      12,
      43,
      15,
      50,
      24,
      41,
      21,
      43,
      29,
      38,
      24,
      33,
      33,
      31,
      25,
      21,
      32,
      23,
      24,
      13,
      27,
    )
    if (bob) {
      rect(deep, 12, 41, 40, 10)
      rect(shade, 15, 40, 28, 7)
      rect(mid, 14, 39, 5, 6)
      rect(mid, 25, 37, 3, 8)
    }
    if (short) {
      poly(ink, 11, 31, 20, 36, 33, 38, 49, 33, 52, 30, 50, 41, 43, 48, 24, 50, 14, 44)
      rect(shade, 19, 40, 10, 2)
      rect(shade, 23, 43, 8, 2)
    }
  } else if (side) {
    poly(
      deep,
      8,
      22,
      44,
      16,
      54,
      20,
      58,
      28,
      52,
      26,
      50,
      22,
      44,
      28,
      42,
      24,
      38,
      39,
      34,
      35,
      30,
      43,
      24,
      48,
      25,
      44,
      14,
      48,
      15,
      43,
      6,
      44,
      10,
      36,
      5,
      35,
    )
    poly(
      shade,
      10,
      18,
      30,
      13,
      50,
      17,
      55,
      23,
      43,
      20,
      36,
      30,
      35,
      25,
      27,
      38,
      25,
      33,
      14,
      40,
      15,
      32,
      9,
      35,
    )
    poly(mid, 12, 17, 30, 12, 44, 14, 52, 21, 42, 18, 31, 26, 33, 20, 24, 28, 24, 22, 12, 29)
    if (short) poly(ink, 13, 27, 34, 25, 33, 40, 23, 46, 13, 43)
    rect(s.skinTone[1], 26, 32, 8, 9)
    rect(s.skinTone[3], 27, 33, 6, 6)
    rect(s.skinTone[0], 30, 35, 3, 5)
    rect(gold, 31, 40, 3, 3)
    if (bob) poly(shade, 12, 22, 29, 20, 27, 41, 22, 49, 10, 50)
  } else if (bob || s.hair === 5) {
    pair(() => {
      poly(deep, 8, 22, 17, 19, 17, 36, 14, 46, 13, 41, 9, 47)
      poly(shade, 8, 23, 14, 18, 14, 38, 11, 41)
      rect(mid, 10, 26, 2, 9)
    })
    poly(deep, 13, 20, 29, 9, 44, 14, 51, 27, 36, 27, 33, 23, 32, 27, 27, 27, 26, 24, 24, 27, 13, 27)
    poly(
      shade,
      14,
      17,
      31,
      12,
      44,
      17,
      48,
      25,
      38,
      25,
      34,
      17,
      33,
      23,
      30,
      25,
      28,
      25,
      26,
      18,
      24,
      24,
      14,
      25,
    )
    poly(mid, 16, 16, 20, 12, 20, 23, 15, 24)
    rect(mid, 29, 16, 3, 7)
  } else if (short) {
    poly(
      deep,
      8,
      31,
      8,
      18,
      24,
      6,
      39,
      6,
      53,
      13,
      59,
      11,
      55,
      20,
      47,
      24,
      34,
      23,
      24,
      18,
      16,
      23,
      15,
      33,
    )
    poly(shade, 9, 25, 12, 15, 21, 10, 34, 7, 46, 12, 56, 14, 49, 20, 34, 20, 24, 16, 16, 21)
    poly(mid, 13, 18, 18, 11, 32, 7, 42, 11, 30, 10, 39, 16, 23, 14)
    rect(deep, 48, 21, 6, 11)
    rect(mid, 49, 25, 5, 2)
  } else {
    pair(() => {
      poly(deep, 8, 22, 17, 16, 16, 30, 14, 38, 10, 31, 6, 30)
      poly(shade, 8, 18, 15, 15, 12, 31)
    })
    if (s.hair === 3) {
      poly(deep, 15, 15, 36, 10, 45, 17, 35, 16, 31, 22, 18, 30, 23, 22, 12, 29)
      poly(shade, 12, 19, 30, 11, 37, 12, 28, 20, 21, 24, 24, 19, 14, 25)
      poly(deep, 31, 12, 45, 11, 53, 23, 50, 34, 44, 23, 39, 18)
      poly(shade, 35, 12, 45, 13, 52, 27, 42, 19)
    } else {
      poly(
        deep,
        11,
        26,
        20,
        12,
        44,
        11,
        54,
        23,
        49,
        31,
        44,
        23,
        45,
        26,
        37,
        20,
        38,
        25,
        34,
        22,
        28,
        30,
        29,
        23,
        22,
        27,
        24,
        21,
        14,
        30,
      )
      poly(
        shade,
        13,
        26,
        21,
        12,
        43,
        12,
        52,
        24,
        49,
        27,
        44,
        19,
        43,
        22,
        33,
        16,
        36,
        21,
        33,
        19,
        30,
        25,
        30,
        19,
        25,
        24,
        26,
        18,
      )
      poly(mid, 13, 24, 18, 14, 37, 10, 46, 14, 39, 14, 43, 18, 30, 14, 25, 20, 26, 16)
      if (s.hair === 4)
        pair(() => {
          poly(deep, 8, 23, 14, 24, 16, 36, 22, 46, 17, 43, 19, 51, 11, 45)
          poly(mid, 9, 26, 13, 33, 13, 40, 16, 45, 11, 41)
        })
    }
  }
  poly(light, 12, 18, 17, 12, 25, 10, 21, 14, 16, 15, 16, 18)
  rect(shine, 17, 13, 4, 2)
  rect(light, 21, 12, 5, 2)
  rect(light, 28, 12, 2, 3)
  rect(mid, 40, 14, 5, 2)
  rect(light, 43, 15, 3, 2)
  if (s.hair === 4) {
    rect(red, 13, 22, 6, 2)
    rect(gold, 13, 25, 5, 2)
  }
}

function accessories(c, s, side, back) {
  const { rect, poly, pair } = brushes(c)
  if (!back) {
    if (s.face === 4) {
      const x = side ? 9 : 0
      c.save()
      c.translate(x, 0)
      poly(
        ink,
        side ? 22 : 14,
        35,
        22,
        39,
        32,
        37,
        42,
        39,
        side ? 48 : 50,
        35,
        45,
        46,
        37,
        52,
        29,
        52,
        20,
        47,
      )
      poly(navy, 20, 39, 32, 38, 40, 40, 33, 42, 32, 49, 23, 45)
      rect('#625575', 24, 41, 7)
      c.restore()
    } else if (s.face) {
      const frame = s.face === 1 ? '#b01c44' : ink
      const lens = () => {
        poly(frame, 14, 29, 29, 29, 31, 31, 30, 37, 27, 40, 19, 40, 15, 37)
        poly(navy, 16, 31, 28, 30, 24, 35, 18, 37)
        poly('#75b2d5', 18, 31, 23, 31, 17, 35)
        rect(white, 23, 31, 2)
      }
      const glasses = () => {
        if (s.face === 2) {
          lens()
          return
        }
        const r = s.face === 3 ? 2 : 1
        rect(frame, 14, 30, 3, 7)
        rect(frame, 29, 30, 2, 7)
        rect(frame, 15, 28, 15, 2)
        rect(frame, 17, 39, 11, 2)
        rect(frame, 16, 36, r + 1, 3)
        rect(frame, 27, 36, r + 1, 3)
        rect(white, 16, 30, 3)
        rect('#a1eeff', 17, 31)
      }
      if (side) {
        rect(frame, 32, 32, 13, 2)
        c.save()
        c.translate(26, 0)
        glasses()
        c.restore()
      } else {
        pair(glasses)
        rect(frame, 29, 32, 6, 2)
      }
    }
  }
  if (s.head === 1) {
    poly(ink, 5, 24, 8, 11, 17, 4, 28, 2, 42, 4, 53, 10, 59, 21, 55, 26, 29, 23, 10, 25)
    poly('#9d1a3a', 7, 22, 9, 12, 17, 5, 29, 3, 42, 5, 51, 10, 57, 22)
    poly(red, 8, 20, 11, 11, 18, 6, 29, 3, 42, 5, 49, 17, 24, 16)
    poly('#ff8853', 12, 15, 16, 8, 26, 5, 21, 8, 18, 14)
    rect(ink, 29, 1, 7, 3)
    if (back) {
      rect(ink, 22, 15, 20, 8)
      rect('#d31442', 23, 20, 18, 3)
      rect(gold, 25, 20, 4, 2)
    } else {
      const x = side ? 15 : 0
      rect(white, x + 29, 7, 7, 8)
      rect(red, x + 31, 9, 5, 3)
      rect(white, x + 34, 8, 2, 6)
      const b = side ? 62 : 55
      poly(ink, x + 10, 20, x + 26, 17, x + 37, 17, b, 21, b, 26, x + 30, 22, x + 10, 26)
      poly(navy, x + 11, 21, x + 28, 18, x + 37, 18, b - 1, 22, b - 1, 23, x + 30, 20)
    }
  } else if (s.head === 2) {
    poly('#a34335', 5, 23, 8, 10, 20, 3, 34, 2, 50, 7, 57, 15, 58, 25, 33, 22)
    poly('#f79b24', 7, 21, 10, 11, 19, 5, 33, 3, 45, 7, 49, 18)
    poly('#ffdb60', 12, 15, 17, 7, 27, 5, 19, 13)
    poly('#9b4536', 4, 19, 13, 15, 31, 13, 48, 15, 58, 19, 58, 27, 31, 22, 5, 27)
    poly(gold, 5, 20, 14, 16, 31, 14, 48, 16, 55, 19, 55, 24, 31, 20, 5, 25)
    for (let i = 9; i <= 53; i += 5) rect('#e3812e', i, 16 + Math.floor(Math.abs(i - 31) * 0.18), 1, 5)
    if (!back) {
      rect(white, side ? 30 : 16, 16, 9, 6)
      rect(ink, side ? 32 : 18, 18, 5, 2)
    }
  } else if (s.head === 3) {
    if (side) {
      poly(ink, 25, 32, 27, 9, 32, 3, 37, 4, 33, 13, 34, 33)
      rect('#65829a', 30, 9, 2, 19)
    } else {
      poly(
        ink,
        5,
        31,
        6,
        15,
        13,
        7,
        22,
        3,
        38,
        2,
        49,
        6,
        57,
        15,
        59,
        32,
        55,
        30,
        54,
        16,
        47,
        9,
        37,
        6,
        24,
        6,
        15,
        10,
        10,
        18,
        10,
        30,
      )
      rect('#78d5d6', 24, 3, 14, 2)
    }
    const phone = () => {
      rect(ink, 3, 24, 10, 16)
      rect(ink, 5, 22, 6, 20)
      rect(navy, 4, 25, 7, 13)
      rect('#2782a2', 5, 26, 6, 10)
      rect('#50ffdf', 5, 27, 3, 7)
      rect(white, 5, 26, 2, 2)
    }
    if (side) {
      c.save()
      c.translate(21, 0)
      phone()
      c.restore()
    } else pair(phone)
  } else if (s.head === 4) {
    pair(() => {
      poly(ink, 6, 16, 6, 2, 10, 1, 23, 10, 17, 11, 10, 18)
      poly('#f78291', 9, 13, 9, 5, 16, 10)
      rect('#ffb8a6', 10, 7, 2, 3)
    })
    rect(red, 45, 12, 8, 4)
    rect(gold, 48, 13, 2, 2)
  } else if (s.head === 5) {
    poly(ink, 37, 4, 46, 7, 53, 10, 60, 8, 58, 19, 52, 25, 45, 28, 36, 16)
    poly(white, 38, 5, 46, 9, 53, 12, 59, 10, 56, 19, 51, 23, 45, 26, 38, 16)
    poly(red, 39, 7, 44, 10, 40, 12)
    poly(red, 55, 14, 58, 12, 56, 17)
    poly(red, 45, 10, 50, 13, 46, 15)
    poly(ink, 39, 13, 45, 17, 42, 18)
    poly(ink, 49, 20, 55, 19, 51, 22)
    rect(red, 39, 17, 3, 2)
    rect(red, 50, 23, 3)
    rect(ink, 44, 22, 3, 2)
    rect(gold, 54, 24, 3, 3)
    rect(red, 55, 27, 2, 6)
  }
}

function makeHead(s, direction, blink) {
  const canvas = sheet(64, 56),
    c = canvas.getContext('2d')
  const side = direction === 1,
    back = direction === 2
  rearHair(c, s, side)
  if (!back) face(c, s, side, blink)
  hair(c, s, side, back)
  if (back && s.hair === 3) {
    const { rect, poly } = brushes(c)
    const [d, a, b, l] = s.color
    poly(
      d,
      24,
      18,
      31,
      13,
      40,
      17,
      45,
      26,
      44,
      38,
      48,
      45,
      41,
      42,
      36,
      51,
      34,
      46,
      28,
      54,
      20,
      48,
      25,
      46,
      20,
      34,
    )
    poly(a, 25, 22, 34, 16, 42, 23, 39, 34, 42, 40, 37, 37, 34, 45, 29, 42, 24, 46, 22, 34)
    poly(b, 25, 21, 31, 17, 38, 21, 33, 20, 26, 33, 27, 27, 23, 31)
    rect(l, 25, 25, 5, 2)
    rect(red, 25, 14, 12, 4)
    rect(gold, 29, 14, 4, 3)
  }
  accessories(c, s, side, back)
  return outlined(canvas, 2)
}

function portraitJacket(c, s) {
  const { pair, rect, poly } = brushes(c)
  const [d, a, b, l] = s.jacket
  const [shade, , skin] = s.skinTone
  const varsity = s.top === 0,
    sailor = s.top === 4
  rect(shade, 24, 41, 16, 19)
  poly(skin, 25, 49, 37, 52, 36, 57, 32, 60, 25, 56)
  poly(white, 22, 55, 32, 59, 42, 55, 44, 64, 20, 64)
  pair((right) => {
    poly(d, 1, 64, 6, 57, 21, 51, 17, 46, 24, 44, 28, 55, 32, 60, 32, 64)
    poly(a, 4, 64, 8, 57, 19, 53, 21, 54, 28, 61, 29, 64)
    poly(b, 5, 64, 9, 57, 17, 54, 24, 61, 25, 64)
    poly(right ? a : l, 7, 62, 10, 57, 17, 55, 19, 57, 10, 60)
    const collar = varsity ? cream : sailor ? tops[2] : s.jacket
    poly(collar[0], 15, 52, 19, 46, 24, 46, 27, 54, 32, 62, 32, 64, 25, 62)
    poly(collar[2], 16, 51, 21, 48, 25, 55, 30, 62, 25, 60)
    if (varsity || sailor || s.top === 3)
      poly(sailor ? white : s.top === 3 ? gold : red, 18, 51, 19, 50, 29, 61)
    if (s.top === 5) rect(d, 3, 62, 21, 2)
    if (s.top === 2) rect(gold, 18, 57, 3, 3)
    if (s.bag === 2 || (s.bag && right)) {
      const [da, ba, la] = bags[s.bag]
      poly(da, 8, 64, 13, 53, 19, 52, 16, 64)
      poly(ba, 10, 64, 14, 54, 17, 53, 15, 64)
      rect(la, 13, 57, 2, 5)
    }
  })
  if (sailor) {
    rect(red, 27, 61, 10, 3)
    rect(gold, 30, 61, 4, 3)
  }
}

const portraits = new Map()
function remember(cache, key, img, max) {
  if (cache.size >= max) cache.delete(cache.keys().next().value)
  cache.set(key, img)
  return img
}

export function drawPortrait(ctx, look) {
  const s = style(look)
  if (!portraits.has(s.key)) {
    const canvas = sheet(64)
    const c = canvas.getContext('2d')
    portraitJacket(c, s)
    c.drawImage(makeHead(s, 0, false), 0, 0)
    remember(portraits, s.key, outlined(canvas), 64)
  }
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(portraits.get(s.key), 0, 0)
  ctx.restore()
}

function leg(c, s, sign, step, side, back) {
  const { rect, poly } = brushes(c)
  const [d, a, b, l] = s.pants === 4 ? s.skinTone : pants[s.pants]
  const [sole, toe] = shoes[s.shoes]
  const travel = step * sign
  const x = side ? 24 : 24 + 4 * sign,
    dx = side ? travel * 4 : sign * 2
  const hem = 49 + (side ? -Math.abs(step) : back ? -travel : travel)
  poly(ink, x - 4, 37, x + 4, 37, x + dx + 4, hem + 2, x + dx - 4, hem + 2)
  poly(d, x - 3, 38, x + 3, 38, x + dx + 3, hem + 1, x + dx - 3, hem + 1)
  poly(a, x - 3, 39, x + 2, 39, x + dx + 2, hem, x + dx - 3, hem)
  poly(b, x - 3, 41, x, 41, x + dx, hem - 1, x + dx - 3, hem - 1)
  rect(l, x + dx - 2, hem - 3, 2)
  rect(d, x + dx - 3, hem - 2, 6)
  if (s.pants === 2) rect(d, x + sign, 42, 4, 3)
  if (s.pants === 4) {
    rect(navy, x + dx - 3, hem - 4, 6, 6)
    rect(white, x + dx - 3, hem - 4, 6)
  }
  const shoe = x + dx + (side ? 2 : sign)
  rect(ink, shoe - 4, hem - 1, 8, 5)
  rect(ink, shoe - 5, hem + 1, 10, 3)
  rect(sole, shoe - 4, hem + 1, 8, 2)
  rect(toe, shoe - 3, hem, 6, 2)
  if (!back) rect(white, shoe - 1, hem + 1, 3)
  rect(s.shoes === 2 ? navy : white, shoe - 4, hem + 3, 8)
}

function arm(c, s, sign, step, side, back) {
  const { rect, poly } = brushes(c)
  const [d, a, b, l] = s.top === 0 ? cream : s.jacket
  const [dark, , skin, lit] = s.skinTone
  const x = side ? 23 : 24 + sign * 10
  const hand = x + (side ? -step * sign * 4 : sign * 2)
  const y = 39 + (side ? -Math.abs(step) : back ? sign * step : -sign * step)
  poly(
    ink,
    x - 2,
    25,
    x + 2,
    25,
    x + 4,
    29,
    hand + 4,
    y,
    hand + 3,
    y + 4,
    hand - 3,
    y + 4,
    hand - 4,
    y,
    x - 4,
    29,
  )
  poly(d, x - 3, 28, x + 2, 26, x + 3, 29, hand + 3, y, hand - 3, y)
  poly(a, x - 3, 28, x + 2, 27, hand + 1, y, hand - 3, y)
  poly(b, x - 3, 29, x + 1, 27, hand - 1, y - 1, hand - 3, y)
  rect(l, x - 2, 28, 3, 2)
  rect(d, hand - 3, y - 1, 6, 2)
  rect(s.top === 0 ? red : b, hand - 2, y - 1, 5)
  rect(dark, hand - 2, y + 1, 4, 3)
  rect(skin, hand - 2, y + 1, 4, 2)
  rect(lit, hand - 2, y + 1, 2, 2)
  rect(skin, hand - sign * 3, y + 1, 2, 2)
  rect(s.skinTone[1], hand - 1, y + 3, 2)
  if (s.top === 6) {
    rect(dark, hand - 2, y - 4, 4, 6)
    rect(skin, hand - 2, y - 4, 3, 7)
    rect(lit, hand - 2, y - 2, 2, 4)
  }
  if (s.top === 0) rect(red, x - 1, 31, 2, 2)
}

function torso(c, s, side, back) {
  const { rect, poly } = brushes(c)
  const [d, a, b, l] = s.jacket
  const left = side ? 17 : 14,
    right = side ? 31 : 34
  poly(ink, left, 28, 18, 23, 30, 23, right, 28, right - 1, 41, left + 1, 41)
  rect(d, left + 1, 28, right - left - 2, 12)
  rect(a, left + 2, 25, right - left - 5, 14)
  rect(b, left + 2, 27, right - left - 8, 11)
  rect(l, left + 2, 28, 2, 5)
  rect(d, left + 1, 38, right - left - 2, 2)
  if (s.top === 5) {
    rect(a, left + 1, 32, right - left - 2)
    rect(l, left + 2, 33, 6)
    rect(a, left + 1, 36, right - left - 2)
  }
  if (!side) {
    if (back) {
      if (s.top === 1 || s.top === 5) {
        poly(d, 15, 26, 33, 26, 29, 32, 24, 34, 19, 32)
        poly(a, 17, 26, 31, 26, 27, 31, 23, 32)
        rect(b, 20, 30, 5)
      } else if (s.top === 4) {
        rect(navy, 16, 26, 16, 7)
        rect(white, 17, 31, 14)
      } else {
        poly(white, 18, 30, 23, 30, 25, 34, 28, 30, 31, 30, 27, 36, 22, 36)
        rect(gold, 19, 32, 3, 3)
        rect(d, 24, 35, 3)
      }
    } else if ([0, 2, 7].includes(s.top)) {
      rect(ink, 21, 27, 6, 12)
      rect(white, 22, 27, 4, 11)
      rect(cream[1], 25, 28, 1, 10)
      rect(s.top === 0 ? white : gold, 28, 30, 3, 2)
      rect(l, 18, 35, 2, 2)
      rect(l, 28, 35, 2, 2)
    } else if (s.top === 3 || s.top === 4) {
      const collar = s.top === 3 ? white : navy
      poly(collar, 15, 25, 19, 25, 25, 31, 31, 25, 34, 25, 25, 35)
      if (s.top === 4) {
        rect(red, 21, 31, 7, 3)
        rect(red, 23, 33, 3, 3)
        rect(gold, 23, 32, 3, 2)
      } else {
        rect(red, 16, 34, 16, 5)
        rect(gold, 17, 35, 13, 2)
        rect(white, 18, 31, 2, 2)
      }
    } else if (s.top === 1) {
      rect(white, 21, 27, 1, 5)
      rect(white, 26, 27, 1, 5)
      poly(a, 17, 37, 20, 34, 28, 34, 31, 37)
    } else if (s.top === 6) {
      rect(white, 19, 29, 10, 6)
      rect(red, 22, 30, 5, 4)
    } else rect(d, 23, 28, 2, 12)
  }
  if (s.pants === 4) {
    poly(ink, 16, 39, 32, 39, 35, 45, 13, 45)
    poly(pants[4][2], 17, 39, 31, 39, 33, 44, 15, 44)
    for (let i = 17; i <= 30; i += 4) rect(pants[4][1], i, 40, 2, 4)
  }
  if (!s.bag) return
  const [dark, base, lit] = bags[s.bag]
  if (s.bag === 2 && !side && !back) {
    for (const x of [17, 28]) {
      rect(dark, x, 26, 3, 11)
      rect(base, x, 28, 2, 8)
      rect(lit, x, 31, 3, 2)
    }
    return
  }
  if (!side) {
    poly(dark, 16, 27, 19, 27, 32, 35, 31, 38)
    poly(lit, 17, 27, 18, 27, 30, 35, 31, 37)
  }
  const x = side ? 12 : back && s.bag === 2 ? 17 : 24
  const y = side ? 28 : back && s.bag === 2 ? 27 : 34
  const w = side ? 9 : back && s.bag === 2 ? 14 : 10
  const h = side ? 12 : back && s.bag === 2 ? 13 : 8
  rect(ink, x, y, w, h)
  rect(dark, x + 1, y + 1, w - 2, h - 2)
  rect(base, x + 1, y + 1, w - 3, h - 3)
  rect(lit, x + 2, y + 1, w - 4, 2)
  rect(dark, x + 1, y + 4, w - 2, 1)
  rect(gold, x + 3, y + 4, 2, 2)
}

const heads = new Map(),
  bodies = new Map()
function body(s, dir, step) {
  const id = s.key + '-' + dir + ':' + step
  if (bodies.has(id)) return bodies.get(id)
  const canvas = sheet(48, 60),
    c = canvas.getContext('2d')
  const side = dir === 1,
    back = dir === 2
  leg(c, s, -1, step, side, back)
  leg(c, s, 1, step, side, back)
  if (Math.abs(step) === 2) c.translate(0, -1)
  arm(c, s, -1, step, side, back)
  if (!side) arm(c, s, 1, step, side, back)
  torso(c, s, side, back)
  if (side) arm(c, s, 1, step, side, back)
  return remember(bodies, id, outlined(canvas), 512)
}

export function drawPerson(ctx, p, t = 0) {
  const s = style(p.look)
  const dx = Math.sin(p.a || 0),
    dy = -Math.cos(p.a || 0)
  const dir = Math.abs(dx) > 0.76 ? 1 : dy < 0 ? 2 : 0
  const step = Math.round(Math.sin(p.walk || 0) * 2)
  const blink = dir !== 2 && !step && (t + s.dye * 0.77 + s.hair * 0.31) % 4.9 > 4.77
  const id = [s.skin, s.hair, s.dye, s.head, s.face, dir, +blink].join('')
  if (!heads.has(id)) remember(heads, id, makeHead(s, dir, blink), 256)
  const bob = Math.abs(step) === 2 ? -1 : 0
  ctx.save()
  ctx.translate(Math.round(p.x), Math.round(p.y))
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#1d172d5c'
  ctx.beginPath()
  ctx.ellipse(3, 22, 16, 5.4, 0.07, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#1d172d45'
  ctx.fillRect(-9, 19, 19, 5)
  if (dx < -0.1) ctx.scale(-1, 1)
  ctx.drawImage(body(s, dir, step), -24, -28)
  ctx.drawImage(heads.get(id), -16 + (dir === 1 ? 1 : 0), -26 + bob, 32, 28)
  ctx.restore()
}
