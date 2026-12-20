/**
 * Espace enfant : « Mes défis du jour », déclaration et défi improvisé (PRD §4.1, §5.2).
 * Chaque fonction passe par `requireDevice` : l'enfant est **toujours** déduit du cookie
 * d'appareil, jamais d'un paramètre envoyé par le client. Le jour est calculé ici, dans le
 * fuseau du foyer.
 */
import { createServerFn } from '@tanstack/react-start'
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm'
import { activeBoosts } from '#/core/boosts'
import { bonusCircles, recentGifts } from '#/core/circle-bonus'
import { addDays, localDay, weekStart } from '#/core/days'
import { declareRefusal } from '#/core/declare'
import { summarizeProgress } from '#/core/progress-input'
import { canDeclare, challengesForDay } from '#/core/schedule'
import { getDb } from '#/db'
import { challenge, completion, household, milestoneReward, user } from '#/db/schema'
import { AppError } from '#/lib/app-errors'
import { childTodaySchema, declareChallengeSchema, declareImprovisedSchema } from '#/lib/schemas'
import { LIBRARY } from '#/library'
import { childFlashes } from '#/server/flash-data'
import { requireDevice } from '#/server/guards'
import { boostView, loadBonuses, loadBoosts } from '#/server/progress-data'
import { notifyParentsOfDeclaration, runInBackground } from '#/server/push'

async function loadHousehold(householdId: string) {
  const row = await getDb()
    .select({ timezone: household.timezone, settings: household.settings })
    .from(household)
    .where(eq(household.id, householdId))
    .get()
  if (!row) throw new Error(AppError.noHousehold)
  return row
}

/** Aujourd'hui et hier dans le fuseau du foyer. */
function localDays(timezone: string) {
  const today = localDay(new Date(), timezone)
  return { today, yesterday: addDays(today, -1) }
}

const scheduleColumns = {
  id: challenge.id,
  title: challenge.title,
  emoji: challenge.emoji,
  recurrence: challenge.recurrence,
  daysMask: challenge.daysMask,
  timesPerWeek: challenge.timesPerWeek,
  date: challenge.date,
  timerMinutes: challenge.timerMinutes,
  active: challenge.active,
  createdAt: challenge.createdAt,
}

/** Un défi n'existe qu'à partir de son jour de création : pas de rattrapage d'un défi d'aujourd'hui sur hier. */
function existsOn(row: { createdAt: Date }, day: string, timezone: string): boolean {
  return localDay(row.createdAt, timezone) <= day
}

/** Completions d'un enfant sur la semaine (lun–dim) contenant `day`. */
function weekCompletions(childId: string, day: string) {
  const monday = weekStart(day)
  return getDb()
    .select({
      id: completion.id,
      challengeId: completion.challengeId,
      day: completion.day,
      status: completion.status,
      improvisedTitle: completion.improvisedTitle,
      improvisedEmoji: completion.improvisedEmoji,
      parentNote: completion.parentNote,
      declaredAt: completion.declaredAt,
      flashId: completion.flashId,
      /** Parent qui a saisi le défi à la place de l'enfant, ou `null`. */
      declaredByName: user.name,
    })
    .from(completion)
    .leftJoin(user, eq(user.id, completion.declaredBy))
    .where(
      and(
        eq(completion.childId, childId),
        gte(completion.day, monday),
        lte(completion.day, addDays(monday, 6)),
      ),
    )
    .orderBy(asc(completion.declaredAt))
    .all()
}

/**
 * Écran « Mes défis du jour » : défis prévus (avec statut et compteur hebdomadaire),
 * défis improvisés du jour et résumé de progression (toujours calculé à aujourd'hui).
 */
