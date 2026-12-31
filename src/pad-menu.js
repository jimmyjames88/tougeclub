import { el } from './hud.js'

// Measure the actual layout so the same controls work on the stacked phone
// panels and the two-column desktop panels.
function neighbor(current, buttons, direction) {
  const vertical = direction === 'up' || direction === 'down'
  const forward = direction === 'down' || direction === 'right'
  const [lo, hi, side, end] = vertical
    ? ['top', 'bottom', 'left', 'right']
    : ['left', 'right', 'top', 'bottom']
  const a = current.getBoundingClientRect()
  let best,
    distance = Infinity
  for (const b of buttons) {
    if (b === current) continue
    const r = b.getBoundingClientRect()
    const gap = forward ? r[lo] - a[hi] : a[lo] - r[hi]
    if (gap < -1) continue
    const offset = Math.max(0, r[side] - a[end], a[side] - r[end])
    const centers = Math.abs((r[side] + r[end] - a[side] - a[end]) / 2)
    const score = gap + offset * 3 + centers * 0.3
    if (score < distance) {
      best = b
      distance = score
    }
  }
  return best
}
const defaults = {
  pause: 'resume',
  map: 'pin:',
  sprint: 'stake:',
  tofu: 'deliver:',
  garage: 'part:',
  collection: 'inspect:',
  home: 'buyHouse',
  dealer: 'inspect:',
  style: 'category:',
  meet: 'venue:',
  friends: 'friend:',
  results: 'resume',
  settings: 'bind:key:w',
}
const after = {
  battle: ['start:', 'nav', 'resume'],
  restart: ['cancelRetry'],
  rematch: ['cancelRetry'],
  stake: ['launch'],
  cancelRetry: ['resume'],
  settings: ['bind:key:w'],
  inspect: ['buy', 'trade', 'drive', 'nav:'],
  trade: ['cancelTrade'],
  confirmTrade: ['inspect:'],
  cancelTrade: ['trade'],
  drive: ['inspect:'],
  part: ['install:', 'stage:'],
  stage: ['install:'],
  buy: ['inspect:'],
  try: ['equip'],
  equip: ['try:'],
  category: ['try:'],
  pin: [
    'stake:',
    'launch',
    'tofu',
    'start',
    'meet:',
    'dealer:',
    'style:',
    'home:',
    'nav',
    'nav:',
    'garage',
    'resume',
  ],
  venue: ['waitMeet:', 'nav:', 'hello:', 'friends:'],
  friend: ['cruise'],
  repaint: ['swatch:'],
}
function pick(buttons, ids) {
  for (const id of ids) {
    const matches = buttons.filter((b) =>
      id.endsWith(':') ? b.dataset.a.startsWith(id) : b.dataset.a === id,
    )
    if (matches.length) return matches.find((b) => b.classList.contains('selected')) || matches[0]
  }
}

