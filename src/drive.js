import { clamp, turn, U, blocked, surface, nearest, start, dist } from './city.js'
const { sin, cos, abs, sign, hypot, atan2, tanh, min, max } = Math
// Approximate stock specs. The handling model is tuned for overhead play.
const vehicles = [
  ['hachi', 'Toyota', 'Sprinter Trueno', 'AE86', 1986, 'FR', 130, 950, 7600, 185, 110000, '#fff8e9'],
  ['civic', 'Honda', 'Civic Type R', 'EK9', 1998, 'FF', 185, 1060, 8700, 225, 148000, '#fff9ec'],
  ['silvia', 'Nissan', 'Silvia spec-R', 'S15', 1999, 'FR', 250, 1240, 7500, 242, 215000, '#8899bc'],
  ['gc8', 'Subaru', 'Impreza WRX STI', 'GC8', 1999, 'AWD', 280, 1270, 8000, 248, 268000, '#396cec'],
  [
    'evo',
    'Mitsubishi',
    'Lancer Evolution VI',
    'CP9A',
    1999,
    'AWD',
    280,
    1360,
    7800,
    253,
    288000,
    '#f5474d',
  ],
  ['integra', 'Honda', 'Integra Type R', 'DC2', 1997, 'FF', 200, 1080, 8600, 230, 180000, '#ee4344'],
  ['s2000', 'Honda', 'S2000', 'AP1', 2000, 'FR', 250, 1240, 9000, 249, 242000, '#29c2be'],
  ['supra', 'Toyota', 'Supra RZ', 'JZA80', 1997, 'FR', 280, 1510, 7200, 273, 365000, '#ff792a'],
  ['skyline', 'Nissan', 'Skyline GT-R', 'BNR34', 2000, 'AWD', 280, 1560, 8200, 281, 440000, '#6369df'],
  ['rx7', 'Mazda', 'RX-7 Type R', 'FD3S', 1998, 'FR', 280, 1260, 8200, 267, 342000, '#ffb327'],
]
export const catalog = vehicles.map(
  ([type, make, name, code, year, drive, hp, kg, redline, maxSpeed, price, color]) => ({
    type,
    factoryTurbo: !['hachi', 'civic', 'integra', 's2000'].includes(type),
    make,
    name,
    code,
    year,
    drive,
    hp,
    kg,
    redline,
    maxSpeed,
    price,
    color,
  }),
)
export const model = (type) => catalog.find((c) => c.type === type)
export const paints = [
  '#fff8e9',
  '#f5474d',
  '#ffb327',
  '#4eb7bf',
  '#396cec',
  '#8b6cdd',
  '#f185b0',
  '#323743',
  '#bdc8ce',
  '#a0d565',
  '#ff792a',
]
export const wheels = [
  ['Factory', 0],
  ['Sprint 5', 54000],
  ['Rally 6', 64000],
  ['Eight', 68000],
  ['Cross mesh', 92000],
  ['Twin 5', 79000],
  ['Aero disc', 86000],
]
export const finishes = [
  '#dfac53',
  '#e4e7ed',
  '#fffbef',
  '#535867',
  '#24232f',
  '#bd7548',
  '#fa5050',
  '#679aff',
  '#48f3bd',
  '#a787ff',
]
export const lights = [
  '#26f9da',
  '#81ff32',
  '#ffdb31',
  '#ff7610',
  '#ff1736',
  '#ff41b0',
  '#993aff',
  '#2873ff',
  '#1ddaff',
  '#ffffff',
]
export function wheelOffer(build, choice = {}) {
  const { wheel, wheelSize, rim, neon } = choice
  if (
    !Number.isInteger(wheel) ||
    !wheels[wheel] ||
    ![14, 15, 16, 17, 18].includes(wheelSize) ||
    !finishes.includes(rim) ||
    !lights.includes(neon)
  )
    return null
  const cost = build.wheels.includes(wheel) ? 0 : wheels[wheel][1]
  const owned = cost ? [...build.wheels, wheel] : build.wheels
  return { cost, next: { ...build, wheel, wheelSize, rim, neon, wheels: owned } }
}
export const paintPrice = 18000
const performance = (name, desc, ...prices) => ({ name, desc, prices, body: false })
const body = (name, desc, cost) => ({ name, desc, prices: [cost], body: true })
export const parts = {
  engine: performance('Engine', 'More power and top speed', 95000, 245000, 590000),
  turbo: performance('Turbo kit', 'Add boost as the revs climb', 185000, 330000, 550000),
  ecu: performance('Standalone ECU', 'Unlock custom powerband and speed tuning', 215000),
  tires: performance('Tires', 'More lateral grip', 46000, 115000, 250000),
  brakes: performance('Brakes', 'Stronger braking force', 42000, 105000, 225000),
  steer: performance('Steering rack', 'Quicker steering and more lock', 38000, 95000, 210000),
  gearbox: performance('Gearbox', 'Shorter gear changes', 75000, 185000, 395000),
  weight: performance('Weight reduction', 'Less mass for quicker acceleration', 85000, 205000, 490000),
  suspension: performance('Coilovers', 'Less pitch and roll in corners', 55000, 125000, 290000),
  diff: performance(
    'Limited-slip differential',
    'More grip under power in turns',
    72000,
    165000,
    340000,
  ),
  kit: body('Street aero kit', 'Front lip, side skirts and flared arches', 140000),
  lip: body('Club sport kit', 'Low splitter and slim side skirts', 98000),
  wide: body('Widebody kit', 'Box flares and vented side skirts', 210000),
  duck: body('Ducktail', 'A short, body-color deck spoiler', 49000),
  gtwing: body('GT wing', 'Raised twin-plane carbon wing', 125000),
  tofu: body('Fujiwara Tofu livery', 'AE86 only · Shop lettering and a roof seal', 128000),
  livery: body('No. 27 livery', 'Race numbers and two-tone graphics', 96000),
  wing: body('Rear wing', 'High-mount spoiler', 70000),
  hood: body('Carbon hood', 'Exposed carbon finish', 65000),
  glow: body('Underglow', 'Choose a color under Wheels', 48000),
}
export function stock(type) {
  return {
    type,
    color: model(type).color,
    ...Object.fromEntries(Object.keys(parts).map((id) => [id, 0])),
    wheel: 0,
    wheelSize: 16,
    rim: '#dfac53',
    wheels: [],
    neon: '#26f9da',
    band: 0,
    limit: 0,
    stored: [],
    owned: {},
  }
}