export const getChildToday = createServerFn({ method: 'GET' })
  .validator(childTodaySchema)
  .handler(async ({ data }) => {
    const { child: kid, householdId } = await requireDevice()
    const home = await loadHousehold(householdId)
    const { today, yesterday } = localDays(home.timezone)
    const tab = data.day ?? 'today'
    const day = tab === 'yesterday' ? yesterday : today
    const db = getDb()

    const now = Date.now()
    const [challenges, completions, validated, rewards, bonuses, boosts, flashes] = await Promise.all([
      db
        .select(scheduleColumns)
        .from(challenge)
        .where(and(eq(challenge.childId, kid.id), eq(challenge.active, true)))
        .orderBy(asc(challenge.createdAt), asc(challenge.id))
        .all(),
      weekCompletions(kid.id, day),
      db
        .select({
          day: completion.day,
          status: completion.status,
          difficulty: completion.difficulty,
          declaredAt: completion.declaredAt,
        })
        .from(completion)
        .where(and(eq(completion.childId, kid.id), eq(completion.status, 'validated')))
        .all(),
      db
        .select({
          id: milestoneReward.id,
          circle: milestoneReward.circle,
          label: milestoneReward.label,
          deliveredAt: milestoneReward.deliveredAt,
        })
        .from(milestoneReward)
        .where(eq(milestoneReward.childId, kid.id))
        .all(),
      loadBonuses(kid.id),
      loadBoosts(kid.id),
      tab === 'today' ? childFlashes(householdId, kid.id, now, home.timezone) : Promise.resolve([]),
    ])

    const ofDay = completions.filter((c) => c.day === day)
    /** Mot du parent sur la completion qui donne son statut au défi ce jour-là. */
    const latestFor = (challengeId: string, status: string) =>
      ofDay.filter((c) => c.challengeId === challengeId && c.status === status).at(-1)

    const existing = challenges.filter((c) => existsOn(c, day, home.timezone))
    const items = challengesForDay(existing, completions, day).map((item) => ({
      id: item.challenge.id,
      title: item.challenge.title,
      emoji: item.challenge.emoji,
      recurrence: item.challenge.recurrence,
      timerMinutes: item.challenge.timerMinutes,
      status: item.status,
      weekCount: item.weekCount ?? null,
      weekTarget: item.weekTarget ?? null,
      parentNote:
        item.status === 'todo' ? null : (latestFor(item.challenge.id, item.status)?.parentNote ?? null),
      declaredByName:
        item.status === 'todo' ? null : (latestFor(item.challenge.id, item.status)?.declaredByName ?? null),
    }))

    const improvised = ofDay
      .filter((c) => c.challengeId === null)
      .map((c) => ({
        id: c.id,
        title: c.improvisedTitle ?? '',
        emoji: c.improvisedEmoji ?? '⭐',
        status: c.status,
        parentNote: c.parentNote,
        flash: c.flashId !== null,
        declaredByName: c.declaredByName,
      }))

    const summary = summarizeProgress({
      settingsOverrides: home.settings,
      completions: validated,
      rewards,
      today,
      bonuses,
      modifiers: boosts,
    })

    // Coups de pouce d'aujourd'hui et d'hier, à montrer à l'enfant.
    const gifts = recentGifts(bonuses, today).map((b) => ({
      id: b.id,
      circles: bonusCircles(b.points, summary.pointsPerCircle),
      reason: b.reason,
      parentName: b.parentName,
    }))

    return {
      child: { name: kid.name, avatar: kid.avatar },
      tab,
      day,
      today,
      yesterday,
      challenges: items,
      improvised,
      gifts,
      flashes,
      boosts: activeBoosts(boosts, now).map(boostView),
      now,
      nextRewards: summary.nextRewards,
      progress: {
        level: summary.level,
        circleProgress: summary.circleProgress,
        rank: summary.rank,
        nextRank: summary.nextRank,
        progressToNextRank: summary.progressToNextRank,
        circlesToNextRank: summary.circlesToNextRank,
        streak: summary.streak,
        screenMinutesToday: summary.screenMinutesToday,
      },
    }
  })

/**
 * « Je l'ai fait ! » : crée une completion en attente de validation.
 * Refusée hors aujourd'hui/hier, pour un défi d'un autre enfant ou inactif, non prévu ce jour-là,
 * ou déjà déclaré (en attente ou validé). Une completion refusée n'empêche pas de redéclarer.
 */
