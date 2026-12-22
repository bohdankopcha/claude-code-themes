import type { CommandRunInput, On } from 'claude-code'
import { describe, expect, mock, test } from 'claude-code/testing'

import { Canvas, EMPTY } from '../hooks/canvas'
import { garland, GARLAND_WIDTH } from '../hooks/garland'
import { drawScene, SCENE_NAMES } from '../hooks/scenes'

const UNDERLAY = {
  plugin: 'pixel-scenes',
  surface: 'terminal',
  component: 'Underlay',
  requestId: 'site:underlay',
  props: { columns: 120, rows: 40, isWorking: false, view: {} },
} as const

type World = { stored: Record<string, unknown>; blits: { cells?: string; columns?: number; rows?: number }[]; theme: string }

/** The engine beneath the mod, from memory. */
function world(on: On, theme: string, stored: Record<string, unknown> = {}): World & { clock: ReturnType<typeof mock.clock> } {
  const all: World = { stored, blits: [], theme }
  on('store.get', (_, e) => ({ value: all.stored[e.key] }) as never)
  on('store.set', (_, e) => {
    all.stored[e.key] = e.value

    return { value: undefined } as never
  })
  on('config.list', () => ({ value: [{ key: 'theme', value: all.theme }] }) as never)
  on('command.register', () => ({ value: { command: 'scene' } }))
  on('ui.invalidate', () => ({ value: undefined }) as never)
  on('ui.blit', (_, e) => {
    all.blits.push(e as never)

    return { value: {} } as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  return Object.assign(all, { clock: mock.clock(on) })
}

const scene = (args: string) => ({ command: 'scene', args }) as CommandRunInput

const START = { cwd: '/', surface: 'terminal', isInteractive: true } as const

describe('drawing', () => {
  test('every scene fits any window, in both modes, and leaves most of it bare', () => {
    for (const name of SCENE_NAMES) {
      for (const mode of ['dark', 'light'] as const) {
        for (const [columns, rows] of [[1, 1], [40, 10], [80, 24], [150, 44], [400, 100]] as const) {
          const canvas = drawScene(name, new Canvas(columns, rows), 50, mode, 'normal')
          expect(canvas.toCells(mode).length).toBe(columns * rows * 3)

          if (columns >= 150) {
            const painted = canvas.pixels.filter(pixel => pixel !== EMPTY).length
            expect(painted > 0).toBe(true)
            expect(painted / canvas.pixels.length < 0.5).toBe(true)
          }
        }
      }
    }
  })
})

describe('christmas', () => {
  const draw = (extras: Parameters<typeof drawScene>[5]) =>
    drawScene('christmas', new Canvas(160, 46), 50, 'dark', 'normal', extras)

  test('the tree stands on the row it is given', () => {
    for (const ground of [75, 71]) {
      const { pixels, width } = draw({ snow: 'medium', size: 'small', ground })
      const last = pixels.reduce((row, pixel, at) => (pixel === EMPTY ? row : Math.floor(at / width)), 0)
      expect(last).toBe(ground)
    }
  })

  test('the garland is full, keeps to the right edge and ends above the prompt', () => {
    const canvas = new Canvas(160, 46)
    expect(garland(canvas, 74, 50, 'dark', 'normal') >= 16).toBe(true)

    canvas.pixels.forEach((pixel, at) => {
      if (pixel !== EMPTY) {
        expect(at % 160 >= 160 - GARLAND_WIDTH && Math.floor(at / 160) < 74).toBe(true)
      }
    })
  })

  test('some baubles pulse', () => {
    const at = (t: number) => {
      const canvas = new Canvas(160, 46)
      garland(canvas, 74, t, 'dark', 'normal')

      return canvas.pixels.join()
    }
    expect(at(50) === at(51.5)).toBe(false)
  })

  test('snow gets thicker and bigger on request', () => {
    const dots = (extras: Parameters<typeof drawScene>[5]) =>
      // The garland's columns at the right are left out of the count.
      [...draw(extras).glyphs]
        .filter(([at]) => at % 160 < 160 - GARLAND_WIDTH - 2)
        .reduce((sum, [, [code]]) => sum + [...(code - 0x2800).toString(2)].filter(bit => bit === '1').length, 0)
    const low = dots({ snow: 'low', size: 'small' })
    const high = dots({ snow: 'high', size: 'small' })
    expect(high > low * 3).toBe(true)
    expect(dots({ snow: 'low', size: 'big' }) > low * 3).toBe(true)
  })
})

describe('the mod', () => {
  test('draws a layer the size of the window and moves it', async ($, on) => {
    const engine = world(on, 'dark')
    await $.session.start(START)
    const ui = await $.ui.mount(UNDERLAY)
    expect(await ui.find({ key: 'scene' })).toBeDefined()

    await engine.clock.advance(1000)
    expect(engine.blits.length > 2).toBe(true)
    expect(engine.blits[0]?.columns).toBe(120)
    expect(engine.blits[0]?.rows).toBe(40)
    expect(new Set(engine.blits.map(blit => blit.cells)).size > 1).toBe(true)
    await ui.unmount()
  })

  test('/scene changes the look and keeps it', async ($, on) => {
    const engine = world(on, 'light')
    await $.session.start(START)
    const { text } = await $.command.run(scene('forest soft'))
    expect(text).toBe('Фон: forest · light · soft')
    expect((engine.stored.settings as { scene: string }).scene).toBe('forest')

    const wrong = await $.command.run(scene('desert'))
    expect(wrong.text?.includes('Не знаю «desert»')).toBe(true)
    expect((engine.stored.settings as { scene: string }).scene).toBe('forest')
  })

  test('/scene sets how much snow falls and how big', async ($, on) => {
    const engine = world(on, 'dark', { settings: { scene: 'christmas' } })
    await $.session.start(START)
    const { text } = await $.command.run(scene('snow=high size=big'))
    expect(text).toBe('Фон: christmas · dark · normal · snow=high · size=big')

    const wrong = await $.command.run(scene('snow=lots'))
    expect(wrong.text?.includes('Не знаю «snow=lots»')).toBe(true)
    expect((engine.stored.settings as { snow: string }).snow).toBe('high')
  })

  test('still and off stop the repaints', async ($, on) => {
    const engine = world(on, 'dark', { settings: { scene: 'water', isStill: true } })
    await $.session.start(START)
    const ui = await $.ui.mount(UNDERLAY)
    await engine.clock.advance(1000)
    expect(engine.blits.length).toBe(0)

    await $.command.run(scene('move'))
    await engine.clock.advance(1000)
    const moved = engine.blits.length
    expect(moved > 0).toBe(true)

    await $.command.run(scene('off'))
    await engine.clock.advance(1000)
    expect(engine.blits.length).toBe(moved)
    await ui.unmount()
  })

  test('rests after ten quiet minutes', async ($, on) => {
    const engine = world(on, 'dark')
    await $.session.start(START)
    const ui = await $.ui.mount(UNDERLAY)
    await engine.clock.advance(11 * 60 * 1000)
    const before = engine.blits.length
    await engine.clock.advance(5000)
    expect(engine.blits.length).toBe(before)
    await ui.unmount()
  })
})
