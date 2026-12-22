import { mix } from './canvas'
import type { Mode } from './canvas'

// Every color a scene paints with, for a dark terminal and for a light one.
// They sit close to the ground on purpose: the words are the brightest thing.

type Shades = Record<Mode, Readonly<Record<string, number>>>

const jellyfish = {
  dark: {
    ray: 0x17242e, sand: 0x2b2f38, sandLit: 0x3a3f49, weed: 0x1d4a45, weedLit: 0x2a6a5c,
    bubble: 0x3f6d84, fish: 0x4f7f95, fishLit: 0x7fa9b5,
    bell: 0x6d4a8f, bellLit: 0xb58ad0, bellDark: 0x46305f, arm: 0x7d5a9c,
    bell2: 0x2f6f8f, bell2Lit: 0x74b9cc, bell2Dark: 0x1f465e, arm2: 0x397c95,
    far: 0x263c50, farLit: 0x36566e,
  },
  light: {
    ray: 0xe3f1f5, sand: 0xe9dcc0, sandLit: 0xd9c7a2, weed: 0xa5d6bf, weedLit: 0x7fc2a4,
    bubble: 0x9fd0e2, fish: 0xf0b08e, fishLit: 0xe08f6c,
    bell: 0xe6bfe8, bellLit: 0xc98fd2, bellDark: 0xf1dcf3, arm: 0xd9a9de,
    bell2: 0xb5dfee, bell2Lit: 0x7dbfd8, bell2Dark: 0xd9eff6, arm2: 0x9bd0e3,
    far: 0xd9e8f0, farLit: 0xc2dae6,
  },
} satisfies Shades

const forest = {
  dark: {
    sky: 0xd9d2b0, skyShade: 0x8f8a74, star: 0x4b5262, mist: 0x1b2522,
    far: 0x1a2a2a, mid: 0x1d3b33, near: 0x24503f, nearLit: 0x347052, trunk: 0x3d3027,
    soil: 0x22302a, soilLit: 0x304a3b, glow: 0xe0d07a, glowMid: 0x968a48, glowLow: 0x4d4a2c,
    fur: 0x7a573c, furLit: 0xa88660, bird: 0x4b5262,
  },
  light: {
    sky: 0xf6d58a, skyShade: 0xfae7ba, star: 0xe8eee8, mist: 0xeaf2ea,
    far: 0xdceadf, mid: 0xc0dcc6, near: 0x9cc8a6, nearLit: 0x7fb48c, trunk: 0xc7ab8d,
    soil: 0xd8e8cf, soilLit: 0xb9d6ac, glow: 0xe59a5c, glowMid: 0xeebb83, glowLow: 0xf3d3ad,
    fur: 0xd2a679, furLit: 0xb98656, bird: 0x9fb0a8,
  },
} satisfies Shades

const beach = {
  dark: {
    sky: 0xe3dcc0, skyShade: 0xa9a48f, star: 0x454c60, glint: 0x8f8d7c,
    sea: 0x1c3a50, seaLit: 0x2c5a74, foam: 0x86a7b3, wet: 0x3a3a3c,
    sand: 0x39342c, sandLit: 0x544b3c, trunk: 0x57442f, trunkLit: 0x745b3e,
    leaf: 0x23553f, leafLit: 0x34775a, crab: 0xa5503c, crabLit: 0xc9765a,
    sail: 0x9a9a90, hull: 0x5b4432, bird: 0x454c60, shell: 0x8a6d74,
  },
  light: {
    sky: 0xfbd277, skyShade: 0xfde9b8, star: 0xe6eef2, glint: 0xf7d997,
    sea: 0xc4e6ee, seaLit: 0x93cfdf, foam: 0x74bfd4, wet: 0xe5d3ae,
    sand: 0xf1e3c4, sandLit: 0xe0c998, trunk: 0xcfae86, trunkLit: 0xb88f62,
    leaf: 0xa3d3a6, leafLit: 0x7dbb86, crab: 0xf0a088, crabLit: 0xdd7a5e,
    sail: 0xe9b7a0, hull: 0xb98e68, bird: 0x9cb4bf, shell: 0xe7b6c0,
  },
} satisfies Shades

