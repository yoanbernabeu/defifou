import { AppError, errorMessage } from '#/lib/app-errors'
import { m } from '#/paraglide/messages'

const CHILD_CODES = new Set<string>([
  AppError.declareDayClosed,
  AppError.declareAlready,
  AppError.declareNotDue,
  AppError.declareUnavailable,
  AppError.deviceRequired,
  AppError.screenNotEnough,
  AppError.screenAlreadyRunning,
  AppError.flashTaken,
  AppError.flashExpired,
])

/** Message d'erreur écrit pour l'enfant (jamais un message technique ou destiné au parent). */
export function childErrorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : ''
  return CHILD_CODES.has(code) ? errorMessage(error) : m.declare_error_generic()
}

export function isDeviceRequired(error: unknown): boolean {
  return error instanceof Error && error.message === AppError.deviceRequired
}
