import { binding, actions } from './controls.js'
// W3C standard gamepad positions. Read analog triggers by value even when
// their digital "pressed" flag is still false.
const xbox = {
  south: 'A',
  east: 'B',
  west: 'X',
  north: 'Y',
  lb: 'LB',
  rb: 'RB',
  lt: 'LT',
  rt: 'RT',
  view: 'View',
  start: 'Menu',
}
const sony = {
  south: 'Cross',
  east: 'Circle',
  west: 'Square',
  north: 'Triangle',
  lb: 'L1',
  rb: 'R1',
  lt: 'L2',
  rt: 'R2',
  view: 'Share',
  start: 'Options',
}
const menuButtons = [
  [9, 'resume'],
  [1, 'back'],
  [8, 'map'],
  [4, 'prev'],
  [5, 'next'],
  [0, 'accept'],
]
const down = (bits, n) => !!(bits & (1 << n))
const bounded = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0)
function axis(v, dead = 0.14) {
  const x = bounded(v)
  return Math.abs(x) <= dead ? 0 : (Math.sign(x) * (Math.abs(x) - dead)) / (1 - dead)
}
function trigger(b) {
  const value = bounded(b?.value ?? (b?.pressed ? 1 : 0))
  return value <= 0.015 ? 0 : value
}
function read(pad) {
  const { buttons, axes } = pad
  let bits = 0
  for (let i = 0; i < 16; i++) if (buttons[i]?.pressed || buttons[i]?.value > 0.5) bits |= 1 << i
  const x = axis(axes[0]),
    y = axis(axes[1]),
    rx = axis(axes[2], 0.2),
    ry = axis(axes[3], 0.2)
  const throttle = trigger(buttons[7]),
    brake = trigger(buttons[6])
  const values = {}
  for (let n = 0; n < 16; n++)
    values['B' + n] = n === 6 ? brake : n === 7 ? throttle : Number(down(bits, n))
  for (const [n, v] of [x, y, rx, ry].entries()) {
    values['A' + n + '+'] = Math.max(0, v)
    values['A' + n + '-'] = Math.max(0, -v)
  }
  return {
    values,
    bits,
    x,
    y,
    rx,
    ry,
    throttle,
    brake,
    active: !!(x || y || rx || ry || throttle || brake || bits),
  }
}
function direction({ bits, x, y }) {
  if (down(bits, 12)) return 'up'
  if (down(bits, 13)) return 'down'
  if (down(bits, 14)) return 'left'
  if (down(bits, 15)) return 'right'
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.45) return ''
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left'
  return y > 0 ? 'down' : 'up'
}

export function browserPads() {
  try {
    return navigator.getGamepads?.() ?? []
  } catch {
    return []
  }
}

export class Controller {
  constructor() {
    this.index = null
    this.previous = 0
    this.activeCodes = new Set()
    this.labels = null
    this.blocked = new Set()
    this.arrow = ''
  }
  release() {
    if (this.index !== null && this.held) this.blocked.add(this.index)
    this.index = null
    this.previous = 0
    this.activeCodes = new Set()
    this.labels = null
    this.held = false
    this.arrow = ''
  }
  poll(pads, game, now, focused = true) {
    let input
    const present = new Set()
    for (const pad of pads) {
      if (
        !pad ||
        pad.connected === false ||
        (pad.mapping !== 'standard' && (pad.buttons.length < 16 || pad.axes.length < 4))
      )
        continue
      const index = pad.index
      present.add(index)
      const state = read(pad)
      if (!state.active) this.blocked.delete(index)
      else if (!focused) this.blocked.add(index)
      if (!focused || this.blocked.has(index)) continue
      if (this.index === null && state.active) {
        this.index = index
        this.labels = /054c|dualsense|dualshock|playstation|sony/i.test(pad.id) ? sony : xbox
      }
      if (this.index === index) input = state
    }
    for (const index of this.blocked) if (!present.has(index)) this.blocked.delete(index)
    if (!input) {
      const disconnected = this.index !== null && !present.has(this.index)
      this.release()
      if (disconnected) this.blocked.clear()
      return { disconnected }
    }
    const { bits, x, y, rx, ry, throttle, brake } = input
    const pressed = bits & ~this.previous
    // A held button must not activate the control that replaces it.
    this.previous = bits
    this.held = input.active
    const fresh = []
    for (const [code, value] of Object.entries(input.values)) {
      if (value < 0.28) this.activeCodes.delete(code)
      if (value > 0.55 && !this.activeCodes.has(code)) {
        this.activeCodes.add(code)
        fresh.push(code)
      }
    }
    const action = menuButtons.find(([n]) => down(pressed, n))?.[1]
    if (!game.mode) {
      this.arrow = direction(input)
      this.repeatAt = Infinity
      const code = (id) => binding(game.p, 'pad', id)
      const val = (id) => input.values[code(id)] || 0
      const hit = (id) => fresh.includes(code(id))
      let event = actions.slice(actions.indexOf('use')).find(hit)
      if (!event && fresh.includes('B12') && !actions.some((id) => code(id) === 'B12')) event = 'map'
      if (!event && fresh.includes('B10') && !actions.some((id) => code(id) === 'B10')) event = 'horn'
      if (event === 'challenge' && !game.encounter) event = undefined
      const gas = val('w'),
        stop = val('s')
      return {
        pressed,
        action: event,
        throttle: gas,
        brake: stop,
        keys: {
          h: val('d') - val('a'),
          v: game.foot && y ? -y : gas - stop,
          brake: !game.foot && val('brake') > 0.5,
          shift: val('shift') > 0.5 || (game.foot && val('brake') > 0.5),
          gearStep: Number(hit('up')) - Number(hit('down')),
        },
      }
    }
    const arrow = direction(input)
    let move
    if (arrow && (arrow !== this.arrow || now >= this.repeatAt)) {
      move = arrow
      this.repeatAt = now + (arrow === this.arrow ? 130 : 360)
    }
    this.arrow = arrow
    return { pressed, action, move, rx, ry, capture: fresh[0] }
  }
}
