import { drive } from './drive.js'
import { plans, sample, turn, dist, rand, U, clamp } from './city.js'

const colors = ['#ff5c4b', '#e2e7f1', '#2a454b', '#d9dbe5', '#343b50', '#427191', '#f3b54f']
const models = ['sedan', 'van', 'civic', 'integra']

// Every circuit closes on its own starting junction. A minus sign reverses
// that road's direction in the loop. The last column lists
// the roads to populate at startup, so shared streets aren't seeded twice.
const circuits = [
  [
    'north bayshore south coastal outlet shopping pier2 station tunnel',
    'north bayshore south coastal station tunnel',
  ],
  ['access bayshore -canal pier tower', 'access tower'],
  ['market east gridW -tower -pier -shops -shopping -outlet slope old', 'east gridW old slope outlet'],
  ['docks gridE -pier -shops -shopping lane', 'docks gridE pier shops shopping'],
  ['market -sakura -lane -outlet slope old', 'market sakura lane'],
]

function lanePoint(road, direction, offset, s) {
  const d = direction === 1 ? s : road.len - s
  const p = sample(road, d)
  // Average neighboring tangents so an offset lane stays continuous as the
  // road's piecewise linear centerline changes direction.
  const before = sample(road, d - 32 * direction),
    after = sample(road, d + 32 * direction)
  const a = Math.atan2(after.x - before.x, before.y - after.y)
  return { x: p.x - Math.cos(a) * offset, y: p.y - Math.sin(a) * offset, a, road, d }
}

// Register crossings once, including turns that merge into the same exit.
// Parallel lanes and turns that don't intersect can run concurrently.
const junctions = new Map()

// Round the gap between offset lanes with a cubic tangent to both roads.
function corner(points, from, to) {
  const start = points.length - 1
  const handle = turn(to.a - from.a) < -0.35 ? 66 : 130
  const bx = from.x + handle * Math.sin(from.a),
    by = from.y - handle * Math.cos(from.a)
  const cx = to.x - handle * Math.sin(to.a),
    cy = to.y + handle * Math.cos(to.a)
  for (let i = 1; i < 18; i++) {
    const t = i / 18,
      u = 1 - t
    points.push({
      x: u ** 3 * from.x + 3 * u * u * t * bx + 3 * u * t * t * cx + t ** 3 * to.x,
      y: u ** 3 * from.y + 3 * u * u * t * by + 3 * u * t * t * cy + t ** 3 * to.y,
      fast: from.fast && to.fast,
    })
  }
  registerCrossing(points, start, to)
}

function registerCrossing(points, start, to) {
  const from = points[start]
  const node = from.road.points.at(from.d < from.road.len / 2 ? 0 : -1)
  const movement = { conflicts: new Set() }
  const curve = [...points.slice(start), to]
  if (!junctions.has(node)) junctions.set(node, [])
  const moves = junctions.get(node)
  for (const other of moves) {
    if (from.road === other.road) continue
    if (curve.some((a) => other.curve.some((b) => dist(a, b) < 90))) {
      movement.conflicts.add(other.movement)
      other.movement.conflicts.add(movement)
    }
  }
  moves.push({ road: from.road, curve, movement })
  // Distance to the stop line for approaching cars. Vehicles inside a
  // junction retain priority until they leave it on the far side.
  for (let i = start; i < points.length; i++) {
    points[i].movement = movement
    points[i].toLine = 0
  }
  const express = from.road.kind === 'express' || to.road.kind === 'express'
  let distance = express ? -120 : 0
  for (let i = start - 1; i >= 0 && distance < 240; i--) {
    distance += dist(points[i], points[i + 1])
    points[i].movement = movement
    points[i].toLine = distance
  }
}

