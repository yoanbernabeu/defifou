/**
 * Célébrations de l'enfant (PRD §5.4) : ce qu'il a gagné depuis sa dernière célébration vue,
 * puis l'accusé de lecture qui avance `child.last_celebrated_at`.
 * L'enfant est toujours déduit du cookie d'appareil (`requireDevice`).
 */
import { createServerFn } from '@tanstack/react-start'
import { and, eq, isNull, lt, or } from 'drizzle-orm'
import { celebrationEvents } from '#/core/celebration'
import { bonusCircles } from '#/core/circle-bonus'
import type { ProgressEvent } from '#/core/circles'
import { localDay } from '#/core/days'
import { resolveSettings } from '#/core/settings'
import { getDb } from '#/db'
import { child, completion, household, milestoneReward } from '#/db/schema'
import { AppError } from '#/lib/app-errors'
import { ackCelebrationSchema } from '#/lib/schemas'
import { requireDevice } from '#/server/guards'
import { loadBonuses, loadBoosts } from '#/server/progress-data'

/** Événement à montrer à l'enfant, sérialisable et sans texte en dur. */
export type CelebrationView =
  | { type: 'gain'; circles: number }
  | { type: 'bonus'; circles: number }
  | { type: 'streak_bonus'; streak: number; circles: number }
  | { type: 'rank_up'; rank: { index: number; key: string; min: number; max: number } }
  | { type: 'milestone'; circle: number; label: string | null }

function toView(
  e: ProgressEvent,
  ppc: number,
  rewards: readonly { circle: number; label: string }[],
): CelebrationView {
  switch (e.type) {
    case 'gain':
      return { type: 'gain', circles: e.delta }
    case 'bonus':
      return { type: 'bonus', circles: bonusCircles(e.points, ppc) }
    case 'streak_bonus':
      return { type: 'streak_bonus', streak: e.streak, circles: bonusCircles(e.bonus, ppc) }
    case 'rank_up':
      return {
        type: 'rank_up',
        rank: { index: e.rank.index, key: e.rank.key, min: e.rank.min, max: e.rank.max },
      }
    case 'milestone':
      return {
        type: 'milestone',
        circle: e.circle,
        label: rewards.find((r) => r.circle === e.circle)?.label ?? null,
      }
  }
}

export const getCelebration = createServerFn({ method: 'GET' }).handler(async () => {
  const { child: kid, householdId } = await requireDevice()
  const db = getDb()
  const now = Date.now()
  const [home, seen, completions, rewards, bonuses, boosts] = await Promise.all([
    db
      .select({ timezone: household.timezone, settings: household.settings })
      .from(household)
      .where(eq(household.id, householdId))
      .get(),
    db.select({ at: child.lastCelebratedAt }).from(child).where(eq(child.id, kid.id)).get(),
    db
      .select({
        day: completion.day,
        status: completion.status,
        difficulty: completion.difficulty,
        declaredAt: completion.declaredAt,
        validatedAt: completion.validatedAt,
      })
      .from(completion)
      .where(and(eq(completion.childId, kid.id), eq(completion.status, 'validated')))
      .all(),
    db
      .select({ circle: milestoneReward.circle, label: milestoneReward.label })
      .from(milestoneReward)
      .where(eq(milestoneReward.childId, kid.id))
      .all(),
    loadBonuses(kid.id),
    loadBoosts(kid.id),
  ])
  if (!home) throw new Error(AppError.noHousehold)

  const settings = resolveSettings(home.settings)
  const ppc = settings.pointsPerCircle
  const events = celebrationEvents({
    settings,
    completions: completions.map((c) => ({
      ...c,
      declaredAt: c.declaredAt.getTime(),
      validatedAt: c.validatedAt ? c.validatedAt.getTime() : null,
    })),
    bonuses,
    modifiers: boosts,
    milestoneCircles: rewards.map((r) => r.circle),
    today: localDay(new Date(now), home.timezone),
    since: seen?.at ? seen.at.getTime() : null,
  })

  const views = events.map((e) => toView(e, ppc, rewards))

  /** `seen` : l'enfant a déjà vu une célébration (sinon, même sans événement, il faut l'accuser). */
  return { events: views, until: now, seen: Boolean(seen?.at) }
})

/** L'enfant a vu ses célébrations jusqu'à `until` : la date n'avance jamais au-delà de maintenant. */
export const ackCelebration = createServerFn({ method: 'POST' })
  .validator(ackCelebrationSchema)
  .handler(async ({ data }) => {
    const { child: kid } = await requireDevice()
    const at = new Date(Math.min(data.until, Date.now()))
    await getDb()
      .update(child)
      .set({ lastCelebratedAt: at })
      .where(and(eq(child.id, kid.id), or(isNull(child.lastCelebratedAt), lt(child.lastCelebratedAt, at))))
    return { ok: true }
  })
