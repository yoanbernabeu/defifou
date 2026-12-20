/**
 * Saisie par un parent à la place de l'enfant : le défi est **validé d'office** et l'enfant voit
 * « Saisi par … ». Mêmes règles que pour l'enfant : aujourd'hui ou hier, pas de doublon, défi prévu.
 */
import { createServerFn } from '@tanstack/react-start'
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm'
import { addDays, localDay, weekStart } from '#/core/days'
import { declareRefusal } from '#/core/declare'
import { canDeclare, challengesForDay } from '#/core/schedule'
import { getDb } from '#/db'
import { challenge, completion, household } from '#/db/schema'
import { AppError } from '#/lib/app-errors'
import { childIdSchema, declareForChildSchema } from '#/lib/schemas'
import { requireParentOfChild } from '#/server/guards'

/** Défis prévus aujourd'hui pour l'enfant, avec leur statut : ceux « à faire » peuvent être saisis. */
export const getChildDayForParent = createServerFn({ method: 'GET' })
  .validator(childIdSchema)
  .handler(async ({ data }) => {
    const { child: kid } = await requireParentOfChild(data.childId)
    const db = getDb()
    const home = await db
      .select({ timezone: household.timezone })
      .from(household)
      .where(eq(household.id, kid.householdId))
      .get()
    if (!home) throw new Error(AppError.noHousehold)
    const today = localDay(new Date(), home.timezone)
    const monday = weekStart(today)
    const [challenges, completions] = await Promise.all([
      db
        .select({
          id: challenge.id,
          title: challenge.title,
          emoji: challenge.emoji,
          difficulty: challenge.difficulty,
          recurrence: challenge.recurrence,
          daysMask: challenge.daysMask,
          timesPerWeek: challenge.timesPerWeek,
          date: challenge.date,
          active: challenge.active,
          createdAt: challenge.createdAt,
        })
        .from(challenge)
        .where(and(eq(challenge.childId, kid.id), eq(challenge.active, true)))
        .orderBy(asc(challenge.createdAt), asc(challenge.id))
        .all(),
      db
        .select({ challengeId: completion.challengeId, day: completion.day, status: completion.status })
        .from(completion)
        .where(
          and(
            eq(completion.childId, kid.id),
            gte(completion.day, monday),
            lte(completion.day, addDays(monday, 6)),
          ),
        )
        .all(),
    ])
    const existing = challenges.filter((c) => localDay(c.createdAt, home.timezone) <= today)
    return {
      today,
      items: challengesForDay(existing, completions, today).map((item) => ({
        id: item.challenge.id,
        title: item.challenge.title,
        emoji: item.challenge.emoji,
        difficulty: item.challenge.difficulty,
        status: item.status,
      })),
    }
  })

export const declareForChild = createServerFn({ method: 'POST' })
  .validator(declareForChildSchema)
  .handler(async ({ data }) => {
    const { user: parent, child: kid } = await requireParentOfChild(data.childId)
    const db = getDb()
    const home = await db
      .select({ timezone: household.timezone })
      .from(household)
      .where(eq(household.id, kid.householdId))
      .get()
    if (!home) throw new Error(AppError.noHousehold)
    const now = Date.now()
    const today = localDay(new Date(now), home.timezone)
    if (!canDeclare(data.day, today)) throw new Error(AppError.declareDayClosed)

    const id = crypto.randomUUID()

    if (data.kind === 'free') {
      await db.insert(completion).values({
        id,
        childId: kid.id,
        challengeId: null,
        improvisedTitle: data.title,
        improvisedEmoji: data.emoji,
        day: data.day,
        declaredAt: new Date(now),
        declaredBy: parent.id,
        status: 'validated',
        difficulty: data.difficulty,
        validatedBy: parent.id,
        validatedAt: new Date(now),
      })
      return { id }
    }

    const target = await db
      .select({
        id: challenge.id,
        difficulty: challenge.difficulty,
        recurrence: challenge.recurrence,
        daysMask: challenge.daysMask,
        timesPerWeek: challenge.timesPerWeek,
        date: challenge.date,
        active: challenge.active,
        createdAt: challenge.createdAt,
      })
      .from(challenge)
      .where(
        and(eq(challenge.id, data.challengeId), eq(challenge.childId, kid.id), eq(challenge.active, true)),
      )
      .get()
    if (!target) throw new Error(AppError.notFound)
    if (localDay(target.createdAt, home.timezone) > data.day) throw new Error(AppError.declareNotDue)

    const monday = weekStart(data.day)
    const completions = await db
      .select({ challengeId: completion.challengeId, day: completion.day, status: completion.status })
      .from(completion)
      .where(
        and(
          eq(completion.childId, kid.id),
          eq(completion.challengeId, target.id),
          gte(completion.day, monday),
          lte(completion.day, addDays(monday, 6)),
        ),
      )
      .all()
    const refusal = declareRefusal({ challenge: target, completions, day: data.day, today })
    if (refusal === 'day_closed') throw new Error(AppError.declareDayClosed)
    if (refusal === 'already_declared') throw new Error(AppError.declareAlready)
    if (refusal === 'not_due') throw new Error(AppError.declareNotDue)

    // Même garde que côté enfant : jamais deux completions actives le même jour.
    const result = await db.run(sql`
      INSERT INTO completion (id, child_id, challenge_id, day, declared_at, declared_by, status, difficulty, validated_by, validated_at)
      SELECT ${id}, ${kid.id}, ${target.id}, ${data.day}, ${now}, ${parent.id}, 'validated', ${target.difficulty}, ${parent.id}, ${now}
      WHERE NOT EXISTS (
        SELECT 1 FROM completion
        WHERE child_id = ${kid.id} AND challenge_id = ${target.id} AND day = ${data.day}
          AND status IN ('pending', 'validated')
      )`)
    if (!result.meta.changes) throw new Error(AppError.declareAlready)
    return { id }
  })
