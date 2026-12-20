import { createServerFn } from '@tanstack/react-start'
import { desc, eq } from 'drizzle-orm'
import { type Activity, buildActivityFeed } from '#/core/activity'
import { boostedPoints, factorAt } from '#/core/boosts'
import { localDay } from '#/core/days'
import { isSessionRunning, sessionConsumedMinutes } from '#/core/screen-sessions'
import { resolveSettings } from '#/core/settings'
import { isDifficulty } from '#/core/validation'
import { getDb } from '#/db'
import { challenge, completion, household, screenSession } from '#/db/schema'
import { AppError } from '#/lib/app-errors'
import { childIdSchema } from '#/lib/schemas'
import { requireChildOfHousehold } from '#/server/guards'
import { loadBonuses, loadModifiersFor } from '#/server/progress-data'

/** Nombre d'activités affichées sur la page de l'enfant. */
const FEED_SIZE = 15

/**
 * Dernières activités d'un enfant (page enfant de l'espace parent) : défis déclarés avec leur
 * issue, coups de pouce et sessions de temps d'écran, du plus récent au plus ancien.
 */
export const getChildActivity = createServerFn({ method: 'GET' })
  .validator(childIdSchema)
  .handler(async ({ data }) => {
    const row = await requireChildOfHousehold(data.childId)
    const db = getDb()
    const [home, completions, sessions, bonuses, modifiersByChild] = await Promise.all([
      db
        .select({ timezone: household.timezone, settings: household.settings })
        .from(household)
        .where(eq(household.id, row.householdId))
        .get(),
      db
        .select({
          id: completion.id,
          day: completion.day,
          status: completion.status,
          difficulty: completion.difficulty,
          declaredAt: completion.declaredAt,
          validatedAt: completion.validatedAt,
          improvisedTitle: completion.improvisedTitle,
          improvisedEmoji: completion.improvisedEmoji,
          challengeTitle: challenge.title,
          challengeEmoji: challenge.emoji,
          challengeId: completion.challengeId,
          flashId: completion.flashId,
        })
        .from(completion)
        .leftJoin(challenge, eq(challenge.id, completion.challengeId))
        .where(eq(completion.childId, row.id))
        .orderBy(desc(completion.declaredAt))
        .limit(FEED_SIZE)
        .all(),
      db
        .select()
        .from(screenSession)
        .where(eq(screenSession.childId, row.id))
        .orderBy(desc(screenSession.startedAt))
        .limit(FEED_SIZE)
        .all(),
      loadBonuses(row.id),
      loadModifiersFor([row.id]),
    ])
    if (!home) throw new Error(AppError.noHousehold)

    const settings = resolveSettings(home.settings)
    // Mode fusée ou tortue à la déclaration : mêmes points que ceux comptés dans le niveau.
    const modifiers = modifiersByChild.get(row.id) ?? []
    const now = Date.now()

    const completionItems: Activity[] = completions.map((c) => {
      // Un défi éclair a un titre copié, mais n'est pas un improvisé.
      const improvised = c.challengeId === null && c.flashId === null && c.improvisedTitle !== null
      return {
        kind: 'completion',
        id: c.id,
        at: (c.status !== 'pending' && c.validatedAt ? c.validatedAt : c.declaredAt).getTime(),
        day: c.day,
        title: c.improvisedTitle ?? c.challengeTitle ?? '',
        emoji: c.improvisedEmoji ?? c.challengeEmoji ?? '⭐',
        improvised,
        status: c.status,
        points:
          c.status === 'validated' && isDifficulty(c.difficulty)
            ? boostedPoints(settings.gains[c.difficulty], factorAt(modifiers, c.declaredAt.getTime()))
            : null,
      }
    })

    const screenItems: Activity[] = sessions.map((s) => {
      const session = {
        startedAt: s.startedAt.getTime(),
        plannedMinutes: s.plannedMinutes,
        endedAt: s.endedAt ? s.endedAt.getTime() : null,
        usedMinutes: s.usedMinutes,
      }
      return {
        kind: 'screen',
        id: s.id,
        at: session.startedAt,
        day: s.day,
        minutes: sessionConsumedMinutes(session),
        running: isSessionRunning(session, now),
      }
    })

    const bonusItems: Activity[] = bonuses.slice(0, FEED_SIZE).map((b) => ({
      kind: 'bonus',
      id: b.id,
      at: b.createdAt,
      day: b.day,
      points: b.points,
      reason: b.reason,
      parentName: b.parentName,
    }))

    return {
      today: localDay(new Date(now), home.timezone),
      items: buildActivityFeed([completionItems, screenItems, bonusItems], FEED_SIZE),
    }
  })
