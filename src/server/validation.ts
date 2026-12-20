/**
 * Validation par le parent des défis déclarés par l'enfant (PRD §5.3).
 * Chaque fonction passe par `requireParent` et filtre sur le foyer du parent connecté :
 * une completion d'un autre foyer est introuvable (`NOT_FOUND`).
 *
 * Idempotence : la mise à jour ne porte que sur une completion encore `pending`
 * (`UPDATE … WHERE id = ? AND status = 'pending'`). Si deux parents valident en même temps,
 * une seule écriture passe ; l'autre reçoit `COMPLETION_ALREADY_HANDLED`.
 */
import { createServerFn } from '@tanstack/react-start'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import { activeBoosts, factorAt, type PointModifier } from '#/core/boosts'
import { localDay } from '#/core/days'
import { resolveSettings } from '#/core/settings'
import { effectiveDifficulty, isCatchUp, isDifficulty, localTime, relativeDay } from '#/core/validation'
import { getDb } from '#/db'
import { challenge, child, completion, flashChallenge, household, user } from '#/db/schema'
import { AppError } from '#/lib/app-errors'
import { completionIdSchema, refuseCompletionSchema, validateCompletionSchema } from '#/lib/schemas'
import { requireParent } from '#/server/guards'
import { loadModifiersFor } from '#/server/progress-data'

function selectCompletions() {
  const handler = alias(user, 'handler')
  const columns = {
    id: completion.id,
    childId: child.id,
    childName: child.name,
    childAvatar: child.avatar,
    challengeId: completion.challengeId,
    challengeTitle: challenge.title,
    challengeEmoji: challenge.emoji,
    challengeDifficulty: challenge.difficulty,
    flashId: completion.flashId,
    flashDifficulty: flashChallenge.difficulty,
    improvisedTitle: completion.improvisedTitle,
    improvisedEmoji: completion.improvisedEmoji,
    day: completion.day,
    declaredAt: completion.declaredAt,
    status: completion.status,
    difficulty: completion.difficulty,
    parentNote: completion.parentNote,
    handledAt: completion.validatedAt,
    handledByName: handler.name,
  }
  return getDb()
    .select(columns)
    .from(completion)
    .innerJoin(child, eq(child.id, completion.childId))
    .leftJoin(challenge, eq(challenge.id, completion.challengeId))
    .leftJoin(flashChallenge, eq(flashChallenge.id, completion.flashId))
    .leftJoin(handler, eq(handler.id, completion.validatedBy))
}

/**
 * Ligne lue par `selectCompletions`. Type écrit à la main : un `typeof selectCompletions` garderait
 * la fonction (et la base de données) dans le bundle client après compilation des server functions.
 */
interface CompletionRow {
  id: string
  childId: string
  childName: string
  childAvatar: string
  challengeId: string | null
  challengeTitle: string | null
  challengeEmoji: string | null
  challengeDifficulty: number | null
  flashId: string | null
  flashDifficulty: number | null
  improvisedTitle: string | null
  improvisedEmoji: string | null
  day: string
  declaredAt: Date
  status: 'pending' | 'validated' | 'refused'
  difficulty: number | null
  parentNote: string | null
  handledAt: Date | null
  handledByName: string | null
}

async function loadHousehold(householdId: string) {
  const row = await getDb()
    .select({ timezone: household.timezone, settings: household.settings })
    .from(household)
    .where(eq(household.id, householdId))
    .get()
  if (!row) throw new Error(AppError.noHousehold)
  return { timezone: row.timezone, settings: resolveSettings(row.settings) }
}

/** Vue d'une completion pour l'écran parent : titre et emoji du défi ou de l'improvisé, jour, heure. */
function toView(row: CompletionRow, timezone: string, today: string, modifiers: readonly PointModifier[]) {
  const { declaredAt, day } = row
  const at = declaredAt.getTime()
  const mode = activeBoosts(modifiers, at)[0]?.kind ?? null
  const flash = row.flashId !== null
  const improvised = row.challengeId === null && !flash
  const difficulty = flash ? row.flashDifficulty : row.challengeDifficulty
  return {
    id: row.id,
    child: { id: row.childId, name: row.childName, avatar: row.childAvatar },
    // Improvisé ou défi éclair : titre et emoji sont copiés dans la completion.
    title: (row.challengeId === null ? row.improvisedTitle : row.challengeTitle) ?? '',
    emoji: (row.challengeId === null ? row.improvisedEmoji : row.challengeEmoji) ?? '⭐',
    improvised,
    /** Défi éclair : titre et emoji copiés dans la completion, difficulté fixée au lancement. */
    flash,
    /** Difficulté du défi (null pour un improvisé : le parent la choisit). */
    challengeDifficulty: isDifficulty(difficulty) ? difficulty : null,
    day,
    relativeDay: relativeDay(day, today),
    /** Rattrapage J-1 : déclaré le lendemain du jour auquel il est rattaché. */
    catchUp: isCatchUp(day, localDay(declaredAt, timezone)),
    /** Heure locale de la déclaration, « HH:MM ». */
    time: localTime(declaredAt, timezone),
    declaredAt: at,
    /** Mode actif à la déclaration (fusée, tortue) et facteur appliqué aux points. */
    mode,
    pointsFactor: factorAt(modifiers, at),
  }
}

