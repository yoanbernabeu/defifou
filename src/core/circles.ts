import { boostedPoints, factorAt, type PointModifier } from './boosts'
import { eachDay } from './days'
import { progressToNextRank, type Rank, rankFor } from './ranks'
import { type Difficulty, type HouseholdSettings, MAX_CIRCLE } from './settings'

/**
 * Moteur de cercles (PRD §4.3 à §4.6). Le niveau n'est jamais stocké : il est recalculé
 * à partir de l'historique des défis validés, jour par jour, dans le fuseau du foyer.
 *
 * Les coups de pouce des parents (`circle_bonus`) s'ajoutent le jour indiqué : ils comptent
 * pour le niveau, le rang, les paliers et le record, mais ni pour la série ni pour l'inactivité.
 *
 * Tout le calcul se fait en **points** internes (`settings.pointsPerCircle` points par cercle) ;
 * le niveau affiché est `floor(points / pointsPerCircle)` cercles.
 */

export interface ValidatedCompletion {
  /** Jour de la déclaration (pas de la validation), `YYYY-MM-DD`. */
  day: string
  difficulty: Difficulty
  /** Instant de la déclaration (ms) : sert à appliquer les modes fusée et tortue. */
  declaredAt?: number
}

/** Coup de pouce d'un parent : des points offerts un jour donné. */
export interface CircleBonus {
  /** Jour local du foyer, `YYYY-MM-DD`. */
  day: string
  /** Points offerts (> 0). */
  points: number
}

export interface ProgressInput {
  settings: HouseholdSettings
  /** Uniquement les completions validées. */
  completions: ValidatedCompletion[]
  /** Cercles auxquels le parent a associé une récompense (paliers). */
  milestoneCircles: number[]
  /** Jour local du foyer, `YYYY-MM-DD`. */
  today: string
  /** Coups de pouce des parents (facultatif). */
  bonuses?: CircleBonus[]
  /** Modes fusée (×2) et tortue (×½) : appliqués aux défis selon leur `declaredAt` (facultatif). */
  modifiers?: PointModifier[]
}

export interface TimelineEntry {
  day: string
  /** Niveau en fin de journée, en cercles (après bornage). */
  level: number
  /** Points en fin de journée (après bornage). */
  points: number
  /** Points gagnés par les défis validés ce jour-là. */
  gained: number
  /** Bonus de série gagné ce jour-là, en points. */
  bonus: number
  /** Points offerts par un parent ce jour-là (coups de pouce). */
  gifted: number
  /** Points réellement perdus ce jour-là (après plancher). */
  decay: number
  /** Série en fin de journée. */
  streak: number
}

export interface Progress {
  /** Niveau en cercles : `floor(points / pointsPerCircle)`. */
  level: number
  /** Points internes. */
  points: number
  /** Fraction remplie vers le cercle suivant (0..1, 1 au cercle 1000). */
  circleProgress: number
  rank: Rank
  progressToNextRank: number
  /** Série en cours (jours consécutifs avec au moins un défi validé). */
  streak: number
  /** Plus haut niveau atteint, en cercles. */
  maxReached: number
  /** Plancher courant, en cercles : plus grand palier atteint (0 sinon). */
  floor: number
  /** Paliers atteints, triés par ordre croissant. */
  unlockedMilestones: number[]
  /** Une entrée par jour, du premier jour validé à aujourd'hui. */
  timeline: TimelineEntry[]
  /** Jours consécutifs sans défi validé (aujourd'hui exclu tant qu'il n'est pas fini). */
  daysIdle: number
}

/** Bonus de série (en points) gagné le jour où la série atteint `streak` jours. */
export function streakBonusFor(streak: number, settings: HouseholdSettings): number {
  let bonus = 0
  for (const tier of settings.streakBonuses) {
    if (tier.days === streak) bonus += tier.bonus
  }
  // Au-delà du dernier palier, on répète son bonus tous les `streakRepeatEvery` jours.
  const last = settings.streakBonuses.reduce<{ days: number; bonus: number } | null>(
    (acc, tier) => (acc === null || tier.days > acc.days ? tier : acc),
    null,
  )
  const every = settings.streakRepeatEvery
  if (last && every > 0 && streak > last.days && (streak - last.days) % every === 0) {
    bonus += last.bonus
  }
  return bonus
}

