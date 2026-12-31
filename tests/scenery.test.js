import test from 'node:test'
import assert from 'node:assert/strict'
import {
  bounds,
  cars,
  clearOfRoads,
  decor,
  houses,
  inBox,
  lots,
  nearest,
  plans,
  roads,
  trees,
} from '../src/city.js'
import { treeCrown } from '../src/nature.js'
import { onShoulder, signs, treeForCell } from '../src/scenery.js'

// Check the actual polylines independently of the spatial lookup used to place props.
function checkPoint(x, y, radius = 0) {
  for (const road of roads) {
    if (x + radius < road.l || x - radius > road.r || y + radius < road.t || y - radius > road.b)
      continue
    const limit = (road.w + radius) ** 2
    for (const { p, q } of road.segments) {
      const dx = q.x - p.x,
        dy = q.y - p.y
      const t = Math.min(1, Math.max(0, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy)))
      if ((p.x + t * dx - x) ** 2 + (p.y + t * dy - y) ** 2 < limit)
        assert.fail('Scenery at ' + Math.round(x) + ',' + Math.round(y) + ' clips ' + road.id)
    }
  }
}

test('A prop can clear the nearest road and still overlap a narrower approach', () => {
  const n = nearest(-195, -850)
  assert.equal(n.road, plans.market)
  assert.ok(n.d > n.w + 100)
  assert.equal(clearOfRoads(-195, -850, 100), false)
  assert.equal(clearOfRoads(-195, -850, 100, plans.approach), true)
})

test('Shoulder markers leave room for the crossing road at Sakura and Docks', () => {
  for (const x of [-130, 130]) {
    assert.equal(onShoulder(plans.sakura, x, 0), true)
    assert.equal(onShoulder(plans.sakura, x, 1120), false)
    assert.equal(onShoulder(plans.sakura, x, 1260), false)
  }
})

test('Hand-placed and seeded tree crowns clear the full road width', () => {
  function checkTree(tree) {
    const crown = treeCrown(tree)
    checkPoint(tree.x, tree.y)
    checkPoint(crown.x, crown.y, crown.r)
    return crown
  }
  trees.forEach(checkTree)
  let count = 0
  for (let i = Math.floor(bounds.l / 99); i <= bounds.r / 99; i++) {
    for (let j = Math.floor(bounds.t / 95); j <= bounds.b / 95; j++) {
      const tree = treeForCell(i, j)
      if (!tree) continue
      count++
      const { x, y, r } = checkTree(tree)
      assert.ok(!lots.some((lot) => inBox(lot, x, y, r)), 'Wild trees must leave parking lots clear')
    }
  }
  assert.ok(count > 5000, 'Forest should still cover the hills')
})

test('Signs, poles, shrine gates, parked cars and buildings leave the driving lanes open', () => {
  // Visual bounds relative to each prop's anchor, excluding cast shadows.
  const footprints = {
    pole: [-34, -137, 34, 7],
    torii: [-154, -110, 154, 13],
    expressSign: [-106, -77, 106, 52],
    park: [-43, -66, 43, 71],
    sign: [-21, -123, 21, 10],
    blue: [-80, -113, 81, 9],
    vendor: [-23, -39, 23, 39],
    bench: [-45, -13, 38, 18],
    cone: [-11, -17, 12, 14],
  }
  function checkEdges({ x, y }, [l, t, r, b]) {
    for (let i = l; i <= r; i += 4) {
      checkPoint(x + i, y + t)
      checkPoint(x + i, y + b)
    }
    for (let j = t; j <= b; j += 4) {
      checkPoint(x + l, y + j)
      checkPoint(x + r, y + j)
    }
  }
  for (const p of [...decor, ...signs]) {
    if (p.kind !== 'cross') checkEdges(p, footprints[p.kind])
  }
  for (const b of houses) checkEdges(b, [0, 0, b.w, b.h])
  for (const car of cars) checkPoint(car.x, car.y, 52)
})
