import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, drive, newCar, stock } from '../src/drive.js'
import { Game } from '../src/game.js'

const gripParts = { tires: 3, steer: 3, suspension: 3, diff: 3 }
function rolling(type, kmh = 60, upgrades = {}) {
  const car = newCar({ ...stock(type), ...upgrades })
  return Object.assign(car, { gear: 2, vy: -kmh / 3.6, speed: kmh })
}

// Keep the road surface constant for comparisons across cars with different
// turning circles. The integration test below drives on the actual street.
function run(car, seconds, keys, assist = true, hz = 120) {
  for (let i = 0; i < Math.round(seconds * hz); i++) {
    car.x = 1960
    car.y = 1550
    drive(car, keys, 1 / hz, assist)
  }
}

test('Each rack keeps full lock at speed and upgrades increase both lock and steering rate', () => {
  let lock = 0,
    initial = 0
  for (let steer = 0; steer <= 3; steer++) {
    const parked = rolling('skyline', 0, { steer })
    run(parked, 0.1, { h: 1 })
    assert.ok(parked.steering > initial)
    initial = parked.steering
    run(parked, 0.4, { h: 1 })
    assert.ok(parked.steering > lock)
    lock = parked.steering
    for (const kmh of [60, 150, 220]) {
      for (const h of [-1, 1]) {
        const c = rolling('skyline', kmh, { steer })
        run(c, 0.55, { h })
        assert.equal(c.steering, h * lock)
      }
    }
  }
})

test('Quick steering taps stay small at speed and holding a direction winds on full lock', () => {
  for (const hz of [60, 90, 120]) {
    const c = rolling('hachi', 150)
    run(c, 0.1, { h: -1 }, true, hz)
    assert.ok(c.steering < 0 && c.steering > -0.08)
    run(c, 0.1, { h: 0 }, true, hz)
    assert.equal(c.steering, 0)
    run(c, 0.55, { h: 1 }, true, hz)
    assert.equal(c.steering, 0.6)
  }
})

test('Stick response is symmetric and progressive with finer highway corrections near center', () => {
  function angle(h, speed) {
    const c = rolling('gc8', speed)
    run(c, 0.5, { h }, false)
    return c.steering
  }
  const small = angle(0.25, 150)
  const half = angle(0.5, 150)
  assert.ok(small > 0 && small < angle(0.25, 40))
  assert.equal(angle(-0.25, 150), -small)
  assert.ok(2 * small < half && 2 * half < angle(1, 150))
})

test('Exceeding front grip at speed widens the turn even as the wheels steer farther', () => {
  const grip = rolling('skyline', 150)
  const push = rolling('skyline', 150)
  grip.gear = push.gear = 5
  run(grip, 0.8, { h: 0.5, v: 0.25 }, false)
  run(push, 0.8, { h: 1, v: 0.25 }, false)
  assert.ok(push.steering > grip.steering && push.ay < grip.ay)
  // Compare travel directions, since body yaw also includes the slide.
  assert.ok(Math.atan2(push.vx, -push.vy) < Math.atan2(grip.vx, -grip.vy))
})

test('Full opposite lock can catch a fast handbrake slide with or without drift assist', () => {
  for (const assist of [true, false]) {
    const c = rolling('hachi', 150)
    run(c, 0.1, { h: 1, v: 0.55, brake: true }, assist)
    run(c, 0.3, { h: 1, v: 0.55 }, assist)
    assert.ok(c.slip < -0.14 && c.yaw > 0)
    run(c, 0.6, { h: -1, v: 0.55 }, assist)
    assert.equal(c.steering, -0.6)
    assert.ok(c.yaw < 0 && c.speed > 120)
  }
})

test('A short handbrake tap starts a controlled slide in every car, even with upgraded tires', () => {
  for (const { type } of catalog)
    for (const tuned of [false, true]) {
      const c = rolling(type, 55, tuned ? gripParts : {})
      const h = tuned ? -1 : 1
      run(c, 0.1, { v: 0.55, h, brake: true })
      run(c, 0.6, { v: 0.55, h })
      assert.ok(-c.slip * h > 0.2 && -c.slip * h < 0.6, type)
      assert.ok(c.speed > 40, type)
      run(c, 0.95, { v: 0.55, h: 0 })
      assert.ok(Math.abs(c.slip) < 0.05 && Math.abs(c.yaw) < 0.2, type)
    }
})

test('A slightly early tap works on a partial stick, but straight braking and ordinary steering stay manual', () => {
  const c = rolling('gc8')
  const manual = rolling('gc8')
  run(c, 0.08, { v: 0.6, h: 0, brake: true })
  run(manual, 0.08, { v: 0.6, h: 0, brake: true }, false)
  assert.equal(c.speed, manual.speed)
  assert.equal(c.yaw, 0)
  run(c, 0.06, { v: 0.6, h: 0 })
  run(c, 0.6, { v: 0.6, h: 0.6 })
  assert.ok(c.slip < -0.15)
  const expired = rolling('gc8')
  run(expired, 0.08, { v: 0.6, h: 0, brake: true })
  for (const car of [expired, manual]) {
    run(car, 0.2, { v: 0.6, h: 0 }, car === expired)
    run(car, 0.6, { v: 0.6, h: 0.6 }, car === expired)
  }
  assert.equal(expired.slip, manual.slip)
  assert.equal(expired.yaw, manual.yaw)
})

