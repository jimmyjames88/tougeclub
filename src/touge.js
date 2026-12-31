import { clamp, dist, events, turn, U } from './city.js'

// Three rule sets share a single physical start flag with Red Leaf Drift.
const course = events.find((e) => e.id === 'drift')
export const battles = [
  {
    id: 'duel',
    name: 'Lead & Chase',
    tag: 'Two runs',
    pay: 210000,
    rivals: [3],
    desc: 'Lead Kei downhill, then swap positions for the second run. Open a gap as leader and close it as chaser. Lowest combined time wins.',
  },
  {
    id: 'tandem',
    name: 'Tandem Drift',
    tag: 'Drift score',
    pay: 142000,
    rivals: [1],
    desc: 'Follow Yui through the hairpins. Stay 5–12 m behind and slide the same way through each turn. Match her angle for more points.',
  },
  {
    id: 'descent',
    name: 'Downhill Attack',
    tag: 'Personal ghost',
    pay: 102000,
    rivals: [],
    desc: 'Beat the clock on a clear pass. Your fastest descent returns as a ghost. Green splits mean you’re ahead.',
  },
]
export const isBattle = (id) => battles.some((b) => b.id === id)
export function mountainEvent(id, tier, second = false) {
  const mode = battles.find((b) => b.id === id)
  const following = second || id === 'tandem'
  const grid = course.grid - (following ? 8 * U : 0)
  return {
    ...course,
    ...mode,
    tier,
    grid,
    start: course.sample(grid),
    mountain: true,
    lanes: [0],
    rivalGrid: course.grid - (following ? 0 : 8 * U),
    par: id === 'tandem' ? 350 + tier * 125 : id === 'descent' ? 75 - tier * 5 : null,
    pay: Math.round((mode.pay * (1 + 0.08 * tier)) / 100) * 100,
  }
}

const degrees = 180 / Math.PI
export function beginMountain(a, car, build, best, first, practice) {
  a.first = first
  if (a.e.id === 'descent') {
    a.tape = { build, frames: [], splits: [] }
    a.interval = 80
    a.personal = best ?? practice
    a.practice = !!practice
    a.cursor = 0
    if (a.personal?.ghost?.frames?.length)
      a.ghost = { ...a.personal.ghost.build, ghost: true, name: best ? 'PB' : 'Retry' }
    capture(a, car)
    replay(a)
  } else if (a.e.id === 'tandem') {
    a.tandem = { points: 0, synced: 0, bestAngle: 0, trail: [], lastAlong: a.along }
    judge(a, car, 0)
  }
}

// Store time-stamped poses, not inputs. Changing car, gearing, or assist
// on the next drive cannot change the line or timing of a saved run.
function capture(a, c, force = false) {
  const frames = a.tape.frames,
    ms = Math.round(a.elapsed * 1000)
  const last = frames.at(-1)
  if (last && ms === last[0]) return
  if (!force && last && ms - last[0] < a.interval) return
  frames.push([
    ms,
    Math.round(c.x),
    Math.round(c.y),
    Math.round(c.a * 1000),
    Number(!!c.brake),
    a.recoveries || 0,
    Math.round(c.steering * 1000),
  ])
  if (frames.length >= 3000) {
    a.tape.frames = frames.filter((_, i) => !(i % 2) || i === frames.length - 1)
    a.interval *= 2
  }
}
function replay(a) {
  const car = a.ghost
  if (!car) return
  const frames = a.personal.ghost.frames
  const t = Math.round(a.elapsed * 1000)
  while (a.cursor + 1 < frames.length && frames[a.cursor + 1][0] <= t) a.cursor++
  const p = frames[a.cursor],
    q = frames[a.cursor + 1] || p
  const u = q === p || p[5] !== q[5] ? 0 : clamp((t - p[0]) / (q[0] - p[0]), 0, 1)
  car.x = p[1] + (q[1] - p[1]) * u
  car.y = p[2] + (q[2] - p[2]) * u
  car.a = p[3] / 1000 + turn((q[3] - p[3]) / 1000) * u
  // Older ghost tracks predate steering samples.
  car.steering = ((1 - u) * (p[6] ?? 0) + u * (q[6] ?? 0)) / 1000
  car.brake = !!p[4]
  if (t > frames.at(-1)[0] + 1000) a.ghost = null
}

