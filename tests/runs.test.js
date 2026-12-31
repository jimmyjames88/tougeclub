import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, place } from '../src/game.js'
import { dist, events, turn, U } from '../src/city.js'

const { abs, atan2, floor, max, min, sign, sqrt } = Math
const step = 24
// Sample road curvature and plan a braking distance for each approaching bend.
// Only the controller has access to the route. The car, tires, traffic and gates
// are updated by the regular game loop, using the same inputs as the keyboard.
function controller(game, maxSpeed, cornering, longLook) {
  const { e, gate } = game.activity
  const car = game.c
  const path = []
  for (let d = 0; d < e.len + step; d += step) {
    const from = max(0, d - 50),
      to = min(e.len, d + 50)
    const curvature = abs(turn(e.sample(to).a - e.sample(from).a))
    const radius = (to - from) / U / max(curvature, 0.001)
    path.push({ ...e.sample(d), d, corner: sqrt(cornering * max(9, radius)) })
  }
  let along = gate - 430
  return () => {
    const speed = car.speed / 3.6
    let closest = Infinity,
      next = along
    for (let j = max(0, floor((along - 100) / step)); j < path.length && path[j].d < along + 260; j++) {
      const gap = dist(car, path[j])
      if (gap < closest) {
        closest = gap
        next = path[j].d
      }
    }
    along = next
    let limit = maxSpeed / 3.6
    for (let j = floor(along / step); j < path.length && path[j].d <= along + 3400; j++) {
      const q = path[j]
      const remaining = max(0, (q.d - along) / U - 0.15 * speed)
      limit = min(limit, sqrt(q.corner ** 2 + 2 * 8.6 * remaining))
    }
    const lookahead = longLook ? min(490, 100 + speed * 7) : min(285, 68 + speed * 5)
    const target = e.sample(min(e.len, along + lookahead))
    const error = turn(atan2(target.x - car.x, car.y - target.y) - car.a)
    const steer = error - car.yaw * 0.091 - car.steering * 0.3
    return {
      h: abs(steer) > 0.025 ? sign(steer) : 0,
      v: speed > limit + 0.8 ? -1 : speed < limit ? 1 : 0,
      brake: (e.id === 'drift' || e.mountain) && abs(error) > 0.135 && speed > 9 && abs(car.slip) < 0.18,
    }
  }
}

function tuneRx7(game, expert) {
  game.reset(place('dealer'))
  game.p.money = 6_000_000
  game.p.rep = 3000
  game.choose('rx7', 'hachi')
  game.reset(place('garage'))
  const extra = expert ? ['weight', 'gearbox', 'diff', 'suspension'] : []
  for (const part of ['engine', 'steer', 'brakes', 'tires', ...extra]) {
    for (let i = 0; i < 3; i++) game.upgrade(part)
    assert.equal(game.c[part], 3)
  }
}

function finish(game, control) {
  let keys
  for (let frame = 0; game.activity && frame < 90 * 100; frame++) {
    if (frame % 3 === 0) keys = control()
    game.tick(1 / 90, keys)
  }
  for (let frame = 0; game.stopping && frame < 100; frame++) game.tick(1 / 90)
  assert.equal(game.mode, 'results')
  assert.equal(game.c.speed, 0)
  return game.summary
}

function startEvent(game, e, expert) {
  game.p.wins = expert ? 18 : 0
  game.reset(place(e.id))
  game.race(e.id)
  assert.equal(game.activity.e.tier, expert ? 4 : 0)
}

for (const e of events.filter((event) => !event.rivals)) {
  for (const expert of [false, true]) {
    test('Complete ' + e.name + ' in traffic and beat the tier ' + (expert ? 5 : 1) + ' target', () => {
      const game = new Game({ play() {} })
      let settings = [94, 8.8, false]
      if (expert || e.id === 'bay' || e.id === 'north') {
        tuneRx7(game, expert)
        settings = expert ? [240, 12, true] : [180, 8.8, true]
        if (expert) {
          game.upgrade('ecu')
          game.tune(4, 4)
          assert.equal(game.c.band, 4)
          assert.equal(game.c.limit, 4)
        }
      }
      startEvent(game, e, expert)
      const result = finish(game, controller(game, ...settings))
      if (expert && e.id === 'north') assert.equal(result.e.par, 187)
      assert.ok(result.won, 'Scored ' + result.val + ' against ' + result.e.par)
      assert.equal(result.pay, expert ? result.e.pay : e.pay)
      assert.equal(game.p.records[e.id].type, game.p.car)
    })
  }
}

