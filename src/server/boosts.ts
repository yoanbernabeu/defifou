/**
 * Modes fusée (×2) et tortue (×½) lancés par un parent pour un ou plusieurs enfants du foyer
 * (cf. `core/boosts`). Le foyer est déduit de la session : un enfant d'un autre foyer est introuvable.
 */
import { createServerFn } from '@tanstack/react-start'
import { and, eq, gt, inArray, isNull, ne } from 'drizzle-orm'
import { boostEnd } from '#/core/boosts'
import { getDb } from '#/db'
import { boost, child } from '#/db/schema'
import { AppError } from '#/lib/app-errors'
import { boostIdSchema, startBoostSchema } from '#/lib/schemas'
import { requireChildOfHousehold, requireParent } from '#/server/guards'

/** Modes en cours de tous les enfants (non archivés) du foyer. */
export const listHouseholdBoosts = createServerFn({ method: 'GET' }).handler(async () => {
  const { householdId } = await requireParent()
  const now = Date.now()
  const rows = await getDb()
    .select({
      id: boost.id,
      childId: child.id,
      childName: child.name,
      childAvatar: child.avatar,
      kind: boost.kind,
      reason: boost.reason,
      endsAt: boost.endsAt,
    })
    .from(boost)
    .innerJoin(child, eq(child.id, boost.childId))
    .where(and(eq(child.householdId, householdId), isNull(child.archivedAt), gt(boost.endsAt, new Date(now))))
    .orderBy(boost.endsAt)
    .all()
  return { now, items: rows.map((r) => ({ ...r, endsAt: r.endsAt.getTime() })) }
})

/**
 * Lance un mode pour `minutes` minutes, pour chaque enfant choisi. Un seul mode à la fois par
 * enfant : si l'un d'eux est dans l'autre mode, rien n'est lancé (`BOOST_OTHER_ACTIVE`). Relancer
 * le même mode le remplace (nouvelle durée, nouvelle raison).
 */
export const startBoost = createServerFn({ method: 'POST' })
  .validator(startBoostSchema)
  .handler(async ({ data }) => {
    const { user, householdId } = await requireParent()
    const db = getDb()
    const childIds = [...new Set(data.childIds)]
    const kids = await db
      .select({ id: child.id })
      .from(child)
      .where(and(eq(child.householdId, householdId), isNull(child.archivedAt), inArray(child.id, childIds)))
      .all()
    if (kids.length !== childIds.length) throw new Error(AppError.notFound)

    const now = new Date()
    const other = await db
      .select({ id: boost.id })
      .from(boost)
      .where(and(inArray(boost.childId, childIds), ne(boost.kind, data.kind), gt(boost.endsAt, now)))
      .get()
    if (other) throw new Error(AppError.boostOtherActive)

    const endsAt = new Date(boostEnd(now.getTime(), data.minutes))
    await db.batch([
      db
        .update(boost)
        .set({ endsAt: now })
        .where(and(inArray(boost.childId, childIds), eq(boost.kind, data.kind), gt(boost.endsAt, now))),
      db.insert(boost).values(
        childIds.map((childId) => ({
          childId,
          kind: data.kind,
          reason: data.reason,
          startsAt: now,
          endsAt,
          createdBy: user.id,
        })),
      ),
    ])
    return { count: childIds.length }
  })

/** Arrête un mode en cours : sa fin est avancée à maintenant, l'historique reste. */
export const stopBoost = createServerFn({ method: 'POST' })
  .validator(boostIdSchema)
  .handler(async ({ data }) => {
    const row = await requireChildOfHousehold(data.childId)
    const now = new Date()
    const updated = await getDb()
      .update(boost)
      .set({ endsAt: now })
      .where(and(eq(boost.id, data.boostId), eq(boost.childId, row.id), gt(boost.endsAt, now)))
      .returning({ id: boost.id })
      .get()
    if (!updated) throw new Error(AppError.notFound)
    return { ok: true }
  })
