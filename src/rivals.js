import { drive, newCar, stock, finishBrake } from './drive.js'
import { stripeHalfDepth, crossesGate } from './checkpoint.js'
import { U, dist, friends, turn, clamp } from './city.js'

const { min, max, abs, atan2, sin, cos, sqrt } = Math
const step = 1 / 120
const entryCooldown = 1.35

// Smooth the normal across road segment boundaries before offsetting a lane.
// Using the raw segment angle would make the outside cars jump on every bend.
function point(e, along, lane) {
  const p = e.sample(along)
  const before = e.sample(along - 54),
    after = e.sample(along + 54)
  const a = atan2(after.x - before.x, before.y - after.y)
  return { x: p.x - lane * cos(a), y: p.y - lane * sin(a), a, along }
}

function circuit(e, slot) {
  const lanes = e.lanes ?? (e.sections[0].r.kind === 'express' ? [-46, 124, -140] : [-52, 52])
  const start = e.rivalGrid ?? (slot === 0 ? e.grid : e.grid - 130)
  // The player and the rivals finish at the near edge of the same painted stripe.
  const finish = e.len - 155 - stripeHalfDepth
  const count = Math.ceil((finish - start) / 24)
  return Array.from({ length: count + 1 }, (_, i) =>
    point(e, start + (i / count) * (finish - start), lanes[slot]),
  )
}

// The line supplies curvature and braking targets, never a car's pose.
// Measure distance along each lane separately, including inside corners.
function plan(e, tier, slot) {
  const path = e.line?.map((p) => ({ ...p })) || circuit(e, slot)
  const grip = (6.2 + tier * 1.02) * [1, 0.95, 0.98][slot]
  const top = (88 + tier * 27) / 3.6
  const braking = 5.3 + tier * 0.31
  let s = 0
  for (let i = 0; i < path.length; i++) {
    const p = path[i]
    if (i) s += dist(path[i - 1], p)
    p.s = s
    const prev = path[max(0, i - 2)],
      next = path[min(path.length - 1, i + 2)]
    const curve = turn(next.a - prev.a)
    const radius = dist(prev, next) / U / max(0.001, abs(curve))
    p.limit = min(top, sqrt(grip * max(2.6, radius)))
  }
  for (let i = path.length - 2; i >= 0; i--) {
    const p = path[i],
      next = path[i + 1]
    // Avoid unloading the rear axle on fast sweepers.
    const decel = next.limit > 34 ? 5 : braking
    p.limit = min(p.limit, sqrt(next.limit ** 2 + (2 * decel * (next.s - p.s)) / U))
  }
  return path
}