// Menus rebuild their DOM after a selection. Remember actions, never stale buttons.
export class PadMenu {
  constructor(menu) {
    this.menu = menu
  }
  clear() {
    this.focused?.classList.remove('pad-focus')
    this.focused = null
    this.cursor?.remove()
    this.cursor = null
    el('padHelp').hidden = true
  }
  focus(b) {
    this.focused?.classList.remove('pad-focus')
    this.focused = b
    if (!b) return
    b.classList.add('pad-focus')
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  sync(prefer = []) {
    const mode = this.menu.g.mode,
      labels = this.menu.hud.pad
    if (!mode || !labels) {
      this.clear()
      return
    }
    if (this.focused?.isConnected && this.mode === mode && !prefer.length) return
    this.mode = mode
    this.clear()
    const help = el('padHelp')
    help.hidden = false
    const hint = (key, action) => '<span><kbd>' + key + '</kbd> ' + action + '</span>'
    // Inside a building, shoulders stay within its local categories.
    const selector = this.menu.site
      ? '#page .tabs [data-a^="garagePage:"], #page .tabs [data-a^="category:"]'
      : '#tabs [data-a]:not(.close)'
    this.tabs = [...document.querySelectorAll(selector)]
    help.innerHTML =
      hint('D-pad', 'Move') +
      hint(labels.south, 'Select') +
      hint(labels.east, 'Back') +
      (this.tabs.length > 1 ? hint(labels.lb + ' / ' + labels.rb, 'Tabs') : '') +
      (['map', 'sprint'].includes(mode) && !this.menu.g.activity ? hint('RS', 'Map cursor') : '')
    this.buttons = [...el('page').querySelectorAll('button[data-a]:enabled')]
    const initial = mode === 'map' && this.menu.battle ? after.battle : [defaults[mode]]
    this.focus(pick(this.buttons, [...prefer, ...initial]) || this.buttons[0])
  }
  moveCursor(rx, ry, dt) {
    const map = el('bigMap')
    if (!this.cursor) {
      this.focused.classList.remove('pad-focus')
      this.cursor = document.createElement('span')
      this.cursor.className = 'map-cursor'
      map.parentElement.append(this.cursor)
      this.x = this.y = 0.5
    }
    this.x = Math.min(1, Math.max(0, this.x + rx * dt * 0.72))
    this.y = Math.min(1, Math.max(0, this.y + ry * dt * 0.8))
    this.cursor.style.left = this.x * 100 + '%'
    this.cursor.style.top = this.y * 100 + '%'
    this.cursor.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  update({ action, move, rx, ry }, dt) {
    this.sync()
    const menu = this.menu
    if (!this.focused) return
    if (action === 'back' && (menu.confirmRestart || this.mode === 'settings')) {
      menu.handle(menu.confirmRestart ? 'cancelRetry' : 'pause')
      this.sync()
      return
    }
    if (action === 'back' && this.cursor) {
      this.cursor.remove()
      this.cursor = null
      this.focus(this.focused)
      return
    }
    if (action === 'back' && menu.tradeIn) {
      menu.handle('cancelTrade')
      this.sync(['trade'])
      return
    }
    if (action === 'back' && this.mode === 'collection') {
      menu.open('home', menu.g.p.home)
      this.sync(['collection'])
      return
    }
    if (action === 'back' || action === 'resume') {
      menu.close()
      this.clear()
      return
    }
    if (action === 'next' || action === 'prev') {
      const tabs = this.tabs
      if (tabs.length < 2) return
      const i = tabs.findIndex((b) => b.matches('.active,.selected'))
      const id = tabs[(i + (action === 'prev' ? -1 : 1) + tabs.length) % tabs.length].dataset.a
      menu.handle(id)
      this.sync(menu.site ? [id] : [])
    } else if (action === 'map') {
      menu.handle(this.mode === 'map' ? 'resume' : 'map')
      this.sync()
    } else if (action === 'accept') {
      if (this.cursor) {
        menu.selectPoint(this.x, this.y)
        this.sync(after.pin)
      } else {
        const id = this.focused.dataset.a
        const [cmd, value] = id.split(':')
        menu.handle(id)
        const target =
          cmd === 'garagePage'
            ? {
                tune: 'part:',
                ecu: menu.g.c.ecu ? 'preset:' : 'install:ecu',
                body: 'part:',
                paint: 'swatch:',
                wheels: 'wheel:',
              }[value]
            : null
        if (cmd === 'hello') this.sync(['friends:' + value])
        else if (cmd === 'install' && value === 'ecu') this.sync(['preset:', 'garagePage:ecu'])
        else if (cmd === 'step') this.sync([id, 'step:' + value + ':' + -Number(id.split(':')[2])])
        else if (cmd === 'applyMap') this.sync(['preset:'])
        else if (cmd === 'install') this.sync(['part:' + value, 'part:', 'garagePage:tune'])
        else this.sync([...(target ? [target] : after[cmd] || []), id])
      }
    } else if (move) {
      this.cursor?.remove()
      this.cursor = null
      this.focus(neighbor(this.focused, this.buttons, move) || this.focused)
    } else if (['map', 'sprint'].includes(this.mode) && !menu.g.activity && (rx || ry)) {
      this.moveCursor(rx, ry, dt)
    }
  }
}