for (const e of events.filter((event) => event.rivals)) {
  for (const expert of [false, true]) {
    const car = expert ? 'a tuned RX-7' : 'the stock AE86'
    test('Win ' + e.name + ' at tier ' + (expert ? 5 : 1) + ' in ' + car, () => {
      const game = new Game({ play() {} })
      if (expert) tuneRx7(game, true)
      startEvent(game, e, expert)
      assert.equal(game.activity.rivals.length, e.rivals.length)
      const control = expert ? controller(game, 240, 12, true) : controller(game, 94, 8.8, false)
      const result = finish(game, control)
      assert.equal(result.rank, 1)
      assert.ok(result.won)
      assert.equal(game.p.records[e.id].type, expert ? 'rx7' : 'hachi')
    })
  }
}

test('The stock AE86 falls behind both expert Harbor drivers and does not earn a win', () => {
  const game = new Game({ play() {} })
  game.p.wins = 18
  game.reset(place('harbor'))
  game.race('harbor')
  const result = finish(game, controller(game, 160, 10, false))
  assert.equal(result.rank, 3)
  assert.equal(result.won, false)
  assert.equal(game.p.wins, 18)
  assert.ok(result.standings[0].time < result.standings[1].time)
  assert.ok(result.standings[1].time < result.val)
})

for (const expert of [false, true]) {
  for (const id of ['duel', 'tandem', 'descent']) {
    test('Complete ' + id + ' through the downhill gates at tier ' + (expert ? 5 : 1), () => {
      const g = new Game({ play() {} })
      if (expert) tuneRx7(g, true)
      g.p.wins = expert ? 18 : 0
      const wins = g.p.wins
      g.reset(place('drift'))
      assert.ok(g.race(id))
      const { e } = g.activity
      const settings =
        id === 'tandem'
          ? expert
            ? [160, 10, true]
            : [85, 6.2, false]
          : expert
            ? [240, 12, true]
            : [94, 8.8, false]
      let legs = 0
      while (g.activity && legs < 2) {
        const a = g.activity
        const drive = controller(g, ...settings)
        if (id === 'duel') {
          const gap = (a.along - a.rivals[0].along) / U
          assert.equal(gap, legs ? -8 : 8)
          assert.equal(g.p.wins, wins)
          assert.equal(g.p.records.duel, undefined)
        }
        let keys
        for (let frame = 0; frame < 9000 && g.activity === a; frame++) {
          if (frame % 3 === 0) keys = drive()
          g.tick(1 / 90, keys)
        }
        assert.notEqual(g.activity, a)
        for (let frame = 0; g.stopping && frame < 100; frame++) g.tick(1 / 90)
        legs++
      }
      assert.equal(legs, id === 'duel' ? 2 : 1)
      assert.equal(g.mode, 'results')
      assert.equal(g.c.speed, 0)
      assert.ok(g.summary.won)
      assert.equal(g.p.wins, wins + 1)
      assert.equal(g.summary.pay, e.pay)
      assert.equal(g.p.records[id].value, g.summary.val)
      if (id === 'duel') assert.ok(g.summary.val < g.summary.total)
      if (id === 'tandem') assert.ok(g.summary.synced > 1 && g.summary.val >= e.par)
      if (id === 'descent') {
        const ghost = g.p.records.descent.ghost
        assert.ok(ghost.frames.length > 400)
        assert.ok(ghost.splits.length > 30)
        assert.equal(ghost.frames.at(-1)[0], ghost.splits.at(-1))
      }
    })
  }
}
