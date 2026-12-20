import { describe, expect, it } from 'vitest'
import { type CelebrationCompletion, celebrationEvents } from './celebration'
import { addDays } from './days'
import { nextRewards } from './progress-input'
import { DEFAULT_SETTINGS } from './settings'

const TODAY = '2026-12-20'
const T = Date.UTC(2026, 11, 20, 12, 0)

/** `n` défis difficiles validés, un par jour jusqu'à aujourd'hui, validés à `validatedAt`. */
function history(n: number, validatedAt: number): CelebrationCompletion[] {
  return Array.from({ length: n }, (_, i) => ({
    day: addDays(TODAY, i - n + 1),
    status: 'validated',
    difficulty: 3,
    declaredAt: validatedAt,
    validatedAt,
  }))
}

const base = { settings: DEFAULT_SETTINGS, bonuses: [], modifiers: [], milestoneCircles: [], today: TODAY }

describe('celebrationEvents', () => {
  it('rien de neuf depuis la dernière célébration : aucun événement', () => {
    expect(celebrationEvents({ ...base, completions: history(3, T - 10), since: T })).toEqual([])
  })

  it('un défi validé depuis : gain', () => {
    const events = celebrationEvents({
      ...base,
      completions: [
        ...history(1, T - 10),
        { day: TODAY, status: 'validated', difficulty: 2, declaredAt: T, validatedAt: T + 5 },
      ],
      since: T,
    })
    expect(events[0]).toMatchObject({ type: 'gain', pointsDelta: 8 })
  })

  it('un coup de pouce seul : le cadeau, puis le nouveau rang en dernier (pas de « défis validés »)', () => {
    const events = celebrationEvents({
      ...base,
      completions: [],
      bonuses: [{ day: TODAY, points: 1000, createdAt: T + 1 }],
      since: T,
    })
    expect(events.map((e) => e.type)).toEqual(['bonus', 'rank_up'])
    expect(events.at(-1)).toMatchObject({ type: 'rank_up', rank: { key: 'explorer' } })
  })

  it('rattrapage : jamais célébré, on rejoue rangs et paliers, sans le gain cumulé', () => {
    const events = celebrationEvents({
      ...base,
      milestoneCircles: [50],
      completions: [],
      bonuses: [{ day: TODAY, points: 1050, createdAt: T - 1000 }],
      since: null,
    })
    expect(events.map((e) => e.type)).toEqual(['milestone', 'rank_up'])
  })

  it('rattrapage sans rang ni palier franchi : rien', () => {
    expect(celebrationEvents({ ...base, completions: history(2, T), since: null })).toEqual([])
  })
})

describe('nextRewards', () => {
  const reward = (id: string, circle: number, status: 'locked' | 'unlocked' | 'delivered') => ({
    id,
    circle,
    label: id,
    status,
    deliveredAt: null,
  })

  it('les paliers pas encore atteints, du plus proche au plus lointain', () => {
    const rewards = [
      reward('cine', 100, 'locked'),
      reward('dessert', 50, 'delivered'),
      reward('jeu', 80, 'locked'),
      reward('parc', 200, 'locked'),
    ]
    expect(nextRewards(rewards, 72)).toEqual([
      { id: 'jeu', circle: 80, label: 'jeu', remaining: 8 },
      { id: 'cine', circle: 100, label: 'cine', remaining: 28 },
    ])
  })

  it('au moins 1 cercle restant (niveau redescendu sous un palier déjà vu)', () => {
    expect(nextRewards([reward('a', 10, 'locked')], 12)[0]?.remaining).toBe(1)
  })
})
