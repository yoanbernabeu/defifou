import { sql } from 'drizzle-orm'
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import type { HouseholdSettings } from '#/core/settings'

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID())
const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' }).notNull().default(sql`(unixepoch() * 1000)`)

// ───────────────────────── Better Auth (parents uniquement) ─────────────────────────

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [index('session_user_idx').on(t.userId)],
)

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    password: text('password'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('account_user_idx').on(t.userId)],
)

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }),
})

// ───────────────────────── Foyer ─────────────────────────

export const household = sqliteTable('household', {
  id: id(),
  name: text('name').notNull(),
  /** Fuseau IANA, ex. "Europe/Paris" : définit les « jours » du foyer. */
  timezone: text('timezone').notNull().default('Europe/Paris'),
  /** Calibrage (gains, bonus, grâce, décroissance, temps d'écran). Valeurs par défaut : core/settings.ts */
  settings: text('settings', { mode: 'json' }).$type<Partial<HouseholdSettings>>().notNull().default({}),
  createdAt: createdAt(),
})

export const householdMember = sqliteTable(
  'household_member',
  {
    householdId: text('household_id')
      .notNull()
      .references(() => household.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['parent'] })
      .notNull()
      .default('parent'),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.householdId, t.userId] }), index('member_user_idx').on(t.userId)],
)

