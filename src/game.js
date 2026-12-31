import {
  isBattle,
  mountainEvent,
  beginMountain,
  updateMountain,
  split,
  legTimes,
  mountainResult,
} from './touge.js'
import { progress, threshold, carLevel, partLevel } from './progression.js'
import { updateConvoy } from './convoy.js'
import {
  orders,
  openRun,
  finishRadius,
  directions,
  travelDistance,
  sprintWagers,
  canWager,
} from './open-road.js'
import { attending, refreshDrivers, meetHours, periodAt } from './social.js'
import {
  clamp,
  turn,
  blocked,
  nearest,
  dist,
  places,
  homes,
  events,
  sample,
  friends,
  U,
  route,
} from './city.js'
import { createTraffic, updateTraffic } from './traffic.js'
import {
  spec,
  newCar,
  stock,
  model,
  parts,
  partOffer,
  wheelOffer,
  paintPrice,
  touches,
  drive,
  finishBrake,
} from './drive.js'
import { options } from './people.js'
import { createRivals, updateRivals } from './rivals.js'
import { crossesGate, gateSegment, progressOn } from './checkpoint.js'
export const thresholds = [0, 3, 7, 12, 18]
const key = 'touge-club-v1'
const { cos, sin, abs, hypot, PI } = Math
const defaults = () => ({
  money: 165000,
  rep: 0,
  car: 'hachi',
  garage: { hachi: stock('hachi') },
  home: 'apartment',
  items: [],
  look: Object.fromEntries(Object.keys(options).map((k) => [k, 0])),
  records: {},
  deliveries: 0,
  sprintsWon: 0,
  friends: [],
  bestDrift: 0,
  distance: 0,
  topSpeed: 0,
  time: 'auto',
  muted: false,
  driftAssist: true,
  manual: false,
  binds: {},
})
export function price(key, n) {
  if (
    !n ||
    ['hair', 'skin', 'dye'].includes(key) ||
    (['pants', 'top', 'shoes'].includes(key) && n === 1)
  )
    return 0
  return [0, 2500, 5000, 9000, 12000, 15000, 20000, 28000][n]
}
export const award = {
  head5: ['Reach level 3', (p) => p.rep >= threshold(3)],
  head4: ['Meet 3 drivers', (p) => p.friends.length >= 3],
  top7: ['Bank a 500 pt drift', (p) => p.bestDrift >= 500],
  face4: ['Clear the Bayshore Sprint', (p) => p.records.bay?.won],
  dye5: ['Own 3 cars', (p) => Object.keys(p.garage).length >= 3],
}
const blank = { v: 0, h: 0 }
export const yen = (n) => '¥' + Number(n).toLocaleString('en-US')
export function formatTime(t) {
  if (t === Infinity) return 'DNF'
  const hundredths = Math.round(t * 100)
  return Math.floor(hundredths / 6000) + ':' + ((hundredths % 6000) / 100).toFixed(2).padStart(5, '0')
}
export const result = (id, t) =>
  t == null ? '—' : id === 'north' ? t + ' km/h' : id === 'tandem' ? t + ' pts' : formatTime(t)