/** Défis en attente de validation de tous les enfants (non archivés) du foyer, du plus ancien au plus récent. */
export const listPendingCompletions = createServerFn({ method: 'GET' }).handler(async () => {
  const { householdId } = await requireParent()
  const home = await loadHousehold(householdId)
  const today = localDay(new Date(), home.timezone)
  const rows = await selectCompletions()
    .where(
      and(eq(child.householdId, householdId), isNull(child.archivedAt), eq(completion.status, 'pending')),
    )
    .orderBy(asc(completion.declaredAt), asc(completion.id))
    .all()
  const modifiers = await loadModifiersFor(rows.map((r) => r.childId))
  return {
    today,
    gains: home.settings.gains,
    items: rows.map((row) => toView(row, home.timezone, today, modifiers.get(row.childId) ?? [])),
  }
})

async function findCompletion(householdId: string, completionId: string) {
  const row = await selectCompletions()
    .where(and(eq(completion.id, completionId), eq(child.householdId, householdId)))
    .get()
  if (!row) throw new Error(AppError.notFound)
  return row
}

/** Une completion du foyer, quel que soit son statut (écran ouvert depuis la notification). */
export const getCompletionForValidation = createServerFn({ method: 'GET' })
  .validator(completionIdSchema)
  .handler(async ({ data }) => {
    const { householdId } = await requireParent()
    const home = await loadHousehold(householdId)
    const today = localDay(new Date(), home.timezone)
    const row = await findCompletion(householdId, data.completionId)
    const modifiers = await loadModifiersFor([row.childId])
    return {
      ...toView(row, home.timezone, today, modifiers.get(row.childId) ?? []),
      gains: home.settings.gains,
      status: row.status,
      difficulty: isDifficulty(row.difficulty) ? row.difficulty : null,
      parentNote: row.parentNote,
      /** Parent qui a validé ou refusé (null si en attente, ou compte supprimé). */
      handledBy: row.handledByName,
    }
  })

/** Passe la completion de `pending` à `status`, une seule fois. Sinon : `COMPLETION_ALREADY_HANDLED`. */
async function settle(
  completionId: string,
  childId: string,
  values: {
    status: 'validated' | 'refused'
    difficulty?: 1 | 2 | 3
    parentNote: string | null
    userId: string
  },
) {
  const updated = await getDb()
    .update(completion)
    .set({
      status: values.status,
      ...(values.difficulty ? { difficulty: values.difficulty } : {}),
      parentNote: values.parentNote,
      validatedBy: values.userId,
      validatedAt: new Date(),
    })
    .where(
      and(eq(completion.id, completionId), eq(completion.childId, childId), eq(completion.status, 'pending')),
    )
    .returning({ id: completion.id })
    .all()
  if (updated.length === 0) throw new Error(AppError.completionAlreadyHandled)
}

/**
 * Valide un défi déclaré. La difficulté est celle du défi ; pour un improvisé, elle est obligatoire
 * et choisie par le parent. Elle est figée dans `completion.difficulty`.
 */
export const validateCompletion = createServerFn({ method: 'POST' })
  .validator(validateCompletionSchema)
  .handler(async ({ data }) => {
    const { user: parent, householdId } = await requireParent()
    const row = await findCompletion(householdId, data.completionId)
    if (row.status !== 'pending') throw new Error(AppError.completionAlreadyHandled)
    const fixed =
      row.flashId !== null ? row.flashDifficulty : row.challengeId === null ? null : row.challengeDifficulty
    const effective = effectiveDifficulty(fixed, data.difficulty)
    if (!effective.ok) throw new Error(AppError.validationDifficultyRequired)
    await settle(row.id, row.childId, {
      status: 'validated',
      difficulty: effective.difficulty,
      parentNote: data.note,
      userId: parent.id,
    })
    return { ok: true, difficulty: effective.difficulty }
  })

/** Refuse un défi déclaré : aucune pénalité, le défi redevient « à faire » pour l'enfant. */
export const refuseCompletion = createServerFn({ method: 'POST' })
  .validator(refuseCompletionSchema)
  .handler(async ({ data }) => {
    const { user: parent, householdId } = await requireParent()
    const row = await findCompletion(householdId, data.completionId)
    if (row.status !== 'pending') throw new Error(AppError.completionAlreadyHandled)
    await settle(row.id, row.childId, { status: 'refused', parentNote: data.note, userId: parent.id })
    return { ok: true }
  })
