import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, place } from '../src/game.js'
import { friends, dist, U, places, turn, rand } from '../src/city.js'
import { stock, touches, partOffer } from '../src/drive.js'
import { meetHours, periodAt } from '../src/social.js'
import {
  finishRadius,
  openRun,
  orders,
  sprintLine,
  sprintWagers,
  directions,
  travelDistance,
} from '../src/open-road.js'
import { Menu } from '../src/menu.js'

function setup() {
  const fx = {
    sounds: [],
    play(name) {
      this.sounds.push(name)
    },
  }
  const storage = {
    getItem() {
      return this.data
    },
    setItem(key, data) {
      this.data = data
    },
  }
  const game = new Game(fx, storage)
  game.started = true
  return game
}

test('Finish brakes for one second, ignores input, and locks in the crossing time and rewards', () => {
  for (const rate of [60, 90, 120]) {
    const g = setup()
    g.reset(place('climb'))
    g.race('climb')
    g.traffic = []
    Object.assign(g.c, { x: 0, y: 800, a: 0, speed: 144, vy: -40, rpm: 6300 })
    g.activity.elapsed = 25.12
    g.end()
    const cash = g.p.money
    assert.equal(g.mode, '')
    assert.ok(g.stopping)
    for (let i = 1; i <= rate; i++) {
      g.tick(1 / rate, { v: 1, h: 1, brake: true })
      assert.ok(Math.abs(g.c.speed - 144 * (1 - i / rate)) < 0.01)
      assert.equal(g.c.x, 0)
      assert.equal(g.mode, i < rate ? '' : 'results')
    }
    assert.ok(Math.abs(g.c.y - (800 - 20 * U)) < 0.01)
    assert.equal(g.c.vy, 0)
    assert.equal(g.c.yaw, 0)
    assert.equal(g.c.throttle, 0)
    assert.equal(g.summary.val, 25.12)
    assert.equal(g.p.money, cash)
    assert.deepEqual(g.fx.sounds, ['finish'])
  }
})

test('Finish braking stops clear of the tofu storefront without impact', () => {
  const g = setup()
  g.reset(place('tofu'))
  g.deliver('port')
  Object.assign(g.c, { x: -1340, y: 993, a: 0, vy: -26, speed: 93.6 })
  g.finish()
  for (let i = 0; i < 120; i++) g.tick(1 / 120)
  assert.equal(g.mode, 'results')
  assert.equal(g.c.speed, 0)
  assert.ok(g.c.y > 915)
  assert.equal(touches(g.c.x, g.c.y, g.c.a), false)
  assert.equal(g.fx.sounds.includes('crash'), false)
})

test('Meet hours, visible parked cars, introductions and challenges agree across midnight', () => {
  const g = setup()
  const m = new Menu(g)
  for (const [clock, venue] of [
    [0, 'summit'],
    [359, 'summit'],
    [360, 'port'],
    [959, 'port'],
    [960, 'tea'],
    [1139, 'tea'],
    [1140, 'summit'],
  ]) {
    g.now = clock
    g.refreshSocial()
    assert.equal(periodAt(clock), meetHours[venue].period)
    for (const [i, f] of friends.entries()) {
      const present = f.home === venue
      g.reset(place(f.home))
      m.venue = place(f.home)
      assert.equal(g.stationary.includes(f.car), present)
      assert.equal(g.attending(i), present)
      assert.equal(g.canSprint(i), present)
      assert.equal(m.meet().includes('data-a="sprint:' + i + '"'), present)
      if (!present) {
        assert.equal(g.meet(i), false)
        assert.ok(m.meet().includes('waitMeet:' + f.home))
      }
    }
  }
})

test('Traffic encounters reuse at most two active cars and exclude companions and meet guests', () => {
  const g = setup()
  const traffic = g.traffic.slice()
  const car = g.roamers[0]
  const i = car.driverId
  g.reset({ x: car.x - 110, y: car.y, a: car.a })
  const start = { x: car.x, y: car.y }
  g.tick(1 / 60)
  assert.ok(dist(car, start) > 0)
  assert.equal(g.encounter, car)
  assert.equal(g.canSprint(i), true)
  assert.equal(car.type, friends[i].car.type)
  g.p.friends.push(friends[i].name)
  g.cruise(i)
  assert.equal(g.canSprint(i), false)
  assert.equal(car.driverId, undefined)
  for (const time of ['night', 'day', 'sunset', 'day']) {
    g.p.time = time
    g.refreshSocial()
    assert.equal(g.traffic.length, traffic.length)
    assert.ok(g.roamers.length <= 2)
    assert.equal(new Set(g.roamers.map((q) => q.driverId)).size, g.roamers.length)
    for (const v of g.roamers) {
      assert.ok(traffic.includes(v))
      assert.notEqual(v.driverId, i)
      assert.equal(g.attending(v.driverId), false)
    }
  }
})

