/**
 * Modes temporaires d'un enfant : le **Mode fusée** 🚀 double les points gagnés pendant une durée,
 * le **Mode tortue** 🐢 les divise par deux (souci de comportement, avec une raison visible).
 *
 * Seuls les points des défis changent : ni le temps d'écran, ni les bonus de série, ni les coups
 * de pouce. Un défi compte avec le multiplicateur en vigueur **au moment de sa déclaration**, qu'il
 * soit validé pendant le mode ou après. Un seul mode à la fois par enfant (vérifié au lancement) ;
 * si des périodes se chevauchaient malgré tout, les facteurs se multiplieraient (×2 × ½ = ×1).
 *
 * Rien n'est figé dans la base : comme le niveau, l'effet se recalcule à partir de l'historique.
 */

export const BOOST_KINDS = ['rocket', 'turtle'] as const
export type BoostKind = (typeof BOOST_KINDS)[number]

export const BOOST_FACTORS: Record<BoostKind, number> = { rocket: 2, turtle: 0.5 }

/** Durées proposées au parent, en minutes. */
export const BOOST_DURATIONS = [30, 60, 120, 240, 1440] as const
/** Durée maximale d'un mode, en minutes (24 h : le malus doit rester bref). */
export const BOOST_MAX_MINUTES = 1440
export const BOOST_REASON_MAX = 80

/** Un mode, tel que stocké : `[startsAt, endsAt[` en millisecondes. */
export interface PointModifier {
  kind: BoostKind
  startsAt: number
  endsAt: number
}

/** Un mode est-il en vigueur à l'instant `at` ? (début inclus, fin exclue) */
export function isActiveAt(modifier: Pick<PointModifier, 'startsAt' | 'endsAt'>, at: number): boolean {
  return modifier.startsAt <= at && at < modifier.endsAt
}

/** Multiplicateur des points d'un défi déclaré à l'instant `at` (1 sans mode). */
export function factorAt(modifiers: readonly PointModifier[], at: number): number {
  let factor = 1
  for (const mod of modifiers) {
    if (isActiveAt(mod, at)) factor *= BOOST_FACTORS[mod.kind]
  }
  return factor
}

/**
 * Points d'un défi après multiplicateur, toujours entiers. L'arrondi est fait au supérieur :
 * même en Mode tortue, un défi réussi rapporte au moins 1 point.
 */
export function boostedPoints(points: number, factor: number): number {
  if (points <= 0) return 0
  return Math.max(1, Math.ceil(points * factor))
}

/** Modes en vigueur à l'instant `now`, au plus un par type (celui qui finit le plus tard). */
export function activeBoosts<T extends PointModifier>(modifiers: readonly T[], now: number): T[] {
  const byKind = new Map<BoostKind, T>()
  for (const mod of modifiers) {
    if (!isActiveAt(mod, now)) continue
    const current = byKind.get(mod.kind)
    if (!current || mod.endsAt > current.endsAt) byKind.set(mod.kind, mod)
  }
  return BOOST_KINDS.flatMap((kind) => {
    const mod = byKind.get(kind)
    return mod ? [mod] : []
  })
}

/** Fin d'un mode lancé à `now` pour `minutes` minutes (bornées à 1..BOOST_MAX_MINUTES). */
export function boostEnd(now: number, minutes: number): number {
  const clamped = Math.min(BOOST_MAX_MINUTES, Math.max(1, Math.floor(minutes)))
  return now + clamped * 60_000
}
