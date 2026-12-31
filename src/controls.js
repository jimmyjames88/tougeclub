// Bind road actions independently of menu navigation so settings always remain accessible.
export const controls = {
  w: ['Throttle / forward', 'KeyW', 'B7'],
  s: ['Brake / reverse', 'KeyS', 'B6'],
  a: ['Steer left', 'KeyA', 'A0-'],
  d: ['Steer right', 'KeyD', 'A0+'],
  brake: ['Handbrake / run', 'Space', 'B0'],
  shift: ['Half throttle / run', 'ShiftLeft', 'B5'],
  up: ['Shift up', 'KeyI', 'A3-'],
  down: ['Shift down', 'KeyK', 'A3+'],
  use: ['Interact', 'KeyE', 'B2'],
  exit: ['Enter / exit', 'KeyF', 'B3'],
  challenge: ['Challenge', 'KeyQ', 'B4'],
  horn: ['Horn / wave', 'KeyH', 'B1'],
  reset: ['Recover car', 'KeyR', 'B13'],
  map: ['World map', 'KeyM', 'B8'],
  pause: ['Main menu', 'KeyP', 'B9'],
  audio: ['Sound', 'KeyV', 'B14'],
  time: ['Time of day', 'KeyT', 'B15'],
}
export const actions = Object.keys(controls)
export const binding = (p, device, id) =>
  p?.binds?.[device]?.[id] ?? controls[id][device === 'pad' ? 2 : 1]
export function assign(p, device, id, code) {
  const other = actions.find((a) => binding(p, device, a) === code)
  const set = (p.binds[device] ??= {})
  if (other) set[other] = binding(p, device, id)
  set[id] = code
}
const aliases = { ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd', ShiftRight: 'shift' }
export function keyAction(p, code) {
  return actions.find((id) => binding(p, 'key', id) === code) || aliases[code]
}
export function label(p, id, pad) {
  const code = binding(p, pad ? 'pad' : 'key', id)
  if (!pad)
    return code
      .replace(/^Key|^Digit/, '')
      .replace('ShiftLeft', 'Shift')
      .replace('Arrow', '')
  if (code[0] === 'A')
    return (
      (code[1] < 2 ? 'LS' : 'RS') +
      (code[1] % 2 ? (code[2] === '+' ? ' ↓' : ' ↑') : code[2] === '+' ? ' →' : ' ←')
    )
  const pos = ['south', 'east', 'west', 'north', 'lb', 'rb', 'lt', 'rt', 'view', 'start'][+code.slice(1)]
  return (
    pad[pos] ||
    ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D ↑', 'D ↓', 'D ←', 'D →'][
      +code.slice(1)
    ]
  )
}
