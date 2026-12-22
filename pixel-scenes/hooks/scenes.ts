import { Canvas, hash, mod } from './canvas'
import type { Mode } from './canvas'
import { garland, GARLAND_WIDTH } from './garland'
import { PALETTES, tune } from './palettes'
import type { Level } from './palettes'

// Each scene draws itself from the time alone, in seconds, so it keeps no state
// and any frame can be drawn again. The weight sits low and to the right, where
// a transcript leaves the most room. FOOT is the rows of pixels the prompt covers.

const FOOT = 10
// Where the Christmas tree stands until the prompt's place is known.
const TREE_FOOT = 14
// Cells of the window for each flake.
const SPARSE = { low: 600, medium: 260, high: 110 }
// Flakes as dots half a pixel apart, from a speck to a small star.
const FLAKES = [
  [[0, 0]],
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[2, 2], [1, 2], [3, 2], [2, 1], [2, 3], [0, 0], [4, 0], [0, 4], [4, 4]],
] as const

export const SNOW_AMOUNTS = ['low', 'medium', 'high'] as const
export const FLAKE_SIZES = ['small', 'medium', 'big'] as const

export type Extras = {
  snow: (typeof SNOW_AMOUNTS)[number]
  size: (typeof FLAKE_SIZES)[number]
  /** The last pixel row above the prompt's top rule, once it is known. */
  ground?: number
}

const PLAIN: Extras = { snow: 'medium', size: 'small' }

type Paint = (c: Canvas, t: number, mode: Mode, level: Level, extras: Extras) => void

/** A place that drifts across the width and comes back in at the other side. */
function drift(start: number, speed: number, t: number, width: number, margin: number): number {
  return mod(start + speed * t + margin, width + margin * 2) - margin
}

/** Uneven ground: about -1.5 to 1.5. */
function bumps(x: number, seed: number): number {
  return Math.sin(x * 0.07 + seed) + Math.sin(x * 0.19 + seed * 2.3) * 0.5
}

function stars(c: Canvas, t: number, count: number, bottom: number, low: number, high: number): void {
  for (let i = 0; i < count; i++) {
    const beat = Math.sin(t * (0.25 + hash(i * 7) * 0.4) + hash(i * 11) * 6.3)

    if (beat > -0.6) {
      c.dot(hash(i * 3 + 1) * c.width, hash(i * 5 + 2) * bottom, beat > 0.8 ? high : low)
    }
  }
}

/** The moon by night, waning, and a whole sun by day. */
function skyLight(c: Canvas, x: number, y: number, r: number, mode: Mode, lit: number, shade: number): void {
  if (mode === 'light') {
    c.disc(x, y, r + 2, shade)
    c.disc(x, y, r, lit)

    return
  }
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const isIn = dx * dx + dy * dy <= r * r + 1
      const cut = (dx + r * 0.55) ** 2 + (dy + r * 0.3) ** 2

      if (isIn && cut > r * r) {
        c.dot(x + dx, y + dy, cut > r * r * 1.5 ? lit : shade)
      }
    }
  }
}

function birds(c: Canvas, t: number, y: number, color: number): void {
  for (let i = 0; i < 3; i++) {
    const x = drift(c.width * 0.5 + i * 9, 1.4, t, c.width, 24)
    const by = y + [0, 4, 1][i]! + Math.sin(t * 0.4 + i) * 1.5
    const isUp = Math.sin(t * 2.2 + i * 1.7) > 0
    c.sprite(x, by, isUp ? ['a...a', '.a.a.', '..a..'] : ['.....', 'aa.aa', '..a..'], { a: color })
  }
}