test('Half throttle keeps the AE86 rolling during a longer handbrake press', () => {
  const c = rolling('hachi', 55, gripParts)
  run(c, 0.9, { v: 0.5, h: 1, brake: true })
  assert.ok(c.speed > 35 && c.slip < -0.25 && c.slip > -0.6)
  run(c, 1.1, { v: 0.5, h: 0 })
  assert.ok(Math.abs(c.slip) < 0.05)
})

test('A second tap switches drift direction and centering the steering settles the car', () => {
  for (const hz of [60, 90, 120]) {
    const c = rolling('silvia')
    for (const h of [-1, 1]) {
      run(c, 0.1, { h, v: 0.6, brake: true }, true, hz)
      run(c, 0.8, { h, v: 0.6 }, true, hz)
      assert.ok(-h * c.slip > 0.2 && -h * c.slip < 0.55)
    }
    run(c, 1, { v: 0.6, h: 0 }, true, hz)
    assert.ok(Math.abs(c.slip) < 0.05)
  }
})

test('A powered slide in a tuned RX-7 stays recoverable without a handbrake tap', () => {
  const c = rolling('rx7', 65, { ...gripParts, engine: 3, weight: 3 })
  run(c, 1.5, { h: 1, v: 1 })
  assert.ok(c.slip < -0.2 && c.slip > -0.6)
  run(c, 1, { h: 0, v: 1 })
  assert.ok(Math.abs(c.slip) < 0.06)
})

test('A stock AE86 can bank a short slide at the first Sakura junction with no countersteer', () => {
  const game = new Game({ play() {} })
  game.started = true
  function input(seconds, keys) {
    for (let i = 0; i < Math.round(seconds * 120); i++) game.tick(1 / 120, keys)
  }
  // Pull out of the apartment's curb space into the northbound lane.
  input(23 / 60, { v: 1, h: 1 })
  input(27 / 60, { v: 1, h: -1 })
  input(177 / 60, { v: 1, h: 0 })
  input(0.1, { v: 1, h: 1, shift: true, brake: true })
  input(0.65, { v: 1, h: 1, shift: true })
  assert.ok(game.combo > 40)
  input(2.3, { v: 0, h: 0 })
  assert.ok(game.p.bestDrift > 60)
  assert.equal(game.combo, 0)
  assert.equal(game.impact, 0)
})

test('Sideways and backwards motion carry momentum through a high-speed spin', () => {
  for (const assist of [true, false]) {
    for (const angle of [90, 110, 150, 180, -90, -150]) {
      const c = rolling('hachi', 144)
      c.a = (angle * Math.PI) / 180
      c.slip = (-Math.sign(angle) * Math.min(Math.abs(angle), 180 - Math.abs(angle)) * Math.PI) / 180
      run(c, 0.5, { v: 0, h: 0 }, assist)
      assert.ok(c.speed > 110 && c.speed < 144, `${angle}° at ${c.speed} km/h`)
      assert.ok(c.vy < -29)
    }
  }
  const sideways = rolling('gc8', 144)
  sideways.a = Math.PI / 2
  run(sideways, 0.1, { v: -1, h: 0 })
  assert.ok(sideways.gear > 0)
  const reverse = rolling('hachi', 0)
  run(reverse, 6, { v: -1, h: 0 })
  assert.equal(reverse.gear, -1)
  assert.ok(reverse.speed <= 41.41)
})

test('Assist catches a deep slide in either direction before it costs the drift chain', () => {
  for (const sign of [-1, 1]) {
    const g = new Game({ play() {} })
    const c = (g.c = rolling('silvia', 144))
    c.a = (sign * 85 * Math.PI) / 180
    c.slip = -c.a
    c.yaw = sign * 0.2
    g.combo = 100
    for (let i = 0; i < 180; i++) {
      run(c, 1 / 120, { v: 0, h: 0 })
      g.scoring(1 / 120)
      assert.ok(g.combo >= 100)
    }
    assert.ok(Math.abs(c.slip) < 0.06)
  }
})

test('A backwards slide in a forward gear cannot score or keep a chain', () => {
  const g = new Game({ play() {} })
  Object.assign(g.c, { speed: 90, vy: 24, vx: 7, slip: 0.28, gear: 3 })
  g.combo = 130
  g.scoring(0.1)
  assert.equal(g.combo, 130)
  g.scoring(0.1)
  assert.equal(g.combo, 0)
  g.scoring(0.1)
  assert.equal(g.combo, 0)
})
