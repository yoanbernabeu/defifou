/**
 * Schémas Zod partagés entre les formulaires (client) et les server functions.
 * Aucun import serveur ici : ce fichier part aussi dans le bundle client.
 */
import { z } from 'zod'
import { BOOST_KINDS, BOOST_MAX_MINUTES, BOOST_REASON_MAX } from '#/core/boosts'
import { BONUS_CIRCLES_MAX, BONUS_CIRCLES_MIN, BONUS_REASON_MAX } from '#/core/circle-bonus'
import { FLASH_MAX_MINUTES } from '#/core/flash'
import { isPairingCode, normalizePairingCode } from '#/core/pairing'
import {
  RECURRENCES,
  type RecurrenceFields,
  type RecurrenceIssue,
  recurrenceIssues,
  TIMER_MINUTES_MAX,
} from '#/core/recurrence'
import { isValidTimeZone } from '#/core/timezone'
import { CHILD_AVATARS } from '#/lib/avatars'
import { m } from '#/paraglide/messages'

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: () => m.auth_error_email_invalid() }))

export const passwordSchema = z
  .string()
  .min(10, { error: () => m.auth_error_password_short() })
  .max(128, { error: () => m.auth_error_password_long() })

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: () => m.auth_error_password_required() }),
})

export const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: () => m.auth_error_name_required() })
    .max(50),
  email: emailSchema,
  password: passwordSchema,
})

export const householdSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: () => m.household_error_name_required() })
    .max(60, { error: () => m.household_error_name_long() }),
  timezone: z.string().refine(isValidTimeZone, { error: () => m.household_error_timezone() }),
})

export const childSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: () => m.child_error_name_required() })
    .max(30, { error: () => m.child_error_name_long() }),
  avatar: z.enum(CHILD_AVATARS, { error: () => m.child_error_avatar() }),
})

export const childIdSchema = z.object({ childId: z.uuid() })

const count = (max: number) =>
  z
    .number({ error: () => m.settings_error_number() })
    .int({ error: () => m.settings_error_number() })
    .min(0, { error: () => m.settings_error_range({ max }) })
    .max(max, { error: () => m.settings_error_range({ max }) })

export const calibrationSchema = z.object({
  // Gains et décroissance en points (10 points = 1 cercle).
  gain1: count(200),
  gain2: count(200),
  gain3: count(200),
  graceDays: count(30),
  decayPerDay: count(200),
  screen1: count(240),
  screen2: count(240),
  screen3: count(240),
  screenDailyCap: count(1440),
})

export const inviteSchema = z.object({ email: emailSchema })

/** Jeton d'invitation : 32 octets en base64url (43 caractères). */
export const tokenSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })

export const invitationIdSchema = z.object({ invitationId: z.uuid() })

/** Code d'appairage saisi par l'enfant : normalisé (majuscules, sans espaces) puis vérifié. */
export const pairingCodeSchema = z
  .string()
  .transform(normalizePairingCode)
  .refine(isPairingCode, { error: () => m.pair_error_code_format() })

export const pairDeviceSchema = z.object({
  code: pairingCodeSchema,
  label: z
    .string()
    .trim()
    .max(40, { error: () => m.pair_error_label_long() }),
})

export const deviceIdSchema = childIdSchema.extend({ deviceId: z.uuid() })

// ───────────────────────── Défis ─────────────────────────

const challengeIssueMessage: Record<RecurrenceIssue, () => string> = {
  days: () => m.challenge_error_days(),
  times: () => m.challenge_error_times(),
  date: () => m.challenge_error_date(),
  date_past: () => m.challenge_error_date_past(),
  extra: () => m.challenge_error_incoherent(),
}

