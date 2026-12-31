import test from 'node:test'
import assert from 'node:assert/strict'
import { drive, newCar, stock } from '../src/drive.js'
import { Game } from '../src/game.js'

const dt = 1 / 120
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' differs from ' + b)

test('Partial throttle scales drive force and idle revs, including the keyboard throttle preset', () => {
  function launch(v, shift = false) {
    const car = newCar(stock('hachi'))
    drive(car, { h: 0, v, shift }, dt)
    return car
  }
  const idle = launch(0),
    half = launch(0.5),
    full = launch(1)
  assert.ok(idle.speed < half.speed && half.speed < full.speed)
  close(half.speed, full.speed / 2)
  close(half.rpm - idle.rpm, (full.rpm - idle.rpm) / 2)
  assert.deepEqual(launch(0.56), launch(1, true))
})

test('Brake pressure is proportional and a light trigger still brakes before changing direction', () => {
  for (const dir of [-1, 1]) {
    function apply(pressure) {
      const car = newCar(stock('gc8'))
      car.gear = dir
      car.vy = -2 * dir
      drive(car, { h: 0, v: -dir * pressure }, dt)
      return car
    }
    const coast = apply(0),
      light = apply(0.2),
      firm = apply(0.8)
    assert.equal(light.brake, true)
    assert.equal(light.gear, dir)
    assert.ok(coast.speed > light.speed && light.speed > firm.speed)
    close(coast.speed - light.speed, (coast.speed - firm.speed) / 4)
    for (let i = 0; i < 240; i++) drive(light, { h: 0, v: -dir * 0.2 }, dt)
    assert.equal(light.gear, -dir)
    assert.equal(light.brake, false)
    assert.ok(light.vy * dir > 0)
  }
})

test('Walking, running and stride animation follow stick magnitude and cap diagonal speed', () => {
  const game = new Game({ play() {} })
  game.enter()
  assert.ok(game.foot)
  const start = { ...game.driver }
  function walk(h, v, shift = false) {
    Object.assign(game.driver, start)
    game.walk(0.05, { h, v, shift })
    const { x, y, walk } = game.driver
    return { distance: Math.hypot(x - start.x, y - start.y), stride: walk }
  }
  const full = walk(0, 1),
    half = walk(0.3, 0.4)
  close(full.distance, 105 * 0.05)
  close(half.distance, full.distance / 2)
  close(half.stride, full.stride / 2)
  close(walk(1, 1).distance, full.distance)
  close(walk(0.25, 0, true).distance, 219 * 0.25 * 0.05)
  assert.deepEqual(walk(0, 0), { distance: 0, stride: 0 })
})