test('A passing rival can win a custom sprint. The stake is forfeited exactly once', () => {
  const g = setup()
  g.p.rep = 100
  const before = { ...g.p }
  const car = g.roamers[0]
  const i = car.driverId
  const goal = { x: 3220, y: 1260, name: 'Hikari City' }
  g.reset(place('summit'))
  assert.equal(g.startSprint(i, goal), false)
  g.reset({ x: car.x - 100, y: car.y, a: car.a })
  const start = { ...g.c }
  assert.equal(g.startSprint(i, g.c), false)
  assert.equal(g.startSprint(i, goal), true)
  assert.equal(dist(g.c, start), 0)
  assert.equal(g.activity.target, goal)
  assert.equal(g.activity.rivals.length, 1)
  assert.equal(g.activity.rivals[0].index, i)
  assert.equal(g.activity.gate, undefined)
  const rival = g.activity.rivals[0]
  const cash = g.p.money
  g.activity.count = 0
  g.activity.elapsed = rival.finishTime - 0.01
  g.tick(0.004)
  assert.ok(g.activity)
  g.tick(0.008)
  assert.equal(g.summary.won, false)
  assert.equal(g.p.money, cash)
  assert.equal(g.p.money, before.money - 5000)
  assert.equal(g.p.rep, before.rep - 10)
  assert.equal(g.summary.pay, -5000)
  assert.equal(g.summary.rp, -10)
  assert.equal(g.restart(), false)
  assert.match(new Menu(g).results(), /−¥5,000 · −10 RP/)
  assert.equal(g.summary.arrived, false)
  assert.equal(g.p.sprintsWon, 0)
})

test('A sprint accepts a finish from any direction with no checkpoint history', () => {
  const g = setup()
  g.reset(place('tea'))
  const goal = place('house')
  g.p.rep = 300
  const cash = g.p.money
  assert.ok(g.startSprint(0, goal, 2))
  g.activity.count = 0
  const { money: pay, rep } = g.activity.e.wager
  assert.equal(g.p.money, cash - pay)
  assert.equal(g.p.rep, 300 - rep)
  Object.assign(g.c, { x: goal.x + finishRadius + 1, y: goal.y })
  g.tick(0.01)
  assert.ok(g.activity)
  g.c.x -= 2
  g.tick(0.01)
  assert.ok(g.summary.won)
  assert.equal(g.p.money, cash + pay)
  assert.equal(g.p.rep, 300 + rep)
  assert.equal(g.summary.pay, pay)
  assert.equal(g.summary.rp, rep)
  assert.equal(g.p.wins, 1)
  assert.equal(new Game(g.fx, g.storage).p.sprintsWon, 1)
  assert.deepEqual(g.p.records, {})
})

test('Sprint opponents have drivable lines to map landmarks and gain pace at higher tiers', () => {
  for (const base of ['tea', 'summit', 'port']) {
    const index = friends.findIndex((f) => f.home === base)
    for (const target of places) {
      const car = { ...place(base) }
      if (dist(car, target) < 90 * U) continue
      const first = openRun(car, target, 0, index).rivals[0]
      const last = openRun(car, target, 4, index).rivals[0]
      assert.ok(Number.isFinite(first.finishTime) && last.finishTime < first.finishTime)
      assert.ok(Math.abs(dist(first.path.at(-1), target) - finishRadius) < 0.001)
      assert.ok(
        first.path.every((p) => !touches(p.x, p.y, p.a)),
        base + ' to ' + target.id,
      )
    }
  }
})

test('Tofu orders require the car at the store. Late or damaged orders pay less', () => {
  const g = setup()
  assert.equal(g.deliver('tea'), false)
  g.reset(place('tofu'))
  g.c.speed = 6
  assert.equal(g.deliver('tea'), false)
  g.c.speed = 0
  assert.equal(g.deliver('x'), false)
  assert.ok(g.deliver('tea'))
  const base = g.activity.e.pay
  g.collision()
  g.collision()
  assert.equal(g.activity.condition, 80)
  g.activity.count = 0
  g.activity.elapsed = 100
  Object.assign(g.c, place('tea'))
  g.tick(0.01)
  assert.equal(g.summary.won, false)
  assert.ok(g.summary.pay > 0 && g.summary.pay < base * 0.5)
  assert.equal(new Game(g.fx, g.storage).p.deliveries, 1)
})