const jellyfish: Paint = (c, t, mode, level) => {
  const p = tune(PALETTES.jellyfish[mode], mode, level)
  const { width: w, height: h } = c
  const floor = h - FOOT

  // Shafts of light, a loose checker that thins out with depth.
  for (let i = 0; i < 3; i++) {
    const x0 = w * (0.42 + i * 0.2) + Math.sin(t * 0.12 + i * 2) * 4

    for (let y = 0; y < h * 0.62; y++) {
      for (let k = 0; k < 7 + i * 2; k++) {
        const x = Math.floor(x0 + k - y * 0.45)

        if ((x + y) % 2 === 0 && hash(x * 31 + y * 17) > (y / h) * 1.5) {
          c.dot(x, y, p.ray)
        }
      }
    }
  }

  // Seaweed in clumps, more of it to the right.
  const clumps = [0.03, 0.09, 0.4, 0.66, 0.72, 0.86, 0.9, 0.97]
  clumps.forEach((at, i) => {
    for (let k = 0; k < 3; k++) {
      const root = Math.floor(at * w) + k * 3 + (hash(i * 5 + k) > 0.5 ? 1 : 0)
      const tall = Math.floor((0.12 + hash(i * 13 + k) * 0.2) * h * (i < 3 ? 0.6 : 1))

      for (let j = 0; j < tall; j++) {
        const sway = Math.sin(t * 0.7 - j * 0.28 + i * 1.3 + k) * (j / tall) * 2.6
        const x = root + sway
        c.dot(x, floor - j, k === 1 ? p.weedLit : p.weed)

        if (j % 4 === (k + i) % 4 && j < tall - 1) {
          c.dot(x + (j % 8 < 4 ? 1 : -1), floor - j, p.weed)
        }
      }
    }
  })

  for (let x = 0; x < w; x++) {
    const top = floor - 2 - Math.round(bumps(x, 1.4) * 0.8)
    c.dot(x, top, p.sandLit)

    for (let y = top + 1; y < h; y++) {
      if (y === top + 1 || hash(x * 7 + y * 131) > (y < floor ? 0.8 : 0.97)) {
        c.dot(x, y, p.sand)
      }
    }
  }

  // A small school crossing without hurry.
  for (let i = 0; i < 6; i++) {
    const x = drift(i * 8 + hash(i) * 5, 2.2, t, w, 60)
    const y = h * 0.56 + (i % 3) * 5 + Math.sin(t * 0.5 + i) * 1.6
    const tail = Math.sin(t * 5 + i) > 0 ? 'b' : '.'
    c.sprite(x, y, [`b.aa.`, `.aaab`, `${tail}.aa.`], { a: p.fish, b: p.fishLit })
  }

  for (let i = 0; i < 9; i++) {
    const y = mod(floor - t * (2 + hash(i) * 1.6) - hash(i * 5) * h, floor)
    const x = (0.3 + hash(i * 9 + 4) * 0.68) * w + Math.sin(y * 0.2 + i) * 1.6
    c.dot(x, y, p.bubble)

    if (i % 3 === 0) {
      c.dot(x + 1, y - 1, p.bubble)
      c.dot(x + 2, y, p.bubble)
      c.dot(x + 1, y + 1, p.bubble)
    }
  }

  // Far ones first, small and plain; then the near ones.
  const small = Math.min(1, w / 150, h / 84)
  const jellies = [
    [0.3, 0.2, 3.4, 0], [0.55, 0.42, 3, 0], [0.95, 0.5, 3.6, 0],
    [0.64, 0.14, 5.6, 2], [0.82, 0.26, 8, 1],
  ] as const

  jellies.forEach(([fx, fy, size, kind], i) => {
    const r = Math.max(3, size * (0.55 + 0.45 * small))
    const beat = Math.sin(t * 1.15 + i * 1.9)
    const x = fx * w + Math.sin(t * 0.09 + i * 2.1) * w * 0.035
    const y = fy * h + Math.sin(t * 0.13 + i * 1.2) * h * 0.07 - beat * 0.8
    const [body, lit, dark, arm] =
      kind === 1 ? [p.bell, p.bellLit, p.bellDark, p.arm]
      : kind === 2 ? [p.bell2, p.bell2Lit, p.bell2Dark, p.arm2]
      : [p.far, p.farLit, p.far, p.far]
    const rx = r + beat * r * 0.11
    const ry = r * 0.86 - beat * r * 0.1
    const arms = kind === 0 ? 3 : 6
    const reach = r * (kind === 0 ? 1.7 : 2.5)

    for (let a = 0; a < arms; a++) {
      const from = -rx * 0.72 + (a / (arms - 1)) * rx * 1.44
      const isMiddle = a > 0 && a < arms - 1
      const long = reach * (isMiddle ? 1 : 0.72) + hash(a + i * 9) * 3

      for (let j = 0; j < long; j++) {
        const wave = Math.sin(j * 0.42 - t * 1.5 + a * 0.9 + i) * (0.3 + (j / long) * 1.8)

        // The ends break up into single pixels.
        if (j < long * 0.6 || j % 2 === 0) {
          c.dot(x + from * (1 - (j / long) * 0.25) + wave, y + j + 1, j < long * 0.45 ? arm : dark)
        }
      }
    }

    for (let dy = -Math.ceil(ry); dy <= 1; dy++) {
      const reachX = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2))
      const half = Math.round(reachX)

      for (let dx = -half; dx <= half; dx++) {
        const isRim = Math.abs(dx) >= half - (dy < -ry * 0.75 ? half : 0) || dy <= -Math.ceil(ry) + 1
        const isShine = kind !== 0 && dx < -half * 0.3 && dx > -half * 0.7 && dy < -ry * 0.35 && dy > -ry * 0.72
        const isSpot = kind !== 0 && dy > -ry * 0.45 && dy < -ry * 0.1 && mod(dx, 4) === 0
        const isHem = dy >= 0 && mod(dx, 3) === 0
        c.dot(x + dx, y + dy, isHem || isRim || isShine ? lit : isSpot ? dark : body)
      }
    }
  })
}

function pine(c: Canvas, x: number, base: number, tall: number, body: number, lit: number, trunk: number): void {
  const step = Math.max(3, Math.round(tall / 5))

  for (let j = 0; j < tall; j++) {
    const tier = Math.floor(j / step)
    const half = Math.floor((j % step) * 0.75 + tier * 0.85)

    for (let dx = -half; dx <= half; dx++) {
      const isLit = dx > 0 && dx >= half - 1 && j % step > 0
      c.dot(x + dx, base - tall + j, isLit ? lit : body)
    }
  }
  c.dot(x, base, trunk)
  c.dot(x, base + 1, trunk)
}

const DEER = [
  '.b.b......',
  '..bb......',
  '.aaa......',
  '.aaaa.....',
  '...aa.....',
  '...aaaaaab',
  '...aaaaaa.',
  '...aaaaaa.',
  '...a.a.aa.',
  '...a.a..a.',
  '...a.a..a.',
]
const DEER_GRAZING = [
  '..........',
  '..........',
  '..........',
  '..........',
  '....aaaaab',
  '...aaaaaa.',
  '..aaaaaaa.',
  '.aaaaaaaa.',
  'aa.a.a.aa.',
  'aabb.a..a.',
  '.b.a.a..a.',
]

