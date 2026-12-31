import { meetHours } from '../src/social.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { events, friends, places, start } from '../src/city.js'
import { Game, place } from '../src/game.js'
import { Menu } from '../src/menu.js'

function setup() {
  const g = new Game({ play() {} })
  g.started = true
  const menu = new Menu(g)
  menu.close = () => {
    g.mode = ''
  }
  return { g, menu }
}

test('Remote meets and events offer directions and preserve the car, driver and speed', () => {
  const { g, menu } = setup()
  Object.assign(g.c, { speed: 80, vy: -80 / 3.6 })
  const car = { ...g.c }
  for (const q of places.filter((p) => ['race', 'meet'].includes(p.kind))) {
    menu.loc = q
    assert.match(menu.map(), /Set waypoint/)
    assert.doesNotMatch(menu.map(), /data-a="(travel|start)"/)
    menu.handle('nav')
    assert.equal(g.waypoint, q)
    assert.equal(g.path.at(-1), q)
    if (q.kind === 'race') {
      g.setRoute(null)
      assert.equal(g.race(q.id), false)
      assert.equal(g.waypoint, q)
      assert.equal(g.activity, null)
    }
    assert.deepEqual(g.c, car)
  }
  Object.assign(g.c, { speed: 0, vy: 0 })
  g.enter()
  const driver = { ...g.driver }
  menu.handle('nav:port')
  assert.equal(g.foot, true)
  assert.deepEqual(g.driver, driver)
  assert.equal(g.waypoint, place('port'))
})

test('All event flags require an on-site car and only a confirmed retry returns to the start', () => {
  for (const e of events) {
    const { g, menu } = setup()
    menu.loc = place(e.id)
    menu.handle('nav')
    g.foot = true
    Object.assign(g.driver, e.start)
    assert.equal(g.race(e.id), false)
    assert.equal(g.foot, true)
    assert.match(menu.map(), /Get in your car/)
    g.reset(e.start)
    g.tick(1 / 120, { h: 0, v: 0 })
    assert.equal(g.waypoint, null)
    assert.equal(g.tip.id, e.id)
    assert.match(menu.map(), /data-a="start"/)
    assert.equal(g.race(e.id), true)
    assert.equal(g.activity.e.id, e.id)
    Object.assign(g.c, e.finish)
    g.activity.elapsed = 90
    g.end()
    assert.match(menu.results(), /data-a="restart"/)
    assert.doesNotMatch(menu.results(), /data-a="nav:/)
    assert.equal(g.restart(), true)
    assert.equal(g.activity.e.id, e.id)
    assert.equal(g.c.x, e.start.x)
    assert.equal(g.c.y, e.start.y)
    assert.equal(g.p.records[e.id], undefined)
  }
})

test('Meet drivers at their own venue before inviting them from Friends', () => {
  const { g, menu } = setup()
  assert.match(menu.friends(), /Find a meet/)
  for (const [i, f] of friends.entries()) {
    g.reset(start)
    g.p.time = meetHours[f.home].period
    g.refreshSocial()
    const q = place(f.home)
    menu.venue = q
    assert.match(menu.meet(), new RegExp('data-a="nav:' + q.id + '"'))
    assert.doesNotMatch(menu.meet(), /data-a="hello:/)
    assert.equal(g.meet(i), false)
    g.cruise(i)
    assert.equal(g.friend, null)
    menu.handle('nav:' + q.id)
    assert.equal(g.waypoint, q)
    g.reset(q)
    g.tick(1 / 120, { v: 0, h: 0 })
    assert.equal(g.waypoint, null)
    assert.match(menu.meet(), new RegExp('data-a="hello:' + i + '"'))
    assert.equal(g.meet(i), true)
    assert.equal(g.meet(i), false)
    assert.match(menu.meet(), new RegExp('data-a="friends:' + i + '"'))
    menu.visitor = i
    assert.match(menu.friends(), new RegExp('Cruise with ' + f.name))
    g.cruise(i)
    assert.equal(g.friend, i)
    g.cruise(i)
  }
  assert.equal(g.p.friends.length, friends.length)
})

test('Restart confirmation protects results and restores the pre-race record, wallet and tier', () => {
  const { g, menu } = setup()
  menu.hud = { draw() {} }
  menu.scene = { snap() {} }
  menu.render = () => {}
  g.p.records.climb = { won: true, value: 77, unit: 's', type: 'gc8' }
  g.p.wins = 2
  g.reset(place('climb'))
  const before = structuredClone(g.p)
  g.race('climb')
  g.p.money += 1700
  g.p.rep += 44
  g.activity.elapsed = 16
  g.end()
  assert.equal(g.tier, 1)
  const after = structuredClone(g.p)
  menu.handle('confirmRetry')
  assert.deepEqual(g.p, after)
  menu.handle('restart')
  assert.match(menu.results(), /Erase & restart/)
  menu.handle('cancelRetry')
  assert.deepEqual(g.p, after)
  assert.equal(g.activity, null)
  menu.handle('restart')
  menu.handle('confirmRetry')
  assert.deepEqual(g.p, before)
  assert.equal(g.tier, 0)
  assert.equal(g.summary, null)
  assert.equal(g.activity.e.id, 'climb')
  assert.ok(g.activity.count > 0)
  assert.equal(g.restart(), false)
})
