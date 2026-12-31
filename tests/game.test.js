import { meetHours } from '../src/social.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, place, result } from '../src/game.js'
import { crossesGate, stripeHalfDepth } from '../src/checkpoint.js'
import { catalog, drive, newCar, parts, stock, touches } from '../src/drive.js'
import { cars, dist, events, friends, places, route, start } from '../src/city.js'

const fx = { play() {}, update() {} }
const dt = 1 / 120
function storage() {
  const data = new Map()
  return { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) }
}
function advance(g, t, k = { v: 0, h: 0 }) {
  for (let n = 0; n < Math.round(t / dt); n++) g.tick(dt, k)
}

test('The starter budget buys a Civic. Tires and a hat require more cash and survive a reload.', () => {
  const s = storage(),
    g = new Game(fx, s)
  g.reset(place('house'))
  g.p.money += 650_000
  g.buyHouse()
  g.reset(place('dealer'))
  assert.equal(g.c.type, 'hachi')
  assert.match(g.choose('skyline'), /Need/)
  assert.equal(g.p.money, 165000)
  assert.ok(!g.p.garage.skyline)
  g.choose('civic')
  g.reset(place('garage'))
  assert.match(g.upgrade('tires'), /Need/)
  assert.equal(g.c.tires, 0)
  g.p.money += 31_500
  g.upgrade('tires')
  g.reset(place('style'))
  g.equip('head', 1)
  assert.equal(g.p.money, 0)
  assert.match(g.equip('bag', 1), /Need/)
  g.reset(place('garage'))
  assert.match(g.upgrade('brakes'), /Need/)
  g.reset(place('house'))
  g.choose('hachi')
  assert.equal(g.c.tires, 0)
  g.choose('civic')
  const other = new Game(fx, s)
  assert.deepEqual(other.p, g.p)
  assert.equal(other.c.tires, 1)
  assert.equal(other.p.look.head, 1)
  assert.equal(other.c.code, 'EK9')
})

test('Upgrades stop at their limits and persist per vehicle without stacking on reset', () => {
  const g = new Game(fx)
  g.p.money = 100_000_000
  g.p.rep = 3000
  g.reset(place('house'))
  g.buyHouse()
  assert.equal(catalog.length, 10)
  for (const m of catalog) {
    if (m.type !== g.p.car) {
      g.reset(place('dealer'))
      assert.match(g.choose(m.type, g.carCount === 3 ? g.p.car : null), /purchased/)
    }
    g.reset(place('garage'))
    for (const [id, { prices, body }] of Object.entries(parts)) {
      assert.equal(g.c[id], 0)
      if (id === 'turbo' && m.factoryTurbo) continue
      if (id === 'tofu' && m.type !== 'hachi') continue
      for (let i = 0; i < prices.length; i++) {
        const cash = g.p.money
        assert.match(g.upgrade(id), /installed/)
        assert.equal(g.c[id], i + 1)
        assert.equal(g.p.money, cash - prices[i])
      }
      const cash = g.p.money
      if (body) {
        assert.match(g.upgrade(id), /removed/)
        assert.equal(g.c[id], 0)
        assert.equal(g.p.money, cash)
        assert.match(g.upgrade(id), /installed/)
      } else assert.match(g.upgrade(id), /Already/)
      assert.equal(g.c[id], prices.length)
      assert.equal(g.p.money, cash)
    }
    g.upgrade('paint', '#ff792a')
    g.reset()
    assert.equal(g.c.color, '#ff792a')
    assert.equal(g.c.hp, Math.round(m.hp * (m.factoryTurbo ? 1.405 : 1.945)))
    assert.equal(g.c.maxSpeed, Math.round(m.maxSpeed * (m.factoryTurbo ? 1.174 : 1.351)))
  }
  g.reset(place('style'))
  assert.match(g.equip('dye', 5), /Equipped/)
})

test('Acceleration shifts weight rearward, braking loads the front, and throttle modulation works', () => {
  for (const type of ['hachi', 'civic', 'gc8']) {
    const car = newCar(stock(type)),
      reduced = newCar(stock(type))
    const resting = { FR: 0.53, FF: 0.62, AWD: 0.58 }[car.drive]
    for (let i = 0; i < 190; i++) {
      drive(car, { v: 1, h: 0 }, dt)
      drive(reduced, { v: 1, h: 0, shift: true }, dt)
    }
    assert.ok(car.load < resting)
    assert.ok(car.speed > reduced.speed)
    const before = car.speed
    for (let i = 0; i < 42; i++) drive(car, { v: -1, h: 0 }, dt)
    assert.ok(car.load > resting)
    assert.ok(car.speed < before)
  }
})

function handbrakeEntry(assist) {
  const c = newCar(stock('hachi'), { x: 1960, y: 2150, a: 0 })
  for (let i = 0; i < 440; i++) drive(c, { v: 1, h: 0 }, dt, assist)
  for (let i = 0; i < 35; i++) drive(c, { v: 1, h: 1, brake: true }, dt, assist)
  assert.ok(c.yaw > 1 && c.slip < 0)
  return c
}