const forest: Paint = (c, t, mode, level) => {
  const p = tune(PALETTES.forest[mode], mode, level)
  const { width: w, height: h } = c
  const floor = h - FOOT

  if (mode === 'dark') {
    stars(c, t, Math.floor(w / 5), h * 0.5, p.star, p.skyShade)
  } else {
    birds(c, t, h * 0.16, p.bird)
  }
  skyLight(c, Math.floor(w * 0.68), Math.floor(h * 0.16), Math.max(4, Math.min(7, Math.round(h * 0.07))), mode, p.sky, p.skyShade)

  // Two rows of far trees rise toward the right.
  const row = (gap: number, seed: number, low: number, high: number, base: number, body: number, lit: number) => {
    for (let i = 0; i * gap < w + gap; i++) {
      const x = Math.floor(i * gap + hash(i + seed) * gap * 0.8)
      const rise = 0.55 + (x / w) * 0.45
      const tall = Math.round((low + hash(i * 3 + seed) * (high - low)) * h * rise)
      pine(c, x, base, Math.max(5, tall), body, lit, body)
    }
  }
  row(6, 40, 0.2, 0.32, floor - 3, p.far, p.far)
  row(11, 90, 0.18, 0.3, floor - 1, p.mid, p.mid)

  // Mist slides between the rows.
  for (let i = 0; i < 5; i++) {
    const x = drift(hash(i + 60) * w, i % 2 ? 0.6 : -0.45, t, w, 34)
    const y = Math.floor(floor - 8 - i * 2.4)

    for (let k = 0; k < 30; k++) {
      if ((k + y) % 2 === 0) {
        c.dot(x + k, y, p.mist)
      }
    }
  }

  for (const [at, size] of [[0.02, 0.3], [0.79, 0.4], [0.97, 0.52], [0.88, 0.6]] as const) {
    pine(c, Math.floor(at * w), floor, Math.round(size * h), p.near, p.nearLit, p.trunk)
  }

  const isGrazing = mod(t, 34) > 21
  c.sprite(Math.floor(w * 0.6), floor - 10, isGrazing ? DEER_GRAZING : DEER, { a: p.fur, b: p.furLit })

  for (let x = 0; x < w; x++) {
    c.dot(x, floor + 1, p.soilLit)

    if (hash(x * 3) > 0.72) {
      c.dot(x, floor, p.soilLit)
    }
    for (let y = floor + 2; y < h; y++) {
      if (y === floor + 2 || hash(x * 11 + y * 97) > 0.96) {
        c.dot(x, y, p.soil)
      }
    }
  }

  // Fireflies by night, falling leaves by day.
  for (let i = 0; i < 12; i++) {
    if (mode === 'dark') {
      const x = (0.25 + hash(i * 17) * 0.73) * w + Math.sin(t * 0.21 + i * 1.7) * 7
      const y = floor - 4 - hash(i * 23) * h * 0.42 + Math.sin(t * 0.33 + i * 2.9) * 4
      const glow = Math.sin(t * 0.8 + i * 2.2)

      if (glow > -0.35) {
        c.dot(x, y, glow > 0.55 ? p.glow : glow > 0.1 ? p.glowMid : p.glowLow)
      }
      if (glow > 0.75) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          c.dot(x + dx, y + dy, p.glowLow)
        }
      }
    } else if (i < 9) {
      const y = mod(hash(i * 5) * h + t * (1.3 + hash(i) * 0.9), floor)
      const x = mod(hash(i * 29) * w - y * 0.35 + Math.sin(t * 0.9 + i) * 3, w)
      const isFlat = Math.sin(t * 1.3 + i) > 0
      c.dot(x, y, p.glow)
      c.dot(x + 1, y + (isFlat ? 0 : 1), p.glowMid)
    }
  }
}

const CRAB = ['b.....b', '.b.a.b.', '..aaa..', '.aaaaa.']

