import test from 'node:test'
import assert from 'node:assert/strict'
import { dist, turn, U, friends } from '../src/city.js'
import { Game } from '../src/game.js'
import { drive } from '../src/drive.js'

const dt = 1 / 120
const gap = 140
const straight = { x: 0, y: 3000, a: 0 }

function cruise(start, index = 0) {
  const game = new Game({ play() {} })
  game.reset(start)
  game.p.friends.push(friends[index].name)
  game.cruise(index)
  game.traffic = []
  game.roamers = []
  game.actors(dt)
  return game
}

// Isolate the convoy from random traffic and scoring while driving the lead car normally.
function step(g, v, h = 0, brake = false, shift = false) {
  drive(g.c, { v, h, brake, shift }, dt, g.p.driftAssist)
  g.t += dt
  g.actors(dt)
  return g.convoy
}

test('Companion follows smoothly at low speed, under acceleration, braking and in reverse', () => {
  const g = cruise(straight)
  for (let i = 0; i < 760; i++) {
    const y = g.convoy?.y
    const car = step(g, i < 400 ? 0.3 : 1)
    if (straight.y - g.c.y < gap) continue
    assert.ok(car)
    assert.ok(dist(car, g.c) > 115 && dist(car, g.c) < 195)
    if (y != null) {
      const travel = y - car.y
      assert.ok(travel > 0)
      assert.ok(Math.abs(travel - (car.speed / 3.6) * dt * U) < 1e-8)
    }
  }
  assert.ok(g.convoy.speed > 70)
  for (let i = 0; i < 900; i++) {
    const car = step(g, g.c.speed > 3 ? -1 : 0)
    assert.ok(dist(car, g.c) > 90)
  }
  assert.equal(g.convoy.speed, 0)
  assert.ok(Math.abs(dist(g.convoy, g.c) - gap) < 10)
  for (let i = 0; i < 180; i++) step(g, -1)
  assert.equal(g.convoy.gear, -1)
  assert.ok(dist(g.convoy, g.c) > 100)
})

test('Companion steers the short way through the angle wrap on a bend', () => {
  const g = cruise({ x: 1960, y: 600, a: Math.PI - 0.2 })
  let wrapped = false
  for (let i = 0; i < 480; i++) {
    const prev = g.convoy?.a
    const car = i < 350 ? step(g, 0.7) : step(g, 0.6, 0.5)
    if (prev == null) continue
    if (prev > 3 && car.a < -3) wrapped = true
    assert.ok(Math.abs(turn(car.a - prev)) <= 2.7 * dt + 1e-10)
    assert.ok(Math.abs(dist(g.c, car) - gap) < 25)
  }
  assert.ok(wrapped)
  assert.ok(g.convoy.yaw > 0)
})

for (const [index, assist] of [
  [0, true],
  [2, true],
  [6, true],
  [0, false],
]) {
  test(
    friends[index].name +
      ' drifts and recovers using player physics with assist ' +
      (assist ? 'on' : 'off'),
    () => {
      const g = cruise({ x: -169, y: 722, a: 0 }, index)
      g.p.driftAssist = assist
      let maxSlip = 0,
        skidding = false,
        countersteer = false,
        handbrake = false
      for (let i = 0; i < 724; i++) {
        const before = g.convoy && { ...g.convoy }
        const car = step(g, +(i < 544), +(i >= 454 && i < 544), i >= 454 && i < 466, i >= 454 && i < 544)
        if (!before) continue
        // A player's car with the same build and controls must land in exactly the same state.
        drive(before, car.keys, dt, assist)
        for (const field of [
          'x',
          'y',
          'a',
          'vx',
          'vy',
          'slip',
          'yaw',
          'steering',
          'ax',
          'ay',
          'load',
          'rpm',
          'skid',
          'assistTime',
        ]) {
          assert.equal(car[field], before[field], field)
        }
        maxSlip = Math.max(maxSlip, Math.abs(car.slip))
        handbrake ||= car.keys.brake
        skidding ||= car.skid && Math.abs(car.slip) > 0.14
        countersteer ||= car.steering * car.slip > 0 && Math.abs(car.slip) > 0.12
      }
      assert.ok(handbrake)
      assert.ok(skidding && maxSlip > 0.14 && maxSlip < 0.5)
      if (assist) assert.ok(countersteer)
      assert.ok(Math.abs(g.convoy.slip) < 0.06)
      assert.ok(g.convoy.speed > 50 && Math.abs(dist(g.convoy, g.c) - gap) < 20)
      assert.ok(g.skids.length > 0)
      assert.equal(g.combo, 0)
    },
  )
}

test('Road recovery starts a fresh path and ending the cruise leaves no follower', () => {
  const g = cruise(straight)
  function driveStraight() {
    for (let i = 0; i < 250; i++) step(g, 1)
  }
  driveStraight()
  assert.ok(g.convoy)
  g.reset({ x: 1960, y: 3000, a: 0 })
  g.actors(dt)
  assert.equal(g.convoy, null)
  driveStraight()
  assert.equal(g.convoy.x, 1960)
  g.cruise(0)
  driveStraight()
  assert.equal(g.convoy, null)
})