// In older saves the highest stage owned is the one currently fitted.
export function ownedStage(build, id) {
  return build.owned?.[id] ?? build[id]
}
// One quote drives the preview, price and actual purchase. A car keeps every
// stage it has paid for, even when a milder part is fitted for a different run.
export function partOffer(build, id, stage = build[id] + 1) {
  if (id === 'tofu' && build.type !== 'hachi') return null
  if (!parts[id] || (id === 'turbo' && model(build.type).factoryTurbo)) return null
  const { body, prices } = parts[id]
  const level = build[id]
  if (!body) {
    const owned = ownedStage(build, id)
    if (
      !Number.isInteger(stage) ||
      stage < 0 ||
      stage > prices.length ||
      stage === level ||
      stage > owned + 1
    )
      return null
    if (id === 'ecu' && level) return null
    const next = { ...build, [id]: stage, owned: { ...build.owned, [id]: Math.max(owned, stage) } }
    return stage <= owned
      ? { cost: 0, action: 'Fit', next }
      : { cost: prices[owned], action: 'Install', next }
  }
  const next = { ...build, [id]: level + 1 }
  if (body && level)
    return { cost: 0, action: 'Remove', next: { ...build, [id]: 0, stored: [...build.stored, id] } }
  const group = [
    ['tofu', 'livery'],
    ['kit', 'lip', 'wide'],
    ['wing', 'duck', 'gtwing'],
  ].find((ids) => ids.includes(id))
  for (const other of group || []) {
    if (other === id || !build[other]) continue
    next[other] = 0
    next.stored = [...next.stored, other]
  }
  if (body && build.stored.includes(id)) {
    next.stored = next.stored.filter((key) => key !== id)
    return { cost: 0, action: 'Refit', next }
  }
  return { cost: prices[level], action: 'Install', next }
}
// A negative band moves pulling power down the rev range. Raising the
// speed setting stretches the shift points at the expense of launch force.
export function torqueCurve(c, rpmFraction) {
  const rev = clamp(rpmFraction, 0, 1)
  const spool = 1 - c.turbo * 0.056 * clamp((0.63 - rev) / 0.45, 0, 1)
  const tune = c.ecu ? 1 + (c.band * 0.044 * (rev - 0.64)) / 0.64 : 1
  return (0.84 + 0.25 * Math.sin(rev * 2.74)) * spool * tune
}
const gears = [0, 0.258, 0.418, 0.588, 0.766, 0.917, 1.033]
function engineForce(c, speed, ratio) {
  const pull = c.ecu ? 1 + c.limit * 0.029 * clamp((speed * 3.6) / 68 - 1, -1, 1) : 1
  return (
    torqueCurve(c, ratio) *
    pull *
    min(10.7, 2.25 + (c.hp * 31) / c.kg, (c.hp * 665) / c.kg / max(7, speed))
  )
}
const airDrag = (speed) => 0.00091 * speed * speed
const resistance = (speed, grip) => 0.25 + (0.95 - grip) * 3.5 + airDrag(speed)
// Estimate the sustainable speed on level pavement. The gearing limit alone
// overstates it for lower-power cars and ignores the ECU map's top-end tradeoff.
export function topSpeed(c) {
  let gear = 1
  for (let km = 1; km <= c.maxSpeed; km++) {
    if (gear < 6 && km > gears[gear] * c.maxSpeed * 0.974) gear++
    const speed = km / 3.6
    if (engineForce(c, speed, km / (c.maxSpeed * gears[gear])) <= resistance(speed, 1)) return km - 1
  }
  return c.maxSpeed
}
export function spec(build) {
  const b = model(build.type)
  return {
    ...b,
    ...build,
    kg: Math.round(b.kg * (1 - 0.04 * build.weight)),
    steeringLock: 0.6 + 0.042 * build.steer,
    rackRate: 1.92 + 0.23 * build.steer,
    shiftTime: (135 - 25 * build.gearbox) / 1000,
    hp: Math.round(b.hp * (1 + 0.135 * build.engine + 0.18 * build.turbo)),
    maxSpeed: Math.round(
      b.maxSpeed *
        (1 + 0.058 * build.engine + 0.059 * build.turbo + (build.ecu ? 0.017 * build.limit : 0)),
    ),
  }
}
export function newCar(build, p = start) {
  return {
    ...spec(build),
    x: p.x,
    y: p.y,
    a: p.a || 0,
    vx: 0,
    vy: 0,
    yaw: 0,
    steering: 0,
    handbrakeSlip: 0,
    ax: 0,
    ay: 0,
    rpm: 930,
    gear: 1,
    speed: 0,
    slip: 0,
    shift: 0,
    brake: false,
    assistTime: 0,
    driftSide: 0,
    tapSteer: 0,
    tapWindow: 0,
  }
}
export function touches(x, y, a) {
  const dx = sin(a) * 22,
    dy = -cos(a) * 22
  return blocked(x, y, 20) || blocked(x + dx, y + dy, 20) || blocked(x - dx, y - dy, 20)
}
export function slideAngle(c) {
  return atan2(c.vx * cos(c.a) + c.vy * sin(c.a), abs(c.vx * sin(c.a) - c.vy * cos(c.a)) + 0.05)
}
const towards = (x, to, maxStep) => x + clamp(to - x, -maxStep, maxStep)