const beach: Paint = (c, t, mode, level) => {
  const p = tune(PALETTES.beach[mode], mode, level)
  const { width: w, height: h } = c
  const floor = h - FOOT
  const horizon = Math.floor(h * 0.47)
  const shore = floor - Math.max(10, Math.floor(h * 0.16))
  const lightX = Math.floor(w * 0.6)

  if (mode === 'dark') {
    stars(c, t, Math.floor(w / 4), horizon - 4, p.star, p.skyShade)
  } else {
    birds(c, t, h * 0.14, p.bird)
  }
  skyLight(c, lightX, Math.floor(h * 0.22), Math.max(4, Math.min(8, Math.round(h * 0.08))), mode, p.sky, p.skyShade)

  // The sea: short strokes that slide, sparse far out and longer near the shore.
  for (let x = 0; x < w; x++) {
    if (mod(x, 9) < 7) {
      c.dot(x, horizon, p.sea)
    }
  }
  for (let y = horizon + 2; y < shore; y += 2) {
    const near = (y - horizon) / (shore - horizon)
    const gap = 9 + Math.floor(near * 9)
    const slide = t * (0.5 + near * 0.9) * (y % 4 === 0 ? 1 : -0.6) + Math.sin(t * 0.3 + y) * 1.5

    for (let i = -1; i * gap < w + gap; i++) {
      // A stroke keeps its own number as it slides, so none jumps.
      const id = i - Math.floor(slide / gap)
      const x = i * gap + hash(id + y * 57) * 5 + mod(slide, gap)
      const long = 2 + Math.floor(near * 5 * hash(y * 3 + 1) + near * 2)
      c.span(x, x + long, y, hash(id * 3 + y) > 0.6 ? p.seaLit : p.sea)
    }
    // The light lies on the water in broken pieces.
    const wide = 1 + near * 5
    const shift = Math.sin(t * 0.9 + y * 0.8) * (1 + near * 2)

    if (Math.sin(t * 0.7 + y * 1.9) > -0.45) {
      c.span(lightX + shift - wide / 2, lightX + shift + wide / 2, y, p.glint)
    }
  }

  // Each wave runs up the sand and draws back, and the sand stays wet a while.
  const run = Math.sin(t * 0.42)

  for (let x = 0; x < w; x++) {
    const curl = Math.sin(x * 0.11 + t * 0.1) * 1.3 + Math.sin(x * 0.27 - t * 0.07) * 0.7
    const edge = Math.round(shore + 1 + run * 2.4 + curl)
    const wetTo = Math.round(shore + 4.6 + curl)

    for (let y = shore - 2; y < edge; y++) {
      if (y === edge - 3 ? mod(x + Math.floor(t * 0.6), 7) < 3 : y % 3 === 0 && mod(x + y * 5, 8) < 3) {
        c.dot(x, y, p.seaLit)
      }
    }
    c.dot(x, edge, p.foam)

    if (Math.sin(t * 0.6 + hash(x) * 6.3) > 0.55) {
      c.dot(x, edge - 1, p.foam)
    }
    for (let y = edge + 1; y < h; y++) {
      if (y <= wetTo) {
        if ((x + y) % 2 === 0) {
          c.dot(x, y, p.wet)
        }
      } else if (hash(x * 13 + y * 71) > (y < floor ? 0.72 : 0.97)) {
        c.dot(x, y, hash(x + y * 3) > 0.7 ? p.sandLit : p.sand)
      }
    }
  }

  const boatX = drift(w * 0.3, 0.5, t, w, 10)
  const bob = Math.sin(t * 0.8) > 0.3 ? 1 : 0
  c.sprite(boatX, horizon - 7 + bob, ['...a...', '...aa..', '..aaaa.', '..aaaaa', '...b...', 'bbbbbbb', '.bbbbb.'], { a: p.sail, b: p.hull })

  // The palm leans in from the right.
  const tall = Math.floor(h * 0.44)
  const rootX = Math.floor(w * 0.93)
  const rootY = floor - 2
  const lean = Math.sin(t * 0.35) * 0.9
  const trunkX = (j: number) => rootX - (j / tall) ** 1.7 * tall * 0.3 + lean * (j / tall) ** 2

  for (let j = 0; j <= tall; j++) {
    const x = trunkX(j)
    c.dot(x, rootY - j, j % 4 === 0 ? p.trunkLit : p.trunk)
    c.dot(x + 1, rootY - j, p.trunk)

    if (j < tall * 0.25) {
      c.dot(x + 2, rootY - j, p.trunk)
    }
  }
  const topX = trunkX(tall)
  const topY = rootY - tall
  const long = Math.max(9, Math.min(17, Math.floor(h * 0.18)))
  ;[[-1, 0.15, 0.052], [1, 0.1, 0.055], [-0.85, 0.62, 0.05], [0.85, 0.55, 0.055], [-0.5, 0.05, 0.075], [0.55, 0.05, 0.08]].forEach(
    ([dx = 0, up = 0, fall = 0], i) => {
      const sway = Math.sin(t * 0.6 + i * 1.1) * 0.06

      for (let j = 0; j < long; j += 0.5) {
        const x = topX + dx * j
        const y = topY - (up + sway) * j + fall * j * j

        // Leaflets hang from every other pixel.
        if (j > 2 && j < long - 1 && Math.floor(x) % 2 === 0) {
          c.dot(x, y + 1, p.leaf)
          c.dot(x, y + 2, p.leaf)
        }
        c.dot(x, y, p.leafLit)
      }
    },
  )
  c.dot(topX - 1, topY + 2, p.trunkLit)
  c.dot(topX + 1, topY + 3, p.trunkLit)

  // The crab goes a little way, stops, and comes back.
  const turn = Math.sin(t * 0.13)
  const crabX = w * 0.7 + Math.max(-0.6, Math.min(0.6, turn)) * w * 0.11
  const isWalking = Math.abs(turn) < 0.6
  const step = isWalking && Math.sin(t * 7) > 0
  c.sprite(crabX, floor - 6, [...CRAB, step ? 'a.a.a.a' : '.a.a.a.'], { a: p.crab, b: p.crabLit })
  c.sprite(Math.floor(w * 0.52), floor - 4, ['.a.', 'aaa', 'a.a'], { a: p.shell })
}

