import type { PointModifier } from './boosts'
import {
  type CircleBonus,
  computeProgress,
  type Progress,
  type ProgressInput,
  type ValidatedCompletion,
} from './circles'
import { addDays, eachDay } from './days'
import { RANKS } from './ranks'
import { screenTimeForDay } from './screen-time'
import { type Difficulty, type HouseholdSettings, MAX_CIRCLE, resolveSettings } from './settings'

/**
 * Assemblage pur entre les lignes de la base et le moteur de cercles (`computeProgress`),
 * puis mise en forme d'un résumé sérialisable pour l'UI (parent et, plus tard, enfant).
 */

/** Ligne `completion` minimale (statut et difficulté tels que stockés). */
export interface CompletionRow {
  day: string
  status: string
  difficulty: number | null
  /** Instant de la déclaration : nécessaire aux modes fusée et tortue (facultatif). */
  declaredAt?: Date | number | null
}

/** Ligne `milestone_reward` minimale. */
export interface RewardRow {
  id: string
  circle: number
  label: string
  deliveredAt: Date | null
}

export type RewardStatus = 'locked' | 'unlocked' | 'delivered'

export interface RewardView {
  id: string
  circle: number
  label: string
  status: RewardStatus
  /** Timestamp (ms) de la remise, ou `null`. */
  deliveredAt: number | null
}

export interface SparkPoint {
  day: string
  level: number
  /** Points perdus ce jour-là par décroissance (0 sinon). */
  decay: number
}

/** Rang sérialisable (sans le nom en dur : l'UI le traduit via `key`). */
export interface RankView {
  index: number
  key: string
  min: number
  max: number
}

export interface ProgressSummary {
  today: string
  level: number
  points: number
  pointsPerCircle: number
  circleProgress: number
  rank: RankView
  nextRank: RankView | null
  progressToNextRank: number
  /** Cercles restant avant le rang suivant (0 au rang maximal). */
  circlesToNextRank: number
  streak: number
  maxReached: number
  floor: number
  daysIdle: number
  graceDays: number
  /** Minutes d'écran gagnées aujourd'hui (plafonnées). */
  screenMinutesToday: number
  /** Nombre de défis validés (tous jours confondus). */
  validatedCount: number
  /** Les `TIMELINE_DAYS` derniers jours, du plus ancien à aujourd'hui. */
  timeline: SparkPoint[]
  rewards: RewardView[]
  /** Prochaines récompenses à débloquer (au plus `NEXT_REWARDS`), avec les cercles restants. */
  nextRewards: NextReward[]
}

export interface NextReward {
  id: string
  circle: number
  label: string
  /** Cercles restant à gagner pour la débloquer (au moins 1). */
  remaining: number
}

/** Nombre de prochaines récompenses montrées à l'enfant. */
export const NEXT_REWARDS = 2

/**
 * Prochaines récompenses : les paliers pas encore atteints, du plus proche au plus lointain.
 * Une récompense se débloque quand le cercle est atteint pour la première fois.
 */
export function nextRewards(
  rewards: readonly RewardView[],
  level: number,
  limit = NEXT_REWARDS,
): NextReward[] {
  return rewards
    .filter((r) => r.status === 'locked')
    .sort((a, b) => a.circle - b.circle)
    .slice(0, limit)
    .map((r) => ({ id: r.id, circle: r.circle, label: r.label, remaining: Math.max(1, r.circle - level) }))
}

export const TIMELINE_DAYS = 90

function isDifficulty(value: number | null): value is Difficulty {
  return value === 1 || value === 2 || value === 3
}

/** Completions validées avec une difficulté valide (les autres sont ignorées). */
export function toValidatedCompletions(rows: readonly CompletionRow[]): ValidatedCompletion[] {
  const result: ValidatedCompletion[] = []
  for (const row of rows) {
    if (row.status !== 'validated' || !isDifficulty(row.difficulty)) continue
    const declaredAt = row.declaredAt instanceof Date ? row.declaredAt.getTime() : row.declaredAt
    result.push(
      declaredAt === null || declaredAt === undefined
        ? { day: row.day, difficulty: row.difficulty }
        : { day: row.day, difficulty: row.difficulty, declaredAt },
    )
  }
  return result
}

