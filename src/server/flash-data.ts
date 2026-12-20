/**
 * Lectures des défis éclair partagées par les server functions (parent et enfant). Aucune
 * autorisation ici : l'appelant a déjà passé un guard. Module serveur uniquement : il ne doit
 * pas être importé par un composant (il tire la base de données dans le bundle client).
 */
import { and, eq, gt, inArray, isNotNull, or } from 'drizzle-orm'
import { localDay } from '#/core/days'
import { flashState } from '#/core/flash'
import { getDb } from '#/db'
import { completion, flashChallenge } from '#/db/schema'

/** Un défi réservé reste à finir jusqu'au lendemain de sa réservation au plus. */
const RESERVED_MAX_MS = 36 * 3_600_000

/** Déclarations (refusées comprises) des défis éclair donnés. */
export async function claimsOf(flashIds: string[]) {
  if (flashIds.length === 0) return []
  return getDb()
    .select({
      flashId: completion.flashId,
      childId: completion.childId,
      status: completion.status,
      declaredAt: completion.declaredAt,
    })
    .from(completion)
    .where(inArray(completion.flashId, flashIds))
    .all()
}

/**
 * Défis éclair à montrer à un enfant : ceux qu'il peut réserver (`open`) et ceux qu'il a réservés
 * sans les avoir finis (`reserved`). Les défis finis apparaissent avec ses déclarations du jour.
 */
export async function childFlashes(householdId: string, childId: string, now: number, timezone: string) {
  const today = localDay(new Date(now), timezone)
  const rows = await getDb()
    .select({
      id: flashChallenge.id,
      title: flashChallenge.title,
      emoji: flashChallenge.emoji,
      endsAt: flashChallenge.endsAt,
      claimedBy: flashChallenge.claimedBy,
      claimedAt: flashChallenge.claimedAt,
    })
    .from(flashChallenge)
    .where(
      and(
        eq(flashChallenge.householdId, householdId),
        or(
          gt(flashChallenge.endsAt, new Date(now)),
          and(eq(flashChallenge.claimedBy, childId), isNotNull(flashChallenge.claimedAt)),
        ),
      ),
    )
    .orderBy(flashChallenge.endsAt)
    .all()
  const claims = await claimsOf(rows.map((r) => r.id))
  return rows.flatMap((r) => {
    if (r.claimedAt && now - r.claimedAt.getTime() > RESERVED_MAX_MS) return []
    const state = flashState(
      {
        endsAt: r.endsAt.getTime(),
        claimedBy: r.claimedBy,
        claimedDay: r.claimedAt ? localDay(r.claimedAt, timezone) : null,
      },
      claims.filter((c) => c.flashId === r.id).map((c) => ({ childId: c.childId, status: c.status })),
      childId,
      now,
      today,
    )
    if (state !== 'open' && state !== 'reserved') return []
    return [{ id: r.id, title: r.title, emoji: r.emoji, endsAt: r.endsAt.getTime(), state }]
  })
}