const water: Paint = (c, t, mode, level) => {
  const p = tune(PALETTES.water[mode], mode, level)
  const { width: w, height: h } = c

  // The net of light on the water: the borders between slowly moving points.
  const size = 21
  const across = Math.ceil(w / size) + 2
  const down = Math.ceil(h / size) + 2
  const spotX = new Float32Array(across * down)
  const spotY = new Float32Array(across * down)

  for (let i = 0; i < across * down; i++) {
    const col = (i % across) - 1
    const row = Math.floor(i / across) - 1
    const pace = 0.16 + hash(i * 3) * 0.14
    spotX[i] = (col + 0.5 + Math.sin(t * pace + hash(i) * 6.3) * 0.36) * size
    spotY[i] = (row + 0.5 + Math.cos(t * pace * 0.9 + hash(i * 7) * 6.3) * 0.36) * size
  }
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / size) + 1

    for (let x = 0; x < w; x++) {
      const col = Math.floor(x / size) + 1
      let first = 1e9
      let second = 1e9

      for (let r = Math.max(0, row - 1); r <= row + 1 && r < down; r++) {
        for (let k = Math.max(0, col - 1); k <= col + 1 && k < across; k++) {
          const at = r * across + k
          const dx = spotX[at]! - x
          const dy = spotY[at]! - y
          const d = dx * dx + dy * dy

          if (d < first) {
            second = first
            first = d
          } else if (d < second) {
            second = d
          }
        }
      }
      const gap = Math.sqrt(second) - Math.sqrt(first)

      // Left of the middle the net wears thin, so words there have calm around them.
      if (gap < 1.05 && hash((x >> 2) * 41 + (y >> 1) * 89) < 0.3 + (x / w) * 0.9) {
        // Where three borders meet the light gathers.
        c.dot(x, y, first > size * size * 0.42 ? p.webLit : p.web)
      }
    }
  }

  // Now and then a drop, and its rings.
  for (let i = 0; i < 3; i++) {
    const beat = 11 + i * 4
    const age = mod(t + i * 5, beat)
    const turn = Math.floor((t + i * 5) / beat)
    const x = (0.35 + hash(turn * 7 + i) * 0.6) * w
    const y = (0.1 + hash(turn * 13 + i * 3) * 0.7) * h

    for (let k = 0; k < 2; k++) {
      const r = (age - k * 1.3) * 2.6
      const fade = r / 17

      if (r > 0.5 && fade < 1) {
        const steps = Math.ceil(r * 7)

        for (let s = 0; s < steps; s++) {
          if (hash(s + turn * 5) > fade * 0.9) {
            const angle = (s / steps) * Math.PI * 2
            c.dot(x + Math.cos(angle) * r, y + Math.sin(angle) * r * 0.8, fade < 0.5 ? p.ring : p.ringLow)
          }
        }
      }
    }
  }

  // Koi: discs along the way each one has just swum.
  const shape = [1, 1.6, 2.1, 2.3, 2.3, 2.2, 2.1, 1.9, 1.7, 1.5, 1.3, 1.1, 0.9, 0.7, 0.5]
  const ways = [[0.6, 0.27, 0.13, 0.14], [0.76, 0.58, 0.11, 0.17], [0.47, 0.62, 0.12, 0.13]] as const
  ways.forEach(([fx, fy, rx, ry], i) => {
    const ax = Math.max(14, rx * w)
    const ay = Math.max(9, ry * h)
    const path = (s: number): readonly [number, number] => [
      fx * w + Math.cos(s) * ax + Math.sin(s * 0.31 + i) * 5,
      fy * h + Math.sin(s) * ay + Math.cos(s * 0.23 + i) * 3,
    ]
    const way = i === 1 ? -1 : 1
    const main = i === 1 ? p.koi2 : p.koi
    const patch = i === 1 ? p.koi2Lit : p.koiLit
    let s = way * t * (0.085 + i * 0.012) + i * 2.4
    let [x, y] = path(s)

    shape.forEach((half, j) => {
      const [bx, by] = path(s - way * 0.02)
      const long = Math.hypot(x - bx, y - by) || 1
      const nx = -(y - by) / long
      const ny = (x - bx) / long
      const wag = Math.sin(t * 2.2 - j * 0.42) * (j / 15) * 1.8
      const px = x + nx * wag
      const py = y + ny * wag

      // Fins under the body, the tail a small fan.
      if (j === 4 || j === 5) {
        for (let k = 2; k < 4.5; k += 0.5) {
          c.dot(px + nx * k - (x - bx) / long * (k - 2), py + ny * k - (y - by) / long * (k - 2), p.koiFin)
          c.dot(px - nx * k - (x - bx) / long * (k - 2), py - ny * k - (y - by) / long * (k - 2), p.koiFin)
        }
      }
      if (j === shape.length - 1) {
        for (let k = 0; k < 5; k += 0.5) {
          for (const side of [-0.6, -0.3, 0.3, 0.6]) {
            c.dot(px - ((x - bx) / long) * k + nx * side * k, py - ((y - by) / long) * k + ny * side * k, p.koiFin)
          }
        }
      }
      const color = j === 0 || (j > 3 && j < 7) || (j > 9 && j < 12) ? patch : main
      c.disc(Math.round(px), Math.round(py), half, color)
      s -= (way * 0.02) / long
      ;[x, y] = path(s)
    })
  })

  const pads = [[0.93, 0.2, 7], [0.85, 0.09, 5], [0.97, 0.4, 4], [0.94, 0.72, 6], [0.85, 0.77, 4], [0.04, 0.76, 5]] as const
  pads.forEach(([fx, fy, r], i) => {
    const x = Math.round(fx * w + Math.sin(t * 0.17 + i) * 1.2)
    const y = Math.round(fy * h + Math.sin(t * 0.23 + i * 2) * 1)
    const cut = i * 1.3 + 0.6

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dy * 1.15)
        const angle = mod(Math.atan2(dy, dx) - cut, Math.PI * 2)

        if (d <= r && (angle > 0.55 || d < 1)) {
          const isVein = d < r - 1 && mod(angle, 1.05) < 0.16
          c.dot(x + dx, y + dy, d > r - 1.1 || isVein ? p.padLit : p.pad)
        }
      }
    }
    if (i === 0 || i === 3) {
      c.sprite(x - 3, y - 3, ['..a.a..', 'a.aba.a', '.abbba.', '..aba..'], { a: p.bloom, b: p.bloomLit })
    }
  })
}