export function split(a, car) {
  capture(a, car, true)
  const old = a.personal?.ghost?.splits?.[a.tape.splits.length]
  a.tape.splits.push(Math.round(a.elapsed * 1000))
  if (old != null) a.delta = (Math.round(a.elapsed * 1000) - old) / 1000
}

function judge(a, c, dt) {
  const r = a.rivals[0],
    j = a.tandem
  const gap = (r.along - a.along) / U
  const angle = c.slip * degrees
  // Ease off when a learner falls behind. Keep driving the planned line
  // through the tires, with a small boost if the chaser crowds the lead.
  const target = 1 + clamp((7 - gap) * 0.017, 0, 0.07) - clamp((gap - 14) * 0.018, 0, 0.39)
  r.paceScale = (r.paceScale ?? 1) + (target - (r.paceScale ?? 1)) * (1 - Math.exp(-3 * dt))
  j.gap = gap
  j.angle = angle
  j.matched = false
  // The chase car reaches each corner later. Compare with the leader's
  // recent line at the same part of the course, never the next switchback.
  const trail = j.trail
  if (!r.finished && (!trail.length || r.along > trail.at(-1).s + 8))
    trail.push({ s: r.along, angle: r.slip * degrees })
  while (trail.length && trail[0].s < r.along - 40 * U) trail.shift()
  const forward = a.along > j.lastAlong
  j.lastAlong = Math.max(a.along, j.lastAlong)
  if (
    !forward ||
    gap < 1 ||
    gap > 32 ||
    dist(c, r) > 34 * U ||
    c.speed < 22 ||
    Math.abs(angle) < 7 ||
    Math.abs(angle) > 70 ||
    c.gear < 1 ||
    c.vx * Math.sin(c.a) - c.vy * Math.cos(c.a) < 0
  )
    return
  let match = 0
  for (const p of trail) {
    const offset = Math.abs(p.s - a.along) / U
    if (offset > 6 || Math.abs(p.angle) < 5 || angle * p.angle <= 0) continue
    const sync = (1 - offset / 8) * Math.max(0.25, 1 - Math.abs(p.angle - angle) / 36)
    match = Math.max(match, sync)
  }
  if (!match) return
  const proximity = clamp(Math.min((gap - 1) / 4, (32 - gap) / 20), 0, 1)
  const quality = clamp(Math.abs(angle) / 18, 0.35, 1)
  j.points += dt * 450 * proximity * (0.4 + 0.6 * quality) * (0.35 + 0.65 * match)
  j.synced += dt
  j.bestAngle = Math.max(j.bestAngle, Math.abs(angle))
  j.matched = true
}

export function updateMountain(a, c, dt) {
  if (a.tape) {
    capture(a, c)
    replay(a)
  } else if (a.tandem) judge(a, c, dt)
}
export function legTimes(a) {
  const player = +a.elapsed.toFixed(2),
    rival = +a.rivals[0].finishTime.toFixed(2)
  return { player, rival, gap: +(rival - player).toFixed(2) }
}
export function mountainResult(a) {
  const time = +a.elapsed.toFixed(2)
  if (a.first) {
    const second = legTimes(a)
    const val = +(a.first.player + second.player).toFixed(2)
    const total = +(a.first.rival + second.rival).toFixed(2)
    return { val, won: val < total, first: a.first, second, total }
  }
  if (a.tandem) {
    const val = Math.floor(a.tandem.points)
    return { val, won: val >= a.e.par, synced: a.tandem.synced, angle: a.tandem.bestAngle, time }
  }
  return { val: time, won: time <= a.e.par, previous: a.personal?.value, practice: a.practice }
}
