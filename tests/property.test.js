import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, place } from '../src/game.js'
import { homes, route, dist, cars } from '../src/city.js'
import { stock, touches } from '../src/drive.js'
import { Menu } from '../src/menu.js'

const fx = { play() {} }
function storage(data) {
  let json = JSON.stringify(data)
  return {
    getItem: () => json,
    setItem: (_, v) => {
      json = v
    },
  }
}

test('New drivers start at their apartment. Remote shopping only sets a waypoint', () => {
  const g = new Game(fx)
  g.p.money = 2_000_000
  assert.equal(g.tip.id, 'apartment')
  assert.equal(g.capacity, 1)
  assert.equal(g.carCount, 1)
  assert.equal(dist(g.c, homes.apartment.slots[0]), 0)
  const menu = new Menu(g)
  menu.close = () => {}
  const before = structuredClone(g.p)
  const car = g.c
  for (const id of ['style', 'dealer', 'house', 'garage']) {
    menu.open(place(id).kind, id)
    assert.equal(g.mode, '', id)
    assert.match(g.toast, /Visit/)
    menu.loc = place(id)
    assert.doesNotMatch(menu.map(), /data-a="travel"/)
    menu.handle('nav:' + id)
    assert.equal(g.waypoint, menu.loc)
    assert.equal(g.c, car)
    assert.ok(g.path.length)
  }
  assert.match(menu.home(), /data-a="collection"/)
  assert.match(menu.home(), /nav:house/)
  assert.doesNotMatch(menu.home(), /data-a="buyHouse"/)
  assert.match(g.buyHouse(), /Visit/)
  assert.match(g.choose('civic', 'hachi'), /Visit/)
  assert.match(g.equip('hair', 1), /Visit/)
  assert.match(g.equip('head', 1), /Visit/)
  assert.deepEqual(g.p, before)
})

test('Car selection requires the current home and brings the selected car out at the curb', () => {
  const g = new Game(fx)
  const menu = new Menu(g)
  g.p.money = 1_000_000
  g.reset(place('house'))
  g.buyHouse()
  g.reset(place('dealer'))
  g.choose('civic')
  const remote = () => {
    menu.open('collection')
    assert.equal(g.mode, '')
    assert.match(g.choose('hachi'), /home garage/)
    assert.equal(g.c.type, 'civic')
  }
  remote()
  g.reset(place('apartment'))
  remote()
  g.reset(place('house'))
  g.c.speed = 10
  remote()
  g.reset(place('dealer'))
  g.enter()
  Object.assign(g.driver, homes.house.slots[2])
  assert.equal(g.tip.id, 'house')
  assert.ok(g.foot)
  g.choose('hachi')
  assert.equal(g.c.type, 'hachi')
  assert.equal(dist(g.c, homes.house.slots[0]), 0)
  assert.equal(g.foot, false)
  assert.equal(g.parked[0].type, 'civic')
})

