import test from 'node:test'
import assert from 'node:assert/strict'
import { dist, friends, nearest, turn, U } from '../src/city.js'
import { drive } from '../src/drive.js'
import { takeWheel } from '../src/social.js'
import { createTraffic, updateTraffic } from '../src/traffic.js'

const away = { x: 100000, y: 100000 }

test('Traffic stays on the road and crosses junctions and loop seams without jumps', () => {
  const traffic = createTraffic()
  const paths = new Set(traffic.map((car) => car.path))
  for (const path of paths) {
    for (const p of path) {
      const road = nearest(p.x, p.y)
      assert.ok(road && road.d + 22 <= road.w, 'Lane needs clearance for the car body')
    }
  }
  const previous = traffic.map(({ x, y, a }) => ({ x, y, a, distance: 0 }))
  const dt = 1 / 20
  for (let frame = 0; frame < 300 / dt; frame++) {
    updateTraffic(traffic, away, dt)
    for (let i = 0; i < traffic.length; i++) {
      const car = traffic[i],
        old = previous[i]
      const travel = car.v * dt
      assert.ok(
        dist(car, old) <= travel + 1e-6 && car.v <= 500,
        'A car moved farther than its speed allows',
      )
      assert.ok(Math.abs(turn(car.a - old.a)) <= 5 * dt, 'A car snapped to a new heading')
      old.x = car.x
      old.y = car.y
      old.a = car.a
      old.distance += travel
      if (frame % 3) continue
      for (let j = 0; j < i; j++) {
        const other = traffic[j]
        if (Math.abs(car.x - other.x) < 45 && Math.abs(car.y - other.y) < 45)
          assert.ok(dist(car, other) >= 45, 'Traffic overlapped at a crossing or in a queue')
      }
    }
  }
  for (let i = 0; i < traffic.length; i++) {
    const lap = traffic[i].path.reduce((sum, p) => sum + p.length, 0)
    assert.ok(previous[i].distance >= lap, 'Every car should complete a full circuit')
  }
})

test('A queue at a blocked lane stops behind the player and moves again when clear', () => {
  const lead = createTraffic().find((c) => c.path[c.index].road.id === 'station' && Math.abs(c.a) < 0.1)
  const follower = { ...lead }
  const player = { x: lead.x, y: lead.y - 700 }
  const traffic = [lead]
  for (let step = 0; step < 120; step++) updateTraffic(traffic, player, 1 / 60)
  traffic.push(follower)
  for (let step = 0; step < 600; step++) {
    updateTraffic(traffic, player, 1 / 60)
    assert.ok(lead.y - player.y >= 90 && follower.y - lead.y >= 90)
  }
  assert.ok(traffic.every((c) => c.v < 1 && c.brake))
  for (let step = 0; step < 240; step++) updateTraffic(traffic, away, 1 / 60)
  assert.ok(traffic.every((c) => c.v > 100 && c.y < player.y))
})

test('Passing characters steer and slide using the player model and current drift assist', () => {
  const seed = createTraffic().find((c) => c.path[c.index].road.id === 'market')
  const dt = 1 / 120
  for (const [type, assist] of [
    ['silvia', false],
    ['skyline', true],
    ['integra', true],
  ]) {
    const car = { ...seed, pace: 1 }
    takeWheel(
      car,
      friends.findIndex((f) => f.car.type === type),
    )
    assert.equal(dist(car, seed), 0)
    assert.equal(car.a, seed.a)
    assert.ok(Math.abs(Math.hypot(car.vx, car.vy) * U - seed.v) < 1e-6)
    const player = { ...car }
    let peak = 0,
      skids = 0
    for (let i = 0; i < 9 / dt; i++) {
      updateTraffic([car], away, dt, assist)
      drive(player, car.keys, dt, assist)
      for (const key of ['x', 'y', 'a', 'speed', 'yaw', 'slip', 'load', 'skid', 'assistTime']) {
        assert.equal(car[key], player[key], type + ' ' + key)
      }
      const road = nearest(car.x, car.y)
      assert.ok(road && road.d + 22 < road.w)
      if (car.skid) skids++
      if (car.speed > 22) peak = Math.max(peak, Math.abs(car.slip))
    }
    assert.ok(skids > 0 && peak > 0.14, type + ' should slide into the turn')
    assert.ok(Math.abs(car.slip) < 0.05 && car.speed > 25, type + ' should straighten and drive away')
  }
})

test('Named expressway traffic brakes for a stopped player around a bend and resumes', () => {
  const car = createTraffic().find((c) => c.path[c.index].road.id === 'north')
  takeWheel(car, 0)
  const player = car.path[car.index + 48]
  const traffic = [car]
  assert.ok(car.speed > 80)
  for (let i = 0; i < 10 * 60; i++) {
    updateTraffic(traffic, player, 1 / 60)
    assert.ok(dist(car, player) > 90)
  }
  assert.ok(car.v === 0 && car.brake && dist(car, player) < 150)
  for (let i = 0; i < 4 * 60; i++) updateTraffic(traffic, away, 1 / 60)
  assert.ok(car.speed > 40)
})

test('A named driver steers around a slower expressway car only with room in the next lane', () => {
  const seeds = createTraffic().filter(
    (c) => c.path[c.index].road?.id === 'south' && c.path[c.index].fast,
  )
  let pass
  for (const seed of seeds) {
    const car = { ...seed }
    const index = car.index + 16
    const lead = { ...seed, ...seed.path[index], index, along: 0, pace: 0, v: 350 }
    takeWheel(car, 0)
    updateTraffic([car, lead], away, 1 / 60)
    if (car.path !== seed.path) {
      pass = { car, lead, seed }
      break
    }
  }
  assert.ok(pass)
  const { car, lead, seed } = pass
  assert.ok(dist(car, seed) < 10)
  const blocked = { ...seed }
  takeWheel(blocked, 0)
  updateTraffic([blocked, lead], car.path[seed.index + 2], 1 / 60)
  assert.equal(blocked.path, seed.path)
  for (let i = 0; i < 4 * 60; i++) {
    updateTraffic([car, lead], away, 1 / 60)
    assert.ok(dist(car, lead) > 50)
  }
  assert.ok(car.index > lead.index)
  assert.ok(car.v > 500)
})
