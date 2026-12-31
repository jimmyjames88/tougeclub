// The visible gate and its trigger share the same half-depth. Track the car
// center through the stripe, even if a long step crosses it in one tick.
export const stripeHalfDepth = 22

export function crossesGate({ target, width }, startX, startY, car) {
  const cos = Math.cos(target.a),
    sin = Math.sin(target.a)
  const dx = car.x - target.x,
    dy = car.y - target.y
  const across = dx * cos + dy * sin
  const depth = dy * cos - dx * sin
  if (Math.abs(depth) <= stripeHalfDepth && Math.abs(across) <= width) return true

  // Clip the swept segment to the two edges of the stripe. Within this
  // interval the path must overlap the span between the two road shoulders.
  const px = startX - target.x,
    py = startY - target.y
  const pastDepth = py * cos - px * sin
  const pastAcross = px * cos + py * sin
  if (Math.min(depth, pastDepth) > stripeHalfDepth || Math.max(depth, pastDepth) < -stripeHalfDepth)
    return false
  const range = depth - pastDepth
  let lo = 0,
    hi = 1
  if (range !== 0) {
    const t1 = (-stripeHalfDepth - pastDepth) / range,
      t2 = (stripeHalfDepth - pastDepth) / range
    lo = Math.max(0, Math.min(t1, t2))
    hi = Math.min(1, Math.max(t1, t2))
  }
  const left = pastAcross + (across - pastAcross) * lo
  const right = pastAcross + (across - pastAcross) * hi
  return Math.min(left, right) <= width && Math.max(left, right) >= -width
}

// Limit projections to the current checkpoint interval. A nearby hairpin
// or parallel road must not move the player ahead in the standings.
export function gateSegment(event, from, to) {
  const count = Math.ceil((to - from) / 50)
  return Array.from({ length: count + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / count
    return { ...event.sample(s), s }
  })
}

export function progressOn(segment, car) {
  let best = Infinity,
    along = segment[0].s
  for (let i = 1; i < segment.length; i++) {
    const p = segment[i - 1],
      q = segment[i],
      dx = q.x - p.x,
      dy = q.y - p.y
    const t = Math.max(
      0,
      Math.min(1, ((car.x - p.x) * dx + (car.y - p.y) * dy) / (dx * dx + dy * dy || 1)),
    )
    const distance = (car.x - p.x - t * dx) ** 2 + (car.y - p.y - t * dy) ** 2
    if (distance < best) {
      best = distance
      along = p.s + (q.s - p.s) * t
    }
  }
  return along
}
