import test from 'node:test'
import assert from 'node:assert/strict'
import { Controller } from '../src/gamepad.js'
import { Game } from '../src/game.js'

function setup() {
  const pad = {
    id: 'Xbox Controller',
    index: 1,
    mapping: 'standard',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  }
  const ctl = new Controller()
  const game = { mode: '', foot: false }
  const press = (n, value = 1) => {
    pad.buttons[n] = { value, pressed: value > 0.5 }
  }
  const sample = (t = 0, focus = true) => ctl.poll([null, pad], game, t, focus)
  return { pad, ctl, game, press, sample }
}

test('Right trigger feeds continuous throttle through input, physics and engine audio', () => {
  const { press, sample } = setup()
  const levels = [0.05, 0.19, 0.38, 0.5, 0.62, 0.93, 1, 0.6, 0.08, 0]
  for (const level of levels) {
    press(7, level)
    const input = sample()
    assert.equal(input.throttle, level)
    assert.equal(input.keys.v, level)
    assert.equal(input.keys.shift, false)
    let engine
    const sim = new Game({
      play() {},
      update(data) {
        engine = data
      },
    })
    sim.started = true
    sim.tick(1 / 120, input.keys)
    sim.audio(input.keys)
    assert.equal(sim.c.throttle, level)
    assert.equal(engine.throttle, level)
  }
})

test('Brake and throttle cancel by pressure and remain readable separately', () => {
  const { press, sample } = setup()
  press(6, 0.25)
  assert.equal(sample().keys.v, -0.25)
  press(7, 0.75)
  const input = sample()
  assert.equal(input.keys.v, 0.5)
  assert.equal(input.brake, 0.25)
  assert.equal(input.throttle, 0.75)
  press(6, 0.75)
  assert.equal(sample().keys.v, 0)
  press(7, 0)
  press(6, 1)
  assert.equal(sample().keys.v, -1)
})

test('Idle sticks stay quiet and the south button switches from handbrake to sprint on foot', () => {
  const { pad, press, sample, ctl, game } = setup()
  pad.axes = [0.12, -0.08, 0.1, -0.15]
  press(7, 0.01)
  assert.equal(sample().keys, undefined)
  assert.equal(ctl.labels, null)
  pad.axes = [0.57, -1, 0, 0]
  press(7, 0)
  press(0)
  const driving = sample().keys
  assert.ok(Math.abs(driving.h - 0.5) < 1e-8)
  assert.equal(driving.v, 0)
  assert.ok(driving.brake)
  game.foot = true
  const walking = sample().keys
  assert.ok(walking.shift && !walking.brake)
  assert.equal(walking.v, 1)
  pad.axes[0] = -1
  assert.equal(sample().keys.h, -1)
})

test('Bumpers switch tabs only inside menus and cannot open a shop', () => {
  const { game, press, sample } = setup()
  for (const [button, action] of [
    [4, 'prev'],
    [5, 'next'],
  ]) {
    for (const [mode, foot] of [
      ['', false],
      ['', true],
      ['map', false],
      ['garage', false],
      ['style', true],
    ]) {
      Object.assign(game, { mode, foot })
      press(button)
      assert.equal(sample().action, mode ? action : undefined)
      press(button, 0)
      sample()
    }
  }
})

test('Menu actions fire once per press and held road shortcuts do not move the menu', () => {
  const { game, press, sample } = setup()
  press(12)
  assert.equal(sample().action, 'map')
  game.mode = 'map'
  assert.equal(sample(500).move, undefined)
  press(12, 0)
  sample(600)
  press(13)
  assert.equal(sample(610).move, 'down')
  assert.equal(sample(800).move, undefined)
  assert.equal(sample(1000).move, 'down')
  press(13, 0)
  press(0)
  assert.equal(sample(1100).action, 'accept')
  assert.equal(sample(2100).action, undefined)
  press(0, 0)
  press(5)
  assert.equal(sample(2200).action, 'next')
  game.mode = 'garage'
  assert.equal(sample(2300).action, undefined)
  press(1)
  assert.equal(sample(2500).action, 'back')
  game.mode = ''
  assert.equal(sample(2600).action, undefined)
})

test('Controller loss releases pedals, only pauses once and permits reconnect on a different slot', () => {
  const { pad, press, sample, ctl } = setup()
  press(7)
  assert.equal(sample().keys.v, 1)
  assert.equal(ctl.labels.rt, 'RT')
  pad.connected = false
  assert.deepEqual(sample(), { disconnected: true })
  assert.equal(ctl.labels, null)
  assert.equal(ctl.poll([], {}, 50).disconnected, false)
  pad.connected = true
  pad.index = 0
  pad.id = 'Wireless Controller (Vendor: 054c)'
  press(7, 0.35)
  assert.equal(ctl.poll([pad], {}, 100).keys.v, 0.35)
  assert.equal(ctl.labels.rt, 'R2')
})

test('Background input and input held across keyboard takeover require release', () => {
  const { ctl, press, sample } = setup()
  press(9)
  assert.equal(sample(0, false).action, undefined)
  assert.equal(sample(20).action, undefined)
  press(9, 0)
  sample(40)
  press(9)
  assert.equal(sample(60).action, 'pause')
  ctl.release()
  assert.equal(sample(80).action, undefined)
  press(9, 0)
  sample(100)
  press(3)
  assert.equal(sample(120).action, 'exit')
})