test('Manual countersteering arrests rotation after a handbrake entry', () => {
  const c = handbrakeEntry(false)
  const held = { ...c }
  // Allow the rack to traverse from right lock to left and measure at 0.5 s.
  for (let i = 0; i < 60; i++) {
    drive(c, { v: 0, h: -1 }, dt, false)
    drive(held, { v: 0, h: 1 }, dt, false)
  }
  assert.ok(Math.abs(c.yaw) < 0.3 && held.yaw > 1 && Math.abs(c.slip) < Math.abs(held.slip))
})

test('Drift assist counters a handbrake slide when the driver releases the wheel', () => {
  const assisted = handbrakeEntry()
  const manual = handbrakeEntry(false)
  const released = { v: 0, h: 0 }
  for (let i = 0; i < 50; i++) {
    drive(assisted, released, dt)
    drive(manual, released, dt, false)
  }
  assert.ok(assisted.slip < -0.2 && assisted.steering < 0)
  assert.equal(manual.steering, 0)
  for (let i = 0; i < 50; i++) {
    drive(assisted, released, dt)
    drive(manual, released, dt, false)
  }
  assert.ok(Math.abs(assisted.slip) < Math.abs(manual.slip) / 2)
  assert.ok(Math.abs(assisted.yaw) < Math.abs(manual.yaw) / 2)
})

test('Drift links multiply, banking pays once, contact cancels a chain and a spin forfeits points', () => {
  const g = new Game(fx)
  const score = (slip) => {
    Object.assign(g.c, { speed: 90, slip })
    g.scoring(0.1)
  }
  const cash = g.p.money
  for (let i = 0; i < 10; i++) score(0.6)
  score(-0.6)
  assert.equal(g.mult, 1.5)
  for (let i = 0; i < 8; i++) score(-0.6)
  const value = Math.floor(g.combo)
  assert.ok(value >= 500)
  for (let i = 0; i < 19; i++) score(0)
  assert.equal(g.p.bestDrift, value)
  assert.equal(g.p.money, cash + value * 6)
  g.reset(place('style'))
  assert.match(g.equip('top', 7), /Equipped/)
  score(0.6)
  const beforeCatch = g.combo
  score(1.5)
  assert.equal(g.combo, beforeCatch)
  score(0.5)
  assert.ok(g.combo > beforeCatch)
  score(1.5)
  assert.ok(g.combo > beforeCatch)
  score(1.5)
  assert.equal(g.combo, 0)
  score(0.5)
  g.collision()
  assert.equal(g.combo, 0)
  assert.equal(g.p.money, cash + value * 6)
})

test('All marked routes are continuous and the car can fit along them', () => {
  for (const to of places) {
    const path = route(start, to)
    assert.equal(path.at(-1), to)
    assert.ok(dist(start, path[0]) < 90, to.name)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        gap = dist(a, b),
        angle = Math.atan2(b.x - a.x, a.y - b.y)
      assert.ok(gap < 450, to.name)
      for (let k = 0; k < gap; k += 15) {
        const x = a.x + ((b.x - a.x) * k) / gap,
          y = a.y + ((b.y - a.y) * k) / gap
        assert.equal(touches(x, y, angle), false, to.name)
        assert.ok(
          cars.every((o) => dist(o, { x, y }) >= 67),
          to.name + ' clears parked cars',
        )
      }
    }
  }
})

test('Meets allow walking, waving, earning a one-time reward, unlocking gear and cruising', () => {
  const g = new Game(fx)
  const original = g.p.money
  g.reset(place('style'))
  assert.match(g.equip('head', 4), /Meet/)
  g.started = true
  for (const [i, f] of friends.entries()) {
    g.p.time = meetHours[f.home].period
    g.refreshSocial()
    g.reset(place(f.home))
    assert.equal(g.tip.kind, 'meet')
    assert.ok(cars.every((o) => dist(o, g.c) > 75))
    g.enter()
    assert.ok(g.foot)
    g.wave()
    assert.ok(g.reply)
    assert.ok(g.meet(i))
    assert.ok(!g.meet(i))
    assert.equal(g.p.money, original + 5000 * (i + 1))
    g.enter()
    assert.ok(!g.foot)
    g.cruise(i)
    g.reset(start)
    advance(g, 2, { v: 1, h: 0 })
    assert.equal(g.convoy.type, f.car.type)
    assert.ok(dist(g.c, g.convoy) > 110 && dist(g.c, g.convoy) < 230)
    g.cruise(i)
    assert.equal(g.convoy, null)
  }
  g.reset(place('style'))
  assert.match(g.equip('head', 4), /Equipped/)
})

test('A pause freezes a run, and roadside recovery costs three seconds', () => {
  const g = new Game(fx)
  g.reset(place('bay'))
  g.race('bay')
  advance(g, 2.6)
  const before = g.activity.elapsed
  g.mode = 'pause'
  advance(g, 0.5, { v: 1, h: 1 })
  assert.equal(g.activity.elapsed, before)
  g.mode = ''
  g.enter()
  assert.equal(g.foot, false)
  g.reset()
  assert.equal(g.activity.elapsed, before + 3)
})

