import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.js'
import { Controller } from '../src/gamepad.js'
import { createKonamiCode } from '../src/konami.js'

const keys = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'KeyB',
  'KeyA',
]

test('The Konami Code grants one million yen per full entry and saves each award', () => {
  const saves = new Map()
  const storage = { setItem: saves.set.bind(saves), getItem: saves.get.bind(saves) }
  const fx = { play() {} }
  const g = new Game(fx, storage)
  const enter = createKonamiCode(g)
  const initial = g.p.money
  for (const wrong of ['KeyX', null, 'ArrowDown']) {
    keys.slice(0, 8).forEach(enter)
    enter(wrong)
    keys.slice(8).forEach(enter)
    assert.equal(g.p.money, initial)
  }
  for (let i = 1; i <= 2; i++) {
    keys.slice(0, -1).forEach(enter)
    assert.equal(g.p.money, initial + (i - 1) * 1_000_000)
    assert.ok(enter('KeyA'))
    assert.equal(enter('KeyA'), false)
    assert.equal(g.p.money, initial + i * 1_000_000)
    assert.equal(new Game(fx, storage).p.money, g.p.money)
    assert.match(g.toast, /\+¥1,000,000/)
  }
})

test('D-pad and face button presses count once each, including across map opening and closing', () => {
  const g = new Game({ play() {} })
  const enter = createKonamiCode(g)
  const initial = g.p.money
  const ctl = new Controller()
  const pad = { index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array(16).fill(null) }
  let time = 0
  for (const button of [12, 12, 13, 13, 14, 15, 14, 15, 1, 0]) {
    pad.buttons[button] = { pressed: true, value: 1 }
    const input = ctl.poll([pad], g, time)
    enter(input.pressed)
    if (input.action === 'map') g.mode = 'map'
    if (input.action === 'back') g.mode = ''
    assert.equal(ctl.poll([pad], g, time + 400).pressed, 0)
    pad.buttons[button] = null
    assert.equal(ctl.poll([pad], g, time + 500).pressed, 0)
    time += 600
  }
  assert.equal(g.p.money, initial + 1_000_000)
})
