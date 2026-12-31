import { battles, isBattle } from './touge.js'
import { controls, actions, assign, label } from './controls.js'
import { progress, carLevel, partLevel } from './progression.js'
import { meetHours } from './social.js'
import { orders, travelDistance, directions as roadPath, sprintWagers, canWager } from './open-road.js'
import { homes, places, events, U, friends, dist, nearest, district, route } from './city.js'
import { drawMap, hitPlace, placeIcon } from './map.js'
import { drawPerson, drawPortrait, options } from './people.js'
import { ground } from './scenery.js'
import { drawCar, drawProfile, drawRim } from './sprites.js'
import {
  parts,
  partOffer,
  paintPrice,
  wheels,
  wheelOffer,
  finishes,
  lights,
  catalog,
  paints,
  model,
  spec,
  stock,
  torqueCurve,
  ownedStage,
  topSpeed,
} from './drive.js'
import { yen, formatTime, thresholds, eventFor, place, result } from './game.js'
import { el, guidance } from './hud.js'
const act = (id, label, cls = 'btn', extra = '') =>
  '<button class="' + cls + '" data-a="' + id + '" ' + extra + '>' + label + '</button>'
const stakeText = (wager, sign = '') => sign + yen(wager.money) + ' · ' + sign + wager.rep + ' RP'
const winCount = (n) => n + (n === 1 ? ' win' : ' wins')
const selected = (name, yes) => name + (yes ? ' selected' : '')
const row = (a, b) => '<div class="row"><span>' + a + '</span><b>' + b + '</b></div>'
const tag = (s) => '<span class="pill">' + s + '</span>'
const stat = (a, n, d) =>
  '<div class="stat">' +
  a +
  '<div class="bar"><b style="width:' +
  Math.min(100, (n / d) * 100) +
  '%"></b></div></div>'
const face = (id, n) =>
  '<canvas class="face" width="64" height="64" data-face="' + n + '" id="' + id + '"></canvas>'
const preview = (q, cls = 'model') =>
  '<canvas class="' + cls + '" width="400" height="160" data-model="' + q + '"></canvas>'
const feedback = '<div id="feedback" role="status"></div>'
const art = (look) =>
  '<div class="stage look"><canvas width="64" height="64" id="face"></canvas><canvas id="body" width="64" height="64"></canvas></div>'
const holding = (g, key) => g.p.garage[key] || stock(key)
const labels = {
  skin: 'Skin',
  hair: 'Hair',
  dye: 'Hair color',
  top: 'Outfit',
  pants: 'Bottoms',
  shoes: 'Shoes',
  head: 'Headwear',
  face: 'Eyewear',
  bag: 'Bags',
}
const tabNames = {
  map: 'Map',
  meet: 'Meets',
  friends: 'Friends',
  pause: 'Menu',
}
const buildingMenus = {
  tofu: 'Delivery counter',
  home: 'Residence',
  collection: 'Home garage',
  garage: 'Workshop',
  dealer: 'Dealership',
  style: 'Clothing store',
}
const workshopPages = { tune: 'Upgrade', ecu: 'ECU', body: 'Body', wheels: 'Wheels', paint: 'Paint' }
const venues = places.filter((p) => p.kind === 'meet')
const members = (venue) => friends.map((f, i) => i).filter((i) => friends[i].home === venue.id)
const distanceTo = (g, q) => Math.round(dist(g.hero, q) / U) + ' m'
function drawVenue(canvas, venue, g) {
  // Use the actual parking area, cars and driver positions as a landmark.
  const ctx = canvas.getContext('2d')
  const x = venue.x - 440,
    y = venue.y - (venue.id === 'tea' ? 140 : 160)
  ctx.translate(-x, -y)
  ground(ctx, x, y, canvas.width, canvas.height)
  for (const car of g.stationary) if (dist(car, venue) < 510) drawCar(ctx, car, 0)
  for (const i of members(venue)) if (g.attending(i)) drawPerson(ctx, friends[i], 0)
}
// Reuse the actual lots in the property listings.
const photo = (id) =>
  '<canvas class="lot-photo" width="850" height="506" data-lot="' +
  id +
  '" aria-label="' +
  place(id).name +
  '"></canvas>'
function drawLot(canvas, g) {
  const id = canvas.dataset.lot
  const [x, y] = {
    tofu: [-1755, 470],
    apartment: [-839, 454],
    house: [-105, 1448],
  }[id]
  const ctx = canvas.getContext('2d')
  ctx.translate(-x, -y)
  ground(ctx, x, y, canvas.width, canvas.height)
  for (const car of g.stationary)
    if (car.x > x && car.x < x + canvas.width && car.y > y && car.y < y + canvas.height)
      drawCar(ctx, car, 0)
  if (id === g.p.home) {
    for (const car of g.parked) drawCar(ctx, car, 0)
    drawCar(ctx, { ...g.c, ...homes[id].slots[0] }, 0)
  }
}
const spaceCount = (g) => Math.min(g.carCount, g.capacity) + ' / ' + g.capacity + ' parked'
const directions = (g, id) =>
  g.nearby(id)
    ? act('resume', 'Slow to a stop to enter')
    : act('nav:' + id, 'Set waypoint · ' + distanceTo(g, place(id)))
const view = { x: 940, y: -410, w: 750, h: 680, scale: 0.047 }
const drawFace = (e, look, body = false) => {
  const c = e.getContext('2d')
  c.clearRect(0, 0, 64, 64)
  c.imageSmoothingEnabled = false
  if (body) drawPerson(c, { x: 32, y: 32, walk: 0, a: Math.PI, look }, 0)
  else drawPortrait(c, look)
}
const presets = {
  Touge: { band: -4, limit: -3 },
  Balanced: { band: 0, limit: 0 },
  Express: { band: 4, limit: 4 },
}
function ecuPanel(car, next) {
  const presetsUI = Object.entries(presets)
    .map(([label, p]) =>
      act('preset:' + label, label, selected('tab', next.band === p.band && next.limit === p.limit)),
    )
    .join('')
  const adjust = (id, title, left, right) => {
    const value = next[id]
    const step = (delta, label) =>
      act(
        'step:' + id + ':' + delta,
        label,
        'tab',
        'aria-label="' +
          (delta < 0 ? 'Decrease ' : 'Increase ') +
          title +
          '"' +
          (value * delta >= 5 ? ' disabled' : ''),
      )
    return (
      '<div class="knob"><div class="line"><b>' +
      title +
      '</b><strong>' +
      (value > 0 ? '+' : '') +
      value +
      '</strong></div>' +
      '<div class="line">' +
      step(-1, '−') +
      '<div class="track"><i style="left:' +
      (value + 5) * 10 +
      '%"></i></div>' +
      step(1, '+') +
      '</div>' +
      '<div class="line"><small>' +
      left +
      '</small><small>' +
      right +
      '</small></div></div>'
    )
  }
  const points = (c) =>
    Array.from(
      { length: 61 },
      (_, i) => i * 6 + ',' + (110 - (torqueCurve(c, i / 60) - 0.5) * 140).toFixed(2),
    ).join(' ')
  const curve =
    '<div class="curve"><div class="line"><h3>Torque curve</h3><span>Balanced</span></div>' +
    '<svg viewBox="0 0 360 110" role="img" aria-label="Relative engine torque by RPM">' +
    '<polyline class="baseline" points="' +
    points({ ...car, band: 0 }) +
    '"/>' +
    '<polyline points="' +
    points(next) +
    '"/></svg><div class="line"><small>Low RPM</small><small>' +
    car.redline +
    ' RPM</small></div></div>'
  if (!car.ecu)
    return (
      '<div class="col">' +
      curve +
      '<h2>Standalone ECU</h2><p>Buy once for this car. Retune for free at Kaze Motors. Shift torque down the rev range for hairpins, or trade launch speed for a longer top gear.</p></div>'
    )
  const changed = next.band !== car.band || next.limit !== car.limit
  return (
    '<div class="col ecu">' +
    curve +
    '<div class="tabs">' +
    presetsUI +
    '</div>' +
    adjust('band', 'Powerband', 'Low RPM torque', 'High RPM power') +
    adjust('limit', 'Speed bias', 'Faster launch', 'Higher top speed') +
    act('applyMap', changed ? 'Save ECU map · Free' : 'Map saved', 'btn', changed ? '' : 'disabled') +
    '</div>'
  )
}

