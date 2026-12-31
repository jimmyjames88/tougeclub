import { label } from './controls.js'
import { progress } from './progression.js'
import { meetHours } from './social.js'
import { district, dist, U, friends } from './city.js'
import { yen, formatTime } from './game.js'
import { drawPortrait } from './people.js'
import { drawMap } from './map.js'
export const el = (id) => document.getElementById(id)
const txt = (id, s) => {
  if (el(id).textContent !== String(s)) el(id).textContent = s
}
const pad = (n) => String(Math.floor(n)).padStart(2, '0')
function gauge(c, g, hud) {
  const car = g.c
  c.setTransform(2, 0, 0, 2, 215, 215)
  c.clearRect(-108, -108, 216, 216)
  const start = 0.78 * Math.PI,
    range = 1.44 * Math.PI
  const arc = (r, color, w, a = 0, b = 1) => {
    c.beginPath()
    c.arc(0, 0, r, start + range * a, start + range * b)
    c.strokeStyle = color
    c.lineWidth = w
    c.stroke()
  }
  c.beginPath()
  c.arc(0, 0, 101, 0, Math.PI * 2)
  c.fillStyle = '#111522ef'
  c.fill()
  c.lineWidth = 5
  c.strokeStyle = '#0c0f1c'
  c.stroke()
  arc(96, '#5f6473', 1.7)
  const limit = car.redline / 10000,
    rel = Math.min(1, car.rpm / 10000)
  arc(92, '#ff4f45', 3.5, limit, 1)
  for (let i = 0; i <= 50; i++) {
    const a = start + (range * i) / 50,
      major = i % 5 === 0
    c.save()
    c.rotate(a)
    c.fillStyle = i / 50 >= limit ? '#ff6250' : major ? '#fff8e8' : '#909299'
    c.fillRect(89 - (major ? 11 : 6), major ? -1.75 : -1, major ? 11 : 6, major ? 3.5 : 2)
    c.restore()
    if (major) {
      c.fillStyle = i / 50 >= limit ? '#ff6452' : '#fdf6e8'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '800 14px Cond'
      c.fillText(i / 5, 68 * Math.cos(a), 68 * Math.sin(a))
    }
  }
  arc(57, '#fff2', 5)
  arc(57, '#ff654f', 5, 0, rel)
  c.save()
  c.rotate(start + range * rel)
  c.fillStyle = '#ff633f'
  c.beginPath()
  c.moveTo(50, -4)
  c.lineTo(96, 0)
  c.lineTo(50, 4)
  c.fill()
  c.restore()
  c.fillStyle = '#fff9e9'
  c.font = 'italic 800 56px Cond'
  c.fillText(String(g.speed).padStart(3, '0'), -2, -6)
  c.font = '800 16px Cond'
  c.fillStyle = '#d3d4d7'
  c.fillText('KM/H', 0, 27)
  c.beginPath()
  c.roundRect(-17, 44, 34, 26, 5)
  c.fillStyle = '#fd624e'
  c.fill()
  c.fillStyle = '#131221'
  c.font = 'italic 800 22px Cond'
  c.fillText(car.gear === -1 ? 'R' : (g.p.manual ? 'M' : '') + car.gear, -1, 57)
  if (hud.pad) {
    // The two pedal meters show independent input, even with both feet down.
    c.font = '800 13px Cond'
    for (const [x, amount, pedalLabel, color] of [
      [-38, hud.brake, label(g.p, 's', hud.pad), '#ff714f'],
      [38, hud.throttle, label(g.p, 'w', hud.pad), '#72edc1'],
    ]) {
      c.fillStyle = '#ffffff36'
      c.fillRect(x - 16, 68, 32, 5)
      c.fillStyle = color
      c.fillRect(x - 16, 68, 32 * amount, 5)
      c.fillText(amount ? Math.round(amount * 100) + '%' : pedalLabel, x, 59)
    }
  }
}
function key(label, name, action) {
  const keys = label
    .split('|')
    .map(
      (k, i) => '<kbd ' + (label.includes('|') ? 'data-k="' + 'wasd'[i] + '"' : '') + '>' + k + '</kbd>',
    )
    .join('')
  return '<button data-a="' + action + '"><span class="keys">' + keys + '</span>' + name + '</button>'
}
const weather = (kind) =>
  '<svg viewBox="0 0 24 24" fill="#ffcf7b">' +
  (kind === 'night'
    ? '<path d="M11 1a11 11 0 1 0 12 13A10 10 0 0 1 11 1Z"/>'
    : kind === 'sunset'
      ? '<path d="M5 14a7 7 0 1 1 14 0Z"/><path d="M1 17h22M5 21h14M12 0v4M2 4l3 3M22 4l-3 3" stroke="#ffad62" stroke-width="2"/>'
      : '<circle cx="12" cy="12" r="7"/><path d="M12 0v4M12 20v4M0 12h4M20 12h4M4 4l3 3M17 17l3 3M20 4l-3 3M4 20l3-3" stroke="#ffcf7b" stroke-width="2"/>') +
  '</svg>'