/** Champs d'un défi (formulaire parent). La cohérence de la récurrence est vérifiée à part. */
export const challengeFields = {
  title: z
    .string()
    .trim()
    .min(1, { error: () => m.challenge_error_title_required() })
    .max(60, { error: () => m.challenge_error_title_long() }),
  emoji: z
    .string()
    .trim()
    .min(1, { error: () => m.challenge_error_emoji() })
    .max(16, { error: () => m.challenge_error_emoji() })
    .refine((s) => /\p{Extended_Pictographic}/u.test(s), { error: () => m.challenge_error_emoji() }),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)], {
    error: () => m.challenge_error_difficulty(),
  }),
  recurrence: z.enum(RECURRENCES),
  daysMask: z.number().int().nullable(),
  timesPerWeek: z
    .number()
    .int({ error: () => m.challenge_error_times() })
    .nullable(),
  date: z.string().max(10).nullable(),
  timerMinutes: z
    .number({ error: () => m.challenge_error_timer() })
    .int({ error: () => m.challenge_error_timer() })
    .min(1, { error: () => m.challenge_error_timer() })
    .max(TIMER_MINUTES_MAX, { error: () => m.challenge_error_timer() })
    .nullable(),
  /**
   * Défi type d'origine (bibliothèque), conservé pour marquer les défis déjà ajoutés.
   * Son existence est vérifiée par le serveur (la bibliothèque n'est pas importée ici).
   */
  libraryKey: z
    .string()
    .regex(/^[a-z0-9_]{1,64}$/)
    .nullable(),
}

/**
 * Schéma d'un défi avec contrôle de cohérence de la récurrence (champs inutiles au type refusés).
 * `minDate` : date minimale d'un défi ponctuel (aujourd'hui dans le fuseau du foyer). Côté serveur,
 * ce contrôle est refait dans la server function, qui seule connaît le fuseau.
 */
export function challengeSchema<S extends z.ZodRawShape>(extra: S, minDate?: string) {
  return z.object({ ...challengeFields, ...extra }).superRefine((value, ctx) => {
    // `value` contient toujours les champs de récurrence (le générique empêche TS de le déduire).
    for (const { field, issue } of recurrenceIssues(value as unknown as RecurrenceFields, minDate)) {
      ctx.addIssue({ code: 'custom', path: [field], message: challengeIssueMessage[issue]() })
    }
  })
}

export const challengeFormSchema = (minDate?: string) => challengeSchema({}, minDate)

export const createChallengeSchema = challengeSchema(childIdSchema.shape)

export const challengeIdSchema = z.object({ childId: z.uuid(), challengeId: z.uuid() })

export const updateChallengeSchema = challengeSchema(challengeIdSchema.shape)

export const setChallengeActiveSchema = challengeIdSchema.extend({ active: z.boolean() })

export type ChallengeInput = z.output<ReturnType<typeof challengeFormSchema>>

// ───────────────────────── Validation et notifications (phase 7) ─────────────────────────

export const completionIdSchema = z.object({ completionId: z.uuid() })

export const VALIDATION_NOTE_MAX = 140

/** Mot facultatif du parent : vide = pas de mot. */
const parentNoteSchema = z
  .string()
  .trim()
  .max(VALIDATION_NOTE_MAX)
  .optional()
  .transform((note) => (note ? note : null))

export const validateCompletionSchema = completionIdSchema.extend({
  /** Obligatoire pour un défi improvisé, ignorée sinon (celle du défi s'applique). */
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  note: parentNoteSchema,
})

export const refuseCompletionSchema = completionIdSchema.extend({ note: parentNoteSchema })

/** Endpoint d'un service push : URL https (exigée par PushForge et par les navigateurs). */
const pushEndpointField = z.url({ protocol: /^https$/ }).max(2048)

/** Clés d'un abonnement : base64url. */
const pushKeyField = z
  .string()
  .min(16)
  .max(256)
  .regex(/^[A-Za-z0-9_-]+=*$/)

export const pushSubscriptionSchema = z.object({
  endpoint: pushEndpointField,
  p256dh: pushKeyField,
  auth: pushKeyField,
})

export const pushEndpointSchema = z.object({ endpoint: pushEndpointField })

// ───────────────────────── Espace enfant ─────────────────────────

/** Jour local `YYYY-MM-DD` réellement existant (pas de 31 février). */
export const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => {
    const date = new Date(`${d}T00:00:00Z`)
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === d
  })

/** Onglet de l'écran enfant : aujourd'hui (par défaut) ou hier (rattrapage J-1). */
export const childDayTabSchema = z.enum(['today', 'yesterday'])
export type ChildDayTab = z.infer<typeof childDayTabSchema>

export const childTodaySchema = z.object({ day: childDayTabSchema.optional() })

