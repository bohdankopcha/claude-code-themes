// A pixel canvas for the terminal: one cell holds two square pixels, drawn with
// half blocks. A pixel is 0xRRGGBB, or EMPTY where the terminal shows through.

export const EMPTY = -1
const DEFAULT_COLOR = 0x01000000
const SPACE = 0x20
const UPPER = 0x2580
const LOWER = 0x2584
const FULL = 0x2588
const BRAILLE = 0x2800
const BRAILLE_DOTS = [[0x01, 0x02, 0x04, 0x40], [0x08, 0x10, 0x20, 0x80]] as const

export type Mode = 'dark' | 'light'

/** A steady pseudo-random number in 0..1 for a whole number. */
export function hash(n: number): number {
  let x = Math.imul(n + 0x9e3779b9, 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)

  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

export function mod(a: number, b: number): number {
  return ((a % b) + b) % b
}

/** `a` moved toward `b`: 0 is `a`, 1 is `b`. */
export function mix(a: number, b: number, amount: number): number {
  const k = Math.min(1, Math.max(0, amount))
  const part = (shift: number) => {
    const from = (a >> shift) & 255
    const to = (b >> shift) & 255

    return Math.round(from + (to - from) * k) << shift
  }

  return part(16) | part(8) | part(0)
}

function luma(c: number): number {
  return ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11
}

export class Canvas {
  readonly pixels: Int32Array
  readonly height: number
  /** One character in a cell, for what is finer than a pixel. Pixels win. */
  readonly glyphs = new Map<number, readonly [code: number, color: number]>()

  constructor(
    readonly width: number,
    readonly rows: number,
  ) {
    this.height = rows * 2
    this.pixels = new Int32Array(width * this.height).fill(EMPTY)
  }

  clear(): void {
    this.pixels.fill(EMPTY)
    this.glyphs.clear()
  }

  /**
   * A small dot at a place finer than a pixel: braille has two columns and four
   * rows to a cell, so what falls slowly does not jump from cell to cell.
   */
  speck(x: number, y: number, color: number): void {
    const half = Math.floor(x * 2)
    const quarter = Math.floor(y * 2)
    const col = Math.floor(half / 2)
    const row = Math.floor(quarter / 4)

    if (col >= 0 && row >= 0 && col < this.width && row < this.rows) {
      const bit = BRAILLE_DOTS[half - col * 2]?.[quarter - row * 4] ?? 0
      const at = row * this.width + col
      this.glyphs.set(at, [(this.glyphs.get(at)?.[0] ?? BRAILLE) | bit, color])
    }
  }

  /** One character in the cell at `col` and `row`. */
  glyph(col: number, row: number, char: string, color: number): void {
    if (col >= 0 && row >= 0 && col < this.width && row < this.rows) {
      this.glyphs.set(row * this.width + col, [char.charCodeAt(0), color])
    }
  }

  dot(x: number, y: number, color: number): void {
    const px = Math.floor(x)
    const py = Math.floor(y)

    if (px >= 0 && py >= 0 && px < this.width && py < this.height) {
      this.pixels[py * this.width + px] = color
    }
  }

  /** From x0 up to and with x1. */
  span(x0: number, x1: number, y: number, color: number): void {
    for (let x = Math.floor(x0); x <= Math.floor(x1); x++) {
      this.dot(x, y, color)
    }
  }

  disc(cx: number, cy: number, r: number, color: number): void {
    for (let dy = -Math.ceil(r); dy <= r; dy++) {
      const half = r * r - dy * dy

      if (half >= 0) {
        const w = Math.sqrt(half)
        this.span(Math.round(cx - w), Math.round(cx + w), Math.round(cy) + dy, color)
      }
    }
  }

  /** Rows of characters, each a color of `colors`; any other is see-through. */
  sprite(
    x: number,
    y: number,
    art: readonly string[],
    colors: Readonly<Record<string, number>>,
    isFlipped = false,
  ): void {
    art.forEach((line, dy) => {
      for (let dx = 0; dx < line.length; dx++) {
        const color = colors[line[isFlipped ? line.length - 1 - dx : dx] ?? '']

        if (color !== undefined) {
          this.dot(Math.floor(x) + dx, Math.floor(y) + dy, color)
        }
      }
    })
  }

  /**
   * The cells a Raster takes: [code point, foreground, background] each.
   *
   * Between two words the terminal can show a cell's background but not its
   * glyph. So a background is set only where two colors share a cell, and it is
   * the one nearer the terminal's own ground: the gap stays quiet.
   */
  toCells(mode: Mode): Uint32Array {
    const { width, rows, pixels } = this
    const cells = new Uint32Array(width * rows * 3)

    for (let row = 0; row < rows; row++) {
      for (let x = 0; x < width; x++) {
        const top = pixels[row * 2 * width + x] ?? EMPTY
        const bottom = pixels[(row * 2 + 1) * width + x] ?? EMPTY
        let glyph = SPACE
        let front = DEFAULT_COLOR
        let back = DEFAULT_COLOR

        if (top !== EMPTY && top === bottom) {
          glyph = FULL
          front = top
        } else if (top !== EMPTY && bottom !== EMPTY) {
          const isTopFront = luma(top) > luma(bottom) === (mode === 'dark')
          glyph = isTopFront ? UPPER : LOWER
          front = isTopFront ? top : bottom
          back = isTopFront ? bottom : top
        } else if (top !== EMPTY) {
          glyph = UPPER
          front = top
        } else if (bottom !== EMPTY) {
          glyph = LOWER
          front = bottom
        }

        const speck = glyph === SPACE ? this.glyphs.get(row * width + x) : undefined

        if (speck) {
          ;[glyph, front] = speck
        }
        const at = (row * width + x) * 3
        cells[at] = glyph
        cells[at + 1] = front
        cells[at + 2] = back
      }
    }

    return cells
  }
}

export function encode(cells: Uint32Array): string {
  const bytes = new Uint8Array(cells.buffer) as Uint8Array & { toBase64?: () => string }

  if (typeof bytes.toBase64 === 'function') {
    return bytes.toBase64()
  }
  let text = ''

  for (let at = 0; at < bytes.length; at += 8190) {
    text += btoa(String.fromCharCode(...bytes.subarray(at, at + 8190)))
  }

  return text
}
