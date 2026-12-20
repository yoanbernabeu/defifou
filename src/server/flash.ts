/**
 * Défis éclair (cf. `core/flash`) : lancés par un parent pour tous les enfants du foyer,
 * réservés par le premier enfant (« Je m'en occupe ! »), puis finis (« C'est fini ! »).
 */
import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, gt, or, sql } from 'drizzle-orm'
import { localDay } from '#/core/days'
import { flashEnd, isReservedToday } from '#/core/flash'
import { getDb } from '#/db'
import { child, flashChallenge, household, user } from '#/db/schema'
import { AppError } from '#/lib/app-errors'
import { createFlashSchema, flashIdSchema } from '#/lib/schemas'
import { claimsOf } from '#/server/flash-data'
import { requireDevice, requireParent } from '#/server/guards'
import { notifyParentsOfDeclaration, runInBackground } from '#/server/push'

/** Les défis éclair restent listés côté parent jusqu'à 12 h après leur fin. */
const RECENT_MS = 12 * 3_600_000

async function householdTimezone(householdId: string): Promise<string> {
  const row = await getDb()
    .select({ timezone: household.timezone })
    .from(household)
    .where(eq(household.id, householdId))
    .get()
  if (!row) throw new Error(AppError.noHousehold)
  return row.timezone
}

/** Défis éclair du foyer : en cours et récents, avec l'enfant qui l'a réservé et où il en est. */
export const listFlashes = createServerFn({ method: 'GET' }).handler(async () => {
  const { householdId } = await requireParent()
  const timezone = await householdTimezone(householdId)
  const now = Date.now()
  const today = localDay(new Date(now), timezone)
  const since = new Date(now - RECENT_MS)
  const rows = await getDb()
    .select({
      id: flashChallenge.id,
      title: flashChallenge.title,
      emoji: flashChallenge.emoji,
      difficulty: flashChallenge.difficulty,
      endsAt: flashChallenge.endsAt,
      claimedAt: flashChallenge.claimedAt,
      takerId: child.id,
      takerName: child.name,
      takerAvatar: child.avatar,
      parentName: user.name,
    })
    .from(flashChallenge)
    .leftJoin(user, eq(user.id, flashChallenge.createdBy))
    .leftJoin(child, eq(child.id, flashChallenge.claimedBy))
    .where(
      and(
        eq(flashChallenge.householdId, householdId),
        or(gt(flashChallenge.endsAt, since), gt(flashChallenge.claimedAt, since)),
      ),
    )
    .orderBy(desc(flashChallenge.endsAt))
    .all()
  const claims = await claimsOf(rows.map((r) => r.id))
  return {
    now,
    items: rows.map((r) => {
      // Où en est l'enfant qui l'a réservé : dernière déclaration, sinon « s'en occupe ».
      const last = claims
        .filter((c) => c.flashId === r.id && c.childId === r.takerId)
        .sort((a, b) => b.declaredAt.getTime() - a.declaredAt.getTime())[0]
      const status: 'reserved' | 'pending' | 'validated' =
        last && last.status !== 'refused' ? last.status : 'reserved'
      // Réservé un jour passé sans être fini : la réservation est tombée.
      const stale = status === 'reserved' && (!r.claimedAt || localDay(r.claimedAt, timezone) !== today)
      return {
        id: r.id,
        title: r.title,
        emoji: r.emoji,
        difficulty: r.difficulty,
        endsAt: r.endsAt.getTime(),
        parentName: r.parentName,
        taker:
          !stale && r.takerId && r.takerName && r.takerAvatar
            ? { id: r.takerId, name: r.takerName, avatar: r.takerAvatar, status }
            : null,
      }
    }),
  }
})

/** Lance un défi éclair pour tous les enfants du foyer. */
export const createFlash = createServerFn({ method: 'POST' })
  .validator(createFlashSchema)
  .handler(async ({ data }) => {
    const { user: parent, householdId } = await requireParent()
    const now = Date.now()
    return getDb()
      .insert(flashChallenge)
      .values({
        householdId,
        title: data.title,
        emoji: data.emoji,
        difficulty: data.difficulty,
        startsAt: new Date(now),
        endsAt: new Date(flashEnd(now, data.minutes)),
        createdBy: parent.id,
      })
      .returning({ id: flashChallenge.id })
      .get()
  })

/**
 * Arrête un défi éclair : il n'est plus proposé, et une réservation en cours est annulée.
 * Impossible une fois qu'un enfant a dit « C'est fini ! » (la déclaration suit son cours).
 */
export const cancelFlash = createServerFn({ method: 'POST' })
  .validator(flashIdSchema)
  .handler(async ({ data }) => {
    const { householdId } = await requireParent()
    const now = Date.now()
    const result = await getDb().run(sql`
      UPDATE flash_challenge
      SET ends_at = MIN(ends_at, ${now}), claimed_by = NULL, claimed_at = NULL
      WHERE id = ${data.flashId} AND household_id = ${householdId}
        AND (ends_at > ${now} OR claimed_by IS NOT NULL)
        AND NOT EXISTS (
          SELECT 1 FROM completion c WHERE c.flash_id = flash_challenge.id AND c.status IN ('pending', 'validated')
        )`)
    if (!result.meta.changes) throw new Error(AppError.notFound)
    return { ok: true }
  })