export class Menu {
  constructor(g, hud, scene) {
    this.g = g
    this.hud = hud
    this.scene = scene
    this.category = 'hair'
    this.garagePage = 'tune'
    this.chosen = g.p.car
    this.paint = g.c.color
    this.loc = places[0]
    this.visitor = 0
    this.flash = ''
    this.mapPoint = null
  }
  close() {
    this.capture = null
    this.confirmRestart = false
    this.disconnected = false
    this.g.mode = ''
    this.site = null
    el('overlay').hidden = true
    this.g.save()
    this.hud.draw()
    this.g.audio({})
    this.flash = ''
  }
  buildingFor(kind, id) {
    if (!buildingMenus[kind]) return null
    if (kind === 'collection') return place(this.g.p.home)
    if (kind === 'home') return place(homes[id] ? id : this.g.p.home)
    return place(kind)
  }
  open(kind, id) {
    const g = this.g
    this.capture = null
    this.confirmRestart = false
    if (kind === 'resume') {
      this.close()
      return
    }
    if (g.stopping) return
    if (g.activity && !['pause', 'map', 'settings'].includes(kind)) {
      g.notice('Finish the run or end it in Menu')
      return
    }
    const site = this.buildingFor(kind, id)
    if (kind === 'sprint') {
      const i = Number(id)
      if (!g.canSprint(i)) return
      this.opponent = i
      this.stake = 0
      this.mapPoint = null
      this.loc = ['port', 'summit', 'tea'].map(place).find((q) => dist(q, g.c) >= 90 * U)
    }
    if (
      site &&
      !(site.id === 'garage' ? g.atGarage : site.id === 'tofu' ? g.atTofu : g.atShop(site.id))
    ) {
      g.notice(
        g.nearby(site.id) ? 'Park at ' + site.name + ' to enter' : 'Visit ' + site.name + ' first',
      )
      return
    }
    this.site = site
    this.tradeIn = null
    if (kind === 'style') this.tryOn = null
    if (kind === 'dealer') this.chosen = catalog.find((m) => !g.p.garage[m.type])?.type || g.p.car
    if (kind === 'collection') this.chosen = g.p.car
    if (kind === 'garage') {
      this.chosen = g.p.car
      this.paint = g.c.color
      this.garagePage = 'tune'
      this.stage = undefined
      this.partId = null
    }
    if (kind === 'map') {
      this.loc =
        (g.activity?.open && g.activity.target) ||
        place(id) ||
        place(g.waypoint?.id) ||
        place(g.activity?.e.mountain ? 'drift' : g.activity?.e.id) ||
        g.tip ||
        places[0]
      this.battle = g.activity?.e.mountain
        ? g.activity.e.id
        : this.loc?.id === 'drift' && !g.activity
          ? g.battleChoice
          : null
      this.mapPoint = !id && g.waypoint && !g.waypoint.id ? g.waypoint : null
    }
    if (kind === 'meet') {
      const nearest = [...venues].sort((a, b) => dist(g.hero, a) - dist(g.hero, b))[0]
      this.venue = venues.find((q) => q.id === id || q.id === friends[id]?.home) || nearest
      this.visitor = typeof id === 'number' ? id : null
    }
    if (kind === 'friends') {
      const known = friends.findIndex((f) => g.p.friends.includes(f.name))
      this.visitor = g.p.friends.includes(friends[id]?.name) ? Number(id) : (g.friend ?? known)
    }
    this.flash = ''
    g.mode = kind
    g.save()
    g.audio({})
    el('overlay').hidden = false
    this.render(false, id !== undefined)
    if (kind === 'home' && id === 'house' && innerWidth <= 760)
      el('house-offer')?.scrollIntoView({ block: 'start' })
  }
  render(keep = false, showDetail = false) {
    const page = el('page'),
      g = this.g,
      mode = g.mode
    if (!mode) return
    const top = page.scrollTop
    const header =
      mode === 'sprint'
        ? '<div class="building-label">1 vs 1 <span>/</span> Sprint wager</div>'
        : this.site
          ? '<div class="building-label"><canvas id="site-icon" width="64" height="64" aria-hidden="true"></canvas>' +
            district(this.site.x, this.site.y) +
            '<span>/</span>' +
            buildingMenus[mode] +
            '</div>'
          : Object.entries(tabNames)
              .filter(([id]) => !g.activity || ['map', 'pause'].includes(id))
              .map(([id, n]) =>
                act(id, n, mode === id || (id === 'pause' && mode === 'settings') ? 'active' : ''),
              )
              .join('')
    el('tabs').innerHTML =
      header +
      '<span id="balance">' +
      yen(g.p.money) +
      '</span>' +
      act('resume', '×', 'close', 'aria-label="Return to game"')
    el('panel').setAttribute(
      'aria-label',
      mode === 'sprint'
        ? 'Choose sprint destination and wager'
        : this.site
          ? this.site.name + ' · ' + buildingMenus[mode]
          : 'Club menu',
    )
    if (this.site) placeIcon(el('site-icon').getContext('2d'), this.site, { x: 32, y: 32 }, 2.6, false)
    page.innerHTML = this[mode]()
    page.scrollTop = keep ? top : 0
    const money = el('feedback')
    if (money) money.textContent = this.flash
    for (const cv of page.querySelectorAll('[data-model]')) {
      const ctx = cv.getContext('2d')
      ctx.translate(200, 80)
      ctx.scale(2, 2)
      const data = mode === 'friends' ? friends[this.visitor].car : holding(g, cv.dataset.model)
      drawProfile(ctx, cv.className === 'model' && mode === 'garage' ? this.displayBuild : data)
    }
    for (const cv of page.querySelectorAll('[data-rim]'))
      drawRim(cv.getContext('2d'), this.displayBuild, +cv.dataset.rim)
    for (const cv of page.querySelectorAll('[data-face]'))
      drawFace(cv, cv.dataset.face === 'player' ? g.p.look : friends[cv.dataset.face].look)
    for (const cv of page.querySelectorAll('[data-lot]')) drawLot(cv, g)
    if (mode === 'meet') drawVenue(el('venue-shot'), this.venue, g)
    if (showDetail && innerWidth <= 760) el('social-detail')?.scrollIntoView({ block: 'start' })
    if (mode === 'map' || mode === 'sprint') this.plot()
    if (mode === 'style') {
      const p = { ...g.p.look, [this.category]: this.tryOn ?? g.p.look[this.category] }
      drawFace(el('face'), p)
      drawFace(el('body'), p, true)
      page
        .querySelectorAll('[data-item]')
        .forEach((cv) =>
          drawFace(
            cv,
            { ...g.p.look, [this.category]: Number(cv.dataset.item) },
            ['pants', 'shoes', 'top', 'bag'].includes(this.category),
          ),
        )
    }
    if (mode === 'pause') {
      drawFace(el('face'), g.p.look)
      drawFace(el('body'), g.p.look, true)
    }
  }
  home() {
    const g = this.g,
      id = g.p.home,
      property = homes[id],
      owned = id === 'house',
      cost = homes.house.price
    if (owned && this.site?.id === 'apartment') {
      return (
        '<div class="col"><h1>Sakura Flats</h1><p>You moved to Shimizu House. Your cars are parked there.</p>' +
        photo('apartment') +
        act('nav:house', 'Route to my garage') +
        '</div>'
      )
    }
    const parking = property.slots
      .map((spot, i) => {
        const type = i === 0 ? g.p.car : g.parked[i - 1]?.type
        const data = type && model(type)
        return (
          '<div class="slot parking">' +
          (type ? preview(type, 'mini') : '<div class="empty-space">P</div>') +
          '<span>' +
          spot.label +
          '<small>' +
          (data ? data.make + ' ' + data.code : 'Available') +
          '</small></span>' +
          (i === 0 ? '<strong class="owned">Active</strong>' : '') +
          '</div>'
        )
      })
      .join('')
    const overflow = g.carCount - g.capacity
    const upgrade =
      '<div class="col" id="house-offer"><div class="line"><h3>House for sale</h3>' +
      tag(yen(cost)) +
      '</div><h2>Shimizu House</h2>' +
      photo('house') +
      '<p>Move to a small house in Shimizu. Park three cars in the garage, driveway and street space.</p>' +
      (!g.atShop('house')
        ? directions(g, 'house')
        : g.p.money < cost
          ? '<p class="tune-note">Save another ' + yen(cost - g.p.money) + ' to move in.</p>'
          : act('buyHouse', 'Buy house · ' + yen(cost))) +
      '<div class="wallet">Wallet &nbsp; ' +
      yen(g.p.money) +
      '</div></div>'
    return (
      '<div class="split compact"><div class="col"><div class="line"><h3>My home</h3>' +
      tag(property.district) +
      '</div>' +
      '<h1>' +
      place(id).name +
      '</h1>' +
      photo(id) +
      (!g.nearby(id) ? act('nav:' + id, 'Route home · ' + distanceTo(g, place(id)), 'btn minor') : '') +
      feedback +
      (owned ? '' : '<div class="line"><h3>' + property.name + '</h3>' + tag(spaceCount(g)) + '</div>') +
      (owned
        ? '</div><div class="col"><div class="line"><h2>Parking</h2>' + tag(spaceCount(g)) + '</div>'
        : '') +
      '<div class="list">' +
      parking +
      '</div>' +
      (overflow > 0
        ? '<p>' + overflow + ' in storage from your previous save. Open your garage to select them.</p>'
        : '') +
      (g.atShop(id) ? act('collection', 'Open my garage') : '') +
      (owned ? act('nav:dealer', 'Route to Hikari Auto', 'btn minor') : '') +
      '</div>' +
      (owned ? '' : upgrade) +
      '</div>'
    )
  }
  dealer() {
    return this.vehiclePanel('dealer')
  }
  collection() {
    return this.vehiclePanel('collection')
  }
  garage() {
    return this.vehiclePanel('garage')
  }
  dealerActions(car) {
    const g = this.g
    const quote = g.carOffer(car.type)
    if (!quote) return act('nav:' + g.p.home, 'Route to my garage', 'btn minor')
    if (g.level < carLevel(car.type))
      return (
        '<p class="tune-note">Unlocks at level ' +
        carLevel(car.type) +
        ' · You’re level ' +
        g.level +
        '</p>'
      )
    const { trade, credit, cost } = quote
    const price = cost < 0 ? 'Receive ' + yen(-cost) : yen(cost)
    const short = cost > g.p.money
    if (!trade)
      return short
        ? '<p>Need ' + yen(cost - g.p.money) + ' more</p>'
        : act('buy', 'Buy & drive · ' + price)
    if (this.tradeIn === trade.type) {
      return (
        '<div class="trade-confirm"><h3>Trade ' +
        trade.code +
        ' for ' +
        car.code +
        '?</h3><p>Your ' +
        trade.name +
        ' and its upgrades will be sold. You get ' +
        yen(credit) +
        ' in credit.</p></div>' +
        '<div class="actionsRow">' +
        act('cancelTrade', 'Cancel', 'btn minor') +
        act('confirmTrade', 'Confirm · ' + price) +
        '</div>'
      )
    }
    return (
      '<p>Parking full · ' +
      trade.code +
      ' trade-in value ' +
      yen(credit) +
      '</p>' +
      (short
        ? '<p>Need ' + yen(cost - g.p.money) + ' more with trade-in</p>'
        : act('trade', 'Review trade · ' + price)) +
      (g.p.home === 'apartment'
        ? act('nav:house', 'Route to Shimizu House · 3 spaces', 'btn minor')
        : '')
    )
  }
  vehiclePanel(mode) {
    const dealer = mode === 'dealer'
    const g = this.g,
      type = this.chosen,
      active = g.p.car === type
    const build = holding(g, type),
      car = spec(build),
      page = mode === 'garage' ? this.garagePage : 'collection'
    const body = page === 'body',
      tuning = page === 'tune' || body
    const ecu = page === 'ecu'
    const part = ecu && !car.ecu ? 'ecu' : tuning && this.partId
    const offer =
      page === 'wheels' ? wheelOffer(build, this.fit) : part && partOffer(build, part, this.stage)
    const canRefit = part && !body && part !== 'ecu' && ownedStage(build, part) > 0
    this.displayBuild = offer
      ? offer.next
      : page === 'paint'
        ? { ...build, color: this.paint }
        : ecu
          ? { ...build, ...this.ecuMap }
          : build
    const c = spec(this.displayBuild)
    const changed = ['wheel', 'wheelSize', 'rim', 'neon'].some((id) => c[id] !== car[id])
    const tabs = Object.entries(workshopPages)
      .map(([k, title]) => act('garagePage:' + k, title, selected('tab', k === page)))
      .join('')
    let list = '',
      buy = '',
      counter = spaceCount(g)
    if (page === 'collection') {
      list = catalog
        .filter((b) => dealer || g.p.garage[b.type])
        .map((b) =>
          act(
            'inspect:' + b.type,
            preview(b.type, 'mini') +
              '<span>' +
              b.make +
              ' ' +
              b.code +
              '<br><small>' +
              b.name +
              '</small></span>' +
              (g.p.garage[b.type]
                ? '<strong class="owned">' + (b.type === g.p.car ? 'Driving' : 'Owned') + '</strong>'
                : '<strong>' +
                  (g.level < carLevel(b.type) ? 'Lv ' + carLevel(b.type) + ' · ' : '') +
                  yen(b.price) +
                  '</strong>'),
            selected('slot', b.type === type),
          ),
        )
        .join('')
      buy = dealer
        ? this.dealerActions(c)
        : active
          ? act('resume', 'Back to the road', 'btn minor')
          : act('drive', 'Drive this car')
    } else if (page === 'wheels') {
      counter = build.wheels.length + ' / 6 sets'
      const swatches = (id, colors) =>
        '<div class="swatches">' +
        colors
          .map((color, i) =>
            act(
              id + ':' + i,
              '',
              selected('swatch', this.fit[id] === color),
              'aria-label="' + id + ' ' + (i + 1) + '" style="background:' + color + '"',
            ),
          )
          .join('') +
        '</div>'
      list =
        '<div class="wheel-grid">' +
        wheels
          .map(([name, price], id) =>
            act(
              'wheel:' + id,
              '<canvas width="48" height="48" data-rim="' +
                id +
                '"></canvas><span>' +
                name +
                '<small>' +
                (!price || build.wheels.includes(id) ? 'Owned' : yen(price)) +
                '</small></span>',
              selected('slot', c.wheel === id),
            ),
          )
          .join('') +
        '</div>' +
        (c.wheel
          ? '<h3>Diameter</h3><div class="tabs">' +
            [14, 15, 16, 17, 18]
              .map((n) => act('size:' + n, n + '″', selected('tab', c.wheelSize === n)))
              .join('') +
            '</div><h3>Wheel finish</h3>' +
            swatches('rim', finishes)
          : '<p>Select a custom set to change diameter and finish.</p>') +
        '<h3>Underglow</h3>' +
        (car.glow ? swatches('neon', lights) : act('garagePage:body', 'Fit underglow in Body', 'tab'))
      buy =
        '<p>Size and color changes are free. Tire diameter and grip stay the same.</p>' +
        act(
          'applyWheels',
          offer.cost ? 'Buy & fit · ' + yen(offer.cost) : changed ? 'Apply · Free' : 'Fitted',
          'btn',
          !changed || offer.cost > g.p.money ? 'disabled' : '',
        ) +
        (offer.cost > g.p.money ? '<p>' + yen(offer.cost - g.p.money) + ' short</p>' : '')
    } else if (ecu) {
      counter = car.ecu ? 'Standalone' : 'Factory ECU'
      list = ecuPanel(car, c)
      buy = car.ecu
        ? '<p>Save to apply these settings to this car.</p>'
        : act(
            'install:ecu',
            'Install ECU · ' + yen(offer.cost),
            'btn',
            g.p.money < offer.cost ? 'disabled' : '',
          )
      if (offer && g.p.money < offer.cost) buy += '<p>' + yen(offer.cost - g.p.money) + ' short</p>'
    } else if (tuning) {
      const entries = Object.entries(parts).filter(
        ([id, p]) =>
          p.body === body &&
          (id !== 'turbo' || !car.factoryTurbo) &&
          (id !== 'tofu' || car.type === 'hachi'),
      )
      const done = entries.reduce(
        (sum, [id]) => sum + ownedStage(build, id) + Number(build.stored.includes(id)),
        0,
      )
      const total = entries.reduce((sum, [, p]) => sum + p.prices.length, 0)
      counter = done + ' / ' + total + (body ? ' owned' : ' stages')
      list = entries
        .map(([id, p]) => {
          const quote = partOffer(build, id, body ? undefined : ownedStage(build, id) + 1)
          const stage = body
            ? ''
            : '<span class="stages" aria-label="' +
              car[id] +
              ' of ' +
              p.prices.length +
              ' stages">' +
              p.prices.map((_, i) => (i < car[id] ? '<i class="filled"></i>' : '<i></i>')).join('') +
              '</span>'
          const price =
            g.level < partLevel(id, quote)
              ? 'Lv ' + partLevel(id, quote) + ' · ' + yen(quote.cost)
              : !quote
                ? id === 'ecu'
                  ? 'Tune ECU'
                  : car[id] === p.prices.length
                    ? 'Maxed'
                    : 'Refit'
                : !quote.cost
                  ? car[id]
                    ? 'Fitted'
                    : 'Stored'
                  : yen(quote.cost)
          return act(
            id === 'ecu' && !quote ? 'garagePage:ecu' : 'part:' + id,
            '<span>' +
              p.name +
              stage +
              '<br><small>' +
              p.desc +
              '</small></span><strong class="' +
              (!quote?.cost ? 'owned' : quote.cost > g.p.money ? 'beyond' : '') +
              '">' +
              price +
              '</strong>',
            selected('slot part', id === part),
          )
        })
        .join('')
      if (offer) {
        const shortage = offer.cost - g.p.money
        const locked = g.level < partLevel(part, offer)
        const label =
          parts[part].name + (body || part === 'ecu' ? '' : c[part] ? ' · Stage ' + c[part] : ' · Stock')
        buy =
          '<div class="quote"><div class="line"><b>' +
          label +
          '</b><small>' +
          (shortage > 0
            ? yen(shortage) + ' short'
            : offer.cost
              ? 'After ' + yen(g.p.money - offer.cost)
              : 'Owned') +
          '</small></div>' +
          act(
            'install:' + part,
            locked
              ? 'Unlocks at level ' + partLevel(part, offer)
              : offer.action + ' · ' + (offer.cost ? yen(offer.cost) : 'Free'),
            'btn',
            locked || shortage > 0 ? 'disabled' : '',
          ) +
          '</div>'
      } else
        buy =
          '<p class="tune-note">' +
          (body
            ? 'Preview a part. Owned parts can be removed and refitted for free.'
            : done === total
              ? 'All performance upgrades owned.'
              : 'Select a part to preview the next stage.') +
          '</p>'
    } else {
      list =
        '<h3>Body color</h3><div class="swatches">' +
        paints
          .map((color, i) =>
            act(
              'swatch:' + i,
              '',
              selected('swatch', color === this.paint),
              'aria-label="Paint ' + (i + 1) + '" style="background:' + color + '"',
            ),
          )
          .join('') +
        '</div>' +
        act(
          'repaint',
          'Apply paint · ' + yen(paintPrice),
          'btn',
          this.paint === car.color ? 'disabled' : '',
        )
    }
    if (canRefit) {
      const owned = ownedStage(build, part)
      const stages = Array.from(
        { length: Math.min(parts[part].prices.length, owned + 1) + 1 },
        (_, level) =>
          act(
            'stage:' + level,
            level === 0 ? 'Stock' : (level > owned ? 'Buy ' : '') + 'S' + level,
            selected('tab', level === c[part]),
          ),
      ).join('')
      if (!offer)
        buy =
          '<p class="tune-note">' +
          parts[part].name +
          ' fitted. Choose any owned stage to refit for free.</p>'
      buy = '<div class="tabs stages-menu">' + stages + '</div>' + buy
    }
    const delta = (old, value, unit) => (old === value ? value + unit : old + ' → ' + value + unit)
    let stats
    if (part === 'steer') {
      const best = spec({ ...build, steer: parts.steer.prices.length })
      const degrees = (angle) => ((angle * 180) / Math.PI).toFixed(1)
      const rate = (rack) => Math.round((rack.rackRate * 180) / Math.PI)
      stats =
        stat(
          'Max lock · ' + delta(degrees(car.steeringLock), degrees(c.steeringLock), '°'),
          c.steeringLock,
          best.steeringLock,
        ) + stat('Base rate · ' + delta(rate(car), rate(c), '°/s'), c.rackRate, best.rackRate)
    } else {
      const speed = topSpeed(c)
      stats =
        stat('Power · ' + delta(car.hp, c.hp, ' hp'), c.hp, 410) +
        stat('Top speed · ' + delta(topSpeed(car), speed, ' km/h'), speed, 275)
    }
    const summary =
      (page === 'wheels' ? changed : offer) ||
      (ecu && (car.band !== c.band || car.limit !== c.limit)) ||
      (page === 'paint' && car.color !== c.color)
        ? '<div class="preview-tag">Preview</div>'
        : ''
    return (
      '<div class="split compact"><div class="col car-info"><div class="line"><h1>' +
      (dealer ? 'Hikari Auto' : page === 'collection' ? 'My garage' : 'Kaze Motors') +
      '</h1>' +
      tag(counter) +
      '</div>' +
      '<div class="stage">' +
      preview(type) +
      summary +
      '</div><h3>' +
      c.year +
      '  /  ' +
      c.make +
      '  /  ' +
      c.code +
      '  /  ' +
      (c.factoryTurbo ? 'Turbo' : c.turbo ? 'Turbo ' + c.turbo : 'NA') +
      '</h3><h2>' +
      c.name +
      '</h2><div class="line">' +
      tag(c.drive === 'FR' ? 'RWD' : c.drive === 'FF' ? 'FWD' : 'AWD') +
      '<span>' +
      delta(car.kg, c.kg, ' kg') +
      '</span><span>' +
      c.redline +
      ' RPM</span></div><div>' +
      stats +
      stat('Grip · ' + delta(100 + car.tires * 8, 100 + c.tires * 8, '%'), 100 + c.tires * 8, 124) +
      '</div>' +
      buy +
      '<div class="wallet"><span>Wallet &nbsp; ' +
      yen(g.p.money) +
      '</span>' +
      feedback +
      '</div></div>' +
      '<div class="col">' +
      (dealer
        ? '<div class="line"><h3>Showroom</h3>' + tag(catalog.length + ' models') + '</div>'
        : mode === 'collection'
          ? '<div class="line"><h3>' +
            place(g.p.home).name +
            '</h3>' +
            act('home:' + g.p.home, 'Back to home', 'tab') +
            '</div>'
          : '<div class="tabs garage-tabs">' + tabs + '</div>') +
      '<div class="list">' +
      list +
      '</div></div></div>'
    )
  }
  style() {
    const g = this.g,
      k = this.category,
      n = this.tryOn ?? g.p.look[k],
      info = g.garment(k, n)
    return (
      '<div class="split compact"><div class="col"><div class="line"><h1>Streetwear</h1>' +
      tag('Driver style') +
      '</div>' +
      art() +
      '<div class="line"><h2>' +
      options[k][n] +
      '</h2>' +
      tag(yen(g.p.money)) +
      '</div>' +
      (info.lock
        ? '<p>Unlock · ' + info.lock + '</p>'
        : act(
            'equip',
            n === g.p.look[k] ? 'Equipped' : info.owned ? 'Equip' : 'Buy & equip · ' + yen(info.price),
            'btn',
            n === g.p.look[k] ? 'disabled' : '',
          )) +
      feedback +
      '</div><div class="col"><div class="tabs">' +
      Object.keys(labels)
        .map((id) => act('category:' + id, labels[id], selected('tab', id === k)))
        .join('') +
      '</div><div class="itemGrid">' +
      options[k]
        .map((name, i) => {
          const it = g.garment(k, i)
          return act(
            'try:' + i,
            '<canvas data-item="' +
              i +
              '" width="64" height="64"></canvas>' +
              name +
              '<small>' +
              (g.p.look[k] === i ? 'Wearing' : it.lock ? 'Locked' : it.owned ? 'Owned' : yen(it.price)) +
              '</small>',
            selected('option', i === n),
          )
        })
        .join('') +
      '</div></div></div>'
    )
  }
  tofu() {
    const g = this.g
    const jobs = orders
      .map((o) => {
        const distance = Math.round(travelDistance(roadPath(place('tofu'), o.target)) / U)
        return act(
          'deliver:' + o.id,
          '<span>' +
            o.title +
            '<small>' +
            o.target.name +
            ' · ' +
            distance +
            ' m · ' +
            o.seconds +
            ' sec</small></span><strong>' +
            yen(o.pay) +
            ' ›</strong>',
          'slot order',
        )
      })
      .join('')
    return (
      '<div class="split compact"><div class="col"><div class="line"><h1>Fujiwara Tofu</h1>' +
      tag('Sakura Town') +
      '</div>' +
      photo('tofu') +
      '<div class="line"><h3 class="jp">藤原豆腐店</h3>' +
      tag(g.p.deliveries + ' delivered') +
      '</div>' +
      '<p>Pick up a fresh batch in any car. Drive into the gold circle at the customer’s destination to hand it over.</p></div>' +
      '<div class="col"><h2>Tofu deliveries</h2><p>Choose an order to start. A clean, on-time delivery earns the full fee. Impacts damage the tofu and late arrivals pay half.</p>' +
      '<div class="list">' +
      jobs +
      '</div><p class="tune-note">The AE86 shop livery is available under Body at Kaze Motors.</p>' +
      act('nav:garage', 'Route to Kaze Motors', 'btn minor') +
      '</div></div>'
    )
  }
  wagerPanel(length) {
    const g = this.g,
      p = g.p
    const offers = sprintWagers(length, g.tier)
    const choice = this.stake ?? 0
    const stake = offers[choice]
    const ready = canWager(p, stake)
    const cards = offers
      .map((offer, i) => {
        const disabled = !canWager(p, offer)
        const name = ['Low', 'Medium', 'High'][i]
        return act(
          'stake:' + i,
          '<span>' +
            name +
            '</span><strong>' +
            yen(offer.money) +
            '</strong><small>' +
            offer.rep +
            ' RP</small>',
          selected('tab', i === choice),
          'aria-pressed="' + (i === choice) + '"' + (disabled ? ' disabled' : ''),
        )
      })
      .join('')
    const hello =
      g.attending(this.opponent) &&
      g.nearby(friends[this.opponent].home) &&
      !p.friends.includes(friends[this.opponent].name)
    return (
      '<div class="wager-panel"><div class="line"><h3>Choose a wager</h3><span>' +
      stakeText(p) +
      ' available</span></div>' +
      '<div class="wager-cards">' +
      cards +
      '</div>' +
      (ready
        ? '<div class="wager-changes" aria-live="polite">' +
          row('Win', stakeText(stake, '+')) +
          row('Lose', stakeText(stake, '−')) +
          '</div>' +
          '<p>Both drivers put up the same stake. Quit or reload and you lose it.</p>' +
          act('launch', 'Bet & race · ' + stakeText(stake))
        : canWager(p, offers[0])
          ? '<p>Choose a lower wager for this route.</p>'
          : '<p>You need at least ' +
            stakeText(offers[0]) +
            '. Earn both on a free drive or meet a new driver.</p>' +
            (hello
              ? act('hello:' + this.opponent, 'Say hello · +¥5,000 · +110 RP', 'btn minor')
              : act('resume', 'Back to the road', 'btn minor'))) +
      '</div>'
    )
  }
  sprint() {
    const g = this.g,
      f = friends[this.opponent],
      q = this.mapPoint || this.loc
    const length = travelDistance(roadPath(g.c, q))
    const allowed = dist(g.c, q) >= 90 * U
    const candidates = places.filter((p) => dist(g.c, p) >= 90 * U)
    return (
      '<div class="map-col"><div class="col"><div class="map-surface"><canvas id="bigMap" width="1500" height="1360" aria-label="Choose a sprint destination"></canvas></div>' +
      '<p>Pick a pin or tap any road to set the finish. The gold line is a suggestion. Take any route.</p></div>' +
      '<div class="col" id="sprint-detail"><div class="line">' +
      face('opponent', this.opponent) +
      '<h2>1 vs 1 · ' +
      f.name +
      '</h2>' +
      tag(model(f.car.type).code) +
      '</div>' +
      '<h3>First to the gold circle</h3><h2>' +
      q.name +
      '</h2>' +
      (allowed
        ? row('Suggested route', Math.round(length / U) + ' m') + this.wagerPanel(length)
        : '<p>Pick a destination at least 90 m away.</p>') +
      '<h3>Destinations</h3><div class="list">' +
      candidates.map((p) => act('pin:' + p.id, p.name, selected('slot', q === p))).join('') +
      '</div></div></div>'
    )
  }
  openResults() {
    const { won, val, e, pay, rp, target, arrived, condition, rival } = this.g.summary
    const outcome = rival
      ? won
        ? 'Sprint won'
        : rival.name + ' wins'
      : won
        ? 'Tofu delivered'
        : 'Late delivery'
    return (
      '<div class="col receipt"><div class="line"><h3>' +
      e.name +
      '</h3>' +
      tag(target.name) +
      '</div><h1>' +
      outcome +
      '</h1>' +
      '<div class="stage">' +
      preview(this.g.p.car) +
      '</div>' +
      row('Your time', arrived ? formatTime(val) : 'Did not finish') +
      (rival
        ? row(rival.name, formatTime(rival.finishTime)) + row('Sprint wins', this.g.p.sprintsWon)
        : row('Target', formatTime(e.par)) +
          row('Tofu intact', condition + '%') +
          row('Deliveries completed', this.g.p.deliveries)) +
      (e.wager
        ? '<div class="wager-changes ' +
          (won ? 'won' : 'lost') +
          '">' +
          row(won ? 'Wager won' : 'Wager lost', stakeText(e.wager, won ? '+' : '−')) +
          '</div>' +
          row('Balance', stakeText(this.g.p)) +
          (canWager(this.g.p, e.wager)
            ? ''
            : '<p>You need ' + stakeText(e.wager) + ' for another round.</p>')
        : row('Payout', yen(pay) + ' · +' + rp + ' RP')) +
      '<div class="actionsRow">' +
      (e.wager
        ? act('rematch', 'Rematch', 'btn', canWager(this.g.p, e.wager) ? '' : 'disabled')
        : act('restart', 'Restart')) +
      act('resume', 'Free roam', 'btn minor') +
      '</div></div>'
    )
  }