function makePath(names, reverse, lane) {
  const points = []
  if (reverse) names = names.slice().reverse()
  for (const [j, name] of names.entries()) {
    const road = plans[name.replace('-', '')]
    const direction = name.startsWith('-') === reverse ? 1 : -1
    const prev = plans[names.at(j - 1).replace('-', '')]
    const next = plans[names[(j + 1) % names.length].replace('-', '')]
    const count = Math.ceil((road.len - 340) / 32)
    for (let i = 0; i <= count; i++) {
      const s = 170 + (i * (road.len - 340)) / count
      // Merge into the single lane before leaving the expressway.
      const blend =
        road.kind !== 'express'
          ? 0
          : Math.min(
              1,
              prev.kind === 'express' ? 1 : (s - 170) / 600,
              next.kind === 'express' ? 1 : (road.len - 170 - s) / 600,
            )
      const offset = 61 + (lane - 61) * blend * blend * (3 - 2 * blend)
      const point = lanePoint(road, direction, offset, s)
      point.fast = blend > 0.55
      if (i === 0 && points.length) corner(points, points.at(-1), point)
      points.push(point)
    }
  }
  corner(points, points.at(-1), points[0])
  for (let i = 0; i < points.length; i++) {
    const previous = points.at(i - 1),
      here = points[i],
      next = points[(i + 1) % points.length]
    here.length = dist(here, next)
    here.a = Math.atan2(next.x - previous.x, previous.y - next.y)
  }
  // Plan a grip-limited entry speed once per shared loop. Two backwards
  // passes carry braking distances across the seam of a closed path.
  for (let i = 0; i < points.length; i++) {
    const before = points.at(i - 2),
      after = points[(i + 2) % points.length]
    const radius = dist(before, after) / U / Math.max(0.001, Math.abs(turn(after.a - before.a)))
    points[i].corner = Math.min(
      points[i].fast ? 34 : 12,
      Math.max(5.6, Math.sqrt((points[i].fast ? 4.7 : 7.5) * radius)),
    )
  }
  for (let i = points.length * 2 - 1; i >= 0; i--) {
    const p = points[i % points.length],
      q = points[(i + 1) % points.length]
    p.corner = Math.min(p.corner, Math.sqrt(q.corner ** 2 + (2 * 5.5 * p.length) / U))
  }
  return points
}

function position(car) {
  const from = car.path[car.index],
    to = car.path[(car.index + 1) % car.path.length]
  const t = car.along / from.length
  car.x = from.x + (to.x - from.x) * t
  car.y = from.y + (to.y - from.y) * t
  car.a = from.a + turn(to.a - from.a) * t
}

const paths = new Map(),
  parallel = new WeakMap()
function cruiseSpeed(fast, pace) {
  return fast ? 350 + 150 * pace : 109 + 90 * pace
}

export function createTraffic() {
  const random = rand(1111)
  const traffic = []
  for (const [loop, seeds] of circuits) {
    const names = loop.split(' ')
    for (const id of seeds.split(' ')) {
      const road = plans[id]
      const fast = road.kind === 'express'
      // About one car per 50–65 metres across both directions. Keep the
      // starting street clear apart from a single passing sedan.
      const startStreet = id === 'sakura'
      const count = startStreet ? 1 : fast ? Math.round(road.len / 1150) : Math.floor(road.len / 935)
      for (let i = 0; i < count; i++) {
        const backward = startStreet || i % 2 === 1
        const reverse = backward !== names.includes('-' + id)
        const lane = fast && i % 3 === 0 ? 59 : 139
        const key = loop + reverse + lane
        if (!paths.has(key)) {
          const route = makePath(names, reverse, lane)
          paths.set(key, route)
          const adjacent = paths.get(loop + reverse + (lane === 59 ? 139 : 59))
          if (adjacent) {
            parallel.set(route, adjacent)
            parallel.set(adjacent, route)
          }
        }
        const path = paths.get(key)
        const target = startStreet ? 1505 : (road.len * (i + 0.45)) / count
        const dir = backward ? -1 : 1
        const index = path.findIndex(
          (point, j) => point.road === road && (path[j + 1].d - target) * dir >= 0,
        )
        const from = path[index],
          to = path[index + 1]
        const along = (from.length * (target - from.d)) / (to.d - from.d)
        const pace = random()
        const type = models[Math.floor(random() * models.length)]
        const color = colors[Math.floor(random() * colors.length)]
        const car = {
          path,
          index,
          along,
          pace,
          type,
          color,
          v: cruiseSpeed(fast, pace),
        }
        if (startStreet) Object.assign(car, { type: 'sedan', color: '#597892' })
        position(car)
        traffic.push(car)
      }
    }
  }
  return traffic
}

// The path supplies aim points and traffic priority, never a new pose.
// Project the car back to the local lane after every physics step.
function locate(car) {
  const { path, index } = car
  let best = Infinity
  for (let i = index - 1; i <= index + 3; i++) {
    const j = (i + path.length) % path.length,
      p = path[j],
      q = path[(j + 1) % path.length]
    const dx = q.x - p.x,
      dy = q.y - p.y
    const t = clamp(((car.x - p.x) * dx + (car.y - p.y) * dy) / (p.length * p.length), 0, 1)
    const error = (p.x + dx * t - car.x) ** 2 + (p.y + dy * t - car.y) ** 2
    if (error < best) {
      best = error
      car.index = j
      car.along = t * p.length
    }
  }
}