export const declareChallengeSchema = z.object({ challengeId: z.uuid(), day: daySchema })

export const IMPROV_TITLE_MAX = 40

export const improvFields = {
  title: z
    .string()
    .trim()
    .min(1, { error: () => m.improv_error_title_required() })
    .max(IMPROV_TITLE_MAX, { error: () => m.improv_error_title_long({ max: IMPROV_TITLE_MAX }) }),
  emoji: challengeFields.emoji,
}

export const declareImprovisedSchema = z.object({ ...improvFields, day: daySchema })

// ───────────────────────── Temps d'écran et coups de pouce ─────────────────────────

/** Durée d'une session de temps d'écran (minutes) ; le solde est vérifié par le serveur. */
export const startScreenSessionSchema = z.object({ minutes: z.number().int().min(1).max(1440) })

export const addCircleBonusSchema = childIdSchema.extend({
  circles: z
    .number({ error: () => m.bonus_error_circles({ max: BONUS_CIRCLES_MAX }) })
    .int({ error: () => m.bonus_error_circles({ max: BONUS_CIRCLES_MAX }) })
    .min(BONUS_CIRCLES_MIN, { error: () => m.bonus_error_circles({ max: BONUS_CIRCLES_MAX }) })
    .max(BONUS_CIRCLES_MAX, { error: () => m.bonus_error_circles({ max: BONUS_CIRCLES_MAX }) }),
  /** Motif facultatif : vide = pas de motif. */
  reason: z
    .string()
    .trim()
    .max(BONUS_REASON_MAX, { error: () => m.bonus_error_reason_long({ max: BONUS_REASON_MAX }) })
    .optional()
    .transform((reason) => (reason ? reason : null)),
})

export const circleBonusIdSchema = childIdSchema.extend({ bonusId: z.uuid() })

// ───────────────────────── Modes fusée et tortue ─────────────────────────

export const startBoostSchema = z
  .object({
    /** Un ou plusieurs enfants du foyer (dispute entre frères et sœurs, récompense collective). */
    childIds: z
      .array(z.uuid())
      .min(1, { error: () => m.boost_error_children_required() })
      .max(20),
    kind: z.enum(BOOST_KINDS),
    minutes: z.number().int().min(1).max(BOOST_MAX_MINUTES),
    /** Raison : obligatoire pour le Mode tortue (l'enfant la voit), facultative sinon. */
    reason: z
      .string()
      .trim()
      .max(BOOST_REASON_MAX, { error: () => m.boost_error_reason_long({ max: BOOST_REASON_MAX }) })
      .optional()
      .transform((reason) => (reason ? reason : null)),
  })
  .superRefine((value, ctx) => {
    if (value.kind === 'turtle' && !value.reason) {
      ctx.addIssue({ code: 'custom', path: ['reason'], message: m.boost_error_reason_required() })
    }
  })

export const boostIdSchema = childIdSchema.extend({ boostId: z.uuid() })

// ───────────────────────── Défis éclair ─────────────────────────

export const createFlashSchema = z.object({
  title: challengeFields.title,
  emoji: challengeFields.emoji,
  difficulty: challengeFields.difficulty,
  minutes: z.number().int().min(1).max(FLASH_MAX_MINUTES),
})

export const flashIdSchema = z.object({ flashId: z.uuid() })

// ───────────────────────── Saisie par un parent ─────────────────────────

/**
 * Un parent saisit un défi à la place de l'enfant, validé d'office : soit un défi prévu
 * (`challengeId`), soit une action libre (titre, emoji et difficulté).
 */
export const declareForChildSchema = z.discriminatedUnion('kind', [
  childIdSchema.extend({ kind: z.literal('challenge'), challengeId: z.uuid(), day: daySchema }),
  childIdSchema.extend({
    kind: z.literal('free'),
    title: improvFields.title,
    emoji: improvFields.emoji,
    difficulty: challengeFields.difficulty,
    day: daySchema,
  }),
])

// ───────────────────────── Célébrations ─────────────────────────

/** Instant (ms) jusqu'auquel l'enfant a vu ses célébrations, tel que renvoyé par le serveur. */
export const ackCelebrationSchema = z.object({ until: z.number().int().positive() })