export function buildProgressInput(params: {
  settings: HouseholdSettings
  completions: readonly CompletionRow[]
  rewards: readonly Pick<RewardRow, 'circle'>[]
  today: string
  /** Coups de pouce des parents (lignes `circle_bonus`). */
  bonuses?: readonly CircleBonus[]
  /** Modes fusée et tortue (lignes `boost`). */
  modifiers?: readonly PointModifier[]
}): ProgressInput {
  return {
    settings: params.settings,
    completions: toValidatedCompletions(params.completions),
    milestoneCircles: params.rewards.map((r) => r.circle),
    today: params.today,
    bonuses: params.bonuses?.map((b) => ({ day: b.day, points: b.points })) ?? [],
    modifiers: params.modifiers?.map((b) => ({ kind: b.kind, startsAt: b.startsAt, endsAt: b.endsAt })) ?? [],
  }
}

/** Statut d'une récompense : la remise prime, sinon débloquée si le palier a été atteint. */
export function rewardStatus(
  reward: Pick<RewardRow, 'circle' | 'deliveredAt'>,
  unlocked: ReadonlySet<number>,
): RewardStatus {
  if (reward.deliveredAt) return 'delivered'
  return unlocked.has(reward.circle) ? 'unlocked' : 'locked'
}

/** Récompenses triées par cercle, avec leur statut. */
export function rewardViews(
  rewards: readonly RewardRow[],
  unlockedMilestones: readonly number[],
): RewardView[] {
  const unlocked = new Set(unlockedMilestones)
  return [...rewards]
    .sort((a, b) => a.circle - b.circle)
    .map((r) => ({
      id: r.id,
      circle: r.circle,
      label: r.label,
      status: rewardStatus(r, unlocked),
      deliveredAt: r.deliveredAt ? r.deliveredAt.getTime() : null,
    }))
}

/**
 * Les `days` derniers jours de la timeline, jusqu'à `today` inclus. Les jours antérieurs
 * au premier défi validé sont complétés au cercle 0.
 */
export function recentTimeline(progress: Progress, today: string, days = TIMELINE_DAYS): SparkPoint[] {
  const byDay = new Map(progress.timeline.map((t) => [t.day, t]))
  return eachDay(addDays(today, -(days - 1)), today).map((day) => {
    const entry = byDay.get(day)
    return { day, level: entry?.level ?? 0, decay: entry?.decay ?? 0 }
  })
}

function toRankView(rank: { index: number; key: string; min: number; max: number }): RankView {
  return { index: rank.index, key: rank.key, min: rank.min, max: rank.max }
}

/** Résumé complet de la progression d'un enfant, à partir des lignes brutes de la base. */
export function summarizeProgress(params: {
  settingsOverrides: Partial<HouseholdSettings> | null | undefined
  completions: readonly CompletionRow[]
  rewards: readonly RewardRow[]
  today: string
  bonuses?: readonly CircleBonus[]
  modifiers?: readonly PointModifier[]
}): ProgressSummary {
  const settings = resolveSettings(params.settingsOverrides)
  const { today } = params
  const input = buildProgressInput({
    settings,
    completions: params.completions,
    rewards: params.rewards,
    today,
    bonuses: params.bonuses,
    modifiers: params.modifiers,
  })
  const progress = computeProgress(input)

  const todayDifficulties = input.completions.filter((c) => c.day === today).map((c) => c.difficulty)
  const next = RANKS[progress.rank.index + 1]
  const rewards = rewardViews(params.rewards, progress.unlockedMilestones)

  return {
    today,
    level: progress.level,
    points: progress.points,
    pointsPerCircle: settings.pointsPerCircle,
    circleProgress: progress.circleProgress,
    rank: toRankView(progress.rank),
    nextRank: next ? toRankView(next) : null,
    progressToNextRank: progress.progressToNextRank,
    circlesToNextRank: next ? Math.max(0, Math.min(next.min, MAX_CIRCLE) - progress.level) : 0,
    streak: progress.streak,
    maxReached: progress.maxReached,
    floor: progress.floor,
    daysIdle: progress.daysIdle,
    graceDays: settings.graceDays,
    screenMinutesToday: screenTimeForDay(todayDifficulties, settings),
    validatedCount: input.completions.filter((c) => c.day <= today).length,
    timeline: recentTimeline(progress, today),
    rewards,
    nextRewards: nextRewards(rewards, progress.level),
  }
}
