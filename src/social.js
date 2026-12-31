import { friends, cars, dist, U } from './city.js'
import { newCar, stock } from './drive.js'

export const meetHours = {
  port: { period: 'day', label: 'Day', hours: '06:00–16:00' },
  tea: { period: 'sunset', label: 'Sunset', hours: '16:00–19:00' },
  summit: { period: 'night', label: 'Night', hours: '19:00–06:00' },
}
export function periodAt(clock) {
  if (clock < 360 || clock >= 1140) return 'night'
  return clock < 960 ? 'day' : 'sunset'
}

export function attending(g, i) {
  const f = friends[i]
  return !!f && g.friend !== i && meetHours[f.home].period === g.period
}

// Join a moving lane without losing speed or changing heading. Keep
// the ambient actor and its traffic priority while taking the wheel.
export function takeWheel(car, i) {
  const { type, color, wing } = friends[i].car
  const speed = car.v / U
  car.original ??= { type: car.type, color: car.color, wing: car.wing }
  Object.assign(car, newCar({ ...stock(type), color, wing }, car), {
    driverId: i,
    speed: speed * 3.6,
    vx: Math.sin(car.a) * speed,
    vy: -Math.cos(car.a) * speed,
    slideTimer: 0,
  })
}

// Reuse existing traffic paths and right-of-way state. Assign a
// driver before the first frame or outside the camera. Never reskin a
// visible car when the clock changes or a driver joins the player's convoy.
export function refreshDrivers(g, initial = false) {
  const player = g.hero
  const eligible = (i) => g.friend !== i && !attending(g, i)
  g.stationary = cars.filter((car) => car.owner == null || attending(g, car.owner))
  const retained = []
  for (const car of g.roamers) {
    if (eligible(car.driverId) && dist(player, car) < 5200 && g.traffic.includes(car)) {
      retained.push(car)
    } else {
      delete car.driverId
    }
  }
  g.roamers = retained
  // Restore retired cars once outside even the widest view. Otherwise,
  // repeated encounters would eventually repaint the entire traffic pool.
  for (const car of g.traffic) {
    if (car.original && car.driverId == null && dist(car, player) > 2400) {
      Object.assign(car, car.original, { skid: false })
      delete car.original
    }
  }
  const available = friends
    .map((_, i) => i)
    .filter((i) => eligible(i) && !retained.some((car) => car.driverId === i))
  if (!available.length || retained.length >= 2) return
  let best,
    score = Infinity
  for (const car of g.traffic) {
    // Avoid taking over halfway through a bend above a safe entry speed.
    if (car.driverId != null || car.v > U * (car.path[car.index].corner + 0.8)) continue
    const d = dist(car, player)
    if ((!initial && d < 2400) || d > 4700) continue
    const approaching = (player.x - car.x) * Math.sin(car.a) - (player.y - car.y) * Math.cos(car.a)
    const cost = d + (approaching < 0 ? 1150 : 0) + Math.random() * 520
    if (cost < score) {
      best = car
      score = cost
    }
  }
  if (best) {
    const i = available[Math.floor(Math.random() * available.length)]
    takeWheel(best, i)
    retained.push(best)
  }
}