test('AE86 liveries alternate without losing the prior wrap, paint, or stored ownership', () => {
  const g = setup()
  assert.equal(partOffer(stock('civic'), 'tofu'), null)
  assert.match(g.upgrade('tofu'), /Park/)
  g.reset(place('garage'))
  g.p.money = 400000
  assert.match(g.upgrade('tofu'), /installed/)
  assert.equal(g.p.money, 272000)
  g.upgrade('livery')
  assert.equal(g.c.tofu, 0)
  assert.equal(g.c.livery, 1)
  const cash = g.p.money
  g.upgrade('tofu')
  g.upgrade('tofu')
  g.upgrade('tofu')
  const loaded = new Game(g.fx, g.storage)
  assert.equal(loaded.c.tofu, 1)
  assert.equal(loaded.c.livery, 0)
  assert.equal(loaded.c.color, stock('hachi').color)
  assert.deepEqual(loaded.c.stored, ['livery'])
  assert.equal(loaded.p.money, cash)
})

// Exercise the same throttle, brake and steering inputs used in the game.
// The controller tracks a rounded version of the route chosen at the start.
function driveToDestination(g) {
  const { min, max, abs, sqrt, sign, atan2 } = Math
  const car = g.c
  const path = sprintLine(g.activity.path)
  let idx = 0,
    limit = 0
  for (let i = 0; i < path.length; i++) {
    const p = path[i]
    const a = path[max(0, i - 3)],
      b = path[min(i + 3, path.length - 1)]
    const r = dist(a, b) / U / max(0.001, abs(turn(b.a - a.a)))
    p.limit = min(94 / 3.6, sqrt(8.5 * max(8, r)))
  }
  for (let n = 0; n < 120 * 120 && g.activity; n++) {
    let best = Infinity,
      j = idx
    for (let i = max(0, idx - 6); i < min(idx + 24, path.length); i++) {
      const d = dist(car, path[i])
      if (d < best) {
        best = d
        j = i
      }
    }
    idx = j
    const speed = car.speed / 3.6
    limit = 94 / 3.6
    for (let i = idx; i < min(path.length, idx + 130); i++)
      limit = min(limit, sqrt(path[i].limit ** 2 + 2 * 8.8 * max(0, ((i - j) * 20) / U - 0.13 * speed)))
    const p = path[min(idx + Math.floor((98 + speed * 5.7) / 20), path.length - 1)]
    const error = turn(atan2(p.x - car.x, car.y - p.y) - car.a)
    const steer = error - car.yaw * 0.09 - car.steering * 0.3
    g.tick(1 / 120, {
      h: abs(steer) > 0.025 ? sign(steer) : 0,
      v: speed > limit + 0.8 ? -1 : speed < limit ? 1 : 0,
    })
  }

  assert.ok(g.summary)
  assert.equal(g.summary.won, true)
  assert.equal(g.summary.arrived, true)
}

for (const order of orders) {
  test('Deliver the ' + order.id + ' order on time in traffic in the stock AE86', (t) => {
    // Reproduce the named driver crossing the port delivery route at 9 s.
    if (order.id === 'port') t.mock.method(Math, 'random', rand(2))
    const g = setup()
    g.reset(place('tofu'))
    assert.ok(g.deliver(order.id))
    driveToDestination(g)
    assert.equal(g.summary.condition, 100)
    assert.equal(g.summary.pay, order.pay)
  })
}

for (const [base, target] of [
  ['tea', 'port'],
  ['tea', 'summit'],
  ['tea', 'style'],
  ['port', 'house'],
  ['summit', 'tea'],
]) {
  test('Beat a moving rival from ' + base + ' to ' + target + ' in the stock AE86', () => {
    const g = setup()
    g.p.time = meetHours[base].period
    g.p.rep = 100
    g.refreshSocial()
    g.reset(place(base))
    assert.ok(
      g.startSprint(
        friends.findIndex((f) => f.home === base),
        place(target),
      ),
    )
    driveToDestination(g)
    assert.ok(g.summary.val < g.summary.rival.finishTime)
  })
}

test('Restarting a completed delivery restores progress and the original destination', () => {
  const g = setup()
  g.reset(place('tofu'))
  const before = structuredClone(g.p)
  const { x, y } = g.c
  assert.ok(g.deliver('tea'))
  const { target } = g.activity
  g.activity.count = 0
  Object.assign(g.c, { x: target.x, y: target.y })
  g.tick(0.01)
  assert.ok(g.summary.won)
  assert.equal(g.restart(), true)
  assert.equal(g.activity.target.name, target.name)
  assert.equal(g.c.x, x)
  assert.equal(g.c.y, y)
  assert.deepEqual(new Game(g.fx, g.storage).p, before)
})