// Assist acts only in forward motion. A short tap can precede steering by
// 140 ms, so the stick and handbrake needn't land in the same frame.
function driftAssist(c, k, speed, dt, enabled) {
  if (!enabled || speed < 4.5) {
    c.tapWindow = c.assistTime = 0
    return 0
  }
  const hand = k.brake && speed > 6
  // Only buffer a new entry. When already sideways, crossing the stick
  // through center to countersteer must not restart the slide.
  c.tapWindow = hand && !c.assistTime ? 0.14 : max(0, c.tapWindow - dt)
  if ((hand || c.tapWindow > 0) && abs(k.h) > 0.2) {
    c.tapWindow = 0
    c.assistTime = 1.05
    c.driftSide = sign(k.h)
    c.tapSteer = min(1, abs(k.h) * 1.6)
  } else {
    c.assistTime = max(0, c.assistTime - dt)
    // Sustain help through a long bend. Catch growing power oversteer
    // on tuned cars too, without intervening during ordinary grip turns.
    if (c.assistTime && -c.slip * c.driftSide > 0.12) c.assistTime = max(c.assistTime, 0.55)
    if (!c.assistTime && abs(c.slip) > 0.42 && c.slip * c.yaw < 0 && speed > 6) {
      c.driftSide = -sign(c.slip)
      c.assistTime = 0.55
    }
  }
  return clamp(c.assistTime * 3, 0, 1) * clamp((speed - 4.5) / 4, 0, 1)
}

