import { U, clamp, dist, friends, turn } from './city.js'
import { drive, newCar, stock } from './drive.js'

const { abs, atan2, max, min, sign, sin, cos } = Math
const gap = 140

// Save the line through the bend, including where the player broke traction.
// The companion steers toward it but has its own tires, suspension and momentum.
function record(path, lead) {
  const last = path.at(-1)
  const step = last ? dist(last, lead) : 0
  if (last && !step) return
  const s = last ? last.s + step : 0
  if (path.length > 1 && last.s - path.at(-2).s < 7) path.pop()
  const { x, y, a, slip, speed } = lead
  path.push({ x, y, a, s, speed, slide: speed > 22 && abs(slip) > 0.14 ? -sign(slip) : 0 })
  if (path.length > 900) path.shift()
}

function join(lead, index, start) {
  const { type, color, wing } = friends[index].car
  // Match fitted performance stages to keep pace while retaining the
  // friend's own power, mass, and drivetrain.
  const build = { ...stock(type), color, wing }
  for (const part of ['engine', 'weight', 'tires', 'suspension', 'steer', 'diff', 'brakes', 'gearbox'])
    build[part] = lead[part]
  const car = newCar(build, start)
  const velocity = (lead.speed / 3.6) * 0.9
  car.vx = sin(car.a) * velocity
  car.vy = -cos(car.a) * velocity
  car.speed = velocity * 3.6
  car.progress = start.s
  car.hand = 0
  car.cooldown = 0
  car.stuck = 0
  return car
}

function project(path, car) {
  const start = max(car.progress, path[0].s)
  let closest = Infinity,
    progress = start
  for (let i = 1; i < path.length && path[i - 1].s < start + 160; i++) {
    const p = path[i - 1],
      q = path[i]
    const dx = q.x - p.x,
      dy = q.y - p.y
    const t = clamp(((car.x - p.x) * dx + (car.y - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    const d = (car.x - p.x - dx * t) ** 2 + (car.y - p.y - dy * t) ** 2
    if (d < closest) {
      closest = d
      progress = p.s + (q.s - p.s) * t
    }
  }
  car.progress = progress
  while (path.length > 2 && path[1].s <= progress) path.shift()
}

function ahead(path, s) {
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1],
      q = path[i]
    if (s <= q.s) {
      const f = clamp((s - p.s) / (q.s - p.s), 0, 1)
      return { x: p.x + f * (q.x - p.x), y: p.y + f * (q.y - p.y), slide: q.slide, speed: q.speed }
    }
  }
  return path.at(-1)
}

function follow(path, car, lead, dt, assist) {
  // Back away if the player reverses into the gap. Discard the doubled
  // back section here, or the driver would try to make a U-turn in it.
  const distance = dist(car, lead)
  if (distance < 98 || (distance < 200 && (lead.gear < 0 || car.gear < 0))) {
    path.length = 0
    record(path, car)
    record(path, lead)
    car.progress = car.hand = car.cooldown = 0
    const closing = (car.vx - lead.vx) * sin(car.a) - (car.vy - lead.vy) * cos(car.a)
    const diff = ((distance - gap) * 1.6) / U - closing
    return { v: abs(diff) < 0.3 ? 0 : clamp(diff * 0.65, -1, 1), h: 0, brake: false }
  }
  project(path, car)
  const speed = car.speed / 3.6
  const length = path.at(-1).s - car.progress
  const look = clamp(65 + speed * 7, 75, 425)
  // At speed the preview extends past the player. Continue in the
  // direction of travel, even while the nose points across a slide.
  const target = ahead(path, car.progress + look)
  const extra = max(0, look - length)
  const angle = atan2(
    target.x - car.x + extra * sin(lead.a + lead.slip),
    car.y - target.y + extra * cos(lead.a + lead.slip),
  )
  const error = turn(angle - car.a + 0.09 * car.slip)
  let h = clamp((error - car.yaw * 0.1 - car.steering * 0.23) * 3.7, -1, 1)
  // If pinned against a guardrail, reverse out before trying again.
  if (car.stuck < 0) {
    car.stuck = min(0, car.stuck + dt)
    return { h: -h, v: -1, brake: false }
  }
  car.stuck = length > 220 && speed < 1 ? car.stuck + dt : 0
  if (car.stuck > 0.65) car.stuck = -0.95

  const entry = ahead(path, car.progress + min(60, speed * 3)),
    slide = entry.slide
  car.cooldown = max(0, car.cooldown - dt)
  if (slide && !car.cooldown && speed > 7 && abs(car.slip) < 0.12) {
    car.hand = assist ? 0.09 : 0.095
    car.cooldown = 0.95
    car.direction = slide
  }
  if (car.hand > 0) h = car.direction
  else if (assist && car.cooldown > 0.49 && slide === car.direction) h = slide * max(0.6, h * slide)
  // Close a gap on straights. On a bend, limit catch-up speed to just
  // above the pace the player carried through the same section.
  const followSpeed = lead.speed / 3.6 + (1.6 * (length - gap)) / U
  const margin = clamp(5 - abs(error) * 9, 0.25, 4)
  const desired = clamp(followSpeed, 0, min(entry.speed, target.speed) / 3.6 + margin)
  const traction = clamp(1.35 - abs(car.slip) * 3, assist ? 0.65 : 0.12, 1)
  // Match braking promptly instead of waiting for the following distance
  // to shrink. Release the pedal at walking pace to avoid selecting reverse.
  const braking = lead.brake && !lead.skid && length < 195 ? min(0, lead.ax / 10) : 0
  const pace = braking ? min(lead.speed / 3.6, desired) : desired
  const v = speed < 0.9 && pace < 0.3 ? 0 : clamp((pace - speed) * 0.52 + braking, -1, traction)
  const brake = car.hand > 0
  car.hand = max(0, car.hand - dt)
  return { h, v, brake }
}

export function updateConvoy(g, dt) {
  const path = g.trail,
    lead = g.c
  if (!g.convoy && lead.gear < 0) path.length = 0
  record(path, lead)
  if (!g.convoy) {
    if (dist(path[0], lead) < gap) return
    g.convoy = join(lead, g.friend, path[0])
  }
  const car = g.convoy
  car.keys = follow(path, car, lead, dt, g.p.driftAssist)
  drive(car, car.keys, dt, g.p.driftAssist)
}