export const declareChallenge = createServerFn({ method: 'POST' })
  .validator(declareChallengeSchema)
  .handler(async ({ data }) => {
    const { child: kid, householdId } = await requireDevice()
    const home = await loadHousehold(householdId)
    const { today } = localDays(home.timezone)
    if (!canDeclare(data.day, today)) throw new Error(AppError.declareDayClosed)

    const db = getDb()
    const target = await db
      .select(scheduleColumns)
      .from(challenge)
      .where(
        and(eq(challenge.id, data.challengeId), eq(challenge.childId, kid.id), eq(challenge.active, true)),
      )
      .get()
    if (!target) throw new Error(AppError.declareUnavailable)
    if (!existsOn(target, data.day, home.timezone)) throw new Error(AppError.declareNotDue)

    const completions = await db
      .select({ challengeId: completion.challengeId, day: completion.day, status: completion.status })
      .from(completion)
      .where(
        and(
          eq(completion.childId, kid.id),
          eq(completion.challengeId, target.id),
          gte(completion.day, weekStart(data.day)),
          lte(completion.day, addDays(weekStart(data.day), 6)),
        ),
      )
      .all()
    const refusal = declareRefusal({ challenge: target, completions, day: data.day, today })
    if (refusal === 'day_closed') throw new Error(AppError.declareDayClosed)
    if (refusal === 'already_declared') throw new Error(AppError.declareAlready)
    if (refusal === 'not_due') throw new Error(AppError.declareNotDue)

    // Insertion conditionnelle : deux appuis simultanés ne créent qu'une seule completion.
    const id = crypto.randomUUID()
    const result = await db.run(sql`
      INSERT INTO completion (id, child_id, challenge_id, day, declared_at, status)
      SELECT ${id}, ${kid.id}, ${target.id}, ${data.day}, ${Date.now()}, 'pending'
      WHERE NOT EXISTS (
        SELECT 1 FROM completion
        WHERE child_id = ${kid.id} AND challenge_id = ${target.id} AND day = ${data.day}
          AND status IN ('pending', 'validated')
      )`)
    if (!result.meta.changes) throw new Error(AppError.declareAlready)

    // Notifie les parents sans retarder la réponse à l'enfant.
    runInBackground(notifyParentsOfDeclaration({ householdId, completionId: id }))

    return { id }
  })

/** « J'ai fait autre chose ! » : défi improvisé, en attente. Le parent choisira la difficulté. */
export const declareImprovised = createServerFn({ method: 'POST' })
  .validator(declareImprovisedSchema)
  .handler(async ({ data }) => {
    const { child: kid, householdId } = await requireDevice()
    const home = await loadHousehold(householdId)
    const { today } = localDays(home.timezone)
    if (!canDeclare(data.day, today)) throw new Error(AppError.declareDayClosed)

    const row = await getDb()
      .insert(completion)
      .values({
        childId: kid.id,
        challengeId: null,
        improvisedTitle: data.title,
        improvisedEmoji: data.emoji,
        day: data.day,
        declaredAt: new Date(),
        status: 'pending',
      })
      .returning({ id: completion.id })
      .get()

    runInBackground(notifyParentsOfDeclaration({ householdId, completionId: row.id }))

    return { id: row.id }
  })

/**
 * Catalogue proposé quand l'enfant tape un défi improvisé : ses défis puis la bibliothèque,
 * sans les points. Un défi à lui encore à faire aujourd'hui sera déclaré tel quel.
 */
export const getImprovSuggestions = createServerFn({ method: 'GET' }).handler(async () => {
  const { child: kid } = await requireDevice()
  const own = await getDb()
    .select({ id: challenge.id, title: challenge.title, emoji: challenge.emoji })
    .from(challenge)
    .where(and(eq(challenge.childId, kid.id), eq(challenge.active, true)))
    .orderBy(asc(challenge.createdAt))
    .all()
  const seen = new Set(own.map((c) => c.title.toLocaleLowerCase('fr')))
  const library = LIBRARY.filter((c) => !seen.has(c.title.toLocaleLowerCase('fr'))).map((c) => ({
    id: null,
    title: c.title,
    emoji: c.emoji,
  }))
  return [...own, ...library]
})