function steerWheels(c, h, speed, dt, hand, help, swing) {
  // As speed builds, trade some sensitivity near center for precision.
  // Both ends of the curve still give the full mechanical lock.
  const curve = 0.25 + 0.5 * clamp((speed - 8) / 30, 0, 1)
  const demand = h * (1 - curve * (1 - h * h))
  const into = max(0, c.driftSide * demand)
  const correction = help * swing * c.driftSide * (0.65 * into + 0.5)
  const target = clamp(demand - correction, -1, 1) * c.steeringLock
  let travel = dt * c.rackRate * (1 + 0.4 * help)

  // Unwind quickly when changing sides. Only use the remaining time to
  // turn the other way, so a quick tap can't jump past center.
  if (c.steering * target < 0) {
    const unwind = min(travel, abs(c.steering) / 1.45)
    c.steering = towards(c.steering, 0, unwind * 1.45)
    travel -= unwind
  }
  if (!h) travel *= 1.35
  else if (!hand && !help && abs(c.slip) < 0.1 && abs(target) > abs(c.steering)) {
    // Ease into grip turns for keyboard and touch. No delay on a slide.
    const ease = clamp((speed - 14) / 18, 0, 1) * clamp(1 - abs(c.steering) / 0.24, 0, 1)
    travel *= 1 - 0.8 * ease
  }
  c.steering = towards(c.steering, target, travel)
}