const snow: Paint = (c, t, mode, level) => {
  const p = tune(PALETTES.snow[mode], mode, level)
  const { width: w, height: h } = c
  const floor = h - FOOT

  if (mode === 'dark') {
    stars(c, t, Math.floor(w / 5), h * 0.45, p.star, p.cap)
  }
  // Northern lights: a hanging curtain of rays, open weave.
  for (let x = Math.floor(w * 0.22); x < w; x++) {
    const top = h * 0.1 + Math.sin(x * 0.04 + t * 0.11) * h * 0.045 + Math.sin(x * 0.1 - t * 0.08) * 1.5
    const ray = Math.sin(x * 0.52 + Math.sin(x * 0.06 + t * 0.1) * 5) * 0.5 + Math.sin(x * 0.047 - t * 0.13)
    const long = h * (0.1 + ray * 0.055)

    for (let j = 0; j < long; j++) {
      const y = Math.floor(top + j)

      if ((x + y) % 2 === 0) {
        const k = j / long
        c.dot(x, y, k < 0.35 ? p.auroraTop : k < 0.75 ? p.aurora : p.auroraLit)
      }
    }
  }

  // Peaks, snow on their upper part.
  for (const [fx, tall, slope] of [[0.5, 0.3, 0.75], [0.98, 0.46, 0.8], [0.76, 0.4, 0.7]] as const) {
    const peakX = Math.floor(fx * w)
    const height = Math.floor(tall * h)
    const base = floor - 2

    for (let j = 0; j < height; j++) {
      const half = Math.floor(j / slope + bumps(j * 3, fx * 9) * 0.8)

      for (let dx = -half; dx <= half; dx++) {
        const capTo = height * 0.3 + Math.abs(mod(dx, 8) - 4) - 1
        const isRight = dx > bumps(j * 4, fx * 5) * 1.5
        c.dot(peakX + dx, base - height + j, j < capTo && isRight ? p.cap : isRight ? p.peakLit : p.peak)
      }
    }
  }

  const line = (x: number) => floor - 1 - Math.round(bumps(x, 3) * 1.4 + (x / w) * 3)

  for (let i = 0; i < 9; i++) {
    const x = Math.floor([0.03, 0.1, 0.3, 0.56, 0.61, 0.67, 0.87, 0.92, 0.985][i]! * w)
    const tall = Math.round((0.12 + hash(i * 7) * 0.14) * h * (i < 3 ? 0.7 : 1))
    pine(c, x, line(x) + 1, Math.max(6, tall), p.pine, p.pineSnow, p.wall)
  }

  // The cabin, somebody home.
  const cx = Math.floor(w * 0.74)
  const cy = line(cx + 7) + 1
  const flicker = Math.sin(t * 1.1) + Math.sin(t * 1.7) > 1.2 ? p.lampLow : p.lamp

  for (let i = 0; i < 11; i++) {
    const age = mod(t * 1.1 + i * 2.2, 24)
    const x = cx + 11 + Math.sin(age * 0.32 + t * 0.12) * (0.6 + age * 0.12) + age * 0.16
    c.dot(x, cy - 13 - age, p.smoke)

    if (age > 6 && age < 18) {
      c.dot(x + 1, cy - 13 - age, p.smoke)
    }
  }
  c.sprite(cx, cy - 12, [
    '..........cc...',
    '......rr..ww...',
    '....rrrrrrww...',
    '..rrrrrrrrrrr..',
    'rrrrrrrrrrrrrrr',
    '.wvwvwvwvwvwvw.',
    '.wwwwwwwwwwwww.',
    '.vllvvvvvvllvv.',
    '.wllwwddwwllww.',
    '.vllvvddvvllvv.',
    '.wwwwwddwwwwww.',
    '.vvvvvddvvvvvv.',
  ], { c: p.cap, r: p.roof, w: p.wall, v: p.wallLit, l: flicker, d: p.lampLow })

  for (let x = 0; x < w; x++) {
    const top = line(x)

    for (let y = top; y < h; y++) {
      const depth = y - top

      if (depth === 0) {
        c.dot(x, y, p.groundLit)
      } else if (depth === 1 || (y < floor && (x + y) % 2 === 0) || hash(x * 17 + y * 83) > 0.97) {
        c.dot(x, y, depth < 3 ? p.ground : p.hill)
      }
    }
  }

  const flakes = Math.floor((w * h) / 330)

  for (let i = 0; i < flakes; i++) {
    const isNear = i % 3 === 0
    const y = mod(hash(i * 3) * h + t * (isNear ? 2.6 : 1.5), h)
    const x = mod(hash(i * 7 + 1) * w + Math.sin(t * 0.35 + i) * 3 + t * 0.4, w)
    c.dot(x, y, isNear ? p.flake : p.flakeLow)
  }
}