test('A fast crossing counts only if the swept car center intersects the visible stripe', () => {
  const gate = { target: { x: 0, y: 0, a: 0 }, width: 100 }
  assert.equal(crossesGate(gate, 0, 170, { x: 0, y: stripeHalfDepth + 1 }), false)
  assert.equal(crossesGate(gate, 0, 170, { x: 0, y: stripeHalfDepth }), true)
  assert.equal(crossesGate(gate, 100, 80, { x: 100, y: -80 }), true)
  assert.equal(crossesGate(gate, 101, 80, { x: 101, y: -80 }), false)
  // The car returns to the lane after passing the stripe on the shoulder.
  assert.equal(crossesGate(gate, 200, 80, { x: 60, y: -80 }), false)
  assert.equal(crossesGate(gate, 200, 80, { x: -200, y: -80 }), true)
})

test('At night every checkpoint and the finish wait for the car center to enter the stripe', () => {
  const g = new Game(fx)
  g.p.time = 'night'
  g.reset(place('bay'))
  g.race('bay')
  g.traffic = []
  g.activity.count = 0
  while (g.activity) {
    const { gate, target } = g.activity
    function tickBeforeGate(distance) {
      g.c.x = target.x - Math.sin(target.a) * distance
      g.c.y = target.y + Math.cos(target.a) * distance
      g.c.a = target.a
      g.tick(dt)
    }
    tickBeforeGate(100)
    assert.equal(g.activity?.gate, gate, 'Headlights must not trigger a gate')
    tickBeforeGate(stripeHalfDepth + 1)
    assert.equal(g.activity?.gate, gate, 'The nose alone must not trigger a gate')
    tickBeforeGate(stripeHalfDepth - 1)
    if (g.activity) assert.ok(g.activity.gate > gate)
    else assert.equal(gate, g.summary.e.len - 155)
  }
  assert.equal(g.mode, 'results')
})

test('Lower times and higher scores win. Worse follow-up runs preserve bests and rewards.', () => {
  const s = storage(),
    g = new Game(fx, s)
  for (const { id } of events.filter((e) => !e.rivals)) {
    const high = id === 'north'
    let best
    for (const success of [false, true, false]) {
      g.mode = ''
      g.reset(place(id))
      g.race(id)
      const { e } = g.activity
      const cash = g.p.money
      const val = e.par + (success === high ? 10 : -10)
      if (success) best = +val.toFixed(2)
      Object.assign(g.activity, { elapsed: val, best: val })
      g.end()
      assert.equal(g.summary.won, success)
      assert.equal(g.p.money, cash + (success ? e.pay : Math.round(e.pay * 0.48)))
    }
    const record = new Game(fx, s).p.records[id]
    assert.equal(record.value, best)
    assert.ok(record.won)
  }
  g.reset(place('style'))
  assert.match(g.equip('face', 4), /Equipped/)
})

test('Red Leaf Drift archives old points, ranks by finish and saves the quickest race time', () => {
  const s = storage()
  const solo = { value: 2550, won: true, type: 'silvia' }
  s.setItem('touge-club-v1', JSON.stringify({ records: { drift: solo }, bestDrift: 700 }))
  const g = new Game(fx, s)
  assert.deepEqual(g.p.redLeafTrial, solo)
  assert.equal(g.p.records.drift, undefined)
  assert.equal(g.p.wins, 1)
  assert.equal(g.p.bestDrift, 700)
  assert.equal(g.challenge('drift').par, null)
  assert.ok(place('drift').rivals)
  assert.equal(g.race('drift'), false)
  assert.equal(g.waypoint.id, 'drift')

  for (const [seconds, rank] of [
    [68, 3],
    [54, 1],
    [56, 1],
  ]) {
    g.mode = ''
    g.reset(place('drift'))
    assert.ok(g.race('drift'))
    const a = g.activity
    assert.deepEqual(
      a.rivals.map((r) => r.name),
      ['Yui', 'Nao'],
    )
    a.count = 0
    a.elapsed = seconds - dt
    // Even a high banked score can't win a slow run.
    if (rank === 3) {
      g.combo = 3000
      g.bank()
    }
    g.tick(dt)
    g.end()
    assert.equal(g.summary.val, seconds)
    assert.equal(g.summary.rank, rank)
    assert.equal(g.summary.won, rank === 1)
    assert.equal(g.summary.standings[rank - 1].name, 'You')
    assert.equal(g.summary.pay, rank === 1 ? 125000 : 60000)
  }
  const saved = new Game(fx, s).p
  assert.equal(result('drift', saved.records.drift.value), '0:54.00')
  assert.equal(saved.records.drift.won, true)
  assert.equal(saved.wins, 3)
  assert.deepEqual(saved.redLeafTrial, solo)
})