test('Both resources must cover the quoted wager. Reject invalid choices before starting', () => {
  const g = setup()
  g.reset(place('tea'))
  const goal = place('house')
  const menu = new Menu(g)
  menu.opponent = 0
  menu.loc = goal
  assert.doesNotMatch(menu.sprint(), /data-a="launch"/)
  assert.equal(g.startSprint(0, goal), false)
  assert.ok(g.meet(0))
  const offers = sprintWagers(travelDistance(directions(g.c, goal)), g.tier)
  assert.equal(offers.length, 3)
  assert.deepEqual(offers[0], { money: 5000, rep: 10 })
  for (const [choice, wager] of offers.entries()) {
    for (const field of ['money', 'rep']) {
      Object.assign(g.p, wager)
      g.p[field]--
      const before = structuredClone(g.p)
      assert.equal(g.startSprint(0, goal, choice), false)
      assert.deepEqual(g.p, before)
      assert.equal(g.activity, null)
    }
  }
  g.p.money = 1_000_000
  g.p.rep = 500
  for (const invalid of [-1, 3, 0.5, NaN, { money: 1, rep: 1 }])
    assert.equal(g.startSprint(0, goal, invalid), false)
  assert.ok(g.startSprint(0, goal, 1))
  assert.deepEqual(g.activity.e.wager, offers[1])
  assert.equal(g.startSprint(0, goal, 1), false)
  assert.equal(g.p.money, 1_000_000 - offers[1].money)
})

test('A new sprint commits the stake across reloads and keeps drift and cruise bonuses out of the bet', () => {
  const g = setup()
  g.reset(place('tea'))
  g.p.money = 5000
  g.p.rep = 10
  g.points = 249
  assert.ok(g.startSprint(0, place('house')))
  assert.equal(g.p.rep, 0)
  assert.equal(g.p.money, 0)
  assert.deepEqual(new Game(g.fx, g.storage).p, g.p)
  g.combo = 550
  g.bank()
  g.c.speed = 90
  g.scoring(0.1)
  assert.equal(g.p.bestDrift, 550)
  assert.equal(g.points, 249)
  g.c.speed = 0
  g.activity.count = 0
  g.activity.elapsed = g.activity.rivals[0].finishTime
  g.tick(0.01)
  assert.equal(g.summary.won, false)
  assert.equal(g.p.money, 0)
  assert.equal(g.p.rep, 0)
  assert.equal(g.restart(), false)
  assert.equal(g.rematch(), false)
  assert.deepEqual(new Game(g.fx, g.storage).p, g.p)
})

test('Rematch confirmation keeps the last result, advances the tier and commits a fresh identical stake', () => {
  const g = setup()
  const menu = new Menu(g, { draw() {} }, { snap() {} })
  menu.close = () => {
    g.mode = ''
  }
  menu.render = () => {}
  g.reset(place('tea'))
  g.p.rep = 400
  g.p.wins = 2
  const { x, y } = g.c
  const cash = g.p.money
  const goal = place('house')
  assert.ok(g.startSprint(0, goal, 2))
  const wager = g.activity.e.wager
  g.activity.count = 0
  Object.assign(g.c, { x: goal.x, y: goal.y })
  g.tick(0.01)
  assert.equal(g.summary.won, true)
  assert.equal(g.restart(), false)
  const before = structuredClone(g.p)
  menu.handle('confirmRematch')
  assert.equal(g.activity, null)
  menu.handle('rematch')
  assert.match(menu.results(), /New stake/)
  menu.handle('cancelRetry')
  assert.deepEqual(g.p, before)
  menu.handle('rematch')
  menu.handle('confirmRematch')
  assert.equal(g.activity.e.tier, 1)
  assert.equal(g.activity.target, goal)
  assert.equal(g.activity.rivals[0].index, 0)
  assert.equal(g.c.x, x)
  assert.equal(g.c.y, y)
  assert.deepEqual(g.activity.e.wager, wager)
  assert.equal(g.p.wins, 3)
  assert.equal(g.p.sprintsWon, 1)
  assert.equal(g.p.money, cash)
  assert.equal(g.p.rep, 400)
  assert.equal(g.rematch(), false)
  assert.deepEqual(new Game(g.fx, g.storage).p, g.p)
})