const space: Paint = (c, t, mode, level) => {
  const p = tune(PALETTES.space[mode], mode, level)
  const { width: w, height: h } = c

  // A band of dust from one corner to the other.
  for (let x = 0; x < w; x++) {
    const middle = h * (0.95 - (x / w) * 0.75) + Math.sin(x * 0.06) * 4

    for (let k = -9; k <= 9; k++) {
      const y = Math.floor(middle + k)

      if (hash(x * 19 + y * 113) > 0.72 + Math.abs(k) * 0.028) {
        c.dot(x, y, p.dust)
      }
    }
  }

  const count = Math.floor((w * h) / 150)

  for (let i = 0; i < count; i++) {
    const depth = hash(i * 3) < 0.25 ? 0.09 : 0.03
    const x = mod(hash(i * 5 + 2) * w - t * depth, w)
    const y = hash(i * 11 + 7) * h
    const beat = Math.sin(t * (0.3 + hash(i) * 0.5) + i)

    if (beat > -0.75) {
      const isBig = i % 17 === 0
      c.dot(x, y, isBig || beat > 0.9 ? p.starLit : i % 9 === 0 ? p.starWarm : p.star)

      if (isBig && beat > 0.2) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          c.dot(x + dx, y + dy, p.star)
        }
      }
    }
  }

  // The planet turns under its bands; the ring passes behind and in front.
  const r = Math.max(7, Math.min(15, Math.round(Math.min(w * 0.09, h * 0.17))))
  const px = Math.floor(w * 0.82)
  const py = Math.floor(h * 0.3)
  const ring = (isFront: boolean) => {
    for (const [size, color] of [[2.05, p.ringLow], [1.85, p.ring], [1.7, p.ring], [1.5, p.ringLow]] as const) {
      const steps = Math.ceil(r * 16)

      for (let s = 0; s < steps; s++) {
        const angle = (s / steps) * Math.PI * 2

        if (Math.sin(angle) > 0 === isFront) {
          const x = Math.cos(angle) * r * size
          const y = Math.sin(angle) * r * size * 0.24
          c.dot(px + x, py + y - x * 0.24, color)
        }
      }
    }
  }
  ring(false)

  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r + 1) {
        const across = dy + dx * 0.24 + Math.sin(dx * 0.3 + t * 0.22) * 0.9
        const light = (-dx - dy) / r
        const isBand = mod(across, 7) < 2.2
        const isEdge = light < -0.55 && (light < -0.85 || (dx + dy + 64) % 2 === 0)
        c.dot(px + dx, py + dy, isEdge ? p.bodyDark : light > 0.95 ? p.bodyLit : isBand ? p.band : p.body)
      }
    }
  }
  ring(true)

  // A moon goes round, and hides behind the planet.
  const turn = t * 0.07
  const mx = px + Math.cos(turn) * r * 2.7
  const my = py + Math.sin(turn) * r * 1.1 + r * 0.6

  if (Math.sin(turn) > 0 || Math.hypot(mx - px, my - py) > r * 2.1) {
    c.disc(mx, my, 2.4, p.moonDark)
    c.disc(mx - 0.6, my - 0.6, 1.5, p.moon)
  }

  // Someone out for a walk, on a long line.
  const ax = w * 0.62 + Math.sin(t * 0.06) * w * 0.05
  const ay = h * 0.64 + Math.sin(t * 0.1) * h * 0.05
  const arm = Math.sin(t * 0.5) > 0

  for (let j = 0; j < w * 0.2; j++) {
    if (j % 3 !== 2) {
      c.dot(ax + 7 + j, ay + 5 + Math.sin(j * 0.13 - t * 0.25) * 2.6 * Math.min(1, j / 8), p.suitDark)
    }
  }
  c.sprite(ax, ay, [
    '..aaaa..',
    '.aavvva.',
    '.aavvva.',
    '..aaaa..',
    arm ? 'a.aaaa.a' : '..aaaa..',
    arm ? '.aabbaa.' : 'aaabbaaa',
    '..aaaa..',
    '..aaaa..',
    '..a..a..',
    '.bb..bb.',
  ], { a: p.suit, b: p.suitDark, v: p.visor })

  // A comet about twice a minute, slow enough not to catch the eye.
  const age = mod(t, 31)
  const flight = Math.floor(t / 31)
  const x0 = w * (0.45 + hash(flight) * 0.5)

  if (age < 9) {
    for (let j = 16; j >= 0; j--) {
      c.dot(x0 - age * 9 + j, h * (0.04 + hash(flight + 5) * 0.3) + age * 3.2 - j * 0.36, j < 2 ? p.comet : j < 8 ? p.cometTail : p.cometEnd)
    }
  }
}

