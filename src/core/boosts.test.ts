import { describe, expect, it } from 'vitest'
import {
  activeBoosts,
  BOOST_MAX_MINUTES,
  boostEnd,
  boostedPoints,
  factorAt,
  type PointModifier,
} from './boosts'
import { computeProgress } from './circles'
import { DEFAULT_SETTINGS } from './settings'

const T0 = Date.UTC(2026, 11, 20, 12, 0)
const HOUR = 3_600_000
const rocket: PointModifier = { kind: 'rocket', startsAt: T0, endsAt: T0 + HOUR }
const turtle: PointModifier = { kind: 'turtle', startsAt: T0, endsAt: T0 + HOUR }

describe('factorAt', () => {
  it('×1 sans mode, ×2 en fusée, ×½ en tortue', () => {
    expect(factorAt([], T0)).toBe(1)
    expect(factorAt([rocket], T0)).toBe(2)
    expect(factorAt([turtle], T0 + HOUR - 1)).toBe(0.5)
  })

  it('début inclus, fin exclue', () => {
    expect(factorAt([rocket], T0 - 1)).toBe(1)
    expect(factorAt([rocket], T0 + HOUR)).toBe(1)
  })

  it('les deux modes se compensent', () => {
    expect(factorAt([rocket, turtle], T0)).toBe(1)
  })
})

describe('boostedPoints', () => {
  it('arrondit au supérieur, au moins 1 point', () => {
    expect(boostedPoints(5, 0.5)).toBe(3)
    expect(boostedPoints(8, 0.5)).toBe(4)
    expect(boostedPoints(1, 0.5)).toBe(1)
    expect(boostedPoints(12, 2)).toBe(24)
    expect(boostedPoints(0, 2)).toBe(0)
  })
})

describe('activeBoosts', () => {
  it('ne garde que les modes en cours, un par type', () => {
    const longer = { ...rocket, endsAt: T0 + 2 * HOUR }
    const old = { kind: 'turtle' as const, startsAt: T0 - 2 * HOUR, endsAt: T0 - HOUR }
    expect(activeBoosts([rocket, longer, old], T0 + 1)).toEqual([longer])
  })
})

describe('boostEnd', () => {
  it('borne la durée à 24 h', () => {
    expect(boostEnd(T0, 60)).toBe(T0 + HOUR)
    expect(boostEnd(T0, 99_999)).toBe(T0 + BOOST_MAX_MINUTES * 60_000)
  })
})

describe('computeProgress avec modes', () => {
  const base = { settings: DEFAULT_SETTINGS, milestoneCircles: [], today: '2026-12-20' }

  it('applique le multiplicateur selon l’instant de déclaration', () => {
    const p = computeProgress({
      ...base,
      completions: [
        { day: '2026-12-20', difficulty: 2, declaredAt: T0 + 1 }, // fusée : 16
        { day: '2026-12-20', difficulty: 2, declaredAt: T0 + 2 * HOUR }, // hors mode : 8
      ],
      modifiers: [rocket],
    })
    expect(p.points).toBe(24)
  })

  it('le mode tortue divise par deux, sans toucher la série', () => {
    const p = computeProgress({
      ...base,
      completions: [{ day: '2026-12-20', difficulty: 3, declaredAt: T0 }],
      modifiers: [turtle],
    })
    expect(p.points).toBe(6)
    expect(p.streak).toBe(1)
  })

  it('sans `declaredAt`, aucun multiplicateur (historique existant inchangé)', () => {
    const p = computeProgress({
      ...base,
      completions: [{ day: '2026-12-20', difficulty: 1 }],
      modifiers: [rocket],
    })
    expect(p.points).toBe(5)
  })
})