export const invitation = sqliteTable(
  'invitation',
  {
    id: id(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: text('invited_by').references(() => user.id, { onDelete: 'set null' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    acceptedAt: integer('accepted_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [index('invitation_household_idx').on(t.householdId)],
)

// ───────────────────────── Enfants & appareils ─────────────────────────

export const child = sqliteTable(
  'child',
  {
    id: id(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    avatar: text('avatar').notNull().default('🦊'),
    /** Dernière célébration vue par l'enfant : les événements postérieurs seront rejoués. */
    lastCelebratedAt: integer('last_celebrated_at', { mode: 'timestamp_ms' }),
    archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [index('child_household_idx').on(t.householdId)],
)

export const pairingCode = sqliteTable('pairing_code', {
  codeHash: text('code_hash').primaryKey(),
  childId: text('child_id')
    .notNull()
    .references(() => child.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  usedAt: integer('used_at', { mode: 'timestamp_ms' }),
  createdAt: createdAt(),
})

export const childDevice = sqliteTable(
  'child_device',
  {
    id: id(),
    childId: text('child_id')
      .notNull()
      .references(() => child.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    label: text('label').notNull(),
    lastSeenAt: integer('last_seen_at', { mode: 'timestamp_ms' }),
    revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [index('device_child_idx').on(t.childId)],
)

// ───────────────────────── Défis ─────────────────────────

export const challenge = sqliteTable(
  'challenge',
  {
    id: id(),
    childId: text('child_id')
      .notNull()
      .references(() => child.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    emoji: text('emoji').notNull().default('⭐'),
    /** 1 = facile, 2 = moyen, 3 = difficile */
    difficulty: integer('difficulty').notNull().$type<1 | 2 | 3>(),
    recurrence: text('recurrence', { enum: ['daily', 'weekdays', 'weekly', 'once'] }).notNull(),
    /** Jours actifs pour `weekdays` : bitmask lun=1, mar=2, mer=4 … dim=64 */
    daysMask: integer('days_mask'),
    /** Pour `weekly` : nombre de fois par semaine (lun–dim) */
    timesPerWeek: integer('times_per_week'),
    /** Pour `once` : jour local YYYY-MM-DD */
    date: text('date'),
    timerMinutes: integer('timer_minutes'),
    libraryKey: text('library_key'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index('challenge_child_idx').on(t.childId)],
)

export const completion = sqliteTable(
  'completion',
  {
    id: id(),
    childId: text('child_id')
      .notNull()
      .references(() => child.id, { onDelete: 'cascade' }),
    /** null = défi improvisé (ou défi éclair, cf. `flashId`) */
    challengeId: text('challenge_id').references(() => challenge.id, { onDelete: 'set null' }),
    /** Défi éclair relevé par l'enfant (titre et emoji copiés dans `improvised*`). */
    flashId: text('flash_id').references(() => flashChallenge.id, { onDelete: 'set null' }),
    improvisedTitle: text('improvised_title'),
    improvisedEmoji: text('improvised_emoji'),
    /** Jour local (fuseau du foyer) auquel le défi est rattaché : jour de la déclaration (ou J-1). */
    day: text('day').notNull(),
    declaredAt: integer('declared_at', { mode: 'timestamp_ms' }).notNull(),
    /** Parent qui a saisi le défi à la place de l'enfant (`null` : déclaré par l'enfant). */
    declaredBy: text('declared_by').references(() => user.id, { onDelete: 'set null' }),
    status: text('status', { enum: ['pending', 'validated', 'refused'] })
      .notNull()
      .default('pending'),
    /** Figée à la validation (choisie par le parent pour un improvisé). */
    difficulty: integer('difficulty').$type<1 | 2 | 3>(),
    validatedBy: text('validated_by').references(() => user.id, { onDelete: 'set null' }),
    validatedAt: integer('validated_at', { mode: 'timestamp_ms' }),
    parentNote: text('parent_note'),
  },
  (t) => [
    index('completion_child_day_idx').on(t.childId, t.day),
    index('completion_status_idx').on(t.childId, t.status),
    index('completion_flash_idx').on(t.flashId),
  ],
)

/**
 * Défi éclair : lancé par un parent pour tous les enfants du foyer. Le premier enfant qui dit
 * « Je m'en occupe ! » avant `endsAt` le réserve, puis dit « C'est fini ! » (completion à valider).
 * Il peut le laisser tomber pour le rendre aux autres. Personne ne l'a pris à temps ? Il disparaît.
 */
export const flashChallenge = sqliteTable(
  'flash_challenge',
  {
    id: id(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    emoji: text('emoji').notNull().default('⚡'),
    difficulty: integer('difficulty').notNull().$type<1 | 2 | 3>(),
    startsAt: integer('starts_at', { mode: 'timestamp_ms' }).notNull(),
    /** Limite pour **réserver** le défi (« Je m'en occupe ! »). */
    endsAt: integer('ends_at', { mode: 'timestamp_ms' }).notNull(),
    /** Enfant qui l'a réservé : il a jusqu'à la fin de ce jour-là pour dire « C'est fini ! ». */
    claimedBy: text('claimed_by').references(() => child.id, { onDelete: 'set null' }),
    claimedAt: integer('claimed_at', { mode: 'timestamp_ms' }),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('flash_household_idx').on(t.householdId, t.endsAt)],
)

export const milestoneReward = sqliteTable(
  'milestone_reward',
  {
    id: id(),
    childId: text('child_id')
      .notNull()
      .references(() => child.id, { onDelete: 'cascade' }),
    circle: integer('circle').notNull(),
    label: text('label').notNull(),
    deliveredAt: integer('delivered_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('milestone_child_circle_uq').on(t.childId, t.circle)],
)

// ───────────────────────── Temps d'écran et coups de pouce ─────────────────────────

/**
 * Session de temps d'écran lancée par l'enfant (PRD §4.6). Le solde du jour se déduit des
 * défis validés et de ces sessions : rien d'autre n'est stocké.
 */
export const screenSession = sqliteTable(
  'screen_session',
  {
    id: id(),
    childId: text('child_id')
      .notNull()
      .references(() => child.id, { onDelete: 'cascade' }),
    /** Jour local (fuseau du foyer) du début de la session. */
    day: text('day').notNull(),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
    plannedMinutes: integer('planned_minutes').notNull(),
    /** `null` tant que la session est ouverte. */
    endedAt: integer('ended_at', { mode: 'timestamp_ms' }),
    /** Minutes réellement utilisées, fixées à l'arrêt. */
    usedMinutes: integer('used_minutes'),
  },
  (t) => [index('screen_session_child_day_idx').on(t.childId, t.day)],
)

/**
 * Coup de pouce d'un parent : des points offerts un jour donné, comptés par le moteur de cercles.
 * Le niveau reste dérivé : supprimer la ligne annule le bonus.
 */
export const circleBonus = sqliteTable(
  'circle_bonus',
  {
    id: id(),
    childId: text('child_id')
      .notNull()
      .references(() => child.id, { onDelete: 'cascade' }),
    /** Jour local (fuseau du foyer) auquel les points s'ajoutent. */
    day: text('day').notNull(),
    points: integer('points').notNull(),
    reason: text('reason'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('circle_bonus_child_day_idx').on(t.childId, t.day),
    check('circle_bonus_points_positive', sql`${t.points} > 0`),
  ],
)

/**
 * Mode fusée (×2) ou tortue (×½) d'un enfant, sur `[startsAt, endsAt[` (cf. `core/boosts`).
 * Arrêter un mode avance `endsAt` : l'historique reste, et les points se recalculent.
 */
export const boost = sqliteTable(
  'boost',
  {
    id: id(),
    childId: text('child_id')
      .notNull()
      .references(() => child.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['rocket', 'turtle'] }).notNull(),
    reason: text('reason'),
    startsAt: integer('starts_at', { mode: 'timestamp_ms' }).notNull(),
    endsAt: integer('ends_at', { mode: 'timestamp_ms' }).notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('boost_child_idx').on(t.childId, t.endsAt)],
)

// ───────────────────────── Notifications ─────────────────────────

export const pushSubscription = sqliteTable(
  'push_subscription',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('push_user_idx').on(t.userId)],
)