function steerTraffic(car, target, dt, assist) {
  const path = car.path
  let i = car.index
  const speed = car.v / U
  const limit = Math.min(target / U, path[i].corner)
  let s = car.along + 48 + 5.8 * speed + 110 * clamp((car.passWait ?? 0) - 2, 0, 1)
  while (s >= path[i].length) {
    s -= path[i].length
    i = (i + 1) % path.length
  }
  const p = path[i],
    q = path[(i + 1) % path.length]
  const t = s / p.length
  const x = p.x + (q.x - p.x) * t,
    y = p.y + (q.y - p.y) * t
  const error = turn(Math.atan2(x - car.x, car.y - y) - car.a)
  let h = clamp(2.3 * error - 0.12 * car.yaw - 0.5 * car.steering, -1, 1)
  const bend = turn(p.a - path[car.index].a)
  // A short tap through open corners, never a kick while queuing.
  car.slideTimer = Math.max(0, car.slideTimer - dt)
  if (
    !car.slideTimer &&
    speed > 7.5 &&
    speed < 12 &&
    limit > 6.2 &&
    p.corner > 6.5 &&
    Math.abs(error) > 0.175 &&
    Math.abs(bend) > 0.29 &&
    error * bend > 0 &&
    Math.abs(car.slip) < 0.1
  ) {
    car.slideTimer = 2
    car.slideSide = Math.sign(error)
  }
  // With assist off, hold a little longer but release as the rear lets go.
  const tap = assist ? 0.1 : 0.22
  if (!assist && car.slideTimer > 2 - tap && Math.abs(car.slip) > 0.04) car.slideTimer = 2 - tap
  const hand = car.slideTimer > 2 - tap
  if (hand || car.slideTimer > 1.85) h = car.slideSide * 0.96
  // Hold a stopped queue with the handbrake. A negative pedal at
  // walking speed would put the car in reverse.
  const hold = limit < 0.45 && speed < 0.75
  const brake = hand || hold
  const v = hold ? 0 : clamp((limit - speed) * 0.65 + 0.06, -1, 1)
  car.keys = { h, v, brake }
  drive(car, car.keys, dt, assist)
  car.v = (car.speed * U) / 3.6
  locate(car)
}

// Twice the comfortable deceleration in world units, for v² = v₀² + 2ad.
const braking = 2 * 6 * U

// A straight sightline misses a stopped car around a bend until it's
// too late to brake. Only named drivers need this lane-distance check.
function safeSpeed(car, obstacle, range) {
  if (Math.abs(obstacle.x - car.x) > range || Math.abs(obstacle.y - car.y) > range) return Infinity
  const path = car.path
  let s = -car.along
  for (let i = car.index; s < range; i = (i + 1) % path.length) {
    const p = path[i],
      q = path[(i + 1) % path.length]
    const dx = (q.x - p.x) / p.length,
      dy = (q.y - p.y) / p.length
    const x = obstacle.x - p.x,
      y = obstacle.y - p.y
    const t = x * dx + y * dy
    if (t >= 0 && t <= p.length && s + t > 0 && Math.abs(x * dy - y * dx) < 51) {
      // Traffic stores world units per second. The player's velocity is in m/s.
      const lead =
        obstacle.v == null
          ? Math.max(0, U * (dx * (obstacle.vx ?? 0) + dy * (obstacle.vy ?? 0)))
          : obstacle.v * (dx * Math.sin(obstacle.a) - dy * Math.cos(obstacle.a))
      if (lead < 0) return Infinity
      return Math.sqrt(lead ** 2 + braking * Math.max(0, s + t - 130))
    }
    s += p.length
  }
  return Infinity
}

// Both lanes use the same road samples. Change the steering target only,
// leaving lateral movement to the tires and the normal steering controller.
function considerPass(car, traffic, hero, dt) {
  car.passWait = Math.max(0, (car.passWait ?? 0) - dt)
  if (car.passWait || car.v < 190) return
  car.passWait = 0.18
  const { path, index } = car
  const next = parallel.get(path)
  const here = path[index],
    end = path[index + 32]
  if (
    !next ||
    !here.fast ||
    !end?.fast ||
    here.road !== end.road ||
    dist(here, next[index]) < 77 ||
    dist(end, next[index + 32]) < 77 ||
    Math.abs(turn(end.a - here.a)) > 0.13 ||
    Math.abs(turn(car.a - here.a)) > 0.08
  )
    return
  const sn = Math.sin(here.a),
    cs = Math.cos(here.a)
  const side = (next[index].x - here.x) * cs + (next[index].y - here.y) * sn
  let slower = false
  for (const other of traffic) {
    if (other === car) continue
    const x = other.x - car.x,
      y = other.y - car.y
    const ahead = x * sn - y * cs
    if (ahead < -370 || ahead > 820) continue
    const lateral = x * cs + y * sn
    if (Math.abs(lateral - side) < 57) return
    if (Math.abs(lateral) < 46 && ahead > 0 && ahead < 710) {
      if (ahead < 250 || Math.cos(other.a - car.a) < 0.95) return
      if (other.v < car.v + 25) slower = true
    }
  }
  if (!slower) return
  const dx = hero.x - car.x,
    dy = hero.y - car.y
  const gap = dx * sn - dy * cs
  if (gap > -500 && gap < 820 && Math.abs(dx * cs + dy * sn - side) < 65) return
  car.path = next
  locate(car)
  car.passWait = 4
}