/** Calm on purpose: thin snow, one tree in the corner and a garland at the edge. */
const christmas: Paint = (c, t, mode, level, extras) => {
  const p = tune(PALETTES.christmas[mode], mode, level)
  const { width: w, height: h } = c
  const flakes = Math.floor((w * h) / SPARSE[extras.snow])
  const big = FLAKE_SIZES.indexOf(extras.size)

  for (let i = 0; i < flakes; i++) {
    const isNear = i % 4 === 0
    // The far ones are a size smaller, which gives the fall some depth.
    const shape = FLAKES[Math.max(0, isNear ? big : big - 1)]!
    const y = mod(hash(i * 3) * h + t * (isNear ? 1.5 : 0.9) * (0.8 + hash(i * 13) * 0.4), h)
    const x = mod(hash(i * 7 + 1) * w + Math.sin(t * 0.25 + i) * 1.8, w)
    for (const [dx, dy] of shape) {
      c.speck(x + dx / 2, y + dy / 2, isNear ? p.flake : p.flakeLow)
    }
  }

  // The tree stands on the prompt's top edge; a short window gets a small one.
  const base = extras.ground ?? h - TREE_FOOT
  const tall = Math.max(12, Math.min(30, Math.floor(h * 0.32)))

  if (w < 40) {
    return
  }
  garland(c, base - 1, t, mode, level)

  if (base - tall < 2) {
    return
  }
  const widest = Math.round(tall * 0.42)
  const x = Math.max(widest + 4, w - widest - GARLAND_WIDTH - 1)
  const top = base - tall - 2
  const tiers = tall < 20 ? 3 : 4
  const step = tall / tiers
  // Half the width of the tree on its j-th line: each tier flares and steps in.
  const half = (j: number) => {
    const tier = Math.min(tiers - 1, Math.floor(j / step))
    const down = (j - tier * step) / step
    const reach = widest * (0.45 + (0.55 * (tier + 1)) / tiers)

    return Math.round(reach * (0.35 + 0.65 * down))
  }

  for (let j = 0; j < tall; j++) {
    const wide = half(j)
    const isHem = j + 1 >= tall || half(j + 1) < wide

    for (let dx = -wide; dx <= wide; dx++) {
      const isLit = dx < 0 && dx <= -wide + 1
      // Needles catch the light here and there, and leave hollows elsewhere.
      const grain = hash(j * 53 + dx * 17 + 9)
      const body = grain > 0.83 ? p.needleLit : grain < 0.16 ? p.needleDark : p.needle
      // In the shade right under the tier above.
      const isUnder = j >= step && j - Math.floor(j / step) * step < 1
      c.dot(x + dx, top + j, isHem ? p.needleDark : isLit ? p.needleLit : isUnder ? p.needleDeep : body)
    }
    if (isHem) {
      // Snow lies on the tips, and a few twigs hang below them.
      for (const side of [-1, 1]) {
        c.dot(x + side * wide, top + j, p.snow)
        c.dot(x + side * (wide - 1), top + j - 1, p.snow)
      }
      for (let dx = -wide + 1; dx < wide; dx += 3) {
        if (Math.abs(dx) > half(Math.min(tall - 1, j + 1))) {
          c.dot(x + dx, top + j + 1, p.needleDeep)
        }
      }
    }
  }
  c.span(x - 1, x + 1, top + tall, p.trunk)
  c.span(x - 1, x + 1, top + tall + 1, p.trunk)
  c.dot(x - 1, top + tall, p.trunkLit)
  c.dot(x - 1, top + tall + 1, p.trunkLit)

  // Yellow lights: strands that sag across the tree, each lamp breathing slowly.
  for (let strand = 0; strand < tiers; strand++) {
    const from = (strand + 0.45) * step
    const wide = half(Math.floor(from))

    for (let dx = -wide; dx <= wide; dx += 2) {
      const across = wide === 0 ? 0 : (dx + wide) / (wide * 2)
      const j = Math.floor(from + across * step * 0.25 + Math.sin(across * Math.PI) * 1.4)

      if (j < tall && Math.abs(dx) <= half(j)) {
        const isDim = Math.sin(t * 0.7 + hash(strand * 31 + dx) * 6.3) < -0.55
        c.dot(x + dx, top + j, isDim ? p.lampLow : p.lamp)
      }
    }
  }

  // Red baubles between the strands.
  for (let tier = 0; tier < tiers; tier++) {
    const j = Math.floor((tier + 0.9) * step) - 1
    const wide = half(Math.min(tall - 1, j)) - 1
    const count = tier + 1

    for (let i = 0; i < count; i++) {
      const at = count === 1 ? (tier % 2 ? -0.3 : 0.3) : (i / (count - 1)) * 1.6 - 0.8
      const bx = x + Math.round(at * wide)
      const by = top + j - (i % 2)
      c.dot(bx, by, p.bauble)
      c.dot(bx + 1, by, p.baubleDark)
      c.dot(bx, by - 1, p.baubleLit)
      c.dot(bx + 1, by - 1, p.bauble)
    }
  }

  c.sprite(x - 2, top - 4, ['..a..', 'aabaa', '.aaa.', '.a.a.'], { a: p.star, b: p.flake })
  // The star shines a little.
  for (const [dx, dy] of [[-4, -4], [4, -4], [-4, 0], [4, 0]] as const) {
    if (Math.sin(t * 0.9 + dx + dy) > -0.3) {
      c.speck(x + dx, top + dy, p.lampLow)
    }
  }

  // Two presents with bows, and a little snow around the foot.
  c.sprite(x - widest + 1, base - 5, ['.b.b.', '..b..', 'aabaa', 'bbbbb', 'aabaa'], { a: p.gift, b: p.ribbon })
  c.sprite(x + 3, base - 4, ['b..b', '.bb.', 'abba', 'abba'], { a: p.gift2, b: p.ribbon })

  for (let dx = -widest - 4; dx <= widest + 4; dx++) {
    const rise = Math.abs(dx) < widest ? 1 : 0

    for (let y = base - rise; y <= base; y++) {
      c.dot(x + dx, y, y === base - rise ? p.driftLit : p.drift)
    }
  }
}

export const SCENES = { jellyfish, forest, beach, water, snow, space, christmas }
export type SceneName = keyof typeof SCENES
export const SCENE_NAMES = Object.keys(SCENES) as SceneName[]

export function drawScene(
  name: SceneName,
  c: Canvas,
  t: number,
  mode: Mode,
  level: Level,
  extras: Extras = PLAIN,
): Canvas {
  c.clear()
  SCENES[name](c, t, mode, level, extras)

  return c
}