test('Each building offers only its own services', () => {
  const g = new Game(fx)
  const menu = new Menu(g)
  const collection = menu.collection()
  assert.match(collection, /data-a="inspect:hachi"/)
  assert.doesNotMatch(collection, /data-a="(garagePage:|buy|category:|dealer)/)
  g.reset(place('garage'))
  const workshop = menu.garage()
  assert.match(workshop, /data-a="part:engine"/)
  assert.match(workshop, /data-a="garagePage:ecu"/)
  assert.doesNotMatch(workshop, /data-a="(inspect:|collection|category:|dealer)/)
  g.reset(place('style'))
  const store = menu.style()
  assert.match(store, /data-a="category:hair"/)
  assert.doesNotMatch(store, /data-a="(garagePage:|inspect:|collection|dealer)/)
})

test('Trading requires the current car and enough cash, and preserves other progress', () => {
  const s = storage()
  const g = new Game(fx, s)
  g.reset(place('dealer'))
  const original = structuredClone(g.p)
  assert.match(g.choose('civic'), /Parking full/)
  assert.match(g.choose('civic', 'silvia'), /Parking full/)
  assert.match(g.choose('skyline', 'hachi'), /Need/)
  assert.deepEqual(g.p, original)
  g.c.speed = 10
  assert.match(g.choose('civic', 'hachi'), /Visit/)
  g.c.speed = 0
  g.enter()
  assert.ok(g.foot)
  assert.match(g.choose('civic', 'hachi'), /purchased/)
  assert.equal(g.carCount, 1)
  assert.equal(g.p.money, 165000 + 55000 - 148000)
  assert.equal(g.p.car, 'civic')
  assert.equal(g.p.garage.hachi, undefined)
  assert.equal(g.foot, false)
  assert.ok(g.nearby('dealer'))
  assert.deepEqual(new Game(fx, s).p, g.p)
})

test('The house adds two physical spaces, persists on reload and cannot be bought twice', () => {
  const s = storage()
  const g = new Game(fx, s)
  g.reset(place('house'))
  assert.match(g.buyHouse(), /Need/)
  g.p.money = 1_500_000
  assert.match(g.buyHouse(), /Moved in/)
  assert.match(g.buyHouse(), /Already/)
  assert.equal(g.p.money, 850000)
  assert.equal(g.capacity, 3)
  g.reset(place('garage'))
  g.upgrade('engine')
  g.reset(place('dealer'))
  const initial = g.p.money
  assert.match(g.choose('civic'), /purchased/)
  assert.match(g.choose('gc8'), /purchased/)
  assert.equal(g.p.money, initial - 148000 - 268000)
  assert.match(g.choose('silvia'), /Parking full/)
  assert.equal(g.carCount, 3)
  const saved = new Game(fx, s)
  assert.equal(saved.tip.id, 'house')
  assert.equal(dist(saved.c, homes.house.slots[0]), 0)
  assert.deepEqual(
    saved.parked.map((q) => q.label),
    ['Driveway', 'Garage'],
  )
  assert.equal(saved.parked[0].engine, 1)
  saved.choose('hachi')
  assert.equal(saved.c.engine, 1)
  assert.equal(new Set([saved.c, ...saved.parked].map((c) => c.type)).size, 3)
})

test('Streetwear gates both shopping and changes to owned or free styles, including on foot', () => {
  const s = storage()
  const g = new Game(fx, s)
  g.reset(place('style'))
  g.c.speed = 20
  assert.match(g.equip('hair', 1), /Visit/)
  g.c.speed = 0
  g.enter()
  assert.ok(g.foot)
  const initial = g.p.money
  assert.match(g.equip('head', 1), /Equipped/)
  assert.match(g.equip('hair', 1), /Equipped/)
  assert.match(g.equip('head', 0), /Equipped/)
  assert.equal(g.p.money, initial - 2500)
  assert.match(g.equip('head', 4), /Meet 3/)
  Object.assign(g.driver, place('house'))
  assert.match(g.equip('head', 1), /Visit/)
  assert.match(g.equip('hair', 0), /Visit/)
  assert.deepEqual(new Game(fx, s).p.look, g.p.look)
  assert.equal(g.p.look.head, 0)
  assert.equal(g.p.look.hair, 1)
})

test('Legacy cars stay accessible even when the fleet exceeds home capacity', () => {
  const types = ['hachi', 'civic', 'integra', 'supra']
  const garage = Object.fromEntries(types.map((type) => [type, stock(type)]))
  garage.civic.turbo = 3
  const g = new Game(fx, storage({ garage, car: 'supra' }))
  assert.equal(g.carCount, 4)
  assert.equal(g.capacity, 1)
  assert.equal(g.parked.length, 0)
  g.choose('civic')
  assert.equal(g.c.turbo, 3)
  assert.equal(g.carCount, 4)
  g.reset(place('dealer'))
  assert.match(g.choose('gc8'), /Parking full/)
})

test('Both homes have usable bays and clear routes to the stores and house', () => {
  for (const home of Object.values(homes)) {
    for (const slot of home.slots) assert.equal(touches(slot.x, slot.y, slot.a), false)
    for (const id of ['house', 'apartment', 'dealer', 'style']) {
      const path = [home.slots[0], ...route(home.slots[0], place(id))]
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i]
        for (let j = 0; j < dist(a, b); j += 8) {
          const t = j / dist(a, b)
          const p = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
          assert.equal(touches(p.x, p.y, Math.atan2(b.x - a.x, a.y - b.y)), false, id)
          assert.ok(
            [...cars, ...home.slots.slice(1)].every((o) => dist(p, o) > 67),
            id,
          )
        }
      }
    }
  }
})