// Project onto nearby segments only. A neighboring hairpin may be closer
// in world space but is much farther along the road.
function locate(car) {
  const path = car.path
  let best = Infinity
  const end = min(path.length - 2, car.cursor + 3)
  for (let i = max(0, car.cursor - 2); i <= end; i++) {
    const p = path[i],
      q = path[i + 1]
    const dx = q.x - p.x,
      dy = q.y - p.y
    const t = clamp(((car.x - p.x) * dx + (car.y - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    const d = (car.x - p.x - t * dx) ** 2 + (car.y - p.y - t * dy) ** 2
    if (d >= best) continue
    best = d
    car.cursor = i
    car.s = p.s + t * (q.s - p.s)
    car.along = p.along + t * (q.along - p.along)
  }
}

function ahead(car, d) {
  const { path, cursor, s } = car
  let i = cursor + 1
  while (i < path.length - 1 && path[i].s < s + d) i++
  const p = path[i - 1],
    q = path[i]
  const t = (s + d - p.s) / max(0.001, q.s - p.s)
  return {
    x: p.x + (q.x - p.x) * t,
    y: p.y + (q.y - p.y) * t,
    a: p.a + turn(q.a - p.a) * min(1, t),
    limit: p.limit + (q.limit - p.limit) * min(1, t),
  }
}

function controls(car) {
  const speed = car.speed / 3.6
  const look = clamp(80 + speed * 6.5, 95, 410)
  const aim = ahead(car, look),
    near = ahead(car, speed * 2.5)
  const end = car.path.at(-1)
  const target = car.goal && car.s + look > end.s ? car.goal : aim
  const error = turn(atan2(target.x - car.x, car.y - target.y) - car.a)
  const bend = turn(ahead(car, look + 120).a - near.a)
  const limit = speed < 12 && abs(error) > 0.85 ? min(near.limit, 5.2) : near.limit
  const diff = limit * (car.paceScale ?? 1) - speed
  // A steering preview with yaw damping, followed by a short handbrake
  // tap for tight corners. Ease the steering back as the rear rotates.
  let h = (error - car.yaw * 0.1 - car.steering * 0.26) * 4.2
  const v = diff < -0.25 ? clamp(diff * 0.55, -1, 0) : clamp(diff * 0.7 + 0.12, 0, car.gas)
  if (
    car.timer <= 0 &&
    abs(bend) > 0.43 &&
    diff > -0.48 &&
    speed > 8 &&
    speed < 25 &&
    abs(error) < 0.57 &&
    error * bend > 0.017 &&
    abs(car.slip) < 0.09 &&
    end.s - car.s > 180
  ) {
    car.timer = entryCooldown
    car.tap = car.assist ? 0.1 : clamp(0.2 - 0.004 * speed - 0.013 * car.tires, 0.06, 0.15)
    car.side = Math.sign(bend)
  }
  const brake = car.timer > entryCooldown - car.tap
  if (brake) h = car.side * 0.95
  if (car.timer > entryCooldown - 0.47 && !brake && car.assist) {
    h += car.side * 0.56
  }
  if (car.timer > 0) car.timer -= step
  return { v, h: clamp(h, -1, 1), brake }
}

function tick(car) {
  const keys = controls(car)
  const x = car.x,
    y = car.y
  car.keys = keys
  car.impact = drive(car, keys, step, car.assist)
  car.frame++
  locate(car)
  const reached = car.goal ? dist(car, car.goal) <= car.goal.radius : crossesGate(car, x, y, car)
  if (reached) {
    car.finished = car.frame * step
    car.stop = { elapsed: 0, vx: car.vx, vy: car.vy, rpm: car.rpm }
    car.along = car.path.at(-1).along
  }
}

class Rival {
  constructor(e, index, tier, slot) {
    const { name, car } = friends[index]
    const path = plan(e, tier, slot)
    const build = stock(car.type)
    const stage = max(0, tier - 1)
    Object.assign(build, {
      color: car.color,
      wing: car.wing,
      engine: stage,
      tires: stage,
      brakes: stage,
      gearbox: stage,
    })
    Object.assign(this, newCar(build, path[0]), {
      name,
      index,
      path,
      along: path[0].along,
      s: 0,
      frame: 0,
      cursor: 0,
      timer: 0,
      side: 0,
      tap: 0,
      gas: (0.51 + tier * 0.115) * [1, 0.98, 0.93][slot],
      assist: true,
      goal: e.goal,
      target: e.finish,
      width: e.sections?.at(-1).r.w,
      finished: null,
    })
  }
  // Only results need the time of an opponent still on the road. Simulate
  // that opponent to the line without disturbing the live car.
  get finishTime() {
    if (this.finished !== null) return this.finished
    const copy = { ...this }
    while (copy.finished === null && copy.frame * step < 150) tick(copy)
    return copy.finished ?? Infinity
  }
}

export function createRivals(e, tier = 0) {
  return (e.rivals || []).map((index, slot) => new Rival(e, index, tier, slot))
}

// Run fixed substeps on the race clock so skipped frames and reset
// penalties advance the very same steering and pedal inputs.
export function updateRivals(rivals, _e, elapsed, _dt, assist = true) {
  const frame = Math.floor(elapsed / step + 1e-7)
  for (const car of rivals) {
    car.assist = assist
    while (car.frame < frame && car.finished === null) tick(car)
    while (car.frame < frame && car.stop?.elapsed < 1) {
      finishBrake(car, car.stop, step)
      car.frame++
    }
  }
}
