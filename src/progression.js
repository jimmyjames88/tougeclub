// Level 2 takes 400 RP. Each subsequent step costs another 120.
export const threshold = (level) => (level - 1) * (400 + 60 * (level - 2))
export function progress(rp) {
  const level = 1 + Math.floor((Math.sqrt(340 ** 2 + 240 * rp) - 340) / 120)
  return { level, current: rp - threshold(level), needed: 400 + 120 * (level - 1) }
}
export const carLevel = (type) => ({ evo: 2, supra: 3, rx7: 4, skyline: 5 })[type] || 1
export function partLevel(id, offer) {
  if (!offer?.cost) return 1
  const stage = offer.next[id]
  if (stage === 3) return ['engine', 'turbo'].includes(id) ? 5 : 4
  if (stage === 2) return ['engine', 'turbo'].includes(id) ? 3 : 2
  return 1
}
