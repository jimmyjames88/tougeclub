import test from 'node:test'
import assert from 'node:assert/strict'
import { drive, touches } from '../src/drive.js'
import { Game, place } from '../src/game.js'
import { openRun, finishRadius } from '../src/open-road.js'
import { stripeHalfDepth } from '../src/checkpoint.js'
import { dist, events, friends, U, turn, plans, sample } from '../src/city.js'
import { createRivals, updateRivals } from '../src/rivals.js'

test('Only races put friends on the grid, in their own cars, clear of the player', () => {
  assert.deepEqual(
    events.filter((e) => e.rivals).map((e) => e.id),
    ['drift', 'cedar', 'harbor', 'skyline'],
  )
  for (const e of events) {
    const rivals = createRivals(e, 0)
    assert.deepEqual(
      rivals.map((r) => r.index),
      e.rivals || [],
    )
    for (const r of rivals) {
      const { name, car } = friends[r.index]
      assert.equal(r.name, name)
      assert.equal(r.type, car.type)
      assert.equal(r.color, car.color)
      assert.notEqual(r, car)
      assert.equal(r.finished, null)
      assert.ok(dist(e.start, r) > 90)
    }
  }
})

for (const e of events.filter((event) => event.rivals)) {
  // Akane's descent is almost a kilometre with tighter switchbacks.
  const timeLimit = e.id === 'drift' ? 75 : 40
  const maxYaw = e.id === 'drift' ? 2.4 : 2
  test(e.name + ' rivals stay in separate lanes, brake for bends and cross the finish smoothly', () => {
    const rivals = createRivals(e, 4)
    const braking = new Set()
    const speed = rivals.map(() => 0)
    const dt = 1 / 60
    for (let frame = 1; frame <= 60 * timeLimit; frame++) {
      const elapsed = frame * dt
      const prev = rivals.map(({ x, y, a, along, finished, speed }) => ({
        x,
        y,
        a,
        along,
        finished,
        speed,
      }))
      updateRivals(rivals, e, elapsed, dt)
      for (const [i, r] of rivals.entries()) {
        const p = prev[i]
        assert.ok(!touches(r.x, r.y, r.a))
        for (let j = 0; j < i; j++) assert.ok(dist(rivals[j], r) > 80)
        if (p.finished !== null) {
          assert.equal(r.finished, p.finished)
          // The car now decelerates beyond the course instead of freezing at its last sample.
          assert.ok(r.speed <= p.speed + 1e-6)
          if (elapsed > r.finished + 1) assert.equal(r.speed, 0)
          continue
        }
        assert.ok(dist(e.sample(r.along), r) < e.sections[0].r.w - 24)
        assert.equal(r.impact, 0)
        assert.ok(r.along > p.along)
        assert.ok(Math.abs(turn(r.a - p.a)) < maxYaw * dt)
        const v = dist(p, r) / U / dt
        assert.ok(Math.abs(v - speed[i]) < 13 * dt)
        speed[i] = v
        if (r.brake) braking.add(r.index)
        if (r.finished !== null) {
          assert.ok(r.finished > elapsed - dt && r.finished <= elapsed)
          assert.ok(r.along >= e.len - 155 - stripeHalfDepth)
        } else assert.ok(r.along < e.len - 155 - stripeHalfDepth)
      }
    }
    assert.equal(braking.size, rivals.length)
    assert.ok(rivals.every((r) => r.finished !== null))
  })

  test(
    e.name + ' finish times improve each tier and are independent of frame rate and reset penalties',
    () => {
      let previous = Infinity
      for (let tier = 0; tier <= 4; tier++) {
        const regular = createRivals(e, tier),
          skipped = createRivals(e, tier)
        for (let frame = 1; frame <= 30 * timeLimit; frame++)
          updateRivals(regular, e, frame / 30, 1 / 30)
        updateRivals(skipped, e, 3, 1 / 90)
        updateRivals(skipped, e, timeLimit, 1 / 90)
        const times = regular.map((r) => r.finished)
        assert.deepEqual(
          times,
          skipped.map((r) => r.finished),
        )
        assert.ok(Math.max(...times) < previous)
        previous = Math.min(...times)
        assert.ok(previous > 10)
      }
    },
  )
}

for (const assist of [true, false]) {
  test(
    'Cedar rivals drift and countersteer using the player physics with assist ' +
      (assist ? 'on' : 'off'),
    () => {
      const e = events.find((e) => e.id === 'cedar')
      const [r] = createRivals(e, 3)
      const player = { ...r }
      const dt = 1 / 120
      let entered = false,
        drift = 0,
        counter = 0
      for (let i = 1; i < 120 * 40; i++) {
        updateRivals([r], e, i * dt, dt, assist)
        drive(player, r.keys, dt, assist)
        for (const field of [
          'x',
          'y',
          'a',
          'vx',
          'vy',
          'yaw',
          'load',
          'rpm',
          'slip',
          'steering',
          'skid',
          'assistTime',
        ])
          assert.equal(r[field], player[field], field)
        if (r.keys.brake) entered = true
        if (Math.abs(r.slip) > 0.14 && r.speed > 22) {
          drift++
          if (r.keys.h * r.slip > 0) counter++
        }
        if (r.finished) break
      }
      assert.ok(entered && drift > 60 && counter > 20)
      assert.ok(r.finished > 0)
    },
  )
}

test('Rival tire marks appear without scoring a drift for the stationary player', () => {
  const game = new Game({ play() {} })
  game.reset(place('cedar'))
  game.race('cedar')
  game.activity.count = 0
  for (let i = 0; i < 120 * 10; i++) game.tick(1 / 120)
  assert.equal(game.c.speed, 0)
  assert.equal(game.p.bestDrift, 0)
  assert.equal(game.combo, 0)
  assert.equal(game.points, 0)
  assert.ok(game.skids.length > 0)
  assert.ok(game.skids.every((s) => dist(s, game.c) > 100))
})

test('A sprint opponent turns through a fork, drifts and reaches the destination under its own power', () => {
  const { e, rivals } = openRun({ ...place('summit') }, place('harbor'), 4, 3)
  const [r] = rivals
  const dt = 1 / 120
  let skid = false
  for (let i = 1; i <= 120 * 100; i++) {
    updateRivals(rivals, e, i * dt, dt)
    assert.equal(r.impact, 0)
    if (r.skid && Math.abs(r.slip) > 0.14) skid = true
    if (r.finished) break
    assert.ok(dist(r, e.goal) > finishRadius)
  }
  assert.ok(skid)
  assert.ok(r.finished > 0 && dist(r, e.goal) <= finishRadius)
})

test('An opponent starting on the shoulder can merge into a sprint without circling the first node', () => {
  const car = sample(plans.tower, 1064, 64)
  const { e, rivals } = openRun(car, place('house'), 4, 3)
  const [r] = rivals
  const start = { x: r.x, y: r.y }
  assert.ok(dist(start, car) > 60)
  updateRivals(rivals, e, 4, 1 / 60)
  assert.ok(dist(r, start) > 300 && r.along > 300)
  updateRivals(rivals, e, 60, 1 / 60)
  assert.ok(r.finished > 0 && r.finished < 60)
})
