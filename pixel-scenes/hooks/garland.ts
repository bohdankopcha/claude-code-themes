// A garland down the right edge: a thin fir rope with small baubles of several
// shapes, a few of them slowly glowing. Quiet enough to work beside.
import { hash, mix } from './canvas'
import type { Canvas, Mode } from './canvas'
import { PALETTES, tune } from './palettes'
import type { Level } from './palettes'

/** Columns the garland takes at the right edge. */
export const GARLAND_WIDTH = 10

// o body, h shine, s shade, d decoration, c cap, k the clapper of a bell.
const STRIPED = ['..c..', '.ooo.', 'ohooo', 'ddddd', 'oooss', '.sss.']
const DOTTED = ['..c..', '.ooo.', 'ohodo', 'odooo', 'ooods', '.sss.']
const DROP = ['..c..', '..o..', '.hoo.', 'ohoos', 'oooss', '.sss.']
const BELL = ['..c..', '.hoo.', '.hoo.', '.oos.', 'ooooo', '..k..']
const STAR = ['..o..', '.oho.', 'ohooo', '.ooo.', '.s.s.']
const SMALL = ['.c.', 'hoo', 'oos', '.s.']

// A bigger one, then a small one.
const SHAPES = [STRIPED, SMALL, DOTTED, SMALL, DROP, SMALL, STAR, SMALL, BELL, SMALL]
const COLORS = ['red', 'gold', 'blue', 'pink', 'green', 'purple', 'silver'] as const
// Pixel rows from one bauble to the next; they take turns left and right.
const STEP = 4

/**
 * Hangs from the top of the window down to, and not with, pixel row `end`.
 * Returns how many baubles hang.
 */
export function garland(c: Canvas, end: number, t: number, mode: Mode, level: Level): number {
  const p = tune(PALETTES.garland[mode], mode, level)
  const ground = mode === 'dark' ? 0x121212 : 0xffffff
  const middle = c.width - 5
  const below = (x: number, y: number, color: number) => {
    if (y < end) {
      c.dot(x, y, color)
    }
  }

  // The fir rope: two pixels of stem and a few needles off it.
  for (let y = 0; y < end; y++) {
    const x = middle + Math.round(Math.sin(y * 0.19))

    for (let dx = -2; dx <= 2; dx++) {
      const chance = hash(y * 31 + dx * 7 + 500)

      if (dx === 0 || chance > 0.25 + Math.abs(dx) * 0.27) {
        below(x + dx, y, chance > 0.82 ? p.needleLit : p.needle)
      }
    }
  }

  let count = 0

  for (let i = 0; i * STEP < end; i++) {
    const y = i * STEP
    const art = SHAPES[i % SHAPES.length]!
    const wide = art[0]!.length

    if (y + art.length > end) {
      continue
    }
    const name = COLORS[(i * 3 + Math.floor(i / 7)) % COLORS.length]!
    const left = c.width - (i % 2 ? 3 : 7) - Math.floor(wide / 2)
    const isLit = i % 4 === 2
    // 0 at rest, 1 at the top of a glow, each in its own time.
    const beat = isLit ? 0.5 + 0.5 * Math.sin(t * 1.2 + hash(i * 17) * 6.3) : 0
    const flare = (color: number) => mix(color, p.flare, beat * 0.3)

    // A faint rim of its own color while it glows.
    if (beat > 0.5) {
      const rim = mix(ground, p[name], (beat - 0.5) * 0.7)
      const isSolid = (dx: number, dy: number) => (art[dy]?.[dx] ?? '.') !== '.'

      for (let dy = -1; dy <= art.length; dy++) {
        for (let dx = -1; dx <= wide; dx++) {
          if (!isSolid(dx, dy) && (isSolid(dx - 1, dy) || isSolid(dx + 1, dy) || isSolid(dx, dy - 1) || isSolid(dx, dy + 1))) {
            below(left + dx, y + dy, rim)
          }
        }
      }
    }
    c.sprite(left, y, art, {
      o: flare(p[name]),
      h: flare(p[`${name}Hi`]),
      s: flare(p[`${name}Lo`]),
      d: flare(name === 'gold' || name === 'silver' ? p.red : p.gold),
      k: p.gold,
      c: p.cap,
    })
    count++
  }

  return count
}