  map() {
    const g = this.g,
      q = this.mapPoint || this.loc,
      e = g.challenge(q.id === 'drift' && this.battle ? this.battle : q.id),
      rec = g.p.records[e?.id]
    let actions = act('nav', 'Set waypoint · ' + distanceTo(g, q))
    if (g.activity) actions = act('resume', 'Return to run')
    else if (e && g.nearby(q.id)) {
      actions = g.canStart(e.id)
        ? e.mountain
          ? act('start:' + e.id, 'Start ' + e.name)
          : act('start', e.rivals ? 'Start race' : 'Start run')
        : act('resume', 'Get in your car to start')
    } else if (q.kind === 'meet' && g.nearby(q.id)) actions = act('meet:' + q.id, 'Open meet')
    else if (q.kind === 'tofu')
      actions = g.atTofu ? act('tofu', 'Pick up a delivery') : act('nav', 'Route to Fujiwara Tofu')
    else if (q.kind === 'garage')
      actions = g.atGarage ? act('garage', 'Open workshop') : act('nav', 'Route to Kaze Motors')
    else if (g.atShop(q.id) && ['style', 'dealer', 'home'].includes(q.kind)) {
      actions = act(
        q.kind + ':' + q.id,
        q.kind === 'dealer'
          ? 'Enter dealership'
          : q.kind === 'style'
            ? 'Enter Streetwear'
            : q.id === g.p.home
              ? 'My home'
              : 'View property',
      )
    } else if (['style', 'dealer', 'home'].includes(q.kind)) actions = directions(g, q.id)
    const blurb = e
      ? '<p>' +
        e.desc +
        '</p><div class="line">' +
        tag(
          e.id === 'duel'
            ? '2 × 900 m'
            : e.rivals && !e.mountain
              ? 'Finish first'
              : 'Goal ' + result(e.id, e.par),
        ) +
        tag('Tier ' + (e.tier + 1)) +
        tag(yen(e.pay)) +
        '</div><p>Best &nbsp; ' +
        result(e.id, rec?.value) +
        (rec?.won ? ' &nbsp; ✓' : '') +
        (e.id === 'descent' && rec?.ghost
          ? ' · Ghost ready'
          : e.rivals
            ? ' &nbsp; · &nbsp; Closed road, no contact'
            : '') +
        '</p>'
      : '<p>' +
        ({
          meet:
            q.kind === 'meet'
              ? meetHours[q.id].label +
                ' · ' +
                meetHours[q.id].hours +
                (g.meetOpen(q.id) ? ' · Meet in progress' : ' · Drivers out cruising')
              : '',
          tofu: 'Park by the tofu box to collect a timed delivery. Any car can take an order.',
          style: 'Visit the clothing store to change your look and buy accessories.',
          dealer: 'Hikari Auto dealership · Browse ten cars and trade in your current ride.',
          home:
            q.id === g.p.home
              ? 'Your home · Switch cars in your garage. ' + spaceCount(g) + '.'
              : q.id === 'house'
                ? 'Small house · Garage, driveway and street parking · ' + yen(homes.house.price)
                : 'Small apartment · One street parking space',
          garage: 'Park by the green wrench for upgrades, ECU tuning, bodywork and paint.',
        }[q.kind] || 'Custom route to the nearest roadway.') +
        '</p>'
    return (
      '<div class="map-col"><div class="col"><div class="map-surface"><canvas id="bigMap" width="1500" height="1360"></canvas></div><div class="line"><p>Pick a pin or set a custom waypoint.</p>' +
      (g.waypoint ? act('clear', 'Clear route', 'tab') : '') +
      '</div></div><div class="col"><h3>' +
      (e?.mountain ? 'Akane Pass · Red Leaf start' : e ? e.tag : q.kind || 'Waypoint') +
      '</h3><h2>' +
      (e?.name || q.name) +
      '</h2>' +
      blurb +
      actions +
      (g.activity ? '' : battleList(e?.id)) +
      '<h3 class="rival-title">Rival races</h3><div class="list">' +
      events
        .filter((e) => e.rivals)
        .map((e) =>
          act('pin:' + e.id, e.name, selected('slot rival-pin', !this.battle && q.id === e.id)),
        )
        .join('') +
      '</div><h3>Solo runs</h3><div class="list">' +
      events
        .filter((p) => !p.rivals)
        .map((p) =>
          act(
            'pin:' + p.id,
            p.kind === 'dealer' ? 'Dealership' : p.name,
            selected('slot', q.id === p.id),
          ),
        )
        .join('') +
      '</div><h3>Homes, shops & meets</h3><div class="list">' +
      places
        .filter((p) => p.kind !== 'race')
        .map((p) =>
          act(
            'pin:' + p.id,
            p.kind === 'dealer' ? 'Dealership' : p.name,
            selected('slot', q.id === p.id),
          ),
        )
        .join('') +
      '</div></div></div>'
    )
  }
  plot() {
    const cv = el('bigMap'),
      ctx = cv.getContext('2d'),
      g = this.g,
      q = this.mapPoint || this.loc
    ctx.scale(2, 2)
    let path = guidance(g).path
    const e = eventFor(q.id)
    if (g.mode === 'sprint') path = roadPath(g.c, q)
    else if (e && g.nearby(q.id)) {
      path = []
      for (let d = e.grid; d < e.len; d += 48) path.push(e.sample(d))
    } else if (q !== g.waypoint) path = [g.hero, ...route(g.hero, q)]
    drawMap(
      ctx,
      view,
      g.hero,
      g.activity?.open ? g.activity.target : q,
      g.activity ? guidance(g).path : path,
      g.activity?.ghost ? [g.activity.ghost] : (g.activity?.rivals ?? g.roamers),
    )
    cv.onclick = (ev) => {
      const b = cv.getBoundingClientRect()
      this.selectPoint((ev.clientX - b.x) / b.width, (ev.clientY - b.y) / b.height)
    }
  }
  selectPoint(u, v) {
    const x = u * view.w,
      y = v * view.h
    const pin = hitPlace(view, x, y)
    this.battle = null
    if (pin) {
      this.loc = pin
      this.mapPoint = null
    } else {
      const r = nearest(
        view.x + (x - view.w / 2) / view.scale,
        view.y + (y - view.h / 2) / view.scale,
        true,
      )
      this.mapPoint = { x: r.x, y: r.y, name: district(r.x, r.y) }
    }
    this.render(true)
    this.showWager()
  }
  showWager() {
    if (this.g.mode === 'sprint' && innerWidth <= 760)
      el('sprint-detail')?.scrollIntoView({ block: 'start' })
  }
  meet() {
    const g = this.g,
      q = this.venue,
      here = g.nearby(q.id),
      live = g.meetOpen(q.id)
    const list = venues
      .map((venue) => {
        const people = members(venue)
        const count = people.filter((i) => g.p.friends.includes(friends[i].name)).length
        return act(
          'venue:' + venue.id,
          '<span>' +
            venue.name +
            '<br><small>' +
            meetHours[venue.id].label +
            ' · ' +
            meetHours[venue.id].hours +
            '<br>' +
            count +
            ' / ' +
            people.length +
            ' drivers met</small></span>' +
            '<strong class="' +
            (g.meetOpen(venue.id) ? 'owned' : '') +
            '">' +
            (g.meetOpen(venue.id) ? 'Live' : distanceTo(g, venue)) +
            '</strong>',
          selected('slot venue', venue === q),
        )
      })
      .join('')
    const drivers = members(q)
      .map((i) => {
        const f = friends[i],
          car = model(f.car.type),
          known = g.p.friends.includes(f.name)
        const info =
          face('guest-' + i, i) +
          '<span>' +
          f.name +
          '<br><small>' +
          car.make +
          ' ' +
          car.code +
          '</small></span>'
        const cls = selected('slot guest', this.visitor === i)
        const challenge =
          here && live && g.canSprint(i) ? act('sprint:' + i, '1 vs 1', 'tab challenge') : ''
        if (!g.attending(i))
          return (
            '<div class="slot guest">' +
            info +
            '<strong>' +
            (i === g.friend ? 'With you' : 'Cruising') +
            '</strong></div>'
          )
        const guest = known
          ? act(
              'friends:' + i,
              info + '<strong class="owned">' + (i === g.friend ? 'Cruising' : 'Friend') + ' ›</strong>',
              cls,
            )
          : here
            ? act('hello:' + i, info + '<strong>Say hello</strong>', cls)
            : '<div class="slot guest">' + info + '</div>'
        return challenge ? '<div class="driver-row">' + guest + challenge + '</div>' : guest
      })
      .join('')
    const action = !here
      ? act('nav:' + q.id, 'Set waypoint · ' + distanceTo(g, q))
      : !live
        ? '<p>The meet starts at ' +
          meetHours[q.id].hours.slice(0, 5) +
          '. Drivers are cruising until then.</p>' +
          act('waitMeet:' + q.id, 'Wait until ' + meetHours[q.id].label.toLowerCase(), 'btn minor')
        : members(q).every((i) => g.p.friends.includes(friends[i].name))
          ? '<p>You know everyone here. Pick a friend to invite them for a cruise.</p>'
          : '<p>Say hello to add a driver to Friends and earn ¥5,000 and 110 RP.</p>'
    return (
      '<div class="split compact"><div class="col"><h1>Car meets</h1><div class="list">' +
      list +
      '</div><p>Visit during meet hours to say hello or challenge a driver. On the road, look for name tags and orange dots on your radar.</p></div>' +
      '<div class="col" id="social-detail"><div class="line"><h2>' +
      q.name +
      '</h2>' +
      tag(live ? 'Live now' : meetHours[q.id].label) +
      '</div><canvas id="venue-shot" width="880" height="380" aria-label="' +
      q.name +
      ' parking area"></canvas>' +
      action +
      '<div class="list">' +
      drivers +
      '</div>' +
      feedback +
      '</div></div>'
    )
  }
  friends() {
    const g = this.g,
      i = this.visitor,
      f = friends[i]
    const known = friends.map((f, i) => i).filter((i) => g.p.friends.includes(friends[i].name))
    const heading =
      '<div class="line"><h1>Friends</h1>' +
      tag(known.length + ' / ' + friends.length + ' drivers') +
      '</div>'
    if (!known.length) {
      return (
        '<div class="col first-meet">' +
        heading +
        '<div class="stage">' +
        venues.map((q, i) => face('local-' + i, members(q)[0])).join('') +
        '</div><h2>Meet your first driver</h2><p>Visit a car meet and say hello. Friends you add will appear here for cruises.</p>' +
        act('meet', 'Find a meet') +
        '</div>'
      )
    }
    const list = known
      .map((idx) => {
        const other = friends[idx]
        return act(
          'friend:' + idx,
          face('face' + idx, idx) +
            '<span>' +
            other.name +
            '<br><small>' +
            place(other.home).name +
            '</small></span>' +
            (g.friend === idx ? '<strong class="owned">Cruising</strong>' : ''),
          selected('slot', idx === i),
        )
      })
      .join('')
    const car = model(f.car.type)
    return (
      '<div class="split compact"><div class="col">' +
      heading +
      '<div class="list">' +
      list +
      '</div>' +
      act('meet', 'Find a meet', 'btn minor') +
      '</div><div class="col" id="social-detail"><div class="line">' +
      face('convo', i) +
      '<h2>' +
      f.name +
      '</h2>' +
      tag(car.make + ' ' + car.code) +
      '</div><div class="stage">' +
      preview(f.car.type) +
      '</div><p>“' +
      f.text +
      '”</p>' +
      act('cruise', g.friend === i ? 'End cruise' : 'Cruise with ' + f.name) +
      act('map:' + f.event, 'View ' + eventFor(f.event).name, 'btn minor') +
      '</div></div>'
    )
  }
  bind(code) {
    const { id, device } = this.capture
    if (code) assign(this.g.p, device, id, code)
    this.capture = null
    this.lastBound = id
    this.g.save()
    this.hud.last = null
    this.render(true)
  }
  settings() {
    const p = this.g.p
    const button = (device, id) =>
      act('bind:' + device + ':' + id, label(p, id, device === 'pad' ? this.hud.pad || {} : null), 'tab')
    const rows = actions
      .map(
        (id) =>
          '<div class="control-row"><b>' +
          controls[id][0] +
          '</b>' +
          button('key', id) +
          button('pad', id) +
          '</div>',
      )
      .join('')
    const prompt = this.capture
      ? '<div class="listen"><h2>' +
        controls[this.capture.id][0] +
        '</h2><p>' +
        (this.capture.device === 'key' ? 'Press a key' : 'Press a gamepad button or move a stick') +
        ' · Esc cancels</p>' +
        act('cancelBind', 'Cancel', 'tab') +
        '</div>'
      : ''
    return (
      '<div class="col controls"><div class="line"><h2>Control settings</h2>' +
      act('pause', 'Done', 'tab') +
      '</div>' +
      '<p>Select a binding, then press the new input. Shared inputs swap places. Menu navigation stays fixed.</p>' +
      '<div class="control-row"><h3>Driving</h3><h3>Keyboard</h3><h3>Gamepad</h3></div>' +
      rows +
      '<div class="actionsRow">' +
      act('defaults:key', 'Reset keyboard', 'btn minor') +
      act('defaults:pad', 'Reset gamepad', 'btn minor') +
      '</div>' +
      prompt +
      '</div>'
    )
  }
  bindings() {
    const name = (id) => label(this.g.p, id, this.hud.pad)
    return [
      ['w', 's', 'Throttle / brake'],
      ['a', 'd', 'Steer'],
      ['brake', 'shift', 'Drift / half throttle'],
      ['up', 'down', 'Shift up / down'],
      ['exit', 'use', 'Exit / interact'],
      ['map', 'challenge', 'Map / challenge'],
      ['reset', 'horn', 'Recover / horn'],
      ['time', 'audio', 'Clock / sound'],
    ]
      .map(([a, b, text]) => row(name(a) + ' / ' + name(b), text))
      .join('')
  }
  pause() {
    const g = this.g,
      p = g.p
    return (
      '<div class="split compact"><div class="col"><h1>Touge Club</h1>' +
      (this.disconnected
        ? '<p class="pad-lost" role="status">Controller disconnected. Reconnect and press a button, or resume with keyboard or touch.</p>'
        : '') +
      art() +
      '<div class="line">' +
      tag('Level ' + g.level) +
      '<span>' +
      p.rep +
      ' RP · ' +
      (progress(p.rep).needed - progress(p.rep).current) +
      ' to next</span>' +
      tag(yen(p.money)) +
      '</div><div>' +
      (g.level < 5
        ? row(
            'Level ' + (g.level + 1),
            [
              '',
              'Evo VI · Stage 2 parts',
              'Supra · Stage 2 power',
              'RX-7 · Stage 3 parts',
              'GT-R · Stage 3 power',
            ][g.level],
          )
        : '') +
      row('Distance', (p.distance / 1000).toFixed(2) + ' km') +
      row('Top speed', p.topSpeed + ' km/h') +
      row('Best drift', p.bestDrift + ' pts') +
      row('Sprint wins / Deliveries', p.sprintsWon + ' / ' + p.deliveries) +
      row(
        'Events cleared',
        Object.values(p.records).filter((r) => r.won).length + ' / ' + (events.length + battles.length),
      ) +
      row(
        'Tier ' + (g.tier + 1) + ' · ' + winCount(p.wins),
        thresholds[g.tier + 1] ? 'Next tier at ' + thresholds[g.tier + 1] + ' wins' : 'Highest tier',
      ) +
      '</div>' +
      (g.activity?.e.wager ? row('At stake', stakeText(g.activity.e.wager)) : '') +
      '<div class="actionsRow">' +
      act('resume', 'Resume') +
      (g.activity
        ? act('quit', g.activity.e.wager ? 'Forfeit wager' : 'End run', 'btn minor')
        : act('reset', 'Reset car', 'btn minor')) +
      '</div></div>' +
      '<div class="col"><div class="line"><h2>Controls</h2>' +
      act('mute', g.fx.muted ? 'Sound off' : 'Sound on', 'tab') +
      '</div><div class="line"><h3>Transmission</h3>' +
      ['auto', 'manual']
        .map((m) =>
          act(
            'transmission:' + m,
            m === 'auto' ? 'Automatic' : 'Manual',
            selected('tab', !!p.manual === (m === 'manual')),
          ),
        )
        .join('') +
      '</div>' +
      act('settings', 'Remap controls', 'btn minor') +
      '<div id="bindings">' +
      this.bindings() +
      '</div>' +
      '<div class="line"><h3>Drift assist</h3>' +
      act(
        'assist',
        p.driftAssist ? 'On' : 'Off',
        selected('tab assist', p.driftAssist),
        'aria-pressed="' + p.driftAssist + '" aria-label="Drift assist"',
      ) +
      '</div><p>' +
      (p.driftAssist
        ? 'Turn and tap the handbrake. Keep steering with a little throttle to hold the slide. Center the wheel to recover.'
        : 'Manual slide control. Release the handbrake and countersteer to catch the slide.') +
      ' Link turns within 1.8 s.</p><h3>Time of day</h3><div class="tabs">' +
      ['auto', 'day', 'sunset', 'night']
        .map((t) =>
          act(
            'clock:' + t,
            t === 'auto' ? 'Cycle' : t[0].toUpperCase() + t.slice(1),
            selected('tab', p.time === t),
          ),
        )
        .join('') +
      '</div></div></div>'
    )
  }
  results() {
    if (this.confirmRestart) {
      const { summary, p, retry } = this.g
      const wager = summary.e.wager
      if (wager)
        return (
          '<div class="col receipt"><h3>' +
          summary.e.name +
          '</h3><h1>Rematch?</h1>' +
          '<p>The last result stands. Return to the start and race to ' +
          summary.target.name +
          ' for a new wager. Quitting or reloading forfeits the stake.</p>' +
          row('Balance', stakeText(p)) +
          row('New stake', stakeText(wager)) +
          '<div class="actionsRow">' +
          act('cancelRetry', 'Cancel', 'btn minor') +
          act('confirmRematch', 'Bet & race', 'btn', canWager(p, wager) ? '' : 'disabled') +
          '</div></div>'
        )
      return (
        '<div class="col receipt"><h3>' +
        summary.e.name +
        '</h3><h1>Restart?</h1><p>Return to the start and erase this result, including any new record or win. You’ll give back all money and RP earned during this run.</p>' +
        (summary.e.id === 'descent' && !retry.stats.records.descent
          ? '<p>You can still chase this ghost during the retry.</p>'
          : '') +
        row('Money to return', yen(p.money - retry.stats.money)) +
        row('RP to return', p.rep - retry.stats.rep) +
        '<div class="actionsRow">' +
        act('cancelRetry', 'Keep result', 'btn minor') +
        act('confirmRetry', 'Erase & restart') +
        '</div></div>'
      )
    }
    if (this.g.summary.target) return this.openResults()
    if (this.g.summary.e.mountain) return battleResults(this.g)
    const { e, val, pay, rp, won, record, rank, standings } = this.g.summary
    const order = e.rivals
      ? '<h3>Final standings</h3><div class="standings">' +
        standings
          .map(({ name, index, type, time }, i) => {
            const car = model(type)
            return (
              '<div class="finisher ' +
              (index === 'player' ? 'mine' : '') +
              '"><b>' +
              (i + 1) +
              '</b>' +
              face('rank-' + i, index) +
              '<span>' +
              name +
              '<small>' +
              car.make +
              ' ' +
              car.code +
              '</small></span><strong>' +
              result(e.id, time) +
              '</strong></div>'
            )
          })
          .join('') +
        '</div>'
      : row('Goal', result(e.id, e.par))
    return (
      (e.rivals ? '<div class="split compact">' : '') +
      '<div class="col"><h3>' +
      e.name +
      '</h3><h1>' +
      (e.rivals ? (won ? 'Race won' : 'Finished P' + rank) : won ? 'Target beaten' : 'Run finished') +
      '</h1><div class="stage">' +
      preview(this.g.p.car) +
      '</div><h2>' +
      result(e.id, val) +
      (record ? '  ·  Personal best' : '') +
      '</h2>' +
      (e.rivals ? '</div><div class="col">' : '') +
      order +
      row(
        'Tier ' + (e.tier + 1),
        this.g.tier > e.tier ? 'Promoted to tier ' + (this.g.tier + 1) : winCount(this.g.p.wins),
      ) +
      row('Payout', yen(pay) + '  ·  +' + rp + ' RP') +
      '<div class="actionsRow">' +
      act('restart', 'Restart') +
      act('resume', 'Free roam', 'btn minor') +
      '</div></div>' +
      (e.rivals ? '</div>' : '')
    )
  }
  handle(action) {
    const [cmd, v, step] = action.split(':'),
      g = this.g
    this.flash = ''
    if (g.mode === 'results') {
      if (
        this.confirmRestart &&
        ((cmd === 'confirmRetry' && g.restart()) || (cmd === 'confirmRematch' && g.rematch()))
      ) {
        this.scene.snap(g)
        this.close()
        return
      }
      if (cmd === 'cancelRetry') this.confirmRestart = false
      if (cmd === 'restart' || cmd === 'rematch') this.confirmRestart = true
    }
    if (cmd === 'settings') {
      this.open('settings')
      return
    }
    if (cmd === 'transmission' && g.mode === 'pause') {
      g.p.manual = v === 'manual'
      g.save()
    }
    if (g.mode === 'settings') {
      if (cmd === 'bind') this.capture = { device: v, id: step }
      if (cmd === 'cancelBind') this.capture = null
      if (cmd === 'defaults') {
        delete g.p.binds[v]
        this.hud.last = null
        g.save()
      }
    }
    if (cmd === 'waitMeet' && g.mode === 'meet' && g.nearby(v) && meetHours[v]) {
      const period = meetHours[v].period
      if (g.p.time === 'auto') g.now = { day: 765, sunset: 1040, night: 1335 }[period]
      else g.p.time = period
      g.refreshSocial()
      g.save()
    }
    if (cmd === 'stake' && g.mode === 'sprint' && /^[012]$/.test(v)) this.stake = Number(v)
    if ((cmd === 'deliver' && g.mode === 'tofu') || (cmd === 'launch' && g.mode === 'sprint')) {
      const started =
        cmd === 'deliver'
          ? g.deliver(v)
          : g.startSprint(this.opponent, this.mapPoint || this.loc, this.stake)
      if (started) {
        this.scene.snap(g)
        this.close()
      }
      return
    }
    if (cmd === 'sprint' || tabNames[cmd] || buildingMenus[cmd] || cmd === 'resume') {
      this.open(cmd, v)
      return
    }
    if (cmd === 'inspect' && (g.mode === 'dealer' || (g.mode === 'collection' && g.p.garage[v]))) {
      this.tradeIn = null
      this.chosen = v
      this.paint = holding(g, v).color
    }
    if (cmd === 'garagePage' && g.mode === 'garage' && workshopPages[v]) {
      if (v === 'ecu') this.ecuMap = { band: g.c.band, limit: g.c.limit }
      this.stage = undefined
      this.partId = null
      this.garagePage = v
      if (v === 'wheels')
        this.fit = { wheel: g.c.wheel, wheelSize: g.c.wheelSize, rim: g.c.rim, neon: g.c.neon }
      this.paint = g.c.color
    }
    if (cmd === 'drive' && g.mode === 'collection' && g.p.garage[this.chosen])
      this.flash = g.choose(this.chosen)
    if (cmd === 'buyHouse' && g.mode === 'home') this.flash = g.buyHouse()
    if (g.mode === 'dealer') {
      if (cmd === 'trade') this.tradeIn = g.p.car
      if (cmd === 'cancelTrade') this.tradeIn = null
      if (cmd === 'buy' || (cmd === 'confirmTrade' && this.tradeIn)) {
        this.flash = g.choose(this.chosen, cmd === 'confirmTrade' ? this.tradeIn : null)
        this.tradeIn = null
      }
    }
    if (g.mode === 'garage') {
      if (cmd === 'part') {
        this.partId = v
        const build = holding(g, g.p.car)
        const highest = ownedStage(build, v)
        this.stage = parts[v].body ? undefined : Math.min(parts[v].prices.length, highest + 1)
      }
      if (cmd === 'stage') this.stage = Number(v)
      if (cmd === 'install' && (v === this.partId || (v === 'ecu' && this.garagePage === 'ecu'))) {
        this.flash = g.upgrade(v, undefined, this.stage)
        this.stage = undefined
        this.partId = null
        if (v === 'ecu' && g.c.ecu) {
          this.garagePage = 'ecu'
          this.ecuMap = { band: g.c.band, limit: g.c.limit }
        }
      }
      if (g.atGarage && g.c.ecu && this.garagePage === 'ecu') {
        if (cmd === 'preset') this.ecuMap = { ...presets[v] }
        if (cmd === 'step') this.ecuMap[v] = Math.min(5, Math.max(-5, this.ecuMap[v] + Number(step)))
        if (cmd === 'applyMap') this.flash = g.tune(this.ecuMap.band, this.ecuMap.limit)
      }
      if (this.garagePage === 'wheels') {
        if (cmd === 'wheel') this.fit.wheel = +v
        if (cmd === 'size') this.fit.wheelSize = +v
        if (cmd === 'rim') this.fit.rim = finishes[+v]
        if (cmd === 'neon') this.fit.neon = lights[+v]
        if (cmd === 'applyWheels') this.flash = g.upgrade('wheels', this.fit)
      }
      if (cmd === 'swatch') this.paint = paints[+v]
      if (cmd === 'repaint') this.flash = g.upgrade('paint', this.paint)
    }
    if (cmd === 'assist') {
      g.p.driftAssist = !g.p.driftAssist
      g.save()
    }
    if (g.mode === 'style') {
      if (cmd === 'category') {
        this.category = v
        this.tryOn = null
      }
      if (cmd === 'try') this.tryOn = +v
      if (cmd === 'equip') this.flash = g.equip(this.category, this.tryOn)
    }
    if (cmd === 'battle' && g.mode === 'map' && !g.activity && isBattle(v)) {
      this.battle = v
      this.loc = place('drift')
      this.mapPoint = null
    }
    if (cmd === 'pin') {
      this.battle = null
      this.mapPoint = null
      this.loc = place(v)
    }
    if (cmd === 'nav' || cmd === 'clear') {
      const target = cmd === 'clear' ? null : v ? place(v) : this.mapPoint || this.loc
      g.battleChoice = target?.id === 'drift' ? this.battle : null
      if (target?.id) g.visit(target.id)
      else g.setRoute(target)
      this.close()
      return
    }
    if (cmd === 'venue') {
      this.venue = venues.find((q) => q.id === v)
      this.visitor = null
    }
    if (cmd === 'friend') this.visitor = +v
    if (cmd === 'hello') {
      if (g.meet(+v)) {
        this.visitor = +v
        this.flash = friends[+v].name + ' added · +¥5,000 · +110 RP'
      }
    }
    if (cmd === 'cruise') {
      g.cruise(this.visitor)
      this.close()
      return
    }
    if (cmd === 'mute') {
      g.fx.mute(!g.fx.muted)
      g.p.muted = g.fx.muted
    }
    if (cmd === 'clock') {
      g.p.time = v
      g.refreshSocial()
    }
    if (['quit', 'start', 'reset'].includes(cmd)) {
      if (cmd === 'quit') {
        const wager = g.activity?.e.wager
        g.activity = null
        g.clearDrift()
        g.notice(wager ? 'Forfeit  ' + stakeText(wager, '−') : 'Free roam')
      }
      if (cmd === 'start') g.race(v || this.loc.id)
      if (cmd === 'reset') g.reset()
      this.scene.snap(g)
      this.close()
      return
    }
    this.hud.draw()
    this.render(
      !['inspect', 'friend', 'venue', 'try', 'pin', 'part', 'battle'].includes(cmd) || innerWidth > 760,
      cmd === 'venue' || cmd === 'friend',
    )
    if (cmd === 'pin' || cmd === 'stake' || cmd === 'hello') this.showWager()
    if (cmd === 'battle' && innerWidth <= 760)
      el('bigMap').closest('.map-col').lastElementChild.scrollIntoView({ block: 'start' })
  }
}

