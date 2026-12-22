import type { Register } from 'claude-code'

import { Canvas, encode } from './canvas'
import type { Mode } from './canvas'
import { LEVELS } from './palettes'
import type { Level } from './palettes'
import { drawScene, SCENE_NAMES } from './scenes'
import type { SceneName } from './scenes'

const FPS = 6
const KEY = 'scene'
// With nobody around the picture holds still, so an idle tab costs nothing.
const REST_AFTER = 10 * 60 * FPS

const MODES = ['auto', 'dark', 'light'] as const

type Settings = {
  scene: SceneName
  mode: (typeof MODES)[number]
  level: Level
  isOn: boolean
  isStill: boolean
}

const DEFAULTS: Settings = { scene: 'jellyfish', mode: 'auto', level: 'normal', isOn: true, isStill: false }

const TITLES: Record<SceneName, string> = {
  jellyfish: 'подводный мир с медузами',
  forest: 'лес, олень и светлячки',
  beach: 'пляж океана',
  water: 'поверхность воды с карпами',
  snow: 'зимний домик и северное сияние',
  space: 'космос',
}

function oneOf<T extends string>(list: readonly T[], value: unknown): T | undefined {
  return list.find(item => item === value)
}

/** What was stored, with a default for each field that does not fit. */
function restore(stored: unknown): Settings {
  const from = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<string, unknown>

  return {
    scene: oneOf(SCENE_NAMES, from.scene) ?? DEFAULTS.scene,
    mode: oneOf(MODES, from.mode) ?? DEFAULTS.mode,
    level: oneOf(LEVELS, from.level) ?? DEFAULTS.level,
    isOn: from.isOn !== false,
    isStill: from.isStill === true,
  }
}

/** The settings after one word of `/scene`, or undefined for a word it does not know. */
function apply(settings: Settings, word: string): Settings | undefined {
  const scene = oneOf(SCENE_NAMES, word)
  const mode = oneOf(MODES, word)
  const level = oneOf(LEVELS, word)

  if (scene) {
    return { ...settings, scene, isOn: true }
  }
  if (mode) {
    return { ...settings, mode }
  }
  if (level) {
    return { ...settings, level }
  }
  switch (word) {
    case 'next': {
      const at = (SCENE_NAMES.indexOf(settings.scene) + 1) % SCENE_NAMES.length

      return { ...settings, scene: SCENE_NAMES[at] ?? DEFAULTS.scene, isOn: true }
    }
    case 'on':
      return { ...settings, isOn: true }
    case 'off':
      return { ...settings, isOn: false }
    case 'still':
      return { ...settings, isStill: true }
    case 'move':
      return { ...settings, isStill: false }
    default:
      return undefined
  }
}

function describe(settings: Settings, mode: Mode): string {
  const list = SCENE_NAMES.map(name => `${name === settings.scene ? '●' : '○'} ${name.padEnd(10)} ${TITLES[name]}`)
  const state = [
    settings.isOn ? 'включён' : 'выключен',
    settings.mode === 'auto' ? `auto (${mode})` : settings.mode,
    settings.level,
    settings.isStill ? 'still' : 'move',
  ]

  return [
    `Фон: ${state.join(' · ')}`,
    ...list,
    '',
    '/scene <имя> | next | on | off',
    '/scene auto | dark | light       палитра',
    '/scene soft | normal | bright    яркость',
    '/scene still | move              анимация',
    'Слова можно сочетать: /scene forest light soft',
  ].join('\n')
}

export const register: Register = on => {
  let settings = DEFAULTS
  let themeMode: Mode = 'dark'
  let canvas: Canvas | undefined
  let site = ''
  let frame = 40 * FPS
  let quietFrames = 0
  let isWorking = false
  let isSending = false

  const mode = (): Mode => (settings.mode === 'auto' ? themeMode : settings.mode)
  const paint = (sheet: Canvas) =>
    encode(drawScene(settings.scene, sheet, frame / FPS, mode(), settings.level).toCells(mode()))
  const readTheme = (value: unknown) => {
    themeMode = typeof value === 'string' && value.startsWith('light') ? 'light' : 'dark'
  }

  on('session.start', async ($, e, next) => {
    settings = restore(await $.store.get('settings'))
    readTheme((await $.config.list()).find(row => row.key === 'theme')?.value)
    await $.command.register({
      name: 'scene',
      description: 'Пиксельный фон: выбрать сцену, палитру, яркость',
      argumentHint: `[${SCENE_NAMES.join('|')}|next|light|dark|soft|off]`,
      immediate: true,
      isTerminalOnly: true,
    })

    $.clock.every(Math.round(1000 / FPS), async () => {
      quietFrames = isWorking ? 0 : quietFrames + 1

      if (!canvas || !settings.isOn || settings.isStill || isSending || quietFrames > REST_AFTER) {
        return
      }
      frame += 1
      isSending = true

      try {
        // Refused while a dialog hides the layer: the next frame tries again.
        await $.ui.blit({ requestId: site, key: KEY, cells: paint(canvas), columns: canvas.width, rows: canvas.rows })
      } finally {
        isSending = false
      }
    })
    $.ui.invalidate('ui.render')

    return next(e)
  })

  on('config.set', { key: 'theme' }, async ($, e, next) => {
    const result = await next(e)

    if (result.deny === undefined) {
      readTheme(result.value)
      $.ui.invalidate('ui.render')
    }

    return result
  })

  on('command.run', { command: 'scene' }, async ($, e) => {
    const words = (e.args ?? '').toLowerCase().split(/\s+/).filter(Boolean)
    let chosen = settings

    for (const word of words) {
      const after = apply(chosen, word)

      if (!after) {
        return { text: `Не знаю «${word}».\n\n${describe(settings, mode())}`, isTextDisplayOnly: true }
      }
      chosen = after
    }
    quietFrames = 0

    if (words.length === 0) {
      return { text: describe(settings, mode()), isTextDisplayOnly: true }
    }
    settings = chosen
    await $.store.set('settings', settings)
    $.ui.invalidate('ui.render')
    const text = settings.isOn
      ? `Фон: ${settings.scene} · ${mode()} · ${settings.level}${settings.isStill ? ' · still' : ''}`
      : 'Фон выключен. Вернуть: /scene on'

    return { text, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'Underlay' }, ($, e, next) => {
    if (e.surface !== 'terminal') {
      return next(e)
    }
    isWorking = e.props.isWorking
    quietFrames = 0

    if (!settings.isOn) {
      canvas = undefined

      return next(e)
    }
    const columns = Math.min(512, Math.max(1, e.props.columns))
    const rows = Math.min(256, Math.max(1, e.props.rows))

    if (canvas?.width !== columns || canvas.rows !== rows) {
      canvas = new Canvas(columns, rows)
    }
    site = e.requestId
    const { Raster } = $.ui.resolve(e)

    return <Raster key={KEY} columns={columns} rows={rows} cells={paint(canvas)} />
  })
}