const water = {
  dark: {
    web: 0x173042, webLit: 0x235069, ring: 0x3a748c, ringLow: 0x234a5c,
    pad: 0x24553f, padLit: 0x35785a, bloom: 0xb27a96, bloomLit: 0xd9b0c0,
    koi: 0xb5623a, koiLit: 0xd0c4b4, koiFin: 0x6e4433, koi2: 0xb8ab98, koi2Lit: 0xa8573a,
    shade: 0x16202a,
  },
  light: {
    web: 0xddf0f5, webLit: 0xbfe2ec, ring: 0x86c5d8, ringLow: 0xc0e2ec,
    pad: 0xb3dcb4, padLit: 0x86c08c, bloom: 0xf2bccd, bloomLit: 0xe493ad,
    koi: 0xf0986a, koiLit: 0xf8d3bd, koiFin: 0xf6c6aa, koi2: 0xe3d3c0, koi2Lit: 0xe88a5e,
    shade: 0xe6eef0,
  },
} satisfies Shades

const snow = {
  dark: {
    star: 0x474e60, aurora: 0x1d5a4c, auroraLit: 0x2f8a6c, auroraTop: 0x4b3a72,
    peak: 0x222a3a, peakLit: 0x2e3950, cap: 0x7c8aa3, hill: 0x2a3344, ground: 0x59667c, groundLit: 0x7f8da5,
    pine: 0x1d3c3a, pineSnow: 0x6d7f94, wall: 0x54392a, wallLit: 0x6f4c36, roof: 0x8f9cb2, lamp: 0xe2b45e, lampLow: 0x9c7a3e,
    smoke: 0x3b4152, flake: 0x76849b, flakeLow: 0x424b5d,
  },
  light: {
    star: 0xeef3f8, aurora: 0xe4f3ee, auroraLit: 0xd2ece2, auroraTop: 0xebe4f6,
    peak: 0xdbe5f0, peakLit: 0xc9d8e8, cap: 0xa9c1da, hill: 0xe2eaf3, ground: 0xcfdcea, groundLit: 0xb4c8dd,
    pine: 0xa4c9bb, pineSnow: 0xd6e6ee, wall: 0xd2ab8a, wallLit: 0xc0906b, roof: 0x9db7d2, lamp: 0xf3b553, lampLow: 0xf8d79c,
    smoke: 0xdde3ea, flake: 0x9fbbd6, flakeLow: 0xd0deeb,
  },
} satisfies Shades

const space = {
  dark: {
    star: 0x4a5068, starLit: 0xa9b0c8, starWarm: 0x8f7c5e, dust: 0x20213a,
    body: 0x7a4f63, bodyLit: 0xb57f7a, bodyDark: 0x492f49, band: 0x935f66,
    ring: 0x8b7a68, ringLow: 0x574d4a, moon: 0x6d7385, moonDark: 0x434858,
    comet: 0xb9cbe0, cometTail: 0x4a6483, cometEnd: 0x27374c, suit: 0xa7adbb, suitDark: 0x6b7182, visor: 0x3f7f9c,
  },
  light: {
    star: 0xd8daea, starLit: 0xa8adcf, starWarm: 0xeccb96, dust: 0xf0eef8,
    body: 0xf0c3bd, bodyLit: 0xe6a09a, bodyDark: 0xf6dcd9, band: 0xebb1aa,
    ring: 0xd9bd97, ringLow: 0xeddcc4, moon: 0xcbd0e0, moonDark: 0xe0e3ee,
    comet: 0x86a7d2, cometTail: 0xbdd0ea, cometEnd: 0xdfe8f5, suit: 0xb7bfd2, suitDark: 0x959fb8, visor: 0x7cc0da,
  },
} satisfies Shades

export const PALETTES = { jellyfish, forest, beach, water, snow, space }

export const LEVELS = ['soft', 'normal', 'bright'] as const
export type Level = (typeof LEVELS)[number]

/** A palette at a strength: soft sinks into the ground, bright stands off it. */
export function tune<P extends Readonly<Record<string, number>>>(palette: P, mode: Mode, level: Level): P {
  if (level === 'normal') {
    return palette
  }
  const ground = mode === 'dark' ? 0x121212 : 0xffffff
  const far = mode === 'dark' ? 0xffffff : 0x303a48
  const entries = Object.entries(palette).map(([name, color]) => [
    name,
    level === 'soft' ? mix(color, ground, 0.42) : mix(color, far, 0.16),
  ])

  return Object.fromEntries(entries) as P
}
