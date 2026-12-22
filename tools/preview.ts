// Renders the scenes to PNG as the terminal would show them, words included.
//   bun tools/preview.ts <out folder> [columns] [rows] [level]
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'

import { Canvas } from '../pixel-scenes/hooks/canvas'
import type { Mode } from '../pixel-scenes/hooks/canvas'
import type { Level } from '../pixel-scenes/hooks/palettes'
import { drawScene, SCENE_NAMES } from '../pixel-scenes/hooks/scenes'

const [out = 'preview', columns = '150', rows = '44', level = 'normal'] = process.argv.slice(2)
const W = Number(columns)
const R = Number(rows)
const CW = 6
const CH = 12
const GROUND = { dark: 0x121212, light: 0xffffff }
const INK = { dark: 0xc8c5b8, light: 0x393a34 }

function png(width: number, height: number, rgb: Uint8Array): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const size = Buffer.alloc(4)
    const sum = Buffer.alloc(4)
    size.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc32(body))

    return Buffer.concat([size, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 2, 0, 0, 0], 8)
  const raw = Buffer.alloc((width * 3 + 1) * height)

  for (let y = 0; y < height; y++) {
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1)
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// Stand-in words: which cells of a session hold a letter.
const WORDS = [
  '> add a retry to the upload client', '', '⏺ The client gives up on the first 503, so I will add a backoff there and cover it with a test.', '',
  '⏺ Read(src/upload/client.ts)', '  ⎿  Read 142 lines', '', '⏺ Update(src/upload/client.ts)', '  ⎿  Added 14 lines, removed 3 lines',
  '      41    const response = await send(request)', '      42 -  if (!response.ok) throw new UploadError(response)',
  '      42 +  if (response.status === 503 && attempt < LIMIT) {', '      43 +    await sleep(backoff(attempt))', '      44 +  }', '',
  '⏺ Bash(npm test)', '  ⎿  Tests: 48 passed, 48 total', '', '⏺ Uploads now retry up to four times on a 503, and all 48 tests pass.',
]

function shot(canvas: Canvas, mode: Mode, isTalking: boolean): Uint8Array {
  const width = W * CW
  const rgb = new Uint8Array(width * R * CH * 3)
  const cells = canvas.toCells(mode)
  const text = Array.from({ length: R }, (_, y) => {
    const line = isTalking ? (WORDS[y - 1] ?? '') : ''
    const isRule = y === R - 5 || y === R - 3

    return isRule ? '─'.repeat(W) : y === R - 4 ? '> ' : line
  })
  const fill = (x: number, y: number, from: number, to: number, color: number) => {
    for (let py = y * CH + from; py < y * CH + to; py++) {
      for (let px = x * CW; px < (x + 1) * CW; px++) {
        rgb.set([color >> 16, (color >> 8) & 255, color & 255], (py * width + px) * 3)
      }
    }
  }

  for (let y = 0; y < R; y++) {
    for (let x = 0; x < W; x++) {
      const [glyph = 32, front = 0, back = 0] = cells.subarray((y * W + x) * 3)
      const isWord = (at: number) => (text[y]?.[at] ?? ' ') !== ' '
      const ground = back === 0x01000000 || isWord(x) ? GROUND[mode] : back
      fill(x, y, 0, CH, ground)

      if (isWord(x)) {
        fill(x, y, text[y]![x] === '─' ? 5 : 3, text[y]![x] === '─' ? 6 : 9, INK[mode])
      } else if (!isWord(x - 1) && !isWord(x + 1) && glyph !== 32) {
        // A braille speck (falling snow) is a small dot, not a block.
        if ((glyph >= 0x2800 && glyph <= 0x28ff) || glyph === 0x25cf) {
          fill(x, y, 5, 7, front)
        } else {
          fill(x, y, glyph === 0x2584 ? CH / 2 : 0, glyph === 0x2580 ? CH / 2 : CH, front)
        }
      }
    }
  }

  return rgb
}

mkdirSync(out, { recursive: true })

for (const name of SCENE_NAMES) {
  for (const mode of ['dark', 'light'] as const) {
    const canvas = new Canvas(W, R)
    const started = performance.now()

    for (let i = 0; i < 60; i++) {
      drawScene(name, canvas, 40 + i / 6, mode, level as Level).toCells(mode)
    }
    const each = (performance.now() - started) / 60
    drawScene(name, canvas, 47, mode, level as Level)
    writeFileSync(join(out, `${name}-${mode}.png`), png(W * CW, R * CH, shot(canvas, mode, false)))
    writeFileSync(join(out, `${name}-${mode}-chat.png`), png(W * CW, R * CH, shot(canvas, mode, true)))
    console.log(name, mode, `${each.toFixed(2)} ms a frame`)
  }
}
