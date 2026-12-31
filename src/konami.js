import { yen } from './game.js'

// Temporary playtest cheat. Set the reward to zero to disable it.
const reward = 1_000_000
const sequence = 'UUDDLRLRBA'
const inputs = {
  ArrowUp: 'U',
  ArrowDown: 'D',
  ArrowLeft: 'L',
  ArrowRight: 'R',
  KeyB: 'B',
  KeyA: 'A',
  // Standard gamepad button edges, independent of the current menu.
  [1 << 12]: 'U',
  [1 << 13]: 'D',
  [1 << 14]: 'L',
  [1 << 15]: 'R',
  [1 << 1]: 'B',
  [1 << 0]: 'A',
}

export function createKonamiCode(game) {
  let recent = ''
  return (input) => {
    if (!reward) return false
    const key = inputs[input]
    recent = key ? (recent + key).slice(-sequence.length) : ''
    if (recent !== sequence) return false
    recent = ''
    game.p.money += reward
    game.notice('Konami Code  +' + yen(reward))
    game.save()
    game.fx.play('cash')
    return true
  }
}