function floorFor(maxReached: number, milestones: number[]): number {
  let floor = 0
  for (const m of milestones) {
    if (m <= maxReached && m > floor) floor = m
  }
  return floor
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function computeProgress(input: ProgressInput): Progress {
  const { settings, milestoneCircles, today } = input
  const ppc = Math.max(1, settings.pointsPerCircle)
  const maxPoints = MAX_CIRCLE * ppc
  const toCircles = (points: number) => Math.floor(points / ppc)

  // Gains (en points) par jour ; les completions postérieures à aujourd'hui sont ignorées.
  // Les modes fusée et tortue ne touchent que ces gains, selon l'instant de la déclaration.
  const modifiers = input.modifiers ?? []
  const gainsByDay = new Map<string, number>()
  for (const c of input.completions) {
    if (c.day > today) continue
    const base = settings.gains[c.difficulty]
    const gain = c.declaredAt === undefined ? base : boostedPoints(base, factorAt(modifiers, c.declaredAt))
    gainsByDay.set(c.day, (gainsByDay.get(c.day) ?? 0) + gain)
  }

  // Coups de pouce (en points) par jour ; ceux postérieurs à aujourd'hui sont ignorés.
  const giftsByDay = new Map<string, number>()
  for (const b of input.bonuses ?? []) {
    if (b.day > today || !(b.points > 0)) continue
    giftsByDay.set(b.day, (giftsByDay.get(b.day) ?? 0) + Math.floor(b.points))
  }

  let points = 0
  let streak = 0
  let idle = 0
  let maxReached = 0
  let floor = 0
  const timeline: TimelineEntry[] = []

  const firstDay = [...gainsByDay.keys(), ...giftsByDay.keys()].sort()[0]
  if (firstDay !== undefined) {
    for (const day of eachDay(firstDay, today)) {
      const gained = gainsByDay.get(day) ?? 0
      const gifted = giftsByDay.get(day) ?? 0
      let bonus = 0
      let lost = 0

      if (gainsByDay.has(day)) {
        streak++
        bonus = streakBonusFor(streak, settings)
        points += gained + bonus
        idle = 0
      } else if (day < today) {
        // Aujourd'hui n'est pas fini : on ne casse pas la série et on ne pénalise pas.
        streak = 0
        idle++
        if (idle > settings.graceDays) {
          // Jamais sous le plancher du palier atteint.
          lost = Math.min(settings.decayPerDay, Math.max(0, points - floor * ppc))
          points -= lost
        }
      }
      // Le coup de pouce s'ajoute après la décroissance : il ne touche ni la série ni l'inactivité.
      points += gifted

      maxReached = Math.max(maxReached, toCircles(Math.min(points, maxPoints)))
      floor = floorFor(maxReached, milestoneCircles)
      points = clamp(points, floor * ppc, maxPoints)

      timeline.push({
        day,
        level: toCircles(points),
        points,
        gained,
        bonus,
        gifted,
        decay: lost,
        streak,
      })
    }
  }

  const level = toCircles(points)
  return {
    level,
    points,
    circleProgress: level >= MAX_CIRCLE ? 1 : (points - level * ppc) / ppc,
    rank: rankFor(level),
    progressToNextRank: progressToNextRank(level),
    streak,
    maxReached,
    floor,
    unlockedMilestones: [...new Set(milestoneCircles)].filter((m) => m <= maxReached).sort((a, b) => a - b),
    timeline,
    daysIdle: idle,
  }
}

export type ProgressEvent =
  | { type: 'gain'; delta: number; pointsDelta: number }
  | { type: 'streak_bonus'; day: string; streak: number; bonus: number }
  | { type: 'bonus'; points: number }
  | { type: 'rank_up'; rank: Rank }
  | { type: 'milestone'; circle: number }

/**
 * Événements à célébrer entre deux états.
 *
 * Usage : l'appelant calcule `before` avec les validations antérieures à `lastCelebratedAt`
 * (même `today`, mêmes paliers), et `after` avec toutes les validations. Les événements
 * retournés sont ceux à montrer à l'enfant, puis l'appelant met à jour `lastCelebratedAt`.
 *
 * - `gain` : hausse nette des points (`pointsDelta`) et des cercles (`delta`, peut valoir 0
 *   si la hausse ne complète pas de cercle) ; absent si les points n'ont pas monté ;
 * - `streak_bonus` : bonus de série présents dans `after` mais pas dans `before`, jour par jour ;
 * - `bonus` : points offerts par un parent (coups de pouce) en plus depuis `before`, au total.
 *   Ils sont aussi inclus dans `gain`, qui reste la hausse nette ;
 * - `rank_up` : un événement par rang franchi vers le haut, dans l'ordre ;
 * - `milestone` : paliers nouvellement débloqués, dans l'ordre croissant.
 */
export function diffProgress(before: Progress, after: Progress): ProgressEvent[] {
  const events: ProgressEvent[] = []

  const pointsDelta = after.points - before.points
  if (pointsDelta > 0) events.push({ type: 'gain', delta: after.level - before.level, pointsDelta })

  const bonusBefore = new Map(before.timeline.map((t) => [t.day, t.bonus]))
  for (const t of after.timeline) {
    if (t.bonus > 0 && (bonusBefore.get(t.day) ?? 0) === 0) {
      events.push({ type: 'streak_bonus', day: t.day, streak: t.streak, bonus: t.bonus })
    }
  }

  const giftedTotal = (p: Progress) => p.timeline.reduce((sum, t) => sum + t.gifted, 0)
  const giftedDelta = giftedTotal(after) - giftedTotal(before)
  if (giftedDelta > 0) events.push({ type: 'bonus', points: giftedDelta })

  for (let i = before.rank.index + 1; i <= after.rank.index; i++) {
    events.push({ type: 'rank_up', rank: rankFor(i * 100) })
  }

  const unlockedBefore = new Set(before.unlockedMilestones)
  for (const circle of after.unlockedMilestones) {
    if (!unlockedBefore.has(circle)) events.push({ type: 'milestone', circle })
  }

  return events
}