export function drive(c, k, dt, assist = true, manual = false) {
  const surf = surface(c.x, c.y),
    grip = surf.grip * (1 + 0.082 * c.tires)
  const sn = sin(c.a),
    cs = cos(c.a)
  // Body frame, positive lateral velocity and yaw point right.
  let u = c.vx * sn - c.vy * cs,
    v = c.vx * cs + c.vy * sn
  // The sign selects the travel direction. Trigger pressure changes the
  // applied force, never the speed at which braking changes into reverse.
  const speed = abs(u),
    roadSpeed = hypot(u, v),
    km = speed * 3.6,
    pedal = clamp(k.v || 0, -1, 1),
    dir = sign(pedal),
    backing = dir < 0 && u < 0.7 && (c.gear < 0 || roadSpeed < 4)
  const brake = dir && dir * u < -0.7
  const gas = !brake && (dir > 0 || backing)
  const hand = k.brake
  const ff = c.drive === 'FF',
    awd = c.drive === 'AWD',
    frontDrive = ff ? 1 : awd ? 0.44 : 0
  const help = driftAssist(c, k, roadSpeed, dt, assist && u > 0)
  // Measure steering and slip relative to the chosen side of the slide.
  // Allow 0.24 s for turn-in, then restore grip over 0.18 s. An explicit
  // countersteer can cut the entry short at any time.
  const into = max(0, c.driftSide * k.h)
  const angle = -c.slip * c.driftSide
  const entry =
    c.tapSteer * clamp((c.assistTime - 0.63) / 0.18, 0, 1) * clamp(1 + c.driftSide * k.h * 3, 0, 1)
  const swing = clamp((angle - 0.06) / 0.31, 0, 1)
  steerWheels(c, k.h, roadSpeed, dt, hand, help, swing)
  const wheelbase = c.type === 'hachi' ? 2.4 : c.type === 'skyline' ? 2.67 : 2.5
  const frontBias = ff ? 0.62 : awd ? 0.58 : 0.53
  const lf = (1 - frontBias) * wheelbase,
    lr = wheelbase - lf
  // Acceleration pitches the car onto the rear axle. Trail braking unloads it.
  const roll = 1 - 0.12 * c.suspension
  const frontLoad = clamp(frontBias - (c.ax * 0.19 * roll) / 9.81, 0.3, 0.78)
  const transfer = min(0.1, abs(c.ay) * 0.005 * roll)
  const mu = 14.9 * grip * (1 - transfer)
  // The limited-slip differential improves traction on driven wheels
  // when accelerating out of corners under lateral load.
  const lock =
    gas && !hand ? c.diff * 0.04 * max(0, pedal) * (k.shift ? 0.56 : 1) * min(1, abs(c.ay) / 8) : 0
  const capF = mu * frontLoad * (1 + lock * frontDrive),
    capR = mu * (1 - frontLoad) * (1 + lock * (1 - frontDrive))
  const throttle = gas ? abs(pedal) * (k.shift ? 0.56 : 1) : 0
  const old = c.gear
  c.shift = max(0, c.shift - dt)
  if (backing) c.gear = -1
  else if (c.gear < 1 && u > -0.7) c.gear = 1
  else if (c.shift === 0 && c.gear > 0) {
    const lower = gears[c.gear - 1] * c.maxSpeed
    if (manual) {
      if (k.gearStep === 1 && c.gear < 6) c.gear++
      if (k.gearStep === -1 && c.gear > 1 && km < lower * 0.995) c.gear--
    } else {
      // Hold the gear under load, but kick down when exiting a bend.
      // Keep the downshift below the next upshift even at full throttle.
      const demand = clamp((throttle - 0.32) / 0.55, 0, 1)
      if (c.gear < 6 && km > gears[c.gear] * c.maxSpeed * (0.94 + 0.034 * demand)) c.gear++
      else if (c.gear > 1 && km < lower * (0.76 + 0.17 * demand)) c.gear--
    }
  }
  if (old !== c.gear) {
    c.shift = c.shiftTime
    c.kickdown = c.gear > 0 && old > c.gear
  }
  const ratio = km / (c.gear < 0 ? 42 : c.maxSpeed * gears[c.gear])
  const rpm = max(910 + throttle * 1200, min(1, ratio) * c.redline)
  c.throttle = throttle
  c.rpm += (rpm - c.rpm) * (1 - Math.exp(-dt * 13))
  // Tall gears below the power band lose wheel torque. A downshift
  // puts the engine back in its useful range. Cut power at redline.
  const leverage =
    (manual || c.kickdown) && c.gear > 0 && c.gear < 5
      ? 0.14 * clamp((ratio - 0.64) / 0.18, 0, 1) * clamp((pedal - 0.6) / 0.4, 0, 1)
      : 0
  const pull = (c.gear <= 1 ? 1 : clamp(0.58 + ratio * 0.83, 0.58, 1)) + leverage
  const limiter = manual && c.gear > 0 ? clamp((1 - ratio) * 40, 0, 1) : 1
  const driveForce =
    pull * limiter * throttle * dir * (c.shift > 0 ? 0.15 : 1) * engineForce(c, speed, ratio)
  const brakes = brake ? pedal * (11 + c.brakes * 1.45) : 0
  const drag = (resistance(speed, surf.grip) + (!gas ? 0.49 : 0)) * sign(u)
  let fxF = driveForce * frontDrive + brakes * 0.66,
    fxR = driveForce * (1 - frontDrive) + brakes * 0.34
  if (hand) {
    // Feather the handbrake once the rear steps out. Steering with the
    // throttle down can hold a slide without locking the driven wheels.
    const feather = help * min(1, throttle * 2) * min(1, into * 3) * clamp(angle / 0.21, 0, 1)
    fxR = fxR * feather - sign(u) * min(abs(u) * 15, capR * 0.82) * (1 - feather)
  }
  fxF = clamp(fxF, -capF, capF)
  fxR = clamp(fxR, -capR, capR)
  // Nonlinear bicycle model. Longitudinal tire force consumes the same
  // friction budget as cornering. At large slip angles lateral grip falls off.
  const alphaF = c.steering * sign(u) - atan2(v + lf * c.yaw, max(speed, 2.7))
  const alphaR = -atan2(v - lr * c.yaw, max(speed, 2.7))
  const tire = (slip, cap, fx) =>
    Math.sqrt(max(0, cap ** 2 - 0.93 * fx ** 2)) *
    tanh(7.6 * slip) *
    (1 - 0.22 * clamp((abs(slip) - 0.15) * 2, 0, 1))
  const loosen = help * entry * (1 - swing)
  // Allow the rears to spin back up briefly when the handbrake releases.
  c.handbrakeSlip = hand ? 0.7 - 0.38 * help * swing : c.handbrakeSlip * Math.exp(-10 * dt)
  const fyF = tire(alphaF, capF, fxF),
    fyR = tire(alphaR, capR, fxR) * (1 - max(c.handbrakeSlip, 0.8 * loosen))
  const lateral = fyF * cos(c.steering) + fyR + fxF * sin(c.steering)
  const acc = fxF * cos(c.steering) + fxR - drag - fyF * sin(c.steering)
  // Air drag slows the car through its center of mass. Only forces at
  // the road pitch weight onto the front tires during a lift or turn.
  c.ax += (acc + airDrag(speed) * sign(u) - c.ax) * min(1, dt * 8)
  c.ay += (lateral - c.ay) * min(1, dt * 10)
  const moment = (lf * (fyF * cos(c.steering) + fxF * sin(c.steering)) - lr * fyR) / 1.33
  let rotation = moment - c.yaw * (hand ? 0.74 : 1.1)
  if (help) {
    // Rotate relative to the direction of travel. Match the car's heading
    // back to that direction as the driver unwinds the wheel.
    const pathRate = (u * lateral - v * acc) / (u * u + v * v)
    const baseAngle = ff ? 0.3 : awd ? 0.36 : 0.4
    const target = baseAngle * max(into, entry * 0.85) * (hand ? 1.12 : 0.88 + 0.12 * throttle)
    const rate = pathRate + c.driftSide * clamp((target - angle) * (angle > target ? 3.5 : 5), -1.4, 1.8)
    rotation += help * (clamp((rate - c.yaw) * 9, -9, 9) - rotation) * 0.78
  }
  // Bleed off growing rotation in a deep slide. Leave the driver's
  // countersteer alone as soon as the nose is coming back into line.
  if (assist && u > 0 && c.slip * c.yaw < 0) {
    const catchSlide = clamp((abs(c.slip) - 0.55) / 0.55, 0, 1) * clamp((roadSpeed - 5) / 10, 0, 1)
    rotation -= 6 * catchSlide * c.yaw
  }
  c.yaw = clamp(c.yaw + dt * rotation, -2.7, 2.7)
  // A car at 90 degrees to its path has zero forward speed but can
  // still be moving very fast. Use ground speed for parking friction.
  if (roadSpeed < 4) {
    const factor = clamp(1 - roadSpeed / 4, 0, 1)
    c.yaw += ((u * Math.tan(c.steering)) / wheelbase - c.yaw) * min(1, dt * 19 * factor)
    v *= 1 - min(0.4, dt * 11 * factor)
  }
  // Limit powered reverse without clipping momentum carried through a spin.
  u = clamp(u + acc * dt, min(u, -11.5), c.maxSpeed / 3.6)
  v += lateral * dt
  if (roadSpeed < 4 && (!gas || hand) && abs(u) < 0.22) u = 0
  if (!gas && abs(u) < 0.21 && abs(v) < 0.19) {
    u = 0
    v = 0
    c.yaw = 0
  }
  c.vx = u * sn + v * cs
  c.vy = -u * cs + v * sn
  const nextAngle = turn(c.a + c.yaw * dt),
    nx = c.x + c.vx * U * dt,
    ny = c.y + c.vy * U * dt
  let impact = 0
  if (touches(nx, ny, nextAngle)) {
    const near = nearest(c.x, c.y)
    let ax = near?.s.dx || 0,
      ay = near?.s.dy || 1
    if (!near || near.d < near.w || ['town', 'urban'].includes(near.road.kind)) {
      const horizontal = !touches(nx, c.y, c.a)
      ax = horizontal ? 1 : 0
      ay = 1 - ax
    }
    const along = c.vx * ax + c.vy * ay,
      across = c.vx * ay - c.vy * ax
    impact = abs(across)
    c.vx = along * ax * 0.93 - 0.22 * ay * across
    c.vy = along * ay * 0.93 + 0.22 * ax * across
    c.yaw *= -0.15
    const x = c.x + c.vx * U * dt,
      y = c.y + c.vy * U * dt
    if (!touches(x, y, c.a)) {
      c.x = x
      c.y = y
    } else {
      c.vx *= -0.3
      c.vy *= -0.3
    }
  } else {
    c.a = nextAngle
    c.x = nx
    c.y = ny
  }
  c.slip = slideAngle(c)
  c.speed = hypot(c.vx, c.vy) * 3.6
  c.brake = !!(hand || brake)
  c.skid = !!((abs(c.slip) > 0.158 || hand || abs(alphaF) > 0.24) && c.speed > 19)
  c.load = frontLoad
  return impact
}