const battleIcons = {
  duel: 'M3 7h17l-4-4M21 17H4l4 4M4 17l4-4M20 7l-4 4',
  tandem: 'M2 19c1-7 13-4 10-10S7 5 10 2M10 22c0-6 13-5 10-12s-5-5-3-8',
  descent: 'M10 2h4m-2 0v3m0 9 4-5m3-3 2-2M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
}
function battleList(current) {
  return (
    '<h3 class="pass-title">Touge battles <span>Akane Pass</span></h3><div class="battle-list">' +
    battles
      .map((b) =>
        act(
          'battle:' + b.id,
          '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' +
            battleIcons[b.id] +
            '"/></svg><span>' +
            b.name +
            '</span><small>' +
            b.tag +
            '</small>',
          selected('slot', current === b.id),
        ),
      )
      .join('') +
    '</div>'
  )
}
function battleResults(g) {
  const { e, won, val, first, second, total, time, angle, synced, previous, pay, rp, record } = g.summary
  const leg = (title, run) => row(title, formatTime(run.player) + ' / ' + formatTime(run.rival))
  const details = first
    ? '<h3>You / Kei</h3>' +
      leg('Lead', first) +
      leg('Chase', second) +
      row('Combined', formatTime(val) + ' / ' + formatTime(total)) +
      row(
        val === total ? 'Tie' : won ? 'Ahead by' : 'Behind by',
        Math.abs(val - total).toFixed(2) + ' s',
      )
    : e.id === 'tandem'
      ? row('Target', result(e.id, e.par)) +
        row('In sync', synced.toFixed(2) + ' s') +
        row('Best matched angle', Math.round(angle) + '°') +
        row('Downhill time', formatTime(time))
      : row('Target', formatTime(e.par)) +
        row(g.summary.practice ? 'Retry ghost' : 'Previous best', result(e.id, previous)) +
        row('Ghost', record ? 'New run saved' : 'Best run kept')
  return (
    '<div class="col receipt"><div class="line"><h3>' +
    e.name +
    '</h3>' +
    tag('Tier ' + (e.tier + 1)) +
    '</div><h1>' +
    (first
      ? won
        ? 'Battle won'
        : val === total
          ? 'Dead heat'
          : 'Kei wins'
      : won
        ? 'Target beaten'
        : 'Run finished') +
    '</h1><div class="stage">' +
    preview(g.p.car) +
    '</div><h2>' +
    result(e.id, val) +
    (record ? ' · Personal best' : '') +
    '</h2>' +
    '<div>' +
    details +
    row('Payout', yen(pay) + ' · +' + rp + ' RP') +
    '</div>' +
    '<div class="actionsRow">' +
    act('restart', 'Restart') +
    act('resume', 'Free roam', 'btn minor') +
    '</div></div>'
  )
}
