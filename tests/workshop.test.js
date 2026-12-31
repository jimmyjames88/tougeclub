import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, place } from '../src/game.js'
import { catalog, drive, newCar, parts, partOffer, stock, topSpeed, torqueCurve } from '../src/drive.js'
import { start } from '../src/city.js'

const fx = { play() {} }
function store(profile) {
  let json = JSON.stringify(profile)
  return {
    getItem: () => json,
    setItem: (key, value) => {
      json = value
    },
  }
}
const shop = place('garage')
test('Only a parked car and its driver at Kaze Motors can modify the build', () => {
  const g = new Game(fx)
  g.p.money = 1000000
  const origin = g.c.x
  g.visit('garage')
  assert.equal(g.waypoint, shop)
  assert.equal(g.c.x, origin)
  const check = () => {
    const before = JSON.stringify(g.p)
    assert.equal(g.atGarage, false)
    assert.match(g.upgrade('engine'), /Park/)
    assert.match(g.upgrade('hood'), /Park/)
    assert.match(g.upgrade('paint', '#ff792a'), /Park/)
    assert.match(g.tune(-4, 5), /Park/)
    assert.equal(JSON.stringify(g.p), before)
  }
  check()
  g.foot = true
  Object.assign(g.driver, shop)
  check()
  g.reset(shop)
  g.c.speed = 13
  check()
  g.c.speed = 0
  assert.equal(g.atGarage, true)
  assert.match(g.upgrade('ecu'), /installed/)
  assert.match(g.upgrade('hood'), /installed/)
  g.enter()
  assert.equal(g.foot, true)
  assert.equal(g.atGarage, true)
  Object.assign(g.driver, start)
  check()
  g.reset(place('cedar'))
  g.race('cedar')
  Object.assign(g.c, shop)
  check()
})

test('A legacy garage keeps paid parts and records, with defaults for new options', () => {
  const s = store({
    garage: { hachi: { type: 'hachi', color: '#ff792a', engine: 3, hood: 1, steer: 2 } },
    records: { bay: { value: 31, won: true }, climb: { value: 86, won: false } },
    money: 34000,
  })
  const g = new Game(fx, s)
  assert.equal(g.c.hp, 183)
  assert.equal(g.p.driftAssist, true)
  assert.equal(g.c.band, 0)
  assert.equal(g.c.turbo, 0)
  assert.equal(g.p.wins, 1)
  g.reset(shop)
  g.upgrade('hood')
  g.upgrade('engine', undefined, 0)
  assert.equal(g.c.hp, 130)
  const reload = new Game(fx, s)
  reload.reset(shop)
  reload.upgrade('engine', undefined, 3)
  reload.upgrade('hood')
  assert.equal(reload.c.hp, 183)
  assert.equal(reload.c.hood, 1)
  assert.equal(reload.p.money, 34000)
  assert.equal(reload.p.records.bay.value, 31)
})

test('Only naturally aspirated cars accept turbo kits. Fully upgrading the AE86 takes ¥5,818,000', () => {
  const g = new Game(fx)
  g.reset(shop)
  g.p.money = 10_000_000
  g.p.rep = 3000
  for (const [id, part] of Object.entries(parts)) {
    if (part.body) continue
    for (let i = 0; i < part.prices.length; i++) g.upgrade(id)
  }
  assert.equal(g.p.money, 10_000_000 - 5_818_000)
  const eligible = catalog.filter((m) => partOffer(stock(m.type), 'turbo')).map((m) => m.type)
  assert.deepEqual(eligible, ['hachi', 'civic', 'integra', 's2000'])
  g.reset(place('dealer'))
  g.choose('gc8', 'hachi')
  g.reset(shop)
  const wallet = g.p.money
  assert.match(g.upgrade('turbo'), /Factory turbo/)
  assert.equal(g.p.money, wallet)
  assert.equal(g.c.turbo, 0)
})

