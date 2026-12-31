import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, place } from '../src/game.js'
import { Menu } from '../src/menu.js'
import { battles, updateMountain, split } from '../src/touge.js'
import { U } from '../src/city.js'

const fx = { play() {} }
const game = () =>
  new Game(fx, {
    getItem() {
      return this.data
    },
    setItem(key, data) {
      this.data = data
    },
  })
function start(g, id) {
  g.mode = ''
  g.reset(place('drift'))
  assert.ok(g.race(id))
  g.activity.count = 0
  return g.activity
}

test('All three battles use the Red Leaf flag without replacing its original race', () => {
  for (const { id } of battles) {
    const g = game(),
      menu = new Menu(g)
    menu.battle = id
    menu.loc = place('drift')
    const p = { ...g.c }
    assert.match(menu.map(), /Set waypoint/)
    assert.equal(g.race(id), false)
    assert.deepEqual(g.c, p)
    assert.equal(g.waypoint, menu.loc)
    g.reset(menu.loc)
    g.enter()
    assert.equal(g.race(id), false)
    g.enter()
    assert.match(menu.map(), new RegExp('data-a="start:' + id + '"'))
    assert.ok(g.canStart('drift'))
    assert.equal(g.challenge('drift').rivals.length, 2)
  }
})

test('A narrow first-leg win can be overturned in the chase. Retry restores both legs.', () => {
  const g = game()
  const before = structuredClone(g.p)
  const a = start(g, 'duel')
  a.elapsed = a.rivals[0].finishTime - 1
  g.end()
  assert.ok(g.activity.first.gap > 0)
  assert.equal(g.summary, null)
  assert.deepEqual(g.p, before)
  g.activity.elapsed = g.activity.rivals[0].finishTime + 2
  g.end()
  assert.equal(g.summary.won, false)
  assert.equal(g.p.wins, 0)
  assert.equal(g.p.records.duel.unit, 's')
  assert.ok(g.restart())
  assert.equal(g.activity.first, null)
  assert.deepEqual(g.p, before)
})

test('Tandem scoring requires motion through a shared slide and rewards proximity, angle and sync', () => {
  const g = game(),
    a = start(g, 'tandem')
  const r = a.rivals[0]
  function score(gap, angle, offset = 0) {
    a.tandem = {
      points: 0,
      synced: 0,
      bestAngle: 0,
      lastAlong: 100,
      trail: [{ s: 500 + offset * U, angle: 14 }],
    }
    a.along = 500
    Object.assign(g.c, { x: 0, y: 0, a: 0, vy: -12, vx: 0, slip: (angle * Math.PI) / 180, speed: 45 })
    Object.assign(r, { along: a.along + gap * U, x: 0, y: -gap * U, slip: 0 })
    updateMountain(a, g.c, 0.01)
    const value = a.tandem.points
    updateMountain(a, g.c, 0.01)
    assert.equal(a.tandem.points, value)
    return value
  }
  const matched = score(8, 14)
  assert.ok(matched > 0 && matched > score(25, 14))
  assert.ok(matched > score(8, 40))
  assert.ok(matched > score(8, 14, 5))
  assert.equal(score(8, -14), 0)
  assert.equal(score(8, 0), 0)
  assert.equal(score(-2, 14), 0)
  assert.equal(score(40, 14), 0)
})

test('Best ghost persists through reload, interpolates across wrapped angles and survives a slower time', () => {
  const g = game(),
    a = start(g, 'descent')
  const pose = { ...g.c }
  a.elapsed = 0.1
  Object.assign(g.c, { x: 100, y: 100, a: 3.13, steering: -0.1 })
  updateMountain(a, g.c, 0.1)
  a.elapsed = 0.2
  Object.assign(g.c, { x: 120, y: 140, a: -3.13, steering: 0.3 })
  split(a, g.c)
  a.elapsed = 70
  split(a, g.c)
  g.end()
  const saved = structuredClone(g.p.records.descent)
  const resumed = new Game(fx, g.storage)
  resumed.p.garage.hachi.color = '#00ff00'
  const replay = start(resumed, 'descent')
  assert.equal(replay.ghost.color, pose.color)
  replay.elapsed = 0.15
  updateMountain(replay, resumed.c, 0.01)
  assert.equal(replay.ghost.x, 110)
  assert.equal(replay.ghost.y, 120)
  assert.ok(Math.abs(Math.abs(replay.ghost.a) - Math.PI) < 0.001)
  assert.ok(Math.abs(replay.ghost.steering - 0.1) < 1e-6)
  split(replay, resumed.c)
  assert.equal(replay.delta, -0.05)
  replay.elapsed = 74
  resumed.end()
  assert.deepEqual(resumed.p.records.descent, saved)
  assert.ok(resumed.restart())
  assert.deepEqual(resumed.p.records.descent, saved)
  assert.ok(g.restart())
  assert.equal(g.p.records.descent, undefined)
  assert.equal(g.activity.ghost.name, 'Retry')
  // Replays saved before steering was recorded still play with straight wheels.
  for (const frame of g.activity.personal.ghost.frames) frame.length = 6
  g.activity.elapsed = 0.15
  updateMountain(g.activity, g.c, 0.01)
  assert.equal(g.activity.ghost.steering, 0)
  assert.equal(g.activity.ghost.x, 110)
  assert.equal(new Game(fx, g.storage).p.records.descent, undefined)
})