// Player and rivals both coast to a controlled stop after crossing the line.
export function finishBrake(c, stop, dt, groups = []) {
  const t = stop.elapsed + dt >= 1 - 1e-8 ? 1 : stop.elapsed + dt
  // Integrate linear deceleration exactly. Stop short of a barrier or
  // queued traffic if there isn't a full second of clear road ahead.
  const travel = U * (t - stop.elapsed) * (1 - (stop.elapsed + t) / 2)
  const x = c.x + stop.vx * travel,
    y = c.y + stop.vy * travel
  if (
    touches(x, y, c.a) ||
    groups.some((group) =>
      group.some(
        (o) =>
          Math.abs(o.x - x) < 90 &&
          Math.abs(o.y - y) < 90 &&
          dist(o, { x, y }) < 90 &&
          dist(o, c) > dist(o, { x, y }),
      ),
    )
  ) {
    stop.vx = stop.vy = 0
  } else {
    c.x = x
    c.y = y
  }
  stop.elapsed = t
  c.vx = stop.vx * (1 - t)
  c.vy = stop.vy * (1 - t)
  c.speed = hypot(c.vx, c.vy) * 3.6
  c.rpm = 930 + (stop.rpm - 930) * (1 - t)
  c.yaw = c.throttle = c.slip = c.steering = 0
  c.brake = true
  c.skid = false
  return t === 1
}
