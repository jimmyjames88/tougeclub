import { U, clamp, dist, friends, places, route } from './city.js'
import { touches } from './drive.js'
import { createRivals } from './rivals.js'

export const finishRadius = 120
export const orders = [
  { id: 'tea', title: 'Tea house breakfast', pay: 18000, seconds: 26 },
  { id: 'port', title: 'Harbor lunch rush', pay: 39000, seconds: 48 },
  { id: 'summit', title: 'Mountain inn', pay: 74000, seconds: 93 },
].map((order) => ({ ...order, target: places.find((p) => p.id === order.id) }))

// Guidance is advisory. Only entering the destination circle counts.
export function directions(from, to) {
  // Once inside the destination lot, don't send the driver back to
  // the road entrance. Keep guidance direct where the approach is clear.
  if (dist(from, to) < 460 && directApproach(from, to)) return [from, to]
  return [from, ...route(from, to)]
}
function directApproach(from, to) {
  const length = dist(from, to)
  const a = Math.atan2(to.x - from.x, from.y - to.y)
  for (let i = 0; i < length; i += 24) {
    const p = mix(from, to, i / length)
    if (touches(p.x, p.y, a)) return false
  }
  return true
}
export function travelDistance(path) {
  return path.reduce((d, p, i) => (i ? d + dist(path[i - 1], p) : 0), 0)
}
// Keep a low fixed entry point. Longer routes and faster rivals raise the
// two larger offers. Both drivers put up the same cash and reputation.
export function sprintWagers(distance, tier) {
  const high = Math.round(((12000 + (distance / U) * 66) * (1 + 0.08 * tier)) / 1000) * 1000
  const rep = Math.min(180, Math.round(high / 5000) * 10)
  return [
    { money: 5000, rep: 10 },
    { money: high / 2, rep: rep / 2 },
    { money: high, rep },
  ]
}
export const canWager = (profile, stake) =>
  !!stake && profile.money >= stake.money && profile.rep >= stake.rep
const mix = (p, q, k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k })

// Build the opponent's path once. Round the graph's right-angle junctions,
// then resample in world units so speed planning also works across lots.
function racingLine(points) {
  let line = [points[0]]
  for (const p of points.slice(1, -1)) {
    if (dist(line.at(-1), p) > 64 && dist(p, points.at(-1)) > 64) line.push(p)
  }
  line.push(points.at(-1))
  // At a fork, roads can overlap for several car lengths before
  // their centerlines meet. Turn in the shared pavement where there
  // is room for the car's turning circle instead of aiming at the cusp.
  for (let i = 0; i < line.length - 2; i++) {
    for (let j = Math.min(i + 20, line.length - 1); j >= i + 4; j--) {
      if (dist(line[i], line[j]) > 170) continue
      if (!directApproach(line[i], line[j])) continue
      line.splice(i + 1, j - i - 1)
      break
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    const next = [line[0]]
    for (let i = 1; i < line.length; i++) {
      const p = line[i - 1],
        q = line[i]
      const k = Math.min(0.25, 65 / Math.max(1, dist(p, q)))
      next.push(mix(p, q, k), mix(p, q, 1 - k))
    }
    line = [...next, line.at(-1)]
  }
  const path = []
  let s = 0,
    along = 0
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1],
      q = line[i],
      length = dist(p, q)
    while (s < along + length) {
      const sample = mix(p, q, (s - along) / length)
      path.push({ ...sample, along: s })
      s += 20
    }
    along += length
  }
  const target = points.at(-1)
  while (dist(path.at(-1), target) < finishRadius + 10) path.pop()
  const last = path.at(-1),
    remainder = dist(last, target) - finishRadius
  path.push({
    ...mix(last, target, remainder / (remainder + finishRadius)),
    along: last.along + remainder,
  })
  return path
}

function heading(points, i) {
  const a = points[Math.max(i - 2, 0)],
    b = points[Math.min(i + 2, points.length - 1)]
  return Math.atan2(b.x - a.x, a.y - b.y)
}
export function sprintLine(points) {
  const line = racingLine(points)
  // Use the same offset direction for the entire merge. A start
  // across the road from its first node can turn through 90 degrees
  // within one car length and fold an inside offset back on itself.
  const start = line[0]
  const lead = line[Math.min(8, line.length - 1)]
  const a = Math.atan2(lead.x - start.x, start.y - lead.y)
  for (const lane of [68, -68, 0]) {
    const shifted = line.map((p) => {
      const t = clamp(1 - p.along / 580, 0, 1)
      const offset = lane * t * t * (3 - 2 * t)
      return { x: p.x + Math.cos(a) * offset, y: p.y + Math.sin(a) * offset, along: p.along }
    })
    const path = shifted.map((p, i) => ({ ...p, a: heading(shifted, i) }))
    if (!lane || !path.some((p) => p.along < 620 && touches(p.x, p.y, p.a))) return path
  }
}

export function openRun(car, target, tier, opponent, order, wager) {
  const path = directions({ x: car.x, y: car.y }, target)
  const length = travelDistance(path)
  const e = order
    ? { id: 'delivery', name: order.title, par: order.seconds, pay: order.pay, tier }
    : {
        id: 'sprint',
        name: '1 vs 1 · ' + friends[opponent].name,
        rivals: [opponent],
        wager,
        tier,
      }
  if (!order) {
    e.goal = { x: target.x, y: target.y, radius: finishRadius }
    e.line = sprintLine(path)
    e.len = e.line.at(-1).along
  }
  // Face the way out of the lot without moving the starting position.
  const a = order ? heading(path, 0) : heading(e.line, 0)
  if (!touches(car.x, car.y, a)) car.a = a
  return {
    e,
    open: true,
    target,
    path,
    elapsed: 0,
    count: order ? 1.8 : 2.6,
    rank: 1,
    rivals: createRivals(e, tier),
    refresh: 0.4,
    length,
    remaining: length,
    condition: 100,
  }
}