test('Paid stages can be swapped without repurchasing them or skipping an unpaid level', () => {
  const g = new Game(fx)
  g.reset(shop)
  g.p.money = 500000
  g.p.rep = 3000
  assert.equal(partOffer(g.p.garage.hachi, 'turbo', 2), null)
  g.upgrade('tires')
  g.upgrade('tires')
  const wallet = g.p.money
  const rep = g.p.rep
  for (const level of [0, 2, 1, 0]) {
    g.upgrade('tires', undefined, level)
    assert.equal(g.c.tires, level)
    assert.equal(g.p.money, wallet)
    assert.equal(g.p.rep, rep)
  }
  g.upgrade('tires', undefined, 3)
  assert.equal(g.p.money, wallet - parts.tires.prices[2])
  assert.equal(g.c.tires, 3)
  g.reset(start)
  assert.match(g.upgrade('tires', undefined, 0), /Park/)
  assert.equal(g.c.tires, 3)
})

test('Standalone ECU is a one-time purchase per car and saves bounded, free remaps', () => {
  const s = store()
  const g = new Game(fx, s)
  g.reset(shop)
  assert.match(g.tune(3, -4), /Install/)
  assert.match(g.upgrade('ecu'), /Need/)
  g.p.money = 500000
  g.upgrade('ecu')
  assert.match(g.upgrade('ecu'), /Already/)
  assert.match(g.tune(-20, 9), /saved/)
  assert.deepEqual([g.c.band, g.c.limit], [-5, 5])
  g.tune(3, -4)
  assert.equal(g.p.money, 285000)
  g.p.money += 650_000
  g.reset(place('house'))
  g.buyHouse()
  g.reset(place('dealer'))
  g.choose('integra')
  assert.equal(g.c.ecu, 0)
  assert.deepEqual([g.c.band, g.c.limit], [0, 0])
  g.reset(place('house'))
  g.choose('hachi')
  const reloaded = new Game(fx, s)
  assert.deepEqual([reloaded.c.ecu, reloaded.c.band, reloaded.c.limit], [1, 3, -4])
  assert.match(reloaded.tune(0, 0), /Park/)
})

test('Low RPM mapping pulls harder off the line and the express map reaches higher speed', () => {
  function simulate(band, limit) {
    const c = newCar({ ...stock('hachi'), ecu: 1, band, limit })
    let launch
    for (let i = 1; i <= 3600; i++) {
      // Hold the test surface constant for a full minute of straight-line driving.
      c.x = start.x
      c.y = start.y
      drive(c, { v: 1, h: 0 }, 1 / 60)
      if (i === 60) launch = c.speed
    }
    assert.ok(Math.abs(topSpeed(c) - c.speed) < 1)
    return { c, launch }
  }
  const low = simulate(-4, -3),
    mid = simulate(0, 0),
    high = simulate(4, 4)
  assert.ok(low.launch > mid.launch && mid.launch > high.launch)
  assert.ok(low.c.speed < mid.c.speed && mid.c.speed < high.c.speed)
  assert.ok(torqueCurve(low.c, 0.25) > torqueCurve(high.c, 0.25))
  assert.ok(torqueCurve(low.c, 0.9) < torqueCurve(high.c, 0.9))
})

test('Winning promotes the driver and raises all targets while preserving the original result', () => {
  const s = store({ wins: 2 })
  const g = new Game(fx, s)
  const climb = g.challenge('climb'),
    downhill = g.challenge('drift'),
    north = g.challenge('north')
  g.reset(place('climb'))
  g.race('climb')
  g.activity.elapsed = 71.5
  g.end()
  assert.ok(g.summary.won)
  assert.equal(g.summary.e.tier, 0)
  assert.equal(g.tier, 1)
  assert.ok(g.challenge('climb').pay > g.summary.pay)
  assert.ok(g.challenge('climb').par < climb.par)
  assert.equal(g.challenge('drift').par, null)
  assert.ok(g.challenge('drift').pay > downhill.pay)
  assert.ok(g.challenge('north').par > north.par)
  const replay = new Game(fx, s)
  replay.reset(place('climb'))
  replay.race('climb')
  replay.activity.elapsed = 70
  replay.end()
  assert.equal(replay.summary.won, false)
  assert.equal(replay.p.wins, 3)
  assert.equal(replay.p.records.climb.value, 70)
  assert.equal(replay.p.records.climb.won, true)
  for (const [wins, tier] of [
    [0, 0],
    [3, 1],
    [7, 2],
    [12, 3],
    [18, 4],
    [99, 4],
  ]) {
    replay.p.wins = wins
    assert.equal(replay.tier, tier)
  }
})
