/**
 * Célébrations côté enfant (PRD §5.4) : à l'ouverture de l'app, l'enfant voit ce qu'il a gagné
 * depuis sa dernière célébration (`child.last_celebrated_at`), puis la date est avancée.
 *
 * L'état « avant » est recalculé avec l'historique connu à cette date : défis validés avant,
 * coups de pouce donnés avant. L'état « après » utilise tout l'historique.
 *
 * Rattrapage : un enfant qui n'a encore jamais vu de célébration (date nulle) voit, une seule
 * fois, tous les rangs et paliers déjà franchis, sans le gain cumulé depuis le début.
 */
import type { PointModifier } from './boosts'
import { type CircleBonus, computeProgress, diffProgress, type ProgressEvent } from './circles'
import { buildProgressInput } from './progress-input'
import type { HouseholdSettings } from './settings'

export interface CelebrationCompletion {
  day: string
  status: string
  difficulty: number | null
  declaredAt: number
  /** Instant de la validation (ms), `null` si pas encore traitée. */
  validatedAt: number | null
}

export interface CelebrationBonus extends CircleBonus {
  /** Instant où le parent a offert le coup de pouce (ms). */
  createdAt: number
}

/** Événements montrés en premier : les plus forts à la fin, pour finir en beauté. */
const ORDER: Record<ProgressEvent['type'], number> = {
  gain: 0,
  bonus: 1,
  streak_bonus: 2,
  milestone: 3,
  rank_up: 4,
}

export function celebrationEvents(params: {
  settings: HouseholdSettings
  completions: readonly CelebrationCompletion[]
  bonuses: readonly CelebrationBonus[]
  modifiers: readonly PointModifier[]
  milestoneCircles: readonly number[]
  today: string
  /** Dernière célébration vue (ms), `null` si jamais. */
  since: number | null
}): ProgressEvent[] {
  const { since } = params
  const toInput = (rows: {
    completions: readonly CelebrationCompletion[]
    bonuses: readonly CelebrationBonus[]
  }) =>
    buildProgressInput({
      settings: params.settings,
      completions: rows.completions,
      rewards: params.milestoneCircles.map((circle) => ({ circle })),
      today: params.today,
      bonuses: rows.bonuses,
      modifiers: params.modifiers,
    })
  const after = computeProgress(toInput({ completions: params.completions, bonuses: params.bonuses }))

  if (since === null) {
    // Première fois : on rejoue les rangs et paliers déjà atteints, pas le gain cumulé.
    const before = computeProgress(toInput({ completions: [], bonuses: [] }))
    return sortEvents(
      diffProgress(before, after).filter((e) => e.type === 'rank_up' || e.type === 'milestone'),
    )
  }

  const before = computeProgress(
    toInput({
      completions: params.completions.filter((c) => c.validatedAt !== null && c.validatedAt <= since),
      bonuses: params.bonuses.filter((b) => b.createdAt <= since),
    }),
  )
  // « Tes défis ont été validés » : seulement si un défi a bien été validé depuis. Sinon, la hausse
  // vient des coups de pouce, déjà montrés par l'événement `bonus`.
  const validatedSince = params.completions.some((c) => c.validatedAt !== null && c.validatedAt > since)
  return sortEvents(diffProgress(before, after).filter((e) => e.type !== 'gain' || validatedSince))
}

function sortEvents(events: ProgressEvent[]): ProgressEvent[] {
  // Tri stable : l'ordre des rangs et des paliers entre eux est conservé.
  return events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => ORDER[a.e.type] - ORDER[b.e.type] || a.i - b.i)
    .map((x) => x.e)
}
