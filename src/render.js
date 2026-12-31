import { finishRadius } from './open-road.js'
import { propertyIcon } from './map.js'
import { stripeHalfDepth } from './checkpoint.js'
import { ground, lighting, petals } from './scenery.js'
import { drawCar } from './sprites.js'
import { drawPerson } from './people.js'
import { clamp, dist, places, friends, TAU, U } from './city.js'
const ink = '#101320',
  white = '#fff8ea'
function msg(c, x, y, text, color = '#fff4cf') {
  c.save()
  c.translate(x, y)
  c.font = '800 20px Cond'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const w = 24 + c.measureText(text).width
  c.fillStyle = ink
  c.beginPath()
  c.roundRect(-w / 2, -17, w, 32, 7)
  c.fill()
  c.beginPath()
  c.moveTo(-7, 14)
  c.lineTo(0, 22)
  c.lineTo(7, 14)
  c.fill()
  c.fillStyle = color
  c.fillText(text, 0, 0)
  c.restore()
}
function location(c, p, t) {
  c.save()
  c.translate(p.x, p.y)
  const race = p.kind === 'race',
    color = p.rivals
      ? '#ff886b'
      : race
        ? '#ffcb40'
        : p.kind === 'tofu'
          ? '#ffe190'
          : p.kind === 'style'
            ? '#ff7caa'
            : p.kind === 'dealer'
              ? '#54e5ec'
              : p.kind === 'home'
                ? '#d4a4ff'
                : '#60ebc0'
  const r = 34 + Math.sin(t * 3) * 2
  c.lineWidth = 3
  c.strokeStyle = color
  c.fillStyle = color + '35'
  c.beginPath()
  c.arc(0, 0, r, 0, TAU)
  c.stroke()
  c.fill()
  c.translate(0, -10 + 6 * Math.sin(t * 3))
  c.beginPath()
  c.arc(0, 0, 21, 0, TAU)
  c.fillStyle = ink
  c.strokeStyle = ink
  c.stroke()
  c.fill()
  c.fillStyle = color
  if (p.kind === 'dealer' || p.kind === 'home' || p.kind === 'tofu') {
    c.scale(2, 2)
    propertyIcon(c, p.kind, ink)
  } else if (p.kind === 'garage') {
    c.rotate(0.76)
    c.beginPath()
    c.arc(0, -5, 10, 0, TAU)
    c.fill()
    c.fillRect(-3, -4, 6, 19)
    c.fillStyle = ink
    c.fillRect(-4, -16, 8, 11)
  } else if (race) {
    c.fillRect(-10, -12, 3, 25)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++) if ((i + j) % 2 === 0) c.fillRect(-7 + i * 5, -11 + j * 5, 5, 5)
  } else {
    c.font = '800 24px Cond'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.fillText('T', 0, 1)
  }
  c.restore()
}
function gate(c, p, width, finish) {
  c.save()
  c.translate(p.x, p.y)
  c.rotate(p.a)
  const col = finish ? '#fff9ed' : '#ffcc44'
  c.fillStyle = col + '56'
  c.fillRect(-width, -stripeHalfDepth, width * 2, stripeHalfDepth * 2)
  c.fillStyle = col
  c.fillRect(-width, -stripeHalfDepth, width * 2, 4)
  c.fillRect(-width, stripeHalfDepth - 4, width * 2, 4)
  if (finish) {
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 16; i++) {
        c.fillStyle = (i + j) % 2 ? white : ink
        c.fillRect(-width + (i * width) / 8, -18 + j * 18, width / 8, 18)
      }
  } else {
    for (let i of [-0.66, 0, 0.66]) {
      c.strokeStyle = ink
      c.lineWidth = 17
      c.beginPath()
      c.moveTo(width * i - 22, 9)
      c.lineTo(width * i, -8)
      c.lineTo(width * i + 22, 9)
      c.stroke()
      c.strokeStyle = col
      c.lineWidth = 10
      c.stroke()
    }
  }
  c.restore()
}
export class Scene {
  constructor(cv, g) {
    this.c = cv.getContext('2d', { alpha: false })
    this.snap(g)
  }
  snap(g) {
    this.x = g.hero.x
    this.y = g.hero.y
    this.zoom = 0
  }
  draw(g, dt) {
    const c = this.c,
      w = innerWidth,
      h = innerHeight,
      t = g.t,
      car = g.c,
      p = g.hero
    if (c.canvas.width !== w || c.canvas.height !== h) {
      c.canvas.width = w
      c.canvas.height = h
    }
    const portrait = w / h < 0.86
    const fit = portrait ? clamp(w / 752, 0.47, 0.86) : clamp(Math.max(w / 1450, h / 904), 0.61, 2)
    const z = fit * (g.foot ? 1.38 : 1 - clamp(g.speed / 500, 0, 0.31))
    if (!this.zoom || Math.hypot(p.x - this.x, p.y - this.y) > 920) {
      this.x = p.x
      this.y = p.y
      this.zoom = z
    }
    this.zoom += (z - this.zoom) * (1 - Math.exp(-dt * 3))
    const k = 1 - Math.exp(-dt * 7.5)
    this.x += (p.x + (p.vx || 0) * U * 0.4 - this.x) * k
    this.y += (p.y + (p.vy || 0) * U * 0.4 - this.y) * k
    const W = w / this.zoom,
      H = h / this.zoom
    const x = Math.floor(this.x - W * 0.5 + g.flash * 18 * Math.sin(t * 129)),
      y = Math.floor(this.y - H * 0.526 + g.flash * 18 * Math.cos(t * 144))
    const near = (o, pad = 150) =>
      o.x > x - pad && o.y > y - pad && o.x < x + W + pad && o.y < y + H + pad
    c.setTransform(this.zoom, 0, 0, this.zoom, -x * this.zoom, -y * this.zoom)
    c.imageSmoothingEnabled = false
    ground(c, x, y, W, H)
    for (const s of g.skids)
      if (near(s)) {
        c.save()
        c.translate(s.x, s.y)
        c.rotate(s.a)
        c.globalAlpha = 0.55 * (1 - (g.t - s.t) / 10)
        c.fillStyle = ink
        c.fillRect(-4, -9, 8, 18)
        c.restore()
      }
    lighting(c, g, x, y, W, H)
    const a = g.activity
    const racers = a?.e.rivals ? a.rivals : g.stopping?.race?.rivals
    if (a && !a.open) {
      for (let i = 850; i >= 0; i -= 85) {
        const v = a.e.sample(Math.min(a.gate + i, a.e.len - 155))
        if (near(v)) {
          c.fillStyle = '#fee583a6'
          c.beginPath()
          c.arc(v.x, v.y, 5, 0, TAU)
          c.fill()
        }
      }
      gate(c, a.target, a.width, a.gate >= a.e.len - 155)
    } else {
      if (a?.open) {
        c.save()
        c.beginPath()
        c.arc(a.target.x, a.target.y, finishRadius, 0, TAU)
        c.fillStyle = '#ffd35a4a'
        c.fill()
        c.lineWidth = 7
        c.strokeStyle = '#ffdd72'
        c.stroke()
        c.restore()
        msg(c, a.target.x, a.target.y - 45, a.e.rivals ? 'FINISH' : 'DELIVER', '#ffd35a')
      } else if (!g.stopping) {
        for (const o of places)
          if (near(o)) {
            if (o.kind !== 'meet') location(c, o, t)
            else if (!g.meetOpen(o.id)) {
              c.save()
              c.translate(o.x, o.y)
              c.lineWidth = 4
              c.fillStyle = ink
              c.strokeStyle = '#88ccf8'
              c.beginPath()
              c.arc(0, 0, 21, 0, TAU)
              c.fill()
              c.stroke()
              c.beginPath()
              c.moveTo(0, -13)
              c.lineTo(0, 0)
              c.lineTo(10, 5)
              c.stroke()
              c.restore()
            }
          }
      }
      const path = a?.path || g.path
      if (path.length > 1) {
        c.save()
        c.lineWidth = 6
        c.setLineDash([16, 14])
        c.lineDashOffset = -t * 30
        c.strokeStyle = '#ffcf51b8'
        c.beginPath()
        c.moveTo(p.x, p.y)
        for (let i = a?.open ? 1 : 0; i < path.length; i++) c.lineTo(path[i].x, path[i].y)
        c.stroke()
        c.restore()
      }
    }
    const night = Math.min(1, g.night + g.sunset * 0.22)
    if (racers) {
      for (const rival of racers)
        if (near(rival, 320)) {
          c.globalAlpha = dist(rival, car) < 80 ? 0.54 : 1
          drawCar(c, rival, t, night)
          c.globalAlpha = 1
          msg(c, rival.x, rival.y - 69, rival.name, '#ffad90')
        }
    } else {
      for (const v of [...g.stationary, ...g.parked])
        if (near(v) && !(g.convoy && v === friends[g.friend].car)) drawCar(c, v, t, 0)
      for (const v of g.traffic)
        if (near(v, 320)) {
          drawCar(c, v, t, night)
          if (v.driverId != null && !a && !g.stopping)
            msg(c, v.x, v.y - 65, friends[v.driverId].name, '#ffad90')
        }
      if (g.convoy && near(g.convoy)) {
        c.globalAlpha = 0.76
        drawCar(c, g.convoy, t, night)
        c.globalAlpha = 1
        msg(c, g.convoy.x, g.convoy.y - 65, friends[g.friend].name)
      }
    }
    if (a?.ghost && near(a.ghost, 320)) {
      const ghost = a.ghost
      c.save()
      c.globalAlpha = 0.48
      drawCar(c, ghost, t, 0)
      c.translate(ghost.x, ghost.y)
      c.rotate(ghost.a)
      c.strokeStyle = '#86faff'
      c.lineWidth = 3
      c.beginPath()
      c.roundRect(-24, -47, 48, 94, 10)
      c.stroke()
      c.restore()
      if (dist(ghost, car) > 58)
        msg(c, ghost.x, ghost.y + (ghost.y > car.y ? 72 : -70), ghost.name, '#86faff')
    }
    drawCar(c, car, t, g.foot ? 0 : night, !g.foot)
    for (const m of g.smoke) {
      const u = (t - m.t) / 0.8
      c.globalAlpha = 0.4 * (1 - u)
      c.fillStyle = '#fff5ed'
      c.beginPath()
      c.arc(m.x, m.y - 37 * u, m.size * (0.4 + u), 0, TAU)
      c.fill()
    }
    c.globalAlpha = 1
    if (!racers)
      for (let i = 0; i < friends.length; i++) {
        const f = friends[i]
        if (!near(f) || !g.attending(i)) continue
        drawPerson(c, f, t)
        if (g.reply === f && g.emote > 0 && g.emote < 1.8)
          msg(c, f.x, f.y - 55, g.p.friends.includes(f.name) ? 'Let’s cruise!' : 'Nice ride!', '#ffc357')
        else if (g.foot && dist(f, g.driver) < 235) msg(c, f.x, f.y - 50, f.name)
        else if ([0, 3, 5].includes(i)) msg(c, f.x, f.y - 48 + Math.sin(t * 2) * 3, '•••', '#fed564')
      }
    if (g.foot) drawPerson(c, g.driver, t)
    if (g.emote > 0.95 && g.foot) msg(c, p.x, p.y - (g.foot ? 54 : 77), g.bubble, '#97ffe0')
    petals(c, g, x, y, W, H)
    c.resetTransform()
  }
}