export const eventFor = (id) => events.find((e) => e.id === id)
export const place = (id) => places.find((p) => p.id === id)
const interactionRange = (q) => (q.kind === 'race' ? 152 : q.kind === 'meet' ? 280 : 193)
const profile = (s) => {
  try {
    return JSON.parse(s.getItem(key))
  } catch {
    return null
  }
}
export class Game {
  constructor(fx, storage) {
    this.fx = fx
    this.storage = storage
    this.p = Object.assign(defaults(), profile(storage))
    this.p.wins ??= Object.values(this.p.records).filter((r) => r.won).length
    // Keep the solo trial's points and career wins separate from downhill race times.
    if (this.p.records.drift && this.p.records.drift.unit !== 's') {
      this.p.redLeafTrial = this.p.records.drift
      delete this.p.records.drift
    }
    // Older saves have no levels for the new tuning categories.
    for (const [id, build] of Object.entries(this.p.garage)) {
      this.p.garage[id] = { ...stock(id), ...build }
    }
    // Keep every legacy car. Overflow cars remain selectable from storage.
    this.p.collection ??= Object.keys(this.p.garage)
    this.c = newCar(this.p.garage[this.p.car], homes[this.p.home].slots[0])
    this.updateParking()
    this.driver = { x: 0, y: 0, a: 0, look: this.p.look, walk: 0 }
    this.foot = false
    this.mode = ''
    this.started = false
    this.t = 0
    this.now = 17 * 60 + 15
    this.skids = []
    this.smoke = []
    this.bubble = ''
    this.emote = 0
    this.reply = null
    this.toast = ''
    this.ttl = 0
    this.impact = 0
    this.flash = 0
    this.traffic = createTraffic()
    this.waypoint = null
    this.path = []
    this.ret = 0
    this.saveIn = 5
    this.clearDrift()
    this.points = 0
    this.activity = null
    this.summary = null
    this.friend = null
    this.roamers = []
    this.stopping = null
    this.refreshSocial(true)
    this.resetConvoy()
  }
  get level() {
    return progress(this.p.rep).level
  }
  get hero() {
    return this.foot ? this.driver : this.c
  }
  get clock() {
    return { day: 765, sunset: 1040, night: 1335 }[this.p.time] ?? this.now
  }
  get period() {
    return periodAt(this.clock)
  }
  meetOpen(id) {
    return meetHours[id]?.period === this.period
  }
  attending(i) {
    return attending(this, i)
  }
  refreshSocial(initial = false) {
    this.lastPeriod = this.period
    this.checkTrafficAt = this.t + 2.5
    refreshDrivers(this, initial)
  }
  get encounter() {
    if (this.activity || this.stopping || this.foot) return null
    let closest = null,
      range = 510
    for (const car of this.roamers) {
      const d = dist(this.c, car)
      if (d < range && !this.attending(car.driverId) && this.friend !== car.driverId) {
        closest = car
        range = d
      }
    }
    return closest
  }
  get night() {
    return clamp((Math.cos((this.clock / 720) * PI) + 0.04) * 2.15, 0, 1)
  }
  get sunset() {
    return Math.max(0, 1 - Math.min(abs(this.clock - 1050), abs(this.clock - 365)) / 111)
  }
  get speed() {
    return Math.round(this.c.speed)
  }
  inRange(dest, distance = dist(this.hero, dest)) {
    if (distance < interactionRange(dest)) return true
    // The attached garage is across the driveway from the home marker.
    return dest.id === this.p.home && homes[dest.id].slots.some((slot) => dist(this.hero, slot) < 95)
  }
  get tip() {
    if (this.activity || this.stopping) return null
    let choice = null,
      best = Infinity
    for (const q of places) {
      const d = dist(this.hero, q)
      if (d < best && this.inRange(q, d)) {
        best = d
        choice = q
      }
    }
    return choice
  }
  nearby(id) {
    const dest = place(id)
    return !!dest && !this.stopping && !this.activity && this.inRange(dest)
  }
  canStart(id) {
    return !this.foot && (isBattle(id) ? this.nearby('drift') : !!eventFor(id) && this.nearby(id))
  }
  notice(msg, d = 2.6) {
    this.toast = msg
    this.ttl = d
  }
  save() {
    try {
      this.storage?.setItem(key, JSON.stringify(this.p))
    } catch {
      this.notice('Local storage unavailable')
    }
  }
  setRoute(dest) {
    this.waypoint = dest
    this.path = dest ? route(this.hero, dest) : []
    this.ret = 0.6
  }
  atShop(id) {
    return this.nearby(id) && (this.foot || this.c.speed < 5)
  }
  get capacity() {
    return homes[this.p.home].slots.length
  }
  get carCount() {
    return Object.keys(this.p.garage).length
  }
  updateParking() {
    const others = Object.keys(this.p.garage).filter((type) => type !== this.p.car)
    this.parked = others.slice(0, this.capacity - 1).map((type, i) => ({
      ...this.p.garage[type],
      ...homes[this.p.home].slots[i + 1],
    }))
  }
  buyHouse() {
    if (this.p.home === 'house') return 'Already owned'
    if (!this.atShop('house')) return 'Visit Shimizu House first'
    const cost = homes.house.price
    if (this.p.money < cost) return 'Need ' + yen(cost - this.p.money) + ' more'
    this.p.money -= cost
    this.p.home = 'house'
    this.updateParking()
    this.fx.play('cash')
    this.save()
    return 'Moved in · 3 parking spaces'
  }
  carOffer(type) {
    const data = model(type)
    if (!data || this.p.garage[type]) return null
    const trade = this.carCount >= this.capacity ? model(this.p.car) : null
    const credit = trade ? Math.floor(trade.price / 2) : 0
    return { trade, credit, cost: data.price - credit }
  }
  choose(type, tradeIn = null) {
    const data = model(type)
    if (!data || this.activity || this.stopping) return 'Unavailable'
    const offer = this.carOffer(type)
    if (offer) {
      if (!this.atShop('dealer')) return 'Visit Hikari Auto first'
      if (this.level < carLevel(type)) return 'Need level ' + carLevel(type)
      const { trade, cost } = offer
      // Require confirmation for the exact car being surrendered.
      if ((trade?.type ?? null) !== tradeIn) return 'Parking full · Trade in a car or upgrade your home'
      if (cost > this.p.money) return 'Need ' + yen(cost - this.p.money) + ' more'
      if (trade) delete this.p.garage[trade.type]
      this.p.money -= cost
      this.p.garage[type] = stock(type)
      if (!this.p.collection.includes(type)) {
        this.p.collection.push(type)
        this.p.rep += 80
      }
      this.fx.play('cash')
    } else if (!this.atShop(this.p.home)) return 'Visit your home garage first'
    this.p.car = type
    // Selecting a car on foot should bring it out at the curb, even if
    // the last car was left elsewhere in town.
    const pickup = offer ? (this.foot ? place('dealer') : this.c) : homes[this.p.home].slots[0]
    this.c = newCar(this.p.garage[type], pickup)
    this.foot = false
    this.clearDrift()
    this.resetConvoy()
    this.updateParking()
    this.save()
    return data.name + (offer ? ' purchased' : ' selected')
  }
  get atGarage() {
    const shop = place('garage')
    return (
      !this.activity &&
      !this.stopping &&
      this.c.speed < 5 &&
      dist(this.c, shop) < 160 &&
      dist(this.hero, shop) < 193
    )
  }
  tune(band, limit) {
    if (!this.atGarage) return 'Park at Kaze Motors first'
    const own = this.p.garage[this.p.car]
    if (!own.ecu) return 'Install a standalone ECU first'
    if (![band, limit].every(Number.isFinite)) return 'Invalid ECU settings'
    own.band = clamp(Math.round(band), -5, 5)
    own.limit = clamp(Math.round(limit), -5, 5)
    Object.assign(this.c, spec(own))
    this.save()
    this.fx.play('checkpoint')
    return 'ECU map saved'
  }
  upgrade(id, color, stage) {
    if (!this.atGarage) return 'Park at Kaze Motors first'
    if (id === 'tofu' && this.c.type !== 'hachi') return 'AE86 only'
    if (id === 'turbo' && this.c.factoryTurbo) return 'Factory turbo fitted'
    const own = this.p.garage[this.p.car]
    const paint = id === 'paint'
    if (paint && color === own.color) return 'Already painted'
    const offer =
      id === 'wheels'
        ? wheelOffer(own, color)
        : paint
          ? { next: { ...own, color }, cost: paintPrice }
          : partOffer(own, id, stage)
    if (!offer) return 'Already installed'
    if (this.level < partLevel(id, offer)) return 'Need level ' + partLevel(id, offer)
    if (this.p.money < offer.cost) return 'Need ' + yen(offer.cost - this.p.money) + ' more'
    this.p.garage[this.p.car] = offer.next
    this.p.money -= offer.cost
    if (offer.cost) this.p.rep += 15
    Object.assign(this.c, spec(offer.next))
    this.save()
    this.fx.play('cash')
    if (id === 'wheels') return 'Setup saved'
    if (paint) return 'Paint applied'
    return parts[id].name + (offer.action === 'Remove' ? ' removed' : ' installed')
  }
  garment(k, n) {
    const id = k + n,
      lock = award[id],
      owned = !price(k, n) || this.p.items.includes(id) || !!lock
    return { id, owned, price: owned ? 0 : price(k, n), lock: lock && !lock[1](this.p) ? lock[0] : null }
  }
  equip(k, n) {
    if (!this.atShop('style')) return 'Visit Streetwear first'
    if (!options[k]?.[n]) return 'Unavailable'
    const item = this.garment(k, n)
    if (item.lock) return item.lock
    if (!item.owned) {
      if (this.p.money < item.price) return 'Need ' + yen(item.price - this.p.money) + ' more'
      this.p.money -= item.price
      this.p.items.push(item.id)
      this.fx.play('cash')
    }
    this.p.look[k] = n
    this.save()
    return 'Equipped ' + options[k][n]
  }
  reset(p) {
    const c = this.c
    if (!p) {
      const n = nearest(c.x, c.y, true)
      const backward = abs(turn(c.a - n.a)) > PI / 2
      p = sample(n.road, n.along, backward ? -46 : 46)
      if (backward) p.a += PI
    }
    this.c = newCar(this.p.garage[this.p.car], p)
    this.foot = false
    this.clearDrift()
    this.resetConvoy()
    this.skids = []
    this.smoke = []
    this.ret = 0
    this.impact = 0
    if (this.activity) {
      this.activity.elapsed += 3
      if (this.activity.tape) this.activity.recoveries = (this.activity.recoveries || 0) + 1
      if (this.activity.tandem) this.activity.tandem.trail.length = 0
    }
  }
  visit(id) {
    if (this.activity) return
    const target = place(id)
    if (!target) return
    this.setRoute(target)
    const name =
      id === 'drift' && this.battleChoice ? this.challenge(this.battleChoice).name : target.name
    this.notice('Waypoint set · ' + name, 1.5)
  }
  enter() {
    if (this.activity) {
      this.notice('Finish the run or end it in Menu')
      return
    }
    if (this.foot) {
      if (dist(this.driver, this.c) > 114) {
        this.notice('Move closer to your car or press R to return')
        return
      }
      this.foot = false
    } else {
      if (this.c.speed > 14) {
        this.notice('Slow down to get out')
        return
      }
      const c = this.c
      let p
      for (const a of [PI / 2, -PI / 2, 0, PI, 2.3, -2.3]) {
        const x = c.x + sin(c.a + a) * 65,
          y = c.y - cos(c.a + a) * 65
        if (
          !blocked(x, y, 13) &&
          ![...this.stationary, ...this.parked].some((q) => dist(q, { x, y }) < 50)
        ) {
          p = { x, y }
          break
        }
      }
      if (!p) {
        this.notice('Park with room to open the door')
        return
      }
      c.vx = c.vy = c.yaw = c.speed = 0
      this.foot = true
      Object.assign(this.driver, p, { a: Math.PI })
    }
    this.fx.play('door')
  }
  wave() {
    this.emote = 2.35
    this.bubble = 'Hey!'
    this.reply = friends
      .filter((f, i) => this.attending(i) && dist(this.driver, f) < 240)
      .sort((a, b) => dist(a, this.driver) - dist(b, this.driver))[0]
  }
  meet(i) {
    const f = friends[i]
    if (!f || !this.attending(i) || !this.nearby(f.home)) return false
    if (!this.p.friends.includes(f.name)) {
      this.p.friends.push(f.name)
      this.p.rep += 110
      this.p.money += 5000
      this.save()
      this.fx.play('cash')
      return true
    }
    return false
  }
  cruise(i) {
    if (!this.p.friends.includes(friends[i]?.name)) return
    this.friend = this.friend === i ? null : i
    this.refreshSocial()
    this.resetConvoy()
    this.notice(this.friend === null ? 'Solo cruise' : friends[i].name + ' will follow your line')
  }
  resetConvoy() {
    this.convoy = null
    this.trail = []
  }
  get tier() {
    return thresholds.findLastIndex((n) => this.p.wins >= n)
  }
  challenge(id) {
    if (isBattle(id)) return mountainEvent(id, this.tier)
    const e = eventFor(id)
    if (!e) return null
    const tier = this.tier
    const par = e.rivals
      ? null
      : e.id === 'north'
        ? e.par + 8 * tier
        : Math.round(e.par * (1 - 0.035 * tier) * 10) / 10
    return { ...e, tier, par, pay: Math.round((e.pay * (1 + 0.08 * tier)) / 100) * 100 }
  }
  canSprint(i) {
    if (this.activity || this.stopping || !friends[i]) return false
    const home = friends[i].home
    if (this.attending(i) && this.nearby(home) && dist(this.c, place(home)) < 325) return true
    return (
      !this.foot &&
      this.roamers.some(
        (car) =>
          car.driverId === i && dist(this.c, car) <= 510 && !this.attending(i) && this.friend !== i,
      )
    )
  }
  startSprint(i, target, choice = 0) {
    if (!this.canSprint(i) || !target || !(dist(this.c, target) >= 90 * U) || !Number.isInteger(choice))
      return false
    // Recalculate the quote at launch. Never accept an amount from the UI.
    const distance = travelDistance(directions(this.c, target))
    const wager = sprintWagers(distance, this.tier)[choice]
    if (!canWager(this.p, wager)) return false
    this.#startOpenRun(target, i, null, wager)
    return true
  }
  rematch() {
    const wager = this.summary?.e.wager
    if (this.mode !== 'results' || this.activity || this.stopping || !canWager(this.p, wager))
      return false
    const { target, opponent, position } = this.duel
    this.reset(position)
    this.#startOpenRun(target, opponent, null, wager)
    return true
  }
  get atTofu() {
    return this.atShop('tofu') && dist(this.c, place('tofu')) < 193 && this.c.speed < 5
  }
  deliver(id) {
    const order = orders.find((q) => q.id === id)
    if (!order || !this.atTofu) return false
    this.#startOpenRun(order.target, null, order)
    return true
  }
  rememberStart(run) {
    const { money, rep, records, wins, sprintsWon, deliveries, bestDrift, distance, topSpeed } = this.p
    const { x, y, a } = this.c
    this.retry = {
      run,
      position: { x, y, a },
      points: this.points,
      stats: {
        money,
        rep,
        wins,
        sprintsWon,
        deliveries,
        bestDrift,
        distance,
        topSpeed,
        records: structuredClone(records),
      },
    }
  }
  restart() {
    if (this.mode !== 'results' || !this.retry || this.stopping || this.activity) return false
    const { run, position, points, stats } = this.retry
    // A first retry can race the erased run without re-saving its record.
    const practice = run.id === 'descent' && !stats.records.descent ? this.p.records.descent : null
    Object.assign(this.p, stats)
    this.points = points
    this.summary = null
    this.reset(position)
    if (run.id) this.race(run.id, practice)
    else this.#startOpenRun(run.target, run.opponent, run.order)
    this.save()
    return true
  }
  #startOpenRun(target, opponent, order, wager) {
    this.summary = null
    if (order) this.rememberStart({ target, opponent, order })
    else {
      // Commit at the countdown so quitting or reloading forfeits the stake.
      // A settled wager cannot be rolled back by an ordinary event restart.
      this.retry = null
      const { x, y, a } = this.c
      this.duel = { target, opponent, position: { x, y, a } }
      this.p.money -= wager.money
      this.p.rep -= wager.rep
      this.save()
    }
    this.setRoute(null)
    this.reset(this.c)
    this.started = true
    this.ttl = 0
    this.activity = openRun(this.c, target, this.tier, opponent, order, wager)
  }
  advanceOpenRun(a, dt) {
    const { e, target, rivals } = a
    const arrived = dist(this.c, target) <= finishRadius
    a.refresh -= dt
    if (a.refresh <= 0) {
      a.path = directions({ x: this.c.x, y: this.c.y }, target)
      a.remaining = travelDistance(a.path)
      a.refresh = 0.38
    } else if (a.path.length >= 2) {
      // Keep the distance readout moving between routing updates.
      const from = a.path[0]
      a.remaining -= dist(from, a.path[1])
      while (a.path.length > 2) {
        const [, to, next] = a.path
        if ((this.c.x - to.x) * (next.x - to.x) + (this.c.y - to.y) * (next.y - to.y) < 0) break
        a.remaining -= dist(to, next)
        a.path.splice(1, 1)
      }
      a.remaining += dist(this.c, a.path[1])
      from.x = this.c.x
      from.y = this.c.y
    }
    if (e.rivals) {
      this.raceDrivers(a, a.elapsed, dt)
      const rival = rivals[0]
      // Estimate position from the remaining route, including detours.
      // The rival cuts corners, so compare fractions of each original route.
      const progress = (a.length - a.remaining) / (a.length - finishRadius)
      a.rank = progress + 0.004 < rival.along / e.len ? 2 : 1
      if (!arrived && !rival.finished) return
    } else if (!arrived) return
    const won = e.rivals
      ? arrived && (!rivals[0].finished || a.elapsed <= rivals[0].finished)
      : a.elapsed <= e.par
    let pay, rp
    if (e.wager) {
      // Report the net change. A winner collects both drivers' stakes.
      pay = won ? e.wager.money : -e.wager.money
      rp = won ? e.wager.rep : -e.wager.rep
      if (won) {
        this.p.money += 2 * pay
        this.p.rep += 2 * rp
        this.p.sprintsWon++
        this.p.wins++
      }
    } else {
      this.p.deliveries++
      pay = Math.round((e.pay * (won ? 1 : 0.5) * (0.6 + 0.004 * a.condition)) / 100) * 100
      rp = won ? 120 : 60
      this.p.money += pay
      this.p.rep += rp
    }
    const rival = rivals[0]
    this.summary = {
      won,
      val: a.elapsed,
      e: { ...e, line: undefined },
      pay,
      rp,
      target,
      arrived,
      condition: a.condition,
      rival: rival && { name: rival.name, finishTime: rival.finishTime },
    }
    this.finish()
  }
  race(id, practice = null) {
    const venue = isBattle(id) ? 'drift' : id
    if (this.activity || this.stopping || !eventFor(venue)) return false
    if (!this.canStart(id)) {
      if (this.nearby(venue)) this.notice('Get in your car to start')
      else {
        this.battleChoice = isBattle(id) ? id : null
        this.visit(venue)
      }
      return false
    }
    // Stage the grid only after the player has driven to the start flag.
    const e = this.challenge(id)
    this.setRoute(null)
    this.summary = null
    this.stageRace(e, null, practice)
    return true
  }
  stageRace(e, first = null, practice = null) {
    this.reset(e.start)
    if (!first) this.rememberStart({ id: e.id })
    this.started = true
    this.ttl = 0
    this.activity = {
      e,
      elapsed: 0,
      count: first ? 4 : 2.4,
      best: 0,
      gate: e.grid,
      along: e.grid,
      rivals: createRivals(e, e.tier),
      rank: 1,
    }
    if (e.mountain)
      beginMountain(
        this.activity,
        this.c,
        this.p.garage[this.p.car],
        this.p.records[e.id],
        first,
        practice,
      )
    this.advanceGate()
  }
  advanceGate() {
    const a = this.activity
    const finish = a.e.len - 155
    const from = a.gate
    a.gate = finish - a.gate < 530 ? finish : a.gate + 430
    a.target = a.e.sample(a.gate)
    a.segment = gateSegment(a.e, from, a.gate)
    a.width = a.e.sections.find((s) => a.gate <= s.at + s.r.len).r.w
  }
  end() {
    const a = this.activity,
      e = a.e
    if (e.id === 'duel' && !a.first) {
      a.lead = legTimes(a)
      this.finish()
      return
    }
    const battle = e.mountain ? mountainResult(a) : null
    const high = e.id === 'north' || e.id === 'tandem',
      val = battle ? battle.val : high ? a.best : +a.elapsed.toFixed(2)
    const rank = 1 + a.rivals.filter((r) => r.finished !== null && r.finished < a.elapsed).length
    const won = battle ? battle.won : e.rivals ? rank === 1 : high ? val >= e.par : val <= e.par,
      old = this.p.records[e.id]
    const record = !old || (high ? old.value < val : old.value > val)
    if (record)
      this.p.records[e.id] = {
        value: val,
        unit: e.id === 'tandem' ? 'pts' : high ? 'km/h' : 's',
        ...(a.tape ? { ghost: a.tape } : {}),
        won: won || !!old?.won,
        type: this.p.car,
      }
    if (won) {
      this.p.records[e.id].won = true
      this.p.wins++
    }
    const pay = won ? e.pay : Math.round(e.pay * 0.48)
    const rp = won ? 380 : 175
    this.p.money += pay
    this.p.rep += rp
    if (battle) {
      this.summary = { ...battle, e, record, pay, rp }
      this.finish()
      return
    }
    // Finish any trailing cars on a copy of their current physics state.
    const standings = a.rivals.map((r) => ({
      name: r.name,
      index: r.index,
      type: r.type,
      time: r.finishTime,
    }))
    standings.sort((a, b) => a.time - b.time)
    standings.splice(rank - 1, 0, { name: 'You', index: 'player', type: this.p.car, time: val })
    this.summary = { won, record, val, e, pay, rp, rank, standings }
    this.finish()
  }
  finish() {
    const race = this.activity?.e.rivals ? this.activity : null
    this.activity = null
    this.clearDrift()
    this.ttl = 0
    this.fx.play('finish')
    this.save()
    const c = this.c
    this.stopping = { elapsed: 0, vx: c.vx, vy: c.vy, rpm: c.rpm, race }
    if (c.speed < 1) this.brakeToStop(1)
  }
  brakeToStop(dt) {
    const c = this.c,
      stop = this.stopping
    if (finishBrake(c, stop, dt, [this.stationary, this.parked, this.traffic])) {
      Object.assign(c, newCar(this.p.garage[this.p.car], c))
      this.stopping = null
      this.resetConvoy()
      if (stop.race?.lead) {
        this.stageRace(mountainEvent('duel', stop.race.e.tier, true), stop.race.lead)
        this.fx.play('checkpoint')
      } else this.mode = 'results'
    }
  }
  clearDrift() {
    this.spinTime = 0
    this.combo = 0
    this.link = 0
    this.slide = 0
    this.side = 0
    this.mult = 1
  }
  bank() {
    const value = Math.floor(this.combo)
    if (value >= 15) {
      this.p.bestDrift = Math.max(this.p.bestDrift, value)
      const sprint = this.activity?.e.wager
      if (!sprint) {
        this.p.rep += Math.floor(value / 14)
        this.p.money += value * 6
      }
      this.notice('Drift  +' + value + ' pts' + (sprint ? '' : '    ' + yen(value * 6)), 1.7)
      this.fx.play('checkpoint')
    }
    this.clearDrift()
  }
  // Each car leaves marks from its own rear tires. Only the player scores.
  tireEffects(c) {
    if (!c.skid || this.t - (c.lastMark ?? -1) < 0.02 || dist(c, this.hero) > 2300) return
    c.lastMark = this.t
    for (const d of [-1, 1]) {
      const x = c.x - sin(c.a) * 30 + cos(c.a) * d * 18
      const y = c.y + cos(c.a) * 30 + sin(c.a) * d * 18
      this.skids.push({ x, y, a: Math.atan2(c.vx, -c.vy), t: this.t })
      if (Math.random() < 0.68) this.smoke.push({ x, y, t: this.t, size: 6 + Math.random() * 14 })
    }
  }
  raceDrivers(race, elapsed, dt) {
    updateRivals(race.rivals, race.e, elapsed, dt, this.p.driftAssist)
    for (const car of race.rivals) this.tireEffects(car)
  }
  scoring(dt) {
    const c = this.c,
      deg = abs((c.slip * 180) / PI),
      side = Math.sign(c.slip)
    // Slip alone folds back toward zero past 90 degrees. Freeze scoring
    // while sideways or backwards and allow a brief catch before forfeiting.
    const forward = c.vx * sin(c.a) - c.vy * cos(c.a)
    const spinning = c.speed > 18 && (deg > 83 || forward < -0.7)
    this.spinTime = spinning ? this.spinTime + dt : 0
    if (spinning || c.gear < 0) {
      if (this.spinTime >= 0.16 || c.gear < 0) {
        if (this.combo > 50) this.notice('Spin • Chain lost', 1)
        this.clearDrift()
      }
    } else if (deg > 8 && c.speed > 22 && this.impact <= 0) {
      if (this.side && this.side !== side && this.combo > 40) this.mult = Math.min(5, this.mult + 0.5)
      this.side = side
      this.link = 1.8
      this.slide += dt
      this.combo += dt * deg * Math.min(c.speed, 128) * 0.115 * this.mult
    } else if (this.link > 0) {
      this.link -= dt
      if (this.link <= 0) this.bank()
    }
    this.tireEffects(c)
    this.p.distance += (dt * c.speed) / 3.6
    this.p.topSpeed = Math.max(this.p.topSpeed, this.speed)
    // Wagered runs settle solely on the result, including long detours.
    if (this.activity?.e.wager) return
    this.points += (dt * c.speed) / 3.6
    if (this.points >= 250) {
      this.points -= 250
      this.p.money += 3000
      this.p.rep += 30
      if (!this.activity && this.ttl <= 0) this.notice('250 m cruise   +¥3,000', 1.45)
    }
  }
  walk(dt, k) {
    const f = this.driver,
      d = Math.hypot(k.h, k.v),
      s = (k.shift ? 219 : 105) * Math.min(1, d)
    f.walk = d ? f.walk + dt * s * 0.075 : 0
    if (!d) return
    f.a = Math.atan2(k.h, k.v)
    const valid = (x, y) =>
      !blocked(x, y, 10) &&
      ![this.c, ...this.stationary, ...this.parked].some(
        (c) =>
          !(this.convoy && c === friends[this.friend].car) &&
          Math.abs((x - c.x) * cos(c.a) + (y - c.y) * sin(c.a)) < 31 &&
          Math.abs((x - c.x) * sin(c.a) - (y - c.y) * cos(c.a)) < 50,
      )
    const x = f.x + (k.h * s * dt) / d,
      y = f.y - (k.v * s * dt) / d
    if (valid(x, f.y)) f.x = x
    if (valid(f.x, y)) f.y = y
  }
  collision() {
    if (this.impact > 0) return
    if (this.combo > 50) this.notice('Contact • Chain lost', 1.1)
    this.clearDrift()
    if (this.activity?.e.id === 'delivery') {
      this.activity.condition = Math.max(0, this.activity.condition - 20)
      this.notice('Tofu damaged · ' + this.activity.condition + '% intact', 1.3)
    }
    this.impact = 0.56
    this.flash = 0.19
    this.fx.play('crash')
  }
  actors(dt) {
    const c = this.c
    // Head-to-head events run on closed roads with non-contact rivals.
    if (this.activity?.e.rivals) return
    updateTraffic(this.traffic, this.hero, dt, this.p.driftAssist)
    for (const car of this.roamers) this.tireEffects(car)
    if (this.foot) {
      if (this.friend !== null) updateConvoy(this, dt)
      return
    }
    for (const o of [...this.stationary, ...this.parked, ...this.traffic]) {
      if (this.convoy && o === friends[this.friend].car) continue
      if (abs(c.x - o.x) > 96 || abs(c.y - o.y) > 96) continue
      let closest = 100,
        dx = 0,
        dy = 0
      for (let a of [-22, 0, 22])
        for (let b of [-22, 0, 22]) {
          const x = c.x + sin(c.a) * a - o.x - sin(o.a) * b,
            y = c.y - cos(c.a) * a - o.y + cos(o.a) * b
          const d = hypot(x, y)
          if (d < closest) {
            dx = x
            dy = y
            closest = d
          }
        }
      if (closest < 45 && closest > 0.001) {
        dx /= closest
        dy /= closest
        const hit = c.vx * dx + c.vy * dy
        if (hit < -1.8) this.collision()
        if (hit < 0) {
          c.vx -= dx * hit * 1.18
          c.vy -= dy * hit * 1.18
        }
        const x = c.x + dx * (45 - closest),
          y = c.y + dy * (45 - closest)
        if (!touches(x, y, c.a)) {
          c.x = x
          c.y = y
        }
      }
    }
    if (this.friend !== null) {
      updateConvoy(this, dt)
      if (this.convoy) this.tireEffects(this.convoy)
    }
  }
  tick(dt, k = blank) {
    if (this.mode) return
    this.t += dt
    while (this.skids.length && this.t - this.skids[0].t > 10) this.skids.shift()
    while (this.smoke.length && this.t - this.smoke[0].t > 0.8) this.smoke.shift()
    if (!this.started) return
    this.now = (this.now + dt * 1.2) % 1440
    if (this.period !== this.lastPeriod || this.t >= this.checkTrafficAt) this.refreshSocial()
    if (this.stopping) {
      const { race, elapsed } = this.stopping
      if (race) this.raceDrivers(race, race.elapsed + elapsed + dt, dt)
      else updateTraffic(this.traffic, this.c, dt, this.p.driftAssist)
      this.brakeToStop(dt)
      return
    }
    this.saveIn -= dt
    if (this.saveIn < 0) {
      this.save()
      this.saveIn = 6
    }
    for (const key of ['impact', 'ttl', 'flash', 'emote']) this[key] = Math.max(0, this[key] - dt)
    const a = this.activity,
      c = this.c
    if (a?.count > 0) {
      a.count -= dt
      if (a.count <= 0) this.fx.play('checkpoint')
      return
    }
    const beforeX = c.x,
      beforeY = c.y
    if (this.foot) this.walk(dt, k)
    else {
      const hit = drive(c, k, dt, this.p.driftAssist, this.p.manual)
      if (hit > 2.4) this.collision()
      this.scoring(dt)
    }
    this.actors(dt)
    if (a) {
      a.elapsed += dt
      if (a.open) this.advanceOpenRun(a, dt)
      else {
        a.best = Math.max(a.best, this.speed)
        a.along = progressOn(a.segment, c)
        if (a.e.rivals) {
          this.raceDrivers(a, a.elapsed, dt)
          a.rank = 1 + a.rivals.filter((r) => r.finished !== null || r.along > a.along + 0.1).length
        }
        if (a.e.mountain) updateMountain(a, c, dt)
        if (crossesGate(a, beforeX, beforeY, c)) {
          if (a.tape) split(a, c)
          if (a.gate >= a.e.len - 155) this.end()
          else this.advanceGate()
        }
      }
    }
    if (this.waypoint) {
      this.ret -= dt
      const target = this.waypoint
      const arrived = ['meet', 'race', 'style', 'home', 'dealer', 'tofu'].includes(target.kind)
        ? this.nearby(target.id)
        : dist(this.hero, target) < 126
      if (arrived) {
        this.setRoute(null)
        if (this.toast.startsWith('Waypoint set')) this.ttl = 0
      } else if (this.ret <= 0) this.setRoute(this.waypoint)
    }
  }
  audio(k) {
    const c = this.c
    this.fx.update({
      speed: c.speed,
      driving: !this.foot && this.started,
      walking: this.foot && !!(k.h || k.v),
      sprinting: k.shift,
      skid: !this.foot && c.skid,
      throttle: c.throttle || 0,
      rpm: c.rpm,
      gear: c.gear,
      type: c.type,
      turbo: c.factoryTurbo ? 1 : c.turbo,
      redline: c.redline,
      paused: !!this.mode,
    })
  }
}