export function updateTraffic(traffic, hero, dt, assist = true) {
  if (dt <= 0) return
  for (const car of traffic) {
    const named = car.driverId != null
    if (named) considerPass(car, traffic, hero, dt)
    const sn = Math.sin(car.a),
      cs = Math.cos(car.a)
    const path = car.path
    const point = path[car.index]
    let target = named ? (point.fast ? 34 : 12) * U : cruiseSpeed(point.fast, car.pace)
    // Match a slower car ahead instead of overtaking it in the same lane.
    // The hard distance cap also allows a queue to stop behind the player.
    const dx = hero.x - car.x,
      dy = hero.y - car.y
    const ahead = dx * sn - dy * cs
    let limit =
      ahead > 0 && ahead < 225 && Math.abs(dx * cs + dy * sn) < 51
        ? Math.max(0, 4 * (ahead - 100))
        : Infinity
    // Named cars can only slow down with their tires and brakes. Begin
    // braking at a physical stopping distance, including on expressways.
    const physical = !!car.original
    const range = physical ? car.v ** 2 / braking + 270 : 900
    const sight = Math.max(900, range)
    if (physical) {
      limit = Math.min(limit, safeSpeed(car, hero, range))
      // The player can enter a crossing from any road. Compare arrival
      // times so an assertive driver still leaves the junction clear.
      const across = U * (cs * (hero.vx ?? 0) + sn * (hero.vy ?? 0))
      if (Math.abs(across) > 85) {
        const eta = -(dx * cs + dy * sn) / across
        const crossing = ahead + eta * U * (sn * (hero.vx ?? 0) - cs * (hero.vy ?? 0))
        if (eta > 0 && eta < 2.3 && crossing > 0 && Math.abs(crossing - car.v * eta) < 165)
          limit = Math.min(limit, Math.sqrt(braking * Math.max(0, crossing - 145)))
      }
    }
    for (const other of traffic) {
      if (car === other) continue
      const x = other.x - car.x,
        y = other.y - car.y
      if (Math.abs(x) > sight || Math.abs(y) > sight) continue
      // Give right of way to the first vehicle reaching a crossing.
      if (point.toLine > car.along) {
        const p = other.path[other.index]
        if (
          point.movement.conflicts.has(p.movement) &&
          p.toLine - other.along < point.toLine - car.along
        ) {
          const space = Math.max(0, point.toLine - car.along - 8)
          target = Math.min(target, Math.sqrt((physical ? braking : 500) * space))
          limit = Math.min(limit, space / dt)
          continue
        }
      }
      if (physical) limit = Math.min(limit, safeSpeed(car, other, range))
      if (Math.abs(x) > 270 || Math.abs(y) > 270) continue
      const gap = x * sn - y * cs
      if (gap <= 0 || gap > 270 || Math.abs(x * cs + y * sn) > 54) continue
      const alignment = Math.cos(other.a - car.a)
      if (alignment < 0.4) continue
      target = Math.min(target, Math.max(0, other.v * alignment + 3 * (gap - 138)))
      limit = Math.min(limit, Math.max(0, other.v * alignment + 8 * (gap - 103)))
    }
    if (physical) {
      const steps = Math.ceil(dt * 120)
      for (let n = 0; n < steps; n++) steerTraffic(car, Math.min(target, limit), dt / steps, assist)
      continue
    }
    car.brake = Math.min(target, limit) < Math.max(1, car.v - 5)
    car.v = Math.min(limit, car.v + Math.max(-320 * dt, Math.min(100 * dt, target - car.v)))
    car.along += dt * car.v
    while (car.along >= path[car.index].length) {
      car.along -= path[car.index].length
      car.index = (car.index + 1) % path.length
    }
    position(car)
  }
}