/**
 * « Je m'en occupe ! » : l'enfant réserve le défi éclair avant la fin du compte à rebours.
 * Mise à jour conditionnelle : deux enfants rapides, un seul le réserve.
 */
export const reserveFlash = createServerFn({ method: 'POST' })
  .validator(flashIdSchema)
  .handler(async ({ data }) => {
    const { child: kid, householdId } = await requireDevice()
    const timezone = await householdTimezone(householdId)
    const now = Date.now()
    const flash = await getDb()
      .select({
        endsAt: flashChallenge.endsAt,
        claimedBy: flashChallenge.claimedBy,
        claimedAt: flashChallenge.claimedAt,
      })
      .from(flashChallenge)
      .where(and(eq(flashChallenge.id, data.flashId), eq(flashChallenge.householdId, householdId)))
      .get()
    if (!flash || flash.endsAt.getTime() <= now) throw new Error(AppError.flashExpired)
    const today = localDay(new Date(now), timezone)
    const claimedDay = flash.claimedAt ? localDay(flash.claimedAt, timezone) : null
    if (isReservedToday({ endsAt: flash.endsAt.getTime(), claimedBy: flash.claimedBy, claimedDay }, today))
      throw new Error(AppError.flashTaken)

    // Libre, ou réservé un jour passé sans être fini. La réservation lue sert de verrou : si un
    // autre enfant l'a prise entre-temps, la mise à jour ne touche aucune ligne.
    const seen = flash.claimedAt ? sql`claimed_at = ${flash.claimedAt.getTime()}` : sql`claimed_by IS NULL`
    const result = await getDb().run(sql`
      UPDATE flash_challenge SET claimed_by = ${kid.id}, claimed_at = ${now}
      WHERE id = ${data.flashId} AND household_id = ${householdId} AND ends_at > ${now} AND ${seen}
        AND NOT EXISTS (
          SELECT 1 FROM completion c WHERE c.flash_id = flash_challenge.id AND c.status IN ('pending', 'validated')
        )`)
    if (!result.meta.changes) throw new Error(AppError.flashTaken)
    return { ok: true }
  })

/**
 * « C'est fini ! » : crée la déclaration à valider. Il faut l'avoir réservé, le jour même, et ne
 * pas avoir déjà une déclaration en attente ou validée (une refusée peut être refaite).
 */
export const finishFlash = createServerFn({ method: 'POST' })
  .validator(flashIdSchema)
  .handler(async ({ data }) => {
    const { child: kid, householdId } = await requireDevice()
    const timezone = await householdTimezone(householdId)
    const now = Date.now()
    const today = localDay(new Date(now), timezone)
    const flash = await getDb()
      .select({ claimedBy: flashChallenge.claimedBy, claimedAt: flashChallenge.claimedAt })
      .from(flashChallenge)
      .where(and(eq(flashChallenge.id, data.flashId), eq(flashChallenge.householdId, householdId)))
      .get()
    if (!flash || flash.claimedBy !== kid.id || !flash.claimedAt) throw new Error(AppError.flashTaken)
    if (localDay(flash.claimedAt, timezone) !== today) throw new Error(AppError.flashExpired)

    const id = crypto.randomUUID()
    const result = await getDb().run(sql`
      INSERT INTO completion (id, child_id, flash_id, improvised_title, improvised_emoji, day, declared_at, status)
      SELECT ${id}, ${kid.id}, f.id, f.title, f.emoji, ${today}, ${now}, 'pending'
      FROM flash_challenge f
      WHERE f.id = ${data.flashId} AND f.claimed_by = ${kid.id}
        AND NOT EXISTS (
          SELECT 1 FROM completion c WHERE c.flash_id = f.id AND c.status IN ('pending', 'validated')
        )`)
    if (!result.meta.changes) throw new Error(AppError.declareAlready)

    runInBackground(notifyParentsOfDeclaration({ householdId, completionId: id }))
    return { id }
  })

/** « Je laisse tomber » : rend le défi aux autres (s'il reste du temps), tant qu'il n'est pas fini. */
export const abandonFlash = createServerFn({ method: 'POST' })
  .validator(flashIdSchema)
  .handler(async ({ data }) => {
    const { child: kid, householdId } = await requireDevice()
    const result = await getDb().run(sql`
      UPDATE flash_challenge SET claimed_by = NULL, claimed_at = NULL
      WHERE id = ${data.flashId} AND household_id = ${householdId} AND claimed_by = ${kid.id}
        AND NOT EXISTS (
          SELECT 1 FROM completion c WHERE c.flash_id = flash_challenge.id AND c.status IN ('pending', 'validated')
        )`)
    if (!result.meta.changes) throw new Error(AppError.declareAlready)
    return { ok: true }
  })
