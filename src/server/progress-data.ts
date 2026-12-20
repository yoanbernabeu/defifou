/**
 * Lectures partagées par les server functions de progression (parent) et de l'espace enfant :
 * coups de pouce des parents et sessions de temps d'écran. Aucune autorisation ici : l'appelant
 * a déjà passé un guard et ne transmet que l'identifiant de l'enfant qu'il a obtenu.
 */
import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm'
import type { BoostKind, PointModifier } from '#/core/boosts'
import { type ScreenSessionLike, type ScreenTimeView, summarizeScreenTime } from '#/core/screen-sessions'
import { getDb } from '#/db'
import { boost, circleBonus, screenSession, user } from '#/db/schema'

export interface BonusRow {
  id: string
  day: string
  points: number
  reason: string | null
  /** Prénom du parent qui l'a offert, ou `null` (compte supprimé). */
  parentName: string | null
  createdAt: number
}

/** Tous les coups de pouce d'un enfant, du plus récent au plus ancien. */
export async function loadBonuses(childId: string): Promise<BonusRow[]> {
  const rows = await getDb()
    .select({
      id: circleBonus.id,
      day: circleBonus.day,
      points: circleBonus.points,
      reason: circleBonus.reason,
      parentName: user.name,
      createdAt: circleBonus.createdAt,
    })
    .from(circleBonus)
    .leftJoin(user, eq(user.id, circleBonus.createdBy))
    .where(eq(circleBonus.childId, childId))
    .orderBy(desc(circleBonus.createdAt))
    .all()
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.getTime() }))
}

export type ScreenSessionRow = ScreenSessionLike & { id: string; day: string }

/** Sessions d'écran du jour, plus celles encore ouvertes (quel que soit leur jour). */
export async function loadScreenSessions(childId: string, today: string): Promise<ScreenSessionRow[]> {
  const rows = await getDb()
    .select()
    .from(screenSession)
    .where(
      and(
        eq(screenSession.childId, childId),
        or(eq(screenSession.day, today), isNull(screenSession.endedAt)),
      ),
    )
    .all()
  return rows.map((r) => ({
    id: r.id,
    day: r.day,
    startedAt: r.startedAt.getTime(),
    plannedMinutes: r.plannedMinutes,
    endedAt: r.endedAt ? r.endedAt.getTime() : null,
    usedMinutes: r.usedMinutes,
  }))
}

/** Temps d'écran du jour : gagné (déjà calculé), consommé, solde et session en cours. */
export async function loadScreenTime(
  childId: string,
  earned: number,
  today: string,
): Promise<ScreenTimeView> {
  const sessions = await loadScreenSessions(childId, today)
  return summarizeScreenTime({ earned, sessions, today, now: Date.now() })
}

export interface BoostRow {
  id: string
  kind: BoostKind
  reason: string | null
  startsAt: number
  endsAt: number
  /** Prénom du parent qui l'a lancé, ou `null` (compte supprimé). */
  parentName: string | null
}

/** Tous les modes fusée et tortue d'un enfant (nécessaires au calcul des points), du plus récent au plus ancien. */
export async function loadBoosts(childId: string): Promise<BoostRow[]> {
  const rows = await getDb()
    .select({
      id: boost.id,
      kind: boost.kind,
      reason: boost.reason,
      startsAt: boost.startsAt,
      endsAt: boost.endsAt,
      parentName: user.name,
    })
    .from(boost)
    .leftJoin(user, eq(user.id, boost.createdBy))
    .where(eq(boost.childId, childId))
    .orderBy(desc(boost.startsAt))
    .all()
  return rows.map((r) => ({ ...r, startsAt: r.startsAt.getTime(), endsAt: r.endsAt.getTime() }))
}

/** Vue sérialisable d'un mode en cours, pour l'enfant comme pour le parent. */
/** Modes (fusée, tortue) de plusieurs enfants, pour multiplier les points de leurs défis. */
export async function loadModifiersFor(childIds: readonly string[]): Promise<Map<string, PointModifier[]>> {
  const byChild = new Map<string, PointModifier[]>()
  if (childIds.length === 0) return byChild
  const rows = await getDb()
    .select({ childId: boost.childId, kind: boost.kind, startsAt: boost.startsAt, endsAt: boost.endsAt })
    .from(boost)
    .where(inArray(boost.childId, [...new Set(childIds)]))
    .all()
  for (const r of rows) {
    const list = byChild.get(r.childId) ?? []
    list.push({ kind: r.kind, startsAt: r.startsAt.getTime(), endsAt: r.endsAt.getTime() })
    byChild.set(r.childId, list)
  }
  return byChild
}

export function boostView(row: BoostRow) {
  return {
    id: row.id,
    kind: row.kind,
    reason: row.reason,
    endsAt: row.endsAt,
    parentName: row.parentName,
  }
}
