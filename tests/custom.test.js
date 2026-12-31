import assert from 'node:assert/strict'
import test from 'node:test'
import { drive, stock, newCar, finishes, lights, wheels } from '../src/drive.js'
import { Game, place } from '../src/game.js'
import { progress, threshold } from '../src/progression.js'
import { assign, binding, keyAction } from '../src/controls.js'
import { Controller } from '../src/gamepad.js'

const game = () =>
  new Game(
    { play() {} },
    {
      getItem() {
        return this.data
      },
      setItem(k, v) {
        this.data = v
      },
    },
  )

test('Mid-range throttle demand selects a lower gear and lifting does not hunt', () => {
  const run = (v) => {
    const c = { ...newCar(stock('hachi')), gear: 3, a: 0, vy: -65 / 3.6 }
    drive(c, { v, h: 0 }, 1 / 120)
    return c
  }
  const c = run(1)
  assert.equal(c.gear, 2)
  assert.equal(run(0.25).gear, 3)
  for (let i = 0; i < 32; i++) drive(c, { v: 0, h: 0 }, 1 / 120)
  assert.equal(c.gear, 2)
})

test('Manual holds the selected gear, rejects over-revs and allows a safe downshift', () => {
  const c = { ...newCar(stock('hachi')), gear: 3, a: 0, vy: -83 / 3.6 }
  const shift = (gearStep) => drive(c, { v: 1, h: 0, gearStep }, 1 / 120, true, true)
  shift(-1)
  assert.equal(c.gear, 3)
  c.vy = -60 / 3.6
  shift(0)
  assert.equal(c.gear, 3)
  shift(-1)
  assert.equal(c.gear, 2)
  for (let i = 0; i < 30; i++) shift(0)
  shift(1)
  assert.equal(c.gear, 3)
})

test('Right stick shifts once per flick and rebinding swaps actions in each saved layout', () => {
  const g = game(),
    controller = new Controller()
  const pad = {
    index: 0,
    mapping: 'standard',
    buttons: Array.from({ length: 16 }, () => ({ value: 0 })),
    axes: [0, 0, 0, 0],
  }
  const stick = (y) => {
    pad.axes[3] = y
    return controller.poll([pad], g, 0).keys.gearStep
  }
  assert.equal(stick(-1), 1)
  assert.equal(stick(-1), 0)
  assert.equal(stick(-0.55), 0)
  assert.equal(stick(-1), 0)
  assert.equal(stick(0), 0)
  assert.equal(stick(1), -1)
  assign(g.p, 'key', 'up', 'KeyE')
  assign(g.p, 'pad', 'up', 'B7')
  g.p.manual = true
  g.save()
  const p = new Game(g.fx, g.storage).p
  assert.equal(p.manual, true)
  assert.equal(keyAction(p, 'KeyE'), 'up')
  assert.equal(keyAction(p, 'KeyI'), 'use')
  assert.equal(binding(p, 'pad', 'w'), 'A3-')
  assert.equal(stick(-1), 0)
  pad.buttons[7].value = 1
  assert.equal(stick(0), 1)
})

test('Increasing RP steps unlock cars and stages while paid stages stay available', () => {
  for (let level = 1; level <= 50; level++) {
    const rp = threshold(level),
      step = progress(rp)
    assert.equal(step.level, level)
    assert.equal(step.current, 0)
    assert.equal(progress(rp + step.needed - 1).level, level)
    assert.equal(progress(rp + step.needed).needed, step.needed + 120)
  }
  const g = game()
  g.p.money = 1e7
  g.reset(place('garage'))
  assert.match(g.upgrade('engine'), /installed/)
  assert.match(g.upgrade('engine'), /level 3/)
  g.p.rep = 400
  g.upgrade('tires')
  assert.match(g.upgrade('tires'), /installed/)
  assert.match(g.upgrade('tires'), /level 4/)
  g.p.rep = 920
  assert.match(g.upgrade('engine'), /installed/)
  assert.match(g.upgrade('engine'), /level 5/)
  g.p.rep = 0
  const cash = g.p.money
  g.upgrade('engine', null, 0)
  assert.match(g.upgrade('engine', null, 2), /installed/)
  g.reset(place('dealer'))
  assert.match(g.choose('skyline', 'hachi'), /level 5/)
  assert.equal(g.p.money, cash)
  assert.equal(g.p.car, 'hachi')
  g.p.rep = threshold(5)
  g.choose('skyline', 'hachi')
  assert.equal(g.p.car, 'skyline')
})

test('Custom wheels, lights, kits and spoilers persist per car and refit free', () => {
  const g = game()
  g.p.money = 1e7
  g.reset(place('garage'))
  for (const id of ['lip', 'wide', 'duck', 'gtwing', 'glow']) g.upgrade(id)
  assert.equal(g.c.lip + g.c.duck, 0)
  assert.equal(g.c.wide + g.c.gtwing, 2)
  const fit = { rim: finishes[3], neon: lights[4], wheelSize: 17 }
  assert.equal(wheels.length, 7)
  for (let wheel = 1; wheel <= 6; wheel++) g.upgrade('wheels', { ...fit, wheel })
  const cash = g.p.money
  for (const id of ['lip', 'duck']) g.upgrade(id)
  g.upgrade('wheels', { ...fit, wheel: 4, wheelSize: 14 })
  g.upgrade('wheels', { ...fit, wheel: 2, wheelSize: 48 })
  const { c, p } = new Game(g.fx, g.storage)
  assert.equal(p.money, cash)
  assert.equal(c.lip + c.duck + c.glow, 3)
  assert.equal(c.wide + c.gtwing, 0)
  assert.equal(c.wheelSize, 14)
  assert.equal(c.wheel, 4)
  assert.equal(c.neon, fit.neon)
  assert.equal(c.rim, fit.rim)
})