export function guidance(g) {
  if (g.activity) {
    const a = g.activity
    if (a.open) return { target: a.target, path: a.path }
    const path = [g.c, a.target]
    for (let i = a.gate + 82; i < a.e.len; i += 82) path.push(a.e.sample(i))
    return { target: a.target, path }
  }
  return { target: g.waypoint, path: g.path.length ? [g.hero, ...g.path] : [] }
}
function mountainDisplay(a) {
  const remain = Math.max(0, Math.ceil((a.e.len - 155 - a.along) / U)) + ' m'
  let title,
    detail,
    score,
    positive = false
  if (a.tandem) {
    const { gap, angle, matched, points } = a.tandem
    const cue = gap < 5 ? 'Ease off' : gap > 12 ? 'Close in' : matched ? 'Sync' : 'Follow'
    title = cue + ' · ' + Math.round(Math.abs(gap)) + ' m'
    detail = Math.round(Math.abs(angle)) + '° drift'
    positive = matched
    score = Math.floor(points) + ' / ' + a.e.par
  } else if (a.tape) {
    title = 'Attack'
    detail =
      a.delta == null
        ? a.personal
          ? (a.practice ? 'Retry ' : 'PB ') + formatTime(a.personal.value)
          : remain
        : (a.delta > 0 ? '+' : '') + a.delta.toFixed(2) + ' s'
    positive = a.delta != null && a.delta <= 0
    score = formatTime(a.elapsed)
  } else {
    const gap = Math.round((a.along - a.rivals[0].along) / U)
    title = a.first ? 'Chase 2/2' : 'Lead 1/2'
    detail = (gap > 0 ? '+' : '') + gap + ' m'
    positive = gap >= 0
    score = remain
    if (a.first && a.count > 0) {
      detail = a.first.gap > 0 ? 'Ahead' : a.first.gap === 0 ? 'Even' : 'Behind'
      score = Math.abs(a.first.gap).toFixed(2) + ' s'
      positive = a.first.gap >= 0
    }
  }
  return (
    '<span>' +
    title +
    '</span><b class="position" style="color:' +
    (positive ? 'var(--mint)' : '#ffab90') +
    '">' +
    detail +
    '</b><strong>' +
    score +
    '</strong>'
  )
}
export class Hud {
  constructor(g) {
    this.g = g
    this.throttle = 0
    this.brake = 0
    this.radar = el('radar').getContext('2d')
    this.radar.scale(2, 2)
    this.dial = el('dial').getContext('2d')
    this.avatar = el('avatar').getContext('2d')
  }
  draw() {
    const g = this.g,
      car = g.c,
      p = g.hero,
      a = g.activity
    const look = JSON.stringify(g.p.look)
    if (this.look !== look) {
      this.look = look
      this.avatar.clearRect(0, 0, 64, 64)
      drawPortrait(this.avatar, g.p.look)
    }
    txt('money', yen(g.p.money))
    txt('level', 'LV ' + pad(g.level))
    const { current, needed } = progress(g.p.rep)
    txt('rep', current + ' / ' + needed + ' RP')
    el('progress').style.width = (current * 100) / needed + '%'
    el('shifter').hidden = !g.p.manual || g.foot
    const time = pad(g.clock / 60) + ':' + pad(g.clock % 60)
    if (time !== this.time) {
      this.time = time
      el('time').innerHTML = weather(g.period) + time
    }
    txt('region', district(p.x, p.y))
    const { path, target } = guidance(g)
    drawMap(
      this.radar,
      { x: p.x, y: p.y, w: 180, h: 180, mini: true, scale: 0.046 },
      p,
      target,
      path,
      a?.ghost ? [a.ghost] : (a?.rivals ?? g.stopping?.race?.rivals ?? g.roamers),
    )
    el('gauge').hidden = g.foot
    if (!g.foot) {
      gauge(this.dial, g, this)
      txt('car', car.make + ' ' + car.code)
    }
    const foot = g.foot
    const button = (id) => label(g.p, id, this.pad)
    if (this.last !== foot || this.lastPad !== this.pad || this.manual !== g.p.manual) {
      this.lastPad = this.pad
      this.last = foot
      this.manual = g.p.manual
      el('radarBtn').title = 'World map (' + button('map') + ')'
      const driving = this.pad
        ? foot
          ? key('LS', 'Move', 'move')
          : key(button('s'), 'Brake', 'brake') + key(button('w'), 'Gas', 'move')
        : key(['w', 'a', 's', 'd'].map(button).join('|'), foot ? 'Move' : 'Drive', 'move')
      el('hints').innerHTML =
        driving +
        key(button(foot && !this.pad ? 'shift' : 'brake'), foot ? 'Run' : 'Drift', 'brake') +
        (!foot && g.p.manual ? key(button('down'), '−', 'down') + key(button('up'), '+', 'up') : '') +
        key(button('exit'), foot ? 'Enter' : 'Exit', 'exit') +
        key(button('use'), 'Use', 'use') +
        key(button('map'), 'Map', 'map')
      txt('horn', foot ? 'Wave' : 'Horn')
      el('half').hidden = foot
      txt('useBtn', foot ? 'Enter' : 'Exit')
      txt('brake', foot ? 'Run' : 'Drift')
    }
    const encounter = g.encounter
    el('encounter').hidden = !encounter
    if (encounter) {
      const key = !this.pad && matchMedia('(pointer:coarse)').matches ? 'Tap' : button('challenge')
      txt('encounter', key + '  •  Challenge ' + friends[encounter.driverId].name + '  /  1 vs 1')
    }
    let note = g.stopping?.race?.lead
      ? 'Lead complete  ·  Switching positions'
      : g.stopping
        ? 'Finish  ·  Braking'
        : g.ttl > 0
          ? g.toast
          : g.tip
            ? g.tip.kind === 'tofu' && !g.atTofu
              ? 'Park at Fujiwara Tofu'
              : g.tip.kind === 'garage' && !g.atGarage
                ? 'Park by the wrench at Kaze Motors'
                : ['style', 'home', 'dealer'].includes(g.tip.kind) && !g.atShop(g.tip.id)
                  ? 'Slow down · ' + g.tip.name
                  : 'E  •  ' +
                    (g.tip.id === g.p.home ? 'Home · ' : g.tip.id === 'dealer' ? 'Dealership · ' : '') +
                    (g.tip.id === 'drift' && g.battleChoice
                      ? g.challenge(g.battleChoice).name
                      : g.tip.name) +
                    (g.tip.kind === 'meet'
                      ? ' · ' + (g.meetOpen(g.tip.id) ? 'Live now' : meetHours[g.tip.id].label)
                      : '')
            : foot && dist(car, p) < 110
              ? 'F  •  Enter ' + car.code
              : foot
                ? 'R  •  Return to car'
                : g.waypoint
                  ? (g.waypoint.name || 'Waypoint') +
                    '  ·  ' +
                    Math.round(dist(g.waypoint, p) / U) +
                    ' m'
                  : ''
    if (note && (this.pad || !matchMedia('(pointer:coarse)').matches)) {
      const labels = { E: button('use'), F: button('exit'), R: button('reset') }
      note = note
        .replace(/^([EFR])  •  /, (_, k) => labels[k] + '  •  ')
        .replace('press R to return', 'press ' + labels.R + ' to return')
    } else if (note && matchMedia('(pointer:coarse)').matches) note = note.replace(/^[EFR]  •  /, '')
    txt('toast', note)
    el('toast').hidden = !note
    el('racing').hidden = !a
    el('drift').hidden = g.combo < 8
    if (g.combo >= 8) txt('drift', 'DRIFT  ' + Math.floor(g.combo) + '  ×' + g.mult.toFixed(1))
    el('count').hidden = !a || a.elapsed > 0.6
    if (a) {
      const e = a.e
      if (e.mountain) {
        el('racing').innerHTML = mountainDisplay(a)
        txt('count', a.count > 0 ? Math.ceil(a.count) : 'GO!')
        return
      }
      if (a.open) {
        const distance = Math.round(a.remaining / U) + ' m'
        const detail = e.rivals
          ? 'P' + a.rank + ' · vs ' + a.rivals[0].name
          : (a.elapsed > e.par ? 'Late' : Math.ceil(e.par - a.elapsed) + 's') + ' · ' + a.condition + '%'
        el('racing').innerHTML =
          '<span>' +
          a.target.name +
          '</span><b class="position">' +
          detail +
          '</b><strong>' +
          distance +
          '</strong>'
        txt('count', a.count > 0 ? Math.ceil(a.count) : 'GO!')
        return
      }
      const score = e.id === 'north' ? a.best + ' KM/H' : formatTime(a.elapsed)
      el('racing').innerHTML =
        e.name +
        (e.rivals ? '<b class="position">P' + a.rank + ' / ' + (a.rivals.length + 1) + '</b>' : '') +
        '<strong>' +
        score +
        '</strong>' +
        Math.floor((100 * (a.along - e.grid)) / (e.len - 155 - e.grid)) +
        '%'
      txt('count', a.count > 0 ? Math.ceil(a.count) : 'GO!')
    }
  }
}
