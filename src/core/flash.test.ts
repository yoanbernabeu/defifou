import { describe, expect, it } from 'vitest'
import { canAbandon, FLASH_MAX_MINUTES, flashEnd, flashState, formatCountdown, secondsLeft } from './flash'

const NOW = Date.UTC(2026, 11, 20, 17, 0)
const TODAY = '2026-12-20'
const open = { endsAt: NOW + 30 * 60_000, claimedBy: null, claimedDay: null }
const reservedBy = (childId: string, day = TODAY) => ({ ...open, claimedBy: childId, claimedDay: day })

describe('flashState', () => {
  it('ouvert tant que personne ne l’a réservé et que le temps court', () => {
    expect(flashState(open, [], 'a', NOW, TODAY)).toBe('open')
  })

  it('expiré sans preneur', () => {
    expect(flashState(open, [], 'a', open.endsAt, TODAY)).toBe('expired')
  })

  it('réservé par moi : à finir, même après la fin du compte à rebours', () => {
    expect(flashState(reservedBy('a'), [], 'a', NOW, TODAY)).toBe('reserved')
    expect(flashState(reservedBy('a'), [], 'a', open.endsAt + 3_600_000, TODAY)).toBe('reserved')
  })

  it('réservé un jour passé sans être fini : la réservation tombe', () => {
    const stale = reservedBy('a', '2026-12-19')
    // Encore dans le temps (lancé avant minuit) : de nouveau disponible pour tous.
    expect(flashState(stale, [], 'a', NOW, TODAY)).toBe('open')
    expect(flashState(stale, [], 'b', NOW, TODAY)).toBe('open')
    // Temps écoulé : perdu.
    expect(flashState(stale, [], 'a', stale.endsAt, TODAY)).toBe('expired')
  })

  it('fini par un autre enfant : pris, même si sa réservation date d’hier', () => {
    const stale = reservedBy('b', '2026-12-19')
    expect(flashState(stale, [{ childId: 'b', status: 'pending' }], 'a', NOW, TODAY)).toBe('taken')
  })

  it('réservé par un autre enfant : plus disponible', () => {
    expect(flashState(reservedBy('b'), [], 'a', NOW, TODAY)).toBe('taken')
  })

  it('fini : en attente ou validé', () => {
    expect(flashState(reservedBy('a'), [{ childId: 'a', status: 'pending' }], 'a', NOW, TODAY)).toBe('done')
    expect(flashState(reservedBy('a'), [{ childId: 'a', status: 'validated' }], 'a', NOW, TODAY)).toBe('done')
  })

  it('un refus du parent laisse le défi réservé : l’enfant peut le refaire', () => {
    expect(flashState(reservedBy('a'), [{ childId: 'a', status: 'refused' }], 'a', NOW, TODAY)).toBe(
      'reserved',
    )
  })

  it('on ne laisse tomber qu’un défi réservé, pas fini', () => {
    expect(canAbandon('reserved')).toBe(true)
    expect(canAbandon('done')).toBe(false)
    expect(canAbandon('open')).toBe(false)
  })
})

describe('flashEnd', () => {
  it('ajoute la durée, bornée', () => {
    expect(flashEnd(NOW, 30)).toBe(NOW + 30 * 60_000)
    expect(flashEnd(NOW, 0)).toBe(NOW + 60_000)
    expect(flashEnd(NOW, 10_000)).toBe(NOW + FLASH_MAX_MINUTES * 60_000)
  })
})

describe('compte à rebours', () => {
  it('secondes restantes, jamais négatives', () => {
    expect(secondsLeft(NOW + 1500, NOW)).toBe(2)
    expect(secondsLeft(NOW - 1000, NOW)).toBe(0)
  })

  it('format lisible', () => {
    expect(formatCountdown(7)).toBe('0:07')
    expect(formatCountdown(1799)).toBe('29:59')
    expect(formatCountdown(3909)).toBe('1:05:09')
  })
})
