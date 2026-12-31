import { keyAction } from './controls.js'
import { browserPads, Controller } from './gamepad.js'
import { PadMenu } from './pad-menu.js'
import { Game } from './game.js'
import { createKonamiCode } from './konami.js'
import { AudioFX } from './fx.js'
import { Hud, el } from './hud.js'
import { Menu } from './menu.js'
import { Scene } from './render.js'
import { dist, friends } from './city.js'

const fx = new AudioFX()
let storage
try {
  storage = localStorage
} catch {}
const game = new Game(fx, storage)
fx.mute(game.p.muted)
const scene = new Scene(el('world'), game),
  hud = new Hud(game),
  menu = new Menu(game, hud, scene)
const held = new Set()
let gearStep = 0
const controller = new Controller()
const padMenu = new PadMenu(menu)
const konami = createKonamiCode(game)
function enterCode(input) {
  if (!konami(input)) return false
  hud.draw()
  if (game.mode) menu.render(true)
  return true
}
let focused = true
function updatePrompts() {
  if (hud.pad === controller.labels) return
  hud.pad = controller.labels
  document.body.classList.toggle('using-pad', !!hud.pad)
  if (el('bindings')) el('bindings').innerHTML = menu.bindings()
  if (!hud.pad) padMenu.clear()
  else {
    menu.disconnected = false
    document.querySelector('.pad-lost')?.remove()
  }
}
function useLocal() {
  controller.release()
  updatePrompts()
}
function readController(now, dt) {
  const input = controller.poll(browserPads(), game, now, focused)
  if (input.disconnected) konami(null)
  if (input.disconnected && !game.mode && game.started) {
    clear()
    menu.disconnected = true
    menu.open('pause')
  }
  if (controller.labels && !hud.pad) {
    clear()
    ready()
  }
  updatePrompts()
  if (!hud.pad) return
  if (menu.capture) {
    if (menu.capture.device === 'key' && input.action === 'back') menu.bind()
    else if (input.capture && menu.capture.device === 'pad') {
      menu.bind(input.capture)
      padMenu.sync(['bind:pad:' + menu.lastBound])
    }
    return
  }
  if (input.pressed && enterCode(input.pressed)) return
  hud.throttle = input.throttle || 0
  hud.brake = input.brake || 0
  if (game.mode) {
    padMenu.update(input, dt)
    return
  }
  if (input.action) {
    action(input.action)
    if (game.mode) padMenu.sync()
    if (game.mode || input.action === 'exit' || input.action === 'reset') return
  }
  return input.keys
}
function clear() {
  gearStep = 0
  held.clear()
  document.querySelectorAll('.held').forEach((b) => b.classList.remove('held'))
}
function ready() {
  game.started = true
  fx.start()
}
function action(id) {
  ready()
  if (game.stopping) return
  if (!game.mode && id === 'pause') id = 'map'
  if (!game.mode && (id === 'up' || id === 'down')) {
    gearStep = id === 'up' ? 1 : -1
    return
  }
  if (id === 'challenge') {
    const encounter = game.encounter
    if (encounter) {
      clear()
      menu.open('sprint', encounter.driverId)
    }
    return
  }
  if (id === 'audio') {
    fx.mute(!fx.muted)
    game.p.muted = fx.muted
    game.save()
    if (game.mode) menu.render(true)
    return
  }
  if (game.mode) {
    clear()
    menu.handle(game.mode === id ? 'resume' : id)
    return
  }
  if (id === 'move' || id === 'brake') return
  if (id === 'reset') {
    if (game.foot) {
      game.foot = false
      game.emote = 0
    } else game.reset()
    scene.snap(game)
    game.notice(game.activity ? 'Reset  +3 s' : 'Back behind the wheel')
  } else if (id === 'exit') game.enter()
  else if (id === 'time') {
    const times = ['auto', 'day', 'sunset', 'night']
    game.p.time = times[(times.indexOf(game.p.time) + 1) % times.length]
    game.refreshSocial()
    game.notice('Time  •  ' + (game.p.time === 'auto' ? 'Cycle' : game.p.time))
    game.save()
  } else if (id === 'horn') {
    if (game.foot) game.wave()
    else fx.play('horn')
  } else if (id === 'use') {
    const tip = game.tip
    if (tip) {
      clear()
      menu.open(tip.kind === 'race' ? 'map' : tip.kind, tip.id)
    } else if (game.encounter) action('challenge')
    else if (game.foot) {
      if (dist(game.driver, game.c) > 114) action('reset')
      else game.enter()
    } else if (game.activity)
      game.notice(
        game.activity.open
          ? 'Reach the gold circle · ' + game.activity.target.name
          : 'Drive through the gold gates',
      )
    else {
      clear()
      menu.open('map')
    }
  } else {
    clear()
    menu.handle(id)
  }
}
const continuous = ['w', 's', 'a', 'd', 'brake', 'shift']
window.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return
  if (menu.capture) {
    ev.preventDefault()
    if (ev.repeat) return
    if (ev.code === 'Escape') menu.bind()
    else if (menu.capture.device === 'key' && /^[A-Za-z0-9]+$/.test(ev.code)) menu.bind(ev.code)
    return
  }
  const id = keyAction(game.p, ev.code)
  if (id || ev.code === 'Escape') useLocal()
  if (!ev.repeat && enterCode(ev.code)) {
    ev.preventDefault()
    return
  }
  if (ev.code === 'Escape') {
    if (!ev.repeat)
      action(
        game.mode
          ? menu.confirmRestart
            ? 'cancelRetry'
            : game.mode === 'settings'
              ? 'pause'
              : 'resume'
          : 'map',
      )
    return
  }
  if (!id) return
  if (game.mode && !['pause', 'map', 'audio'].includes(id)) return
  ev.preventDefault()
  if (ev.repeat) return
  if (continuous.includes(id)) {
    ready()
    held.add(id)
  } else action(id)
})
window.addEventListener('keyup', (ev) => held.delete(keyAction(game.p, ev.code)))
document.addEventListener('click', (ev) => {
  useLocal()
  const b = ev.target.closest('[data-a]')
  if (menu.capture && b?.dataset.a !== 'cancelBind') return
  if (b) {
    action(b.dataset.a)
    b.blur()
  } else if (ev.target === el('overlay')) action('resume')
})
document.addEventListener('pointerdown', (ev) => {
  if (!game.mode) useLocal()
  const b = ev.target.closest('[data-k],[data-a=move],[data-a=brake]')
  if (game.mode || !b) return
  ready()
  const key = b.dataset.k || (b.dataset.a === 'move' ? 'w' : 'brake')
  held.add(key)
  b.classList.add('held')
  b.setPointerCapture(ev.pointerId)
  b.onlostpointercapture = () => {
    held.delete(key)
    b.classList.remove('held')
  }
})
el('world').addEventListener('pointerdown', (ev) => {
  if (game.mode) return
  ready()
  const x = (ev.clientX - innerWidth / 2) / scene.zoom + scene.x,
    y = (ev.clientY - innerHeight * 0.526) / scene.zoom + scene.y
  const rival = game.roamers.find((v) => game.canSprint(v.driverId) && dist(v, { x, y }) < 62)
  if (rival) {
    clear()
    menu.open('sprint', rival.driverId)
    return
  }
  const i = friends.findIndex((q, i) => game.attending(i) && dist(q, { x, y }) < 49)
  if (i >= 0) {
    clear()
    menu.open('meet', i)
  }
})
window.addEventListener('contextmenu', (e) => e.preventDefault())
window.addEventListener('pagehide', () => game.save())
window.addEventListener('focus', () => {
  focused = true
})
window.addEventListener('blur', () => {
  focused = false
  konami(null)
  useLocal()
  clear()
  if (!game.mode && game.started) menu.open('pause')
})
let prev = 0,
  last = 0
function frame(now) {
  const dt = Math.min(0.082, (now - prev) / 1000)
  prev = now
  const padKeys = readController(now, dt)
  if (!game.mode) {
    const k = padKeys || {
      gearStep,
      h: +held.has('d') - held.has('a'),
      v: +(held.has('w') || held.has('half')) - held.has('s'),
      brake: held.has('brake'),
      shift: held.has('shift') || held.has('half') || (game.foot && held.has('brake')),
    }
    const n = Math.max(1, Math.ceil(dt * 120))
    gearStep = 0
    for (let i = 0; i < n; i++) {
      game.tick(dt / n, k)
      k.gearStep = 0
    }
    game.audio(k)
    if (game.mode) {
      clear()
      menu.open(game.mode)
    }
    scene.draw(game, dt)
    if (!last || now - last > 27) {
      hud.draw()
      last = now
    }
  }
  requestAnimationFrame(frame)
}
Promise.allSettled([...document.fonts].map((f) => f.load())).then(() => requestAnimationFrame(frame))
