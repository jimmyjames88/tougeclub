import test from 'node:test'
import assert from 'node:assert/strict'
import { AudioFX } from '../src/fx.js'
import { Game } from '../src/game.js'
import { catalog, newCar, stock } from '../src/drive.js'

// Observe the Web Audio targets and one-shot envelopes without audio hardware.
function setup(type, turbo = 0) {
  const fx = new AudioFX()
  fx.ctx = { currentTime: 0, createPeriodicWave() {} }
  const param = () => ({
    value: 0,
    setTargetAtTime(n) {
      this.value = n
    },
  })
  for (const name of [
    'motor',
    'intake',
    'exhaust',
    'whine',
    'road',
    'compressor',
    'squeal',
    'rubber',
    'master',
  ]) {
    fx[name] = { source: { setPeriodicWave() {} }, pitch: param(), gain: param() }
  }
  const sounds = []
  fx.burst = (...args) => sounds.push(args)
  const g = new Game(fx)
  g.started = true
  g.c = newCar({ ...stock(type), turbo })
  Object.assign(g.c, { gear: 2, throttle: 1, rpm: 6500 })
  function run(n = 1, car = {}) {
    Object.assign(g.c, car)
    for (let i = 0; i < n; i++) {
      fx.ctx.currentTime += 0.025
      g.audio({})
    }
  }
  return { g, fx, run, sounds }
}

test('Factory turbos and installed kits build boost, naturally aspirated engines stay unboosted', () => {
  for (const m of catalog) {
    for (const stage of m.factoryTurbo ? [0] : [0, 1, 2, 3]) {
      const { fx, run, sounds } = setup(m.type, stage)
      const equipped = !!(stage || m.factoryTurbo)
      run(40)
      assert.equal(fx.boost > 0.9, equipped, m.type)
      assert.equal(fx.compressor.gain.value > 0, equipped, m.type)
      run(1, { throttle: 0 })
      assert.equal(sounds.length > 0, equipped, m.type)
      const count = sounds.length
      run(40)
      assert.equal(sounds.length, count)
      assert.ok(fx.boost < 0.03)
    }
  }
})

test('Turbine spools with rpm and pedal pressure. A loaded upshift vents less than lifting off', () => {
  const { fx, run, sounds } = setup('gc8')
  run(30, { rpm: 1200 })
  assert.equal(fx.boost, 0)
  run(1, { rpm: 6500, throttle: 0.5 })
  const firstPitch = fx.whine.pitch.value
  assert.ok(fx.boost > 0 && fx.boost < 0.1)
  run(40)
  assert.ok(fx.boost > 0.45 && fx.boost <= 0.5)
  assert.ok(fx.whine.pitch.value > firstPitch)
  run(40, { throttle: 1 })
  run(1, { gear: 3 })
  const vents = () => sounds.filter(([type]) => type === 'bandpass')
  const shift = vents()
  assert.ok(shift.length > 0)
  run(40)
  run(1, { gear: 2 })
  assert.deepEqual(vents(), shift)
  run(40)
  run(1, { throttle: 0 })
  const lift = vents().slice(shift.length)
  assert.ok(lift[0][3] > shift[0][3])
  run(1, { gear: 3 })
  assert.equal(vents().length, shift.length + lift.length)
})

test('Pausing, muting, leaving the car, reversing and removing a kit cannot release stale boost', () => {
  for (const action of ['pause', 'mute', 'walk', 'reverse', 'remove', 'swap']) {
    const { g, fx, run, sounds } = setup('hachi', 2)
    run(40)
    assert.ok(fx.boost > 0.9)
    if (action === 'pause') g.mode = 'map'
    if (action === 'mute') fx.mute(true)
    if (action === 'walk') g.foot = true
    if (action === 'reverse') g.c.gear = -1
    if (action === 'remove') g.c.turbo = 0
    if (action === 'swap') g.c = newCar(stock('supra'))
    run(1, { throttle: 0 })
    assert.equal(fx.boost, 0, action)
    g.mode = ''
    g.foot = false
    fx.mute(false)
    run(10)
    assert.equal(fx.compressor.gain.value, 0)
    assert.equal(sounds.filter(([type]) => type === 'bandpass').length, 0, action)
  }
})
