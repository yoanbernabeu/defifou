/**
 * Défis éclair : un parent lance un défi pour tous les enfants du foyer (« Ranger le linge »).
 * Deux temps pour l'enfant :
 * 1. « Je m'en occupe ! » **réserve** le défi, avant la fin du compte à rebours. Il disparaît
 *    chez les autres (« Léo s'en occupe ») ;
 * 2. « C'est fini ! » crée la déclaration à valider, au plus tard **le jour de la réservation**.
 *
 * L'enfant peut « laisser tomber » tant qu'il n'a pas fini : le défi redevient disponible s'il
 * reste du temps. Un refus du parent le laisse réservé : l'enfant peut le refaire, comme un défi
 * ordinaire. Personne ne l'a pris à temps ? Il disparaît sans conséquence.
 */

/** Durées proposées au parent, en minutes. */
export const FLASH_DURATIONS = [15, 30, 60, 120] as const
export const FLASH_DEFAULT_MINUTES = 30
export const FLASH_MAX_MINUTES = 240

/** Une déclaration du défi éclair (completion rattachée). */
export interface FlashClaim {
  childId: string
  status: 'pending' | 'validated' | 'refused'
}

export interface FlashLike {
  /** Limite de réservation (ms). */
  endsAt: number
  /** Enfant qui l'a réservé, ou `null`. */
  claimedBy: string | null
  /** Jour local (fuseau du foyer) de la réservation, ou `null`. */
  claimedDay: string | null
}

/**
 * Ce que voit un enfant :
 * - `open` : disponible, il peut le réserver ;
 * - `reserved` : il l'a réservé, il doit dire « C'est fini ! » (ou laisser tomber) ;
 * - `done` : il a fini (déclaration en attente ou validée) ;
 * - `taken` : un autre enfant l'a réservé ;
 * - `expired` : plus possible (temps écoulé, ou réservé un jour passé sans être fini).
 */
export type FlashState = 'open' | 'reserved' | 'done' | 'taken' | 'expired'

const BLOCKING = new Set<FlashClaim['status']>(['pending', 'validated'])

export function flashState(
  flash: FlashLike,
  claims: readonly FlashClaim[],
  childId: string,
  now: number,
  today: string,
): FlashState {
  if (claims.some((c) => c.childId === childId && BLOCKING.has(c.status))) return 'done'
  // Un autre l'a fini : il est à lui, quelle que soit sa réservation.
  if (claims.some((c) => BLOCKING.has(c.status))) return 'taken'
  if (isReservedToday(flash, today)) return flash.claimedBy === childId ? 'reserved' : 'taken'
  // Pas de réservation, ou une réservation d'un jour passé jamais finie : elle ne bloque plus.
  return now < flash.endsAt ? 'open' : 'expired'
}

/**
 * Réservation encore valable : faite aujourd'hui. Passé minuit, une réservation jamais finie
 * tombe d'elle-même, et le défi redevient disponible s'il reste du temps.
 */
export function isReservedToday(flash: FlashLike, today: string): boolean {
  return flash.claimedBy !== null && flash.claimedDay === today
}

/** L'enfant peut-il laisser tomber ce défi ? Seulement s'il l'a réservé et pas encore fini. */
export function canAbandon(state: FlashState): boolean {
  return state === 'reserved'
}

/** Fin d'un défi éclair lancé à `now` pour `minutes` minutes (bornées à 1..FLASH_MAX_MINUTES). */
export function flashEnd(now: number, minutes: number): number {
  const clamped = Math.min(FLASH_MAX_MINUTES, Math.max(1, Math.floor(minutes)))
  return now + clamped * 60_000
}

/** Secondes restantes avant `endsAt` (0 une fois passé). */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000))
}

/** Compte à rebours lisible : « 1:05:09 », « 29:59 », « 0:07 ». */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const min = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(min)}:${pad(sec)}` : `${min}:${pad(sec)}`
}
